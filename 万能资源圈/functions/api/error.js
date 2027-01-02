/**
 * POST /api/error —— 前端报错上报（公开接口，访客页面出错时自动发）
 *
 * 为什么需要它：v570 建的门禁只在【我自己跑测试时】能抓 console 报错。
 * 真实访客用的是什么浏览器、点了什么、报了什么错，我这边一片空白——
 * 等老板来说"某个页面打不开"才知道，太晚。这个接口把线上错误收进库，后台可查。
 *
 * 设计取舍（都是有意的，别改成"通用日志接口"）：
 * ① 只收 4 类：js / promise / resource / custom。别的类型一律丢弃，防止被当垃圾桶。
 * ② 同一 msga+页面，30 分钟内合并计数（cnt+1），不无限膨胀——一个坏循环能刷出十万条。
 * ③ 单 IP 每分钟最多收 8 条新记录，超了直接 200 丢弃（不报错，前端是"发了不管"）。
 * ④ 长度全部截断：msg 300 / stack 1500 / page 300。防止有人拿它塞大文件。
 *     v7.22（S-11）：另加**整包上限** `MAX_BODY_BYTES` —— 超大 body 直接 413 拒收（不再读进内存再截字段）。
 * ⑤ 不存完整 UA，只存前 200 字；不存明文 IP，存哈希前 16 位（够定位"同一台设备"，又不留 PII）。
 * ⑥ 失败一律返回 ok:true —— 前端是 sendBeacon，返回 500 只会让浏览器重试。
 */
import { bjToday, json, rateLimit } from '../_utils.js';

const KINDS = ['js', 'promise', 'resource', 'custom'];
const DEDUP_MIN = 30;      // 同一条错误 30 分钟内合并
const RATE_PER_MIN = 8;    // 单 IP 每分钟最多新增
const MAX_BODY_BYTES = 16 * 1024;  // v7.22（S-11）：单次上报体上限（正常一条 1~3KB）
const ERR_DAILY_CAP = 2000; /* v7.41（LG-02）：全站每日新增错误行上限（默认 2000/天，可用 env.ERR_DAILY_CAP 调） */

/* v7.41（LG-02）：全站日增上限 —— 写前把 settings(err_day_<YYYYMMDD>) 原子自增，超过阈值直接丢弃并 warn。
   背景（报告 LG-02）：单条已封顶（16KB/413）＋单 IP 8 条/分，但换 IP / 换 isolate 可持续灌新行（保留 60 天）。
   口径：
     · 只有【真要 INSERT 新行】才计数 —— 30 分钟合并（cnt+1）不新增行，不占配额；
     · 日期按北京时间（bjToday，全站「一天」唯一口径），键 err_day_YYYYMMDD（version SQL 已排除 err_day_% 前缀）；
     · 先 INSERT ... ON CONFLICT DO NOTHING 保证行在，再 UPDATE +1（SQLite 单条 UPDATE 原子），再读值判 n <= cap；
     · 计数器本身失败（库只读/表异常）→ 降级放行（不因计数器挂掉丢真实报错）。 */
async function bumpErrDayCounter(env, cap) {
  const key = 'err_day_' + bjToday().replace(/-/g, '');
  try {
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, '0') ON CONFLICT(key) DO NOTHING").bind(key).run();
    await env.DB.prepare("UPDATE settings SET value = CAST(COALESCE(value,'0') AS INTEGER) + 1 WHERE key = ?").bind(key).run();
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
    const n = Number(row && row.value) || 0;
    return n <= cap;
  } catch (e) { return true; }
}

function cut(s, n) { return String(s == null ? '' : s).slice(0, n); }

/* v7.22（S-11）：有上限地读 JSON —— 先看 content-length，再按文本长度卡一次。
   超限返回 { tooBig:true }，调用方回 413（不再把超大 body 读进内存之后再靠字段截断兜底）。 */
async function readBoundedJson(request, maxBytes) {
  const cl = Number(request.headers.get('content-length') || 0);
  if (isFinite(cl) && cl > maxBytes) return { tooBig: true, data: {} };
  let txt = '';
  try { txt = await request.text(); } catch (e) { return { tooBig: false, data: {} }; }
  if (txt && txt.length > maxBytes) return { tooBig: true, data: {} };
  if (!txt) return { tooBig: false, data: {} };
  try { return { tooBig: false, data: JSON.parse(txt) }; } catch (e) { return { tooBig: false, data: {} }; }
}

/* 轻量哈希：够做【同一台设备】的归类，不做安全用途 */
function hashIp(ip) {
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  const s = String(ip || 'unknown');
  for (let i = 0; i < s.length; i++) {
    h1 = ((h1 ^ s.charCodeAt(i)) * 0x01000193) >>> 0;
    h2 = ((h2 + s.charCodeAt(i) * 31) ^ (h1 >>> 7)) >>> 0;
  }
  return (h1.toString(16) + h2.toString(16)).slice(0, 16);
}

export async function onRequestPost(context) {
  const { env, request } = context;
  try {
    /* v7.12（B-12）：公开写接口挂 IP 级限流（原来只有 DB 内 8 条/分的计数，连发 40 次 0 个 429）。
       超限与其它静默丢弃同口径（返回 ok:true + skipped）—— 前端是 sendBeacon，返 429 只会让它重试。 */
    if (!rateLimit(request, 'clienterr', 60)) return json({ ok: true, skipped: 'rate' });
    const rd = await readBoundedJson(request, MAX_BODY_BYTES);
    if (rd.tooBig) return json({ ok: false, msg: '超出限制' }, 413); /* v7.22（S-11）：超大 body 直接拒 */
    const body = rd.data || {};
    const kind = KINDS.indexOf(body.kind) !== -1 ? body.kind : 'js';
    const msg = cut(body.msg, 300).trim();
    if (!msg) return json({ ok: true, skipped: 'empty' });

    const page = cut(body.page, 300);
    const stack = cut(body.stack, 1500); /* v7.22（S-11）：2000 → 1500（单行体积封顶） */
    const ua = cut(request.headers.get('User-Agent'), 200);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const iph = hashIp(ip);

    /* 建表（幂等）：全新库第一次收到错误时自己建，不依赖 install */
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS client_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_at TEXT NOT NULL DEFAULT (datetime('now')),
      kind TEXT NOT NULL DEFAULT 'js',
      msg TEXT NOT NULL,
      stack TEXT NOT NULL DEFAULT '',
      page TEXT NOT NULL DEFAULT '',
      ua TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      cnt INTEGER NOT NULL DEFAULT 1
    )`).run();
    try { await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_client_errors_last ON client_errors(last_at)").run(); } catch (e) {}

    /* 限流：单 IP 每分钟最多新增 8 条（合并计数不算新增，不受限） */
    try {
      const recent = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM client_errors WHERE ip_hash = ? AND created_at >= datetime('now','-1 minute')"
      ).bind(iph).first();
      if (recent && Number(recent.n) >= RATE_PER_MIN) return json({ ok: true, skipped: 'rate' });
    } catch (e) {}

    /* 合并：同 IP + 同 kind + 同 msg + 同 page，30 分钟内只留一行、cnt+1 */
    try {
      const dup = await env.DB.prepare(
        "SELECT id, cnt FROM client_errors WHERE ip_hash = ? AND kind = ? AND msg = ? AND page = ? AND last_at >= datetime('now','-" + DEDUP_MIN + " minutes') ORDER BY id DESC LIMIT 1"
      ).bind(iph, kind, msg, page).first();
      if (dup) {
        await env.DB.prepare("UPDATE client_errors SET cnt = cnt + 1, last_at = datetime('now') WHERE id = ?").bind(dup.id).run();
        return json({ ok: true, merged: true });
      }
    } catch (e) {}

    /* v7.41（LG-02）：全站日增上限（阈值默认 2000/天，env.ERR_DAILY_CAP 可覆盖）—— 超限直接丢弃并 warn */
    {
      const _capRaw = Number(env && env.ERR_DAILY_CAP);
      const _cap = (isFinite(_capRaw) && _capRaw > 0) ? Math.floor(_capRaw) : ERR_DAILY_CAP;
      const _okCap = await bumpErrDayCounter(env, _cap);
      if (!_okCap) {
        console.warn('[error] 全站今日错误上报已达上限 ' + _cap + '（err_day_* 计数），本条丢弃');
        return json({ ok: true, skipped: 'cap' });
      }
    }

    await env.DB.prepare(
      'INSERT INTO client_errors (kind, msg, stack, page, ua, ip_hash) VALUES (?,?,?,?,?,?)'
    ).bind(kind, msg, stack, page, ua, iph).run();

    return json({ ok: true });
  } catch (e) {
    /* 上报失败绝不影响访客页面 */
    return json({ ok: true, skipped: 'err' });
  }
}

/* 浏览器预检（sendBeacon 用 POST + text/plain，一般不会触发，但兜一层） */
export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}
