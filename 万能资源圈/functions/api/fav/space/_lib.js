/**
 * 收藏空间 / 收藏链接 —— 共用工具（v7.1 收藏订阅一体化）
 *
 * 只被 `functions/api/fav/space/*.js` 与 `functions/api/fav/share.js` 引用；
 * 文件名以 `_` 开头 → Pages Functions 不会把它当路由（同 functions/_utils.js 的约定）。
 *
 * 这里收口三件「抄第二份就一定走散」的事：
 *   ① 两张表的建表语句（fav_spaces / fav_links，懒建 + 幂等）
 *   ② 匿名身份 cookie（名、格式、下发头）—— 读写只有这一处
 *   ③ data JSON 的清洗口径与上限 —— save 用它拦脏数据，GET 分享用它洗下游数据
 */

import { getCookie } from '../../../_utils.js';

/* ── 匿名身份 ─────────────────────────────────────────────────────────────── */
export const GID_COOKIE = 'wnzyq_gid';
/* 32 位小写十六进制（16 字节随机）。只认这个形状，别的值一律当"没有 cookie"——
   否则 cookie 里塞个 ' OR 1=1 之类的脏串会被拿去查库/建行。 */
const GID_RE = /^[0-9a-f]{32}$/;
const GID_MAX_AGE = 63072000; /* 2 年 */

/** 读 cookie 里的匿名 id；格式不对 / 没有 → 返回空串（调用方据此决定新建）。 */
export function readGid(request) {
  let v = '';
  try { v = String(getCookie(request, GID_COOKIE) || '').trim().toLowerCase(); } catch (e) { v = ''; }
  return GID_RE.test(v) ? v : '';
}

/** 生成一个新的匿名 id（16 字节 → 32 位小写 hex）。 */
export function newSpaceId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Set-Cookie 值。HttpOnly 防脚本读（XSS 偷身份），SameSite=Lax 防跨站带出去，Secure 只走 HTTPS。 */
export function gidCookieHeader(id) {
  return GID_COOKIE + '=' + String(id || '') + '; Path=/; Max-Age=' + GID_MAX_AGE
    + '; HttpOnly; Secure; SameSite=Lax';
}

/* ── 时间 ─────────────────────────────────────────────────────────────────── */
/** 北京时间 `YYYY-MM-DD HH:MM:SS`（同 fav/share.js 的 __bjNow 口径；D1 的 datetime('now') 是 UTC，
    全站展示口径统一按北京时间存字符串，避免"差 8 小时"的两套时间混着比）。 */
export function bjNow(offsetDays) {
  const ms = Date.now() + 8 * 3600 * 1000 + (Number(offsetDays) || 0) * 86400 * 1000;
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/* ── 码格式 ───────────────────────────────────────────────────────────────── */
/* 收藏链接码：6~12 位大写字母数字。新生成的一律 8 位（genResourceCode 口径），
   6 位是为了兼容 v740 发出去的历史码。 */
export const RE_CODE = /^[A-Z0-9]{6,12}$/;

/* ── 上限（契约 §2）────────────────────────────────────────────────────────── */
export const LIMITS = {
  boxes: 100,          /* 收藏夹最多 100 个 */
  itemsPerBox: 300,    /* 单个夹（含订阅快照）最多 300 条 */
  subs: 100,           /* 订阅最多 100 个 */
  bytes: 480 * 1024,   /* 整包序列化后 UTF-8 字节上限 */
  boxId: 40,           /* 夹 id 字符串长度上限 */
  boxName: 24,
  title: 120,
  note: 40,
  img: 500,            /* 图片地址：与后台各处 input maxlength=500 同口径 */
};

/* ── 建表 ─────────────────────────────────────────────────────────────────── */
let __spaceTablesReady = false;

/** 懒建 fav_spaces / fav_links（幂等）。失败不抛——调用方照常走，由后面真正的查询报错兜底。 */
export async function ensureFavSpaceTables(env) {
  if (__spaceTablesReady) return;
  try {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS fav_spaces (
         id           TEXT PRIMARY KEY,
         data         TEXT NOT NULL DEFAULT '{}',
         created_at   TEXT NOT NULL,
         updated_at   TEXT NOT NULL,
         last_seen_at TEXT NOT NULL
       )`
    ).run();
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS fav_links (
         code           TEXT PRIMARY KEY,
         space_id       TEXT NOT NULL,
         box_id         TEXT NOT NULL,
         created_at     TEXT NOT NULL,
         updated_at     TEXT NOT NULL,
         last_access_at TEXT NOT NULL DEFAULT ''
       )`
    ).run();
    __spaceTablesReady = true;
  } catch (e) {
    console.error('fav_spaces/fav_links 建表失败:', e && e.message);
  }
}

/* ── data 清洗 ─────────────────────────────────────────────────────────────── */

function str(v, max) {
  return String(v == null ? '' : v).replace(/[\r\n\t]/g, ' ').trim().slice(0, max);
}
function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** 单条收藏快照清洗。id 不是正整数 → 返回 null（这条丢掉：没有 id 的资源点不开也用不了）。 */
export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    id: id,
    title: str(raw.title, LIMITS.title),
    price: num(raw.price),
    cid: num(raw.cid),
    img: str(raw.img, LIMITS.img),
    at: num(raw.at),
    note: str(raw.note, LIMITS.note),
  };
}

/**
 * 清洗一个 items 数组：逐条清洗 + 按 id 去重（保留先出现的）。
 * @returns {{items: Array, over: boolean}} over=true 表示清洗后条数超过上限（调用方要 400）
 */
export function cleanItems(arr) {
  if (!Array.isArray(arr)) return { items: [], over: false };
  const seen = new Set();
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const it = cleanItem(arr[i]);
    if (!it) continue;
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
    if (out.length > LIMITS.itemsPerBox) return { items: out, over: true };
  }
  return { items: out, over: false };
}

/** 分享码字段清洗：格式不对一律置空（不是报错——脏码不能拿去发链接，但整份收藏不该因此存不下）。 */
function cleanShareCode(v) {
  const s = String(v == null ? '' : v).trim().toUpperCase();
  return RE_CODE.test(s) ? s : '';
}

function cleanBox(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = str(raw.id, LIMITS.boxId);
  if (!id) return null; /* 没有 id 的夹无法被分享链接定位，直接丢 */
  const c = cleanItems(raw.items);
  return {
    box: {
      id: id,
      name: str(raw.name, LIMITS.boxName) || '收藏夹',
      sort: Math.trunc(num(raw.sort)),
      shareCode: cleanShareCode(raw.shareCode),
      locked: !!raw.locked,
      items: c.items,
    },
    over: c.over,
  };
}

function cleanSub(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const code = cleanShareCode(raw.code);
  /* 订阅的 code 是它唯一的钥匙：置空后这条订阅永远打不开，留着只会变成订阅列表里一个点不动的死条。
     所以这里比契约更严一点——不合法的 code 直接把整条丢弃（不是置空保留）。
     注：正常流程里 code 都是本服务发出去的，只有手改 localStorage 才会撞上这条。 */
  if (!code) return null;
  const c = cleanItems(raw.items);
  return {
    sub: {
      code: code,
      name: str(raw.name, LIMITS.boxName) || '收藏夹',
      lastSync: num(raw.lastSync),
      hasNew: !!raw.hasNew,
      items: c.items,
    },
    over: c.over,
  };
}

/**
 * 整包清洗（供 save 校验）。**不要整包信任请求体**：前端传什么都会原样进库，
 * 脏字段会让别人打开的分享页渲染出奇怪的东西。
 *
 * @param {*} raw 请求体里的 data
 * @returns {{ok: boolean, data?: {boxes: Array, subs: Array}, msg?: string}}
 */
export function cleanSpaceData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, msg: '收藏内容格式不正确' };
  }
  const boxesIn = Array.isArray(raw.boxes) ? raw.boxes : [];
  const subsIn = Array.isArray(raw.subs) ? raw.subs : [];

  const boxes = [];
  const seenBox = new Set();
  for (let i = 0; i < boxesIn.length; i++) {
    const r = cleanBox(boxesIn[i]);
    if (!r) continue;
    if (r.over) return { ok: false, msg: '收藏内容超出上限' };
    if (seenBox.has(r.box.id)) continue; /* 同 id 只留第一条：重复 id 会让分享链接指到不确定的那一份 */
    seenBox.add(r.box.id);
    boxes.push(r.box);
    if (boxes.length > LIMITS.boxes) return { ok: false, msg: '收藏内容超出上限' };
  }

  const subs = [];
  const seenSub = new Set();
  for (let i = 0; i < subsIn.length; i++) {
    const r = cleanSub(subsIn[i]);
    if (!r) continue;
    if (r.over) return { ok: false, msg: '收藏内容超出上限' };
    if (seenSub.has(r.sub.code)) continue;
    seenSub.add(r.sub.code);
    subs.push(r.sub);
    if (subs.length > LIMITS.subs) return { ok: false, msg: '收藏内容超出上限' };
  }

  const data = { boxes, subs };
  /* 字节上限：按 UTF-8 实际字节算（中文 3 字节），不是按字符数——按字符算会放过 3 倍的体积。 */
  let bytes = 0;
  try { bytes = new TextEncoder().encode(JSON.stringify(data)).length; }
  catch (e) { bytes = 0; }
  if (bytes > LIMITS.bytes) return { ok: false, msg: '收藏内容超出上限' };

  return { ok: true, data };
}

/**
 * 读形态归一（供 init / 分享读取用，**不做上限校验**）。
 * 与 cleanSpaceData 的区别：这里宁可把库里的数据原样交出，也不能因为一条历史脏数据
 * 把整份收藏判成"超限"而让用户看不到自己的收藏。
 */
export function readSpaceData(raw) {
  let obj = null;
  try { obj = JSON.parse(String(raw == null || raw === '' ? '{}' : raw)); } catch (e) { obj = null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) obj = {};
  return {
    boxes: Array.isArray(obj.boxes) ? obj.boxes.filter((b) => b && typeof b === 'object') : [],
    subs: Array.isArray(obj.subs) ? obj.subs.filter((s) => s && typeof s === 'object') : [],
  };
}

/** 该匿名身份是否已建过空间行（没有行 = 身份失效 → 调用方按 NO_SPACE 让前端重新 init）。 */
export async function getSpace(env, gid) {
  if (!gid) return null;
  try {
    return await env.DB.prepare('SELECT id, data, created_at, updated_at, last_seen_at FROM fav_spaces WHERE id = ?')
      .bind(gid).first();
  } catch (e) {
    return null;
  }
}
