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
 *
 * v7.8 加第 ④ 件：**冷归档行的读侧还原**（`readSpaceDataRaw`）。
 *   归档标记：D1 `fav_spaces.data` = `{"_archived":1}`（15 字节，见 `_cleanup.js` 的 archiveColdSpaces）
 *   正文位置：R2 `fav-cold/<gid>.json`（<gid> = fav_spaces.id），内容是**明文 JSON**、与归档前 data 一致
 *   调用方：`init.js`（restore:true，取回并写回 D1 自愈）、`share.js`（restore:false，只读不写回）
 */

import { getCookie, bjNow as _bjNow } from '../../../_utils.js';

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
/** 北京时间 `YYYY-MM-DD HH:MM:SS`（D1 的 datetime('now') 是 UTC，全站展示口径统一按北京时间存字符串，
    避免"差 8 小时"的两套时间混着比）。
    v7.8：实现收敛到 `functions/_utils.js` 的 `bjNow()`（全站唯一），这里只留同名薄包装 —— 调用方
    （init.js / save.js / share.js）仍写 `bjNow(0)`，不用改签名；本文件不再手写 +8 小时偏移。 */
export function bjNow(offsetDays) {
  return _bjNow(offsetDays);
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
  /* v7.22（S-02）：每个空间能登记的分享链接条数上限 —— 与夹数量挂钩，见 linkCapFor() */
  linksMin: 50,
  linksPerBox: 3,
  linksSlack: 10,
};

/** 每个空间的 `fav_links` 条数上限 = max(50, 夹数×3 + 10)。
 *  为什么与夹数挂钩：一个夹最多一条分享链接，但允许用户删夹重建、留一点余量；
 *  不设上限的话 `save` 一次能带 100 个带 shareCode 的夹 → 匿名脚本可以拿它灌 `fav_links`（审计 S-02）。 */
export function linkCapFor(boxCount) {
  const n = Number(boxCount);
  const boxes = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return Math.max(LIMITS.linksMin, boxes * LIMITS.linksPerBox + LIMITS.linksSlack);
}

/* ── 全局总量护栏（v7.22 · S-01 · P0）────────────────────────────────────────
 * 背景：匿名 gid 只是 32 位 hex（**不签名**），任何人造一个 cookie 就能新建一行 fav_spaces，
 *   每行最大 480KB（LIMITS.bytes）→ 约 1040 行就能把 D1 免费档 500MB 打满（审计 S-01）。
 * 口径：
 *   · **只拦「新建行」，已有行的更新一律放行** —— 容量满了也不能让老用户存不下自己的收藏。
 *   · 总行数 ≥ 50,000 **或** data 总字节 ≥ 350MB（367,001,600 B，给 500MB 留 150MB 余量）→ 拒新建。
 *   · 两个阈值都可以用 env 覆盖（本地测试 / 将来调阈值不用改代码）。
 * 成本控制（省 D1 读额度，不是为了"帮攻击者"）：
 *   · `COUNT(*) + SUM(LENGTH(data))` 是**全表扫**，绝不能每个 save 都跑一遍（5 万行扫一次
 *     就吃掉日读额度的一成）→ 结果按 isolate 缓存 SPACE_BUDGET.cacheMs（60 秒），
 *     且每新建 SPACE_BUDGET.recheckEvery（25）行就强制重查一次（把最多能多建的行数钉死在 25 行内）。
 *   · 查询失败**按放行处理**：容量查询挂了不该让所有人存不了收藏（攻击者也没法让它挂）。
 *   ⚠ 缓存在 isolate 内在每次 save 前更新 → 多 isolate 并发时最多各自多建 25 行，量级可忽略。
 */
export const SPACE_BUDGET = {
  maxRows: 50000,                    /* 总行数硬上限 */
  maxBytes: 350 * 1024 * 1024,       /* data 总字节硬上限（367,001,600 B） */
  cacheMs: 60 * 1000,                /* 结果缓存时长 */
  recheckEvery: 25,                  /* 期间又新建了多少行就强制重查 */
};
let __spaceBudget = { at: 0, rows: 0, bytes: 0, created: 0 };

/** 新建 fav_spaces 行之前调用：超限则返回 `ok:false`（调用方拒写 507/429）。
 *  @returns {Promise<{ok:boolean, rows:number, bytes:number, maxRows:number, maxBytes:number}>} */
export async function checkNewSpaceBudget(env) {
  const maxRows = Number(env && env.FAV_SPACE_MAX_ROWS) || SPACE_BUDGET.maxRows;
  const maxBytes = Number(env && env.FAV_SPACE_MAX_BYTES) || SPACE_BUDGET.maxBytes;
  const now = Date.now();
  const fresh = __spaceBudget.at > 0 && (now - __spaceBudget.at) < SPACE_BUDGET.cacheMs;
  if (!fresh || __spaceBudget.created >= SPACE_BUDGET.recheckEvery) {
    try {
      const r = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS b FROM fav_spaces').first();
      __spaceBudget = { at: now, rows: Number(r && r.n) || 0, bytes: Number(r && r.b) || 0, created: 0 };
    } catch (e) {
      console.error('收藏空间容量检查失败（按放行处理）:', e && e.message);
      __spaceBudget = { at: now, rows: 0, bytes: 0, created: 0 };
      return { ok: true, rows: 0, bytes: 0, maxRows: maxRows, maxBytes: maxBytes };
    }
  }
  const rows = __spaceBudget.rows + __spaceBudget.created;
  const bytes = __spaceBudget.bytes;
  return { ok: (rows < maxRows) && (bytes < maxBytes), rows: rows, bytes: bytes, maxRows: maxRows, maxBytes: maxBytes };
}

/** 成功新建了一行 fav_spaces 之后调用（让缓存的余量记账跟着走）。 */
export function noteNewSpaceCreated() {
  __spaceBudget.created += 1;
}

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

/** 单条收藏快照清洗。id 不是正整数 → 返回 null（这条丢掉：没有 id 的资源点不开也用不了）。
 *
 * v7.6【收藏只存指针，不存资料】——这里**不再保存** title / price / cid / img，只留 `{ id, at, note }`（约 40 B/条约）。
 *   为什么：原来每条收藏都把整套商品资料复制一份（标题 + 价格 + 分类 + 最长 500 字的图片地址，
 *   ≈160~250 B/条），一个 300 条的满夹就是 50~70 KB，订阅还要把整个夹再复制一遍
 *   （审计《长期存储与冗余 v1》§1.2 的 B、C 两处增长点）。展示时按 id 去 products 现取即可
 *   （见本文件 hydrateItems 与 api/fav/share.js），用户看到的完全一样；商品被后台删了就显示"已下架"（与改动前一致）。
 *   旧数据（含 title/img 的完整快照）读时照旧认得：readSpaceData 原样返回，下一次 save 自动变成本形态,
 *   不做一次性批量迁移（无停机、无失败面）。 */
export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    id: id,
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

/* ── v7.6：展示时现取资料 ─────────────────────────────────────────────────────
   库里只存指针 `{id, at, note}`（见 cleanItem），要给人看的时候才按 id 去 products 补
   title / price / cid / img —— 这就是"去长期冗余"落地的那一步：资料只有一份（在 products 里），
   收藏里不再复制。只被 api/fav/share.js 的分享读取用到。 */
/* D1 单条 SQL 的绑定参数上限是 100 → 每批 90 个 id、留 10 个余量；空数组直接返回、一条查询都不发。
   查不到商品（被删 / 已下架）→ 回落条目自己带过的旧字段（老数据里可能还留着），再没有就空串 / 0。
   **不筛** is_online / is_hidden / deleted_at：这里只负责"补资料"，要不要显示【已下架】
   由前端按 DATA.products 判断（与改动前同口径）——筛掉反而会让前端连标题都拿不到、显示成空白。 */
const HYDRATE_BATCH = 90;

/**
 * 按 ids 批量补齐收藏条目要展示的字段。
 * @param {object} env Workers 环境（要 env.DB）
 * @param {Array} items 指针条目（也可带旧字段；带了就用作回落）
 * @returns {Promise<Array>} [{ id, title, price, cid, img, at, note }]（顺序与入参一一对应）
 */
export async function hydrateItems(env, items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return [];
  const map = new Map();
  try {
    const ids = [];
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const id = Number(list[i] && list[i].id);
      if (Number.isInteger(id) && id > 0 && !seen.has(id)) { seen.add(id); ids.push(id); }
    }
    for (let i = 0; i < ids.length; i += HYDRATE_BATCH) {
      const chunk = ids.slice(i, i + HYDRATE_BATCH);
      const ph = chunk.map(() => '?').join(',');
      try {
        const r = await env.DB.prepare('SELECT id, title, price, cid, img FROM products WHERE id IN (' + ph + ')')
          .bind(...chunk).all();
        for (const p of ((r && r.results) || [])) map.set(Number(p.id), p);
      } catch (e) {
        /* 单批失败只影响这一批：这批条目回落旧字段，整份分享照常返回（分享页不能因为"补资料"打不开） */
        console.error('v7.6 收藏资料批量补齐失败（本批回落旧字段）:', e && e.message);
      }
    }
  } catch (e) {
    console.error('v7.6 收藏资料批量补齐异常（全部回落旧字段）:', e && e.message);
  }
  return list.map((it) => {
    const id = Number(it && it.id) || 0;
    const p = map.get(id) || null;
    return {
      id: id,
      title: p ? String(p.title == null ? '' : p.title) : String((it && it.title) || ''),
      price: p ? (Number(p.price) || 0) : (Number(it && it.price) || 0),
      cid: p ? (Number(p.cid) || 0) : (Number(it && it.cid) || 0),
      img: p ? String(p.img == null ? '' : p.img) : String((it && it.img) || ''),
      at: Number(it && it.at) || 0,
      note: String((it && it.note) || ''),
    };
  });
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
  /* v7.6：订阅的 items 与收藏夹走同一个 cleanItems ⇒ 同样只存指针（{id,at,note}）。
     原来订阅会把对方整个夹的完整资料副本再存一份（审计 §1.2 的 C 处增长点），现在不再复制资料。 */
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

/** 只问「这一行在不在」—— 不取 data（单行最大 480KB，save 每次都要判存在性，别白读）。
 *  @returns {Promise<boolean>} 查询失败也返回 false（调用方会按新建行处理，最坏是多重查一次预算） */
export async function spaceExists(env, gid) {
  if (!gid) return false;
  try {
    const r = await env.DB.prepare('SELECT 1 AS x FROM fav_spaces WHERE id = ?').bind(gid).first();
    return !!(r && r.x);
  } catch (e) {
    return false;
  }
}

/* ── v7.8：冷归档（沉睡空间正文搬到 R2）的读侧还原 ─────────────────────────────
   归档形态（写入方：`functions/_cleanup.js` 的 `archiveColdSpaces`）：
     · D1 `fav_spaces.data` = 恰好 `{"_archived":1}` —— 15 字节的**标记**，正文没了
     · R2 对象 key = `fav-cold/<gid>.json`（<gid> 就是 fav_spaces.id，也是 cookie 里那个 32 位 hex）
     · R2 内容 = **明文 JSON 原文**（与归档前 data 逐字节一致，不是压缩字节流）
   读侧只要见到 `_archived` 就去 R2 取回；调用方不用知道这行的正文在哪。 */

/** 归档标记里的对象 key 前缀（与 _cleanup.js 的 ARCHIVE_PREFIX 同值，两边必须一致）。 */
export const ARCHIVE_KEY_PREFIX = 'fav-cold/';


/**
 * best-effort 删除某个空间在冷归档桶里的对象（`fav-cold/<gid>.json`）。
 * 用在哪：① 归档还原成功（正文已写回 D1，R2 那份是冗余）② fav_spaces 行被删（空空间回收）之后。
 * 失败只记日志：删不掉最坏是留一个孤儿对象（每日清理的 coldSweep 还会再扫）。
 * @returns {Promise<boolean>} 真的调了 delete 并成功 = true
 */
export async function deleteFavColdObject(env, id) {
  const gid = String(id || '');
  if (!gid) return false;
  const bucket = env && env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.delete !== 'function') return false;
  try {
    await bucket.delete(ARCHIVE_KEY_PREFIX + gid + '.json');
    return true;
  } catch (e) {
    console.error('收藏冷归档对象删除失败（忽略，每日清理还会再扫）:', e && e.message);
    return false;
  }
}

/**
 * 读一行 `fav_spaces` 的 data **原文**；若这行是归档标记（`{"_archived":1}`）→ 从 R2 取回正文。
 *
 * @param {object} env Workers 环境（要 env.DB；归档行还需要 env.IMAGE_BUCKET）
 * @param {object} row fav_spaces 的一行（至少要有 id / data）
 * @param {{restore?: boolean}} [opts] restore=true → 取回后**写回 D1**（自愈，下次不用再去 R2）
 *        · 主人 init 回来用 true（这行本来就该活着了）
 *        · 分享 GET 用 false（只读，别因为路人打开分享就改别人的行）
 * @returns {Promise<string|null>} data 原文；**归档行读不回来时返回 `null`**
 *   v7.22（S-07）：原来"读失败/没桶/内容不可用"一律返回 `'{}'` —— 调用方（init）会把它当成
 *   "服务端是空的"，而前端拿到 hasData=false + 本地非空时会 saveNow() 把 D1 那一行覆盖掉，
 *   归档里剩下的收藏就永久丢了（R2 里还在，但没人再引用它）。
 *   现在明确区分：**读不回来 = null（调用方报「请稍后重试」，绝不当成空）**。
 */
export async function readSpaceDataRaw(env, row, opts) {
  const raw = String((row && row.data) == null ? '' : row.data);
  let obj = null;
  try { obj = JSON.parse(raw || '{}'); } catch (e) { obj = null; }
  /* 不是归档行（含解析失败）→ 原文照旧交出去，交给下游 readSpaceData 兜底 */
  if (!obj || typeof obj !== 'object' || !obj._archived) return raw === '' ? '{}' : raw;

  const o = opts || {};
  const bucket = env && env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.get !== 'function') {
    console.error('收藏空间归档还原失败：没有 IMAGE_BUCKET 绑定', row && row.id);
    return null;
  }
  const key = (obj && obj.key) || (ARCHIVE_KEY_PREFIX + String((row && row.id) || '') + '.json');

  /* 取文本要兼容两种 get 返回：
       · 真实 R2 / KV：对象本身有 .text()
       · 本地桩 `dev/_local_backend/storage.mjs`：返回 { body: Blob, arrayBuffer() }，没有 .text()
     三态兜底，缺一个就会在某个环境下"读得到对象却读不出文字"。 */
  let text = '';
  try {
    const got = await bucket.get(key);
    if (got) {
      if (typeof got.text === 'function') text = await got.text();
      else if (got.body && typeof got.body.text === 'function') text = await got.body.text();
      else if (typeof got.arrayBuffer === 'function') text = new TextDecoder().decode(await got.arrayBuffer());
    }
  } catch (eG) {
    console.error('收藏空间归档读回失败（' + key + '）:', eG && eG.message);
    return null;
  }

  let usable = false;
  try {
    const p = JSON.parse(text || '');
    usable = !!p && typeof p === 'object' && !Array.isArray(p);
  } catch (eJ) { usable = false; }
  if (!usable) {
    console.error('收藏空间归档内容不可用（' + key + '）：空或不是 JSON 对象');
    return null;
  }

  if (o.restore) {
    /* 自愈：把正文写回 D1（下次直接读，不用再打 R2）。
       v7.22（S-06）：**条件更新** —— 只有这一行此刻仍写着归档标记才写回。
       否则（用户在归档后被 save 过、或另一次还原已经写回）就用 0 行命中跳过，
       绝不能拿 R2 里的旧内容盖掉用户刚保存的新内容。 */
    try {
      const u = await env.DB.prepare('UPDATE fav_spaces SET data = ? WHERE id = ? AND data = ?')
        .bind(text, row && row.id, raw).run();
      const changed = Number((u && u.meta && u.meta.changes) || 0);
      if (changed > 0) {
        /* 写回成功 → R2 那份是冗余，best-effort 删掉（S-07：还原后不再留孤儿对象） */
        await deleteFavColdObject(env, row && row.id);
      } else {
        console.error('收藏空间归档还原未命中（这行已被并发更新，保留 D1 现状）:', key);
      }
    } catch (eU) {
      console.error('收藏空间归档还原写回失败（' + key + '）:', eU && eU.message);
    }
  }
  return text;
}
