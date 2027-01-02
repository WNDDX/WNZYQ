/**
 * POST /api/fav/space/save —— 整包上传收藏（前端防抖 400ms 调一次）
 *
 * 请求：{ "data": { "boxes": [...], "subs": [...] } }（带 cookie）
 * 200：{ ok:true, updated_at }
 * 401：{ ok:false, code:'NO_SPACE', msg:'数据失效' }   ← 没有合法 gid cookie（前端收到后先 init 再重传一次）
 * 400：{ ok:false, msg:'超出限制' | '数据失效' | '暂无内容' }
 * 429：{ ok:false, msg:'超出限制' }   ← **只有新建行**会撞「每 IP 每日新建配额」（v7.41 · LG-01；与限流同口径）
 * 507：{ ok:false, msg:'超出限制' }   ← **只有新建行**会被拦（v7.22；v7.41 起到 85% 软水位也拦新建）
 *
 * ⚠ v7.6 起「库里没有这一行」不再返回 401：init 不再建空行（懒建行），第一次收藏的人本来就还没有行，
 *    这里 INSERT OR IGNORE 现补一行即可。**只有"连合法 gid cookie 都没有"才是 401**。
 *
 * 三件事一起做：
 *   ① 清洗 + 校验上限后整包写 fav_spaces.data（不整包信任前端）
 *   ② 顺带「登记链接」：boxes 里带了合法 shareCode 的，往 fav_links 登记 / 续期（已存在就不新增）。
 *      被别人占用的码**不抢**——只动 space_id + box_id 都是自己的那条。
 *   ③ v7.6：保存后如果一条收藏都没有、且没有任何 fav_links 引用 → 删掉这行（不留空行）。
 *
 * v7.22 存储治理（审计 S-01 / S-02）：
 *   · **新建行前过全局总量护栏**（`checkNewSpaceBudget`：总行数 ≤5 万 且 data 总字节 ≤350MB）——
 *     超限只拦新建，**已有行的更新照常放行**（不能因为别人刷爆容量让老用户存不下收藏）。
 *   · **每空间 fav_links 上限** = `linkCapFor(夹数)`；同一 (space_id, box_id) 只更新不新增。
 *   · 链接登记从「每夹 2 条 SQL」改成「一次查重 + 一次 batch」，最多 3 次往返（原来 100 个夹 = 200 次）。
 */
import { json, readJSON, rateLimit } from '../../../_utils.js';
import {
  ensureFavSpaceTables, readGid, bjNow, cleanSpaceData, spaceExists,
  checkNewSpaceBudget, noteNewSpaceCreated, linkCapFor, deleteFavColdObject,
  readNewSpaceQuota, bumpNewSpaceQuota, noteFavSpaceAlert,
} from './_lib.js';

/* D1 单条 SQL 的绑定参数上限是 100 → 每批 90 个码（留余量） */
const CODE_CHUNK = 90;

/**
 * 把「夹 → 分享码」登记进 fav_links（上限内新增、已存在则续期、别人的码不抢）。
 *
 * @param {object} env Workers 环境
 * @param {string} gid 空间 id（= fav_links.space_id）
 * @param {Array} boxes 清洗后的夹列表
 * @param {string} now 北京时间串
 * @returns {Promise<{added:number, touched:number, skipped:number}>} 统计（失败不影响整包保存）
 */
async function syncFavLinks(env, gid, boxes, now) {
  const out = { added: 0, touched: 0, skipped: 0 };
  /* 同一个码只认第一次出现的那个夹（重复 code 会让 fav_links.code 主键冲突） */
  const codeToBox = new Map();
  for (const box of (boxes || [])) {
    if (!box || !box.shareCode) continue;
    if (codeToBox.has(box.shareCode)) continue;
    codeToBox.set(box.shareCode, box.id);
  }
  const codes = Array.from(codeToBox.keys());
  if (!codes.length) return out;

  /* ① 本空间已经有多少条链接（判上限用）——数不出来就按「已满」保守处理：本次不新增 */
  const cap = linkCapFor((boxes || []).length);
  let used = cap;
  try {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM fav_links WHERE space_id = ?').bind(gid).first();
    used = Number((r && r.n) || 0);
  } catch (e) {
    console.error('fav_links 计数失败（本次不新增链接）:', e && e.message);
    return out;
  }

  /* ② 一次查重：这些码在库里归谁（分批，通常就一批） */
  const existing = new Map();
  for (let i = 0; i < codes.length; i += CODE_CHUNK) {
    const chunk = codes.slice(i, i + CODE_CHUNK);
    const ph = chunk.map(() => '?').join(',');
    try {
      const r = await env.DB.prepare('SELECT code, space_id, box_id FROM fav_links WHERE code IN (' + ph + ')')
        .bind(...chunk).all();
      for (const row of ((r && r.results) || [])) existing.set(String(row.code), row);
    } catch (e) {
      console.error('fav_links 查重失败（本次不登记链接，收藏本身照常保存）:', e && e.message);
      return out;
    }
  }

  /* ③ 组语句：自己的码 → 续期；没主的码 → 上限内新增；别人的码 → 一律不动 */
  const stmts = [];
  for (const code of codes) {
    const boxId = codeToBox.get(code);
    const hit = existing.get(code);
    if (hit) {
      if (String(hit.space_id) === gid && String(hit.box_id) === String(boxId)) {
        stmts.push(env.DB.prepare('UPDATE fav_links SET updated_at = ? WHERE code = ? AND space_id = ? AND box_id = ?')
          .bind(now, code, gid, boxId));
        out.touched++;
      } else {
        out.skipped++; /* 别人的码 / 本空间别的夹的码：绝不抢 */
      }
      continue;
    }
    if (used >= cap) { out.skipped++; continue; }
    stmts.push(env.DB.prepare(
      'INSERT OR IGNORE INTO fav_links (code, space_id, box_id, created_at, updated_at, last_access_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(code, gid, boxId, now, now, ''));
    used++;
    out.added++;
  }
  if (!stmts.length) return out;
  try {
    if (typeof env.DB.batch === 'function') await env.DB.batch(stmts);
    else for (const s of stmts) await s.run();
  } catch (e) {
    /* 吞掉并留痕：一条链接没登记上，不该让用户刚存的收藏整包失败 */
    console.error('fav_links 登记失败（不影响收藏保存）:', e && e.message);
  }
  return out;
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '系统维护' }, 503);
  if (!rateLimit(request, 'favspace-save', 240)) return json({ ok: false, msg: '超出限制' }, 429);

  const gid = readGid(request);
  if (!gid) return json({ ok: false, code: 'NO_SPACE', msg: '数据失效' }, 401);

  const body = await readJSON(request);
  /* 没有 data 字段一律拒：不能把"请求体忘了带 data"当成"清空收藏"——那是不可逆的误删。 */
  if (!body || !body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    return json({ ok: false, msg: '暂无内容' }, 400);
  }

  const cleaned = cleanSpaceData(body.data);
  if (!cleaned.ok) return json({ ok: false, msg: cleaned.msg }, 400);

  await ensureFavSpaceTables(env);
  const now = bjNow(0);
  const dataJson = JSON.stringify(cleaned.data);

  /* v7.6【懒建行】：init 不再建空行（见 init.js），所以"库里还没有这一行"在这里是**常态**
     —— 第一次真正收藏的人就是这种状态，不再是 401。有合法 gid cookie 就允许保存。
     v7.22（S-01）：**只在新建行时**过全局总量护栏；已有行的更新不查、不拦。
     先问一次"在不在"（只查主键、不读 data，避免每次 save 白读 480KB）。 */
  let exists = false;
  try { exists = await spaceExists(env, gid); } catch (e) { exists = false; }

  if (!exists) {
    /* v7.41（LG-01）：新建行先过「每 IP 每日新建配额」（默认 20/天，env.FAV_NEW_CAP 可调；读改写失败按放行处理）。
       与现有限流错误同口径：429 + '超出限制'。已有行的更新（exists=true）完全不查配额、不受影响。 */
    const quota = await readNewSpaceQuota(env, request);
    if (!quota.ok) return json({ ok: false, msg: '超出限制' }, 429);

    const budget = await checkNewSpaceBudget(env);
    if (!budget.ok) {
      /* v7.41（LG-01）：硬上限或用满 85% 软水位 → 只拦新建，顺手写 settings.storage_alert（后台系统体检出红点）。
         告警写入自带 10 分钟进程内节流 + 失败吞掉：绝不影响「拒新建」这个主决策。 */
      try { await noteFavSpaceAlert(env, budget); } catch (eA) { /* 告警失败不影响返回 */ }
      /* 507 Insufficient Storage：容量护栏挡下新建行。文案与前端无关（前端只关心 401/NO_SPACE）。 */
      return json({ ok: false, msg: '超出限制' }, 507);
    }
    try {
      const ins = await env.DB.prepare(
        'INSERT OR IGNORE INTO fav_spaces (id, data, created_at, updated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(gid, dataJson, now, now, now).run();
      /* 真的插进去一行才记账（并发两次只有一次 changes=1）；配额只在真新建时 +1（被拒/并发输掉的不消耗名额） */
      if (Number((ins && ins.meta && ins.meta.changes) || 0) > 0) {
        noteNewSpaceCreated();
        try { await bumpNewSpaceQuota(env, quota); } catch (eQ) { /* 配额记账失败不阻断保存 */ }
      }
    } catch (e) {
      console.error('fav_spaces 新建失败:', e && e.message);
      return json({ ok: false, msg: '保存失败' }, 500);
    }
  }

  try {
    await env.DB.prepare('UPDATE fav_spaces SET data = ?, updated_at = ?, last_seen_at = ? WHERE id = ?')
      .bind(dataJson, now, now, gid).run();
  } catch (e) {
    console.error('fav_spaces 保存失败:', e && e.message);
    return json({ ok: false, msg: '保存失败' }, 500);
  }

  /* 登记链接：把「哪个夹的分享码」记到 fav_links，GET 分享才能 O(1) 从码查到空间。 */
  try { await syncFavLinks(env, gid, cleaned.data.boxes, now); } catch (e) {
    console.error('fav_links 登记异常（不影响收藏保存）:', e && e.message);
  }

  /* v7.6【空空间回收】：清洗后一条收藏都没有（一个夹都没有 + 没有任何订阅）→ 这行没有存在价值，
     留着就是"空行堆存储"。但**先看有没有分享链接指着它**：有链接就照常留着这行。
     顺序上必须放在登记链接**之后**：本次保存刚分享出去的夹也算"有链接引用"。 */
  try {
    const boxes = (cleaned.data && cleaned.data.boxes) || [];
    const subs = (cleaned.data && cleaned.data.subs) || [];
    /* v7.6 口径：只有「**真的一个夹都没有**、也没有订阅」才回收这行。 */
    const noItems = boxes.length === 0 && subs.length === 0;
    if (noItems) {
      const ref = await env.DB.prepare('SELECT 1 AS x FROM fav_links WHERE space_id = ? LIMIT 1').bind(gid).first();
      if (!ref || !ref.x) {
        await env.DB.prepare('DELETE FROM fav_spaces WHERE id = ?').bind(gid).run();
        /* v7.22（S-07）：行没了 → 它在冷归档桶里的对象也一并 best-effort 删掉（否则成永久孤儿） */
        await deleteFavColdObject(env, gid);
      }
    }
  } catch (e) {
    /* 回收失败不影响本次保存：最坏情况是多留一行空空间，下次保存/每日清理还会再试 */
    console.error('v7.6 空收藏空间回收失败（不影响本次保存）:', e && e.message);
  }

  return json({ ok: true, updated_at: now });
}
