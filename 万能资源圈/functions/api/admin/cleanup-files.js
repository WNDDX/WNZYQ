/**
 * POST /api/admin/cleanup-files
 * 自动清理没被引用的上传文件（v351 C2，用户拍板：不要手动清理入口，要自动删）
 * body: { keys: ['files/2026/10/uuid.pdf', 'images/2026/10/uuid_t.webp', ...] }
 * 安全：①需登录；②key 白名单校验；③删前逐个核对该 key 是否仍被任何资源/类型引用，被引用的一律保留；
 *     ④单次最多 200 个 key。
 */
import { audit, json, requirePerm, readJSON, buildContentText, verifyPassword } from '../../_utils.js';

const KEY_RE = /^(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+$/;
const P_FIELDS = ['img', 'detail', 'detail_images', 'detail_videos', 'resource_content'];
const V_FIELDS = ['desc', 'img', 'video', 'resource_content'];

export async function onRequestPost(context) {
  const { env, request } = context; await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'system.file');
  if (auth instanceof Response) return auth;

  const b = await readJSON(request);
  /* v674（老板 11-19【高危项要输管理员密码】）：删文件不可逆，误判会删掉在用的图，
     所以除了权限之外，还要验证超级管理员密码（固定 admins 表那条，不是子账号自己的密码）。 */
  const pwd = String((b && b.password) || '');
  if (!pwd) return json({ ok: false, msg: '请输入超级管理员密码' }, 400);
  const superRow = await env.DB.prepare('SELECT * FROM admins ORDER BY id LIMIT 1').first();
  if (!superRow) return json({ ok: false, msg: '超级管理员账号不存在' }, 404);
  const pv = await verifyPassword(pwd, superRow);
  if (!pv || !pv.ok) return json({ ok: false, msg: '超级管理员密码不正确' }, 400);
  const keys = Array.isArray(b.keys)
    ? b.keys.map(String).filter(function (k) { return KEY_RE.test(k); }).slice(0, 200)
    : [];
  if (!keys.length) return json({ ok: true, deleted: 0 });

  const bucket = env.IMAGE_BUCKET;
  if (!bucket) return json({ ok: false, msg: '图片存储未配置' }, 400);

  /* v354：引用核对升级——一次拉全库内容（资源+类型+设置，公告也在 settings 里），更快也更全 */
  const contentText = await buildContentText(env);
  let deleted = 0;
  for (const key of keys) {
    if (contentText === null) break; /* 核对失败宁可全保留，绝不误删 */
    if (contentText.indexOf(key) !== -1) continue; /* 仍被引用，坚决不删 */
    try { await bucket.delete(key); deleted++; } catch (e) { /* 单个失败不影响其余 */ }
  }
  /* v7xx（权限审计 M6：删图无痕）。这是全站**唯一不可逆的物理删除**入口（图仓对象删了没法还原），
     而且还要求输入超级管理员密码——結果它自己在 audit_log 里 0 条记录：
     真删错图的时候查不出"谁在什么时候清掉了几个文件"。
     只在真删了东西时留痕（deleted=0 的空跑没有信息量，只会把日志刷满）。 */
  if (deleted > 0) {
    await audit(env, request, '清理文件', '删了 ' + deleted + ' 个未被引用的上传文件');
  }
  return json({ ok: true, deleted: deleted });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}
