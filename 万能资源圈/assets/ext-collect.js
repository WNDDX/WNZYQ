(function () {
'use strict';
var S = {
platforms: [], goods: [], curPf: 0, tab: 'goods', sel: {},
mask: null, busy: false, hint: '',
q: '', status: '', page: 1, pageSize: (window.LIST_PAGE_SIZE || 20),
pfPage: 1, runsPage: 1,
runs: [], cats: [],
goodsTotal: 0, goodsTrunc: false, goodsLimit: 0,
goodsTotalPages: 1, byPlatform: {}, byId: {},
goodsFail: false, pfFail: false
};
var esc = window.escapeHtml || function (s) {
return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
};
function api(path, opt) {
opt = opt || {};
var o = { method: opt.method || 'GET', credentials: 'same-origin', headers: {} };
if (opt.body != null) {
var body = opt.body;
if (o.method === 'POST' && body && typeof body === 'object' && !body.reqId) {
body.reqId = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
o.headers['Content-Type'] = 'application/json';
o.body = JSON.stringify(body);
}
return fetch('/api/' + path, o)
.then(function (r) { return r.json().catch(function () { return { ok: false, msg: '服务返回异常（HTTP ' + r.status + '），请重试' }; }); })
.catch(function () { return { ok: false, msg: '网络超时或中断，请重试' }; });
}
function toast(m, t) { if (window.showToast) window.showToast(m, t || 'info'); }
function copyToClipboard(t, okMsg) {
t = String(t == null ? '' : t);
var failMsg = '复制失败，请手动复制';
function done(ok) { toast(ok ? okMsg : failMsg, ok ? 'success' : 'error'); }
if (typeof window.__copyText === 'function') {
try { window.__copyText(t).then(done, function () { done(false); }); return; } catch (e0) {}
}
function fb() {
var ok = false;
try {
var ta = document.createElement('textarea');
ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
document.body.appendChild(ta); ta.select(); ok = !!document.execCommand('copy');
document.body.removeChild(ta);
} catch (e) { ok = false; }
done(ok);
}
try {
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(t).then(function () { done(true); }).catch(fb);
} else fb();
} catch (e) { fb(); }
}
function bjShort(v) {
var s = String(v == null ? '' : v); if (!s) return '';
var d = new Date(s.replace(' ', 'T') + 'Z');
if (isNaN(d.getTime())) return s.slice(5, 16);
return window.bjFromMs(d.getTime()).slice(5, 16);
}
function bindSelects(root) {
if (!root) return;
try { if (window.__upgradeSelects) window.__upgradeSelects(root); } catch (e0) {}
Array.prototype.forEach.call(root.querySelectorAll('select'), function (sel) {
try { if (window.__syncSelectDisplay) window.__syncSelectDisplay(sel); } catch (e1) {}
});
}
function empty(title, hint) {
if (window.__adminEmpty) return window.__adminEmpty(title);
return '<div class="extc-empty">' + esc(title) + '</div>';
}
function failBox() {
return '<div class="imp-err">' + esc(window.T ? window.T('netFail') : '网络没连上，稍后再试')
+ ' <button type="button" class="row-btn" data-act="reload" style="margin-left:8px">重试</button></div>';
}
function phSkel(n) {
var cnt = n || 4;
var rows = '';
for (var i = 0; i < cnt; i++) {
var w = i % 3 === 0 ? '58%' : (i % 3 === 1 ? '92%' : '76%');
rows += '<div class="sk-line" style="height:13px;width:' + w + ';margin:9px 0"></div>';
}
return '<div class="extc-loading" aria-busy="true"><div class="skel" aria-hidden="true">' + rows + '</div></div>';
}
function selIds() { return Object.keys(S.sel).filter(function (k) { return S.sel[k]; }).map(Number); }
function goodById(id) {
var k = Number(id) || 0;
var cur = (S.goods || []).filter(function (x) { return Number(x.id) === k; })[0];
return cur || (S.byId && S.byId[k]) || null;
}
function goodsQuery(page) {
return {
op: 'goods.list',
page: Number(page) > 0 ? Number(page) : S.page,
page_size: S.pageSize,
platform_id: Number(S.curPf) || 0,
status: S.status || '',
q: String(S.q || '').trim()
};
}
function totalShown() { return Number(S.goodsTotal || 0) || (S.goods || []).length; }
function nowStr() {
var d = new Date(), p = function (n) { return n < 10 ? '0' + n : '' + n; };
return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function mountRte(host, editorId, initialHtml, minH) {
if (!host) return null;
var srcBar = document.getElementById('detailRteToolbar');
if (!srcBar) {
host.innerHTML = '<div class="rte-editor" id="' + editorId + '" contenteditable="true">' + (initialHtml || '') + '</div>';
return host.querySelector('#' + editorId);
}
var bar = srcBar.cloneNode(true);
bar.removeAttribute('id');
bar.classList.remove('rte-toolbar-large');
bar.classList.add('rte-toolbar');
bar.setAttribute('data-editor', editorId);
Array.prototype.forEach.call(bar.querySelectorAll('[data-editor]'), function (el) { el.setAttribute('data-editor', editorId); });
Array.prototype.forEach.call(bar.querySelectorAll('[data-target]'), function (el) { el.setAttribute('data-target', editorId); });
var ed = document.createElement('div');
ed.className = 'rte-editor';
ed.id = editorId;
ed.contentEditable = 'true';
ed.setAttribute('data-rte-host', '1');
if (minH) ed.style.minHeight = minH;
ed.innerHTML = initialHtml || '';
host.innerHTML = '';
host.appendChild(bar);
host.appendChild(ed);
try { if (window.__bindRteBar) window.__bindRteBar(bar, ed); } catch (eB) { if (window.__silent) window.__silent(eB); }
bindPicker(bar, ed);
return ed;
}
function bindPicker(bar, editor) {
try {
document.querySelectorAll('.cat-picker-panel[data-picker-id^="rtesp-"]').forEach(function (p0) {
if (!p0.__ownPicker || !p0.__ownPicker.isConnected) p0.remove();
});
} catch (eCl) { if (window.__silent) window.__silent(eCl); }
Array.prototype.forEach.call(bar.querySelectorAll('.select-picker'), function (pk, pkIdx) {
var sel = pk.querySelector('select');
if (!sel) {
var nx = pk.nextElementSibling;
if (nx && nx.tagName === 'SELECT') sel = nx;
else if (pk.parentNode) sel = pk.parentNode.querySelector('select');
}
var disp = pk.querySelector('.cat-picker-display');
if (!sel || !disp) return;
var uid = 'rtesp-' + Math.random().toString(36).slice(2, 9) + '-' + pkIdx;
pk.dataset.pickerId = uid;
var panel = pk.querySelector('.cat-picker-panel');
if (!panel) {
panel = document.createElement('div');
panel.className = 'cat-picker-panel';
}
panel.className = 'cat-picker-panel';
panel.dataset.pickerId = uid;
panel.__ownPicker = pk;
panel.removeAttribute('style');
panel.classList.remove('open');
if (panel.parentNode !== document.body) document.body.appendChild(panel);
var txt = disp.querySelector('.cpd-text') || disp;
panel.innerHTML = Array.prototype.map.call(sel.options, function (o) {
var on = String(o.value) === String(sel.value);
return '<div class="cp-item' + (on ? ' selected' : '') + '" role="option" aria-selected="' + (on ? 'true' : 'false') +
'" data-v="' + esc(o.value) + '">' + esc(o.textContent) + '</div>';
}).join('');
var cur = sel.options[sel.selectedIndex] || sel.options[0];
if (cur) txt.textContent = cur.textContent;
var syncFromSel = function () {
var it0 = sel.options[sel.selectedIndex] || sel.options[0] || null;
txt.textContent = it0 ? it0.textContent : '';
txt.classList.toggle('placeholder', !sel.value);
var v0 = String(sel.value == null ? '' : sel.value);
Array.prototype.forEach.call(panel.querySelectorAll('.cp-item'), function (e2) {
var on0 = String(e2.getAttribute('data-v') || '') === v0;
e2.classList.toggle('selected', on0);
if (e2.getAttribute('role') === 'option') e2.setAttribute('aria-selected', on0 ? 'true' : 'false');
});
};
syncFromSel();
var closeSelf = function () {
pk.classList.remove('open');
panel.classList.remove('open');
};
var placeSelf = function () {
if (!pk.classList.contains('open')) return;
if (panel.parentNode !== document.body) document.body.appendChild(panel);
try { if (window.__wnPositionPicker) window.__wnPositionPicker(pk); } catch (eP) { if (window.__silent) window.__silent(eP); }
};
disp.addEventListener('click', function (e) {
e.preventDefault(); e.stopPropagation();
var willOpen = !pk.classList.contains('open');
document.querySelectorAll('.cat-picker.open, .select-picker.open').forEach(function (p2) {
if (p2 === pk) return;
p2.classList.remove('open');
var pn = p2.querySelector('.cat-picker-panel');
if (!pn && p2.dataset && p2.dataset.pickerId) pn = document.querySelector('.cat-picker-panel[data-picker-id="' + p2.dataset.pickerId + '"]');
if (pn) pn.classList.remove('open');
});
if (!willOpen) { closeSelf(); return; }
syncFromSel();
if (panel.parentNode !== document.body) document.body.appendChild(panel);
pk.classList.add('open');
panel.classList.add('open');
panel.__cpUserScrolled = false;
placeSelf();
requestAnimationFrame(function () { requestAnimationFrame(placeSelf); });
setTimeout(placeSelf, 320);
});
panel.addEventListener('click', function (e) {
var it = e.target.closest ? e.target.closest('.cp-item') : null;
if (!it) return;
e.preventDefault(); e.stopPropagation();
sel.value = it.getAttribute('data-v');
closeSelf();
try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e2) {}
syncFromSel();
try { setTimeout(syncFromSel, 0); } catch (eT) {}
try { if (editor) editor.focus({ preventScroll: true }); } catch (e3) {}
});
});
setTimeout(function () {
document.addEventListener('click', function (ev) {
if (ev.target.closest && ev.target.closest('.select-picker')) return;
Array.prototype.forEach.call(bar.querySelectorAll('.select-picker.open'), function (p) {
p.classList.remove('open');
var pn = p.querySelector('.cat-picker-panel');
if (!pn && p.dataset.pickerId) pn = document.querySelector('.cat-picker-panel[data-picker-id="' + p.dataset.pickerId + '"]');
if (pn) pn.classList.remove('open');
});
Array.prototype.forEach.call(document.querySelectorAll('.cat-picker-panel.open'), function (pn) {
if (pn.dataset && pn.dataset.pickerId && pn.dataset.pickerId.indexOf('rtesp-') === 0) pn.classList.remove('open');
});
});
}, 0);
}
function open() {
var __st = window.__maskStash ? window.__maskStash.take('extcMask') : null;
if (__st) { S.mask = __st; window.__maskStash.reopen(__st); return; }
if (S.mask) {
if (S.mask.parentNode && S.mask.classList && S.mask.classList.contains('open')) {
try { if (window.__layer) window.__layer.scan(); } catch (eL0) { if (window.__silent) window.__silent(eL0); }
try { if (window.__raiseMask) window.__raiseMask(S.mask); } catch (eR0) { if (window.__silent) window.__silent(eR0); }
return;
}
S.mask = null;
}
S.cats = (window.state && window.state.categories) || [];
var m = document.createElement('div');
m.className = 'modal-mask'; m.id = 'extcMask';
m.setAttribute('data-stash-node', '1');
m.innerHTML = '<div class="modal-box extc-box" role="dialog" aria-modal="true">' +
'<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">资源采集</h2>' +
'<div class="extc-bar">' +
'<select id="extcPf" class="extc-sel-input"></select>' +
'<button type="button" class="btn-blue btn-inline" id="extcOpenPf" title="打开该平台">打开平台</button>' +
'<button type="button" class="btn-blue btn-inline" id="extcRun" title="按商城地址抓一批">采集</button>' +
'<button type="button" class="btn-blue btn-inline" id="extcPaste" title="粘一条链接，或粘整页内容">粘贴</button>' +
'<span class="extc-hint" id="extcHint"></span>' +
'</div>' +
'<div class="extc-tabs">' +
'<button type="button" class="extc-tab on" data-tab="goods">采集到的资源 <i id="extcNGoods">0</i></button>' +
'<button type="button" class="extc-tab" data-tab="pf">平台台账 <i id="extcNPf">0</i></button>' +
'<button type="button" class="extc-tab" data-tab="runs">采集记录 <i id="extcNRuns2">0</i></button>' +
'<button type="button" class="row-btn extc-addpf" id="extcCronHelp" title="采集情况：今天采没采、上次采到几条">采集说明</button>' +
'<button type="button" class="row-btn extc-addpf" id="extcAddPf" title="添加一个平台档案">添加平台</button>' +
'</div>' +
'<div class="batch-bar extc-batch" id="extcBatch"></div>' +
'<div class="extc-body" id="extcBody">' + phSkel(6) + '</div>' +
'</div>';
document.body.appendChild(m);
S.mask = m;
requestAnimationFrame(function () { m.classList.add('open'); });
bindSelects(m);
(function () {
try {
var __tabIco = { goods: 'list', pf: 'gear', runs: 'cal' };
Array.prototype.forEach.call(m.querySelectorAll('.extc-tab'), function (b) {
if (b.querySelector('svg')) return;
var ic = __tabIco[b.getAttribute('data-tab')] || '';
if (ic && window.__btnIcon) b.insertAdjacentHTML('afterbegin', window.__btnIcon(ic));
});
} catch (eTI) { if (window.__silent) window.__silent(eTI); }
})();
try { if (window.__autoDecorate) window.__autoDecorate(m); } catch (eAD) { if (window.__silent) window.__silent(eAD); }
if (window.syncBodyLock) window.syncBodyLock();
m.addEventListener('click', function (e) {
if (e.target === m || (e.target.closest && e.target.closest('[data-x]'))) {
var __drop = !!(e.target.closest && e.target.closest('[data-x]')) && !window.__draftKeep;
if (window.__maskStash) { window.__maskStash.closeOrStash(m, __drop, '采集面板'); S.mask = null; }
else close();
}
});
m.addEventListener('keydown', function (e) {
if (e.key !== 'Escape') return;
e.preventDefault(); e.stopPropagation();
if (window.__maskStash) { window.__maskStash.closeOrStash(m, false, '采集面板'); S.mask = null; }
}, true);
m.querySelector('#extcPf').addEventListener('change', function () {
S.curPf = Number(this.value) || 0;
S.sel = {}; S.page = 1; S.pfPage = 1; S.runsPage = 1;
loadGoods();
});
m.querySelector('#extcOpenPf').addEventListener('click', openPlatform);
m.querySelector('#extcRun').addEventListener('click', runCollect);
m.querySelector('#extcPaste').addEventListener('click', pasteForm);
m.querySelector('#extcAddPf').addEventListener('click', function () { platformForm(null); });
m.querySelector('#extcCronHelp').addEventListener('click', function () { if (window.openCronHelp) window.openCronHelp(); });
Array.prototype.forEach.call(m.querySelectorAll('.extc-tab'), function (b) {
b.addEventListener('click', function () {
S.tab = b.getAttribute('data-tab');
Array.prototype.forEach.call(m.querySelectorAll('.extc-tab'), function (x) { x.classList.toggle('on', x === b); });
render();
});
});
m.querySelector('#extcBody').addEventListener('click', onBodyClick);
m.querySelector('#extcBatch').addEventListener('click', onBodyClick);
m.querySelector('#extcBody').addEventListener('input', onBodyInput);
m.querySelector('#extcBody').addEventListener('change', onBodyInput);
loadAll();
}
function close() {
if (!S.mask) return;
var m = S.mask;
m.classList.remove('open');
S.mask = null;
setTimeout(function () { m.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
}
function applyGoods(r) {
if (!r || !r.ok) return;
S.goods = r.goods || [];
S.goodsTotal = Number(r.total || 0) || S.goods.length;
S.goodsPage = Number(r.page || S.page) || 1;
S.page = S.goodsPage;
S.goodsTotalPages = Number(r.totalPages || 0) || Math.max(1, Math.ceil(S.goodsTotal / (S.pageSize || 20)));
S.goodsTrunc = !!r.truncated;
S.goodsLimit = Number(r.limit || 0) || 0;
if (r.byPlatform && typeof r.byPlatform === 'object') S.byPlatform = r.byPlatform;
(S.goods || []).forEach(function (g) { if (g && g.id != null) S.byId[g.id] = g; });
}
function loadAll() {
return Promise.all([
api('admin/external').catch(function () { return { ok: false }; }),
api('admin/external', { method: 'POST', body: goodsQuery() }).catch(function () { return { ok: false }; })
]).then(function (r) {
var okPf = !!(r[0] && r[0].ok), okGoods = !!(r[1] && r[1].ok);
S.pfFail = !okPf; S.goodsFail = !okGoods;
if (okPf) {
S.platforms = r[0].platforms || [];
S.me = r[0].me || null;
if (!S.platforms.length) S.hint = '请点击右上角【+ 添加平台】，填写平台名称与商城地址';
else if (S.curPf && !S.platforms.some(function (p) { return Number(p.id) === Number(S.curPf); })) S.curPf = 0;
}
if (okGoods) applyGoods(r[1]);
paint();
});
}
function loadGoods() {
return api('admin/external', { method: 'POST', body: goodsQuery() }).then(function (r) {
S.goodsFail = !(r && r.ok);
applyGoods(r);
paint();
});
}
function paint() {
if (window.__softRefresh && S.mask) window.__softRefresh(S.mask, render);
else render();
}
function filtered() { return S.goods || []; }
function render() {
if (!S.mask) return;
var m = S.mask;
var pfSel = m.querySelector('#extcPf');
if (pfSel) {
pfSel.innerHTML = '<option value="0">全部平台</option>' + S.platforms.map(function (p) {
return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
}).join('');
pfSel.value = String(S.curPf);
}
var __setTab = function (tab, label, n) {
var btn = m.querySelector('.extc-tab[data-tab="' + tab + '"]');
if (!btn) return;
var i = btn.querySelector('i');
if (i) { i.textContent = n; return; }
var lab = btn.querySelector('.btn-lab');
if (lab) lab.textContent = label + ' ' + n;
else btn.textContent = label + ' ' + n;
};
__setTab('goods', '采集到的资源', totalShown());
__setTab('pf', '平台台账', S.platforms.length);
__setTab('runs', '采集记录', S.runs.length);
var nR = m.querySelector('#extcNRuns'); if (nR) nR.textContent = S.runs.length;
var hint = m.querySelector('#extcHint');
if (hint) { hint.textContent = S.hint || ''; hint.title = S.hint || ''; }
var body = m.querySelector('#extcBody');
if (S.tab === 'goods') body.innerHTML = renderGoods();
else if (S.tab === 'runs') body.innerHTML = renderRuns();
else body.innerHTML = renderPlatforms();
(function bindLazyThumbs() {
var imgs = [].slice.call(document.querySelectorAll('#extcBody .extc-thumb img[data-src]'));
if (!imgs.length) return;
if (!('IntersectionObserver' in window)) {
imgs.forEach(function (i) { i.src = i.getAttribute('data-src'); i.removeAttribute('data-src'); });
return;
}
if (window.__extcThumbIO) { try { window.__extcThumbIO.disconnect(); } catch (eIO) {} }
window.__extcThumbIO = new IntersectionObserver(function (entries) {
entries.forEach(function (en) {
if (!en.isIntersecting) return;
var i = en.target;
var u = i.getAttribute('data-src');
if (u) { i.src = u; i.removeAttribute('data-src'); }
try { window.__extcThumbIO.unobserve(i); } catch (eU) {}
});
}, { root: null, rootMargin: '200px 0px', threshold: 0.01 });
imgs.forEach(function (i) { window.__extcThumbIO.observe(i); });
})();
bindSelects(body);
bindSelects(m);
var _rp = body.querySelector('#extcRunsPager');
if (_rp && window.buildUniPager) {
window.buildUniPager(_rp, {
page: S.runsPage, totalPages: Math.max(1, Math.ceil(S.runs.length / (window.LIST_PAGE_SIZE || 20))), total: S.runs.length, unit: '条',
onPage: function (p3) { S.runsPage = p3; render(); }
});
}
var _pp = body.querySelector('#extcPfPager');
if (_pp && window.buildUniPager) {
window.buildUniPager(_pp, {
page: S.pfPage, totalPages: Math.max(1, Math.ceil(S.platforms.length / (window.LIST_PAGE_SIZE || 20))), total: S.platforms.length, unit: '个',
onPage: function (p4) { S.pfPage = p4; render(); }
});
}
var pagerEl = body.querySelector('#extcPager');
if (pagerEl && window.buildUniPager) {
var _t = totalShown();
var _tp = Number(S.goodsTotalPages || 0) || Math.max(1, Math.ceil(_t / S.pageSize));
window.buildUniPager(pagerEl, {
page: S.page, totalPages: _tp, total: _t, unit: '个',
onPage: function (p2) { S.page = p2; loadGoods(); }
});
}
updateBatch();
}
function updateBatch() {
if (!S.mask) return;
var bar = S.mask.querySelector('#extcBatch');
if (!bar) return;
var n = selIds().length;
bar.innerHTML = '已选 <span class="batch-count">' + n + '</span> 个' +
'<div class="batch-group">' +
'<button type="button" class="batch-btn" data-act="batchuse">上架选中</button>' +
'<button type="button" class="batch-btn" data-act="selpage">选中本页</button>' +
'<button type="button" class="batch-btn danger" data-act="delbatch">批量删除</button>' +
'<button type="button" class="batch-btn" data-act="delunused">删未上架</button>' +
'<button type="button" class="batch-btn" data-act="selnone">取消选中</button>' +
'</div>';
try {
var __bIco = { batchuse: 'up', selpage: 'check', delbatch: 'del', delunused: 'close', selnone: 'close' };
Array.prototype.forEach.call(bar.querySelectorAll('.batch-btn'), function (b) {
if (b.querySelector('.btn-ico')) return;
var act = b.getAttribute('data-act') || '';
if (window.__decorateBtn && __bIco[act]) window.__decorateBtn(b, __bIco[act]);
});
} catch (eI) {}
if (window.__setBatchBar) window.__setBatchBar(bar, n > 0);
else bar.classList.toggle('show', n > 0);
try { if (window.__btnFit) window.__btnFit(); } catch (eF) {}
}
function refreshSelUI() {
if (!S.mask) return;
var n = selIds().length;
var cnt = S.mask.querySelector('.extc-cnt');
if (cnt) cnt.innerHTML = totalShown() + ' 个' + (n ? '，已选 <b>' + n + '</b>' : '');
updateBatch();
}
function renderGoods() {
var list = filtered();
var n = selIds().length;
var cur = S.platforms.filter(function (p) { return Number(p.id) === Number(S.curPf); })[0];
var pfNote = cur && cur.note
? '<div class="extc-pfnote">'
+ '<div class="extc-pfnote-hd">'
+ '<b>' + esc(cur.name) + ' 的说明</b>'
+ '<button type="button" class="extc-note-fold" aria-expanded="false" aria-label="展开或收起" title="展开或收起">'
+ '<svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>'
+ '</button>'
+ '</div>'
+ '<div class="extc-pfnote-b">' + cur.note + '</div>'
+ '</div>'
: '';
var head = '<div class="extc-tools">' +
'<input id="extcQ" class="input extc-search" type="text" data-wn-search autocomplete="off" placeholder="搜索标题、平台或链接" value="' + esc(S.q) + '">' +
'<select id="extcSt" class="extc-sel-input">' +
'<option value="">全部状态</option>' +
'<option value="new"' + (S.status === 'new' ? ' selected' : '') + '>未上架</option>' +
'<option value="used"' + (S.status === 'used' ? ' selected' : '') + '>已上架</option>' +
'</select>' +
'<span class="extc-cnt">' + totalShown() + ' 个' + (n ? '，已选 <b>' + n + '</b>' : '') + '</span>' +
'</div>';
var truncNote = S.goodsTrunc
? '<div class="extc-trunc">数据较多，仅显示最近 ' + (S.goodsLimit || S.goods.length) + ' 条（共 ' + (S.goodsTotal || S.goods.length) + ' 条）</div>'
: '';
var hasFilter = !!(String(S.q || '').trim() || S.status || Number(S.curPf) || 0);
if (!list.length) {
if (S.goodsFail) return failBox();
if (!hasFilter) return empty('该列表暂无采集到的资源', '选一个平台点【采集】一次抓一批；抓不到的点【粘贴】，粘链接或整页内容一条条加');
return pfNote + head + truncNote + empty('暂无符合条件的资源', '请更换平台、清空关键词，或将状态切回【全部】后重试');
}
var slice = list;
var cards = slice.map(function (g) {
var on = !!S.sel[g.id];
var used = g.status === 'used';
return '<div class="extc-card' + (on ? ' on' : '') + (used ? ' is-used' : '') + '" data-id="' + g.id + '">' +
'<div class="extc-thumb" data-act="pick">' +
(g.cover ? '<img data-src="' + esc(window.__imgSrcProxy ? window.__imgSrcProxy(g.cover) : g.cover) + '" alt="' + esc(g.title || '资源封面') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'noimg\');this.remove()">' : '<span class="extc-noimg">无图</span>') +
(used ? '<span class="extc-used">已上架</span>' : '') +
'<span class="extc-ck">' + (on ? '✓' : '') + '</span>' +
'</div>' +
'<div class="extc-t" title="' + esc(g.title) + '">' + esc(g.title) + '</div>' +
(Number(g.missing || 0) >= 1
? '<div class="extc-gone" title="' + esc('⚠ 源站已下架/失效' + (Number(g.auto_hidden) ? '（本店已自动隐藏）' : '')) + '">⚠ 源站已下架/失效' + (Number(g.auto_hidden) ? '（本店已自动隐藏）' : '') + '</div>'
: '') +
'<div class="extc-m" title="' + esc(g.platform || '未归平台') + '">' + esc(g.platform || '未归平台') + '</div>' +
'<div class="extc-ops">' +
(used ? '' : '<button type="button" class="row-btn primary" data-act="use">上架</button>') +
'<button type="button" class="row-btn" data-act="edit">编辑</button>' +
'<button type="button" class="row-btn" data-act="see">查看</button>' +
'<button type="button" class="row-btn danger" data-act="del">删除</button>' +
'</div></div>';
}).join('');
var pager = '<div class="uni-pager" id="extcPager"></div>';
return pfNote + head + truncNote + '<div class="extc-grid">' + cards + '</div>' + pager;
}
function reasonOf(msg) {
var m = String(msg || '');
if (/登录|登入|未登录|密码|账号/.test(m)) return { k: 'login', t: '需要登录', tip: '点【打开】登录一次再采' };
if (/404|不存在|下架|已删除|失效|找不到/.test(m)) return { k: 'dead', t: '地址失效', tip: '去【平台台账 → 编辑】换商城地址' };
if (/频率|频繁|限流|too many|429|稍后/.test(m)) return { k: 'limit', t: '被限流', tip: '过半小时再采一次' };
if (/超时|timeout|网络|fetch|EOF/.test(m)) return { k: 'net', t: '网络异常', tip: '请稍后重试' };
return { k: 'other', t: '没采到', tip: '点此行【打开】查看源站页面状态' };
}
window.__extcReason = reasonOf;
function renderRuns() {
if (!S.runs.length) {
return empty('该列表暂无采集记录', '点上面的【采集】，或者等每天自动采过之后，这里会记下每次的时间和结果');
}
var st = window.__slicePage(S.runs, S.runsPage, window.LIST_PAGE_SIZE || 20);
S.runsPage = st.page;
return '<div class="extc-runs">' + st.items.map(function (r) {
return '<div class="log-row">' +
'<span class="log-t">' + esc(String(r.at || '')) + '</span>' +
'<span class="log-w" title="' + esc(r.name || '') + '">' + esc(r.name || '') + '</span>' +
'<span class="log-a ' + (r.ok ? 'is-ok' : 'is-bad') + '">' + (r.ok ? '成功' : (reasonOf(r.msg).t)) + '</span>' +
'<span class="log-g" title="' + esc(r.msg || '') + '">' + esc(r.ok ? (r.msg || '') : reasonOf(r.msg).tip) + '</span>' +
'</div>';
}).join('') + '</div>' + window.pagerBox('extcRunsPager');
}
function renderPlatforms() {
if (!S.platforms.length) {
if (S.pfFail) return failBox();
return empty('该列表暂无平台', '点右上【+ 添加平台】，填写平台名称与商城地址（源站查看资源列表的页面）');
}
var stp = window.__slicePage(S.platforms, S.pfPage, window.LIST_PAGE_SIZE || 20);
S.pfPage = stp.page;
var rows = stp.items.map(function (p) {
var _bp = S.byPlatform || {};
var cnt = (_bp[String(p.id)] != null) ? Number(_bp[String(p.id)]) : S.goods.filter(function (g) { return Number(g.platform_id) === Number(p.id); }).length;
var last = S.runs.filter(function (x) { return Number(x.pid) === Number(p.id); })[0];
var meta = [];
var metaT = [];
if (Number(p.auto_collect) === 1) { meta.push('<i class="extc-auto">每天自动</i>'); metaT.push('每天自动'); }
if (p.last_auto_at) { meta.push('<span>上次自动：' + esc(bjShort(p.last_auto_at)) + '</span>'); metaT.push('上次自动：' + bjShort(p.last_auto_at)); }
if (last) {
var _rs = last.ok ? null : reasonOf(last.msg);
metaT.push('上次手动：' + String(last.at).slice(5, 16) + (_rs ? '，' + _rs.t + '（' + _rs.tip + '）' : '，' + String(last.msg || '').slice(0, 46)));
meta.push('<span class="' + (last.ok ? 'is-ok' : 'is-bad') + '">上次手动：' + esc(String(last.at).slice(5, 16))
+ (_rs ? '，' + _rs.t + '（' + _rs.tip + '）' : '，' + esc(String(last.msg || '').slice(0, 46))) + '</span>');
}
return '<div class="extc-prow" data-pid="' + p.id + '">' +
'<div class="extc-pmain"><b title="' + esc(p.name) + '">' + esc(p.name) + ' <i class="extc-cnt">' + cnt + ' 个资源</i></b>' +
'<span class="extc-plink">' + esc(p.mall_url || '（未填写商城地址，无法采集）') + '</span>' +
(meta.length ? '<span class="extc-pmeta" title="' + esc(metaT.join(' ')) + '">' + meta.join('') + '</span>' : '') +
'</div>' +
'<div class="extc-pops">' +
'<button type="button" class="row-btn" data-act="runpf">采集</button>' +
'<button type="button" class="row-btn" data-act="gopf">打开</button>' +
'<button type="button" class="row-btn" data-act="editpf">编辑</button>' +
'<button type="button" class="row-btn danger" data-act="delpf">删除</button>' +
'</div></div>';
}).join('');
return '<div class="extc-plist">' + rows + '</div>' + window.pagerBox('extcPfPager');
}
function onBodyClick(e) {
var b = e.target.closest ? e.target.closest('[data-act]') : null;
if (!b) return;
var act = b.getAttribute('data-act');
if (act === 'reload') { S.goodsFail = false; S.pfFail = false; loadAll(); return; }
var card = b.closest('.extc-card');
var id = card ? Number(card.getAttribute('data-id')) : 0;
if (act === 'pick') {
S.sel[id] = !S.sel[id];
var on = !!S.sel[id];
if (card) {
card.classList.toggle('on', on);
var ck = card.querySelector('.extc-ck');
if (ck) ck.textContent = on ? '✓' : '';
}
refreshSelUI();
return;
}
if (act === 'selpage') {
(S.goods || []).forEach(function (g) { S.sel[g.id] = true; });
render(); return;
}
if (act === 'selnone') { S.sel = {}; render(); return; }
if (act === 'prev') { S.page = Math.max(1, S.page - 1); loadGoods(); return; }
if (act === 'next') { S.page = S.page + 1; loadGoods(); return; }
if (act === 'use') { useGoods(id); return; }
if (act === 'batchuse') { useBatch(selIds()); return; }
if (act === 'edit') { editForm(id); return; }
if (act === 'see') { seeForm(id); return; }
if (act === 'del') {
if (!window.showConfirm) { toast(window.T('needRefresh'), 'error'); return; }
window.showConfirm('删除资源', '删除后不影响源站', function (done) {
done();
api('admin/external', { method: 'POST', body: { op: 'goods.del', id: id } }).then(function (r) {
if (r && r.ok) { delete S.sel[id]; loadGoods(); }
else toast((r && r.msg) || '未成功删除，请重试', 'error');
});
});
return;
}
if (act === 'delbatch') {
var ids = selIds();
if (!ids.length) { toast('先勾选要删的资源', 'info'); return; }
if (!window.showConfirm) { toast(window.T('needRefresh'), 'error'); return; }
window.showConfirm('批量删除', '共 ' + ids.length + ' 条，删除后不影响源站', function (done) {
done();
Promise.all(ids.map(function (x) { return api('admin/external', { method: 'POST', body: { op: 'goods.del', id: x } }); })).then(function (reses) {
var savedSel = S.sel;
var okIds = ids.filter(function (x, i) { return reses[i] && reses[i].ok; });
var failN = ids.length - okIds.length;
S.sel = {};
Object.keys(savedSel || {}).forEach(function (k) { if (savedSel[k] && okIds.indexOf(Number(k)) < 0) S.sel[k] = true; });
if (!failN) {
loadGoods(); toast('已删除 ' + ids.length + ' 条', 'success');
} else if (okIds.length) {
loadGoods(); toast('已删除 ' + okIds.length + ' 条，' + failN + ' 条未删除', 'error');
} else {
render(); toast('未删除任何条目', 'error');
}
}).catch(function () {
render(); toast(window.T('netFail'), 'error');
});
});
return;
}
if (act === 'delunused') {
api('admin/external', { method: 'POST', body: { op: 'goods.list' } }).then(function (all0) {
var all = (all0 && all0.ok && all0.goods) || [];
var unused = all.filter(function (g) { return g.status !== 'used'; });
if (!unused.length) { toast('没有可删的未上架记录', 'info'); return; }
if (!window.showConfirm) { toast(window.T('needRefresh'), 'error'); return; }
window.showConfirm('删未上架',
'将删除 ' + unused.length + ' 条【还没上架】的采集记录。已上架的 ' + (all.length - unused.length) + ' 条不会动，源站也不受影响。',
function (done) {
done();
var uids = unused.map(function (g) { return Number(g.id); });
Promise.all(uids.map(function (x) { return api('admin/external', { method: 'POST', body: { op: 'goods.del', id: x } }); }))
.then(function () {
S.sel = {};
loadGoods();
toast('已删 ' + uids.length + ' 条未上架记录', 'success');
});
});
}).catch(function () { toast(window.T('netFail'), 'error'); });
return;
}
if (act === 'gopf' || act === 'runpf' || act === 'editpf' || act === 'delpf') {
var row = b.closest('.extc-prow');
var pid = Number(row.getAttribute('data-pid'));
var p = S.platforms.filter(function (x) { return Number(x.id) === pid; })[0];
if (!p) return;
if (act === 'gopf') {
var u = p.login_url || p.mall_url;
if (!u) { toast('该平台尚未填写地址', 'error'); return; }
window.open(u, '_blank', 'noopener');
} else if (act === 'runpf') {
S.curPf = pid; S.page = 1;
var sel = S.mask.querySelector('#extcPf'); if (sel) sel.value = String(pid);
runCollect();
} else if (act === 'editpf') {
platformForm(p);
} else {
if (!window.showConfirm) { toast(window.T('needRefresh'), 'error'); return; }
window.showConfirm('删除平台', '资源转为未归平台，不会丢', function (done) {
done();
api('admin/external', { method: 'POST', body: { op: 'platform.del', id: p.id } }).then(function (r) {
if (r && r.ok) {
S.platforms = S.platforms.filter(function (x) { return Number(x.id) !== Number(p.id); });
if (Number(S.curPf) === Number(p.id)) S.curPf = 0;
loadGoods(); toast('已删除', 'success');
} else toast((r && r.msg) || '未成功删除，请重试', 'error');
}).catch(function () {
toast(window.T('netFail'), 'error');
});
});
}
return;
}
if (act === 'retry') {
var run = S.runs[Number(b.getAttribute('data-i'))];
if (run && run.pid) {
S.curPf = Number(run.pid); S.page = 1;
var sel2 = S.mask.querySelector('#extcPf'); if (sel2) sel2.value = String(run.pid);
runCollect();
}
return;
}
if (act === 'seeRun') {
S.tab = 'goods';
Array.prototype.forEach.call(S.mask.querySelectorAll('.extc-tab'), function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === 'goods'); });
render(); return;
}
}
var __extcQTimer = 0;
function onBodyInput(e) {
var t = e.target;
if (!t || !t.id) return;
if (t.id === 'extcQ') {
S.q = t.value; S.page = 1;
var caret = t.value.length;
if (__extcQTimer) clearTimeout(__extcQTimer);
__extcQTimer = setTimeout(function () {
__extcQTimer = 0;
loadGoods().then(function () { restoreFocus('extcQ', caret); });
}, 250);
}
if (t.id === 'extcSt') { S.status = t.value; S.page = 1; loadGoods(); }
}
function restoreFocus(id, caret) {
setTimeout(function () {
var el = S.mask && S.mask.querySelector('#' + id);
if (!el) return;
el.focus();
try { el.setSelectionRange(caret, caret); } catch (e) {}
}, 0);
}
function runCollect() {
if (S.busy) return;
if (!S.curPf) return collectAll();
var p = S.platforms.filter(function (x) { return Number(x.id) === Number(S.curPf); })[0];
if (!p) { toast('先在左上选一个平台', 'error'); return; }
if (!p.mall_url) { toast('请先填平台地址', 'error'); return; }
S.busy = true; S.hint = '正在采集（0 秒 / 最多 20 秒）'; render();
var __t0 = Date.now();
var __tick = setInterval(function () {
if (!S.busy) { clearInterval(__tick); return; }
S.hint = '正在采集（' + Math.round((Date.now() - __t0) / 1000) + ' 秒 / 最多 20 秒）';
var h = S.mask && S.mask.querySelector('#extcHint');
if (h) h.textContent = S.hint;
}, 1000);
var btn = S.mask && S.mask.querySelector('#extcRun');
if (btn) { if (window.__btnBusy) window.__btnBusy(btn); }
api('admin/external', { method: 'POST', body: { op: 'collect', platform_id: p.id } }).then(function (r) {
S.busy = false; clearInterval(__tick);
if (btn) { if (window.__btnIdle) window.__btnIdle(btn); }
if (r && r.ok) {
if (!Number(r.found) && r.msg) {
S.hint = String(r.msg)
+ (r.pool_cleaned ? '，清出 ' + r.pool_cleaned + ' 条' : '')
+ (r.auto_hidden ? '，自动隐藏 ' + r.auto_hidden + ' 条' : '');
} else {
S.hint = '抓到 ' + r.found + ' 条，新入库 ' + r.added + ' 条' + (r.dup ? '，已有 ' + r.dup + ' 条' : '')
+ (r.via === 'api' ? '（走商城接口，标题/封面/描述/详情/下单链接都拿到了）' : '（走页面解析）')
+ (r.fixed_addr ? '（地址已自动换成 ' + r.fixed_addr + '）' : '')
+ (r.pool_cleaned ? '，清出 ' + r.pool_cleaned + ' 条' : '')
+ (r.auto_hidden ? '，自动隐藏 ' + r.auto_hidden + ' 条' : '');
}
S.runs.unshift({ at: nowStr(), pid: p.id, name: p.name, ok: true, msg: S.hint + (r.samples && r.samples.length ? '（例：' + r.samples.slice(0, 2).join('、') + '）' : '') });
if (r.fixed_addr) p.mall_url = r.fixed_addr;
var __cwarn = String((r && r.warn) || '').trim();
if (__cwarn) toast('采集完成：新入库 ' + r.added + ' 条（' + __cwarn + '）', 'info');
else toast('采集完成：新入库 ' + r.added + ' 条', 'success');
loadGoods();
} else {
S.hint = (r && r.msg) || '采集失败';
S.runs.unshift({ at: nowStr(), pid: p.id, name: p.name, ok: false, msg: S.hint + (r && r.tip ? '｜' + r.tip : '') });
toast(S.hint, 'error');
render();
}
});
}
function collectAll() {
var list = S.platforms.filter(function (x) { return String(x.mall_url || '').trim(); });
if (!list.length) { toast('请先添加平台', 'error'); return; }
S.busy = true;
var btn = S.mask && S.mask.querySelector('#extcRun');
if (btn) { if (window.__btnBusy) window.__btnBusy(btn); }
var i = 0, added = 0, fails = [];
var step = function () {
if (i >= list.length) {
S.busy = false;
if (btn) { if (window.__btnIdle) window.__btnIdle(btn); }
S.hint = '全部采完：新增 ' + added + ' 条' + (fails.length ? '，' + fails.length + ' 个平台没采到' : '');
var h0 = S.mask && S.mask.querySelector('#extcHint'); if (h0) h0.textContent = S.hint;
toast(S.hint, fails.length ? 'error' : 'success');
loadGoods();
return;
}
var p = list[i]; i++;
S.hint = '正在采集【' + p.name + '】（' + i + '/' + list.length + '）';
var h = S.mask && S.mask.querySelector('#extcHint'); if (h) h.textContent = S.hint;
api('admin/external', { method: 'POST', body: { op: 'collect', platform_id: p.id } }).then(function (r) {
if (r && r.ok) {
added += (r.added || 0);
S.runs.unshift({ at: nowStr(), pid: p.id, name: p.name, ok: true, msg: '新增 ' + (r.added || 0) + ' 条' + (r.found ? '，抓到 ' + r.found + ' 条' : '') });
} else {
fails.push(p.name);
S.runs.unshift({ at: nowStr(), pid: p.id, name: p.name, ok: false, msg: (r && r.msg) || '采集失败' });
}
setTimeout(step, 250);
}).catch(function () {
fails.push(p.name);
S.runs.unshift({ at: nowStr(), pid: p.id, name: p.name, ok: false, msg: '网络没连上' });
setTimeout(step, 250);
});
};
step();
}
function openPlatform() {
var p = S.platforms.filter(function (x) { return Number(x.id) === Number(S.curPf); })[0];
if (!p) { toast('请先选择平台', 'error'); return; }
var u = p.login_url || p.mall_url;
if (!u) { toast('该平台尚未填写地址', 'error'); return; }
window.open(u, '_blank', 'noopener');
}
function goEdit(g, detailHtml) {
var buy = String(g.buy_url || g.src_url || '').trim();
var html = String(detailHtml || g.detail_html || '');
var buyLine = '';
if (buy) {
var already = html.indexOf(buy) >= 0;
if (!already) buyLine = '<p><a href="' + buy + '" target="_blank" rel="noopener">' + buy + '</a></p>';
}
var _ex = {};
try { _ex = JSON.parse(g.extra || '{}') || {}; } catch (e0) { _ex = {}; }
var _rawBlock = '';
if (_ex.raw && String(_ex.raw).length > 20 && html.indexOf(String(_ex.raw).slice(0, 20)) < 0) {
_rawBlock = '<h3>套餐资料</h3><p>' + String(_ex.raw).slice(0, 1500).replace(/</g, '&lt;') + '</p>';
}
var payload = {
title: g.title || '',
desc: (g.descr || _ex.raw || '').slice(0, 1000),
detail: html + _rawBlock + buyLine,
img: g.cover || '',
coverImages: g.cover ? [g.cover] : [],
price: _ex.price ? String(_ex.price) : '',
sort: 0,
is_online: 1
};
if (typeof window.__openEdit !== 'function') { toast('请刷新后台再试', 'error'); return; }
try { window.__openEdit(payload); } catch (eOE) { toast('打不开新增资源：' + (eOE && eOE.message || '未知错误'), 'error'); return; }
window.__extReturnAfterEdit = true;
setTimeout(function () {
var em = document.getElementById('editMask');
if (em && em.classList.contains('open')) toast('补上分类和价格即可', 'info');
else toast('再点一次试试', 'error');
}, 260);
window.__extPendingGoods = Number(g.id) || 0;
}
function useGoods(id) {
var g = goodById(id);
if (!g) return;
if (g.detail_html) { goEdit(g, g.detail_html); return; }
if (!g.src_url) { goEdit(g, ''); return; }
toast('正在抓这条的详情长图', 'info');
api('admin/external', { method: 'POST', body: { op: 'find.one', url: g.src_url } }).then(function (r) {
var html = '';
if (r && r.ok && r.media && r.media.length) {
html = r.media.filter(function (u) { return u !== g.cover; }).slice(0, 20)
.map(function (u) { return '<p><img src="' + u + '"></p>'; }).join('');
var upd = { op: 'goods.update', id: g.id, detail_html: html };
if (!g.descr && r.desc) { upd.descr = r.desc; g.descr = r.desc; }
if (!g.buy_url && r.buy_url) { upd.buy_url = r.buy_url; g.buy_url = r.buy_url; }
api('admin/external', { method: 'POST', body: upd });
g.detail_html = html;
}
goEdit(g, html);
});
}
function useBatch(ids) {
ids = (ids || []).filter(Boolean);
if (!ids.length) { toast('请先选择资源', 'error'); return; }
var todo = ids.filter(function (x) { var g0 = goodById(Number(x)); return !!g0 && g0.status !== 'used'; });
if (!todo.length) { toast('所选均已上架', 'info'); return; }
if (todo.length > 1) toast('批量会逐条打开', 'info');
var g = goodById(Number(todo[0]));
if (g) useGoods(Number(g.id));
}
function pasteForm() {
var pid = Number(S.curPf) || (S.platforms[0] ? Number(S.platforms[0].id) : 0);
var pfOpts = '<option value="0">（不归平台）</option>' + S.platforms.map(function (p) {
return '<option value="' + p.id + '"' + (Number(p.id) === pid ? ' selected' : '') + '>' + esc(p.name) + '</option>';
}).join('');
var m = mkModal('extcPasteMask', '粘贴添加资源', '',
'<div class="extc-subtabs">' +
'<button type="button" class="extc-subtab on" data-ptab="link">粘资源链接</button>' +
'<button type="button" class="extc-subtab" data-ptab="rich">粘整页内容</button>' +
'</div>' +
'<label>归到哪个平台</label><select class="input" id="paPf">' + pfOpts + '</select>' +
'<div id="paLinkBox">' +
'<label>资源页地址（浏览器地址栏那条）</label>' +
'<input class="input" id="paUrl" placeholder="https://">' +
'<div class="extc-formhint">抓不到就粘贴整页内容</div>' +
'</div>' +
'<div id="paRichBox" style="display:none">' +
'<label>粘到这里</label>' +
'<textarea class="input extc-pastearea" id="paRich" placeholder="在源站资源页按 Ctrl+A 全选、Ctrl+C 复制，然后在此处 Ctrl+V"></textarea>' +
'<div class="extc-formhint">会自动提取标题和图片</div>' +
'</div>' +
'<div class="extc-formhint" id="paTip"></div>',
'<button class="modal-inner-btn" id="paSave">加进资源</button><button class="modal-close" data-x="1">关闭</button>');
var tab = 'link';
Array.prototype.forEach.call(m.querySelectorAll('[data-ptab]'), function (b) {
b.addEventListener('click', function () {
tab = b.getAttribute('data-ptab');
Array.prototype.forEach.call(m.querySelectorAll('[data-ptab]'), function (x) { x.classList.toggle('on', x === b); });
m.querySelector('#paLinkBox').style.display = tab === 'link' ? '' : 'none';
m.querySelector('#paRichBox').style.display = tab === 'rich' ? '' : 'none';
m.querySelector('#paTip').textContent = '';
});
});
m.querySelector('#paUrl').addEventListener('input', function () {
var u = this.value.trim();
if (!/^https?:\/\//i.test(u)) return;
var host = '';
try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return; }
var hit = S.platforms.filter(function (p) {
var cand = (p.mall_url || '') + ' ' + (p.login_url || '');
return cand && cand.indexOf(host) >= 0;
})[0];
if (hit) {
m.querySelector('#paPf').value = String(hit.id);
m.querySelector('#paTip').textContent = '已自动归到平台【' + hit.name + '】';
}
});
m.querySelector('#paRich').addEventListener('paste', function (ev) {
var cd = ev.clipboardData || window.clipboardData;
if (!cd) return;
var html = cd.getData('text/html') || '';
var text = cd.getData('text/plain') || '';
if (!html && !text) return;
ev.preventDefault();
m.querySelector('#paRich').value = text.slice(0, 4000);
var got = extractFromHtml(html, text);
P.lastClip = got;
m.querySelector('#paTip').innerHTML = '提取到：标题【' + esc(got.title || '（没认出，可自己改）') + '】' +
(got.media.length ? '，' + got.media.length + ' 张图（封面用第 1 张）' : '，没有图');
});
m.querySelector('#paSave').addEventListener('click', function () {
var btn = this;
var idleBtn = function () { if (window.__btnIdle) window.__btnIdle(btn); };
var pfId = Number(m.querySelector('#paPf').value) || 0;
var tip = m.querySelector('#paTip');
if (tab === 'link') {
var url = m.querySelector('#paUrl').value.trim();
if (!/^https?:\/\//i.test(url)) { toast('请填写完整网址', 'error'); return; }
if (window.__btnBusy) window.__btnBusy(btn);
tip.textContent = '正在抓这一条';
api('admin/external', { method: 'POST', body: { op: 'find.one', url: url } }).then(function (r) {
if (!r || !r.ok) { idleBtn(); tip.textContent = (r && r.msg) || '抓不到'; return; }
var media = (r.media || []).filter(function (u) { return u !== r.cover; });
if (r.weak) {
tip.textContent = '只抓到标题（这条是登录墙或靠浏览器渲染的页面），简介和图片可能是空的。存进去后请核对，实在不行改用【粘贴】。';
}
api('admin/external', { method: 'POST', body: { op: 'goods.add', platform_id: pfId, title: r.title, cover: r.cover, src_url: url, media: media, descr: r.desc || '', buy_url: r.buy_url || '' } }).then(function (r2) {
idleBtn();
if (r2 && r2.ok) { toast(r2.dup ? '资源池里已经有了' : '已加进资源池', 'success'); closeM(m); loadGoods(); }
else toast((r2 && r2.msg) || '保存失败', 'error');
});
});
} else {
var got2 = P.lastClip;
if (!got2 || (!got2.title && !got2.media.length)) { tip.textContent = '请先在上方输入框内粘贴内容（Ctrl+V）'; return; }
if (window.__btnBusy) window.__btnBusy(btn);
api('admin/external', { method: 'POST', body: { op: 'goods.add', platform_id: pfId, title: got2.title || '（未命名资源）', cover: got2.media[0] || '', src_url: '', media: got2.media.slice(1) } }).then(function (r2) {
idleBtn();
if (r2 && r2.ok) { toast(r2.dup ? '资源池里已经有了' : '已加进资源池', 'success'); closeM(m); loadGoods(); }
else toast((r2 && r2.msg) || '保存失败', 'error');
});
}
});
}
var P = { lastClip: null };
function extractFromHtml(html, text) {
var media = [], title = '';
if (html) {
var box = document.createElement('div');
box.innerHTML = html;
Array.prototype.forEach.call(box.querySelectorAll('img'), function (im) {
var u = im.getAttribute('data-src') || im.getAttribute('data-original') || im.getAttribute('src') || '';
if (!/^https?:\/\//i.test(u)) return;
if (/(icon|logo|avatar|qrcode|qr_|sprite|placeholder|blank|loading|tabbar)/i.test(u)) return;
var w = parseInt(im.getAttribute('width') || '0', 10);
var h = parseInt(im.getAttribute('height') || '0', 10);
if ((w && w < 120) || (h && h < 120)) return;
if (media.indexOf(u) < 0) media.push(u);
});
}
var lines = String(text || '').split(/[\r\n]+/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
var GOODS = /(卡|WiFi|宽带|流量包|套餐|随身|物联)/, OP = /(联通|电信|移动|广电|5G|4G|三网)/;
title = (lines.filter(function (l) { return l.length >= 5 && l.length <= 60 && GOODS.test(l) && (OP.test(l) || /\d/.test(l)); })[0]) || '';
return { title: title.slice(0, 90), media: media.slice(0, 30) };
}
function seeImgList(g) {
var media = [];
try { media = JSON.parse(g.detail_media || '[]') || []; } catch (e) { media = []; }
if (!(media instanceof Array)) media = [];
var imgs = (g.detail_html || '').match(/<img[^>]+src=["']([^"']+)["']/gi) || [];
var urls = imgs.map(function (t) { return (t.match(/src=["']([^"']+)["']/i) || [])[1]; }).filter(Boolean);
var all = (g.cover ? [g.cover] : []).concat(urls, media);
var uniq = [];
all.forEach(function (u) { if (u && uniq.indexOf(u) < 0) uniq.push(u); });
return uniq;
}
function seeImgHint(g, uniq) {
if (g.__fetching) return '正在采集详情图';
if (uniq.length > 1) return '';
if (g.src_url && g.__fetchErr) {
var rs = reasonOf(g.__fetchErr === '1' ? '' : g.__fetchErr);
return rs.k === 'login' ? '采集失败，要先在平台登录' : '采集失败，稍后再试';
}
if (!uniq.length) return '这条没有图';
if (g.src_url && Number(g.__tried) > 0) return '源站只有 1 张图';
return '';
}
function seeDescHtml(g) {
if (g.descr) return '<div class="extc-see-desc">' + esc(g.descr) + '</div>';
if (g.__fetching) return '<div class="extc-formhint">正在采集描述</div>';
if (g.src_url && Number(g.__tried) > 0 && !g.__fetchErr) return '<div class="extc-formhint">源站未提供描述</div>';
return '<div class="extc-formhint">没有描述</div>';
}
function seeBodyHtml(g, uniq) {
var _ex = {};
try { _ex = JSON.parse(g.extra || '{}') || {}; } catch (eX) { _ex = {}; }
var _kv = Object.keys(_ex).filter(function (k) { return k !== 'raw' && _ex[k] !== '' && _ex[k] != null; });
var _rawText = String(_ex.raw || '');
var _buy = String(g.buy_url || g.src_url || '');
var _missN = Number(g.missing || 0);
var _badge = _missN >= 1
? '<span class="extc-badge bad">源站已下架/失效' + (Number(g.auto_hidden) ? '（本店已自动隐藏）' : '') + '</span>'
: (g.status === 'used' ? '<span class="extc-badge ok">已上架</span>' : '<span class="extc-badge">未上架</span>');
var _meta = [esc(g.platform || '未归平台'), g.collected_at ? ('采集于 ' + esc(String(g.collected_at))) : ''].filter(Boolean).join('，');
var NAMES = { price: '价格', pid: '源站编号（pid）', k: '店铺参数（k）', title: '原标题', shop: '店铺名', uid: '分销号（uid）' };
var _kvHtml = _kv.map(function (k) {
return '<div class="extc-kv-row"><span class="extc-kv-k">' + esc(NAMES[k] || k) + '</span><span class="extc-kv-v">' + esc(String(_ex[k]).slice(0, 400)) + '</span></div>';
}).join('');
var _cnt = uniq.length > 1 ? '<i class="extc-sec-n">' + uniq.length + ' 张</i>' : '';
var _imgHint = seeImgHint(g, uniq);
return '<div class="extc-see-head">' +
'<div class="extc-see-title">' + esc(g.title) + '</div>' +
'<div class="extc-see-sub">' + _badge + '<span class="extc-see-meta">' + _meta + '</span></div>' +
'<div class="extc-formhint">上架时补全详情、分类和价格</div>' +
'</div>' +
'<div class="extc-sec"><div class="extc-sec-h">描述</div>' + seeDescHtml(g) + '</div>' +
((_kvHtml || _rawText) ? '<div class="extc-sec"><div class="extc-sec-h">源站参数</div>' +
(_kvHtml ? '<div class="extc-kv">' + _kvHtml + '</div>' : '') +
(_rawText ? '<details class="extc-raw"><summary>套餐资料全文（' + _rawText.length + ' 字）</summary><div>' + esc(_rawText) + '</div></details>' : '') +
'</div>' : '') +
(_buy ? '<div class="extc-sec"><div class="extc-sec-h">下单链接</div><div class="extc-linkrow">' +
'<a href="' + esc(_buy) + '" target="_blank" rel="noopener">' + esc(_buy) + '</a>' +
'<button type="button" class="row-btn" data-copy="' + esc(_buy) + '">复制</button></div></div>' : '') +
'<div class="extc-sec"><div class="extc-sec-h">详情图' + _cnt + '</div>' +
(uniq.length ? '<div class="extc-seeimgs">' + uniq.map(function (u) { return '<img src="' + esc(u) + '" referrerpolicy="no-referrer" loading="lazy" onerror="this.parentNode&&this.parentNode.removeChild(this)">'; }).join('') + '</div>' : '') +
(_imgHint ? '<div class="extc-formhint">' + _imgHint + '</div>' : '') +
'</div>';
}
function seeFootHtml(g, uniq) {
var btn = '';
if (g.__fetching) {
btn = '<button class="modal-inner-btn" id="seeFetch" disabled aria-busy="true">采集中</button>';
} else if (uniq.length <= 1 && g.src_url) {
btn = '<button class="modal-inner-btn" id="seeFetch">' + (Number(g.__tried) > 0 ? '重新采集' : '采集详情') + '</button>';
}
return btn + '<button class="modal-close" data-x="1">关闭</button>';
}
function bindSeeCopy(m) {
if (!m) return;
var cp = m.querySelector('[data-copy]');
if (!cp) return;
cp.addEventListener('click', function () {
var t = this.getAttribute('data-copy');
if (!t) return;
copyToClipboard(t, window.T ? window.T('copied') : '链接已复制');
});
}
function paintSee(g) {
var m = document.getElementById('extcSeeMask');
if (!m) return;
var uniq = seeImgList(g);
var form = m.querySelector('.form');
var foot = m.querySelector('.modal-footer');
if (window.__softRefresh) window.__softRefresh(m, function () {
if (form) form.innerHTML = seeBodyHtml(g, uniq);
if (foot) foot.innerHTML = seeFootHtml(g, uniq);
});
else {
if (form) form.innerHTML = seeBodyHtml(g, uniq);
if (foot) foot.innerHTML = seeFootHtml(g, uniq);
}
try { if (window.bindLightbox && form) window.bindLightbox(form); } catch (eLb0) {}
bindSeeCopy(m);
bindSeeFetch(m, g);
}
function fetchDetail(g) {
if (!g || g.__fetching || !g.src_url) return;
g.__fetching = true;
g.__fetchErr = '';
g.__tried = (Number(g.__tried) || 0) + 1;
paintSee(g);
api('admin/external', { method: 'POST', body: { op: 'find.one', url: g.src_url } }).then(function (r) {
g.__fetching = false;
if (!r || !r.ok) {
g.__fetchErr = String((r && r.msg) || '') || '1';
paintSee(g);
toast('采集失败', 'error');
return;
}
var media = (r.media || []).filter(function (u) { return u !== g.cover; }).slice(0, 20);
var html = media.map(function (u) { return '<p><img src="' + u + '"></p>'; }).join('');
if (html) { g.detail_html = html; g.detail_media = media; }
if (!g.descr && r.desc) g.descr = r.desc;
if (!g.buy_url && r.buy_url) g.buy_url = r.buy_url;
api('admin/external', { method: 'POST', body: { op: 'goods.update', id: g.id, detail_html: g.detail_html, descr: g.descr, buy_url: g.buy_url } });
paintSee(g);
render();
}).catch(function () {
g.__fetching = false; g.__fetchErr = '1'; paintSee(g); toast('采集失败', 'error');
});
}
function bindSeeFetch(m, g) {
var btn = m && m.querySelector('#seeFetch');
if (!btn) return;
btn.addEventListener('click', function () {
if (g.__fetching) return;
if (window.__btnBusy) window.__btnBusy(this);
fetchDetail(g);
});
}
function seeForm(id) {
var g = goodById(id);
if (!g) return;
var uniq = seeImgList(g);
var mSee = mkModal('extcSeeMask', '采集预览', 'modal-wide', seeBodyHtml(g, uniq), seeFootHtml(g, uniq));
try { if (window.bindLightbox) window.bindLightbox(mSee); } catch (eLb1) {}
bindSeeCopy(mSee);
bindSeeFetch(mSee, g);
if (!g.__fetching && uniq.length <= 1 && g.src_url && !Number(g.__tried)) fetchDetail(g);
}
function editForm(id) {
var g = goodById(id);
if (!g) return;
var m = mkModal('extcEditMask', '编辑资源', '',
'<label>标题</label><input class="input" id="edTitle" maxlength="90" value="' + esc(g.title || '') + '">' +
'<label>封面图地址</label><input class="input" id="edCover" value="' + esc(g.cover || '') + '">' +
(g.cover ? '<div class="extc-coverpreview"><img src="' + esc(window.__imgSrcProxy ? window.__imgSrcProxy(g.cover) : g.cover) + '" referrerpolicy="no-referrer" onerror="this.remove()"></div>' : '') +
'<label>描述（上架时自动带进【简介】）</label><input class="input" id="edDescr" maxlength="300" value="' + esc(g.descr || '') + '">' +
'<label>下单链接（上架时自动带进【跳转链接】）</label><input class="input" id="edBuy" value="' + esc(g.buy_url || '') + '">' +
'<label>原页面地址（上架时拿它抓详情图）</label><input class="input" id="edUrl" value="' + esc(g.src_url || '') + '">' +
'<div class="extc-formhint">上架时会自动抓详情图</div>',
'<button class="modal-inner-btn" id="edSave">确定</button><button class="modal-close" data-x="1">关闭</button>');
try { if (window.bindLightbox) window.bindLightbox(m); } catch (eLb2) {}
m.querySelector('#edSave').addEventListener('click', function () {
var btn = this; if (window.__btnBusy) window.__btnBusy(btn);
api('admin/external', {
method: 'POST',
body: {
op: 'goods.update', id: id,
title: m.querySelector('#edTitle').value.trim(),
cover: m.querySelector('#edCover').value.trim(),
descr: m.querySelector('#edDescr').value.trim(),
buy_url: m.querySelector('#edBuy').value.trim(),
src_url: m.querySelector('#edUrl').value.trim()
}
}).then(function (r) {
if (window.__btnIdle) window.__btnIdle(btn);
if (r && r.ok) {
g.title = m.querySelector('#edTitle').value.trim();
g.cover = m.querySelector('#edCover').value.trim();
g.descr = m.querySelector('#edDescr').value.trim();
g.buy_url = m.querySelector('#edBuy').value.trim();
g.src_url = m.querySelector('#edUrl').value.trim();
toast(window.T('saved'), 'success'); closeM(m); render();
} else toast((r && r.msg) || '保存失败', 'error');
});
});
}
function platformForm(p) {
var isEdit = !!(p && p.id);
var m = mkModal('extcPfMask', isEdit ? '编辑平台：' + esc(p.name) : '添加平台', '',
'<label>平台名（必填）</label><input class="input" id="epName" maxlength="40" value="' + esc(isEdit ? p.name : '') + '" placeholder="比如 五湖通信">' +
'<label>商城地址（源站后台的【在线商城】项）</label><input class="input" id="epMall" maxlength="600" value="' + esc(isEdit ? (p.mall_url || '') : '') + '" placeholder="点【在线商城】复制的地址">' +
'<div class="extc-formhint">只填商城链接，需为完整网址</div>' +
'<div class="extc-probe-row"><button type="button" class="row-btn" id="epProbe">试采地址</button><span class="extc-probe-tip" id="epProbeTip">如需验证是否可采集，可先点击此处试采（不会写入数据库）</span></div>' +
'<label>登录地址（源站后台的【手机登录】项）</label><input class="input" id="epAdmin" maxlength="600" value="' + esc(isEdit ? (p.login_url || '') : '') + '" placeholder="点【手机登录】复制的地址">' +
'<div class="extc-formhint">只填登录链接，不填就跳商城</div>' +
'<label>自动采集 / 自动隐藏</label>' +
'<div class="extc-sw-row">' +
'<label class="extc-sw"><input type="checkbox" id="epAutoCollect"' + (!isEdit || Number(p.auto_collect) ? ' checked' : '') + '><i><b></b></i><span>每天自动采集</span></label>' +
'<label class="extc-sw"><input type="checkbox" id="epAutoHide"' + (!isEdit || Number(p.auto_hide) ? ' checked' : '') + '><i><b></b></i><span>源站下架时自动隐藏本店资源</span></label>' +
'</div>' +
'<div class="extc-formhint">' +
'源站下架时，本店同款自动隐藏</div>' +
'<label>我的说明</label>' +
'<div id="epNoteHost"></div>' +
'<div class="extc-formhint">只给自己看的备注</div>',
'<button class="modal-inner-btn" id="epSave">' + (isEdit ? '确定' : '添加') + '</button><button class="modal-close" data-x="1">关闭</button>',
function () {
mountRte(m.querySelector('#epNoteHost'), 'epNote', isEdit ? String(p.note || '') : '', '100px');
});
(function () {
var pb = m.querySelector('#epProbe'); if (!pb) return;
try { if (window.__decorateBtn) window.__decorateBtn(pb, 'check', 3); } catch (eDic) { if (window.__silent) window.__silent(eDic); }
pb.addEventListener('click', function () {
var tip = m.querySelector('#epProbeTip');
var u = m.querySelector('#epMall').value.trim();
if (!/^https?:\/\//i.test(u)) { tip.textContent = '先在上面填好商城地址再试'; tip.className = 'extc-probe-tip is-bad'; return; }
if (window.__btnBusy) window.__btnBusy(pb);
tip.textContent = '正在试着抓一次'; tip.className = 'extc-probe-tip';
api('admin/external', { method: 'POST', body: { op: 'probe', url: u } }).then(function (r) {
if (window.__btnIdle) window.__btnIdle(pb);
if (r && r.ok && Number(r.count) > 0) {
tip.textContent = '能采：这次拿到 ' + r.count + ' 条' + (r.via ? '（' + (r.via === 'api' ? '源站接口' : '页面解析') + '）' : '') + (r.samples && r.samples[0] ? '，比如【' + r.samples[0] + '】' : '');
tip.className = 'extc-probe-tip is-ok';
} else {
tip.textContent = '采不到：' + ((r && r.msg) || '该地址无法解析出资源，请改用列表页地址，或使用【粘贴】方式导入');
tip.className = 'extc-probe-tip is-bad';
}
}).catch(function () { if (window.__btnIdle) window.__btnIdle(pb); tip.textContent = '试采失败，检查网络后重试'; tip.className = 'extc-probe-tip is-bad'; });
});
})();
m.querySelector('#epSave').addEventListener('click', function () {
var ed = m.querySelector('#epNote');
var body = {
op: 'platform.save',
id: isEdit ? p.id : 0,
name: m.querySelector('#epName').value.trim(),
mall_url: m.querySelector('#epMall').value.trim(),
login_url: m.querySelector('#epAdmin').value.trim(),
auto_collect: m.querySelector('#epAutoCollect') && m.querySelector('#epAutoCollect').checked ? 1 : 0,
auto_hide: m.querySelector('#epAutoHide') && m.querySelector('#epAutoHide').checked ? 1 : 0,
note: ed ? ed.innerHTML.slice(0, 20000) : ''
};
if (!body.name) {
toast('请填写平台名称', 'error');
var __nm = m.querySelector('#epName');
if (__nm) { try { __nm.focus({ preventScroll: true }); } catch (eF) { try { __nm.focus(); } catch (eF2) {} } }
return;
}
if (body.mall_url && !/^https?:\/\//i.test(body.mall_url)) {
toast('请填写完整网址', 'error');
var __ml = m.querySelector('#epMall');
if (__ml) { try { __ml.focus({ preventScroll: true }); } catch (eM) { try { __ml.focus(); } catch (eM2) {} } }
return;
}
var btn = this; if (window.__btnBusy) window.__btnBusy(btn);
api('admin/external', { method: 'POST', body: body }).then(function (r) {
if (window.__btnIdle) window.__btnIdle(btn);
if (r && r.ok) {
toast(window.T('saved'), 'success');
if (isEdit) {
S.platforms.forEach(function (x) {
if (Number(x.id) === Number(p.id)) { x.name = body.name; x.note = body.note; x.mall_url = body.mall_url; x.login_url = body.login_url; x.auto_collect = body.auto_collect; x.auto_hide = body.auto_hide; }
});
} else if (r.id) {
S.platforms.push({ id: r.id, name: body.name, mall_url: body.mall_url, login_url: body.login_url, note: body.note, auto_collect: body.auto_collect, auto_hide: body.auto_hide });
S.curPf = r.id;
}
closeM(m);
paint();
loadAll();
} else {
toast((r && r.msg) || '保存失败', 'error');
}
});
});
}
function mkModal(id, title, extraCls, bodyHtml, footHtml, after) {
var old = document.getElementById(id); if (old) old.remove();
var m = document.createElement('div');
m.className = 'modal-mask'; m.id = id;
m.innerHTML = '<div class="modal-box ' + (extraCls || '') + '" role="dialog" aria-modal="true">' +
'<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">' + title + '</h2>' +
'<div class="form">' + bodyHtml + '</div>' +
'<div class="modal-footer">' + footHtml + '</div></div>';
document.body.appendChild(m);
try { if (window.__autoDecorate) window.__autoDecorate(m); } catch (eAD0) { if (window.__silent) window.__silent(eAD0); }
if (window.lockBodyScroll) window.lockBodyScroll(true);
else if (window.syncBodyLock) window.syncBodyLock();
requestAnimationFrame(function () {
m.classList.add('open');
var x = m.querySelector('.modal-close-x');
if (x) { try { x.focus({ preventScroll: true }); } catch (e0) {} }
});
m.addEventListener('click', function (e) { if (e.target === m || (e.target.closest && e.target.closest('[data-x]'))) closeM(m); });
if (after) setTimeout(after, 30);
return m;
}
function closeM(m) {
if (!m) return;
m.classList.remove('open');
setTimeout(function () { m.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200);
}
document.addEventListener('click', function (e) {
var b = e.target.closest && e.target.closest('#openExtCollectBtn');
if (b) { e.preventDefault(); open(); }
});
window.__extAfterProductSave = function (productId) {
var gid = Number(window.__extPendingGoods || 0);
if (!gid) return;
window.__extPendingGoods = 0;
api('admin/external', { method: 'POST', body: { op: 'goods.use', id: gid, product_id: Number(productId) || 0 } }).then(function () {
(S.goods || []).forEach(function (x) { if (Number(x.id) === gid) { x.status = 'used'; x.used_product_id = Number(productId) || 0; } });
if (S.byId && S.byId[gid]) { S.byId[gid].status = 'used'; S.byId[gid].used_product_id = Number(productId) || 0; }
if (S.mask) { if (window.__softRefresh) window.__softRefresh(S.mask, render); else render(); }
});
};
document.addEventListener('click', function (e) {
var btn = e.target.closest && e.target.closest('.extc-note-fold');
if (!btn) return;
e.preventDefault();
var box = btn.closest('.extc-pfnote');
if (!box) return;
var on = !box.classList.contains('open');
btn.setAttribute('aria-expanded', on ? 'true' : 'false');
btn.setAttribute('aria-label', '展开或收起'); btn.setAttribute('title', '展开或收起');
var body = box.querySelector('.extc-pfnote-b');
if (!body) return;
if (window.__foldAnim) {
window.__foldAnim(body, on, function () { box.classList.toggle('open', on); }, { dur: 220, closedMaxHeight: 0, extra: 8 });
} else {
box.classList.toggle('open', on);
body.style.maxHeight = on ? (body.scrollHeight + 8 + 'px') : '0px';
}
});
window.__extAfterEditClose = function () {
if (!window.__extReturnAfterEdit) return;
window.__extReturnAfterEdit = false;
if (S.mask && S.mask.parentNode && S.mask.classList && S.mask.classList.contains('open')) {
try { if (window.__layer) window.__layer.scan(); } catch (eL1) { if (window.__silent) window.__silent(eL1); }
try { if (window.__raiseMask) window.__raiseMask(S.mask); } catch (eR1) { if (window.__silent) window.__silent(eR1); }
return;
}
S.mask = null;
try { if (typeof window.__extOpenCollect === 'function') window.__extOpenCollect(); } catch (e) {}
};
window.__extOpenCollect = open;
window.__extSnapshot = function () {
try {
if (S.mask && S.mask.classList && S.mask.classList.contains('open')) {
sessionStorage.setItem('wnzyq_extc_state', JSON.stringify({ tab: S.tab, curPf: S.curPf, q: S.q, status: S.status, page: S.page, pfPage: S.pfPage, runsPage: S.runsPage }));
} else { sessionStorage.removeItem('wnzyq_extc_state'); }
} catch (e) {}
};
window.__extRestoreState = function () {
try {
var raw = null; try { raw = sessionStorage.getItem('wnzyq_extc_state'); } catch (e0) {}
if (raw) {
var st = JSON.parse(raw) || {};
if (st.tab) S.tab = String(st.tab); else S.tab = 'goods';
if (st.curPf != null) S.curPf = Number(st.curPf) || 0;
S.q = String(st.q || '');
S.status = String(st.status || '');
S.page = Math.max(1, Number(st.page) || 1);
S.pfPage = Math.max(1, Number(st.pfPage) || 1);
S.runsPage = Math.max(1, Number(st.runsPage) || 1);
}
open();
try {
var m = S.mask; if (m) {
Array.prototype.forEach.call(m.querySelectorAll('.extc-tab'), function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === S.tab); });
}
} catch (e1) {}
} catch (e) { try { open(); } catch (e2) {} }
};
window.__extcGoodsUrl = function (id) {
var gid = Number(id) || 0;
var g0 = (typeof goodById === 'function') ? goodById(gid) : null;
if (g0) return String(g0.src_url || g0.buy_url || '').trim();
return '';
};
(function () {
var cm = window.__ctxMenu; if (!cm) return;
function copyText(t, okMsg, emptyMsg) {
t = String(t || '');
if (!t) { toast(emptyMsg, 'info'); return; }
copyToClipboard(t, okMsg);
}
function clickAct(row, act) {
var b = row.querySelector('[data-act="' + act + '"]');
if (b) b.click();
}
cm.bind(document, '.extc-prow', function (row) {
if (typeof window.__ctxBuild !== 'function') return [];
return window.__ctxBuild([
[
{ label: '编辑平台', need: 'external.platform', fn: function () { clickAct(row, 'editpf'); } },
{ label: '采集一次', need: 'external.fetch', fn: function () { clickAct(row, 'runpf'); } },
{ label: '打开平台', fn: function () { clickAct(row, 'gopf'); } }
],
[
{ label: '复制名称', fn: function () {
var b = row.querySelector('.extc-pmain b');
var nm = '';
if (b) {
for (var i = 0; i < b.childNodes.length; i++) {
var nd = b.childNodes[i];
if (nd && nd.nodeType === 3) nm += nd.nodeValue;
}
nm = nm.replace(/\s+/g, ' ').trim();
}
copyText(nm, '已复制名称', '这一行没有名称');
} },
{ label: '复制链接', fn: function () {
var el = row.querySelector('.extc-plink');
var u = el ? String(el.textContent || '').trim() : '';
if (!u || /^（/.test(u)) { toast('这个平台没填商城链接', 'info'); return; }
copyText(u, '已复制链接', '这个平台没填商城链接');
} }
],
[
{ label: '删除平台', danger: true, need: 'external.platform', fn: function () { clickAct(row, 'delpf'); } }
]
]);
}, 10);
cm.bind(document, '.extc-runs .log-row', function (row) {
if (typeof window.__ctxBuild !== 'function') return [];
return window.__ctxBuild([
[
{ label: '复制内容', fn: function () {
copyText(String(row.innerText || row.textContent || '').replace(/\s+/g, ' ').trim(), '已复制内容', '这一行没有文字');
} },
{ label: '复制时间', fn: function () {
var t = row.querySelector('.log-t');
copyText(t ? String(t.textContent || '').trim() : '', '已复制时间', '这一行没有时间');
} }
]
]);
}, 10);
})();
})();
