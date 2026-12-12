/* admin-edit.js —— 资源编辑：表单回填、保存、类型、富文本/文件卡编辑器
 注：v539 按"主要内容"改的名（原来是 admin-1..5，按行数切）。真正按功能拆分是另一件事，
 所以文件里仍可能有跨模块的代码，改之前先全文搜一下函数名。 */
/* ---------- v587 用户 11-09：详情里的裸链接自动变可点超链接 ----------
 老板截图：编辑资源里那条 https://kk.sviphk.cn/order/index?uid=...&pid=... 是纯文本，点不了。
 这里用 DOM 遍历文本节点，只把【不在 <a> 里】的裸 URL 包成 <a>，
 链接内容**逐字照搬**（规范 9.67：一个字都不许改），只加外壳。 */
window.__linkify = function (html) {
 try {
 var doc = new DOMParser().parseFromString('<div id="__lw">' + html + '</div>', 'text/html');
 var root = doc.getElementById('__lw');
 if (!root) return html;
 var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
 var nodes = [];
 while (walker.nextNode()) nodes.push(walker.currentNode);
 nodes.forEach(function (n) {
 var p = n.parentNode;
 if (p && p.tagName === 'A') return;
 var v = n.nodeValue || '';
 if (v.indexOf('http') < 0) return;
 var parts = v.split(/(https?:\/\/[^\s<>"'，。；）】\]]+)/g);
 if (parts.length < 2) return;
 var frag = doc.createDocumentFragment();
 parts.forEach(function (t) {
 if (!t) return;
 if (/^https?:\/\//.test(t)) {
 var a = doc.createElement('a');
 a.setAttribute('href', t);
 a.setAttribute('target', '_blank');
 a.setAttribute('rel', 'noopener');
 a.textContent = t;
 frag.appendChild(a);
 } else {
 frag.appendChild(doc.createTextNode(t));
 }
 });
 p.replaceChild(frag, n);
 });
 return root.innerHTML;
 } catch (e) { return html; }
};

/* v346 条1/12：后台按功能拆分 第3/5 段（由原 admin.js 物理切分；为支持拆分，已去掉最外层"圈屋"包裹，逻辑与拆分前一致） */
// ---------- 编辑 / 新增资源弹窗 ----------
 document.getElementById('addProductBtn').addEventListener('click', function () { openEdit(null); });

 function openEdit(p) {
 state.editingId = p ? p.id : null;
 state.editingProduct = p;
 editTitle.textContent = p ? '编辑资源' : '新增资源';
 // v294（用户 10-04 02:14）：271 编辑资源时刷新分类
 /* v508：loadCategories 定义在 admin-5 的块级作用域里，外部调用会 ReferenceError（实测打开新增资源报错）——
 加存在性判断，有就刷、没有就跳过（分类在登录时已预载，不刷也不影响使用） */
 try { if (typeof loadCategories === 'function') loadCategories(true); } catch (eLC) {}
 fillCidSelect(p ? p.cid : 0);
 fillProductForm(p);
 // 有草稿直接恢复，不弹确认框（R111 口径：×/取消=丢弃；点外/Esc=暂存草稿，下次打开自动恢复；
 // 草稿改内存存取——刷新即清，与其它弹窗的暂存口径统一）
 try {
 var dd = __editDrafts[p ? p.id : 'new'];
 if (dd) {

 fTitle.value = dd.title || ''; fDesc.value = dd.desc || ''; fDetail.innerHTML = window.__linkify(sanitizeHTML(dd.detail || '')); // v296（用户 10-04 02:44）：安全修复，过滤恶意代码 fImg.value = dd.img || ''; fContactUrl.value = dd.contactUrl || ''; fPrice.value = dd.price || ''; fSort.value = dd.sort || 0; fOnline.checked = !!dd.online && !dd.hidden; fillCidSelect(dd.cid || 0);
 // R267（用户 09-27 15:13）：根因→草稿恢复不调 __setCoverImages，退出再进图库丢失未保存上传的图；修法→完整恢复图库/选中态/链接输入框。
 try { if (window.__setCoverImages) window.__setCoverImages(JSON.parse(dd.cover_images || '[]')); } catch(e) { if (window.__setCoverImages) window.__setCoverImages([]); }
 /* v8xx：专属客服那 4 项（开关 / 名称 / 副标题 / 按键文字）也要按草稿恢复——
    不恢复的唯一后果是"点了关闭再进来，刚填的那几项又空了"，与 R111 的暂存口径直接冲突。
    ⚠ 开关用 Number()===1：草稿里存的是 true / false，老草稿里可能是 undefined（没这个键）= 关。 */
 fContactCustom.checked = Number(dd.contactCustom) === 1;
 fContactTitle.value = dd.contactTitle || '';
 fContactSub.value = dd.contactSub || '';
 fContactBtnText.value = dd.contactBtn || '';
 try { if (window.__edContactLock) window.__edContactLock(); } catch (eLK2) { if (window.__silent) window.__silent(eLK2); }
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 updateImgPreview();
 editMask.classList.add('open');
 /* R241：滚动位置按【弹窗 × 对象】独立——切换资源不继承上一资源滚到的位置，同资源回来恢复原位 */
 if (window.__modalScroll) __modalScroll.open(editMask, p ? p.id : 'new');
 // R113：类型列表复用产品列表随接口已带回的 variants（进后台时已加载好，点开即显；
 // 原先点开弹窗才现场发请求等返回，是【点进去才加载、卡卡的】根因）。
 // 保存/删除/解绑等操作后仍走 loadVariants 刷新并回写缓存，保证下次打开也是最新。
 state.variants = (p && p.id && Array.isArray(p.variants)) ? p.variants.slice() : [];
 renderVariants();
 if (p && p.id && !Array.isArray(p.variants)) loadVariants(p.id); // 兜底：旧缓存无 variants 字段才现场拉
 }

 /* v470：外部采集【用它上架】要把标题/封面/详情预填进新增资源弹窗，故把 openEdit 暴露出去 */
 try { window.__openEdit = openEdit; } catch (eOE) {}

 // 填充资源表单
 function fillProductForm(p) {
 fTitle.value = p ? (p.title || '') : '';
 /* R193c ⑨：程序赋值不触发 input——打开弹窗先清上一轮残留的实时校验红框 */
 clearFieldErr(fTitle);
 clearFieldErr(document.getElementById('fCidDisplay'));
 fDesc.value = p ? (p.desc || '') : '';
 fDetail.innerHTML = p ? window.__linkify(sanitizeHTML(p.detail || '')) : ''; // v296（用户 10-04 02:44）：安全修复，过滤恶意代码
 // R256：封面多图初始化
 var _covArr = p ? (p.coverImages || (p.img ? [p.img] : [])) : [];
 if (window.__setCoverImages) window.__setCoverImages(_covArr);
 else { fImg.value = p ? (p.img || '') : ''; }
 fContactUrl.value = p ? (p.contactUrl || '') : '';
 fContactQr.value = p ? (p.contactQr || '') : ''; /* v385 条11：专属客服二维码回填 */
 /* v8xx（老板：编辑资源里的专属客服「自定义弹窗」开关 / 名称 / 副标题 / 按键文字）：
    开关是数据，按 p 回填 —— 恒用 Number()===1 判，别用 !!p.contactCustom：
    接口可能给字符串 '0'（老数据 / 脚本写入），'0' 是真值，!! 会把它当成"开着"。
    新建（p 为空）一律 false = 老板要的【默认关闭 = 用系统专属客服】。 */
 fContactCustom.checked = p ? Number(p.contactCustom) === 1 : false;
 fContactTitle.value = p ? (p.contactTitle || '') : '';
 fContactSub.value = p ? (p.contactSub || '') : '';
 fContactBtnText.value = p ? (p.contactBtn || '') : '';
 __edContactRefresh(); /* 面板显示同步（收起状态复位，避免上次编辑残留展开） */
 /* v647（老板 11-18 第 7 条【点了关闭或×再进入，窗口还留着上次的状态】）：
    实测根因——×/关闭 只清了草稿（__editDrafts），DOM 上的【专属客服面板已展开 + 图片网络地址框里的旧值】
    从来没人复位，于是下次打开还是上次那一屏。这里每次打开都强制回【收起 + 空网络地址】。 */
 try { if (window.__edContactReset) window.__edContactReset(); } catch (eRC2) { if (window.__silent) window.__silent(eRC2); }
 /* v8xx：开关联动放最后——它要读上面刚填好的 4 个值来决定"能不能点"，
    顺序若在 __edContactReset 之前，复位又把镜像框改一遍，校验按旧值算。 */
 try { if (window.__edContactLock) window.__edContactLock(); } catch (eLK) { if (window.__silent) window.__silent(eLK); }
 fPrice.value = p ? (p.price || '') : '';
 fSort.value = p ? (p.sort || 0) : 0;
 fOnline.checked = p ? !!(p.is_online && !p.is_hidden) : true;
 /* v633：库里历史数据可能是空格分隔（'2026-11-09 08:01'），datetime-local 不认会显示空白，
    用户看不到已设定的时间、一保存就把定时清掉。回显时统一换成 T。 */
 fScheduleOn.value = p ? String(p.schedule_on || '').replace(' ', 'T') : '';
 fScheduleOff.value = p ? String(p.schedule_off || '').replace(' ', 'T') : '';
 updateImgPreview(); // R15：表单填充后强制同步封面预览（程序赋值不触发 input 事件）
 }

 // 草稿保存：点遮罩关闭编辑弹窗时 saveDraft 落盘；自动保存定时器已随旧功能一并清除
 var draftTimer = null;
 function stopAutoSaveDraft() {
 if (draftTimer) { clearInterval(draftTimer); draftTimer = null; }
 }
 // R111：草稿改内存对象（用户定稿：所有页面草稿刷新页面就没）——不再落 localStorage；
 // 顺手清掉历史版本遗留的 product_draft_* 旧键
 var __editDrafts = {};
 try { for (var __lk = localStorage.length - 1; __lk >= 0; __lk--) { var __lkn = localStorage.key(__lk); if (__lkn && __lkn.indexOf('product_draft_') === 0) localStorage.removeItem(__lkn); } } catch (e) { if (window.__silent) window.__silent(e); }
 function saveDraft() {
 if (!editMask.classList.contains('open')) return;
 var draftData = {
 title: fTitle.value,
 desc: fDesc.value,
 detail: serializeDetail(), /* R147：兜底卡还原成 video */
 img: (window.__coverMainImage ? window.__coverMainImage() : fImg.value),
 cover_images: JSON.stringify(window.__coverImages ? window.__coverImages() : (fImg.value ? [fImg.value] : [])),
 contactUrl: fContactUrl.value,
 contactQr: fContactQr.value, 
 /* v8xx：专属客服自定义那 4 项一起进草稿（不存则关掉再开就丢；开关状态也一样） */
 contactCustom: !!fContactCustom.checked,
 contactTitle: fContactTitle.value,
 contactSub: fContactSub.value,
 contactBtn: fContactBtnText.value,
 price: fPrice.value,
 sort: fSort.value,
 online: fOnline.checked,
 hidden: false,
 cid: fCid.value,
 savedAt: new Date().toISOString()
 };
 __editDrafts[state.editingId || 'new'] = draftData;
 }
 function clearDraft() {
 try { delete __editDrafts[state.editingId || 'new']; } catch (e) { if (window.__silent) window.__silent(e); }
 /* R241：草稿丢弃=放弃编辑，同步清该对象的弹窗滚动位置记忆（重开从顶开始） */
 try { if (window.__modalScroll) __modalScroll.forget(document.getElementById('editMask'), state.editingId || 'new'); } catch (e) { if (window.__silent) window.__silent(e); }
 stopAutoSaveDraft();
 }

 // 撤销/重做：交由浏览器原生（Ctrl+Z / Ctrl+Y）；原先自研的撤销栈无任何按钮调用，整块移除

 // 封面图实时预览
 // R15 加固：链接清空时同步清掉 src（杜绝任何残留显示路径）；换新链接时重置 fh 标记，
 // 保证新链接加载失败仍能换上感叹号占位（全局 error 委托只处理第一次失败）
 // R209（用户 09-19 00:31）：根因→输入无效地址时 onerror 反复触发+src 高频切换导致占位框抖动；
 // 修法→300ms 防抖 + 缓存已知坏地址，同地址不再重复触发加载-失败循环
 // R266（用户 09-27 15:08）：根因→admin.js 存在两个 updateImgPreview 行为分叉，
 // 旧路径（单图编辑）有 new Image() 试载保护，R256 新路径（轮播图库）直接 preview.src=url
 // 裸闪破损图标+alt【预览】。修法→提取共享安全加载函数 _safeSetPreview，两处复用消除分叉。
 var __imgPreviewTimer = null;
 var __lastBadUrl = null;
 /* v700（规范 9.9.3【服务端说有小图才请求小图】）：判断这张封面到底有没有服务端小图。
   两个可信来源：① 列表接口给的 p.thumb（v691b 起 cleanProduct 只在真的存在小图时才给值，
   且必须与当前封面同源才算数，否则用户刚改了封面地址就会拿旧小图）；② localStorage 的
   wnzyq_thumb_ok（backfillCoverThumbs 对本页封面做过 HEAD 200 后记下的【已确认有小图】清单）。
   两者都没有 → 返回 ''，调用方直接请原图，**绝不自己拼 _t.webp 去撞 404**。 */
 function __thumbForCover(url) {
 /* 判定全部收在公共层 window.__thumbIfKnown（v700）：服务端 p.thumb（要求同源）+
 wnzyq_thumb_ok 清单，都没有就返回 '' —— 调用方直接请原图，不再自己拼 _t.webp。 */
 try {
 var u = String(url || '');
 if (!u) return '';
 if (window.__thumbIfKnown) return window.__thumbIfKnown(u);
 } catch (e) { if (window.__silent) window.__silent(e); }
 return '';
 }
 function _safeSetPreview(preview, url, opts) {
 opts = opts || {};
 if (!preview) return;
 clearTimeout(__imgPreviewTimer);
 if (url) {
 if (preview.getAttribute('src') !== url) { preview.removeAttribute('src'); preview.classList.remove('media-fail'); }
 preview.classList.add('show'); // 槽先占座（灰底 120×120，图探测完成原位填充）
 } else if (opts.hideEmpty) {
 preview.style.display = 'none';
 preview.classList.remove('show');
 return;
 }
 var doLoad = function () {
 if (url) {
 if (url === __lastBadUrl) {
 preview.onerror = null; preview.dataset.fh = '1';
 preview.src = window.WN_MEDIA_FALLBACK; if (preview && preview.classList) preview.classList.add('media-fail');
 preview.classList.add('show');
 return;
 }
 /* R304 P18（用户 09-30 拍板）：管理页编辑弹窗预览读小图；小图 404（存量旧图还没补到）回退原图探测，原图也失败才占位符。
 v700（规范 9.9.3）：**只有服务端明确给了小图地址才请求小图**。
 原来这里无条件 `thumbOf(url)`（自己拼 `_t.webp`），存量旧图根本没有小图 →
 每开一次编辑弹窗必发 1 条注定 404 的 `_t.webp`，还会给 <img> 留个 media-fail 标记
 （QA 实测：`a445ca35-..._t.webp` → 404 → 回退原图 → `class="... media-fail"`）。
 列表侧（admin-list.js v691b）和资源页（shop.js）早就改成【服务端 thumb 有值才请小图】，
 这里补齐同一口径：拿不到 thumb 就直接请原图，一条多余请求都不发。 */
 var _tUrl = __thumbForCover(url);
 var _probeUrl = _tUrl || url; /* 有服务端小图 → 先请小图；否则直接请原图（不再自己拼 _t.webp） */
 var probe = new Image();
 probe.onload = function () {
 preview.onerror = null; delete preview.dataset.fh;
 preview.classList.remove('media-fail');
 preview.src = _probeUrl;
 preview.classList.add('show');
 };
 probe.onerror = function () {
 if (_tUrl && _probeUrl !== url) {
 var probe2 = new Image(); /* R304 P18：小图缺失 → 回退原图 */
 probe2.onload = function () {
 preview.onerror = null; delete preview.dataset.fh;
 preview.classList.remove('media-fail');
 preview.src = url;
 preview.classList.add('show');
 };
 probe2.onerror = function () {
 __lastBadUrl = url;
 preview.onerror = null; preview.dataset.fh = '1';
 preview.src = window.WN_MEDIA_FALLBACK; if (preview && preview.classList) preview.classList.add('media-fail');
 preview.classList.add('show');
 };
 probe2.src = url;
 return;
 }
 __lastBadUrl = url;
 preview.onerror = null; preview.dataset.fh = '1';
 preview.src = window.WN_MEDIA_FALLBACK; if (preview && preview.classList) preview.classList.add('media-fail');
 preview.classList.add('show');
 };
 probe.src = _probeUrl;
 } else {
 preview.onerror = null; preview.dataset.fh = '1'; __lastBadUrl = null;
 preview.src = window.WN_MEDIA_FALLBACK; if (preview && preview.classList) preview.classList.add('media-fail');
 preview.classList.add('show');
 }
 };
 if (opts.noDebounce) { doLoad(); } else { __imgPreviewTimer = setTimeout(doLoad, 300); }
 }
 function updateImgPreview() {
 // R267（用户 09-27 15:13）：根因→外层旧版读 fImg.value 与图库状态脱节；修法→统一走图库语义，读当前选中槽位。
 var url = (window.__coverMainImage ? window.__coverMainImage() : fImg.value).trim();
 _safeSetPreview(document.getElementById('fImgPreview'), url, { hideEmpty: true, noDebounce: true });
 }
 fImg.addEventListener('input', updateImgPreview);

 // 构建级联分类选择器（一级可直接点选，点箭头展开二级）
 function buildCatPicker(pickerEl, hiddenInput, displayEl, panelEl, selected, opts) {
 opts = opts || {};
 var cats = (state.categories || []).filter(function (c) {
 if (opts.excludeZero && c.id === 0) return false;
 if (opts.topOnly) return c.id !== 0 && (!c.parent_id || c.parent_id === 0);
 return true;
 });
 var tops = cats.filter(function (c) { return c.id !== 0 && (!c.parent_id || c.parent_id === 0); })
 .sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
 panelEl.innerHTML = '';
 if (opts.showAll || opts.allowUncategorized) {
 var all = document.createElement('div');
 all.className = 'cp-item cp-all' + (Number(selected) === 0 ? ' selected' : '');
 all.innerHTML = '<span class="cp-name">' + (opts.allLabel || '全部') + '</span>';
 all.addEventListener('click', function () { pickCatValue(pickerEl, hiddenInput, displayEl, 0, opts.allLabel || '全部', !!opts.showAll, this); });
 panelEl.appendChild(all);
 }
 if (!tops.length) {
 var empty = document.createElement('div');
 empty.className = 'cp-empty';
 empty.innerHTML = window.__adminEmpty('暂无分类'); /* v349 条9：统一空态；v781：副标题已删 */
 panelEl.appendChild(empty);
 }
 tops.forEach(function (top) {
 var subs = cats.filter(function (c) { return c.parent_id === top.id; })
 .sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
 var _hasAllV = !subs.some(function (s) { return String(s.name || '').trim() === '全部'; });
 var row = document.createElement('div');
 row.className = 'cp-item cp-top' + (Number(selected) === top.id ? ' selected' : '');
 var name = document.createElement('span');
 name.className = 'cp-name';
 name.textContent = top.name;
 row.appendChild(name);
 if (subs.length || _hasAllV) {
 var chev = document.createElement('span');
 chev.className = 'toggle-arrow';
 chev.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
 chev.addEventListener('click', function (ev) {
 ev.stopPropagation();
 var childBox = row.nextElementSibling;
 /* v736：方向必须**在切类之前**算出来（下面要按【切之前】的布局量基线高度，切完再量就重复计一次）。 */
 var __willExpand = !childBox.classList.contains('show');
 /* v736（老板 13 条 第 9 条【点击三角展开非常不自然：内容先露出来被裁，等一下模块才拉开】）：
 实测（1440×950，资源页分类筛选）——点三角后 panel.maxHeight 一直是 136px 不动，
 而内容 scrollHeight 已经 310px；t≈250ms 子项长完，t≈282ms 面板才开始从 232 涨到 310（再花 ~200ms）。
 也就是**先裁 250ms、再撑 200ms**，两个动作是串行的。
 修法：在切状态之前就把【面板最终内容高】算出来（= 切前内容高 − 子容器当前高 + 子容器展开后高），
 交给 positionCatPanel(override) 立刻写进面板 max-height——面板和子项**同时**长（面板 CSS 自带
 max-height 过渡，时长同档），任何一帧都不会裁到内容；+300ms 那次重算保留，只做末帧校准（值不变=不动）。 */
 var __panelWant = null;
 try {
 var __panelEl = pickerEl.querySelector('.cat-picker-panel');
 if (!__panelEl && pickerEl.dataset.pickerId) __panelEl = document.querySelector('.cat-picker-panel[data-picker-id="' + pickerEl.dataset.pickerId + '"]');
 if (__panelEl) {
 var __from = 0, __to = 0;
 try { __from = childBox.getBoundingClientRect().height || 0; } catch (eF0) {}
 if (__willExpand) { try { __to = (window.__foldHeight ? window.__foldHeight(childBox) : childBox.scrollHeight) || 0; } catch (eF1) {} }
 __panelWant = Math.max(0, (__panelEl.scrollHeight || 0) - __from + __to);
 }
 } catch (ePW) { __panelWant = null; }
 var expanded = childBox.classList.toggle('show');
 row.classList.toggle('cp-expanded', expanded);
 if (__panelWant) { try { if (pickerEl.classList.contains('open')) positionCatPanel(pickerEl, __panelWant); } catch (ePW2) { if (window.__silent) window.__silent(ePW2); } }
 /* v587：max-height 用真实内容高度。原来靠 CSS 的 0→1200px 定值过渡，
 内容只有几百像素时动画在前 1/6 就走完了，肉眼等于【啪】地瞬开，看不出动效。 */
 /* v587 用户 11-08（第 5 条【第一次展开依然像被挤开，第二次就好了】）：
 第一次展开时，子项是这一刻才第一次参与布局，scrollHeight 量到的往往还不是最终值，
 高度算小了→内容被裁→后面那次补偿再撑开，两次变化叠在一起就是那股顿挫。
 第二次已经布局过，量得准，所以【第二次就好】。
 修法：先把高度钉在 0 并强制一次回流（让布局先落地），再从 0 长到真实高度——
 第一次和第二次走的是同一条路径。 */
 /* v713（全站统一）：改走 window.__foldAnim（与其它 7 处同一份逻辑：起点钉真实 px → 切状态 → 量终点
 真实 px → 过渡）。原来的【先钉 0 + 强制回流 + 再长到 scrollHeight】思路一致但少了对收起方向的
 测量，且 0px 起手会让第一次展开显得【先塌一下】。onDone 里补面板重算，替代原来的 setTimeout(300)。 */
 if (window.__foldAnim) {
 window.__foldAnim(childBox, expanded, function () { childBox.classList.toggle('show', expanded); }, {
 dur: 220, closedMaxHeight: 0, /* v737：240→220 全站统一 */
 onDone: function () { try { if (pickerEl.classList.contains('open')) positionCatPanel(pickerEl); } catch (ePC0) { if (window.__silent) window.__silent(ePC0); } }
 });
 } else if (expanded) {
 childBox.style.maxHeight = '0px';
 void childBox.offsetHeight;
 childBox.style.maxHeight = childBox.scrollHeight + 'px';
 } else {
 childBox.style.maxHeight = '0px';
 }
 /* v587 用户 11-07（【点了展开还不显示内容】【再展开还把一级分类挤出去】）根因：
 面板的 max-height 是【打开下拉那一刻】按当时的 scrollHeight 算死的；
 子分类一展开内容变高，这个高度没跟着变，超出的部分直接被面板 overflow 裁掉——
 看起来就是【点了展开没反应】。展开后必须重算一次面板高度。 */
 /* v587 用户 11-08（第 7 条：【展开的过渡不流畅，像是被挤开一样】）：
 这里原来算**两次**面板高度——展开瞬间一次（量到的是过渡中间值 260，真实 302），
 320ms 后再补一次。面板于是先按小的缩一下、再涨回去，中间那一下就是顿挫感的来源。
 现在只算一次：展开时等子分类高度过渡结束再量，高度只变一次，跟着内容一起长；
 收起时立刻量（内容已经在往回缩，不需要等）。 */
 if (expanded) {
 setTimeout(function () {
 try { if (pickerEl.classList.contains('open')) positionCatPanel(pickerEl); } catch (ePC2) { if (window.__silent) window.__silent(ePC2); }
 }, 300);
 } else {
 try { positionCatPanel(pickerEl); } catch (ePC) { if (window.__silent) window.__silent(ePC); }
 }
 });
 row.appendChild(chev);
 }
 row.addEventListener('click', function () { pickCatValue(pickerEl, hiddenInput, displayEl, top.id, top.name, false, this); });
 panelEl.appendChild(row);
 var childBox = document.createElement('div');
 childBox.className = 'cp-children';
 // 一级分类下的"全部"（等价选中该一级全部子分类）；已有同名"全部"二级则不重复插入
 // R147（用户 01:07）：资源分类选择（编辑/批量移动）禁用该虚拟行——选它会把 cid 设为一级 id（伪分类）；
 // 筛选场景（filterCatPicker showAll）保留。一级行本身仍可直接点选（合法：一级可挂资源）。
 /* v797（QA 实测：选中「手机号卡」后 .selected / ariaTrue 都是两项 = ['手机号卡','全部']）：
 这一行的**值**和它的一级行完全相同（都是 top.id，点它 `pickCatValue(..., top.id, top.name)`），
 原来两边都按 `Number(selected) === top.id` 判定，于是同一个值把两行同时标成 selected —— 单选 listbox 里出现
 两个 aria-selected="true"，读屏会念成"两项都选中"。
 选定唯一性口径：**一级行胜出**，这个合成的「全部」子行不带 selected。
 为什么让一级行胜出（而不是反过来）：① 一级行的语义正是"该分类（含子分类）"，与后台 cid 口径一致
 （products.js 对一级 cid 会自动展开成 `cid = top OR cid IN (subIds)`）；② 这个子行只是"别名/快捷入口"，
 值一模一样，如果让它高亮，用户点一级行却看到子行亮，反而更迷惑。 */
 if (_hasAllV && !opts.noSubAll) { var _allr = document.createElement('div'); _allr.className = 'cp-item cp-sub'; var _alln = document.createElement('span'); _alln.className = 'cp-name'; _alln.textContent = '全部'; _allr.appendChild(_alln); _allr.addEventListener('click', (function (ti, tn) { return function () { pickCatValue(pickerEl, hiddenInput, displayEl, ti, tn, false, this); }; })(top.id, top.name)); childBox.appendChild(_allr); }
 subs.forEach(function (sub) {
 var srow = document.createElement('div');
 srow.className = 'cp-item cp-sub' + (Number(selected) === sub.id ? ' selected' : '');
 var sname = document.createElement('span');
 sname.className = 'cp-name';
 sname.textContent = sub.name;
 srow.appendChild(sname);
 srow.addEventListener('click', function () { pickCatValue(pickerEl, hiddenInput, displayEl, sub.id, sub.name, false, this); });
 childBox.appendChild(srow);
 });
 /* v614：一级分类下一个子分类都没有时，不要把这个空的 .cp-children 塞进面板。
 它带 role="group"，ARIA 规定 group 必须有自己的成员；空 group 会被 axe 判成
 【aria-required-children】（严重级），今天无障碍测试就是这么红的。
 有子项才 append，没子项整块不渲染（视觉一致：本来也是空的）。 */
 if (childBox.childElementCount > 0) panelEl.appendChild(childBox);
 });
 var sel = Number(selected);
 var found = (state.categories || []).find(function (c) { return Number(c.id) === sel && !(opts.excludeZero && Number(c.id) === 0); });
 var txtEl = displayEl.querySelector('.cpd-text');
 if (sel === 0 && (opts.showAll || opts.allowUncategorized)) { txtEl.textContent = opts.allLabel || '全部（未分类）'; txtEl.classList.add('placeholder'); }
 else if (found) { txtEl.textContent = found.name; txtEl.classList.remove('placeholder'); }
 else { txtEl.textContent = opts.placeholder || '请选择资源分类'; txtEl.classList.add('placeholder'); }
 hiddenInput.value = sel || 0;
 }
 /* v797 A2：触发键的展开态必须能被读屏/键盘用户感知。
   QA 实测（CDP getFullAXTree）：触发键 .cat-picker-display 只有 role=button，没有 aria-expanded / aria-haspopup，
   而闭合面板里的 option 又一直留在无障碍树里 —— 键盘/读屏用户既不知道自己打开了什么，也不知道现在是什么状态
   （对照前台 /shop 排序下拉：`button "排序类型" hasPopup=listbox expanded=false→true`）。
   这里两件事一起做：aria-haspopup 按【此刻面板 role】重算；aria-expanded 每次按【真实 open 状态】重写。
   为什么抽成一个函数：开、关两条链路都要同步（下面各处 class 变更点全部调它）——
   同一个口径只写一份，避免哪天只在【开】的一侧更新、【关】的一侧留下 expanded=true 的假状态。

   v799（规范 §19.23c）：aria-haspopup 原来是"只补一次、有就不覆盖"，写死成 listbox。
   但面板 role 是随加载状态变的（§19.133 第 4 条：空面板 / 含原生控件 → role=group），
   于是 fCidPicker / catParentPicker / batchCatPicker 这三个**空面板**时期
   写着"我能弹出列表框"、实际弹出的是一个 role=group 的普通分组 —— 值与对象不一致。
   现在改成【每次都按面板此刻的 role 重算】，判据按同一时刻对齐：
     面板 role=listbox  → aria-haspopup="listbox"
     面板 role=group    → **不写**这个属性（此刻它不是一个可弹出列表，就不该声称能弹）
     面板根本没有 role  → 同上，不写
   为什么选"不写"而不是写 "menu"：aria-haspopup 宣示的是"我能弹出 X"。空面板此刻弹不出任何列表，
   写成 "menu" 只是把一句假话换成另一句假话（面板 role 仍是 group，menu↔group 依然不匹配 §19.23c 的成对判据）。
   规范原文给的两个选项里，"不写"是唯一能让【值与对象在任意时刻都自洽】的那个；
   展开/收起状态另有 aria-expanded 承担，读屏不会因此丢失"能不能展开"这条信息。
   面板 role 由 __panelRole() 单点计算（下面 ensurePickable 也调它），保证两边永远是同一套判据。 */
function syncPickerAria(picker) {
 var disp = picker && picker.querySelector ? picker.querySelector('.cat-picker-display') : null;
 if (!disp) return;
 var panel = picker.querySelector('.cat-picker-panel');
 if (!panel && picker.dataset && picker.dataset.pickerId) panel = document.querySelector('.cat-picker-panel[data-picker-id="' + picker.dataset.pickerId + '"]');
 /* v799：面板存在就先把 role 定下来（单点计算，幂等），再拿它反推 aria-haspopup。
 这样 syncPickerAria 不再依赖"ensurePickable 已经跑过一轮"，任何时刻写出来的都是【同一时刻】的那一对值。 */
 var role = panel ? __panelRole(panel) : null;
 var wantPop = (role === 'listbox') ? 'listbox' : null;
 if (wantPop) {
  if (disp.getAttribute('aria-haspopup') !== wantPop) disp.setAttribute('aria-haspopup', wantPop);
 } else if (disp.hasAttribute('aria-haspopup')) {
  disp.removeAttribute('aria-haspopup');
 }
 /* 面板有两种存活形态（v454 踩过只认一种的坑）：被移到 body 时只有面板自身 .open 能代表展开；
 留在容器内时 picker 的 .open 也算。两种都要认。 */
 var open = picker.classList.contains('open') || !!(panel && panel.classList.contains('open'));
 var want = open ? 'true' : 'false';
 if (disp.getAttribute('aria-expanded') !== want) disp.setAttribute('aria-expanded', want);
}
/* v799（规范 §19.23c + §19.133 第 4 条）：面板 role 的**唯一**计算点。
 两条既有口径原样保留，只是从 ensurePickable 里抽出来给 syncPickerAria 共用：
 ① 面板里有【搜索/清空】这类原生控件时不能当 listbox——listbox 只允许 option / group 两种子角色，
    混进一个 button 就是结构错误（axe: children not allowed）。这种情况退成 group。
 ② 空面板（还没加载出分类）→ role=group，否则 listbox 没有 option 子项，属于结构错误。
 幂等：算出来的 role 与已挂的一致就不碰 DOM。 */
function __panelRole(p) {
 if (!p || !p.querySelector) return null;
 var hasOpt = !!p.querySelector('.cp-item');
 /* 注意是【任意后代】不是【直接子元素】：选项行里有【复制码】按钮时，那个 button 依然算 listbox
    拥有的子元素（ARIA 的所有关系是整棵子树），所以只要面板里出现原生控件就退成 group。 */
 var hasCtl = !!p.querySelector('button,a[href],input,select,textarea');
 var role = (hasOpt && !hasCtl) ? 'listbox' : 'group';
 if (p.getAttribute('role') !== role) p.setAttribute('role', role);
 return role;
}

/* v797【收起】：四处收起链路（选值 / 切到另一个下拉 / 点空白 / 滚出视野）与 Esc 全部共用这一份。
   ⚠ 顺序是硬要求 —— **先摘 .open 让它淡出，240ms 之后再把面板搬回容器**。
   原来"搬 DOM 与切类在同一个任务里"，浏览器拿不到 before-change style，opacity / max-height 过渡被整段跳过
   （QA 用 rAF 逐帧采样 + 四次受控实验定位：同任务时 t=15ms opacity 就已经是 1，收起 50ms 内就 hidden）。
   延迟搬回的三条守卫：
     ① 期间又被打开（.open 回来了）→ 跳过，绝不把正在显示的面板搬走；
     ② picker 已从 DOM 移除（列表重渲染）→ 跳过；
     ③ 同一 picker 重复收起 → 取消上一个定时器，避免多个回调互相打架。
   为什么"搬回"必须等淡出走完：面板在 body 上时靠自身 .open 显示，摘掉 .open 后由基础规则按
   `visibility 0s linear --dur-mid` 延迟 220ms 才真正隐藏 —— 这 220ms 内它必须留在原处继续淡出。 */
var __pkReparentTimers = new WeakMap();
function closeCatPicker(picker) {
 if (!picker || !picker.classList) return;
 var panel = picker.querySelector('.cat-picker-panel');
 if (!panel && picker.dataset && picker.dataset.pickerId) panel = document.querySelector('.cat-picker-panel[data-picker-id="' + picker.dataset.pickerId + '"]');
 picker.classList.remove('open');
 if (panel) panel.classList.remove('open');
 syncPickerAria(picker);
 if (!panel || panel.parentNode === picker) return; /* 面板已在本容器内：不需要搬回 */
 var prev = __pkReparentTimers.get(picker);
 if (prev) clearTimeout(prev);
 var tk = setTimeout(function () {
 __pkReparentTimers.delete(picker);
 if (!panel.classList.contains('open') && !picker.classList.contains('open') && picker.isConnected) {
 try { picker.appendChild(panel); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 }, 240); /* 240ms = --dur-mid(220ms) + 余量 */
 __pkReparentTimers.set(picker, tk);
}

function pickCatValue(pickerEl, hiddenInput, displayEl, id, name, grey, srcEl) {
 hiddenInput.value = id;
 var txtEl = displayEl.querySelector('.cpd-text');
 txtEl.textContent = name;
 txtEl.classList.toggle('placeholder', !!grey); /* R215 条2：筛选【全部】=未筛选，统一灰占位 */
 document.querySelectorAll('.cat-picker.open, .select-picker.open').forEach(function (p) { closeCatPicker(p); });
 /* v797（#11 残余②）：选中态必须写回 aria —— 原来只摘 .selected 类，aria-selected 永远停在旧项，
 读屏念到"已选中"的还是上一次那个。做法：先把本面板所有 option 置 false，再把真正命中的那一项置 true。
 面板此刻通常已经不在 picker 里（搬去 body 了），所以两个位置都要找。 */
 var __pkPanel = pickerEl.querySelector('.cat-picker-panel');
 if (!__pkPanel && pickerEl.dataset.pickerId) __pkPanel = document.querySelector('.cat-picker-panel[data-picker-id="' + pickerEl.dataset.pickerId + '"]');
 var __picked = (srcEl && srcEl.closest) ? srcEl.closest('.cp-item') : null;
 if (__pkPanel) {
 Array.prototype.forEach.call(__pkPanel.querySelectorAll('.cp-item'), function (el) {
 el.classList.remove('selected');
 if (el.getAttribute('role') === 'option') el.setAttribute('aria-selected', 'false');
 });
 }
 if (__picked) {
 __picked.classList.add('selected');
 if (__picked.getAttribute('role') === 'option') __picked.setAttribute('aria-selected', 'true');
 }
 /* 焦点送回触发键：选完人还留在面板里的话，下一次 Tab 会从页尾重新走一遍（面板通常挂在 body 末尾）。 */
 try { displayEl.focus({ preventScroll: true }); } catch (eF) { try { displayEl.focus(); } catch (eF2) {} }
 if (!document.getElementById('batchCatMask').classList.contains('open') && !document.getElementById('catMask').classList.contains('open') && typeof onProductCidChange === 'function') onProductCidChange(id);
 }
 document.addEventListener('click', function (e) {
 var disp = e.target.closest ? e.target.closest('.cat-picker-display') : null;
 if (disp) {
 /* v799：本次展开是不是【鼠标/触屏】点的？判据 `e.detail`——真实鼠标/触屏 click 的 detail ≥ 1，
 `element.click()` 合成出来的是 0，而键盘那条路（Enter / Space 展开）走的就是 `disp.click()`。
 用它区分，键盘路径一个字节都不变。为什么需要区分：见下面 rAF 里那段长注释。 */
 var __byPointer = (e.detail || 0) > 0;
 var picker = disp.closest('.cat-picker, .select-picker');
 var wasOpen = picker.classList.contains('open');
 /* v797：先全部收起（closeCatPicker 内部：摘类→淡出→240ms 后才搬回容器），再开新的那个 */
 document.querySelectorAll('.cat-picker.open, .select-picker.open').forEach(function (p) { closeCatPicker(p); });
 if (!wasOpen) {
 picker.classList.add('open');
 /* v413 条8：面板归属防御——面板此前被移入 body 时，cat-picker 的后代选择器 CSS 会失效
 =【偶尔点不开，刷新才行】。打开前无条件把面板找回来（data-picker-id 全局查）：
 cat-picker 归位容器内、select-picker 保持 body 挂载 */
 var pp = picker.querySelector('.cat-picker-panel');
 if (!pp && picker.dataset.pickerId) pp = document.querySelector('.cat-picker-panel[data-picker-id="' + picker.dataset.pickerId + '"]');
 if (pp) {
 /* v454（老板反馈：资源管理的分类/状态筛选点了没反应；有的下拉能撑开有的撑不开）：
 根因是【面板在数据到位前就建好了】——buildCatPicker 读 state.categories 时还是空的，
 面板里一个 cp-item 都没有，下面的【空内容自动收起】直接把下拉关掉，看起来就是筛选失效。
 这里在打开时补建一次：分类筛选重跑 initFilterCatPicker，原生 select 派生的重跑 refresh。 */
 if (!pp.querySelector('.cp-item')) {
 try {
 if (picker.id === 'filterCatPicker' && typeof initFilterCatPicker === 'function') initFilterCatPicker();
 else {
 var _sib = picker.nextElementSibling;
 if (_sib && _sib.tagName === 'SELECT') { var _ref = spRefs.get(_sib); if (_ref && _ref.refresh) _ref.refresh(); }
 }
 } catch (eLR) { if (window.__silent) window.__silent(eLR); }
 pp = picker.querySelector('.cat-picker-panel') || pp;
 }
 /* v416 条3：空内容自动收起（对齐资源页分类三角逻辑）——面板没有任何可选项时不展开 */
 if (!pp.querySelector('.cp-item')) { closeCatPicker(picker); return; }
 /* v442 条10（老板反馈：下拉内容与下拉位置大幅偏移，全系统修）：原来只有 select-picker 面板移到 body，
 纯 cat-picker 的面板留在原地——弹窗打开动画（modalIn 的 scale）期间/任何 transform 祖先存在时，
 position:fixed 面板的基准点变成该祖先 → 面板整体错位。统一全部移到 body，彻底斩断 transform 影响。 */
 if (pp.parentNode !== document.body) document.body.appendChild(pp);
 /* v8xx：每次打开都把"用户已手动滚动"标记清掉——这一次打开仍然需要把【已选中项】滚进可视区；
 标记只在本轮打开期间有效，收起后下次重开重新来过。 */
 pp.__cpUserScrolled = false;
 /* v797【展开】：搬 DOM 与切 .open 必须落在**不同帧**——同一任务里浏览器拿不到 before-change style，
 opacity / max-height 过渡被整段跳过（QA 用 rAF 逐帧采样 + 四次受控实验定位：
 生产路径同任务时 t=15ms opacity 就已经是 1，等于没有淡入）。推迟一帧即可：
 本帧面板已经 append 到 body、但还没有 .open（不可见、已参与布局），所以下面 positionCatPanel
 量到的 scrollHeight 依然准确；下一帧再切类，淡入从 opacity:0 正常起跑。
 v797 实测基准（QA rAF 复采）：切类后 **50ms opacity ≈ 0.7** —— 缓动 cubic-bezier(.22,1,.36,1)
 前段极快（老曲线，非本批引入）。判据是"落在 (0,1) 区间"= 过渡真的在跑，**别按线性换算**
 （线性算出来约 0.15，会让人误判成"动效没生效"）。 */
 requestAnimationFrame(function () {
 if (!picker.classList.contains('open')) return; /* 这一帧内又被关掉了：不要把它重新打开 */
 pp.classList.add('open');
 /* v799（QA 线上实测的退化，必须补）：面板上面第 505 行就被 appendChild 搬到了 body 末尾，
 所以在 DOM 顺序上它排在整页**最后**。§19.133 第 5 条把 tabindex 收到「只剩第一项可 Tab」之后，
 「鼠标点开 → 焦点留在触发键/body」这条链路就彻底断了：按 Tab 要按 DOM 顺序走，而面板在页尾，
 于是直接跳到别的元素；方向键因为焦点不在面板里，全都不生效（QA 实测：鼠标开 → OUT:BODY，按 ↓ 不动）。
 键盘那条路没事，是因为它自己有"展开后 130ms 主动聚焦第一项"的补丁（v584b，见本文件键盘段）。
 所以这里只给**指针触发**的展开补同样的动作，键盘路径不碰（`__byPointer` 为 false 时整段跳过）。
 时机：`.open` 加上后紧跟一帧再聚焦（本帧只加类，浏览器要下一次样式计算才认它可见；
 对 visibility:hidden 的元素 focus() 是静默失败的）；再补一次 130ms——与键盘路径同款时机，
 因为 max-height 从 0 起跑的动效里，过早的 focus 可能被浏览器丢掉。第二次带"焦点已在面板内就跳过"的守卫，
 所以既不会跟键盘路径抢焦点，也不会把用户刚用 ↓ 移动过去的位置拽回第一项。 */
 if (__byPointer) {
 var __focusFirstItem = function () {
 if (!pp.classList.contains('open')) return;
 if (pp.contains && pp.contains(document.activeElement)) return; /* 焦点已经在面板里（键盘路径/用户已移动）：不抢 */
 var _first = pp.querySelector('.cp-item');
 if (!_first) return;
 try { _first.focus({ preventScroll: true }); } catch (eF0) { try { _first.focus(); } catch (eF1) { if (window.__silent) window.__silent(eF1); } }
 };
 requestAnimationFrame(function () { requestAnimationFrame(__focusFirstItem); });
 setTimeout(__focusFirstItem, 130);
 }
 });
 }
 positionCatPanel(picker);
 syncPickerAria(picker); /* v797 A2：展开后立刻写 aria-expanded=true（不放 setTimeout：读屏/键盘用户下一次操作前就要是 true） */
 /* v442 条10：动画期间测量会偏——双 rAF 避开起始帧 + 动画结束（约 300ms）后再校准一次 */
 requestAnimationFrame(function () { requestAnimationFrame(function () { if (picker.classList.contains('open')) positionCatPanel(picker); }); });
 setTimeout(function () { if (picker.classList.contains('open')) positionCatPanel(picker); }, 320);
 }
 return;
 }
 if (!(e.target.closest && (e.target.closest('.cat-picker') || e.target.closest('.select-picker')))) {
 /* v797：点空白处收起 → 走统一的 closeCatPicker（摘类让它淡出，240ms 后才搬回容器） */
 document.querySelectorAll('.cat-picker.open, .select-picker.open').forEach(function (p) { closeCatPicker(p); });
 }
 });
 /* v797（#11 残余①）：面板开着时按 Esc 收不起来（QA 实测 openBefore=true → openAfter=true）。
   为什么挂在 **window 捕获**而不是 document：admin 页的 Esc 链（ui-common 的灯箱/客服/弹窗 kit）
   是 document 捕获 + 本文件加载更晚，同级监听永远抢不过它；只有 window 捕获能保证
   "面板开着时 Esc 先关面板"，而且 e.stopPropagation() 一按就把这条链整段截住，不会连带关掉下面那层弹窗。
   只在面板**确实 open**时才拦（其余情况一个字节都不碰，灯箱/详情/右键菜单的 Esc 原样生效）。 */
window.addEventListener('keydown', function (e) {
 if (e.key !== 'Escape' && e.key !== 'Esc') return;
 if (e.__escPre) return; /* 已有更高优先级的 Esc 处理（如富文本放大态）先认领了这次按键 */
 var openPk = document.querySelector('.cat-picker.open, .select-picker.open');
 var openPanel = openPk ? null : document.querySelector('.cat-picker-panel.open');
 if (!openPk && !openPanel) return;
 e.__escPre = true; /* 沿用全站 __escPre 约定：其它 Esc 处理器看到它就不再关下一层 */
 e.preventDefault();
 e.stopPropagation();
 if (openPk) {
 var pkDisp = openPk.querySelector('.cat-picker-display');
 closeCatPicker(openPk);
 if (pkDisp) { try { pkDisp.focus({ preventScroll: true }); } catch (eF) { try { pkDisp.focus(); } catch (eF2) {} } }
 } else {
 /* 极端兜底：只找到"面板自己带 .open"（容器没有 open）。此时没有可回焦的触发键，就只让它淡出。 */
 var pk2 = openPanel.closest ? openPanel.closest('.cat-picker, .select-picker') : null;
 if (pk2) closeCatPicker(pk2); else openPanel.classList.remove('open');
 }
}, true);

// 面板定位：fixed 跟随触发按钮，避免被弹窗/容器裁剪（分类与通用选择器共用）
 /* v736（老板 13 条 第 9 条）：加第 2 个可选参数 wantOverride。
    原来面板高度只能用【当下】的 panel.scrollHeight 算，而展开一级分类的子项时，
    面板内容是一帧一帧长高的（子容器 max-height 240ms 过渡）——于是面板只能等过渡结束
    （+300ms 那个 setTimeout）才重新量，中间这几百毫秒下面几行被 max-height 裁掉。
    调用方在**展开动作开始前**就把【最终内容高】算好传进来，面板当场长到位，
    内容在已经够高的框里长出来，永远不会被裁——这就是老板要的【展开即到位】。 */
 function positionCatPanel(picker, wantOverride) {
 var panel = picker.querySelector('.cat-picker-panel');
 if (!panel && picker.dataset.pickerId) {
 panel = document.querySelector('.cat-picker-panel[data-picker-id="' + picker.dataset.pickerId + '"]');
 }
 var disp = picker.querySelector('.cat-picker-display');
 if (!panel || !disp) return;
 var r = disp.getBoundingClientRect();
 /* v417 条7：面板钳制在所属弹窗盒内——原 max-height 264px 定值在弹窗下半部展开时，
 面板整块冲出弹窗底缘悬在遮罩上（实测超出 45~53px，内容多时更甚）。
 改：有弹窗祖先则以弹窗盒（上下各留 8px）为界，高度按所选侧实际空间自适应；
 页面级无弹窗则维持只钳视口。
 v8xx 起上下界只负责"边界值"，方向的判断改见下面【下开优先】四条分支
 （原来那句"下方空间不足自动上翻、保底 96px"已被替换，不要再按它理解）。 */
 var mb = picker.closest ? picker.closest('.modal-box') : null;
 var mbr = mb ? mb.getBoundingClientRect() : null;
 var limTop = mbr ? Math.max(8, mbr.top + 8) : 8;
 var limBot = mbr ? Math.min((window.innerHeight || 900) - 8, mbr.bottom - 8) : (window.innerHeight || 900) - 8;
 var want = (typeof wantOverride === 'number' && wantOverride > 0) ? wantOverride : (panel.scrollHeight || 240);
 var spaceBelow = limBot - (r.bottom + 4);
 var spaceAbove = (r.top - 4) - limTop;
 var top, maxH;
 /* v8xx（老板反馈【小按钮弹出大面板，整块翻到 365px 之外】）：
 实测（富文本【字号】下拉，1080×712 / 1280×720 / 390×844 三个视口一致）——
 触发键 80×32 位于 y=554~586，面板 180×360（8 个字号档）跑到 y=189~549，
 面板整块贴在按钮**上方 360px** 处：用户刚点的按钮在这里，面板却在很远的上方，找不到。
 根因不是"没渲染完就量"（已有调用点 + 双 rAF + 320ms 三重校正），而是**判据本身**：
 旧逻辑问的是【能不能完整装下】——spaceBelow(≈74) < want(360) 且 < spaceAbove(≈499)
 → 走 else 整块上翻；而上翻侧空间足够大，max-height 一点都没缩，于是面板满高飞走。
 新判据：【下开优先】。下方只要放得下一整行，就贴着触发键下开、面板压矮、内部滚动
 （.cat-picker-panel 的 CSS 已自带 overflow-y:auto，不需要额外加样式）；
 只有连一整行都放不下（真没空间）才整块上翻，且**上翻时高度也必须按上方实际空间钳制**，
 否则上方装不下时面板会溢出视口/弹窗盒。
 补充：旧代码两侧都写死 Math.max(96, ...) 兜底——当可用空间只有 74px 时反而给出 96px 高度，
 面板会越过 limBot 探进遮罩 22px。这里把兜底降到"一行"（44px），不再无脑超发。 */
 var __CP_ROW = 42;      /* 单行实高：admin.css `.cp-item{height:42px}` */
 var __CP_ROW_GAP = 2;   /* 单行外边距：admin.css `.cp-item{margin-top:2px}` */
 var __CP_PAD = 10;      /* 面板上下内边距 4+4 + 上下边框 1+1 */
 var __CP_ITEM = __CP_ROW + __CP_ROW_GAP;          /* 44：一行占位 */
 var __CP_MIN_USABLE = __CP_ITEM + __CP_PAD;       /* 54：能完整露出一行才值得下开 */
 var __CP_MIN_H = __CP_ITEM;                       /* 44：兜底最小高度（宁可滚动，不塌成一条） */
 if (spaceBelow >= want) {
  /* ① 下方完整装得下：下开、按内容原高（最常见路径，行为与旧版一致） */
  top = r.bottom + 4;
  maxH = want;
 } else if (spaceBelow >= __CP_MIN_USABLE) {
  /* ② 装不下但够一整行：**仍然下开**，只把高度压到可用空间，内部滚动。
     ← 本次修复的关键分支：面板永远贴着触发键，不再整块翻到几百像素之外 */
  top = r.bottom + 4;
  maxH = Math.max(__CP_MIN_H, spaceBelow);
 } else if (spaceAbove >= __CP_MIN_USABLE) {
  /* ③ 下方连一行都放不下、上方够：才整块上翻；高度按上方实际空间钳制，不溢出 */
  maxH = Math.max(__CP_MIN_H, Math.min(want, spaceAbove));
  top = Math.max(limTop, r.top - 4 - maxH);
 } else {
  /* ④ 上下都紧张（弹窗被压得极矮等极端情况）：哪边空间大用哪边，高度到底限，靠滚动 */
  if (spaceBelow >= spaceAbove) {
   top = r.bottom + 4;
   maxH = Math.max(__CP_MIN_H, spaceBelow);
  } else {
   maxH = Math.max(__CP_MIN_H, Math.min(want, spaceAbove));
   top = Math.max(limTop, r.top - 4 - maxH);
  }
 }
 panel.style.maxHeight = maxH + 'px';
 panel.style.top = top + 'px';
 /* v587 用户 11-07 第 3 条：展开后要把【当前已选中的分类】滚进可视区。
 资源页分类栏当时修了，后台这个分类选择器漏了——面板一打开选中项可能停在滚动区外，
 看上去就像【没选中】。只在真的滚出可视区时才动，避免每次打开都强行跳。 */
 try {
 var _selItem = panel.querySelector('.cp-item.selected');
 /* v8xx（B：治果）：用户已经手动滚过这个面板，就**永远**不再自动纠正滚动位置。
 面板被压矮后（内部可滚）这条判断是必须的——否则任何一次重定位（窗口滚动 / 弹窗滚动 / 缩放）
 都会把用户的滚动位置拽回选中项，表现就是"滚不动"。
 标记由上面 window 捕获阶段的 scroll 监听写入，每次**打开**时重置（见展开链路里那句）。 */
 if (_selItem && !panel.__cpUserScrolled) {
 var _pr = panel.getBoundingClientRect(), _sr = _selItem.getBoundingClientRect();
 if (_sr.top < _pr.top + 4 || _sr.bottom > _pr.bottom - 4) {
 panel.scrollTop = _selItem.offsetTop - Math.max(0, (panel.clientHeight - _selItem.offsetHeight) / 2);
 }
 }
 } catch (eSel) { if (window.__silent) window.__silent(eSel); }
 /* v442 条10 真根因（老板实测【下拉内容大幅偏移】）：函数内从未声明 left——345/351 行读写的是
 隐式全局变量，值=上次任何代码残留 → 面板水平位置随机乱跑。声明为局部变量，初始=触发键左缘。 */
 var left = r.left;
 // R146（用户 00:34）：码面板项=类型名+金额+码键，180px 装不下会把类型名挤成竖排换行——
 // 先按内容自然宽度测量，再取 max(触发键宽, 自然宽)，上限视口-16px 防溢出
 var w = Math.max(r.width, 180);
 if (picker.classList.contains('code-picker')) {
 var _prevW = panel.style.width;
 panel.style.width = 'auto';
 panel.style.maxWidth = 'none';
 var _nat = panel.scrollWidth || 0;
 panel.style.maxWidth = '';
 panel.style.width = _prevW;
 w = Math.max(w, _nat + 2);
 w = Math.min(w, (window.innerWidth || 390) - 16);
 }
 // R165（用户 19:07）：面板右缘钳制——手机上触发键靠屏幕右缘时，旧定位 left=触发键左缘，
 // 面板宽随内容涨（长类型名），left+w 会把面板整块推出屏幕右边界（名称/码键溢出屏幕看不见）。
 // 定宽后回算：left 夹进 [8, innerWidth-w-8]，面板永远完整落在屏幕内。
 left = Math.max(8, Math.min(left, (window.innerWidth || 390) - w - 8));
 panel.style.left = left + 'px';
 panel.style.width = w + 'px';
 }
 // 通用自制下拉选择器：把原生 select 替换为与分类选择器一致的美观选择框
 // 原 select 保留（隐藏）作为值载体，选择后派发 change 事件，原逻辑无需改动
 var spRefs = new Map(); // R166：select -> picker ref 映射（原先存 sel.dataset.spRef 会字符串化成 "[object Object]"，程序化改值后拿不回 ref，自制下拉显示框无法同步——annMode 取消后仍显示草稿的根因）
 /* v8xx（老板：一切有上下级的列表都参考分类状态这里的全部样式效果，只要是上下级的都复用）
  `opts.tree` 是本函数唯一的**可选**开关键，两个入口都认（第二个入口为了不惊动 ui-common.js 的转发链）：
   · makeSelectPicker(selectEl, { tree: true })
   · 或直接在 <select> 上挂 data-tree="1"（动态弹窗走 window.__wrapSelects → __upgradeSelects → 这里，
     中间不传参数，所以只能靠 DOM 上的属性把意图带进来）
  ⚠ 不传 = 默认路径：逐条平铺，一个字节都不变 —— 全站 19 个原生下拉（#filterStatus / #annMode /
    7 个字体字号 / #ctWhoSel / #ctTypeSel / #extcPf / #extcSt / #paPf ...）全走这条路，禁止改动它的行为。
  ⚠ tree:true 时不新增第二条实现：一级用 .cp-top、子级容器用 .cp-children、二级用 .cp-sub，
    类名/缩进/箭头/展开动效与分类选择器 buildCatPicker 完全同一套（§1.9 复用）。
  ⚠ 数据侧约定：<option data-parent="父项 value">；data-parent 为 0 / 空 / 指向不存在的项 → 视为一级。
  当前唯一使用者：账号管理的「上级账号」#ufParent。 */
 function makeSelectPicker(sel, opts) {
 if (!sel || sel.dataset.sp) return spRefs.get(sel);
 sel.dataset.sp = '1';
 var __tree = !!((opts && opts.tree) || (sel.dataset && sel.dataset.tree === '1'));
 var holder = document.createElement('div');
 holder.className = 'select-picker';
 var __spid = 'sp-' + Math.random().toString(36).slice(2,9);
 holder.dataset.pickerId = __spid;
 var disp = document.createElement('div');
 disp.className = 'cat-picker-display';
 var txt = document.createElement('span');
 txt.className = 'cpd-text' + (sel.value ? '' : ' placeholder');
 txt.textContent = sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '请选择';
 var arrow = document.createElement('span');
 arrow.className = 'toggle-arrow'; arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
 disp.appendChild(txt); disp.appendChild(arrow);
 var panel = document.createElement('div');
 panel.className = 'cat-picker-panel';
 panel.dataset.pickerId = __spid;
 function render() {
 panel.innerHTML = '';
 txt.textContent = sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '请选择';
 txt.classList.toggle('placeholder', !sel.value);
 /* v8xx：层级模式走另一条生成链（下面 renderTree），生成完就返回 ——
    平铺路径（下面这一整段 forEach）在 tree 关闭时原样执行，没有任何分支侵入。 */
 if (__tree) { renderTree(); return; }
 Array.from(sel.options).forEach(function (o) {
 var it = document.createElement('div');
 it.className = 'cp-item' + (String(o.value) === String(sel.value) ? ' selected' : '');
 it.textContent = o.textContent;
 if (o.style && o.style.cssText) it.style.cssText = o.style.cssText; /* R194b：选项内联样式（字体各自体/字号各档）透传到自制下拉条目 */
 /* v8xx（老板反馈【字号下拉点了看不出字号】）——R194b 的本意只落地了一半：
    字号/字体档位在 admin.html 里用的是 **class**（class="fs-10" / class="ff-yahei"），
    而这里只搬了 style.cssText，class 一个都没过来 → 8 个字号档在面板里全渲染成 14px，
    唯一写内联的「巨大」（style="font-size:44px"）反而撑破 42px 定高行、压到相邻行。
    修法三步，缺一不可：
    ① 搬 className：ff-* 字体族靠 CSS 直接生效（.cp-item 不设 font-family，无竞争，搬过来就赢）。
    ② **光搬 class 修不了字号**：admin.css 里 `.fs-10{font-size:12px}`（字节 119957）排在
       `.cp-item{...font-size:14px...}`（字节 169038）**之前**，两者特异性同为 (0,1,0)，
       同特异性后出现者胜 → 字号被压回 14px。所以再按【源 option 的 computed 字号】写一次内联；
       值取自 CSS 计算值，改 .fs-* 立刻生效，这里不留死数字 → 没有"两处维护"的问题。
    ③ 行盒：`.cp-item` 是全局定高 42px + line-height:18px，内容区只有 42-16=26px，
       24/32/44px 的字装不进 26px，必然压到相邻行 → 字号大于默认 14px 的档位把行盒放开
       （height:auto + min-height:42px + line-height:1.2），42px 仍是下限，
       **不动全站 19 个下拉共用的 `.cp-item` 定高**。24/32/44 三档实高 44.8 / 54.4 / 68.8px，互不重叠。 */
 var __ocls = (o.className || '').replace(/^\s+|\s+$/g, '');
 if (__ocls) it.className += ' ' + __ocls;
 try {
  var __ofs = parseFloat(window.getComputedStyle(o).fontSize) || 0;
  if (__ofs > 0) {
   it.style.fontSize = __ofs + 'px';
   if (__ofs > 14) {
    it.style.height = 'auto';
    it.style.minHeight = '42px';
    it.style.lineHeight = '1.2';
   }
  }
 } catch (eFS) { if (window.__silent) window.__silent(eFS); }
 it.addEventListener('click', function () {
 sel.value = o.value;
 txt.textContent = o.textContent;
 txt.classList.remove('placeholder');
 /* v797：原生 select 派生的下拉也走统一的 closeCatPicker —— 原来"搬回容器"与"摘 .open"在同一个任务里，
 过渡被跳过、收起就是"啪"地消失（与 .cat-picker 同一根因）。这里先摘类淡出，240ms 后才搬回 holder。 */
 closeCatPicker(holder);
 /* v797（#11 残余②）：选中态写回 aria（原来是先全摘 .selected 再加给命中项，aria-selected 从不更新） */
 panel.querySelectorAll('.cp-item').forEach(function (e2) {
 e2.classList.remove('selected');
 if (e2.getAttribute('role') === 'option') e2.setAttribute('aria-selected', 'false');
 });
 it.classList.add('selected');
 if (it.getAttribute('role') === 'option') it.setAttribute('aria-selected', 'true');
 /* 焦点送回触发键（选完人还留在面板里的话，下次 Tab 从页尾重走） */
 try { disp.focus({ preventScroll: true }); } catch (eF) { try { disp.focus(); } catch (eF2) {} }
 sel.dispatchEvent(new Event('change', { bubbles: true }));
 });
 panel.appendChild(it);
 });
 }
 /* ===== v8xx 层级模式（只有 __tree 为真时才会被 render 调到；默认路径完全不经过这里） =====
    产出与分类选择器 buildCatPicker 一致的三层结构：
      一级项 .cp-item.cp-top（右侧 .toggle-arrow，20×20 蓝色，折叠 -90° / 展开 0°）
      子级容器 .cp-children（role=group，max-height 0→1200 + opacity 0→1，**无左内边距**）
      二级项 .cp-item.cp-sub（左内边距 28px 由 admin.css 的
             `.cat-picker-panel .cp-item.cp-sub{padding-left:28px}` 负责，这里不写内联缩进）
    ⚠ 深度超过 2 层时仍然继续嵌套 .cp-children（结构天然支持 N 层），但每层都是 28px 同一档缩进
      （继承分类选择器的口径：.cp-children 不带左内边距，层级只靠一级/二级两种行高辨识）。
    ⚠ 不挂 aria-expanded 到行上：.cp-item 全局被写成 role=option，option 上带 aria-expanded 是
      aria-allowed-attr 违规；分类选择器同样是「箭头纯装饰」的口径，这里保持一致。 */
 function makeTreeItem(o, isSub) {
 var it = document.createElement('div');
 it.className = 'cp-item ' + (isSub ? 'cp-sub' : 'cp-top') + (String(o.value) === String(sel.value) ? ' selected' : '');
 var nm = document.createElement('span');
 nm.className = 'cp-name';
 nm.textContent = o.textContent;
 it.appendChild(nm);
 it.addEventListener('click', function () { pickTreeOption(o, it); });
 return it;
 }
 /* 选中动作与平铺路径同源（值写回原生 select → 派发 change → 关面板 → 焦点回触发键），
    只把「选中态刷新」的范围从单条扩到整块面板（含 .cp-children 里的项）。 */
 function pickTreeOption(o, it) {
 sel.value = o.value;
 txt.textContent = o.textContent;
 txt.classList.remove('placeholder');
 closeCatPicker(holder);
 panel.querySelectorAll('.cp-item').forEach(function (e2) {
 e2.classList.remove('selected');
 if (e2.getAttribute('role') === 'option') e2.setAttribute('aria-selected', 'false');
 });
 it.classList.add('selected');
 if (it.getAttribute('role') === 'option') it.setAttribute('aria-selected', 'true');
 try { disp.focus({ preventScroll: true }); } catch (eF) { try { disp.focus(); } catch (eF2) {} }
 sel.dispatchEvent(new Event('change', { bubbles: true }));
 }
 function renderTree() {
 var all = Array.prototype.slice.call(sel.options);
 var byVal = {};
 all.forEach(function (o) { byVal[String(o.value)] = o; });
 var kidsOf = {}, parentOf = {}, roots = [];
 all.forEach(function (o) {
 var key = String(o.value);
 var pk = (o.dataset && o.dataset.parent) ? String(o.dataset.parent) : '';
 /* 一级判据：没有 data-parent / 是 0 / 指向自己 / 指向一个不在候选里的项（父级被裁掉的孤儿） */
 if (pk && pk !== '0' && pk !== key && byVal[pk]) {
  parentOf[key] = pk;
  (kidsOf[pk] = kidsOf[pk] || []).push(o);
 } else {
  parentOf[key] = '';
  roots.push(o);
 }
 });
 /* 当前选中项在谁的子树里：编辑态要把它那条链默认展开，否则「上级已选好」却看不见人在哪 */
 function subtreeHasSelected(opt) {
 var stack = [opt], guard = 0;
 while (stack.length && guard++ < 2000) {
  var cur = stack.shift();
  if (String(cur.value) === String(sel.value)) return true;
  (kidsOf[String(cur.value)] || []).forEach(function (k) { stack.push(k); });
 }
 return false;
 }
 var seen = {}; /* 防环兜底：数据侧已排除自身子树，这里再兜一层，避免脏数据把面板撑爆 */
 function emit(opt, box) {
 var key = String(opt.value);
 if (seen[key]) return;
 seen[key] = 1;
 var kids = kidsOf[key] || [];
 var row = makeTreeItem(opt, !!parentOf[key]);
 box.appendChild(row);
 if (!kids.length) return;
 var childBox = document.createElement('div');
 childBox.className = 'cp-children';
 /* 有子项才建容器、才挂 role=group —— 空 group 会被 axe 判 aria-required-children（分类选择器同一口径） */
 childBox.setAttribute('role', 'group');
 kids.forEach(function (k) { emit(k, childBox); });
 /* 子项可能全被 seen 吃掉（互父成环的脏数据）：这时不塞空 group、也不长箭头，退回普通一级行 */
 if (!childBox.children.length) return;
 box.appendChild(childBox);
 var chev = document.createElement('span');
 chev.className = 'toggle-arrow';
 /* 箭头图形复用触发键上那枚 .toggle-arrow（同一个 path：M7 10l5 5 5-5z）——**不再新写一份 svg 字面量**：
    ① §1.9 复用，改一处全站一起变；② motion-guard 的「内联 SVG 图标」计数只放行引用 sprite 的写法，
    凭空多写一份实心三角会让它从 142 涨到 143（本批实测过）。
    cloneNode 拿的是同一枚图形的副本，外形与一级分类的箭头逐像素一致。 */
 if (arrow.firstChild) chev.appendChild(arrow.firstChild.cloneNode(true));
 chev.addEventListener('click', function (ev) {
  ev.stopPropagation(); /* 点箭头只折叠，不选中这一项 */
  var expanded = childBox.classList.toggle('show');
  row.classList.toggle('cp-expanded', expanded);
 });
 /* 子项长高后面板必须重量一次高度，否则超出 max-height 的部分直接被裁（分类选择器同一根因）。
    用 transitionend 而不是 setTimeout：不引入第三个写死时长（motion-guard 口径）。 */
 childBox.addEventListener('transitionend', function (ev) {
  if (ev.target !== childBox || ev.propertyName !== 'max-height') return;
  try { if (holder.classList.contains('open')) positionCatPanel(holder); } catch (eP) { if (window.__silent) window.__silent(eP); }
 });
 row.appendChild(chev);
 if (subtreeHasSelected(opt)) { childBox.classList.add('show'); row.classList.add('cp-expanded'); }
 }
 roots.forEach(function (r) { emit(r, panel); });
 /* 兜底（与账号树 renderUsersList 的 `!seen` 补行同一口径）：父链断在环上、或父项被「排除自身子树」
    裁掉的项，从 roots 是走不到的 —— 必须补成一级行，否则表现成「这个账号下拉里彻底没了」，
    比缩进错一档难查得多。正常情况下这一句一条都不会补。 */
 all.forEach(function (o) { if (!seen[String(o.value)]) emit(o, panel); });
 }
 holder.appendChild(disp); holder.appendChild(panel);
 sel.parentNode.insertBefore(holder, sel);
 sel.style.display = 'none';
 render();
 var ref = { el: holder, refresh: render, sel: sel, panel: panel };
 spRefs.set(sel, ref);
 return ref;
 }
 // R166：程序化修改 select 的 value / selectedIndex 后，同步自制下拉显示框（文本/占位样式/选中项高亮）
 function syncSelectDisplay(sel) {
 var ref = spRefs.get(sel);
 if (ref && ref.refresh) ref.refresh();
 }
 // 统一升级页面里所有原生 select 为自制选择框（编辑器字体/字号、状态筛选、公告频率、分类父级等）
 function upgradeAllSelects() {
 document.querySelectorAll('select').forEach(function (sel) {
 makeSelectPicker(sel); // R18：状态筛选宽度交由 CSS 统一控制（.tb-row2 内两框同宽），不再 inline 指定
 });
 }
 upgradeAllSelects();
 /* v518（老板：【现在依然也没有下拉菜单】）——**真因在这里**：
 makeSelectPicker 是 admin-3 IIFE 里的局部函数，从来没挂到 window 上。
 我上一版在 ui-common.js / ext-collect.js 里写的是 window.makeSelectPicker(...)，
 判断 typeof === 'function' 永远是 false → 静默跳过，一个下拉也没升级。
 同理 syncSelectDisplay 也没暴露，程序化改值后显示框不会跟着变（公告频率/筛选会显示旧值）。
 现在统一挂成系统级能力：任何人（含后加载脚本、动态弹窗）都能调用。 */
 window.makeSelectPicker = makeSelectPicker;
 window.__syncSelectDisplay = syncSelectDisplay;
 window.syncSelectDisplay = syncSelectDisplay;
 /* 统一入口：给任意容器里的原生 select 补一次升级（幂等，升级过的会被 dataset.sp 跳过）。
 账号编辑、批量导入、采集、平台档案这些【后生成】的弹窗都调这个，不再各写一套。 */
 window.__upgradeSelects = function (root) {
 var scope = root || document;
 var list = [];
 try { list = scope.querySelectorAll('select'); } catch (e) { return 0; }
 var n = 0;
 for (var i = 0; i < list.length; i++) {
 var sel = list[i];
 if (sel.dataset && sel.dataset.sp) continue;
 try { makeSelectPicker(sel); n++; } catch (e2) {}
 }
 return n;
 };
 /* v443 条4（老板反馈：点分类筛选没看到下拉框）：v442 起面板统一移到 body，打开时靠 data-picker-id 找回——
 静态 cat-picker（资源分类筛选/统计分类筛选/分类父级/批量修改分类）从未挂 id，面板一移走就永远找不回=点击无下拉。
 统一补挂（有面板子元素的都挂），全系统一处治 */
 document.querySelectorAll('.cat-picker').forEach(function (pk) {
 if (pk.dataset.pickerId) return;
 var pp = pk.querySelector('.cat-picker-panel');
 if (!pp) return;
 var _id = 'cp-' + Math.random().toString(36).slice(2, 9);
 pk.dataset.pickerId = _id;
 pp.dataset.pickerId = _id;
 });

 function initFilterCatPicker() {
 var fp = document.getElementById('filterCatPicker');
 if (!fp) return;
 var fc = document.getElementById('filterCat');
 /* R183 条21（原意图保留、顺序修正）：首次启动把记忆的筛选恢复进隐藏 input —— 必须在 buildCatPicker **之前**。
 原来这段在 build 之后，于是面板先按 0 建好，后面只能改 display 文字、补不了 .selected / aria-selected
 （那句 `querySelectorAll('.cp-item.selected').forEach(remove)` 还会把刚建好的选中态反手删掉）。 */
 try {
 if (!window.__filterRestored && fc) {
 window.__filterRestored = true;
 var __f = JSON.parse(localStorage.getItem('wnzyq_admin_filter') || 'null');
 if (__f && (__f.c !== undefined && __f.c !== null && __f.c !== '')) fc.value = __f.c;
 var __ss = document.getElementById('filterStatus');
 if (__f && __f.s) { if (__ss) __ss.value = __f.s; if (typeof syncSelectDisplay === 'function') syncSelectDisplay(__ss); }
 }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 /* v797 修【选「手机号卡」后约 1 秒筛选框自己变回「全部分类」，列表却还是 cid=6 的 11 行】（QA 逐帧实测）：
 根因是这里第 5 个实参**硬编码 0** —— 而本函数在分类/资源数据刷新后会被反复调用（admin-data.js 5 处、
 admin-list.js 3 处、admin-edit.js 1 处、admin-shell.js 的清空动作 1 处），
 于是每次重建都把用户已选的分类清掉，而列表还按旧 cid 渲染 → 控件与列表不一致。
 改成读【当前生效值】：#filterCat 这个隐藏 input 是全站唯一真源
 （admin-list.js 17/80/143/245/479/544/1450、admin-shell.js 2022 都读它；state 里没有第二份副本；
  pickCatValue 写的也是它），所以这里读它、不读别的副本。
 值非法时回落 0（见下），并让列表一起回落——否则又是"框显示全部、列表还是旧的"。 */
 var __curRaw = fc ? String(fc.value == null ? '' : fc.value) : '';
 var __sel = /^\d+$/.test(__curRaw) ? Number(__curRaw) : 0;   /* 空 / 非数字 → 0（全部） */
 var __gone = false;
 var __cats = state.categories || [];
 /* 只有【分类表已加载】时才判"这个 id 还在不在"：表还是空的（首屏数据未到）时不能把合法的 id 判成非法，
 否则会把刚恢复的筛选又清掉——那就是这个 bug 换个形态复发。 */
 if (__sel !== 0 && __cats.length && !__cats.some(function (x) { return Number(x.id) === __sel; })) {
 __sel = 0;      /* 分类已被删/不可见 → 回落"全部分类" */
 __gone = true;
 if (fc) fc.value = '0';   /* 隐藏值也一起回落到 0，否则下一个读它的人（loadProducts）还在用旧 cid */
 }
 buildCatPicker(
 fp,
 fc,
 fp.querySelector('.cat-picker-display'),
 document.getElementById('filterCatPanel'),
 __sel,
 { excludeZero: false, showAll: true, allLabel: '全部分类', }
 );
 /* v797 兜底（QA ④：带记忆进站时显示「全部分类」）：值非 0、但分类表还没到 → buildCatPicker 查不到名字，
 只会显示占位「请选择资源分类」。这里再显式确认一次：**面板里没有任何 selected 项时，绝不把
 "看起来像未筛选"的文案（如「全部分类」）留在屏上**——不管它是静态 HTML 留下的还是哪条路径没重建。
 判据就是"有没有命中项"，与真实选中值一一对应，不猜。 */
 if (__sel !== 0 && !fp.querySelector('.cp-item.selected')) {
 var __dtFix = fp.querySelector('.cat-picker-display .cpd-text');
 if (__dtFix && __dtFix.textContent !== '请选择资源分类') { __dtFix.textContent = '请选择资源分类'; __dtFix.classList.add('placeholder'); }
 }
 /* 回落过的这次，列表还在按旧 cid 显示 → 立刻按新条件重取一次，别留"框是全部、列表是旧结果"。
 只在"分类真的没了"这条罕见路径上跑，且此后值已合法（0），不会再触发，无循环。 */
 if (__gone) {
 try {
 setTimeout(function () {
 try { if (window.__reloadAdminProducts) window.__reloadAdminProducts(); else if (typeof renderProducts === 'function') renderProducts(); } catch (eR) { if (window.__silent) window.__silent(eR); }
 }, 0);
 } catch (eG) { if (window.__silent) window.__silent(eG); }
 }
 }
 function onProductCidChange(id) {
 var d = document.getElementById('fCidDisplay'); if (d) { d.style.borderColor = ''; d.style.boxShadow = ''; }
 clearFieldErr(d); /* R193c ⑨：清除实时校验红框 */
 // 若不在编辑弹窗中（即资源管理分类筛选场景），切换分类即时刷新列表
 var em = document.getElementById('editMask');
 if (em && !em.classList.contains('open')) {
 adminPage = 1;
 /* v454（老板反馈：资源管理的分类筛选点了没反应）：pickCatValue 只写了 hidden 值和显示文字，
 **没有派发 change 事件**，而筛选是靠 document 上的 change 监听走 loadProducts 的；
 这里原来又只调了 renderProducts（本地重画，不带 cid 条件）→ 选了分类列表纹丝不动。
 改成走 loadProducts，真正带 cid 去后端取数。 */
 if (window.__reloadAdminProducts) window.__reloadAdminProducts(); else renderProducts();
 }
 }

 function fillCidSelect(selected) {
 buildCatPicker(
 document.getElementById('fCidPicker'), fCid,
 document.getElementById('fCidDisplay'), document.getElementById('fCidPanel'),
 selected, { allowUncategorized: true, } /* R215 条5：恢复二级【全部】（=选该一级），一级【全部】保留 */
 );
 }

 saveProductBtn.addEventListener('click', saveProduct);
 editCancel.addEventListener('click', function () { try { if (window.__fcSweepEdit) window.__fcSweepEdit(editMask); } catch (e) {} editMask.classList.remove('open'); clearDraft(); try { if (window.__extAfterEditClose) window.__extAfterEditClose(); } catch (eRC) {} }); /* v353：丢弃编辑=这次传的没用上的文件统一追删（后端核对引用，绝不误删） */
 editMask.addEventListener('click', function (e) { if (e.target === editMask) { saveDraft(); editMask.classList.remove('open'); try { if (window.__extAfterEditClose) window.__extAfterEditClose(); } catch (eRC) {} } }); // R257（老板 09-23 19:08）：点外=暂存草稿（重开 openEdit 自动回填离开时内容）；×/取消=丢弃（clearDraft）。R111 原暂存语义恢复，R145 丢弃口径按老板最新反馈废除

 // ---------- 表单必填校验 ----------
 function validateField(input, msg) {
 if (!input || !input.value || !String(input.value).trim()) {
 input.style.borderColor = '#ff4444';
 input.style.boxShadow = '0 0 0 3px rgba(255,68,68,0.15)';
 toast(msg || '请填写必填项', 'error');
 try { input.focus({ preventScroll: true }); } catch (e1) { input.focus(); } /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 return false;
 }
 input.style.borderColor = '';
 input.style.boxShadow = '';
 return true;
 }
 // 输入时清除红色边框
 function bindFieldClear(input) {
 if (!input) return;
 input.addEventListener('input', function () {
 this.style.borderColor = '';
 this.style.boxShadow = '';
 });
 input.addEventListener('change', function () {
 this.style.borderColor = '';
 this.style.boxShadow = '';
 });
 }

 /* ---------- R193c ⑨（用户 23:10 拍板；23:26 修正：只留红框，去掉框下红字） ----------
 原先要等点【确定】保存时才发现必填错误 → 改成边填边提示：
 字段被触碰过（blur 或输入过）后值为空即红框，填上立即消；
 保存时 validateField 兜底不变（没碰过的字段照样拦）。红框规格与保存时一致。 */
 function showFieldErr(input, msg) {
 if (!input) return;
 input.style.borderColor = '#ff4444';
 input.style.boxShadow = '0 0 0 3px rgba(255,68,68,0.15)';
 }
 function clearFieldErr(input) {
 if (!input) return;
 input.style.borderColor = '';
 input.style.boxShadow = '';
 var err = input.parentNode ? input.parentNode.querySelector('.field-err[data-for="' + (input.id || '') + '"]') : null;
 if (err) err.remove(); /* 兼容清理：历史版本可能残留的红字节点一并移除 */
 }
 function attachLiveCheck(input, msg) {
 if (!input) return;
 var touched = false;
 input.addEventListener('blur', function () { touched = true; if (!String(input.value || '').trim()) showFieldErr(input, msg); });
 input.addEventListener('input', function () {
 if (String(input.value || '').trim()) clearFieldErr(input);
 else if (touched) showFieldErr(input, msg);
 });
 }

 var saving = false;
 // （catSaving 在分类管理区域声明）
 // R147（用户 00:56）：detail 序列化——编辑器里的视频兜底卡还原成原始 video 标签，
 // 保存/草稿/预览内容永远干净（前台加载失败会用自己的逻辑再渲染卡，无删除键）
 function serializeDetail() {
 var clone = fDetail.cloneNode(true);
 try { clone.querySelectorAll('.rte-img-del').forEach(function (d) { d.remove(); }); } catch (e0) { if (window.__silent) window.__silent(e0); } // R158：×浮层兜底剥离（关闭时已摘离编辑器，双保险）
 try { clone.querySelectorAll('.rte-media-sel').forEach(function (m) { m.classList.remove('rte-media-sel'); }); } catch (e1) { if (window.__silent) window.__silent(e1); } // R165：自绘选中框 class 兜底剥离（__hideImgDel 已清，双保险）
 var cards = clone.querySelectorAll('.video-fallback');
 cards.forEach(function (fb) {
 var vs = fb.getAttribute('data-vsrc');
 if (!vs) { var _a = fb.querySelector('.vf-link'); vs = _a ? _a.getAttribute('href') : ''; }
 if (vs) {
 var tmp = document.createElement('div');
 tmp.innerHTML = '<video src="' + String(vs).replace(/"/g, '&quot;') + '" controls style="max-width:100%;border-radius:8px;"></video>';
 fb.parentNode ? fb.parentNode.replaceChild(tmp.firstChild, fb) : fb.remove();
 } else { fb.remove(); }
 });
 return clone.innerHTML;
 }
 /* v346 条18：删除无引用的全局挂载 window.__serializeDetail（内部一律直接调 serializeDetail） */
 // R158（用户 22:35）：编辑器内容序列化统一入口——克隆后剥离 .rte-img-del 浮层（×关闭时已从编辑器摘除，此处双保险，
 // 防止【选中媒体→×正显示→程序化保存】路径把×写进内容）。类型说明/专属内容/公告三个编辑器统一走这里。
 window.__rteClean = function (el) {
 if (!el) return '';
 var c = el.cloneNode(true);
 try { c.querySelectorAll('.rte-img-del').forEach(function (d) { d.remove(); }); } catch (e0) { if (window.__silent) window.__silent(e0); }
 try { c.querySelectorAll('.rte-media-sel').forEach(function (m) { m.classList.remove('rte-media-sel'); }); } catch (e1) { if (window.__silent) window.__silent(e1); } // R165：自绘选中框 class 兜底剥离
 return c.innerHTML;
 };
 function saveProduct() {
 if (saving) return; // 防重复提交
 var data = {
 cid: Number(fCid.value) || 0,
 title: fTitle.value.trim(),
 desc: fDesc.value.trim(),
 detail: serializeDetail(), /* R147：兜底卡还原成 video */
 img: (window.__coverMainImage ? window.__coverMainImage() : (fImg.value ? fImg.value.trim() : '')),
 cover_images: JSON.stringify(window.__coverImages ? window.__coverImages() : (fImg.value ? [fImg.value] : [])),
 detailImages: [],
 detailVideos: [],
 contactUrl: fContactUrl.value.trim(),
 contactQr: fContactQr.value.trim(), /* v385 条11：专属客服二维码随表单保存 */
 /* v8xx（老板：专属客服「自定义弹窗」开关）：4 项一律随包发，开关关着也不清空 ——
    老板明确要求的"关掉再开，之前填的还在"。关着时这些值只是【不生效】，
    后端 FIELD_MAP 照写库，前台按 contactCustom 决定用不用。
    ⚠ 长度上限在 HTML maxlength + admin-data.js 的 limits 表已经夹过一次，这里只 trim。 */
 contactCustom: !!fContactCustom.checked,
 contactTitle: fContactTitle.value.trim(),
 contactSub: fContactSub.value.trim(),
 contactBtn: fContactBtnText.value.trim(),
 price: Number(fPrice.value) || 0,
 sort: Number(fSort.value) || 0,
 is_online: fOnline.checked,
 is_hidden: false,
 schedule_on: fScheduleOn.value || '',
 schedule_off: fScheduleOff.value || '',
 updated_at: (state.editingProduct && state.editingProduct.updated_at) || '' // v294：211 并发编辑乐观锁
 };
 if (!validateField(fTitle, '请填写资源标题')) return;
 // R209（用户 09-19 00:46）：根因→cid=0（【全部/未分类】）被 !data.cid 当成未选拦截；修法→cid=0 是合法选项，只拦 undefined/null
 if (data.cid === undefined || data.cid === null) { toast('请选择资源分类', 'error'); document.getElementById('fCidDisplay').style.borderColor = '#ff4444'; document.getElementById('fCidDisplay').style.boxShadow = '0 0 0 3px rgba(255,68,68,0.15)'; return; }
 /* v562b（实测）：cid=0 仍允许保存（历史口径），但这种资源只出现在资源页【全部】里，
 点任何分类都找不到。以前静默保存，管理员以为丢了。这里保存后明确说一句。 */
 if (!Number(data.cid)) {
 setTimeout(function () {
 try { window.showToast('请选择分类', 'info'); } catch (e) {}
 }, 900);
 }

 /* v538（老板：手工新增容易同一个资源录两遍）——保存前查一遍同名，先问一句再存；
 采集入库那条路本来就按标题去重，这里只管手工。 */
 try {
 if (!window.__dupConfirmed) {
 var _dup = (state.products || []).filter(function (p) {
 return String(p.title || '').trim() === data.title && Number(p.id) !== Number(state.editingId || 0);
 });
 if (_dup.length && window.showConfirm) {
 window.showConfirm('标题重复', '已有同名资源，再存会产生两条', function (closeConfirm) {
 closeConfirm();
 window.__dupConfirmed = true;
 try { saveProduct(); } finally { setTimeout(function () { window.__dupConfirmed = false; }, 1200); }
 });
 return;
 }
 }
 } catch (eD) { if (window.__silent) window.__silent(eD); }

 saving = true;
 var isNewSave = !state.editingId; // 记录本次是否为新增（editingId 之后会被赋值）
 // R293（用户 09-30）：恢复【确定中】忙碌态——R292 撤掉，老板要求恢复并全系统排查补齐
 saveProductBtn.disabled = true;
 if (window.__btnBusy) window.__btnBusy(saveProductBtn, '保存中'); /* v631m：界面已回退，主键文案回到【确定】，这里只保留忙碌态文字 */

 // 修复：原先在请求发出前就提示"保存成功"并关闭弹窗——网络一旦失败，用户以为已保存，数据实际没写入。
 // 现在提示与关窗只在请求成功后发生（见下方 then 分支）。
 var req = state.editingId
 ? api('admin/products/' + state.editingId, { method: 'PUT', body: JSON.stringify(data) })
 : api('admin/products', { method: 'POST', body: JSON.stringify(data) });

 req.then(function (res) {
 saving = false;
 if (res && res.ok) {
 // 如果是新增，拿到新 id 后刷新类型列表（类型可能已在编辑时添加）
 if (!state.editingId && res.id) {
 state.editingId = res.id;
 // 提交新增前暂存的类型（顺序提交，保证排序）
 var pend = (state.variants || []).slice();
 (function next(i) {
 if (i >= pend.length) return;
 var vd = Object.assign({}, pend[i], { productId: res.id });
 api('admin/variants', { method: 'POST', body: JSON.stringify(vd) }).then(function () { next(i + 1); }).catch(function () { next(i + 1); });
 })(0);
 }
 // R178（用户 19:20 评论⑦扩展到全系统）：保存成功后本地立即更新资源列表——
 // 不再 loadProducts() 全量重拉（慢网下列表要等第二次网络往返才显示新数据）；
 // 本地合并/插入后立即渲染，600ms 后 silentSyncProducts 静默同步保证与服务器一致
 var _sp = (state.products || []).find(function (x) { return x.id === state.editingId; });
 if (_sp) {
 _sp.cid = data.cid; _sp.title = data.title; _sp.desc = data.desc; _sp.detail = data.detail;
 _sp.img = data.img; _sp.contactUrl = data.contactUrl; _sp.contactQr = data.contactQr || ''; _sp.price = data.price;
 /* v8xx：本地副本补齐专属客服自定义 4 项——不回写的话，保存后不刷新页面再点开编辑，
    弹窗里那 4 项会是旧值（开关看着还是关着），用户以为没保存上。 */
 _sp.contactCustom = data.contactCustom ? 1 : 0; _sp.contactTitle = data.contactTitle || '';
 _sp.contactSub = data.contactSub || ''; _sp.contactBtn = data.contactBtn || '';
 _sp.is_online = data.is_online ? 1 : 0; _sp.is_hidden = data.is_hidden ? 1 : 0;
 _sp.schedule_on = data.schedule_on || ''; _sp.schedule_off = data.schedule_off || ''; _sp.sort = data.sort;
 _sp.variants = (state.variants || []).slice(); // 类型本地已是最新（新增类型已串行提交）
 // R267（用户 09-27 15:13）：根因→保存后本地副本漏 coverImages，退出再进图库不显示刚上传的图；修法→补回。
 try { _sp.coverImages = JSON.parse(data.cover_images || '[]'); } catch(e) { _sp.coverImages = []; }
 } else if (res.id) {
 state.products.push({ id: res.id, cid: data.cid, title: data.title, desc: data.desc, detail: data.detail,
 img: data.img, detailImages: [], detailVideos: [], contactUrl: data.contactUrl, contactQr: data.contactQr || '', price: data.price,
 contactCustom: data.contactCustom ? 1 : 0, contactTitle: data.contactTitle || '',
 contactSub: data.contactSub || '', contactBtn: data.contactBtn || '',
 is_online: data.is_online ? 1 : 0, is_hidden: data.is_hidden ? 1 : 0,
 schedule_on: data.schedule_on || '', schedule_off: data.schedule_off || '', sort: data.sort,
 coverImages: (function(){ try { return JSON.parse(data.cover_images || '[]'); } catch(e){ return []; } })(),
 variants: (state.variants || []).slice() });
 }
 /* R211 二批（用户 09-20）：保存成功按钮状态链——转圈→✓（停留 400ms 让反馈可见）→收弹窗恢复；R183 条4 只有转圈无成功态 */
 if (window.__btnSuccess) window.__btnSuccess(saveProductBtn, window.T('saved'));
 /* v626 B2（老板 11-13）：单条保存补一条轻提示——弹窗 400ms 后关闭，期间给一声【已保存】，
 只报结果不写解释句；批量保存的提示在批量链路里，未动，不会重复。 */
 toast('已保存', 'success');
 setTimeout(function () { editMask.classList.remove('open'); try { if (window.__extAfterEditClose) window.__extAfterEditClose(); } catch (eRC) {} }, 400);
 if (isNewSave) { try { delete __editDrafts['new']; } catch (e) { if (window.__silent) window.__silent(e); } } // 新增成功必须清掉“新资源”草稿，避免下次新增带出旧内容
 clearDraft(); // 保存成功后清除草稿
 try { window.__clearEditingDraft(); } catch (e) { if (window.__silent) window.__silent(e); } // R248：同时清 localStorage 草稿
 /* v517：新增资源保存成功后，回写【采集来的那条资源】的状态（之前是点开编辑窗就标已上架，取消也标） */
 try { if (window.__extAfterProductSave) window.__extAfterProductSave(res.id || state.editingId); } catch (eES) {}
 /* v330 条8：成功不再弹提示条——按钮已就地打✓【已保存】+ 列表对应行蓝光高亮，反馈就在视线里 */ if (window.__haptic) window.__haptic();
 clearCache();
 /* v351 C2：自动清理"旧版本有、新版本已不再引用"的文件——
 后端删前会再核对该 key 是否仍被任何资源/类型引用，被引用的一律保留，绝不误删 */
 try {
 var _oldP = (state.products || []).find(function (x) { return x.id === state.editingId; });
 var _oldText = _oldP ? ((_oldP.detail || '') + (_oldP.img || '') + (_oldP.detailImages || []).join('') + (_oldP.detailVideos || []).join('') + (_oldP.coverImages || []).join('') + ((_oldP.variants || []).map(function (v) { return v.desc || ''; }).join(''))) : '';
 var _newKeys = window.__collectFileKeys((data.detail || '') + (data.img || '') + (data.cover_images || ''));
 var _gone = window.__collectFileKeys(_oldText).filter(function (k) { return _newKeys.indexOf(k) === -1; });
 if (_gone.length && state.editingId) api('admin/cleanup-files', { method: 'POST', body: JSON.stringify({ keys: _gone }) }).catch(function () {});
 } catch (e) { if (window.__silent) window.__silent(e); }
 renderProducts();
 /* R231 条25（用户 09-21 23:38）：保存后列表新改行蓝光高亮 1s 渐隐——
 关弹窗后视线落回列表，刚改过的行有一眼可辨的确认反馈 */
 try {
 var _fr = document.querySelector('#productList [data-id="' + state.editingId + '"]');
 if (_fr) { _fr.classList.add('row-flash'); setTimeout(function () { _fr.classList.remove('row-flash'); }, 1600); } /* v336 条170：高亮提到 1.5 秒（用户拍板） */
 } catch (e) { if (window.__silent) window.__silent(e); }
 refreshCatCnts();
 silentSyncProducts();
 } else {
 if (window.__btnIdle) window.__btnIdle(saveProductBtn); else saveProductBtn.textContent = '确定'; saveProductBtn.disabled = false; /* v686：走统一复原 */ /* v630 S8-2：复位文案同步为【保存】 */
 toast(res.msg || '保存失败', 'error');
 }
 }).catch(function () {
 saving = false;
 if (window.__btnIdle) window.__btnIdle(saveProductBtn); else saveProductBtn.textContent = '确定'; saveProductBtn.disabled = false; /* v686：走统一复原 */ /* v630 S8-2：复位文案同步为【保存】 */
 toast(window.T('netFail'), 'error'); // v294：087 网络提示统一
 });
 }

 // ---------- 资源类型管理 ----------
 function loadVariants(productId) {
 api('admin/variants?product_id=' + productId).then(function (res) {
 if (res && res.ok) {
 state.variants = res.list || [];
 // R113：回写产品列表缓存，下次打开编辑弹窗即显最新类型（不发请求）
 var _p = (state.products || []).find(function (x) { return x.id === productId; });
 if (_p) _p.variants = (res.list || []).slice();
 renderVariants();
 }
 });
 }

 function renderVariants() {
 variantListEl.innerHTML = '';
 if (!state.variants.length) {
 /* v442 条8（老板拍板）：无类型时不再显示立方体图标和【该资源暂无类型】整套文案——
 标题行（资源类型/套餐 + 新增类型键）本身就说明了状态，空态区直接留白更干净 */
 variantListEl.innerHTML = '';
 return;
 }
 state.variants.forEach(function (v, idx) {
 var item = document.createElement('div');
 item.className = 'variant-item';
 item.draggable = false;
 item.dataset.idx = idx;
 if (v.id) item.dataset.vid = v.id; /* R183 条7：删除塌缩定位用 */
 item.style.cursor = 'default';

 // 拖拽手柄
 var handle = document.createElement('span');
 handle.className = 'drag-handle'; handle.draggable = true; handle.title = '拖动排序';
 handle.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>';

 var name = document.createElement('span');
 name.className = 'v-name';
 name.textContent = v.name || '（未命名）';
 if (v.isHidden) {
 var hideBadge = document.createElement('span');
 hideBadge.style.cssText = 'font-size:12px;color:#b26a00;background:#fff3e0;padding:2px 8px;border-radius:3px; /* v293（用户 10-04 02:14）：054圆角统一→4px不在5档阶梯(3/8/10/14/999)，改3px跟微装饰档统一 */ margin-left:8px;font-weight:600;';
 hideBadge.textContent = '隐藏';
 name.appendChild(hideBadge);
 }

 // 资源码/绑定/无码统一做成按键（R136 用户定稿）：全部复用全站 row-btn 按键样式——
 // 有码=码按键（点击复制）、绑定 N=独立按键（点击开绑定设备弹窗）、无码=同款按键（灰字）
 // 三种按键高度/圆角/按压反馈完全一致，天然对齐（无差异化）
 // R146（用户 00:34）：类型名称与资源码之间加金额（橙色，无金额不渲染）
 var _viPriceText = formatPrice(v.price);
 var _vipEl = null;
 if (_viPriceText) {
 var _vip = document.createElement('span');
 _vip.className = 'v-price';
 _vip.setAttribute('data-contrast-skip', 'brand-orange');
 _vip.textContent = _viPriceText;
 _vipEl = _vip; /* R148（用户 01:26）：金额位置修正——不在创建时 append（会排到行最左），挪到 name 之后、码键之前 */
 }
 if (!_vipEl) { /* R154：无金额行保留金额槽位（空占位），¥/码键跨行对齐；视觉上仍不渲染金额段 */
 _vipEl = document.createElement('span');
 _vipEl.className = 'price-slot-ph';
 }

 var codeSpan = document.createElement('span');
 /* R175（用户 10:00）：加稳定类名——手机档 grid 列对齐挂 area 用 */
 codeSpan.className = 'v-code-group';
 codeSpan.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex-shrink:0;';
 if (v.resourceCode && v.resourceCode.trim()) {
 var codeBtn = document.createElement('button');
 codeBtn.type = 'button';
 codeBtn.className = 'row-btn code-slot'; /* R154：码键固定槽位，跨行对齐 */
 // R144（用户 23:57）：有码=蓝底白字（参考"显示"按键 .row-btn.status-online 的配色），宽高不变
 codeBtn.style.cssText = 'font-family:monospace;letter-spacing:1px;font-weight:600;background:var(--blue1);color:#fff;border-color:var(--blue1);';
 codeBtn.textContent = v.resourceCode;
 codeBtn.title = v.resourceCode + '（点击复制并生成新码）'; /* R179：固定宽截断后悬停 title 看全码；R221：复制即换码 */
 (function (cvObj, cBtn) {
 /* v664（老板：发码放开给子账号）：权限位从【硬判超级管理员】改为 products.code——
 超级管理员照旧（__permCan 里 role==='super' 直接 true），子账号勾了【资源码与发码】就能点。 */
 if (window.__permCan && !window.__permCan('products.code')) {
 cBtn.disabled = true;
 cBtn.style.cursor = 'default';
 cBtn.title = window.__permWhy ? window.__permWhy('products.code') : '该功能未开放';
 return;
 }
 cBtn.addEventListener('click', function (ev) {
 ev.preventDefault(); ev.stopPropagation();
 /* R221：复制即换码——旧码记 issued（60 天窗口起算）+ 立即出新码；无 id 的未保存类型退回普通复制 */
 if (!cvObj || !cvObj.id) {
 var ok0 = window.__shareCopyText ? window.__shareCopyText(cvObj ? cvObj.resourceCode : '') : false;
 toast(ok0 ? '已复制' : '复制失败', ok0 ? 'success' : 'error');
 return;
 }
 /* R243 条7：发码键防连点统一（复用码面板 R231 写法） */
 if (cBtn.disabled || window.__issueInFlight) return;
 cBtn.disabled = true;
 /* v694 未覆盖：这里没有补 __btnIdle —— 本键的复原点在异步【码刷新】回调里，且回调会把文字换成**新码**；
    若在成功路径直接 __btnIdle，会把刚发的新码盖回原文字（脏数据）。要改必须先让【新码】成为新的 __busyOrig，
    属行为改动，需单独一轮 + 实测，不是漏改。 */
 if (window.__btnBusy) window.__btnBusy(cBtn, '发码中'); else cBtn.textContent = '发码中';
 __issueCode(cvObj, function () { renderVariants(); });
 });
 })(v, codeBtn);
 codeSpan.appendChild(codeBtn);
 } else {
 var noCodeBtn = document.createElement('button');
 noCodeBtn.type = 'button';
 noCodeBtn.className = 'row-btn code-slot'; /* R154：无码键同槽位宽，跨行对齐 */
 // R144：无码键字体颜色参考编辑按键（var(--text-light)），原 text-faint 偏浅
 noCodeBtn.style.cssText = 'color:var(--text-light);cursor:default;';
 noCodeBtn.textContent = '无资源码';
 codeSpan.appendChild(noCodeBtn);
 var _bph = document.createElement('span'); /* R154：无码行保留绑定键槽位（空占位），列对齐 */
 _bph.className = 'bind-slot-ph';
 } /* v375：绑定占位改挂【绑定+编辑+删除】组 */

 // R92：绑定设备徽章（一机一码・宽松模式）——只有配了资源码的类型才统计绑定，
 // 点击打开绑定设备管理弹窗（查看清单 / 解绑）
 if (v.resourceCode && v.resourceCode.trim()) {
 var bindSpan = document.createElement('button');
 var bindN = Number(v.bindings) || 0;
 bindSpan.type = 'button';
 bindSpan.className = 'row-btn bind-slot'; /* R154：绑定键固定槽位，跨行对齐 */
 bindSpan.textContent = '资源码'; /* R223：按键文案（老板定稿，纯文字不带数字） */
 if (window.__decorateBtn) window.__decorateBtn(bindSpan, 'key', 4); 
 bindSpan.title = '查看该类型的资源码与绑定设备';
 bindSpan.addEventListener('click', function () { openBindings(v); });
 } /* v375（老板定稿）：绑定键改挂【绑定+编辑+删除】组，资源码独自一组 */

 var sort = document.createElement('span');
 sort.className = 'v-sort';
 sort.textContent = '排序：' + (idx + 1);

 var editBtn = document.createElement('button');
 /* R175：加稳定类名 v-edit-btn——手机档 grid area 用 */
 editBtn.className = 'row-btn v-edit-btn';
 editBtn.textContent = '编辑';
 if (window.__decorateBtn) window.__decorateBtn(editBtn, 'edit', 1); /* v369 条1：空间不够收成图标（保底图标） */
 editBtn.addEventListener('click', function () { openVariantEdit(v); });

 var delBtn = document.createElement('button');
 /* R175：加稳定类名 v-del-btn——手机档 grid area 用 */
 delBtn.className = 'row-btn danger v-del-btn';
 delBtn.textContent = '删除';
 if (window.__decorateBtn) window.__decorateBtn(delBtn, 'del', 6); 
 delBtn.addEventListener('click', function () { state._delVariantRef = v; delVariant(v.id); });

 // 拖拽事件
 item.addEventListener('dragstart', function (e) {
 e.dataTransfer.setData('text/plain', idx);
 item.style.opacity = '0.5';
 });
 item.addEventListener('dragend', function () {
 item.style.opacity = '1';
 document.querySelectorAll('.variant-item').forEach(function (el) { el.style.borderTop = ''; });
 });
 item.addEventListener('dragover', function (e) {
 e.preventDefault();
 item.style.borderTop = '2px solid var(--blue1)';
 });
 item.addEventListener('dragleave', function () {
 item.style.borderTop = '';
 });
 item.addEventListener('drop', function (e) {
 e.preventDefault();
 item.style.borderTop = '';
 var fromIdx = Number(e.dataTransfer.getData('text/plain'));
 var toIdx = idx;
 if (fromIdx === toIdx || isNaN(fromIdx)) return;
 /* v387 A2：FLIP 弹簧让位（重排前记位，渲染后滑到位） */
 var _vl = document.getElementById('variantList') || item.parentNode;
 var _flip = (window.__motion && __motion.flipSnap) ? __motion.flipSnap(_vl, '.variant-item') : null;
 var moved = state.variants.splice(fromIdx, 1)[0];
 state.variants.splice(toIdx > fromIdx ? toIdx - 1 : toIdx, 0, moved);
 // 重新分配 sort
 state.variants.forEach(function (v2, i) { v2.sort = i + 1; });
 renderVariants();
 try { if (_flip) _flip(); } catch (e2) { if (window.__silent) window.__silent(e2); }
 });

 /* v375（老板定稿）：分组改三段——①名称+金额+排序一组；②资源码独自一组；③绑定+编辑+删除一组（无码行绑定放占位保列对齐）；换行整组走不拆散 */
 var _gMain = document.createElement('span'); _gMain.className = 'v-group v-main-group';
 _gMain.appendChild(name); if (_vipEl) _gMain.appendChild(_vipEl); _gMain.appendChild(sort);
 var _gAct = document.createElement('span'); _gAct.className = 'v-group v-act-group';
 if (typeof bindSpan !== 'undefined' && bindSpan && bindSpan.parentNode == null) _gAct.appendChild(bindSpan);
 else if (typeof _bph !== 'undefined' && _bph && !_bph.parentNode) _gAct.appendChild(_bph);
 _gAct.appendChild(editBtn); _gAct.appendChild(delBtn);
 item.appendChild(handle);
 item.appendChild(_gMain);
 item.appendChild(codeSpan);
 item.appendChild(_gAct);
 variantListEl.appendChild(item);
 });
 }

 // ========== 富文本编辑器功能 ==========
 var rteEditor = document.getElementById('fDetail');
 /* v346 条1/12：拆分后本函数定义在后续文件；调用改为"立即或等页面就绪"，避免拆分导致的"未定义" */
 if (typeof bindFileCardManagement === 'function') bindFileCardManagement(rteEditor);
 else window.addEventListener('DOMContentLoaded', function () { try { bindFileCardManagement(rteEditor); } catch (e) {} });

 // ===== 富文本统一：记忆最后编辑的编辑器与选区，弹窗(链接/图片/视频)关闭后仍能插回原位置 =====
 var __rte = { editor: null, range: null };
 // R243（用户 09-22 23:18）：条24 撤销/重做空栈禁用态更新
 function __updateUndoRedo() {
 try {
 var canUndo = document.queryCommandEnabled('undo');
 var canRedo = document.queryCommandEnabled('redo');
 document.querySelectorAll('.rte-btn[data-cmd="undo"]').forEach(function (btn) { btn.classList.toggle('disabled', !canUndo); });
 document.querySelectorAll('.rte-btn[data-cmd="redo"]').forEach(function (btn) { btn.classList.toggle('disabled', !canRedo); });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 var __origExecCommand = document.execCommand;
 document.execCommand = function () { var ret = __origExecCommand.apply(this, arguments); __updateUndoRedo(); return ret; }; /* R243（用户 09-22 23:18）：条24 execCommand 后同步禁用态 */
 document.addEventListener('selectionchange', function () {
 var sel = window.getSelection();
 if (!sel || sel.rangeCount === 0) return;
 var el = sel.anchorNode;
 while (el && !(el.classList && el.classList.contains('rte-editor'))) el = el.parentNode;
 if (el) { __rte.editor = el; try { __rte.range = sel.getRangeAt(0).cloneRange(); } catch (e) { if (window.__silent) window.__silent(e); } }
 __updateUndoRedo(); /* R243（用户 09-22 23:18）：条24 选区变化同步禁用态 */
 });
 document.addEventListener('mousedown', function (e) {
 var bar = e.target.closest ? e.target.closest('.rte-toolbar') : null;
 if (!bar) return;
 // 按下按钮/色板/下拉显示框时阻止默认失焦，保住编辑器选区（原生 select 不阻止，保证能展开）
 if (e.target.closest('.rte-btn, .cat-picker-display') && !e.target.closest('select')) e.preventDefault(); /* v8xx：白名单里原本还挂着一个全站从未创建过元素的色板类名，token 是死的，已去掉 */
 var edId = bar.getAttribute('data-editor'), sel = window.getSelection();
 var ed0 = edId ? document.getElementById(edId) : null, inside0 = false;
 if (ed0 && sel && sel.rangeCount) {
 var p0 = sel.anchorNode;
 while (p0 && p0 !== ed0) p0 = p0.parentNode;
 if (p0 === ed0) { inside0 = true; try { __rte.range = sel.getRangeAt(0).cloneRange(); } catch (e) { if (window.__silent) window.__silent(e); } }
 }
 // 关键：点哪个编辑器的工具栏，就锁定哪个编辑器；若光标不在其中，选区置空→插入时落到末尾，避免插到别的编辑器；下拉框不置空，保选区供后续 execCommand 应用
 if (ed0) { __rte.editor = ed0; if (!inside0 && !e.target.closest('.cat-picker-display, select')) __rte.range = null; }
 });
 function rteFocusEnd(editor) {
 var r = document.createRange(); r.selectNodeContents(editor); r.collapse(false);
 var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
 }
 // R181（第5项）：格式刷采集/应用公共函数——detail/公告/通用三处编辑器的格式刷原本各复制一份，
 // 改动需同步三处易漏改，现合并为这一份（行为与原三份逐字一致）
 function rteReadBrushStyle() {
 return {
 fontName: document.queryCommandValue('fontName'),
 fontSize: document.queryCommandValue('fontSize'),
 foreColor: document.queryCommandValue('foreColor'),
 bold: document.queryCommandState('bold'),
 italic: document.queryCommandState('italic'),
 underline: document.queryCommandState('underline')
 };
 }
 function rteApplyBrushStyle(st) {
 if (st.fontName) document.execCommand('fontName', false, st.fontName);
 if (st.fontSize) document.execCommand('fontSize', false, st.fontSize);
 if (st.foreColor) document.execCommand('foreColor', false, st.foreColor);
 if (st.bold) document.execCommand('bold', false, null);
 if (st.italic) document.execCommand('italic', false, null);
 if (st.underline) document.execCommand('underline', false, null);
 }
 function rteFocusStay(editor) { /* R240（老板 09-22 19:11）：编辑器按键执行命令后焦点要回到编辑器，但绝不带动滚动——原先 focus() 无 preventScroll，浏览器会把【编辑器顶部】滚进视口，长内容里光标在下半段时屏幕就离开输入光标的位置（老板反馈"点按键或点按键里面的内容屏幕会离开光标"）。全 RTE 的命令路径统一走这里 */
 if (!editor) return;
 try { editor.focus({ preventScroll: true }); } catch (e) { editor.focus(); }
 }
 /* R240（老板 09-22 19:15）：下划线按键对链接要可加可删——Chrome 对 <a> 内执行 execCommand('underline')
 会把链接默认样式误判为【已下划线】而不肯包 <u>，所以选区完整落在同一链接内时改为手动切换 <u>；
 返回 true 表示已处理（调用方不再走 execCommand），false 交回 execCommand 照旧 */
 function rteUnderlineLink(editor) {
 if (!editor) return false;
 var sel = window.getSelection();
 if (!sel || !sel.rangeCount || sel.isCollapsed) return false;
 var up = function (n) { return n ? (n.nodeType === 1 ? n : n.parentNode) : null; };
 var ae = up(sel.anchorNode), fe = up(sel.focusNode);
 if (!ae || !fe || typeof ae.closest !== 'function') return false;
 var a = ae.closest('a');
 if (!a || a !== fe.closest('a') || !editor.contains(a)) return false;
 var u = a.querySelector('u');
 if (u) {
 while (u.firstChild) a.insertBefore(u.firstChild, u);
 a.removeChild(u);
 } else {
 var r = sel.getRangeAt(0);
 var frag = r.extractContents();
 var nu = document.createElement('u');
 nu.appendChild(frag);
 r.insertNode(nu);
 try { sel.removeAllRanges(); var nr = document.createRange(); nr.selectNodeContents(nu); sel.addRange(nr); } catch (e0) { if (window.__silent) window.__silent(e0); }
 }
 return true;
 }
 function rteInsert(editor, html) {
 if (!editor) return;
 var __hadSel = __rte.editor === editor && __rte.range; /* R217 条7：用户曾在该编辑器内（有选区）才 focus */
 if (__hadSel) rteFocusStay(editor); /* R217 条7：从未进入该编辑器 → 不抢焦点（光标不跳进输入框），内容经 Range 兜底静默落到末尾；R240：preventScroll 屏幕不离光标 */
 var sel = window.getSelection(), okRange = false;
 if (__hadSel) {
 try { sel.removeAllRanges(); sel.addRange(__rte.range); okRange = true; } catch (e) { okRange = false; }
 }
 var inserted = false;
 if (__hadSel) {
 try {
 inserted = document.execCommand('insertHTML', false, html);
 } catch (e) { inserted = false; }
 }
 // execCommand 失效兜底：解析节点后用 Range 插到光标处或末尾
 if (!inserted) {
 try {
 var tmp = document.createElement('div'); tmp.innerHTML = html;
 var rng = okRange ? __rte.range : null;
 if (!rng) rteFocusEnd(editor), rng = window.getSelection().getRangeAt(0);
 while (tmp.firstChild) rng.insertNode(tmp.firstChild);
 rng.collapse(false);
 } catch (e2) { editor.innerHTML += html; }
 }
 editor.dispatchEvent(new Event('input', { bubbles: true }));
 __rte.editor = editor;
 try { __rte.range = window.getSelection().getRangeAt(0).cloneRange(); } catch (e) { if (window.__silent) window.__silent(e); }
 }
 // ===== R147（用户 00:56）：编辑器视频无法删除修复 =====
 // 根因：Chromium contenteditable 中点击 <video>（尤其控制条区域）不会建立元素选区，
 // 随后 Backspace/Delete 只作用于文字/无效，视频删不掉（图片无此缺陷，原生可选中）。
 // 修法：点击编辑器内视频 → selection.selectNode(video) 原子选中，退格/删除键即可整段移除。
 // R155（用户 19:41）：移动端 tap 编辑器内视频无法选中——Chromium 移动端 video 的 tap 手势不派发 click，
 // R147 的 click 委托在手机上根本不触发。touchend（capture, passive:false）tap 落在 IMG/VIDEO 上时
 // preventDefault（阻止 tap 播放手势与合成 click 双触发）+ selectNode + 浮出×。
 // R165（用户 19:06）：pointerdown(touch) 兜底——部分浏览器内核（WebView/国产壳）tap 编辑器内媒体时
 // touchend/click 合成事件被吞。pointerdown 是触摸链第一个事件、必然派发。
 // 不 preventDefault：不拦播放手势与后续 touchend/click 委托（重复执行幂等——selectNode/加 class/浮×均可重入）。
 // R171：pointerdown 只记录 tap 基准；R179：双击才选中（判定在 pointerup/touchend/dblclick）。
 var __rtePd = null;
 // R179（用户 19:24）：媒体（图片/视频/兜底卡）双击才能选中——单击不再选中（太灵敏：
 // 光标/选区扫过、滑动路过都容易误触出编辑框）。桌面走 dblclick 委托；触屏双 tap 检测
 // 两次 tap 同一媒体、间隔 <400ms 才选中。__rteLastTap 记录上一次有效 tap 供双击判定。
 var __rteLastTap = null;
 function __rteSelect(pick) {
 try {
 var sel = window.getSelection();
 var range = document.createRange();
 range.selectNode(pick);
 sel.removeAllRanges(); sel.addRange(range);
 } catch (err) { if (window.__silent) window.__silent(err); }
 if (pick.tagName === 'IMG' || pick.tagName === 'VIDEO') {
 pick.classList.add('rte-media-sel'); // R165：自绘选中框（原生蓝层越界弹窗，outline 受 contain 裁剪不越界）
 __showImgDel(pick);
 } else __hideImgDel();
 }
 function __rteDbltap(t) {
 var now = Date.now();
 if (__rteLastTap && __rteLastTap.el === t && now - __rteLastTap.at < 400) {
 __rteLastTap = null;
 __rteSelect(t);
 } else {
 __rteLastTap = { el: t, at: now };
 }
 }
 document.addEventListener('pointerdown', function (e) {
 if (e.pointerType === 'mouse') return;
 var t = e.target;
 if (!t || !(t instanceof Element)) return;
 if (t.classList && t.classList.contains('rte-img-del')) return;
 var ed = t.closest ? t.closest('[contenteditable="true"]') : null;
 if (!ed) return;
 if (t.tagName !== 'VIDEO' && t.tagName !== 'IMG') return;
 __rtePd = { t: t, x: e.clientX, y: e.clientY };
 }, { capture: true });
 // R179：触屏 pointerup——单 tap（位移 <10px）不再直接选中，只做双 tap 判定
 document.addEventListener('pointerup', function (e) {
 if (e.pointerType === 'mouse') return;
 if (!__rtePd) return;
 var t = __rtePd.t, x0 = __rtePd.x, y0 = __rtePd.y; __rtePd = null;
 if (t !== e.target) return; // 手指移出媒体（滑动）不算 tap
 if (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10) return;
 __rteDbltap(t);
 }, { capture: true });
 document.addEventListener('touchend', function (e) {
 var t = e.target;
 if (!t) return;
 if (t.classList && t.classList.contains('rte-img-del')) return; // 浮层删除键自身：放行合成 click 走删除
 var ed = t.closest ? t.closest('[contenteditable="true"]') : null;
 if (!ed) return;
 var pick = null;
 if (t.tagName === 'VIDEO' || t.tagName === 'IMG') pick = t;
 if (!pick) return;
 try { e.preventDefault(); } catch (err0) { if (window.__silent) window.__silent(err0); }
 // R179：仅当 pointerup 未消费 __rtePd（老内核吞 pointer 事件）时兜底做同样的双 tap 判定；
 // pointerup 正常触发的内核这里 __rtePd 已是 null，直接跳过不重复计数
 if (__rtePd) {
 var _ct = (e.changedTouches && e.changedTouches[0]) || null;
 var _pt = __rtePd.t, _px = __rtePd.x, _py = __rtePd.y; __rtePd = null;
 if (_ct && _pt === t && (Math.abs(_ct.clientX - _px) > 10 || Math.abs(_ct.clientY - _py) > 10)) return;
 __rteDbltap(t);
 }
 }, { capture: true, passive: false });
 // R179：桌面鼠标单击不再选中媒体——只保留"点编辑器外/点到非媒体收起浮层"的清理职责；
 // 媒体选中统一交给下方 dblclick 委托（触屏双 tap 的浏览器若也派发合成 dblclick，选中幂等无副作用）
 document.addEventListener('click', function (e) {
 var t = e.target;
 if (!t) return;
 if (t.classList && t.classList.contains('rte-img-del')) return; // R149：浮层删除键自身，其 click 已自处理
 var ed = t.closest ? t.closest('[contenteditable="true"]') : null;
 if (!ed) { __hideImgDel(); return; } // R149：点编辑器外收起图片删除浮层
 // 点到视频/图片/兜底卡本体：不再选中（等双击），也不收浮层（避免双击第二击把刚选中的收掉）
 var pick = null;
 if (t.tagName === 'VIDEO') pick = t;
 else if (t.tagName === 'IMG') pick = t;
 else {
 var fb = t.closest ? t.closest('.video-fallback') : null;
 if (fb && !t.closest('.vf-link')) pick = fb;
 }
 if (!pick) __hideImgDel(); // R149：选中对象变了（文字区域）→ 收起浮层
 });
 // R179（用户 19:24）：媒体双击选中（桌面主路径）——dblclick 到图片/视频原子选中出编辑框；
 // 兜底卡非链接区域同款；vf-link 链接区域双击仍走跳转不选中
 document.addEventListener('dblclick', function (e) {
 var t = e.target;
 if (!t) return;
 if (t.classList && t.classList.contains('rte-img-del')) return;
 if (t.closest && t.closest('.vf-link')) return;
 var ed = t.closest ? t.closest('[contenteditable="true"]') : null;
 if (!ed) return;
 var pick = null;
 if (t.tagName === 'VIDEO') pick = t;
 else if (t.tagName === 'IMG') pick = t; // R149（用户 02:15）：图片同步视频的选中/删除机制
 else {
 var fb = t.closest ? t.closest('.video-fallback') : null;
 if (fb) pick = fb;
 }
 if (!pick) return;
 __rteSelect(pick);
 });
 // 退格/删除键兜底：光标紧邻编辑器内视频/兜底卡时（Chromium 对 contenteditable=false 块的原生退格不可靠），手动整块删除
 document.addEventListener('keydown', function (e) {
 if (e.key !== 'Backspace' && e.key !== 'Delete') return;
 var sel = window.getSelection();
 if (!sel || !sel.isCollapsed || !sel.rangeCount) return;
 try {
 var r = sel.getRangeAt(0);
 var node = r.startContainer;
 var host = node.nodeType === 1 ? node : node.parentElement;
 var ed = host && host.closest ? host.closest('[contenteditable="true"]') : null;
 if (!ed || !ed.contains(node)) return;
 var sib = null;
 if (e.key === 'Backspace') {
 if (node.nodeType === 3 && r.startOffset === 0) sib = node.previousSibling;
 else if (node.nodeType === 1) sib = r.startOffset > 0 ? node.childNodes[r.startOffset - 1] : null;
 } else {
 if (node.nodeType === 3 && r.startOffset === (node.textContent || '').length) sib = node.nextSibling;
 else if (node.nodeType === 1) sib = r.startOffset < node.childNodes.length ? node.childNodes[r.startOffset] : null;
 }
 if (!sib) return;
 var isV = sib.nodeType === 1 && (sib.tagName === 'VIDEO' || sib.tagName === 'IMG' || (sib.classList && sib.classList.contains('video-fallback'))); // R149：图片同步退格删除
 if (!isV) return;
 e.preventDefault();
 try { sib.remove(); } catch (err2) { if (window.__silent) window.__silent(err2); }
 ed.dispatchEvent(new Event('input', { bubbles: true }));
 } catch (err) { if (window.__silent) window.__silent(err); }
 });
 // ===== R149（用户 02:15）：编辑器图片删除键——同步 R147 视频四件套 =====
 // 图片选中（click 原子选中）时在其右上角浮出【×】删除键；形态与视频卡 .vf-del / 全局弹窗
 // 右上角 ×（.modal-close-x）同一家族：圆形、右上角、悬停红底白×、按压缩放 0.94，尺寸按宿主适配。
 // 浮层挂 body（fixed 定位跟随图片），不进编辑器 DOM → 保存/草稿/预览内容零污染（serializeDetail 无需处理）。
 var __imgDelBtn = null, __imgDelTarget = null;
 // R158（用户 22:35）：×改挂编辑器本体（absolute 同坐标系）。旧方案【挂 body fixed + z-12000 + rAF 每帧追帧】三个毛病：
 // ① fixed 不受弹窗 overflow 裁剪——×能浮到遮罩外、滑动时甚至出屏幕；② rAF 追帧与浏览器合成帧不同步，滚动中×肉眼可见地抖动/漂移；
 // ③ z-index 12000 高于一切弹窗层，×会盖在二维码等弹窗外元素上。
 // 新方案：×作为 .rte-editor（自身即滚动容器，CSS 已加 position:relative）的 absolute 子元素——与媒体同坐标系同滚动，
 // 浏览器原生同步渲染（零抖动，真・【绑】在媒体上），并被编辑器 overflow 边界裁剪（永不出屏不出弹窗）。
 // 关闭时从编辑器摘除（btn.remove()），不残留进序列化内容；__rteClean/serializeDetail 仍兜底剥离（双保险）。
 function __placeImgDel() {
 if (!__imgDelBtn || !__imgDelTarget) return;
 var host = __imgDelBtn.parentNode;
 if (!__imgDelTarget.isConnected || !host || !host.contains(__imgDelTarget) || !__imgDelBtn.isConnected) { __hideImgDel(); return; } // 媒体被删/弹窗关闭/宿主更换 → 收起
 var hr = host.getBoundingClientRect();
 var tr = __imgDelTarget.getBoundingClientRect();
 // R151 口径保留：×完全陷入媒体内部（距上/右 12px 内缩）；小媒体放不下时按剩余半宽居中，保证不出框
 var ix = Math.min(12, Math.max(0, (tr.width - 22) / 2));
 var iy = Math.min(12, Math.max(0, (tr.height - 22) / 2));
 var wantL = tr.right - 22 - ix, wantT = tr.top + iy; // 视口坐标系期望位置
 __imgDelBtn.style.left = (wantL - hr.left) + 'px';
 __imgDelBtn.style.top = (wantT - hr.top) + 'px';
 // 一次性自校准：absolute 定位基准是 host 的 padding box，与 border-box rect 存在边框/内边距差——量按钮实际位置按回差修正
 var br = __imgDelBtn.getBoundingClientRect();
 if (br.width > 0 && (Math.abs(br.left - wantL) > 0.5 || Math.abs(br.top - wantT) > 0.5)) {
 __imgDelBtn.style.left = (parseFloat(__imgDelBtn.style.left) + (wantL - br.left)) + 'px';
 __imgDelBtn.style.top = (parseFloat(__imgDelBtn.style.top) + (wantT - br.top)) + 'px';
 }
 }
 function __showImgDel(img) {
 var host = img && img.closest ? img.closest('.rte-editor') : null;
 if (!host) { __hideImgDel(); return; } // 防御：找不到编辑器宿主（理论不可达）
 if (!__imgDelBtn) {
 __imgDelBtn = document.createElement('button');
 __imgDelBtn.type = 'button';
 __imgDelBtn.className = 'rte-img-del';
 __imgDelBtn.title = '删除该媒体文件';
 __imgDelBtn.setAttribute('contenteditable', 'false');
 __imgDelBtn.innerHTML = '<svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg>'; /* R285 条17：× 文字符号换固定 SVG */
 __imgDelBtn.addEventListener('click', function (ev) {
 ev.preventDefault(); ev.stopPropagation();
 var im = __imgDelTarget;
 __hideImgDel();
 if (im && im.isConnected) {
 var ed2 = im.closest('[contenteditable="true"]');
 im.remove();
 if (ed2) { try { ed2.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 }
 });
 // R165（用户 19:03）：×只要单击就能删除——部分内核点按后合成 click 不派发（点不动）。
 // pointerdown 先于一切合成事件必然到达，直接删除；preventDefault 阻后续合成事件防双触发
 // （即便仍派发，此时 __imgDelTarget 已清、媒体已 remove，click 侧无操作，天然幂等）。
 __imgDelBtn.addEventListener('pointerdown', function (ev) {
 ev.preventDefault(); ev.stopPropagation();
 var im = __imgDelTarget;
 __hideImgDel();
 if (im && im.isConnected) {
 var ed2 = im.closest('[contenteditable="true"]');
 im.remove();
 if (ed2) { try { ed2.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { if (window.__silent) window.__silent(e2); } }
 }
 });
 }
 if (__imgDelBtn.parentNode !== host) host.appendChild(__imgDelBtn); // 切编辑器/旧编辑器 DOM 被丢弃（弹窗关闭）后重新挂载
 __imgDelTarget = img;
 __imgDelBtn.style.display = 'flex'; /* v327：flex 使 × 图标居中（原 block+line-height 会歪） */
 __placeImgDel();
 }
 function __hideImgDel() {
 if (__imgDelBtn) {
 __imgDelBtn.style.display = 'none';
 try { __imgDelBtn.remove(); } catch (e1) { if (window.__silent) window.__silent(e1); } // 摘离编辑器：内容 DOM 始终干净
 }
 try { document.querySelectorAll('.rte-media-sel').forEach(function (m) { m.classList.remove('rte-media-sel'); }); } catch (e0) { if (window.__silent) window.__silent(e0); } // R165：收起自绘选中框
 __imgDelTarget = null;
 }
 window.__hideImgDel = __hideImgDel;
 // 选区变化：只有【原子选中目标图片】才保留浮层（拖蓝选文字/光标落别处 → 收起）
 document.addEventListener('selectionchange', function () {
 if (!__imgDelBtn || !__imgDelTarget || __imgDelBtn.style.display === 'none') return;
 var keep = false;
 try {
 var sel = window.getSelection();
 if (sel && sel.rangeCount === 1) {
 var r = sel.getRangeAt(0);
 // 注意：Range.selectNode(img) 的边界落在 img 的父节点（start/end 为父节点+索引），不是 img 自身
 var pn = __imgDelTarget.parentNode;
 if (!r.collapsed && r.startContainer === pn && r.endContainer === pn && (r.endOffset - r.startOffset) === 1 && pn.childNodes[r.startOffset] === __imgDelTarget) keep = true;
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 if (!keep) __hideImgDel(); else __placeImgDel();
 });
 // R158：×挂编辑器 absolute 同坐标系——滚动由浏览器原生同步，无需任何 scroll/rAF 跟随（R155 的 rAF 循环已随重构移除）。
document.addEventListener('click', function (e) {
 var z = e.target.closest ? e.target.closest('.rte-zoom') : null;
 if (!z) return;
 var ed = document.getElementById(z.getAttribute('data-editor'));
 if (!ed) return;
 var big = ed.classList.toggle('rte-large'); var tb = ed.previousElementSibling; if (tb && tb.classList && tb.classList.contains('rte-toolbar')) { if (big) tb.classList.add('rte-toolbar-large'); else tb.classList.remove('rte-toolbar-large'); }
 if (!big) { ed.style.top = ''; ed.style.height = ''; } /* R176（用户 10:11）：还原时清放大态内联 top/height——旧版残留 top:115px 在 relative 态把编辑器视觉下移盖住下方类型区（盖住/挤到其他东西的根因） */
 z.classList.toggle('rte-zoom-on', big);
 z.innerHTML = big ? RTE_SVG_MIN : RTE_SVG_MAX; window.__syncBodyLock && window.__syncBodyLock(); // R231 条9：emoji→SVG
 /* v382 条5：遮罩改挂 body::after（原编辑器 ::before 被 contain:paint 罩黑编辑器内部）——开关 body 类 */
 document.body.classList.toggle('rte-zooming', ed.classList.contains('rte-large'));
 if (big) {
 try { ed.focus({ preventScroll: true }); } catch (e1) { ed.focus(); } /* v381 条7：preventScroll——真机 focus 触发的滚入视口会把画面带跳 */
 // 正文起点跟随工具栏底部，避免工具栏换行时遮挡内容开头
 (function () { var _tb = ed.previousElementSibling; if (_tb && _tb.classList && _tb.classList.contains('rte-toolbar')) { var _f = function () { if (!ed.classList.contains('rte-large')) return; var _b = _tb.getBoundingClientRect().bottom + 0; ed.style.top = _b + 'px'; ed.style.height = 'calc(100vh - ' + (_b + 12) + 'px)'; ed.style.height = 'calc(100dvh - ' + (_b + 12) + 'px)'; }; /* R176：二段赋值 dvh 优先（手机地址栏/软键盘收窄可视区），不支持的内核第二句被忽略自动回退 100vh */ _f(); if (window.__rteRO) window.__rteRO.disconnect(); try { window.__rteRO = new ResizeObserver(_f); window.__rteRO.observe(_tb); } catch (e) { if (window.__silent) window.__silent(e); } } })();
 // 放大态正文起点跟随工具栏底部（退出放大用工具栏"还原"或 Esc）
 setTimeout(function(){ var _le=document.querySelector('.rte-editor.rte-large'); if(_le){ var _tb2=_le.previousElementSibling; if(_tb2&&_tb2.classList&&_tb2.classList.contains('rte-toolbar')){ var _b2=_tb2.getBoundingClientRect().bottom+0; _le.style.top=_b2+'px'; _le.style.height='calc(100vh - '+(_b2+12)+'px)'; _le.style.height='calc(100dvh - '+(_b2+12)+'px)'; } } }, 80);
 /* v713：原来这里还有一次 __rteCenterExpand 校准（放大态重算三角居中值）——已随 v648 那套一起删除，
    三角钉死在 CSS 的固定 top，放大态也不动。 */
 }
 });
 // R176（用户 10:14）：工具栏展开键；R179b（用户 20:20）：默认收起——
 // HTML 初始挂 rte-collapsed（单行横滚），点击摘类展开成多行全显（桌面手机同款），再点还原
 document.addEventListener('click', function (e) {
 var x = e.target.closest ? e.target.closest('.rte-expand') : null;
 if (!x) return;
 var tb = x.closest('.rte-toolbar');
 if (!tb) return;
 /* v713（老板拍板：所有蓝色三角钉死不动、只转不挪；展开收起全站同一套动画）：
    ・ 位置：三角改由 CSS 固定（`.rte-toolbar>.rte-expand{top:4px}`，与第一行按键同一中心），
      这里不再算、不再写任何 top —— 原来的 __rteCenterExpand【按设备当前条高居中】已整段删除
      （它与【零位移】数学上互斥：条高 48→84 时居中值必然 10→26，三角一定跟着条往上长）。
    ・ 动画：改走 window.__foldAnim（前量后切，双向都是 px→px，展开也一定有动画）。 */
 try {
 var willCollapse = !tb.classList.contains('rte-collapsed');
 /* v716（老板 11-30：①C【收起后压到 16px 再弹回 48px】）：
    这条折叠原来调 __foldAnim 时**没传 closedMaxHeight** ⇒ 收起终点 = 0 ⇒ 实测
    84 → 48 → 37.1 → 23 → 16 → 16 → 16 → 48（中间被压到 16px 裁掉、收尾又弹回一行高）。
    收起终点必须是【收起态一行真实高】。它在本函数里拿得到：
      ・ 即将展开时，此刻就是收起态 → 直接量；
      ・ 即将收起时，收起态高在上一次展开时已经量过、存在 dataset 里 → 取缓存。
    两条路都失败才退回 48（桌面/手机收起态一行都是 48，实测值）。 */
 var _closedH = 0;
 try {
 if (!willCollapse) {
 _closedH = Math.round(tb.getBoundingClientRect().height);
 if (_closedH > 0) tb.dataset.foldClosedH = String(_closedH);
 } else {
 _closedH = Number(tb.dataset.foldClosedH || 0) || 0;
 }
 } catch (eCH) { _closedH = 0; }
 if (!(_closedH >= 20)) _closedH = 48;
 window.__foldAnim(tb, !willCollapse, function () { tb.classList.toggle('rte-collapsed'); }, { dur: 220, closedMaxHeight: _closedH });
 x.title = '展开或收起'; try { x.setAttribute('aria-label', '展开或收起'); } catch (eT) {}
 } catch (e0) { if (window.__silent) window.__silent(e0); try { tb.classList.toggle('rte-collapsed'); } catch (e0b) {} }
 // 放大态下展开或收起改变工具栏高度，编辑器 top 需跟随；ResizeObserver(_f) 会自动重算，这里兜底补一次
 setTimeout(function () {
 var ed = document.querySelector('.rte-editor.rte-large');
 if (ed && ed.previousElementSibling === tb) {
 var _b = tb.getBoundingClientRect().bottom + 0;
 ed.style.top = _b + 'px';
 ed.style.height = 'calc(100vh - ' + (_b + 12) + 'px)';
 ed.style.height = 'calc(100dvh - ' + (_b + 12) + 'px)';
 }
 }, 30);
 });
/* v713（老板拍板）：v648【按工具栏当前条高居中】整套已删除（原 1475-1523 行）。
   原因（写在这里防回归）：它让三角的 top 跟着条高变 —— 条高 48→84 时居中值必然 10→26，
   而 v647 立的硬标准是【三角坐标零位移】。两条要求数学上互斥，只能二选一。
   老板 11-30 拍板选【钉死不动，只转不挪】：位置交给 CSS 的固定 top（与第一行按键同中心），
   只在 rte-toolbar-large（放大编辑，工具条 fixed 在顶部）保留同样的固定值。
   随之作废的还有：--rte-expand-top 变量、ResizeObserver(tb)、#editMask 的 open 观察、
   resize/orientationchange 校准。全部删除，不要再加回来。 */
 // Esc 退出放大编辑（不影响其它弹窗的 Esc 关闭）
 document.addEventListener('keydown', function (e) {
 if (e.key === 'Escape') {
 var bigEd = document.querySelector('.rte-editor.rte-large');
 if (bigEd) {
 e.__escPre = true; // R111：本次 Esc 只退出富文本放大态，__modalKit 不再关弹窗
 bigEd.classList.remove('rte-large'); bigEd.style.top = ''; bigEd.style.height = ''; var _tb = bigEd.previousElementSibling; if (_tb && _tb.classList && _tb.classList.contains('rte-toolbar-large')) _tb.classList.remove('rte-toolbar-large');
 document.querySelectorAll('.rte-zoom.rte-zoom-on').forEach(function (b) { b.classList.remove('rte-zoom-on'); b.innerHTML = RTE_SVG_MAX; }); window.__syncBodyLock && window.__syncBodyLock(); // R231 条9：emoji→SVG
 var _ex = document.getElementById('rteExitZoom'); if (_ex) _ex.style.display = 'none';
 document.body.classList.remove('rte-zooming'); /* v382 条5：同步撤遮罩 */
 }
 }
 });

 /* v475：工具栏绑定提成可复用函数——原来按 #detailRteToolbar 逐个 addEventListener，
 别处克隆一份同样的工具条（外部采集的【我的说明】）就完全没有事件，点了没反应。
 现在抽成 bindRteBar(barEl, editorEl)，谁的工具条都能挂，逻辑与原版逐字一致。 */
 function bindRteBar(barEl, editorEl) {
 if (!barEl || !editorEl) return;
 // 工具栏按钮点击执行命令
 Array.prototype.forEach.call(barEl.querySelectorAll('.rte-btn[data-cmd]'), function (btn) {
 if (btn.__wnRteBound) return;
 btn.__wnRteBound = 1;
 btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // 防止失去焦点
 btn.addEventListener('click', function () {
 var cmd = this.dataset.cmd;
 if (__rte.editor !== editorEl || !__rte.range) return; /* R217 条7：从未进入编辑器 → 不 focus、不执行（光标不跳输入框） */
 if (!(cmd === 'underline' && rteUnderlineLink(editorEl))) document.execCommand(cmd, false, null); /* R240：选区在链接内时下划线手动切换 <u>（Chrome 对 <a> 误判已下划线加不回），其余命令照旧 */
 rteFocusStay(editorEl); /* R240：preventScroll——点按键屏幕不离开光标 */
 updateRteActive();
 });
 });
 // 下拉选择（字体、字号）
 Array.prototype.forEach.call(barEl.querySelectorAll('.rte-select[data-cmd]'), function (sel) {
 if (sel.__wnRteBound) return;
 sel.__wnRteBound = 1;
 sel.addEventListener('change', function () {
 var cmd = this.dataset.cmd;
 var val = this.value;
 if (val && __rte.editor === editorEl && __rte.range) { /* R217 条7：有选区才执行，否则只重置下拉不抢焦点 */
 /* v546 修（实测：选【特大】【微软雅黑】正文毫无变化）——
 原顺序是先 execCommand 再 focus：点开原生下拉时焦点已经跑到 <select> 上，
 execCommand 就作用在 select 上、正文一动不动，字号/字体等于摆设。
 正确顺序：先把焦点和选区还给编辑器，再执行命令。 */
 try { rteFocusStay(editorEl); } catch (eF) {}
 try { var _ps = window.getSelection(); _ps.removeAllRanges(); _ps.addRange(__rte.range); } catch (eR) {}
 document.execCommand(cmd, false, val);
 try { __rte.editor = editorEl; __rte.range = window.getSelection().getRangeAt(0).cloneRange(); } catch (eC) {}
 rteFocusStay(editorEl); /* R240：preventScroll——选字体/字号屏幕不离开光标 */
 }
 this.selectedIndex = 0; // 重置选择
 try { syncSelectDisplay(this); } catch (e) {} // R166：同步自制下拉显示框回到默认项
 });
 });
 }
 window.__bindRteBar = bindRteBar;
 bindRteBar(document.getElementById('detailRteToolbar'), rteEditor);

 /* v8xx（死码清理）：这段位置原来挂着一段【预设色板】的全局点击委托 —— 它找的两个类名，
    全站**从未创建过带这两个类的元素**（四个页面没有、JS 也没建、CSS 里也没有这两个选择器；
    现行的是下面 R194 的 60 色面板 `.rte-pop.color-pop`）。
    判定依据不是"看着像旧的"，而是：① 元素不存在 = 处理器的 if (!sw) return 永远命中，整段是空转；
    ② 全仓 grep 这两个类名，除了这里这段注释与 1560 行 closest 白名单里那个 token，再无第二处引用，
    那两处 token 本轮也已一并去掉 —— 现在全仓 grep 为 0。
    删掉它对行为零影响：这段代码一次都没执行过。 */

 /* ---------- R194 第一批（用户 00:02 拍板开工）：60 色面板 + 表格全套（四编辑器共用，全局一处实现） ---------- */
 var RTE60_COLORS = (function () {
 /* 10 色系（灰红橙黄绿青蓝紫粉棕）× 6 档深浅，用户拍板【全部颜色都要有一点】。
 行=色系、列=深→浅；网格渲染时转置为 列=色系、行=深→浅。 */
 var rows = [
 ['#000000', '#333333', '#666666', '#999999', '#cccccc', '#ffffff'], // 灰
 ['#7f0000', '#b71c1c', '#e53935', '#ef5350', '#f28b82', '#ffcdd2'], // 红
 ['#bf360c', '#d84315', '#f4511e', '#ff7043', '#ffb74d', '#ffe0b2'], // 橙
 ['#827717', '#9e9d24', '#c0ca33', '#fdd835', '#ffeb3b', '#fff59d'], // 黄
 ['#1b5e20', '#2e7d32', '#43a047', '#66bb6a', '#a5d6a7', '#c8e6c9'], // 绿
 ['#006064', '#00838f', '#0097a7', '#26c6da', '#80deea', '#e0f7fa'], // 青
 ['#0d47a1', '#1565c0', '#1e88e5', '#42a5f5', '#90caf9', '#bbdefb'], // 蓝
 ['#4a148c', '#6a1b9a', '#8e24aa', '#ab47bc', '#ce93d8', '#e1bee7'], // 紫
 ['#880e4f', '#ad1457', '#c2185b', '#ec407a', '#f48fb1', '#f8bbd0'], // 粉
 ['#3e2723', '#4e342e', '#6d4c41', '#8d6e63', '#bcaaa4', '#d7ccc8'] // 棕
 ];
 var cells = [];
 for (var c = 0; c < 6; c++) for (var r = 0; r < 10; r++) cells.push(rows[r][c]);
 return cells; // 顺序即网格顺序：第 c 行（深→浅档位）× 10 色系
 })();

 var RTE_POP = null; // 当前打开的浮层（颜色面板 / 表格选择器），全局唯一
 function rteClosePop() { if (RTE_POP) { RTE_POP.remove(); RTE_POP = null; } }
 function rtePlacePop(pop, anchor) {
 pop.__anchor = anchor; /* R240：记下触发键——滚动/缩放时浮层实时贴回按键旁（见下方 R240 锚定跟随机制） */
 document.body.appendChild(pop);
 var r = anchor.getBoundingClientRect();
 var pw = pop.offsetWidth, ph = pop.offsetHeight;
 var left = r.left + r.width / 2 - pw / 2;
 left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
 var top = r.bottom + 6;
 if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
 pop.style.left = left + 'px'; pop.style.top = top + 'px';
 }
 /* R240（老板 09-22 19:15）：浮层锚定跟随——原先 RTE 浮层（60色板/表情/表格）与字体字号下拉面板
 都只在上翻开的一瞬间定位一次；之后用户滑动弹窗，触发键跟着内容滚走，浮层却滞留原地，
 老板反馈"我滑动弹窗，这选择框怎么会跟随我的滑动呢，它应该固定在表情按键旁才对，检查其他按键
 是否也有这种情况，都要统一修复"。修法：打开期间监听全系统滚动（弹窗内滚/编辑器内滚/窗口滚，
 capture 捕获非冒泡的 scroll）与 resize，rAF 节流后统一把所有打开中的浮层/面板按触发键
 当前位置重新贴位（固定在按键旁）；触发键滚出可视区域（含被滚动容器裁剪）即自动收起。 */
 (function () {
 function __rteAnchorVisible(el) {
 var r = el.getBoundingClientRect();
 if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return false;
 var p = el.parentNode;
 while (p && p !== document.body) { /* 沿祖先找可滚/裁剪容器，矩形不相交即已被裁出视野 */
 if (p.nodeType === 1) {
 var ov = ''; try { ov = getComputedStyle(p).overflowY; } catch (e0) { if (window.__silent) window.__silent(e0); }
 if ((ov === 'auto' || ov === 'scroll' || ov === 'hidden') && p.scrollHeight > p.clientHeight + 1) {
 var pr = p.getBoundingClientRect();
 if (r.top >= pr.bottom || r.bottom <= pr.top || r.right <= pr.left || r.left >= pr.right) return false;
 }
 }
 p = p.parentNode;
 }
 return true;
 }
 var __raf = 0;
 function __repos() {
 __raf = 0;
 try {
 if (RTE_POP && RTE_POP.__anchor) {
 if (__rteAnchorVisible(RTE_POP.__anchor)) rtePlacePop(RTE_POP, RTE_POP.__anchor);
 else rteClosePop();
 }
 document.querySelectorAll('.select-picker.open, .cat-picker.open').forEach(function (pk) {
 var disp = pk.querySelector('.cat-picker-display');
 if (!disp) return;
 if (__rteAnchorVisible(disp)) positionCatPanel(pk);
 else {
 /* v797：滚动/缩放把触发键顶出可视区 → 强制收起，同样走 closeCatPicker（摘类淡出，240ms 后才搬回；
 期间若用户又滚回来点开同一面板，那条守卫会跳过搬运，不会把正在显示的面板搬走）。 */
 closeCatPicker(pk);
 }
 });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }
 /* v8xx（QA 实测【面板被压矮、内部滚动条能拖，但滚轮一滚就被弹回顶部】）：
 这条监听挂在 window **捕获**阶段——scroll 事件本身不冒泡，但捕获阶段照样从 window 往下走一遍，
 所以面板**自己内部**的滚动也会被收到，每次都被当成"页面动了，去重新贴位"。
 可面板自己滚的时候它的 top/left 一个像素都没变，本来就不需要重定位；
 偏偏 positionCatPanel 里那段【把选中项滚进可视区】是全文件**唯一**的 scrollTop 写点，
 它会跟着跑：用户滚到 200 之后选中项已滚出可视区 → 它把 scrollTop 写回去
  （选中项恰好是第 1 项时 `4 - (clientHeight-42)/2` 算出来是负数，浏览器钳到 0）
  ⇒ 滚 200 → scroll → 重定位 → scrollTop 归 0 → 滚轮再推上去 → 再归 0......
 QA 用 rAF 采样看到的就是"47ms 内被弹回 0、900ms 恒为 0"。
 修法同 ui-common.js v776（右键菜单"不能上下滑动"是同一个坑、同一种写法）：面板自身的滚动直接放行。
 顺带记下"用户已经手动滚过了"——此后即使因为别的原因（弹窗滚动 / 缩放）走到重定位，
 也不再自动纠正 scrollTop（见 positionCatPanel 里的 __cpUserScrolled 守卫），A 治触发、B 治结果。 */
 window.addEventListener('scroll', function (e) {
 var __t = e && e.target;
 var __self = (__t && __t.nodeType === 1 && __t.closest) ? __t.closest('.cat-picker-panel') : null;
 if (__self) { __self.__cpUserScrolled = true; return; }
 if (!__raf) __raf = requestAnimationFrame(__repos);
 }, true);
 window.addEventListener('resize', function () { if (!__raf) __raf = requestAnimationFrame(__repos); });
 })();
 function rteApplyCmd(editor, cmd, val) {
 /* R217 条7（老板 09-21）：点工具栏按钮不应把光标跳进输入框。根因→旧实现开头无条件
 editor.focus()，用户从未点进编辑器时点按钮也会把光标强制跳进编辑区开头。
 修法→只有【用户曾在该编辑器内建立过选区】（__rte.editor 对得上且有 range，由
 selectionchange 在点进编辑器时记录）才恢复选区执行；否则直接不执行、不 focus。 */
 if (__rte.editor !== editor || !__rte.range) return;
 rteFocusStay(editor); /* R240：preventScroll——点浮层里的内容（表情/颜色/表格/引用）屏幕不离开光标 */
 try { var ps = window.getSelection(); ps.removeAllRanges(); ps.addRange(__rte.range); } catch (e) { if (window.__silent) window.__silent(e); }
 document.execCommand(cmd, false, val);
 try { __rte.editor = editor; __rte.range = window.getSelection().getRangeAt(0).cloneRange(); } catch (e) { if (window.__silent) window.__silent(e); }
 }

 /* 60 色面板：点工具栏颜色键弹出（复用资源码下拉同款白卡 .rte-pop） */
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('.rte-color-btn') : null;
 if (!btn) return;
 e.preventDefault();
 if (RTE_POP && RTE_POP.getAttribute('data-for') === btn.getAttribute('data-editor') + ':' + btn.getAttribute('data-color-cmd')) { rteClosePop(); return; }
 rteClosePop();
 var editor = document.getElementById(btn.getAttribute('data-editor'));
 if (!editor) return;
 var cmd = btn.getAttribute('data-color-cmd');
 var pop = document.createElement('div');
 pop.className = 'rte-pop color-pop';
 pop.setAttribute('data-for', btn.getAttribute('data-editor') + ':' + cmd);
 var head = document.createElement('div');
 head.className = 'rte-pop-head';
 head.innerHTML = '<span class="rte-pop-title">' + (cmd === 'foreColor' ? '文字颜色' : '背景颜色') + '</span>';
 var clr = document.createElement('button');
 clr.type = 'button'; clr.className = 'rte-pop-clear'; clr.textContent = '清除颜色';
 clr.addEventListener('click', function () {
 rteApplyCmd(editor, cmd, cmd === 'foreColor' ? '#333333' : 'transparent');
 rteClosePop();
 });
 head.appendChild(clr);
 pop.appendChild(head);
 var grid = document.createElement('div');
 grid.className = 'color-pop-grid';
 RTE60_COLORS.forEach(function (color) {
 var cell = document.createElement('div');
 cell.className = 'color-pop-cell';
 cell.style.background = color;
 cell.setAttribute('data-color', color);
 if (color === '#ffffff') cell.style.borderColor = 'var(--border)'; /* R285 条45：格子边框接颜色本子 */
 cell.title = color;
 cell.addEventListener('click', function () {
 rteApplyCmd(editor, cmd, color);
 rteClosePop();
 });
 grid.appendChild(cell);
 });
 pop.appendChild(grid);
 RTE_POP = pop;
 rtePlacePop(pop, btn);
 pop.offsetHeight; /* R243（用户 09-22 23:18）：条11 强制回流触发过渡 */
 pop.style.opacity = ''; /* R243（用户 09-22 23:18）：条11 淡入 */
 pop.style.transform = ''; /* R243（用户 09-22 23:18）：条11 归位 */
 });

 /* ---------- 表格全套：插入选择器 / 操作条 7 键 / 合并拆分 / 行列增删 / 列宽拖拽 ---------- */
 /* 网格映射：把含 colspan/rowspan 的表展开成 grid[r][c]=td，所有行列运算统一走它 */
 function rteTblGrid(table) {
 /* 把含 colspan/rowspan 的表展开成 grid[r][c]=td，所有行列运算统一走它 */
 var rows = table.rows, grid = [];
 var maxC = 0;
 for (var r = 0; r < rows.length; r++) {
 var idx = 0;
 for (var c = 0; c < rows[r].cells.length; c++) {
 var td = rows[r].cells[c], cs2 = td.colSpan || 1, rs2 = td.rowSpan || 1;
 while (idx < maxC && grid[r] && grid[r][idx]) idx++;
 for (var rr = r; rr < r + rs2; rr++) {
 if (!grid[rr]) grid[rr] = [];
 for (var cc = idx; cc < idx + cs2; cc++) grid[rr][cc] = td;
 }
 idx += cs2;
 }
 maxC = Math.max(maxC, (grid[r] || []).length); /* 修复：keys 取的是最大索引会少 1，length 才是列数 */
 }
 return { grid: grid, rows: rows.length, cols: Math.max(maxC, 0), table: table };
 }
 function rteTblAt(editor) { // 光标所在 td / 所在 table
 var sel = window.getSelection();
 if (!sel || !sel.rangeCount) return null;
 var node = sel.getRangeAt(0).startContainer;
 var el = node.nodeType === 1 ? node : node.parentNode;
 var td = el && el.closest ? el.closest('td,th') : null;
 if (td && editor.contains(td)) {
 var table = td.closest('table');
 if (table && editor.contains(table)) return { td: td, table: table };
 }
 return null;
 }

 /* 插入选择器：6×6 hover 网格 + 自定义行列输入（R209 用户 09-19 00:30：需求→实现） */
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('.rte-table-btn') : null;
 if (!btn) return;
 e.preventDefault();
 rteClosePop();
 var editor = document.getElementById(btn.getAttribute('data-editor'));
 if (!editor) return;
 var pop = document.createElement('div');
 pop.className = 'rte-pop';
 pop.setAttribute('data-for', 'tblgrid:' + btn.getAttribute('data-editor'));
 var grid = document.createElement('div');
 grid.className = 'tbl-grid-pop';
 var tip = document.createElement('div');
 tip.className = 'tbl-grid-tip'; tip.textContent = '1 × 1';
 for (var r = 1; r <= 6; r++) for (var c = 1; c <= 6; c++) {
 (function (r, c) {
 var cell = document.createElement('div');
 cell.className = 'tbl-grid-cell';
 cell.addEventListener('mouseenter', function () {
 Array.prototype.forEach.call(grid.children, function (el) {
 var er = +el.getAttribute('data-r'), ec = +el.getAttribute('data-c');
 el.classList.toggle('hl', er <= r && ec <= c);
 });
 tip.textContent = r + ' 行 × ' + c + ' 列';
 });
 cell.addEventListener('click', function () {
 var html = '<table><tbody>';
 for (var i = 0; i < r; i++) { html += '<tr>'; for (var j = 0; j < c; j++) html += '<td><br></td>'; html += '</tr>'; }
 html += '</tbody></table><p><br></p>';
 rteApplyCmd(editor, 'insertHTML', html);
 rteClosePop();
 });
 cell.setAttribute('data-r', r); cell.setAttribute('data-c', c);
 grid.appendChild(cell);
 })(r, c);
 }
 pop.appendChild(grid); pop.appendChild(tip);
 // R209（用户 09-19 00:30）：自定义行列输入
 var customRow = document.createElement('div');
 customRow.className = 'tbl-custom-row';
 var rowLabel = document.createElement('span');
 rowLabel.textContent = '行';
 var rowInp = document.createElement('input');
 rowInp.type = 'number'; rowInp.min = '1'; rowInp.max = '50'; rowInp.value = '1'; /* R229（用户 09-21 19:51）：行列默认 1×1（原 3） */
 rowInp.className = 'tbl-custom-input';
 rowInp.setAttribute('aria-label', '行数');
 var colLabel = document.createElement('span');
 colLabel.textContent = '列';
 var colInp = document.createElement('input');
 colInp.type = 'number'; colInp.min = '1'; colInp.max = '50'; colInp.value = '1'; /* R229：同上 */
 colInp.className = 'tbl-custom-input';
 colInp.setAttribute('aria-label', '列数');
 var okBtn = document.createElement('button');
 okBtn.type = 'button'; okBtn.className = 'tbl-custom-btn';
 okBtn.textContent = '确定';
 okBtn.addEventListener('click', function () {
 var rows = parseInt(rowInp.value, 10) || 0;
 var cols = parseInt(colInp.value, 10) || 0;
 if (rows < 1 || rows > 50 || cols < 1 || cols > 50) {
 toast('行列数 1 到 50', 'error');
 return;
 }
 var html = '<table><tbody>';
 for (var i = 0; i < rows; i++) { html += '<tr>'; for (var j = 0; j < cols; j++) html += '<td><br></td>'; html += '</tr>'; }
 html += '</tbody></table><p><br></p>';
 rteApplyCmd(editor, 'insertHTML', html);
 rteClosePop();
 });
 customRow.appendChild(rowLabel); customRow.appendChild(rowInp);
 customRow.appendChild(colLabel); customRow.appendChild(colInp);
 customRow.appendChild(okBtn);
 pop.appendChild(customRow);
 RTE_POP = pop;
 rtePlacePop(pop, btn);
 });

 /* 操作条：光标进表即浮现，7 键 = 加行/删行/加列/删列/合并/拆分/删表（用户 23:46 拍板） */
 var TBL_OPBAR = null;
 function rteCloseOpbar() { if (TBL_OPBAR) { TBL_OPBAR.remove(); TBL_OPBAR = null; } }
 function rteShowOpbar(editor, table) {
 rteCloseOpbar();
 var bar = document.createElement('div');
 bar.className = 'tbl-opbar';
 var ops = [
 ['加行', rteTblAddRow], ['删行', rteTblDelRow], ['加列', rteTblAddCol], ['删列', rteTblDelCol],
 ['合并', rteTblMerge], ['拆分', rteTblSplit], ['删表', rteTblDelTable, 'tbl-op-danger']
 ];
 ops.forEach(function (op) {
 var b = document.createElement('button');
 b.type = 'button'; b.textContent = op[0];
 if (op[2]) b.className = op[2];
 b.addEventListener('mousedown', function (ev) { ev.preventDefault(); }); // 保住编辑区选区/光标
 b.addEventListener('click', function () { op[1](editor); });
 bar.appendChild(b);
 });
 document.body.appendChild(bar);
 var rect = table.getBoundingClientRect();
 var top = rect.top - bar.offsetHeight - 6;
 if (top < 8) top = Math.min(rect.bottom + 6, window.innerHeight - bar.offsetHeight - 8);
 var left = Math.max(8, Math.min(rect.left, window.innerWidth - bar.offsetWidth - 8));
 bar.style.top = top + 'px'; bar.style.left = left + 'px';
 TBL_OPBAR = bar;
 }
 /* 选区在编辑器表格内变化时：定位操作条 + 跨格选中给高亮 */
 function rteTblSelectionChange() {
 var openEditors = document.querySelectorAll('.rte-editor');
 var found = null;
 for (var i = 0; i < openEditors.length; i++) {
 var at = rteTblAt(openEditors[i]);
 if (at) { found = { editor: openEditors[i], at: at }; break; }
 }
 document.querySelectorAll('.tbl-cell-sel').forEach(function (el) { el.classList.remove('tbl-cell-sel'); });
 if (!found) { rteCloseOpbar(); return; }
 rteShowOpbar(found.editor, found.at.table);
 // 跨格选中（合并预览）：同一表内被选区覆盖的 td 高亮
 var sel = window.getSelection();
 if (sel && sel.rangeCount && !sel.isCollapsed) {
 var range = sel.getRangeAt(0);
 var tds = found.at.table.querySelectorAll('td,th');
 Array.prototype.forEach.call(tds, function (td) {
 try { if (range.intersectsNode(td)) td.classList.add('tbl-cell-sel'); } catch (e) { if (window.__silent) window.__silent(e); }
 });
 }
 }
 document.addEventListener('selectionchange', rteTblSelectionChange);
 window.addEventListener('scroll', function () { rteCloseOpbar(); }, true);
 document.addEventListener('click', function (e) {
 if (TBL_OPBAR && !TBL_OPBAR.contains(e.target) && !e.target.closest('.rte-editor')) rteCloseOpbar();
 });

 /* —— 行列运算（全部基于 grid 映射，处理 colspan/rowspan 基础正确性） —— */
 function rteTblAddRow(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var g = rteTblGrid(at.table); var td = at.td;
 // 光标格起始行
 var r0 = 0; outer: for (var r = 0; r < g.rows; r++) { if (g.grid[r] && g.grid[r].indexOf(td) !== -1) { r0 = r; break outer; } }
 var newRow = at.table.insertRow(r0 + 1);
 for (var c = 0; c < g.cols; c++) {
 var above = g.grid[r0] ? g.grid[r0][c] : null; // 参考行格
 // 若该列被更上方行的 rowspan 跨入新行位置，跳过（由原格继续覆盖）
 var covered = false;
 if (g.grid[r0 + 1] && g.grid[r0 + 1][c] && g.grid[r0 + 1][c] !== undefined) {
 var cov = g.grid[r0 + 1][c];
 var covRow = -1;
 for (var rr = 0; rr <= r0; rr++) if (g.grid[rr] && g.grid[rr][c] === cov) { covRow = rr; break; }
 if (covRow !== -1 && covRow !== r0 + 1) covered = true;
 }
 if (covered) continue;
 var nc = newRow.insertCell(-1);
 nc.colSpan = above && above.colSpan > 1 ? above.colSpan : 1;
 nc.innerHTML = '<br>';
 }
 }
 function rteTblDelRow(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var g = rteTblGrid(at.table); var td = at.td;
 var r0 = 0; outer: for (var r = 0; r < g.rows; r++) { if (g.grid[r] && g.grid[r].indexOf(td) !== -1) { r0 = r; break outer; } }
 // 本行涉及的 unique 单元格：起始行<r0 的（跨入）rowspan--；起始行==r0 的整格删除
 var seen = {};
 for (var c = 0; c < g.cols; c++) {
 var cell = g.grid[r0] ? g.grid[r0][c] : null;
 if (!cell || seen[cell._rteId]) continue;
 var id = cell._rteId || (cell._rteId = 'c' + Math.random());
 seen[id] = 1;
 var startRow = -1;
 for (var rr = 0; rr < r0; rr++) { if (g.grid[rr] && g.grid[rr][c] === cell) { startRow = rr; break; } }
 if (startRow !== -1 && startRow < r0) {
 if ((cell.rowSpan || 1) > 1) cell.rowSpan = (cell.rowSpan || 1) - 1; else cell.parentNode.removeChild(cell);
 } else if (startRow === -1 || startRow === r0) {
 // 起始行即本行（含跨多行）：整格删除
 cell.parentNode && cell.parentNode.removeChild(cell);
 }
 }
 // 移除可能残留的空行
 for (var i = at.table.rows.length - 1; i >= 0; i--) {
 if (!at.table.rows[i].cells.length) at.table.deleteRow(i);
 }
 if (!at.table.rows.length) { at.table.parentNode && at.table.parentNode.removeChild(at.table); rteCloseOpbar(); }
 }
 function rteTblAddCol(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var g = rteTblGrid(at.table); var td = at.td;
 var c0 = 0;
 for (var r = 0; r < g.rows; r++) if (g.grid[r] && g.grid[r].indexOf(td) !== -1) { c0 = g.grid[r].indexOf(td); break; }
 var newC = c0 + (td.colSpan || 1); // 新列插在光标格右侧
 for (var r2 = 0; r2 < g.rows; r2++) {
 var row = at.table.rows[r2]; if (!row) continue;
 var cover = g.grid[r2] ? g.grid[r2][newC] : null; // 该行 newC 位置的格
 if (cover) {
 // cover 在该行的起始列（第一次出现的 index）
 var startC = -1;
 for (var k = 0; k < newC; k++) if (g.grid[r2][k] === cover) { startC = k; break; }
 if (startC !== -1 && startC < newC && (cover.colSpan || 1) > 1) {
 cover.colSpan = (cover.colSpan || 1) + 1; // 横向合并格覆盖到新列 → 直接扩
 continue;
 }
 // cover 起始于 newC（普通格）→ 在它前面插入空格
 var insertIdx = Array.prototype.indexOf.call(row.cells, cover);
 var nc = insertIdx >= 0 ? row.insertCell(insertIdx) : row.insertCell(-1);
 nc.innerHTML = '<br>';
 } else {
 // 该行 newC 无格（被上方 rowspan 跨入的合并格竖向覆盖或行尾）→ 行尾补空格
 var nc2 = row.insertCell(-1);
 nc2.innerHTML = '<br>';
 }
 }
 }
 function rteTblDelCol(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var g = rteTblGrid(at.table); var td = at.td;
 var c0 = 0;
 for (var r = 0; r < g.rows; r++) if (g.grid[r] && g.grid[r].indexOf(td) !== -1) { c0 = g.grid[r].indexOf(td); break; }
 var seen = {};
 for (var r2 = 0; r2 < g.rows; r2++) {
 var cell = g.grid[r2] ? g.grid[r2][c0] : null;
 if (!cell) continue;
 var id = cell._rteId || (cell._rteId = 'c' + Math.random());
 if (seen[id]) continue;
 seen[id] = 1;
 if ((cell.colSpan || 1) > 1) cell.colSpan = (cell.colSpan || 1) - 1;
 else cell.parentNode && cell.parentNode.removeChild(cell);
 }
 if (!at.table.rows.length || !at.table.rows[0].cells.length) { at.table.parentNode && at.table.parentNode.removeChild(at.table); rteCloseOpbar(); }
 }
 /* 合并：选区覆盖的矩形区域并一格（仅无合并基础上精确；文字按行拼接保留） */
 function rteTblMerge(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var sel = window.getSelection();
 if (!sel || !sel.rangeCount) return;
 // 锚点格/焦点格 = 拖选对角（支持反向拖），矩形 = 两格在 grid 上的坐标范围
 function cellOf(node) {
 var el = node && (node.nodeType === 1 ? node : node.parentNode);
 var td = el && el.closest ? el.closest('td,th') : null;
 return (td && at.table.contains(td)) ? td : null;
 }
 var aTd = cellOf(sel.anchorNode), fTd = cellOf(sel.focusNode);
 if (!aTd || !fTd) { toast('请先选中单元格', 'info'); return; }
 var g = rteTblGrid(at.table);
 function posOf(td) {
 for (var r = 0; r < g.rows; r++) if (g.grid[r]) {
 var ci = g.grid[r].indexOf(td);
 if (ci !== -1) return { r: r, c: ci };
 }
 return null;
 }
 var pa = posOf(aTd), pf = posOf(fTd);
 if (!pa || !pf) return;
 var rmin = Math.min(pa.r, pf.r), rmax = Math.max(pa.r, pf.r);
 var cmin = Math.min(pa.c, pf.c), cmax = Math.max(pa.c, pf.c);
 // 收集矩形内全部格；若某格自身跨度越出矩形，扩边到完全包含（防半格合并破表）
 var picked = [], guard = 0, changed = true;
 while (changed && guard++ < 4) {
 changed = false; picked = [];
 for (var r = rmin; r <= rmax; r++) for (var c = cmin; c <= cmax; c++) {
 var td = g.grid[r] ? g.grid[r][c] : null;
 if (!td || picked.indexOf(td) !== -1) continue;
 picked.push(td);
 var span = { r0: 1e9, r1: -1, c0: 1e9, c1: -1 };
 for (var rr = 0; rr < g.rows; rr++) if (g.grid[rr]) {
 var cc = g.grid[rr].indexOf(td);
 if (cc !== -1) { span.r0 = Math.min(span.r0, rr); span.r1 = Math.max(span.r1, rr); span.c0 = Math.min(span.c0, cc); span.c1 = Math.max(span.c1, cc); }
 }
 if (span.r0 < rmin) { rmin = span.r0; changed = true; }
 if (span.r1 > rmax) { rmax = span.r1; changed = true; }
 if (span.c0 < cmin) { cmin = span.c0; changed = true; }
 if (span.c1 > cmax) { cmax = span.c1; changed = true; }
 }
 }
 if (picked.length < 2) { toast('请先选中单元格', 'info'); return; }
 // 内容按行拼接，全并进矩形左上格
 var first = g.grid[rmin][cmin];
 var parts = [];
 for (var r2 = rmin; r2 <= rmax; r2++) {
 var line = [], seenRow = [];
 for (var c2 = cmin; c2 <= cmax; c2++) {
 var t2 = g.grid[r2] ? g.grid[r2][c2] : null;
 if (!t2 || seenRow.indexOf(t2) !== -1) continue;
 seenRow.push(t2);
 var txt = t2.innerHTML.replace(/<br\s*\/?>(\s*<br\s*\/?>)*/g, '').trim();
 if (txt) line.push(txt);
 }
 if (line.length) parts.push(line.join(' '));
 }
 first.innerHTML = parts.join('<br>') || '<br>';
 first.colSpan = cmax - cmin + 1; first.rowSpan = rmax - rmin + 1;
 picked.forEach(function (td) { if (td !== first && td.parentNode) td.parentNode.removeChild(td); });
 sel.removeAllRanges();
 var nr = document.createRange(); nr.selectNodeContents(first); nr.collapse(true);
 sel.addRange(nr);
 }
 /* 拆分：光标所在格 colspan/rowspan 还原成独立空格，原内容留在第一格 */
 function rteTblSplit(editor) {
 var at = rteTblAt(editor); if (!at) return;
 var td = at.td, cs = td.colSpan || 1, rs = td.rowSpan || 1;
 if (cs === 1 && rs === 1) { toast('该单元格未合并', 'info'); return; }
 var g = rteTblGrid(at.table);
 var r0 = 0, c0 = 0;
 outer2: for (var r = 0; r < g.rows; r++) { if (g.grid[r]) { var ci = g.grid[r].indexOf(td); if (ci !== -1) { r0 = r; c0 = ci; break outer2; } } }
 td.colSpan = 1; td.rowSpan = 1;
 for (var rr = 0; rr < rs; rr++) for (var cc = 0; cc < cs; cc++) {
 if (rr === 0 && cc === 0) continue;
 var row = at.table.rows[r0 + rr] || at.table.rows[at.table.rows.length - 1];
 if (!row) continue;
 var refTd = g.grid[r0 + rr] ? g.grid[r0 + rr][c0 + cs] : null;
 var insertIdx = refTd ? Array.prototype.indexOf.call(row.cells, refTd) : -1;
 var nc = insertIdx >= 0 ? row.insertCell(insertIdx) : row.insertCell(-1);
 nc.innerHTML = '<br>';
 }
 // 修正可能缺行的极端情况
 while (at.table.rows.length < g.rows + rs - 1) at.table.insertRow(-1);
 }
 function rteTblDelTable(editor) {
 var at = rteTblAt(editor); if (!at) return;
 /* R231 条27（老板修正）：原生 confirm 换全站统一确认弹窗；正文只写【确定删除整个表格？】，不写撤销提示 */
 showConfirm('删除表格', '表格内容和数据会一起删除', function (closeConfirm) {
 closeConfirm();
 at.table.parentNode && at.table.parentNode.removeChild(at.table);
 rteCloseOpbar();
 });
 }

 /* 列宽拖拽：td 右边缘 6px 热区，拖动落 width 到该列全部格 */
 (function () {
 var resizing = null;
 document.addEventListener('mousemove', function (e) {
 if (resizing) {
 var w = Math.max(40, e.clientX - resizing.startX + resizing.startW);
 resizing.tds.forEach(function (td) { td.style.width = w + 'px'; });
 e.preventDefault();
 return;
 }
 var el = e.target;
 if (el && el.closest && (el.tagName === 'TD' || el.tagName === 'TH') && el.closest('.rte-editor')) {
 var rect = el.getBoundingClientRect();
 if (rect.width && e.clientX > rect.right - 6 && e.clientX < rect.right + 4) el.style.cursor = 'col-resize';
 else el.style.cursor = '';
 }
 });
 document.addEventListener('mousedown', function (e) {
 var el = e.target;
 if (!el || !el.closest || !el.closest('.rte-editor') || (el.tagName !== 'TD' && el.tagName !== 'TH')) return;
 var rect = el.getBoundingClientRect();
 if (!(rect.width && e.clientX > rect.right - 6 && e.clientX < rect.right + 4)) return;
 var table = el.closest('table');
 var g = rteTblGrid(table);
 var c0 = 0, found = false;
 for (var r = 0; r < g.rows && !found; r++) { if (g.grid[r]) { var ci = g.grid[r].indexOf(el); if (ci !== -1) { c0 = ci; found = true; } } }
 if (!found) return;
 var tds = [];
 for (var r2 = 0; r2 < g.rows; r2++) { var t = g.grid[r2] ? g.grid[r2][c0] : null; if (t && tds.indexOf(t) === -1) tds.push(t); }
 resizing = { tds: tds, startX: e.clientX, startW: rect.width };
 table.classList.add('rte-col-resizing');
 e.preventDefault();
 });
 document.addEventListener('mouseup', function () {
 if (resizing) {
 resizing.tds[0] && resizing.tds[0].closest('table').classList.remove('rte-col-resizing');
 resizing = null;
 }
 });
 })();
 /* 点击浮层外收起（颜色面板/表格选择器共用） */
 document.addEventListener('mousedown', function (e) {
 if (RTE_POP && !RTE_POP.contains(e.target) && !e.target.closest('.rte-color-btn') && !e.target.closest('.rte-table-btn') && !e.target.closest('.rte-emoji-btn')) rteClosePop();
 }, true);

 /* ---------- R194 第二批（用户 00:37 拍板）：表情面板 6 类×60 + 引用块 + 复选框 + 撤销重做 + 字数统计 + 粘贴清理 ---------- */
 /* 表情库：6 类各 60 个（笑脸/手势/动物自然/食物/活动物品/符号庆祝） */
 var RTE_EMOJIS = {
 '笑脸': ['😀','😁','😂','🤣','😃','😄','😅','😆','😉','😊','😋','😎','😍','😘','😗','😙','😚','🙂','🤗','🤔','🤨','😐','😑','😶','🙄','😏','😣','😥','😮','😯','😪','😫','🥱','😴','😌','😛','😜','😝','🤤','😒','😓','😔','🙃','🤑','🤡','🤥','🤭','🤫','🤮','🥵','🥶','🥴','😵','🤯','🥳','🥺','😢','😭','😤','😠'],
 '手势': ['👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💪','🤳','🫱','🫲','🫳','🫴','🫰','👀','👁','👂','👃','👅','👤','👥','👶','🧒','👦','👧','🧑','👱','👨','🧔','👩','🧓','👴','👵','💃','🕺','👯','🫂'],
 '动物自然': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🙈','🙉','🙊','🐒','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌','🐞','🐜','🦗','🦂','🐢','🐍','🦎','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐘','🦒','🦘','🦏','🦛','🐫','🦙','🦥','🦦'],
 '食物': ['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒','🌶️','🌽','🥕','🧄','🧅','🥔','🍠','🥐','🍞','🥖','🥨','🧀','🥚','🍳','🧈','🥞','🧇','🥓','🥩','🍗','🍖','🌭','🍔','🍟','🍕','🥪','🌮','🌯','🥙','🧆','🍜','🍝','🍣','🍱','🍛','🍙','🍚'],
 '活动物品': ['⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🏓','🏸','🏒','🏑','🥍','🏏','🥊','🥋','🎽','⛳','⛸️','🎣','🤿','🎿','🛷','🥌','🎯','🪀','🪁','🎮','🕹️','🎲','🧩','🧸','🪆','🖼️','🎨','🧵','🪡','🧶','🎫','🏆','🥇','🥈','🥉','🏅','🎖️','🎬','🎤','🎧','🎼','🎹','🥁','🎷','🎺','🎸','🎻','📱','💻','⌨️'],
 '符号庆祝': ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','✨','⭐','🌟','💫','⚡️','🔥','💥','💯','🎉','🎊','🎈','🎁','🥂','🍻','🍾','🎂','🍰','🧁','👑','🔔','🎵','🎶','💤','💬','💭','🗯️','♠️','♥️','♦️','♣️','🔶','🔷','🔹','🔺','🔻','⭕','❌','❗','❓','✅','🚀'],
 };
 /* 新增浮层类按钮：mousedown 阻止抢焦点，保住编辑器选区（与既有 data-cmd 按钮同口径） */
 document.addEventListener('mousedown', function (e) {
 if (e.target.closest && e.target.closest('.rte-emoji-btn,.rte-quote-btn,.rte-check-btn')) e.preventDefault();
 }, true);

 /* 表情面板：点表情键弹出（复用 .rte-pop 白卡 + 分类 tab + 60 格网格；点击插入不收起，可连续插入） */
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('.rte-emoji-btn') : null;
 if (!btn) return;
 e.preventDefault();
 var editor = document.getElementById(btn.getAttribute('data-editor'));
 if (!editor) return;
 var forKey = btn.getAttribute('data-editor') + ':emoji';
 if (RTE_POP && RTE_POP.getAttribute('data-for') === forKey) { rteClosePop(); return; }
 rteClosePop();
 var cats = Object.keys(RTE_EMOJIS);
 var pop = document.createElement('div');
 pop.className = 'rte-pop emoji-pop';
 pop.setAttribute('data-for', forKey);
 pop.style.opacity = '0'; /* R243（用户 09-22 23:18）：条11 初始透明 */
 pop.style.transform = 'translateY(4px)'; /* R243（用户 09-22 23:18）：条11 初始下移 4px */
 var tabs = document.createElement('div');
 tabs.className = 'emoji-tabs';
 var grid = document.createElement('div');
 grid.className = 'emoji-pop-grid';
 var curCat = cats[0]; /* v417 条3：当前类跟踪（滑动切换用） */
 function renderCat(cat, animDir) {
 curCat = cat;
 grid.innerHTML = '';
 RTE_EMOJIS[cat].forEach(function (em) {
 var cell = document.createElement('div');
 cell.className = 'emoji-cell';
 cell.textContent = em;
 cell.title = em;
 cell.addEventListener('click', function () {
 rteApplyCmd(editor, 'insertHTML', em);
 rteClosePop();
 });
 grid.appendChild(cell);
 });
 /* v417 条3：滑动/翻页切类带方向滑入（0.18s 系统标准时长，与筛选面板同款手感） */
 if (animDir) { grid.classList.remove('emoji-slide-next', 'emoji-slide-prev'); void grid.offsetWidth; grid.classList.add(animDir > 0 ? 'emoji-slide-next' : 'emoji-slide-prev'); }
 }
 function switchTo(ni, animDir) {
 if (ni < 0 || ni >= cats.length || cats[ni] === curCat) return;
 tabs.querySelectorAll('.emoji-tab').forEach(function (t, i) { t.classList.toggle('active', i === ni); });
 renderCat(cats[ni], animDir);
 }
 cats.forEach(function (cat, i) {
 var tab = document.createElement('button');
 tab.type = 'button';
 tab.className = 'emoji-tab' + (i === 0 ? ' active' : '');
 tab.textContent = cat;
 tab.addEventListener('click', function () {
 switchTo(i, i > cats.indexOf(curCat) ? 1 : -1); /* v417 条3：点页签同款方向动画（双向统一） */
 });
 tabs.appendChild(tab);
 });
 renderCat(cats[0]);
 pop.appendChild(tabs);
 pop.appendChild(grid);
 /* v417 条3：表情面板左右滑动切类——接系统滑动标准 __bindSwipeSwitch（与灯箱/滑切同源）：
 横滑 48px/1.5 倍竖向阈值切上/下一类；拖动中 grid 跟手位移（0.3 阻尼，松手复位）；
 到头不切换不弹提示；滑动落点误点表情由 __emojiJustSwiped 捕获拦截 */
 window.__bindSwipeSwitch(pop, function (dir) {
 var idx = cats.indexOf(curCat);
 var ni = idx + dir;
 if (ni < 0 || ni >= cats.length) return;
 window.__emojiJustSwiped = true;
 setTimeout(function () { window.__emojiJustSwiped = false; }, 400);
 switchTo(ni, dir);
 });
 pop.__swipeOnMove = function (dx) { try { grid.style.transform = dx ? 'translateX(' + Math.round(dx * 0.3) + 'px)' : ''; } catch (e0) { if (window.__silent) window.__silent(e0); } };
 pop.addEventListener('click', function (e) { if (window.__emojiJustSwiped) { e.preventDefault(); e.stopPropagation(); } }, true);
 RTE_POP = pop;
 rtePlacePop(pop, btn);
 pop.offsetHeight; /* R243（用户 09-22 23:18）：条11 强制回流触发过渡 */
 pop.style.opacity = ''; /* R243（用户 09-22 23:18）：条11 淡入 */
 pop.style.transform = ''; /* R243（用户 09-22 23:18）：条11 归位 */
 });

 /* 引用块：formatBlock 切换 blockquote/p（再点一次取消引用） */
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('.rte-quote-btn') : null;
 if (!btn) return;
 e.preventDefault();
 var editor = document.getElementById(btn.getAttribute('data-editor'));
 if (!editor) return;
 if (__rte.editor !== editor || !__rte.range) return; /* R217 条7：从未进入该编辑器 → 不 focus、不执行（光标不跳输入框） */
 rteFocusStay(editor); /* R240：preventScroll */
 if (__rte.editor === editor && __rte.range) { try { var ps = window.getSelection(); ps.removeAllRanges(); ps.addRange(__rte.range); } catch (err) { if (window.__silent) window.__silent(err); } }
 var sel = window.getSelection();
 var bq = null;
 if (sel && sel.rangeCount) {
 var n = sel.getRangeAt(0).startContainer;
 var el = n.nodeType === 1 ? n : n.parentNode;
 bq = el && el.closest ? el.closest('blockquote') : null;
 if (bq && !editor.contains(bq)) bq = null;
 }
 document.execCommand('formatBlock', false, bq ? 'p' : 'blockquote');
 try { __rte.editor = editor; __rte.range = window.getSelection().getRangeAt(0).cloneRange(); } catch (err) { if (window.__silent) window.__silent(err); }
 rteFocusStay(editor); /* R240：preventScroll */
 });

 /* R215 条4（老板 09-21）：复选框改为真 <input type=checkbox>——此前插入 '☐ ' 纯字符，
 又小又点不了；真 input 与文字同高（CSS 1em）、可点击勾选，前台 sanitizeHTML 已放行 INPUT */
 document.addEventListener('click', function (e) {
 var btn = e.target.closest ? e.target.closest('.rte-check-btn') : null;
 if (!btn) return;
 e.preventDefault();
 var editor = document.getElementById(btn.getAttribute('data-editor'));
 if (!editor) return;
 rteApplyCmd(editor, 'insertHTML', '<input type="checkbox" class="rte-check">');
 });

 /* 字数统计：四处编辑器下方计数条，MutationObserver 驱动（输入/工具栏改动都刷新） */
 // R209（用户 09-19 00:50）：根因→setAnnouncement 编辑器被隐藏但其计数器未同步隐藏，成孤儿浮在设置页；
 // 修法→rteCountUpdate 里判断编辑器不可见则同步隐藏计数器，可见则恢复显示
 function rteCountUpdate(ed) {
 var c = document.querySelector('.rte-count[data-for="' + ed.id + '"]');
 if (!c) return;
 if (ed.style.display === 'none' || (ed.offsetParent === null && getComputedStyle(ed).display === 'none')) {
 c.style.display = 'none';
 return;
 }
 c.style.display = '';
 c.textContent = '已输入 ' + ed.textContent.replace(/\s/g, '').length + ' 字';
 }
 document.querySelectorAll('.rte-editor').forEach(function (ed) {
 rteCountUpdate(ed);
 new MutationObserver(function () { rteCountUpdate(ed); }).observe(ed, { childList: true, subtree: true, characterData: true });
 });

 /* 粘贴自动清理：编辑器内粘贴一律只留纯文字（用户拍板【什么都不留直接清除格式】） */
 document.addEventListener('paste', function (e) {
 var t = e.target;
 if (!t || !t.closest || !t.closest('.rte-editor')) return;
 e.preventDefault();
 var text = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
 if (text) document.execCommand('insertText', false, text);
 });

 // 更新工具栏按钮激活状态
 function updateRteActive() {
 /* v475：按当前焦点编辑器找它的工具条（原来写死 #detailRteToolbar，克隆出来的按钮没有激活态） */
 var _ae = (window.__rte && window.__rte.editor) || rteEditor;
 var _aid = (_ae && _ae.id) || 'fDetail';
 document.querySelectorAll('.rte-toolbar[data-editor="' + _aid + '"] .rte-btn[data-cmd]').forEach(function (btn) {
 var cmd = btn.dataset.cmd;
 try {
 if (document.queryCommandState(cmd)) {
 btn.classList.add('active');
 } else {
 btn.classList.remove('active');
 }
 } catch (e) { if (window.__silent) window.__silent(e); }
 });
 /* v783（老板第 5-② 条点名"编辑器"）：光标落进加粗/斜体等格式里时，对应按键会亮；
   工具条收起态是横向可滚的，亮的那个若在可视区外，就把它滚进来看得见
   （统一走 window.__scrollIntoCenter：工具条不溢出时一动不动）。 */
 try {
  var _tb = document.querySelector('.rte-toolbar[data-editor="' + _aid + '"]');
  var _on = _tb ? _tb.querySelector('.rte-btn.active') : null;
  if (_on && window.__scrollIntoCenter) window.__scrollIntoCenter(_on);
 } catch (eT) { if (window.__silent) window.__silent(eT); }
}
rteEditor.addEventListener('keyup', updateRteActive);
rteEditor.addEventListener('mouseup', updateRteActive);

 // 插入超链接（一个弹窗两个输入框）
 document.getElementById('detailRteLink').addEventListener('click', function () {
 showLinkDialog('', '', function (url, text) {
 var html = '<a href="' + url.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer"><u>' + text + '</u></a>'; /* R240（老板 09-22）：链接默认带下划线改为<u>标记驱动（前台 sanitizeHTML 放行 U 标签）——原先下划线由 CSS 画死，下划线按键加/删<u>看不出变化；改标记后默认带下划线、按键可加可删 */
 rteInsert(__rte.editor, html);
 toast('超链接已插入', 'success');
 });
 });

 // 格式刷
 var detailBrushStyle = null;
 document.getElementById('detailFormatBrush').addEventListener('mousedown', function (e) { e.preventDefault(); });
 document.getElementById('detailFormatBrush').addEventListener('click', function () {
 var brushBtn = this;
 if (!detailBrushStyle) {
 var sel = window.getSelection();
 if (sel.rangeCount > 0 && !sel.isCollapsed) {
 detailBrushStyle = rteReadBrushStyle();
 brushBtn.classList.add('active');
 toast('格式已复制', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 } else {
 var sel2 = window.getSelection();
 if (sel2.rangeCount > 0 && !sel2.isCollapsed) {
 rteApplyBrushStyle(detailBrushStyle);
 rteFocusStay(rteEditor); /* R240：preventScroll */
 toast('格式已应用', 'success');
 } else {
 toast('请先选中内容', 'error');
 }
 detailBrushStyle = null;
 brushBtn.classList.remove('active');
 }
 });

/* ---------- v385 条11：编辑资源・专属咨询客服行（UI 全套搬运设置信息行：绿键+三角+二维码上传/网络图/跳转链接/保存/收起） ---------- */
(function () {
 var item = document.getElementById('edContactItem');
 if (!item) return;
 var fold = document.getElementById('edContactFold');
 var col = document.getElementById('edContactCollapse');
 var add = document.getElementById('edContactQrAdd');
 var fi = document.getElementById('edContactQrFile');
 var del = document.getElementById('edContactQrDel');
 var net = document.getElementById('edContactNet');
 var panel = document.getElementById('edContactPanel');
 /* v8xx（老板：专属客服「自定义弹窗」开关）：关着的时候这 4 项一起禁用 + 面板置灰，但**一个字都不清**——
    "关掉再开，之前填的还在"是老板明确要的。所以这里只切 disabled / .is-off，从不碰 .value。
    为什么 4 项全禁（不是只禁名称/副标题/按键文字）：老板口头口径是"关闭的话就是默认用的系统专属客服链接"，
    关 = 完全用系统。若链接/二维码还能改却又不生效，用户会以为改了前台就变，那才是真的坑。
    存量资源靠迁移回填 contact_custom=1，所以这个"全禁"不会让任何一条老资源变成不可编辑。 */
 var lockList = [
  document.getElementById('edContactTitle'),
  document.getElementById('edContactSub'),
  document.getElementById('edContactBtnText'),
  document.getElementById('fContactUrl'),
  net
 ];
 function __edContactLock() {
  var on = !!(fContactCustom && fContactCustom.checked);
  if (panel) panel.classList.toggle('is-off', !on);
  lockList.forEach(function (el) {
   if (!el) return;
   el.disabled = !on;
   if (on) el.removeAttribute('aria-disabled'); else el.setAttribute('aria-disabled', 'true');
  });
  /* 二维码那两个不是 input：+ 和 × 用 pointer-events（见 admin.css 的 #edContactPanel.is-off 规则），
     但键盘 Tab 还能停在 + 上（它是 div，本来不可聚焦），所以这里只同步 aria。 */
  if (add) add.setAttribute('aria-disabled', on ? 'false' : 'true');
  if (del) del.setAttribute('aria-disabled', on ? 'false' : 'true');
 }
 window.__edContactLock = __edContactLock;
 function __edContactRefresh() {
 var qr = (document.getElementById('fContactQr').value || '').trim();
 var img = document.getElementById('edContactQrImg');
 var d = document.getElementById('edContactQrDel');
 var a = document.getElementById('edContactQrAdd');
 if (qr) { img.src = qr; img.style.display = ''; } else { img.removeAttribute('src'); img.style.display = 'none'; }
 if (d) d.style.display = qr ? '' : 'none';
 if (a) a.style.display = qr ? 'none' : '';
 }
 window.__edContactRefresh = __edContactRefresh;
 /* v647：复位成【收起】——每次打开编辑窗（新增/编辑、点×后重开、点关闭后重开）都从干净态开始。
    只复位展开态和镜像输入框，不动 fContactQr（那是数据，由 fillProductForm 按 p 回填）。 */
 function __edContactReset() {
  item.classList.remove('open');
  if (fold) fold.setAttribute('aria-expanded', 'false');
  if (net) net.value = (document.getElementById('fContactQr').value || '').trim();
 }
 window.__edContactReset = __edContactReset;
 var toggle = function () {
 var willOpen = !item.classList.contains('open');
 item.classList.toggle('open', willOpen);
 fold.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
 if (willOpen) {
 __edContactRefresh();
 /* v8xx：每次展开都按当前开关状态同步一次可用性——面板收起期间开关是看不到的，
    万一被脚本/草稿改过，这里兜回来，不会出现"置灰着但输入框能打字"。 */
 __edContactLock();
 if (document.activeElement !== net) net.value = (document.getElementById('fContactQr').value || '').trim();
 }
 if (window.__haptic) window.__haptic();
 };
 if (fold) fold.addEventListener('click', toggle);
 /* v8xx：开关本身 —— 只切可用/置灰，不清值；面板没展开时也生效（状态一直跟着数据走） */
 if (fContactCustom) fContactCustom.addEventListener('change', function () {
  __edContactLock();
  if (window.__haptic) window.__haptic();
 });
 /* v450（老板拍板）：去掉【保存】键——【收起】=保存并收起（一键完成） */
 if (add && fi) {
 add.addEventListener('click', function () {
  if (panel && panel.classList.contains('is-off')) return; /* v8xx：开关关着 = 用系统的，别让他传上来一张不生效的图 */
  fi.click();
 });
 fi.addEventListener('change', function () {
 if (panel && panel.classList.contains('is-off')) { this.value = ''; return; }
 var f = this.files && this.files[0]; this.value = '';
 if (!f) return;
 toast('正在上传二维码', 'info');
 uploadToBucket(f, function (url) {
 if (!url) return;
 document.getElementById('fContactQr').value = url;
 __edContactRefresh();
 toast('二维码已生成', 'info');
 if (window.__haptic) window.__haptic();
 });
 });
 }
 if (del) del.addEventListener('click', function () {
 if (panel && panel.classList.contains('is-off')) return; /* v8xx：同上 */
 document.getElementById('fContactQr').value = '';
 __edContactRefresh();
 });
 if (net) net.addEventListener('change', function () {
 if (panel && panel.classList.contains('is-off')) return; /* v8xx：同上 */
 var v = (net.value || '').trim();
 if (v && !/^https?:\/\//i.test(v)) { toast('请填写完整网址', 'error'); return; }
 document.getElementById('fContactQr').value = v;
 __edContactRefresh();
 if (v) { toast('图片已生成', 'info'); if (window.__haptic) window.__haptic(); }
 });
 /* v537（老板）：编辑信息里的【收起】只负责收起，保存走弹窗下面的【保存修改】 */
 if (col) col.addEventListener('click', function () { toggle(); });
})();

/* ==================== v584：后台自制下拉的键盘可达 ====================
 可访问性树审计（dev/tests/ax.cjs）查出：所有 .cat-picker-display 都是【只挂 click 的 div】，
 鼠标能点、Tab 停不住、读屏不认（不进可访问性树）——WCAG 2.1.1 硬失败。
 这里补三件事，全部走【按下 Tab 时现场补属性】，不挂 MutationObserver：
 ① .cat-picker-display → role=button + tabindex=0；.cp-item → role=option + tabindex=0
 ② Enter / Space 等价于点击（Space 必须 preventDefault，否则面板跟着滚）
 ③ 面板内 ↑↓ 移焦点、Home/End 到两端
 为什么不用观察器：面板会被反复重建（每次筛选/翻页），观察器每次都跑；
 而 Tab 是低频操作，那时候扫一遍的成本可以忽略（后台节点量级百个）。 */
(function () {
 function ensurePickable() {
 /* v799（规范 §19.23c）：先把每个面板的 role 定下来，再去写触发键。
 顺序有意义——触发键的 aria-haspopup 必须等于【同一时刻】面板的 role，
 而下一轮触发键在本轮面板那一轮之前跑；不先定 role，兜底路径会读到"这个面板还没有 role"。
 （即时链路不依赖这里的先后：syncPickerAria 内部自己会调 __panelRole；这一句是让兜底轮也自洽。） */
 document.querySelectorAll('.cat-picker-panel').forEach(function (p0) {
 try { __panelRole(p0); } catch (eR) { if (window.__silent) window.__silent(eR); }
 });
 document.querySelectorAll('.cat-picker-display').forEach(function (d) {
 if (!d.hasAttribute('tabindex')) {
 d.setAttribute('tabindex', '0');
 d.setAttribute('role', 'button');
 }
 /* v797 A2：aria-haspopup / aria-expanded 都按【当前真实状态】重算（v799 起 haspopup 也每轮重算）。
 两条来源：① 开关链路上各处的 syncPickerAria 是即时同步（首选）；
 ② 这里这一轮是兜底——面板被筛选项重建、或哪条链路漏了 sync 时，按 Tab / 首屏 / DOM 变动都会补上。
 之所以两处都做：只靠 ① 漏一处就是「读屏说开着、其实已经关了」；只靠 ② 则展开后要等 200ms 节流才刷新。 */
 var pk = d.closest ? d.closest('.cat-picker, .select-picker') : null;
 if (pk) syncPickerAria(pk);
 else {
 /* v799（§19.23c）：找不到所属 picker 时，它并没有一块由它控制的面板，
 也就说不出"我要弹出什么"——所以不写 aria-haspopup（值与对象无从配对就不许乱写）。
 展开态仍给保守的 false：没有可开的面板，就是不可展开。 */
 if (d.hasAttribute('aria-haspopup')) d.removeAttribute('aria-haspopup');
 if (!d.hasAttribute('aria-expanded')) d.setAttribute('aria-expanded', 'false');
 }
 });
 /* v602（axe-core 查出来的）：.cp-item 一直是【孤儿 option】——
 role=option 必须挂在 listbox / group 里，否则读屏念【选项 1/24】但不知道是哪个列表。
 这里补齐容器语义，并处理两类例外：
，空面板（还没加载出分类）→ role=group，否则 listbox 没有 option 子项，属于结构错误
，行内含按钮的（规格行里有【复制码】按钮）→ 这一行改成 group，
 否则 option 里套 button 就是 nested-interactive（读屏会念成【按钮 按钮】）。
 子项 tabindex=-1：Tab 只停面板第一项，面板内用 ↑↓ 走（标准 listbox 行为，
 focus() 对 -1 依然有效，所以既有的方向键逻辑不用动）。 */
 document.querySelectorAll('.cat-picker-panel').forEach(function (p) {
 /* v799（§19.23c）：面板 role 由 __panelRole() 单点计算（syncPickerAria 与本轮兜底共用同一套判据）。
 两条口径原样保留：① 面板里有【搜索/清空】这类原生控件 → 不能当 listbox（listbox 只允许 option / group
 两种子角色，混进一个 button 就是 axe: children not allowed），退成 group，option 的父级允许是 group；
 ② 空面板（还没加载出分类）→ role=group，否则 listbox 没有 option 子项，属于结构错误。 */
 __panelRole(p);
 if (!p.hasAttribute('aria-label')) p.setAttribute('aria-label', '选择分类');
 });
 document.querySelectorAll('.cat-picker-panel .cp-children').forEach(function (g) {
 if (!g.hasAttribute('role')) g.setAttribute('role', 'group');
 });
 document.querySelectorAll('.cp-item').forEach(function (it) {
 var hasCtl = !!it.querySelector('button,a[href],input,select,textarea');
 var role = hasCtl ? 'group' : 'option';
 if (it.getAttribute('role') !== role) it.setAttribute('role', role);
 /* v798（规范 §19.133 第 5 条）：**Tab 只停面板第一项**，其余一律 tabindex=-1，面板内用 ↑↓ 走。
 原来按「一级行 0 / 二级行 -1」分：一级行有 5 个 tabindex=0，于是从触发键 Tab 进来要连停 5 站才出得去（QA 在 1366 / 390 都复现）。
 现在每个 `.cat-picker-panel` 只放一个 0，判据是「该面板里文档顺序上的第一个 .cp-item」。
 三条边界，都别越界 ---------------------------------------------------------
 ① 只管 `.cat-picker-panel` 里的项：面板外的 .cp-item（命令面板那种自带输入框 + ↑↓ 的列表）保持原口径，
   免得把它们的 Tab 可达一起收没了。
 ② 不把 -1 改回 0：下方 ↑↓ / Home / End 与 Enter 展开那两处都是
   `if (!hasAttribute('tabindex')) setAttribute('tabindex','0')` 再 focus()——属性已存在就不会被升回 0，
   而 focus() 对 tabindex=-1 依然有效（v584 的键盘导航逻辑完全不用动，见 .cp-item 方向键那段）。
 ③ 不碰点击、不碰关闭态：tabindex 只影响 Tab 序列 / focus()；面板收起时整体 visibility:hidden，里面什么都停不到。
 之所以每次都重算（而不是"没有属性才写"）：面板若没被重建、焦点又被方向键移到了别的项上，
 下次按 Tab 进来仍要回到"只有第一项可 Tab"这个不变式。 */
 var _pnl = (it.parentNode && it.parentNode.closest) ? it.parentNode.closest('.cat-picker-panel') : null;
 if (_pnl) {
 var _firstItem = _pnl.querySelector('.cp-item');
 var _ti = (_firstItem === it) ? '0' : '-1';
 if (it.getAttribute('tabindex') !== _ti) it.setAttribute('tabindex', _ti);
 } else {
 var nested = !!(it.parentNode && it.parentNode.closest && it.parentNode.closest('.cp-children'));
 if (!it.hasAttribute('tabindex')) it.setAttribute('tabindex', nested ? '-1' : '0');
 }
 /* v797：选中态一律写成显式 true/false（原来"不是选中就 removeAttribute"）。
 单选 listbox 缺省即 false，读屏行为等价；但那条 remove 会**反手删掉 pickCatValue 刚写的 false**
 （QA 实测：点击瞬间其余 12 项都是 aria-selected="false"，260ms 后变成 falseN=0 / missing=12），
 于是同一个列表在几十毫秒内从"显式 false"退回"没有这个属性"——这种自相矛盾的 DOM 下一个测的人必当 bug 报，
 一致性比省一个属性值重要。
 判据保持原意：**只对 role="option" 写**；行内含按钮的项 role 是 group，没有选中语义，一个属性都不碰。 */
 if (role === 'option') {
 var __sel = it.classList.contains('selected') ? 'true' : 'false';
 if (it.getAttribute('aria-selected') !== __sel) it.setAttribute('aria-selected', __sel);
 }
 });
 }
 /* 捕获阶段先补属性，浏览器随后的默认 Tab 行为才能停到这些元素上 */
 document.addEventListener('keydown', function (e) {
 if (e.key === 'Tab') { try { ensurePickable(); } catch (e0) { if (window.__silent) window.__silent(e0); } }
 }, true);

 /* v584c：光靠【按 Tab 时补】不够——读屏用户用【按元素导航】（不按 Tab）走查页面时，
 这些 div 没有 role，压根不会被识别成按钮。所以页面就绪后先补一遍；
 Tab 兜底保留，管住翻页/筛选后重建的那批动态节点。 */
 function __bootPickable() { try { ensurePickable(); } catch (e0) { if (window.__silent) window.__silent(e0); } }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(__bootPickable, 800); });
 else setTimeout(__bootPickable, 800);
 /* v585b：只补一次不够——资源列表是异步渲染的，行内的【资源码】下拉 800ms 时还没进 DOM，
 于是那批 .cat-picker-display 一直没 role/tabindex（读屏不认、按元素导航走不到）。
 用 MutationObserver 兜底：DOM 一变就节流补一轮。开销很小，ensurePickable 只遍历两类元素，
 且绝大多数时候是空转。 */
 try {
 var __pkTimer = null;
 new MutationObserver(function () {
 if (__pkTimer) return;
 __pkTimer = setTimeout(function () { __pkTimer = null; __bootPickable(); }, 200);
 }).observe(document.body || document.documentElement, { childList: true, subtree: true });
 } catch (e0) {}

 document.addEventListener('keydown', function (e) {
 var t = e.target;
 if (!t || !t.closest) return;
 var isAct = e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar';
 var disp = t.closest('.cat-picker-display');
 var item = t.closest('.cp-item');
 if (isAct && (disp || item)) {
 e.preventDefault();
 var wasItem = !!item;
 (disp || item).click();
 /* v584b：键盘展开后把焦点直接送进面板。
 面板被移到 document.body 上（脱离弹窗裁剪），DOM 顺序在页尾——
 靠 Tab 要走过整页才到得了，实测 12 步都进不去。直接聚焦第一项才是 combobox 的标准行为。 */
 if (disp && !wasItem) {
 setTimeout(function () {
 /* 面板有两种存活形态：留在 picker 里，或被移到 body 上靠自身 .open 显示。
 两种都要找（v454 就是这么踩的坑：只认一种，另一条路径直接失效）。 */
 var openPk = document.querySelector('.cat-picker.open, .select-picker.open');
 var box = (openPk && openPk.querySelector('.cat-picker-panel')) || document.querySelector('.cat-picker-panel.open');
 if (!box) {
 var pk = disp.closest ? disp.closest('.cat-picker, .select-picker') : null;
 var pid = pk && pk.dataset.pickerId;
 if (pid) box = document.querySelector('.cat-picker-panel[data-picker-id="' + pid + '"]');
 }
 if (!box) return;
 var items = Array.prototype.filter.call(box.querySelectorAll('.cp-item'), function (x) { return x.offsetParent !== null; });
 if (!items.length) items = Array.prototype.slice.call(box.querySelectorAll('.cp-item'));
 if (!items.length) return;
 var f = items[0];
 /* .cp-item 是 div：没有 tabindex 就 .focus() 无效（不会报错，也不会有任何反应）。
 tabindex 是【按 Tab 时才补】的，而这里是 Enter 打开、可能一次 Tab 都没按过——
 所以必须在这里现场补上，否则聚焦静默失败（v584b 就是卡在这一步）。 */
 if (!f.hasAttribute('tabindex')) f.setAttribute('tabindex', '0');
 try { f.focus(); } catch (e0) {}
 }, 130);
 }
 return;
 }
 if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
 /* 用 activeElement 判断【现在停在哪个面板项】，不用 e.target：
 合成/远程键盘事件里 e.target 偶尔会落到 body，而焦点是确定的。 */
 var ae = document.activeElement;
 var it2 = ae && ae.closest ? ae.closest('.cp-item') : null;
 if (!it2) return;
 var box = it2.closest('.cat-picker-panel');
 if (!box) return;
 /* getClientRects() 为空 = 视觉上不存在（display:none / visibility:hidden 都算），
 比 offsetParent 更准：面板是 position:fixed，offsetParent 的语义在 fixed 上容易踩坑。 */
 var list = Array.prototype.filter.call(box.querySelectorAll('.cp-item'), function (x) { return x.getClientRects().length > 0; });
 var i = list.indexOf(it2);
 if (i < 0) return;
 e.preventDefault();
 var ni = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1);
 if (ni < 0 || ni >= list.length) return;
 var nx = list[ni];
 if (!nx.hasAttribute('tabindex')) nx.setAttribute('tabindex', '0');
 nx.focus();
 }
 });
})();


/* ===== v597（老板 11-10 第 4 条）：下拉兜底 =====
 上面的 upgradeAllSelects() 只在页面加载时跑一遍；弹窗是后生成的，
 关一个开一个就可能漏掉一两个原生 <select>（全站 19 个，动态的更多）。
 这里挂一个轻量观察器：任何新插进 DOM 的 select 自动升级，保证【一屏之内不会同时出现两种下拉】。 */
(function () {
 if (!window.MutationObserver || !window.__upgradeSelects) return;
 var timer = null;
 function sweep() {
 timer = null;
 try { window.__upgradeSelects(document); } catch (e) {}
 }
 try {
 new MutationObserver(function (list) {
 for (var i = 0; i < list.length; i++) {
 var n = list[i];
 for (var j = 0; j < n.addedNodes.length; j++) {
 var el = n.addedNodes[j];
 if (el.nodeType !== 1) continue;
 if (el.tagName === 'SELECT' || el.querySelector && el.querySelector('select:not([data-sp])')) {
 if (!timer) timer = setTimeout(sweep, 60);
 return;
 }
 }
 }
 }).observe(document.body, { childList: true, subtree: true });
 } catch (e) {}
})();
