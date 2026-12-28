/**
 * 万能资源圈 Service Worker
 * 缓存策略：
 *  - 页面导航（index/shop/admin/error）→ **完全不拦截**，交还浏览器原生请求（v788，见下方 fetch 里
 *    的详细注释与实测数据：SW 转发会把整页解码后再跨进程交给页面，热加载 transferSize 涨 2~7 倍）。
 *    页面级缓存由 _headers 的 `no-cache, must-revalidate` + 条件请求（304 零字节）负责，全站四页同口径。
 *    （唯一例外：导航**网络失败**时回落站内 /error.html 离线兜底，v712 老板拍板。）
 *  - JS / CSS（业务代码频繁改动）→ 网络优先：每次校验拿最新，断网才回缓存。
 *  - 图片等**可安全缓存的静态资源** → 缓存优先 + 后台更新（减少弱网条件下的请求往返）。
 *  - /api/ 一律不缓存，始终走网络。
 *  - 任何非 200、或内容类型为 HTML 的响应一律不缓存（防止错误页伪装成脚本/样式）。
 *
 * ── v7.22（S-16）：只缓存「能安全缓存的静态资源」，并给缓存桶一个上限 ──────────────
 *   原来 fetch 把 `/api/` 之外的**所有**同源 GET 都写进 Cache Storage：`/img/` 的图、
 *   `/img/videos/` 的视频、`/files/` 的下载附件全算，没有体积/类型上限、没有淘汰 →
 *   用户设备上的 Cache Storage 只增不减（看过的图/下过的附件都留着，只有换 CACHE_NAME 才清）。
 *   现在：
 *     · 只接管 `/assets/`（JS/CSS/字体…）与 `/img/`（图片）；
 *     · **不碰** `/files/` 下载文件、`/img/videos/`、扩展名 `.mp4/.webm/.mov/.m4v`，
 *       以及 `content-type` 为 `video/`、`audio/`、`application/octet-stream`、
 *       `application/pdf`、`application/zip`（等压缩包）的响应 → 直接 return，交给浏览器原生处理；
 *     · 单条上限 `MAX_CACHE_BYTES`（声明了 content-length 时按它卡），条目上限 `MAX_CACHE_ENTRIES`
 *       （超了从最旧的开始淘汰，离线兜底那 3 个文件永不淘汰）；`CACHE_NAME` 升到 `wnzyq-v722`。
 */
/* 变更说明统一维护在《规范》【修订记录】；本文件只保留运行所需代码与最新一条摘要。
   v7.22：只缓存可安全缓存的静态资源（/assets/、/img/ 小图），不缓存 /files/ 与视频；单条与总条目有上限。
   v788：导航请求不再拦截（修热加载 transferSize 涨 2~7 倍），putCache 补 return（缓存写入以前是假的）。
   v712：导航网络失败 → 回落站内 /error.html（离线兜底，老板 2026-12-24 拍板）；install 只预缓存离线错误页最小集合。
   v7.13：品牌图标统一 /api/brand-icon，离线预缓存去掉包内 logo.png 两项（包内图片已下线）。 */
const CACHE_NAME = 'wnzyq-1798483369704';

/* v7.22（S-16）：缓存上限 —— 单条响应体积上限 / 缓存条目总数上限。
   单条 1MB：JS/CSS（最大 shop.js 约 580KB 未压缩）能进缓存，而视频/大附件这类几十 MB 的绝进不来
   （它们本来也已被类型与路径规则挡在门外，这里是第三道闸）。 */
const MAX_CACHE_BYTES = 1024 * 1024;
const MAX_CACHE_ENTRIES = 240;
/* 视频扩展名：不缓存（/img/videos/ 下按扩展名直出，content-type 也是 video/，这里双保险） */
const BAD_EXT_RE = /\.(mp4|webm|mov|m4v)$/i;
/* 下载/媒体/二进制类 content-type：不缓存 */
const BAD_CT_RE = /^(?:video\/|audio\/|application\/(?:octet-stream|pdf|zip|x-rar-compressed|x-7z-compressed|x-tar|gzip))/i;

/* v712：离线兜底预缓存清单——只放【错误页那一页能用上的】最小集合（5 个，约 70KB）：
   - /error.html：离线兜底页本体（导航失败时回给浏览器的那一张）
   - /assets/motion.css、/assets/motion.js：错误页只引这两个本地资源（它不加载 ui-common，v336 精简决策）
   - v7.13：原来这里还有 logo.png / logo.png?v=330 两项 —— 包内图片已下线，品牌图标改走 /api/brand-icon
     （/api/ 按策略一律不缓存，所以这里不再预缓存任何图片）
   以后要扩大离线范围：别把整站清单搬回 install，改成页面空闲（requestIdleCallback）分批预热（见下方 install 注释）。 */
const OFFLINE_PRECACHE = ['/error.html', '/assets/motion.css', '/assets/motion.js'];

/* v633：原来这里有一份 STATIC_ASSETS 预缓存清单（17 个文件）。install 改成【一个字节都不下】之后
   （见下方 install 注释：预缓存把首屏拖到 9.8 秒），这份清单已经没有任何代码读它，
   留着只会让人以为【改这里就能预缓存】——删掉，缓存完全由 fetch 处理器按需填充。 */

// 安装：**不做整站批量预缓存**（v585 定稿）；v712 起只预缓存离线错误页那一张所需的最小集合
self.addEventListener('install', function (event) {
  /* 这里原本是 Promise.all(STATIC_ASSETS.map(url => cache.add(url))) —— 一次性下几十个文件。
     实测它把首屏拖垮了，而且换几种写法都救不回来：
       ① 立刻预缓存 + skipWaiting：新 SW 接管正在加载的页面，请求全排在缓存写入后面
          → 同一页面 FCP 9836ms，绕开 SW 只有 1504ms（差 6.5 倍）；
       ② 延迟 6 秒再预缓存：刚好撞上页面加载末期，qrcode.min.js（才 8KB）排队 8 秒，DCL 反而到 14 秒；
       ③ 不 skipWaiting + 延迟预缓存：仍受 ①② 的残余影响。
     结论：**不进整站清单**。缓存完全交给 fetch handler 按需填充
     （它本来就是【缓存优先 + 后台静默更新】），用户浏览到哪就缓存到哪：
       · 首访：SW 完全不参与 → 快
       · 二访：访问过的资源都在缓存里 → 快
       · 离线：访问过的页面能用，没访问过的打不开
     代价只有最后一条，换来的是首屏不再慢 6 秒 —— 这个交换明显划算。
     v712 只回补 5 个文件的【离线错误页最小集合】：既没有 skipWaiting、也不碰首屏正在加载的资源，
     页面 load 之后才装，体积 ~70KB，不会重演 ① 的事故；换来「断网时显示站内错误页而不是浏览器恐龙页」。 */
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(OFFLINE_PRECACHE.map(function (u) {
        return cache.match(u).then(function (hit) {
          if (hit) return null;                     /* 已有就不重复下 */
          return cache.add(u).catch(function () {}); /* 单个失败不阻断安装（离线兜底降级，不影响在线） */
        });
      }));
    })
  );
});

// 激活：清理全部旧版本缓存，立即接管页面
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE_NAME; })
          .map(function (key) { return caches.delete(key); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

/** 请求 URL 的路径部分（同源，去掉查询串） */
function pathOf(url) {
  try { return new URL(url, self.location.origin).pathname || ''; } catch (e) {
    return String(url || '').split('?')[0];
  }
}

/* v7.22（S-16）：这个请求该不该由 SW 接管？
   只有 /assets/（JS/CSS/字体…）与 /img/（图片）接管；
   /api/、/files/（下载附件）、/img/videos/ 与视频扩展名一律不接管 —— 直接 return，
   让浏览器原生发请求（大文件流式下载不绕 SW，也不会被写进 Cache Storage）。 */
function isCacheableRequest(req) {
  var path = pathOf(req.url);
  if (!path) return false;
  if (path.indexOf('/api/') === 0) return false;
  if (path.indexOf('/files/') === 0) return false;
  if (path.indexOf('/img/videos/') === 0) return false;
  if (BAD_EXT_RE.test(path)) return false;
  if (path.indexOf('/assets/') === 0) return true;
  if (path.indexOf('/img/') === 0) return true;
  return false;
}

/* 判断响应是否可缓存：必须 200；HTML 一律不缓存；视频/下载/二进制类型不缓存；超体积不缓存。 */
function isCacheable(req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return false;
  var path = pathOf(req.url);
  if (BAD_EXT_RE.test(path)) return false;
  var ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (BAD_CT_RE.test(ct)) return false;
  if (/text\/html/i.test(ct)) return false;
  /* 声明了 content-length 就按它卡（超限的大图不进缓存）；没声明（分块/函数直出）时靠类型白名单兜底 */
  var len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_CACHE_BYTES) return false;
  return true;
}

/* v7.22（S-16）：条目数上限 —— 超了从最旧的开始淘汰；离线兜底那 3 个文件永不淘汰。 */
function pruneCache(cache) {
  return cache.keys().then(function (reqs) {
    if (!reqs || reqs.length <= MAX_CACHE_ENTRIES) return null;
    var extra = reqs.length - MAX_CACHE_ENTRIES;
    var dels = [];
    for (var i = 0; i < reqs.length && dels.length < extra; i++) {
      if (OFFLINE_PRECACHE.indexOf(pathOf(reqs[i].url)) !== -1) continue;
      dels.push(cache.delete(reqs[i]));
    }
    return Promise.all(dels);
  }).catch(function () { return null; });
}

/* v788 修：这里原来**丢掉了 cache.put 的 Promise** ——
   `caches.open().then(cache => { cache.put(req, clone); })` 的回调返回 undefined，
   于是 putCache() 返回的 Promise 在 `cache.put` 真正落盘前就 resolve，
   外面 `event.waitUntil(putCache(...))` 等到的是一句"已开始"，SW 一结束工作线程，
   写缓存就被中断。实测后果：多次访问后 Cache Storage 里只有零星几张图，
   **0 个 HTML / 0 个 JS / 0 个 CSS** —— 所谓"离线可用"其实是 Chromium 的 HTTP 磁盘缓存
   在 stale 回退，换设备/清缓存后离线能力为零（deep-runtime 实测）。
   补上 return，缓存才真的写进去，SW 的离线能力才是真的。
   v7.22：写完顺手按条目上限淘汰最旧的（pruneCache）。 */
function putCache(req, res) {
  var clone = res.clone();
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.put(req, clone).then(function () { return pruneCache(cache); });
  });
}

// 请求拦截
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;            // 只处理 GET
  if (req.url.includes('/api/')) return;       // API 不缓存，走网络

  // R137（用户 18:14）：跨域请求（外链图片/视频等）不由 SW 接管，直接放行给浏览器加载。
  // 根因：线上 _headers 的 CSP 对所有文件（含 sw.js 本身）生效，SW 里 fetch(跨域请求) 会被
  // SW 脚本自身的 connect-src 'self' 拦下 → 外链视频/图片 net::ERR_FAILED（此前"能看的视频
  // 只显示占位符"即此故）。放行后由页面 CSP 的 img-src/media-src（已允许 https:）直接管控，
  // 同时也不再缓存跨域 opaque 响应（本就不可读、徒增存储与陈旧问题）。
  try { if (new URL(req.url).origin !== self.location.origin) return; } catch (e) { return; }

  /* ===== v788：页面导航【不拦截】—— 这是本轮性能修复的主刀 =====
     实测（本地按 CF Pages 口径复刻 br/gzip 协商 + no-cache 语义，Playwright 真跑两次导航，
     读 Navigation Timing，同时在**服务端**记录每个请求的 Accept-Encoding 与实际发出字节）：

       /shop   冷加载 transferSize 10,366 B → SW 接管后热加载 31,323 B（+202%）
       /admin  冷加载 transferSize 18,751 B → SW 接管后热加载 130,183 B（+594%）
       31,323 ≈ shop.html 原文 31,023 + 头；130,183 ≈ admin.html 原文 129,883 + 头 ⇒ 拿到的是**解码后的整页**。

     ⚠ 根因要说准（服务端探针实测，别被"1.5~5.6 倍流量"这个说法带偏）：
       SW 转发时**网络侧仍然是压缩的** —— 服务端日志显示该导航请求带着
       `Accept-Encoding: gzip, deflate, br, zstd`，实际只发了 10,066 B（br），并没有退回 identity。
       多出来的字节发生在 **SW → 页面** 这一跳：SW 里的 fetch 交给脚本的 body 是**已解码**的
       （Content-Encoding 头也随之消失），于是 SW 回给页面的是一份 31 KB 的明文响应，
       Navigation Timing 的 transferSize / DevTools 的 transfer 列记的就是这份明文大小。
       叠加第二个副作用：热加载时 SW 内部那次 fetch 命中 304、拿到缓存 body 后，
       仍然要把整页重新解码、跨进程拷给页面 —— 而放行后浏览器可以自己 304 复用已有 body（零字节）。

     ⇒ 所以真实的损失是：① 每次导航多一次整页解码 + 跨进程拷贝（31 KB / 129 KB）
        ② 上报的 transferSize 翻倍（QA/统计/慢网用户感知全被这个数字带偏）
        ③ 导航的 304 语义被绕开。三项都是"白干的活"，修掉不亏。

     改法：导航直接 return，让浏览器自己去请求。原生导航自带完整协商（br 优先），
     并且 _headers 里 `/ /shop /admin /index /error` 全是 `no-cache, must-revalidate`，
     每次只是条件请求，304 零字节 —— 既保证"部署后立即生效"（这是 R215 的原始诉求），
     又不再重复解码整页。

     实测改后：/shop 热加载 10,366 B（= br 后的大小，与冷加载一致），/admin 18,751 B。

     代价（已确认不是真损失）：失去"离线回退整页"。原来的离线能力本来就是假的 ——
     Cache Storage 里 0 个 HTML/JS/CSS（putCache 把 Promise 丢了，见上面 putCache 注释），
     所谓离线可用只是 HTTP 磁盘缓存的 stale 回退。真要离线，以后用 requestIdleCallback
     分批预缓存整页再上，别放回导航拦截里。
     ——以下为历史沿革，保留供追溯，策略已作废——
     原 R215：为避免"加载瞬间闪旧图标"，曾用严格网络优先 + 失败回缓存；
     更早 R34 用网络竞速 400ms，弱网下旧缓存 HTML 会先赢一帧。 */
  /* ===== v712（老板 2026-12-24 拍板「离线兜底要，尽量不用浏览器自带错误页」）=====
     导航请求重新接管：网络失败（断网 / 请求抛错）→ 返回预缓存里的站内 /error.html，
     不再让浏览器弹自己的恐龙断网页。在线时照旧直接走网络（不缓存 HTML、不抢新版本）。
     ⚠ 已知并接受的代价（v788 实测）：导航走 respondWith 后，SW → 页面 这一跳是解码后的明文，
       Navigation Timing 的 transferSize 会偏大、并多一次跨进程拷贝（v788 正是为此才放行导航）。
       离线兜底必须能接管导航，二者只能取一 —— 本轮按老板需求取兜底。
       若要拿回 v788 的性能口径：改成
         if (self.navigator.onLine !== false) return;   // 在线零开销放行
       再走下面的 respondWith（此时只有离线那一刻才接管）。
     本轮自测：正常访问一次（让 SW 装好、/error.html 落缓存）→ context.setOffline(true) → 打开 /shop
       → 得到站内错误页（文案「网络连接已断开」），恢复网络后重试正常。 */
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () {
        return caches.match('/error.html').then(function (c) {
          if (c) return c;
          /* 极端情况：连 /error.html 都没缓存到（install 还没跑完就断网）→ 返回一份最小内联提示，仍不走浏览器默认页 */
          return new Response(
            '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>网络连接已断开</title>' +
            '<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Microsoft YaHei",system-ui,sans-serif;background:#f2f7fd;color:#222}' +
            'h1{font-size:18px;font-weight:600;margin:0 0 12px}p{font-size:14px;color:#666;margin:0 0 24px}a{font-size:14px;color:#1976D2}</style></head>' +
            '<body><h1>网络连接已断开</h1><p>请检查网络后重试</p><a href="/">返回导航页</a></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        });
      })
    );
    return;
  }

  /* v542（老板反复反馈"改了看不到"的根因）：JS / CSS 改【网络优先】。
     原来是缓存优先——部署后第一次访问仍然用旧脚本旧样式，要刷新第二次才更新；
     更麻烦的是新 HTML 配旧 JS 会报错。改网络优先后每次拿到最新，断网才回缓存。
     图片/字体继续缓存优先（体积大、不常改名，缓存命中更划算）。 */
  if (/\.(js|css)(\?|$)/i.test(req.url)) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (isCacheable(req, res)) event.waitUntil(putCache(req, res));
        return res;
      }).catch(function () {
        return caches.match(req).then(function (c) { return c || Response.error(); });
      })
    );
    return;
  }

  /* v7.22（S-16）：其余同源 GET 只有「可安全缓存的静态资源」才接管（见 isCacheableRequest）。
     /files/ 下载文件、视频、以及其它非静态资源一律直接 return —— 交还浏览器原生请求。 */
  if (!isCacheableRequest(req)) return;

  // R298：图片 / 字体 / 其它静态资源 → 缓存优先 + 后台更新
  // v797（纯注释修正，逻辑零改动）：原来是「缓存命中直接返回，不发网络请求」——**这是错的**。
  // 实际行为：缓存命中时【先返回缓存、不阻塞页面】，同时**照样发一次** fetch 做后台更新（stale-while-revalidate）。
  // 所以判断"这个资源是否已经落缓存"**不能**看服务端有没有收到请求 —— 命中也一定会有一次请求。
  // 想看是否落缓存，只能查 Cache Storage（caches.match），不能数网络请求。
  // SW 版本升级时 activate 清旧缓存（install 不预缓存），确保代码/图片更新必生效。
  event.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (isCacheable(req, res)) event.waitUntil(putCache(req, res));
        return res;
      }).catch(function () { return cached || Response.error(); });
      return cached || network;
    })
  );
});
