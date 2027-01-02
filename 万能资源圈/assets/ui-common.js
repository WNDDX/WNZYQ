(function () {
if (window.__wnFetchCache) return; window.__wnFetchCache = 1;
var orig = window.fetch ? window.fetch.bind(window) : null;
if (!orig) return;
var cache = new Map(); var MAX = 160;
function clear() { try { cache.clear(); } catch (e) {} }
window.__apiCacheClear = clear;
function parseUrl(input) { try { return new URL(typeof input === 'string' ? input : (input && input.url) || '', location.href); } catch (e) { return null; } }
function skipPath(u, method) {
var p = u.pathname;
if (p === '/api/cron/collect' && method === 'GET' && u.searchParams.get('op') === 'status') return false;
return /^\/api\/(health|install|vitals|track)(\/|$)/.test(p)
|| /^\/api\/brand-icon/.test(p)
|| /^\/api\/cron(\/|$)/.test(p)
|| /^\/api\/admin\/(session|login|logout|install|global-cleanup)(\/|$)/.test(p);
}
window.fetch = function (input, init) {
var u = parseUrl(input);
if (!u || u.origin !== location.origin) return orig(input, init);
var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
var isApi = /^\/api\//.test(u.pathname);
var readPost = '', readOp = '';
if (isApi && method === 'POST' && u.pathname === '/api/admin/external' && init && typeof init.body === 'string') {
var mm = /"op"\s*:\s*"([^"]+)"/.exec(init.body);
if (mm && (mm[1] === 'goods.list' || mm[1] === 'find.one')) { readOp = mm[1]; readPost = String(init.body).replace(/,?"reqId"\s*:\s*"[^"]*"/g, ''); }
}
if (isApi && method !== 'GET' && method !== 'HEAD' && !readPost) {
var noClear = /^\/api\/(track|vitals|health|error)(\/|$)/.test(u.pathname) || u.pathname === '/api/fav/space/init';
if (!noClear) clear();
return orig(input, init);
}
if (!isApi || (method !== 'GET' && !readPost) || skipPath(u, method)) return orig(input, init);
if (init && (init.signal || init.cache === 'no-store' || init.cache === 'no-cache' || init.cache === 'reload')) return orig(input, init);
var key = u.pathname + u.search + (readPost ? '|' + readPost : '');
if (cache.has(key)) {
var hit = cache.get(key);
return Promise.resolve(new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: new Headers(hit.headers) }));
}
return orig(input, init).then(function (res) {
try {
if (!res || !res.ok) return res;
var ct = (res.headers && res.headers.get('content-type')) || '';
if (ct.indexOf('json') === -1) return res;
var meta = { status: res.status, statusText: res.statusText, headers: Array.from(res.headers.entries()) };
return res.clone().text().then(function (txt) {
if (readOp === 'find.one' && /^\s*\{\s*"ok"\s*:\s*false/.test(txt)) return new Response(txt, { status: meta.status, statusText: meta.statusText, headers: new Headers(meta.headers) });
if (cache.size >= MAX) { var k0 = cache.keys().next().value; cache.delete(k0); }
cache.set(key, { body: txt, status: meta.status, statusText: meta.statusText, headers: meta.headers });
return new Response(txt, { status: meta.status, statusText: meta.statusText, headers: new Headers(meta.headers) });
});
} catch (e) { return res; }
});
};
document.addEventListener('click', function (e) {
try {
var t = e.target && e.target.closest ? e.target.closest('button, a, [role="button"], .row-btn, .batch-btn, .empty-clear-btn, .tab, .extc-tab') : null;
if (!t) return;
var txt = ((t.textContent || '') + ' ' + (t.getAttribute('title') || '') + ' ' + (t.getAttribute('aria-label') || '')).trim();
if (/刷新|重试|重新加载|重新获取|重新拉取/.test(txt)) clear();
} catch (e1) {}
}, true);
window.addEventListener('wnzyq:api-cache-clear', clear);
})();
window.__COPY = window.__COPY || {
netFail: '网络异常',
upFail: '上传失败',
delFail: '删除失败',
saveFail: '保存失败',
needRefresh: '操作异常',
saved: '保存成功',
deleted: '删除成功',
restored: '恢复成功',
copied: '复制成功',
noData: '暂无内容',
pickCatFirst: '请先选择',
fold: '展开收起'
};
window.__frag = window.__frag || {
modalHead: function (title, aria) {
return '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1">'
+ '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>'
+ '<h2 class="modal-title">' + (title || '') + '</h2>';
},
footer2: function (primaryId, primaryText, closeText) {
return '<div class="modal-footer"><button type="button" class="btn-blue btn-inline" id="' + primaryId + '">'
+ (primaryText || '确定') + '</button><button type="button" class="modal-close" data-x="1">'
+ (closeText || '关闭') + '</button></div>';
}
};
window.__FOLD_TIP = (window.__COPY && window.__COPY.fold) || '展开收起';
window.__foldTip = function () { return window.__FOLD_TIP; };
window.__setFoldTip = function (el, text) {
var s = text || window.__FOLD_TIP;
if (!el) return s;
try {
el.setAttribute('title', s);
el.setAttribute('aria-label', s);
} catch (e) { if (window.__silent) window.__silent(e); }
return s;
};
window.T = window.T || function (key, vars) {
var s = (window.__COPY && window.__COPY[key]) || key;
if (vars) Object.keys(vars).forEach(function (k) { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]); });
return s;
};
window.__silent = window.__silent || function (e, tag) {
try { if (/(?:^|[?&])debug=1/.test(location.search)) console.warn('[silent]' + (tag ? ' ' + tag : ''), e); } catch (x) {}
try { window.__errLog = window.__errLog || []; window.__errLog.push({ t: Date.now(), kind: 'silent', msg: String((e && e.message) || e).slice(0, 300) }); if (window.__errLog.length > 20) window.__errLog.shift(); } catch (x2) {}
};
window.WN_CONST = window.WN_CONST || { TIMEOUT: 10000, UNDO_MS: 10000, PAGE_SIZE: 20, ADMIN_PAGE_SIZE: 20, IMG_RETRIES: 3, CACHE_SCHEMA: 5 };
(function () {
try {
if (document.getElementById('wn-sprite')) return;
var host = document.body || document.documentElement;
if (!host) return;
var box = document.createElement('div');
box.id = 'wn-sprite';
box.setAttribute('aria-hidden', 'true');
box.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
box.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">'
+ '<symbol id="wn-ico-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></symbol>'
+ '<symbol id="wn-ico-xc" viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="var(--sc-bg)"/><path d="M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4" fill="none" stroke="var(--sc-x)" stroke-width="1.7" stroke-linecap="round"/></symbol>'
+ '<symbol id="wn-ico-bell" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></symbol>'
+ '<symbol id="wn-ico-plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></symbol>'
+ '<symbol id="wn-ico-quote" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5v14"/><path d="M11 8h8"/><path d="M11 12h8"/><path d="M11 16h5"/></symbol>'
+ '<symbol id="wn-ico-hr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/></symbol>'
+ '<symbol id="wn-ico-table" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 10v10"/></symbol>'
+ '<symbol id="wn-ico-align-l" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M4 10h10"/><path d="M4 14h16"/><path d="M4 18h10"/></symbol>'
+ '<symbol id="wn-ico-align-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M7 10h10"/><path d="M4 14h16"/><path d="M7 18h10"/></symbol>'
+ '<symbol id="wn-ico-align-r" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16"/><path d="M10 10h10"/><path d="M4 14h16"/><path d="M10 18h10"/></symbol>'
+ '<symbol id="wn-ico-ul" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><circle cx="4.6" cy="6" r="1.4"/><circle cx="4.6" cy="12" r="1.4"/><circle cx="4.6" cy="18" r="1.4"/></symbol>'
+ '<symbol id="wn-ico-ol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></symbol>'
+ '<symbol id="wn-ico-dot" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="9"/></symbol>'
+ '</svg>';
try { Array.prototype.slice.call(box.querySelectorAll('symbol')).forEach(function (s) { if (document.getElementById(s.id)) s.parentNode.removeChild(s); }); } catch (eS) {}
host.insertBefore(box, host.firstChild);
} catch (e) {}
})();
window.WNApi = (function () {
var inflight = new Map();
function buildUrl(path) {
if (/^https?:/i.test(path)) return path;
if (path.charAt(0) === '/') return path;
return '/api/' + path;
}
function request(path, opts) {
opts = opts || {};
var url = buildUrl(path);
var method = (opts.method || 'GET').toUpperCase();
var isGet = method === 'GET';
var cfg = window.WN_CONST || {};
var timeout = opts.timeout || cfg.TIMEOUT || 10000;
var fopts = { method: method, credentials: opts.credentials || 'include' };
var headers = opts.headers || {};
if (method !== 'GET' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
fopts.headers = headers;
if (opts.body) fopts.body = opts.body;
if (opts.cache) fopts.cache = opts.cache;
var key = url + '|' + (opts.body || '');
if (inflight.has(key)) return inflight.get(key);
function once(isRetry) {
return Promise.race([
fetch(url, fopts),
new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, timeout); })
]).then(function (r) {
if (opts.raw) return r;
if (r.status === 503) {
window.__dbBusy = true; window.__dbBusyAt = Date.now();
if (isGet && !isRetry) {
return new Promise(function (res) { setTimeout(function () { res(once(true)); }, 1200); });
}
if (opts.on503) { try { opts.on503(r); } catch (e) { if (window.__silent) window.__silent(e); } }
}
var ct = r.headers.get('content-type') || '';
if (r.status >= 400 && ct.indexOf('application/json') === -1) {
return { ok: false, msg: window.T('netFail'), _status: r.status };
}
return r.json().then(function (d) {
if (d && typeof d === 'object') d._status = r.status;
if (r.status === 401 && opts.on401) { try { opts.on401(); } catch (e) { if (window.__silent) window.__silent(e); } }
return d;
}).catch(function () {
return r.status === 204 ? { ok: true, _status: 204 } : { ok: false, msg: window.T('netFail'), _status: r.status };
});
}).catch(function (e) {
if (isGet && !isRetry) return once(true);
if (opts.throwOnError) throw e;
var msg = (e && e.message === 'timeout') ? window.T('netFail') : window.T('netFail');
return { ok: false, msg: msg, _net: true };
});
}
var p = once(false).then(function (d) { inflight.delete(key); return d; }, function (e) { inflight.delete(key); throw e; });
inflight.set(key, p);
return p;
}
return { request: request };
})();
function escapeHtml(text) {
if (!text) return '';
return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;
window.__uiCommonLoaded = true;
if ('serviceWorker' in navigator) {
window.addEventListener('load', function () {
navigator.serviceWorker.register('/sw.js').then(function (reg) {
try { reg.update(); } catch (e) { if (window.__silent) window.__silent(e); }
var _swReloaded = false;
navigator.serviceWorker.addEventListener('controllerchange', function () {
if (_swReloaded) return;
_swReloaded = true;
try { if (window.__saveEditingDraft) window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (window.__saveEditingDraft) window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
});
}).catch(function () {});
});
}
(function () {
'use strict';
var KF_QR_FAIL_LIGHT = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Crect width="24" height="24" fill="%23f5f5f5"/%3E%3Cpath d="M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z" fill="%23c3ccd6"/%3E%3Ccircle cx="12" cy="17.5" r="1.7" fill="%23c3ccd6"/%3E%3C/svg%3E';
var KF_QR_FAIL_DARK = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Crect width="24" height="24" fill="%232b3a4c"/%3E%3Cpath d="M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z" fill="%2355697f"/%3E%3Ccircle cx="12" cy="17.5" r="1.7" fill="%2355697f"/%3E%3C/svg%3E';
function KF_QRF() { return document.documentElement.getAttribute('data-theme') === 'dark' ? KF_QR_FAIL_DARK : KF_QR_FAIL_LIGHT; }
var __KF_EXCLUDE_SEL = '.kf-box, .kf-mask, #kfFallback, .modal-mask, .ann-modal, .share-mask, .lightbox, .stat-modal';
var __kfHiddenVideos = [];
function __hideBgVideos(hide) {
try {
document.querySelectorAll('video').forEach(function (v) {
if (v.closest(__KF_EXCLUDE_SEL)) return;
if (hide) {
if (!v.dataset.__kfHid) {
v.dataset.__kfHid = '1';
__kfHiddenVideos.push(v);
try { v.pause(); } catch (e) { if (window.__silent) window.__silent(e); }
v.style.visibility = 'hidden';
v.style.display = 'none';
}
} else if (v.dataset.__kfHid) {
v.dataset.__kfHid = '';
v.style.visibility = '';
v.style.display = '';
}
});
if (!hide) __kfHiddenVideos = [];
} catch (e) { if (window.__silent) window.__silent(e); }
}
window.__kfTipText = function () {
try {
var s = window.__contactSub;
if (typeof s === 'string') return s;
return '长按识别・添加客服';
} catch (e) { return '长按识别・添加客服'; }
};
function __kfTipApply(el, text) {
if (!el) return;
var t = String(text === undefined || text === null ? '' : text).trim();
el.textContent = t;
el.style.display = t ? '' : 'none';
el.hidden = !t;
}
function ensureKfModal() {
if (document.getElementById('kfMask')) return;
var m = document.createElement('div');
m.className = 'kf-mask';
m.id = 'kfMask';
m.innerHTML =
'<div class="kf-box" role="dialog" aria-modal="true" aria-labelledby="kfTitle" tabindex="-1">' +
'<button class="kf-x" id="kfCloseX" data-x="1" type="button" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<div class="kf-title" id="kfTitle">咨询客服</div>' +
'<div class="kf-qr"><img id="kfQrImg" alt="码图" /></div>' +
'<div class="kf-tip" id="kfTip">' + window.__kfTipText() + '</div>' +
'<div class="kf-actions">' +
'<button class="kf-jump" id="kfJumpBtn" type="button">咨询客服</button>' +
'<button class="kf-close" id="kfCloseBtn" type="button">关闭</button>' +
'</div>' +
'</div>';
document.body.appendChild(m);
function close() {
m.classList.remove('open');
__hideBgVideos(false);
try { document.querySelectorAll('video').forEach(function(v){ v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
if (window.syncBodyLock) window.syncBodyLock(); else (document.body.style.overflow = '');
try {
var _op = window.__kfOpener;
window.__kfOpener = null;
if (_op && _op.focus && _op !== document.body && document.documentElement.contains(_op)) _op.focus({ preventScroll: true });
} catch (eF) { if (window.__silent) window.__silent(eF); }
}
m.addEventListener('click', function (e) { if (e.target === m) close(); });
if (window.__modalKit) window.__modalKit.register(m, { discard: close, stash: close });
document.getElementById('kfCloseX').addEventListener('click', close);
document.getElementById('kfCloseBtn').addEventListener('click', close);
document.getElementById('kfJumpBtn').addEventListener('click', function () {
var u = this.getAttribute('data-url') || '';
if (!u) return;
var _now = Date.now();
if (_now - (window.__kfJumpAt || 0) < 1200) return;
window.__kfJumpAt = _now;
try { window.open(u, '_blank'); } catch (e) { if (window.__silent) window.__silent(e); }
});
window.closeContactModal = close;
}
function __kfQrBox(box, want, imgId, titleSel) {
if (!box) return null;
var qr = box.querySelector('.kf-qr');
if (!want) {
if (qr && qr.parentNode) qr.parentNode.removeChild(qr);
return null;
}
if (!qr) {
qr = document.createElement('div');
qr.className = 'kf-qr';
qr.innerHTML = '<img id="' + imgId + '" alt="码图" />';
var title = titleSel ? box.querySelector(titleSel) : null;
if (title && title.parentNode) title.parentNode.insertBefore(qr, title.nextSibling);
else box.insertBefore(qr, box.firstChild);
}
return qr.querySelector('img');
}
window.__kfPreconnect = function (url) {
try {
if (!url || !/^https?:\/\//.test(url)) return;
var origin = new URL(url, location.href).origin;
if (origin === location.origin) return;
if (document.querySelector('link[data-pc-origin="' + origin + '"]')) return;
var lk = document.createElement('link');
lk.rel = 'preconnect'; lk.href = origin;
lk.setAttribute('data-pc-origin', origin);
document.head.appendChild(lk);
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.openContactModal = function (url, qrImg, tip, btnText, opts) {
opts = opts || {};
var _qrLateFn = (typeof opts.qrLate === 'function') ? opts.qrLate : null;
window.__kfPreconnect(url);
try {
var _kfM0 = document.getElementById('kfMask');
if (!_kfM0 || !_kfM0.classList.contains('open')) {
var _ae = document.activeElement;
if (_ae && _ae !== document.body) window.__kfOpener = _ae; else window.__kfOpener = null;
}
} catch (eOP) {}
ensureKfModal();
var _tEl = document.getElementById('kfTitle');
if (_tEl) _tEl.textContent = opts.title || '咨询客服';
var _kfBox = document.querySelector('#kfMask .kf-box');
var img = __kfQrBox(_kfBox, qrImg !== '', 'kfQrImg', '#kfTitle');
var _qrBoxEl = img ? img.parentNode : null;
function __qrBusy(on) {
try { if (_qrBoxEl && _qrBoxEl.classList) _qrBoxEl.classList.toggle('kf-qr-loading', !!on); } catch (e) { if (window.__silent) window.__silent(e); }
}
if (img) {
img.style.opacity = '0';
img.classList.remove('kf-qr-in');
__qrBusy(true);
img.onerror = function () {
if (this.dataset && !this.dataset.__retried && _qrProxied && _qrRaw && /^https?:\/\//i.test(_qrRaw)) {
this.dataset.__retried = '1';
this.src = _qrRaw;
return;
}
this.onerror = null;
this.src = KF_QRF();
if (this.classList) this.classList.add('media-fail');
if (this.dataset) this.dataset.__failed = '1';
img.style.opacity = '';
__qrBusy(false);
};
img.onload = function () {
img.style.opacity = '';
try { if (img.classList) img.classList.remove('media-fail'); } catch (e0) {}
try { if (img.dataset) { delete img.dataset.__failed; } } catch (e1) {}
void img.offsetWidth;
img.classList.add('kf-qr-in');
__qrBusy(false);
};
var _qrSrc = qrImg;
if (qrImg === undefined || qrImg === null) _qrSrc = _qrLateFn ? _qrLateFn() : window.__kefuQrSrc();
var _qrRaw = _qrSrc;
var _qrProxied = false;
if (_qrSrc && /^https?:\/\//i.test(_qrSrc)) {
_qrSrc = (typeof window.__imgSrcProxy === 'function') ? window.__imgSrcProxy(_qrSrc) : ('/api/img-proxy?u=' + encodeURIComponent(_qrSrc));
_qrProxied = true;
}
if (_qrSrc) {
img.src = _qrSrc;
if (img.complete) {
if (img.naturalWidth) { img.style.opacity = ''; void img.offsetWidth; img.classList.add('kf-qr-in'); __qrBusy(false); }
else { img.onerror(); }
}
} else if (qrImg === undefined || qrImg === null) {
var _qrWaitAt = Date.now();
var _qrWait = setInterval(function () {
var _late = _qrLateFn ? _qrLateFn() : window.__kefuQrSrc();
if (_late) {
clearInterval(_qrWait);
_qrRaw = _late;
var _s2 = _late;
if (/^https?:\/\//i.test(_late)) {
_s2 = (typeof window.__imgSrcProxy === 'function') ? window.__imgSrcProxy(_late) : ('/api/img-proxy?u=' + encodeURIComponent(_late));
_qrProxied = true;
}
img.src = _s2;
if (img.complete && img.naturalWidth) { img.style.opacity = ''; img.classList.add('kf-qr-in'); __qrBusy(false); }
return;
}
if (_qrLateFn && _late === '') { clearInterval(_qrWait); __kfQrBox(_kfBox, false, 'kfQrImg', '#kfTitle'); return; }
if (Date.now() - _qrWaitAt > 2000) { clearInterval(_qrWait); __kfQrBox(_kfBox, false, 'kfQrImg', '#kfTitle'); }
}, 150);
} else { img.onerror(); }
if (window.__bindQrLightbox) window.__bindQrLightbox(img);
}
var tipEl = document.getElementById('kfTip');
__kfTipApply(tipEl, (tip === undefined || tip === null) ? window.__kfTipText() : tip);
var btn = document.getElementById('kfJumpBtn');
if (btn) {
btn.style.display = btnText ? '' : 'none'; btn.hidden = !btnText;
btn.textContent = btnText || '';
btn.setAttribute('data-url', btnText ? (url || '') : '');
btn.classList.toggle('kf-jump-green', !!(opts && opts.green));
btn.style.background = (opts && opts.cyan) ? 'var(--brand-cyan)' : '';
}
var mask = document.getElementById('kfMask');
try { if (window.__autoDecorate) window.__autoDecorate(mask); } catch (eAD) { if (window.__silent) window.__silent(eAD); }
if (!mask.classList.contains('open')) {
mask.classList.add('open');
__hideBgVideos(true);
window.lockBodyScroll ? window.lockBodyScroll(true) : (document.body.style.overflow = 'hidden');
}
};
window.__kfFbClose = function () {
var m = document.getElementById('kfFallback');
if (m) m.style.display = 'none';
try { document.querySelectorAll('video').forEach(function (v) { if (v.dataset.__kfFbHid) { v.dataset.__kfFbHid = ''; v.style.visibility = ''; } }); } catch (e) { if (window.__silent) window.__silent(e); }
if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
try {
var _fop = window.__kfFbOpener;
window.__kfFbOpener = null;
if (_fop && _fop.focus && _fop !== document.body && document.documentElement.contains(_fop)) _fop.focus({ preventScroll: true });
} catch (eF) { if (window.__silent) window.__silent(eF); }
};
window.openContactFallback = function (url, opts) {
window.__kfPreconnect(url);
var m = document.getElementById('kfFallback');
if (!m) {
m = document.createElement('div');
m.id = 'kfFallback';
m.className = 'kf-mask';
m.innerHTML =
'<div class="kf-box" role="dialog" aria-modal="true" aria-labelledby="kfFbTitle" tabindex="-1">' +
'<button class="kf-jump" type="button" data-u="" onclick="var u=this.getAttribute(\'data-u\');if(u){var n=Date.now();if(n-(window.__kfJumpAt||0)<1200)return;window.__kfJumpAt=n;window.open(u,\'_blank\');}">咨询客服</button>' +
'<div class="kf-title" id="kfFbTitle">咨询客服</div>' +
'<div class="kf-qr"><img id="kfFallbackImg" alt="客服码图" /></div>' +
'<div class="kf-tip">' + window.__kfTipText() + '</div>' +
'<div class="kf-actions">' +
'<button class="kf-close" type="button" onclick="window.__kfFbClose()">关闭</button>' +
'<button class="kf-x" type="button" aria-label="关闭" onclick="window.__kfFbClose()"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'</div>' +
'</div>';
document.body.appendChild(m);
try { if (window.__autoDecorate) window.__autoDecorate(m); } catch (eAD2) { if (window.__silent) window.__silent(eAD2); }
m.addEventListener('click', function (e) { if (e.target === m) window.__kfFbClose(); });
var fbBtn = m.querySelector('.kf-jump');
if (fbBtn) fbBtn.classList.toggle('kf-jump-green', !!(opts && opts.green));
if (fbBtn) fbBtn.style.background = (opts && opts.cyan) ? 'var(--brand-cyan)' : '';
var im = document.getElementById('kfFallbackImg');
if (im) im.onerror = function () { this.onerror = null; this.classList&&this.classList.add('media-fail'); this.src = KF_QRF(); };
}
var jb = m.querySelector('button[data-u]');
if (jb) jb.setAttribute('data-u', url || '');
var _fbBox = m.querySelector('.kf-box');
var _fbQ = window.__kefuQrSrc() || '';
var im = __kfQrBox(_fbBox, !!_fbQ, 'kfFallbackImg', '.kf-title');
if (im) { if (_fbQ && /^https?:\/\//i.test(_fbQ)) _fbQ = (typeof window.__imgSrcProxy === 'function') ? window.__imgSrcProxy(_fbQ) : ('/api/img-proxy?u=' + encodeURIComponent(_fbQ)); im.onerror = function () { this.onerror = null; if (this.classList) this.classList.add('media-fail'); this.src = KF_QRF(); }; im.src = _fbQ; }
try { document.querySelectorAll('video').forEach(function (v) { if (!v.closest('#kfFallback, .kf-box, .kf-mask, .modal-mask, .ann-modal, .share-mask, .lightbox, .stat-modal')) { v.dataset.__kfFbHid = '1'; try { v.pause(); } catch (e) { if (window.__silent) window.__silent(e); } v.style.visibility = 'hidden'; } }); } catch (e) { if (window.__silent) window.__silent(e); }
try { var _fae = document.activeElement; window.__kfFbOpener = (_fae && _fae !== document.body) ? _fae : null; } catch (eFA) {}
m.style.display = 'flex';
if (window.lockBodyScroll) window.lockBodyScroll(true);
};
var __lbMask = null, __lbScale = 1, __lbStartDist = 0;
window.closeLightbox = function () {
if (!__lbMask) return;
try { __lbMask.querySelectorAll('video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
__lbMask.classList.remove('open');
if (window.syncBodyLock) window.syncBodyLock(); else (document.body.style.overflow = '');
};
window.openLightbox = function (src, group) {
if (!src) return;
try { document.querySelectorAll('video').forEach(function (v) { if (!v.closest('.lightbox')) v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
if (!__lbMask) {
__lbMask = document.createElement('div');
__lbMask.className = 'lightbox';
__lbMask.onclick = function (e) { if (e.target === __lbMask) window.closeLightbox(); };
document.body.appendChild(__lbMask);
if (window.__modalKit) window.__modalKit.register(__lbMask, { discard: window.closeLightbox, stash: window.closeLightbox });
window.__bindSwipeSwitch(__lbMask, function (dir) {
var g = window.__lbGroup; if (!g) return;
var ni = g.idx + dir;
if (ni < 0 || ni >= g.list.length) return;
g.idx = ni; window.__lbDir = dir; window.__lbShow(g.list[g.idx]);
});
__lbMask.__swipeOnMove = function (dx) {
var m = __lbMask.querySelector('img, video');
if (!m) return;
if (!dx) { m.style.transition = 'transform var(--dur-mask) var(--ease-out, ease)'; m.style.transform = ''; return; }
m.style.transition = 'none';
m.style.transform = 'translateX(' + dx + 'px)';
};
}
window.__lbGroup = (group && group.list && group.list.length > 1) ? { list: group.list.slice(), idx: Math.max(0, group.list.indexOf(src)) } : null;
window.__lbFlipFrom = (group && group.from && group.from.getBoundingClientRect) ? group.from : null;
window.__lbShow = function (s) {
__lbMask.querySelectorAll('img, video').forEach(function (n) { n.remove(); });
var isVideo = /\.(mp4|webm|ogv|m3u8)(\?|#|$)/i.test(s) || /video|\.m3u8/i.test(s);
var im = document.createElement(isVideo ? 'video' : 'img');
if (!isVideo) {
im.onerror = function () { this.onerror = null; this.src = (window.WN_MEDIA_FALLBACK || ''); if (this.classList) this.classList.add('media-fail'); };
im.onload = function () {
try {
var vw = window.innerWidth * 0.96, vh = window.innerHeight * 0.92;
var r = Math.min(vw / (this.naturalWidth || 1), vh / (this.naturalHeight || 1));
this.style.width = Math.max(80, Math.round((this.naturalWidth || 1) * r)) + 'px';
this.style.height = Math.max(80, Math.round((this.naturalHeight || 1) * r)) + 'px';
} catch (e0) { if (window.__silent) window.__silent(e0); }
};
}
im.src = s;
if (window.__lbFlipFrom) {
try {
var fr = window.__lbFlipFrom.getBoundingClientRect();
window.__lbFlipFrom = null;
if (fr.width > 10) {
requestAnimationFrame(function () {
var tr = im.getBoundingClientRect();
if (tr.width < 10) return;
im.style.transition = 'none';
im.style.transform = 'translate(' + (fr.left + fr.width / 2 - tr.left - tr.width / 2) + 'px,' + (fr.top + fr.height / 2 - tr.top - tr.height / 2) + 'px) scale(' + (fr.width / tr.width) + ',' + (fr.height / tr.height) + ')';
im.style.opacity = '0.6';
requestAnimationFrame(function () {
im.style.transition = 'transform var(--dur-big) cubic-bezier(.34,1.2,.64,1), opacity var(--dur-mild) ease';
im.style.transform = 'none';
im.style.opacity = '';
setTimeout(function () { im.style.transition = ''; }, 420);
});
});
}
} catch (eFlip) { if (window.__silent) window.__silent(eFlip); }
}
if (isVideo) { im.controls = true; im.autoplay = true; im.playsInline = true; }
im.style.cssText = 'object-fit:contain;border-radius:8px;max-width:96vw;max-height:92vh;transition:transform var(--dur-instant) linear;' + (isVideo ? 'width:min(92vw,1200px);aspect-ratio:16/9;background:#000;' : '');
if (window.__lbDir) { im.style.animation = (window.__lbDir > 0 ? 'lbSlideNext' : 'lbSlidePrev') + ' var(--dur-fold) cubic-bezier(.3,0,.2,1)'; window.__lbDir = 0; }
__lbMask.appendChild(im);
if (window.__lbDir) { im.classList.add(window.__lbDir < 0 ? 'lb-sl-prev' : 'lb-sl-next'); window.__lbDir = 0; }
__lbScale = 1;
};
var x = document.createElement('button');
x.type = 'button'; x.className = 'modal-close-x'; x.innerHTML = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
x.onclick = function (e) { e.stopPropagation(); window.closeLightbox(); };
__lbMask.appendChild(x);
window.__lbShow(src);
window.lockBodyScroll ? window.lockBodyScroll(true) : (document.body.style.overflow = 'hidden');
__lbMask.classList.add('open');
};
document.addEventListener('touchstart', function (e) {
if (window.__flipAnimating) return;
if (!__lbMask || !__lbMask.classList.contains('open')) return;
if (e.touches.length === 2) __lbStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
}, { passive: true });
document.addEventListener('touchmove', function (e) {
if (!__lbMask || !__lbMask.classList.contains('open')) return;
if (e.touches.length === 2 && __lbStartDist > 0) {
var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
__lbScale = Math.min(4, Math.max(1, __lbScale * (d / __lbStartDist)));
var el = __lbMask.querySelector('img, video');
if (el) el.style.transform = 'scale(' + __lbScale + ')';
__lbStartDist = d;
e.preventDefault();
}
}, { passive: false });
document.addEventListener('touchend', function () { if (__lbMask && __lbMask.classList.contains('open')) __lbStartDist = 0; });
document.addEventListener('dblclick', function (e) {
if (window.__flipAnimating) return;
if (!__lbMask || !__lbMask.classList.contains('open')) return;
if (__lbMask.contains(e.target)) { __lbScale = 1; var el = __lbMask.querySelector('img, video'); if (el) el.style.transform = 'scale(1)'; }
});
window.__bindQrLightbox = function (img) {
if (!img || img.dataset.lbBound) return;
img.dataset.lbBound = '1';
img.style.cursor = 'zoom-in';
img.addEventListener('click', function () {
if (img.src && !img.src.startsWith('data:') && img.complete && img.naturalWidth) window.openLightbox(img.currentSrc || img.src);
});
};
window.parseAnnouncements = function (settings, opts) {
opts = opts || {};
var arr = [];
try { arr = JSON.parse(settings.announcements || '[]'); } catch (e) { arr = []; }
if (!Array.isArray(arr)) arr = [];
if (!arr.length && settings.announcement) arr = [{ id: 0, title: '公告', content: String(settings.announcement || ''), hidden: 0, sort: 0, level: 1 }];
if (opts.filterHidden) arr = arr.filter(function (a) { return !a.hidden; });
if (opts.sortLevel) {
arr.sort(function (a, b) { var la = a.level === 1 ? -1 : 0, lb = b.level === 1 ? -1 : 0; if (la !== lb) return la - lb; return (a.sort || 0) - (b.sort || 0); });
} else {
arr.sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
}
return arr;
};
window.__saveImage = function (src) {
try {
fetch(src).then(function (r) {
if (!r.ok) throw new Error('HTTP ' + r.status);
var ct = (r.headers.get('content-type') || '').toLowerCase();
if (ct.indexOf('image/') !== 0) throw new Error('not an image: ' + ct);
return r.blob();
}).then(function (blob) {
if (!blob || !blob.size) throw new Error('empty blob');
var u = URL.createObjectURL(blob);
var a = document.createElement('a');
a.href = u;
a.download = (String(src).split('/').pop() || 'image').split('?')[0] || 'image';
document.body.appendChild(a); a.click(); a.remove();
setTimeout(function () { URL.revokeObjectURL(u); }, 3000);
if (window.showToast) window.showToast('保存成功', 'success');
}).catch(function () {
if (window.showToast) window.showToast('保存失败', 'error');
});
} catch (e) {
if (window.showToast) window.showToast('保存失败', 'error');
}
};
window.flipViewSwitch = function (containerId, view, opts) {
var container = document.getElementById(containerId);
var btnA = document.getElementById(opts.btnA);
var btnB = document.getElementById(opts.btnB);
var flipperKey = opts.flipperKey;
if (!window.FlipAnimator || !container) { opts.fallbackFn(view); return; }
var flipper = window[flipperKey];
if (!flipper || flipper.container !== container) {
flipper = new window.FlipAnimator(container);
window[flipperKey] = flipper;
}
var animated = flipper.flip(function () {
if (view === opts.viewA) {
container.classList.add(opts.viewClass);
if (btnA) btnA.classList.add('active');
if (btnB) btnB.classList.remove('active');
} else {
container.classList.remove(opts.viewClass);
if (btnA) btnA.classList.remove('active');
if (btnB) btnB.classList.add('active');
}
if (opts.storageKey) localStorage.setItem(opts.storageKey, view);
if (opts.onChange) opts.onChange(view);
}, { duration: 300, stagger: 20, maxStagger: 180 });
if (!animated && opts.triggerAnim) opts.triggerAnim(container);
};
window.mediaStable = function (el, isVideo, keepRatio) {
if (!el) return el;
el.classList.add('m-loading');
if (isVideo) el.classList.add('is-video');
function applyRatio(w, h) {
if (!keepRatio && w && h) { try { el.style.aspectRatio = (w / h); } catch (e) { if (window.__silent) window.__silent(e); } }
el.classList.remove('m-loading', 'is-video');
try { el.classList.add('img-in'); } catch (e) { if (window.__silent) window.__silent(e); }
}
if (isVideo) {
el.addEventListener('loadedmetadata', function () { applyRatio(el.videoWidth, el.videoHeight); }, { once: true });
} else {
if (el.complete && el.naturalWidth) applyRatio(el.naturalWidth, el.naturalHeight);
else el.addEventListener('load', function () { applyRatio(el.naturalWidth, el.naturalHeight); }, { once: true });
}
el.addEventListener('error', function () { el.classList.remove('m-loading', 'is-video'); }, { once: true });
return el;
};
window.showAlert = function (msg, title) {
try {
var mask = document.createElement('div');
mask.className = 'modal-mask alert-mask open';
mask.style.cssText = 'position:fixed;inset:0;background:var(--overlay-modal, rgba(0,0,0,0.76));display:flex;align-items:center;justify-content:center;padding:16px;';
mask.innerHTML =
'<div class="modal-box" style="background:var(--card-bg);border-radius:12px;width:100%;max-width:var(--modal-w-md);padding:24px;position:relative;text-align:center;max-height:min(88vh,88dvh);overflow-y:auto;min-height:auto;">' +
'<button type="button" class="modal-close-x" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<div class="modal-title" style="font-size:18px;color:var(--text);margin-bottom:14px;letter-spacing:1px;padding:0 32px;text-align:center;"></div>' +
'<div class="alert-body" style="font-size:14px;color:var(--text-light);line-height:1.7;word-break:break-word;overflow-wrap:anywhere;margin-bottom:20px;text-align:center;"></div>' +
'<div style="display:flex;"><button type="button" class="alert-ok" style="flex:1;border:none;border-radius:10px;height:var(--btn-h,36px);padding:0 12px;background:var(--blue1);color:var(--text-on-brand);font-size:16px;font-weight:600;cursor:pointer;letter-spacing:1.2px;transition:transform var(--dur-fast) var(--ease-press), opacity var(--dur-fast) var(--ease-press);box-shadow:var(--shadow-blue); /* v293（用户 10-04 02:14）：044JS生成阴影收归5档→0 2px 6px rgba(30,136,229,0.25)改var(--shadow-blue) */ -webkit-tap-highlight-color:transparent;">确定</button></div>' +
'</div>';
var titleEl = mask.querySelector('.modal-title');
var bodyEl = mask.querySelector('.alert-body');
if (titleEl) titleEl.textContent = (title == null || title === '') ? '提示' : String(title);
if (bodyEl) bodyEl.textContent = String(msg == null ? '' : msg);
document.body.appendChild(mask);
var close = function () {
if (close.__done) return; close.__done = true;
try { mask.classList.add('mask-closing'); } catch (e0) { if (window.__silent) window.__silent(e0); }
setTimeout(function () {
try { document.body.removeChild(mask); } catch (e) { if (window.__silent) window.__silent(e); }
if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
}, 200);
};
mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
var ok = mask.querySelector('.alert-ok');
if (ok) ok.addEventListener('click', close);
var x = mask.querySelector('.modal-close-x');
if (x) x.addEventListener('click', close);
window.lockBodyScroll ? window.lockBodyScroll(true) : (document.body.style.overflow = 'hidden');
} catch (e) {
try {
if (typeof window.showToast === 'function') { window.showToast(msg, 'info'); return; }
} catch (e2) { if (window.__silent) window.__silent(e2); }
try { console.warn('[提示] ' + msg); } catch (e3) {}
}
};
function __renderShareTip(pEl, tip) {
var s = tip || '复制成功';
pEl.textContent = '';
var i = s.lastIndexOf(' ・ ');
if (i < 0) { pEl.appendChild(document.createTextNode(s)); return; }
var nEl = document.createElement('span');
nEl.style.color = 'var(--ink-link, #1565c0)';
nEl.textContent = s.slice(0, i);
var dEl = document.createElement('span');
dEl.style.color = 'var(--ink-normal, #000)';
dEl.textContent = ' ・ ';
pEl.appendChild(nEl); pEl.appendChild(dEl);
pEl.appendChild(document.createTextNode(s.slice(i + 3)));
}
window.showShareLinkModal = function (title, url, tip) {
try { __shareCopy(url || ''); __shareToast(window.T('copied')); } catch (e0) { if (window.__silent) window.__silent(e0); }
try {
var mask = document.createElement('div');
mask.className = 'share-mask open';
mask.style.cssText = 'position:fixed;inset:0;background:var(--overlay-modal, rgba(0,0,0,0.76));z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;visibility:visible;opacity:1;';
mask.innerHTML =
'<div class="wn-dlgbox" role="dialog" aria-modal="true" aria-labelledby="wnShareTitle" tabindex="-1" style="background:var(--card-bg);border-radius:var(--r-l,12px);position:relative;padding:24px;width:100%;max-width:var(--modal-w-sm,480px);text-align:center;box-shadow:var(--shadow-modal);animation:modalIn var(--dur-slow) var(--spring,ease);">' +
'<button class="modal-close-x" data-share-x type="button" aria-label="关闭" style="position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:50%;border:none;background:var(--danger-bg,#fdecea);color:var(--red-strong,#c62828);font-size:16px; /* v356 条4：×键纳入全站红系 */cursor:pointer;line-height:1;transition:transform var(--dur-fast) var(--ease-press), opacity var(--dur-fast) var(--ease-press);"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<div data-share-title id="wnShareTitle" style="font-size:18px;font-weight:600;color:var(--text);margin-bottom:10px;letter-spacing:1px;padding:0 34px;"></div>' +
'<div data-share-tip style="font-size: 14px;color:var(--gray-mid);margin-bottom:10px;">复制成功</div>' +
'<div data-share-url style="font-size:14px;color:var(--blue1);word-break:break-all;overflow-wrap:anywhere;background:var(--gray-bg);border-radius:8px;padding:10px 12px;margin-bottom:18px;line-height:1.5;"></div>' +
'<button data-share-ok type="button" class="wn-dlgok">确定</button>' +
'</div>';
var tEl = mask.querySelector('[data-share-title]');
var uEl = mask.querySelector('[data-share-url]');
var pEl = mask.querySelector('[data-share-tip]');
if (tEl) tEl.textContent = title || '分享';
if (pEl) __renderShareTip(pEl, tip);
if (uEl) uEl.textContent = url || '';
if (uEl) {
uEl.style.cursor = 'pointer';
uEl.setAttribute('data-tip', '复制链接');
uEl.addEventListener('click', function () {
try { __shareCopy(uEl.textContent || ''); } catch (e) { if (window.__silent) window.__silent(e); }
if (uEl.classList) { uEl.classList.add('copy-ok-text'); setTimeout(function () { try { uEl.classList.remove('copy-ok-text'); } catch (e) { if (window.__silent) window.__silent(e); } }, 1500); }
__shareToast(window.T('copied'));
});
uEl.classList.add('copy-ok-text');
setTimeout(function () { try { uEl.classList.remove('copy-ok-text'); } catch (e) { if (window.__silent) window.__silent(e); } }, 1500);
}
document.body.appendChild(mask);
try { mask.style.setProperty('display', 'flex', 'important'); mask.style.setProperty('visibility', 'visible', 'important'); mask.style.setProperty('opacity', '1', 'important'); } catch (eF0) {}
try {
var _sbox = mask.querySelector('.wn-dlgbox');
if (_sbox) {
_sbox.style.setProperty('display', 'block', 'important');
_sbox.style.setProperty('visibility', 'visible', 'important');
_sbox.style.setProperty('opacity', '1', 'important');
_sbox.style.setProperty('transform', 'none', 'important');
try { _sbox.focus({ preventScroll: true }); } catch (eF2) { if (window.__silent) window.__silent(eF2); }
}
} catch (eF1) {}
try { if (window.__raiseMask) window.__raiseMask(mask); } catch (eRM) { if (window.__silent) window.__silent(eRM); }
function close() {
try { document.body.removeChild(mask); } catch (e) { if (window.__silent) window.__silent(e); }
if (window.syncBodyLock) window.syncBodyLock(); else if (window.lockBodyScroll) window.lockBodyScroll(false);
}
mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
mask.querySelector('[data-share-x]').addEventListener('click', close);
mask.querySelector('[data-share-ok]').addEventListener('click', close);
if (window.__modalKit) window.__modalKit.register(mask, { discard: close, stash: close });
window.lockBodyScroll ? window.lockBodyScroll(true) : (document.body.style.overflow = 'hidden');
} catch (e) { if (window.__silent) window.__silent(e); }
};
function __fallbackCopyText(text) {
var ta = document.createElement('textarea');
ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
document.body.appendChild(ta);
try { ta.focus({ preventScroll: true }); } catch (e) { try { ta.focus(); } catch (e2) { if (window.__silent) window.__silent(e2); } }
ta.select();
var ok = false;
try { ok = document.execCommand('copy'); } catch (e) { if (window.__silent) window.__silent(e); }
document.body.removeChild(ta);
return ok;
}
function __shareCopy(text) {
text = (text == null) ? '' : String(text);
try {
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(text).catch(function () {
try { __fallbackCopyText(text); } catch (e) { if (window.__silent) window.__silent(e); }
});
return true;
}
} catch (e) { if (window.__silent) window.__silent(e); }
return __fallbackCopyText(text);
}
window.__shareCopyText = __shareCopy;
window.__copyText = function (text) {
text = (text == null) ? '' : String(text);
function fb() { try { return !!__fallbackCopyText(text); } catch (e) { if (window.__silent) window.__silent(e); return false; } }
try {
if (navigator.clipboard && navigator.clipboard.writeText) {
return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fb(); });
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
return Promise.resolve(fb());
};
function __shareToast(msg) {
try {
if (typeof window.showToast === 'function') { window.showToast(msg, 'info'); return; }
if (typeof window.toast === 'function') { window.toast(msg, 'success'); return; }
} catch (e) { if (window.__silent) window.__silent(e); }
var t = document.createElement('div');
t.textContent = msg;
t.style.cssText = 'position:fixed;top:' + ((typeof window.__toastTop === 'function') ? window.__toastTop() : 80) + 'px;left:50%;transform:translateX(-50%);color:var(--blue1,#1976D2);background:var(--toast-bg,rgba(255,255,255,0.92));border:1px solid var(--blue2,#64B5F6);border-radius:999px; /* v293（用户 10-04 02:14）：071toast圆角20→999px→跟胶囊形统一 */padding:6px 16px;font-size:12px;line-height:18px;box-shadow:var(--shadow-pop,0 4px 16px rgba(0,0,0,0.14));z-index:100002;pointer-events:none;opacity:0;transition:opacity var(--dur-switch) ease;max-width:90%;text-align:center;';
document.body.appendChild(t);
requestAnimationFrame(function () { t.style.opacity = '1'; });
setTimeout(function () { t.style.opacity = '0'; setTimeout(function () { try { document.body.removeChild(t); } catch (e) { if (window.__silent) window.__silent(e); } }, 300); }, 2000);
}
window.__shareToast = __shareToast;
var __bodyLockCount = 0;
function __scrollableAncestor(el) {
for (var p = el; p && p !== document.body; p = p.parentNode) {
if (p.nodeType !== 1) continue;
var st = getComputedStyle(p);
if (/(auto|scroll)/.test(st.overflowY + st.overflowX) && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2)) return true;
}
return false;
}
var __BLOCK_TOUCH_SEL = '.modal-box,.kf-box,.wn-dlgbox,.modal-inner,.rte-panel,.ann-box,.lightbox,.cp-box,.qr-preview-box,.stat-modal,.picker-panel,.cat-picker-panel';
function __blockTouch(e) {
if (!e.target || !e.target.closest) return;
if (e.target.closest(__BLOCK_TOUCH_SEL)) return;
if (__scrollableAncestor(e.target)) return;
e.preventDefault();
}
function __blockWheel(e) {
return;
}
var __bodyLockCount = 0;
var __touchLocked = false, __wheelLocked = false;
window.lockBodyScroll = function (lock) {
if (lock) {
__bodyLockCount++;
if (__bodyLockCount === 1) {
document.body.style.overflow = 'hidden';
document.documentElement.style.overflow = 'hidden';
if (!__touchLocked) { document.addEventListener('touchmove', __blockTouch, { passive: false }); __touchLocked = true; }
if (!__wheelLocked) { document.addEventListener('wheel', __blockWheel, { passive: false }); __wheelLocked = true; }
}
} else {
__bodyLockCount = Math.max(0, __bodyLockCount - 1);
if (__bodyLockCount === 0) {
document.body.style.overflow = '';
document.documentElement.style.overflow = '';
if (__touchLocked) { document.removeEventListener('touchmove', __blockTouch); __touchLocked = false; }
if (__wheelLocked) { document.removeEventListener('wheel', __blockWheel); __wheelLocked = false; }
}
}
};
var __prevModalOpen = false;
window.syncBodyLock = function () {
var open = !!document.querySelector('.modal-mask.open,.kf-mask.open,.share-mask.open,.lightbox-mask.open,.alert-mask.open,.lightbox.open,.cp-mask.open,.qr-preview-mask.open,.ann-mask.open,.stat-modal.open,.picker-panel.open,.cat-picker-panel.open');
if (open !== __prevModalOpen) {
if (open) {
document.body.style.overflow = 'hidden';
document.documentElement.style.overflow = 'hidden';
if (!__touchLocked) { document.addEventListener('touchmove', __blockTouch, { passive: false }); __touchLocked = true; }
if (!__wheelLocked) { document.addEventListener('wheel', __blockWheel, { passive: false }); __wheelLocked = true; }
} else {
document.body.style.overflow = '';
document.documentElement.style.overflow = '';
if (__touchLocked) { document.removeEventListener('touchmove', __blockTouch); __touchLocked = false; }
if (__wheelLocked) { document.removeEventListener('wheel', __blockWheel); __wheelLocked = false; }
__bodyLockCount = 0;
}
}
if (open !== __prevModalOpen) { try { if (window.__hideUiTip) window.__hideUiTip(); } catch (e0) { if (window.__silent) window.__silent(e0); } }
__prevModalOpen = open;
};
try {
var __lockT = 0;
var __lockObserver = new MutationObserver(function () {
try { if (window.__syncPopOrigins) window.__syncPopOrigins(); } catch (eP) { if (window.__silent) window.__silent(eP); }
clearTimeout(__lockT);
__lockT = setTimeout(function () { window.syncBodyLock(); }, 30);
});
__lockObserver.observe(document.documentElement, { subtree: true, childList: true, attributeFilter: ['class'] });
} catch (e) { if (window.__silent) window.__silent(e); }
window.addEventListener('pageshow', function (e) {
if (e.persisted) {
try { if (window.__saveEditingDraft) window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
}
});
window.buildUniPager = function (container, opts) {
if (!container) return;
opts = opts || {};
var page = opts.page || 1;
var totalPages = opts.totalPages || 1;
var onPage = typeof opts.onPage === 'function' ? opts.onPage : function () {};
var unit = opts.unit || '条';
var total = (typeof opts.total === 'number' && !isNaN(opts.total)) ? opts.total : null;
container.className = 'uni-pager';
container.innerHTML = '';
if (totalPages <= 1) { container.style.display = 'none'; return { setPage: function () {} }; }
container.style.display = '';
var prev = document.createElement('button');
prev.type = 'button'; prev.className = 'pg-btn'; prev.textContent = '上一页';
var info = document.createElement('span');
info.className = 'pg-info';
info.setAttribute('role', 'status'); info.setAttribute('aria-live', 'polite');
var jump = document.createElement('span');
jump.className = 'pg-jump';
var input = document.createElement('input');
input.type = 'number'; input.min = '1'; input.max = String(totalPages);
input.setAttribute('inputmode', 'numeric'); input.setAttribute('aria-label', '跳转页码');
var goBtn = document.createElement('button');
goBtn.type = 'button'; goBtn.textContent = '跳转';
var next = document.createElement('button');
next.type = 'button'; next.className = 'pg-btn'; next.textContent = '下一页';
jump.appendChild(input); jump.appendChild(goBtn);
var main = document.createElement('span');
main.className = 'pg-main';
main.appendChild(prev); main.appendChild(info); main.appendChild(next);
container.appendChild(main); container.appendChild(jump);
function render() {
prev.disabled = page <= 1;
next.disabled = page >= totalPages;
info.textContent = '第 ' + page + ' 页・共 ' + totalPages + ' 页' + (total !== null ? '・' + total + ' ' + unit : '');
input.value = page;
input.max = String(totalPages);
}
function go(p) {
p = parseInt(p, 10);
if (isNaN(p)) return;
p = Math.min(Math.max(p, 1), totalPages);
if (p === page) { input.value = page; return; }
page = p; render(); onPage(page);
}
var pendingJump = null;
prev.addEventListener('click', function () { go(page - 1); });
next.addEventListener('click', function () { go(page + 1); });
goBtn.addEventListener('mousedown', function () { pendingJump = input.value; });
goBtn.addEventListener('click', function () { go(pendingJump !== null ? pendingJump : input.value); pendingJump = null; });
input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pendingJump = null; go(input.value); } });
input.addEventListener('blur', function () { var v = parseInt(input.value, 10); if (isNaN(v) || v < 1 || v > totalPages) input.value = page; });
render();
return {
setPage: function (p) {
p = parseInt(p, 10);
if (isNaN(p)) return;
page = Math.min(Math.max(p, 1), totalPages);
render();
}
};
};
window.LIST_PAGE_SIZE = (window.WN_CONST && window.WN_CONST.ADMIN_PAGE_SIZE) || 20;
window.__slicePage = function (list, page, size) {
var arr = list || [];
size = Math.max(1, size || window.LIST_PAGE_SIZE);
var total = arr.length;
var totalPages = Math.max(1, Math.ceil(total / size));
page = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
return {
items: arr.slice((page - 1) * size, page * size),
page: page, totalPages: totalPages, total: total, size: size
};
};
window.makeListPager = function (opts) {
opts = opts || {};
var rows = opts.rows || [];
var size = Math.max(1, opts.size || window.LIST_PAGE_SIZE);
var cur = Math.max(1, parseInt(opts.page, 10) || 1);
var state = { page: cur, total: rows.length, totalPages: 1 };
function paint() {
var st = window.__slicePage(rows, state.page, size);
state.page = st.page; state.total = st.total; state.totalPages = st.totalPages;
if (typeof opts.render === 'function') opts.render(st.items, st);
if (opts.pager && window.buildUniPager) {
window.buildUniPager(opts.pager, {
page: st.page, totalPages: st.totalPages, total: st.total, unit: opts.unit || '条',
onPage: function (p) { state.page = p; paint(); }
});
}
return st;
}
if (opts.body) opts.body.innerHTML = '';
paint();
return {
state: state,
go: function (p) { state.page = p; paint(); },
setRows: function (r, keepPage) { rows = r || []; if (!keepPage) state.page = 1; paint(); },
refresh: paint
};
};
window.pagerBox = function (id) {
return '<div class="uni-pager" id="' + id + '"></div>';
};
})();
window.jumpTo = function (href) {
if (!href) return;
var reduced = false;
try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { if (window.__silent) window.__silent(e); }
if (reduced) { window.location.href = href; return; }
window.location.href = href;
};
window.bjToday = function (offsetDays) { return new Date(Date.now() + 8 * 3600 * 1000 + (Number(offsetDays) || 0) * 86400000).toISOString().slice(0, 10); };
window.bjNow = function (offsetDays) { return new Date(Date.now() + 8 * 3600 * 1000 + (Number(offsetDays) || 0) * 86400000).toISOString().slice(0, 19).replace('T', ' '); };
window.bjFromMs = function (ms) { return new Date(Number(ms) + 8 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '); };
window.LS_KEYS = {
'wnzyq_recent': '最近浏览的 id 数组（v7.6 封顶 100）',
'wnzyq_fav': '收藏夹 + 订阅的本地镜像（v7.6 起只存 id 指针；云端单空间上限 480KB）',
'wnzyq_fav_cur': '当前选中的自建收藏夹 id',
'wnzyq_fav_default': '默认收藏夹 id（点星直接进它）',
'wnzyq_fav_fold': '收藏夹/订阅胶囊行的折叠状态（展开 true / 收起 false）',
'wnzyq_fav_sort': '每个收藏夹的排序口径（time / name / cat）',
'wnzyq_shop_view': '资源页视图模式（list / grid）',
'wnzyq_shop_category': '资源页当前一级分类 id',
'wnzyq_shop_search': '资源页当前搜索词',
'wnzyq_shop_search_hist': '资源页搜索历史（pushSearchHist，封顶 8 条）',
'wnzyq_shop_scroll': '资源页滚动位置（返回时复位）',
'wnzyq_shop_data': '资源页列表首屏缓存（加速二次进入）',
'wnzyq_skel_hint': '骨架屏数量提示（{k,t,at}，预估首屏卡片数）',
'wnzyq_ann_read3': '公告已读指纹（sha 指纹数组，v7.6 封顶 200）',
'wnzyq_ann_read': '① 兼容旧键：老访客的公告已读（只读一次迁移，不再写入）',
'wnzyq_ann_seen': '① 兼容旧键：老访客的公告已读（只读一次迁移，不再写入）',
'wnzyq_ann_date': '今天是否已弹过公告（按日期字符串）',
'wnzyq_ann_session': '本次会话内公告是否已弹过（防同会话反复弹）',
'wnzyq_visits': '访客累计访问次数（数字）',
'wnzyq_last_user': '上次登录后台的账号名（登录框回填）',
'wnzyq_login_at': '上次登录时间戳（会话过期提示用）',
'wnzyq_gid': '匿名空间 id（v7.1 收藏/订阅云端同步的身份 cookie 镜像）',
'wnzyq_cmp': '资源对比清单（sessionStorage，最多 3 个）',
'wnzyq_unlock_': '「解锁资源」缓存，键名拼成 wnzyq_unlock_<pid>_<vid>（按资源/类型分别记）',
'wnzyq_a2d_ok': '添加到桌面：用户已同意过，不再提示',
'wnzyq_a2d_never': '添加到桌面：用户选了「不再提示」',
'wnzyq_kf_url_updated': '客服跳转链接最后一次更新时间戳（后台改完用来失效前台缓存）',
'wnzyq_rte_expand_guide': '富文本工具栏「可展开」引导是否已看过',
'wnzyq_autocheck_day': '系统体检自动跑批的日期（同一天只自动跑一次）',
'wnzyq_syscheck_alert': '体检异常提示（{day,n}，同一天只提示一次）',
'wnzyq_admin_product_view': '后台资源列表视图模式（list / grid）',
'wnzyq_admin_filter': '后台资源列表筛选条件（注意：不落盘，刷新后会被记忆值盖回旧筛选）',
'wnzyq_admin_search_hist': '后台资源搜索历史（封顶 8 条）',
'wnzyq_admin_scroll_y': '后台列表滚动位置',
'wnzyq_admin_last_seen': '后台「最近有新数据」红点用的上次查看时间',
'wnzyq_admin_bindings': '绑定关系缓存（sessionStorage，避免重复拉取）',
'wnzyq_admin_data': '后台首页数据缓存（sessionStorage，先渲染再回填）',
'wnzyq_editing_draft': '编辑资源未保存草稿（会话过期/误关后可恢复）',
'wnzyq_variant_draft': '类型变体编辑的暂存草稿',
'wnzyq_filter_mem': '后台列表筛选记忆（sessionStorage）',
'wnzyq_import_hist': '批量导入历史记录（封顶 10 条）',
'wnzyq_thumb_ok': '已确认「有小图」的封面 URL 清单（封顶 500，避免反复 HEAD 探测）'
};
window.__jumpAvatarState = null;
window.jumpAvatar = function (el) {
try {
var href = '';
try { href = (el && el.getAttribute) ? String(el.getAttribute('href') || '') : ''; } catch (e0) {}
if (!href) href = '/shop';
var now = Date.now();
var st = window.__jumpAvatarState;
if (st && st.href === href && (now - st.at) <= 2500) {
window.__jumpAvatarState = null;
if (window.jumpTo) window.jumpTo(href); else window.location.href = href;
return;
}
window.__jumpAvatarState = { href: href, at: now };
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.addEventListener('pageshow', function (e) {
if (e.persisted && document.body && document.body.style.opacity === '0') { document.body.style.opacity = '1'; document.body.style.transition = ''; }
});
window.__modalKit = (function () {
var stack = [];
var reg = [];
var __navLast = -1, __navSuppress = 0, __navBack = 0, __navT = 0, __navSent = 0;
function __navTick() {
var cur = stack.length;
if (__navLast < 0) { __navLast = cur; return; }
if (cur > __navLast) {
for (var i = 0; i < cur - __navLast; i++) { try { history.pushState({ __modalNav: 1 }, '', location.href); } catch (e) { if (window.__silent) window.__silent(e); } }
__navSent += cur - __navLast;
} else if (cur < __navLast) {
var drop = __navLast - cur;
if (__navSuppress > 0) {
var used = Math.min(drop, __navSuppress);
__navSuppress -= used; __navSent = Math.max(0, __navSent - used); drop -= used;
}
var backs = Math.min(drop, __navSent);
if (backs > 0 && cur === 0) { __navBack += backs; __navSent -= backs; for (var j = 0; j < backs; j++) { try { history.back(); } catch (e) { if (window.__silent) window.__silent(e); } } }
else if (backs > 0) { __navSent -= backs; }
}
__navLast = cur;
}
window.addEventListener('popstate', function () {
if (__navBack > 0) { __navBack--; return; }
if (window.__layer && window.__layer.top) {
var __t = window.__layer.top();
if (__t) {
__navSuppress++;
if (window.__closeMaskTop) window.__closeMaskTop(__t, { keep: true }); else close(__t, 'stash');
return;
}
}
if (stack.length) { __navSuppress++; close(stack[stack.length - 1], 'stash'); }
});
function entry(m) { for (var i = 0; i < reg.length; i++) if (reg[i].mask === m) return reg[i]; return null; }
function sync(m) {
var open = !!(m.classList && m.classList.contains('open'));
var idx = stack.indexOf(m);
if (open && idx < 0) stack.push(m);
else if (!open && idx >= 0) stack.splice(idx, 1);
if (!open && window.__btnIdle) {
try {
m.querySelectorAll('.btn-spin').forEach(function (sp) {
var b = sp.closest && sp.closest('button');
if (b) window.__btnIdle(b);
});
} catch (e2) { if (window.__silent) window.__silent(e2); }
}
clearTimeout(__navT); __navT = setTimeout(__navTick, 60);
}
function register(mask, handlers) {
if (!mask || entry(mask)) return;
reg.push({ mask: mask, discard: handlers && handlers.discard, stash: handlers && handlers.stash });
try { new MutationObserver(function () { sync(mask); }).observe(mask, { attributes: true, attributeFilter: ['class'] }); } catch (e) { if (window.__silent) window.__silent(e); }
sync(mask);
}
function close(mask, mode) {
var h = entry(mask);
if (!h) return;
var fn = mode === 'discard' ? (h.discard || h.stash) : (h.stash || h.discard);
try { if (fn) fn.call(mask, mask); } catch (err) { if (window.__silent) window.__silent(err); }
try { mask.classList.remove('open'); } catch (e) { if (window.__silent) window.__silent(e); }
try { mask.querySelectorAll('video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); }
}
return { register: register, close: close, stack: stack };
})();
window.__layer = (function () {
var CLS = ['modal-mask', 'share-mask', 'kf-mask', 'lightbox', 'cp-mask', 'stat-modal'];
var stack = [];
var busy = false;
function kind(m) {
if (!m || !m.classList) return '';
for (var i = 0; i < CLS.length; i++) { if (m.classList.contains(CLS[i])) return CLS[i]; }
return '';
}
function isOpen(m) {
if (!kind(m)) return false;
if (m.classList.contains('mask-closing')) return false;
if (m.classList.contains('open')) return true;
try { return getComputedStyle(m).display !== 'none' && m.getClientRects().length > 0; } catch (e) { return false; }
}
function idxOf(m) { for (var i = 0; i < stack.length; i++) { if (stack[i] === m) return i; } return -1; }
function zBase(k) { return k === 'lightbox' ? 100000 : (k === 'kf-mask' ? 9000 : 5000); }
function floorOf(m) {
if (m.__zFloor === undefined) {
var z = 0;
try { z = parseInt(getComputedStyle(m).zIndex, 10); } catch (e) {}
m.__zFloor = (isFinite(z) && z > 0) ? z : 0;
}
return m.__zFloor;
}
function normalize() {
var prev = 4990;
for (var i = 0; i < stack.length; i++) {
var m = stack[i], k = kind(m);
var z = Math.max(floorOf(m), zBase(k) === 100000 ? 100000 : 5000, prev + 10);
prev = z;
try { m.style.setProperty('z-index', String(z), 'important'); } catch (e) {}
}
}
function scan() {
if (busy) return;
busy = true;
try {
var sel = CLS.map(function (c) { return '.' + c; }).join(',');
var all = document.querySelectorAll(sel);
for (var i = 0; i < all.length; i++) {
if (idxOf(all[i]) < 0 && isOpen(all[i])) stack.push(all[i]);
}
for (var j = stack.length - 1; j >= 0; j--) {
var m0 = stack[j];
if (!document.documentElement.contains(m0) || !isOpen(m0)) stack.splice(j, 1);
}
normalize();
} finally { busy = false; }
}
function top() { scan(); return stack.length ? stack[stack.length - 1] : null; }
function isTop(m) { return top() === m; }
function drop(m) { var i = idxOf(m); if (i >= 0) stack.splice(i, 1); normalize(); }
function note(m) {
if (!m || m.nodeType !== 1 || idxOf(m) >= 0) return;
if (!isOpen(m)) return;
stack.push(m);
normalize();
}
return { stack: stack, scan: scan, top: top, isTop: isTop, drop: drop, normalize: normalize, kind: kind, isOpen: isOpen, note: note };
})();
(function () {
if (!window.MutationObserver || !document.body) return;
try {
var __lt = 0;
new MutationObserver(function (list) {
try {
for (var i = 0; i < list.length; i++) {
var rec = list[i];
if (rec.type === 'attributes') window.__layer.note(rec.target);
else if (rec.type === 'childList') {
for (var k = 0; k < rec.addedNodes.length; k++) window.__layer.note(rec.addedNodes[k]);
}
}
} catch (eN) { if (window.__silent) window.__silent(eN); }
if (__lt) return;
__lt = setTimeout(function () {
__lt = 0;
try { window.__layer.scan(); } catch (e) { if (window.__silent) window.__silent(e); }
}, 0);
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
} catch (e) {}
})();
window.__reuseIfOpen = function (el) {
var m = (typeof el === 'string') ? document.getElementById(el) : el;
if (!m || !m.classList || !m.classList.contains('open')) return null;
try { if (window.__layer) window.__layer.scan(); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (window.__raiseMask) window.__raiseMask(m); } catch (e2) { if (window.__silent) window.__silent(e2); }
return m;
};
window.__softRefresh = function (host, fn) {
if (!host || typeof fn !== 'function') return fn && fn();
var saved = [], i = 0;
var list = [host].concat(Array.prototype.slice.call(host.querySelectorAll('.modal-box, .form, .extc-body, .logs-body, .imp-log, .rc-body, .table-scroll, [data-scroll]')));
list.forEach(function (el) {
if (el && (el.scrollTop || el.scrollLeft)) saved.push([el, el.scrollTop, el.scrollLeft, i++]);
});
var af = document.activeElement, afId = (af && af.id) || '';
try { return fn(); } finally {
try {
saved.forEach(function (s) { s[0].scrollTop = s[1]; s[0].scrollLeft = s[2]; });
if (af && document.contains(af) && af !== document.activeElement && af.focus) { af.focus({ preventScroll: true }); }
else if (afId && !document.contains(af)) { var again = document.getElementById(afId); if (again && again.focus) again.focus({ preventScroll: true }); }
} catch (e) { if (window.__silent) window.__silent(e); }
}
};
window.__keepChecks = function (host, sel) {
sel = sel || 'input[type=checkbox]';
var on = {};
try {
Array.prototype.forEach.call(host.querySelectorAll(sel), function (c) {
if (c.checked) on[c.getAttribute('data-id') || c.getAttribute('data-key') || c.id || ''] = 1;
});
} catch (e) {}
return function restore() {
try {
Array.prototype.forEach.call(host.querySelectorAll(sel), function (c) {
var k = c.getAttribute('data-id') || c.getAttribute('data-key') || c.id || '';
if (k && on[k]) c.checked = true;
});
} catch (e2) {}
};
};
window.__maskStash = (function () {
var box = {};
function take(id) {
var m = box[id];
if (m && m.parentNode) return m;
delete box[id];
return null;
}
function reopen(m) {
if (!m) return;
m.style.display = '';
requestAnimationFrame(function () { m.classList.add('open'); });
try { if (window.lockBodyScroll) window.lockBodyScroll(true); } catch (e) {}
try { if (window.syncBodyLock) window.syncBodyLock(); } catch (e2) {}
try { var xb = m.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (e3) {}
}
function closeOrStash(mask, drop, label, key) {
if (!mask) return;
var k = key || mask.id;
if (drop) {
delete box[k];
mask.classList.remove('open');
setTimeout(function () { try { if (mask.parentNode) mask.remove(); } catch (e) {} try { if (window.syncBodyLock) window.syncBodyLock(); } catch (e2) {} }, 200);
return;
}
box[k] = mask;
mask.classList.remove('open');
mask.style.display = 'none';
try { if (window.syncBodyLock) window.syncBodyLock(); } catch (e) {}
try {
if (window.showToast) window.showToast('数据暂存', 'success');
else if (window.uiToast) window.uiToast('数据暂存', 'success');
} catch (e2) {}
}
function stashed(id) { return !!box[id]; }
return { take: take, reopen: reopen, closeOrStash: closeOrStash, stashed: stashed, _box: box };
})();
window.pushSearchHist = function (key, kw) {
kw = (kw || '').trim(); if (!kw) return;
try {
var arr = JSON.parse(localStorage.getItem(key) || '[]');
for (var i = 0; i < arr.length; i++) if (arr[i] === kw) { arr.splice(i, 1); break; }
arr.unshift(kw);
if (arr.length > 8) arr.length = 8;
localStorage.setItem(key, JSON.stringify(arr));
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.bindSearchHist = function (wrap, input, key) {
if (!wrap || !input || !window.__uiCommonLoaded) return;
var box = document.createElement('div');
box.className = 'search-hist';
box.style.display = 'none';
wrap.appendChild(box);
function getArr() { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } }
function setArr(a) { try { localStorage.setItem(key, JSON.stringify(a)); } catch (e) { if (window.__silent) window.__silent(e); } }
function hide() { box.style.display = 'none'; }
function render() {
var arr = getArr();
if (!arr.length) { hide(); return; }
var html = '<div class="sh-head"><span class="sh-title">最近搜索</span><button type="button" class="sh-clear">清空</button></div><div class="sh-list">';
for (var i = 0; i < arr.length; i++) {
var w = String(arr[i]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
html += '<span class="sh-item"><button type="button" class="sh-word" data-w="' + w + '">' + w + '</button><button type="button" class="sh-del" data-i="' + i + '" title="删除"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button></span>';
}
html += '</div>';
box.innerHTML = html;
box.style.display = 'block';
}
function pick(w) {
input.value = w;
hide();
try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { if (window.__silent) window.__silent(e); }
}
box.addEventListener('mousedown', function (e) { e.preventDefault(); });
box.addEventListener('click', function (e) {
var raw = e.target;
var t = (raw && raw.closest) ? raw.closest('.sh-word, .sh-del, .sh-clear') : raw;
if (!t) return;
if (t.classList.contains('sh-word')) { pick(t.getAttribute('data-w') || t.textContent); return; }
if (t.classList.contains('sh-del')) {
var arr = getArr(); var i = parseInt(t.getAttribute('data-i'), 10);
if (!isNaN(i) && i >= 0 && i < arr.length) { arr.splice(i, 1); setArr(arr); }
render(); return;
}
if (t.classList.contains('sh-clear')) { setArr([]); hide(); return; }
});
input.addEventListener('focus', function () { if (!input.value) render(); });
input.addEventListener('input', function () { if (input.value) hide(); else render(); });
input.addEventListener('blur', function () { setTimeout(hide, 160); });
input.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
};
(function () {
document.addEventListener('error', function (e) {
try {
var t = e.target;
if (t && t.tagName === 'IMG' && !t.classList.contains('media-fail')) t.classList.add('media-fail');
} catch (err) { if (window.__silent) window.__silent(err); }
}, true);
})();
(function () {
function clipEdge(el) {
var p = el.parentElement;
while (p && p !== document.documentElement) {
var pcs;
try { pcs = getComputedStyle(p); } catch (e) { return null; }
var ov = pcs.overflowX, ovv = pcs.overflow;
if (ov === 'hidden' || ov === 'clip' || ovv === 'hidden' || ovv === 'clip') {
var pr = p.getBoundingClientRect();
return pr.right - (parseFloat(pcs.borderRightWidth) || 0) - (parseFloat(pcs.paddingRight) || 0);
}
p = p.parentElement;
}
return null;
}
function rangeW(el) {
try { var rng = document.createRange(); rng.selectNodeContents(el); return rng.getBoundingClientRect().width; }
catch (e) { return 0; }
}
function ellX(el) {
try {
var cs = getComputedStyle(el);
if (cs.textOverflow === 'ellipsis') return true;
var lc = cs.webkitLineClamp || cs.lineClamp;
return !!lc && lc !== 'none' && lc !== '0';
} catch (e) { return true; }
}
window.__cutX = function (el) {
if (!el || el.nodeType !== 1) return false;
var cw = el.clientWidth, sw = el.scrollWidth;
if (cw > 0) {
if (sw - cw > 1) return true;
if (!ellX(el)) return false;
return rangeW(el) - cw > 1;
}
var r;
try { r = el.getBoundingClientRect(); } catch (e1) { return false; }
if (!r || r.width <= 0) return false;
var edge = clipEdge(el);
if (edge == null) return false;
var nat = rangeW(el);
var used = nat > 0 ? Math.min(r.width, nat) : r.width;
return (r.left + used) - edge > 1;
};
})();
(function () {
if (window.__uiTipLoaded) return;
window.__uiTipLoaded = true;
var tip = null, cur = null;
var __lastTxt = null, __lastW = 0, __lastH = 0, __showAt = 0;
function getTip() {
if (!tip) { tip = document.createElement('div'); tip.id = 'uiTip'; document.body.appendChild(tip); }
return tip;
}
function clipped(el) {
if (clippedX(el)) return true;
if (el.scrollHeight - el.clientHeight <= 1) return false;
try {
var cs = getComputedStyle(el);
var ov = cs.overflowY || cs.overflow;
if (!ov || ov === 'visible') return false;
} catch (e) { return false; }
return true;
}
function clippedX(el) {
if (el.scrollHeight - el.clientHeight > 1) return false;
return window.__cutX(el);
}
function anyModalOpen() {
return !!document.querySelector('.modal-mask.open,.kf-mask.open,.share-mask.open,.alert-mask.open,.lightbox.open,.ann-modal.open,.ann-box.open,.stat-modal.open');
}
function show(el) {
var txt = (el.textContent || '').trim();
if (!txt) return;
if (anyModalOpen() && !el.closest('.modal-mask,.kf-mask,.share-mask,.alert-mask,.lightbox,.ann-modal,.ann-box,.stat-modal')) return;
cur = el; __showAt = Date.now();
var t = getTip();
t.innerHTML = el.innerHTML;
t.style.display = 'block';
var r = el.getBoundingClientRect();
var w, h;
if (__lastTxt === txt) { w = __lastW; h = __lastH; }
else {
t.style.left = '0px'; t.style.top = '0px';
w = t.offsetWidth; h = t.offsetHeight;
__lastTxt = txt; __lastW = w; __lastH = h;
}
var x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
var y = r.bottom + 6;
if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 6);
t.style.left = x + 'px'; t.style.top = y + 'px';
setTimeout(function () {
if (cur && !cur.isConnected) {
var txt2 = (cur.textContent || '').trim(), found = null;
try {
document.querySelectorAll(PICKSEL).forEach(function (n) {
if (!found && n.isConnected && ((n.textContent || '').trim()) === txt2 && (clipped(n) || clippedX(n))) found = n;
});
} catch (e1) { if (window.__silent) window.__silent(e1); }
if (found) { cur = found; return; }
hide();
}
}, 350);
}
function hide() { __pendingEl = null; if (tip) tip.style.display = 'none'; cur = null; }
var __pendingEl = null;
function __rAFshow(el) {
__pendingEl = el;
requestAnimationFrame(function () {
if (__pendingEl !== el || !el.isConnected) return;
__pendingEl = null;
show(el);
});
}
window.__hideUiTip = hide;
var SKIP = 'input,textarea,select,button,a,.rte-editor,pre,code,canvas,svg,video,img,iframe';
function leafText(el) { return el.children.length === 0 && (el.textContent || '').trim().length > 0; }
function nearestClipped(el) {
for (var n = el, i = 0; n && n !== document.body && i < 5; n = n.parentElement, i++) {
if (!(n instanceof Element)) return null;
if (n.matches(SKIP)) return null;
var cs = getComputedStyle(n);
var isEllipsis = cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none');
if (!isEllipsis) continue;
if ((leafText(n) && clipped(n)) || clippedX(n)) return n;
}
return null;
}
var PICKSEL = 'td, th, .c-name, .v-name, .p-title, .p-sub, .card-title, .card-desc, .shop-name, .variant-tab, .cpd-text, .cp-name, .v-price';
var __hoverDev = window.matchMedia ? window.matchMedia('(hover: hover)').matches : true;
if (__hoverDev) document.addEventListener('mouseover', function (ev) {
var el = ev.target;
if (!(el instanceof Element) || !el.closest) return;
if (el.closest(SKIP)) return;
if (leafText(el) && clipped(el)) { __rAFshow(el); return; }
var box = nearestClipped(el) || el.closest(PICKSEL);
if (box && clippedX(box)) { __rAFshow(box); return; }
if (box && clipped(box)) { __rAFshow(box); return; }
if (cur && !cur.contains(el)) hide();
});
document.addEventListener('mouseout', function (ev) {
if (!__hoverDev) return;
if (!cur) return;
var to = ev.relatedTarget;
if (!to || (to !== cur && !cur.contains(to))) hide();
});
document.addEventListener('click', function (ev) {
var el = ev.target;
if (!(el instanceof Element) || !el.closest) { hide(); return; }
if (el.closest(SKIP)) { hide(); return; }
var hit = nearestClipped(el) || el.closest(PICKSEL);
if (hit && ((leafText(hit) && clipped(hit)) || clippedX(hit))) { __rAFshow(hit); return; }
hide();
});
window.addEventListener('scroll', function (e) {
if (Date.now() - __showAt < 400) return;
try {
var t = e && e.target;
if (t && t.nodeType === 1 && t.closest && t.closest('.ctx-menu')) return;
} catch (eS) {}
hide();
}, true);
window.addEventListener('resize', function () { if (Date.now() - __showAt < 400) return; hide(); });
})();
window.__haptic = function () {
try {
if (navigator.vibrate && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) navigator.vibrate(10);
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__btnBusy = function (btn) {
if (!btn) return;
if (btn.__busy) return;
btn.__busy = 1;
btn.__busyWasDisabled = !!btn.disabled;
try { btn.disabled = true; } catch (eD0) { if (window.__silent) window.__silent(eD0); }
try { btn.classList.add('is-busy'); } catch (eC0) { if (window.__silent) window.__silent(eC0); }
try { btn.setAttribute('aria-busy', 'true'); } catch (eA0) { if (window.__silent) window.__silent(eA0); }
if (btn.__busyTimer) { clearTimeout(btn.__busyTimer); btn.__busyTimer = null; }
btn.__busyTimer = setTimeout(function () {
btn.__busyTimer = null;
if (btn.__busy) window.__btnIdle(btn);
}, 12000);
};
window.__btnIdle = function (btn) {
if (!btn) return;
btn.__busy = 0;
if (btn.__busyTimer) { clearTimeout(btn.__busyTimer); btn.__busyTimer = null; }
try { btn.classList.remove('is-busy'); } catch (eC1) { if (window.__silent) window.__silent(eC1); }
try { btn.removeAttribute('aria-busy'); } catch (eA1) { if (window.__silent) window.__silent(eA1); }
try {
var sp = btn.querySelector ? btn.querySelector('.btn-spin') : null;
if (sp && sp.parentNode) sp.parentNode.removeChild(sp);
} catch (eS1) { if (window.__silent) window.__silent(eS1); }
if (btn.__busyWasDisabled !== undefined) {
try { btn.disabled = !!btn.__busyWasDisabled; } catch (eD1) { if (window.__silent) window.__silent(eD1); }
btn.__busyWasDisabled = undefined;
}
btn.__busyOrig = null; btn.__busyText = null; btn.__busyLab = null;
};
(function () {
function sweep(mask) {
if (!mask || !mask.querySelectorAll) return;
try {
Array.prototype.forEach.call(mask.querySelectorAll('button'), function (b) {
if (b && b.__busy) { try { window.__btnIdle(b); } catch (e) {} }
});
} catch (e) {}
}
function boot() {
try {
var mo = new MutationObserver(function (muts) {
for (var i = 0; i < muts.length; i++) {
var m = muts[i];
if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
var el = m.target;
if (!el || !el.classList || !el.classList.contains('modal-mask')) continue;
if (!el.classList.contains('open')) sweep(el);
}
});
mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });
} catch (e) {}
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
window.__copyOk = function (el) {
if (!el) return;
window.__haptic();
try { el.classList.add('copy-ok'); } catch (e) { if (window.__silent) window.__silent(e); }
setTimeout(function () { try { el.classList.remove('copy-ok'); } catch (e) { if (window.__silent) window.__silent(e); } }, 1500);
};
window.__quoteCopyOk = function (q) {
try {
q.classList.add('copy-ok-text');
setTimeout(function () { try { q.classList.remove('copy-ok-text'); } catch (e) { if (window.__silent) window.__silent(e); } }, 1500);
var btn = q.querySelector('.quote-copy-btn');
if (btn && !btn.dataset.okBusy) {
btn.dataset.okBusy = '1';
btn.classList.add('ok');
setTimeout(function () {
try { btn.classList.remove('ok'); delete btn.dataset.okBusy; } catch (e) { if (window.__silent) window.__silent(e); }
}, 1500);
}
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__fallbackCopyQuote = function (text, q) {
try {
var ta = document.createElement('textarea');
ta.value = text;
ta.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
document.body.appendChild(ta);
ta.select();
document.execCommand('copy');
document.body.removeChild(ta);
if (window.showToast) window.showToast('复制成功');
else if (window.__shareToast) window.__shareToast('复制成功');
if (q) window.__quoteCopyOk(q);
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.bindQuoteCopyButtons = function (container) {
if (!container) return;
var quotes = container.querySelectorAll('blockquote');
quotes.forEach(function (q) {
if (q.querySelector('.quote-copy-btn')) return;
var ROW_H = 134, NEED = 160;
try {
var _lhpx = parseFloat(getComputedStyle(q).lineHeight);
if (!isFinite(_lhpx) || _lhpx < 12) {
var _fsq = parseFloat(getComputedStyle(q).fontSize);
if (isFinite(_fsq) && _fsq > 8) _lhpx = _fsq * 1.6;
}
if (isFinite(_lhpx) && _lhpx >= 12) {
ROW_H = Math.round(_lhpx * 6 * 10) / 10;
NEED = Math.round((ROW_H + 26) * 10) / 10;
}
} catch (eRH) { }
var tools = document.createElement('div');
tools.className = 'quote-tools';
var btn = document.createElement('button');
btn.type = 'button';
btn.className = 'quote-copy-btn';
btn.textContent = '复制';
var foldBtn = document.createElement('button');
foldBtn.type = 'button';
foldBtn.className = 'quote-fold-btn';
foldBtn.setAttribute('data-tip', window.__foldTip());
foldBtn.setAttribute('aria-label', window.__foldTip());
foldBtn.setAttribute('aria-expanded', 'false');
foldBtn.innerHTML = '<svg aria-hidden="true" class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
tools.appendChild(btn);
tools.appendChild(foldBtn);
var fold = document.createElement('div');
fold.className = 'quote-fold';
while (q.firstChild) fold.appendChild(q.firstChild);
q.appendChild(tools);
q.appendChild(fold);
btn.addEventListener('click', function (e) {
e.preventDefault();
e.stopPropagation();
var clone = q.cloneNode(true);
var tp = clone.querySelector('.quote-tools');
if (tp) tp.remove();
var fd = clone.querySelector('.quote-fold');
if (fd) { while (fd.firstChild) fd.parentNode.insertBefore(fd.firstChild, fd); fd.remove(); }
var innerBtn = clone.querySelector('.quote-copy-btn');
if (innerBtn) innerBtn.remove();
var html = clone.innerHTML.trim();
var text = clone.textContent.trim();
var ok = false;
if (navigator.clipboard && navigator.clipboard.write) {
try {
var blob = new Blob([html], { type: 'text/html' });
var txtBlob = new Blob([text], { type: 'text/plain' });
var item = new ClipboardItem({ 'text/html': blob, 'text/plain': txtBlob });
navigator.clipboard.write([item]).then(function () {
if (window.showToast) window.showToast('复制成功');
else if (window.__shareToast) window.__shareToast('复制成功');
window.__quoteCopyOk(q);
}).catch(function () {
window.__fallbackCopyQuote(text, q);
});
ok = true;
} catch (e) { if (window.__silent) window.__silent(e); }
}
if (!ok) window.__fallbackCopyQuote(text, q);
});
var sync = function () {
try {
if (fold.scrollHeight > NEED) {
foldBtn.classList.add('show');
if (!foldBtn.classList.contains('is-open')) fold.style.maxHeight = ROW_H + 'px';
} else {
foldBtn.classList.remove('show');
fold.style.maxHeight = '';
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
};
sync();
try { setTimeout(sync, 300); } catch (e1) { if (window.__silent) window.__silent(e1); }
foldBtn.addEventListener('click', function (e) {
e.preventDefault();
e.stopPropagation();
var open = !foldBtn.classList.contains('is-open');
foldBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
var _ar = foldBtn.querySelector('.toggle-arrow');
foldBtn.classList.toggle('is-open', open);
try { if (_ar) _ar.style.transform = open ? 'rotate(0deg)' : 'rotate(-90deg)'; } catch (eA) {}
if (window.__foldAnim) {
window.__foldAnim(fold, open, function () { }, { dur: 220, closedMaxHeight: ROW_H });
} else {
fold.style.maxHeight = open ? 'none' : ROW_H + 'px';
}
});
});
};
(function () {
var MASK_SEL = '.modal-mask, .share-mask, .kf-mask, .lightbox';
function hasOpen(cls) { return !!cls && (' ' + cls + ' ').indexOf(' open ') !== -1; }
var mo = new MutationObserver(function (muts) {
muts.forEach(function (m) {
var el = m.target;
if (!el || el.nodeType !== 1 || !el.classList) return;
var oldCls = m.oldValue || '';
if (oldCls.indexOf('mask-closing') !== -1) return;
if (hasOpen(oldCls) && !hasOpen(el.className)) {
if (!(el.matches && el.matches(MASK_SEL))) return;
if (el.__mcTimer) { clearTimeout(el.__mcTimer); el.__mcTimer = null; }
el.classList.add('mask-closing');
el.__mcTimer = setTimeout(function () {
el.__mcTimer = null;
try { el.classList.remove('mask-closing'); } catch (e) { if (window.__silent) window.__silent(e); }
}, 200);
} else if (hasOpen(el.className) && el.classList.contains('mask-closing')) {
if (el.__mcTimer) { clearTimeout(el.__mcTimer); el.__mcTimer = null; }
el.classList.remove('mask-closing');
}
});
});
mo.observe(document.documentElement, { subtree: true, attributeFilter: ['class'], attributeOldValue: true });
})();
(function () {
if (window.__fetchBarInstalled) return;
window.__fetchBarInstalled = true;
window.__pageEntryMode = false;
window.__enterPageEntryMode = function () { window.__pageEntryMode = true; };
window.__exitPageEntryMode = function () { window.__pageEntryMode = false; };
var bar = null, active = 0, shown = false, showTimer = null, hideTimer = null, growTimer = null, w = 0;
function ensure() {
if (!bar) { bar = document.createElement('div'); bar.id = 'fetch-bar'; document.body.appendChild(bar); }
return bar;
}
function start() {
active++;
if (active === 1 && !shown) {
clearTimeout(showTimer);
showTimer = setTimeout(function () {
if (active <= 0) return;
shown = true; w = 12;
var b = ensure();
b.style.transform = 'scaleX(0.12)'; b.style.opacity = '1';
clearInterval(growTimer);
growTimer = setInterval(function () {
if (active <= 0 || w >= 86) return;
w += (88 - w) * 0.08;
if (bar) bar.style.transform = 'scaleX(' + (w / 100) + ')';
}, 400);
}, 150);
}
}
function finish() {
if (active > 0) active--;
if (active === 0) {
clearTimeout(showTimer);
clearInterval(growTimer);
if (shown) {
var b = ensure();
b.style.transform = 'scaleX(1)';
clearTimeout(hideTimer);
hideTimer = setTimeout(function () {
b.style.opacity = '0';
setTimeout(function () { if (active === 0 && bar) bar.style.transform = 'scaleX(0)'; }, 250);
shown = false;
}, 180);
}
}
}
var _fetch = window.fetch.bind(window);
var __MUTE_URLS = /\/api\/track\b|\/api\/health\b|\/api\/cleanup\b|\/api\/unlock\b|\/api\/admin\/clear-cache\b|\/api\/admin\/products\?.*prefetch\b|\/api\/admin\/variants\?.*prefetch\b/;
window.fetch = function () {
var p;
try { p = _fetch.apply(window, arguments); } catch (e) { throw e; }
if (!p || typeof p.then !== 'function') return p;
var url = '';
try { url = (typeof arguments[0] === 'string') ? arguments[0] : (arguments[0] && arguments[0].url) || ''; } catch (e) { if (window.__silent) window.__silent(e); }
var muted = __MUTE_URLS.test(url);
if (!muted && window.__pageEntryMode) start();
return p.then(function (r) { if (!muted) finish(); return r; }, function (e) { if (!muted) finish(); throw e; });
};
})();
window.__ctxMenu = (function () {
var menuEl = null;
var curSubEl = null;
var curSubOwner = null;
var subCloseTimer = null;
var subExtendN = 0;
var srcEl = null;
var srcTimer = null;
var pointerX = -1, pointerY = -1;
var subBox = null;
function trackPointer(e) { pointerX = e.clientX; pointerY = e.clientY; }
function inTransit() {
if (!curSubOwner || !subBox) return false;
try {
var a = curSubOwner.getBoundingClientRect();
var top = Math.min(a.top, subBox.t) - 6;
var bot = Math.max(a.bottom, subBox.t + subBox.h) + 6;
if (pointerY < top || pointerY > bot) return false;
return pointerX >= a.left - 2 && pointerX <= subBox.l + subBox.w;
} catch (e) { return false; }
}
function ensure() {
if (menuEl) return menuEl;
menuEl = document.createElement('div');
menuEl.className = 'ctx-menu';
menuEl.setAttribute('role', 'menu');
document.body.appendChild(menuEl);
document.addEventListener('touchstart', function (e) { if (!__inCtx(e)) hide(); }, { passive: true, capture: true });
function __inCtx(e) {
try {
if (menuEl && menuEl.contains(e.target)) return true;
var t = e.target;
if (t && t.closest && t.closest('.ctx-submenu')) return true;
if (t === menuEl) return true;
} catch (er) {}
return false;
}
document.addEventListener('mousedown', function (e) { if (!__inCtx(e)) hide(); }, true);
window.addEventListener('scroll', hide, { passive: true });
window.addEventListener('resize', hide, { passive: true });
document.addEventListener('mousemove', trackPointer, { passive: true });
menuEl.addEventListener('mouseover', function (ev) {
if (!curSubOwner) return;
var t = ev.target;
try {
if (!t || t === menuEl) return;
if (t === curSubOwner || (curSubOwner.contains && curSubOwner.contains(t))) return;
} catch (eC) { if (window.__silent) window.__silent(eC); }
subRemove();
});
menuEl.addEventListener('mouseleave', function () { if (curSubEl) subRemoveSoon(180); });
return menuEl;
}
var dimEl = null;
function dimOf() {
if (dimEl) return dimEl;
dimEl = document.createElement('div');
dimEl.className = 'wn-ctx-dim';
document.body.appendChild(dimEl);
return dimEl;
}
function srcOf() { return window.__ctxMenuLastHit && window.__ctxMenuLastHit.nodeType === 1 ? window.__ctxMenuLastHit : null; }
function srcStrip(el) {
if (!el || !el.classList) return;
try { el.classList.remove('lift', 'pressed', 'wn-ctx-src'); } catch (e) {}
}
function subCancel() { if (subCloseTimer) { clearTimeout(subCloseTimer); subCloseTimer = null; } subExtendN = 0; }
function subRemove() {
subCancel();
if (curSubEl) { try { if (curSubEl.parentNode) curSubEl.parentNode.removeChild(curSubEl); } catch (e) {} }
curSubEl = null; curSubOwner = null; subBox = null;
}
function subRemoveSoon(ms) {
subCancel();
subCloseTimer = setTimeout(function () {
subCloseTimer = null;
if (subExtendN < 8 && inTransit()) { subExtendN++; subRemoveSoon(140); return; }
subRemove();
}, ms || 180);
}
function hide() {
if (menuEl) menuEl.style.display = 'none';
subRemove();
try {
var _subs = document.querySelectorAll('.ctx-submenu');
for (var _i = 0; _i < _subs.length; _i++) { if (_subs[_i].parentNode) _subs[_i].parentNode.removeChild(_subs[_i]); }
} catch (eSub) { if (window.__silent) window.__silent(eSub); }
if (dimEl) dimEl.classList.remove('show');
if (srcTimer) { clearTimeout(srcTimer); srcTimer = null; }
srcStrip(srcEl);
srcEl = null;
try {
var _src = document.querySelectorAll('.wn-ctx-src');
for (var _j = 0; _j < _src.length; _j++) srcStrip(_src[_j]);
} catch (eSrc) { if (window.__silent) window.__silent(eSrc); }
}
function ctxCan(need) {
if (!need) return true;
if (typeof window.__permCan !== 'function') return true;
try { return !!window.__permCan(need); } catch (e0) { return true; }
}
function ctxCleanSeps(list) {
var out = [];
for (var i = 0; i < list.length; i++) {
var it = list[i];
if (!it) continue;
if (it.sep) {
if (!out.length) continue;
if (out[out.length - 1] && out[out.length - 1].sep) continue;
out.push(it); continue;
}
out.push(it);
}
while (out.length && out[out.length - 1] && out[out.length - 1].sep) out.pop();
return out;
}
function ctxFilter(items) {
if (!items || !items.length) return null;
var out = [];
for (var i = 0; i < items.length; i++) {
var it = items[i];
if (!it) continue;
if (it.sep) { out.push(it); continue; }
if (!ctxCan(it.need)) continue;
if (it.children && it.children.length) {
var kids = [];
for (var j = 0; j < it.children.length; j++) {
var c = it.children[j];
if (!c) continue;
if (c.sep) { kids.push(c); continue; }
if (!ctxCan(c.need)) continue;
kids.push(c);
}
kids = ctxCleanSeps(kids);
if (!kids.length) continue;
var kidChanged = (kids.length !== it.children.length);
if (!kidChanged) { for (var m0 = 0; m0 < kids.length; m0++) { if (kids[m0] !== it.children[m0]) { kidChanged = true; break; } } }
if (kidChanged) {
var clone = {};
for (var k in it) { if (Object.prototype.hasOwnProperty.call(it, k)) clone[k] = it[k]; }
clone.children = kids;
out.push(clone);
} else { out.push(it); }
continue;
}
out.push(it);
}
out = ctxCleanSeps(out);
for (var n = 0; n < out.length; n++) { if (out[n] && !out[n].sep) return out; }
return null;
}
function show(x, y, items) {
items = ctxFilter(items);
if (!items || !items.length) return;
var _now = Date.now();
var _prio = (arguments.length > 3 && typeof arguments[3] === 'number') ? arguments[3] : 5;
if (_now - (window.__ctxShownAt || 0) < 80 && (window.__ctxShownPrio || 0) >= _prio) return;
window.__ctxShownAt = _now;
window.__ctxShownPrio = _prio;
var m = ensure();
m.innerHTML = '';
subRemove();
items.forEach(function (it) {
if (it && it.sep) { var d = document.createElement('div'); d.className = 'ctx-sep'; m.appendChild(d); return; }
var b = document.createElement('button');
b.type = 'button';
b.className = 'ctx-item' + (it && it.sub ? ' ctx-sub' : '') + (it && it.disabled ? ' ctx-cap' : '') + (it && it.danger ? ' ctx-danger' : '');
if (it && it.disabled) {
b.disabled = true;
b.textContent = it.label;
m.appendChild(b);
return;
}
b.textContent = it.label;
if (it && it.meta) {
var mt = document.createElement('span');
mt.className = 'ctx-meta';
mt.textContent = it.meta;
b.appendChild(mt);
}
if (it && it.children && it.children.length) {
b.classList.add('ctx-parent');
var _ar = document.createElement('span');
_ar.className = 'ctx-arrow';
_ar.textContent = '\u203A';
b.appendChild(_ar);
var _openSub = function () {
subCancel();
if (curSubEl && curSubOwner === b) return;
subRemove();
var _subEl = document.createElement('div');
_subEl.className = 'ctx-menu ctx-submenu';
_subEl.setAttribute('role', 'menu');
it.children.forEach(function (c) {
if (c && c.sep) { var sd = document.createElement('div'); sd.className = 'ctx-sep'; _subEl.appendChild(sd); return; }
if (c && c.disabled) {
var sc = document.createElement('button');
sc.type = 'button'; sc.className = 'ctx-item ctx-cap'; sc.disabled = true; sc.textContent = c.label;
_subEl.appendChild(sc); return;
}
var sb = document.createElement('button');
sb.type = 'button'; sb.className = 'ctx-item' + (c && c.sub ? ' ctx-sub' : '') + (c && c.danger ? ' ctx-danger' : '');
sb.textContent = c.label;
if (c && c.meta) { var sm = document.createElement('span'); sm.className = 'ctx-meta'; sm.textContent = c.meta; sb.appendChild(sm); }
sb.addEventListener('click', function (e2) { e2.stopPropagation(); hide(); try { c.fn(); } catch (er2) { if (window.__silent) window.__silent(er2); } });
_subEl.appendChild(sb);
});
document.body.appendChild(_subEl);
var _rb = b.getBoundingClientRect();
var _sw = _subEl.offsetWidth, _sh = _subEl.offsetHeight;
var _lx = _rb.right + 8;
if (_lx + _sw > window.innerWidth - 8) _lx = _rb.left - _sw - 2;
if (_lx < 8) _lx = 8;
var _ly = Math.min(_rb.top, window.innerHeight - _sh - 8);
if (_ly < 8) _ly = 8;
_subEl.style.left = _lx + 'px';
_subEl.style.top = _ly + 'px';
try { _subEl.classList.add('ctx-anim'); } catch (eA2) {}
curSubEl = _subEl; curSubOwner = b;
subBox = { l: _lx, t: _ly, w: _sw, h: _sh };
_subEl.addEventListener('mouseenter', function () { subCancel(); });
_subEl.addEventListener('mouseleave', function () { if (curSubEl === _subEl) subRemoveSoon(180); });
};
b.addEventListener('mouseenter', _openSub);
b.addEventListener('mouseleave', function () { if (curSubEl && curSubOwner === b) subRemoveSoon(180); });
b.addEventListener('click', function (e3) { e3.preventDefault(); e3.stopPropagation(); _openSub(); });
m.appendChild(b);
return;
}
b.addEventListener('click', function (e) { e.stopPropagation(); hide(); try { it.fn(); } catch (err) { if (window.__silent) window.__silent(err); } });
m.appendChild(b);
});
m.style.maxHeight = 'none';
m.style.overflowY = 'auto';
m.style.display = 'block';
m.style.left = '0px';
m.style.top = '0px';
var _mw = m.offsetWidth, _mh = m.offsetHeight;
var px = Math.min(Math.max(8, x), window.innerWidth - _mw - 8);
var py = (y + _mh > window.innerHeight - 8) ? Math.max(8, window.innerHeight - _mh - 8) : y;
py = Math.max(8, Math.min(py, window.innerHeight - 8));
m.style.left = Math.round(px) + 'px';
m.style.top = Math.round(py) + 'px';
var _availH = Math.max(120, window.innerHeight - Math.round(py) - 8);
m.style.maxHeight = Math.min(_availH, 720) + 'px';
try {
m.style.setProperty('--ctx-origin', window.__popOrigin(null, m, { mode: 'corner', point: { x: x, y: y } }) || 'left top');
m.classList.remove('ctx-anim'); void m.offsetWidth; m.classList.add('ctx-anim');
} catch (e0) { if (window.__silent) window.__silent(e0); }
try {
dimOf().classList.add('show');
var s = srcOf();
if (s !== srcEl) { srcStrip(srcEl); srcEl = s; }
if (s) {
if (srcTimer) { clearTimeout(srcTimer); srcTimer = null; }
s.classList.remove('lift');
s.classList.add('wn-ctx-src', 'pressed');
srcTimer = setTimeout(function () {
srcTimer = null;
s.classList.remove('pressed'); s.classList.add('lift');
}, 90);
}
} catch (e1) { if (window.__silent) window.__silent(e1); }
}
function bind(root, selector, getItems, priority) {
if (!root) return;
var timer = null, sx = 0, sy = 0, lastHit = null;
root.addEventListener('touchstart', function (e) {
if (e.touches.length !== 1) { if (timer) { clearTimeout(timer); timer = null; } return; }
var t = e.touches[0];
var hit = e.target.closest ? e.target.closest(selector) : null;
sx = t.clientX; sy = t.clientY; lastHit = hit;
if (!hit) return;
var cx = t.clientX, cy = t.clientY;
if (timer) clearTimeout(timer);
timer = setTimeout(function () {
timer = null;
window.__ctxMenuLastHit = hit;
show(cx, cy, getItems(hit, e), priority);
}, 500);
}, { passive: true });
root.addEventListener('touchmove', function (e) {
if (!timer) return;
var t = e.touches[0];
if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) { clearTimeout(timer); timer = null; }
}, { passive: true });
root.addEventListener('touchend', function (e) {
if (timer) { clearTimeout(timer); timer = null; return; }
if (menuEl && menuEl.style.display === 'block' && lastHit) { lastHit = null; try { e.preventDefault(); } catch (err) { if (window.__silent) window.__silent(err); } }
}, { passive: false });
root.addEventListener('touchcancel', function () { if (timer) { clearTimeout(timer); timer = null; } }, { passive: true });
root.addEventListener('contextmenu', function (e) {
var tgt = e.target;
if (tgt && (tgt.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName || ''))) return;
var hit = tgt && tgt.closest ? tgt.closest(selector) : null;
if (!hit) return;
var items = null;
try { items = getItems(hit, e); } catch (eGet) { items = null; if (window.__silent) window.__silent(eGet); }
items = ctxFilter(items);
if (!items || !items.length) return;
e.preventDefault();
window.__ctxMenuLastHit = hit;
show(e.clientX, e.clientY, items, priority);
});
}
return { show: show, hide: hide, bind: bind };
})();
window.__ctxBuild = function (groups) {
try {
var out = [], tail = [], i, j;
if (!Array.isArray(groups)) groups = [];
for (i = 0; i < groups.length; i++) {
var g = groups[i];
if (!g || typeof g.length !== 'number' || !g.length) continue;
var norm = [];
for (j = 0; j < g.length; j++) {
var it = g[j];
if (!it || typeof it !== 'object' || !it.label) continue;
var lb = String(it.label);
if (!/^[\u4e00-\u9fa5]{4}$/.test(lb)) {
try { console.warn('[ctxBuild] label 非 4 字：' + lb); } catch (eW) {}
}
if (it.danger) tail.push(it); else norm.push(it);
}
if (norm.length) {
if (out.length) out.push({ sep: true });
for (j = 0; j < norm.length; j++) out.push(norm[j]);
}
}
if (tail.length) {
if (out.length) out.push({ sep: true });
for (j = 0; j < tail.length; j++) out.push(tail[j]);
}
return out;
} catch (e) { if (window.__silent) window.__silent(e); return []; }
};
(function () {
window.__ctxFallbackReady = 1;
if (!window.__ctxMenu) return;
function txtOf(el) { return String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim(); }
function copy(txt, msg) {
txt = String(txt || '');
if (!txt) return;
function fb() {
try {
var ta = document.createElement('textarea');
ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
document.body.appendChild(ta); ta.focus(); ta.select();
document.execCommand('copy'); document.body.removeChild(ta);
if (window.showToast) window.showToast(msg, 'success');
} catch (e) {}
}
try {
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(txt).then(function () { if (window.showToast) window.showToast(msg, 'success'); }).catch(fb);
} else { fb(); }
} catch (e) { fb(); }
}
window.__ctxMenu.bind(document, '*', function (el) {
if (!el || el.nodeType !== 1) return [];
var tag = el.tagName;
if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return [];
if (el.isContentEditable) return [];
var items = [];
if (tag === 'IMG') {
var src = el.currentSrc || el.src || '';
if (window.__isQrImg ? window.__isQrImg(el) : !!(el.classList && el.classList.contains('fav-qr-img'))) {
items.push({ label: '保存码图', fn: function () {
var done = function (ok) { if (window.showToast) window.showToast(ok ? '保存成功' : '保存失败', ok ? 'success' : 'error'); };
try {
if (!src) { done(false); return; }
if (/^data:image\//i.test(src)) {
var a0 = document.createElement('a'); a0.href = src; a0.download = 'qrcode.png'; document.body.appendChild(a0); a0.click(); a0.remove(); done(true); return;
}
fetch(src).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) {
if (!b || !b.size) throw new Error('empty'); var u = URL.createObjectURL(b);
var a1 = document.createElement('a'); a1.href = u; a1.download = 'qrcode.png'; document.body.appendChild(a1); a1.click(); a1.remove();
setTimeout(function () { URL.revokeObjectURL(u); }, 3000); done(true);
}).catch(function () { done(false); });
} catch (e) { done(false); }
} });
items.push({ label: '复制码图', fn: function () {
try {
if (typeof window.__copyQrImg === 'function') { window.__copyQrImg(src); return; }
fetch(src).then(function (r) { return r.blob(); }).then(function (b) {
if (navigator.clipboard && window.ClipboardItem) {
var o = {}; o[b.type] = b;
navigator.clipboard.write([new ClipboardItem(o)]).then(function () { if (window.showToast) window.showToast('复制成功', 'success'); })
.catch(function () { if (window.showToast) window.showToast('复制失败', 'info'); });
} else if (window.showToast) { window.showToast('复制失败', 'info'); }
}).catch(function () { if (window.showToast) window.showToast('复制失败', 'info'); });
} catch (e) {}
} });
items.push({ label: '复制链接', fn: function () {
var link = '';
try { link = String(el.getAttribute('data-fav-link') || '').trim(); } catch (eL) { link = ''; }
if (!link) { if (window.showToast) window.showToast('复制失败', 'info'); return; }
copy(link, '复制成功');
} });
items.push({ label: '预览大图', fn: function () { if (window.openLightbox) window.openLightbox(src); else window.open(src, '_blank'); } });
return items;
}
items.push({ label: '预览大图', fn: function () { if (window.openLightbox) window.openLightbox(src); else window.open(src, '_blank'); } });
items.push({ label: '复制链接', fn: function () { copy(src, '复制成功'); } });
items.push({ label: '保存图片', fn: function () {
if (typeof window.__saveImage === 'function') { window.__saveImage(src); return; }
if (window.showToast) window.showToast('保存失败', 'error');
} });
return items;
}
if (tag === 'VIDEO') {
var vsrc = el.currentSrc || el.src || '';
items.push({ label: el.paused ? '开始播放' : '暂停播放', fn: function () { if (el.paused) el.play(); else el.pause(); } });
items.push({ label: '复制链接', fn: function () { copy(vsrc, '复制成功'); } });
items.push({ label: '全屏播放', fn: function () { try { el.requestFullscreen && el.requestFullscreen(); } catch (e) {} } });
return items;
}
var t1 = txtOf(el);
if (t1 && t1.length <= 300) items.push({ label: '复制文字', fn: function () { copy(t1, '复制成功'); } });
return items;
}, 0);
})();
window.formatPrice = function (price) {
var p = Number(price) || 0;
if (p <= 0) return '';
var s = p === Math.floor(p) ? String(p) : String(parseFloat(p.toFixed(2)));
var q = s.split('.');
q[0] = q[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
return '¥' + q.join('.');
};
window.__swipeExclude = 'input, textarea, select, video, .rte-editor, .line-chart, .modal-nav-arrow, .cat-picker-panel, .file-folder-wrap, .lightbox, .category-bar, .sub-category-bar, .recent-bar, .recent-bar-wrap, .recent-title, .tabs, .batch-bar, .tb-row2, .upman-host, .pager, .pg-jump, .ctx-menu, .dt-pop, .stat-table-wrap, .bind-table-wrap, .table-scroll' ;
window.__swipeHardExclude = 'input, textarea, select, video, .rte-editor, .file-folder-wrap, .cat-picker-panel, .ctx-menu, .dt-pop, .pg-jump, .modal-nav-arrow, .cover-carousel';
window.__swipeOverlayBlock = '.modal-mask.open, .ann-modal.open, #annModal.open, .kf-mask.open, .share-mask.open, .lightbox, .cat-picker-panel.open, .sort-ctrl, .ctx-menu, .dt-pop';
window.__bindSwipeSwitch = function (el, onSwipe, isActive) {
if (!el || !onSwipe) return;
var sx = 0, sy = 0, on = false, sT = 0;
el.addEventListener('touchstart', function (e) {
if (e.touches.length !== 1) { on = false; return; }
if (isActive && !isActive()) { on = false; return; }
var t = e.target;
if (!t || !t.closest) return;
if (window.__swipeHardExclude && t.closest(window.__swipeHardExclude)) { on = false; return; }
if (window.__swipeExclude) {
var sc = t.closest(window.__swipeExclude);
if (sc && sc.scrollWidth > sc.clientWidth + 1) { on = false; return; }
}
sx = e.touches[0].clientX; sy = e.touches[0].clientY; on = true; sT = Date.now();
}, { passive: true });
el.addEventListener('touchmove', function (e) {
if (!on || !e.touches.length) return;
var mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
if (Math.abs(my) > 24 && Math.abs(my) > Math.abs(mx)) { on = false; return; }
if (Math.abs(mx) >= 10 && Math.abs(mx) >= Math.abs(my) * 1.5) e.preventDefault();
if (el.__swipeOnMove && Math.abs(mx) >= 10 && Math.abs(mx) > Math.abs(my) * 1.5) { try { el.__swipeOnMove(mx); } catch (e0) { if (window.__silent) window.__silent(e0); } }
(function () {
if (Math.abs(mx) <= Math.abs(my) * 1.5) return;
var w = el.clientWidth || window.innerWidth || 375;
var dt = Math.max(1, Date.now() - sT);
var v = Math.abs(mx) / dt;
if (Math.abs(mx) > w * 0.25 || v > 0.35) { on = false; onSwipe(mx < 0 ? 1 : -1); }
})();
}, { passive: false });
el.addEventListener('touchend', function (e) {
if (!on) return; on = false;
if (el.__swipeOnMove) { try { el.__swipeOnMove(0); } catch (e9) { if (window.__silent) window.__silent(e9); } }
var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
if (Math.abs(dx) <= Math.abs(dy) * 1.5) return;
var _w2 = el.clientWidth || window.innerWidth || 375;
var _v2 = Math.abs(dx) / Math.max(1, Date.now() - sT);
if (Math.abs(dx) > _w2 * 0.25 || _v2 > 0.35) onSwipe(dx < 0 ? 1 : -1);
}, { passive: true });
var lsx = 0, lsy = 0, lon = false;
el.addEventListener('mousedown', function (e) {
if (e.button !== 0) { lon = false; return; }
if (isActive && !isActive()) { lon = false; return; }
var t = e.target;
if (!t || !t.closest) return;
if (window.__swipeHardExclude && t.closest(window.__swipeHardExclude)) { lon = false; return; }
lsx = e.clientX; lsy = e.clientY; lon = true;
try { document.body.style.userSelect = 'none'; } catch (e2) {}
}, { passive: true });
el.addEventListener('mousemove', function (e) {
if (!lon) return;
var mx = e.clientX - lsx, my = e.clientY - lsy;
if (Math.abs(my) > 24 && Math.abs(my) > Math.abs(mx)) { lon = false; if (el.__swipeOnMove) { try { el.__swipeOnMove(0); } catch (e9) {} } return; }
if (el.__swipeOnMove && Math.abs(mx) >= 10 && Math.abs(mx) > Math.abs(my) * 1.5) { try { el.__swipeOnMove(mx); } catch (e9) {} }
if (Math.abs(mx) > Math.abs(my) * 1.5 && Math.abs(mx) > (el.clientWidth || window.innerWidth || 375) * 0.25) { lon = false; onSwipe(mx < 0 ? 1 : -1); }
}, { passive: true });
el.addEventListener('mouseup', function () { if (lon && el.__swipeOnMove) { try { el.__swipeOnMove(0); } catch (e9) {} } }, { passive: true });
el.addEventListener('mouseup', function () { if (lon) { lon = false; try { document.body.style.userSelect = ''; } catch (e3) {} } }, { passive: true });
el.addEventListener('dragstart', function (e) { if (lon) e.preventDefault(); });
};
window.__followSwipe = function (opts) {
if (!opts || !opts.panel || !opts.commit) return;
var S = null, sx = 0, sy = 0, armed = false, S_saved = null;
document.addEventListener('click', function (e) {
if (!window.__fsJustSwiped) return;
e.preventDefault(); e.stopPropagation();
window.__fsJustSwiped = false;
}, true);
try {
var __fsBail = function () { try { if (S) cleanup(); } catch (eB) { if (window.__silent) window.__silent(eB); } };
document.addEventListener('visibilitychange', function () { if (document.hidden) __fsBail(); });
window.addEventListener('pagehide', __fsBail);
window.addEventListener('blur', __fsBail);
} catch (eL) { if (window.__silent) window.__silent(eL); }
function bgOf(el) {
var n = el;
while (n && n.nodeType === 1) {
var bg = getComputedStyle(n).backgroundColor;
if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
n = n.parentNode;
}
return 'transparent';
}
function cleanup() {
if (!S) return;
clearTimeout(window.__fsStuckT);
try { document.body.style.userSelect = ''; } catch (e3) {}
try { if (opts.onEnd) opts.onEnd(); } catch (e) { if (window.__silent) window.__silent(e); }
try {
if (S.panel && S_saved) {
S.panel.style.cssText = S_saved.css;
try { S.panel.classList.remove('view-switch-anim'); } catch (eVA2) { if (window.__silent) window.__silent(eVA2); }
var _sp = S_saved.parent, _sn = S_saved.next;
if (_sn && _sn.parentNode === _sp) _sp.insertBefore(S.panel, _sn); else _sp.appendChild(S.panel);
}
} catch (e) { if (window.__silent) window.__silent(e); }
try { if (S.stage && S.stage.parentNode) S.stage.parentNode.removeChild(S.stage); } catch (e) {}
S = null;
}
function startDrag(dir) {
var panel = opts.panel();
if (!panel || !panel.parentNode) return;
var r = panel.getBoundingClientRect();
if (r.width < 60 || r.height < 24) return;
try { document.body.style.userSelect = 'none'; } catch (e2) {}
var nb = opts.neighbor ? opts.neighbor(dir) : null;
var cs = getComputedStyle(panel);
var stage = document.createElement('div');
stage.className = '__fs-stage';
stage.style.cssText = 'position:fixed;z-index:98000;overflow:hidden;pointer-events:none;contain:layout paint;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;background:' + bgOf(panel) + ';border-radius:' + cs.borderRadius + ';';
S_saved = { parent: panel.parentNode, next: panel.nextSibling, css: panel.style.cssText };
try { panel.classList.remove('view-switch-anim'); } catch (eVA) { if (window.__silent) window.__silent(eVA); }
panel.style.cssText += ';position:absolute;left:0;top:0;width:100%;margin:0;box-shadow:none;will-change:transform;';
try { panel.style.setProperty('animation', 'none', 'important'); } catch (eAN) { if (window.__silent) window.__silent(eAN); }
var pA = panel;
var pB = null;
var track = document.createElement('div');
track.className = '__fs-track';
track.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;will-change:transform;backface-visibility:hidden;contain:layout style;pointer-events:none;';
stage.appendChild(track);
if (nb) {
pB = document.createElement('div');
var __pbLeft = (dir === 1) ? '100%' : '-100%';
pB.style.cssText = 'position:absolute;left:' + __pbLeft + ';top:0;width:100%;height:auto;min-height:100%;align-content:start;background:' + bgOf(panel) + ';overflow:hidden;contain:paint;backface-visibility:hidden;';
track.appendChild(pB);
}
track.appendChild(panel);
document.body.appendChild(stage);
window.__fsJustSwiped = true;
clearTimeout(window.__fsSwipeClr); window.__fsSwipeClr = setTimeout(function () { window.__fsJustSwiped = false; }, 450);
S = { dir: dir, panel: panel, stage: stage, track: track, pA: pA, pB: pB, w: r.width, nb: nb, off: 0, vx: 0, lx: 0, lt: 0, t0: Date.now() };
clearTimeout(window.__fsStuckT);
window.__fsStuckT = setTimeout(function () { try { if (S) cleanup(); } catch (eSt) { if (window.__silent) window.__silent(eSt); } }, 1500);
if (nb && opts.fill) {
window.__swipeCommitting = true;
requestAnimationFrame(function () {
if (!S) return;
try { opts.fill(nb, dir, pB); } catch (e) { if (window.__silent) window.__silent(e); }
});
}
}
function apply(raw) {
if (!S) return;
S.off = raw;
clearTimeout(window.__fsStuckT);
window.__fsStuckT = setTimeout(function () { try { if (S) cleanup(); } catch (eSt) { if (window.__silent) window.__silent(eSt); } }, 1500);
var off = S.nb ? raw : raw * 0.3;
S.track.style.transform = 'translateX(' + off + 'px)';
if (opts.onProgress && S.nb) {
var prog = Math.max(0, Math.min(1, Math.abs(raw) / S.w));
try { opts.onProgress(prog, S.dir, S.nb); } catch (e) { if (window.__silent) window.__silent(e); }
}
}
function settle(target, cb) {
if (!S || S.settled) return;
S.settled = true;
var commiting = target !== 0;
if (!commiting) {
var t = 'transform .26s cubic-bezier(.34,1.3,.64,1)';
S.track.style.transition = t;
S.track.style.transform = 'translateX(0)';
setTimeout(function () { var d = S ? S.dir : 0; cleanup(); window.__swipeCommitting = false; try { if (window.__haptic && d) window.__haptic(); } catch (eH) {} if (cb) { window.__fsJustSwiped = false; cb(d); } }, 270);
return;
}
var _slide = 'transform .32s cubic-bezier(.3,0,.2,1)';
try {
var _oldH = parseFloat(S.stage.style.height) || 0;
var _newH = S.pB ? (S.pB.scrollHeight || S.pB.offsetHeight || 0) : 0;
if (_newH > 40 && Math.abs(_newH - _oldH) > 2) {
S.stage.style.transition = 'height var(--dur-slow) cubic-bezier(.3,0,.2,1)';
S.stage.style.height = _newH + 'px';
}
} catch (eCut) { if (window.__silent) window.__silent(eCut); }
S.track.style.transition = _slide;
S.track.style.transform = 'translateX(' + (-S.dir * S.w) + 'px)';
var __fin = false;
var __myS = S;
var __fsFinish = function () {
if (__fin) return; __fin = true;
clearTimeout(window.__fsSettleT);
if (S !== __myS) return;
var d = S ? S.dir : 0;
if (cb) { window.__fsJustSwiped = false; try { cb(d); } catch (e) { if (window.__silent) window.__silent(e); } }
requestAnimationFrame(function () { requestAnimationFrame(function () { cleanup(); }); });
};
try {
S.track.addEventListener('transitionend', function __fsEnd(e2) {
if (e2.target !== S.track || e2.propertyName !== 'transform') return;
try { S.track.removeEventListener('transitionend', __fsEnd); } catch (e3) { if (window.__silent) window.__silent(e3); }
__fsFinish();
});
} catch (eTE) { if (window.__silent) window.__silent(eTE); }
setTimeout(__fsFinish, 335);
window.__fsSettleT = setTimeout(__fsFinish, 700);
}
document.addEventListener('touchstart', function (e) {
if (S) return;
if (e.touches.length !== 1) { armed = false; return; }
if (opts.isActive && !opts.isActive()) { armed = false; return; }
var t = e.target;
if (window.__swipeExclude && t.closest && t.closest(window.__swipeExclude)) { armed = false; return; }
if (window.__swipeOverlayBlock && t.closest && t.closest(window.__swipeOverlayBlock)) { armed = false; return; }
sx = e.touches[0].clientX; sy = e.touches[0].clientY; armed = true;
}, { passive: true });
document.addEventListener('touchmove', function (e) {
if (!armed && !S) return;
if (!e.touches.length) return;
var x = e.touches[0].clientX, y = e.touches[0].clientY;
var dx = x - sx, dy = y - sy;
if (!S) {
if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) { armed = false; return; }
if (Math.abs(dx) >= 10 && Math.abs(dx) >= Math.abs(dy) * 1.5) e.preventDefault();
if (Math.abs(dx) >= 20 && Math.abs(dx) > Math.abs(dy) * 1.2) { armed = false; startDrag(dx < 0 ? 1 : -1); if (S) { S.lx = x; S.lt = Date.now(); apply(dx); } }
return;
}
e.preventDefault();
var now = Date.now();
if (now - S.lt > 0) S.vx = (x - S.lx) / (now - S.lt);
S.lx = x; S.lt = now;
apply(dx);
}, { passive: false });
document.addEventListener('touchend', function () {
if (!S) { armed = false; return; }
var _vAll = Math.abs(S.off) / Math.max(1, Date.now() - S.t0);
var commit = S.nb && ((Math.abs(S.off) > S.w * 0.2) || (S.off * S.dir < 0 && Math.abs(S.off) > 8 && (Math.abs(S.vx) > 0.4 || _vAll > 0.25)));
settle(commit ? -S.dir * S.w : 0, commit ? function (d) { opts.commit(d); } : null);
}, { passive: true });
document.addEventListener('touchcancel', function () {
if (!S) { armed = false; return; }
var commit = S.nb && ((Math.abs(S.off) > S.w * 0.25) || (Math.abs(S.vx) > 0.5 && S.off * S.dir < 0 && Math.abs(S.off) > 8));
settle(commit ? -S.dir * S.w : 0, commit ? function (d) { opts.commit(d); } : null);
armed = false;
}, { passive: true });
var mx0 = 0, my0 = 0, marmed = false, mdragging = false;
document.addEventListener('mousedown', function (e) {
if (e.button !== 0 || S) { marmed = false; return; }
if (opts.isActive && !opts.isActive()) { marmed = false; return; }
var t = e.target;
if (window.__swipeExclude && t.closest && t.closest(window.__swipeExclude)) { marmed = false; return; }
if (window.__swipeOverlayBlock && t.closest && t.closest(window.__swipeOverlayBlock)) { marmed = false; return; }
mx0 = e.clientX; my0 = e.clientY; marmed = true; mdragging = false;
}, { passive: true });
document.addEventListener('mousemove', function (e) {
if (mdragging && S) { e.preventDefault(); apply(e.clientX - mx0); return; }
if (!marmed) return;
var dx = e.clientX - mx0, dy = e.clientY - my0;
if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) { marmed = false; return; }
if (Math.abs(dx) >= 26 && Math.abs(dx) > Math.abs(dy) * 2) {
marmed = false; mdragging = true;
startDrag(dx < 0 ? 1 : -1);
if (S) apply(dx);
}
}, { passive: false });
document.addEventListener('mouseup', function () {
if (!mdragging) { marmed = false; return; }
mdragging = false; marmed = false;
if (!S) return;
var commit = S.nb && (Math.abs(S.off) > S.w * 0.25 || Math.abs(S.off) > 40);
settle(commit ? -S.dir * S.w : 0, commit ? function (d) { opts.commit(d); } : null);
}, { passive: true });
};
window.bindLightbox = function (root) {
if (!root) return;
root.querySelectorAll('img').forEach(function (im) {
if (im.dataset.lb) return;
im.dataset.lb = '1';
im.style.cursor = 'zoom-in';
im.addEventListener('click', function (ev) {
ev.preventDefault();
ev.stopPropagation();
var srcs = Array.prototype.map.call(root.querySelectorAll('img'), function (x2) { return x2.currentSrc || x2.src; });
window.openLightbox(im.currentSrc || im.src, { list: srcs, from: im });
});
});
root.querySelectorAll('video').forEach(function (v) {
if (v.dataset.lb) return;
v.dataset.lb = '1';
v.style.cursor = 'zoom-in';
v.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); v.pause(); window.openLightbox(v.currentSrc || v.src); });
});
};
window.triggerViewAnim = function (el) { if (!el) return; el.classList.remove('view-switch-anim'); void el.offsetWidth; el.classList.add('view-switch-anim'); };
window.FlipAnimator = function (container) {
this.container = typeof container === 'string' ? document.querySelector(container) : container;
this.isAnimating = false;
this._gen = 0;
};
window.FlipAnimator.prototype.finish = function () {
this._gen++;
if (this._cleanupTimer) { clearTimeout(this._cleanupTimer); this._cleanupTimer = null; }
if (this._animEls) {
var els = this._animEls;
for (var i = 0; i < els.length; i++) {
var s = els[i].style;
s.removeProperty('transition'); s.removeProperty('transition-delay');
s.removeProperty('transform'); s.removeProperty('transform-origin');
}
this._animEls = null;
}
if (this.container) this.container.style.pointerEvents = '';
this.isAnimating = false;
window.__flipAnimating = false;
};
window.FlipAnimator.prototype.flip = function (mutateFn, options) {
var self = this;
var opts = options || {};
var duration = opts.duration || 300;
var easing = opts.easing || 'var(--ease-emphasized)';
var stagger = (opts.stagger !== undefined) ? opts.stagger : 20;
var maxStagger = (opts.maxStagger !== undefined) ? opts.maxStagger : 180;
if (!this.container || typeof mutateFn !== 'function') return false;
if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { mutateFn(); return false; }
if (!('transform' in document.body.style)) { mutateFn(); return false; }
if (this.isAnimating) this.finish();
this.isAnimating = true;
var gen = ++this._gen;
window.__flipAnimating = true;
this.container.style.pointerEvents = 'none';
var children = Array.prototype.slice.call(this.container.children, 0, 20);
var __killMaskAnims = function () {
try {
for (var __ci = 0; __ci < children.length; __ci++) {
var __anims = children[__ci].getAnimations ? children[__ci].getAnimations() : null;
if (!__anims) continue;
for (var __ai = 0; __ai < __anims.length; __ai++) {
var __a = __anims[__ai];
if (!__a) continue;
var __hit = false;
try { if (__a.animationName && /^(wnCasc|staggerIn)$/.test(__a.animationName)) __hit = true; } catch (eNm) {}
if (!__hit) {
try {
var __fill = __a.effect && __a.effect.getTiming ? String(__a.effect.getTiming().fill || '') : '';
if (__fill === 'both' || __fill === 'forwards') {
var __kf = __a.effect.getKeyframes ? __a.effect.getKeyframes() : null;
if (__kf) { for (var __ki = 0; __ki < __kf.length; __ki++) { if (__kf[__ki] && ('transform' in __kf[__ki] || 'translate' in __kf[__ki])) { __hit = true; break; } } }
}
} catch (eKf) {}
}
if (__hit) { try { __a.cancel(); } catch (eCn) {} }
}
}
} catch (eWnCasc) {}
};
__killMaskAnims();
try { for (var __ki2 = 0; __ki2 < children.length; __ki2++) children[__ki2].style.setProperty('animation', 'none', 'important'); } catch (eAni) {}
var firstStates = children.map(function (el) {
var r = el.getBoundingClientRect();
return { el: el, x: r.left, y: r.top, w: r.width, h: r.height };
});
mutateFn();
try { __killMaskAnims(); } catch (eKm2) {}
firstStates.forEach(function (st) {
var r = st.el.getBoundingClientRect();
var dx = st.x - r.left, dy = st.y - r.top;
var dw = r.width ? st.w / r.width : 1, dh = r.height ? st.h / r.height : 1;
if (!dx && !dy && dw === 1 && dh === 1) { st.skip = true; return; }
var s = st.el.style;
s.setProperty('transition', 'none', 'important');
s.setProperty('transform', 'translate(' + dx + 'px,' + dy + 'px) scale(' + dw + ',' + dh + ')', 'important');
s.setProperty('transform-origin', 'top left', 'important');
});
void this.container.offsetHeight;
requestAnimationFrame(function () {
requestAnimationFrame(function () {
if (gen !== self._gen) return;
var __ease = easing;
if (/var\(/.test(String(__ease))) {
try {
var __tn = String(__ease).replace(/^var\(\s*/, '').replace(/\s*\)$/, '');
var __rv = String(getComputedStyle(document.documentElement).getPropertyValue(__tn) || '').trim();
if (__rv) __ease = __rv;
} catch (eEase) {}
if (/var\(/.test(String(__ease))) __ease = 'cubic-bezier(0.2,0,0,1)';
}
var __live = [];
firstStates.forEach(function (st, i) {
if (st.skip) return;
var delay = Math.min(i * stagger, maxStagger);
st.el.style.setProperty('transition', 'transform ' + duration + 'ms ' + __ease + ' ' + delay + 'ms', 'important');
__live.push(st.el);
});
if (__live.length) { try { void self.container.offsetHeight; } catch (eRef) {} }
for (var __li = 0; __li < __live.length; __li++) __live[__li].style.removeProperty('transform');
});
});
this._animEls = children;
this._cleanupTimer = setTimeout(function () {
firstStates.forEach(function (st) {
st.el.style.removeProperty('transition');
st.el.style.removeProperty('transition-delay');
st.el.style.removeProperty('transform');
st.el.style.removeProperty('transform-origin');
st.el.style.removeProperty('animation');
st.el.style.removeProperty('animation');
});
self.container.style.pointerEvents = '';
self.isAnimating = false;
window.__flipAnimating = false;
}, duration + maxStagger + 50);
return true;
};
window.uiToast = (function () {
var q = [], busy = false;
var __srLive = null;
function __srLiveEl() {
if (__srLive && __srLive.parentNode) return __srLive;
__srLive = document.createElement('div');
__srLive.id = 'srLive';
__srLive.className = 'sr-only';
__srLive.setAttribute('role', 'status');
__srLive.setAttribute('aria-live', 'polite');
__srLive.setAttribute('aria-atomic', 'true');
(document.body || document.documentElement).appendChild(__srLive);
return __srLive;
}
try { if (document.body) __srLiveEl(); else document.addEventListener('DOMContentLoaded', __srLiveEl); } catch (e) { if (window.__silent) window.__silent(e); }
window.__srSay = function (msg) { try { __srLiveEl().textContent = String(msg == null ? '' : msg); } catch (e) {} };
var __undoStack = [];
function __relayoutUndo() {
var base = __toastTop() + 8;
__undoStack.forEach(function (x, i) { try { x.style.top = (base + i * 54) + 'px'; } catch (e) { if (window.__silent) window.__silent(e); } });
}
function showImmediate(it) {
var t = document.createElement('div');
t.className = 'ui-toast' + (it.t === 'error' ? ' error' : ''); t.setAttribute('role','status'); t.setAttribute('aria-live','polite');
__undoStack.push(t); __relayoutUndo();
var left = Math.round(((window.WN_CONST && window.WN_CONST.UNDO_MS) || 10000) / 1000), done = false;
var txt = document.createElement('span'); txt.textContent = it.m;
var btn = document.createElement('button');
btn.type = 'button'; btn.className = 'undo-btn'; btn.textContent = '撤销 ' + left + 's';
var __deadline = Date.now() + ((window.WN_CONST && window.WN_CONST.UNDO_MS) || 10000);
var timer = setInterval(function () {
left = Math.ceil((__deadline - Date.now()) / 1000);
if (left <= 0) { clearInterval(timer); btn.textContent = '撤销'; cleanup(); return; }
btn.textContent = '撤销 ' + left + 's';
}, 1000);
function cleanup() {
done = true;
clearInterval(timer);
try { if (t.parentNode) t.parentNode.removeChild(t); } catch (e) { if (window.__silent) window.__silent(e); }
var ix = __undoStack.indexOf(t); if (ix > -1) __undoStack.splice(ix, 1);
__relayoutUndo();
}
btn.addEventListener('click', function () {
if (done) return;
done = true; clearInterval(timer);
try { it.undo(); } catch (e) { if (window.__silent) window.__silent(e); }
try { window.uiToast('撤销成功', 'success'); } catch (e) { if (window.__silent) window.__silent(e); }
cleanup();
});
t.appendChild(txt); t.appendChild(btn);
document.body.appendChild(t);
setTimeout(cleanup, (((window.WN_CONST && window.WN_CONST.UNDO_MS) || 10000) + 500));
}
function __toastTop() {
try {
var tb = document.querySelector('.topbar');
if (tb) {
var b = tb.getBoundingClientRect().bottom;
if (b > 0) {
var cb = document.querySelector('.category-bar');
if (cb) {
var cr = cb.getBoundingClientRect();
if (cr.bottom > b && cr.height > 0 && cr.bottom < window.innerHeight * 0.55) b = cr.bottom;
}
return Math.round(b + 12);
}
}
} catch (e) { if (window.__silent) window.__silent(e); }
return 80;
}
function next() {
if (!q.length) { busy = false; return; }
busy = true;
var it = q.shift();
var t = document.createElement('div');
t.className = 'ui-toast' + (it.t === 'error' ? ' error' : ''); t.setAttribute('role','status'); t.setAttribute('aria-live','polite'); t.style.top = __toastTop() + 'px';
if (it.undo) { showImmediate(it); busy = false; next(); return; }
t.textContent = it.m;
document.body.appendChild(t);
setTimeout(function () { t.classList.add('leaving'); }, 2000);
setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); next(); }, 2300);
}
window.__toastTop = __toastTop;
return function (msg, type, undoFn) {
if (undoFn) { showImmediate({ m: String(msg || ''), t: type || '', undo: undoFn }); return; }
q.push({ m: String(msg || ''), t: type || '', undo: null });
if (!busy) next();
};
})();
window.__wrapSelects = function (root) {
try {
if (typeof window.__upgradeSelects === 'function') return window.__upgradeSelects(root || document);
var scope = root || document;
var list = scope.querySelectorAll ? scope.querySelectorAll('select') : [];
for (var i = 0; i < list.length; i++) {
var sel = list[i];
if (sel.dataset && sel.dataset.sp) continue;
if (typeof window.makeSelectPicker === 'function') window.makeSelectPicker(sel);
}
} catch (e) {}
};
window.__bfDirty = 1;
window.__btnMainText = function (node) {
if (!node || node.nodeType !== 1) return '';
var cp = null;
try { cp = node.cloneNode(true); } catch (e0) { return ''; }
try {
var junk = cp.querySelectorAll('.btn-sub, .dot-badge, .badge, .wn-badge, .count, .cnt, .badge-dot');
for (var i = 0; i < junk.length; i++) { if (junk[i].parentNode) junk[i].parentNode.removeChild(junk[i]); }
} catch (e1) {}
return (cp.textContent || '').replace(/\s+/g, ' ').trim();
};
window.__btnName = function (btn) {
if (!btn || btn.nodeType !== 1) return '';
var nm = '';
var src = null;
try { src = btn.querySelector('.btn-lab') || btn.querySelector('.btn-txt'); } catch (e0) { src = null; }
nm = window.__btnMainText(src || btn);
if (!nm) { try { nm = (btn.getAttribute('aria-label') || '').trim(); } catch (e1) {} }
if (!nm) { try { nm = (btn.getAttribute('title') || '').trim(); } catch (e2) {} }
return String(nm).replace(/\s+/g, ' ').trim();
};
window.__btnFit = function () {
try {
var __maxW = function (el) {
try {
var cs = getComputedStyle(el);
var mw = cs && cs.maxWidth;
return (!mw || mw === 'none') ? '' : String(mw);
} catch (e) { return ''; }
};
var __availKey = function (el) {
var par = el.parentElement;
return (par ? par.clientWidth : 0) + '|' + __maxW(el) + '|' + (par ? __maxW(par) : '');
};
var __mkFitWatcher = function (el) {
return function () {
var k = __availKey(el);
if (el.__bfWatchKey === k) return;
el.__bfWatchKey = k;
clearTimeout(window.__btnFitTimer);
window.__btnFitTimer = setTimeout(function () { window.__btnFit(); }, 120);
};
};
var groups = document.querySelectorAll('.btn-fit-group, .batch-group');
if (window.__bfDirty) {
for (var d0 = 0; d0 < groups.length; d0++) groups[d0].__bfKey = null;
window.__bfDirty = 0;
}
for (var g = 0; g < groups.length; g++) {
var grp = groups[g];
if (window.ResizeObserver) {
if (!grp.__btnFitRO) {
grp.__btnFitRO = new ResizeObserver(__mkFitWatcher(grp));
grp.__btnFitRO.observe(grp);
}
var __parEl = grp.parentElement;
if (__parEl && !__parEl.__bfParRO) {
__parEl.__bfParRO = new ResizeObserver(function () {
clearTimeout(window.__btnFitTimer);
window.__btnFitTimer = setTimeout(function () { window.__btnFit(); }, 120);
});
__parEl.__bfParRO.observe(__parEl);
}
}
var avail = grp.clientWidth;
if (!avail) continue;
var key = __availKey(grp);
if (grp.__bfKey === key) continue;
var __own = function (b0) {
try { return b0.closest('.btn-fit-group, .batch-group'); } catch (e) { return grp; }
};
var btns = Array.prototype.slice.call(grp.querySelectorAll('.btn-fit[data-pri], .btn-fit-soft[data-pri]')).filter(function (b2) {
if (__own(b2) !== grp || b2.__busy || b2.classList.contains('is-busy')) return false;
try { if (getComputedStyle(b2).display === 'none' || b2.getClientRects().length === 0) return false; } catch (eV) {}
return true;
});
if (!btns.length) { grp.__bfKey = key; continue; }
btns.sort(function (a, b) { return (Number(a.dataset.pri) || 99) - (Number(b.dataset.pri) || 99); });
var __dropIcoTitle = function (bj) {
if (!bj.classList.contains('ico-only')) return;
bj.classList.remove('ico-only');
if (bj.__icoTitle) { bj.__icoTitle = 0; try { bj.removeAttribute('title'); bj.removeAttribute('data-tip'); } catch (eD) {} return; }
try {
var t0 = bj.getAttribute('title') || bj.getAttribute('data-tip');
if (t0 && t0.trim() === (bj.textContent || '').replace(/\s+/g, ' ').trim()) { bj.removeAttribute('title'); bj.removeAttribute('data-tip'); }
} catch (eD2) {}
};
for (var i = 0; i < btns.length; i++) __dropIcoTitle(btns[i]);
var __isBatch = grp.classList.contains('batch-group');
var __outOfParent = function () {
var par = grp.parentElement;
if (!par) return false;
try {
var pcs = getComputedStyle(par);
var pr = par.getBoundingClientRect();
if (!pr.width) return false;
var inner = pr.width - (parseFloat(pcs.borderLeftWidth) || 0) - (parseFloat(pcs.borderRightWidth) || 0)
- (parseFloat(pcs.paddingLeft) || 0) - (parseFloat(pcs.paddingRight) || 0);
if (inner <= 0) return false;
return grp.getBoundingClientRect().width > inner + 1;
} catch (e) { return false; }
};
var __crowded = function () {
if (grp.scrollWidth > grp.clientWidth + 1) return true;
if (__outOfParent()) return true;
if (!__isBatch) return false;
if (btns.length > 1) {
var top0 = btns[0].offsetTop;
for (var q = 1; q < btns.length; q++) {
if (Math.abs(btns[q].offsetTop - top0) > 2) return true;
}
}
return false;
};
var __collapse = function (bj) {
if (bj.classList.contains('ico-only')) return;
if (!bj.querySelector('.btn-ico, svg')) return;
if (!bj.title && !bj.getAttribute('aria-label')) {
var tx = window.__btnName ? window.__btnName(bj) : '';
if (tx) bj.setAttribute('aria-label', tx);
}
if (!bj.title && !bj.getAttribute('data-tip')) {
var nm = (bj.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
if (nm) { try { bj.setAttribute('data-tip', nm); bj.__icoTitle = 1; } catch (eT) {} }
}
bj.classList.add('ico-only');
};
var __hideDeco = function (b) {
var hid = null;
for (var q0 = 0; q0 < b.children.length; q0++) {
var k0 = b.children[q0];
var kcs;
try { kcs = getComputedStyle(k0); } catch (eKc) { continue; }
if (kcs.position !== 'absolute' && kcs.position !== 'fixed') continue;
if (!hid) hid = [];
hid.push([k0, k0.style.display]);
k0.style.display = 'none';
}
return hid;
};
var __showDeco = function (hid) {
if (!hid) return;
for (var q1 = 0; q1 < hid.length; q1++) {
try { hid[q1][0].style.display = hid[q1][1] || ''; } catch (eS) {}
}
};
var __btnClipped = function () {
for (var n = 0; n < btns.length; n++) {
var bn = btns[n];
if (bn.classList.contains('ico-only')) continue;
if (bn.getClientRects().length === 0) continue;
var hid = __hideDeco(bn);
var over = bn.scrollWidth > bn.clientWidth + 2;
if (!over) {
var lb = bn.querySelector('.btn-lab');
if (lb) {
var lcs = getComputedStyle(lb);
var lt = (lb.textContent || '').trim();
if (lcs.display !== 'none' && lcs.visibility !== 'hidden' && lt) {
var lhid = __hideDeco(lb);
var lw = lb.getBoundingClientRect().width;
var lcw = lb.clientWidth, lsw = lb.scrollWidth;
__showDeco(lhid);
if (lw < 1) over = true;
else if (lcw > 0 && lsw > lcw + 2) over = true;
}
}
}
__showDeco(hid);
if (over) return true;
}
return false;
};
if (__isBatch || grp.classList.contains('btn-fit-all')) {
if (__crowded() || __btnClipped()) for (var m = 0; m < btns.length; m++) __collapse(btns[m]);
} else {
for (var j = btns.length - 1; j >= 0; j--) {
if (!__crowded()) break;
__collapse(btns[j]);
}
if (__btnClipped()) for (var m2 = 0; m2 < btns.length; m2++) __collapse(btns[m2]);
}
grp.__bfKey = key;
}
try { if (window.__syncIconTips) window.__syncIconTips(); } catch (eT1) {}
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.addEventListener('resize', function () {
clearTimeout(window.__btnFitTimer);
window.__btnFitTimer = setTimeout(function () { window.__btnFit(); }, 150);
});
(function () {
try {
if (window.__btnFontReadyHooked) return;
if (!document.fonts || !document.fonts.ready || typeof window.__btnFit !== 'function') return;
window.__btnFontReadyHooked = 1;
var __run = function () {
try {
window.__bfDirty = 1;
window.__btnFit();
} catch (e) { if (window.__silent) window.__silent(e); }
};
document.fonts.ready.then(function () {
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(__run, 0); }, { once: true });
else setTimeout(__run, 0);
});
} catch (e) { if (window.__silent) window.__silent(e); }
})();
(function () {
if (!window.MutationObserver || !document.head) return;
try {
if (window.__bfHeadMO) return;
window.__bfHeadMO = new MutationObserver(function () {
clearTimeout(window.__bfHeadT);
window.__bfHeadT = setTimeout(function () {
window.__bfDirty = 1;
if (window.__btnFit) window.__btnFit();
}, 160);
});
window.__bfHeadMO.observe(document.head, { childList: true, subtree: true, characterData: true });
} catch (e) {}
})();
window.__modalScroll = (function () {
var lastKey = {};
var posMap = {};
function scrollers(mask) {
var list = [mask];
try {
var inl = mask.querySelectorAll('.modal-box, .form, .rte-editor, .preview-body, [id="bindingsScroll"]');
Array.prototype.forEach.call(inl, function (el) { if (list.indexOf(el) === -1) list.push(el); });
} catch (e) { if (window.__silent) window.__silent(e); }
return list;
}
function open(mask, objKey) {
if (!mask) return;
var mk = mask.id || '';
if (!mk) return;
if (objKey == null) { lastKey[mk] = null; return; }
var key = String(objKey);
var prev = lastKey[mk];
var scs = scrollers(mask);
if (prev != null && prev !== key) {
scs.forEach(function (el, i) { posMap[mk + '|' + prev + '|' + i] = el.scrollTop || 0; });
}
scs.forEach(function (el, i) {
var saved = (prev === key) ? (el.scrollTop || 0) : posMap[mk + '|' + key + '|' + i];
el.scrollTop = (saved != null) ? saved : 0;
});
lastKey[mk] = key;
}
function forget(mask, objKey) {
if (!mask) return;
var mk = mask.id || '';
if (!mk) return;
var key = (objKey == null) ? lastKey[mk] : String(objKey);
if (key == null) return;
scrollers(mask).forEach(function (el, i) { try { delete posMap[mk + '|' + key + '|' + i]; } catch (e) { if (window.__silent) window.__silent(e); } });
if (lastKey[mk] === key) lastKey[mk] = null;
}
return { open: open, forget: forget };
})();
window.warn = function (t) {
if (document.getElementById('__deployWarn')) return;
var b = document.createElement('div');
b.id = '__deployWarn';
b.style.cssText = 'position:fixed;left:0;top:0;right:0;z-index:100200;background:var(--red-strong);color:#fff;font:14px/1.6 sans-serif;padding:10px 14px;text-align:center;box-shadow:var(--shadow-pop,0 4px 16px rgba(0,0,0,0.14))';
b.textContent = t;
if (document.body) document.body.appendChild(b);
document.addEventListener('DOMContentLoaded', function () { if (!b.parentNode && document.body) document.body.appendChild(b); });
};
window.__cpPanel = function (opts) {
if (!window.__uiCommonLoaded) return;
if (window.__cpPanelInst) { window.__cpPanelInst.setCmds(opts && opts.cmds); return; }
opts = opts || {};
var getCmds = opts.cmds || function () { return []; };
var getStatus = opts.status || function () { return null; };
var busySel = opts.busy || '.modal-mask.open, .kf-mask.open, .share-mask.open, .ann-mask.open';
var mask = document.createElement('div');
mask.className = 'cp-mask'; mask.id = 'cpMask';
mask.innerHTML =
'<div class="cp-box" role="dialog" aria-label="命令面板">' +
'<input class="cp-input" id="cpInput" autocomplete="off" />' +
'<div class="cp-list" id="cpList"></div>' +
'</div>';
document.body.appendChild(mask);
var input = mask.querySelector('#cpInput'), listEl = mask.querySelector('#cpList');
var items = [], active = 0;
function cpClose() { mask.classList.remove('open'); input.value = ''; input.blur(); }
function cpRender() {
var kw = input.value.trim().toLowerCase();
var all = [];
try { all = getCmds() || []; } catch (e) { if (window.__silent) window.__silent(e); }
items = !kw ? all : all.filter(function (c) { return (c.lab + ' ' + c.kw).toLowerCase().indexOf(kw) !== -1; });
items = items.slice(0, 10); active = Math.min(active, Math.max(0, items.length - 1));
if (!items.length) {
var _st = getStatus();
if (_st === 'loading') { listEl.innerHTML = '<div class="cp-empty">正在搜索</div>'; return; }
if (_st === 'error') { listEl.innerHTML = '<div class="cp-empty">搜索失败</div>'; return; }
listEl.innerHTML = '<div class="cp-empty">暂无内容</div>'; return;
}
listEl.innerHTML = '';
items.forEach(function (c, i) {
var it = document.createElement('div');
it.className = 'cp-item' + (i === active ? ' active' : '');
var lab = document.createElement('span'); lab.className = 'cp-lab'; lab.textContent = c.lab;
var tag = document.createElement('span'); tag.className = 'cp-tag'; tag.textContent = c.tag;
it.appendChild(lab); it.appendChild(tag);
it.addEventListener('mouseenter', function () { active = i; cpPaint(); });
it.addEventListener('click', function () { cpRun(i); });
listEl.appendChild(it);
});
}
function cpPaint() {
Array.prototype.forEach.call(listEl.querySelectorAll('.cp-item'), function (el, i) { el.classList.toggle('active', i === active); });
var cur = listEl.querySelectorAll('.cp-item')[active]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
}
function cpRun(i) { var c = items[i]; if (!c) return; cpClose(); try { c.run(); } catch (e) { if (window.__silent) window.__silent(e); } }
input.addEventListener('input', function () { active = 0; cpRender(); });
mask.addEventListener('click', function (e) { if (e.target === mask) cpClose(); });
input.addEventListener('keydown', function (e) {
if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { active = (active + 1) % items.length; cpPaint(); } }
else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { active = (active - 1 + items.length) % items.length; cpPaint(); } }
else if (e.key === 'Enter') { e.preventDefault(); cpRun(active); }
else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cpClose(); }
});
document.addEventListener('keydown', function (e) {
if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
e.preventDefault();
if (mask.classList.contains('open')) { cpClose(); return; }
if (busySel && document.querySelector(busySel)) return;
active = 0; cpRender(); mask.classList.add('open'); setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e1) { input.focus(); } }, 0);
}
});
var tryReg = function () {
if (window.__modalKit) { window.__modalKit.register(mask, { discard: cpClose, stash: cpClose }); return true; }
return false;
};
if (!tryReg()) {
var n = 0;
var t = setInterval(function () { if (tryReg() || ++n > 40) clearInterval(t); }, 50);
}
window.__cpPanelInst = { setCmds: function (fn) { if (fn) getCmds = fn; }, refresh: function () { if (mask.classList.contains('open')) cpRender(); } };
};
window.__imgVer = function () {
try { return String(window.IMG_VERSION || '330').replace(/^v/, ''); } catch (e) { return '330'; }
};
window.__kefuQrSrc = function () { return window.__contactQr || ''; };
(function () {
function syncImgVersion() {
try {
var v = window.IMG_VERSION;
if (!v) return;
v = String(v).replace(/^v/, '');
var imgs = document.querySelectorAll('img[src*="/assets/images/"]');
for (var i = 0; i < imgs.length; i++) {
var im = imgs[i];
var src = im.getAttribute('src') || '';
if (src.indexOf('?v=' + v) !== -1) continue;
var base = src.split('?')[0];
im.setAttribute('src', base + '?v=' + v);
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncImgVersion);
else syncImgVersion();
})();
(function () {
function runA11y() {
try {
var bs = document.querySelectorAll('button, [role="button"], a[title]');
for (var i = 0; i < bs.length; i++) {
var b = bs[i];
if (b.getAttribute('aria-label')) continue;
var t = b.getAttribute('title');
if (!t) continue;
b.setAttribute('aria-label', t);
}
} catch (e) { if (window.__silent) window.__silent(e); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', runA11y);
else runA11y();
var __n = 0;
var __t = setInterval(function () { runA11y(); if (++__n > 10) clearInterval(__t); }, 800);
})();
window.__showLoadRetry = function (container, retryFn) {
try {
if (!container) return;
var old = container.querySelector('.load-retry');
if (old) old.parentNode.removeChild(old);
var box = document.createElement('div');
box.className = 'load-retry';
var t = document.createElement('div');
t.textContent = '网络异常';
var b = document.createElement('button');
b.type = 'button'; b.className = 'lr-btn'; b.textContent = '重试';
b.addEventListener('click', function () {
if (b.disabled) return;
if (window.__btnBusy) window.__btnBusy(b);
try { window.__clearLoadRetry(container); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (retryFn) retryFn(); } catch (e2) { if (window.__silent) window.__silent(e2); }
try { if (window.__btnIdle) window.__btnIdle(b); } catch (e3) { if (window.__silent) window.__silent(e3); }
});
box.appendChild(t); box.appendChild(b);
container.appendChild(box);
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__clearLoadRetry = function (container) {
try {
if (!container) return;
var el = container.querySelector('.load-retry');
if (el && el.parentNode) el.parentNode.removeChild(el);
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__renderCarousel = function (carouselEl, trackEl, dotsEl, fallbackImgEl, images, ph) {
if (!carouselEl || !trackEl) return;
if (carouselEl.__ccTimer) { clearInterval(carouselEl.__ccTimer); carouselEl.__ccTimer = null; }
if (!images || images.length <= 1) {
carouselEl.style.display = 'none';
if (fallbackImgEl) {
fallbackImgEl.style.display = '';
fallbackImgEl.src = images && images[0] ? images[0] : '';
}
return;
}
carouselEl.style.display = '';
if (fallbackImgEl) fallbackImgEl.style.display = 'none';
var st = carouselEl.__ccState || (carouselEl.__ccState = { idx: 0, len: images.length });
st.idx = 0; st.len = images.length;
trackEl.innerHTML = '';
images.forEach(function (url, i) {
var slide = document.createElement('div');
slide.className = 'cc-slide';
var img = document.createElement('img');
img.alt = '封面图 ' + (i + 1);
img.decoding = 'async';
if (i === 0) img.className = 'cover-enter';
img.style.opacity = '0';
img.style.cursor = 'zoom-in';
img.onload = function () { img.style.opacity = '1'; };
img.onerror = function () { img.style.opacity = '1'; img.classList.add('media-fail'); img.src = ph || window.__IMG_PLACEHOLDER || ''; };
img.addEventListener('click', function () {
if (trackEl.__ccDragged) { trackEl.__ccDragged = false; return; }
if (window.openLightbox) window.openLightbox(url, { list: images.slice(), from: img });
});
slide.appendChild(img);
img.src = url;
trackEl.appendChild(slide);
});
if (dotsEl) {
dotsEl.innerHTML = '';
images.forEach(function (_, i) {
var dot = document.createElement('span');
dot.className = 'cc-dot' + (i === 0 ? ' active' : '');
dot.addEventListener('click', function () { goToSlide(i); });
dotsEl.appendChild(dot);
});
}
function goToSlide(idx) {
st.idx = (idx + st.len) % st.len;
trackEl.style.transition = 'transform var(--dur-slow) cubic-bezier(.34,1.3,.64,1)';
trackEl.style.transform = 'translateX(-' + (st.idx * 100) + '%)';
clearTimeout(trackEl.__ccTrT);
trackEl.__ccTrT = setTimeout(function () { trackEl.style.transition = ''; }, 340);
}
var __sx = 0, __dx = 0, __drag = false;
trackEl.style.touchAction = 'pan-y';
carouselEl.addEventListener('touchstart', function (e) { if (e.touches.length !== 1) return; __sx = e.touches[0].clientX; __dx = 0; __drag = true; trackEl.style.transition = 'none'; }, { passive: true });
carouselEl.addEventListener('touchmove', function (e) { if (!__drag || !e.touches.length) return; __dx = e.touches[0].clientX - __sx; trackEl.style.transform = 'translateX(calc(-' + (st.idx * 100) + '% + ' + __dx + 'px))'; }, { passive: true });
carouselEl.addEventListener('touchend', function () {
if (!__drag) return; __drag = false;
var _th = (carouselEl.offsetWidth || 320) * 0.18;
if (__dx < -_th && st.idx < images.length - 1) st.idx++;
else if (__dx > _th && st.idx > 0) st.idx--;
trackEl.style.transition = 'transform var(--dur-slow) cubic-bezier(.34,1.3,.64,1)';
trackEl.style.transform = 'translateX(-' + (st.idx * 100) + '%)';
clearTimeout(trackEl.__ccTrT); trackEl.__ccTrT = setTimeout(function () { trackEl.style.transition = ''; }, 340);
if (dotsEl) dotsEl.querySelectorAll('.cc-dot').forEach(function (d, i) { d.classList.toggle('active', i === st.idx); });
__dx = 0;
});
if (dotsEl) dotsEl.querySelectorAll('.cc-dot').forEach(function (d, i) { d.classList.toggle('active', i === st.idx); });
restartTimer();
function pause() { if (carouselEl.__ccTimer) { clearInterval(carouselEl.__ccTimer); carouselEl.__ccTimer = null; } }
function restartTimer() { pause(); carouselEl.__ccTimer = setInterval(function () { goToSlide(st.idx + 1); }, 3000); }
carouselEl.__ccPause = pause;
if (!carouselEl.__ccBound) {
carouselEl.__ccBound = true;
carouselEl.addEventListener('mouseenter', function () { pause(); });
carouselEl.addEventListener('mouseleave', function () { restartTimer(); });
carouselEl.addEventListener('touchstart', function () { pause(); }, { passive: true });
carouselEl.addEventListener('touchend', function () {
clearTimeout(carouselEl.__ccResume);
carouselEl.__ccResume = setTimeout(function () { restartTimer(); }, 8000);
});
trackEl.addEventListener('touchstart', function (e) {
trackEl.__ccStartX = e.touches[0].clientX;
trackEl.__ccStartT = Date.now();
trackEl.__ccDrag = true; trackEl.__ccDragged = false;
trackEl.classList.add('dragging');
}, { passive: true });
trackEl.addEventListener('touchmove', function (e) {
if (!trackEl.__ccDrag) return;
trackEl.__ccDragged = true;
var dx = e.touches[0].clientX - trackEl.__ccStartX;
if ((st.idx === 0 && dx > 0) || (st.idx === st.len - 1 && dx < 0)) dx = dx * 0.16;
trackEl.style.transform = 'translateX(calc(-' + (st.idx * 100) + '% + ' + dx + 'px))';
}, { passive: true });
trackEl.addEventListener('touchend', function (e) {
trackEl.__ccDrag = false; trackEl.classList.remove('dragging');
var dx = (e.changedTouches[0] || e.touches[0]).clientX - trackEl.__ccStartX;
var w = carouselEl.clientWidth || 375;
var v = Math.abs(dx) / Math.max(1, Date.now() - (trackEl.__ccStartT || Date.now()));
if ((dx < 0 && (Math.abs(dx) > w * 0.25 || v > 0.35)) ) goToSlide(st.idx + 1);
else if ((dx > 0 && (Math.abs(dx) > w * 0.25 || v > 0.35))) goToSlide(st.idx - 1);
else goToSlide(st.idx);
});
trackEl.addEventListener('mousedown', function (e) { trackEl.__ccStartX = e.clientX; trackEl.__ccDrag = true; trackEl.__ccDragged = false; trackEl.classList.add('dragging'); e.preventDefault(); });
trackEl.addEventListener('mousemove', function (e) { if (!trackEl.__ccDrag) return; trackEl.__ccDragged = true; var dx = e.clientX - trackEl.__ccStartX; trackEl.style.transform = 'translateX(calc(-' + (st.idx * 100) + '% + ' + dx + 'px))'; });
trackEl.addEventListener('mouseup', function (e) {
trackEl.__ccDrag = false; trackEl.classList.remove('dragging');
var dx = e.clientX - trackEl.__ccStartX;
var w2 = carouselEl.clientWidth || 375;
if (dx < 0 && Math.abs(dx) > w2 * 0.25) goToSlide(st.idx + 1);
else if (dx > 0 && Math.abs(dx) > w2 * 0.25) goToSlide(st.idx - 1);
else goToSlide(st.idx);
});
trackEl.addEventListener('mouseleave', function () { if (trackEl.__ccDrag) { trackEl.__ccDrag = false; trackEl.classList.remove('dragging'); goToSlide(st.idx); } });
}
restartTimer();
};
var __PH_LIGHT_80 = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2280%22 viewBox=%220 0 24 24%22%3E%3Crect width=%2224%22 height=%2224%22 rx=%223%22 fill=%22%23f5f5f5%22/%3E%3Cpath d=%22M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z%22 fill=%22%23c3ccd6%22/%3E%3Ccircle cx=%2212%22 cy=%2217.5%22 r=%221.7%22 fill=%22%23c3ccd6%22/%3E%3C/svg%3E';;
var __PH_DARK_80 = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2280%22 viewBox=%220 0 24 24%22%3E%3Crect width=%2224%22 height=%2224%22 rx=%223%22 fill=%22%232b3a4c%22/%3E%3Cpath d=%22M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z%22 fill=%22%2355697f%22/%3E%3Ccircle cx=%2212%22 cy=%2217.5%22 r=%221.7%22 fill=%22%2355697f%22/%3E%3C/svg%3E';
Object.defineProperty(window, '__IMG_PLACEHOLDER', { configurable: true, get: function () {
try { return document.documentElement.getAttribute('data-theme') === 'dark' ? __PH_DARK_80 : __PH_LIGHT_80; } catch (e) { return __PH_LIGHT_80; }
} });
document.addEventListener('error', function (e) {
var t = e.target;
if (!t || t.tagName !== 'IMG') return;
if (t.closest && t.closest('.upfield-pv')) return;
if (t.getAttribute('data-ph-done') === '1') return;
t.setAttribute('data-ph-done', '1');
try {
t.classList.add('media-fail');
t.removeAttribute('srcset');
t.src = window.__IMG_PLACEHOLDER || '';
t.style.opacity = '1';
} catch (e0) {}
}, true);
window.__logoFail = function (im) {
try {
im.onerror = null;
im.src = (window.__IMG_PLACEHOLDER || ''); if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; im.style.opacity = '1'; if (im.parentNode) { im.parentNode.style.opacity = '1'; if (!im.parentNode.classList.contains('logo-enter')) im.parentNode.classList.add('logo-enter'); } } catch (e) { if (window.__silent) window.__silent(e); } };
window.__setPagerDisabled = function (btn, disabled) { btn.disabled = disabled; btn.style.opacity = disabled ? '0.4' : ''; };
window.__btnIcon = function (name) {
var P = {
edit: '<path d="M4 20h4L20 8l-4-4L4 16v4z"/><path d="M14.5 5.5l4 4"/>',
copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h8"/>',
hide: '<path d="M3 3l18 18"/><path d="M10.6 5.2A7.5 7.5 0 0112 5c5 0 9 7 9 7a15 15 0 01-2.3 3"/><path d="M6.3 6.4A15 15 0 003 12s4 7 9 7a7.4 7.4 0 003.2-.7"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
show: '<path d="M3 12s4-7 9-7 9 7 9 7-4 7-9 7-9-7-9-7z"/><circle cx="12" cy="12" r="3"/>',
del: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
code: '<path d="M8 8l-4 4 4 4"/><path d="M16 8l4 4-4 4"/>',
key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3"/><path d="M17 6l3 3"/>',
bind: '<path d="M9 15l6-6"/><path d="M11 6l1-1a4 4 0 016 6l-1 1"/><path d="M13 18l-1 1a4 4 0 01-6-6l1-1"/>',
add: '<path d="M12 5v14"/><path d="M5 12h14"/>',
save: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 4v5h6V4"/><path d="M8 20v-6h8v6"/>',
close: '<path d="M6 6l12 12M18 6L6 18"/>',
share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
service: '<path d="M4 13a8 8 0 018-8 8 8 0 018 8v1a3 3 0 01-3 3H7a3 3 0 01-3-3z"/><path d="M9 13h.01M12 13h.01M15 13h.01"/>',
export: '<path d="M12 3v12"/><path d="M8 11l4 4 4-4"/><path d="M4 21h16"/>',
cat: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="15" width="7" height="5" rx="1.5"/><rect x="14" y="15" width="7" height="5" rx="1.5"/>',
refresh: '<path d="M20 12a8 8 0 10-3 6.2"/><path d="M20 6v6h-6"/>',
check: '<path d="M4 12l5 5L20 6"/>',
up: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
stats: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
price: '<circle cx="12" cy="12" r="9"/><path d="M8.5 7.5L12 12l3.5-4.5"/><path d="M12 12v5"/><path d="M9 13.5h6M9 16h6"/>',
logout: '<path d="M9 4h7a2 2 0 012 2v12a2 2 0 01-2 2H9"/><path d="M13 12H3"/><path d="M6 9l-3 3 3 3"/>',
search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
down: '<path d="M12 3v12"/><path d="M8 11l4 4 4-4"/><path d="M5 21h14"/>',
list: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>',
gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
prev: '<path d="M15 5l-7 7 7 7"/>',
next: '<path d="M9 5l7 7-7 7"/>',
jump: '<path d="M4 19h16"/><path d="M12 15V4"/><path d="M8 8l4-4 4 4"/>',
cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>',
compare: '<path d="M7 20V9"/><path d="M17 20V4"/><path d="M4 20h16"/>',
bug: '<path d="M9 4l1.5 2.5h3L15 4"/><rect x="6" y="7" width="12" height="11" rx="5"/><path d="M3 11h3M18 11h3M3 16h3M18 16h3M12 7v11"/>',
speed: '<path d="M4 18a8 8 0 0116 0"/><path d="M12 18l4.5-5"/><circle cx="12" cy="18" r="1.4"/>',
wrench: '<path d="M14.7 6.3a4 4 0 105.3 5.3l-5.3-5.3z"/><path d="M13.3 7.7L4 17v3h3l9.3-9.3"/>',
chevUp: '<path d="M6 15l6-6 6 6"/>'
};
var __calN = /^cal(\d+)$/.exec(name);
if (__calN) {
var __num = __calN[1];
return '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
+ '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/>'
+ '<path d="M8 2.4v3.4M16 2.4v3.4M3 9.4h18"/>'
+ '<text x="12" y="18.6" font-size="' + (__num.length > 1 ? 7.6 : 10) + '" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">' + __num + '</text>'
+ '</svg>';
}
var d = P[name];
if (!d) return '';
return '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
};
window.__autoDecorate = function (root) {
try {
var scope = root || document;
var MAP = [
[/^批量导入$/, 'down'],
[/^上一页$/, 'prev'], [/^下一页$/, 'next'], [/^跳转$/, 'jump'],
[/^\d+天$/, 'cal'],
[/^对比上期$|^显示本期$/, 'compare'],
[/^应用$/, 'check'],
[/^前端报错$/, 'bug'], [/^性能实测$/, 'speed'],
[/^基本设置$/, 'gear'], [/^内容管理$/, 'list'], [/^系统维护$/, 'wrench'], [/^账号安全$/, 'key'],
[/^收起$/, 'chevUp'],
[/确定|保存|提交/, 'save'], [/退出/, 'logout'], [/取消|关闭|返回/, 'close'], [/删除/, 'del'], [/编辑/, 'edit'],
[/复制/, 'copy'], [/显示|查看|预览/, 'show'], [/隐藏|下架/, 'hide'], [/新增|添加/, 'add'],
[/重试|刷新|换一?张/, 'refresh'], [/导出/, 'export'], [/上传/, 'up'], [/下载/, 'down'],
[/改分类|分类/, 'cat'], [/改价格|价格/, 'price'],
[/搜索/, 'search'], [/分享|发送/, 'share'], [/客服|咨询/, 'service'], [/登录/, 'check'], [/全选/, 'check'],
[/采集|抓取|自动|定时/, 'refresh'], [/打开|前往|访问/, 'show'], [/粘贴|录入/, 'add'], [/上架|发布/, 'up'],
[/缓存|回收|恢复/, 'refresh'], [/信息|账号|权限/, 'gear'], [/密码/, 'key'], [/密码/, 'key'], [/公告|通知/, 'share'], [/日志|记录/, 'list'], [/体检|检查/, 'check'],
[/恢复|还原/, 'refresh'], [/清空|清除/, 'close'], [/批量/, 'list'], [/统计|报表/, 'stats'],
[/设置|配置/, 'gear'], [/排序/, 'list'], [/测试|测一下/, 'check'], [/移动|分类/, 'cat']
];
var skip = '.btn-fit, .view-btn, .rte-btn, .rte-expand, .cat-fold, .search-clear, .modal-close-x, .fc-arrow, [data-noico]';
var btns = scope.querySelectorAll('button, .btn-blue, .batch-btn');
for (var i = 0; i < btns.length; i++) {
var b = btns[i];
if (b.querySelector('svg')) continue;
if (b.querySelector('.dot-badge, .badge, .wn-badge')) continue;
if (b.matches(skip) || b.closest('.ctx-menu, .rte-toolbar') || b.querySelector('.btn-ico')) continue;
var t = (b.textContent || '').trim();
if (!t) continue;
var __day = /^(\d+)\s*天$/.exec(t);
if (__day) { window.__decorateBtn(b, 'cal' + __day[1], 3); continue; }
for (var k = 0; k < MAP.length; k++) {
if (MAP[k][0].test(t)) {
var pr = /确定|保存|编辑|显示/.test(t) ? 1 : (/删除|取消|关闭/.test(t) ? 6 : 3);
window.__decorateBtn(b, MAP[k][1], pr);
break;
}
}
}
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__autoDecorateTabs = function () {
try {
var M = { products: 'list', categories: 'cat', stats: 'stats', settings: 'gear' };
document.querySelectorAll('.tab[data-tab]').forEach(function (t) {
var ic = M[t.dataset.tab];
if (ic && window.__decorateBtn) window.__decorateBtn(t, ic, 2);
});
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__markFitGroups = function () {
try {
var SEL = '.setting-row.is-inline, .modal-footer, .extc-pops, .extc-bar, .logs-tools, .info-panel-btns, .batch-group, .tbl-opbar, .usf-body .pm-actions'
+ ', .toolbar .tb-group, .toolbar .tb-row, .toolbar .tb-row2, .stat-head-tools, #statsFilterBar, .time-filter, .stat-head-label'
+ ', .uni-pager, .stat-pager, .modal-inner-btns, .extc-batch, .p-ops, .c-meta, .u-ops'
+ ', .topbar-actions, .tabs, .topbar-right, .set-nav';
var list = document.querySelectorAll(SEL);
for (var i = 0; i < list.length; i++) {
if (list[i].classList.contains('btn-fit-group')) continue;
list[i].classList.add('btn-fit-group');
window.__bfDirty = 1;
}
var __navItem = document.querySelector('.btn-item');
if (__navItem && __navItem.parentNode && __navItem.parentNode.classList) {
if (!__navItem.parentNode.classList.contains('btn-fit-group')) {
__navItem.parentNode.classList.add('btn-fit-group');
window.__bfDirty = 1;
}
}
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__markIconTextBtns = function () {
try {
var BOX = ['.topbar-actions', '.tabs', '.topbar-right'];
for (var x = 0; x < BOX.length; x++) {
var bx = document.querySelector(BOX[x]);
if (bx && !bx.classList.contains('btn-fit-all')) { bx.classList.add('btn-fit-all'); window.__bfDirty = 1; }
}
var list = document.querySelectorAll('#mainContent .btn-item, .topbar-actions .tab, .tabs .tab[data-tab]');
for (var i = 0; i < list.length; i++) {
var b = list[i];
if (!b.querySelector('svg')) continue;
if (!b.querySelector('.btn-lab')) {
var t = b.querySelector('.btn-txt') || b.querySelector('span:not(.dot-badge)');
if (t) { t.classList.add('btn-lab'); window.__bfDirty = 1; }
}
if (!b.classList.contains('btn-fit') && !b.classList.contains('btn-fit-soft')) { b.classList.add('btn-fit-soft'); window.__bfDirty = 1; }
if (!b.hasAttribute('data-pri')) { b.setAttribute('data-pri', '1'); window.__bfDirty = 1; }
if (b.classList.contains('btn-item') && b.parentNode && b.parentNode.classList) {
if (!b.parentNode.classList.contains('btn-fit-all')) { b.parentNode.classList.add('btn-fit-all'); window.__bfDirty = 1; }
}
}
var info = document.getElementById('topInfoBtn');
if (info) {
if (!info.querySelector('.btn-lab')) {
var it = info.querySelector('.btn-txt') || info.querySelector('span:not(.dot-badge)');
if (it) { it.classList.add('btn-lab'); window.__bfDirty = 1; }
}
var infoSvg = info.querySelector('svg');
if (infoSvg && !infoSvg.classList.contains('btn-ico')) { infoSvg.classList.add('btn-ico'); window.__bfDirty = 1; }
if (!info.classList.contains('btn-fit') && !info.classList.contains('btn-fit-soft')) { info.classList.add('btn-fit-soft'); window.__bfDirty = 1; }
if (!info.hasAttribute('data-pri')) { info.setAttribute('data-pri', '1'); window.__bfDirty = 1; }
}
} catch (e) { if (window.__silent) window.__silent(e); }
};
(function () {
window.__labHidden = function (btn) {
if (!btn || btn.nodeType !== 1) return false;
try { if (btn.matches && !btn.matches('button,[role="button"],a[href],summary')) return false; } catch (eM) { return false; }
var lab = null;
try { lab = btn.querySelector('.btn-lab') || btn.querySelector('.btn-txt'); } catch (e) { return false; }
if (!lab) return false;
var cs = null;
try { cs = getComputedStyle(lab); } catch (e1) { return false; }
if (!cs) return false;
if (cs.display === 'none' || cs.visibility === 'hidden') return true;
try { if (!btn.getClientRects || !btn.getClientRects().length) return false; } catch (e3) { return false; }
try { if (lab.getBoundingClientRect().width < 1) return true; } catch (e2) {}
return false;
};
var __tipName = function (btn) {
try { return window.__btnName ? window.__btnName(btn) : ''; } catch (e) { return ''; }
};
var SEL = '#mainContent .btn-item, .topbar-actions .tab, .tabs .tab[data-tab], #topInfoBtn';
var __tipT = 0, __tipLast = 0, __TIP_GAP = 120;
window.__syncIconTips = function (force) {
var now = Date.now();
if (!force && __tipLast && (now - __tipLast) < __TIP_GAP) {
if (!__tipT) {
__tipT = setTimeout(function () {
__tipT = 0;
if (window.__syncIconTips) window.__syncIconTips(true);
}, __TIP_GAP - (now - __tipLast));
}
return;
}
if (__tipT) { clearTimeout(__tipT); __tipT = 0; }
__tipLast = Date.now();
var list;
try { list = document.querySelectorAll(SEL); } catch (e) { return; }
for (var i = 0; i < list.length; i++) {
var b = list[i];
var name = '';
var hidden = false;
try { hidden = window.__labHidden(b); } catch (e1) { hidden = false; }
if (hidden) {
name = __tipName(b);
if (name) {
try { if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', name); } catch (e2) {}
try { if (!b.getAttribute('data-tip') && !b.getAttribute('title')) { b.setAttribute('data-tip', name); b.__autoTip = 1; } } catch (e3) {}
}
continue;
}
var tip = b.getAttribute('data-tip');
if (!tip) { b.__autoTip = 0; continue; }
name = __tipName(b);
var isMirror = !!name && tip.replace(/\s+/g, ' ').trim() === name;
if (!b.__autoTip && !isMirror) continue;
var cut = false;
try { cut = !!(window.__cutX && window.__cutX(b)); } catch (e5) { cut = false; }
if (cut) continue;
try { b.removeAttribute('data-tip'); } catch (e4) {}
b.__autoTip = 0;
}
};
try {
if (window.matchMedia && !window.__tipMqHooked) {
window.__tipMqHooked = 1;
var mq = window.matchMedia('(max-width:600px)');
var onChange = function () {
if (window.__syncIconTips) window.__syncIconTips();
};
if (mq.addEventListener) mq.addEventListener('change', onChange);
else if (mq.addListener) mq.addListener(onChange);
}
} catch (e) {}
})();
window.__refreshIcons = function (withFit) {
try {
window.__autoDecorate(); window.__autoDecorateTabs(); window.__markIconTextBtns(); window.__markFitGroups();
if (window.__syncIconTips) window.__syncIconTips();
if (withFit && window.__btnFit) window.__btnFit();
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.addEventListener('DOMContentLoaded', function () {
try { window.__refreshIcons(true); window.__autoDecorateTabs(); } catch (e0) {}
setTimeout(function () { window.__refreshIcons(true); window.__autoDecorateTabs(); }, 60);
var n = 0;
var t = setInterval(function () { window.__refreshIcons(false); if (++n > 16) clearInterval(t); }, 1200);
window.addEventListener('resize', function () { clearTimeout(window.__icoT); window.__icoT = setTimeout(function () { window.__refreshIcons(true); }, 200); });
document.addEventListener('click', function () { clearTimeout(window.__icoT); window.__icoT = setTimeout(function () { window.__refreshIcons(false); }, 300); }, true);
});
window.__setBatchBar = function (bar, on) {
if (!bar) return;
on = !!on;
try { bar.style.marginBottom = on ? '0px' : '12px'; } catch (eM) {}
if (window.__foldAnim) {
window.__foldAnim(bar, on, function () { bar.classList.toggle('show', on); }, { dur: 220, closedMaxHeight: 0, endStyle: { marginBottom: on ? '12px' : '0px' } });
return;
}
if (on) {
bar.classList.add('show');
bar.style.maxHeight = bar.scrollHeight + 'px';
} else {
bar.style.maxHeight = '0px';
bar.classList.remove('show');
}
};
window.__decorateBtn = function (btn, iconName, pri) {
if (!btn || !window.__btnIcon) return btn;
try {
if (btn.querySelector('.btn-ico')) return btn;
var svg = window.__btnIcon(iconName);
if (!svg) return btn;
var lab = btn.querySelector('.btn-lab');
if (!lab) {
lab = document.createElement('span');
lab.className = 'btn-lab';
var KEEP = '.dot-badge, .badge, .wn-badge, .count, .cnt, .badge-dot, img, video, canvas';
var kept = [];
for (var ci = 0; ci < btn.childNodes.length; ci++) {
var nd = btn.childNodes[ci];
if (nd.nodeType === 1) {
if (nd.classList && nd.classList.contains('btn-ico')) continue;
try { if (nd.matches(KEEP)) { kept.push(nd); continue; } } catch (eK) {}
lab.textContent += nd.textContent || '';
} else if (nd.nodeType === 3) {
lab.textContent += nd.nodeValue || '';
}
}
btn.textContent = '';
btn.appendChild(lab);
for (var ki = 0; ki < kept.length; ki++) btn.appendChild(kept[ki]);
lab.textContent = lab.textContent.trim();
}
btn.insertAdjacentHTML('afterbegin', svg);
window.__bfDirty = 1;
if (!btn.classList.contains('btn-fit')) btn.classList.add('btn-fit-soft');
if (pri && !btn.hasAttribute('data-pri')) btn.setAttribute('data-pri', String(pri));
} catch (e) { if (window.__silent) window.__silent(e); }
return btn;
};
window.__sanitizeCore = function (html) {
if (!html) return '';
var allowed = { A:1, BR:1, P:1, STRONG:1, EM:1, B:1, I:1, U:1, S:1, SPAN:1, DIV:1, FONT:1,
UL:1, OL:1, LI:1, H1:1, H2:1, H3:1, H4:1, H5:1, H6:1, BLOCKQUOTE:1, CODE:1, PRE:1, HR:1,
IMG:1, VIDEO:1, SOURCE:1,
TABLE:1, TBODY:1, THEAD:1, TR:1, TD:1, TH:1, INPUT:1,
SVG:1, PATH:1, POLYLINE:1, LINE:1, POLYGON:1, RECT:1, CIRCLE:1, ELLIPSE:1, G:1, DEFS:1, USE:1, TEXT:1 };
var allowedAttrs = {
A: ['href','target','rel','title','data-dl'],
IMG: ['src','alt','title','style','width','height'],
VIDEO: ['src','controls','autoplay','loop','muted','poster','style','width','height'],
SOURCE: ['src','type'],
SPAN: ['style','color','data-action'],
FONT: ['color','size','face'],
DIV: ['style','data-file-id','data-file-type','data-action','data-folder-list','data-key','data-size','data-ftype','contenteditable'],
P: ['style'],
H1: ['style'], H2: ['style'], H3: ['style'], H4: ['style'], H5: ['style'], H6: ['style'],
LI: ['style'], UL: ['style'], OL: ['style'],
BLOCKQUOTE: ['style'], CODE: ['style'], PRE: ['style'],
TABLE: ['style','width'], TBODY: ['style'], THEAD: ['style'], TR: ['style'],
TD: ['style','colspan','rowspan','width'], TH: ['style','colspan','rowspan','width'],
INPUT: ['type','checked'],
BUTTON: ['type','title','data-action'],
SVG: ['viewBox','width','height','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','style'],
PATH: ['d'],
POLYLINE: ['points'],
LINE: ['x1','y1','x2','y2'],
POLYGON: ['points'],
RECT: ['x','y','width','height','rx','ry'],
CIRCLE: ['cx','cy','r'],
ELLIPSE: ['cx','cy','rx','ry'],
G: ['transform'],
USE: ['href','xlink:href'],
TEXT: ['x','y','dx','dy']
};
try {
var doc = new DOMParser().parseFromString(html, 'text/html');
var els = doc.body.querySelectorAll('*');
els.forEach(function (el) {
var tag = el.tagName.toUpperCase();
if (!allowed[tag]) {
if (tag === 'BUTTON') { if (el.parentNode) el.parentNode.removeChild(el); return; }
var text = document.createTextNode(el.textContent);
if (el.parentNode) el.parentNode.replaceChild(text, el);
return;
}
var tagAllowed = allowedAttrs[tag] || allowedAttrs[el.tagName] || [];
Array.from(el.attributes).forEach(function (attr) {
var name = attr.name.toLowerCase();
if (name.indexOf('on') === 0) { el.removeAttribute(attr.name); return; }
if (name === 'href' || name === 'src') {
var raw = String(attr.value || '');
var val = raw.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
if (val.indexOf('javascript:') === 0 || val.indexOf('data:') === 0 || val.indexOf('vbscript:') === 0) {
el.removeAttribute(attr.name);
return;
}
if (val.indexOf(':') !== -1 && !/^(https?:\/\/|mailto:|tel:)/.test(val)) {
el.removeAttribute(attr.name);
return;
}
}
if (name === 'style') {
var styleVal = attr.value.toLowerCase();
if (styleVal.indexOf('expression') !== -1 || styleVal.indexOf('url(') !== -1) {
el.removeAttribute(attr.name);
return;
}
}
if (tagAllowed.indexOf(name) === -1 && name !== 'class') {
el.removeAttribute(attr.name);
}
});
if (tag === 'A') {
el.setAttribute('target', '_blank');
el.setAttribute('rel', 'noopener noreferrer');
}
if (tag === 'VIDEO' && !el.hasAttribute('controls')) {
el.setAttribute('controls', '');
}
});
return doc.body.innerHTML;
} catch (e) {
return '';
}
};
window.__fmtDateTime = function (input, kind) {
try {
var d = (input instanceof Date) ? input : new Date(Number(input) || input);
if (isNaN(d.getTime())) return '';
var p = function (x) { return String(x).padStart(2, '0'); };
var date = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
var time = p(d.getHours()) + ':' + p(d.getMinutes());
if (kind === 'date') return date;
if (kind === 'time') return time;
return date + ' ' + time;
} catch (e) { return ''; }
};
(function () {
document.addEventListener('focusin', function (e) {
var opens = document.querySelectorAll('.modal-mask.open, .share-mask.open, .kf-mask.open');
if (!opens.length) return;
var open = opens[opens.length - 1];
if (!open.contains(e.target)) {
var f = open.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
if (f) { try { f.focus({ preventScroll: true }); } catch (err) { try { f.focus(); } catch (err2) { if (window.__silent) window.__silent(err2); } } }
}
}, true);
})();
var __PH_LIGHT_24 = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Crect width="24" height="24" rx="3" fill="%23f5f5f5"/%3E%3Cpath d="M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z" fill="%23c3ccd6"/%3E%3Ccircle cx="12" cy="17.5" r="1.7" fill="%23c3ccd6"/%3E%3C/svg%3E';;
var __PH_DARK_24 = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22%3E%3Crect width=%2224%22 height=%2224%22 rx=%223%22 fill=%22%232b3a4c%22/%3E%3Cpath d=%22M12 3.5 C 9.4 3.5, 8.3 5.6, 8.3 8.4 C 8.3 11.2, 9.6 13.1, 11 13.6 C 11.6 13.8, 12.4 13.8, 13 13.6 C 14.4 13.1, 15.7 11.2, 15.7 8.4 C 15.7 5.6, 14.6 3.5, 12 3.5 Z%22 fill=%22%2355697f%22/%3E%3Ccircle cx=%2212%22 cy=%2217.5%22 r=%221.7%22 fill=%22%2355697f%22/%3E%3C/svg%3E';
window.__fmtNum = function (v) {
var n = Number(v);
if (!isFinite(n)) return String(v == null ? '' : v);
var neg = n < 0; n = Math.abs(n);
var s = (Math.round(n * 100) / 100).toString();
var p = s.split('.');
p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
return (neg ? '-' : '') + p.join('.');
};
Object.defineProperty(window, 'WN_MEDIA_FALLBACK', { configurable: true, get: function () {
try { return document.documentElement.getAttribute('data-theme') === 'dark' ? __PH_DARK_24 : __PH_LIGHT_24; } catch (e) { return __PH_LIGHT_24; }
} });
(function () {
function syncPlaceholders() {
var dark = document.documentElement.getAttribute('data-theme') === 'dark';
var map = {};
var l24 = dark ? __PH_DARK_24 : __PH_LIGHT_24;
var l80 = dark ? __PH_DARK_80 : __PH_LIGHT_80;
map[__PH_LIGHT_24] = l24; map[__PH_DARK_24] = l24;
map[__PH_LIGHT_80] = l80; map[__PH_DARK_80] = l80;
var imgs = document.querySelectorAll('img[src^="data:image/svg+xml"]');
for (var i = 0; i < imgs.length; i++) {
var s = imgs[i].getAttribute('src') || '';
var to = map[s];
if (to && to !== s) imgs[i].setAttribute('src', to);
}
}
window.__wnSyncPlaceholders = syncPlaceholders;
try {
var mq = window.matchMedia('(prefers-color-scheme: dark)');
var on = function () { setTimeout(syncPlaceholders, 30); setTimeout(syncPlaceholders, 380); };
if (mq.addEventListener) mq.addEventListener('change', on);
else if (mq.addListener) mq.addListener(on);
} catch (e) { if (window.__silent) window.__silent(e); }
})();
window.__TYPE_LABEL = {
view: '浏览',
contact: '咨询客服',
resource_unlock: '资源码解锁',
favorite: '新增收藏',
ann_read: '公告阅读',
bind: '资源解锁',
login: '设备登录',
audit: '系统操作'
};
window.__typeLabel = function (t) {
var k = String(t || '');
return (window.__TYPE_LABEL[k] || k || '未知');
};
window.__adminEmpty = function (title, hint) {
return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:44px 16px;gap:2px;">'
+ '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="opacity:.4;margin-bottom:10px;color:var(--text-faint,#999);display:inline-block;"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>'
+ '<div style="font-size: 14px;font-weight:600;color:var(--text-light,#666);line-height:1.5;">' + String(title || '暂无内容') + '</div>'
+ (hint ? '<div style="font-size:12px;color:var(--text-faint,#999);margin-top:6px;line-height:1.6;">' + String(hint) + '</div>' : '')
+ '</div>';
};
window.__collectFileKeys = function (text) {
var out = [], seen = new Set();
var re = /\/(?:files|img)\/((?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}\.[a-zA-Z0-9]+(?:_t)?)/g;
String(text || '').replace(re, function (m, key) {
if (!seen.has(key)) { seen.add(key); out.push(key); }
return m;
});
return out;
};
window.__thumbOf = function (url) {
var u = String(url || '');
if (!/^\/img\/images\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp|gif)$/i.test(u)) return u;
return u.replace(/\.(png|jpe?g|webp|gif)$/i, '_t.webp');
};
window.__thumbIfKnown = function (url, serverThumb) {
try {
var u = String(url || '');
if (!u) return '';
var t = String(serverThumb || '');
if (t && t !== u) return t;
try {
var pid = (window.state && window.state.editingId) || '';
if (pid) {
var list = (window.state.products) || [];
for (var i = 0; i < list.length; i++) {
var p = list[i];
if (!p || String(p.id) !== String(pid)) continue;
if (p.thumb && String(p.img || '') === u) return String(p.thumb);
break;
}
}
} catch (e0) { if (window.__silent) window.__silent(e0); }
try {
var ok = JSON.parse(localStorage.getItem('wnzyq_thumb_ok') || '[]') || [];
if (ok.indexOf(u) >= 0) {
var d = window.__thumbOf(u);
return d === u ? '' : d;
}
} catch (e1) { if (window.__silent) window.__silent(e1); }
} catch (e) { if (window.__silent) window.__silent(e); }
return '';
};
window.__sanitizeHTML = function (html) {
return window.__sanitizeCore(html);
};
window.__annBindContent = function (root) {
if (!root) return;
try {
root.querySelectorAll('.fc-admin-only, .file-card-del, .file-card-type-toggle, .fremove, .fc-actions').forEach(function (n) {
if (n && n.parentNode) n.parentNode.removeChild(n);
});
} catch (e0) { if (window.__silent) window.__silent(e0); }
if (typeof window.bindMediaFail === 'function') {
try { window.bindMediaFail(root); } catch (e1) { if (window.__silent) window.__silent(e1); }
} else {
var FB = window.WN_MEDIA_FALLBACK;
try {
root.querySelectorAll('img').forEach(function (im) {
if (!FB || !im || im.dataset.annFb) return;
var fix = function () {
try { im.dataset.annFb = '1'; im.src = FB; im.classList.add('media-fail'); im.style.display = 'block'; } catch (eF) {}
};
im.addEventListener('error', fix);
var s = im.getAttribute('src') || '';
if (!s || (im.complete && im.naturalWidth === 0)) fix();
});
root.querySelectorAll('video').forEach(function (vd) {
if (!vd) return;
vd.addEventListener('error', function () {
try {
var a = document.createElement('a');
a.className = 'media-fail-link';
a.href = vd.currentSrc || vd.getAttribute('src') || '#';
a.target = '_blank'; a.rel = 'noopener';
a.textContent = '打开失败';
if (vd.parentNode) vd.parentNode.replaceChild(a, vd);
} catch (eV) {}
});
if (!vd.getAttribute('src') && !vd.querySelector('source') && vd.parentNode) vd.parentNode.removeChild(vd);
});
} catch (e2) { if (window.__silent) window.__silent(e2); }
}
if (typeof window.bindLightbox === 'function') { try { window.bindLightbox(root); } catch (e3) { if (window.__silent) window.__silent(e3); } }
if (typeof window.bindQuoteCopyButtons === 'function') { try { window.bindQuoteCopyButtons(root); } catch (e4) { if (window.__silent) window.__silent(e4); } }
if (typeof window.bindFileCards === 'function') { try { window.bindFileCards(root); } catch (e5) { if (window.__silent) window.__silent(e5); } }
};
window.__renderAnnBlock = function (ann, opts) {
opts = opts || {};
var EMPTY_SVG = '<svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor" aria-hidden="true"><path d="M12 2 3 6.8v10.4L12 22l9-4.8V6.8L12 2zm7.5 5.3L12 10.9 4.5 7.3 12 3.3l7.5 4zM5 9l6.2 3.3v8.1L5 17.1V9zm8.8 11.4v-8.1L20 9v8.1l-6.2 3.3z"/></svg>';
var box = document.createElement('div');
box.className = 'ann-box ann-skin';
var title = document.createElement('div');
title.className = 'ann-title active';
title.textContent = String((ann && ann.title) || '公告');
var body = document.createElement('div');
body.className = 'ann-body';
var html = '';
try { html = window.__sanitizeHTML ? window.__sanitizeHTML(String((ann && ann.content) || '')) : String((ann && ann.content) || ''); } catch (e0) { html = ''; }
if (!html) html = '<div class="ann-empty"><div class="ann-empty-icon">' + EMPTY_SVG + '</div><div class="ann-empty-title">' + String(opts.emptyText || '暂无内容') + '</div></div>';
body.innerHTML = html;
box.appendChild(title);
box.appendChild(body);
window.__annBindContent(body);
return box;
};
document.addEventListener('focusin', function (e) {
var el = e.target;
if (!el || !el.tagName) return;
var tag = el.tagName;
if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
if (!el.closest || !el.closest('.modal-mask, .modal-box, .cp-mask, .kf-mask, .share-mask')) return;
if (el.type === 'checkbox' || el.type === 'radio' || el.type === 'file') return;
setTimeout(function () {
try {
var r = el.getBoundingClientRect();
var vh = window.innerHeight || 0;
if (r.bottom <= vh * 0.72 && r.top >= 8) return;
el.scrollIntoView({ block: 'center', behavior: 'smooth' });
} catch (e0) {}
}, 320);
}, true);
document.addEventListener('keydown', function (e) {
if (e.key !== 'Tab') return;
var masks = document.querySelectorAll('.modal-mask.open, .share-mask.open, .kf-mask.open, .qrcode-mask.open, .lightbox.open');
if (!masks.length) return;
var box = masks[masks.length - 1];
var f = box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
f = Array.prototype.filter.call(f, function (el) { return el.offsetParent !== null; });
if (!f.length) return;
var first = f[0], last = f[f.length - 1];
if (e.shiftKey && document.activeElement === first) { e.preventDefault(); try { last.focus({ preventScroll: true }); } catch (e1) { last.focus(); } }
else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); try { first.focus({ preventScroll: true }); } catch (e1) { first.focus(); } }
});
(function () {
function __toast(msg, type) {
try { if (typeof window.uiToast === 'function') window.uiToast(msg, type); else if (typeof window.showToast === 'function') window.showToast(msg, type); } catch (e) { if (window.__silent) window.__silent(e); }
}
function __makeQrUrl(pid) {
var path = /shop/i.test(window.location.pathname) ? window.location.pathname : '/shop';
return window.location.origin + path + '?pid=' + pid;
}
function __genQrPng(url, size, cb) {
try {
var QRCode = window.qrcode || window.QRCode;
if (!QRCode) { cb && cb(null); return; }
size = size || 300;
var qr = QRCode(0, 'M');
qr.addData(url);
qr.make();
var n = qr.getModuleCount();
var cell = Math.floor(size / n);
var realSize = cell * n;
var canvas = document.createElement('canvas');
canvas.width = realSize; canvas.height = realSize;
var ctx = canvas.getContext('2d');
ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, realSize, realSize);
ctx.fillStyle = '#000000';
for (var r = 0; r < n; r++) { for (var c = 0; c < n; c++) { if (qr.isDark(r, c)) ctx.fillRect(c * cell, r * cell, cell, cell); } }
cb && cb(canvas.toDataURL('image/png'));
} catch (e) { cb && cb(null); }
}
window.__genQrPng = __genQrPng;
function __isQrImg(img) {
try {
if (!img || img.tagName !== 'IMG') return false;
var cls = (img.className && typeof img.className === 'string') ? img.className : '';
if (/(^|[\s_-])qr/i.test(cls)) return true;
var alt = String(img.getAttribute('alt') || '') + String(img.getAttribute('title') || '');
if (/码图|二维码/.test(alt)) return true;
var w = img.naturalWidth || 0, h = img.naturalHeight || 0;
var src = img.currentSrc || img.src || '';
if (w > 0 && h > 0 && Math.abs(w - h) <= Math.max(4, Math.round(w * 0.02)) && /^data:image\/png/i.test(src)) return true;
} catch (e) { if (window.__silent) window.__silent(e); }
return false;
}
window.__isQrImg = __isQrImg;
function __qrFileName(pid, name) {
var base = (name || '').replace(/[\\\/:*?"<>|]/g, '-').trim();
if (!base) base = '资源' + pid;
return base + '-码图.png';
}
function __savePosterByUrl(url, onDone, title, subText, pid, name) {
__genQrPng(url, 300, function (qrUrl) {
if (!qrUrl) { __toast('生成失败', 'error'); onDone && onDone(null); return; }
try {
var W = 420, H = 470;
var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
var g = cv.getContext('2d');
g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
g.textAlign = 'center'; g.textBaseline = 'middle';
var _t = String(title || '').trim() || ('资源' + (pid || ''));
if (_t.length > 16) _t = _t.slice(0, 16);
g.fillStyle = '#222';
g.font = '600 19px system-ui, "Microsoft YaHei", sans-serif';
g.fillText(_t, W / 2, 48);
var qs = 280;
var img = new Image();
img.onload = function () {
try {
g.drawImage(img, (W - qs) / 2, 88, qs, qs);
g.fillStyle = '#999';
g.font = '15px system-ui, "Microsoft YaHei", sans-serif';
g.fillText(subText || '长按识别・查看资源', W / 2, 88 + qs + 44);
var dataUrl = cv.toDataURL('image/png');
var a = document.createElement('a');
a.href = dataUrl; a.download = __qrFileName(pid, name || title);
document.body.appendChild(a); a.click(); a.remove();
__toast('保存成功', 'success');
onDone && onDone(dataUrl);
} catch (e) { __toast('生成失败', 'error'); onDone && onDone(null); }
};
img.onerror = function () { __toast('生成失败', 'error'); onDone && onDone(null); };
img.src = qrUrl;
} catch (e) { __toast('生成失败', 'error'); onDone && onDone(null); }
});
}
window.__savePosterByUrl = __savePosterByUrl;
window.__savePosterPng = function (pid, onDone, name, subText) {
__savePosterByUrl(__makeQrUrl(pid), onDone, name, subText, pid, name);
};
window.__savePosterForFav = function (link, onDone, boxName) {
__savePosterByUrl(link, onDone, boxName ? ('收藏夹・' + boxName) : '收藏夹', '长按识别・查看收藏夹', 0, boxName || '收藏夹');
};
})();
(function () {
if (!window.visualViewport) return;
var vv = window.visualViewport;
var root = document.documentElement;
function apply() {
var kb = (window.innerHeight - vv.height) > 140;
root.classList.toggle('kb-open', kb);
root.style.setProperty('--vvh', Math.round(vv.height) + 'px');
}
try { vv.addEventListener('resize', apply); vv.addEventListener('scroll', apply); } catch (e) {}
apply();
})();
(function () {
if (window.__errHookOn) return;
window.__errHookOn = 1;
var API = '/api/error';
var MAX_PER_PAGE = 8;
var sent = {};
var sentCount = 0;
var lastAt = 0;
var queue = [];
var flushTimer = null;
var NOISE = [
/ResizeObserver loop/i,
/^Script error\.?$/i,
/chrome-extension:|moz-extension:|safari-extension:/i,
/The operation was aborted|AbortError/i,
/Failed to fetch|NetworkError when attempting to fetch/i,
/Load failed|Network request failed/i,
/^undefined is not an object \(evaluating '.*\.parentNode'\)$/i,
/Cannot read propert.*of (null|undefined) \(reading 'appendChild'\)/i,
/Non-Error promise rejection/i
];
function isNoise(msg, src) {
var s = String(msg || '') + ' ' + String(src || '');
for (var i = 0; i < NOISE.length; i++) if (NOISE[i].test(s)) return true;
if (/hm\.baidu|cnzz|google-analytics|googletagmanager|gtag|umeng|51\.la|sentry/i.test(String(src || ''))) return true;
return false;
}
function fp(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
function push(kind, msg, stack, src) {
try {
msg = String(msg || '').slice(0, 300);
if (!msg) return;
if (isNoise(msg, src) || isNoise('', src)) return;
if (sentCount >= MAX_PER_PAGE) return;
var key = fp(kind + '|' + msg);
if (sent[key]) return;
sent[key] = 1;
sentCount++;
queue.push({
kind: kind,
msg: msg,
stack: String(stack || '').slice(0, 2000),
page: String(location.pathname + location.search).slice(0, 300)
});
scheduleFlush();
} catch (e) {}
}
function scheduleFlush() {
if (flushTimer) return;
var wait = Math.max(300, 300 - (Date.now() - lastAt));
flushTimer = setTimeout(function () { flushTimer = null; flush(); }, wait);
}
function flush() {
try {
while (queue.length) {
var one = queue.shift();
var body = JSON.stringify(one);
lastAt = Date.now();
if (navigator.sendBeacon) {
var okBeacon = navigator.sendBeacon(API, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
if (okBeacon) continue;
}
try {
fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
} catch (e2) {}
}
} catch (e) {}
}
window.addEventListener('error', function (ev) {
try {
if (ev && ev.target && ev.target !== window && ev.target.tagName) {
var tag = String(ev.target.tagName).toUpperCase();
if (tag === 'SCRIPT' || tag === 'LINK') {
push('resource', '资源加载失败：' + (ev.target.src || ev.target.href || '').slice(0, 160), '', ev.target.src || ev.target.href);
}
return;
}
var msg = ev && ev.message ? ev.message : '';
var stack = (ev && ev.error && ev.error.stack) ? ev.error.stack : '';
var src = ev && ev.filename ? ev.filename : '';
push('js', (src ? msg + ' @ ' + src.split('/').pop() + ':' + (ev.lineno || 0) : msg), stack, src);
} catch (e) {}
}, true);
window.addEventListener('unhandledrejection', function (ev) {
try {
var r = ev && ev.reason;
var msg = r && (r.message || r.msg) ? (r.message || r.msg) : String(r);
var stack = r && r.stack ? r.stack : '';
push('promise', msg, stack, '');
} catch (e) {}
});
window.__reportError = function (msg, err) {
try { push('custom', msg, (err && err.stack) || String(err || ''), ''); } catch (e) {}
};
window.addEventListener('pagehide', function () { try { flush(); } catch (e) {} });
})();
(function () {
try {
if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
if (/^(localhost|127\.0\.0\.1|file)$/.test(location.hostname)) return;
var v = { path: location.pathname, lcp: 0, cls: 0, inp: 0, fcp: 0, ttfb: 0, vw: window.innerWidth || 0, conn: '' };
try { v.conn = (navigator.connection && navigator.connection.effectiveType) || ''; } catch (e) {}
try {
var nav = performance.getEntriesByType('navigation')[0];
if (nav) v.ttfb = Math.round(nav.responseStart || 0);
var fcp = performance.getEntriesByName('first-contentful-paint')[0];
if (fcp) v.fcp = Math.round(fcp.startTime);
} catch (e) {}
try {
new PerformanceObserver(function (l) {
var es = l.getEntries();
if (es.length) v.lcp = Math.round(es[es.length - 1].startTime);
}).observe({ type: 'largest-contentful-paint', buffered: true });
} catch (e) {}
try {
new PerformanceObserver(function (l) {
l.getEntries().forEach(function (e) { if (!e.hadRecentInput) v.cls += e.value; });
}).observe({ type: 'layout-shift', buffered: true });
} catch (e) {}
try {
new PerformanceObserver(function (l) {
l.getEntries().forEach(function (e) { if (e.duration > v.inp) v.inp = Math.round(e.duration); });
}).observe({ type: 'event', buffered: true, durationThreshold: 40 });
} catch (e) {}
var sent = false;
function send() {
if (sent) return;
sent = true;
try {
v.cls = Math.round(v.cls * 1000) / 1000;
if (!v.lcp && !v.cls && !v.inp && !v.fcp && !v.ttfb) return;
var body = JSON.stringify(v);
if (navigator.sendBeacon) {
if (navigator.sendBeacon('/api/vitals', new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return;
}
fetch('/api/vitals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
} catch (e) {}
}
document.addEventListener('visibilitychange', function () {
if (document.visibilityState === 'hidden') send();
});
window.addEventListener('pagehide', send);
} catch (e) {}
})();
window.__foldHeight = function (el, extra) {
if (!el) return 0;
var prevMax = el.style.maxHeight;
var prevOverflow = el.style.overflow;
try {
el.style.maxHeight = 'none';
var h = el.scrollHeight + (extra || 0);
return h;
} catch (e) {
return 0;
} finally {
el.style.maxHeight = prevMax;
el.style.overflow = prevOverflow;
void el.offsetHeight;
}
};
window.__foldAnim = function (el, open, applyState, opts) {
if (!el) return;
var o = opts || {};
var DUR = o.dur || 220;
var _arrow = null;
try {
_arrow = o.arrow || el.querySelector('.toggle-arrow');
if (!_arrow) {
var _sib = el.previousElementSibling;
if (_sib) {
if (_sib.classList && _sib.classList.contains('toggle-arrow')) _arrow = _sib;
else if (_sib.querySelector) _arrow = _sib.querySelector('.toggle-arrow');
}
if (!_arrow && el.parentElement) _arrow = el.parentElement.querySelector('.toggle-arrow');
}
} catch (eAr) { _arrow = null; }
if (_arrow && _arrow.style) { try { _arrow.style.transform = open ? 'rotate(0deg)' : 'rotate(-90deg)'; } catch (eAs) {} }
var _arrowRelease = function () {
if (_arrow && _arrow.style && applyState) { try { _arrow.style.transform = ''; } catch (eAc) {} }
};
var _cssProps = '';
var _readCssProps = function () {
try {
var _tp = String(getComputedStyle(el).transitionProperty || '');
var _keep = [];
_tp.split(',').forEach(function (p) {
p = String(p).trim();
if (!p || p === 'all' || p === 'none' || p === 'max-height') return;
if (_keep.indexOf(p) === -1) _keep.push(p);
});
_cssProps = _keep.length
? ', ' + _keep.map(function (p) { return p + ' ' + DUR + 'ms cubic-bezier(.22,1,.36,1)'; }).join(', ')
: '';
} catch (eTP) { _cssProps = ''; }
};
_readCssProps();
if (!_cssProps && el.__foldCssProps) _cssProps = el.__foldCssProps;
el.__foldCssProps = _cssProps;
if (el.__foldT) { try { clearTimeout(el.__foldT); } catch (eT) { if (window.__silent) window.__silent(eT); } el.__foldT = 0; }
var from = 0;
try { from = el.getBoundingClientRect().height; } catch (e0) { from = 0; }
if (!from) { try { from = el.offsetHeight || 0; } catch (e0b) {} }
(function pinDialogTop() {
try {
var n = el.parentNode;
var DIALOGS = ['modal-box', 'ann-box', 'wn-dlgbox', 'kf-box', 'preview-box'];
var isDialog = function (node) {
if (!node || !node.classList) return false;
for (var i = 0; i < DIALOGS.length; i++) { if (node.classList.contains(DIALOGS[i])) return true; }
return false;
};
while (n && n.nodeType === 1 && !isDialog(n)) n = n.parentNode;
if (!isDialog(n)) return;
var mask = n.parentNode;
if (!mask || !mask.classList) return;
if (!mask.classList.contains('modal-mask') && !mask.classList.contains('share-mask')) return;
if (n.dataset && n.dataset.foldTopPinned === '1') return;
var _hasArrow = false;
try {
if (el && el.querySelector && el.querySelector('.rte-expand, .ann-tabs-fold, .toggle-arrow')) _hasArrow = true;
else if (el && el.parentNode && el.parentNode.querySelector && el.parentNode.querySelector('.ann-tabs-fold')) _hasArrow = true;
} catch (eArrow) {}
if (!_hasArrow) return;
var mt = parseFloat(getComputedStyle(n).marginTop);
if (!isFinite(mt) || mt < 0) return;
n.style.setProperty('margin-top', mt + 'px', 'important');
n.style.setProperty('margin-bottom', 'auto', 'important');
if (n.dataset) n.dataset.foldTopPinned = '1';
} catch (ePin) { if (window.__silent) window.__silent(ePin); }
})();
el.style.transition = 'none';
el.style.overflow = 'hidden';
el.style.maxHeight = from + 'px';
void el.offsetHeight;
if (open && applyState) { try { applyState(); } catch (e1) { if (window.__silent) window.__silent(e1); } _arrowRelease(); }
var to;
if (open) {
to = window.__foldHeight(el, o.extra || 0) || 0;
if (!to) { el.style.transition = ''; el.style.overflow = ''; el.style.maxHeight = (o.openMaxHeight != null ? o.openMaxHeight + 'px' : 'none'); if (o.endStyle) { try { for (var _k0 in o.endStyle) { if (Object.prototype.hasOwnProperty.call(o.endStyle, _k0)) el.style[_k0] = o.endStyle[_k0]; } } catch (e2b) {} } if (o.onDone) { try { o.onDone(); } catch (e2) {} } return; }
}
var toPx = open ? to : (o.closedMaxHeight != null ? o.closedMaxHeight : 0);
el.style.transition = 'max-height ' + DUR + 'ms cubic-bezier(.22,1,.36,1)' + _cssProps;
el.style.maxHeight = toPx + 'px';
if (o.endStyle) { try { for (var _k1 in o.endStyle) { if (Object.prototype.hasOwnProperty.call(o.endStyle, _k1)) el.style[_k1] = o.endStyle[_k1]; } } catch (eES) { if (window.__silent) window.__silent(eES); } }
el.__foldT = setTimeout(function () {
el.__foldT = 0;
try { el.style.transition = ''; el.style.overflow = ''; } catch (e3) {}
try {
el.style.maxHeight = open
? (o.openMaxHeight != null ? o.openMaxHeight + 'px' : 'none')
: (o.closedMaxHeight != null ? o.closedMaxHeight + 'px' : '');
} catch (e4) {}
if (!open && applyState) { try { applyState(); } catch (e6) { if (window.__silent) window.__silent(e6); } _arrowRelease(); }
if (o.onDone) { try { o.onDone(); } catch (e5) { if (window.__silent) window.__silent(e5); } }
}, DUR + 20);
};
window.__zTop = window.__zTop || 5000;
document.addEventListener('keydown', function (e) {
try {
if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
var a = document.activeElement;
if (!a || a === document.body) return;
window.__lastHit = a;
window.__lastHitPt = null;
if (a.closest && a.closest('.modal-mask, .share-mask, .kf-mask')) return;
window.__lastOuterHit = a;
} catch (e0) {}
}, true);
document.addEventListener('pointerdown', function (e) {
try {
var hit = e.target && e.target.closest ? e.target.closest('button,a,[role="button"],[tabindex]') : null;
var inMask = e.target && e.target.closest ? e.target.closest('.modal-mask, .share-mask, .kf-mask') : null;
window.__lastHit = hit || e.target;
try { window.__lastHitPt = { x: e.clientX, y: e.clientY }; } catch (ePt) { window.__lastHitPt = null; }
if (inMask) return;
window.__lastOuterHit = window.__lastHit;
} catch (e0) {}
}, true);
window.__DS401_KEY = 'wn_draft_401';
window.__draftOwnerKey = function (maskId) {
try {
var st = window.state || null;
var m = String(maskId || '');
if (m === 'editMask') { var pid = st && st.editingId ? Number(st.editingId) : 0; return 'edit:' + (pid > 0 ? pid : 'new'); }
if (m === 'variantMask') { var vid = st && st.editingVariantId ? Number(st.editingVariantId) : 0; return 'variant:' + (vid > 0 ? vid : 'new'); }
if (m === 'catMask') { var cid = st && st.catEditingId ? Number(st.catEditingId) : 0; return 'cat:' + (cid > 0 ? cid : 'new'); }
if (m === 'annMask') { var sa = window.stateAnn || null; var aid = sa && sa.curId ? Number(sa.curId) : 0; return 'ann:' + (aid > 0 ? aid : 'new'); }
return '';
} catch (e) { return ''; }
};
window.__draftOwnerLabel = function (maskId) {
var m = String(maskId || '');
if (m === 'editMask') return '资源';
if (m === 'variantMask') return '类型';
if (m === 'catMask') return '分类';
if (m === 'annMask') return '公告';
return '内容';
};
window.__snapOpenForms = function () {
try {
var masks = document.querySelectorAll('.modal-mask.open');
if (!masks.length) return 0;
var out = { at: Date.now(), masks: [] };
Array.prototype.forEach.call(masks, function (m) {
if (!m.id) return;
var fields = {};
Array.prototype.forEach.call(m.querySelectorAll('input[id], textarea[id], select[id]'), function (el) {
if (el.type === 'file' || el.type === 'password') return;
fields[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? 1 : 0) : el.value;
});
var rte = {};
Array.prototype.forEach.call(m.querySelectorAll('[contenteditable="true"][id]'), function (el) {
var html = el.innerHTML || '';
if (html) rte[el.id] = html;
});
if (!Object.keys(fields).length && !Object.keys(rte).length) return;
out.masks.push({ id: m.id, owner: window.__draftOwnerKey(m.id), fields: fields, rte: rte });
});
if (!out.masks.length) return 0;
sessionStorage.setItem(window.__DS401_KEY, JSON.stringify(out));
return out.masks.length;
} catch (e) { return 0; }
};
window.__pending401 = null;
window.__applyPending401 = function () {
var data = window.__pending401;
if (!data) return 0;
var filled = 0;
var rest = [];
data.masks.forEach(function (mm) {
var mask = document.getElementById(mm.id);
if (!mask || !mask.classList.contains('open')) { rest.push(mm); return; }
var curOwner = window.__draftOwnerKey(mm.id);
if (mm.owner && curOwner && mm.owner !== curOwner) {
try { if (window.showToast) window.showToast('数据失效', 'warning'); } catch (eT) {}
return;
}
var n = 0;
Object.keys(mm.fields || {}).forEach(function (id) {
var el = document.getElementById(id);
if (!el || (mask.contains && !mask.contains(el))) return;
if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!mm.fields[id];
else el.value = mm.fields[id];
try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
n++;
});
Object.keys(mm.rte || {}).forEach(function (id) {
var el = document.getElementById(id);
if (!el || (mask.contains && !mask.contains(el))) return;
try { el.innerHTML = mm.rte[id]; } catch (e) { return; }
try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
n++;
});
data.filledTotal = (data.filledTotal || 0) + n;
filled += n;
});
data.masks = rest;
if (filled > 0) {
try { if (window.showToast) window.showToast('数据恢复', 'success'); } catch (e) {}
}
if (!rest.length) {
window.__pending401 = null;
try { sessionStorage.removeItem(window.__DS401_KEY); } catch (e) {}
try { if (data.__timer) clearInterval(data.__timer); } catch (e) {}
}
return filled;
};
window.__restoreForms401 = function () {
try {
var raw = sessionStorage.getItem(window.__DS401_KEY);
if (!raw) return 0;
var data = JSON.parse(raw);
if (!data || !data.masks || !data.masks.length || (Date.now() - Number(data.at || 0) > 30 * 60 * 1000)) {
sessionStorage.removeItem(window.__DS401_KEY); return 0;
}
window.__pending401 = data;
var n = window.__applyPending401();
if (n) return n;
if (!window.__pending401) return 0;
if (!window.__pending401.__timer) {
var tries = 0;
window.__pending401.__timer = setInterval(function () {
tries++;
var got = 0;
try { got = window.__applyPending401(); } catch (e) {}
if (got || !window.__pending401 || tries > 300) {
try { clearInterval(window.__pending401 && window.__pending401.__timer); } catch (e) {}
if (window.__pending401) window.__pending401.__timer = null;
}
}, 400);
}
try { if (window.showToast) window.showToast('数据恢复', 'info'); } catch (e) {}
return 0;
} catch (e) { return 0; }
};
(function () {
if (!window.MutationObserver || !document.body) return;
var t = 0;
function check() {
if (!window.__pending401) return;
clearTimeout(t);
t = setTimeout(function () { try { window.__applyPending401(); } catch (e) {} }, 650);
}
try { new MutationObserver(check).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (e) {}
})();
var __POP_SPECS = [
{ root: '.modal-mask.open, .share-mask.open, .kf-mask.open, .lightbox-mask.open, .qr-preview-mask.open, .ann-mask.open', panel: '.modal-box,.kf-box,.wn-dlgbox,.ann-box,.lightbox-box,.qr-preview-box' },
{ root: '.cp-mask.open', panel: '.cp-box' },
{ root: '.dt-pop.open', panel: '' },
{ root: '.sugg-pop', panel: '' },
{ root: '.rte-pop', panel: '' },
{ root: '.ui-toast', panel: '' },
{ root: '.cat-picker-panel.open, .cat-picker.open .cat-picker-panel, .select-picker.open .cat-picker-panel', panel: '' }
];
function __popPct(v) { return v < 0 ? 0 : (v > 100 ? 100 : v); }
window.__popOrigin = function (triggerEl, panelEl, opts) {
opts = opts || {};
if (!panelEl || !panelEl.getBoundingClientRect) return null;
var pt = opts.point || null;
if (!pt && triggerEl && triggerEl.getBoundingClientRect) {
var tr = triggerEl.getBoundingClientRect();
pt = { x: tr.left + tr.width / 2, y: tr.top + tr.height / 2 };
}
if (!pt) return null;
var w = panelEl.offsetWidth || 0, h = panelEl.offsetHeight || 0;
if (opts.mode === 'corner') {
return (pt.x > window.innerWidth - w - 40) ? 'right top' : 'left top';
}
if (!(w > 4) || !(h > 4)) return null;
var pr = panelEl.getBoundingClientRect();
var left = (pr.left + pr.width / 2) - w / 2;
var top = (pr.top + pr.height / 2) - h / 2;
var ox = __popPct((pt.x - left) / w * 100);
var oy = __popPct((pt.y - top) / h * 100);
return Math.round(ox) + '% ' + Math.round(oy) + '%';
};
function __popTriggerOf(panel) {
var a = panel && panel.__anchor;
if (a && a.nodeType === 1 && document.contains(a)) return a;
var l = window.__lastHit;
if (l && l.nodeType === 1 && document.contains(l)) return l;
return null;
}
var __popLive = [];
window.__syncPopOrigins = function () {
var seen = [], i, r, k;
for (i = 0; i < __POP_SPECS.length; i++) {
var spec = __POP_SPECS[i], roots;
try { roots = document.querySelectorAll(spec.root); } catch (e) { continue; }
for (r = 0; r < roots.length; r++) {
var panel = spec.panel ? roots[r].querySelector(spec.panel) : roots[r];
if (!panel || seen.indexOf(panel) >= 0) continue;
if (panel.__popOpen) { seen.push(panel); continue; }
panel.__popOpen = true;
var _tg = __popTriggerOf(panel);
var _pt = (_tg && window.__lastHit === _tg && window.__lastHitPt) ? window.__lastHitPt : null;
var val = window.__popOrigin(_tg, panel, { point: _pt });
try {
if (val) panel.style.setProperty('--pop-origin', val);
else panel.style.removeProperty('--pop-origin');
} catch (e2) {}
seen.push(panel);
}
}
for (k = 0; k < __popLive.length; k++) {
var old = __popLive[k];
if (seen.indexOf(old) >= 0) continue;
old.__popOpen = false;
try { old.style.removeProperty('--pop-origin'); } catch (e3) {}
}
__popLive = seen;
};
var __MASK_CLS = ['modal-mask', 'share-mask', 'kf-mask', 'lightbox', 'cp-mask', 'stat-modal'];
function __isRaiseMask(el) {
if (!el || !el.classList) return false;
for (var i = 0; i < __MASK_CLS.length; i++) { if (el.classList.contains(__MASK_CLS[i])) return true; }
return false;
}
window.__isRaiseMask = __isRaiseMask;
window.__raiseMask = function (el) {
if (!__isRaiseMask(el)) return;
try {
if (!el.__focusReturn) {
var _a = document.activeElement;
var _outside = _a && _a !== document.body && _a !== document.documentElement && !el.contains(_a);
if (_outside) el.__focusReturn = _a;
else if (window.__lastOuterHit && document.contains(window.__lastOuterHit)) el.__focusReturn = window.__lastOuterHit;
}
if (el.parentNode && el.parentNode !== document.body) document.body.appendChild(el);
try { if (window.__layer) window.__layer.scan(); } catch (eZ) { if (window.__silent) window.__silent(eZ); }
try {
var _kids = el.children || [];
for (var _ki = 0; _ki < _kids.length; _ki++) {
var _k = _kids[_ki];
if (_k && _k.nodeType === 1 && _k.dataset && _k.dataset.foldTopPinned) {
delete _k.dataset.foldTopPinned;
_k.style.removeProperty('margin-top');
_k.style.removeProperty('margin-bottom');
}
}
} catch (eRst) { if (window.__silent) window.__silent(eRst); }
} catch (e) {}
};
window.__restoreFocus = function (el) {
var f = (el && el.__focusReturn) || window.__lastOuterHit || null;
if (el) el.__focusReturn = null;
if (f === window.__lastOuterHit) window.__lastOuterHit = null;
setTimeout(function () {
try {
var __t = (window.__layer && window.__layer.top) ? window.__layer.top() : null;
if (__t) {
var __hit = __t.querySelector('.modal-close-x, [data-x], [data-close], button, a[href], input, select, textarea');
if (__hit && __hit.focus && __hit !== document.activeElement) { try { __hit.focus({ preventScroll: true }); } catch (eF1) {} }
return;
}
if (!f) return;
if (!document.contains(f)) return;
if (f.focus) f.focus({ preventScroll: true });
} catch (e) {}
}, 80);
};
(function () {
if (!window.MutationObserver) return;
function onOpen(node) {
if (!node || node.nodeType !== 1) return;
if (window.__isRaiseMask && window.__isRaiseMask(node) && (node.classList.contains('open') || getComputedStyle(node).display !== 'none')) {
window.__raiseMask(node);
}
}
function boot() {
try {
new MutationObserver(function (list) {
for (var i = 0; i < list.length; i++) {
var rec = list[i];
if (rec.type === 'attributes') {
var el = rec.target;
if (!el || !window.__isRaiseMask || !window.__isRaiseMask(el)) continue;
if (el.classList.contains('open')) { window.__raiseMask(el); }
else {
if (el.style && el.style.zIndex) el.style.removeProperty('z-index');
try { if (window.__layer) window.__layer.scan(); } catch (eZ2) { if (window.__silent) window.__silent(eZ2); }
window.__restoreFocus(el);
}
continue;
}
for (var m0 = 0; m0 < rec.removedNodes.length; m0++) {
var rn = rec.removedNodes[m0];
if (rn && rn.nodeType === 1 && rn.classList && rn.classList.contains('modal-mask')) window.__restoreFocus(rn);
}
for (var k = 0; k < rec.addedNodes.length; k++) {
var nd = rec.addedNodes[k];
onOpen(nd);
if (nd.nodeType === 1 && nd.querySelectorAll) {
var inner = nd.querySelectorAll('.modal-mask.open, .share-mask.open, .kf-mask.open, .lightbox.open, .cp-mask.open');
for (var q = 0; q < inner.length; q++) onOpen(inner[q]);
}
}
}
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
} catch (e) {}
}
if (document.body) boot();
else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
window.__maskDraft = window.__maskDraft || {};
window.__draftKeep = false;
(function () {
var SELF_MANAGED = { editMask: 1, modalMask: 1 };
function keyOf(mask) {
if (!mask) return '';
if (mask.id) return 'id:' + mask.id;
var t = mask.querySelector('.modal-title');
return 'tt:' + ((t && t.textContent.trim()) || 'mask');
}
function fields(mask) {
return [].slice.call(mask.querySelectorAll('input,select,textarea,[contenteditable="true"]')).filter(function (el) {
var t = (el.type || '').toLowerCase();
return t !== 'password' && t !== 'file' && t !== 'hidden' && el.offsetParent !== null;
});
}
function fkey(el, i) {
return el.id ? 'id:' + el.id : (el.name ? 'n:' + el.name + ':' + i : 'i:' + i);
}
function scrollBox(mask) {
return mask.querySelector('.logs-body, #logsBody, .modal-body, .extc-body, .ct-list');
}
function snapshot(mask) {
var data = {}, n = 0;
fields(mask).forEach(function (el, i) {
var k = fkey(el, i);
data[k] = el.isContentEditable ? { h: el.innerHTML } : { v: el.value, c: !!el.checked, t: el.type || '' };
n++;
});
var sc = scrollBox(mask);
return { n: n, d: data, s: sc ? sc.scrollTop : 0, at: Date.now() };
}
function restore(mask, d) {
if (!d) return 0;
var hit = 0;
fields(mask).forEach(function (el, i) {
var r = d.d[fkey(el, i)];
if (!r || el === document.activeElement) return;
try {
if (el.isContentEditable) {
if (r.h != null && el.innerHTML !== r.h) { el.innerHTML = r.h; hit++; }
} else {
if (r.c != null) el.checked = r.c;
if (r.v != null && el.value !== r.v) { el.value = r.v; hit++; }
}
} catch (e) {}
});
var sc = scrollBox(mask);
if (sc && d.s) { try { sc.scrollTop = d.s; } catch (e2) {} }
return hit;
}
function blank(mask) {
[].slice.call(mask.querySelectorAll('input,select,textarea,[contenteditable="true"]')).filter(function (el) {
var t = (el.type || '').toLowerCase();
return t !== 'password' && t !== 'file' && t !== 'hidden';
}).forEach(function (el) {
try {
if (el.isContentEditable) { if (el.innerHTML.trim()) el.innerHTML = ''; }
else if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
else if (el.tagName === 'SELECT') el.selectedIndex = 0;
else el.value = '';
} catch (e) {}
});
}
window.__maskDraftSave = function (mask) {
if (!mask || SELF_MANAGED[mask.id]) return null;
var k = keyOf(mask); if (!k) return null;
var d = snapshot(mask);
if (!d.n) { delete window.__maskDraft[k]; return null; }
window.__maskDraft[k] = d;
return d;
};
window.__maskDraftDrop = function (mask) {
if (!mask) return;
mask.__dGen = (mask.__dGen || 0) + 1;
var k = keyOf(mask);
if (k) delete window.__maskDraft[k];
setTimeout(function () { if (mask.classList.contains('open')) return; try { blank(mask); } catch (e) {} }, 30);
};
window.__maskDraftApply = function (mask) {
if (!mask || SELF_MANAGED[mask.id]) return;
var gen = mask.__dGen || 0;
mask.__dguard = 0;
var d = window.__maskDraft[keyOf(mask)];
if (!d) return;
if (!mask.__dwired) {
mask.__dwired = 1;
mask.addEventListener('input', function () { mask.__dguard = 1; }, true);
mask.addEventListener('change', function () { mask.__dguard = 1; }, true);
}
[80, 320, 900].forEach(function (ms) {
setTimeout(function () {
if ((mask.__dGen || 0) !== gen) return;
if (!mask.__dguard && mask.classList.contains('open')) restore(mask, d);
}, ms);
});
};
function bootDraftObserver() {
if (!window.MutationObserver || !document.body) return;
try {
new MutationObserver(function (list) {
for (var i = 0; i < list.length; i++) {
var rec = list[i];
if (rec.type === 'attributes') {
var el = rec.target;
if (!el || !el.classList || !el.classList.contains('modal-mask')) continue;
var wasOpen = /(^|\s)open(\s|$)/.test(rec.oldValue || '');
if (!wasOpen && el.classList.contains('open')) {
el.__dGen = (el.__dGen || 0) + 1;
window.__maskDraftApply(el);
}
continue;
}
var added = rec.addedNodes || [];
for (var k = 0; k < added.length; k++) {
var nd = added[k];
if (!nd || nd.nodeType !== 1) continue;
if (nd.classList && nd.classList.contains('modal-mask') && nd.classList.contains('open')) {
nd.__dGen = (nd.__dGen || 0) + 1;
window.__maskDraftApply(nd);
}
if (nd.querySelectorAll) {
var inner = nd.querySelectorAll('.modal-mask.open');
for (var q = 0; q < inner.length; q++) {
var im = inner[q];
im.__dGen = (im.__dGen || 0) + 1;
window.__maskDraftApply(im);
}
}
}
}
}).observe(document.body, {
subtree: true, attributes: true, attributeFilter: ['class'],
attributeOldValue: true, childList: true,
});
} catch (e) {}
}
if (document.body) bootDraftObserver();
else if (document.addEventListener) document.addEventListener('DOMContentLoaded', bootDraftObserver, { once: true });
})();
window.__closers = window.__closers || {};
window.__closeMaskTop = function (mask, opts) {
if (!mask || !mask.classList) return false;
var keep = !!(opts && opts.keep);
if (window.__layer && window.__layer.top && !window.__layer.isTop(mask)) return false;
if (keep) window.__maskDraftSave(mask);
try {
if (mask.id === 'kfMask' && window.closeContactModal) { window.closeContactModal(); return true; }
if (mask.id === 'kfFallback' && window.__kfFbClose) { window.__kfFbClose(); return true; }
if (mask.classList.contains('lightbox') && window.closeLightbox) { window.closeLightbox(); return true; }
} catch (eSp) { if (window.__silent) window.__silent(eSp); }
var btn = mask.querySelector('[data-close], [data-x]');
if (btn) {
window.__draftKeep = keep;
try { btn.click(); } catch (e) {}
window.__draftKeep = false;
if (!mask.classList.contains('open')) {
if (keep && window.showToast) window.showToast('数据暂存', 'info');
return true;
}
}
var __fn = window.__closers[mask.id];
if (typeof __fn === 'function') { try { __fn(); } catch (eC) { if (window.__silent) window.__silent(eC); } }
if (!mask.classList.contains('open')) {
if (keep && window.showToast) window.showToast('数据暂存', 'info');
try { if (window.syncBodyLock) window.syncBodyLock(); } catch (eS1) {}
return true;
}
if (window.__modalKit) { try { window.__modalKit.close(mask, keep ? 'stash' : 'discard'); } catch (eKc) { if (window.__silent) window.__silent(eKc); } }
if (!mask.classList.contains('open')) {
if (keep && window.showToast) window.showToast('数据暂存', 'info');
try { if (window.syncBodyLock) window.syncBodyLock(); } catch (eS2) {}
return true;
}
if (!keep) window.__maskDraftDrop(mask);
mask.classList.remove('open');
try { if (window.syncBodyLock) window.syncBodyLock(); else if (window.setBodyLock) window.setBodyLock(false); } catch (e2) {}
return true;
};
document.addEventListener('keydown', function (e) {
if (e.key !== 'Escape' || e.__escPre) return;
if (!window.__layer || !window.__layer.top) return;
var top = window.__layer.top();
if (!top) return;
e.__escPre = true;
e.preventDefault();
e.stopPropagation();
if (top.id === 'editMask') { try { top.click(); return; } catch (e1) {} }
window.__closeMaskTop(top, { keep: true });
}, true);
document.addEventListener('click', function (e) {
var t = e.target;
if (!t || !t.closest) return;
var btn = t.closest('[data-close], [data-x], button, a');
if (!btn) return;
var mask = btn.closest('.modal-mask');
if (!mask) return;
var txt = (btn.textContent || '').trim();
var isClose = btn.hasAttribute('data-x') || btn.hasAttribute('data-close') || /^(关闭|取消|暂不|放弃|返回)$/.test(txt);
var isSave = /^(保存|确定|提交|发布|完成|导入|导出|应用)/.test(txt);
if (!isClose && !isSave) return;
if (window.__draftKeep) return;
window.__maskDraftDrop(mask);
}, true);
document.addEventListener('click', function (e) {
var m = e.target;
if (!m || !m.classList || !m.classList.contains('modal-mask')) return;
if (!m.classList.contains('open')) return;
if (m.hasAttribute('data-no-backdrop')) return;
if (m.id === 'editMask') return;
if (m.hasAttribute('data-stash-node')) return;
e.stopPropagation();
window.__closeMaskTop(m, { keep: true });
}, true);
(function () {
var SEL = '.recent-chip,.sub-category-tag,.category-tag,.cat-chip,.u-tag,.log-w,.log-a,.log-g,.log-t,' +
'.ct-who,.ct-what,.ct-target,.pm-catname,.pm-chk span,.cat-name,.product-title,.p-title,' +
'.fc-name,.extc-t,.extc-meta,.setting-row label,.ann-tab,.u-name b,.vitals-table td,.vitals-table th,' +
'.c-count';
function mirror(el) {
if (!el || el.nodeType !== 1) return;
if (inIcoOnly(el)) return;
var cs;
try { cs = getComputedStyle(el); } catch (e) { return; }
var txt = (el.textContent || '').trim();
if (!txt) return;
var t = el.getAttribute('title') || el.getAttribute('data-tip');
var isMirror = t != null && t.trim() === txt;
var cut = window.__cutX(el);
if (cut) {
var canTip = cs.textOverflow === 'ellipsis' || cs.overflow === 'hidden' || cs.whiteSpace === 'nowrap';
if (!canTip && String(cs.display).indexOf('inline') === 0) canTip = true;
if (!t && canTip) el.setAttribute('data-tip', txt);
} else if (isMirror) {
el.removeAttribute('title'); el.removeAttribute('data-tip');
}
}
function inIcoOnly(el) {
try { return !!(el.closest && el.closest('.ico-only')); } catch (e) { return false; }
}
function dropMirror(el) {
if (!el || el.nodeType !== 1) return;
if (inIcoOnly(el)) return;
var t = el.getAttribute('title') || el.getAttribute('data-tip');
if (t == null) return;
var txt = (el.textContent || '').trim();
if (!txt || t.trim() !== txt) return;
if (window.__cutX(el)) return;
if (window.__labHidden && window.__labHidden(el)) return;
el.removeAttribute('title'); el.removeAttribute('data-tip');
}
function sweep(root) {
var scope = root && root.querySelectorAll ? root : document;
var titled = scope.querySelectorAll('[title],[data-tip]');
for (var k = 0; k < titled.length; k++) dropMirror(titled[k]);
var list = scope.querySelectorAll(SEL);
for (var i = 0; i < list.length; i++) mirror(list[i]);
if (scope !== document && scope.nodeType === 1 && scope.matches && scope.matches(SEL)) mirror(scope);
}
window.__syncEllipsisTitle = sweep;
var tmr = null, pending = [];
function flush() {
tmr = null;
if (pending.length && pending.length <= 24) {
for (var i = 0; i < pending.length; i++) { try { sweep(pending[i]); } catch (e) {} }
} else {
try { sweep(document); } catch (e) {}
}
pending = [];
}
try {
new MutationObserver(function (list) {
for (var i = 0; i < list.length; i++) {
var added = list[i].addedNodes;
for (var j = 0; j < added.length; j++) {
if (added[j].nodeType === 1) pending.push(added[j]);
}
}
if (pending.length) { clearTimeout(tmr); tmr = setTimeout(flush, 150); }
}).observe(document.body, { childList: true, subtree: true });
} catch (e) {}
window.addEventListener('resize', function () { clearTimeout(tmr); tmr = setTimeout(function () { pending = []; flush(); }, 220); });
document.addEventListener('mouseover', function (e) {
var el = e.target;
if (!el || el.nodeType !== 1 || !el.closest) return;
var hit = el.closest(SEL);
if (hit) { try { mirror(hit); } catch (e2) {} }
}, true);
setTimeout(function () { try { sweep(document); } catch (e) {} }, 400);
})();
(function () {
function scrollerOf(el) {
var m = el && el.closest ? el.closest('.modal-mask') : null;
return m || null;
}
function guard(e) {
var m = scrollerOf(e.target);
if (!m) return;
var y = m.scrollTop, box = m.querySelector('.modal-box');
var by = box ? box.scrollTop : 0;
var boxtop = box ? box.getBoundingClientRect().top : 0;
requestAnimationFrame(function () {
if (Math.abs(m.scrollTop - y) > 2) m.scrollTop = y;
if (box && Math.abs(box.scrollTop - by) > 2) box.scrollTop = by;
if (box && Math.abs(box.getBoundingClientRect().top - boxtop) > 2) {
try { box.scrollIntoView({ block: 'nearest' }); } catch (e2) {}
}
});
}
document.addEventListener('click', guard, true);
document.addEventListener('focusin', guard, true);
})();
(function __kfWarmQrOnce() {
try {
var _tries = 0, _done = false;
function __warm() {
if (_done) return;
var src = '';
try { src = (window.__kefuQrSrc && window.__kefuQrSrc()) || ''; } catch (e0) { src = ''; }
if (!src) { if (++_tries < 40) setTimeout(__warm, 150); return; }
_done = true;
try {
var u = (typeof window.__imgSrcProxy === 'function') ? window.__imgSrcProxy(src)
: ((src.slice(0, 4).toLowerCase() === 'http') ? ('/api/img-proxy?u=' + encodeURIComponent(src)) : src);
var im = new Image();
try { im.decoding = 'async'; } catch (e2) { if (window.__silent) window.__silent(e2); }
im.onerror = function () {};
im.src = u;
} catch (e1) { if (window.__silent) window.__silent(e1); }
}
if (window.requestIdleCallback) requestIdleCallback(__warm, { timeout: 900 }); else setTimeout(__warm, 600);
} catch (e) { if (window.__silent) window.__silent(e); }
})();
(function () {
'use strict';
if (window.__tip && window.__tip.__v === 748) return;
var SHOW_DELAY = 500;
var HOLD_DELAY = 500;
var GAP = 8;
var EDGE = 8;
var MOVE_TOL = 8;
var box = null;
var inner = null;
var owner = null;
var showT = 0;
var holdT = 0;
var holdEl = null;
var holdX = 0, holdY = 0;
var prevDesc = null;
var pointerDown = false;
var obs = null;
function isEl(n) { return !!n && n.nodeType === 1; }
function isLive(el) {
if (!el) return false;
if (typeof el.isConnected === 'boolean') return el.isConnected;
return document.documentElement.contains(el);
}
function clean(t) {
var s = String(t == null ? '' : t);
s = s.replace(/\r\n?/g, '\n');
return s.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
}
function closestTip(node) {
var n = node;
if (!isEl(n)) {
n = n && n.parentNode;
if (!isEl(n)) return null;
}
try { return n.closest ? n.closest('[data-tip]') : null; } catch (e) { return null; }
}
function ensureBox() {
if (box && box.parentNode) return true;
var host = document.body || document.documentElement;
if (!host) return false;
box = document.createElement('div');
box.className = 'wn-tip';
box.id = 'wn-tip';
box.setAttribute('role', 'tooltip');
inner = document.createElement('span');
inner.className = 'wn-tip-in';
box.appendChild(inner);
host.appendChild(box);
return true;
}
function place() {
if (!box || !owner) return;
var r = owner.getBoundingClientRect();
var vw = window.innerWidth || document.documentElement.clientWidth || 0;
var vh = window.innerHeight || document.documentElement.clientHeight || 0;
var bw = box.offsetWidth, bh = box.offsetHeight;
var fitsBelow = (r.bottom + GAP + bh) <= (vh - EDGE);
var fitsAbove = (r.top - GAP - bh) >= EDGE;
var side;
if (fitsBelow) side = 'bottom';
else if (fitsAbove) side = 'top';
else side = (r.top >= (vh - r.bottom)) ? 'top' : 'bottom';
var top = side === 'bottom' ? (r.bottom + GAP) : (r.top - GAP - bh);
if (top < EDGE) top = EDGE;
if (top + bh > vh - EDGE) top = Math.max(EDGE, vh - EDGE - bh);
var cx = r.left + r.width / 2;
var left = cx - bw / 2;
var maxLeft = vw - EDGE - bw;
if (maxLeft < EDGE) maxLeft = EDGE;
if (left < EDGE) left = EDGE;
if (left > maxLeft) left = maxLeft;
box.style.left = Math.round(left) + 'px';
box.style.top = Math.round(top) + 'px';
box.setAttribute('data-side', side);
var ax = Math.round(cx - left);
if (ax < 10) ax = 10;
if (ax > bw - 10) ax = bw - 10;
box.style.setProperty('--tip-ax', ax + 'px');
}
function bindDesc() {
if (!owner || !box) return;
try {
prevDesc = owner.getAttribute('aria-describedby');
owner.setAttribute('aria-describedby', box.id);
} catch (e) { if (window.__silent) window.__silent(e); }
}
function unbindDesc() {
if (!owner) return;
try {
if (prevDesc === null || prevDesc === '') owner.removeAttribute('aria-describedby');
else owner.setAttribute('aria-describedby', prevDesc);
} catch (e) { if (window.__silent) window.__silent(e); }
prevDesc = null;
}
function show(target, text) {
clearTimeout(showT); showT = 0;
if (!isEl(target) || !isLive(target)) return;
var t = clean(text != null ? text : target.getAttribute('data-tip'));
if (!t) return;
if (_isStalePermTip(target, t)) {
try { target.removeAttribute('data-tip'); } catch (e0) {}
return;
}
if (!ensureBox()) return;
if (owner === target && inner && inner.textContent === t && box.classList.contains('on')) {
place();
return;
}
unbindDesc();
owner = target;
inner.textContent = t;
box.style.left = '-9999px';
box.style.top = '0px';
box.classList.add('on');
place();
bindDesc();
}
function _isStalePermTip(el, t) {
if (t.indexOf('权限') < 0) return false;
if (!/^需要(?:【.+】权限|权限・.+)/.test(t)) return false;
try {
if (el.classList.contains('is-perm-off')) return false;
if (el.getAttribute('aria-disabled') === 'true') return false;
if (el.disabled) return false;
} catch (e) { return false; }
return true;
}
function hide() {
clearTimeout(showT); showT = 0;
clearTimeout(holdT); holdT = 0;
releaseHold();
unbindDesc();
owner = null;
if (box) { box.classList.remove('on'); box.removeAttribute('data-side'); }
}
var A11Y_SEL = 'button,[role="button"],a[href],summary';
function take(el) {
if (!isEl(el) || !el.hasAttribute || !el.hasAttribute('title')) return;
var raw = el.getAttribute('title');
try { el.removeAttribute('title'); el.removeAttribute('data-tip'); } catch (e0) {}
var txt = clean(raw);
if (!txt) return;
try {
if (el.matches && el.matches(A11Y_SEL) && !el.getAttribute('aria-label')) el.setAttribute('aria-label', txt);
} catch (e1) { if (window.__silent) window.__silent(e1); }
try { el.setAttribute('data-tip', txt); } catch (e2) { if (window.__silent) window.__silent(e2); }
}
function adopt(root) {
var scope = root || document.body;
if (!scope) return;
if (!isEl(scope) && scope.nodeType !== 9 && scope.nodeType !== 11) return;
if (isEl(scope) && /^(link|meta|style|script|title|base|head)$/i.test(scope.tagName || '')) return;
if (isEl(scope)) take(scope);
if (!scope.querySelectorAll) return;
var list;
try { list = scope.querySelectorAll('[title]'); } catch (e) { return; }
for (var i = 0; i < list.length; i++) take(list[i]);
}
var queue = [], rafT = 0;
function flush() {
rafT = 0;
var batch = queue;
queue = [];
if (batch.length > 400) { adopt(document.body); return; }
for (var i = 0; i < batch.length; i++) {
var n = batch[i];
if (isEl(n) && isLive(n)) adopt(n);
}
}
function onMutation(list) {
var need = false;
for (var i = 0; i < list.length; i++) {
var m = list[i];
if (m.type === 'attributes') {
if (isEl(m.target) && m.target.hasAttribute && m.target.hasAttribute('title')) { queue.push(m.target); need = true; }
continue;
}
var an = m.addedNodes;
if (!an) continue;
for (var j = 0; j < an.length; j++) {
if (isEl(an[j])) { queue.push(an[j]); need = true; }
}
}
if (owner && !isLive(owner)) hide();
if (need && !rafT) rafT = (window.requestAnimationFrame ? requestAnimationFrame(flush) : setTimeout(flush, 16));
}
function startObserver() {
if (obs || !window.MutationObserver) return;
var host = document.body || document.documentElement;
if (!host) return;
obs = new MutationObserver(onMutation);
try {
obs.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
} catch (e) { if (window.__silent) window.__silent(e); obs = null; }
}
function onOver(e) {
var hit = closestTip(e.target);
if (!hit) return;
if (owner === hit) return;
if (owner && owner.contains(hit)) return;
hide();
showT = setTimeout(function () { showT = 0; show(hit); }, SHOW_DELAY);
}
function onOut(e) {
var rt = e.relatedTarget;
if (owner) {
if (isEl(rt) && (rt === owner || owner.contains(rt))) return;
hide();
return;
}
if (showT) { clearTimeout(showT); showT = 0; }
}
function onFocusIn(e) {
if (pointerDown) return;
var hit = closestTip(e.target);
if (!hit) return;
clearTimeout(showT); showT = 0;
show(hit);
}
function onFocusOut() {
if (owner) hide();
}
function releaseHold() {
if (holdEl) {
try { holdEl.classList.remove('wn-tip-hold'); } catch (e) { if (window.__silent) window.__silent(e); }
holdEl = null;
}
}
function onTouchStart(e) {
var hit = closestTip(e.target);
if (!hit || e.touches && e.touches.length > 1) return;
releaseHold();
clearTimeout(holdT);
holdEl = hit;
var p = e.touches && e.touches[0];
holdX = p ? p.clientX : 0;
holdY = p ? p.clientY : 0;
try { hit.classList.add('wn-tip-hold'); } catch (e1) {}
holdT = setTimeout(function () { holdT = 0; show(hit); }, HOLD_DELAY);
}
function onTouchMove(e) {
if (!holdT && !owner) return;
var p = e.touches && e.touches[0];
if (!p) return;
if (Math.abs(p.clientX - holdX) > MOVE_TOL || Math.abs(p.clientY - holdY) > MOVE_TOL) {
clearTimeout(holdT); holdT = 0;
releaseHold();
if (owner) hide();
}
}
function onTouchEnd() {
clearTimeout(holdT); holdT = 0;
releaseHold();
if (owner) hide();
}
function onScroll() {
if (owner || showT || holdT) hide();
}
function onKeyDown(e) {
if (e.key === 'Escape' || e.key === 'Esc' || e.keyCode === 27) { if (owner) hide(); }
}
function init() {
document.addEventListener('mouseover', onOver, true);
document.addEventListener('mouseout', onOut, true);
document.addEventListener('mousedown', function () { pointerDown = true; }, true);
document.addEventListener('mouseup', function () { pointerDown = false; }, true);
document.addEventListener('click', function () { pointerDown = false; if (owner) hide(); }, true);
document.addEventListener('focusin', onFocusIn, true);
document.addEventListener('focusout', onFocusOut, true);
document.addEventListener('keydown', onKeyDown, true);
document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
document.addEventListener('touchmove', onTouchMove, { passive: true, capture: true });
document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });
window.addEventListener('scroll', onScroll, true);
window.addEventListener('resize', onScroll, true);
window.addEventListener('blur', function () { if (owner) hide(); });
}
function boot() {
adopt(document.body);
startObserver();
}
window.__tip = {
__v: 748,
show: function (el, text) { show(el, text); },
hide: hide,
adopt: adopt,
place: place,
state: function () {
return {
shown: !!(box && box.classList.contains('on')),
text: inner ? inner.textContent : '',
owner: owner || null,
side: box ? (box.getAttribute('data-side') || '') : ''
};
}
};
init();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
window.addEventListener('load', function () { adopt(document.body); });
setTimeout(function () { try { adopt(document.body); } catch (e) { if (window.__silent) window.__silent(e); } }, 1500);
})();
(function () {
'use strict';
var DEF_NAME = '万能资源圈';
var DEF_LOGO = '/api/brand-icon';
var DEF_IMG = DEF_LOGO + '?img=1';
var LEGACY_LOGO_RE = /^(?:\/)?assets\/images\/logo\.png(?:[?#].*)?$/i;
var BRAND_ICON_RE = /^\/api\/brand-icon(?:[?#].*)?$/i;
var LOGO_SEL = 'img[data-brand-logo], img[src*="/api/brand-icon"], img[src*="/assets/images/logo.png"], #logoImage, .topbar-logo, #shopLogo, #errLogo';
var FAV_SEL = 'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]';
function __brandTxt(v) { return String(v === undefined || v === null ? '' : v).trim(); }
function __brandIsDefLogo(u) { var s = __brandTxt(u); return !s || LEGACY_LOGO_RE.test(s) || BRAND_ICON_RE.test(s); }
function __brandNormLogo(u) {
var s = __brandTxt(u);
if (__brandIsDefLogo(s)) return DEF_LOGO;
if (/^(?:https?:)?\/\//i.test(s) || /^data:/i.test(s) || s.charAt(0) === '/') return s;
return '/' + s;
}
function __brandVer(s) {
var str = String(s || ''), h = 5381;
for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
return h.toString(36);
}
function __brandPageSuffix() {
var p = '';
try { p = String(location.pathname || ''); } catch (e0) { p = ''; }
var low = p.toLowerCase();
if (/\/admin(?:\.html)?\/?$/.test(low)) return '管理';
if (/\/shop(?:\.html)?\/?$/.test(low)) return '资源';
if (/\/error(?:\.html)?\/?$/.test(low)) return '错误';
if (low === '/' || /\/index(?:\.html)?\/?$/.test(low) || /\/$/.test(low)) return '导航';
try {
var t = String(document.title || '');
var i = t.indexOf('・');
if (i !== -1) return t.slice(i + 1);
} catch (e1) {}
return '';
}
function __brandSetAttr(el, attr, val) {
try { if (el && el.getAttribute(attr) !== val) el.setAttribute(attr, val); } catch (e) {}
}
function __brandMetaReplace(sel, defName, name) {
var m = null;
try { m = document.querySelector(sel); } catch (e0) { m = null; }
if (!m) return;
try {
if (m.getAttribute('data-brand-orig') === null) m.setAttribute('data-brand-orig', m.getAttribute('content') || '');
var orig = m.getAttribute('data-brand-orig') || '';
var next = (name === defName) ? orig : orig.split(defName).join(name);
__brandSetAttr(m, 'content', next);
} catch (e1) {}
}
window.__applyBrand = function (opts) {
try {
opts = opts || {};
var name = __brandTxt(opts.name) || DEF_NAME;
var logo = __brandNormLogo(opts.logo);
var customLogo = !__brandIsDefLogo(__brandTxt(opts.logo));
var logoAbs = logo;
try { logoAbs = new URL(logo, location.href).href; } catch (eU) { logoAbs = logo; }
var ogDef = DEF_LOGO + '?fmt=png';
var originAbs = ogDef;
try { originAbs = String(location.origin || '') + ogDef; } catch (eOr) { originAbs = ogDef; }
var iconUrl = DEF_LOGO + '?v=' + __brandVer(logo);
var shareImg = customLogo ? logoAbs : originAbs;
var keepSsrTitle = false;
try {
var cnEl = document.querySelector('link[rel="canonical"]');
var cnHref = cnEl ? String(cnEl.getAttribute('href') || '') : '';
if (/[?&](?:pid|cid)=\d+/.test(cnHref) && /\/shop(?:\.html)?\/?$/i.test(String(location.pathname || ''))) keepSsrTitle = true;
} catch (eSSR) {}
var suffix = __brandPageSuffix();
var fullTitle = suffix ? (name + '・' + suffix) : name;
if (!keepSsrTitle) {
try { if (document.title !== fullTitle) document.title = fullTitle; } catch (eT) {}
__brandSetAttr(document.querySelector('meta[property="og:title"]'), 'content', fullTitle);
__brandSetAttr(document.querySelector('meta[name="twitter:title"]'), 'content', fullTitle);
}
__brandSetAttr(document.querySelector('meta[property="og:site_name"]'), 'content', name);
__brandSetAttr(document.querySelector('meta[name="apple-mobile-web-app-title"]'), 'content', name);
__brandMetaReplace('meta[name="description"]', DEF_NAME, name);
__brandMetaReplace('meta[name="keywords"]', DEF_NAME, name);
try {
var lds = document.querySelectorAll('script[type="application/ld+json"]');
for (var i = 0; i < lds.length; i++) {
var sc = lds[i];
if (sc.getAttribute('data-brand-orig') === null) sc.setAttribute('data-brand-orig', sc.textContent || '');
var orig = sc.getAttribute('data-brand-orig') || '';
var next = orig;
if (name !== DEF_NAME) {
var enc = JSON.stringify(name).slice(1, -1);
next = next.replace(/("name"\s*:\s*)"万能资源圈"/g, function (m0, p1) { return p1 + '"' + enc + '"'; })
.replace(/("alternateName"\s*:\s*)"万能资源圈"/g, function (m1, p1) { return p1 + '"' + enc + '"'; });
}
try {
var encLogo = JSON.stringify(shareImg).slice(1, -1);
next = next.replace(/("logo"\s*:\s*)"[^"]*"/g, function (m2, p1) { return p1 + '"' + encLogo + '"'; });
} catch (eLg) {}
if (sc.textContent !== next) sc.textContent = next;
}
} catch (eL) {}
try {
if (!keepSsrTitle) {
var ogImgs = document.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]');
for (var j = 0; j < ogImgs.length; j++) __brandSetAttr(ogImgs[j], 'content', shareImg);
}
} catch (eO) {}
try {
var tns = document.querySelectorAll('[data-brand-title]');
for (var a = 0; a < tns.length; a++) {
var sfx = tns[a].getAttribute('data-brand-title') || '';
var tval = sfx ? (name + '・' + sfx) : name;
if (tns[a].textContent !== tval) tns[a].textContent = tval;
}
var nns = document.querySelectorAll('[data-brand-name]');
for (var b = 0; b < nns.length; b++) {
if (nns[b].textContent !== name) nns[b].textContent = name;
}
} catch (eN) {}
try {
var favs = document.querySelectorAll(FAV_SEL);
for (var c = 0; c < favs.length; c++) {
var lk = favs[c];
if (lk.getAttribute('href') !== iconUrl) lk.setAttribute('href', iconUrl);
var rel = (lk.getAttribute('rel') || '').toLowerCase();
if (rel.indexOf('apple-touch-icon') !== -1) {
if (lk.getAttribute('type') !== null) lk.removeAttribute('type');
} else {
if (lk.getAttribute('type') !== 'image/svg+xml') lk.setAttribute('type', 'image/svg+xml');
}
}
} catch (eF) {}
try {
var imgs = document.querySelectorAll(LOGO_SEL);
for (var d = 0; d < imgs.length; d++) {
var im = imgs[d];
if (im.getAttribute('data-brand-logo') !== '1') im.setAttribute('data-brand-logo', '1');
if (im.getAttribute('src') !== DEF_IMG) {
im.setAttribute('src', DEF_IMG);
try { im.classList.remove('media-fail'); delete im.dataset.fh; } catch (eCl) {}
}
}
} catch (eI) {}
try {
var alts = document.querySelectorAll('img[data-brand-alt], img[alt*="万能资源圈"]');
for (var f = 0; f < alts.length; f++) {
var ai = alts[f];
if (ai.getAttribute('data-brand-alt') === null) ai.setAttribute('data-brand-alt', '1');
if (ai.getAttribute('data-brand-alt-orig') === null) ai.setAttribute('data-brand-alt-orig', ai.getAttribute('alt') || '');
var aorig = ai.getAttribute('data-brand-alt-orig') || '';
var anext = (name === DEF_NAME) ? aorig : aorig.split(DEF_NAME).join(name);
if (ai.getAttribute('alt') !== anext) ai.setAttribute('alt', anext);
}
} catch (eAlt) {}
try {
var _prevBrand = {};
try { _prevBrand = JSON.parse(localStorage.getItem('wn_brand') || 'null') || {}; } catch (ePB) { _prevBrand = {}; }
var _bnNext = (opts.name === undefined || opts.name === null) ? (typeof _prevBrand.name === 'string' ? _prevBrand.name : '') : __brandTxt(opts.name);
var _blNext = (opts.logo === undefined || opts.logo === null) ? (typeof _prevBrand.logo === 'string' ? _prevBrand.logo : '') : __brandTxt(opts.logo);
localStorage.setItem('wn_brand', JSON.stringify({ name: _bnNext, logo: _blNext }));
} catch (eLS) {}
return { name: name, logo: iconUrl, userLogo: logo, customLogo: customLogo, icon: iconUrl, shareImage: shareImg };
} catch (e) {
if (window.__silent) window.__silent(e);
return null;
}
};
window.__brandDefaults = { name: DEF_NAME, logo: DEF_LOGO };
})();
(function () {
'use strict';
if (window.__upfieldEnhanceV2) return;
window.__upfieldEnhanceV2 = 1;
function urlInputOf(f) {
return f.querySelector('.upfield-url') || f.querySelector('input[type="text"], input:not([type])');
}
function clearField(f) {
var inp = urlInputOf(f);
if (inp) {
var ro = !!inp.readOnly;
inp.value = '';
if (!ro) { try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e0) {} }
try { inp.dispatchEvent(new Event('change', { bubbles: true })); } catch (e1) {}
}
var file = f.querySelector('input[type="file"]');
if (file) { try { file.value = ''; } catch (e2) {} try { file.dispatchEvent(new Event('change', { bubbles: true })); } catch (e3) {} }
setTimeout(syncAll, 0);
}
function syncOne(f) {
var pv = f.querySelector('.upfield-pv');
if (!pv) return;
var add = pv.querySelector('.upfield-add');
if (!add && !pv.querySelector('.upfield-empty')) {
add = document.createElement('button');
add.type = 'button'; add.className = 'upfield-op upfield-add';
add.setAttribute('aria-label', '上传图片'); add.title = '上传图片';
add.innerHTML = '<svg class="wn-ico" style="width:1em;height:1em" aria-hidden="true"><use href="#wn-ico-plus"/></svg>';
pv.appendChild(add);
}
if (add && !add.__upfBound) {
add.__upfBound = 1;
add.addEventListener('click', function (e) {
e.preventDefault(); e.stopPropagation();
var b = f.querySelector('.upfield-btn');
if (b && !b.disabled) { try { b.click(); } catch (e0) {} }
});
}
if (!pv.querySelector('.upfield-del:not(.info-qr-del)') && !pv.querySelector('.info-qr-del')) {
var del = document.createElement('button');
del.type = 'button'; del.className = 'upfield-op upfield-del';
del.setAttribute('aria-label', '删除'); del.title = '删除';
del.innerHTML = '<svg class="wn-ico" style="width:1em;height:1em" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
pv.appendChild(del);
del.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); clearField(f); });
}
if (!pv.__upfErr) {
pv.__upfErr = 1;
pv.addEventListener('error', function (e) {
var t = e.target;
if (!t || !t.closest || t.closest('.upfield-pv') !== pv) return;
if (t.dataset.pvFb === '1') return;
t.dataset.lf = '1'; t.dataset.pvFail = '1';
if (t.tagName === 'VIDEO') {
t.style.setProperty('display', 'none', 'important');
if (!pv.querySelector('.pv-fb')) {
var fb = document.createElement('img');
fb.className = 'pv-fb'; fb.alt = ''; fb.decoding = 'async';
fb.dataset.lf = '1'; fb.dataset.pvFb = '1';
fb.src = window.WN_MEDIA_FALLBACK || '';
pv.appendChild(fb);
}
var php = pv.querySelector('.upfield-ph'); if (php) php.style.display = 'none';
sched();
return;
}
t.src = window.WN_MEDIA_FALLBACK || '';
t.style.removeProperty('display'); t.style.display = ''; t.style.opacity = '1';
var ph2 = pv.querySelector('.upfield-ph'); if (ph2) ph2.style.display = 'none';
sched();
}, true);
pv.addEventListener('load', function (e) {
var t = e.target;
if (!t || !t.closest || t.closest('.upfield-pv') !== pv) return;
if (t.tagName === 'IMG' && !t.naturalWidth) return;
delete t.dataset.pvFail;
t.style.removeProperty('display'); t.style.display = '';
var ph = pv.querySelector('.upfield-ph');
if (ph) { ph.style.removeProperty('display'); ph.style.display = 'none'; }
sched();
}, true);
}
if (!pv.__upfLb) {
pv.__upfLb = 1;
pv.addEventListener('click', function (e) {
if (e.target && e.target.closest && e.target.closest('.upfield-op, .info-qr-del')) return;
var im = e.target && e.target.closest ? e.target.closest('img') : null;
if (!im || !im.getAttribute('src') || im.offsetParent === null) return;
try { if (window.openLightbox) window.openLightbox(im.currentSrc || im.src); } catch (e0) {}
});
}
var inp = urlInputOf(f);
var _iv = inp ? String(inp.value || '').trim() : '';
if (/^(?:https?:\/\/[^/]+)?\/api\/brand-icon(?:[?#].*)?$/.test(_iv) || /^\/?assets\/images\/logo\.png(?:[?#].*)?$/i.test(_iv)) _iv = '';
var hasInput = !!_iv;
var mediaAny = false, mediaVal = false;
var mds = pv.querySelectorAll('img, video');
for (var i = 0; i < mds.length; i++) {
var m = mds[i];
m.dataset.lf = '1';
var _sa = m.getAttribute('src') || '';
if (m.dataset.pvSrc !== _sa) {
m.dataset.pvSrc = _sa;
if (m.dataset.pvFail) { delete m.dataset.pvFail; m.style.removeProperty('display'); }
if (m.dataset.pvFb && !/^data:image\/svg\+xml/.test(_sa)) delete m.dataset.pvFb;
}
if (m.dataset.pvFail === '1' || m.style.display === 'none' || m.offsetParent === null) continue;
var src = m.currentSrc || _sa;
if (!src) continue;
mediaAny = true;
if (!/\/api\/brand-icon(?:[?#]|$)/.test(src)) mediaVal = true;
}
var hasVal = hasInput || mediaVal;
pv.classList.toggle('has-val', hasVal);
pv.classList.toggle('is-empty', !hasVal && !mediaAny);
}
function syncAll() {
try { document.querySelectorAll('.upfield').forEach(syncOne); } catch (e) {}
}
window.__upfieldSync = syncAll;
var tm = 0;
function sched() { if (tm) return; tm = setTimeout(function () { tm = 0; syncAll(); }, 50); }
document.addEventListener('input', sched, true);
document.addEventListener('change', sched, true);
document.addEventListener('click', function () { setTimeout(syncAll, 40); }, true);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(syncAll, 0); });
else setTimeout(syncAll, 0);
try {
var mo = new MutationObserver(sched);
mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class'] });
} catch (e4) {}
setTimeout(syncAll, 600); setTimeout(syncAll, 1600);
})();
(function () {
if (window.__wnFieldError) return;
var seq = 0;
function __wnResolveEl(v) {
if (v && v.nodeType === 1) return v;
if (typeof v === 'string' && v) { try { return document.querySelector(v); } catch (e) { return null; } }
return null;
}
function __wnCtlOf(el) {
if (!el || !el.matches) return null;
try { return el.matches('input,textarea,select') ? el : el.querySelector('input,textarea,select'); } catch (e) { return null; }
}
function __wnFieldError(target, msg, opts) {
opts = opts || {};
var input = __wnResolveEl(target);
if (!input) return null;
var ctl = __wnCtlOf(input);
var old = input.__wnFieldErr || null;
var text = (msg === null || msg === undefined) ? '' : String(msg);
if (!text) {
if (old) {
try { if (old.parentNode) old.parentNode.removeChild(old); } catch (e0) {}
input.__wnFieldErr = null;
}
if (ctl) {
try { ctl.classList.remove('is-error'); } catch (e1) {}
ctl.removeAttribute('aria-invalid');
var d0 = ctl.getAttribute('aria-describedby') || '';
if (old && old.id) {
var left = d0.split(/\s+/).filter(function (x) { return x && x !== old.id; });
if (left.length) ctl.setAttribute('aria-describedby', left.join(' ')); else ctl.removeAttribute('aria-describedby');
}
}
return null;
}
var node = old;
if (!node) {
node = document.createElement('div');
node.className = 'wn-field-error';
node.id = opts.id || ('wnFe' + (++seq));
var anchor = opts.after ? __wnResolveEl(opts.after) : input;
if (!anchor || !anchor.parentNode) anchor = input;
try { anchor.parentNode.insertBefore(node, anchor.nextSibling); } catch (e2) { if (window.__silent) window.__silent(e2); }
input.__wnFieldErr = node;
}
node.setAttribute('role', 'alert');
node.textContent = text;
if (ctl) {
try { ctl.classList.add('is-error'); } catch (e3) {}
ctl.setAttribute('aria-invalid', 'true');
var d = ctl.getAttribute('aria-describedby') || '';
if ((' ' + d + ' ').indexOf(' ' + node.id + ' ') < 0) ctl.setAttribute('aria-describedby', (d ? d + ' ' : '') + node.id);
}
return node;
}
function __wnAlertClear(host) {
var h = __wnResolveEl(host);
if (!h) return false;
var el = h.__wnAlertEl || null;
if (el) { try { if (el.parentNode) el.parentNode.removeChild(el); } catch (e0) {} }
h.__wnAlertEl = null;
return !!el;
}
function __wnAlert(host, opts) {
var h = __wnResolveEl(host);
if (!h) return null;
if (typeof opts === 'string') opts = { text: opts };
opts = opts || {};
var tones = { error: 1, warn: 1, ok: 1, info: 1 };
var tone = tones[opts.tone] ? opts.tone : (opts.tone === 'success' ? 'ok' : 'error');
var el = h.__wnAlertEl || null;
var fresh = !el || !el.parentNode;
if (fresh) {
el = document.createElement('div');
el.className = 'wn-alert';
}
el.setAttribute('data-tone', tone);
el.setAttribute('role', (tone === 'error' || tone === 'warn') ? 'alert' : 'status');
el.setAttribute('aria-live', (tone === 'error' || tone === 'warn') ? 'assertive' : 'polite');
if (opts.id) el.id = opts.id;
while (el.firstChild) el.removeChild(el.firstChild);
var body = document.createElement('div');
body.className = 'wn-alert-body';
if (opts.title) {
var t = document.createElement('div');
t.className = 'wn-alert-title';
t.textContent = String(opts.title);
body.appendChild(t);
}
var tx = document.createElement('div');
tx.className = 'wn-alert-text';
tx.textContent = (opts.text === null || opts.text === undefined) ? '' : String(opts.text);
body.appendChild(tx);
el.appendChild(body);
if (opts.action && opts.action.label) {
var b = document.createElement('button');
b.type = 'button'; b.className = 'wn-alert-act';
b.textContent = String(opts.action.label);
if (typeof opts.action.onClick === 'function') b.addEventListener('click', opts.action.onClick);
el.appendChild(b);
}
if (opts.dismissible) {
var x = document.createElement('button');
x.type = 'button'; x.className = 'wn-alert-x'; x.setAttribute('aria-label', '关闭');
x.innerHTML = '<svg width="14" height="14" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
x.addEventListener('click', function () { __wnAlertClear(h); });
el.appendChild(x);
}
h.__wnAlertEl = el;
if (fresh) {
if (opts.prepend === false) h.appendChild(el); else h.insertBefore(el, h.firstChild);
}
return el;
}
window.__wnFieldError = __wnFieldError;
window.__wnAlert = __wnAlert;
window.__wnAlertClear = __wnAlertClear;
})();
