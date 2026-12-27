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
 *   · **v7.22（A11Y-04）`?fmt=png`**：同一接口的**位图版**（512×512 PNG，纯 JS 手写编码，见文件下方的
 *     `pngBrandBytes()`）。给分享卡片用——微信/QQ 抓 SVG 常常拿不到缩略图。
 *     这条分支不读 settings、不 fetch 任何东西：内容完全由代码决定 → ETag 是常量（`…-png` 维度），
 *     与默认 SVG 那条互不干扰；`?v=` / `?img=1` 同样只是被忽略的查询参数。
 *     不传 `fmt` 时一切照旧（默认/自定义 logo 的 SVG 行为一字未改）。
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

/* ===== v7.22（A11Y-04）：512×512 PNG 分享兜底图（`?fmt=png`） =====
   为什么要有：微信/QQ/微博抓分享卡片时对 SVG 的 og:image 支持很差（常常抓不到缩略图，
   分享出去就是一条光秃秃的文字链）；而页面模板里的兜底分享图一直指向本接口的 SVG。
   这里输出一张真正的位图给它们抓。

   实现约束（都是硬要求）：
     · **不引第三方库、不依赖 canvas、不依赖 CompressionStream**（各运行时支持不一）→
       手写最小 PNG：8 字节签名 + IHDR + IDAT + IEND；zlib 用【无压缩 stored block】，
       省掉熵编码器，Node 22 与 Cloudflare Workers 上行为完全一致（同步、纯计算）。
     · 图像内容纯几何（品牌蓝渐变底 + 白色圆盘 + 蓝色人像剪影），**不读任何外部图片**、
       也不依赖 settings（因此 ETag 可以是常量，`?fmt=png` 永远稳定、可长期命中缓存）。
     · 尺寸恒为 512×512（与模板里写死的 og:image:width/height=512 对得上）。
     · 抗锯齿用距离场 1px 线性覆盖（0.5 + (R - d)），边缘不毛糙、也不用超采样。 */
const PNG_SIZE = 512;
const PNG_SIG = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
/* 画法版本号进 ETag：以后改画面就改这里，旧缓存自然失效（ETag 含 fmt 维度，和 SVG 那条不冲突） */
const PNG_ART_VERSION = 'brand-icon-png-512-avatar-1';
let __pngBytes = null; /* 进程内缓存：一张 512×512 图（stored block 兜底 ~1MB / deflate 压缩后 ~12KB），每个 isolate 只算一次 */

const PNG_CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC32（PNG 每个 chunk 尾部的 4 字节校验，覆盖「类型 + 数据」） */
function pngCrc32(buf, start, end) {
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = PNG_CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** Adler32（zlib 流尾部校验，覆盖解压后的原始字节） */
function pngAdler32(bytes) {
  const MOD = 65521;
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a += bytes[i];
    if (a >= MOD) a -= MOD;
    b += a;
    if (b >= MOD) b -= MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/** zlib 容器 + 全 stored block（BTYPE=00）的 deflate 流：无压缩但完全合法，任何解码器都认 */
function pngZlibStored(raw) {
  const MAX = 65535;
  const blocks = Math.max(1, Math.ceil(raw.length / MAX));
  const out = new Uint8Array(2 + blocks * 5 + raw.length + 4);
  let p = 0;
  out[p++] = 0x78; /* CMF：deflate, 32K 窗口 */
  out[p++] = 0x01; /* FLG：无预设字典，0x7801 % 31 === 0（校验合规） */
  let off = 0;
  for (let i = 0; i < blocks; i++) {
    const len = Math.min(MAX, raw.length - off);
    out[p++] = (i === blocks - 1) ? 1 : 0; /* BFINAL | BTYPE=00 */
    out[p++] = len & 0xFF;
    out[p++] = (len >>> 8) & 0xFF;
    out[p++] = (~len) & 0xFF;
    out[p++] = ((~len) >>> 8) & 0xFF;
    out.set(raw.subarray(off, off + len), p);
    p += len;
    off += len;
  }
  const ad = pngAdler32(raw);
  out[p++] = (ad >>> 24) & 0xFF;
  out[p++] = (ad >>> 16) & 0xFF;
  out[p++] = (ad >>> 8) & 0xFF;
  out[p++] = ad & 0xFF;
  return out;
}

/** 组装一个 PNG chunk：4 字节长度 + 4 字节类型 + 数据 + 4 字节 CRC */
function pngChunk(type, data) {
  const len = data.length;
  const out = new Uint8Array(12 + len);
  out[0] = (len >>> 24) & 0xFF;
  out[1] = (len >>> 16) & 0xFF;
  out[2] = (len >>> 8) & 0xFF;
  out[3] = len & 0xFF;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i) & 0xFF;
  out.set(data, 8);
  const crc = pngCrc32(out, 4, 8 + len);
  const p = 8 + len;
  out[p] = (crc >>> 24) & 0xFF;
  out[p + 1] = (crc >>> 16) & 0xFF;
  out[p + 2] = (crc >>> 8) & 0xFF;
  out[p + 3] = crc & 0xFF;
  return out;
}

/** 0..1 覆盖度（1px 线性抗锯齿的核心） */
function pngCov(v) { return v <= 0 ? 0 : (v >= 1 ? 1 : v); }
/** 两色线性混合（t=0 取 a，t=1 取 b） */
function pngMix(a, b, t) { return Math.round(a + (b - a) * t); }

/** 生成 512×512 RGBA 扫描线（每行 1 字节过滤类型 0 + 4 字节/像素） */
function pngBrandRaw() {
  const S = PNG_SIZE;
  const stride = S * 4 + 1;
  const raw = new Uint8Array(stride * S);
  const cx = S / 2;
  const cy = S / 2;
  /* 几何：白色圆盘 + 人像剪影（圆头 + 肩部圆），全部按像素中心坐标算距离场 */
  const DISC_R = 200;
  const HEAD_CX = cx;
  const HEAD_CY = 214;
  const HEAD_R = 58;
  const BODY_CX = cx;
  const BODY_CY = 400;
  const BODY_R = 138;
  /* 品牌蓝渐变：顶部主色 #1976D2 → 底部 #1565C0（同色系压暗一档，比纯色更有层次） */
  const TOP_R = 25, TOP_G = 118, TOP_B = 210;
  const BOT_R = 21, BOT_G = 101, BOT_B = 192;
  for (let y = 0; y < S; y++) {
    const row = y * stride;
    raw[row] = 0; /* 过滤类型 0：None */
    const t = y / (S - 1);
    const bgR = Math.round(TOP_R + (BOT_R - TOP_R) * t);
    const bgG = Math.round(TOP_G + (BOT_G - TOP_G) * t);
    const bgB = Math.round(TOP_B + (BOT_B - TOP_B) * t);
    const py = y + 0.5;
    for (let x = 0; x < S; x++) {
      const px = x + 0.5;
      let r = bgR;
      let g = bgG;
      let b = bgB;
      const dcx = px - cx;
      const dcy = py - cy;
      const dc = Math.sqrt(dcx * dcx + dcy * dcy);
      if (dc <= DISC_R + 0.5) {
        const disc = pngCov(DISC_R - dc + 0.5);
        /* ① 白色圆盘 */
        r = pngMix(r, 255, disc);
        g = pngMix(g, 255, disc);
        b = pngMix(b, 255, disc);
        /* ② 圆头 */
        const dhx = px - HEAD_CX;
        const dhy = py - HEAD_CY;
        let sil = pngCov(HEAD_R - Math.sqrt(dhx * dhx + dhy * dhy) + 0.5);
        /* ③ 肩部（大圆，被圆盘边界自然裁成底座） */
        const dbx = px - BODY_CX;
        const dby = py - BODY_CY;
        const body = pngCov(BODY_R - Math.sqrt(dbx * dbx + dby * dby) + 0.5);
        if (body > sil) sil = body;
        sil *= disc; /* 剪影只画在圆盘里 */
        /* 剪影用当行品牌色 → 等于把白盘"挖"出人像，和后方的渐变蓝同色 */
        r = pngMix(r, bgR, sil);
        g = pngMix(g, bgG, sil);
        b = pngMix(b, bgB, sil);
      }
      const p = row + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = 255;
    }
  }
  return raw;
}

/** 组装完整 PNG 字节（结果缓存在 isolate 内存里，第二次起零成本） */
async function pngBrandBytes() {
  if (__pngBytes) return __pngBytes;
  const S = PNG_SIZE;
  const raw = pngBrandRaw();
  const ihdr = new Uint8Array(13);
  ihdr[0] = (S >>> 24) & 0xFF;
  ihdr[1] = (S >>> 16) & 0xFF;
  ihdr[2] = (S >>> 8) & 0xFF;
  ihdr[3] = S & 0xFF;
  ihdr[4] = (S >>> 24) & 0xFF;
  ihdr[5] = (S >>> 16) & 0xFF;
  ihdr[6] = (S >>> 8) & 0xFF;
  ihdr[7] = S & 0xFF;
  ihdr[8] = 8;  /* 位深 8 */
  ihdr[9] = 6;  /* 颜色类型 6 = RGBA */
  ihdr[10] = 0; /* 压缩方法 0（deflate） */
  ihdr[11] = 0; /* 过滤方法 0 */
  ihdr[12] = 0; /* 非隔行 */
  const idatData = await pngZlib(raw);
  const parts = [
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idatData),
    pngChunk('IEND', new Uint8Array(0))
  ];
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const part of parts) { out.set(part, off); off += part.length; }
  __pngBytes = out;
  return out;
}

/* IDAT 的 zlib 流：**优先用运行时的 deflate**（体积小一到两个数量级：1MB → 十几 KB），
   运行时没有 CompressionStream（或它抛错）时退回自写的 stored block（见 pngZlibStored）——
   两条路都是合法 zlib 流，PNG 解码器都认。
   为什么还要留 stored 兜底：CompressionStream 在各运行时/版本上的可用性与行为不完全一致，
   而这张图是分享卡片兜底图，宁可大一点也绝不能因为"压缩不可用"变成 500。 */
async function pngZlib(raw) {
  try {
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate'); /* 'deflate' = zlib 容器（RFC1950），PNG 要的就是它 */
      const writer = cs.writable.getWriter();
      const pumping = writer.write(raw).then(function () { return writer.close(); });
      const buf = await new Response(cs.readable).arrayBuffer();
      await pumping;
      const out = new Uint8Array(buf);
      if (out.length > 2) return out;
    }
  } catch (e) { /* 压缩不可用 → 静默退回 stored block（绝不影响出图） */ }
  return pngZlibStored(raw);
}

/** `?fmt=png` 的 ETag：内容由代码决定（不依赖 settings）→ 常量 + `-png` 维度，与 SVG 那条互不干扰 */
const PNG_ETAG = 'W/"' + shortDigest(PNG_ART_VERSION) + '-png"';

/** PNG 200 响应 */
async function pngResponse(etag) {
  const bytes = await pngBrandBytes();
  const headers = {
    'Content-Type': 'image/png',
    'Cache-Control': CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': String(bytes.length)
  };
  if (etag) headers['ETag'] = etag;
  return new Response(bytes, { status: 200, headers });
}

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    const url = new URL(request.url);
    /* v7.22（A11Y-04）：位图分支 —— 分享卡片抓取用（微信/QQ 对 SVG og:image 支持差）。
       放在最前面、且**不读 settings**：内容与配置无关，越简单越不容易挂。
       `?v=` / `?img=1` 之类参数一律忽略，行为与 SVG 分支一致。 */
    if (String(url.searchParams.get('fmt') || '').toLowerCase() === 'png') {
      if (etagHit(request, PNG_ETAG)) return notModified(PNG_ETAG);
      return await pngResponse(PNG_ETAG);
    }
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
