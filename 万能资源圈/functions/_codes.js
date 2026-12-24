/**
 * functions/_codes.js —— 资源码「发码记录」作废逻辑（唯一实现，v7.12 L-01 抽出）
 *
 * 为什么单独成文件（而不是塞进 _utils.js）：
 *   `_utils.js` 的**导出数被 spec-metrics 写死为 72 个**（规范实测表），新增一个 export 就会让
 *   `node dev/tools/spec-metrics.cjs --check` 报红。`issue-code.js` 与 `variants/[id].js`
 *   两处都要用同一份作废逻辑，所以放到这个下划线前缀的共享文件里（下划线开头 = 不是路由）。
 *
 * 语义（沿用 issue-code.js v8xx 的既有口径，一字不改）：
 *   把同一 variant 下所有仍处 `status='issued'` 且 code ≠ keepCode 的历史码置为 revoked。
 *   已 bound 的码不动（那是真客户已经用掉的票，绑定额度按码算、且绑定时就已计入）。
 *   `keepCode` = 面板当前的 resource_code —— 它自己保留原窗口、不参与作废。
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
 * 作废该类型下除 keepCode 以外的所有 issued 码。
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
