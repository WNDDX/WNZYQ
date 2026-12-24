/**
 * functions/_catmap.js —— 分类删除 → 资源归属「可恢复映射」（v7.12 L-02）
 *
 * 背景（v7.12 第二轮审计 L-02）：
 *   删除分类时会把其下资源的 cid 改 0（归【全部】，保护资源不丢）。
 *   但从回收站**恢复分类**时只把分类行 deleted_at 置 NULL —— 资源 cid 仍是 0，
 *   恢复出来的分类是空的，原归属不可逆。
 *   口径：回收站恢复 = 恢复到删除前。所以删除时要把「哪些资源因为删这个分类被挪走了」记下来，
 *   恢复时按名单回写（只回写**仍然 cid=0** 的，期间被人改到别的分类的不覆盖）。
 *
 * 存储：**`categories.restore_pids` 列**（JSON 数组串，懒加列），刻意**不新建表** ——
 *   规范实测表的「数据库表数」= `functions/**` 里 `CREATE TABLE` 去重后写死 22 条，
 *   `node dev/tools/spec-metrics.cjs --check` 会因多一张表直接报红；而这份名单本质是
 *   「这一行分类的附属信息」：分类彻底删 → 行没了 → 名单一起没，比外挂一张要清理的表更不容易漏。
 *   加列走 `ALTER TABLE ... ADD COLUMN`（与 `ensureSoftDelete` 补 deleted_at 同一套套路，幂等）。
 *   读侧全部是**显式列名**（`SELECT id, name, sort, parent_id, is_hidden`…），所以这列不会漏给接口。
 *
 * 本文件不 import 任何业务模块（避免与 _utils/_cleanup 形成环）。
 */

/** 名字沿用旧名（调用方按 ensureCatRestoreTable 语义理解 = 「存储是否可用」） */
let __catMapReady = false;

/**
 * 幂等确保 `categories.restore_pids` 列存在。返回 true=可用。
 * @param {object} env Workers 环境（需 env.DB）
 * @returns {Promise<boolean>}
 */
export async function ensureCatRestoreTable(env) {
  if (__catMapReady) return true;
  try { await env.DB.prepare('ALTER TABLE categories ADD COLUMN restore_pids TEXT').run(); } catch (e) { /* 列已存在 = 正常路径 */ }
  /* 真的探一次：ALTER 失败（库只读 / 表不存在）时不能假装可用，否则后面的 UPDATE 会 500 */
  try {
    await env.DB.prepare('SELECT restore_pids FROM categories LIMIT 1').first();
    __catMapReady = true;
    return true;
  } catch (e2) {
    console.error('分类恢复映射列不可用（恢复分类时资源不会自动回填）:', (e2 && e2.message) || e2);
    return false;
  }
}

/**
 * 把列里的 JSON 串解析成 id 数组（脏数据一律当空；顺带兼容历史「逗号分隔」写法）。
 * @param {*} raw 列原值
 * @returns {number[]}
 */
function parseIdList(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return [];
  let arr = null;
  try { arr = JSON.parse(s); } catch (e) { arr = null; }
  if (!Array.isArray(arr)) arr = s.split(',');
  const out = [];
  const seen = new Set();
  for (const v of arr) {
    const n = Number(v);
    if (!isFinite(n) || n <= 0) continue;
    const id = Math.trunc(n);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * 生成「把受影响资源记进 mapping 列」的 UPDATE 语句（不执行，交给调用方塞进 batch）。
 * ⚠ 必须在把 products.cid 改 0 **之前**调用（此时还能读到旧 cid）。
 * 同一个分类可能被「删 → 恢复失败 → 再删」多次：把上一次的名单并进来，不丢历史。
 * @param {object} env Workers 环境
 * @param {number[]} catIds 即将被删的分类 id（含子分类）
 * @returns {Promise<{stmts: object[], count: number}>}
 */
export async function buildCatProductMapStmts(env, catIds) {
  const out = { stmts: [], count: 0 };
  if (!Array.isArray(catIds) || !catIds.length) return out;
  const ids = catIds.map(Number).filter((n) => isFinite(n) && n > 0);
  if (!ids.length) return out; /* 0 =【全部】虚拟根，没有行可写 */
  if (!(await ensureCatRestoreTable(env))) return out;
  try {
    const ph = ids.map(() => '?').join(',');
    const { results: prows } = await env.DB.prepare(
      'SELECT id, cid FROM products WHERE cid IN (' + ph + ') AND deleted_at IS NULL'
    ).bind(...ids).all();
    const rows = prows || [];
    if (!rows.length) return out;
    out.count = rows.length;
    /* 旧名单（上次删过没恢复的那批）→ 合并，避免二次删除把历史名单盖掉 */
    const prev = new Map();
    try {
      const { results: crows } = await env.DB.prepare(
        'SELECT id, restore_pids FROM categories WHERE id IN (' + ph + ')'
      ).bind(...ids).all();
      for (const c of (crows || [])) prev.set(Number(c.id), parseIdList(c.restore_pids));
    } catch (ePrev) { /* 读不到旧名单就按本次新算（最坏情况：上次的名单丢了） */ }

    const byCat = new Map();
    for (const r of rows) {
      const cid = Number(r.cid) || 0;
      const pid = Number(r.id) || 0;
      if (!cid || !pid) continue;
      if (!byCat.has(cid)) byCat.set(cid, []);
      byCat.get(cid).push(pid);
    }
    for (const [cid, pids] of byCat) {
      const merged = parseIdList(JSON.stringify((prev.get(cid) || []).concat(pids)));
      out.stmts.push(
        env.DB.prepare('UPDATE categories SET restore_pids = ? WHERE id = ?').bind(JSON.stringify(merged), cid)
      );
    }
  } catch (e) {
    /* 记不上映射不影响删分类（只是将来恢复时资源回不到原分类） */
    console.error('记录分类-资源映射失败（恢复分类时资源不会自动回填）:', (e && e.message) || e);
  }
  return out;
}

/**
 * 恢复分类时把资源回填到该分类。
 * 只回写**仍然 cid=0 且未删除**的资源（期间被人改到别的分类的不覆盖）。
 * 回填完把 mapping 列清 NULL（一次性名单，用完即弃，避免"恢复后又删别的分类"时新旧串味）。
 * @param {object} env Workers 环境
 * @param {number} catId 分类 id
 * @returns {Promise<{restored: number}>}
 */
export async function restoreCatProducts(env, catId) {
  const cid = Number(catId) || 0;
  if (!cid) return { restored: 0 };
  try {
    if (!(await ensureCatRestoreTable(env))) return { restored: 0 };
    const row = await env.DB.prepare('SELECT restore_pids FROM categories WHERE id = ?').bind(cid).first();
    const list = parseIdList(row && row.restore_pids);
    if (!list.length) return { restored: 0 };
    let restored = 0;
    /* 分批（D1 单条语句绑定参数上限 100；这里留 80 的余量） */
    for (let i = 0; i < list.length; i += 80) {
      const chunk = list.slice(i, i + 80);
      const ph = chunk.map(() => '?').join(',');
      const r = await env.DB.prepare(
        "UPDATE products SET cid = ?, updated_at = datetime('now') WHERE id IN (" + ph + ') AND cid = 0 AND deleted_at IS NULL'
      ).bind(cid, ...chunk).run();
      restored += Number((r && r.meta && r.meta.changes) || 0);
    }
    try { await env.DB.prepare('UPDATE categories SET restore_pids = NULL WHERE id = ?').bind(cid).run(); } catch (e2) { /* 清不掉下次也不会错（成员已不在 cid=0） */ }
    return { restored };
  } catch (e) {
    console.error('恢复分类回填资源失败:', (e && e.message) || e);
    return { restored: 0 };
  }
}

/** 彻底删分类 / 到期清理时清掉名单（幂等；列还没加过就什么都不做）。 */
export async function clearCatProductMap(env, catId) {
  const cid = Number(catId) || 0;
  if (!cid) return;
  try {
    await env.DB.prepare('UPDATE categories SET restore_pids = NULL WHERE id = ?').bind(cid).run();
  } catch (e) { /* 列不存在或行已删：不拦主流程 */ }
}
