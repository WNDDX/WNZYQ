/**
 * POST /api/fav/space/save —— 整包上传收藏（前端防抖 400ms 调一次）
 *
 * 请求：{ "data": { "boxes": [...], "subs": [...] } }（带 cookie）
 * 200：{ ok:true, updated_at }
 * 401：{ ok:false, code:'NO_SPACE', msg:'请刷新页面' }   ← 没有/失效 cookie（前端收到后先 init 再重传一次）
 * 400：{ ok:false, msg:'收藏内容超出上限' | '收藏内容格式不正确' | '缺少收藏内容' }
 *
 * 两件事一起做：
 *   ① 清洗 + 校验上限后整包写 fav_spaces.data（不整包信任前端）
 *   ② 顺带「登记链接」：boxes 里带了合法 shareCode 的，往 fav_links 插一条（已存在就不动）。
 *      被别人占用的码**不抢**——INSERT OR IGNORE + 后面的 UPDATE 带 space_id 条件，
 *      两处都不会改到别人的行。
 */
import { json, readJSON, rateLimit } from '../../../_utils.js';
import { ensureFavSpaceTables, readGid, bjNow, cleanSpaceData, getSpace } from './_lib.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  if (!rateLimit(request, 'favspace-save', 240)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);

  const gid = readGid(request);
  if (!gid) return json({ ok: false, code: 'NO_SPACE', msg: '请刷新页面' }, 401);

  const body = await readJSON(request);
  /* 没有 data 字段一律拒：不能把"请求体忘了带 data"当成"清空收藏"——那是不可逆的误删。 */
  if (!body || !body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    return json({ ok: false, msg: '缺少收藏内容' }, 400);
  }

  const cleaned = cleanSpaceData(body.data);
  if (!cleaned.ok) return json({ ok: false, msg: cleaned.msg }, 400);

  await ensureFavSpaceTables(env);
  const row = await getSpace(env, gid);
  if (!row) return json({ ok: false, code: 'NO_SPACE', msg: '请刷新页面' }, 401);

  const now = bjNow(0);
  const dataJson = JSON.stringify(cleaned.data);
  try {
    await env.DB.prepare('UPDATE fav_spaces SET data = ?, updated_at = ?, last_seen_at = ? WHERE id = ?')
      .bind(dataJson, now, now, gid).run();
  } catch (e) {
    console.error('fav_spaces 保存失败:', e && e.message);
    return json({ ok: false, msg: '保存失败，请重试' }, 500);
  }

  /* 登记链接：把「哪个夹的分享码」记到 fav_links，GET 分享才能 O(1) 从码查到空间。
     单个码登记失败不影响整包保存（最坏情况是那个码的分享页查不到，收藏本身是安全的）。 */
  for (const box of cleaned.data.boxes) {
    if (!box.shareCode) continue;
    try {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO fav_links (code, space_id, box_id, created_at, updated_at, last_access_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(box.shareCode, gid, box.id, now, now, '').run();
      /* 只刷新"自己的"那条：where 里带 space_id + box_id，别人的同码行一个字都不会动 */
      await env.DB.prepare('UPDATE fav_links SET updated_at = ? WHERE code = ? AND space_id = ? AND box_id = ?')
        .bind(now, box.shareCode, gid, box.id).run();
    } catch (e) {
      /* 吞掉并留痕：一条链接没登记上，不该让用户刚存的收藏整包失败 */
      console.error('fav_links 登记失败（不影响收藏保存）:', box.shareCode, e && e.message);
    }
  }

  return json({ ok: true, updated_at: now });
}
