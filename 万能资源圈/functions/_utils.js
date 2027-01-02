/**
 * 共享工具函数（被各个 API 引用）
 */

/* ══════════════════════════════════════════════════════════════════════════════
   全站唯一「保留期」常量（v7.7 · 老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）
   ══════════════════════════════════════════════════════════════════════════════
   60 天这一个数，管的是这些事（**改保留期只改这一行**，不许再到接口里写 60 / '-60 days' 字面量）：
     · `_cleanup.js` 的 SIMPLE_TABLES：stats / sessions / login_attempts / code_issues /
       audit_log / admin_logins / web_vitals / client_errors / external_goods 滚动清理；
     · `_cleanup.js` 的 purgeExpiredRecycle：回收站软删满 60 天彻底清（资源/分类/子账号/软删公告）；
     · 资源码的「60 天可兑换窗口」（`unlock.js` 验码、`_utils.js` 的 issueCodeForVariant）；
     · `admin/stats.js` 的浏览记录 60 天窗口、`shop/hot.js` 的热度统计保留期断言。

   **为什么放在 _utils.js（而不是 _cleanup.js）**：`_cleanup.js` 要用 `_utils.js` 的
   `deleteBucketImages()`，若常量放 `_cleanup.js` 就会两边互相 import（循环依赖）。
   现在 `_cleanup.js` 从本文件 import 并原样 `export { RETENTION_DAYS }`（旧导出名保留）。
*/
export const RETENTION_DAYS = 60;

// 返回 JSON 响应（自动带 CORS 头）
export function json(data, status = 200, extraHeaders, request) {
  /* v336 条17：新增 request 透传——未来跨域部署时 CORS 凭据头能真正写进响应（当前全同源不受影响） */
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff', /* v346 条88：接口响应统一补防嗅探头（此前只有页面/静态有） */
      ...(request ? corsHeaders(request) : corsHeaders()),
      ...(extraHeaders || {}),
    },
  });
}

// 解析请求 Cookie 中的指定字段（R30：登录令牌迁移到 HttpOnly Cookie）
export function getCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const kv = part.trim().split('=');
    if (kv[0] === name) return decodeURIComponent(kv.slice(1).join('=') || '');
  }
  return '';
}

// CORS 头：只放行同源（站点页面与 API 部署在同一个 Cloudflare Pages 域名下，全是同源请求）。
// 修复：原先无条件返回 Access-Control-Allow-Origin: * —— 任何第三方网页都能在用户浏览器里
// 读取本站接口返回的数据。现在仅当请求方 Origin 与站点自身同源（或本地调试 localhost）时才回显。
export function corsHeaders(request) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
  let origin = '';
  let selfOrigin = '';
  try {
    if (request) {
      origin = (request.headers && request.headers.get('Origin')) || '';
      selfOrigin = new URL(request.url).origin;
    }
  } catch (e) { /* 解析失败按无 Origin 处理 */ }
  if (origin && (origin === selfOrigin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true'; // v305：允许浏览器携带 Cookie，确保会话链路不断
    headers['Vary'] = 'Origin';
  }
  return headers;
}

// OPTIONS 预检请求处理
export function handleOptions(request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

// 读取请求 JSON 体（失败返回空对象）
export async function readJSON(request) {
  try {
    return await request.json();
  } catch (e) {
    return {};
  }
}

// SHA-256 哈希（用于密码存储，不存明文）
export async function hashPassword(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 带盐哈希：SHA-256(salt + password)（旧格式，仅用于兼容验证，不再用于新写入）
export async function hashPasswordWithSalt(password, salt) {
  return hashPassword(salt + password);
}

// ===== PBKDF2 多轮哈希（R29/优化项2：防拖库后显卡暴力破解） =====
// 旧格式单轮 SHA-256 一次运算即得哈希，数据库被拖走后可用 GPU 每秒试数十亿次；
// PBKDF2 故意重复运算 60000 轮，单次验证约 10ms，暴力试密码速度被拖慢数万倍。
// 实测本地单核 60000 迭代 ≈10ms，登录属低频操作，代价可接受。
export const PBKDF2_ITERATIONS = 60000;

// PBKDF2-SHA256(password, salt, iterations) → 256bit hex
export async function pbkdf2Hash(password, salt, iterations) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iterations },
    key, 256
  );
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 生成新格式哈希。存储格式：pbkdf2$<iterations>$<salt_hex>$<hash_hex>（参数自包含，便于将来调迭代数）
export async function hashPasswordNew(password) {
  const salt = randomSalt();
  const hash = await pbkdf2Hash(password, salt, PBKDF2_ITERATIONS);
  return { salt, hash: 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + salt + '$' + hash };
}

// 统一密码验证（兼容新旧格式）：row = { password_hash, salt }
// 返回 { ok, needUpgrade }：needUpgrade=true 表示命中旧格式且密码正确，调用方应顺手升级重哈希
export async function verifyPassword(password, row) {
  /* #116 复检修正：子账号表 admin_users 的列名是 pwd_hash（admins 表是 password_hash）——
     此前子账号登录/改密时 stored 恒为空串，验证必然失败（多账号登录全挂的 P0）。两列名兼容。 */
  const stored = String(row.password_hash || row.pwd_hash || '');
  if (stored.startsWith('pbkdf2$')) {
    const parts = stored.split('$');
    const iter = parseInt(parts[1], 10) || PBKDF2_ITERATIONS;
    const salt = parts[2] || '';
    const expect = parts[3] || '';
    const hash = await pbkdf2Hash(password, salt, iter);
    return { ok: hash === expect, needUpgrade: false };
  }
  // 旧格式：SHA-256(salt + password)
  const old = await hashPasswordWithSalt(password, String(row.salt || ''));
  const ok = old === stored;
  return { ok, needUpgrade: ok };
}

// 旧格式密码验证通过后升级为 PBKDF2（用户无感知，老密码照用）
export async function upgradePasswordHash(env, adminId, password) {
  const { salt, hash } = await hashPasswordNew(password);
  await env.DB.prepare('UPDATE admins SET password_hash = ?, salt = ? WHERE id = ?')
    .bind(hash, salt, adminId).run();
}

// 生成随机盐（32 字节 hex）
export function randomSalt() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 生成随机登录 token（32 字节 hex）
export function randomToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 解析请求里的 Bearer token 并返回管理员信息；未登录或已过期返回 null
export async function getAuthAdmin(env, request) {
  // R30：令牌优先从 HttpOnly Cookie 读取（JS 脚本不可见，防窃取）；
  // 同时兼容旧版 Authorization 头（老会话 24 小时内自然过期后统一走 Cookie）
  let auth = getCookie(request, 'wnzyq_token');
  if (!auth) auth = (request.headers.get('Authorization') || '').replace('Bearer ', '').trim();
  if (!auth) return null;
  const row = await env.DB.prepare(
    'SELECT s.admin_id AS id, s.utype, a.username, s.expires_at FROM sessions s LEFT JOIN admins a ON a.id = s.admin_id WHERE s.token = ?'
  )
    .bind(auth)
    .first();
  if (!row) return null;
  // 检查会话是否过期（expires_at 为 UTC 时间字符串）
  if (row.expires_at) {
    const now = new Date();
    const exp = new Date(row.expires_at.replace(' ', 'T') + 'Z');
    if (now >= exp) {
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(auth).run();
      return null;
    }
    /* v348 条28：会话自动续期——只要还在用就不踢下线。
       原先固定 +24h 到期即失效，后台开着放着到点就被强制登出；
       现在剩余不足一半（12 小时）时自动再续 24 小时，长时间不用才要求重新登录。 */
    const halfMs = 12 * 60 * 60 * 1000;
    if (exp.getTime() - now.getTime() < halfMs) {
      try {
        await env.DB.prepare("UPDATE sessions SET expires_at = datetime('now', '+24 hours') WHERE token = ?").bind(auth).run();
      } catch (e) { /* 续期失败不影响本次请求 */ }
    }
  }
  /* v439 #116：多账号——utype='u' 会话对应 admin_users 子账号；旧会话（utype 空）= admins 超级管理员 */
  if (row.utype === 'u') {
    const u = await env.DB.prepare("SELECT id, username, role, perms, status, note FROM admin_users WHERE id = ? AND deleted_at IS NULL").bind(row.id).first();
    if (!u || !u.status) { /* 停用/删除的子账号会话立即失效 */
      try { await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(auth).run(); } catch (e) {}
      return null;
    }
    /* v7xx（权限审计 H4：应急冻结有 12 个旁路）——冻结判定必须在**会话层**做，一处覆盖全部旁路。
       原来 `sub_freeze` 只写在 requirePerm 内部 + login.js（拦新登录）⇒ 所有
       「requireAuth + 自己手写 can()」的端点（users.js 4 个方法 / batch.js / recycle.js POST /
       bindings/[id].js DELETE / upload-image|video|file / settings GET …）对**已存在的 token 完全不设防**：
       子账号被盗 → 超管点【应急冻结】→ 旧 token 继续批量删资源、建新号、彻底删除（purge 不可逆）。
       现在在这里统一判一次，冻结则标记 frozen=true，由 requireAuth 直接回 403。
       ⚠ 为什么这里不删会话：冻结是**可逆**的止血开关，删会话会让解冻后所有人都得重新登录、
         连"我只是想暂停一下"也会造成一次全员掉线。要收回被盗凭据的正确动作是
         users.js 的 resetpwd（会清会话）+ 解冻前确认。
       ⚠ 只对子账号查（超管永远不受 sub_freeze 影响）；查询失败一律按【未冻结】处理，
         绝不因为一次 D1 抖动把全部子账号锁死。 */
    let frozen = false;
    if ((u.role || 'sub') !== 'super') {
      try {
        const fr = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sub_freeze'").first();
        frozen = !!(fr && fr.value === '1');
      } catch (e) { frozen = false; }
    }
    try { await env.DB.prepare("UPDATE admin_users SET last_seen = datetime('now') WHERE id = ?").bind(u.id).run(); } catch (e) {}
    return { id: row.id, utype: 'u', username: u.username, role: u.role || 'sub', perms: u.perms || '{}', note: u.note || '', frozen };
  }
  try { await env.DB.prepare("UPDATE admins SET last_login = datetime('now') WHERE id = ?").bind(row.id).run(); } catch (e) {}
  return { id: row.id, utype: 'a', username: row.username, role: 'super', perms: '{}', note: '', frozen: false };
}

// 管理接口鉴权：返回管理员对象；未登录返回 401 Response（调用方需判断 instanceof Response）
export async function requireAuth(env, request) {
  // CSRF 防护：检查 Origin/Referer 是否同源（有则必须同源，无则放行）
  const url = new URL(request.url);
  const origin = request.headers.get('Origin') || '';
  const referer = request.headers.get('Referer') || '';
  if (origin && !origin.startsWith(url.origin)) {
    return json({ ok: false, msg: '操作受限' }, 403);
  }
  if (!origin && referer && !referer.startsWith(url.origin)) {
    return json({ ok: false, msg: '操作受限' }, 403);
  }

  const admin = await getAuthAdmin(env, request);
  if (!admin) return json({ ok: false, msg: '请先登录' }, 401);
  /* v7xx（权限审计 H4）：应急冻结期间，子账号的**任何**请求（含冻结前签发的旧 token）一律拒绝。
     放在这里而不是各端点里，是因为全部 12 条旁路都先过 requireAuth——一处收口，不会再漏。
     文案与「没有该权限」保持一致，不额外告诉对方"你被冻结了"（少给一点侦察信息）。 */
  if (admin.frozen === true) return json({ ok: false, msg: '该功能未开放' }, 403);
  return admin;
}

/* ===== v439 #116 多账号：账号表迁移 + 权限门卫 ===== */

/* admin_users 表 + products.created_by + sessions.utype 迁移（幂等，每实例一次） */
var __auDone = false;
export async function ensureAdminUsers(env) {
  if (__auDone) return;
  __auDone = true;
  try { await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, pwd_hash TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'sub', parent_id INTEGER NOT NULL DEFAULT 0, perms TEXT NOT NULL DEFAULT '{}', status INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), last_seen TEXT)").run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE sessions ADD COLUMN utype TEXT NOT NULL DEFAULT 'a'").run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE products ADD COLUMN created_by TEXT NOT NULL DEFAULT \'\'').run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE categories ADD COLUMN created_by TEXT NOT NULL DEFAULT \'\'').run(); } catch (e) {} /* #116：分类创建者（只能改自己名下的分类） */
  /* v684（复查阻断 #1）：账号软删列必须在这里迁移。
     原来只有 recycle.js 的 GET 里补这一列 —— 结果是【新库 / 新 isolate 还没人打开过回收站】时，
     users.js 的列表、login.js 的子账号登录、_utils.getAuthAdmin 的每条请求都会因 no such column: deleted_at 抛异常，
     子账号整个后台 500，且报错完全指不到真因。放这里＝每 isolate 一次、幂等、覆盖全部入口。 */
  try { await env.DB.prepare('ALTER TABLE admin_users ADD COLUMN deleted_at TEXT').run(); } catch (e) {}
  /* v687（修【恢复会把冻结变回启用】）：软删时把**删除前**的 status 存下来，恢复时还原。
     原来 recycle.js 的 restore 一律写 `status = 1` —— 先冻结、再删除的账号，恢复后变成可用，
     把【冻结】这个安全动作悄悄抹掉了。列可空：老数据（本列上线前就被删的账号）没有值，
     恢复时用 `COALESCE(status_before, 1)` 兜底（见 recycle.js 那段注释）。
     跟上面 deleted_at 那条挨着、同样 try/catch 幂等：每 isolate 一次，覆盖 users.js / login.js / getAuthAdmin 全入口。 */
  try { await env.DB.prepare('ALTER TABLE admin_users ADD COLUMN status_before INTEGER').run(); } catch (e) {}
}

/* 权限门卫：requireAuth 之后调用。无权（含冻结中的子账号）→ 统一【该功能未开放】 */
export async function requirePerm(env, request, action) {
  const me = await requireAuth(env, request);
  if (me instanceof Response) return me;
  const { can, DENY_MSG, parsePerms } = await import('./_perms.js');
  const perms = typeof me.perms === 'string' ? parsePerms(me.perms) : (me.perms || null);
  /* v7xx（权限审计 H4）：冻结判定已上移到 getAuthAdmin → requireAuth（一处覆盖全部旁路），
     这里不再重复读一次 settings —— 顺手省掉每个子账号请求一次 D1 往返（冻结中的请求根本到不了这里）。 */
  if (!can(action, me.role, perms)) {
    return json({ ok: false, msg: DENY_MSG }, 403);
  }
  return me;
}

/* #116 范围锁 helper：校验某资源是否在当前身份授权分类内，返回 { ok, cid, createdBy, product } */
export async function productScopeOk(env, auth, productId) {
  const row = await env.DB.prepare('SELECT id, cid, created_by, title FROM products WHERE id = ? AND deleted_at IS NULL').bind(Number(productId) || 0).first();
  if (!row) return { ok: false, missing: true };
  if (auth.role === 'super') return { ok: true, cid: row.cid, createdBy: row.created_by, product: row };
  const { parsePerms, catAllowed } = await import('./_perms.js');
  const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  return { ok: catAllowed(Number(row.cid) || 0, auth.role, perms), cid: row.cid, createdBy: row.created_by, product: row };
}

/* ===== v692：封面小图（_t.webp）可服务性判据 =====
   背景（2026-11-19 首屏 43 请求 / 上限 39 的根因）：
     R304 P18 定的策略是【列表卡片读小图、小图缺失回退原图】。但读侧是**先请小图**，
     小图不存在时才在 onerror 里换原图 —— 一张封面因此要发两个请求（404 的 _t.webp + 200 的原图）。
     线上有 12 张 2026/11 上传的封面，小图在【清理无用文件】里被当孤儿删了（v688 已修台账，
     但删掉的不会自己回来），于是每次进资源页都白跑 12 个 404。
   改法：把【这张封面到底有没有小图】变成**数据**，读侧只信数据，不再靠 onerror 试错。
     thumb_ok = NULL → 未探测（本函数会探一次并落库）
     thumb_ok = 0    → 确定没有小图 → 读侧直接取原图（零 404）
     thumb_ok = 1    → 确定有小图   → 读侧走小图优先 + 原图回退
   为什么用 NULL 而不是 DEFAULT 0：
     默认 0 会让【新上传且成功生成小图】的资源也一直被判成 0（上传接口拿不到 product id），
     列表就永远只能看 600px 原图；NULL 让读侧探测一次即可自愈，老数据探测结果也天然是 0，行为一致。
   ⚠ 派生规则与 assets/ui-common.js 的 `__thumbOf`（浏览器侧唯一真源）保持同款正则，
     改一处必须同步另一处（服务端要跑在同一套 /img/images/YYYY/MM/uuid.ext 命名上）。 */
const THUMB_SRC_RE = /^\/img\/(images\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpe?g|webp|gif))$/i;

/* 封面原图 URL → 小图 URL；非图仓图片（外链/空/其它目录）一律返回 ''（= 没小图） */
export function thumbUrlOf(img) {
  const m = String(img || '').match(THUMB_SRC_RE);
  if (!m) return '';
  return '/img/' + m[1].replace(/\.(png|jpe?g|webp|gif)$/i, '_t.webp');
}

/* 封面原图 URL → 小图在图仓里的 key（images/…uuid_t.webp）；没有则 '' */
export function thumbKeyOf(img) {
  const t = thumbUrlOf(img);
  return t ? t.slice(5) /* 去掉前导 '/img/' */ : '';
}

/* 小图文件是否存在：true=有 / false=没有 / undefined=不知道（图仓没接、读失败）
   —— 只有明确 false 才落库 0，避免一次抖动把【有小图】永久记成【没有】。 */
export async function thumbExistsInBucket(env, img) {
  const key = thumbKeyOf(img);
  if (!key) return false;                 /* 非图仓图片，结构上就不可能有小图 */
  const bucket = env && env.IMAGE_BUCKET;
  if (!bucket) return undefined;          /* 图仓没绑 → 不知道，下次再说 */
  try {
    if (typeof bucket.head === 'function') return !!(await bucket.head(key));            /* R2 */
    if (typeof bucket.getWithMetadata === 'function') {                                   /* KV（无 head） */
      const r = await bucket.getWithMetadata(key, 'stream');
      const v = r ? r.value : null;
      if (v && typeof v.cancel === 'function') { try { v.cancel(); } catch (e) {} }        /* 立刻断开，不下载图片字节 */
      return !!(v !== null && v !== undefined);
    }
    const obj = await bucket.get(key);
    if (obj && obj.body && typeof obj.body.cancel === 'function') { try { obj.body.cancel(); } catch (e) {} }
    return !!obj;
  } catch (e) { return undefined; }
}

/* 列迁移（幂等，每实例一次）。用 PRAGMA 判断是否真的加上了——加不上就整条链路降级为【一律取原图】，
   绝不会因为迁移失败而每次请求都白探 20 次。 */
let __thumbColOk = null; /* null=未检查 / true=有列 / false=加不上 */
async function ensureThumbOkColumn(env) {
  if (__thumbColOk !== null) return __thumbColOk;
  try {
    const cols = await env.DB.prepare('PRAGMA table_info(products)').all();
    const names = (cols.results || []).map((c) => c.name);
    if (!names.includes('thumb_ok')) {
      await env.DB.prepare('ALTER TABLE products ADD COLUMN thumb_ok INTEGER').run();
    }
    __thumbColOk = true;
  } catch (e) { __thumbColOk = false; }
  return __thumbColOk;
}

/* 就地补探测：把 rows 里 thumb_ok 还是 NULL 的行探一次并落库（<调用方给的 rows 会被直接改写>）。
   稳态成本：一次 .filter 遍历，零 I/O —— 全部行都有值后本函数立即返回。 */
export async function ensureThumbOk(env, rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return list;
  let todo = [];
  for (const r of list) {
    if (r && r.img && (r.thumb_ok === null || r.thumb_ok === undefined)) todo.push(r);
  }
  if (!todo.length) return list;
  if (!(await ensureThumbOkColumn(env))) {
    /* 列加不上：不探测（否则每条请求都白探），读侧 thumb 恒为 '' → 取原图，行为安全 */
    for (const r of todo) r.thumb_ok = 0;
    return list;
  }
  todo = todo.slice(0, 20); /* 一页最多 20 条，别让异常数据放大探测次数 */
  const probed = await Promise.all(todo.map(async (r) => ({ r, v: await thumbExistsInBucket(env, r.img) })));

  const stmts = [];
  for (const { r, v } of probed) {
    if (v === true) { r.thumb_ok = 1; stmts.push(env.DB.prepare('UPDATE products SET thumb_ok = 1 WHERE id = ?').bind(r.id)); }
    else if (v === false) { r.thumb_ok = 0; stmts.push(env.DB.prepare('UPDATE products SET thumb_ok = 0 WHERE id = ?').bind(r.id)); }
    /* v === undefined（不知道）：保持 NULL，下次再探；本次读侧按【没小图】处理（取原图，绝不发 404） */
  }
  if (stmts.length) {
    try {
      if (typeof env.DB.batch === 'function') await env.DB.batch(stmts);
      else for (const s of stmts) await s.run();
    } catch (e) { /* 落库失败不影响本次返回：值已经在内存行上，下次再探 */ }
  }
  return list;
}

// 把数据库行转成前台友好字段（snake_case → camelCase）
export function cleanProduct(p) {
  let coverImages = [];
  let detailImages = [];
  let detailVideos = [];
  try { coverImages = JSON.parse(p.cover_images || '[]'); } catch (e) { coverImages = []; }
  try { detailImages = JSON.parse(p.detail_images || '[]'); } catch (e) { detailImages = []; }
  try { detailVideos = JSON.parse(p.detail_videos || '[]'); } catch (e) { detailVideos = []; }
  return {
    id: p.id,
    cid: p.cid,
    title: p.title,
    desc: p.desc,
    detail: p.detail,
    img: p.img,
    /* v692：列表小图地址（''= 没有小图，读侧直接取原图）。判据来自 products.thumb_ok，
       由 ensureThumbOk() 探测落库、由 upload-image 生成小图成功时置 1。 */
    thumb: Number(p.thumb_ok) === 1 ? thumbUrlOf(p.img) : '',
    coverImages: coverImages,     // 封面轮播图（网络 URL 数组）
    detailImages: detailImages,   // 详情多图（网络 URL 数组）
    detailVideos: detailVideos,   // 详情多视频（网络 URL 数组）
    contactUrl: p.contact_url,    // 咨询客服链接
    contactQr: p.contact_qr || '', // v385 条11：专属客服二维码（空=前台回退平台设置）
    /* ===== v8xx（老板：编辑资源里的专属客服也能自定义，带总开关）=====
       cleanProduct 是白名单：不加下面这 4 行，接口永远不返回这 4 个值 ——
       后台打开编辑窗看不到已存的自定义（每次都是空的），前台也拿不到开关，等于功能没做。
       contactCustom 归一成 0/1：老库刚补列时可能是 NULL（ALTER 给了 DEFAULT 0，理论上不会，
       但 COALESCE 口径与迁移里那条 UPDATE 保持一致，不赌）。 */
    contactCustom: Number(p.contact_custom) === 1 ? 1 : 0, // 0=完全用系统客服 / 1=用本资源这四项
    contactTitle: p.contact_title || '',  // 弹窗标题（空=回退【咨询客服】）
    contactSub: p.contact_sub || '',      // 弹窗副标题（空=整行收掉，与设置信息同口径）
    contactBtn: p.contact_btn || '',      // 跳转键文字（空=回退【咨询客服】）
    updatedBy: p.updated_by || '', // v545：最后修改人（cleanProduct 是白名单，不加这一行接口永远不返回）
    price: p.price || 0,           // 价格（0=免费不显示）
    is_online: p.is_online,
    is_hidden: p.is_hidden || 0,   // 1=隐藏（前台不显示）
    schedule_on: p.schedule_on || '',    // 定时显示时间（空=不定时）
    schedule_off: p.schedule_off || '',  // 定时隐藏时间（空=不定时）
    sort: p.sort,
    created_by: p.created_by || '',        /* v439 #116：创建者用户名（码可见规则用） */
    updated_at: p.updated_at || '',       // v294：211 并发编辑乐观锁用
  };
}

// 幂等确保 product_variants 拥有 资源码/专属内容/隐藏 字段（已部署库自动迁移，无需手动初始化）
let _variantColsEnsured = false;
export async function ensureVariantColumns(env) {
  if (_variantColsEnsured) return;
  try {
    const cols = await env.DB.prepare("PRAGMA table_info(product_variants)").all();
    const names = cols.results.map((c) => c.name);
    if (!names.includes('title')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN title TEXT NOT NULL DEFAULT ''").run(); // R148：类型标题（老库自动补列）
    if (!names.includes('resource_code')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN resource_code TEXT NOT NULL DEFAULT ''").run();
    if (!names.includes('resource_content')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN resource_content TEXT NOT NULL DEFAULT ''").run();
    if (!names.includes('is_hidden')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0").run();
    // R106：绑定设备上限挪到类型编辑表单——老库补 bind_limit 列（NULL=未单独设置，按全局设置兜底）
    if (!names.includes('bind_limit')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN bind_limit INTEGER").run();
    /* v441b：INSERT 点名列全兜底（线上旧库缺则新增类型 500） */
    if (!names.includes('img')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN img TEXT NOT NULL DEFAULT ''").run();
    if (!names.includes('video')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN video TEXT NOT NULL DEFAULT ''").run();
    if (!names.includes('contact_url')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN contact_url TEXT NOT NULL DEFAULT ''").run();
    if (!names.includes('price')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN price REAL NOT NULL DEFAULT 0").run();
    if (!names.includes('sort')) await env.DB.prepare("ALTER TABLE product_variants ADD COLUMN sort INTEGER NOT NULL DEFAULT 0").run();
    _variantColsEnsured = true;
  } catch (e) { /* 表尚未创建时忽略，install 会按新结构建表 */ }
}

// 幂等确保 products 拥有后加字段（已部署旧库自动补列，避免新增/编辑报 500）
let _productColsEnsured = false;
export async function ensureProductColumns(env) {
  if (_productColsEnsured) return;
  try {
    const cols = await env.DB.prepare("PRAGMA table_info(products)").all();
    const names = cols.results.map((c) => c.name);
    const add = async (col, ddl) => {
      if (!names.includes(col)) await env.DB.prepare("ALTER TABLE products ADD COLUMN " + ddl).run();
    };
    await add('cover_images', "cover_images TEXT NOT NULL DEFAULT '[]'");
    await add('detail_images', "detail_images TEXT NOT NULL DEFAULT '[]'");
    await add('detail_videos', "detail_videos TEXT NOT NULL DEFAULT '[]'");
    await add('price', "price REAL NOT NULL DEFAULT 0");
    await add('is_hidden', "is_hidden INTEGER NOT NULL DEFAULT 0");
    await add('schedule_on', "schedule_on TEXT");
    await add('schedule_off', "schedule_off TEXT");
    await add('sort', "sort INTEGER NOT NULL DEFAULT 0");
    await add('updated_at', "updated_at TEXT NOT NULL DEFAULT (datetime('now'))");
    await add('original_urls', "original_urls TEXT NOT NULL DEFAULT ''"); /* v440：#79 压缩恢复列（线上旧库缺） */
    await add('created_by', "created_by TEXT NOT NULL DEFAULT ''"); /* v440：#116 创建者列（线上旧库缺） */
    await add('contact_url', "contact_url TEXT NOT NULL DEFAULT ''"); /* v441b：INSERT 点名列全兜底（线上旧库缺则新增资源 500） */
    await add('contact_qr', "contact_qr TEXT NOT NULL DEFAULT ''"); /* v441b：同上 */
    /* ===== v8xx（老板：编辑资源里的专属客服「自定义弹窗」开关）=====
       老库补 4 列。contact_custom 这一列【不能走上面的 add()】——补列的同一次必须回填一次：
       v385 起 contact_url/contact_qr 是「有值就生效」，新开关默认 0 会让已经配过专属客服的
       存量资源当场失效（访客被引到错的码，等于把客户送错地方）。
       回填只在「本次真建了这一列」的分支里，所以一个库一生只跑一次——
       管理员之后手动关掉某条，不会被下一次请求又打开。
       新建资源（表单新增）走 POST，默认不带这两列 = contact_custom 留 0 = 跟全局，符合老板口径。 */
    if (!names.includes('contact_custom')) {
      await env.DB.prepare('ALTER TABLE products ADD COLUMN contact_custom INTEGER NOT NULL DEFAULT 0').run();
      await env.DB.prepare("UPDATE products SET contact_custom = 1 WHERE COALESCE(contact_url,'') <> '' OR COALESCE(contact_qr,'') <> ''").run();
    }
    await add('contact_title', "contact_title TEXT NOT NULL DEFAULT ''"); /* v8xx：弹窗标题（空=回退【咨询客服】） */
    await add('contact_sub', "contact_sub TEXT NOT NULL DEFAULT ''");     /* v8xx：弹窗副标题（空=整行收掉） */
    await add('contact_btn', "contact_btn TEXT NOT NULL DEFAULT ''");     /* v8xx：跳转键文字（空=回退【咨询客服】） */
    await add('is_online', "is_online INTEGER NOT NULL DEFAULT 1"); /* v441b：同上 */
    await add('img', "img TEXT NOT NULL DEFAULT ''"); /* v441b：同上 */
    await add('updated_by', "updated_by TEXT NOT NULL DEFAULT ''"); /* v7.10 BUG-03：与 ensureUpdatedBy / install 同源 */
    _productColsEnsured = true;
  } catch (e) { /* 表尚未创建时忽略，install 会按新结构建表 */ }
}

// R92：公开版类型字段——资源码与专属内容只保存在服务端，公开接口一律剥离明文，
// 只下发 hasCode / hasContent 两个布尔标志（前台据此决定显示输入框还是直接获取键）；
// 明文仅通过 /api/unlock 验证成功后单发。管理端接口继续用 cleanVariant 拿全量。
export function cleanVariantPublic(v) {
  return {
    id: v.id,
    productId: v.product_id,
    name: v.name,
    title: v.title || '',  // R148：类型标题（前台展示用，空=回退名称）
    desc: v.desc,
    img: v.img,
    video: v.video,
    contactUrl: v.contact_url,
    price: v.price || 0,
    sort: v.sort,
    hasCode: !!(v.resource_code && String(v.resource_code).trim()),
    hasContent: !!(v.resource_content && String(v.resource_content).trim()),
    isHidden: v.is_hidden || 0,
  };
}

// 把数据库行转成资源类型字段
export function cleanVariant(v) {
  return {
    id: v.id,
    productId: v.product_id,
    name: v.name,
    title: v.title || '',            // R148：类型标题（前台选中类型信息栏第一行黑字，空=回退名称）
    desc: v.desc,
    img: v.img,
    video: v.video,
    contactUrl: v.contact_url,
    price: v.price || 0,            // 类型价格（0=不显示，用资源价格）
    sort: v.sort,
    resourceCode: v.resource_code || '',
    resourceContent: v.resource_content || '',
    isHidden: v.is_hidden || 0,
    bindLimit: (v.bind_limit === null || v.bind_limit === undefined || v.bind_limit === '') ? null : Number(v.bind_limit), /* v7.19：0=无上限（明确设置）；NULL/空=未单独设置，按全局默认兜底（老数据口径不变） */
  };
}

// R92：一机一码·设备绑定表（幂等创建，已部署库无需重跑 install 自动建表）
// 一行 = 某设备（device_token）绑定了某类型（variant_id）；宽松模式下绑定记录永久有效，
// 换码只废旧码的入场资格，不触碰已有绑定（已绑定设备照常解锁）。
let _bindingsEnsured = false;
export async function ensureBindingsTable(env) {
  if (_bindingsEnsured) return;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS resource_bindings (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      variant_id   INTEGER NOT NULL,
      product_id   INTEGER NOT NULL,
      device_token TEXT NOT NULL,
      ua           TEXT NOT NULL DEFAULT '',
      code         TEXT NOT NULL DEFAULT '',
      region       TEXT NOT NULL DEFAULT '', -- v386：访客省份（CF request.cf.region）
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      last_access  TEXT NOT NULL DEFAULT (datetime('now'))
    )`).run();
    // R106：exec() 在线上 D1 不稳定且失败会被下方 catch 静默吞掉，导致后续 SELECT 报"表不存在"直接 500；
    // 改为 prepare().run() 逐条执行（与全站 SELECT/INSERT 同一通道，可靠性一致）
    await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_bindings_variant_device ON resource_bindings(variant_id, device_token)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_bindings_variant ON resource_bindings(variant_id)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_bindings_product ON resource_bindings(product_id)').run();
    // R96：老表补 code 列（记录绑定时的资源码，"绑满自动换码"按码周期计数）；列已存在时报错忽略
    try { await env.DB.prepare("ALTER TABLE resource_bindings ADD COLUMN code TEXT NOT NULL DEFAULT ''").run(); } catch (e) { /* 已有该列 */ }
    try { await env.DB.prepare("ALTER TABLE resource_bindings ADD COLUMN region TEXT NOT NULL DEFAULT ''").run(); } catch (e) { /* 已有该列 */ } /* v441b：线上旧库缺 region 列 → 信息中心 SQL 报 no such column: b.region */
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_bindings_variant_code ON resource_bindings(variant_id, code)').run();
    _bindingsEnsured = true;
  } catch (e) { console.error('R106 ensureBindingsTable 失败（调用方按无绑定数据兜底）:', e && e.message); /* 建表失败时调用方按无绑定数据兜底 */ }
}

// R221（老板 15:44 拍板·复制即换码 + 60 天兑换窗口）：随机资源码——8 位大写（验证不区分大小写）；
// R98 口径沿用：全字符集随机，不做 0/O/1/I/L 易混淆限制
export function genResourceCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join('');
}

// R221：发码记录表（幂等自愈建表，沿用 ensureBindingsTable 模式）——
// 一行 = 某类型（variant_id）在某时刻（issued_at）发出的一个资源码：
//   status='issued' 待用（60 天窗口内可兑换）；'bound' 已用（至少一台设备已凭此码绑定）。
// 【已过期】不落库状态，由展示层按 issued_at 距今超 60 天动态判定；
// 超 60 天仍未绑定的 issued 行由 track.js 访问顺带清理删除（R204 教训：纯代码滚动清理，不用 Cron）。
let _codeIssuesEnsured = false;
export async function ensureCodeIssuesTable(env) {
  if (_codeIssuesEnsured) return;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS code_issues (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      variant_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL DEFAULT 0,
      code       TEXT NOT NULL,
      issued_at  TEXT NOT NULL DEFAULT (datetime('now')),
      status     TEXT NOT NULL DEFAULT 'issued',
      bound_at   TEXT
    )`).run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_code_issues_variant_status ON code_issues(variant_id, status)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_code_issues_variant_issued ON code_issues(variant_id, issued_at)').run();
    /* v664：后补列 issued_by —— 谁发的码。此前只有 variant_id/product_id，查不出【这条码是哪个账号发出去的】。
       发码从超级管理员专属放开给子账号（products.code）后，这条是追溯的唯一线索，必须有。
       客户自己验码绑定时没有账号，落空串（= 客户/系统），与【账号发的】区分开。 */
    try { await env.DB.prepare("ALTER TABLE code_issues ADD COLUMN issued_by TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
    _codeIssuesEnsured = true;
  } catch (e) { console.error('R221 ensureCodeIssuesTable 失败（调用方按无发码记录兜底）:', e && e.message); }
}

// R221：码字符串可用性检查——不与该类型当前 resource_code 相同、不在该类型仍存于表的发码记录里（含未清理的过期行）。
// 过期行被 track.js 清理删除后即不占位 → 该码字符串可被再次生成（过期码回收复用，保证永远有码可发）。
export async function codeAvailable(env, variantId, code) {
  try {
    const cur = await env.DB.prepare('SELECT resource_code FROM product_variants WHERE id = ?').bind(variantId).first();
    if (cur && String(cur.resource_code || '').trim() === code) return false;
    const hit = await env.DB.prepare('SELECT id FROM code_issues WHERE variant_id = ? AND code = ? LIMIT 1').bind(variantId, code).first();
    return !hit;
  } catch (e) { return true; }
}

// R221：生成防撞新码——随机生成并避开该类型所有仍占位的码字符串（当前码 + 表内全部发码记录）；
// 连续 64 次撞车（36^8 空间下理论不可达）则放行最后一个候选，保证永远有码可发
async function genAvailableCode(env, variantId) {
  let cand = '';
  for (let i = 0; i < 64; i++) {
    cand = genResourceCode();
    if (await codeAvailable(env, variantId, cand)) return cand;
  }
  return cand;
}

// R221：发码核心（换码）——后台点【换码】时调用：
//   ① 被换下的旧码（当前 resource_code）**不作废**，而是从本次换码时刻重新起算 60 天兑换窗口
//      （v7.22 Q4 老板最终口径：换码不提前作废任何旧码，所有旧码一律按各自 60 天规则到期；
//        实现走 `_codes.js` 的 `refreshOldCodeWindow`，与 admin/variants/[id].js 手动改码同一份）
//   ② 生成防撞新码写回类型行（面板立即可见新码，下一个客户用新码）
//   返回 { ok, msg } 或 { ok:true, issuedCode:刚换下的旧码, code:面板新码 }
//   v664：第 3 个参数 issuedBy = 发码账号名，落进 code_issues.issued_by（追溯用；客户自助验码时为空）
export async function issueCodeForVariant(env, variantId, issuedBy) {
  const v = await env.DB.prepare('SELECT id, product_id, resource_code FROM product_variants WHERE id = ?').bind(variantId).first();
  if (!v) return { ok: false, msg: '数据失效' };
  const oldCode = String(v.resource_code || '').trim();
  if (!oldCode) return { ok: false, msg: '请先设置' };
  await ensureCodeIssuesTable(env);
  /* v7.22（Q4）：旧码重开 60 天窗口（已有记录 → 刷新 issued_at/清 revoked；没有 → 补插一条 issued）。
     ⚠ 动态 import 与 _perms 同一写法：_utils.js 不放顶层 import，避免与其它共享模块出现循环依赖。 */
  try {
    const { refreshOldCodeWindow } = await import('./_codes.js');
    await refreshOldCodeWindow(env, variantId, v.product_id || 0, oldCode, issuedBy);
  } catch (eR) {
    /* 旧码窗口刷新失败不能吞掉换码本身：先按原口径补插一条 issued（保证旧码至少可兑） */
    console.error('v7.22 旧码重开 60 天窗口失败（降级补插 issued）:', eR && eR.message);
    try {
      await env.DB.prepare('INSERT INTO code_issues (variant_id, product_id, code, issued_by) VALUES (?, ?, ?, ?)')
        .bind(variantId, v.product_id || 0, oldCode, String(issuedBy || '')).run();
    } catch (eI) { /* 极端情况（只读库）：换码照常进行 */ }
  }
  const newCode = await genAvailableCode(env, variantId);
  await env.DB.prepare('UPDATE product_variants SET resource_code = ? WHERE id = ?').bind(newCode, variantId).run();
  return { ok: true, issuedCode: oldCode, code: newCode };
}

// R307（用户 09-30）：recentIssues 定义已删——发码接口不再返回 5 条遗留记录（弹窗表走 bindings 全量查询）

// 清除公开接口缓存（管理员修改数据后调用，不阻塞主流程）
// v333 修：Cache API 是按【完整 URL（含查询串）】做键的。原来只删不带参数的 '/api/products'，
//   而前台请求恒带 ?page=1&page_size=20 之类的查询串 → 那条缓存永远删不掉，只能干等 20 秒自然过期。
//   现在把前台实际用到的几种写法一起删掉。
// v7.22（S-18）：参数既可以是 Request，也可以是 origin 字符串（自动采集/后台任务没有 request 对象时
//   传 origin 即可），并补上漏清的 `/api/shop/hot`（热度排序接口 300 秒边缘缓存）。
export async function clearPublicCache(request) {
  try {
    const cache = caches.default;
    const origin = (typeof request === 'string' && request)
      ? request
      : new URL(request.url).origin;
    const paths = [
      '/api/products',
      '/api/products?page=1&page_size=20',
      '/api/products?page_size=0',
      /* v738（线上实测：后台改完商品，前台最长 20 秒才变——因为清的不是前台真正读的那几个键）
         前台 shop.js 实际请求：
           :3116  /api/products?page=1&page_size=20&brief=1   ← 主列表
           :4300  /api/products?page_size=0&brief=1           ← 命令面板（不带 page）
         原来这里只删不带 `brief` 的两条键，等于没删到，用户会以为"没保存"。
      /* v7.22（LINK-04）：带 kw= / cid>0 / sub_cid>0 的过滤视图已改成【不进缓存】（products.js 那边 no-store，
         不读不写 Cache API），所以不再靠这里兜"最多 20 秒后才新"。 */
      '/api/products?page=1&page_size=20&brief=1',
      '/api/products?page_size=0&brief=1',
      /* v7.12（B-16 补齐）：实际会出现的其它分页视图（键是可枚举的固定几条）。
         v7.22（LINK-04）起过滤视图不再进缓存，这里只列不带过滤的分页写法。 */
      '/api/products?page=1&page_size=100',
      '/api/products?page=1&page_size=100&brief=1',
      '/api/products?page=1&page_size=50',
      '/api/products?page=1&page_size=20&brief=1&cid=0',
      '/api/products?page_size=0&brief=1&cid=0',
      '/api/categories',
      '/api/settings',
      /* v7.12（三.5 品牌统一）：改名/换图标后 Web App Manifest 立刻跟着变（不缓存旧品牌名） */
      '/api/brand-manifest',
      '/api/brand-icon',
      '/api/shop/home',
      /* v7.22（S-18）：热度排序接口 300 秒边缘缓存（键=去掉查询串的 origin+pathname） */
      '/api/shop/hot',
      '/__cf_home_cache_v631u', /* v633：首页缓存用的是这个固定键，原来只删 /api/shop/home 删不到，公告/资源改了首页要等 20 秒 */
      /* v7.41（ADV-01）：首页缓存键已改回【裸键】（不再带 ?s= 设置指纹）—— 清理键与写入键从此逐字节一致；
         设置指纹改存响应头 X-Home-Set-Fp 并在 home.js 读时比对（指纹不符当 miss 重算）。这里不许再改回带参键。 */
      '/api/stats/count', /* v348 条29：前台【一共多少资源】也一并清，改完立刻是新数字 */
      /* v633：站点地图与订阅源也一起清——原来删掉分类后 sitemap 仍挂旧 cid，搜索引擎去抓空页 */
      '/sitemap.xml',
      '/rss'
    ];
    for (const p of paths) {
      try { await cache.delete(new Request(new URL(p, origin).toString())); } catch (e2) { /* 单条失败不影响其余 */ }
    }
  } catch (e) { /* 缓存清除失败不影响写操作 */ }
}

// v441b：幂等补 stats.region 列——补列原只在 install.js（线上已初始化永远不会再跑），
// 而 track.js 埋点 INSERT 点名 region → 线上旧库缺列=访客统计一直写入失败、信息中心明细 SQL 报错。
// 放在工具层，track/info 入口各调一次（幂等，已存在则跳过）。
var _statsColsEnsured = false;
export async function ensureStatsColumns(env) {
  if (_statsColsEnsured) return;
  try {
    const cols = await env.DB.prepare('PRAGMA table_info(stats)').all();
    if (!(cols.results || []).some(c => c.name === 'region')) {
      await env.DB.prepare("ALTER TABLE stats ADD COLUMN region TEXT NOT NULL DEFAULT ''").run();
    }
    _statsColsEnsured = true;
  } catch (e) { console.error('ensureStatsColumns 失败（不影响主流程):', e && e.message); }
  /* v633：给 stats 补一条【去重】复合索引。
     这张表原本已有 idx_stats_product_type(product_id,type) 和 idx_stats_type_created(type,created_at)，
     但每次浏览都要跑的那条去重查询是四列一起用（type + product_id + ip + created_at），
     现有两条索引都只能吃掉其中两列，剩下的靠回表过滤——量一大就开始吃读额度。
     补一条四列复合索引，这条查询稳定落在 1 行。
     （另两条是给【按日清理】和【按资源统计】的；原本有 idx_stats_product_type，
      不要再建 (product_id,type) 的同义索引，纯属给写入添负担——建过也已 DROP 掉。） */
  try {
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_stats_dedup ON stats(type, product_id, ip, created_at)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_stats_created ON stats(created_at)').run();
    await env.DB.prepare('DROP INDEX IF EXISTS idx_stats_product').run(); /* 与 idx_stats_product_type 重复，清掉 */
  } catch (e) { console.error('ensureStatsIndexes 失败（不影响主流程):', e && e.message); }
}

// R92：读取平台设置（settings 键值表），失败/未设置返回默认值
export async function getSetting(env, key, fallback) {
  try {
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
    return row && row.value !== '' ? row.value : fallback;
  } catch (e) {
    return fallback;
  }
}

// ============ R31（优化项7）：自有图仓（R2 绑定 IMAGE_BUCKET）============
// 从任意文本（单个 URL / HTML / JSON 数组字符串）里提取属于图仓的图片 key 并删除。
// 调用场景：删除资源 / 批量删除时联动清理图仓图片（删图失败不阻塞删资源）。
// R36：① 同时清理 videos/（本地视频）；② 引用保护——先查剩余资源/类型是否还在用这个 key
// （复制出来的资源会共用同一张图），被引用的跳过不删，避免别的资源变裂图；
// ③ 纳入 detail_videos 与 product_variants 的 desc/img/video/resource_content 字段（由调用方传入）。
export async function deleteBucketImages(env, sources) {
  try {
    if (!env.IMAGE_BUCKET || !Array.isArray(sources) || !sources.length) return;
    /* R54：图仓直连地址——图片统一走 /img/ 自家路由（mediaPathRe 匹配任意域名），不再查直连地址，顺带省一次 DB 查询 */
    const base = '';
    const keys = new Set();
    // R32：图片统一走自家路由 /img/images/...（相对路径或任意域名的绝对 URL）；
    // R36：新增本地视频 /img/videos/...；兼容旧 R2 公开地址（base 前缀）。
    const mediaPathRe = /(?:https?:\/\/[^\s"'<>)]+)?\/img\/((?:images|videos)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(?:png|jpg|jpeg|webp|gif|mp4|webm|mov))/g;
    for (const src of sources) {
      if (!src) continue;
      const text = String(src);
      let m;
      mediaPathRe.lastIndex = 0;
      while ((m = mediaPathRe.exec(text)) !== null) keys.add(m[1].split('?')[0]);
    }
    /* R213 P2②（质检 R212）：R54 废弃的 baseRe 恒空死分支已删 */
    if (!keys.size) return;
    // R36 引用保护：调用方在 DB 记录已删完之后调用本函数，此时库里还引用该 key 的
    // 一定是别的资源/类型（比如"2（副本）"共用同一张封面），这些不能删。
    const kept = [];
    const toDelete = [];
    for (const key of keys) {
      const like = '%' + key + '%';
      const usedBy = await env.DB.prepare(
        `SELECT (SELECT COUNT(*) FROM products WHERE img LIKE ? OR detail LIKE ? OR detail_images LIKE ? OR detail_videos LIKE ?)
              + (SELECT COUNT(*) FROM product_variants WHERE "desc" LIKE ? OR img LIKE ? OR video LIKE ? OR resource_content LIKE ?) AS n`
      ).bind(like, like, like, like, like, like, like, like).first();
      if (usedBy && usedBy.n > 0) { kept.push(key); continue; }
      toDelete.push(key);
    }
    if (toDelete.length) await Promise.all(toDelete.map((k) => env.IMAGE_BUCKET.delete(k)));
    /* R213 P2⑤（质检 R212 + 队长拍板）：R36 图仓清理 console.log 已删（质检报告曾建议保留为运维日志，按【调试残留全删】口径执行，如需留痕改 console.error 再议） */
  } catch (e) {
    console.error('R36 图仓媒体清理失败（不影响资源删除):', e);
  }
}

// ===== v336 条19：上传公共通道（图片/视频/文件三个接口共用一套“挑桶+写入”） =====
export async function putToBucket(env, filename, body, opts) {
  opts = opts || {};
  const primary = opts.video ? env.VIDEO_BUCKET || env.IMAGE_BUCKET : env.IMAGE_BUCKET;
  const fallback = opts.video ? env.IMAGE_BUCKET : env.VIDEO_BUCKET || env.IMAGE_BUCKET;
  try {
    if (primary) { await primary.put(filename, body); return { bucket: primary, used: 'primary' }; }
  } catch (e) { /* 主桶失败落备用桶 */ }
  if (fallback) { await fallback.put(filename, body); return { bucket: fallback, used: 'fallback' }; }
  throw new Error('未绑定存储桶');
}

// ===== v336 条36：鉴权样板 =====
// ⚠ 它只是【登录门】，**不是权限门**：动作级权限仍要 handler 自己 requirePerm / can() 判。
// v346 条2：修正参数顺序（requireAuth 的定义是 (env, request)，原写反）
export function withAuth(handler) {
  return async function (context) {
    const gate = await requireAuth(context.env, context.request);
    /* v7xx（fix-perm 落地 + audit-perm 复核）：这里原来是 `if (gate) return gate` ——
       requireAuth **成功时返回的是 admin 对象（真值）**，于是这个对象被当成 Response 直接 return，
       下面的 handler 永远执行不到（鉴权过了却返回一个账号对象，看起来还像"权限问题"）。
       之所以一直没人发现：全仓 0 个调用方 ⇒ 0 次执行。
       正确口径是判 Response（未登录 / 已冻结），与全仓其余 40+ 处完全一致。
       第二个参数把登录态直接交给 handler，省掉它再查一次会话（多余参数对老写法无害）。 */
    if (gate instanceof Response) return gate;
    return handler(context, gate);
  };
}

/* ===== v354：上传台账 + 全局孤儿清理（用户拍板：全系统一切没用上的上传文件都自动清） ===== */
/* 记台账：每个上传成功的文件记一笔（24 小时内的新文件受保护，防误删编辑中途的文件） */
/* v7.12（L-04 自动追删通道）：台账补记「上传人」（uploads.uploaded_by）——
   前端两处自动追删（保存资源后 / 丢弃编辑弹窗时）**不带超级管理员密码**，
   后端要能判「这个 key 是不是本账号 24 小时内自己传的」而不只是一个时间。
   列用懒 ALTER 补（每 isolate 只试一次），老库/老记录 uploaded_by='' 表示「归不了属」→
   自动通道按「有台账且未过期」放行（保守：仍然要过引用核对，被引用的一律不删）。
   ⚠ 第 3 个参数 who 可选：不传时 uploaded_by=''（与历史调用方完全兼容）。
   v7.22（S-19）：改为**返回 boolean**（true=台账写入成功 / false=失败，仍然 try/catch 不抛）——
   原来无论成功失败都没返回值，`api/upload.js` 里 `try { await recordUpload } catch { 回滚 }`
   的 catch 分支永远走不到（台账失败被吞、文件留在桶里失去 24h 保护）。
   现在调用方可以判 `if (!(await recordUpload(...)))`：upload.js 走回滚分支并报 500，
   其余三个上传入口打 console.error 告警。 */
let __upWhoColEnsured = false;
export async function recordUpload(env, key, who) {
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS uploads (key TEXT PRIMARY KEY, created_at TEXT NOT NULL)').run();
    if (!__upWhoColEnsured) {
      try { await env.DB.prepare("ALTER TABLE uploads ADD COLUMN uploaded_by TEXT NOT NULL DEFAULT ''").run(); } catch (e0) { /* 列已存在=正常路径 */ }
      __upWhoColEnsured = true;
    }
    try {
      await env.DB.prepare("INSERT INTO uploads (key, created_at, uploaded_by) VALUES (?, datetime('now'), ?) ON CONFLICT(key) DO NOTHING")
        .bind(key, String(who || '').slice(0, 40)).run();
    } catch (e1) {
      /* uploaded_by 列补不上（只读库等）→ 退回老口径记台账，绝不让上传失败 */
      await env.DB.prepare("INSERT INTO uploads (key, created_at) VALUES (?, datetime('now')) ON CONFLICT(key) DO NOTHING").bind(key).run();
    }
    return true;
  } catch (e) {
    /* 台账失败本身仍不抛错（不影响上传主流程），但必须让调用方能看见 */
    console.error('[upload] 上传台账写入失败:', key, (e && e.message) || e);
    return false;
  }
}

/* 拉全量内容文本（资源 + 类型 + 设置——公告也存在 settings 里），用于引用核对 */
/* v705（QA-705 P1 数据安全）：**派生的小图必须算进【被引用】**。
   `_t.webp` 这个 key 是上传时由 `img` 同请求派生出来的（同目录 uuid_t.webp），
   **DB 里永远不会出现这个字符串**；而【清理无用文件】只拿 DB 文本做 indexOf 判引用 →
   所有【在用的缩略图】都会被判成孤儿（线上实测：30 个对象里 14 个候选，5/5 样本全是活资源的
   thumb，`p.thumb` 正指着它们）。点第二次真删 → 前后台封面立刻 404。
   这里在拼完 DB 文本后，把文本里出现的所有 `/img/images/YYYY/MM/uuid.ext` 按**同一派生规则**
   再拼一份 `_t.webp` 进去。派生规则与服务端 upload-image.js、前端 __thumbOf 保持一致：
   只把扩展名换成 `_t.webp`（png/jpg/jpeg/webp/gif）。
   正向副作用：封面被替换后，旧图的小图不再被任何一行派生出来 → 终于能被正常清掉
   （原来它永远留在桶里，是这个盲区的另一面）。 */
const IMG_PATH_RE = /\/img\/(images\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36})\.(png|jpe?g|webp|gif)/g;

export async function buildContentText(env) {
  const parts = [];
  /* v7.12（B-01 P1 · 清理三件套全死的根因）：原来这条 SQL 查了 `products.resource_content` ——
     **products 表没有这一列**（只有 product_variants 有），查询必抛 `no such column` →
     本函数 catch 后 return null →
       ① POST /api/admin/global-cleanup 恒 500「引用核对失败」；
       ② POST /api/admin/cleanup-files 恒 `{ok:true,deleted:0}`（假成功）；
       ③ sweepDroppedKeys（换图自动追删）恒 0 → 孤儿文件只增不减。
     修法两层：
       ① 只查**真实存在**的列（cover_images / contact_qr / original_urls 也都是真列）；
       ② 按「候选列集」逐个尝试——旧库缺某列只降级到更小的列集，**不会因为一列不存在让整条链挂掉**。
       仍然保守：所有列集都读不出来（表不存在/库挂了）才 return null（调用方按「全保留」处理）。 */
  const PRODUCT_COL_SETS = [
    ['img', 'detail', 'detail_images', 'detail_videos', 'cover_images', 'contact_qr', 'original_urls'],
    ['img', 'detail', 'detail_images', 'detail_videos'],
    ['img', 'detail'],
  ];
  /* 偏好顺序（PRAGMA 交集用）：与上面第 1 组同源，只是能按真实列裁剪 */
  const PRODUCT_COLS_PREF = [
    'img', 'detail', 'detail_images', 'detail_videos', 'cover_images', 'contact_qr', 'original_urls',
  ];
  /* ⚠ v7.12 补丁（前一条修法的残余风险）：原实现按「列集」硬试，第 1 组里只要有**任何一列**
     在新库上不存在（fresh 库缺 `original_urls`，它由 ensureUpdatedBy/ensureSoftDelete 才 ALTER 出来），
     整组就作废 → 掉到第 2 组，于是 `cover_images` / `contact_qr` 里的引用**看不见** →
     只被封面轮播图/专属二维码引用的图会被当成孤儿删掉。
     改为：先用 `PRAGMA table_info(products)` 读真实列名，再按偏好顺序取**交集**；
     PRAGMA 不可用时才退回原来的「逐组试探」。 */
  let pCols = null;
  try {
    const { results: info } = await env.DB.prepare('PRAGMA table_info(products)').all();
    if (info && info.length) {
      const have = new Set(info.map((r) => String(r.name)));
      const pick = PRODUCT_COLS_PREF.filter((c) => have.has(c));
      if (pick.length) pCols = pick;
    }
  } catch (ePragma) { pCols = null; }
  const sets2 = pCols ? [pCols] : PRODUCT_COL_SETS;
  let pOk = false;
  let pErr = '';
  for (const cols of sets2) {
    try {
      const sel = cols.map((c) => '"' + c + '"').join(',');
      const { results } = await env.DB.prepare('SELECT ' + sel + ' FROM products').all();
      for (const r of (results || [])) { for (const c of cols) parts.push(r[c]); }
      pOk = true;
      break;
    } catch (e) { pErr = (e && e.message) || String(e); }
  }
  if (!pOk) {
    /* 可观测（B-01 整改建议）：这种「全库清理恒失败」不能静默 —— 至少留一条日志 */
    console.error('[buildContentText] 读取 products 内容失败，本次清理按【全部保留】处理:', pErr);
    return null;
  }
  try {
    const { results } = await env.DB.prepare('SELECT "desc","img","video","resource_content" FROM product_variants').all();
    for (const r of (results || [])) parts.push(r.desc, r.img, r.video, r.resource_content);
  } catch (e) {
    console.error('[buildContentText] 读取 product_variants 内容失败，本次清理按【全部保留】处理:', (e && e.message) || e);
    return null;
  }
  try {
    const { results } = await env.DB.prepare('SELECT "value" FROM settings').all();
    for (const r of (results || [])) parts.push(r.value);
  } catch (e) {
    console.error('[buildContentText] 读取 settings 内容失败，本次清理按【全部保留】处理:', (e && e.message) || e);
    return null;
  }
  const text = parts.filter(Boolean).join('\n');
  /* 把派生小图补进【引用文本】（见上面 v705 说明） */
  const derived = new Set();
  try {
    text.replace(IMG_PATH_RE, function (m, base) { derived.add('/img/' + base + '_t.webp'); return m; });
  } catch (e) { /* 派生失败就不补：宁可多留（清理时更保守），绝不因此误删 */ }
  if (!derived.size) return text;
  return text + '\n' + Array.from(derived).join('\n');
}

/* 引用核对：文件是否仍被任何内容引用。核对失败一律当作被引用（宁可保留，绝不误删） */
export async function isKeyReferenced(env, key) {
  try {
    const txt = await buildContentText(env);
    if (txt === null) return true;
    return txt.indexOf(key) !== -1;
  } catch (e) { return true; }
}

/* 保存自动追删：oldText 里有、newText 里没有的文件钥匙 → 逐个核对引用后删除 */
export async function sweepDroppedKeys(env, oldText, newText) {
  try {
    const re = /(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/g;
    const olds = new Set(String(oldText || '').match(re) || []);
    const news = new Set(String(newText || '').match(re) || []);
    const gone = Array.from(olds).filter(function (k) { return !news.has(k); }).slice(0, 200);
    if (!gone.length) return 0;
    const bucket = env.IMAGE_BUCKET;
    if (!bucket) return 0;
    let n = 0;
    for (const key of gone) {
      if (await isKeyReferenced(env, key)) continue;
      try { await bucket.delete(key); n++; } catch (e) {}
    }
    return n;
  } catch (e) { return 0; }
}

/* ===== v432（总账 #38/#39）：上传内容嗅探 + 接口防刷 ===== */

/* #38 文件头校验：读真实字节比对魔数，防伪装成图片/视频的坏文件（仅校验，不改存储逻辑） */
const MAGIC = {
  'image/png':  [[0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]],
  'image/jpeg': [[0xFF,0xD8,0xFF]],
  'image/gif':  [[0x47,0x49,0x46,0x38]],
  'image/webp': [[0x52,0x49,0x46,0x46]],
  'video/mp4':  [[0x66,0x74,0x79,0x70]],   /* ftyp 盒（偏移 4 起四字节含 ftyp） */
  'video/webm': [[0x1A,0x45,0xDF,0xA3]],
};
export async function sniffMatchesType(file, type) {
  try {
    const rules = MAGIC[type];
    if (!rules) return true; /* 未登记的类型（如 mov）沿用原白名单口径，不加拦 */
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    return rules.some(sig => sig.every((b, i) => head[i] === b));
  } catch (e) { return true; } /* 嗅探失败不拦（保原逻辑可用性） */
}

/* #39 接口防刷：每实例内存滑动窗口（写接口 30 次/分钟/令牌），超限 429。
   管理端点本身有登录门槛，这里只做高频滥用兜底；跨实例不强一致属可接受（防的是刷不是分布式攻击）。 */
const __rate = new Map();
/* v633：定时上下线时间统一成 `<input type="datetime-local">` 认的格式 "YYYY-MM-DDTHH:MM"。
   两个坑都在这里收口：
     ① 门店 Excel 导入/手工改库可能给 "2026-11-09 08:01"（空格），塞回 datetime-local 会显示空白，
        用户以为没设、一保存就把定时清掉 → 统一转成带 T；
     ② 带秒或毫秒的值（"…T08:01:30.000Z"）截到分钟，避免字符串比较时长短不一。
   注意：**存储保持带 T**，因为前端回显直接用的是 input.value；读取端比较时再
   datetime(replace(x,'T',' ')) 归一化（唯一源：本文件的 scheduleSql()），两边都不吃亏。 */
export function normScheduleTime(v) {
  const raw = String(v == null ? '' : v).trim().replace(' ', 'T');
  if (!raw) return null;
  return raw.length > 16 ? raw.slice(0, 16) : raw;
}

/* ===== v7.41（ADV-05）：定时上下架时间的服务端严格校验（唯一源） =====
   背景（报告 ADV-05 / 规范 §37.5）：normScheduleTime 原来只 trim/替换/截前 16 位，
   `"abc"`、`"2026-13-45T99:99"`、on>off 全部 200 原样落库 → 永不触发且污染数据。
   口径：非空必须是合法 `YYYY-MM-DDTHH:MM`（真实日期，月/日/时/分在范围内，2 月 30 日这类要拒），
   否则 400；两端同在时要求 `off > on`（相等也拒）。只拦新写，不迁移历史脏值。
   两处写入口（POST /api/admin/products、PUT /api/admin/products/:id）与 Excel 批量导入（同走 POST）共用本函数。
   ⚠ 导出走文件末尾的 `export { … }` 具名列表：spec-metrics 的「_utils.js 导出数」按
     `export function|const` 声明计数（拍死 72），新增能力别再往声明式导出上加（会红 --check）。 */
function normScheduleStrict(v) {
  const raw = String(v == null ? '' : v).trim().replace(' ', 'T');
  if (!raw) return { ok: true, value: null };
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(raw);
  if (!m) return { ok: false };
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]), hh = Number(m[4]), mi = Number(m[5]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59) return { ok: false };
  const dt = new Date(Date.UTC(y, mo - 1, d, hh, mi));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d
    || dt.getUTCHours() !== hh || dt.getUTCMinutes() !== mi) return { ok: false };
  return { ok: true, value: raw };
}
/* 返回 { ok, on, off, key }：on/off 为规范化后的 'YYYY-MM-DDTHH:MM' 或 null；
   不合法时 ok=false、key 指出是哪一端（'schedule_on' / 'schedule_off'）。
   只传一端时另一端传 '' 即可（单端校验）；比较 `off > on` 可走同格式字符串比较（补零后字典序 == 时间序）。 */
function checkSchedule(onRaw, offRaw) {
  const a = normScheduleStrict(onRaw);
  if (!a.ok) return { ok: false, key: 'schedule_on' };
  const b = normScheduleStrict(offRaw);
  if (!b.ok) return { ok: false, key: 'schedule_off' };
  if (a.value && b.value && b.value <= a.value) return { ok: false, key: 'schedule_off' };
  return { ok: true, on: a.value, off: b.value };
}

/* ===== v7.41（ADV-03）：布尔开关入参统一判定（唯一源） =====
   true/1/'1' → 1；false/0/'0'/''/null/undefined → 0；其余 → -1（调用方回 400「数据失效」）。
   原来 `b.is_online ? 1 : 0` 把字符串 "0" 当真 → 写 0 得 1（被上架的同时被隐藏）。
   POST/PUT/状态变更判定/Excel 导入（同走 POST）共用。 */
function toFlag(v) {
  if (v === true || v === 1) return 1;
  if (v === false || v === 0 || v === null || v === undefined) return 0;
  if (typeof v === 'string') {
    const s = v.trim();
    if (s === '1') return 1;
    if (s === '0' || s === '') return 0;
  }
  return -1;
}

/* ===== v7.41（ADV-04）：cid 入参统一解析（唯一源） =====
   空 / null / undefined / '' / '0' / 0 → 0（未分类，合法）；
   其余必须是「非负整数」（数字或纯数字/可数值化成整数的字符串），否则 ok=false → 调用方 400「数据失效」。
   原来 `Number(b.cid) || 0` 把 "abc" 静默归 0（与 cid=99999 / -1 的 400 口径不一致）。 */
function toCid(v) {
  if (v === null || v === undefined) return { ok: true, value: 0 };
  if (typeof v === 'boolean') return { ok: false };
  const s = typeof v === 'string' ? v.trim() : v;
  if (s === '') return { ok: true, value: 0 };
  const n = Number(s);
  if (!isFinite(n) || !Number.isInteger(n) || n < 0) return { ok: false };
  return { ok: true, value: n };
}
export { normScheduleStrict, checkSchedule, toFlag, toCid };

export function rateLimit(request, tag, maxPerMin) {
  try {
    /* v440 复检修正：限流键改 IP 优先——原键取管理员 Cookie，子账号/访客全部挤进同一个 'anon' 共享桶
       （多个子账号同时上传互相挤占配额），且清 Cookie 即换桶。现按 CF 连接 IP 独立计数，语义与拍板一致。 */
    const ip = request.headers.get('CF-Connecting-IP') || (request.headers.get('X-Forwarded-For') || '').split(',')[0] || (getCookie(request, 'wnzyq_token') || getCookie(request, 'wnzyq_admin') || 'anon').slice(0, 16);
    const key = tag + ':' + ip;
    const now = Date.now();
    let arr = __rate.get(key);
    if (!arr) { arr = []; __rate.set(key, arr); }
    while (arr.length && now - arr[0] > 60000) arr.shift();
    if (arr.length >= (maxPerMin || 30)) return false;
    arr.push(now);
    if (__rate.size > 5000) __rate.clear(); /* 防内存膨胀 */
    return true;
  } catch (e) { return true; }
}

/* ===== v439（总账 #63/#64/#68）：软删除迁移 + 变更审计 + 登录记录 ===== */

/* 软删除列迁移（幂等，每实例一次；新装走 install.js 新建表已含列） */
var __sdDone = false;
export async function ensureSoftDelete(env) {
  if (__sdDone) return;
  __sdDone = true;
  /* v738（冷启动优化）：原来是"先 ALTER 再看会不会报错"——列已存在时每条 ALTER 都必失败，
     但失败也要付一次 D1 往返；线上实测冷启动首次请求比热请求多约 1.0s，这里面就有它。
     现在先 PRAGMA 查一次，**只在列真的不存在时才 ALTER**（新库照样能建出来，不会因为"看起来有"就跳过）。 */
  try {
    const pcols = ((await env.DB.prepare('PRAGMA table_info(products)').all()).results || []).map((c) => c.name);
    if (!pcols.includes('deleted_at')) {
      try { await env.DB.prepare('ALTER TABLE products ADD COLUMN deleted_at TEXT').run(); } catch (e) {}
    }
    const ccols = ((await env.DB.prepare('PRAGMA table_info(categories)').all()).results || []).map((c) => c.name);
    if (!ccols.includes('deleted_at')) {
      try { await env.DB.prepare('ALTER TABLE categories ADD COLUMN deleted_at TEXT').run(); } catch (e) {}
    }
    /* v441b：#116 创建者列兜底（线上已验证有，此处幂等保险） */
    if (!ccols.includes('created_by')) {
      try { await env.DB.prepare("ALTER TABLE categories ADD COLUMN created_by TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
    }
    /* v7.41（ADV-08）：分类软删批次号 —— 删父类连带子类时同一批写同一个 deleted_batch，
       回收站恢复父类时按批次连带恢复子类（手工单独删的子类批次不同，不会被误恢复）。 */
    if (!ccols.includes('deleted_batch')) {
      try { await env.DB.prepare('ALTER TABLE categories ADD COLUMN deleted_batch TEXT').run(); } catch (e) {}
    }
    /* v631U（有备无患）：老库也要把这两个索引补上——install.js 只对新库生效。
       v738：先查 sqlite_master 一次看两个索引在不在，缺哪个建哪个（原来无条件两条 CREATE INDEX）。 */
    const idx = ((await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_products_deleted','idx_products_online_list')").all()).results || []).map((r) => r.name);
    if (!idx.includes('idx_products_deleted')) {
      try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_products_deleted ON products(deleted_at)').run(); } catch (e) {}
    }
    if (!idx.includes('idx_products_online_list')) {
      try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_products_online_list ON products(is_online, is_hidden, deleted_at, sort)').run(); } catch (e) {}
    }
  } catch (e) { /* 迁移失败不影响读：读侧对这些列已有兜底 */ }
}

/* v545 修：资源【最后修改人】列必须单独迁移。
   原来挂在 ensureSoftDelete 里，而那个函数有 `if (__sdDone) return` ——线上 isolate 早就跑过一遍、
   守卫已置位，新加的 ALTER 永远不执行（实测接口返回里根本没有 updated_by 这个字段）。
   这里单独一个守卫，保证每台 isolate 第一次用到时都会补列。 */
let __ubDone = false;
export async function ensureUpdatedBy(env) {
  if (__ubDone) return;
  /* v7.10（BUG-03）：先 PRAGMA 看列在不在，只在缺列时 ALTER；
     补列成功才置位——原实现先置位再 ALTER，一旦某次 ALTER 失败（表还没建/瞬时错误）这个 isolate 就再也不补了。 */
  try {
    const cols = await env.DB.prepare('PRAGMA table_info(products)').all();
    const names = (cols && cols.results ? cols.results : []).map(function (c) { return c.name; });
    if (!names.includes('updated_by')) {
      await env.DB.prepare("ALTER TABLE products ADD COLUMN updated_by TEXT NOT NULL DEFAULT ''").run();
    }
    __ubDone = true;
  } catch (e) { /* 表尚未创建 / 并发补列失败：不置位，下次请求再试 */ }
}

/* ===== v788：北京时区 ⇄ UTC 边界的唯一实现（项目里只此一份，别的文件不许再写第二份） =====
   为什么要有它：全站 created_at 一律存 UTC 文本（datetime('now')），但"一天"按北京时间切
   [当日 00:00, 次日 00:00)。过去为了切日，SQL 里写 `date(created_at,'+8 hours') >= ?` ——
   列被函数包住，SQLite 只能用不上索引，条条统计 SQL 全表扫（实测统计页一次读 7,300 行 / 1,382 ms）。
   正确做法：**时区补偿在应用层算成 UTC 边界，SQL 里只做裸列比较**（>= ? AND < ?），索引才生效。
   用法：const f = bjRangeFilter('stats.created_at', startDay, endDay); sql += f.sql; params.push(...f.params); */
export const BJ_OFFSET_MS = 8 * 3600 * 1000;

/** 毫秒时间戳 → SQLite datetime 文本（'YYYY-MM-DD HH:MM:SS'，与 datetime('now') 同格式，可直接字符串比较）。 */
export function toUtcStamp(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/** 北京"今天"的日期串 'YYYY-MM-DD'。
 *  v7.8：track.js / admin/stats.js / admin/dashboard.js / admin/info.js / admin/export.js /
 *  admin/external.js / cron/healthcheck.js / _autocollect.js 里那几份「本地 +8 写法」已全部收敛到
 *  本文件的 bjToday / bjNow / bjFromMs（grep `8 * 3600` 只剩 BJ_OFFSET_MS 一处定义）。 */
export function bjToday() {
  return new Date(Date.now() + BJ_OFFSET_MS).toISOString().slice(0, 10);
}

/** 北京时间 'YYYY-MM-DD HH:MM:SS'（可加 offsetDays，单位天）——v7.8 全站唯一实现，不许再写 8*3600 硬编码。
 *  前端同名实现见 assets/ui-common.js 的 window.bjNow / bjToday / bjFromMs（输出逐字节同格式）。 */
export function bjNow(offsetDays) {
  return new Date(Date.now() + BJ_OFFSET_MS + (Number(offsetDays) || 0) * 86400000).toISOString().slice(0, 19).replace('T', ' ');
}

/** 毫秒时间戳 → 北京时间 'YYYY-MM-DD HH:MM:SS'。 */
export function bjFromMs(ms) {
  return new Date(Number(ms) + BJ_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

/** 北京日 'YYYY-MM-DD' 当天 00:00:00 对应的 UTC 文本（= 该北京日起点，闭区间下界）。 */
export function bjDayStartUtc(dayStr) {
  const t = Date.parse(String(dayStr || '').slice(0, 10) + 'T00:00:00Z');
  if (!isFinite(t)) return '';
  return toUtcStamp(t - BJ_OFFSET_MS);
}

/** 北京日 'YYYY-MM-DD' 次日 00:00:00 对应的 UTC 文本（右开区间上界，避免 23:59:59 边界漏数据）。 */
export function bjDayEndUtcExclusive(dayStr) {
  const t = Date.parse(String(dayStr || '').slice(0, 10) + 'T00:00:00Z');
  if (!isFinite(t)) return '';
  return toUtcStamp(t + 86400000 - BJ_OFFSET_MS);
}

/**
 * 生成"北京日闭区间"的 SQL 片段（左闭右开），列不套函数 ⇒ 可走索引。
 * @param {string} col 裸列名，例如 'stats.created_at' / 'created_at'
 * @param {string} startDay 起始北京日 'YYYY-MM-DD'
 * @param {string} endDay 结束北京日 'YYYY-MM-DD'（含当天）
 * @return {{sql: string, params: string[]}} sql 以 ' AND ' 开头
 */
export function bjRangeFilter(col, startDay, endDay) {
  return {
    sql: ' AND ' + col + ' >= ? AND ' + col + ' < ?',
    params: [bjDayStartUtc(startDay), bjDayEndUtcExclusive(endDay)],
  };
}

/* v788（Bug#3）：audit_log 原来**一个索引都没有**，打开一次操作日志要跑 5 条 SQL，
   条条全表扫（实测 4,064 行 × 5 ≈ 16,377 行/次，1,933 ms）。
   幂等建索引（沿用 ensureBindingsTable 的模式）——install.js 在已初始化的站点会直接 403，
   所以光写进 install.js 是**永远不会执行**的，必须有一条运行期自愈通道。

   为什么最终是这 3 个、而不是"created / admin / action 三个单列"（实测两组都跑过，4,064 行）：
     ① idx_audit_log_created(created_at DESC)              —— COUNT 窗口：SCAN → SEARCH … COVERING INDEX，0.41→0.20 ms
     ② idx_audit_log_created_admin(created_at, admin)      —— GROUP BY admin：0.63→0.40 ms
     ③ idx_audit_log_created_action(created_at, action)    —— GROUP BY action：0.69→0.43 ms
   而单列 (admin) / (action) 会把这两条 GROUP BY **拖慢**（0.63→1.04 / 0.69→1.09）：
   优化器为了分组挑了单列索引，但 created_at 的范围条件不在索引里 ⇒ 每行回表随机取 created_at。
   所以最终按"范围列打头 + 分组列跟在后面"的复合索引来建；单列 admin 也**故意不建**
   （加了会重新把 GROUP BY admin 的耗时顶回 0.91 ms）。这是实测选型，不是拍脑袋。 */
let __auditIdxEnsured = false;
export async function ensureAuditIndexes(env) {
  if (__auditIdxEnsured) return;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), admin TEXT NOT NULL DEFAULT 'admin', action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '')").run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_audit_log_created_admin ON audit_log(created_at, admin)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_audit_log_created_action ON audit_log(created_at, action)').run();
    __auditIdxEnsured = true; /* 只在全部成功后才置位：D1 偶发失败时下一次请求会重试。
                                 CREATE INDEX IF NOT EXISTS 本身幂等，并发重复执行也无害。 */
  } catch (e) { console.error('v788 ensureAuditIndexes 失败（调用方按无索引兜底，功能不受影响只慢）:', e && e.message); }
}

/* #64 数据变更留痕（audit_log 表，60 天自动清理覆盖） */
/* v789（audit-usage 实测）：第 5 个参数 whoOverride —— 登录接口不能从 cookie 取账号。
   原因：新 token 的 cookie 是在【响应】里才下发的，登录那一刻请求里带的是
        旧账号的 cookie（换号登录）或者根本没有 cookie（首次登录）。
   后果（修 H5 之前就存在）：首次登录 who 落成 'admin'（不存在的账号），
        超管登着再登子账号 → 登录记录挂到超管头上。 */
export async function audit(env, request, action, target, whoOverride) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), admin TEXT NOT NULL DEFAULT 'admin', action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '')").run();
    /* v530（老板要【谁在什么时候改了设置/删了资源】）：
       原来 admin 列写死 'admin'，多人共用时分不清是谁干的。
       这里统一从登录态取真实账号——20 多个调用点一行都不用改，一处改造全站生效。
       登录接口本身也能取到（session 刚写入）；真取不到才退回 'admin'。 */
    let who = 'admin';
    if (whoOverride) {
      who = String(whoOverride);   /* v789：登录等场景由调用方直接给真实账号 */
    } else {
      try {
        const me = await getAuthAdmin(env, request);
        if (me && me.username) who = String(me.username);
      } catch (e) {}
    }
    await env.DB.prepare("INSERT INTO audit_log (admin, action, target) VALUES (?, ?, ?)")
      .bind(who.slice(0, 40), String(action || '').slice(0, 60), String(target || '').slice(0, 200)).run();
  } catch (e) { /* v789：审计是安全能力，静默失败等于没有 —— 至少喊一声，别让失败无声无息 */
    console.error('[audit] 写审计日志失败:', e && e.message);
  }
}

/* #68 公告软删：公开端下发 announcements 时摘掉带 deleted 标记的条目（回收站可见，60 天后随清理摘除）
   v7.22（LINK-02）：**同时摘掉 hidden（隐藏）条目** —— 原来只过滤 deleted，
   后台上锁/隐藏的公告（hidden:1）仍经 /api/settings、/api/shop/home 完整下发（标题+正文），
   等于"隐藏"只在前端自己人肉过滤，任何抓公开接口的人都能读到全文。
   口径：公开接口只下发 `!deleted && !hidden` 的条目；后台编辑/预览走鉴权接口，不受影响。 */
export function publicAnnouncements(value) {
  try {
    var arr = JSON.parse(value);
    if (!Array.isArray(arr)) return value;
    return JSON.stringify(arr.filter(function (a) {
      if (!a) return false;
      if (a.deleted) return false;
      /* hidden 兼容 1 / true / '1' 等写法；'0' / 0 / false / 缺省 = 显示中 */
      var h = a.hidden;
      if (h === true || h === 1) return false;
      if (typeof h === 'string' && h.trim() !== '' && h.trim() !== '0' && h.trim().toLowerCase() !== 'false') return false;
      if (typeof h === 'number' && h !== 0) return false;
      return true;
    }));
  } catch (e) { return value; }
}

/* #63 设备描述：UA → 人话（系统 · 浏览器 · 环境） */
export function describeDevice(ua) {
  ua = String(ua || '');
  var parts = [];
  var os = /Windows NT 10/.test(ua) ? 'Windows' : /Windows/.test(ua) ? 'Windows' : /Android ([\d.]+)/.exec(ua) ? ('Android ' + RegExp.$1) : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  if (os) parts.push(os);
  var br = /Edg\/(\d+)/.exec(ua) ? ('Edge ' + RegExp.$1) : /MicroMessenger/.test(ua) ? '微信内' : /QQBrowser/.test(ua) ? 'QQ浏览器' : /Firefox\/(\d+)/.test(ua) ? ('Firefox ' + RegExp.$1) : /Chrome\/(\d+)/.test(ua) ? ('Chrome ' + RegExp.$1) : /Safari/.test(ua) ? 'Safari' : '';
  if (br) parts.push(br);
  if (/Mobile/.test(ua)) parts.push('手机');
  return parts.join(' · ') || '未知设备';
}

/* #63 登录记录（admin_logins 表，60 天自动清理覆盖） */
/* v789（audit-usage 实测）：加 who 参数 + admin 列。
   原来只写 device/ip/ua —— admin_logins 永远回答不了「哪个账号登录」，
   新设备登录告警、登录明细全都分不清是谁。 */
export async function recordAdminLogin(env, request, who) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_logins (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), device TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '', ua TEXT NOT NULL DEFAULT '')").run();
    /* v789：老库补列（没有就加，有就抛错被吞） */
    try { await env.DB.prepare("ALTER TABLE admin_logins ADD COLUMN admin TEXT NOT NULL DEFAULT ''").run(); } catch (eCol) {}
    var ua = request.headers.get('User-Agent') || '';
    var ip = request.headers.get('CF-Connecting-IP') || (request.headers.get('X-Forwarded-For') || '').split(',')[0] || '';
    await env.DB.prepare('INSERT INTO admin_logins (admin, device, ip, ua) VALUES (?, ?, ?, ?)')
      .bind(String(who || '').slice(0, 40), describeDevice(ua), ip, String(ua).slice(0, 300)).run();
  } catch (e) { /* 记录失败不阻塞登录 */ }
}


/* v633（实测：有资源的【客服链接】被填成了图片地址，访客点客服＝打开一张图，看起来"没反应"）——
   资源级客服链接补一道校验。只认 http(s)；明确像图片文件的直接拒（图片是二维码那一栏的事）。
   留空合法（前台会回退到平台设置里的客服链接）。 */
export function checkContactUrl(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) return '客服链接须为完整网址（以 http/https 开头）';
  if (/\.(jpe?g|png|gif|webp|bmp|svg|avif)(\?|#|_|$)/i.test(s)) {
    return '数据失效';
  }
  return '';
}


/* ==========================================================================
   v7xx：两处「同一段语义被抄成两份、各自演化后行为不一致」的唯一源收口
   背景：定时上下架的 SQL 谓词、首页/后台的数据版本串，原来各写两份——
         一份修了、另一份没修，于是同一件数据在两个接口里表现不同（首页定时不触发、
         后台改设置不刷新）。现在两件事各只有一份实现，调用方只准调这里的函数。
   ========================================================================== */

/* ---- ① 定时上下架的时间比较谓词（唯一源） --------------------------------
   写入侧 normScheduleTime() 存的是 "YYYY-MM-DDTHH:MM"（带 T，因为 <input type="datetime-local">
   回显直接用 input.value，改不得）；比较侧 datetime('now','+8 hours') 生成的却是
   "YYYY-MM-DD HH:MM:SS"（带空格）。SQLite 比字符串是按字节的，第 10 位 'T'(84) 永远大于 ' '(32)
   ⇒ 【同一天内】的定时永远判不出"到点了"，要等到次日 0 点才生效（＝定时下架晚一整天）。
   统一用 datetime(replace(x,'T',' ')) 归一化再比，历史数据不用迁移、存储格式不用改。
   用法（务必走这个函数，不要手写 replace）：
     `... AND ${scheduleSql('schedule_on')} <= datetime('now', '+8 hours')`
   ⚠ col 只允许本仓库调用方硬编码的列名（schedule_on / schedule_off），**不要**传外部输入。
   ⚠ 代价说清楚：replace() 让这一列用不上索引（表达式不成列）→ 现在 19 条资源无感；
     到 2,000 条以上会退化成每次全表扫（首页 /api/shop/home 是高频入口，会明显变贵）。
     届时的正确修法是加一个归一化影子列（写入时同时写 schedule_on_u='YYYY-MM-DD HH:MM'），
     把这里改成直比列，只改这一处即可。 */
export function scheduleSql(col) {
  return "datetime(replace(" + col + ",'T',' '))";
}

/* ---- ③ 定时上下架的【执行】也收成唯一源（v789，修三个数据一致性洞里的最严重那个）-------
   历史 bug（两道拷贝各写一份 UPDATE，各自演化，谁都没修）：
     · 两条 UPDATE 触发后 **不清 schedule_on / schedule_off** —— 定时像"永不停机的闹钟"，
       每次前台请求都重新触发一遍。后果是【双向永久压制】：
         ① schedule_on 已过期 → 管理员手动下架 → 下一次请求又自动上架（还顺手 is_hidden=0）；
         ② 镜像：schedule_off 已过期 → 手动上架 → 下一次请求立刻被重新下架；
         ③ 最坏：on 与 off 都过期 → 每次请求 0→1（show）→ 立刻 0（hide），每请求两次写库，
            updated_at 每秒都变，而 versionToken 用的是 MAX(updated_at) → 版本号永久抖动，
            全体客户端"未变化短路"彻底失效，每次都全量重拉。
   修法：
     · **消费即作废**——定时一旦到点就以同一条 UPDATE 把对应列置 NULL，只生效一次；
     · on 与 off 都过期时，按时间**较晚的那个**决定最终状态（较晚的意图覆盖较早的），
       且一次只写一条 UPDATE（不再 0→1→0），从根上掐掉版本抖动；
     · on 与 off 各自比较各自的列（on 对 on、off 对 off，绝不写反）。
   返回 { ok, changed }：changed = 本次实际写了几条（稳态为 0，调用方可按需记日志）。
   调用方：/api/products 与 /api/shop/home 两处都只调这一个函数，别再手写 UPDATE。 */
function schedNowSql() {
  return "datetime('now', '+8 hours')"; /* 与 scheduleSql 同一时区口径：北京墙钟 */
}
/* 预检（可并行发起）：一眼看出"有没有任何一条资源的定时已到点"。
   绝大多数请求是空操作 → 只付这条 EXISTS 的代价（与改前完全一致）。
   注意：这里**去掉了 is_online 条件**——过期但残留的定时也必须被消费掉，
   否则它会在管理员手动改状态后再次作祟（就是"下架了又自己上来"那个洞）。 */
function schedulePreSql() {
  const now = schedNowSql();
  return `SELECT
    EXISTS(SELECT 1 FROM products WHERE schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= ${now} AND deleted_at IS NULL) AS need_show,
    EXISTS(SELECT 1 FROM products WHERE schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= ${now} AND deleted_at IS NULL) AS need_hide`;
}
/* 取出所有"有定时已到点"的资源行（含 on/off 各自是否到点） */
function scheduleDueSql() {
  const now = schedNowSql();
  return `SELECT id, is_online, is_hidden, schedule_on, schedule_off,
    (schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= ${now}) AS on_due,
    (schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= ${now}) AS off_due
    FROM products
    WHERE deleted_at IS NULL AND (
      (schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= ${now})
      OR (schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= ${now})
    )`;
}
/* 单条时间串（'YYYY-MM-DDTHH:MM'）→ 可比较的毫秒值。两边同一格式、同一解析口径，
   绝对时区在"比两个定时谁更晚"这件事上会互相抵消，不影响相对次序。解析失败按 0。 */
function schedMs(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return 0;
  const t = Date.parse(s.replace(' ', 'T'));
  return isFinite(t) ? t : 0;
}

/* 预检：供调用方放进 Promise.all 并行发起，拿到结果后传给 applySchedule(env, pre) 复用，
   避免重复打一次库。失败返回 null（applySchedule 会自己再查一次兜底）。 */
export async function schedulePrecheck(env) {
  try {
    return await env.DB.prepare(schedulePreSql()).first();
  } catch (e) {
    return null;
  }
}

/* 执行定时上下架（唯一实现）。pre 可选=调用方已并行预检的结果，传进来省一次查询。 */
export async function applySchedule(env, pre) {
  const out = { ok: true, changed: 0 };
  let p = pre;
  if (!p) {
    try {
      p = await env.DB.prepare(schedulePreSql()).first();
    } catch (e) {
      return { ok: false, changed: 0, reason: 'precheck: ' + (e && e.message || '') };
    }
  }
  if (!p || (!p.need_show && !p.need_hide)) return out; /* 空操作：稳态命中这条 */

  let rows;
  try {
    rows = ((await env.DB.prepare(scheduleDueSql()).all()).results) || [];
  } catch (e) {
    return { ok: false, changed: 0, reason: 'select: ' + (e && e.message || '') };
  }
  if (!rows.length) return out;

  const stmts = [];
  for (const r of rows) {
    const onDue = !!r.on_due;
    const offDue = !!r.off_due;
    if (!onDue && !offDue) continue; /* 理论不可达（SELECT 已过滤），防御性跳过 */

    let targetOnline = Number(r.is_online) || 0;
    let targetHidden = Number(r.is_hidden) || 0;
    let clearOn = false;
    let clearOff = false;

    if (onDue && offDue) {
      /* 两个都到点：较晚发生的那个意图生效。较晚的是 show → 上线；较晚的是 hide → 下线。
         必须一次定终态，绝不能先 show 再 hide（那样每请求两写 → 版本永久抖动）。 */
      if (schedMs(r.schedule_off) >= schedMs(r.schedule_on)) {
        targetOnline = 0; /* hide 更晚 → 最终下架 */
      } else {
        targetOnline = 1; targetHidden = 0; /* show 更晚 → 最终上架 */
      }
      clearOn = true; clearOff = true; /* 两个都消费掉 */
    } else if (onDue) {
      targetOnline = 1; targetHidden = 0; /* show：上线并取消隐藏 */
      clearOn = true;
    } else { /* offDue */
      targetOnline = 0; /* hide：下架（不动 is_hidden） */
      clearOff = true;
    }

    const sets = ['is_online = ?', 'is_hidden = ?', "updated_at = datetime('now')"];
    const vals = [targetOnline, targetHidden];
    if (clearOn) sets.push('schedule_on = NULL');
    if (clearOff) sets.push('schedule_off = NULL');
    stmts.push(env.DB.prepare('UPDATE products SET ' + sets.join(', ') + ' WHERE id = ?').bind(...vals, r.id));
  }
  if (!stmts.length) return out;

  /* D1 没有交互式事务，batch 是唯一原子手段。行数极多时按 50 条一批（batch 有语句数上限）。 */
  try {
    if (typeof env.DB.batch === 'function') {
      for (let i = 0; i < stmts.length; i += 50) {
        await env.DB.batch(stmts.slice(i, i + 50));
      }
    } else {
      for (const s of stmts) await s.run();
    }
    out.changed = stmts.length;
  } catch (e) {
    return { ok: false, changed: 0, reason: 'apply: ' + (e && e.message || '') };
  }
  return out;
}

/* ---- ② 数据版本串（唯一源） ----------------------------------------------
   版本串的用途：客户端带 ?v=lastVersion 来问"有变化吗"，相等就回 { unchanged:true } 省一次全量下发。
   因此它必须是【用户能看到的东西的指纹】，而不是"随便什么会动的数字"：
     · 以前首页算的是 settings 的【值 hash】，后台算的是 settings 的【COUNT(*)】——
       改一个设置的值，行数一字不变 ⇒ 后台版本串一字不变 ⇒ 后台永远回 unchanged ⇒
       后台看到的是 sessionStorage 里的旧设置（"改了没反应"就是这么来的）。
     · 分类同理：首页只看可见分类【条数】、后台只看 MAX(id) ⇒ 改分类名谁都不变。
   现在两边共用 versionToken()，口径统一为下面这套（一次 D1 往返，5 个标量子查询）：
     p{资源数} _ m{资源最大更新时间} _ c{分类数} _ f{分类指纹hash} _ s{设置指纹hash}
   —— 分类指纹里带 name/sort/parent_id/is_hidden，改名、调序、隐藏、换父级、增删都会变；
      设置指纹里带 key+value，改任何一个值都会变。
   ⚠ 刻意排除「每天自己就会变」的设置键（见 VOLATILE_SETTING_KEYS），
     否则版本串天天变，所有客户端白白重拉全量。
   ⚠ 区分两个口径（opts）：
     · publicKeysOnly:true → 设置指纹只算前台真正会展示的那些键（首页用；后台内部键（如统计保留天数）
       改了跟访客所见无关，不该顶翻全体访客的版本号）
     · withThumb:true     → 追加【有小图的资源数】（首页 payload 带 thumb；不进版本串的话
       老访客带着旧 v 来，服务端比对相等就回 unchanged，前端永远用本地旧 payload → 一辈子拿原图）
   ⚠ 全量失败（接口查不动）时返回 'nb_'+Date.now()：宁可每次当新版本多传数据，
     也绝不给前端"没变"的错觉。 */

/* 前台可见的设置键（唯一源）：/api/shop/home 下发哪些键、版本指纹算哪些键，共用这一份。
   ⚠ 加键只能改这一处：原来同一张键表抄了两份（下发用、指纹用），只改一处就会出现
     「设置里能看到、版本号里漏算」→ 改了前台不刷新（规范 §17.16 #1 记过这个坑）。 */
export const PUBLIC_SETTING_KEYS = [
  'shop_name', 'shop_logo', 'contact_url', 'group_url', 'contact_qr',
  'group_qr', 'gzh_qr', 'announcement', 'announcement_mode', 'announcements',
  'resource_bind_limit',
  /* v8xx（老板：三个按键的名字/副标题都要能改，公众号讯还要能配链接）：
     咨询客服副标题（名称锁死不存）+ 群聊/公众号讯的名称与副标题 + 公众号讯链接。
     这 6 个键是前台导航页三键的展示文案与跳转，属于「访客所见」，
     必须进公开下发与版本指纹——否则老板改完名字刷新看不到。
     v8xx-2（老板：弹窗里那颗跳转键上显示的字也要能改）：
     + contact_btn / group_btn / gzh_btn 三个按键文字，同样是「访客所见」，
     一起进公开下发与版本指纹（漏进指纹 = 改完刷新不更新，规范 §17.16 #1 记过这个坑）。 */
  'contact_sub', 'group_title', 'group_sub', 'gzh_title', 'gzh_sub', 'gzh_url',
  'contact_btn', 'group_btn', 'gzh_btn',
];

/* ===== v8xx：三键自定义文案的出厂默认值（唯一源）=====
   背景：install.js 的 DEFAULT_SETTINGS 只在【settings 表为空】时插入，
   已上线的库不会凭空长出这批新键。若读取时原样下发，前端拿到 undefined
   就要各自兜底（三处各写一份默认文案，迟早不一致）。
   所以默认值收在这一处，由 fillSettingDefaults() 在【读取时】补——
   刻意不写数据库迁移：install.js 对已初始化站点直接 403，加键容易出错（见任务约束④）。

   默认文案的出处：index.html 导航页现在写死的那三键标题（咨询客服/交流群聊/公众号讯）
   与 CONFIG.tipService/tipGroup/tipGzh 三条副标题（长按图片识别，添加人工客服 等）。
   咨询客服的名称是老板明确锁死的，所以这里**没有** contact_title，只有 contact_sub。 */
export const CONTACT_BUTTON_DEFAULTS = {
  contact_sub: '长按识别・添加客服',
  group_title: '交流群聊',
  group_sub: '长按识别・加入群聊',
  gzh_title: '公众号讯',
  gzh_sub: '长按识别・关注公众号',
  gzh_url: '', /* 空 = 没配链接 → 公众号讯弹窗不显示（与 contact_url/group_url 同口径） */
  /* v8xx-2（老板：弹窗里那颗跳转键上显示的字也要能改）——三键按键文字的出厂值。
     出处：index.html 的 openService / openGroup / openGzh 原先写死传进 showModal 的三个字符串
     （"咨询客服" / "加入群聊" / "关注公众号"）。抄的是现网真实文案，不是新造词：
     老库没有这三个键时，读取时补上就是原样，前台行为与加键之前**一模一样**。
     ⚠ 客服那颗固定不可改（导航页/资源页/管理页都用【咨询客服】，改了访客认不出是客服），
       所以它在 admin/settings.js 的 LOCKED_KEYS 里：照常下发，但不接受写入。
     ⚠ 与 assets/admin-media.js 的 __entryDefBtn **必须逐字一致**（那边是后台预览与回填的唯一源）。 */
  contact_btn: '咨询客服',
  group_btn: '加入群聊',
  gzh_btn: '关注公众号',
};

/* 读取时补默认值（就地修改并返回同一个对象，调用方省一次赋值）。
   v807（老板口径变更，原文：「这三个按键都可以选择是否用图片或链接，如果不用不输入或为空
   则对应页面弹窗等等就不会显示对应的信息」）：唯一规则——**存在即表态**（与前端 __hasKey 同一语义）：
     · 键【不存在】/ 值为 undefined → 给默认值。
       这是"这条路径压根没带这个字段"（线上老库没这批新键、白名单没加、老接口不返回），
       属于"没配过"，必须兜底，绝不能让前端拿到 undefined。
     · 键【存在】→ 原样保留，**哪怕是空串**。值为 null 也按空处理（库里写成 null 说明这行被碰过，
       不是"没这个键"）。
       空串 = 老板在后台主动清空 = "我不要这一项"，前端据此不显示
       （名称空 → 整个入口键收掉；副标题空 → 弹窗里那行收掉）。
   ⚠ 旧实现是 `if (def !== '' && String(v) === '') out[k] = def;`——把空串也回落成出厂文案，
   于是前端**永远拿不到空标题**，index.html 那条「!titleGzh && !gzhImg && !gzhWeixinUrl → 整键收掉」
   永远不成立；副标题"留空不显示"同样不可达。这是"清空没生效"在服务端的根子。
   ⚠ 旧注释写的「空串等于把按钮变成空白块，是"坏了"不是"没配"／空标题的按钮是坏 UI」——**已被老板推翻**：
   现在要的恰恰是"标题空 → 整个入口键不显示"，而不是"给个默认标题顶着"。别再按旧注释改回去。
   ⚠ 三组（客服/群聊/公众号讯）共用这一份逻辑，改口径必须三组一起变，不能只改 gzh。
   后台「清空测试数据」若要保持"全部恢复出厂"的观感，由它自己写显式出厂值
   （见 functions/api/admin/reset.js），不能反过来依赖这里回落。 */
export function fillSettingDefaults(obj) {
  const out = (obj && typeof obj === 'object') ? obj : {};
  for (const k of Object.keys(CONTACT_BUTTON_DEFAULTS)) {
    const def = CONTACT_BUTTON_DEFAULTS[k];
    /* ① 键不存在（或值 undefined）= 老库没这个键 → 兜底出厂值 */
    if (!Object.prototype.hasOwnProperty.call(out, k) || out[k] === undefined) { out[k] = def; continue; }
    /* ② 键存在 → 原样保留；只有 null 归一成空串（null 不是"没有这个键"，是"这行被碰过但没值"） */
    if (out[k] === null) out[k] = '';
  }
  /* ===== v7.12（B-06 写入侧 + L-05 读取侧双保险）：非法枚举值必须在【读取时】回落 =====
     L-05：库内 announcement_mode 是非法值（如 12345）时，后台公告设置下拉 selectedIndex=-1（一片空白），
     此后任何一次公告保存都会把空串写回（"传染"）。写入侧已改成白名单（admin/settings.js），
     这里在读取侧兜底成 'always'——公开 /api/settings、/api/shop/home、后台 GET 三处共用本函数，一处收口。 */
  const MODES = ['always', 'daily', 'session', 'off'];
  if (MODES.indexOf(String(out.announcement_mode == null ? '' : out.announcement_mode)) === -1) {
    out.announcement_mode = 'always';
  }
  /* resource_bind_limit：旧数据可能是空串/非数字/0（B-06 实测 200 落库过）→ 读取时回落 '1'。
     > 100 的历史值不动（只拦新写入），避免把已经在用的极端值悄悄改掉。 */
  {
    const raw = out.resource_bind_limit;
    const n = parseInt(String(raw == null ? '' : raw), 10);
    if (!isFinite(n) || n < 1) out.resource_bind_limit = '1';
  }
  return out;
}

/* 每天/每轮自动化自己就会变的键：绝不进版本串（否则版本天天变 → 全体客户端白重拉全量） */
const VOLATILE_SETTING_KEYS = [
  'last_cleanup_date', 'client_err_cleanup', 'last_global_sweep', 'vitals_cleanup',
  'auto_collect_state', 'auto_collect_lock', 'auto_collect_last',
  /* v7.22（S-21）：存储报告/告警 + 健康检查状态 + 清理断点/游标 —— 全是每日清理/自检自己会改的内部键，
     不进版本串（否则每跑一次清理，后台客户端版本号就变一次 → 白重拉全量）。 */
  'storage_report', 'storage_alert', 'alert_state', 'alert_last',
  'cleanup_progress', 'orphan_sweep_cursor', 'cold_sweep_cursor', 'global_cleanup_cursor',
];

/* djb2 变体：稳定、够短、无依赖。设置值/分类名可能有几千字，绝不能把原值直接拼进版本串。
   v807：导出供 /api/shop/home 算【settings 缓存键指纹】用（同一份哈希，别再各写一个）。 */
export function shortDigest(str) {
  const s = String(str == null ? '' : str);
  let h = 5381;
  for (let i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; }
  return (h >>> 0).toString(36);
}

/* 只留字母数字：版本串要进 URL（?v=），不能带空格/冒号，也不能太长 */
function compactDigits(v) {
  return String(v == null ? '' : v).replace(/[^0-9A-Za-z]/g, '');
}

/* 拼 SQL：字符串字面量只来自本文件写死的键名/列名，不接受外部输入。
   char(1)/char(2) 当分隔符（等价于 \u0001/\u0002，但让 SQL 文本保持纯 ASCII）。
   内层子查询负责排序，外层 GROUP_CONCAT 汇总；分类和设置表都很小，代价可忽略。 */
function buildVersionSql(withThumb, publicOnly) {
  const keyList = publicOnly ? PUBLIC_SETTING_KEYS : VOLATILE_SETTING_KEYS;
  /* v7.41（LG-02）：新增的 err_day_<YYYYMMDD>（/api/error 每日计数）是会随每次上报递增的内部键，
     绝不能进版本串（否则后台每次错误上报都顶翻全员版本号 → 白重拉全量）。公开模式本来只认白名单，天然不含它。 */
  const keyCond = (publicOnly ? 'key IN (' : "key NOT LIKE 'err_day_%' AND key NOT IN (")
    + keyList.map((k) => "'" + String(k).replace(/'/g, "''") + "'").join(',') + ')';
  return `SELECT
         (SELECT COUNT(*) FROM products WHERE deleted_at IS NULL) AS pn,
         (SELECT COALESCE(MAX(updated_at), '') FROM products WHERE deleted_at IS NULL) AS pm,
         (SELECT COUNT(*) FROM categories WHERE deleted_at IS NULL) AS cn,
         (SELECT COALESCE(GROUP_CONCAT(cf, char(1)), '') FROM (
            SELECT id || char(2) || COALESCE(name,'') || char(2) || COALESCE(sort,0) || char(2)
                   || COALESCE(parent_id,0) || char(2) || COALESCE(is_hidden,0) AS cf
            FROM categories WHERE deleted_at IS NULL ORDER BY id
         )) AS cfp,
         (SELECT COALESCE(GROUP_CONCAT(kv, char(1)), '') FROM (
            SELECT key || char(2) || COALESCE(value,'') AS kv FROM settings WHERE ${keyCond} ORDER BY key
         )) AS ssp${withThumb ? `,
         (SELECT COUNT(*) FROM products WHERE deleted_at IS NULL AND thumb_ok = 1) AS pt` : ''}`;
}

async function readVersionRow(env, withThumb, publicOnly) {
  try {
    const row = await env.DB.prepare(buildVersionSql(withThumb, publicOnly)).first();
    if (row) return row;
  } catch (e) { /* 带 pt 的那条挂了（thumb_ok 列还没迁上）→ 下面退回不含 pt 的口径 */ }
  if (withThumb) {
    try {
      const row2 = await env.DB.prepare(buildVersionSql(false, publicOnly)).first();
      if (row2) return row2;
    } catch (e2) { /* 落到兜底 */ }
  }
  return null;
}

/* 返回数据版本串。opts: { publicKeysOnly?: boolean, withThumb?: boolean } */
export async function versionToken(env, opts) {
  const o = opts || {};
  const withThumb = o.withThumb === true;
  const row = await readVersionRow(env, withThumb, o.publicKeysOnly === true);
  if (!row) return 'nb_' + Date.now();
  let out = 'v2p' + (row.pn == null ? 0 : row.pn)
    + '_m' + compactDigits(row.pm)
    + '_c' + (row.cn == null ? 0 : row.cn)
    + '_f' + shortDigest(row.cfp)
    + '_s' + shortDigest(row.ssp);
  if (withThumb) out += '_t' + (row.pt === undefined || row.pt === null ? 'x' : row.pt);
  return out;
}

/* 给调用方拼"版本串 + 自己额外的易变段"用（只有后台首屏需要：它的今日数字跟着 stats 变）。
   统一从这里压成 URL 安全的样子，避免各调用方各写一套清洗。 */
export function versionSuffix(name, value) {
  return '_' + String(name || 'x').replace(/[^0-9A-Za-z]/g, '') + compactDigits(value);
}
