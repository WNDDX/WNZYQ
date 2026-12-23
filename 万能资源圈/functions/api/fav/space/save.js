/**
 * POST /api/fav/space/save —— 整包上传收藏（前端防抖 400ms 调一次）
 *
 * 请求：{ "data": { "boxes": [...], "subs": [...] } }（带 cookie）
 * 200：{ ok:true, updated_at }
 * 401：{ ok:false, code:'NO_SPACE', msg:'请刷新页面' }   ← 没有合法 gid cookie（前端收到后先 init 再重传一次）
 * 400：{ ok:false, msg:'收藏内容超出上限' | '收藏内容格式不正确' | '缺少收藏内容' }
 *
 * ⚠ v7.6 起「库里没有这一行」不再返回 401：init 不再建空行（懒建行），第一次收藏的人本来就还没有行，
 *    这里 INSERT OR IGNORE 现补一行即可。**只有"连合法 gid cookie 都没有"才是 401**。
 *
 * 三件事一起做：
 *   ① 清洗 + 校验上限后整包写 fav_spaces.data（不整包信任前端）
 *   ② 顺带「登记链接」：boxes 里带了合法 shareCode 的，往 fav_links 插一条（已存在就不动）。
 *      被别人占用的码**不抢**——INSERT OR IGNORE + 后面的 UPDATE 带 space_id 条件，
 *      两处都不会改到别人的行。
 *   ③ v7.6：保存后如果一条收藏都没有、且没有任何 fav_links 引用 → 删掉这行（不留空行）。
 */
import { json, readJSON, rateLimit } from '../../../_utils.js';
import { ensureFavSpaceTables, readGid, bjNow, cleanSpaceData } from './_lib.js';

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
  /* v7.6【懒建行】：init 不再建空行（见 init.js），所以"库里还没有这一行"在这里是**常态**
     —— 第一次真正收藏的人就是这种状态，不再是 401。有合法 gid cookie 就允许保存：
     先 INSERT OR IGNORE 补行（并发两次也只会有一行），再 UPDATE 覆盖内容。 */
  const now = bjNow(0);
  const dataJson = JSON.stringify(cleaned.data);
  try {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO fav_spaces (id, data, created_at, updated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(gid, dataJson, now, now, now).run();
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

  /* v7.6【空空间回收】：清洗后一条收藏都没有（所有夹的 items 全空 + 没有任何订阅）→ 这行没有存在价值，
     留着就是"空行堆存储"（审计 §1.2 的 A 处那类空行）。但**先看有没有分享链接指着它**：
     fav_links 是「码 → 空间」的占位记录（故意不删，防旧码被复用指到别人的新夹），
     有链接就照常留着这行（data 是空的，链接打开即空态），一条链接都没有才把行删掉。
     顺序上必须放在下面登记链接**之后**：本次保存刚分享出去的夹也算"有链接引用"。 */
  try {
    const boxes = (cleaned.data && cleaned.data.boxes) || [];
    const subs = (cleaned.data && cleaned.data.subs) || [];
    /* v7.6 口径（lead 复核后收窄）：只有「**真的一个夹都没有**、也没有订阅」才回收这行。
       原来按"所有夹的 items 全空"判 —— 那会把用户起过名字的空夹（比如"想买的"）连夹名一起删掉，
       而且前端本地总会带一个默认夹 ⇒ 会变成 save→删行→init 返回 fresh→前端再传回来的来回。
       只留空壳 data 的行（一个夹都没有的那种 `{}`）仍由 track.js 每日任务按
       data=''/'{}'/NULL 回收，那条不看 boxes，历史遗留的空行照样会被清掉。 */
    const noItems = boxes.length === 0 && subs.length === 0;
    if (noItems) {
      const ref = await env.DB.prepare('SELECT 1 AS x FROM fav_links WHERE space_id = ? LIMIT 1').bind(gid).first();
      if (!ref || !ref.x) {
        await env.DB.prepare('DELETE FROM fav_spaces WHERE id = ?').bind(gid).run();
      }
    }
  } catch (e) {
    /* 回收失败不影响本次保存：最坏情况是多留一行空空间，下次保存/每日清理还会再试 */
    console.error('v7.6 空收藏空间回收失败（不影响本次保存）:', e && e.message);
  }

  return json({ ok: true, updated_at: now });
}
