/* admin-media.js —— 媒体与信息：上传、设置信息行、公告、预览
 注：v539 按"主要内容"改的名（原来是 admin-1..5，按行数切）。真正按功能拆分是另一件事，
 所以文件里仍可能有跨模块的代码，改之前先全文搜一下函数名。 */
/* v346 条1/12：后台按功能拆分 第4/5 段（由原 admin.js 物理切分；为支持拆分，已去掉最外层"圈屋"包裹，逻辑与拆分前一致） */
// ---------- R31（优化项7）：自有图仓上传 ----------
 // 选图 → 必要时压缩（png 保无损防二维码糊；jpg/webp 超 1.5MB 或图超 2000px 转 jpeg 0.85）→ 上传 → 回调返回链接
 // R304 P18（用户 09-30 02:00【上传封面时前端 canvas 自动生成小图】）：canvas 小图生成器——
 // 最大边 400px、webp、质量 0.8；失败回 null（调用方不阻塞原图上传）。全图仓上传入口（封面/
 // 图库/编辑器插图）统一走 uploadToBucket，图仓图片统一带小图。
 function makeThumbBlob(blob, cb) {
 if (!blob) { cb(null); return; }
 try {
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
 c.toBlob(function (tb) { cb(tb || null); }, 'image/webp', 0.8);
 } catch (e) { URL.revokeObjectURL(objUrl); cb(null); }
 };
 im.onerror = function () { URL.revokeObjectURL(objUrl); cb(null); };
 im.src = objUrl;
 } catch (e) { cb(null); }
 }
 window.__uploadToBucket = function (file) { return new Promise(function (res) { uploadToBucket(file, function (url) { res(url); }); }); }; /* v439 #79：压缩替换用（Promise 化暴露） */
 function uploadToBucket(file, cb, onProgress, task) { /* v351：第4参 task=队列任务句柄（可取消） */
 if (!file) return;
 /* v349：图片上传原来没有大小上限（视频和文件都有 25MB 硬限），
 选一张几百 MB 的图会一直转到超时为止。现在与视频/文件同口径：25MB 秒拒。 */
 var MAX_IMAGE_SIZE = 25 * 1024 * 1024;
 if (file.size > MAX_IMAGE_SIZE) {
 toast('图片太大，请压缩', 'error');
 if (cb) cb(null, 'size');
 return;
 }
 var isPng = file.type === 'image/png';
 var sizeMB = file.size / 1048576;
 var needCompress = (!isPng && sizeMB > 1.5) || sizeMB > 8;
 var send = function (fd) {
 var xhr = new XMLHttpRequest();
 if (task) task.xhr = xhr; /* v351：把请求句柄交给队列，取消=abort */
 if (onProgress) {
 xhr.upload.addEventListener('progress', function (e) {
 if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100));
 });
 }
 xhr.onload = function () {
 try {
 var res = JSON.parse(xhr.responseText);
 if (res && res.ok && res.url) cb(res.url, null, res.key); /* v353：钥匙一并回传，供遗留清理记账 */
 else { toast((res && (res.msg || res.error)) || '上传失败', 'error'); if (cb) cb(null, (res && (res.msg || res.error)) || '上传失败'); }
 } catch (e) { toast(window.T('upFail'), 'error'); if (cb) cb(null, '上传失败'); }
 };
 xhr.onerror = function () { window.__uploadXHR = null; toast(window.T('upFail'), 'error'); if (cb) cb(null, '上传失败'); };
 xhr.onabort = function () { window.__uploadXHR = null; }; /* v349：中止时清句柄，避免误停下一次上传 */
 xhr.open('POST', '/api/admin/upload-image');
 xhr.send(fd);
 };
 var go = function (blob) {
 var fd = new FormData();
 var name = file.name || ('upload.' + (String(file.type).split('/')[1] || 'png'));
 fd.append('file', blob, name);
 /* R304 P18：小图随原图同一请求提交（file2 字段，后端存为同目录 uuid_t.webp）；
 生成失败不阻塞原图上传 */
 makeThumbBlob(blob, function (tb) {
 if (tb) fd.append('file2', tb, (name.replace(/\.[^.]+$/, '') || 'upload') + '_t.webp');
 send(fd);
 });
 };
 if (!needCompress) { go(file); return; }
 /* R243 条33：PNG 走严格无损——canvas 重编码保持 PNG 格式、不缩尺寸（scale=1 原尺寸 1:1 重绘）、
 不降质量（无 quality 参数），逐像素与原图一致；与 JPG 压缩并存（非 PNG 仍走缩到 2000px + jpeg 0.85）；
 超 8MB 触发口径照旧（needCompress 判定未动）；重编码反而更大时回传原文件（原逻辑保留） */
 var img = new Image();
 var objUrl = URL.createObjectURL(file);
 img.onload = function () {
 try {
 var scale = isPng ? 1 : Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
 var w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
 var c = document.createElement('canvas');
 c.width = w; c.height = h;
 c.getContext('2d').drawImage(img, 0, 0, w, h);
 URL.revokeObjectURL(objUrl);
 c.toBlob(function (blob) {
 if (blob && blob.size < file.size) go(blob); else go(file);
 }, isPng ? 'image/png' : 'image/jpeg', isPng ? undefined : 0.85);
 } catch (e) { URL.revokeObjectURL(objUrl); go(file); }
 };
 img.onerror = function () { URL.revokeObjectURL(objUrl); go(file); };
 img.src = objUrl;
 }

 // R36：本地视频上传（与图片同一套自有存储）
 // R308：老板拍板视频硬限 25MB——选中瞬间秒拒，一个字节未传前弹提示
 function uploadVideoToBucket(file, cb, opts) {
 if (!file) return;
 var MAX_VIDEO_SIZE = 25 * 1024 * 1024;
 if (file.size > MAX_VIDEO_SIZE) {
 toast('视频过大，请压缩', 'error');
 return;
 }
 var fd = new FormData();
 fd.append('file', file, file.name || 'video.mp4');
 var xhr = new XMLHttpRequest();
 window.__uploadXHR = xhr;
 if (opts && opts.task) opts.task.xhr = xhr; /* v351：队列任务句柄 */
 if (opts && opts.onProgress) {
 xhr.upload.addEventListener('progress', function (e) {
 if (e.lengthComputable) opts.onProgress(Math.round(e.loaded / e.total * 100));
 });
 }
 xhr.onload = function () {
 window.__uploadXHR = null;
 try {
 var res = JSON.parse(xhr.responseText);
 if (res && res.ok && res.url) cb(res.url, res.note);
 else toast((res && (res.msg || res.error)) || '上传失败', 'error');
 } catch (e) { toast(window.T('upFail'), 'error'); }
 };
 xhr.onerror = function () { window.__uploadXHR = null; toast(window.T('upFail'), 'error'); };
 xhr.onabort = function () { window.__uploadXHR = null; };
 xhr.open('POST', '/api/admin/upload-video');
 xhr.send(fd);
 }

 // v320（用户 10-05 22:37）：文件上传——复用 IMAGE_BUCKET 通道，存到 files/ 目录
 function uploadFileToBucket(file, cb, onProgress, task) { /* v351：第4参 task */
 if (!file) return;
 var MAX_FILE_SIZE = 25 * 1024 * 1024;
 if (file.size > MAX_FILE_SIZE) { cb(null, 'size'); return; }
 var fd = new FormData();
 fd.append('file', file, file.name || 'file');
 var xhr = new XMLHttpRequest();
 if (task) task.xhr = xhr; /* v351：队列任务句柄 */
 if (onProgress) {
 xhr.upload.addEventListener('progress', function (e) {
 if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100));
 });
 }
 xhr.onload = function () {
 try {
 var res = JSON.parse(xhr.responseText);
 if (res && res.ok && res.url) cb(res.url, null, res.key);
 else cb(null, (res && (res.msg || res.error)) || '上传失败');
 } catch (e) { cb(null, '上传失败'); }
 };
 xhr.onerror = function () { cb(null, '上传失败'); };
 xhr.open('POST', '/api/admin/upload-file');
 xhr.send(fd);
 }

 // v320：格式化文件大小
 function fmtFileSize(b) {
 if (!b || b < 0) return '0 B';
 var units = ['B','KB','MB','GB'];
 var i = 0;
 while (b >= 1024 && i < units.length - 1) { b /= 1024; i++; }
 return (i === 0 ? b : b.toFixed(1)) + ' ' + units[i];
 }

 // v320：生成唯一文件卡 ID
 function genFileId() { return 'fc_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36); }

 // v320：构建文件卡 HTML（单文件或文件夹）
 // data 结构：{ id, type:'file'|'folder', name, url?, items:[{name,size,url,key}], isLink? }
 /* ===== v351：文件类型图标（全面覆盖）=====
 文档/表格/演示/图片/视频/音频/压缩包/代码/安装包/镜像/文本/种子都有专属色标，
 没列到的扩展名走默认蓝。 */
 var FC_EXT_COLOR = {
 pdf: '#e53935',
 doc: '#1565c0', docx: '#1565c0', rtf: '#1565c0',
 xls: '#2e7d32', xlsx: '#2e7d32', csv: '#2e7d32',
 ppt: '#e07b00', pptx: '#e07b00',
 png: '#8e44ad', jpg: '#8e44ad', jpeg: '#8e44ad', webp: '#8e44ad', gif: '#8e44ad', svg: '#8e44ad', bmp: '#8e44ad', ico: '#8e44ad',
 mp4: '#c2185b', mov: '#c2185b', avi: '#c2185b', webm: '#c2185b', mkv: '#c2185b', flv: '#c2185b',
 mp3: '#00838f', wav: '#00838f', flac: '#00838f', ogg: '#00838f', m4a: '#00838f', aac: '#00838f',
 zip: '#5d4037', rar: '#5d4037', '7z': '#5d4037', tar: '#5d4037', gz: '#5d4037', bz2: '#5d4037', iso: '#5d4037',
 txt: '#546e7a', md: '#546e7a', json: '#455a64', xml: '#455a64', html: '#455a64', htm: '#455a64', js: '#455a64', css: '#455a64',
 exe: '#455a64', msi: '#455a64', apk: '#2e7d32', dmg: '#5d4037', torrent: '#455a64', psd: '#1565c0', ai: '#e07b00'
 };
 function fcFileIconSvg(name) {
 var ext = (String(name || '').split('.').pop() || '').toLowerCase();
 var color = FC_EXT_COLOR[ext] || '#5c8aef';
 var label = ext ? ext.slice(0, 4).toUpperCase() : 'FILE';
 return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="flex:none">' +
 '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round"/>' +
 '<polyline points="14 2 14 8 20 8" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round"/>' +
 '<rect x="3.2" y="13" width="13.6" height="7.2" rx="1.4" fill="' + color + '"/>' +
 '<text x="10" y="18.3" text-anchor="middle" font-size="4.6" font-weight="700" fill="#fff" font-family="Arial,sans-serif">' + label + '</text></svg>';
 }
 function fcFolderIconSvg() {
 return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#f4a261" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
 }
 function fcLinkIconSvg() {
 return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#2e7d32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
 }
 /* 系统同款蓝色三角（与分类栏展开或收起同一颗） */
 function fcArrowSvg() {
 return '<svg class="fc-arrow-svg toggle-arrow" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" style="flex:none"><path d="M7 10l5 5 5-5z"/></svg>';
 }
 /* 系统同款红色 ×（与关闭键同一颗） */
 function fcXSvg() {
 return '<svg class="wn-ico" width="14" height="14" aria-hidden="true"><use href="#wn-ico-x"/></svg>';
 }
 /* v351 C3：同名自动改名——第一个重复的变【名称-1.后缀】，第二个变【名称-2.后缀】，绝不覆盖 */
 function fcUniqueName(name, taken) {
 if (!taken.has(name)) return name;
 var dot = name.lastIndexOf('.');
 var base = dot > 0 ? name.slice(0, dot) : name;
 var ext = dot > 0 ? name.slice(dot) : '';
 var i = 1;
 while (taken.has(base + '-' + i + ext)) i++;
 return base + '-' + i + ext;
 }
 function fcCollectNames(listEl) {
 var set = new Set();
 if (!listEl) return set;
 listEl.querySelectorAll(':scope > .file-folder-item > .fc-row-head > .fname, :scope > .file-folder-item > .fname').forEach(function (n) { set.add(n.textContent); });
 return set;
 }
 /* 文件夹统计：N 项，合计大小（递归） */
 function fcFolderStats(listEl) {
 var n = 0, total = 0;
 if (!listEl) return { n: 0, total: 0 };
 listEl.querySelectorAll('.file-folder-item').forEach(function (row) {
 if (row.classList.contains('is-folder')) return;
 n++;
 var s = row.getAttribute('data-size');
 if (s) total += Number(s) || 0;
 });
 return { n: n, total: total };
 }

 /* ===== v351：统一上传管理器（进度条 + 取消 + 重试，图片/视频/文件全走这里）=====
 用法：window.__upman.run(file, 'file'|'image'|'video', { onDone(url,key), onFail(msg), onCancel() })
 面板固定在右下角，每个文件一行：图标 + 名称 + 进度条（不显示百分比）+ 取消 ×，失败变【重试】。 */
 (function () {
 if (window.__upman) return;
 var host = null;
 var tasks = []; /* v353：在途任务登记，弹窗丢弃时统一掐断 */
 function ensureHost() {
 if (host) return host;
 host = document.createElement('div');
 host.className = 'upman-host';
 host.setAttribute('aria-live', 'polite');
 document.body.appendChild(host);
 return host;
 }
 function run(file, kind, opts) {
 opts = opts || {};
 var MAXS = { file: 25 * 1024 * 1024, image: 25 * 1024 * 1024, video: 25 * 1024 * 1024 };
 var box = ensureHost();
 var row = document.createElement('div');
 row.className = 'upman-row';
 row.innerHTML =
 '<div class="upman-ico">' + fcFileIconSvg(file && file.name) + '</div>' +
 '<div class="upman-main">' +
 '<div class="upman-name">' + escapeHtml((file && file.name) || '未命名') + '</div>' +
 '<div class="upman-bar"><i></i></div>' +
 '<div class="upman-state">上传中</div>' +
 '</div>' +
 '<button type="button" class="upman-cancel" title="取消上传">' + fcXSvg() + '</button>';
 box.appendChild(row);
 var bar = row.querySelector('.upman-bar > i');
 var state = row.querySelector('.upman-state');
 var done = false;
 var task = { xhr: null, retries: 0 };
 tasks.push(task); if (tasks.length > 120) tasks.splice(0, tasks.length - 120); 
 function finish(cls, txt) {
 done = true;
 row.classList.add(cls);
 if (state) state.textContent = txt;
 var b = row.querySelector('.upman-cancel');
 if (b) b.parentNode.removeChild(b);
 var barWrap = row.querySelector('.upman-bar');
 if (barWrap) barWrap.style.display = 'none';
 setTimeout(function () {
 row.classList.add('upman-out');
 setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 350);
 }, cls === 'upman-ok' ? 900 : 2600);
 }
 function start() {
 row.classList.remove('upman-err');
 if (state) state.textContent = '上传中'; /* busy-ok: 上传进度行的状态文字 <div class="upman-state">，不是按钮；进度条与【取消上传】键在旁边 */
 var onProgress = function (p) { if (bar) bar.style.width = Math.max(6, Math.min(100, p)) + '%'; };
 var cb = function (url, err, key) {
 if (done) return;
 if (url) {
 if (bar) bar.style.width = '100%';
 finish('upman-ok', '上传完成');
 if (opts.onDone) opts.onDone(url, key);
 } else {
 row.classList.add('upman-err');
 var msg = err === 'size' ? '超过 25MB，没传上' : (err || '上传失败');
 if (state) state.textContent = msg;
 /* A3：失败一键重试 */
 if (!row.querySelector('.upman-retry')) {
 var r = document.createElement('button');
 r.type = 'button'; r.className = 'upman-retry'; r.textContent = '重试';
 r.addEventListener('click', function () { start(); });
 row.insertBefore(r, row.querySelector('.upman-cancel'));
 }
 if (opts.onFail) opts.onFail(msg);
 }
 };
 if (kind === 'image') uploadToBucket(file, function (url) { cb(url, url ? null : '上传失败'); }, onProgress, task);
 else if (kind === 'video') uploadVideoToBucket(file, function (url, err) { cb(url, err); }, { onProgress: onProgress, task: task });
 else uploadFileToBucket(file, cb, onProgress, task);
 }
 row.querySelector('.upman-cancel').addEventListener('click', function () {
 if (done) return;
 try { if (task.xhr && task.xhr.abort) task.xhr.abort(); } catch (e) {}
 done = true;
 if (row.parentNode) row.parentNode.removeChild(row);
 if (opts.onCancel) opts.onCancel();
 });
 if (file && file.size > MAXS[kind] ) {
 /* A4：超大文件在这里就被拦下，面板里标红说明，不发起上传 */
 row.classList.add('upman-err');
 if (state) state.textContent = '超过 25MB，没传上';
 setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 2600);
 if (opts.onFail) opts.onFail('size');
 return null;
 }
 start();
 return task;
 }
 window.__upman = { run: run };
 /* v353：掐断全部在途上传（编辑弹窗丢弃内容时调用，防止传一半的文件白占额度） */
 window.__upmanAbortAll = function () {
 for (var i = 0; i < tasks.length; i++) {
 var t = tasks[i];
 try { if (t && t.xhr && t.xhr.readyState !== 4 && t.xhr.abort) t.xhr.abort(); } catch (e) {}
 }
 tasks.length = 0;
 };
 })();

 /* ===== v353：上传遗留防护——传了但最后没被用上的文件，自动追删，绝不白占存储额度 =====
 安全底线：追删走 /api/admin/cleanup-files，后端删前逐个核对全库引用，仍被任何资源引用的一律保留。 */
 window.__fcSweepKeys = function (keys) {
 try {
 keys = (keys || []).filter(Boolean).slice(0, 200);
 if (!keys.length) return;
 fetch('/api/admin/cleanup-files', {
 method: 'POST', credentials: 'include',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ keys: keys }), keepalive: true /* keepalive：关页瞬间也能把请求发出去 */
 }).catch(function () {});
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 window.__fcSweepEdit = function (mask) {
 try {
 if (!mask) mask = document.getElementById('editMask');
 /* ① 掐掉还在半路的上传（没传完的作废） */
 try { if (window.__upmanAbortAll) window.__upmanAbortAll(); } catch (e) {}
 /* ② 收集这次编辑里出现过的全部文件钥匙：行卡 data-key + 弹窗 HTML / 封面字段里的链接 */
 var html = '';
 try { html = mask ? mask.innerHTML : ''; } catch (e) {}
 try {
 /* v354：输入框的当前值是运行时赋的，不在 innerHTML 里——逐个拼进来（通用弹窗的链接/封面等） */
 if (mask) {
 var __ios = mask.querySelectorAll('input, textarea');
 for (var __i = 0; __i < __ios.length; __i++) html += '|' + (__ios[__i].value || '');
 }
 } catch (e) {}
 try {
 var _fi = document.getElementById('fImg');
 try { var _fd = document.getElementById('fDetail'); html += '|' + ((_fd && _fd.innerHTML) || ''); } catch (e) {} /* v353：产品正文编辑器显式入扫（双保险） */
 html += '|' + ((_fi && _fi.value) || '') + '|' + (window.__coverImages ? JSON.stringify(window.__coverImages()) : '');
 } catch (e) {}
 var seen = {}, m, RE = /(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/g;
 while ((m = RE.exec(html))) seen[m[0]] = true;
 window.__fcSweepKeys(Object.keys(seen));
 } catch (e) { if (window.__silent) window.__silent(e); }
 };
 /* 直接关页面/刷新时弹窗还开着（内存草稿随页面消失，内容等于全丢）→ 同样追删一把 */
 if (!window.__fcPagehideBound) {
 window.__fcPagehideBound = true;
 window.addEventListener('pagehide', function () {
 try {
 /* v354：任何还开着的上传弹窗（编辑/类型/通用输入）关页时统一追删；公告编辑器内容也一并核对 */
 var __ids = ['editMask', 'variantMask', 'inputMask'];
 for (var i = 0; i < __ids.length; i++) {
 var em = document.getElementById(__ids[i]);
 if (!em || !em.classList.contains('open')) continue;
 var __busy = document.getElementById('saveProductBtn');
 if (__ids[i] === 'editMask' && __busy && __busy.disabled) continue; /* 正在保存中，不追删 */
 window.__fcSweepEdit(em);
 }
 var sa = document.getElementById('setAnnouncement');
 if (sa && sa.innerHTML && /(?:images|videos|files)\//.test(sa.innerHTML)) {
 var __ak = {}, __am, __are = /(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/g, __ah = sa.innerHTML;
 while ((__am = __are.exec(__ah))) __ak[__am[0]] = true;
 window.__fcSweepKeys(Object.keys(__ak));
 }
 } catch (e) {}
 });
 }

 /* ===== v351：文件/文件夹卡（支持多级嵌套，默认收起，管理员/客户端双形态）===== */
 function buildFileCardHTML(data) {
 var id = escapeHtml(data.id || genFileId());
 var type = data.type || 'file';
 if (type === 'file') {
 var url = escapeHtml(data.url || '');
 var size = fmtFileSize(data.size || 0);
 var typeToggle = data.isLink ? '<button type="button" class="file-card-type-toggle" title="切换为文件夹链接" data-action="toggle-link-type">文</button>' : '';
 return '<div class="file-card-wrap" data-file-id="' + id + '" data-file-type="file" contenteditable="false">' +
 '<div class="file-card-header">' + (data.isLink ? fcLinkIconSvg() : fcFileIconSvg(data.name)) +
 '<span class="file-card-name" data-action="rename" title="点击以重命名">' + escapeHtml(data.name || '未命名') + '</span>' +
 '<span class="file-card-size">' + size + '</span>' + typeToggle +
 '<span class="fc-admin-only">' +
 '<button type="button" class="fc-btn" data-action="copy-link" title="复制链接">复制</button>' +
 '<button type="button" class="fc-btn" data-action="replace-file" title="替换文件">替换</button>' +
 '</span>' +
 '<button type="button" class="file-card-del fc-admin-only" title="删除" data-action="del-card">' + fcXSvg() + '</button></div>' +
 '<a href="' + url + '" target="_blank" rel="noopener noreferrer" style="display:none" data-dl></a></div>';
 }
 // folder（链接型走旧形态；上传型走嵌套结构）
 var isLink = !!data.isLink;
 var typeToggle2 = isLink ? '<button type="button" class="file-card-type-toggle" title="切换为文件链接" data-action="toggle-link-type">夹</button>' : '';
 var linkHidden = isLink ? '<a href="' + escapeHtml(data.url || '') + '" target="_blank" rel="noopener noreferrer" style="display:none" data-dl></a>' : '';
 var inner = isLink ? '' : fcKidsHTML(data.items || [], 0);
 return '<div class="file-card-wrap" data-file-id="' + id + '" data-file-type="folder" contenteditable="false">' +
 '<div class="file-card-header" data-action="toggle-folder">' + (isLink ? fcLinkIconSvg() : fcFolderIconSvg()) +
 '<span class="file-card-name" data-action="rename" title="点击以重命名">' + escapeHtml(data.name || '未命名') + '</span>' + typeToggle2 +
 '<button type="button" class="file-card-del fc-admin-only" title="删除" data-action="del-card">' + fcXSvg() + '</button>' +
 '<span class="fc-arrow fc-arrow-static" title="展开或收起">' + fcArrowSvg() + '</span></div>' +
 inner + linkHidden + '</div>';
 }

 /* 递归渲染一个条目（file 或 folder）；adminOnly 控制管理按键是否生成 */
 function fcItemHTML(node, level) {
 var isFolder = node.ftype === 'folder';
 if (!isFolder) {
 return '<div class="file-folder-item' + (node.oversize ? ' oversize' : '') + '" data-key="' + escapeHtml(node.key || '') + '" data-size="' + (node.size || 0) + '">' +
 fcFileIconSvg(node.name) +
 '<span class="fname">' + escapeHtml(node.name || '') + '</span>' +
 '<span class="fsize">' + (node.oversize ? '超 25MB 没传上' : fmtFileSize(node.size || 0)) + '</span>' +
 '<span class="fc-admin-only">' +
 '<button type="button" class="fc-btn" data-action="copy-item" title="复制链接">复制</button>' +
 '<button type="button" class="fc-btn" data-action="replace-item" title="替换文件">替换</button>' +
 '</span>' +
 '<button type="button" class="fremove fc-admin-only" title="删除" data-action="del-item">' + fcXSvg() + '</button></div>';
 }
 var kids = node.items || [];
 var stats = fcStatsOf(kids);
 var kidsHtml = '';
 if (kids.length) {
 for (var i = 0; i < kids.length; i++) kidsHtml += fcItemHTML(kids[i], level + 1);
 } else {
 kidsHtml = '<div class="fc-empty fc-admin-only">空文件夹，点右上【＋文件】放东西进来</div>';
 }
 return '<div class="file-folder-item is-folder" data-ftype="folder">' +
 '<div class="fc-row-head">' + fcFolderIconSvg() +
 '<span class="fname" data-action="rename" title="点击以重命名">' + escapeHtml(node.name || '未命名') + '</span>' +
 '<span class="fmeta">' + stats.n + ' 项' + (stats.total ? '，' + fmtFileSize(stats.total) : '') + '</span>' +
 '<span class="fc-admin-only">' +
 '<button type="button" class="fc-btn" data-action="add-file-here" title="往这个文件夹里加文件">＋文</button>' +
 '<button type="button" class="fc-btn" data-action="add-folder-here" title="在这个文件夹里补个子文件夹">＋夹</button>' +
 '</span>' +
 '<button type="button" class="fremove fc-admin-only" title="删除" data-action="del-item">' + fcXSvg() + '</button>' +
 '<button type="button" class="fc-arrow" data-action="toggle-kids" title="展开或收起">' + fcArrowSvg() + '</button>' +
 '</div>' +
 '<div class="file-folder-list fc-kids" style="display:none">' + kidsHtml +
 '<div class="fc-actions fc-admin-only">' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-file-here">新增文件</button>' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-folder-here">补文件夹</button>' +
 '</div>' +
 '</div></div>';
 }
 function fcKidsHTML(items, level) {
 /* v351：根列表默认收起（整卡只露标题行，与用户要求的【默认收起】一致） */
 var html = '<div class="file-folder-list" data-folder-list style="display:none">';
 for (var i = 0; i < items.length; i++) {
 var it = items[i] || {};
 html += fcItemHTML({ ftype: it.ftype || (it.items ? 'folder' : 'file'), name: it.name, size: it.size, key: it.key, oversize: it.oversize, items: it.items }, level);
 }
 html += '<div class="fc-actions fc-admin-only">' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-file-here">新增文件</button>' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-folder-here">补文件夹</button>' +
 '</div></div>';
 return html;
 }
 function fcStatsOf(kids) {
 var n = 0, total = 0;
 function walk(arr) {
 (arr || []).forEach(function (x) {
 if (!x) return;
 if (x.ftype === 'folder' || x.items) { walk(x.items); return; }
 n++; total += Number(x.size) || 0;
 });
 }
 walk(kids);
 return { n: n, total: total };
 }

 /* ===== v351：编辑器内文件卡管理（点击/改名/复制/替换/删除/展开收起/多级增删）===== */
 function bindFileCardManagement(editor) {
 if (!editor || editor.__fileBound) return;
 editor.__fileBound = true;
 editor.addEventListener('click', function (e) {
 var target = e.target;
 var card, row, list;

 // 删除整卡
 if (target.closest('[data-action="del-card"]')) {
 card = target.closest('.file-card-wrap');
 if (card) {
 /* v353：整卡删除时把卡里刚传还没保存的文件追删（后端核对引用） */
 try {
 var _ck = {}, _cm, _cre = /(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/g, _ch = card.outerHTML;
 while ((_cm = _cre.exec(_ch))) _ck[_cm[0]] = true;
 window.__fcSweepKeys(Object.keys(_ck));
 } catch (e) {}
 card.parentNode.removeChild(card);
 }
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 复制链接（整卡）
 if (target.closest('[data-action="copy-link"]')) {
 card = target.closest('.file-card-wrap');
 var a0 = card ? card.querySelector('a[data-dl]') : null;
 var u0 = a0 ? a0.getAttribute('href') : '';
 if (u0 && window.__shareCopyText) window.__shareCopyText(location.origin + u0, '') || window.__shareCopyText(u0, '');
 if (u0) toast(window.T('copied'), 'success'); else toast('文件还没上传', 'info');
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 替换文件（整卡）
 if (target.closest('[data-action="replace-file"]')) {
 card = target.closest('.file-card-wrap');
 fcPickAndReplace(card, null);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 链接卡类型切换
 if (target.closest('[data-action="toggle-link-type"]')) {
 card = target.closest('.file-card-wrap');
 if (card) {
 var curType = card.getAttribute('data-file-type') || 'file';
 var newType = curType === 'file' ? 'folder' : 'file';
 var nameSpan = card.querySelector('.file-card-name');
 var header = card.querySelector('.file-card-header');
 var toggleBtn = card.querySelector('[data-action="toggle-link-type"]');
 var a = card.querySelector('a[data-dl]');
 var url = a ? a.getAttribute('href') : '';
 card.setAttribute('data-file-type', newType);
 if (nameSpan) nameSpan.textContent = newType === 'folder' ? '文件夹链接' : '文件链接';
 if (toggleBtn) {
 toggleBtn.textContent = newType === 'folder' ? '夹' : '文';
 toggleBtn.title = newType === 'folder' ? '切换为文件链接' : '切换为文件夹链接';
 }
 var svg = header ? header.querySelector('svg') : null;
 if (svg) svg.outerHTML = fcLinkIconSvg(); // 链接卡统一用链接图标
 if (header) {
 if (newType === 'folder') header.setAttribute('data-action', 'toggle-folder');
 else header.removeAttribute('data-action');
 }
 }
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 改名（文件卡 / 文件夹卡 / 文件夹内文件与子文件夹都支持）
 var nameEl = target.closest('[data-action="rename"]');
 if (nameEl && !nameEl.querySelector('input')) {
 fcStartRename(nameEl);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 展开或收起（整卡 header 或 文件夹行右侧三角）
 if (target.closest('[data-action="toggle-folder"]') || target.closest('[data-action="toggle-kids"]')) {
 var head = target.closest('.file-card-header') || target.closest('.fc-row-head');
 card = head ? head.closest('.file-card-wrap') : null;
 var kids = head ? (head.closest('.file-folder-item') ? head.parentNode.querySelector(':scope > .file-folder-list') : card.querySelector('[data-folder-list]')) : null;
 if (kids) fcToggleKids(head, kids);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 删除文件夹内单个条目（文件或子文件夹）
 if (target.closest('[data-action="del-item"]')) {
 row = target.closest('.file-folder-item');
 if (row) {
 /* v353：删掉的行里若有刚传还没保存的文件，立即追删（后端核对引用，别处还在用就保留） */
 try {
 var _rk = {}, _mm, _re = /(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/g, _rh = row.outerHTML;
 while ((_mm = _re.exec(_rh))) _rk[_mm[0]] = true;
 window.__fcSweepKeys(Object.keys(_rk));
 } catch (e) {}
 var _pl = row.parentNode; row.parentNode.removeChild(row); if (_pl && _pl.classList.contains('file-folder-list')) fcRefreshMeta(_pl);
 }
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 复制链接（文件夹内文件行）
 if (target.closest('[data-action="copy-item"]')) {
 row = target.closest('.file-folder-item');
 var key = row ? (row.getAttribute('data-key') || '') : '';
 if (key && window.__shareCopyText) window.__shareCopyText(location.origin + '/files/' + key, '');
 if (key) toast(window.T('copied'), 'success'); else toast('文件还没上传', 'info');
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 替换文件（文件夹内文件行）
 if (target.closest('[data-action="replace-item"]')) {
 row = target.closest('.file-folder-item');
 if (row) fcPickAndReplace(null, row);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 往指定文件夹加文件（【＋文件】/【新增文件】共用）
 // 目标：按钮在文件夹行标题上 → 该文件夹自己的子列表；按钮在底部操作条上 → 所在列表
 if (target.closest('[data-action="add-file-here"]')) {
 var btn = target.closest('[data-action="add-file-here"]');
 var head0 = btn.closest('.fc-row-head');
 var list = head0 ? head0.parentNode.querySelector(':scope > .file-folder-list') : btn.closest('.file-folder-list');
 if (list) fcAddFilesInto(list, editor);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 // 在指定文件夹里补一个子文件夹（【＋夹】/【补文件夹】共用）
 if (target.closest('[data-action="add-folder-here"]')) {
 var btn2 = target.closest('[data-action="add-folder-here"]');
 var head1 = btn2.closest('.fc-row-head');
 var list2 = head1 ? head1.parentNode.querySelector(':scope > .file-folder-list') : btn2.closest('.file-folder-list');
 if (list2) fcAddFolderInto(list2);
 e.preventDefault(); e.stopPropagation();
 return;
 }
 });
 // 键盘 Delete 删整卡
 editor.addEventListener('keydown', function (e) {
 if (e.key !== 'Delete' && e.key !== 'Backspace') return;
 var sel = window.getSelection();
 if (!sel.rangeCount) return;
 var node = sel.getRangeAt(0).commonAncestorContainer;
 if (node.nodeType === 3) node = node.parentNode;
 var card = node.closest ? node.closest('.file-card-wrap') : null;
 if (card && card.parentNode) { card.parentNode.removeChild(card); e.preventDefault(); }
 });

 /* v351 B1：文件/文件夹直接拖进正文就传（拖到哪插到哪） */
 editor.addEventListener('dragover', function (e) {
 if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') === -1) return;
 e.preventDefault();
 editor.classList.add('fc-drop-hover');
 });
 editor.addEventListener('dragleave', function (e) {
 if (e.target === editor) editor.classList.remove('fc-drop-hover');
 });
 editor.addEventListener('drop', function (e) {
 if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
 e.preventDefault();
 editor.classList.remove('fc-drop-hover');
 /* 把光标挪到落点上：插入位置=松手的位置，不再只会插到文末 */
 try {
 var rng = document.caretRangeFromPoint
 ? document.caretRangeFromPoint(e.clientX, e.clientY)
 : (document.caretPositionFromPoint
 ? (function () { var p = document.caretPositionFromPoint(e.clientX, e.clientY); var r = document.createRange(); r.setStart(p.offsetNode, p.offset); return r; })()
 : null);
 if (rng && window.__rte) { window.__rte.editor = editor; window.__rte.range = rng; }
 } catch (err) {}
 /* 支持文件夹 Entry 的浏览器走递归读取（保留文件夹名）；不支持的直接传文件列表 */
 var hasEntry = false;
 try {
 for (var di = 0; di < e.dataTransfer.items.length; di++) {
 if (e.dataTransfer.items[di].webkitGetAsEntry) { hasEntry = true; break; }
 }
 } catch (err2) {}
 if (hasEntry) {
 fcReadDropped(e.dataTransfer.items, function (files, folderName) {
 if (files && files.length) processLocalFiles(files, editor, folderName);
 else toast('文件夹是空的', 'info'); /* v447：空目录原先静默无反应 */
 });
 } else {
 processLocalFiles(Array.prototype.slice.call(e.dataTransfer.files), editor, null);
 }
 });

 /* v351 B2：截图/复制的文件直接 Ctrl+V 粘贴即传 */
 editor.addEventListener('paste', function (e) {
 var dt = e.clipboardData;
 if (!dt || !dt.files || !dt.files.length) return;
 e.preventDefault();
 try {
 var sel = window.getSelection();
 if (sel && sel.rangeCount && window.__rte) { window.__rte.editor = editor; window.__rte.range = sel.getRangeAt(0).cloneRange(); }
 } catch (err) {}
 processLocalFiles(Array.prototype.slice.call(dt.files), editor, null);
 });
 }

 /* v351：加/删文件后刷新所属文件夹的【N 项，合计大小】 */
 function fcRefreshMeta(listEl) {
 var ownerRow = listEl.closest ? listEl.closest('.file-folder-item.is-folder') : null;
 if (!ownerRow) return;
 var st = fcFolderStats(listEl);
 var m = ownerRow.querySelector(':scope > .fc-row-head > .fmeta');
 if (m) m.textContent = st.n + ' 项' + (st.total ? '，' + fmtFileSize(st.total) : '');
 }
 /* 展开某一行所在的父级链（上传完成后让新文件露出来） */
 function fcExpandParents(node) {
 var p = node.parentNode;
 while (p && p !== document.body) {
 if (p.classList && p.classList.contains('fc-kids') && p.style.display === 'none') {
 p.style.display = 'block';
 var owner = p.parentNode ? p.parentNode.querySelector(':scope > .fc-row-head') : null;
 if (owner) fcSetArrow(owner, true);
 }
 p = p.parentNode;
 }
 }
 function fcSetArrow(head, open) {
 var arr = head ? head.querySelector('.fc-arrow-svg') : null;
 if (arr) arr.style.transform = open ? 'rotate(0deg)' : 'rotate(-90deg)';
 }
 function fcToggleKids(head, kids) {
 /* v370b：展开或收起与批量条同款——缓缓下拉/收合，不再瞬切 */
 var show = kids.style.display === 'none';
 fcSetArrow(head, show);
 if (show) {
 kids.style.display = 'block';
 kids.style.overflow = 'hidden';
 kids.style.transition = 'none';
 kids.style.maxHeight = '0px';
 kids.style.opacity = '0';
 void kids.offsetHeight;
 kids.style.transition = 'max-height var(--dur-mid) var(--ease-out), opacity var(--dur-mid) var(--ease-out)'; /* v413 条4：展开时长归一全站 0.18s（原 0.22s 散数） */
 kids.style.maxHeight = kids.scrollHeight + 'px';
 kids.style.opacity = '1';
 setTimeout(function () { kids.style.transition = ''; kids.style.maxHeight = 'none'; kids.style.overflow = ''; }, 240);
 } else {
 kids.style.overflow = 'hidden';
 kids.style.maxHeight = kids.scrollHeight + 'px';
 void kids.offsetHeight;
 kids.style.transition = 'max-height var(--dur-mid) var(--ease-out), opacity var(--dur-mid) var(--ease-out)'; /* v413 条4：收起同全站 0.18s */
 kids.style.maxHeight = '0px';
 kids.style.opacity = '0';
 setTimeout(function () { kids.style.display = 'none'; kids.style.transition = ''; kids.style.maxHeight = ''; kids.style.overflow = ''; kids.style.opacity = ''; }, 190);
 }
 }
 /* 点名字 → 原地变输入框，回车/失焦保存（文件和文件夹通用） */
 function fcStartRename(nameEl) {
 var oldName = nameEl.textContent;
 var inp = document.createElement('input');
 inp.type = 'text'; inp.value = oldName;
 inp.className = 'file-card-rename';
 nameEl.innerHTML = '';
 nameEl.appendChild(inp);
 try { inp.focus({ preventScroll: true }); } catch (e1) { inp.focus(); } inp.select(); /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 var save = function () { nameEl.textContent = inp.value.trim() || oldName; };
 inp.addEventListener('blur', save);
 inp.addEventListener('keydown', function (ev) {
 if (ev.key === 'Enter') { inp.blur(); }
 if (ev.key === 'Escape') { inp.value = oldName; inp.blur(); }
 });
 }
 /* 往指定列表里加文件：同名自动 -1/-2，上传走统一队列（进度/取消/重试） */
 function fcAddFilesInto(list, editor) {
 var inp = document.createElement('input');
 inp.type = 'file'; inp.multiple = true;
 inp.addEventListener('change', function () {
 var files = Array.prototype.slice.call(inp.files || []);
 if (!files.length) return;
 var taken = fcCollectNames(list);
 var addBtn = list.querySelector(':scope > .fc-actions');
 files.forEach(function (f) {
 var finalName = fcUniqueName(f.name, taken);
 taken.add(finalName);
 var oversize = f.size > 25 * 1024 * 1024;
 var row = document.createElement('div');
 row.className = 'file-folder-item' + (oversize ? ' oversize' : '');
 row.innerHTML = fcFileIconSvg(finalName) +
 '<span class="fname">' + escapeHtml(finalName) + '</span>' +
 '<span class="fsize">' + (oversize ? '超 25MB 没传上' : '上传中') + '</span>' +
 '<span class="fc-admin-only">' +
 '<button type="button" class="fc-btn" data-action="copy-item" title="复制链接">复制</button>' +
 '<button type="button" class="fc-btn" data-action="replace-item" title="替换文件">替换</button>' +
 '</span>' +
 '<button type="button" class="fremove fc-admin-only" title="删除" data-action="del-item">' + fcXSvg() + '</button>';
 if (addBtn) list.insertBefore(row, addBtn); else list.appendChild(row);
 fcRefreshMeta(list); /* v351：计数即时刷新 */
 if (oversize) return; /* A4：超大直接标红，不发起上传 */
 window.__upman.run(f, 'file', {
 onDone: function (url, key) {
 row.setAttribute('data-key', key || '');
 row.setAttribute('data-size', f.size);
 var s = row.querySelector('.fsize');
 if (s) s.textContent = fmtFileSize(f.size);
 fcExpandParents(row);
 fcRefreshMeta(list); /* v351：合计大小刷新 */
 },
 onFail: function () { row.classList.add('oversize'); }
 });
 });
 });
 inp.click();
 }
 /* 往指定列表里补一个空的子文件夹（默认收起），插进去直接改名 */
 function fcAddFolderInto(list) {
 var taken = fcCollectNames(list);
 var name = fcUniqueName('新建文件夹', taken);
 taken.add(name);
 var wrap = document.createElement('div');
 wrap.className = 'file-folder-item is-folder';
 wrap.setAttribute('data-ftype', 'folder');
 wrap.innerHTML =
 '<div class="fc-row-head">' + fcFolderIconSvg() +
 '<span class="fname" data-action="rename" title="点击以重命名">' + escapeHtml(name) + '</span>' +
 '<span class="fmeta">0 项</span>' +
 '<span class="fc-admin-only">' +
 '<button type="button" class="fc-btn" data-action="add-file-here" title="往这个文件夹里加文件">＋文</button>' +
 '<button type="button" class="fc-btn" data-action="add-folder-here" title="在这个文件夹里补个子文件夹">＋夹</button>' +
 '</span>' +
 '<button type="button" class="fremove fc-admin-only" title="删除" data-action="del-item">' + fcXSvg() + '</button>' +
 '<button type="button" class="fc-arrow" data-action="toggle-kids" title="展开或收起">' + fcArrowSvg() + '</button>' +
 '</div>' +
 '<div class="file-folder-list fc-kids" style="display:none">' +
 '<div class="fc-empty fc-admin-only">空文件夹，点右上【＋文件】放东西进来</div>' +
 '<div class="fc-actions fc-admin-only">' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-file-here">新增文件</button>' +
 '<button type="button" class="fc-btn fc-btn-strong" data-action="add-folder-here">补文件夹</button>' +
 '</div>' +
 '</div>';
 var addBtn = list.querySelector(':scope > .fc-actions');
 if (addBtn) list.insertBefore(wrap, addBtn); else list.appendChild(wrap);
 fcExpandParents(wrap);
 var nameEl = wrap.querySelector('.fname');
 if (nameEl) fcStartRename(nameEl);
 }
 /* 替换文件：整卡（data-dl 的 a）或文件夹内某一行 */
 function fcPickAndReplace(card, row) {
 var inp = document.createElement('input');
 inp.type = 'file';
 inp.addEventListener('change', function () {
 var f = inp.files && inp.files[0];
 if (!f) return;
 window.__upman.run(f, 'file', {
 onDone: function (url, key) {
 if (row) {
 /* v353：替换腾位置——旧文件若刚传未保存则追删（后端核对引用） */
 try { var _ok = row.getAttribute('data-key') || ''; if (_ok && _ok !== (key || '') && window.__fcSweepKeys) window.__fcSweepKeys([_ok]); } catch (e) {}
 row.setAttribute('data-key', key || '');
 row.setAttribute('data-size', f.size);
 var s = row.querySelector('.fsize');
 if (s) s.textContent = fmtFileSize(f.size);
 row.classList.remove('oversize');
 toast('文件已替换', 'success');
 } else if (card) {
 /* v353：整卡替换同理——旧链接钥匙追删（后端核对引用） */
 try { var _a0 = card.querySelector('a[data-dl]'); var _oh = _a0 ? (_a0.getAttribute('href') || '') : ''; var _om = _oh.match(/(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+/); if (_om && window.__fcSweepKeys) window.__fcSweepKeys([_om[0]]); } catch (e) {}
 var a = card.querySelector('a[data-dl]');
 if (a) a.setAttribute('href', url);
 var sz = card.querySelector('.file-card-size');
 if (sz) sz.textContent = fmtFileSize(f.size);
 toast('文件已替换', 'success');
 }
 }
 });
 });
 inp.click();
 }
 /* 递归读取拖拽进来的文件/文件夹（保留文件夹名） */
 /* v447：修复文件夹拖拽（历史遗留项）。
 原实现 pending 只按【顶层条目数】初始化，而每个文件都会 settle() 减一、目录读完
 （readEntries 返回空批）却从不减，导致两种故障：
 ① 目录里有多个文件时，第一批文件读完 pending 就归零 → 提前回调，只上传了部分文件；
 ② 纯目录（尤其空目录）时 pending 永不归零 → 回调永不到达 → 拖文件夹【没反应/报异常】。
 改为【活动任务计数】：进入一个条目 +1、完成 −1，归零才回调；目录本身也占一个任务直到读完，
 避免子项瞬时归零提前触发；每个异步分支都保证 release，并补 entry.file 的 error 回调
 （原实现缺失，单个文件读失败会永久挂起整个队列）。 */
 function fcReadDropped(dtItems, cb) {
 var entries = [];
 for (var i = 0; i < (dtItems ? dtItems.length : 0); i++) {
 var it = dtItems[i];
 if (it.kind === 'file') {
 var ent = it.webkitGetAsEntry && it.webkitGetAsEntry();
 if (ent) entries.push(ent);
 }
 }
 if (!entries.length) return; /* 调用方自行回退到 dataTransfer.files */
 var files = [], folderName = null, pending = 0, finished = false;
 function finish() {
 if (finished) return;
 finished = true;
 files.sort(function (a, b) { return (a.__folderName || '').localeCompare(b.__folderName || '') || a.name.localeCompare(b.name); });
 cb(files, folderName);
 }
 function release() { pending--; if (pending === 0) finish(); }
 function walk(entry, parent) {
 if (entry.isFile) {
 pending++;
 entry.file(function (f) {
 try { if (parent) f.__folderName = parent; files.push(f); } catch (e) {}
 release();
 }, function () { release(); }); /* 单个文件读失败不卡死队列 */
 } else if (entry.isDirectory) {
 pending++; /* 目录本身占一个任务，读到空批才释放 */
 if (!parent) folderName = entry.name;
 var reader = entry.createReader();
 var readBatch = function () {
 reader.readEntries(function (batch) {
 if (!batch.length) { release(); return; }
 batch.forEach(function (en) { walk(en, parent || entry.name); });
 readBatch();
 }, function () { release(); });
 };
 try { readBatch(); } catch (e) { release(); }
 } else { pending++; release(); }
 }
 entries.forEach(function (en) { walk(en, null); });
 if (pending === 0) finish(); /* 兜底：无可读条目 */
 }


 // v328（用户 10-06 15:37）：文件弹窗主控——极简设计：一行说明+链接框+上传按钮，无虚线框无二级菜单
 function setupFileDialog(editor) {
 if (!editor) return;
 /* v450（老板实拍：拖文件进【插入文件】弹窗，被全局兜底弹【请拖到编辑框里】——
 而弹窗自己的文案写着【也可直接拖文件/文件夹到弹窗】，说明承诺了却没接线，功能等于废的）。
 恢复弹窗级拖拽：投到弹窗上按本地文件处理，且优先于全局兜底（兜底见到 #inputMask 就闭嘴）。 */
 if (!window.__fileDropGuard) {
 window.__fileDropGuard = true;
 document.addEventListener('dragover', function (e) {
 if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1) e.preventDefault();
 });
 document.addEventListener('drop', function (e) {
 if (!(e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1)) return;
 e.preventDefault();
 var t = e.target;
 if (t && t.closest && t.closest('#inputMask')) return; /* 文件弹窗自己的 drop 负责，兜底不插手 */
 var inEditor = t && t.closest && t.closest('.rte-editor');
 if (!inEditor) toast('请拖到编辑框里', 'info');
 }, true);
 }
 window.__fileDropEditor = editor;
 var mask = document.getElementById('inputMask');
 if (mask && !mask.__wnFileDrop) {
 mask.__wnFileDrop = 1;
 var hasFiles = function (e) {
 return !!(e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1);
 };
 var setHot = function (on) {
 var box = mask.querySelector('.modal-box');
 if (box) box.classList.toggle('file-drop-hot', !!on);
 };
 mask.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); setHot(true); });
 mask.addEventListener('dragover', function (e) {
 if (!hasFiles(e)) return;
 e.preventDefault(); e.stopPropagation();
 try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
 setHot(true);
 });
 mask.addEventListener('dragleave', function (e) {
 if (!e.relatedTarget || !mask.contains(e.relatedTarget)) setHot(false);
 });
 mask.addEventListener('drop', function (e) {
 if (!hasFiles(e)) return;
 e.preventDefault(); e.stopPropagation();
 setHot(false);
 var ed = window.__fileDropEditor || editor;
 var dt = e.dataTransfer;
 var done = false;
 function take(files, folderName) {
 if (done) return;
 done = true;
 if (files && files.length) processLocalFiles(files, ed, folderName);
 else toast('文件夹是空的', 'info');
 }
 var hasEntry = false;
 try {
 for (var di = 0; di < dt.items.length; di++) { if (dt.items[di].webkitGetAsEntry) { hasEntry = true; break; } }
 } catch (err3) {}
 if (hasEntry) {
 fcReadDropped(dt.items, take);
 /* 兜底：Entry 读取被浏览器拒绝时退回普通文件列表，避免【拖了没反应】 */
 setTimeout(function () {
 if (done) return;
 var fl = dt.files;
 if (fl && fl.length) take(Array.prototype.slice.call(fl), null);
 else take([], null);
 }, 2000);
 } else {
 var fl2 = dt.files;
 if (fl2 && fl2.length) take(Array.prototype.slice.call(fl2), null);
 else take([], null);
 }
 });
 }
 showInput('插入文件',
 '粘贴网络链接，或点【上传本地文件】选择文件；也可直接把文件/文件夹拖进本弹窗',
 'https://',
 handleFileInsert(editor), '', 'file');
 }

 // v351：处理本地文件列表——先插卡（即时反馈），上传统一走队列（进度条/取消/重试）
 // folderName 有值表示来自文件夹选择器；null 表示普通多文件（自动打包成文件夹卡）
 function processLocalFiles(files, editor, folderName) {
 if (!files || !files.length) return;
 window.closeInput && window.closeInput();
 var items = Array.prototype.slice.call(files).map(function (f) {
 return { file: f, name: f.name, size: f.size, oversize: f.size > 25 * 1024 * 1024 };
 });
 var pid = genFileId();
 /* 单文件 → 一张文件卡，先插"上传中"状态，传完原地补链接 */
 if (items.length === 1 && !folderName) {
 var it = items[0];
 rteInsert(editor, buildFileCardHTML({ id: pid, type: 'file', name: it.name, url: '', size: it.size }));
 var card = editor.querySelector('[data-file-id="' + pid + '"]');
 if (it.oversize) { /* A4：超大在队列面板里就标红说明，这里卡片同步打失败态 */
 if (card) { card.classList.add('fc-failed'); var sz0 = card.querySelector('.file-card-size'); if (sz0) sz0.textContent = '超 25MB 没传上'; }
 return;
 }
 window.__upman.run(it.file, 'file', {
 onDone: function (url, key) {
 if (!card) return;
 var a = card.querySelector('a[data-dl]'); if (a) a.setAttribute('href', url);
 var sz = card.querySelector('.file-card-size'); if (sz) sz.textContent = fmtFileSize(it.size);
 toast('文件已插入', 'success');
 },
 onFail: function () { if (card) card.classList.add('fc-failed'); }
 });
 return;
 }
 /* 多文件 / 文件夹 → 文件夹卡（默认收起，传完自动展开）；同名自动 -1/-2 */
 var taken = new Set();
 var kids = items.map(function (x) {
 var nm = fcUniqueName(x.name, taken); taken.add(nm);
 return { ftype: 'file', name: nm, size: x.size, key: '', oversize: x.oversize };
 });
 rteInsert(editor, buildFileCardHTML({ id: pid, type: 'folder', name: folderName || ('文件包（' + items.length + ')'), items: kids }));
 var fcard = editor.querySelector('[data-file-id="' + pid + '"]');
 var rows = fcard ? fcard.querySelectorAll('.file-folder-item:not(.is-folder)') : [];
 items.forEach(function (it, idx) {
 var row = rows[idx];
 if (!row) return;
 if (it.oversize) return; /* 已在卡上标红 */
 window.__upman.run(it.file, 'file', {
 onDone: function (url, key) {
 row.setAttribute('data-key', key || '');
 row.setAttribute('data-size', it.size);
 var s = row.querySelector('.fsize');
 if (s) s.textContent = fmtFileSize(it.size);
 fcExpandParents(row);
 },
 onFail: function (msg) {
 row.classList.add('oversize');
 var s2 = row.querySelector('.fsize');
 if (s2) s2.textContent = msg === 'size' ? '超 25MB 没传上' : '上传失败';
 }
 });
 });
 }


 // v321（用户 10-05 23:38）：自动判断链接类型——网盘域名→文件夹卡，文件扩展名→文件卡，默认文件卡
 function detectLinkType(url) {
 var u = (url || '').toLowerCase();
 // 常见网盘/分享域名清单（可维护）
 var folderDomains = [
 'pan.baidu.com',
 'alipan.com', 'aliyundrive.net', 'aliyundrive.com',
 'lanzou', 'lanzouw.com', 'lanzoux.com', 'lanzoui.com',
 '123pan.com', '123pan.cn',
 'pan.quark.cn', 'quark.cn',
 'cowtransfer.com',
 'wenshushu.cn',
 'cloud.189.cn',
 'pan.xunlei.com',
 'yun.139.com',
 'www.jianguoyun.com',
 'mega.nz',
 'drive.google.com',
 'onedrive.live.com',
 'sharepoint.com',
 'dropbox.com',
 'terabox.com',
 'mediafire.com',
 'megaup.net',
 'zippyshare.com',
 'uploadgig.com',
 'rapidgator.net',
 'nitroflare.com',
 'katfile.com',
 'scribd.com'
 ];
 var isFolder = false;
 for (var i = 0; i < folderDomains.length; i++) {
 if (u.indexOf(folderDomains[i]) !== -1) { isFolder = true; break; }
 }
 // 兜底： lanzou 系列子域名通配（lanzou[a-z]*.com）
 if (!isFolder && /lanzou[a-z]*\.com/.test(u)) isFolder = true;
 if (isFolder) return 'folder';
 // 常见文件扩展名
 var fileExts = /\.(pdf|zip|rar|7z|tar|gz|bz2|xz|mp4|mp3|avi|mkv|mov|wmv|flv|doc|docx|xls|xlsx|ppt|pptx|txt|rtf|apk|exe|dmg|pkg|ipa|iso|img|torrent|csv|json|xml|html|htm|js|css|png|jpg|jpeg|gif|webp|svg|psd|ai|eps|woff|woff2|ttf|otf|eot|md|epub|mobi|azw3|fb2|djvu|chm|hlp|log|ini|cfg|conf|sql|py|java|c|cpp|h|hpp|cs|php|rb|go|rs|swift|kt|ts|jsx|tsx|vue|scss|less|sass|styl|coffee|lua|pl|sh|bat|cmd|ps1|vbs|wsf|reg|msi|msp|msm|mst|cab|dll|sys|drv|ocx|ax|tlb|olb|rll|mui|inf|cat|cer|crt|pfx|p12|pem|key|csr|crl|ocsp|tsa|sst|stl|spc|p7b|p7c|p7m|p7s|ps1xml|cdxml|xaml|baml|resx|resources|config|manifest|cfg|ini|inf|reg|cmd|bat|ps1|vbs|wsf|hta|msc|adp|ade|accdb|accdt|accdr|accdw|accde|mda|mde|adp|ade|dbf|db|mdb|sqlite|sqlite3|db3|s3db|sl3|nwdb|fdb|gdb|ib|myd|myi|frm|ibd|dbf|dbt|mdx|cdx|idx|ntx|db|sdf|mdb|accdb|odb|udl|dsn|qry|rqy|odc|udl|dac|dtsx|dbs|dbm|dbt|dbx|dbc|dbi|dbl|dbm|dbo|dbp|dbs|dbt|dbv|dbw|dbx|dby|dbz)$/i;
 if (fileExts.test(u)) return 'file';
 return 'file'; // 默认文件卡
 }

 // v321（用户 10-05 23:38）：文件弹窗——处理链接输入结果并插入编辑器（自动判断类型，无手动切换）
 function handleFileInsert(editor) {
 return function (val, done) {
 var url = (val || '').trim();
 if (!url) { if (done) done(); return; }
 var type = detectLinkType(url);
 var html = buildFileCardHTML({
 type: type,
 name: type === 'folder' ? '文件夹链接' : '文件链接',
 url: url,
 isLink: true,
 items: []
 });
 rteInsert(editor, html);
 toast('已插入', 'success');
 if (done) done();
 };
 }

 // 封面图【上传本地图片】按钮
 (function () {
 var btn = document.getElementById('fImgUpload');
 if (!btn) return;
 var inp = document.createElement('input');
 inp.type = 'file';
 inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
 inp.style.display = 'none';
 document.body.appendChild(inp);
 btn.addEventListener('click', function () { inp.value = ''; inp.click(); });
 inp.addEventListener('change', function () {
 var _origText = btn.textContent;
 btn.disabled = true;
 /* v351 A1-A3：封面图上传统一走队列面板（进度条/可取消/失败可重试） */
 window.__upman.run(inp.files && inp.files[0], 'image', {
 onDone: function (url) {
 btn.disabled = false;
 btn.textContent = '✓ 完成';
 btn.style.background = 'var(--green-strong)';
 setTimeout(function () { btn.textContent = _origText; btn.style.background = ''; }, 1200);
 fImg.value = url;
 if (typeof fImg.dispatchEvent === 'function') fImg.dispatchEvent(new Event('input'));
 toast('封面已上传', 'success');
 },
 onFail: function () { btn.disabled = false; btn.textContent = _origText; },
 onCancel: function () { btn.disabled = false; btn.textContent = _origText; }
 });
 });
 })();

 // R36：插入图片/视频统一弹窗（网络地址 + 右侧本地上传按钮共用一个输入框）
 function showMediaInput(kind, onInsert) {
 var isVideo = kind === 'video';
 showInput(isVideo ? '插入视频' : '插入图片',
 isVideo ? '粘贴网络视频地址，或点右侧按钮从电脑上传本地视频' : '粘贴网络图片地址，或点右侧按钮从电脑上传本地图片',
 isVideo ? 'https://域名/xx.mp4' : 'https://',
 function (url) {
 // R81：视频插入统一过这里做格式兼容预警（粘贴/上传全覆盖）；
 // 预警放在 onInsert 之后弹，避免被【视频已插入】提示反向覆盖
 // （R86：R83 的源头硬拦截方案已按用户要求回退）
 if (onInsert) onInsert(url);
 if (isVideo && url) warnVideoCompat(url);
 }, '', kind);
 }

 // R81：.mov/.avi/.wmv/.flv/.mkv 等格式在 Chrome/安卓/部分浏览器无法播放（线上感叹号占位问题的根因之一），
 // 插入时立即提醒管理员转 MP4 (H.264)
 // （R86：R83 曾升级为源头硬拦截 gateVideoInsert，已按用户要求回退为预警方案）
 function warnVideoCompat(url) {
 var m = (url || '').split('?')[0].toLowerCase().match(/\.([a-z0-9]+)$/);
 var ext = m ? m[1] : '';
 var risky = { mov: 1, avi: 1, wmv: 1, flv: 1, mkv: 1, m4v: 1, mpg: 1, mpeg: 1, ts: 1, '3gp': 1 };
 if (risky[ext]) {
 toast('已插入。注意：' + ext.toUpperCase() + ' 格式部分浏览器（Chrome/安卓）可能无法播放，建议转成 MP4 (H.264）', 'error');
 }
 }

 document.getElementById('detailRteImg').addEventListener('click', function () {
 showMediaInput('image', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<img src="' + url.replace(/"/g, '&quot;') + '" alt="" style="max-width:100%;border-radius:8px;" />';
 rteInsert(__rte.editor || document.getElementById('fDetail'), html);
 toast('图片已插入', 'success');
 });
 });

 document.getElementById('detailRteVideo').addEventListener('click', function () {
 showMediaInput('video', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<video src="' + url.replace(/"/g, '&quot;') + '" controls style="max-width:100%;border-radius:8px;"></video>';
 rteInsert(__rte.editor || document.getElementById('fDetail'), html);
 toast('视频已插入', 'success');
 });
 });

 // v320（用户 10-05 22:37）：插入文件或文件夹（详情编辑器）
 document.getElementById('detailRteFile').addEventListener('click', function () {
 setupFileDialog(__rte.editor || document.getElementById('fDetail'));
 });

 // 占位符显示/隐藏
 function updateRtePlaceholder() {
 if (!rteEditor.innerHTML || rteEditor.innerHTML === '<br>' || rteEditor.innerHTML === '<p><br></p>') {
 rteEditor.style.color = 'var(--ink-weak, #999)';
 } else {
 rteEditor.style.color = 'var(--ink-normal, #333)';
 }
 }
 rteEditor.addEventListener('input', updateRtePlaceholder);
 rteEditor.addEventListener('focus', updateRtePlaceholder);
 rteEditor.addEventListener('blur', updateRtePlaceholder);

 // ========== R256：封面多图轮播 ==========
(function () {
 var coverGallery = document.getElementById('coverGallery');
 var fImgInput = document.getElementById('fImg');
 var fImgPreview = document.getElementById('fImgPreview');
 var coverImages = []; // 当前编辑的封面图列表
 var selectedCoverIdx = 0; // 当前选中的小图索引

 // R266（用户 09-27 15:08）：缩略图先隐藏占座（opacity:0），load 成功才显示，
 // error 直接换占位符，杜绝 innerHTML 直接塞 src 导致的裸闪破损图标。
 // R271（用户 09-27 17:30）：封面图拖拽排序 + 第一张永远是主图。
 function renderCoverGallery() {
 if (!coverGallery) return;
 coverGallery.innerHTML = '';
 coverImages.forEach(function (url, idx) {
 var item = document.createElement('div');
 item.className = 'cg-item' + (idx === selectedCoverIdx ? ' active' : '');
 item.dataset.idx = idx;
 var img = document.createElement('img');
 img.alt = '封面图 ' + (idx + 1) + '（共 ' + coverImages.length + ' 张）'; /* v541：相册缩略图给出序号 */ 
 img.decoding = 'async';
 img.style.opacity = '0';
 img.onload = function () { img.style.opacity = '1'; };
 img.onerror = function () {
 /* R304 P18：小图 404 先回退原图，不能空图；原图也失败才走占位符 */
 var _orig = escapeHtml(url);
 if (url && img.getAttribute('src') !== _orig) { img.src = _orig; return; }
 img.style.opacity = '1'; item.classList.add('media-fail'); img.src = window.WN_MEDIA_FALLBACK;
 };
 /* v700（规范 9.9.3）：**只有确认存在小图才请求小图**。
 原来无条件 `thumbOf(url)`：存量旧图没有小图 → 每开一次编辑弹窗，图库每张封面都发一条
 注定 404 的 `_t.webp`（QA 实测 a445ca35-…_t.webp → 404 → 回退原图）。
 现在走公共判定 `__thumbIfKnown`（服务端 thumb / wnzyq_thumb_ok 清单），拿不到就直接请原图。 */
 var _thumbSrc = (window.__thumbIfKnown ? window.__thumbIfKnown(url) : thumbOf(url));
 /* R277：去掉编辑弹窗缩略图点击放大（老板要求保留右键预览大图即可，点击只保留选中行为） */
 item.appendChild(img);
 if (url) { img.src = escapeHtml(_thumbSrc || url); } else { img.style.opacity = '1'; item.classList.add('media-fail'); img.src = window.WN_MEDIA_FALLBACK; }
 if (idx === 0) {
 var mainBadge = document.createElement('span');
 mainBadge.className = 'cg-main';
 mainBadge.textContent = '封面图';
 item.appendChild(mainBadge);
 }
 var delBtn = document.createElement('button');
 delBtn.type = 'button';
 delBtn.className = 'cg-del';
 delBtn.title = '删除';
 delBtn.dataset.idx = idx;
 delBtn.innerHTML = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>'; /* R285 条17：× 文字符号换固定 SVG */
 item.appendChild(delBtn);
 // 拖拽把手（桌面 HTML5 drag + 移动 touch 长按拖拽）
 var dragBtn = document.createElement('span');
 dragBtn.className = 'cg-drag';
 dragBtn.title = '拖动排序';
 dragBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>';
 dragBtn.draggable = true;
 item.appendChild(dragBtn);
 // 点击选图 / 删除
 item.addEventListener('click', function (e) {
 if (e.target.classList.contains('cg-del')) {
 e.stopPropagation();
 deleteCoverImage(parseInt(e.target.dataset.idx));
 return;
 }
 if (e.target.classList.contains('cg-drag')) return;
 selectCoverImage(idx);
 });
 // HTML5 桌面拖拽
 dragBtn.addEventListener('dragstart', function (e) {
 e.dataTransfer.setData('text/plain', String(idx));
 item.classList.add('dragging');
 e.dataTransfer.effectAllowed = 'move';
 });
 dragBtn.addEventListener('dragend', function () {
 item.classList.remove('dragging');
 document.querySelectorAll('.cg-item').forEach(function (el) { el.classList.remove('drag-over'); });
 });
 item.addEventListener('dragover', function (e) {
 e.preventDefault();
 e.dataTransfer.dropEffect = 'move';
 item.classList.add('drag-over');
 });
 item.addEventListener('dragleave', function () {
 item.classList.remove('drag-over');
 });
 item.addEventListener('drop', function (e) {
 e.preventDefault();
 item.classList.remove('drag-over');
 var fromIdx = parseInt(e.dataTransfer.getData('text/plain'), 10);
 var toIdx = idx;
 if (isNaN(fromIdx) || fromIdx === toIdx) return;
 reorderCoverImages(fromIdx, toIdx);
 });
 // 移动 touch 长按拖拽
 bindCoverTouchDrag(item, dragBtn, idx);
 coverGallery.appendChild(item);
 });
 // + 添加占位框
 var addBtn = document.createElement('div');
 addBtn.className = 'cg-add';
 addBtn.textContent = '+';
 addBtn.title = '添加新图';
 addBtn.addEventListener('click', function () {
 // 点+ = 直接选中新图槽位，不弹窗
 selectedCoverIdx = coverImages.length;
 coverImages.push('');
 renderCoverGallery();
 updateFImgInput();
 try { fImgInput.focus({ preventScroll: true }); } catch (e1) { fImgInput.focus(); } /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 });
 coverGallery.appendChild(addBtn);
 }

 // R271：封面图数组重排，selectedCoverIdx 跟随同一张图
 function reorderCoverImages(fromIdx, toIdx) {
 if (fromIdx < 0 || fromIdx >= coverImages.length || toIdx < 0 || toIdx >= coverImages.length) return;
 var oldSel = selectedCoverIdx;
 var moved = coverImages.splice(fromIdx, 1)[0];
 coverImages.splice(toIdx > fromIdx ? toIdx : toIdx, 0, moved);
 // 选中态跟随移动：先算旧选中图的新位置
 if (oldSel === fromIdx) {
 selectedCoverIdx = toIdx > fromIdx ? toIdx : toIdx;
 } else if (fromIdx < toIdx) {
 if (oldSel > fromIdx && oldSel <= toIdx) selectedCoverIdx = oldSel - 1;
 } else {
 if (oldSel >= toIdx && oldSel < fromIdx) selectedCoverIdx = oldSel + 1;
 }
 renderCoverGallery();
 updateFImgInput();
 updateImgPreview();
 }

 // R271：移动 touch 长按拖拽封装
 function bindCoverTouchDrag(item, handle, idx) {
 var longTimer = null;
 var ghost = null;
 var startX = 0, startY = 0;
 var dragging = false;
 var moved = false;
 var startEl = null;
 var MOVE_THRESHOLD = 8;
 var LONG_PRESS_MS = 400;
 function clearTimer() { if (longTimer) { clearTimeout(longTimer); longTimer = null; } }
 function removeGhost() { if (ghost && ghost.parentNode) { ghost.parentNode.removeChild(ghost); } ghost = null; }
 function onTouchStart(e) {
 if (e.touches.length !== 1) return;
 var t = e.touches[0];
 startX = t.clientX; startY = t.clientY; moved = false; dragging = false; startEl = item;
 clearTimer();
 longTimer = setTimeout(function () {
 if (moved) return;
 dragging = true;
 item.classList.add('dragging');
 var rect = item.getBoundingClientRect();
 ghost = item.cloneNode(true);
 ghost.style.position = 'fixed';
 ghost.style.left = rect.left + 'px';
 ghost.style.top = rect.top + 'px';
 ghost.style.width = rect.width + 'px';
 ghost.style.height = rect.height + 'px';
 ghost.style.opacity = '0.85';
 ghost.style.zIndex = '99999';
 ghost.style.pointerEvents = 'none';
 ghost.classList.remove('dragging');
 document.body.appendChild(ghost);
 }, LONG_PRESS_MS);
 }
 function onTouchMove(e) {
 if (e.touches.length !== 1) { clearTimer(); return; }
 var t = e.touches[0];
 var dx = Math.abs(t.clientX - startX);
 var dy = Math.abs(t.clientY - startY);
 if (dx > MOVE_THRESHOLD || dy > MOVE_THRESHOLD) moved = true;
 if (!dragging) return;
 e.preventDefault();
 if (ghost) {
 var rect = item.getBoundingClientRect();
 ghost.style.left = (t.clientX - rect.width / 2) + 'px';
 ghost.style.top = (t.clientY - rect.height / 2) + 'px';
 }
 // 高亮下方元素
 var el = document.elementFromPoint(t.clientX, t.clientY);
 var target = el ? el.closest('.cg-item') : null;
 document.querySelectorAll('.cg-item').forEach(function (c) { c.classList.remove('drag-over'); });
 if (target && target !== item) target.classList.add('drag-over');
 }
 function onTouchEnd(e) {
 clearTimer();
 if (!dragging) { removeGhost(); item.classList.remove('dragging'); return; }
 dragging = false;
 item.classList.remove('dragging');
 var changed = e.changedTouches[0];
 var el = document.elementFromPoint(changed.clientX, changed.clientY);
 var target = el ? el.closest('.cg-item') : null;
 document.querySelectorAll('.cg-item').forEach(function (c) { c.classList.remove('drag-over'); });
 removeGhost();
 if (target && target !== item) {
 var toIdx = parseInt(target.dataset.idx, 10);
 if (!isNaN(toIdx)) reorderCoverImages(idx, toIdx);
 }
 }
 handle.addEventListener('touchstart', onTouchStart, { passive: true });
 handle.addEventListener('touchmove', onTouchMove, { passive: false });
 handle.addEventListener('touchend', onTouchEnd, { passive: true });
 handle.addEventListener('touchcancel', function () { clearTimer(); removeGhost(); item.classList.remove('dragging'); dragging = false; }, { passive: true });
 }

 // R279（老板 09-28 00:10）：点选缩略图不再整库重建——之前 selectCoverImage 也走
 // renderCoverGallery 全量 innerHTML 重建，每张缩略图 opacity:0→load→1 重走一遍 = 老板看到的"闪一下"。
 // 纯选中操作只切换 .active 类 + 同步链接输入框/预览；结构性变化（增删/重排/输入/上传）才需要重建。
 function selectCoverImage(idx) {
 selectedCoverIdx = idx;
 var items = coverGallery ? coverGallery.querySelectorAll('.cg-item') : [];
 items.forEach(function (el) {
 var i = parseInt(el.dataset.idx, 10);
 if (isNaN(i)) return;
 if (i === idx) el.classList.add('active'); else el.classList.remove('active');
 });
 updateFImgInput();
 updateImgPreview();
 }

 function deleteCoverImage(idx) {
 coverImages.splice(idx, 1);
 if (selectedCoverIdx >= coverImages.length) selectedCoverIdx = Math.max(0, coverImages.length - 1);
 if (coverImages.length === 0) selectedCoverIdx = 0;
 renderCoverGallery();
 updateFImgInput();
 updateImgPreview();
 }

 function updateFImgInput() {
 if (!fImgInput) return;
 var url = coverImages[selectedCoverIdx] || '';
 fImgInput.value = url;
 fImgInput.placeholder = selectedCoverIdx === 0 ? '请输入封面图链接' : '请输入图' + (selectedCoverIdx + 1) + '链接'; /* R285 条38：口径统一【动作+对象】 */
 }

 // R266（用户 09-27 15:08）：轮播图库的 updateImgPreview 复用共享 _safeSetPreview，
 // 消除与单图编辑路径的行为分叉，根治裸闪破损图标+alt【预览】。
 function updateImgPreview() {
 _safeSetPreview(document.getElementById('fImgPreview'), (coverImages[selectedCoverIdx] || '').trim(), { hideEmpty: true, noDebounce: true });
 }

 // 输入框实时同步到当前选中的图
 if (fImgInput) {
 fImgInput.addEventListener('input', function () {
 var url = fImgInput.value.trim();
 if (coverImages.length === 0) {
 coverImages.push(url);
 selectedCoverIdx = 0;
 } else {
 coverImages[selectedCoverIdx] = url;
 }
 renderCoverGallery();
 updateImgPreview();
 });
 }

 // 上传按钮：上传到当前选中的图槽位
 var fImgUploadBtn = document.getElementById('fImgUpload');
 if (fImgUploadBtn) {
 fImgUploadBtn.addEventListener('click', function () {
 // 复用现有图仓上传逻辑，但上传到当前选中的槽位
 __uploadToCoverSlot(selectedCoverIdx);
 });
 }

 function __uploadToCoverSlot(idx) {
 var input = document.createElement('input');
 input.type = 'file';
 input.accept = 'image/*';
 input.onchange = function () {
 var file = input.files[0];
 if (!file) return;
 var form = new FormData();
 form.append('file', file);
 toast('上传中', 'info');
 fetch('/api/upload', { method: 'POST', body: form, credentials: 'include' })
 .then(function (r) { return r.json(); })
 .then(function (res) {
 if (res && res.ok && res.url) {
 if (coverImages.length === 0 || idx >= coverImages.length) {
 if (idx >= coverImages.length) coverImages.push(res.url);
 else coverImages[idx] = res.url;
 } else {
 coverImages[idx] = res.url;
 }
 selectedCoverIdx = idx;
 renderCoverGallery();
 updateFImgInput();
 updateImgPreview();
 toast('上传成功', 'success');
 } else {
 toast(res.msg || '上传失败', 'error');
 }
 })
 .catch(function () { toast('上传失败，请更换文件', 'error'); });
 };
 input.click();
 }

 // 暴露全局方法供 openEdit / save 等调用
 window.__coverImages = function () { return coverImages; };
 window.__setCoverImages = function (arr) {
 coverImages = (arr || []).slice();
 selectedCoverIdx = 0;
 renderCoverGallery();
 updateFImgInput();
 updateImgPreview();
 };
 window.__coverMainImage = function () { return coverImages[0] || ''; };
 window.__renderCoverGallery = renderCoverGallery;
})();

// ========== 平台公告富文本编辑器 ==========
 var annEditor = document.getElementById('setAnnouncement');
 bindFileCardManagement(annEditor); // v328：文件卡管理事件绑定（此前零调用导致死按钮）
 var annTitleInput = document.getElementById('annTitleInput');
 var annListEl = document.getElementById('annList');
 var annEditLabel = document.getElementById('annEditLabel');
 var annDraftPending = false;
 var stateAnn = { list: [], raw: [], curId: null, loaded: false }; /* v439 #68：raw=全量（含软删），list=在编 */
 // 初始隐藏设置页中的公告编辑器（由"设置公告"弹窗承载）
 (function () { var _tb = document.getElementById('announcementRteToolbar'); if (_tb) _tb.style.display = 'none'; if (annEditor) annEditor.style.display = 'none'; var _ct0 = document.querySelector('.rte-count[data-for="setAnnouncement"]'); if (_ct0) _ct0.style.display = 'none'; })(); /* R215 条1：计数条同藏 */
 // R257：parseAnnouncements 已合并到 ui-common.js
 // 把当前编辑中的标题/内容写回列表
 function flushAnnEdit() {
 if (stateAnn._skipNextFlush) { stateAnn._skipNextFlush = false; return; } // R248：草稿恢复后的首次 flush 跳过——reload 后编辑器仍是旧默认内容，不跳过会把恢复的数据污染掉
 if (stateAnn.curId) {
 var cur = stateAnn.list.find(function (x) { return x.id === stateAnn.curId; });
 if (cur) { if (annEditor) cur.content = window.__rteClean(annEditor); } // R158：统一剥离×浮层再入内容
 }
 }
 // 渲染公告项列表（拖拽排序）
 /* v799（老板 12-12 原话：【公告设置里面点预览怎么跟实际的对不上】【预览效果也丑，灰边很大很丑】
 【点预览应该就是直接显示那个前台公告弹窗才对吧】【参考资源的预览效果，直接显示前台的效果，
 而不是弹窗里放着前台弹窗】）：照抄【资源预览】的范式，后台不再自绘一个像素的公告 DOM。
 老实现（v713）是后台自己造壳：白壳 + 灰底舞台 .pv-ann-stage + 底部关闭，把 __renderAnnBlock 塞进舞台里。
 实测与前台差三处：卡片被灰边挤窄 84px、卡片下面多 109px 纯灰空白、页签条与底部【确定】都没有 ——
 这就是老板说的"对不上"。现在改成全屏 iframe 直接嵌 /shop?preview=ann：
  → 载体 #annPreviewMask，与资源预览 #previewMask 同构（遮罩铺满视口 + iframe inset:0 + 骨架 + ×）；
  → iframe 里就是前台真实的 #annModal（真实页签条 / 真实正文 / 真实【确定】键），所见即访客所见；
  → 数据走 postMessage 整表 + focusId：编辑器里改完还没保存就能先看效果，且【点第 N 行就看第 N 条】
    （v713 记录缺陷②：以前永远显示 level===1 那条）。
 前提：iframe 同源，shop.js 的 __pvMode 已把"公告已读"写入全部掐掉（见 shop.js 的 __annMarkRead 护栏），
 否则每预览一次就会把老板自己前台的红点清一次。 */
 var __annPvBound = false; /* 事件只绑一次：反复打开预览不叠监听 */
 var __annPvSkelT = 0;     /* 骨架兜底定时器：前台万一没喊 wnzyq-ann-shown，也不能让骨架挂死 */
 var __annPvReadySeen = false; /* 这一次打开里，前台有没有喊过 wnzyq-ann-ready（喊过就不必在 load 里重复发） */
 var __annPvReturn = null; /* v799c：打开预览前焦点在哪（那颗【预览】按钮），关闭时还回去 */
 // 撤骨架（收到"公告真的画出来了"）：露出 iframe，× 交给前台弹窗自己的那颗
 function __annPvSkelEnd() {
  if (__annPvSkelT) { clearTimeout(__annPvSkelT); __annPvSkelT = 0; }
  var m = document.getElementById('annPreviewMask');
  if (!m) return;
  /* v799c：马上要把后台这颗 × 隐藏掉（打 .pv-loading 撤掉后它就没 display 了）。
     若焦点正停在它上面，浏览器会把焦点甩到 body —— 等于"键盘用户又被扔回后台页面顶部"，
     前面送焦点那一步就白做了。先把焦点落到遮罩自己身上，Tab 仍从这个弹窗里继续。 */
  var x = document.getElementById('annPreviewCloseX');
  if (x && document.activeElement === x) {
   try { m.focus({ preventScroll: true }); } catch (e0) { if (window.__silent) window.__silent(e0); }
  }
  m.classList.remove('pv-loading');
  m.classList.remove('pv-stalled');
 }
 // 兜底撤骨架（2.5s 没等到回执）：先补发一次数据，再露出 iframe，并保留后台这颗 × 当逃生口
 function __annPvStall() {
  if (__annPvSkelT) { clearTimeout(__annPvSkelT); __annPvSkelT = 0; }
  __annPvSend();
  var m = document.getElementById('annPreviewMask');
  if (m) { m.classList.remove('pv-loading'); m.classList.add('pv-stalled'); }
 }
 // 把【当前整张公告表 + 焦点 id】发给 iframe 里的前台
 function __annPvSend() {
  var m = document.getElementById('annPreviewMask');
  var fr = document.getElementById('annPreviewFrame');
  var p = window.__annPvPayload;
  if (!m || !fr || !p || !fr.contentWindow || !m.classList.contains('open')) return;
  try { fr.contentWindow.postMessage(p, location.origin); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 // 收预览：撤骨架、关遮罩、iframe 回空白页（里面的媒体/定时器随文档一起销毁），焦点还给触发预览的按钮
 function __annPvClose() {
  var m = document.getElementById('annPreviewMask');
  var fr = document.getElementById('annPreviewFrame');
  if (!m || !m.classList.contains('open')) return;
  __annPvSkelEnd();
  m.classList.remove('open');
  if (fr) { try { fr.src = 'about:blank'; } catch (e0) { if (window.__silent) window.__silent(e0); } }
  if (window.syncBodyLock) window.syncBodyLock();
  /* v799c（lead 口径）：焦点还给"触发预览的那颗按钮"——遮罩已经 display:none，此时聚焦是安全的。
     万一拿不到（面板被重画过、DOM 已换），就什么都别做，别硬塞给 body。 */
  var back = __annPvReturn;
  __annPvReturn = null;
  if (back && typeof back.focus === 'function') {
   try { back.focus({ preventScroll: true }); } catch (e1) { if (window.__silent) window.__silent(e1); }
  }
 }
 // 一次性绑定：× / 遮罩 / Esc / iframe load / 前台回执三类消息
 function __annPvBind() {
  if (__annPvBound) return;
  __annPvBound = true;
  var m = document.getElementById('annPreviewMask');
  var fr = document.getElementById('annPreviewFrame');
  var x = document.getElementById('annPreviewCloseX');
  if (!m || !fr) return;
  if (x) x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); __annPvClose(); });
  /* iframe 铺满整块遮罩，遮罩本身基本点不到；留着只为 iframe 还没画出内容的那一瞬 */
  m.addEventListener('click', function (e) { if (e.target === m) __annPvClose(); });
  /* ⚠ v799b 两条不变式（software-engineer-11 复核 C9 指出：现在的正确性靠文档顺序，很脆，写死在这）：
     ① `#annPreviewMask` 必须保持【文档里最后一个 .modal-mask】—— admin-shell.js 的文档级 Esc 处理器
        取 querySelectorAll('.modal-mask.open') 的最后一个当"顶层"，把新弹窗插到它后面，Esc 就会去关别人；
     ② 本弹窗的 × 不许挂 data-close —— 那颗 × 一旦带上 data-close，admin-shell 的 Esc 会走它的点击分支，
        等于 Esc 由别人代按。破坏 ② 的结果仍是"关预览"（幂等，不出错），破坏 ① 才是真出事。 */
  document.addEventListener('keydown', function (e) {
   if ((e.key === 'Escape' || e.keyCode === 27) && m.classList.contains('open')) __annPvClose();
  });
  /* iframe 文档 load 完补发一次数据——只在【前台没喊过 ready】时补，避免同一次打开被打开两遍（页签会闪一下） */
  fr.addEventListener('load', function () {
   if (!m.classList.contains('open')) return;
   if (!__annPvReadySeen) setTimeout(__annPvSend, 120);
   /* 兜底：2.5s 内没等到 wnzyq-ann-shown 也撤骨架，绝不让老板盯着一屏骨架 */
   if (__annPvSkelT) clearTimeout(__annPvSkelT);
   __annPvSkelT = setTimeout(__annPvStall, 2500);
  });
  window.addEventListener('message', function (ev) {
   /* 只认自己域下 iframe 的消息（file:// 下 origin 是 'null'，一并放过） */
   if (ev && ev.origin && ev.origin !== 'null' && ev.origin !== location.origin) return;
   var d = (ev && ev.data) || {};
   if (d.type === 'wnzyq-ann-ready') { __annPvReadySeen = true; __annPvSend(); return; } /* 前台脚本就绪 → 发数据 */
   if (d.type === 'wnzyq-ann-shown') { __annPvSkelEnd(); return; }                      /* 公告真画出来了 → 撤骨架 */
   if (d.type === 'wnzyq-ann-closed') { __annPvClose(); return; }                       /* 里面点了 ×/确定/遮罩 → 收预览 */
  });
 }
 function openAnnPreview(opener) {
  /* v799c（lead 口径：打开后把焦点送进遮罩、关闭还回原处）：
     opener 是行内那颗【预览】按钮（调用点已改成 openAnnPreview(pvBtn)）。
     Safari 点按钮不聚焦，只看 document.activeElement 会拿到 body，所以优先用传进来的 opener。 */
  __annPvReturn = (opener && typeof opener.focus === 'function') ? opener : (document.activeElement || null);
  flushAnnEdit();
  var list = (stateAnn && stateAnn.list) || [];
  /* 预览【当前选中的那条】；没选中就退回默认公告（level===1），再退回第一条 */
  var cur = null;
  for (var i = 0; i < list.length; i++) { if (list[i] && list[i].id === stateAnn.curId) { cur = list[i]; break; } }
  if (!cur) { for (var j = 0; j < list.length; j++) { if (list[j] && list[j].level === 1) { cur = list[j]; break; } } }
  if (!cur) cur = list[0] || null;
  if (!cur) { if (window.showToast) window.showToast('还没有公告可以预览', 'info'); else if (window.toast) window.toast('还没有公告可以预览', 'info'); return; }
  var mask = document.getElementById('annPreviewMask');
  var fr = document.getElementById('annPreviewFrame');
  if (!mask || !fr) { /* 新版 admin.html 没部署上时给一句诚实回执，绝不静默什么都不发生 */
   if (window.showToast) window.showToast('预览未就绪，请刷新', 'info'); else if (window.toast) window.toast('预览未就绪，请刷新', 'info');
   return;
  }
  __annPvBind();
  var focusId = (cur.id == null) ? '' : String(cur.id);
  /* 只带前台认识的字段（口径与 shop.js 的 wnzyq-ann-preview 分支一一对应） */
  window.__annPvPayload = {
   type: 'wnzyq-ann-preview',
   focusId: focusId,
   list: list.map(function (a) {
    return {
     id: a.id, title: String(a.title || ''), content: String(a.content || ''),
     hidden: Number(a.hidden) || 0, sort: Number(a.sort) || 0, level: Number(a.level) || 2
    };
   })
  };
  __annPvReadySeen = false; /* 新的一次打开：重新等前台的 ready 回执 */
  mask.classList.remove('pv-stalled'); /* 上一次可能走到兜底态，重新打开先清干净 */
  mask.classList.add('pv-loading'); /* 首帧盖骨架：iframe 现加载，前台脚本跑完之前是一次空白 */
  mask.classList.add('open');
  if (window.syncBodyLock) window.syncBodyLock();
  /* v799c：把焦点送进遮罩（优先那颗 ×）——否则键盘用户要 Tab 绕一整个后台页面才够得到关闭键。
    用 rAF 而不是同步：这一刻遮罩刚 add('open')，样式/布局还没落地，同步 focus 在部分浏览器会被吞掉。
      · 焦点先给后台那颗 ×（加载期它是唯一可点的逃生口）；
      · 若那句话没生效（极端情况下按钮不可聚焦），退一步聚焦遮罩本身（tabindex="-1"）；
      · 卡片出来后 × 会被隐藏，__annPvSkelEnd 里会把焦点接到遮罩上，不让它掉回 body。 */
  requestAnimationFrame(function () {
   try {
    var x = document.getElementById('annPreviewCloseX');
    if (x) x.focus({ preventScroll: true });
    if (document.activeElement !== x) mask.focus({ preventScroll: true });
   } catch (eF) { if (window.__silent) window.__silent(eF); }
  });
  /* 每次都重新导航：预览必须看到【此刻编辑器里的这一份】，复用上一次的 iframe 只会端出旧数据。
     ?ann= 让前台直达这条；focusId 再兜一次（未落库的新公告在接口数据里查不到，只能靠 postMessage）。 */
  fr.src = '/shop?preview=ann' + (focusId ? '&ann=' + encodeURIComponent(focusId) : '');
 }

 /* v780（老板：右键很多失效或与实际不符）——
    【置顶公告】原来按"置顶"两个字找按钮，可公告行只有【显示 / 预览 / 删除】三颗键，
    一颗叫"置顶"的都没有 → 点了没反应。这里给右键菜单一个真入口：
    把这条挪到【默认公告（level=1，永远第一）】之后的第 1 位，序号重排、列表重画，
    与拖拽排序用的是同一份 stateAnn.list / 同一个 renderAnnList，落库仍走弹窗的【确定】。 */
 window.__annPinTop = function (title) {
  var t = String(title || '').trim();
  if (!t) return { ok: false, msg: '这条公告没有标题，无法置顶' };
  var list = (stateAnn && stateAnn.list) || [];
  var idx = -1;
  for (var i = 0; i < list.length; i++) { if (String(list[i].title || '').trim() === t) { idx = i; break; } }
  if (idx < 0) return { ok: false, msg: '列表里找不到这条公告' };
  if (Number(list[idx].level) === 1) return { ok: false, msg: '默认公告本来就在最前' };
  /* 目标位：默认公告之后的第一位（没有默认公告就放最前） */
  var to = 0;
  for (var j = 0; j < list.length; j++) { if (Number(list[j].level) === 1) { to = j + 1; break; } }
  if (idx === to) return { ok: false, msg: '已经在最前' };
  var moved = list.splice(idx, 1)[0];
  list.splice(to > idx ? to - 1 : to, 0, moved);
  list.forEach(function (v, k) { v.sort = k + 1; });
  try { renderAnnList(); } catch (e0) { if (window.__silent) window.__silent(e0); }
  return { ok: true };
 };

 function renderAnnList() {
 // R256：清除公告列表骨架
 var _alBox = document.getElementById('annList'); if (_alBox) { var _als = _alBox.querySelectorAll('.ann-skel-item'); for (var i=0;i<_als.length;i++) _als[i].parentNode.removeChild(_als[i]); }
 /* v417 条1：高度平滑过渡——v416 的 minHeight 占位在 300ms 后释放=骨架→真实列表高度瞬跳
 （实测 583→634px 闪一下）。改【前量后切】：渲染前量旧高、渲染完量新高、max-height 过渡，
 弹窗开着才动画（后台重排不动）；全程零跳变 */
 var __h0 = annListEl ? annListEl.offsetHeight : 0;
 var _ah = __h0; if (_ah > 0) annListEl.style.minHeight = _ah + 'px'; annListEl.innerHTML = '';
 /* v540：公告也一页 20 条（idx 仍用全表下标，页内拖动排序不受影响） */
 var __annSize = window.LIST_PAGE_SIZE || 20;
 var __annTotal = stateAnn.list.length;
 var __annPages = Math.max(1, Math.ceil(__annTotal / __annSize));
 var __annP = Math.min(Math.max(1, parseInt(window.__annPage, 10) || 1), __annPages);
 window.__annPage = __annP;
 var __annFrom = (__annP - 1) * __annSize;
 stateAnn.list.slice(__annFrom, __annFrom + __annSize).forEach(function (a, __ai) {
 var idx = __annFrom + __ai;
 var item = document.createElement('div');
 item.className = 'ann-item' + (a.level === 1 ? ' primary' : '') + (a.id === stateAnn.curId ? ' ann-cur' : '');
 item.draggable = false; item.dataset.idx = idx; item.style.cursor = 'default';
 item.dataset.id = (a.id == null ? '' : String(a.id)); /* v793：右键【复制链接】要用真实公告 id 生成 ?ann= 直达链（未落库的条目留空串，菜单按"暂无公告链接"回执，不写 undefined） */
 var handle = document.createElement('span');
 handle.className = 'drag-handle'; handle.draggable = a.level === 1 ? false : true; handle.style.opacity = a.level === 1 ? '0.35' : '1'; handle.title = a.level === 1 ? '默认公告不可拖动' : '拖动排序';
 handle.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>';
 var txt = document.createElement('input'); txt.type = 'text'; txt.className = 'ann-title-input'; txt.readOnly = a.level === 1;
 /* v598（老板 11-10 第 9 条）：默认公告（level=1）的名字固定叫【公告】，不许被改成别的。 */
 txt.value = a.level === 1 ? '公告' : (a.title || '');
 /* v708：点标题框 = 选中这一条（轻量切换，不重渲染 → 不丢焦点）。原来只有 stopPropagation，
 结果是"改第 2 行标题、正文却写进上一条"，属静默改错对象（P0）。 */
 txt.addEventListener('click', function (e) { e.stopPropagation(); annSelectLight(a.id); });
 txt.addEventListener('focus', function () { annSelectLight(a.id); });
 txt.addEventListener('input', function () { a.title = this.value; });
 txt.addEventListener('change', function () { if (!this.value.trim()) { this.value = a.title = '（未命名公告）'; } if (annEditLabel) annEditLabel.textContent = '编辑公告：' + a.title; });
 // 公告隐藏状态由下方状态下拉框直接切换
 var sortEl = document.createElement('span'); sortEl.style.cssText = 'color:var(--text-faint);font-size:12px;min-width:40px;text-align:left;flex-shrink:0;'; /* v416 条8：排序标签 56→40px，与名称框同主行 */ sortEl.textContent = '排序：' + (idx + 1);
 // R82：显示/隐藏切换改用与编辑同款的胶囊按钮（点击直接切换），不再用下拉框
 var annStatusBtn = document.createElement('button');
 annStatusBtn.className = 'row-btn status-btn ' + (a.hidden ? 'status-hidden' : 'status-online');
 annStatusBtn.textContent = a.hidden ? '隐藏' : '显示';
 annStatusBtn.title = '点击切换为' + (a.hidden ? '显示' : '隐藏');
 annStatusBtn.addEventListener('click', function (e) { e.stopPropagation(); a.hidden = a.hidden ? 0 : 1; var _lab = this.querySelector('.btn-lab'); if (_lab) _lab.textContent = a.hidden ? '隐藏' : '显示'; else this.textContent = a.hidden ? '隐藏' : '显示'; this.classList.remove('status-online', 'status-hidden'); this.classList.add(a.hidden ? 'status-hidden' : 'status-online'); this.title = '点击切换为' + (a.hidden ? '显示' : '隐藏'); });
 if (window.__decorateBtn) window.__decorateBtn(annStatusBtn, a.hidden ? 'hide' : 'show', 2); /* v369 条1：空间不够收成图标（保底图标） */
 // 点击公告项整行即可选中编辑（无需单独编辑按钮）
 var pvBtn = document.createElement('button'); pvBtn.className = 'row-btn'; pvBtn.textContent = '预览'; pvBtn.title = '按访客看到的样式预览';
 pvBtn.addEventListener('click', function (e) { e.stopPropagation(); openAnnPreview(pvBtn); });
 var delBtn = document.createElement('button'); delBtn.className = 'row-btn danger'; delBtn.textContent = '删除';
 if (window.__decorateBtn) window.__decorateBtn(delBtn, 'del', 6); 
 delBtn.addEventListener('click', function (e) {
 e.stopPropagation();
 showConfirm('删除公告', '删除后可到回收站点中找回', function (closeConfirm) {
 closeConfirm();
 /* v439 #68：软删——打标记（对象引用同时在 raw 里，保存时随 raw 写回），从编辑列表剔除 */
 a.deleted = 1; a.deletedAt = new Date().toISOString();
 stateAnn.list = stateAnn.list.filter(function (x) { return x.id !== a.id; });
 if (stateAnn.curId === a.id) stateAnn.curId = null;
 if (!stateAnn.curId && stateAnn.list.length) { renderAnnList(); selectAnnItem(stateAnn.list[0].id); }
 else if (!stateAnn.list.length) clearAnnEdit();
 else renderAnnList();
 });
 });
 item.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.select-picker, .cat-picker, .cat-picker-panel, .cp-item, .cat-picker-display')) return; selectAnnItem(a.id); });
 item.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', idx); this.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
 item.addEventListener('dragend', function () { this.classList.remove('dragging'); document.querySelectorAll('.ann-item').forEach(function (el) { el.classList.remove('drag-over'); }); });
 item.addEventListener('dragover', function (e) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this.classList.add('drag-over'); });
 item.addEventListener('dragleave', function () { this.classList.remove('drag-over'); });
 item.addEventListener('drop', function (e) {
 e.preventDefault(); this.classList.remove('drag-over');
 var fromIdx = Number(e.dataTransfer.getData('text/plain'));
 var toIdx = idx;
 if (fromIdx === toIdx || isNaN(fromIdx)) return;
 if (toIdx === 0) toIdx = 1; /* v387 A2：FLIP 弹簧让位 */
 var _al = document.getElementById('annList') || item.parentNode;
 var _flip = (window.__motion && __motion.flipSnap) ? __motion.flipSnap(_al, '.ann-item') : null;
 var moved = stateAnn.list.splice(fromIdx, 1)[0];
 stateAnn.list.splice(toIdx > fromIdx ? toIdx - 1 : toIdx, 0, moved);
 stateAnn.list.forEach(function (v2, i) { v2.sort = i + 1; });
 renderAnnList();
 try { if (_flip) _flip(); } catch (e3) { if (window.__silent) window.__silent(e3); }
 });
 /* v357 条6：绑定分组——公告名+排序一组；显示/隐藏+删除一组 */
 var _agMain = document.createElement('span'); _agMain.className = 'ann-group ann-main-group';
 _agMain.appendChild(txt); _agMain.appendChild(sortEl);
 /* v381 条1：操作组复用分类行 .c-meta 折叠机制（显示/隐藏+删除默认收起，点右侧三角展开） */
 var _agAct = document.createElement('span'); _agAct.className = 'ann-group ann-act-group c-meta';
 _agAct.appendChild(annStatusBtn); _agAct.appendChild(pvBtn); _agAct.appendChild(delBtn);
 item.appendChild(handle); item.appendChild(_agMain); item.appendChild(_agAct);
 /* v381 条1：行尾注入与分类行完全同款的展开或收起蓝三角 */
 var fold = document.createElement('button');
 fold.type = 'button'; fold.className = 'cat-fold'; fold.title = '展开或收起'; fold.setAttribute('aria-label', '展开或收起');
 fold.innerHTML = '<svg class="toggle-arrow" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg>';
 fold.addEventListener('click', function (e) {
 e.stopPropagation();
 var _op = !item.classList.contains('cat-open');
 try { fold.setAttribute('aria-expanded', _op ? 'true' : 'false'); } catch (eA) {}
 /* v713（全站统一）：改走 window.__foldAnim（前量后切，两端都是真实 px）。
    原写法只写内联 maxHeight，而 admin.css 那层 `max-height:none !important` 会把它判死；
    那一层已拆，现在这段是真正生效的那一份。展开目标按真实内容量（v592：原来量到 15px，三个 30px 的键被裁一半）。 */
 var _ag = item.querySelector('.ann-act-group');
 if (_ag) {
 if (window.__foldAnim) window.__foldAnim(_ag, _op, function () { item.classList.toggle('cat-open', _op); }, { dur: 220, closedMaxHeight: 0 }); /* v737：240→220 全站统一 */
 else { item.classList.toggle('cat-open', _op); _ag.style.maxHeight = _op ? ((window.__foldHeight ? window.__foldHeight(_ag) : _ag.scrollHeight) + 'px') : '0px'; }
 } else { item.classList.toggle('cat-open', _op); }
 });
 item.appendChild(fold);
 annListEl.appendChild(item);
 });
 /* v540：翻页条（多于一页才显示；拖动排序只在当前页内进行） */
 if (__annTotal > __annSize) {
 var __apb = document.createElement('div');
 __apb.className = 'uni-pager';
 annListEl.appendChild(__apb);
 if (window.buildUniPager) {
 window.buildUniPager(__apb, {
 page: __annP, totalPages: __annPages, total: __annTotal, unit: '条',
 onPage: function (p7) { window.__annPage = p7; renderAnnList(); }
 });
 }
 }
 /* v417 条1：渲染完量新高，与旧高做 max-height 过渡（骨架→列表/增删行零跳变） */
 try {
 var __h1 = annListEl.offsetHeight;
 var __maskOpen = document.getElementById('annMask') && document.getElementById('annMask').classList.contains('open');
 if (__maskOpen && __h1 !== __h0 && __h0 > 0) {
 annListEl.style.overflow = 'hidden';
 annListEl.style.maxHeight = __h0 + 'px';
 void annListEl.offsetHeight;
 annListEl.style.transition = 'max-height var(--dur-mid) var(--ease-out)';
 annListEl.style.maxHeight = __h1 + 'px';
 setTimeout(function () { annListEl.style.transition = ''; annListEl.style.maxHeight = ''; annListEl.style.overflow = ''; annListEl.style.minHeight = ''; }, 240);
 } else if (annListEl) { annListEl.style.minHeight = ''; }
 } catch (e9) { if (window.__silent) window.__silent(e9); }
 }
 // 选中并加载某条公告到编辑区
 function selectAnnItem(id) {
 flushAnnEdit();
 var a = stateAnn.list.find(function (x) { return x.id === id; });
 if (!a) return;
 stateAnn.curId = id;
 if (annEditor) annEditor.innerHTML = a.content || '';
 if (annEditLabel) annEditLabel.textContent = '编辑公告：' + (a.title || '（未命名）');
 var _idxA = -1; for (var _ii = 0; _ii < stateAnn.list.length; _ii++) { if (stateAnn.list[_ii].id === id) { _idxA = _ii; break; } }
 document.querySelectorAll('.ann-item').forEach(function (el) { el.classList.toggle('ann-cur', Number(el.dataset.idx) === _idxA); });
 }
 /* v708（P0 修 B：改错对象）：点**标题框**就把该行设为"当前编辑项"，但**不重渲染列表**。
 为什么不能直接用 selectAnnItem：它内部会调 renderAnnList 重建所有行 → 正在输入的框被替换 → 焦点丢失
 （这大概就是当初给标题框加 stopPropagation 的原因）。这里只做三件事：把上一条正文写回、切 curId、
 换编辑器内容 + 更新标签/高亮；DOM 行原地不动，所以打字不会被打断。
 修的是这个真实用户流程：点第 2 行标题框改标题 → 直接在右边改正文 → 原来正文会写进"上一次选中的那条"（默认公告），
 而右上角标签显示的是第 2 行的标题 —— 用户看不出改错了。 */
 function annSelectLight(id) {
 if (!id || String(stateAnn.curId) === String(id)) return;
 var a = stateAnn.list.find(function (x) { return String(x.id) === String(id); });
 if (!a) return;
 try { flushAnnEdit(); } catch (e0) { if (window.__silent) window.__silent(e0); } /* 先把上一条的正文写回，正文只活在编辑器里 */
 stateAnn.curId = a.id;
 if (annEditor) annEditor.innerHTML = a.content || '';
 if (annEditLabel) annEditLabel.textContent = '编辑公告：' + (a.title || '（未命名）');
 var _ix = -1; for (var _k = 0; _k < stateAnn.list.length; _k++) { if (String(stateAnn.list[_k].id) === String(a.id)) { _ix = _k; break; } }
 document.querySelectorAll('.ann-item').forEach(function (el) { el.classList.toggle('ann-cur', Number(el.dataset.idx) === _ix); });
 }
 // 清空编辑区
 function clearAnnEdit() {
 flushAnnEdit();
 stateAnn.curId = null;
 if (annEditor) annEditor.innerHTML = '';
 if (annEditLabel) annEditLabel.textContent = '编辑公告';
 renderAnnList();
 }
 // R145：公告弹窗【取消】全量恢复——不止恢复数据层（R135 只恢复了 list+annMode，编辑器 DOM
 // 仍是草稿，重开瞬间/拉取失败时草稿可见，且 flushAnnEdit 会把草稿写回已恢复列表污染备份）。
 // 现在：备份列表 + 编辑器内容 + 显示频率 + 列表渲染 + 选中态 一次性全部回到已保存状态
 function annDiscard() {
 try { if (stateAnn._backup) { stateAnn.list = JSON.parse(JSON.stringify(stateAnn._backup)); stateAnn._backup = null; } } catch (e) { if (window.__silent) window.__silent(e); }
 annDraftPending = false; stateAnn.loaded = false;
 stateAnn.curId = null; // 置空选中，杜绝后续 flushAnnEdit 把编辑器草稿写回已恢复列表
 stateAnn._draftRestored = false; // R248：取消即回到已保存状态，清除草稿恢复标记
 stateAnn._stashed = false; // R257：取消/×=丢弃，无【恢复】一说，清暂存标记
 try { document.getElementById('annMode').value = stateAnn._modeSaved || 'always'; syncSelectDisplay(document.getElementById('annMode')); } catch (e) { if (window.__silent) window.__silent(e); }
 var _dl = null;
 try { _dl = stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0]; } catch (e) { if (window.__silent) window.__silent(e); }
 if (annEditor) annEditor.innerHTML = _dl ? (_dl.content || '') : '';
 if (annEditLabel) annEditLabel.textContent = _dl ? ('编辑公告：' + (_dl.title || '（未命名）')) : '编辑公告';
 try { renderAnnList(); } catch (e) { if (window.__silent) window.__silent(e); }
 try { document.getElementById('annMask').classList.remove('open'); } catch (e) { if (window.__silent) window.__silent(e); }
 try { window.__clearEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); } // R248：取消/×关闭时清除草稿
 }
 window.__annDiscard = annDiscard;
 // R257（老板 09-23 19:08）：点弹窗外关闭=暂存当前编辑（选中项+内容+频率留在内存态），
 // 重新打开自动恢复到离开时的样子；×/取消仍=丢弃（annDiscard 全量恢复已保存状态）。
 // 与 R248 的 localStorage 刷新保护并存：那是防自动刷新，这是主动关窗暂存，两套互不干扰。
 function annStash() {
 try { flushAnnEdit(); } catch (e) { if (window.__silent) window.__silent(e); } // 内容写回 stateAnn.list[curId]，选中项 curId / 频率 annMode 的 DOM 值原样保留
 stateAnn._stashed = true; // 供下次打开时恢复草稿（R274 去掉提示，恢复逻辑保留）
 try { document.getElementById('annMask').classList.remove('open'); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 window.__annStash = annStash;
 // 打开公告设置弹窗：把公告编辑器移入弹窗，并从服务器拉取最新公告
 document.getElementById('openAnnBtn').addEventListener('click', function () {
 var slot = document.getElementById('annEditorSlot');
 if (slot && slot.querySelector('#setAnnouncement') === null) {
 var _tb = document.getElementById('announcementRteToolbar');
 if (_tb) { _tb.style.display = ''; slot.appendChild(_tb); }
 if (annEditor) { annEditor.style.display = ''; slot.appendChild(annEditor); }
 /* R215 条1：字数计数条随编辑器一起搬进弹窗（此前留在设置页成【已输入 0 字】孤儿文案） */
 var _ct = document.querySelector('.rte-count[data-for="setAnnouncement"]');
 if (_ct) { _ct.style.display = ''; slot.appendChild(_ct); }
 }
 // 先立即打开弹窗，再后台拉取最新数据（避免网络延迟导致弹窗迟迟不出现）
 document.getElementById('annMask').classList.add('open');
 /* v587 用户 11-08（【公告设置那里的公告项感觉加载很久】）：
 原来只【先开弹窗再拉数据】，但列表区没有骨架——打开后左栏空白一秒多才出内容，
 看着像卡住了。样式 .ann-skel-item 早就定义了，却没有任何代码生成它。
 这里在首次加载时先铺三条骨架，renderAnnList 第一行会清掉。 */
 if (!stateAnn.loaded) {
 var _alSkel = document.getElementById('annList');
 if (_alSkel && !_alSkel.querySelector('.ann-item')) {
 var _sk = '';
 for (var _si = 0; _si < 3; _si++) {
 _sk += '<div class="ann-skel-item">'
 + '<span style="width:14px;height:14px;border-radius:4px;background:var(--bg-light,#eef2f7)"></span>'
 + '<span style="flex:1;height:14px;border-radius:4px;background:linear-gradient(90deg,var(--bg-light,#eef2f7) 55%,var(--sk-hi,#e3e9f2) 75%,var(--bg-light,#eef2f7) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></span>'
 + '</div>';
 }
 _alSkel.innerHTML = _sk;
 }
 }
 // R248：先尝试从 localStorage 草稿恢复（自动刷新保护）
 var _draftRestored = false;
 try { _draftRestored = window.__restoreEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); }
 if (_draftRestored && stateAnn.list && stateAnn.list.length) {
 try { renderAnnList(); if (stateAnn.curId) selectAnnItem(stateAnn.curId); else { var _dl0 = stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0]; if (_dl0) selectAnnItem(_dl0.id); } } catch (e) { if (window.__silent) window.__silent(e); }
 } else if (stateAnn.loaded && stateAnn.list.length) {
 // R248：若公告列表来自草稿恢复（load 后 200ms 定时器已消费草稿，此处 _draftRestored 为 false），
 // 优先选中恢复前的编辑项 curId，而非固定选默认公告
 // R257：点外暂存后重开——选中项恢复到离开时编辑的那条（stateAnn.curId 保留在内存），
 // 内容已由 annStash flush 进 list，selectAnnItem 载入即回到离开时的样子
 try { renderAnnList(); var _sel0 = (stateAnn.curId && stateAnn.list.some(function (x) { return x.id === stateAnn.curId; })) ? stateAnn.curId : ((stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0]).id); selectAnnItem(_sel0); } catch (e) { if (window.__silent) window.__silent(e); }
 /* v707（QA 实测 + 主理人批准）：这里原来还有 `stateAnn._draftRestored = false;`（R248 老代码，嵌在上面那行中间）
 和下一行的 `if (stateAnn._stashed) stateAnn._stashed = false;`（R274【重开即清】）。
 两个豁免标记在"重开面板"这一刻同时被清掉，而**重开本身就会触发一次 `GET /api/admin/settings`**
 （QA 实测计数 1→2，`if (!stateAnn.loaded)` 那道门拦不住，因为已经 loaded 过），
 于是紧随其后的回包把列表按服务器数据重建 → 暂存内容当场丢失。
 现在两处都不再清：标记只在"用户落定"（保存成功 / 取消丢弃）时解除。 */
 }
 /* v706c：这里**不再**清 `_draftRestored`。v706 曾在渲染后清它，等于给"晚回包的 settings"开了重建窗口
 （面板一开、标记被清、随后回包把恢复的内容顶掉，实测 SD83833 → 双十一…）。
 现在标记只在"用户落定"时解除：公告**保存成功**（本文件下方）与**取消/丢弃**（annDiscard 里已有），
 设置回包那一侧只负责"看到标记就跳过重建"，自己不消费（见 admin-shell.js 的重建分支）。 */
 if (!stateAnn.loaded) {
 api('admin/settings').then(function (res) {
 if (res && res.ok) {
 /* v707b（工程师实测：C 档结果**不稳定**，一次过一次不过 → 说明还有第二个未被保护的入口）：
 这里是 openAnnBtn 自己的 settings 拉取，回调**无条件**重建 list（下面两行），完全不看 `_holdList`。
 而"重开面板"这个动作本身就会走到这里（QA 实测重开时 GET 计数 1→2），于是它和 admin-shell 那条
 回包谁先谁后就决定成败 —— 谁后到谁把用户未落定的内容顶掉。这就是 C 档 flaky 的来源。
 两个入口必须同一套豁免：草稿恢复 / 暂存 / 面板开着 → 不重建 list（其余设置照常应用）。 */
 var _annMaskEl2 = document.getElementById('annMask');
 var _kit2 = window.__modalKit;
 var _heldHere = !!(stateAnn._draftRestored || stateAnn._stashed
 || (_kit2 && _kit2.stack ? _kit2.stack.indexOf(_annMaskEl2) >= 0
 : (_annMaskEl2 && _annMaskEl2.classList.contains('open'))));
 /* ★ 空列表必须先重建：否则"面板开着"这条豁免会让**首次打开**时因为 list 还是空而跳过重建，
    面板一片空白（实测过一次：C 档 list=[] 全挂，就是这么来的）。豁免的前提是"有东西可保护"。 */
 if (!(stateAnn.list && stateAnn.list.length)) _heldHere = false;
 /* ★ 必须把"面板开着"也算进来：实测 C 档 flaky 的真正原因是**竞态** ——
    打开面板时的这个 GET，响应可能在用户已经改了标题/正文**之后**才回来（hits 计数不增加，
    因为请求早就发出去了），于是回调把列表按服务器数据重建 → 用户刚打字的内容当场被抹掉。
    只看 `_draftRestored`/`_stashed` 挡不住这个时刻：那时候用户还没点弹窗外，两个标记都是 false。 */
 if (!_heldHere) {
 /* v439 #68：公告软删——raw 存全量（含 deleted，保存时写回），list 只留在编条目供编辑 */
 stateAnn.raw = window.parseAnnouncements(res.settings || {}, { sortLevel: true });
 stateAnn.list = stateAnn.raw.filter(function (x) { return !x.deleted; });
 if (!stateAnn.list.some(function (x) { return x.level === 1; })) stateAnn.list.unshift({ id: 'def', title: '公告', content: (res.settings || {}).announcement || '', hidden: 0, sort: 0, level: 1 });
 stateAnn._backup = JSON.parse(JSON.stringify(stateAnn.list));
 }
 /* 下面这些与 list 无关，**无论是否豁免都要应用**（频率/真值提示），否则豁免期间设置会停在旧值 */
 stateAnn.loaded = true;
 document.getElementById('annMode').value = (res.settings || {}).announcement_mode || 'always';
 syncSelectDisplay(document.getElementById('annMode')); // R166：同步自制下拉显示框
 if (window.__annModeHint) window.__annModeHint(); /* v543：真值回来了，把"现在选的是什么"重算一遍 */
 stateAnn._modeSaved = (res.settings || {}).announcement_mode || 'always'; // R135：记录已保存频率供丢弃恢复
 if (stateAnn.list.length) {
 /* 豁免时也重画一次：列表内容来自内存（未被顶掉），重画只是保证 DOM 与内存一致 */
 var _defAnn = stateAnn.list.find(function (x) { return x.level === 1; }) || stateAnn.list[0];
 if (_heldHere) { renderAnnList(); if (stateAnn.curId) selectAnnItem(stateAnn.curId); else selectAnnItem(_defAnn.id); }
 else { renderAnnList(); selectAnnItem(_defAnn.id); }
 } else { renderAnnList(); clearAnnEdit(); }
 }
 }).catch(function () {});
 }
 });
 // 添加公告（由事件委托统一调用，保证按钮始终可用）
 function addNewAnnouncement() {
 flushAnnEdit();
 var a = { id: Date.now(), title: '新公告', content: '', hidden: 0, sort: stateAnn.list.length + 1, level: 2 };
 stateAnn.list.push(a);
 renderAnnList();
 selectAnnItem(a.id);
 }
 /* ================= v543（清单第 19 条）：公告频率说人话 =================
 老板原话：老客户每天进来都被公告挡一次，不弹又怕漏通知。
 功能其实早就有（下面这个下拉四个选项），问题是"每次进入均弹出"是第一项、
 看着像唯一选择，老板不知道自己天天弹是因为选了它。这里只加一句人话说明：
 选了【每次弹】就直接告诉他代价，并给一颗一键改【每天一次】的键（点完自动保存，不用再找确定）。 */
 function annModeHint() {
 var sel = document.getElementById('annMode');
 var box = document.getElementById('annModeHint');
 if (!sel || !box) return;
 var v = sel.value || 'always';
 if (v === 'always') {
 box.innerHTML = '当前设置：每次进入资源页均弹出公告，同一访客一日内进入三次将被拦截三次。' +
 '<button type="button" class="row-btn ann-hint-btn" id="annToDaily">改为每日一次</button>';
 } else if (v === 'daily') {
 box.textContent = '当前设置：每日仅弹出一次，同一访客当日第二次进入不再弹出；未查看的公告，资源页顶栏【公告】按钮仍显示红点。';
 } else if (v === 'session') {
 box.textContent = '当前设置：每次打开仅弹出一次，刷新页面或重新打开浏览器后将再次弹出。';
 } else {
 box.textContent = '当前设置：不自动弹出。访客需点击资源页顶栏【公告】按钮查看。';
 }
 }
 window.__annModeHint = annModeHint;
 (function () {
 var sel = document.getElementById('annMode'), box = document.getElementById('annModeHint');
 if (!sel || !box) return;
 sel.addEventListener('change', annModeHint);
 box.addEventListener('click', function (e) {
 if (!e.target.closest || !e.target.closest('#annToDaily')) return;
 sel.value = 'daily';
 if (window.syncSelectDisplay) window.syncSelectDisplay(sel);
 annModeHint();
 /* 改完直接存，省得老板还要再找下面的【确定】（不存的话下拉改了也不生效） */
 var sv = document.getElementById('saveAnnBtn');
 if (sv) sv.click();
 });
 annModeHint();
 })();

 // 确定保存公告
 // 修复：原先请求发出前就提示"公告已保存"并关闭弹窗，失败时造成"假成功"；提示与关窗移到请求成功后
 document.getElementById('saveAnnBtn').addEventListener('click', function () {
 var annBtn = this;
 var _annBtnText = annBtn.textContent;
 // R293（用户 09-30）：恢复【确定中】忙碌态——R292 撤掉，老板要求恢复并全系统排查补齐
 annBtn.disabled = true;
 if (window.__btnBusy) window.__btnBusy(annBtn, '确定中');
 flushAnnEdit();
 /* TODO(v707)：公告保存是整份全量覆盖，无版本号/If-Match → 多管理员并发时后保存者覆盖前者。
 v706 起"面板开着不同步"放大了这个窗口（用户可能在旧数据上编辑后覆盖别人）。
 治本方案：开面板时记 rawSnapshot，保存前比对，不一致则提示二选一。需老板批准交互。 */
 /* v439 #68：保存时把软删条目（raw 里带 deleted 的）合并写回——只存 list 会把回收站点里的公告弄丢 */
 var _annOut = (stateAnn.raw || []).filter(function (x) { return x.deleted; }).concat(stateAnn.list);
 var data = {
 announcement: '',
 announcement_mode: document.getElementById('annMode').value,
 announcements: JSON.stringify(_annOut)
 };
 api('admin/settings', { method: 'PUT', body: JSON.stringify(data) }).then(function (res) {
 if (res && res.ok) {
 /* R231 条26：保存成功三段式——绿✓【已保存】400ms 后恢复（设置面板真实保存键） */
 try {
 annBtn.textContent = '✓ 已保存';
 annBtn.style.background = 'var(--green, #2e7d32)'; annBtn.style.borderColor = 'var(--green, #2e7d32)'; annBtn.style.color = '#fff';
 setTimeout(function () { annBtn.textContent = _annBtnText; annBtn.style.background = ''; annBtn.style.borderColor = ''; annBtn.style.color = ''; }, 400);
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 /* v330 条8：公告保存按钮已就地打✓，不再重复弹提示条 */ if (window.__haptic) window.__haptic();
 stateAnn.loaded = true; annDraftPending = false;
 // R154: 保存成功后立即重建备份（原=null）——保存后再编辑、取消/×时 annDiscard 才有备份可恢复（重开瞬间及拉取失败时不再显示脏草稿）
 try { stateAnn._backup = JSON.parse(JSON.stringify(stateAnn.list)); } catch (e0) { stateAnn._backup = null; }
 try { stateAnn.raw = JSON.parse(JSON.stringify(_annOut)); } catch (e0) {} /* v439 #68：raw 与落库对齐 */
 stateAnn._modeSaved = document.getElementById('annMode').value; // R135：保存成功后同步已保存频率
 stateAnn._stashed = false; // R257：已保存=干净状态，重开不再提示【已恢复】
 try { window.__clearEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); } // R248：保存成功后清除草稿
 /* v546 修（实测）：成功分支只关了窗，没把按钮还原——`annBtn.disabled = true` 是永久的，
 重开弹窗仍是灰的，同一次会话里第二次点【确定】毫无反应（保存不出去，也没有任何提示）。
 失败分支有还原、成功分支漏了，这里补上。 */
 annBtn.disabled = false;
 if (window.__btnIdle) window.__btnIdle(annBtn); else { annBtn.textContent = _annBtnText; }
 /* v706c：公告**保存成功** = 用户已落定，解除"跳过 settings 重建 list"的标记，后续回包恢复正常同步。
 这是两个解除点之一（另一个是 annDiscard 里的取消/丢弃）。 */
 stateAnn._draftRestored = false;
 document.getElementById('annMask').classList.remove('open');
 } else { annBtn.disabled = false; annBtn.textContent = _annBtnText; toast(res.msg || '保存失败', 'error'); }
 }).catch(function () {
 annBtn.disabled = false; annBtn.textContent = _annBtnText;
 toast(window.T('netFail'), 'error'); // v294：087 网络提示统一
 });
 });
 // 取消公告（不保存，下次打开重新加载已保存状态）
 document.getElementById('cancelAnnBtn').addEventListener('click', function () {
 annDiscard(); // R145：取消=全量恢复（数据+编辑器+频率+列表）；R257：×/取消=丢弃（点外/Esc=暂存）
 });
 // 遮罩关闭：暂存当前编辑状态，下次打开可继续编辑
 /* v416 条2：设置信息弹窗点外关闭——此前无点外监听（其他弹窗都有=点框外逻辑不统一） */
 document.getElementById('infoMask').addEventListener('click', function (e) {
 if (e.target === document.getElementById('infoMask')) document.getElementById('infoMask').classList.remove('open');
 });
 /* v534：链接填了不知道对不对（老板：只能去前台点一次试）→ 每行加【测一下】，新窗口打开当前输入框里的链接 */
 document.getElementById('infoMask').addEventListener('click', function (e) {
 var b = e.target.closest && e.target.closest('[data-test]');
 if (!b) return;
 e.stopPropagation();
 var inp = document.getElementById(b.getAttribute('data-test'));
 var u = inp ? String(inp.value || '').trim() : '';
 if (!u) { if (window.showToast) window.showToast('先填链接再测', 'info'); return; }
 if (!/^https?:\/\//i.test(u)) { if (window.showToast) window.showToast('请填写完整网址', 'error'); return; }
 var w = window.open(u, '_blank', 'noopener');
 if (!w && window.showToast) window.showToast('请允许弹出窗口', 'info');
 });
 document.getElementById('annMask').addEventListener('click', function (e) {
 // R257（老板 09-23 19:08）：点外关闭=暂存当前编辑（选中项+内容+频率保留），重开自动恢复到离开时的样子；
 // ×/取消=丢弃（annDiscard 全量恢复）——老板原场景即【点弹窗外关闭暂存才对】
 if (e.target === document.getElementById('annMask')) { window.__annStash(); }
 });

// ---------- v384 设置信息（单入口键→弹窗内三行：绿/青键+右缘三角，各行独立保存/收起） ----------
// 上传二维码/点×删除只改页面显示（pending），点该行【保存】才入库生效。
// v802（老板：三个入口按键都可自定义名称/副标题，图片或链接二选一，为空则不显示）——
//   数据层键：contact_qr/contact_url/contact_sub + group_qr/group_url/group_title/group_sub
//            + gzh_qr/gzh_url/gzh_title/gzh_sub。
//   · 客服的名称没有对应键：这个名字在导航页/资源页/管理页都用，改了访客认不出是客服，固定为【咨询客服】。
//   · defUrl 出厂默认值已整条删除（原来空值会自动回填出厂链接，用户清不空，
//     也就做不到老板要的「留空＝这个按键不显示」）。
/* v8xx（老板：弹窗里那颗跳转键上显示的字也要能改）——btnKey = 按键文字的库键。
   客服那颗为 null，与 titleKey 同理：文字固定不存库（见 __entryDefBtn 的说明）。 */
var __infoCfg = {
 contact: { qrKey: 'contact_qr', urlKey: 'contact_url', subKey: 'contact_sub', titleKey: null, btnKey: null },
 group: { qrKey: 'group_qr', urlKey: 'group_url', subKey: 'group_sub', titleKey: 'group_title', btnKey: 'group_btn' },
 gzh: { qrKey: 'gzh_qr', urlKey: 'gzh_url', subKey: 'gzh_sub', titleKey: 'gzh_title', btnKey: 'gzh_btn' }
};
var __infoCap = function (k) { return k === 'gzh' ? 'Gzh' : k.charAt(0).toUpperCase() + k.slice(1); };
/* 三个入口的名称出厂值——唯一源。后台任何显示入口名的地方都走 __entryLabel()，不再各处写死字面量。 */
var __entryDefLabel = { contact: '咨询客服', group: '交流群聊', gzh: '公众号讯' };
/* v8xx：三个入口**跳转键上的字**的出厂值——唯一源。
   出处：index.html 的 openService / openGroup / openGzh 原先写死传进 showModal 的那三个字符串
   （"咨询客服" / "加入群聊" / "关注公众号"）。抄的是现网真实文案，不是新造词——
   这样老库没有 group_btn/gzh_btn 这两个键时，前台显示与加键之前**一模一样**。
   ⚠ 与后端 functions/_utils.js 的 CONTACT_BUTTON_DEFAULTS 必须逐字一致（那边是读取时兜底的唯一源）。
   ⚠ 客服这颗固定：老板明确【咨询客服】这个名字在导航页/资源页/管理页都用，改了访客认不出是客服。 */
var __entryDefBtn = { contact: '咨询客服', group: '加入群聊', gzh: '关注公众号' };
window.__infoSettings = {
 contact_qr: '', group_qr: '', gzh_qr: '',
 contact_url: '', group_url: '', gzh_url: '',
 contact_sub: '', group_title: '', group_sub: '', gzh_title: '', gzh_sub: '',
 contact_btn: '', group_btn: '', gzh_btn: ''
};
/* v802：入口【名称】。客服恒为出厂值（名称固定不可改）；其余优先读设置，缺键/空串回落出厂值。
   名称是按键的必填主文案，空串不能把按键变成空气，所以这里空串=回落默认。 */
function __entryLabel(k) {
 var def = __entryDefLabel[k] || __entryDefLabel.contact;
 if (k === 'contact') return def; /* 客服名称固定 */
 var sk = (__infoCfg[k] && __infoCfg[k].titleKey) || '';
 var v = sk ? String((window.__infoSettings && window.__infoSettings[sk]) || '').trim() : '';
 return v || def;
}
window.__entryLabel = __entryLabel;
/* v802：入口【副标题】。空串就是空 —— 老板的「为空则不显示」在这里落地，不回填任何默认句子。 */
function __entrySub(k) {
 var sk = (__infoCfg[k] && __infoCfg[k].subKey) || '';
 return sk ? String((window.__infoSettings && window.__infoSettings[sk]) || '').trim() : '';
}
window.__entrySub = __entrySub;
/* v8xx：入口【跳转键文案】。客服恒为出厂值（固定不可改）；其余优先读设置，缺键/空串回落出厂值。
   和 __entryLabel 的取舍不同：名称空 → 整键可收；按键文字空 → **回落默认**。
   理由：跳转键本身就是"按键没有文字"，是这个控件唯一不能出现的形态（一个有框没字的键谁也点不下去），
   而老板要的"留空则不显示"针对的是图片/链接/副标题，不包含按键自己的标签。 */
function __entryBtnText(k) {
 var def = __entryDefBtn[k] || __entryDefBtn.contact;
 if (k === 'contact') return def; /* 客服按键文字固定 */
 var bk = (__infoCfg[k] && __infoCfg[k].btnKey) || '';
 var v = bk ? String((window.__infoSettings && window.__infoSettings[bk]) || '').trim() : '';
 return v || def;
}
window.__entryBtnText = __entryBtnText;
/* v802：名称改了要立刻在后台各处显示出来（行首键 / 编辑资源弹窗的专属客服键 / 预览底部键 / 二维码 alt），
   否则用户改完名字看到旧字，会以为没保存。 */
function __syncEntryLabels() {
 Object.keys(__infoCfg).forEach(function (k) {
  var C = __infoCap(k), lab = __entryLabel(k);
  var rb = document.getElementById('infoBtn' + C);
  if (rb) rb.textContent = lab;
  var img = document.getElementById('infoQrImg' + C);
  if (img) img.setAttribute('alt', lab + '二维码');
 });
 /* 编辑资源弹窗里那颗绿键、资源预览底部那颗键，同属客服入口，文案同源 */
 var ed = document.getElementById('edContactBtn');
 if (ed) ed.textContent = __entryLabel('contact');
 var pv = document.getElementById('previewContactBtn');
 if (pv) pv.textContent = __entryLabel('contact');
}
window.__syncEntryLabels = __syncEntryLabels;
var __infoPending = { contact: '', group: '', gzh: '' }; /* 各行未保存的二维码（上传/删除后暂存于此，保存才生效） */

 // 写全局消费变量（全站客服/导航弹窗的二维码与链接统一从这里生效）+ 刷新各行面板
 window.__infoApply = function (s) {
 s = s || {};
 Object.keys(__infoCfg).forEach(function (k) {
 var c = __infoCfg[k];
 var qr = s[c.qrKey] !== undefined ? (s[c.qrKey] || '') : (window.__infoSettings[c.qrKey] || '');
 window.__infoSettings[c.qrKey] = qr;
 if (k === 'contact') window.__contactQr = qr; /* ui-common 全站客服弹窗二维码（__kefuQrSrc） */
 if (k === 'group') window.__groupQr = qr;
 if (k === 'gzh') window.__gzhQr = qr;
 /* v802：名称/副标题——只认库里的值，空串就是空。
    名称框：客服那行是固定值（disabled），只回填、不参与保存；副标题框用户正在打字时不覆盖。 */
 if (c.titleKey) {
  var tv = s[c.titleKey] !== undefined ? (s[c.titleKey] || '') : (window.__infoSettings[c.titleKey] || '');
  window.__infoSettings[c.titleKey] = tv;
  var tInp = document.getElementById(k + 'Title');
  if (tInp && document.activeElement !== tInp) tInp.value = tv;
 }
 if (c.subKey) {
  var sv = s[c.subKey] !== undefined ? (s[c.subKey] || '') : (window.__infoSettings[c.subKey] || '');
  window.__infoSettings[c.subKey] = sv;
  var sInp = document.getElementById(k + 'Sub');
  if (sInp && document.activeElement !== sInp) sInp.value = sv;
 }
 /* v8xx：按键文字——客服那行是固定值（disabled），只回填、不参与保存；其余两行按库里的值回填。 */
 if (c.btnKey) {
  var bv = s[c.btnKey] !== undefined ? (s[c.btnKey] || '') : (window.__infoSettings[c.btnKey] || '');
  window.__infoSettings[c.btnKey] = bv;
  var bInp = document.getElementById(k + 'Btn');
  if (bInp && document.activeElement !== bInp) bInp.value = bv;
 }
 if (c.urlKey) {
 var uv = s[c.urlKey] !== undefined ? (s[c.urlKey] || '') : (window.__infoSettings[c.urlKey] || '');
 window.__infoSettings[c.urlKey] = uv;
 /* v802：原来这里写的是 `uv || c.defUrl`（空链接兜底出厂默认）。老板要「留空＝这个按键不显示」，
    兜底就等于永远清不空 —— 出厂默认整条删除，空就是空。 */
 if (k === 'contact') window.__infoContactUrl = uv;
 var it = document.getElementById('infoItem' + __infoCap(k));
 { /* v633（老板 11-16 第3条）：原来只在【面板收起】时回填 —— 面板开着而 settings 又回来得晚，输入框就一直是空的（老板说的"有时候不显示"）。改成只看【用户是否正在这个框里打字】。 */
 var inp = document.getElementById('infoUrl' + __infoCap(k));
 /* v802：输入框只显示【库里存的值】。v443 条10 的「显示含出厂默认的当前生效值」已被老板
    「留空则不显示」取代 —— 再回填默认值，用户清空后下次进来又回来，等于清不空。 */
 if (inp && document.activeElement !== inp) inp.value = uv;
   /* v633（实测：网络地址框一直是空，已保存的二维码地址看不见）——补上【图片网络地址】的回填：
      只在外链（http 开头）时填，本地上传的是站内路径，填进去没意义。用户正在这个框里打字时不覆盖。 */
   try {
    var nInp = document.getElementById('infoNet' + __infoCap(k));
    if (nInp && document.activeElement !== nInp && /^https?:\/\//i.test(qr || '')) nInp.value = qr;
   } catch (eN) {}
 }
 }
 var it2 = document.getElementById('infoItem' + __infoCap(k));
 if (!it2 || !it2.classList.contains('open')) __infoPending[k] = qr; /* 未保存的暂存：面板开着不重置（否则把用户刚选的图冲掉） */
 __infoRefreshPanel(k);
 });
 /* v802：名称变了，后台所有显示入口名的地方同步（行首键 / 专属客服键 / 预览底部键 / 二维码 alt） */
 __syncEntryLabels();
};
 function __infoRefreshPanel(k) {
 var C = __infoCap(k);
 /* v633（实测：直接开【设置信息】时缩略图一直是空）——pending 只在面板收起时才同步，
 数据晚到（面板已开）就永远空。这里 pending 没动过时用已保存值兜底；null=用户刚删，不回退。 */
 var _pend = __infoPending[k];
 var qr = (_pend === null) ? '' : (_pend || (window.__infoSettings && window.__infoSettings[__infoCfg[k].qrKey]) || '');
 var img = document.getElementById('infoQrImg' + C);
 var del = document.getElementById('infoQrDel' + C);
 var add = document.getElementById('infoQrAdd' + C);
 if (img) {
 var _tip = document.getElementById('infoQrTip' + C);
 if (qr) {
  /* v633（实测：弹窗里能显示，设置信息缩略图却是 0 宽）——外链缩略图同弹窗一样走站内代理，
     直接 <img src=外链> 会被对方防盗链拦掉。站内路径与 base64 不动。 */
  var _thumb = qr;
  if (/^https?:\/\//i.test(_thumb) && _thumb.indexOf('/api/img-proxy') < 0) _thumb = '/api/img-proxy?u=' + encodeURIComponent(_thumb);
  img.src = _thumb; img.style.display = ''; if (_tip) _tip.remove();
 }
 else { img.removeAttribute('src'); img.style.display = 'none'; if (!_tip && img.parentNode) { _tip = document.createElement('div'); _tip.id = 'infoQrTip' + C; _tip.style.cssText = 'font-size:12px;color:var(--text-light);padding:10px 0;line-height:1.7'; _tip.textContent = '该行暂无二维码。请在上方【上传二维码】中添加，访客长按图片即可识别'; img.parentNode.appendChild(_tip); } } /* v443 条10：空面板给引导不再干等 */ /* busy-ok: 二维码空面板引导文案（#infoQrTip），不是按钮忙碌态，无 disabled/aria-busy 概念 */
 }
 if (del) del.style.display = qr ? '' : 'none'; /* ×只在有图时出现 */
 if (add) add.style.display = qr ? 'none' : '';
 if (window.__syncInfoSave) window.__syncInfoSave(k); /* v608：有内容才让【确定】可按 */
 }
/* v385 条1：实时预览导航页弹窗 → v402 条7 归一：直接走 ui-common kf-box 唯一源（openContactModal），
 与导航页/资源页同一份弹窗；二维码取【暂存||已保存】（改了没保存也能预览到），跳转链接取输入框当前值||已保存，所见即所得 */
function __infoPreview(k) {
 var c = __infoCfg[k], C = __infoCap(k);
 /* v802：标题读设置里的入口名（__entryLabel，缺键回落出厂值），
    灰色副句读【副标题】，副标题为空就用出厂那句（预览留一句引导，不至于一片空白）。
    v806：跳转键文案**不跟入口名**，见下面 btn 那段的说明。
    v8xx：跳转键文案已可自定义（group_btn / gzh_btn），客服那颗仍固定为出厂值。
    客服的标题恒为【咨询客服】，改不动是产品口径，不是漏改。 */
 var _defTip = {
  contact: '长按图片识别，添加人工客服',
  group: '长按图片识别，加入交流群聊',
  gzh: '长按图片识别，关注公众号讯'
 };
 /* v806 文案统一（P3）：这三句是【前台弹窗里那颗跳转键】的固定文案，逐字抄 index.html 的
    openService/openGroup/openGzh（咨询客服 / 加入群聊 / 关注公众号）。
    原来 gzh 这里写的是【公众号讯】（入口名），后台实时预览跟前台弹窗对不上，
    老板会以为"跳转键文案被改了"——统一成前台的【关注公众号】。
    v8xx：字面量已收进 __entryDefBtn（唯一源），这里不再自己抄一份——
    · 客服那颗仍是出厂值（固定不可改）；
    · 群聊/公众号讯改成读用户自定义的 group_btn / gzh_btn，留空回落出厂值。 */
 /* 用户可能改了名称还没点保存就要预览 —— 名称以输入框当值为准，其次已保存值，最后才回落写死值 */
 var _tInp = document.getElementById(k + 'Title');
 var _custom = String((_tInp && _tInp.value) || '').trim() ||
  (c.titleKey ? String((window.__infoSettings[c.titleKey]) || '').trim() : '');
 var meta = {
  title: (k === 'contact' ? __entryDefLabel.contact : (_custom || __entryDefLabel[k])),
  tip: __entrySub(k) || _defTip[k],
  /* v806：跳转键文案不再吃入口名称（入口名改了在 title 那一行已经能看见）；
     v8xx：改成读【按键文字】组（group_btn / gzh_btn，客服恒出厂值），用户改了这颗键上的字
     预览立刻跟着变 —— 所见即所得。 */
  btn: __entryBtnText(k),
  green: k === 'contact' /* v537：导航页那颗是绿的，全系统客服跳转键统一绿 */
 };
 var _pend2 = __infoPending[k];
 var qr = (_pend2 === null) ? '' : (_pend2 || (window.__infoSettings[c.qrKey] || ''));
 var jumpUrl = '';
 if (c.urlKey) {
 var inp = document.getElementById('infoUrl' + C);
 /* v802：去掉 `|| c.defUrl` —— 没填链接就没有跳转键（老板：留空则不显示），不再假装能跳 */
 jumpUrl = ((inp && inp.value) || '').trim() || (window.__infoSettings[c.urlKey] || '');
 }
 if (window.openContactModal) {
 /* v415：contact 预览绿（客服）。v806（老板原话「公众号讯里面如果新增有链接按键的话，链接那个按键也同步青色，
    其他颜色不用动」）——三个入口键各保持原色【客服绿 / 群聊蓝 / 公众号讯青】，后台预览跟着前台一致：
    只有公众号讯弹窗里那颗新增的链接键用青，所以 cyan 只按 k === 'gzh' 传，group 不传（=默认蓝）。
    ⚠ 原来这句注释写的是「v802 起群聊与公众号讯统一青」，那是误读，v806 已回退，注释一并纠正。 */
 window.openContactModal(jumpUrl, qr, meta.tip, jumpUrl && meta.btn ? meta.btn : '', { title: meta.title, green: !!meta.green, cyan: k === 'gzh' });
 if (window.__haptic) window.__haptic();
 }
}
 /* v648（老板 11-20 第 1 条）：编辑资源弹窗里那颗绿色【咨询客服】键，点出来的永远是全局码。
   根因：这里原来直接调 __infoPreview('contact')，那个函数只读平台设置（__infoSettings/输入框），
   完全不看这条资源自己的 fContactQr / fContactUrl —— 资源 #72 自己配了 50465/4467，弹出来还是 50464/9776。
   现在与资源页 shop.js updateContactBtn（2405 行那一套）统一优先级，都是【先看这条资源，没填才回退全局】：
     url = 表单 fContactUrl → 全局 settings.contact_url（空则出厂默认）
     qr  = 表单 fContactQr  → 全局 settings.contact_qr
   两者都空时二维码传 undefined（不是空串）：空串在 openContactModal 里等于【这项没配，显示占位】，
   undefined 才会走【等设置晚到最多 2 秒】的老逻辑，不会把有全局码的场景误画成灰块。 */
 function __edContactOwn() {
 var qrI = document.getElementById('fContactQr');
 var urlI = document.getElementById('fContactUrl');
 return {
  qr: qrI ? String(qrI.value || '').trim() : '',
  url: urlI ? String(urlI.value || '').trim() : ''
 };
 }
 /* v8xx（老板：编辑资源里的专属客服「自定义弹窗」开关）：预览必须和前台同一个判据，
   否则后台看到的是"我配的那套"，访客看到的是"系统那套"——这种不一致比没有预览更坑。 */
 function __edContactCustomOn() {
 var sw = document.getElementById('edContactCustom');
 return !!(sw && sw.checked);
 }
/* v648（老板 11-20 第 1 条）+ v8xx（专属客服自定义开关）：
   开关【关】（默认）= 完全用系统专属客服 —— 只读平台设置，本资源那 4 项一律不参与
   （它们在界面上是禁用置灰状态，值还留着但不生效，预览就必须也只显示系统的）。
   开关【开】= 用本资源这 4 项 + 本资源的链接/二维码，且**不回退全局**：
     · 标题空 → 回落【咨询客服】（名称是按键主文案，不能变成空气）
     · 副标题空 → 传空串，ui-common 的 __kfTipApply 会把那一行整行收掉（与设置信息同口径）
     · 按键文字空 → 回落【咨询客服】
     · 链接/二维码空 → 就是没配，url 传空串 = 弹窗里只剩二维码 / 二维码传空串 = 走占位，绝不借用全局
   回落值全部走 __entryLabel / __entryBtnText 这两个唯一源，不在这里写死文案。 */
function __infoPreviewProductContact() {
 if (!__edContactCustomOn()) {
  var _gu = window.__infoContactUrl || '';
  var _gq = window.__kefuQrSrc() || '';
  if (window.openContactModal) {
   window.openContactModal(_gu, _gq || undefined, __entrySub('contact') || '长按图片识别，添加人工客服', _gu ? __entryBtnText('contact') : '', { title: __entryLabel('contact'), green: true });
   if (window.__haptic) window.__haptic();
  }
  return;
 }
 var own = __edContactOwn();
 var _tI = document.getElementById('edContactTitle');
 var _sI = document.getElementById('edContactSub');
 var _bI = document.getElementById('edContactBtnText');
 var title = (_tI ? String(_tI.value || '').trim() : '') || __entryLabel('contact');
 var sub = _sI ? String(_sI.value || '').trim() : '';   /* 空串=这一行收掉，故意不吃默认 tip */
 var btnText = (_bI ? String(_bI.value || '').trim() : '') || __entryBtnText('contact');
 if (window.openContactModal) {
  /* 二维码传 ''（不是 undefined）：undefined 在 openContactModal 里等于"压根没传"，
     会回退到系统客服二维码 —— 开关开着就必须只认本资源，宁可变占位图。 */
  window.openContactModal(own.url, own.qr || '', sub, own.url ? btnText : '', { title: title, green: true });
  if (window.__haptic) window.__haptic();
 }
}
 /* v633（实测根因）：loadSettings() 只在切到【平台设置】页签时才跑。
   用户直接从顶部/资源页点开【设置信息】，三个输入框全空、预览是灰块——老板说的"弹窗里信息不对、甚至都没有"。
   这里补一个【确保数据就绪】：先用内存里的 state.settings 同步填上（有值就立刻显示），
   再异步拉一次公开设置校准（后台保存时已清除缓存，拿到的一定是最新）。 */
window.__infoEnsure = function () {
 try {
  if (!window.__infoApply) return;
  var st = window.state && window.state.settings;
  if (st && (st.contact_qr !== undefined || st.contact_url !== undefined)) window.__infoApply(st);
  fetch('/api/settings', { credentials: 'include' })
   .then(function (r) { return r.ok ? r.json() : null; })
   .then(function (j) { if (j && j.ok && j.settings && window.__infoApply) window.__infoApply(j.settings); })
   .catch(function () {});
 } catch (eE) { if (window.__silent) window.__silent(eE); }
};

(function __infoInit() {
 /* v409 条7：按键【开着就亮】——弹窗开着期间触发键保持白底（老板拍板全站统一，与页签激活态同观感） */
 try {
 var __keyGlow = function (keyId, maskId) {
 var k = document.getElementById(keyId), m = document.getElementById(maskId);
 if (!k || !m) return;
 new MutationObserver(function () { k.classList.toggle('active', m.classList.contains('open')); }).observe(m, { attributes: true, attributeFilter: ['class'] });
 };
 __keyGlow('topInfoBtn', 'infoCtMask');
 __keyGlow('openInfoBtn', 'infoMask');
 __keyGlow('openAnnBtn', 'annMask');
 } catch (e) { if (window.__silent) window.__silent(e); }
 /* v405 条7：编辑资源弹窗里的【咨询客服】键此前无任何绑定=死键——接上与设置信息预览同一入口 */
 var edContact = document.getElementById('edContactBtn');
 if (edContact) edContact.addEventListener('click', function () { if (window.__infoEnsure) window.__infoEnsure(); __infoPreviewProductContact(); }); /* v648（老板 11-20 第1条）：原来只调 __infoPreview('contact') 读平台设置，弹的永远是全局码——改成走【这条资源优先】的预览 */
 /* v402 条7：原 infoPvMask 本地预览弹窗的关闭接线/遮罩点击随结构删除（kf-box 唯一源自带） */
 var open = document.getElementById('openInfoBtn');
 if (open) open.addEventListener('click', function () {
 var mk = document.getElementById('infoMask');
 if (mk && !mk.classList.contains('open')) mk.classList.add('open');
 if (window.__infoEnsure) window.__infoEnsure(); /* v633：开弹窗即回填，不等切到【平台设置】页签 */
 if (window.__haptic) window.__haptic();
 });
 /* v802（老板：三个入口键盘都要能关掉·取代 v608）：原来「二维码+网络图+链接三者都空 → 【确定】置灰」。
 现在「全空」是一个**合法状态**——它就代表「这个按键不在前台显示」，老板要关掉公众号讯就靠它。
 所以【确定】一律可按，不再有任何置灰条件。原来公众号那一行只有二维码、没有链接，
 二维码一空就永远灰着，界面上根本保存不了，这正是老板「想关掉公众号讯做不到」的真因。
 保留本函数名（__infoRefreshPanel 与 input 监听都在调它），体内只做「清掉可能残留的置灰样式」。 */
 function syncInfoSave(k) {
 var cap = __infoCap(k);
 var btn = document.getElementById('infoSave' + cap);
 if (!btn) return;
 btn.disabled = false;
 btn.setAttribute('aria-disabled', 'false');
 btn.classList.remove('is-empty');
 }
 window.__syncInfoSave = syncInfoSave;
 ['contact', 'group', 'gzh'].forEach(function (k) {
 var c = __infoCfg[k], C = __infoCap(k);
 var toggle = function () {
 var it = document.getElementById('infoItem' + C);
 var willOpen = it ? !it.classList.contains('open') : false;
 if (it) it.classList.toggle('open', willOpen);
 var fold = document.getElementById('infoFold' + C);
 if (fold) fold.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
 if (willOpen) { __infoRefreshPanel(k); /* 展开时以当前暂存值渲染 */
 /* v421：展开后内容为空自动收起（与资源页空分类同口径）——检测展开体可视高度，空=收起+提示 */
 setTimeout(function () {
 try {
 var itc = document.getElementById('infoItem' + C);
 if (!itc || !itc.classList.contains('open')) return;
 var body = itc.querySelector('.info-cfg') || itc.lastElementChild;
 if (body && body.offsetHeight < 28) { itc.classList.remove('open'); if (fold) fold.setAttribute('aria-expanded', 'false'); if (window.showToast) window.showToast('该行暂无可配置内容', 'info'); }
 } catch (e2) { if (window.__silent) window.__silent(e2); }
 }, 80);
 }
 if (willOpen) { /* v385 条3：展开时回填网络地址输入框（暂存优先，无则已保存值）
 v415 条4：原读 c.qrKey（二维码图键）——键名写错，跳转链接输入框永远显示不了已保存的链接（老板实拍【链接不在输入框里】的根因）；改读 c.urlKey */
 var ni = document.getElementById('infoNet' + C);
 if (ni && document.activeElement !== ni) ni.value = __infoPending[k] || (window.__infoSettings[c.qrKey] || '');
 /* v633（老板 11-16 第3条）：展开时只回填了【图片网络地址】，【跳转链接】没人填 —— 面板一打开就是空的/只有 https:// 前缀，看着像数据丢了。
    v802：去掉「|| c.defUrl」出厂默认兜底——库里是空就显示空，用户才能把它清空并保住。 */
 if (c.urlKey) {
 var _ui = document.getElementById('infoUrl' + C);
 if (_ui && document.activeElement !== _ui) _ui.value = (window.__infoSettings[c.urlKey] || '');
 } /* v453：这里填的是【图片网络地址】=二维码图，原来读成 urlKey（跳转链接），展开后两栏显示同一个链接，误导为二维码就是那个地址 */
 /* v802：名称/副标题同理——展开时按已保存值回填，客服那行的名称框是固定值（disabled）也要显示出来。 */
 var _ti = document.getElementById(k + 'Title');
 if (_ti) _ti.value = (k === 'contact') ? __entryDefLabel.contact : (c.titleKey ? (window.__infoSettings[c.titleKey] || '') : '');
 var _si = document.getElementById(k + 'Sub');
 if (_si && document.activeElement !== _si) _si.value = c.subKey ? (window.__infoSettings[c.subKey] || '') : '';
 /* v8xx：按键文字——客服那行填固定值（disabled 也要看得见字），其余行填库里存的值 */
 var _bi = document.getElementById(k + 'Btn');
 if (_bi) _bi.value = (k === 'contact') ? __entryDefBtn.contact : (c.btnKey ? (window.__infoSettings[c.btnKey] || '') : '');
 }
 if (window.__haptic) window.__haptic();
 };
 var fold = document.getElementById('infoFold' + C);
 if (fold) fold.addEventListener('click', toggle);
 var col = document.getElementById('infoCollapse' + C);
 /* v450（老板拍板）：去掉【保存】键——【收起】=保存并收起（一键完成，不再出现两个都像提交的键） */
 var add = document.getElementById('infoQrAdd' + C);
 var fi = document.getElementById('infoQrFile' + C);
 if (add && fi) {
 add.addEventListener('click', function () { fi.click(); });
 fi.addEventListener('change', function () {
 var f = this.files && this.files[0]; this.value = '';
 if (!f) return;
 toast('正在上传二维码', 'info');
 uploadToBucket(f, function (url) {
 if (!url) return;
 __infoPending[k] = url; /* 只到页面，保存才入库 */
 __infoRefreshPanel(k);
 toast('二维码已生成', 'info');
 if (window.__haptic) window.__haptic();
 });
 });
 }
 var del = document.getElementById('infoQrDel' + C);
 if (del) del.addEventListener('click', function () {
 __infoPending[k] = null; /* 只到页面，保存才入库。v633：用 null 表示【用户明确删了】，与【没动过】的 '' 区分开——否则面板回填会把已保存的旧图又显示出来 */
 __infoRefreshPanel(k);
 });
 /* v385 条3：图片网络地址——change 校验后写入 pending（同上传只到页面，保存才入库） */
 var net = document.getElementById('infoNet' + C);
 if (net) {
 net.addEventListener('change', function () {
 var v = (net.value || '').trim();
 if (v && !/^https?:\/\//i.test(v)) { toast('请填写完整网址', 'error'); return; }
 __infoPending[k] = v;
 __infoRefreshPanel(k);
 if (v) { toast('图片已生成', 'info'); if (window.__haptic) window.__haptic(); }
 });
 }
 /* v385 条1：点行首三键=实时预览导航页对应弹窗（值取 pending||已保存，所见即所得） */
 var pvBtn = document.getElementById('infoBtn' + C);
 if (pvBtn) pvBtn.addEventListener('click', function () { __infoPreview(k); });
 /* v450：保存逻辑抽成 __infoSaveRow，绑在【收起】上（先存后收；失败不收起，留在原地可重试） */
 function __infoSaveRow(after) {
 var body = {}; body[c.qrKey] = (__infoPending[k] === null ? '' : (__infoPending[k] || '')); /* v633：null=已删 */
 /* v802：名称/副标题随这一行一起入库（客服那行没有 titleKey，名称固定不存）。
 名称留空＝回落出厂名（按键不能没有主文案）；副标题留空＝前台不显示（老板明确要的语义）。 */
 if (c.titleKey) {
 var _tEl = document.getElementById(k + 'Title');
 body[c.titleKey] = String((_tEl && _tEl.value) || '').trim();
 }
 if (c.subKey) {
  var _sEl = document.getElementById(k + 'Sub');
  body[c.subKey] = String((_sEl && _sEl.value) || '').trim();
 }
 /* v8xx：按键文字随这一行一起入库（客服那行没有 btnKey，固定文案不存）。
    留空＝存空串，读取时由 __entryBtnText() 回落出厂文案——库里保持"用户没填"，语义不丢。 */
 if (c.btnKey) {
  var _bEl = document.getElementById(k + 'Btn');
  body[c.btnKey] = String((_bEl && _bEl.value) || '').trim();
 }
 if (c.urlKey) {
 var inp = document.getElementById('infoUrl' + C);
 body[c.urlKey] = (inp ? inp.value : '').trim();
 /* v546 修（实测：【abc】和【javascript:alert(1)】都能存进库，前台客服键直接拿它跳转）——
 跳转链接只认 http(s)，别的一律不存，并明说原因。留空＝允许（这个按键不显示跳转）。 */
 if (body[c.urlKey] && !/^https?:\/\//i.test(body[c.urlKey])) {
 toast('请填写完整的跳转网址', 'error');
 var _bad = document.getElementById('infoUrl' + C); if (_bad) { try { _bad.focus(); } catch (eF) {} }
 return;
 }
 }
 /* v633（老板 11-16 第2条）：原来写死 var b = col —— busy 状态挂在【收起】键上，于是点【确定】变成【收起】在转【保存中】，逻辑错乱。
 现在绑定到真正被点的那个键（确定 = infoSave，没有就退回收起）。 */
 var b = document.getElementById("infoSave" + C) || col, _t = b.textContent;
 b.disabled = true; if (window.__btnBusy) window.__btnBusy(b, '保存中');
 api('admin/settings', { method: 'PUT', body: JSON.stringify(body) }).then(function (res) {
 if (window.__btnIdle) window.__btnIdle(b); else b.textContent = _t; b.disabled = false; /* v686：走统一复原 */
 if (res && res.ok) {
 var s2 = {}; Object.keys(body).forEach(function (kk) { s2[kk] = body[kk]; });
 window.__infoSettings[c.qrKey] = body[c.qrKey]; __infoPending[k] = body[c.qrKey];
 if (c.urlKey) window.__infoSettings[c.urlKey] = body[c.urlKey];
 /* v802：名称/副标题入库后同步内存值，__infoApply 才能把它们刷到行首键与各处文案 */
 if (c.titleKey) window.__infoSettings[c.titleKey] = body[c.titleKey];
 if (c.subKey) window.__infoSettings[c.subKey] = body[c.subKey];
 /* v8xx：按键文字入库后同步内存值，__infoPreview 的跳转键才会立刻用新文案 */
 if (c.btnKey) window.__infoSettings[c.btnKey] = body[c.btnKey];
 window.__infoApply(s2); /* 面板开着不覆盖 pending，已手动同步 */
 try { localStorage.setItem('wnzyq_kf_url_updated', Date.now().toString()); } catch (e) { if (window.__silent) window.__silent(e); }
 if (window.__haptic) window.__haptic();
 if (window.showToast) window.showToast(window.T('saved'), 'success'); /* v453：【收起】=保存并收起，给一句反馈，不然不知道改动已生效 */
 if (after) after();
 }
 else { toast((res && res.msg) || '保存失败', 'error'); }
 }).catch(function () { if (window.__btnIdle) window.__btnIdle(b); else b.textContent = _t; b.disabled = false; /* v686：走统一复原 */ toast(window.T('netFail'), 'error'); });
 }
 /* v537（老板）：【收起】恢复成单纯的收起，不再顺手保存；保存交给旁边的【保存】键 */
 var sv = document.getElementById('infoSave' + C);
 if (sv) sv.addEventListener('click', function () { __infoSaveRow(); });
 /* v608：填/清空输入框时重算【确定】可用性（v802 起恒为可按，保留调用只是为了清掉旧置灰样式） */
 ['infoNet' + C, 'infoUrl' + C].forEach(function (id) {
 var inp = document.getElementById(id);
 if (inp) inp.addEventListener('input', function () { syncInfoSave(k); });
 });
 /* v802：改名称时行首键实时跟着变（还没保存也能看见改成了什么）；副标题不需要实时反映到行首。 */
 var _titleInp = document.getElementById(k + 'Title');
 if (_titleInp) {
  _titleInp.addEventListener('input', function () {
   var v = String(this.value || '').trim();
   var rb = document.getElementById('infoBtn' + C);
   if (rb) rb.textContent = (k === 'contact') ? __entryDefLabel.contact : (v || __entryDefLabel[k]);
  });
 }
 syncInfoSave(k);
 if (col) col.addEventListener('click', function () { toggle(); });
 });
 /* v802：进页面就把三行名称/alt 对齐一次——客服那行的名称框是 disabled 的固定值，也要先填上字，
 否则面板展开前看到的是空框（只有 placeholder），像是"名字丢了"。 */
 (function __initEntryLabels() {
  var _ct = document.getElementById('contactTitle');
  if (_ct) _ct.value = __entryDefLabel.contact;
  /* v8xx：客服那行的【按键文字】同样是 disabled 的固定值，展开前也要先有字，不然像"文字丢了" */
  var _cb = document.getElementById('contactBtn');
  if (_cb) _cb.value = __entryDefBtn.contact;
  __syncEntryLabels();
 })();
})();

 // 工具栏按钮点击执行命令
 document.querySelectorAll('#announcementRteToolbar .rte-btn[data-cmd]').forEach(function (btn) {
 btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
 btn.addEventListener('click', function () {
 var cmd = this.dataset.cmd;
 if (__rte.editor !== annEditor || !__rte.range) return; /* R217 条7：从未进入编辑器 → 不 focus、不执行（光标不跳输入框） */
 if (!(cmd === 'underline' && rteUnderlineLink(annEditor))) document.execCommand(cmd, false, null); /* R240：选区在链接内时下划线手动切换 <u> */
 rteFocusStay(annEditor); /* R240：preventScroll——点按键屏幕不离开光标 */
 });
 });

 // 下拉选择（字体、字号）
 document.querySelectorAll('#announcementRteToolbar .rte-select[data-cmd]').forEach(function (sel) {
 sel.addEventListener('change', function () {
 var cmd = this.dataset.cmd;
 var val = this.value;
 if (val && __rte.editor === annEditor && __rte.range) { /* R217 条7：有选区才执行，否则只重置下拉不抢焦点 */
 /* v546 修（实测：选【特大】【微软雅黑】正文毫无变化）——
 公告工具栏是这里独立绑定的（不走 admin-edit 的 bindRteBar），原顺序先 execCommand 再 focus：
 点开原生下拉时焦点已经跑到 <select>，命令作用在 select 上、正文不动。先还焦点和选区再执行。 */
 try { rteFocusStay(annEditor); } catch (eF) {}
 try { var _ps = window.getSelection(); _ps.removeAllRanges(); _ps.addRange(__rte.range); } catch (eR) {}
 document.execCommand(cmd, false, val);
 try { __rte.editor = annEditor; __rte.range = window.getSelection().getRangeAt(0).cloneRange(); } catch (eC) {}
 rteFocusStay(annEditor); /* R240：preventScroll */
 }
 this.selectedIndex = 0;
 syncSelectDisplay(this); // R166：同步自制下拉显示框回到默认项
 });
 });

 // 插入超链接（一个弹窗两个输入框）
 document.getElementById('announcementRteLink').addEventListener('click', function () {
 showLinkDialog('', '', function (url, text) {
 var html = '<a href="' + url.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer"><u>' + text + '</u></a>'; /* R240：链接默认带下划线改<u>标记驱动，按键可加可删 */
 rteInsert(__rte.editor, html);
 toast('超链接已插入', 'success');
 });
 });

 // 插入图片
 document.getElementById('announcementRteImg').addEventListener('click', function () {
 showMediaInput('image', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<img src="' + url.replace(/"/g, '&quot;') + '" alt="图片" style="max-width:100%;border-radius:8px;" />';
 rteInsert(__rte.editor || document.getElementById('setAnnouncement'), html);
 toast('图片已插入', 'success');
 });
 });

 // 插入视频
 document.getElementById('announcementRteVideo').addEventListener('click', function () {
 showMediaInput('video', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<video src="' + url.replace(/"/g, '&quot;') + '" controls style="max-width:100%;border-radius:8px;"></video>';
 rteInsert(__rte.editor || document.getElementById('setAnnouncement'), html);
 toast('视频已插入', 'success');
 });
 });

 // v320（用户 10-05 22:37）：插入文件或文件夹
 document.getElementById('announcementRteFile').addEventListener('click', function () {
 setupFileDialog(__rte.editor || document.getElementById('setAnnouncement'));
 });

 // 格式刷
 var annBrushStyle = null;
 document.getElementById('announcementFormatBrush').addEventListener('mousedown', function (e) { e.preventDefault(); });
 document.getElementById('announcementFormatBrush').addEventListener('click', function () {
 var brushBtn = this;
 if (!annBrushStyle) {
 var sel = window.getSelection();
 if (sel.rangeCount > 0 && !sel.isCollapsed) {
 annBrushStyle = rteReadBrushStyle();
 brushBtn.classList.add('active');
 toast('格式已复制', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 } else {
 var sel2 = window.getSelection();
 if (sel2.rangeCount > 0 && !sel2.isCollapsed) {
 rteApplyBrushStyle(annBrushStyle);
 rteFocusStay(annEditor); /* R240：preventScroll */
 toast('格式已应用', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 annBrushStyle = null;
 brushBtn.classList.remove('active');
 }
 });

 // 占位符显示/隐藏
 function updateAnnPlaceholder() {
 if (!annEditor.innerHTML || annEditor.innerHTML === '<br>' || annEditor.innerHTML === '<p><br></p>') {
 annEditor.style.color = 'var(--ink-weak, #999)';
 } else {
 annEditor.style.color = 'var(--ink-normal, #333)';
 }
 }
 annEditor.addEventListener('input', updateAnnPlaceholder);
 annEditor.addEventListener('focus', function () { __rte.editor = annEditor; updateAnnPlaceholder(); });
 annEditor.addEventListener('blur', updateAnnPlaceholder);

 var variantDraftPending = false; // 类型弹窗：遮罩关闭暂存输入
 var variantDraftFor = null; // 暂存对应的类型 id（防止打开其他类型时误保留）
 addVariantBtn.addEventListener('click', function () {
 if (!state.editingId) {
 openVariantEdit(null); // 类型可随时添加，无需先保存资源；未保存时暂存本地列表，保存资源时一并提交
 return;
 }
 openVariantEdit(null);
 });

 function openVariantEdit(v) {
 if (variantDraftPending && variantDraftFor === (v ? v.id : null)) { variantDraftPending = false; variantModalTitle.textContent = v ? '编辑类型' : '新增类型'; variantMask.classList.add('open'); if (window.__modalScroll) __modalScroll.open(variantMask, v ? v.id : 'new'); return; } // 遮罩关闭暂存：仅同一类型保留输入继续编辑（R257 补 add('open')——原分支只改标题不重开，暂存后点【新增类型】无反应）
 state.editingVariantId = v ? v.id : null;
 variantDraftFor = v ? v.id : null; // R257：记录当前暂存归属（此前从未赋值，已有类型暂存后开【新增】会误恢复）
 state._editVariantIdx = v ? state.variants.indexOf(v) : -1;
 variantModalTitle.textContent = v ? '编辑类型' : '新增类型';
 // R248：优先从 localStorage 恢复草稿（自动刷新保护）
 var _vd = null;
 try { _vd = JSON.parse(localStorage.getItem('wnzyq_variant_draft') || 'null'); if (_vd && _vd.type === 'variant') localStorage.removeItem('wnzyq_variant_draft'); } catch (e) { if (window.__silent) window.__silent(e); }
 if (_vd && _vd.type === 'variant' && _vd.id === (v ? v.id : null)) {
 vName.value = _vd.name || ''; vTitle.value = _vd.title || ''; document.getElementById('vDescEditor').innerHTML = _vd.desc || '';
 } else {
 vName.value = v ? (v.name || '') : '';
 vTitle.value = v ? (v.title || '') : ''; // R148：类型标题回填
 document.getElementById('vDescEditor').innerHTML = v ? (v.desc || '') : '';
 }
 vHidden.checked = v ? !!v.isHidden : false;
 // 类型图片/视频已并入类型描述编辑器
 vContactUrl.value = v ? (v.contactUrl || '') : '';
 vPrice.value = v ? (v.price || '') : '';
 vSort.value = v ? (v.sort || 0) : 0;
 vResourceCode.value = v ? (v.resourceCode || '') : '';
 /* v546b：输入即规范化——只留大写字母和数字，最多 8 位（与前台分格输入口径一致）。
 不这么做的话，小写/中文/空格也能敲进去，最后保存时才报错，来回折腾。 */
 if (!vResourceCode.__wnCodeFmt) {
 vResourceCode.__wnCodeFmt = 1;
 vResourceCode.addEventListener('input', function () {
 var _p = this.selectionStart;
 var _v = String(this.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
 if (this.value !== _v) { this.value = _v; try { this.setSelectionRange(_p, _p); } catch (eP) {} }
 });
 }
 // R106：绑定设备上限挪进类型表单（未单独设置=1，与后台默认口径一致）
 var _vbl = document.getElementById('vBindLimit');
 _vbl.value = v && v.bindLimit ? v.bindLimit : 1;
 document.getElementById('vContentEditor').innerHTML = v ? (v.resourceContent || '') : '';
 variantMask.classList.add('open');
 /* R241：滚动位置按【弹窗 × 类型】独立 */
 if (window.__modalScroll) __modalScroll.open(variantMask, v ? v.id : 'new');
 }

 // 通用超链接弹窗（一个弹窗两个输入框）
 var linkDialogMask = null; var __linkStashOn = false; // R111：链接弹窗暂存标记
 function showLinkDialog(defaultUrl, defaultText, callback) {
 // 创建弹窗
 if (!linkDialogMask) {
 linkDialogMask = document.createElement('div');
 linkDialogMask.className = 'modal-mask';
 linkDialogMask.id = 'linkDialogMask';
 linkDialogMask.innerHTML = '<div class="modal-box">' +
 '<button class="modal-close-x" data-link-close><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
 '<h2 class="modal-title">插入超链接</h2>' +
 '<div class="form">' +
 '<label>链接地址</label><input id="linkDialogUrl" />' +
 '<label>显示文字 </label><input id="linkDialogText" />' +
 '</div>' +
 '<div class="modal-footer">' +
 '<button class="modal-inner-btn" id="linkDialogOk">确定</button>' +
 '<button class="modal-close" id="linkDialogCancel">关闭</button>' +
 '</div></div>';
 document.body.appendChild(linkDialogMask);
 // R111：×/关闭=丢弃（清两个输入）；点外/Esc=暂存（保留输入，下次打开接着填）
 linkDialogMask.querySelector('[data-link-close]').addEventListener('click', function () {
 try { document.getElementById('linkDialogUrl').value = ''; document.getElementById('linkDialogText').value = ''; } catch (e) { if (window.__silent) window.__silent(e); }
 __linkStashOn = false;
 linkDialogMask.classList.remove('open');
 });
 linkDialogMask.querySelector('#linkDialogCancel').addEventListener('click', function () {
 try { document.getElementById('linkDialogUrl').value = ''; document.getElementById('linkDialogText').value = ''; } catch (e) { if (window.__silent) window.__silent(e); }
 __linkStashOn = false;
 linkDialogMask.classList.remove('open');
 });
 if (window.__modalKit) window.__modalKit.register(linkDialogMask, {
 discard: function () { try { document.getElementById('linkDialogUrl').value = ''; document.getElementById('linkDialogText').value = ''; } catch (e) { if (window.__silent) window.__silent(e); } __linkStashOn = false; linkDialogMask.classList.remove('open'); },
 stash: function () { __linkStashOn = true; linkDialogMask.classList.remove('open'); }
 });
 linkDialogMask.addEventListener('click', function (e) {
 if (e.target === linkDialogMask) { __linkStashOn = true; linkDialogMask.classList.remove('open'); } // R217：恢复点外=暂存（R215 误删）
 });
 }
 // R111：暂存草稿优先回填（点外/Esc 关闭后重开接着填）；无暂存才填默认值
 if (!__linkStashOn) {
 document.getElementById('linkDialogUrl').value = defaultUrl || '';
 document.getElementById('linkDialogText').value = defaultText || '';
 }
 linkDialogMask.classList.add('open');
 // 确定按钮
 var okBtn = document.getElementById('linkDialogOk');
 okBtn.onclick = function () {
 var url = document.getElementById('linkDialogUrl').value.trim();
 var text = document.getElementById('linkDialogText').value.trim();
 if (!url) { toast('请输入链接地址', 'error'); return; }
 if (!text) text = url;
 linkDialogMask.classList.remove('open');
 __linkStashOn = false; // 确定即保存，草稿标记清除
 if (callback) callback(url, text);
 };
 }

 // 类型描述富文本编辑器
 function initVariantRte(toolbarId, editorId, linkBtnId, imgBtnId, videoBtnId, formatBrushBtnId) {
 var editor = document.getElementById(editorId);
 var formatBrushStyle = null; // 格式刷保存的样式

 // 工具栏按钮
 document.querySelectorAll('#' + toolbarId + ' .rte-btn[data-cmd]').forEach(function (btn) {
 btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
 btn.addEventListener('click', function () {
 if (__rte.editor !== editor || !__rte.range) return; /* R217 条7：从未进入编辑器 → 不 focus、不执行（光标不跳输入框） */
 if (!(this.dataset.cmd === 'underline' && rteUnderlineLink(editor))) document.execCommand(this.dataset.cmd, false, null); /* R240：选区在链接内时下划线手动切换 <u> */
 rteFocusStay(editor); /* R240：preventScroll——点按键屏幕不离开光标 */
 });
 });
 // 下拉选择
 document.querySelectorAll('#' + toolbarId + ' .rte-select[data-cmd]').forEach(function (sel) {
 sel.addEventListener('change', function () {
 if (this.value && __rte.editor === editor && __rte.range) { /* R217 条7：有选区才执行，否则只重置下拉不抢焦点 */
 document.execCommand(this.dataset.cmd, false, this.value);
 rteFocusStay(editor); /* R240：preventScroll */
 }
 this.selectedIndex = 0;
 syncSelectDisplay(this); // R166：同步自制下拉显示框回到默认项
 });
 });
 // 格式刷
 if (formatBrushBtnId) {
 var brushBtn = document.getElementById(formatBrushBtnId);
 brushBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
 brushBtn.addEventListener('click', function () {
 if (!formatBrushStyle) {
 // 第一次点击：复制样式
 var sel = window.getSelection();
 if (sel.rangeCount > 0 && !sel.isCollapsed) {
 formatBrushStyle = rteReadBrushStyle();
 brushBtn.classList.add('active');
 toast('格式已复制', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 } else {
 // 第二次点击：应用样式
 var sel2 = window.getSelection();
 if (sel2.rangeCount > 0 && !sel2.isCollapsed) {
 rteApplyBrushStyle(formatBrushStyle);
 rteFocusStay(editor); /* R240：preventScroll */
 toast('格式已应用', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 formatBrushStyle = null;
 brushBtn.classList.remove('active');
 }
 });
 }
 // 插入链接（一个弹窗两个输入框）
 if (linkBtnId) {
 document.getElementById(linkBtnId).addEventListener('click', function () {
 showLinkDialog('', '', function (url, text) {
 var html = '<a href="' + url.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer"><u>' + text + '</u></a>'; /* R240（老板 09-22）：链接默认带下划线改为<u>标记驱动（前台 sanitizeHTML 放行 U 标签）——原先下划线由 CSS 画死，下划线按键加/删<u>看不出变化；改标记后默认带下划线、按键可加可删 */
 rteInsert(__rte.editor, html);
 toast('超链接已插入', 'success');
 });
 });
 }
 // 插入图片（R36：网络地址 + 本地上传共用弹窗）
 if (imgBtnId) {
 document.getElementById(imgBtnId).addEventListener('click', function () {
 showMediaInput('image', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<img src="' + url.replace(/"/g, '&quot;') + '" alt="图片" style="max-width:100%;border-radius:8px;" />';
 rteInsert(__rte.editor || editor, html);
 toast('图片已插入', 'success');
 });
 });
 }
 // 插入视频（R36：网络地址 + 本地上传共用弹窗）
 if (videoBtnId) {
 document.getElementById(videoBtnId).addEventListener('click', function () {
 showMediaInput('video', function (url) {
 if (!url) return;
 url = url.trim();
 var html = '<video src="' + url.replace(/"/g, '&quot;') + '" controls style="max-width:100%;border-radius:8px;"></video>';
 rteInsert(__rte.editor || editor, html);
 toast('视频已插入', 'success');
 });
 });
 }
 bindFileCardManagement(editor); // v328：文件卡管理事件绑定（此前零调用导致死按钮）
 }
 // 初始化类型描述和资源码专属内容的富文本编辑器
 initVariantRte('vDescRteToolbar', 'vDescEditor', 'vDescRteLink', 'vDescRteImg', 'vDescRteVideo', 'vDescFormatBrush');
 initVariantRte('vContentRteToolbar', 'vContentEditor', 'vContentRteLink', 'vContentRteImg', 'vContentRteVideo', 'vContentFormatBrush');
 // 类型编辑器 focus 时锁定当前编辑器（保证链接/图片/视频/颜色插入目标正确）
 ['fDetail', 'vDescEditor', 'vContentEditor'].forEach(function (id) { var _e = document.getElementById(id); if (_e) _e.addEventListener('focus', function () { __rte.editor = _e; }); });

 variantOk.addEventListener('click', function () {
 if (!validateField(vName, '请填写类型名称')) return;
 var name = vName.value.trim();
 /* v546b（老板：资源码只能 8 位，限制一下）——前台解锁是【输满 8 位自动提交】，
 后台却允许存 1 位（实测存了个【A】），客户永远解不开。这里统一成 8 位大写字母/数字。
 留空仍然允许（表示这个类型不发码/暂未发码）。 */
 var _code = String(vResourceCode.value || '').trim().toUpperCase();
 if (_code && !/^[A-Z0-9]{8}$/.test(_code)) {
 toast('资源码要 8 位 ' + _code.length + ' 位）', 'error');
 try { vResourceCode.focus(); vResourceCode.select(); } catch (eS) {}
 return;
 }
 var isLocalVariant = !state.editingId;
 var data = {
 productId: state.editingId,
 name: name,
 title: vTitle.value.trim(), // R148：类型标题随类型一起保存
 desc: window.__rteClean(document.getElementById('vDescEditor')),
 img: '',
 video: '',
 isHidden: vHidden.checked,
 // 图片/视频已并入 desc 编辑器
 contactUrl: vContactUrl.value.trim(),
 price: Number(vPrice.value) || 0,
 sort: Number(vSort.value) || 0,
 resourceCode: _code,
 resourceContent: window.__rteClean(document.getElementById('vContentEditor')),
 // R106：绑定设备上限（<1 或非法一律按 1；不封顶，可填任意大）
 bindLimit: Math.max(1, parseInt(document.getElementById('vBindLimit').value, 10) || 1)
 };
 if (isLocalVariant) {
 var _li = (typeof state._editVariantIdx === 'number') ? state._editVariantIdx : -1;
 if (_li >= 0 && state.variants[_li]) { Object.assign(state.variants[_li], data); } else { state.variants.push(data); }
 state.variants.forEach(function (vv, i) { vv.sort = i + 1; });
 variantDraftPending = false; variantMask.classList.remove('open');
 try { window.__clearEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); } // R248：清除 localStorage 草稿
 toast('类型已新增', 'success');
 renderVariants();
 return;
 }
 // 修复：原先请求发出前就提示"保存成功"并关闭弹窗，失败时造成"假成功"；提示与关窗移到成功分支
 var _variantOkText = variantOk.textContent;
 // R293（用户 09-30）：恢复【确定中】忙碌态——R292 撤掉，老板要求恢复并全系统排查补齐
 variantOk.disabled = true;
 if (window.__btnBusy) window.__btnBusy(variantOk, '确定中');
 var req = state.editingVariantId
 ? api('admin/variants/' + state.editingVariantId, { method: 'PUT', body: JSON.stringify(data) })
 : api('admin/variants', { method: 'POST', body: JSON.stringify(data) });
 req.then(function (res) {
 if (res && res.ok) {
 variantDraftPending = false; variantMask.classList.remove('open');
 try { window.__clearEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); } // R248：清除 localStorage 草稿
 toast('类型已保存', 'success'); if (window.__haptic) window.__haptic(); 
 // R178：本地即时更新类型列表（不等 loadVariants 重拉的网络往返），loadVariants 降级为后台静默同步
 if (state.editingVariantId) {
 var _uv = (state.variants || []).find(function (x) { return x.id === state.editingVariantId; });
 if (_uv) Object.assign(_uv, data);
 } else if (res.id) {
 (state.variants = state.variants || []).push(Object.assign({ id: res.id, bindings: 0 }, data));
 }
 var _uvp = (state.products || []).find(function (x) { return x.id === state.editingId; });
 if (_uvp) _uvp.variants = (state.variants || []).slice();
 renderVariants();
 loadVariants(state.editingId);
 } else {
 if (window.__btnIdle) window.__btnIdle(variantOk); else variantOk.textContent = _variantOkText; variantOk.disabled = false; /* v686 */
 toast(res.msg || '保存失败', 'error');
 }
 }).catch(function () {
 if (window.__btnIdle) window.__btnIdle(variantOk); else variantOk.textContent = _variantOkText; variantOk.disabled = false; /* v686 */
 toast(window.T('netFail'), 'error'); // v294：087 网络提示统一
 });
 });

/* ---------- v386：管理页【信息】中心（顶栏信息键→总统计+三角细项；红点=距上次有新绑定/咨询） ---------- */
(function () {
 /* v394-32：键名统一 wnzyq_ 姓氏（旧键读一次迁移后清除）
 v434 修复：原 lsGet 在键不存在时无条件调用自身=无限递归→RangeError→迁移逻辑永不生效；
 现改为普通一次性迁移（读旧键→写新键→删旧键） */
 var LS_KEY = 'wnzyq_admin_last_seen';
 function lsGet() {
 try {
 var v = localStorage.getItem(LS_KEY);
 if (v) return v;
 var oldV = localStorage.getItem('admin_last_seen');
 if (oldV) { localStorage.setItem(LS_KEY, oldV); localStorage.removeItem('admin_last_seen'); }
 return oldV;
 } catch (e) { if (window.__silent) window.__silent(e); return null; }
 }
 var mask = document.getElementById('infoCtMask');
 if (!mask) return;
 var btn = document.getElementById('topInfoBtn');
 var dot = document.getElementById('infoDot');
 var fmtTime = function (utc) {
 try {
 var d = new Date(String(utc).replace(' ', 'T').replace(/(\.\d+)?$/, '') + (String(utc).indexOf('Z') === -1 && String(utc).indexOf('+') === -1 ? 'Z' : ''));
 if (isNaN(d.getTime())) return String(utc).slice(5, 16);
 var p = function (n) { return n < 10 ? '0' + n : n; };
 return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
 } catch (e) { return String(utc).slice(5, 16); }
 };
 var maskIP = function (ip) {
 var s = String(ip || '');
 if (s.indexOf('设备') === 0) return s;
 var m = s.split('.');
 return m.length === 4 ? m[0] + '.' + m[1] + '.*.*' : s;
 };
 /* v386 规整：CF region 英文 → 中文省份（未收录/为空时隐藏地区前缀） */
 var REGION_CN = { Beijing: '北京', Tianjin: '天津', Hebei: '河北', Shanxi: '山西', 'Inner Mongolia': '内蒙古', Liaoning: '辽宁', Jilin: '吉林', Heilongjiang: '黑龙江', Shanghai: '上海', Jiangsu: '江苏', Zhejiang: '浙江', Anhui: '安徽', Fujian: '福建', Jiangxi: '江西', Shandong: '山东', Henan: '河南', Hubei: '湖北', Hunan: '湖南', Guangdong: '广东', Guangxi: '广西', Hainan: '海南', Chongqing: '重庆', Sichuan: '四川', Guizhou: '贵州', Yunnan: '云南', Tibet: '西藏', Shaanxi: '陕西', Gansu: '甘肃', Qinghai: '青海', Ningxia: '宁夏', Xinjiang: '新疆', 'Hong Kong': '中国香港', Macau: '中国澳门', Taiwan: '中国台湾' };
 var regionLabel = function (r) { return REGION_CN[r] || ''; };
 var WHAT = window.__TYPE_LABEL || { view: '浏览', contact: '咨询客服', resource_unlock: '资源码解锁', favorite: '收藏', bind: '资源解锁', login: '设备登录', audit: '系统操作', ann_read: '公告阅读' }; /* v735 条8：改引 ui-common.js 的唯一映射表（原来这里单独一份，加 favorite 时漏了 → 明细流漏英文） */
 /* v439 #80（复检改版）：每日自动体检发现问题 → 信息中心置顶提醒条（带【去查看】键，点击直达体检详情），不再挂按钮红点 */
 function sysAlertEntry() {
 try {
 var a = JSON.parse(localStorage.getItem('wnzyq_syscheck_alert') || 'null');
 if (!a || !a.n) return '';
 return '<div id="ctSysAlert" style="margin:0 0 10px;padding:9px 11px;background:#fff6e8;border:1px solid #f0c896;border-radius:10px;display:flex;align-items:center;gap:8px;font-size:12px">' +
 '<span style="flex:1;color:#8a5a00;line-height:1.6"><b>⚠ 系统体检发现 ' + a.n + ' 个问题</b><br><span style="font-size: 12px;color:#a07b2a">可能含失效图片 / 失效外链 / 超大图片 / 环境异常</span></span>' +
 '<button type="button" class="btn-blue btn-inline-pd" id="ctSysAlertGo" style="flex:none">去查看</button></div>';
 } catch (e) { return ''; }
 }
 function bindSysAlertGo() {
 var go = document.getElementById('ctSysAlertGo');
 if (!go || go.dataset.bound) return;
 go.dataset.bound = '1';
 go.addEventListener('click', function () {
 try { localStorage.removeItem('wnzyq_syscheck_alert'); } catch (e) {}
 mask.classList.remove('open');
 if (dot) dot.hidden = true;
 /* v593（老板 11-09 第 11 条）：原来点【去查看】会先切到设置页再点体检——把人在的页面拽走。
 现在就地弹体检窗：不切页签、不关当前上下文，看完关掉回原处。 */
 var icb = document.getElementById('imgCheckBtn');
 if (icb) icb.click();
 else if (window.showToast) window.showToast('请刷新页面再试', 'error');
 });
 }
 /* v394-29 数字规范：增量>999 用 k 缩写；总量永远全量（统计卡/首页走 countUp 全量） */
 function fmtNum(n) { return n > 999 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); }
 function render(d) {
 /* v387 A7：四格增量数字滚动（超 1k 仍用 k 缩写直显） */
 var _m = window.__motion;
 function setDelta(id, n) {
 var el = document.getElementById(id);
 if (!el) return;
 /* v587 用户 11-08（第 1 条）：口径已改成【今日 0 点起】，这是【当天累计了多少】，
 不是【比上次多了多少】，所以不能带 + 号——+ 号读起来还是增量，和下面的说明自相矛盾。 */
 if (_m && n <= 999) _m.countUp(el, n, { dur: 700 });
 else el.textContent = fmtNum(n);
 }
 /* v736 条2（老板 12-02：五格 → 四格，顺序 浏览/收藏/咨询/解锁）：
    `ctDBind`（新增绑定）整格已删，这里不再写它——原来那句 `setDelta('ctDBind', …)` 一并删除。
    顺序按格子的视觉顺序排（不影响逻辑，只影响读代码时的对应关系）。 */
 setDelta('ctDView', (d.delta && d.delta.view) || 0);
 setDelta('ctDFav', (d.delta && d.delta.favorite) || 0); /* 原【新增收藏】，v736 起叫【收藏】；`|| 0` 是防御：接口万一没回 favorite（老缓存/降级），也不能在格子里印出 undefined */
 setDelta('ctDContact', (d.delta && d.delta.contact) || 0);
 setDelta('ctDUnlock', (d.delta && d.delta.unlock) || 0); /* 原【内容查看】，v736 起叫【解锁】 */
 /* v458：老板拍板【一天内的可以了】+ 要能看出什么时候同步的 */
 var _now = new Date();
 var _hhmm = ('0' + _now.getHours()).slice(-2) + ':' + ('0' + _now.getMinutes()).slice(-2);
 /* v587 用户 11-08：原来三种口径混在一起（较上次查看 / 今天0点 / 最近24小时），数字互相打架。全部统一为今日 0 点起。 */
 document.getElementById('ctSince').textContent = '数据截至 ' + _hhmm + '，上方四格与下方明细 = 今日 0 点起，带蓝点的是上次查看后新增'; /* v735 条8 A5：四格 → 五格（加了【新增收藏】）；v736 条2：删回四格（去【新增绑定】） */
 /* v735 条8 A2：加【收藏】；v736 条2：把【查看内容】改成与格子同名的【解锁】——原叫法【内容查看】按老板要求不再出现在面板里 */
 document.getElementById('ctToday').textContent = '今日概览：访问 ' + d.today.view + '，咨询 ' + d.today.contact + '，解锁 ' + d.today.unlock + '，收藏 ' + (d.today.favorite || 0) + '，绑定 ' + d.today.bind;
 var list = document.getElementById('ctList');
 var _alert = sysAlertEntry();
 /* 体检提醒插在筛选与列表之前（视觉顺序：⚠提醒 → 只看筛选 → 动态流） */
 var _oldAlert = document.getElementById('ctSysAlert');
 if (_oldAlert) _oldAlert.remove();
 if (_alert) { list.insertAdjacentHTML('beforebegin', _alert); _alert = ''; }
 /* v443 条11（老板拍板）：两个筛选绑定一组一左一右等分；【只看】筛选常显列出员工；灰字说明全去掉；统一下拉组件。 */
 var filterBar = document.getElementById('ctFilterBar');
 if (!filterBar) {
 filterBar = document.createElement('div');
 filterBar.id = 'ctFilterBar';
 filterBar.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 8px';
 filterBar.__adjustCols = function () { var whoEmpty = !(window.__ctWhoOpts && Object.keys(window.__ctWhoOpts).length > 1); this.style.gridTemplateColumns = whoEmpty ? '1fr' : '1fr 1fr'; var w = this.querySelector('#ctWhoSel'); if (w) w.closest('div').style.display = whoEmpty ? 'none' : ''; }; /* v443 条2：无员工时【只看】隐藏并单列（空筛选=看起来是空的） */
 filterBar.innerHTML = '<div style="min-width:0"><select id="ctWhoSel" style="width:100%;box-sizing:border-box;font-size:12px;padding:4px 6px;border:1px solid #dfe7ef;border-radius:6px"></select></div><div style="min-width:0"><select id="ctTypeSel" style="width:100%;box-sizing:border-box;font-size:12px;padding:4px 6px;border:1px solid #dfe7ef;border-radius:6px"></select></div>';
 list.parentNode.insertBefore(filterBar, list);
 var TYPE_OPTS = [['', '全部类型'], ['view', '浏览资源'], ['contact', '咨询客服'], ['resource_unlock', '解锁'], ['favorite', '收藏'], ['ann_read', '公告阅读'], ['bind', '资源解锁'], ['login', '设备登录'], ['audit', '系统操作']]; /* v735 条8 A4：加【新增收藏】并补 `ann_read` 筛选项；v736 条2：原叫法【查看内容】→【解锁】、【新增收藏】→【收藏】，与信息面板四格同名 */
 var tSel0 = filterBar.querySelector('#ctTypeSel');
 tSel0.innerHTML = TYPE_OPTS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('');
 tSel0.value = window.__ctType || '';
 tSel0.addEventListener('change', function () {
 window.__ctType = this.value; window.__ctPage = 1;
 var d3 = window.__lastInfo; if (d3) render(d3);
 });
 filterBar.querySelector('#ctWhoSel').addEventListener('change', function () {
 window.__ctWho = this.value;
 fetchInfo(function (d2) { render(d2); }, window.__ctWho || undefined);
 });
 try { if (typeof makeSelectPicker === 'function') { makeSelectPicker(filterBar.querySelector('#ctWhoSel')); makeSelectPicker(filterBar.querySelector('#ctTypeSel')); } } catch (eM) {}
 }
 /* 【只看】下拉选项=员工名单（来自近期操作记录；没有员工则只有全部动态一项） */
 var _whoOpts = { '': '全部动态' };
 (d.__ctRaw || d.recent || []).forEach(function (r) { if (r.type === 'audit' && r.who && r.who !== 'admin') _whoOpts[r.who] = 1; }); /* v458：名单也取全量，否则切一次筛选人就少了 */
 var _whoSel = filterBar.querySelector('#ctWhoSel');
 window.__ctWhoOpts = _whoOpts;
 try { filterBar.__adjustCols(); } catch (eAC) {}
 /* v458（老板：信息里的筛选失效了）：原来 `_whoSel.dataset.sp ? null : _whoSel` —— 只要这个 select 被
 makeSelectPicker 包装过（信息中心首次渲染时一定会包装），就**永远跳过重建 options**，
 于是【只看】下拉里一个具体人都没有，等于完全不可用。现在无论是否被包装都重建，再让下拉面板刷新。 */
 var _curWho = _whoSel.value;
 _whoSel.innerHTML = Object.keys(_whoOpts).map(function (w) { return '<option value="' + w + '">' + (w || '全部动态') + '</option>'; }).join('');
 _whoSel.value = (_curWho && _whoOpts[_curWho]) ? _curWho : '';
 try {
 if (typeof makeSelectPicker === 'function') { var _rw = makeSelectPicker(_whoSel); if (_rw && _rw.refresh) _rw.refresh(); }
 else if (typeof syncSelectDisplay === 'function') syncSelectDisplay(_whoSel);
 } catch (eW) { if (window.__silent) window.__silent(eW); }
 var _tSel = filterBar.querySelector('#ctTypeSel');
 if (_tSel && _tSel.dataset.sp) { try { if (typeof syncSelectDisplay === 'function') syncSelectDisplay(_tSel); } catch (eS2) {} }
 /* v458（老板：筛选失效）：原来 render 把 d.recent 覆盖成【已筛选】的结果，又把同一个 d 存进 __lastInfo；
 下次换类型时从这份被截断的数据里再筛 → 越筛越空，切回【全部】也回不来（实测 100 条 → 选浏览资源 2 条 →
 改咨询客服 0 条 → 切回全部仍 0 条）。现在把原始全量记在 d.__ctRaw 上，任何切换都从它筛。 */
 if (!d.__ctRaw) d.__ctRaw = (d.recent || []).slice();
 var _recentAll = d.__ctRaw;
 d.recent = window.__ctType ? _recentAll.filter(function (r) { return r.type === window.__ctType; }) : _recentAll;
 window.__lastInfo = d;
 if (!(d.recent || []).length) {
 /* v434：0 值可解释——管理员自己浏览前台不计入（R168-②拍板）。
  v781（老板 2026-12-06）：空态只留大标题，原来那句【自己的浏览不计入统计】副标题已删，
  所以 v735 条8 的 _allZero 判定连同变量一起去掉，不留死代码。 */
 list.innerHTML = _alert + window.__adminEmpty('今日 0 点起暂无动态'); /* v496：空态统一走 __adminEmpty 唯一源 */
 bindSysAlertGo();
 /* v745：空态也要收分页条——原来直接 return，上一轮的【第1页，共4页，70条】会留在空态下面；
 顺带把骨架缓存归零，下次打开不会按旧条数铺一堆灰条。 */
 var _pgE = document.getElementById('ctPager');
 if (_pgE) { _pgE.className = 'uni-pager'; _pgE.innerHTML = ''; _pgE.style.height = ''; _pgE.style.display = 'none'; }
 window.__ctPageRows = 0; window.__ctPagerH = 0;
 try { if (item && item.classList.contains('open')) { var _pE = document.getElementById('ctDetailPanel'); if (_pE) { _pE.style.height = ''; _pE.style.height = _pE.scrollHeight + 'px'; } } } catch (eE) { if (window.__silent) window.__silent(eE); }
 return;
 }
 /* v587 用户 11-07：【数据超过20条也不做分页】。分项动态原来一次全铺，几十条时整屏都是它。
 现在按全站口径一页 20 条，翻页复用 buildUniPager。 */
 var __CT_SIZE = 20;
 var _allRows = d.recent || [];
 var _tPages = Math.max(1, Math.ceil(_allRows.length / __CT_SIZE));
 if (!window.__ctPage || window.__ctPage > _tPages) window.__ctPage = 1;
 var _pStart = (window.__ctPage - 1) * __CT_SIZE;
 var _pageRows = _allRows.slice(_pStart, _pStart + __CT_SIZE);
 var html = _pageRows.map(function (r, ri) {
 var tp = fmtTime(r.at).split(' '); /* v386 规整：时间两行 MM-DD 换行 HH:MM */
 var rl = regionLabel(r.region); /* v386 规整：省份前缀（能取到才显示） */
 var who = maskIP(r.who);
 var target = r.title + (r.extra ? '，' + r.extra : ''); /* extra 仅资源解锁（含类型名）才带 */
 /* v387 A10：时间线圆点逐条弹出（stagger 40ms，cap 12 条） */
 var _d = ' style="--casc-d:' + (Math.min(ri, 12) * 40) + 'ms"';
 /* v454/v458：明细流固定展示最近 24 小时，比上次查看新的行打未读点（原来整条流会随上次查看被清空，进来看一次下次就空了） */
 return '<div class="ct-row wn-tl' + (r.unread ? ' ct-unread' : '') + '"' + _d + '>' + (r.unread ? '<span class="ct-dot" aria-label="未读"></span>' : '') + '<span class="ct-time"><i>' + tp[0] + '</i><i>' + (tp[1] || '') + '</i></span><span class="ct-who">' +
 (rl ? rl + ' ' : '') + String(who).replace(/</g, '&lt;') + '</span><span class="ct-what">' + (WHAT[r.type] || r.type) +
 '</span><span class="ct-target">' + String(target).replace(/</g, '&lt;') + '</span></div>';
 }).join('');
 list.innerHTML = (_pStart === 0 ? _alert : '') + html;
 bindSysAlertGo();
 /* v587：翻页容器（首次创建，之后复用） */
 var _ctPager = document.getElementById('ctPager');
 if (!_ctPager) {
 _ctPager = document.createElement('div');
 _ctPager.id = 'ctPager';
 _ctPager.className = 'uni-pager';
 if (list.parentNode) list.parentNode.insertBefore(_ctPager, list.nextSibling);
 }
 if (window.buildUniPager && _tPages > 1) {
 _ctPager.className = 'uni-pager'; /* v745：脱掉骨架期的 skel 外壳 */
 _ctPager.style.display = '';
 _ctPager.style.height = ''; /* v745：清掉骨架期写入的占位高度，否则分页条被锁在旧高度 */
 window.buildUniPager(_ctPager, {
 page: window.__ctPage, totalPages: _tPages, total: _allRows.length, unit: '条',
 onPage: function (p) { window.__ctPage = p; if (window.__lastInfo) render(window.__lastInfo); }
 });
 } else if (_ctPager) { _ctPager.className = 'uni-pager'; _ctPager.innerHTML = ''; _ctPager.style.height = ''; _ctPager.style.display = 'none'; }
 /* v745：把这一轮的真实量记下来，下一次铺骨架就照这个画（行数 / 行高 / 分页条高度），
 骨架期与加载完高度一致 → 不再有【空一大块】和【加载完猛长一段】 */
 try {
 if (_pageRows.length > 0) window.__ctPageRows = _pageRows.length;
 var _r0 = list.querySelector('.ct-row');
 if (_r0 && _r0.offsetHeight > 0) window.__ctRowH = _r0.offsetHeight;
 var _pg0 = document.getElementById('ctPager');
 window.__ctPagerH = (_pg0 && _pg0.style.display !== 'none' && _pg0.offsetHeight > 0) ? _pg0.offsetHeight : 0;
 } catch (eM0) { if (window.__silent) window.__silent(eM0); }
 /* v587：分项动态是异步渲染的——展开那一刻 panel 还是空的，按空高度设的 max-height 会把后到的内容裁掉。
 内容落地后补一次真实高度。v745：抽成 ctSyncPanel()，骨架期/空态也走同一份逻辑。 */
 try { ctSyncPanel(); } catch (eH) { if (window.__silent) window.__silent(eH); }
}
 function fetchInfo(cb, who) {
 var last = '';
 try { last = localStorage.getItem(LS_KEY) || ''; } catch (e) { if (window.__silent) window.__silent(e); }
 var qs = [];
 if (last) qs.push('last=' + encodeURIComponent(last));
 if (who) qs.push('who=' + encodeURIComponent(who)); /* v439 #116：按人筛选留痕 */
 api('admin/info' + (qs.length ? '?' + qs.join('&') : ''), { method: 'GET' }).then(function (res) {
 if (res && res.ok) cb(res);
 }).catch(function () { if (window.__silent) window.__silent(new Error('info')); });
 }
 /* v434 修复：原存 toISOString() 带 Z 结尾——服务端正则不认，静默回退 24 小时窗，
 【距上次查看】语义失效。现存服务端认的 'YYYY-MM-DD HH:MM:SS'（UTC，与 stats.created_at 同系） */
 function markSeen() {
 try { localStorage.setItem(LS_KEY, new Date().toISOString().slice(0, 19).replace('T', ' ')); } catch (e) { if (window.__silent) window.__silent(e); }
 /* #80：体检提醒未处理（标记还在）时红点保持亮——看过信息中心也不算处理，点了【去查看】才清 */
 var _al = false;
 try { var a = JSON.parse(localStorage.getItem('wnzyq_syscheck_alert') || 'null'); _al = !!(a && a.n); } catch (e) {}
 if (dot) dot.hidden = !_al;
 }
 /* 红点：主视图可见后静默查一次。v442 条2（老板问【红点去不掉的逻辑】）明确并简化口径：
 只有【新访客绑定 / 新咨询 / 体检提醒】才亮——设备登录和系统操作（管理员自己登录、自己改东西都算 audit）
 不再点亮红点（原来连自己登录都亮=几乎永远亮，观感就是【一直去不掉】） */
 function checkDot() {
 var mv = document.getElementById('mainView');
 if (!mv || getComputedStyle(mv).display === 'none') { setTimeout(checkDot, 1200); return; }
 fetchInfo(function (d) {
 var _al = false;
 try { var a = JSON.parse(localStorage.getItem('wnzyq_syscheck_alert') || 'null'); _al = !!(a && a.n); } catch (e) {}
 /* v512（老板：红点怎么看不见了）：原口径只看【新绑定/新咨询/新登录/系统操作】四类，
 自己在后台点来点去永远不亮。现改成【明细里还有未读就亮】，进信息中心看过（关闭即记已读）就灭。 */
 var _unread = (d.recent || []).filter(function (r) { return r && r.unread; }).length;
 if (dot) dot.hidden = !(_unread > 0 || _al);
 });
 }
 window.__syscheckAlertChanged = function () { checkDot(); }; /* #80：自动体检写标记后即时刷新红点 */
 setTimeout(checkDot, 1500);
 /* v512：不刷新页面也能看到新消息——每 60 秒静默查一次，窗口重新获得焦点再查一次 */
 setInterval(function () { try { checkDot(); } catch (e) {} }, 60000);
 try { window.addEventListener('focus', function () { try { checkDot(); } catch (e) {} }); } catch (e) {}
 /* ---------- v745：加载态【骨架】与真实列表同高同量 ----------
 老板 12-02 报的问题（后台 资源管理 → 某条资源的【信息】）：
 弹窗里三条灰条和上一轮的分页条【第1页，共4页，70条】同屏，灰条下面还空了一大块，
 加载完弹窗高度又猛长一段。三个成因，这里一起收掉：
 ① 骨架写死 3 条（34px）——真实一页 20 条、每行 53px，加载完凭空长 ~200px（类型 A/E）；
 ② 骨架只重写 #ctList，没管它的兄弟 #ctPager —— 上一轮的【共 4 页 70 条】原地留着（类型 C）；
 ③ 关闭弹窗时没清 #ctDetailPanel 的内联 height（462px），重开时它还是 462px，
    而里面只有 3 条骨架 + 筛选条 + 分页条 ≈ 252px → 白白空出 210px（类型 B/D）。
 修法：骨架行数/行高/分页条高度全部取上一轮实测值（窗口变量缓存），骨架就画在真实位置上。 */
function ctSkelHTML() {
 /* 行数：上一轮这一页真实渲染了几行就画几行（首次没有历史 → 6 行，接近一屏可见条数）；
 行高：上一轮真实 .ct-row 的 offsetHeight（首次 → 0，交给 CSS 自己按 4 列内容撑，仍与真行同构） */
 var n = window.__ctPageRows || 6;
 if (n > 20) n = 20;
 if (n < 1) n = 1;
 var rh = window.__ctRowH || 0;
 var attr = rh ? ' style="height:' + rh + 'px"' : '';
 var out = '';
 for (var i = 0; i < n; i++) {
 out += '<div class="ct-row ct-skel skel" aria-hidden="true"' + attr + '>' +
 '<span class="ct-time"><span class="sk-line"></span><span class="sk-line"></span></span>' +
 '<span class="ct-who"><span class="sk-line"></span></span>' +
 '<span class="ct-what"><span class="sk-line"></span></span>' +
 '<span class="ct-target"><span class="sk-line"></span></span></div>';
 }
 return out;
}
/* 骨架期把分页条清空：既清掉上一轮的文字，也按上一轮实测高度占位，
 这样【加载完多出一条分页条】那 96px 的增长也不再有。 */
function ctSkelPager() {
 var pg = document.getElementById('ctPager');
 if (!pg) return;
 if (window.__ctPagerH > 0) {
 /* 上一轮有分页条 → 这一轮也几乎肯定有：按同样的高度占位，并画一条浅灰条表示【正在取】，
 不能留成纯白（老板说的【空了一推】就是这么来的）。 */
 pg.className = 'uni-pager skel';
 pg.innerHTML = '<span class="sk-line" style="width:58%;height:1em;margin:0;border-radius:999px"></span>';
 pg.style.display = '';
 pg.style.height = window.__ctPagerH + 'px';
 } else {
 pg.className = 'uni-pager';
 pg.innerHTML = '';
 pg.style.height = '';
 pg.style.display = 'none';
 }
}
/* 内联 height 同步到当前内容：展开态锁成实测高度（保留过渡），收起态交回 CSS 的 height:0。
 不清这一步，重开弹窗时残留的 462px 就是老板看到的那块空白。 */
function ctSyncPanel() {
 var panel = document.getElementById('ctDetailPanel');
 var item = document.getElementById('ctDetailItem');
 if (!panel || !item) return;
 if (!item.classList.contains('open')) { panel.style.height = ''; return; }
 panel.style.height = '';
 panel.style.height = panel.scrollHeight + 'px';
}
if (btn) btn.addEventListener('click', function () {
 mask.classList.add('open'); /* v443 条1（老板拍板）：恢复原逻辑——打开不 markSeen，红点保持到关闭时才算看过 */
 if (window.__haptic) window.__haptic();
 /* v442 条2（老板反馈：内容加载慢、先空后闪动难看）：打开先铺骨架，数据回来再渲染 */
 var _list0 = document.getElementById('ctList');
 if (_list0) _list0.innerHTML = ctSkelHTML();
 ctSkelPager();
 ctSyncPanel();
 fetchInfo(function (d) { render(d); }, window.__ctWho || undefined);
 });
 var fold = document.getElementById('ctFold');
 var item = document.getElementById('ctDetailItem');
 if (fold && item) fold.addEventListener('click', function () {
 var willOpen = !item.classList.contains('open');
 item.classList.toggle('open', willOpen);
 /* v587：用 height 而不是 max-height——实测 max-height 从 0 切到精确 px 时浏览器常常直接算完不给过渡
 （采样 0 → 118 两帧到位）。height 会老老实实从 0 渐变到真实高度。 */
 var panel = item.querySelector('.info-panel');
 if (panel) {
 if (willOpen) {
 panel.style.height = '0px';
 void panel.offsetHeight; /* 强制一次回流，让 0 先落地，再从 0 开始长 */
 panel.style.height = (panel.scrollHeight) + 'px';
 } else {
 panel.style.height = '0px';
 }
 }
 fold.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
 if (window.__haptic) window.__haptic();
 });
 var go = document.getElementById('ctGoStats');
 if (go) go.addEventListener('click', function () {
 markSeen();
 mask.classList.remove('open');
 var t = document.querySelector('.tab[data-tab="stats"]');
 if (t) t.click();
 });
 var close = document.getElementById('ctClose');
 if (close) close.addEventListener('click', function () { markSeen(); mask.classList.remove('open'); });
 mask.addEventListener('click', function (e) { if (e.target === mask) { markSeen(); mask.classList.remove('open'); } });
})();
