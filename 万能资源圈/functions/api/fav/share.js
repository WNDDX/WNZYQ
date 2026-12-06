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
 * POST /api/fav/share   body: { ids:[1,2,3], name:"想买的", code:"A7K2M9QC"? }
 *   · 不带 code → 新建一个码
 *   · 带 code 且存在 → 覆盖该码（更新 ids / name / updated_at / expires_at）
 *   · 带 code 但不存在 → 退化为新建（返回新码，客户端保存新码）
 *   → 200 { ok:true, code, name, count, updated_at, expires_at }
 *
 * GET /api/fav/share?code=A7K2M9QC
 *   → 200 { ok:true, code, name, ids:[...], count, updated_at, expires_at }
 *   → 400 格式错 / 404 不存在 / 410 已过期
 *
 * 表：fav_shares(code, ids, name, created_at, updated_at, expires_at)，懒建 + 幂等补列。
 */
import { json, readJSON, rateLimit, genResourceCode } from '../../_utils.js';

const CODE_LEN = 8;               /* 新码长度＝资源解锁码长度（R221 口径） */
const CODE_LEN_LEGACY = 6;        /* v740 及以前发出去的历史码，只判不改 */
const MAX_IDS = 300;
const TTL_DAYS = 30;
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

function __bjNow(offsetDays) {
  const ms = Date.now() + 8 * 3600 * 1000 + (Number(offsetDays) || 0) * 86400 * 1000;
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}
function __genCode() {
  /* v745：直接调资源解锁码那一支（functions/_utils.js · genResourceCode）——8 位、[A-Z0-9]、
     crypto.getRandomValues。出错（crypto 不可用）时返回空串，由调用方的重试循环判失败。 */
  try {
    const c = genResourceCode();
    return String(c || '').trim().toUpperCase();
  } catch (e) {
    console.error('收藏码生成失败（genResourceCode 抛错）:', e && e.message);
    return '';
  }
}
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
function __cleanName(name) {
  let s = String(name == null ? '' : name).replace(/[\r\n\t]/g, ' ').trim().slice(0, 12);
  return s || '收藏夹';
}
async function __purgeExpired(env) {
  try { await env.DB.prepare("DELETE FROM fav_shares WHERE expires_at < datetime('now','+8 hours')").run(); } catch (e) {}
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  if (!rateLimit(request, 'favshare-w', 30)) return json({ ok: false, msg: '操作太频繁，请稍后再试' }, 429);

  const body = await readJSON(request);
  const ids = __cleanIds(body && body.ids);
  const name = __cleanName(body && body.name);
  const wantCode = String((body && body.code) || '').trim().toUpperCase();
  if (!ids.length) return json({ ok: false, msg: '暂无可分享的收藏' }, 400);

  await ensureFavSharesTable(env);
  await __purgeExpired(env);

  const now = __bjNow(0);
  const exp = __bjNow(TTL_DAYS);

  /* 重新分享：带 code 且存在 → 覆盖同一条（订阅者下次打开即新内容）
     v745：8 位新码与 6 位历史码都认（老链接/老客户端重新分享不能失效） */
  if (__isValidCode(wantCode)) {
    const normCode = wantCode.toUpperCase();
    try {
      const exists = await env.DB.prepare('SELECT 1 AS x FROM fav_shares WHERE code = ?').bind(normCode).first();
      if (exists && exists.x) {
        await env.DB.prepare('UPDATE fav_shares SET ids = ?, name = ?, updated_at = ?, expires_at = ? WHERE code = ?')
          .bind(JSON.stringify(ids), name, now, exp, normCode).run();
        return json({ ok: true, code: normCode, name: name, count: ids.length, updated_at: now, expires_at: exp, updated: true });
      }
    } catch (e) { /* 覆盖失败则走新建 */ }
  }

  /* 新建：生成唯一码（撞了重生成）。v745：只生成 8 位。 */
  let code = '';
  for (let i = 0; i < 8; i++) {
    const c = __genCode();
    if (!c || !RE_CODE_NEW.test(c)) continue;
    let dup = false;
    try {
      const r = await env.DB.prepare('SELECT 1 AS x FROM fav_shares WHERE code = ?').bind(c).first();
      dup = !!(r && r.x);
    } catch (e) { dup = false; }
    if (!dup) { code = c; break; }
  }
  if (!code) return json({ ok: false, msg: '生成失败，请重试' }, 500);

  try {
    await env.DB.prepare('INSERT INTO fav_shares (code, ids, name, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(code, JSON.stringify(ids), name, now, now, exp).run();
  } catch (e) {
    console.error('fav_shares 写入失败:', e && e.message);
    return json({ ok: false, msg: '保存失败，请重试' }, 500);
  }
  return json({ ok: true, code: code, name: name, count: ids.length, updated_at: now, expires_at: exp });
}

export async function onRequestGet(context) {
  const { env, request } = context;
  if (!env || !env.DB) return json({ ok: false, msg: '服务暂不可用' }, 503);
  await ensureFavSharesTable(env);

  const url = new URL(request.url);
  const code = String(url.searchParams.get('code') || '').trim().toUpperCase();
  if (!__isValidCode(code)) {
    return json({ ok: false, msg: '收藏码格式不正确' }, 400);
  }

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

  let expired = false;
  try {
    const chk = await env.DB.prepare("SELECT (expires_at < datetime('now','+8 hours')) AS exp FROM fav_shares WHERE code = ?").bind(code).first();
    expired = !!(chk && chk.exp);
  } catch (e) { expired = false; }
  if (expired) {
    try { await env.DB.prepare('DELETE FROM fav_shares WHERE code = ?').bind(code).run(); } catch (e) {}
    return json({ ok: false, msg: '收藏码已过期' }, 410);
  }

  let ids = [];
  try { ids = JSON.parse(row.ids); } catch (e) { ids = []; }
  const clean = __cleanIds(ids);
  return json({
    ok: true,
    code: code,
    name: row.name || '',
    ids: clean,
    count: clean.length,
    updated_at: row.updated_at || row.created_at || '',
    expires_at: row.expires_at,
  });
}
