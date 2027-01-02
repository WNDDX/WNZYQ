/**
 * GET /api/img-proxy?u=<对方图片地址>[&w=<宽>][&q=<质量>]  —— 图片代理（v587 用户 11-09【来点硬核的】）
 *
 * 为什么需要它：
 *   采集来的封面是对方站的原图（实测单张 887KB），前端 <img src="对方域名/..."> 有三个问题：
 *     ① 跨域：对方加 referrer 校验就裂图
 *     ② 缓存不可控：对方 CDN 的缓存头我们管不了，每次打开都可能重新下
 *     ③ 对方挂了 / 删图 → 我们的采集列表整片空白
 *
 * 这个函数做四件事：
 *   ① 服务端去取（带 Referer，绕过常见的防盗链）
 *   ② 校验真的是一张图（content-type 必须是 image/*，且 ≤ 5MB），不是图就拒
 *   ③ 尽量让这张图【瘦下来】：命中已知图床的图片处理参数时，让图床按 q 重编码（v701，见下）
 *   ④ 回给浏览器时挂 30 天强缓存 + immutable，让 Cloudflare 边缘和浏览器都存住
 *
 * 为什么不做【转存】：图仓是 KV（1GB 免费额度），67 条 × 900KB 很快就撑满，
 * 而且转存要额外占写入次数。代理 + 边缘缓存等于【用 Cloudflare 的缓存当免费 CDN】，
 * 不占我们存储、不迁移数据、对方换图我们自动跟着变。
 *
 * 安全：这是个【只代理图片】的开放代理——非图片内容一律 415，
 * 超过 5MB 一律 413，避免被拿去当通用翻墙/图床。
 *
 * ── v701 瘦身（全系统验收【单文件 < 200KB】红在这条）─────────────────────────────
 * 症状：/shop 冷启动里唯一超过 200KB 的资源就是本路由，261KB
 *       （u=https://img95.699pic.com/photo/50464/9776.jpg_wh860.jpg，原图 860×573 / 267313B）。
 * 排查结论（三条都实测过，不是猜的）：
 *   ① 本路由原来**没有任何** quality/resize 参数，上游多少字节就吐多少字节 —— 确实没压缩；
 *   ② Cloudflare 的 `cf.image` / `/cdn-cgi/image/*` 在本域**不可用**
 *      （GET https://wnzyq.pages.dev/cdn-cgi/image/width=64/format=auto/... → 404），
 *      所以【在边缘重编码】这条路走不通，只能借图床自己的图片处理参数；
 *   ③ 该图床（699pic → assets.699pic.com）跑在**阿里云 OSS** 上，同一 URL 追加
 *      `?x-oss-process=image/quality,q_N` 即返回同尺寸重编码版本。实测：
 *        原图           267313B
 *        quality,q_90   235601B
 *        quality,q_85   164313B
 *        quality,q_82   158009B   ← 采用
 *        quality,q_80   155869B
 *        quality,q_75   148266B
 *      **尺寸不变**（仍 860×573，naturalWidth 不变，详情弹窗放大也不糊），只挤掉冗余码率。
 * 做法：按宿主白名单加参数，**绝不通用改写**——不认识的宿主原样透传
 *       （有些站把未知查询串直接判 404，乱加参数会把封面打裂）。
 *       缩图请求只要不是 200 / 不是 image/* / body 为空，立刻退回原图：宁可大，不能裂。
 * 调用方还可以自己传 w（想要更小尺寸时）：`?w=480&q=82` → 图床侧 resize。
 *   w 默认 0 = 不改尺寸（保底方案，画质零变化）；上限 2000，防止被拿去当免费缩图服务。
 *
 * ── v702 补一个真漏洞（老板 11-27 线上验出来的，比 701 本身更重要）──────────────
 * 现象：701 推上去后，默认地址（不带参数）一直是 267313B，`cf-cache-status: HIT, age 149`；
 *       但显式 `?q=82` 就是 158009B —— 说明代码是好的，是**缓存里躺着一条坏值**。
 * 成因：部署后第一个请求冷启动，图床那一次慢/失败 → 走【退回原图】分支 →
 *       这条 267313B 的响应**照样按 30 天 immutable 写进了缓存** → 之后所有人吃大图 30 天，
 *       而且日志里看不出来（200 + 正常图片，只是大）。
 * 教训：【失败就退回原图】这个兜底逻辑是对的（宁可大不能裂），但**兜底的产物不能按成功的规格长缓存**，
 *       否则任何一次冷启动抖动都会被放大成 30 天的固定错误。
 * 修法：按走的哪条路分别给缓存策略（见 onRequestGet 里的 usedFallback）：
 *       缩图成功 → 30 天 immutable；退回原图 → no-store 且不写缓存（下次自动重试）；
 *       本来就没有缩图候选（非白名单 / gif / svg）→ 30 天 immutable（无坏值风险）。
 *       同时 `_cv` 701 → 702，让那条已中毒的条目立刻不可达，不用等 30 天过期。
 *       另加 `X-Img-Path: shrunk|fallback|passthrough`，`curl -I` 一眼看出走的哪条。
 *
 * ── v703 补 HEAD（不改任何字节逻辑，只补一个本该有的入口）──────────────────────
 * 之前只导出 `onRequestGet`，**HEAD 直接 404**（GET 同时刻 200/158009）。验收时 `curl -I` 会误判
 * "接口挂了"或"没缓存头"。现在补 `onRequestHead`：状态码/头与 GET 一致、不回 body，
 * 顺带让【单文件 < 200KB】这类验收只需一个 HEAD 就能量到真实 Content-Length。
 * 注意 GET 的字节逻辑一个字没动，所以 `_cv` 仍是 702，不需要再洗缓存。
 */
import { rateLimit } from '../_utils.js'; /* v626 D2：公开接口挂 IP 级限流，防被当免费图床刷爆 */

/* 重编码默认质量：82 是【同尺寸下肉眼无差、码率掉三成】的常用拐点。
   卡片封面实际显示 96~320 CSS px（DPR2 最多 640），82 的 860px 版本绰绰有余。 */
const DEFAULT_QUALITY = 82;
/* 默认不改尺寸（0）。这样 naturalWidth 与原图一致，不存在【放大了才发现糊】的风险。 */
const DEFAULT_WIDTH = 0;
const MAX_WIDTH = 2000;
const MAX_BYTES = 5 * 1024 * 1024;
/* 缓存键版本号。改了【回什么字节】的逻辑就要进位——否则边缘上 30 天的老缓存会继续吐
   261KB 的旧版本，改了半天线上还是原样（这个坑不写在这儿下次一定踩）。 */
/* v702：把 701 升到 702。原因是 701 上线后第一次请求撞上回退分支，把 267KB 的原图
   按 30 天锁进了缓存键 `_cv=701` 里；不换版本号的话所有人还得继续吃那张大图 30 天。 */
/* v7.41（LG-07）：缓存键结构改了（完整 URL → 白名单参数 {u,w,q}_cv），顺带 702 → 703：
   旧的整 URL 键直接失效、不再被命中（反正新键天然不同，这里只是让版本号自证「键口径」已变）。 */
const CACHE_VERSION = '703';

/* 已知图床的【同 URL 加参数即缩图】规则表。
   加新宿主的前提：亲手 curl 过【加参数后尺寸/字节确实变小、且不是 404】，并把数据写进注释。 */
const SHRINK_RULES = [
  {
    name: '阿里云 OSS（摄图网 699pic 的图仓，含 img95.699pic.com → assets.699pic.com）',
    test: /(^|\.)699pic\.com$/i,
    param: 'x-oss-process',
    /* w > 0 时同时 resize（等比），否则只重编码 —— 只有 quality 才会【尺寸不变、字节变小】 */
    build: (w, q) => (w > 0 ? `image/resize,w_${w}/quality,q_${q}` : `image/quality,q_${q}`),
  },
];

/** 取整数参数并夹到合法区间；非法值一律回落到默认值。 */
function intParam(raw, fallback, min, max) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

/**
 * 给【已知图床】拼出缩图 URL。
 * @param {string} rawUrl 上游原图地址
 * @param {number} w 目标宽度，0 表示不改尺寸
 * @param {number} q 目标质量 1~100
 * @returns {string} 缩图地址；空字符串表示【这家图床不认识 / 上游自己带过参数】→ 走原图
 */
function shrinkUrl(rawUrl, w, q) {
  let u;
  try { u = new URL(rawUrl); } catch (e) { return ''; }
  for (const rule of SHRINK_RULES) {
    if (!rule.test.test(u.hostname)) continue;
    /* 上游已经自己带了处理参数 → 尊重对方的设定，不再叠加（叠加会互相覆盖，行为不可预期） */
    if (u.searchParams.has(rule.param)) return '';
    const value = rule.build(w, q);
    if (!value) return '';
    u.searchParams.set(rule.param, value);
    return u.toString();
  }
  return '';
}

/* ===== v7.12（B-15）：SSRF 防护 —— 只允许「公网 http/https 图床」，拒绝内网/回环/元数据地址 =====
   第一轮审计 B-15：本路由只校验了 `^https?://`，实测 `?u=http://127.0.0.1:8934/img.png`
   直接被服务端回源（桩日志 SSRF-HIT），攻击者可让服务端向内网/本机发请求并按 200/502 探测端口与服务。
   口径（全部为本函数内实现，不新增任何导出）：
     ① 协议只认 http/https；URL 里不许带用户名/密码（`http://a@127.0.0.1/` 这类绕过）；
     ② 端口只认 80 / 443 / 8080 / 8443（内网探测最爱用的高位端口一律拒）；
     ③ 主机名黑名单：localhost / *.localhost / *.local / *.internal / *.home.arpa / *.lan / metadata 类；
     ④ IP 字面量黑名单：0/8、10/8、100.64/10、127/8、169.254/16（含 169.254.169.254 元数据）、
        172.16-31/12、192.0.0/24、192.0.2/24、192.168/16、198.18-19/15、224/4 及以上；
        IPv6：::、::1、fe80::/10、fc00::/7、::ffff:v4（映射回 IPv4 再判）。
        WHATWG URL 会先把十进制/十六进制/八进制的 IPv4 规整成点分形式
        （`http://2130706433/`、`http://0x7f.1/` → 127.0.0.1），所以这里只需判点分。
        ⚠ Workers 运行环境**没有 DNS 解析 API**，无法做「解析后再校验 IP」那一层；
          能做的都做了（字面量 + 用户名绕过 + 端口 + 重定向逐跳校验）。
     ⑤ 重定向逐跳校验：`redirect:'manual'`，每一跳的 Location 都重新过上面的校验，
        最多 3 跳 —— 防「公网正常图 302 到 127.0.0.1」这条经典绕过。
   命中黑名单 → 400 `blocked by SSRF guard`（不回源、不写缓存）。 */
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
  if (p[0] === 0) return true;                                   /* 0.0.0.0/8 */
  if (p[0] === 10) return true;                                   /* 10/8 */
  if (p[0] === 127) return true;                                  /* 回环 */
  if (p[0] === 169 && p[1] === 254) return true;                  /* link-local（含 169.254.169.254 元数据） */
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;      /* 172.16/12 */
  if (p[0] === 192 && p[1] === 168) return true;                  /* 192.168/16 */
  if (p[0] === 192 && p[1] === 0 && p[2] === 0) return true;      /* 192.0.0/24 */
  if (p[0] === 192 && p[1] === 0 && p[2] === 2) return true;      /* TEST-NET-1 */
  if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;     /* CGNAT 100.64/10 */
  if (p[0] === 198 && (p[1] === 18 || p[1] === 19)) return true;  /* 198.18/15 */
  if (p[0] >= 224) return true;                                   /* 组播/保留 */
  return false;
}

function isBlockedIPv6(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!h) return true;
  if (h === '::' || h === '::1') return true;
  if (/^fe[89ab]/.test(h)) return true;                            /* fe80::/10 */
  if (/^f[cd]/.test(h)) return true;                               /* fc00::/7（含 fd00:ec2::254 元数据） */
  if (h.indexOf('::ffff:') === 0) {
    const rest = h.slice(7);
    const p = ipv4Parts(rest);
    if (p) return isBlockedIPv4(p);
    return true;                                                   /* ::ffff: 的十六进制写法一律拒 */
  }
  return false;
}

/** 返回 '' 表示放行；否则返回拒绝原因（只用于 400 文案，不外泄任何内部信息） */
function ssrfBlockReason(rawUrl) {
  let u;
  try { u = new URL(String(rawUrl || '')); } catch (e) { return 'bad url'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'blocked by SSRF guard';
  if (u.username || u.password) return 'blocked by SSRF guard';
  if (ALLOWED_PORTS.indexOf(String(u.port || '')) === -1) return 'blocked by SSRF guard';
  const host = String(u.hostname || '').toLowerCase();
  if (!host) return 'blocked by SSRF guard';
  if (BLOCKED_HOSTS.indexOf(host) !== -1) return 'blocked by SSRF guard';
  for (const suf of BLOCKED_SUFFIX) { if (host.length > suf.length && host.slice(-suf.length) === suf) return 'blocked by SSRF guard'; }
  if (host.charAt(0) === '[' || host.indexOf(':') !== -1) {
    if (isBlockedIPv6(host)) return 'blocked by SSRF guard';
    return '';
  }
  const p = ipv4Parts(host);
  if (p) { return isBlockedIPv4(p) ? 'blocked by SSRF guard' : ''; }
  if (host.indexOf('.') === -1) return 'blocked by SSRF guard';  /* 单段主机名（内网短名）一律拒 */
  return '';
}

const MAX_REDIRECTS = 3;

/** 统一的回源请求：带上防盗链用的 Referer 与常见的图片 Accept。
 *  v7.12（B-15）：redirect 改 manual，逐跳校验 Location（见 ssrfBlockReason），最多 3 跳；
 *  任一跳命中黑名单 → 返回 null（调用方当作「这家不通」，换候选/最终 502）。 */
async function fetchUpstream(target, origin) {
  let cur = String(target);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (ssrfBlockReason(cur)) return null;
    let res;
    try {
      res = await fetch(cur, {
        headers: {
          // 多数图床只校验【来源是本站】，带上对方 origin 基本都能过
          'Referer': origin,
          'User-Agent': 'Mozilla/5.0 (compatible; wnzyq-imgproxy/1.0)',
          'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        redirect: 'manual',
      });
    } catch (e) { return null; }
    if (res && res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('Location') || '';
      if (!loc) return res;
      try { cur = new URL(loc, cur).toString(); } catch (e2) { return null; }
      continue;
    }
    return res;
  }
  return null;
}

/**
 * 取一张【可用的图片】：先试缩图地址，失败（非 2xx / 非图片 / 空 body / 超 5MB）就退回原图。
 * @returns {Promise<{ct: string, body: ArrayBuffer, index: number}|null>}
 *   `index` 是命中的候选下标：0 = 缩图成功，>0 = 退回了原图（调用方必须据此决定能不能长缓存）。
 *   null 表示彻底拿不到。
 */
async function grabImage(candidates, origin) {
  for (let i = 0; i < candidates.length; i++) {
    const target = candidates[i];
    if (!target) continue;
    let upstream;
    try {
      upstream = await fetchUpstream(target, origin);
    } catch (e) {
      continue; /* 这家不通，换下一个候选 */
    }
    if (!upstream) continue; /* v7.12（B-15）：命中 SSRF 黑名单 / 重定向越界 → 换候选 */
    if (!upstream.ok) continue;

    const ct = (upstream.headers.get('Content-Type') || '').toLowerCase();
    if (ct.indexOf('image/') !== 0) continue;

    const declared = Number(upstream.headers.get('Content-Length') || 0);
    if (declared && declared > MAX_BYTES) continue;

    let body;
    try {
      body = await upstream.arrayBuffer();
    } catch (e) {
      continue;
    }
    if (!body || body.byteLength === 0) continue;
    if (body.byteLength > MAX_BYTES) continue;
    return { ct: ct, body: body, index: i };
  }
  return null;
}

export async function onRequestGet(context) {
  const { request } = context;
  const sp = new URL(request.url).searchParams;
  const u = sp.get('u') || '';

  if (!/^https?:\/\//i.test(u)) return new Response('bad url', { status: 400 });
  /* v7.22（S-17 保守加固）：上游地址长度封顶 1500 字符。
     为什么：本路由的缓存键就是**完整请求 URL**（含 u），30 天 immutable；不给 u 长度封顶，
     等于允许随便塞超长 key 进边缘缓存（每个 PoP 各存一份）。正常图床地址远小于 1500，
     这条只挡异常长串，不改变正常代理/防盗链/超时/大小上限的既有行为。 */
  if (u.length > 1500) {
    return new Response('bad url', { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  }
  /* v7.12（B-15 SSRF）：内网 / 回环 / 元数据地址在这里就拒掉（不回源、不写缓存） */
  {
    const _blocked = ssrfBlockReason(u);
    if (_blocked) return new Response(_blocked, { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  }
  // 只允许常见图片扩展名（没有扩展名的图床地址放行，靠 content-type 兜底）
  const pathOnly = u.split('?')[0].toLowerCase();
  const hasExt = /\.(png|jpe?g|webp|gif|avif|bmp)$/.test(pathOnly);
  if (!hasExt && /\.(php|js|json|html?|exe|zip|rar|mp4|m3u8)$/.test(pathOnly)) {
    return new Response('not an image', { status: 415 });
  }

  let origin = '';
  try { origin = new URL(u).origin + '/'; } catch (e) { return new Response('bad url', { status: 400 }); }

  /* v701：请求 URL 里带了 w/q 就按它来（默认 q=82、w=0 不改尺寸）。 */
  const wantW = intParam(sp.get('w'), DEFAULT_WIDTH, 0, MAX_WIDTH);
  const wantQ = intParam(sp.get('q'), DEFAULT_QUALITY, 1, 100);

  /* v7.41（LG-07 · 原 S-17）：缓存键**收敛到白名单参数**，不再直接拿完整请求 URL 当键。
     改前键 = `request.url` + `_cv`：只要在 u/w/q 后面随便加 `&x=随机串`（整条 ≤1500 字符即可），
     每次都是一个新缓存键 → 一个开放接口能把边缘缓存刷成任意条目的「缓存键占用/放大回源」。
     改后键 = 本站 path + **只影响回源结果的三个参数**（固定顺序 u → w → q → _cv）：
       · u   —— 上游图片地址，取规范形式（new URL(u).href：主机小写、默认端口/转义归一）；
                u 自己的查询串**必须保留**（很多图床靠 query 选图/尺寸，剥掉会取错图）。
       · w/q —— 已经过 intParam 解析并夹到合法区间的**整数**（w=480.0 / w=0480 / w=99999 都归到同一个键）。
       · 其余请求参数（含 h / fmt：本路由目前**不消费**它们、不影响返回字节）一律**不进键**、被忽略 ——
         只认真正改变响应内容的输入，未知参数刷不出新键。若将来真的支持 fmt/h，必须同步加进这里并按
         白名单枚举/区间归一，否则会重新打开刷键口子。 */
  let canonU = u;
  try { canonU = new URL(u).href; } catch (e) { canonU = u; }
  const keyUrl = new URL(request.url);
  keyUrl.search = '';   /* 丢掉原始 query（未知参数不参与键） */
  keyUrl.hash = '';
  keyUrl.searchParams.set('u', canonU);
  keyUrl.searchParams.set('w', String(wantW));
  keyUrl.searchParams.set('q', String(wantQ));
  keyUrl.searchParams.set('_cv', CACHE_VERSION);
  const cacheKey = new Request(keyUrl.toString(), request);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  /* v626 D2（老板 11-13）：公开接口挂 IP 级限流——60 次/分钟/IP，超限直接 429（与 unlock.js 同一套 rateLimit）。
     放在缓存命中之后：30 天强缓存的命中不占配额，只有真正回源的请求计数，
     避免首页一屏十来张代理图把访客自己的配额刷满（那会把正常访客的图打成空白）。 */
  if (!rateLimit(request, 'imgprox', 60)) return new Response('', { status: 429 });

  /* 动图（gif）与矢量图（svg）不参与重编码：gif 重编码会掉帧，svg 本来就是文本、且能带脚本。
     pathOnly 没有扩展名（图床自定义地址）时也不冒险，走原图。 */
  const skipShrink = /\.(gif|svg)$/i.test(pathOnly) || !hasExt;
  const shrunk = skipShrink ? '' : shrinkUrl(u, wantW, wantQ);

  /* 先缩图、后原图：缩图那一步任何异常都只是白跑一次请求，不影响最终能不能出图。 */
  const got = await grabImage(shrunk ? [shrunk, u] : [u], origin);
  if (!got) return new Response('upstream failed', { status: 502 });

  /* v702（老板 11-27 线上验出）：**回退原图这一条不能长缓存**。
     线上实测过事故形态：701 上线后第一个请求冷启动、缩图那一次没成，于是回退原图，
     这条 267KB 的响应照样按 30 天 immutable 写进了缓存 —— 之后所有人拿到的都是大图，
     而且没人知道。所以按【这次到底走的哪条路】分别给缓存策略：
       · 命中缩图（index=0）         → 30 天 immutable（正常路径，字节是瘦过的）
       · 给了缩图却退回了原图(index>0) → no-store，且**不写缓存**，下一次重试还能自愈
       · 压根没有缩图候选（非白名单/gif/svg）→ 30 天 immutable（本来就没有"坏值"风险）
     `X-Img-Path` 把走的分支显式回给调用方/排查者，curl -I 一眼就能看出来。 */
  const usedFallback = Boolean(shrunk) && got.index > 0;
  const imgPath = !shrunk ? 'passthrough' : (usedFallback ? 'fallback' : 'shrunk');
  const cacheControl = (shrunk && usedFallback)
    ? 'no-store, max-age=0'
    // 30 天强缓存：对方换图会换 URL（文件名带日期/编号），不换 URL 的极少
    : 'public, max-age=2592000, s-maxage=2592000, immutable';

  const res = new Response(got.body, {
    headers: {
      'Content-Type': got.ct,
      'Content-Length': String(got.body.byteLength),
      'Cache-Control': cacheControl,
      'X-Img-Path': imgPath, /* shrunk | fallback | passthrough —— 三态自证用 */
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      /* 让页内 JS / devtools 也能读到 X-Img-Path（否则自定义响应头被 CORS 挡住，排查时看不到） */
      'Access-Control-Expose-Headers': 'X-Img-Path',
      'Timing-Allow-Origin': '*',
      /* v633 安全补丁：`image/*` 里包含 `image/svg+xml`，而 SVG 是可以内嵌 <script> 的。
         照片类格式（png/jpg/webp/gif/avif/bmp）不存在这个问题，SVG 必须单独上锁：
         加一个 CSP sandbox，万一有人把这个代理地址直接发给访客点开（顶层导航），
         里面就算藏了脚本也执行不了，等于在我们域名下开了一个不能跑脚本的沙箱。
         放在 <img> 里加载的 SVG 本来就不执行脚本，所以这条不影响正常封面显示。 */
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });

  /* 写进 Cloudflare 边缘缓存（下次同 URL 直接命中，不再回源）。
     v702：回退原图的响应**绝不写缓存** —— 写进去就等于把这个坏值锁 30 天。 */
  if (!(shrunk && usedFallback)) {
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
  }

  return res;
}

/**
 * HEAD —— v703 补。
 *
 * 为什么必须补：Pages Functions 只导出 `onRequestGet` 时，**HEAD 请求直接 404**。
 * 实测（QA 11-27 独立复核踩到，我也复现了）：
 *   GET  /api/img-proxy?u=… → 200 / 158009 字节 / X-Img-Path: shrunk
 *   HEAD /api/img-proxy?u=… → **404**
 * 危害不是"接口挂了"，而是**人会根据这个 404 得出错误结论**：
 *   · 验收/监控用 `curl -I` 探活 → 看着像接口死了，白排查一轮；
 *   · 更糟的是有人据此判定"没有缓存头"，然后去动 Cache-Control —— 修一个不存在的问题。
 * 我上一轮给主理人的验收命令就写的 `curl -sI`，是错的，这里一并补掉。
 *
 * 语义：状态码与响应头跟 GET 完全一致（含 `Content-Length` 真实字节数、
 * `Cache-Control`、`X-Img-Path`），只是不回 body —— 这正是 HEAD 该有的行为，
 * 而且顺便让【单文件 < 200KB】这类验收可以只发一个 HEAD 就量到真实大小。
 * 代价：未命中缓存时也会真取一次图（HEAD 很罕见，可以接受；命中缓存时零成本）。
 */
export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
