/**
 * 收藏夹分享短码接口（v740：多收藏夹 / 可订阅；v745：码长 6→8，与资源解锁码同一套生成逻辑）
 *
 * 用途：把【某个自建收藏夹】的 id 快照存到服务端，换一个码；别人凭码订阅后能看到这份快照。
 *       快照模式：分享那一刻的内容；之后改了夹要【重新分享】（带同一个 code 覆盖）。
 *
 * v745 条2（老板【收藏码 6 位 → 8 位，复用资源解锁码的逻辑】）：
 *   · 生码直接复用 functions/_utils.js 的 genResourceCode()（R221 发的资源解锁码就是它），
 *     码长 8、字符集 [A-Z0-9]、crypto.getRandomValues 取样——**同一个函数**，不再各写一份，
 *     免得以后两边口径走散（复制一份的代价就是这种不一致）。
 *   · 历史 6 位码继续可用：校验时先按 8 位判，不匹配再按 6 位判（老链接不能失效）；
 *     但**新生成的只生成 8 位**，已存在的 6 位码在重新分享时原样保留、不强制升级。
 *
 * POST /api/fav/share   【v7.22（Q7 老板 2026-12-27 决定 A：关掉旧接口）→ 已冻结】
 *   · 现在一律返回 410 + `{ ok:false, msg:'该功能已停用' }`，**不再匿名写入 fav_shares**。
 *   · 原因（04_storage.md S-02 / S-03）：旧快照入口无鉴权、无上限、无过期，可被脚本灌满 D1；
 *     新的收藏分享已改走 `/api/fav/space/share`（fav_links → fav_spaces 实时内容）。
 *   · 文件不删、路由保留：删文件会让还在用旧链接的客户端拿到 404 生页面，这里给明确的「已停用」。
 *   · 旧写法（历史参考）：body { ids:[...], name, code? } → 新建/覆盖 fav_shares 并回码。
 *
 * GET /api/fav/share?code=A7K2M9QC
 *   v7.1（收藏/订阅一体化）：**先查新链接表 fav_links**，命中就现场去 fav_spaces 取实时内容
 *     → 200 { ok:true, source:'space', code, boxId, name, items:[…], ids:[…], count, updated_at, isOwner }
 *   没命中才回落下面的旧快照（老码继续能用）
 *     → 200 { ok:true, source:'legacy', code, name, ids:[...], count, updated_at, expires_at, isOwner:false }
 *   → 400 格式错 / 404 不存在
 *   v7.1：**停用 30 天过期** —— 不再因为 expires_at 已过就返回 410 并把行删掉（那会让所有老码
 *        在一夜之间集体失效）。现在过期只影响"要不要清理"，不影响"能不能打开"；已被删的旧码照旧 404。
 *   v7.6：收藏条目**只存指针**（{id,at,note}，见 space/_lib.js 的 cleanItem），
 *        GET 这里按 ids 去 products 现补 title/price/cid/img（hydrateItems，每批 ≤90 个 id）。
 *        响应结构与字段名完全不变，只是资料改成"现取"而非"库里存的那份快照"。
 *
 * 表：fav_links/fav_spaces（v7.1 新表，见 api/fav/space/_lib.js）+ fav_shares（旧快照，懒建 + 幂等补列）。
 */
import { json, rateLimit, bjNow } from '../../_utils.js';
import {
  ensureFavSpaceTables, readGid, readSpaceData, cleanItems, hydrateItems, readSpaceDataRaw,
} from './space/_lib.js';

const CODE_LEN = 8;               /* 新码长度＝资源解锁码长度（R221 口径） */
const CODE_LEN_LEGACY = 6;        /* v740 及以前发出去的历史码，只判不改 */
const MAX_IDS = 300;
/* 码格式：先 8 位，再 6 位（历史码放行）。两段同一字符集 [A-Z0-9]。 */
const RE_CODE_NEW = new RegExp('^[A-Z0-9]{' + CODE_LEN + '}$');
const RE_CODE_LEGACY = new RegExp('^[A-Z0-9]{' + CODE_LEN_LEGACY + '}$');
function __isValidCode(s) {
  const v = String(s == null ? '' : s).trim().toUpperCase();
  return RE_CODE_NEW.test(v) || RE_CODE_LEGACY.test(v);
}

let __tableReady = false;
async function ensureFavSharesTable(env) {
  if (__tableReady) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS fav_shares (
         code       TEXT PRIMARY KEY,
         ids        TEXT NOT NULL,
         name       TEXT NOT NULL DEFAULT '',
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL DEFAULT '',
         expires_at TEXT NOT NULL
       )`
    ).run();
    /* 老表（v739 只有 code/ids/created_at/expires_at）→ 幂等补列 */
    try {
      const cols = ((await env.DB.prepare('PRAGMA table_info(fav_shares)').all()).results || []).map((c) => c.name);
      if (!cols.includes('name')) { try { await env.DB.prepare("ALTER TABLE fav_shares ADD COLUMN name TEXT NOT NULL DEFAULT ''").run(); } catch (e) {} }
      if (!cols.includes('updated_at')) { try { await env.DB.prepare("ALTER TABLE fav_shares ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''").run(); } catch (e) {} }
    } catch (e) { /* PRAGMA 失败不阻断，后面按无列处理 */ }
    __tableReady = true;
  } catch (e) {
    console.error('fav_shares 建表失败:', e && e.message);
  }
}

/* v7.8：北京时间收敛到 `_utils.js` 的 bjNow()（全站唯一实现）。保留函数名当薄包装，
   __getSpaceShare / onRequestPost 里的调用点一个字都不用改。 */
function __bjNow(offsetDays) {
  return bjNow(offsetDays);
}
/* v7.22（Q7）：__genCode / __cleanName 已随 POST 冻结一并删除（只服务旧快照写入） */
function __cleanIds(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const v = Number(arr[i]);
    if (!Number.isInteger(v) || v <= 0) continue;
    if (seen.has(v)) continue;
    seen.add(v);
    out.push(v);
    if (out.length >= MAX_IDS) break;
  }
  return out;
}
/* v7.1：__purgeExpired（到期即 DELETE 旧快照）已删除。
   契约要求「停用 30 天过期」——老板的方案里旧码要有备无患地永久可用，
   一旦这批行被主动清掉就再也找不回来了（用户拿旧链接来问"为什么失效"，运维也无从恢复）。
   将来真要清理，交给离线的运维任务按明确名单做，不在读路径上做不可逆的删除。 */

/* ===== v7.1：新链接（fav_links → fav_spaces）优先 =====================================
   命中就返回实时内容（主人改了夹，订阅者立刻看到）；没命中返回 null，由调用方回落旧快照。
   这里**任何异常都返回 null**（不是 500）：新表还没建、数据坏了，都不能让老码打不开。 */
async function __getSpaceShare(env, request, code) {
  let link = null;
  try {
    await ensureFavSpaceTables(env);
    link = await env.DB.prepare('SELECT code, space_id, box_id, last_access_at FROM fav_links WHERE code = ?')
      .bind(code).first();
  } catch (e) {
    return null;
  }
  if (!link) return null;

  const boxId = String(link.box_id || '');
  const gid = readGid(request);
  const isOwner = !!gid && gid === String(link.space_id || '');

  let space = null;
  try {
    space = await env.DB.prepare('SELECT id, data, updated_at FROM fav_spaces WHERE id = ?')
      .bind(link.space_id).first();
  } catch (e) { space = null; }

  /* v7.8：这行可能被冷归档了（data = `{"_archived":1}`，正文在 R2 fav-cold/<gid>.json）。
     分享是**路人只读**路径 → restore:false：从 R2 读回来用，但**不写回 D1**
     （不能因为有人点了分享就去改别人的行；主人下次 init 时才会自愈写回）。 */
  const raw = space ? await readSpaceDataRaw(env, space, { restore: false }) : '{}';
  const data = readSpaceData(raw);
  const box = data.boxes.find((b) => b && typeof b === 'object' && String(b.id) === boxId) || null;

  /* 访问时间：给"这个链接还有没有人在用"留依据（失败不算错，分享页照开） */
  try {
    await env.DB.prepare('UPDATE fav_links SET last_access_at = ? WHERE code = ?').bind(__bjNow(0), code).run();
  } catch (e) {}

  if (!box) {
    /* 码是有效的，但那个夹已经被删了/还没上传过。**仍然 200**：让前端显示空态而不是"页面出错"。
       注意 isOwner 在这里按契约固定 false —— 这个链接已经指向不到任何内容了。 */
    return json({
      ok: true,
      source: 'space',
      code: code,
      boxId: boxId,
      name: '收藏夹',
      items: [],
      ids: [],
      count: 0,
      updated_at: (space && space.updated_at) || '',
      isOwner: false,
    });
  }

  const c = cleanItems(box.items);
  /* v7.6：库里只存指针（{id,at,note}），展示要的 title/price/cid/img 在这里按 id 去 products 现取。
     **响应结构一个字不变**（items 仍是 {id,title,price,cid,img,at,note}）——前端不用改。
     查不到的条目回落旧字段 / 空值，由前端按 DATA.products 判"已下架"。 */
  /* 旧数据（v7.6 之前存的）里可能还带着完整快照：cleanItems 会把它们剥掉（库里不该再存资料），
     但如果那个资源已经被后台删了，现取也取不到 —— 这时拿旧快照的标题/封面兜一下底，
     比给用户一行空标题好（前端照样按 DATA.products 标"已下架"）。
     只作为 hydrateItems 查不到时的回落：把旧字段按 id 贴回指针再交给它，取值优先级仍是"现取的优先"。 */
  const __oldSnap = new Map();
  if (Array.isArray(box.items)) {
    for (const raw of box.items) {
      const id = Number(raw && raw.id);
      if (!Number.isInteger(id) || id <= 0 || __oldSnap.has(id)) continue;
      __oldSnap.set(id, { title: raw.title, price: raw.price, cid: raw.cid, img: raw.img });
    }
  }
  const __itemsIn = c.items.map((it) => Object.assign({}, __oldSnap.get(it.id) || {}, it));
  const items = await hydrateItems(env, __itemsIn);
  const ids = items.map((it) => it.id);
  return json({
    ok: true,
    source: 'space',
    code: code,
    boxId: boxId,
    name: String(box.name || '').trim() || '收藏夹',
    items: items,
    ids: ids,
    count: items.length,
    updated_at: (space && space.updated_at) || '',
    isOwner: isOwner,
  });
}

export async function onRequestPost(context) {
  /* v7.22（Q7 老板 2026-12-27 决定 A：旧收藏分享接口关掉）—— POST 一律 410 Gone。
     口径：
       · 不再接受匿名写入 `fav_shares`（旧快照入口无鉴权、无上限、无过期，可被脚本灌爆 D1 / S-02）；
       · 新分享已改走 `/api/fav/space/share`（fav_links + fav_spaces 实时内容），前端不再调用本 POST；
       · 路由保留（不删文件），老客户端/脚本拿到的是一句明确的「该功能已停用」而不是 404 白页。
       · GET 读旧码保留（历史链接仍然可读），见 onRequestGet。 */
  return json({ ok: false, msg: '该功能已停用' }, 410);
}

export async function onRequestGet(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  /* v7.12（B-12）：GET 也挂 IP 限流（POST 冻结前是 30/min，v7.22 起 POST 一律 410）。
     收藏码是 8 位 [A-Z0-9]（约 2.8 万亿组合），没有限流就能批量探测「哪些码存在」（按 404/200 区分）。
     120 次/分钟对正常访客绰绰有余（一页最多查一两个码）。 */
  if (!rateLimit(request, 'favshare-r', 120)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);
  await ensureFavSharesTable(env);

  const url = new URL(request.url);
  const code = String(url.searchParams.get('code') || '').trim().toUpperCase();
  if (!__isValidCode(code)) {
    return json({ ok: false, msg: '收藏码格式不正确' }, 400);
  }

  /* v7.1 第 1 步：新链接优先（实时内容）。命中即返回，不再往下走旧快照。 */
  const spaceShare = await __getSpaceShare(env, request, code);
  if (spaceShare) return spaceShare;

  /* v7.1 第 2 步：回落旧快照（老码继续能用），响应加 source:'legacy' */
  let row = null;
  try {
    row = await env.DB.prepare('SELECT code, ids, name, created_at, updated_at, expires_at FROM fav_shares WHERE code = ?')
      .bind(code).first();
  } catch (e) {
    /* 老表缺 name/updated_at 时退回最小列查询 */
    try { row = await env.DB.prepare('SELECT code, ids, created_at, expires_at FROM fav_shares WHERE code = ?').bind(code).first(); }
    catch (e2) { return json({ ok: false, msg: '查询失败，请重试' }, 500); }
  }
  if (!row) return json({ ok: false, msg: '收藏码不存在' }, 404);

  /* v7.1：**不再判过期**。原来这里 expires_at 已过 → DELETE 行 + 410，
     于是所有 30 天前发出去的收藏码集体失效且数据被抹掉，用户没有任何补救办法。
     现在过期只是元信息，照常返回内容（老链接永久有效）。已被删掉的旧码自然还是 404。 */

  let ids = [];
  try { ids = JSON.parse(row.ids); } catch (e) { ids = []; }
  const clean = __cleanIds(ids);
  return json({
    ok: true,
    source: 'legacy',
    isOwner: false,
    code: code,
    name: row.name || '',
    ids: clean,
    count: clean.length,
    updated_at: row.updated_at || row.created_at || '',
    expires_at: row.expires_at,
  });
}
