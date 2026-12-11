/**
 * GET  /api/admin/products        → 全部资源列表（含隐藏），管理后台用
 * POST /api/admin/products        → 新增资源（需登录）
 * body: { cid, title, desc, detail, img, detailImages[], detailVideos[], contactUrl, is_online, sort }
 * R303（09-30）：GET 支持分页按页拉取（page + page_size），支持筛选（kw / cid / status）
 */
import { cleanProduct, cleanVariant, clearPublicCache, ensureAdminUsers, ensureBindingsTable, ensureCodeIssuesTable, ensureProductColumns, ensureSoftDelete, ensureUpdatedBy, ensureVariantColumns, json, readJSON, normScheduleTime, requireAuth, requirePerm, checkContactUrl } from '../../_utils.js';
import { catScopeSQL, catAllowed, parsePerms, maskProductList } from '../../_perms.js';

/* 富集数据整形（纯函数，无 IO）：批路径与串行回退路径共用同一份规则，避免两份实现漂移 */

/* ⚠【重复实现 · 互指】下面的 applyVariants / applyHeat / attachVariants / attachHeat / attachEnrich
   在 functions/api/admin/dashboard.js 里有**同名同义的另一份**（dashboard 那份的 attachVariants
   不带本文件的 ensureCodeIssuesTable —— 那是本页发码/台账才需要的表，dashboard 不需要）。
   **改这一份必须同步检查另一份**：functions/api/admin/dashboard.js 里同名的那五个函数
   （applyVariants / applyHeat / attachVariants / attachHeat / attachEnrich，搜函数名即可定位；
   刻意不写行号——行号会随每次改动漂移，写死了就会变成误导）。
   v797 这轮批化**故意没有**抽公共模块：跨文件重构的风险（循环依赖、两处调用面各自的口径差异）
   大于收益，两份都留注释指向对方，靠注释约束而不是靠抽模块。 */

/** 把 variants 行 + 绑定计数行整形挂到 list 上。
 * @param {Array} list 资源列表（会被原地写入 variants）
 * @param {Array} vrows product_variants 行
 * @param {Array} bindRows { variant_id, n } 行
 * @returns {Array} 同一个 list
 */
function applyVariants(list, vrows, bindRows) {
  const bindMap = {};
  (bindRows || []).forEach((r) => { bindMap[r.variant_id] = r.n; });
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

/** 把收藏热度挂到 list 上（缺数据按 0）。
 * @param {Array} list 资源列表（会被原地写入 heat）
 * @param {Array} hrows { product_id, n } 行
 * @returns {Array} 同一个 list
 */
function applyHeat(list, hrows) {
  const heatMap = {};
  (hrows || []).forEach((r) => { heatMap[r.product_id] = r.n || 0; });
  list.forEach((p) => { p.heat = heatMap[p.id] || 0; });
  return list;
}

/* 串行版（v797 起只作为【批失败时的逐条回退路径】，行为与改造前逐字节一致）：
   给资源列表批量挂上各自的类型（后台需要看到类型/资源码状态、导出资源类型表） */
async function attachVariants(env, list) {
  if (!list || !list.length) return list;
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  const { results: vrows } = await env.DB.prepare(
    `SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`
  ).bind(...ids).all();
  let bindRows = [];
  try {
    await ensureBindingsTable(env);
    const r = await env.DB.prepare(
      `SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id IN (${placeholders}) GROUP BY variant_id`
    ).bind(...ids).all();
    bindRows = (r && r.results) || [];
  } catch (e) { console.error('R113 绑定计数批量查询失败（按0兜底）:', e && e.message); }
  await ensureCodeIssuesTable(env);
  return applyVariants(list, vrows, bindRows);
}

/* v732【收藏热度】：一次批量统计本页所有资源的收藏上报次数（串行版，同上——批失败时回退用）。
   硬性要求：不能 N+1 —— 20 行只发这一条 SQL（IN + GROUP BY），缺数据的资源按 0 兜底。
   口径：stats.type='favorite' 的记录数 ≈ 热度（同 IP+同资源 1 小时去重、取消不扣），不是人数。 */
async function attachHeat(env, list) {
  if (!list || !list.length) return list;
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  let hrows = [];
  try {
    const r = await env.DB.prepare(
      `SELECT product_id, COUNT(*) AS n FROM stats
       WHERE type = 'favorite' AND product_id IN (${placeholders})
       GROUP BY product_id`
    ).bind(...ids).all();
    hrows = (r && r.results) || [];
  } catch (e) { console.error('v732 收藏热度批量统计失败（按0兜底）:', e && e.message); }
  return applyHeat(list, hrows);
}

/* v797【降往返】：三条富集查询（variants / bindings / heat）并成一次 D1 batch()。
   为什么要并：线上实测 GET /api/admin/products 耗时与**发出去的语句条数**近似线性（≈266ms/条），
   瓶颈是串行 D1 往返、不是 SQL（17 行数据、索引齐全）。这三条各自一次往返 → 合起来只走一次。
   ⚠ 可靠性红线（不能为了省往返把结果做坏）：D1 的 batch() 是**隐式事务**——批里任何一条失败，整批回滚。
     所以这里**不是**"批失败就算了"，而是 catch 里【逐条回退】到上面的串行路径
     （attachVariants / attachHeat 各自 try/catch、缺数据按 0 兜底，与改造前完全一致）。
     代价：失败时多花 2 次往返；收益：成功时省 2 次往返。任何异常下**结果不退化**。
   resource_bindings 是三条里唯一"表可能不存在"的（历史上有 ensureBindingsTable 保护），
   所以批前先把两个 ensure 跑掉（都是每 isolate 一次、幂等、内部自己吞错），不让它把整批炸掉。 */
async function attachEnrich(env, list) {
  if (!list || !list.length) return list;
  /* 无 batch 的运行时（本地 mock / 旧运行时）：直接走串行原路，不制造一次必然失败的调用 */
  if (typeof env.DB.batch !== 'function') return attachHeat(env, await attachVariants(env, list));
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  try {
    await ensureBindingsTable(env);
    await ensureCodeIssuesTable(env);
    const [vRes, bRes, hRes] = await env.DB.batch([
      env.DB.prepare(`SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`).bind(...ids),
      env.DB.prepare(`SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id IN (${placeholders}) GROUP BY variant_id`).bind(...ids),
      env.DB.prepare(`SELECT product_id, COUNT(*) AS n FROM stats WHERE type = 'favorite' AND product_id IN (${placeholders}) GROUP BY product_id`).bind(...ids),
    ]);
    applyVariants(list, (vRes && vRes.results) || [], (bRes && bRes.results) || []);
    applyHeat(list, (hRes && hRes.results) || []);
    return list;
  } catch (e) {
    console.error('v797 富集批查询失败，逐条回退串行查询（结果不退化）:', e && e.message);
    /* 逐条回退：两条各自 try/catch 兜底（bindings 失败按 0、heat 失败按 0），variants 是硬数据照常出 */
    return attachHeat(env, await attachVariants(env, list));
  }
}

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
    const list = maskList(auth, await attachEnrich(env, results.map(cleanProduct)));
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
    list: maskList(auth, await attachEnrich(env, pageRes.rows.map(cleanProduct))),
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
