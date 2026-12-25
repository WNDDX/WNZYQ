(function () {
'use strict';
var esc = window.escapeHtml || function (s) {
return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
.replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
function toast(msg, type) { if (window.showToast) window.showToast(msg, type || 'info'); }
var STATUS_LABEL = { onsale: '在售', sold: '已售出', offdown: '已下架', broken: '链接失效', check: '待核对' };
function statusLabel(s) {
var k = String(s || 'onsale');
return STATUS_LABEL[k] || k;
}
function fmtTime(v) {
var s = String(v == null ? '' : v).trim();
if (!s) return '';
var d = new Date(s.replace(' ', 'T') + (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s) ? '' : 'Z'));
if (isNaN(d.getTime())) return s.length > 16 ? s.slice(5, 16) : s;
try {
if (window.bjFromMs) return window.bjFromMs(d.getTime()).slice(5, 16);
} catch (e) { if (window.__silent) window.__silent(e); }
return s.length > 16 ? s.slice(5, 16) : s;
}
function utcNowStr() {
var d = new Date();
var p = function (n) { return n < 10 ? '0' + n : '' + n; };
return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' +
p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds());
}
function apiGet(qs) {
return fetch('/api/admin/external' + (qs || ''), { credentials: 'same-origin', cache: 'no-store' })
.then(function (r) {
return r.json().catch(function () {
return { ok: false, msg: '服务返回异常（HTTP ' + r.status + '），请重试' };
});
})
.catch(function () { return { ok: false, msg: '网络超时或中断，请重试' }; });
}
function apiPost(body) {
var b = body || {};
try {
if (b.op === 'link.add' && !b.reqId) b.reqId = 'lk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
} catch (e0) { if (window.__silent) window.__silent(e0); }
return fetch('/api/admin/external', {
method: 'POST', credentials: 'same-origin',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify(b)
})
.then(function (r) {
return r.json().catch(function () {
return { ok: false, msg: '服务返回异常（HTTP ' + r.status + '），请重试' };
});
})
.catch(function () { return { ok: false, msg: '网络超时或中断，请重试' }; });
}
function upgradeSelects(root) {
if (!root) return;
try { if (window.__upgradeSelects) window.__upgradeSelects(root); } catch (e0) { if (window.__silent) window.__silent(e0); }
Array.prototype.forEach.call(root.querySelectorAll('select'), function (sel) {
try { if (window.__syncSelectDisplay) window.__syncSelectDisplay(sel); } catch (e1) { if (window.__silent) window.__silent(e1); }
});
}
function decorateScope(root) {
if (!root) return;
try { if (window.__autoDecorate) window.__autoDecorate(root); } catch (e0) { if (window.__silent) window.__silent(e0); }
Array.prototype.forEach.call(root.querySelectorAll('[data-ico]'), function (b) {
try { if (window.__decorateBtn) window.__decorateBtn(b, b.getAttribute('data-ico'), Number(b.getAttribute('data-pri')) || 3); } catch (e1) { if (window.__silent) window.__silent(e1); }
});
}
function syncPerm(root) {
if (!root || !root.querySelectorAll) return;
Array.prototype.forEach.call(root.querySelectorAll('[data-perm]'), function (el) {
var act = el.getAttribute('data-perm');
var allowed = window.__permCan ? window.__permCan(act) : true;
try {
if (allowed) {
el.disabled = false;
el.classList.remove('is-perm-off');
el.removeAttribute('aria-disabled');
if (el.getAttribute('title') && el.getAttribute('title').indexOf('权限') >= 0) el.removeAttribute('title');
} else {
el.disabled = false;
el.classList.add('is-perm-off');
el.setAttribute('aria-disabled', 'true');
el.setAttribute('title', window.__permWhy ? window.__permWhy(act) : '该功能未开放');
}
} catch (e2) { if (window.__silent) window.__silent(e2); }
});
}
function permDeny(el) {
if (!el || !el.getAttribute) return false;
var act = el.getAttribute('data-perm');
if (!act) return false;
if (!window.__permCan || window.__permCan(act)) return false;
toast(window.__permWhy ? window.__permWhy(act) : '该功能未开放', 'info');
return true;
}
var S = {
mask: null, formMask: null,
platforms: [], links: [], counts: {}, total: 0, limit: 500, truncated: false,
pf: 0, status: '', q: '',
page: 1, reqSeq: 0, loadedOnce: false, pfSig: null,
qTimer: 0
};
function pageSize() { return window.LIST_PAGE_SIZE || 20; }
function currentPageLinks() {
var all = S.links || [];
var ps = pageSize();
var st = window.__slicePage ? window.__slicePage(all, S.page, ps)
: { items: all.slice((S.page - 1) * ps, S.page * ps), page: S.page, totalPages: Math.max(1, Math.ceil(all.length / ps)), total: all.length };
S.page = st.page;
return st;
}
function findLink(id) {
var k = Number(id) || 0;
var arr = S.links || [];
for (var i = 0; i < arr.length; i++) { if (Number(arr[i].id) === k) return arr[i]; }
return null;
}
function buildQuery() {
var parts = [];
if (S.pf) parts.push('platform=' + encodeURIComponent(String(S.pf)));
if (S.status) parts.push('status=' + encodeURIComponent(S.status));
if (S.q) parts.push('q=' + encodeURIComponent(String(S.q)));
return parts.length ? ('?' + parts.join('&')) : '';
}
function loadingHtml() {
var rows = '';
for (var i = 0; i < 5; i++) {
var w = i % 3 === 0 ? '56%' : (i % 3 === 1 ? '88%' : '72%');
rows += '<div class="sk-line" style="height:13px;width:' + w + ';margin:10px 0"></div>';
}
return '<div class="extc-loading" aria-busy="true"><div class="skel" aria-hidden="true">' + rows + '</div></div>';
}
function recentOf(l) {
var r = String((l && l.last_reason) || '').trim();
if (r) return r;
var note = String((l && l.note) || '').trim();
if (!note) return '';
var lines = note.split(/\r?\n/).filter(function (x) { return String(x).trim(); });
return lines.length ? String(lines[lines.length - 1]).trim() : '';
}
function rowHtml(l) {
var st = String(l.status || 'onsale');
var title = String(l.title || l.url || '（未命名外链）');
var url = String(l.url || '');
var recent = recentOf(l);
var when = l.last_checked ? ('上次巡检 ' + fmtTime(l.last_checked)) : '尚未巡检';
return '<div class="extl-row" data-id="' + esc(String(l.id)) + '">' +
'<div class="extl-main">' +
'<div class="extl-head">' +
'<span class="extl-pf">' + esc(String(l.platform || '未归平台')) + '</span>' +
'<span class="extl-badge is-' + esc(st) + '" data-f="status">' + esc(statusLabel(st)) + '</span>' +
'<span class="extl-time" data-f="time">' + esc(when) + '</span>' +
'</div>' +
'<div class="extl-title" data-f="title" title="' + esc(title) + '">' + esc(title) + '</div>' +
'<div class="extl-url" data-f="url" title="' + esc(url) + '">' + esc(url) + '</div>' +
'<div class="extl-res" data-f="res" title="' + esc(recent) + '">' + (recent ? ('最近结果：' + esc(recent)) : '最近结果：—') + '</div>' +
'</div>' +
'<div class="extl-ops">' +
'<button type="button" class="row-btn" data-extl="check" data-perm="external.edit" data-ico="check">巡检</button>' +
'<button type="button" class="row-btn" data-extl="edit" data-perm="external.edit" data-ico="edit">编辑</button>' +
'<button type="button" class="row-btn danger" data-extl="del" data-perm="external.del" data-ico="del">删除</button>' +
'<button type="button" class="row-btn" data-extl="open" data-perm="external.view" data-ico="show">打开</button>' +
'</div>' +
'</div>';
}
function updateRowDom(l) {
if (!S.mask) return;
var row = S.mask.querySelector('.extl-row[data-id="' + String(Number(l.id) || 0) + '"]');
if (!row) return;
var b = row.querySelector('[data-f="status"]');
if (b) {
var st = String(l.status || 'onsale');
b.className = 'extl-badge is-' + st;
b.textContent = statusLabel(st);
}
var t = row.querySelector('[data-f="time"]');
if (t) t.textContent = l.last_checked ? ('上次巡检 ' + fmtTime(l.last_checked)) : '尚未巡检';
var res = row.querySelector('[data-f="res"]');
if (res) {
var recent = recentOf(l);
res.textContent = recent ? ('最近结果：' + recent) : '最近结果：—';
res.title = recent;
}
var tt = row.querySelector('[data-f="title"]');
if (tt) { var title = String(l.title || l.url || '（未命名外链）'); tt.textContent = title; tt.title = title; }
var uu = row.querySelector('[data-f="url"]');
if (uu) { var u = String(l.url || ''); uu.textContent = u; uu.title = u; }
}
function syncPlatformOptions() {
if (!S.mask) return;
var sel = S.mask.querySelector('#extlPf');
if (!sel) return;
var sig = (S.platforms || []).map(function (p) { return String(p.id) + ':' + String(p.name || ''); }).join('|');
if (S.pfSig === sig) return;
S.pfSig = sig;
if (S.pf && !(S.platforms || []).some(function (p) { return Number(p.id) === Number(S.pf); })) S.pf = 0;
sel.innerHTML = '<option value="0">全部平台</option>' + (S.platforms || []).map(function (p) {
return '<option value="' + esc(String(p.id)) + '">' + esc(String(p.name || ('平台#' + p.id))) + '</option>';
}).join('');
sel.value = String(S.pf);
try { if (window.__syncSelectDisplay) window.__syncSelectDisplay(sel); } catch (e0) { if (window.__silent) window.__silent(e0); }
}
function renderList() {
if (!S.mask) return;
var bodyEl = S.mask.querySelector('#extlBody');
if (!bodyEl) return;
var truncEl = S.mask.querySelector('#extlTrunc');
if (truncEl) {
if (S.truncated) {
truncEl.hidden = false;
truncEl.textContent = '仅显示前 ' + (Number(S.limit) || 500) + ' 条，共 ' + (Number(S.total) || 0) + ' 条';
} else { truncEl.hidden = true; truncEl.textContent = ''; }
}
var all = S.links || [];
var st = currentPageLinks();
var filtered = !!(S.q || S.status || S.pf);
if (!all.length) {
if (filtered) {
bodyEl.innerHTML = (window.__adminEmpty ? window.__adminEmpty('未找到相关内容', '换个关键词或清空筛选再试') : '<div class="extc-empty">未找到相关内容</div>') +
'<div class="extl-center"><button type="button" class="row-btn" data-extl-clear="1" data-ico="close">清除筛选</button></div>';
} else {
var canAdd = !window.__permCan || window.__permCan('external.add');
var emptyHint = canAdd ? '点【新增外链】填标题、平台、链接并保存' : '当前账号只能查看，登记找有权限的账号';
bodyEl.innerHTML = window.__adminEmpty ? window.__adminEmpty('暂无外链', emptyHint) : '<div class="extc-empty">暂无外链</div>';
}
syncPerm(bodyEl);
decorateScope(bodyEl);
return;
}
var rowsHtml = st.items.map(rowHtml).join('');
var pagerHtml = window.pagerBox ? window.pagerBox('extlPager') : '<div class="uni-pager" id="extlPager"></div>';
bodyEl.innerHTML = '<div class="extl-list">' + rowsHtml + '</div>' + pagerHtml;
var pgEl = bodyEl.querySelector('#extlPager');
if (pgEl && window.buildUniPager) {
window.buildUniPager(pgEl, {
page: st.page, totalPages: st.totalPages, total: st.total, unit: '条',
onPage: function (p) {
S.page = p;
renderList();
try { bodyEl.scrollTop = 0; } catch (e0) { if (window.__silent) window.__silent(e0); }
}
});
}
syncPerm(bodyEl);
decorateScope(bodyEl);
}
function paintError(msg) {
if (!S.mask) return;
var bodyEl = S.mask.querySelector('#extlBody');
if (!bodyEl) return;
bodyEl.innerHTML = (window.__adminEmpty ? window.__adminEmpty('读取失败', msg || '请稍后重试') : '<div class="imp-err">' + esc(msg || '读取失败') + '</div>') +
'<div class="extl-center"><button type="button" class="row-btn" data-extl-retry="1" data-ico="refresh">重试</button></div>';
decorateScope(bodyEl);
}
function load() {
if (!S.mask) return Promise.resolve(null);
var maskAt = S.mask;
var my = ++S.reqSeq;
return apiGet(buildQuery()).then(function (r) {
if (S.mask !== maskAt || my !== S.reqSeq) return r;
if (!r || !r.ok) {
if (!S.loadedOnce) paintError(r && r.msg);
return r || { ok: false, msg: '读取失败' };
}
S.platforms = r.platforms || [];
S.links = r.links || [];
S.counts = r.counts || {};
S.total = Number(r.total) || 0;
S.limit = Number(r.limit) || 500;
S.truncated = !!r.truncated;
S.loadedOnce = true;
syncPlatformOptions();
renderList();
return r;
});
}
function applyCheckResult(link, r) {
link.status = String((r && r.status) || link.status || 'onsale');
link.last_reason = String((r && r.reason) || '');
link.check_fails = Number((r && r.fails) || 0) || 0;
link.last_checked = utcNowStr();
}
function checkOne(link, btn) {
if (!link || !btn || btn.__busy) return;
if (permDeny(btn)) return;
if (window.__btnBusy) window.__btnBusy(btn);
apiPost({ op: 'link.check', id: Number(link.id) || 0 }).then(function (r) {
if (window.__btnIdle) window.__btnIdle(btn);
if (!r || !r.ok) { toast((r && r.msg) || '巡检失败', 'error'); return; }
var prev = String(r.prev_status == null ? '' : r.prev_status);
applyCheckResult(link, r);
updateRowDom(link);
var ns = String(link.status || '');
if (ns !== prev) toast('状态已改为【' + statusLabel(ns) + '】', 'success');
else if (r.uncertain) toast('没查成：' + (r.reason || '抓取失败') + '，保留原状态', 'info');
else toast('状态未变' + (r.reason ? '：' + r.reason : ''), 'info');
});
}
function checkPage(btn) {
if (!btn || btn.__busy) return;
if (permDeny(btn)) return;
var st = currentPageLinks();
var list = st.items.filter(function (l) { return l && Number(l.id); });
if (!list.length) { toast('本页没有可巡检的外链', 'info'); return; }
if (window.__btnBusy) window.__btnBusy(btn);
var total = list.length, changed = 0, failed = 0, idx = 0;
var step = function () {
if (idx >= total) {
if (window.__btnIdle) window.__btnIdle(btn);
toast('本页 ' + total + ' 条：' + changed + ' 条变化' + (failed ? ('，' + failed + ' 条没查成') : ''), failed ? 'error' : 'success');
return;
}
var l = list[idx++];
apiPost({ op: 'link.check', id: Number(l.id) || 0 }).then(function (r) {
if (r && r.ok) {
var prev = String(r.prev_status == null ? '' : r.prev_status);
applyCheckResult(l, r);
updateRowDom(l);
if (r.uncertain) failed++;
else if (String(l.status || '') !== prev) changed++;
} else {
failed++;
}
step();
});
};
step();
}
function doDelete(link) {
apiPost({ op: 'link.del', id: Number(link.id) || 0 }).then(function (r) {
if (r && r.ok) { toast('已删除', 'success'); load(); }
else toast((r && r.msg) || '删除失败', 'error');
});
}
function askDelete(link) {
if (!link) return;
if (window.showConfirm) {
window.showConfirm('删除外链', '删除后不影响源站', function (closeConfirm) {
if (typeof closeConfirm === 'function') closeConfirm();
doDelete(link);
}, null);
} else doDelete(link);
}
function openLink(link) {
var url = String((link && link.url) || '').trim();
if (!/^https?:\/\//i.test(url)) { toast('没有可打开的地址', 'error'); return; }
try {
var w = window.open(url, '_blank', 'noopener,noreferrer');
if (w) { try { w.opener = null; } catch (e0) {} }
} catch (e1) { toast('打不开这条链接', 'error'); }
}
function closeForm(focusBack) {
var m = S.formMask;
if (!m) return;
S.formMask = null;
m.classList.remove('open');
setTimeout(function () {
try { m.remove(); } catch (e0) {}
if (window.syncBodyLock) window.syncBodyLock();
}, 200);
if (focusBack) {
var target = null;
if (S.mask) {
target = S.mask.querySelector('#extlAdd');
if (!target || target.disabled || (target.classList && target.classList.contains('is-perm-off'))) target = S.mask.querySelector('.modal-close-x');
}
if (target) { try { target.focus({ preventScroll: true }); } catch (e1) { try { target.focus(); } catch (e2) {} } }
}
}
function openForm(link) {
if (!S.mask) return;
if (S.formMask) { try { S.formMask.remove(); } catch (e0) {} S.formMask = null; }
var isEdit = !!(link && Number(link.id));
var curStatus = String((isEdit && link.status) || 'onsale');
var curPf = isEdit ? (Number(link.platform_id) || 0) : (Number(S.pf) || 0);
var pfOpts = '<option value="0">（不归平台）</option>' + (S.platforms || []).map(function (p) {
return '<option value="' + esc(String(p.id)) + '"' + (Number(p.id) === curPf ? ' selected' : '') + '>' + esc(String(p.name || ('平台#' + p.id))) + '</option>';
}).join('');
var stOpts = ['onsale', 'sold', 'offdown', 'broken', 'check'].map(function (k) {
return '<option value="' + k + '"' + (curStatus === k ? ' selected' : '') + '>' + statusLabel(k) + '</option>';
}).join('');
var m = document.createElement('div');
m.className = 'modal-mask';
m.id = 'extLinkFormMask';
m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="' + (isEdit ? '编辑外链' : '新增外链') + '">' +
'<button type="button" class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">' + (isEdit ? '编辑外链' : '新增外链') + '</h2>' +
'<div class="form">' +
'<label for="extlFpf">所属平台（可不选）</label>' +
'<select class="input" id="extlFpf">' + pfOpts + '</select>' +
'<label for="extlFurl">外链地址（必填）</label>' +
'<input class="input" id="extlFurl" maxlength="1200" placeholder="https://" value="' + esc(isEdit ? (link.url || '') : '') + '">' +
'<label for="extlFback">备用链接</label>' +
'<input class="input" id="extlFback" maxlength="1200" placeholder="https://" value="' + esc(isEdit ? (link.url_backup || '') : '') + '">' +
'<label for="extlFtitle">标题</label>' +
'<input class="input" id="extlFtitle" maxlength="300" value="' + esc(isEdit ? (link.title || '') : '') + '">' +
'<label for="extlFcover">封面图地址</label>' +
'<input class="input" id="extlFcover" maxlength="1200" placeholder="https://" value="' + esc(isEdit ? (link.cover || '') : '') + '">' +
'<label for="extlFdesc">描述文字</label>' +
'<textarea class="input extl-ta" id="extlFdesc" maxlength="8000" rows="2">' + esc(isEdit ? (link.desc_text || '') : '') + '</textarea>' +
'<label for="extlFnote">备注</label>' +
'<textarea class="input extl-ta" id="extlFnote" maxlength="4000" rows="2">' + esc(isEdit ? (link.note || '') : '') + '</textarea>' +
'<label for="extlFstatus">状态</label>' +
'<select class="input" id="extlFstatus">' + stOpts + '</select>' +
'<p class="imp-err" id="extlFerr" role="alert" style="min-height:20px;margin:0 0 8px"></p>' +
'</div>' +
'<div class="modal-footer"><button type="button" class="modal-inner-btn" id="extlFsave" data-ico="save">' + (isEdit ? '保存' : '添加') + '</button>' +
'<button type="button" class="modal-close" data-x="1">取消</button></div>' +
'</div>';
document.body.appendChild(m);
S.formMask = m;
if (window.lockBodyScroll) window.lockBodyScroll(true);
else if (window.syncBodyLock) window.syncBodyLock();
requestAnimationFrame(function () {
m.classList.add('open');
var x = m.querySelector('.modal-close-x');
if (x) { try { x.focus({ preventScroll: true }); } catch (eF) { try { x.focus(); } catch (eF2) {} } }
});
upgradeSelects(m);
decorateScope(m);
m.addEventListener('click', function (e) {
if (e.target === m || (e.target.closest && e.target.closest('[data-x]'))) closeForm(true);
});
m.addEventListener('keydown', function (e) {
if (e.key !== 'Escape') return;
e.preventDefault(); e.stopPropagation();
closeForm(true);
}, true);
var urlEl = m.querySelector('#extlFurl');
var errEl = m.querySelector('#extlFerr');
var saveBtn = m.querySelector('#extlFsave');
var focusUrl = function () {
if (!urlEl) return;
try { urlEl.focus({ preventScroll: true }); } catch (e0) { try { urlEl.focus(); } catch (e1) {} }
};
if (urlEl) {
urlEl.addEventListener('input', function () { if (errEl) errEl.textContent = ''; });
}
saveBtn.addEventListener('click', function () {
if (saveBtn.__busy) return;
var url = String((urlEl && urlEl.value) || '').trim();
if (errEl) errEl.textContent = '';
if (!url) {
if (errEl) errEl.textContent = '外链地址不能为空';
toast('外链地址不能为空', 'error');
focusUrl();
return;
}
if (!/^https?:\/\//i.test(url)) {
if (errEl) errEl.textContent = '请填写完整网址';
toast('请填写完整网址', 'error');
focusUrl();
return;
}
var body = {
op: isEdit ? 'link.update' : 'link.add',
platform_id: Number((m.querySelector('#extlFpf') || {}).value) || 0,
url: url,
url_backup: String((m.querySelector('#extlFback') || {}).value || '').trim(),
title: String((m.querySelector('#extlFtitle') || {}).value || '').trim(),
cover: String((m.querySelector('#extlFcover') || {}).value || '').trim(),
desc_text: String((m.querySelector('#extlFdesc') || {}).value || '').trim(),
note: String((m.querySelector('#extlFnote') || {}).value || '').trim(),
status: String((m.querySelector('#extlFstatus') || {}).value || 'onsale')
};
if (isEdit) body.id = Number(link.id) || 0;
if (window.__btnBusy) window.__btnBusy(saveBtn);
apiPost(body).then(function (r) {
if (window.__btnIdle) window.__btnIdle(saveBtn);
if (r && r.ok) {
var warn = String(r.url_warn || '').trim();
toast(isEdit ? '已保存' : '已添加', 'success');
if (warn) toast(warn, 'info');
closeForm(true);
if (!isEdit) S.page = 1;
load();
} else {
var msg = (r && r.msg) || '保存失败';
if (errEl) errEl.textContent = msg;
toast(msg, 'error');
if (/链接|网址/.test(msg)) focusUrl();
}
});
});
}
function closeLedger() {
var m = S.mask;
if (!m) return;
S.mask = null;
S.reqSeq++;
if (S.formMask) { try { S.formMask.remove(); } catch (e0) {} S.formMask = null; }
if (S.qTimer) { clearTimeout(S.qTimer); S.qTimer = 0; }
m.classList.remove('open');
setTimeout(function () {
try { m.remove(); } catch (e1) {}
if (window.syncBodyLock) window.syncBodyLock();
}, 200);
}
function clearFilters() {
if (!S.mask) return;
S.pf = 0; S.status = ''; S.q = ''; S.page = 1;
var pf = S.mask.querySelector('#extlPf');
if (pf) { pf.value = '0'; try { if (window.__syncSelectDisplay) window.__syncSelectDisplay(pf); } catch (e0) {} }
var st = S.mask.querySelector('#extlSt');
if (st) { st.value = ''; try { if (window.__syncSelectDisplay) window.__syncSelectDisplay(st); } catch (e1) {} }
var q = S.mask.querySelector('#extlQ');
if (q) q.value = '';
load();
}
function openLedger() {
if (S.mask) return;
if (window.__permCan && !window.__permCan('external.view')) {
toast(window.__permWhy ? window.__permWhy('external.view') : '该功能未开放', 'info');
return;
}
S.platforms = []; S.links = []; S.counts = {}; S.total = 0; S.limit = 500; S.truncated = false;
S.pf = 0; S.status = ''; S.q = ''; S.page = 1; S.loadedOnce = false; S.pfSig = null; S.reqSeq = 0;
var m = document.createElement('div');
m.className = 'modal-mask';
m.id = 'extLinkMask';
m.innerHTML = '<div class="modal-box extl-box" role="dialog" aria-modal="true" aria-label="外链台账">' +
(window.__frag ? window.__frag.modalHead('外链台账') :
'<button type="button" class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><h2 class="modal-title">外链台账</h2>') +
'<p class="extl-intro">外链台账：集中登记外部平台上的资源链接，可搜索、筛选、点开跳转，还能检查链接是否还能打开。</p>' +
'<div class="extl-tools">' +
'<select id="extlPf" class="input extl-sel" aria-label="按平台筛选"><option value="0">全部平台</option></select>' +
'<select id="extlSt" class="input extl-sel" aria-label="按状态筛选">' +
'<option value="">全部状态</option>' +
'<option value="onsale">在售</option><option value="sold">已售出</option>' +
'<option value="offdown">已下架</option><option value="broken">链接失效</option>' +
'<option value="check">待核对</option>' +
'</select>' +
'<input id="extlQ" class="input extl-search" type="search" autocomplete="off" placeholder="搜标题、备注或链接" aria-label="搜索外链">' +
'<button type="button" class="row-btn btn-fit-soft" id="extlRefresh" data-perm="external.view" data-ico="refresh">刷新</button>' +
'<button type="button" class="row-btn btn-fit-soft" id="extlCheckPage" data-perm="external.edit" data-ico="check">巡检本页</button>' +
'<button type="button" class="btn-blue btn-inline" id="extlAdd" data-perm="external.add" data-ico="add">新增外链</button>' +
'</div>' +
'<div class="extl-trunc" id="extlTrunc" hidden></div>' +
'<div class="extl-body" id="extlBody">' + loadingHtml() + '</div>' +
'<div class="modal-footer"><button type="button" class="modal-close" data-x="1">关闭</button></div>' +
'</div>';
document.body.appendChild(m);
S.mask = m;
if (window.lockBodyScroll) window.lockBodyScroll(true);
else if (window.syncBodyLock) window.syncBodyLock();
requestAnimationFrame(function () {
m.classList.add('open');
var x = m.querySelector('.modal-close-x');
if (x) { try { x.focus({ preventScroll: true }); } catch (eF) { try { x.focus(); } catch (eF2) {} } }
});
upgradeSelects(m);
syncPerm(m);
decorateScope(m);
m.addEventListener('click', function (e) {
if (e.target === m || (e.target.closest && e.target.closest('[data-x]'))) closeLedger();
});
m.addEventListener('keydown', function (e) {
if (e.key !== 'Escape') return;
e.preventDefault(); e.stopPropagation();
closeLedger();
}, true);
var pfSel = m.querySelector('#extlPf');
if (pfSel) pfSel.addEventListener('change', function () {
S.pf = Number(this.value) || 0; S.page = 1; load();
});
var stSel = m.querySelector('#extlSt');
if (stSel) stSel.addEventListener('change', function () {
S.status = String(this.value || ''); S.page = 1; load();
});
var qEl = m.querySelector('#extlQ');
var runSearch = function () {
var v = String(qEl.value || '').trim();
if (v === S.q) return;
S.q = v; S.page = 1; load();
};
if (qEl) {
qEl.addEventListener('input', function () {
if (S.qTimer) clearTimeout(S.qTimer);
S.qTimer = setTimeout(function () { S.qTimer = 0; runSearch(); }, 250);
});
qEl.addEventListener('search', function () {
if (S.qTimer) { clearTimeout(S.qTimer); S.qTimer = 0; }
runSearch();
});
qEl.addEventListener('keydown', function (e) {
if (e.key !== 'Enter') return;
e.preventDefault();
if (S.qTimer) { clearTimeout(S.qTimer); S.qTimer = 0; }
runSearch();
});
}
var refBtn = m.querySelector('#extlRefresh');
if (refBtn) refBtn.addEventListener('click', function () {
if (permDeny(this)) return;
var b = this;
if (b.__busy) return;
if (window.__btnBusy) window.__btnBusy(b);
load().then(function (r) {
if (window.__btnIdle) window.__btnIdle(b);
if (r && r.ok) toast('已刷新', 'success');
else toast((r && r.msg) || '刷新失败', 'error');
});
});
var cpBtn = m.querySelector('#extlCheckPage');
if (cpBtn) cpBtn.addEventListener('click', function () { checkPage(this); });
var addBtn = m.querySelector('#extlAdd');
if (addBtn) addBtn.addEventListener('click', function () { if (permDeny(this)) return; openForm(null); });
var bodyEl = m.querySelector('#extlBody');
if (bodyEl) bodyEl.addEventListener('click', function (e) {
var clr = e.target.closest && e.target.closest('[data-extl-clear]');
if (clr) { clearFilters(); return; }
var rty = e.target.closest && e.target.closest('[data-extl-retry]');
if (rty) { load(); return; }
var btn = e.target.closest && e.target.closest('[data-extl]');
if (!btn || btn.disabled) return;
if (permDeny(btn)) return;
var row = btn.closest('.extl-row');
var id = row ? Number(row.getAttribute('data-id')) : 0;
var link = findLink(id);
if (!link) return;
var act = btn.getAttribute('data-extl');
if (act === 'open') openLink(link);
else if (act === 'check') checkOne(link, btn);
else if (act === 'edit') openForm(link);
else if (act === 'del') askDelete(link);
});
load();
}
document.addEventListener('click', function (e) {
var b = e.target && e.target.closest && e.target.closest('#openLinkLedgerBtn');
if (!b) return;
if (b.disabled || (b.classList && b.classList.contains('is-perm-off'))) return;
if (window.__permCan && !window.__permCan('external.view')) return;
e.preventDefault();
openLedger();
});
window.__openExtLedger = openLedger;
})();
