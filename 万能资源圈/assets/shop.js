(function(){
/* v336（条7）：变量圈屋开始 */
 /* ============================================
 资源页逻辑
 ============================================ */

 // ---------- DOM ----------
 var shopLogo = document.getElementById('shopLogo');
 var shopNameEl = document.getElementById('shopName');
 var searchInput = document.getElementById('searchInput');
 var categoryBar = document.getElementById('categoryBar');
 var productGrid = document.getElementById('productGrid');
 var emptyTip = document.getElementById('emptyTip');
 var topContactBtn = document.getElementById('topContact');
 var topShareBtn = document.getElementById('topShare');
 var shareMask = document.getElementById('shareMask');
 var shareLinkText = document.getElementById('shareLinkText');
 var shareClose = document.getElementById('shareClose');

 var modalMask = document.getElementById('modalMask');
 var modalCover = document.getElementById('modalCover');
 var modalTitle = document.getElementById('modalTitle');
 var modalPrice = document.getElementById('modalPrice');
 var modalDesc = document.getElementById('modalDesc');
 var modalDetail = document.getElementById('modalDetail');
 var modalMedia = document.getElementById('modalMedia');
 var variantTabs = document.getElementById('variantTabs');
 var variantDetail = document.getElementById('variantDetail');
 var btnContact = document.getElementById('btnContact');
 var btnCloseModal = document.getElementById('btnCloseModal');
 var modalCloseX = document.getElementById('modalCloseX');
 var modalShareX = document.getElementById('modalShareX');

 // ---------- 状态 ----------
 var DATA = { categories: [], products: [], announcement: '', announcementMode: 'always', announcements: [] };
 var currentCat = 0;
 var currentSubCat = 0; // 当前选中的二级分类 id，0=该一级分类下全部
 /* v785（右键【复制链接】的两个直达参数）：initData 里解析、__applyDeepLink 里应用，
    用完清零（一次性），避免后续每次 renderAll 都把用户切回链接里的分类。 */
 var __deepCidWant = 0;
 var __deepAnnWant = '';
 var currentProduct = null;
 var currentVariant = null;
 var usingRemote = false;
 var catIsOverflow = false; // 一级分类是否超出一行（渲染时判断一次）
 var subCatIsOverflow = false; // 二级分类是否超出一行（渲染时判断一次）
 var catExpanded = false; // 一级分类是否展开（保存状态，重新渲染后恢复）
 var subCatExpanded = false; // 二级分类是否展开（保存状态，重新渲染后恢复）

 // v312（用户 10-05 15:21）：根因→后端分页下每次切分类都发网络请求，期间旧内容淡出成空白等待；
 // 修法→分类/搜索/翻页内存缓存——看过的组合(cid+subCid+kw+page)存内存，再切回来立即渲染零等待，后台静默刷新（stale-while-revalidate）。
 // v315（用户 10-05 17:33）：进度条全删——老板不要进度条，要【直接出来】的零等待体验。
 var __pageCache = {}; // key='cid:subCid:kw:page'，value={products,categories,total,totalPages,page,_backendPaged,timestamp}
 var __pageCacheLoading = {};
 var __catsSettingsCached = false; // key同上，value=Promise（防重复请求）
 function __cacheKey(page, cid, subCid, kw) {
 return (cid || 0) + ':' + (subCid || 0) + ':' + (kw || '') + ':' + (page || 1);
 }


 // 弹窗滚动锁（计数器管理，多弹窗叠加时全部关闭才恢复，避免滚轮/滚动失效）
 var __bodyLockCount = 0;
 function setBodyLock(lock) {
 if (window.lockBodyScroll) {
 if (lock) window.lockBodyScroll(true);
 else if (window.syncBodyLock) window.syncBodyLock(); // 关闭时统一重算：还有其他弹窗开着则保持锁定
 else window.lockBodyScroll(false);
 return;
 }
 if (lock) { __bodyLockCount++; } else { __bodyLockCount = Math.max(0, __bodyLockCount - 1); }
 var _locked = __bodyLockCount > 0; document.body.style.overflow = _locked ? 'hidden' : '';
 }

 // 全局默认客服链接（config.js 里配置，没填则按钮隐藏）
 function getDefaultContact() {
 return (typeof SHOP_CONFIG !== 'undefined' && SHOP_CONFIG.defaultContactUrl) || '';
 }

 /* v802 条 A（老板：不输入或为空，对应页面/弹窗就不显示对应的信息）
   设置值落地口径——**逐字沿用**导航页 index.html 的 __hasKey(s,'contact_url')（同一函数名、同一行实现），
   全站只有这一套判断，不另发明第二种：
     ① 接口【真的下发了这个键】→ 用键值，**哪怕是空串**（空串 = 老板在后台主动清空 → 前台不跳转/不显示）
     ② 接口【没这个键】（老库/后端白名单没加）→ 才回落到 getDefaultContact() 出厂默认
   原来的 `settings.contact_url || getDefaultContact()` 把【主动清空】和【从没配过】混成一种处理：
   清空后拿到的是空串（falsy），于是又吃回 config.js 里的出厂企微链接——这就是"清空没生效"的真因。 */
 function __hasKey(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
 function pickContactUrl(settings) {
 if (!__hasKey(settings, 'contact_url')) return getDefaultContact();
 var v = settings.contact_url;
 return String(v === undefined || v === null ? '' : v).trim();
 }
 /* v807（QA 线上实测：资源页客服弹窗副标题永远是出厂那句）：
   资源页原来**完全不消费 contact_sub** —— window.__contactSub 全站只有 index.html 一处赋值，
   shop.js 里 grep 零命中。于是 ui-common 的 __kfTipText() 判 `typeof __contactSub === 'string'` 不成立，
   回落到出厂句"长按图片识别，添加人工客服"。老板把副标题清空后，导航页收掉了、资源页照样显示。
   口径与 index.html:404 一致：【有键就写，空串也写】（空串=主动清空 → ui-common 的 __kfTipApply
   会把那一行 display:none，收行是自动的）；【键不存在才保留原值】，交给 ui-common 的出厂兜底。 */
 function pickContactSub(settings) {
 if (!__hasKey(settings, 'contact_sub')) return window.__contactSub;
 var v = settings.contact_sub;
 return String(v === undefined || v === null ? '' : v).trim();
 }
 /* 消费口径（弹窗按钮/顶栏点击用这个，别再用 `window._globalContact || getDefaultContact()`）：
   _globalContact 已在三个入口按【有键用键值、没键用出厂】解析过，只可能是字符串；
   所以这里仅区分【从没解析过（undefined/null → 给出厂默认）】和【解析结果为空串（老板主动清空 → 不跳转）】。
   若写成 `_globalContact || getDefaultContact()`，空串是 falsy，又会被顶回出厂链接，等于白清。 */
 function resolveGlobalContact() {
 return (typeof window._globalContact === 'string') ? window._globalContact : getDefaultContact();
 }
 /* v802 条 A2（QA 线上实测抓出的漏网，第 2 次及以后加载才复现）：
   从本地缓存回填 _globalContact —— 三个暖缓存/unchanged 入口共用这一条，别再各写各的判断。
   ⚠ 不能写 `if (v) window._globalContact = v;`：空串是假值，老板【主动清空】的场景永远进不来，
   _globalContact 就停在 undefined，resolveGlobalContact() 于是把它当"从没配过"，
   又顶回 config.js 的出厂企微链接 —— 首屏那次是好的、刷新一次就冒头的真因。
   口径与同处三张二维码的 `!== undefined` 完全一致：缓存里有这个键就照抄，空串也照抄。
   （只有【键不存在】= 老库/老 cache 没存过，才保留原值交给出厂兜底。） */
 function applyCachedContactUrl(v) {
 if (v === undefined) return;
 window._globalContact = String(v === null ? '' : v).trim();
 }
 /* v807：同一条缓存回填口径，给 contact_sub 用（unchanged/暖缓存路径最容易漏的就是这类新字段） */
 function applyCachedContactSub(v) {
 if (v === undefined) return;
 window.__contactSub = String(v === null ? '' : v).trim();
 }

 /* v807（QA s24 实测：9 次里 1 次"值都空了但键还显示"）：
    settings 落地时，如果详情弹窗【已经开着】，按钮显隐不会自己重算——updateContactBtn() 全站只有
    4 个调用点（打开详情 / 切类型 ×2 / 广播），settings 落地这条路上一个都没有，于是停在旧状态
    直到关掉重开。这里补一个"只在弹窗开着时才重算"的收口，成本可忽略（闭着时直接 return）。 */
 function __refreshContactBtnIfOpen() {
 try {
 var m = document.getElementById('modalMask');
 if (m && m.classList.contains('open')) updateContactBtn();
 } catch (eC) { if (window.__silent) window.__silent(eC); }
 }
 // ---------- 工具 ----------
 // 图片加载失败占位图（SVG data URL，灰色背景+图片图标）
 /* v336 条9：占位图统一为“感叹号”画风（与公共层一致），全站不再有两种画风 */
 /* v450：占位图不再在本文件存快照（原来加载时把当时的主题版本存成常量，切主题后不跟着变）——统一实时读 window.WN_MEDIA_FALLBACK */

 // 滚动锁已取消（用户要求恢复自由滚动）：即使 ui-common.js 未加载，也不再拦截 touchmove/wheel
 if (!window.lockBodyScroll) {
 window.lockBodyScroll = function (lock) {
 if (lock) { document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'; }
 else { document.body.style.overflow = ''; document.documentElement.style.overflow = ''; }
 };
 window.syncBodyLock = function () { window.lockBodyScroll(document.body.style.overflow === 'hidden'); };
 }

 // logo 加载失败兜底：替换为感叹号占位（与全站一致）
 /* v333 整理：原来这里又定义了一遍 window.__logoFail，把 ui-common.js 里的公共版盖掉
 （两份占位图还不一样）。现统一用公共版一份，logo 加载失败的兜底图全站一致
 （下面 121 行原本就调 window.__logoFail，无需改动）。 */
var __shopFetchInFlight = new Map();
/* v781b（老板：三角 tooltip 文字统一）：折叠/展开三角的提示文案唯一源在 ui-common.js
   （window.__FOLD_TIP / window.__foldTip() / window.__setFoldTip()），本文件不再各写一套。
   这里只做一层取文案的兜底：ui-common.js 万一没部署成功，也用同一句话，绝不退回
   「展开/收起收藏」「展开/收起此文件夹」这类各说各话的老写法。
   注意：静态 HTML（shop.html）里的三角直接写字面量 title="展开或收起"，与这里同源同值。 */
window.__foldTipText = function () {
 try {
 if (typeof window.__foldTip === 'function') { var t = window.__foldTip(); if (t) return t; }
 if (typeof window.__FOLD_TIP === 'string' && window.__FOLD_TIP) return window.__FOLD_TIP;
 } catch (e) { if (window.__silent) window.__silent(e); }
 return '展开或收起';
};
function __dedupFetch(url, opts) {
 /* v343 条5：改走统一取数据通道（超时/重试/去重/凭证由公共层统一负责），这里保持“返回 Response”语义，调用点零改动 */
 opts = opts || {};
 opts.credentials = opts.credentials || 'include';
 var to = (window.WN_CONST && window.WN_CONST.TIMEOUT) || 10000;
 return window.WNApi.request(url, {
 method: opts.method, credentials: opts.credentials, headers: opts.headers,
 body: opts.body, cache: opts.cache, raw: true, timeout: to
 }).then(function (r) {
 if (r && r._net) throw new Error(r.msg || 'network'); /* 网络失败：抛出，交给调用方原有 catch 处理 */
 return r;
 });
 }
 (function () {
 var _sl = document.getElementById('shopLogo'); if (_sl && _sl.complete && _sl.naturalWidth === 0 && String(_sl.getAttribute('src')).indexOf('data:') !== 0) window.__logoFail(_sl); })();
 // 全局媒体加载失败兜底：任何 IMG/VIDEO 加载失败统一替换为感叹号占位（页面加载即注册，与导航页一致）
 if (!window.__mediaErrOnce) {
 window.__mediaErrOnce = 1;
 document.addEventListener('error', function (e) {
 var t = e.target;
 if (!t || !t.tagName || t.dataset.fh) return;
 if (t.tagName === 'IMG') {
 if (t.dataset.lf) return; /* v345 条3：卡片图由 loadImg 处理回退与占位，这里不插手，避免先闪占位符 */
 t.dataset.fh = '1';
 t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail');
 t.style.display = 'block'; t.style.opacity = '1';
 } else if (t.tagName === 'VIDEO') {
 // R81：视频失败不再换感叹号死图，统一兜底卡（可点新窗口打开原链接）
 // R97：无地址不再渲染空卡，直接移除（灰字已全删，无链接卡没有内容）
 t.dataset.fh = '1';
 var _href0 = t.getAttribute('src') || t.currentSrc || '';
 var vf = makeVideoFallback(_href0);
 if (vf && t.parentNode) t.parentNode.replaceChild(vf, t);
 else if (t.parentNode) t.parentNode.removeChild(t);
 }
 }, true);
 document.querySelectorAll('img').forEach(function (im) { if (im.dataset.lf) return; if (im.complete && im.naturalWidth === 0 && im.getAttribute('src') && im.getAttribute('src').indexOf('data:') !== 0) { im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; } });
 }

 // 统一处理富文本内容里的图片/视频加载失败：替换为感叹号占位（全站统一风格，参考导航页）
 function bindMediaFail(root) {
 if (!root) return;
 var imgs = root.querySelectorAll('img');
 for (var i = 0; i < imgs.length; i++) (function (im) {
 if (im.dataset.fh) return;
 im.addEventListener('error', function () {
 im.onerror = null;
 im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail');
 im.style.display = 'block';
 });
 im.addEventListener('load', function () { if (!im.dataset.fh && im.naturalWidth === 0 && String(im.getAttribute('src') || '').indexOf('data:') !== 0) { im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; } });
 var _s = im.getAttribute('src') || '';
 if (!_s || _s.indexOf('data:') === 0 || (im.complete && im.naturalWidth === 0)) {
 im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block';
 }
 })(imgs[i]);
 var vids = root.querySelectorAll('video');
 for (var j = 0; j < vids.length; j++) (function (vd) {
 if (vd.dataset.fh) return;
 vd.addEventListener('error', function () {
 // R81：视频加载失败(多为格式/编码不兼容，如 .mov 在 Chrome/安卓上)不再换成感叹号死图，
 // 改为可操作兜底卡——新窗口打开链接，内容不丢失；R97：无链接直接移除（灰字已全删）
 var vf = makeVideoFallback(_vs || (vd.currentSrc || ''));
 if (vf && vd.parentNode) vd.parentNode.replaceChild(vf, vd);
 else if (vd.parentNode) vd.parentNode.removeChild(vd);
 });
 var _vs = vd.getAttribute('src') || '';
 if (!_vs && !vd.querySelector('source')) {
 // R97：无地址视频不再渲染空卡（灰字已全删，无链接卡没有内容），直接移除元素
 vd.dataset.fh = '1';
 if (vd.parentNode) vd.parentNode.removeChild(vd);
 }
 })(vids[j]);
 }

 // v320（用户 10-05 22:37）：客户端文件卡渲染——文件卡点击下载、文件夹卡展开+全部下载、链接文件夹卡打开跳转
 // v320（用户 10-05 22:37）：客户端文件卡渲染 ｜ v351 全面升级：
 // ①管理端控件（删除×/复制/替换/新增文件/补文件夹/类型切换）一律移除，客户绝对看不到
 // ②没传上去的文件（超限/失败）客户不显示
 // ③每个文件行有明确的【下载】键（客户自选下载哪个），文件夹整包【全部下载】保留
 // ④支持多级嵌套文件夹，每一层都能展开/收起（新内容默认收起）
 function bindFileCards(root) {
 if (!root) return;
 /* 管理端控件客户一律移除 */
 root.querySelectorAll('.fc-admin-only, .file-card-del, .file-card-type-toggle, .fremove, .fc-actions').forEach(function (n) {
 if (n.parentNode) n.parentNode.removeChild(n);
 });
 /* 没传上去的文件客户不显示 */
 root.querySelectorAll('.file-folder-item.oversize').forEach(function (row) {
 if (!row.getAttribute('data-key') && row.parentNode) row.parentNode.removeChild(row);
 });
 var fileCards = root.querySelectorAll('.file-card-wrap[data-file-type="file"]');
 fileCards.forEach(function (card) {
 var a = card.querySelector('a[data-dl]');
 if (!a) return;
 /* v443 条2（老板拍板）：去掉整卡点击代理下载——只有点【下载】键才下载，
 点卡片其他任何地方都不触发（此前点卡片任意位置都会开始下载） */
 });
 function fcBindRow(row) {
 var key = row.getAttribute('data-key');
 if (!key) return;
 /* v443 条2（老板拍板）：去掉整行点击代理下载——只有点行尾【下载】键才下载 */
 /* v380：把文件行的大小与下载键包成一组靠右，与文件夹标题行 .fc-head-meta 视觉统一 */
 var __existingDl = row.querySelector('.fc-dl');
 var __existingSize = row.querySelector('.fsize');
 if (!row.querySelector('.fc-row-meta')) {
 var meta = document.createElement('span');
 meta.className = 'fc-row-meta';
 if (__existingSize) meta.appendChild(__existingSize);
 if (!__existingDl) {
 var dl = document.createElement('button');
 dl.type = 'button'; dl.className = 'fc-dl'; dl.textContent = '下载';
 dl.addEventListener('click', function (e) { e.stopPropagation(); triggerDownload('/files/' + key); });
 meta.appendChild(dl);
 } else {
 meta.appendChild(__existingDl);
 }
 row.appendChild(meta);
 }
 }
 /* 递归绑定一个文件夹列表里的所有层级 */
 function fcBindList(list) {
 Array.prototype.forEach.call(list.children, function (child) {
 if (!child.classList || !child.classList.contains('file-folder-item')) return;
 if (child.classList.contains('is-folder')) {
 var head = child.querySelector(':scope > .fc-row-head');
 var kids = child.querySelector(':scope > .file-folder-list');
 if (head && kids) {
 /* v351：展开/收起的蓝色三角由客户端注入（正文里的按键会被安全净化器剥掉，
 与【全部下载】同一做法）；默认收起=三角朝右，与分类栏同款 */
 if (!head.querySelector('.fc-arrow')) {
 var ar = document.createElement('button');
 ar.type = 'button'; ar.className = 'fc-arrow'; ar.title = window.__foldTipText();
 ar.setAttribute('aria-label', window.__foldTipText());
 ar.innerHTML = '<svg class="fc-arrow-svg toggle-arrow" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
 ar.addEventListener('click', function (e) {
 e.stopPropagation();
 var show = kids.style.display === 'none';
 kids.style.display = show ? 'block' : 'none';
 ar.querySelector('.fc-arrow-svg').style.transform = show ? 'rotate(0deg)' : 'rotate(-90deg)';
 });
 head.appendChild(ar);
 }
 head.style.cursor = 'pointer';
 head.addEventListener('click', function (e) {
 if (e.target.closest('button, a, input')) return;
 var show = kids.style.display === 'none';
 kids.style.display = show ? 'block' : 'none';
 var arr = head.querySelector('.fc-arrow-svg');
 if (arr) arr.style.transform = show ? 'rotate(0deg)' : 'rotate(-90deg)';
 });
 }
 if (kids) fcBindList(kids);
 return;
 }
 fcBindRow(child);
 });
 }
 var folderCards = root.querySelectorAll('.file-card-wrap[data-file-type="folder"]');
 folderCards.forEach(function (card) {
 var list = card.querySelector('[data-folder-list]');
 var header = card.querySelector('.file-card-header');
 if (list) {
 /* v377 修（全系统统一）：客户详情里的文件夹卡此前【默认展开、三角朝下且用 180° 反向旋转】，
 与后台编辑器内的文件卡（默认收起、三角朝右）以及分类栏/二级栏/最近浏览的三角口径全都不一样。
 现在统一：默认收起（与后台同款）+ 三角语义同款（收起 -90° 朝右 / 展开 0° 朝下）。 */
 if (list.style.display !== 'block') list.style.display = 'none';
 if (header) {
 /* v380 条14：顶层 folder header 里的静态三角（.fc-arrow-static）可能只是空占位 span，
 统一注入 SVG，确保客户页折叠箭头可见且与后台/分类栏同款。 */
 var __fcArrowHolder = header.querySelector('.fc-arrow, .fc-arrow-static');
 if (__fcArrowHolder && !__fcArrowHolder.querySelector('svg')) {
 __fcArrowHolder.innerHTML = '<svg class="fc-arrow-svg toggle-arrow" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
 }
 var __fcArrow = header.querySelector('.fc-arrow-svg, .toggle-arrow, svg');
 if (__fcArrow) __fcArrow.style.transform = 'rotate(-90deg)'; /* 收起：朝右（全站同款） */
 header.style.cursor = 'pointer';
 header.addEventListener('click', function (e) {
 if (e.target.closest('button, a, input')) return; /* v336 条162：链接/输入也不冒泡 */
 var show = list.style.display === 'none';
 list.style.display = show ? 'block' : 'none';
 var arrow = header.querySelector('.fc-arrow-svg, .toggle-arrow, svg');
 if (arrow) arrow.style.transform = show ? 'rotate(0deg)' : 'rotate(-90deg)'; /* 展开朝下 / 收起朝右 */
 });
 }
 /* v378（老板拍板）：文件夹标题行与文件行同款——右侧【总大小＋下载】绑成一组；
 原列表底部的【全部下载】整键并入标题行下载键（同一功能不再出现两份） */
 fcBindList(list);
 if (header && !header.querySelector('.fc-head-meta')) {
 var __fcKeys = function () {
 var ks = [];
 list.querySelectorAll('.file-folder-item:not(.is-folder)').forEach(function (row) {
 var k = row.getAttribute('data-key');
 if (k) ks.push(k);
 });
 return ks;
 };
 var __fcTotal = 0;
 list.querySelectorAll('.file-folder-item:not(.is-folder)[data-size]').forEach(function (row) {
 var n = Number(row.getAttribute('data-size')); if (n > 0) __fcTotal += n;
 });
 var __fmtSize = function (n) { if (!(n > 0)) return ''; if (n >= 1073741824) return (n / 1073741824).toFixed(1) + 'GB'; if (n >= 1048576) return (n / 1048576).toFixed(1) + 'MB'; if (n >= 1024) return Math.round(n / 1024) + 'KB'; return n + 'B'; };
 var meta = document.createElement('span'); meta.className = 'fc-head-meta';
 if (__fcTotal > 0) { var sz = document.createElement('span'); sz.className = 'fsize'; sz.textContent = __fmtSize(__fcTotal); meta.appendChild(sz); }
 var dlAll = document.createElement('button'); dlAll.type = 'button'; dlAll.className = 'fc-dl'; dlAll.textContent = '下载';
 dlAll.title = '下载本文件夹全部文件';
 dlAll.addEventListener('click', function (e) {
 e.stopPropagation();
 var ks = __fcKeys();
 ks.forEach(function (key, idx) { setTimeout(function () { triggerDownload('/files/' + key); }, idx * 300); });
 });
 meta.appendChild(dlAll);
 var __arrowHolder = header.querySelector('.fc-arrow');
 if (__arrowHolder) header.insertBefore(meta, __arrowHolder); else header.appendChild(meta);
 }
 } else {
 // 链接型文件夹卡：添加【打开】按钮
 if (!card.querySelector('.file-folder-open')) {
 var linkA = card.querySelector('a[data-dl]');
 var url = linkA ? linkA.getAttribute('href') : '';
 if (url) {
 var openWrap = document.createElement('div');
 openWrap.className = 'file-folder-open';
 var openBtn = document.createElement('a');
 openBtn.href = url;
 openBtn.target = '_blank';
 openBtn.rel = 'noopener noreferrer';
 openBtn.textContent = '打开';
 openWrap.appendChild(openBtn);
 card.appendChild(openWrap);
 }
 }
 }
 });
 }

 function triggerDownload(url) {
 var a = document.createElement('a');
 a.href = url;
 a.download = '';
 a.style.display = 'none';
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 }

 // R81：视频加载失败/无地址的统一兜底卡（全站三处兜底逻辑共用）
 // R97 定稿（用户）：卡内灰字全部删除——只留按键
 // 【点击在新窗口播放视频】，flex column 纵横居中=按键天然上下左右居中；
 // 无链接（含无地址视频）不再渲染空卡，返回 null 由调用方直接移除元素（回 R91 口径）
 function makeVideoFallback(href) {
 var u = href && String(href).trim();
 if (!u) return null;
 var vf = document.createElement('div');
 vf.className = 'video-fallback';
 vf.setAttribute('contenteditable', 'false'); // R144：兜底卡是按键不是可编辑内容（与 admin.js 同步）
 var vl = document.createElement('a');
 vl.className = 'vf-link';
 vl.href = u;
 vl.target = '_blank';
 vl.rel = 'noopener';
 vl.textContent = '点击在新窗口播放视频';
 vf.appendChild(vl);
 return vf;
 }

 /* R304 P18（用户 09-30 02:00 拍板【列表和管理页用小图】）：小图 URL 由原图派生——图仓图片
 （/img/images//uuid.ext）的固定小图为同目录 uuid_t.webp（上传封面时前端 canvas 生成、
 与原图同请求一起存储；管理页后台首次访问会自动给存量旧图补生成）。外链图派生不出小图，
 原样返回，读取侧无差别处理。 */
 /* v692：资源页卡片不再自己派生小图（改用服务端下发的 p.thumb，见 buildProductCard），
 这里的本地别名因此删掉——派生规则的唯一真源仍是 ui-common.js 的 window.__thumbOf，
 管理页（admin-shell/admin-list）照旧在用它。 */

 function loadImg(img, src, fallbackSrc) {
 img.dataset.lf = '1'; /* v345 条3：标记为“由 loadImg 接管”，全局兜底不再抢先换成占位符（避免闪一下） */ /* R304 P18：fallbackSrc=小图加载失败先回退的原图；不传（详情弹窗/轮播走原图）行为与原先完全一致 */
 /* v371c 条14：无封面资源不再走加载链路——不注册 onload/onerror、不播入场动画，
 立即定型占位（重渲染/切分类回来都零闪烁）。“闪几次”根源=占位图每次重渲染重播 img-in 入场动画 */
 if (!src) {
 try { img.onerror = null; img.onload = null; } catch (e0) { if (window.__silent) window.__silent(e0); }
 img.src = window.WN_MEDIA_FALLBACK;
 if (img.classList) { img.classList.add('media-fail'); img.classList.remove('m-loading', 'img-in'); }
 img.style.display = 'block'; img.style.opacity = '1';
 return;
 }
 if (img.getAttribute('src') === src && img.src && img.complete) { img.style.display = 'block'; img.style.opacity = '1'; return; }
 img.decoding = 'async'; img.loading = 'lazy'; /* R193c ⑩：异步解码——解码不占主线程，列表图多时滑动更跟手 */
 /* R304 P14（用户 09-30 02:00 拍板【按我的思路做，应用到全系统页面，只有翻页才加载翻页后的内容数据】）：
 整条 lazy 退役（R231 条5）——当前页图片全部一起加载，翻到下一页才加载下一页的图片；不做【滚动到附近才加载】 */
 img.onerror = function () {
 /* R304 P18：小图 404（存量旧图还没补到小图）先回退原图，不能空图；原图也失败才走占位符 */
 if (fallbackSrc && this.getAttribute('src') !== fallbackSrc) { this.src = fallbackSrc; return; }
 this.onerror = null; // 防止占位图也加载失败导致死循环
 this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) { this.classList.add('media-fail'); this.classList.remove('m-loading'); } this.style.opacity = '1';
 this.style.display = 'block';
 };
 img.onload = function () { this.style.display = 'block'; this.style.opacity = '1'; if (this.classList) this.classList.remove('m-loading'); if (!window.__swipeCommitting && !window.__fastNav) this.classList.add('img-in'); }; /* v405b 条14-C：秒出导航不播图片入场 */ /* v375：滑切提交期图片直接落定不播入场（防闪动） */ /* R183 条2：图片入场动画（同二维码 kfQrIn 口径）；R215 条9：摘除居中加载槽 */
 /* v781b（老板：加载过程中只有闪光）：只有【这个 img 之前已经挂过图】（=换 src）才需要先透明，
    那是 R208 防「img 元素复用、旧图闪现」的保险，必须保留。
    首次挂图（卡片新建的 img、弹窗封面第一次打开时还没有 src）没有旧图可闪，
    此时若也压成 opacity:0，整块元素连流光背景都看不见 → 屏幕上就是一片空白，
    正是老板说的「加载中什么都没有」。所以这一支保持不透明，让 .m-loading / .wn-lqip 的流光露出来。 */
 var __freshImg = !img.getAttribute('src');
 if (img.classList && img.classList.contains('modal-cover')) img.classList.add('m-loading'); /* R215 条9：封面加载期固定 16:9 居中槽，首帧不再靠左 */
 if (!__freshImg) img.style.opacity = '0'; /* R208：换图前先透明，防旧图闪现（首次挂图不走这支） */
 img.src = src || window.WN_MEDIA_FALLBACK;
 /* R280（老板 09-28 00:35 ①）：封面改固定展示框（CSS 定宽高 + contain）——框尺寸恒定，
 加载前后布局天然零收敛，R258 按 16:9 加载槽比例内联定型的补丁（与固定框冲突）整体退役。 */
 // R93：封面缺省/加载失败回退感叹号占位（R91 文字版已被用户否决回退）
 if (!src) { img.src = window.WN_MEDIA_FALLBACK; if (img && img.classList) { img.classList.add('media-fail'); img.classList.remove('m-loading'); } img.style.display = 'block'; img.style.opacity = '1'; }
 /* R213 P2⑦（质检 R212）：R191 时代的旧媒体回退注释尸体已删（全局兜底已上移至脚本顶部统一注册） */
 }

 // 价格格式化：0 或空返回 ''（免费不显示），整数显示 ¥99，小数显示 ¥99.00

 // HTML 安全过滤：只允许安全标签和属性，移除 script/事件/javascript: 协议
 // 用于资源描述和类型描述，支持 <a href="链接">超链接</a>、图片、视频

 // v296（用户 10-04 03:01）：引用块置顶复制按键
 // v327：实现抽到 ui-common.js（window.bindQuoteCopyButtons）——资源页与后台预览弹窗共用同一份，
 // 以后改复制交互只改公共层一处，资源页/预览自动同步（用户要求：预览效果时刻跟上改动）。
 // v335 修：这里原本留了一个同名的转发函数，而且写在了页面脚本的最外层——浏览器会把最外层的
 // 函数声明直接挂到 window 上，把公共层那份真实现覆盖掉，变成“自己调用自己”的死循环。
 // 点开资源详情时页面直接报错（Maximum call stack size exceeded），弹窗功能残缺。
 // 现在整段删掉，页面内直接用公共层那份（调用处写法不变，会自动找到公共实现）。

 function sanitizeHTML(html) { return window.__sanitizeHTML ? window.__sanitizeHTML(html) : ""; } /* v336 条4：转发公共安检 */

 // 数据统计：记录资源浏览/咨询客服/资源码解锁/新增收藏事件，发送到后端
 // 仅在使用远程 API 时记录，本地环境不记录
 // v732：新增 type='favorite'（收藏热度）。硬性要求——发了就不管：不 await、不阻塞、catch 静默，
 // 上报失败绝不影响星标状态、不弹错。
 function track(pid, type) {
 if (window.__pvMode) return; /* v518：后台预览不写统计 */
 if (!usingRemote || !pid) return;
 try {
 fetch('/api/track', {
 method: 'POST',
 credentials: 'include', /* v346 条7：补登录凭证——后端靠 Cookie 判定"管理员自己访问不计入统计"，此前漏带导致管理员访问也被计入 */
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ product_id: pid, type: type })
 }).catch(function () { /* v732：静默——埋点失败不能冒泡到收藏流程 */ });
 } catch (e) { /* 忽略统计错误，不影响用户体验 */ }
 }


 /* ===== v439 #72 分享卡片动态化 + #89 桌面引导 + #90 离线横幅 ===== */
 (function () {
 /* #72：详情数据到达后，og/twitter meta 换成该资源封面+标题 */
 window.__ogDynamic = function (p) {
 try {
 if (!p) return;
 var set = function (sel, val) { var m = document.querySelector(sel); if (m && val) m.setAttribute('content', val); };
 set('meta[property="og:title"]', (p.title || '') + '，万能资源圈');
 set('meta[name="description"]', p.desc || '');
 set('meta[property="og:description"]', p.desc || '');
 var cover = p.img || (p.coverImages && p.coverImages[0]) || '';
 if (cover) { set('meta[property="og:image"]', cover); set('meta[name="twitter:image"]', cover); }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 };
 /* #90：离线横幅 */
 var ob = document.createElement('div');
 ob.className = 'offline-banner';
 ob.textContent = '当前离线，正在显示缓存内容'; /* busy-ok: 离线横幅 <div class="offline-banner">，不是按钮 */
 ob.style.cssText = 'display:none;position:sticky;top:0;z-index:120;background:#c62828;color:#fff;text-align:center;font-size:12px;padding:5px 8px;';
 document.body.insertBefore(ob, document.body.firstChild);
 var syncNet = function () { ob.style.display = navigator.onLine ? 'none' : 'block'; };
 window.addEventListener('online', syncNet); window.addEventListener('offline', syncNet); syncNet();
 /* #89 C 方案（拍板版）：每 10 次访问提示一次【添加到桌面】，已安装不提示。
 复用全站顶部提示条 .ui-toast 统一样式（顶部居中+下落入场），条本身可点=触发安装，6 秒自动消失 */
 var __a2dPrompt = null;
 var __a2dShownThisVisit = false;
 var __a2dQualified = false; /* 本次访问是否到提示节点（每 10 次）——安装事件晚到时凭它补提示 */
 function a2dInstalled() {
 try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e0) { return false; }
 }
 function tryA2D() {
 if (!__a2dQualified || __a2dShownThisVisit || !__a2dPrompt || a2dInstalled() || document.getElementById('a2dToast')) return;
 try { if (localStorage.getItem('wnzyq_a2d_ok') || localStorage.getItem('wnzyq_a2d_never')) return; } catch (eA) {}
 __a2dShownThisVisit = true; /* 确认能显示才置位（安装事件晚到不丢提示） */
 var t = document.createElement('div');
 t.className = 'ui-toast'; t.id = 'a2dToast';
 t.style.pointerEvents = 'auto'; /* 可点击（默认 none） */
 t.style.cursor = 'pointer';
 t.style.gap = '10px';
 var main = document.createElement('span');
 main.textContent = '添加到桌面，点击可直达';
 var never = document.createElement('span');
 never.textContent = '不再提示';
 /* v617（老板 11-13：不喜欢下划线）：原来这里是 text-decoration:underline，
 现在改成同色浅一点的次要按钮样式——不用下划线也能看出是可点的。 */
 never.style.cssText = 'color:var(--text-light);font-size:12px;opacity:.85;flex:none;padding:0 2px';
 t.appendChild(main); t.appendChild(never);
 t.setAttribute('role', 'button'); t.setAttribute('tabindex', '0');
 var gone = false;
 var dismiss = function () {
 if (gone) return; gone = true;
 try { t.classList.add('leaving'); } catch (e1) {}
 setTimeout(function () { try { t.parentNode.removeChild(t); } catch (e2) {} }, 300);
 };
 var go = function () {
 dismiss();
 try { __a2dPrompt.prompt(); } catch (e3) { if (window.__silent) window.__silent(e3); }
 __a2dPrompt = null;
 };
 var neverFn = function (e) {
 if (e) { e.stopPropagation(); e.preventDefault(); }
 try { localStorage.setItem('wnzyq_a2d_never', '1'); } catch (e7) {}
 dismiss(); /* 永久关闭：之后任何整十节点都不再弹 */
 };
 main.addEventListener('click', go); /* 点文字=安装 */
 t.addEventListener('click', function (e) { if (e.target === t) go(); }); /* 点条空白处也=安装 */
 never.addEventListener('click', neverFn); /* 点【不再提示】=永久关闭 */
 t.addEventListener('keydown', function (e4) { if (e4.key === 'Enter' || e4.key === ' ') { e4.preventDefault(); go(); } });
 document.body.appendChild(t);
 if (window.__haptic) window.__haptic();
 setTimeout(dismiss, 6000); /* 提示一下：6 秒自动走 */
 }
 window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); __a2dPrompt = e; tryA2D(); });
 window.addEventListener('appinstalled', function () { __a2dPrompt = null; try { localStorage.setItem('wnzyq_a2d_ok', '1'); } catch (e5) {} }); /* 已安装后永不再提 */
 (function a2dVisit() {
 try {
 if (a2dInstalled()) return; /* 已安装（从桌面图标打开）不提示也不计数 */
 try { if (localStorage.getItem('wnzyq_a2d_never')) return; } catch (eN) {} /* 用户点过【不再提示】→ 永久静默 */
 /* 卸载检测：曾标记【装过】但桌面图标已不在 → 清除永久标记，恢复每 10 次提醒循环 */
 if (localStorage.getItem('wnzyq_a2d_ok') && !a2dInstalled()) localStorage.removeItem('wnzyq_a2d_ok');
 if (localStorage.getItem('wnzyq_a2d_ok')) return; /* 装过的老用户永不再提 */
 var v = parseInt(localStorage.getItem('wnzyq_visits') || '0', 10) || 0;
 v += 1;
 localStorage.setItem('wnzyq_visits', String(v));
 if (v % 10 !== 0) return; /* 每 10 次访问提示一次（第 10/20/30次） */
 __a2dQualified = true;
 tryA2D();
 } catch (e6) { if (window.__silent) window.__silent(e6); }
 })();
 })();
 // ---------- 渲染平台信息 ----------
 // 纯渲染：店铺名优先用线上设置（DATA.shopName，由 fetchRemote 统一拉取），
 // 其次 config.js 兜底。（修复：原先这里单独再请求一次 /api/settings，与 fetchRemote
 // 里的同一个接口重复——每次进页面 settings 被请求两次，浪费流量且两次结果可能不一致）
 function renderShopInfo() {
 var cfg = (typeof SHOP_CONFIG !== 'undefined') ? SHOP_CONFIG : null;
 var name = DATA.shopName || (cfg && cfg.shopName) || '';
 /* R19：默认品牌名（未自定义店铺名）时顶栏显示【万能资源圈，资源】（页面名称统一）；
 自定义过店铺名则尊重自定义值，浏览器标题保持 品牌/店铺名+【，资源】不重复拼接
 v627 P3：页面名里的中点符号不合规（规范 16.12 第 6 条），改中文逗号 */
 var isDefault = !name || name === '万能资源圈';
 /* v631j（老板 02:17 定夺：界面全退，只保留逻辑）——页面名恢复中点写法 */
 shopNameEl.textContent = isDefault ? '万能资源圈・资源' : name;
 document.title = (isDefault ? '万能资源圈' : name) + '・资源';
 /* logo 已写死本地 assets/images/logo.png（与管理页同款，解析即加载），不再由 JS 覆盖，避免刷新闪动 */
 /* logo 由 HTML 直接加载显示，失败时全局感叹号占位兜底，JS 不再干预 */
 }

 // ---------- 渲染分类 ----------
 // ---------- 渲染分类（一级） ----------
 // 平台公告渲染（多公告项，管理页设置；为空则不显示）——弹窗形式，顶部小项切换
 // 公告弹窗统一关闭（× / 遮罩 / 确定复用同一逻辑）
 function closeAnnModal() {
 var m = document.getElementById('annModal'); if (m) m.classList.remove('open');
 if (window.setBodyLock) setBodyLock(false);
 window.__annShown = false; window.__annDismissed = true;
 // R256：关闭后重置骨架显示，下次打开时骨架先显示
 var _annSkel = document.getElementById('annSkeleton'); if (_annSkel) _annSkel.style.display = '';
 try { document.querySelectorAll('#annModal video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* v386：手动打开公告弹窗（顶栏【公告】键）——复用现有渲染链；数据未就绪时走骨架窗（同自动弹出口径），
 mode=off / 空公告时 renderAnnContent 会自动关掉不空弹 */
 window.openAnnModal = function () {
 var m = document.getElementById('annModal'); if (!m) return;
 try {
 m.classList.add('open');
 if (window.setBodyLock) setBodyLock(true);
 window.__annShown = true;
 renderAnnContent();
 showAnnDefault();
 /* v634：下面这行【记当前显示那条】保留——它内部传 silent（不上报阅读统计），
 只负责让标题页签红点与默认正文一致；批量全读由 showAnnDefault 里的 __annMarkAllRead 完成。
 真实阅读上报仍只在【点开子页签】时发生（第 620 行，不传 silent）。 */
 if (window.__annMarkActiveRead) window.__annMarkActiveRead();
 } catch (e) { if (window.__silent) window.__silent(e); }
 if (window.__haptic) window.__haptic();
 };
 /* ===== v779 公告右键的三件套（18.7o【公告：展开全文 / 复制标题 / 复制内容】）=====
    实测：右键菜单绑在 `.ann-item, .ann-title` 上，实际只有弹窗里那个叫【公告】的页签命中——
    【展开全文】只是点了页签，【复制标题】【复制内容】复制的都是"公告"两个字；顶栏铃铛与正文没有菜单。
    公告的真标题/真正文只有本闭包里的 DATA 拿得到，所以同样按 getter 开桥给文件后部的右键段用：
      window.__annTextOf(id)  → { title, text }（text 已去标签、保留换行）
      window.__annOpenById(id)→ 打开弹窗并切到那条 + 展开被折叠的页签行 + 正文回到顶部 */
 /* v784 修（老板实测：三个入口右键【复制标题】都只复制到"公告"两个字）：
    根因是 annId 传空 → 一律落到"默认那条一级公告"，而那条公告的 title 在库里就写着【公告】
    （历史默认标题，等于没标题）→ a.title || '公告' 恒等于"公告"。三处必须一起修：
     ① 渲染公告时把该条的 id 写进 #annBody 的 dataset（下方 showAnnDefault / renderAnnContent /
        子弹页签点击三处都写），正文区域从此"知道自己正在显示哪一条"；
     ② id 传空时先问 #annBody 正在显示的那条，问不到才退回一级公告；
     ③ 标题兜底绝不再返回"公告"两个字 —— 空标题或标题就是【公告】时，用正文前 20 字，
        正文也空才给可识别占位【（无标题公告）】。 */
 function __annTitleOf(a, plainText) {
  var t = String((a && a.title) || '').replace(/\s+/g, ' ').trim();
  /* 标题就是【公告】= 后台没起名，和空标题同义（老板口径：这是选项名，不是标题） */
  if (t && t !== '公告') return t;
  var p = String(plainText || '').replace(/\s+/g, ' ').trim();
  if (p) return p.slice(0, 20) + (p.length > 20 ? '…' : '');
  return '（无标题公告）';
 }
 window.__annTextOf = function (annId) {
  var list = (DATA && DATA.announcements) || [];
  var id = String(annId == null ? '' : annId);
  /* ① id 没传：用【正文区正在显示的那条】的真实 id（渲染时写进 dataset，比"猜一级公告"准） */
  if (!id) {
   var _bdNow = document.getElementById('annBody');
   id = String((_bdNow && _bdNow.dataset && _bdNow.dataset.annId) || '');
  }
  var a = null, i;
  for (i = 0; i < list.length; i++) { if (String((list[i] || {}).id) === id) { a = list[i]; break; } }
  /* ② 还没有任何展示过（数据集里也没有）：才退回一级公告 */
  if (!a && !id) {
   for (i = 0; i < list.length; i++) { if (Number(list[i] && list[i].level) === 1) { a = list[i]; break; } }
   if (!a) a = list[0] || null;
  }
  if (!a) {
   var _legacy = __annPlain(String((DATA && DATA.announcement) || ''));
   return { title: __annTitleOf(null, _legacy), text: _legacy };
  }
  var _body = __annPlain(String(a.content || ''));
  return { title: __annTitleOf(a, _body), text: _body };
 };
 /* 公告正文 HTML → 纯文本：块级标签换行、实体还原、空白归一（复制出去粘到微信是一条完整的话） */
 function __annPlain(html) {
  var s = String(html || '');
  s = s.replace(/<br\s*\/?>/gi, '\n')
   .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
   .replace(/<li[^>]*>/gi, '· ')
   .replace(/<[^>]*>/g, '')
   .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  s = s.replace(/[ \t\u00a0]+/g, ' ').replace(/\n{3,}/g, '\n\n');
  return s.split('\n').map(function (x) { return x.trim(); }).join('\n').trim();
 }
 window.__annOpenById = function (annId) {
  try {
   var id = String(annId == null ? '' : annId);
   if (window.openAnnModal) window.openAnnModal();
   /* 页签行被折叠时先展开，否则"展开全文"之后那条公告还是看不见 */
   var fold = document.getElementById('annTabsFold');
   if (fold && fold.getAttribute('aria-expanded') === 'false' && !fold.hidden) { try { fold.click(); } catch (eF) { if (window.__silent) window.__silent(eF); } }
   var tabs = document.querySelectorAll('#annTabs .ann-tab');
   var hit = null, i;
   for (i = 0; i < tabs.length; i++) { if (String((tabs[i].dataset || {}).annId) === id) { hit = tabs[i]; break; } }
   if (hit) hit.click();
   else { var tt = document.getElementById('annTitleTab'); if (tt) tt.click(); }
   var bd = document.getElementById('annBody');
   if (bd) bd.scrollTop = 0;
   return true;
  } catch (e) { if (window.__silent) window.__silent(e); return false; }
 };
 /* v785（右键新增【复制链接】）：公告的直达链接要带 id —— ?ann=ID 进站会打开这一条。
    解析口径与 __annTextOf 完全一致（① 传了就用传的 ② 正文区 dataset ③ 激活子页签 ④ 标题页签
    ⑤ 最后退回一级公告），所以右键【复制链接】复制到的就是"用户眼前这条"。 */
 window.__annIdOf = function (annId) {
  try {
   var list = (DATA && DATA.announcements) || [];
   var id = String(annId == null ? '' : annId);
   var hitOf = function (want) {
    for (var i = 0; i < list.length; i++) { if (String((list[i] || {}).id) === String(want)) return String(want); }
    return '';
   };
   if (id) { var got = hitOf(id); if (got) return got; }
   var bd0 = document.getElementById('annBody');
   var own = String((bd0 && bd0.dataset && bd0.dataset.annId) || '');
   if (own && hitOf(own)) return own;
   var act = document.querySelector('#annTabs .ann-tab.active');
   var actId = String((act && act.dataset && act.dataset.annId) || '');
   if (actId && hitOf(actId)) return actId;
   var tt0 = document.getElementById('annTitleTab');
   var ttId = String((tt0 && tt0.dataset && tt0.dataset.annId) || '');
   if (ttId && hitOf(ttId)) return ttId;
   for (var j = 0; j < list.length; j++) { if (Number(list[j] && list[j].level) === 1) return String(list[j].id); }
   return list.length ? String(list[0].id) : '';
  } catch (e) { if (window.__silent) window.__silent(e); return ''; }
 };
 // 默认公告（一级公告）展示：选中"公告"标题，内容渲染到正文区
 function showAnnDefault() {
 /* v438b：仅公告弹窗真的打开（用户在看）才记已读——页面加载时的静默渲染不算【看过】，否则顶栏红点永远不亮 */
 /* v634（老板 11-20 拍板，恢复 v551 口径）：开窗即【全部看过】——遍历所有公告一次性标记已读，顶栏红点立刻灭。
 两个细节（见 __annMarkAllRead 定义处）：
 ① 批量标记不上报阅读统计——__annMarkRead(id, silent) 的 silent 控制 track(num,'ann_read')；
 批量全读若逐条上报，3 条公告会变成 3 次【被阅读】，统计虚高。__annMarkAllRead 本身不调 track，
 天然满足；真实阅读上报仍只在【点开子页签】时发生（第 620 行，不传 silent）。
 ② 红点刷新不能进循环——__annMarkRead 每次都会调 __annUnread()，循环 3 次就刷 3 次。
 这里复用 v551 就写好的 __annMarkAllRead：内部一次写入 localStorage、结尾只刷新一次红点。 */
 try { var _amOpen = (document.getElementById('annModal') || {}).classList && document.getElementById('annModal').classList.contains('open'); if (_amOpen && window.__annMarkAllRead) window.__annMarkAllRead(); } catch (e0) { if (window.__silent) window.__silent(e0); }
 var l = DATA.announcements || []; /* v352 修：原读 window.DATA（从未赋值，恒 undefined）→ 点大标题永远静默返回；改用本模块的 DATA */
 var d = l.find(function (x) { return x.level === 1; }) || l[0];
 if (!d) return;
 try { var _tt = document.getElementById('annTitleTab'); if (_tt) { _tt.dataset.annId = String(d.id); if (window.__annUnread) window.__annUnread(); } } catch (e0) { if (window.__silent) window.__silent(e0); } /* v438：标题页签红点亮起依据 */
 var bd = document.getElementById('annBody');
 /* v784：把"正文区现在显示的是哪一条"写进 dataset —— 右键【复制标题】按它取真标题 */
 if (bd) { try { bd.dataset.annId = String(d.id); } catch (eD) { if (window.__silent) window.__silent(eD); } }
 if (bd) { var _c3 = sanitizeHTML(d.content || ''); bd.innerHTML = _c3 || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(bd); bindLightbox(bd);
 bindQuoteCopyButtons(bd); bindFileCards(bd); } // v303 + v320
 var tt = document.getElementById('annTitleTab'); if (tt) tt.classList.add('active');
 document.querySelectorAll('#annTabs .ann-tab').forEach(function (x) { x.classList.remove('active'); });
 }
 // 公告内容渲染（tabs + 默认选中 + 默认内容）：抽出为独立函数，弹窗已打开而数据后到（首次访问先弹窗后接口返回）时也可刷新
 /* v786 修【幻影全局·6】：本函数首行原来写的是 clearTimeout(window.__annSkelT)，
    而全仓 0 处给 window.__annSkelT 赋过值 → 恒等于 clearTimeout(undefined)，整段清理是空操作。
    真相是：v587（用户 11-08 定稿「判定出真的有公告之前，一个像素都不显示」）之后，
    骨架延迟 250ms 显示的定时器已经被删干净了，这里成了无主的遗留清理口。
    修法：改为模块级局部变量并默认 null —— 语义不变（当前恒为无定时器），但不再是幻影全局读；
    以后若有人重新引入"延迟显示骨架"，在这里 set/clear 同一个局部变量就自洽。 */
 var __annSkelT = null;
 function renderAnnContent() {
 /* v799（预览态数据唯一来源）：后台公告预览发过来的整张表存在 window.__annPvList 里。
 预览期间本页自己的接口数据可能晚到、?ann= 直达链也可能再触发一次重画 —— 一旦重画就读 DATA.announcements，
 而那份随时可能被打回库里版本（老板还没保存的修改就白改了）。所以在这里把它重新认回预览表。 */
 if (window.__pvMode && window.__annPvList) DATA.announcements = window.__annPvList;
 /* v409 条2：收骨架搬进本函数首行——原收骨架只在弹窗流程函数里，数据迟到走【直接刷新】路径时
 内容填上了、骨架没人收（老板实拍：公告内容下面挂着骨架半天不消失）
 v413 条2：同时清掉延迟显示定时器——数据先到就永远不显示骨架 */
 clearTimeout(__annSkelT);
 var _annSkel = document.getElementById('annSkeleton'); if (_annSkel) _annSkel.style.display = 'none';
 var list = DATA.announcements || [];
 /* v496：渲染时也优先用【有真内容】的那几条——否则默认选中的往往是只有占位图的那条，
 弹窗里就挂着一张灰色占位图（老板反馈的【打开就是空公告】）。全都为空时才退回原样，
 让手动打开能看到【该公告暂无内容】的状态提示。 */
 var _annReal = list.filter(__annHasContent);
 /* v608（老板 11-12 第 9 条【新加的公告不显示】）：这里原来把【没有正文的公告】整条丢掉——
 只要库里有一条带正文的，新建但还没写正文的那条就永远不出现（老板看到的就是这个）。
 改成：一条都不丢，只把【有正文的】稳定地排到前面，这样默认选中仍然是有内容的那条。 */
 if (_annReal.length && _annReal.length < list.length) {
 var _annIdx = {};
 _annReal.forEach(function (x, i2) { _annIdx[String(x.id)] = i2; });
 list = list.map(function (x, i2) { return { x: x, i: i2, has: __annHasContent(x) ? 0 : 1 }; })
 .sort(function (p1, p2) { return p1.has - p2.has || p1.i - p2.i; })
 .map(function (o) { return o.x; });
 }
 /* v499：这条【默认公告】本身也要判空——否则补进去一条空公告，弹窗就成了【该公告暂无内容】 */
 if (!list.some(function (x) { return x.level === 1; })) {
 var _defA = { id: 'def', title: '公告', content: DATA.announcement || '', hidden: 0, sort: 0, level: 1 };
 if (__annHasContent(_defA)) list = [_defA].concat(list);
 }
 // 渲染小项 tabs（仅多条时显示）
 var tabs = document.getElementById('annTabs');
 if (tabs) {
 tabs.innerHTML = '';
 var subs = list.filter(function (x) { return x.level !== 1; }); if (subs.length) {
 subs.forEach(function (a, i) {
 var t = document.createElement('button');
 t.type = 'button';
 t.className = 'ann-tab';
 t.setAttribute('data-noico', '1'); /* v590：页签不参与【自动配图标】——补图标会重写按钮内容，红点会被吃掉 */
 t.textContent = a.title || '公告';
 t.dataset.annId = String(a.id); /* v438：页签级未读红点 */
 var _ad = document.createElement('i'); _ad.className = 'dot-badge'; _ad.hidden = true; t.appendChild(_ad);
 t.addEventListener('click', function () { try {
 if (window.__annMarkRead) window.__annMarkRead(a.id); /* v438：看过该公告=红点消失 */
 if (__annTransitioning) return; /* R243（用户 09-22 23:18）：条37 淡出期间防重复 */
 __annTransitioning = true;
 var ts = document.querySelectorAll('#annTabs .ann-tab');
 ts.forEach(function (x) { x.classList.remove('active'); }); var tt = document.getElementById('annTitleTab'); if (tt) tt.classList.remove('active');
 t.classList.add('active');
 /* v783：选中的公告页签若被横滑挤出可视区，先把它居中滚进来，否则"看着没选中" */
 __scrollIntoCenter(t);
 var bd = document.getElementById('annBody');
 if (bd) {
 bd.classList.add('ann-body-fade-out'); /* R243（用户 09-22 23:18）：条37 旧内容淡出 */
 /* v784：切换页签 = 换"正在显示的那条"，dataset 同步（右键【复制标题】按它取真标题） */
 try { bd.dataset.annId = String(a.id); } catch (eD) { if (window.__silent) window.__silent(eD); }
 setTimeout(function () {
 var _c2 = sanitizeHTML(a.content || ''); bd.innerHTML = _c2 || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(bd); bindLightbox(bd);
 bindQuoteCopyButtons(bd); bindFileCards(bd); // v303 + v320
 bd.classList.remove('ann-body-fade-out'); /* R243（用户 09-22 23:18）：条37 新内容淡入 */
 __annTransitioning = false;
 }, 100);
 } else { __annTransitioning = false; }
 } catch (e) { __annTransitioning = false; }
 });
 tabs.appendChild(t);
 });
 }
 }
 // 默认显示第一条（一级公告）并选中"公告"标题
 var body = document.getElementById('annBody');
 var defAnn = list.find(function (x) { return x.level === 1; }) || list[0]; var tt = document.getElementById('annTitleTab');
 if (tt && defAnn) { tt.dataset.annId = String(defAnn.id); if (window.__annUnread) window.__annUnread(); } /* v438：标题页签未读红点 */
 /* v784：#annBody 也记一份"当前显示的那条"（正文区右键取标题的依据） */
 if (body) { try { body.dataset.annId = String((defAnn && defAnn.id) || ''); } catch (eD) { if (window.__silent) window.__silent(eD); } }
 if (tt) tt.classList.add('active'); if (body) { var _c = sanitizeHTML((defAnn && defAnn.content) || ''); body.innerHTML = _c || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(body); bindLightbox(body);
 bindQuoteCopyButtons(body); bindFileCards(body); } // v303 + v320
 }
 /* v496：判断一条公告【有没有真内容】——
 纯空白/纯占位图（data:image/svg+xml 的内置占位）都算空，自动弹窗时跳过。
 真海报（http/https 图片）算有内容，不受影响。 */
 function __annHasContent(a) {
 if (!a || a.hidden) return false;
 var html = String(a.content || '');
 var text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, '');
 if (text) return true;
 var srcs = html.match(/src\s*=\s*["']([^"']*)["']/gi) || [];
 for (var i = 0; i < srcs.length; i++) {
 if (!/data:image\/svg\+xml/i.test(srcs[i])) return true; /* 真海报（http/https）算有内容 */
 }
 return false;
 }
 function renderAnnouncement() {
 try { var mask = document.getElementById('annModal');
 if (!mask) return;
 /* v389-9：内容一旦渲染过（__annReady），后续静默刷新不得再回骨架/重开弹窗——骨架只属首次加载期 */
 if (window.__annReady && mask.classList.contains('open')) return;
 // R256：公告弹窗口径变更——老板 09-26 22:57 拍板：从"没加载好就不弹"改成"先弹骨架窗再填内容"；
 // 加载完发现完全没公告就自动关掉不弹（骨架窗只出现在加载期间）。覆盖 R108 口径。
 var _annSkel = document.getElementById('annSkeleton');
 // 数据未到位时：显示骨架弹窗
 if (!(DATA.announcements || []).length && !String(DATA.announcement || '').trim()) {
 /* v335 修：原来判断的标记（__annDataReady）在全部代码里只读不写、从来没人赋值，
 导致公告一旦为空，弹窗就永远停在灰条骨架上不消失（该关不关）。
 现改用“骨架期”标记——数据到达或加载失败的每个出口都会把它关掉，
 加载一结束就自动走“没内容→关弹窗”，不再挂死。 */
 if (window.__skelPhase) {
 // 还在加载中：显示骨架弹窗
 /* v413 条2：骨架延迟 250ms 显示——数据快到时（多数情况）完全跳过骨架，不再【一瞬间闪出一列列骨架】；
 renderAnnContent 首行会清掉这个定时器 */
 /* v587 用户 11-08（【第一次加载进入资源页有一个什么东西一闪而过】——已确认是公告）：
 真凶是【先开骨架窗、再关掉】：加载中先把遮罩+骨架铺上去，数据回来后发现没有公告就 remove('open')，
 用户看到的就是一个弹窗闪一下。
 上一版只把【空遮罩】和骨架对齐了，骨架窗照样会闪——这次直接根治：
 **判定出真的有公告之前，一个像素都不显示**。公告不是核心内容，晚几百毫秒出来完全可以接受，
 比闪一下强。 */
 if (_annSkel) _annSkel.style.display = 'none';
 mask.classList.remove('open');
 return;
 }
 // 加载完确实没内容：关闭弹窗
 mask.classList.remove('open');
 if (_annSkel) _annSkel.style.display = 'none';
 return;
 }
 // 有数据：清除骨架，显示内容
 if (_annSkel) _annSkel.style.display = 'none';
 window.__annReady = true; /* v389-9 */
 var mode = DATA.announcementMode || 'always';
 /* v384 修复：mode=off 时任何阶段都必须关弹窗——此前 off 只在 547 行检查，而骨架期先把弹窗
 打开并置 __annShown=true，数据到达后走下方早退分支（该分支不查 off），弹窗被填上内容永不关闭，
 还会挡住搜索框聚焦/分页按钮/滑动起手 */
 /* v535：公告预览（?preview=ann）是后台要求打开的，不能被这句自动关闭顺手关掉——
 公告数据比预览指令晚到时，弹窗刚开就被这里关掉，预览会是一片空白 */
 if (window.__pvMode) { if (!window.__annPvShown) mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; } /* v518：预览里不弹公告 */
 if (mode === 'off') { mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; }
 /* v496：先按【有没有真内容】过滤，再决定要不要弹——
 空公告（只有占位图或纯空白）会让访客每次打开都先看到一个空弹窗；
 过滤必须在下面【已弹过就早退】的分支之前，否则骨架期已经把窗打开了，永远走不到过滤。
 公告本身仍可从顶栏【公告】键手动查看。 */
 var _annAll = DATA.announcements || [];
 if (!_annAll.some(function (x) { return x.level === 1; })) {
 var _defB = { id: 'def', title: '公告', content: DATA.announcement || '', hidden: 0, sort: 0, level: 1 };
 if (__annHasContent(_defB)) _annAll = [_defB].concat(_annAll);
 }
 _annAll = _annAll.filter(__annHasContent);
 if (!_annAll.length) { mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; }
 if (window.__annSilent) { window.__annSilent = false; return; } if (window.__annDismissed) return; if (window.__annShown || mask.classList.contains('open')) { if (mode === 'session') { try { if (!sessionStorage.getItem('wnzyq_ann_session')) sessionStorage.setItem('wnzyq_ann_session', '1'); } catch (e) { if (window.__silent) window.__silent(e); } } else if (mode === 'daily') { try { var _td = new Date().toDateString(); if (localStorage.getItem('wnzyq_ann_date') !== _td) localStorage.setItem('wnzyq_ann_date', _td); } catch (e) { if (window.__silent) window.__silent(e); } }
 // 修复（首次开屏）：弹窗已打开但此前数据未到（首访无缓存先弹空窗），接口返回后在此用最新数据刷新 tabs/默认选中/默认内容
 /* v634：窗已经开着=用户正在看，这时数据才到也要按【开窗即全读】记一遍，
 否则会出现【公告数据迟到 → 窗里内容出来了、顶栏红点反而亮起来且关窗后不灭】，
 老板口径【保证点开看过就该消失】就不成立了。 */
 if (mask.classList.contains('open')) { renderAnnContent(); if (window.__annMarkAllRead) window.__annMarkAllRead(); }
 return; }
 var list = _annAll;
 if (!list.length || mode === 'off') { mask.classList.remove('open'); return; }
 if (mode === 'daily') {
 try {
 var today = new Date().toDateString();
 if (localStorage.getItem('wnzyq_ann_date') === today) return;
 localStorage.setItem('wnzyq_ann_date', today);
 } catch (e) { if (window.__silent) window.__silent(e); }
 } else if (mode === 'session') {
 try {
 if (sessionStorage.getItem('wnzyq_ann_session')) return;
 sessionStorage.setItem('wnzyq_ann_session', '1');
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 window.__annShown = true;
 /* v626 A1（老板 11-13）：正常进店不再自动弹全屏公告——公告改由顶栏【公告】键自查。
 骨架期不开窗、数据到达后也不开窗；上方 mode==='off' 的分支保持原样（照旧强制关窗）。
 后台公告预览（?preview=ann）走 window.openAnnModal()，不经此处，预览照常自动打开。
 顶栏红点/已读逻辑不依赖这里开窗，返回值不变，不影响 __annShown 标记。 */
 if (!window.__pvMode) return;
 mask.classList.add('open');
 setBodyLock(true);
 /* v634（老板 11-20 拍板，恢复 v551 口径）：开窗即【全部看过】，红点立刻灭——
 **不要**再改回 v590 那种【只记显示中的这一条】。老板原话：【就只能【点开看过就该消失】，
 毕竟还有公告项，保证点开看过就该消失】。批量全读由 renderAnnContent→showAnnDefault 里的
 __annMarkAllRead 完成（silent，不上报阅读统计）；这里 __annMarkActiveRead 只负责
 把【此刻显示的那一条】按真实阅读上报一次（track ann_read）。 */
 try {
  renderAnnContent();
  if (window.__annMarkActiveRead) window.__annMarkActiveRead();
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* v584：筛选变化后给读屏播报结果数。
 筛选是【整体替换列表】——焦点没移动、也没有弹窗，读屏用户按完 Enter 只听到一片安静，
 完全不知道列表变没变、还剩几条。这类【静默变化】必须主动播报（WCAG 4.1.3）。 */
 function __announceList(name) {
 setTimeout(function () {
 try {
 var n = document.querySelectorAll('.product-card[data-pid]').length;
 if (window.__srSay) window.__srSay((name || '') + '，' + n + ' 个资源');
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 }, 700);
 }
/* v783（老板第 5-② 条，全系统）：选中项自动"居中滚入"。
   老板原话：「像编辑器还有收藏里面有，公告那种……全系统全面去找，都要做到选中的那个不会自动滚到
   可见位置（如果它在横向列表深处，得自己滑过去找）」。

   实现口径（一处写、全站共用，不给每个控件各写一套）：
   · 不认死选择器清单，从元素往上找【第一个真的横向溢出】的祖先（overflow-x:auto/scroll 且 scrollWidth 超出），
     找不到就什么都不做 —— 不溢出的容器绝不白跳一下；
   · 已经在可视带内 → 一动不动（用户自己滑到哪就是哪，不抢）；
   · 不在可视带内 → 把它滚到容器正中，smooth 过渡 220ms 级。
   调用方：一级/二级分类、公告页签、收藏夹/订阅胶囊、分享/变体页签（点击后 + 渲染后 + 弹窗可见后）；
   另有 __centerSweep() 做"进页面就恢复上次选中项"的兜底扫。 */
function __scrollIntoCenter(el) {
  if (!el || el.nodeType !== 1) return false;
  var box = null, p = el.parentNode;
  for (; p && p.nodeType === 1 && p !== document.documentElement; p = p.parentNode) {
    var cs = null;
    try { cs = getComputedStyle(p); } catch (eCs) { cs = null; }
    if (!cs) break;
    var ox = cs.overflowX;
    if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 2) { box = p; break; }
  }
  if (!box) return false;
  var br = box.getBoundingClientRect();
  var er = el.getBoundingClientRect();
  if (!er.width || !br.width) return false;
  if (er.left >= br.left - 1 && er.right <= br.right + 1) return false;
  var delta = (er.left + er.width / 2) - (br.left + br.width / 2);
  var want = Math.max(0, Math.round(box.scrollLeft + delta));
  try {
    if (box.scrollTo) box.scrollTo({ left: want, behavior: 'smooth' });
    else box.scrollLeft = want;
  } catch (e0) {
    try { box.scrollLeft = want; } catch (e1) { return false; }
  }
  return true;
}
window.__scrollIntoCenter = __scrollIntoCenter;
window.__centerSelX = __scrollIntoCenter; /* 兼容旧名 */

/* 把页面上所有"选中态"逐个过一遍（恢复上次选中项时用：进页面就能看见选中的那颗） */
function __centerSweep(root) {
  var list = null;
  try {
    list = (root || document).querySelectorAll('.active, .on, .is-active, [aria-selected="true"], [aria-current]');
  } catch (eQ) { return; }
  for (var i = 0; i < list.length; i++) {
    try { __scrollIntoCenter(list[i]); } catch (e0) {}
  }
}
window.__centerSweep = __centerSweep;

try {
  /* 任何"选中某项"的点击都补一次（类名更新在点击处理里先跑，这里延后一帧再量，才量到新布局） */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest(
      '[role="tab"], .tab, .category-tag, .sub-category-tag, .ann-tab, .fav-chip, .recent-chip, .cp-item, .variant-tab, .fav-tab, .view-btn, .time-btn'
    ) : null;
    if (!t) return;
    /* 两次：0ms 覆盖"点完立刻改类名"的同步情况；320ms 覆盖"点完会重渲染/有过渡"的情况，
       否则重渲染把节点换掉后滚动位又回 0（采集窗页签实测就是这样） */
    setTimeout(function () { try { __scrollIntoCenter(t); } catch (e0) {} }, 0);
    /* 320ms 那次改成整页扫一遍：点完可能重渲染（节点被换掉），拿旧节点再算 rect 全是 0，
       扫一遍才能对准现在真的那个选中项 */
    setTimeout(function () { try { __centerSweep(); } catch (e1) {} }, 320);
  }, false);
  /* 首屏恢复 + 数据异步到达后补扫（两次），窗口尺寸变化后再扫一次 */
  __centerSweep();
  setTimeout(function () { __centerSweep(); }, 700);
  setTimeout(function () { __centerSweep(); }, 1800);
  window.addEventListener('resize', function () { __centerSweep(); });
} catch (eSweep) { if (window.__silent) window.__silent(eSweep); }

function renderCategories() {
var cats = DATA.categories.slice();
 /* v384 修复：数据未就绪时保留 shop.html 内嵌的 4 个骨架胶囊占位（v380 条12 设计意图）。
 此前 init 的 renderAll() 会无条件跑 renderCategories，把占位整体清掉只剩一个【全部】，
 首屏加载期分类栏失去占位效果。首包数据到达（__shopEntryDone）后才允许真实渲染。 */
 if (!cats.length && !window.__shopEntryDone && !window.__loadFailed && window.location.protocol !== 'file:') return;
 // 确保"全部"在最前面
 if (!cats.find(function (c) { return Number(c.id) === 0; })) {
 cats.unshift({ id: 0, name: '全部', parent_id: 0 });
 }
 // 只显示一级分类（parent_id=0 或没有 parent_id 字段的旧数据）
 var topCats = cats.filter(function (c) { return !c.parent_id || Number(c.parent_id) === 0; });

 categoryBar.innerHTML = '';
 topCats.forEach(function (c) {
 var tag = document.createElement('div');
 tag.className = 'category-tag' + (c.id === currentCat ? ' active' : '');
 tag.textContent = c.name;
 /* v770（老板派单 D）：右键菜单要按 id（而不是按名字）认分类——【统计数量】【排除此类】
    都靠这个属性取 cid；名字可能重复、也可能带空格，比名字可靠。 */
 tag.setAttribute('data-cid', String(Number(c.id) || 0));
 /* v584：分类键原来是【只挂 click 的 div】——鼠标能用，键盘和读屏完全够不到
 （不进可访问性树，Tab 也停不下来）。这是 WCAG 2.1.1 硬失败。
 补 role=button + tabindex + aria-pressed 后，读屏会念【数码软件 按钮 已按下】，
 键盘 Tab 能停、Enter/Space 能选、方向键能换。 */
 tag.setAttribute('role', 'button');
 tag.tabIndex = 0;
 tag.setAttribute('aria-pressed', c.id === currentCat ? 'true' : 'false');
 tag.addEventListener('click', function () {
 currentCat = c.id;
 currentSubCat = 0; // 切换一级分类时重置二级
 currentPage = 1;
 // v294（用户 10-04 02:14）：249 分类筛选存localStorage
 try { if (c.id) localStorage.setItem('wnzyq_shop_category', String(c.id)); else localStorage.removeItem('wnzyq_shop_category'); } catch (e) { if (window.__silent) window.__silent(e); }
 renderCategories();
 __announceList(c.name);
 __fadeRenderProducts(); /* R243（用户 09-22 23:18）：条15 分类切换统一翻页同款过渡 */
 });
 categoryBar.appendChild(tag);
 });
 /* v562b：曾尝试补【未分类】虚拟分类，实测过滤口径会串（把全部资源都算进来），已撤；改由后台保存时提醒。 */

 /* v372b：旧滑线 cat-slide-ind 已撤（与新 cat-line 双线并存错位 6px，用户实拍两根线）——
 只留一根：cat-line（与管理页白线同规格、蓝色、宽=键宽，跟手/点按/缩放全驱动）。 */
 var act = categoryBar.querySelector('.category-tag.active');
 if (act) {
 /* v330 条13：分类多到要横滑时，把当前分类自动滑到看得见的位置（不再藏在后面） */
 try {
 if (act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 }

 // 渲染二级分类栏（选中一级分类且有子分类时显示）
 renderSubCategories();

 // 判断分类是否超出一行（只判断一次，保存状态，避免展开后判断错误导致收不回来）
 setTimeout(function () {
 catIsOverflow = categoryBar.scrollWidth > categoryBar.clientWidth + 5;
 /* v8xx（QA 实测：前台分类栏三角连点 3 次没有任何变化）：没东西可折就把三角收起来。
    判据与收藏行三角完全同一套（不溢出就不显示），shop.css 里 `.cat-toggle[hidden]{display:none!important}`
    的钩子、以及 shop.html 上 `hidden` 的初始态本来就有，缺的只是这一句赋值。
    ⚠ 实测更正一个"想当然"：这个三角**不是** absolute（shop.css 后段 `.cat-toggle{position:static;flex:0 0 44px}`
    把它从绝对定位改了回来），它真的占 44px —— 隐藏它，分类栏盒子宽 **+44px**（1082 ↔ 1038 @1440）。
    屏上却看不到任何位移，实测三件都成立：
      ① 首颗胶囊 / 末颗胶囊 rect 逐像素不变（胶囊左对齐）；
      ② 排序控件 .sort-ctrl rect 不变（它是 absolute，右贴 52px）；
      ③ 分类栏本身 `background:transparent;border:0;box-shadow:none`，多出来的 44px 是**不画东西的空白**。
    这个"隐藏会让栏变宽 44px"对判定是安全的（只会更放得下，永远不会把"放不下"判成"放得下"）：
    隐藏态量到不溢出 → 变宽后更不溢出 → 结论稳定；显示态量到溢出 → 变窄后仍溢出 → 也稳定。
    两端都不是抖动区，所以不需要"先藏再量"那套（收藏行需要，是因为它的三角在流内且不透明）。 */
 catToggle.hidden = !catIsOverflow;
 if (!catIsOverflow) { catExpanded = false; categoryBar.classList.remove('expanded'); catToggle.classList.remove('open'); var ar = catToggle.querySelector('.toggle-arrow'); if (ar) ar.style.transform = 'rotate(-90deg)'; if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false); return; } /* v372b：旧指示条撤，改驱动 cat-line */
 // 恢复之前的展开状态
 if (catExpanded) {
 categoryBar.classList.add('expanded');
 catToggle.classList.add('open');
 var arrow = catToggle.querySelector('.toggle-arrow');
 if (arrow) arrow.style.transform = 'rotate(0deg)';
 } else {
 categoryBar.classList.remove('expanded');
 catToggle.classList.remove('open');
 var arrow2 = catToggle.querySelector('.toggle-arrow');
 if (arrow2) arrow2.style.transform = 'rotate(-90deg)';
 }
 // v372b：展开/收起状态恢复后重定位指示线（旧 updateCatIndicator 撤，cat-line 接管）
 if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false);
 /* v587 用户 11-07：展开下拉里选完分类，选中的那个不一定会跳到看得见的地方。
 根因是上面那次 scrollIntoView 发生在【状态恢复之前】：
 此时栏可能还挂着 expanded（flex-wrap:wrap、overflow:visible），没有横向可滚区，inline:'center' 什么也没做。
 所以必须在状态恢复之后再补一次，且按当前形态选滚动方向：
 收起态是单行横滑 → 横向居中；展开态是多行换行 → 只需纵向把它带进视口（横向不用动）。 */
 try {
 var actNow = categoryBar.querySelector('.category-tag.active');
 if (actNow) {
 var isExp = categoryBar.classList.contains('expanded');
 actNow.scrollIntoView({ block: 'nearest', inline: isExp ? 'nearest' : 'center', behavior: 'smooth' });
 }
 } catch (eAct) { if (window.__silent) window.__silent(eAct); }
 }, 50);
 }

 // ---------- 渲染二级分类 ----------
 function renderSubCategories() {
 var subWrap = document.getElementById('subCatWrap');
 var subBar = document.getElementById('subCategoryBar');
 if (!subWrap || !subBar) return;

 // 选中"全部"或没有选中一级分类时不显示二级栏
 if (currentCat === 0) {
 subWrap.style.display = 'none';
 return;
 }

 // 找该一级分类下的所有二级分类
 var subCats = DATA.categories.filter(function (c) { return Number(c.parent_id) === currentCat; });
 if (subCats.length === 0) {
 subWrap.style.display = 'none';
 return;
 }

 /* v608（老板 11-12 第 2 条）：原来这里写死 block，把 CSS 的 flex 顶掉——
 二级栏因此变成块级容器，三角（position:static 的固定槽位）被挤到下一行最左边，
 截图里那个【孤立小三角】就是它。置空 = 让 CSS 的 flex 生效，三角回到右端槽位。 */
 subWrap.style.display = '';
 subBar.innerHTML = '';

 // "全部"选项
 var allTag = document.createElement('div');
 allTag.className = 'sub-category-tag' + (currentSubCat === 0 ? ' active' : '');
 allTag.textContent = '全部';
 /* v785：二级胶囊也给右键用（导出此类 / 复制名称 / 复制链接）——这里补上 cid，
    与一级胶囊同口径（data-cid）；【全部】记父级 id（它的链接=父分类直达） */
 try { allTag.setAttribute('data-cid', String(Number(currentCat) || 0)); } catch (eS0) { if (window.__silent) window.__silent(eS0); }
 allTag.setAttribute('role', 'button');
 allTag.tabIndex = 0;
 allTag.setAttribute('aria-pressed', currentSubCat === 0 ? 'true' : 'false');
 allTag.addEventListener('click', function () {
 currentSubCat = 0;
 currentPage = 1;
 renderSubCategories();
 __announceList('全部');
 __fadeRenderProducts(); /* R243（用户 09-22 23:18）：条15 子分类切换统一翻页同款过渡 */
 });
 subBar.appendChild(allTag);

 // 各二级分类
 subCats.forEach(function (c) {
 var tag = document.createElement('div');
 tag.className = 'sub-category-tag' + (c.id === currentSubCat ? ' active' : '');
 tag.textContent = c.name;
 /* v785：二级胶囊右键要按 id 认分类（同 .category-tag 的 data-cid 口径） */
 try { tag.setAttribute('data-cid', String(Number(c.id) || 0)); } catch (eS1) { if (window.__silent) window.__silent(eS1); }
 tag.setAttribute('role', 'button');
 tag.tabIndex = 0;
 tag.setAttribute('aria-pressed', c.id === currentSubCat ? 'true' : 'false');
 tag.addEventListener('click', function () {
 currentSubCat = c.id;
 currentPage = 1;
 renderSubCategories();
 __announceList(c.name);
 __fadeRenderProducts(); /* R243（用户 09-22 23:18）：条15 子分类切换统一翻页同款过渡 */
 });
 subBar.appendChild(tag);
 });

 // R231（用户 09-21 23:38）条20：子分类切换淡入——重建内容后挂 re-in 播 0.15s（keyframes subCatIn 见 shop.css）
 subBar.classList.remove('re-in'); void subBar.offsetWidth; subBar.classList.add('re-in');

 // 判断二级分类是否超出一行（只判断一次，保存状态）
 setTimeout(function () {
 subCatIsOverflow = subBar.scrollWidth > subBar.clientWidth + 5;
 // 恢复之前的展开状态
 if (subCatExpanded) {
 subBar.classList.add('expanded');
 if (subCatToggle) {
 subCatToggle.classList.add('open');
 var arrow = subCatToggle.querySelector('.toggle-arrow');
 if (arrow) arrow.style.transform = 'rotate(0deg)';
 }
 } else {
 subBar.classList.remove('expanded');
 if (subCatToggle) {
 subCatToggle.classList.remove('open');
 var arrow2 = subCatToggle.querySelector('.toggle-arrow');
 if (arrow2) arrow2.style.transform = 'rotate(-90deg)';
 }
 }
 /* v587：与一级分类同理——状态恢复后再定位一次，否则展开态下选中的子分类可能留在视口外 */
 try {
 var sAct = subBar.querySelector('.sub-category-tag.active');
 if (sAct) {
 var sExp = subBar.classList.contains('expanded');
 sAct.scrollIntoView({ block: 'nearest', inline: sExp ? 'nearest' : 'center', behavior: 'smooth' });
 }
 } catch (eSAct) { if (window.__silent) window.__silent(eSAct); }
 }, 50);
 }

 // P13：比较两个产品对象的关键可见字段是否相同（diff 更新用）
 function __productKeyEqual(a, b) {
 if (!a || !b) return false;
 if (a.id !== b.id) return false;
 return a.title === b.title && a.desc === b.desc && a.img === b.img &&
 a.price === b.price && a.is_online === b.is_online &&
 a.is_hidden === b.is_hidden && a.cid === b.cid && a.sort === b.sort;
 }

// ---------- 筛选资源（支持两级分类） ----------
// R303：后端已过滤+分页时直接返回当前页数据；兼容旧缓存/本地数据走前端过滤
/* v630 S6：新增可选入参 srcList——排序档要拿【全量列表】按同一套规则再筛一遍，
   逻辑复用这一份，不另写第二套过滤（避免搜索容错/分类口径两处不一致）。
   不传 srcList 时行为与原来逐字一致。 */
function getFilteredProducts(srcList) {
 /* v739 任务1（收藏分享）：当链接带 ?fav=（只读分享视图）时，列表只显示被分享的这几条。
    这是**新增的守卫分支**——只有 window.__favShareIds 非空才生效（即只在分享链接里），
    正常访问（没有 fav 参数）完全走原来那套分类/搜索/后端分页逻辑，一字未改。 */
 if (window.__favShareIds && window.__favShareIds.length) {
 var __shSet = {};
 window.__favShareIds.forEach(function (id) { __shSet[Number(id)] = 1; });
 var __shPool = srcList || DATA.products || [];
 return __shPool.filter(function (p) {
 if (!p || !__shSet[Number(p.id)]) return false;
 if (p.is_hidden === true || p.is_hidden === 1) return false;
 return true;
 });
 }
 if (!srcList && DATA._backendPaged) return DATA.products;
 var base = srcList || DATA.products || [];
 var kw = searchInput.value.trim().toLowerCase();
 // 找出当前一级分类下的所有二级分类 id（用于一级分类筛选）
 var subCatIds = DATA.categories
 .filter(function (c) { return Number(c.parent_id) === currentCat; })
 .map(function (c) { return Number(c.id); });

 return base.filter(function (p) {
 if (p.is_online !== true && p.is_online !== 1) return false;
 if (p.is_hidden === true || p.is_hidden === 1) return false;
 // 分类筛选
 if (currentCat !== 0) {
 if (currentSubCat !== 0) {
 // 选中二级分类：只显示该二级分类下的资源
 if (Number(p.cid) !== currentSubCat) return false;
 } else {
 // 只选中一级分类：显示该一级分类及其所有子分类下的资源
 var cid = Number(p.cid);
 if (cid !== currentCat && subCatIds.indexOf(cid) === -1) return false;
 }
 }
 // R49：搜索范围完善——标题 + 描述都匹配（原仅匹配标题）
 if (kw) {
 var hit = String(p.title || '').toLowerCase().indexOf(kw) !== -1
 || String(p.desc || '').toLowerCase().indexOf(kw) !== -1;
 /* v439 #106 智能搜索：拼音首字母（zy→资源）与容错子序列（错 1-2 字也能出） */
 if (!hit) {
 var t = String(p.title || '');
 hit = __smartMatch(kw, t);
 if (!hit) hit = __smartMatch(kw, String(p.desc || '').slice(0, 60));
 }
 /* v633：多关键词——原来整串当一句话匹配，"19元 移动"（词序反了）一条都搜不到，
   而"移动 19元"能搜到，用户会以为搜索坏了。现在按空格拆词，每个词都要命中（AND）。
   单关键词走的老逻辑一个字没变，零风险。 */
 if (!hit && /\s/.test(kw)) {
 var __words = kw.split(/\s+/).filter(function (w) { return w; });
 if (__words.length > 1) {
 var __t = String(p.title || ''), __d = String(p.desc || '');
 hit = __words.every(function (w) {
 if (__t.toLowerCase().indexOf(w) !== -1) return true;
 if (__d.toLowerCase().indexOf(w) !== -1) return true;
 if (__smartMatch(w, __t)) return true;
 return __smartMatch(w, __d.slice(0, 60));
 });
 }
 }
 if (!hit) return false;
 }
 return true;
 });
 }

 /* v439 #106：拼音首字母工具——localeCompare 对锚点字分带二分，零词典实现；结果缓存 */
 var __PY_ANCHORS = '阿八嚓搭蛾发噶哈击喀垃呣拿哦啪期然撒塌挖希压匝';
 var __pyCache = {};
 function __pyInitial(ch) {
 if (!/[\u4e00-\u9fa5]/.test(ch)) return ch.toLowerCase();
 if (__pyCache[ch]) return __pyCache[ch];
 var lo = 0, hi = __PY_ANCHORS.length - 1, r = 'z';
 while (lo <= hi) {
 var mid = (lo + hi) >> 1;
 if (ch.localeCompare(__PY_ANCHORS[mid], 'zh-CN') >= 0) { r = __PY_INITIALS[mid]; lo = mid + 1; }
 else { hi = mid - 1; }
 }
 __pyCache[ch] = r;
 return r;
 }
 var __PY_INITIALS = 'abcdefghjklmnopqrstwxyz';
 function __titleInitials(t) {
 var out = '';
 for (var i = 0; i < t.length && out.length < 24; i++) out += __pyInitial(t[i]);
 return out;
 }
 function __fuzzy(kw, text) { /* 子序列容错：允许 kw 字符在 text 拼音串中跳跃命中 */
 var i = 0;
 for (var j = 0; j < text.length && i < kw.length; j++) { if (text[j] === kw[i]) i++; }
 return i >= kw.length;
 }
 function __smartMatch(kw, text) {
 if (!text) return false;
 var ini = __titleInitials(text);
 if (ini.indexOf(kw) !== -1) return true; /* 拼音首字母 */
 if (text.toLowerCase().indexOf(kw) !== -1) return true; /* 原文包含 */
 if (kw.length >= 2 && __fuzzy(kw, ini)) return true; /* 首字母子序列容错 */
 return false;
 }

 // ---------- 渲染资源网格 ----------
 var currentPage = 1;
 var __uniPager = null; /* R234：统一分页条句柄（buildUniPager 返回的 setPage），无限滚动自动翻页后用它同步状态 */
 var __pageTurning = false; /* R231 条19：翻页淡出期间锁，防重复触发 */
 var __variantTransitioning = false; /* R243（用户 09-22 23:18）：条6 类型切换淡出期间锁 */
 var __annTransitioning = false; /* R243（用户 09-22 23:18）：条37 公告切换淡出期间锁 */
 var PAGE_SIZE = 20;
 // v318（用户 10-05 22:06）：根因→翻页/搜索请求飞行期间 __pageTurning=true，防抖新触发被直接丢弃，导致多字输入只搜到第一个字；修法→被锁住时记下最新搜索意图（pending），当前请求 settle 后立刻补发，保证最后一个输入的词一定搜。
 var __pendingSearchOpts = null;
 // v318（用户 10-05 22:06）：命令面板全量数据缓存——v317 首屏只拿第一页 20 条，命令面板用 DATA.products 只能搜到第一页；修法→后台单独拉 page_size=0 全量通道给命令面板用，不影响主列表。
 // v327：声明移至 __loadAllProductsForCmd 处（连同加载状态 __allCmdState）

/* ===== v630 S6：前台列表排序（纯前端，接口不加参数） =====
   老板反馈：60 条资源、价格从 0 到 680，只能一页页翻，找不到便宜的那条。
   三档：默认（后台原顺序）/ 低价优先 / 免费优先。
   ・ 默认档：一行数据都不多拉，完全走原链路；
   ・ 另两档：后台一页只有 20 条，只排当前页等于没排，所以要【本次筛选的全部资源】。
     用后台已有的【page_size=0 = 不分页】口径拉一次（brief=1 瘦身，字段与列表同款），
     本地排序 + 本地分页；接口、后台逻辑、缓存口径均未改动。
   数据没回来之前先按原顺序渲染，回来后自动重排并回到第 1 页。 */
var SORT_DEF = 'def';
var SORT_HOT = 'hot';
var SORT_NEWEST = 'newest';
var SORT_PRICE = 'price';

/* v631N（老板 04:14）：控件压回分类条右侧，形态＝【当前类型 + ⇅】。
   点文字出类型（默认/热门/最新/价格，复用后台 .cat-picker 面板），点 ⇅ 切升/降序。
   所以内部状态是【类型 + 方向】两件事，真正喂给排序函数的是下面 __sortMode() 的组合值。 */
var __SORT_TYPES = [
  { v: SORT_DEF,    t: '默认', dir: false },              /* 后台排序值，没有升降之分 */
  { v: SORT_HOT,    t: '热度', dir: true, def: 'desc' },  /* 热度分：高→低。v735 起口径＝浏览×1+咨询×5+解锁×8+收藏×10（见 __HOT_W 注释） */
  { v: SORT_NEWEST, t: '最新', dir: true, def: 'desc' },  /* 更新时间：新→旧 */
  { v: SORT_PRICE,  t: '价格', dir: true, def: 'asc'  }   /* 价格：低→高 */
];
var sortType = SORT_DEF;
var sortDir = 'desc';       /* 仅在有方向的类型下有意义 */
var __sortCache = null;     /* { key, list }：全量源数据（按分类+搜索词分格；list=null 表示这格拉取失败） */
var __sortPromise = null;
var __sortLoadingKey = '';

function __sortKey() {
  return (Number(currentCat) || 0) + ':' + (Number(currentSubCat) || 0) + ':' + String((searchInput && searchInput.value) || '').trim().toLowerCase();
}
function __sortActive() { return sortType !== SORT_DEF; }
/* 数据就位才允许走【本地排序 + 本地分页】，否则一律回落到原有链路 */
function __sortReady() {
  return !!__sortActive() && !!__sortCache && __sortCache.key === __sortKey() && !!__sortCache.list;
}
/* 类型 + 方向 → 引擎档位 */
function __sortMode() {
  if (sortType === SORT_HOT) return sortDir === 'asc' ? 'hot_asc' : 'hot';
  if (sortType === SORT_NEWEST) return sortDir === 'asc' ? 'newest_asc' : 'newest';
  if (sortType === SORT_PRICE) return sortDir === 'asc' ? 'price' : 'price_desc';
  return SORT_DEF;
}
/* 排序本体。默认档不动顺序；其余按各自口径排，值相同的保持后台原顺序（Array#sort 稳定） */
function __sortApply(list) {
  var arr = (list || []).slice();
  var mode = __sortMode();
  var priceOf = function (p) { var n = Number(p && p.price); return isFinite(n) ? n : 0; };
  var timeOf = function (p) { return String(p && (p.updated_at || p.created_at) || ''); };

  if (mode === 'price') {
    arr.sort(function (a, b) { return priceOf(a) - priceOf(b); });
  } else if (mode === 'price_desc') {
    arr.sort(function (a, b) { return priceOf(b) - priceOf(a); });
  } else if (mode === 'newest' || mode === 'newest_asc') {
    var sign = mode === 'newest' ? 1 : -1;   /* 1=新→旧（默认），-1=旧→新 */
    arr.sort(function (a, b) {
      var ta = timeOf(a), tb = timeOf(b);
      if (!ta && !tb) return 0;
      if (!ta) return 1;
      if (!tb) return -1;
      return sign * tb.localeCompare(ta);
    });
  } else if (mode === 'hot' || mode === 'hot_asc') {
    var val = function (p) {
      var h = __hotMap && __hotMap[String(p && p.id)];
      if (!h) return 0;
      if (h.hot !== undefined && h.hot !== null) return Number(h.hot) || 0;
      /* v735 兜底：接口若没给 hot（例如边缘缓存里还是旧结构，最长 5 分钟），
         用同一套权重现算 —— 绝不能让人人 0 分、排序看起来"坏了"。 */
      return (Number(h.views) || 0) * __HOT_W.view
           + (Number(h.contacts) || 0) * __HOT_W.contact
           + (Number(h.unlocks) || 0) * __HOT_W.unlock
           + (Number(h.favorites) || 0) * __HOT_W.favorite;
    };
    arr.sort(function (a, b) {
      return mode === 'hot' ? (val(b) - val(a)) : (val(a) - val(b));
    });
  }
  return arr;
}
/* 拉全量源数据：page_size=0 让后台不分页；分类/搜索词沿用现有参数 */
function __sortFetch() {
  var key = __sortKey();
  if (__sortCache && __sortCache.key === key && __sortCache.list) return Promise.resolve(__sortCache.list);
  if (__sortPromise && __sortLoadingKey === key) return __sortPromise;
  var cid = Number(currentCat) || 0;
  var sub = Number(currentSubCat) || 0;
  var kw = String((searchInput && searchInput.value) || '').trim();
  var qs = '/api/products?page=1&page_size=0&brief=1';
  if (cid > 0) qs += '&cid=' + cid;
  if (sub > 0) qs += '&sub_cid=' + sub;
  if (kw) qs += '&kw=' + encodeURIComponent(kw);
  __sortLoadingKey = key;
  var req = window.__dedupFetch
    ? window.__dedupFetch(qs, { cache: 'no-cache', credentials: 'include' })
    : fetch(qs, { cache: 'no-cache', credentials: 'include' });
  var done = function (j) {
    __sortPromise = null; __sortLoadingKey = '';
    if (!j || !j.ok) { __sortCache = { key: key, list: null }; return null; } /* 记成【这格失败】，避免连环重试 */
    var list = getFilteredProducts(j.list || []);
    __sortCache = { key: key, list: list };
    return list;
  };
  __sortPromise = req.then(function (r) { return r && r.ok ? r.json() : null; })
    .then(done)
    .catch(function () { return done(null); });
  return __sortPromise;
}
/* 渲染时发现数据没到位 → 后台补拉一次，回来再重排（同格失败过就不再自动重试） */
function __sortEnsure() {
  if (!__sortActive() || __sortReady() || __sortPromise) return;
  if (__sortCache && __sortCache.key === __sortKey() && !__sortCache.list) return;
  __sortFetch().then(function (list) { if (list && __sortActive()) renderProducts(); });
}
/* 真正应用：切类型或切方向都走这里，一律回第 1 页 */
function __applySort() {
  currentPage = 1;
  __syncSortUI();
  if (!__sortActive()) {
    __sortCache = null; __sortPromise = null; __sortLoadingKey = '';
    renderProducts();
    return;
  }
  /* 热度类要先拿到计数，再拉全量列表（两件事并行，谁慢等谁） */
  var prep = sortType === SORT_HOT && !__hotMap ? __hotFetch() : Promise.resolve(null);
  prep.then(function () {
    if (__sortCache && __sortCache.key === __sortKey() && __sortCache.list) { renderProducts(); return; }
    __sortFetch().then(function (list) {
      if (!list && window.showToast) window.showToast(window.T ? window.T('netFail') : '网络没连上，稍后再试', 'error');
      renderProducts();
    });
  });
}
/* 选类型：direction 用该类型的默认方向（价格默认低→高，热门/最新默认高/新在前） */
function __pickSortType(v) {
  var def = null;
  for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === v) def = __SORT_TYPES[i];
  if (!def) return;
  sortType = v;
  if (def.dir) sortDir = def.def;
  __applySort();
}
/* v631T（老板 08:31）：排序控件不弹任何说明提示。
   之前点箭头会浮一句【价格：从低到高】，点默认档还会提示【没有升降序】——都不要。
   方向变化只用箭头本身的点亮状态表达，列表顺序即时变化即可。 */
function __sortTypeDef() {
  for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === sortType) return __SORT_TYPES[i];
  return __SORT_TYPES[0];
}
function __setSortDir(d) {
  var cur = __sortTypeDef();
  /* v648（老板 11-20 第 4 条【排序控件有时点不动】）：默认档本身没有方向，旧代码这里直接 return——
     键摆在那一排、热区 40px 也在，点下去却一点反馈都没有，用起来就是【点不动】。
     现在照样不动数据（默认=后台顺序，不能假装排序），但给一句人话提示。 */
  if (!cur.dir) {
    if (window.showToast) window.showToast('请先选择排序类型', 'info');
    return;
  }               /* 默认档没有方向：给出提示，不静默 */
  if (sortDir === d) return;          /* 已经是这个方向，不重复排序 */
  sortDir = d;
  __applySort();
}
/* 控件文案与状态：类型名 + ⇅ 的启用/方向 */
function __syncSortUI() {
  var cur = __SORT_TYPES[0];
  for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === sortType) cur = __SORT_TYPES[i];
  var t = document.getElementById('sortText');
  if (t) { t.textContent = cur.t; t.classList.toggle('is-picked', cur.v !== __SORT_TYPES[0].v); } /* v633：非默认档用系统蓝 */
  var dirBtn = document.getElementById('sortDirBtn');
  if (dirBtn) {
    var usable = !!cur.dir;
    dirBtn.classList.toggle('asc', usable && sortDir === 'asc');
    dirBtn.classList.toggle('desc', usable && sortDir === 'desc');
    dirBtn.classList.toggle('none', !usable);
    dirBtn.setAttribute('aria-disabled', usable ? 'false' : 'true');
    dirBtn.setAttribute('aria-label', usable
      ? ('排序方向：上箭头＝从低到高/从旧到新，下箭头＝从高到低/从新到旧，当前' + (sortDir === 'asc' ? '上箭头（升序）' : '下箭头（降序）'))
      : '排序方向：当前为默认，按后台顺序排列');
    dirBtn.title = usable ? '点击上箭头：升序（从低到高 / 从旧到新）；点击下箭头：降序（从高到低 / 从新到旧）' : '【默认】按后台顺序排列，无升降序';
  }
  var panel = document.getElementById('sortPanel');
  if (panel) {
    Array.prototype.forEach.call(panel.children, function (el) {
      var on = el.getAttribute('data-v') === sortType;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
}
var __sortCloseFn = null;   /* 由 __initSortControl 注入：选完要关面板 */

/* ===== 热度类排序用的公开数据（只在选了【热门】时才拉） =====
   v735（老板第 2 条【热度应该也要加个收藏的逻辑进去，收藏说明热度高】）：
   热度分的权威实现在服务端 `functions/api/shop/hot.js`（文件头有完整算法说明：权重、理由、
   统计窗口、计数口径、更新时机）。这里只在客户端留一份**同一套权重**做兜底现算，
   两处数值必须一致——改权重时两个文件一起改，否则前台会和后台统计对不上。
   一句话版本：热度分 = 浏览×1 + 咨询×5 + 解锁×8 + 收藏×10（越深越值钱，收藏最贵）。 */
var __HOT_W = { view: 1, contact: 5, unlock: 8, favorite: 10 };
var __hotMap = null;      /* { id: {views,contacts,unlocks,favorites,hot} } */
var __hotPromise = null;
function __hotFetch() {
  if (__hotMap) return Promise.resolve(__hotMap);
  if (__hotPromise) return __hotPromise;
  var req = window.__dedupFetch
    ? window.__dedupFetch('/api/shop/hot', { credentials: 'include' })
    : fetch('/api/shop/hot', { credentials: 'include' });
  __hotPromise = req.then(function (r) { return r && r.ok ? r.json() : null; })
    .then(function (j) {
      var map = {};
      ((j && j.list) || []).forEach(function (x) { map[String(x.id)] = x; });
      __hotMap = map; __hotPromise = null; return map;
    })
    .catch(function () { __hotMap = {}; __hotPromise = null; return __hotMap; });
  return __hotPromise;
}

/* 排序控件：类型面板复用后台【分类筛选】那套 .cat-picker / .cp-item（同结构、同动效、同选中态），
   ⇅ 单独一个按钮管方向。脚本是 defer，解析到这里 DOM 已就绪。 */
function __initSortControl() {
  var picker = document.getElementById('sortPicker');
  var disp = document.getElementById('sortDisplay');
  var panel = document.getElementById('sortPanel');
  var dirBtn = document.getElementById('sortDirBtn');
  if (!picker || !disp || !panel) return;

  panel.innerHTML = '';
  __SORT_TYPES.forEach(function (o) {
    var it = document.createElement('div');
    it.className = 'cp-item';
    it.setAttribute('role', 'option');
    it.setAttribute('tabindex', '-1');
    it.setAttribute('data-v', o.v);
    it.textContent = o.t;
    it.addEventListener('click', function () { if (__sortCloseFn) __sortCloseFn(true); __pickSortType(o.v); });
    panel.appendChild(it);
  });

  function items() { return Array.prototype.slice.call(panel.querySelectorAll('.cp-item')); }

  function place() {
    var r = disp.getBoundingClientRect();
    var w = Math.max(112, Math.round(r.width + 26));
    panel.style.width = w + 'px';
    panel.classList.add('open');
    var ph = panel.offsetHeight || 0;
    var below = (window.innerHeight || 800) - r.bottom - 8;
    var top = (ph && below < ph && r.top > ph + 8) ? (r.top - ph - 6) : (r.bottom + 6);
    panel.style.top = Math.round(top) + 'px';
    panel.style.left = Math.round(Math.min(r.left, Math.max(8, (window.innerWidth || 400) - w - 8))) + 'px';
  }
  function open() {
    if (picker.classList.contains('open')) return;
    picker.classList.add('open');
    disp.setAttribute('aria-expanded', 'true');
    place();
    /* 面板刚展开还在动效里（max-height 从 0 起），此刻 focus 会被丢掉，等一帧多一点再落焦点 */
    setTimeout(function () {
      if (!picker.classList.contains('open')) return;
      var cur = panel.querySelector('.cp-item.selected') || panel.children[0];
      if (cur) cur.focus({ preventScroll: true });
    }, 80);
  }
  function close(back) {
    picker.classList.remove('open');
    panel.classList.remove('open');
    /* v631T（老板 08:31）：不再立刻清 top/left/width——面板是 fixed 定位，
       淡出动画还在跑的时候把内联位置清掉，它会瞬间跳回"静态位置"，
       看起来就是"收起时位置不对/闪一下"。跟后台一样：收起只摘 open，
       位置留在原地，等淡出结束（220ms）再清，肉眼完全看不到。 */
    setTimeout(function () {
      if (picker.classList.contains('open')) return;   /* 期间又被打开了，别清 */
      panel.style.top = ''; panel.style.left = ''; panel.style.width = '';
    }, 260);
    disp.setAttribute('aria-expanded', 'false');
    if (back) disp.focus({ preventScroll: true });
  }

  disp.addEventListener('click', function () {
    if (picker.classList.contains('open')) close(false); else open();
  });
  disp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); open(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(false); }
  });
  panel.addEventListener('keydown', function (e) {
    var list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (list[i + 1] || list[0]).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (list[i - 1] || list[list.length - 1]).focus(); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      var v = document.activeElement && document.activeElement.getAttribute('data-v');
      if (v) { close(true); __pickSortType(v); }
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') { close(false); }
  });
  document.addEventListener('click', function (e) {
    if (!picker.classList.contains('open')) return;
    if (picker.contains(e.target) || panel.contains(e.target)) return;
    close(false);
  });
  window.addEventListener('resize', function () { if (picker.classList.contains('open')) close(false); });
  window.addEventListener('scroll', function () { if (picker.classList.contains('open')) close(false); }, true);

  if (dirBtn) {
    /* v631S（老板 07:02）：不是两根分开点，而是点一下换一个状态：
       点一次 → 升序（上箭头亮），再点一次 → 降序（下箭头亮），循环。
       【默认】档没有方向，两根都不亮；这时点它给一句提示，不静默。 */
    dirBtn.addEventListener('click', function () {
      __setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    });
    dirBtn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); __setSortDir('asc'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); __setSortDir('desc'); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); __setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); }
    });
  }

  __sortCloseFn = close;
  __syncSortUI();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', __initSortControl);
else __initSortControl();


 // v318（用户 10-05 22:06）：翻页/搜索锁期间被丢弃的意图，在锁释放后立刻补发——保证最后一个输入的词一定搜。
 function __flushPendingSearch() {
 if (!__pendingSearchOpts) return;
 var _opts = __pendingSearchOpts;
 __pendingSearchOpts = null;
 if (_opts.page) __turnToPage(_opts.page);
 else __fadeRenderProducts(_opts.cb);
 }
 /* R239（用户 09-22 派单）：资源页从无限滚动追加改为单页替换（旧 checkScroll 距底 200px 追加分支整段退役）。
 翻页动作收口本函数单点：分页条按键（onPage）走本路径，
 R303：后端分页时翻页才拉对应页数据。
 v312（用户 10-05 15:21）：根因→翻页时旧内容淡出成空白等待；修法→有缓存立即出、无缓存保留旧内容+轻量进度条，数据回来再替换。
 v318（用户 10-05 22:06）：被 __pageTurning 锁住时不直接丢弃，记下 pending，请求 settle 后补发。 */
 function __turnToPage(p) {
 if (p === currentPage || __pageTurning) {
 // v318（用户 10-05 22:06）：翻页锁期间点分页，记下最新页码意图，锁释放后补发
 if (__pageTurning && p !== currentPage) __pendingSearchOpts = { page: p };
 return;
 }
 __pageTurning = true; /* R231 条19：翻页期间防重复 */
 currentPage = p;
 /* v630 S6：排序档下是【全量本地分页】，翻页不必再打后台（否则白拉一页 20 条还会把 DATA 覆盖成该页） */
 if (usingRemote && DATA._backendPaged && !__sortReady()) {
 fetchRemote({ page: p }).then(function (res) {
 if (res && res.stale) { __pageTurning = false; return; } /* v363 条1：过期翻页响应不渲染 */
 renderProducts();
 __pageTurning = false;
 try { window.scrollTo({ top: 0, behavior: 'auto' }) /* v336 条149：翻页瞬时回顶 */; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 __flushPendingSearch();
 }).catch(function () {
 renderProducts();
 setTimeout(function () { window.__fastNav = false; }, 800);
 __pageTurning = false;
 try { window.scrollTo({ top: 0, behavior: 'auto' }) /* v336 条149：翻页瞬时回顶 */; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 __flushPendingSearch();
 });
 } else {
 renderProducts();
 setTimeout(function () { window.__fastNav = false; }, 800);
 __pageTurning = false;
 try { window.scrollTo({ top: 0, behavior: 'auto' }) /* v336 条149：翻页瞬时回顶 */; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 __flushPendingSearch();
 }
 }
 /* R243（用户 09-22 23:18）：条15 分类/搜索切换与翻页统一同款过渡
 R303：后端分页时分类/搜索切换重新拉取第1页。
 v312（用户 10-05 15:21）：根因→切分类时旧内容淡出成空白等待；修法→有缓存立即渲染零等待，无缓存保留旧内容+轻量进度条，数据回来再替换。
 v318（用户 10-05 22:06）：被 __pageTurning 锁住时不直接丢弃，记下 pending，请求 settle 后补发。 */
 function __fadeRenderProducts(cb) {
 if (__pageTurning) {
 __pendingSearchOpts = { cb: cb };
 return;
 }
 __pageTurning = true;
 if (cb) cb();
 /* v405b 条14-B：双缓冲判缓——目标筛选已有缓存（点选过的分类/翻页回访）时，
 数据是即时就绪的，【压暗→骨架→填充】三段式纯属多余闪动：跳过压暗、跳过入场动画，
 数据秒出直接原子替换。仅真网络等待时才播换场反馈。 */
 var _hit = false;
 try {
 var _k0 = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim());
 _hit = !!(__pageCache[_k0] && __pageCache[_k0].products);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 window.__fastNav = _hit; /* C：本次为【秒出导航】——图片/卡片入场动画一并静默（防闪动） */
 if (usingRemote && DATA._backendPaged) {
 /* v330 条20：换场反馈——旧内容降到 60% 透明且不可点，明确告诉用户"正在换"，不再像卡住 */
 var _grid = document.getElementById('productGrid');
 var _oldPager = document.getElementById('pager');
 if (_grid && !_hit) _grid.classList.add('is-switching');
 if (_oldPager && !_hit) _oldPager.classList.add('is-switching');
 var _clearSwitch = function () {
 if (_grid) _grid.classList.remove('is-switching');
 if (_oldPager) _oldPager.classList.remove('is-switching');
 };
 fetchRemote({
 page: currentPage,
 cid: currentCat,
 subCid: currentSubCat,
 kw: (searchInput.value || '').trim()
 }).then(function (res) {
 _clearSwitch();
 setTimeout(function () { window.__fastNav = false; }, 800); /* v405b：宽限慢图 onload */
 if (!(res && res.stale)) renderProducts(); /* v363 条1：过期换场响应不渲染（用户已切到别的筛选） */
 var _pg = document.getElementById('productGrid');
 if (_pg && window.__barDir) { _pg.classList.remove('swap-next', 'swap-prev'); void _pg.offsetWidth; _pg.classList.add(window.__barDir < 0 ? 'swap-prev' : 'swap-next'); setTimeout(function () { _pg.classList.remove('swap-next', 'swap-prev'); }, 300); window.__barDir = 0; } /* v368 条10：列表方向滑入 */
 __pageTurning = false;
 __flushPendingSearch();
 }).catch(function () {
 _clearSwitch();
 renderProducts();
 __pageTurning = false;
 __flushPendingSearch();
 });
 } else {
 renderProducts();
 __pageTurning = false;
 __flushPendingSearch();
 }
 }

 // R181（第8项）：资源卡片构造公共函数——分页渲染与无限滚动追加原本各复制一份，
 // 改卡片结构需同步两处易漏改，现合并为这一份（行为与原两份逐字一致）
 /* R192 二④：搜索命中高亮——安全转义后把命中片段包 <mark class="hl">（全站唯一绿淡化底，样式在 ui-common.css） */
 function hlTitle(text, kw) {
 var s = String(text || '');
 if (!kw) return s;
 var esc = window.escapeHtml || function (x) { return String(x); }; /* v378：复用全站唯一转义（原内联第三份实现已删） */
 var lower = s.toLowerCase(), k = kw.toLowerCase(), out = '', i = 0, hit;
 if (!k) return s;
 while ((hit = lower.indexOf(k, i)) !== -1) {
 out += esc(s.slice(i, hit)) + '<mark class="hl">' + esc(s.slice(hit, hit + k.length)) + '</mark>';
 i = hit + k.length;
 }
 return out + esc(s.slice(i));
 }
 /* ================= v730：收藏（本机 localStorage）——数据层 =================
    方案 1.5：`wnzyq_fav`，存**轻量快照**而不是纯 id。
    原因（方案 1.5.2）：资源一下架/隐藏，列表接口不再返回它 → 只存 id 的话收藏里这条会
    【凭空消失】，用户以为收藏被删了；存快照则还能显示原标题 + 【已下架】。
    结构（按派单口径，id 为键）：
      { "88": { id:88, title:"…", price:39, cid:11, img:"", at:1795995339436 }, … }
    兼容方案 1.5.2 里的数组结构（{id,t,p,c,i,at}），读的时候自动归一，老数据不会丢。 */
 var __FAV_KEY = 'wnzyq_fav';
 var __FAV_CUR_KEY = 'wnzyq_fav_cur';   /* 当前选中的自建夹 id（点星直接进它） */
 var __FAV_MAX = 300;              /* 每个夹上限 300 条（沿用旧口径） */
 var __FAV_BOX_MAX = 100;          /* v740：自建收藏夹上限 100 个 */
 var __FAV_SUB_MAX = 100;          /* v740：订阅收藏夹上限 100 个 */
 var __FAV_DEFAULT_ID = 'b_default';
 var __FAV_MEM = null;             /* localStorage 不可用时的降级容器（本次会话内有效） */
 var __FAV_OK = (function () {
 try { localStorage.setItem('__fav_probe', '1'); localStorage.removeItem('__fav_probe'); return true; }
 catch (e) { return false; }
 })();
 /* ---- 归一：单条收藏快照（对外字段仍保留 title/price/cid/img，兼容旧调用） ---- */
function __favNormItem(x) {
if (!x) return null;
var id = Number(x.id != null ? x.id : 0);
if (!id) return null;
var __it = {
id: id,
title: String(x.title != null ? x.title : (x.t || '')).slice(0, 120),
price: Number(x.price != null ? x.price : (x.p || 0)) || 0,
cid: Number(x.cid != null ? x.cid : (x.c || 0)) || 0,
img: String(x.img != null ? x.img : (x.i || '')),
at: Number(x.at || 0) || Date.now()
};
/* v770（老板派单 C②【编辑备注】）：备注是用户自己写的东西，归一化时不能被剥掉——
   否则刷新一次页面（或任意一次落盘）备注就"自己没了"。只在真有备注时才挂字段，
   老数据不因此变胖。 */
var __note = String(x.note == null ? '' : x.note).trim();
if (__note) __it.note = __note.slice(0, 40);
return __it;
}
 function __favNormItems(arr) {
 var out = [], seen = {};
 if (Array.isArray(arr)) {
 arr.forEach(function (x) {
 var it = __favNormItem(x);
 if (it && !seen[String(it.id)]) { seen[String(it.id)] = 1; out.push(it); }
 });
 }
 return out;
 }
 /* ---- 归一：整份存储。旧数据是纯数组 → 整体搬进默认夹（幂等）。 ---- */
 function __favNormStore(raw) {
 var store = { boxes: [], subs: [] };
 if (Array.isArray(raw)) {
 store.boxes = [{ id: __FAV_DEFAULT_ID, name: '收藏夹', items: __favNormItems(raw), createdAt: Date.now(), shareCode: '' }];
 return store;
 }
 if (raw && typeof raw === 'object') {
 var boxes = Array.isArray(raw.boxes) ? raw.boxes : [];
 boxes.forEach(function (b, i) {
 if (!b) return;
 /* v770（老板派单 B④【锁定此夹】）：locked 与 items / name 一样是用户状态，
    归一化必须原样带过去，否则下一次落盘就把锁丢了。默认 false，不写盘。 */
 store.boxes.push({
 id: String(b.id || ('b_' + i)),
 name: String(b.name || '收藏夹').slice(0, 12),
 items: __favNormItems(b.items),
 createdAt: Number(b.createdAt || Date.now()),
 shareCode: String(b.shareCode || ''),
 locked: !!b.locked
 });
 });
 var subs = Array.isArray(raw.subs) ? raw.subs : [];
 subs.forEach(function (s) {
 if (!s || !s.code) return;
 store.subs.push({
 code: String(s.code).toUpperCase(),
 name: String(s.name || '订阅').slice(0, 12),
 items: __favNormItems(s.items),
 lastSync: Number(s.lastSync || 0),
 hasNew: !!s.hasNew
 });
 });
 }
 if (!store.boxes.length) store.boxes.push({ id: __FAV_DEFAULT_ID, name: '收藏夹', items: [], createdAt: Date.now(), shareCode: '' });
 if (store.boxes.length > __FAV_BOX_MAX) store.boxes = store.boxes.slice(0, __FAV_BOX_MAX);
 if (store.subs.length > __FAV_SUB_MAX) store.subs = store.subs.slice(0, __FAV_SUB_MAX);
 return store;
 }
 /* ---- 内存真相：本页只加载一次，写时持久化；跨标签页变化时整份失效重载 ---- */
 var __FAV = null;
 var __FAV_IDS = null;
 function __favLoad() {
 if (__FAV) return __FAV;
 var raw = null;
 try {
 if (__FAV_OK) { var s = localStorage.getItem(__FAV_KEY); if (s) raw = JSON.parse(s); }
 else raw = __FAV_MEM;
 } catch (e) { raw = null; }
 __FAV = __favNormStore(raw);
 return __FAV;
 }
 function __favInvalidate() { __FAV = null; __FAV_IDS = null; }
 function __favIds() {
 if (__FAV_IDS) return __FAV_IDS;
 var set = {};
 __favLoad().boxes.forEach(function (b) { (b.items || []).forEach(function (it) { set[String(it.id)] = 1; }); });
 __FAV_IDS = set;
 return set;
 }
 function __favPersist() {
 try {
 if (!__FAV_OK) { __FAV_MEM = __FAV; return true; }
 localStorage.setItem(__FAV_KEY, JSON.stringify(__FAV));
 return true;
 } catch (e) {
 var quota = !!(e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014));
 if (window.showToast) window.showToast(quota ? '浏览器存储空间不足，收藏保存失败' : '这台设备无法保存收藏（浏览器限制了本地存储）', 'error');
 return false;
 }
 }
 function __favSnap(p) {
 return {
 id: Number(p && p.id || 0),
 title: String(p && p.title || '').slice(0, 120),
 price: Number(p && p.price || 0),
 cid: Number(p && p.cid || 0),
 img: String(p && p.img || ''),
 at: Date.now()
 };
 }
 /* 星标外观（卡片 / 详情弹窗 / 收藏弹窗共用同一套） */
 function __favPaint(el, on) {
 if (!el) return;
 var t = el.getAttribute('data-fav-title') || '';
 el.setAttribute('aria-pressed', on ? 'true' : 'false');
 el.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + t);
 el.title = on ? '取消收藏' : '收藏';
 if (el.classList) { if (on) el.classList.add('is-fav'); else el.classList.remove('is-fav'); }
 }
 /* 全站同步：把所有 data-fav-id 相同的星标刷成同一状态（卡片 + 详情弹窗） */
 function __favRefreshUI(id, on) {
 try {
 var nodes = document.querySelectorAll('[data-fav-id]');
 for (var i = 0; i < nodes.length; i++) {
 if (String(nodes[i].getAttribute('data-fav-id')) === String(id)) __favPaint(nodes[i], on);
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* ---------- 当前夹（点星直接进它） ---------- */
 function __favCurIdRead() { try { return localStorage.getItem(__FAV_CUR_KEY) || ''; } catch (e) { return ''; } }
 function __favCurIdWrite(id) { try { localStorage.setItem(__FAV_CUR_KEY, String(id || '')); } catch (e) { if (window.__silent) window.__silent(e); } }
 window.__favCurrentBoxId = function () {
 var st = __favLoad(), id = __favCurIdRead();
 var ok = st.boxes.some(function (b) { return b.id === id; });
 if (!ok) { id = st.boxes[0] ? st.boxes[0].id : __FAV_DEFAULT_ID; __favCurIdWrite(id); }
 return id;
 };
 window.__favSetCurrentBoxId = function (id) {
 var st = __favLoad();
 if (st.boxes.some(function (b) { return b.id === id; })) { __favCurIdWrite(id); return true; }
 return false;
 };
 window.__favCurrentBox = function () {
 var st = __favLoad(), id = window.__favCurrentBoxId();
 for (var i = 0; i < st.boxes.length; i++) { if (st.boxes[i].id === id) return st.boxes[i]; }
 return st.boxes[0];
 };
 window.__favStore = function () { return __favLoad(); };
 window.__favBoxes = function () { return __favLoad().boxes; };
 window.__favSubs = function () { return __favLoad().subs; };
 window.__favBoxById = function (id) { var st = __favLoad(); for (var i = 0; i < st.boxes.length; i++) { if (st.boxes[i].id === id) return st.boxes[i]; } return null; };
 window.__favTotal = function () { return Object.keys(__favIds()).length; }; /* 去重后的收藏总数（入口数字用） */
 window.__favSnapFromProduct = __favSnap;

 /* 星标是否"已收藏"：只看**自建夹**（订阅是别人的，不算自己收藏），任一夹命中即实心 */
 window.__favHas = function (id) { var s = __favIds(); return !!s[String(Number(id) || 0)]; };
 /* 当前夹的条目（收藏弹窗列表 + 分享当前夹用） */
 window.__favAll = function () {
 var b = window.__favCurrentBox();
 if (!b) return [];
 var a = (b.items || []).slice();
 a.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
 return a;
 };
 /* 收藏/取消：在任一自建夹里 → 全删（取消）；否则加进当前夹并置顶 */
 window.__favToggle = function (id, snapshot) {
 var nid = Number(id) || 0;
 if (!nid) return null;
 var st = __favLoad();
 var k = String(nid), found = false;
 st.boxes.forEach(function (b) { if ((b.items || []).some(function (it) { return String(it.id) === k; })) found = true; });
 var on;
 if (found) {
 st.boxes.forEach(function (b) { b.items = (b.items || []).filter(function (it) { return String(it.id) !== k; }); });
 on = false;
 } else {
 var cur = window.__favCurrentBox();
 if (!cur) return null;
 if ((cur.items || []).length >= __FAV_MAX) { if (window.showToast) window.showToast('【' + cur.name + '】已满 ' + __FAV_MAX + ' 条，请先清理', 'info'); return null; }
 cur.items.unshift(__favSnap(snapshot && snapshot.id ? snapshot : { id: nid }));
 on = true;
 }
 if (!__favPersist()) { __favInvalidate(); return null; }
 __FAV_IDS = null;
 __favRefreshUI(nid, on);
 return on;
 };

 /* ---------- 夹子增删改 ---------- */
 window.__favAddBox = function (name) {
 name = String(name || '').trim().slice(0, 12);
 if (!name) { if (window.showToast) window.showToast('夹名不能为空', 'info'); return null; }
 var st = __favLoad();
 if (st.boxes.length >= __FAV_BOX_MAX) { if (window.showToast) window.showToast('最多 ' + __FAV_BOX_MAX + ' 个收藏夹', 'info'); return null; }
 var id = 'b_' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
 st.boxes.push({ id: id, name: name, items: [], createdAt: Date.now(), shareCode: '' });
 if (!__favPersist()) { __favInvalidate(); return null; }
 __FAV_IDS = null;
 __favCurIdWrite(id);
 return id;
 };
 window.__favRenameBox = function (id, name) {
 name = String(name || '').trim().slice(0, 12);
 if (!name) { if (window.showToast) window.showToast('夹名不能为空', 'info'); return false; }
 var st = __favLoad();
 for (var i = 0; i < st.boxes.length; i++) {
 if (st.boxes[i].id === id) {
 st.boxes[i].name = name;
 if (!__favPersist()) { __favInvalidate(); return false; }
 return true;
 }
 }
 return false;
 };
 window.__favDeleteBox = function (id) {
 var st = __favLoad();
 /* v770（老板派单 B④）：锁定的夹不许删。判据放在**数据层**而不是右键菜单里——
   收藏弹窗的【删除】按钮、【删除此夹】右键项都走这一个口子，一处拦全都拦得住。 */
 for (var q = 0; q < st.boxes.length; q++) {
 if (String(st.boxes[q].id) === String(id) && st.boxes[q].locked) {
 if (window.showToast) window.showToast('该收藏夹已锁定', 'info');
 return false;
 }
 }
 if (st.boxes.length <= 1) { if (window.showToast) window.showToast('至少保留一个收藏夹', 'info'); return false; }
 var idx = -1;
 for (var i = 0; i < st.boxes.length; i++) { if (st.boxes[i].id === id) { idx = i; break; } }
 if (idx < 0) return false;
 st.boxes.splice(idx, 1);
 if (!__favPersist()) { __favInvalidate(); return false; }
 __FAV_IDS = null;
 if (!st.boxes.some(function (b) { return b.id === window.__favCurrentBoxId(); })) __favCurIdWrite(st.boxes[0].id);
 return true;
 };
 window.__favSetBoxShareCode = function (id, code) {
 var st = __favLoad();
 for (var i = 0; i < st.boxes.length; i++) { if (st.boxes[i].id === id) { st.boxes[i].shareCode = String(code || ''); __favPersist(); return true; } }
 return false;
 };

 /* ---------- v763（老板：收藏夹右键【整理】三件事） ----------
    统一走【内存真相 → 持久化 → 界面刷新】这一条路，**不要**绕过 __FAV 直接怼 localStorage：
    __FAV 是整份缓存，直接写盘会让收藏弹窗读到的还是旧对象（看着像没反应）。
    返回口径：>=0 成功（数字＝处理后的条目数 / 清掉的条数）；-1＝夹子不存在或落盘失败。 */
 function __favFindBox(boxId) {
 var st = __favLoad(), id = String(boxId || '');
 for (var i = 0; i < st.boxes.length; i++) { if (String(st.boxes[i].id) === id) return st.boxes[i]; }
 return null;
 }
 /* 条目集合变了之后：重建 id 索引 + 重画所有星标（删掉的条目，卡片上的实心星要灭）
    + 刷收藏入口数字。三处都是现成能力，这里只负责按顺序调一遍。 */
 function __favAfterItemsChange() {
 __FAV_IDS = null;
 var set = __favIds();
 try {
 var nodes = document.querySelectorAll('[data-fav-id]');
 for (var i = 0; i < nodes.length; i++) {
 var k = String(nodes[i].getAttribute('data-fav-id'));
 __favPaint(nodes[i], !!set[k]);
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 try { if (window.__favUpdateEntry) window.__favUpdateEntry(); } catch (e2) { if (window.__silent) window.__silent(e2); }
 }
 /* 外部模块（右键菜单）改过 localStorage 之后叫一声，让本模块的内存缓存作废重读 */
 window.__favReload = function () { __favInvalidate(); };
 /* 排序口径要落盘：__renderFavGrid 每帧都会【按 at 倒序】重排一遍（这是历史行为，不能动），
    所以【按名称排】如果只改 items 顺序，重渲染立刻被覆盖回去 —— 看着像没反应。
    解法：每个夹记一个排序口径（time / name），渲染时按口径排，重开弹窗也还在。 */
 var __FAV_SORT_KEY = 'wnzyq_fav_sort';
 function __favSortModeAll() {
 try { var o = JSON.parse(localStorage.getItem(__FAV_SORT_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
 catch (e) { return {}; }
 }
window.__favSortModeGet = function (boxId) {
 var m = __favSortModeAll()[String(boxId || '')];
 /* v770（老板派单 B⑦【重排此夹】）：多一档 cat＝按分类分组（同 cid 挨在一起）。
    渲染时认这一档就直接用存储里的顺序，不再按 at 重排。 */
 if (m === 'name') return 'name';
 if (m === 'cat') return 'cat';
 return 'time';
};
 function __favSortModeSet(boxId, mode) {
 try {
 var all = __favSortModeAll();
 all[String(boxId || '')] = (mode === 'name') ? 'name' : 'time';
 localStorage.setItem(__FAV_SORT_KEY, JSON.stringify(all));
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* 名称比较器：中文走拼音序，同名时新的在前（结果稳定，不随引擎抖动） */
 function __favNameCmp(a, b) {
 var x = String((a && a.title) || ''), y = String((b && b.title) || '');
 var r = 0;
 try { r = x.localeCompare(y, 'zh-Hans-CN'); } catch (e) { r = x.localeCompare(y); }
 if (r !== 0) return r;
 return (Number(b && b.at) || 0) - (Number(a && a.at) || 0);
 }
 window.__favNameCmp = __favNameCmp;
 /* 清空一个夹：items 直接置空，其它夹 / 订阅原样不动 */
 window.__favClearBox = function (boxId) {
 var box = __favFindBox(boxId);
 if (!box) return -1;
 var n = (box.items || []).length;
 if (!n) return 0;
 box.items = [];
 if (!__favPersist()) { __favInvalidate(); return -1; }
 __favAfterItemsChange();
 return n;
 };
 /* 按收藏时间倒序（新的在前）——与收藏弹窗列表、导出清单同序，排完用户看到的顺序一致 */
 window.__favSortBoxByTime = function (boxId) {
 var box = __favFindBox(boxId);
 if (!box) return -1;
 __favSortModeSet(boxId, 'time'); /* 先定口径：否则重渲染按旧口径（name）排回去，看着没反应 */
 var items = box.items || [];
 if (items.length < 2) return items.length;
 items.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
 box.items = items;
 if (!__favPersist()) { __favInvalidate(); return -1; }
 __favAfterItemsChange();
 return items.length;
 };
 /* 按名称升序：中文走拼音序（localeCompare 带 zh-Hans-CN 方言），老内核不支持方言时退回默认比较 */
 window.__favSortBoxByName = function (boxId) {
 var box = __favFindBox(boxId);
 if (!box) return -1;
 __favSortModeSet(boxId, 'name');
 var items = box.items || [];
 if (items.length < 2) return items.length;
 items.sort(__favNameCmp);
 box.items = items;
 if (!__favPersist()) { __favInvalidate(); return -1; }
 __favAfterItemsChange();
 return items.length;
 };

 /* ---------- 订阅增删改 ---------- */
 window.__favSubGet = function (code) {
 var st = __favLoad(), c = String(code || '').toUpperCase();
 for (var i = 0; i < st.subs.length; i++) { if (st.subs[i].code === c) return st.subs[i]; }
 return null;
 };
 window.__favSubAdd = function (sub) {
 sub = sub || {};
 var code = String(sub.code || '').toUpperCase();
 if (!__favCodeValid(code)) return { ok: false, msg: '收藏码格式不正确' };
 var st = __favLoad();
 if (window.__favSubGet(code)) return { ok: false, msg: '已订阅该收藏夹', dup: true, code: code };
 if (st.subs.length >= __FAV_SUB_MAX) return { ok: false, msg: '最多订阅 ' + __FAV_SUB_MAX + ' 个收藏夹' };
 st.subs.push({ code: code, name: String(sub.name || '订阅').slice(0, 12), items: __favNormItems(sub.items), lastSync: Date.now(), hasNew: false });
 if (!__favPersist()) { __favInvalidate(); return { ok: false, msg: '保存失败' }; }
 return { ok: true, code: code };
 };
 window.__favSubUpdate = function (code, patch) {
 var st = __favLoad(), c = String(code || '').toUpperCase();
 for (var i = 0; i < st.subs.length; i++) {
 if (st.subs[i].code === c) {
 if (patch) { Object.keys(patch).forEach(function (k) { st.subs[i][k] = patch[k]; }); }
 if (!__favPersist()) { __favInvalidate(); return false; }
 return true;
 }
 }
 return false;
 };
 window.__favSubRemove = function (code) {
 var st = __favLoad(), c = String(code || '').toUpperCase(), n = st.subs.length;
 st.subs = st.subs.filter(function (s) { return s.code !== c; });
 if (st.subs.length === n) return false;
 if (!__favPersist()) { __favInvalidate(); return false; }
 return true;
 };

 /* 另一个标签页改了收藏 → 本页星标跟着刷新 */
 try {
 window.addEventListener('storage', function (e) {
 if (!e || e.key !== __FAV_KEY) return;
 __favInvalidate();
 var set = __favIds();
 var nodes = document.querySelectorAll('[data-fav-id]');
 for (var i = 0; i < nodes.length; i++) __favPaint(nodes[i], !!set[String(nodes[i].getAttribute('data-fav-id'))]);
 __favUpdateEntry();
 /* v740 条3③：别的标签页订/退订了同一个夹 → 这里的【订阅/已订阅】键也跟着翻（同一份 subs） */
 if (window.__favShareSyncSubBtn) window.__favShareSyncSubBtn();
 });
 } catch (e) { if (window.__silent) window.__silent(e); }

 /* v720：无封面资源的【分类色条】取色下标。
    只从现有 5 个颜色令牌轮换（CSS 里 .nc-0..nc-4 直接引用令牌，不新增颜色变量）：
    --blue1 / --brand-cyan / --brand-green / --blue2 / --brand-orange。
    下标按资源所属分类在 DATA.categories 里的顺序取模 5 —— 同一分类永远同色，切视图不会变。 */
 function __noCoverColorIdx(p) {
 try {
 var cats = (DATA && DATA.categories) || [];
 var cid = Number(p && p.cid || 0);
 for (var i = 0; i < cats.length; i++) {
 if (Number(cats[i] && cats[i].id) === cid) return i % 5;
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 return 0;
 }
 /* v721（QA 复验红灯）：纯无封面行的卡高塌陷。
    根因：网格行高 = 该行最高的卡；混排行有无封面卡被有封面卡（281）撑住，
    但一行全是无封面卡时没有参照物，行高 = 48 色条 + 正文 ≈ 172/144 → 塌。
    修法：不写死 281 —— 每个断点卡宽/图比例/正文行数都不同（实测 5 列 281.3、3 列 292、
    2 列 386/326/281），写死必在别的宽度翻车。改成**量同屏有封面卡的真实高度**，
    写进容器变量 --nc-h，无封面卡以它为 min-height；ResizeObserver 跟着列数变化重算。
    无封面卡内容天然比它矮 → 多出来的高度由 .card-body(flex:1) 吸收、价格贴底，
    与【混排行】里无封面卡的外观完全一致。 */
 function __syncNoCoverHeight(grid) {
 try {
 if (!grid) return;
 if (grid.classList.contains('list-view')) { grid.style.removeProperty('--nc-h'); return; }
 /* 取【所有有封面卡】的最大高度，不是第一张：
    同一屏里正文行数不同会让单卡自然高有 277.1 / 281.3 两种，拿第一张会短 4px，
    纯无封面那一行就比邻行矮 4px（QA 判据 ±2 会挂）。取最大值保证无封面卡永远不矮于同行有封面卡。

    v722（QA 连打回两次的根因）：**不要用整卡的 getBoundingClientRect().height 当依据**。
    切视图的 FLIP 动画期卡片带着行内定位/transform，rect 量出来是上一步（列表态）的 96/108，
    写进 --nc-h 之后 min-height 就变成 96，纯无封面行照样塌（QA 实测 --nc-h:96.0px）。
    改成【图高 + 正文 scrollHeight】推导：图高由 CSS aspect-ratio 算出来、正文 scrollHeight 是内容真实高，
    两者都跟卡片当前被拉伸/被动画无关，任何时机量都是同一个值。

    v734（QA【切换后前 240ms --nc-h = 183 / 172，动画期先缩再弹】）：
    上面那条只对了一半 —— `scrollHeight` 确实与 transform 无关，但 **getBoundingClientRect 的尺寸会被
    祖先 transform 缩放**。FLIP 的 Invert 给 `.card-shell` 写的是 `scale(dw, dh)`，dh 正好是
    【列表高 / 网格高】(≈0.34)，于是动画期量出来的是**被缩放过的图高**：
      1440 → 图 rect 51 + 正文 132 = 183（真值 149.3 + 132 = 281.3）
      390  → 图 rect 68 + 正文 104 = 172（真值 177 + 104 = 281）
    而 __ncSyncLater 的【立即 + 双 rAF】两道补量正好落在这段动画里 ⇒ 把 183 写进 --nc-h，
    要等 280ms 那次补量才纠正成 281.3 —— 就是肉眼看到的【先缩再弹】。
    修法：尺寸一律取**布局值**（getComputedStyle 的 width/height 是 used value，祖先 transform 不影响它），
    只在拿不到时退回 offsetWidth/offsetHeight（同样是布局值，只有整数取整误差）。
    这样任何时机量都对，不需要靠【等一会儿再补】。 */
 var maxH = 0;
 var __ncPx = function (v, dv) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : (dv || 0); };
 var kids = grid.querySelectorAll('.product-card'); /* v730：卡片现在包在 .card-shell 里，不能再遍历 children */
 for (var i = 0; i < kids.length; i++) {
 var k = kids[i];
 if (!k.classList || k.classList.contains('no-cover') || k.classList.contains('card-skeleton')) continue;
 var imgEl = k.querySelector('.card-img');
 var bodyEl = k.querySelector('.card-body');
 var hh = 0;
 if (imgEl && bodyEl) {
 /* 只在【图铺满卡宽】的网格态取样：列表态图只有 96 宽、卡 1168 宽，
    这样即使切视图瞬间类名已改、布局还是列表，也不会把 96+96=192 当成网格卡高写进去。 */
 var iw = __ncPx(getComputedStyle(imgEl).width, imgEl.offsetWidth);
 var kw = __ncPx(getComputedStyle(k).width, k.offsetWidth);
 if (iw > 0 && kw > 0 && iw >= kw * 0.9) hh = __ncPx(getComputedStyle(imgEl).height, imgEl.offsetHeight) + bodyEl.scrollHeight;
 }
 if (!(hh > 0)) hh = k.offsetHeight; /* 兜底：结构异常时退回整卡布局高（不用 rect，避免被 FLIP 缩放） */
 if (hh > maxH) maxH = hh;
 }
 if (maxH > 0) {
 /* 保护：网格态的卡不可能低于 150（实测最窄 390 档也有 281）。
    切回网格的 FLIP 动画期里卡片还带着上一步的行内定位，那时量出来是列表高（96），
    写进去会让无封面卡比正文还矮。量到这种明显不合理的值就跳过，等下一次补量。 */
 if (maxH < 150) return;
 grid.style.setProperty('--nc-h', maxH.toFixed(1) + 'px');
 } else grid.style.removeProperty('--nc-h'); /* 整屏都没有有封面卡：无参照也不能造出假高度，退回自然高 */
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 window.__syncNoCoverHeight = __syncNoCoverHeight;
 /* v722：补量队列——FLIP 动画期与字体/图片晚到都会让高度变化，所以分多个时机量：
    ・ 立即一次
    ・ 双 rAF（第一帧刚改完类名布局未算，第二帧才是落定值）
    ・ 280 / 650 / 1200ms（过渡结束、图片与字体到位）
    推导式量法本身已不受动画影响，这几道只是保险。 */
 function __ncSyncLater(grid) {
 __syncNoCoverHeight(grid);
 try {
 requestAnimationFrame(function () {
 requestAnimationFrame(function () { __syncNoCoverHeight(grid); });
 });
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 [280, 650, 1200].forEach(function (d) {
 setTimeout(function () { __syncNoCoverHeight(grid); }, d);
 });
 }
 window.__ncSyncLater = __ncSyncLater;
 /* v722：窗口尺寸/方向变化、整页 load 完再补一次（列数变了卡宽就变，图高跟着变） */
 (function () {
 var t = 0;
 var kick = function () {
 clearTimeout(t);
 t = setTimeout(function () {
 var g = document.getElementById('productGrid');
 if (g) __syncNoCoverHeight(g);
 }, 160);
 };
 try {
 window.addEventListener('resize', kick);
 window.addEventListener('orientationchange', kick);
 window.addEventListener('load', kick);
 } catch (e) { if (window.__silent) window.__silent(e); }
 })();
 /* 列数/宽度变了就要重算（旋转屏、拉窗口、切网格↔列表）。
    注意只看宽度：设 min-height 只会改高度，若按高度触发会自己叫自己（死循环）。 */
 try {
 var __ncRO = null;
 window.__ncWatch = function (grid) {
 try {
 if (__ncRO) { __ncRO.disconnect(); __ncRO = null; }
 if (!grid || typeof ResizeObserver !== 'function') return;
 var lastW = -1;
 __ncRO = new ResizeObserver(function (ents) {
 try {
 var w = grid.clientWidth;
 if (w === lastW) return;
 lastW = w;
 __syncNoCoverHeight(grid);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 });
 __ncRO.observe(grid);
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 } catch (e) { if (window.__silent) window.__silent(e); }
 function buildProductCard(p, __isOffline, __withFav) { /* v731：第二参 = 已下架（收藏弹窗用），不绑打开详情的点击；v736 条5：第三参 = 是否画收藏星（只有【收藏夹】弹窗需要，资源列表一律不画） */
 var card = document.createElement('div');
 card.className = 'product-card'; card.setAttribute('role', 'button'); card.tabIndex = 0; /* v336 条176：键盘可打开详情 */
 /* v584d：整卡当按钮时，可访问名称默认取【整个子树的文字】——
 实测读屏会念成【AI 绘画提示词库 5000 条 AI 绘画提示词库 5000 条 官方正版，支持长期使用。购买后自动发货¥19】：
 标题念两遍，还拖一整段简介。列表里每张卡都这么念，根本听不下去。
 给一个短名字，只留【标题 + 价格】，简介让用户进详情再听。 */
 /* v633：0 元不再念【0 元】——价签已经留空，读屏还报一个"0 元"会让人以为要收费。
    有价才念价格，免费就只念标题。 */
 card.setAttribute('aria-label', String(p.title || '').trim() + (Number(p.price || 0) > 0 ? '，' + Number(p.price) + ' 元' : ''));
 card.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openModal(p); } });
 card.setAttribute('data-pid', p.id || 0); /* R193 二⑤⑦：长按小菜单取资源用 */
 /* v720 ①③④：先判【有没有封面】，再决定造什么节点。
    ・ 没封面 → 不造 <img>（不解析占位图），改造成 .card-nocover：
        列表视图 CSS 隐藏它（文字区左移 96px，行高不变）；
        网格视图压成 48px 高的分类色条（卡高仍与原图卡一致）。
      同时给卡片挂 .no-cover —— 与【图片加载失败】的 .media-fail 完全分开。
    ・ 有封面 → 照旧造 <img class="card-img">，加载失败仍走 .media-fail 占位图。 */
 var __orig = p.img || '';
 var __noCover = !__orig;
 var img;
 if (__noCover) {
 img = document.createElement('div');
 img.className = 'card-img card-nocover nc-' + __noCoverColorIdx(p);
 img.setAttribute('aria-hidden', 'true'); /* 纯装饰，读屏跳过 */
 img.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.2"/></svg>';
 card.classList.add('no-cover');
 } else {
 img = document.createElement('img');
 img.className = 'card-img';
 img.decoding = 'async'; img.loading = 'lazy'; /* R193c ⑩：卡片图异步解码 */
 img.alt = p.title || '';
 }
 /* R304 P14：去 lazy——当前页卡片图全部一起加载（老板 09-30 拍板全系统按页加载） */
 /* v692（2026-11-19 首屏 43 请求诊断）：小图地址改由**服务端下发**（p.thumb），这里不再自己派生。
    原来是无条件 thumbOf(p.img) 先请小图、404 后再 onerror 回退原图——线上 12 张封面的小图早被
    【清理无用文件】当孤儿删了，于是每次都白跑 12 个 404（净超 4 个请求的直接成因）。
    现在服务端用 products.thumb_ok 这个**事实列**回答【有没有小图】：
      thumb 非空 → 小图优先 + 原图回退；thumb 为空 → 直接取原图，一个 404 都不发。
    注意：不要在这里退回 thumbOf(p.img) 当兜底——那等于把 404 又请回来。 */
 var __thumb = (typeof p.thumb === 'string' && p.thumb && p.thumb !== __orig) ? p.thumb : '';
 /* v720 ④：无封面分支已在上方改造为 .card-nocover（不再塞占位图、不再打 .media-fail），
    所以这里只在【有封面】时走加载逻辑。.media-fail 现在只表示【有地址但加载失败】。 */
 if (!__noCover) {
 if (__thumb) {
 loadImg(img, __thumb, __orig); /* R304 P18：有小图才走【小图优先、失败回退原图】 */
 } else {
 loadImg(img, __orig, ''); /* v692：没有小图 → 直接原图（第 3 参传空，失败即占位，不再回退到小图） */
 }
 /* v346 条14：多尺寸——小图给普通屏、原图给高清屏（2x）；手机/大屏各取所需，不再一律同一尺寸 */
 /* v587 用户 11-09 真机测试（验收门禁【首屏请求数 37 > 24】）：
 srcset 同时给 1x 缩略图和 2x 原图，普通屏（DPR=1）也会因为 sizes 算出的宽度不够
 而回退去拉 2x 原图——同一张封面被请求两次，17 条资源就是 34 个请求。
 现在只在真正的高清屏（DPR>1.2）才挂 srcset；普通屏只拉缩略图一张。
 高清屏该清晰还是清晰，普通屏省一半请求。 */
 if (__thumb && __orig && __thumb !== __orig && (window.devicePixelRatio || 1) > 1.2) { img.srcset = __thumb + ' 1x, ' + __orig + ' 2x'; img.sizes = '(max-width:600px) 50vw, (max-width:900px) 33vw, 20vw'; }
 }
 var body = document.createElement('div');
 body.className = 'card-body';
 var title = document.createElement('div');
 title.className = 'card-title';
 var __kw = (searchInput && searchInput.value || '').trim();
 /* v348 条34：无搜索词时改用 textContent（原写法把资源标题原样塞进 innerHTML，
 标题里若夹带标签会被当成页面内容执行；hlTitle 分支本身已做转义与高亮，保持不变） */
 if (__kw) title.innerHTML = hlTitle(p.title || '', __kw); /* R192 二④：命中词淡绿高亮 */
 else title.textContent = p.title || '';
 title.title = p.title || ''; // v294：194 标题过长悬停显示完整内容（v343 条16：去掉重复写入）
 var desc = document.createElement('div');
 desc.className = 'card-desc';
 desc.textContent = p.desc || '';
 body.appendChild(title);
 body.appendChild(desc);
 /* v330 条14：卡片信息分层——第三层价格（橙色突出、固定底部行）；v626 A3：0 元改显【免费】，不再留空 */
 /* v441：网格卡片补信息行（类型数/分类名）——老板复检：网格只有封面图信息量太少 */
 var _meta = document.createElement('div');
 _meta.className = 'card-meta';
 var _vN = (p.variants || []).length;
 var _cName = '';
 try { (DATA.categories || []).forEach(function (c) { if (Number(c.id) === Number(p.cid)) _cName = c.name || ''; }); } catch (eC) {}
 var _metaParts = [];
 if (_vN > 0) _metaParts.push(_vN + ' 个类型');
 if (_cName) _metaParts.push(_cName);
 _meta.textContent = _metaParts.join('，');
 body.appendChild(_meta);
 var _pr = Number(p.price || 0);
 /* v633（老板 11-15 00:31）：免费资源**不再显示【免费】二字**，价格行留空。
    这里只清文字、不删节点——`.card-price-row` 有 min-height:20px，留着这行卡片高度才一致；
    列表视图下它还是绝对定位的价格位，删了会让布局抖。
    （v626 A3 曾把 0 元改显【免费】，老板现在要求回到"不显示"，口径已按本条为准。） */
 var prow = document.createElement('div');
 prow.className = 'card-price-row';
 var pEl = document.createElement('span');
 pEl.className = 'card-price';
 pEl.setAttribute('data-contrast-skip', 'brand-orange'); /* v609：价格用品牌橙（老板定稿） */
 pEl.textContent = _pr > 0
 ? (window.formatPrice ? window.formatPrice(_pr) : ('¥' + (String(_pr).indexOf('.') !== -1 ? _pr.toFixed(2) : _pr))) /* v336 条10：统一走公共价格格式 */
 : '';
 prow.appendChild(pEl);
 body.appendChild(prow);
 card.appendChild(img);
 card.appendChild(body);
 if (!__isOffline) card.addEventListener('click', function () { if (Date.now() - (window.__ctxShownAt || 0) < 300) return; /* v336 条163：长按菜单刚弹出，忽略误触 */ openModal(p); });
 /* v736 条5（老板 12-02：【资源的右侧不需要加那个收藏按键】）：
    资源卡右上角那颗星**去掉**（不是隐藏）——星标 DOM 不再创建、click 监听也不再绑，
    连带那套【拦住冒泡防顺手开详情】的逻辑一起消失。
    ・ `.card-shell` 外壳**保留**：它是 v730 为解决 axe【nested-interactive】引入的布局原语
      （卡片是 role=button，星标做兄弟节点才不嵌套），FLIP 飞位也按它的 rect 算。
      星标没了以后外壳里只剩卡片本身，视觉与尺寸零变化，删外壳反而会动到网格/列表/无封面对齐。
    ・ 收藏入口不动：资源页顶部【最近浏览】那行最左边那颗【★收藏 N】照旧（老板点名不许动），
      详情弹窗右上角那颗星也照旧；**【收藏夹】弹窗里**那颗星是【移出收藏】，属于另一件事，
      由调用方传 __withFav=true 显式开启（不传就默认没有星）。
    第三参 __withFav：true = 画星（只有收藏弹窗用），省略/false = 不画。 */
 var shell = document.createElement('div');
 shell.className = 'card-shell';
 shell.appendChild(card);
 if (!__withFav) return shell;
 var favBtn = document.createElement('button');
 favBtn.type = 'button';
 favBtn.className = 'card-fav';
 favBtn.setAttribute('data-fav-id', String(p.id || 0));
 favBtn.setAttribute('data-fav-title', String(p.title || '').slice(0, 40));
 favBtn.innerHTML = '<svg class="fav-star" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.85-4.3 4.15 1 5.85L12 16.9l-5.2 2.75 1-5.85L3.5 9.75l5.9-.85z"/></svg>';
 __favPaint(favBtn, window.__favHas(p.id)); /* 初始状态直接按本机数据渲染，不用等异步 */
 favBtn.addEventListener('click', function (ev) {
 /* 卡片自己有 click 监听（点开详情），星标必须拦住冒泡，否则【点星顺手把详情也开了】 */
 ev.preventDefault(); ev.stopPropagation();
 var on = window.__favToggle(p.id, p);
 if (on === null) return; /* null = 超上限/写失败，提示已由数据层给过，别播错文案 */
 /* v732【收藏热度】：只在【新增收藏成功】时上报一条匿名埋点；
    取消（false）不上报（沿用既有【取消不扣】口径），失败（null）更不上报。
    复用页面现成的 track()（内部就是 fire-and-forget，已 catch 静默），不新写一套。 */
 if (on === true) track(p.id, 'favorite');
 if (window.showToast) window.showToast(on ? '已收藏' : '已取消收藏', on ? 'success' : 'info');
 if (window.__favAfterToggle) window.__favAfterToggle(); /* v731：入口数字 + 收藏弹窗列表一起刷 */
 });
 /* 键盘：星标是卡片的兄弟节点，Enter/Space 的默认行为就是触发本按钮的 click，
    这里**不能** preventDefault（会吞掉键盘点击），也无需 stopPropagation（不存在共同祖先的卡片监听）。 */
 shell.appendChild(favBtn);
 return shell;
}
 window.__buildProductCard = buildProductCard; /* v369 条4：滑切跟手版借用同一卡片构造画邻居画面 */
 /* v368 条9：轮播跟手滑动——横滑切上/下一张（复用小圆点点击机制） */
 /* v371 条9：分页条偶发消失兜底——数据就绪且该有分页（总页>1）却找不到 #pager 时自动重渲，不再等刷新 */
 window.__shopEnsurePager = function () {
 try {
 if (window.__skelPhase || window.__loadFailed) return;
 if ((DATA.totalPages || 1) > 1 && !document.getElementById('pager') && (getFilteredProducts() || []).length) renderProducts();
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 window.addEventListener('pageshow', function () { setTimeout(window.__shopEnsurePager, 250); });
 document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(window.__shopEnsurePager, 250); });

 /* v371 条10：首屏空白哨兵——数据就绪但画布还是空的（竞态漏渲染）就补一次渲染，不再等刷新 */
 setTimeout(function () {
 try {
 if (!window.__shopPainted && (DATA.products || []).length && !window.__skelPhase && !document.querySelector('#productGrid .product-card')) renderAll();
 } catch (e) { if (window.__silent) window.__silent(e); }
 }, 2500);

 /* v381 条3：删除重复的轮播滑动层 __bindCarouselSwipe——ui-common __renderCarousel 的 track 自带拖动+圆点切换，
 此前两层 touchend 叠加：track 先 goToSlide(1)，冒泡到 carEl 又读"新 active"切回 0，净效果=永远切不动且来回闪。 */
 function renderProducts() {
 /* v630 S6：排序档（低价优先 / 免费优先）——数据就位时用全量列表本地排序 + 本地分页；
 还没就位时先按原链路渲染，同时后台补拉，回来后自动重排（保证换档/换分类都不空等）。 */
 /* v739 任务1：分享只读视图（?fav=）下强制走 getFilteredProducts 的子集，不走排序档全量
    （排序档用的是 __sortCache 全量列表，会把分享子集甩掉）。__sharing 为假时下方逻辑与原来逐行一致。 */
 var __sharing = !!(window.__favShareIds && window.__favShareIds.length);
 /* v762（老板第 2 条【找相似的】）：视图级相似筛选。window.__simList 非空时直接拿它当列表，
    与分享视图一样走【前端切片】分支；只影响这一次渲染，刷新页面/切分类/清筛选即恢复原样，
    绝不动 DATA.products，也不请求任何写接口。__simList 为空（常态）时下方逻辑与原来逐行一致。 */
 var __sim = !!(window.__simList && window.__simList.length);
 var __sorted = false;
 var list;
 if (__sharing) {
 list = getFilteredProducts();
 } else if (__sim) {
 list = window.__simList;
 } else {
 __sorted = __sortReady();
 if (__sortActive() && !__sorted) __sortEnsure();
 list = __sorted ? __sortApply(__sortCache.list) : getFilteredProducts();
 }
 /* v770（老板派单 D①【排除此类】）：反向筛选——在**当前列表**上再摘掉被排除的分类，
    不动 currentCat/接口参数，因此【只看这类】和【排除这类】可以叠着用；
    被排除的分类集合为空时这一行是直通的（与原来逐行一致）。
    注：实现段在文件后部的独立作用域里，这里按 window 名回取，取不到就直接放行（首次渲染时本来也没有排除项）。 */
 if (window.__ctxExclFilter) list = window.__ctxExclFilter(list);
 window.__visibleIds = list.map(function (p) { return p.id; }); /* v358 S3：详情弹窗上/下一条按此顺序切换 */
 /* R193 二① 方案A：骨架期（数据在路上）列表不动——骨架已铺满一页，空态不该抢跑 */
 if (window.__skelPhase && !list.length) { emptyTip.classList.remove('show'); return; }
 emptyTip.classList.toggle('show', list.length === 0);
 productGrid.classList.toggle('grid-empty', list.length === 0); /* v401 条9：空分类网格给最小高度——原塌缩到 24px，滑切高度门槛过不去=空分类永远滑不动，空态页也不再是一条细缝 */

 // 移除旧分页
 var oldPager = document.getElementById('pager');
 if (oldPager) oldPager.parentNode.removeChild(oldPager);
 __uniPager = null; /* R234：旧分页已删，句柄随下方重建更新 */

 // 空状态（R124 用户定稿 15:06）：三分支统一只显示标题、副文案全删——
 // 搜索=【未找到相关资源】；分类/全部=【该分类暂无资源】
 if (list.length === 0) {
 /* v380 条2：切换到无资源分类时，无论是否复用骨架，都必须先清空旧卡片，
 否则会出现“旧卡片残留 + 空态提示同时显示”的叠加 bug。 */
 productGrid.innerHTML = '';
 var emptyTitle = document.getElementById('emptyTitle');
 var kw = searchInput.value.trim();
 /* v380 条1：每次渲染空态前先把旧的清除/重试/查看全部/清除搜索按钮清掉，
 防止重复 append 导致空态下堆出多个一模一样的按钮。 */
 emptyTip.querySelectorAll('.empty-clear-btn, .empty-desc').forEach(function (n) { n.parentNode.removeChild(n); });
 /* v335：加载失败时不再假装“没有资源”——直接说明是加载失败，并给一个大大的重试按钮，
 提示出现在屏幕正中（第一眼就能看到），点一下就重新加载。 */
 if (window.__loadFailed && !kw) {
 /* v616：区分【你的网断了】和【我们在维护】——后端 503+DB_BUSY 时给维护文案，
 否则用户会反复检查自己的网络。数据恢复后正常渲染会自动覆盖这句。 */
 emptyTitle.textContent = window.__dbBusy ? '系统维护中，稍后刷新即可' : '网络没连上，稍后再试';
 /* v654（老板裁定：503 不能长得像【暂无资源】）：维护态与原空态在视觉上必须能分开——
 换警示图标 + 琥珀色 + 顶部维护条；【网络没连上】仍然用原来的空态样式。 */
 emptyTip.classList.toggle('is-maint', !!window.__dbBusy);
 window.__maintBar(!!window.__dbBusy);
 var __retry = document.createElement('button');
 __retry.type = 'button'; __retry.className = 'empty-clear-btn'; __retry.textContent = '重试';
 __retry.addEventListener('click', function () {
 window.__loadFailed = false;
 window.__skelPhase = true;
 renderSkeleton();
 fetchRemote({ page: 1, cid: currentCat, subCid: currentSubCat, kw: '', force: true })
 .then(function () { renderAll(); })
 .catch(function () { /* v336 条137：重试自己失败也不静默——回到失败提示+重试按钮，不再挂死 */ window.__loadFailed = true; window.__skelPhase = false; productGrid.innerHTML = ''; renderAll(); });
 });
 emptyTip.appendChild(__retry);
 return;
 }
 /* v545：搜索是在【当前分类】里进行的，但界面上看不出来——客户明明有这条，切着分类搜就搜不到，
 还以为站点没货。空态里把【在哪个分类里搜的】写出来，并给一颗【去全部里搜】。 */
 var _curCatName = '';
 if (kw && Number(currentCat)) {
 var _cc = (DATA.categories || []).filter(function (x) { return Number(x.id) === Number(currentCat); })[0];
 _curCatName = _cc ? String(_cc.name || '') : '';
 }
 emptyTitle.textContent = kw
 ? (_curCatName ? '【' + _curCatName + '】里没有【' + kw + '】' : '未找到相关资源') /* v627 P5：规范 16.13 定稿——【该搜索暂无资源】改【未找到相关资源】（7 字） */
 : (Number(currentCat) ? '该分类暂无资源' : '该站点暂无资源'); /* v781：空态大标题统一【该XX暂无XX】——分类空=该分类暂无资源，全部空=该站点暂无资源 */
 /* v336 条168：分类空态给“查看全部资源”出口（不再让客人以为站点没货） */
 if (!kw) {
 var __all = document.createElement('button');
 __all.type = 'button'; __all.className = 'empty-clear-btn'; __all.textContent = '查看全部资源';
 __all.addEventListener('click', function () {
 currentCat = 0; currentSubCat = 0; currentPage = 1;
 renderCategories(); fetchRemote({ page: 1, cid: 0, subCid: 0, kw: '' }).then(function(){ renderAll(); }).catch(function(){});
 });
 emptyTip.appendChild(__all);
 }
 /* R183 条17：搜索空态提供【清除搜索】按钮（清词重看全部分类；非搜索空态不显示） */
 if (kw) {
 var __clr = document.createElement('button');
 __clr.type = 'button'; __clr.className = 'empty-clear-btn'; __clr.textContent = '清除搜索';
 __clr.addEventListener('click', function () {
 searchInput.value = '';
 searchClear.classList.remove('show');
 currentPage = 1;
 renderProducts();
 });
 emptyTip.appendChild(__clr);
 /* v626 B3（老板 11-13）：搜索空态精简——只删 v346 条63 那句灰字建议
 （【没找到？换个关键词，或浏览全部资源】），按钮全留：老板拍板【在全部资源里搜】必须留着，
 否则在某个分类里搜不到时，用户被困在分类里出不来。 */
 /* v545：只在某个分类里搜的时候，多给一颗【在全部资源里搜】——一键跳出分类限制 */
 if (_curCatName) {
 var __allSearch = document.createElement('button');
 __allSearch.type = 'button'; __allSearch.className = 'empty-clear-btn';
 __allSearch.textContent = '在全部资源里搜';
 __allSearch.addEventListener('click', function () {
 var _kw = searchInput.value.trim();
 currentCat = 0; currentSubCat = 0; currentPage = 1;
 renderCategories();
 fetchRemote({ page: 1, cid: 0, subCid: 0, kw: _kw }).then(function () { renderAll(); }).catch(function () {});
 });
 emptyTip.appendChild(__allSearch);
 }
 }
 /* v382 条1：删除 v343 条44 的重复【查看全部资源】——上方 v336 条168 已在所有非搜索空态
 （含空分类）输出同名按键，此处再输出一次导致空分类出现两个相同按钮。 */
 return;
 }

 // R303：分页计算——后端已分页时直接用元数据，否则前端切片
 // v630 S6：排序档下 list 已是【全量】，必须走前端切片，不能再认后端的单页元数据
 window.__loadFailed = false; /* v335：能渲染出数据就说明加载已恢复，撤掉“加载失败”标记 */
 var totalPages = (DATA._backendPaged && !__sorted && !__sharing && !__sim) ? (DATA.totalPages || 1) : Math.ceil(list.length / PAGE_SIZE);
 if (currentPage > totalPages) currentPage = totalPages || 1;
 var start = (currentPage - 1) * PAGE_SIZE;
 var pageList = (DATA._backendPaged && !__sorted && !__sharing && !__sim) ? list : list.slice(start, start + PAGE_SIZE);
 /* v746：把【这一屏真实几条 / 这个筛选的 total】记下来，下次铺骨架照这个画（见 __skelCount）。
 这是骨架与真实内容高度对齐的唯一依据——不写死条数，也不给网格加固定高度。 */
 try {
 var _skw = '';
 try { _skw = (searchInput.value || '').trim(); } catch (eKw2) { _skw = ''; }
 window.__shopSkelCtx = (Number(currentCat) || 0) + ':' + (Number(currentSubCat) || 0) + ':' + _skw;
 window.__shopSkelRows = pageList.length;
 window.__shopSkelPage = currentPage;
 if (DATA._backendPaged && !__sorted && !__sharing) {
 window.__shopTotal = Number(DATA.total) || 0;
 window.__shopTotalCtx = window.__shopSkelCtx;
 /* v746：再把【这个筛选的 total】按筛选键持久化一条提示（wnzyq_ 键名规范）。
 内存缓存刷新页面就没了，下一次进站又得退回【一页 20 张】铺骨架 → 又差一行。
 这条提示只用来算骨架条数：接口回来一律以真实数据为准，提示即使过期，误差也被一页上限卡住（≤1 行）。 */
 if (currentPage === 1 && window.__shopTotal > 0) {
 try { localStorage.setItem('wnzyq_skel_hint', JSON.stringify({ k: window.__shopSkelCtx, t: window.__shopTotal, at: Date.now() })); } catch (eH0) { if (window.__silent) window.__silent(eH0); }
 }
 } else { window.__shopTotal = 0; window.__shopTotalCtx = ''; }
 } catch (eSk2) { if (window.__silent) window.__silent(eSk2); }

 // P13 diff：非骨架期、后端分页、有现有卡片、非空态时只更新变化行
 var existingCards = productGrid.querySelectorAll('.product-card[data-pid]');
 var canDiff = !window.__skelPhase && DATA._backendPaged && !__sorted && !__sharing && !__sim && existingCards.length > 0 &&
 productGrid.querySelectorAll('.card-skeleton').length === 0 && pageList.length > 0;
 if (canDiff) {
 /* v736 条5b（修 bug）：差异渲染的【单元】必须是**网格子节点**（.card-shell），不是里面的 .product-card。
    原来这里直接 frag.appendChild(card) / card.remove()，把 .product-card 从 .card-shell 里搬走，
    外壳留在网格里成了空壳 —— 网格视图下每多跑一次差异渲染就多出一格空白（实测点一下视图切换：
    网格 40 个子节点 / 只有 20 张卡 / 20 个空壳，肉眼就是列表中间夹一排空位）。
    这是 v730 加 .card-shell 时就埋下的，不是去掉收藏星引起的；去掉星以后空壳彻底没内容，
    更没法忽视。现在统一用 __unitOf() 取到最外层外壳再搬/删，空壳数恒为 0。 */
 var __unitOf = function (c) { try { return (c && c.closest && c.closest('.card-shell')) || c; } catch (eU) { return c; } };
 var existing = {};
 existingCards.forEach(function(c) { existing[c.dataset.pid] = c; });
 var changed = false;
 var frag = document.createDocumentFragment();
 pageList.forEach(function(p, i) {
 var card = existing[p.id];
 if (card && __productKeyEqual(p, card.__pData)) {
 delete existing[p.id];
 frag.appendChild(__unitOf(card));
 } else {
 changed = true;
 if (card) { var _u0 = __unitOf(card); if (_u0 && _u0.remove) _u0.remove(); delete existing[p.id]; }
 card = buildProductCard(p);
 if (!window.__swipeCommitting) { /* v375：滑切提交期不播入场动画（防闪动） */
 card.classList.add('stagger-in');
 card.style.animationDelay = Math.min(i * 20, 180) + 'ms';
 }
 frag.appendChild(card);
 }
 card.__pData = p;
 });
 for (var id in existing) { var _u1 = __unitOf(existing[id]); if (_u1 && _u1.remove) _u1.remove(); changed = true; }
 /* v736 条5b：历史遗留的空壳（本次修复前渲染出来的）一并清掉，不用等用户手动刷新 */
 Array.prototype.slice.call(productGrid.children).forEach(function (n) {
 if (n.classList && n.classList.contains('card-shell') && !n.querySelector('.product-card')) { n.remove(); changed = true; }
 });
 /* v333 修：原写法是 if (changed || 条数不同) 才 productGrid.appendChild(frag)，
 但卡片早就被 appendChild(frag) 从 productGrid 挪走了 —— 数据没变、条数也没变时
 （最常见：后台静默刷新同一页）判断为 false，卡片再也放不回来，整个列表变空白。
 改为无条件放回，只保留 stagger 动画给真正新增的卡片。 */
 productGrid.appendChild(frag);
 // 更新分页控件（总数可能变了）
 var oldPager = document.getElementById('pager');
 if (oldPager) oldPager.parentNode.removeChild(oldPager);
 __uniPager = null;
 if (totalPages > 1) {
 var pager = document.createElement('div');
 pager.id = 'pager';
 productGrid.parentNode.insertBefore(pager, productGrid.nextSibling);
 if (window.buildUniPager) {
 __uniPager = window.buildUniPager(pager, {
 page: currentPage,
 totalPages: totalPages,
 total: (DATA._backendPaged && !__sorted) ? (DATA.total || 0) : list.length, /* v630 S6：排序档下总数取全量列表长度 */
 unit: '条', /* v627 P6：资源单位统一【条】（老板 11-13 定稿：资源=条、统计=条、分类=个）；此处原写【个】，与主渲染路径默认值不一致 */
 onPage: __turnToPage
 });
 }
 }
 return;
 }

 // DocumentFragment 批量插入；R193 二① 方案A：骨架位上逐条替换真卡（同位置渐变成真卡）
 var frag = document.createDocumentFragment();
 pageList.forEach(function (p, i) {
 var card = buildProductCard(p);
 if (!window.__shopPainted && !window.__swipeCommitting && !window.__fastNav) { /* v357：错峰只播一次；v375：滑切提交期也不播 */
 card.classList.add('stagger-in'); /* R192 二②；R211 二批（用户 09-20）：错峰 30ms 递升改 20ms/项、180ms 封顶（长列表尾部不再越等越久） */
 card.style.animationDelay = Math.min(i * 20, 180) + 'ms';
 }
 frag.appendChild(card);
 });
 productGrid.replaceChildren(frag); /* v361 条1 + v380 条15：全部卡片先收进 DocumentFragment，再一次性原子替换，避免先 replaceChild 进 grid 的卡片被最后一步清掉 */
 /* v721：卡片落位后立刻按【同屏有封面卡】的真实高度对齐无封面卡（纯无封面行不再塌） */
 __ncSyncLater(productGrid); window.__ncWatch(productGrid);
 window.__shopPainted = true; /* v357：首次绘制完成标记（其后切分类/筛选不再重播错峰动画；v380 补回：条15 重写时误删，导致 _stale 判定失效→滑切分类丢缓存） */
 /* v405b 条14-A：每次落定后空闲预取左右邻居分类首屏数据（写缓存格不渲染）——点选/滑动到邻居都秒出，不再白等 */
 clearTimeout(window.__idlePfT);
 window.__idlePfT = setTimeout(function () {
 try {
 [1, -1].forEach(function (d) {
 var nb = window.__catSeqTarget && window.__catSeqTarget(d);
 if (!nb || nb.type === 'all') return;
 /* v412 条3：预热邻居首屏图片——轮播顺滑的本质是【图已在缓存里】。数据预取完成后把前 6 张封面
 用 Image() 拉进 HTTP 缓存，拖拽滑过去时邻居卡片秒显成品图，不再白块闪现 */
 window.__peekCat(nb.type === 'top' ? nb.id : nb.parent, nb.type === 'sub' ? nb.id : 0).then(function (list) {
 (list || []).slice(0, 6).forEach(function (p2) {
 var src = p2 && (p2.img || (p2.coverImages && p2.coverImages[0]));
 if (!src || src.indexOf('data:') === 0) return;
 var im = new Image(); im.src = src;
 });
 });
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }, 500); /* v415 条3：预取提前（原 1500ms）——第一次甩就有邻居缓存，不再【前几次滑不动】 */

 // 分页控件（R14：改用全站统一 .uni-pager 公共组件——与数据统计翻页同款胶囊样式 + 跳页输入；
 // 翻页后回顶改瞬时滚动，原先平滑滚动叠加图片加载会显得"卡一下"）
 var pager = document.createElement('div');
 pager.id = 'pager';
 productGrid.parentNode.insertBefore(pager, productGrid.nextSibling);
 if (window.buildUniPager) {
 __uniPager = window.buildUniPager(pager, { /* R234：接住 setPage 句柄，自动翻页后同步分页条状态 */
 page: currentPage,
 totalPages: totalPages,
 total: (DATA._backendPaged && !__sorted) ? (DATA.total || 0) : list.length, /* v630 S6：排序档下总数取全量列表长度 */
 /* R239：翻页动作收口 __turnToPage 单点——分页条按键（onPage）走本路径 */
 onPage: __turnToPage
 });
 } else if (totalPages > 1) {
 // 兜底：公共组件缺失时退回原内联胶囊样式（不应发生）
 var prev = document.createElement('button');
 prev.textContent = '上一页';
 prev.style.cssText = 'padding:8px 16px;border:1px solid var(--blue2);background:var(--card-bg,#fff);color:var(--blue1);border-radius:999px;cursor:pointer;font-size: 14px;';
 window.__setPagerDisabled(prev, currentPage === 1); // v297（用户 10-04 02:14）：C-242 翻页置灰走公共函数
 prev.onclick = function () { if (currentPage > 1) { currentPage--; renderProducts(); window.scrollTo({top:0,behavior:'smooth'}); } };
 pager.appendChild(prev);
 var info = document.createElement('span');
 info.textContent = '第 ' + currentPage + ' 页，共 ' + totalPages + ' 页'; /* v627 P6：半角【N / M】与括号改中文句式 */
 info.style.cssText = 'color:var(--text-light);font-size: 14px;';
 pager.appendChild(info);
 var next = document.createElement('button');
 next.textContent = '下一页';
 next.style.cssText = 'padding:8px 16px;border:1px solid var(--blue2);background:var(--card-bg,#fff);color:var(--blue1);border-radius:999px;cursor:pointer;font-size: 14px;';
 window.__setPagerDisabled(next, currentPage === totalPages); // v297（用户 10-04 02:14）：C-242 翻页置灰走公共函数
 next.onclick = function () { if (currentPage < totalPages) { currentPage++; renderProducts(); window.scrollTo({top:0,behavior:'smooth'}); } };
 pager.appendChild(next);
 }
 if (window.__btnFit) { window.__btnFit(); setTimeout(function () { try { window.__btnFit(); } catch (e) { if (window.__silent) window.__silent(e); } }, 130); } /* v330 条18 + v369 条1：布局晚定后补跑一次（同管理页口径） */
 try { __renderRecent(); } catch (e) { if (window.__silent) window.__silent(e); } /* v346 条60：渲染后刷新【最近浏览】一行 */
 }

 // R269（用户 09-27 15:14）：根因→R268 修复在 v265 打包时回退丢失，补 renderCarousel + coverImages 字段修正重做
 // ---------- 封面轮播组件 ----------
 /* v333 整理：这段约 86 行的轮播实现与 admin.js 里那份逐字相同，已统一提取到
 ui-common.js 的 window.__renderCarousel（以后只改那一处，前后台自动同步）。
 这里保留转发，公共层万一没加载也不会整页崩。 */
 function renderCarousel(carouselEl, trackEl, dotsEl, fallbackImgEl, images) {
 /* v402 条7：旧本地壳（含与 ui-common 重复的单图分支）删除——ui-common __renderCarousel 恒在（shop 必载），直接唯一源 */
 if (window.__renderCarousel) { window.__renderCarousel(carouselEl, trackEl, dotsEl, fallbackImgEl, images, window.WN_MEDIA_FALLBACK); }
 }

 // ---------- 详情弹窗 ----------
 /* v347：最近浏览——本地记住最近打开的资源（不限条数），列表上方给一行快捷入口；
 形态与分类栏一致：左右滑动 + 右侧三角展开/收起；位置在两个分类栏之下、资源列表之上 */
 function __pushRecent(id) {
 try {
 if (!id) return;
 var arr = JSON.parse(localStorage.getItem('wnzyq_recent') || '[]');
 arr = arr.filter(function (x) { return x !== id; });
arr.unshift(id);
localStorage.setItem('wnzyq_recent', JSON.stringify(arr));
} catch (e) { if (window.__silent) window.__silent(e); }
}
/* v785（右键新增【移除记录】）：最近浏览只存本地（wnzyq_recent），这里的删除**只动本地记录、
   不碰服务器、不动收藏**。删完走 __renderRecent 重画 —— 空到没有胶囊时这一行按既有空态只剩
   【★收藏 N】入口（v731 口径：这一行常驻，不再整条消失）。返回 true/false 供菜单给回执。 */
window.__recentRemove = function (id) {
 var rid = Number(id) || 0;
 if (!rid) return false;
 try {
  var arr = JSON.parse(localStorage.getItem('wnzyq_recent') || '[]');
  if (!arr || !arr.length) return false;
  var before = arr.length;
  arr = arr.filter(function (x) { return Number(x) !== rid; });
  if (arr.length === before) return false;
  localStorage.setItem('wnzyq_recent', JSON.stringify(arr));
  __renderRecent();
  return true;
 } catch (e) { if (window.__silent) window.__silent(e); return false; }
};
function __renderRecent() {
 try {
 var grid = document.getElementById('productGrid');
 if (!grid || !grid.parentNode) return;
 var ids = JSON.parse(localStorage.getItem('wnzyq_recent') || '[]');
 var list = (DATA && DATA.products) || [];
 var items = ids.map(function (id) { for (var i = 0; i < list.length; i++) { if (list[i] && list[i].id === id) return list[i]; } return null; }).filter(Boolean);
 var oldWrap = document.getElementById('recentBarWrap');
 var wasExpanded = false;
 if (oldWrap) {
 var ob = oldWrap.querySelector('.recent-bar');
 wasExpanded = !!(ob && ob.classList.contains('expanded'));
 if (oldWrap.parentNode) oldWrap.parentNode.removeChild(oldWrap);
 }
 /* v731 ①（方案 1.4.4 甲案）：这一行原来【没有浏览记录就整条不渲染】——
    新访客根本看不到收藏入口，等于收藏功能不存在。改成常驻：
    ・ 永远第一个是【★收藏 N】入口
    ・ 有浏览记录时，后面照旧跟浏览胶囊
    ・ 没有记录时只有入口，不显示胶囊 */
 /* v735 条4（老板【把最近浏览这几个字去掉】）：原来入口后面还挂一个 .recent-title【最近浏览】做分隔标题，
    老板要去掉。现在这一行只剩【★收藏 N】+ 浏览胶囊，不再有任何标题文字。
    （元素整块不再创建，不是 display:none —— 免得还占 flex 宽度、影响这一行的横向滚动判定。） */
 var wrap = document.createElement('div'); wrap.id = 'recentBarWrap'; wrap.className = 'recent-bar-wrap';
 var bar = document.createElement('div'); bar.id = 'recentBar'; bar.className = 'recent-bar';
 bar.appendChild(__buildFavEntry());
 items.forEach(function (p) {
 var b = document.createElement('button'); b.type = 'button'; b.className = 'recent-chip';
 /* v779：胶囊上的字是**截短**过的（超过 8 字只留 8 字 + 省略号），右键【复制名称】照 DOM 取
    就会复制到"移动 19元19"，与名字不符。把资源 id 挂在胶囊上，右键按 id 回数据层取全名。 */
 try { b.setAttribute('data-rid', String(Number(p && p.id) || 0)); } catch (eR) { if (window.__silent) window.__silent(eR); }
 /* v544：胶囊高度保持 25px 不变；宽度放不下时标题只留前 8 个字加省略号，别让浏览器把字截在半截 */
 var _rt = String(p.title || p.name || '资源');
 if (_rt.length > 8) {
 var _cut = _rt.slice(0, 8);
 /* 截断正好落在【【】【（】上会留下半截括号，看着像坏了——把它去掉再补省略号 */
 if (/[【（(\[]$/.test(_cut)) _cut = _cut.slice(0, -1);
 b.textContent = _cut + '';
 /* v601（老板 11-10 第 3 条）：这里是自己把字截短的，CSS 量不出【被省略】，
 所以必须手动挂完整名字——否则像【移动 19元19】这种永远看不到全名。
 原来写的是 title = p.title，遇到没有 title 字段的资源就是空串，等于没提示。 */
 b.title = _rt;
 } else { b.textContent = _rt; b.removeAttribute('title'); }
 b.addEventListener('click', function () { openModal(p); });
 bar.appendChild(b);
 });
 var tg = document.createElement('button'); tg.type = 'button'; tg.className = 'recent-toggle'; tg.id = 'recentToggle';
 tg.title = window.__foldTipText(); tg.setAttribute('aria-label', window.__foldTipText());/* v781b：三角 tooltip 全站统一【展开或收起】——位置本身已说明是哪个模块，不再带【分类/收藏/订阅/快捷入口】后缀 */
 tg.innerHTML = '<svg aria-hidden="true" class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
 wrap.appendChild(bar); wrap.appendChild(tg);
 grid.parentNode.insertBefore(wrap, grid);
 var overflow = bar.scrollWidth > bar.clientWidth + 5;
 /* v735 条4（老板【尺寸不允许的时候就只会显示图标和那个数字】）：按**这一行自身宽度**决定收藏入口
    是否收成【★ + 数字】。600px 视口那条媒体查询管不到【窗口不窄但这行被挤窄】的情况（分栏/缩放），
    所以这里实测一次 .recent-bar 的可用宽度，< 560 就挂 .is-tight，并绑一次 resize 跟着变。
    只加/删 class，不动收藏数据层与数字逻辑。 */
 try {
   if (bar.clientWidth && bar.clientWidth < 560) bar.classList.add('is-tight');
   if (!window.__favTightBound) {
     window.__favTightBound = true;
     window.addEventListener('resize', function () {
       try {
         var b2 = document.getElementById('recentBar');
         if (!b2) return;
         b2.classList.toggle('is-tight', !!(b2.clientWidth && b2.clientWidth < 560));
       } catch (eR) { if (window.__silent) window.__silent(eR); }
     });
   }
 } catch (eT) { if (window.__silent) window.__silent(eT); }
 if (wasExpanded) { bar.classList.add('expanded'); tg.classList.add('open'); }
 if (!overflow) tg.style.display = 'none';
 tg.addEventListener('click', function () {
 var open = !bar.classList.contains('expanded');
 tg.classList.toggle('open', open);
 try { tg.setAttribute('aria-expanded', open ? 'true' : 'false'); } catch (eA) {}
 /* v713（老板拍板：全站展开收起同一套动画）：改走 window.__foldAnim。
    原写法 `bar.style.maxHeight = bar.scrollHeight+'px'` 在展开时起始计算值是 `none`（.recent-bar 没有
    max-height），`none → px` 不可插值 ⇒ **展开完全没有动画**，而收起是先钉 px 再过渡 ⇒ 有动画。
    这正是老板说的【有的只有收起有动画，展开没有】的样本。现在两端都是 px。 */
 (function () {
 /* v734（QA【收起动画末帧跳 5px】）：原来这个收起值是**估算**的
    `ceil(chip.bottom - bar.top + 4)` —— 拿的是【最近浏览】标题/胶囊的下沿再加 4，
    但收起态根本没有 padding-bottom（`.recent-bar.expanded{padding-bottom:8px}` 是展开才加的），
    实测估算 35、真实 30 ⇒ 动画收在 35，摘掉 .expanded 那一帧瞬跳 5px。
    改成**按布局算确定值**：收起态 = 容器 padding-top + 一行里最高的子元素（flex 单行 + overflow:hidden 裁掉其余）。
    绝对定位的三角(`.recent-toggle`)不占行高，必须跳过。
    实测（1440 / 390 都是）：padding-top 4 + 最高子项 26（.recent-title 行高 / ★收藏入口）= 30，
    与【摘类后 CSS 决定的真实高】逐像素一致。 */
 var _line = 0;
 try {
 var _cs = getComputedStyle(bar);
 var _pt = parseFloat(_cs.paddingTop) || 0;
 var _mh = 0;
 for (var _i = 0; _i < bar.children.length; _i++) {
 var _k = bar.children[_i];
 var _ks = getComputedStyle(_k);
 if (_ks.position === 'absolute' || _ks.position === 'fixed' || _ks.display === 'none') continue;
 var _kh = _k.getBoundingClientRect().height;
 if (_kh > _mh) _mh = _kh;
 }
 if (_mh > 0) _line = Math.ceil(_pt + _mh);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 if (!_line) _line = 30; /* 兜底 = 实测收起高（4 + 26） */
 if (window.__foldAnim) window.__foldAnim(bar, open, function () { bar.classList.toggle('expanded', open); }, { closedMaxHeight: _line, dur: 220 });
 else { bar.classList.toggle('expanded', open); bar.style.maxHeight = open ? 'none' : _line + 'px'; }
 })();
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 var __modalReturnFocus = null; /* v542：弹窗焦点归还用 */

 /* ================= v731 ②：收藏入口 + 【收藏夹】弹窗（方案 1.4.4 / 1.4.5） ================= */
 var FAV_STAR_PATH = 'M12 3.6l2.6 5.3 5.9.85-4.3 4.15 1 5.85L12 16.9l-5.2 2.75 1-5.85L3.5 9.75l5.9-.85z';
 /* 入口：★收藏 N。常驻在最近浏览这一行最左边。**实际高度 22px（桌面与触屏同高）**。
    v751（12-03）老板「按键高度太高了」→ 全部回落 22；2026-12-09 老板再次确认「不改这里」。
    原注释写的「视觉 26 / 触屏 44」是 v731 的旧口径，已作废。 */
 function __buildFavEntry() {
 var b = document.createElement('button');
 b.type = 'button';
 b.className = 'fav-entry';
 b.id = 'favEntry';
 b.setAttribute('aria-label', '收藏夹');
 b.innerHTML = '<svg class="fav-entry-star" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + FAV_STAR_PATH + '"/></svg>'
 + '<span class="fav-entry-label">收藏</span><span class="fav-entry-num" id="favEntryNum">0</span>';
 b.addEventListener('click', function (ev) { ev.preventDefault(); openFavModal(); });
 __favUpdateEntry(b);
 return b;
 }
 function __favUpdateEntry(el) {
 try {
 var node = el || document.getElementById('favEntry');
 if (!node) return;
 var n = window.__favTotal();
 var num = node.querySelector('.fav-entry-num') || document.getElementById('favEntryNum');
 if (num) num.textContent = String(n);
 node.classList.toggle('is-empty', n === 0);
 node.setAttribute('aria-label', '收藏夹，共 ' + n + ' 条');
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 window.__favUpdateEntry = __favUpdateEntry;

 /* ================= v740：多收藏夹 + 订阅收藏夹 =================
    视图状态：__favView = { mode:'box' }（当前自建夹） 或 { mode:'subs', code:'A7K2M9' }（某个订阅）
    存储结构见数据层：boxes=自建（≤100）、subs=订阅（≤100）。 */
 var __favModalBuilt = false;
 var __favView = { mode: 'box' };
 var __favNewMap = {};      /* code → { idstr: 1 }  本次会话"新增"标记（不持久化） */
 var __favPendingSub = null;/* 输码后待确认订阅：{ code, name, ids } */
 var __favSyncRunning = false;

 function __favEsc(s) {
 try {
 if (window.escapeHtml) return window.escapeHtml(String(s == null ? '' : s));
 return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
 } catch (e) { return String(s == null ? '' : s); }
 }
 function __favClosest(el, sel) {
 while (el && el.nodeType === 1) { if (el.matches && el.matches(sel)) return el; el = el.parentNode; }
 return null;
 }

 /* ---------- base62（?fav= 只读链接用，纯手写无库） ---------- */
 var __B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
 function __b62EncodeIds(ids) {
 try {
 var s = (ids || []).map(function (n) { return String(Number(n) | 0); }).join(',');
 if (!s) return '';
 var bytes = [];
 for (var i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i) & 255);
 var out = [];
 while (bytes.length) {
 var rem = 0, q = [], started = false;
 for (var j = 0; j < bytes.length; j++) {
 var cur = rem * 256 + bytes[j];
 var d = Math.floor(cur / 62);
 rem = cur % 62;
 if (d || started) { q.push(d); started = true; }
 }
 out.push(__B62.charAt(rem));
 bytes = q;
 }
 return out.reverse().join('');
 } catch (e) { if (window.__silent) window.__silent(e); return ''; }
 }
 function __b62DecodeIds(tok) {
 try {
 if (!tok || typeof tok !== 'string' || tok.length > 4000) return null;
 var bytes = [];
 for (var i = 0; i < tok.length; i++) {
 var v = __B62.indexOf(tok.charAt(i));
 if (v < 0) return null;
 var carry = v;
 for (var j = bytes.length - 1; j >= 0; j--) {
 var cur = bytes[j] * 62 + carry;
 bytes[j] = cur & 255;
 carry = cur >> 8;
 }
 while (carry > 0) { bytes.unshift(carry & 255); carry = carry >> 8; }
 }
 var str = '';
 for (var k = 0; k < bytes.length; k++) str += String.fromCharCode(bytes[k]);
 if (!/^[0-9,]+$/.test(str)) return null;
 var parts = str.split(','), out = [];
 for (var p2 = 0; p2 < parts.length; p2++) {
 if (!/^\d+$/.test(parts[p2])) return null;
 var n = parseInt(parts[p2], 10);
 if (n > 0) out.push(n);
 }
 return out.length ? out : null;
 } catch (e) { if (window.__silent) window.__silent(e); return null; }
 }
 window.__favB62Encode = __b62EncodeIds;
 window.__favB62Decode = __b62DecodeIds;

 /* ---------- 通用小弹窗（复用全站弹窗类与按钮类，不新造按钮皮肤） ---------- */
 function __favPrompt(title, placeholder, defaultValue, onOk) {
 try {
 var mask = document.createElement('div');
 mask.className = 'modal-mask fav-prompt-modal';
 mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
 mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
 + '<button class="modal-close-x" type="button" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
 + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">' + __favEsc(title) + '</div></div>'
 + '<input type="text" class="fav-name-input" maxlength="12" placeholder="' + __favEsc(placeholder || '') + '">'
 + '<div class="fav-menu-actions"><button type="button" class="alert-ok" data-ok>确定</button></div>'
 + '</div></div>';
 document.body.appendChild(mask);
 mask.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 var input = mask.querySelector('.fav-name-input');
 if (input) input.value = defaultValue || '';
 setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { try { input && input.focus(); } catch (e2) {} } }, 60);
 function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
 mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
 var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);
 function ok() { var v = String(input ? input.value : '').trim(); if (!v) { if (window.showToast) window.showToast('夹名不能为空', 'info'); return; } close(); if (onOk) onOk(v.slice(0, 12)); }
 var okb = mask.querySelector('[data-ok]'); if (okb) okb.addEventListener('click', ok);
 if (input) input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.preventDefault(); close(); } });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favConfirm(msg, onOk, dangerText) {
 try {
 var mask = document.createElement('div');
 mask.className = 'modal-mask fav-confirm-modal';
 mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
 mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
 + '<button class="modal-close-x" type="button" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
 + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">请确认</div></div>'
 + '<div class="fav-confirm-body">' + __favEsc(msg) + '</div>'
 + '<div class="fav-menu-actions"><button type="button" class="modal-close" data-ok>' + __favEsc(dangerText || '确定') + '</button></div>'
 + '</div></div>';
 document.body.appendChild(mask);
 mask.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
 mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
 var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);
 var okb = mask.querySelector('[data-ok]'); if (okb) okb.addEventListener('click', function () { close(); if (onOk) onOk(); });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* ---------- 右上角浮层图标键（复用 .modal-share-x / .modal-close-x 皮肤） ---------- */
 function __favIcon(kind) {
 if (kind === 'share') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 3.9M15.4 6.6L8.6 10.5"/></svg>';
 if (kind === 'qr') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3M20 14v.01M14 20v.01M20 20v.01"/></svg>';
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H5a2 2 0 0 0-2 2v4"/><path d="M15 3h4a2 2 0 0 1 2 2v4"/><path d="M9 21H5a2 2 0 0 1-2-2v-4"/><path d="M15 21h4a2 2 0 0 0 2-2v-4"/><path d="M7 12h10"/></svg>';
 }
 var __FAV_X_SVG = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>';

 /* ---------- v745 条5：收藏行 / 订阅行 两行折叠（不自己写动画，全走现成能力） ---------- */
 var __FAV_FOLD_KEY = 'wnzyq_fav_fold';
 /* 折叠状态记在 localStorage（与其它 UI 偏好同一做法），刷新后保持。
    默认**都展开**：内容少时折叠反而多一次点击；只有内容溢出才出现三角。 */
 function __favFoldRead() {
 var out = { box: true, sub: true };
 try {
 var s = JSON.parse(localStorage.getItem(__FAV_FOLD_KEY) || '{}');
 if (s && typeof s === 'object') {
 if (s.box === 0 || s.box === false) out.box = false;
 if (s.sub === 0 || s.sub === false) out.sub = false;
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 return out;
 }
 function __favFoldWrite(k, open) {
 try {
 var s = {};
 try { s = JSON.parse(localStorage.getItem(__FAV_FOLD_KEY) || '{}') || {}; } catch (e0) { s = {}; }
 s[k] = open ? 1 : 0;
 localStorage.setItem(__FAV_FOLD_KEY, JSON.stringify(s));
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favRowEls(k) {
 var isSub = (k === 'sub');
 return {
 chips: document.getElementById(isSub ? 'favChipsSub' : 'favChips'),
 tg: document.getElementById(isSub ? 'favToggleSub' : 'favToggleBox')
 };
 }
 /* 三角图形不新造一套：从静态存在的一级分类三角上克隆同一个 <svg>。
    形状、尺寸（20px）、旋转过渡（.toggle-arrow 的 var(--dur-tri) 回弹）因此与全站那 12 处折叠完全一致。 */
 function __favRowArrowInit() {
 var src = document.querySelector('#catToggle .toggle-arrow') || document.querySelector('#subCatToggle .toggle-arrow');
 ['favToggleBox', 'favToggleSub'].forEach(function (id) {
 var b = document.getElementById(id);
 if (!b || b.querySelector('.toggle-arrow')) return;
 if (src) {
 var node = src.cloneNode(true);
 /* 关键：一级分类那颗三角被 shop.js 写过 `style="transform: rotate(-90deg)"` 内联样式，
    克隆会把它一起带过来 —— 内联样式优先级高于类，`.fav-row-toggle.open .toggle-arrow` 就永远不生效
    （实测：按钮有 open 类、三角却一直停在 -90°，也没有过渡）。这里必须把内联样式剥掉，
    旋转回归给 CSS 类，过渡才是 .toggle-arrow 全局那条 var(--dur-tri) 回弹。 */
 node.removeAttribute('style');
 node.removeAttribute('id');
 if (node.getAttribute('class') !== 'toggle-arrow') node.setAttribute('class', 'toggle-arrow');
 b.appendChild(node);
 return;
 }
 /* 兜底：静态三角不在（页面结构变了）时补一个同形的，路径数据与全站唯一那颗一致 */
 var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
 s.setAttribute('class', 'toggle-arrow');
 s.setAttribute('aria-hidden', 'true');
 s.setAttribute('viewBox', '0 0 24 24');
 s.setAttribute('fill', 'currentColor');
 var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
 p.setAttribute('d', 'M7 10l5 5 5-5z');
 s.appendChild(p);
 b.appendChild(s);
 });
 }
/* v760（老板第 2 条【内容出入场动效，不流畅】）：收藏/订阅胶囊行的内容出入场。
   只给**第一行以外**的胶囊做淡入淡出 + 极小位移，理由：
     ・ 第一行恒为 1/1 不动 —— 收起后只剩这一行，它若跟着淡出，画面会闪一下；
     ・ 展开＝入场（opacity 0 + 下移 4px → 1 + 归位），按行序每行递进 10ms；
     ・ 收起＝退场（1 → 0 + 上移 3px），从最后一行往回淡，先消失的正好是最后被裁掉的那行，
       于是【高度在收】和【内容在退】是同一件事，不再是硬裁一刀。
   过渡全部写内联，结束（__foldAnim 的 onDone，240ms）后清空内联，
   所以静止态永远等于 CSS 口径，不留【双层真相】，快速连点也不会残留半透明。 */
function __favChipFxClear(chips) {
  if (!chips || !chips.children) return;
  var kids = chips.children;
  for (var i = 0; i < kids.length; i++) {
    var c = kids[i];
    if (!c || !c.style) continue;
    try { c.style.transition = ''; c.style.opacity = ''; c.style.transform = ''; } catch (e0) { if (window.__silent) window.__silent(e0); }
  }
}
/* 归组：offsetTop 最小的一批＝第一行（不算）；其余按 DOM 序返回，行号用 offsetTop 去重判定。 */
function __favChipFxExtras(chips) {
  var out = [];
  if (!chips || !chips.children) return out;
  var kids = chips.children, base = -1, i = 0, c;
  for (i = 0; i < kids.length; i++) {
    c = kids[i];
    if (!c || !c.classList || !c.classList.contains('fav-chip')) continue;
    if (base < 0 || c.offsetTop < base) base = c.offsetTop;
  }
  if (base < 0) return out;
  for (i = 0; i < kids.length; i++) {
    c = kids[i];
    if (!c || !c.classList || !c.classList.contains('fav-chip')) continue;
    if (c.offsetTop > base + 1) out.push(c);
  }
  return out;
}
/* 把折叠状态落到 DOM（不做动画）：首次渲染与每次重渲染都用它对齐，保证刷新后状态不丢。 */
function __favFoldApply(k) {
  var st = __favFoldRead();
  var e = __favRowEls(k);
  var open = !!st[k];
  if (e.chips) {
    /* 重渲染/重开弹窗时把上一趟可能残留的出入场内联清掉（否则会有一行停在半透明） */
    __favChipFxClear(e.chips);
    e.chips.classList.toggle('is-wrapped', open);
    /* v777：首次渲染也按【第一颗胶囊的真实高】定收起高，不再写死 22 ——
       和 __favRowFold 的收起终点同一口径，避免字体/触屏档把胶囊撑高时又出现
       【容器 22、内容 25/30】的半行裁切。量不到（未布局/无胶囊）才退回 22。 */
    var _foldH = 22;
    try {
      var _firstChip = e.chips.querySelector('.fav-chip');
      if (_firstChip) {
        var _fcH = Math.round(_firstChip.getBoundingClientRect().height);
        if (_fcH >= 16) _foldH = _fcH;
      }
    } catch (eFH) { _foldH = 22; }
    e.chips.style.maxHeight = open ? 'none' : _foldH + 'px';
  }
  if (e.tg) {
    e.tg.classList.toggle('open', open);
    try { e.tg.setAttribute('aria-expanded', open ? 'true' : 'false'); } catch (eA) {}
  }
}
 /* 三角只在内容横向溢出时出现（与一级分类栏同一判据 / 同一套【不溢出就不显示】）。
    量之前先把自己藏起来：否则【藏→现】会改变可用宽度，判定会自己跟自己对不上。 */
 function __favRowOverflow(k) {
 var e = __favRowEls(k);
 if (!e.chips || !e.tg) return;
 e.tg.hidden = true;
 var ovf = false;
 try { ovf = e.chips.scrollWidth > e.chips.clientWidth + 5; } catch (eM) { ovf = false; }
 /* v758（老板第 3 条）：三角不能只在"横向溢出"时出现 ——
    展开后是换行布局，不溢出，三角会消失，用户就没法再收起来了。
    改成：只要这一行有 2 个以上胶囊（真有东西可折），三角就常驻。 */
 var _nChip = 0;
 try { _nChip = e.chips.querySelectorAll('.fav-chip').length; } catch (eN) { _nChip = 0; }
 e.tg.hidden = !(ovf || _nChip > 1);
 e.chips.classList.toggle('is-clipped', ovf);
 }
/* 点三角：高度动画交 window.__foldAnim（收起终点 0，展开终点＝内容真实高，双向都是 px→px），
    三角自身跟着 .open 类旋转（过渡在 .toggle-arrow 的全局规则里，不在这里写时长）。
    v760（老板第 2 条【上一轮叫你加的三角没有动效，内容出入场动效，不流畅啊；还有点击三角后
    三角还有选项都会动，你参考一级二级分类啊】）：
      ・ 三角/标签的位移零化在 CSS 里（.fav-row 改顶端对齐，三角用 `margin-top:1px` 钉在行顶，
        与 `.cat-toggle>.toggle-arrow{margin-top:18px}`、`.sub-cat-toggle{align-self:flex-start}` 同一手法）；
      ・ 内容出入场在下面 extras（第一行以外的胶囊）上做，跟高度动画同一趟 220ms；
      ・ 两个方向都是【确定的 px → 确定的 px】，所以双向都必然有动画。 */
function __favRowFold(k, open) {
  var e = __favRowEls(k);
  if (!e.chips) return;
  __favFoldWrite(k, open);
  if (e.tg) {
    e.tg.classList.toggle('open', open);
    try { e.tg.setAttribute('aria-expanded', open ? 'true' : 'false'); } catch (eA) {}
  }
  var chips = e.chips;
  var apply = function () { chips.classList.toggle('is-wrapped', open); };
  var done = function () { __favChipFxClear(chips); };
  /* v758（老板第 3 条）：收起语义改成【只留一行】，不是【整行消失】——
     一级分类收起是保留第一行裁掉后面，收藏行也要一样。收起高度锁 22px（一行胶囊）。
     桌面档：收起＝单行裁剪、不可横滑（overflow-x:hidden），展开＝换行全显示；
     手机档 ≤430px：两态都是单行、都可横滑（v762 与分类栏/最近浏览对齐），
     三角只做【旋转＝我响应了】的反馈 —— 见 .fav-chips 的 430 媒体查询。 */
  if (!window.__foldAnim) {
    __favChipFxClear(chips);
    chips.classList.toggle('is-wrapped', open);
    chips.style.maxHeight = open ? 'none' : '22px';
    return;
  }
  __favChipFxClear(chips); /* 快速连点：先把上一趟的内联清干净，从静止态起算 */
  /* v760：连点令牌 —— 上一趟的 rAF 如果在新一趟里才跑到，直接作废，免得把刚设好的
     退场起点又推回 1（那一下会看到内容闪回来）。 */
  chips.__favFxTok = (chips.__favFxTok || 0) + 1;
  var tok = chips.__favFxTok;
  var extras = __favChipFxExtras(chips);
  var i = 0, d = 0, n = extras.length;
  if (open) {
    /* 入场起点：透明 + 下移 4px */
    for (i = 0; i < n; i++) {
      extras[i].style.transition = 'none';
      extras[i].style.opacity = '0';
      extras[i].style.transform = 'translateY(4px)';
    }
    void chips.offsetHeight; /* 钉住起点，否则下面设终点会被合并成一次重算 → 无动画 */
    window.__foldAnim(chips, true, apply, { dur: 220, onDone: done });
    /* 下一帧开始入场：先给过渡、强制一次重排、再给终点值（同一拍改会拿不到起始值） */
    requestAnimationFrame(function () {
      if (chips.__favFxTok !== tok) return; /* 已被新一趟接管 */
      var now = __favChipFxExtras(chips);
      var m = now.length;
      for (var j = 0; j < m; j++) {
        d = Math.min(j, 5) * 10;
        now[j].style.transition = 'opacity var(--dur-fast) cubic-bezier(.22,1,.36,1) ' + d + 'ms, transform var(--dur-mask) cubic-bezier(.22,1,.36,1) ' + d + 'ms';
      }
      void chips.offsetHeight;
      for (var t = 0; t < m; t++) {
        now[t].style.opacity = '1';
        now[t].style.transform = 'translateY(0)';
      }
    });
  } else {
    /* 退场起点＝静止态（1 / 0），先把过渡挂上（含反向递进），再改值 */
    for (i = 0; i < n; i++) {
      d = Math.min(n - 1 - i, 5) * 10;
      extras[i].style.transition = 'opacity var(--dur-quick) ease ' + d + 'ms, transform var(--dur-quick) ease ' + d + 'ms';
    }
    void chips.offsetHeight;
    for (i = 0; i < n; i++) {
      extras[i].style.opacity = '0';
      extras[i].style.transform = 'translateY(-3px)';
    }
    /* v776（老板：收起后【收藏】和【订阅】之间空出一大块）：
       原来收起高度硬编码 22px，但一颗胶囊实测 30px（含内边距）——
       它被裁掉 8px，行容器却被这个 22px 撑出一个 28px 的死空白。
       改成**量第一颗胶囊的真实高度**：裁切位置正好等于【一行】，
       行容器高度也随内容走，不再有多余留白。 */
    var _rowH = 0;
    try {
      var _fc = chips.querySelector('.fav-chip');
      if (_fc) _rowH = Math.round(_fc.getBoundingClientRect().height);
    } catch (eRH) { _rowH = 0; }
    if (!_rowH || _rowH < 16) _rowH = 30;
    window.__foldAnim(chips, false, apply, { dur: 220, closedMaxHeight: _rowH, onDone: done });
  }
}

 function __ensureFavModal() {
 if (__favModalBuilt && document.getElementById('favModal')) return document.getElementById('favModal');
 var mask = document.createElement('div');
 mask.className = 'modal-mask';
 mask.id = 'favModal';
 mask.setAttribute('role', 'dialog');
 mask.setAttribute('aria-modal', 'true');
 mask.setAttribute('aria-labelledby', 'favTitle');
 mask.innerHTML = '<div class="modal-box fav-box">'
 + '<div class="modal-content fav-content">'
 + '<div class="modal-title-row fav-title-row">'
 + '<div class="modal-title" id="favTitle">收藏夹</div>'
 + '<div class="fav-topkeys">'
 + '<button type="button" class="modal-share-x" id="favKeyShare" aria-label="分享该收藏夹" aria-haspopup="menu">' + __favIcon('share') + '</button>'
 + '<button type="button" class="modal-close-x" id="favCloseX" aria-label="关闭">' + __FAV_X_SVG + '</button>'
 + '</div>'
 + '</div>'
 /* v745 条5（老板：【订阅和收藏按键可以上下分的，就是收藏那一行在上，订阅在下，
    最右侧都跟一级二级分类一样有个三角展开收起按键】）：原来是一行胶囊，现在拆成两行，
    每行＝【行标签 + 胶囊行 + 三角】。三角只在内容溢出（横向放不下）时才出现，与一级分类栏同一行为；
    折叠动画不自己写，全部走全站统一的 window.__foldAnim（220ms / cubic-bezier(.22,1,.36,1)），
    三角旋转走现成的 .toggle-arrow 全局规则（var(--dur-tri) 220ms 回弹）。
    父容器 .fav-row 是 display:flex，三角用 flex 占位而不是绝对定位——
    这样它不会盖住最后一颗胶囊，也不会在收起时跑到内容上面。 */
 + '<div class="fav-row" id="favRowBox">'
 + '<button type="button" class="fav-row-label fav-row-add" id="favBoxLabel" data-act="addbox" title="新建收藏夹">+ 收藏 0</button>'
 + '<div class="fav-chips" id="favChips"></div>'
 + '<button type="button" class="fav-row-toggle" id="favToggleBox" title="' + window.__foldTipText() + '" aria-label="' + window.__foldTipText() + '" aria-expanded="true" aria-controls="favChips" hidden></button>'
 + '</div>'
 + '<div class="fav-row" id="favRowSub">'
 + '<button type="button" class="fav-row-label fav-row-add" id="favSubLabel" data-act="addsub" title="订阅收藏夹">+ 订阅 0</button>'
 + '<div class="fav-chips" id="favChipsSub"></div>'
 + '<button type="button" class="fav-row-toggle" id="favToggleSub" title="' + window.__foldTipText() + '" aria-label="' + window.__foldTipText() + '" aria-expanded="true" aria-controls="favChipsSub" hidden></button>'
 + '</div>'
 + '<div class="fav-grid" id="favGrid"></div>'
 + '<div class="fav-empty" id="favEmpty" hidden>'
 + '<svg class="fav-empty-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + FAV_STAR_PATH + '"/></svg>'
 + '<div class="fav-empty-t">该收藏夹暂无内容</div>'
 
 + '</div>'
 + '<div class="fav-foot">收藏保存在本机浏览器，换设备或清除缓存会丢失</div>'
 + '</div></div>';
 document.body.appendChild(mask);
 mask.addEventListener('click', function (ev) { if (ev.target === mask) closeFavModal(); });
 var __mn = mask.querySelector('#favNewBoxMini');
 if (__mn) __mn.addEventListener('click', function (ev) { ev.preventDefault(); __favPrompt('新建收藏夹', '夹名（最多 12 字）', '', function (name) { var id = window.__favAddBox(name); if (id) { __favView = { mode: 'box' }; __renderFavModal(); } }); });
  var cx = mask.querySelector('#favCloseX');
 if (cx) cx.addEventListener('click', function (ev) { ev.preventDefault(); closeFavModal(); });
 var ks = mask.querySelector('#favKeyShare'); if (ks) ks.addEventListener('click', function (ev) { ev.preventDefault(); __favShareAll(); });
 var chips = mask.querySelector('#favChips'); if (chips) chips.addEventListener('click', __favChipsClick);
 var chipsSub = mask.querySelector('#favChipsSub'); if (chipsSub) chipsSub.addEventListener('click', __favChipsClick);
 __favRowArrowInit();
 var tgBox = mask.querySelector('#favToggleBox');
 /* v758：标签【+ 收藏 N / + 订阅 N】本身是新建入口 */
 var __lb = mask.querySelector('#favBoxLabel');
 if (__lb) __lb.addEventListener('click', function (ev) { ev.preventDefault(); __favPrompt('新建收藏夹', '夹名（最多 12 字）', '', function (name) { var id = window.__favAddBox(name); if (id) { __favView = { mode: 'box' }; __renderFavModal(); } }); });
 var __ls = mask.querySelector('#favSubLabel');
 if (__ls) __ls.addEventListener('click', function (ev) { ev.preventDefault(); __favSubModal(); });
 __favLabelAddInit = 1;
  if (tgBox) tgBox.addEventListener('click', function (ev) { ev.preventDefault(); __favRowFold('box', !tgBox.classList.contains('open')); });
 var tgSub = mask.querySelector('#favToggleSub');
 if (tgSub) tgSub.addEventListener('click', function (ev) { ev.preventDefault(); __favRowFold('sub', !tgSub.classList.contains('open')); });
 document.addEventListener('keydown', function (ev) {
 if (ev.key === 'Escape' && mask.classList.contains('open')) { ev.preventDefault(); closeFavModal(); }
 });
 __favModalBuilt = true;
 return mask;
 }
 function __favChipsClick(ev) {
 try {
 var t = __favClosest(ev.target, 'button');
 if (!t || !t.parentNode) return;
 var hostId = String(t.parentNode.id || '');
 /* v745 条5：胶囊现在分在两行（收藏行 favChips / 订阅行 favChipsSub），两行都走这一个委托处理 */
 if (hostId !== 'favChips' && hostId !== 'favChipsSub') return;
 var act = t.getAttribute('data-act');
 if (act === 'subs') {
 __favView = { mode: 'subs', code: (window.__favSubs()[0] || {}).code || '' };
 __renderFavModal();
 if (!window.__favSubs().length) __favCodeModal('in');
 return;
 }
 if (act === 'backbox') { __favView = { mode: 'box' }; __renderFavModal(); return; }
 if (act === 'addbox') { __favPrompt('新建收藏夹', '夹名（最多 12 字）', '', function (name) { var id = window.__favAddBox(name); if (id) { __favView = { mode: 'box' }; __renderFavModal(); } }); return; }
 if (act === 'addsub') { __favSubModal(); return; }  /* v752：独立窗口，不再借用收藏码弹窗 */
 var boxId = t.getAttribute('data-box');
 if (boxId) {
 var curId = window.__favCurrentBoxId();
 /* v753（老板【简洁】）：只有 1 个夹时不显示整行夹子，省掉一行高度；
    新建入口挪到标题行右边那颗 +（单夹时才有意义） */
 try {
 /* v758（老板第 4 条）：+ 已经并进标签，标签必须常显 —— 取消"单夹隐藏整行"。 */
 } catch (eR) {}
 if (boxId === curId && t.classList.contains('is-active')) { var b = window.__favBoxById(boxId); if (b) __favBoxMenu(b); }
 else { window.__favSetCurrentBoxId(boxId); __favView = { mode: 'box' }; __renderFavModal(); }
 return;
 }
 var subCode = t.getAttribute('data-sub');
 if (subCode) {
 __favView = { mode: 'subs', code: subCode };
 var s = window.__favSubGet(subCode);
 if (s && s.hasNew) window.__favSubUpdate(subCode, { hasNew: false });
 __renderFavModal();
 return;
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function openFavModal() {
 try {
 var mask = __ensureFavModal();
 __favView = { mode: 'box' };
 /* v770（老板派单 B①【设为默认】）：打开收藏弹窗时先认【默认夹】——
    右键设过的那个夹直接进，用户下次点收藏就落在自己常用的夹里。
    默认夹被删掉了就退回原逻辑（__favCurrentBoxId 自己会兜底选第一个）。 */
 try {
 var __dft = localStorage.getItem('wnzyq_fav_default') || '';
 if (__dft && window.__favSetCurrentBoxId && window.__favSetCurrentBoxId(__dft)) { /* 已切到默认夹 */ }
 } catch (eDft) { if (window.__silent) window.__silent(eDft); }
 __renderFavModal();
 mask.classList.add('open');
 document.body.classList.add('fav-modal-open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 /* v745 条5：渲染那一步弹窗还是 display:none，量不到真实宽度 —— 可见之后再对齐一次折叠状态/三角 */
 __favRowReflow();
 if (!window.__favRowReflowBound) {
 window.__favRowReflowBound = true;
 window.addEventListener('resize', function () {
 try { if (document.getElementById('favModal') && document.getElementById('favModal').classList.contains('open')) __favRowReflow(); } catch (eR) { if (window.__silent) window.__silent(eR); }
 });
 }
 __favAutoSyncSubs();
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function closeFavModal() {
 try {
 var mask = document.getElementById('favModal');
 if (mask) mask.classList.remove('open');
 document.body.classList.remove('fav-modal-open');
 if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 window.openFavModal = openFavModal;
 window.closeFavModal = closeFavModal;
 /* v762 顺手修：全站十几处写的是 `if (window.__renderFavModal) window.__renderFavModal()`，
    但这个函数从来没挂到 window 上，判断恒为假 —— 移出收藏/改名/删夹之后弹窗列表不刷新，
    要关掉重开才看得到变化。挂上去，老调用点不用改就都生效（函数声明已提升，此处赋值可用）。 */
 window.__renderFavModal = __renderFavModal;
 /* v763 同一类漏洞：右键菜单里的【重命名夹】【删除此夹】【清空此夹】都写了
    `if (window.__favPrompt/__favConfirm)`，而这两个函数也从来没挂到 window 上 ——
    判断恒为假，点了什么都不发生。挂上去，老调用点不用改就都生效。 */
 window.__favPrompt = __favPrompt;
 window.__favConfirm = __favConfirm;

 /* ---------- 夹子菜单（点当前夹胶囊 → 改名/删除） ---------- */
 /* v753（老板指出 v752 的"三合一"是敷衍：点进去还是三个选项，等于多一层点击）：
    正确做法是【一个窗口同时把三种分享信息都摆出来】，而不是"选一个再看"。
    链接 / 二维码 / 收藏码 三块并排，各自带自己的复制键，扫或复制都是一步。 */
 function __favShareAll() {
 try {
 var box = window.__favCurrentBox();
 if (!box) return;
 if (!(box.items || []).length) { if (window.showToast) window.showToast('收藏夹暂无内容', 'info'); return; }
 var old = document.getElementById('favShareModal');
 if (old && old.parentNode) old.parentNode.removeChild(old);
 var mask = document.createElement('div');
 mask.className = 'modal-mask fav-share-modal';
 mask.id = 'favShareModal';
 mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
 mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
 + '<button class="modal-close-x" type="button" aria-label="关闭">' + __FAV_X_SVG + '</button>'
 + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">分享【' + __favEsc(box.name) + '】</div></div>'
 /* v758（老板第 2 条）：复制键统一挪到**各模块上方**，和标题同一行靠右；
    每块都有自己的复制键（复制夹链接 / 复制收藏码 / 复制二维码），不再挤在下面。 */
 + '<div class="fav-share-sec"><div class="fav-share-head"><div class="fav-share-lab">链接</div>'
 + '<button type="button" class="btn-ghost" id="favShareCopyLink">复制夹链接</button></div>'
 + '<div class="share-link" id="favShareLinkVal" role="button" tabindex="0" aria-label="点击复制链接">正在生成</div></div>'
 + '<div class="fav-share-sec"><div class="fav-share-head"><div class="fav-share-lab">收藏码</div>'
 + '<button type="button" class="btn-ghost" id="favShareCopyCode">复制收藏码</button></div>'
 + '<div class="fav-share-code" id="favShareCodeVal">--------</div>'
 + '<div class="fav-share-note">在【订阅收藏夹】中输入收藏码即可查看</div></div>'
 + '<div class="fav-share-sec"><div class="fav-share-head"><div class="fav-share-lab">二维码</div>'
 + '<button type="button" class="btn-ghost" id="favShareCopyQr">复制二维码</button></div>'
 + '<div class="fav-qr-wrap" id="favShareQrWrap"><div class="fav-qr-loading">生成中</div></div>'
 + '<div class="fav-share-note">手机扫一扫，直接打开</div></div>'
 + '</div></div>';
 document.body.appendChild(mask);
 mask.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
 mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
 var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);

 var linkVal = mask.querySelector('#favShareLinkVal');
 var codeVal = mask.querySelector('#favShareCodeVal');
 var qrWrap = mask.querySelector('#favShareQrWrap');

 function paint(code) {
 var link = __favShareLink(code);
 /* v757 修：链接从 <input> 改成了 <div class="share-link">（复用系统样式），
    但这里还在写 .value —— div 没有 value 属性，赋值静默失败，链接永远停在【正在生成】。
    改成 textContent。 */
 if (linkVal) linkVal.textContent = link;
 if (codeVal) codeVal.textContent = code;
 if (qrWrap) {
 if (!window.__genQrPng) { qrWrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败</div>'; return; }
 window.__genQrPng(link, 180, function (dataUrl) {
 /* v760：把这一张二维码对应的分享链接落到 img 上 —— 右键【存二维码】要拿它出海报
    （否则收藏夹二维码只能下载裸图，底部文案也就没法按场景换成【查看收藏夹】） */
 qrWrap.innerHTML = dataUrl ? '<img class="fav-qr-img" alt="收藏二维码" data-fav-link="' + __favEsc(link) + '" src="' + dataUrl + '">' : '<div class="fav-qr-loading">二维码生成失败</div>';
 });
 }
 }
 /* 三块共用同一个 shareCode：有就直接画，没有才生成一次 */
 if (box.shareCode) { paint(box.shareCode); }
 else {
 __favPostShare(box, function (code) {
 if (!code) { if (linkVal) linkVal.textContent = '生成失败，请重试'; if (qrWrap) qrWrap.innerHTML = '<div class="fav-qr-loading">生成失败</div>'; return; }
 window.__favSetBoxShareCode(box.id, code);
 paint(code);
 });
 }

 /* v756（老板【收藏码无法复制】）：统一走一个 copyText，clipboard API 优先、execCommand 兜底。
 链接本身就是可点的（share-link 带 user-select:all），点一下直接复制。 */
 function __copyText(txt, okMsg) {
   txt = String(txt || '');
   if (!txt) return;
   function fallback() {
     try {
       var ta = document.createElement('textarea');
       ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
       document.body.appendChild(ta); ta.focus(); ta.select();
       var ok = document.execCommand('copy');
       document.body.removeChild(ta);
       if (window.showToast) window.showToast(ok ? okMsg : '复制失败，请手动选中', ok ? 'success' : 'info');
     } catch (e) { if (window.showToast) window.showToast('复制失败，请手动选中', 'info'); }
   }
   if (navigator.clipboard && navigator.clipboard.writeText) {
     navigator.clipboard.writeText(txt).then(function () {
       if (window.showToast) window.showToast(okMsg, 'success');
     }).catch(fallback);
   } else { fallback(); }
 }
 if (linkVal) {
   linkVal.addEventListener('click', function () { __copyText(linkVal.textContent, '链接已复制'); });
   linkVal.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); __copyText(linkVal.textContent, '链接已复制'); } });
 }
 var cc = mask.querySelector('#favShareCopyCode');
 if (cc) cc.addEventListener('click', function () { __copyText(codeVal ? codeVal.textContent : '', '收藏码已复制'); });
 /* v758：复制夹链接 —— 就是上面那条 link 的文本 */
 var cl = mask.querySelector('#favShareCopyLink');
 if (cl) cl.addEventListener('click', function () { __copyText(linkVal ? linkVal.textContent : '', '夹链接已复制'); });
 /* v758：复制二维码 —— 复制的是**图片本身**到剪贴板，不是下载 */
 var cq = mask.querySelector('#favShareCopyQr');
 if (cq) cq.addEventListener('click', function () {
   var img = qrWrap ? qrWrap.querySelector('.fav-qr-img') : null;
   if (!img) { if (window.showToast) window.showToast('二维码还没生成好', 'info'); return; }
   try {
     fetch(img.src).then(function (r) { return r.blob(); }).then(function (b) {
       if (navigator.clipboard && window.ClipboardItem) {
         var o = {}; o[b.type] = b;
         navigator.clipboard.write([new ClipboardItem(o)]).then(function () { if (window.showToast) window.showToast('二维码已复制', 'success'); })
           .catch(function () { if (window.showToast) window.showToast('请长按保存图片', 'info'); });
       } else if (window.showToast) { window.showToast('请长按保存图片', 'info'); }
     }).catch(function () { if (window.showToast) window.showToast('复制失败，请长按保存', 'info'); });
   } catch (e) { if (window.showToast) window.showToast('复制失败，请长按保存', 'info'); }
 });
 document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && mask.classList.contains('open')) { ev.preventDefault(); close(); } });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favBoxMenu(box) {
 try {
 var mask = document.createElement('div');
 mask.className = 'modal-mask fav-menu-modal';
 mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
 mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
 + '<button class="modal-close-x" type="button" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
 + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">【' + __favEsc(box.name) + '】</div></div>'
 + '<div class="fav-menu-actions"><button type="button" class="alert-ok" id="favBoxRename">改名</button><button type="button" class="modal-close" id="favBoxDelete">删除</button></div>'
 + '</div></div>';
 document.body.appendChild(mask);
 mask.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
 mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
 var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);
 var rn = mask.querySelector('#favBoxRename');
 if (rn) rn.addEventListener('click', function () { close(); __favPrompt('改名', '新夹名（最多 12 字）', box.name, function (name) { if (window.__favRenameBox(box.id, name)) __renderFavModal(); }); });
 var dl = mask.querySelector('#favBoxDelete');
 if (dl) dl.addEventListener('click', function () {
 close();
 __favConfirm('【' + box.name + '】里有 ' + (box.items || []).length + ' 条收藏，删了就没了。确定删除？', function () {
 if (window.__favDeleteBox(box.id)) { __favView = { mode: 'box' }; __renderFavModal(); }
 }, '删除');
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* ---------- 渲染：夹子切换行 + 网格 ---------- */
 function __favLiveOf(id) {
 try {
 var pool = (DATA && DATA.products) || [];
 for (var i = 0; i < pool.length; i++) { if (pool[i] && Number(pool[i].id) === Number(id)) return pool[i]; }
 } catch (e) { if (window.__silent) window.__silent(e); }
 return null;
 }
 function __renderFavChips() {
 try {
 var el = document.getElementById('favChips');
 var elSub = document.getElementById('favChipsSub');
 /* 收藏行：自建夹 + 【+ 新建】。这一行常驻，所以原来那个【← 我的夹】回退胶囊不再需要——
    从订阅视图切回自己的夹，点任意一个夹名胶囊即可（少一颗胶囊，也少一次点击）。 */
 if (el) {
 el.textContent = '';
 var curId = window.__favCurrentBoxId();
 var inSubView = (__favView.mode === 'subs');
 window.__favBoxes().forEach(function (b) {
 var chip = document.createElement('button');
 chip.type = 'button';
 chip.className = 'recent-chip fav-chip' + (!inSubView && b.id === curId ? ' is-active' : '');
 chip.setAttribute('data-box', b.id);
 chip.innerHTML = '<span class="fav-chip-name">' + __favEsc(b.name) + '</span><span class="fav-chip-n">' + (b.items || []).length + '</span>';
 el.appendChild(chip);
 });
 /* v751（老板【订阅有数字收藏没有，强迫症】）：收藏行也把总数写进标签，和【订阅 N】对称
    v757 修：原来写的是 __favBoxes().length（**夹子个数**，只有 1），不是**收藏条数** ——
    收了 19 条也只显示【收藏 1】。改成当前夹的条数，和下方卡片数一致。 */
 /* v758（老板第 4 条：【数字改成收藏夹的个数才对】）：这里显示**夹子个数**，不是条数。 */
 var labBox = document.getElementById('favBoxLabel');
 if (labBox) labBox.textContent = '+ 收藏 ' + window.__favBoxes().length;
 }
 /* 订阅行：每个订阅一个胶囊 + 【+ 订阅】。订阅个数写在行标签上（老板截图里的【订阅 0】）。 */
 if (elSub) {
 elSub.textContent = '';
 var subs = window.__favSubs();
 subs.forEach(function (s) {
 var chip = document.createElement('button');
 chip.type = 'button';
 chip.className = 'recent-chip fav-chip' + ((__favView.mode === 'subs' && s.code === (__favView.code || '')) ? ' is-active' : '');
 chip.setAttribute('data-sub', s.code);
 chip.innerHTML = '<span class="fav-chip-name">' + __favEsc(s.name) + '</span><span class="fav-chip-n">' + (s.items || []).length + '</span>' + (s.hasNew ? '<span class="fav-chip-dot"></span>' : '');
 elSub.appendChild(chip);
 });
 var lab = document.getElementById('favSubLabel');
 if (lab) lab.textContent = '+ 订阅 ' + subs.length;
 }
 /* v783：选中的收藏夹/订阅胶囊若被横滑挤出可视区，先居中滚进来（"看着没选中"的另一半原因） */
 __scrollIntoCenter(el && el.querySelector ? el.querySelector('.fav-chip.is-active') : null);
 __scrollIntoCenter(elSub && elSub.querySelector ? elSub.querySelector('.fav-chip.is-active') : null);
 /* 顺序要紧：先按记住的状态摆好高度，再量溢出决定三角显不显示。 */
 __favRowReflow();
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* 折叠状态 + 三角可见性一次性对齐。
    必须在**弹窗可见之后**再跑一次：首次渲染发生在 mask 加 .open 之前，那时整块 display:none，
    #favChips 的 clientWidth/scrollWidth 全是 0，溢出判定必然为 false，三角就永远不出现。 */
function __favRowReflow() {
 __favFoldApply('box');
 __favFoldApply('sub');
 __favRowOverflow('box');
 __favRowOverflow('sub');
 /* v783：弹窗此时已可见，选中胶囊的宽度才量得到 —— 被横滑挤出可视区就居中滚进来 */
 __scrollIntoCenter(document.querySelector('#favChips .fav-chip.is-active'));
 __scrollIntoCenter(document.querySelector('#favChipsSub .fav-chip.is-active'));
}
 window.__favRowReflow = __favRowReflow;
 function __renderFavGrid() {
 try {
 var grid = document.getElementById('favGrid');
 var empty = document.getElementById('favEmpty');
 if (!grid) return;
 grid.textContent = '';
 var items, source, emptyT;
 if (__favView.mode === 'subs') {
 var sub = window.__favSubGet(__favView.code || '');
 items = sub ? (sub.items || []).slice() : [];
 source = 'sub';
 emptyT = '该订阅暂无内容';
 } else {
 var box = window.__favCurrentBox();
 items = box ? (box.items || []).slice() : [];
 source = 'box';
 emptyT = '该收藏夹暂无内容';
 }
 /* v781（老板：副标题怎么还在／大标题已说清楚）：空态只留大标题【该XX暂无内容】，副标题整行删除，
    这里不再算 emptyD（原【点右上角【码】输入收藏码】/【点击资源卡片上的星标即可收藏至此处】）。 */
 /* v763：渲染顺序跟【这个夹选过的排序口径】走（默认仍是历史行为：按 at 倒序）。
    订阅视图没有右键整理，永远按时间倒序。 */
 var __sortMode = 'time';
 if (source === 'box') {
 try { if (window.__favSortModeGet) __sortMode = window.__favSortModeGet(window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } catch (eS) { __sortMode = 'time'; }
 }
 if (__sortMode === 'name' && window.__favNameCmp) items.sort(window.__favNameCmp);
 /* v770（老板派单 B⑦）：cat 档＝按分类重排后的顺序，存储里已经是目标顺序，
    这里**不能再排**（排了就退回按时间/按名称，用户会以为【重排此夹】没反应）。 */
 else if (__sortMode !== 'cat') items.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
 if (!items.length) {
 grid.hidden = true;
 if (empty) {
 empty.hidden = false;
 var t = empty.querySelector('.fav-empty-t'); if (t) t.textContent = emptyT;
 }
 return;
 }
 grid.hidden = false;
 if (empty) empty.hidden = true;
 var newSet = (source === 'sub') ? (__favNewMap[__favView.code] || {}) : {};
 items.forEach(function (fav) {
 var live = __favLiveOf(fav.id);
 var data = live || { id: fav.id, title: fav.title, price: fav.price, cid: fav.cid, img: fav.img, desc: '' };
 var shell = buildProductCard(data, !live, true);
 shell.classList.add('fav-slot');
 if (!live) {
 shell.classList.add('is-offline');
 var tag = document.createElement('div');
 tag.className = 'fav-offline-tag';
 tag.textContent = '该资源已下架';
 shell.appendChild(tag);
 shell.addEventListener('click', function () { if (window.showToast) window.showToast('已下架，可取消收藏', 'info'); });
 }
 if (source === 'sub' && newSet[String(fav.id)]) {
 var nb = document.createElement('span');
 nb.className = 'fav-new-badge';
 nb.textContent = '新';
 shell.appendChild(nb);
 }
 /* v770（老板派单 C②【编辑备注】）：备注写在卡片右下角小角标上。
    备注是用户自己写的提醒（【等降价】【已发过】这类），所以在卡片本体上就要看得见，
    不能只在菜单里藏着。 */
 if (fav.note) {
 var nbd = document.createElement('span');
 nbd.className = 'fav-note-badge';
 nbd.textContent = String(fav.note).slice(0, 40);
 nbd.title = String(fav.note);
 shell.appendChild(nbd);
 }
 grid.appendChild(shell);
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __renderFavModal() {
 try {
 var mask = document.getElementById('favModal');
 if (!mask) return;
 var title = mask.querySelector('#favTitle');
 if (__favView.mode === 'subs') {
 if (title) title.textContent = '订阅收藏夹（' + window.__favSubs().length + '）';
 } else {
 var box = window.__favCurrentBox();
 if (title) title.textContent = (box ? box.name : '收藏夹') + '（' + (box ? (box.items || []).length : 0) + '）';
 }
 __renderFavChips();
 __renderFavGrid();
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* ---------- 分享（快照：当前夹 → 服务端 → 6 位码 → 可订阅链接） ---------- */
 function __favShareLink(code) { return window.location.origin + '/shop?favcode=' + encodeURIComponent(code); }
 function __favPostShare(box, cb) {
 try {
 var ids = (box.items || []).map(function (it) { return Number(it.id); }).filter(function (n) { return n > 0; });
 if (!ids.length) { cb && cb(null); return; }
 var body = { ids: ids, name: box.name };
 if (box.shareCode) body.code = box.shareCode;
 __dedupFetch('/api/fav/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) })
 .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
 .then(function (res) {
 var j = res && res.body;
 if (j && j.ok && j.code) { cb && cb(j.code); }
 else { if (window.showToast) window.showToast((j && j.msg) || '生成分享码失败', 'error'); cb && cb(null); }
 })
 .catch(function () { if (window.showToast) window.showToast('分享码生成失败', 'error'); cb && cb(null); });
 } catch (e) { if (window.__silent) window.__silent(e); cb && cb(null); }
 }
 /* v785（右键新增【复制链接】）：收藏夹胶囊的链接 = 可订阅分享链接（?favcode=）。
   有 shareCode 直接给；没有就先生成一次并落盘（走的是【分享】同一条 POST，不另造接口）。
   回执三种：empty=夹里没条目（生成不出码）/ fail=生成失败 / noBox=夹没了。 */
 window.__favEnsureLink = function (boxId, cb) {
  var fin = function (link, why) { try { cb && cb(link || '', why || ''); } catch (e0) { if (window.__silent) window.__silent(e0); } };
  try {
   var st = __favLoad();
   var arr = (st && st.boxes) || [], box = null, i;
   for (i = 0; i < arr.length; i++) { if (String(arr[i].id) === String(boxId)) { box = arr[i]; break; } }
   if (!box) { fin('', 'noBox'); return; }
   if (box.shareCode) { fin(__favShareLink(box.shareCode), ''); return; }
   if (!(box.items || []).length) { fin('', 'empty'); return; }
   __favPostShare(box, function (code) {
    if (!code) { fin('', 'fail'); return; }
    try { if (window.__favSetBoxShareCode) window.__favSetBoxShareCode(box.id, code); } catch (e1) { if (window.__silent) window.__silent(e1); }
    fin(__favShareLink(code), '');
   });
  } catch (e) { if (window.__silent) window.__silent(e); fin('', 'fail'); }
 };

 /* ---------- 二维码（内容 = 可订阅链接；无码时先生成） ---------- */
 function __ensureFavQrModal() {
 var m = document.getElementById('favQrModal');
 if (m) return m;
 m = document.createElement('div');
 m.className = 'modal-mask fav-qr-modal';
 m.id = 'favQrModal';
 m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'favQrTitle');
 m.innerHTML = '<div class="modal-box fav-box fav-qr-box">'
 + '<button class="modal-close-x" id="favQrCloseX" type="button" aria-label="关闭">' + __FAV_X_SVG + '</button>'
 + '<div class="modal-content fav-content">'
 + '<div class="modal-title-row"><div class="modal-title" id="favQrTitle">收藏二维码</div></div>'
 + '<div class="fav-qr-wrap" id="favQrWrap"><div class="fav-qr-loading">二维码生成中</div></div>'
 + '<div class="fav-qr-tip">用手机扫码，打开后可订阅该收藏夹</div>'
 + '</div></div>';
 document.body.appendChild(m);
 m.addEventListener('click', function (ev) { if (ev.target === m) __closeFavQrModal(); });
 var cx = m.querySelector('#favQrCloseX'); if (cx) cx.addEventListener('click', function (ev) { ev.preventDefault(); __closeFavQrModal(); });
 document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && m.classList.contains('open')) { ev.preventDefault(); __closeFavQrModal(); } });
 return m;
 }
 function __closeFavQrModal() { var m = document.getElementById('favQrModal'); if (m) m.classList.remove('open'); }
 function __favQrShow(link) {
 try {
 var m = __ensureFavQrModal();
 var wrap = m.querySelector('#favQrWrap');
 if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成中</div>';
 m.classList.add('open');
 if (!window.__genQrPng) { if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败</div>'; return; }
 var size = Math.min(300, Math.max(180, Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.5)));
 window.__genQrPng(link, size, function (dataUrl) {
 if (!dataUrl) { if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败，请重试</div>'; return; }
 if (wrap) wrap.innerHTML = '<img class="fav-qr-img" alt="收藏二维码" data-fav-link="' + __favEsc(link) + '" src="' + dataUrl + '">';
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favQrCurrent() {
 try {
 var box = window.__favCurrentBox();
 if (!box) return;
 if (!(box.items || []).length) { if (window.showToast) window.showToast('收藏夹暂无内容', 'info'); return; }
 if (box.shareCode) { __favQrShow(__favShareLink(box.shareCode)); return; }
 __favPostShare(box, function (code) { if (!code) return; window.__favSetBoxShareCode(box.id, code); __favQrShow(__favShareLink(code)); });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* v773（QA 实测）：菜单在另一个 IIFE 用裸标识符取本函数 → 恒 undefined。挂到 window。 */
 try { window.__favQrCurrent = __favQrCurrent; } catch (eW) { if (window.__silent) window.__silent(eW); }

 /* ---------- 收藏码弹窗（生成收藏码 / 输入共享收藏码 两个 tab） ---------- */
 /* v745 条2（老板【收藏码 6 位 → 8 位，复用资源解锁码的逻辑】）：
    收藏码与资源解锁码现在同一套口径——8 位、字符集 [A-Z0-9]、由 functions/_utils.js 的
    genResourceCode() 生成（服务端 functions/api/fav/share.js 直接调它，没有第二份实现）。
    历史 6 位码不失效：校验先按 8 位判、不匹配再按 6 位判；但新生成的只生成 8 位。 */
 var __FAV_CODE_LEN = 8;
 var __FAV_CODE_LEN_LEGACY = 6;
 function __favCodeValid(code) {
 var v = String(code == null ? '' : code).trim().toUpperCase();
 if (v.length === __FAV_CODE_LEN) return /^[A-Z0-9]+$/.test(v);
 if (v.length === __FAV_CODE_LEN_LEGACY) return /^[A-Z0-9]+$/.test(v); /* 历史码放行 */
 return false;
 }
 function __favCodeInputHint() { return '请输入 ' + __FAV_CODE_LEN + ' 位收藏码，查看后可订阅'; }

 function __ensureFavCodeModal() {
 var m = document.getElementById('favCodeModal');
 if (m) return m;
 m = document.createElement('div');
 m.className = 'modal-mask fav-code-modal';
 m.id = 'favCodeModal';
 m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'favCodeTitle');
 m.innerHTML = '<div class="modal-box fav-box fav-code-box">'
 + '<button class="modal-close-x" id="favCodeCloseX" type="button" aria-label="关闭">' + __FAV_X_SVG + '</button>'
 + '<div class="modal-content fav-content">'
 + '<div class="modal-title-row"><div class="modal-title" id="favCodeTitle">收藏码</div></div>'
 + '<div class="fav-tabs">'
 + '<button type="button" class="fav-tab is-active" data-tab="gen">生成收藏码</button>'
 + '<button type="button" class="fav-tab" data-tab="in">输入收藏码</button>'
 + '</div>'
 + '<div class="fav-panel" id="favPanelGen">'
 + '<div class="fav-code-value" id="favCodeValue">--------</div>'
 + '<div class="fav-code-tip" id="favCodeTip">生成收藏码后即可分享订阅</div>'
 + '<div class="fav-code-actions"><button type="button" class="btn-ghost fav-mini-btn" id="favCodeGen">生成 / 重新分享</button><button type="button" class="btn-ghost fav-mini-btn" id="favCodeCopyLink">复制链接</button></div>'
 + '</div>'
 + '<div class="fav-panel" id="favPanelIn" hidden>'
 + '<input type="text" class="fav-code-in-input" id="favCodeInInput" inputmode="latin" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" placeholder="例如 A7K2M9QC" aria-label="收藏码，8 位字母或数字">'
 + '<div class="fav-code-in-tip" id="favCodeInTip">' + __favCodeInputHint() + '</div>'
 + '<div class="fav-code-actions"><button type="button" class="btn-ghost fav-mini-btn" id="favCodeInGo">查看</button></div>'
 + '</div>'
 + '</div></div>';
 document.body.appendChild(m);
 m.addEventListener('click', function (ev) { if (ev.target === m) __closeFavCodeModal(); });
 var cx = m.querySelector('#favCodeCloseX'); if (cx) cx.addEventListener('click', function (ev) { ev.preventDefault(); __closeFavCodeModal(); });
 m.querySelectorAll('.fav-tab').forEach(function (tb) { tb.addEventListener('click', function () { __favCodeTab(tb.getAttribute('data-tab')); }); });
 var gen = m.querySelector('#favCodeGen'); if (gen) gen.addEventListener('click', function () { __favCodeRefresh(true); });
 var cp = m.querySelector('#favCodeCopyLink'); if (cp) cp.addEventListener('click', function () { __favCodeCopyLink(); });
 var go = m.querySelector('#favCodeInGo'); if (go) go.addEventListener('click', function () { if (__favPendingSub) __favSubscribePending(); else __favCodeLookup(); });
 var input = m.querySelector('#favCodeInInput');
 if (input) {
 input.addEventListener('input', function () { var v = String(input.value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, __FAV_CODE_LEN); if (input.value !== v) input.value = v; });
 input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (__favPendingSub) __favSubscribePending(); else __favCodeLookup(); } });
 }
 document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && m.classList.contains('open')) { ev.preventDefault(); __closeFavCodeModal(); } });
 return m;
 }
 function __closeFavCodeModal() { var m = document.getElementById('favCodeModal'); if (m) m.classList.remove('open'); }
 function __favCodeTab(tab) {
 var m = document.getElementById('favCodeModal'); if (!m) return;
 /* v751（老板【+订阅窗口里怎么还有码，莫名其妙】）：不再让两个入口共用一套 tab。
    入口决定内容 —— 从【分享】进来只看我的码，从【+订阅】进来只看到输入框。
    标题跟着换，避免用户在"订阅"窗口里看到自己的码。 */
 var titleEl = m.querySelector('#favCodeTitle');
 if (titleEl) titleEl.textContent = (tab === 'in') ? '订阅收藏夹' : '分享收藏夹夹';
 var tabsEl = m.querySelector('.fav-tabs');
 if (tabsEl) tabsEl.hidden = true;   /* 两个入口各自直接进对应面板，不需要在窗内切换 */
 m.querySelectorAll('.fav-tab').forEach(function (tb) { tb.classList.toggle('is-active', tb.getAttribute('data-tab') === tab); });
 var gen = m.querySelector('#favPanelGen'); if (gen) gen.hidden = (tab !== 'gen');
 var inp = m.querySelector('#favPanelIn'); if (inp) inp.hidden = (tab !== 'in');
 if (tab === 'in') {
 __favPendingSub = null;
 var go = m.querySelector('#favCodeInGo'); if (go) go.textContent = '查看';
 var tip = m.querySelector('#favCodeInTip'); if (tip) { tip.textContent = __favCodeInputHint(); tip.classList.remove('is-error'); }
 var ii = m.querySelector('#favCodeInInput'); if (ii) { ii.value = ''; setTimeout(function () { try { ii.focus({ preventScroll: true }); } catch (e) { try { ii.focus(); } catch (e2) {} } }, 60); }
 }
 }
 /* v752（老板【+订阅窗口里怎么还有码，莫名其妙，该独立就独立】）：
    【订阅】原来借用收藏码弹窗的【输入共享收藏码】tab —— 用户会在"订阅"窗口里看到自己的码。
    这里给它一个独立窗口：只有输入框，不含任何"我的码"。查询逻辑复用参数化的 __favCodeLookup。 */
 function __favSubModal() {
 try {
 var old = document.getElementById('favSubModal');
 if (old && old.parentNode) old.parentNode.removeChild(old);
 var mask = document.createElement('div');
 mask.className = 'modal-mask fav-sub-modal';
 mask.id = 'favSubModal';
 mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
 mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
 + '<button class="modal-close-x" type="button" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
 + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">订阅收藏夹</div></div>'
 + '<div class="resource-code-input-row"><input type="text" class="resource-code-input" id="favSubInput" inputmode="latin" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" placeholder="例如 A7K2M9QC" aria-label="收藏码，8 位字母或数字"><button type="button" class="resource-code-btn" id="favSubGo">查看</button></div>'
 + '<div class="fav-code-in-tip" id="favSubTip">订阅后可查看该收藏夹内的资源</div>'
 
 + '</div></div>';
 document.body.appendChild(mask);
 mask.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
 mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
 var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);
 var input = mask.querySelector('#favSubInput');
 var tip = mask.querySelector('#favSubTip');
 var go = mask.querySelector('#favSubGo');
 if (input) {
 input.addEventListener('input', function () { var v = String(input.value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, __FAV_CODE_LEN); if (input.value !== v) input.value = v; });
 input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (__favPendingSub) __favSubscribePending(); else __favCodeLookup(input, tip, go); } });
 setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} } }, 80);
 }
 if (go) go.addEventListener('click', function () { if (__favPendingSub) __favSubscribePending(); else __favCodeLookup(input, tip, go); });
 document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && mask.classList.contains('open')) { ev.preventDefault(); close(); } });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favCodeModal(tab) {
 try {
 var m = __ensureFavCodeModal();
 m.classList.add('open');
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 __favCodeTab(tab || 'gen');
 if ((tab || 'gen') === 'gen') __favCodeRefresh(false);
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favCodeRefresh(reShare) {
 try {
 var box = window.__favCurrentBox();
 var m = document.getElementById('favCodeModal'); if (!m) return;
 var val = m.querySelector('#favCodeValue'); var tip = m.querySelector('#favCodeTip');
 if (!box || !(box.items || []).length) { if (val) val.textContent = '--------'; if (tip) tip.textContent = '收藏夹暂无内容'; return; }
 if (box.shareCode && !reShare) { if (val) val.textContent = box.shareCode; if (tip) tip.textContent = '分享此码即可订阅；修改内容后需重新分享'; return; }
 if (tip) tip.textContent = '正在生成'; /* busy-ok: tip 是收藏码弹窗里的说明文字（#favCodeTip），不是按钮，没有 disabled/aria-busy 概念 */
 __favPostShare(box, function (code) {
 if (!code) { if (tip) tip.textContent = '生成失败，请重试'; return; }
 window.__favSetBoxShareCode(box.id, code);
 if (val) val.textContent = code;
 if (tip) tip.textContent = '分享此码即可订阅；修改内容后需重新分享';
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favCodeCopyLink() {
 try {
 var box = window.__favCurrentBox();
 if (!box || !box.shareCode) { if (window.showToast) window.showToast('先生成收藏码', 'info'); return; }
 var link = __favShareLink(box.shareCode);
 if (window.__shareCopyText) { try { window.__shareCopyText(link); } catch (e) { if (window.__silent) window.__silent(e); } }
 if (window.showToast) window.showToast('链接已复制', 'success');
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favCodeLookup(inputEl, tipEl, goEl) {
 try {
 /* v752：参数化 —— 独立订阅窗口（#favSubModal）也走这一套查询逻辑，不再复制第二份 */
 var m = document.getElementById('favCodeModal');
 var input = inputEl || (m && m.querySelector('#favCodeInInput'));
 var tip = tipEl || (m && m.querySelector('#favCodeInTip'));
 var go = goEl || (m && m.querySelector('#favCodeInGo'));
 if (!input) return;
 var code = String(input.value || '').trim().toUpperCase();
 if (!__favCodeValid(code)) {
 /* 提示要说得清"错在哪"：位数不对 / 有非法字符 分开讲，别让人对着"格式不正确"猜 */
 var _badChar = /[^A-Z0-9]/.test(code);
 if (tip) { tip.textContent = _badChar ? '收藏码仅支持字母或数字' : ('请输入 ' + __FAV_CODE_LEN + ' 位收藏码'); tip.classList.add('is-error'); }
 return;
 }
 if (tip) { tip.textContent = '正在查询'; tip.classList.remove('is-error'); } /* busy-ok: tip 是输入收藏码时的说明文字，不是按钮 */
 if (go) { go.disabled = true; if (window.__btnBusy) window.__btnBusy(go, '查询中'); }
 __dedupFetch('/api/fav/share?code=' + encodeURIComponent(code), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
 .then(function (res) {
 var j = res && res.body;
 if (res && res.status === 200 && j && j.ok && Array.isArray(j.ids) && j.ids.length) {
 __favPendingSub = { code: code, name: String(j.name || '订阅').slice(0, 12), ids: j.ids.map(Number).filter(Number) };
 if (tip) { tip.textContent = '【' + __favPendingSub.name + '】共 ' + __favPendingSub.ids.length + ' 条，点下方【订阅】加入'; tip.classList.remove('is-error'); }
 /* 查询成功后必须把按钮恢复可用并改成【订阅】——__btnIdle 会还原"忙碌前的 disabled"，所以先 idle 再置 false */
 if (go) { if (window.__btnIdle) window.__btnIdle(go); go.disabled = false; go.textContent = '订阅'; }
 } else if (res && res.status === 410) { if (tip) { tip.textContent = '收藏码已过期'; tip.classList.add('is-error'); } __favPendingSub = null; }
 else if (res && res.status === 404) { if (tip) { tip.textContent = '收藏码不存在，请核对后重试'; tip.classList.add('is-error'); } __favPendingSub = null; }
 else { if (tip) { tip.textContent = (j && j.msg) || '查询失败，请稍后重试'; tip.classList.add('is-error'); } __favPendingSub = null; }
 })
 .catch(function () { if (tip) { tip.textContent = '查询失败，请检查网络'; tip.classList.add('is-error'); } __favPendingSub = null; })
 .then(function () { if (go && !__favPendingSub) { if (window.__btnIdle) window.__btnIdle(go); go.disabled = false; go.textContent = '查看'; } });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favSubscribePending() {
 try {
 if (!__favPendingSub) return;
 var pending = __favPendingSub;
 var m = document.getElementById('favCodeModal');
 var go = m ? m.querySelector('#favCodeInGo') : null; var tip = m ? m.querySelector('#favCodeInTip') : null;
 if (go) { go.disabled = true; if (window.__btnBusy) window.__btnBusy(go, '订阅中'); }
 __favFetchSnapshots(pending.ids, function (snaps) {
 var r = window.__favSubAdd({ code: pending.code, name: pending.name, items: snaps });
 if (go) { if (window.__btnIdle) window.__btnIdle(go); go.disabled = false; go.textContent = '订阅'; }
 if (r.ok) {
 if (window.showToast) window.showToast('已订阅【' + pending.name + '】', 'success');
 __favPendingSub = null;
 __closeFavCodeModal();
 try { var _sm = document.getElementById('favSubModal'); if (_sm && _sm.parentNode) { _sm.parentNode.removeChild(_sm); if (window.syncBodyLock) window.syncBodyLock(); } } catch (eC) {}  /* v752：独立订阅窗口也要关 */
 __favView = { mode: 'subs', code: pending.code };
 __renderFavModal();
 } else {
 if (tip) { tip.textContent = r.msg || '订阅失败'; tip.classList.add('is-error'); }
 if (window.showToast) window.showToast(r.msg || '订阅失败', r.dup ? 'info' : 'error');
 }
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* ---------- 订阅拉取：把 ids 拉成快照（逐条，失败即跳过=已下架） ---------- */
 function __favFetchSnapshots(ids, done) {
 var need = (ids || []).slice();
 var out = [];
 var i = 0;
 function next() {
 if (i >= need.length) { done && done(out); return; }
 var id = need[i++];
 __dedupFetch('/api/products?id=' + encodeURIComponent(id), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.ok ? r.json() : null; })
 .then(function (res) {
 var full = (res && res.ok && res.product) ? res.product : null;
 if (full && !full.is_hidden && full.is_online !== 0 && full.is_online !== false) out.push(__favSnap(full));
 })
 .catch(function () {})
 .then(next);
 }
 if (!need.length) { done && done(out); return; }
 next();
 }
 function __favSyncOneSub(sub, cb) {
 try {
 __dedupFetch('/api/fav/share?code=' + encodeURIComponent(sub.code), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
 .then(function (res) {
 if (!(res && res.status === 200 && res.body && res.body.ok && Array.isArray(res.body.ids))) { cb && cb(); return; }
 var serverIds = res.body.ids.map(Number).filter(Number);
 var serverName = String(res.body.name || sub.name || '订阅').slice(0, 12);
 var localById = {};
 (sub.items || []).forEach(function (it) { localById[String(it.id)] = it; });
 var added = [];
 serverIds.forEach(function (id) { if (!localById[String(id)]) added.push(id); });
 function apply(newSnaps) {
 var byId = {};
 (newSnaps || []).forEach(function (s) { byId[String(s.id)] = s; });
 var items = serverIds.map(function (id) { return byId[String(id)] || localById[String(id)]; }).filter(Boolean);
 window.__favSubUpdate(sub.code, { name: serverName, items: items, lastSync: Date.now(), hasNew: added.length ? true : sub.hasNew });
 if (added.length) { __favNewMap[sub.code] = {}; added.forEach(function (id) { __favNewMap[sub.code][String(id)] = 1; }); }
 cb && cb();
 }
 if (added.length) __favFetchSnapshots(added, apply); else apply([]);
 })
 .catch(function () { cb && cb(); });
 } catch (e) { if (window.__silent) window.__silent(e); cb && cb(); }
 }
 function __favAutoSyncSubs() {
 try {
 var subs = window.__favSubs();
 if (!subs.length || __favSyncRunning) return;
 __favSyncRunning = true;
 var list = subs.slice();
 var left = list.length;
 list.forEach(function (s) {
 __favSyncOneSub(s, function () {
 left--;
 if (left <= 0) {
 __favSyncRunning = false;
 var mask = document.getElementById('favModal');
 if (mask && mask.classList.contains('open')) __renderFavModal();
 }
 });
 });
 } catch (e) { __favSyncRunning = false; if (window.__silent) window.__silent(e); }
 }

 /* ================= 只读分享视图（?favcode= 可订阅 / ?fav= base62 只读） ================= */
 function __favShareRenderBar(n) {
 try {
 var old = document.getElementById('favShareBar');
 if (old && old.parentNode) old.parentNode.removeChild(old);
 var bar = document.createElement('div');
 bar.id = 'favShareBar';
 bar.className = 'fav-share-bar';
 bar.setAttribute('role', 'status');
 var namePart = window.__favShareName ? ('【' + __favEsc(window.__favShareName) + '】') : '';
 bar.innerHTML = '<span class="fav-share-bar-text">' + namePart + '分享的收藏（' + Number(n || 0) + ' 条）</span>'
 + '<span class="fav-share-bar-actions">'
 + (window.__favShareCode ? '<button type="button" class="fav-share-bar-back fav-share-bar-sub" id="favShareSubBtn">订阅该收藏夹</button>' : '')
 + '<button type="button" class="fav-share-bar-back" id="favShareBackBtn">返回收藏夹</button>'
 + '</span>';
 var anchor = (typeof productGrid !== 'undefined' && productGrid && productGrid.parentNode) ? productGrid : null;
 if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor);
 else document.body.insertBefore(bar, document.body.firstChild);
 var bk = bar.querySelector('#favShareBackBtn'); if (bk) bk.addEventListener('click', function (ev) { ev.preventDefault(); __favShareExit(); });
 var sb = bar.querySelector('#favShareSubBtn');
 if (sb) sb.addEventListener('click', function (ev) {
 ev.preventDefault();
 var code = String(window.__favShareCode || '').toUpperCase();
 if (!code) return;
 /* 已订阅 → 这一下就是【取消订阅】；否则 → 订阅。状态只认 localStorage.subs，不另存内存态。 */
 if (window.__favSubGet(code)) { __favShareUnsubscribe(code); return; }
 if (__favShareSubPending) return; /* 上一次订阅还在抓快照，别重复发（否则第二次必报"已经订阅过"） */
 __favSubscribeByCode(code, window.__favShareName, window.__favShareIds);
 });
 /* 挂完监听先按本机数据把按钮摆到正确状态：之前订阅过、再次打开这条链接，直接就是【已订阅】。 */
 __favShareSyncSubBtn();
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* v740 条3（QA 实测：订阅成功但按钮文字不变，还能再点一次）：
    订阅键改成**两态开关**，唯一真相是 localStorage.subs（window.__favSubGet(code)）：
      ・ 未订阅：主色实心【订阅该收藏夹】→ 点击 = 加入订阅
      ・ 已订阅：次要样式【已订阅 ✓】→ 点击 = 取消订阅（老板口径：用户可能想退订）
      ・ 订阅中：只在【点了、快照还在回来的路上】这零点几秒出现（不写盘、不落状态），
        作用是不让人连点两次、也不让按钮看起来没反应。最终态一律由 subs 决定。
    口径写进规范【订阅按钮状态机】：
      ① 进页面/渲染提示条时同步一次（refresh 后仍是【已订阅】）
      ② 订阅成功/失败、取消成功后各同步一次
      ③ 其它标签页改了 subs（storage 事件）也同步 —— 三处都走这一个函数，文案只有一份。
    注意：不乐观翻面。写盘成功才显示【已订阅】，避免"界面说订了、刷新又变回去"。 */
var __favShareSubPending = false;
function __favShareSyncSubBtn() {
 try {
 var btn = document.getElementById('favShareSubBtn');
 if (!btn) return;
 var code = String(window.__favShareCode || '').toUpperCase();
 if (!code) { btn.hidden = true; return; }
 var on = !!window.__favSubGet(code);
 btn.hidden = false;
 if (btn.classList) { btn.classList.toggle('is-on', on); btn.classList.remove('is-busy'); }
 btn.removeAttribute('aria-busy');
 btn.innerHTML = on ? '已订阅<span class="fav-share-sub-tick" aria-hidden="true">✓</span>' : '订阅该收藏夹';
 btn.setAttribute('aria-pressed', on ? 'true' : 'false');
 btn.setAttribute('aria-label', on ? '已订阅，点击取消订阅' : '订阅该收藏夹');
 btn.title = on ? '点击取消订阅' : '';
 } catch (e) { if (window.__silent) window.__silent(e); }
}
window.__favShareSyncSubBtn = __favShareSyncSubBtn;
/* 取消订阅：删本机订阅记录 → 翻按钮 → 【订阅】胶囊的数字跟着减 1。
   分享视图本身不动（仍显示对方的内容），要退出请点【返回收藏夹】。 */
function __favShareUnsubscribe(code) {
 var c = String(code || '').toUpperCase();
 if (!c) return;
 var sub = window.__favSubGet(c);
 var nm = (sub && sub.name) ? sub.name : String(window.__favShareName || '订阅').slice(0, 12);
 var ok = window.__favSubRemove(c);
 __favShareSyncSubBtn();
 /* 收藏弹窗里那颗【订阅 N】胶囊的数字 = subs.length，就地重画一次，不用等下次打开弹窗 */
 try { if (document.getElementById('favChips')) __renderFavChips(); } catch (eC) { if (window.__silent) window.__silent(eC); }
 if (window.showToast) window.showToast(ok ? ('已取消订阅【' + nm + '】') : '取消订阅失败', ok ? 'info' : 'error');
}
function __favSubscribeByCode(code, name, ids) {
 if (!code || !ids || !ids.length) return;
 var btn = document.getElementById('favShareSubBtn');
 __favShareSubPending = true;
 if (btn) { if (btn.classList) btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true'); btn.textContent = '订阅中'; } /* busy-ok: 已手工实现忙碌态三件套（is-busy 类 + aria-busy + 文案），与 __btnBusy 等价；复原在 __favShareSubPending 落回的分支里成对出现，不走统一套是为了让这个键在订阅过程中仍可点【取消】 */
 __favFetchSnapshots(ids, function (snaps) {
 __favShareSubPending = false;
 var nm = String(name || '订阅').slice(0, 12);
 var r = window.__favSubAdd({ code: code, name: nm, items: snaps });
 /* 不管成功 / 重复 / 超上限，都按真实存储同步一次按钮 —— dup 也算"已订阅"，界面必须和 subs 一致 */
 __favShareSyncSubBtn();
 try { if (document.getElementById('favChips')) __renderFavChips(); } catch (eC) { if (window.__silent) window.__silent(eC); }
 if (r.ok) { if (window.showToast) window.showToast('已订阅【' + nm + '】', 'success'); }
 else { if (window.showToast) window.showToast(r.msg || '订阅失败', r.dup ? 'info' : 'error'); }
 });
}
 function __favShareFetchMissing() {
 var ids = window.__favShareIds || [];
 var have = {};
 (DATA.products || []).forEach(function (p) { have[Number(p.id)] = 1; });
 var missing = ids.filter(function (id) { return !have[Number(id)]; });
 if (!missing.length) return Promise.resolve();
 var tasks = missing.slice(0, __FAV_MAX).map(function (id) {
 return __dedupFetch('/api/products?id=' + encodeURIComponent(id), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.ok ? r.json() : null; })
 .then(function (res) {
 var full = (res && res.ok && res.product) ? res.product : null;
 if (full && !full.is_hidden && full.is_online !== 0 && full.is_online !== false) {
 var exists = (DATA.products || []).some(function (x) { return Number(x.id) === Number(full.id); });
 if (!exists) DATA.products.push(full);
 }
 })
 .catch(function () {});
 });
 return Promise.all(tasks);
 }
 var __favShareSyncing = false;
 function __favShareAfterLoad() {
 if (!window.__favShareIds || !window.__favShareIds.length) return;
 if (__favShareSyncing) return;
 __favShareSyncing = true;
 __favShareFetchMissing().then(function () {
 __favShareSyncing = false;
 try { renderAll(); } catch (e) { if (window.__silent) window.__silent(e); }
 }).catch(function () {
 __favShareSyncing = false;
 try { renderAll(); } catch (e) { if (window.__silent) window.__silent(e); }
 });
 }
 function __favShareClearUrl() {
 try {
 var u = new URL(window.location.href);
 u.searchParams.delete('fav');
 u.searchParams.delete('favcode');
 window.history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : ''));
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favShareIdsReset() {
 window.__favShareIds = null;
 window.__favShareCode = '';
 window.__favShareName = '';
 __favShareClearUrl();
 var bar = document.getElementById('favShareBar');
 if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
 }
 function __favShareExit() {
 __favShareIdsReset();
 try { renderAll(); } catch (e) { if (window.__silent) window.__silent(e); }
 try { if (window.openFavModal) window.openFavModal(); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __favShareInit() {
 var q = '', qc = '';
 try { var sp = new URLSearchParams(window.location.search); q = sp.get('fav') || ''; qc = sp.get('favcode') || ''; } catch (e) { q = ''; qc = ''; }
 if (qc) {
 window.__favShareCode = String(qc).toUpperCase();
 /* v745 条2：链接里的码也要先过格式（8 位新码 / 6 位历史码）。格式都不对就别发请求了，
    直接给一句人话——否则用户只会看到笼统的"分享链接已失效"。 */
 if (!__favCodeValid(window.__favShareCode)) {
 window.__favShareCode = '';
 window.__favShareIdsReset();
 setTimeout(function () { if (window.showToast) window.showToast('收藏码格式不正确', 'error'); }, 500);
 return;
 }
 window.__favShareName = '';
 window.__favShareIds = [];
 __dedupFetch('/api/fav/share?code=' + encodeURIComponent(window.__favShareCode), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
 .then(function (res) {
 if (res && res.status === 200 && res.body && res.body.ok && Array.isArray(res.body.ids)) {
 window.__favShareIds = res.body.ids.map(Number).filter(Number);
 window.__favShareName = res.body.name || '';
 __favShareRenderBar(window.__favShareIds.length);
 __favShareAfterLoad();
 } else {
 var expired = res && res.status === 410;
 __favShareIdsReset();
 setTimeout(function () { if (window.showToast) window.showToast(expired ? '分享已过期' : '分享链接已失效', 'error'); }, 500);
 }
 })
 .catch(function () { __favShareIdsReset(); });
 return;
 }
 if (!q) return;
 var ids = __b62DecodeIds(q);
 if (!ids || !ids.length) {
 __favShareIdsReset();
 setTimeout(function () { if (window.showToast) window.showToast('分享链接已失效', 'error'); }, 500);
 return;
 }
 window.__favShareIds = ids;
 window.__favShareCode = '';
 window.__favShareName = '';
 __favShareRenderBar(ids.length);
 }

 window.__favAfterToggle = function () {
 try {
 __favUpdateEntry();
 var mask = document.getElementById('favModal');
 if (mask && mask.classList.contains('open')) __renderFavModal();
 } catch (e) { if (window.__silent) window.__silent(e); }
 };

 /* v730 ③：详情弹窗收藏星标——动态插进 .modal-box（本批只允许改 shop.js/shop.css，不动 shop.html）。
    位置与关闭叉同一族浮层键：top:12px、在 × 左边（right:64px），尺寸与 × 同高。
    注意不能放 top:12/right:64 之外的地方：弹窗标题行的价格靠右，靠右第二颗键会压到价格（实测）。 */
 function __ensureModalFavBtn() {
 try {
 var box = document.getElementById('modalBox');
 if (!box) return null;
 var b = document.getElementById('modalFavBtn');
 if (b) return b;
 b = document.createElement('button');
 b.type = 'button'; b.id = 'modalFavBtn'; b.className = 'modal-fav-x';
 b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.85-4.3 4.15 1 5.85L12 16.9l-5.2 2.75 1-5.85L3.5 9.75l5.9-.85z"/></svg>';
 b.addEventListener('click', function (ev) {
 ev.preventDefault(); ev.stopPropagation();
 var p = currentProduct;
 if (!p || !p.id) return;
 var on = window.__favToggle(p.id, p);
 if (on === null) return; /* 超上限/写失败：提示已由数据层给过 */
 /* v732：同卡片星标——仅新增收藏成功上报一次（取消不扣、失败不报） */
 if (on === true) track(p.id, 'favorite');
 if (window.showToast) window.showToast(on ? '已收藏，可在资源页顶部【收藏】里查看' : '已取消收藏', on ? 'success' : 'info');
 if (window.__favAfterToggle) window.__favAfterToggle(); /* v731：入口数字 + 收藏弹窗列表一起刷 */
 });
 box.appendChild(b);
 return b;
 } catch (e) { if (window.__silent) window.__silent(e); return null; }
 }
 function openModal(p) {
 /* v338 条40：列表瘦身模式——列表数据不带详情大字段（'detail' 键整个不存在）。
 打开弹窗时先按 id 单拉完整数据再展示，拉失败则按无详情降级，绝不开天窗。 */
 if (p && !('detail' in p)) {
 /* v340 条6：秒开——不再等接口回来才开弹窗（此前点卡片要等约 1 秒）。
 先用列表已有数据立刻打开，详情大字段回来后再就地补进详情区。 */
 var __pid = p.id;
 p.detail = '';
 openModal(p);
 __dedupFetch('/api/products?id=' + encodeURIComponent(__pid), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.ok ? r.json() : null; })
 .then(function (res) {
 var full = (res && res.ok && res.product) ? res.product : null;
 if (!full) return;
 (DATA.products || []).forEach(function (x, i) { if (x && x.id === full.id) DATA.products[i] = full; });
 /* 弹窗仍停在这条资源上才补内容，避免补错窗口 */
 if (!currentProduct || currentProduct.id !== __pid) return;
 if (!document.getElementById('modalMask') || !document.getElementById('modalMask').classList.contains('open')) return;
 currentProduct.detail = full.detail || '';
 if (full.detail) {
 modalDetail.innerHTML = sanitizeHTML(full.detail);
 bindQuoteCopyButtons(modalDetail);
 bindMediaFail(modalDetail); bindLightbox(modalDetail); bindFileCards(modalDetail);
 modalDetail.style.display = 'block';
 }
 var _imgs = full.detailImages || [];
 if (_imgs.length) {
 currentProduct.detailImages = _imgs;
 _imgs.forEach(function (url) {
 if (!url) return;
 var im = document.createElement('img');
 im.decoding = 'async'; im.alt = '资源详情图'; /* v528：内容图要有替代文字，读屏和图片挂了都靠它 */ im.style.cursor = 'zoom-in'; /* v781b：新建的 img（无旧图）不再压 opacity:0——压了就连 .m-loading 的流光一起藏掉，加载期是纯空白 */
 im.loading = 'lazy'; /* v439 #57 */
 im.className = 'm-loading';
 im.onload = function () { this.classList.remove('m-loading'); this.style.opacity = '1'; };
 im.onerror = function () { this.onerror = null; this.src = window.WN_MEDIA_FALLBACK; if (this.classList) this.classList.add('media-fail'); this.classList.remove('m-loading'); this.style.opacity = '1'; };
 im.src = url;
 im.addEventListener('click', function () { window.openLightbox(url); });
 if (window.mediaStable) window.mediaStable(im);
 modalMedia.appendChild(im);
 });
 }
 })
 .catch(function () {});
 return;
 }
 // v294：弹窗打开时 pushState，后退先关弹窗。
 // v395-4 根修：原 1247 行自行 pushState('?pid='+id) 与 __modalKit 的哨兵 push 重复入账——
 // 历史栈多两条、kit 实账只记一条，Esc 关窗只 back 一次 → 地址栏残留 ?pid=1，
 // 用户刷新时 checkSharePid 又自动弹窗（实测复现【明明关了，刷新自己弹开】）。
 // 现整段删除，历史写入收口 __modalKit 唯一源（其哨兵 URL 与当前页一致、关窗如数 back）；
 // ?pid= 分享直达通道不受影响（ui-common.js:2688 生成的分享链接 + checkSharePid 落地照常）。
 currentProduct = p;
 try { if (window.__ogDynamic) window.__ogDynamic(p); } catch (e) { if (window.__silent) window.__silent(e); } /* v439 #72：分享卡片动态化 */
 try { if (!window.__pvMode) __pushRecent(p.id); } catch (e) { if (window.__silent) window.__silent(e); }
 try { __renderRecent(); } catch (e) { if (window.__silent) window.__silent(e); }
 currentVariant = null;
 /* v633（老板 11-16 第5条【资源里面的咨询客服弹窗信息都不对，甚至都没有】）：
 打开详情时这里只设了 currentProduct / currentVariant，**从来没调 updateContactBtn()** ——
 于是客服键用的还是上一个资源的链接（或者从来没绑过 onclick，点了完全没反应）。
 现在每次打开详情都重绑一次：链接、二维码、跳转文案都跟着这条资源走。 */
 try { updateContactBtn(); } catch (eC) { if (window.__silent) window.__silent(eC); }
 track(p.id, 'view');

 /* v358 S3：详情弹窗上/下一条——左右箭头＋横滑（列表顺序）；关闭弹窗不做任何滚动操作 */
 try {
 var _ids = window.__visibleIds || [];
 var _mi = _ids.indexOf(Number(p.id));
 window.__modalSeq = { ids: _ids, i: _mi };
 var _mm = document.getElementById('modalMask');
 /* v360 条3：箭头按键已按老板要求移除——上/下一条只保留滑动 */
 } catch (e0) { if (window.__silent) window.__silent(e0); }

 // R256：清除详情弹窗骨架
 var _mdSkel = document.getElementById('modalSkeleton'); if (_mdSkel) _mdSkel.style.display = 'none';
 // R256：详情弹窗封面轮播
 var _covArr = Array.isArray(p.coverImages) ? p.coverImages : (p.img ? [p.img] : []);
 /* v720 ③④：没有封面 → 图区（单图 .modal-cover / 多图轮播）整块不渲染。
    改前：无封面仍渲染 646×363（桌面）/300×200（手机）的空灰块，占弹窗高度 41%/29%。
    这里必须同时清掉上一次打开留下的轮播状态，否则【先开有图资源、再开无图资源】会残留空轮播位。 */
 var _modalBoxEl = document.getElementById('modalBox');
 var _modalCarEl = document.getElementById('modalCarousel');
 if (!_covArr.length) {
 try { modalCover.style.display = 'none'; modalCover.removeAttribute('src'); modalCover.onclick = null; } catch (eCh) { if (window.__silent) window.__silent(eCh); }
 try { if (_modalCarEl) _modalCarEl.style.display = 'none'; } catch (eCc) { if (window.__silent) window.__silent(eCc); }
 try { if (_modalBoxEl) _modalBoxEl.classList.add('no-cover'); } catch (eMb) { if (window.__silent) window.__silent(eMb); }
 } else {
 try { modalCover.style.display = ''; } catch (eCd) { if (window.__silent) window.__silent(eCd); }
 try { if (_modalBoxEl) _modalBoxEl.classList.remove('no-cover'); } catch (eMr) { if (window.__silent) window.__silent(eMr); }
 renderCarousel(_modalCarEl, document.getElementById('modalCcTrack'), document.getElementById('modalCcDots'), modalCover, _covArr);
 }
 // R273：单图回退条件化——多图时 modalCover 由 renderCarousel 隐藏，不再被 loadImg 翻回来
 var _mainImg = _covArr[0] || p.img || '';
 /* v587 用户 11-09 深入测试：详情封面原来 alt=""，读屏只会读【图片】。
 这张图是资源主图，有实际含义，改成【资源标题 + 封面】，读屏能听出是哪条资源。 */
 try { modalCover.alt = (p.title ? p.title + ' 封面图' : '资源封面图'); } catch (eAlt) {}
 if (_covArr.length === 1) {
 /* v781b（老板：加载过程中只有闪光）：弹窗封面是**复用同一个 img**（#modalCover 写死在 shop.html），
    上一屏资源的主图会一直挂在元素上——所以它以前必须靠 opacity:0 遮住，代价是加载期整块透明、流光也看不见。
    这里改成【换资源时先把旧图摘掉】：旧像素不在元素上就不可能闪现（R208 要防的就是这个），
    而 loadImg 随后看到的是「首挂」（无 src）分支 → 不压透明 → .m-loading 的流光露出来。
    注意：同一个资源重复打开不摘（src 相同，缓存里已有像素，摘了反而多一次解码）。 */
 try {
 if (_mainImg && modalCover.getAttribute('src') && modalCover.getAttribute('src') !== _mainImg) modalCover.removeAttribute('src');
 } catch (eCs) { if (window.__silent) window.__silent(eCs); }
 loadImg(modalCover, _mainImg);
 modalCover.style.cursor = 'zoom-in';
 modalCover.classList.remove('cover-enter'); void modalCover.offsetWidth; modalCover.classList.add('cover-enter'); /* v401 条8：单图封面与轮播首图统一弹簧滑入入场 */
 modalCover.onclick = function () { if (_mainImg) window.openLightbox(_mainImg, { list: _covArr.slice(), from: modalCover }); }; /* v401 条9：带组开灯箱（与轮播图同口径） */
 }
 modalTitle.textContent = p.title || '';
 modalTitle.title = p.title || ''; // v294：196 弹窗标题悬停显示完整内容
 /* v730 ③：弹窗星标跟着当前资源走（每次打开都重绑 id/标题，并按本机数据定状态） */
 try {
 var __fbtn = __ensureModalFavBtn();
 if (__fbtn) {
 __fbtn.setAttribute('data-fav-id', String(p.id || 0));
 __fbtn.setAttribute('data-fav-title', String(p.title || '').slice(0, 40));
 __favPaint(__fbtn, window.__favHas(p.id));
 }
 } catch (eFb) { if (window.__silent) window.__silent(eFb); }
 modalDesc.textContent = p.desc || '';

 // 详细描述（支持 HTML 超链接，如 <a href="链接">点击查看</a>）
 if (p.detail && p.detail.trim()) {
 modalDetail.innerHTML = sanitizeHTML(p.detail);
 bindQuoteCopyButtons(modalDetail); // v296（用户 10-04 03:01）：引用块加复制按钮
 bindMediaFail(modalDetail); bindLightbox(modalDetail);
 bindFileCards(modalDetail); // v320（用户 10-05 22:37）：客户端文件卡渲染
 modalDetail.style.display = 'block';
 } else {
 modalDetail.style.display = 'none';
 }

 // 详情多图 + 多视频
 modalMedia.innerHTML = '';
 var images = p.detailImages || [];
 var videos = p.detailVideos || [];
 images.forEach(function (url) {
 if (!url) return;
 var im = document.createElement('img');
 im.decoding = 'async'; /* R193c ⑩ */
 im.alt = '资源详情图'; /* v528：内容图要有替代文字，读屏和图片挂了都靠它 */
 im.style.cursor = 'zoom-in';
 /* v781b：这里是每次重新 createElement 的新 img（没有旧图可闪），压 opacity:0 会让
    .m-loading 的流光一起不可见 → 加载期只剩空白。保留 .m-loading（尺寸/流光来源），去掉透明。 */
 im.loading = 'lazy'; /* v439 #57 */
 im.className = 'm-loading'; /* v309:加载前CSS占位，尺寸恒定*/
 im.onload = function () { this.classList.remove('m-loading'); this.style.opacity = '1'; };
 im.onerror = function () { this.onerror = null; this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) this.classList.add('media-fail'); this.classList.remove('m-loading'); this.style.opacity = '1'; this.style.display = 'block'; };
 im.src = url;
 im.addEventListener('click', function () {
 /* v359 条3：本媒体区即一组（封面+正文媒体同容器）——组内所有图/视频传给灯箱，左右滑在本组内切 */
 var srcs = Array.prototype.map.call(modalMedia.querySelectorAll('img, video'), function (x) { return x.currentSrc || x.src; });
 window.openLightbox(url, { list: srcs });
 });
 if (window.mediaStable) window.mediaStable(im);
 modalMedia.appendChild(im);
 });
 videos.forEach(function (url) {
 if (!url) return;
 var v = document.createElement('video');
 v.src = url;
 v.controls = true;
 v.playsInline = true;
 v.style.background = '#000'; /* v309:视频加载前黑底占位，不塌陷*/
 /* R278（老板 09-27）：详情视频补点击放大 → 全屏大图（与同区图片的显式 handler 同款；
 * 原实现只有 controls、无任何放大绑定——【全系统点击放大视频】缺口。不为 modalMedia 整体
 * bindLightbox，避免与上方图片的显式 handler 双绑定。 */
 v.style.cursor = 'zoom-in';
 v.addEventListener('click', function () {
 v.pause();
 /* v359 条3：同组（本媒体区所有图/视频）传给灯箱 */
 var srcs2 = Array.prototype.map.call(modalMedia.querySelectorAll('img, video'), function (x) { return x.currentSrc || x.src; });
 window.openLightbox(url, { list: srcs2 });
 });
 if (window.mediaStable) window.mediaStable(v, true);
 modalMedia.appendChild(v);
 });

 bindMediaFail(modalMedia);

 // 资源类型（按 sort 字段从小到大排序）
 var variants = (p.variants || []).slice().sort(function (a, b) {
 return (a.sort || 0) - (b.sort || 0);
 });
 if (variants.length > 0) {
 variantTabs.style.display = 'flex';
 variantTabs.innerHTML = '';
 // R112：默认优先选中草稿暂存的类型（点外/Esc 关闭后重开接着刚才的），无草稿选第一个
 var __draftIdx = 0;
 if (__codeDraft && __codeDraft.pid === p.id) {
 variants.forEach(function (v, di) { if (v.id === __codeDraft.vid) __draftIdx = di; });
 }
 variants.forEach(function (v, idx) {
 var tab = document.createElement('div');
 tab.className = 'variant-tab' + (idx === __draftIdx ? ' active' : '');
 tab.textContent = v.name || '类型' + (idx + 1);
 if (v.name) tab.title = v.name; // R160：截断显示不全时鼠标悬停查看全名
 tab.addEventListener('click', function () {
 if (__variantTransitioning) return; /* R243（用户 09-22 23:18）：条6 淡出期间防重复 */
 __variantTransitioning = true;
 currentVariant = v;
 variantTabs.querySelectorAll('.variant-tab').forEach(function (t, i) {
 t.classList.toggle('active', i === idx);
 });
 var __dir = 'sl-next';
 variantTabs.querySelectorAll('.variant-tab').forEach(function (t, i) { if (t.classList.contains('active') && i !== idx) __dir = idx > i ? 'sl-next' : 'sl-prev'; }); /* v371 条3：方向=目标在右往右滑入 */
 setTimeout(function () {
 renderVariantDetail();
 updatePrice();
 updateContactBtn();
 initResourceCodeSection(); // 切换类型时重置资源码区域
 __tryRefillCode(); // R112：切到草稿暂存的类型时回填资源码
 variantDetail.classList.remove('sl-next', 'sl-prev'); void variantDetail.offsetHeight;
 variantDetail.classList.add(__dir); /* v371 条3：新内容按左右方向滑入 */
 modalPrice.classList.add('price-flash'); /* R243（用户 09-22 23:18）：条6 价格闪一下 */
 modalPrice.offsetHeight; /* R243（用户 09-22 23:18）：条6 强制回流 */
 modalPrice.classList.remove('price-flash');
 __variantTransitioning = false;
 }, 100);
 });
 variantTabs.appendChild(tab);
 });
 // 默认选中草稿类型（无草稿=第一个），显示其价格和详情
 currentVariant = variants[__draftIdx];
 // v294（用户 10-04 02:14）：161 处理上次暂存类型已被删除的情况
 if (!currentVariant && variants.length) {
 currentVariant = variants[0];
 try { localStorage.removeItem('wnzyq_variant_draft'); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 if (!currentVariant) {
 if (window.showToast) window.showToast('该资源的类型已被删除', 'error');
 closeModal(); return;
 }
 renderVariantDetail();
 } else {
 variantTabs.style.display = 'none';
 variantDetail.style.display = 'none';
 currentVariant = null;
 }

 updatePrice();
 updateContactBtn();

 // 资源码区域初始化（基于当前选中的类型，没有类型则用资源级资源码）
 initResourceCodeSection();
 __tryRefillCode(); // R112：点外/Esc 暂存的资源码自动回填

 modalMask.classList.add('open');
 /* v542 无障碍：弹窗打开时把焦点移进弹窗（读屏会读"对话框"，键盘 Tab 也从弹窗里开始），
 关闭时再把焦点还回原来那张卡片——之前焦点一直留在背后的列表上，键盘用户会"迷失"。 */
 try {
 __modalReturnFocus = document.activeElement;
 var _mb = document.getElementById('modalBox');
 if (_mb) { if (!_mb.hasAttribute('tabindex')) _mb.setAttribute('tabindex', '-1'); _mb.focus({ preventScroll: true }); }
 } catch (eF) { if (window.__silent) window.__silent(eF); }
 /* R241（用户 09-22 19:19）：滚动位置按【弹窗 × 资源】独立——切换资源不继承上一资源
 滚到的位置，同一资源回来恢复原位 */
 if (window.__modalScroll) __modalScroll.open(modalMask, p.id);
 setBodyLock(true);
 }

 // 获取当前应使用的资源码（优先类型级，其次资源级）
 // 获取当前类型的资源码（只在类型里配置，没有类型或类型没配置则不显示资源码）
 // R92 一机一码：公开接口不再下发资源码/专属内容明文，改给 hasCode/hasContent 标志；
 // 明文内容由 /api/unlock 服务端验证（或已绑定设备直接放行）后单发。
 // 兼容旧 localStorage 缓存里残留的明文字段——有则派生标志。
 function variantHasCode() {
 if (!currentVariant) return false;
 if (currentVariant.hasCode) return true;
 return !!(currentVariant.resourceCode && String(currentVariant.resourceCode).trim());
 }
 function variantHasContent() {
 if (!currentVariant) return false;
 if (currentVariant.hasContent) return true;
 return !!(currentVariant.resourceContent && String(currentVariant.resourceContent).trim());
 }
 // R146（用户 00:25）：已解锁内容本地缓存（7 天）——重开弹窗立即渲染专属内容，
 // 不再等 /api/unlock 返回（已绑定设备每次都要"重新加载"观感差）；后台仍静默刷新覆盖缓存
 var UNLOCK_CACHE_TTL = Infinity; // R286-61：已解锁设备免输码永久有效（不再设7天限制）
 function __unlockCacheKey(pid, vid) { return 'wnzyq_unlock_' + pid + '_' + vid; }
 function __saveUnlockCache(pid, vid, content) {
 if (!pid || !vid || !content) return;
 try {
 var keys = [];
 for (var i = 0; i < localStorage.length; i++) {
 var k = localStorage.key(i);
 if (k && k.indexOf('wnzyq_unlock_') === 0) keys.push(k);
 }
 if (keys.length >= 50) {
 keys.sort(function (a, b) {
 var ta = 0, tb = 0;
 try { ta = (JSON.parse(localStorage.getItem(a) || '{}').t) || 0; } catch (e) { if (window.__silent) window.__silent(e); }
 try { tb = (JSON.parse(localStorage.getItem(b) || '{}').t) || 0; } catch (e) { if (window.__silent) window.__silent(e); }
 return ta - tb;
 });
 for (var j = 0; j < keys.length - 49; j++) { try { localStorage.removeItem(keys[j]); } catch (e) { if (window.__silent) window.__silent(e); } }
 }
 localStorage.setItem(__unlockCacheKey(pid, vid), JSON.stringify({ t: Date.now(), c: content }));
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function __readUnlockCache(pid, vid) {
 try {
 var raw = localStorage.getItem(__unlockCacheKey(pid, vid));
 if (!raw) return null;
 var d = JSON.parse(raw);
 // R286-61：已解锁设备免输码永久有效（不再检查7天过期）
 if (!d || !d.c) {
 try { localStorage.removeItem(__unlockCacheKey(pid, vid)); } catch (e) { if (window.__silent) window.__silent(e); }
 return null;
 }
 return d.c;
 } catch (e) { return null; }
 }
 // 请求服务端解锁：code 传空 = 自动检查（已绑定设备/无码类型直接拿内容）
 // R231 条16/17：deferMs = 绿✓三段式展示时长——期间延迟行淡出，之后再 150ms 淡出并与内容展开交叉
 var unlockBusy = false;
 // U3：解锁请求加 8 秒超时，超时提示【网络没连上，稍后再试】
 function requestResourceUnlock(code, deferMs) {
 if (!currentProduct || !currentVariant || unlockBusy) return Promise.resolve(null);
 var pid = currentProduct.id, vid = currentVariant.id;
 unlockBusy = true;
 return Promise.race([
 __dedupFetch('/api/unlock', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ productId: pid, variantId: vid, code: code || '' })
 }).then(function (r) { return r.json(); }),
 new Promise(function (_, reject) {
 setTimeout(function () { reject(new Error('timeout')); }, 10000) /* v336 条11：与后台统一 10 秒 */;
 })
 ]).then(function (res) {
 unlockBusy = false;
 // 弹窗已切换/关闭时丢弃过期响应
 if (!currentProduct || !currentVariant || currentProduct.id !== pid || currentVariant.id !== vid) return null;
 if (res && res.ok && res.content) {
 __saveUnlockCache(pid, vid, res.content); // R146：解锁成功写缓存（重开弹窗即时渲染）
 var resourceContent = document.getElementById('resourceContent');
 if (resourceContent && resourceContent.style.display === 'none') {
 /* R231 条17（用户 09-21 23:38）：输入行/直接查看行 150ms 淡出（原瞬消），
 与内容 fadeInUp 展开交叉；deferMs>0 时先等绿✓（条16）展示完再收尾 */
 var _fadeRows = function () {
 var rows = [document.getElementById('resourceCodeInputRow'), document.getElementById('resourceDirectRow')];
 rows.forEach(function (r) {
 if (!r || r.style.display === 'none') return;
 r.style.transition = 'opacity var(--dur-quick) ease';
 r.style.opacity = '0';
 setTimeout(function () { r.style.display = 'none'; r.style.opacity = ''; r.style.transition = ''; }, 150);
 });
 unlockResourceContent(res.content);
 };
 if (deferMs) setTimeout(_fadeRows, deferMs); else _fadeRows();
 }
 }
 // 失败时静默返回（提示由 verifyResourceCode / 直接获取键按场景处理）
 return res;
 }).catch(function (err) {
 unlockBusy = false;
 // U3：超时提示【网络没连上，稍后再试】
 if (err && err.message === 'timeout') return { ok: false, msg: window.T('netFail') };
 return { ok: false, msg: window.T('netFail') }; // v294：087 网络提示统一
 });
 }
 // 初始化/重置专属内容解锁区域
 // 逻辑：有 resourceContent 才显示区域；有 resourceCode 则输入解锁，无 resourceCode 则直接查看
 function initResourceCodeSection() {
 var resourceSection = document.getElementById('resourceCodeSection');
 var resourceInputRow = document.getElementById('resourceCodeInputRow');
 var resourceDirectRow = document.getElementById('resourceDirectRow');
 var resourceTitle = document.getElementById('resourceCodeTitle');
 var resourceInput = document.getElementById('resourceCodeInput');
 var resourceError = document.getElementById('resourceCodeError');
 var resourceContent = document.getElementById('resourceContent');
 var hasCode = variantHasCode();
 var hasContent = variantHasContent();

 if (!hasContent) {
 // 没有配置专属内容，隐藏整个区域
 resourceSection.style.display = 'none';
 return;
 }

 // 有专属内容，显示区域
 resourceSection.style.display = 'block';
 resourceError.style.display = 'none';
 resourceContent.style.display = 'none';
 resourceContent.innerHTML = '';

 // R146（用户 00:25）：已解锁过（本地缓存命中）→ 免输码（v434：但仍须点一次解锁，不再自动展开）
 var _cached = (currentProduct && currentVariant) ? __readUnlockCache(currentProduct.id, currentVariant.id) : null;

 if (hasCode) {
 // 有资源码：显示输入框+解锁按钮（v434：缓存命中过 = 占位提示免输码，点击后服务端按已绑定设备放行）
 resourceTitle.textContent = '获取专属内容'; // v296（用户 10-04 02:14）：313 标题统一
 resourceInputRow.style.display = 'flex';
 resourceDirectRow.style.display = 'none';
 if (document.getElementById('resourceCodeHint')) document.getElementById('resourceCodeHint').style.display = 'block';
 resourceInput.value = '';
 if (_cached) resourceInput.placeholder = '本设备已解锁过，直接点解锁即可';
 } else {
 // 无资源码：显示直接获取按钮（v434：无论是否解锁过，都要点击后才展示内容）
 resourceTitle.textContent = '获取专属内容'; // v296（用户 10-04 02:14）：313 标题统一
 resourceInputRow.style.display = 'none';
 resourceDirectRow.style.display = 'block';
 if (document.getElementById('resourceCodeHint')) document.getElementById('resourceCodeHint').style.display = 'none';
 }

 /* v434（老板拍板）：撤除 R92 宽松模式【打开弹窗即静默解锁】+ 撤除缓存命中自动展开——
 专属内容一律点击后才获取展示：有码=点解锁（已绑定设备免输码，服务端放行）；
 无码=点【直接获取】按钮。免输码体验保留，点击动作不可省。 */
 }

 // 通用：显示专属内容并统计（服务端验证成功 / 已绑定设备 / 直接查看 都走这里）
 // R92：内容由 /api/unlock 服务端返回传入，前台不再持有明文
 function unlockResourceContent(content, noTrack) {
 var resourceContent = document.getElementById('resourceContent');
 resourceContent.innerHTML = sanitizeHTML(content || '<p>专属内容</p>');
 bindMediaFail(resourceContent); bindLightbox(resourceContent);
 resourceContent.style.display = 'block';
 // 触发动画重播
 resourceContent.style.animation = 'none';
 void resourceContent.offsetWidth;
 resourceContent.style.animation = '';
 // 统计解锁（记录资源ID和类型ID，30天内有效）；R146：缓存命中渲染不重复上报
 if (!noTrack) {
 var variantId = currentVariant ? currentVariant.id : 0;
 track(currentProduct.id, 'resource_unlock', {variant_id: variantId});
 }
 }

 function renderVariantDetail() {
 if (!currentVariant) { variantDetail.style.display = 'none'; return; }
 variantDetail.innerHTML = '';
 var hasContent = false;

 // 类型标题行：类型标题（R148：新增字段，空=回退类型名称）+ 价格（有价格才显示）
 var header = document.createElement('div');
 header.className = 'variant-header';
 var vName = document.createElement('span');
 vName.className = 'variant-name';
 vName.textContent = (currentVariant.title && String(currentVariant.title).trim()) || currentVariant.name || '';
 header.appendChild(vName);
 var vPriceText = formatPrice(currentVariant.price);
 if (vPriceText) {
 var vp = document.createElement('span');
 vp.className = 'variant-price';
 vp.setAttribute('data-contrast-skip', 'brand-orange');
 vp.textContent = vPriceText;
 header.appendChild(vp);
 }
 variantDetail.appendChild(header);
 hasContent = true;

 // 类型描述（支持 HTML 超链接）
 if (currentVariant.desc && currentVariant.desc.trim()) {
 var d = document.createElement('div');
 d.className = 'v-desc';
 d.innerHTML = sanitizeHTML(currentVariant.desc);
 bindMediaFail(d); bindLightbox(d);
 variantDetail.appendChild(d);
 hasContent = true;
 }
 if (currentVariant.img) {
 var im = document.createElement('img');
 im.decoding = 'async'; /* R193c ⑩ */
 // R266（用户 09-27 15:08）：onerror 必须在 src 赋值前注册，杜绝注册前即失败导致的裸闪破损图标。
 im.onerror = function () {
 this.onerror = null;
 this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) this.classList.add('media-fail'); this.style.display = 'block';
 };
 im.src = currentVariant.img;
 /* v781b：变体图也是「图片加载位」——以前这块加载期是一片透明，现在交给公共 mediaStable
    （挂 .m-loading 出流光 + 加载完用真实宽高比接管 + 失败自动撤），与详情多图同口径。 */
 if (window.mediaStable) window.mediaStable(im);
 im.alt = '资源详情图'; /* v528：内容图要有替代文字，读屏和图片挂了都靠它 */
 im.style.cursor = 'zoom-in';
 im.addEventListener('click', function () { window.openLightbox(currentVariant.img); });
 variantDetail.appendChild(im);
 hasContent = true;
 }
 if (currentVariant.video) {
 var v = document.createElement('video');
 v.src = currentVariant.video;
 v.controls = true;
 v.playsInline = true;
 variantDetail.appendChild(v);
 hasContent = true;
 }
 bindMediaFail(variantDetail); bindLightbox(variantDetail);
 variantDetail.style.display = hasContent ? 'block' : 'none';
 if (hasContent) {
 variantDetail.style.animation = 'none';
 variantDetail.offsetHeight;
 variantDetail.style.animation = 'fadeInUp var(--dur-switch) var(--ease-out, ease)'; /* R231 条15（老板修正）：0.18s→0.20s */
 }
 }

 // 价格显示：选中类型→类型价格；无类型资源→资源价格；多类型未选择→不显示
 function updatePrice() {
 var price = 0;
 if (currentVariant) {
 // 已选中类型，显示该类型价格
 price = Number(currentVariant.price) || 0;
 } else {
 // 未选中类型：只有无类型资源才显示资源价格，多类型未选择时不显示
 var variantCount = (currentProduct && currentProduct.variants) ? currentProduct.variants.length : 0;
 if (variantCount === 0 && currentProduct) {
 price = Number(currentProduct.price) || 0;
 }
 }
 var text = formatPrice(price);
 if (text) {
 modalPrice.textContent = text;
 modalPrice.style.display = '';
 } else {
 modalPrice.style.display = 'none';
 }
 }

 // R285 item 7：兜底弹窗已统一到 ui-common.js（window.openContactFallback / window.__kfFbClose）

 // 咨询客服按钮：优先类型链接 → 资源链接 → 平台设置（v802 条 A：设置里清空就真的不再回落到出厂企微链接）
 /* v8xx（老板：编辑资源里的专属客服也要能自定义，带一个默认关闭的开关）——
    这条资源自己的弹窗文案。只有开关【开】才生效（on=true），关着时全部走平台设置。
    · 标题 / 按键文字空 → 回落【咨询客服】：这两样是按键和标题的主文案，
      "有框没字"是这个控件唯一不能出现的形态（与 __entryBtnText 的取舍完全一致）。
    · 副标题空 → 就传空串出去，ui-common 的 __kfTipApply 会把那一行整行收掉，不留空行。
      不能 `|| 默认那句`，那是 v806 修过的老坑（三个弹窗副标题串成一行）。
    ⚠ 只影响【弹窗里】。资源页底部那颗 #btnContact 与顶栏 #topContact 一律固定【咨询客服】
      （老板口径：一颗叫"问老板"的键满页跑，访客认不出）。 */
 function prodContactMeta() {
  var p = currentProduct || {};
  var on = Number(p.contactCustom) === 1; /* 接口归一成 0/1；老缓存里没有这个键 = undefined = 关 */
  return {
   on: on,
   title: String(p.contactTitle || '').trim() || '咨询客服',
   sub: String(p.contactSub || '').trim(),
   btn: String(p.contactBtn || '').trim() || '咨询客服'
  };
 }
 function updateContactBtn() {
 // 咨询客服按钮为纯文字（图标已按要求删除）
 /* v8xx（老板：专属客服「自定义弹窗」开关）：_custom = 开关状态，**整条链只看它一个变量**。
    口径（与开关语义一一对应，别再各处自己判）：
      · 关（默认）= 完全用系统专属客服 —— 本资源的 contactUrl / contactQr 一律不参与
        （值还留在库里，只是不生效；老板关掉这个开关要的就是"回到系统那个码"）。
      · 开 = 用本资源自己的链接/二维码，**不回退全局**；两样都空就是"这条没配客服"
        （与设置信息那边"全空=这个按键不显示"同口径），绝不偷偷借全局 —— 借了老板会以为没生效。
      · 类型（类型/套餐）自己的 contactUrl 在两种状态下都优先：它是一个独立的、更具体的设置，
        没被这个开关管过（这个开关只管资源级这 4 项）。这样存量里"类型有自己的客服链接"的行为一字不变。
    ⚠ 老缓存里可能没有 contactCustom 这个键 → Number(undefined)=NaN → 判关，正好是默认值。 */
 var _custom = !!(currentProduct && Number(currentProduct.contactCustom) === 1);
 var url = '';
 if (currentVariant && currentVariant.contactUrl) url = currentVariant.contactUrl;
 else if (_custom) url = String((currentProduct && currentProduct.contactUrl) || '');
 else url = resolveGlobalContact();
 /* v647（老板 11-18 第 5 条）：二维码只有【资源级 → 平台设置】两级。
 product_variants 表根本没有 contact_qr 列（只有 contact_url），原来那句 currentVariant.contactQr 永远是
 undefined —— 死代码，已删。类型（资源类型/套餐）只支持专属链接，不支持专属二维码。 */
 /* v802 条 A：这一份只用于【决定这颗键出不出现】；点击时 handler 里再实时读一次，
 防止设置晚到（首屏缓存无码、settings 随后才回）导致判成"没配"却被后续点击看到。 */
 var _qrOwn = String((currentProduct && currentProduct.contactQr) || '');
 var _qrNow = _custom ? _qrOwn : (window.__kefuQrSrc() || '');

 if (url) {
 btnContact.style.removeProperty('display'); /* v802 条 A：清掉可能残留的行内 !important 隐藏（见下面 else 分支的说明） */
 btnContact.onclick = function () {
    track(currentProduct ? currentProduct.id : null, 'contact');
    // R13：补传跳转键文案（同顶栏，恢复被漏参数隐藏的跳转键）
    var _cm = prodContactMeta();
    if (_cm.on) {
      /* v8xx：开关开着 —— 标题/副标题/按键文字全用本资源的；二维码只认本资源的（空就是没配，走占位）。
         这里每个字段都在点击时重新读 currentProduct，不吃上面那份快照（设置晚到/预览热更新都对）。 */
      var _pq = String((currentProduct && currentProduct.contactQr) || '');
      if (window.openContactModal) { window.openContactModal(url, _pq, _cm.sub, _cm.btn, { title: _cm.title, green: true }); }
      else { window.openContactFallback(url, { green: true }); }
    } else {
      /* 关着 = 系统的标题/副标题/按键文字/二维码，与原行为逐字一致（tip 传 null 走 __kfTipText 出厂兜底） */
      var _qr = window.__kefuQrSrc() || '';
      if (window.openContactModal) { window.openContactModal(url, _qr || undefined, null, '咨询客服', { green: true }); } else { window.openContactFallback(url, { green: true }); }
    }
 };
 } else if (_qrNow) {
 /* v802 条 A（保留 v633 老板 11-16 第4/5条拍板）：链接清空了、但客服二维码还在 ——
 按钮照样出来，弹窗里只有二维码、跳转键不显示（url 传空串），访客至少能扫码加人，
 不会像以前那样点了只弹一句提示、看着像没反应。 */
 btnContact.style.removeProperty('display');
 btnContact.onclick = function () {
 track(currentProduct ? currentProduct.id : null, 'contact');
 /* v647：同上，类型的专属二维码是死代码（表里没有 contact_qr 列），只留【资源级 → 平台设置】两级 */
 var _cm2 = prodContactMeta();
 /* 与上面 _qrNow 同一口径：开=只认本资源，关=只认系统（本资源那个值留在库里但不生效） */
 var _qr2 = _cm2.on ? String((currentProduct && currentProduct.contactQr) || '')
   : (window.__kefuQrSrc() || '');
 if (window.openContactModal) {
  /* v8xx：开关开着时标题也吃本资源的；副标题空串=收掉；url 传空串=不显示跳转键 */
  if (_cm2.on) window.openContactModal('', _qr2, _cm2.sub, '', { title: _cm2.title, green: true });
  else window.openContactModal('', _qr2, null, '', { green: true });
 } else showToast('暂未设置客服链接', 'info');
 }; // R213 P1-1（质检 R212）：原误写未定义的 toast()，客服链接清空场景必抛 ReferenceError
 } else {
 /* v802 条 A（老板：不输入或为空，对应页面弹窗就不会显示对应的信息）：
 链接、二维码两样都没配 = 这一处压根不提供客服 —— 把【咨询客服】整颗键收掉
 （原来是 else 分支无条件 display='' ，所以这颗键永远在，老板清空链接后照样显示、点了跳出厂企微链接）。
 同时清掉 onclick，避免这颗键下次被别人复用时还挂着上一轮的处理器。
 ⚠ 必须用 setProperty(..., 'important')：ui-common.css 里 `.modal-footer>button{display:inline-flex !important}`
 （footer 两颗键要等高）会压掉普通的行内 display:none，实测写了 style.display='none' 键照样显示、还能点；
 行内 !important 是级联里唯一压得住样式表 !important 的写法（恢复时用 removeProperty 整条删掉）。
 同文件那条 `.modal-footer>button[style*="display:none"]` 兜底规则匹配的是【无空格】写法，
 而行内 style 序列化出来是 `display: none;`（带空格），所以它对我们这条**不生效**，不能指望它。 */
 btnContact.style.setProperty('display', 'none', 'important');
 btnContact.onclick = null;
 }
 }

 // ---------- R112：资源码草稿（三模式统一——点外/Esc=暂存，重开自动回填；×/关闭=丢弃） ----------
 // 草稿为内存级（刷新即清，与全站弹窗草稿口径一致），按 资源id+类型id 匹配才回填
 var __codeDraft = null;
 function __tryRefillCode() {
 if (!__codeDraft || !currentProduct || __codeDraft.pid !== currentProduct.id) return;
 var vid = currentVariant ? currentVariant.id : null;
 if (__codeDraft.vid !== vid) return;
 var ri = document.getElementById('resourceCodeInput');
 if (ri && __codeDraft.code) ri.value = __codeDraft.code;
 }
 /* R213 P2④（质检 R212 + 队长拍板）：R112 版 closeModalStash 曾被 R147 连保存逻辑一并删除（__codeDraft 从此无人写入、
 R112 的重开回填 __tryRefillCode 成死代码）。R257（老板 09-23 19:08【关了重开编辑状态应保留，全系统排查】）恢复暂存通道：
 点外/Esc=暂存（存 资源id+类型id+已输入码，重开同资源同类型自动回填，779 行 openModal 的 __tryRefillCode 链路复活）；×/关闭键=丢弃 */
 function closeModalStash() {
 try {
 var ri = document.getElementById('resourceCodeInput');
 if (ri && ri.value && currentProduct) __codeDraft = { pid: currentProduct.id, vid: currentVariant ? currentVariant.id : null, code: ri.value };
 else __codeDraft = null; // 没输入内容不暂存，避免空草稿覆盖
 } catch (e) { if (window.__silent) window.__silent(e); }
 closeModal();
 }
 function closeModalDiscard() { __codeDraft = null; closeModal(); }

 /* ===== v359 条2：S3/S1 改用全站统一手势（一套逻辑，到头自然弹回、无提示） ===== */
 window.__modalGo = function (d) {
 var s = window.__modalSeq; if (!s || !s.ids.length) return;
 var ni = s.i + d;
 if (ni < 0 || ni >= s.ids.length) return; /* 到头：不动 */
 var np = (DATA.products || []).find(function (x) { return Number(x.id) === Number(s.ids[ni]); });
 if (np) {
 s.i = ni;
 var _mb = document.getElementById('modalBox');
 if (_mb) { _mb.classList.remove('modal-swap', 'sl-next', 'sl-prev'); void _mb.offsetWidth; _mb.classList.add(d < 0 ? 'sl-prev' : 'sl-next'); } /* v368 条10：按滑动方向滑入 */
 openModal(np);
 }
 };
 /* S3：详情弹窗左右滑切上/下一条 */
 (function () {
 var _mm = document.getElementById('modalMask');
 if (_mm) window.__bindSwipeSwitch(_mm, function (d) { window.__modalGo(d); });
 })();
 /* S1：列表横滑切分类——v360 条8：按层级顺序（本大类下的低级分类滑完才接下一个大类）
 v369 条4：抽出 __catSeqTarget（算出滑动方向上的邻居分类），__swipeCatGo 与跟手版共用一份顺序逻辑 */
 window.__catSeqTarget = function (d) {
 /* v385 条5：一级判定改宽容口径（同 renderCategories 580 行）——旧数据无 parent_id 字段的
 一级分类此前被严格过滤漏掉，滑切序列只剩【全部】，全部左右滑都没有邻居（表现=滑不动）
 v447 滑切修复：**排除 id<=0 的伪分类**。后端 /api/categories 会返回一条
 {id:0, name:'全部', parent_id:0} 的虚拟项，它满足【一级分类】条件混进 tops，造成两处错位：
 ① seq 里同时有 {type:'all'} 和 {type:'top',id:0}，cur 先被 all 命中又被 top(0) 覆盖，
 邻居索引整体偏移一位；
 ② 其他 parent_id=0 的真分类（wifi 等）被当成 id=0 的【子分类】，滑一次落到
 {type:'sub', id:1, parent:0}；提交时 currentCat=parent=0 仍是"全部"视图 →
 表现就是【滑了但画面没切换】。 */
 var cats = (DATA.categories || []).filter(function (c) { return Number(c.id) > 0 && (!c.parent_id || Number(c.parent_id) === 0); });
 var tops = cats.slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
 var seq = [{ type: 'all' }]; /* v370 条7：【全部】纳入滑切序列——第一分类右滑能回全部，全部左右都能滑 */
 tops.forEach(function (top) {
 seq.push({ type: 'top', id: Number(top.id) });
 (DATA.categories || []).filter(function (c) { return Number(c.parent_id) === Number(top.id); }).sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); }).forEach(function (sub) { seq.push({ type: 'sub', id: Number(sub.id), parent: Number(top.id) }); });
 });
 var curTop = Number(currentCat || 0), curSub = Number(currentSubCat || 0);
 var cur = -1;
 seq.forEach(function (s, i) {
 if (s.type === 'all') { if (curTop === 0 && !curSub) cur = i; }
 else if (s.type === 'sub' ? (s.id === curSub && s.parent === curTop) : (s.type === 'top' && s.id === curTop && !curSub)) cur = i;
 });
 var ni = cur + d;
 if (cur === -1) ni = (d > 0 ? 0 : seq.length - 1);
 if (ni < 0 || ni >= seq.length) return null; /* 到头：无邻居（跟手版走橡皮筋回弹） */
 var tgt = seq[ni];
 var _nameOf = function (id) { var c = (DATA.categories || []).find(function (x) { return Number(x.id) === Number(id); }); return c ? (c.name || '') : ''; };
 return { type: tgt.type, id: tgt.id, parent: tgt.parent, name: tgt.type === 'all' ? '全部' : (tgt.type === 'sub' ? (_nameOf(tgt.parent) + '・' + _nameOf(tgt.id)) : _nameOf(tgt.id)) };
 };
 window.__swipeCatGo = function (d) {
 var tgt = window.__catSeqTarget(d);
 if (!tgt) return;
 /* v375 修（老板反馈：左右切换后画面闪动几下）——提交期打标记：本次渲染跳过换场动画与
 卡片错峰入场（跟手预览阶段画面已经展示过同样的内容，落定再播一遍动画就是"闪几下"）；600ms 后自动解除 */
 window.__swipeCommitting = true;
 clearTimeout(window.__swipeCommittingTimer);
 window.__swipeCommittingTimer = setTimeout(function () { window.__swipeCommitting = false; }, 600);
 if (tgt.type === 'all') {
 var allTag = Array.prototype.find.call(document.querySelectorAll('.category-tag'), function (t) { return (t.textContent || '').trim() === '全部'; });
 if (allTag) allTag.click();
 } else if (tgt.type === 'top') {
 var tg = Array.prototype.find.call(document.querySelectorAll('.category-tag'), function (t) { return (t.textContent || '').trim() === (DATA.categories.find(function (c) { return Number(c.id) === tgt.id; }) || {}).name; });
 if (tg) tg.click();
 } else {
 /* v406：滑切落子分类改【直达】——原实现先点一级分类（先落其【全部】视图）再延时 320ms 点最后一个子分类，
 老板复检实拍【先闪全部、再跳到该一级分类下最后一个分类】就是这个两段式造成的 */
 currentCat = Number(tgt.parent);
 currentSubCat = Number(tgt.id);
 currentPage = 1;
 try { localStorage.setItem('wnzyq_shop_category', String(currentCat)); } catch (e) { if (window.__silent) window.__silent(e); }
 renderCategories();
 renderSubCategories();
 __fadeRenderProducts();
 }
 };
 /* v369 条4：滑切跟手版（双面板）——拖动时旧列表跟手、邻居分类画面从旁边跟进来；
 预取邻居第一页并写内存缓存（与 v363 竞态防护同口径：只写缓存格、不动当前画面数据），
 提交切换时缓存秒出，不再白等。
 v370 条11：拖动时一级分类栏的蓝下划线跟着滑向目标分类；条7：最近浏览条不再触发滑切（已入排除表） */
 window.__peekCat = function (cid, subCid) {
 var key = __cacheKey(1, cid, subCid, '');
 if (__pageCache[key] && __pageCache[key].products) return Promise.resolve(__pageCache[key].products);
 if (__pageCacheLoading[key]) return __pageCacheLoading[key].then(function () { return (__pageCache[key] && __pageCache[key].products) || []; }).catch(function () { return []; });
 var qs = '/api/products?page=1&page_size=' + PAGE_SIZE + '&brief=1';
 if (cid > 0) qs += '&cid=' + cid;
 if (subCid > 0) qs += '&sub_cid=' + subCid;
 return __dedupFetch(qs, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
 var list = (res && res.list) || [];
 if (res && res.ok) {
 __pageCache[key] = { products: list, categories: DATA.categories, total: res.total || list.length, totalPages: res.total_pages || Math.max(1, Math.ceil(list.length / PAGE_SIZE)), page: 1, _backendPaged: true,
 announcement: DATA.announcement, announcementMode: DATA.announcementMode, announcements: DATA.announcements, shopName: DATA.shopName, _globalContact: window._globalContact, _contactSub: window.__contactSub, _changed: false, _wasSkel: false };
 }
 return list;
 }).catch(function () { return []; });
 };
 /* v415 条2：公告键常亮——公告弹窗开着期间顶栏【公告】键保持白底蓝字，关窗熄灭（对齐管理页信息键 __keyGlow 口径） */
 try {
 var _ta = document.getElementById('topAnn'); var _am = document.getElementById('annModal');
 /* v430 条48：未读=公告最近更新时间 > 上次已读时间 */
 try {
 /* v438（老板拍板）升级：已读集合口径——顶栏红点=存在未读公告；公告弹窗内每个未读页签也带红点，看过（点开该页签）即消。
 全系统红点复用 .dot-badge 同一款（motion.css 唯一定义），不新建样式 */
 /* ===== v551 条8（老板第三次说红点逻辑不对：该显示的不显示、该消失的不消失）=====
 旧口径只记【公告 id】，两个死结：
 ① 管理员改了一条公告的文字/图片，id 没变 → 访客端仍算【已读】，红点永远不亮（该显示的不显示）；
 ② 红点只在【逐个点开页签】时才消，老板点开公告看一眼关上 → 红点还挂着（该消失的不消失）。
 新口径：已读标记记【id@内容指纹】——标题/正文/层级任何改动，指纹就变，红点重新亮；
 并且【打开公告弹窗】即视为全部看过（一次记全），关窗后红点立即灭。
 旧键 wnzyq_ann_read / wnzyq_ann_seen 只读一次用于兼容老访客，不再写入。 ===== */
 var ANN_READ_KEY = 'wnzyq_ann_read3';
 window.__annFp = function (a) {
 var src = String((a && a.id) || '') + '|' + String((a && a.title) || '') + '|' + String((a && a.content) || '') + '|' + String((a && a.level) || 2);
 var h = 5381;
 for (var i = 0; i < src.length; i++) { h = ((h * 33) ^ src.charCodeAt(i)) >>> 0; }
 return String((a && a.id) || '') + '@' + h.toString(36);
 };
 window.__annReadList = function () { try { return JSON.parse(localStorage.getItem(ANN_READ_KEY) || '[]') || []; } catch (e0) { return []; } };
 window.__annById = function (id) {
 var idS = String(id), list = DATA.announcements || [];
 for (var i = 0; i < list.length; i++) { if (String(list[i] && list[i].id) === idS) return list[i]; }
 return null;
 };
 window.__annIsRead = function (id) {
 var a = window.__annById(id);
 if (!a) return true; /* 已下发的列表里没有 = 无需提示 */
 if (window.__annReadList().indexOf(window.__annFp(a)) >= 0) return true;
 /* 旧版兼容（仅当新键为空时）：老访客的 id 列表 / 数字版本标记 */
 if (window.__annReadList().length) return false;
 var idS = String(id);
 try { if ((JSON.parse(localStorage.getItem('wnzyq_ann_read') || '[]') || []).indexOf(idS) >= 0) return false; } catch (e0) {}
 var seen = parseInt(localStorage.getItem('wnzyq_ann_seen') || '0', 10) || 0;
 var v = parseInt(idS) || 0;
 return seen > 0 && v > 0 && v <= seen;
 };
 window.__annMarkRead = function (id, silent) {
 /* v799（必须的护栏）：后台公告预览是【全屏 iframe 打开本页】——同源，所以预览里开的每一个公告弹窗
 都会真的往老板自己的 localStorage 里写已读，等于【预览一次就把自己前台的公告红点清一次】。
 这里是【已读写入 + ann_read 统计上报】的唯一收口（__annMarkActiveRead / 页签点击 / openAnnModal 全部过它），
 所以护栏放这一处就够，且顺带挡掉预览时点页签产生的假阅读统计。 */
 if (window.__pvMode) return;
 try {
 var a = window.__annById(id); if (!a) return;
 var fp = window.__annFp(a); var rl = window.__annReadList();
 if (rl.indexOf(fp) < 0) { rl.push(fp); if (rl.length > 200) rl = rl.slice(-200); localStorage.setItem(ANN_READ_KEY, JSON.stringify(rl)); }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 /* v439 #118：公告阅读匿名上报（复用 track 通道，product_id=公告 id，信息中心可见【公告阅读】） */
 try { var num = parseInt(id) || 0; if (!silent && num > 0 && typeof track === 'function' && usingRemote) track(num, 'ann_read'); } catch (e1) { if (window.__silent) window.__silent(e1); }
 if (window.__annUnread) window.__annUnread();
 };
 /* 打开弹窗即【全部看过】——老板口径：点开看过了，红点就该灭；不用一条条点页签。
 v634（老板 11-20 再次拍板，恢复本条口径，v590 那版【只记显示中那条】作废）：
 老板原话【就只能【点开看过就该消失】，毕竟还有公告项，保证点开看过就该消失】。
 批量标记**不调 track**（本条函数只写已读集合，天然不上报），避免 3 条公告被记成 3 次阅读；
 写入只发生一次、红点只在结尾刷新一次（循环里逐条调 __annMarkRead 会刷 N 次，可能闪）。
 调用点：showAnnDefault（顶栏【公告】键开窗、后台 ?preview=ann 预览开窗）。
 **以后不要为了【没点开的页签该留红点】把调用点改回 __annMarkActiveRead。** */
 window.__annMarkAllRead = function () {
 /* v799：同上——预览（后台 iframe / ?preview=ann）一律不写已读。开窗即全读的口径只对真访客生效。 */
 if (window.__pvMode) return;
 var list = DATA.announcements || [];
 try {
 var rl = window.__annReadList();
 list.forEach(function (a) { if (!a) return; var fp = window.__annFp(a); if (rl.indexOf(fp) < 0) rl.push(fp); });
 if (rl.length > 200) rl = rl.slice(-200);
 localStorage.setItem(ANN_READ_KEY, JSON.stringify(rl));
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 if (window.__annUnread) window.__annUnread();
 };
 /* v590 引入、v634 缩小职责：只记【此刻正在显示的那一条】为已读，用于让【标题页签红点】
 与默认正文保持一致。v634（老板 11-20 拍板）起，顶栏红点口径回到 v551【开窗即全读】，
 由 __annMarkAllRead 负责，本函数不再是红点口径的执行者。
 注意：内部调用 __annMarkRead(id, true) 带 silent，**不做**阅读统计上报——保持原样，
 真实阅读上报只在【点开某个子页签】时发生（第 620 行，不传 silent）。 */
 window.__annMarkActiveRead = function () {
 try {
 var act = document.querySelector('#annTabs .ann-tab.active');
 var id = act && act.dataset ? act.dataset.annId : '';
 if (!id) { var tt = document.getElementById('annTitleTab'); id = tt && tt.dataset ? tt.dataset.annId : ''; }
 if (id && window.__annMarkRead) window.__annMarkRead(id, true);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 };
 window.__annUnread = function () {
 var btn = document.getElementById('topAnn');
 var list = DATA.announcements || [];
 var anyUnread = list.some(function (a) { return a && !window.__annIsRead(a.id); });
 if (btn) {
 var badge = document.getElementById('annDot') || btn.querySelector('.dot-badge');
 if (badge) { badge.hidden = !anyUnread; if (anyUnread) { badge.classList.remove('wn-pop-out'); badge.classList.add('wn-pop-in'); } }
 }
 /* 页签级红点刷新（弹窗开着时实时消点） */
 document.querySelectorAll('#annTabs .ann-tab').forEach(function (t) {
 var id = t.dataset && t.dataset.annId; var d = t.querySelector('.dot-badge');
 if (d && id) d.hidden = window.__annIsRead(id);
 });
 var tt = document.getElementById('annTitleTab');
 if (tt) { var tid = tt.dataset.annId; var td = tt.querySelector('.dot-badge'); if (td && tid) td.hidden = window.__annIsRead(tid); }
 };
 } catch (e5) { if (window.__silent) window.__silent(e5); }
 if (_ta && _am && window.MutationObserver) new MutationObserver(function () { _ta.classList.toggle('active', _am.classList.contains('open')); }).observe(_am, { attributes: true, attributeFilter: ['class'] });
 } catch (e) { if (window.__silent) window.__silent(e); }
 /* v370b 条3：分类指示线=常驻在活动分类下面的那根蓝线（不再另造幽灵线）——
 点分类切换时它滑过去；跟手拖动时它从当前分类滑向目标分类，弹回则滑回来 */
 window.__fsCatLineUpdate = function (anim) {
 var bar = document.querySelector('.category-bar');
 if (!bar) return;
 var act = bar.querySelector('.category-tag.active');
 var line = window.__fsCatLine;
 if (!line || !line.parentNode) { line = document.createElement('div'); line.className = 'cat-line'; bar.appendChild(line); window.__fsCatLine = line; }
 if (!act) { line.style.opacity = '0'; return; }
 line.style.transition = anim ? 'left var(--dur-switch) var(--ease-out, ease), width var(--dur-switch) var(--ease-out, ease)' : 'none';
 line.style.left = act.offsetLeft + 'px'; /* v371b：线宽=按键宽（不再内缩） */
 line.style.width = act.offsetWidth + 'px';
 line.style.opacity = '1';
 };
 window.__fsCatLineTo = function (fromEl, toEl, p) {
 var line = window.__fsCatLine;
 if (!line || !fromEl || !toEl) return;
 line.style.transition = 'none';
 var aL = fromEl.offsetLeft, bL = toEl.offsetLeft;
 var aW = fromEl.offsetWidth, bW = toEl.offsetWidth;
 line.style.left = (aL + (bL - aL) * p) + 'px';
 line.style.width = (aW + (bW - aW) * p) + 'px';
 line.style.opacity = '1';
 };
 try {
 var __catBar = document.querySelector('.category-bar');
 if (__catBar && window.MutationObserver) new MutationObserver(function () { window.__fsCatLineUpdate(false); }).observe(__catBar, { childList: true, subtree: true });
 __catBar.addEventListener('click', function () { setTimeout(function () { window.__fsCatLineUpdate(true); }, 60); });
 window.addEventListener('resize', function () { window.__fsCatLineUpdate(false); });
 } catch (e) { if (window.__silent) window.__silent(e); }
 window.__followSwipe({
 panel: function () { return document.getElementById('productGrid'); },
 neighbor: function (dir) { return window.__catSeqTarget(dir); },
 fill: function (nb, dir, panelB) {
 var _curGrid = document.getElementById('productGrid');
 /* v648（老板 11-20 第 5 条）：原来整串 className 抄过来，把 view-switch-anim / is-switching 这类
 【一次性动画类】也一起抄进了预览面板——抄 view-switch-anim 会重放一次 scale(.985)→1 的换视图动画，
 预览面板看起来就像【抽一下、内容挤成一团】。现在只镜像真正决定布局的两个类：
 视图模式（list-view）与空态（grid-empty）。 */
 panelB.className = 'product-grid'
 + (_curGrid && _curGrid.classList.contains('list-view') ? ' list-view' : '')
 + (_curGrid && _curGrid.classList.contains('grid-empty') ? ' grid-empty' : '');
 // panelB.className = (_curGrid && _curGrid.className) || 'product-grid';  ← v648 退役（见上）
 /* v441 复检修正：进入预览立即铺满 8 张同尺寸骨架占位——原实现异步期面板全空白，
 数据回来卡片逐个长出=【凝聚再撑开】的闪动源；骨架→卡片原子替换后预览全程稳定 */
 panelB.replaceChildren();
 for (var _si = 0; _si < 8; _si++) {
 var _sc = document.createElement('div');
 _sc.className = 'card-skeleton';
 _sc.innerHTML = '<div class="card-body"><div class="sk-img"></div><div class="sk-line w70"></div><div class="sk-line w95"></div></div>';
 panelB.appendChild(_sc);
 }
 window.__peekCat(nb.type === 'top' ? nb.id : (nb.type === 'sub' ? nb.parent : 0), nb.type === 'sub' ? nb.id : 0).then(function (list) {
 if (!panelB.isConnected) return;
 var _frag = document.createDocumentFragment();
 (list || []).slice(0, 8).forEach(function (p) { try { _frag.appendChild(window.__buildProductCard(p)); } catch (e) { if (window.__silent) window.__silent(e); } });
 if (_frag.children.length) panelB.replaceChildren(_frag); /* 原子替换：骨架→卡片无中间态 */
 /* 空分类保留骨架（落定后走正式渲染出空态） */
 });
 },
 onProgress: function (p, dir, nb) {
 var bar = document.querySelector('.category-bar');
 var from = bar && bar.querySelector('.category-tag.active');
 var to = null;
 if (nb.type === 'all') to = bar && Array.prototype.find.call(bar.querySelectorAll('.category-tag'), function (t) { return (t.textContent || '').trim() === '全部'; });
 else if (nb.type === 'top') { var c = (DATA.categories || []).find(function (x) { return Number(x.id) === Number(nb.id); }); to = bar && Array.prototype.find.call(bar.querySelectorAll('.category-tag'), function (t) { return c && (t.textContent || '').trim() === c.name; }); }
 else if (nb.type === 'sub') { var pc = (DATA.categories || []).find(function (x) { return Number(x.id) === Number(nb.parent); }); to = bar && Array.prototype.find.call(bar.querySelectorAll('.category-tag'), function (t) { return pc && (t.textContent || '').trim() === pc.name; }); }
 if (from && to && to !== from) window.__fsCatLineTo(from, to, p);
 },
 onEnd: function () { window.__fsCatLineUpdate(true); },
 commit: function (dir) { window.__swipeCatGo(dir); },
 isActive: function () {
 var m = document.getElementById('modalMask');
 /* v648（老板 11-20 第 3 条）：除资源详情弹窗外，公告/客服/分享/排序面板开着时也不许页面货架抢手势——
 以前公告弹窗开着在公告里左右滑，后面的分类栏跟着一起切（串台）就是这个门禁漏了。 */
 var ob = document.querySelector('.ann-modal.open, .kf-mask.open, .share-mask.open, .cat-picker-panel.open');
 return !(m && m.classList.contains('open')) && !window.__flipAnimating && !ob; /* 弹窗开着=归详情手势 */
 }
 });

 // v294（用户 10-04 02:14）：207 浏览器后退先关弹窗
 // v333 清理：原来一模一样注册了两遍，后退时 closeModal 被调两次。删掉重复的一份。
 window.addEventListener('popstate', function(e) {
 if (!e.state || !e.state.modal) { var m = document.getElementById('modalMask'); if (m && m.classList.contains('open')) closeModal(); }
 });
 function closeModal() { try { document.querySelectorAll('#modalBox video, #modalMedia video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
 // R280 ③：关弹窗必停轮播定时器——防【关了弹窗后台还在换图】的鬼影残留
 var _ccCar = document.getElementById('modalCarousel');
 if (_ccCar && _ccCar.__ccPause) _ccCar.__ccPause();
 modalMask.classList.remove('open');
 setBodyLock(false);
 /* v542：焦点还回打开弹窗的那张卡片 */
 try { if (__modalReturnFocus && __modalReturnFocus.focus) __modalReturnFocus.focus({ preventScroll: true }); } catch (eR) { if (window.__silent) window.__silent(eR); }
 __modalReturnFocus = null;
 currentProduct = null;
 currentVariant = null;
 // 重置专属内容区域状态
 var resourceInput = document.getElementById('resourceCodeInput');
 if (resourceInput) resourceInput.value = '';
 var resourceError = document.getElementById('resourceCodeError');
 if (resourceError) resourceError.style.display = 'none';
 var resourceContent = document.getElementById('resourceContent');
 if (resourceContent) { resourceContent.style.display = 'none'; resourceContent.innerHTML = ''; }
 var resourceInputRow = document.getElementById('resourceCodeInputRow');
 if (resourceInputRow) resourceInputRow.style.display = 'flex';
 var resourceDirectRow = document.getElementById('resourceDirectRow');
 if (resourceDirectRow) resourceDirectRow.style.display = 'none';
 }

 // ---------- 移动端手势：弹窗内左右滑动切换资源类型 ----------
 var modalBox = document.getElementById('modalBox');
 var touchStartX = 0;
 var touchStartY = 0;
 var touchStartTime = 0;
 if (modalBox) {
 modalBox.addEventListener('touchstart', function (e) {
 if (window.__flipAnimating) { touchStartX = 0; touchStartY = 0; touchStartTime = 0; return; } /* R211 二批：FLIP 飞位期间不判定滑动切类型（手势隔离，起点清零防误判） */
 touchStartX = e.touches[0].clientX;
 touchStartY = e.touches[0].clientY;
 touchStartTime = Date.now();
 }, { passive: true });
 modalBox.addEventListener('touchend', function (e) {
 var touchEndX = e.changedTouches[0].clientX;
 var touchEndY = e.changedTouches[0].clientY;
 var deltaX = touchEndX - touchStartX;
 var deltaY = touchEndY - touchStartY;
 var deltaTime = Date.now() - touchStartTime;
 // 只响应水平滑动（水平位移大于垂直位移，且滑动距离超过50px，时间小于500ms）
 if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 50 && deltaTime < 500) {
 var tabs = document.querySelectorAll('.variant-tab');
 if (tabs.length <= 1) return;
 var activeIdx = 0;
 tabs.forEach(function (t, i) { if (t.classList.contains('active')) activeIdx = i; });
 if (deltaX < 0 && activeIdx < tabs.length - 1) {
 // 向左滑，切换到下一个类型
 tabs[activeIdx + 1].click();
 } else if (deltaX > 0 && activeIdx > 0) {
 // 向右滑，切换到上一个类型
 tabs[activeIdx - 1].click();
 }
 }
 }, { passive: true });
 }

 if (btnCloseModal) btnCloseModal.addEventListener('click', closeModalDiscard); // R112：×/关闭=丢弃草稿
 modalCloseX.addEventListener('click', closeModalDiscard); // R112：×/关闭=丢弃草稿
 modalMask.addEventListener('click', function (e) {
 if (e.target === modalMask) closeModalStash(); // R257（老板 09-23 19:08）：点外=暂存资源码草稿（重开同资源同类型回填）；×/关闭=丢弃；R217 恢复的历史保留
 });

 // ---------- R10 资源分享（弹窗左上角转发键） ----------
 // R14：点击改为弹窗形式（复用 ui-common 公共分享链接弹窗，观感与顶栏【分享本页】一致：标题+链接+确定），
 // 弹窗内部自动复制链接到剪贴板
 modalShareX.addEventListener('click', function (e) {
 e.stopPropagation();
 if (!currentProduct || !currentProduct.id) { showToast('该资源暂不能分享', 'info'); return; }
 /* v736（老板 13 条 第 13 条收尾）：预览态下【还没保存的新资源】没有真 id（跨进程占位 900000001），
    复制出去的分享链接打开就是【资源不存在】——比不能分享更糟（用户以为分享成功了）。
    这里明确拦住并说清原因；编辑的是**已存在**资源时 id 是真的，链接有效，照旧放行。 */
 if (window.__pvMode && Number(currentProduct.id) >= 900000001) {
 showToast('资源没保存，不能分享', 'info');
 return;
 }
 var url = window.location.origin + window.location.pathname + '?pid=' + currentProduct.id;
 if (window.showShareLinkModal) window.showShareLinkModal('分享资源链接', url, (currentProduct.title || '') + '，资源链接已复制'); // R251：新标题+带资源名灰字
 else { if (window.__shareCopyText) { try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); } } showToast(window.T('copied'), 'success'); }
 });

 // ---------- 资源码验证 ----------
 var resourceCodeBtn = document.getElementById('resourceCodeBtn');
 var resourceCodeInput = document.getElementById('resourceCodeInput');
 var resourceCodeError = document.getElementById('resourceCodeError');
 var resourceContent = document.getElementById('resourceContent');
 var resourceCodeInputRow = document.getElementById('resourceCodeInputRow');

 function verifyResourceCode() {
 if (!currentProduct || !currentVariant) return;
 if (!variantHasCode()) return; // 当前类型没有配置资源码
 var input = resourceCodeInput.value.trim();
 if (!input) {
 /* v434：本设备已解锁过（缓存命中）→ 允许空码点击，服务端按【已绑定设备直接放行】返回内容 */
 var _ck = __readUnlockCache(currentProduct.id, currentVariant.id);
 if (!_ck) {
 resourceCodeError.textContent = '请输入资源码';
 resourceCodeError.style.display = 'block';
 return; // R244（用户 09-23 12:25）：解锁失败红字已含客服引导，灰色小字重复且颜色不统一，整套移除，只保留红色错误一行
 }
 }
 // R92：验证移到服务端（大小写不敏感由服务端比对），前台不再持有明文码；
 // 码正确且未超绑定上限 → 绑定本设备并返回专属内容；已绑定设备直接放行
 var btn = document.getElementById('resourceCodeBtn');
 var btnText = btn.textContent;
 btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '解锁中'); /* R183 条4：忙碌转圈 */
 requestResourceUnlock(input, 400).then(function (res) { /* R231 条16：绿✓展示 400ms 后收尾（老板口径） */
 if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = btnText; /* v686：改走统一复原——手动 textContent 会把图标一起抹掉 */
 btn.disabled = false;
 if (res === null) return; // 过期响应（弹窗已切换），不提示
 if (res && res.ok && res.content) {
 if (window.__haptic) window.__haptic(); /* R183 条12：解锁成功触觉反馈（仅手机） */
 /* R231 条16（用户 09-21 23:38，400ms 老板口径）：三段式收场——【解锁中】→ 绿✓【已解锁】
 → 400ms 后输入行随内容展开淡出（条17 衔接）；按钮状态在隐藏行内恢复，无脏状态残留 */
 try {
 btn.textContent = '✓ 解锁成功'; // v296（用户 10-04 02:14）：312 解锁成功文案统一
 btn.style.background = 'var(--green, #2e7d32)';
 btn.style.borderColor = 'var(--green, #2e7d32)';
 btn.style.color = '#fff';
 setTimeout(function () {
 btn.textContent = btnText; btn.style.background = ''; btn.style.borderColor = ''; btn.style.color = '';
 }, 400);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 resourceCodeError.style.display = 'none'; // R244（用户 09-23 12:25）：解锁失败红字已含客服引导，灰色小字重复且颜色不统一，整套移除，只保留红色错误一行
 } else {
 // v294（用户 10-04 02:14）：081 输错码统一弹胶囊提示（老板批注：统一用弹胶囊）
 resourceCodeError.style.display = 'none';
 if (window.showToast) window.showToast((res && res.msg) || '资源码错误，请重试', 'error');
 /* v395-3：红边反馈跟到可见分格——H4 分格接管视觉后，镜像 input 已 display:none，
 原先只给它加红边用户完全看不见（v294 的红边+胶囊双反馈死了一半）。
 红边改铺到全部分格（与胶囊提示同窗出现，1.5s 自动清，节奏不变） */
 var __otpBox = document.getElementById('resourceCodeOtp');
 var __otpCells = __otpBox ? __otpBox.querySelectorAll('input') : [];
 Array.prototype.forEach.call(__otpCells, function (b) { b.style.borderColor = '#ff4444'; });
 resourceCodeInput.style.borderColor = '#ff4444';
 setTimeout(function () {
 resourceCodeInput.style.borderColor = '';
 Array.prototype.forEach.call(__otpCells, function (b) { b.style.borderColor = ''; });
 }, 1500);
 }
 });
 }
 resourceCodeBtn.addEventListener('click', verifyResourceCode);
 resourceCodeInput.addEventListener('keydown', function (e) {
 if (e.key === 'Enter') verifyResourceCode();
 });
 // R158（用户 22:42）：输满 8 位自动解锁——资源码固定 8 位（R96 生成口径），输够 8 位即提交，
 // 不用再点右侧【解锁】键；改错重输（值变化）会重新自动提交，删回 8 位以下重置。
 var __lastAutoCode = '';
 /* R231 条18（用户 09-21 23:38）：输满 8 位自动提交加 300ms 防抖——粘贴瞬间直接发请求会被
 中文输入法/粘贴器切成多次 input 事件，连续触发验证；稳定 300ms 后才真正提交 */
 var __autoCodeTimer = null;
 // v294（用户 10-04 02:14）：191 资源码输入净化——过滤换行/空格/特殊字符，只留字母数字
 resourceCodeInput.addEventListener('input', function () {
 // R243 条21：粘贴/输入超 8 位只留前 8 位（maxlength 兜底，双保险；截断后照常走 R158 自动解锁判定）
 var cleaned = this.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
 if (this.value !== cleaned) this.value = cleaned;
 var val = String(this.value || '').trim();
 if (val.length < 8) { __lastAutoCode = ''; clearTimeout(__autoCodeTimer); return; }
 if (val === __lastAutoCode) return;
 clearTimeout(__autoCodeTimer);
 __autoCodeTimer = setTimeout(function () {
 var v = String(resourceCodeInput.value || '').trim();
 if (v.length >= 8 && v !== __lastAutoCode) { __lastAutoCode = v; verifyResourceCode(); }
 }, 300);
 });
 // 手机端键盘适配：输入框获得焦点时，确保不被软键盘遮挡
 resourceCodeInput.addEventListener('focus', function () {
 var input = this;
 // 延迟等待软键盘弹出，然后滚动到输入框可见位置
 setTimeout(function () {
 input.scrollIntoView({ behavior: 'smooth', block: 'center' });
 }, 300);
 });

 // 无资源码时：直接查看按钮，点击向服务端请求专属内容（R92：内容不再随公开接口下发）
 var resourceDirectBtn = document.getElementById('resourceDirectBtn');
 var resourceDirectRow = document.getElementById('resourceDirectRow');
 if (resourceDirectBtn) {
 resourceDirectBtn.addEventListener('click', function () {
 var btn = this;
 var btnText = btn.textContent;
 if (btn.disabled) return;
 btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '获取中'); else btn.textContent = '获取中';
 requestResourceUnlock('', 400).then(function (res) { /* R231 条16：同三段式（400ms 后行淡出+内容展开） */
 if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = btnText; /* v686：同解锁键，改走统一复原 */
 btn.disabled = false;
 if (res === null) return;
 if (res && res.ok && res.content) {
 /* R231 条16：绿✓【已获取】三段式；行隐藏由 requestResourceUnlock 统一 150ms 淡出（条17） */
 try {
 btn.textContent = '✓ 已获取';
 btn.style.background = 'var(--green, #2e7d32)';
 btn.style.borderColor = 'var(--green, #2e7d32)';
 btn.style.color = '#fff';
 setTimeout(function () {
 btn.textContent = btnText; btn.style.background = ''; btn.style.borderColor = ''; btn.style.color = '';
 }, 400);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 } else {
 resourceCodeError.textContent = (res && res.msg) || '获取失败';
 resourceCodeError.style.display = 'block';
 }
 });
 });
 }

 // ---------- 搜索（300ms 防抖） ----------
 var searchClear = document.getElementById('searchClear');
 var searchTimer = null;
 // v294（用户 10-04 02:14）：172 搜索框回车立即触发搜索
 /* v541：修【打字后马上回车，列表不刷新】——回车时若正好有一次换场还没结束，
 __fadeRenderProducts 会把这次请求吞进 pending，界面就停在旧内容上。
 回车是用户的明确指令，直接解锁再搜，保证一定重新取数。 */
 var __searchNow = function () {
 clearTimeout(searchTimer);
 currentPage = 1;
 __pageTurning = false;
 __pendingSearchOpts = null;
 __fadeRenderProducts();
 };
 searchInput.addEventListener('keydown', function (e) {
 if (e.key === 'Enter') { e.preventDefault(); __searchNow(); }
 });
 /* v631Z（体检 22:14）：中文输入法在拼音阶段也会触发 input，300ms 后拿拼音字母去搜
 （比如打【移动】时先搜 "yi"），列表会先闪出一片空结果、选完字才回来。
 加组合态标记：组合中不搜，选字结束补搜一次。 */
 var __searchComposing = false;
 searchInput.addEventListener('compositionstart', function () { __searchComposing = true; });
 searchInput.addEventListener('compositionend', function () {
 __searchComposing = false;
 searchInput.dispatchEvent(new Event('input'));
 });
 searchInput.addEventListener('input', function () {
 if (__searchComposing) return;
 searchClear.classList.toggle('show', this.value.length > 0);
 clearTimeout(searchTimer);
 var self = this;
 searchTimer = setTimeout(function () {
 currentPage = 1;
 // v294（用户 10-04 02:14）：214 搜索关键词存localStorage
 try { if (self.value.trim()) localStorage.setItem('wnzyq_shop_search', self.value.trim()); else localStorage.removeItem('wnzyq_shop_search'); } catch (e) { if (window.__silent) window.__silent(e); }
 __fadeRenderProducts(function () {
 if (self.value.trim()) window.pushSearchHist('wnzyq_shop_search_hist', self.value); /* R186 建议1：搜索稳定 300ms 后记录 */
 }); /* R243（用户 09-22 23:18）：条15 搜索切换统一翻页同款过渡 */
 }, 300);
 });
 searchClear.addEventListener('click', function () {
 /* v797：点 × 清空 = 回全量第 1 页，必须把页码归 1 ——
 原来这里没重置 currentPage，而上面的 input 清空路径（5391）重置了。
 后果只在【搜索命中 >20 条、用户翻到第 2 页以上再点 ×】时可见：会去拉"全量第 2 页"而不是第 1 页。
 与 input 路径同口径，两条清空路径行为一致。 */
 currentPage = 1;
 searchInput.value = '';
 this.classList.remove('show');
 __fadeRenderProducts(); /* R243（用户 09-22 23:18）：条15 搜索清空统一翻页同款过渡 */
 try { searchInput.focus({ preventScroll: true }); } catch (e1) { searchInput.focus(); } /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 });
 /* R186 建议1：搜索历史下拉（值为空 focus 时显示，复用 tab 胶囊 + 灰圆小 ×）；
 本脚本先于 ui-common.js 加载，同步阶段组件未定义 → load 后兜底绑定 */
 (function () {
 var __bindSH = function () { window.bindSearchHist(document.querySelector('.search-box'), searchInput, 'wnzyq_shop_search_hist'); };
 if (window.bindSearchHist) __bindSH(); else window.addEventListener('load', __bindSH);
 })();

 /* R243 条19②：Ctrl+K 命令面板（入口仅键盘，页面零新增图标/按键）——
 前台命令 = 资源直达：搜到资源回车直接打开详情弹窗（openModal，与 ?pid= 分享链接同一通道）；
 面板本体由 ui-common.js __cpPanel 全站组件提供，本页只传命令源（load 后兜底，同搜索历史时序）
 v318（用户 10-05 22:06）：命令面板数据源改用 __allProductsForCmd（后台拉取的全量数据），搜得到非第一页资源；若全量还没回来，先用 DATA.products 兜底。 */
 (function () {
 var __bindCP = function () {
 if (!window.__cpPanel) return;
 window.__cpPanel({
 placeholder: '请输入资源名', /* R285 条38：口径统一【动作+对象】（回车直达详情属功能说明，并入 help/title） */
 status: function () { return __allCmdState === 'ready' ? null : __allCmdState; }, /* v327：全量数据没回来=loading，失败=error，面板显示对应状态小字 */
 cmds: function () {
 var c = [];
 var _src = __allProductsForCmd || DATA.products || [];
 _src.forEach(function (p) {
 if (p.is_online !== true && p.is_online !== 1) return;
 if (p.is_hidden === true || p.is_hidden === 1) return;
 c.push({ lab: String(p.title || '（无标题）'), tag: '资源', kw: String(p.title || ''), run: function () { try { openModal(p); } catch (e) { if (window.__silent) window.__silent(e); } } });
 });
 return c;
 }
 });
 };
 if (window.__cpPanel) __bindCP(); else window.addEventListener('load', __bindCP);
 })();

 // ---------- R183 条18：桌面端【/】直达搜索框；Esc 清空搜索（弹窗全关时） ----------
 document.addEventListener('keydown', function (e) {
 var __anyOpen = document.querySelector('.modal-mask.open, .share-mask.open, .kf-mask.open, .lightbox.open');
 if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
 var t = e.target;
 if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
 if (__anyOpen) return;
 if (window.matchMedia && !window.matchMedia('(pointer: fine)').matches) return; /* 仅桌面（细指针） */
 e.preventDefault();
 try { searchInput.focus({ preventScroll: true }); } catch (e1) { searchInput.focus(); } /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 } else if (e.key === 'Escape' && !__anyOpen) {
 if (document.activeElement === searchInput) {
 if (searchInput.value) {
 searchInput.value = '';
 searchClear.classList.remove('show');
 currentPage = 1;
 renderProducts();
 } else searchInput.blur();
 }
 }
 });

 // ---------- Toast 轻提示 ----------
 /* R231（用户 09-21 23:38）条11：队列抽公共到 ui-common.js window.uiToast——观感改走 .ui-toast
 公共类（白底0.92+蓝字+圆角20 规格不变），入场带下落分量（uiToastDrop 240ms）；错误红语义不变 */
 function showToast(msg, type) { window.uiToast(msg, type); }
 /* v545 修：这个函数原来只在文件内部可见，没挂到 window，而全站调用点都写成
 `if (window.showToast) window.showToast(...)` —— 判断恒为假，前台所有提示全部静默
 （实测：资源码输错，接口明明回了【资源码错误，请重试】，界面上一个提示都没有）。
 挂上去，所有老调用点不用改就恢复。 */
 window.showToast = showToast;
 window.toast = showToast;

 // ---------- 顶栏：咨询客服 ----------
 topContactBtn.addEventListener('click', function () {
 /* v802 条 A（老板：留空就不显示对应的信息）：原来写 `window._globalContact || getDefaultContact()`，
 老板把客服链接清空后 __globalContact 是空串（falsy），又被顶回 config.js 里的出厂企微链接 —— 清空等于没清。
 现在只认 resolveGlobalContact() 的解析结果（空串就是真的没有）。 */
 var url = resolveGlobalContact();
 var _qr = window.__kefuQrSrc();
 if (!url && !_qr) {
 /* 链接、二维码两样都没配：不弹空弹窗、也不留激活白底，只给一句提示（顶栏三键布局不动） */
 showToast('暂未设置客服链接', 'info');
 return;
 }
 // R20：点击后按钮保持激活白底（与管理页退出一致：弹窗未关闭期间按键呈白色），弹窗关闭后自动恢复
 topContactBtn.classList.add('active');
 // R13：补传第 4 参（跳转键文案）——引入公共客服弹窗时漏传导致跳转键被隐藏，旧版本来有，恢复
 if (url) { if (window.openContactModal) { window.openContactModal(url, _qr, null, '咨询客服', { green: true }); } else { window.openContactFallback(url, { green: true }); } }
 /* v802 条 A：链接清空但客服二维码还在 —— 弹窗里只给二维码，跳转键不显示（url 传空串） */
 else if (window.openContactModal) window.openContactModal('', _qr, null, '', { green: true });
 else showToast('暂未设置客服链接', 'info');
 });

 // ---------- 顶栏：分享本页（点击即复制链接 + 弹窗提示） ----------
 topShareBtn.addEventListener('click', openShare);

 /* v386：顶栏【公告】键——与管理页【信息】同图标同键规格 */
 var topAnnBtn = document.getElementById('topAnn');
 if (topAnnBtn) topAnnBtn.addEventListener('click', function () { if (window.openAnnModal) window.openAnnModal(); }); /* v430 条48：公告未读红点（复用系统 dot-badge）——有未读公告显示红点，点开即记已读 */
 if (topAnnBtn && window.__annUnread) {
 window.__annUnread();
 document.addEventListener('click', function (e) {
 if (e.target.closest && e.target.closest('#topAnn')) { try { if (window.__annUnread) window.__annUnread(); } catch (e0) {} } /* v634：开窗即全读（见 __annMarkAllRead），这里只是开窗后再刷一次红点，保证灭了 */
 });
 }

 // R20：客服/分享弹窗全部关闭后，移除顶栏两键的激活白底（与弹窗开合状态同步）
 (function () {
 function anyModalOpen() {
 var kf = document.getElementById('kfMask');
 var sh = document.getElementById('shareMask');
 return (kf && kf.classList.contains('open')) || (sh && sh.classList.contains('open'));
 }
 function sync() {
 if (!anyModalOpen()) { topContactBtn.classList.remove('active'); topShareBtn.classList.remove('active'); }
 }
 var mo = new MutationObserver(sync);
 function observe() {
 var kf = document.getElementById('kfMask');
 var sh = document.getElementById('shareMask');
 if (kf) mo.observe(kf, { attributes: true, attributeFilter: ['class'] });
 if (sh) mo.observe(sh, { attributes: true, attributeFilter: ['class'] });
 }
 observe();
 // 客服弹窗是首次点击才动态创建的，创建后再挂一次监听
 if (window.openContactModal) {
 var _orig = window.openContactModal;
 /* v551 条2（老板：资源页咨询客服弹窗的跳转键不是绿色，导航页是绿色，全系统要统一）——
 根因就在这一行：包装器只声明了 4 个形参，第 5 个 opts（{green:true}）被**直接丢掉**，
 传进真正的 openContactModal 时 opts=undefined → kf-jump-green 加不上 → 按钮回落到默认蓝。
 导航页没有这层包装，所以那边一直是绿的。改成透传全部实参即可，别再手写形参个数。 */
 window.openContactModal = function () { var r = _orig.apply(this, arguments); observe(); return r; };
 }
 /* v395-1 根修：原 setInterval(sync, 800) 号称【observer 失效兜底、触发后自停】，
 但自停清除从未实现——一颗每 800ms 永续空转的心跳（违背 v394 心跳事件化口径）。
 根因＝注释承诺的逻辑从未落地。现直接删除轮询：MutationObserver 已覆盖全部开合路径
 （mask class 变化必触发 sync；客服弹窗动态创建后 openContactModal 包装器会重新 observe），
 class 属性变化是同步可靠的，无需兜底轮询。 */
 })();

 function openShare() {
 try {
 topShareBtn.classList.add('active'); // R20：弹窗打开期间白底
 var url = window.location.href;
 if (shareLinkText) shareLinkText.textContent = url;
 // R79：统一分享复制链路——与资源卡片分享/预览分享/弹窗链接点击同一套
 // （R138：clipboard.writeText 异步复制零阻塞），提示文案全站统一
 if (window.__shareCopyText) {
 try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); }
 } else {
 try { fallbackCopy(url); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 // R209（用户 09-19 00:41）：根因→__copyOk 的 .copy-ok 给链接文字加整块绿底；修法→链接文字专用绿字反馈
 if (shareLinkText) { try { shareLinkText.classList.add('copy-ok-text'); setTimeout(function(){ try{ shareLinkText.classList.remove('copy-ok-text'); }catch (e) { if (window.__silent) window.__silent(e); } }, 1500); } catch (e) { if (window.__silent) window.__silent(e); } }
 showToast(window.T('copied'), 'success');
 if (shareMask) { shareMask.classList.add('open'); setBodyLock(true); }
 } catch (e) {

 if (shareMask) { shareMask.classList.add('open'); setBodyLock(true); }
 }
 }

 function closeShare() {
 shareMask.classList.remove('open'); setBodyLock(false);
 }

 shareClose.addEventListener('click', closeShare);
 // R22：弹窗里的蓝色链接点击=再次复制并提示（与资源分享弹窗行为一致）
 if (shareLinkText) {
 shareLinkText.style.cursor = 'pointer';
 shareLinkText.title = '点击复制链接';
 shareLinkText.addEventListener('click', function () {
 var url = shareLinkText.textContent || '';
 if (!url) return;
 // R79+R138：统一走公共复制链路（异步 clipboard API），文案统一
 if (window.__shareCopyText) { try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); } }
 else { try { fallbackCopy(url); } catch (e) { if (window.__silent) window.__silent(e); } }
 // R209（用户 09-19 00:41）：根因→__copyOk 的 .copy-ok 给链接文字加整块绿底；修法→链接文字专用绿字反馈
 if (shareLinkText) { try { shareLinkText.classList.add('copy-ok-text'); setTimeout(function(){ try{ shareLinkText.classList.remove('copy-ok-text'); }catch (e) { if (window.__silent) window.__silent(e); } }, 1500); } catch (e) { if (window.__silent) window.__silent(e); } }
 showToast(window.T('copied'), 'success');
 });
 }

 shareMask.addEventListener('click', function (e) {
 if (e.target === shareMask) closeShare(); // R217：恢复点外关闭（R215 误删）
 });

 function fallbackCopy(url) {
 var ta = document.createElement('textarea');
 ta.value = url;
 ta.style.position = 'fixed';
 ta.style.opacity = '0';
 document.body.appendChild(ta);
 ta.select();
 try { document.execCommand('copy'); } catch (e) { /* 弹窗里仍可手动选中复制 */ }
 if (ta.parentNode) ta.parentNode.removeChild(ta);
 }

 // R243 条35：localStorage 写入前先比对，内容变了才写（减少写入次数、延长存储寿命）
 var __cacheTimer = null, __cachePending = null;
 function __setShopCache(key, obj) {
 /* v343 条4：写入时带上“格式版本号”，格式变了旧数据自动作废（不再出现升级后错乱） */
 try { if (obj && typeof obj === 'object') obj.__schema = (window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4; } catch (e) { if (window.__silent) window.__silent(e); }
 try {
 /* v333 修：原来整份覆盖——切分类/搜索/翻页时用【只有 products + categories 两个字段】的对象
 把首屏那份完整缓存（含公告、店铺名、版本号 _homeVersion）冲掉，导致每次进页面都被当成
 没有版本号的旧缓存（全量重传）+ 公告丢失。改为与旧缓存合并写入。 */
 var merged = obj || {};
 var old = localStorage.getItem(key);
 if (old) {
 try {
 var prev = JSON.parse(old);
 if (prev && typeof prev === 'object') {
 for (var k in prev) { if (!(k in merged)) merged[k] = prev[k]; }
 }
 } catch (e2) { if (window.__silent) window.__silent(e2); }
 }
 var json = JSON.stringify(merged);
 /* v343 条19：写本地暂存做 400ms 节流合并，避免频繁读写卡顿 */
 __cachePending = { key: key, json: json };
 if (__cacheTimer) clearTimeout(__cacheTimer);
 __cacheTimer = setTimeout(function () {
 try { var pd = __cachePending; if (pd && localStorage.getItem(pd.key) !== pd.json) localStorage.setItem(pd.key, pd.json); } catch (e) { if (window.__silent) window.__silent(e); }
 }, 400);
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 // ---------- 数据加载：本地秒开 + 后端异步升级 ----------
 function loadFallback() {
 var cfg = (typeof SHOP_CONFIG !== 'undefined') ? SHOP_CONFIG : null;
 DATA.categories = cfg && cfg.categories ? cfg.categories.map(function (c) {
 return { id: c.id, name: c.name, parent_id: c.parent_id || 0, is_hidden: c.is_hidden || 0 };
 }) : [{ id: 0, name: '全部', parent_id: 0 }];
 DATA.products = cfg && cfg.productList ? cfg.productList.map(function (p) {
 return {
 id: p.id, cid: p.cid, title: p.title, desc: p.desc, detail: p.detail,
 img: p.img, detailImages: p.detailImages || [], detailVideos: p.detailVideos || [],
 contactUrl: p.contactUrl || '', price: p.price || 0,
 variants: (p.variants || []).map(function (v) {
 return {
 id: v.id, name: v.name, desc: v.desc, img: v.img, video: v.video,
 contactUrl: v.contactUrl || '', price: v.price || 0, sort: v.sort || 0,
 // R92：只保留标志不存明文（旧 config 兜底数据里若有码也一并派生标志）
 hasCode: !!(v.hasCode || (v.resourceCode && String(v.resourceCode).trim())),
 hasContent: !!(v.hasContent || (v.resourceContent && String(v.resourceContent).trim()))
 };
 }),
 is_online: p.is_online, is_hidden: p.is_hidden || 0
 };
 }) : [];
 }

 /* ================= v518：后台【预览效果】的桥接 =================
 老板要【预览跟前台资源页一模一样，还要跟输入实时同步】。
 唯一可靠的做法是：不再在后台另画一套预览 DOM（那套永远会漂移），
 改成后台用 iframe 打开本页（?preview=1），把表单数据 postMessage 过来，
 由**前台自己的 openModal** 渲染 —— 同一个函数、同一套样式，天生一致。
 后台每改一个字都会重新发一次，这里重渲染即可（详情弹窗有模态滚动记忆，不会跳）。 */
 var __PV = /[?&]preview=1(?:&|$)/.test(location.search);
 window.__pvMode = __PV;
 if (__PV) {
 try { document.documentElement.classList.add('shop-preview'); } catch (e0) {}
 var __pvProduct = null;
 window.addEventListener('message', function (ev) {
 var d = ev.data || {};
 if (d.type !== 'wnzyq-preview') return;
 var p = d.product || {};
 /* 补齐前台渲染必需字段——务必带 detail 键，否则 openModal 会当成【列表瘦身】去请求接口 */
 p.id = Number(p.id) || 900000001;
 p.detail = String(p.detail || '');
 p.desc = String(p.desc || '');
 p.title = String(p.title || '');
 p.img = String(p.img || '');
 p.coverImages = (Array.isArray(p.coverImages) && p.coverImages.length) ? p.coverImages : (p.img ? [p.img] : []);
 p.detailImages = Array.isArray(p.detailImages) ? p.detailImages : [];
 p.detailVideos = Array.isArray(p.detailVideos) ? p.detailVideos : [];
 p.variants = Array.isArray(p.variants) ? p.variants : [];
 p.price = Number(p.price) || 0;
 __pvProduct = p;
 try { openModal(p); } catch (e1) {}
 });
 /* v557：后台预览里没有自己的关闭键了（老板不要卡片背后浮一个叉）。
 所以这里补一条通道：访客在预览里点深色区域关掉窗口（或 Esc），就通知后台把预览一起关掉。 */
 try {
 var _pvMask = document.getElementById('modalMask');
 if (_pvMask && window.MutationObserver) {
 new MutationObserver(function () {
 if (!_pvMask.classList.contains('open')) {
 try { parent.postMessage({ type: 'wnzyq-preview-closed' }, '*'); } catch (e3) {}
 }
 }).observe(_pvMask, { attributes: true, attributeFilter: ['class'] });
 }
 } catch (e4) {}
 /* 告诉后台：我准备好了，可以发数据了（后台在 onload 里发，这里双保险） */
 try { parent.postMessage({ type: 'wnzyq-preview-ready' }, '*'); } catch (e2) {}
 }

 /* ================= v534：后台【公告预览】的桥接 =================
 v799（老板 12-12）：后台【公告预览】重新回到这条通道，并且这一次是【全屏 iframe 直嵌前台真弹窗】——
 admin-media.js 的 openAnnPreview 不再自绘公告 DOM，而是打开 #annPreviewMask 里的全屏 iframe 指到
 /shop?preview=ann，把整张公告表 postMessage 过来。所以下面这段是活的，不是遗留代码。
 v713 → v799 期间它只是"给外站存着的老链接兜底"，注释保留说明这段为什么千万不能删：
 /shop?preview=ann 这种链接老板/外站可能存着，删掉就是 404 且极难定位。
 渲染走本页自己的 openAnnModal（真实的页签 / 正文 / 确定键），不另画一套 DOM。
 页面其它部分由 shop.css 的 html.shop-ann-preview 隐藏，只留公告弹窗。 */
 var __ANNPV = /[?&]preview=ann(?:&|$)/.test(location.search);
 if (__ANNPV) {
 try { document.documentElement.classList.add('shop-ann-preview'); } catch (e0) {}
 window.__pvMode = true; /* 预览不记统计、不自动弹公告；公告已读写入由 __annMarkRead/__annMarkAllRead 里的 __pvMode 护栏挡掉 */
 /* v799：既然预览里这层就是【老板要看的前台真弹窗】，shop.css 那条"预览态藏 × 和 确定"的旧口径就要放回来。
 那是给 v713 那种【后台自己画壳、壳上另有 × / 关闭】的老做法留的；现在壳没了，再藏就变成
 【预览比前台少两颗键】——老板说的"跟实际的对不上"正是这类差异。
 只在本预览分支里加（正常访客页完全不受影响），并且仍然走 .modal-close-x / .ann-ok 原有样式。 */
 try {
 var __npSt = document.createElement('style');
 __npSt.id = 'annPvChrome';
 __npSt.textContent = 'html.shop-ann-preview #annModal .modal-close-x{display:flex !important}html.shop-ann-preview #annModal .ann-ok{display:block !important}';
 (document.head || document.documentElement).appendChild(__npSt);
 } catch (eSt) { if (window.__silent) window.__silent(eSt); }
 window.addEventListener('message', function (ev) {
 var d = ev.data || {};
 if (d.type !== 'wnzyq-ann-preview') return;
 DATA.announcements = (Array.isArray(d.list) ? d.list : []).map(function (a) {
 return {
 id: a.id, title: String(a.title || ''), content: String(a.content || ''),
 hidden: Number(a.hidden) || 0, sort: Number(a.sort) || 0, level: Number(a.level) || 2
 };
 });
 /* v799：数据已经是【后台此刻编辑器里的那一份】，页面自己的接口数据晚到也不许再覆盖渲染
 （__annReady 是"内容已渲染过"的口径，置真后 renderAnnouncement 会早退，不会把弹窗重画回库里那份）。 */
 window.__annReady = true;
 window.__annPvList = DATA.announcements; /* 预览态的唯一数据源，renderAnnContent 首行会重新认它 */
 window.__annPvShown = true;
 try { window.openAnnModal(); } catch (e1) {}
 /* v799：focusId —— 点哪条就落哪条。v713 记录的缺陷②是"永远显示 level===1 那条"，
 根因就是这里只发整表、不告诉前台【要看哪一条】；未落库的新公告在接口数据里也查不到，
 所以不能只靠 ?ann= 直达链，必须再按 focusId 兜一次。 */
 try { if (d.focusId && window.__annOpenById) window.__annOpenById(String(d.focusId)); } catch (e5) { if (window.__silent) window.__silent(e5); }
 /* 告诉后台：【公告真的画出来了】，可以撤掉首帧骨架了（比 wnzyq-ann-ready 晚，那个只是"脚本就绪"） */
 try { parent.postMessage({ type: 'wnzyq-ann-shown' }, '*'); } catch (e6) {}
 });
 /* v799：关窗回执。iframe 里点 × / 确定 / 遮罩、或按 Esc 都会关掉 #annModal，
 后台必须同步收掉预览，否则会留一整块透明 iframe 盖住后台页面（看着像卡死）。
 只在"确实开过又关掉"时发，避免加载期的 open/close 抖动把后台预览误关。 */
 try {
 var __npM = document.getElementById('annModal');
 if (__npM && window.MutationObserver) {
 var __npWas = false;
 new MutationObserver(function () {
 if (__npM.classList.contains('open')) { __npWas = true; return; }
 if (__npWas) { __npWas = false; try { parent.postMessage({ type: 'wnzyq-ann-closed' }, '*'); } catch (e7) {} }
 }).observe(__npM, { attributes: true, attributeFilter: ['class'] });
 }
 } catch (e8) { if (window.__silent) window.__silent(e8); }
 try { parent.postMessage({ type: 'wnzyq-ann-ready' }, '*'); } catch (e2) {}
 }

function renderAll() {
 renderShopInfo();
 renderAnnouncement();
 renderCategories();
 renderProducts();
 /* v785：renderAll 是"数据到位"的唯一集合点（缓存分支、首包分支、重试分支都会走到），
    直达链接在这里落地最省事：分类/公告数据没到就原地等下一次。 */
 try { __applyDeepLink(); } catch (eDL2) { if (window.__silent) window.__silent(eDL2); }
}
/* v785 直达链接应用（?cid= / ?ann=）——一次性，应用后清零。
   分类：不重复实现筛选逻辑，走【点分类胶囊】同一条路（currentCat/currentSubCat 改好，
         renderCategories 重画 + __fadeRenderProducts 按新分类拉数据）。
   公告：走右键【展开全文】用的同一条 window.__annOpenById。 */
function __applyDeepLink() {
 if (__deepCidWant) {
  var cats = (DATA && DATA.categories) || [];
  if (cats.length) {
   var want = Number(__deepCidWant) || 0;
   var hitC = null, ci;
   for (ci = 0; ci < cats.length; ci++) { if (Number(cats[ci] && cats[ci].id) === want) { hitC = cats[ci]; break; } }
   __deepCidWant = 0; /* 数据到了就只试一次：分类被删/链接过期也退回全部，不反复折腾 */
   if (hitC && want) {
    var par = Number(hitC.parent_id) || 0;
    currentCat = par || want;
    currentSubCat = par ? want : 0;
    currentPage = 1;
    renderCategories();
    __fadeRenderProducts();
   }
  }
 }
 if (__deepAnnWant) {
  var list = (DATA && DATA.announcements) || [];
  var annWant = String(__deepAnnWant);
  var found = false, ai;
  for (ai = 0; ai < list.length; ai++) { if (String((list[ai] || {}).id) === annWant) { found = true; break; } }
  if (found || list.length) {
   __deepAnnWant = '';
   if (found && window.__annOpenById) window.__annOpenById(annWant);
  }
 }
}

 // R257：parseAnnouncements 已合并到 ui-common.js

 // ---------- R193 二① 方案A（用户 22:32 拍板）：骨架屏 ----------
 /* v746（老板 12-02【加载态高度与内容不匹配】）：骨架条数 = 这一页真实会有几条，不再固定一页 20 张。
 原来固定铺 20 张，而接口这一页只有 19 条时，数据到达瞬间网格从 2412 收缩到 2286（少一整行 126px），
 就是老板说的【加载完高度突变】。
 条数按可信度从高到低取：
 ① 目标页的内存缓存 __pageCache（切分类点过/邻居已预取/翻页回访/重复搜索都命中）→ 用它的 total 算精确条数；
 ② 同一筛选下已经知道过的 total（翻到第 2、3 页时 total 不会变）→ 同样精确；
 ③ 同一筛选同一页上回真实渲染的条数（静默重渲染）→ 精确；
 ④ 跨会话提示 wnzyq_skel_hint：上次进站时这个筛选的 total（刷新页面后内存缓存没了，没这条就每次进站都差一行）；
 ⑤ 一次都没见过（真正第一次进站）→ 退回一页 PAGE_SIZE，接受这一次可能差一行。
 全程只读缓存、不发请求、不写死像素；提示过期也最多差一行（被一页上限卡住），接口回来一律以真实数据为准。 */
 function __skelCount() {
 var ps = PAGE_SIZE;
 var pg = Math.max(1, Number(currentPage) || 1);
 var cid = Number(currentCat) || 0;
 var sub = Number(currentSubCat) || 0;
 var kw = '';
 try { kw = (searchInput.value || '').trim(); } catch (eKw) { kw = ''; }
 var ctx = cid + ':' + sub + ':' + kw;
 var exact = function (total) {
 var n = Math.min(ps, Math.max(0, Number(total) - (pg - 1) * ps));
 return n > 0 ? n : 0;
 };
 try {
 var c = __pageCache[__cacheKey(pg, cid, sub, kw)];
 if (c && Number(c.total) > 0) { var n1 = exact(c.total); if (n1) return n1; } /* ① */
 } catch (e1) { if (window.__silent) window.__silent(e1); }
 try {
 if (window.__shopTotalCtx === ctx && Number(window.__shopTotal) > 0) { var n2 = exact(window.__shopTotal); if (n2) return n2; } /* ② */
 } catch (e2) { if (window.__silent) window.__silent(e2); }
 try {
 if (window.__shopSkelCtx === ctx && Number(window.__shopSkelPage) === pg && Number(window.__shopSkelRows) > 0) {
 return Math.min(ps, Number(window.__shopSkelRows)); /* ③ */
 }
 } catch (e3) { if (window.__silent) window.__silent(e3); }
 try {
 /* ④ 跨会话提示：上次进站时这个筛选的 total（见 renderProducts 写入处）。刷新页面后内存缓存没了，
 少了这一条，每次重新进站都会退回一页 20 张、又差一行。7 天过期，过期就忽略。 */
 var hint = JSON.parse(localStorage.getItem('wnzyq_skel_hint') || 'null');
 if (hint && hint.k === ctx && Number(hint.t) > 0 && (Date.now() - (Number(hint.at) || 0)) < 604800000) {
 var n4 = exact(hint.t);
 if (n4) return n4;
 }
 } catch (e4) { if (window.__silent) window.__silent(e4); }
 return ps; /* ⑤ 一次都没见过这个筛选（首次进站）→ 一页 PAGE_SIZE，接受这一次可能差一行 */
 }
 // 数据到达后逐条渐变成真卡（30ms 错峰淡入），不先空后闪
 function renderSkeleton() {
 productGrid.innerHTML = '';
 emptyTip.classList.remove('show');
 // R273：骨架屏跟随当前显示模式（网格/列表）
 productGrid.classList.toggle('list-view', currentView === 'list');
 var _need = __skelCount();
 var frag = document.createDocumentFragment();
 for (var i = 0; i < _need; i++) {
 var sk = document.createElement('div');
 sk.className = 'product-card card-skeleton';
 sk.setAttribute('aria-hidden', 'true');
 sk.innerHTML = '<div class="sk-img"></div><div class="card-body"><div class="sk-line w70"></div><div class="sk-line w95"></div></div>';
 frag.appendChild(sk);
 }
 productGrid.appendChild(frag);
 }

 /* R289：进页预载标志——true 表示正在执行页面首次加载（进度条可见），false 表示页内操作期 */
 window.__shopEntryDone = false;
 function initData() {
 // R10 分享链接：检查 ?pid=参数——带 pid 进入时跳过公告自动弹出（用户意图是直达该资源），
 // 数据加载完成后自动打开对应资源弹窗；资源不存在/已隐藏时公共弹窗提示
 var sharePid = null;
 try {
 var _pidRaw = new URLSearchParams(window.location.search).get('pid');
 if (_pidRaw && /^\d+$/.test(_pidRaw)) sharePid = Number(_pidRaw);
 } catch (e) { if (window.__silent) window.__silent(e); }
 window.__sharePid = sharePid;
 if (sharePid) { window.__annDismissed = true; window.__annShown = false; }
 /* v785（右键【复制链接】的落点）：新增两个直达参数 ——
      ?cid=分类id  → 进站直接停在该分类（含"给的是二级分类"时同时选中它的父级）
      ?ann=公告id  → 进站直接打开这条公告（等同右键【展开全文】）
    两个都要等数据到位才能落地，所以在这里只解析并记下，真正应用在 __applyDeepLink()（renderAll 末尾调）。 */
 try {
  var _sp0 = new URLSearchParams(window.location.search);
  var _cidRaw2 = _sp0.get('cid') || '';
  if (/^\d+$/.test(_cidRaw2)) __deepCidWant = Number(_cidRaw2);
  var _annRaw = _sp0.get('ann') || '';
  if (/^\d+$/.test(_annRaw)) { __deepAnnWant = _annRaw; window.__annDismissed = true; window.__annShown = false; }
 } catch (eDL) { if (window.__silent) window.__silent(eDL); }
 var hasCache = false;
 var cachedVersion = '';
 // 先读 localStorage 缓存，秒开
 try {
 var cached = localStorage.getItem('wnzyq_shop_data');
 /* v343 条4：读取校验格式版本号，不一致直接当没有缓存 */
 try { if (cached) { var _cs = JSON.parse(cached); if (_cs && _cs.__schema !== ((window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4)) cached = null; } } catch (e) { cached = null; }
 if (cached) {
 var c = JSON.parse(cached);
 if (c.products && c.products.length && c.categories) { /* v375 修（老板反馈：第一次进页面资源出不来）：空列表缓存一律当没缓存——
 否则铺空列表 + 服务器版本号没变回"无变化"，首屏永远空白 */
 // R92：旧缓存可能存有资源码/专属内容明文（现在明文只走服务端解锁接口）——
 // 派生标志后删明文字段，并写回缓存，升级后老访客本地也立即干净
 DATA.products = (c.products || []).map(function (p) {
 (p.variants || []).forEach(function (v) {
 if (v.hasCode === undefined) v.hasCode = !!(v.resourceCode && String(v.resourceCode).trim());
 if (v.hasContent === undefined) v.hasContent = !!(v.resourceContent && String(v.resourceContent).trim());
 delete v.resourceCode; delete v.resourceContent;
 });
 return p;
 });
 c.products = DATA.products;
 __setShopCache('wnzyq_shop_data', c);
 DATA.categories = c.categories;
 if (c.announcement !== undefined) DATA.announcement = c.announcement;
 if (c.announcement_mode !== undefined) DATA.announcementMode = c.announcement_mode;
 if (Array.isArray(c.announcements)) { DATA.announcements = c.announcements;
 try { var mx = 0; c.announcements.forEach(function (a) { var v = parseInt(a && a.id) || 0; if (v > mx) mx = v; }); window.__annMaxId = mx; if (window.__annUnread) window.__annUnread(); } catch (e9) { if (window.__silent) window.__silent(e9); }
 }
        if (c.shop_name) DATA.shopName = c.shop_name;
        /* v647（老板 11-18 第 3 条【客服二维码有的显示有的不显示】・真因）：暖缓存分支只回填了列表/分类/公告，
           漏了【三张二维码 + 全局客服链接】。于是第二次进资源页 window.__contactQr 是 undefined，
           __kefuQrSrc() 返空 → 客服弹窗二维码变 150×150 灰占位。这里跟服务端下发同一口径补齐。 */
        if (c._globalContact !== undefined) applyCachedContactUrl(c._globalContact); /* v802 条 A2：空串也要回填（原来 `if (c._globalContact)` 把老板清空的场景挡在门外） */
        if (c._contactSub !== undefined) applyCachedContactSub(c._contactSub); /* v807：副标题同口径（空串=主动清空也要回填，否则回落到出厂那句） */
        if (c._contactQr !== undefined) { window.__contactQr = c._contactQr || ''; window.__groupQr = c._groupQr || ''; window.__gzhQr = c._gzhQr || ''; }
        cachedVersion = c._homeVersion || '';
 usingRemote = true;
 hasCache = true;
 }
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 // 没有缓存时：本地环境（file://）走 config.js 兜底；线上首访铺骨架屏（R193 二① 方案A / R255 内嵌 HTML），数据到达逐条渐变替换
 if (!hasCache) {
 if (window.location.protocol === 'file:') {
 loadFallback();
 } else {
 window.__skelPhase = true;
 /* v746（老板 12-02【加载态高度与内容不匹配】）：内嵌骨架在 shop.html 里写死 20 张，
 而这一页真实只有 19 条时，数据到达瞬间网格从 2412 收缩到 2286（少一整行 126px）。
 所以不再【已有骨架就不复建】，改成按 __skelCount() 重画一次：条数=这一页真实会有几条
 （读内存缓存 / 跨会话提示，见 __skelCount 的五级取值）。同一帧内静态骨架被等量同构骨架替换，
 样式同源，不会多闪一次。 */
 renderSkeleton();
 }
 }
 /* v739 任务1：进页先解析 ?fav=（只读分享视图），必须在首次 renderAll 之前设好过滤集合 */
 try { __favShareInit(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
 renderAll();
 // file:// 协议直接打开 HTML 时不发起 API 请求（无后端）；localhost/wrangler dev 正常走 API
 var isFile = window.location.protocol === 'file:';
 if (!isFile) {
 // R308：进页请求合一——只发一次 /api/shop/home，带版本号缓存
 if (window.__enterPageEntryMode) window.__enterPageEntryMode();
 loadShopHome({ cachedVersion: cachedVersion }).then(function () {
 window.__shopEntryDone = true;
 if (window.__exitPageEntryMode) window.__exitPageEntryMode();
 // v319（用户 10-05 22:15）：根因→首屏只拿【全部】第一页，切分类时现场拉取老板看到【点进去才加载】；
 // 修法→首屏成功后后台并行预加载各分类第一页（每分类20条）到内存缓存，切分类直接秒出。
 __preloadCategoryFirstPages();
 }).catch(function () {
 window.__shopEntryDone = true;
 if (window.__exitPageEntryMode) window.__exitPageEntryMode();
 __failFinish(); /* v335：网络错误不再静默，显示加载失败+重试 */
 });
 } else {
 window.__shopEntryDone = true;
 }
 }

 // R308：进页请求合一 + 数据没变不重传 + 优先缓存
 /* v654：系统维护条（503/DB_BUSY 专用）——模块级，任何渲染路径都能调。
 为什么不用空态代替：空态说的是【这里没有资源】，维护态说的是【整个站暂时不能用了】；
 两件事混在一起，用户会以为是我们没货。这条挂在顶栏下面，数据恢复后自动撤掉，同一时刻只留一条。 */
 window.__maintBar = function (on) {
 try {
 var old = document.getElementById('maintBar');
 if (!on) { if (old && old.parentNode) old.parentNode.removeChild(old); return; }
 if (old) return;
 var bar = document.createElement('div');
 bar.id = 'maintBar';
 bar.className = 'maint-bar';
 bar.setAttribute('role', 'status');
 bar.setAttribute('aria-live', 'polite');
 bar.textContent = '系统维护中，暂时看不到最新内容，请稍后再来'; /* busy-ok: 维护条文案，不是按钮忙碌态 */
 var anchor = document.querySelector('.topbar') || document.querySelector('.top-bar') || document.body;
 if (anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
 else document.body.insertBefore(bar, document.body.firstChild);
 } catch (e) { if (window.__silent) window.__silent(e); }
 };

 function loadShopHome(opts) {
 opts = opts || {};
 var cachedVersion = opts.cachedVersion || '';
 var fetchOpts = opts.force ? { cache: 'no-store' } : { cache: 'no-cache' };
 var ts = opts.force ? ('&_t=' + Date.now()) : '';
 /* v335 修：原版三个失败出口（请求挂了/返回不是正常数据/接口说失败）全是“静默返回”——
 骨架标记永远不关、公告弹窗永远挂着灰条、列表永远转圈，用户什么都等不到。
 现在统一走“失败收尾”：关骨架、立失败标记，让页面显示【加载失败 + 点我重试】。 */
 function __failFinish() {
 window.__loadFailed = true;
 if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
 renderAll();
 }


 return __dedupFetch('/api/shop/home?v=' + encodeURIComponent(cachedVersion) + ts, fetchOpts)
 .then(function (r) {
 if (r.ok) return r.json();
 /* v616：数据库繁忙（D1 额度用尽/连接失败）后端会回 503 + code=DB_BUSY。
 这时不要说【网络没连上】——用户会以为是自己网断了，其实是我们在维护。 */
 if (r.status === 503) {
 return r.clone().json().then(function (j) {
 if (j && j.code === 'DB_BUSY') window.__dbBusy = true;
 return null;
 }).catch(function () { return null; });
 }
 return null;
 })
 .then(function (res) {
 if (!res) { __failFinish(); return; }
      if (res.unchanged === true) {
        window.__lastFetchTime = Date.now();
        /* v647：版本号没变 = 服务端不会再下发 settings，二维码/客服链接只能从本地缓存回填。
           漏了这一步，回访访客（绝大多数人）的客服弹窗二维码永远是灰占位。 */
        try {
          var _wc = JSON.parse(localStorage.getItem('wnzyq_shop_data') || 'null');
          if (_wc) {
            if (_wc._globalContact !== undefined) applyCachedContactUrl(_wc._globalContact); /* v802 条 A2：unchanged 路径同理——原来空串进不来，第 2 次加载起客服键又冒头、跳出厂企微链接 */
            if (_wc._contactSub !== undefined) applyCachedContactSub(_wc._contactSub); /* v807：unchanged 路径同样回填副标题（别在新字段上重犯"空串进不来"的坑） */
            if (_wc._contactQr !== undefined) { window.__contactQr = _wc._contactQr || ''; window.__groupQr = _wc._groupQr || ''; window.__gzhQr = _wc._gzhQr || ''; }
          }
        } catch (eW) { if (window.__silent) window.__silent(eW); }
 /* v375 修：版本没变≠画面没画——若首屏还没画出任何资源（缓存异常/被清），强制带时间戳重拉一次全量，不再空等 */
 if (!window.__shopPainted && !(DATA.products || []).length && !opts.force) {
 return loadShopHome({ force: true });
 }
 /* v631c（QA 线上实测抓出）：这里直接 return，把下面那行 checkSharePid(true) 一起跳过了。
     而【版本号没变】正是绝大多数回访访客的情况——于是他们点分享链接（?pid=xxx）进来，
     永远停在列表页、看不到被分享的那个资源，地址栏里的 pid 也不清理。分享直达的主场景因此失效。
     缓存里已经有 products，这里补消费一次即可（列表里找不到时 checkSharePid 自己会按 id 单拉）。 */
 if ((DATA.products || []).length) checkSharePid(true);
 /* v739：分享视图下，缓存分支也可能缺后面几页的资源，补一次 */
 try { __favShareAfterLoad(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
 return;
 }
 if (!res.ok) { __failFinish(); return; }
 /* v654：数据真的回来了 → 撤掉维护条与维护态样式（503 只要恢复，用户不需要刷新就知道好了） */
 window.__dbBusy = false;
 window.__maintBar(false);
 // 解包产品
 // v317（用户 10-05 18:40）：老板拍板规则1/2/3/4+优化2/3/4，首屏只拿第一页，翻页/切分类/搜索点到才拉+缓存秒出
 if (res.products) {
 DATA.products = res.products.list || [];
 DATA.total = res.products.total || 0;
 DATA.totalPages = res.products.total_pages || 1;
 DATA.page = res.products.page || 1;
 DATA._backendPaged = true;
 }
 // 解包分类
 if (res.categories) {
 DATA.categories = res.categories;
 }
 // 解包设置
 if (res.settings) {
 DATA.announcement = res.settings.announcement || '';
 DATA.announcementMode = res.settings.announcement_mode || 'always';
 DATA.announcements = window.parseAnnouncements(res.settings, { filterHidden: true });
 try { var mx = 0; (DATA.announcements || []).forEach(function (a) { var v = parseInt(a && a.id) || 0; if (v > mx) mx = v; }); window.__annMaxId = mx; if (window.__annUnread) window.__annUnread(); } catch (e9) { if (window.__silent) window.__silent(e9); } /* v436b：公告版本号+红点刷新（线上拉取路径） */
 if (res.settings.shop_name) DATA.shopName = res.settings.shop_name;
 window._globalContact = pickContactUrl(res.settings); /* v802 条 A：键存在就用键值（含空串=主动清空），没这个键才回落到出厂默认 */
 window.__contactSub = pickContactSub(res.settings); /* v807：客服副标题（资源页弹窗那一行）也从这里落地，同一套口径 */
 window.__contactQr = res.settings.contact_qr || ''; window.__groupQr = res.settings.group_qr || ''; window.__gzhQr = res.settings.gzh_qr || ''; /* v383：三张二维码全局化（全站客服弹窗统一消费） */
 /* v807：⚠ 必须放在【链接 / 副标题 / 三张二维码全部赋完】之后再重算。
    放到赋码之前会读到旧码（updateContactBtn 的 _qrNow 走 __kefuQrSrc() === window.__contactQr），
    判定"还有码"就保持可见，随后码被清空却没有第二次重算 → 键停在可见（QA s28 的 A3 确定性复现的正是这个）。 */
 __refreshContactBtnIfOpen();
    if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
    }
    /* v631W（老板 10:14【都做】）：首屏 home 已经把分类和设置一起返回了，这里顺手把【60 秒元数据缓存】填上。
       否则后面预取分类第一页时，fetchRemote 还会再打一次 /api/categories 和 /api/settings，
       等于每次访问多 2 个重复请求（每个都带一次 D1 查询）。实测首屏 6 个接口里有 2 个是这么来的。 */
    try {
      var _mcSeed = window.__shopMetaCache || (window.__shopMetaCache = { cats: null, sets: null, t: 0 });
      if (DATA.categories && DATA.categories.length) _mcSeed.cats = DATA.categories;
      if (res.settings) _mcSeed.sets = res.settings;
      _mcSeed.t = Date.now();
    } catch (eSeed) { if (window.__silent) window.__silent(eSeed); }
 // 更新缓存（带版本号）
 __setShopCache('wnzyq_shop_data', {
 products: DATA.products,
 categories: DATA.categories,
 announcement: DATA.announcement,
 announcement_mode: DATA.announcementMode,
 announcements: DATA.announcements,
  shop_name: DATA.shopName,
  _contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '', /* v383：二维码随缓存恢复 */
  _globalContact: window._globalContact || '', /* v647：全局客服链接也随缓存（原来漏存，重进页面只能等 settings 重下发） */
  _contactSub: window.__contactSub, /* v807：副标题随缓存。⚠ 这里**不能写 `|| ''`**：undefined = 从没拿到过，存成 '' 会让下次回填把"未知"当成"清空"、把出厂那句误收掉 */
  _homeVersion: res.version || ''
 });
 usingRemote = true;
 window.__lastFetchTime = Date.now();
 // 骨架期结束或数据有变才渲染
 var _wasSkel = !!window.__skelPhase;
 if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
 renderAll();
 checkSharePid(true);
 /* v739 任务1：分享视图下补拉本地列表没有的资源（超过首屏 20 条的收藏），到位后自动重渲染 */
 try { __favShareAfterLoad(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
 }).catch(function () {
 /* v395-2 根修：网络断开/响应解析失败原本落到这里——只收骨架+renderAll，没有立失败标记，
 首进无数据时会误显示【该分类暂无资源】（v335 建好的失败态 UI 完整存在却走不到）。
 现与 __failFinish 同口径：本地没有任何数据可显示时立失败标记走【加载失败+重试】；
 已有数据（强制刷新失败等场景）则维持原渲染不误报。 */
 if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
 if (!(DATA.products || []).length) __failFinish(); else renderAll();
 checkSharePid(false);
 });
 }

 // R243 条32：上次拉取时间戳（visibilitychange 60s 缓存判定用）
 window.__lastFetchTime = 0;
 // v312（用户 10-05 15:21）：根因→后端分页下每次切分类都发网络请求，期间旧内容淡出成空白等待；
 // 修法→分类/搜索/翻页内存缓存——看过的组合(cid+subCid+kw+page)存内存，再切回来立即渲染零等待，后台静默刷新（stale-while-revalidate）。
 function fetchRemote(opts) {
 opts = opts || {};
 var page = Math.max(1, opts.page || 1);
 var pageSize = opts.pageSize || PAGE_SIZE;
 var cid = opts.cid !== undefined ? opts.cid : currentCat;
 var subCid = opts.subCid !== undefined ? opts.subCid : currentSubCat;
 var kw = opts.kw !== undefined ? opts.kw : (searchInput.value || '').trim();
 var key = __cacheKey(page, cid, subCid, kw);
 var cached = __pageCache[key];

 // 内部：执行真实网络请求，把数据写到 DATA 和 localStorage
 function doRealFetch() {
 if (__pageCacheLoading[key]) return __pageCacheLoading[key];
 var fetchOpts = opts.force ? { cache: 'no-store' } : { cache: 'no-cache' };
 var ts = opts.force ? ('?_t=' + Date.now()) : '';
 var qs = '?page=' + page + '&page_size=' + pageSize;
 /* v338 条40：列表瘦身——详情大字段不随列表下发，打开详情时按 id 单拉（详情弹窗自动补拉） */
 qs += '&brief=1';
 /* v336 条53：分类与设置几乎不变——本会话第二次起只拉资源本身，请求数从 3 降到 1 */
 var _onlyProducts = __catsSettingsCached;
 if (cid > 0) qs += '&cid=' + cid;
 if (subCid > 0) qs += '&sub_cid=' + subCid;
 if (kw) qs += '&kw=' + encodeURIComponent(kw);
 function withTimeout(p, ms) {
 return Promise.race([p, new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout')); }, ms); })]);
 }
 var _oldProducts = JSON.stringify(DATA.products || []);
 var _oldCategories = JSON.stringify(DATA.categories || []);
 var _oldAnn = DATA.announcement;
 var _oldAnnMode = DATA.announcementMode;
 var _oldShopName = DATA.shopName;
 /* v343 条18：分类与设置极少变化——内存记 60 秒，切分类/翻页时不再重复拉（3 请求 → 1 请求） */
 var __mc = window.__shopMetaCache || (window.__shopMetaCache = { cats: null, sets: null, t: 0 });
 var __metaFresh = !!opts.force || !__mc.cats || (Date.now() - (__mc.t || 0) > 60000);
 function __metaFetch(url, key) {
 if (!__metaFresh && __mc[key]) {
 return Promise.resolve(key === 'cats' ? { ok: true, list: __mc.cats } : { ok: true, settings: __mc.sets });
 }
 return withTimeout(__dedupFetch(url + ts, fetchOpts).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }), 10000);
 }
 __pageCacheLoading[key] = Promise.all([
 withTimeout(__dedupFetch('/api/products' + qs + (ts ? ts.replace('?', '&') : ''), fetchOpts).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }), 10000) /* v336 条11：与后台统一 10 秒 */,
 __metaFetch('/api/categories', 'cats'),
 __metaFetch('/api/settings', 'sets')
 ]).then(function (res) {
 /* v363 条1：竞态防护——响应回来时若用户已切到别的分类/搜索/页码，这份数据就"过期"了。
 过期数据只写进对应缓存格（下次回到该筛选秒出），绝不覆盖 DATA、绝不渲染——
 否则慢的旧响应会把用户刚选的分类顶掉（实测：预加载慢响应让列表显示上一个分类的内容）。 */
 var _stale = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim()) !== key && !!window.__shopPainted; /* v371 条10：首绘前响应永不判过期 */
 var _changed = false;
 if (_stale) {
 if (window.__skelPhase) { window.__skelPhase = false; }
 try {
 __pageCache[key] = {
 products: (res[0] && res[0].list) || [], categories: (res[1] && res[1].list) || DATA.categories,
            total: (res[0] && res[0].total) || 0, totalPages: (res[0] && res[0].total_pages) || 1, page: (res[0] && res[0].page) || 1, _backendPaged: true,
            announcement: DATA.announcement, announcementMode: DATA.announcementMode,
            announcements: DATA.announcements, shopName: DATA.shopName,
            _globalContact: window._globalContact,
            _contactSub: window.__contactSub, /* v807：内存缓存也带副标题（undefined 自然不会被 JSON 存下来，回填时即"没这个键"） */
            _contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '', /* v647：内存缓存也要带二维码，否则切回该组合时丢码 */
            _changed: false, _wasSkel: false
 };
 } catch (e) { if (window.__silent) window.__silent(e); }
 return { changed: false, wasSkel: false, stale: true };
 }
 if (res[0] && res[0].ok && res[1] && res[1].ok) {
 /* v416 条11：可疑截断防御——首屏声称有总量却返回空列表（网络抖动/网关抽风），保留现有数据不渲染空白，避免【资源只剩两个/全空】的假象；用户手动刷新仍可强制更新 */
 var _suspicious = currentPage === 1 && !(res[0].list || []).length && (res[0].total || 0) > 0 && (DATA.products || []).length > 0;
 if (_suspicious) { if (window.showToast) window.showToast('加载异常，已保留内容', 'error'); return { changed: false, wasSkel: false }; } /* v416：shop 无全局 toast，用 showToast 守卫调用 */
 DATA.products = res[0].list || [];
 /* v415 条3：分类表空响应防御——后端偶发空分类列表时不得清空现有分类（清空=滑切序列只剩【全部】，之后怎么滑都无效） */
 var _cl = res[1].list || [];
 if (_cl.length || !(DATA.categories || []).length) { DATA.categories = _cl; try { __mc.cats = DATA.categories; __mc.t = Date.now(); } catch (e) { if (window.__silent) window.__silent(e); } }
 usingRemote = true;
 // v317（用户 10-05 18:40）：恢复后端分页，fetchRemote 走真实网络请求，_backendPaged=true
 if (res[0].total_pages !== undefined) {
 DATA.total = res[0].total || 0;
 DATA.totalPages = res[0].total_pages || 1;
 DATA.page = res[0].page || 1;
 DATA._backendPaged = true;
 } else {
 DATA._backendPaged = true;
 }
 __setShopCache('wnzyq_shop_data', { products: DATA.products, categories: DATA.categories });
 if (JSON.stringify(DATA.products) !== _oldProducts || JSON.stringify(DATA.categories) !== _oldCategories) _changed = true;
 }
 if (res[2] && res[2].ok) {
 var _newAnn = (res[2].settings || {}).announcement || '';
 var _newAnnMode = (res[2].settings || {}).announcement_mode || 'always';
 if (!_newAnn && !(res[2].settings || {}).announcements) {
 try { localStorage.removeItem('wnzyq_ann_date'); localStorage.removeItem('wnzyq_ann_session'); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 DATA.announcement = _newAnn;
 DATA.announcementMode = _newAnnMode;
 DATA.announcements = window.parseAnnouncements(res[2].settings || {}, { filterHidden: true });
 try { var mx = 0; (DATA.announcements || []).forEach(function (a) { var v = parseInt(a && a.id) || 0; if (v > mx) mx = v; }); window.__annMaxId = mx; if (window.__annUnread) window.__annUnread(); } catch (e9) { if (window.__silent) window.__silent(e9); } /* v436b：同上（批量拉取路径） */
 try { __mc.sets = res[2].settings || {}; __mc.t = Date.now(); } catch (e) { if (window.__silent) window.__silent(e); }
 if ((res[2].settings || {}).shop_name) { DATA.shopName = res[2].settings.shop_name; }
 window._globalContact = pickContactUrl(res[2].settings); /* v802 条 A：同上（home 合并批量拉取 + 60 秒缓存的刷新路径） */
 window.__contactSub = pickContactSub(res[2].settings); /* v807：副标题同一条链路（别只补 /api/settings 那一路） */
 window.__contactQr = (res[2].settings || {}).contact_qr || ''; window.__groupQr = (res[2].settings || {}).group_qr || ''; window.__gzhQr = (res[2].settings || {}).gzh_qr || ''; 
 __refreshContactBtnIfOpen(); /* v807：同上——放在三个全局量全部赋完之后，否则读到旧码会保持可见 */
 if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
 try {
 var cacheData = JSON.parse(localStorage.getItem('wnzyq_shop_data') || '{}');
 cacheData.announcement = DATA.announcement;
 cacheData.announcement_mode = DATA.announcementMode;
 cacheData.announcements = DATA.announcements;
 if (DATA.shopName) cacheData.shop_name = DATA.shopName;
 /* v647：设置拉到了就同步把二维码/客服链接写回缓存（后台改了立即生效 + 下次暖缓存不丢码） */
 cacheData._contactQr = window.__contactQr || '';
 cacheData._groupQr = window.__groupQr || '';
 cacheData._gzhQr = window.__gzhQr || '';
 cacheData._globalContact = window._globalContact || '';
 __setShopCache('wnzyq_shop_data', cacheData);
 } catch (e) { if (window.__silent) window.__silent(e); }
 if (DATA.announcement !== _oldAnn || DATA.announcementMode !== _oldAnnMode || DATA.shopName !== _oldShopName) _changed = true;
 }
 var _wasSkel = !!window.__skelPhase;
 if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
 window.__lastFetchTime = Date.now();
 // 写内存缓存
 __pageCache[key] = {
 products: DATA.products, categories: DATA.categories,
 total: DATA.total, totalPages: DATA.totalPages, page: DATA.page, _backendPaged: DATA._backendPaged,
 announcement: DATA.announcement, announcementMode: DATA.announcementMode,
  announcements: DATA.announcements, shopName: DATA.shopName,
  _globalContact: window._globalContact,
  _contactSub: window.__contactSub, /* v807：同上 */
  _contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '', /* v647：内存缓存补二维码（暖缓存丢码的另一半真因） */
  _changed: _changed, _wasSkel: _wasSkel
 };
 // v318（用户 10-05 22:06）：主列表数据回来后，后台静默拉命令面板全量数据（只执行一次，不影响主列表）。
 /* v336 条42：改为首次按 Ctrl+K 才拉全量，进页不再拉 */ void 0; /* __loadAllProductsForCmd(); */
 return { changed: _changed, wasSkel: _wasSkel };
 }).catch(function (err) {
 if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
 /* v330 条21：真失败且列表空 → 就地给【重试】按钮（不再只弹提示、不用手动刷新页面）
 v335 改：原来的重试提示挂在整页骨架的末尾（两屏开外），第一屏全是灰条、
 用户根本看不到重试入口。现改为设置“加载失败”标记，空态区直接显示
 【加载失败，请点按钮重试】大按钮（见 renderProducts 空态分支），一眼可见。 */
 if (__cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim()) === key) window.__loadFailed = true; /* v363 条1：过期请求失败不误报当前视图失败 */
 throw err;
 });
 return __pageCacheLoading[key];
 }

 // v312：有缓存且非 force → 立即用缓存数据写 DATA 并 resolve，同时后台静默刷新（stale-while-revalidate）
 if (cached && !opts.force) {
 DATA.products = cached.products;
 DATA.categories = cached.categories;
 DATA.total = cached.total;
 DATA.totalPages = cached.totalPages;
 DATA.page = cached.page;
 DATA._backendPaged = cached._backendPaged;
 DATA.announcement = cached.announcement;
 DATA.announcementMode = cached.announcementMode;
 DATA.announcements = cached.announcements;
 if (cached.shopName) DATA.shopName = cached.shopName;
 if (cached._globalContact !== undefined) applyCachedContactUrl(cached._globalContact); /* v802 条 A2：暖缓存先画那一帧也同理 */
 if (cached._contactSub !== undefined) applyCachedContactSub(cached._contactSub); /* v807：同上 */
 if (cached._contactQr !== undefined) { window.__contactQr = cached._contactQr || ''; window.__groupQr = cached._groupQr || ''; window.__gzhQr = cached._gzhQr || ''; } 
 usingRemote = true;
 // 后台静默刷新：回来后如果当前显示的还是同一个 key，且数据有变，才重渲染
 doRealFetch().then(function (res) {
 var curKey = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim());
 if (curKey === key && res.changed) { renderAll(); }
 }).catch(function () {});
 return Promise.resolve();
 }

 // v315（用户 10-05 17:33）：进度条全删——老板不要进度条
 return doRealFetch();
 }

 // v318（用户 10-05 22:06）：命令面板走 page_size=0 全量通道，后台静默拉取，不影响主列表分页。
 // v327（用户要求）：补加载状态——命令面板搜索时数据没回来显示【搜索中】、失败显示【搜索失败，请重试】，不再白屏。
 var __allProductsForCmd = null;
 var __allCmdState = 'loading'; /* loading=还在拉全量 | ready=就绪 | error=拉取失败 */
 function __cmdNotify() { try { if (window.__cpPanelInst && window.__cpPanelInst.refresh) window.__cpPanelInst.refresh(); } catch (e) { if (window.__silent) window.__silent(e); } }
 function __loadAllProductsForCmd() {
 if (__allProductsForCmd) return; // 只拉一次
 __dedupFetch('/api/products?page_size=0&brief=1', { cache: 'no-cache', credentials: 'include' }).then(function (r) {
 return r.ok ? r.json() : null;
 }).then(function (res) {
 if (res && res.ok && res.list) {
 __allProductsForCmd = (res.list || []).filter(function (p) {
 return (p.is_online === true || p.is_online === 1) && (p.is_hidden !== true && p.is_hidden !== 1);
 });
 __allCmdState = 'ready';
 } else {
 __allCmdState = 'error';
 }
 __cmdNotify(); /* 面板开着时数据到了/失败了，立即重画状态小字 */
 }).catch(function () { __allCmdState = 'error'; __cmdNotify(); });
 }

 // v319（用户 10-05 22:15）：根因→首屏只拿【全部】第一页，切分类时现场拉取老板看到【点进去才加载】；
 // 修法→首屏成功后后台并行预加载各分类第一页到内存缓存，切分类直接秒出。上限安全线：产品+分类总数>500条时只预加载前8个分类并报数。
 function __preloadCategoryFirstPages() {
 /* v336 条41：等浏览器空闲再预载、只预载前 3 个分类——首屏后不再一口气连发十几个请求 */
 var _cats = (DATA.categories || []).filter(function (c) { return (c.parent_id || 0) === 0 && !c.is_hidden; }).slice(0, 3);
 var _run = function () { __preloadReal(_cats); };
 if (window.requestIdleCallback) requestIdleCallback(_run, { timeout: 4000 }); else setTimeout(_run, 2500);
 }
 function __preloadReal(_cats) {
 /* v568（性能实测）：传进来的 _cats 是【已切好前 3 个】的列表，但这里又把 DATA.categories 全量重算了一遍，
 slice(0,3) 等于没用——有几个分类就发几个请求（实测 5 个分类 = 5 个并发请求，每个约 3 秒）。
 现在优先用调用方给的列表，拿不到才退回全量。 */
 var cats = (Array.isArray(_cats) && _cats.length)
 ? _cats
 : (DATA.categories || []).filter(function (c) { return !c.parent_id || Number(c.parent_id) === 0; });
 var totalItems = (DATA.products || []).length + cats.length;
 if (totalItems > 500) {
 /* v319：超 500 条安全线跳过预加载（v390-1：调试 console.log 移除） */
 return;
 }
 cats.forEach(function (c) {
 if (Number(c.id) === 0) return; // 【全部】已在首屏加载
 // 只预加载第一页，后台静默执行，不阻塞、不弹错误
 /* v631X：邻居预取（__peekCat，页面落定后 500ms 触发）可能正好也在拉同一个分类，
 两边同时发就会出现【同一 URL 两次】（门禁偶发红【首屏无重复请求】）。在飞就跳过。 */
 var _pkKey = __cacheKey(1, Number(c.id), 0, '');
 if (__pageCache[_pkKey] || __pageCacheLoading[_pkKey]) return;
 fetchRemote({ page: 1, cid: c.id, subCid: 0, kw: '' }).catch(function () {});
 });
 }

 // ---------- R10 分享链接落地：?pid= 自动打开资源弹窗 ----------
 // fromRemote=true 表示数据来自远端接口（可信），查不到资源时提示"该资源已隐藏或不存在"；
 // fromRemote=false（网络异常、只有本地缓存）查不到时静默处理，避免缓存过期误报失效。
 // 处理成功后清理 URL 中的 pid 参数，避免刷新/分享造成重复弹窗。
 var __pidHandled = false;
 function checkSharePid(fromRemote) {
 if (__pidHandled) return;
 var pid = window.__sharePid;
 if (!pid) return;
 __pidHandled = true;
 var p = (DATA.products || []).find(function (x) { return Number(x.id) === pid; });
 if (p) {
 try { openModal(p); } catch (e) { if (window.__silent) window.__silent(e); }
 } else {
 /* v564（实测）：分享出去的资源被删/下架后，访客打开 ?pid=xxx 页面静悄悄没任何提示，
 以为自己网卡了。现在分两种情形都给明确反馈。 */
 var __fail = function () { showToast('资源已失效', 'error'); };
 if (!fromRemote) {
 /* 数据整体没拉到（断网/接口失败）时不能误报"资源不存在"——只有列表确实加载过才提示 */
 if ((DATA.products || []).length) __fail();
 } else {
 /* v349：首屏只拉前 20 条，排在第 21 位以后的资源本地列表里没有，
 先按 id 单拉一次确认，真查不到/已隐藏才报错。 */
 __dedupFetch('/api/products?id=' + encodeURIComponent(pid), { cache: 'no-cache', credentials: 'include' })
 .then(function (r) { return r.ok ? r.json() : null; })
 .then(function (res) {
 var full = (res && res.ok && res.product) ? res.product : null;
 if (full && !full.is_hidden) {
 if (!(DATA.products || []).some(function (x) { return Number(x.id) === Number(full.id); })) DATA.products.push(full);
 try { openModal(full); } catch (e) { if (window.__silent) window.__silent(e); }
 } else __fail();
 }).catch(__fail);
 }
 }
 try {
 var u = new URL(window.location.href);
 u.searchParams.delete('pid');
 window.history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : ''));
 } catch (e) { if (window.__silent) window.__silent(e); }
 window.__sharePid = null;
 }

 // ---------- 顶栏高度自适应 ----------
 function updateTopbarHeight() {
 var h = document.querySelector('.topbar').offsetHeight;
 document.documentElement.style.setProperty('--topbar-h', h + 'px');
 /* v571c：这里曾把分类栏高度写进 --catbar-h 供 CSS 调提示条位置，实测**无效**——
 提示条的 top 是 ui-common.js 里内联写的，CSS 参与不了。已删这段死代码，
 真正的修复在 assets/ui-common.js 的 __toastTop()（把分类栏底边算进提示条位置）。 */
 }
 window.addEventListener('resize', updateTopbarHeight);
 window.addEventListener('resize', function () {
 // v372b：窗口变化后重定位指示线（cat-line 接管，__fsCatLineUpdate 内部已注册同名监听，此处留空防重复）
 /* 原逻辑由 shop.js 尾部 resize 钩子统一驱动 __fsCatLineUpdate */
 });
 // R292（用户 09-29）：一分钟是唯一同步节点，切回不触发检查

 // ---------- 下拉刷新 → v392-4 统一：手势与胶囊 UI 收归 motion.js（四页唯一源），本页只留刷新动作 ----------
 var topbarEl = document.querySelector('.topbar'); // 顶栏自动隐藏（下方滚动段）仍在使用
 window.__pullRefresh = {
 guard: function () { return !!window.__flipAnimating; }, /* R211：FLIP 飞位期间不判定下拉（手势隔离） */
 refresh: function (done) {
 window.__annShown = false; window.__annDismissed = false;
 try { localStorage.removeItem('wnzyq_shop_data'); } catch (e) { if (window.__silent) window.__silent(e); }
 /* v312：下拉刷新同时清内存缓存，强制重拉 */
 __pageCache = {}; __pageCacheLoading = {};
 if (window.location.protocol === 'file:') loadFallback();
 else loadShopHome({ force: true }); /* R308：手动下拉=绕缓存走聚合端点 */
 renderAll();
 if (done) done();
 }
 };

 // ---------- 回到顶部按钮 + 顶栏自动隐藏（向下滑动隐藏，向上滑动显示，停止滑动保持状态） ----------
 var backTopBtn = document.getElementById('backTop');
 var lastScrollY = 0;
 var scrollTimer = null;
 function checkScroll() {
 var currentY = window.scrollY || document.documentElement.scrollTop || 0;
 var delta = currentY - lastScrollY;
 // 回到顶部按钮
 if (currentY > 400) {
 backTopBtn.classList.add('show');
 } else {
 backTopBtn.classList.remove('show');
 }
 // 顶栏自动隐藏：向下滑动隐藏，向上滑动显示，停止滑动保持当前状态
 // 注意：只做视觉隐藏（transform），不改变 --topbar-h，避免页面高度变化导致抖动
 if (false && delta > 2 && currentY > 120) { // 顶栏常驻：已取消下滑隐藏
 // 向下滑动（超过2px阈值，避免微小抖动）
 topbarEl.classList.add('hidden');
 } else if (delta < -2) {
 // 向上滑动
 if (topbarEl.style.transition === 'none') topbarEl.style.transition = '';
 topbarEl.classList.remove('hidden');
 }
 // delta 在 -2 到 2 之间（停止滑动或微小抖动），保持当前状态，不做处理
 lastScrollY = currentY;

 /* R239（用户 09-22 派单）：无限滚动分支整段退役——资源页从【距底 200px 自动追加下一页】
 改为单页替换；本函数只剩回到顶部按钮与顶栏隐藏两个职责 */
 }
 /* R231 条6：滚动改 rAF ticking（照管理页成熟模式）——原写法每次 scroll 事件同步读 scrollHeight，
 图片加载期布局频繁变化时同步读布局会掉帧；现在一帧最多执行一次，停止滚动 200ms 后最终检查（兜底）不变 */
 var __skTicking = false;
 window.addEventListener('scroll', function () {
 if (!__skTicking) { __skTicking = true; requestAnimationFrame(function () { checkScroll(); __skTicking = false; }); }
 clearTimeout(scrollTimer);
 scrollTimer = setTimeout(checkScroll, 200);
 }, { passive: true });
 checkScroll(); // 初始检查
 backTopBtn.addEventListener('click', function () {
 window.scrollTo({ top: 0, behavior: 'smooth' }); /* v360 条7：恢复平滑滚顶交互 */
 });

 // ---------- 分类栏展开/收起 ----------
 var catToggle = document.getElementById('catToggle');
 var categoryBar = document.getElementById('categoryBar');
 catToggle.addEventListener('click', function () {
 // 不管分类是否超出一行，都切换展开/收回状态
 var _overflow = categoryBar.scrollWidth > categoryBar.clientWidth + 2;
 catExpanded = _overflow ? !catExpanded : false;
 /* v713（全站统一）：展开/收起走 window.__foldAnim（前量后切，两端都是 px）。
    收起目标 56px 与 CSS `.category-bar{max-height:56px}` 同值；extra:16 是投影补偿
    （选中胶囊的 10px 蓝投影会被 max-height 裁掉 4px，老板反馈过【框少了一截】）。 */
 if (window.__foldAnim) {
 window.__foldAnim(categoryBar, catExpanded, function () { categoryBar.classList.toggle('expanded', catExpanded); }, { closedMaxHeight: 56, extra: 16, dur: 220 }); /* v737：260→220 全站统一 */
 } else {
 categoryBar.classList.toggle('expanded', catExpanded);
 try { categoryBar.style.maxHeight = catExpanded ? (categoryBar.scrollHeight + 16) + 'px' : '56px'; } catch (eMH) {}
 }
 this.classList.toggle('open', catExpanded);
 if (!_overflow) { var _ar = this.querySelector('.toggle-arrow'); if (_ar) { _ar.style.transform = 'rotate(0deg)'; setTimeout(function () { if (!catExpanded && _ar) _ar.style.transform = 'rotate(-90deg)'; }, 280); } }
 // 用JS直接控制箭头方向，避免CSS transition卡住的bug
 // 展开时箭头向下（rotate 0deg），收回时箭头向左（rotate -90deg）
 var arrow = this.querySelector('.toggle-arrow');
 if (arrow) {
 arrow.style.transform = (!_overflow && !catExpanded) ? 'rotate(0deg)' : (catExpanded ? 'rotate(0deg)' : 'rotate(-90deg)');
 }
 // v372b：展开/收起后重定位指示线（布局变化后可能换行）
 setTimeout(function () { if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false); }, 50);
 });

 /* v8xx：三角的显隐必须跟着"还有没有东西可折"走 —— 上面只在渲染后判了一次，
    但窗口变宽/变窄（或手机横竖屏）会让分类栏的溢出状态翻转：不重判就会出现
    「分类已经挤到换行了、三角却还藏着」或「不溢出了、三角还杵在那儿点了没反应」。
    重判用的表达式与渲染那次逐字相同（5px 容差），防抖 150ms 避免 resize 连发时反复量。 */
 var __catTogVisTimer = 0;
 window.addEventListener('resize', function () {
 clearTimeout(__catTogVisTimer);
 __catTogVisTimer = setTimeout(function () {
 try {
 var ca = document.getElementById('categoryBar');
 var tg = document.getElementById('catToggle');
 if (!ca || !tg) return;
 /* ⚠ 展开态必须留住三角：展开后是 flex-wrap 换行布局，scrollWidth 已经等于 clientWidth，
    单看"溢出"会判成"没东西可折"→ 三角消失 → 用户再也没法收回来（收藏行三角踩过同一个坑，
    它用 `_nChip > 1` 兜住；这里用"展开态常驻"兜住）。 */
 var expanded = ca.classList.contains('expanded');
 tg.hidden = !(expanded || ca.scrollWidth > ca.clientWidth + 5);
 } catch (e) { if (window.__silent) window.__silent(e); }
 }, 150);
 });

 // 二级分类展开/收起
 var subCatToggle = document.getElementById('subCatToggle');
 var subCategoryBar = document.getElementById('subCategoryBar');
 if (subCatToggle && subCategoryBar) {
 subCatToggle.addEventListener('click', function () {
 // 不管分类是否超出一行，都切换展开/收回状态
 var _subOverflow = subCategoryBar.scrollWidth > subCategoryBar.clientWidth + 2;
 subCatExpanded = _subOverflow ? !subCatExpanded : false;
 /* v713（全站统一）：同上，收起目标＝一行真实高（v601 的实测口径：胶囊底边 + 下内边距，不写死 36）。 */
 (function () {
 /* v777（全系统折叠点复核）：原来的算法是 `胶囊底边 - 容器顶 + 4`，拿 4px 当"下内边距"，
    但收起态真实的下内边距是 6px（`.sub-category-bar{padding:7px 24px 4px}` 被展开态改写过，
    收起态实测 6/6）→ 算出 33，而真实一行高是 35（6 + 胶囊 23 + 6），
    于是每次收起都少裁 2px：容器停在 33，摘类那一帧再弹到 35，肉眼就是"收到底抖一下 + 胶囊下边框被切"。
    改成和一级分类栏/公告页签同一口径：padding-top + 第一行最高子项 + padding-bottom，逐像素对齐。 */
 var _lh = 0;
 try {
 var _sc = subCategoryBar.querySelector('.sub-category-tag');
 if (_sc) {
 /* v777：量之前必须处在【收起态】的 CSS 口径下——展开态把 padding-bottom 从 6 改成 4、
    还给了胶囊 margin-bottom:4，直接量会得到 33（比真实收起高 35 少 2）。
    这里临时摘掉 .expanded 量一次再挂回：同一个 JS 任务内完成，浏览器不会画中间态。 */
 var _wasExpanded = subCategoryBar.classList.contains('expanded');
 if (_wasExpanded) subCategoryBar.classList.remove('expanded');
 var _cs2 = getComputedStyle(subCategoryBar);
 var _pad2 = (parseFloat(_cs2.paddingTop) || 0) + (parseFloat(_cs2.paddingBottom) || 0);
 var _cr2 = _sc.getBoundingClientRect();
 var _row2 = _cr2.height;
 var _tops2 = _cr2.top;
 var _kids2 = subCategoryBar.children;
 for (var _j2 = 0; _j2 < _kids2.length; _j2++) {
 var _kj2 = _kids2[_j2];
 var _kjs2 = getComputedStyle(_kj2);
 if (_kjs2.display === 'none' || _kjs2.position === 'absolute') continue;
 var _kjr2 = _kj2.getBoundingClientRect();
 if ((_kjr2.top - _tops2) < 1 && _kjr2.height > _row2) _row2 = _kjr2.height;
 }
 _lh = Math.ceil(_pad2 + _row2);
 if (_wasExpanded) subCategoryBar.classList.add('expanded');
 }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 if (!_lh) _lh = 36; /* 兜底 = 实测收起高（6 + 23 + 6 向上取整） */
 if (window.__foldAnim) window.__foldAnim(subCategoryBar, subCatExpanded, function () { subCategoryBar.classList.toggle('expanded', subCatExpanded); }, { closedMaxHeight: _lh, extra: 12, dur: 220 }); /* v737：260→220 全站统一 */
 else {
 subCategoryBar.classList.toggle('expanded', subCatExpanded);
 try { subCategoryBar.style.maxHeight = subCatExpanded ? (subCategoryBar.scrollHeight + 12) + 'px' : _lh + 'px'; } catch (eMH2) {}
 }
 })();
 this.classList.toggle('open', subCatExpanded);
 var arrow = this.querySelector('.toggle-arrow');
 if (arrow) {
 if (!_subOverflow && !subCatExpanded) { arrow.style.transform = 'rotate(0deg)'; var _sar = arrow; setTimeout(function () { if (!subCatExpanded && _sar) _sar.style.transform = 'rotate(-90deg)'; }, 280); }
 else arrow.style.transform = subCatExpanded ? 'rotate(0deg)' : 'rotate(-90deg)';
 }
 });
 }

 // ---------- ESC 关闭弹窗 ----------
 // R111：Esc 统一走 __modalKit（ui-common.js）逐层关闭——只关最上层并走该层【暂存】通道；
 // 旧的【一次 Esc 同时关资源弹窗+灯箱】handler 已删；灯箱在 openLightbox 创建时注册
 window.addEventListener('DOMContentLoaded', function () {
 var kit = window.__modalKit; if (!kit) return;
 // R112：资源详情弹窗——×=丢弃资源码草稿；点外/Esc=暂存（重开自动回填）；公告/分享纯展示直接关（客服 kfMask 在 ui-common 创建处注册）
 kit.register(modalMask, { discard: closeModalDiscard, stash: closeModalStash }); // R257（老板 09-23 19:08）：Esc=暂存资源码草稿（R147 丢弃口径废除）
 var __am = document.getElementById('annModal');
 if (__am) {
 kit.register(__am, { discard: closeAnnModal, stash: closeAnnModal });
 // R271（用户 09-27 17:30）：补公告弹窗点外关闭（遗漏）
 __am.addEventListener('click', function (e) { if (e.target === __am) closeAnnModal(); });
 }
 kit.register(shareMask, { discard: closeShare, stash: closeShare });
 });

 // ---------- PWA Service Worker 注册：已收编至 ui-common.js 全站统一注册（R34） ----------

 // ---------- 滚动位置记忆 ----------
 var SCROLL_KEY = 'wnzyq_shop_scroll';
 window.addEventListener('beforeunload', function () {
 localStorage.setItem(SCROLL_KEY, window.scrollY);
 });
 // 浏览器返回/回退兜底：bfcache 由 ui-common.js 强制 reload；popstate 与非 persisted pageshow 时，列表为空则重新初始化，杜绝白屏
 function __shopBackGuard() {
 setTimeout(function () { try { var grid = document.getElementById('productGrid'); if (grid && !grid.children.length && typeof initData === 'function') initData(); } catch (err) { if (window.__silent) window.__silent(err); } }, 60);
 }
 // v307：bfcache 恢复时不再强制刷新——根治"切回来闪一下"。公共脚本已同步修复，此处兜底也取消 reload。
 window.addEventListener('pageshow', function (e) {
 if (e.persisted) {
 try { if (window.__saveEditingDraft) window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 });
 window.addEventListener('pageshow', function (e) { if (e.persisted) return; __shopBackGuard(); });
 window.addEventListener('popstate', __shopBackGuard);
 var savedScroll = parseInt(localStorage.getItem(SCROLL_KEY) || '0', 10);
 if (savedScroll > 0) {
 setTimeout(function () { window.scrollTo(0, savedScroll); }, 100);
 }

 /* v333 清理：此处原有一整套【旧版下拉刷新】实现，主体是 if (false) { touchStartY = ... }
 —— 永远不可达，却注册了 touchstart/touchmove/touchend 三个全局监听（每次手指移动都空跑一遍），
 并重复 var touchStartY 覆盖上方手势用的起点值。项目真正生效的下拉刷新在上方（initPullRefresh 区域），
 这里整段删除，不影响任何功能。 */

 // ---------- R193 二⑤⑦ + R249（老板 09-23 13:05 定稿）：长按小菜单全站标准化（四类四项制） ----------
 // 长按资源卡片：复制标题 / 复制简介 / 分享资源 / 保存码图
 // 长按图片：查看大图 / 复制链接 / 保存图片 / 复制码图 / 分享资源 / 保存码图
 // 长按文字（简介/详情）：复制选中 / 复制全文 / 分享资源 / 保存码图
 /* v801：上面三行原写【存二维码】（3 字，§18.7t 不合规，且代码里早已没有这个键）——
    按各类菜单的实际末项改准：图片那行的存图项就是【保存图片】（v800 统一），
    资源卡/文字那两行的末项是【保存码图】（出分享海报的业务项，不是存图），各按各的写。 */
 (function () {
 /* v347：二维码/海报生成已上移到 ui-common.js 全站共享（window.__savePosterPng），此处不再重复实现 */

 function setup() {
 var cm = window.__ctxMenu; if (!cm) return;
 function __cp(text, msg) {
 if (window.__shareCopyText && window.__shareCopyText(text)) { showToast(msg, 'success'); var el = window.__ctxMenuLastHit; if (el && el.classList) { el.classList.add('copy-ok-text'); setTimeout(function(){ el.classList.remove('copy-ok-text'); }, 1500); } }
 else { showToast('复制失败', 'error'); }
 }
 // R257：__saveImage 已合并到 ui-common.js
 /* v760：复制二维码（把二维码图本身写进剪贴板）—— 图片菜单和收藏夹二维码菜单共用一份 */
 /* v784 修（老板实测：收藏二维码右键【复制码图】点了完全没反应，无 toast、剪贴板是空的）：
    根因有两条，一起治：
    ① 码图是 data: URL（canvas.toDataURL 出的），原实现直接 fetch(src) —— 而 _headers 的 CSP
       `connect-src 'self'` 把 data: 拦在门外，浏览器报
       【Fetch API cannot load data:image/png;base64,…】，Promise 直接 reject。
    ② 失败分支写的是 .catch(function () {}) —— 空吞，连一句提示都没有，用户看到的就是"死键"。
    修法：data: URL **不走网络**，就地解 base64 → Uint8Array → Blob → ClipboardItem；
    只有 http(s)/站内路径/blob: 才真的去 fetch。**所有**失败路径统一给 toast
    【复制失败，请长按保存】，绝不再静默。 */
 function __copyQr(src) {
 var __qrFail = function () {
 try { if (window.showToast) window.showToast('复制失败，请长按保存', 'error'); } catch (eF) { if (window.__silent) window.__silent(eF); }
 };
 var __qrOk = function () {
 try { if (window.showToast) window.showToast('二维码已复制', 'success'); } catch (eS) { if (window.__silent) window.__silent(eS); }
 };
 /* 真正写剪贴板：不支持 ClipboardItem 也算失败（不能静默） */
 function __qrWrite(bl) {
 try {
 if (!(navigator.clipboard && window.ClipboardItem && navigator.clipboard.write)) { __qrFail(); return; }
 var o = {}; o[(bl && bl.type) || 'image/png'] = bl;
 navigator.clipboard.write([new ClipboardItem(o)]).then(__qrOk, __qrFail);
 } catch (eW) { __qrFail(); }
 }
 try {
 var s = String(src || '');
 if (!s) { __qrFail(); return; }
 /* ① data: URL —— 本地解码，不碰 fetch（CSP connect-src 'self' 只放行同源） */
 if (/^data:/i.test(s)) {
 var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/i.exec(s);
 if (!m) { __qrFail(); return; }
 var mime = String(m[1] || '').toLowerCase() || 'image/png';
 var raw = String(m[3] || '');
 var bin = '';
 if (m[2]) {
 /* base64：去掉换行/空白再 atob */
 try { bin = atob(raw.replace(/\s+/g, '')); } catch (eB64) { __qrFail(); return; }
 } else {
 /* 罕见：非 base64 的 data URL（percent-encoded） */
 try { bin = decodeURIComponent(raw); } catch (ePc) { bin = raw; }
 }
 if (!bin) { __qrFail(); return; }
 var u8 = new Uint8Array(bin.length);
 for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i) & 0xFF;
 __qrWrite(new Blob([u8], { type: mime }));
 return;
 }
 /* ② 网络图 / 站内图 / blob: —— 才能走 fetch；失败也要有话说 */
 if (/^https?:\/\//i.test(s) || s.charAt(0) === '/' || /^blob:/i.test(s)) {
 fetch(s, { credentials: 'omit' }).then(function (r) {
 if (!r || !r.ok) throw new Error('http ' + (r && r.status));
 return r.blob();
 }).then(__qrWrite, __qrFail);
 return;
 }
 /* ③ 其它协议（如 file:）→ 直接告知失败，别静默 */
 __qrFail();
 } catch (e) { __qrFail(); }
 }
 function __shareProdFn(p) {
 return function () {
 var url = window.location.origin + window.location.pathname + '?pid=' + p.id;
 if (window.showShareLinkModal) window.showShareLinkModal('分享资源链接', url, (p.title || '') + '，资源链接已复制'); // R251：新标题+带资源名灰字
 else __cp(url, window.T('copied'));
 };
 }
 /* v760（老板第 3 条第 4 项）：底部文案按场景传 —— 资源场景固定【查看资源】 */
 function __saveQrFn(p) {
 return function () { if (window.__savePosterPng) window.__savePosterPng(p.id, null, p.title, '长按图片识别，查看资源'); };
 }
 /* v800：原先这里有一个本地 __isQr(img)（转调公共判据 window.__isQrImg），
    只被 imgItems 里「二维码叫【存二维码】/ 普通图叫【保存图片】」那一处分叉用到。
    现在文案统一成 4 字【保存图片】，分叉没了 → 这层包装也一并删掉，避免留一个 0 调用方的死函数。
    公共判据 window.__isQrImg（ui-common.js 挂牌）本身没动，前台别处照常用。 */
 /* 同一份菜单里不出现两个同名项（防将来补项撞名） */
 function __dedupe(items) {
 var seen = {}, out = [];
 for (var i = 0; i < items.length; i++) {
 if (seen[items[i].label]) continue;
 seen[items[i].label] = 1; out.push(items[i]);
 }
 return out;
 }
 function imgItems(img, p) {
 var src = img.currentSrc || img.src || '';
 if (!src) return [];
 /* v757：老板【图片也要能右键，功能全一点】—— 从 2~4 项扩到 7 项 */
 /* v800（老板：删掉与系统无关的菜单项 —— 与 ui-common.js 兜底图片分支同口径）：
    本处原有【新窗口开】【复制图片】【搜索此图】三项，已整段删除：
    · 新窗口开 —— "在新标签页打开这个图片地址"是浏览器原生能力（拖拽 / F12 / 右键菜单自带），菜单里多余；
    · 复制图片 —— 与【保存图片】重复，且跨域图 fetch 必失败、原来失败零回执（点了像没反应），
                  正是 ui-common 那份删掉它的同一条理由；
    · 搜索此图 —— 跳 Google Lens 外站，跟本系统无关。
    删完普通图没有"存图"入口了，所以【保存图片】必须留着（见下方实现说明）。
    保留不动：【复制码图】【保存码图】【分享资源】—— 码图/分享属业务项。
    （【保存码图】的名字与实际行为对调是遗留问题，老板另项处理，这里不顺手改名。） */
 var items = [
 { label: '查看大图', fn: function () { window.openLightbox(src); } },
 { label: '复制链接', fn: function () { __cp(src, '图片地址已复制'); } },
 /* v800（老板：文案必须是【保存图片】4 字）：原为 `isQr ? '存二维码' : '保存图片'`——
    ① 【存二维码】只有 3 字，违反 §18.7t「右键 label 必须严格 4 个汉字」；
    ② 同一份菜单里已有业务项【保存码图】，两个都带"码"字反而分不清"存的是这张图还是分享海报"。
    动作本身仍是"把当前这张图存下来"，所以文案如实收成 4 字【保存图片】，不再按二维码分叉。
    实现复用公共存图 window.__saveImage（ui-common.js:624，与后台资源行、兜底图片菜单同一个函数，
    不另写第二份 <a download>）。它内部三条校验：!r.ok / content-type 必须 image/* / blob.size 为 0
    → 一律 toast「图片已失效，保存失败」，**失败不静默**（这正是删掉【复制图片】的原因）。 */
 { label: '保存图片', fn: function () {
 if (typeof window.__saveImage === 'function') { window.__saveImage(src); return; }
 if (window.showToast) window.showToast('图片保存失败', 'error');
 } },
 /* v758（老板第 5 条：【复二维码】就是复制二维码，不一定都要下载）；v760：抽成 __copyQr 共用 */
 { label: '复制码图', fn: function () { __copyQr(src); } }
 ];
 if (p) {
 items.push({ label: '分享资源', fn: __shareProdFn(p) });
 items.push({ label: '保存码图', fn: __saveQrFn(p) });
 }
 /* 保底去重（同一份菜单里不出现两个同名项）。v800 后各项 label 已互不相同，
    这层留着防将来有人补项时又撞名。 */
 return __dedupe(items);
 }
 function textItems(el, p) {
 var full = String(el.innerText || '').trim();
 var items = [{ label: '复制选中', fn: function () {
 var sel = '';
 try { sel = String(window.getSelection ? window.getSelection() : ''); } catch (e) { if (window.__silent) window.__silent(e); }
 if (sel) __cp(sel, '选中内容已复制');
 else showToast('请先选中文字', 'info');
 } }];
 if (full) items.push({ label: '复制全文', fn: function () { __cp(full, '内容已复制'); } });
 if (p) {
 items.push({ label: '分享资源', fn: __shareProdFn(p) });
 items.push({ label: '保存码图', fn: __saveQrFn(p) });
 }
 return items;
 }
 // 1. 资源卡片（现行项以 §18.7o 为准；v800 后末段：复制标题 / 复制链接 / 复制分享 / 复制全文 / 分享资源 / 保存码图）
 /* v757 修（真 bug）：原来绑在 productGrid 元素上 —— 列表重渲染时该元素被替换，
    监听就跟着丢了，表现是"收藏几张之后产品卡右键只剩兜底菜单"。
    改绑 document：元素怎么重建，委托监听都还在。 */
 cm.bind(document, '#productGrid .product-card:not(.card-skeleton)', function (card) {
 var pid = Number(card.getAttribute('data-pid') || 0);
 var p = (DATA.products || []).find(function (x) { return Number(x.id) === pid; });
 if (!p) return [];
 /* v758（老板第 5 条）：①【收藏资源】→【收藏资源】（术语严谨）；
    ② 新增【移动收藏】——弹选目标夹，一键挪过去；
    ③ 删【复制简介】【复制价格】——这些是"简单的活"，用户明确说不要。 */
 var items = [];
 items.push({ label: '查看详情', fn: function () { card.click(); } });
 /* v779：条件项【查看对比】按 18.7o 定稿顺序挪到末尾（紧跟【加入对比】，攒够 2 个才出现）。
    原来放在【查看详情】后面，与 18.7o 表里的位置不一致；菜单现在最高 720px，末尾也不会被裁。 */
 /* v770（老板派单）：按【①查看→②主操作→③复制分享→④整理→⑤危险】重排，
    组间补分隔线；新增【加入对比 / 查看对比 / 复制全文】三处（标签严格 4 字）。 */
 items.push({ sep: true });
 items.push({ label: window.__favHas && window.__favHas(p.id) ? '取消收藏' : '收藏资源', fn: function () {
 try { var has = window.__favHas ? window.__favHas(p.id) : false; window.__favToggle(p.id, p); if (showToast) showToast(has ? '已取消收藏' : '已收藏', 'success'); } catch (e) {} /* v762 顺手修：补传产品快照，否则收藏记录里只有 id，标题/价格是空的（导出清单会变成【1.   ¥0】） */
 } });
 if (window.__favHas && window.__favHas(p.id)) {
 /* v764（老板：【移动收藏是在选项**右侧**新显示列表，不是在下方】）：
    改成 children → 鼠标移上去/点击，右侧弹出夹名子菜单。 */
 var _mvBoxes = window.__favBoxes ? window.__favBoxes() : [];
 var _mvCur = window.__favCurrentBoxId ? window.__favCurrentBoxId() : '';
 var _mvKids = [];
 _mvBoxes.forEach(function (b) {
 if (!b || b.id === _mvCur) return;
 _mvKids.push({
 label: String(b.name || '未命名').slice(0, 12),
 meta: String((b.items || []).length),
 fn: function () {
 var ok = window.__favMoveItem(p.id, b.id);
 if (window.showToast) window.showToast(ok ? ('已移到【' + b.name + '】') : '移动失败', ok ? 'success' : 'info');
 if (window.__renderFavModal) window.__renderFavModal();
 }
 });
 });
 items.push({
 label: '移动收藏',
 children: _mvKids.length ? _mvKids : [{ label: '暂无别夹', disabled: true }]
 });
 }
 /* v770（老板派单）：组序定为 ①查看 → ②主操作 → ③复制分享 → ④整理 → ⑤危险。
    【批量选择 / 找相似的 / 加入对比】属工具（整理组），因此挪到复制组之后；
    新增【加入对比】（跟在【找相似的】后面）与条件项【查看对比】（对比列表满 2 个才出）。 */
 items.push({ sep: true });
 items.push({ label: '复制标题', fn: function () { __cp(p.title || '', '标题已复制'); } });
 items.push({ label: '复制链接', fn: function () { __cp(location.origin + '/shop?pid=' + p.id, '链接已复制'); } });
 items.push({ label: '复制分享', fn: function () {
 if (window.__ctxCopyText) window.__ctxCopyText('【' + String(p.title || '') + '】' + String.fromCharCode(10) + 'https://wnzyq.pages.dev/shop?pid=' + p.id, '分享文案已复制');
 } });
 /* v770 A②：复制全文——标题 / 价格 / 简介 / 链接 四行，直接粘到微信里就是完整一条 */
 items.push({ label: '复制全文', fn: function () { if (window.__ctxCopyFull) window.__ctxCopyFull(p); } });
 items.push({ label: '分享资源', fn: __shareProdFn(p) });
 items.push({ label: '保存码图', fn: __saveQrFn(p) });
 items.push({ sep: true });
 items.push({ label: '批量选择', fn: function () { if (window.__batchEnter) window.__batchEnter(card); } });
 items.push({ label: '找相似的', fn: function () { if (window.__findSimilar) window.__findSimilar(p); } });
 /* v770 A①：加入对比（最多 3 个，存 sessionStorage wnzyq_cmp） */
 items.push({ label: '加入对比', fn: function () { if (window.__ctxCmpAdd) window.__ctxCmpAdd(p); } });
 /* v779：条件项【查看对比】——18.7o 定稿顺序里它压在最后（攒够 2 个才出） */
 if ((window.__ctxCmpCount ? window.__ctxCmpCount() : 0) >= 2) items.push({ label: '查看对比', fn: function () { if (window.__ctxCmpShow) window.__ctxCmpShow(); } });
 return items;
 });
// 2. 图片：详情弹窗内所有图（封面/变体图/富文本插图）
/* v779（老板：右键很多失效或和功能实际不符）：原来这里还绑了 `productGrid img.card-img`，
   结果是**卡片最大的一块面积（封面图）一右键就跳成图片菜单**（查看大图/复制图片…），
   资源卡那 15 项（查看详情 / 收藏资源 / 移动收藏 / 复制标题 / … / 保存码图）在封面上全拿不到——
   用户看到的就是"资源卡的右键功能全没了"。
   18.7o 定稿【前台·资源卡】就是那 15 项，R252 当初要的【分享资源 / 存二维码】卡片菜单本来就有，
   所以封面交回卡片处理（.product-card 那个 bind 用 closest 兜住卡内任意子元素），
   图片工具留在详情弹窗里（下一行的 bind 未动）。 */
cm.bind(modalMask, 'img', function (img) { return imgItems(img, currentProduct); });
 /* v760（老板第 3 条）：收藏夹二维码（分享窗 / 收藏二维码弹窗）长按或右键——【存二维码】也走
    统一海报模板，底部文案换成【长按图片识别，查看收藏夹】。原来这里只有裸图下载，等于同一功能两种产物。
    img 上的 data-fav-link 是出图时写进去的那条分享链接（见 paint / __favQrShow）。 */
 cm.bind(document, '.fav-qr-img', function (img) {
 var src = img.currentSrc || img.src || '';
 if (!src) return [];
 var link = img.getAttribute('data-fav-link') || '';
 return [
 { label: '保存码图', fn: function () {
 if (!link || !window.__savePosterForFav) { window.__saveImage(src); return; }
 var box = null;
 try { box = window.__favCurrentBox ? window.__favCurrentBox() : null; } catch (e) { if (window.__silent) window.__silent(e); }
 window.__savePosterForFav(link, null, box ? box.name : '');
 } },
 { label: '复制码图', fn: function () { __copyQr(src); } },
 /* v793（规范 18.7o 兜底·二维码定稿：保存码图 ／ 复制码图 ／ 复制链接 ／ 查看大图）：
    收藏码图天然带链接（data-fav-link 是出图时写进去的分享地址），补上"复制它指向的链接"。
    没有链接就如实回执，不复制 data: 那串 base64。
    v793b：这里的 cp 属于【另一个 IIFE】，本层拿不到（QA 抓到 ReferenceError: cp is not defined，
    被 ctx-menu 的 try/catch 吞掉 → 点了完全没反应）。改走 window.__ctxCopy（延迟到点击时才取，
    那时 7703 那层 IIFE 早已执行完）；出口异常缺失时给回执，不许再静默。 */
 { label: '复制链接', fn: function () {
 if (!link) { if (window.showToast) window.showToast('这张码图没有链接', 'info'); return; }
 if (window.__ctxCopy) window.__ctxCopy(link, '链接已复制');
 else if (window.showToast) window.showToast('复制失败，请手动复制', 'error');
 } },
 { label: '查看大图', fn: function () {
 /* v796 修【幻影全局】：原来的 else if (window.__openLightbox) 分支全仓 0 处定义（无任何赋值），
    恒假、纯噪音，已删。现在只保留真名 window.openLightbox（ui-common.js 挂牌）→ 最后兜底新开标签。 */
 if (window.openLightbox) window.openLightbox(src);
 else window.open(src, '_blank');
 } }
 ];
 });
 // 3. 文字（简介/详情弹窗正文）：复制选中 / 复制全文 / 分享资源 / 保存码图
 // 卡片上的标题/简介不再单独绑文字菜单——卡片菜单已含【复制标题/复制简介】，避免同一按点两个菜单打架；
 // 【长按文字】指详情弹窗内的简介/详情正文（排除按钮输入等控件）
 cm.bind(modalMask, '.modal-wrap', function (el, e) {
 if (e && e.target && e.target.closest && e.target.closest('button, input, textarea, a, select, img, video')) return [];
 return textItems(el, currentProduct);
 });
 }
 /* 双保险：若组件尚未就绪（脚本顺序异常），DOMContentLoaded 再试一次 */
 if (window.__ctxMenu) setup(); else window.addEventListener('DOMContentLoaded', setup);
 })();

 // 统一绑定：区域内所有图片/视频点击放大（富文本描述/类型描述/专属内容等复用）


 // ---------- 初始化 ----------
 renderShopInfo();
 updateTopbarHeight();
 initData();

 // v294（用户 10-04 02:14）：213 广播通知其他标签页客服链接已更新
 window.addEventListener('storage', function (e) {
 if (e.key === 'wnzyq_kf_url_updated') {
 // 重新拉取 settings 更新客服链接
 __dedupFetch('/api/settings?_t=' + Date.now())
 .then(function (r) { return r.ok ? r.json() : null; })
 .then(function (res) {
 if (res && res.settings) { /* v802 条 A：原来卡在 res.settings.contact_url !== undefined（等于"必须带这个键才处理"），
   与另外两个入口口径不一致；现在统一交给 pickContactUrl 判断键在不在 */
 window._globalContact = pickContactUrl(res.settings);
 window.__contactSub = pickContactSub(res.settings); /* v807：副标题跟着广播立刻同步 */
 window.__contactQr = res.settings.contact_qr || ''; window.__groupQr = res.settings.group_qr || ''; window.__gzhQr = res.settings.gzh_qr || ''; /* v383：后台改了立即同步 */
 if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
 __refreshContactBtnIfOpen(); /* v807：原来这里无条件 updateContactBtn()，改成只在这颗键真可能被看见（弹窗开着）时重算 */
 }
 }).catch(function () {});
 }
 });

 // 视图切换（网格/列表）；R211 二批（用户 09-20 老板点名）：FLIP 平滑飞位——按钮点击路径走 FlipAnimator，
 // 卡片从旧位置飞到新位置；初始化恢复视图不触发动画；FLIP 不可用/系统减少动效时回退原容器切换动画
 var currentView = localStorage.getItem('wnzyq_shop_view') || 'list';
 // R277：首帧即给骨架屏容器加正确模式类，避免静态骨架形状与当前模式不符（R255 静态骨架存在时 renderSkeleton 不执行）
 var _grid = document.getElementById('productGrid');
 if (_grid) _grid.classList.toggle('list-view', currentView === 'list');
 var __shopFlipper = null;

 function setShopView(view) {
 currentView = view;
 localStorage.setItem('wnzyq_shop_view', view);
 var grid = document.getElementById('productGrid');
 var gridBtn = document.getElementById('viewGridBtn');
 var listBtn = document.getElementById('viewListBtn');
 if (view === 'list') {
 grid.classList.add('list-view');
 triggerViewAnim(grid);
 gridBtn.classList.remove('active');
 listBtn.classList.add('active');
 } else {
 grid.classList.remove('list-view');
 triggerViewAnim(grid);
 gridBtn.classList.add('active');
 listBtn.classList.remove('active');
 }
 // R273：切换视图时若骨架在显示中，同步重绘为新模式骨架
 var hasSkel = grid.querySelectorAll('.card-skeleton').length > 0;
 if (hasSkel) renderSkeleton();
 /* v721：切回网格要重新量（列表态量不出图高；FLIP 动画期量到的是中间值，走补量队列） */
 __ncSyncLater(grid);
 }

 // R257：flipSetShopView 已合并到 ui-common.js flipViewSwitch，薄封装调用
 function flipSetShopView(view) {
 window.flipViewSwitch('productGrid', view, {
 btnA: 'viewListBtn', btnB: 'viewGridBtn', // v325：解除交叉——btnA 配 viewA（list）自然配对
 flipperKey: '__shopFlipper',
 viewClass: 'list-view', viewA: 'list',
 storageKey: 'wnzyq_shop_view',
 fallbackFn: setShopView,
 triggerAnim: triggerViewAnim,
 onChange: function (v) {
 currentView = v;
 // R273：FLIP 切换后若骨架仍在，同步重绘
 var hasSkel = productGrid.querySelectorAll('.card-skeleton').length > 0;
 if (hasSkel) renderSkeleton();
 /* v721：FLIP 走的是公共层改类名，动画结束后补量（见 __ncSyncLater） */
 __ncSyncLater(productGrid);
 }
 });
 }

 document.getElementById('viewGridBtn').addEventListener('click', function () { flipSetShopView('grid'); });
 document.getElementById('viewListBtn').addEventListener('click', function () { flipSetShopView('list'); });
 setShopView(currentView); // 初始化：恢复上次视图（不走 FLIP，页面加载不播飞位动画）

 // 强制确保页面可见（防止动画异常导致body opacity为0）
 setTimeout(function () { document.body.style.opacity = '1'; }, 500);

 // ---- 图片/视频放大查看器（点击放大、双指缩放） ----
 // 图片/视频放大查看器已由上方 openLightbox/bindLightbox 统一提供（动态创建），此处无重复实现

 // 弹窗内图片/视频点击放大已由上方 bindLightbox 统一绑定

/* ===== v762（老板派单）前台右键五项高级功能 =====
   ① 资源卡【批量选择】 ② 资源卡【找相似的】 ③ 收藏夹【导出清单】
   ④ 资源卡【复制分享】 ⑤ 收藏卡【看原资源】
   一律复用 window.__ctxMenu / 既有 toast / 既有收藏数据层，不新建组件；
   每个右键选项严格 4 个汉字。
   所有新函数挂到 window（__batchEnter / __findSimilar / __favExportBox / __ctxShowOriginal /
   __ctxCopyText），因为三处右键菜单注册在上方各自的闭包里，只能按名字回取。 */
(function () {
  var grid = document.getElementById('productGrid');
  if (!grid) return;

  /* ---------- v770：给文件后部那段右键实现（另一个作用域）开三个桥 ----------
     后部那段拿不到本闭包里的 DATA / currentPage / renderProducts，但新功能确实要用
     【分类名】【资源条数】【重新渲染】【收藏分享码】这几样。与其在后部重写一份，
     不如在这里按名暴露取值函数（getter 形式，永远是当前值，不会拿到旧快照）。 */
  window.__shopProducts = function () { return (DATA && DATA.products) || []; };
  window.__shopCategories = function () { return (DATA && DATA.categories) || []; };
  window.__shopRerender = function () { currentPage = 1; renderProducts(); };
  window.__favPostShareFn = __favPostShare;

  /* ---------- 公共①：复制到剪贴板（navigator.clipboard → execCommand 兜底） ---------- */
  window.__ctxCopyText = function (text, okMsg) {
    var t = String(text == null ? '' : text);
    if (!t) return;
    var msg = okMsg || '已复制';
    var ok = function () { if (window.showToast) window.showToast(msg, 'success'); };
    var fail = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        try { ta.setSelectionRange(0, t.length); } catch (eS) {}
        var done = document.execCommand('copy');
        document.body.removeChild(ta);
        if (done) ok();
        else if (window.showToast) window.showToast('复制失败', 'error');
      } catch (e) {
        if (window.showToast) window.showToast('复制失败', 'error');
      }
    };
    try {
      /* 非 https / 无手势上下文时 clipboard 会 reject，此时落回 execCommand */
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(ok, fail);
      } else {
        fail();
      }
    } catch (e0) { fail(); }
  };

  /* ---------- 公共②：卡片取值工具 ---------- */
  function cardOf(node) {
    try { return node && node.closest ? node.closest('.product-card') : null; } catch (e) { return null; }
  }
  /* 勾选框必须挂在 .card-shell 上：.product-card 本身是 overflow:hidden 的 flex 容器，
     往里塞子节点会把图/文顶歪；.card-shell 也是 position:relative，正好做定位父级。 */
  function slotOf(card) {
    try { return (card.closest && card.closest('.card-shell')) || card; } catch (e) { return card; }
  }
  function pidOf(card) { return String(Number((card && card.getAttribute('data-pid')) || 0)); }
  function productOf(pid) {
    var list = DATA.products || [];
    for (var i = 0; i < list.length; i++) { if (Number(list[i].id) === Number(pid)) return list[i]; }
    return null;
  }
  function ymd(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return String(d.getFullYear()) + (m < 10 ? '0' + m : String(m)) + (day < 10 ? '0' + day : String(day));
  }

  /* ================= ① 批量选择 ================= */
  var batch = window.__batch = { on: false, sel: {} };
  var barEl = null;
  var mo = null;

  function selCount() { var n = 0; for (var k in batch.sel) { if (batch.sel[k]) n++; } return n; }

  function syncBar() {
    if (!barEl) return;
    var n = barEl.querySelector('.batch-num');
    if (n) n.textContent = '已选 ' + selCount();
  }

  /* v764（老板第 ⑤ 条：批量移动）：选中多个 → 一键移到某个收藏夹。
     没收藏的先收藏再移，保证"选中的都在目标夹里"。移完自动退出批量态。 */
  function batchMove(btn) {
    var ids = Object.keys(batch.sel || {}).map(Number).filter(function (x) { return x > 0; });
    if (!ids.length) { if (window.showToast) window.showToast('请先选择资源', 'info'); return; }
    var boxes = window.__favBoxes ? window.__favBoxes() : [];
    var cur = window.__favCurrentBoxId ? window.__favCurrentBoxId() : '';
    var kids = [];
    boxes.forEach(function (b) {
      if (!b || b.id === cur) return;
      kids.push({
        label: String(b.name || '未命名').slice(0, 12),
        meta: String((b.items || []).length),
        fn: function () {
          var okN = 0;
          ids.forEach(function (id) {
            try {
              if (window.__favHas && !window.__favHas(id)) { if (window.__favToggle) window.__favToggle(id); }
              if (window.__favMoveItem && window.__favMoveItem(id, b.id)) okN++;
            } catch (e) {}
          });
          if (window.showToast) window.showToast('已移到【' + b.name + '】共 ' + okN + ' 个', okN ? 'success' : 'info');
          if (window.__renderFavModal) window.__renderFavModal();
          if (typeof batchExit === 'function') batchExit();
        }
      });
    });
    var r = btn ? btn.getBoundingClientRect() : { left: 200, top: 200, bottom: 240 };
    window.__ctxMenu.show(Math.round(r.left), Math.round(r.bottom + 4), [
      { label: '批量移到', children: kids.length ? kids : [{ label: '暂无别夹', disabled: true }] }
    ]);
  }

  function batchFav() {
    var ids = [];
    for (var k in batch.sel) { if (batch.sel[k]) ids.push(Number(k)); }
    if (!ids.length) { if (window.showToast) window.showToast('请先选择资源', 'info'); return; }
    var added = 0;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (window.__favHas && window.__favHas(id)) continue;
      var snap = productOf(id) || { id: id, title: '', price: 0, cid: 0, img: '' };
      var r = null;
      try { if (window.__favToggle) r = window.__favToggle(id, snap); } catch (e) { r = null; }
      if (r === true) added++;
    }
    if (window.__favAfterToggle) { try { window.__favAfterToggle(); } catch (e2) {} }
    if (window.showToast) window.showToast(added ? ('已收藏 ' + added + ' 个') : '这些已在收藏夹', added ? 'success' : 'info');
    batchExit();
  }

  /* 【批量取消】= 把选中的这几条从收藏里摘掉（与【批量收藏】成对，不是"清空选择"——
     清空选择由再次点卡片自己完成，退出由【完成】或 Esc 负责）。 */
  function batchUnfav() {
    var ids = [];
    for (var k in batch.sel) { if (batch.sel[k]) ids.push(Number(k)); }
    if (!ids.length) { if (window.showToast) window.showToast('请先选择资源', 'info'); return; }
    var removed = 0;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (window.__favHas && !window.__favHas(id)) continue; /* 没收藏的跳过，不误删 */
      var r = null;
      try { if (window.__favToggle) r = window.__favToggle(id); } catch (e) { r = null; }
      if (r === false) removed++;
    }
    if (window.__favAfterToggle) { try { window.__favAfterToggle(); } catch (e2) {} }
    if (window.showToast) window.showToast(removed ? ('已取消 ' + removed + ' 个') : '这些不在收藏夹里', removed ? 'success' : 'info');
    batchExit();
  }

  function buildBar() {
    if (barEl) return barEl;
    barEl = document.createElement('div');
    barEl.id = 'batchBar';
    barEl.className = 'batch-bar';
    barEl.setAttribute('role', 'toolbar');
    barEl.setAttribute('aria-label', '批量操作');
    barEl.innerHTML = '<span class="batch-num">已选 0</span>'
      + '<button type="button" class="batch-btn" data-act="fav">批量收藏</button>'
      + '<button type="button" class="batch-btn is-ghost" data-act="move">批量移到</button>'
      + '<button type="button" class="batch-btn is-ghost" data-act="unfav">批量取消</button>';
    /* v783（老板：【批量选项出来怎么有一个"完成"按键，这个没必要啊，去掉吧】）：
       【完成】键已删。退出批量态的三条路都还在：
         · 任一批量动作做完（批量收藏/批量移到/批量取消 结尾都走 batchExit）
         · 点卡片之间的空白（见下面 grid 的 click 捕获）
         · 按 Esc（见文件尾部 keydown 捕获） */
    barEl.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.batch-btn') : null;
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'fav') batchFav();
      else if (act === 'move') batchMove(b);
      else if (act === 'unfav') batchUnfav();
    });
    /* v762：条子插在列表**上面**（不是浮在分类条上）——固定定位会压住分类胶囊与排序键，
       实测很难看也很难点；走文档流 + sticky，既有位置又不挡任何东西。 */
    if (grid.parentNode) grid.parentNode.insertBefore(barEl, grid);
    else document.body.appendChild(barEl);
    return barEl;
  }

  function paintBatch() {
    var cards = grid.querySelectorAll('.product-card');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c.classList || c.classList.contains('card-skeleton')) continue;
      var pid = pidOf(c);
      if (!pid || pid === '0') continue;
      var slot = slotOf(c);
      var tick = slot.querySelector ? slot.querySelector('.batch-tick') : null;
      if (!tick) {
        tick = document.createElement('span');
        tick.className = 'batch-tick';
        tick.setAttribute('aria-hidden', 'true');
        slot.appendChild(tick);
      }
      if (batch.sel[pid]) { c.classList.add('is-sel'); tick.classList.add('on'); }
      else { c.classList.remove('is-sel'); tick.classList.remove('on'); }
    }
    syncBar();
  }

  /* 列表重渲染（切页/静默刷新）后自动补勾选框，选中态按 id 保留 */
  function watchGrid() {
    if (mo || !window.MutationObserver) return;
    mo = new MutationObserver(function () { if (batch.on) paintBatch(); });
    try { mo.observe(grid, { childList: true }); } catch (e) { mo = null; }
  }

  window.__batchEnter = function (seedCard) {
    if (batch.on) {
      if (seedCard && pidOf(seedCard) !== '0') { batch.sel[pidOf(seedCard)] = 1; paintBatch(); }
      return;
    }
    batch.on = true;
    batch.sel = {};
    grid.classList.add('is-batch');
    document.body.classList.add('is-batch-mode');
    if (seedCard && pidOf(seedCard) !== '0') batch.sel[pidOf(seedCard)] = 1; /* 右键点谁就先勾谁 */
    buildBar();
    paintBatch();
    watchGrid();
  };

  function batchExit() {
    if (!batch.on) return;
    batch.on = false;
    batch.sel = {};
    grid.classList.remove('is-batch');
    document.body.classList.remove('is-batch-mode');
    var cards = grid.querySelectorAll('.product-card');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].classList) cards[i].classList.remove('is-sel');
      var slot = slotOf(cards[i]);
      var tick = slot.querySelector ? slot.querySelector('.batch-tick') : null;
      if (tick && tick.parentNode) tick.parentNode.removeChild(tick);
    }
    if (barEl && barEl.parentNode) barEl.parentNode.removeChild(barEl);
    barEl = null;
    if (mo) { try { mo.disconnect(); } catch (e) {} mo = null; }
  }

  /* 批量态：点卡片 = 切换选中。捕获阶段先拦，卡片自己那条【打开详情】根本收不到事件 */
  grid.addEventListener('click', function (e) {
    if (!batch.on) return;
    var card = cardOf(e.target);
    if (!card) {
      /* v783：【完成】键已删，这里是【点空白退出】那条路——点在卡片之间的空白处 = 退出批量态。
         只认网格内部的空白，页面其它可点区域（分类/排序/搜索/顶栏）照旧干自己的事。 */
      batchExit();
      return;
    }
    if (card.classList && card.classList.contains('card-skeleton')) return;
    e.preventDefault();
    e.stopPropagation();
    var pid = pidOf(card);
    if (!pid || pid === '0') return;
    if (batch.sel[pid]) delete batch.sel[pid]; else batch.sel[pid] = 1;
    paintBatch();
  }, true);

  /* 键盘同理：Enter/Space 不能顺手把详情弹窗打开 */
  grid.addEventListener('keydown', function (e) {
    if (!batch.on) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var card = cardOf(e.target);
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    if (card.click) card.click();
  }, true);

  /* ================= ② 找相似的 ================= */
  var simBarEl = null;

  function buildSimBar() {
    if (simBarEl) return simBarEl;
    simBarEl = document.createElement('div');
    simBarEl.id = 'simBar';
    simBarEl.className = 'batch-bar sim-bar';
    simBarEl.setAttribute('role', 'toolbar');
    simBarEl.setAttribute('aria-label', '相似筛选');
    simBarEl.innerHTML = '<span class="batch-num">相似筛选</span>'
      + '<button type="button" class="batch-btn is-ghost" data-act="clear">清除筛选</button>';
    simBarEl.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.batch-btn') : null;
      if (b && b.getAttribute('data-act') === 'clear') simClear();
    });
    if (grid.parentNode) grid.parentNode.insertBefore(simBarEl, grid);
    else document.body.appendChild(simBarEl);
    return simBarEl;
  }

  function syncSimBar() {
    if (!window.__simList || !window.__simList.length) {
      if (simBarEl && simBarEl.parentNode) simBarEl.parentNode.removeChild(simBarEl);
      simBarEl = null;
      return;
    }
    buildSimBar();
    var n = simBarEl.querySelector('.batch-num');
    if (n) n.textContent = '相似筛选 ' + window.__simList.length;
  }

  function simClear() {
    if (!window.__simList) return false;
    window.__simList = null;
    window.__simLabel = '';
    currentPage = 1;
    syncSimBar();
    renderProducts();
    return true;
  }
  window.__simClear = simClear;

  window.__findSimilar = function (p) {
    if (!p) return;
    var price = Number(p.price || 0);
    var lo = price * 0.7, hi = price * 1.3;
    /* page_size=0 = 全量（与排序档同一个口径），brief=1 只取列表字段，纯读不写 */
    var url = '/api/products?page=1&page_size=0&brief=1';
    var req;
    try {
      req = window.__dedupFetch
        ? window.__dedupFetch(url, { cache: 'no-cache', credentials: 'include' })
        : fetch(url, { cache: 'no-cache', credentials: 'include' });
    } catch (e) { req = fetch(url); }
    if (window.showToast) window.showToast('正在找相似资源', 'info');
    req.then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) {
      var pool = (j && j.list) || [];
      var out = [];       /* 同分类 + 价格 ±30% */
      var sameCat = [];   /* 同分类（价格不限）——小站兜底 */
      for (var i = 0; i < pool.length; i++) {
        var x = pool[i];
        if (!x) continue;
        if (Number(x.id) === Number(p.id)) continue;                     /* 不含自己 */
        if (Number(x.cid) !== Number(p.cid)) continue;                   /* 同分类 */
        if (x.is_online !== true && x.is_online !== 1) continue;
        if (x.is_hidden === true || x.is_hidden === 1) continue;
        sameCat.push(x);
        var pr = Number(x.price || 0);
        if (price > 0) { if (pr < lo || pr > hi) continue; }             /* 价格 ±30% */
        else if (pr !== 0) continue;                                     /* 0 元的只配 0 元的 */
        out.push(x);
      }
      /* 小店常见情况：同分类下就两三条、价格又都差得远，按 ±30% 会一条不剩。
         此时退一级到【同分类（价格不限）】，仍算相似，总比给用户一个空结果好。 */
      if (!out.length) out = sameCat;
      /* 价格越接近排越前，帮助肉眼挑替代品 */
      out.sort(function (a, b) {
        return Math.abs(Number(a.price || 0) - price) - Math.abs(Number(b.price || 0) - price);
      });
      if (!out.length) {
        if (window.showToast) window.showToast('没有相似资源', 'info');
        return;
      }
      window.__simList = out;
      window.__simLabel = String(p.title || '');
      currentPage = 1;
      syncSimBar();
      renderProducts();
      if (window.showToast) window.showToast('已筛出 ' + out.length + ' 个相似资源', 'success');
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (eS) { window.scrollTo(0, 0); }
    }).catch(function () {
      if (window.showToast) window.showToast('网络没连上，稍后再试', 'error');
    });
  };

  /* 用户主动换筛选（点分类/输入搜索）→ 相似筛选自动退场，避免"点了分类却没反应" */
  document.addEventListener('click', function (e) {
    if (!window.__simList) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#simBar')) return;
    if (t.closest('.category-tag, .sub-category-tag')) simClear();
  }, true);
  if (searchInput) {
    searchInput.addEventListener('input', function () { if (window.__simList) simClear(); });
  }

  /* Esc：批量态先退，其次退相似筛选（模态弹窗的 Esc 照旧归 __modalKit） */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (batch.on) { batchExit(); return; }
    if (window.__simList) simClear();
  }, true);

  /* ================= ③ 收藏夹 → 导出清单 ================= */
  window.__favExportBox = function (boxId) {
    var box = window.__favBoxById ? window.__favBoxById(boxId) : null;
    if (!box) { if (window.showToast) window.showToast('收藏夹不见了', 'info'); return; }
    var items = (box.items || []).slice();
    if (!items.length) { if (window.showToast) window.showToast('该收藏夹暂无内容', 'info'); return; }
    /* 与收藏弹窗同序：最近收藏的在最前 */
    items.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
    var lines = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i] || {};
      /* 老收藏快照有【只有 id、标题价格是空】的历史数据（当年收藏时没带快照），
         导出不能因此吐一行【1.   ¥0】——先用在线资源补全，补不到再标明已下架。 */
      var title = String(it.title || '');
      var pr = Number(it.price || 0);
      if (!title) {
        var live = null;
        try { live = (typeof __favLiveOf === 'function') ? __favLiveOf(it.id) : null; } catch (eL) { live = null; }
        if (live) { title = String(live.title || ''); pr = Number(live.price || 0); }
      }
      if (!title) title = '（资源已下架）';
      lines.push((i + 1) + '. ' + title + '  ¥' + pr);
    }
    var text = lines.join('\r\n') + '\r\n';
    var safeName = String(box.name || '未命名').replace(/[\\\/:*?"<>|\r\n\t]/g, '').slice(0, 30) || '未命名';
    var fileName = '收藏夹-' + safeName + '-' + ymd() + '.txt';
    try {
      /* 带 BOM：老版记事本按 ANSI 猜编码时中文不乱码 */
      var blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e1) {}
        try { URL.revokeObjectURL(url); } catch (e2) {}
      }, 400);
      if (window.showToast) window.showToast('清单已导出（' + items.length + ' 条）', 'success');
    } catch (e) {
      if (window.showToast) window.showToast('导出失败，请换浏览器', 'error');
    }
  };

  /* ================= ⑤ 收藏卡 → 看原资源 ================= */
  window.__ctxShowOriginal = function (id, el) {
    var pid = Number(id || 0);
    /* 收藏卡上的资源 id 写在 data-pid（buildProductCard 的口径），不是 data-id；
       传进来的 id 为 0 时从卡上现取，别再退化成【找不到 = 已下架】。 */
    if (!pid && el && el.querySelector) {
      var n = el.querySelector('[data-pid]');
      if (n) pid = Number(n.getAttribute('data-pid') || 0);
    }
    try { if (window.closeFavModal) window.closeFavModal(); } catch (e0) {}
    /* 等收藏弹窗解锁 body 滚动再定位，否则 scrollIntoView 会被 overflow:hidden 吃掉 */
    setTimeout(function () {
      var target = null;
      var cards = grid.querySelectorAll('.product-card[data-pid]');
      for (var i = 0; i < cards.length; i++) {
        if (Number(cards[i].getAttribute('data-pid')) === pid) { target = cards[i]; break; }
      }
      if (!target) {
        if (window.showToast) window.showToast('这条资源已下架', 'info');
        return;
      }
      var unit = slotOf(target);
      try { unit.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      catch (e1) { try { unit.scrollIntoView(); } catch (e2) {} }
      target.classList.remove('flash-hit');
      void target.offsetWidth; /* 强制回流，连点两次也能重放描边动画 */
      target.classList.add('flash-hit');
      setTimeout(function () { target.classList.remove('flash-hit'); }, 2000);
    }, 90);
  };
})();

/* v336（条7）：变量圈屋——全文件包进一层“屋子”，不再有上万个变量裸露在最外层
 （以前浏览器还会把页面元素 id 自动变成同名的全局变量，存在撞车风险）。
 HTML 按钮的 onclick 里直接点名的函数，在屋子末尾统一“挂牌对外”，功能不变。 */
window.closeModal = typeof closeModal !== 'undefined' ? closeModal : window.closeModal;
window.closeShare = typeof closeShare !== 'undefined' ? closeShare : window.closeShare;
window.closeAnnModal = typeof closeAnnModal !== 'undefined' ? closeAnnModal : window.closeAnnModal;
window.showAnnDefault = typeof showAnnDefault !== 'undefined' ? showAnnDefault : window.showAnnDefault;
window.loadImg = typeof loadImg !== 'undefined' ? loadImg : window.loadImg;
window.__shopGetData = typeof DATA !== 'undefined' ? function () { return DATA; } : null; /* v387 H18：搜索联想读取已加载资源 */
/* v786 修【幻影全局·3】：__dedupFetch 定义在本文件 110 行（本 IIFE 内，局部），但 1388/1389、
   1498/1499、7241/7242 三个调用点按 window.__dedupFetch 拿 → 恒 undefined → 一律掉到 fetch() 兜底，
   绕过 WNApi 的超时/重试/去重（网络抖动时这三条链路行为与其他 22 处裸调用不一致）。挂牌即可。 */
window.__dedupFetch = typeof __dedupFetch !== 'undefined' ? __dedupFetch : window.__dedupFetch;
/* v786 修【幻影全局·4】：__favShareIdsReset 定义在本文件 4205 行（闭包），4247 那处按
   window.__favShareIdsReset() 调 → 空操作（点了「刷新二维码」收藏码图片不换）；4214/4263 裸调用正常。 */
window.__favShareIdsReset = typeof __favShareIdsReset !== 'undefined' ? __favShareIdsReset : window.__favShareIdsReset;
/* v786：挂牌自检 —— 谁忘了挂牌，这里会喊出来（只在 ?debug=1 时输出，生产默认静默） */
if (/[?&]debug=1/.test(location.search)) {
  var __needGlobals = ['__dedupFetch', '__favShareIdsReset', 'showToast', 'closeModal', '__shareToast', '__toastTop'];
  __needGlobals.forEach(function (k) {
    if (typeof window[k] !== 'function') console.error('[挂牌缺失] window.' + k);
  });
}
})();
/* v368 条11：分类栏全员参与滑动——栏内横滑=滚动标签；滚到头继续滑=切上/下一个分类（弹回自然）；二级栏同理 */
(function () {
 function bindBar(bar, getTags) {
 if (!bar || bar.__edgeSw) return; bar.__edgeSw = 1;
 /* v584：键盘操作——Enter/Space 选中、方向键换项、Home/End 到两端。
 必须委托在【栏】上而不是每个键上：键是每次切换分类时重建的，绑在键上会随 DOM 一起丢。
 （只挂 click 的 div 键盘够不到，这是 v584 可访问性树审计抓出来的真失败，不是理论问题。） */
 bar.addEventListener('keydown', function (e) {
 var key = e.key;
 var isAct = key === 'Enter' || key === ' ' || key === 'Spacebar';
 var isMove = key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End';
 if (!isAct && !isMove) return;
 var tags = (getTags() || []).filter(function (t) { return t && t.offsetParent !== null; });
 if (!tags.length) return;
 var i = tags.indexOf(document.activeElement);
 if (i < 0) return; /* 焦点不在本栏的键上，不抢事件 */
 if (isAct) {
 e.preventDefault(); /* Space 默认会滚页面，必须拦 */
 tags[i].click();
 /* v584b：click 会触发 renderCategories() 整栏重建，旧节点被销毁、焦点掉回 body——
 键盘用户按一次 Enter 就得从头 Tab 一遍，实测就是这个现象。
 这里在重建完成后把焦点交给新的选中项（只在键盘路径做，鼠标点击不抢焦点）。 */
 var act0 = bar.querySelector('.active');
 if (act0 && document.activeElement !== act0) { try { act0.focus(); } catch (e0) { if (window.__silent) window.__silent(e0); } }
 return;
 }
 e.preventDefault();
 var ni = key === 'Home' ? 0 : key === 'End' ? tags.length - 1 : i + (key === 'ArrowRight' ? 1 : -1);
 if (ni < 0 || ni >= tags.length) return;
 tags[ni].focus();
 });
 var sx = 0, sy = 0;
 bar.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
 bar.addEventListener('touchend', function (e) {
 var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
 if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
 var atEnd = bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 4;
 var atStart = bar.scrollLeft <= 4;
 if (dx < 0 && !atEnd) return; /* 未到右端：刚才那次就是横滚本身 */
 if (dx > 0 && !atStart) return;
 var tags = getTags(); if (!tags.length) return;
 var cur = -1; tags.forEach(function (t, i) { if (t.classList.contains('active')) cur = i; });
 var ni = cur + (dx < 0 ? 1 : -1);
 if (ni < 0 || ni >= tags.length) return; /* 到头自然弹回 */
 window.__barDir = dx < 0 ? 1 : -1; /* v368 条10：方向传给列表过渡 */
 tags[ni].click();
 }, { passive: true });
 /* v409 条7：按键【开着就亮】——弹窗开着期间触发键保持白底蓝字（页签激活态同观感，老板拍板全站统一） */
 try {
 var __keyGlow = function (keyId, maskSel) {
 var k = document.getElementById(keyId), m = document.querySelector(maskSel);
 if (!k || !m) return;
 new MutationObserver(function () { k.classList.toggle('active', m.classList.contains('open')); }).observe(m, { attributes: true, attributeFilter: ['class'] });
 };
 __keyGlow('topContact', '.kf-mask');
 __keyGlow('topShare', '.share-mask');
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 function bind() {
 var top = document.querySelector('.category-bar'); if (top) bindBar(top, function () { return [...document.querySelectorAll('.category-bar .category-tag')]; });
 var sub = document.querySelector('.sub-category-bar'); if (sub) bindBar(sub, function () { return [...document.querySelectorAll('.sub-category-bar .sub-category-tag')]; });
 }
 if (document.readyState !== 'loading') bind(); else document.addEventListener('DOMContentLoaded', bind);
})();
/* ==================== v387 高级动效接入（motion.js 消费端） ====================
 A4 级联 / H4 分格资源码 / H18 搜索联想 / B4 共享元素（卡片头图飞入弹窗）/ C7 抖动
 ——全部非侵入：监听/委托/镜像同步，不改上方任何既有逻辑 */
(function () {
 var M = window.__motion;
 if (!M) return;

 /* ---- A4 级联入场：资源网格每次渲染子项依次浮起 ---- */
 function bootCasc() {
 var g = document.getElementById('productGrid');
 if (g && !g.__wnCasc) {
 g.__wnCasc = 1;
 var mo = new MutationObserver(function () {
 clearTimeout(g.__wnCascT);
 g.__wnCascT = setTimeout(function () { M.cascade(document.getElementById('productGrid'), { step: 26, cap: 12 }); }, 60);
 });
 mo.observe(g, { childList: true });
 }
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootCasc); else bootCasc();

 /* ---- H4 分格资源码：8 格自动跳格/粘贴整串，值镜像进原 input，下游（自动解锁/草稿）零改动 ---- */
 (function () {
 var input = document.getElementById('resourceCodeInput');
 var row = document.getElementById('resourceCodeInputRow');
 if (!input || !row || row.__wnOtp) return;
 row.__wnOtp = 1;
 var box = document.createElement('div');
 box.id = 'resourceCodeOtp';
 input.parentNode.insertBefore(box, input);
 input.style.display = 'none';
 M.otp(box, 8);
 var boxes = box.__otpInputs || [];
 function pushToInput(src) {
 var v = (src === 'otp') ? (box.dataset.otpValue || '') : (input.value || '');
 if (src === 'otp') {
 if (input.value !== v) {
 input.value = v;
 try { input.dispatchEvent(new Event('input', { bubbles: false })); } catch (e) {}
 }
 } else if (v !== box.dataset.otpValue) {
 /* 草稿回填等旁路写入原 input → 反向铺进分格
 v395-3：原条件 `v &&` 导致空值不同步——弹窗重开时 initResourceCodeSection 把
 原 input 重置为 ''，分格却残留上次的码（视觉有值、镜像为空），直接点解锁发空码。
 改为全量比较后，空值也会清铺分格，两侧恒一致 */
 for (var i = 0; i < boxes.length; i++) boxes[i].value = v[i] || '';
 box.dataset.otpValue = v;
 boxes.forEach(function (b) { b.classList.toggle('filled', !!b.value); });
 }
 }
 boxes.forEach(function (b) { b.addEventListener('input', function () { pushToInput('otp'); }); });
 /* v394-23：弹窗开才巡查原 input 旁路写入（原 400ms 永续心跳改事件驱动） */
 (function () {
 var mask = document.getElementById('modalMask');
 if (!mask) return;
 var t = null;
 new MutationObserver(function () {
 var open = mask.classList.contains('open');
 if (open && !t) { pushToInput('input'); t = setInterval(function () { pushToInput('input'); }, 400); }
 else if (!open && t) { clearInterval(t); t = null; }
 }).observe(mask, { attributes: true, attributeFilter: ['class'] });
 })();
 /* C7 抖动：错误行出现 / 错误 toast（含“资源码”）时抖分格行 */
 var errEl = document.getElementById('resourceCodeError');
 function doShake() { M.shake(box); }
 if (errEl) {
 var eo = new MutationObserver(function () { if (errEl.style.display !== 'none' && errEl.style.display !== '') doShake(); });
 eo.observe(errEl, { attributes: true, attributeFilter: ['style'] });
 }
 document.addEventListener('pointerdown', function () {}, true);
 var toastMo = new MutationObserver(function (muts) {
 muts.forEach(function (m) {
 Array.prototype.forEach.call(m.addedNodes, function (n) {
 if (n.nodeType === 1 && n.classList && n.classList.contains('ui-toast') && /资源码/.test(n.textContent || '')) doShake();
 });
 });
 });
 toastMo.observe(document.body, { childList: true });
 })();

 /* ---- H18 搜索联想（输入即下拉；数据来自已加载资源，回车原逻辑不变） ---- */
 (function () {
 var si = document.getElementById('searchInput');
 if (!si || si.__wnSugg) return;
 si.__wnSugg = 1;
 function getData(kw) {
 kw = kw.toLowerCase();
 var out = [];
 try {
 var src = window.__shopGetData ? (__shopGetData().products || []) : [];
 src.forEach(function (p) {
 var t = p.title || '';
 if (out.length >= 6) return;
 if (t.toLowerCase().indexOf(kw) > -1) {
 var price = window.formatPrice ? formatPrice(p.price) : '';
 out.push({ label: t, sub: price || (p.desc || '').slice(0, 18) });
 }
 });
 } catch (e) {}
 return out;
 }
 M.suggest(si, getData, function (it) {
 si.value = it.label;
 try { si.dispatchEvent(new Event('input', { bubbles: false })); } catch (e) {}
 });
 /* 暴露全量资源给联想（渲染处已有 DATA；这里兜底读过滤前集合） */
 try { Object.defineProperty(window, '__shopAllProducts', { get: function () { return (typeof DATA !== 'undefined' && DATA.products) || []; }, configurable: true }); } catch (e) {}
 })();

 /* ---- B4 共享元素：卡片封面飞成弹窗头图（多图轮播时飞第一张） ---- */
 (function () {
 var lastFrom = null;
 document.addEventListener('click', function (e) {
 var card = e.target.closest ? e.target.closest('.product-card, #productList .product-row') : null;
 if (!card) { lastFrom = null; return; }
 var img = card.querySelector('img');
 if (!img) { lastFrom = null; return; }
 var r = img.getBoundingClientRect();
 if (r.width < 10) { lastFrom = null; return; }
 lastFrom = { x: r.left, y: r.top, w: r.width, h: r.height };
 }, true);
 var mask = document.getElementById('modalMask');
 if (!mask || mask.__wnFlip) return;
 mask.__wnFlip = 1;
 var mo = new MutationObserver(function () {
 if (!mask.classList.contains('open') || !lastFrom) return;
 var from = lastFrom; lastFrom = null;
 var tries = 0;
 (function tryFlip() {
 var cover = document.getElementById('modalCover');
 var car = document.getElementById('modalCarousel');
 var target = (cover && cover.style.display !== 'none' && cover.offsetWidth > 20) ? cover
 : (car && car.style.display !== 'none' ? car.querySelector('img') : null);
 if (!target && tries++ < 12) { setTimeout(tryFlip, 50); return; }
 if (!target) return;
 var tr = target.getBoundingClientRect();
 if (tr.width < 10) return;
 var sx = from.w / tr.width, sy = from.h / tr.height;
 var dx = (from.x + from.w / 2) - (tr.left + tr.width / 2);
 var dy = (from.y + from.h / 2) - (tr.top + tr.height / 2);
 if (Math.abs(dx) > window.innerWidth * 2 || !isFinite(dx)) return;
 target.style.transition = 'none';
 target.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
 target.style.opacity = '0.6';
 target.style.zIndex = '3';
 requestAnimationFrame(function () {
 target.style.transition = 'transform var(--dur-big) cubic-bezier(.34,1.2,.64,1), opacity var(--dur-mild) ease';
 target.style.transform = 'none';
 target.style.opacity = '';
 setTimeout(function () { target.style.transition = ''; target.style.zIndex = ''; }, 400);
 });
 })();
 });
 mo.observe(mask, { attributes: true, attributeFilter: ['class'] });
 })();
})();

/* ===== v597（老板 11-10 第 2 条）：公告弹窗的页签折叠 + 正文居中 =====
 页签（公告项）默认只露一行，超出时右下角出现三角；纯文字公告居中——
 有图片/表格/列表的保持左对齐（居中了排版会散）。 */
(function () {
 var tabs = document.getElementById('annTabs');
 var fold = document.getElementById('annTabsFold');
 var body = document.getElementById('annBody');
 if (!tabs || !fold) return;
 function syncFold() {
 /* v601（老板 11-10 第 1/2 条）：一次治两个病——
 ①【显示不全】：选中的胶囊带 10px 蓝色投影（--shadow-blue），而容器写死 max-height + overflow:hidden
 把投影从下方切掉，看着就是【框少了一截】。现在只有【确实超过一行】时才裁高度，一行时完全不裁。
 ②【点了三角没内容也不回弹】：折叠键是 display:inline-flex，[hidden] 被它压掉，所以永远显示；
 现在按【是否真的换行】判定，只有一行就彻底收起三角。 */
 var pills = tabs.children;
 var lineH = 0, multi = false;
 if (pills.length) {
 var first = pills[0].getBoundingClientRect();
 lineH = Math.ceil(first.height + 20); /* 一行 + 投影 10 + 上下余量 */
 /* v633：容器改成横滑后不会再"换行"，判定改成"横向是否溢出"——溢出才出三角，
    一行装得下就彻底不显示三角（原来那套换行检测在 nowrap 下永远为 false）。 */
 var multi = tabs.scrollWidth > tabs.clientWidth + 2;
 }
 /* v713（老板拍板：所有蓝色三角钉死不动、只转不挪）：这里原来每渲染一次就算一次
    `fold.style.top = (第一个胶囊中心 - 容器 - 12)px` 写进内联，三角会随页签高度/投影变化微调位置。
    现在整行删除，位置交给 shop.css 的 `.ann-tabs-fold{top:3px}`（手机档 10px）固定，只保留旋转动画。 */
 fold.hidden = !multi;
 if (!multi) {
 tabs.classList.remove('is-open', 'is-clipped');
 tabs.classList.remove('is-clipped');
 tabs.style.maxHeight = '';
 fold.classList.remove('open');
 fold.setAttribute('aria-expanded', 'false');
 } else if (!tabs.classList.contains('is-open')) {
 tabs.classList.add('is-clipped');
 tabs.style.maxHeight = lineH + 'px';
 }
 }
 fold.addEventListener('click', function () {
 var open = !tabs.classList.contains('is-open');
 fold.classList.toggle('open', open);
 fold.setAttribute('aria-expanded', open ? 'true' : 'false');
 /* v713（全站统一）：原来展开写死 320px、收起写一行高——内容比 320 高就被裁，比 320 矮时
    【可见高度】在动画开头几帧就长到头了（看着没动画）。现在走 __foldAnim，两端都是真实 px。 */
 /* v734（QA【公告页签收起末帧从 60 跳到 50，跳 10px】）：原来 `_closed = ceil(页签高 + 20)`，
    【+20 = 投影 10 + 上下余量 10】是拍的，实测多了 10：真实收起高 = 页签高 + 10。
    1440 → 估算 56 / 真实 46；390 → 估算 60 / 真实 50，两种档位都差 10px，动画末帧就跳这 10px。
    改成按布局算：`.ann-tabs` 的 padding-top + padding-bottom + 一行最高页签。
    实测 1440：2 + 8 + 36 = 46（与摘类后真实高一致）；390：2 + 8 + 40 = 50（一致）。 */
 var _closed = 0;
 try {
 var _tcs = getComputedStyle(tabs);
 var _tp = (parseFloat(_tcs.paddingTop) || 0) + (parseFloat(_tcs.paddingBottom) || 0);
 var _tmh = 0;
 for (var _ti = 0; _ti < tabs.children.length; _ti++) {
 var _tk = tabs.children[_ti];
 var _tks = getComputedStyle(_tk);
 if (_tks.position === 'absolute' || _tks.position === 'fixed' || _tks.display === 'none') continue;
 var _tkh = _tk.getBoundingClientRect().height;
 if (_tkh > _tmh) _tmh = _tkh;
 }
 if (_tmh > 0) _closed = Math.ceil(_tp + _tmh);
 } catch (eF0) { if (window.__silent) window.__silent(eF0); }
 if (!_closed) _closed = 50; /* 兜底 = 实测收起高 */
 if (window.__foldAnim) {
 window.__foldAnim(tabs, open, function () { tabs.classList.toggle('is-open', open); tabs.classList.toggle('is-clipped', !open); }, { closedMaxHeight: _closed, dur: 220 });
 } else {
 tabs.classList.toggle('is-open', open);
 tabs.classList.toggle('is-clipped', !open);
 tabs.style.maxHeight = open ? 'none' : _closed + 'px';
 }
 });
 if (window.MutationObserver) {
 try { new MutationObserver(syncFold).observe(tabs, { childList: true }); } catch (e) {}
 }
 syncFold();
 function syncCenter() {
 if (!body) return;
 var hasBlock = !!body.querySelector('img,video,table,ul,ol,iframe');
 body.classList.toggle('is-center', !hasBlock);
 }
 if (body && window.MutationObserver) {
 try { new MutationObserver(syncCenter).observe(body, { childList: true }); } catch (e) {}
 }
 syncCenter();

/* ===== v757 前台业务元素右键（收藏夹 / 订阅 / 分类 / 公告 / 收藏卡）=====
   全部复用 window.__ctxMenu.bind，不新建组件；每个选项严格 4 个汉字。 */
(function () {
  window.__bizCtxReady = 1;
  var cm = window.__ctxMenu; if (!cm) return;

  function cp(t, m) {
    t = String(t || ''); if (!t) return;
    function fb() {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy');
        document.body.removeChild(ta);
        if (window.showToast) window.showToast(m, 'success');
      } catch (e) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { if (window.showToast) window.showToast(m, 'success'); }).catch(fb);
    } else fb();
  }
  /* v793b（QA 在 window.__errLog 抓到 ReferenceError: cp is not defined）：
     ctx-menu 的菜单项分散在好几个 IIFE 里，6783（收藏码图【复制链接】）那一层拿不到这里的 cp，
     而 ctx-menu 用 try{fn()}catch{__silent()} 包着 → 控制台看不见、剪贴板没变、连 toast 都没有。
     跨 IIFE 一律走 window 出口（规范 18.7p 坑 4），这里是本函数的唯一出口。 */
  window.__ctxCopy = cp;

  /* ===== v785 老板派单：三个新功能（复制链接 / 移除记录 / 导出此类）的公共底座 =====
     约束（18.7m / 18.7y / 18.7t）：
       ・复制链接只复制 URL，toast 全站统一【链接已复制】——和资源卡的【复制链接】同一句；
         【复制分享】（标题+链接两行）与【分享卡片】（出图）是另一回事，三者并存、互不替代。
       ・菜单项一律严格 4 个汉字。
       ・导出走 CSV（BOM + CRLF，与后台导出同一口径），列：标题 / 价格 / 分类 / 状态 / 链接。 */
  function shopUrl(qs) { return window.location.origin + '/shop' + (qs ? ('?' + qs) : ''); }
  function cpLink(url) {
    url = String(url || '');
    if (!url) { if (window.showToast) window.showToast('暂无可复制链接', 'info'); return; }
    cp(url, '链接已复制');
  }
  /* 品类链接：?cid= 进站直接停在该分类（shop.js 的 __applyDeepLink 落地） */
  function catUrl(cid) {
    var c = Number(cid) || 0;
    return c ? shopUrl('cid=' + c) : shopUrl('');
  }
  function __pad2(n) { n = Number(n) || 0; return n < 10 ? '0' + n : String(n); }
  function __csvYmd() {
    var d = new Date();
    return String(d.getFullYear()) + __pad2(d.getMonth() + 1) + __pad2(d.getDate());
  }
  function csvCell(c) {
    var s = String(c == null ? '' : c);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  /* 与后台 csvDownload 同口径：BOM + CRLF，Excel 双击不乱码；延迟 4s 再释放 URL */
  function saveCsv(fileName, rows) {
    try {
      var out = (rows || []).map(function (r) {
        return (r || []).map(csvCell).join(',');
      }).join('\r\n');
      var blob = new Blob(['\ufeff' + out], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e1) {}
        try { URL.revokeObjectURL(url); } catch (e2) {}
      }, 4000);
      return true;
    } catch (e) {
      if (window.__silent) window.__silent(e);
      return false;
    }
  }
  /* 分类名（数据层取，取不到用胶囊上那行字） */
  function catNameOf(cid, fallback) {
    var c = Number(cid) || 0;
    if (!c) return '全部';
    var cats = window.__shopCategories ? window.__shopCategories() : [];
    for (var i = 0; i < cats.length; i++) {
      if (Number(cats[i] && cats[i].id) === c) return String(cats[i].name || fallback || '未分类');
    }
    return String(fallback || '未分类');
  }
  /* 导出此类（分类胶囊右键）：全量拉这个分类（含下级，与【只看此类】同一口径），
     前端 CSV 落地。0 条不下载空文件，只给回执。 */
  function exportCatCsv(cid, name) {
    var c = Number(cid) || 0;
    var catName = catNameOf(c, name);
    function fail(msg) { if (window.showToast) window.showToast(msg, 'error'); }
    var url = window.location.origin + '/api/products?page=1&page_size=0&brief=1' + (c ? ('&cid=' + c) : '');
    fetch(url, { credentials: 'include' })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
      .then(function (res) {
        var j = res && res.body;
        if (!res || !res.ok || !j || !j.ok || !Array.isArray(j.list)) { fail('导出失败，请稍后重试'); return; }
        var list = j.list;
        if (!list.length) { if (window.showToast) window.showToast('该分类暂无资源', 'info'); return; }
        var rows = [['标题', '价格', '分类', '状态', '链接']];
        list.forEach(function (p) {
          var online = (p && p.is_online !== undefined) ? (Number(p.is_online) === 1 && Number(p.is_hidden) !== 1) : true;
          rows.push([
            String((p && p.title) || ''),
            Number(p && p.price) || 0,
            catNameOf(Number(p && p.cid) || 0, '未分类'),
            online ? '上架' : '下架',
            window.location.origin + '/shop?pid=' + (Number(p && p.id) || 0)
          ]);
        });
        var safe = String(catName || '未分类').replace(/[\\\/:*?"<>|\r\n\t]/g, '').slice(0, 30) || '未分类';
        var fileName = safe + '-资源清单-' + __csvYmd() + '.csv';
        if (!saveCsv(fileName, rows)) { fail('导出失败，请稍后重试'); return; }
        if (window.showToast) window.showToast('已导出 ' + list.length + ' 条', 'success');
      })
      .catch(function () { fail('导出失败，请稍后重试'); });
  }
  /* 收藏夹链接（复制链接用）：走主模块的 __favEnsureLink，没有分享码时先生成一次 */
  function favLinkCopy(boxId, name) {
    if (typeof window.__favEnsureLink !== 'function') {
      if (window.showToast) window.showToast('链接生成失败', 'error');
      return;
    }
    window.__favEnsureLink(boxId, function (link, why) {
      if (link) { cp(link, '链接已复制'); return; }
      if (!window.showToast) return;
      if (why === 'empty') window.showToast('该收藏夹暂无内容', 'info');
      else if (why === 'noBox') window.showToast('收藏夹不见了', 'info');
      else window.showToast('链接生成失败', 'error');
    });
  }

  /* 收藏卡（.fav-slot 里包着产品卡） */
  cm.bind(document, '.fav-slot', function (slot) {
    /* v762 顺手修：收藏卡上的资源 id 挂在 .product-card 的 data-pid 上（buildProductCard 的口径），
       原来只找 [data-id] 恒落空 → id=0，【移出收藏】【移到别夹】点了没反应。补 .product-card[data-pid] 兜底。 */
    var card = slot.querySelector('[data-id]') || slot.querySelector('.product-card[data-pid]') || slot;
    var id = Number(card.getAttribute('data-id') || card.getAttribute('data-pid')
      || slot.getAttribute('data-id') || slot.getAttribute('data-pid') || 0);
    var titleEl = slot.querySelector('.card-title');
    var title = titleEl ? titleEl.textContent.trim() : '';
    var priceEl = slot.querySelector('.card-price');
    var price = priceEl ? priceEl.textContent.trim() : '';
    var items = [];
    /* v770（老板派单）：组序 ①查看 → ②主操作 → ③复制分享 → ④整理 → ⑤危险。
       新增 4 项：查看来源（查看）/ 置顶此卡、编辑备注（主操作）/ 复制全文（复制分享）。
       原有的【查看详情 / 看原资源 / 移出收藏 / 移到别夹 / 复制标题】文案一字未改，只归组。 */
    items.push({ label: '查看详情', fn: function () { var c = slot.querySelector('.product-card') || slot; c.click(); } });
    /* v762（老板第 5 条）：看原资源——关掉收藏弹窗，滚到资源页那张卡并高亮 2 秒。
       第二参把收藏卡本身传下去：收藏卡上的 id 挂在 data-pid（不是 data-id），
       光靠上面那个 id 变量会拿到 0，必须在卡上现取。 */
    items.push({ label: '看原资源', fn: function () { if (window.__ctxShowOriginal) window.__ctxShowOriginal(id, slot); } });
    /* v770 C④：查看来源——按收藏快照的 cid 反查分类名，toast【来自分类：X】 */
    items.push({ label: '查看来源', fn: function () { if (window.__ctxFavSource) window.__ctxFavSource(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } });
    items.push({ sep: true });
    /* v770 C①：置顶此卡——at 改成当前时间并挪到最前（详见 __ctxFavPin 注释） */
    items.push({ label: '置顶此卡', fn: function () { if (window.__ctxFavPin) window.__ctxFavPin(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } });
    /* v770 C②：编辑备注——存 item.note，卡片右下角显示角标 */
    items.push({ label: '编辑备注', fn: function () {
      if (window.__ctxFavNoteEdit) window.__ctxFavNoteEdit(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : '');
    } });
    items.push({ sep: true });
    if (title) items.push({ label: '复制标题', fn: function () { cp(title, '标题已复制'); } });
    /* v785 新增：复制链接——只复制这个资源的 ?pid= 直达链接（收藏卡也带着资源 id） */
    if (id) items.push({ label: '复制链接', fn: function () { cpLink(shopUrl('pid=' + id)); } });
    /* v770 C③：复制全文——与资源卡同一格式（标题 / 价格 / 简介 / 链接） */
    items.push({ label: '复制全文', fn: function () {
      if (!window.__ctxCopyFull) return;
      window.__ctxCopyFull({
        id: id,
        title: title,
        price: Number(String(price || '').replace(/[^\d.]/g, '')) || 0
      });
    } });
    items.push({ sep: true });
    /* v764（老板：【右侧显示列表】）：改成 children → 右侧弹子菜单 */
    var _fbx = window.__favBoxes ? window.__favBoxes() : [];
    var _fcur = window.__favCurrentBoxId ? window.__favCurrentBoxId() : '';
    var _fk = [];
    _fbx.forEach(function (b) {
      if (!b || b.id === _fcur) return;
      _fk.push({
        label: String(b.name || '未命名').slice(0, 12),
        meta: String((b.items || []).length),
        fn: function () {
          var ok = window.__favMoveItem(id, b.id);
          if (window.showToast) window.showToast(ok ? ('已移到【' + b.name + '】') : '移动失败', ok ? 'success' : 'info');
          if (window.__renderFavModal) window.__renderFavModal();
        }
      });
    });
    items.push({ label: '移到别夹', children: _fk.length ? _fk : [{ label: '暂无别夹', disabled: true }] });
    /* ⑤ 危险（永远最后） */
    items.push({ sep: true });
    items.push({ label: '移出收藏', fn: function () {
      try {
        var box = window.__favCurrentBox();


        if (box && window.__favRemoveItem) { window.__favRemoveItem(box.id, id); }
        else if (window.__favToggle) { window.__favToggle(id); }
        if (window.showToast) window.showToast('已移出收藏', 'success');
        if (window.__renderFavModal) window.__renderFavModal();
      } catch (e) { if (window.__silent) window.__silent(e); }
    } });
    return items;
  });

  /* 收藏夹 / 订阅胶囊 */
  cm.bind(document, '.fav-chip', function (chip) {
    var boxId = chip.getAttribute('data-box');
    var subCode = chip.getAttribute('data-sub');
    var nameEl = chip.querySelector('.fav-chip-name');
    /* v763：胶囊会被【按键放不下只留图标】那套机制重写成 `<span class="btn-lab">名字+条数</span>`
       （实测线上 .fav-chip-name 根本不存在），于是旧写法取到的是【整理测试4】这种带数字的串 ——
       复制名称/删除确认/清空确认全跟着错。改成优先问数据层要真夹名，取不到才退回文本。 */
    var boxObj = boxId && window.__favBoxById ? window.__favBoxById(boxId) : null;
    var name = (boxObj && boxObj.name) ? String(boxObj.name) : (nameEl ? nameEl.textContent.trim() : chip.textContent.trim());
    if (boxId) {
      /* v770（老板派单）：按【①查看 → ②主操作 → ③复制分享 → ④整理 → ⑤危险】重排，
         组间分隔线。新增 5 项（严格 4 字）：
           设为默认 / 锁定此夹（锁上后同位置叫【解除锁定】）/ 分享卡片 / 统计概览 / 重排此夹。
         原有 8 项文案不变，只是归到对应组里；危险项（清空/删除）永远压在最后。 */
      var __locked = !!(boxObj && boxObj.locked);
      var __isDft = window.__ctxFavIsDefault ? window.__ctxFavIsDefault(boxId) : false;
      return [
        /* ① 查看 */
        /* v779：18.7l ④【当前项标 meta【当前】，再点给【已经在这里了】的回执，不做无效请求】。
           原来【切换到它】点在**当前夹**上，走的是 chip.click() → 弹出【夹子菜单】（改名/删除/分享），
           与名字完全不符；现在当前夹只给回执，其它夹照旧切过去。 */
        { label: '切换到它', meta: (window.__favCurrentBoxId && window.__favCurrentBoxId() === boxId) ? '当前' : '', fn: function () {
          if (window.__favCurrentBoxId && window.__favCurrentBoxId() === boxId) {
            if (window.showToast) window.showToast('已经在这里了', 'info');
            return;
          }
          chip.click();
        } },
        { label: '查看码图', fn: function () {
          try {
            if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(boxId);
            if (typeof window.__favQrCurrent === 'function') window.__favQrCurrent();
            else if (window.showToast) window.showToast('码图暂时打不开', 'info');
          } catch (e) { if (window.__silent) window.__silent(e); }
        } },

        { sep: true },
        /* ③ 复制分享 */
        { label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
        /* v785 新增：复制链接——这个夹的可订阅分享链接（?favcode=）；没有码就按【分享】同一条路生成一次 */
        { label: '复制链接', fn: function () { favLinkCopy(boxId, name); } },
        /* v762（老板第 3 条）：导出清单——只加在【收藏夹】分支（订阅分支没有本地条目可导）。 */
        { label: '导出清单', fn: function () { if (window.__favExportBox) window.__favExportBox(boxId); } },
        /* v770 B③：分享卡片——canvas 画一张图（夹名 + 条数 + 前 3 条 + 二维码 + 底部提示），下载 PNG */
        { label: '分享卡片', fn: function () { if (window.__ctxFavCard) window.__ctxFavCard(boxId); } },

        { sep: true },
        /* ④ 整理 */
        { label: '设为默认', fn: function () { if (window.__ctxFavDefault) window.__ctxFavDefault(boxId); } },
        { label: __locked ? '解除锁定' : '锁定此夹', fn: function () {
          if (!window.__ctxFavLockToggle || window.__ctxFavLockToggle(boxId) === null) return;
          if (window.__renderFavModal) window.__renderFavModal();
        } },
        { label: '重排此夹', fn: function () {
          /* 先切到该夹再重排：否则改的是看不见的夹，看着像没反应（沿用 v763 口径） */
          if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(boxId);
          var n = window.__ctxFavRegroup ? window.__ctxFavRegroup(boxId) : -1;
          if (window.__renderFavModal) window.__renderFavModal();
          if (!window.showToast) return;
          if (n < 0) window.showToast('排序失败，请重试', 'error');
          else if (n === 0) window.showToast('该收藏夹暂无内容', 'info');
          else window.showToast('已按分类重排', 'success');
        } },
        { label: '统计概览', fn: function () { if (window.__ctxFavStat) window.__ctxFavStat(boxId); } },
        { label: '按时间排', fn: function () {
          if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(boxId);
          var n = window.__favSortBoxByTime ? window.__favSortBoxByTime(boxId) : -1;
          if (window.__renderFavModal) window.__renderFavModal();
          if (!window.showToast) return;
          if (n < 0) window.showToast('排序失败，请重试', 'error');
          else if (n === 0) window.showToast('该收藏夹暂无内容', 'info');
          else window.showToast('已按时间排序', 'success');
        } },
        { label: '按名称排', fn: function () {
          if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(boxId);
          var n = window.__favSortBoxByName ? window.__favSortBoxByName(boxId) : -1;
          if (window.__renderFavModal) window.__renderFavModal();
          if (!window.showToast) return;
          if (n < 0) window.showToast('排序失败，请重试', 'error');
          else if (n === 0) window.showToast('该收藏夹暂无内容', 'info');
          else window.showToast('已按名称排序', 'success');
        } },
        { label: '重命名夹', fn: function () {
          /* v779：原来先 chip.click() 再等 120ms 弹改名框 —— 点在**当前夹**上时，chip.click()
             走的是"打开夹子菜单"那条路，于是改名框还没出来，桌面上先多了一个【夹子菜单】弹窗
             （实测：点完剩一个 fav-menu-modal 悬着）。改成只切夹不点胶囊，弹窗不再多出来。 */
          var __b0 = window.__favBoxById ? window.__favBoxById(boxId) : null;
          if (!__b0) { if (window.showToast) window.showToast('收藏夹不见了', 'info'); return; }
          if (window.__favCurrentBoxId && window.__favCurrentBoxId() !== boxId && window.__favSetCurrentBoxId) {
            window.__favSetCurrentBoxId(boxId);
            if (window.__renderFavModal) window.__renderFavModal();
          }
          if (window.__favPrompt) window.__favPrompt('改名', '新夹名（最多 12 字）', __b0.name, function (n) {
            if (window.__favRenameBox) window.__favRenameBox(boxId, n);
            if (window.__renderFavModal) window.__renderFavModal();
            if (window.showToast) window.showToast('已改名', 'success');
          });
        } },

        /* ⑤ 危险（永远最后） */
        { sep: true },
        /* v763（老板）：清空此夹——清的是【这一个夹的条目】，夹子本身留着。
           空夹保护：0 条直接提示，不弹确认（弹了也没东西可清，纯扰民）。 */
        { label: '清空此夹', fn: function () {
          var box = window.__favBoxById ? window.__favBoxById(boxId) : null;
          var cnt = box ? (box.items || []).length : 0;
          if (!cnt) { if (window.showToast) window.showToast('该收藏夹暂无内容', 'info'); return; }
          var doClear = function () {
            if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(boxId);
            var gone = window.__favClearBox ? window.__favClearBox(boxId) : -1;
            if (window.__renderFavModal) window.__renderFavModal();
            if (!window.showToast) return;
            if (gone < 0) window.showToast('清空失败，请重试', 'error');
            else window.showToast('已清空 ' + gone + ' 条', 'success');
          };
          if (window.__favConfirm) {
            window.__favConfirm('确定清空【' + name + '】里的 ' + cnt + ' 条收藏？清空后找不回来。', doClear, '清空');
          } else {
            /* v807：删掉 window.confirm 兜底（规范 2.11#11 / 2.9.6 禁止原生 confirm/prompt）。
               __favConfirm 在 shop.js 顶层恒有定义（window.__favConfirm = __favConfirm），本分支属"不应到达"的兜底：
               既不静默删除（会丢数据），也不用原生 confirm（会被浏览器拦），明确让用户刷新重试。 */
            if (window.showToast) window.showToast('请刷新后重试', 'error');
          }
        } },
        /* v770 B②：锁定的夹删不掉——拦在 __favDeleteBox 数据层，这里先弹确认前就提示更省一次点击 */
        { label: '删除此夹', fn: function () {
          var _b = window.__favBoxById ? window.__favBoxById(boxId) : null;
          if (_b && _b.locked) { if (window.showToast) window.showToast('该收藏夹已锁定', 'info'); return; }
          if (window.__favConfirm) window.__favConfirm('确定删除【' + name + '】？里面的收藏会一起没。', function () {
            /* v779：删完原来一声不响（连回执都没有，用户不知道删没删成功）——成功才补 toast，
               失败由数据层自己说原因（已锁定 / 至少保留一个），不叠一条含糊的"删除失败"。 */
            var gone = window.__favDeleteBox ? window.__favDeleteBox(boxId) : false;
            if (window.__renderFavModal) window.__renderFavModal();
            if (gone && window.showToast) window.showToast('已删除此夹', 'success');
          });
        } }
      ];
    }
    if (subCode) {
      /* v785：订阅胶囊补【复制链接】= 这个订阅的来源分享链接（?favcode=，别人打开可订阅同一个夹）；
         顺序按 18.7m：①查看 → ④复制分享 → ⑥危险（取消订阅永远最后，前面加分隔线）。 */
      return [
        { label: '查看订阅', fn: function () { chip.click(); } },
        { sep: true },
        { label: '复制链接', fn: function () { cpLink(shopUrl('favcode=' + encodeURIComponent(String(subCode)))); } },
        { label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
        { sep: true },
        { label: '取消订阅', fn: function () {
          if (window.__favSubRemove) { window.__favSubRemove(subCode); if (window.showToast) window.showToast('已取消订阅', 'success'); if (window.__renderFavModal) window.__renderFavModal(); }
        } }
      ];
    }
    return [];
  });

  /* 分类胶囊 */
  cm.bind(document, '.category-tag', function (tag) {
    var name = tag.textContent.trim();
    /* v770（老板派单 D）：cid 优先读 data-cid（renderCategories 里写入），
       老 DOM 没有这个属性时按名字回查分类表 —— 不能因为取不到 id 就让菜单变哑。
       v779（实测：右键【全部】菜单直接不出来）：这里原来写的是裸 `DATA.categories`，
       本闭包是文件另一个作用域，DATA 根本不存在 → ReferenceError 抛在 getItems 里，
       菜单退化成兜底那三条（复制文字/翻译文字/搜索这词）。改成走 v770 开的那座桥
       window.__shopCategories()（18.7p 判据 4：跨 IIFE 一律 window.xxx，禁裸标识符）。 */
    var cid = Number(tag.getAttribute('data-cid') || 0);
    if (!cid) {
      var _cats = window.__shopCategories ? window.__shopCategories() : [];
      for (var _ci = 0; _ci < _cats.length; _ci++) {
        if (String((_cats[_ci] && _cats[_ci].name) || '').trim() === name) { cid = Number(_cats[_ci].id) || 0; break; }
      }
    }
    /* 组序 ①查看 → ②主操作 → ③工具 → ④复制分享 → ⑤整理；新增 统计数量 / 排除此类 / 收起全部 */
    return [
      { label: '统计数量', fn: function () { if (window.__ctxCatCount) window.__ctxCatCount(cid, name); } },
      { sep: true },
      { label: '只看此类', fn: function () { tag.click(); } },
      /* v770 D①：反向筛选——把这个分类（含下级）从当前列表里摘掉 */
      { label: '排除此类', fn: function () { if (window.__ctxCatExcl) window.__ctxCatExcl(cid, name); } },
      { sep: true },
      /* v785 新增：导出此类（③工具层，放在复制组之前）——该分类（含下级）的资源清单 CSV */
      { label: '导出此类', fn: function () { exportCatCsv(cid, name); } },
      { sep: true },
      { label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
      /* v785 新增：复制链接——只复制 ?cid= 直达链接（【全部】就是站内首页地址） */
      { label: '复制链接', fn: function () { cpLink(catUrl(cid)); } },
      { sep: true },
      /* v779：已经在【全部】时点【回到全部】原来什么都不发生（点的是一个已经 active 的按钮）——
         补一条回执，别让用户以为按钮坏了。 */
      { label: '回到全部', fn: function () {
        var all = document.querySelector('.category-tag');
        if (!all) { if (window.showToast) window.showToast('找不到分类栏', 'info'); return; }
        if (all.classList.contains('active')) { if (window.showToast) window.showToast('已经在全部', 'info'); return; }
        all.click();
      } },
      /* v770 D③：收起所有展开着的分类栏（一级 + 二级） */
      { label: '收起全部', fn: function () { if (window.__ctxCollapseAll) window.__ctxCollapseAll(); } }
    ];
  });

  /* 二级分类胶囊（v785）：与一级胶囊同一套口径，只给这一天真正用得上的三项 ——
     导出此类（③工具）/ 复制名称 · 复制链接（④复制分享）。 */
  cm.bind(document, '.sub-category-tag', function (tag) {
    var sname = tag.textContent.trim();
    var scid = Number(tag.getAttribute('data-cid') || 0);
    return [
      { label: '导出此类', fn: function () { exportCatCsv(scid, sname); } },
      { sep: true },
      { label: '复制名称', fn: function () { cp(sname, '名称已复制'); } },
      { label: '复制链接', fn: function () { cpLink(catUrl(scid)); } }
    ];
  });
  /* 公告（顶栏铃铛 / 弹窗标题页签 / 子弹页签 / 正文） */  /* v779（实测三项全错）：原来绑 `.ann-item, .ann-title` —— 全站根本没有 .ann-item，
     .ann-title 只有弹窗里那个写着【公告】的页签按钮。于是：
       展开全文 = 点了页签（没展开任何东西）；
       复制标题 / 复制内容 = 都复制到"公告"两个字；
       顶栏铃铛、正文区域压根没有菜单（落兜底"复制文字/翻译文字"）。
     现在按 18.7o 绑四处，标题/内容一律从公告数据层取真值（window.__annTextOf 桥）。 */
  function annItems(idOf) {
    function dataOf() {
      var id = '';
      try { id = String(idOf() || ''); } catch (e) { id = ''; }
      return (window.__annTextOf ? window.__annTextOf(id) : { title: '', text: '' }) || { title: '', text: '' };
    }
    return [
      { label: '展开全文', fn: function () {
        var id = '';
        try { id = String(idOf() || ''); } catch (e) { id = ''; }
        var ok = window.__annOpenById ? window.__annOpenById(id) : false;
        if (!ok && window.openAnnModal) { window.openAnnModal(); ok = true; }
        if (window.showToast) window.showToast(ok ? '已展开全文' : '公告打不开', ok ? 'success' : 'info');
      } },
      { sep: true },
      { label: '复制标题', fn: function () {
        var d = dataOf();
        if (d && d.title) cp(d.title, '标题已复制');
        else if (window.showToast) window.showToast('这条公告暂无标题', 'info');
      } },
      /* v785 新增：复制链接——把这条公告的 ?ann=ID 直达链接复制走（进站直接打开这一条） */
      { label: '复制链接', fn: function () {
        var aid = '';
        try { aid = window.__annIdOf ? String(window.__annIdOf(idOf()) || '') : ''; } catch (eA) { aid = ''; }
        if (aid) cpLink(shopUrl('ann=' + aid));
        else if (window.showToast) window.showToast('这条公告暂无链接', 'info');
      } },
      { label: '复制内容', fn: function () {
        var d = dataOf();
        if (d && d.text) cp(d.text, '内容已复制');
        else if (window.showToast) window.showToast('这条公告暂无内容', 'info');
      } }
    ];
  }
  cm.bind(document, '#topAnn, #annTitleTab, #annTabs .ann-tab', function (hit) {
    if (!hit) return [];
    return annItems(function () {
      /* 子页签自带 data-ann-id；标题页签的 id 由 renderAnnContent 写进 dataset；
         顶栏铃铛（v784）：返回空串 → __annTextOf 会先取【正文区正在显示的那条】的真实 id，
         取不到才退回一级公告。原来这里恒返回空串，于是铃铛永远复制到默认那条的"公告"。 */
      if (hit.id === 'topAnn') return '';
      var d = hit.dataset || {};
      return d.annId || '';
    });
  });
  cm.bind(document, '#annBody, #annModal .ann-body', function (el) {
    /* 正文里的图片/视频仍走自己的菜单（兜底那段给的查看大图等），这里只管文字 */
    if (el && el.closest && el.closest('img, video, button, a, input')) return [];
    return annItems(function () {
      /* v784：① 先认正文区自己的 dataset.annId（渲染/切页签时写入，就是"正在显示的那条"）；
         ② 兼容老 DOM：再看激活页签；③ 最后才退回标题页签。 */
      var bd = el && el.closest ? el.closest('#annBody, .ann-body') : null;
      var own = String((bd && bd.dataset && bd.dataset.annId) || '');
      if (own) return own;
      var act = document.querySelector('#annTabs .ann-tab.active');
      if (act && act.dataset) { var _id = String(act.dataset.annId || ''); if (_id) return _id; }
      var tt = document.getElementById('annTitleTab');
      return String((tt && tt.dataset && tt.dataset.annId) || '');
    });
  });

  /* 最近浏览胶囊（排除收藏夹胶囊） */
  cm.bind(document, '.recent-chip:not(.fav-chip)', function (chip) {
    var name = chip.textContent.trim();
    /* v779：胶囊上的字被截短过（8 字 + 省略号），复制名称不能复制残句 ——
       有 data-rid 就回数据层取完整标题，取不到才退回胶囊原文。 */
    var rid = Number(chip.getAttribute('data-rid') || 0);
    if (rid) {
      var pool = window.__shopProducts ? window.__shopProducts() : [];
      for (var ri = 0; ri < pool.length; ri++) {
        if (Number(pool[ri] && pool[ri].id) === rid) { name = String(pool[ri].title || name); break; }
      }
    }
    return [
      { label: '查看详情', fn: function () { chip.click(); } },
      { sep: true },
      /* v785 新增：复制链接——这一条资源的 ?pid= 直达链接 */
      { label: '复制链接', fn: function () { if (rid) cpLink(shopUrl('pid=' + rid)); } },
      { label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
      { sep: true },
      /* v785 新增：移除记录（⑥危险层，永远最后且有分隔线）——只删本地最近浏览这一条，
         不动服务器、不动收藏；删完 __renderRecent 重画，这行空到没有胶囊就按既有空态只剩收藏入口。 */
      { label: '移除记录', fn: function () {
        var ok = window.__recentRemove ? window.__recentRemove(rid) : false;
        if (window.showToast) window.showToast(ok ? '已移除记录' : '记录不在了', ok ? 'success' : 'info');
      } }
    ];
  });
})();

/* ===== v770（老板派单）前台右键新增 14 项 =====
   A 资源卡：加入对比 / 查看对比（对比满 2 个才出）/ 复制全文
   B 收藏夹：设为默认 / 锁定此夹（解锁时叫【解除锁定】）/ 分享卡片 / 统计概览 / 重排此夹
   C 收藏卡：置顶此卡 / 编辑备注 / 复制全文 / 查看来源
   D 分类胶囊：排除此类 / 统计数量 / 收起全部
   约束：每个选项严格 4 个汉字；组序 ①查看→②主操作→③复制分享→④整理→⑤危险，
   组间 {sep:true}；二级项走 children（右侧弹出）。
   实现口径：只复用既有能力（__ctxMenu / showToast / __ctxCopyText / __fav* 数据层 /
   __ctxShowOriginal / __genQrPng），不新建组件；写盘一律【内存真相 → localStorage → 重渲染】，
   存储结构只在 box 上多一个可选 locked、在 item 上多一个可选 note，老数据不受影响。
   作用域提示：本节与上方业务闭包**不在同一个作用域**（DATA / renderProducts 这些拿不到），
   所以：① 本节需要数据时只走 window 桥（__shopProducts / __shopCategories / __shopRerender /
   __favPostShareFn，见 v762 段开的那四个口子）；② 上方各 cm.bind 里调本节的函数一律写
   `window.__ctxXxx && window.__ctxXxx(...)`，不按裸名调，避免跨作用域取不到。 */

/* ---------- 小工具 ---------- */
function __ctxPad2(n) { n = Number(n) || 0; return n < 10 ? '0' + n : String(n); }
function __ctxYmd(t) {
  var d = t ? new Date(Number(t)) : new Date();
  return d.getFullYear() + '-' + __ctxPad2(d.getMonth() + 1) + '-' + __ctxPad2(d.getDate());
}
function __ctxToast2(msg, type) {
  try { if (window.showToast) window.showToast(msg, type || 'success'); } catch (e) { if (window.__silent) window.__silent(e); }
}
/* 转义：优先用全站唯一的那份（ui-common 的 escapeHtml），兜底也做同样的替换 */
function __ctxEsc(s) {
  if (typeof window.escapeHtml === 'function') { try { return window.escapeHtml(String(s == null ? '' : s)); } catch (e) { if (window.__silent) window.__silent(e); } }
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
/* 收藏夹分享链接（与闭包里 __favShareLink 同口径，这里不依赖那边的作用域） */
function __ctxFavLink(code) {
  return window.location.origin + '/shop?favcode=' + encodeURIComponent(String(code || ''));
}
/* 分类名（拿不到就叫【未分类】，绝不显示空串） */
function __ctxCatName(cid) {
  var c = Number(cid) || 0;
  if (!c) return '未分类';
  var cats = window.__shopCategories ? window.__shopCategories() : [];
  for (var i = 0; i < cats.length; i++) {
    if (Number(cats[i] && cats[i].id) === c) return String(cats[i].name || '未分类');
  }
  return '未分类';
}

/* ---------- 收藏夹落盘（走内存真相，避免直接怼 localStorage 导致弹窗读到旧对象） ---------- */
function __ctxFavStoreSave() {
  try {
    var st = window.__favStore ? window.__favStore() : null;
    if (!st) return false;
    localStorage.setItem('wnzyq_fav', JSON.stringify(st));
    return true;
  } catch (e) { if (window.__silent) window.__silent(e); return false; }
}
function __ctxFavBoxOf(boxId) {
  try { return window.__favBoxById ? window.__favBoxById(boxId) : null; } catch (e) { return null; }
}
/* 排序口径写盘（time / name / cat）—— __favSortModeSet 是内部函数，这里按同一 key 写 */
function __ctxFavSortModeWrite(boxId, mode) {
  try {
    var k = 'wnzyq_fav_sort';
    var all = JSON.parse(localStorage.getItem(k) || '{}');
    if (!all || typeof all !== 'object') all = {};
    all[String(boxId || '')] = (mode === 'name' || mode === 'cat') ? mode : 'time';
    localStorage.setItem(k, JSON.stringify(all));
    return true;
  } catch (e) { if (window.__silent) window.__silent(e); return false; }
}
/* 在整份 store（自建夹 + 订阅）里找一条收藏，返回 { item, box, sub } */
function __ctxFavFindItem(itemId, boxId) {
  var nid = Number(itemId) || 0;
  if (!nid) return null;
  try {
    var st = window.__favStore ? window.__favStore() : null;
    if (!st) return null;
    var boxes = st.boxes || [], subs = st.subs || [];
    /* 指定了夹就先在它里面找，找不到再全量找（收藏卡可能在订阅视图里） */
    var i, j, arr;
    for (i = 0; i < boxes.length; i++) {
      if (boxId && String(boxes[i].id) !== String(boxId)) continue;
      arr = boxes[i].items || [];
      for (j = 0; j < arr.length; j++) { if (Number(arr[j].id) === nid) return { item: arr[j], box: boxes[i], sub: null }; }
    }
    for (i = 0; i < boxes.length; i++) {
      arr = boxes[i].items || [];
      for (j = 0; j < arr.length; j++) { if (Number(arr[j].id) === nid) return { item: arr[j], box: boxes[i], sub: null }; }
    }
    for (i = 0; i < subs.length; i++) {
      arr = subs[i].items || [];
      for (j = 0; j < arr.length; j++) { if (Number(arr[j].id) === nid) return { item: arr[j], box: null, sub: subs[i] }; }
    }
  } catch (e) { if (window.__silent) window.__silent(e); }
  return null;
}
/* 活的资源（列表里有就用活的，标题/价格/简介才是最新的） */
function __ctxLiveProduct(id) {
  var pool = window.__shopProducts ? window.__shopProducts() : [];
  var nid = Number(id) || 0;
  for (var i = 0; i < pool.length; i++) { if (Number(pool[i] && pool[i].id) === nid) return pool[i]; }
  return null;
}

/* ================= A① 加入对比 / 查看对比 ================= */
var __CMP_KEY = 'wnzyq_cmp';
var __CMP_MAX = 3;
function __ctxCmpRead() {
  try {
    var a = JSON.parse(sessionStorage.getItem(__CMP_KEY) || '[]');
    if (!Array.isArray(a)) return [];
    return a.filter(function (x) { return x && Number(x.id); }).slice(0, __CMP_MAX);
  } catch (e) { return []; }
}
function __ctxCmpWrite(list) {
  try { sessionStorage.setItem(__CMP_KEY, JSON.stringify((list || []).slice(0, __CMP_MAX))); return true; }
  catch (e) { if (window.__silent) window.__silent(e); return false; }
}
function __ctxCmpCount() { return __ctxCmpRead().length; }
window.__ctxCmpCount = __ctxCmpCount;
/* 加入对比：最多 3 个；已在列表里的不重复加 */
function __ctxCmpAdd(p) {
  var id = Number(p && p.id || 0);
  if (!id) { __ctxToast2('这条拿不到', 'info'); return; }
  var list = __ctxCmpRead();
  for (var i = 0; i < list.length; i++) {
    if (Number(list[i].id) === id) { __ctxToast2('已在对比列表', 'info'); return; }
  }
  if (list.length >= __CMP_MAX) { __ctxToast2('最多对比 ' + __CMP_MAX + ' 个', 'info'); return; }
  list.push({ id: id, title: String(p.title || ''), price: Number(p.price || 0), cid: Number(p.cid || 0) });
  __ctxCmpWrite(list);
  __ctxToast2('已加入对比（' + list.length + '/' + __CMP_MAX + '）', 'success');
}
window.__ctxCmpAdd = function (p) { __ctxCmpAdd(p); };
/* 对比弹窗：并排三列，价格/分类一眼比出来；可单条移出、可整单清空 */
function __ctxCmpShow() {
  var list = __ctxCmpRead();
  if (list.length < 2) { __ctxToast2('至少对比 2 个', 'info'); return; }
  var mask = null;
  try {
    mask = document.createElement('div');
    mask.className = 'modal-mask ctx-cmp-modal';
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    var cols = list.map(function (it) {
      var live = __ctxLiveProduct(it.id);
      var title = String((live && live.title) || it.title || ('资源' + it.id));
      var price = Number((live && live.price != null ? live.price : it.price) || 0);
      var cid = Number((live && live.cid) || it.cid || 0);
      return '<div class="cmp-col">'
        + '<div class="cmp-t">' + __ctxEsc(title) + '</div>'
        + '<div class="cmp-r"><span>价格</span><b>' + (price > 0 ? ('¥' + price) : '免费') + '</b></div>'
        + '<div class="cmp-r"><span>分类</span><b>' + __ctxEsc(__ctxCatName(cid)) + '</b></div>'
        + '<button type="button" class="btn-ghost cmp-del" data-cmp-del="' + Number(it.id) + '">移出对比</button>'
        + '</div>';
    }).join('');
    mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-lg,680px)">'
      + '<button type="button" class="modal-close-x" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
      + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">资源对比</div></div>'
      + '<div class="cmp-grid">' + cols + '</div>'
      + '<div class="fav-menu-actions"><button type="button" class="modal-close" data-cmp-clear>清空对比</button></div>'
      + '</div></div>';
    document.body.appendChild(mask);
    mask.classList.add('open');
    if (window.lockBodyScroll) window.lockBodyScroll(true);
  } catch (e) { if (window.__silent) window.__silent(e); if (mask && mask.parentNode) mask.parentNode.removeChild(mask); return; }
  function close() {
    try { if (mask.parentNode) mask.parentNode.removeChild(mask); } catch (e) { if (window.__silent) window.__silent(e); }
    if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
  }
  function repaint() {
    /* 简单可靠：整块重画（最多 3 列，代价可以忽略） */
    close();
    if (__ctxCmpCount() >= 2) __ctxCmpShow();
    else __ctxToast2('对比已清空', 'info');
  }
  mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
  var x = mask.querySelector('.modal-close-x');
  if (x) x.addEventListener('click', close);
  var dels = mask.querySelectorAll('[data-cmp-del]');
  for (var i = 0; i < dels.length; i++) {
    dels[i].addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var id = Number(this.getAttribute('data-cmp-del')) || 0;
      __ctxCmpWrite(__ctxCmpRead().filter(function (x2) { return Number(x2.id) !== id; }));
      repaint();
    });
  }
  var clr = mask.querySelector('[data-cmp-clear]');
  if (clr) clr.addEventListener('click', function () {
    __ctxCmpWrite([]);
    close();
    __ctxToast2('对比已清空', 'info');
  });
}
window.__ctxCmpShow = __ctxCmpShow;

/* ================= A② / C③ 复制全文 ================= */
/* 口径（派单原文）：【标题】\n价格：¥X\n简介：…\n链接：https://wnzyq.pages.dev/shop?pid=N */
function __ctxCopyFull(p, desc) {
  var id = Number(p && p.id || 0);
  if (!id) { __ctxToast2('这条拿不到', 'info'); return; }
  var live = __ctxLiveProduct(id) || {};
  var title = String((p && p.title) || live.title || '').trim();
  var price = Number((p && p.price != null ? p.price : live.price) || 0);
  var d = String(desc == null ? (live.desc || '') : desc).replace(/\s+/g, ' ').trim();
  if (d.length > 80) d = d.slice(0, 80) + '…';
  var text = '【' + title + '】' + String.fromCharCode(10)
    + '价格：¥' + price + String.fromCharCode(10)
    + '简介：' + (d || '暂无简介') + String.fromCharCode(10)
    + '链接：https://wnzyq.pages.dev/shop?pid=' + id;
  if (window.__ctxCopyText) window.__ctxCopyText(text, '全文已复制');
  else __ctxToast2('复制失败', 'error');
}
window.__ctxCopyFull = __ctxCopyFull;

/* ================= B① 设为默认 ================= */
/* 【默认夹】不参与数据层（不进 wnzyq_fav），单独一个 key：wnzyq_fav_default = boxId。
   下次打开收藏弹窗直接进这个夹（openFavModal 里读它）。 */
function __ctxFavDefault(boxId) {
  var box = __ctxFavBoxOf(boxId);
  if (!box) { __ctxToast2('收藏夹不见了', 'info'); return false; }
  try {
    localStorage.setItem('wnzyq_fav_default', String(boxId || ''));
    __ctxToast2('已设为默认夹', 'success');
    return true;
  } catch (e) { if (window.__silent) window.__silent(e); __ctxToast2('设置失败，请重试', 'error'); return false; }
}
window.__ctxFavDefault = __ctxFavDefault;
function __ctxFavIsDefault(boxId) {
  try { return String(localStorage.getItem('wnzyq_fav_default') || '') === String(boxId || ''); } catch (e) { return false; }
}
window.__ctxFavIsDefault = __ctxFavIsDefault;

/* ================= B② 锁定 / 解除锁定 ================= */
/* 锁定只拦【删除】，不拦【清空/改名/移动】——锁的是"这个夹别没了"，不是"别动它"。 */
function __ctxFavLockToggle(boxId) {
  var box = __ctxFavBoxOf(boxId);
  if (!box) { __ctxToast2('收藏夹不见了', 'info'); return null; }
  var next = !box.locked;
  box.locked = next;
  if (!__ctxFavStoreSave()) { box.locked = !next; __ctxToast2('保存失败，请重试', 'error'); return null; }
  __ctxToast2(next ? '已锁定此夹' : '已解除锁定', 'success');
  return next;
}
window.__ctxFavLockToggle = __ctxFavLockToggle;

/* ================= B③ 分享卡片（canvas 出 PNG） ================= */
var __CARD_W = 640, __CARD_H = 780;
function __ctxFavCardPaint(box, items, link) {
  var cv = document.createElement('canvas');
  cv.width = __CARD_W; cv.height = __CARD_H;
  var g = cv.getContext('2d');
  if (!g) { __ctxToast2('这张卡片画不出来', 'error'); return; }
  function draw(qrImg) {
    try {
      var C = __CARD_W;
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, __CARD_W, __CARD_H);
      /* 顶部品牌条 */
      g.fillStyle = '#1976D2'; g.fillRect(0, 0, C, 8);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      /* 夹名（过长截断，不留半截字） */
      var nm = String(box.name || '收藏夹');
      if (nm.length > 14) nm = nm.slice(0, 14) + '…';
      g.fillStyle = '#1f2b3a';
      g.font = '600 30px system-ui, "Microsoft YaHei", sans-serif';
      g.fillText('【' + nm + '】', C / 2, 84);
      g.fillStyle = '#6b7684';
      g.font = '20px system-ui, "Microsoft YaHei", sans-serif';
      g.fillText('共 ' + items.length + ' 条收藏', C / 2, 132);
      /* 分隔线 */
      g.strokeStyle = '#e6ecf3'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(48, 168); g.lineTo(C - 48, 168); g.stroke();
      /* 前 3 条标题：左对齐、超出截断 */
      g.textAlign = 'left';
      g.font = '22px system-ui, "Microsoft YaHei", sans-serif';
      var topN = items.slice(0, 3);
      for (var i = 0; i < topN.length; i++) {
        var t = String((topN[i] && topN[i].title) || '（资源已下架）');
        if (t.length > 20) t = t.slice(0, 20) + '…';
        g.fillStyle = '#1976D2';
        g.fillText((i + 1) + '.', 52, 218 + i * 54);
        g.fillStyle = '#1f2b3a';
        g.fillText(t, 92, 218 + i * 54);
      }
      if (items.length > 3) {
        g.fillStyle = '#8a97a6';
        g.font = '19px system-ui, "Microsoft YaHei", sans-serif';
        g.fillText('还有 ' + (items.length - 3) + ' 条', 92, 218 + 3 * 54); /* v791：去掉省略号，规范全站禁… */
      }
      var qs = 220;
      var qy = 400;
      if (qrImg) {
        g.fillStyle = '#ffffff'; g.fillRect((C - qs) / 2 - 8, qy - 8, qs + 16, qs + 16);
        g.drawImage(qrImg, (C - qs) / 2, qy, qs, qs);
      }
      g.textAlign = 'center';
      g.fillStyle = '#8a97a6';
      g.font = '18px system-ui, "Microsoft YaHei", sans-serif';
      g.fillText('长按图片识别，查看收藏夹', C / 2, qrImg ? (qy + qs + 52) : (qy + 40));
      var dataUrl = cv.toDataURL('image/png');
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = '收藏卡片-' + String(box.name || '收藏夹').replace(/[\\\/:*?"<>|\r\n\t]/g, '').slice(0, 30) + '-' + __ctxYmd() + '.png';
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { if (a.parentNode) a.parentNode.removeChild(a); } catch (e) { if (window.__silent) window.__silent(e); } }, 400);
      __ctxToast2('卡片已保存', 'success');
    } catch (e) { if (window.__silent) window.__silent(e); __ctxToast2('这张卡片画不出来', 'error'); }
  }
  if (link && window.__genQrPng) {
    window.__genQrPng(link, 300, function (qrUrl) {
      if (!qrUrl) { draw(null); return; }
      var im = new Image();
      im.onload = function () { draw(im); };
      im.onerror = function () { draw(null); };
      im.src = qrUrl;
    });
  } else {
    draw(null);
  }
}
function __ctxFavCard(boxId) {
  var box = __ctxFavBoxOf(boxId);
  if (!box) { __ctxToast2('收藏夹不见了', 'info'); return; }
  var items = (box.items || []).slice().sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
  if (!items.length) { __ctxToast2('该收藏夹暂无内容', 'info'); return; }
  /* 有分享码就带着二维码出图（扫一下就能看到这个夹）；没有就先申请一个，
     申请失败也不挡出图 —— 没有二维码的卡片照样能发。 */
  if (box.shareCode) { __ctxFavCardPaint(box, items, __ctxFavLink(box.shareCode)); return; }
  if (!window.__favPostShareFn) { __ctxFavCardPaint(box, items, ''); return; }
  window.__favPostShareFn(box, function (code) {
    if (!code) { __ctxFavCardPaint(box, items, ''); return; }
    if (window.__favSetBoxShareCode) window.__favSetBoxShareCode(box.id, code);
    __ctxFavCardPaint(box, items, __ctxFavLink(code));
  });
}
window.__ctxFavCard = __ctxFavCard;

/* ================= B④ 统计概览 ================= */
/* toast 口径：共 N 条 ・ M 个分类 ・ 最早 X ・ 最新 Y */
function __ctxFavStat(boxId) {
  var box = __ctxFavBoxOf(boxId);
  if (!box) { __ctxToast2('收藏夹不见了', 'info'); return; }
  var items = box.items || [];
  if (!items.length) { __ctxToast2('该收藏夹暂无内容', 'info'); return; }
  var n = 0, min = 0, max = 0, cats = {}, m = 0, k;
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    n++;
    var ck = String(Number(it.cid) || 0);
    if (!cats[ck]) { cats[ck] = 1; m++; }
    var t = Number(it.at) || 0;
    if (t > 0) { if (!min || t < min) min = t; if (t > max) max = t; }
  }
  __ctxToast2('共 ' + n + ' 条 ・ ' + m + ' 个分类 ・ 最早 ' + __ctxYmd(min) + ' ・ 最新 ' + __ctxYmd(max), 'info');
}
window.__ctxFavStat = __ctxFavStat;

/* ================= B⑤ 重排此夹（按分类分组） ================= */
/* 同 cid 的挨在一起；组间按【条数多的在前】，组内仍按收藏时间倒序（新的在前）。
   排完把口径落盘成 cat —— 否则 renderFavGrid 下一帧就按 at 重排回去，看着像没反应。 */
function __ctxFavRegroup(boxId) {
  var box = __ctxFavBoxOf(boxId);
  if (!box) { __ctxToast2('收藏夹不见了', 'info'); return -1; }
  var items = (box.items || []).slice();
  if (items.length < 2) return items.length;
  var groups = {}, order = [], first = {}, i, k;
  for (i = 0; i < items.length; i++) {
    k = String(Number(items[i] && items[i].cid) || 0);
    if (!groups[k]) { groups[k] = []; order.push(k); first[k] = i; }
    groups[k].push(items[i]);
  }
  order.sort(function (a, b) {
    var d = groups[b].length - groups[a].length;
    return d !== 0 ? d : (first[a] - first[b]);
  });
  var out = [];
  for (i = 0; i < order.length; i++) {
    k = order[i];
    groups[k].sort(function (x, y) { return (Number(y.at) || 0) - (Number(x.at) || 0); });
    out = out.concat(groups[k]);
  }
  box.items = out;
  __ctxFavSortModeWrite(box.id, 'cat');
  if (!__ctxFavStoreSave()) { __ctxToast2('排序失败，请重试', 'error'); return -1; }
  if (window.__renderFavModal) window.__renderFavModal();
  return out.length;
}
window.__ctxFavRegroup = __ctxFavRegroup;

/* ================= C① 置顶此卡 ================= */
/* 口径：把 at 改成当前时间（排最前）。为了"点了就一定在最前"，
   除了改 at 还把它挪到 items[0] 并把排序口径落成 time —— 在【按名称排】【按分类重排】
   之后点置顶也有确定结果，不会出现"点了却还在中间"。 */
function __ctxFavPin(itemId, boxId) {
  var hit = __ctxFavFindItem(itemId, boxId);
  if (!hit) { __ctxToast2('这条不在收藏里', 'info'); return false; }
  var item = hit.item;
  item.at = Date.now();
  if (hit.box) {
    var arr = hit.box.items || [];
    var idx = arr.indexOf(item);
    if (idx > 0) { arr.splice(idx, 1); arr.unshift(item); }
    hit.box.items = arr;
    __ctxFavSortModeWrite(hit.box.id, 'time');
  } else if (hit.sub) {
    var sarr = hit.sub.items || [];
    var sidx = sarr.indexOf(item);
    if (sidx > 0) { sarr.splice(sidx, 1); sarr.unshift(item); }
    hit.sub.items = sarr;
  }
  if (!__ctxFavStoreSave()) { __ctxToast2('置顶失败，请重试', 'error'); return false; }
  if (window.__renderFavModal) window.__renderFavModal();
  __ctxToast2('已置顶', 'success');
  return true;
}
window.__ctxFavPin = __ctxFavPin;

/* ================= C② 编辑备注 ================= */
/* 备注允许留空（留空＝清除）。用独立小弹窗而不是 __favPrompt：
   那个是改夹名用的（maxlength=12 且不许空），拿来写备注会被截断。 */
function __ctxFavNoteSave(itemId, boxId, note) {
  var hit = __ctxFavFindItem(itemId, boxId);
  if (!hit) { __ctxToast2('这条不在收藏里', 'info'); return false; }
  var t = String(note == null ? '' : note).replace(/\s+/g, ' ').trim().slice(0, 40);
  if (t) hit.item.note = t;
  else { try { delete hit.item.note; } catch (e) { hit.item.note = ''; } }
  if (!__ctxFavStoreSave()) { __ctxToast2('保存失败，请重试', 'error'); return false; }
  if (window.__renderFavModal) window.__renderFavModal();
  __ctxToast2('备注已保存', 'success');
  return true;
}
window.__ctxFavNoteSave = __ctxFavNoteSave;
function __ctxFavNoteEdit(itemId, boxId, cur) {
  /* 第三参没传时自己去数据层取现备注（右键菜单只传 id / boxId，避免多一处重复查找） */
  if (cur == null || cur === '') {
    var hit0 = __ctxFavFindItem(itemId, boxId);
    cur = (hit0 && hit0.item && hit0.item.note) ? hit0.item.note : '';
  }
  var mask = null;
  try {
    mask = document.createElement('div');
    mask.className = 'modal-mask fav-prompt-modal';
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
      + '<button type="button" class="modal-close-x" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
      + '<div class="modal-content"><div class="modal-title-row"><div class="modal-title">编辑备注</div></div>'
      + '<input type="text" class="fav-name-input" maxlength="40" placeholder="给这条写句话（留空即清除）">'
      + '<div class="fav-menu-actions"><button type="button" class="alert-ok" data-note-ok>保存</button></div>'
      + '</div></div>';
    document.body.appendChild(mask);
    mask.classList.add('open');
    if (window.lockBodyScroll) window.lockBodyScroll(true);
  } catch (e) { if (window.__silent) window.__silent(e); if (mask && mask.parentNode) mask.parentNode.removeChild(mask); return; }
  var input = mask.querySelector('.fav-name-input');
  if (input) input.value = String(cur || '');
  setTimeout(function () { try { if (input) input.focus({ preventScroll: true }); } catch (e) { try { input && input.focus(); } catch (e2) { if (window.__silent) window.__silent(e2); } } }, 60);
  function close() {
    try { if (mask.parentNode) mask.parentNode.removeChild(mask); } catch (e) { if (window.__silent) window.__silent(e); }
    if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
  }
  function ok() { var v = String(input ? input.value : ''); close(); __ctxFavNoteSave(itemId, boxId, v); }
  mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
  var x = mask.querySelector('.modal-close-x');
  if (x) x.addEventListener('click', close);
  var ob = mask.querySelector('[data-note-ok]');
  if (ob) ob.addEventListener('click', ok);
  if (input) input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); ok(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
}
window.__ctxFavNoteEdit = __ctxFavNoteEdit;

/* ================= C④ 查看来源 ================= */
function __ctxFavSource(itemId, boxId) {
  var hit = __ctxFavFindItem(itemId, boxId);
  var cid = 0;
  if (hit && hit.item) cid = Number(hit.item.cid) || 0;
  else {
    var live = __ctxLiveProduct(itemId);
    if (live) cid = Number(live.cid) || 0;
  }
  __ctxToast2('来自分类：' + __ctxCatName(cid), 'info');
}
window.__ctxFavSource = __ctxFavSource;

/* ================= D① 排除此类（反向筛选） ================= */
/* 排除集合挂在 window.__exCats（{'12':1}）上：不进 url、不写盘、刷新即恢复。
   排除一个一级分类时，连带把它的所有下级一起排除 —— 否则【排除了数码软件，
   子类里的东西还在】这种半截结果更让人困惑。 */
function __ctxExclIdsOf(cid) {
  var out = {}, c = Number(cid) || 0, i;
  if (!c) return out;
  out[String(c)] = 1;
  var cats = window.__shopCategories ? window.__shopCategories() : [];
  var changed = true, guard = 0;
  while (changed && guard++ < 12) {
    changed = false;
    for (i = 0; i < cats.length; i++) {
      var id = Number(cats[i] && cats[i].id) || 0;
      var pid = Number(cats[i] && cats[i].parent_id) || 0;
      if (id && !out[String(id)] && out[String(pid)]) { out[String(id)] = 1; changed = true; }
    }
  }
  return out;
}
/* 直通式过滤：排除集合为空时原样返回（与原来逐行一致） */
function __ctxExclFilter(list) {
  var ex = window.__exCats;
  if (!ex || !list || !list.length) return list;
  var keys = [], k;
  for (k in ex) { if (ex[k]) keys.push(k); }
  if (!keys.length) return list;
  return list.filter(function (p) { return !ex[String(Number(p && p.cid) || 0)]; });
}
window.__ctxExclFilter = __ctxExclFilter;
var __exBarEl = null;
function __ctxExclKeys() {
  var ex = window.__exCats || {}, keys = [], k;
  for (k in ex) { if (ex[k]) keys.push(k); }
  return keys;
}
/* 排除条：告诉用户"现在少了东西"，并给一键恢复的出口（否则像丢了资源） */
function __ctxExclSyncBar() {
  var keys = __ctxExclKeys();
  if (!keys.length) {
    if (__exBarEl && __exBarEl.parentNode) __exBarEl.parentNode.removeChild(__exBarEl);
    __exBarEl = null;
    return;
  }
  if (!__exBarEl) {
    try {
      __exBarEl = document.createElement('div');
      __exBarEl.id = 'exBar';
      __exBarEl.className = 'batch-bar sim-bar ex-bar';
      __exBarEl.setAttribute('role', 'toolbar');
      __exBarEl.setAttribute('aria-label', '分类排除');
      __exBarEl.innerHTML = '<span class="batch-num">已排除 0 类</span>'
        + '<button type="button" class="batch-btn is-ghost" data-ex-clear>恢复排除</button>';
      __exBarEl.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-ex-clear]') : null;
        if (b) __ctxExclClear();
      });
      var g = document.getElementById('productGrid');
      if (g && g.parentNode) g.parentNode.insertBefore(__exBarEl, g);
      else document.body.appendChild(__exBarEl);
    } catch (e) { if (window.__silent) window.__silent(e); __exBarEl = null; return; }
  }
  var n = __exBarEl.querySelector('.batch-num');
  if (n) {
    /* 文案按【用户点过的那几个分类】说，不按展开后的 cid 个数说 ——
       排一个【流量卡】连它的下级一起排，是 2 个 cid、但用户只点了 1 个类，
       写成【已排除 2 类】会让人以为多排了一个。 */
    var names = (window.__exCatNames || []).map(function (x) { return '【' + x.name + '】'; });
    n.textContent = !names.length ? ('已排除 ' + keys.length + ' 类')
      : (names.length === 1 ? ('已排除' + names[0]) : ('已排除' + names[0] + '等 ' + names.length + ' 类'));
  }
}
function __ctxExclClear() {
  window.__exCats = {};
  window.__exCatNames = [];
  __ctxExclSyncBar();
  if (window.__shopRerender) window.__shopRerender();
  __ctxToast2('已恢复筛选', 'info');
}
window.__ctxExclClear = __ctxExclClear;
function __ctxCatExcl(cid, name) {
  var c = Number(cid) || 0;
  if (!c) { __ctxToast2('【全部】不能排除', 'info'); return false; }
  var ids = __ctxExclIdsOf(c), k;
  window.__exCats = window.__exCats || {};
  for (k in ids) { if (ids[k]) window.__exCats[k] = 1; }
  /* 记下【用户点掉的是哪几个类】（只用于提示文案，不参与过滤） */
  var list = window.__exCatNames || (window.__exCatNames = []);
  var dup = false;
  for (var li = 0; li < list.length; li++) { if (Number(list[li].cid) === c) { dup = true; break; } }
  if (!dup) list.push({ cid: c, name: String(name || __ctxCatName(c)) });
  __ctxExclSyncBar();
  if (window.__shopRerender) window.__shopRerender();
  __ctxToast2('已排除【' + String(name || __ctxCatName(c)) + '】', 'success');
  return true;
}
window.__ctxCatExcl = __ctxCatExcl;

/* ================= D② 统计数量 ================= */
/* 数的是【本页已加载到的资源】里属于这个分类（含下级）的条数。
   列表是分页拉取的，所以这里说【个资源】而不是"全部"——口径与用户眼前看到的一致。 */
function __ctxCatCount(cid, name) {
  var c = Number(cid) || 0;
  var pool = window.__shopProducts ? window.__shopProducts() : [];
  var n = 0, i;
  if (!c) n = pool.length;
  else {
    var ids = __ctxExclIdsOf(c);
    for (i = 0; i < pool.length; i++) { if (ids[String(Number(pool[i] && pool[i].cid) || 0)]) n++; }
  }
  __ctxToast2('【' + String(name || __ctxCatName(c)) + '】共 ' + n + ' 个资源', 'info');
}
window.__ctxCatCount = __ctxCatCount;

/* ================= D③ 收起全部 ================= */
/* 把所有【展开着】的子分类栏收回去：二级分类栏 + 一级分类栏。
   做法是点它们自己的三角键 —— 动画/箭头/指示线全走既有那一条路，不另写一份。 */
function __ctxCollapseAll() {
  var done = 0;
  function fold(barId, togId, flagName) {
    var bar = document.getElementById(barId);
    var tog = document.getElementById(togId);
    if (!bar || !tog) return;
    if (!bar.classList.contains('expanded')) return;
    try { tog.click(); done++; } catch (e) { if (window.__silent) window.__silent(e); }
  }
  fold('subCategoryBar', 'subCatToggle');
  fold('categoryBar', 'catToggle');
  __ctxToast2(done ? '已收起分类栏' : '分类都已收起', 'info');
}
window.__ctxCollapseAll = __ctxCollapseAll;

})();


/* v768（QA D2 实测）：这两个函数原来被写在【移出收藏】的点击回调**内部**，
   只有用户点过一次【移出收藏】才会挂到 window —— 于是【移动收藏】【批量移到】
   在正常路径下永远拿到 undefined（点了没反应）。现在提到模块级，载入即就绪。 */
window.__favMoveItem = function (itemId, toBoxId) {
 try {
 var key = 'wnzyq_fav';
 var raw = JSON.parse(localStorage.getItem(key) || '{}');
 var boxes = raw.boxes || [];
 var item = null;
 boxes.forEach(function (b) {
 var arr = b.items || [];
 for (var i = 0; i < arr.length; i++) {
 if (Number(arr[i].id) === Number(itemId)) { item = arr[i]; arr.splice(i, 1); break; }
 }
 });
 if (!item) return false;
 var to = null;
 for (var j = 0; j < boxes.length; j++) { if (boxes[j].id === toBoxId) { to = boxes[j]; break; } }
 if (!to) return false;
 to.items = to.items || [];
 for (var k = 0; k < to.items.length; k++) { if (Number(to.items[k].id) === Number(itemId)) return true; }
 to.items.unshift(item);
 localStorage.setItem(key, JSON.stringify(raw));
 if (window.__favReload) window.__favReload();
 return true;
 } catch (e) { if (window.__silent) window.__silent(e); return false; }
};

/* v768（QA 实测）：【移出收藏】一直在调 window.__favRemoveItem，但这个函数**从来没定义过** ——
   等于那条路一直是坏的（fallback 到 __favToggle 才勉强有动静）。这里补上真实现。 */
window.__favRemoveItem = function (boxId, itemId) {
 try {
 var key = 'wnzyq_fav';
 var raw = JSON.parse(localStorage.getItem(key) || '{}');
 var boxes = raw.boxes || [];
 var hit = false;
 boxes.forEach(function (b) {
 if (boxId && b.id !== boxId) return;
 var arr = b.items || [];
 for (var i = 0; i < arr.length; i++) {
 if (Number(arr[i].id) === Number(itemId)) { arr.splice(i, 1); hit = true; break; }
 }
 });
 if (hit) { localStorage.setItem(key, JSON.stringify(raw)); if (window.__favReload) window.__favReload(); }
 return hit;
 } catch (e) { if (window.__silent) window.__silent(e); return false; }
};
