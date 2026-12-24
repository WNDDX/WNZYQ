/**
 * functions/api/[[path]].js —— /api/* 未知路径 / 不支持方法的统一 JSON 兜底（v7.12 B-07）
 *
 * 为什么需要：
 *   线上 Cloudflare Pages 对 `GET /api/nonexistent`、以及对某路由用不支持的方法
 *   （如 `POST /api/health`）会掉到根级 catch-all `functions/[[path]].js`，
 *   那里返回的是 `error.html`（404 text/html，22.6KB）。前端 `api()` 用 `res.json()` 解析就会抛错，
 *   兜底文案变成"网络错误"，排障变难。
 *   这里给 /api/ 下一层再兜一道：无论什么方法，一律 JSON 404 `{ok:false,msg:'接口不存在'}`。
 *   与 `_middleware.js` 的 HTML→JSON 转换形成双保险（两者任意一个生效都不会再吐出 HTML）。
 *
 * 注意：更具体的路由（/api/products、/api/admin/* 等）优先命中自己的函数，本文件只收剩下的。
 */
const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function notFound() {
  return new Response(JSON.stringify({ ok: false, msg: '接口不存在' }), { status: 404, headers: HEADERS });
}

export async function onRequest() { return notFound(); }
export async function onRequestGet() { return notFound(); }
export async function onRequestPost() { return notFound(); }
export async function onRequestPut() { return notFound(); }
export async function onRequestPatch() { return notFound(); }
export async function onRequestDelete() { return notFound(); }
export async function onRequestHead() { return new Response(null, { status: 404, headers: HEADERS }); }
export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'GET, POST, PUT, DELETE, HEAD, OPTIONS' } });
}
