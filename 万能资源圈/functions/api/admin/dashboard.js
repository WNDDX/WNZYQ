/**
 * GET /api/admin/dashboard
 * 管理后台首屏聚合接口（v313）：一次请求带回四屏首屏所需数据
 * 只包含轻量查询：产品列表第1页 + 分类列表 + 设置 + stats 总览 COUNT
 * 重的统计明细（byProduct/trend/recent/hourly）留给用户切到 stats tab 时通过 admin/stats 拉取
 * 带版本号：客户端传 ?v=lastVersion，没变则返回 { unchanged: true }
 */
import { bjRangeFilter, cleanProduct, cleanVariant, ensureBindingsTable, ensureProductColumns, ensureSoftDelete, ensureVariantColumns, json, requirePerm, versionSuffix, versionToken } from '../../_utils.js';
import { can, catScopeSQL, maskProductList, parsePerms } from '../../_perms.js';

// v317（用户 10-05 18:40）：根因→老板拍板规则1/2/3/4+优化2/3/4，v316全量返回需改回首屏只拿第一页，翻页/搜索/筛选点到才拉；修法→恢复20条分页，首屏一趟拿第一页+分类+设置+统计概览，其余前端按需拉取。
const ADMIN_PAGE_SIZE = 20;

/* v616：首屏聚合结果 60 秒记忆（键含数据版本号，改数据后版本变、立即失效）。
   原因同 admin/stats：这里一次要跑十几个查询，其中还有对 stats 表的 COUNT(*) 全表扫描，
   而每刷新一次后台、每跑一轮自动化都会重算一遍——2026-11-12 的 D1 额度就是这么被吃光的。 */
const __dashMemo = new Map();
function __dashGet(k) {
  const v = __dashMemo.get(k);
  if (v && Date.now() - v.t < 60000) return v.d;
  if (v) __dashMemo.delete(k);
  return null;
}
function __dashSet(k, d) {
  if (__dashMemo.size > 20) __dashMemo.clear();
  __dashMemo.set(k, { t: Date.now(), d });
}

/* ⚠【重复实现 · 互指】下面的 applyVariants / applyHeat / attachVariants / attachHeat / attachEnrich
   在 functions/api/admin/products.js 里有**同名同义的另一份**（products.js 那份的 attachVariants
   还额外带一个 ensureCodeIssuesTable 的建表保护——那是它自己页面要用的表，这边不需要）。
   **改这一份必须同步检查另一份**：functions/api/admin/products.js 里同名的那五个函数
   （applyVariants / applyHeat / attachVariants / attachHeat / attachEnrich，搜函数名即可定位；
   刻意不写行号——行号会随每次改动漂移，写死了就会变成误导）。
   v797 这轮批化**故意没有**抽公共模块：跨文件重构的风险（循环依赖、两处调用面各自的口径差异）
   大于收益，两份都留注释指向对方，靠注释约束而不是靠抽模块。 */

/* 富集数据整形（纯函数，无 IO）：批路径与串行回退路径共用同一份规则，避免两份实现漂移 */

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
    map[v.product_id].push(Object.assign(cleanVariant(v), { bindings: bindMap[v.id] || 0 }));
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
  } catch (e) { /* 绑定计数失败按0兜底 */ }
  return applyVariants(list, vrows, bindRows);
}

/* v732【收藏热度】：首屏那一页资源也要带 heat（后台资源列表首页就是这批数据，
   不带的话第一页永远显示【热度 0】，翻页才对——必须在这里同样批量补齐）。
   20 行只发这一条 SQL（IN + GROUP BY），不做 N+1。
   （串行版，同上——批失败时回退用。SQL 与口径一字未改。） */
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
   为什么并：线上实测同一批接口的耗时与**发出去的语句条数**近似线性（≈266ms/次往返），
   瓶颈是串行 D1 往返、不是 SQL（首屏 20 行数据、索引齐全）。这三条各自一次往返 → 合起来只走一次。
   ⚠ 可靠性红线（不能为了省往返把结果做坏）：D1 的 batch() 是**隐式事务**——批里任何一条失败，整批回滚。
     所以这里**不是**"批失败就算了"，而是 catch 里【逐条回退】到上面的串行路径
     （attachVariants / attachHeat 各自 try/catch、缺数据按 0 兜底，与改造前完全一致）。
     代价：失败时多花 3 次往返；收益：成功时省 2 次往返。任何异常下**结果不退化**。
   ⚠ 口径红线：批化只改「怎么取」，绝不动「取什么」。三条 SQL 是从上面 attachVariants / attachHeat
     原样搬过来的（含 ORDER BY sort ASC, id ASC 与 type = 'favorite' 过滤），参数顺序也原样（都是 ...ids）。
     特别注意：这里**没有**、也不许加 `__todayRange` —— 下方 overview 里的"今日收藏"是六卡计数，
     走的是另一条带北京时间区间的 SQL（在 Promise.all 里，未改动）；列表行上的 heat 沿用
     products.js 同一口径（该资源的收藏累计次数），两者本来就是两个口径。
   resource_bindings 是三条里唯一"表可能不存在"的（历史上有 ensureBindingsTable 保护），
   所以批前先把 ensure 跑掉（每 isolate 一次、幂等、内部自己吞错），不让它把整批炸掉。 */
async function attachEnrich(env, list) {
  if (!list || !list.length) return list;
  /* 无 batch 的运行时（本地 mock / 旧运行时）：直接走串行原路，不制造一次必然失败的调用 */
  if (typeof env.DB.batch !== 'function') return attachHeat(env, await attachVariants(env, list));
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  try {
    await ensureBindingsTable(env);
    const [vRes, bRes, hRes] = await env.DB.batch([
      env.DB.prepare(`SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`).bind(...ids),
      env.DB.prepare(`SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id IN (${placeholders}) GROUP BY variant_id`).bind(...ids),
      env.DB.prepare(`SELECT product_id, COUNT(*) AS n FROM stats WHERE type = 'favorite' AND product_id IN (${placeholders}) GROUP BY product_id`).bind(...ids),
    ]);
    applyVariants(list, (vRes && vRes.results) || [], (bRes && bRes.results) || []);
    applyHeat(list, (hRes && hRes.results) || []);
    return list;
  } catch (e) {
    console.error('v797 首屏富集批查询失败，逐条回退串行查询（结果不退化）:', e && e.message);
    /* 逐条回退：两条各自 try/catch 兜底（bindings 失败按 0、heat 失败按 0），variants 是硬数据照常出 */
    return attachHeat(env, await attachVariants(env, list));
  }
}

/* v7xx：数据版本串改由 _utils.js 的 versionToken() 唯一提供（与 /api/shop/home 同一份语义）。
   原来这里是本文件私有的一份实现：settings 取【COUNT(*)】、categories 取 MAX(id) ——
   于是"改一个设置的值（比如店铺名）"或"改一个分类的名字"，行数与最大 id 一字不变 ⇒ 版本串一字不变 ⇒
   客户端带同一个 ?v= 来，服务端比对相等就回 { unchanged: true } ⇒ 后台继续显示 sessionStorage 里的旧值。
   前台那边（首页）取的是【值 hash】，所以前台刷新、后台不刷新——同一个动作两种结果，
   这就是"改了没反应"类投诉的温床。现在两边都调同一个函数：
   资源数/最大更新时间 + 分类指纹（含名字/排序/父级/隐藏）+ 设置【值】hash（排除每天自变的键）。
   查询数没变多：原来 4 条并行，现在 2 条并行（versionToken 1 条 + stats 1 条）。
   为什么后台还要一段 stats 易变段：首屏六卡里的"今日浏览/咨询/解锁/收藏"必须跟着统计走，
   不带的话后台会一直显示进来那一刻的数字。这段只影响后台自己（首页不用 versionToken 的这一段）。 */
const STATS_VERSION_SQL = "SELECT COUNT(*) AS n, COALESCE(MAX(created_at), '') AS m FROM stats";
async function computeVersion(env) {
  const [base, statsRow] = await Promise.all([
    versionToken(env),
    /* stats 表在老库/未装完时可能不存在：查不到就不带易变段，版本照样稳定（不能因此变成"每次都是新版本"） */
    env.DB.prepare(STATS_VERSION_SQL).first().catch(() => null),
  ]);
  const statsSig = statsRow
    ? String(statsRow.n == null ? 0 : statsRow.n) + '_' + String(statsRow.m == null ? '' : statsRow.m)
    : '0';
  return base + versionSuffix('k', statsSig);
}

async function count(db, sql, params) {
  const r = await db.prepare(sql).bind(...(params || [])).first();
  return r ? r.n : 0;
}

/* v7xx（权限审计 H1-③）：首屏 settings 白名单——只给「这个账号真能用到」的键。
   口径与 settings.js 的**写**权限分流一一对应，避免「读得到的比能改的多」造成信息泄露：
     · 任何能进后台的人：店铺名 / Logo（这两个本来就对全体访客公开，后台顶栏也在用）
     · settings.write：整份运维键（但**永远不含 sub_freeze**——冻结总闸不给子账号看）
     · settings.contact：客服链接/群链接/三张二维码（设置信息面板要用）
     · ann.*：公告内容与弹出方式（公告面板要用）
     · batch.import：设备绑定上限（导入模板里要回填默认值）
   返回 null = 不限（超级管理员）。 */
const DASH_SETTING_PUBLIC = ['shop_name', 'shop_logo'];
const DASH_SETTING_CONTACT = ['contact_url', 'contact_qr', 'group_url', 'group_qr', 'gzh_qr'];
const DASH_SETTING_ANN = ['announcement', 'announcement_mode', 'announcements'];
const DASH_SETTING_OPS = ['resource_bind_limit'];
function dashSettingKeys(auth, perms) {
  if (!auth || auth.role === 'super') return null;
  const keys = new Set(DASH_SETTING_PUBLIC);
  if (can('settings.write', auth.role, perms)) {
    /* settings.write 在面板上是超管独占，但代码层不假设这一点：给了就按"能改就能读"放行，
       唯独 sub_freeze 例外——它只允许超管通过专用判断读改。 */
    DASH_SETTING_PUBLIC.concat(DASH_SETTING_CONTACT, DASH_SETTING_ANN, DASH_SETTING_OPS)
      .forEach((k) => keys.add(k));
    return keys;
  }
  if (can('settings.contact', auth.role, perms)) DASH_SETTING_CONTACT.forEach((k) => keys.add(k));
  if (can('ann.view', auth.role, perms) || can('ann.add', auth.role, perms) || can('ann.edit', auth.role, perms) || can('ann.del', auth.role, perms) || can('ann.hide', auth.role, perms)) {
    DASH_SETTING_ANN.forEach((k) => keys.add(k));
  }
  if (can('batch.import', auth.role, perms)) DASH_SETTING_OPS.forEach((k) => keys.add(k));
  /* 只有「公告显示方式」权限的账号（settings.mode，不含 ann.*）也要能回显这一项：
     后台 panel 的下拉框读的就是 settings.announcement_mode。 */
  if (can('settings.mode', auth.role, perms)) keys.add('announcement_mode');
  return keys;
}

export async function onRequestGet(context) {
  try { /* v440 自诊断壳 */
  const { env, request } = context;
  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'data.stats');
  if (auth instanceof Response) return auth;

  /* ===== v7xx（权限审计 H1：首屏聚合「一把梭」）=====
     原来这个接口只有一道功能锁（data.stats），范围锁 / 信息锁 / 设置白名单**一个都没有**：
       · 资源 / 分类 / 统计三条 SQL 没有任何 cid 过滤 → 只勾了「数据统计」的账号能拿到全站资源；
       · 类型走 cleanVariant 原样下发 → 别人的**明文资源码**（码=钱）直接泄露；
       · 整张 settings 表塞进响应 → 客服码 / 群码 / 公告原文全给。
     下面按 products.js / stats.js / export.js 同一套口径把三把锁补齐：
       ① 范围锁 catScopeSQL（资源 / 分类 / 统计 / 绑定数全部按授权分类过滤）
       ② 信息锁 maskProductList（与后台资源列表**同一份**打码规则，含资源码与专属内容）
       ③ 设置白名单 dashSettingKeys（只给这个账号真能用到的那几把钥匙） */
  const myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : (auth.perms || null);
  const _scope = catScopeSQL(auth.role, myPerms);
  const scopeIds = _scope ? _scope.ids : null;
  const canInfo = can('info.view', auth.role, myPerms);
  /* ⚠ 缓存键 / 客户端版本串必须带上【这个账号看得见什么】（范围 + 码范围 + 明细权限 + 账号 id）。
     原键只有 `版本|role`，所有 sub 共用一份缓存 —— 一旦响应改成按范围出数据，
     两个范围不同的账号就会互相读到对方那一份（审计 L6 说的就是这个坑）。 */
  const __scopeKey = (auth.utype === 'u' ? 'u' + auth.id : 'a')
    + '|' + (scopeIds ? scopeIds.slice().sort((x, y) => x - y).join(',') : 'all')
    + '|' + String((myPerms && myPerms.codeScope) || 'own')
    + '|' + (canInfo ? 'i' : '-');
  /* 版本串也带上范围：授权范围一被改动，客户端 sessionStorage 里的旧 v 立刻对不上 → 强制重拉一次，
     不会出现「范围已经收窄、首屏还显示旧的全站数据」。 */
  const version = (await computeVersion(env)) + versionSuffix('s', __scopeKey);
  const url = new URL(request.url);
  const clientV = url.searchParams.get('v') || '';
  if (clientV && clientV === version) {
    return json({ ok: true, unchanged: true, version });
  }
  const __dashKey = 'dash|' + version + '|' + __scopeKey;
  const __dashHit = __dashGet(__dashKey);
  if (__dashHit) return json(__dashHit);

  await ensureProductColumns(env);
  await ensureVariantColumns(env);

  const bjOffsetMs = 8 * 3600 * 1000;
  const todayBJ = new Date(Date.now() + bjOffsetMs).toISOString().slice(0, 10);
  /* v8xx（性能问题 1：4 条 date() 毁索引）：
     原来这 4 条 COUNT 写的是
       `WHERE type='view' AND date(created_at,'+8 hours') >= ? AND date(created_at,'+8 hours') <= ?`
     —— 列被 date() 包住，SQLite 只能拿 idx_stats_type_created 的**第一列** type 做等值查找，
     日期那一段退化成"把这个类型的每一行都取出来算一遍函数"。
     实测（24,000 行 / 60 天，'view' 占一半）：改前 50 次合计 350.5 ms，改后 1.1 ms（≈300×），
     计划从 `SEARCH ... USING COVERING INDEX (type=?)` 变成
     `SEARCH ... USING COVERING INDEX (type=? AND created_at>? AND created_at<?)`。
     改法照抄 admin/stats.js 的 v788 写法：+8 时区补偿在应用层算成 UTC 边界（_utils.bjRangeFilter，
     全项目只此一份实现），SQL 里只做裸列比较，且右边界用左闭右开 `<` 避免 23:59:59 漏数据。
     ⚠ 这 4 条在 Promise.all 里，参数顺序必须与 SQL 文本顺序一致：
     先是时间区间两个参数，再是 statIn 的范围锁参数。 */
  const __todayRange = bjRangeFilter('created_at', todayBJ, todayBJ);
  /* 范围片段（super 时全部为空串，SQL 与既有口径一字不差） */
  const _sp = scopeIds || [];
  const pIn = scopeIds ? ' AND cid IN (' + scopeIds.map(() => '?').join(',') + ')' : '';
  const cIn = scopeIds ? ' AND c.id IN (' + scopeIds.map(() => '?').join(',') + ')' : '';
  /* 统计 / 绑定计数只算「属于授权分类的资源」的行（与 stats.js 的 scopeJoin 同口径）。
     ⚠ 两条片段不能混用：statIn 以 ` AND ` 开头（接在已有的 WHERE 后面），
     bindWhere 是 ` WHERE `（resource_bindings 那条原来没有 WHERE 子句）。 */
  const statIn = scopeIds ? ' AND product_id IN (SELECT id FROM products WHERE deleted_at IS NULL AND cid IN (' + scopeIds.map(() => '?').join(',') + '))' : '';
  const bindWhere = scopeIds ? ' WHERE product_id IN (SELECT id FROM products WHERE deleted_at IS NULL AND cid IN (' + scopeIds.map(() => '?').join(',') + '))' : '';

  // v313：全部子查询并行——只保留首屏真正需要的轻量数据
  // stats 仅保留 overview COUNT（六卡数字），去掉 byProduct/trend/recent/hourly 等重查询
  const [countRes, { results: prodRows }, { results: catRows }, { results: setRows },
    oProducts, oOnline, oHidden, oViews, oContacts, oUnlocks, oBindings, oFavorites] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL' + pIn).bind(..._sp).first(),
    env.DB.prepare('SELECT * FROM products WHERE deleted_at IS NULL' + pIn + ' ORDER BY sort ASC, id DESC LIMIT ? OFFSET ?').bind(..._sp, ADMIN_PAGE_SIZE, 0).all(), // v317：首屏只拿第一页
    env.DB.prepare(
      `SELECT c.id, c.name, c.sort, c.parent_id, c.is_hidden,
              (SELECT COUNT(*) FROM products p WHERE p.cid = c.id AND p.deleted_at IS NULL) AS cnt
       FROM categories c WHERE c.deleted_at IS NULL${cIn}
       ORDER BY c.sort ASC, c.id ASC`
    ).bind(..._sp).all(),
    env.DB.prepare('SELECT key, value FROM settings').all(),
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL' + pIn, _sp),
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE is_online = 1 AND is_hidden = 0 AND deleted_at IS NULL' + pIn, _sp),
    /* v734（QA 首屏【隐藏 52 → 2】闪一下）：这里原来是
         `WHERE is_online = 0 OR is_hidden = 1 AND deleted_at IS NULL`
       SQL 的 AND 优先级高于 OR ⇒ 实际等价于
         `is_online = 0 OR (is_hidden = 1 AND deleted_at IS NULL)`
       前半句没有 deleted_at 过滤，于是【已软删且已下架】的历史行全被算成隐藏（线上 52）。
       而 admin/stats 的口径是 `deleted_at IS NULL AND (is_online = 0 OR is_hidden = 1)`（= 2）。
       两个接口口径不一致 → 前端先按 52 渲染、再被 stats 纠正，首屏闪一下。
       修法：括号补齐，与 admin/stats 完全同一口径。 */
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL AND (is_online = 0 OR is_hidden = 1)' + pIn, _sp),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'view'${__todayRange.sql}` + statIn, [...__todayRange.params, ..._sp]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'contact'${__todayRange.sql}` + statIn, [...__todayRange.params, ..._sp]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'resource_unlock'${__todayRange.sql}` + statIn, [...__todayRange.params, ..._sp]),
    count(env.DB, 'SELECT COUNT(*) AS n FROM resource_bindings' + bindWhere, _sp),
    /* v735 条8 D6：收藏热度改成与上面三项**完全同一个机制**——北京时间"今天"。
       （v732 时这里是全表累计 `COUNT(*) WHERE type='favorite'`，不受时间条件影响，
        所以老板看到"时间是根据哪里统计的啊，并不是一直都是默认60天"——确实是固定口径。
        dashboard 是首屏聚合，没有 range 参数，和浏览/咨询/解锁一样先给"今日"；
        切到数据统计页时由 admin/stats 按 1天/7天/30天/自定义 覆盖成区间值。） */
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'favorite'${__todayRange.sql}` + statIn, [...__todayRange.params, ..._sp]),
  ]);

  const total = countRes ? countRes.n : 0;
  /* ② 信息锁：与后台资源列表同一份打码规则（v7xx：收敛到 _perms.maskProductList）
     ⚠ 顺序不能反：必须【先富集、再打码】——attachEnrich 会把 variants（含明文资源码）
       和 heat 挂到对象上，而 maskProductList 才负责按权限把资源码/专属内容抹掉。
       反过来写就等于把没打码的对象先漏出去（信息锁失效）。
     v797：三层串行（attachVariants → attachHeat → maskProductList）里的前两层已并成
       attachEnrich 的**一次** batch 往返，来回从 3 次降到 1 次；maskProductList 是纯内存函数、不发请求。 */
  const products = maskProductList(auth, await attachEnrich(env, prodRows.map(cleanProduct)));

  /* 【全部】(id=0) 的计数直接用上面已经算好的 total —— 它就是"这个账号范围内的资源总数"，
     不再多跑一条全站 COUNT（原来那条既漏了范围，又多一次 D1 往返）。 */
  const categories = (catRows || []).map((c) => {
    if (Number(c.id) === 0) c.cnt = total;
    return c;
  });

  /* ③ 设置白名单（super = null = 全给，与原来一致） */
  const settings = {};
  const __allowSet = dashSettingKeys(auth, myPerms);
  for (const r of (setRows || [])) {
    if (__allowSet === null || __allowSet.has(r.key)) settings[r.key] = r.value;
  }

  const overview = {
    products: oProducts,
    online: oOnline,
    /* v735 条8 补充52（lead 定 A）：字段名 hidden → invisible。
       为什么改名而不是只加注释：注释只有写代码的人看，字段名会出现在接口响应、日志、以后新人眼前。
       口径是【不可见总数 = 已下架 + 已隐藏】（is_online=0 OR is_hidden=1），不是【只数 is_hidden】。
       改名前已确认**前端无任何消费方**（grep ov.hidden / overview.hidden 为空），零影响。 */
    invisible: oHidden,
    views: oViews,
    contacts: oContacts,
    resource_unlocks: oUnlocks,
    bindings: oBindings,
    /* v732：收藏热度（累计次数，≈热度不是人数）。前端卡片小字标注口径。 */
    favorites: oFavorites,
  };

  const __dashPayload = {
    ok: true,
    version,
    products: {
      list: products,
      total,
      page: 1,
      page_size: ADMIN_PAGE_SIZE, // v317：首屏第一页
      total_pages: Math.ceil(total / ADMIN_PAGE_SIZE)
    },
    categories,
    settings,
    stats: {
      overview,
      // v313：首屏不返回重统计明细，留给 admin/stats 按需拉取
    }
  };
  __dashSet(__dashKey, __dashPayload); /* v616：60 秒内同版本不再重算 */
  return json(__dashPayload);
  } catch (e) {
    return json({ ok: false, msg: '接口错误：' + (e && e.message || String(e)) }); /* v440 自诊断：线上真库错误直出 */
  }
}
