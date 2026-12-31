/**
 * GET /api/cron/healthcheck —— 健康自检 + 告警落库（零成本版）
 *
 * 为什么要有它（2026-12-08）：
 *   全仓原来**没有任何告警代码**。故障只能靠人发现：2026-11-12 那次 D1 每日行读额度用尽，
 *   所有接口 500 满屏报错，是老板先看到的。这类故障不会自己好，但至少要「留下证据 +
 *   有人收得到」，而不是等下次再靠运气。
 *
 * 做什么：
 *   ① 自己去敲一次 /api/health（同一个站点，走 Service Binding 之外的普通 fetch）；
 *   ② ready 不是 true，或者请求超时/连不上，就记一次失败；
 *   ③ 连续失败到阈值（默认 2 次）→ 往 client_errors 写一条 kind='custom' 的记录，
 *      msg 以「【告警】」开头 —— 后台【信息中心 → 前端报错】本来就在读这张表，
 *      所以**不用改任何前端代码**，告警会直接出现在老板已经在看的那一页；
 *   ④ 恢复正常时再写一条「已恢复」，避免只有坏消息没有好消息；
 *   ⑤ 全程节流：真检查最多 4 分钟一次，同一故障 30 分钟内不重复写，成本可忽略。
 *
 * 怎么被定时触发：
 *   Cloudflare **Pages 不支持 Cron Triggers**（只有 Workers 有 scheduled 事件），
 *   所以定时由外部免费定时器来做，见 docs/告警配置.md：
 *     · 首选 GitHub Actions 定时任务（本仓库 .github/workflows/watchdog.yml，零成本、零配置）
 *     · 或 UptimeRobot / cron-job.org 打这个 URL
 *     · 或自建一个只有 6 行的 Worker + Cron Trigger 反过来 fetch 这个地址
 *
 * 参数：
 *   ?op=status   只看最近状态和最近 10 条告警，**不做检查**（给人和脚本看；v7.22 起要管理员登录）
 *   ?force=1     立刻检查一次，无视 4 分钟节流（要管理员登录，防止外人刷）
 *
 * 安全（v7.22 · S-25 收口）：
 *   · `op=status` 带最近 10 条告警原文（内部错误文案）→ **必须管理员登录**，否则 401 JSON；
 *     外部定时器只打不带 op 的触发口（它只看 200/ready，不需要原文）。
 *   · 匿名触发（外部免费定时器，没有 cookie）**返回体不打内部文案**：只给 ready / fails / 状态码 +
 *     一句「正常 / 服务异常」；详细 msg 只在管理员登录时返回。
 *   · 可选口令：在 CF 配了环境变量 `CRON_KEY` 时，非管理员触发必须带 `?key=` 或 `X-Cron-Key`；
 *     没配则维持原样（当前线上没有配、外部定时器也就无 cookie 可带）→ 保留公开 GET 触发。
 *   · 公开 GET 只做只读自检 + 节流内的两三次小查询，无法被用来放大攻击；
 *   · 不返回任何密钥、cookie、表内容；
 *   · 响应带 Cache-Control: no-store，避免被 CDN 缓存成假状态。
 */
import { json, getAuthAdmin, bjNow, bjFromMs } from '../../_utils.js';

const STATE_KEY = 'alert_state';       // settings 里的键：上一次检查状态（JSON）
const LAST_KEY = 'alert_last';         // settings 里的键：最近一次告警摘要（给界面读）
const MIN_GAP_MS = 4 * 60 * 1000;      // 两次真检查最短间隔
const FAIL_THRESHOLD = 2;              // 连续失败几次才算“真故障”（避开一次网络抖动）
const ALERT_GAP_MS = 30 * 60 * 1000;   // 同一故障 30 分钟内不重复写
const TIMEOUT_MS = 8000;               // 自检请求超时
const ALERT_PREFIX = '【告警】';        // 后台按这个词搜就能筛出所有告警

/* v7.8：本地 bjNow 定义已删 —— 统一用 `_utils.bjNow()` / `_utils.bjFromMs(ms)`（全站唯一实现） */

async function readSetting(env, key) {
  try {
    const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
    return r && r.value != null ? String(r.value) : '';
  } catch (e) {
    return '';
  }
}

async function writeSetting(env, key, value) {
  try {
    await env.DB.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    ).bind(key, value).run();
    return true;
  } catch (e) {
    return false;
  }
}

async function readState(env) {
  const raw = await readSetting(env, STATE_KEY);
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        return {
          at: Number(o.at) || 0,
          fails: Number(o.fails) || 0,
          ready: o.ready === true,
          err: String(o.err || ''),
          alertAt: Number(o.alertAt) || 0,
          recoveredAt: Number(o.recoveredAt) || 0,
        };
      }
    } catch (e) {
      /* 脏数据按“没记录”处理，不要因为这个 500 */
    }
  }
  return { at: 0, fails: 0, ready: false, err: '', alertAt: 0, recoveredAt: 0 };
}

/** client_errors 是懒建表（全新库第一次收到错误时自建），这里也建一次，保证首次告警写得进去 */
async function ensureTable(env) {
  try {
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
  } catch (e) {
    /* 建不了就算了，下面插入失败也只是没有记录，不影响站点 */
  }
}

/**
 * 写一条告警到 client_errors（同一句话 30 分钟内合并计数，不刷屏）。
 * kind 用 'custom'：后台报错页把它显示成「业务错」，不用改前端就能认；
 * 标题带【告警】前缀是为了在同一个列表里一眼分得出来、也能按词搜。
 */
async function recordAlert(env, msg, stack) {
  await ensureTable(env);
  const text = (ALERT_PREFIX + msg).slice(0, 300);
  try {
    const dup = await env.DB.prepare(
      "SELECT id, cnt FROM client_errors WHERE msg = ? AND last_at >= datetime('now','-30 minutes') ORDER BY id DESC LIMIT 1"
    ).bind(text).first();
    if (dup) {
      await env.DB.prepare("UPDATE client_errors SET cnt = cnt + 1, last_at = datetime('now') WHERE id = ?").bind(dup.id).run();
      return { written: false, merged: true, id: dup.id };
    }
  } catch (e) {
    /* 查询失败就当作没有重复，继续插入 */
  }
  try {
    await env.DB.prepare(
      'INSERT INTO client_errors (kind, msg, stack, page, ua, ip_hash) VALUES (?,?,?,?,?,?)'
    ).bind('custom', text, String(stack || '').slice(0, 2000), '/api/cron/healthcheck', 'healthcheck', 'system').run();
    return { written: true, merged: false };
  } catch (e) {
    return { written: false, merged: false, err: String((e && e.message) || e) };
  }
}

async function recentAlerts(env, limit) {
  try {
    const r = await env.DB.prepare(
      'SELECT id, msg, last_at, cnt FROM client_errors WHERE msg LIKE ? ORDER BY id DESC LIMIT ?'
    ).bind(ALERT_PREFIX + '%', Number(limit) || 10).all();
    return (r && r.results) || [];
  } catch (e) {
    return [];
  }
}

/**
 * 敲一次自己的 /api/health。
 * 用 AbortController 做超时：CF 的 fetch 没有内置超时，一个卡住的请求会把整个自检拖死。
 */
async function checkHealth(origin) {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => {
    try {
      ctrl.abort();
    } catch (e) {
      /* 忽略 */
    }
  }, TIMEOUT_MS);
  try {
    const res = await fetch(origin + '/api/health', {
      method: 'GET',
      headers: { 'Cache-Control': 'no-cache' },
      signal: ctrl.signal,
      /* 别让 CDN 缓存健康结果：缓存过的“ready:true”会让告警永远不触发 */
      cf: { cacheTtl: 0, cacheEverything: false },
    });
    let body = {};
    try {
      body = await res.json();
    } catch (e) {
      body = {};
    }
    const ok = res.ok && body && body.ready === true;
    return {
      ok,
      status: res.status,
      ready: !!(body && body.ready),
      err: ok ? '' : String((body && (body.err || body.msg)) || ('HTTP ' + res.status)).slice(0, 120),
      ms: Date.now() - started,
    };
  } catch (e) {
    const aborted = String((e && e.name) || '') === 'AbortError';
    return {
      ok: false,
      status: 0,
      ready: false,
      err: aborted ? '自检请求超时（' + TIMEOUT_MS + 'ms）' : String((e && e.message) || e).slice(0, 120),
      ms: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 状态查询：只看不做（人肉排查、外部脚本都走这里） */
async function statusOnly(env) {
  const st = await readState(env);
  const last = await readSetting(env, LAST_KEY);
  let lastObj = null;
  try {
    if (last) lastObj = JSON.parse(last);
  } catch (e) {
    lastObj = null;
  }
  return json({
    ok: true,
    op: 'status',
    ready: st.ready,
    fails: st.fails,
    lastCheckAt: st.at ? bjFromMs(st.at) : '',
    lastError: st.err,
    lastAlertAt: st.alertAt ? bjFromMs(st.alertAt) : '',
    last: lastObj,
    recent: await recentAlerts(env, 10),
    threshold: FAIL_THRESHOLD,
    minGapSeconds: Math.round(MIN_GAP_MS / 1000),
  });
}

async function main(context) {
  const { env, request } = context;
  const url = new URL(request.url);

  if (!env || !env.DB) {
    /* 没有数据库绑定：连“记一笔”都做不到，只能如实说 */
    return json({ ok: false, ready: false, msg: '操作异常' }, 503, { 'Cache-Control': 'no-store' });
  }

  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

  /* v7.22（S-25）：先看有没有管理员登录态。getAuthAdmin 在**没有 cookie 时一个查询都不发**
     （外部定时器/匿名调用零成本），所以这里可以无条件取一次，后面按 reveal 决定给不给细节。 */
  const admin = await getAuthAdmin(env, request).catch(() => null);
  const reveal = !!admin;

  if (url.searchParams.get('op') === 'status') {
    /* v7.22（S-25）：状态详情带最近 10 条告警原文（内部错误文案）→ 必须管理员登录。
       外部定时器只打不带 op 的触发口（见 docs/告警配置.md），不走这条；
       后台/人肉排障用的是带 cookie 的浏览器，照常能看。 */
    if (!admin) return json({ ok: false, msg: '请先登录' }, 401, headers);
    const res = await statusOnly(env);
    /* 状态接口也要 no-store，否则外部定时器读到旧状态会误判 */
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }

  const force = url.searchParams.get('force') === '1';
  if (force && !admin) return json({ ok: false, msg: '请先登录' }, 401, headers);

  /* v7.22（S-25）：可选外部口令。配了 `CRON_KEY` 环境变量就要求 `?key=` / `X-Cron-Key` 一致；
     没配（现状）保持公开 GET 触发 —— 外部免费定时器没有 cookie 也没法带密钥。 */
  const cronKey = (env.CRON_KEY == null) ? '' : String(env.CRON_KEY);
  if (cronKey && !admin) {
    const given = String(url.searchParams.get('key') || request.headers.get('X-Cron-Key') || '');
    if (given !== cronKey) return json({ ok: false, msg: '操作受限' }, 401, headers);
  }

  const prev = await readState(env);
  const now = Date.now();

  /* 节流：4 分钟内不重复真检查（返回上次结果，字段一致，外部定时器照样能解析） */
  if (!force && prev.at && now - prev.at < MIN_GAP_MS) {
    return json({
      ok: true,
      ready: prev.ready,
      fails: prev.fails,
      skipped: 'throttle',
      /* 匿名调用不吐内部文案（v7.22 · S-25）：只给「正常 / 服务异常」 */
      msg: reveal
        ? (prev.ready ? '正常（' + Math.round((now - prev.at) / 1000) + ' 秒前刚查过）' : (ALERT_PREFIX + '健康检查异常（' + Math.round((now - prev.at) / 1000) + ' 秒前的结果）：' + (prev.err || '')))
        : (prev.ready ? '正常' : '服务异常'),
      lastAlertAt: prev.alertAt ? bjFromMs(prev.alertAt) : '',
      recorded: false,
    }, 200, headers);
  }

  const r = await checkHealth(url.origin);

  let fails = r.ok ? 0 : prev.fails + 1;
  let alertAt = prev.alertAt;
  let recorded = false;
  let alertMsg = '';

  if (!r.ok) {
    const shouldAlert = fails >= FAIL_THRESHOLD && (!prev.alertAt || now - prev.alertAt >= ALERT_GAP_MS);
    if (shouldAlert) {
      alertMsg = '系统健康检查失败（连续 ' + fails + ' 次）：' + (r.err || '未知原因');
      const w = await recordAlert(env, alertMsg, 'status=' + r.status + ' ready=' + r.ready + ' ms=' + r.ms + ' at=' + bjNow());
      recorded = !!w.written;
      /* 无论是否合并计数，都把“这次已经告过”记下来，避免 30 分钟内反复刷库 */
      alertAt = now;
      await writeSetting(env, LAST_KEY, JSON.stringify({ at: bjNow(), ready: false, fails, err: r.err, msg: ALERT_PREFIX + alertMsg }));
    }
  } else if (prev.fails > 0 && now - prev.recoveredAt > ALERT_GAP_MS) {
    /* 从故障恢复：写一条“已恢复”，否则后台只看到坏消息，不知道好没好 */
    alertMsg = '系统已恢复正常（此前连续失败 ' + prev.fails + ' 次）';
    const w = await recordAlert(env, alertMsg, 'at=' + bjNow());
    recorded = !!w.written;
    prev.recoveredAt = now;
    await writeSetting(env, LAST_KEY, JSON.stringify({ at: bjNow(), ready: true, fails: 0, err: '', msg: ALERT_PREFIX + alertMsg }));
  }

  const next = {
    at: now,
    fails,
    ready: r.ok,
    err: r.err || '',
    alertAt,
    recoveredAt: prev.recoveredAt || 0,
  };
  await writeSetting(env, STATE_KEY, JSON.stringify(next));

  return json({
    ok: true,
    ready: r.ok,
    fails,
    status: r.status,
    ms: r.ms,
    recorded,
    /* v7.22（S-25）：只有管理员登录才回详细 msg（含内部错误文案）；匿名只给「正常 / 服务异常」 */
    msg: reveal
      ? (r.ok
        ? (alertMsg || '正常')
        : (recorded ? (ALERT_PREFIX + alertMsg) : (ALERT_PREFIX + '健康检查失败第 ' + fails + ' 次（未到告警阈值 ' + FAIL_THRESHOLD + '）：' + (r.err || ''))))
      : (r.ok ? '正常' : '服务异常'),
    lastAlertAt: alertAt ? bjFromMs(alertAt) : '',
  }, 200, headers);
}

export async function onRequestGet(context) {
  try {
    return await main(context);
  } catch (e) {
    /* 自检接口自己崩了也不能把 500 甩给外部定时器 —— 如实回一句，让它按“不健康”处理 */
    try { console.error('[healthcheck] 自检接口异常:', String((e && e.message) || e).slice(0, 200)); } catch (eL) {}
    return json({ ok: false, ready: false, msg: '操作异常' }, 500, { 'Cache-Control': 'no-store' });
  }
}

export async function onRequestPost(context) {
  return onRequestGet(context);
}
