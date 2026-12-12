/**
 * 万能资源圈 Service Worker
 * 缓存策略：
 *  - 页面导航（index/shop/admin/error）→ **完全不拦截**，交还浏览器原生请求（v788，见下方 fetch 里
 *    的详细注释与实测数据：SW 转发会把整页解码后再跨进程交给页面，热加载 transferSize 涨 2~7 倍）。
 *    页面级缓存由 _headers 的 `no-cache, must-revalidate` + 条件请求（304 零字节）负责，全站四页同口径。
 *  - JS / CSS（业务代码频繁改动）→ 网络优先：每次校验拿最新，断网才回缓存。
 *  - 图片等其他静态资源 → 缓存优先 + 后台更新（减少弱网条件下的请求往返）。
 *  - /api/ 一律不缓存，始终走网络。
 *  - 任何非 200、或内容类型为 HTML 的 /assets 响应一律不缓存（防止错误页伪装成脚本/样式）。
 */
/* 变更说明统一维护在《规范》【修订记录】；本文件只保留运行所需代码与最新一条摘要。
   v788：导航请求不再拦截（修热加载 transferSize 涨 2~7 倍），putCache 补 return（缓存写入以前是假的）。 */
const CACHE_NAME = 'wnzyq-1797084353150';

/* v633：原来这里有一份 STATIC_ASSETS 预缓存清单（17 个文件）。install 改成【一个字节都不下】之后
   （见下方 install 注释：预缓存把首屏拖到 9.8 秒），这份清单已经没有任何代码读它，
   留着只会让人以为【改这里就能预缓存】——删掉，缓存完全由 fetch 处理器按需填充。 */

// 安装：**不做批量预缓存**（v585 定稿）
self.addEventListener('install', function (event) {
  /* 这里原本是 Promise.all(STATIC_ASSETS.map(url => cache.add(url))) —— 一次性下几十个文件。
     实测它把首屏拖垮了，而且换几种写法都救不回来：
       ① 立刻预缓存 + skipWaiting：新 SW 接管正在加载的页面，请求全排在缓存写入后面
          → 同一页面 FCP 9836ms，绕开 SW 只有 1504ms（差 6.5 倍）；
       ② 延迟 6 秒再预缓存：刚好撞上页面加载末期，qrcode.min.js（才 8KB）排队 8 秒，DCL 反而到 14 秒；
       ③ 不 skipWaiting + 延迟预缓存：仍受 ①② 的残余影响。
     结论：**install 阶段一个字节都不下**。缓存完全交给 fetch handler 按需填充
     （它本来就是【缓存优先 + 后台静默更新】），用户浏览到哪就缓存到哪：
       · 首访：SW 完全不参与 → 快
       · 二访：访问过的资源都在缓存里 → 快
       · 离线：访问过的页面能用，没访问过的打不开
     代价只有最后一条，换来的是首屏不再慢 6 秒 —— 这个交换明显划算。
     以后要恢复完整离线能力，别放回 install，改成页面空闲时（requestIdleCallback）再分批预热。 */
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

// 判断响应是否可缓存：必须 200，且 /assets 下的脚本/样式绝不允许是 HTML（防止缓存错误页）
function isCacheable(req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return false;
  var url = (req.url || '').split('?')[0];
  if (/\/assets\//.test(url) || /\.(js|css)($|\?)/.test(url)) {
    var ct = res.headers.get('content-type') || '';
    if (/text\/html/i.test(ct)) return false;
  }
  return true;
}

/* v788 修：这里原来**丢掉了 cache.put 的 Promise** ——
   `caches.open().then(cache => { cache.put(req, clone); })` 的回调返回 undefined，
   于是 putCache() 返回的 Promise 在 `cache.put` 真正落盘前就 resolve，
   外面 `event.waitUntil(putCache(...))` 等到的是一句"已开始"，SW 一结束工作线程，
   写缓存就被中断。实测后果：多次访问后 Cache Storage 里只有零星几张图，
   **0 个 HTML / 0 个 JS / 0 个 CSS** —— 所谓"离线可用"其实是 Chromium 的 HTTP 磁盘缓存
   在 stale 回退，换设备/清缓存后离线能力为零（deep-runtime 实测）。
   补上 return，缓存才真的写进去，SW 的离线能力才是真的。 */
function putCache(req, res) {
  var clone = res.clone();
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.put(req, clone);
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
  if (req.mode === 'navigate') return;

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
