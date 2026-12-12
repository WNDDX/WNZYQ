/* admin-shell.js —— 外壳：登录态、顶栏页签切换、视图切换、通用净化函数
 注：v539 按"主要内容"改的名（原来是 admin-1..5，按行数切）。真正按功能拆分是另一件事，
 所以文件里仍可能有跨模块的代码，改之前先全文搜一下函数名。 */
/* v346 条1/12：后台按功能拆分 第1/5 段（由原 admin.js 物理切分；为支持拆分，已去掉最外层"圈屋"包裹，逻辑与拆分前一致） */
/* v336（条7）：变量圈屋开始 */
 /* ============================================
 管理页逻辑
 ============================================ */

 // ---------- 登录按钮事件委托兜底：即使下方任意脚本运行时出错，登录按钮依然可用 ----------
 document.addEventListener('click', function (e) {
 var b = e.target && e.target.closest ? e.target.closest('#loginBtn') : null;
 if (b && !window.__loginDirect && typeof doLogin === 'function') { try { doLogin(); } catch (err) { if (window.__silent) window.__silent(err); } }
 });

 /* ================= v783（老板第 5-② 条，全系统）：选中项自动"居中滚入" =================
  老板原话：「像编辑器还有收藏里面有，公告那种……全系统全面去找，都要做到选中的那个不会自动滚到
  可见位置（如果它在横向列表深处，得自己滑过去找）」。

  一处实现、全站共用（ui-common.js 这一轮由 fix-ctx 在改，所以放在页面脚本里，避免两边撞车）：
  · 不认死选择器清单 —— 从元素往上找【第一个真的横向溢出】的祖先（overflow-x:auto/scroll 且 scrollWidth 超出）；
    找不到就什么都不做，不溢出的容器绝不白跳一下；
  · 已经在可视带内 → 一动不动（用户滑到哪就是哪，不抢）；
  · 不在可视带内 → 滚到容器正中，smooth；给 touch 用户把"深处那颗"直接送到眼前。
  覆盖：顶部 4 页签、设置页分组导航、统计区间、采集窗页签、富文本工具条、命令面板等所有
  「横向滚动 + 选中态」的组合；另有 __centerSweep() 兜底"进页面就恢复上次选中项"。 */
 if (!window.__scrollIntoCenter) {
  window.__scrollIntoCenter = function (el) {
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
  };
 }
 if (!window.__centerSweep) {
  window.__centerSweep = function (root) {
   var list = null;
   try {
    list = (root || document).querySelectorAll('.active, .on, .is-active, .selected, [aria-selected="true"], [aria-current]');
   } catch (eQ) { return; }
   for (var i = 0; i < list.length; i++) {
    try { window.__scrollIntoCenter(list[i]); } catch (e0) {}
   }
  };
  try {
   /* 点击任何"选中某项"之后补一次（类名在点击处理里先更新，这里延后一帧再量） */
   document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest(
     '[role="tab"], .tab, .set-nav button, .extc-tab, .rte-btn, .variant-tab, .time-btn, .cp-item, .logs-rbtn, .view-btn'
    ) : null;
    if (!t) return;
    /* 两次：0ms + 320ms（点完可能重渲染/有过渡，重渲染会重建节点，一次不够；采集窗页签实测） */
    setTimeout(function () { try { if (window.__scrollIntoCenter) window.__scrollIntoCenter(t); } catch (e0) {} }, 0);
    /* 320ms 那次改成整页扫一遍：点完可能重渲染（节点被换掉），旧节点 rect 全是 0，扫一遍才对得上 */
    setTimeout(function () { try { if (window.__centerSweep) window.__centerSweep(); } catch (e1) {} }, 320);
   }, false);
   setTimeout(function () { window.__centerSweep(); }, 900);
   setTimeout(function () { window.__centerSweep(); }, 2500);
   window.addEventListener('resize', function () { window.__centerSweep(); });
  } catch (eSweep) { if (window.__silent) window.__silent(eSweep); }
 }

 document.addEventListener('keydown', function (e) {
 if (e.key === 'Enter') { var ae = document.activeElement; if (ae && (ae.id === 'loginUser' || ae.id === 'loginPass') && !window.__loginDirect && typeof doLogin === 'function') { try { doLogin(); } catch (err) { if (window.__silent) window.__silent(err); } } }
 /* v409 条4：管理页弹窗统一接 Esc——此前管理页弹窗按 Esc 完全无反应（前台弹窗都支持，行为不一致）。
 关最上层打开的弹窗：模拟点它的 ×（走 data-close 委托，草稿丢弃等分支原样生效） */
 if (e.key === 'Escape') {
 var _open = document.querySelectorAll('.modal-mask.open');
 if (!_open.length) return;
 var _top = _open[_open.length - 1];
 var _x = _top.querySelector('.modal-close-x[data-close], .modal-close[data-close]');
 if (_x) { try { _x.click(); } catch (err) { if (window.__silent) window.__silent(err); } }
 }
 });

 // R180（用户 09-16）：根因→密码输入框缺可见性切换；修法→追加眼睛图标按钮（R209 用户 09-19 00:34：登录框恢复 09-16 结构时一并恢复）
 // R209（用户 09-19 00:34）：根因→修法
 // R217 条3（老板 09-21）：两态黑白 SVG——旧实现点击后换成 🙈/👁 彩色 emoji（R215 只换了静态态），
 // 现在点击前后都是 stroke=currentColor 的黑白线条图标：开眼=显示密码、眼+斜线=隐藏密码
 // R231（用户 09-21 23:38）条9：rte 放大/还原按钮 ⛶/🗕 emoji 换全站统一 stroke 2px 线性 SVG（样式 .rte-zoom-ico 见 admin.css）
 var RTE_SVG_MAX = '<svg class="rte-zoom-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>';
 var RTE_SVG_MIN = '<svg class="rte-zoom-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/></svg>';
 var PWD_EYE_OPEN_SVG = '<svg class="pwd-eye-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 5C7 5 2.73 8.11 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5C21.27 8.11 17 5 12 5zm0 12.5c-3.04 0-5.5-2.46-5.5-5.5S8.96 6.5 12 6.5 17.5 8.96 17.5 12 15.04 17.5 12 17.5zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>'; /* R285 条15：小眼睛统一实心画风（与下箭头实心三角一套体系） */
 var PWD_EYE_OFF_SVG = '<svg class="pwd-eye-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 5C7 5 2.73 8.11 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5C21.27 8.11 17 5 12 5zm0 12.5c-3.04 0-5.5-2.46-5.5-5.5S8.96 6.5 12 6.5 17.5 8.96 17.5 12 15.04 17.5 12 17.5zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/><path d="M4.47 3.06 20.94 19.53l-1.41 1.41L3.06 4.47z"/></svg>';
 /* R304 P18（用户 09-30 02:00 拍板【列表和管理页用小图】）：小图 URL 由原图派生——图仓图片
 （/img/images//uuid.ext）的固定小图为同目录 uuid_t.webp（上传封面时前端 canvas 生成、
 与原图同请求一起存储；后台 loadProducts 后自动给存量旧图补生成，见 backfillCoverThumbs）。
 外链图派生不出小图，原样返回，读取侧无差别处理。 */

 // v296（用户 10-04 02:44）：安全修复——把 shop.js 的 sanitizeHTML 复用到 admin.js
 // 富文本展示前过滤恶意代码（script/事件/javascript:协议/expression样式等）
 function sanitizeHTML(html) { return window.__sanitizeHTML ? window.__sanitizeHTML(html) : ""; } /* v336 条4：与前台同一套标准 */
 var thumbOf = function (url) { return window.__thumbOf(url); }; /* v356 条22：合并至公共层唯一源 */

 /* R304 P18（用户 09-30 02:00）：存量旧图自动补生成小图——管理页拉到列表后，对本页图仓封面
 逐张探测派生小图是否存在：HEAD 200 记 localStorage 下次跳过；404 → 下载原图 canvas 生成
 （最大边 400px、webp、质量 0.8）→ POST /api/admin/upload-image（mode=thumb）补传到同目录
 uuid_t.webp。全链路静默：任何失败不影响界面，下次访问再试；每次最多处理一页 20 张。 */
 function backfillCoverThumbs(list) {
 try {
 var seen = {};
 try { (JSON.parse(localStorage.getItem('wnzyq_thumb_ok') || '[]') || []).forEach(function (u) { seen[u] = 1; }); } catch (e0) { if (window.__silent) window.__silent(e0); }
 var urls = [];
 (list || []).forEach(function (p) {
 var u = String((p && p.img) || '');
 if (/^\/img\/images\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp|gif)$/i.test(u) && !seen[u] && urls.indexOf(u) < 0) urls.push(u);
 });
 if (!urls.length) return;
 var markOk = function (u) {
 try {
 var arr = JSON.parse(localStorage.getItem('wnzyq_thumb_ok') || '[]') || [];
 if (arr.indexOf(u) < 0) { arr.push(u); if (arr.length > 500) arr = arr.slice(-500); localStorage.setItem('wnzyq_thumb_ok', JSON.stringify(arr)); }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 };
 urls.slice(0, 20).forEach(function (u) {
 fetch(thumbOf(u), { method: 'HEAD', cache: 'no-store' }).then(function (r) {
 if (r && r.ok) { markOk(u); return null; }
 if (!r || r.status !== 404) return null; /* 网络异常：下次进后台再试 */
 return fetch(u, { cache: 'no-store' }).then(function (ir) { return (ir && ir.ok) ? ir.blob() : null; }).then(function (blob) {
 if (!blob) return null;
 return new Promise(function (resolve) {
 var objUrl = URL.createObjectURL(blob);
 var im = new Image();
 im.onload = function () {
 try {
 var scale = Math.min(1, 400 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
 var w = Math.max(1, Math.round(im.naturalWidth * scale)), h = Math.max(1, Math.round(im.naturalHeight * scale));
 var c = document.createElement('canvas');
 c.width = w; c.height = h;
 c.getContext('2d').drawImage(im, 0, 0, w, h);
 URL.revokeObjectURL(objUrl);
 c.toBlob(function (tb) { resolve(tb || null); }, 'image/webp', 0.8);
 } catch (e1) { URL.revokeObjectURL(objUrl); resolve(null); }
 };
 im.onerror = function () { URL.revokeObjectURL(objUrl); resolve(null); };
 im.src = objUrl;
 });
 }).then(function (tb) {
 if (!tb) return null;
 var fd = new FormData();
 fd.append('mode', 'thumb');
 fd.append('base', u.replace(/^\/img\//, ''));
 fd.append('file', tb, 'thumb.webp');
 return fetch('/api/admin/upload-image', { method: 'POST', body: fd, credentials: 'include' }).then(function (r2) {
 if (r2 && r2.ok) markOk(u);
 }).catch(function () {});
 });
 }).catch(function () {});
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 function togglePwdVisibility() {
 var pwd = document.getElementById('loginPass');
 var btn = document.getElementById('pwdToggleBtn');
 if (!pwd || !btn) return;
 if (pwd.type === 'password') { pwd.type = 'text'; btn.innerHTML = PWD_EYE_OFF_SVG; btn.setAttribute('aria-label', '隐藏密码'); }
 else { pwd.type = 'password'; btn.innerHTML = PWD_EYE_OPEN_SVG; btn.setAttribute('aria-label', '显示密码'); }
 }

 // v306（用户 10-05 02:24）：修改密码弹窗小眼睛复用登录页 SVG 图标
 function toggleModalPwdVisibility(inputId, btnId) {
 var pwd = document.getElementById(inputId);
 var btn = document.getElementById(btnId);
 if (!pwd || !btn) return;
 if (pwd.type === 'password') { pwd.type = 'text'; btn.innerHTML = PWD_EYE_OFF_SVG; btn.setAttribute('aria-label', '隐藏密码'); }
 else { pwd.type = 'password'; btn.innerHTML = PWD_EYE_OPEN_SVG; btn.setAttribute('aria-label', '显示密码'); }
 }

 // ---------- R156（用户 20:30）：时间显示统一转北京时间 ----------
 // 根因：D1 的 datetime('now') 存的是 UTC，绑定设备弹窗/统计最近动直接原样展示，
 // 比北京时间早 8 小时（用户 20:18 绑定却显示 12:18）。
 // 修法：展示层统一按 UTC+8 换算（固定偏移，不依赖浏览器时区），历史行也是 UTC 口径，全量一致。
 window.__utcToLocal = function (ts) {
 if (!ts || typeof ts !== 'string') return ts || '-';
 var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/.exec(ts.trim());
 if (!m) return ts;
 var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + 8 * 3600 * 1000);
 var p2 = function (n) { return String(n).padStart(2, '0'); };
 return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds());
 };
 // ---------- 全站统一：图片/视频加载失败 → 感叹号占位（与其它页面一致） ----------
 /* v450：占位图实时读公共层 getter（去掉加载期快照，切主题后占位块跟着换） */
 document.addEventListener('error', function (e) {
 var t = e.target;
 if (!t || !t.tagName) return;
 if (t.tagName === 'IMG' && !t.dataset.fh && !t.dataset.lf) { /* v345 条3：由页面自己接管的图片不抢 */
 t.dataset.fh = '1';
 t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail');
 t.style.display = 'block'; t.style.opacity = '1';
 } else if (t.tagName === 'VIDEO' && !t.dataset.fh) {
 t.dataset.fh = '1';
 // R137（用户 18:14）：视频失败用视频兜底卡（点击新窗口打开原链接），与前台 makeVideoFallback 同款；
 // 不再替换成图片感叹号占位——视频失败该是视频失败的占位样式。无地址视频直接移除（与前台 R91 口径一致）
 var _vu = t.getAttribute('src') || t.currentSrc || '';
 var _inRte = !!(t.closest && t.closest('[contenteditable=\"true\"]'));
 if (_vu) {
 var vf = document.createElement('div');
 vf.className = 'video-fallback';
 // R144（用户 23:50）：兜底卡是按键不是可编辑内容——落在富文本编辑器（contenteditable）内时
 // 必须整体锁定不可编辑，点击就是"新窗口播放"按键行为；全系统两处生成点同步（shop.js 同款）
 vf.setAttribute('contenteditable', 'false');
 // R147（用户 00:56）：编辑器内的卡必须可删除（否则坏视频卡删不掉）——
 // 记录原始地址 data-vsrc（保存时还原成 video 标签，内容不被卡污染）+ 卡右上角加删除键
 if (_inRte) vf.setAttribute('data-vsrc', _vu);
 var vl = document.createElement('a');
 vl.className = 'vf-link';
 vl.href = _vu; vl.target = '_blank'; vl.rel = 'noopener';
 vl.textContent = '点击在新窗口播放视频';
 vf.appendChild(vl);
 if (_inRte) {
 var vd = document.createElement('button');
 vd.type = 'button'; vd.className = 'vf-del'; vd.title = '删除这个视频';
 vd.setAttribute('contenteditable', 'false');
 vd.innerHTML = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>'; /* R285 条17：× 文字符号换固定 SVG */
 vd.addEventListener('click', function (ev) {
 ev.preventDefault(); ev.stopPropagation();
 var card = vd.closest('.video-fallback');
 if (card) {
 var ed = card.closest('[contenteditable=\"true\"]');
 card.remove();
 if (ed) { try { ed.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 }
 });
 vf.appendChild(vd);
 }
 if (t.parentNode) t.parentNode.replaceChild(vf, t);
 } else if (t.parentNode) {
 t.parentNode.removeChild(t);
 }
 }
 }, true);
 document.addEventListener('load', function (e) { var t = e.target; if (!t || !t.tagName || t.tagName !== 'IMG' || t.dataset.fh || t.dataset.lf) return; if (t.naturalWidth === 0 && String(t.getAttribute('src') || '').indexOf('data:') !== 0) { t.dataset.fh = '1'; t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail'); t.style.display = 'block'; t.style.opacity = '1'; } }, true);
 document.querySelectorAll('img').forEach(function (im) { if (im.dataset.lf) return; if (im.complete && im.naturalWidth === 0 && im.getAttribute('src') && im.getAttribute('src').indexOf('data:') !== 0) { im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; } });

 // ---------- DOM ----------
 window.__adminLoggedIn = false; /* v365 条4：开机即明确未登录（守卫依据，不再依赖样式状态） */
 var loginView = document.getElementById('loginView');
 var mainView = document.getElementById('mainView');
 var loginUser = document.getElementById('loginUser');
 var loginPass = document.getElementById('loginPass');
 var loginBtn = document.getElementById('loginBtn');
 var logoutBtn = document.getElementById('logoutBtn');

 // 资源编辑弹窗
 var editMask = document.getElementById('editMask');
 var editTitle = document.getElementById('editTitle');
 var fTitle = document.getElementById('fTitle');
 var fCid = document.getElementById('fCid');
 var fDesc = document.getElementById('fDesc');
 var fDetail = document.getElementById('fDetail');
 var fImg = document.getElementById('fImg');
 var fContactUrl = document.getElementById('fContactUrl');
 /* v8xx（老板：编辑资源里的专属客服「自定义弹窗」开关 + 名称 / 副标题 / 按键文字）：
    与 fContactUrl 同一批取（defer 脚本跑在解析完之后，取得到），admin-edit.js 直接读这几个全局。
    ⚠ 按键文字框叫 fContactBtnText 不叫 fContactBtn —— edContactBtn 已经是那颗绿色预览键，
      两者绝不能同名，否则点预览会读到输入框。 */
 var fContactCustom = document.getElementById('edContactCustom');
 var fContactTitle = document.getElementById('edContactTitle');
 var fContactSub = document.getElementById('edContactSub');
 var fContactBtnText = document.getElementById('edContactBtnText');
 var fPrice = document.getElementById('fPrice');
 var fSort = document.getElementById('fSort');
 var fOnline = document.getElementById('fOnline');
 var saveProductBtn = document.getElementById('saveProductBtn');
 var editCancel = document.getElementById('editCancel');
 var addVariantBtn = document.getElementById('addVariantBtn');
 var variantListEl = document.getElementById('variantList');

 // 分类编辑弹窗
 var catMask = document.getElementById('catMask');
 var catModalTitle = document.getElementById('catModalTitle');
 var catName = document.getElementById('catName');
 var catSort = document.getElementById('catSort');
 var catParentWrap = document.getElementById('catParentWrap');
 var catHidden = document.getElementById('catHidden');
 var catOk = document.getElementById('catOk');
 var catCancel = document.getElementById('catCancel'); var catDraftPending = false, catDraftFor = null;
 // ===== 关键按钮事件委托兜底：确保【新增分类】任何情况下都能打开对应弹窗 =====
 // v383：设置客服兜底（openContactSetting）随旧 contactMask 弹窗退役——设置信息三键在 admin-4 自带监听
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('#addCatBtn, #addAnnBtn') : null;
 if (!btn) return;
 if (btn.id === 'addCatBtn') { try { if (!document.getElementById('catMask').classList.contains('open')) openCatEdit(null); } catch (e) { try { document.getElementById('catMask').classList.add('open'); } catch (e2) { if (window.__silent) window.__silent(e2); } } }
 else if (btn.id === 'addAnnBtn') { try { addNewAnnouncement(); } catch (e) { if (window.__silent) window.__silent(e); } }
 });

 // 通用输入弹窗
 var inputMask = document.getElementById('inputMask');
 var inputTitle = document.getElementById('inputTitle');
 var inputTip = document.getElementById('inputTip');
 var inputValue = document.getElementById('inputValue');
 var inputOk = document.getElementById('inputOk');
 var inputCancel = document.getElementById('inputCancel');
 var inputCallback = null;

 function showInput(title, tip, placeholder, callback, defaultValue, uploadKind) {
 /* v362 条1：登录守卫——登录层还开着时，任何业务弹窗（输入/确认/编辑/类型/分类/客服）一律不放行 */
 try {
 if (window.__adminLoggedIn !== true) { if (window.__silent) window.__silent(new Error('guard:login')); return { close: function () {} }; } /* v365 条4：守卫改专用标志位（原依赖 style.display，开机空值态有歧义） */
 } catch (e) {}
 inputTitle.textContent = title || '请输入';
 inputTip.innerHTML = tip || '';
 inputValue.placeholder = placeholder || '请输入内容'; /* R285 条38：兜底口径【动作+对象】 */
 inputValue.value = defaultValue || '';
 inputCallback = callback;
 // R36：媒体插入统一弹窗——uploadKind('image'/'video') 时显示输入框右侧的本地上传按钮，
 // 网络地址与本地上传共用这一个输入框；弹窗关闭后按钮随 CSS 隐藏（#inputMask:not(.open)）
 // v320（用户 10-05 22:37）：uploadKind='file' 时启用文件弹窗分支
 var fileExtras = document.getElementById('fileInputExtras');
 if (uploadKind === 'file') {
 inputRow.classList.add('has-upload');
 inputUploadBtn.textContent = '上传本地文件';
 inputUploadBtn.dataset.kind = 'file';
 if (fileExtras) fileExtras.style.display = 'block';
 } else if (uploadKind) {
 inputRow.classList.add('has-upload');
 inputUploadBtn.textContent = uploadKind === 'video' ? '上传本地视频' : '上传本地图片';
 inputUploadBtn.dataset.kind = uploadKind;
 if (fileExtras) fileExtras.style.display = 'none';
 } else {
 inputRow.classList.remove('has-upload');
 if (fileExtras) fileExtras.style.display = 'none';
 }
 inputMask.classList.add('open');
 setTimeout(function () { inputValue.focus(); }, 100);
 }
 /* v768：把输入弹窗挂到 window——后台右键【修改价格】等外部模块要用同一个弹窗，
    不能各自再造一个 prompt（原生 prompt 不会跟随主题、手机上还会被键盘顶变形）。 */
 window.showInput = window.showInput || showInput;

 // R36：本地上传按钮——选文件 → 上传 → 链接填进输入框 → 自动确定插入
 inputUploadBtn.addEventListener('click', function () {
 var kind = inputUploadBtn.dataset.kind;
 // v328（用户 10-06 15:37）：文件上传分支——点按钮直接弹文件选择框（可多选），极简无二级菜单
 if (kind === 'file') {
 var inp = document.createElement('input');
 inp.type = 'file'; inp.multiple = true;
 inp.addEventListener('change', function () {
 var files = Array.from(inp.files || []);
 var editor = __rte.editor || document.getElementById('fDetail');
 processLocalFiles(files, editor, null);
 });
 inp.click();
 return;
 }
 var inp = document.createElement('input');
 inp.type = 'file';
 if (kind === 'video') inp.accept = 'video/mp4,video/webm,video/quicktime';
 else inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
 inp.addEventListener('change', function () {
 var f = inp.files && inp.files[0];
 if (!f) return;
 var _origText = inputUploadBtn.textContent;
 inputUploadBtn.disabled = true;
 var cancelBtn = null;
 /* v351：原【取消键 + 百分比文字】由统一队列面板接管（面板自带取消 × 与失败重试） */
 var done = function (url, note) {
 inputUploadBtn.disabled = false;
 if (cancelBtn && cancelBtn.parentNode) cancelBtn.parentNode.removeChild(cancelBtn);
 // R307：size_limit 死分支已清（全系统上传大小限制均已取消，上传链不再产生该标记）
 if (url) {
 inputUploadBtn.textContent = '✓ 完成';
 inputUploadBtn.style.background = 'var(--green-strong)';
 setTimeout(function () { inputUploadBtn.textContent = _origText; inputUploadBtn.style.background = ''; }, 1200);
 inputValue.value = url;
 if (note) toast(note, 'info');
 inputOk.click(); // 上传完成自动确定（等于手填链接后点确定）
 } else {
 inputUploadBtn.textContent = _origText;
 }
 };
 /* v351 A1-A3：本地上传统一走队列面板——进度条（不显示百分比）/ 可取消 / 失败可重试；图片、视频、文件同一套 */
 window.__upman.run(f, kind === 'video' ? 'video' : 'file', {
 onDone: function (url) { done(url); },
 onFail: function () {
 inputUploadBtn.disabled = false;
 inputUploadBtn.textContent = _origText;
 },
 onCancel: function () {
 inputUploadBtn.disabled = false;
 inputUploadBtn.textContent = _origText;
 }
 });
 });
 inp.click();
 });

 var __inputBusy = false;
 function _resetInputBtn() {
 if (window.__btnIdle) window.__btnIdle(inputOk); else inputOk.textContent = '确定'; /* v686：统一复原，不再手写 textContent */
 inputOk.disabled = false;
 __inputBusy = false;
 }
 window.closeInput = function () {
 _resetInputBtn();
 inputMask.classList.remove('open');
 };
 inputOk.addEventListener('click', function () {
 if (__inputBusy) return;
 var val = inputValue.value;
 inputOk.disabled = true;
 if (window.__btnBusy) window.__btnBusy(inputOk, '处理中');
 __inputBusy = true;
 var _timer = setTimeout(function () { _resetInputBtn(); inputMask.classList.remove('open'); }, 10000);
 var _done = function () { clearTimeout(_timer); window.closeInput(); };
 if (inputCallback) { var cb = inputCallback; inputCallback = null; cb(val, _done); }
 });
 inputCancel.addEventListener('click', function () {
 if (__inputBusy) return;
 try { if (window.__fcSweepEdit) window.__fcSweepEdit(inputMask); } catch (e) {} /* v354：丢弃输入弹窗=这次传的没用上的文件追删（后端核对引用，绝不误删） */
 inputMask.classList.remove('open');
 inputCallback = null;
 });
 inputMask.addEventListener('click', function (e) {
 if (__inputBusy) return;
 if (e.target === this) { this.classList.remove('open'); inputCallback = null; } // R217：恢复点外关闭（R215 误删）
 });
 inputValue.addEventListener('keydown', function (e) {
 if (e.key === 'Enter') inputOk.click();
 });

 // 类型编辑弹窗
 var variantMask = document.getElementById('variantMask');
 var variantModalTitle = document.getElementById('variantModalTitle');
 var vName = document.getElementById('vName');
 var vTitle = document.getElementById('vTitle'); // R148：类型标题（前台类型信息栏第一行，空=回退名称）
 /* v333 清理：这里原本取 id="vDesc"（页面里根本没有这个元素，真正的类型说明编辑器是 id="vDescEditor"），
 而且这个变量声明之后从来没被用过 —— 属于陈旧残留，直接删除。 */
 var vHidden = document.getElementById('vHidden');
 // 类型图片/视频已并入“类型描述”编辑器，不再单独设字段
 var vContactUrl = document.getElementById('vContactUrl');
 var vPrice = document.getElementById('vPrice');
 var vSort = document.getElementById('vSort');
 var variantOk = document.getElementById('variantOk');
 var variantCancel = document.getElementById('variantCancel');

 // v294（用户 10-04 02:14）：223 价格输入校验——只能数字和最多一个小数点，过滤非法字符
 function __sanitizePriceInput(el) {
 if (!el) return;
 el.addEventListener('input', function () {
 var v = this.value;
 var hasDot = false;
 var out = '';
 for (var i = 0; i < v.length; i++) {
 var ch = v.charAt(i);
 if (ch >= '0' && ch <= '9') { out += ch; }
 else if (ch === '.' && !hasDot) { out += ch; hasDot = true; }
 }
 if (v !== out) this.value = out;
 });
 }
 __sanitizePriceInput(fPrice);
 __sanitizePriceInput(vPrice);

 // 改密码弹窗

 // 占位图统一使用 window.WN_MEDIA_FALLBACK（见上方定义），IMG_PLACEHOLDER 保留兼容旧引用
 var IMG_PLACEHOLDER = null; // v450：快照作废，引用处已改用 window.WN_MEDIA_FALLBACK
 var state = {
 categories: [],
 products: [],
 editingId: null,
 editingProduct: null,
 variants: [], // 当前编辑资源的类型列表
 editingVariantId: null,
 catEditingId: null,
 statsDays: 1, // R33：统计默认选 1 天档（用户要求）；最大可查30天
 catExpanded: {}, prodSelected: {}, catSelected: {}, // 分类展开/收起状态 + 资源/分类勾选（切换标签后保留）
 };

 // R276：admin 页 sessionStorage 缓存（刷新秒显 + 后台 diff 更新）
 function __getAdminCache() {
 try { var c = JSON.parse(sessionStorage.getItem('wnzyq_admin_data') || '{}'); return c || {}; } catch (e) { return {}; }
 }
function __setAdminCache(obj) {
 try { sessionStorage.setItem('wnzyq_admin_data', JSON.stringify(obj)); } catch (e) { if (window.__silent) window.__silent(e); }
}
/* v635（QA 实测缺陷A）：后台业务缓存的唯一清除入口。
 原问题：__setAdminCache 把 products/categories/settings/stats 全量写进 sessionStorage，
 但缓存里没有【这是谁的】标记，也没人在退出时清它 —— 同一标签页换账号后，
 下一任账号在登录状态请求回来之前就能从缓存看到上一任的整套真实资源列表（标题/价格/创建人）。
 口径：**退出登录、登录成功各清一次**（双闸），只清含业务数据的键；
 纯 UI 偏好（筛选条件 wnzyq_filter_mem、滚动位置 wnzyq_admin_scroll_y）保留。 */
window.__clearAdminCache = function () {
 try { sessionStorage.removeItem('wnzyq_admin_data'); } catch (e) { if (window.__silent) window.__silent(e); } /* 资源/分类/设置/统计全量快照 */
 try { sessionStorage.removeItem('wnzyq_admin_bindings'); } catch (e) { if (window.__silent) window.__silent(e); } /* 资源码绑定清单：同样是业务数据 */
};
 function __saveAdminState() {
 __setAdminCache({
 products: state.products,
 categories: state.categories,
 settings: state.settings || {},
 statsOverview: state.statsOverview,
 statsOverviewPrev: state.statsOverviewPrev,
 statsTrend: state.statsTrend,
 statsTrendPrev: state.statsTrendPrev,
 statsDays: state.statsDays,
 statByProduct: state.statByProduct,
 statByCategory: state.statByCategory,
 statRecent: state.statRecent,
 version: state._homeVersion || '',
 _cacheFormat: 'sch' + String((window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4), // v346 条4：缓存格式标记改读全站常量（原硬编码 v317，与前台 CACHE_SCHEMA 两套并存）
 timestamp: Date.now()
 });
 }

 // ---------- toast 轻提示 ----------
 /* R231（用户 09-21 23:38）条11：跟资源页同款队列——抽公共到 ui-common.js window.uiToast
 （排队逐条展示，每条 2s + 0.3s 淡出），观感 .ui-toast 公共类带下落入场；
 原【新顶掉旧】单条模式废弃。error 红，success/info 走默认蓝 */
 function toast(msg, type) { window.uiToast(msg, type); }
 window.toast = toast;
 window.showToast = window.showToast || toast; /* v346 条1/14：公共层多处判断 window.showToast，后台此前只挂 toast → 提示静默失效；这里补挂同名，两边统一 */

 // ---------- 通用确认弹窗 ----------
 var confirmCallback = null;
 var confirmCancelCallback = null;
 /* v521（自检工具抓到的真 bug）：showConfirm 一直是本文件局部函数，
 而 admin-import / 采集模块调用的是 window.showConfirm —— 实际是 undefined，
 于是【删除确认】要么静默跳过、要么直接执行（危险）。这里挂到全局，确认框才真的会弹。 */
 window.showConfirm = showConfirm;
 function showConfirm(title, msg, callback, cancelCallback) {
 document.getElementById('confirmTitle').textContent = title || '操作确认';
 document.getElementById('confirmMsg').textContent = msg || '';
 confirmCallback = callback;
 confirmCancelCallback = cancelCallback || null;
 try { if (window.__adminLoggedIn !== true) { if (window.__silent) window.__silent(new Error('guard:login')); return; } } catch (e0) {} /* v365 条4：守卫改专用标志位 */
 document.getElementById('confirmMask').classList.add('open');
 }
 var __confirmBusy = false;
 function _resetConfirmBtn() {
 var okBtn = document.getElementById('confirmOk');
 if (window.__btnIdle) window.__btnIdle(okBtn); else okBtn.textContent = '确定'; /* v686：统一复原 */
 okBtn.disabled = false;
 __confirmBusy = false;
 }
 window.closeConfirm = function () {
 _resetConfirmBtn();
 document.getElementById('confirmMask').classList.remove('open');
 };
 // R307 U5（用户 09-30）：请求失败/超时那一刻立即停转——输入/确认弹窗的确定按钮立即复位，
 // 不再空转到 10 秒；失败提示由调用方既有逻辑先弹出来，弹窗本身保持 10 秒自动关
 // （比 8 秒请求超时晚 2 秒，让失败提示先弹、弹窗再关）
 window.__maskBusyReset = function () {
 try { if (__inputBusy) _resetInputBtn(); } catch (e) { if (window.__silent) window.__silent(e); }
 try { if (__confirmBusy) _resetConfirmBtn(); } catch (e) { if (window.__silent) window.__silent(e); }
 };
 document.getElementById('confirmOk').addEventListener('click', function () {
 if (__confirmBusy) return;
 var okBtn = document.getElementById('confirmOk');
 var _origText = okBtn.textContent;
 okBtn.disabled = true;
 if (window.__btnBusy) window.__btnBusy(okBtn, '处理中');
 __confirmBusy = true;
 var _timer = setTimeout(function () { _resetConfirmBtn(); document.getElementById('confirmMask').classList.remove('open'); }, 10000);
 var _done = function () { clearTimeout(_timer); window.closeConfirm(); };
 if (confirmCallback) { var cb = confirmCallback; confirmCallback = null; confirmCancelCallback = null; cb(_done); }
 });
 document.getElementById('confirmCancel').addEventListener('click', function () {
 if (__confirmBusy) return;
 document.getElementById('confirmMask').classList.remove('open');
 if (confirmCancelCallback) { var cb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; cb(); }
 else { confirmCallback = null; confirmCancelCallback = null; }
 });
 document.getElementById('confirmMask').addEventListener('click', function (e) {
 if (__confirmBusy) return;
 if (e.target === this) { // R217：恢复点外关闭（R215 误删）——点外=取消，与取消键同口径
 this.classList.remove('open');
 if (confirmCancelCallback) { var cb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; cb(); }
 else { confirmCallback = null; confirmCancelCallback = null; }
 }
 });

 // 滚动锁已取消（用户要求恢复自由滚动）：不再锁定页面滚动，弹窗/编辑器放大时页面仍可自由滚动
 (function () { window.__syncBodyLock = function () {}; window.__syncBodyLock(); })();
 (function () {
 function _r(){ document.querySelectorAll('.rte-editor.rte-large').forEach(function(e){ e.classList.remove('rte-large'); e.style.top=''; e.style.height=''; }); document.querySelectorAll('.rte-toolbar-large').forEach(function(e){ e.classList.remove('rte-toolbar-large'); }); document.querySelectorAll('.rte-zoom-on').forEach(function(e){ e.classList.remove('rte-zoom-on'); e.innerHTML=RTE_SVG_MAX; }); document.body.classList.remove('rte-zooming'); /* v382 条5：同步撤遮罩 */ if(window.__rteRO&&window.__rteRO.disconnect){ try{ window.__rteRO.disconnect(); }catch (e) { if (window.__silent) window.__silent(e); } } } // R231 条9：emoji→SVG
 window.__resetRteAll=_r;
 // R144（用户 23:52）：放大态重置只挂在"编辑器宿主弹窗"关闭时——原实现对任意弹窗打开都重置，
 // 导致放大态下点插入图片/视频（inputMask 打开）编辑器就自动缩小；inputMask 层级本就高于放大态
 // （ui-common.css #inputMask z-index 6002 > rte-large 6000），插入操作全程保持放大
 ['editMask','variantMask','annMask'].forEach(function(id){
 var m = document.getElementById(id); if (!m) return;
 new MutationObserver(function(){ if (!m.classList.contains('open')) _r(); }).observe(m, { attributes: true, attributeFilter: ['class'] });
 });
})();
 // ========== R248：全系统【编辑中】检测 + localStorage 草稿保护（防自动刷新丢内容） ==========
 (function () {
 var DRAFT_KEY = 'wnzyq_editing_draft';
 // 检测当前是否有编辑中状态（弹窗打开且内容有改动）
 window.__isEditing = function () {
 if (document.getElementById('editMask') && document.getElementById('editMask').classList.contains('open')) return true;
 if (document.getElementById('variantMask') && document.getElementById('variantMask').classList.contains('open')) return true;
 if (document.getElementById('annMask') && document.getElementById('annMask').classList.contains('open')) return true;
 return false;
 };
 // 保存所有编辑中内容到 localStorage（供刷新前调用）
 window.__saveEditingDraft = function () {
 try {
 var drafts = [];
 // 公告弹窗草稿
 if (document.getElementById('annMask') && document.getElementById('annMask').classList.contains('open')) {
 try { if (typeof flushAnnEdit === 'function') flushAnnEdit(); } catch (e) { if (window.__silent) window.__silent(e); }
 var _ac = stateAnn && stateAnn.curId ? stateAnn.list.find(function (x) { return x.id === stateAnn.curId; }) : null;
 drafts.push({ type: 'ann', curId: stateAnn ? stateAnn.curId : null, list: stateAnn ? JSON.parse(JSON.stringify(stateAnn.list)) : null, mode: document.getElementById('annMode') ? document.getElementById('annMode').value : null });
 }
 // 资源编辑弹窗草稿
 if (document.getElementById('editMask') && document.getElementById('editMask').classList.contains('open')) {
 try { if (typeof saveDraft === 'function') saveDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
 drafts.push({ type: 'edit', data: __editDrafts ? JSON.parse(JSON.stringify(__editDrafts)) : null });
 }
 // 类型编辑弹窗草稿（若未来需要可扩展）
 if (document.getElementById('variantMask') && document.getElementById('variantMask').classList.contains('open')) {
 /* v333 修：原取 id="vDesc"（不存在）→ _ve 恒为 null，类型弹窗的草稿保护等于没生效
 （写了一半的类型说明不会被暂存，刷新/误关即丢）。改成真正的编辑器 id。 */
 var _ve = document.getElementById('vDescEditor');
 drafts.push({ type: 'variant', id: (typeof state !== 'undefined' && state.editingVariantId) || null, name: document.getElementById('vName') ? document.getElementById('vName').value : '', title: document.getElementById('vTitle') ? document.getElementById('vTitle').value : '', desc: _ve ? _ve.innerHTML : '' });
 }
 /* v383：客服弹窗草稿随 contactMask 退役（设置信息为面板直存） */
 if (drafts.length) localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), drafts: drafts }));
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 // 恢复草稿（页面加载后调用），返回是否恢复了内容
 window.__restoreEditingDraft = function () {
 try {
 var raw = localStorage.getItem(DRAFT_KEY); if (!raw) return false;
 var pkg = JSON.parse(raw); if (!pkg || !pkg.drafts || !pkg.drafts.length) return false;
 // v294（用户 10-04 02:14）：133 草稿30分钟过期
 if (pkg.savedAt && (Date.now() - pkg.savedAt) > 30 * 60 * 1000) {
 localStorage.removeItem(DRAFT_KEY); return false;
 }
 localStorage.removeItem(DRAFT_KEY);
 var restored = false;
 pkg.drafts.forEach(function (d) {
 if (d.type === 'ann' && typeof stateAnn !== 'undefined' && stateAnn && d.list) {
 stateAnn.list = d.list; stateAnn.loaded = true; stateAnn.curId = d.curId || null;
 stateAnn._draftRestored = true; // R248：标记列表来自草稿恢复，供 openAnnBtn 选中恢复项而非默认公告
 stateAnn._skipNextFlush = true; // R248：跳过恢复后首次 flush，防止 reload 后编辑器里的旧默认内容污染恢复数据
 if (d.mode && document.getElementById('annMode')) { document.getElementById('annMode').value = d.mode; try { syncSelectDisplay(document.getElementById('annMode')); } catch (e) { if (window.__silent) window.__silent(e); } }
 restored = true;
 }
 if (d.type === 'edit' && __editDrafts && d.data) {
 Object.keys(d.data).forEach(function (k) { __editDrafts[k] = d.data[k]; });
 restored = true;
 }
 if (d.type === 'variant' && d.id !== undefined) {
 // variant 草稿在弹窗打开时由 openVariantEdit 自行消费
 try { localStorage.setItem('wnzyq_variant_draft', JSON.stringify(d)); } catch (e) { if (window.__silent) window.__silent(e); }
 restored = true;
 }
 /* v383：contact 草稿恢复随 contactMask 退役 */
 });
 if (restored) setTimeout(function () { try { toast('已恢复编辑中的内容', 'info', 'info', 3000); } catch (e) { if (window.__silent) window.__silent(e); } }, 600);
 return restored;
 } catch (e) { try { localStorage.removeItem(DRAFT_KEY); } catch (e2) { if (window.__silent) window.__silent(e2); } return false; }
 };
 // 清理草稿键（保存成功后调用）
 window.__clearEditingDraft = function () {
 try { localStorage.removeItem(DRAFT_KEY); localStorage.removeItem('wnzyq_variant_draft'); } catch (e) { if (window.__silent) window.__silent(e); }
 /* v706c 备注：这里**故意不**清 `stateAnn._draftRestored`。实测过：本函数在登录/初始化路径上也会被调用，
 一清就会让"跳过 setAnn 重建"的标记提前失效，断言 A 立刻失败（AB16930 被服务器数据顶掉）。
 标记的解除点只放在"公告被保存成功"和"公告被取消丢弃"两处，见 admin-media.js。 */
 };
 /* v705（【失败当成功】专项第 6 条）：把草稿保存真正接上"离开页面"这个时机。
 现状（改之前）：`__saveEditingDraft` 只挂在 **SW controllerchange** 和 **bfcache pageshow** 上，
 后台页**没有 beforeunload / pagehide 调用**（全站 beforeunload 只有前台 shop.js 那条滚动位置）。
 于是 R248 注释里写的"刷新/误关保护"在后台基本不生效 —— 公告面板改完（含显隐切换）直接关标签页或刷新，
 改动就没了，而且没有任何提示。
 修法选了"补上草稿保存"而不是"弹未保存确认框"，理由：
   ・ 面板里"切换条目"有 `flushAnnEdit()` 把内容写回列表、点弹窗外有 `annStash()` 暂存、×/取消是**明确的丢弃语义**（`__annDiscard`）——
   这三条路径本来就不丢数据，再弹确认框等于否定既有语义、还多一层打扰；
   ・ 真正会丢的只有"关页/刷新"，而这件事已经有现成机制（`__saveEditingDraft` + `__restoreEditingDraft` 支持 ann/edit/variant），
   只是没被调用。补调用是改动最小、风险最低的做法，也不改任何交互。
   ・ 30 分钟过期、恢复时给一次 toast，都是现有行为，不新增。 */
 try {
 window.addEventListener('pagehide', function () {
 try { window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
})();
 // 弹窗右上角×按钮统一关闭（事件委托）
 document.addEventListener('click', function (e) {
 var closeBtn = e.target.closest('.modal-close-x, .modal-close[data-close]');
 if (closeBtn && closeBtn.dataset.close) {
 var mask = document.getElementById(closeBtn.dataset.close);
 /* v708b（同一 bug 的三个副本）：`__closeMaskTop(mask,{keep:true})`（Esc / 点遮罩）会先置
 `window.__draftKeep = keep` 再**替用户点一下 × 按钮**，于是"点外面"会走进这里。
 原来这三条分支无条件丢弃草稿 → 用户想"先放着"的内容被当成"点 ×"丢掉。
 伪造象：这三个弹窗的输入框是常驻 DOM，关窗只去 class，重开时字还在，看起来"草稿保住了"，
 但草稿标记位（catDraftPending / variantDraftPending / localStorage 草稿键）已经被清。
 现在按 `__draftKeep` 分流：暂存路径保留草稿，真点 × 才丢弃。三者机制不同，分别处理：
 editMask 的草稿在 localStorage（clearDraft 清存储）；catMask / variantMask 是内存标记位。 */
 if (closeBtn.dataset.close === 'editMask') { if (!window.__draftKeep) { try { clearDraft(); } catch (e) { if (window.__silent) window.__silent(e); } } } // ×=取消：丢弃草稿；点外(暂存)=保留
 if (closeBtn.dataset.close === 'catMask') { if (!window.__draftKeep) { catDraftPending = false; catDraftFor = null; } } // ×=丢弃；点外=保留
 if (closeBtn.dataset.close === 'variantMask') { if (!window.__draftKeep) { variantDraftPending = false; variantDraftFor = null; } } // ×=丢弃；点外=保留
 if (closeBtn.dataset.close === 'annMask') {
 /* v708（P0 修"点外变丢弃"，根因实测定位）：
 `__closeMaskTop(mask,{keep:true})`（Esc / 点遮罩走这条）会把"这次是暂存路径"写到 `window.__draftKeep`，
 然后**替用户点一下 × 按钮**；而这里原来无条件 `__annDiscard()` —— 于是"点面板外面"被当成了"点 ×"，
 用户想"先放着"的内容被整套丢弃（实测 16 次里 11 次、我那 3 次全中）。
 现在按 `__draftKeep` 分流：暂存路径 → `__annStash()`；真点 × → `__annDiscard()`。 */
 try {
 if (window.__draftKeep && window.__annStash) window.__annStash();
 else window.__annDiscard();
 } catch (e) { if (window.__silent) window.__silent(e); }
 } // ×=取消：R145 全量恢复（数据+编辑器+频率+列表），见 annDiscard
 /* v383：contactMask ×关闭分支随旧弹窗退役 */
 if (closeBtn.dataset.close === 'pwdMask') { var _o=document.getElementById('oldPwd'),_n=document.getElementById('newPwd'),_c=document.getElementById('confirmPwd'); if(_o)_o.value=''; if(_n)_n.value=''; if(_c)_c.value=''; } // ×=取消：清空密码框
 if (mask) {
 mask.classList.remove('open');
 // R111：输入弹窗×=丢弃——清输入+清回调
 if (closeBtn.dataset.close === 'inputMask') { if (__inputBusy) return; inputCallback = null; try { var _iv = document.getElementById('inputValue'); if (_iv) _iv.value = ''; } catch (e) { if (window.__silent) window.__silent(e); } }
 // R111：确认弹窗×=取消语义——执行取消回调（与点外/Esc 同口径）
 if (closeBtn.dataset.close === 'confirmMask') { if (__confirmBusy) return; if (confirmCancelCallback) { var _ccb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; _ccb(); } else { confirmCallback = null; confirmCancelCallback = null; } }
 }
 }
 });

 /* v333 清理：这段定时器原本被一字不差复制了两遍，两份都各自立即执行 —— 页面里同时跑着两条
 永不停止的 10 分钟定时链，登录满 23 小时后【登录即将过期】会连弹两次。现在只留这一条。 */
 // v294（用户 10-04 02:14）：131 登录23小时后提示即将过期
 (function checkSessionExp() {
 try {
 var lat = localStorage.getItem('wnzyq_login_at');
 if (lat) {
 var elapsed = Date.now() - Number(lat);
 var twentyThreeHours = 23 * 60 * 60 * 1000;
 var twentyFourHours = 24 * 60 * 60 * 1000;
 if (elapsed >= twentyThreeHours && elapsed < twentyFourHours) {
 toast('登录即将过期', 'warning');
 }
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 setTimeout(checkSessionExp, 10 * 60 * 1000); // 每10分钟检查一次
 })();
 // ---------- 通用请求（自动带 token，401 自动跳登录） ----------
 // 滚动锁已取消（用户要求恢复自由滚动）：即使 ui-common.js 未加载，也不再拦截 touchmove/wheel
 if (!window.lockBodyScroll) {
 window.lockBodyScroll = function (lock) {
 if (lock) { document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'; }
 else { document.body.style.overflow = ''; document.documentElement.style.overflow = ''; }
 };
 window.syncBodyLock = function () { window.lockBodyScroll(document.body.style.overflow === 'hidden'); };
 }
 var __apiInFlight = new Map();
 function api(path, opts) {
 opts = opts || {};
 /* v343 条5：后台取数据改走统一通道（与前台同一份核心），保留 15 秒超时与登录过期处理 */
 return window.WNApi.request('/api/' + path, {
 method: opts.method, body: opts.body, cache: opts.cache,
 headers: { 'Content-Type': 'application/json' },
 credentials: 'include', timeout: opts.timeout || 15000,
 /* v654：数据库繁忙（503 + code=DB_BUSY）不许静默失败——5 秒内只提示一次，
 否则一屏十几个请求会弹成一串；同时把卡在忙碌态的弹窗按钮复位。 */
 on503: function () {
 var now = Date.now();
 if (window.__dbBusyToastAt && now - window.__dbBusyToastAt < 5000) return;
 window.__dbBusyToastAt = now;
 try { toast('系统维护中', 'warn'); } catch (e) { if (window.__silent) window.__silent(e); }
 try { if (window.__maskBusyReset) window.__maskBusyReset(); } catch (e2) { if (window.__silent) window.__silent(e2); }
 },
 on401: function () {
 try {
 if (mainView && mainView.style.display !== 'none') {
 /* v614（Y-02）：先把手上的活存下来，再跳登录，回来还能接着填 */
 var kept = 0;
 try { kept = window.__snapOpenForms ? window.__snapOpenForms() : 0; } catch (eS) {}
 toast(kept ? '登录已过期，已暂存填写内容，登录后自动恢复' : '登录已过期，请重新登录', 'error');
 setTimeout(function () { location.reload(); }, kept ? 1600 : 1200);
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 }).then(function (d) {
 if (d && d.ok === false && window.__maskBusyReset) { try { window.__maskBusyReset(); } catch (e) { if (window.__silent) window.__silent(e); } }
 return d;
 });
 }

 // 清除资源和分类的 API 缓存（管理员修改后调用，不阻塞主流程）
 function clearCache() {
 api('admin/clear-cache', { method: 'POST' }).catch(function () {});
 // v314（用户 10-05 15:59）：根因→后端清除缓存后前端内存缓存仍保留旧数据，切换回来显示过期内容；修法→同步清前端内存缓存，下次切换立即走网络拿最新
 __adminProductCache = {};
 __adminProductCacheLoading = {};
 }

 // ---------- R221：复制即换码 ----------
 // 点复制 → 当前码记一条 issued（60 天兑换窗口起算）→ 立即出新码刷新面板
 // vObj：类型对象（含 id / resourceCode）；redraw：发码完成后的重绘回调（失败也调，用于恢复码键文本）
 function __issueCode(vObj, redraw) {
 if (!vObj || !vObj.id) { toast('请先选择资源类型', 'error'); if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } } return; }
 if (window.__issueInFlight) return; /* R231 条26：同一时刻只允许一个发码请求在途（含编辑弹窗等全部调用点） */
 window.__issueInFlight = true;
 api('admin/issue-code', { method: 'POST', body: JSON.stringify({ variantId: vObj.id }) }).then(function (res) {
 window.__issueInFlight = false;
 if (res && res.ok) {
 var ok = window.__shareCopyText ? window.__shareCopyText(res.issuedCode) : false;
 vObj.resourceCode = res.code;
 // R307（用户 09-30）：发码接口不再返回 issues 遗留记录（弹窗表走 bindings 全量查询），此处不再同步
 // 同步缓存里的同 id 类型（资源列表 / 编辑弹窗共用一份数据）
 (state.products || []).forEach(function (p) {
 (p.variants || []).forEach(function (vv) { if (vv && vv.id === vObj.id) { vv.resourceCode = res.code; } });
 });
 (state.variants || []).forEach(function (vv) { if (vv && vv.id === vObj.id) { vv.resourceCode = res.code; } });
 // R227：资源管理页各产品行的码面板当场重绘（含已展开的）——发新码后页面上码的显示立即变新码，不用重新点开
 try {
 var _cps = document.querySelectorAll('.code-picker');
 for (var _i = 0; _i < _cps.length; _i++) {
 var _cp = _cps[_i];
 if (_cp.__renderCodePanel && _cp.__product && _cp.__product.variants) {
 try { _cp.__renderCodePanel(_cp.__product.variants); } catch (e0) { if (window.__silent) window.__silent(e0); }
 }
 }
 } catch (e1) { if (window.__silent) window.__silent(e1); }
 if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } }
 toast(ok ? '新码已生成；旧码已复制，60 天内兑换有效（绑定后设备永久可用）'
 : '新码已生成（复制旧码失败，请手动复制：' + res.issuedCode + '）', 'success');
 } else {
 if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } }
 toast((res && res.msg) || '发码失败', 'error');
 }
 }).catch(function () {
 window.__issueInFlight = false;
 if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } }
 toast('发码失败：网络错误', 'error');
 });
 }
 // 统计页筛选栏重排（独立函数，初始化时执行一次，不依赖 clearCache 调用时机）
 function initStatsFilterBar() { var _g = document.querySelector('#panel-stats .time-filter'); var _wrap = _g && _g.parentNode; var _card = document.getElementById('statCards'); if (_wrap && _card && _wrap.parentNode) { var _bar = document.createElement('div'); _bar.id = 'statsFilterBar'; _bar.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:0 0 14px;background:var(--card-bg,#fff);border-radius:10px; /* v293（用户 10-04 02:14）：054圆角统一→12px不在5档阶梯，改10px跟全站普通按钮/卡片统一 */ padding:12px 16px;box-shadow:var(--shadow-card);'; while (_wrap.firstChild) _bar.appendChild(_wrap.firstChild); _wrap.parentNode.removeChild(_wrap); _card.parentNode.insertBefore(_bar, _card.nextSibling); }
 }

 // ---------- 统一时间选择弹窗（点击输入框弹出；今天/此刻 + 清除 + 确定） ----------
 var dtTarget = null;
 (function initDateTimePicker() {
 var pop = document.createElement('div');
 pop.className = 'dt-pop';
 pop.id = 'dtPop';
 pop.innerHTML =
 '<div class="dt-row">' +
 '<input type="date" id="dtDate" />' +
 '<input type="time" id="dtTime" value="00:00" />' +
 '</div>' +
 '<div class="dt-btns">' +
 '<button type="button" class="dt-now" id="dtNow">当前</button>' +
 '<button type="button" class="dt-ok" id="dtOk">确定</button>' +
 '<button type="button" id="dtClear">清除</button>' +
 '</div>';
 document.body.appendChild(pop);
 var dInput = pop.querySelector('#dtDate');
 var tInput = pop.querySelector('#dtTime');
 function pad(n) { return String(n).padStart(2, '0'); }
 function nowParts() {
 var d = new Date();
 return { date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) };
 }
 function openPicker(field) {
 dtTarget = field;
 var isDateOnly = field.getAttribute('data-dt') === 'date';
 tInput.style.display = isDateOnly ? 'none' : '';
 var cur = field.value || '';
 if (cur) {
 dInput.value = cur.slice(0, 10);
 if (!isDateOnly) tInput.value = (cur.slice(11, 16) || '00:00');
 } else {
 var n = nowParts(); dInput.value = n.date; tInput.value = isDateOnly ? '00:00' : n.time;
 }
 var r = field.getBoundingClientRect();
 pop.classList.add('open');
 var pw = pop.offsetWidth || 300, ph = pop.offsetHeight || 130; /* v381 条6：宽度动态读取（CSS 268→300），钳制不再用过时定值 */
 /* v375 修（老板反馈：点了日期组件时间弹层出格）——按【可视视口】双重钳制：
 手机软键盘弹起时 visualViewport 缩小/上移，旧写法按整个布局视口算，弹层会被顶到键盘底下/屏幕外。
 现在：①宽高取可视视口；②左右上下全部钳在可视区内；③弹层开着时视口变化（键盘弹/收、转屏、滚动）即时重定位。 */
 function __vv() { var v = window.visualViewport; return v ? { w: Math.round(v.width), h: Math.round(v.height), t: Math.round(v.offsetTop), l: Math.round(v.offsetLeft) } : { w: window.innerWidth, h: window.innerHeight, t: 0, l: 0 }; }
 var vv = __vv();
 var left = Math.min(r.left, vv.l + vv.w - pw - 8);
 var top = r.bottom + 6;
 if (top + ph > vv.t + vv.h) top = r.top - ph - 6; // 下方（可视区内）放不下则翻到上方
 left = Math.min(Math.max(left, vv.l + 8), vv.l + vv.w - pw - 8);
 top = Math.min(Math.max(top, vv.t + 8), vv.t + vv.h - ph - 8);
 pop.style.left = left + 'px';
 pop.style.top = top + 'px';
 if (!pop.__vvBound) {
 pop.__vvBound = true;
 var __re = function () { if (pop.classList.contains('open') && dtTarget && dtTarget.isConnected) openPicker(dtTarget); };
 window.addEventListener('resize', __re);
 if (window.visualViewport) window.visualViewport.addEventListener('resize', __re);
 window.addEventListener('scroll', __re, true);
 }
 /* v442 条10 同款补丁：弹窗 modalIn 动画（scale）期间测量会偏——双 rAF 避开起始帧 + 动画结束后再校准一次 */
 requestAnimationFrame(function () { requestAnimationFrame(function () { if (pop.classList.contains('open') && dtTarget && dtTarget.isConnected) openPicker(dtTarget); }); });
 setTimeout(function () { if (pop.classList.contains('open') && dtTarget && dtTarget.isConnected) openPicker(dtTarget); }, 320);
 }
 function closePicker() { pop.classList.remove('open'); dtTarget = null; }
 function commit() {
 if (!dtTarget) return;
 var isDateOnly = dtTarget.getAttribute('data-dt') === 'date';
 var val = dInput.value || '';
 if (val && !isDateOnly) val += ' ' + (tInput.value || '00:00'); // 用空格与 SQLite datetime('now') 格式一致，保证定时比较正确
 dtTarget.value = val;
 dtTarget.dispatchEvent(new Event('input', { bubbles: true }));
 dtTarget.dispatchEvent(new Event('change', { bubbles: true }));
 closePicker();
 }
 // 点击输入框打开（事件委托，动态生成也生效）
 document.addEventListener('click', function (e) {
 var field = e.target.closest ? e.target.closest('.dt-field') : null;
 if (field) { e.preventDefault(); openPicker(field); return; }
 if (!e.target.closest('#dtPop')) closePicker();
 });
 pop.querySelector('#dtNow').addEventListener('click', function () {
 var n = nowParts(); dInput.value = n.date;
 if (dtTarget && dtTarget.getAttribute('data-dt') !== 'date') tInput.value = n.time;
 });
 pop.querySelector('#dtClear').addEventListener('click', function () {
 if (dtTarget) { dtTarget.value = ''; dtTarget.dispatchEvent(new Event('change', { bubbles: true })); }
 closePicker();
 });
 pop.querySelector('#dtOk').addEventListener('click', commit);
 window.addEventListener('resize', closePicker);
 document.addEventListener('focusin', function (e) { var f = e.target && e.target.closest ? e.target.closest('.dt-field') : null; if (f) openPicker(f); });
 })();

 // ---------- 顶栏滚动显隐 + 回到顶部（与资源页统一，rAF 节流，零卡顿） ----------
 (function () {
 var nav = document.querySelector('#mainView .topbar');
 var lastY = window.scrollY || 0, ticking = false;
 function onScroll() {
 var y = window.scrollY || 0;
 if (nav) nav.classList.remove('nav-hidden'); // 顶栏常驻：取消下滑隐藏
 if (backBtn) backBtn.classList.toggle('show', y > 320);
 lastY = y; ticking = false;
 }
 window.addEventListener('scroll', function () {
 if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
 }, { passive: true });
 // 回到顶部按钮（统一风格，半透明、箭头居中）
 var backBtn = document.createElement('button');
 backBtn.type = 'button';
 backBtn.className = 'back-top';
 backBtn.setAttribute('aria-label', '回到顶部');
 backBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 14l5-5 5 5z"/></svg>'; /* R285 条15：上箭头实心化（对齐下箭头实心画风） */
 backBtn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
 document.body.appendChild(backBtn);
 })();

 // ---------- 下拉刷新 → v392-4 统一：手势与胶囊 UI 收归 motion.js（四页唯一源），本页只留刷新动作 ----------
 window.__pullRefresh = {
 refresh: function (done) {
 var loginVisible = document.getElementById('loginView') && document.getElementById('loginView').style.display !== 'none';
 if (loginVisible) { /* R20：登录页下拉刷新=整页重载（未登录无数据面板可刷新） */
 setTimeout(function () { location.reload(); }, 400); return;
 }
 try { if (typeof clearCache === 'function') clearCache(); } catch (e) { if (window.__silent) window.__silent(e); }
 var t = (function () { var x = document.querySelector('.tab.active'); return x ? x.dataset.tab : 'products'; })();
 /* R289：用户主动下拉刷新——进入页面刷新模式，进度条可见 */
 if (window.__enterPageEntryMode) window.__enterPageEntryMode();
 var _rp = [];
 if (t === 'products' && typeof loadProducts === 'function') _rp.push(loadProducts().catch(function () {}));
 else if (t === 'stats' && typeof loadStats === 'function') _rp.push(loadStats(undefined, undefined, 1).catch(function () {}));
 else if (t === 'categories' && typeof loadCategories === 'function') _rp.push(loadCategories().catch(function () {}));
 else if (t === 'settings' && typeof loadSettings === 'function') _rp.push(loadSettings().catch(function () {}));
 Promise.all(_rp).then(function () {
 if (window.__exitPageEntryMode) window.__exitPageEntryMode();
 if (done) done();
 }).catch(function () {
 if (window.__exitPageEntryMode) window.__exitPageEntryMode();
 if (done) done();
 });
 }
 };

 // ---------- Tab 切换 ----------
 document.querySelectorAll('.tab').forEach(function (tab) {
 // R36：跳过没绑 data-tab 的按钮（防止误挂 .tab 类的按钮把 switchTab(undefined) 打成全空内容）
 if (!tab.dataset || !tab.dataset.tab) return;
 tab.addEventListener('click', function () { switchTab(tab.dataset.tab); });
 });

 function switchTab(name) {
 /* v394-45：同步标签页选中态给读屏 */
 try { document.querySelectorAll('.tab[data-tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === name)); }); } catch (e) { if (window.__silent) window.__silent(e); }
 /* v358 S2：离开当前标签页时存滚动位置，进入新标签页恢复（所有状态内容原样回来） */
 try {
 var __cur = document.querySelector('.tab.active');
 if (__cur && __cur.dataset.tab) { window.__tabScroll = window.__tabScroll || {}; window.__tabScroll[__cur.dataset.tab] = window.scrollY || 0; }
 } catch (e) {}
 /* v536：第一次切页签时把分类骨架的原样标记留一份，后面进分类面板可原样复用 */
 try {
 if (window.__catSkelHTML == null) {
 var _cs = document.getElementById('catList');
 var _cr = _cs && _cs.querySelector('.cat-row.admin-skel');
 window.__catSkelHTML = _cr ? _cr.outerHTML : '';
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 document.querySelectorAll('.tab').forEach(function (t) {
 t.classList.toggle('active', t.dataset.tab === name);
 });
 document.getElementById('panel-products').style.display = name === 'products' ? '' : 'none';
 document.getElementById('panel-stats').style.display = name === 'stats' ? '' : 'none';
 document.getElementById('panel-categories').style.display = name === 'categories' ? '' : 'none';
 document.getElementById('panel-settings').style.display = name === 'settings' ? '' : 'none';
 /* R231 条21（用户 09-21 23:38）：切 tab 面板 0.18s 淡入上移——纯视觉层，
 R173 口径不变：只认 __plS 等单条件、不重新拉数据 */
 var __pv = document.getElementById('panel-' + name);
 /* v413 条7：页签切换的【从下滑入】出场动画已按老板要求移除（对齐资源页点分类=内容直接出现，无入场动画） */
 try { if (window.__fsTabLineUpdate) window.__fsTabLineUpdate(true); } catch (e) {} /* v370b：点标签切换，白线滑到新标签下 */
 /* v454（老板反馈：点顶栏页签页面会往下/往上窜一下）：
 原来恢复滚动位置是【等 80ms 再滚】——这 80ms 里新面板已经变矮，浏览器先把 scrollY 夹到面板最大高度（窜一下），
 再被我们滚回去，观感就是闪跳。改成切换瞬间立即定位到该页签的既有位置（没有记录=回顶部），中间不留夹取期。 */
 try {
 var __sv = (window.__tabScroll || {})[name];
 window.scrollTo(0, (typeof __sv === 'number' && __sv > 0) ? __sv : 0);
 } catch (e) {}
 // v314（用户 10-05 15:59）：Tab切换立即出结果——首次加载数据，后续切回时已有数据秒显+后台静默刷新保最新。
 if (name === 'products') {
 if (!window.__plP) { window.__plP = 1; loadProducts(); }
 else { loadProducts(true).catch(function () {}); } // 切回后台静默刷新
 }
 // R173（用户 00:28）：回退 R171 的门控放宽——切 tab 只认 __plS 单条件（R170 口径）；
 // 放宽后每次切 tab 都重新拉数据+全页淡入，用户实测"更难看"
 if (name === 'stats') {
 if (!window.__plS) { window.__plS = 1; loadStats(); }
 else { loadStats(undefined, undefined, 1, 1).catch(function () {}); } // 切回后台静默刷新（silent=1）
 }
 if (name === 'stats') { try { if (window.__rerenderLine) window.__rerenderLine(); } catch (e) { if (window.__silent) window.__silent(e); } } // R145：面板可见后重画，轴字号按真实宽度补偿
 if (name === 'categories') {
 /* v536：分类面板首屏空白约 0.7 秒——页面自带的骨架在商品渲染时被 __clearAdminSkel 一起清掉了，
 切过来时既没骨架也没数据。这里复用它：进面板先立刻铺一层骨架（同一段标记，零新增样式）。 */
 try {
 var _cb0 = document.getElementById('catList');
 if (_cb0 && !_cb0.querySelector('.cat-row:not(.admin-skel)') && !_cb0.querySelector('.admin-skel')) {
 if (window.__catSkelHTML == null) window.__catSkelHTML = '';
 if (window.__catSkelHTML) _cb0.innerHTML = window.__catSkelHTML.repeat(8);
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 if (!window.__plC) {
 window.__plC = 1;
 /* v608：admin-data.js 没到位时直接调用会 ReferenceError，整页后续操作全断
 （journey-admin 的【分类页没渲染】就是这个：切页签时 loadCategories 还不存在）。
 改成：没有就等它加载完再补一次，最多等 10 秒。 */
 if (typeof loadCategories === 'function') loadCategories();
 else {
 var _t0 = Date.now();
 var _w = setInterval(function () {
 if (typeof loadCategories === 'function') { clearInterval(_w); try { loadCategories(); } catch (eL) {} }
 else if (Date.now() - _t0 > 10000) clearInterval(_w);
 }, 250);
 }
 }
 /* v614b：第二次切回分类页时原来直接调 loadCategories——慢网下 admin-data.js 还没到就 ReferenceError，
 整页后续操作全断（journey-admin 报“loadCategories is not defined”）。补同款等待。 */
 else if (typeof loadCategories === 'function') { loadCategories(true).catch(function () {}); }
 else if (window.__plC) { window.__plC = 0; } /* 让下一次点击重新走“等待加载”分支 */
 }
 if (name === 'settings') { if (!window.__plSet) loadSettings(); }
 }

 /* v369 条4：后台滑切标签页升级跟手版（双面板）——
 v359 起 bindSwipeSwitch 写在 switchTab 里，每切一次标签就重复绑一次监听（越切越多的隐患）；
 现改为初始化时只绑一次 __followSwipe：拖动时旧面板跟手、邻居标签面板从旁边跟进来，松手过半切换 */
 /* v370b 条3：标签下划线=本来那根白线（原 ::before 静态线改为真实元素）——
 点标签切换时滑过去；跟手拖动时从当前标签滑向目标，弹回滑回来 */
/* v783（老板：【下划线应该划到包含图标啊，别只是文字了】）：下划线宽度 = 按键的 padding-box，含图标。
   历史根因：v601 把测量对象从"按键"改成"按键里的文字 span"，线就只盖住文字；
   更糟的是 .tabs .tab.btn-fit 收起态下 `.btn-lab{display:none}`，量 span 得 0 → 线直接不显示。 */
function __tabLineBox(act, br) {
 var r = act.getBoundingClientRect();
 return { l: r.left - br.left, w: r.width };
}
/* 选中页签若被横向滚出可视区，自动居中滚进来（老板第 5-② 条）。
   v783：不再自己写一套滚动数学，统一走 window.__scrollIntoCenter（那条已经做了"不溢出不动/在视区不动"）。 */
function __tabCenter(act) {
 if (!act || !window.__scrollIntoCenter) return false;
 try { return window.__scrollIntoCenter(act); } catch (e) { return false; }
}
window.__fsTabLineUpdate = function (anim) {
 var tabs = document.querySelector('.tabs');
 if (!tabs) return;
 var act = tabs.querySelector('.tab.active');
 var line = window.__fsTabLine;
 if (!line || !line.parentNode) { line = document.createElement('div'); line.className = 'tabs-line'; tabs.appendChild(line); window.__fsTabLine = line; }
 if (!act) { line.style.opacity = '0'; return; }
 line.style.transition = anim ? 'left var(--dur-switch) var(--ease-out, ease), width var(--dur-switch) var(--ease-out, ease)' : 'none';
 /* v783（老板 11-17 派单）：线对齐到【整个按键】（padding-box，图标也算在内），不再只对齐文字 */
 var br = tabs.getBoundingClientRect();
 var lb = __tabLineBox(act, br);
 line.style.left = Math.round(lb.l) + 'px';
 line.style.width = Math.round(lb.w) + 'px';
 line.style.opacity = '1';
 __tabCenter(act);
};
window.__fsTabLineTo = function (fromEl, toEl, p) {
 var line = window.__fsTabLine;
 if (!line || !fromEl || !toEl) return;
 /* v783：与落位同一口径——两端的盒子都用按键本身，跟手时线和落位才不错位 */
 var tabs = document.querySelector('.tabs');
 var br = tabs ? tabs.getBoundingClientRect() : { left: 0 };
 function box(el) { return __tabLineBox(el, br); }
 var A = box(fromEl), B = box(toEl);
 line.style.transition = 'none';
 line.style.left = Math.round(A.l + (B.l - A.l) * p) + 'px';
 line.style.width = Math.round(A.w + (B.w - A.w) * p) + 'px';
 line.style.opacity = '1';
};
 try {
 window.__fsTabLineUpdate(false);
 window.addEventListener('resize', function () { window.__fsTabLineUpdate(false); });
 /* 字体/图标异步就位后文字宽度会变，补两次校正（否则首屏线宽还停在旧值，看着像偏移） */
 setTimeout(function () { window.__fsTabLineUpdate(false); }, 300);
 setTimeout(function () { window.__fsTabLineUpdate(false); }, 1200);
 try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { window.__fsTabLineUpdate(false); }); } catch (eF) {}
 } catch (e) { if (window.__silent) window.__silent(e); }
 window.__followSwipe({
 panel: function () {
 var t = document.querySelector('.tab.active');
 var n = t && t.dataset.tab;
 return n ? document.getElementById('panel-' + n) : null;
 },
 neighbor: function (dir) {
 var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab[data-tab]'));
 if (!tabs.length) return null;
 var cur = -1;
 tabs.forEach(function (t, i) { if (t.classList.contains('active')) cur = i; });
 var ni = (cur === -1) ? (dir > 0 ? 0 : tabs.length - 1) : cur + dir;
 if (ni < 0 || ni >= tabs.length) return null; /* 到头：回弹 */
 return { name: tabs[ni].dataset.tab };
 },
 fill: function (nb, dir, panelB) {
 var el = document.getElementById('panel-' + nb.name);
 if (!el) return;
 var c = el.cloneNode(true);
 c.style.display = '';
 panelB.appendChild(c);
 },
 onProgress: function (p, dir, nb) {
 var tabs = document.querySelector('.tabs');
 var from = tabs && tabs.querySelector('.tab.active');
 var to = tabs && tabs.querySelector('.tab[data-tab="' + nb.name + '"]');
 if (from && to && to !== from) window.__fsTabLineTo(from, to, p);
 },
 onEnd: function () { window.__fsTabLineUpdate(true); },
 commit: function (dir) {
 var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab[data-tab]'));
 var cur = -1;
 tabs.forEach(function (t, i) { if (t.classList.contains('active')) cur = i; });
 var ni = cur + dir;
 if (ni < 0 || ni >= tabs.length) return;
 switchTab(tabs[ni].dataset.tab);
 },
 isActive: function () { return !document.querySelector('.modal-mask.open'); }
 });

 // ---------- 平台设置 ----------
 function loadSettings() {
 return api('admin/settings').then(function (res) {
 if (!res.ok) { toast(res.msg || '网络没连上，稍后再试', 'error'); return; }
 var s = res.settings || {};
 window.__plSet = 1; if (window.__infoApply) window.__infoApply(s); /* v383：设置信息三面板+全局消费变量统一应用 */
 // 客服状态文字已按需求移除
 if (typeof stateAnn !== 'undefined' && stateAnn) {
 var _annMaskOpen = document.getElementById('annMask').classList.contains('open');
 if (!_annMaskOpen) document.getElementById('setAnnouncement').innerHTML = sanitizeHTML(s.announcement || ''); // v296（用户 10-04 02:44）：安全修复，过滤恶意代码
 // R248：公告弹窗打开时，保留当前编辑中的内容和选中项——禁止从服务器强制覆盖
 if (_annMaskOpen && typeof flushAnnEdit === 'function') flushAnnEdit();
 /* v439 #68：公告软删——raw 存全量（含 deleted，保存时写回），list 只留在编条目（与 admin-4 加载分支同口径） */
 /* v707（主理人批准的定稿形态）：三种情况都**不重建** list ——
 ① `_draftRestored`：刷新后从草稿恢复的列表，用户还没落定；
 ② `_stashed`：点弹窗外暂存的内容，用户还没落定；
 ③ 面板正开着：用户正在编辑，服务器回包不能就地顶掉他手上的东西。
 为什么不能只判 ①：QA 实测【暂存 → 重开】时，`_stashed` 是唯一的信号（那条路不走 `_draftRestored`），
 而且**重开面板本身就会触发一次回包**（计数 1→2），所以判断必须在这一刻就成立。
 "开着"优先读弹窗系统自己的账 `__modalKit.stack`（MutationObserver 按 open 维护），
 只有 kit 未加载（部署不全）时才回落查 class —— 兜底不是主路径。 */
 var _holdList = false;
 try {
 var _annMaskEl = document.getElementById('annMask');
 var _kit = window.__modalKit;
 _holdList = !!(stateAnn._draftRestored
 || stateAnn._stashed
 || (_kit && _kit.stack
 ? _kit.stack.indexOf(_annMaskEl) >= 0
 : (_annMaskEl && _annMaskEl.classList.contains('open'))));
 } catch (eH) { _holdList = false; }
 /* ★ 空列表不豁免，理由同上：首次加载时 list 为空，若跳过重建就永远是空面板。 */
 if (!(stateAnn.list && stateAnn.list.length)) _holdList = false;
 if (_holdList) {
 /* 跳过重建：保住用户未落定的列表；loaded / annMode / _modeSaved 等设置下面照常应用 */
 } else {
 stateAnn.raw = window.parseAnnouncements(s, { sortLevel: true });
 stateAnn.list = stateAnn.raw.filter(function (x) { return !x.deleted; });
 }
 if (_annMaskOpen && stateAnn.curId) {
 // 若当前选中项仍存在于新列表，保持选中；否则回退到默认公告
 var _still = stateAnn.list.find(function (x) { return x.id === stateAnn.curId; });
 if (!_still) { var _dlx = stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0]; if (_dlx) stateAnn.curId = _dlx.id; else stateAnn.curId = null; }
 }
 stateAnn.loaded = true;
 if (_annMaskOpen) { try { if (typeof renderAnnList === 'function') renderAnnList(); if (stateAnn.curId && typeof selectAnnItem === 'function') selectAnnItem(stateAnn.curId); else if (typeof clearAnnEdit === 'function') clearAnnEdit(); } catch (e) { if (window.__silent) window.__silent(e); } }
 } else {
 document.getElementById('setAnnouncement').innerHTML = sanitizeHTML(s.announcement || ''); // v296（用户 10-04 02:44）：安全修复，过滤恶意代码
 }

 document.getElementById('annMode').value = s.announcement_mode || 'always';
 if (window.__annModeHint) setTimeout(window.__annModeHint, 0); /* v543：频率说明跟真值走 */
 syncSelectDisplay(document.getElementById('annMode')); // R166：同步自制下拉显示框
 // R135：记录已保存的显示频率——取消/×/关闭（丢弃）时据此恢复，不再保留未保存的选中值
 if (typeof stateAnn !== 'undefined' && stateAnn) stateAnn._modeSaved = s.announcement_mode || 'always';
 // R106：资源码绑定设备上限已挪到类型编辑表单（类型级），设置面板不再回填/保存该值
 state.settings = s;
 __saveAdminState();
 });
 }

 // R231 条26：设置面板全局保存按钮已随 R106 移除——真实保存键为公告弹窗 saveAnnBtn /
 // 客服弹窗 saveContactBtn，防连点 + 绿✓三段式在这两处实现（原 saveSettingsBtn 挂载为无目标死代码，本批删除）

 // R106：绑定设备上限已挪到类型编辑表单（原全局保存按钮已随 admin.html 一并移除）


 // ---------- 批量操作 / 全选 ----------
 document.getElementById('selectAll').addEventListener('change', function () {
 var checked = this.checked;
 document.querySelectorAll('.row-check').forEach(function (cb) { cb.checked = checked; state.prodSelected[Number(cb.dataset.id)] = checked; });
 updateBatchBar();
 });
 document.querySelectorAll('.batch-btn').forEach(function (btn) {
 /* v330 条18：批量按钮补统一 SVG 图标（显示/隐藏/分类/价格/删除/取消） */
 /* v644（老板 11-17：放不下就只留图标）：【修改价格】原来配的是 code（<> 角括号），
 收成纯图标后跟【改代码】撞车、看不出是改价格；改用 v375 就加好的 price（¥ 圆标）。 */
 var __ic = { online: 'show', offline: 'hide', changeCat: 'cat', changePrice: 'price', delete: 'del', clearSel: 'close' }[btn.dataset.action];
 if (__ic && window.__decorateBtn) window.__decorateBtn(btn, __ic, btn.dataset.pri || 5);
 btn.addEventListener('click', function () { batchAction(this.dataset.action); });
 });
 /* v330 条18：首屏与渲染后按可用宽度自适应（文字/图标） */
 setTimeout(function () { if (window.__btnFit) window.__btnFit(); }, 100);

 // ---------- 视图切换（列表/卡片） ----------
 var currentView = localStorage.getItem('wnzyq_admin_product_view') || 'list';

 function setView(view) {
 currentView = view;
 localStorage.setItem('wnzyq_admin_product_view', view);
 var listBtn = document.getElementById('viewListBtn');
 var cardBtn = document.getElementById('viewCardBtn');
 var productList = document.getElementById('productList');
 if (view === 'card') {
 listBtn.classList.remove('active');
 cardBtn.classList.add('active');
 productList.classList.add('card-view');
 triggerViewAnim(productList);
 } else {
 listBtn.classList.add('active');
 cardBtn.classList.remove('active');
 productList.classList.remove('card-view');
 triggerViewAnim(productList);
 }
 }
 /* R215 条8（老板 09-21）：管理页视图切换接入共用 FlipAnimator（ui-common.js，与资源页同款飞位）；
 FLIP 不可用/系统减少动效时降级回旧容器切换动画 */
 var __adminFlipper = null;
 // R257：flipSetAdminView 已合并到 ui-common.js flipViewSwitch，薄封装调用
 function flipSetAdminView(view) {
 window.flipViewSwitch('productList', view, {
 btnA: 'viewCardBtn', btnB: 'viewListBtn',
 flipperKey: '__adminFlipper',
 viewClass: 'card-view', viewA: 'card',
 storageKey: 'wnzyq_admin_product_view',
 fallbackFn: setView,
 triggerAnim: triggerViewAnim,
 onChange: function (v) { currentView = v; }
 });
 }
 document.getElementById('viewListBtn').addEventListener('click', function () { flipSetAdminView('list'); });
 document.getElementById('viewCardBtn').addEventListener('click', function () { flipSetAdminView('card'); });
 // 初始化视图
 setView(currentView);
 try { initStatsFilterBar(); } catch (e) { if (window.__silent) window.__silent(e); }
 // 调整统计表格顺序：资源明细 → 分类统计 → 浏览记录
 (function () {
 var cRows = document.getElementById('statCatRows');
 var dRows = document.getElementById('statRows');
 if (cRows && dRows) {
 var cw = cRows.closest('.stat-table-wrap');
 var dw = dRows.closest('.stat-table-wrap');
 if (cw && dw && cw.parentNode && dw.parentNode === cw.parentNode && dw.nextElementSibling === cw) {
 cw.parentNode.insertBefore(dw, cw);
 }
 }
 })();

 // ---------- 登录 ----------
 window.__loginDirect = true; window.doLogin = doLogin;
 loginPass.addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });

 function doLogin() {
 if (loginBtn.disabled) return; // 防重复提交：onclick+addEventListener 双绑只执行一次
 var u = loginUser.value.trim();
 var p = loginPass.value;
 if (!u || !p) { toast('请输入账号和密码', 'error'); return; } /* R118：登录提示统一 toast 胶囊（top:80/32px） */
 loginBtn.disabled = true;
 /* v694 未覆盖：登录成功分支直接 location.reload()（按钮随页面销毁，无需复原）；
    失败分支目前只弹 toast、不复原 —— 补 __btnIdle 属行为改动，须实测失败路径后才能动，不是漏改。 */
 if (window.__btnBusy) window.__btnBusy(loginBtn, '登录中'); /* R183 条4：忙碌转圈 */
 api('admin/login', { method: 'POST', body: JSON.stringify({ username: u, password: p }) })
 .then(function (res) {
 if (res && res.ok) {
 // R243 条39：登录成功记住用户名，下次自动回填
 try { localStorage.setItem('wnzyq_last_user', u); } catch (e) { if (window.__silent) window.__silent(e); }
 // R30-#4：令牌改由后端写入 HttpOnly Cookie（脚本读不到），前端不再保存 token
 // 修复：showMain 内部已统一调用 loadSettings（连同 stats/products/categories），
 // 这里不再单独调一次，避免同一接口登录后被请求两次
 if (window.__haptic) window.__haptic(); /* R183 条12：登录成功 */
 try {
 /* v635（QA 实测缺陷A 第二道闸）：进主界面之前再清一次后台业务缓存 + 上一任留在画面里的行。
 覆盖没走【退出】键的路径（会话过期被踢、同一标签页直接换账号登录），
 放在登录回调内、不放页面加载时，所以【已登录状态下刷新秒显】不受影响。 */
 if (window.__clearAdminCache) window.__clearAdminCache();
 if (window.__adminResetSessionData) window.__adminResetSessionData();
 showMain(res.username); window.__applyMe(res.username); /* v439 #116：身份与权限应用 */
 /* v614（Y-02）：恢复登录过期前暂存的内容 */
 setTimeout(function () {
 try {
 var n = window.__restoreForms401 ? window.__restoreForms401() : 0;
 if (n) toast('已恢复上次填写 ' + n + ' 项内容', 'success');
 } catch (eR) {}
 }, 600);
 }
 catch (e) { setTimeout(function () { location.reload(); }, 300); }
 } else {
 // 失败路径只弹一个弹窗（此前 toast+showAlert+分支内 showAlert 会叠出两个弹窗，已修复去重）
 var _local = window.location.protocol === 'file:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
 // v294（用户 10-04 02:14）：113 登录失败提示统一
 if (_local) { toast(window.T('netFail'), 'error'); }
 else if (res._status === 429) { var waitMin = res && res.retryAfter ? Math.ceil(res.retryAfter / 60) : 10;
 toast('尝试次数过多，请 ' + waitMin + ' 分钟后再试', 'error'); } // v294：125 提示加等待时间 // v298（用户 10-04 20:30）：修复 v297 注释笔误致语法错误
 /* v616：数据库维护中不是【你输错了】，别在提示前加【登录失败：】，直接说清在维护 */
 else if (res.code === 'DB_BUSY') { toast(res.msg || '系统正在维护，请稍后重试', 'error'); }
 else { toast('登录失败：' + (res.msg || window.T('netFail')), 'error'); }
 }
 })
 .finally(function () {
 loginBtn.disabled = false;
 loginBtn.textContent = '登录';
 });
 }
 /* ===== v439 #116 多账号：身份/权限/统一未开放拦截 ===== */
 window.__applyMe = function (username) {
 try {
 api('admin/session').then(function (s) {
 if (!s || !s.ok) return;
 window.__me = { username: s.username || username, role: s.role || 'super', perms: s.perms || {} };
 try { window.__applyPermUI(); } catch (e2) { if (window.__silent) window.__silent(e2); }
 }).catch(function () {});
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 window.__permCan = function (action) {
 var me = window.__me;
 if (!me) return true; /* 身份未到先放行（后端仍拦截兜底） */
 if (me.role === 'super') return true;
 var p = me.perms || {};
 if (action === 'users') return !!p.users;
 var dot = String(action).indexOf('.');
 if (dot < 0) return false;
 var g = p[String(action).slice(0, dot)];
 return !!(g && g[String(action).slice(dot + 1)]);
 };
 window.__denyMsg = '该功能未开放';
 /* v614（X-08）：拒绝时说清【缺哪一项】，而不是一句笼统的【该功能未开放】——
 子账号问【为什么我不能删】，笼统文案答不了，只能来问老板。 */
 window.__permLabel = {
 'products.view': '查看资源', 'products.add': '新增资源', 'products.edit': '编辑资源',
 'products.price': '修改价格', 'products.online': '显示/隐藏', 'products.del': '删除资源',
 'products.restore': '恢复资源', 'products.purge': '彻底删除', 'products.moveCat': '移动分类',
 /* v664：这几项是新接线/新放开的，名字必须进映射表——否则拒绝时只能说【该功能未开放】，
 子账号不知道该找老板开哪一项（这里的名字与账号面板上的叫法一字不差） */
 'products.code': '资源码与发码', 'products.bind': '绑定设备', 'cats.sort': '拖动排序',
 'external.probe': '试采地址', 'external.platform': '平台设置',
 'cats.view': '查看分类', 'cats.add': '新增分类', 'cats.edit': '编辑分类', 'cats.del': '删除分类',
 'ann.view': '查看公告', 'ann.add': '新增公告', 'ann.edit': '编辑公告', 'ann.del': '删除公告',
 'batch.import': '批量导入', 'batch.price': '批量修改价格', 'batch.online': '批量显示与隐藏', 'batch.del': '批量删除',
 'data.stats': '查看统计', 'data.detail': '查看明细', 'data.ip': '查看访客 IP', 'data.export': '导出数据',
 'info.view': '查看联系方式', 'users': '账号管理',
 'external.view': '查看外部台账', 'external.add': '登记台账', 'external.edit': '修改台账',
 'external.del': '删除台账', 'external.fetch': '采集', 'external.export': '导出台账',
 /* v741：补上【后端真在校验、但一直没进映射表】的 4 组 —— account / settings / system / danger。
    v661 提权漏洞（18.7 #61）就是因为 validateGrant 漏了这几组，说明它们是真权限；
    它们没进映射表时，① 拒绝只能弹笼统的【该功能未开放】，② 账号标签的权限悬停会显示裸键名 `system.logs`。
    现在线上没人勾这 4 组（15 个账号实测 0 命中），所以补映射**不改变任何现有账号的显示**；
    名字与账号面板/设置页上的叫法一字不差。 */
 'account.view': '查看下级账号', 'account.add': '新增下级账号', 'account.edit': '修改下级权限',
 'account.pwd': '修改下级密码', 'account.status': '冻结/解冻下级', 'account.sub': '下级再建下级',
 'account.del': '删除下级账号',
 'settings.ann': '公告设置', 'settings.contact': '客服码设置', 'settings.mode': '模式设置',
 'settings.bindlimit': '绑定上限设置', 'settings.write': '店铺信息与风格',
 'system.logs': '操作日志', 'system.err': '前端报错', 'system.vitals': '性能实测',
 'system.cache': '清除缓存', 'system.file': '无用文件清理',
 'danger.recycle': '回收站点', 'danger.clear': '清空数据', 'danger.backup': '备份', 'danger.restore': '还原',
 'products.copy': '复制资源', 'ann.preview': '预览公告', 'ann.hide': '隐藏公告',
 'external.auto': '自动采集', 'external.autohide': '采集后自动隐藏'
};
 window.__permWhy = function (action) {
 var name = window.__permLabel[action] || String(action || '');
 return name ? ('需要【' + name + '】权限，请联系管理员开通') : window.__denyMsg;
 };
 window.__applyPermUI = function () {
 var me = window.__me; if (!me) return;
 var tabs = document.querySelectorAll('.tab[data-tab]');
 var map = { products: 'products.view', categories: 'cats.view', stats: 'data.stats' };
 /* v675（老板：【做成平台设置也可以做选择不行吗，里面的一些功能权限也可以分配不行吗】）：
    平台设置页签不再只给超级管理员——有 `users`（账号管理）或 `settings.ann`/`settings.mode`/`settings.bindlimit`
    任一就能看到页签，进去后各板块再按自己的权限显隐（没权限的板块整块不渲染）。
    店铺信息/Logo/客服码/页面风格仍归 `settings.write`，子账号永远没有 → 天然全隐藏。 */
 var hasSettings = me.role === 'super'
 || window.__permCan('users')
 || window.__permCan('settings.ann')
 || window.__permCan('settings.contact')
 || window.__permCan('settings.mode');
 tabs.forEach(function (t) {
 var name = t.getAttribute('data-tab');
 if (name === 'settings') { t.style.display = hasSettings ? '' : 'none'; return; }
 var act = map[name];
 if (act) t.style.display = window.__permCan(act) ? '' : 'none';
 });
 /* v452：所有带 data-perm 的控件按权限显隐——原来只拦点击（点了弹【该功能未开放】），
 子账号仍看得见【新增资源/编辑/删除/显示切换/资源码】这些键，等于把无关按钮摆在眼前。 */
 /* v614（X-08）：两种状态分开——
 ① 整行/整块一个能用的都没有 → 全部不渲染（不占位，界面干净）；
 ② 同一行里还有能用的 → 没权限的**保留但置灰**，并写明缺哪项权限。
 理由：直接消失会让人以为【系统没这功能】，置灰才说明【你有这个位置，但没这个权】。 */
 var __groups = [];
 Array.prototype.forEach.call(document.querySelectorAll('[data-perm]'), function (el) {
 var host = el.closest('.product-row, .cat-row, .u-row, .batch-bar, .toolbar, .row-acts, .modal-footer, .setting-group') || document.body; /* v677：加 .setting-group——平台设置页的板块要能整块消失，不是把里面每个键灰掉。改完超级管理员视角必须回归验【所有块都在】，别误伤。 */
 var g = null;
 for (var i = 0; i < __groups.length; i++) if (__groups[i].host === host) { g = __groups[i]; break; }
 if (!g) { g = { host: host, items: [] }; __groups.push(g); }
 g.items.push(el);
 });
 __groups.forEach(function (g) {
 var anyAllowed = g.items.some(function (el) { return window.__permCan(el.getAttribute('data-perm')); });
 g.items.forEach(function (el) {
 var act = el.getAttribute('data-perm');
 var allowed = window.__permCan(act);
 if (!allowed) {
 if (anyAllowed) {
 el.classList.add('is-perm-off');
 el.setAttribute('aria-disabled', 'true');
 el.setAttribute('title', window.__permWhy(act));
 if (el.hasAttribute('data-perm-hid')) { el.style.display = el.getAttribute('data-perm-hid'); el.removeAttribute('data-perm-hid'); }
 } else if (el.style.display !== 'none') {
 el.setAttribute('data-perm-hid', el.style.display || ''); el.style.display = 'none';
 }
 } else {
 el.classList.remove('is-perm-off');
 el.removeAttribute('aria-disabled');
 if (el.getAttribute('title') && el.getAttribute('title').indexOf('权限') >= 0) el.removeAttribute('title');
 if (el.hasAttribute('data-perm-hid')) { el.style.display = el.getAttribute('data-perm-hid'); el.removeAttribute('data-perm-hid'); }
 }
 });
 });
 /* v677：`.setting-group` 整块隐藏——组内所有 data-perm 都没权限时，连【组标题 + 白卡】一起藏。
    否则子账号看到的是【基本设置】标题下面一片空白（比逐键置灰更难看，也会让人以为是加载失败）。
    ⚠ 只对 `.setting-group` 这么做：`.product-row` 那种宿主不能整行藏（行里还有标题/图片，藏了资源就没了）。 */
 __groups.forEach(function (g) {
 if (!g.host || !g.host.classList || !g.host.classList.contains('setting-group')) return;
 var anyAllowed = g.items.some(function (el) { return window.__permCan(el.getAttribute('data-perm')); });
 if (!anyAllowed) g.host.style.display = 'none';
 });
 /* v634（QA 第二轮 P2）：零权限子账号仍能看到整条批量操作栏（【已选 0 项 / 批量显示 / 批量隐藏 /
 修改分类 / 修改价格 / 批量删除 / 取消选中】）——栏容器 #batchBar / #catBatchBar 本身没有 data-perm，
 上面的循环只管按钮，所以整条框和【已选 N 项】这些文字照旧露出来，视觉上像有权限；
 而同一个账号看别的页签是隐藏的，口径不一致。
 口径与别处一致：**整条栏一起藏，不逐个按钮藏**。
 资源栏看 products.edit / products.del，分类栏看分类自己的 cats.edit / cats.del。 */
 (function () {
 var rules = [
 /* v669：批量栏里的键现在各自带 data-perm（batch.online / batch.price / batch.del / products.moveCat），
 所以"整条栏藏不藏"也要按这些权限算——否则只剩一个【取消选中】露在外面，又回到"看着像有权限"的老问题。 */
 { id: 'batchBar', acts: ['batch.online', 'batch.price', 'batch.del', 'products.moveCat', 'products.edit', 'products.del'] },
 { id: 'catBatchBar', acts: ['cats.edit', 'cats.del'] }
 ];
 rules.forEach(function (r) {
 var bar = document.getElementById(r.id);
 if (!bar) return;
 var allow = r.acts.some(function (a) { return window.__permCan(a); });
 if (allow) {
 /* 恢复时还原成原来那一行内的 display（通常是空串，交给样式表 / maxHeight 动画管） */
 if (bar.hasAttribute('data-permbar-hid')) { bar.style.display = bar.getAttribute('data-permbar-hid'); bar.removeAttribute('data-permbar-hid'); }
 } else if (!bar.hasAttribute('data-permbar-hid')) {
 /* 用 data-permbar-hid 记住原值：本函数会被 MutationObserver 反复调用，不能每次都覆盖一份空值 */
 bar.setAttribute('data-permbar-hid', bar.style.display || '');
 bar.style.display = 'none';
 }
 });
 })();

 /* 当前激活页签若被隐藏 → 切到第一个可见页签 */
 var active = document.querySelector('.tab.active');
 if (active && active.style.display === 'none') {
 var first = document.querySelector('.tab[data-tab]:not([style*="none"])');
 if (first) first.click();
 }
 /* v635（QA 实测缺陷B）：零权限账号进来时，页签是藏了，但 #panel-products 仍然可见，
 里面是 20 条骨架行 + 工具栏（全选/列表/网格/搜索），页面上没有一句话，看起来像【页面没加载完】。
 口径：**一个页签都看不到 = 这个账号什么都没开通** → 面板一起藏（骨架和工具栏随之消失），
 原地给一句空态说明；有权限的账号（有任一页签可见）完全不受影响，恢复原样。 */
 (function () {
 var anyTabVisible = false;
 Array.prototype.forEach.call(document.querySelectorAll('.tab[data-tab]'), function (t) {
 if (t.style.display !== 'none') anyTabVisible = true;
 });
 var panels = document.querySelectorAll('section[id^="panel-"]');
 var box = document.getElementById('permEmptyBox');
 if (anyTabVisible) {
 /* 有权限：还原面板原有 display（用 data-perm-empty-hid 记住原值，本函数会被反复调用） */
 Array.prototype.forEach.call(panels, function (p) {
 if (p.hasAttribute('data-perm-empty-hid')) {
 p.style.display = p.getAttribute('data-perm-empty-hid');
 p.removeAttribute('data-perm-empty-hid');
 }
 });
 if (box) box.style.display = 'none';
 return;
 }
 /* 零页签：面板全藏（骨架行、工具栏一起没了） */
 Array.prototype.forEach.call(panels, function (p) {
 if (!p.hasAttribute('data-perm-empty-hid')) p.setAttribute('data-perm-empty-hid', p.style.display || '');
 p.style.display = 'none';
 });
 if (!box) {
 box = document.createElement('section');
 box.id = 'permEmptyBox';
 box.setAttribute('role', 'status');
 box.style.cssText = 'background:var(--card-bg,#fff);border-radius:10px;box-shadow:var(--shadow-card);padding:48px 16px;';
 var _first = panels[0];
 if (_first && _first.parentNode) _first.parentNode.insertBefore(box, _first);
 else document.getElementById('mainContent').appendChild(box);
 }
 box.innerHTML = window.__adminEmpty
 ? window.__adminEmpty('该账号暂无权限')
 : '<div style="text-align:center;padding:26px 12px;"><div style="font-size:14px;font-weight:600;color:var(--text-light,#666);">该账号暂无权限</div></div>';
 box.style.display = '';
 })();
};
 /* v614（X-08）：列表是动态渲染的，行内键后补进来时也要套用【置灰 + 说明】。
 否则子账号第一次看到的是“按钮在、点了没反应”，刷新一次才变灰。 */
 (function () {
 var t = 0;
 function soon() { clearTimeout(t); t = setTimeout(function () { try { window.__applyPermUI(); } catch (e) {} }, 180); }
 try {
 new MutationObserver(function (list) {
 /* v614b：只在“新节点里真的带 data-perm”时才算——否则每次 toast/统计刷新都全量重算一遍，白白拖慢后台 */
 var hit = false;
 for (var i = 0; i < list.length && !hit; i++) {
 var r = list[i];
 if (r.type !== 'childList') continue;
 for (var j = 0; j < r.addedNodes.length; j++) {
 var nd = r.addedNodes[j];
 if (nd.nodeType !== 1) continue;
 if ((nd.hasAttribute && nd.hasAttribute('data-perm')) || (nd.querySelector && nd.querySelector('[data-perm]'))) { hit = true; break; }
 }
 }
 if (hit) soon();
 }).observe(document.body, { childList: true, subtree: true });
 } catch (e) {}
 })();

 /* 统一未开放拦截：带 data-perm 的按钮点击时校验 */
 document.addEventListener('click', function (e) {
 var el = e.target.closest && e.target.closest('[data-perm]');
 if (!el) return;
 if (window.__permCan(el.getAttribute('data-perm'))) return;
 e.stopPropagation(); e.preventDefault();
 if (window.showToast) window.showToast(window.__permWhy ? window.__permWhy(el.getAttribute('data-perm')) : (window.__denyMsg || '该功能未开放'), 'info');
 }, true);

 /* v430 条56：管理页快捷键——N=新增资源、/ =聚焦搜索（输入框聚焦时不触发） */
 document.addEventListener('keydown', function (e) {
 try {
 var tag = (e.target.tagName || '').toLowerCase();
 if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
 if (e.ctrlKey || e.altKey || e.metaKey) return;
 var onProducts = document.querySelector('.tab[data-tab="products"]') && document.querySelector('#panel-products') && document.getElementById('panel-products').style.display !== 'none';
 if (!onProducts) return;
 if (e.key === 'n' || e.key === 'N') { var ab = document.querySelector('.tb-row2 .g-add button, #addBtn'); if (ab) { ab.click(); e.preventDefault(); } }
 if (e.key === '/') { var sb = document.getElementById('adminSearch'); if (sb) { sb.focus(); e.preventDefault(); } }
 } catch (e6) { if (window.__silent) window.__silent(e6); }
 });
 /* v430 条53：资源标题同名提醒（失焦时查现有列表） */
 (function () {
 var ft = document.getElementById('fTitle');
 if (!ft) return;
 ft.addEventListener('change', function () {
 try {
 var v = (ft.value || '').trim();
 if (!v || !window.state || !window.state.products) return;
 var dup = window.state.products.some(function (x) { return x && (x.title || '').trim() === v; });
 if (dup && window.showToast) window.showToast('已有同名资源', 'info');
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 });
 })();

/* ===== v757 后台元素右键（资源行/分类行/公告/账号/日志/报错/文件/导入/采集/回收站点/统计/设置）=====
   全部复用 window.__ctxMenu.bind，不新建组件；每个选项严格 4 个汉字。
   动作一律走"找行内按钮并点击"，不直接调内部函数 —— 拿不到签名时更安全。 */
(function () {
  window.__adminCtxReady = 1;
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

  /* 【添加子类】：复用现成的【新增分类】弹窗（#addCatBtn → #catMask），
     进去后把【分类级别】切到二级、把【所属一级分类】预选成这一条，然后聚焦名称框。
     不新造弹窗，也不直接调 addCategory（它没挂 window）。 */
  function addSubCategory(cid, name, pid) {
    var addBtn = document.getElementById('addCatBtn');
    if (!addBtn) { tk('先打开分类管理', 'info'); return; }
    /* 二级分类不能再当父级：只有一级分类能加子类 */
    if (pid) { tk('二级分类下不能再加子类', 'info'); return; }
    try { addBtn.click(); } catch (e0) { tk('分类弹窗打不开，请刷新后重试', 'error'); return; }
    var tries = 0;
    var fill = function () {
      tries++;
      var mask = document.getElementById('catMask');
      var lv2 = mask ? mask.querySelector('input[name="catLevel"][value="1"]') : null;
      if (!mask || !mask.classList.contains('open') || !lv2) {
        if (tries < 20) { setTimeout(fill, 80); return; }
        tk('分类弹窗打不开，请刷新后重试', 'error');
        return;
      }
      if (!lv2.checked) { lv2.checked = true; try { lv2.dispatchEvent(new Event('change', { bubbles: true })); } catch (e1) {} }
      var hv = document.getElementById('catParentValue');
      var disp = document.querySelector('#catParentDisplay .cpd-text');
      if (hv) { hv.value = String(cid); try { hv.dispatchEvent(new Event('change', { bubbles: true })); } catch (e2) {} }
      if (disp) disp.textContent = name || ('分类#' + cid);
      /* 父级值写完再把【排序】补一个"排到最后"，否则新子类会挤到第一条 */
      var sortEl = document.getElementById('catSort');
      if (sortEl && (sortEl.value === '' || sortEl.value === '0')) {
        try {
          var list = (window.state && window.state.categories) || [];
          var max = 0;
          list.forEach(function (c) { if (Number(c.parent_id) === cid) max = Math.max(max, Number(c.sort) || 0); });
          sortEl.value = String(max + 1);
        } catch (e3) {}
      }
      var nameEl = document.getElementById('catName');
      if (nameEl) { try { nameEl.focus({ preventScroll: true }); } catch (e4) { nameEl.focus(); } }
      tk('上级已选【' + (name || ('分类#' + cid)) + '】，填好名称点确定', 'info');
    };
    setTimeout(fill, 60);
  }

  /* 统一提示（toast 在这个文件里只能从 window 上拿） */
  function tk(m, k) {
    try {
      if (window.showToast) window.showToast(m, k || 'info');
      else if (window.toast) window.toast(m, k || 'info');
    } catch (e) { if (window.__silent) window.__silent(e); }
  }

  /* ===== v768 后台右键（第二批 6 项）公用件 =====
     日志行：按人筛选 / 按天分组 / 导出日志；统计卡：导出数据 / 查看趋势 / 复制结论。
     规矩：导出统一走 CSV（BOM + CRLF，Excel 双击不乱码）；数值一律从 state 里取，
     不读被打过动画的 .num 文本（滚动动画中途读会拿到中间值）。 */
  function csvDownload(filename, rows) {
    try {
      var out = (rows || []).map(function (r) {
        return (r || []).map(function (c) {
          var s = String(c == null ? '' : c);
          if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
          return s;
        }).join(',');
      }).join('\r\n');
      var blob = new Blob(['\ufeff' + out], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      /* 与全站导出一致：延迟 4s 再释放，慢磁盘/慢浏览器不会拿到 0 字节 */
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return true;
    } catch (e) { if (window.__silent) window.__silent(e); return false; }
  }
  function stampNow() {
    try { if (typeof window.__exportStamp === 'function') return window.__exportStamp(); } catch (e) {}
    return String(Date.now());
  }
  /* 日志时间：后端存 UTC，界面统一按北京时间 */
  function logBjTime(v) {
    var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
    if (isNaN(d.getTime())) return String(v || '');
    return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
  }
  /* 统计区间文案（与统计页的时间档同一套叫法） */
  function statsDaysNow() {
    try { return Number((window.state && window.state.statsDays) || 1) || 1; } catch (e) { return 1; }
  }
  function statsRangeText() {
    var d = statsDaysNow();
    return d === 1 ? '今天' : ('近' + d + '天');
  }
  function statsTrendRows() {
    var st = window.state || {};
    var t = st.statsTrend || [];
    if (!t.length && st.statsTrendAll && st.statsTrendAll.length) t = st.statsTrendAll.slice(-statsDaysNow());
    return t || [];
  }
  /* 卡片标题 → 数据字段（资源总数/显示资源没有按天趋势） */
  var STAT_FIELD = { '资源总数': 'products', '显示资源': 'online', '总浏览': 'views', '收藏': 'favorites', '咨询': 'contacts', '解锁': 'resource_unlocks' };
  var STAT_TREND_FIELD = { '总浏览': 'views', '收藏': 'favorites', '咨询': 'contacts', '解锁': 'resource_unlocks' };
  function cardLabelOf(card) {
    var l = card.querySelector('.label');
    return l ? String(l.textContent || '').replace(/\s+/g, '').trim() : '';
  }
  function statNum(key) {
    var ov = (window.state && window.state.statsOverview) || {};
    return Number(ov[key] || 0);
  }
  function statPrevNum(key) {
    var ov = (window.state && window.state.statsOverviewPrev) || null;
    if (!ov) return null;
    return Number(ov[key] || 0);
  }
  /* 卡片迷你折线：无外部依赖的小 SVG（宽 100% / 高 30）。
     颜色必须是白色系——统计卡底色就是品牌蓝（--blue1），用蓝色画线等于画在墙上的白漆（实测看不见）。 */
  function sparkSvg(values) {
    var W = 120, H = 30, n = (values || []).length;
    if (!n) return '';
    var max = 1, i;
    for (i = 0; i < n; i++) { if (values[i] > max) max = values[i]; }
    var step = n > 1 ? (W - 4) / (n - 1) : 0;
    var pts = '', dots = '';
    for (i = 0; i < n; i++) {
      var x = 2 + i * step;
      var y = H - 3 - (Number(values[i] || 0) / max) * (H - 8);
      pts += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1) + ' ';
      if (n <= 12 || i === 0 || i === n - 1) dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="1.8" fill="rgba(255,255,255,0.95)"/>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="30" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="' + pts + '" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + '</svg>';
  }
  /* 查看趋势：卡片下方插入/收起一条迷你折线（已有就复用，不重复插） */
  function toggleCardTrend(card, label) {
    var f = STAT_TREND_FIELD[label];
    if (!f) { tk('这张卡没有趋势', 'info'); return; }
    var host = card.querySelector('.wn-card-trend');
    if (host) {
      var on = host.getAttribute('data-on') === '1';
      host.setAttribute('data-on', on ? '0' : '1');
      host.style.display = on ? 'none' : 'block';
      tk(on ? '已收起趋势' : '已展开趋势', 'info');
      return;
    }
    var data = statsTrendRows();
    if (!data.length) { tk('暂无趋势数据', 'info'); return; }
    host = document.createElement('div');
    host.className = 'wn-card-trend';
    host.setAttribute('data-on', '1');
    /* 宽度收到 76%：右下角是【对比上期】的涨跌小字（position:absolute;right:10px;bottom:10px），
       折线铺满整宽会和它叠在一起 */
    host.style.cssText = 'margin-top:6px;width:76%;line-height:0;opacity:.95';
    host.innerHTML = sparkSvg(data.map(function (d) { return Number(d[f] || 0); }));
    host.title = label + '（' + statsRangeText() + '按天）';
    card.appendChild(host);
    tk('已展开【' + label + '】趋势', 'info');
  }
  /* 复制结论：一句话，如【总浏览 1234，较上期 +12%】 */
  function conclusionOf(card) {
    var label = cardLabelOf(card);
    var key = STAT_FIELD[label];
    if (!key) return '';
    var cur = statNum(key);
    var prev = statPrevNum(key);
    var s = label + ' ' + cur;
    if (prev === null || prev === undefined) { s += '（本期无对比）'; return s; }
    if (prev === 0) { s += cur === 0 ? '，与上期持平' : '，上期 0'; return s; }
    var pct = Math.round((cur - prev) / prev * 100);
    if (pct === 0) { s += '，与上期持平'; return s; }
    s += '，较上期 ' + (pct > 0 ? '+' : '') + pct + '%';
    return s;
  }
  /* 导出数据：当前统计区间的汇总 + 每日趋势，一份 CSV */
  function exportStatsCsv() {
    var ov = (window.state && window.state.statsOverview) || {};
    var rows = [['指标', '数值'], ['统计区间', statsRangeText()]];
    rows.push(['资源总数', Number(ov.products || 0)]);
    rows.push(['显示资源', Number(ov.online || 0)]);
    rows.push(['总浏览', Number(ov.views || 0)]);
    rows.push(['收藏', Number(ov.favorites || 0)]);
    rows.push(['咨询', Number(ov.contacts || 0)]);
    rows.push(['解锁', Number(ov.resource_unlocks || 0)]);
    var trend = statsTrendRows();
    if (trend.length) {
      rows.push([]);
      rows.push(['日期', '浏览', '收藏', '咨询', '解锁']);
      trend.forEach(function (d) {
        rows.push([String(d.day || ''), Number(d.views || 0), Number(d.favorites || 0), Number(d.contacts || 0), Number(d.resource_unlocks || 0)]);
      });
    }
    var ok = csvDownload('数据统计-' + statsRangeText() + '-' + stampNow() + '.csv', rows);
    if (ok) tk('已导出' + statsRangeText() + '的数据', 'success');
    else tk('导出失败，请刷新后重试', 'error');
  }

  /* 取【带换行、去标签】的原样文字：用 innerText（不是 innerHTML），
     只把不换行空格归一化、裁掉首尾空白，行内换行与空行一律保留。 */
  function rawTextOf(node) {
    var raw = '';
    try { raw = String(node && node.innerText != null ? node.innerText : ((node && node.textContent) || '')); }
    catch (e) { raw = String((node && node.textContent) || ''); }
    return raw.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').trim();
  }

  /* 纯文本化（紧凑版）：在 rawTextOf 之上再逐行 trim + 删空行。
     与【复制内容】（rawTextOf，原样保留换行/空行）区分开的就是这一步。 */
  function plainOf(node) {
    return rawTextOf(node)
      .split(/\r?\n/)
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l !== ''; })
      .join('\n')
      .trim();
  }

  /* 公告正文元素：编辑器 #setAnnouncement 里就是【当前选中那条】的正文
     （公告弹窗打开时它被 #annEditorSlot 收进去，所以两处都要找） */
  function annEditorEl() {
    try {
      return document.querySelector('#annEditorSlot #setAnnouncement') || document.getElementById('setAnnouncement');
    } catch (e) { return null; }
  }

  /* 把【点到的这一条】变成当前选中项，并返回正文编辑器。
     .ann-item 行内只有按钮文字、没有正文，正文只活在编辑器里，所以必须先选中
     （row.click() 是行内既有的选中动作 → selectAnnItem 同步把编辑器内容换成这条）。 */
  function annBodyEditorOf(row) {
    var ed = annEditorEl();
    if (!ed || !row) return null;
    var cur = false;
    try { cur = !!(row.classList && row.classList.contains('ann-cur')); } catch (e0) { cur = false; }
    if (!cur) { try { row.click(); } catch (e1) { return null; } }
    return ed;
  }

  /* 【复制内容】用：正文原样（保留换行/空行，仅去 HTML 标签） */
  function annRawOf(row) {
    var ed = annBodyEditorOf(row);
    return ed ? rawTextOf(ed) : '';
  }

  /* v782 B6：公告的【可识别标识】——标题为空时拿去当名字/复制内容用。
     绝不取 row.textContent（那里是【排序：3 显示 预览 删除】一串按钮文字，
     老板点了【复制标题】粘出来是"公告"就是这么来的）。
     空标题 → 【（无标题公告）+ 正文开头 20 字】；正文也读不到 → 只剩占位符。 */
  function annLabelOf(row) {
    var title = '';
    try {
      var ti = row && row.querySelector ? row.querySelector('.ann-title-input') : null;
      title = ti ? String(ti.value || '').trim() : '';
    } catch (e0) { title = ''; }
    if (title) return title;
    var body = '';
    try { body = String(annRawOf(row) || '').replace(/\s+/g, ' ').trim(); } catch (e1) { body = ''; }
    return '（无标题公告）' + (body ? body.slice(0, 20) : '');
  }

  /* 后端 audit() 的【对象】列：能解析出【纯标题】就返回标题（用于按标题反查）。
     判断标准：去掉 #编号 / pid=数字 之后还剩东西，且不像编号本身。 */
  function resourceTitleOf(row) {
    if (!row) return '';
    var g = row.querySelector('.log-g');
    var t = '';
    if (g) t = String(g.getAttribute('title') || g.textContent || '');
    if (!t) t = String((row.innerText || ''));
    t = t.replace(/\s+/g, ' ').trim();
    if (!t) return '';
    t = t.replace(/pid\s*=\s*\d+/ig, ' ').replace(/#\s*\d+/g, ' ').replace(/编号\s*[:：=]?\s*\d+/g, ' ');
    t = t.replace(/\s+/g, ' ').trim();
    if (!t || /^\d+$/.test(t)) return '';
    return t;
  }

  /* 从日志行里解析资源编号。识别：pid=123 / #123 / 编号:123 / 资源id=123，
     以及【对象】列整格就是一个编号（后端【#12 封面】这种写法）。 */
  function resourceIdOf(row) {
    if (!row) return 0;
    var g = row.querySelector('.log-g');
    var cells = [];
    if (g) { cells.push(g.getAttribute('title') || ''); cells.push(g.textContent || ''); }
    cells.push(row.innerText || '');
    for (var i = 0; i < cells.length; i++) {
      var s = String(cells[i] || '');
      var m = s.match(/pid\s*=\s*(\d+)/i)
        || s.match(/资源\s*(?:编号|id)\s*[:：=]?\s*(\d+)/i)
        || s.match(/编号\s*[:：=]\s*(\d+)/)
        || s.match(/#\s*(\d+)/)
        || (i < 2 ? s.trim().match(/^#?\s*(\d+)$/) : null);
      if (m) {
        var n = Number(m[1]);
        if (n > 0) return n;
      }
    }
    return 0;
  }

  /* 在已渲染的资源行里找这一条：有 pid 走 data-id（精确），没有就按标题全等匹配。
     —— 不做模糊匹配：宁可不中，也不跳到标题相近的另一条上。 */
  function findProductRow(pid, wantTitle) {
    try {
      if (pid) {
        var byId = document.querySelector('#productList .product-row[data-id="' + pid + '"]')
          || document.querySelector('#productList [data-id="' + pid + '"]');
        if (byId) return byId;
      }
      if (wantTitle) {
        var norm = function (s) { return String(s || '').replace(/\s+/g, ''); };
        var target = norm(wantTitle);
        var titles = document.querySelectorAll('#productList .p-title, #productList .row-title');
        for (var i = 0; i < titles.length; i++) {
          if (norm(titles[i].textContent) === target) {
            return titles[i].closest('.product-row') || titles[i].parentNode;
          }
        }
      }
    } catch (e0) { if (window.__silent) window.__silent(e0); }
    return null;
  }

  /* 把关键词写进后台搜索框并派发 input —— 走页面自带的 300ms 防抖搜索（loadProducts 带 kw 走服务端），
     这样第 2 页以后的资源也能被找到，而不是只认当前这一页。 */
  function applyAdminSearch(kw) {
    try {
      var inp = document.getElementById('adminSearch');
      if (!inp) return false;
      inp.value = kw;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } catch (e1) { if (window.__silent) window.__silent(e1); return false; }
  }

  /* 跳到资源管理并高亮这一行。页签切换 / 搜索 / 行高亮全走页面既有按钮与既有类，
     不碰内部函数（拿不到签名不硬调）。列表异步渲染，所以轮询等一下。
     找法三条腿：① data-id 精确 ② 已渲染行按标题全等 ③ 都落空就借搜索框按标题找（覆盖非第 1 页）。 */
  function gotoResource(pid, title) {
    /* 日志/报错都在弹窗里，先点弹窗自己的关闭键，把视线交回列表 */
    try {
      var mk = document.getElementById('logsMask') || document.getElementById('errMask');
      if (mk) {
        var x = mk.querySelector('[data-x]');
        if (x) x.click();
        else mk.classList.remove('open');
      }
    } catch (e2) { if (window.__silent) window.__silent(e2); }
    try {
      var tab = document.querySelector('.tab[data-tab="products"]');
      if (tab && !tab.classList.contains('active')) tab.click();
    } catch (e3) { if (window.__silent) window.__silent(e3); }

    var wantTitle = String(title || '').trim();
    var tries = 0, searched = false, resetOnce = false;
    /* 记下用户原来的搜索词：只有当"靠搜索找到了"才把搜索框留着这个标题；
       没找到就把搜索框还原，不能因为一次定位把用户的列表筛空。 */
    var prevKw = '';
    try { prevKw = String((document.getElementById('adminSearch') || {}).value || ''); } catch (e7) { prevKw = ''; }

    /* v782 B3（老板：日志点【定位资源】像没反应——页签切了，但找不到是哪一条）：
       抄前台 __ctxShowOriginal 那套【滚到中间 + 高亮 + 回执】：
       ① 滚到视口中间（block:center）② 挂 .row-flash 高亮 2 秒 ③ 成功必给【已定位】轻提示。
       原来只闪 1.6 秒且一声不响，长列表里滚完就"没了"，用户完全接不住。 */
    var flashRow = function (el) {
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      catch (e4) { try { el.scrollIntoView(); } catch (e5) {} }
      try {
        el.classList.remove('row-flash');
        void el.offsetWidth; /* 同一行被连点两次时，先撤再挂才会重放动画 */
        el.classList.add('row-flash');
        setTimeout(function () { el.classList.remove('row-flash'); }, 2000);
      } catch (e6) { if (window.__silent) window.__silent(e6); }
      tk('已定位', 'success');
    };

    /* 目标不在当前列表（被分页翻走 / 被搜索词或分类状态筛掉）时：
       清掉搜索 + 分类筛选 + 状态筛选，回到第 1 页，再找一次。
       清筛选走的是页面自己的 input/change 监听（它们内部会把 adminPage 重置成 1 再 loadProducts），
       所以不需要碰内部函数；筛选本来就是空的时候用分页条的跳页回第 1 页。 */
    var resetListFilters = function () {
      var changed = false;
      try {
        var s = document.getElementById('adminSearch');
        if (s && String(s.value || '') !== '') { s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); changed = true; }
      } catch (e8) { if (window.__silent) window.__silent(e8); }
      try {
        var fc = document.getElementById('filterCat');
        if (fc && String(fc.value || '') !== '' && String(fc.value) !== '0') {
          fc.value = '0';
          try { if (typeof initFilterCatPicker === 'function') initFilterCatPicker(); } catch (e9) { if (window.__silent) window.__silent(e9); }
          fc.dispatchEvent(new Event('change', { bubbles: true }));
          changed = true;
        }
      } catch (e10) { if (window.__silent) window.__silent(e10); }
      try {
        var fs = document.getElementById('filterStatus');
        if (fs && String(fs.value || '') !== '') {
          fs.value = '';
          try { if (window.syncSelectDisplay) window.syncSelectDisplay(fs); } catch (e11) { if (window.__silent) window.__silent(e11); }
          fs.dispatchEvent(new Event('change', { bubbles: true }));
          changed = true;
        }
      } catch (e12) { if (window.__silent) window.__silent(e12); }
      if (!changed) {
        try {
          var pager = document.getElementById('adminPager');
          var jump = pager ? pager.querySelector('.pg-jump') : null;
          var inp = jump ? jump.querySelector('input') : null;
          var goBtn = jump ? jump.querySelector('button') : null;
          if (inp && goBtn) { inp.value = '1'; goBtn.click(); }
        } catch (e13) { if (window.__silent) window.__silent(e13); }
      }
      return changed;
    };

    var seek = function () {
      tries++;
      var el = findProductRow(pid, wantTitle);
      if (el) { flashRow(el); return; }
      if (tries < (searched ? 50 : 15)) { setTimeout(seek, searched ? 200 : 120); return; }
      /* 当前列表里没有 → 借搜索框按标题再找一轮（服务端搜索，覆盖第 2 页以后的资源）。
         搜完搜索框里留着这个标题：列表就停在这条资源上，这正是"定位"想要的落点。
         搜索本身要走网络（线上实测 1~4s），所以这一轮的窗口放宽到 ~10s。 */
      if (!searched && wantTitle) {
        searched = true; tries = 0;
        if (applyAdminSearch(wantTitle)) { setTimeout(seek, 600); return; }
      }
      /* 还找不到：清筛选 + 回第 1 页再来一轮（分页翻走 / 被筛掉都能靠这一步找到），
         并当场给回执说清"已经把你带到第 1 页了"，别让用户以为点了没反应。 */
      if (!resetOnce) {
        resetOnce = true; tries = 0;
        resetListFilters();
        tk(pid ? '该资源不在当前列表，已跳到第 1 页' : '这条日志只记了标题，没有编号', 'info');
        setTimeout(seek, 800);
        return;
      }
      /* 还找不到：把搜索框还原（别把用户列表筛空），再按"用什么找的"给准确回执 */
      if (searched) applyAdminSearch(prevKw);
      tk(pid ? '资源列表里没这条' : '这条日志只记了标题，没有编号', 'info');
    };
    setTimeout(seek, 60);
  }

  /* ② 分类行
     v780（老板：右键很多失效或与实际不符）——不再靠文字猜按钮，一律按真实结构取：
     名字取 .c-name（原来取 row.textContent，会把【排序：1 / 13 个资源 / 隐藏编辑删除】一起复制走）；
     编辑 = 唯一不带 danger/status 的 .row-btn；隐藏 = .status-btn（开关）；删除 = .row-btn.danger。 */
  cm.bind(document, '.cat-row', function (row) {
    var nameEl = row.querySelector('.c-name');
    var name = nameEl ? String(nameEl.textContent || '').trim() : String(row.getAttribute('data-id') || '');
    var cid = Number(row.getAttribute('data-id') || 0);
    var pid = Number(row.getAttribute('data-parent-id') || 0);
    function catOf() {
      try {
        var list = (window.state && window.state.categories) || [];
        for (var i = 0; i < list.length; i++) { if (Number(list[i].id) === cid) return list[i]; }
      } catch (e) { if (window.__silent) window.__silent(e); }
      return null;
    }
    return [
      /* ② 主操作 */
      { label: '编辑分类', fn: function () {
        var b = row.querySelector('.row-btn:not(.danger):not(.status-btn)');
        if (b) { b.click(); return; }
        tk('这条分类没有编辑键', 'info');
      } },
      { label: '添加子类', fn: function () { addSubCategory(cid, name, pid); } },
      /* 隐藏分类：先按 state 判方向——已隐藏时给回执，不再"点了没反应" */
      { label: '隐藏分类', fn: function () {
        var c = catOf();
        if (c && Number(c.is_hidden) === 1) { tk('该分类已是隐藏状态', 'info'); return; }
        var b = row.querySelector('.status-btn');
        if (!b) { tk('这条分类没有显示开关', 'info'); return; }
        b.click();
      } },
      { sep: true },
      /* ③ 工具：批量勾选（v784）——等价于点行内勾选框，勾上就能用顶部批量条
         （批量显示 / 批量隐藏 / 批量删除），少走"先找勾选框再回头"的 2 步。
         逻辑与批量条都在 admin-data.js，跨 IIFE 一律 typeof window.xxx（规范 18.7p 坑 4）。 */
      { label: '批量勾选', fn: function () {
        if (typeof window.__wnCatBatchSel !== 'function') { tk('分类列表还没加载好，请重开分类', 'info'); return; }
        window.__wnCatBatchSel(cid);
      } },
      { sep: true },
      /* ④ 复制分享：链接与前台【分类胶囊·复制链接】同一条地址（/shop?cid=N 直达该类筛选） */
      { label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
      { label: '复制链接', fn: function () {
        if (!cid) { tk('这条分类没有编号', 'info'); return; }
        cp(location.origin + '/shop?cid=' + cid, '链接已复制');
      } },
      { sep: true },
      /* ⑥ 危险：永远最后，且前面必须有分隔线（18.7m） */
      /* v790（v782 审计清单二 B5：删除分类没有二次确认，且一级分类会连带删掉子类）：
         右键菜单项看不见后果，误触一次可能带走一整棵子树（本轮实测误删 7 个分类）。
         这里补一道全站同款 showConfirm（#confirmMask），框里先把影响面摆出来——
         子类数、受影响的资源数都由 admin-data.js 的 window.__catDelAsk 现算（翻页态会补拉一次
         分类接口取真值），不写死、不猜。确认后才执行。
         执行走 admin-data.js 的唯一入口 __catDelExec（右键与行内键共用同一份删除逻辑，
         既不重复实现，也不会连弹两次确认）。
         行内那颗红色【删除】键的行为不动：规范 5.7.1 / 9.12 明写「行内删除＝直接删 + 撤销条」。 */
      { label: '删除分类', fn: function () {
        /* 虚拟根【全部】(id=0) 右侧只有一颗隐藏占位键：以前点它静默无反应，现在给回执 */
        if (!cid) { tk('【全部】不能删除', 'info'); return; }
        var b = row.querySelector('.row-btn.danger');
        if (!b) { tk('这条分类没有删除键', 'info'); return; }
        var c = catOf();
        /* 分类数据还没到位 / 删除入口没就位 → 退回原链路（确认框仍由行内键自己弹，
           不让删除变成"点了没反应"；撤销条照样兜底） */
        if (!c || typeof window.__catDelAsk !== 'function') { b.click(); return; }
        var ok = window.__catDelAsk(c, function (imp) {
          /* 四种分支：有子类/无子类 × 有资源/无资源。资源不会跟着删，只是归入【全部】，
             所以措辞写【归入【全部】】而不是【删除】；分类本身进回收站点 60 天可恢复。
             resKnown=false（取不到计数）时如实不写数字，绝不编一个 0。 */
          var tail = '分类可在回收站点找回 60 天。';
          if (imp.kids > 0) {
            return '删除「' + imp.name + '」？会连带删除 ' + imp.kids + ' 个子分类' +
              (imp.resKnown && imp.res > 0 ? '，' + imp.res + ' 个资源将归入【全部】。' : '。') + tail;
          }
          return '删除「' + imp.name + '」？' +
            (imp.resKnown && imp.res > 0 ? imp.res + ' 个资源将归入【全部】。' : '') + tail;
        });
        if (ok === false) { b.click(); return; } /* 理论上不会发生，兜底：接管失败就走老链路 */
      } }
    ];
  }, 10);

  /* ③ 公告行
     v780（老板：右键很多失效或与实际不符）——这一行只有【显示 / 预览 / 删除】三颗键，
     原来【编辑公告】按"编辑"找、【置顶公告】按"置顶"找，两个都找不到 → 点了没反应。
     现在：编辑公告 = 选中这条（正文编辑器就在右边，选中即进入编辑）；
           置顶公告 = 把这条挪到默认公告之后的第 1 位（与拖拽排序同一份数据、同一个落库口）；
           删除公告 = .row-btn.danger。 */
  cm.bind(document, '.ann-item', function (row) {
    /* v782 B6（老板：公告【复制标题】复制到"公告"两个字/一串按钮文字）：
       根因是标题为空时回退取 row.textContent —— 那里面全是【排序：3 显示 预览 删除】这类按钮文字，
       跟"这是哪一条公告"毫无关系。现在标题为空时不再碰 textContent，
       用 annLabelOf() 生成可识别的标识（空标题 → 正文开头 20 字，正文也没有才落到占位符）。 */
    var t = '';
    try {
      var ti = row.querySelector('.ann-title-input');
      t = ti ? String(ti.value || '').trim() : '';
    } catch (eT) { t = ''; }
    var lbl = t || annLabelOf(row); /* 只用于回执文字；置顶逻辑仍用真标题 t（空标题会被规则挡住并说明原因） */
    var isDefault = row.classList.contains('primary'); /* level=1 的默认公告，永远第一，不许被顶掉 */
    return [
      { label: '编辑公告', fn: function () {
        var ti2 = row.querySelector('.ann-title-input');
        /* 点标题框 = 选中这一条（行内既有动作 annSelectLight），编辑器随后就是它的正文 */
        if (ti2) { try { ti2.click(); } catch (e0) {} }
        else { try { row.click(); } catch (e1) {} }
        var ed = document.querySelector('#annEditorSlot #setAnnouncement') || document.getElementById('setAnnouncement');
        if (ed) { try { ed.focus({ preventScroll: true }); } catch (e2) {} }
        tk('正在编辑【' + lbl + '】', 'info');
      } },
      /* 复制标题：有标题就复制标题；没标题就复制【（无标题公告）+ 正文开头 20 字】——
         两条空标题公告也能靠正文区分开，绝不会再复制成按钮文字。 */
      { label: '复制标题', fn: function () {
        var real = '';
        try {
          var ti3 = row.querySelector('.ann-title-input');
          real = ti3 ? String(ti3.value || '').trim() : '';
        } catch (eT2) { real = ''; }
        if (real) { cp(real, '标题已复制'); return; }
        var body = String(annRawOf(row) || '').replace(/\s+/g, ' ').trim();
        if (body) { cp('（无标题公告）' + body.slice(0, 20), '无标题，已复制正文'); return; }
        cp('（无标题公告）', '该公告无标题');
      } },
      /* v793（规范 18.7o 后台公告行定稿顺序：编辑公告／复制标题／复制链接／复制内容／置顶公告／删除公告）：
         原来这一行漏了【复制链接】——18.7o 表里有、代码里没有。
         链接走前台公告直达参数 ?ann=ID（__applyDeepLink 进站直接打开这一条），
         与前台【公告·复制链接】同一条地址；id 由 admin-media.js 的 renderAnnList 写进 data-id。
         复制本身复用本文件已有的 cp()（clipboard → execCommand 兜底 → toast【链接已复制】），
         不另写一套剪贴板逻辑；拿不到 id 才用 tk 回执。 */
      { label: '复制链接', fn: function () {
        var id = Number(row.dataset.id) || 0;
        if (!id) { tk('暂无公告链接', 'info'); return; }
        cp(location.origin + '/shop?ann=' + id, '链接已复制');
      } },
      /* 复制内容 = 正文原样（去 HTML 标签，保留换行与空行） */
      { label: '复制内容', fn: function () {
        var body = annRawOf(row);
        if (!body) { tk('这条公告没有正文', 'info'); return; }
        cp(body, '内容已复制');
      } },
      /* 置顶公告：默认公告（level=1）已经在最前，不需要也不能被顶掉 */
      { label: '置顶公告', fn: function () {
        if (isDefault) { tk('默认公告本来就在最前', 'info'); return; }
        if (typeof window.__annPinTop !== 'function') { tk('公告列表还没加载好，请重开公告', 'info'); return; }
        var r = window.__annPinTop(t);
        if (r && r.ok) { tk('已置顶【' + lbl + '】，点确定保存', 'success'); }
        else { tk((r && r.msg) || '置顶失败', 'info'); }
      } },
      { label: '删除公告', fn: function () {
        var b = row.querySelector('.row-btn.danger');
        if (b) { b.click(); return; }
        tk('这条公告没有删除键', 'info');
      } }
    ];
  }, 10);

  /* ④ 账号行（账号树）
     v780（老板：右键很多失效或与实际不符）——行内按钮带稳定标记 data-ua（edit/pwd/status/del），
     不再按文字找：原来【重置密码】按"密码/重置"找，按钮实际叫【改密】；
     【停用账号】按"停用/禁用"找，按钮实际叫【冻结/解冻】——两条都是死键。
     名字取 .u-name b（原来取 row.textContent，会把【2 项权限 / 已停用 / 下级 2 个…】一起复制走）。 */
  /* 账号行的批量态（v784）：账号树原本没有勾选框、也没有批量条，本文件里补一套最轻的选择，
     勾选框/批量条的视觉与动画全部复用已有件（.cat-check 的 20×20 口径 + 全站 .batch-bar 组件
     + window.__setBatchBar 的 220ms 展开），不新造视觉。 */
  var acctSel = {};            /* uid -> true；只在批量态有效 */
  function acctBarEl() {
    var box = document.getElementById('usBody');
    if (!box) return null;
    var bar = document.getElementById('wnAcctBatchBar');
    if (bar && box.contains(bar)) return bar;
    bar = document.createElement('div');
    bar.className = 'batch-bar btn-fit-group';
    bar.id = 'wnAcctBatchBar';
    bar.innerHTML = '<span class="batch-count-label">已选 <b id="wnAcctCount" aria-live="polite" aria-atomic="true">0</b> 项</span>' +
      '<div class="batch-group">' +
      '<button type="button" class="batch-btn" id="wnAcctFreeze" data-pri="3" title="批量冻结">批量冻结</button>' +
      '<button type="button" class="batch-btn" id="wnAcctUnfreeze" data-pri="4" title="批量解冻">批量解冻</button>' +
      '<button type="button" class="batch-btn danger" id="wnAcctDel" data-pri="2" title="批量删除" data-perm="account.del">批量删除</button>' +
      '<button type="button" class="batch-btn" id="wnAcctCancel" data-pri="1" title="取消选中">取消选中</button>' +
      '</div>';
    var tree = box.querySelector('.u-tree');
    if (tree && tree.parentNode === box) box.insertBefore(bar, tree);
    else box.insertBefore(bar, box.firstChild);
    bar.querySelector('#wnAcctFreeze').addEventListener('click', function () { acctRun('freeze'); });
    bar.querySelector('#wnAcctUnfreeze').addEventListener('click', function () { acctRun('unfreeze'); });
    bar.querySelector('#wnAcctDel').addEventListener('click', function () { acctRun('del'); });
    bar.querySelector('#wnAcctCancel').addEventListener('click', function () { acctExit(true); tk('已退出批量', 'info'); });
    return bar;
  }
  function acctSync() {
    var n = 0;
    for (var k in acctSel) { if (Object.prototype.hasOwnProperty.call(acctSel, k) && acctSel[k]) n++; }
    /* 先把批量条建出来，再写计数——反过来的话首次进批量时 #wnAcctCount 还不存在，
       计数写了个空，栏里永远显示【已选 0】（实测踩过） */
    var bar = acctBarEl();
    var b = document.getElementById('wnAcctCount');
    if (b) b.textContent = String(n);
    if (bar && window.__setBatchBar) window.__setBatchBar(bar, n > 0);
    return n;
  }
  /* 勾选框按行补（账号树是 innerHTML 重铺的，重铺后自动消失 = 批量态自然结束） */
  function acctEnsureChecks() {
    var rows = document.querySelectorAll('#usBody .u-row');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var uid = String(r.getAttribute('data-uid') || '');
      if (!uid) continue;
      var cb = r.querySelector('.u-check');
      if (!cb) {
        cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'u-check';
        cb.setAttribute('data-uid', uid);
        cb.setAttribute('aria-label', '选择账号：' + (String((r.querySelector('.u-name b') || {}).textContent || '').trim() || uid));
        /* 尺寸/颜色照搬分类行 .cat-check（admin-data.js 内联那套），不新加 CSS */
        cb.style.cssText = 'width:20px;height:20px;cursor:pointer;flex:0 0 auto;accent-color:var(--blue1);';
        cb.addEventListener('change', function () {
          var id = String(this.getAttribute('data-uid') || '');
          if (!id) return;
          if (this.checked) acctSel[id] = true; else { try { delete acctSel[id]; } catch (e0) { acctSel[id] = false; } }
          acctSync();
        });
        r.insertBefore(cb, r.firstChild);
      }
      cb.checked = !!acctSel[uid];
    }
    return rows.length;
  }
  /* 退出批量态：把补进去的勾选框全摘掉，不留状态（规范：临时态用完必须收干净） */
  function acctExit(clearSel) {
    if (clearSel) acctSel = {};
    var box = document.getElementById('usBody');
    if (box) {
      var cbs = box.querySelectorAll('.u-check');
      for (var i = 0; i < cbs.length; i++) { if (cbs[i].parentNode) cbs[i].parentNode.removeChild(cbs[i]); }
    }
    var bar = document.getElementById('wnAcctBatchBar');
    if (bar) {
      if (window.__setBatchBar) window.__setBatchBar(bar, false);
      setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 280);
    }
  }
  function acctSelfName() { try { return String((window.__me && window.__me.username) || ''); } catch (e) { return ''; } }
  function acctRowName(id) {
    /* 只取 .u-name b（账号名本身）——.u-name 里还挂着【（我）/权限摘要…】这些标签文字，
       拿整段去比会把名字前缀相同的另一个账号误判成自己 */
    var r = document.querySelector('#usBody .u-row[data-uid="' + Number(id) + '"]');
    var n = r ? r.querySelector('.u-name b') : null;
    return n ? String(n.textContent || '').trim() : '';
  }
  function acctPick() {
    var ids = [];
    for (var k in acctSel) { if (Object.prototype.hasOwnProperty.call(acctSel, k) && acctSel[k]) ids.push(Number(k)); }
    var self = acctSelfName();
    /* 自己不能冻/删自己：那一行带着【（我）】，跳过并在回执里说清为什么少算了 */
    return ids.filter(function (id) {
      if (!id) return false;
      if (self && acctRowName(id) === self) return false;
      return true;
    });
  }
  /* 批量动作：一条条打公开接口（PUT /api/admin/users op:status ｜ DELETE ?id=），
     失败也继续，最后报【成功 N 个 / 失败 M 个】——与全站批量口径一致。 */
  function acctRun(kind) {
    var ids = acctPick();
    if (!ids.length) { tk('先勾选账号（不能选自己）', 'info'); return; }
    var perm = kind === 'del' ? 'account.del' : 'account.status';
    if (window.__permCan && !window.__permCan(perm)) {
      tk(window.__permWhy ? window.__permWhy(perm) : '该功能未开放', 'info');
      return;
    }
    var word = kind === 'del' ? '删除' : (kind === 'unfreeze' ? '解冻' : '冻结');
    var go = function () {
      var done = 0, fail = 0;
      var one = function (id) {
        if (kind === 'del') return fetch('/api/admin/users?id=' + id, { method: 'DELETE', credentials: 'include' }).then(function (r) { return r.json(); });
        return fetch('/api/admin/users', {
          method: 'PUT', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: id, op: 'status', status: kind === 'unfreeze' ? 1 : 0 })
        }).then(function (r) { return r.json(); });
      };
      var next = function (i) {
        if (i >= ids.length) {
          tk(done ? ('已' + word + ' ' + done + ' 个账号' + (fail ? ('，' + fail + ' 个失败') : '')) : (word + '失败，请重试'), done ? (fail ? 'info' : 'success') : 'error');
          acctExit(true);
          /* 账号树重铺：入口由 admin-import.js 挂在 window 上（跨 IIFE 不许裸标识符） */
          if (typeof window.__usReload === 'function') { try { window.__usReload(); } catch (eR) { if (window.__silent) window.__silent(eR); } }
          return;
        }
        one(ids[i]).then(function (j) { if (j && j.ok) done++; else fail++; })
          .catch(function () { fail++; })
          .then(function () { next(i + 1); });
      };
      next(0);
    };
    /* 删除是危险项：先过一次全站同款确认框（保留期与文案跟单条删除同一套） */
    if (kind === 'del') {
      if (typeof window.showConfirm !== 'function') { go(); return; }
      window.showConfirm('批量删除', '共 ' + ids.length + ' 个账号，删除后进入回收站点，保留 60 天可恢复。', function (close) { close(); go(); });
      return;
    }
    go();
  }

  cm.bind(document, '.u-row', function (row) {
    var nameEl = row.querySelector('.u-name b') || row.querySelector('.u-name');
    var name = nameEl ? String(nameEl.textContent || '').trim() : String(row.getAttribute('data-uid') || '');
    function btnOf(ua) { return row.querySelector('[data-ua="' + ua + '"]'); }
    return [
      /* ② 主操作 */
      { label: '编辑账号', fn: function () { var b = btnOf('edit'); if (b) b.click(); else tk('这个账号没有编辑键', 'info'); } },
      { label: '重置密码', fn: function () { var b = btnOf('pwd'); if (b) b.click(); else tk('这个账号没有改密键', 'info'); } },
      /* 停用账号：data-st=1 表示当前已停用（按钮此时显示【解冻】），再点会把它启用——方向必须自己判 */
      { label: '停用账号', fn: function () {
        var b = btnOf('status');
        if (!b) { tk('这个账号没有停用键', 'info'); return; }
        if (String(b.getAttribute('data-st') || '0') === '1') { tk('该账号已是停用状态', 'info'); return; }
        b.click();
      } },
      { sep: true },
      /* ③ 工具：批量勾选（v784，老板 v782 审计：凡有行+可批量的位置都要有） */
      { label: '批量勾选', fn: function () {
        if (!document.getElementById('usBody')) { tk('先打开账号管理', 'info'); return; }
        var uid = String(row.getAttribute('data-uid') || '');
        if (!uid) { tk('这个账号没有编号', 'info'); return; }
        /* 批量条不在 = 上一轮的批量态已经随弹窗关掉了（账号树是 innerHTML 重铺的），
           这时必须先把选择清掉，否则会给新一屏冷不丁勾上几个"幽灵选中"。 */
        if (!document.getElementById('wnAcctBatchBar')) acctSel = {};
        acctEnsureChecks();
        var cb = row.querySelector('.u-check');
        if (cb && !cb.checked) { cb.checked = true; acctSel[uid] = true; }
        acctSync();
        tk('已进入批量', 'success');
      } },
      { sep: true },
      /* ④ 复制 */
      { label: '复制账号', fn: function () { cp(name, '账号已复制'); } },
      { sep: true },
      /* ⑥ 危险：永远最后且有分隔线 */
      { label: '删除账号', fn: function () { var b = btnOf('del'); if (b) b.click(); else tk('这个账号没有删除键', 'info'); } }
    ];
  }, 10);

  /* ===== v784 【对象日志】共用件 =====
     一件事：把【操作日志】弹窗按一个对象（资源标题 / 分类名）筛一遍。
     为什么不能只改搜索框：范围默认是【1 天】、上面可能还挂着【只看某人】——
     两个条件任意一个没收掉，筛出来的"几乎没有"就会被当成"这对象没日志"（老板最怕的假空）。
     所以顺序固定：先摘【只看某人】→ 范围切 30 天 → 等列表画完 → 写关键词点搜索。
     范围切换会自己发一次 load()，必须等它画完再搜，否则两次请求抢着上屏，后回来的那份会把筛好的结果盖掉。 */
  function logsReadyBody() {
    var body = document.getElementById('logsBody');
    if (!body) return false;
    return body.querySelectorAll('.log-row').length > 0 && body.querySelectorAll('.log-skel').length === 0;
  }
  function openLogsByObject(kw, hitRow) {
    kw = String(kw || '').replace(/\s+/g, ' ').trim();
    if (!kw) { tk('这条日志没记对象', 'info'); return; }
    /* 资源采集弹窗里也有 .log-row（不是操作日志）——那边没有 #logsQ，走"打开日志弹窗"这条路 */
    var mask = document.getElementById('logsMask');
    if (!mask || !mask.classList.contains('open')) {
      var entry = document.getElementById('logsBtn');
      if (!entry) {
        var btns = document.querySelectorAll('button');
        for (var bi = 0; bi < btns.length; bi++) {
          var bt = String(btns[bi].textContent || '').replace(/\s+/g, '');
          if (bt && bt.indexOf('操作日志') >= 0) { entry = btns[bi]; break; }
        }
      }
      if (!entry) { tk('暂时找不到日志入口', 'info'); return; }
      try { entry.click(); } catch (eC) { if (window.__silent) window.__silent(eC); }
    }
    var tries = 0;
    var fill = function () {
      tries++;
      var qEl = document.getElementById('logsQ');
      if (!qEl) {
        if (tries < 25) { setTimeout(fill, 120); return; }
        tk('暂时找不到日志入口', 'info');
        return;
      }
      /* ① 摘掉【只看某人】——不摘的话对象筛选会被人筛 AND 掉 */
      var wc = document.getElementById('logsWhoClear');
      if (wc && wc.offsetParent !== null) { try { wc.click(); } catch (eW) { if (window.__silent) window.__silent(eW); } }
      /* ② 范围切 30 天：资源大多是几天前改的，1 天里查不到等于"没记日志" */
      var wide = document.querySelector('#logsRange .logs-rbtn[data-days="30"]');
      if (wide && !wide.classList.contains('on')) { try { wide.click(); } catch (eD) { if (window.__silent) window.__silent(eD); } }
      var wait = 0;
      var thenSearch = function () {
        wait++;
        if (!logsReadyBody() && wait < 25) { setTimeout(thenSearch, 150); return; }
        var q2 = document.getElementById('logsQ');
        if (!q2) return;
        try { q2.value = kw; q2.dispatchEvent(new Event('input', { bubbles: true })); } catch (eI) { q2.value = kw; }
        var go = document.getElementById('logsGo');
        if (go) { try { go.click(); } catch (eG) { if (window.__silent) window.__silent(eG); } }
        else {
          try { q2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } catch (eK) { if (window.__silent) window.__silent(eK); }
        }
        tk('已按对象筛选', 'success');
      };
      setTimeout(thenSearch, 160);
    };
    setTimeout(fill, 80);
  }

  /* ⑤ 操作日志行
     v768 加三项（按人筛选 / 按天分组 / 导出日志），并按 ①查看→②主操作→③复制→④整理 重排。
     v780：选择器收窄到 #logsBody —— 资源采集弹窗的【采集记录】也用 .log-row，
     不收窄的话那几行会弹出"操作日志"的菜单（定位资源/按天分组对采集记录毫无意义）。
     v784：① 查看组补【对象日志】——按这条日志的对象再筛一遍（老板 v782 审计："排查这资源谁改的价要来回翻 20 条"）。 */
  cm.bind(document, '#logsBody .log-row:not(.log-skel)', function (row) {
    return [
      /* ① 查看 */
      { label: '展开全文', fn: function () { row.click(); } },
      { label: '对象日志', fn: function () {
        var t = resourceTitleOf(row);
        if (!t) {
          /* 只记了编号、没有标题的对象（比如"#12 封面"）：退回对象格原文，末端兜不住才如实说没有 */
          var g = row.querySelector('.log-g');
          t = g ? String(g.getAttribute('title') || g.textContent || '').trim() : '';
        }
        openLogsByObject(t, row);
      } },
      { sep: true },
      /* ② 主操作：有编号按编号跳；只记了标题就按标题反查；两样都没有才说没有 */
      { label: '定位资源', fn: function () {
        var pid = resourceIdOf(row);
        if (pid) { gotoResource(pid, ''); return; }
        var title = resourceTitleOf(row);
        if (title) { gotoResource(0, title); return; }
        tk('这条日志没记对象', 'info');
      } },
      { sep: true },
      /* ③ 复制 */
      { label: '复制内容', fn: function () { cp(row.innerText, '日志已复制'); } },
      { label: '复制时间', fn: function () {
        var t = row.querySelector('.log-t-full') || row.querySelector('.log-t') || row.querySelector('.t, .time, [data-f=at]');
        cp(t ? t.textContent.trim() : row.innerText.slice(0, 19), '时间已复制');
      } },
      /* 导出日志：按弹窗当前【时间范围 + 搜索词 + 只看某账号】拉全量导 CSV（不是眼前这一页 20 条） */
      { label: '导出日志', fn: function () {
        var days = 1, qv = '', whov = '';
        try {
          var onB = document.querySelector('#logsRange .logs-rbtn.on');
          days = Number(onB && onB.getAttribute('data-days')) || 1;
          var qi = document.getElementById('logsQ');
          qv = qi ? String(qi.value || '').trim() : '';
          var wc = document.querySelector('#logsDaily .log-who.on');
          whov = wc ? String(wc.getAttribute('data-who') || '') : '';
        } catch (eR) { if (window.__silent) window.__silent(eR); }
        fetch('/api/admin/logs?page=1&size=0&days=' + days + '&q=' + encodeURIComponent(qv) + '&who=' + encodeURIComponent(whov),
          { credentials: 'same-origin', cache: 'no-cache' })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.ok) throw new Error((d && d.msg) || '读取失败');
            var list = d.list || [];
            if (!list.length) { tk('这段时间没有日志', 'info'); return; }
            var out = [['时间', '操作人', '动作', '对象']];
            list.forEach(function (r0) {
              out.push([logBjTime(r0.at), r0.who || 'admin', r0.action || '', r0.target || '']);
            });
            if (!csvDownload('操作日志-' + (days === 1 ? '今天' : '近' + days + '天') + '-' + stampNow() + '.csv', out)) {
              tk('导出失败，请刷新后重试', 'error');
              return;
            }
            tk('已导出 ' + (out.length - 1) + ' 条日志', 'success');
          })
          .catch(function (e) { tk('导出失败：' + ((e && e.message) || '请重试'), 'error'); });
      } },
      { sep: true },
      /* ④ 整理 */
      /* 按人筛选：走日报里的账号标签（服务端 who= 精确筛，翻页也准）；
         没有这个人的标签时才回落到搜索框（q 只查【动作 / 对象】，按人名搜多半搜空，所以不作为首选） */
      { label: '按人筛选', fn: function () {
        var wEl = row.querySelector('.log-w');
        var who = wEl ? String(wEl.textContent || '').trim() : '';
        if (!who) who = String(row.getAttribute('data-who') || '').trim();
        if (!who) { tk('这条日志没有操作人', 'info'); return; }
        var chip = null;
        try {
          var chips = document.querySelectorAll('#logsDaily .log-who');
          for (var i = 0; i < chips.length; i++) {
            if (String(chips[i].getAttribute('data-who') || '') === who) { chip = chips[i]; break; }
          }
        } catch (eC) { chip = null; }
        if (chip) {
          if (chip.classList.contains('on')) { tk('已经是只看【' + who + '】', 'info'); return; }
          try { chip.click(); tk('只看【' + who + '】', 'success'); } catch (eC2) { tk('筛选失败，请手动点账号标签', 'error'); }
          return;
        }
        var q = document.getElementById('logsQ');
        var go = document.getElementById('logsGo');
        if (!q) { tk('先打开操作日志', 'info'); return; }
        q.value = who;
        try { q.dispatchEvent(new Event('input', { bubbles: true })); } catch (eI) {}
        if (go) go.click();
        tk('已按【' + who + '】筛选', 'success');
      } },
      /* 按天分组：给当前列表加日期小标题（再点一次取消）；被筛选隐藏的行不参与分组 */
      { label: '按天分组', fn: function () {
        var body = document.getElementById('logsBody');
        if (!body) { tk('先打开操作日志', 'info'); return; }
        var marks = body.querySelectorAll('.wn-day-sep');
        if (marks.length) {
          for (var m = 0; m < marks.length; m++) { if (marks[m].parentNode) marks[m].parentNode.removeChild(marks[m]); }
          tk('已取消按天分组', 'info');
          return;
        }
        var rows = body.querySelectorAll('.log-row');
        var groups = [];
        var lastDay = '';
        for (var i = 0; i < rows.length; i++) {
          var r = rows[i];
          if (r.classList.contains('log-skel')) continue;
          if (r.style.display === 'none') continue;
          var tEl = r.querySelector('.log-t-full') || r.querySelector('.log-t');
          var txt = tEl ? String(tEl.textContent || '').trim() : '';
          var day = txt.slice(0, 10);
          if (!day) continue;
          if (day !== lastDay) { groups.push({ day: day, row: r, n: 0 }); lastDay = day; }
          groups[groups.length - 1].n++;
        }
        if (!groups.length) { tk('没有可分组的数据', 'info'); return; }
        groups.forEach(function (g) {
          var h = document.createElement('div');
          h.className = 'ct-today wn-day-sep';
          h.textContent = g.day + '（' + g.n + ' 条）';
          if (g.row.parentNode) g.row.parentNode.insertBefore(h, g.row);
        });
        tk('已按天分 ' + groups.length + ' 组', 'success');
      } }
    ];
  }, 10);

  /* ⑥ 前端报错行
     v780（老板：右键很多失效或与实际不符）——报错行本身没有 click 动作、也没有单条删除键：
     原来【展开全文】= row.click()（空动作）、【删除记录】按"删除"找（报错行里根本没有删除键），
     两条都是死键。现在：展开全文 = 开合行内的 <details class="err-stack">；
     删除记录 = 走 DELETE /api/admin/errors?id=N（后端 v780 起支持按条删）。 */
  cm.bind(document, '.err-row', function (row) {
    var eid = Number(row.getAttribute('data-id') || 0);
    function det() { return row.querySelector('details.err-stack'); }
    return [
      { label: '展开全文', fn: function () {
        var d = det();
        if (!d) { tk('这条报错没有调用栈', 'info'); return; }
        d.open = !d.open;
        tk(d.open ? '已展开调用栈' : '已收起调用栈', 'info');
      } },
      { label: '复制内容', fn: function () { cp(row.innerText, '报错已复制'); } },
      { label: '复制堆栈', fn: function () {
        var s = row.querySelector('.err-stack pre') || row.querySelector('pre, code, .stack');
        cp(s ? s.textContent : row.innerText, '堆栈已复制');
      } },
      /* 复制上报：按固定格式拼一段可以直接甩给开发的内容 */
      { label: '复制上报', fn: function () {
        var msgEl = row.querySelector('.err-msg');
        var pageEl = row.querySelector('.err-page');
        var metaEl = row.querySelector('.err-meta');
        var stackEl = row.querySelector('.err-stack pre, pre, .stack, code');
        var page = pageEl ? pageEl.textContent.trim() : '';
        if (!page) page = location.pathname;
        var when = '';
        if (metaEl) { var sp = metaEl.querySelector('span'); if (sp) when = sp.textContent.trim(); }
        if (!when) when = new Date().toLocaleString('zh-CN', { hour12: false });
        var msg = msgEl ? msgEl.textContent.trim() : plainOf(row);
        var stack = stackEl ? plainOf(stackEl) : '';
        var out = '【前端报错】\n页面：' + page + '\n时间：' + when + '\n内容：' + msg + '\n堆栈：' + (stack || '（无）');
        cp(out, '报错信息已复制');
      } },
      /* 删除记录：清空式接口只删全部，单条必须带 id；接口不支持时明确说清，不假装删掉 */
      { label: '删除记录', fn: function () {
        if (!eid) { tk('这条报错没有编号，请用顶部【清空记录】', 'info'); return; }
        var go = function () {
          fetch('/api/admin/errors?id=' + eid, { method: 'DELETE', credentials: 'include' })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (!d || !d.ok) { tk((d && d.msg) || '删除失败', 'error'); return; }
              tk('已删除这条记录', 'success');
              row.remove();
            })
            .catch(function () { tk('删除失败，请检查网络', 'error'); });
        };
        if (window.showConfirm) window.showConfirm('删除记录', '删除后无法恢复，是否继续', function (close) { close(); go(); });
        else go();
      } }
    ];
  }, 10);

  /* ⑦ 文件卡（图仓 / 编辑器里的文件卡）
     v780（老板：右键很多失效或与实际不符）——
     ① 【复制链接】原来读 img.src，文件卡里根本没有 img，回落成了内部 id（复制出来是 fc_xxx）；
        改读卡内隐藏的 <a data-dl href>（就是文件真实地址），再回落 img.src / data-url。
     ② 【插入正文】原来 = card.click()（文件卡没有 click 动作，点了没反应）；
        改为在当前正文编辑器光标处插入一条指向该文件的链接（没有编辑器就把链接复制走）。 */
  cm.bind(document, '.file-card-wrap', function (card, e) {
    var fid = card.getAttribute('data-file-id') || '';
    var nameEl = card.querySelector('.file-card-name');
    var name = nameEl ? String(nameEl.textContent || '').trim() : fid;
    function urlOf() {
      var a = card.querySelector('a[data-dl][href]') || card.querySelector('a[href]');
      var img = card.querySelector('img');
      return String((a && a.getAttribute('href')) || card.getAttribute('data-url') || (img && (img.currentSrc || img.src)) || '');
    }
    /* v784：右键真正命中的可能是【文件夹里的某一行】(.file-folder-item, 带 data-key)，
       这时要下载/复制的是那一行，不是整卡。e.target 是 contextmenu 的真实目标，
       而 _ctxMenuLastHit 只是 closest 出来的卡片——所以这里必须看 e.target。 */
    function hitRow() {
      try { return e && e.target && e.target.closest ? e.target.closest('.file-folder-item') : null; } catch (e0) { return null; }
    }
    function targetOf() {
      var r = hitRow();
      if (r && !r.classList.contains('is-folder')) {
        var key = String(r.getAttribute('data-key') || '');
        if (key) {
          var fnameEl = r.querySelector('.fname');
          return { url: location.origin + '/files/' + key, name: fnameEl ? String(fnameEl.textContent || '').trim() : name };
        }
      }
      return { url: urlOf(), name: name || fid };
    }
    /* 相对地址补成绝对地址（复制/下载都要能直接粘出去） */
    function absOf(u) {
      u = String(u || '').trim();
      if (!u) return '';
      if (/^(?:https?:)?\/\//i.test(u) || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) return u;
      return location.origin + (u.charAt(0) === '/' ? u : '/' + u);
    }
    return [
      /* 插入正文：在最近的 contenteditable 里插一条链接（复用浏览器原生插入，不新造编辑器逻辑） */
      { label: '插入正文', fn: function () {
        var url = urlOf();
        if (!url) { tk('这个文件没有地址', 'info'); return; }
        var host = card.closest('[contenteditable="true"]') || document.querySelector('.rte-editor:focus') || document.querySelector('[contenteditable="true"]:focus');
        if (!host) { cp(url, '已复制链接，粘贴到正文即可'); return; }
        try { host.focus(); } catch (e0) {}
        var html = '<a href="' + String(url).replace(/"/g, '&quot;') + '" target="_blank" rel="noopener">' + String(name).replace(/</g, '&lt;') + '</a>';
        var ok = false;
        try { ok = document.execCommand('insertHTML', false, html); } catch (e1) { ok = false; }
        if (ok) { tk('已插入正文', 'success'); return; }
        /* 老浏览器/选区不在编辑器里时兜底：追加到正文末尾 */
        try { host.insertAdjacentHTML('beforeend', html); tk('已插到正文末尾', 'success'); } catch (e2) { cp(url, '已复制链接，粘贴到正文即可'); }
      } },
      /* v784 ② 主操作：下载文件（老板 v782 审计 P1）——不用先点开/复制链接再存，
         直接 a[download] 触发浏览器下载；跨域时 download 属性会被忽略，退化成"新窗口打开"，
         这也是浏览器自己的行为，不拦。 */
      { label: '下载文件', fn: function () {
        var d = targetOf();
        var url = absOf(d.url);
        if (!url) { tk('这个文件没有地址', 'info'); return; }
        try {
          var a = document.createElement('a');
          a.href = url;
          if (d.name) a.download = String(d.name).replace(/[\\/:*?"<>|]/g, '_');
          a.rel = 'noopener';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } catch (eDl) { if (window.__silent) window.__silent(eDl); tk('下载失败，请复制链接后手动打开', 'error'); return; }
        tk('开始下载', 'success');
      } },
      { label: '复制链接', fn: function () {
        var url = absOf(targetOf().url);
        if (!url) { tk('这个文件没有地址', 'info'); return; }
        /* v784：回执统一成全站同一句（18.7y）——原来是【地址已复制】，与资源行【链接已复制】两套词 */
        cp(url, '链接已复制');
      } },
      { label: '复制名称', fn: function () { cp(name || fid, '名称已复制'); } },
      { sep: true },
      /* ⑥ 危险：永远最后且有分隔线（18.7m） */
      { label: '删除文件', fn: function () {
        var b = card.querySelector('.file-card-del') || card.querySelector('[data-action="del-card"]');
        if (b) { b.click(); return; }
        tk('这个文件卡没有删除键', 'info');
      } }
    ];
  }, 10);

  /* ⑧ 导入历史
     v780（老板：右键很多失效或与实际不符）——.imp-hist-row 行内没有任何按钮、也没有 click 动作：
     原来【查看详情】= row.click()（空动作）、【重新导入】按"重新/导入"找（行里没有这颗键），
     两条都是死键。现在：查看详情 = 弹一个小窗把这行记的四项摆开（时间/文件/结果/失败说明）；
     重新导入 = 回到批量导入的上传步骤，让用户重新选同一个文件（历史里只存文件名，没有原始表格）。 */
  cm.bind(document, '.imp-hist-row', function (row) {
    var cells = row.querySelectorAll('.t, .f, .r');
    var at = cells[0] ? String(cells[0].textContent || '').trim() : '';
    var file = cells[1] ? String(cells[1].textContent || '').trim() : '';
    var res = cells[2] ? String(cells[2].textContent || '').trim() : '';
    var noteEl = row.nextElementSibling && row.nextElementSibling.classList.contains('imp-hist-note') ? row.nextElementSibling : null;
    var note = noteEl ? String(noteEl.textContent || '').trim() : '';
    return [
      { label: '查看详情', fn: function () {
        var old = document.getElementById('wnHistDetailMask');
        if (old) old.remove();
        var mask = document.createElement('div');
        mask.className = 'modal-mask';
        mask.id = 'wnHistDetailMask';
        var esc = window.escapeHtml || function (s) { return String(s == null ? '' : s).replace(/</g, '&lt;'); };
        mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="导入详情">' +
          (window.__frag ? window.__frag.modalHead('导入详情') : '<h2 class="modal-title">导入详情</h2>') +
          '<div class="imp-log" style="max-height:260px">' +
          '<div>时间：' + esc(at || '—') + '</div>' +
          '<div>文件：' + esc(file || '—') + '</div>' +
          '<div>结果：' + esc(res || '—') + '</div>' +
          '<div>说明：' + esc(note || '—') + '</div>' +
          '</div>' +
          '<div class="modal-footer"><button type="button" class="modal-close" data-x="1">关闭</button></div>' +
          '</div>';
        document.body.appendChild(mask);
        requestAnimationFrame(function () { mask.classList.add('open'); });
        if (window.syncBodyLock) window.syncBodyLock();
        mask.addEventListener('click', function (e) {
          if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) {
            mask.classList.remove('open');
            setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
          }
        });
      } },
      { label: '复制内容', fn: function () {
        var lines = ['时间：' + (at || '—'), '文件：' + (file || '—'), '结果：' + (res || '—')];
        if (note) lines.push('说明：' + note);
        cp(lines.join('\n'), '导入记录已复制');
      } },
      /* 重新导入（v781 老板：【导入历史里的"重新导入"要真能用】）
         现状：历史只记结果，不记原始表格（表格是二进制，localStorage 放不下）→ 所以这里做【方案 A】：
         把这次导入的结果原样摊开（成功/失败/跳过 + 全部错误明细），再给一颗【重新选择文件上传】，
         直接把系统的文件选择器叫起来，并明说【要选同一个文件】。
         TODO（方案 B，需改数据结构，本轮不做）：导入成功时把整张表写进 IndexedDB（容量够，不用 localStorage），
         key 用自增 id 或 file+at；历史里存这个 id；重新导入时从 IndexedDB 读回 ArrayBuffer 直接重跑 doImport。
         落点：admin-import.js 的 impHistPush() / renderImpHist() + 本菜单项。 */
      { label: '重新导入', fn: function () {
        var esc2 = window.escapeHtml || function (s) { return String(s == null ? '' : s).replace(/</g, '&lt;'); };
        var idx = Number(row.getAttribute('data-his-idx'));
        var rec = null;
        try {
          var hist = JSON.parse(localStorage.getItem('wnzyq_import_hist') || '[]');
          if (Array.isArray(hist) && isFinite(idx) && idx >= 0 && idx < hist.length) rec = hist[idx];
        } catch (eH) { rec = null; }
        var okN = Number(rec && rec.ok) || 0;
        var badN = Number(rec && rec.bad) || 0;
        var skipN = (Number(rec && rec.skipped) || 0) + (Number(rec && rec.ignored) || 0);
        var detail;
        if (rec && Array.isArray(rec.errs)) {
          detail = rec.errs.length
            ? '<div class="imp-log" style="max-height:180px;white-space:pre-wrap">' + rec.errs.map(function (x) { return esc2(x); }).join('\n') + '</div>'
            : '<div class="imp-log-sum">这次导入没有失败条目</div>';
        } else {
          detail = '<div class="imp-log-sum">这次导入的失败明细没有存下来（旧记录）</div>';
        }
        var oldM = document.getElementById('wnReimportMask'); if (oldM) oldM.remove();
        var m = document.createElement('div');
        m.className = 'modal-mask'; m.id = 'wnReimportMask';
        m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="重新导入">' +
          (window.__frag ? window.__frag.modalHead('重新导入') : '<h2 class="modal-title">重新导入</h2>') +
          '<div class="imp-log" style="max-height:120px;white-space:pre-wrap">' +
          '<div>时间：' + esc2(at || '—') + '</div>' +
          '<div>文件：' + esc2(file || '—') + '</div>' +
          '<div>结果：成功 ' + okN + ' 条 / 失败 ' + badN + ' 条' + (skipN ? ' / 跳过 ' + skipN + ' 条' : '') + '</div>' +
          '</div>' +
          '<p class="imp-lead">原始表格不保存在本机，重导请选同一个文件（' + esc2(file || '上次那份表格') + '）。</p>' +
          detail +
          '<div class="modal-footer"><button type="button" class="btn-blue btn-inline-pd" id="wnReimportPick">重新选择文件上传</button>' +
          '<button type="button" class="modal-close" data-x="1">关闭</button></div>' +
          '</div>';
        document.body.appendChild(m);
        requestAnimationFrame(function () { m.classList.add('open'); });
        if (window.syncBodyLock) window.syncBodyLock();
        var closeM = function () {
          m.classList.remove('open');
          setTimeout(function () { m.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
        };
        m.addEventListener('click', function (e) {
          if (e.target === m || (e.target.closest && e.target.closest('[data-x]'))) closeM();
        });
        var pickBtn = m.querySelector('#wnReimportPick');
        if (pickBtn) pickBtn.addEventListener('click', function () {
          var inp = document.getElementById('impFile');
          if (!inp) { tk('批量导入窗口已关闭，请先在平台设置里重新打开【批量导入】', 'info'); closeM(); return; }
          try { inp.value = ''; } catch (eV) {}
          closeM();
          try { inp.click(); } catch (eC) { tk('没能打开文件选择器，请手动点【上传表格】', 'info'); }
        });
      } }
    ];
  }, 10);

  /* ⑨ 采集结果卡（资源采集弹窗里的 .extc-card）
     v780（老板：右键很多失效或与实际不符）——原来这里写的是 `.rc-row`，而全站唯一的 .rc-row
     是【回收站点】的行 → 采集结果一条也吃不到菜单，回收站点反而被顶成"采到资源/复制链接/忽略此条"。
     现在按真实类名 .extc-card 绑，动作走行内既有的 data-act（use=发布 / del=删除）。 */
  cm.bind(document, '.extc-card', function (card) {
    var gid = Number(card.getAttribute('data-id') || 0);
    function title() {
      var t = card.querySelector('.extc-t');
      return t ? String(t.getAttribute('title') || t.textContent || '').trim() : '';
    }
    return [
      { label: '采到资源', fn: function () {
        var b = card.querySelector('[data-act="use"]');
        if (!b) { tk('这张卡没有发布键', 'info'); return; }
        b.click();
      } },
      /* 复制链接 = 源站那条资源的地址（卡片上没有渲染地址，从采集数据里取） */
      { label: '复制链接', fn: function () {
        var url = '';
        try { if (typeof window.__extcGoodsUrl === 'function') url = window.__extcGoodsUrl(gid) || ''; } catch (e0) { url = ''; }
        if (!url) { tk('这条采集结果没有记录地址', 'info'); return; }
        cp(url, '链接已复制');
      } },
      { label: '忽略此条', fn: function () {
        var b = card.querySelector('[data-act="del"]');
        if (!b) { tk('这张卡没有删除键', 'info'); return; }
        b.click();
      } }
    ];
  }, 10);

  /* ⑩ 回收站点行（#recycleMask 里的 .rc-row）
     v780（老板：右键很多失效或与实际不符）——原来的选择器是
     `#recycleMask .product-row, .rc-list-row, .rb-row`，这三个类名在回收站点里**一个都不存在**
     （真实行是 .rc-row）→ 回收站点右键弹的是兜底文字菜单，四项全丢。
     现在按 .rc-row 绑，动作走行内既有的 data-rc（restore / purge）。
     排序按 18.7m：查看→复制→危险，【彻底删除】永远最后且前面有分隔线。 */
  cm.bind(document, '#recycleMask .rc-row', function (row) {
    var nameEl = row.querySelector('.rc-name');
    var title = '';
    if (nameEl) {
      /* .rc-name 里还嵌着 .rc-meta（删除时间/收藏数），标题只取它自己的第一个文本节点 */
      for (var i = 0; i < nameEl.childNodes.length; i++) {
        var n = nameEl.childNodes[i];
        if (n.nodeType === 3) { title += n.nodeValue; }
      }
      title = String(title).trim();
    }
    if (!title) title = String((row.querySelector('.rc-name') || {}).textContent || '').trim().slice(0, 40);
    var metaEl = row.querySelector('.rc-meta');
    var time = '';
    if (metaEl) {
      var m = String(metaEl.textContent || '').match(/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/);
      if (m) time = m[0].replace('T', ' ');
    }
    return [
      { label: '恢复资源', fn: function () {
        var b = row.querySelector('[data-rc="restore"]');
        if (b) { b.click(); return; }
        tk('这条没有恢复键', 'info');
      } },
      { label: '复制标题', fn: function () {
        if (!title) { tk('这条没有标题', 'info'); return; }
        cp(title, '标题已复制');
      } },
      { label: '复制时间', fn: function () {
        if (!time) { tk('这条没有删除时间', 'info'); return; }
        cp(time, '时间已复制');
      } },
      { sep: true },
      { label: '彻底删除', fn: function () {
        var b = row.querySelector('[data-rc="purge"]');
        if (b) { b.click(); return; }
        tk('这条没有删除键', 'info');
      } }
    ];
  }, 10);

  /* ⑪ 统计卡片：v768 加三项（导出数据 / 查看趋势 / 复制结论），
     按 ①查看（查看趋势 / 查看明细）→ ②主操作（对比上期）→ ③复制（导出数据 / 复制结论）重排。
     【复制整卡】【复制数字】都已删（老板：谁要复制数字） */
  cm.bind(document, '.stat-card', function (card) {
    return [
      /* ① 查看 */
      { label: '查看趋势', fn: function () { toggleCardTrend(card, cardLabelOf(card)); } },
      { label: '查看明细', fn: function () { card.click(); } },
      { sep: true },
      /* ② 主操作：复用统计页现成的开关 #cmpPrevBtn（admin-data.js R65）——
         它自己会重渲染卡片小字/折线虚线/柱状对比柱并给回执，这里只负责点它，不重复实现 */
      { label: '对比上期', fn: function () {
        var btn = document.getElementById('cmpPrevBtn');
        if (!btn) {
          var all = document.querySelectorAll('#statCards ~ *, .stats-tools button, .btn-inline');
          for (var i = 0; i < all.length; i++) {
            var t = (all[i].textContent || '').trim();
            if (t === '对比上期' || t === '显示本期') { btn = all[i]; break; }
          }
        }
        if (btn) { btn.click(); return; }
        tk('暂不支持对比', 'info');
      } },
      { sep: true },
      /* ③ 复制 */
      { label: '导出数据', fn: function () { exportStatsCsv(); } },
      { label: '复制结论', fn: function () {
        var s = conclusionOf(card);
        if (!s) { tk('这张卡还没有数据', 'info'); return; }
        cp(s, '结论已复制');
      } }
    ];
  }, 10);

  /* ⑫ 设置项行：只留 恢复默认
     原【复制值】【复制名称】已删（太弱，且【复制值】本身就不合 4 字规范）。
     v780（老板：右键很多失效或与实际不符）——原来按"默认/重置/恢复"找按钮，
     可设置页每一行都只有一颗"打开弹窗/执行动作"的键，没有一颗叫恢复默认 → 点了没反应。
     现在：行里有可选值（select / 单选组）的，复位到默认档；纯动作行如实说明没有默认值。 */
  var SET_DEFAULT = {
    '公告': { id: 'annMode', value: 'always', text: '每次进入均弹出' },
  };
  cm.bind(document, '.set-row, .setting-row, .st-row', function (row) {
    var labelEl = row.querySelector('label');
    var label = labelEl ? String(labelEl.textContent || '').replace(/（.*?）/g, '').trim() : '';
    return [
      { label: '恢复默认', fn: function () {
        /* ① 有登记过默认值的行：把选择器拨回默认档 */
        var d = SET_DEFAULT[label];
        if (d) {
          var sel = document.getElementById(d.id);
          if (sel && sel.value !== d.value) {
            sel.value = d.value;
            try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e0) {}
            if (window.__syncSelectDisplay) { try { window.__syncSelectDisplay(sel); } catch (e1) {} }
            if (window.__annModeHint) { try { window.__annModeHint(); } catch (e2) {} }
            tk('已恢复默认：' + d.text, 'success');
            return;
          }
          if (sel) { tk('已经是默认值：' + d.text, 'info'); return; }
        }
        /* ② 行内自带 select 的：复位到第一个选项（第一项就是默认档） */
        var own = row.querySelector('select');
        if (own && own.options.length) {
          var first = own.options[0].value;
          if (own.value === first) { tk('已经是默认值', 'info'); return; }
          own.value = first;
          try { own.dispatchEvent(new Event('change', { bubbles: true })); } catch (e3) {}
          if (window.__syncSelectDisplay) { try { window.__syncSelectDisplay(own); } catch (e4) {} }
          tk('已恢复默认', 'success');
          return;
        }
        /* ③ 纯动作行（设置信息 / 批量导入 / 回收站点…）：没有"默认值"这回事，如实说 */
        tk('这项没有默认值可恢复', 'info');
      } }
    ];
  }, 10);

  /* ⑬ 权限行（编辑账号弹窗里的 .pm-catrow）
     v780（老板：右键很多失效或与实际不符）——原来绑的是 .chk-row，而 .chk-row 是
     【系统体检结果行】的类名，权限行真实类名是 .pm-catrow → 权限行右键只出兜底文字菜单。 */
  cm.bind(document, '.pm-catrow', function (row) {
    var nameEl = row.querySelector('.pm-catname') || row.querySelector('span');
    var name = nameEl ? String(nameEl.textContent || '').trim() : '';
    if (!name) name = String(row.textContent || '').replace(/\d+\s*个细分/, '').trim();
    return [
      { label: '单独勾选', fn: function () {
        var c = row.querySelector('input[type="checkbox"]');
        if (!c) { tk('这一行没有勾选框', 'info'); return; }
        c.click();
      } },
      { label: '复制名称', fn: function () {
        if (!name) { tk('这一行没有名称', 'info'); return; }
        cp(name, '名称已复制');
      } }
    ];
  }, 10);

  /* ⑭ 类型行（编辑资源弹窗里的 .variant-item）
     v780（老板：右键很多失效或与实际不符）——原来绑 .variant-row/.v-row/.type-row，
     这三个类名全站都不存在（真实类名 .variant-item）→ 类型行右键落到弹窗的"文字菜单"上。
     行内按钮本身带稳定类名：.v-edit-btn / .v-del-btn / .bind-slot。 */
  cm.bind(document, '.variant-item', function (row) {
    var nameEl = row.querySelector('.v-name');
    var name = nameEl ? String(nameEl.textContent || '').trim() : '';
    return [
      { label: '编辑类型', fn: function () {
        var b = row.querySelector('.v-edit-btn');
        if (b) { b.click(); return; }
        tk('这个类型没有编辑键', 'info');
      } },
      { label: '复制名称', fn: function () {
        if (!name) { tk('这个类型没有名称', 'info'); return; }
        cp(name, '名称已复制');
      } },
      { label: '删除类型', fn: function () {
        var b = row.querySelector('.v-del-btn') || row.querySelector('.row-btn.danger');
        if (b) { b.click(); return; }
        tk('这个类型没有删除键', 'info');
      } }
    ];
  }, 10);

  /* ⑮ 绑定行（绑定设备弹窗里的 #bindingsRows tr）
     v780（老板：右键很多失效或与实际不符）——原来绑 .bind-row/.bd-row，这两个类名全站不存在，
     绑定行真实结构是 #bindingsRows 下的 <tr>，解绑键在最后一格。
     排序按 18.7m：复制在前，危险（解绑）最后且前面有分隔线。 */
  cm.bind(document, '#bindingsRows tr', function (row) {
    if (row.querySelector('td[colspan]')) return []; /* 空态行不弹菜单 */
    var code = '';
    var codeCell = row.cells && row.cells[0] ? String(row.cells[0].textContent || '').trim() : '';
    if (codeCell && codeCell !== '早期绑定') code = codeCell;
    return [
      { label: '复制绑定', fn: function () {
        var txt = String(row.innerText || '').replace(/\s+/g, ' ').trim();
        if (!txt) { tk('这一行没有内容', 'info'); return; }
        cp(txt, '绑定信息已复制');
      } },
      { sep: true },
      { label: '解绑资源', fn: function () {
        var b = row.querySelector('.row-btn.danger') || row.querySelector('button');
        if (b) { b.click(); return; }
        tk(code ? ('【' + code + '】当前没有绑定设备') : '这一行没有解绑键', 'info');
      } }
    ];
  }, 10);
})();

