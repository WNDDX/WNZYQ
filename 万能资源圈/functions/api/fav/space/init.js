/**
 * POST /api/fav/space/init —— 匿名收藏空间：认身份 / 建身份 / 取回整包
 *
 * 用途：收藏不再只存在浏览器 localStorage 里。首次打开页面时调一次，服务端发一个
 *       匿名 id（cookie `wnzyq_gid`）；之后 save 都认这个 id。
 *       前端拿到 `hasData` 决定「用服务端覆盖本地」/「把本地传上去」/「两边合并」。
 *
 * 请求：无需 body（空 {} 也行）。带 cookie 就走"取回"，不带就"新建并发 cookie"。
 * 200：{ ok:true, fresh, hasData, data:{boxes:[],subs:[]}, updated_at }
 *   · fresh = 这个身份还没有云端空间行（前端可据此知道刚发的 cookie 是新的）
 *   · hasData = boxes.length>0 || subs.length>0
 *
 * 幂等：重复调只会刷新 last_seen_at；cookie 里的 id 在库里查不到时，**沿用这个 id**（不另发新 id）
 *       —— 否则用户被清过库后，页面上的旧 id 与新 id 会打架。
 * v7.6：**这个接口不再下发建行**（见下面 !row 分支的注释）——行只在 save 时按需建。
 */
import { json, rateLimit } from '../../../_utils.js';
import {
  ensureFavSpaceTables, readGid, newSpaceId, gidCookieHeader, bjNow, getSpace, readSpaceData,
  readSpaceDataRaw,
} from './_lib.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  if (!rateLimit(request, 'favspace-init', 120)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);

  await ensureFavSpaceTables(env);

  const now = bjNow(0);
  let gid = readGid(request);
  let row = await getSpace(env, gid);

  if (!gid) {
    /* 没有合法 cookie（首次访问 / 被清过）→ 新身份 */
    gid = newSpaceId();
    row = null;
  }

  if (!row) {
    /* v7.6【懒建行】：这里原来会 INSERT 一行 data='{}' 的空空间 —— 而 /shop 每打开一次就调本接口，
       从不点收藏的访客也会永久留一行（审计《长期存储与冗余 v1》§1.2 的 A 处：10 万新访客 ≈ 15~30 MB 纯空行）。
       现在**一行都不建**：行在第一次真正 save 时才 INSERT OR IGNORE 建出来（见 save.js）。
       前端拿到的语义不变：fresh=true（这个身份还没有云端数据）+ 空 data + updated_at=''。
       带 cookie 但库里查不到行（被清过 / 还没存过东西）→ 同样 fresh=true，并且**沿用这个 gid**
       （不另发新 id，否则页面上的旧 id 与新 id 会打架）。 */
    return json(
      { ok: true, fresh: true, hasData: false, data: { boxes: [], subs: [] }, updated_at: '' },
      200,
      { 'Set-Cookie': gidCookieHeader(gid) }
    );
  }

  /* 老身份：只刷新"最近出现"，不动 updated_at（updated_at 是内容变更时间，取回不算改内容） */
  try { await env.DB.prepare('UPDATE fav_spaces SET last_seen_at = ? WHERE id = ?').bind(now, gid).run(); } catch (e) {}

  /* v7.8：这行可能是**冷归档**的（`{"_archived":1}`，正文在 R2 fav-cold/<gid>.json）。
     主人回来 → restore:true：从 R2 取回并**写回 D1**（自愈，下次不用再去 R2）。
     v7.22（S-07）：取不回来（没绑桶 / 读失败 / 内容不是 JSON）时 `readSpaceDataRaw` 返回 **null**。
     这时**绝不能**回 hasData:false —— 前端拿到「服务端是空的 + 本地非空」会立刻 saveNow() 把 D1 那一行
     覆盖成本地内容，归档里的其余收藏就永久丢了（R2 里还在，但没人再引用）。
     所以回 503 + retry:true，让前端这次什么都不做（前端对非 200/非 ok 就是直接 return），稍后重试。 */
  const raw = await readSpaceDataRaw(env, row, { restore: true });
  if (raw === null) {
    return json({ ok: false, retry: true, code: 'RESTORE_FAILED', msg: '收藏内容暂时读取失败，请稍后重试' }, 503);
  }
  const data = readSpaceData(raw);
  const hasData = data.boxes.length > 0 || data.subs.length > 0;
  const updatedAt = (row && row.updated_at) || now;

  /* 每次都给一遍 Set-Cookie：Max-Age 2 年从这次访问重新起算（用户常来就永不过期） */
  return json(
    { ok: true, fresh: false, hasData: hasData, data: data, updated_at: updatedAt },
    200,
    { 'Set-Cookie': gidCookieHeader(gid) }
  );
}
