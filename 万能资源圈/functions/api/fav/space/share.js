/**
 * POST /api/fav/space/share —— 为某个收藏夹生成 / 复用分享码（v7.1）
 *
 * 请求：{ "boxId": "b_default", "code": "UELX2ZYK"（可选，本地已有分享码就带上） }（带 cookie）
 * 200：{ ok:true, code:'XXXXXXXX', created:true|false }
 * 400：{ ok:false, msg:'收藏码已被占用' | '缺少收藏夹' }
 * 401：{ ok:false, code:'NO_SPACE', msg:'请刷新页面' }   ← 只有"没有合法 gid cookie"才 401
 *     （v7.6：懒建行 —— 库里没这一行不再 401，先 INSERT OR IGNORE 补一行 data='{}' 再往下走）
 *
 * 与旧 `POST /api/fav/share`（快照）的本质区别：这里**不存内容**，只记「哪个码 → 哪个空间 / 哪个夹」。
 * 打开分享链接时现场去 fav_spaces.data 里取，所以主人改了夹，订阅者立刻看到最新内容。
 *
 * 三条分支（契约 §3.3）：
 *   ① 带 code 且在 fav_links 里、且就是自己的这个夹 → 只刷新时间，返回原码（不换码）
 *   ② 带 code 但那个码是别人的（别的空间 / 同一个空间但别的夹）→ 400 占用，绝不抢
 *   ③ 其余（没带 code / 带了但库里没有）→ 生成 8 位新码，双表去重（fav_links + 旧 fav_shares）
 *
 * 新码还会回写进 fav_spaces.data 里对应 box 的 shareCode —— 前端靠这个字段下次直接复用同一个码。
 */
import { json, readJSON, rateLimit, genResourceCode } from '../../../_utils.js';
import { ensureFavSpaceTables, readGid, bjNow, getSpace, RE_CODE } from './_lib.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  if (!rateLimit(request, 'favspace-share', 60)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);

  const gid = readGid(request);
  if (!gid) return json({ ok: false, code: 'NO_SPACE', msg: '请刷新页面' }, 401);

  const body = await readJSON(request);
  const boxId = String((body && body.boxId) || '').trim().slice(0, 40);
  if (!boxId) return json({ ok: false, msg: '缺少收藏夹' }, 400);
  const wantCode = String((body && body.code) || '').trim().toUpperCase();

  await ensureFavSpaceTables(env);
  const now = bjNow(0);
  /* v7.6【懒建行】：init 不再建空行（见 space/init.js），所以"还没 save 过就点分享"是可能发生的
     —— 那一刻库里根本没有这一行。原来这里 getSpace 查不到就 401，等于把第一次分享的人挡在门外。
     现在与 save 同口径：**有合法 gid cookie 就允许**，行不存在先 INSERT OR IGNORE 补一行 data='{}'
     （并发两次也只建一行），再照旧往下走 —— 下面的"回写 shareCode"本来就在找不到 box 时静默跳过
     （契约允许：夹可能还只在本地）。
     仍然只有"连合法 gid cookie 都没有"才 401（就是本函数开头那一处）。 */
  let space = await getSpace(env, gid);
  if (!space) {
    try {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO fav_spaces (id, data, created_at, updated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(gid, '{}', now, now, now).run();
    } catch (e) {
      console.error('v7.6 fav_spaces 懒建行失败（继续尝试读取）:', e && e.message);
    }
    space = await getSpace(env, gid);
  }
  if (!space) return json({ ok: false, code: 'NO_SPACE', msg: '请刷新页面' }, 401);

  /* ① / ② 带 code 的先判归属 */
  if (wantCode && RE_CODE.test(wantCode)) {
    let link = null;
    try {
      link = await env.DB.prepare('SELECT code, space_id, box_id FROM fav_links WHERE code = ?').bind(wantCode).first();
    } catch (e) { link = null; }

    if (link) {
      if (String(link.space_id) === gid && String(link.box_id) === boxId) {
        try { await env.DB.prepare('UPDATE fav_links SET updated_at = ? WHERE code = ?').bind(now, wantCode).run(); } catch (e) {}
        return json({ ok: true, code: wantCode, created: false });
      }
      /* 码在库里但挂的不是"我的这个夹"：别人的码，或我自己另一个夹的码。两种都不能给它用。 */
      return json({ ok: false, msg: '收藏码已被占用' }, 400);
    }
    /* 码不在 fav_links（可能是旧快照码、也可能是随手传的）→ 落到 ③ 生成新码，
       让前端换用新码（不报错，用户不会看到一次莫名其妙的失败）。 */
  }

  /* ③ 生成 8 位新码：与资源解锁码同一套（genResourceCode），双表去重 */
  let code = '';
  for (let i = 0; i < 10; i++) {
    let c = '';
    try { c = String(genResourceCode() || '').trim().toUpperCase(); } catch (e) { c = ''; }
    if (!c || !RE_CODE.test(c)) continue;
    let dup = false;
    try {
      const r = await env.DB.prepare('SELECT 1 AS x FROM fav_links WHERE code = ?').bind(c).first();
      dup = !!(r && r.x);
    } catch (e) { dup = false; }
    if (!dup) {
      try {
        const r2 = await env.DB.prepare('SELECT 1 AS x FROM fav_shares WHERE code = ?').bind(c).first();
        dup = !!(r2 && r2.x); /* 旧快照表里的码也不能撞（两种码共用一个命名空间） */
      } catch (e) { dup = false; }
    }
    if (!dup) { code = c; break; }
  }
  if (!code) return json({ ok: false, msg: '生成失败，请重试' }, 500);

  try {
    await env.DB.prepare(
      'INSERT INTO fav_links (code, space_id, box_id, created_at, updated_at, last_access_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(code, gid, boxId, now, now, '').run();
  } catch (e) {
    console.error('fav_links 写入失败:', e && e.message);
    return json({ ok: false, msg: '保存失败，请重试' }, 500);
  }

  /* 把新码写回 fav_spaces.data 里对应 box 的 shareCode ——
     原地改那份 JSON（不重建结构）：其它字段一律原样保留。
     找不到这个 box 就只建 link、不报错（契约允许：夹可能还只在本地没上传）。 */
  try {
    let obj = null;
    try { obj = JSON.parse(String(space.data == null || space.data === '' ? '{}' : space.data)); } catch (e) { obj = null; }
    if (obj && typeof obj === 'object' && Array.isArray(obj.boxes)) {
      const box = obj.boxes.find((b) => b && typeof b === 'object' && String(b.id) === boxId);
      if (box) {
        box.shareCode = code;
        await env.DB.prepare('UPDATE fav_spaces SET data = ?, updated_at = ? WHERE id = ?')
          .bind(JSON.stringify(obj), now, gid).run();
      }
    }
  } catch (e) {
    /* 回写失败不影响"码已经能用了"这件事：前端从响应里拿到 code 一样能分享 */
    console.error('fav_spaces 回写 shareCode 失败（不影响分享码可用）:', e && e.message);
  }

  return json({ ok: true, code: code, created: true });
}
