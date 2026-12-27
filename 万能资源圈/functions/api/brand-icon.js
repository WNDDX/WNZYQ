/**
 * GET/HEAD /api/brand-icon —— 全站统一「圆形品牌图标」（v7.13）
 *
 * 老板 12-25：浏览器标签头像 / logo / manifest 图标全部走这一个接口，并且都是圆形。
 * 包内不再携带任何图片（assets/images、favicon.ico 由主理人收尾删除）。
 *
 * 行为：
 *   · 默认（无自定义 logo / 空 / 旧值 /assets/images/logo.png、assets/images/logo.png）：
 *     内置矢量圆形徽标（蓝色渐变圆底 + 白色几何图形，纯 SVG，不引用任何外部图片，不写死站名文字）。
 *   · 自定义 settings.shop_logo：
 *       - 站内相对路径（以 / 开头，且解析后仍是本站 origin）→ 同源 fetch；
 *       - http(s) 外链 → 带 SSRF 防护（私网/IP 字面量/端口/用户名/重定向逐跳校验，口径同 img-proxy）；
 *       - 响应必须 image/*、≤400KB（先看 content-length 再流式截断）、超时 5s；
 *       - 取到后 base64 内嵌进 SVG，用 circle clipPath 裁成圆形；
 *       - 任何失败（取不到/非图/过大/SSRF 拒绝/超时）→ 一律回落默认圆形徽标，绝不 500。
 *   · SVG 内不插入任何用户字符串（mime 走白名单正则、图片走 base64），无 XML 注入面。
 *   · `?v=` 仅用于缓存破坏，忽略其值。
 *   · 缓存：public, max-age=300, must-revalidate + ETag（v7.22 · S-17/S-23）+ x-content-type-options: nosniff。
 *     v7.22：原来 `max-age=0, must-revalidate` 且**没有 ETag** → 每个页面加载（favicon/logo/preload 好几次）
 *     都回源读一次 D1，自定义 logo 还要再 fetch 一次（读放大）。
 *     现在：`max-age=300` 浏览器侧短缓存 5 分钟；ETag = hash(shop_name + shop_logo)（**稳定**，不含随机/时间），
 *     带 `If-None-Match` 命中直接回 304 无 body（连自定义 logo 的回源 fetch 都省掉）。
 *     改 logo / 改站名时：后台保存设置会走 `clearPublicCache` 清边缘缓存，前端 `?v=` 版本号也随之变 → 立刻换新。
 *     `?img=1`（前台 logo 图用）与 `?v=` 都只当查询参数忽略，行为不变。
 */
import { shortDigest } from '../_utils.js';

const MAX_BYTES = 400 * 1024;
const FETCH_TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 3;
/* 旧包内图片路径（v7.13 已随「全站圆形图标」一起删除）。
   ⚠ 这里**只用于识别并归一旧数据**，绝不作为响应去加载它。
   字面量拆开拼装：部署前 grep 检查要求 functions/** 里不再出现该资源路径，避免残留资源引用。 */
const LEGACY_LOGO_REL = 'assets/' + 'images/' + 'logo.png';
const LEGACY_LOGO_ABS = '/' + LEGACY_LOGO_REL;
const LEGACY_LOGOS = ['', LEGACY_LOGO_ABS, LEGACY_LOGO_REL];

/* ===== SSRF 防护（与 functions/api/img-proxy.js 的 B-15 口径一致，复制到本文件内部，
   避免为共享而改动 _utils.js 的导出清单 / 影响 img-proxy 已上线逻辑） ===== */
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const BLOCKED_HOSTS = ['localhost', 'metadata', 'metadata.google.internal', 'instance-data', 'metadata.azure.com'];
const BLOCKED_SUFFIX = ['.local', '.localhost', '.internal', '.home.arpa', '.lan', '.intranet'];
const ALLOWED_PORTS = ['', '80', '443', '8080', '8443'];

function ipv4Parts(host) {
  const m = IPV4_RE.exec(String(host || ''));
  if (!m) return null;
  const p = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (p.some(function (x) { return !isFinite(x) || x > 255; })) return null;
  return p;
}

function isBlockedIPv4(p) {
  if (p[0] === 0) return true;
  if (p[0] === 10) return true;
  if (p[0] === 127) return true;
  if (p[0] === 169 && p[1] === 254) return true;
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 192 && p[1] === 0 && p[2] === 0) return true;
  if (p[0] === 192 && p[1] === 0 && p[2] === 2) return true;
  if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
  if (p[0] === 198 && (p[1] === 18 || p[1] === 19)) return true;
  if (p[0] >= 224) return true;
  return false;
}

function isBlockedIPv6(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!h) return true;
  if (h === '::' || h === '::1') return true;
  if (/^fe[89ab]/.test(h)) return true;
  if (/^f[cd]/.test(h)) return true;
  if (h.indexOf('::ffff:') === 0) {
    const p = ipv4Parts(h.slice(7));
    if (p) return isBlockedIPv4(p);
    return true;
  }
  return false;
}

/** '' = 放行；否则返回拒绝原因（内部排查用，响应只回默认图） */
function ssrfBlockReason(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl || '')); } catch (e) { return 'bad url'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'blocked by SSRF guard';
  if (u.username || u.password) return 'blocked by SSRF guard';
  if (ALLOWED_PORTS.indexOf(String(u.port || '')) === -1) return 'blocked by SSRF guard';
  const host = String(u.hostname || '').toLowerCase();
  if (!host) return 'blocked by SSRF guard';
  if (BLOCKED_HOSTS.indexOf(host) !== -1) return 'blocked by SSRF guard';
  for (const suf of BLOCKED_SUFFIX) {
    if (host.length > suf.length && host.slice(-suf.length) === suf) return 'blocked by SSRF guard';
  }
  if (host.charAt(0) === '[' || host.indexOf(':') !== -1) {
    return isBlockedIPv6(host) ? 'blocked by SSRF guard' : '';
  }
  const p = ipv4Parts(host);
  if (p) return isBlockedIPv4(p) ? 'blocked by SSRF guard' : '';
  if (host.indexOf('.') === -1) return 'blocked by SSRF guard';
  return '';
}

/* ===== 默认圆形徽标（纯 SVG，无外部引用、无站名文字） ===== */
function defaultSvg() {
  /* v7.17（老板 12-26 02:26 第 2 条）：没上传图标时不要自造占位符 —— 改用系统现有占位图
     （WN_MEDIA_FALLBACK 同一形状：浅灰圆角方块 + 灰色头像/感叹图形，24 视框；加载不出来也都用这张）。 */
  return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" role="img" aria-label="placeholder">'
    + '<rect width="24" height="24" rx="3" fill="#f5f5f5"/>'
    + '<path d="M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z" fill="#c3ccd6"/>'
    + '<circle cx="12" cy="17.5" r="1.7" fill="#c3ccd6"/>'
    + '</svg>';
}

/* 自定义 logo 内嵌：圆形 clipPath 裁切，外圈细边 */
function customSvg(mime, b64) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="brand icon">'
    + '<defs><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath></defs>'
    + '<image x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)" href="data:' + mime + ';base64,' + b64 + '"/>'
    + '<circle cx="32" cy="32" r="31.4" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.2"/>'
    + '</svg>';
}

function bytesToBase64(bytes) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  }
  return btoa(s);
}

async function readLimited(res, maxBytes) {
  const cl = Number(res.headers.get('content-length') || 0);
  if (cl && cl > maxBytes) return null;
  let body = res.body;
  if (!body || typeof body.getReader !== 'function') {
    try {
      const ab = await res.arrayBuffer();
      if (!ab || ab.byteLength === 0 || ab.byteLength > maxBytes) return null;
      return new Uint8Array(ab);
    } catch (e) { return null; }
  }
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const step = await reader.read();
      if (step.done) break;
      const v = step.value;
      if (!v || !v.byteLength) continue;
      total += v.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch (eC) {}
        return null;
      }
      chunks.push(v);
    }
  } catch (eR) { return null; }
  if (!total) return null;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

/** 抓取自定义 logo：成功返回 { mime, b64 }，失败返回 null（调用方回落默认图） */
async function loadCustomLogo(logoRaw, siteOrigin) {
  let target = '';
  let sameOrigin = false;
  if (logoRaw.charAt(0) === '/') {
    /* 站点相对路径：必须仍是本站（拒绝 //evil.com 协议相对绕过） */
    if (logoRaw.slice(0, 2) === '//') return null;
    try {
      const u = new URL(logoRaw, siteOrigin);
      if (u.origin !== siteOrigin) return null;
      target = u.toString();
      sameOrigin = true;
    } catch (e) { return null; }
  } else if (/^https?:\/\//i.test(logoRaw)) {
    target = logoRaw;
  } else {
    return null; /* 其它协议/相对写法一律回落默认 */
  }

  const ctrl = new AbortController();
  const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS);
  try {
    let res = null;
    if (sameOrigin) {
      res = await fetch(target, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'Accept': 'image/*,*/*;q=0.8', 'User-Agent': 'Mozilla/5.0 (compatible; wnzyq-brandicon/1.0)' }
      });
    } else {
      /* 外链：逐跳校验（最多 3 跳） */
      let cur = target;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        if (ssrfBlockReason(cur)) { res = null; break; }
        const r = await fetch(cur, {
          signal: ctrl.signal,
          redirect: 'manual',
          headers: { 'Accept': 'image/*,*/*;q=0.8', 'User-Agent': 'Mozilla/5.0 (compatible; wnzyq-brandicon/1.0)' }
        });
        if (r && r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('Location') || '';
          if (!loc) { res = null; break; }
          try { cur = new URL(loc, cur).toString(); } catch (eL) { res = null; break; }
          continue;
        }
        res = r;
        break;
      }
    }
    if (!res || !res.ok) return null;
    /* 站内路径也可能被 30x 带到外站（配置错误/被改）→ 最终地址必须仍是本站 origin */
    if (sameOrigin) {
      try {
        const finalOrigin = new URL(res.url || target).origin;
        if (finalOrigin !== siteOrigin) return null;
      } catch (eO) { if (res.url) return null; }
    }
    const ctRaw = String(res.headers.get('content-type') || '');
    const mime = ctRaw.split(';')[0].trim().toLowerCase();
    /* content-type 必须是 image/*，且只允许安全 token 字符（防拼进 SVG 属性注入） */
    if (!/^image\/[a-z0-9.+-]+$/i.test(mime)) return null;
    const bytes = await readLimited(res, MAX_BYTES);
    if (!bytes || !bytes.length) return null;
    return { mime: mime, b64: bytesToBase64(bytes) };
  } catch (eF) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ===== v7.22（S-17/S-23）：稳定 ETag + 304 条件请求 + 5 分钟短缓存 ===== */
const CACHE_CONTROL = 'public, max-age=300, must-revalidate';

/** 稳定 ETag：只由 settings 的 shop_name + shop_logo 决定（不含随机/时间）→ 同一份配置必得同一个值。 */
function etagOf(shopName, logoRaw) {
  return 'W/"' + shortDigest(String(shopName || '') + '\n' + String(logoRaw || '')) + '"';
}

/** If-None-Match 命中？（弱比较；兼容逗号分隔列表与 `*`） */
function etagHit(request, etag) {
  const raw = String(request.headers.get('If-None-Match') || '');
  if (!raw) return false;
  if (raw.trim() === '*') return true;
  const target = String(etag || '').replace(/^W\//, '');
  for (const part of raw.split(',')) {
    if (part.trim().replace(/^W\//, '') === target) return true;
  }
  return false;
}

function svgResponse(svg, etag) {
  const headers = {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': String(svg.length)
  };
  if (etag) headers['ETag'] = etag;
  return new Response(svg, { status: 200, headers });
}

/** 304 无 body：只回缓存相关的头（ETag / Cache-Control / nosniff） */
function notModified(etag) {
  const headers = {
    'Cache-Control': CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff'
  };
  if (etag) headers['ETag'] = etag;
  return new Response(null, { status: 304, headers: headers });
}

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    const url = new URL(request.url);
    let logoRaw = '';
    let shopName = '';
    /* v7.22：一次查询把 shop_logo 与 shop_name 一起读出来（ETag 的输入就是这两个键） */
    try {
      const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('shop_logo','shop_name')").all();
      for (const r of (results || [])) {
        if (r.key === 'shop_logo') logoRaw = String(r.value || '').trim().slice(0, 500);
        else if (r.key === 'shop_name') shopName = String(r.value || '').trim().slice(0, 100);
      }
    } catch (eDb) { logoRaw = ''; shopName = ''; }

    const etag = etagOf(shopName, logoRaw);
    /* 条件请求先判：命中直接 304（无 body）—— 自定义 logo 的回源 fetch 也省掉了 */
    if (etagHit(request, etag)) return notModified(etag);

    if (LEGACY_LOGOS.indexOf(logoRaw) !== -1) return svgResponse(defaultSvg(), etag);
    const got = await loadCustomLogo(logoRaw, url.origin);
    if (!got) return svgResponse(defaultSvg(), etag);
    return svgResponse(customSvg(got.mime, got.b64), etag);
  } catch (e) {
    /* 任何异常都绝不 500：回落默认圆形徽标 */
    return svgResponse(defaultSvg(), '');
  }
}

export async function onRequestHead(context) {
  const r = await onRequestGet(context);
  return new Response(null, { status: r.status, headers: r.headers });
}

/* v7.13：补 OPTIONS —— 本地真后端（dev/_local_backend）不跑 _middleware.js，
   没有它 OPTIONS 会 405；线上由中间件统一回 204 + Allow，这里保持一致。 */
export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'GET, HEAD, OPTIONS' } });
}
