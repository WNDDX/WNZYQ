/**
 * GET /rss → 资源订阅源（v439 #110：最新 20 条资源，用户可用阅读器追更新）
 */
import { ensureSoftDelete } from './_utils.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  await ensureSoftDelete(env); /* v440：先迁移软删列 */
  /* v7.22（A11Y-13）：origin 随请求走（原来写死 https://wnzyq.pages.dev）——
     换自定义域名后订阅源里的 <link>/<guid> 立刻跟着变，与 sitemap.xml 同一口径（new URL(request.url).origin）。 */
  let origin = 'https://wnzyq.pages.dev';
  try { origin = new URL(request.url).origin; } catch (eO) { /* 取不到退回默认域名 */ }
  /* v7.12（三.5 品牌统一）：订阅源标题跟 settings.shop_name 走（兜底「万能资源圈」；取设置失败不影响出源） */
  let __shopName = '万能资源圈';
  try {
    const _sn = await env.DB.prepare("SELECT value FROM settings WHERE key = 'shop_name'").first();
    if (_sn && _sn.value && String(_sn.value).trim()) __shopName = String(_sn.value).trim().slice(0, 20);
  } catch (e) { /* 兜底默认品牌名 */ }
  let items = '';
  try {
    const { results } = await env.DB.prepare(
      /* v7.22（A11Y-13）：隐藏过滤改 COALESCE(is_hidden,0) = 0 —— 老数据 is_hidden 为 NULL 时
         原来的 `is_hidden = 0` 会把它排除掉（与 sitemap.xml 的口径不一致）。 */
      "SELECT id, title, \"desc\", updated_at FROM products WHERE deleted_at IS NULL AND is_online = 1 AND COALESCE(is_hidden,0) = 0 ORDER BY id DESC LIMIT 20"
    ).all();
    items = (results || []).map(function (p) {
      const d = new Date((p.updated_at || '').replace(' ', 'T') + 'Z');
      const date = isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
      /* v633：原来每条 <link> 全指向 /shop，订阅里点任何一条都落到列表页第一屏，
         等于订阅源没有入口价值。改成该资源的直达地址（/shop?pid=N，与服务端分享页同一口径）。 */
      const link = origin + '/shop?pid=' + p.id;
      return '<item><title>' + xmlEsc(p.title || ('资源#' + p.id)) + '</title>' +
        '<link>' + xmlEsc(link) + '</link>' +
        '<guid isPermaLink="true">' + xmlEsc(link) + '</guid>' +
        '<description>' + xmlEsc(p.desc || '') + '</description>' +
        '<pubDate>' + date + '</pubDate></item>';
    }).join('');
  } catch (e) { items = ''; }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel>' +
    '<title>' + xmlEsc(__shopName) + ' · 最新资源</title>' +
    '<link>' + origin + '/shop</link>' +
    '<description>' + xmlEsc(__shopName) + ' 最新上架资源订阅</description>' +
    items +
    '</channel></rss>';
  return new Response(xml, {
    status: 200,
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  });
}

function xmlEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* v633：补 HEAD 处理。原来只导出 onRequestGet，HEAD 请求就落到兜底路由，
   实测 HEAD /sitemap.xml 返回的是【首页 HTML + 200】，监控探活/爬虫预检会拿到错的东西。 */
export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
