/**
 * POST /api/admin/password
 * 修改管理员密码（需登录），生成新盐
 * body: { oldPassword, newPassword }
 * #116 复检修正：子账号（sessions.utype='u'）此前也走 admins 表——id 撞号时会改到超级管理员表里别人的密码行。
       现按会话类型分表：super → admins；子账号 → admin_users（并只清理自己的子账号会话）。
 */
import { json, requireAuth, readJSON, verifyPassword, hashPasswordNew, audit } from '../../_utils.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;

  const b = await readJSON(request);
  const oldPassword = String(b.oldPassword || '');
  const newPassword = String(b.newPassword || '');

  if (!newPassword) return json({ ok: false, msg: '新密码不能为空' }, 400);
  if (newPassword.length < 6) return json({ ok: false, msg: '新密码至少 6 位' }, 400);
  if (newPassword.length > 64) return json({ ok: false, msg: '新密码最多 64 位' }, 400);

  const isSub = auth.utype === 'u';
  const table = isSub ? 'admin_users' : 'admins';
  const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(auth.id).first();
  if (!row) return json({ ok: false, msg: '账号不存在' }, 404);

  // 验证旧密码（R29：兼容旧 SHA256 与新 PBKDF2 格式）
  const v = await verifyPassword(oldPassword, row);
  /* v546b 修（实测：原密码填错 → 后台弹窗直接消失、提示一闪、页面被刷新）：
     这里原来返回 401，而后台 api() 把【401】一律当成【登录已过期】——弹提示并 1.2 秒后 reload。
     改密码填错原密码是【表单校验错误】，不是会话失效，必须用 400，前端才会留在弹窗里给红字提示。 */
  if (!v.ok) return json({ ok: false, msg: '原密码错误' }, 400);

  // 新密码一律用 PBKDF2 多轮哈希
  const { salt: newSalt, hash: newHash } = await hashPasswordNew(newPassword);
  /* v684（复查 P0）：admin_users 的列名是 pwd_hash，不是 password_hash —— 子账号自己改密码原来必 500。
     这是一直存在的旧 bug（#116 只修了 verifyPassword 和 resetpwd，漏了这里）。 */
  const pwdCol = isSub ? 'pwd_hash' : 'password_hash';
  await env.DB.prepare(`UPDATE ${table} SET ${pwdCol} = ?, salt = ? WHERE id = ?`)
    .bind(newHash, newSalt, auth.id).run();

  /* v348 条32：改完密码把该账号其它设备的登录全部作废，只保留当前这台。
     #116：按会话类型限定——子账号只清 utype='u' 的会话，避免误删同 id 超级管理员会话（反之亦然）。 */
  try {
    let curToken = '';
    const ck = request.headers.get('Cookie') || '';
    const m = ck.match(/(?:^|;\s*)wnzyq_token=([^;]*)/);
    if (m) curToken = decodeURIComponent(m[1] || '');
    const utypeFilter = isSub ? " AND utype = 'u'" : " AND (utype = 'a' OR utype IS NULL)";
    if (curToken) await env.DB.prepare(`DELETE FROM sessions WHERE admin_id = ? AND token <> ?${utypeFilter}`).bind(auth.id, curToken).run();
    else await env.DB.prepare(`DELETE FROM sessions WHERE admin_id = ?${utypeFilter}`).bind(auth.id).run();
  } catch (e) { /* 会话清理失败不影响改密结果 */ }

  /* v7xx（权限审计 M6：改密无痕）。改密码是【凭据变更】类动作——
     账号被盗后攻击者第一件事就是改密把人锁在外面，而原来这一步在 audit_log 里一个字都没有，
     事后根本查不出"什么时候被改的、改的是谁"。留痕一条，不用等出事才想起来。
     who 由 audit() 从当前登录态自动取（这里能取到，改密请求本身带着有效会话）。 */
  await audit(env, request, '修改密码', auth.username);

  return json({ ok: true, msg: '密码已修改，其它设备已退出登录' });
}
