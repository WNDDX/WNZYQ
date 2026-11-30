/**
 * GET /api/admin/dashboard
 * 管理后台首屏聚合接口（v313）：一次请求带回四屏首屏所需数据
 * 只包含轻量查询：产品列表第1页 + 分类列表 + 设置 + stats 总览 COUNT
 * 重的统计明细（byProduct/trend/recent/hourly）留给用户切到 stats tab 时通过 admin/stats 拉取
 * 带版本号：客户端传 ?v=lastVersion，没变则返回 { unchanged: true }
 */
import { cleanProduct, cleanVariant, ensureBindingsTable, ensureProductColumns, ensureSoftDelete, ensureVariantColumns, json, requirePerm } from '../../_utils.js';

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
  } catch (e) { /* 绑定计数失败按0兜底 */ }
  const map = {};
  for (const v of (vrows || [])) {
    if (!map[v.product_id]) map[v.product_id] = [];
    map[v.product_id].push(Object.assign(cleanVariant(v), { bindings: bindMap[v.id] || 0 }));
  }
  list.forEach((p) => { p.variants = map[p.id] || []; });
  return list;
}

/* v732「收藏热度」：首屏那一页资源也要带 heat（后台资源列表首页就是这批数据，
   不带的话第一页永远显示「热度 0」，翻页才对——必须在这里同样批量补齐）。
   20 行只发这一条 SQL（IN + GROUP BY），不做 N+1。 */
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

// 计算数据版本（Beijing 时间口径）
async function computeVersion(env) {
  const [pRow, cRow, sRow, setRow] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(updated_at),'') AS m FROM products WHERE deleted_at IS NULL").first(),
    // v313：categories 表无 created_at，用 MAX(id) 反映增删变化
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(id),'') AS m FROM categories WHERE deleted_at IS NULL").first(),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(created_at),'') AS m FROM stats").first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM settings").first(),
  ]);
  return `a${pRow.n}_${pRow.m}_c${cRow.n}_${cRow.m}_s${sRow.n}_${sRow.m}_st${setRow.n}`;
}

async function count(db, sql, params) {
  const r = await db.prepare(sql).bind(...(params || [])).first();
  return r ? r.n : 0;
}

export async function onRequestGet(context) {
  try { /* v440 自诊断壳 */
  const { env, request } = context;
  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'data.stats');
  if (auth instanceof Response) return auth;

  const version = await computeVersion(env);
  const url = new URL(request.url);
  const clientV = url.searchParams.get('v') || '';
  if (clientV && clientV === version) {
    return json({ ok: true, unchanged: true, version });
  }
  const __dashKey = 'dash|' + version + '|' + (auth.role || '');
  const __dashHit = __dashGet(__dashKey);
  if (__dashHit) return json(__dashHit);

  await ensureProductColumns(env);
  await ensureVariantColumns(env);

  const pageSize = ADMIN_PAGE_SIZE;
  const bjOffsetMs = 8 * 3600 * 1000;
  const todayBJ = new Date(Date.now() + bjOffsetMs).toISOString().slice(0, 10);

  // v313：全部子查询并行——只保留首屏真正需要的轻量数据
  // stats 仅保留 overview COUNT（六卡数字），去掉 byProduct/trend/recent/hourly 等重查询
  const [countRes, { results: prodRows }, { results: catRows }, { results: setRows },
    oProducts, oOnline, oHidden, oViews, oContacts, oUnlocks, oBindings, oFavorites] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL').first(),
    env.DB.prepare('SELECT * FROM products WHERE deleted_at IS NULL ORDER BY sort ASC, id DESC LIMIT ? OFFSET ?').bind(ADMIN_PAGE_SIZE, 0).all(), // v317：首屏只拿第一页
    env.DB.prepare(
      `SELECT c.id, c.name, c.sort, c.parent_id, c.is_hidden,
              (SELECT COUNT(*) FROM products p WHERE p.cid = c.id AND p.deleted_at IS NULL) AS cnt
       FROM categories c WHERE c.deleted_at IS NULL
       ORDER BY c.sort ASC, c.id ASC`
    ).all(),
    env.DB.prepare('SELECT key, value FROM settings').all(),
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL'),
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE is_online = 1 AND is_hidden = 0 AND deleted_at IS NULL'),
    /* v734（QA 首屏「隐藏 52 → 2」闪一下）：这里原来是
         `WHERE is_online = 0 OR is_hidden = 1 AND deleted_at IS NULL`
       SQL 的 AND 优先级高于 OR ⇒ 实际等价于
         `is_online = 0 OR (is_hidden = 1 AND deleted_at IS NULL)`
       前半句没有 deleted_at 过滤，于是「已软删且已下架」的历史行全被算成隐藏（线上 52）。
       而 admin/stats 的口径是 `deleted_at IS NULL AND (is_online = 0 OR is_hidden = 1)`（= 2）。
       两个接口口径不一致 → 前端先按 52 渲染、再被 stats 纠正，首屏闪一下。
       修法：括号补齐，与 admin/stats 完全同一口径。 */
    count(env.DB, 'SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL AND (is_online = 0 OR is_hidden = 1)'),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'view' AND date(created_at, '+8 hours') >= ? AND date(created_at, '+8 hours') <= ?`, [todayBJ, todayBJ]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'contact' AND date(created_at, '+8 hours') >= ? AND date(created_at, '+8 hours') <= ?`, [todayBJ, todayBJ]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'resource_unlock' AND date(created_at, '+8 hours') >= ? AND date(created_at, '+8 hours') <= ?`, [todayBJ, todayBJ]),
    count(env.DB, 'SELECT COUNT(*) AS n FROM resource_bindings'),
    /* v735 条8 D6：收藏热度改成与上面三项**完全同一个机制**——北京时间"今天"。
       （v732 时这里是全表累计 `COUNT(*) WHERE type='favorite'`，不受时间条件影响，
        所以老板看到"时间是根据哪里统计的啊，并不是一直都是默认60天"——确实是固定口径。
        dashboard 是首屏聚合，没有 range 参数，和浏览/咨询/解锁一样先给"今日"；
        切到数据统计页时由 admin/stats 按 1天/7天/30天/自定义 覆盖成区间值。） */
    count(env.DB, `SELECT COUNT(*) AS n FROM stats WHERE type = 'favorite' AND date(created_at, '+8 hours') >= ? AND date(created_at, '+8 hours') <= ?`, [todayBJ, todayBJ]),
  ]);

  const total = countRes ? countRes.n : 0;
  const products = await attachHeat(env, await attachVariants(env, prodRows.map(cleanProduct)));

  let totalProducts = 0;
  try {
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE deleted_at IS NULL').first();
    totalProducts = row ? row.n : 0;
  } catch (e) {}
  const categories = (catRows || []).map((c) => {
    if (Number(c.id) === 0) c.cnt = totalProducts;
    return c;
  });

  const settings = {};
  for (const r of setRows) settings[r.key] = r.value;

  const overview = {
    products: oProducts,
    online: oOnline,
    /* v735 条8 补充52（lead 定 A）：字段名 hidden → invisible。
       为什么改名而不是只加注释：注释只有写代码的人看，字段名会出现在接口响应、日志、以后新人眼前。
       口径是「不可见总数 = 已下架 + 已隐藏」（is_online=0 OR is_hidden=1），不是「只数 is_hidden」。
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
