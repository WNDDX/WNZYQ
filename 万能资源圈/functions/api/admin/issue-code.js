/**
 * POST /api/admin/issue-code   发码（R221 复制即换码，需登录）
 * body: { variantId }
 *
 * 后台【资源码】复制键专用：一个动作完成——
 *   当前码记一条 issued（60 天兑换窗口从本次点按起算）
 *   → 立即生成防撞新码写回类型行（面板即时出新码）
 *   → 返回 { issuedCode:刚复制出去的旧码, code:面板新码 }
 * 前端拿到响应后把 issuedCode 复制进剪贴板（复制的就是刚发出的码）。
 *
 * v664（老板：发码放开给子账号）：权限从超级管理员专属 `sensitive.super` 改为 `products.code`。
 *   ⚠ **必须先过范围锁再发码**：只勾了分类 3 的子账号，绝不能给分类 7 的资源发码——
 *   否则等于让他把别人客户的码发出去。顺序固定为【先查类型 → 查所属资源 → productScopeOk → 才动库】。
 *   超级管理员不受影响（`can()` 里 role==='super' 直接 true，catAllowed 也直接 true）。
 */
import { audit, json, productScopeOk, requirePerm, readJSON, ensureCodeIssuesTable, ensureVariantColumns, issueCodeForVariant } from '../../_utils.js';

/* ===== v8xx（遗留问题 3：换码不作废旧码 → 设备上限被成倍放大）=====
   现状（改前）：「复制即换码」只做两件事 —— 把旧码记一条 issued、面板换一个新码。
   于是**每一个曾经发出去的码，在 60 天窗口内都还能兑换**，而 unlock.js 的绑定上限是按
   `(variant_id, code)` 计数的（一个码 = 一个 bind_limit 名额）。结果：
     · 后台点 1 次复制 → 同时可兑换的码 = 2 个（刚复制的旧码 + 面板上那个当前码）；
     · 点 N 次复制 → N+1 个码同时可兑换 → 该类型实际可绑设备 = (N+1) × bind_limit。
   也就是说 bind_limit=1 的「一码一机」，被「复制 → 换码」无限放大：
   第 1 次复制后能绑 2 台，第 9 次复制后能绑 10 台。

   修法（状态机最小改动，不改绑定计数口径）：
     发新码之前，把**同一 variant 下所有仍处 issued 的历史码**置为 status='revoked'。
     已 bound 的码不动（那是真客户已经用掉的票，绑定额度按码算、且绑定时就已计入）。
   改后：任何时刻可兑换的码恒为 2 个（本次刚发出的码 + 面板当前码，后者由 unlock.js 的
     迁移回退路径按"当前 resource_code"认下来）→ 放大倍数恒为 2×bind_limit，与换码次数无关。

   ⚠ 为什么不再进一步压到 1×：那需要把绑定计数口径从 `(variant_id, code)` 改成 `variant_id`
     （同类型总设备数 ≤ bind_limit）。但「复制即换码」的整个业务流程就是【一个客户一个码】——
     按类型计数会让第二个客户因为上一台设备占满而绑不上，属于产品决策，不在本次修复范围。
     详见交付报告。
   ================================================================= */
let __revokedColEnsured = false;
/** 幂等补 code_issues.revoked_at 列（老库没有；补不上就降级为只改 status，不影响主流程）。 */
async function ensureRevokedColumn(env) {
  if (__revokedColEnsured) return;
  try {
    await env.DB.prepare('ALTER TABLE code_issues ADD COLUMN revoked_at TEXT').run();
  } catch (e) { /* 列已存在 = 正常路径；其它错误也不拦主流程 */ }
  __revokedColEnsured = true;
}

/** 作废该类型下除 keepCode 以外的所有 issued 码。返回作废条数。 */
async function revokeStaleIssues(env, variantId, keepCode) {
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
      console.error('v8xx 换码作废旧码失败（不拦发码）:', e2 && e2.message);
      return 0;
    }
  }
}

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

  /* v8xx（遗留问题 3）：先作废旧码，再发新码。
     顺序不能反：issueCodeForVariant 里对 oldCode 的 `active` 判定是「已有未过期的 issued 记录就不重复记」，
     如果先发码、后作废，会把刚插进去的那条 issued（= 本次要发给客户的码）一起 revoke 掉，客户拿到就是废码。
     keepCode = 当前 resource_code（本次要发的那个码），它自己保留原窗口、不参与作废。 */
  const oldCode = String(vRow.resource_code || '').trim();
  if (oldCode) {
    await ensureRevokedColumn(env);
    const revoked = await revokeStaleIssues(env, variantId, oldCode);
    if (revoked) console.log('v8xx 换码作废：variant#' + variantId + ' 作废 ' + revoked + ' 个历史码（保留 ' + oldCode + '）');
  }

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
