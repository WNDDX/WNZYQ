/**
 * 全站接口兜底中间件（v616 / v7.12 扩展）
 *
 * 为什么要有它：
 *   2026-11-12 晚上线上出现【满屏报错】——根因不是页面代码，是 D1 免费额度当天读行数用尽，
 *   所有查询都抛 D1_ERROR，接口统一变 500，前台就变成了"很多报错"。
 *   数据库额度这类故障短时间内修不了（要等次日 UTC 0 点或升级套餐），但用户不该看到一堆 500。
 *
 * 做法：
 *   1. 只接管 /api/*；静态资源、页面一律直通，不增加任何延迟。
 *   2. 捕获下游函数抛出的异常；若判定为【数据库不可用】（额度用尽/连接失败/表损坏），
 *      统一返回 503 + {ok:false, code:'DB_BUSY'}，并带 Retry-After，前端可据此显示一句人话。
 *   3. 其它异常保持原样，避免把真 bug 藏起来。
 *
 * ── v7.12（B-07 / B-08）──────────────────────────────────────────────────────
 *   B-07：线上 `GET /api/nonexistent`、以及对某路由用**不支持的方法**（如 POST /api/health）
 *         在 Pages 上会掉到根级 catch-all `[[path]].js` → 返回 **404 text/html（22.6KB 错误页）**。
 *         前端 `api()` 用 `res.json()` 解析就会抛错，兜底文案变成"网络错误"，排障变难。
 *         这里统一把 /api/* 下的 HTML 404 换成 JSON：`404 {ok:false,msg:'接口不存在'}`。
 *   B-08：`OPTIONS /api/*` 线上是 204 但**没有 Allow**（跨源预检拿不到许可，方向是对的），
 *         本地却是 405。现在统一由这里回：`204 + Allow` + 同源 CORS 头
 *         （**不给跨源 ACAO** —— 与全站 corsHeaders 同口径）。
 *         注：若干路由自带 onRequestOptions（返回 204 但没有 Allow），统一走这里反而更一致。
 *
 * ── v7.12（C7-OPTIONS，QA 第二轮观察）──────────────────────────────────────
 *   现象：`/api/upload`、`/api/admin/products` 的 OPTIONS 回 **405 且无 Allow**；
 *         `global-cleanup` / `vitals` / `error` 是 204 但无 Allow —— 同一个站里三种行为。
 *   口径（此处在**入口**一次定型，不再下发给路由）：
 *     204 + `Allow: GET, POST, PUT, DELETE, HEAD, OPTIONS` + `Cache-Control: no-store`
 *     + `Content-Length: 0`；**不设任何 ACAO / CORS 头**（跨域预检自然拿不到许可，方向不变）。
 *   为什么不带 CORS 头：预检只对跨源有意义，同源不会发 OPTIONS；带 ACAO 等于主动放宽跨域。
 *   ⚠ 本地 dev server（dev/_local_backend/server.mjs）**不跑 middleware**（它只按文件路由打
 *     onRequestGet/Post/...，找不到就 405），所以本地 curl OPTIONS 看到的 405 与线上无关；
 *     本文件的 OPTIONS 分支由 node 直接 import 后模拟 context 验证。
 */
const DB_BUSY_PATTERNS = [
  'exceeded d1',
  'daily row read limit',
  'd1_error',
  'database is locked',
  'no such table',
  'network connection lost',
  'storage operation exceeded',
];

/* v7.12（C7-OPTIONS）：原 `corsHeadersOf()` 已删 —— 它只为 OPTIONS 预检拼同源 ACAO，
   现在预检统一【不带任何 CORS 头】，函数没有第二处调用（留着就是死代码）。 */

function looksLikeDbDown(msg) {
  const s = String(msg || '').toLowerCase();
  return DB_BUSY_PATTERNS.some((p) => s.includes(p));
}

function jsonNotFound() {
  return new Response(JSON.stringify({ ok: false, msg: '接口不存在' }), {
    status: 404,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (!url.pathname.startsWith('/api/')) return context.next();

  /* B-08 / v7.12 C7：统一 OPTIONS 预检 —— 204 + Allow + no-store + Content-Length:0。
     不设任何 CORS/ACAO 头（同源不会预检；跨源预检本来就不该放行）。**不再下发给路由**，
     免得各路由的 onRequestOptions 再各写一套（有的 204 没 Allow、有的 405）。 */
  const method = String((context.request && context.request.method) || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Allow': 'GET, POST, PUT, DELETE, HEAD, OPTIONS',
        'Cache-Control': 'no-store',
        'Content-Length': '0',
      },
    });
  }

  try {
    const res = await context.next();
    /* B-07：/api/* 下任何 HTML 404/405（Pages 兜底包成错误页的情况）→ 统一 JSON 404 */
    try {
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      const isHtml = ctype.indexOf('text/html') === 0;
      if (isHtml && (res.status === 404 || res.status === 405)) return jsonNotFound();
    } catch (e0) { /* 读头失败：按原响应放回 */ }
    /* 下游自己返回的 500 也可能是数据库问题（很多接口 catch 后统一回 500），
       这里读一次 body 判定：命中就换成 503 + 人话提示；不命中就把原响应原样放回。
       注意只能读一次 body，所以读完必须重建 Response。 */
    if (res.status >= 500) {
      let text = '';
      try { text = await res.clone().text(); } catch (e) { text = ''; }
      if (looksLikeDbDown(text)) {
        return jsonBusy();
      }
    }
    return res;
  } catch (e) {
    if (looksLikeDbDown(e && (e.message || e))) return jsonBusy();
    throw e;
  }
}

function jsonBusy() {
  return new Response(
    JSON.stringify({
      ok: false,
      code: 'DB_BUSY',
      msg: '系统维护中，请稍后',
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Retry-After': '600',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    }
  );
}
