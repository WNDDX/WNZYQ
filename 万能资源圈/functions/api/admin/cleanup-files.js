/**
 * POST /api/admin/cleanup-files
 * 自动清理没被引用的上传文件（v351 C2，用户拍板：不要手动清理入口，要自动删）
 * body: { keys: ['files/2026/10/uuid.pdf', 'images/2026/10/uuid_t.webp', ...] }
 * 安全：①需登录；②key 白名单校验；③删前逐个核对该 key 是否仍被任何资源/类型引用，被引用的一律保留；
 *     ④单次最多 200 个 key。
 *
 * ── v7.12（L-04：自动追删通道）───────────────────────────────────────────────
 *   问题：前端两处自动追删（assets/admin-edit.js 保存资源后、assets/admin-media.js 丢弃编辑弹窗时）
 *   **不带超级管理员密码**（前端不留超管密码），而 v674 起本接口强制校验超管密码 →
 *   这两处恒 400「请输入超级管理员密码」，且调用方不查 ok → 完全静默、自动追删全死。
 *   修法：新增**安全自动通道** —— 请求体带 `auto:true` 且**不带 password** 时，
 *   不需要超管密码，但每个 key 必须同时满足：
 *     ① key 在 uploads 台账里存在（在册）；
 *     ② 台账里记了上传人时，必须是**本账号**（超级管理员不受限）；
 *     ③ 引用核对（buildContentText）确认**无任何引用**（被引用的一律跳过，绝不误删）。
 *   任一条件不满足 → 该 key 被拒，并在响应的 rejected 里给出原因；一个都没通过 → 403 + 明确 msg。
 *   带 password 的**旧路径保持原样**（校验超管密码 → 直接清，不受 24h 限制）。
 *   两者都带（password + auto）→ 按旧路径（有密码就是人工确认）。
 *
 * ── v7.22（S-09 收口：自动通道不再按上传时长拒绝）─────────────────────────────
 *   原来这里多一道「created_at 必须在 24 小时内，否则 expired 拒绝」：
 *   换封面 / 删详情图时被换下的**旧图**（往往是几天前传的）永远走不到自动删 →
 *   只增不减，除非管理员进「系统体检 → 清理无用文件」手动清。
 *   现在：**不再看上传时长**，只要「在册 + 本人上传 + 引用核对无引用」三条同时满足就删。
 *   为什么安全：真正的闸是【引用核对】——还被任何资源/类型/设置引用的 key 一律跳过；
 *   24 小时保护仍然保留在另两条路上：全局孤儿清理（admin/global-cleanup.js）与每日孤儿清扫
 *   （_cleanup.js 的 orphans 片）都要求「台账存在且已过 24 小时」才动，新上传的文件不会被误伤。
 * ========================================================================== */
import { audit, json, requireAuth, requirePerm, readJSON, buildContentText, verifyPassword } from '../../_utils.js';

const KEY_RE = /^(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+$/;
const MAX_KEYS = 200;

/* v7.22（S-24）：删掉存储对象之后，顺手把**边缘缓存**里那份也失效。
   为什么：`/img/<key>`（和 `/files/<key>`）响应带「1 年 immutable」并用 `caches.default.put`
   写进了边缘缓存 —— 只删 R2/KV 里的对象，缓存里那份还在，已经删掉的图（含误传的敏感图）
   还能被继续取出来。cache 的键就是路由用的那个 URL，所以这里按 URL 删。
   best-effort：整段 try/catch，缓存 API 不可用/删除失败都**不影响删除结果与响应**。
   已知限制（写进规格）：浏览器端那份 1 年缓存清不掉（只能换 key）；只清当前节点。 */
async function purgeObjectCache(keys, request) {
  if (!keys || !keys.length) return;
  try {
    const origin = new URL(request.url).origin;
    for (const key of keys) {
      for (const p of ['/img/', '/files/']) {
        try { await caches.default.delete(new URL(p + key, origin).toString()); } catch (e) {}
      }
    }
  } catch (e) { /* 清缓存失败不影响主流程 */ }
}

/** 把 uploads 台账里这些 key 的记录读出来（表不存在/失败 → 空对象，自动通道会因此全部拒绝） */
async function readLedger(env, keys) {
  const out = {};
  if (!keys.length) return out;
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS uploads (key TEXT PRIMARY KEY, created_at TEXT NOT NULL)').run();
    const ph = keys.map(() => '?').join(',');
    let rows = [];
    try {
      rows = (await env.DB.prepare('SELECT key, created_at, uploaded_by FROM uploads WHERE key IN (' + ph + ')').bind(...keys).all()).results || [];
    } catch (eCol) {
      /* 老库还没有 uploaded_by 列 → 退回只读两列 */
      rows = (await env.DB.prepare('SELECT key, created_at FROM uploads WHERE key IN (' + ph + ')').bind(...keys).all()).results || [];
    }
    for (const r of rows) out[r.key] = { created_at: r.created_at, uploaded_by: r.uploaded_by || '' };
  } catch (e) { /* 台账不可用：自动通道全部拒绝（保守） */ }
  return out;
}

export async function onRequestPost(context) {
  const { env, request } = context; await (await import('../../_utils.js')).ensureAdminUsers(env);

  const b = await readJSON(request);
  const keys = Array.isArray(b.keys)
    ? b.keys.map(String).filter(function (k) { return KEY_RE.test(k); }).slice(0, MAX_KEYS)
    : [];
  const pwd = String((b && b.password) || '');
  const auto = (b && b.auto === true) && !pwd;

  /* 鉴权（v7.12 修订）：**两条通道两套门槛**
     · 旧通道（带超级管理员密码的人工清理）→ 仍然是 `system.file`（超管专属）+ 密码，一字不改；
     · 自动通道（auto:true，无密码）→ 只要求「能上传的那个身份」：已登录且 super 或持
       products.edit / products.add / products.code（与 /api/upload、admin/upload-* 的门槛同源）。
       为什么不用 system.file：B-02 起 system.* 只有总管理员能拥有 → 子账号的自动追删恒 403，
       「只允许 24h 内本人上传」这条限制就永远不会被真正校验（等于整个通道对子账号死掉）。
       自动通道的安全性来自另外三道闸（24h 台账 + 本人 + 引用核对），不来自这个权限位。 */
  let auth;
  if (auto) {
    auth = await requireAuth(env, request);
    if (auth instanceof Response) return auth;
    if (auth.role !== 'super') {
      const { parsePerms, can } = await import('../../_perms.js');
      const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
      if (!(can('products.edit', auth.role, _pp) || can('products.add', auth.role, _pp) || can('products.code', auth.role, _pp))) {
        return json({ ok: false, msg: '该功能未开放' }, 403);
      }
    }
  } else {
    auth = await requirePerm(env, request, 'system.file');
    if (auth instanceof Response) return auth;
  }

  const bucket = env.IMAGE_BUCKET;
  if (!bucket) return json({ ok: false, msg: '图片存储未配置' }, 400);

  /* ── 旧路径：带密码（人工确认）── */
  if (!auto) {
    /* v674（老板 11-19【高危项要输管理员密码】）：删文件不可逆，误判会删掉在用的图，
       所以除了权限之外，还要验证超级管理员密码（固定 admins 表那条，不是子账号自己的密码）。 */
    if (!pwd) {
      return json({ ok: false, msg: '请输入超级管理员密码（自动追删请带 auto:true）' }, 400);
    }
    const superRow = await env.DB.prepare('SELECT * FROM admins ORDER BY id LIMIT 1').first();
    if (!superRow) return json({ ok: false, msg: '超级管理员账号不存在' }, 404);
    const pv = await verifyPassword(pwd, superRow);
    if (!pv || !pv.ok) return json({ ok: false, msg: '超级管理员密码不正确' }, 400);
    if (!keys.length) return json({ ok: true, deleted: 0 });

    /* v354：引用核对升级——一次拉全库内容（资源+类型+设置，公告也在 settings 里），更快也更全 */
    const contentText = await buildContentText(env);
    let deleted = 0;
    if (contentText === null) {
      /* 核对失败绝不误删：明确报错（原来是 `break` 后照样回 ok:true deleted:0 = 假成功） */
      return json({ ok: false, msg: '引用核对失败，本次不动任何文件，请稍后重试' }, 500);
    }
    const goneKeys = [];
    for (const key of keys) {
      if (contentText.indexOf(key) !== -1) continue; /* 仍被引用，坚决不删 */
      try { await bucket.delete(key); deleted++; goneKeys.push(key); } catch (e) { /* 单个失败不影响其余 */ }
    }
    await purgeObjectCache(goneKeys, request); /* v7.22（S-24）：删掉的顺手清边缘缓存 */
    if (deleted > 0) {
      await audit(env, request, '清理文件', '删了 ' + deleted + ' 个未被引用的上传文件');
    }
    return json({ ok: true, deleted: deleted });
  }

  /* ── 自动通道（auto:true，无密码）：只删「本账号上传 且 确认无引用」的 key ── */
  if (!keys.length) return json({ ok: true, deleted: 0, rejected: [] });
  const ledger = await readLedger(env, keys);
  const contentText = await buildContentText(env);
  if (contentText === null) {
    return json({ ok: false, msg: '引用核对失败，本次不动任何文件，请稍后重试' }, 500);
  }
  const rejected = [];
  const deletable = [];
  let skippedRef = 0;
  for (const key of keys) {
    const rec = ledger[key];
    if (!rec) { rejected.push({ key: key, reason: 'no_ledger', msg: '没有上传记录，不能用自动通道删除' }); continue; }
    /* 上传人：台账里有记就要求是本人（超级管理员不受限）；老记录没有上传人 → 按在册放行（保守但可追）。
       v7.22（S-09）：原来这里还有一道「超过 24 小时 → expired 拒绝」，现已去掉：
       换封面/删详情图被换下的旧图多半传于几天前，按旧规则永远删不掉（只增不减）。
       安全由其余三条保证：台账在册 + 本人上传 + 引用核对无引用（还被引用的直接跳过）。 */
    if (rec.uploaded_by && String(rec.uploaded_by) !== String(auth.username) && auth.role !== 'super') {
      rejected.push({ key: key, reason: 'not_owner', msg: '只能自动删除本人上传的文件' });
      continue;
    }
    if (contentText.indexOf(key) !== -1) { skippedRef++; continue; } /* 仍被引用：静默保留（不算拒绝） */
    deletable.push(key);
  }
  let deleted = 0;
  const goneKeys2 = [];
  for (const key of deletable) {
    try { await bucket.delete(key); deleted++; goneKeys2.push(key); } catch (e) { /* 单个失败不影响其余 */ }
  }
  await purgeObjectCache(goneKeys2, request); /* v7.22（S-24）：删掉的顺手清边缘缓存 */
  if (deleted > 0) {
    await audit(env, request, '自动追删文件', '删了 ' + deleted + ' 个本次会话内已弃用的上传文件');
  }
  if (!deleted && rejected.length) {
    /* 一个都没删成且确实被拒 → 明确拒绝（不再静默 400 被吞） */
    return json({
      ok: false,
      msg: '自动追删被拒：' + (rejected[0].msg || '条件不满足'),
      deleted: 0,
      rejected: rejected.slice(0, 20),
      referenced: skippedRef,
    }, 403);
  }
  return json({ ok: true, deleted: deleted, rejected: rejected.slice(0, 20), referenced: skippedRef });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
}
