/**
 * GET /s/<code> —— 收藏夹分享链接的落地壳（v7.1）
 *
 * 为什么需要它：分享链接从 `?favcode=XXXX` 改成了干净网址 `/s/XXXX`（微信里好看、也不会被
 * 当成带参数的营销链）。但 `/s/XXXX` 在磁盘上没有对应文件，Pages 会掉进 `[[path]].js`
 * 兜底 → 404 错误页。所以这里给它返回 shop.html 的壳，由前端认 pathname 自己渲染落地视图。
 *
 * 只做四件事：
 *   ① 只放行 GET / HEAD（别的动词 405）
 *   ② **不校验码存不存在**：码是真是假都返回同一张壳 —— 前端要拿到壳才能画出「分享已失效」，
 *      在这里回 404 反而让用户看到一片空白（而且能让人靠状态码枚举"哪些码存在"，没必要给这个口子）
 *   ③ 安全头与 `[[path]].js` 的 HTML_HEADERS 保持逐字一致（页面由函数返回就不吃 _headers 文件）
 *   ④ 原样返回 HTML（不做 SEO 注入：这是分享落地页，内容由前端按码取，服务端不预渲染）
 *
 * 不改 `_redirects`、不改 `[[path]].js`（契约 §3.5）。
 */

/* 与 functions/[[path]].js 的 SECURITY_HEADERS / HTML_HEADERS **必须逐字一致**——
   两处不一致就会出现"从 /s/ 进来的页面少了某条安全头"这种只在分享链路上才有的漏洞。 */
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
  'x-frame-options': 'SAMEORIGIN',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
const HTML_HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache, must-revalidate', ...SECURITY_HEADERS };

/* 码格式：与前端识别 `/^\/s\/([A-Za-z0-9]{6,12})$/` 同一口径。
   不合法也返回壳（见上面 ②），只是不往响应里带任何"这码有效"的信息。 */
const RE_CODE = /^[A-Za-z0-9]{6,12}$/;

/** 兜底壳：连 shop.html 都取不到时，至少让人看懂发生了什么（不再是 404 白屏）。
 *  v7.12（三.5 品牌统一）：标题里的站名由调用方传入（读 settings.shop_name，兜底「万能资源圈」）。 */
function fallbackHtml(shopName) {
  const _n = String(shopName || '').trim() ? String(shopName).trim().slice(0, 20) : '万能资源圈';
  const _safe = _n.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex,follow">'
    + '<link rel="icon" href="/api/brand-icon">'
    /* v7.13：失效页标题统一「品牌名・错误」 */
    + '<title>' + _safe + '・错误</title></head>'
    + '<body style="margin:0;padding:80px 16px;text-align:center;font:16px/1.7 -apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;color:#26323d">'
    + '<h2 style="font-size:20px;margin:0 0 12px">分享已失效</h2>'
    + '<p style="margin:0"><a href="/shop">查看全部资源</a></p></body></html>';
}

/* 读店名（失败兜底「万能资源圈」） */
async function readShopName(env) {
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'shop_name'").first();
    if (r && r.value && String(r.value).trim()) return String(r.value).trim().slice(0, 20);
  } catch (e) { /* 兜底 */ }
  return '万能资源圈';
}

/** 把 shop.html 静态壳里的品牌统一换成 settings.shop_name 那套，并把 robots 改成 noindex,follow。
 *  v7.13：标题换成「品牌名・资源」。
 *  v7.22（A11Y-02）：原来只替了标题 / og:site_name / apple-title 三处，其余仍是旧品牌「万能资源圈」
 *    （description、keywords、og:title、og:description、twitter:title、twitter:description、JSON-LD 的 name）。
 *    现在与 `[[path]].js` 的 `__applyBrand` 同一口径：把静态壳里写死的默认品牌名**整页字面替换**成当前品牌名
 *    （split/join 是字面替换，不走 replace 替换串 → 品牌名里带 `$&` 也不会被展开），标题再统一成「品牌名・资源」。
 *  v7.22（A11Y-06）：分享壳不是搜索入口（无效码也是 200），robots 统一 `noindex,follow`。 */
function applyShareBrand(html, shopName) {
  const name = String(shopName || '').trim() ? String(shopName).trim().slice(0, 20) : '万能资源圈';
  const esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  const escName = esc(name);
  const DEF_NAME = '万能资源圈';
  let out = String(html);
  try {
    /* 整页品牌替换（description / keywords / og:* / twitter:* / JSON-LD name 一并覆盖） */
    if (name !== DEF_NAME) out = out.split(DEF_NAME).join(escName);
    out = out.replace(/<title>[\s\S]*?<\/title>/, function () { return '<title>' + escName + '・资源</title>'; });
    out = out.replace(/(<meta property="og:site_name" content=")[^"]*(")/, function (m, a, b) { return a + escName + b; });
    out = out.replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/, function (m, a, b) { return a + escName + b; });
    /* A11Y-06：分享壳 robots 一律 noindex,follow（HTTP 头里也带 X-Robots-Tag 双保险） */
    out = out.replace(/<meta\s+name=["']robots["']\s+content=["'][^"']*["']\s*\/?>/i,
      function () { return '<meta name="robots" content="noindex,follow">'; });
  } catch (e) { /* 替换失败按原样返回 */ }
  return out;
}

export async function onRequest(context) {
  const { request } = context;
  const method = String((request && request.method) || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(JSON.stringify({ ok: false, msg: '不支持的请求方式' }), {
      status: 405,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'allow': 'GET, HEAD',
      },
    });
  }

  const params = (context && context.params) || {};
  const code = String(params.code == null ? '' : params.code).trim();
  /* code 只用于"要不要多一条诊断头"，不参与任何分支决策（合法与非法走的是同一条返回路径） */
  const validCode = RE_CODE.test(code);

  let html = '';
  try {
    const res = await context.env.ASSETS.fetch(new URL('/shop.html', request.url));
    if (res && res.ok) html = await res.text();
  } catch (e) { html = ''; }

  if (!html) {
    /* 连静态壳都拿不到（部署异常）——仍然 200 + 可见的失效页，别把分享链接变成 404 死链。
       v7.13：失效页标题「品牌名・错误」（读不到就兜底「万能资源圈」，不影响返回）。 */
    const __shopName = await readShopName(context.env);
    return new Response(method === 'HEAD' ? null : fallbackHtml(__shopName), { status: 200, headers: HTML_HEADERS });
  }

  /* v7.13：有效/无效分享码走 shop.html 时，也把静态标题换成「品牌名・资源」
     v7.22：整壳品牌统一 + robots → noindex,follow（A11Y-02 / A11Y-06） */
  html = applyShareBrand(html, await readShopName(context.env));

  const headers = { ...HTML_HEADERS, 'x-robots-tag': 'noindex, follow' }; /* v7.22（A11Y-06）：分享壳不进搜索索引 */
  if (validCode) headers['x-share-code'] = code; /* 只给调试/日志用，不含任何内容信息 */

  return new Response(method === 'HEAD' ? null : html, { status: 200, headers });
}
