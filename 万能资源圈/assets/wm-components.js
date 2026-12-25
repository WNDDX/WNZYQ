(function () {
'use strict';
if (window.__wnSearchBox) return;


var SVG_X = '<svg class="sc-ico" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><use href="#wn-ico-xc"/></svg>';


function __wnSearchBox(input) {
if (!input || input.nodeType !== 1) return null;
if (input.dataset && input.dataset.wnSb === '1') return input.parentNode;
input.dataset.wnSb = '1';
try { input.type = 'text'; } catch (e) {}
if (!input.getAttribute('enterkeyhint')) input.setAttribute('enterkeyhint', 'search');

var cs = {};
try { cs = window.getComputedStyle(input); } catch (e) {}
var wrap = document.createElement('span');
wrap.className = 'wns-box';
wrap.style.position = 'relative';
wrap.style.display = 'inline-flex';
wrap.style.alignItems = 'stretch';

if (cs && cs.flex && cs.flex !== 'none') wrap.style.flex = cs.flex;
if (cs && cs.width && cs.width !== 'auto' && cs.flex === '0 1 auto') wrap.style.width = cs.width;
wrap.style.minWidth = '0';
if (cs && cs.marginLeft && cs.marginLeft !== '0px') wrap.style.marginLeft = cs.marginLeft;
if (cs && cs.marginRight && cs.marginRight !== '0px') wrap.style.marginRight = cs.marginRight;
if (cs && cs.alignSelf && cs.alignSelf !== 'auto') wrap.style.alignSelf = cs.alignSelf;

var parent = input.parentNode;
if (!parent) return null;
parent.insertBefore(wrap, input);
wrap.appendChild(input);

input.style.flex = '1 1 auto';
input.style.width = '100%';
input.style.minWidth = '0';
input.style.boxSizing = 'border-box';
var pr = cs && cs.paddingRight ? parseFloat(cs.paddingRight) : 0;
if (!(pr >= 30)) input.style.paddingRight = '30px';

var btn = document.createElement('button');
btn.type = 'button';
btn.className = 'search-clear';
btn.setAttribute('aria-label', '清除');
btn.innerHTML = SVG_X;
wrap.appendChild(btn);

function sync() { btn.classList.toggle('show', String(input.value || '').length > 0); }
input.addEventListener('input', sync);
input.addEventListener('change', sync);
btn.addEventListener('click', function () {
input.value = '';
sync();

try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {
var ev = document.createEvent('Event'); ev.initEvent('input', true, true); input.dispatchEvent(ev);
}
try { input.focus(); } catch (e) {}
});
sync();
return wrap;
}
window.__wnSearchBox = __wnSearchBox;


function __wnSearchAuto(root) {
root = root || document;
try {
var list = root.querySelectorAll('input[data-wn-search]:not([data-wn-sb])');
for (var i = 0; i < list.length; i++) __wnSearchBox(list[i]);
} catch (e) {}
}
window.__wnSearchAuto = __wnSearchAuto;


function __wnDelX(opts) {
opts = opts || {};
var b = document.createElement('button');
b.type = 'button';
b.className = opts.className || 'wn-del-x';
if (opts.id) b.id = opts.id;
b.setAttribute('aria-label', opts.label || '删除');
if (opts.title) b.title = opts.title;
b.innerHTML = '<svg class="wn-ico" width="14" height="14" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
if (opts.idx !== undefined && opts.idx !== null) b.dataset.idx = String(opts.idx);
var fn = opts.onAct || opts.onDelete;
if (typeof fn === 'function') b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); fn(e, b); });
return b;
}
window.__wnDelX = __wnDelX;


function __wnFoldBtn(opts) {
opts = opts || {};
var b = document.createElement('button');
b.type = 'button';
b.className = opts.className || 'wn-fold';
if (opts.id) b.id = opts.id;
b.setAttribute('aria-label', opts.label || '展开或收起');
b.setAttribute('aria-expanded', 'false');
b.innerHTML = '<svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
var target = opts.target || null;
function set(open) {
open = !!open;
b.__wnIsOpen = open;
if (target && target.classList) target.classList.toggle('is-open', open);
b.setAttribute('aria-expanded', open ? 'true' : 'false');
if (typeof opts.onToggle === 'function') opts.onToggle(open);
}
b.__wnSetOpen = set;
b.__wnIsOpen = false;
b.addEventListener('click', function (e) { if (e && e.preventDefault) e.preventDefault(); set(!b.__wnIsOpen); });
if (opts.open) set(true);
return b;
}
window.__wnFoldBtn = __wnFoldBtn;


function __wnFieldSet(host, cfg) {
if (!host) return null;
cfg = cfg || {};
var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
var g = function (k) { return cfg[k] || {}; };
function noteOf(o) {
if (!o.note) return '';
return '<span id="' + esc(o.id) + 'Note" style="display:block;margin-top:6px;font-size:12px;line-height:1.6;color:var(--text-light)">' + esc(o.note) + '</span>';
}
function row(o, extra) {
if (!o || !o.id) return '';
extra = extra || {};
var style = o.color ? (' style="border-color:' + esc(o.color) + '"') : '';
var dis = o.locked ? ' disabled aria-disabled="true"' + (o.note ? ' aria-describedby="' + esc(o.id) + 'Note"' : '') : '';
var inp = '<input class="input" id="' + esc(o.id) + '" maxlength="' + esc(o.maxlength || '') + '"' +
(extra.inputmode ? ' inputmode="' + esc(extra.inputmode) + '"' : '') +
' autocomplete="off" spellcheck="false"' + dis + style + ' placeholder="' + esc(o.placeholder || '') + '" />';
var body = extra.test
? '<div class="info-url-flex">' + inp + '<button type="button" class="row-btn info-test" data-test="' + esc(o.id) + '">测试链接</button></div>'
: inp;
return '<div class="info-url-row"><label for="' + esc(o.id) + '">' + esc(o.label || '') + '</label>' + body + noteOf(o) + '</div>';
}
var t = g('title'), qr = g('qr'), net = g('net'), sub = g('sub'), btn = g('btn'), url = g('url');
var html = '';
html += row(Object.assign({ label: '名称' }, t));
if (qr.imgId) {

var nInpQr = '<input class="input upfield-url" id="' + esc(net.id || '') + '" maxlength="' + esc(net.maxlength || '') + '" inputmode="url" autocomplete="off" spellcheck="false"' +
' aria-label="' + esc(net.label || '图片网络地址') + '" placeholder="' + esc(net.placeholder || '二维码图片地址') + '" />';
html += '<div class="upfield upfield--qr">' +
'<div class="upfield-pv info-qr-box">' +
'<img id="' + esc(qr.imgId) + '" loading="lazy" alt="' + esc(qr.alt || '二维码') + '" style="display:none" />' +
'<button type="button" class="info-qr-del" id="' + esc(qr.delId) + '" style="display:none" aria-label="删除二维码"><svg class="wn-ico" width="14" height="14" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<div class="upfield-empty" aria-hidden="true">+</div>' +
'</div>' +
'<div class="upfield-side">' + nInpQr +
'<button type="button" class="btn-blue upfield-btn" id="' + esc(qr.addId) + '"><span class="btn-lab">上传本地图片</span></button>' +
'<input type="file" id="' + esc(qr.fileId) + '" accept="image/*" style="display:none" />' +
'</div></div>';
} else {
html += row(Object.assign({ label: '图片网络地址' }, net), { inputmode: 'url' });
}
html += row(Object.assign({ label: '副标题' }, sub));
html += row(Object.assign({ label: '按键文字' }, btn));
html += row(Object.assign({ label: '跳转链接' }, url), { inputmode: 'url', test: !!url.test });
host.innerHTML = html;
return host;
}
window.__wnFieldSet = __wnFieldSet;


var FS = {
contact: {
title: { id: 'contactTitle', placeholder: '咨询客服', maxlength: 12, locked: true, note: '咨询客服名称固定不可修改' },
qr: { imgId: 'infoQrImgContact', alt: '咨询客服二维码', delId: 'infoQrDelContact', addId: 'infoQrAddContact', fileId: 'infoQrFileContact' },
net: { id: 'infoNetContact', placeholder: '二维码图片地址', maxlength: 500 },
sub: { id: 'contactSub', placeholder: '留空则不显示', maxlength: 24 },
btn: { id: 'contactBtn', placeholder: '咨询客服', maxlength: 8, color: 'var(--brand-green)' },
url: { id: 'infoUrlContact', placeholder: '留空则不显示跳转键', maxlength: 500, test: true }
},
group: {
title: { id: 'groupTitle', placeholder: '交流群聊', maxlength: 12 },
qr: { imgId: 'infoQrImgGroup', alt: '交流群聊二维码', delId: 'infoQrDelGroup', addId: 'infoQrAddGroup', fileId: 'infoQrFileGroup' },
net: { id: 'infoNetGroup', placeholder: '二维码图片地址', maxlength: 500 },
sub: { id: 'groupSub', placeholder: '留空则不显示', maxlength: 24 },
btn: { id: 'groupBtn', placeholder: '加入群聊', maxlength: 8, color: 'var(--blue1)' },
url: { id: 'infoUrlGroup', placeholder: '留空则不显示跳转键', maxlength: 500, test: true }
},
gzh: {
title: { id: 'gzhTitle', placeholder: '公众号讯', maxlength: 12 },
qr: { imgId: 'infoQrImgGzh', alt: '公众号二维码', delId: 'infoQrDelGzh', addId: 'infoQrAddGzh', fileId: 'infoQrFileGzh' },
net: { id: 'infoNetGzh', placeholder: '二维码图片地址', maxlength: 500 },
sub: { id: 'gzhSub', placeholder: '留空则不显示', maxlength: 24 },
btn: { id: 'gzhBtn', placeholder: '关注公众号', maxlength: 8, color: 'var(--brand-cyan)' },
url: { id: 'infoUrlGzh', placeholder: '留空则不显示跳转键', maxlength: 500, test: true }
},
edcontact: {
title: { id: 'edContactTitle', placeholder: '咨询客服', maxlength: 12 },
qr: { imgId: 'edContactQrImg', alt: '专属客服二维码', delId: 'edContactQrDel', addId: 'edContactQrAdd', fileId: 'edContactQrFile' },
net: { id: 'edContactNet', placeholder: '二维码图片地址', maxlength: 500 },
sub: { id: 'edContactSub', placeholder: '留空则不显示', maxlength: 24 },
btn: { id: 'edContactBtnText', placeholder: '咨询客服', maxlength: 8, color: 'var(--brand-green)' },
url: { id: 'fContactUrl', placeholder: '留空则不显示跳转键', maxlength: 500, test: false }
}
};
function __wnFieldBoot() {
try {
var hosts = document.querySelectorAll('[data-fs]');
for (var i = 0; i < hosts.length; i++) {
var k = hosts[i].getAttribute('data-fs');
if (FS[k] && !hosts[i].firstElementChild) __wnFieldSet(hosts[i], FS[k]);
}
} catch (e) {}
}
window.__wnFieldBoot = __wnFieldBoot;
try { __wnFieldBoot(); } catch (e) {}




function boot() { __wnSearchAuto(document); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();


if (window.MutationObserver) {
var mo = new MutationObserver(function (muts) {
for (var i = 0; i < muts.length; i++) {
var added = muts[i].addedNodes;
for (var j = 0; j < added.length; j++) {
var n = added[j];
if (!n || n.nodeType !== 1) continue;
if (n.matches && n.matches('input[data-wn-search]:not([data-wn-sb])')) __wnSearchBox(n);
else if (n.querySelector) __wnSearchAuto(n);
}
}
});
try { mo.observe(document.documentElement || document, { childList: true, subtree: true }); } catch (e) {}
}
})();
