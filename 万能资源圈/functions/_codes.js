/**
 * functions/_codes.js —— 资源码「发码记录」共享逻辑（唯一实现）
 *
 * 为什么单独成文件（而不是塞进 _utils.js）：
 *   `_utils.js` 的**导出数被 spec-metrics 写死为 72 个**（规范实测表），新增一个 export 就会让
 *   `node dev/tools/spec-metrics.cjs --check` 报红。`issue-code.js`、`variants/[id].js`、
 *   `_utils.js` 的 `issueCodeForVariant` 都要用同一份逻辑，所以放到这个下划线前缀的共享文件里
 *   （下划线开头 = 不是路由）。
 *
 * 口径变更记录：
 *   · v7.12（L-01）：`revokeStaleIssues` —— 改码/换码时把同类型其它 issued 码置 revoked。
 *   · v7.22（Q4 老板 2026-12-27 23:23 最终口径）：
 *       **换码不作废任何旧码**；被换下的旧码从换码时刻起重新起算 60 天窗口
 *       （`refreshOldCodeWindow`：issued_at=now、清掉 revoked、确保可兑；永远不再调用 revoke 提前作废）。
 *       `revokeStaleIssues` 保留导出只为**兼容历史数据**的识别（unlock.js 仍会拒绝库里既有的
 *       revoked 行，且当前面板码有复活例外）；**业务代码不得再调用它**。
 */

let __revokedColEnsured = false;

/** 幂等补 code_issues.revoked_at 列（老库没有；补不上就降级为只改 status，不影响主流程）。 */
export async function ensureRevokedColumn(env) {
  if (__revokedColEnsured) return;
  try {
    await env.DB.prepare('ALTER TABLE code_issues ADD COLUMN revoked_at TEXT').run();
  } catch (e) { /* 列已存在 = 正常路径；其它错误也不拦主流程 */ }
  __revokedColEnsured = true;
}

/**
 * 换码/改码时给【被换下的旧码】重新起算 60 天兑换窗口（v7.22 Q4 最终口径）。
 *
 * 规则：
 *   ① 该 variant + 该旧码在 code_issues 里已有记录 → 取最新一条，刷新
 *      `issued_at = datetime('now')`、`revoked_at = NULL`，状态回到可兑；
 *      · 若最新一条本来就是 `bound`（这个码已经被客户用过）→ **保持 bound**（不把"已用"
 *        改写成"待用"，否则后台台账会误报还没人用；可兑性只由 unlock.js 看 status!=='revoked'
 *        + 60 天窗口判定，bound 一样能兑）。
 *      · 其它状态（issued / revoked）→ 置回 `issued`。
 *      · **已有的设备绑定记录（resource_bindings）一律不动** —— 老客户永久可用。
 *   ② 没有任何记录 → 插入一条 `issued`（issued_at 默认 datetime('now')、issued_by 记发码人）。
 *
 * @param {object} env Workers 环境
 * @param {number} variantId 类型 id
 * @param {number} productId 所属资源 id（仅插入时用）
 * @param {string} code 被换下的旧码
 * @param {string} issuedBy 操作账号名（仅插入时写入 issued_by）
 * @returns {Promise<number>} 1 = 处理成功，0 = 失败（不抛错、不拦主流程）
 */
export async function refreshOldCodeWindow(env, variantId, productId, code, issuedBy) {
  const vid = Number(variantId) || 0;
  const c = String(code || '').trim();
  if (!vid || !c) return 0;
  try {
    let latest = null;
    try {
      latest = await env.DB.prepare(
        'SELECT id, status FROM code_issues WHERE variant_id = ? AND LOWER(code) = ? ORDER BY id DESC LIMIT 1'
      ).bind(vid, c.toLowerCase()).first();
    } catch (eSel) { latest = null; }
    if (latest) {
      try {
        await env.DB.prepare(
          "UPDATE code_issues SET issued_at = datetime('now'), revoked_at = NULL, status = CASE WHEN status = 'bound' THEN 'bound' ELSE 'issued' END WHERE id = ?"
        ).bind(latest.id).run();
      } catch (eCol) {
        /* 老库没有 revoked_at 列（补列失败/只读库）→ 降级为只刷 issued_at / status，窗口本身不能丢 */
        await env.DB.prepare(
          "UPDATE code_issues SET issued_at = datetime('now'), status = CASE WHEN status = 'bound' THEN 'bound' ELSE 'issued' END WHERE id = ?"
        ).bind(latest.id).run();
      }
      return 1;
    }
    await env.DB.prepare(
      'INSERT INTO code_issues (variant_id, product_id, code, issued_by) VALUES (?, ?, ?, ?)'
    ).bind(vid, Number(productId) || 0, c, String(issuedBy || '')).run();
    return 1;
  } catch (e) {
    console.error('v7.22 换码刷新旧码 60 天窗口失败（不拦主流程）:', e && e.message);
    return 0;
  }
}

/**
 * 作废该类型下除 keepCode 以外的所有 issued 码。
 *
 * ⚠ v7.22（Q4）起**业务代码不得再调用**：换码/改码不再提前作废旧码，所有旧码按各自
 *   `issued_at + RETENTION_DAYS(60)` 自然到期。保留本函数只为兼容历史数据/旧脚本。
 *
 * @param {object} env Workers 环境
 * @param {number} variantId 类型 id
 * @param {string} keepCode 保留的码（面板当前码；传空串 = 全部作废）
 * @returns {Promise<number>} 作废条数
 */
export async function revokeStaleIssues(env, variantId, keepCode) {
  const keep = String(keepCode || '').toLowerCase();
  try {
    const r = await env.DB.prepare(
      "UPDATE code_issues SET status = 'revoked', revoked_at = datetime('now') WHERE variant_id = ? AND status = 'issued' AND LOWER(code) <> ?"
    ).bind(variantId, keep).run();
    return (r && r.meta && r.meta.changes) || 0;
  } catch (e) {
    /* 极端情况：revoked_at 列补不上（库只读等）——降级为只改状态，作废本身不能丢 */
    try {
      const r2 = await env.DB.prepare(
        "UPDATE code_issues SET status = 'revoked' WHERE variant_id = ? AND status = 'issued' AND LOWER(code) <> ?"
      ).bind(variantId, keep).run();
      return (r2 && r2.meta && r2.meta.changes) || 0;
    } catch (e2) {
      console.error('v712 换码作废旧码失败（不拦主流程）:', e2 && e2.message);
      return 0;
    }
  }
}
