/**
 * 富集公共模块（v800 抽公共）：把原来在 products.js 与 dashboard.js 里各写一份的
 * 「资源列表富集」（variants + bindings + heat）收成唯一一份实现。
 *
 * 为什么抽（v797 当时故意没抽，理由已不成立）：
 *   v797 把两处的富集各自批化成一次 D1 batch()，并互相留了「⚠ 重复实现 · 互指」注释，
 *   靠注释约束两份不漂移——两轮下来两份已经出现 4 处分叉（其中 1 处是真实的语句差异、
 *   3 处是日志文案差异），而"改一份要记得改另一份"这种约束在线上出问题前根本不会报警。
 *   现在两处只是把同一份逻辑搬走，**口径一条没动**（下面「刻意保留的差异」逐条列出）。
 *
 * 对外只导出一个 attachEnrich —— 串行版（attachVariants / attachHeat）、
 * 整形版（applyVariants / applyHeat）**故意不导出**：它们只服务于「批失败时的逐条回退」
 * 与「无 batch 运行时的退化路径」，一旦能被外部调用，就又有人会在新接口里写出 N+1 的串行版。
 *
 * ⚠ 刻意保留的两处「非等价」（不是遗漏，是口径）：
 *   ① needCodeIssues：products 后台的资源页要发码/查台账，所以它调这个函数时连带
 *      ensureCodeIssuesTable 建表兜底；dashboard 首屏不看 code_issues，**不跑**这条
 *      （跑了就是白多一条 D1 往返 + 建一张用不到的表）。
 *   ② label / verboseBindLog：两处线上日志原文案不同（'v797 富集批查询失败' /
 *      'v797 首屏富集批查询失败'；products 的串行 bindings 失败打 R113，dashboard 静默）。
 *      日志也是接口，改了就变成"事故复盘时对不上历史日志"，所以用选项原样保留。
 *   除了这两条，SQL 文本、参数顺序、语句执行顺序、回退结构**逐字节相同**。
 *
 * 红线（改这个文件前先读完）：
 *   · 三条 SQL 只搬位置，一个字不许改（含 `ORDER BY sort ASC, id ASC` 与 `type = 'favorite'` 过滤）；
 *   · heat 是**全表累计**收藏次数（≈热度，不是人数），**不许**加 created_at 时间区间。
 *     首屏六卡里的「今日收藏」是另一个口径（dashboard 的 overview.favorites，走 bjRangeFilter），
 *     它根本不在富集链上——把两者合并是本文件最容易犯的错，也是当年 dashboard 出过的错；
 *   · D1 的 batch() 是隐式事务：批里任何一条失败，整批回滚。所以批失败**不是**"算了"，
 *     而是逐条回退到串行路径（各自 try/catch、缺数据按 0 兜底）。任何异常下结果不退化；
 *   · resource_bindings 是三条里唯一"表可能不存在"的 → 批前必须先把 ensureBindingsTable 跑掉
 *     （每 isolate 一次、幂等、内部自己吞错），不让它把整批炸掉；
 *   · 本函数会把 variants（含**明文资源码**）与 heat 挂到对象上，调用方**必须**在它之后才调
 *     maskProductList 打码。顺序反了 = 明文码直接漏给子账号（信息锁失效）。
 */
import { cleanVariant, ensureBindingsTable, ensureCodeIssuesTable } from './_utils.js';

/**
 * 把 variants 行 + 绑定计数行整形挂到 list 上。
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

/**
 * 把收藏热度挂到 list 上（缺数据按 0）。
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

/**
 * 串行版：给资源列表批量挂上各自的类型 + 绑定数（**只用于批失败回退 / 无 batch 运行时**）。
 * @param {object} env Pages 环境（env.DB）
 * @param {Array} list 资源列表
 * @param {{needCodeIssues?: boolean, verboseBindLog?: boolean}} [opts] 见 attachEnrich
 * @returns {Promise<Array>} 同一个 list
 */
async function attachVariants(env, list, opts) {
  if (!list || !list.length) return list;
  const o = opts || {};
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
  } catch (e) {
    /* 绑定计数失败按 0 兜底（结果不退化）。要不要留痕是调用方的口径：products 一直打 R113，
       dashboard 一直是静默的 —— 这里用 verboseBindLog 原样保留，别"统一"掉。 */
    if (o.verboseBindLog) console.error('R113 绑定计数批量查询失败（按0兜底）:', e && e.message);
  }
  if (o.needCodeIssues) await ensureCodeIssuesTable(env);
  return applyVariants(list, vrows, bindRows);
}

/**
 * 串行版：【收藏热度】一次批量统计 list 里所有资源的收藏上报次数。
 * 硬性要求：不能 N+1 —— N 行只发这一条 SQL（IN + GROUP BY），缺数据的资源按 0 兜底。
 * 口径：stats.type='favorite' 的记录数 ≈ 热度（同 IP+同资源 1 小时去重、取消不扣），不是人数。
 * **全表累计，不带 created_at 区间**。
 * @param {object} env Pages 环境（env.DB）
 * @param {Array} list 资源列表
 * @returns {Promise<Array>} 同一个 list
 */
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

/**
 * 资源列表富集（**唯一入口**）：三条富集查询（variants / bindings / heat）并成一次 D1 batch()。
 *
 * 为什么并：线上实测同一个接口的耗时与**发出去的语句条数**近似线性（≈266ms/次往返），
 * 瓶颈是串行 D1 往返、不是 SQL（一页 20 行数据、索引齐全）。这三条各自一次往返 → 合起来只走一次。
 *
 * ⚠ 可靠性红线（不能为了省往返把结果做坏）：D1 的 batch() 是**隐式事务** —— 批里任何一条失败，
 *   整批回滚。所以这里**不是**"批失败就算了"，而是 catch 里【逐条回退】到上面的串行路径
 *   （attachVariants / attachHeat 各自 try/catch、缺数据按 0 兜底，与批化前完全一致）。
 *   代价：失败时多花 2 次往返；收益：成功时省 2 次往返。任何异常下**结果不退化**。
 *
 * ⚠ 口径红线：批化只改「怎么取」，绝不动「取什么」。三条 SQL 是从上面 attachVariants / attachHeat
 *   原样搬过来的（含 ORDER BY sort ASC, id ASC 与 type = 'favorite' 过滤），参数顺序也原样（都是 ...ids）。
 *   特别注意：这里**没有**、也不许加 created_at 时间区间 —— 首屏 overview 里的"今日收藏"是六卡计数，
 *   走的是另一条带北京时间区间的 SQL（在 dashboard 的 Promise.all 里，未改动）；列表行上的 heat
 *   是「该资源的收藏累计次数」，两者本来就是两个口径。
 *
 * ⚠ 顺序红线：调用方拿到返回后**才能**调 maskProductList（本函数会把明文资源码挂上去）。
 *
 * @param {object} env Pages 环境（env.DB）
 * @param {Array} list cleanProduct() 之后的资源数组（会被原地写入 variants / heat）
 * @param {object} [opts] 调用方口径差异（见文件头「刻意保留的两处非等价」，别随手统一）
 * @param {boolean} [opts.needCodeIssues=false] 是否连带 ensureCodeIssuesTable（products 页发码/台账要）
 * @param {string}  [opts.label='']            批失败日志里的场景名（保持各调用点原文案）
 * @param {boolean} [opts.verboseBindLog=false] 串行 bindings 计数失败是否留痕（products 一直是）
 * @returns {Promise<Array>} 同一个 list
 */
export async function attachEnrich(env, list, opts) {
  const o = opts || {};
  if (!list || !list.length) return list;
  /* 无 batch 的运行时（本地 mock / 旧运行时）：直接走串行原路，不制造一次必然失败的调用 */
  if (typeof env.DB.batch !== 'function') return attachHeat(env, await attachVariants(env, list, o));
  const ids = list.map((p) => p.id);
  const placeholders = ids.map(() => '?').join(',');
  try {
    await ensureBindingsTable(env);
    if (o.needCodeIssues) await ensureCodeIssuesTable(env);
    const [vRes, bRes, hRes] = await env.DB.batch([
      env.DB.prepare(`SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`).bind(...ids),
      env.DB.prepare(`SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id IN (${placeholders}) GROUP BY variant_id`).bind(...ids),
      env.DB.prepare(`SELECT product_id, COUNT(*) AS n FROM stats WHERE type = 'favorite' AND product_id IN (${placeholders}) GROUP BY product_id`).bind(...ids),
    ]);
    applyVariants(list, (vRes && vRes.results) || [], (bRes && bRes.results) || []);
    applyHeat(list, (hRes && hRes.results) || []);
    return list;
  } catch (e) {
    console.error('v797 ' + (o.label || '') + '富集批查询失败，逐条回退串行查询（结果不退化）:', e && e.message);
    /* 逐条回退：两条各自 try/catch 兜底（bindings 失败按 0、heat 失败按 0），variants 是硬数据照常出 */
    return attachHeat(env, await attachVariants(env, list, o));
  }
}
