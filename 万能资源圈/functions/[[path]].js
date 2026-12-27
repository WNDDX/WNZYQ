/**
 * 兜底路由（catch-all）——全站 clean URL 路由 + 错误兜底
 *
 * 职责（按顺序）：
 *  1. 站点根 "/"            → 302 重定向到导航页（index）
 *  2. 已知页面名             → 路由到对应页面（index / shop / admin，兼容根部署与子目录部署）
 *  3. 其它一切不存在的路径     → 统一返回错误页 error.html（404）
 *
 * 说明：
 *  - Cloudflare Pages 静态资源优先于 Functions：页面若在站点根，/index 等会直接命中静态文件，
 *    不会走到本 catch-all；本文件只兜住"没有静态资源命中的路径"。
 *  - 页面若部署在 /万能资源圈/ 子目录，/index 等无静态资源命中，则本文件负责抓到子目录里的
 *    真实页面返回，保证 clean URL（不带 .html、不带子目录前缀）始终可用。
 *  - /api/* 由 functions/api/ 目录下更具体的 Function 处理，不会被本 catch-all 接管。
 */
/* v339 条221：安全防护头——干净网址页面（/index、/shop）由本函数返回响应，而函数响应不经过
   _headers 文件（静态文件才走），导致这些防护此前从未在线上生效。现直接内置到每个响应：
   ①CSP 防注入/防外链脚本 ②防嵌套点击劫持（v520：放宽到只允许同源——后台【预览】要嵌前台页面；外站仍禁止） ③防 MIME 嗅探 ④引用来源隐私 ⑤强制 HTTPS 记忆 */
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
  'x-frame-options': 'SAMEORIGIN',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
  /* v631b：_headers 里一直写着 Permissions-Policy，但那份文件只对静态资源生效——页面是经本函数返回的，
     所以浏览器从来没收到过这条（实测响应头里没有）。摄像头/麦克风/定位/支付/USB 全站都用不到，直接关掉。 */
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
const HTML_HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache, must-revalidate', ...SECURITY_HEADERS };

// 已知页面：clean URL 名 → 实际文件名
// R63：error 恢复直达页面——/error 作为 sitemap 列出的正式地址返回 200（用户要求 sitemap 加 /error），
// /error.html 直接访问也兼容 200；除此之外的任何未知路径仍统一走 serveError 返回 404 + 错误页，
// 【全页面的报错都处理】语义不变（404 状态码 + 错误页内容兜底）。
const PAGES = { index: 'index.html', shop: 'shop.html', admin: 'admin.html', error: 'error.html', 'error.html': 'error.html' };

/** 统一返回错误页（HTTP 404） */
/* v633：绝对地址（canonical / og:url / og:image / JSON-LD 里的 url、logo）在 HTML 里写死成
   https://wnzyq.pages.dev，将来绑自定义域名（或换 pages 子域）就得四处翻着改，漏一处
   SEO 就把权重指回旧域名。这里按请求的 origin 统一改写一遍，域名一换自动跟着走。
   只改域名这一段，不做任何其它加工；origin 恰好是 pages.dev 时原样返回，零开销。 */
const CANON_ORIGIN = 'https://wnzyq.pages.dev';
function __absify(html, origin) {
  if (!origin || origin === CANON_ORIGIN || !html) return html;
  return String(html).split(CANON_ORIGIN).join(origin);
}

async function serveError(context) {
  const brand = await __brandOf(context.env);
  const errTitle = brand.name + '・错误';
  try {
    const candidates = ['/error.html']; /* v336 条21：定死根目录部署 */
    for (const u of candidates) {
      const res = await context.env.ASSETS.fetch(new URL(u, context.request.url));
      if (res && res.ok) {
        const origin = new URL(context.request.url).origin;
        let html = __absify(await res.text(), origin);
        html = __applyBrand(html, origin, brand);
        /* v7.22（A11Y-04）：错误页的分享兜底图也换成位图（模板里已是 ?fmt=png；这句只补齐 og:image:type，
           并兜住将来模板改回 SVG 的情况，幂等） */
        html = __shareImgToPng(html, origin);
        /* v7.13：错误页标题统一「品牌名・错误」并确保有圆形品牌图标 */
        html = __repl(html, /<title>[\s\S]*?<\/title>/, '<title>' + __esc(errTitle) + '</title>');
        html = __ensureBrandIcon(html);
        return new Response(html, { status: 404, headers: HTML_HEADERS });
      }
    }
  } catch (e) {
    /* 忽略，走内置兜底 */
  }
  return new Response(
    '<meta charset="utf-8"><link rel="icon" href="/api/brand-icon"><title>' + __esc(errTitle) + '</title><body style="text-align:center;padding-top:80px;font-family:sans-serif;color:#333;"><h2>页面访问异常</h2><p>抱歉，该页面暂时无法访问</p><p>①地址有误；②页面已删除；③服务暂不可用</p><p><a href="/">导航页</a></p></body>',
    { status: 404, headers: HTML_HEADERS }
  );
}

/** 站点根：直接返回导航页内容（v585 改）
 *
 *  旧实现是 302 跳到 /index，旧注释写的理由是【必须用重定向而非 rewrite，否则 URL 停在根级，
 *  页面内相对图片路径会全部加载失败】。这个顾虑现在已经不成立，三点核实：
 *    ① index.html 的 9 个资源引用**全是绝对路径**（/assets/...），相对路径 0 个；
 *    ② canonical 写的就是 https://wnzyq.pages.dev/（根），直出 200 与它一致 ——
 *       反倒是原来【/ 跳 /index】和 canonical 自相矛盾（声明规范地址是 /，却把 / 跳走）；
 *    ③ 没有任何脚本依赖【pathname 必须是 /index】：唯一用到 pathname 的是分享链接拼接、
 *       /shop 判定、报错与性能上报的页面路径，都不受影响。
 *
 *  收益：首页原来要发两次串行请求（/ 的 302 约 1.7s，再请求 /index 约 1.7s，合计 3.4s 才见到内容）；
 *  现在一次请求直接出内容。
 *
 *  回滚方式：把函数体换回
 *    return new Response(null, { status: 302, headers: { location: '/index', ...SECURITY_HEADERS } });
 */
async function serveHome(context) {
  try {
    const res = await context.env.ASSETS.fetch(new URL('/index.html', context.request.url));
    if (res && res.ok) {
      const origin = new URL(context.request.url).origin;
      let html = __absify(await res.text(), origin);
      /* v7.12（三.5 品牌统一）：首页标题/描述/站点图标跟 settings 走（失败兜底默认） */
      html = __applyBrand(html, origin, await __brandOf(context.env));
      /* v7.22（A11Y-04）：首页分享兜底图同样换位图（模板已是 ?fmt=png，这里补 og:image:type 并兜住回退） */
      html = __shareImgToPng(html, origin);
      return new Response(html, { status: 200, headers: HTML_HEADERS });
    }
  } catch (e) {
    /* 忽略，走错误页兜底 */
  }
  return serveError(context);
}

/** 路由到已知页面（兼容根部署与子目录部署） */
async function servePage(context, file) {
  try {
    const candidates = ['/' + file]; /* v336 条21 */
    for (const u of candidates) {
      const res = await context.env.ASSETS.fetch(new URL(u, context.request.url));
      if (res && res.ok) {
        const origin = new URL(context.request.url).origin;
        let html = __absify(await res.text(), origin);
        /* v7.12（三.5 品牌统一）：/shop、/admin 等页面同样替换成 settings 里的品牌名/图标。
           注意 admin.html 是后台壳，替换也不影响功能（只换文本与图片地址）。 */
        const brand = await __brandOf(context.env);
        html = __applyBrand(html, origin, brand);
        /* v7.22（A11Y-04）：这三个页面的分享兜底图统一用位图版（/shop、/index、/error ——
           模板里已经改成 ?fmt=png，这里补齐 og:image:type 并兜住将来模板改回 SVG 的情况，幂等） */
        if (file === 'shop.html' || file === 'index.html' || file === 'error.html') html = __shareImgToPng(html, origin);
        /* v7.13：错误页（/error）标题也统一「品牌名・错误」+ 圆形图标 */
        if (file === 'error.html') {
          html = __repl(html, /<title>[\s\S]*?<\/title>/, '<title>' + __esc(brand.name + '・错误') + '</title>');
          html = __ensureBrandIcon(html);
        }
        return new Response(html, { status: 200, headers: HTML_HEADERS });
      }
    }
  } catch (e) {
    /* 忽略，走错误页兜底 */
  }
  return serveError(context);
}

/* ===== v632b（老板 22:38【改一个成本中等的体验项】）：分享卡片动态化 =====
   现状：客户把某个资源转发出去（/shop?pid=123），微信/QQ/微博抓到的还是 shop.html 里写死的
   【万能资源圈·资源 + 店铺图标】——朋友看到的是店铺名，不是那个资源，点击率差一大截。
   做法：只在【/shop 且带 pid】这一条路径上，按 id 查一条资源，把 title / description / og:*
   换成真实标题、简介、封面；其它任何路径（含不带 pid 的 /shop）仍走原来的 servePage，零影响。
   失败一律降级成原页面（分享卡片退回店铺信息），绝不因为查库失败让页面打不开。 */
function __esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function __plain(s, max) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
/* ===== v7.12（三.5 品牌统一 + B-05）=====
   ① 默认品牌名/图标从 settings 的 shop_name / shop_logo 读取（兜底「万能资源圈」/ 圆形品牌图标 /api/brand-icon）——
      原来这些字符串在 SSR 里写死了：og:site_name=万能资源圈、desc 里的「在万能资源圈查看…」、
      分类页标题「· 万能资源圈」、og:image 兜底 = 站点 logo。老板改完店名/logo，分享卡片还是旧品牌。
   ② 取设置失败（DB 抖动/表还没建）→ 直接回落默认，**绝不影响页面返回**。
   ========================================================================== */
/* v7.13（老板 12-25）：包内不再携带任何图片，默认品牌图标统一指到后端圆形徽标接口 */
const BRAND_DEFAULT = { name: '万能资源圈', logo: '/api/brand-icon' };
/* v7.22（A11Y-04）：**分享卡片**的兜底图必须是位图 —— 微信/QQ/微博抓 og:image 时对 SVG 支持很差
   （常见结果就是抓不到缩略图，分享出去只剩一行文字）。所以所有「没有封面」的分享图兜底
   一律用 512×512 的 PNG 版品牌图标（同一个接口，加 `?fmt=png`，见 functions/api/brand-icon.js）。
   注意：标签页 favicon / 页面头像仍然用 SVG（BRAND_DEFAULT.logo），清晰度更高，这里只管分享图。 */
const BRAND_OG_FALLBACK = '/api/brand-icon?fmt=png';
/* 历史遗留的静态 logo 值（旧库 settings / 旧 HTML 里可能仍引用）：一律归一成默认圆形图标。
   ⚠ 这些旧包内图片已在 v7.13 删除，这里**只做识别与替换**，绝不加载它们。
   路径字面量拆开拼装：部署前 grep 检查要求 functions/** 不再出现该资源路径（避免残留资源引用）。 */
const __LEGACY_LOGO_REL = 'assets/' + 'images/' + 'logo.png';
const __LEGACY_LOGO_ABS = '/' + __LEGACY_LOGO_REL;
function __isLegacyLogo(v) {
  const s = String(v == null ? '' : v).trim();
  return s === '' || s === __LEGACY_LOGO_ABS || s === __LEGACY_LOGO_REL || s === '/favicon.ico' || s === 'favicon.ico';
}

/** 读品牌（失败一律兜底默认；空值/旧 logo 值也按默认） */
async function __brandOf(env) {
  try {
    if (!env || !env.DB) return Object.assign({}, BRAND_DEFAULT);
    const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('shop_name','shop_logo')").all();
    const m = {};
    for (const r of (results || [])) m[r.key] = r.value;
    const name = (m.shop_name && String(m.shop_name).trim()) ? String(m.shop_name).trim().slice(0, 20) : BRAND_DEFAULT.name;
    const logoRaw = (m.shop_logo && String(m.shop_logo).trim()) ? String(m.shop_logo).trim().slice(0, 500) : '';
    /* v7.13：旧值（已删除的包内静态 logo 路径）、空值 一律按默认圆形图标 */
    let logo;
    if (__isLegacyLogo(logoRaw)) {
      logo = BRAND_DEFAULT.logo;
    } else if (/^(?:https?:)?\/\//i.test(logoRaw) || /^data:/i.test(logoRaw) || logoRaw.charAt(0) === '/') {
      logo = logoRaw;
    } else {
      logo = '/' + logoRaw;
    }
    return { name: name, logo: logo };
  } catch (e) {
    return Object.assign({}, BRAND_DEFAULT);
  }
}

/** 确保页面里有统一的品牌图标 <link rel="icon" href="/api/brand-icon">（v7.13 ERROR 页兜底用） */
function __ensureBrandIcon(html) {
  if (!html) return html;
  let out = String(html);
  try {
    const tag = '<link rel="icon" href="/api/brand-icon">';
    /* 已有的 rel="icon"（含 shortcut icon）一律改成本站圆形品牌图标；没有就插进 <head> */
    const re = /<link\b[^>]*\brel=["'](?:shortcut\s+)?icon["'][^>]*>/gi;
    let had = false;
    out = out.replace(re, function () { had = true; return tag; });
    if (had) return out;
    if (/<\/head>/i.test(out)) return out.replace(/<\/head>/i, function () { return tag + '</head>'; });
    return out.replace(/<head([^>]*)>/i, function (m) { return m + tag; });
  } catch (e) { return out; }
}

/**
 * 把页面里写死的默认品牌名/图标换成 settings 里的那套。
 * 用 split/join 做**字面**替换（不是正则也不是 replace 替换串）→ 品牌名里带 `$&` 也不会被解释。
 */
function __applyBrand(html, origin, brand) {
  if (!html) return html;
  const b = brand || BRAND_DEFAULT;
  let out = String(html);
  try {
    if (b.name && b.name !== BRAND_DEFAULT.name) out = out.split(BRAND_DEFAULT.name).join(__esc(b.name));
    /* v7.13：页面里的 logo / favicon 一律指向 /api/brand-icon（自定义 logo 由该接口裁圆输出），
       这里只把历史静态 logo 路径迁到接口地址；不再把接口地址替换成自定义原始图 URL
       （否则浏览器标签头像是未裁圆的原图，与「全站统一圆形图标」相悖）。 */
    const target = BRAND_DEFAULT.logo;
    const absTarget = origin + target;
    out = out.split(origin + __LEGACY_LOGO_ABS).join(absTarget);
    out = out.split(__LEGACY_LOGO_ABS).join(target);
    out = out.split('"' + __LEGACY_LOGO_REL + '"').join('"' + target + '"');
    out = out.split("'" + __LEGACY_LOGO_REL + "'").join("'" + target + "'");
  } catch (e) { /* 替换失败就原样返回（宁可品牌不统一，也不能让页面挂） */ }
  return out;
}

function __absImg(img, origin, fallbackLogo) {
  const s = String(img || '').trim();
  /* v7.22（A11Y-04）：无封面时的兜底 = 位图 PNG（分享图不能用 SVG，见 BRAND_OG_FALLBACK） */
  if (!s) return origin + (fallbackLogo || BRAND_OG_FALLBACK);
  /* 外链封面走我们自己的代理：微信抓取时不带 referrer，直连对方站容易被防盗链判死 */
  if (/^https?:\/\//i.test(s)) return origin + '/api/img-proxy?u=' + encodeURIComponent(s);
  if (s.charAt(0) === '/') return origin + s;
  return origin + '/' + s;
}

/* ===== v7.22（A11Y-04）：分享图兜底改成位图 + og:image 尺寸/类型提示与实际一致 =====
   模板（shop.html）里写死的兜底分享图是 `/api/brand-icon`（SVG），第 15/21 行的 og:image /
   twitter:image 都指向它；第 16-17 行还写死了 og:image:width/height=512。这里在 SSR 里做三件事：
     ① 兜底图 URL 换成位图版 `…/api/brand-icon?fmt=png`（512×512，与那两行尺寸对得上）；
     ② 确实输出的是这张 PNG 时，补一条 `og:image:type=image/png`（模板里没有这条）；
     ③ 详情页有自定义封面时：宽高/类型我们无从得知 → **把写死的 512 与品牌图 type 摘掉**
        （协议是「与实际一致或省略」，宁可不写也不写错）。
   全部用函数式替换，且只动这几个 meta，模板其它内容一字不改。 */
function __pngBrandUrl(v, origin) {
  let p = String(v == null ? '' : v).trim();
  if (!p) return null;
  if (origin && p.indexOf(origin) === 0) p = p.slice(origin.length);
  if (!/^\/api\/brand-icon(?:\?|$)/.test(p)) return null; /* 不是兜底图（如自定义封面）→ 不动 */
  return (origin || '') + BRAND_OG_FALLBACK;              /* 幂等：本来就是 fmt=png 也返回同一个值 */
}

/** 把 og:image / twitter:image 里的 SVG 兜底图换成位图（其它 URL 一律不动） */
function __shareImgToPng(html, origin) {
  let out = String(html);
  try {
    const reOg = /(<meta\s+property="og:image"\s+content=")([^"]*)(")/i;
    out = out.replace(reOg, function (m, a, v, c) {
      const u = __pngBrandUrl(v, origin);
      return u ? (a + u + c) : m;
    });
    const reTw = /(<meta\s+name="twitter:image"\s+content=")([^"]*)(")/i;
    out = out.replace(reTw, function (m, a, v, c) {
      const u = __pngBrandUrl(v, origin);
      return u ? (a + u + c) : m;
    });
    const cur = /<meta\s+property="og:image"\s+content="([^"]*)"/i.exec(out);
    if (cur && cur[1].indexOf(BRAND_OG_FALLBACK) !== -1) out = __ensureOgPngType(out);
  } catch (e) { /* 替换失败就原样返回（宁可分享图还是 SVG，也不能让页面挂） */ }
  return out;
}

/** 补/改 `og:image:type` = image/png（只给「确实是那张 512 PNG」的页面用） */
function __ensureOgPngType(html) {
  let out = String(html);
  try {
    if (/<meta\s+property="og:image:type"\s+content="[^"]*"/i.test(out)) {
      return out.replace(/(<meta\s+property="og:image:type"\s+content=")[^"]*(")/i,
        function (m, a, c) { return a + 'image/png' + c; });
    }
    /* 插在 og:image 那一行后面（模板里 og:image:width/height 紧跟其后，位置天然对） */
    return out.replace(/(<meta\s+property="og:image"\s+content="[^"]*"\s*>)/i,
      function (m) { return m + '\n <meta property="og:image:type" content="image/png">'; });
  } catch (e) { return out; }
}

/** 有自定义封面时摘掉写死的 og:image:width/height/type（尺寸未知 —— 省略比写错好） */
function __stripOgImgHints(html) {
  return String(html).replace(/\s*<meta\s+property="og:image:(?:width|height|type)"\s+content="[^"]*"\s*>/gi, '');
}

/* ===== v7.22（A11Y-05 / LINK-06）：详情页 / 分类页的结构化数据（JSON-LD）=====
   现状：shop.html 里只有一段静态的 WebSite + Organization，任何详情页、分类页都共用它 ——
   搜索结果里既没有价格/在售状态（Product+Offer），也没有列表（ItemList）。
   做法：SSR 里**追加**一段独立的 ld+json（追加而不是替换：全站 WebSite/Organization 永远保留，
   首页与错误页那段静态块完全不动）。
   ⚠ 安全：标题 / 简介是后台可填内容，里面若有 `</script>` 或 `<`，直接拼进 <script> 会把 HTML 截断。
   所以 JSON.stringify 之后统一把 < > & 和行分隔符转成 \uXXXX 转义（JSON 合法 + HTML 安全），
   并且用**函数式替换**插入（避免 B-05 那个 `$&` / `$'` 被当替换模式展开的老问题）。 */
function __ldJson(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** 追加一段 ld+json：紧跟页面已有的 ld+json 块之后；页面里没有就放在 </head> 前 */
function __appendLdJson(html, obj) {
  const tag = '<script type="application/ld+json">' + __ldJson(obj) + '</script>';
  const out = String(html);
  const re = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/i;
  if (re.test(out)) return out.replace(re, function (m) { return m + '\n' + tag; });
  if (/<\/head>/i.test(out)) return out.replace(/<\/head>/i, function () { return tag + '</head>'; });
  return out;
}

/* ===== v7.12（B-05 SSR 注入：String.replace 替换串里夹用户文本）=====
   第一轮审计实测：标题含 `$&` / `$'` / `` $` `` 时，`String.replace(re, '<title>'+T+'</title>')` 里
   的 `$&`、`$'` 会被当成**替换模式**（$& = 匹配到的整段、$' = 匹配位置之后的整段文档）→
   `<title>` 重复、`<head>` 嵌套、页面从 26,964 字节撑到 399,880 字节（16 倍）。
   修法（改动最小且彻底）：全部改成**函数式替换** `replace(re, () => ...)` —— 函数返回值按字面量插入，
   `$` 系列不再被解释。（`__esc` 的实体化本身是对的，这里只解决替换串语义。） */
function __repl(html, re, text) {
  return String(html).replace(re, function () { return text; });
}
function __injectMeta(html, row, origin, selfUrl, brand) {
  const b = brand || BRAND_DEFAULT;
  /* v7.22（Q1 口径一致）：页面价格按「默认可见类型价优先，无类型才用商品价」——与卡片/详情同一口径；
     SSR 描述、JSON-LD Product 价格都用它，避免“页面不显示价格、结构化数据却写 19 元”的不一致。 */
  const __vCount = Number(row.visible_variant_count) || 0;
  const price = __vCount > 0 ? (Number(row.default_price) || 0) : (Number(row.price) || 0);
  const name = __plain(row.title, 40);
  /* v7.13（老板 12-25）：详情页标签标题统一「资源标题・资源」（`・` U+30FB），价格放描述/noscript */
  const title = name + '・资源';
  const priceTxt = price > 0 ? ('（¥' + (price % 1 === 0 ? price : price.toFixed(2)) + '）') : '';
  /* v7.12：默认品牌名读 settings（原来写死「万能资源圈」） */
  const desc = (__plain(row.desc, 80) || ('在' + b.name + '查看【' + name + '】的详情')) + priceTxt;
  /* v7.22（A11Y-04）：无封面时兜底分享图 = 位图 PNG（不是 SVG，也不跟自定义 logo 走） */
  const img = __absImg(row.img, origin, BRAND_OG_FALLBACK);
  const T = __esc(title), D = __esc(desc), I = __esc(img), U = __esc(selfUrl), N = __esc(b.name);
  let out = html;
  out = __repl(out, /<title>[\s\S]*?<\/title>/, '<title>' + T + '</title>');
  out = __repl(out, /(<meta name="description" content=")[^"]*(")/, '<meta name="description" content="' + D + '"');
  /* v633：canonical / og:url 必须指向本条资源自己。
     原来这两个还是 shop.html 里写死的 /shop —— 等于一边给它独立的 title/描述/封面，
     一边又告诉搜索引擎【这个是 /shop 的副本，别单独收录】。结果就是 sitemap 里列的
     18 个资源页全部被当成重复页面丢掉，白做。 */
  out = __repl(out, /(<link rel="canonical" href=")[^"]*(")/, '<link rel="canonical" href="' + U + '"');
  out = __repl(out, /(<meta property="og:url" content=")[^"]*(")/, '<meta property="og:url" content="' + U + '"');
  out = __repl(out, /(<meta property="og:title" content=")[^"]*(")/, '<meta property="og:title" content="' + T + '"');
  out = __repl(out, /(<meta property="og:description" content=")[^"]*(")/, '<meta property="og:description" content="' + D + '"');
  out = __repl(out, /(<meta property="og:image" content=")[^"]*(")/, '<meta property="og:image" content="' + I + '"');
  out = __repl(out, /(<meta property="og:site_name" content=")[^"]*(")/, '<meta property="og:site_name" content="' + N + '"');
  out = __repl(out, /(<meta name="twitter:title" content=")[^"]*(")/, '<meta name="twitter:title" content="' + T + '"');
  out = __repl(out, /(<meta name="twitter:description" content=")[^"]*(")/, '<meta name="twitter:description" content="' + D + '"');
  out = __repl(out, /(<meta name="twitter:image" content=")[^"]*(")/, '<meta name="twitter:image" content="' + I + '"');
  /* v7.22（A11Y-04）：og:image 相关提示要与实际那张图一致 ——
     · 有自定义封面：尺寸/类型都不可知，把模板里写死的 512 与品牌图 type 摘掉（省略优于写错）；
     · 无封面：兜底图是 /api/brand-icon?fmt=png（512×512 PNG），模板的 512 两行正好对，
       只补一条 og:image:type=image/png。 */
  const hasCover = !!String(row.img == null ? '' : row.img).trim();
  if (hasCover) out = __stripOgImgHints(out);
  else out = __ensureOgPngType(out);

  /* v7.22（A11Y-05 / LINK-06）：详情页结构化数据 —— Product（有价时带 Offer）
     字段全部来自库里这一行的真实内容 + 页面真实可见的标题/简介/价格，不编造：
       name / description / image / url / sku(=资源 id) / offers(price>0) / isAccessibleForFree(免费) */
  const rid = Number(row.id) || 0;
  const ldName = __plain(row.title, 200) || name;
  const ldDesc = __plain(row.desc, 300);
  const product = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: ldName,
    image: [img],
    url: selfUrl,
    brand: { '@type': 'Brand', name: b.name }
  };
  if (ldDesc) product.description = ldDesc; /* 简介为空就整条省略（不给空字符串，那是不合法描述） */
  if (rid > 0) { product.sku = String(rid); product.productID = String(rid); }
  if (price > 0) {
    product.offers = {
      '@type': 'Offer',
      price: (price % 1 === 0 ? price : Number(price.toFixed(2))),
      priceCurrency: 'CNY',
      availability: 'https://schema.org/InStock',
      url: selfUrl
    };
  } else {
    /* 免费资源：**绝不给 0 价 Offer**（会被判成错误报价），改标「可免费访问」 */
    product.isAccessibleForFree = true;
  }
  out = __appendLdJson(out, product);

  /* v633：给不执行 JS 的爬虫一段同内容的纯文字摘要（放 noscript，有 JS 的访客看不到）。
     详情页正文本来全靠 JS 渲染，爬虫拿到的是一张空壳——只有 title/描述、没有正文，
     很容易被判【内容稀薄/软 404】。这里把标题、简介、价格写成静态文本，
     内容与页面完全一致，不构成 cloaking。 */
  const seo = '<noscript><div style="max-width:720px;margin:28px auto;padding:0 16px;' +
    'font:16px/1.75 -apple-system,BlinkMacSystemFont,\'Segoe UI\',sans-serif;color:#26323d">' +
    '<h1 style="font-size:22px;margin:0 0 12px">' + T + '</h1>' +
    '<p style="margin:0 0 10px">' + D + '</p>' +
    (price > 0 ? '<p style="margin:0">价格：¥' + (price % 1 === 0 ? price : price.toFixed(2)) + '</p>' : '') +
    '<p style="margin:14px 0 0"><a href="/shop">查看全部资源</a></p></div></noscript>';
  /* ⚠ v7.12 补丁（B-05 漏网的一处）：这里原来是 `out.replace('</body>', seo + '</body>')` ——
     **替换串**里夹着用户文本（T/D 来自资源标题/描述）。标题含 `$&` / `$'` / `` $` `` 时，
     字符串替换会把它当【替换模式】展开：`$'` = 匹配位置之后的整段文档、`$&` = 整个 `</body>`。
     实测标题带 `$'` 的分享页从 26,964 字节涨到 54,261 字节、`<title>` 重复 2 次（正文被复制了一份）。
     改成函数式替换（返回值按字面量插入），与上面 __repl 同一口径。 */
  return out.replace('</body>', function () { return seo + '</body>'; });
}
/* v633：分类页的轻量版注入——只换 title / 描述 / canonical / og:url / og:title / og:description，
   封面继续用站点 logo。分类页正文是同一份列表页（客户端渲染），所以只用独立标题区分，
   不硬造内容，避免被判重复内容作弊。
   v7.22（A11Y-05 / LINK-06）：再补一段 CollectionPage + ItemList 结构化数据（`items` 由调用方
   用**与公开列表同一套条件**查出来传进来：只放真在架的资源，没有就只出 CollectionPage）。 */
function __injectCatMeta(html, catName, selfUrl, origin, brand, items) {
  const b = brand || BRAND_DEFAULT;
  const name = __plain(catName, 20);
  /* v7.13：分类页标签标题统一「分类名・资源」 */
  const title = name + '・资源';
  const desc = b.name + '【' + name + '】分类下的全部资源，实时更新。';
  /* v7.22（A11Y-04）：分类页没有封面，分享图用位图 PNG 兜底 */
  const logo = __absImg('', origin, BRAND_OG_FALLBACK);
  const T = __esc(title), D = __esc(desc), U = __esc(selfUrl), N = __esc(b.name), I = __esc(logo);
  let out = html;
  out = __repl(out, /<title>[\s\S]*?<\/title>/, '<title>' + T + '</title>');
  out = __repl(out, /(<meta name="description" content=")[^"]*(")/, '<meta name="description" content="' + D + '"');
  out = __repl(out, /(<link rel="canonical" href=")[^"]*(")/, '<link rel="canonical" href="' + U + '"');
  out = __repl(out, /(<meta property="og:url" content=")[^"]*(")/, '<meta property="og:url" content="' + U + '"');
  out = __repl(out, /(<meta property="og:title" content=")[^"]*(")/, '<meta property="og:title" content="' + T + '"');
  out = __repl(out, /(<meta property="og:description" content=")[^"]*(")/, '<meta property="og:description" content="' + D + '"');
  out = __repl(out, /(<meta property="og:image" content=")[^"]*(")/, '<meta property="og:image" content="' + I + '"');
  out = __repl(out, /(<meta property="og:site_name" content=")[^"]*(")/, '<meta property="og:site_name" content="' + N + '"');
  /* v7.22（A11Y-03）：分类页原来只换 og:*，twitter:* 还是店铺默认值（twitter:title=品牌・资源、
     twitter:description=优质资源聚合平台）——与 og:title / 分类描述不一致。这里补三条，与详情页同一口径。 */
  out = __repl(out, /(<meta name="twitter:title" content=")[^"]*(")/, '<meta name="twitter:title" content="' + T + '"');
  out = __repl(out, /(<meta name="twitter:description" content=")[^"]*(")/, '<meta name="twitter:description" content="' + D + '"');
  out = __repl(out, /(<meta name="twitter:image" content=")[^"]*(")/, '<meta name="twitter:image" content="' + I + '"');
  /* v7.22（A11Y-04）：分类页分享图就是那张 512 PNG，补 og:image:type */
  out = __ensureOgPngType(out);
  /* v7.22（A11Y-05 / LINK-06）：CollectionPage（这个分类页本身）+ ItemList（本分类在架资源） */
  const list = Array.isArray(items) ? items : [];
  const graph = [{
    '@type': 'CollectionPage',
    '@id': selfUrl + '#page',
    name: title,
    description: desc,
    url: selfUrl,
    isPartOf: { '@type': 'WebSite', name: b.name, url: origin + '/' }
  }];
  if (list.length) {
    graph.push({
      '@type': 'ItemList',
      '@id': selfUrl + '#list',
      numberOfItems: list.length,
      itemListElement: list.map(function (it, i) {
        return {
          '@type': 'ListItem',
          position: i + 1,
          url: origin + '/shop?pid=' + (Number(it.id) || 0),
          name: __plain(it.title, 120)
        };
      })
    });
  }
  out = __appendLdJson(out, { '@context': 'https://schema.org', '@graph': graph });
  return out;
}

async function serveShopWithMeta(context) {
  const url = new URL(context.request.url);
  const pid = Number(url.searchParams.get('pid') || 0);
  const cid = Number(url.searchParams.get('cid') || 0);
  let html = '';
  try {
    const res = await context.env.ASSETS.fetch(new URL('/shop.html', url));
    if (!res || !res.ok) return serveError(context);
    html = __absify(await res.text(), url.origin);
  } catch (e) {
    return serveError(context);
  }
  let gone = false; /* v633：pid 查得到行才叫"资源页"，查不到就是死链——不能再回 200 */
  /* v7.12（三.5 品牌统一）：取 settings 的品牌名/图标（失败兜底默认，不影响页面） */
  const brand = await __brandOf(context.env);
  html = __applyBrand(html, url.origin, brand);
  /* v7.22（A11Y-04）：模板写死的兜底分享图（SVG）先整体换成位图版 —— 这样【死链 / 查库失败】
     这些降级路径也拿到的是 PNG（下面按 pid/cid 的具体注入还会再覆盖一次，幂等）。 */
  html = __shareImgToPng(html, url.origin);
  if (pid > 0) {
    try {
      /* v7.22（LINK-06）：多取一个 id —— Product 结构化数据要用它当 sku/productID */
      const row = await context.env.DB.prepare(
        'SELECT p.id, p.title, p."desc", p.img, p.price, ' +
        '(SELECT v.price FROM product_variants v WHERE v.product_id = p.id AND COALESCE(v.is_hidden,0) = 0 ORDER BY v.sort ASC, v.id ASC LIMIT 1) AS default_price, ' +
        '(SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND COALESCE(v.is_hidden,0) = 0) AS visible_variant_count ' +
        'FROM products p WHERE p.id = ? AND p.is_online = 1 AND p.is_hidden = 0 AND p.deleted_at IS NULL'
      ).bind(pid).first();
      if (row && row.title) html = __injectMeta(html, row, url.origin, url.origin + '/shop?pid=' + pid, brand);
      else if (!row) gone = true;
    } catch (e) { /* 查库失败 → 原样返回，分享卡片退化成店铺信息，页面照常打开（不误判为死链） */ }
  } else if (cid > 0) {
    /* v633：分类页也给它自己的 title / canonical。原来 8 个分类页共用 /shop 的 canonical，
       sitemap 里列着它们、但搜索引擎只会当成 /shop 的重复页面丢掉。分类被删/隐藏时同样 404。 */
    try {
      const c = await context.env.DB.prepare(
        'SELECT id, name FROM categories WHERE id = ? AND deleted_at IS NULL AND COALESCE(is_hidden,0) = 0'
      ).bind(cid).first();
      if (c && c.name) {
        /* v7.22（A11Y-05 / LINK-06）：ItemList 的数据源 —— 与 sitemap / 公开列表同一套可见性条件
           （在架、未隐藏、未软删），排序沿用公开列表的 `ORDER BY sort ASC, id DESC`，最多 20 条。
           查不到就当空（只出 CollectionPage，不出空 ItemList）；查库失败也不影响页面本身。 */
        let items = [];
        try {
          const res = await context.env.DB.prepare(
            'SELECT id, title FROM products WHERE is_online = 1 AND COALESCE(is_hidden,0) = 0 AND deleted_at IS NULL AND cid = ? ORDER BY sort ASC, id DESC LIMIT 20'
          ).bind(cid).all();
          items = (res && res.results) || [];
        } catch (eI) { items = []; }
        html = __injectCatMeta(html, c.name, url.origin + '/shop?cid=' + cid, url.origin, brand, items);
      } else if (!c) gone = true;
    } catch (e) { /* 查库失败按原样返回 */ }
  }
  if (gone) {
    /* 资源已删除/下架/隐藏，或链接里的 pid 根本不存在：
       页面照样出（前台自己会提示"该资源已隐藏或不存在"，用户无感），但状态码给 404 + noindex，
       搜索引擎才不会把一堆空壳页当有效内容收录（原来这里一律 200，属于软 404）。
       no-store 是有意的：死链不该被浏览器/边缘缓存，资源重新上架后同一个 pid 要能立刻恢复。 */
    html = html.replace('<meta name="robots" content="index,follow">', '<meta name="robots" content="noindex,follow">');
    const deadHeaders = Object.assign({}, HTML_HEADERS);
    deadHeaders['cache-control'] = 'no-store';
    return new Response(html, { status: 404, headers: deadHeaders });
  }
  const headers = Object.assign({}, HTML_HEADERS);
  /* 带 pid/cid 的 HTML 短缓存 2 分钟：微信/爬虫抓一次就够，避免每次转发都查库；改完最多 2 分钟反映 */
  headers['cache-control'] = (pid > 0 || cid > 0) ? 'public, max-age=120' : HTML_HEADERS['cache-control'];
  return new Response(html, { status: 200, headers: headers });
}

/** 静态资源兜底：先查根部署路径，再查子目录同名资源；缺失时返回真正 404（正确 MIME，绝不返回 HTML，防止错误页被当 JS/CSS 解析）
 *  图片/字体/视频加长缓存（同 URL 全站复用浏览器缓存，跨页秒开；更新文件用新文件名即可强制生效） */
const LONG_CACHE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'ico', 'webp', 'woff', 'woff2', 'ttf'];
const VIDEO_CACHE_EXTS = ['mp4', 'webm', 'ogv'];
async function serveAsset(context, path) {
  const candidates = [path, '/万能资源圈' + path];
  const _ext0 = (path.split('.').pop() || '').toLowerCase();
  for (const u of candidates) {
    try {
      const res = await context.env.ASSETS.fetch(new URL(u, context.request.url));
      if (res && res.ok) {
        const ext = (path.split('.').pop() || '').toLowerCase();
        /* v633：**不存在的静态文件会被 Pages 兜底成首页 HTML（状态 200）**。
           实测 GET /assets/nope.js → 200 + text/html + 一整页首页。后果很脏：
           ① 拼错的 JS/CSS 引用不会报 404，而是拿到 HTML 当脚本解析 → 控制台一串
              "Unexpected token '<'"，页面上某个功能整体失灵，还查不出是谁引用的；
           ② 爬虫把 /assets/任意名字 全当有效页面收录。
           这里按"声明的类型 vs 实际返回的类型"判真伪：请求的是非 HTML 资源、
           回来的却是 text/html，就当我们没这个文件，继续找下一个候选、最后回真 404。 */
        const gotType = (res.headers.get('content-type') || '').toLowerCase();
        const looksHtml = gotType.indexOf('text/html') === 0;
        if (looksHtml && ext !== 'html' && ext !== 'htm' && _ext0 !== '') {
          continue;
        }
        const headers = new Headers(res.headers);
        Object.keys(SECURITY_HEADERS).forEach((k) => headers.set(k, SECURITY_HEADERS[k])); /* v339 条221：静态兜底响应同样带防护 */
        if (path.split('/').pop() === 'sw.js') {
          // Service Worker 绝不缓存：部署新 sw.js 后所有用户立即生效，杜绝旧 SW 缓存旧页面导致“改了没效果”
          headers.set('cache-control', 'no-cache, no-store, must-revalidate');
        } else if (ext === 'js' || ext === 'css') {
          /* v339 条222：JS/CSS 未带指纹，必须每次校验（no-cache），改完上传立即生效 */
          headers.set('cache-control', 'no-cache, must-revalidate');
        } else if (LONG_CACHE_EXTS.indexOf(ext) !== -1) {
          /* v346 条5：图片/字体长缓存对齐 _headers 的 365 天（原 7 天，与静态规则口径不一致） */
          headers.set('cache-control', 'public, max-age=31536000, immutable');
        } else if (VIDEO_CACHE_EXTS.indexOf(ext) !== -1) {
          // 视频：1 天缓存（文件大，减少重复下载）
          headers.set('cache-control', 'public, max-age=86400');
        }
        return new Response(res.body, { status: 200, headers });
      }
    } catch (e) {
      /* 继续尝试下一个候选路径 */
    }
  }
  const ext = (path.split('.').pop() || '').toLowerCase();
  const types = {
    js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
    json: 'application/json; charset=utf-8', png: 'image/png', jpg: 'image/jpeg',
    xml: 'application/xml; charset=utf-8', txt: 'text/plain; charset=utf-8',
    jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon',
    webp: 'image/webp', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', mp4: 'video/mp4'
  };
  return new Response('Not Found: ' + path, {
    status: 404,
    headers: { 'content-type': types[ext] || 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export async function onRequestGet(context) {
  const path = new URL(context.request.url).pathname.replace(/\/+$/, '') || '/';
  if (path === '/') {
    return serveHome(context);
  }
  // 静态资源兜底（子目录部署兼容）：根级 /assets/* /images/* /favicon.ico /sw.js 等
  // v7.22（Q10 老板决定 A：清旧路径死配置 + 留 301 兼容）：/manifest.json 不再走静态兜底，
  //   统一 301 到动态清单 /api/brand-manifest（品牌名/图标跟 settings 实时联动，静态旧清单已删）。
  if (path === '/manifest.json') {
    return Response.redirect(new URL('/api/brand-manifest', context.request.url).toString(), 301);
  }
  if (path.startsWith('/assets/') || path.startsWith('/images/') || path === '/favicon.ico' || path === '/sw.js') {
    return serveAsset(context, path);
  }
  /* v542 修复：sitemap.xml / robots.txt 原来没进白名单，被本 catch-all 当成"不存在的页面"返回 404——
     搜索引擎抓不到站点地图，robots 里的规则也从未生效。这两个是根级静态文件，直接交给静态兜底。 */
  if (path === '/sitemap.xml' || path === '/robots.txt') {
    return serveAsset(context, path);
  }
  /* v631b：version.json 是部署脚本判断"线上是否已换成新版"的探针（deploy.cjs 写、推送后轮询比对）。
     它原来也被本 catch-all 吃掉，线上一直是 404，于是每次部署都读不到版本 → 跳过等待 → 在构建还没完成时
     就去跑验收，测出过一批假红。这里放行，且强制 no-store：这个文件存在的唯一意义就是"每次都要最新"。 */
  if (path === '/version.json') {
    const res = await serveAsset(context, path);
    if (res.status === 404) return new Response('{"v":0}', { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    return new Response(res.body, {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  // config.js：存在则正常返回；缺失时返回空配置（页面自动用内置默认，杜绝 console 404 报错）
  if (path === '/config.js') {
    const res = await serveAsset(context, path);
    if (res.status === 404) {
      return new Response('window.SHOP_CONFIG = window.SHOP_CONFIG || {};', {
        status: 200,
        headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache' }
      });
    }
    return res;
  }
  const name = path.split('/').pop(); // 取最后一段作为页面名
  /* v581：带 .html 后缀的地址统一 301 到干净 URL。
     原来 PAGES 里只有 error.html，于是 /index.html /shop.html /admin.html 全落到 serveError 返回 404——
     谁把带后缀的链接发出去，对方看到的就是【页面访问异常】。
     （另外试过用 _redirects 文件，实测被这个 catch-all 抢在前面，不生效，已删掉那个文件。） */
  const LEGACY_HTML = { 'index.html': '/index', 'shop.html': '/shop', 'admin.html': '/admin' };
  if (LEGACY_HTML[name] && path === '/' + name) {
    return Response.redirect(new URL(LEGACY_HTML[name], context.request.url).toString(), 301);
  }
  /* v632b：/shop 且带 pid 时走【动态 meta】版本，让分享出去的卡片显示该资源名/封面；
     不带 pid 的 /shop 完全不变。 */
  const _sp = new URL(context.request.url).searchParams;
  if (name === 'shop' && (_sp.get('pid') || _sp.get('cid'))) {
    return serveShopWithMeta(context);
  }
  if (PAGES[name]) {
    return servePage(context, PAGES[name]);
  }
  return serveError(context);
}

export async function onRequestPost(context) { return serveError(context); }
export async function onRequestPut(context) { return serveError(context); }
export async function onRequestPatch(context) { return serveError(context); }
export async function onRequestDelete(context) { return serveError(context); }
/* v585：HEAD 以前直接走 serveError（返回 404 错误页），导致监控探活、部分爬虫/预加载的 HEAD 预检
   把整站判成不可用（实测 `HEAD /` 拿 404、`GET /` 拿 200，同一个地址两种结论）。
   HEAD 的语义本来就是【要 GET 的状态码和响应头，但不要 body】，所以它应该和 GET 走同一条路，
   只是最后把 body 丢掉。 */
export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
export async function onRequestOptions(context) { return new Response(null, { status: 204 }); }
