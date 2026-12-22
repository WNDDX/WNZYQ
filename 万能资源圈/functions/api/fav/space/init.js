/**
 * POST /api/fav/space/init —— 匿名收藏空间：认身份 / 建身份 / 取回整包
 *
 * 用途：收藏不再只存在浏览器 localStorage 里。首次打开页面时调一次，服务端发一个
 *       匿名 id（cookie `wnzyq_gid`）并建一行空的 fav_spaces；之后 save 都认这个 id。
 *       前端拿到 `hasData` 决定「用服务端覆盖本地」/「把本地传上去」/「两边合并」。
 *
 * 请求：无需 body（空 {} 也行）。带 cookie 就走"取回"，不带就"新建并发 cookie"。
 * 200：{ ok:true, fresh, hasData, data:{boxes:[],subs:[]}, updated_at }
 *   · fresh = 这次新建了空间行（前端可据此知道刚发的 cookie 是新的）
 *   · hasData = boxes.length>0 || subs.length>0
 *
 * 幂等：重复调只会刷新 last_seen_at；cookie 里的 id 在库里查不到时，**沿用这个 id** 建行
 *       （不另发新 id）——否则用户被清过库后，页面上的旧 id 与新 id 会打架。
 */
import { json, rateLimit } from '../../../_utils.js';
import {
  ensureFavSpaceTables, readGid, newSpaceId, gidCookieHeader, bjNow, getSpace, readSpaceData,
} from './_lib.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  if (!rateLimit(request, 'favspace-init', 120)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);

  await ensureFavSpaceTables(env);

  const now = bjNow(0);
  let gid = readGid(request);
  let row = await getSpace(env, gid);
  let fresh = false;

  if (!gid) {
    /* 没有合法 cookie（首次访问 / 被清过）→ 新身份 */
    gid = newSpaceId();
    row = null;
  }

  if (!row) {
    fresh = true;
    try {
      await env.DB.prepare('INSERT INTO fav_spaces (id, data, created_at, updated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)')
        .bind(gid, '{}', now, now, now).run();
    } catch (e) {
      /* 同一 cookie 并发调两次：另一路已经插好了。这里的 INSERT 没有主键冲突处理，
         所以失败后**再读一次**——读到就当已有（fresh=false），读不到才是真的失败。 */
      row = await getSpace(env, gid);
      if (!row) {
        console.error('fav_spaces 建行失败:', e && e.message);
        return json({ ok: false, msg: '初始化失败，请重试' }, 500);
      }
      fresh = false;
    }
  } else {
    /* 老身份：只刷新"最近出现"，不动 updated_at（updated_at 是内容变更时间，取回不算改内容） */
    try { await env.DB.prepare('UPDATE fav_spaces SET last_seen_at = ? WHERE id = ?').bind(now, gid).run(); } catch (e) {}
  }

  const data = readSpaceData(row && row.data);
  const hasData = data.boxes.length > 0 || data.subs.length > 0;
  const updatedAt = (row && row.updated_at) || now;

  /* 每次都给一遍 Set-Cookie：Max-Age 2 年从这次访问重新起算（用户常来就永不过期） */
  return json(
    { ok: true, fresh: fresh, hasData: hasData, data: data, updated_at: updatedAt },
    200,
    { 'Set-Cookie': gidCookieHeader(gid) }
  );
}
