document.addEventListener('click', function (e) {
var b = e.target && e.target.closest ? e.target.closest('#loginBtn') : null;
if (b && !window.__loginDirect && typeof doLogin === 'function') { try { doLogin(); } catch (err) { if (window.__silent) window.__silent(err); } }
});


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
try {
if (list[i].closest && list[i].closest('.rte-toolbar')) continue;
window.__scrollIntoCenter(list[i]);
} catch (e0) {}
}
};
try {

document.addEventListener('click', function (e) {
var t = e.target && e.target.closest ? e.target.closest(
'[role="tab"], .tab, .set-nav button, .extc-tab, .variant-tab, .time-btn, .cp-item, .logs-rbtn, .view-btn'
) : null;
if (!t) return;

setTimeout(function () { try { if (window.__scrollIntoCenter) window.__scrollIntoCenter(t); } catch (e0) {} }, 0);

setTimeout(function () { try { if (window.__centerSweep) window.__centerSweep(); } catch (e1) {} }, 320);
}, false);
setTimeout(function () { window.__centerSweep(); }, 900);
setTimeout(function () { window.__centerSweep(); }, 2500);
window.addEventListener('resize', function () { window.__centerSweep(); });
} catch (eSweep) { if (window.__silent) window.__silent(eSweep); }
}

document.addEventListener('keydown', function (e) {
if (e.key === 'Enter') { var ae = document.activeElement; if (ae && (ae.id === 'loginUser' || ae.id === 'loginPass') && !window.__loginDirect && typeof doLogin === 'function') { try { doLogin(); } catch (err) { if (window.__silent) window.__silent(err); } } }

});

var RTE_SVG_MAX = '<svg class="rte-zoom-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>';
var RTE_SVG_MIN = '<svg class="rte-zoom-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/></svg>';
var PWD_EYE_OPEN_SVG = '<svg class="pwd-eye-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 5C7 5 2.73 8.11 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5C21.27 8.11 17 5 12 5zm0 12.5c-3.04 0-5.5-2.46-5.5-5.5S8.96 6.5 12 6.5 17.5 8.96 17.5 12 15.04 17.5 12 17.5zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>';
var PWD_EYE_OFF_SVG = '<svg class="pwd-eye-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 5C7 5 2.73 8.11 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5C21.27 8.11 17 5 12 5zm0 12.5c-3.04 0-5.5-2.46-5.5-5.5S8.96 6.5 12 6.5 17.5 8.96 17.5 12 15.04 17.5 12 17.5zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/><path d="M4.47 3.06 20.94 19.53l-1.41 1.41L3.06 4.47z"/></svg>';


function sanitizeHTML(html) { return window.__sanitizeHTML ? window.__sanitizeHTML(html) : ""; }
var thumbOf = function (url) { return window.__thumbOf(url); };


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
if (!r || r.status !== 404) return null;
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

function toggleModalPwdVisibility(inputId, btnId) {
var pwd = document.getElementById(inputId);
var btn = document.getElementById(btnId);
if (!pwd || !btn) return;
if (pwd.type === 'password') { pwd.type = 'text'; btn.innerHTML = PWD_EYE_OFF_SVG; btn.setAttribute('aria-label', '隐藏密码'); }
else { pwd.type = 'password'; btn.innerHTML = PWD_EYE_OPEN_SVG; btn.setAttribute('aria-label', '显示密码'); }
}

window.__utcToLocal = function (ts) {
if (!ts || typeof ts !== 'string') return ts || '-';
var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/.exec(ts.trim());
if (!m) return ts;

return window.bjFromMs(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
};

document.addEventListener('error', function (e) {
var t = e.target;
if (!t || !t.tagName) return;

if (t.closest && t.closest('.upfield-pv')) { t.dataset.lf = '1'; return; }
if (t.tagName === 'IMG' && !t.dataset.fh && !t.dataset.lf) {
t.dataset.fh = '1';
t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail');
t.style.display = 'block'; t.style.opacity = '1';
} else if (t.tagName === 'VIDEO' && !t.dataset.fh) {
t.dataset.fh = '1';
var _vu = t.getAttribute('src') || t.currentSrc || '';
var _inRte = !!(t.closest && t.closest('[contenteditable=\"true\"]'));
if (_vu) {
var vf = document.createElement('div');
vf.className = 'video-fallback';
vf.setAttribute('contenteditable', 'false');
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
vd.innerHTML = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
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
document.addEventListener('load', function (e) { var t = e.target; if (!t || !t.tagName || t.tagName !== 'IMG' || t.dataset.fh || t.dataset.lf) return; if (t.closest && t.closest('.upfield-pv')) return; if (t.naturalWidth === 0 && String(t.getAttribute('src') || '').indexOf('data:') !== 0) { t.dataset.fh = '1'; t.src = window.WN_MEDIA_FALLBACK; if (t && t.classList) t.classList.add('media-fail'); t.style.display = 'block'; t.style.opacity = '1'; } }, true);
document.querySelectorAll('img').forEach(function (im) { if (im.dataset.lf) return; if (im.closest && im.closest('.upfield-pv')) return; if (im.complete && im.naturalWidth === 0 && im.getAttribute('src') && im.getAttribute('src').indexOf('data:') !== 0) { im.dataset.fh = '1'; im.src = window.WN_MEDIA_FALLBACK; if (im && im.classList) im.classList.add('media-fail'); im.style.display = 'block'; } });

window.__adminLoggedIn = false;
var loginView = document.getElementById('loginView');
var mainView = document.getElementById('mainView');
var loginUser = document.getElementById('loginUser');
var loginPass = document.getElementById('loginPass');
var loginBtn = document.getElementById('loginBtn');
var logoutBtn = document.getElementById('logoutBtn');

var editMask = document.getElementById('editMask');
var editTitle = document.getElementById('editTitle');
var fTitle = document.getElementById('fTitle');
var fCid = document.getElementById('fCid');
var fDesc = document.getElementById('fDesc');
var fDetail = document.getElementById('fDetail');
var fImg = document.getElementById('fImg');
var fContactUrl = document.getElementById('fContactUrl');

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

var catMask = document.getElementById('catMask');
var catModalTitle = document.getElementById('catModalTitle');
var catName = document.getElementById('catName');
var catSort = document.getElementById('catSort');
var catParentWrap = document.getElementById('catParentWrap');
var catHidden = document.getElementById('catHidden');
var catOk = document.getElementById('catOk');
var catCancel = document.getElementById('catCancel'); var catDraftPending = false, catDraftFor = null;
document.addEventListener('click', function (e) {
var btn = e.target.closest ? e.target.closest('#addCatBtn, #addAnnBtn') : null;
if (!btn) return;
if (btn.id === 'addCatBtn') { try { if (!document.getElementById('catMask').classList.contains('open')) openCatEdit(null); } catch (e) { try { document.getElementById('catMask').classList.add('open'); } catch (e2) { if (window.__silent) window.__silent(e2); } } }
else if (btn.id === 'addAnnBtn') { try { addNewAnnouncement(); } catch (e) { if (window.__silent) window.__silent(e); } }
});

var inputMask = document.getElementById('inputMask');
var inputTitle = document.getElementById('inputTitle');
var inputTip = document.getElementById('inputTip');
var inputValue = document.getElementById('inputValue');
var inputOk = document.getElementById('inputOk');
var inputCancel = document.getElementById('inputCancel');
var inputCallback = null;

var inputRowEl = document.getElementById('inputRow');
var inputUploadBtn = document.getElementById('inputUploadBtn');
var inputPv = null;
var inputKind = '';
function __upInputEnsure() {
if (!inputRowEl || inputPv) return;
inputPv = document.createElement('div');
inputPv.className = 'upfield-pv';
inputPv.id = 'inputPreview';
var ph = document.createElement('span');
ph.className = 'upfield-ph';
ph.id = 'inputPreviewPh';
ph.textContent = '预览';
inputPv.appendChild(ph);
var side = document.createElement('div');
side.className = 'upfield-side';
inputRowEl.insertBefore(inputPv, inputRowEl.firstChild);
inputRowEl.appendChild(side);
if (inputValue) { inputValue.classList.add('upfield-url'); side.appendChild(inputValue); }
if (inputUploadBtn) { inputUploadBtn.classList.add('upfield-btn'); side.appendChild(inputUploadBtn); }
}

function __upInputPv(kind, url) {
if (!inputPv) return;
var u = String(url === undefined || url === null ? '' : url).trim();
var phEl = document.getElementById('inputPreviewPh');
Array.prototype.slice.call(inputPv.querySelectorAll('img, video, .video-fallback')).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
inputPv.classList.remove('is-empty', 'has-val');
if (phEl) { phEl.style.display = ''; phEl.classList.remove('is-file'); }
if (!u) {
if (phEl) phEl.textContent = (kind === 'video' ? '视频' : (kind === 'file' ? '文件' : '图片'));
return;
}
if (kind === 'image') {
var im = document.createElement('img');
im.className = 'upfield-img'; im.alt = ''; im.decoding = 'async'; im.dataset.lf = '1';
if (phEl) phEl.style.display = 'none';
im.addEventListener('error', function () {
if (im.dataset.pvFb === '1') return;
im.dataset.pvFb = '1'; im.style.display = ''; im.style.opacity = '1';

im.src = window.WN_MEDIA_FALLBACK || '';
});
im.src = (window.__imgSrcProxy ? window.__imgSrcProxy(u) : u);
inputPv.appendChild(im);
return;
}
if (kind === 'video') {

if (phEl) { phEl.style.display = ''; phEl.textContent = '视频加载中'; }
var vd = document.createElement('video');
vd.className = 'upfield-img'; vd.dataset.lf = '1'; vd.muted = true; vd.playsInline = true; vd.preload = 'metadata';
vd.style.opacity = '0';
vd.addEventListener('loadeddata', function () {
vd.style.opacity = '1';
if (phEl) { phEl.style.display = 'none'; }
});
vd.addEventListener('error', function () {
if (vd.parentNode) vd.parentNode.removeChild(vd);
if (phEl) phEl.style.display = 'none';

if (!inputPv.querySelector('.pv-fb')) {
var vfb = document.createElement('img');
vfb.className = 'pv-fb'; vfb.alt = ''; vfb.dataset.lf = '1'; vfb.dataset.pvFb = '1';
vfb.src = window.WN_MEDIA_FALLBACK || '';
inputPv.appendChild(vfb);
}
try { if (window.__upfieldSync) window.__upfieldSync(); } catch (e1) {}
}, true);
vd.src = u;
inputPv.appendChild(vd);
return;
}

if (phEl) {
phEl.style.display = '';
var _nm = u.split('/').pop() || '文件';
try { _nm = decodeURIComponent(_nm); } catch (e2) {}
phEl.textContent = _nm.length > 12 ? _nm.slice(0, 9) + '…' : _nm;
phEl.title = _nm;
}
}

function showInput(title, tip, placeholder, callback, defaultValue, uploadKind) {

try {
if (window.__adminLoggedIn !== true) { if (window.__silent) window.__silent(new Error('guard:login')); return { close: function () {} }; }
} catch (e) {}
inputTitle.textContent = title || '请输入';
inputTip.innerHTML = tip || '';
inputValue.placeholder = placeholder || '请输入内容';
inputValue.value = defaultValue || '';
inputCallback = callback;
var fileExtras = document.getElementById('fileInputExtras');
inputKind = uploadKind ? String(uploadKind) : '';
if (uploadKind) __upInputEnsure();

function __upInputLabel(txt) {
if (!inputUploadBtn) return;
if (!inputUploadBtn.querySelector('.btn-ico') && window.__decorateBtn) {
try { window.__decorateBtn(inputUploadBtn, 'up', 3); } catch (eD) { if (window.__silent) window.__silent(eD); }
}
var lab = inputUploadBtn.querySelector('.btn-lab');
if (lab) { lab.textContent = txt; return; }
var ico = inputUploadBtn.querySelector('.btn-ico');
if (ico) {
lab = document.createElement('span');
lab.className = 'btn-lab';
lab.textContent = txt;
inputUploadBtn.appendChild(lab);
return;
}
inputUploadBtn.textContent = txt;
}
if (uploadKind === 'file') {
inputRowEl.classList.add('has-upload', 'upfield');
if (inputPv) inputPv.style.display = '';
__upInputLabel('上传本地文件');
inputUploadBtn.dataset.kind = 'file';
if (fileExtras) fileExtras.style.display = 'block';
} else if (uploadKind) {
inputRowEl.classList.add('has-upload', 'upfield');
if (inputPv) inputPv.style.display = '';
__upInputLabel(uploadKind === 'video' ? '上传本地视频' : '上传本地图片');
inputUploadBtn.dataset.kind = uploadKind;
if (fileExtras) fileExtras.style.display = 'none';
} else {
inputRowEl.classList.remove('has-upload', 'upfield');
if (inputPv) inputPv.style.display = 'none';
if (fileExtras) fileExtras.style.display = 'none';
}

if (uploadKind) __upInputPv(inputKind, inputValue.value);
inputMask.classList.add('open');
setTimeout(function () { inputValue.focus(); }, 100);
}

window.showInput = window.showInput || showInput;

inputUploadBtn.addEventListener('click', function () {
var kind = inputUploadBtn.dataset.kind;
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
var cancelBtn = null;

if (window.__btnBusy) window.__btnBusy(inputUploadBtn);

var done = function (url, note) {
if (window.__btnIdle) window.__btnIdle(inputUploadBtn); else inputUploadBtn.disabled = false;
if (cancelBtn && cancelBtn.parentNode) cancelBtn.parentNode.removeChild(cancelBtn);
if (url) {
try {
inputUploadBtn.classList.add('copy-ok');
setTimeout(function () { inputUploadBtn.classList.remove('copy-ok'); }, 1200);
} catch (eOk) { if (window.__silent) window.__silent(eOk); }
inputValue.value = url;
try { __upInputPv(inputKind, url); } catch (ePv) { if (window.__silent) window.__silent(ePv); }
if (note) toast(note, 'info');
inputOk.click();
}
};

window.__upman.run(f, kind === 'video' ? 'video' : 'file', {
onDone: function (url) { done(url); },
onFail: function () {
if (window.__btnIdle) window.__btnIdle(inputUploadBtn); else inputUploadBtn.disabled = false;
},
onCancel: function () {
if (window.__btnIdle) window.__btnIdle(inputUploadBtn); else inputUploadBtn.disabled = false;
}
});
});
inp.click();
});

var __inputBusy = false;
function _resetInputBtn() {

if (window.__btnIdle) window.__btnIdle(inputOk); else inputOk.disabled = false;
__inputBusy = false;
}
window.closeInput = function () {
_resetInputBtn();
inputMask.classList.remove('open');
};
inputOk.addEventListener('click', function () {
if (__inputBusy) return;
var val = inputValue.value;

if (window.__btnBusy) window.__btnBusy(inputOk);
__inputBusy = true;
var _timer = setTimeout(function () { _resetInputBtn(); inputMask.classList.remove('open'); }, 10000);
var _done = function () { clearTimeout(_timer); window.closeInput(); };
if (inputCallback) {
var cb = inputCallback; inputCallback = null;
try { cb(val, _done); } catch (eCb) { clearTimeout(_timer); _resetInputBtn(); if (window.__silent) window.__silent(eCb); }
}
else { clearTimeout(_timer); _resetInputBtn(); window.closeInput(); }
});
inputCancel.addEventListener('click', function () {
if (__inputBusy) return;
try { if (window.__fcSweepEdit) window.__fcSweepEdit(inputMask); } catch (e) {}
inputMask.classList.remove('open');
inputCallback = null;
});
inputMask.addEventListener('click', function (e) {
if (__inputBusy) return;
if (e.target === this) { this.classList.remove('open'); inputCallback = null; }
});
inputValue.addEventListener('keydown', function (e) {
if (e.key === 'Enter') inputOk.click();
});

inputValue.addEventListener('input', function () {
if (!inputKind) return;
try { __upInputPv(inputKind, inputValue.value); } catch (ePv2) { if (window.__silent) window.__silent(ePv2); }
});

var variantMask = document.getElementById('variantMask');
var variantModalTitle = document.getElementById('variantModalTitle');
var vName = document.getElementById('vName');
var vTitle = document.getElementById('vTitle');

var vVisible = document.getElementById('vVisible');
var vContactUrl = document.getElementById('vContactUrl');
var vPrice = document.getElementById('vPrice');
var vSort = document.getElementById('vSort');
var variantOk = document.getElementById('variantOk');
var variantCancel = document.getElementById('variantCancel');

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


var IMG_PLACEHOLDER = null;
var state = {
categories: [],
products: [],
editingId: null,
editingProduct: null,
variants: [],
editingVariantId: null,
catEditingId: null,
statsDays: 1,
catExpanded: {}, prodSelected: {}, catSelected: {},
};

function __getAdminCache() {
try { var c = JSON.parse(sessionStorage.getItem('wnzyq_admin_data') || '{}'); return c || {}; } catch (e) { return {}; }
}
function __setAdminCache(obj) {
try { sessionStorage.setItem('wnzyq_admin_data', JSON.stringify(obj)); } catch (e) { if (window.__silent) window.__silent(e); }
}

window.__clearAdminCache = function () {
try { sessionStorage.removeItem('wnzyq_admin_data'); } catch (e) { if (window.__silent) window.__silent(e); }
try { sessionStorage.removeItem('wnzyq_admin_bindings'); } catch (e) { if (window.__silent) window.__silent(e); }

try { if (window.__apiCacheClear) window.__apiCacheClear(); window.dispatchEvent(new CustomEvent('wnzyq:api-cache-clear')); } catch (eAC) { if (window.__silent) window.__silent(eAC); }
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
_cacheFormat: 'sch' + String((window.WN_CONST && window.WN_CONST.CACHE_SCHEMA) || 4),
timestamp: Date.now()
});
}


function toast(msg, type) { window.uiToast(msg, type); }
window.toast = toast;
window.showToast = window.showToast || toast;

var confirmCallback = null;
var confirmCancelCallback = null;

window.showConfirm = showConfirm;
function showConfirm(title, msg, callback, cancelCallback) {

if (typeof msg !== 'string') {
if (typeof msg === 'function') {

var _legacyMsg = (typeof title === 'string') ? title : '';
var _legacyCb = msg;
var _legacyCancel = (typeof callback === 'function') ? callback : null;
title = '操作确认';
msg = _legacyMsg;
callback = _legacyCb;
cancelCallback = _legacyCancel;
if (window.__silent) window.__silent(new Error('showConfirm:legacy-signature'));
} else {
msg = (msg === null || msg === undefined) ? '' : String(msg);
}
}
if (typeof callback !== 'function') callback = null;
if (typeof cancelCallback !== 'function') cancelCallback = null;
document.getElementById('confirmTitle').textContent = title || '操作确认';
document.getElementById('confirmMsg').textContent = msg || '';
confirmCallback = callback;
confirmCancelCallback = cancelCallback || null;
try { if (window.__adminLoggedIn !== true) { if (window.__silent) window.__silent(new Error('guard:login')); return; } } catch (e0) {}
document.getElementById('confirmMask').classList.add('open');
}
var __confirmBusy = false;
function _resetConfirmBtn() {
var okBtn = document.getElementById('confirmOk');
if (!okBtn) { __confirmBusy = false; return; }

if (window.__btnIdle) window.__btnIdle(okBtn); else okBtn.disabled = false;
__confirmBusy = false;
}
window.closeConfirm = function () {
_resetConfirmBtn();
document.getElementById('confirmMask').classList.remove('open');
};
window.__maskBusyReset = function () {
try { if (__inputBusy) _resetInputBtn(); } catch (e) { if (window.__silent) window.__silent(e); }
try { if (__confirmBusy) _resetConfirmBtn(); } catch (e) { if (window.__silent) window.__silent(e); }
};
document.getElementById('confirmOk').addEventListener('click', function () {
if (__confirmBusy) return;
var okBtn = document.getElementById('confirmOk');

if (window.__btnBusy) window.__btnBusy(okBtn);
__confirmBusy = true;
var _timer = setTimeout(function () { _resetConfirmBtn(); document.getElementById('confirmMask').classList.remove('open'); }, 10000);
var _done = function () { clearTimeout(_timer); window.closeConfirm(); };
if (confirmCallback) {
var cb = confirmCallback; confirmCallback = null; confirmCancelCallback = null;
try { cb(_done); } catch (eCb) { clearTimeout(_timer); _resetConfirmBtn(); if (window.__silent) window.__silent(eCb); }
}
else { clearTimeout(_timer); _resetConfirmBtn(); window.closeConfirm(); }
});
document.getElementById('confirmCancel').addEventListener('click', function () {
if (__confirmBusy) return;
document.getElementById('confirmMask').classList.remove('open');
if (confirmCancelCallback) { var cb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; cb(); }
else { confirmCallback = null; confirmCancelCallback = null; }
});
document.getElementById('confirmMask').addEventListener('click', function (e) {
if (__confirmBusy) return;
if (e.target === this) {
this.classList.remove('open');
if (confirmCancelCallback) { var cb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; cb(); }
else { confirmCallback = null; confirmCancelCallback = null; }
}
});


(function () {
window.__syncBodyLock = function () { try { if (window.syncBodyLock) window.syncBodyLock(); } catch (e) { if (window.__silent) window.__silent(e); } };
window.__syncBodyLock();
})();
(function () {
function _r(){ document.querySelectorAll('.rte-editor.rte-large').forEach(function(e){ e.classList.remove('rte-large'); e.style.top=''; e.style.height=''; }); document.querySelectorAll('.rte-toolbar-large').forEach(function(e){ e.classList.remove('rte-toolbar-large'); }); document.querySelectorAll('.rte-zoom-on').forEach(function(e){ e.classList.remove('rte-zoom-on'); e.innerHTML=RTE_SVG_MAX; }); document.body.classList.remove('rte-zooming'); if(window.__rteRO&&window.__rteRO.disconnect){ try{ window.__rteRO.disconnect(); }catch (e) { if (window.__silent) window.__silent(e); } } }
window.__resetRteAll=_r;
['editMask','variantMask','annMask'].forEach(function(id){
var m = document.getElementById(id); if (!m) return;
new MutationObserver(function(){ if (!m.classList.contains('open')) _r(); }).observe(m, { attributes: true, attributeFilter: ['class'] });
});
})();
(function () {
var DRAFT_KEY = 'wnzyq_editing_draft';
window.__isEditing = function () {
if (document.getElementById('editMask') && document.getElementById('editMask').classList.contains('open')) return true;
if (document.getElementById('variantMask') && document.getElementById('variantMask').classList.contains('open')) return true;
if (document.getElementById('annMask') && document.getElementById('annMask').classList.contains('open')) return true;
return false;
};
window.__saveEditingDraft = function () {
try {
var drafts = [];
if (document.getElementById('annMask') && document.getElementById('annMask').classList.contains('open')) {
try { if (typeof flushAnnEdit === 'function') flushAnnEdit(); } catch (e) { if (window.__silent) window.__silent(e); }
var _ac = stateAnn && stateAnn.curId ? stateAnn.list.find(function (x) { return x.id === stateAnn.curId; }) : null;
drafts.push({ type: 'ann', curId: stateAnn ? stateAnn.curId : null, list: stateAnn ? JSON.parse(JSON.stringify(stateAnn.list)) : null, mode: document.getElementById('annMode') ? document.getElementById('annMode').value : null });
}
if (document.getElementById('editMask') && document.getElementById('editMask').classList.contains('open')) {
try { if (typeof saveDraft === 'function') saveDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
drafts.push({ type: 'edit', data: __editDrafts ? JSON.parse(JSON.stringify(__editDrafts)) : null });
}
if (document.getElementById('variantMask') && document.getElementById('variantMask').classList.contains('open')) {

var _ve = document.getElementById('vDescEditor');
drafts.push({ type: 'variant', id: (typeof state !== 'undefined' && state.editingVariantId) || null, name: document.getElementById('vName') ? document.getElementById('vName').value : '', title: document.getElementById('vTitle') ? document.getElementById('vTitle').value : '', desc: _ve ? _ve.innerHTML : '' });
}

if (drafts.length) localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), drafts: drafts }));
} catch (e) { if (window.__silent) window.__silent(e); }
};
window.__restoreEditingDraft = function () {
try {
var raw = localStorage.getItem(DRAFT_KEY); if (!raw) return false;
var pkg = JSON.parse(raw); if (!pkg || !pkg.drafts || !pkg.drafts.length) return false;
if (pkg.savedAt && (Date.now() - pkg.savedAt) > 30 * 60 * 1000) {
localStorage.removeItem(DRAFT_KEY); return false;
}
localStorage.removeItem(DRAFT_KEY);
var restored = false;
pkg.drafts.forEach(function (d) {
if (d.type === 'ann' && typeof stateAnn !== 'undefined' && stateAnn && d.list) {
stateAnn.list = d.list; stateAnn.loaded = true; stateAnn.curId = d.curId || null;
stateAnn._draftRestored = true;
stateAnn._skipNextFlush = true;
if (d.mode && document.getElementById('annMode')) { document.getElementById('annMode').value = d.mode; try { syncSelectDisplay(document.getElementById('annMode')); } catch (e) { if (window.__silent) window.__silent(e); } }
restored = true;
}
if (d.type === 'edit' && __editDrafts && d.data) {
Object.keys(d.data).forEach(function (k) { __editDrafts[k] = d.data[k]; });
restored = true;
}
if (d.type === 'variant' && d.id !== undefined) {
try { localStorage.setItem('wnzyq_variant_draft', JSON.stringify(d)); } catch (e) { if (window.__silent) window.__silent(e); }
restored = true;
}

});
if (restored) setTimeout(function () { try { toast('已恢复编辑中的内容', 'info', 'info', 3000); } catch (e) { if (window.__silent) window.__silent(e); } }, 600);
return restored;
} catch (e) { try { localStorage.removeItem(DRAFT_KEY); } catch (e2) { if (window.__silent) window.__silent(e2); } return false; }
};
window.__clearEditingDraft = function () {
try { localStorage.removeItem(DRAFT_KEY); localStorage.removeItem('wnzyq_variant_draft'); } catch (e) { if (window.__silent) window.__silent(e); }

};

try {
window.addEventListener('pagehide', function () {
try { window.__saveEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
});
} catch (e) { if (window.__silent) window.__silent(e); }
})();
document.addEventListener('click', function (e) {
var closeBtn = e.target.closest('.modal-close-x, .modal-close[data-close]');
if (closeBtn && closeBtn.dataset.close) {
var mask = document.getElementById(closeBtn.dataset.close);

if (closeBtn.dataset.close === 'editMask') { if (!window.__draftKeep) { try { clearDraft(); } catch (e) { if (window.__silent) window.__silent(e); } } }
if (closeBtn.dataset.close === 'catMask') { if (!window.__draftKeep) { catDraftPending = false; catDraftFor = null; } }
if (closeBtn.dataset.close === 'variantMask') { if (!window.__draftKeep) { variantDraftPending = false; variantDraftFor = null; } }
if (closeBtn.dataset.close === 'annMask') {

try {
if (window.__draftKeep && window.__annStash) {
window.__annStash();
} else if (window.__annCloseGuard) {

window.__annCloseGuard(window.__annDiscard);
return;
} else {
window.__annDiscard();
}
} catch (e) { if (window.__silent) window.__silent(e); }
return;
}

if (closeBtn.dataset.close === 'pwdMask') { var _o=document.getElementById('oldPwd'),_n=document.getElementById('newPwd'),_c=document.getElementById('confirmPwd'); if(_o)_o.value=''; if(_n)_n.value=''; if(_c)_c.value=''; }
if (mask) {
mask.classList.remove('open');
if (closeBtn.dataset.close === 'inputMask') { if (__inputBusy) return; inputCallback = null; try { var _iv = document.getElementById('inputValue'); if (_iv) _iv.value = ''; } catch (e) { if (window.__silent) window.__silent(e); } }
if (closeBtn.dataset.close === 'confirmMask') { if (__confirmBusy) return; if (confirmCancelCallback) { var _ccb = confirmCancelCallback; confirmCallback = null; confirmCancelCallback = null; _ccb(); } else { confirmCallback = null; confirmCancelCallback = null; } }
}
}
});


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
setTimeout(checkSessionExp, 10 * 60 * 1000);
})();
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

return window.WNApi.request('/api/' + path, {
method: opts.method, body: opts.body, cache: opts.cache,
headers: { 'Content-Type': 'application/json' },
credentials: 'include', timeout: opts.timeout || 15000,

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


function __settleCatSkeleton() {
try {
var box = document.getElementById('catList');
if (!box) return;
if (window.__catLoading) return;
if (box.querySelector('.cat-row:not(.admin-skel)')) return;
var skels = box.querySelectorAll('.admin-skel');
if (!skels.length && box.children.length) return;
window.__catSkelP = false;
for (var i = 0; i < skels.length; i++) { if (skels[i].parentNode) skels[i].parentNode.removeChild(skels[i]); }
if (typeof renderCategories === 'function') renderCategories((window.state && window.state.categories) || []);
} catch (e) { if (window.__silent) window.__silent(e); }
}
try { window.__settleCatSkeleton = __settleCatSkeleton; } catch (eS0) {}

function clearCache() {
if (!window.__me || !window.__permCan || window.__permCan('system.cache')) api('admin/clear-cache', { method: 'POST' }).catch(function () {});
__adminProductCache = {};
__adminProductCacheLoading = {};
}

function __copyCodeValue(code) {

var txt = (code == null) ? '' : String(code).trim();
if (!txt) { toast('这个类型还没有资源码', 'info'); return false; }
if (txt === '●●●●') { toast('这个类型看不到资源码', 'info'); return false; }
var done = function (ok) { toast(ok ? '已复制资源码 ' + txt : '复制失败，请手动复制', ok ? 'success' : 'error'); };
try {
if (window.__copyText) { window.__copyText(txt).then(done, function () { done(false); }); return true; }
} catch (e0) { if (window.__silent) window.__silent(e0); }
var ok = window.__shareCopyText ? window.__shareCopyText(txt) : false;
done(!!ok);
return !!ok;
}

function __copyVariantCode(vObj) {
if (typeof vObj === 'string') return __copyCodeValue(vObj);
if (!vObj) { toast('请先选择资源类型', 'error'); return false; }
return __copyCodeValue(vObj.resourceCode);
}

function __codeBtnVisible(el) {
if (!el || el.disabled) return false;
try {
var rects = el.getClientRects ? el.getClientRects() : [];
if (el.offsetParent === null && (!rects || rects.length === 0)) return false;
var pane = el.closest ? el.closest('.cat-picker-panel') : null;
if (pane) {
if (!pane.classList.contains('open')) return false;
var cs = window.getComputedStyle ? window.getComputedStyle(pane) : null;
if (cs && (cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none')) return false;
}
return true;
} catch (e) { return true; }
}
function __rotateVariantCode(vObj, redraw) {
if (!vObj || !vObj.id) { toast('请先选择资源类型', 'error'); if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } } return; }
if (window.__issueInFlight) return;
window.__issueInFlight = true;
api('admin/issue-code', { method: 'POST', body: JSON.stringify({ variantId: vObj.id }) }).then(function (res) {
window.__issueInFlight = false;
if (res && res.ok) {
var newCode = res.code || res.issuedCode || '';
vObj.resourceCode = newCode;
(state.products || []).forEach(function (p) {
(p.variants || []).forEach(function (vv) { if (vv && vv.id === vObj.id) { vv.resourceCode = newCode; } });
});
(state.variants || []).forEach(function (vv) { if (vv && vv.id === vObj.id) { vv.resourceCode = newCode; } });
try {
var _cps = document.querySelectorAll('.code-picker');
for (var _i = 0; _i < _cps.length; _i++) {
var _cp = _cps[_i];
if (_cp.__renderCodePanel && _cp.__product && _cp.__product.variants) {
try { _cp.__renderCodePanel(_cp.__product.variants); } catch (e0) { if (window.__silent) window.__silent(e0); }
}
}
} catch (e1) { if (window.__silent) window.__silent(e1); }

try { if (window.__dropBindingsCache) window.__dropBindingsCache(vObj.id); } catch (eDc) { if (window.__silent) window.__silent(eDc); }
if (redraw) { try { redraw(); } catch (e) { if (window.__silent) window.__silent(e); } }
var _rotMsg = '新码已生成（旧码 60 天内仍可用）';
toast(_rotMsg, 'success');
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
window.__copyVariantCode = __copyVariantCode;
window.__copyCodeValue = __copyCodeValue;
window.__rotateVariantCode = __rotateVariantCode;
window.__codeBtnVisible = __codeBtnVisible;

window.__issueCode = __rotateVariantCode;
function initStatsFilterBar() { var _g = document.querySelector('#panel-stats .time-filter'); var _wrap = _g && _g.parentNode; var _card = document.getElementById('statCards'); if (_wrap && _card && _wrap.parentNode) { var _bar = document.createElement('div'); _bar.id = 'statsFilterBar'; _bar.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:0 0 14px;background:var(--card-bg,#fff);border-radius:10px; /* v293（用户 10-04 02:14）：054圆角统一→12px不在5档阶梯，改10px跟全站普通按钮/卡片统一 */ padding:12px 16px;box-shadow:var(--shadow-card);'; while (_wrap.firstChild) _bar.appendChild(_wrap.firstChild); _wrap.parentNode.removeChild(_wrap); _card.parentNode.insertBefore(_bar, _card.nextSibling); }
}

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
var pw = pop.offsetWidth || 300, ph = pop.offsetHeight || 130;

function __vv() { var v = window.visualViewport; return v ? { w: Math.round(v.width), h: Math.round(v.height), t: Math.round(v.offsetTop), l: Math.round(v.offsetLeft) } : { w: window.innerWidth, h: window.innerHeight, t: 0, l: 0 }; }
var vv = __vv();
var left = Math.min(r.left, vv.l + vv.w - pw - 8);
var top = r.bottom + 6;
if (top + ph > vv.t + vv.h) top = r.top - ph - 6;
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

requestAnimationFrame(function () { requestAnimationFrame(function () { if (pop.classList.contains('open') && dtTarget && dtTarget.isConnected) openPicker(dtTarget); }); });
setTimeout(function () { if (pop.classList.contains('open') && dtTarget && dtTarget.isConnected) openPicker(dtTarget); }, 320);
}
function closePicker() { pop.classList.remove('open'); dtTarget = null; }
function commit() {
if (!dtTarget) return;
var isDateOnly = dtTarget.getAttribute('data-dt') === 'date';
var val = dInput.value || '';
if (val && !isDateOnly) val += ' ' + (tInput.value || '00:00');
dtTarget.value = val;
dtTarget.dispatchEvent(new Event('input', { bubbles: true }));
dtTarget.dispatchEvent(new Event('change', { bubbles: true }));
closePicker();
}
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

(function () {
var nav = document.querySelector('#mainView .topbar');
var lastY = window.scrollY || 0, ticking = false;
function onScroll() {
var y = window.scrollY || 0;
if (nav) nav.classList.remove('nav-hidden');
if (backBtn) backBtn.classList.toggle('show', y > 320);
lastY = y; ticking = false;
}
window.addEventListener('scroll', function () {
if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
}, { passive: true });
var backBtn = document.createElement('button');
backBtn.type = 'button';
backBtn.className = 'back-top';
backBtn.setAttribute('aria-label', '回到顶部');
backBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 14l5-5 5 5z"/></svg>';
backBtn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
document.body.appendChild(backBtn);
})();

window.__pullRefresh = {
refresh: function (done) {
var loginVisible = document.getElementById('loginView') && document.getElementById('loginView').style.display !== 'none';
if (loginVisible) {
setTimeout(function () { location.reload(); }, 400); return;
}
try { if (typeof clearCache === 'function') clearCache(); } catch (e) { if (window.__silent) window.__silent(e); }
var t = (function () { var x = document.querySelector('.tab.active'); return x ? x.dataset.tab : 'products'; })();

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

document.querySelectorAll('.tab').forEach(function (tab) {
if (!tab.dataset || !tab.dataset.tab) return;
tab.addEventListener('click', function () { switchTab(tab.dataset.tab); });
});

function switchTab(name) {

try { document.querySelectorAll('.tab[data-tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === name)); }); } catch (e) { if (window.__silent) window.__silent(e); }

try {
var __cur = document.querySelector('.tab.active');
if (__cur && __cur.dataset.tab) { window.__tabScroll = window.__tabScroll || {}; window.__tabScroll[__cur.dataset.tab] = window.scrollY || 0; }
} catch (e) {}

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

var __pv = document.getElementById('panel-' + name);

try { if (window.__fsTabLineUpdate) window.__fsTabLineUpdate(true); } catch (e) {}

try {
var __sv = (window.__tabScroll || {})[name];
window.scrollTo(0, (typeof __sv === 'number' && __sv > 0) ? __sv : 0);
} catch (e) {}
if (name === 'products') {
if (!window.__plP) { window.__plP = 1; loadProducts(); }
else { loadProducts(true).catch(function () {}); }
}
if (name === 'stats') {
if (!window.__plS) { window.__plS = 1; loadStats(); }
else { loadStats(undefined, undefined, 1, 1).catch(function () {}); }
}
if (name === 'stats') { try { if (window.__rerenderLine) window.__rerenderLine(); } catch (e) { if (window.__silent) window.__silent(e); } }
if (name === 'categories') {

try {
var _cb0 = document.getElementById('catList');
if (_cb0 && !_cb0.querySelector('.cat-row:not(.admin-skel)') && !_cb0.querySelector('.admin-skel')) {
if (window.__catSkelHTML == null) window.__catSkelHTML = '';
if (window.__catSkelHTML) _cb0.innerHTML = window.__catSkelHTML.repeat(8);
}
} catch (e) { if (window.__silent) window.__silent(e); }
if (!window.__plC) {
window.__plC = 1;

if (typeof loadCategories === 'function') {

var _lc0 = loadCategories();
if (_lc0 && typeof _lc0.then === 'function') _lc0.then(__settleCatSkeleton, __settleCatSkeleton);
}
else {
var _t0 = Date.now();
var _w = setInterval(function () {
if (typeof loadCategories === 'function') { clearInterval(_w); try { var _lc1 = loadCategories(); if (_lc1 && typeof _lc1.then === 'function') _lc1.then(__settleCatSkeleton, __settleCatSkeleton); } catch (eL) {} }
else if (Date.now() - _t0 > 10000) clearInterval(_w);
}, 250);
}
}

else if (typeof loadCategories === 'function') {

var _lc2 = loadCategories(true);
if (_lc2 && typeof _lc2.then === 'function') _lc2.then(__settleCatSkeleton, __settleCatSkeleton);
setTimeout(__settleCatSkeleton, 4000);
}
else if (window.__plC) { window.__plC = 0; }
}
if (name === 'settings') { if (!window.__plSet) loadSettings(); }
}




function __tabLineBox(act, br) {
var r = act.getBoundingClientRect();
return { l: r.left - br.left, w: r.width };
}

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
if (ni < 0 || ni >= tabs.length) return null;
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


function __plSetErrHide() { try { var b0 = document.getElementById('plSetErr'); if (b0 && b0.parentNode) b0.parentNode.removeChild(b0); } catch (e) {} }
function __plSetErrShow(msg) {
try {
var pn = document.getElementById('panel-settings'); if (!pn) return;
var box = document.getElementById('plSetErr');
if (!box) { box = document.createElement('div'); box.id = 'plSetErr'; box.className = 'imp-err'; pn.insertBefore(box, pn.firstChild); }
box.textContent = String(msg || '');
box.appendChild(document.createTextNode(' '));
var b = document.createElement('button');
b.type = 'button'; b.className = 'row-btn'; b.setAttribute('data-retry', '1'); b.style.marginLeft = '8px'; b.textContent = '重试';
b.addEventListener('click', function () { __plSetErrHide(); loadSettings(); });
box.appendChild(b);
} catch (e) {}
}
function loadSettings() {
return api('admin/settings').then(function (res) {

if (!res || !res.ok) {
var _m0 = (res && res.msg) || '';
if (_m0 === '该功能未开放' || (res && (res._status === 403 || res.code === 'FORBIDDEN'))) return;
toast(_m0 || '网络没连上，稍后再试', 'error');
try { __plSetErrShow(_m0 || '网络没连上，稍后再试'); } catch (ePE0) {}
return;
}
var s = res.settings || {};
try { __plSetErrHide(); } catch (ePE1) {}
window.__plSet = 1; if (window.__infoApply) window.__infoApply(s);
if (typeof stateAnn !== 'undefined' && stateAnn) {
var _annMaskOpen = document.getElementById('annMask').classList.contains('open');
if (!_annMaskOpen) document.getElementById('setAnnouncement').innerHTML = sanitizeHTML(s.announcement || '');
if (_annMaskOpen && typeof flushAnnEdit === 'function') flushAnnEdit();



if (typeof window.__annApplyServer === 'function') { window.__annApplyServer(res); }
else {

stateAnn.raw = window.parseAnnouncements(s, { sortLevel: true });
stateAnn.list = stateAnn.raw.filter(function (x) { return !x.deleted; });
if (!stateAnn.list.some(function (x) { return x.level === 1; })) stateAnn.list.unshift({ id: 'def', title: '公告', content: s.announcement || '', hidden: 0, sort: 0, level: 1 });
stateAnn._savedList = JSON.parse(JSON.stringify(stateAnn.list));
if (res.ann_version !== undefined && res.ann_version !== null) stateAnn._ver = String(res.ann_version);
stateAnn.loaded = true;
}
if (_annMaskOpen && stateAnn.curId) {
var _still = stateAnn.list.find(function (x) { return x.id === stateAnn.curId; });
if (!_still) { var _dlx = stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0]; if (_dlx) stateAnn.curId = _dlx.id; else stateAnn.curId = null; }
}
stateAnn.loaded = true;
if (_annMaskOpen) { try { if (typeof renderAnnList === 'function') renderAnnList(); if (stateAnn.curId && typeof selectAnnItem === 'function') selectAnnItem(stateAnn.curId); else if (typeof clearAnnEdit === 'function') clearAnnEdit(); } catch (e) { if (window.__silent) window.__silent(e); } }
} else {
document.getElementById('setAnnouncement').innerHTML = sanitizeHTML(s.announcement || '');
}

document.getElementById('annMode').value = s.announcement_mode || 'always';
if (window.__annModeHint) setTimeout(window.__annModeHint, 0);
syncSelectDisplay(document.getElementById('annMode'));
if (typeof stateAnn !== 'undefined' && stateAnn) stateAnn._modeSaved = s.announcement_mode || 'always';
state.settings = s;
__saveAdminState();
});
}




document.getElementById('selectAll').addEventListener('change', function () {
var checked = this.checked;
document.querySelectorAll('.row-check').forEach(function (cb) { cb.checked = checked; state.prodSelected[Number(cb.dataset.id)] = checked; });
updateBatchBar();
});
document.querySelectorAll('.batch-btn').forEach(function (btn) {


var __ic = { online: 'up', offline: 'hide', changeCat: 'cat', changePrice: 'price', delete: 'del', clearSel: 'close' }[btn.dataset.action];
if (__ic && window.__decorateBtn) window.__decorateBtn(btn, __ic, btn.dataset.pri || 5);
btn.addEventListener('click', function () { batchAction(this.dataset.action); });
});

setTimeout(function () { if (window.__btnFit) window.__btnFit(); }, 100);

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

var __adminFlipper = null;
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
setView(currentView);
try { initStatsFilterBar(); } catch (e) { if (window.__silent) window.__silent(e); }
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

window.__loginDirect = true; window.doLogin = doLogin;
loginPass.addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });

function doLogin() {
if (loginBtn.disabled) return;
var u = loginUser.value.trim();
var p = loginPass.value;
if (!u || !p) { toast('请输入账号和密码', 'error'); return; }

if (window.__btnBusy) window.__btnBusy(loginBtn);
api('admin/login', { method: 'POST', body: JSON.stringify({ username: u, password: p }) })
.then(function (res) {
if (res && res.ok) {
try { localStorage.setItem('wnzyq_last_user', u); } catch (e) { if (window.__silent) window.__silent(e); }
if (window.__haptic) window.__haptic();
try {

if (window.__clearAdminCache) window.__clearAdminCache();
if (window.__adminResetSessionData) window.__adminResetSessionData();
showMain(res.username); window.__applyMe(res.username);

setTimeout(function () {
try {
var n = window.__restoreForms401 ? window.__restoreForms401() : 0;
if (n) toast('已恢复上次填写 ' + n + ' 项内容', 'success');
} catch (eR) {}
}, 600);
}
catch (e) { setTimeout(function () { location.reload(); }, 300); }
} else {

var _local = window.location.protocol === 'file:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
var _hasMsg = !!(res && res.msg);
var _hasStatus = !!(res && res._status);
if (res && res._status === 429) { var waitMin = res && res.retryAfter ? Math.ceil(res.retryAfter / 60) : 10;
toast('尝试次数过多，请 ' + waitMin + ' 分钟后再试', 'error'); }

else if (res && res.code === 'DB_BUSY') { toast(res.msg || '系统正在维护，请稍后重试', 'error'); }
else if (_hasMsg) { toast('登录失败：' + res.msg, 'error'); }
else if (_local || !_hasStatus) { toast(window.T('netFail'), 'error'); }
else { toast('登录失败：' + window.T('netFail'), 'error'); }
}
})
.finally(function () {

if (window.__btnIdle) window.__btnIdle(loginBtn); else loginBtn.disabled = false;
})
.catch(function () {

if (window.__btnIdle) window.__btnIdle(loginBtn); else loginBtn.disabled = false;
});
}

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
if (!me) return true;
if (me.role === 'super') return true;
var p = me.perms || {};
if (action === 'users') return !!p.users;
var dot = String(action).indexOf('.');
if (dot < 0) return false;
var g = p[String(action).slice(0, dot)];
return !!(g && g[String(action).slice(dot + 1)]);
};
window.__denyMsg = '该功能未开放';

window.__permLabel = {
'products.view': '查看资源', 'products.add': '新增资源', 'products.edit': '编辑资源',
'products.price': '修改价格', 'products.online': '上架/下架', 'products.del': '删除资源',
'products.restore': '恢复资源', 'products.purge': '彻底删除', 'products.moveCat': '移动分类',

'products.code': '资源码与发码', 'products.bind': '绑定设备', 'cats.sort': '拖动排序',
'external.probe': '试采地址', 'external.platform': '平台设置',
'cats.view': '查看分类', 'cats.add': '新增分类', 'cats.edit': '编辑分类', 'cats.del': '删除分类',
'ann.view': '查看公告', 'ann.add': '新增公告', 'ann.edit': '编辑公告', 'ann.del': '删除公告',
'batch.import': '批量导入', 'batch.price': '批量修改价格', 'batch.online': '批量上架/下架', 'batch.del': '批量删除',
'data.stats': '查看统计', 'data.detail': '查看明细', 'data.ip': '查看访客 IP', 'data.export': '导出数据',
'info.view': '查看联系方式', 'users': '账号管理',
'external.view': '打开采集', 'external.add': '添加资源', 'external.edit': '编辑资源与平台',
'external.del': '删除资源与平台', 'external.fetch': '采集与上架', 'external.export': '导出采集',
'external.probe': '试采地址', 'external.platform': '平台设置',

'account.view': '查看下级账号', 'account.add': '新增下级账号', 'account.edit': '修改下级权限',
'account.pwd': '修改下级密码', 'account.status': '冻结/解冻下级', 'account.sub': '下级再建下级',
'account.del': '删除下级账号',

'settings.ann': '公告设置', 'settings.contact': '客服与二维码', 'settings.mode': '公告显示方式',
'settings.bindlimit': '绑定上限设置', 'settings.write': '店铺信息与风格',

'system.logs': '操作日志', 'system.err': '前端报错', 'system.vitals': '性能实测', 'system.check': '系统体检',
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



var hasSettings = me.role === 'super'
|| window.__permCan('users')
|| window.__permCan('settings.ann')
|| window.__permCan('settings.contact')
|| window.__permCan('settings.mode')
|| window.__permCan('settings.write')
|| window.__permCan('external.view')
|| window.__permCan('system.logs')
|| window.__permCan('system.vitals')
|| window.__permCan('system.err')
|| window.__permCan('system.cache')
|| window.__permCan('system.file')
|| window.__permCan('danger.recycle')
|| window.__permCan('danger.clear')
|| window.__permCan('danger.backup')
|| window.__permCan('danger.restore');
tabs.forEach(function (t) {
var name = t.getAttribute('data-tab');
if (name === 'settings') { t.style.display = hasSettings ? '' : 'none'; return; }
var act = map[name];
if (act) t.style.display = window.__permCan(act) ? '' : 'none';
});


var __groups = [];
Array.prototype.forEach.call(document.querySelectorAll('[data-perm]'), function (el) {
var host = el.closest('.product-row, .cat-row, .u-row, .batch-bar, .toolbar, .row-acts, .modal-footer, .setting-group') || document.body;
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

__groups.forEach(function (g) {
if (!g.host || !g.host.classList || !g.host.classList.contains('setting-group')) return;

if (g.host.closest && g.host.closest('#panel-settings')) return;
var anyAllowed = g.items.some(function (el) { return window.__permCan(el.getAttribute('data-perm')); });
if (!anyAllowed) g.host.style.display = 'none';
});

window.__applySettingsPermUI = function () {
var panel = document.getElementById('panel-settings');
if (!panel) return;
var list = panel.querySelectorAll('[data-perm]');
Array.prototype.forEach.call(list, function (el) {
var act = el.getAttribute('data-perm');
var allowed = window.__permCan(act);
try {
if (allowed) {
el.classList.remove('is-perm-off');
el.removeAttribute('aria-disabled');
if (el.getAttribute('title') && el.getAttribute('title').indexOf('权限') >= 0) el.removeAttribute('title');
} else {
el.classList.add('is-perm-off');
el.setAttribute('aria-disabled', 'true');
el.setAttribute('title', window.__permWhy(act));
}

if (el.hasAttribute('data-perm-hid')) { el.style.display = el.getAttribute('data-perm-hid'); el.removeAttribute('data-perm-hid'); }
} catch (eSp) { if (window.__silent) window.__silent(eSp); }
});

try { if (window.__applyBrandPermUI) window.__applyBrandPermUI(); } catch (eBr) { if (window.__silent) window.__silent(eBr); }
};

try { window.__applySettingsPermUI(); } catch (eSp2) { if (window.__silent) window.__silent(eSp2); }

(function () {
var rules = [

{ id: 'batchBar', acts: ['batch.online', 'batch.price', 'batch.del', 'products.moveCat', 'products.edit', 'products.del'] },
{ id: 'catBatchBar', acts: ['cats.edit', 'cats.del'] }
];
rules.forEach(function (r) {
var bar = document.getElementById(r.id);
if (!bar) return;
var allow = r.acts.some(function (a) { return window.__permCan(a); });
if (allow) {

if (bar.hasAttribute('data-permbar-hid')) { bar.style.display = bar.getAttribute('data-permbar-hid'); bar.removeAttribute('data-permbar-hid'); }
} else if (!bar.hasAttribute('data-permbar-hid')) {

bar.setAttribute('data-permbar-hid', bar.style.display || '');
bar.style.display = 'none';
}
});
})();


var active = document.querySelector('.tab.active');
if (active && active.style.display === 'none') {
var first = document.querySelector('.tab[data-tab]:not([style*="none"])');
if (first) first.click();
}

(function () {
var anyTabVisible = false;
Array.prototype.forEach.call(document.querySelectorAll('.tab[data-tab]'), function (t) {
if (t.style.display !== 'none') anyTabVisible = true;
});
var panels = document.querySelectorAll('section[id^="panel-"]');
var box = document.getElementById('permEmptyBox');
if (anyTabVisible) {

Array.prototype.forEach.call(panels, function (p) {
if (p.hasAttribute('data-perm-empty-hid')) {
p.style.display = p.getAttribute('data-perm-empty-hid');
p.removeAttribute('data-perm-empty-hid');
}
});
if (box) box.style.display = 'none';
return;
}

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

(function () {
var t = 0;
function soon() { clearTimeout(t); t = setTimeout(function () { try { window.__applyPermUI(); } catch (e) {} }, 180); }
try {
new MutationObserver(function (list) {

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


document.addEventListener('click', function (e) {
var el = e.target.closest && e.target.closest('[data-perm]');
if (!el) return;
if (window.__permCan(el.getAttribute('data-perm'))) return;
e.stopPropagation(); e.preventDefault();
if (window.showToast) window.showToast(window.__permWhy ? window.__permWhy(el.getAttribute('data-perm')) : (window.__denyMsg || '该功能未开放'), 'info');
}, true);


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


(function () {
window.__adminCtxReady = 1;
var cm = window.__ctxMenu; if (!cm) return;


function cp(t, m) {
t = (t == null) ? '' : String(t);
if (!t || !t.trim()) { if (window.showToast) window.showToast('没有可复制的内容', 'info'); return; }
var msg = m || '已复制';
var done = function (ok) { if (window.showToast) window.showToast(ok ? msg : '复制失败，请手动复制', ok ? 'success' : 'error'); };
try {
if (window.__copyText) { window.__copyText(t).then(done, function () { done(false); }); return; }
} catch (e0) {}
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(t).then(function () { done(true); }, function () { done(false); });
} else {
var ta = document.createElement('textarea');
ta.value = t; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0'; ta.style.opacity = '0';
document.body.appendChild(ta);
try { ta.focus({ preventScroll: true }); } catch (e1) { try { ta.focus(); } catch (e2) {} }
ta.select();
var okc = false; try { okc = document.execCommand('copy'); } catch (e3) {}
document.body.removeChild(ta);
done(!!okc);
}
}


function addSubCategory(cid, name, pid) {
var addBtn = document.getElementById('addCatBtn');
if (!addBtn) { tk('先打开分类管理', 'info'); return; }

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


function tk(m, k) {
try {
if (window.showToast) window.showToast(m, k || 'info');
else if (window.toast) window.toast(m, k || 'info');
} catch (e) { if (window.__silent) window.__silent(e); }
}


function withNeed(items, need) {
for (var i = 0; i < items.length; i++) {
var it = items[i];
if (it && !it.sep && !it.need) it.need = need;
}
return items;
}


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

setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
return true;
} catch (e) { if (window.__silent) window.__silent(e); return false; }
}
function stampNow() {
try { if (typeof window.__exportStamp === 'function') return window.__exportStamp(); } catch (e) {}
return String(Date.now());
}

function logBjTime(v) {
var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
if (isNaN(d.getTime())) return String(v || '');
return window.bjFromMs(d.getTime()).slice(0, 16);
}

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

var STAT_FIELD = { '资源总数': 'products', '上架资源': 'online', '总浏览': 'views', '收藏': 'favorites', '咨询': 'contacts', '解锁': 'resource_unlocks' };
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
'<path d="' + pts + '" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
dots + '</svg>';
}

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

host.style.cssText = 'margin-top:6px;width:76%;line-height:0;opacity:.95';
host.innerHTML = sparkSvg(data.map(function (d) { return Number(d[f] || 0); }));
host.title = label + '（' + statsRangeText() + '按天）';
card.appendChild(host);
tk('已展开【' + label + '】趋势', 'info');
}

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

function exportStatsCsv() {
var ov = (window.state && window.state.statsOverview) || {};
var rows = [['指标', '数值'], ['统计区间', statsRangeText()]];
rows.push(['资源总数', Number(ov.products || 0)]);
rows.push(['上架资源', Number(ov.online || 0)]);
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


function rawTextOf(node) {
var raw = '';
try { raw = String(node && node.innerText != null ? node.innerText : ((node && node.textContent) || '')); }
catch (e) { raw = String((node && node.textContent) || ''); }
return raw.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').trim();
}


function plainOf(node) {
return rawTextOf(node)
.split(/\r?\n/)
.map(function (l) { return l.trim(); })
.filter(function (l) { return l !== ''; })
.join('\n')
.trim();
}


function annEditorEl() {
try {
return document.querySelector('#annEditorSlot #setAnnouncement') || document.getElementById('setAnnouncement');
} catch (e) { return null; }
}


function annBodyEditorOf(row) {
var ed = annEditorEl();
if (!ed || !row) return null;
var cur = false;
try { cur = !!(row.classList && row.classList.contains('ann-cur')); } catch (e0) { cur = false; }
if (!cur) { try { row.click(); } catch (e1) { return null; } }
return ed;
}


function annRawOf(row) {
var ed = annBodyEditorOf(row);
return ed ? rawTextOf(ed) : '';
}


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


function applyAdminSearch(kw) {
try {
var inp = document.getElementById('adminSearch');
if (!inp) return false;
inp.value = kw;
inp.dispatchEvent(new Event('input', { bubbles: true }));
return true;
} catch (e1) { if (window.__silent) window.__silent(e1); return false; }
}


function gotoResource(pid, title) {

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

var prevKw = '';
try { prevKw = String((document.getElementById('adminSearch') || {}).value || ''); } catch (e7) { prevKw = ''; }


var flashRow = function (el) {
try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
catch (e4) { try { el.scrollIntoView(); } catch (e5) {} }
try {
el.classList.remove('row-flash');
void el.offsetWidth;
el.classList.add('row-flash');
setTimeout(function () { el.classList.remove('row-flash'); }, 2000);
} catch (e6) { if (window.__silent) window.__silent(e6); }
tk('已定位', 'success');
};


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

if (!searched && wantTitle) {
searched = true; tries = 0;
if (applyAdminSearch(wantTitle)) { setTimeout(seek, 600); return; }
}

if (!resetOnce) {
resetOnce = true; tries = 0;
resetListFilters();
tk(pid ? '该资源不在当前列表，已跳到第 1 页' : '这条日志只记了标题，没有编号', 'info');
setTimeout(seek, 800);
return;
}

if (searched) applyAdminSearch(prevKw);
tk(pid ? '资源列表里没这条' : '这条日志只记了标题，没有编号', 'info');
};
setTimeout(seek, 60);
}


cm.bind(document, '.cat-row', function (row) {
var nameEl = row.querySelector('.c-name');
var name = nameEl ? String(nameEl.textContent || '').trim() : String(row.getAttribute('data-id') || '');
var cid = Number(row.getAttribute('data-id') || 0);
var pid = Number(row.getAttribute('data-parent-id') || 0);

var hiddenNow = false;
try {
var sb0 = row.querySelector('.status-btn');
hiddenNow = !!(sb0 && sb0.classList.contains('status-hidden'));
} catch (eHN) { hiddenNow = false; }
function moveCat(dir) {
if (!cid) { tk('【全部】不能排序', 'info'); return; }
if (typeof window.__reorderCategories !== 'function') { tk('分类排序功能还没就绪', 'info'); return; }
var prop = dir < 0 ? 'previousElementSibling' : 'nextElementSibling';

function isPeer(el) {
if (!el || !el.classList || !el.classList.contains('cat-row')) return false;
var did = String(el.getAttribute('data-id') || '');
if (!did || did === '0' || did.charAt(0) === 'v') return false;
if (Number(el.getAttribute('data-parent-id') || 0) !== pid) return false;
return true;
}
var sib = row[prop];
while (sib && !isPeer(sib)) sib = sib[prop];
if (!sib) { tk(dir < 0 ? '已经是第一条' : '已经是最后一条', 'info'); return; }
var sid = Number(sib.getAttribute('data-id') || 0);
if (!sid) { tk('相邻的是固定项，不能交换', 'info'); return; }

if (dir < 0) window.__reorderCategories(cid, sid);
else window.__reorderCategories(sid, cid);
}
function catOf() {
try {
var list = (window.state && window.state.categories) || [];
for (var i = 0; i < list.length; i++) { if (Number(list[i].id) === cid) return list[i]; }
} catch (e) { if (window.__silent) window.__silent(e); }
return null;
}
return [

{ label: '编辑分类', need: 'cats.edit', fn: function () {
var b = row.querySelector('.row-btn:not(.danger):not(.status-btn)');
if (b) { b.click(); return; }
tk('这条分类没有编辑键', 'info');
} },
{ label: '添加子类', need: 'cats.add', fn: function () { addSubCategory(cid, name, pid); } },

{ label: hiddenNow ? '显示分类' : '隐藏分类', need: 'cats.edit', fn: function () {
var b = row.querySelector('.status-btn');
if (!b) { tk('这条分类没有显示开关', 'info'); return; }
if (!cid) { tk('【全部】不用隐藏', 'info'); return; }
b.click();
} },
{ label: '查看前台', need: 'cats.view', fn: function () {
if (!cid) { tk('【全部】没有前台页', 'info'); return; }
try { window.open(location.origin + '/shop?cid=' + cid, '_blank', 'noopener,noreferrer'); } catch (e0) { tk('打不开前台页', 'info'); }
} },
{ label: '上移一位', need: 'cats.edit', fn: function () { moveCat(-1); } },
{ label: '下移一位', need: 'cats.edit', fn: function () { moveCat(1); } },
{ sep: true },

{ label: '批量勾选', fn: function () {
if (typeof window.__wnCatBatchSel !== 'function') { tk('分类列表还没加载好，请重开分类', 'info'); return; }
window.__wnCatBatchSel(cid);
} },
{ sep: true },

{ label: '复制名称', fn: function () { cp(name, '名称已复制'); } },
{ label: '复制链接', fn: function () {
if (!cid) { tk('这条分类没有编号', 'info'); return; }
cp(location.origin + '/shop?cid=' + cid, '链接已复制');
} },
{ sep: true },


{ label: '删除分类', danger: true, need: 'cats.del', fn: function () {

if (!cid) { tk('【全部】不能删除', 'info'); return; }
var b = row.querySelector('.row-btn.danger');
if (!b) { tk('这条分类没有删除键', 'info'); return; }
var c = catOf();

if (!c || typeof window.__catDelAsk !== 'function') { b.click(); return; }
var ok = window.__catDelAsk(c, function (imp) {

var tail = '分类可在回收站点找回 60 天。';
if (imp.kids > 0) {
return '删除「' + imp.name + '」？会连带删除 ' + imp.kids + ' 个子分类' +
(imp.resKnown && imp.res > 0 ? '，' + imp.res + ' 个资源将归入【全部】。' : '。') + tail;
}
return '删除「' + imp.name + '」？' +
(imp.resKnown && imp.res > 0 ? imp.res + ' 个资源将归入【全部】。' : '') + tail;
});
if (ok === false) { b.click(); return; }
} }
];
}, 10);


cm.bind(document, '.ann-item', function (row) {

var t = '';
try {
var ti = row.querySelector('.ann-title-input');
t = ti ? String(ti.value || '').trim() : '';
} catch (eT) { t = ''; }
var lbl = t || annLabelOf(row);
var isDefault = row.classList.contains('primary');
var annStatus = row.querySelector('.status-btn');
var annHidden = !!(annStatus && annStatus.classList.contains('status-hidden'));
function annPvBtn() {
var bs = row.querySelectorAll('button');
for (var i = 0; i < bs.length; i++) {
if (/预览/.test(String(bs[i].textContent || ''))) return bs[i];
}
return null;
}

function annMove(dir) {
var aid = Number(row.dataset.id) || 0;
if (!aid) { tk('这条公告还没保存，先点确定', 'info'); return; }
if (typeof window.__annMove !== 'function') { tk('公告列表还没加载好，请重开公告', 'info'); return; }
var r = window.__annMove(aid, dir);
if (r && r.ok) { tk(dir < 0 ? '已上移，点确定后生效' : '已下移，点确定后生效', 'success'); return; }
tk((r && r.msg) || '移动失败', 'info');
}
return [
{ label: '编辑公告', need: 'ann.edit', fn: function () {
var ti2 = row.querySelector('.ann-title-input');

if (ti2) { try { ti2.click(); } catch (e0) {} }
else { try { row.click(); } catch (e1) {} }
var ed = document.querySelector('#annEditorSlot #setAnnouncement') || document.getElementById('setAnnouncement');
if (ed) { try { ed.focus({ preventScroll: true }); } catch (e2) {} }
tk('正在编辑【' + lbl + '】', 'info');
} },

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

{ label: '复制链接', fn: function () {
var id = Number(row.dataset.id) || 0;
if (!id) { tk('暂无公告链接', 'info'); return; }
cp(location.origin + '/shop?ann=' + id, '链接已复制');
} },

{ label: '复制内容', fn: function () {
var body = annRawOf(row);
if (!body) { tk('这条公告没有正文', 'info'); return; }
cp(body, '内容已复制');
} },

{ label: annHidden ? '显示公告' : '隐藏公告', need: 'ann.hide', fn: function () {
if (!annStatus) { tk('这条公告没有显示开关', 'info'); return; }
annStatus.click();
} },
{ label: '预览公告', need: 'ann.preview', fn: function () {
var pb = annPvBtn();
if (pb) { pb.click(); return; }
tk('这条公告没有预览键', 'info');
} },

{ sep: true },

{ label: '置顶公告', need: 'ann.edit', fn: function () {
if (isDefault) { tk('默认公告本来就在最前', 'info'); return; }
if (typeof window.__annPinTop !== 'function') { tk('公告列表还没加载好，请重开公告', 'info'); return; }
var r = window.__annPinTop(t);
if (r && r.ok) { tk('已置顶【' + lbl + '】，点确定保存', 'success'); }
else { tk((r && r.msg) || '置顶失败', 'info'); }
} },

{ label: '上移一位', need: 'ann.edit', fn: function () { annMove(-1); } },
{ label: '下移一位', need: 'ann.edit', fn: function () { annMove(1); } },
{ sep: true },
{ label: '删除公告', danger: true, need: 'ann.del', fn: function () {
var b = row.querySelector('.row-btn.danger');
if (b) { b.click(); return; }
tk('这条公告没有删除键', 'info');
} }
];
}, 10);



var acctSel = {};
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

var bar = acctBarEl();
var b = document.getElementById('wnAcctCount');
if (b) b.textContent = String(n);
if (bar && window.__setBatchBar) window.__setBatchBar(bar, n > 0);
return n;
}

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

var r = document.querySelector('#usBody .u-row[data-uid="' + Number(id) + '"]');
var n = r ? r.querySelector('.u-name b') : null;
return n ? String(n.textContent || '').trim() : '';
}
function acctPick() {
var ids = [];
for (var k in acctSel) { if (Object.prototype.hasOwnProperty.call(acctSel, k) && acctSel[k]) ids.push(Number(k)); }
var self = acctSelfName();

return ids.filter(function (id) {
if (!id) return false;
if (self && acctRowName(id) === self) return false;
return true;
});
}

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

if (typeof window.__usReload === 'function') { try { window.__usReload(); } catch (eR) { if (window.__silent) window.__silent(eR); } }
return;
}
one(ids[i]).then(function (j) { if (j && j.ok) done++; else fail++; })
.catch(function () { fail++; })
.then(function () { next(i + 1); });
};
next(0);
};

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

var stBtn0 = btnOf('status');
var stopped = !!(stBtn0 && String(stBtn0.getAttribute('data-st') || '0') === '1');
return [

{ label: '编辑账号', need: 'account.edit', fn: function () { var b = btnOf('edit'); if (b) b.click(); else tk('这个账号没有编辑键', 'info'); } },
{ label: '重置密码', need: 'account.pwd', fn: function () { var b = btnOf('pwd'); if (b) b.click(); else tk('这个账号没有改密键', 'info'); } },

{ label: stopped ? '启用账号' : '停用账号', need: 'account.status', fn: function () {
var b = btnOf('status');
if (!b) { tk('这个账号没有停用键', 'info'); return; }
b.click();
} },
{ sep: true },

{ label: '批量勾选', fn: function () {
if (!document.getElementById('usBody')) { tk('先打开账号管理', 'info'); return; }
var uid = String(row.getAttribute('data-uid') || '');
if (!uid) { tk('这个账号没有编号', 'info'); return; }

if (!document.getElementById('wnAcctBatchBar')) acctSel = {};
acctEnsureChecks();
var cb = row.querySelector('.u-check');
if (cb && !cb.checked) { cb.checked = true; acctSel[uid] = true; }
acctSync();
tk('已进入批量', 'success');
} },
{ sep: true },

{ label: '复制账号', fn: function () { cp(name, '账号已复制'); } },

{ label: '复制权限', fn: function () {
var tagBox = row.querySelector('.u-tags');
var txt = tagBox ? String(tagBox.textContent || '').replace(/\s+/g, ' ').trim() : '';
if (!txt) { tk('这个账号没有权限标签', 'info'); return; }
cp(txt, '权限已复制');
} },
{ sep: true },

{ label: '删除账号', danger: true, need: 'account.del', fn: function () { var b = btnOf('del'); if (b) b.click(); else tk('这个账号没有删除键', 'info'); } }
];
}, 10);


function logsReadyBody() {
var body = document.getElementById('logsBody');
if (!body) return false;
return body.querySelectorAll('.log-row').length > 0 && body.querySelectorAll('.log-skel').length === 0;
}
function openLogsByObject(kw, hitRow) {
kw = String(kw || '').replace(/\s+/g, ' ').trim();
if (!kw) { tk('这条日志没记对象', 'info'); return; }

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

var wc = document.getElementById('logsWhoClear');
if (wc && wc.offsetParent !== null) { try { wc.click(); } catch (eW) { if (window.__silent) window.__silent(eW); } }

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


cm.bind(document, '#logsBody .log-row:not(.log-skel)', function (row) {
return withNeed([

{ label: '展开全文', fn: function () { row.click(); } },
{ label: '对象日志', fn: function () {
var t = resourceTitleOf(row);
if (!t) {

var g = row.querySelector('.log-g');
t = g ? String(g.getAttribute('title') || g.textContent || '').trim() : '';
}
openLogsByObject(t, row);
} },
{ sep: true },

{ label: '定位资源', fn: function () {
var pid = resourceIdOf(row);
if (pid) { gotoResource(pid, ''); return; }
var title = resourceTitleOf(row);
if (title) { gotoResource(0, title); return; }
tk('这条日志没记对象', 'info');
} },
{ sep: true },

{ label: '复制内容', fn: function () { cp(row.innerText, '日志已复制'); } },
{ label: '复制时间', fn: function () {
var t = row.querySelector('.log-t-full') || row.querySelector('.log-t') || row.querySelector('.t, .time, [data-f=at]');
cp(t ? t.textContent.trim() : row.innerText.slice(0, 19), '时间已复制');
} },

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
{ credentials: 'same-origin' })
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
], 'system.logs');
}, 10);


cm.bind(document, '.err-row', function (row) {
var eid = Number(row.getAttribute('data-id') || 0);
function det() { return row.querySelector('details.err-stack'); }
return withNeed([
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

{ sep: true },
{ label: '删除记录', danger: true, fn: function () {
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
], 'system.err');
}, 10);


cm.bind(document, '.file-card-wrap', function (card, e) {
var fid = card.getAttribute('data-file-id') || '';
var nameEl = card.querySelector('.file-card-name');
var name = nameEl ? String(nameEl.textContent || '').trim() : fid;
function urlOf() {
var a = card.querySelector('a[data-dl][href]') || card.querySelector('a[href]');
var img = card.querySelector('img');
return String((a && a.getAttribute('href')) || card.getAttribute('data-url') || (img && (img.currentSrc || img.src)) || '');
}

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

function absOf(u) {
u = String(u || '').trim();
if (!u) return '';
if (/^(?:https?:)?\/\//i.test(u) || u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) return u;
return location.origin + (u.charAt(0) === '/' ? u : '/' + u);
}
return [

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

try { host.insertAdjacentHTML('beforeend', html); tk('已插到正文末尾', 'success'); } catch (e2) { cp(url, '已复制链接，粘贴到正文即可'); }
} },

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

cp(url, '链接已复制');
} },
{ label: '复制名称', fn: function () { cp(name || fid, '名称已复制'); } },
{ sep: true },

{ label: '删除文件', danger: true, fn: function () {
var b = card.querySelector('.file-card-del') || card.querySelector('[data-action="del-card"]');
if (b) { b.click(); return; }
tk('这个文件卡没有删除键', 'info');
} }
];
}, 10);


cm.bind(document, '.imp-hist-row', function (row) {
var cells = row.querySelectorAll('.t, .f, .r');
var at = cells[0] ? String(cells[0].textContent || '').trim() : '';
var file = cells[1] ? String(cells[1].textContent || '').trim() : '';
var res = cells[2] ? String(cells[2].textContent || '').trim() : '';
var noteEl = row.nextElementSibling && row.nextElementSibling.classList.contains('imp-hist-note') ? row.nextElementSibling : null;
var note = noteEl ? String(noteEl.textContent || '').trim() : '';
return withNeed([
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
], 'batch.import');
}, 10);


cm.bind(document, '.extc-card', function (card) {
var gid = Number(card.getAttribute('data-id') || 0);
function title() {
var t = card.querySelector('.extc-t');
return t ? String(t.getAttribute('title') || t.textContent || '').trim() : '';
}

function coverUrl() {
var im = card.querySelector('.extc-thumb img');
var u = im ? String(im.getAttribute('data-src') || im.getAttribute('src') || '') : '';
if (!u) return '';
var m = /[?&]u=([^&]+)/.exec(u);
if (u.indexOf('/api/img-proxy') === 0 && m) { try { u = decodeURIComponent(m[1]); } catch (e0) {} }
if (!/^(?:https?:)?\/\//i.test(u) && u.charAt(0) !== 'data:') u = location.origin + (u.charAt(0) === '/' ? u : '/' + u);
return u;
}
var useBtn = card.querySelector('[data-act="use"]');
return [
{ label: '查看此条', need: 'external.view', fn: function () {
var b = card.querySelector('[data-act="see"]');
if (b) { b.click(); return; }
tk('这张卡没有查看键', 'info');
} },
{ label: '编辑此条', need: 'external.edit', fn: function () {
var b = card.querySelector('[data-act="edit"]');
if (b) { b.click(); return; }
tk('这张卡没有编辑键', 'info');
} },

useBtn ? { label: '上架此条', need: 'external.edit', fn: function () { useBtn.click(); } } : null,
{ sep: true },
{ label: '复制标题', fn: function () {
var t = title();
if (!t) { tk('这条没有标题', 'info'); return; }
cp(t, '标题已复制');
} },

{ label: '复制链接', fn: function () {
var url = '';
try { if (typeof window.__extcGoodsUrl === 'function') url = window.__extcGoodsUrl(gid) || ''; } catch (e0) { url = ''; }
if (!url) { tk('这条采集结果没有记录地址', 'info'); return; }
cp(url, '链接已复制');
} },
{ label: '复制封面', fn: function () {
var u = coverUrl();
if (!u) { tk('这条没有封面图', 'info'); return; }
cp(u, '封面已复制');
} },
{ sep: true },
{ label: '删除此条', danger: true, need: 'external.del', fn: function () {
var b = card.querySelector('[data-act="del"]');
if (b) { b.click(); return; }
tk('这张卡没有删除键', 'info');
} }
].filter(Boolean);
}, 10);


cm.bind(document, '#recycleMask .rc-row', function (row) {
var nameEl = row.querySelector('.rc-name');
var title = '';
if (nameEl) {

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

var kind = String(row.getAttribute('data-kind') || '').trim();
if (!kind) { var kb = row.querySelector('[data-rc][data-kind]'); kind = kb ? String(kb.getAttribute('data-kind') || '').trim() : ''; }
if (!kind) kind = 'product';
var RESTORE_TXT = { product: '恢复资源', category: '恢复分类', ann: '恢复公告', account: '恢复账号' };
function needOf(op) {
if (kind === 'account') return 'account.del';
if (kind === 'ann') return 'ann.del';
if (kind === 'product') return op === 'restore' ? 'products.restore' : 'products.purge';
return '';
}
return [
{ label: RESTORE_TXT[kind] || '恢复资源', need: needOf('restore'), fn: function () {
var b = row.querySelector('[data-rc="restore"]');
if (b) { b.click(); return; }
tk('这条没有恢复键', 'info');
} },
{ label: kind === 'product' ? '复制标题' : '复制名称', fn: function () {
if (!title) { tk('这条没有名称', 'info'); return; }
cp(title, kind === 'product' ? '标题已复制' : '名称已复制');
} },
{ label: '复制时间', fn: function () {
if (!time) { tk('这条没有删除时间', 'info'); return; }
cp(time, '时间已复制');
} },
{ sep: true },
{ label: '彻底删除', danger: true, need: needOf('purge'), fn: function () {
var b = row.querySelector('[data-rc="purge"]');
if (b) { b.click(); return; }
tk('这条没有删除键', 'info');
} }
];
}, 10);


cm.bind(document, '.stat-card', function (card) {
return [

{ label: '查看趋势', fn: function () { toggleCardTrend(card, cardLabelOf(card)); } },

{ label: '查看明细', need: 'data.detail', fn: function () { card.click(); } },
{ sep: true },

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

{ label: '导出数据', need: 'data.export', fn: function () { exportStatsCsv(); } },
{ label: '复制结论', fn: function () {
var s = conclusionOf(card);
if (!s) { tk('这张卡还没有数据', 'info'); return; }
cp(s, '结论已复制');
} }
];
}, 10);


var SET_DEFAULT = {
'公告': { id: 'annMode', value: 'always', text: '每次进入均弹出' },
};
cm.bind(document, '.set-row, .setting-row, .st-row', function (row) {
var labelEl = row.querySelector('label');
var label = labelEl ? String(labelEl.textContent || '').replace(/（.*?）/g, '').trim() : '';

var permEl = row.hasAttribute('data-perm') ? row : row.querySelector('[data-perm]');
var needPerm = permEl ? String(permEl.getAttribute('data-perm') || '') : '';
var item = {
label: '恢复默认', fn: function () {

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

tk('这项没有默认值可恢复', 'info');
}
};
if (needPerm) item.need = needPerm;
return [item];
}, 10);


cm.bind(document, '.pm-catrow', function (row) {
var nameEl = row.querySelector('.pm-catname') || row.querySelector('span');
var name = nameEl ? String(nameEl.textContent || '').trim() : '';
if (!name) name = String(row.textContent || '').replace(/\d+\s*个细分/, '').trim();
return [

{ label: '单独勾选', need: 'account.edit', fn: function () {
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


cm.bind(document, '.variant-item', function (row) {
var nameEl = row.querySelector('.v-name');
var name = nameEl ? String(nameEl.textContent || '').trim() : '';
return [
{ label: '编辑类型', fn: function () {
var b = row.querySelector('.v-edit-btn');
if (b) { b.click(); return; }
tk('这个类型没有编辑键', 'info');
} },

{ label: '查看绑定', fn: function () {
var b = row.querySelector('.bind-slot');
if (b) { b.click(); return; }
tk('这个类型没有绑定键', 'info');
} },
{ label: '复制名称', fn: function () {
if (!name) { tk('这个类型没有名称', 'info'); return; }
cp(name, '名称已复制');
} },
{ sep: true },

{ label: '删除类型', danger: true, fn: function () {
var b = row.querySelector('.v-del-btn') || row.querySelector('.row-btn.danger');
if (b) { b.click(); return; }
tk('这个类型没有删除键', 'info');
} }
];
}, 10);


cm.bind(document, '#bindingsRows tr', function (row) {
if (row.querySelector('td[colspan]')) return [];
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
{ label: '解绑资源', danger: true, fn: function () {
var b = row.querySelector('.row-btn.danger') || row.querySelector('button');
if (b) { b.click(); return; }
tk(code ? ('【' + code + '】当前没有绑定设备') : '这一行没有解绑键', 'info');
} }
];
}, 10);




cm.bind(document, '#statRows tr', function (row) {
if (row.classList.contains('admin-skel') || row.classList.contains('skel')) return [];
if (row.querySelector('td[colspan]')) return [];
var pid = Number(row.getAttribute('data-pid') || 0) || 0;
var cellTitle = row.cells && row.cells[0] ? String(row.cells[0].textContent || '').trim() : '';
function prodOf() {
var list = (window.state && window.state.products) || [];
var i;
if (pid) { for (i = 0; i < list.length; i++) { if (Number(list[i] && list[i].id) === pid) return list[i]; } return null; }
if (!cellTitle) return null;
for (i = 0; i < list.length; i++) { if (String((list[i] && list[i].title) || '').trim() === cellTitle) return list[i]; }
return null;
}
var prod = prodOf();
var rid = pid || (prod ? Number(prod.id) || 0 : 0);
return window.__ctxBuild([
[
{ label: '编辑资源', need: 'products.edit', fn: function () {
var p = prod || prodOf();
if (!p || typeof window.__openEdit !== 'function') { tk('该资源不在当前页', 'info'); return; }
try { window.__openEdit(p); } catch (e0) { tk('该资源不在当前页', 'info'); }
} }
],
[
{ label: '前台预览', fn: function () {
if (!rid) { tk('这行没有资源编号', 'info'); return; }
try { window.open(location.origin + '/shop?pid=' + rid, '_blank', 'noopener,noreferrer'); } catch (e1) { tk('打不开前台页', 'info'); }
} },
{ label: '复制标题', fn: function () {
if (!cellTitle) { tk('这行没有标题', 'info'); return; }
cp(cellTitle, '标题已复制');
} }
]
]);
}, 10);


cm.bind(document, '#statCatRows tr', function (row) {
if (row.classList.contains('admin-skel') || row.classList.contains('skel')) return [];
if (row.querySelector('td[colspan]')) return [];
var catName = row.cells && row.cells[0] ? String(row.cells[0].textContent || '').trim() : '';
return window.__ctxBuild([
[
{ label: '复制名称', fn: function () {
if (!catName) { tk('这行没有名称', 'info'); return; }
cp(catName, '名称已复制');
} }
]
]);
}, 10);


cm.bind(document, '#ctList .ct-row', function (row) {
if (row.classList.contains('ct-skel') || row.classList.contains('skel')) return [];
return window.__ctxBuild([
[
{ label: '复制内容', fn: function () {
var txt = String(row.innerText || row.textContent || '').replace(/\s+/g, ' ').trim();
if (!txt) { tk('这行没有内容', 'info'); return; }
cp(txt, '内容已复制');
} }
]
]);
}, 10);


cm.bind(document, '.upman-row', function (row) {
var cbtn = row.querySelector('.upman-cancel');
if (!cbtn) return [];
return window.__ctxBuild([
[
{ label: '取消上传', fn: function () {
if (cbtn && cbtn.parentNode) { cbtn.click(); return; }
tk('这条上传已经结束', 'info');
} }
]
]);
}, 10);


cm.bind(document, '.file-folder-item', function (row) {
var isFolder = row.classList.contains('is-folder');
var fnameEl = row.querySelector('.fname');
if (isFolder) {
var head = row.querySelector('.fc-row-head') || row;
var addF = head.querySelector('[data-action="add-file-here"]');
var addD = head.querySelector('[data-action="add-folder-here"]');
var delF = head.querySelector('[data-action="del-item"]');
if (!addF && !addD && !delF) return [];
return window.__ctxBuild([
[
{ label: '新增文件', fn: function () {
if (addF) { addF.click(); return; }
tk('这个文件夹没有加文件键', 'info');
} },
{ label: '新增子夹', fn: function () {
if (addD) { addD.click(); return; }
tk('这个文件夹没有加子夹键', 'info');
} }
],
[
{ label: '删除此夹', danger: true, fn: function () {
if (delF) { delF.click(); return; }
tk('这个文件夹没有删除键', 'info');
} }
]
]);
}
var copyB = row.querySelector('[data-action="copy-item"]');
var delB = row.querySelector('[data-action="del-item"]');
if (!copyB && !delB && !fnameEl) return [];
return window.__ctxBuild([
[
{ label: '复制链接', fn: function () {
if (copyB) { copyB.click(); return; }
tk('这个文件没有复制键', 'info');
} },
{ label: '修改名称', fn: function () {
if (!fnameEl) { tk('这个条目没有名称', 'info'); return; }

fnameEl.click();
} }
],
[
{ label: '删除此条', danger: true, fn: function () {
if (delB) { delB.click(); return; }
tk('这个条目没有删除键', 'info');
} }
]
]);
}, 20);
})();


(function () {
function focusDialog(mask) {
var box = mask && mask.querySelector ? mask.querySelector('.modal-box') : null;
if (!box) return;
if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
try {

if (mask.contains(document.activeElement) && document.activeElement !== document.body) return;
} catch (e0) { if (window.__silent) window.__silent(e0); }
try { box.focus({ preventScroll: true }); } catch (e1) { try { box.focus(); } catch (e2) { if (window.__silent) window.__silent(e2); } }
}
function boot() {
try {
if (typeof MutationObserver !== 'function' || !document.body) return;
var mo = new MutationObserver(function (muts) {
for (var i = 0; i < muts.length; i++) {
var t = muts[i].target;
if (!t || !t.classList || !t.classList.contains('modal-mask')) continue;
var isOpen = t.classList.contains('open');
if (isOpen && !t.__a11yOpenFocused) { t.__a11yOpenFocused = true; focusDialog(t); }
else if (!isOpen && t.__a11yOpenFocused) { t.__a11yOpenFocused = false; }
}
});
mo.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
} catch (e) { if (window.__silent) window.__silent(e); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();

(function () {
var LS_TAB = 'wnzyq_admin_tab', LS_MODALS = 'wnzyq_admin_modals';
function ss(k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { if (window.__silent) window.__silent(e); } }
function sr(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
document.addEventListener('click', function (e) {
var t = e.target && e.target.closest ? e.target.closest('.tab[data-tab]') : null;
if (t && t.dataset && t.dataset.tab) ss(LS_TAB, t.dataset.tab);
}, true);
var RESTORE = { extcMask: 1, editMask: 1, logsMask: 1, errMask: 1, vitalsMask: 1, recycleMask: 1, importMask: 1, sysCheckMask: 1, annMask: 1, infoMask: 1, usersMask: 1, resetMask: 1, bindingsMask: 1 };
var ENTRY = { logsMask: '操作日志', errMask: '前端报错', vitalsMask: '性能实测', recycleMask: '回收站点', importMask: '批量导入', sysCheckMask: '系统体检', annMask: '设置公告', infoMask: '设置信息', usersMask: '账号管理', resetMask: '清空数据' };
function openIds() {
var out = [];
var els = document.querySelectorAll('.modal-mask.open, #extcMask.open');
Array.prototype.forEach.call(els, function (m) { if (m.id && RESTORE[m.id]) out.push(m.id); });
return out;
}
var savedIds = []; try { savedIds = JSON.parse(sr(LS_MODALS) || '[]') || []; } catch (eS0) { savedIds = []; }
var curIds = [];
var armed = false;
function tick() {
if (!armed) return;
var now = openIds();
for (var i = curIds.length - 1; i >= 0; i--) { if (now.indexOf(curIds[i]) < 0) curIds.splice(i, 1); }
for (var j = 0; j < now.length; j++) { if (curIds.indexOf(now[j]) < 0) curIds.push(now[j]); }
ss(LS_MODALS, JSON.stringify(curIds));
}
if (window.MutationObserver) { try { new MutationObserver(tick).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true }); } catch (eM) {} }
var __snapNow = function () {
try { if (window.__extSnapshot) window.__extSnapshot(); } catch (e1) {}
try { if (window.__editSnapshot) window.__editSnapshot(); } catch (e2) {}
try { if (window.__bindingsSnapshot) window.__bindingsSnapshot(); } catch (e3) {}
};
window.addEventListener('beforeunload', __snapNow);
window.addEventListener('pagehide', __snapNow);
function clickEntry(text) {
var host = document.getElementById('panel-settings'); if (!host) return false;
var cands = host.querySelectorAll('button, a, .set-entry, [role="button"]');
for (var i = 0; i < cands.length; i++) { if ((cands[i].textContent || '').replace(/\s+/g, '') === text) { cands[i].click(); return true; } }
return false;
}
function restore() {
armed = true;
var tab = sr(LS_TAB);
if (tab && tab !== 'products') { var tb = document.querySelector('.tab[data-tab="' + tab + '"]'); if (tb && tb.getAttribute('aria-selected') !== 'true') { try { tb.click(); } catch (e) {} } }
var ids = savedIds || [];
if (!ids.length) return;
var step = function (i) {
if (i >= ids.length) return;
var id = ids[i];
if (id === 'extcMask') {
try { if (window.__extRestoreState) window.__extRestoreState(); else if (window.__extOpenCollect) window.__extOpenCollect(); } catch (e) {}
step(i + 1); return;
}
if (id === 'editMask') { try { if (window.__editRestore) window.__editRestore(); } catch (e) {} step(i + 1); return; }
if (id === 'bindingsMask') {
try { if (window.__bindingsRestore) window.__bindingsRestore(); } catch (e) {}
step(i + 1); return;
}
var name = ENTRY[id];
if (name) {
var stab = document.querySelector('.tab[data-tab="settings"]');
if (stab && stab.getAttribute('aria-selected') !== 'true') { try { stab.click(); } catch (e) {} }
setTimeout(function () { try { clickEntry(name); } catch (e3) {} step(i + 1); }, i === 0 ? 240 : 140);
return;
}
step(i + 1);
};
setTimeout(function () { step(0); }, 450);
}
function isReloadNav() { try { var n = performance.getEntriesByType && performance.getEntriesByType('navigation'); if (n && n[0] && n[0].type) return n[0].type === 'reload'; } catch (eN) {} return false; }
window.addEventListener('wnzyq:main-shown', function () {
if (!isReloadNav()) {
try { ['wnzyq_admin_modals', 'wnzyq_extc_state', 'wnzyq_edit_state', 'wnzyq_bind_state'].forEach(function (k) { sessionStorage.removeItem(k); }); sessionStorage.removeItem('wnzyq_admin_tab'); } catch (eC) {}
armed = true; tick(); return;
}
setTimeout(restore, 80);
});
setTimeout(function () { if (!armed) { armed = true; tick(); } }, 1800);
})();
