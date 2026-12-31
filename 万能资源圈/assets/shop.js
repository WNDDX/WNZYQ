(function(){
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
var DATA = { categories: [], products: [], announcement: '', announcementMode: 'always', announcements: [], shopName: '', shopLogo: '' };
var currentCat = 0;
var currentSubCat = 0;
var __deepCidWant = 0;
var __deepAnnWant = '';
var currentProduct = null;
var currentVariant = null;
var usingRemote = false;
var catIsOverflow = false;
var subCatIsOverflow = false;
var catExpanded = !!__shopFoldGet('cat');
var subCatExpanded = !!__shopFoldGet('sub');
function __shopFoldAll() {
try { var o = JSON.parse(localStorage.getItem('wnzyq_shop_fold') || 'null'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
}
function __shopFoldGet(k) { try { return !!__shopFoldAll()[k]; } catch (e) { return false; } }
function __shopFoldSet(k, on) {
try { var o = __shopFoldAll(); o[k] = on ? 1 : 0; localStorage.setItem('wnzyq_shop_fold', JSON.stringify(o)); } catch (e) { if (window.__silent) window.__silent(e); }
}
var __pageCache = {};
var __pageCacheLoading = {};
var __catsSettingsCached = false;
function __productCovers(p) {
var out = [];
var raw = (p && Array.isArray(p.coverImages)) ? p.coverImages : [];
for (var i = 0; i < raw.length; i++) {
var u = String(raw[i] == null ? '' : raw[i]).trim();
if (u) out.push(u);
}
if (out.length) return out;
var one = p && p.img ? String(p.img).trim() : '';
return one ? [one] : [];
}
window.__productCovers = __productCovers;
function __priceText(price) {
var n = Number(price) || 0;
if (!(n > 0)) return '';
return window.formatPrice ? window.formatPrice(n) : ('¥' + n);
}
function __cardPrice(p) {
try {
var list = (p && p.variants && p.variants.length) ? p.variants.slice() : [];
if (list.length) {
list.sort(function (a, b) { return (Number(a && a.sort) || 0) - (Number(b && b.sort) || 0); });
var pick = null;
for (var i = 0; i < list.length; i++) {
var v = list[i];
if (!v) continue;
if (v.isHidden === true || v.isHidden === 1 || v.isHidden === '1') continue;
pick = v; break;
}
if (!pick) pick = list[0];
return Number(pick && pick.price) || 0;
}
} catch (e) { if (window.__silent) window.__silent(e); }
return Number(p && p.price) || 0;
}
window.__cardPrice = __cardPrice;
window.__shopUrl = function (pid) {
try { var n = Number(pid) || 0; return window.location.origin + '/shop' + (n ? ('?pid=' + n) : ''); } catch (e) { return '/shop'; }
};
function __cacheKey(page, cid, subCid, kw) {
return (cid || 0) + ':' + (subCid || 0) + ':' + (kw || '') + ':' + (page || 1);
}
var __bodyLockCount = 0;
function setBodyLock(lock) {
if (window.lockBodyScroll) {
if (lock) window.lockBodyScroll(true);
else if (window.syncBodyLock) window.syncBodyLock();
else window.lockBodyScroll(false);
return;
}
if (lock) { __bodyLockCount++; } else { __bodyLockCount = Math.max(0, __bodyLockCount - 1); }
var _locked = __bodyLockCount > 0; document.body.style.overflow = _locked ? 'hidden' : '';
}
function getDefaultContact() {
return (typeof SHOP_CONFIG !== 'undefined' && SHOP_CONFIG.defaultContactUrl) || '';
}
function __hasKey(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function pickContactUrl(settings) {
if (!__hasKey(settings, 'contact_url')) return getDefaultContact();
var v = settings.contact_url;
return String(v === undefined || v === null ? '' : v).trim();
}
function pickContactSub(settings) {
if (!__hasKey(settings, 'contact_sub')) return window.__contactSub;
var v = settings.contact_sub;
return String(v === undefined || v === null ? '' : v).trim();
}
function pickContactBtn(settings) {
if (!__hasKey(settings, 'contact_btn')) return window.__contactBtn;
var v = settings.contact_btn;
return String(v === undefined || v === null ? '' : v).trim();
}
function resolveGlobalContactBtn() {
var v = (typeof window.__contactBtn === 'string') ? window.__contactBtn.trim() : '';
return v || '咨询客服';
}
function resolveGlobalContact() {
return (typeof window._globalContact === 'string') ? window._globalContact : getDefaultContact();
}
function __kefuQrArg() {
return (window.__contactQr === undefined) ? undefined : (window.__kefuQrSrc() || '');
}
function applyCachedContactUrl(v) {
if (v === undefined) return;
window._globalContact = String(v === null ? '' : v).trim();
}
function applyCachedContactSub(v) {
if (v === undefined) return;
window.__contactSub = String(v === null ? '' : v).trim();
}
function applyCachedContactBtn(v) {
if (v === undefined) return;
window.__contactBtn = String(v === null ? '' : v).trim();
}
function __refreshContactBtnIfOpen() {
try {
var m = document.getElementById('modalMask');
if (m && m.classList.contains('open')) updateContactBtn();
} catch (eC) { if (window.__silent) window.__silent(eC); }
}
if (!window.lockBodyScroll) {
window.lockBodyScroll = function (lock) {
if (lock) { document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'; }
else { document.body.style.overflow = ''; document.documentElement.style.overflow = ''; }
};
window.syncBodyLock = function () { window.lockBodyScroll(document.body.style.overflow === 'hidden'); };
}
var __shopFetchInFlight = new Map();
window.__foldTipText = function () {
try {
if (typeof window.__foldTip === 'function') { var t = window.__foldTip(); if (t) return t; }
if (typeof window.__FOLD_TIP === 'string' && window.__FOLD_TIP) return window.__FOLD_TIP;
} catch (e) { if (window.__silent) window.__silent(e); }
return '展开或收起';
};
function __dedupFetch(url, opts) {
opts = opts || {};
opts.credentials = opts.credentials || 'include';
var to = (window.WN_CONST && window.WN_CONST.TIMEOUT) || 10000;
return window.WNApi.request(url, {
method: opts.method, credentials: opts.credentials, headers: opts.headers,
body: opts.body, cache: opts.cache, raw: true, timeout: to
}).then(function (r) {
if (r && r._net) throw new Error(r.msg || 'network');
return r;
});
}
(function () {
var _sl = document.getElementById('shopLogo'); if (_sl && _sl.complete && _sl.naturalWidth === 0 && String(_sl.getAttribute('src')).indexOf('data:') !== 0) window.__logoFail(_sl); })();
if (!window.__mediaErrOnce) {
window.__mediaErrOnce = 1;
document.addEventListener('error', function (e) {
var t = e.target;
if (!t || !t.tagName || t.dataset.fh) return;
if (t.tagName === 'IMG') {
if (t.dataset.lf) return;
t.dataset.fh = '1';
t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail');
t.style.display = 'block'; t.style.opacity = '1';
} else if (t.tagName === 'VIDEO') {
t.dataset.fh = '1';
var _href0 = t.getAttribute('src') || t.currentSrc || '';
var vf = makeVideoFallback(_href0);
if (vf && t.parentNode) t.parentNode.replaceChild(vf, t);
else if (t.parentNode) t.parentNode.removeChild(t);
}
}, true);
document.querySelectorAll('img').forEach(function (im) { if (im.dataset.lf) return; if (im.complete && im.naturalWidth === 0 && im.getAttribute('src') && im.getAttribute('src').indexOf('data:') !== 0) { im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; } });
}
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
var vf = makeVideoFallback(_vs || (vd.currentSrc || ''));
if (vf && vd.parentNode) vd.parentNode.replaceChild(vf, vd);
else if (vd.parentNode) vd.parentNode.removeChild(vd);
});
var _vs = vd.getAttribute('src') || '';
if (!_vs && !vd.querySelector('source')) {
vd.dataset.fh = '1';
if (vd.parentNode) vd.parentNode.removeChild(vd);
}
})(vids[j]);
}
function bindFileCards(root) {
if (!root) return;
root.querySelectorAll('.fc-admin-only, .file-card-del, .file-card-type-toggle, .fremove, .fc-actions').forEach(function (n) {
if (n.parentNode) n.parentNode.removeChild(n);
});
root.querySelectorAll('.file-folder-item.oversize').forEach(function (row) {
if (!row.getAttribute('data-key') && row.parentNode) row.parentNode.removeChild(row);
});
var fileCards = root.querySelectorAll('.file-card-wrap[data-file-type="file"]');
fileCards.forEach(function (card) {
var a = card.querySelector('a[data-dl]');
if (!a) return;
});
function fcBindRow(row) {
var key = row.getAttribute('data-key');
if (!key) return;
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
function fcBindList(list) {
Array.prototype.forEach.call(list.children, function (child) {
if (!child.classList || !child.classList.contains('file-folder-item')) return;
if (child.classList.contains('is-folder')) {
var head = child.querySelector(':scope > .fc-row-head');
var kids = child.querySelector(':scope > .file-folder-list');
if (head && kids) {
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
if (list.style.display !== 'block') list.style.display = 'none';
if (header) {
var __fcArrowHolder = header.querySelector('.fc-arrow, .fc-arrow-static');
if (__fcArrowHolder && !__fcArrowHolder.querySelector('svg')) {
__fcArrowHolder.innerHTML = '<svg class="fc-arrow-svg toggle-arrow" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
}
var __fcArrow = header.querySelector('.fc-arrow-svg, .toggle-arrow, svg');
if (__fcArrow) __fcArrow.style.transform = 'rotate(-90deg)';
header.style.cursor = 'pointer';
header.addEventListener('click', function (e) {
if (e.target.closest('button, a, input')) return;
var show = list.style.display === 'none';
list.style.display = show ? 'block' : 'none';
var arrow = header.querySelector('.fc-arrow-svg, .toggle-arrow, svg');
if (arrow) arrow.style.transform = show ? 'rotate(0deg)' : 'rotate(-90deg)';
});
}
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
function makeVideoFallback(href) {
var u = href && String(href).trim();
if (!u) return null;
var vf = document.createElement('div');
vf.className = 'video-fallback';
vf.setAttribute('contenteditable', 'false');
var vl = document.createElement('a');
vl.className = 'vf-link';
vl.href = u;
vl.target = '_blank';
vl.rel = 'noopener';
vl.textContent = '点击在新窗口播放视频';
vf.appendChild(vl);
return vf;
}
function loadImg(img, src, fallbackSrc) {
img.dataset.lf = '1';
if (!src) {
try { img.onerror = null; img.onload = null; } catch (e0) { if (window.__silent) window.__silent(e0); }
img.src = window.WN_MEDIA_FALLBACK;
if (img.classList) { img.classList.add('media-fail'); img.classList.remove('m-loading', 'img-in'); }
img.style.display = 'block'; img.style.opacity = '1';
return;
}
if (img.getAttribute('src') === src && img.src && img.complete) { img.style.display = 'block'; img.style.opacity = '1'; return; }
img.decoding = 'async'; img.loading = 'lazy';
img.onerror = function () {
if (fallbackSrc && this.getAttribute('src') !== fallbackSrc) { this.src = fallbackSrc; return; }
this.onerror = null;
this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) { this.classList.add('media-fail'); this.classList.remove('m-loading'); } this.style.opacity = '1';
this.style.display = 'block';
};
img.onload = function () { this.style.display = 'block'; this.style.opacity = '1'; if (this.classList) this.classList.remove('m-loading'); if (!window.__swipeCommitting && !window.__fastNav) this.classList.add('img-in'); };
var __freshImg = !img.getAttribute('src');
if (img.classList && img.classList.contains('modal-cover')) img.classList.add('m-loading');
if (!__freshImg) img.style.opacity = '0';
img.src = src || window.WN_MEDIA_FALLBACK;
if (!src) { img.src = window.WN_MEDIA_FALLBACK; if (img && img.classList) { img.classList.add('media-fail'); img.classList.remove('m-loading'); } img.style.display = 'block'; img.style.opacity = '1'; }
}
function sanitizeHTML(html) { return window.__sanitizeHTML ? window.__sanitizeHTML(html) : ""; }
function track(pid, type) {
if (window.__pvMode) return;
if (!usingRemote || !pid) return;
try {
fetch('/api/track', {
method: 'POST',
credentials: 'include',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ product_id: pid, type: type })
}).catch(function () { });
} catch (e) { }
}
(function () {
window.__ogDynamic = function (p) {
try {
if (!p) return;
var set = function (sel, val) { var m = document.querySelector(sel); if (m && val) m.setAttribute('content', val); };
var __ogTitle = p.title ? (String(p.title).trim() + '・资源') : ((DATA.shopName || '万能资源圈') + '・资源');
set('meta[property="og:title"]', __ogTitle);
set('meta[name="twitter:title"]', __ogTitle);
var __ogDesc = '';
if (p.desc) {
var __dd = String(p.desc).replace(/\s+/g, ' ').trim().slice(0, 80);
var __dp = Number(window.__cardPrice ? window.__cardPrice(p) : 0) || 0;
var __dpt = __dp > 0 ? ('（¥' + (__dp % 1 === 0 ? __dp : __dp.toFixed(2)) + '）') : '';
__ogDesc = __dd + __dpt;
}
if (__ogDesc) {
set('meta[name="description"]', __ogDesc);
set('meta[property="og:description"]', __ogDesc);
set('meta[name="twitter:description"]', __ogDesc);
}
var cover = __productCovers(p)[0] || '';
if (cover) {
var __absCover = cover;
try { __absCover = new URL(cover, location.origin).href; } catch (eU) { __absCover = cover; }
set('meta[property="og:image"]', __absCover); set('meta[name="twitter:image"]', __absCover);
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
};
var ob = document.createElement('div');
ob.className = 'offline-banner';
ob.textContent = '当前离线，正在显示缓存内容';
ob.style.cssText = 'display:none;position:sticky;top:0;z-index:120;background:#c62828;color:#fff;text-align:center;font-size:12px;padding:5px 8px;';
document.body.insertBefore(ob, document.body.firstChild);
var syncNet = function () {
if (navigator.onLine) { ob.style.display = 'none'; return; }
var _hasCache = false;
try { _hasCache = !!((DATA.products && DATA.products.length) || localStorage.getItem('wnzyq_shop_data')); } catch (eN) { _hasCache = false; }
ob.textContent = _hasCache ? '当前离线，正在显示缓存内容' : '当前离线，部分内容可能无法加载';
ob.style.display = 'block';
};
window.addEventListener('online', syncNet); window.addEventListener('offline', syncNet); syncNet();
var __a2dPrompt = null;
var __a2dShownThisVisit = false;
var __a2dQualified = false;
function a2dInstalled() {
try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e0) { return false; }
}
function tryA2D() {
if (!__a2dQualified || __a2dShownThisVisit || !__a2dPrompt || a2dInstalled() || document.getElementById('a2dToast')) return;
try { if (localStorage.getItem('wnzyq_a2d_ok') || localStorage.getItem('wnzyq_a2d_never')) return; } catch (eA) {}
__a2dShownThisVisit = true;
var t = document.createElement('div');
t.className = 'ui-toast'; t.id = 'a2dToast';
t.style.pointerEvents = 'auto';
t.style.cursor = 'pointer';
t.style.gap = '10px';
var main = document.createElement('span');
main.textContent = '添加到桌面，点击可直达';
var never = document.createElement('span');
never.textContent = '不再提示';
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
dismiss();
};
main.addEventListener('click', go);
t.addEventListener('click', function (e) { if (e.target === t) go(); });
never.addEventListener('click', neverFn);
t.addEventListener('keydown', function (e4) { if (e4.key === 'Enter' || e4.key === ' ') { e4.preventDefault(); go(); } });
document.body.appendChild(t);
if (window.__haptic) window.__haptic();
setTimeout(dismiss, 6000);
}
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); __a2dPrompt = e; tryA2D(); });
window.addEventListener('appinstalled', function () { __a2dPrompt = null; try { localStorage.setItem('wnzyq_a2d_ok', '1'); } catch (e5) {} });
(function a2dVisit() {
try {
if (a2dInstalled()) return;
try { if (localStorage.getItem('wnzyq_a2d_never')) return; } catch (eN) {}
if (localStorage.getItem('wnzyq_a2d_ok') && !a2dInstalled()) localStorage.removeItem('wnzyq_a2d_ok');
if (localStorage.getItem('wnzyq_a2d_ok')) return;
var v = parseInt(localStorage.getItem('wnzyq_visits') || '0', 10) || 0;
v += 1;
localStorage.setItem('wnzyq_visits', String(v));
if (v % 10 !== 0) return;
__a2dQualified = true;
tryA2D();
} catch (e6) { if (window.__silent) window.__silent(e6); }
})();
})();
function renderShopInfo() {
__syncBrand();
}
function __syncBrand() {
try {
var cfg = (typeof SHOP_CONFIG !== 'undefined') ? SHOP_CONFIG : null;
var name = DATA.shopName || (cfg && cfg.shopName) || '';
if (!name) { try { var _bnCache = JSON.parse(localStorage.getItem('wn_brand') || 'null'); if (_bnCache && _bnCache.name) name = String(_bnCache.name); } catch (eBN) { if (window.__silent) window.__silent(eBN); } }
var logo = DATA.shopLogo || (cfg && cfg.shopLogo) || '/api/brand-icon';
var nm = String(name == null ? '' : name).trim();
var brandName = (!nm || nm === '万能资源圈') ? '万能资源圈' : nm;
if (typeof window.__applyBrand === 'function') window.__applyBrand({ name: brandName, logo: logo });
else document.title = brandName + '・资源';
if (shopNameEl) shopNameEl.textContent = brandName + '・资源';
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__shopSyncBrand = __syncBrand;
function closeAnnModal() {
var m = document.getElementById('annModal'); if (m) m.classList.remove('open');
if (window.setBodyLock) setBodyLock(false);
window.__annShown = false; window.__annDismissed = true;
var _annSkel = document.getElementById('annSkeleton'); if (_annSkel) _annSkel.style.display = '';
try { document.querySelectorAll('#annModal video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
}
window.openAnnModal = function () {
var m = document.getElementById('annModal'); if (!m) return;
try {
m.classList.add('open');
if (window.setBodyLock) setBodyLock(true);
window.__annShown = true;
renderAnnContent();
showAnnDefault();
if (window.__annMarkActiveRead) window.__annMarkActiveRead();
} catch (e) { if (window.__silent) window.__silent(e); }
if (window.__haptic) window.__haptic();
};
function __annTitleOf(a, plainText) {
var t = String((a && a.title) || '').replace(/\s+/g, ' ').trim();
if (t && t !== '公告') return t;
var p = String(plainText || '').replace(/\s+/g, ' ').trim();
if (p) return p.slice(0, 20) + (p.length > 20 ? '…' : '');
return '（无标题公告）';
}
window.__annTextOf = function (annId) {
var list = (DATA && DATA.announcements) || [];
var id = String(annId == null ? '' : annId);
if (!id) {
var _bdNow = document.getElementById('annBody');
id = String((_bdNow && _bdNow.dataset && _bdNow.dataset.annId) || '');
}
var a = null, i;
for (i = 0; i < list.length; i++) { if (String((list[i] || {}).id) === id) { a = list[i]; break; } }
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
function showAnnDefault() {
try { var _amOpen = (document.getElementById('annModal') || {}).classList && document.getElementById('annModal').classList.contains('open'); if (_amOpen && window.__annMarkAllRead) window.__annMarkAllRead(); } catch (e0) { if (window.__silent) window.__silent(e0); }
var l = __annNormList();
var d = l.find(function (x) { return Number(x.level) === 1; }) || l[0];
if (!d) return;
try { var _tt = document.getElementById('annTitleTab'); if (_tt) { _tt.dataset.annId = String(d.id); if (window.__annUnread) window.__annUnread(); } } catch (e0) { if (window.__silent) window.__silent(e0); }
var bd = document.getElementById('annBody');
if (bd) { try { bd.dataset.annId = String(d.id); } catch (eD) { if (window.__silent) window.__silent(eD); } }
if (bd) { var _c3 = sanitizeHTML(d.content || ''); bd.innerHTML = _c3 || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(bd); bindLightbox(bd);
bindQuoteCopyButtons(bd); bindFileCards(bd); }
var tt = document.getElementById('annTitleTab'); if (tt) tt.classList.add('active');
document.querySelectorAll('#annTabs .ann-tab').forEach(function (x) { x.classList.remove('active'); });
}
var __annSkelT = null;
function __annNormList() {
var raw = (DATA.announcements || []).slice();
var hasLv1 = false, i;
for (i = 0; i < raw.length; i++) { if (raw[i] && Number(raw[i].level) === 1) { hasLv1 = true; break; } }
if (hasLv1 || !raw.length) return raw;
var pick = -1;
for (i = 0; i < raw.length; i++) { if (__annHasContent(raw[i])) { pick = i; break; } }
if (pick < 0) pick = 0;
return raw.map(function (x, idx) {
var o = {}, k;
for (k in x) { if (Object.prototype.hasOwnProperty.call(x, k)) o[k] = x[k]; }
o.level = (idx === pick) ? 1 : 2;
return o;
});
}
function renderAnnContent() {
if (window.__pvMode && window.__annPvList) DATA.announcements = window.__annPvList;
clearTimeout(__annSkelT);
var _annSkel = document.getElementById('annSkeleton'); if (_annSkel) _annSkel.style.display = 'none';
var list = __annNormList();
var _annReal = list.filter(__annHasContent);
if (_annReal.length && _annReal.length < list.length) {
var _annIdx = {};
_annReal.forEach(function (x, i2) { _annIdx[String(x.id)] = i2; });
list = list.map(function (x, i2) { return { x: x, i: i2, has: __annHasContent(x) ? 0 : 1 }; })
.sort(function (p1, p2) { return p1.has - p2.has || p1.i - p2.i; })
.map(function (o) { return o.x; });
}
if (!list.some(function (x) { return Number(x.level) === 1; })) {
var _defA = { id: 'def', title: '公告', content: DATA.announcement || '', hidden: 0, sort: 0, level: 1 };
if (__annHasContent(_defA)) list = [_defA].concat(list);
}
var tabs = document.getElementById('annTabs');
if (tabs) {
tabs.innerHTML = '';
var subs = list.filter(function (x) { return Number(x.level) !== 1; }); if (subs.length) {
subs.forEach(function (a, i) {
var t = document.createElement('button');
t.type = 'button';
t.className = 'ann-tab';
t.setAttribute('data-noico', '1');
t.textContent = a.title || '公告';
t.dataset.annId = String(a.id);
var _ad = document.createElement('i'); _ad.className = 'dot-badge'; _ad.hidden = true; t.appendChild(_ad);
t.addEventListener('click', function () { try {
if (window.__annMarkRead) window.__annMarkRead(a.id);
if (__annTransitioning) return;
__annTransitioning = true;
var ts = document.querySelectorAll('#annTabs .ann-tab');
ts.forEach(function (x) { x.classList.remove('active'); }); var tt = document.getElementById('annTitleTab'); if (tt) tt.classList.remove('active');
t.classList.add('active');
__scrollIntoCenter(t);
var bd = document.getElementById('annBody');
if (bd) {
bd.classList.add('ann-body-fade-out');
try { bd.dataset.annId = String(a.id); } catch (eD) { if (window.__silent) window.__silent(eD); }
setTimeout(function () {
var _c2 = sanitizeHTML(a.content || ''); bd.innerHTML = _c2 || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(bd); bindLightbox(bd);
bindQuoteCopyButtons(bd); bindFileCards(bd);
bd.classList.remove('ann-body-fade-out');
__annTransitioning = false;
}, 100);
} else { __annTransitioning = false; }
} catch (e) { __annTransitioning = false; }
});
tabs.appendChild(t);
});
}
}
var body = document.getElementById('annBody');
var defAnn = list.find(function (x) { return Number(x.level) === 1; }) || list[0]; var tt = document.getElementById('annTitleTab');
if (tt && defAnn) { tt.dataset.annId = String(defAnn.id); if (window.__annUnread) window.__annUnread(); }
if (body) { try { body.dataset.annId = String((defAnn && defAnn.id) || ''); } catch (eD) { if (window.__silent) window.__silent(eD); } }
if (tt) tt.classList.add('active'); if (body) { var _c = sanitizeHTML((defAnn && defAnn.content) || ''); body.innerHTML = _c || '<div class="ann-empty"><div class="ann-empty-icon"><svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg></div><div class="ann-empty-title">该公告暂无内容</div></div>'; bindMediaFail(body); bindLightbox(body);
bindQuoteCopyButtons(body); bindFileCards(body); }
}
function __annHasContent(a) {
if (!a || a.hidden) return false;
var html = String(a.content || '');
var text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, '');
if (text) return true;
var srcs = html.match(/src\s*=\s*["']([^"']*)["']/gi) || [];
for (var i = 0; i < srcs.length; i++) {
if (!/data:image\/svg\+xml/i.test(srcs[i])) return true;
}
return false;
}
function renderAnnouncement() {
try { var mask = document.getElementById('annModal');
if (!mask) return;
if (window.__annReady && mask.classList.contains('open')) return;
var _annSkel = document.getElementById('annSkeleton');
if (!(DATA.announcements || []).length && !String(DATA.announcement || '').trim()) {
if (window.__skelPhase) {
if (_annSkel) _annSkel.style.display = 'none';
mask.classList.remove('open');
return;
}
mask.classList.remove('open');
if (_annSkel) _annSkel.style.display = 'none';
return;
}
if (_annSkel) _annSkel.style.display = 'none';
window.__annReady = true;
var mode = DATA.announcementMode || 'always';
if (window.__pvMode) { if (!window.__annPvShown) mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; }
if (mode === 'off') { mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; }
var _annAll = __annNormList();
if (!_annAll.some(function (x) { return Number(x.level) === 1; })) {
var _defB = { id: 'def', title: '公告', content: DATA.announcement || '', hidden: 0, sort: 0, level: 1 };
if (__annHasContent(_defB)) _annAll = [_defB].concat(_annAll);
}
_annAll = _annAll.filter(__annHasContent);
if (!_annAll.length) { mask.classList.remove('open'); if (_annSkel) _annSkel.style.display = 'none'; return; }
if (window.__annSilent) { window.__annSilent = false; return; } if (window.__annDismissed) return; if (window.__annShown || mask.classList.contains('open')) { if (mode === 'session') { try { if (!sessionStorage.getItem('wnzyq_ann_session')) sessionStorage.setItem('wnzyq_ann_session', '1'); } catch (e) { if (window.__silent) window.__silent(e); } } else if (mode === 'daily') { try { var _td = new Date().toDateString(); if (localStorage.getItem('wnzyq_ann_date') !== _td) localStorage.setItem('wnzyq_ann_date', _td); } catch (e) { if (window.__silent) window.__silent(e); } }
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
mask.classList.add('open');
setBodyLock(true);
try {
renderAnnContent();
if (window.__annMarkAllRead) window.__annMarkAllRead();
if (window.__annMarkActiveRead) window.__annMarkActiveRead();
} catch (e0) { if (window.__silent) window.__silent(e0); }
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __announceList(name) {
setTimeout(function () {
try {
var n = document.querySelectorAll('.product-card[data-pid]').length;
if (window.__srSay) window.__srSay((name || '') + '，' + n + ' 个资源');
} catch (e0) { if (window.__silent) window.__silent(e0); }
}, 700);
}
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
window.__centerSelX = __scrollIntoCenter;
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
document.addEventListener('click', function (e) {
var t = e.target && e.target.closest ? e.target.closest(
'[role="tab"], .tab, .category-tag, .sub-category-tag, .ann-tab, .fav-chip, .recent-chip, .cp-item, .variant-tab, .fav-tab, .view-btn, .time-btn'
) : null;
if (!t) return;
setTimeout(function () { try { __scrollIntoCenter(t); } catch (e0) {} }, 0);
setTimeout(function () { try { __centerSweep(); } catch (e1) {} }, 320);
}, false);
__centerSweep();
setTimeout(function () { __centerSweep(); }, 700);
setTimeout(function () { __centerSweep(); }, 1800);
window.addEventListener('resize', function () { __centerSweep(); });
} catch (eSweep) { if (window.__silent) window.__silent(eSweep); }
function __catFadeApply(bar) {
if (!bar) return;
try {
var sw = bar.scrollWidth;
var cw = bar.clientWidth;
var scrollable = !bar.classList.contains('expanded') && sw > cw + 1;
var hasLeft = scrollable && bar.scrollLeft > 0;
var hasRight = scrollable && (bar.scrollLeft + cw) < (sw - 1);
bar.classList.toggle('cat-fade-l', hasLeft);
bar.classList.toggle('cat-fade-r', hasRight);
} catch (eFade) { if (window.__silent) window.__silent(eFade); }
}
window.__catFadeUpdate = function () {
var bar = document.querySelector('.category-bar');
if (!bar) return;
__catFadeApply(bar);
if (!bar.__catFadeBound) {
bar.__catFadeBound = true;
bar.addEventListener('scroll', function () { __catFadeApply(bar); }, { passive: true });
window.addEventListener('resize', function () { __catFadeApply(bar); });
}
};
function renderCategories() {
var cats = DATA.categories.slice();
if (!cats.length && !window.__shopEntryDone && !window.__loadFailed && window.location.protocol !== 'file:') return;
if (!cats.find(function (c) { return Number(c.id) === 0; })) {
cats.unshift({ id: 0, name: '全部', parent_id: 0 });
}
var topCats = cats.filter(function (c) { return !c.parent_id || Number(c.parent_id) === 0; });
categoryBar.innerHTML = '';
topCats.forEach(function (c) {
var tag = document.createElement('div');
tag.className = 'category-tag' + (c.id === currentCat ? ' active' : '');
tag.textContent = c.name;
tag.setAttribute('data-cid', String(Number(c.id) || 0));
tag.setAttribute('role', 'button');
tag.tabIndex = 0;
tag.setAttribute('aria-pressed', c.id === currentCat ? 'true' : 'false');
tag.addEventListener('click', function () {
currentCat = c.id;
currentSubCat = 0;
currentPage = 1;
try { if (c.id) localStorage.setItem('wnzyq_shop_category', String(c.id)); else localStorage.removeItem('wnzyq_shop_category'); } catch (e) { if (window.__silent) window.__silent(e); }
__syncShopUrl();
renderCategories();
__announceList(c.name);
__fadeRenderProducts();
});
categoryBar.appendChild(tag);
});
if (window.__catFadeUpdate) window.__catFadeUpdate();
var act = categoryBar.querySelector('.category-tag.active');
if (act) {
try {
if (act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
} catch (e0) { if (window.__silent) window.__silent(e0); }
}
renderSubCategories();
setTimeout(function () {
catIsOverflow = categoryBar.scrollWidth > categoryBar.clientWidth + 5;
catToggle.hidden = !catIsOverflow;
if (!catIsOverflow) { catExpanded = false; categoryBar.classList.remove('expanded'); catToggle.classList.remove('open'); var ar = catToggle.querySelector('.toggle-arrow'); if (ar) ar.style.transform = 'rotate(-90deg)'; if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false); if (window.__catFadeUpdate) window.__catFadeUpdate(); return; }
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
if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false);
if (window.__catFadeUpdate) window.__catFadeUpdate();
try {
var actNow = categoryBar.querySelector('.category-tag.active');
if (actNow) {
var isExp = categoryBar.classList.contains('expanded');
actNow.scrollIntoView({ block: 'nearest', inline: isExp ? 'nearest' : 'center', behavior: 'smooth' });
}
} catch (eAct) { if (window.__silent) window.__silent(eAct); }
}, 50);
}
function renderSubCategories() {
var subWrap = document.getElementById('subCatWrap');
var subBar = document.getElementById('subCategoryBar');
if (!subWrap || !subBar) return;
if (currentCat === 0) {
subWrap.style.display = 'none';
return;
}
var subCats = DATA.categories.filter(function (c) { return Number(c.parent_id) === currentCat; });
if (subCats.length === 0) {
subWrap.style.display = 'none';
return;
}
subWrap.style.display = '';
subBar.innerHTML = '';
var allTag = document.createElement('div');
allTag.className = 'sub-category-tag' + (currentSubCat === 0 ? ' active' : '');
allTag.textContent = '全部';
try { allTag.setAttribute('data-cid', String(Number(currentCat) || 0)); } catch (eS0) { if (window.__silent) window.__silent(eS0); }
allTag.setAttribute('role', 'button');
allTag.tabIndex = 0;
allTag.setAttribute('aria-pressed', currentSubCat === 0 ? 'true' : 'false');
allTag.addEventListener('click', function () {
currentSubCat = 0;
currentPage = 1;
__syncShopUrl();
renderSubCategories();
__announceList('全部');
__fadeRenderProducts();
});
subBar.appendChild(allTag);
subCats.forEach(function (c) {
var tag = document.createElement('div');
tag.className = 'sub-category-tag' + (c.id === currentSubCat ? ' active' : '');
tag.textContent = c.name;
try { tag.setAttribute('data-cid', String(Number(c.id) || 0)); } catch (eS1) { if (window.__silent) window.__silent(eS1); }
tag.setAttribute('role', 'button');
tag.tabIndex = 0;
tag.setAttribute('aria-pressed', c.id === currentSubCat ? 'true' : 'false');
tag.addEventListener('click', function () {
currentSubCat = c.id;
currentPage = 1;
__syncShopUrl();
renderSubCategories();
__announceList(c.name);
__fadeRenderProducts();
});
subBar.appendChild(tag);
});
subBar.classList.remove('re-in'); void subBar.offsetWidth; subBar.classList.add('re-in');
setTimeout(function () {
subCatIsOverflow = subBar.scrollWidth > subBar.clientWidth + 5;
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
try {
var sAct = subBar.querySelector('.sub-category-tag.active');
if (sAct) {
var sExp = subBar.classList.contains('expanded');
sAct.scrollIntoView({ block: 'nearest', inline: sExp ? 'nearest' : 'center', behavior: 'smooth' });
}
} catch (eSAct) { if (window.__silent) window.__silent(eSAct); }
}, 50);
}
function __productKeyEqual(a, b) {
if (!a || !b) return false;
if (a.id !== b.id) return false;
return a.title === b.title && a.desc === b.desc && a.img === b.img &&
a.price === b.price && a.is_online === b.is_online &&
a.is_hidden === b.is_hidden && a.cid === b.cid && a.sort === b.sort;
}
function getFilteredProducts(srcList) {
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
var subCatIds = DATA.categories
.filter(function (c) { return Number(c.parent_id) === currentCat; })
.map(function (c) { return Number(c.id); });
return base.filter(function (p) {
if (p.is_online !== true && p.is_online !== 1) return false;
if (p.is_hidden === true || p.is_hidden === 1) return false;
if (currentCat !== 0) {
if (currentSubCat !== 0) {
if (Number(p.cid) !== currentSubCat) return false;
} else {
var cid = Number(p.cid);
if (cid !== currentCat && subCatIds.indexOf(cid) === -1) return false;
}
}
if (kw) {
var hit = String(p.title || '').toLowerCase().indexOf(kw) !== -1
|| String(p.desc || '').toLowerCase().indexOf(kw) !== -1;
if (!hit) {
var t = String(p.title || '');
hit = __smartMatch(kw, t);
if (!hit) hit = __smartMatch(kw, String(p.desc || '').slice(0, 60));
}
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
function __fuzzy(kw, text) {
var i = 0;
for (var j = 0; j < text.length && i < kw.length; j++) { if (text[j] === kw[i]) i++; }
return i >= kw.length;
}
function __smartMatch(kw, text) {
if (!text) return false;
var ini = __titleInitials(text);
if (ini.indexOf(kw) !== -1) return true;
if (text.toLowerCase().indexOf(kw) !== -1) return true;
if (kw.length >= 2 && __fuzzy(kw, ini)) return true;
return false;
}
var currentPage = 1;
var __uniPager = null;
var __pageTurning = false;
var __variantTransitioning = false;
var __annTransitioning = false;
var PAGE_SIZE = 20;
var __pendingSearchOpts = null;
var SORT_DEF = 'def';
var SORT_HOT = 'hot';
var SORT_NEWEST = 'newest';
var SORT_PRICE = 'price';
var __SORT_TYPES = [
{ v: SORT_DEF, t: '默认', dir: false },
{ v: SORT_HOT, t: '热度', dir: true, def: 'desc' },
{ v: SORT_NEWEST, t: '最新', dir: true, def: 'desc' },
{ v: SORT_PRICE, t: '价格', dir: true, def: 'asc' }
];
var sortType = SORT_DEF;
var sortDir = 'desc';
var __sortCache = null;
var __sortPromise = null;
var __sortLoadingKey = '';
var SORT_LS_KEY = 'wnzyq_shop_sort';
function __sortSave() {
try { localStorage.setItem(SORT_LS_KEY, JSON.stringify({ t: sortType, d: sortDir })); } catch (e) { if (window.__silent) window.__silent(e); }
}
function __sortRestore() {
try {
var raw = null;
try {
var _uq = new URLSearchParams(window.location.search);
var _ut = String(_uq.get('sort') || '');
if (_ut) raw = { t: _ut, d: String(_uq.get('dir') || '') };
} catch (eU0) {}
if (!raw) raw = JSON.parse(localStorage.getItem(SORT_LS_KEY) || 'null');
if (!raw || typeof raw !== 'object') return;
var t = String(raw.t || '');
var def = null, i;
for (i = 0; i < __SORT_TYPES.length; i++) { if (__SORT_TYPES[i].v === t) { def = __SORT_TYPES[i]; break; } }
if (!def) return;
sortType = def.v;
if (def.dir && (raw.d === 'asc' || raw.d === 'desc')) sortDir = raw.d;
else if (def.dir) sortDir = def.def || 'desc';
else sortDir = 'desc';
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __sortKey() {
return (Number(currentCat) || 0) + ':' + (Number(currentSubCat) || 0) + ':' + String((searchInput && searchInput.value) || '').trim().toLowerCase();
}
function __sortActive() { return sortType !== SORT_DEF; }
function __sortReady() {
return !!__sortActive() && !!__sortCache && __sortCache.key === __sortKey() && !!__sortCache.list;
}
function __sortMode() {
if (sortType === SORT_HOT) return sortDir === 'asc' ? 'hot_asc' : 'hot';
if (sortType === SORT_NEWEST) return sortDir === 'asc' ? 'newest_asc' : 'newest';
if (sortType === SORT_PRICE) return sortDir === 'asc' ? 'price' : 'price_desc';
return SORT_DEF;
}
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
var sign = mode === 'newest' ? 1 : -1;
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
? window.__dedupFetch(qs, { credentials: 'include' })
: fetch(qs, { credentials: 'include' });
var done = function (j) {
__sortPromise = null; __sortLoadingKey = '';
if (!j || !j.ok) { __sortCache = { key: key, list: null }; return null; }
var list = getFilteredProducts(j.list || []);
__sortCache = { key: key, list: list };
return list;
};
__sortPromise = req.then(function (r) { return r && r.ok ? r.json() : null; })
.then(done)
.catch(function () { return done(null); });
return __sortPromise;
}
function __sortEnsure() {
if (!__sortActive() || __sortReady() || __sortPromise) return;
if (__sortCache && __sortCache.key === __sortKey() && !__sortCache.list) return;
__sortFetch().then(function (list) { if (list && __sortActive()) renderProducts(); });
}
function __applySort() {
currentPage = 1;
__sortSave();
__syncShopUrl();
__syncSortUI();
if (!__sortActive()) {
__sortCache = null; __sortPromise = null; __sortLoadingKey = '';
renderProducts();
return;
}
var prep = sortType === SORT_HOT && !__hotMap ? __hotFetch() : Promise.resolve(null);
prep.then(function () {
if (__sortCache && __sortCache.key === __sortKey() && __sortCache.list) { renderProducts(); return; }
__sortFetch().then(function (list) {
if (!list && window.showToast) window.showToast(window.T ? window.T('netFail') : '网络没连上，稍后再试', 'error');
renderProducts();
});
});
}
function __pickSortType(v) {
var def = null;
for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === v) def = __SORT_TYPES[i];
if (!def) return;
sortType = v;
if (def.dir) sortDir = def.def;
__applySort();
}
function __sortTypeDef() {
for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === sortType) return __SORT_TYPES[i];
return __SORT_TYPES[0];
}
function __setSortDir(d) {
var cur = __sortTypeDef();
if (!cur.dir) {
if (window.showToast) window.showToast('请先选择排序类型', 'info');
return;
}
if (sortDir === d) return;
sortDir = d;
__applySort();
}
function __syncSortUI() {
var cur = __SORT_TYPES[0];
for (var i = 0; i < __SORT_TYPES.length; i++) if (__SORT_TYPES[i].v === sortType) cur = __SORT_TYPES[i];
var t = document.getElementById('sortText');
if (t) { t.textContent = cur.t; t.classList.toggle('is-picked', cur.v !== __SORT_TYPES[0].v); }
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
var __sortCloseFn = null;
var __HOT_W = { view: 1, contact: 5, unlock: 8, favorite: 10 };
var __hotMap = null;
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
setTimeout(function () {
if (!picker.classList.contains('open')) return;
var cur = panel.querySelector('.cp-item.selected') || panel.children[0];
if (cur) cur.focus({ preventScroll: true });
}, 80);
}
function close(back) {
picker.classList.remove('open');
panel.classList.remove('open');
setTimeout(function () {
if (picker.classList.contains('open')) return;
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
__sortRestore();
__syncSortUI();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', __initSortControl);
else __initSortControl();
function __flushPendingSearch() {
if (!__pendingSearchOpts) return;
var _opts = __pendingSearchOpts;
__pendingSearchOpts = null;
if (_opts.page) __turnToPage(_opts.page);
else __fadeRenderProducts(_opts.cb);
}
function __turnToPage(p) {
if (p === currentPage || __pageTurning) {
if (__pageTurning && p !== currentPage) __pendingSearchOpts = { page: p };
return;
}
__pageTurning = true;
currentPage = p;
__syncShopUrl();
if (usingRemote && DATA._backendPaged && !__sortReady()) {
fetchRemote({ page: p }).then(function (res) {
if (res && res.stale) { __pageTurning = false; return; }
renderProducts();
__pageTurning = false;
try { window.scrollTo({ top: 0, behavior: 'auto' }) ; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
__flushPendingSearch();
}).catch(function () {
renderProducts();
setTimeout(function () { window.__fastNav = false; }, 800);
__pageTurning = false;
try { window.scrollTo({ top: 0, behavior: 'auto' }) ; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
__flushPendingSearch();
});
} else {
renderProducts();
setTimeout(function () { window.__fastNav = false; }, 800);
__pageTurning = false;
try { window.scrollTo({ top: 0, behavior: 'auto' }) ; } catch (e) { try { window.scrollTo(0, 0); } catch (e2) { if (window.__silent) window.__silent(e2); } }
__flushPendingSearch();
}
}
function __fadeRenderProducts(cb) {
if (__pageTurning) {
__pendingSearchOpts = { cb: cb };
return;
}
__pageTurning = true;
if (cb) cb();
var _hit = false;
try {
var _k0 = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim());
_hit = !!(__pageCache[_k0] && __pageCache[_k0].products);
} catch (e0) { if (window.__silent) window.__silent(e0); }
window.__fastNav = _hit;
if (usingRemote && DATA._backendPaged) {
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
setTimeout(function () { window.__fastNav = false; }, 800);
if (!(res && res.stale)) renderProducts();
var _pg = document.getElementById('productGrid');
if (_pg && window.__barDir) { _pg.classList.remove('swap-next', 'swap-prev'); void _pg.offsetWidth; _pg.classList.add(window.__barDir < 0 ? 'swap-prev' : 'swap-next'); setTimeout(function () { _pg.classList.remove('swap-next', 'swap-prev'); }, 300); window.__barDir = 0; }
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
function __clearSearchAndReload() {
try { if (searchInput) searchInput.value = ''; } catch (e1) { if (window.__silent) window.__silent(e1); }
try { if (searchClear && searchClear.classList) searchClear.classList.remove('show'); } catch (e2) { if (window.__silent) window.__silent(e2); }
try { localStorage.removeItem('wnzyq_shop_search'); } catch (e3) { if (window.__silent) window.__silent(e3); }
currentPage = 1;
try { __syncShopUrl(); } catch (eSU0) {}
__fadeRenderProducts();
}
function hlTitle(text, kw) {
var s = String(text || '');
if (!kw) return s;
var esc = window.escapeHtml || function (x) { return String(x); };
var lower = s.toLowerCase(), k = kw.toLowerCase(), out = '', i = 0, hit;
if (!k) return s;
while ((hit = lower.indexOf(k, i)) !== -1) {
out += esc(s.slice(i, hit)) + '<mark class="hl">' + esc(s.slice(hit, hit + k.length)) + '</mark>';
i = hit + k.length;
}
return out + esc(s.slice(i));
}
var __FAV_KEY = 'wnzyq_fav';
var __FAV_CUR_KEY = 'wnzyq_fav_cur';
var __FAV_MAX = 300;
var __FAV_BOX_MAX = 100;
var __FAV_SUB_MAX = 100;
var __FAV_DEFAULT_ID = 'b_default';
var __FAV_MEM = null;
var __FAV_OK = (function () {
try { localStorage.setItem('__fav_probe', '1'); localStorage.removeItem('__fav_probe'); return true; }
catch (e) { return false; }
})();
function __favNormItem(x) {
if (!x) return null;
var id = Number(x.id != null ? x.id : 0);
if (!id) return null;
var __it = { id: id, at: Number(x.at || 0) || Date.now() };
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
try { if (__FAV_OK && raw && JSON.stringify(raw) !== JSON.stringify(__FAV)) localStorage.setItem(__FAV_KEY, JSON.stringify(__FAV)); } catch (eW) {}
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
try { if (typeof __favCloudTouch === 'function') __favCloudTouch(); } catch (eC) { if (window.__silent) window.__silent(eC); }
return true;
} catch (e) {
var quota = !!(e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014));
if (window.showToast) window.showToast(quota ? '浏览器存储空间不足，收藏保存失败' : '这台设备无法保存收藏（浏览器限制了本地存储）', 'error');
return false;
}
}
var __favCloud = (function () {
var timer = null, inited = false, saving = false, retried = false;
function __key() { return __FAV_KEY; }
function __uploadPayload() {
var st = __favLoad();
return { boxes: (st && st.boxes) || [], subs: (st && st.subs) || [] };
}
function __mergeItems(a, b) {
var byId = {}, out = [];
(a || []).forEach(function (it) { if (it && it.id) byId[String(it.id)] = it; });
(b || []).forEach(function (it) {
if (!it || !it.id) return;
var k = String(it.id);
if (!byId[k] || Number(it.at || 0) > Number(byId[k].at || 0)) byId[k] = it;
});
Object.keys(byId).forEach(function (k) { out.push(byId[k]); });
return out;
}
function __mergeStore(server, local) {
var sB = (server && server.boxes) || [], lB = (local && local.boxes) || [];
var bmap = {};
lB.forEach(function (b) {
bmap[String(b.id)] = { id: String(b.id), name: b.name, items: (b.items || []).slice(), createdAt: b.createdAt || Date.now(), shareCode: b.shareCode || '', locked: !!b.locked };
});
sB.forEach(function (b) {
var k = String(b.id);
if (!bmap[k]) bmap[k] = { id: k, name: b.name || '收藏夹', items: (b.items || []).slice(), createdAt: b.createdAt || Date.now(), shareCode: b.shareCode || '', locked: !!b.locked };
else { bmap[k].items = __mergeItems(b.items, bmap[k].items); if (!bmap[k].shareCode) bmap[k].shareCode = b.shareCode || ''; }
});
var boxes = Object.keys(bmap).map(function (k) { return bmap[k]; });
var sS = (server && server.subs) || [], lS = (local && local.subs) || [];
var smap = {};
lS.forEach(function (s) { var k = String(s.code || '').toUpperCase(); if (k) smap[k] = s; });
sS.forEach(function (s) { var k = String(s.code || '').toUpperCase(); if (!k) return; if (!smap[k]) smap[k] = s; else smap[k].items = __mergeItems(s.items, smap[k].items); });
var subs = Object.keys(smap).map(function (k) { return smap[k]; });
return { boxes: boxes, subs: subs };
}
function __adopt(store, repaint) {
__FAV = __favNormStore(store);
__FAV_IDS = null;
try { localStorage.setItem(__key(), JSON.stringify(__FAV)); } catch (e) {}
try { if (window.__favUpdateEntry) window.__favUpdateEntry(); } catch (e) {}
if (repaint) {
try {
var set = __favIds();
var nodes = document.querySelectorAll('[data-fav-id]');
for (var i = 0; i < nodes.length; i++) __favPaint(nodes[i], !!set[String(nodes[i].getAttribute('data-fav-id'))]);
} catch (e) {}
}
try { if (window.__renderFavModal) window.__renderFavModal(); } catch (e) {}
}
function saveNow() {
if (saving) return;
saving = true;
__dedupFetch('/api/fav/space/save', {
method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
body: JSON.stringify({ data: __uploadPayload() })
}).then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
.then(function (res) {
if (res && res.status === 401 || (res && res.body && res.body.code === 'NO_SPACE')) {
if (!retried) {
retried = true;
return __dedupFetch('/api/fav/space/init', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: '{}' })
.then(function () { saving = false; saveNow(); });
}
}
})
.catch(function () {})
.then(function () { saving = false; });
}
function schedule() {
try { if (timer) clearTimeout(timer); timer = setTimeout(function () { timer = null; saveNow(); }, 400); } catch (e) {}
}
function init() {
if (inited) return;
inited = true;
__dedupFetch('/api/fav/space/init', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: '{}' })
.then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
.then(function (res) {
if (!(res && res.status === 200 && res.body && res.body.ok)) return;
var serverData = res.body.data || { boxes: [], subs: [] };
var hasServer = !!res.body.hasData;
var local = __favLoad();
var localNonEmpty = !!((local.subs && local.subs.length) || (local.boxes || []).some(function (b) { return (b.items || []).length; }));
if (!hasServer) {
if (localNonEmpty) saveNow();
return;
}
if (!localNonEmpty) { __adopt(serverData, true); return; }
var merged = __mergeStore(serverData, local);
__adopt(merged, true);
saveNow();
})
.catch(function () {});
}
return { init: init, schedule: schedule, saveNow: saveNow };
})();
function __favCloudTouch() { try { if (__favCloud && __favCloud.schedule) __favCloud.schedule(); } catch (e) {} }
try { setTimeout(function () { try { __favCloud.init(); } catch (e) {} }, 0); } catch (e) {}
function __favSnap(p) {
return { id: Number(p && p.id || 0), at: Date.now() };
}
function __favPaint(el, on) {
if (!el) return;
var t = el.getAttribute('data-fav-title') || '';
el.setAttribute('aria-pressed', on ? 'true' : 'false');
el.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + t);
el.title = on ? '取消收藏' : '收藏';
if (el.classList) { if (on) el.classList.add('is-fav'); else el.classList.remove('is-fav'); }
}
function __favRefreshUI(id, on) {
try {
var nodes = document.querySelectorAll('[data-fav-id]');
for (var i = 0; i < nodes.length; i++) {
if (String(nodes[i].getAttribute('data-fav-id')) === String(id)) __favPaint(nodes[i], on);
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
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
window.__favTotal = function () { return Object.keys(__favIds()).length; };
window.__favSnapFromProduct = __favSnap;
window.__favHas = function (id) { var s = __favIds(); return !!s[String(Number(id) || 0)]; };
window.__favAll = function () {
var b = window.__favCurrentBox();
if (!b) return [];
var a = (b.items || []).slice();
a.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
return a;
};
var __favToggleAt = 0;
window.__favToggle = function (id, snapshot) {
var nid = Number(id) || 0;
if (!nid) return null;
var _now = Date.now();
if (__favToggleAt && (_now - __favToggleAt) < 400) return !!(window.__favHas && window.__favHas(nid));
__favToggleAt = _now;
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
function __favFindBox(boxId) {
var st = __favLoad(), id = String(boxId || '');
for (var i = 0; i < st.boxes.length; i++) { if (String(st.boxes[i].id) === id) return st.boxes[i]; }
return null;
}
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
window.__favReload = function () { __favInvalidate(); };
var __FAV_SORT_KEY = 'wnzyq_fav_sort';
function __favSortModeAll() {
try { var o = JSON.parse(localStorage.getItem(__FAV_SORT_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
catch (e) { return {}; }
}
window.__favSortModeGet = function (boxId) {
var m = __favSortModeAll()[String(boxId || '')];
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
function __favNameCmp(a, b) {
var __la = (a && typeof __favLiveOf === 'function') ? __favLiveOf(a.id) : null;
var __lb = (b && typeof __favLiveOf === 'function') ? __favLiveOf(b.id) : null;
var x = String((__la && __la.title) || (a && a.title) || ''), y = String((__lb && __lb.title) || (b && b.title) || '');
var r = 0;
try { r = x.localeCompare(y, 'zh-Hans-CN'); } catch (e) { r = x.localeCompare(y); }
if (r !== 0) return r;
return (Number(b && b.at) || 0) - (Number(a && a.at) || 0);
}
window.__favNameCmp = __favNameCmp;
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
window.__favSortBoxByTime = function (boxId) {
var box = __favFindBox(boxId);
if (!box) return -1;
__favSortModeSet(boxId, 'time');
var items = box.items || [];
if (items.length < 2) return items.length;
items.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
box.items = items;
if (!__favPersist()) { __favInvalidate(); return -1; }
__favAfterItemsChange();
return items.length;
};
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
window.__favSubGet = function (code) {
var st = __favLoad(), c = String(code || '').toUpperCase();
for (var i = 0; i < st.subs.length; i++) { if (st.subs[i].code === c) return st.subs[i]; }
return null;
};
function __favShareCodeOk(code) {
var v = String(code == null ? '' : code).trim().toUpperCase();
if (v.length === 8) return /^[A-Z0-9]+$/.test(v);
if (v.length === 6) return /^[A-Z0-9]+$/.test(v);
return false;
}
window.__favSubAdd = function (sub) {
sub = sub || {};
var code = String(sub.code || '').toUpperCase();
if (!__favShareCodeOk(code)) return { ok: false, msg: '分享链接无效' };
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
try {
window.addEventListener('storage', function (e) {
if (!e || e.key !== __FAV_KEY) return;
__favInvalidate();
var set = __favIds();
var nodes = document.querySelectorAll('[data-fav-id]');
for (var i = 0; i < nodes.length; i++) __favPaint(nodes[i], !!set[String(nodes[i].getAttribute('data-fav-id'))]);
__favUpdateEntry();
if (window.__favShareSyncSubBtn) window.__favShareSyncSubBtn();
});
} catch (e) { if (window.__silent) window.__silent(e); }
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
function __syncNoCoverHeight(grid) {
try {
if (!grid) return;
if (grid.classList.contains('list-view')) { grid.style.removeProperty('--nc-h'); return; }
var maxH = 0;
var __ncPx = function (v, dv) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : (dv || 0); };
var kids = grid.querySelectorAll('.product-card');
for (var i = 0; i < kids.length; i++) {
var k = kids[i];
if (!k.classList || k.classList.contains('no-cover') || k.classList.contains('card-skeleton')) continue;
var imgEl = k.querySelector('.card-img');
var bodyEl = k.querySelector('.card-body');
var hh = 0;
if (imgEl && bodyEl) {
var iw = __ncPx(getComputedStyle(imgEl).width, imgEl.offsetWidth);
var kw = __ncPx(getComputedStyle(k).width, k.offsetWidth);
if (iw > 0 && kw > 0 && iw >= kw * 0.9) hh = __ncPx(getComputedStyle(imgEl).height, imgEl.offsetHeight) + bodyEl.scrollHeight;
}
if (!(hh > 0)) hh = k.offsetHeight;
if (hh > maxH) maxH = hh;
}
if (maxH > 0) {
if (maxH < 150) return;
grid.style.setProperty('--nc-h', maxH.toFixed(1) + 'px');
} else grid.style.removeProperty('--nc-h');
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__syncNoCoverHeight = __syncNoCoverHeight;
function __syncGridFit(grid) {
try {
if (!grid || !grid.classList) return;
var n = 0;
var kids = grid.querySelectorAll('.product-card');
for (var i = 0; i < kids.length; i++) {
var c = kids[i];
if (!c || !c.classList) continue;
if (c.classList.contains('card-skeleton')) continue;
n++;
}
for (var k = 1; k <= 4; k++) {
try { grid.classList.toggle('cards-' + k, n === k); } catch (eC) { }
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__syncGridFit = __syncGridFit;
function __ncSyncLater(grid) {
__syncNoCoverHeight(grid);
__syncGridFit(grid);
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
(function () {
var t = 0;
var kick = function () {
clearTimeout(t);
t = setTimeout(function () {
var g = document.getElementById('productGrid');
if (g) { __syncNoCoverHeight(g); __syncGridFit(g); }
}, 160);
};
try {
window.addEventListener('resize', kick);
window.addEventListener('orientationchange', kick);
window.addEventListener('load', kick);
} catch (e) { if (window.__silent) window.__silent(e); }
})();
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
function buildProductCard(p, __isOffline, __withFav) {
var card = document.createElement('div');
card.className = 'product-card'; card.setAttribute('role', 'button'); card.tabIndex = 0;
var __cardPr = __cardPrice(p);
card.setAttribute('aria-label', String(p.title || '').trim() + (__cardPr > 0 ? '，' + __cardPr + ' 元' : ''));
card.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openModal(p); } });
card.setAttribute('data-pid', p.id || 0);
var __orig = (__productCovers(p)[0] || '');
var __noCover = !__orig;
var img;
if (__noCover) {
img = document.createElement('div');
img.className = 'card-img card-nocover nc-' + __noCoverColorIdx(p);
img.setAttribute('aria-hidden', 'true');
img.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.2"/></svg>';
card.classList.add('no-cover');
} else {
img = document.createElement('img');
img.className = 'card-img';
img.decoding = 'async'; img.loading = 'lazy';
img.alt = p.title || '';
}
var __thumb = (typeof p.thumb === 'string' && p.thumb && p.thumb !== __orig) ? p.thumb : '';
if (!__noCover) {
if (__thumb) {
loadImg(img, __thumb, __orig);
} else {
loadImg(img, __orig, '');
}
if (__thumb && __orig && __thumb !== __orig && (window.devicePixelRatio || 1) > 1.2) { img.srcset = __thumb + ' 1x, ' + __orig + ' 2x'; img.sizes = '(max-width:600px) 50vw, (max-width:900px) 33vw, 20vw'; }
}
var body = document.createElement('div');
body.className = 'card-body';
var title = document.createElement('div');
title.className = 'card-title';
var __kw = (searchInput && searchInput.value || '').trim();
if (__kw) title.innerHTML = hlTitle(p.title || '', __kw);
else title.textContent = p.title || '';
title.title = p.title || '';
var desc = document.createElement('div');
desc.className = 'card-desc';
desc.textContent = p.desc || '';
body.appendChild(title);
body.appendChild(desc);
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
var _pr = __cardPr;
var __priceStr = __priceText(_pr);
if (__priceStr) {
var prow = document.createElement('div');
prow.className = 'card-price-row';
var pEl = document.createElement('span');
pEl.className = 'card-price';
pEl.setAttribute('data-contrast-skip', 'brand-orange');
pEl.textContent = __priceStr;
prow.appendChild(pEl);
body.appendChild(prow);
}
card.appendChild(img);
card.appendChild(body);
if (!__isOffline) card.addEventListener('click', function () { if (Date.now() - (window.__ctxShownAt || 0) < 300) return;
try {
var __fm = document.getElementById('favModal');
if (__fm && __fm.classList.contains('open') && window.closeFavModal) window.closeFavModal();
else {
var __fl = document.getElementById('favLanding');
if (__fl && __fl.classList.contains('open') && window.__favLandingClose) window.__favLandingClose();
}
} catch (eFC) { if (window.__silent) window.__silent(eFC); }
openModal(p);
});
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
__favPaint(favBtn, window.__favHas(p.id));
favBtn.addEventListener('click', function (ev) {
ev.preventDefault(); ev.stopPropagation();
var on = window.__favToggle(p.id, p);
if (on === null) return;
if (on === true) track(p.id, 'favorite');
if (window.showToast) window.showToast(on ? '已收藏' : '已取消收藏', on ? 'success' : 'info');
if (window.__favAfterToggle) window.__favAfterToggle();
});
shell.appendChild(favBtn);
return shell;
}
window.__buildProductCard = buildProductCard;
window.__shopEnsurePager = function () {
try {
if (window.__skelPhase || window.__loadFailed) return;
if ((DATA.totalPages || 1) > 1 && !document.getElementById('pager') && (getFilteredProducts() || []).length) renderProducts();
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.addEventListener('pageshow', function () { setTimeout(window.__shopEnsurePager, 250); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(window.__shopEnsurePager, 250); });
setTimeout(function () {
try {
if (!window.__shopPainted && (DATA.products || []).length && !window.__skelPhase && !document.querySelector('#productGrid .product-card')) renderAll();
} catch (e) { if (window.__silent) window.__silent(e); }
}, 2500);
function renderProducts() {
try { if (__favLiveMiss) __favLiveRefresh(); } catch (eFR) { if (window.__silent) window.__silent(eFR); }
var __sharing = !!(window.__favShareIds && window.__favShareIds.length);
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
if (window.__ctxExclFilter) list = window.__ctxExclFilter(list);
window.__visibleIds = list.map(function (p) { return p.id; });
if (window.__skelPhase && !list.length) { emptyTip.classList.remove('show'); return; }
emptyTip.classList.toggle('show', list.length === 0);
productGrid.classList.toggle('grid-empty', list.length === 0);
var oldPager = document.getElementById('pager');
if (oldPager) oldPager.parentNode.removeChild(oldPager);
__uniPager = null;
if (list.length === 0) {
productGrid.innerHTML = '';
__syncGridFit(productGrid);
var emptyTitle = document.getElementById('emptyTitle');
var kw = searchInput.value.trim();
emptyTip.querySelectorAll('.empty-clear-btn, .empty-desc').forEach(function (n) { n.parentNode.removeChild(n); });
if (window.__loadFailed) {
emptyTitle.textContent = window.__dbBusy ? '系统维护中，稍后刷新即可' : (Number(window.__loadFailStatus) >= 500 ? '服务暂时不可用，稍后再试' : '网络没连上，稍后再试');
emptyTip.classList.toggle('is-maint', !!window.__dbBusy);
window.__maintBar(!!window.__dbBusy);
var __retry = document.createElement('button');
__retry.type = 'button'; __retry.className = 'empty-clear-btn'; __retry.textContent = '重试';
__retry.addEventListener('click', function () {
window.__loadFailed = false;
window.__skelPhase = true;
renderSkeleton();
fetchRemote({ page: 1, cid: currentCat, subCid: currentSubCat, kw: (searchInput.value || '').trim(), force: true })
.then(function () { renderAll(); })
.catch(function () { window.__loadFailed = true; window.__skelPhase = false; productGrid.innerHTML = ''; renderAll(); });
});
emptyTip.appendChild(__retry);
return;
}
var _curCatName = '';
if (kw && Number(currentCat)) {
var _cc = (DATA.categories || []).filter(function (x) { return Number(x.id) === Number(currentCat); })[0];
_curCatName = _cc ? String(_cc.name || '') : '';
}
emptyTitle.textContent = kw
? (_curCatName ? '【' + _curCatName + '】里没有【' + kw + '】' : '未找到相关资源')
: (Number(currentCat) ? '该分类暂无资源' : '该站点暂无资源');
if (!kw) {
var __all = document.createElement('button');
__all.type = 'button'; __all.className = 'empty-clear-btn'; __all.textContent = '查看全部资源';
__all.addEventListener('click', function () {
currentCat = 0; currentSubCat = 0; currentPage = 1;
__syncShopUrl();
renderCategories(); fetchRemote({ page: 1, cid: 0, subCid: 0, kw: '' }).then(function(){ renderAll(); }).catch(function(){});
});
emptyTip.appendChild(__all);
}
if (kw) {
var __clr = document.createElement('button');
__clr.type = 'button'; __clr.className = 'empty-clear-btn'; __clr.textContent = '清除搜索';
__clr.addEventListener('click', function () {
__clearSearchAndReload();
});
emptyTip.appendChild(__clr);
if (_curCatName) {
var __allSearch = document.createElement('button');
__allSearch.type = 'button'; __allSearch.className = 'empty-clear-btn';
__allSearch.textContent = '在全部资源里搜';
__allSearch.addEventListener('click', function () {
var _kw = searchInput.value.trim();
currentCat = 0; currentSubCat = 0; currentPage = 1;
__syncShopUrl();
renderCategories();
fetchRemote({ page: 1, cid: 0, subCid: 0, kw: _kw }).then(function () { renderAll(); }).catch(function () {});
});
emptyTip.appendChild(__allSearch);
}
}
return;
}
__clearLoadFailState();
var totalPages = (DATA._backendPaged && !__sorted && !__sharing && !__sim) ? (DATA.totalPages || 1) : Math.ceil(list.length / PAGE_SIZE);
if (currentPage > totalPages) currentPage = totalPages || 1;
__saveShopPage(currentPage);
var start = (currentPage - 1) * PAGE_SIZE;
var pageList = (DATA._backendPaged && !__sorted && !__sharing && !__sim) ? list : list.slice(start, start + PAGE_SIZE);
try {
var _skw = '';
try { _skw = (searchInput.value || '').trim(); } catch (eKw2) { _skw = ''; }
window.__shopSkelCtx = (Number(currentCat) || 0) + ':' + (Number(currentSubCat) || 0) + ':' + _skw;
window.__shopSkelRows = pageList.length;
window.__shopSkelPage = currentPage;
if (DATA._backendPaged && !__sorted && !__sharing) {
window.__shopTotal = Number(DATA.total) || 0;
window.__shopTotalCtx = window.__shopSkelCtx;
if (currentPage === 1 && window.__shopTotal > 0) {
try { localStorage.setItem('wnzyq_skel_hint', JSON.stringify({ k: window.__shopSkelCtx, t: window.__shopTotal, at: Date.now() })); } catch (eH0) { if (window.__silent) window.__silent(eH0); }
}
} else { window.__shopTotal = 0; window.__shopTotalCtx = ''; }
} catch (eSk2) { if (window.__silent) window.__silent(eSk2); }
var existingCards = productGrid.querySelectorAll('.product-card[data-pid]');
var canDiff = !window.__skelPhase && DATA._backendPaged && !__sorted && !__sharing && !__sim && existingCards.length > 0 &&
productGrid.querySelectorAll('.card-skeleton').length === 0 && pageList.length > 0;
if (canDiff) {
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
if (!window.__swipeCommitting) {
card.classList.add('stagger-in');
card.style.animationDelay = Math.min(i * 20, 180) + 'ms';
}
frag.appendChild(card);
}
card.__pData = p;
});
for (var id in existing) { var _u1 = __unitOf(existing[id]); if (_u1 && _u1.remove) _u1.remove(); changed = true; }
Array.prototype.slice.call(productGrid.children).forEach(function (n) {
if (n.classList && n.classList.contains('card-shell') && !n.querySelector('.product-card')) { n.remove(); changed = true; }
});
productGrid.appendChild(frag);
__syncGridFit(productGrid);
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
total: (DATA._backendPaged && !__sorted) ? (DATA.total || 0) : list.length,
unit: '条',
onPage: __turnToPage
});
}
}
return;
}
var frag = document.createDocumentFragment();
pageList.forEach(function (p, i) {
var card = buildProductCard(p);
if (!window.__shopPainted && !window.__swipeCommitting && !window.__fastNav) {
card.classList.add('stagger-in');
card.style.animationDelay = Math.min(i * 20, 180) + 'ms';
}
frag.appendChild(card);
});
productGrid.replaceChildren(frag);
__ncSyncLater(productGrid); window.__ncWatch(productGrid);
window.__shopPainted = true;
clearTimeout(window.__idlePfT);
window.__idlePfT = setTimeout(function () {
try {
[1, -1].forEach(function (d) {
var nb = window.__catSeqTarget && window.__catSeqTarget(d);
if (!nb || nb.type === 'all') return;
window.__peekCat(nb.type === 'top' ? nb.id : nb.parent, nb.type === 'sub' ? nb.id : 0).then(function (list) {
(list || []).slice(0, 6).forEach(function (p2) {
var src = p2 ? (__productCovers(p2)[0] || '') : '';
if (!src || src.indexOf('data:') === 0) return;
var im = new Image(); im.src = src;
});
});
});
} catch (e) { if (window.__silent) window.__silent(e); }
}, 500);
var pager = document.createElement('div');
pager.id = 'pager';
productGrid.parentNode.insertBefore(pager, productGrid.nextSibling);
if (window.buildUniPager) {
__uniPager = window.buildUniPager(pager, {
page: currentPage,
totalPages: totalPages,
total: (DATA._backendPaged && !__sorted) ? (DATA.total || 0) : list.length,
onPage: __turnToPage
});
} else if (totalPages > 1) {
var prev = document.createElement('button');
prev.textContent = '上一页';
prev.style.cssText = 'padding:8px 16px;border:1px solid var(--blue2);background:var(--card-bg,#fff);color:var(--blue1);border-radius:999px;cursor:pointer;font-size: 14px;';
window.__setPagerDisabled(prev, currentPage === 1);
prev.onclick = function () { if (currentPage > 1) { currentPage--; renderProducts(); window.scrollTo({top:0,behavior:'smooth'}); } };
pager.appendChild(prev);
var info = document.createElement('span');
info.textContent = '第 ' + currentPage + ' 页，共 ' + totalPages + ' 页';
info.style.cssText = 'color:var(--text-light);font-size: 14px;';
pager.appendChild(info);
var next = document.createElement('button');
next.textContent = '下一页';
next.style.cssText = 'padding:8px 16px;border:1px solid var(--blue2);background:var(--card-bg,#fff);color:var(--blue1);border-radius:999px;cursor:pointer;font-size: 14px;';
window.__setPagerDisabled(next, currentPage === totalPages);
next.onclick = function () { if (currentPage < totalPages) { currentPage++; renderProducts(); window.scrollTo({top:0,behavior:'smooth'}); } };
pager.appendChild(next);
}
if (window.__btnFit) { window.__btnFit(); setTimeout(function () { try { window.__btnFit(); } catch (e) { if (window.__silent) window.__silent(e); } }, 130); }
try { __renderRecent(); } catch (e) { if (window.__silent) window.__silent(e); }
}
function renderCarousel(carouselEl, trackEl, dotsEl, fallbackImgEl, images) {
if (window.__renderCarousel) { window.__renderCarousel(carouselEl, trackEl, dotsEl, fallbackImgEl, images, window.WN_MEDIA_FALLBACK); }
}
function __pushRecent(id) {
try {
if (!id) return;
var arr = JSON.parse(localStorage.getItem('wnzyq_recent') || '[]');
arr = arr.filter(function (x) { return x !== id; });
arr.unshift(id);
arr = arr.slice(0, 100);
localStorage.setItem('wnzyq_recent', JSON.stringify(arr));
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__pushRecent = __pushRecent;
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
} else {
wasExpanded = __shopFoldGet('recent');
}
var wrap = document.createElement('div'); wrap.id = 'recentBarWrap'; wrap.className = 'recent-bar-wrap';
var bar = document.createElement('div'); bar.id = 'recentBar'; bar.className = 'recent-bar';
bar.appendChild(__buildFavEntry());
items.forEach(function (p) {
var b = document.createElement('button'); b.type = 'button'; b.className = 'recent-chip';
try { b.setAttribute('data-rid', String(Number(p && p.id) || 0)); } catch (eR) { if (window.__silent) window.__silent(eR); }
var _rt = String(p.title || p.name || '资源');
if (_rt.length > 8) {
var _cut = _rt.slice(0, 8);
if (/[【（(\[]$/.test(_cut)) _cut = _cut.slice(0, -1);
b.textContent = _cut + '';
b.title = _rt;
} else { b.textContent = _rt; b.removeAttribute('title'); }
b.addEventListener('click', function () { openModal(p); });
bar.appendChild(b);
});
var tg = document.createElement('button'); tg.type = 'button'; tg.className = 'recent-toggle'; tg.id = 'recentToggle';
tg.title = window.__foldTipText(); tg.setAttribute('aria-label', window.__foldTipText());
tg.innerHTML = '<svg aria-hidden="true" class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
wrap.appendChild(bar); wrap.appendChild(tg);
grid.parentNode.insertBefore(wrap, grid);
var overflow = bar.scrollWidth > bar.clientWidth + 5;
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
__shopFoldSet('recent', open);
tg.classList.toggle('open', open);
try { tg.setAttribute('aria-expanded', open ? 'true' : 'false'); } catch (eA) {}
(function () {
var _line = 0;
try {
var _cs = getComputedStyle(bar);
var _pt = parseFloat(_cs.paddingTop) || 0;
var _mh = 0;
for (var _i = 0; _i < bar.children.length; _i++) {
var _k = bar.children[_i];
var _ks = getComputedStyle(_k);
if (_ks.position === 'absolute' || _ks.position === 'fixed' || _ks.display === 'none') continue;
var _kh = 0;
try { _kh = parseFloat(getComputedStyle(_k).height) || 0; } catch (eKH) { _kh = 0; }
if (!(_kh > 0)) _kh = _k.offsetHeight || 0;
if (_kh > _mh) _mh = _kh;
}
if (_mh > 0) _line = Math.ceil(_pt + _mh) + 1;
} catch (e0) { if (window.__silent) window.__silent(e0); }
if (!_line) _line = 30;
if (window.__foldAnim) window.__foldAnim(bar, open, function () { bar.classList.toggle('expanded', open); }, { closedMaxHeight: _line, dur: 220 });
else { bar.classList.toggle('expanded', open); bar.style.maxHeight = open ? 'none' : _line + 'px'; }
})();
});
} catch (e) { if (window.__silent) window.__silent(e); }
}
var __modalReturnFocus = null;
var FAV_STAR_PATH = 'M12 3.6l2.6 5.3 5.9.85-4.3 4.15 1 5.85L12 16.9l-5.2 2.75 1-5.85L3.5 9.75l5.9-.85z';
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
node.setAttribute('aria-label', '收藏夹（' + n + ' 条）');
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__favUpdateEntry = __favUpdateEntry;
var __favModalBuilt = false;
var __favView = { mode: 'box' };
var __favNewMap = {};
var __favSyncRunning = false;
var __favPage = 1;
var __favPageKey = '';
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
function __favIcon(kind) {
if (kind === 'share') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 3.9M15.4 6.6L8.6 10.5"/></svg>';
if (kind === 'qr') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3M20 14v.01M14 20v.01M20 20v.01"/></svg>';
return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H5a2 2 0 0 0-2 2v4"/><path d="M15 3h4a2 2 0 0 1 2 2v4"/><path d="M9 21H5a2 2 0 0 1-2-2v-4"/><path d="M15 21h4a2 2 0 0 0 2-2v-4"/><path d="M7 12h10"/></svg>';
}
var __FAV_X_SVG = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
var __FAV_FOLD_KEY = 'wnzyq_fav_fold';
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
function __favRowArrowInit() {
var src = document.querySelector('#catToggle .toggle-arrow') || document.querySelector('#subCatToggle .toggle-arrow');
['favToggleBox', 'favToggleSub'].forEach(function (id) {
var b = document.getElementById(id);
if (!b || b.querySelector('.toggle-arrow')) return;
if (src) {
var node = src.cloneNode(true);
node.removeAttribute('style');
node.removeAttribute('id');
if (node.getAttribute('class') !== 'toggle-arrow') node.setAttribute('class', 'toggle-arrow');
b.appendChild(node);
return;
}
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
function __favChipFxClear(chips) {
if (!chips || !chips.children) return;
var kids = chips.children;
for (var i = 0; i < kids.length; i++) {
var c = kids[i];
if (!c || !c.style) continue;
try { c.style.transition = ''; c.style.opacity = ''; c.style.transform = ''; } catch (e0) { if (window.__silent) window.__silent(e0); }
}
}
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
function __favRowClosedH(chips) {
try {
if (!chips) return 22;
var kids = chips.querySelectorAll ? chips.querySelectorAll('.fav-chip') : [];
if (!kids || !kids.length) return 22;
var minTop = Infinity, i, el;
for (i = 0; i < kids.length; i++) { el = kids[i]; var ot = el.offsetTop; if (ot < minTop) minTop = ot; }
if (!isFinite(minTop)) return 22;
var maxH = 0;
for (i = 0; i < kids.length; i++) {
el = kids[i];
if (el.offsetTop <= minTop + 1) {
var h = 0;
try { h = parseFloat(getComputedStyle(el).height) || 0; } catch (eC) { h = 0; }
if (!(h > 0)) { try { h = el.offsetHeight || 0; } catch (eO) { h = 0; } }
if (h > maxH) maxH = h;
}
}
if (!(maxH >= 16)) return 22;
return Math.ceil(maxH);
} catch (e) { return 22; }
}
function __favFoldApply(k) {
var st = __favFoldRead();
var e = __favRowEls(k);
var open = !!st[k];
if (e.chips) {
__favChipFxClear(e.chips);
e.chips.classList.toggle('is-wrapped', open);
var _foldH = __favRowClosedH(e.chips);
e.chips.style.maxHeight = open ? 'none' : _foldH + 'px';
}
if (e.tg) {
e.tg.classList.toggle('open', open);
try { e.tg.setAttribute('aria-expanded', open ? 'true' : 'false'); } catch (eA) {}
}
}
function __favRowOverflow(k) {
var e = __favRowEls(k);
if (!e.chips || !e.tg) return;
e.tg.hidden = true;
var ovf = false;
try { ovf = e.chips.scrollWidth > e.chips.clientWidth + 5; } catch (eM) { ovf = false; }
var _nChip = 0;
try { _nChip = e.chips.querySelectorAll('.fav-chip').length; } catch (eN) { _nChip = 0; }
e.tg.hidden = !(ovf || _nChip > 1);
e.chips.classList.toggle('is-clipped', ovf);
}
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
if (!window.__foldAnim) {
__favChipFxClear(chips);
chips.classList.toggle('is-wrapped', open);
chips.style.maxHeight = open ? 'none' : (__favRowClosedH(chips) + 'px');
return;
}
__favChipFxClear(chips);
chips.__favFxTok = (chips.__favFxTok || 0) + 1;
var tok = chips.__favFxTok;
var extras = __favChipFxExtras(chips);
var i = 0, d = 0, n = extras.length;
if (open) {
for (i = 0; i < n; i++) {
extras[i].style.transition = 'none';
extras[i].style.opacity = '0';
extras[i].style.transform = 'translateY(4px)';
}
void chips.offsetHeight;
window.__foldAnim(chips, true, apply, { dur: 220, onDone: done });
requestAnimationFrame(function () {
if (chips.__favFxTok !== tok) return;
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
for (i = 0; i < n; i++) {
d = Math.min(n - 1 - i, 5) * 10;
extras[i].style.transition = 'opacity var(--dur-quick) ease ' + d + 'ms, transform var(--dur-quick) ease ' + d + 'ms';
}
void chips.offsetHeight;
for (i = 0; i < n; i++) {
extras[i].style.opacity = '0';
extras[i].style.transform = 'translateY(-3px)';
}
var _rowH = __favRowClosedH(chips);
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
+ '<div class="fav-row" id="favRowBox">'
+ '<button type="button" class="fav-row-label fav-row-add" id="favBoxLabel" data-act="addbox" title="新建收藏夹">+ 收藏 0</button>'
+ '<div class="fav-chips" id="favChips"></div>'
+ '<button type="button" class="fav-row-toggle" id="favToggleBox" title="' + window.__foldTipText() + '" aria-label="' + window.__foldTipText() + '" aria-expanded="true" aria-controls="favChips" hidden></button>'
+ '</div>'
+ '<div class="fav-row" id="favRowSub" hidden>'
+ '<button type="button" class="fav-row-label fav-row-add" id="favSubLabel" title="查看订阅">订阅 0</button>'
+ '<div class="fav-chips" id="favChipsSub"></div>'
+ '<button type="button" class="fav-row-toggle" id="favToggleSub" title="' + window.__foldTipText() + '" aria-label="' + window.__foldTipText() + '" aria-expanded="true" aria-controls="favChipsSub" hidden></button>'
+ '</div>'
+ '<div class="fav-grid" id="favGrid"></div>'
+ '<div class="uni-pager fav-pager" id="favPager"></div>'
+ '<div class="fav-empty" id="favEmpty" hidden>'
+ '<svg class="fav-empty-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + FAV_STAR_PATH + '"/></svg>'
+ '<div class="fav-empty-t">该收藏夹暂无内容</div>'
+ '</div>'
+ '<div class="fav-foot">收藏已自动保存</div>'
+ '</div></div>';
document.body.appendChild(mask);
try { if (window.__decorateBtn) window.__decorateBtn(mask.querySelector('#favBoxLabel'), 'add', 3); } catch (eIco) { if (window.__silent) window.__silent(eIco); }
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
var __lb = mask.querySelector('#favBoxLabel');
if (__lb) __lb.addEventListener('click', function (ev) { ev.preventDefault(); __favPrompt('新建收藏夹', '夹名（最多 12 字）', '', function (name) { var id = window.__favAddBox(name); if (id) { __favView = { mode: 'box' }; __renderFavModal(); } }); });
var __ls = mask.querySelector('#favSubLabel');
if (__ls) __ls.addEventListener('click', function (ev) {
ev.preventDefault();
var s0 = window.__favSubs()[0];
if (!s0) { __favView = { mode: 'box' }; __renderFavModal(); return; }
__favView = { mode: 'subs', code: s0.code };
__renderFavModal();
});
__favLabelAddInit = 1;
if (tgBox) tgBox.addEventListener('click', function (ev) { ev.preventDefault(); __favRowFold('box', !tgBox.classList.contains('open')); });
var tgSub = mask.querySelector('#favToggleSub');
if (tgSub) tgSub.addEventListener('click', function (ev) { ev.preventDefault(); __favRowFold('sub', !tgSub.classList.contains('open')); });
__favModalBuilt = true;
return mask;
}
function __favChipsClick(ev) {
try {
var t = __favClosest(ev.target, 'button');
if (!t || !t.parentNode) return;
var hostId = String(t.parentNode.id || '');
if (hostId !== 'favChips' && hostId !== 'favChipsSub') return;
var act = t.getAttribute('data-act');
if (act === 'subs') {
var __s0 = window.__favSubs()[0];
if (!__s0) { __favView = { mode: 'box' }; __renderFavModal(); return; }
__favView = { mode: 'subs', code: __s0.code };
__renderFavModal();
return;
}
if (act === 'backbox') { __favView = { mode: 'box' }; __renderFavModal(); return; }
if (act === 'addbox') { __favPrompt('新建收藏夹', '夹名（最多 12 字）', '', function (name) { var id = window.__favAddBox(name); if (id) { __favView = { mode: 'box' }; __renderFavModal(); } }); return; }
if (act === 'addsub') { return; }
var boxId = t.getAttribute('data-box');
if (boxId) {
var curId = window.__favCurrentBoxId();
try {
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
try {
var __dft = localStorage.getItem('wnzyq_fav_default') || '';
if (__dft && window.__favSetCurrentBoxId && window.__favSetCurrentBoxId(__dft)) { }
} catch (eDft) { if (window.__silent) window.__silent(eDft); }
__renderFavModal();
mask.classList.add('open');
document.body.classList.add('fav-modal-open');
if (window.lockBodyScroll) window.lockBodyScroll(true);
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
window.__renderFavModal = __renderFavModal;
window.__favPrompt = __favPrompt;
window.__favConfirm = __favConfirm;
var __qrCache = {};
function __favShareAll() {
try {
var box = window.__favCurrentBox();
if (!box) return;
if (!(box.items || []).length) { if (window.showToast) window.showToast('暂无可分享的内容', 'info'); return; }
var old = document.getElementById('favShareModal');
if (old && old.parentNode) old.parentNode.removeChild(old);
var mask = document.createElement('div');
mask.className = 'modal-mask fav-share-modal';
mask.id = 'favShareModal';
mask.setAttribute('role', 'dialog'); mask.setAttribute('aria-modal', 'true');
mask.innerHTML = '<div class="modal-box" style="max-width:var(--modal-w-sm,480px)">'
+ '<button class="modal-close-x" type="button" aria-label="关闭">' + __FAV_X_SVG + '</button>'
+ '<div class="modal-content"><div class="modal-title-row"><div class="modal-title" id="favShareTitle">' + __favEsc(((box && box.name) ? box.name : '收藏夹') + '-分享') + '</div></div>'
+ '<div class="fav-share-sec"><div class="fav-share-head"><div class="fav-share-lab">链接</div>'
+ '<button type="button" class="btn-ghost" id="favShareCopyLink">复制链接</button></div>'
+ '<div class="wn-dlglink" id="favShareLinkVal" role="button" tabindex="0" aria-label="点击复制链接">正在生成</div></div>'
+ '<div class="fav-share-sec"><div class="fav-share-head"><div class="fav-share-lab">二维码</div>'
+ '<button type="button" class="btn-ghost" id="favShareCopyQr">复制二维码</button></div>'
+ '<div class="fav-qr-wrap" id="favShareQrWrap"><div class="fav-qr-loading">生成中</div></div>'
+ '<div class="fav-share-note">手机扫一扫，直接打开</div></div>'
+ '</div></div>';
document.body.appendChild(mask);
mask.classList.add('open');
mask.style.setProperty('display', 'flex', 'important');
try { if (window.__raiseMask) window.__raiseMask(mask); } catch (eFSRm) {}
try {
var _fb = mask.querySelector('.modal-box');
if (_fb) {
_fb.style.setProperty('display', 'block', 'important');
_fb.style.setProperty('visibility', 'visible', 'important');
_fb.style.setProperty('opacity', '1', 'important');
_fb.style.setProperty('transform', 'none', 'important');
}
} catch (eFSRm2) {}
if (window.lockBodyScroll) window.lockBodyScroll(true);
function close() { try { document.body.removeChild(mask); } catch (e) {} if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false); }
mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
var x = mask.querySelector('.modal-close-x'); if (x) x.addEventListener('click', close);
var linkVal = mask.querySelector('#favShareLinkVal');
var qrWrap = mask.querySelector('#favShareQrWrap');
function paint(code) {
var link = __favShareLink(code);
if (linkVal) linkVal.textContent = link;
if (qrWrap) {
if (!window.__genQrPng) { qrWrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败</div>'; return; }
var __ck = '180|' + link;
var __hitQr = __qrCache[__ck];
if (__hitQr) { qrWrap.innerHTML = '<img class="fav-qr-img" alt="收藏二维码" data-fav-link="' + __favEsc(link) + '" src="' + __hitQr + '">'; return; }
window.__genQrPng(link, 180, function (dataUrl) {
if (dataUrl) __qrCache[__ck] = dataUrl;
qrWrap.innerHTML = dataUrl ? '<img class="fav-qr-img" alt="收藏二维码" data-fav-link="' + __favEsc(link) + '" src="' + dataUrl + '">' : '<div class="fav-qr-loading">二维码生成失败</div>';
});
}
}
if (box.shareCode) { paint(box.shareCode); }
else {
__favPostShare(box, function (code) {
if (!code) { if (linkVal) linkVal.textContent = '生成失败，请重试'; if (qrWrap) qrWrap.innerHTML = '<div class="fav-qr-loading">生成失败</div>'; return; }
window.__favSetBoxShareCode(box.id, code);
paint(code);
});
}
function __copyText(txt, okMsg) {
txt = String(txt || '');
if (!txt) { if (window.showToast) window.showToast('没有可复制的内容', 'info'); return; }
if (window.__ctxCopyText) { try { window.__ctxCopyText(txt, okMsg); return; } catch (e0) { if (window.__silent) window.__silent(e0); } }
if (window.showToast) window.showToast('复制失败，请手动复制', 'error');
}
if (linkVal) {
linkVal.addEventListener('click', function () { __copyText(linkVal.textContent, '链接已复制'); });
linkVal.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); __copyText(linkVal.textContent, '链接已复制'); } });
}
var cl = mask.querySelector('#favShareCopyLink');
if (cl) cl.addEventListener('click', function () { __copyText(linkVal ? linkVal.textContent : '', '链接已复制'); });
var cq = mask.querySelector('#favShareCopyQr');
if (cq) cq.addEventListener('click', function () {
var img = qrWrap ? qrWrap.querySelector('.fav-qr-img') : null;
if (!img) { if (window.showToast) window.showToast('二维码还没生成好', 'info'); return; }
if (window.__copyQrImg) { window.__copyQrImg(img.currentSrc || img.src || ''); return; }
if (window.showToast) window.showToast('复制失败，请长按保存', 'error');
});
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
function __favLiveOf(id) {
try {
var pool = (DATA && DATA.products) || [];
for (var i = 0; i < pool.length; i++) { if (pool[i] && Number(pool[i].id) === Number(id)) return pool[i]; }
} catch (e) { if (window.__silent) window.__silent(e); }
return null;
}
function __renderFavChips() {
try {
__favViewNormalize();
var el = document.getElementById('favChips');
var elSub = document.getElementById('favChipsSub');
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
var labBox = document.getElementById('favBoxLabel');
if (labBox) {
var __lbLab = labBox.querySelector('.btn-lab') || labBox;
__lbLab.textContent = '+ 收藏夹 ' + window.__favBoxes().length;
}
}
if (elSub) {
var subs = window.__favSubs();
elSub.textContent = '';
var rowSub = document.getElementById('favRowSub');
if (rowSub) rowSub.hidden = (subs.length === 0);
if (!subs.length) {
var lab0 = document.getElementById('favSubLabel');
if (lab0) lab0.textContent = '订阅 0';
} else {
subs.forEach(function (s) {
var chip = document.createElement('button');
chip.type = 'button';
chip.className = 'recent-chip fav-chip' + ((__favView.mode === 'subs' && s.code === (__favView.code || '')) ? ' is-active' : '');
chip.setAttribute('data-sub', s.code);
chip.innerHTML = '<span class="fav-chip-name">' + __favEsc(s.name) + '</span><span class="fav-chip-n">' + (s.items || []).length + '</span>' + (s.hasNew ? '<span class="fav-chip-dot"></span>' : '');
elSub.appendChild(chip);
});
var lab = document.getElementById('favSubLabel');
if (lab) lab.textContent = '订阅 ' + subs.length;
}
}
__scrollIntoCenter(el && el.querySelector ? el.querySelector('.fav-chip.is-active') : null);
__scrollIntoCenter(elSub && elSub.querySelector ? elSub.querySelector('.fav-chip.is-active') : null);
__favRowReflow();
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favRowReflow() {
__favFoldApply('box');
__favFoldApply('sub');
__favRowOverflow('box');
__favRowOverflow('sub');
__scrollIntoCenter(document.querySelector('#favChips .fav-chip.is-active'));
__scrollIntoCenter(document.querySelector('#favChipsSub .fav-chip.is-active'));
}
window.__favRowReflow = __favRowReflow;
var __favLiveMiss = false;
function __favLiveRefresh() {
try {
if (!__favLiveMiss) return;
var pool = (DATA && DATA.products) || [];
if (!pool.length) return;
__favLiveMiss = false;
var mask = document.getElementById('favModal');
if (mask && mask.classList.contains('open')) { __renderFavModal(); return; }
var land = document.getElementById('favLanding');
if (land && land.classList.contains('open') && window.__favLandingMeta) { __favLandingShow(window.__favLandingMeta); return; }
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__favLiveRefresh = __favLiveRefresh;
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
var __sortMode = 'time';
if (source === 'box') {
try { if (window.__favSortModeGet) __sortMode = window.__favSortModeGet(window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } catch (eS) { __sortMode = 'time'; }
}
if (__sortMode === 'name' && window.__favNameCmp) items.sort(window.__favNameCmp);
else if (__sortMode !== 'cat') items.sort(function (x, y) { return (y.at || 0) - (x.at || 0); });
if (!items.length) {
grid.hidden = true;
var pg0 = document.getElementById('favPager');
if (pg0) { pg0.style.display = 'none'; pg0.innerHTML = ''; }
if (empty) {
empty.hidden = false;
var t = empty.querySelector('.fav-empty-t'); if (t) t.textContent = emptyT;
}
return;
}
grid.hidden = false;
if (empty) empty.hidden = true;
var __pgSize = Number(window.LIST_PAGE_SIZE) || 20;
var __pgKey = (__favView.mode === 'subs') ? ('subs:' + (__favView.code || '')) : ('box:' + String((window.__favCurrentBoxId && window.__favCurrentBoxId()) || ''));
if (__pgKey !== __favPageKey) { __favPageKey = __pgKey; __favPage = 1; }
var __pgTotal = items.length;
var __pgPages = Math.max(1, Math.ceil(__pgTotal / __pgSize));
if (__favPage > __pgPages) __favPage = __pgPages;
if (__favPage < 1) __favPage = 1;
var __pgFrom = (__favPage - 1) * __pgSize;
var __pgItems = items.slice(__pgFrom, __pgFrom + __pgSize);
var newSet = (source === 'sub') ? (__favNewMap[__favView.code] || {}) : {};
__pgItems.forEach(function (fav) {
var live = __favLiveOf(fav.id);
if (!live && !((DATA && DATA.products) || []).length) __favLiveMiss = true;
var data = live || { id: fav.id, title: '资源已下架', price: 0, cid: 0, img: '', desc: '' };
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
if (fav.note) {
var nbd = document.createElement('span');
nbd.className = 'fav-note-badge';
nbd.textContent = String(fav.note).slice(0, 40);
nbd.title = String(fav.note);
shell.appendChild(nbd);
}
grid.appendChild(shell);
});
var __pgEl = document.getElementById('favPager');
if (__pgEl && window.buildUniPager) {
try {
window.buildUniPager(__pgEl, {
page: __favPage,
totalPages: __pgPages,
total: __pgTotal,
unit: '条',
onPage: function (p) { __favPage = p; __renderFavGrid(); }
});
} catch (ePg) { if (window.__silent) window.__silent(ePg); }
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favViewNormalize() {
if (__favView.mode === 'subs' && !window.__favSubGet(__favView.code || '')) {
__favView = { mode: 'box' };
}
return __favView;
}
function __favCounted(name, n) { return (name || '收藏夹') + '（' + Number(n || 0) + '）'; }
function __renderFavModal() {
try {
var mask = document.getElementById('favModal');
if (!mask) return;
__favViewNormalize();
var title = mask.querySelector('#favTitle');
if (__favView.mode === 'subs') {
var subCur = window.__favSubGet(__favView.code || '');
if (title) title.textContent = __favCounted(subCur && subCur.name ? subCur.name : '订阅', subCur ? (subCur.items || []).length : 0);
} else {
var box = window.__favCurrentBox();
if (title) title.textContent = __favCounted(box ? box.name : '收藏夹', box ? (box.items || []).length : 0);
}
__renderFavChips();
__renderFavGrid();
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favShareLink(code) { return window.location.origin + '/s/' + encodeURIComponent(code); }
function __favPostShareLegacy(box, cb) {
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
function __favPostShare(box, cb) {
try {
if (!box || !(box.items || []).length) { cb && cb(null); return; }
var body = { boxId: box.id };
if (box.shareCode) body.code = box.shareCode;
__dedupFetch('/api/fav/space/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) })
.then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
.then(function (res) {
var j = res && res.body;
if (res && res.status === 200 && j && j.ok && j.code) { cb && cb(j.code); return; }
__favPostShareLegacy(box, cb);
})
.catch(function () { __favPostShareLegacy(box, cb); });
} catch (e) { if (window.__silent) window.__silent(e); cb && cb(null); }
}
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
try { window.__closers = window.__closers || {}; window.__closers.favQrModal = function () { __closeFavQrModal(); }; } catch (eCl2) { if (window.__silent) window.__silent(eCl2); }
return m;
}
function __closeFavQrModal() { var m = document.getElementById('favQrModal'); if (m) m.classList.remove('open'); }
function __favQrShow(link) {
try {
var m = __ensureFavQrModal();
var wrap = m.querySelector('#favQrWrap');
m.classList.add('open');
if (!window.__genQrPng) { if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败</div>'; return; }
var size = Math.min(300, Math.max(180, Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.5)));
var __ck = size + '|' + link;
var __hitQr = __qrCache[__ck];
if (__hitQr) { if (wrap) wrap.innerHTML = '<img class="fav-qr-img" alt="收藏二维码" data-fav-link="' + __favEsc(link) + '" src="' + __hitQr + '">'; return; }
if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成中</div>';
window.__genQrPng(link, size, function (dataUrl) {
if (!dataUrl) { if (wrap) wrap.innerHTML = '<div class="fav-qr-loading">二维码生成失败，请重试</div>'; return; }
__qrCache[__ck] = dataUrl;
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
try { window.__favQrCurrent = __favQrCurrent; } catch (eW) { if (window.__silent) window.__silent(eW); }
function __favFetchSnapshots(ids, done) {
var need = (ids || []).slice();
var out = [];
var i = 0;
function next() {
if (i >= need.length) { done && done(out); return; }
var id = need[i++];
__dedupFetch('/api/products?id=' + encodeURIComponent(id), { credentials: 'include' })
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
__dedupFetch('/api/fav/share?code=' + encodeURIComponent(sub.code), { credentials: 'include' })
.then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
.then(function (res) {
if (!(res && res.status === 200 && res.body && res.body.ok && Array.isArray(res.body.ids))) { cb && cb(); return; }
var serverIds = res.body.ids.map(Number).filter(Number);
var serverName = String(res.body.name || sub.name || '订阅').slice(0, 12);
var localById = {};
(sub.items || []).forEach(function (it) { localById[String(it.id)] = it; });
var added = [];
serverIds.forEach(function (id) { if (!localById[String(id)]) added.push(id); });
var __sNow = Date.now();
var items = serverIds.map(function (id) {
var had = localById[String(id)];
return had ? __favNormItem(had) : { id: id, at: __sNow };
}).filter(Boolean);
window.__favSubUpdate(sub.code, { name: serverName, items: items, lastSync: Date.now(), hasNew: added.length ? true : sub.hasNew });
if (added.length) { __favNewMap[sub.code] = {}; added.forEach(function (id) { __favNewMap[sub.code][String(id)] = 1; }); }
cb && cb();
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
function __favShareRenderBar(n) {
try {
var old = document.getElementById('favShareBar');
if (old && old.parentNode) old.parentNode.removeChild(old);
var bar = document.createElement('div');
bar.id = 'favShareBar';
bar.className = 'fav-share-bar';
bar.setAttribute('role', 'status');
var namePart = window.__favShareName ? ('【' + __favEsc(window.__favShareName) + '】') : '';
bar.innerHTML = '<span class="fav-share-bar-text">' + namePart + '分享的收藏 · ' + Number(n || 0) + '</span>'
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
if (window.__favSubGet(code)) { __favShareUnsubscribe(code); return; }
if (__favShareSubPending) return;
__favSubscribeByCode(code, window.__favShareName, window.__favShareIds);
});
__favShareSyncSubBtn();
} catch (e) { if (window.__silent) window.__silent(e); }
}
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
function __favShareUnsubscribe(code) {
var c = String(code || '').toUpperCase();
if (!c) return;
var sub = window.__favSubGet(c);
var nm = (sub && sub.name) ? sub.name : String(window.__favShareName || '订阅').slice(0, 12);
var ok = window.__favSubRemove(c);
__favShareSyncSubBtn();
try { if (document.getElementById('favChips')) __renderFavChips(); } catch (eC) { if (window.__silent) window.__silent(eC); }
if (window.showToast) window.showToast(ok ? ('已取消订阅【' + nm + '】') : '取消订阅失败', ok ? 'info' : 'error');
}
function __favSubscribeByCode(code, name, ids) {
if (!code || !ids || !ids.length) return;
var btn = document.getElementById('favShareSubBtn');
__favShareSubPending = true;
if (btn) { if (btn.classList) btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true'); }
var __subNow = Date.now();
var snaps = (ids || []).map(Number).filter(Number).map(function (id) { return { id: id, at: __subNow }; });
(function (snaps) {
__favShareSubPending = false;
var nm = String(name || '订阅').slice(0, 12);
var r = window.__favSubAdd({ code: code, name: nm, items: snaps });
__favShareSyncSubBtn();
try { if (document.getElementById('favChips')) __renderFavChips(); } catch (eC) { if (window.__silent) window.__silent(eC); }
if (r.ok) { if (window.showToast) window.showToast('已订阅【' + nm + '】', 'success'); }
else { if (window.showToast) window.showToast(r.msg || '订阅失败', r.dup ? 'info' : 'error'); }
})(snaps);
}
function __favShareFetchMissing() {
var ids = window.__favShareIds || [];
var have = {};
(DATA.products || []).forEach(function (p) { have[Number(p.id)] = 1; });
var missing = ids.filter(function (id) { return !have[Number(id)]; });
if (!missing.length) return Promise.resolve();
var tasks = missing.slice(0, __FAV_MAX).map(function (id) {
return __dedupFetch('/api/products?id=' + encodeURIComponent(id), { credentials: 'include' })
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
function __favLandingDetect() {
try {
var p = window.location.pathname || '';
var m = /^\/s\/([A-Za-z0-9]{6,12})\/?$/.exec(p);
if (m) return { code: m[1].toUpperCase(), legacy: false };
var sp = new URLSearchParams(window.location.search);
var qc = sp.get('favcode');
if (qc) return { code: String(qc).toUpperCase(), legacy: false };
var q = sp.get('fav');
if (q) return { code: '', fav: q, legacy: true };
} catch (e) { if (window.__silent) window.__silent(e); }
return null;
}
function __hideNormalGrid() {
try { window.__favLandingActive = true; } catch (e) {}
}
function __favLandingLive(id) {
try {
var pool = (DATA && DATA.products) || [];
for (var i = 0; i < pool.length; i++) { if (pool[i] && Number(pool[i].id) === Number(id)) return pool[i]; }
} catch (e) {}
return null;
}
function __favLandingClose() {
try {
var el = document.getElementById('favLanding');
window.__favLandingMeta = null;
if (el) {
try { el.classList.remove('open'); } catch (eC0) {}
try { if (el.parentNode) el.parentNode.removeChild(el); } catch (eC1) {}
}
try { if (window.lockBodyScroll) window.lockBodyScroll(false); } catch (eC2) {}
try { if (window.syncBodyLock) window.syncBodyLock(); } catch (eC3) {}
try { window.__favLandingActive = false; } catch (eC4) {}
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favLandingEnsure() {
var el = document.getElementById('favLanding');
if (el) return el;
el = document.createElement('div');
el.id = 'favLanding';
el.className = 'modal-mask fav-land-mask open';
el.setAttribute('role', 'dialog');
el.setAttribute('aria-modal', 'true');
el.setAttribute('aria-labelledby', 'favLandTitle');
el.innerHTML = '<div class="modal-box fav-box">'
+ '<div class="modal-content fav-content">'
+ '<div class="modal-title-row fav-title-row">'
+ '<div class="modal-title" id="favLandTitle">分享的收藏</div>'
+ '<div class="fav-topkeys"><button type="button" class="modal-close-x" id="favLandCloseX" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button></div>'
+ '</div>'
+ '<div id="favLandingBody"></div>'
+ '</div></div>';
document.body.appendChild(el);
var cx = el.querySelector('#favLandCloseX');
if (cx) cx.addEventListener('click', function (ev) { ev.preventDefault(); __favLandingClose(); });
el.addEventListener('click', function (ev) { if (ev.target === el) { ev.preventDefault(); __favLandingClose(); } });
try { if (window.__modalKit) window.__modalKit.register(el, { discard: __favLandingClose, stash: __favLandingClose }); } catch (eK) { if (window.__silent) window.__silent(eK); }
try { if (window.lockBodyScroll) window.lockBodyScroll(true); } catch (eL) { if (window.__silent) window.__silent(eL); }
return el;
}
function __favLandingSetState(kind, msg) {
try {
var el = __favLandingEnsure();
var t = el.querySelector('#favLandTitle'); if (t) t.textContent = '分享的收藏';
var body = el.querySelector('#favLandingBody');
if (!body) return;
body.innerHTML = '<div class="fav-land-state fav-land-' + kind + '">'
+ '<div class="fav-land-msg">' + __favEsc(msg || '') + '</div>'
+ (kind === 'error' ? '<button type="button" class="fav-land-retry" id="favLandRetry">重试</button>' : '')
+ '</div>';
var r = document.getElementById('favLandRetry');
if (r) r.addEventListener('click', function () { __favLandingInit(); });
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favLandingRenderCards(items, meta) {
var grid = document.getElementById('favLandingGrid');
if (!grid) return;
grid.textContent = '';
var __lSize = Number(window.LIST_PAGE_SIZE) || 20;
var __lAll = (items || []).filter(function (x) { return x && Number(x.id); });
var __lTotal = __lAll.length;
var __lPages = Math.max(1, Math.ceil(__lTotal / __lSize));
if (window.__favLandPage > __lPages) window.__favLandPage = __lPages;
if (!(window.__favLandPage >= 1)) window.__favLandPage = 1;
var __lFrom = (window.__favLandPage - 1) * __lSize;
var __lPage = __lAll.slice(__lFrom, __lFrom + __lSize);
__lPage.forEach(function (it) {
if (!it) return;
var id = Number(it.id) || 0;
if (!id) return;
var live = __favLandingLive(id);
var data = live || it;
if (!live && !((DATA && DATA.products) || []).length) __favLiveMiss = true;
var __hasSnap = !!(it && (it.title || it.price || it.img));
var __offline = !live && !__hasSnap;
var shell = buildProductCard(data, __offline);
shell.classList.add('fav-slot');
if (__offline) {
shell.classList.add('is-offline');
var tag = document.createElement('div');
tag.className = 'fav-offline-tag';
tag.textContent = '该资源已下架';
shell.appendChild(tag);
}
grid.appendChild(shell);
});
var __lpEl = document.getElementById('favLandPager');
if (__lpEl && window.buildUniPager) {
try {
window.buildUniPager(__lpEl, {
page: window.__favLandPage,
totalPages: __lPages,
total: __lTotal,
unit: '条',
onPage: function (p) { window.__favLandPage = p; __favLandingRenderCards(items, meta); }
});
} catch (eLp) { if (window.__silent) window.__silent(eLp); }
}
}
function __favLandingBar(meta) {
try {
var bar = document.getElementById('favLandingBar');
if (!bar) return;
bar.textContent = '';
var code = String(meta.code || '').toUpperCase();
var isOwner = (meta.isOwner === true) || (code && window.__favBoxes().some(function (b) { return String(b.shareCode || '').toUpperCase() === code; }));
if (isOwner) {
var mb = document.createElement('button');
mb.type = 'button'; mb.className = 'fav-land-btn fav-land-manage'; mb.id = 'favLandManage'; mb.textContent = '管理';
mb.addEventListener('click', function () {
try { if (window.openFavModal) window.openFavModal(); } catch (e) {}
try { if (meta.boxId && window.__favSetCurrentBoxId && window.__favSetCurrentBoxId(meta.boxId)) { if (window.__renderFavModal) window.__renderFavModal(); } } catch (e) {}
});
bar.appendChild(mb);
return;
}
var favBtn = document.createElement('button');
favBtn.type = 'button'; favBtn.className = 'fav-land-btn fav-land-fav'; favBtn.id = 'favLandFav'; favBtn.textContent = '收藏';
bar.appendChild(favBtn);
var subBtn = null;
if (code) {
subBtn = document.createElement('button');
subBtn.type = 'button'; subBtn.className = 'fav-land-btn fav-land-sub'; subBtn.id = 'favLandSub'; subBtn.textContent = '订阅';
bar.appendChild(subBtn);
}
var favDone = false;
function paintFav() { favBtn.textContent = favDone ? '已收藏' : '收藏'; if (favBtn.classList) favBtn.classList.toggle('is-on', favDone); }
function paintSub() { var on = code && !!window.__favSubGet(code); if (subBtn) { subBtn.textContent = on ? '已订阅' : '订阅'; if (subBtn.classList) subBtn.classList.toggle('is-on', on); } }
paintFav(); paintSub();
favBtn.addEventListener('click', function () {
if (favDone) { if (window.showToast) window.showToast('已收藏', 'info'); return; }
try {
var nm = String(meta.name || '收藏夹').slice(0, 12);
var st = window.__favStore();
var box = (st.boxes || []).filter(function (b) { return b.name === nm; })[0];
if (!box) { var nid = window.__favAddBox(nm); box = nid ? window.__favBoxById(nid) : null; }
if (!box) { if (window.showToast) window.showToast('收藏失败', 'error'); return; }
var byId = {};
(box.items || []).forEach(function (it) { byId[String(it.id)] = 1; });
(meta.items || []).forEach(function (it) {
var k = String(it.id);
if (byId[k]) return;
var ni = __favNormItem(it);
if (ni) { box.items.push(ni); byId[k] = 1; }
});
__favPersist();
try { window.__favSetCurrentBoxId(box.id); } catch (e) {}
try { if (window.__favUpdateEntry) window.__favUpdateEntry(); } catch (e) {}
try { var set = __favIds(); var nodes = document.querySelectorAll('[data-fav-id]'); for (var i = 0; i < nodes.length; i++) __favPaint(nodes[i], !!set[String(nodes[i].getAttribute('data-fav-id'))]); } catch (e) {}
favDone = true; paintFav();
if (window.showToast) window.showToast('已收藏', 'success');
} catch (e) { if (window.__silent) window.__silent(e); }
});
if (subBtn) subBtn.addEventListener('click', function () {
var on = !!window.__favSubGet(code);
if (on) {
var doRemove = function () { window.__favSubRemove(code); paintSub(); if (window.showToast) window.showToast('已取消订阅', 'info'); };
if (window.__favConfirm) window.__favConfirm('取消订阅？', doRemove, '取消订阅');
else doRemove();
return;
}
try {
var snaps = (meta.items || []).map(function (it) { return __favNormItem(it); }).filter(Boolean);
var r = window.__favSubAdd({ code: code, name: String(meta.name || '订阅').slice(0, 12), items: snaps });
paintSub();
if (r && r.ok) { if (window.showToast) window.showToast('已订阅', 'success'); }
else if (window.showToast) { window.showToast((r && r.msg) || '订阅失败', (r && r.dup) ? 'info' : 'error'); }
} catch (e) { if (window.__silent) window.__silent(e); }
});
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favLandingShow(meta) {
try { window.__favLandingMeta = meta; } catch (eM) {}
try {
var el = __favLandingEnsure();
if (window.__favLandKey !== String(meta.code || '')) { window.__favLandKey = String(meta.code || ''); window.__favLandPage = 1; }
if (!(window.__favLandPage >= 1)) window.__favLandPage = 1;
var t = el.querySelector('#favLandTitle');
var n = (meta.items && meta.items.length) || 0;
if (t) t.textContent = __favCounted(meta.name || '收藏夹', n);
var body = el.querySelector('#favLandingBody');
if (!body) return;
if (!n) {
body.innerHTML = '<div class="fav-land-state"><div class="fav-land-msg">该收藏夹暂无内容</div></div>';
return;
}
body.innerHTML = '<div class="fav-grid fav-land-grid" id="favLandingGrid"></div>'
+ '<div class="uni-pager fav-pager" id="favLandPager"></div>'
+ '<div class="fav-land-bar" id="favLandingBar"></div>';
__favLandingRenderCards(meta.items, meta);
__favLandingBar(meta);
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favLandingFetchLegacy(ids, meta) {
try {
var all = (ids || []).slice();
var need = all.filter(function (id) { return !__favLandingLive(id); });
if (!need.length) return;
var done = 0;
need.forEach(function (id) {
__dedupFetch('/api/products?id=' + encodeURIComponent(id), { credentials: 'include' })
.then(function (r) { return r.ok ? r.json() : null; })
.then(function (res) {
var full = (res && res.ok && res.product) ? res.product : null;
if (full && !full.is_hidden && full.is_online !== 0 && full.is_online !== false && !__favLandingLive(id)) {
try { if (!DATA.products) DATA.products = []; DATA.products.push(full); } catch (e) {}
}
})
.catch(function () {})
.then(function () {
done++;
if (done >= need.length) {
var rebuilt = all.map(function (x) { var l = __favLandingLive(x); return l ? __favSnap(l) : null; }).filter(Boolean);
meta.items = rebuilt;
__favLandingShow(meta);
}
});
});
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __favLandingInit() {
var det = __favLandingDetect();
if (!det) return;
__hideNormalGrid();
__favLandingSetState('loading', '加载中');
if (det.code) {
__dedupFetch('/api/fav/share?code=' + encodeURIComponent(det.code), { credentials: 'include' })
.then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
.then(function (res) {
var j = res && res.body;
if (res && res.status === 200 && j && j.ok) {
var src = j.source || ((j.items && j.items.length) ? 'space' : 'legacy');
var name = j.name || '收藏夹';
var code = String(j.code || det.code || '').toUpperCase();
var isOwner = !!j.isOwner;
var boxId = j.boxId || '';
var items;
if (src === 'space') {
items = (j.items || []).slice();
} else {
var ids = (j.ids || []).map(Number).filter(Number);
items = ids.map(function (id) { var live = __favLandingLive(id); return live ? __favSnap(live) : { id: id, title: '', price: 0, cid: 0, img: '', at: Date.now() }; });
}
var meta = { name: name, items: items, code: code, isOwner: isOwner, boxId: boxId };
__favLandingShow(meta);
if (src !== 'space') {
var ids2 = (j.ids || []).map(Number).filter(Number);
__favLandingFetchLegacy(ids2, meta);
}
} else {
__favLandingSetState('error', '分享已失效');
}
})
.catch(function () { __favLandingSetState('error', '网络异常，请重试'); });
return;
}
var ids = __b62DecodeIds(det.fav);
if (!ids || !ids.length) { __favLandingSetState('error', '分享已失效'); return; }
var items = ids.map(function (id) { var live = __favLandingLive(id); return live ? __favSnap(live) : { id: id, title: '', price: 0, cid: 0, img: '', at: Date.now() }; });
var meta = { name: '收藏夹', items: items, code: '', isOwner: false, boxId: '' };
__favLandingShow(meta);
__favLandingFetchLegacy(ids, meta);
}
function __favShareInit() {
try {
var det = __favLandingDetect();
if (det) { window.__favLandingActive = true; __favLandingInit(); return; }
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__favAfterToggle = function () {
try {
__favUpdateEntry();
var mask = document.getElementById('favModal');
if (mask && mask.classList.contains('open')) __renderFavModal();
} catch (e) { if (window.__silent) window.__silent(e); }
};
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
if (on === null) return;
if (on === true) track(p.id, 'favorite');
if (window.showToast) window.showToast(on ? '已收藏，可在资源页顶部【收藏】里查看' : '已取消收藏', on ? 'success' : 'info');
if (window.__favAfterToggle) window.__favAfterToggle();
});
box.appendChild(b);
return b;
} catch (e) { if (window.__silent) window.__silent(e); return null; }
}
function openModal(p) {
try { if (p && p.id) sessionStorage.setItem('wnzyq_shop_detail', JSON.stringify({ pid: p.id })); } catch (eSD) {}
if (p && !('detail' in p)) {
var __pid = p.id;
p.detail = '';
openModal(p);
__dedupFetch('/api/products?id=' + encodeURIComponent(__pid), { credentials: 'include' })
.then(function (r) { return r.ok ? r.json() : null; })
.then(function (res) {
var full = (res && res.ok && res.product) ? res.product : null;
if (!full) return;
(DATA.products || []).forEach(function (x, i) { if (x && x.id === full.id) DATA.products[i] = full; });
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
im.decoding = 'async'; im.alt = '资源详情图'; im.style.cursor = 'zoom-in';
im.loading = 'lazy';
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
currentProduct = p;
try { if (window.__ogDynamic) window.__ogDynamic(p); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (!window.__pvMode) __pushRecent(p.id); } catch (e) { if (window.__silent) window.__silent(e); }
try { __renderRecent(); } catch (e) { if (window.__silent) window.__silent(e); }
currentVariant = null;
try { updateContactBtn(); } catch (eC) { if (window.__silent) window.__silent(eC); }
track(p.id, 'view');
try {
var _ids = window.__visibleIds || [];
var _mi = _ids.indexOf(Number(p.id));
window.__modalSeq = { ids: _ids, i: _mi };
var _mm = document.getElementById('modalMask');
} catch (e0) { if (window.__silent) window.__silent(e0); }
var _mdSkel = document.getElementById('modalSkeleton'); if (_mdSkel) _mdSkel.style.display = 'none';
var _covArr = __productCovers(p);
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
var _mainImg = _covArr[0] || p.img || '';
try { modalCover.alt = (p.title ? p.title + ' 封面图' : '资源封面图'); } catch (eAlt) {}
if (_covArr.length === 1) {
try {
if (_mainImg && modalCover.getAttribute('src') && modalCover.getAttribute('src') !== _mainImg) modalCover.removeAttribute('src');
} catch (eCs) { if (window.__silent) window.__silent(eCs); }
loadImg(modalCover, _mainImg);
modalCover.style.cursor = 'zoom-in';
modalCover.classList.remove('cover-enter'); void modalCover.offsetWidth; modalCover.classList.add('cover-enter');
modalCover.onclick = function () { if (_mainImg) window.openLightbox(_mainImg, { list: _covArr.slice(), from: modalCover }); };
}
modalTitle.textContent = p.title || '';
modalTitle.title = p.title || '';
try {
var __fbtn = __ensureModalFavBtn();
if (__fbtn) {
__fbtn.setAttribute('data-fav-id', String(p.id || 0));
__fbtn.setAttribute('data-fav-title', String(p.title || '').slice(0, 40));
__favPaint(__fbtn, window.__favHas(p.id));
}
} catch (eFb) { if (window.__silent) window.__silent(eFb); }
modalDesc.textContent = p.desc || '';
if (p.detail && p.detail.trim()) {
modalDetail.innerHTML = sanitizeHTML(p.detail);
bindQuoteCopyButtons(modalDetail);
bindMediaFail(modalDetail); bindLightbox(modalDetail);
bindFileCards(modalDetail);
modalDetail.style.display = 'block';
} else {
modalDetail.style.display = 'none';
}
modalMedia.innerHTML = '';
var images = p.detailImages || [];
var videos = p.detailVideos || [];
images.forEach(function (url) {
if (!url) return;
var im = document.createElement('img');
im.decoding = 'async';
im.alt = '资源详情图';
im.style.cursor = 'zoom-in';
im.loading = 'lazy';
im.className = 'm-loading';
im.onload = function () { this.classList.remove('m-loading'); this.style.opacity = '1'; };
im.onerror = function () { this.onerror = null; this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) this.classList.add('media-fail'); this.classList.remove('m-loading'); this.style.opacity = '1'; this.style.display = 'block'; };
im.src = url;
im.addEventListener('click', function () {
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
v.style.background = '#000';
v.style.cursor = 'zoom-in';
v.addEventListener('click', function () {
v.pause();
var srcs2 = Array.prototype.map.call(modalMedia.querySelectorAll('img, video'), function (x) { return x.currentSrc || x.src; });
window.openLightbox(url, { list: srcs2 });
});
if (window.mediaStable) window.mediaStable(v, true);
modalMedia.appendChild(v);
});
bindMediaFail(modalMedia);
var variants = (p.variants || []).slice().sort(function (a, b) {
return (a.sort || 0) - (b.sort || 0);
});
if (variants.length > 0) {
variantTabs.style.display = 'flex';
variantTabs.innerHTML = '';
var __draftIdx = 0;
if (__codeDraft && __codeDraft.pid === p.id) {
variants.forEach(function (v, di) { if (v.id === __codeDraft.vid) __draftIdx = di; });
}
variants.forEach(function (v, idx) {
var tab = document.createElement('div');
tab.className = 'variant-tab' + (idx === __draftIdx ? ' active' : '');
tab.textContent = v.name || '类型' + (idx + 1);
if (v.name) tab.title = v.name;
tab.addEventListener('click', function () {
if (__variantTransitioning) return;
__variantTransitioning = true;
currentVariant = v;
variantTabs.querySelectorAll('.variant-tab').forEach(function (t, i) {
t.classList.toggle('active', i === idx);
});
var __dir = 'sl-next';
variantTabs.querySelectorAll('.variant-tab').forEach(function (t, i) { if (t.classList.contains('active') && i !== idx) __dir = idx > i ? 'sl-next' : 'sl-prev'; });
setTimeout(function () {
renderVariantDetail();
updatePrice();
updateContactBtn();
initResourceCodeSection();
__tryRefillCode();
variantDetail.classList.remove('sl-next', 'sl-prev'); void variantDetail.offsetHeight;
variantDetail.classList.add(__dir);
modalPrice.classList.add('price-flash');
modalPrice.offsetHeight;
modalPrice.classList.remove('price-flash');
__variantTransitioning = false;
}, 100);
});
variantTabs.appendChild(tab);
});
currentVariant = variants[__draftIdx];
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
initResourceCodeSection();
__tryRefillCode();
modalMask.classList.add('open');
try {
__modalReturnFocus = document.activeElement;
var _mb = document.getElementById('modalBox');
if (_mb) { if (!_mb.hasAttribute('tabindex')) _mb.setAttribute('tabindex', '-1'); _mb.focus({ preventScroll: true }); }
} catch (eF) { if (window.__silent) window.__silent(eF); }
if (window.__modalScroll) __modalScroll.open(modalMask, p.id);
setBodyLock(true);
}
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
var UNLOCK_CACHE_TTL = 24 * 60 * 60 * 1000;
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
localStorage.setItem(__unlockCacheKey(pid, vid), JSON.stringify({ t: Date.now(), h: 1 }));
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __readUnlockCache(pid, vid) {
try {
var raw = localStorage.getItem(__unlockCacheKey(pid, vid));
if (!raw) return null;
var d = JSON.parse(raw);
if (!d || (!d.h && !d.c)) {
try { localStorage.removeItem(__unlockCacheKey(pid, vid)); } catch (e) { if (window.__silent) window.__silent(e); }
return null;
}
var t0 = Number(d.t) || 0;
if (isFinite(UNLOCK_CACHE_TTL) && (Date.now() - t0) > UNLOCK_CACHE_TTL) {
try { localStorage.removeItem(__unlockCacheKey(pid, vid)); } catch (e) { if (window.__silent) window.__silent(e); }
return null;
}
if (d.c) {
try { localStorage.setItem(__unlockCacheKey(pid, vid), JSON.stringify({ t: t0 || Date.now(), h: 1 })); } catch (e) { if (window.__silent) window.__silent(e); }
}
return true;
} catch (e) { return null; }
}
(function () {
try {
var del = [];
for (var i = 0; i < localStorage.length; i++) {
var k = localStorage.key(i);
if (k && k.indexOf('wnzyq_unlock_') === 0) del.push(k);
}
for (var j = 0; j < del.length; j++) {
try {
var d = JSON.parse(localStorage.getItem(del[j]) || 'null');
if (d && d.c) localStorage.setItem(del[j], JSON.stringify({ t: Number(d.t) || Date.now(), h: 1 }));
} catch (e1) {}
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
})();
function __unlockStatusMsg(status) {
var s = Number(status) || 0;
if (s === 429) return '操作太频繁，请稍后再试';
if (s === 400) return '请求有误，请关闭后重试';
if (s >= 500) return '服务暂时不可用，请稍后再试';
return '解锁失败，请稍后重试';
}
function __unlockReadBody(r) {
if (!r || typeof r.text !== 'function') return Promise.resolve({ ok: false, msg: '解锁失败，请稍后重试' });
return r.text().then(function (t) {
var j = null;
try { j = t ? JSON.parse(t) : null; } catch (eJ) { j = null; }
if (j && typeof j === 'object') return j;
return { ok: false, msg: __unlockStatusMsg(r.status) };
}).catch(function () { return { ok: false, msg: '解锁失败，请稍后重试' }; });
}
var unlockBusy = false;
function requestResourceUnlock(code, deferMs) {
if (!currentProduct || !currentVariant || unlockBusy) return Promise.resolve(null);
var pid = currentProduct.id, vid = currentVariant.id;
unlockBusy = true;
return Promise.race([
__dedupFetch('/api/unlock', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ productId: pid, variantId: vid, code: code || '' })
}).then(function (r) { return __unlockReadBody(r); }),
new Promise(function (_, reject) {
setTimeout(function () { reject(new Error('timeout')); }, 10000) ;
})
]).then(function (res) {
unlockBusy = false;
if (!currentProduct || !currentVariant || currentProduct.id !== pid || currentVariant.id !== vid) return null;
if (res && res.ok && res.content) {
__saveUnlockCache(pid, vid, res.content);
var resourceContent = document.getElementById('resourceContent');
if (resourceContent && resourceContent.style.display === 'none') {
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
return res;
}).catch(function (err) {
unlockBusy = false;
if (err && err.message === 'timeout') return { ok: false, msg: window.T('netFail') };
return { ok: false, msg: window.T('netFail') };
});
}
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
resourceSection.style.display = 'none';
return;
}
resourceSection.style.display = 'block';
__codeErrClear();
resourceContent.style.display = 'none';
resourceContent.innerHTML = '';
var _cached = (currentProduct && currentVariant) ? __readUnlockCache(currentProduct.id, currentVariant.id) : null;
if (hasCode) {
resourceTitle.textContent = '获取专属内容';
resourceInputRow.style.display = 'flex';
resourceDirectRow.style.display = 'none';
if (document.getElementById('resourceCodeHint')) document.getElementById('resourceCodeHint').style.display = 'block';
resourceInput.value = '';
if (_cached) resourceInput.placeholder = '本设备已解锁过，直接点解锁即可';
} else {
resourceTitle.textContent = '获取专属内容';
resourceInputRow.style.display = 'none';
resourceDirectRow.style.display = 'block';
if (document.getElementById('resourceCodeHint')) document.getElementById('resourceCodeHint').style.display = 'none';
}
}
function unlockResourceContent(content, noTrack) {
var resourceContent = document.getElementById('resourceContent');
resourceContent.innerHTML = sanitizeHTML(content || '<p>专属内容</p>');
bindMediaFail(resourceContent); bindLightbox(resourceContent);
resourceContent.style.display = 'block';
resourceContent.style.animation = 'none';
void resourceContent.offsetWidth;
resourceContent.style.animation = '';
if (!noTrack) {
var variantId = currentVariant ? currentVariant.id : 0;
track(currentProduct.id, 'resource_unlock', {variant_id: variantId});
}
}
function renderVariantDetail() {
if (!currentVariant) { variantDetail.style.display = 'none'; return; }
variantDetail.innerHTML = '';
var hasContent = false;
var header = document.createElement('div');
header.className = 'variant-header';
var vName = document.createElement('span');
vName.className = 'variant-name';
vName.textContent = (currentVariant.title && String(currentVariant.title).trim()) || currentVariant.name || '';
header.appendChild(vName);
var vPriceText = __priceText(currentVariant.price);
if (vPriceText) {
var vp = document.createElement('span');
vp.className = 'variant-price';
vp.setAttribute('data-contrast-skip', 'brand-orange');
vp.textContent = vPriceText;
header.appendChild(vp);
}
variantDetail.appendChild(header);
hasContent = true;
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
im.decoding = 'async';
im.onerror = function () {
this.onerror = null;
this.src = window.WN_MEDIA_FALLBACK; if (this && this.classList) this.classList.add('media-fail'); this.style.display = 'block';
};
im.src = currentVariant.img;
if (window.mediaStable) window.mediaStable(im);
im.alt = '资源详情图';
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
variantDetail.style.animation = 'fadeInUp var(--dur-switch) var(--ease-out, ease)';
}
}
function updatePrice() {
var price = 0;
var __hide = false;
if (currentVariant) {
price = Number(currentVariant.price) || 0;
} else {
var variantCount = (currentProduct && currentProduct.variants) ? currentProduct.variants.length : 0;
if (variantCount === 0 && currentProduct) {
price = Number(currentProduct.price) || 0;
} else {
__hide = true;
}
}
var text = __hide ? '' : __priceText(price);
if (text) {
modalPrice.textContent = text;
modalPrice.style.display = '';
} else {
modalPrice.textContent = '';
modalPrice.style.display = 'none';
}
}
function prodContactMeta() {
var p = currentProduct || {};
var on = Number(p.contactCustom) === 1;
return {
on: on,
title: String(p.contactTitle || '').trim() || '咨询客服',
sub: String(p.contactSub || '').trim(),
btn: String(p.contactBtn || '').trim() || '咨询客服'
};
}
function updateContactBtn() {
var _custom = !!(currentProduct && Number(currentProduct.contactCustom) === 1);
var url = '';
if (currentVariant && currentVariant.contactUrl) url = currentVariant.contactUrl;
else if (_custom) url = String((currentProduct && currentProduct.contactUrl) || '');
else url = resolveGlobalContact();
var _qrOwn = String((currentProduct && currentProduct.contactQr) || '');
var _qrNow = _custom ? _qrOwn : (window.__kefuQrSrc() || '');
if (url) {
btnContact.style.removeProperty('display');
btnContact.onclick = function () {
track(currentProduct ? currentProduct.id : null, 'contact');
var _cm = prodContactMeta();
if (_cm.on) {
var _pq = String((currentProduct && currentProduct.contactQr) || '');
if (window.openContactModal) { window.openContactModal(url, _pq, _cm.sub, _cm.btn, { title: _cm.title, green: true }); }
else { window.openContactFallback(url, { green: true }); }
} else {
var _qr = __kefuQrArg();
if (window.openContactModal) { window.openContactModal(url, _qr, null, resolveGlobalContactBtn(), { green: true }); } else { window.openContactFallback(url, { green: true }); }
}
};
} else if (_qrNow) {
btnContact.style.removeProperty('display');
btnContact.onclick = function () {
track(currentProduct ? currentProduct.id : null, 'contact');
var _cm2 = prodContactMeta();
var _qr2 = _cm2.on ? String((currentProduct && currentProduct.contactQr) || '')
: (window.__kefuQrSrc() || '');
if (window.openContactModal) {
if (_cm2.on) window.openContactModal('', _qr2, _cm2.sub, '', { title: _cm2.title, green: true });
else window.openContactModal('', _qr2, null, '', { green: true });
} else showToast('暂未设置客服链接', 'info');
};
} else {
btnContact.style.setProperty('display', 'none', 'important');
btnContact.onclick = null;
}
var __bfG = btnContact.closest && btnContact.closest('.btn-fit-group, .batch-group');
if (__bfG) __bfG.__bfKey = null;
try { if (window.__btnFit) window.__btnFit(); } catch (eBF) {}
}
var __codeDraft = null;
function __tryRefillCode() {
if (!__codeDraft || !currentProduct || __codeDraft.pid !== currentProduct.id) return;
var vid = currentVariant ? currentVariant.id : null;
if (__codeDraft.vid !== vid) return;
var ri = document.getElementById('resourceCodeInput');
if (ri && __codeDraft.code) ri.value = __codeDraft.code;
}
function closeModalStash() {
try {
var ri = document.getElementById('resourceCodeInput');
if (ri && ri.value && currentProduct) __codeDraft = { pid: currentProduct.id, vid: currentVariant ? currentVariant.id : null, code: ri.value };
else __codeDraft = null;
} catch (e) { if (window.__silent) window.__silent(e); }
closeModal();
}
function closeModalDiscard() { __codeDraft = null; closeModal(); }
try {
window.__closers = window.__closers || {};
window.__closers.modalMask = function () { if (window.__draftKeep) closeModalStash(); else closeModalDiscard(); };
} catch (eCl3) { if (window.__silent) window.__silent(eCl3); }
window.__modalGo = function (d) {
var s = window.__modalSeq; if (!s || !s.ids.length) return;
var ni = s.i + d;
if (ni < 0 || ni >= s.ids.length) return;
var np = (DATA.products || []).find(function (x) { return Number(x.id) === Number(s.ids[ni]); });
if (np) {
s.i = ni;
var _mb = document.getElementById('modalBox');
if (_mb) { _mb.classList.remove('modal-swap', 'sl-next', 'sl-prev'); void _mb.offsetWidth; _mb.classList.add(d < 0 ? 'sl-prev' : 'sl-next'); }
openModal(np);
}
};
(function () {
var _mm = document.getElementById('modalMask');
if (_mm) window.__bindSwipeSwitch(_mm, function (d) { window.__modalGo(d); });
})();
window.__catSeqTarget = function (d) {
var cats = (DATA.categories || []).filter(function (c) { return Number(c.id) > 0 && (!c.parent_id || Number(c.parent_id) === 0); });
var tops = cats.slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
var seq = [{ type: 'all' }];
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
if (ni < 0 || ni >= seq.length) return null;
var tgt = seq[ni];
var _nameOf = function (id) { var c = (DATA.categories || []).find(function (x) { return Number(x.id) === Number(id); }); return c ? (c.name || '') : ''; };
return { type: tgt.type, id: tgt.id, parent: tgt.parent, name: tgt.type === 'all' ? '全部' : (tgt.type === 'sub' ? (_nameOf(tgt.parent) + '・' + _nameOf(tgt.id)) : _nameOf(tgt.id)) };
};
window.__swipeCatGo = function (d) {
var tgt = window.__catSeqTarget(d);
if (!tgt) return;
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
currentCat = Number(tgt.parent);
currentSubCat = Number(tgt.id);
currentPage = 1;
try { localStorage.setItem('wnzyq_shop_category', String(currentCat)); } catch (e) { if (window.__silent) window.__silent(e); }
__syncShopUrl();
renderCategories();
renderSubCategories();
__fadeRenderProducts();
}
};
window.__peekCat = function (cid, subCid) {
var key = __cacheKey(1, cid, subCid, '');
if (__pageCache[key] && __pageCache[key].products) return Promise.resolve(__pageCache[key].products);
if (__pageCacheLoading[key]) return __pageCacheLoading[key].then(function () { return (__pageCache[key] && __pageCache[key].products) || []; }).catch(function () { return []; });
var qs = '/api/products?page=1&page_size=' + PAGE_SIZE + '&brief=1';
if (cid > 0) qs += '&cid=' + cid;
if (subCid > 0) qs += '&sub_cid=' + subCid;
return __dedupFetch(qs).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
var list = (res && res.list) || [];
if (res && res.ok) {
__pageCache[key] = { products: list, categories: DATA.categories, total: res.total || list.length, totalPages: res.total_pages || Math.max(1, Math.ceil(list.length / PAGE_SIZE)), page: 1, _backendPaged: true,
announcement: DATA.announcement, announcementMode: DATA.announcementMode, announcements: DATA.announcements, shopName: DATA.shopName, _globalContact: window._globalContact, _contactBtn: window.__contactBtn, _contactSub: window.__contactSub, _changed: false, _wasSkel: false };
}
return list;
}).catch(function () { return []; });
};
try {
var _ta = document.getElementById('topAnn'); var _am = document.getElementById('annModal');
try {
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
if (!a) return true;
if (window.__annReadList().indexOf(window.__annFp(a)) >= 0) return true;
if (window.__annReadList().length) return false;
var idS = String(id);
try { if ((JSON.parse(localStorage.getItem('wnzyq_ann_read') || '[]') || []).indexOf(idS) >= 0) return false; } catch (e0) {}
var seen = parseInt(localStorage.getItem('wnzyq_ann_seen') || '0', 10) || 0;
var v = parseInt(idS) || 0;
return seen > 0 && v > 0 && v <= seen;
};
window.__annMarkRead = function (id, silent) {
if (window.__pvMode) return;
try {
var a = window.__annById(id); if (!a) return;
var fp = window.__annFp(a); var rl = window.__annReadList();
if (rl.indexOf(fp) < 0) { rl.push(fp); if (rl.length > 200) rl = rl.slice(-200); localStorage.setItem(ANN_READ_KEY, JSON.stringify(rl)); }
} catch (e0) { if (window.__silent) window.__silent(e0); }
try { var num = parseInt(id) || 0; if (!silent && num > 0 && typeof track === 'function' && usingRemote) track(num, 'ann_read'); } catch (e1) { if (window.__silent) window.__silent(e1); }
if (window.__annUnread) window.__annUnread();
};
window.__annMarkAllRead = function () {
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
document.querySelectorAll('#annTabs .ann-tab').forEach(function (t) {
var id = t.dataset && t.dataset.annId; var d = t.querySelector('.dot-badge');
if (d && id) d.hidden = window.__annIsRead(id);
});
var tt = document.getElementById('annTitleTab');
if (tt) { var tid = tt.dataset.annId; var td = tt.querySelector('.dot-badge'); if (td && tid) td.hidden = window.__annIsRead(tid); }
};
try {
window.addEventListener('storage', function (e) {
if (!e || !e.key) return;
if (e.key === 'wnzyq_ann_read3' || e.key === 'wnzyq_ann_read' || e.key === 'wnzyq_ann_seen') {
try { if (window.__annUnread) window.__annUnread(); } catch (eU) { if (window.__silent) window.__silent(eU); }
}
});
} catch (eS) { if (window.__silent) window.__silent(eS); }
} catch (e5) { if (window.__silent) window.__silent(e5); }
if (_ta && _am && window.MutationObserver) new MutationObserver(function () { _ta.classList.toggle('active', _am.classList.contains('open')); }).observe(_am, { attributes: true, attributeFilter: ['class'] });
} catch (e) { if (window.__silent) window.__silent(e); }
window.__fsCatLineUpdate = function (anim) {
var bar = document.querySelector('.category-bar');
if (!bar) return;
var act = bar.querySelector('.category-tag.active');
var line = window.__fsCatLine;
if (!line || !line.parentNode) { line = document.createElement('div'); line.className = 'cat-line'; bar.appendChild(line); window.__fsCatLine = line; }
if (!act) { line.style.opacity = '0'; return; }
line.style.transition = anim ? 'left var(--dur-switch) var(--ease-out, ease), width var(--dur-switch) var(--ease-out, ease)' : 'none';
line.style.left = act.offsetLeft + 'px';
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
panelB.className = 'product-grid'
+ (_curGrid && _curGrid.classList.contains('list-view') ? ' list-view' : '')
+ (_curGrid && _curGrid.classList.contains('grid-empty') ? ' grid-empty' : '');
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
if (_frag.children.length) panelB.replaceChildren(_frag);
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
var ob = document.querySelector('.ann-modal.open, .kf-mask.open, .share-mask.open, .cat-picker-panel.open');
return !(m && m.classList.contains('open')) && !window.__flipAnimating && !ob;
}
});
window.addEventListener('popstate', function(e) {
if (!e.state || !e.state.modal) { var m = document.getElementById('modalMask'); if (m && m.classList.contains('open')) closeModal(); }
});
function closeModal() {
try { sessionStorage.removeItem('wnzyq_shop_detail'); } catch (eSD) {} try { document.querySelectorAll('#modalBox video, #modalMedia video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
var _ccCar = document.getElementById('modalCarousel');
if (_ccCar && _ccCar.__ccPause) _ccCar.__ccPause();
modalMask.classList.remove('open');
setBodyLock(false);
try { if (__modalReturnFocus && __modalReturnFocus.focus) __modalReturnFocus.focus({ preventScroll: true }); } catch (eR) { if (window.__silent) window.__silent(eR); }
__modalReturnFocus = null;
currentProduct = null;
currentVariant = null;
var resourceInput = document.getElementById('resourceCodeInput');
if (resourceInput) resourceInput.value = '';
var resourceError = document.getElementById('resourceCodeError');
if (resourceError) __codeErrClear();
var resourceContent = document.getElementById('resourceContent');
if (resourceContent) { resourceContent.style.display = 'none'; resourceContent.innerHTML = ''; }
var resourceInputRow = document.getElementById('resourceCodeInputRow');
if (resourceInputRow) resourceInputRow.style.display = 'flex';
var resourceDirectRow = document.getElementById('resourceDirectRow');
if (resourceDirectRow) resourceDirectRow.style.display = 'none';
}
var modalBox = document.getElementById('modalBox');
var touchStartX = 0;
var touchStartY = 0;
var touchStartTime = 0;
if (modalBox) {
modalBox.addEventListener('touchstart', function (e) {
if (window.__flipAnimating) { touchStartX = 0; touchStartY = 0; touchStartTime = 0; return; }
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
if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 50 && deltaTime < 500) {
var tabs = document.querySelectorAll('.variant-tab');
if (tabs.length <= 1) return;
var activeIdx = 0;
tabs.forEach(function (t, i) { if (t.classList.contains('active')) activeIdx = i; });
if (deltaX < 0 && activeIdx < tabs.length - 1) {
tabs[activeIdx + 1].click();
} else if (deltaX > 0 && activeIdx > 0) {
tabs[activeIdx - 1].click();
}
}
}, { passive: true });
}
if (btnCloseModal) btnCloseModal.addEventListener('click', closeModalDiscard);
modalCloseX.addEventListener('click', closeModalDiscard);
modalMask.addEventListener('click', function (e) {
if (e.target === modalMask) closeModalStash();
});
modalShareX.addEventListener('click', function (e) {
e.stopPropagation();
if (!currentProduct || !currentProduct.id) { showToast('该资源暂不能分享', 'info'); return; }
if (window.__pvMode && Number(currentProduct.id) >= 900000001) {
showToast('资源没保存，不能分享', 'info');
return;
}
var url = window.__shopUrl ? window.__shopUrl(currentProduct.id) : (window.location.origin + window.location.pathname + '?pid=' + currentProduct.id);
if (window.showShareLinkModal) window.showShareLinkModal('分享资源链接', url, (currentProduct.title || '') + '，资源链接已复制');
else { if (window.__shareCopyText) { try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); } } showToast(window.T('copied'), 'success'); }
});
var resourceCodeBtn = document.getElementById('resourceCodeBtn');
try { if (window.__decorateBtn && resourceCodeBtn) window.__decorateBtn(resourceCodeBtn, 'key', 3); } catch (eIco1) { if (window.__silent) window.__silent(eIco1); }
var resourceCodeInput = document.getElementById('resourceCodeInput');
var resourceCodeError = document.getElementById('resourceCodeError');
var resourceContent = document.getElementById('resourceContent');
var resourceCodeInputRow = document.getElementById('resourceCodeInputRow');
function __codeErrShow(msg, focusBack) {
try {
if (!resourceCodeError) return;
resourceCodeError.textContent = '';
resourceCodeError.style.display = 'block';
resourceCodeError.textContent = String(msg == null ? '' : msg);
var __otp = document.getElementById('resourceCodeOtp');
if (resourceCodeInput) { resourceCodeInput.setAttribute('aria-invalid', 'true'); resourceCodeInput.setAttribute('aria-describedby', 'resourceCodeError'); }
if (__otp) { __otp.setAttribute('aria-invalid', 'true'); __otp.setAttribute('aria-describedby', 'resourceCodeError'); }
if (focusBack) {
var __cell = __otp ? __otp.querySelector('input') : null;
var __target = __cell || resourceCodeInput;
if (__target && __target.focus) { try { __target.focus({ preventScroll: true }); } catch (eF) { try { __target.focus(); } catch (eF2) {} } }
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
function __codeErrClear() {
try {
if (resourceCodeError) resourceCodeError.style.display = 'none';
var __otp2 = document.getElementById('resourceCodeOtp');
if (resourceCodeInput) { resourceCodeInput.removeAttribute('aria-invalid'); resourceCodeInput.removeAttribute('aria-describedby'); }
if (__otp2) { __otp2.removeAttribute('aria-invalid'); __otp2.removeAttribute('aria-describedby'); }
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__codeErrClear = __codeErrClear;
function verifyResourceCode() {
if (!currentProduct || !currentVariant) return;
if (!variantHasCode()) return;
var input = resourceCodeInput.value.trim();
if (!input) {
var _ck = __readUnlockCache(currentProduct.id, currentVariant.id);
if (!_ck) {
__codeErrShow('请输入资源码', true);
return;
}
}
var btn = document.getElementById('resourceCodeBtn');
if (window.__btnBusy) window.__btnBusy(btn);
requestResourceUnlock(input, 400).then(function (res) {
if (window.__btnIdle) window.__btnIdle(btn);
if (res === null) return;
if (res && res.ok && res.content) {
if (window.__haptic) window.__haptic();
if (window.showToast) window.showToast('解锁成功', 'success');
__codeErrClear();
} else {
var __codeMsg = (res && res.msg) || '资源码错误，请重试';
__codeErrShow(__codeMsg, true);
if (__codeMsg === (window.T ? window.T('netFail') : '网络没连上，稍后再试')) {
if (window.showToast) window.showToast(__codeMsg, 'error');
}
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
var __lastAutoCode = '';
var __autoCodeTimer = null;
resourceCodeInput.addEventListener('input', function () {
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
resourceCodeInput.addEventListener('focus', function () {
var input = this;
setTimeout(function () {
input.scrollIntoView({ behavior: 'smooth', block: 'center' });
}, 300);
});
var resourceDirectBtn = document.getElementById('resourceDirectBtn');
try { if (window.__decorateBtn && resourceDirectBtn) window.__decorateBtn(resourceDirectBtn, 'show', 3); } catch (eIco2) { if (window.__silent) window.__silent(eIco2); }
var resourceDirectRow = document.getElementById('resourceDirectRow');
if (resourceDirectBtn) {
resourceDirectBtn.addEventListener('click', function () {
var btn = this;
if (btn.disabled || (btn.classList && btn.classList.contains('is-busy'))) return;
if (window.__btnBusy) window.__btnBusy(btn);
requestResourceUnlock('', 400).then(function (res) {
if (window.__btnIdle) window.__btnIdle(btn);
if (res === null) return;
if (res && res.ok && res.content) {
if (window.showToast) window.showToast('已获取专属内容', 'success');
} else {
__codeErrShow((res && res.msg) || '获取失败', false);
}
});
});
}
var searchClear = document.getElementById('searchClear');
var searchTimer = null;
var __searchNow = function () {
try { var _snKw = String((searchInput && searchInput.value) || '').trim(); if (_snKw) localStorage.setItem('wnzyq_shop_search', _snKw); else localStorage.removeItem('wnzyq_shop_search'); } catch (eSn) { if (window.__silent) window.__silent(eSn); }
clearTimeout(searchTimer);
currentPage = 1;
__syncShopUrl();
__pageTurning = false;
__pendingSearchOpts = null;
__fadeRenderProducts();
};
searchInput.addEventListener('keydown', function (e) {
if (e.key === 'Enter') { e.preventDefault(); __searchNow(); }
});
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
try { if (self.value.trim()) localStorage.setItem('wnzyq_shop_search', self.value.trim()); else localStorage.removeItem('wnzyq_shop_search'); } catch (e) { if (window.__silent) window.__silent(e); }
__syncShopUrl();
__fadeRenderProducts(function () {
if (self.value.trim()) window.pushSearchHist('wnzyq_shop_search_hist', self.value);
});
}, 300);
});
searchClear.addEventListener('click', function () {
__clearSearchAndReload();
try { searchInput.focus({ preventScroll: true }); } catch (e1) { searchInput.focus(); }
});
(function () {
var __bindSH = function () { window.bindSearchHist(document.querySelector('.search-box'), searchInput, 'wnzyq_shop_search_hist'); };
if (window.bindSearchHist) __bindSH(); else window.addEventListener('load', __bindSH);
})();
(function () {
var __bindCP = function () {
if (!window.__cpPanel) return;
window.__cpPanel({
placeholder: '请输入资源名',
status: function () { return __allCmdState === 'ready' ? null : __allCmdState; },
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
document.addEventListener('keydown', function (e) {
var __anyOpen = document.querySelector('.modal-mask.open, .share-mask.open, .kf-mask.open, .lightbox.open');
if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
var t = e.target;
if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
if (__anyOpen) return;
if (window.matchMedia && !window.matchMedia('(pointer: fine)').matches) return;
e.preventDefault();
try { searchInput.focus({ preventScroll: true }); } catch (e1) { searchInput.focus(); }
} else if (e.key === 'Escape' && !__anyOpen) {
if (document.activeElement === searchInput) {
if (searchInput.value) {
__clearSearchAndReload();
} else searchInput.blur();
}
}
});
function showToast(msg, type) { window.uiToast(msg, type); }
window.showToast = showToast;
window.toast = showToast;
topContactBtn.addEventListener('click', function () {
var url = resolveGlobalContact();
var _qr = __kefuQrArg();
if (!url && !_qr) {
showToast('暂未设置客服链接', 'info');
return;
}
topContactBtn.classList.add('active');
if (url) { if (window.openContactModal) { window.openContactModal(url, _qr, null, resolveGlobalContactBtn(), { green: true }); } else { window.openContactFallback(url, { green: true }); } }
else if (window.openContactModal) window.openContactModal('', _qr, null, '', { green: true });
else showToast('暂未设置客服链接', 'info');
});
topShareBtn.addEventListener('click', openShare);
var topAnnBtn = document.getElementById('topAnn');
if (topAnnBtn) topAnnBtn.addEventListener('click', function () { if (window.openAnnModal) window.openAnnModal(); });
if (topAnnBtn && window.__annUnread) {
window.__annUnread();
document.addEventListener('click', function (e) {
if (e.target.closest && e.target.closest('#topAnn')) { try { if (window.__annUnread) window.__annUnread(); } catch (e0) {} }
});
}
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
if (window.openContactModal) {
var _orig = window.openContactModal;
window.openContactModal = function () { var r = _orig.apply(this, arguments); observe(); return r; };
}
})();
function __shareShowMask(m) {
if (!m) return;
try { m.classList.add('open'); m.style.setProperty('display', 'flex', 'important'); } catch (e0) {}
try { if (window.__raiseMask) window.__raiseMask(m); } catch (e1) {}
try {
var b = m.querySelector('.wn-dlgbox');
if (b) {
b.style.setProperty('display', 'block', 'important');
b.style.setProperty('visibility', 'visible', 'important');
b.style.setProperty('opacity', '1', 'important');
b.style.setProperty('transform', 'none', 'important');
}
} catch (e2) {}
}
function openShare() {
try {
topShareBtn.classList.add('active');
var url = '';
try {
var _spPid = Number(new URLSearchParams(window.location.search).get('pid')) || 0;
url = window.__shopUrl ? window.__shopUrl(_spPid) : (window.location.origin + '/shop' + (_spPid ? ('?pid=' + _spPid) : ''));
} catch (eU0) { url = window.location.origin + '/shop'; }
if (shareLinkText) shareLinkText.textContent = url;
if (window.__ctxCopyText) {
window.__ctxCopyText(url, window.T('copied'));
} else {
if (window.__shareCopyText) {
try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); }
} else {
try { fallbackCopy(url); } catch (e) { if (window.__silent) window.__silent(e); }
}
showToast(window.T('copied'), 'success');
}
if (shareLinkText) { try { shareLinkText.classList.add('copy-ok-text'); setTimeout(function(){ try{ shareLinkText.classList.remove('copy-ok-text'); }catch (e) { if (window.__silent) window.__silent(e); } }, 1500); } catch (e) { if (window.__silent) window.__silent(e); } }
if (shareMask) { __shareShowMask(shareMask); setBodyLock(true); }
} catch (e) {
if (shareMask) { __shareShowMask(shareMask); setBodyLock(true); }
}
}
function closeShare() {
if (shareMask) { shareMask.classList.remove('open'); shareMask.style.removeProperty('display'); }
setBodyLock(false);
}
shareClose.addEventListener('click', closeShare);
if (shareLinkText) {
shareLinkText.style.cursor = 'pointer';
shareLinkText.title = '点击复制链接';
shareLinkText.addEventListener('click', function () {
var url = shareLinkText.textContent || '';
if (!url) return;
if (window.__ctxCopyText) { window.__ctxCopyText(url, window.T('copied')); }
else {
if (window.__shareCopyText) { try { window.__shareCopyText(url); } catch (e) { if (window.__silent) window.__silent(e); } }
else { try { fallbackCopy(url); } catch (e) { if (window.__silent) window.__silent(e); } }
showToast(window.T('copied'), 'success');
}
if (shareLinkText) { try { shareLinkText.classList.add('copy-ok-text'); setTimeout(function(){ try{ shareLinkText.classList.remove('copy-ok-text'); }catch (e) { if (window.__silent) window.__silent(e); } }, 1500); } catch (e) { if (window.__silent) window.__silent(e); } }
});
}
shareMask.addEventListener('click', function (e) {
if (e.target === shareMask) closeShare();
});
function fallbackCopy(url) {
var ta = document.createElement('textarea');
ta.value = url;
ta.style.position = 'fixed';
ta.style.opacity = '0';
document.body.appendChild(ta);
ta.select();
try { document.execCommand('copy'); } catch (e) { }
if (ta.parentNode) ta.parentNode.removeChild(ta);
}
var __cacheTimer = null, __cachePending = null;
function __setShopCache(key, obj) {
try { if (obj && typeof obj === 'object') obj.__schema = (window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4; } catch (e) { if (window.__silent) window.__silent(e); }
try {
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
__cachePending = { key: key, json: json };
if (__cacheTimer) clearTimeout(__cacheTimer);
__cacheTimer = setTimeout(function () {
try { var pd = __cachePending; if (pd && localStorage.getItem(pd.key) !== pd.json) localStorage.setItem(pd.key, pd.json); } catch (e) { if (window.__silent) window.__silent(e); }
}, 400);
} catch (e) { if (window.__silent) window.__silent(e); }
}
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
hasCode: !!(v.hasCode || (v.resourceCode && String(v.resourceCode).trim())),
hasContent: !!(v.hasContent || (v.resourceContent && String(v.resourceContent).trim()))
};
}),
is_online: p.is_online, is_hidden: p.is_hidden || 0
};
}) : [];
}
var __PV = /[?&]preview=1(?:&|$)/.test(location.search);
window.__pvMode = __PV;
if (__PV) {
try { document.documentElement.classList.add('shop-preview'); } catch (e0) {}
var __pvProduct = null;
window.addEventListener('message', function (ev) {
var d = ev.data || {};
if (d.type !== 'wnzyq-preview') return;
var p = d.product || {};
p.id = Number(p.id) || 900000001;
p.detail = String(p.detail || '');
p.desc = String(p.desc || '');
p.title = String(p.title || '');
p.img = String(p.img || '');
p.coverImages = __productCovers(p);
p.detailImages = Array.isArray(p.detailImages) ? p.detailImages : [];
p.detailVideos = Array.isArray(p.detailVideos) ? p.detailVideos : [];
p.variants = Array.isArray(p.variants) ? p.variants : [];
p.price = Number(p.price) || 0;
__pvProduct = p;
try { openModal(p); } catch (e1) {}
});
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
try { parent.postMessage({ type: 'wnzyq-preview-ready' }, '*'); } catch (e2) {}
}
var __ANNPV = /[?&]preview=ann(?:&|$)/.test(location.search);
if (__ANNPV) {
try { document.documentElement.classList.add('shop-ann-preview'); } catch (e0) {}
window.__pvMode = true;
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
window.__annReady = true;
window.__annPvList = DATA.announcements;
window.__annPvShown = true;
try { window.openAnnModal(); } catch (e1) {}
try { if (d.focusId && window.__annOpenById) window.__annOpenById(String(d.focusId)); } catch (e5) { if (window.__silent) window.__silent(e5); }
try { parent.postMessage({ type: 'wnzyq-ann-shown' }, '*'); } catch (e6) {}
});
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
if (!window.__shopRestoreOnce) {
window.__shopRestoreOnce = 1;
try {
var __isReloadShop = false;
try { var __navE = performance.getEntriesByType && performance.getEntriesByType('navigation'); if (__navE && __navE[0] && __navE[0].type) __isReloadShop = (__navE[0].type === 'reload'); } catch (eNR) {}
var _rsRaw = __isReloadShop ? sessionStorage.getItem('wnzyq_shop_detail') : null;
if (!__isReloadShop) { try { sessionStorage.removeItem('wnzyq_shop_detail'); } catch (eNR2) {} }
if (_rsRaw) {
var _rs = JSON.parse(_rsRaw) || {};
if (_rs.pid) {
var _rsTries = 0;
var _rsOneShot = false, _rsOpened = false;
var _rsOpen = function (prod) { if (_rsOpened) return; _rsOpened = true; try { openModal(prod); } catch (eR0) { if (window.__silent) window.__silent(eR0); } };
(function _rsTry() {
if (_rsOpened) return;
var f0 = (DATA.products || []).filter(function (x) { return Number(x.id) === Number(_rs.pid); })[0];
if (f0) { _rsOpen(f0); return; }
if (++_rsTries === 2 && !_rsOneShot) {
_rsOneShot = true;
try { fetch('/api/products?id=' + encodeURIComponent(_rs.pid), { credentials: 'include' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { var prod = j && j.product; if (prod) _rsOpen(prod); }).catch(function () {}); } catch (eR2) {}
}
if (_rsTries > 40) return;
setTimeout(_rsTry, 250);
})();
}
}
} catch (eRS) {}
}
renderShopInfo();
renderAnnouncement();
renderCategories();
renderProducts();
try { __applyDeepLink(); } catch (eDL2) { if (window.__silent) window.__silent(eDL2); }
try { if (window.__shopModalsHook) window.__shopModalsHook(); } catch (eMR) { if (window.__silent) window.__silent(eMR); }
}
function __applyDeepLink() {
if (__deepCidWant) {
var cats = (DATA && DATA.categories) || [];
if (cats.length) {
var want = Number(__deepCidWant) || 0;
var hitC = null, ci;
for (ci = 0; ci < cats.length; ci++) { if (Number(cats[ci] && cats[ci].id) === want) { hitC = cats[ci]; break; } }
__deepCidWant = 0;
if (hitC && want) {
var par = Number(hitC.parent_id) || 0;
currentCat = par || want;
currentSubCat = par ? want : 0;
currentPage = 1;
renderCategories();
__fadeRenderProducts();
__syncShopUrl();
} else if (want) {
try { if (window.showToast) window.showToast('分类不存在', 'info'); } catch (eT) { if (window.__silent) window.__silent(eT); }
try {
var uC = new URL(window.location.href);
uC.searchParams.delete('cid');
window.history.replaceState(null, '', uC.pathname + (uC.searchParams.toString() ? '?' + uC.searchParams.toString() : ''));
} catch (eU) { if (window.__silent) window.__silent(eU); }
try { __syncShopUrl(); } catch (eSU1) {}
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
if (c && Number(c.total) > 0) { var n1 = exact(c.total); if (n1) return n1; }
} catch (e1) { if (window.__silent) window.__silent(e1); }
try {
if (window.__shopTotalCtx === ctx && Number(window.__shopTotal) > 0) { var n2 = exact(window.__shopTotal); if (n2) return n2; }
} catch (e2) { if (window.__silent) window.__silent(e2); }
try {
if (window.__shopSkelCtx === ctx && Number(window.__shopSkelPage) === pg && Number(window.__shopSkelRows) > 0) {
return Math.min(ps, Number(window.__shopSkelRows));
}
} catch (e3) { if (window.__silent) window.__silent(e3); }
try {
var hint = JSON.parse(localStorage.getItem('wnzyq_skel_hint') || 'null');
if (hint && hint.k === ctx && Number(hint.t) > 0 && (Date.now() - (Number(hint.at) || 0)) < 604800000) {
var n4 = exact(hint.t);
if (n4) return n4;
}
} catch (e4) { if (window.__silent) window.__silent(e4); }
return ps;
}
function renderSkeleton() {
productGrid.innerHTML = '';
__syncGridFit(productGrid);
emptyTip.classList.remove('show');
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
window.__shopEntryDone = false;
var __pageRestore = 0;
var __catRestoreWant = 0;
var __catRestoreApplied = false;
function __shopNavIsReload() {
try { var e = performance.getEntriesByType && performance.getEntriesByType('navigation'); return !!(e && e[0] && e[0].type === 'reload'); } catch (err) { return false; }
}
function __applyCatRestore() {
try {
if (!__catRestoreWant) return false;
if (__deepCidWant) { __catRestoreWant = 0; return false; }
var cats = (DATA && DATA.categories) || [];
if (!cats.length) return false;
var want = Number(__catRestoreWant) || 0;
var hit = false, i;
for (i = 0; i < cats.length; i++) { if (Number(cats[i] && cats[i].id) === want) { hit = true; break; } }
__catRestoreWant = 0;
if (!hit || !want) { try { localStorage.removeItem('wnzyq_shop_category'); } catch (e0) {} return false; }
currentCat = want; currentSubCat = 0; currentPage = 1;
__catRestoreApplied = true;
return true;
} catch (e) { if (window.__silent) window.__silent(e); return false; }
}
function initData() {
if (window.__shopInited) return;
window.__shopInited = true;
var sharePid = null;
try {
var _pidRaw = new URLSearchParams(window.location.search).get('pid');
if (_pidRaw && /^\d+$/.test(_pidRaw)) sharePid = Number(_pidRaw);
} catch (e) { if (window.__silent) window.__silent(e); }
window.__sharePid = sharePid;
if (sharePid) { window.__annDismissed = true; window.__annShown = false; }
try {
var _sp0 = new URLSearchParams(window.location.search);
var _cidRaw2 = _sp0.get('cid') || '';
if (/^\d+$/.test(_cidRaw2)) __deepCidWant = Number(_cidRaw2);
var _subRaw = _sp0.get('sub') || '';
if (/^\d+$/.test(_subRaw) && Number(_subRaw) > 0) __deepCidWant = Number(_subRaw);
var _annRaw = _sp0.get('ann') || '';
if (/^\d+$/.test(_annRaw)) { __deepAnnWant = _annRaw; window.__annDismissed = true; window.__annShown = false; }
} catch (eDL) { if (window.__silent) window.__silent(eDL); }
var __kwRestore = '';
try {
var _kwQ = (_sp0 ? _sp0.get('kw') : '') || '';
_kwQ = String(_kwQ).trim();
if (!sharePid) __kwRestore = _kwQ || String(localStorage.getItem('wnzyq_shop_search') || '').trim();
} catch (eKwR) { __kwRestore = ''; if (window.__silent) window.__silent(eKwR); }
if (__kwRestore) {
try { searchInput.value = __kwRestore; } catch (eKwS) { if (window.__silent) window.__silent(eKwS); }
try { if (searchClear) searchClear.classList.add('show'); } catch (eKwS2) { if (window.__silent) window.__silent(eKwS2); }
}
try {
var __isReloadMount = __shopNavIsReload();
var __favParam = !!(_sp0 && (_sp0.get('fav') || _sp0.get('favcode')));
var __pageQ = parseInt((_sp0 && _sp0.get('page')) || '0', 10) || 0;
if (__pageQ > 1 && !__favParam) __pageRestore = __pageQ;
if (__isReloadMount && !sharePid && !__favParam && !__deepCidWant) {
var _catLS = Number(localStorage.getItem('wnzyq_shop_category') || 0) || 0;
if (_catLS > 0) __catRestoreWant = _catLS;
if (!__kwRestore && !__pageRestore) __pageRestore = Math.max(0, parseInt(sessionStorage.getItem('wnzyq_shop_page') || '0', 10) || 0);
} else if (!__pageRestore) {
try { sessionStorage.removeItem('wnzyq_shop_page'); } catch (eP0) {}
}
} catch (eLSR) { if (window.__silent) window.__silent(eLSR); }
var hasCache = false;
var cachedVersion = '';
try {
var cached = localStorage.getItem('wnzyq_shop_data');
try { if (cached) { var _cs = JSON.parse(cached); if (_cs && _cs.__schema !== ((window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4)) cached = null; } } catch (e) { cached = null; }
if (cached) {
var c = JSON.parse(cached);
if (c.products && c.products.length && c.categories) {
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
if (c.shop_logo !== undefined) DATA.shopLogo = c.shop_logo || '';
if (c._globalContact !== undefined) applyCachedContactUrl(c._globalContact);
if (c._contactSub !== undefined) applyCachedContactSub(c._contactSub); if (c._contactBtn !== undefined) applyCachedContactBtn(c._contactBtn);
if (c._contactQr !== undefined) { window.__contactQr = c._contactQr || ''; window.__groupQr = c._groupQr || ''; window.__gzhQr = c._gzhQr || ''; }
cachedVersion = c._homeVersion || '';
usingRemote = true;
hasCache = true;
}
}
} catch (e) { if (window.__silent) window.__silent(e); }
if (!hasCache) {
if (window.location.protocol === 'file:') {
loadFallback();
} else {
window.__skelPhase = true;
renderSkeleton();
}
}
try { __favShareInit(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
try { __applyCatRestore(); } catch (eCRF) { if (window.__silent) window.__silent(eCRF); }
renderAll();
var isFile = window.location.protocol === 'file:';
if (!isFile) {
if (window.__enterPageEntryMode) window.__enterPageEntryMode();
loadShopHome({ cachedVersion: cachedVersion }).then(function () {
window.__shopEntryDone = true;
if (window.__exitPageEntryMode) window.__exitPageEntryMode();
try {
var __needReflow = false;
if (__kwRestore) { __kwRestore = ''; currentPage = 1; __needReflow = true; }
if (__catRestoreApplied) { __catRestoreApplied = false; __needReflow = true; }
if (__pageRestore > 1) {
var __tpNow = Number(DATA.totalPages) || 1;
if (__pageRestore <= __tpNow) { currentPage = __pageRestore; __needReflow = true; }
}
__pageRestore = 0;
if (__needReflow) __fadeRenderProducts();
window.__shopUrlReady = true;
__syncShopUrl();
} catch (eRFL) { if (window.__silent) window.__silent(eRFL); }
__preloadCategoryFirstPages();
}).catch(function () {
window.__shopEntryDone = true;
if (window.__exitPageEntryMode) window.__exitPageEntryMode();
__failFinish();
try { window.__shopUrlReady = true; __syncShopUrl(); } catch (eUR) {}
});
} else {
window.__shopEntryDone = true;
}
}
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
bar.textContent = '系统维护中，暂时看不到最新内容，请稍后再来';
var anchor = document.querySelector('.topbar') || document.querySelector('.top-bar') || document.body;
if (anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
else document.body.insertBefore(bar, document.body.firstChild);
} catch (e) { if (window.__silent) window.__silent(e); }
};
function __clearLoadFailState() {
try {
window.__loadFailed = false;
window.__dbBusy = false;
window.__loadFailStatus = 0;
if (window.__maintBar) window.__maintBar(false);
if (emptyTip && emptyTip.classList) emptyTip.classList.remove('is-maint');
} catch (eCL) { if (window.__silent) window.__silent(eCL); }
}
window.__clearLoadFailState = __clearLoadFailState;
function __saveShopPage(p) {
try { sessionStorage.setItem('wnzyq_shop_page', String(Math.max(1, Number(p) || 1))); } catch (eSP) {}
}
function __syncShopUrl() {
try {
if (!window.__shopInited || !window.__shopUrlReady) return;
if (window.__syncUrlMute) return;
var u = new URL(window.location.href);
var sp = u.searchParams;
var put = function (k, v) { v = (v == null ? '' : String(v)); if (v === '' || v === '0') sp.delete(k); else sp.set(k, v); };
var cid = Number(currentCat) || 0;
var sub = Number(currentSubCat) || 0;
put('cid', cid ? String(cid) : '');
put('sub', (cid && sub) ? String(sub) : '');
var kw = '';
try { kw = String((searchInput && searchInput.value) || '').trim(); } catch (eKwU) { kw = ''; }
put('kw', kw);
var st = String(sortType || SORT_DEF);
var def = null;
for (var i = 0; i < __SORT_TYPES.length; i++) { if (__SORT_TYPES[i].v === st) { def = __SORT_TYPES[i]; break; } }
if (!def || st === SORT_DEF) { sp.delete('sort'); sp.delete('dir'); }
else {
sp.set('sort', st);
var dDef = def.dir ? (def.def || 'desc') : '';
put('dir', (dDef && sortDir !== dDef) ? sortDir : '');
}
put('page', (Number(currentPage) || 1) > 1 ? String(currentPage) : '');
if (typeof currentView !== 'undefined') put('view', currentView === 'grid' ? 'grid' : '');
var qs = sp.toString();
var next = u.pathname + (qs ? ('?' + qs) : '') + (u.hash || '');
var cur = window.location.pathname + window.location.search + (window.location.hash || '');
if (next !== cur) window.history.replaceState(window.history.state, '', next);
} catch (eSU) { if (window.__silent) window.__silent(eSU); }
}
window.__syncShopUrl = __syncShopUrl;
function __applyUrlFilterState() {
try {
if (!window.__shopInited) return;
if (window.__layer && typeof window.__layer.top === 'function' && window.__layer.top()) return;
var sp = new URLSearchParams(window.location.search);
var needRender = false, needSort = false;
var viewQ = String(sp.get('view') || '');
var prevMute = window.__syncUrlMute;
window.__syncUrlMute = true;
try {
if ((viewQ === 'grid' || viewQ === 'list') && currentView !== viewQ) { try { setShopView(viewQ); } catch (e0) {} }
var cidQ = Number(sp.get('cid') || 0) || 0;
var subQ = Number(sp.get('sub') || 0) || 0;
var cats = (DATA && DATA.categories) || [];
var tgtCat = 0, tgtSub = 0;
if (subQ > 0) {
for (var i = 0; i < cats.length; i++) { if (Number(cats[i] && cats[i].id) === subQ) { var pq = Number(cats[i].parent_id) || 0; tgtCat = pq || subQ; tgtSub = pq ? subQ : 0; break; } }
} else if (cidQ > 0) {
for (var j = 0; j < cats.length; j++) { if (Number(cats[j] && cats[j].id) === cidQ) { var pj = Number(cats[j].parent_id) || 0; tgtCat = pj || cidQ; tgtSub = pj ? cidQ : 0; break; } }
}
if (cats.length && (Number(currentCat) !== tgtCat || Number(currentSubCat) !== tgtSub)) { currentCat = tgtCat; currentSubCat = tgtSub; currentPage = 1; needRender = true; }
var kwQ = String(sp.get('kw') || '').trim();
var kwNow = '';
try { kwNow = String((searchInput && searchInput.value) || '').trim(); } catch (e1) {}
if (kwQ !== kwNow) {
try { searchInput.value = kwQ; } catch (e2) {}
try { if (searchClear && searchClear.classList) searchClear.classList.toggle('show', kwQ.length > 0); } catch (e3) {}
try { if (kwQ) localStorage.setItem('wnzyq_shop_search', kwQ); else localStorage.removeItem('wnzyq_shop_search'); } catch (e4) {}
currentPage = 1; needRender = true;
}
var sQ = String(sp.get('sort') || '');
var dQ = String(sp.get('dir') || '');
var sDef = null;
for (var k = 0; k < __SORT_TYPES.length; k++) { if (__SORT_TYPES[k].v === sQ) { sDef = __SORT_TYPES[k]; break; } }
var nT = sDef ? sDef.v : SORT_DEF;
var nD = (!sDef || !sDef.dir) ? 'desc' : ((dQ === 'asc' || dQ === 'desc') ? dQ : (sDef.def || 'desc'));
if (nT !== sortType || (sDef && sDef.dir && nD !== sortDir)) { sortType = nT; sortDir = nD; try { __sortSave(); } catch (e5) {} needSort = true; }
if (!needRender) {
var pgQ = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
if (pgQ !== currentPage) { currentPage = pgQ; needRender = true; }
}
if (needRender) { try { renderCategories(); } catch (e7) {} }
} finally { window.__syncUrlMute = prevMute; }
if (needSort) { try { __applySort(); } catch (e6) {} return; }
if (!needRender) return;
try { __fadeRenderProducts(); } catch (e8) {}
try { __syncShopUrl(); } catch (e9) {}
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__applyUrlFilterState = __applyUrlFilterState;
function loadShopHome(opts) {
opts = opts || {};
var cachedVersion = opts.cachedVersion || '';
var fetchOpts = opts.force ? { cache: 'no-store' } : undefined;
var ts = opts.force ? ('&_t=' + Date.now()) : '';
function __failFinish(httpStatus) {
window.__loadFailed = true;
window.__loadFailStatus = Number(httpStatus) || 0;
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
renderAll();
}
return __dedupFetch('/api/shop/home?v=' + encodeURIComponent(cachedVersion) + ts, fetchOpts)
.then(function (r) {
if (r.ok) return r.json();
if (r.status === 503) {
return r.clone().json().then(function (j) {
if (j && j.code === 'DB_BUSY') window.__dbBusy = true;
return null;
}).catch(function () { return null; });
}
return { __httpStatus: Number(r.status) || 0 };
})
.then(function (res) {
if (!res) { __failFinish(); return; }
if (res.__httpStatus) { __failFinish(res.__httpStatus); return; }
if (res.unchanged === true) {
window.__lastFetchTime = Date.now();
try {
var _wc = JSON.parse(localStorage.getItem('wnzyq_shop_data') || 'null');
if (_wc) {
if (_wc._globalContact !== undefined) applyCachedContactUrl(_wc._globalContact);
if (_wc._contactSub !== undefined) applyCachedContactSub(_wc._contactSub); if (_wc._contactBtn !== undefined) applyCachedContactBtn(_wc._contactBtn);
if (_wc._contactQr !== undefined) { window.__contactQr = _wc._contactQr || ''; window.__groupQr = _wc._groupQr || ''; window.__gzhQr = _wc._gzhQr || ''; }
}
} catch (eW) { if (window.__silent) window.__silent(eW); }
if (!window.__shopPainted && !(DATA.products || []).length && !opts.force) {
return loadShopHome({ force: true });
}
if ((DATA.products || []).length) checkSharePid(true);
try { __favShareAfterLoad(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
return;
}
if (!res.ok) { __failFinish(); return; }
__clearLoadFailState();
if (res.products) {
DATA.products = res.products.list || [];
DATA.total = res.products.total || 0;
DATA.totalPages = res.products.total_pages || 1;
DATA.page = res.products.page || 1;
DATA._backendPaged = true;
}
if (res.categories) {
DATA.categories = res.categories;
}
if (res.settings) {
DATA.announcement = res.settings.announcement || '';
DATA.announcementMode = res.settings.announcement_mode || 'always';
DATA.announcements = window.parseAnnouncements(res.settings, { filterHidden: true });
try { var mx = 0; (DATA.announcements || []).forEach(function (a) { var v = parseInt(a && a.id) || 0; if (v > mx) mx = v; }); window.__annMaxId = mx; if (window.__annUnread) window.__annUnread(); } catch (e9) { if (window.__silent) window.__silent(e9); }
if (res.settings.shop_name) DATA.shopName = res.settings.shop_name;
if (res.settings.shop_logo !== undefined) DATA.shopLogo = res.settings.shop_logo || '';
window._globalContact = pickContactUrl(res.settings);
window.__contactSub = pickContactSub(res.settings); window.__contactBtn = pickContactBtn(res.settings);
window.__contactQr = res.settings.contact_qr || ''; window.__groupQr = res.settings.group_qr || ''; window.__gzhQr = res.settings.gzh_qr || '';
__refreshContactBtnIfOpen();
if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
}
try {
var _mcSeed = window.__shopMetaCache || (window.__shopMetaCache = { cats: null, sets: null, t: 0 });
if (DATA.categories && DATA.categories.length) _mcSeed.cats = DATA.categories;
if (res.settings) _mcSeed.sets = res.settings;
_mcSeed.t = Date.now();
} catch (eSeed) { if (window.__silent) window.__silent(eSeed); }
__setShopCache('wnzyq_shop_data', {
products: DATA.products,
categories: DATA.categories,
announcement: DATA.announcement,
announcement_mode: DATA.announcementMode,
announcements: DATA.announcements,
shop_name: DATA.shopName,
shop_logo: DATA.shopLogo,
_contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '',
_globalContact: window._globalContact || '',
_contactBtn: window.__contactBtn, _contactSub: window.__contactSub,
_homeVersion: res.version || ''
});
usingRemote = true;
window.__lastFetchTime = Date.now();
try { __applyCatRestore(); } catch (eCR0) { if (window.__silent) window.__silent(eCR0); }
var _wasSkel = !!window.__skelPhase;
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
renderAll();
checkSharePid(true);
try { __favShareAfterLoad(); } catch (eSh) { if (window.__silent) window.__silent(eSh); }
}).catch(function () {
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
if (!(DATA.products || []).length) __failFinish(); else renderAll();
checkSharePid(false);
});
}
window.__lastFetchTime = 0;
function fetchRemote(opts) {
opts = opts || {};
var page = Math.max(1, opts.page || 1);
var pageSize = opts.pageSize || PAGE_SIZE;
var cid = opts.cid !== undefined ? opts.cid : currentCat;
var subCid = opts.subCid !== undefined ? opts.subCid : currentSubCat;
var kw = opts.kw !== undefined ? opts.kw : (searchInput.value || '').trim();
var key = __cacheKey(page, cid, subCid, kw);
var cached = __pageCache[key];
function doRealFetch() {
if (__pageCacheLoading[key]) return __pageCacheLoading[key];
var fetchOpts = opts.force ? { cache: 'no-store' } : undefined;
var ts = opts.force ? ('?_t=' + Date.now()) : '';
var qs = '?page=' + page + '&page_size=' + pageSize;
qs += '&brief=1';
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
var _oldShopLogo = DATA.shopLogo;
var __mc = window.__shopMetaCache || (window.__shopMetaCache = { cats: null, sets: null, t: 0 });
var __metaFresh = !!opts.force || !__mc.cats || (Date.now() - (__mc.t || 0) > 60000);
function __metaFetch(url, key) {
if (!__metaFresh && __mc[key]) {
return Promise.resolve(key === 'cats' ? { ok: true, list: __mc.cats } : { ok: true, settings: __mc.sets });
}
return withTimeout(__dedupFetch(url + ts, fetchOpts).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }), 10000);
}
__pageCacheLoading[key] = Promise.all([
withTimeout(__dedupFetch('/api/products' + qs + (ts ? ts.replace('?', '&') : ''), fetchOpts).then(function (r) {
if (r.ok) return r.json();
return r.json().catch(function () { return null; }).then(function (j) {
return { __httpFail: true, __status: Number(r.status) || 0, __dbBusy: !!(j && j.code === 'DB_BUSY') };
});
}).catch(function () { return null; }), 10000) ,
__metaFetch('/api/categories', 'cats'),
__metaFetch('/api/settings', 'sets')
]).then(function (res) {
var _stale = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim()) !== key && !!window.__shopPainted;
var _changed = false;
var __pFail = !res[0] || res[0].__httpFail || !res[0].ok;
if (__pFail) {
if (_stale) { if (window.__skelPhase) { window.__skelPhase = false; } return { changed: false, wasSkel: false, stale: true }; }
window.__loadFailed = true;
window.__loadFailStatus = (res[0] && res[0].__httpFail) ? (Number(res[0].__status) || 0) : 0;
window.__dbBusy = !!(res[0] && res[0].__httpFail && res[0].__dbBusy);
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
throw new Error('fetchRemote products failed: ' + window.__loadFailStatus);
}
if (_stale) {
if (window.__skelPhase) { window.__skelPhase = false; }
try {
__pageCache[key] = {
products: (res[0] && res[0].list) || [], categories: (res[1] && res[1].list) || DATA.categories,
total: (res[0] && res[0].total) || 0, totalPages: (res[0] && res[0].total_pages) || 1, page: (res[0] && res[0].page) || 1, _backendPaged: true,
announcement: DATA.announcement, announcementMode: DATA.announcementMode,
announcements: DATA.announcements, shopName: DATA.shopName, shopLogo: DATA.shopLogo,
_globalContact: window._globalContact,
_contactBtn: window.__contactBtn, _contactSub: window.__contactSub,
_contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '',
_changed: false, _wasSkel: false
};
} catch (e) { if (window.__silent) window.__silent(e); }
return { changed: false, wasSkel: false, stale: true };
}
if (res[0] && res[0].ok && res[1] && res[1].ok) {
var _suspicious = currentPage === 1 && !(res[0].list || []).length && (res[0].total || 0) > 0 && (DATA.products || []).length > 0;
if (_suspicious) { if (window.showToast) window.showToast('加载异常，已保留内容', 'error'); return { changed: false, wasSkel: false }; }
DATA.products = res[0].list || [];
var _cl = res[1].list || [];
if (_cl.length || !(DATA.categories || []).length) { DATA.categories = _cl; try { __mc.cats = DATA.categories; __mc.t = Date.now(); } catch (e) { if (window.__silent) window.__silent(e); } }
usingRemote = true;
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
try { var mx = 0; (DATA.announcements || []).forEach(function (a) { var v = parseInt(a && a.id) || 0; if (v > mx) mx = v; }); window.__annMaxId = mx; if (window.__annUnread) window.__annUnread(); } catch (e9) { if (window.__silent) window.__silent(e9); }
try { __mc.sets = res[2].settings || {}; __mc.t = Date.now(); } catch (e) { if (window.__silent) window.__silent(e); }
if ((res[2].settings || {}).shop_name) { DATA.shopName = res[2].settings.shop_name; }
if ((res[2].settings || {}).shop_logo !== undefined) { DATA.shopLogo = (res[2].settings || {}).shop_logo || ''; }
try { if (window.__shopSyncBrand) window.__shopSyncBrand(); } catch (eBr) { if (window.__silent) window.__silent(eBr); }
window._globalContact = pickContactUrl(res[2].settings);
window.__contactSub = pickContactSub(res[2].settings); window.__contactBtn = pickContactBtn(res[2].settings);
window.__contactQr = (res[2].settings || {}).contact_qr || ''; window.__groupQr = (res[2].settings || {}).group_qr || ''; window.__gzhQr = (res[2].settings || {}).gzh_qr || '';
__refreshContactBtnIfOpen();
if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
try {
var cacheData = JSON.parse(localStorage.getItem('wnzyq_shop_data') || '{}');
cacheData.announcement = DATA.announcement;
cacheData.announcement_mode = DATA.announcementMode;
cacheData.announcements = DATA.announcements;
if (DATA.shopName) cacheData.shop_name = DATA.shopName;
if (DATA.shopLogo !== undefined) cacheData.shop_logo = DATA.shopLogo;
cacheData._contactQr = window.__contactQr || '';
cacheData._groupQr = window.__groupQr || '';
cacheData._gzhQr = window.__gzhQr || '';
cacheData._globalContact = window._globalContact || '';
__setShopCache('wnzyq_shop_data', cacheData);
} catch (e) { if (window.__silent) window.__silent(e); }
if (DATA.announcement !== _oldAnn || DATA.announcementMode !== _oldAnnMode || DATA.shopName !== _oldShopName || DATA.shopLogo !== _oldShopLogo) _changed = true;
}
var _wasSkel = !!window.__skelPhase;
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
window.__lastFetchTime = Date.now();
__pageCache[key] = {
products: DATA.products, categories: DATA.categories,
total: DATA.total, totalPages: DATA.totalPages, page: DATA.page, _backendPaged: DATA._backendPaged,
announcement: DATA.announcement, announcementMode: DATA.announcementMode,
announcements: DATA.announcements, shopName: DATA.shopName, shopLogo: DATA.shopLogo,
_globalContact: window._globalContact,
_contactBtn: window.__contactBtn, _contactSub: window.__contactSub,
_contactQr: window.__contactQr || '', _groupQr: window.__groupQr || '', _gzhQr: window.__gzhQr || '',
_changed: _changed, _wasSkel: _wasSkel
};
void 0;
__clearLoadFailState();
return { changed: _changed, wasSkel: _wasSkel };
}).catch(function (err) {
if (window.__skelPhase) { window.__skelPhase = false; if (!DATA.products.length) loadFallback(); }
if (__cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim()) === key) window.__loadFailed = true;
try { delete __pageCacheLoading[key]; } catch (eDLK) {}
throw err;
});
return __pageCacheLoading[key];
}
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
if (cached.shopLogo !== undefined) DATA.shopLogo = cached.shopLogo || '';
if (cached._globalContact !== undefined) applyCachedContactUrl(cached._globalContact);
if (cached._contactSub !== undefined) applyCachedContactSub(cached._contactSub); if (cached._contactBtn !== undefined) applyCachedContactBtn(cached._contactBtn);
if (cached._contactQr !== undefined) { window.__contactQr = cached._contactQr || ''; window.__groupQr = cached._groupQr || ''; window.__gzhQr = cached._gzhQr || ''; }
usingRemote = true;
doRealFetch().then(function (res) {
var curKey = __cacheKey(currentPage, currentCat, currentSubCat, (searchInput.value || '').trim());
if (curKey === key && res.changed) { renderAll(); }
}).catch(function () {});
return Promise.resolve();
}
return doRealFetch();
}
var __allProductsForCmd = null;
var __allCmdState = 'loading';
function __cmdNotify() { try { if (window.__cpPanelInst && window.__cpPanelInst.refresh) window.__cpPanelInst.refresh(); } catch (e) { if (window.__silent) window.__silent(e); } }
function __loadAllProductsForCmd() {
if (__allProductsForCmd) return;
__dedupFetch('/api/products?page_size=0&brief=1', { credentials: 'include' }).then(function (r) {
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
__cmdNotify();
}).catch(function () { __allCmdState = 'error'; __cmdNotify(); });
}
function __preloadCategoryFirstPages() {
var _cats = (DATA.categories || []).filter(function (c) { return (c.parent_id || 0) === 0 && !c.is_hidden; }).slice(0, 3);
var _run = function () { __preloadReal(_cats); };
if (window.requestIdleCallback) requestIdleCallback(_run, { timeout: 4000 }); else setTimeout(_run, 2500);
}
function __preloadReal(_cats) {
var cats = (Array.isArray(_cats) && _cats.length)
? _cats
: (DATA.categories || []).filter(function (c) { return !c.parent_id || Number(c.parent_id) === 0; });
var totalItems = (DATA.products || []).length + cats.length;
if (totalItems > 500) {
return;
}
cats.forEach(function (c) {
if (Number(c.id) === 0) return;
var _pkKey = __cacheKey(1, Number(c.id), 0, '');
if (__pageCache[_pkKey] || __pageCacheLoading[_pkKey]) return;
fetchRemote({ page: 1, cid: c.id, subCid: 0, kw: '' }).catch(function () {});
});
}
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
var __fail = function () { showToast('资源已失效', 'error'); };
if (!fromRemote) {
if ((DATA.products || []).length) __fail();
} else {
__dedupFetch('/api/products?id=' + encodeURIComponent(pid), { credentials: 'include' })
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
window.__sharePid = null;
}
function updateTopbarHeight() {
var h = document.querySelector('.topbar').offsetHeight;
document.documentElement.style.setProperty('--topbar-h', h + 'px');
}
window.addEventListener('resize', updateTopbarHeight);
window.addEventListener('resize', function () {
});
var topbarEl = document.querySelector('.topbar');
window.__pullRefresh = {
guard: function () { return !!window.__flipAnimating; },
refresh: function (done) {
window.__annShown = false; window.__annDismissed = false;
try { localStorage.removeItem('wnzyq_shop_data'); } catch (e) { if (window.__silent) window.__silent(e); }
__pageCache = {}; __pageCacheLoading = {};
if (window.location.protocol === 'file:') loadFallback();
else loadShopHome({ force: true });
renderAll();
if (done) done();
}
};
var backTopBtn = document.getElementById('backTop');
var lastScrollY = 0;
var scrollTimer = null;
function checkScroll() {
var currentY = window.scrollY || document.documentElement.scrollTop || 0;
var delta = currentY - lastScrollY;
if (currentY > 400) {
backTopBtn.classList.add('show');
} else {
backTopBtn.classList.remove('show');
}
if (false && delta > 2 && currentY > 120) {
topbarEl.classList.add('hidden');
} else if (delta < -2) {
if (topbarEl.style.transition === 'none') topbarEl.style.transition = '';
topbarEl.classList.remove('hidden');
}
lastScrollY = currentY;
}
var __skTicking = false;
window.addEventListener('scroll', function () {
if (!__skTicking) { __skTicking = true; requestAnimationFrame(function () { checkScroll(); __skTicking = false; }); }
clearTimeout(scrollTimer);
scrollTimer = setTimeout(checkScroll, 200);
}, { passive: true });
checkScroll();
backTopBtn.addEventListener('click', function () {
window.scrollTo({ top: 0, behavior: 'smooth' });
});
var catToggle = document.getElementById('catToggle');
var categoryBar = document.getElementById('categoryBar');
catToggle.addEventListener('click', function () {
var _overflow = categoryBar.scrollWidth > categoryBar.clientWidth + 2;
catExpanded = _overflow ? !catExpanded : false;
__shopFoldSet('cat', catExpanded);
var __CAT_BAR_CLOSED_H = 58;
if (window.__foldAnim) {
window.__foldAnim(categoryBar, catExpanded, function () { categoryBar.classList.toggle('expanded', catExpanded); if (window.__catFadeUpdate) window.__catFadeUpdate(); }, { closedMaxHeight: __CAT_BAR_CLOSED_H, extra: 16, dur: 220 });
} else {
categoryBar.classList.toggle('expanded', catExpanded);
try { categoryBar.style.maxHeight = catExpanded ? (categoryBar.scrollHeight + 16) + 'px' : (__CAT_BAR_CLOSED_H + 'px'); } catch (eMH) {}
if (window.__catFadeUpdate) window.__catFadeUpdate();
}
this.classList.toggle('open', catExpanded);
if (!_overflow) { var _ar = this.querySelector('.toggle-arrow'); if (_ar) { _ar.style.transform = 'rotate(0deg)'; setTimeout(function () { if (!catExpanded && _ar) _ar.style.transform = 'rotate(-90deg)'; }, 280); } }
var arrow = this.querySelector('.toggle-arrow');
if (arrow) {
arrow.style.transform = (!_overflow && !catExpanded) ? 'rotate(0deg)' : (catExpanded ? 'rotate(0deg)' : 'rotate(-90deg)');
}
setTimeout(function () { if (window.__fsCatLineUpdate) window.__fsCatLineUpdate(false); if (window.__catFadeUpdate) window.__catFadeUpdate(); }, 50);
});
var __catTogVisTimer = 0;
window.addEventListener('resize', function () {
clearTimeout(__catTogVisTimer);
__catTogVisTimer = setTimeout(function () {
try {
var ca = document.getElementById('categoryBar');
var tg = document.getElementById('catToggle');
if (!ca || !tg) return;
var expanded = ca.classList.contains('expanded');
tg.hidden = !(expanded || ca.scrollWidth > ca.clientWidth + 5);
if (window.__catFadeUpdate) window.__catFadeUpdate();
} catch (e) { if (window.__silent) window.__silent(e); }
}, 150);
});
var subCatToggle = document.getElementById('subCatToggle');
var subCategoryBar = document.getElementById('subCategoryBar');
if (subCatToggle && subCategoryBar) {
subCatToggle.addEventListener('click', function () {
var _subOverflow = subCategoryBar.scrollWidth > subCategoryBar.clientWidth + 2;
subCatExpanded = _subOverflow ? !subCatExpanded : false;
__shopFoldSet('sub', subCatExpanded);
(function () {
var _lh = 0;
try {
var _sc = subCategoryBar.querySelector('.sub-category-tag');
if (_sc) {
var _wasExpanded = subCategoryBar.classList.contains('expanded');
if (_wasExpanded) subCategoryBar.classList.remove('expanded');
var _cs2 = getComputedStyle(subCategoryBar);
var _pad2 = (parseFloat(_cs2.paddingTop) || 0) + (parseFloat(_cs2.paddingBottom) || 0);
var _scH2 = 0;
try { _scH2 = parseFloat(getComputedStyle(_sc).height) || 0; } catch (eH2) { _scH2 = 0; }
if (!(_scH2 > 0)) _scH2 = _sc.offsetHeight || 0;
var _row2 = _scH2;
var _minTop2 = _sc.offsetTop;
var _kids2 = subCategoryBar.children;
for (var _j2 = 0; _j2 < _kids2.length; _j2++) {
var _kj2 = _kids2[_j2];
var _kjs2 = getComputedStyle(_kj2);
if (_kjs2.display === 'none' || _kjs2.position === 'absolute') continue;
if (_kj2.offsetTop <= _minTop2 + 1) {
var _kh2 = 0;
try { _kh2 = parseFloat(getComputedStyle(_kj2).height) || 0; } catch (eK2) { _kh2 = 0; }
if (!(_kh2 > 0)) _kh2 = _kj2.offsetHeight || 0;
if (_kh2 > _row2) _row2 = _kh2;
}
}
_lh = Math.ceil(_pad2 + _row2) + 1;
if (_wasExpanded) subCategoryBar.classList.add('expanded');
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
if (!_lh) _lh = 37;
if (window.__foldAnim) window.__foldAnim(subCategoryBar, subCatExpanded, function () { subCategoryBar.classList.toggle('expanded', subCatExpanded); }, { closedMaxHeight: _lh, extra: 12, dur: 220 });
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
window.addEventListener('DOMContentLoaded', function () {
var kit = window.__modalKit; if (!kit) return;
kit.register(modalMask, { discard: closeModalDiscard, stash: closeModalStash });
var __am = document.getElementById('annModal');
if (__am) {
kit.register(__am, { discard: closeAnnModal, stash: closeAnnModal });
__am.addEventListener('click', function (e) { if (e.target === __am) closeAnnModal(); });
}
kit.register(shareMask, { discard: closeShare, stash: closeShare });
});
var SCROLL_KEY = 'wnzyq_shop_scroll';
window.addEventListener('beforeunload', function () {
localStorage.setItem(SCROLL_KEY, window.scrollY);
});
function __shopBackGuard() {
setTimeout(function () {
try {
var grid = document.getElementById('productGrid');
if (!grid) return;
if (window.__loadFailed || !grid.children.length) {
if (!window.__shopInited) initData();
else renderAll();
}
} catch (err) { if (window.__silent) window.__silent(err); }
}, 60);
}
window.addEventListener('pageshow', function (e) {
if (e.persisted) {
try { if (window.__saveEditingDraft) window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (window.__shopInited && (Date.now() - (window.__lastFetchTime || 0)) > 60000) loadShopHome({ force: false }); } catch (eBS) { if (window.__silent) window.__silent(eBS); }
}
});
window.addEventListener('pageshow', function (e) { if (e.persisted) return; __shopBackGuard(); });
window.addEventListener('popstate', __shopBackGuard);
window.addEventListener('popstate', function () {
setTimeout(function () { try { __applyUrlFilterState(); } catch (ePP) { if (window.__silent) window.__silent(ePP); } }, 90);
});
var savedScroll = parseInt(localStorage.getItem(SCROLL_KEY) || '0', 10);
if (savedScroll > 0) {
setTimeout(function () { window.scrollTo(0, savedScroll); }, 100);
}
(function () {
function setup() {
var cm = window.__ctxMenu; if (!cm) return;
function __cp(text, msg) {
var _t = String(text == null ? '' : text);
if (!_t) { showToast('没有可复制的内容', 'info'); return; }
var _el = window.__ctxMenuLastHit;
var _flash = function () { if (_el && _el.classList) { _el.classList.add('copy-ok-text'); setTimeout(function () { try { _el.classList.remove('copy-ok-text'); } catch (eF) {} }, 1500); } };
if (window.__ctxCopyText) {
var _p = window.__ctxCopyText(_t, msg);
if (_p && typeof _p.then === 'function') _p.then(function (ok) { if (ok) _flash(); });
return;
}
if (window.__shareCopyText && window.__shareCopyText(_t)) { showToast(msg, 'success'); _flash(); }
else { showToast('复制失败，请手动复制', 'error'); }
}
function __copyQr(src) {
var __qrFail = function () {
try { if (window.showToast) window.showToast('复制失败，请长按保存', 'error'); } catch (eF) { if (window.__silent) window.__silent(eF); }
};
var __qrOk = function () {
try { if (window.showToast) window.showToast('二维码已复制', 'success'); } catch (eS) { if (window.__silent) window.__silent(eS); }
};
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
if (/^data:/i.test(s)) {
var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/i.exec(s);
if (!m) { __qrFail(); return; }
var mime = String(m[1] || '').toLowerCase() || 'image/png';
var raw = String(m[3] || '');
var bin = '';
if (m[2]) {
try { bin = atob(raw.replace(/\s+/g, '')); } catch (eB64) { __qrFail(); return; }
} else {
try { bin = decodeURIComponent(raw); } catch (ePc) { bin = raw; }
}
if (!bin) { __qrFail(); return; }
var u8 = new Uint8Array(bin.length);
for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i) & 0xFF;
__qrWrite(new Blob([u8], { type: mime }));
return;
}
if (/^https?:\/\//i.test(s) || s.charAt(0) === '/' || /^blob:/i.test(s)) {
fetch(s, { credentials: 'omit' }).then(function (r) {
if (!r || !r.ok) throw new Error('http ' + (r && r.status));
return r.blob();
}).then(__qrWrite, __qrFail);
return;
}
__qrFail();
} catch (e) { __qrFail(); }
}
window.__copyQrImg = __copyQr;
function __shareProdFn(p) {
return function () {
var url = window.__shopUrl ? window.__shopUrl(p.id) : (window.location.origin + window.location.pathname + '?pid=' + p.id);
if (window.showShareLinkModal) window.showShareLinkModal('分享资源链接', url, (p.title || '') + '，资源链接已复制');
else __cp(url, window.T('copied'));
};
}
function __saveQrFn(p) {
return function () { if (window.__savePosterPng) window.__savePosterPng(p.id, null, p.title, '长按图片识别，查看资源'); };
}
window.__ctxShareProdFn = __shareProdFn;
window.__ctxSaveQrFn = __saveQrFn;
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
var items = [
{ label: '预览大图', fn: function () { window.openLightbox(src); } },
{ label: '复制链接', fn: function () { __cp(src, '图片地址已复制'); } },
{ label: '保存图片', fn: function () {
if (typeof window.__saveImage === 'function') { window.__saveImage(src); return; }
if (window.showToast) window.showToast('图片保存失败', 'error');
} },
{ label: '复制码图', fn: function () { __copyQr(src); } }
];
if (p) {
items.push({ label: '分享资源', fn: __shareProdFn(p) });
items.push({ label: '保存码图', fn: __saveQrFn(p) });
}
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
cm.bind(document, '#productGrid .product-card:not(.card-skeleton)', function (card) {
var pid = Number(card.getAttribute('data-pid') || 0);
var p = (DATA.products || []).find(function (x) { return Number(x.id) === pid; });
if (!p) return [];
if (typeof window.__ctxBuild !== 'function') return [];
var __favNow = !!(window.__favHas && window.__favHas(p.id));
var __gView = [
{ label: '查看详情', fn: function () { card.click(); } }
];
var __gMain = [
{ label: __favNow ? '取消收藏' : '收藏资源', danger: __favNow, fn: function () {
try { var has = window.__favHas ? window.__favHas(p.id) : false; window.__favToggle(p.id, p); if (showToast) showToast(has ? '已取消收藏' : '已收藏', 'success'); } catch (e) {}
} }
];
if (__favNow) {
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
__gMain.push({
label: '移动收藏',
children: _mvKids.length ? _mvKids : [{ label: '暂无别夹', disabled: true }]
});
}
var __gCopy = [
{ label: '复制标题', fn: function () { __cp(p.title || '', '标题已复制'); } },
{ label: '复制链接', fn: function () { __cp(window.__shopUrl ? window.__shopUrl(p.id) : (location.origin + '/shop?pid=' + p.id), '链接已复制'); } },
{ label: '复制分享', fn: function () {
if (window.__ctxCopyText) window.__ctxCopyText('【' + String(p.title || '') + '】' + String.fromCharCode(10) + (window.__shopUrl ? window.__shopUrl(p.id) : (location.origin + '/shop?pid=' + p.id)), '分享文案已复制');
} },
{ label: '复制全文', fn: function () { if (window.__ctxCopyFull) window.__ctxCopyFull(p); } },
{ label: '分享资源', fn: __shareProdFn(p) },
{ label: '保存码图', fn: __saveQrFn(p) }
];
var __gTool = [
{ label: '批量选择', fn: function () { if (window.__batchEnter) window.__batchEnter(card); } },
{ label: '找相似的', fn: function () { if (window.__findSimilar) window.__findSimilar(p); } },
{ label: '加入对比', fn: function () { if (window.__ctxCmpAdd) window.__ctxCmpAdd(p); } }
];
if ((window.__ctxCmpCount ? window.__ctxCmpCount() : 0) >= 2) __gTool.push({ label: '查看对比', fn: function () { if (window.__ctxCmpShow) window.__ctxCmpShow(); } });
return window.__ctxBuild([__gView, __gMain, __gCopy, __gTool]);
});
cm.bind(modalMask, 'img', function (img) { return imgItems(img, currentProduct); });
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
{ label: '复制链接', fn: function () {
if (!link) { if (window.showToast) window.showToast('这张码图没有链接', 'info'); return; }
if (window.__ctxCopy) window.__ctxCopy(link, '链接已复制');
else if (window.showToast) window.showToast('复制失败，请手动复制', 'error');
} },
{ label: '预览大图', fn: function () {
if (window.openLightbox) window.openLightbox(src);
else window.open(src, '_blank');
} }
];
});
cm.bind(modalMask, '.modal-wrap', function (el, e) {
if (e && e.target && e.target.closest && e.target.closest('button, input, textarea, a, select, img, video')) return [];
return textItems(el, currentProduct);
});
}
if (window.__ctxMenu) setup(); else window.addEventListener('DOMContentLoaded', setup);
})();
renderShopInfo();
updateTopbarHeight();
window.showAnnDefault = (typeof showAnnDefault === 'function') ? showAnnDefault : window.showAnnDefault;
initData();
window.addEventListener('storage', function (e) {
if (e.key === 'wnzyq_kf_url_updated') {
__dedupFetch('/api/settings?_t=' + Date.now())
.then(function (r) { return r.ok ? r.json() : null; })
.then(function (res) {
if (res && res.settings) {
window._globalContact = pickContactUrl(res.settings);
window.__contactSub = pickContactSub(res.settings); window.__contactBtn = pickContactBtn(res.settings);
window.__contactQr = res.settings.contact_qr || ''; window.__groupQr = res.settings.group_qr || ''; window.__gzhQr = res.settings.gzh_qr || '';
if (window.__kfPreconnect) window.__kfPreconnect(window._globalContact);
__refreshContactBtnIfOpen();
}
}).catch(function () {});
}
});
var currentView = (function () {
try { var _vq = String(new URLSearchParams(window.location.search).get('view') || ''); if (_vq === 'grid' || _vq === 'list') return _vq; } catch (e0) {}
return localStorage.getItem('wnzyq_shop_view') || 'list';
})();
var _grid = document.getElementById('productGrid');
if (_grid) _grid.classList.toggle('list-view', currentView === 'list');
var __shopFlipper = null;
function __syncViewPressed(view) {
try {
var gb = document.getElementById('viewGridBtn'), lb = document.getElementById('viewListBtn');
if (lb) lb.setAttribute('aria-pressed', view === 'list' ? 'true' : 'false');
if (gb) gb.setAttribute('aria-pressed', view === 'grid' ? 'true' : 'false');
} catch (e) { if (window.__silent) window.__silent(e); }
}
function setShopView(view) {
currentView = view;
localStorage.setItem('wnzyq_shop_view', view);
__syncShopUrl();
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
__syncViewPressed(view);
var hasSkel = grid.querySelectorAll('.card-skeleton').length > 0;
if (hasSkel) renderSkeleton();
__ncSyncLater(grid);
}
function __dropCardCascade() {
try {
var g = document.getElementById('productGrid');
if (!g || !g.children) return;
for (var i = 0; i < g.children.length; i++) {
var el = g.children[i];
if (!el.getAnimations) continue;
el.getAnimations().forEach(function (a) {
if (a && a.animationName === 'wnCasc') { try { a.cancel(); } catch (eC) {} }
});
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
function flipSetShopView(view) {
__dropCardCascade();
window.flipViewSwitch('productGrid', view, {
btnA: 'viewListBtn', btnB: 'viewGridBtn',
flipperKey: '__shopFlipper',
viewClass: 'list-view', viewA: 'list',
storageKey: 'wnzyq_shop_view',
fallbackFn: setShopView,
triggerAnim: triggerViewAnim,
onChange: function (v) {
currentView = v;
__syncShopUrl();
__syncViewPressed(v);
var hasSkel = productGrid.querySelectorAll('.card-skeleton').length > 0;
if (hasSkel) renderSkeleton();
__ncSyncLater(productGrid);
}
});
}
document.getElementById('viewGridBtn').addEventListener('click', function () { flipSetShopView('grid'); });
document.getElementById('viewListBtn').addEventListener('click', function () { flipSetShopView('list'); });
setShopView(currentView);
(function () {
var MK = 'wnzyq_shop_modals';
function isOpenEl(el) {
try {
if (!el || !el.classList) return false;
if (el.classList.contains('mask-closing')) return false;
if (el.classList.contains('open')) return true;
return getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
} catch (e) { return false; }
}
function snapOf(el) {
try {
if (!el) return null;
var id = String(el.id || '');
if (el === modalMask || id === 'modalMask') return { t: 'detail', pid: Number((currentProduct && currentProduct.id) || window.__sharePid || 0) || 0 };
if (id === 'favModal') return { t: 'fav', box: String((window.__favCurrentBoxId && window.__favCurrentBoxId()) || ''), sub: (__favView && __favView.mode === 'subs') ? String(__favView.code || '') : '' };
if (id === 'annModal') return { t: 'ann', id: String((window.__annIdOf ? window.__annIdOf() : '') || '') };
if (id === 'favShareModal') return { t: 'favshare', box: String((window.__favCurrentBoxId && window.__favCurrentBoxId()) || '') };
if (id === 'favQrModal') { var qi = el.querySelector('.fav-qr-img'); var _qLink = String((qi && qi.getAttribute && qi.getAttribute('data-fav-link')) || ''); return { t: 'favqr', link: _qLink, src: _qLink ? '' : String((qi && (qi.currentSrc || qi.src)) || '') }; }
if (el === shareMask || id === 'shareMask') return { t: 'share', url: String((shareLinkText && shareLinkText.textContent) || '') };
if (id === 'kfMask' || el.classList.contains('kf-mask')) return { t: 'kf' };
if (el.classList.contains('lightbox')) { var li = el.querySelector('img'); return { t: 'lightbox', src: String((li && (li.currentSrc || li.src)) || '') }; }
if (el.classList.contains('ctx-cmp-modal')) return { t: 'cmp' };
return null;
} catch (e) { return null; }
}
function collect() {
var out = [], seen = {};
var push = function (el) { var r = snapOf(el); if (!r) return; var k = r.t + '|' + (r.pid || r.id || r.link || r.box || r.src || ''); if (seen[k]) return; seen[k] = 1; out.push(r); };
var st = null;
try { st = (window.__layer && window.__layer.stack) ? window.__layer.stack.slice() : null; } catch (e0) { st = null; }
if (st && st.length) { for (var i = 0; i < st.length; i++) { try { if (isOpenEl(st[i])) push(st[i]); } catch (e1) {} } }
if (!out.length) {
try {
var all = document.querySelectorAll('.modal-mask.open, .share-mask.open, .kf-mask.open, .lightbox.open');
for (var j = 0; j < all.length; j++) push(all[j]);
} catch (e2) {}
}
return out;
}
var __syncT = 0;
function sync() { if (!window.__shopModalsReady) return; try { sessionStorage.setItem(MK, JSON.stringify(collect())); } catch (e) {} }
function schedule() { if (__syncT) return; __syncT = setTimeout(function () { __syncT = 0; sync(); }, 0); }
try { if (window.MutationObserver && document.body) new MutationObserver(schedule).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true }); } catch (eMO) {}
try { window.addEventListener('beforeunload', sync); window.addEventListener('pagehide', sync); } catch (eEV) {}
var __restoreTries = 0;
function needWait() { if (__restoreTries++ < 40) { setTimeout(step, 250); return true; } return false; }
function restoreOnce() {
if (window.__shopModalsRestored) return;
window.__shopModalsRestored = 1;
var isReload = __shopNavIsReload();
var raw = null;
try { raw = isReload ? sessionStorage.getItem(MK) : null; } catch (eR0) {}
window.__shopModalsReady = true;
if (!isReload) { try { sessionStorage.removeItem(MK); } catch (eR1) {} return; }
var list = [];
try { list = JSON.parse(raw || '[]') || []; } catch (eR2) { list = []; }
if (!list || !list.length) return;
var i = 0;
function step() {
try {
while (i < list.length) {
var it = list[i] || {};
if (it.t === 'detail') { i++; continue; }
if (it.t === 'ann') {
if (!((DATA && DATA.announcements) || []).length) { if (needWait()) return; i++; continue; }
if (it.id && window.__annOpenById) window.__annOpenById(it.id); else if (window.openAnnModal) window.openAnnModal();
} else if (it.t === 'fav') {
openFavModal();
if (it.sub) {
try { if (window.__favSubGet && window.__favSubGet(it.sub)) { __favView = { mode: 'subs', code: it.sub }; __renderFavModal(); } } catch (eF1) { if (window.__silent) window.__silent(eF1); }
} else if (it.box) {
try { if (window.__favSetCurrentBoxId) window.__favSetCurrentBoxId(it.box); } catch (eF2) { if (window.__silent) window.__silent(eF2); }
try { __renderFavModal(); } catch (eF3) { if (window.__silent) window.__silent(eF3); }
}
} else if (it.t === 'lightbox') {
if (it.src && window.openLightbox) window.openLightbox(it.src);
} else if (it.t === 'share') {
if (it.url && shareLinkText) shareLinkText.textContent = it.url;
if (shareMask) { __shareShowMask(shareMask); setBodyLock(true); }
try { topShareBtn.classList.add('active'); } catch (eS1) {}
} else if (it.t === 'kf') {
var _kfHas = false;
try { _kfHas = !!(resolveGlobalContact() || __kefuQrArg()); } catch (eK0) { _kfHas = false; }
if (!_kfHas) { if (needWait()) return; i++; continue; }
try { topContactBtn.click(); } catch (eK1) {}
} else if (it.t === 'favshare') {
var __fbOk = true;
try { if (it.box && window.__favSetCurrentBoxId) __fbOk = !!window.__favSetCurrentBoxId(it.box); } catch (eFS0) { __fbOk = false; }
if (__fbOk) { try { __favShareAll(); } catch (eFS1) { if (window.__silent) window.__silent(eFS1); } }
} else if (it.t === 'favqr') {
try {
if (it.link) { __favQrShow(it.link); }
else if (it.src) { var qm = __ensureFavQrModal(); var qw = qm.querySelector('#favQrWrap'); if (qw) qw.innerHTML = '<img class="fav-qr-img" alt="收藏二维码" src="' + it.src + '">'; qm.classList.add('open'); }
} catch (eFQ) { if (window.__silent) window.__silent(eFQ); }
} else if (it.t === 'cmp') {
try { if (window.__ctxCmpShow) window.__ctxCmpShow(); } catch (eC1) {}
}
i++;
}
} catch (eST) { if (window.__silent) window.__silent(eST); }
}
setTimeout(step, 60);
}
window.__shopRestoreModals = restoreOnce;
window.__shopModalsHook = function () { if (window.__shopModalsHooked) return; window.__shopModalsHooked = 1; restoreOnce(); };
try { window.__shopModalsHook(); } catch (eMH0) {}
})();
(function () {
var bar = null, txtEl = null;
function mkBtn(id, cls, label) {
var b = document.createElement('button');
b.type = 'button'; b.id = id; b.className = 'cmp-bar-btn ' + cls; b.textContent = label;
return b;
}
function ensure() {
if (bar && bar.parentNode) return bar;
bar = document.getElementById('cmpBar');
if (bar) { txtEl = document.getElementById('cmpBarText'); return bar; }
bar = document.createElement('div');
bar.id = 'cmpBar';
bar.className = 'cmp-bar';
bar.setAttribute('role', 'region');
bar.setAttribute('aria-label', '资源对比清单');
bar.hidden = true;
txtEl = document.createElement('span');
txtEl.id = 'cmpBarText'; txtEl.className = 'cmp-bar-text';
txtEl.textContent = '已选 0 项';
bar.appendChild(txtEl);
var vb = mkBtn('cmpBarView', 'cmp-bar-view', '查看对比');
vb.setAttribute('aria-label', '查看对比');
vb.addEventListener('click', function () { try { if (window.__ctxCmpShow) window.__ctxCmpShow(); } catch (e1) { if (window.__silent) window.__silent(e1); } });
bar.appendChild(vb);
var cb = mkBtn('cmpBarClear', 'cmp-bar-clear', '清空对比');
cb.setAttribute('aria-label', '清空对比');
cb.addEventListener('click', function () {
try {
if (typeof __ctxCmpWrite === 'function') __ctxCmpWrite([]);
else { try { sessionStorage.removeItem('wnzyq_cmp'); } catch (e2) {} }
try { if (typeof __ctxToast2 === 'function') __ctxToast2('对比已清空', 'info'); else if (window.showToast) window.showToast('对比已清空', 'info'); } catch (e3) {}
sync();
} catch (e4) { if (window.__silent) window.__silent(e4); }
});
bar.appendChild(cb);
try { document.body.appendChild(bar); } catch (e5) { return null; }
return bar;
}
function sync() {
try {
var n = 0;
if (typeof window.__ctxCmpCount === 'function') { n = Number(window.__ctxCmpCount()) || 0; }
else {
try { var _arr = JSON.parse(sessionStorage.getItem('wnzyq_cmp') || '[]'); n = Array.isArray(_arr) ? _arr.filter(function (x) { return x && Number(x.id); }).length : 0; } catch (eC0) { n = 0; }
}
if (!n) {
if (bar) { bar.hidden = true; bar.classList.remove('show'); }
try { document.body.classList.remove('cmp-bar-on'); } catch (e0) {}
return;
}
if (!ensure()) return;
if (txtEl) txtEl.textContent = '已选 ' + n + ' 项';
bar.hidden = false; bar.classList.add('show');
try { document.body.classList.add('cmp-bar-on'); } catch (e1) {}
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__cmpBarSync = sync;
try { sync(); } catch (eS) {}
try {
if (document.readyState === 'complete') setTimeout(sync, 0);
else window.addEventListener('load', function () { setTimeout(sync, 0); });
} catch (eL) {}
})();
(function () {
var grid = document.getElementById('productGrid');
if (!grid) return;
window.__shopProducts = function () { return (DATA && DATA.products) || []; };
window.__shopCurrentProduct = function () { try { return currentProduct || null; } catch (e0) { return null; } };
window.__shopCategories = function () { return (DATA && DATA.categories) || []; };
window.__shopRerender = function () { currentPage = 1; renderProducts(); };
window.__shopOpenDetail = function (pOrId) {
try {
var p = null, nid = 0;
if (pOrId && typeof pOrId === 'object') { p = pOrId; nid = Number(p.id) || 0; }
else { nid = Number(pOrId) || 0; }
if (!nid) return false;
if (!p) {
var pool = (DATA && DATA.products) || [];
for (var i = 0; i < pool.length; i++) { if (Number(pool[i] && pool[i].id) === nid) { p = pool[i]; break; } }
}
if (p) { openModal(p); return true; }
__dedupFetch('/api/products?id=' + encodeURIComponent(nid), { credentials: 'include' })
.then(function (r) { return r.ok ? r.json() : null; })
.then(function (res) {
var full = (res && res.ok && res.product) ? res.product : null;
if (!full) { if (window.showToast) window.showToast('这条资源不在了', 'info'); return; }
openModal(full);
})
.catch(function () { if (window.showToast) window.showToast('这条资源打不开', 'error'); });
return true;
} catch (e) { if (window.__silent) window.__silent(e); return false; }
};
window.__favPostShareFn = __favPostShare;
window.__ctxCopyText = function (text, okMsg) {
var t = String(text == null ? '' : text);
if (!t) { if (window.showToast) window.showToast('没有可复制的内容', 'info'); return Promise.resolve(false); }
var msg = okMsg || '已复制';
var ok = function () { if (window.showToast) window.showToast(msg, 'success'); };
var fail = function () { if (window.showToast) window.showToast('复制失败，请手动复制', 'error'); };
try {
if (typeof window.__copyText === 'function') {
return window.__copyText(t).then(function (done) { if (done) { ok(); return true; } fail(); return false; },
function () { fail(); return false; });
}
if (navigator.clipboard && navigator.clipboard.writeText) {
return navigator.clipboard.writeText(t).then(function () { ok(); return true; }, function () { fail(); return false; });
}
fail(); return Promise.resolve(false);
} catch (e0) { fail(); return Promise.resolve(false); }
};
function cardOf(node) {
try { return node && node.closest ? node.closest('.product-card') : null; } catch (e) { return null; }
}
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
var batch = window.__batch = { on: false, sel: {} };
var barEl = null;
var mo = null;
function selCount() { var n = 0; for (var k in batch.sel) { if (batch.sel[k]) n++; } return n; }
function syncBar() {
if (!barEl) return;
var n = barEl.querySelector('.batch-num');
if (n) n.textContent = '已选 ' + selCount();
}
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
function batchUnfav() {
var ids = [];
for (var k in batch.sel) { if (batch.sel[k]) ids.push(Number(k)); }
if (!ids.length) { if (window.showToast) window.showToast('请先选择资源', 'info'); return; }
var removed = 0;
for (var i = 0; i < ids.length; i++) {
var id = ids[i];
if (window.__favHas && !window.__favHas(id)) continue;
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
barEl.addEventListener('click', function (e) {
var b = e.target && e.target.closest ? e.target.closest('.batch-btn') : null;
if (!b) return;
var act = b.getAttribute('data-act');
if (act === 'fav') batchFav();
else if (act === 'move') batchMove(b);
else if (act === 'unfav') batchUnfav();
});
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
if (seedCard && pidOf(seedCard) !== '0') batch.sel[pidOf(seedCard)] = 1;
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
grid.addEventListener('click', function (e) {
if (!batch.on) return;
var card = cardOf(e.target);
if (!card) {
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
grid.addEventListener('keydown', function (e) {
if (!batch.on) return;
if (e.key !== 'Enter' && e.key !== ' ') return;
var card = cardOf(e.target);
if (!card) return;
e.preventDefault();
e.stopPropagation();
if (card.click) card.click();
}, true);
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
var url = '/api/products?page=1&page_size=0&brief=1';
var req;
try {
req = window.__dedupFetch
? window.__dedupFetch(url, { credentials: 'include' })
: fetch(url, { credentials: 'include' });
} catch (e) { req = fetch(url); }
if (window.showToast) window.showToast('正在找相似资源', 'info');
req.then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) {
var pool = (j && j.list) || [];
var out = [];
var sameCat = [];
for (var i = 0; i < pool.length; i++) {
var x = pool[i];
if (!x) continue;
if (Number(x.id) === Number(p.id)) continue;
if (Number(x.cid) !== Number(p.cid)) continue;
if (x.is_online !== true && x.is_online !== 1) continue;
if (x.is_hidden === true || x.is_hidden === 1) continue;
sameCat.push(x);
var pr = Number(x.price || 0);
if (price > 0) { if (pr < lo || pr > hi) continue; }
else if (pr !== 0) continue;
out.push(x);
}
if (!out.length) out = sameCat;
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
document.addEventListener('keydown', function (e) {
if (e.key !== 'Escape') return;
if (batch.on) { batchExit(); return; }
if (window.__simList) simClear();
}, true);
window.__favExportBox = function (boxId) {
var box = window.__favBoxById ? window.__favBoxById(boxId) : null;
if (!box) { if (window.showToast) window.showToast('收藏夹不见了', 'info'); return; }
var items = (box.items || []).slice();
if (!items.length) { if (window.showToast) window.showToast('该收藏夹暂无内容', 'info'); return; }
items.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
var lines = [];
for (var i = 0; i < items.length; i++) {
var it = items[i] || {};
var title = String(it.title || '');
var pr = Number(it.price || 0);
if (!title) {
var live = null;
try { live = (typeof __favLiveOf === 'function') ? __favLiveOf(it.id) : null; } catch (eL) { live = null; }
if (live) { title = String(live.title || ''); pr = Number(live.price || 0); }
}
if (!title) title = '（资源已下架）';
lines.push((i + 1) + '. ' + title + (pr > 0 ? ('  ¥' + pr) : ''));
}
var text = lines.join('\r\n') + '\r\n';
var safeName = String(box.name || '未命名').replace(/[\\\/:*?"<>|\r\n\t]/g, '').slice(0, 30) || '未命名';
var fileName = '收藏夹-' + safeName + '-' + ymd() + '.txt';
try {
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
window.__ctxShowOriginal = function (id, el) {
var pid = Number(id || 0);
if (!pid && el && el.querySelector) {
var n = el.querySelector('[data-pid]');
if (n) pid = Number(n.getAttribute('data-pid') || 0);
}
try { if (window.closeFavModal) window.closeFavModal(); } catch (e0) {}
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
void target.offsetWidth;
target.classList.add('flash-hit');
setTimeout(function () { target.classList.remove('flash-hit'); }, 2000);
}, 90);
};
})();
window.closeModal = typeof closeModal !== 'undefined' ? closeModal : window.closeModal;
window.closeShare = typeof closeShare !== 'undefined' ? closeShare : window.closeShare;
window.closeAnnModal = typeof closeAnnModal !== 'undefined' ? closeAnnModal : window.closeAnnModal;
window.showAnnDefault = typeof showAnnDefault !== 'undefined' ? showAnnDefault : window.showAnnDefault;
window.loadImg = typeof loadImg !== 'undefined' ? loadImg : window.loadImg;
window.__shopGetData = typeof DATA !== 'undefined' ? function () { return DATA; } : null;
window.__dedupFetch = typeof __dedupFetch !== 'undefined' ? __dedupFetch : window.__dedupFetch;
window.__favShareIdsReset = typeof __favShareIdsReset !== 'undefined' ? __favShareIdsReset : window.__favShareIdsReset;
window.__priceText = typeof __priceText !== 'undefined' ? __priceText : window.__priceText;
if (/[?&]debug=1/.test(location.search)) {
var __needGlobals = ['__dedupFetch', '__favShareIdsReset', '__priceText', 'showToast', 'closeModal', '__shareToast', '__toastTop'];
__needGlobals.forEach(function (k) {
if (typeof window[k] !== 'function') console.error('[挂牌缺失] window.' + k);
});
}
})();
(function () {
function bindBar(bar, getTags) {
if (!bar || bar.__edgeSw) return; bar.__edgeSw = 1;
bar.addEventListener('keydown', function (e) {
var key = e.key;
var isAct = key === 'Enter' || key === ' ' || key === 'Spacebar';
var isMove = key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End';
if (!isAct && !isMove) return;
var tags = (getTags() || []).filter(function (t) { return t && t.offsetParent !== null; });
if (!tags.length) return;
var i = tags.indexOf(document.activeElement);
if (i < 0) return;
if (isAct) {
e.preventDefault();
tags[i].click();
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
if (dx < 0 && !atEnd) return;
if (dx > 0 && !atStart) return;
var tags = getTags(); if (!tags.length) return;
var cur = -1; tags.forEach(function (t, i) { if (t.classList.contains('active')) cur = i; });
var ni = cur + (dx < 0 ? 1 : -1);
if (ni < 0 || ni >= tags.length) return;
window.__barDir = dx < 0 ? 1 : -1;
tags[ni].click();
}, { passive: true });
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
(function () {
var M = window.__motion;
if (!M) return;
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
for (var i = 0; i < boxes.length; i++) boxes[i].value = v[i] || '';
box.dataset.otpValue = v;
boxes.forEach(function (b) { b.classList.toggle('filled', !!b.value); });
}
}
boxes.forEach(function (b) { b.addEventListener('input', function () { pushToInput('otp'); }); });
box.addEventListener('input', function () { pushToInput('otp'); });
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
var price = window.__priceText ? window.__priceText(p.price) : '';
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
try { Object.defineProperty(window, '__shopAllProducts', { get: function () { return (typeof DATA !== 'undefined' && DATA.products) || []; }, configurable: true }); } catch (e) {}
})();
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
(function () {
var tabs = document.getElementById('annTabs');
var fold = document.getElementById('annTabsFold');
var body = document.getElementById('annBody');
if (!tabs || !fold) return;
function syncFold() {
var pills = tabs.children;
var lineH = 0, multi = false;
if (pills.length) {
var _firstH = 0;
try { _firstH = parseFloat(getComputedStyle(pills[0]).height) || 0; } catch (eFH) { _firstH = 0; }
if (!(_firstH > 0)) _firstH = pills[0].offsetHeight || 0;
lineH = Math.ceil(_firstH + 20);
var multi = tabs.scrollWidth > tabs.clientWidth + 2;
}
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
__shopFoldSet('ann', open);
fold.classList.toggle('open', open);
fold.setAttribute('aria-expanded', open ? 'true' : 'false');
var _closed = 0;
try {
var _tcs = getComputedStyle(tabs);
var _tp = (parseFloat(_tcs.paddingTop) || 0) + (parseFloat(_tcs.paddingBottom) || 0);
var _tmh = 0;
for (var _ti = 0; _ti < tabs.children.length; _ti++) {
var _tk = tabs.children[_ti];
var _tks = getComputedStyle(_tk);
if (_tks.position === 'absolute' || _tks.position === 'fixed' || _tks.display === 'none') continue;
var _tkh = 0;
try { _tkh = parseFloat(getComputedStyle(_tk).height) || 0; } catch (eTKH) { _tkh = 0; }
if (!(_tkh > 0)) _tkh = _tk.offsetHeight || 0;
if (_tkh > _tmh) _tmh = _tkh;
}
if (_tmh > 0) _closed = Math.ceil(_tp + _tmh);
} catch (eF0) { if (window.__silent) window.__silent(eF0); }
if (!_closed) _closed = 50;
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
try { if (__shopFoldGet('ann') && fold && !fold.hidden && !tabs.classList.contains('is-open')) fold.click(); } catch (eAF) { if (window.__silent) window.__silent(eAF); }
function syncCenter() {
if (!body) return;
var hasBlock = !!body.querySelector('img,video,table,ul,ol,iframe');
body.classList.toggle('is-center', !hasBlock);
}
if (body && window.MutationObserver) {
try { new MutationObserver(syncCenter).observe(body, { childList: true }); } catch (e) {}
}
syncCenter();
(function () {
window.__bizCtxReady = 1;
var cm = window.__ctxMenu; if (!cm) return;
function cp(t, m) {
var s = String(t == null ? '' : t);
if (!s) { if (window.showToast) window.showToast('没有可复制的内容', 'info'); return; }
if (window.__ctxCopyText) { try { window.__ctxCopyText(s, m || '已复制'); return; } catch (e0) { if (window.__silent) window.__silent(e0); } }
if (window.showToast) window.showToast('复制失败，请手动复制', 'error');
}
window.__ctxCopy = cp;
function shopUrl(qs) { return window.location.origin + '/shop' + (qs ? ('?' + qs) : ''); }
function cpLink(url) {
url = String(url || '');
if (!url) { if (window.showToast) window.showToast('暂无可复制链接', 'info'); return; }
cp(url, '链接已复制');
}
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
function catNameOf(cid, fallback) {
var c = Number(cid) || 0;
if (!c) return '全部';
var cats = window.__shopCategories ? window.__shopCategories() : [];
for (var i = 0; i < cats.length; i++) {
if (Number(cats[i] && cats[i].id) === c) return String(cats[i].name || fallback || '未分类');
}
return String(fallback || '未分类');
}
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
cm.bind(document, '.fav-slot', function (slot) {
var card = slot.querySelector('[data-id]') || slot.querySelector('.product-card[data-pid]') || slot;
var id = Number(card.getAttribute('data-id') || card.getAttribute('data-pid')
|| slot.getAttribute('data-id') || slot.getAttribute('data-pid') || 0);
var titleEl = slot.querySelector('.card-title');
var title = titleEl ? titleEl.textContent.trim() : '';
var priceEl = slot.querySelector('.card-price');
var price = priceEl ? priceEl.textContent.trim() : '';
var items = [];
items.push({ label: '查看详情', fn: function () { var c = slot.querySelector('.product-card') || slot; c.click(); } });
items.push({ label: '看原资源', fn: function () { if (window.__ctxShowOriginal) window.__ctxShowOriginal(id, slot); } });
items.push({ label: '查看来源', fn: function () { if (window.__ctxFavSource) window.__ctxFavSource(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } });
items.push({ sep: true });
items.push({ label: '置顶此卡', fn: function () { if (window.__ctxFavPin) window.__ctxFavPin(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : ''); } });
items.push({ label: '编辑备注', fn: function () {
if (window.__ctxFavNoteEdit) window.__ctxFavNoteEdit(id, window.__favCurrentBoxId ? window.__favCurrentBoxId() : '');
} });
items.push({ sep: true });
if (title) items.push({ label: '复制标题', fn: function () { cp(title, '标题已复制'); } });
if (id) items.push({ label: '复制链接', fn: function () { cpLink(shopUrl('pid=' + id)); } });
items.push({ label: '复制全文', fn: function () {
if (!window.__ctxCopyFull) return;
window.__ctxCopyFull({ id: id, title: title });
} });
items.push({ sep: true });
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
items.push({ sep: true });
items.push({ label: '移出收藏', danger: true, fn: function () {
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
cm.bind(document, '.fav-chip', function (chip) {
var boxId = chip.getAttribute('data-box');
var subCode = chip.getAttribute('data-sub');
var nameEl = chip.querySelector('.fav-chip-name');
var boxObj = boxId && window.__favBoxById ? window.__favBoxById(boxId) : null;
var name = (boxObj && boxObj.name) ? String(boxObj.name) : (nameEl ? nameEl.textContent.trim() : chip.textContent.trim());
if (boxId) {
var __locked = !!(boxObj && boxObj.locked);
var __isDft = window.__ctxFavIsDefault ? window.__ctxFavIsDefault(boxId) : false;
return [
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
{ label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
{ label: '复制链接', fn: function () { favLinkCopy(boxId, name); } },
{ label: '导出清单', fn: function () { if (window.__favExportBox) window.__favExportBox(boxId); } },
{ label: '分享卡片', fn: function () { if (window.__ctxFavCard) window.__ctxFavCard(boxId); } },
{ sep: true },
{ label: '设为默认', fn: function () { if (window.__ctxFavDefault) window.__ctxFavDefault(boxId); } },
{ label: __locked ? '解除锁定' : '锁定此夹', fn: function () {
if (!window.__ctxFavLockToggle || window.__ctxFavLockToggle(boxId) === null) return;
if (window.__renderFavModal) window.__renderFavModal();
} },
{ label: '重排此夹', fn: function () {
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
{ sep: true },
{ label: '清空此夹', danger: true, fn: function () {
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
if (window.showToast) window.showToast('请刷新后重试', 'error');
}
} },
{ label: '删除此夹', danger: true, fn: function () {
var _b = window.__favBoxById ? window.__favBoxById(boxId) : null;
if (_b && _b.locked) { if (window.showToast) window.showToast('该收藏夹已锁定', 'info'); return; }
if (window.__favConfirm) window.__favConfirm('确定删除【' + name + '】？里面的收藏会一起没。', function () {
var gone = window.__favDeleteBox ? window.__favDeleteBox(boxId) : false;
if (window.__renderFavModal) window.__renderFavModal();
if (gone && window.showToast) window.showToast('已删除此夹', 'success');
});
} }
];
}
if (subCode) {
return [
{ label: '查看订阅', fn: function () { chip.click(); } },
{ sep: true },
{ label: '复制链接', fn: function () { cpLink(window.location.origin + '/s/' + encodeURIComponent(String(subCode || ''))); } },
{ label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
{ sep: true },
{ label: '取消订阅', danger: true, fn: function () {
if (window.__favSubRemove) { window.__favSubRemove(subCode); if (window.showToast) window.showToast('已取消订阅', 'success'); if (window.__renderFavModal) window.__renderFavModal(); }
} }
];
}
return [];
});
cm.bind(document, '.category-tag', function (tag) {
var name = tag.textContent.trim();
var cid = Number(tag.getAttribute('data-cid') || 0);
if (!cid) {
var _cats = window.__shopCategories ? window.__shopCategories() : [];
for (var _ci = 0; _ci < _cats.length; _ci++) {
if (String((_cats[_ci] && _cats[_ci].name) || '').trim() === name) { cid = Number(_cats[_ci].id) || 0; break; }
}
}
return [
{ label: '统计数量', fn: function () { if (window.__ctxCatCount) window.__ctxCatCount(cid, name); } },
{ sep: true },
{ label: '只看此类', fn: function () { tag.click(); } },
{ label: '排除此类', fn: function () { if (window.__ctxCatExcl) window.__ctxCatExcl(cid, name); } },
{ sep: true },
{ label: '导出此类', fn: function () { exportCatCsv(cid, name); } },
{ sep: true },
{ label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
{ label: '复制链接', fn: function () { cpLink(catUrl(cid)); } },
{ sep: true },
{ label: '回到全部', fn: function () {
var all = document.querySelector('.category-tag');
if (!all) { if (window.showToast) window.showToast('找不到分类栏', 'info'); return; }
if (all.classList.contains('active')) { if (window.showToast) window.showToast('已经在全部', 'info'); return; }
all.click();
} },
{ label: '收起全部', fn: function () { if (window.__ctxCollapseAll) window.__ctxCollapseAll(); } }
];
});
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
if (hit.id === 'topAnn') return '';
var d = hit.dataset || {};
return d.annId || '';
});
});
cm.bind(document, '#annBody, #annModal .ann-body', function (el) {
if (el && el.closest && el.closest('img, video, button, a, input')) return [];
return annItems(function () {
var bd = el && el.closest ? el.closest('#annBody, .ann-body') : null;
var own = String((bd && bd.dataset && bd.dataset.annId) || '');
if (own) return own;
var act = document.querySelector('#annTabs .ann-tab.active');
if (act && act.dataset) { var _id = String(act.dataset.annId || ''); if (_id) return _id; }
var tt = document.getElementById('annTitleTab');
return String((tt && tt.dataset && tt.dataset.annId) || '');
});
});
cm.bind(document, '.recent-chip:not(.fav-chip)', function (chip) {
var name = chip.textContent.trim();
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
{ label: '复制链接', fn: function () { if (rid) cpLink(shopUrl('pid=' + rid)); } },
{ label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
{ sep: true },
{ label: '移除记录', danger: true, fn: function () {
var ok = window.__recentRemove ? window.__recentRemove(rid) : false;
if (window.showToast) window.showToast(ok ? '已移除记录' : '记录不在了', ok ? 'success' : 'info');
} }
];
});
cm.bind(document, '.cmp-col', function (col) {
if (!col) return [];
var delBtn = col.querySelector('[data-cmp-del]');
var id = Number((delBtn && delBtn.getAttribute('data-cmp-del')) || 0);
var titleEl = col.querySelector('.cmp-t');
var title = titleEl ? String(titleEl.textContent || '').trim() : '';
if (typeof window.__ctxBuild !== 'function') return [];
var __gView = [], __gCopy = [], __gDel = [];
if (id) {
__gView.push({ label: '查看详情', fn: function () {
var mk = null;
try { mk = col.closest ? col.closest('.ctx-cmp-modal') : null; } catch (e) { mk = null; }
if (mk && mk.parentNode) mk.parentNode.removeChild(mk);
if (window.syncBodyLock) window.syncBodyLock();
var live = __ctxLiveProduct(id);
var ok = window.__shopOpenDetail ? window.__shopOpenDetail(live || id) : false;
if (!ok) __ctxToast2('这条资源不在了', 'info');
} });
}
if (title) __gCopy.push({ label: '复制标题', fn: function () { cp(title, '标题已复制'); } });
if (delBtn) __gDel.push({ label: '移出对比', danger: true, fn: function () { delBtn.click(); } });
return window.__ctxBuild([__gView, __gCopy, __gDel]);
});
cm.bind(document, '.lightbox img', function (img) {
var src = img.currentSrc || img.src || '';
if (!src) return [];
if (typeof window.__ctxBuild !== 'function') return [];
var _cpNow = null;
try { _cpNow = (typeof window.__shopCurrentProduct === 'function') ? window.__shopCurrentProduct() : null; } catch (eCP0) { _cpNow = null; }
var p = (_cpNow && _cpNow.id) ? _cpNow : null;
if (!p) {
return window.__ctxBuild([[
{ label: '保存图片', fn: function () {
if (typeof window.__saveImage === 'function') { window.__saveImage(src); return; }
if (window.showToast) window.showToast('图片保存失败', 'error');
} },
{ label: '复制链接', fn: function () { cp(src, '图片地址已复制'); } }
]]);
}
var items = [
{ label: '复制链接', fn: function () { cp(src, '图片地址已复制'); } },
{ label: '保存图片', fn: function () {
if (typeof window.__saveImage === 'function') { window.__saveImage(src); return; }
if (window.showToast) window.showToast('图片保存失败', 'error');
} },
{ label: '复制码图', fn: function () {
if (typeof window.__copyQrImg === 'function') { window.__copyQrImg(src); return; }
if (window.showToast) window.showToast('复制失败，请长按保存', 'error');
} }
];
if (typeof window.__ctxShareProdFn === 'function') items.push({ label: '分享资源', fn: window.__ctxShareProdFn(p) });
if (typeof window.__ctxSaveQrFn === 'function') items.push({ label: '保存码图', fn: window.__ctxSaveQrFn(p) });
return window.__ctxBuild([items]);
});
cm.bind(document, '.wn-dlglink', function (el) {
var link = String((el && el.textContent) || '').trim();
if (!/^https?:\/\//i.test(link)) return [];
if (typeof window.__ctxBuild !== 'function') return [];
return window.__ctxBuild([[
{ label: '复制链接', fn: function () { cp(link, '链接已复制'); } }
]]);
});
})();
function __ctxPad2(n) { n = Number(n) || 0; return n < 10 ? '0' + n : String(n); }
function __ctxYmd(t) {
var d = t ? new Date(Number(t)) : new Date();
return d.getFullYear() + '-' + __ctxPad2(d.getMonth() + 1) + '-' + __ctxPad2(d.getDate());
}
function __ctxToast2(msg, type) {
try { if (window.showToast) window.showToast(msg, type || 'success'); } catch (e) { if (window.__silent) window.__silent(e); }
}
function __ctxEsc(s) {
if (typeof window.escapeHtml === 'function') { try { return window.escapeHtml(String(s == null ? '' : s)); } catch (e) { if (window.__silent) window.__silent(e); } }
return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
});
}
function __ctxFavLink(code) {
return window.location.origin + '/s/' + encodeURIComponent(String(code || ''));
}
function __ctxCatName(cid) {
var c = Number(cid) || 0;
if (!c) return '未分类';
var cats = window.__shopCategories ? window.__shopCategories() : [];
for (var i = 0; i < cats.length; i++) {
if (Number(cats[i] && cats[i].id) === c) return String(cats[i].name || '未分类');
}
return '未分类';
}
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
function __ctxFavFindItem(itemId, boxId) {
var nid = Number(itemId) || 0;
if (!nid) return null;
try {
var st = window.__favStore ? window.__favStore() : null;
if (!st) return null;
var boxes = st.boxes || [], subs = st.subs || [];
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
function __ctxLiveProduct(id) {
var pool = window.__shopProducts ? window.__shopProducts() : [];
var nid = Number(id) || 0;
for (var i = 0; i < pool.length; i++) { if (Number(pool[i] && pool[i].id) === nid) return pool[i]; }
return null;
}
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
try {
sessionStorage.setItem(__CMP_KEY, JSON.stringify((list || []).slice(0, __CMP_MAX)));
try { if (window.__cmpBarSync) window.__cmpBarSync(); } catch (eCB) {}
return true;
}
catch (e) { if (window.__silent) window.__silent(e); return false; }
}
function __ctxCmpCount() { return __ctxCmpRead().length; }
window.__ctxCmpCount = __ctxCmpCount;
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
+ (price > 0 ? ('<div class="cmp-r"><span>价格</span><b>' + __ctxEsc(window.__priceText ? window.__priceText(price) : '') + '</b></div>') : '')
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
function __ctxCopyFull(p, desc) {
var id = Number(p && p.id || 0);
if (!id) { __ctxToast2('这条拿不到', 'info'); return; }
var live = __ctxLiveProduct(id) || {};
var title = String((p && p.title) || live.title || '').trim();
var price = Number((p && p.price != null ? p.price : live.price) || 0);
var d = String(desc == null ? (live.desc || '') : desc).replace(/\s+/g, ' ').trim();
if (d.length > 80) d = d.slice(0, 80) + '…';
var text = '【' + title + '】' + String.fromCharCode(10)
+ (price > 0 ? ('价格：¥' + price + String.fromCharCode(10)) : '')
+ '简介：' + (d || '暂无简介') + String.fromCharCode(10)
+ '链接：' + (window.__shopUrl ? window.__shopUrl(id) : (location.origin + '/shop?pid=' + id));
if (window.__ctxCopyText) window.__ctxCopyText(text, '全文已复制');
else __ctxToast2('复制失败', 'error');
}
window.__ctxCopyFull = __ctxCopyFull;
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
g.fillStyle = '#1976D2'; g.fillRect(0, 0, C, 8);
g.textAlign = 'center'; g.textBaseline = 'middle';
var nm = String(box.name || '收藏夹');
if (nm.length > 14) nm = nm.slice(0, 14) + '…';
g.fillStyle = '#1f2b3a';
g.font = '600 30px system-ui, "Microsoft YaHei", sans-serif';
g.fillText('【' + nm + '】', C / 2, 84);
g.fillStyle = '#6b7684';
g.font = '20px system-ui, "Microsoft YaHei", sans-serif';
g.fillText('共 ' + items.length + ' 条收藏', C / 2, 132);
g.strokeStyle = '#e6ecf3'; g.lineWidth = 2;
g.beginPath(); g.moveTo(48, 168); g.lineTo(C - 48, 168); g.stroke();
g.textAlign = 'left';
g.font = '22px system-ui, "Microsoft YaHei", sans-serif';
var topN = items.slice(0, 3);
for (var i = 0; i < topN.length; i++) {
var __pt = (topN[i] && typeof __ctxLiveProduct === 'function') ? __ctxLiveProduct(topN[i].id) : null;
var t = String((topN[i] && topN[i].title) || (__pt && __pt.title) || '（资源已下架）');
if (t.length > 20) t = t.slice(0, 20) + '…';
g.fillStyle = '#1976D2';
g.fillText((i + 1) + '.', 52, 218 + i * 54);
g.fillStyle = '#1f2b3a';
g.fillText(t, 92, 218 + i * 54);
}
if (items.length > 3) {
g.fillStyle = '#8a97a6';
g.font = '19px system-ui, "Microsoft YaHei", sans-serif';
g.fillText('还有 ' + (items.length - 3) + ' 条', 92, 218 + 3 * 54);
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
if (box.shareCode) { __ctxFavCardPaint(box, items, __ctxFavLink(box.shareCode)); return; }
if (!window.__favPostShareFn) { __ctxFavCardPaint(box, items, ''); return; }
window.__favPostShareFn(box, function (code) {
if (!code) { __ctxFavCardPaint(box, items, ''); return; }
if (window.__favSetBoxShareCode) window.__favSetBoxShareCode(box.id, code);
__ctxFavCardPaint(box, items, __ctxFavLink(code));
});
}
window.__ctxFavCard = __ctxFavCard;
function __ctxFavStat(boxId) {
var box = __ctxFavBoxOf(boxId);
if (!box) { __ctxToast2('收藏夹不见了', 'info'); return; }
var items = box.items || [];
if (!items.length) { __ctxToast2('该收藏夹暂无内容', 'info'); return; }
var n = 0, min = 0, max = 0, cats = {}, m = 0, k;
for (var i = 0; i < items.length; i++) {
var it = items[i] || {};
n++;
var __lc = __favLiveOf(it.id);
var ck = String(Number((__lc && __lc.cid) || it.cid) || 0);
if (!cats[ck]) { cats[ck] = 1; m++; }
var t = Number(it.at) || 0;
if (t > 0) { if (!min || t < min) min = t; if (t > max) max = t; }
}
__ctxToast2('共 ' + n + ' 条 ・ ' + m + ' 个分类 ・ 最早 ' + __ctxYmd(min) + ' ・ 最新 ' + __ctxYmd(max), 'info');
}
window.__ctxFavStat = __ctxFavStat;
function __ctxFavRegroup(boxId) {
var box = __ctxFavBoxOf(boxId);
if (!box) { __ctxToast2('收藏夹不见了', 'info'); return -1; }
var items = (box.items || []).slice();
if (items.length < 2) return items.length;
var groups = {}, order = [], first = {}, i, k;
for (i = 0; i < items.length; i++) {
var __ri = items[i] || {};
var __rl = __favLiveOf(__ri.id);
k = String(Number((__rl && __rl.cid) || __ri.cid) || 0);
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
function __ctxFavSource(itemId, boxId) {
var hit = __ctxFavFindItem(itemId, boxId);
var __pl = __ctxLiveProduct(itemId) || (typeof __favLiveOf === 'function' ? __favLiveOf(itemId) : null);
var cid = Number((__pl && __pl.cid) || (hit && hit.item && hit.item.cid) || 0);
__ctxToast2('来自分类：' + __ctxCatName(cid), 'info');
}
window.__ctxFavSource = __ctxFavSource;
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
