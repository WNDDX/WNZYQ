/**
 * GET  /api/admin/products        → 全部资源列表（含隐藏），管理后台用
 * POST /api/admin/products        → 新增资源（需登录）
 * body: { cid, title, desc, detail, img, detailImages[], detailVideos[], contactUrl, is_online, sort }
 * R303（09-30）：GET 支持分页按页拉取（page + page_size），支持筛选（kw / cid / status）
 */
import { cleanProduct, cleanVariant, clearPublicCache, ensureAdminUsers, ensureBindingsTable, ensureCodeIssuesTable, ensureProductColumns, ensureSoftDelete, ensureUpdatedBy, ensureVariantColumns, json, readJSON, normScheduleTime, requireAuth, requirePerm, checkContactUrl } from '../../_utils.js';
import { catScopeSQL, catAllowed, visibleCode, parsePerms } from '../../_perms.js';

// 给资源列表批量挂上各自的类型（后台需要看到类型/资源码状态、导出资源类型表）
async function attachVariants(env, list) {
  if (!list || !list.length) return list;
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const { results: vrows } = await env.DB.prepare(
    `SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`
  ).bind(...ids).all();
  const bindMap = {};
  try {
    await ensureBindingsTable(env);
    const { results: bindRows } = await env.DB.prepare(
      `SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id IN (${placeholders}) GROUP BY variant_id`
    ).bind(...ids).all();
    (bindRows || []).forEach((r) => { bindMap[r.variant_id] = r.n; });
  } catch (e) { console.error('R113 绑定计数批量查询失败（按0兜底）:', e && e.message); }
  await ensureCodeIssuesTable(env);
  const map = {};
  for (const v of (vrows || [])) {
    if (!map[v.product_id]) map[v.product_id] = [];
    map[v.product_id].push(Object.assign(cleanVariant(v), {
      bindings: bindMap[v.id] || 0,
    }));
  }
  list.forEach((p) => { p.variants = map[p.id] || []; });
  return list;
}

/* v732「收藏热度」：一次批量统计本页所有资源的收藏上报次数。
   硬性要求：不能 N+1 —— 20 行只发这一条 SQL（IN + GROUP BY），缺数据的资源按 0 兜底。
   口径：stats.type='favorite' 的记录数 ≈ 热度（同 IP+同资源 1 小时去重、取消不扣），不是人数。 */
async function attachHeat(env, list) {
  if (!list || !list.length) return list;
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const heatMap = {};
  try {
    const { results: hrows } = await env.DB.prepare(
      `SELECT product_id, COUNT(*) AS n FROM stats
       WHERE type = 'favorite' AND product_id IN (${placeholders})
       GROUP BY product_id`
    ).bind(...ids).all();
    (hrows || []).forEach((r) => { heatMap[r.product_id] = r.n || 0; });
  } catch (e) { console.error('v732 收藏热度批量统计失败（按0兜底）:', e && e.message); }
  list.forEach((p) => { p.heat = heatMap[p.id] || 0; });
  return list;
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
    const list = maskList(auth, await attachHeat(env, await attachVariants(env, results.map(cleanProduct))));
    return json({ ok: true, list: list, total: list.length });
  }

  // 分页查询
  const offset = (page - 1) * pageSize;
  const countRes = await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL ' + where).bind(...params).first();
  const total = countRes ? countRes.n : 0;
  const { results } = await env.DB.prepare(
    'SELECT * FROM products WHERE deleted_at IS NULL ' + where + ' ORDER BY sort ASC, id DESC LIMIT ? OFFSET ?'
  ).bind(...params, pageSize, offset).all();

  return json({
    ok: true,
    list: maskList(auth, await attachHeat(env, await attachVariants(env, results.map(cleanProduct)))),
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
   等于没打码。实测零权限范围=own 的子账号能在列表里直接看到别人资源的明文码。 */
function maskList(auth, list) {
  if (auth.role === 'super') return list;
  const perms = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
  const canInfo = !!(perms.info && perms.info.view);
  return list.map(p => {
    p.code = visibleCode(p.code, auth.role, perms, p.created_by, auth.username, p.cid);
    if (Array.isArray(p.variants)) {
      p.variants = p.variants.map(v => {
        if (!canInfo) { v.resourceCode = ''; v.resourceContent = ''; v.hasContent = false; return v; }
        const raw = String(v.resourceCode || '');
        if (!raw) return v;
        const shown = visibleCode(raw, auth.role, perms, p.created_by, auth.username, p.cid);
        if (shown !== raw) { v.resourceCode = shown; v.resourceContent = ''; v.hasContent = false; }
        return v;
      });
    }
    return p;
  });
}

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
      auth.username  /* v544：新增即算「谁最后动的」 */
    )
    .run();

  /* v333：新增资源后立刻清掉前台公开接口缓存 —— 否则访客那边最长要等 20 秒才看得到新资源 */
  try { await clearPublicCache(request); } catch (e) {}

  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '新增资源', String(b.title || '').trim()); } catch (e) {}
  return json({ ok: true, id: r.meta.last_row_id });
  } catch (e1) { return json({ ok: false, msg: '新增资源错误：' + (e1 && e1.message ? e1.message : String(e1)) }, 500); }
}
