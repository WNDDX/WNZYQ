/**
 * POST /api/admin/issue-code   换码（需登录）
 * body: { variantId }
 *
 * 后台【换码】键专用（v7.22 Q4 老板最终口径：复制与换码拆开，后端只做"换码"）：
 *   ① 被换下的旧码（当前 resource_code）**不作废**，从本次换码时刻重新起算 60 天窗口
 *      （见 `_utils.js issueCodeForVariant` → `_codes.js refreshOldCodeWindow`）；
 *      所有旧码一律按各自 60 天规则到期失效，没有任何"提前作废"。
 *   ② 生成防撞新码写回类型行（面板即时出新码）。
 *   ③ 返回 { issuedCode: 被换下的旧码, code: 面板新码 }  —— 兼容前端字段名，
 *      ⚠ 服务端不做"自动复制"（也不该做：剪贴板只能前端操作；按老板口径换码后不自动复制）。
 *   ④ 无上限类型（bind_limit=0）与有上限类型**完全同一套逻辑**（上限只影响"每码可绑设备数"）。
 *
 * v664（老板：发码放开给子账号）：权限从超级管理员专属 `sensitive.super` 改为 `products.code`。
 *   ⚠ **必须先过范围锁再换码**：只勾了分类 3 的子账号，绝不能给分类 7 的资源换码——
 *   否则等于让他把别人客户的码换掉。顺序固定为【先查类型 → 查所属资源 → productScopeOk → 才动库】。
 *   超级管理员不受影响（`can()` 里 role==='super' 直接 true，catAllowed 也直接 true）。
 */
import { audit, json, productScopeOk, requirePerm, readJSON, ensureCodeIssuesTable, ensureVariantColumns, issueCodeForVariant } from '../../_utils.js';
/* v7.22（Q4）：换码**不再作废任何旧码** —— 原来这里调 `_codes.js` 的 revokeStaleIssues
   （v8xx 遗留问题3 的"提前作废旧码"），按老板 2026-12-27 23:23 最终口径已移除；
   旧码窗口刷新在 `issueCodeForVariant` 内部完成（与 variants/[id].js 手动改码同一份 `refreshOldCodeWindow`）。
   `_codes.js` 里的 revokeStaleIssues / ensureRevokedColumn 保留（unlock 仍要识别历史 revoked 行），但不要在此调用。 */

export async function onRequestPost(context) {
  const { env, request } = context; await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'products.code');
  if (auth instanceof Response) return auth;

  const b = await readJSON(request);
  const variantId = Number(b.variantId) || 0;
  if (!variantId) return json({ ok: false, msg: '缺少类型 id' }, 400);

  await ensureVariantColumns(env);
  await ensureCodeIssuesTable(env);

  /* v664 范围锁：类型 → 所属资源 → 分类范围。顺序不能反——
     先按 id 把类型查出来，才有 product_id 可判；查不到就是 404（不是 403，
     403 会让【这个类型存在但不是你的】和【这个类型不存在】变得可区分）。 */
  const vRow = await env.DB.prepare('SELECT id, product_id, resource_code FROM product_variants WHERE id = ?').bind(variantId).first();
  if (!vRow) return json({ ok: false, msg: '类型不存在' }, 404);
  const sc = await productScopeOk(env, auth, vRow.product_id);
  if (sc.missing) return json({ ok: false, msg: '资源不存在或已删除' }, 404);
  if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);

  // v294（用户 10-04 02:14）：182 发码限流——同一类型 3 秒内不可重复发码，防连点多发
  const recent = await env.DB.prepare(
    "SELECT id FROM code_issues WHERE variant_id = ? AND issued_at >= datetime('now','-3 seconds') LIMIT 1"
  ).bind(variantId).first();
  if (recent) {
    return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);
  }

  /* v7.22（Q4 老板最终口径）：**不作废任何旧码**。
     原来这里有 `revokeStaleIssues`（提前把同类型其它 issued 码置 revoked）——已按最终口径删除：
     换码后所有旧码按各自 60 天规则到期失效（被换下的这个旧码窗口从本次换码重新起算，
     由 issueCodeForVariant → refreshOldCodeWindow 负责）。 */

  /* v664：把发码人一起写进 code_issues.issued_by（原来查不出【这条码是谁发的】） */
  const r = await issueCodeForVariant(env, variantId, auth.username);
  if (!r.ok) return json({ ok: false, msg: r.msg }, 400);

  /* v7xx（权限审计 M6：发码无痕）。发码 = 把某个客户的入场券交给某个人，是这个平台上
     最需要追溯的动作之一（码发错人 / 码被谁发出去 / 客户说没收到），而原来这条动作在
     audit_log 里 0 条记录。这里补一条，target 用**人看得懂的类型名 + 资源名**
     （只记 #id 事后对不上号）；⚠ 刻意不写码本身——码是凭据，不该在日志里长期留明文。 */
  try {
    const _vr = await env.DB.prepare(
      'SELECT v.title, v.name, p.title AS p_title FROM product_variants v LEFT JOIN products p ON p.id = v.product_id WHERE v.id = ?'
    ).bind(variantId).first();
    const _vname = (_vr && (String(_vr.title || '').trim() || String(_vr.name || '').trim())) || ('类型#' + variantId);
    const _pname = _vr && _vr.p_title ? String(_vr.p_title) : '';
    await audit(env, request, '生成资源码', _vname + (_pname ? '（' + _pname + '）' : ''));
  } catch (eA) { console.error('[audit] 生成资源码留痕失败:', eA && eA.message); }

  // R307（用户 09-30）：发码接口不再返回 issues 最近发码记录（弹窗表数据来自 bindings 全量查询）
  return json({
    ok: true,
    issuedCode: r.issuedCode,
    code: r.code,
  });
}
