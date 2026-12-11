/**
 * GET  /api/admin/products        → 全部资源列表（含隐藏），管理后台用
 * POST /api/admin/products        → 新增资源（需登录）
 * body: { cid, title, desc, detail, img, detailImages[], detailVideos[], contactUrl, is_online, sort }
 * R303（09-30）：GET 支持分页按页拉取（page + page_size），支持筛选（kw / cid / status）
 */
import { cleanProduct, clearPublicCache, ensureAdminUsers, ensureProductColumns, ensureSoftDelete, ensureUpdatedBy, ensureVariantColumns, json, readJSON, normScheduleTime, requireAuth, requirePerm, checkContactUrl } from '../../_utils.js';
import { catScopeSQL, catAllowed, parsePerms, maskProductList } from '../../_perms.js';
import { attachEnrich } from '../../_enrich.js';

/* 富集（variants / bindings / heat）已抽到 functions/_enrich.js（v800）：本文件与
   dashboard.js 不再各写一份，只在下面两个调用点调用同一个 attachEnrich（批化 + 失败逐条回退都在那边）。
   ⚠ 本页特有的口径在这里声明，别搬进公共模块：资源页要发码/查台账，所以需要 code_issues 表兜底；
   串行 bindings 计数失败要在日志里留痕（R113，历史上就是靠它定位的）。 */
const PAGE_ENRICH_OPTS = { needCodeIssues: true, verboseBindLog: true };

/* v797：COUNT(*) 与主分页查询并成一次 D1 batch()（2 次串行往返 → 1 次）。
   为什么敢合：这两条**同表、同 WHERE、同参数**；而且改造前它们**任何一条**失败都会抛到外层 catch
   直接把整个请求变成 500（COUNT 那行没有 try/catch，主查询也没有），并不存在
   "COUNT 挂了但列表照出"的既有降级行为 —— 所以合批不会新增任何失败面。
   真失败时下方回退逐条重跑（各 1 次，与改造前等价），不会是"整页空白"。
   无 batch 的运行时（本地 mock）直接走同一条回退路径。 */
async function fetchTotalAndRows(env, countSQL, listSQL, params, pageSize, offset) {
  if (typeof env.DB.batch === 'function') {
    try {
      const [cRes, lRes] = await env.DB.batch([
        env.DB.prepare(countSQL).bind(...params),
        env.DB.prepare(listSQL).bind(...params, pageSize, offset),
      ]);
      const n = (cRes && cRes.results && cRes.results[0]) ? cRes.results[0].n : 0;
      return { total: n || 0, rows: (lRes && lRes.results) || [] };
    } catch (e) {
      console.error('v797 COUNT+主查询合批失败，回退逐条查询:', e && e.message);
    }
  }
  /* 回退：与改造前逐字节相同的两条串行语句（失败照常抛出，由外层 catch 出 500） */
  const countRes = await env.DB.prepare(countSQL).bind(...params).first();
  const total = countRes ? countRes.n : 0;
  const { results } = await env.DB.prepare(listSQL).bind(...params, pageSize, offset).all();
  return { total: total || 0, rows: results || [] };
}

export async function onRequestGet(context) {
  try { /* v440 自诊断壳 */
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  await ensureUpdatedBy(env); /* v545：最后修改人列 */
  const auth = await requirePerm(env, request, 'products.view');
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(0, Number(url.searchParams.get('page_size')) || 0));
  const kw = String(url.searchParams.get('kw') || '').trim().toLowerCase();
  const cid = String(url.searchParams.get('cid') || '0');
  const status = String(url.searchParams.get('status') || '');

  // 构建 WHERE 条件
  let where = 'AND 1=1'; /* v440 修复：SQL 基句已含 WHERE deleted_at，续接用 AND（原双重 WHERE 语法错） */
  const params = [];

  /* #116 范围锁：子账号只能看到授权分类的资源（列表/搜索一并过滤） */
  const myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const scope = catScopeSQL(auth.role, myPerms);
  if (scope) { where += ' AND ' + scope.clause; params.push(...scope.ids); }

  if (kw) {
    where += ' AND (LOWER(title) LIKE ? OR LOWER("desc") LIKE ?)';
    params.push('%' + kw + '%', '%' + kw + '%');
  }

  if (cid && cid !== '0') {
    const catVal = Number(cid);
    // 检查是否一级分类（含子分类）
    const subRes = await env.DB.prepare('SELECT id FROM categories WHERE parent_id = ? AND deleted_at IS NULL').bind(catVal).all();
    const subIds = (subRes.results || []).map((r) => r.id);
    if (subIds.length > 0) {
      where += ' AND (cid = ? OR cid IN (' + subIds.map(() => '?').join(',') + '))';
      params.push(catVal, ...subIds);
    } else {
      where += ' AND cid = ?';
      params.push(catVal);
    }
  }

  if (status === 'online') {
    where += ' AND is_online = 1 AND is_hidden = 0';
  } else if (status === 'hidden') {
    where += ' AND (is_online = 0 OR is_hidden = 1)';
  }

  await ensureVariantColumns(env);

  // 不分页（page_size=0 或未传）：返回全部（兼容旧口径）
  if (pageSize === 0) {
    const { results } = await env.DB.prepare(
      'SELECT * FROM products WHERE deleted_at IS NULL ' + where + ' ORDER BY sort ASC, id DESC'
    ).bind(...params).all();
    const list = maskList(auth, await attachEnrich(env, results.map(cleanProduct), PAGE_ENRICH_OPTS));
    return json({ ok: true, list: list, total: list.length });
  }

  // 分页查询（v797：COUNT + 主查询合批，1 次往返；富集三条合批，另 1 次）
  const offset = (page - 1) * pageSize;
  const pageRes = await fetchTotalAndRows(
    env,
    'SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL ' + where,
    'SELECT * FROM products WHERE deleted_at IS NULL ' + where + ' ORDER BY sort ASC, id DESC LIMIT ? OFFSET ?',
    params, pageSize, offset
  );
  const total = pageRes.total;

  return json({
    ok: true,
    list: maskList(auth, await attachEnrich(env, pageRes.rows.map(cleanProduct), PAGE_ENRICH_OPTS)),
    total: total,
    page: page,
    page_size: pageSize,
    total_pages: Math.ceil(total / pageSize)
  });
  } catch (e) {
    return json({ ok: false, msg: '接口错误：' + (e && e.message || String(e)) }); /* v440 自诊断：线上真库错误直出 */
  }
}

/* #116 信息锁：非本人资源的码打码（super 透传）
   v452 修：原来只对 p.code 打码——可产品的码根本不在 p.code 上，而在 variants[].resourceCode，
   等于没打码。实测零权限范围=own 的子账号能在列表里直接看到别人资源的明文码。
   v7xx（权限审计 H1）：实现收敛到 `_perms.js` 的 `maskProductList` —— 首屏聚合 dashboard 必须用
   **同一份**规则，两处各写一份必然漂移（dashboard 当初就是漏了这一步）。
   这里保留本地名 maskList，两个调用点不动。 */
const maskList = maskProductList;

export async function onRequestPost(context) {
  try { /* v441b：错误自曝壳——线上任何异常直接返回具体错误，不再 500 黑盒 */
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  await ensureUpdatedBy(env); /* v545：最后修改人列 */
  /* v669（老板：批量 4 项都要接）：批量导入创建资源时按 batch.import 判权，
     单条新增仍走 products.add——两者是两个独立开关（导入走 Excel 一次多条，新增是表单一条）。 */
  const b0 = await readJSON(request);
  const __need = (b0 && b0.bulkImport) ? 'batch.import' : 'products.add';
  const auth = await requirePerm(env, request, __need);
  if (auth instanceof Response) return auth;

  await ensureProductColumns(env);
  const b = b0;
  /* v633：客服链接填成图片地址会被原样存进库，前台点客服就是打开一张图 */
  { const _bad = checkContactUrl(b && b.contactUrl); if (_bad) return json({ ok: false, msg: _bad }, 400); }
  if (!String(b.title || '').trim()) return json({ ok: false, msg: '请填写资源标题' }, 400);
  /* #116 范围锁：子账号只能新增到授权分类 */
  if (auth.role !== 'super' && !catAllowed(Number(b.cid) || 0, auth.role, typeof auth.perms === 'string' ? parsePerms(auth.perms) : null)) {
    return json({ ok: false, msg: '该功能未开放' }, 403);
  }

  var ci = b.cover_images;
  if (typeof ci === 'string') { try { ci = JSON.parse(ci); } catch (e) { ci = []; } }
  if (!Array.isArray(ci)) ci = [];
  ci = ci.filter(function (u) { return typeof u === 'string' && u.trim(); });
  const coverImages = JSON.stringify(ci);

  const detailImages = JSON.stringify(Array.isArray(b.detailImages) ? b.detailImages : []);
  const detailVideos = JSON.stringify(Array.isArray(b.detailVideos) ? b.detailVideos : []);

  const r = await env.DB.prepare(
    `INSERT INTO products (cid, title, "desc", detail, img, cover_images, detail_images, detail_videos, contact_url, contact_qr, price, is_online, is_hidden, schedule_on, schedule_off, sort, created_by, updated_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  )
    .bind(
      Number(b.cid) || 0,
      String(b.title || '').trim(),
      String(b.desc || ''),
      String(b.detail || ''),
      String(b.img || ''),
      coverImages,
      detailImages,
      detailVideos,
      String(b.contactUrl || ''),
      String(b.contactQr || ''), /* v385 条11：专属客服二维码 */
      Math.max(0, Number(b.price) || 0), /* v633：负数价格会被原样存进去（前端 min=0 只提示不拦），这里兜一下地板价 0 */
      b.is_online ? 1 : 0,
      b.is_hidden ? 1 : 0,
      normScheduleTime(b.schedule_on),
      normScheduleTime(b.schedule_off),
      Number(b.sort) || 0,
      auth.username, /* #116：创建者（资源码可见规则用） */
      auth.username  /* v544：新增即算【谁最后动的】 */
    )
    .run();

  /* v333：新增资源后立刻清掉前台公开接口缓存 —— 否则访客那边最长要等 20 秒才看得到新资源 */
  try { await clearPublicCache(request); } catch (e) {}

  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '新增资源', String(b.title || '').trim()); } catch (e) {}
  return json({ ok: true, id: r.meta.last_row_id });
  } catch (e1) { return json({ ok: false, msg: '新增资源错误：' + (e1 && e1.message ? e1.message : String(e1)) }, 500); }
}
