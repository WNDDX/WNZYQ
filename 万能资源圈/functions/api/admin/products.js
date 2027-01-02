/**
 * GET  /api/admin/products        → 全部资源列表（含隐藏），管理后台用
 * POST /api/admin/products        → 新增资源（需登录）
 * body: { cid, title, desc, detail, img, detailImages[], detailVideos[], contactUrl, is_online, sort }
 * R303（09-30）：GET 支持分页按页拉取（page + page_size），支持筛选（kw / cid / status）
 */
import { cleanProduct, clearPublicCache, ensureAdminUsers, ensureProductColumns, ensureSoftDelete, ensureUpdatedBy, ensureVariantColumns, json, readJSON, checkSchedule, toFlag, toCid, requireAuth, requirePerm, checkContactUrl } from '../../_utils.js';
import { catScopeSQL, catAllowed, parsePerms, maskProductList } from '../../_perms.js';
import { attachEnrich } from '../../_enrich.js';
import { PRODUCT_TITLE_MAX, categoryExists, lengthLimitMsg, checkPrice, checkSort, failBody } from '../../_validate.js';

/* 富集（variants / bindings / heat）已抽到 functions/_enrich.js（v800）：本文件与
   dashboard.js 不再各写一份，只在下面两个调用点调用同一个 attachEnrich（批化 + 失败逐条回退都在那边）。
   ⚠ 本页特有的口径在这里声明，别搬进公共模块：资源页要发码/查台账，所以需要 code_issues 表兜底；
   串行 bindings 计数失败要在日志里留痕（R113，历史上就是靠它定位的）。 */
const PAGE_ENRICH_OPTS = { needCodeIssues: true, verboseBindLog: true };

/* ===== v7.41（ADV-06）：新增资源 5 秒幂等窗 =====
   背景（报告 ADV-06 / 规范 §37.5）：同秒 5 个并发 POST 同名 → 5 条同名资源（ids 533–537），连点/网络重试即重复入库。
   口径（自选并固定，别再改）：同账号 + 同标题 + 同分类 在 5 秒内重复 POST → **返回已存在那条**（200 { ok:true, id, duplicate:true }），
     不像 409 那样让前端弹错（幂等重试的调用方拿到的始终是同一个 id）；若首条仍在写库中（同一 isolate 并发）则等它落库后回它的 id，
     等不到才回 409「数据未变」。只按「标题+分类」判，不同名资源快速连续创建互不影响（key 含标题）。
   两层：
     ① 进程内闸门 _createGate（同一 isolate 的并发请求：检查+占位是同步的，先到者占位、后到者等同一条的 id）——
        CF 多 isolate 并发全靠它兜不住；
     ② 跨 isolate 兜底：占位后查一次库（同 created_by + 标题 + cid + 最近 5 秒），命中说明别的 isolate 刚插过 → 直接回那条。
   5 秒后闸门自清（_pruneCreateGate），内存不涨。 */
const CREATE_DEDUP_MS = 5000;
const _createGate = new Map(); /* key -> { ts, idPromise } */
function _pruneCreateGate(now) {
  if (_createGate.size < 64) return;
  for (const [k, v] of _createGate) { if (now - v.ts >= CREATE_DEDUP_MS) _createGate.delete(k); }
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
    /* v7.12（B-10）：500 不再回显内部原始错误（驱动/列名），只给通用文案 + 可对日志的 ref */
    return json(failBody('加载资源列表', e, '加载异常'), 500);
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
  /* 问题 9（规范 OPT-01）：资源标题上限 100 字（与 admin.html maxlength / admin-data.js limits 同口径） */
  { const _tErr = lengthLimitMsg(String(b.title || '').trim(), PRODUCT_TITLE_MAX, '资源标题'); if (_tErr) return json({ ok: false, msg: _tErr }, 400); }
  if (!String(b.title || '').trim()) return json({ ok: false, msg: '请先填写' }, 400);
  /* DEF-02：写入 products.cid 前校验分类存在（cid=0 放行；不存在/已删 → 400）。
     批量导入走同一个 POST（bulkImport=1），因此同样受此校验保护。 */
  /* v7.41（ADV-04）：原来 `Number(b.cid) || 0` 把 "abc" 静默归一成 0（未分类）还回 200；
     现在走 toCid：null/'' → 0（合法未分类），其余必须是非负整数，否则 400「数据失效」（与 cid=99999 / -1 同口径）。 */
  const _cidR = toCid(b.cid);
  if (!_cidR.ok) return json({ ok: false, msg: '数据失效' }, 400);
  const _cid = _cidR.value;
  if (!(await categoryExists(env, _cid))) return json({ ok: false, msg: '数据失效' }, 400);
  /* #116 范围锁：子账号只能新增到授权分类 */
  if (auth.role !== 'super' && !catAllowed(_cid, auth.role, typeof auth.perms === 'string' ? parsePerms(auth.perms) : null)) {
    return json({ ok: false, msg: '该功能未开放' }, 403);
  }

  /* ===== v7.12（B-04 数值边界）：price / sort 必须有上界 =====
     第一轮审计：`{"sort":1e18}`、`{"price":1e30}` 都能 200 落库，随后整表读不出来。
     口径：只校验**这次真的传了**的字段（没传按默认 0/1），非法一律 400 并点名。 */
  let _price = 0;
  if (b.price !== undefined && b.price !== null && b.price !== '') {
    const _p = checkPrice(b.price, '价格');
    if (!_p.ok) return json({ ok: false, msg: _p.msg, key: 'price' }, 400);
    _price = _p.value;
  }
  let _sort = 0;
  if (b.sort !== undefined && b.sort !== null && b.sort !== '') {
    const _s = checkSort(b.sort, '排序值');
    if (!_s.ok) return json({ ok: false, msg: _s.msg, key: 'sort' }, 400);
    _sort = _s.value;
  }

  /* ===== v7.41（ADV-03）：布尔开关统一 toFlag =====
     字符串 "0"/"false" 必须落 0（原来 `b.is_online ? 1 : 0` 把 "0" 当真 → 写 0 得 1，被上架的同时被隐藏）；
     true/1/'1' → 1；false/0/'0'/''/null/undefined → 0；其余（"abc"、2 等）一律 400「数据失效」。
     PUT 与状态变更判定（products/[id].js）共用同一个 toFlag；Excel 批量导入走的就是本 POST，同样生效。 */
  const _flagOnline = toFlag(b.is_online);
  const _flagHidden = toFlag(b.is_hidden);
  if (_flagOnline < 0 || _flagHidden < 0) {
    return json({ ok: false, msg: '数据失效', key: _flagOnline < 0 ? 'is_online' : 'is_hidden' }, 400);
  }
  /* ===== v7.41（ADV-05）：定时上下架时间严格校验 =====
     非空必须是合法 YYYY-MM-DDTHH:MM（真实日期）；两端同在时要求 off > on；否则 400。
     只拦新写，不迁移历史脏值。PUT 走同一个 checkSchedule。 */
  const _sched = checkSchedule(b.schedule_on, b.schedule_off);
  if (!_sched.ok) return json({ ok: false, msg: '数据失效', key: _sched.key }, 400);

  var ci = b.cover_images;
  /* v7.12（R-08）：POST 只读 `cover_images`，而 PUT 同时接受 `coverImages` 与 `cover_images` ——
     同一族接口两种字段名，新建这条路只认蛇形（传 camelCase → 200 但落库 '[]' 静默丢弃）。
     现在与 PUT 同口径：两个别名都接（蛇形优先）。 */
  if (ci === undefined || ci === null) ci = b.coverImages;
  if (typeof ci === 'string') { try { ci = JSON.parse(ci); } catch (e) { ci = []; } }
  if (!Array.isArray(ci)) ci = [];
  ci = ci.filter(function (u) { return typeof u === 'string' && u.trim(); });
  const coverImages = JSON.stringify(ci);

  const detailImages = JSON.stringify(Array.isArray(b.detailImages) ? b.detailImages : []);
  const detailVideos = JSON.stringify(Array.isArray(b.detailVideos) ? b.detailVideos : []);

  /* ===== v8xx（老板：专属客服「自定义弹窗」开关，默认关闭）=====
     contactCustom 没显式给值时，按【与迁移同一条判据】推断：
       带了 contactUrl / contactQr = 老口径（有值就生效）→ 1；两样都没带 → 0（跟全局）。
     这条只对「完全不知道有开关这回事」的调用方生效（Excel 批量导入、跑脚本建资源），
     它们过去传了客服链接就生效，现在必须仍然生效，否则就是静默的存量行为变更。
     后台编辑表单自己会显式传 0/1（开关关着时也传 0，链接/二维码的值照样随包发、只是不生效），
     所以不受这条推断影响 —— 老板要的「新建资源默认关闭」由表单那一侧保证。 */
  const _ccGiven = (b.contactCustom !== undefined && b.contactCustom !== null);
  const contactCustom = _ccGiven
    ? (b.contactCustom ? 1 : 0)
    : ((String(b.contactUrl || '').trim() || String(b.contactQr || '').trim()) ? 1 : 0);

  /* ===== v7.41（ADV-06）：5 秒幂等窗（详见文件上方 _createGate 说明）===== */
  const _titleTrim = String(b.title || '').trim();
  const _gateKey = auth.username + '\u0002' + _titleTrim + '\u0002' + _cid;
  const _nowMs = Date.now();
  _pruneCreateGate(_nowMs);
  const _prevGate = _createGate.get(_gateKey);
  if (_prevGate && (_nowMs - _prevGate.ts) < CREATE_DEDUP_MS) {
    /* 同一 isolate 的重复提交（连点/并发）：等同一条落库拿它的 id（最多等 1.5s），拿不到才回 409 */
    let _pid = null;
    try { _pid = await Promise.race([_prevGate.idPromise, new Promise((res) => setTimeout(() => res(null), 1500))]); } catch (eGate) { _pid = null; }
    if (_pid) return json({ ok: true, id: _pid, duplicate: true });
    return json({ ok: false, msg: '数据未变' }, 409);
  }
  /* 同步占位（必须在第一个 await 之前）：保证同 isolate 并发的后到者能看到这一条 */
  let _resolveGate = null;
  const _idPromise = new Promise((res) => { _resolveGate = res; });
  _createGate.set(_gateKey, { ts: _nowMs, idPromise: _idPromise });
  /* 跨 isolate 兜底：别的 isolate 刚插过同账号+同标题+同分类（5 秒内）→ 直接返回那一条，不再插 */
  let _dupHit = null;
  try {
    _dupHit = await env.DB.prepare(
      "SELECT id FROM products WHERE title = ? AND cid = ? AND created_by = ? AND deleted_at IS NULL AND created_at >= datetime('now','-5 seconds') ORDER BY id DESC LIMIT 1"
    ).bind(_titleTrim, _cid, auth.username).first();
  } catch (eDup) { _dupHit = null; }
  if (_dupHit && _dupHit.id) {
    try { _resolveGate(_dupHit.id); } catch (eRg) {}
    return json({ ok: true, id: _dupHit.id, duplicate: true });
  }

  let r;
  try {
    r = await env.DB.prepare(
      `INSERT INTO products (cid, title, "desc", detail, img, cover_images, detail_images, detail_videos, contact_url, contact_qr, contact_custom, contact_title, contact_sub, contact_btn, price, is_online, is_hidden, schedule_on, schedule_off, sort, created_by, updated_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
      .bind(
        _cid,
        _titleTrim,
        String(b.desc || ''),
        String(b.detail || ''),
        String(b.img || ''),
        coverImages,
        detailImages,
        detailVideos,
        String(b.contactUrl || ''),
        String(b.contactQr || ''), /* v385 条11：专属客服二维码 */
        contactCustom,                                   /* v8xx：自定义弹窗开关 */
        String(b.contactTitle || ''),                    /* v8xx：弹窗标题 */
        String(b.contactSub || ''),                      /* v8xx：弹窗副标题 */
        String(b.contactBtn || ''),                      /* v8xx：跳转键文字 */
        _price, /* v7.12（B-04）：已过 0~9999999.99 / 两位小数校验（原来只有 Math.max(0, …) 没有上界） */
        _flagOnline, /* v7.41（ADV-03）：已过 toFlag（0/1，字符串 "0" 不再当 1） */
        _flagHidden, /* v7.41（ADV-03）：同上 */
        _sched.on, /* v7.41（ADV-05）：已过 checkSchedule（合法 YYYY-MM-DDTHH:MM 或 null） */
        _sched.off, /* v7.41（ADV-05）：同上，且已保证 off > on */
        _sort, /* v7.12（B-04）：已过 0~999999 整数校验 */
        auth.username, /* #116：创建者（资源码可见规则用） */
        auth.username  /* v544：新增即算【谁最后动的】 */
      )
      .run();
  } catch (eIns) {
    try { _resolveGate(null); } catch (eR0) {}
    _createGate.delete(_gateKey); /* 写库失败不占窗：允许立刻重试 */
    throw eIns;
  }
  try { _resolveGate(r && r.meta ? r.meta.last_row_id : null); } catch (eR1) {}

  /* v333：新增资源后立刻清掉前台公开接口缓存 —— 否则访客那边最长要等 20 秒才看得到新资源 */
  try { await clearPublicCache(request); } catch (e) {}

  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '新增资源', _titleTrim); } catch (e) {}
  return json({ ok: true, id: r.meta.last_row_id });
  } catch (e1) { return json(failBody('新增资源', e1, '新增失败'), 500); }
}
