/* admin-list.js —— 资源列表：加载、渲染、骨架、空态、筛选与翻页
 注：v539 按"主要内容"改的名（原来是 admin-1..5，按行数切）。真正按功能拆分是另一件事，
 所以文件里仍可能有跨模块的代码，改之前先全文搜一下函数名。 */
/* v346 条1/12：后台按功能拆分 第2/5 段（由原 admin.js 物理切分；为支持拆分，已去掉最外层"圈屋"包裹，逻辑与拆分前一致） */
// ---------- 资源管理 ----------
 /* R281（老板 09-28 21:27 拍板）：上次拉取时间戳——切回窗口 >60s 才静默重拉（与 shop R243 条32 / R276 同规则全站统一） */
 window.__lastFetchTime = 0;
 /* R281：数据签名——静默重拉的 diff 基准。剔除运行时字段 variants（首载 variants 预载写回 p 上、
 属本地缓存不属于服务端数据），其余字段全量比对：名称/价格/排序/上下架状态等老板会感知的字段全覆盖 */
 function __adminDataSig(list) {
 return JSON.stringify((list || []).map(function (p) { var c = {}; for (var k in p) { if (k !== 'variants') c[k] = p[k]; } return c; }));
 } /* R281：diff 剔除运行时缓存字段 variants（首载预载写回），其余全字段比对（名称/价格/排序/上下架状态都在内） */
 // v326（用户 10-06 15:18）：根因→管理页空态文案只认搜索词，分类/状态筛空时一律【暂无资源】，老板分不清是筛空还是真没数据；
 // 修法→按搜索/分类/状态/全空四档出对应文案，全系统统一【数据加载完成且筛空】才出立方+灰字，加载中绝不显示。
 function __getAdminEmptyText() {
 var __kw = (document.getElementById('adminSearch').value || '').trim();
 var __fc = document.getElementById('filterCat').value;
 var __fs = document.getElementById('filterStatus').value;
 if (__kw) return '未找到相关资源';
 if (__fc && __fc !== '0') return '该分类暂无资源';
 if (__fs) return '该状态暂无资源';
 return '该站点暂无资源'; /* v781：大标题统一【该XX暂无XX】，与前台 /shop 同口径 */
 }
 function __adminCatSig(list) {
 return JSON.stringify((list || []).map(function (c) { var o = {}; for (var k in c) { if (k !== 'cnt' && k !== 'totalCnt') o[k] = c[k]; } return o; }));
 } /* R281：分类 diff 剔除运行时衍生字段 cnt/totalCnt（refreshCatCnts 现场计算写回），服务端字段（id/name/sort/parent_id/is_hidden）没变即视为没变 */
 /* R303（P13）：管理页资源列表 diff 更新——两行间核心展示字段全等才视为同一行 */
 function __adminRowEqual(a, b) {
 if (!a || !b) return false;
 if (a.id !== b.id) return false;
 return a.title === b.title && a.desc === b.desc && a.img === b.img && a.price === b.price &&
 a.is_online === b.is_online && a.is_hidden === b.is_hidden && a.cid === b.cid && a.sort === b.sort;
}

/* ===== v651：乐观删除【墓碑】 =====
 根因（v650 实测 20 条列表复现）：点行内【删除】后行在 ~227ms 确实被移除了，但页面上还有一条
 在途的 GET /api/admin/products（首屏首拉 / 翻页 / 筛选 / 静默同步都会发）晚 300~800ms 才回来，
 它把服务端【删除前】的快照整表铺回去 —— 刚删掉的那行原地复活（DOM 20 条又含它）；
 而删除成功后代码只 clearCache() 并不重画，复活的行就一直留在屏幕上，直到下一次整表刷新才消失，
 用户看到的就是【点了没删掉，两秒多以后才没了】。
 修法：DELETE 一发出就给该 id 立墓碑（__delTomb），此后**任何来源**的列表数据
 （网络快照 / 内存缓存 / 静默同步）进列表前都先过一遍墓碑，该 id 在撤销窗内一律不参与渲染。
 墓碑由【撤销成功 / 删除失败 / 撤销窗过期】三处解除，绝不长期藏数据。 */
var __delTomb = {};
function __tombMark(id) {
 __delTomb[String(id)] = true;
 /* 兜底自动失效：撤销窗（10s）走完再留 5s——万一删/恢复请求半路丢包，也不至于把资源永久藏起来 */
 setTimeout(function () { try { delete __delTomb[String(id)]; } catch (e) { if (window.__silent) window.__silent(e); } },
 ((typeof UNDO_MS === 'number' && UNDO_MS) ? UNDO_MS : 10000) + 5000);
}
function __tombDrop(id) { try { delete __delTomb[String(id)]; } catch (e) { if (window.__silent) window.__silent(e); } }
/* 墓碑过滤：没有墓碑时原样返回（零分配），有墓碑时剔除对应资源 */
function __tombStrip(list) {
 var arr = list || [], hit = false, k;
 for (k in __delTomb) { hit = true; break; }
 if (!hit) return arr;
 var out = [];
 for (var i = 0; i < arr.length; i++) { if (!__delTomb[String(arr[i].id)]) out.push(arr[i]); }
 return out;
}

 /* v330 条20：换场态收尾（成功/失败都要收，避免列表一直半透明点不动） */
 function __clearSwitching() {
 try {
 var _pl2 = document.getElementById('productList');
 if (_pl2) _pl2.classList.remove('is-switching');
 var _pp2 = document.getElementById('adminPager');
 if (_pp2) _pp2.classList.remove('is-switching');
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 function loadProducts(silent) { /* R281：silent=切回窗口静默重拉——不铺骨架、不弹 toast；快照比对没变不重画 */
 /* v664：进函数先记本地数据版本号。回包时若本地又改过（删除 / 批量删 / 拖拽 / 批量修改价格…），
 这份响应就是【改动前的快照】，必须整份丢掉——否则它会把刚删掉的行铺回来、把新顺序冲回旧顺序。
 与 __syncProductsNow 的 __gen 守卫同口径（v637 只给了那边，这边一直裸奔）。 */
 var __genP = __stateGen || 0;
 /* v314（用户 10-05 15:59）：根因→管理页资源列表翻页/搜索/筛选每次走网络，旧内容淡出成空白等待；修法→内存缓存秒开+后台静默刷新（stale-while-revalidate）。看过的组合(page+kw+filterCat+filterStatus)存内存，再切回来立即渲染零等待。首次切到新组合不清空旧内容+轻量进度条，数据回来再替换。真失败toast提示+收骨架不留灰态。下拉刷新清除缓存拿最新。 */
 /* v317（用户 10-05 18:40）：老板拍板规则1/2/3/4+优化2/3/4，首屏只拿第一页，翻页/搜索/筛选点到才拉+缓存秒出。 */
 var kw = (document.getElementById('adminSearch').value || '').trim();
 var filterCat = document.getElementById('filterCat').value;
 var filterStatus = document.getElementById('filterStatus').value;
 var _cacheKey = __adminProductCacheKey(adminPage, kw, filterCat, filterStatus);
 var _cache = __adminProductCache[_cacheKey];
 // silent 模式（后台静默刷新）不走缓存命中立即渲染路径
 if (!silent && _cache) {
 // 命中缓存：秒开——先渲染已有数据，零等待
 state.products = __tombStrip(_cache.products || []); /* v651：缓存里可能还是【删除前】的快照，墓碑先剔除再渲染 */
 state.totalPages = _cache.totalPages || 1;
 state.total = _cache.total || 0;
 state._backendPaged = _cache._backendPaged;
 renderProducts();
 initFilterCatPicker();
 // 后台静默刷新（stale-while-revalidate）
 loadProducts(true).catch(function () {});
 return Promise.resolve();
 }
 // 防重复请求
 var _loading = __adminProductCacheLoading[_cacheKey];
 if (_loading) return _loading;
 /* R230：首次加载（列表空且无数据）先铺骨架——数量=一页 20 条、槽位尺寸与真行一致；
 CRUD 后的刷新已有数据在先，不铺（与资源页【骨架只铺数据在路上】同口径） */
 // R256：骨架已内嵌在 admin.html，有则不复建，避免闪两下/残影
 var _plBox = document.getElementById('productList');
 var _hasSkel = _plBox && _plBox.querySelectorAll('.admin-skel').length > 0;
 if (!silent) {
 if (!state.products.length && !_hasSkel) {
 window.__adminSkelP = true; renderProductSkeleton();
 } else if (_hasSkel) {
 window.__adminSkelP = true;
 } else if (state.products.length) {
 /* v330 条20：换场反馈——筛选/翻页切换时旧列表降到 60% 透明且不可点（明确"正在换"），数据回来自动恢复 */
 var _pl = document.getElementById('productList');
 if (_pl) _pl.classList.add('is-switching');
 var _plPager = document.getElementById('adminPager');
 if (_plPager) _plPager.classList.add('is-switching');
 }
 }
 var _snapP = silent ? __adminDataSig(state.products) : null;
 var ensureCat = state.categories.length
 ? Promise.resolve()
 /* v614c：admin-data.js 未到位时 loadCategories 不存在（journey-admin 的 ReferenceError 就是这个） */
 : (window.__catLoading || (typeof loadCategories === 'function' ? loadCategories() : Promise.resolve())).then(function (res) {
 if (res && res.ok) {
 /* v416 条11：空响应防御——已有非空分类时，偶发空列表不清空（否则筛选面板/分类树全空=【点开是空的】） */
 var _cl = (res.list || []);
 if (_cl.length || !(state.categories || []).length) state.categories = _cl.map(function (c) { return { id: Number(c.id), parent_id: Number(c.parent_id), name: c.name, sort: Number(c.sort) || 0, is_hidden: c.is_hidden, cnt: Number(c.cnt) || 0 }; }); /* R281：加工口径与 loadCategories 完全一致（is_hidden 不再 || 0——undefined 口径统一，否则静默 diff 永不相等导致每次重画） */
 }
 });
 // R303：分页与筛选参数
 var qs = '?page=' + adminPage + '&page_size=' + ADMIN_PAGE_SIZE;
 if (kw) qs += '&kw=' + encodeURIComponent(kw);
 if (filterCat && filterCat !== '0') qs += '&cid=' + encodeURIComponent(filterCat);
 if (filterStatus) qs += '&status=' + encodeURIComponent(filterStatus);
 // v318（用户 10-05 22:06）：记录请求时的 cacheKey，响应回来后与当前条件比较，不一致则丢弃（防搜索词快速变化时旧响应覆盖新结果）。
 var _reqCacheKey = _cacheKey;
 var _doFetch = function () {
 return ensureCat.then(function () {
 // 分类筛选已改为级联选择器（与新增/编辑资源一致）；R281：silent 时不预重建（下拉 DOM 每次重建非幂等，数据有变才在成功回调里补建）
 if (!silent) initFilterCatPicker();
 return api('admin/products' + qs);
 }).then(function (res) {
 // v318（用户 10-05 22:06）：响应序号守卫——请求发出后搜索词/页码/筛选又变了，丢弃旧响应。
 var curCacheKey = __adminProductCacheKey(adminPage, (document.getElementById('adminSearch').value || '').trim(), document.getElementById('filterCat').value, document.getElementById('filterStatus').value);
 if (curCacheKey !== _reqCacheKey) return; /* 条件已变：响应丢弃（换场态由新请求自己收尾） */
 /* v664：本地数据版本守卫——响应在途期间发生过删除/批量操作，这份快照已过期，整份丢掉。
 注意要给【换场态】收尾（is-switching 半透明）与骨架留后手，否则列表会一直半透明点不动。 */
 if (__genP !== (__stateGen || 0)) {
 __clearSwitching();
 if (!silent) window.__adminSkelP = false;
 return;
 }
 __clearSwitching(); /* v330 条20：换场态收尾（成功路径） */
 try { window.__clearLoadRetry(document.getElementById('productList')); } catch (e0) { if (window.__silent) window.__silent(e0); } /* v330 条21：数据回来收掉重试块 */
 if (!res.ok) {
 if (silent) return; /* R281：静默失败不动画面不弹 toast、不更新时间戳（下次切回再试） */
 /* R230：接口异常收骨架走空态，不卡灰（对齐资源页 fetchRemote 兜底） */
 window.__adminSkelP = false; __clearAdminSkel(document.getElementById('productList'));
 // v315（用户 10-05 17:33）：进度条全删
 var _em = document.getElementById('productEmpty');
 // v326（用户 10-06 15:18）：接口异常收骨架走空态时也按当前筛选条件出对应文案。
 // v382 条10：只在列表真没数据时才出空态——旧数据仍显示时空盒+空态文案叠在列表下方（老板截图实锤）
 if (_em && !(state.products || []).length) { _em.classList.add('show'); document.getElementById('productEmptyTitle').textContent = __getAdminEmptyText(); }
 /* v330 条21：真失败且列表空 → 就地给【重试】（不用手动刷新页面；旧数据还在时保持显示，不打扰） */
 try {
 var _plb = document.getElementById('productList');
 if (_plb && !(state.products || []).length) {
 window.__showLoadRetry(_plb.parentNode || _plb, function () {
 __adminProductCache = {}; /* 清除缓存重拉，避免拿到同样的失败态 */
 loadProducts();
 });
 }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 // v319（用户 10-05 22:15）：根因→登录后/切分类时网络失败反复弹【加载失败】toast，老板网络本就慢、体验差；
 // 修法→已有数据时不弹 toast（保持现有列表显示），只在列表为空时才提示。
 if (!(state.products || []).length) {
 toast(res.msg || '网络没连上，稍后再试', 'error');
 }
 return; }
 window.__lastFetchTime = Date.now(); /* R281：成功拉取记录时间戳 */
 var _newP = res.list || [];
 if (silent && __adminDataSig(_newP) === _snapP) return; /* R281：数据没变——纹丝不动（不重画不预载不重存） */
 if (silent) initFilterCatPicker(); /* R281：有变才补建筛选器（分类选项同步） */
 window.__adminSkelP = false;
 // v315（用户 10-05 17:33）：进度条全删
 state.products = __tombStrip(_newP); /* v651：在途请求回来时资源可能已被删（DELETE 已发出），墓碑剔除后再落列表重新画 */
 // v317：记录后端分页元数据（恢复后端分页，_backendPaged 始终 true）
 if (res.total_pages !== undefined) {
 state.totalPages = res.total_pages || 1;
 state.total = res.total || 0;
 state._backendPaged = true;
 } else {
 state._backendPaged = true;
 if (res.total !== undefined) state.total = res.total || 0; /* v327：无 total_pages 但有 total 时也同步，防止残留上一组合的旧总数 */
 }
 // v314：写入内存缓存
 __adminProductCache[_reqCacheKey] = {
 products: state.products, /* v651：写缓存用过滤后的列表，避免把已删资源又塞回缓存、下次切回来复活 */
 totalPages: state.totalPages,
 total: state.total,
 _backendPaged: state._backendPaged,
 timestamp: Date.now()
 };
 renderProducts();
 if (!silent) backfillCoverThumbs(_newP); /* R304 P18：非静默加载（首次/翻页/筛选）时静默补生成存量旧图小图 */
 /* v327：复用资源页逻辑——首屏（无搜索/无筛选的第一页）拉成功后，后台预取各分类/状态组合第一页，筛选秒出 */
 if (!silent && adminPage === 1 && !kw && (!filterCat || filterCat === '0') && !filterStatus) __preloadAdminFilterCombos();
 prefetchBindings(); // R114：随产品列表一起静默预载全部类型绑定数据，点【绑定 N】即开即显
 // R276：一次性拉齐——后台并行预载所有资源的类型（variants），点开编辑弹窗秒开
 var _vp = (state.products || []).map(function (p) {
 if (!p.id || Array.isArray(p.variants)) return Promise.resolve();
 return api('admin/variants?product_id=' + p.id).then(function (vr) {
 if (vr && vr.ok) p.variants = vr.list || [];
 }).catch(function () {});
 });
 Promise.all(_vp).then(function () { __saveAdminState(); });
 __saveAdminState();
 });
 };
 var _p = _doFetch();
 if (!silent) __adminProductCacheLoading[_cacheKey] = _p;
 _p.then(function () { delete __adminProductCacheLoading[_cacheKey]; })
 .catch(function () {
 delete __adminProductCacheLoading[_cacheKey]; __clearSwitching(); /* v330 条20：网络异常也要收掉换场态 */
 /* v356 条13：网络异常路径补齐失败出口——与接口异常分支同一套空态+就地重试 */
 try {
 if (!silent) {
 window.__adminSkelP = false; __clearAdminSkel(document.getElementById('productList'));
 var _em = document.getElementById('productEmpty');
 if (_em && !(state.products || []).length) { _em.classList.add('show'); var _et = document.getElementById('productEmptyTitle'); if (_et) _et.textContent = __getAdminEmptyText(); } /* v382 条10：同上——有旧数据不出空态 */
 var _plb = document.getElementById('productList');
 if (_plb && !(state.products || []).length) {
 window.__showLoadRetry(_plb.parentNode || _plb, function () { __adminProductCache = {}; loadProducts(); });
 }
 }
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 });
 return _p;
 }

 // 筛选器事件
 document.addEventListener('change', function (e) {
 if (e.target.id === 'filterCat' || e.target.id === 'filterStatus') {
 adminPage = 1;
 /* R183 条21：筛选条件持久化（下次登录自动恢复） */
 try { localStorage.setItem('wnzyq_admin_filter', JSON.stringify({ c: document.getElementById('filterCat').value, s: document.getElementById('filterStatus').value })); } catch (e0) { if (window.__silent) window.__silent(e0); }
 // v317：翻页/搜索/筛选点到才拉，走 loadProducts（带内存缓存秒出）
 loadProducts();
 }
 });
 // R183 条13：后台搜索 300ms 防抖（与前台同步）；原先与下方直接监听双份渲染，一并收口成单一路由
 document.addEventListener('input', function (e) {
 if (e.target.id === 'adminSearch') {
 clearTimeout(window.__adminSearchTimer);
 window.__adminSearchTimer = setTimeout(function () {
 try { window.__skelPhaseAdmin && window.__skelPhaseAdmin(); } catch (e) { if (window.__silent) window.__silent(e); } /* v336 条150：新搜索词先铺骨架再拉数据 */
 adminPage = 1;
 // v317：翻页/搜索/筛选点到才拉，走 loadProducts（带内存缓存秒出）
 loadProducts();
 var __sv = document.getElementById('adminSearch').value; if (__sv.trim()) window.pushSearchHist('wnzyq_admin_search_hist', __sv);
 }, 300); /* R186 建议1：搜索稳定 300ms 后记录 */
 var __ac = document.getElementById('adminSearchClear');
 if (__ac) __ac.classList.toggle('show', e.target.value.length > 0);
 }
 });

 // v314（用户 10-05 15:59）：根因→管理页资源列表翻页/搜索/筛选每次走网络，旧内容淡出成空白等待；修法→内存缓存秒开+后台静默刷新（stale-while-revalidate）。看过的组合(page+kw+filterCat+filterStatus)存内存，再切回来立即渲染零等待。首次切到新组合不清空旧内容+轻量进度条，数据回来再替换。真失败toast提示+收骨架不留灰态。下拉刷新清除缓存拿最新。
 // v315（用户 10-05 17:33）：进度条全删——老板不要进度条。
 var __adminProductCache = {}; // key='page:kw:filterCat:filterStatus'，value={products,total,totalPages,_backendPaged,timestamp}
window.__reloadAdminProducts = function () { __adminProductCache = {}; loadProducts(true); }; /* v439 #68：回收站点恢复资源后重拉列表（清除缓存防拿到旧软删态） */
/* v798（规范 §5.3.1「自制下拉必须派发原生 change」）：分类行点击改走统一的 change 链路后，
 change 监听里的 loadProducts() 若命中内存缓存（__preloadAdminFilterCombos 预载过这一组），
 会走"缓存秒开 + 静默重拉"分支、**不登记在途 Promise**；随后 admin-data.js 的 __filterByCat
 还要切回资源页签，switchTab 内部又 loadProducts 一次 —— 同一个组合白打两次 D1（QA 实测）。
 这里只清掉【指定这一组】的缓存（不清整份，别的组合的秒开不受影响），
 让 change 那次变成真正的非静默请求并在 __adminProductCacheLoading 登记在途，
 切页签那次就会命中上面 loadProducts 里的 _loading 守卫被去重 → 全场只发一次请求。 */
window.__adminPurgeProductCacheKey = function (page, kw, filterCat, filterStatus) {
 try { delete __adminProductCache[__adminProductCacheKey(page, kw, filterCat, filterStatus)]; } catch (e0) { if (window.__silent) window.__silent(e0); }
};
var __adminProductCacheLoading = {}; // key同上，value=Promise（防重复请求）
function __adminProductCacheKey(page, kw, filterCat, filterStatus) {
 return (page || 1) + ':' + (kw || '') + ':' + (filterCat || '0') + ':' + (filterStatus || '');
}

 /* v327（用户要求）：筛选后秒出——复用资源页切换分类的加载逻辑（v319 预加载同款）：
 首屏加载成功后，后台静默把【每个分类第一页】和【全部×在线/隐藏】两种状态组合
 预取进内存缓存，老板点筛选时命中缓存直接渲染，不再等网络。只做加载逻辑，显示逻辑不动。 */
 function __adminPreloadCombo(page, kw, cat, status) {
 var key = __adminProductCacheKey(page, kw, cat, status);
 if (__adminProductCache[key] || __adminProductCacheLoading[key]) return; // 已缓存/在途，跳过
 var qs = '?page=' + page + '&page_size=' + ADMIN_PAGE_SIZE;
 if (kw) qs += '&kw=' + encodeURIComponent(kw);
 if (cat && cat !== '0') qs += '&cid=' + encodeURIComponent(cat);
 if (status) qs += '&status=' + encodeURIComponent(status);
 var p = api('admin/products' + qs).then(function (res) {
 if (!res || !res.ok) return;
 __adminProductCache[key] = {
 products: res.list || [],
 totalPages: (res.total_pages !== undefined ? res.total_pages : 1) || 1,
 total: res.total || 0,
 _backendPaged: true,
 timestamp: Date.now()
 };
 }).catch(function () {}); /* 预载失败静默——真点筛选时照常现场拉取 */
 __adminProductCacheLoading[key] = p;
 var _clr = function () { delete __adminProductCacheLoading[key]; };
 p.then(_clr, _clr);
 }
 function __preloadAdminFilterCombos() {
 try {
 var cats = (state.categories || []).map(function (c) { return String(c.id); });
 var totalItems = (state.products || []).length + cats.length;
 if (totalItems > 500) return; /* 安全线，与资源页 __preloadCategoryFirstPages 同口径 */
 cats.forEach(function (cid2) { __adminPreloadCombo(1, '', cid2, ''); });
 ['online', 'hidden'].forEach(function (st) { __adminPreloadCombo(1, '', '0', st); });
 } catch (e) { if (window.__silent) window.__silent(e); }
 }

 var adminPage = 1;
 var __adminTurning = false; /* R231 条19：翻页淡出期间锁，防重复触发 */
 // v318（用户 10-05 22:06）：根因→翻页请求飞行期间 __adminTurning=true，点分页被丢弃；修法→记下 pending 意图，锁释放后补发。
 var __pendingAdminOpts = null;
 // v318（用户 10-05 22:06）：根因→搜索词快速变化时旧响应后回来覆盖新结果；修法→响应回来后比较请求时的条件与当前条件，不一致则丢弃。
 var __lastAdminSeq = 0;
 var ADMIN_PAGE_SIZE = (window.WN_CONST && window.WN_CONST.ADMIN_PAGE_SIZE) || 20; // v346 条8：改读全站常量（原硬编码 20）

 // v318（用户 10-05 22:06）：翻页锁期间被丢弃的意图，在锁释放后立刻补发。
 function __flushPendingAdmin() {
 if (!__pendingAdminOpts) return;
 var _opts = __pendingAdminOpts;
 __pendingAdminOpts = null;
 if (_opts.page) __adminTurnPage(_opts.page);
 else if (_opts.reload) loadProducts();
 }
 /* R239（用户 09-22 派单）：管理页资源列表接入全站【到底续滑翻页】——整页滚动贴底后继续滑≈60px 翻下一页。
 翻页动作收口 __adminTurnPage 单点：分页条按键（onPage）与到底续滑触发走完全同一条路径
 （R231 条19+23 原行为：旧内容 0.1s 淡出 → 重建单页 → 平滑滚回列表顶）；
 只在资源管理 tab 处于激活且没有弹窗打开时判定（active 守卫）。
 v318（用户 10-05 22:06）：被 __adminTurning 锁住时不直接丢弃，记下 pending，锁释放后补发。 */
 var __adminTotalPages = 1; /* renderProducts 每次渲染回写，供续滑翻页 getTotalPages 用 */
 function __adminTurnPage(p) {
 if (p === adminPage || __adminTurning) {
 if (__adminTurning && p !== adminPage) __pendingAdminOpts = { page: p };
 return;
 }
 __adminTurning = true; /* R231 条19：翻页期间防重复 */
 adminPage = p;
 // v314（用户 10-05 15:59）：翻页立即出结果——有缓存秒开（loadProducts 内自动走 __adminProductCache），
 // 无缓存保留旧内容+轻量进度条，数据回来再替换。去掉旧内容 0.1s 淡出动画。
 // R303：后端分页时翻页需重新拉取对应页数据；前端分页时本地重渲染
 if (state._backendPaged) {
 loadProducts().then(function () {
 __adminTurning = false;
 try {
 var _pl2 = document.getElementById('productList');
 if (_pl2) _pl2.scrollIntoView({ behavior: 'smooth', block: 'start' });
 } catch (e) { if (window.__silent) window.__silent(e); }
 __flushPendingAdmin();
 }).catch(function () {
 __adminTurning = false;
 __flushPendingAdmin();
 });
 } else {
 renderProducts();
 __adminTurning = false;
 try {
 var _pl2 = document.getElementById('productList');
 if (_pl2) _pl2.scrollIntoView({ behavior: 'smooth', block: 'start' });
 } catch (e) { if (window.__silent) window.__silent(e); }
 __flushPendingAdmin();
 }
 }
 // R146（用户 00:34）：admin 端价格格式化（与前台 shop.js formatPrice 同口径）
 // 0/空返回 ''（免费不显示），整数 ¥99，小数 ¥99.00


 /* ---------- R230（老板 09-21 21:10 拍板）：管理页骨架屏——资源页 R193 骨架全特征复用 ----------
 特征逐条对齐：①数量=每页条数（资源/统计表一页 20 条，分类无分页按常显 8 行铺、真行不足收尾）
 ②骨架行复用真实行类名（.product-row/.cat-row 及子件类）——槽位/尺寸/间距与真行严格一致，
 card-view 网格与手机两行网格布局规则自动沿用；③数据到达同位置替换成真行（不先清后铺、
 无整屏闪白），复用 .stagger-in 错峰淡入（20ms/项 180ms 封顶）；④真实条数少于骨架数时
 收尾移除多余骨架；⑤空数据/接口异常收骨架走空态，骨架期空态不抢跑；⑥微光灰条样式在
 ui-common.css 全站一份（商城 .card-skeleton 同源）；⑦aria-hidden + pointer-events:none
 + 暗色/减少动效适配随公共样式。仅网络等待期铺（翻页/筛选是本地重渲染，走错峰淡入——
 与资源页翻页真实行为同口径） */
 function __clearAdminSkel(box) { if (!box) return; var _s = box.querySelectorAll('.admin-skel'); for (var i = 0; i < _s.length; i++) { if (_s[i].parentNode) _s[i].parentNode.removeChild(_s[i]); } }
 /* v786（幻影全局第 5 个）：255 行读 window.__skelPhaseAdmin，但全仓 0 处赋值
    → v336 条150「新搜索词先铺骨架再拉数据」从来没执行过，新搜索词命中缓存外时整屏空白等网络。
    正确实现就在本文件 renderProductSkeleton()，挂牌即可（function 声明会 hoist，这里写在定义前也拿得到）。
    不另造实现：复制骨架结构等于第二份真相（v330 条29 明令禁止）。 */
 window.__skelPhaseAdmin = function () {
  window.__adminSkelP = true;
  renderProductSkeleton();
 };
 function renderProductSkeleton(n) {
 var box = document.getElementById('productList'); if (!box) return;
 // R256：骨架已内嵌在 admin.html，有则不复建
 if (box.querySelectorAll('.admin-skel').length > 0) return;
 var oldPager = document.getElementById('adminPager'); if (oldPager && oldPager.parentNode) oldPager.parentNode.removeChild(oldPager);
 var empty = document.getElementById('productEmpty'); if (empty) empty.classList.remove('show');
 box.style.minHeight = ''; box.innerHTML = '';
 var frag = document.createDocumentFragment();
 var cnt = n || ADMIN_PAGE_SIZE;
 for (var i = 0; i < cnt; i++) {
 var row = document.createElement('div');
 row.className = 'product-row skel admin-skel';
 row.setAttribute('aria-hidden', 'true');
 /* v330 条29：骨架自动生成——直接拿真实行构建函数（__buildProductRow）造一条空数据行，
 再把它内部所有可占位元素标成 .sk-piece；以后改真行结构，骨架自动同步，不会再"改一处漏一处"。 */
 var built = null;
 try {
 built = __buildProductRow({ id: '__skel__', title: '', desc: '', img: '', price: 0, is_online: 1, is_hidden: 0, cid: 0, sort: 0 }, 0, {}, '');
 } catch (e0) { built = null; }
 if (built) {
 built.className = 'product-row skel admin-skel';
 built.setAttribute('aria-hidden', 'true');
 built.removeAttribute('data-id'); built.removeAttribute('data-idx');
 try {
 var pieces = built.querySelectorAll('.thumb, .p-title, .p-sub, .row-check, .row-btn, .drag-handle, .badge, .cat-picker-display');
 for (var k = 0; k < pieces.length; k++) {
 pieces[k].classList.add('sk-piece');
 var txt = pieces[k].querySelectorAll('span, i, b');
 for (var m = 0; m < txt.length; m++) txt[m].textContent = '';
 }
 } catch (e1) { if (window.__silent) window.__silent(e1); }
 frag.appendChild(built);
 } else {
 row.innerHTML = '<span class="drag-handle sk-piece"></span><span class="row-check sk-piece"></span><div class="thumb sk-piece"></div><div class="info"><div class="p-title sk-piece"></div><div class="p-sub sk-piece"></div></div><div class="p-ops"><span class="row-btn sk-piece sk-code"></span><span class="row-btn sk-piece"></span><span class="row-btn sk-piece"></span><span class="row-btn sk-piece"></span><span class="row-btn sk-piece"></span></div>';
 frag.appendChild(row);
 }
 }
 box.appendChild(frag);
 }
 function renderCatSkeleton(n) {
 var box = document.getElementById('catList'); if (!box) return;
 /* v745（老板 12-02【加载态高度与内容不匹配】）：骨架条数跟着真实条数走。
 原来写死 20 条（v302），真实分类只有 12 条时，数据到达的瞬间 8 条灰行整块塌下去 ——
 高度从 1232px 掉到 736px，看着就是【没加载出来先空了一大块】。
 现在：条数 = 上一屏真实行数（window.__wnLastCat，见 admin-data.js 渲染尾部），没有历史才退回 20。
 已内嵌骨架条数正好等于应有条数时仍然不复建（保留原来【不闪两下】的行为）。 */
 var want = n || window.__wnLastCat || 20;
 var have = box.querySelectorAll('.admin-skel').length;
 if (have > 0 && have === want) return;
 if (have > 0) __clearAdminSkel(box); /* 条数对不上 → 按已知条数重建，别铺一堆注定要塌的灰行 */
 box.style.minHeight = ''; box.innerHTML = '';
 var frag = document.createDocumentFragment();
 for (var i = 0; i < want; i++) {
 var row = document.createElement('div');
 row.className = 'cat-row skel admin-skel';
 row.setAttribute('aria-hidden', 'true');
 row.innerHTML = '<span class="drag-handle sk-piece"></span><span class="row-check sk-piece"></span><span class="c-name sk-piece"></span><div class="c-meta"><span class="c-sort sk-piece"></span><span class="c-count sk-piece"></span><span class="row-btn sk-piece"></span><span class="row-btn sk-piece"></span><span class="row-btn sk-piece"></span></div>';
 frag.appendChild(row);
 }
 box.appendChild(frag);
 }
 function renderStatSkeleton() {
 var defs = [['statRows', 6], ['statCatRows', 3], ['statRecentRows', 3]];
 defs.forEach(function (d) {
 var tb = document.getElementById(d[0]); if (!tb) return;
 // R256：骨架已内嵌在 admin.html，有则不复建
 if (tb.querySelectorAll('.admin-skel').length > 0) return;
 tb.innerHTML = '';
 var frag = document.createDocumentFragment();
 for (var i = 0; i < STAT_PAGE_SIZE; i++) {
 var tr = document.createElement('tr');
 tr.className = 'skel admin-skel';
 tr.setAttribute('aria-hidden', 'true');
 var cells = '';
 for (var c = 0; c < d[1]; c++) cells += '<td><span class="sk-line' + (c === 0 ? ' w70' : ' w95') + '"></span></td>';
 tr.innerHTML = cells;
 frag.appendChild(tr);
 }
 tb.appendChild(frag);
 });
 }

 /* v356 条19：滚动记忆三件套死代码已删（全项目零调用） */
function renderProducts() {
 if (window.__skipRenderOnce) { window.__skipRenderOnce = false; return; }
 refreshCatCnts();
 var box = document.getElementById('productList'); var _minH = box.offsetHeight; if (_minH > 0) box.style.minHeight = _minH + 'px';
 var empty = document.getElementById('productEmpty');
 /* R230：骨架检测先行（资源页 R193 同款口径）——列表里还铺着骨架行时同位置替换成真行；
 非骨架期照常清空重铺 */
 var __skels = box.querySelectorAll('.admin-skel'); var __reuse = __skels.length > 0;

 // R303：搜索过滤（后端分页时后端已过滤，前端跳过）
 var kw = (document.getElementById('adminSearch').value || '').trim().toLowerCase();
 var filterCat = document.getElementById('filterCat').value;
 var filterStatus = document.getElementById('filterStatus').value;
 var list;
 if (state._backendPaged) {
 list = state.products;
 } else {
 list = state.products.filter(function (p) {
 if (kw && String(p.title || '').toLowerCase().indexOf(kw) === -1
 && String(p.desc || '').toLowerCase().indexOf(kw) === -1) return false;
 if (filterCat && filterCat !== '0') {
 var catVal = Number(filterCat);
 var matched = String(p.cid) === filterCat;
 if (!matched) {
 var isTop = state.categories.some(function (c) { return Number(c.id) === catVal && (!c.parent_id || Number(c.parent_id) === 0); });
 if (isTop) {
 var subIds = state.categories.filter(function (c) { return Number(c.parent_id) === catVal; }).map(function (c) { return Number(c.id); });
 matched = subIds.indexOf(Number(p.cid)) !== -1;
 }
 }
 if (!matched) return false;
 }
 if (filterStatus === 'online' && (!p.is_online || p.is_hidden)) return false;
 if (filterStatus === 'hidden' && (p.is_online && !p.is_hidden)) return false;
 return true;
 });
 }
 /* v651：渲染前统一过墓碑——任何路径把【已删但撤销窗未结束】的资源塞进 state.products，都不许画回来 */
 list = __tombStrip(list);
 /* v626 C3：留存【当前筛选下的总数】——批量条【共 M 条】直接取这个值，与分页条同口径 */
 state._viewTotal = state._backendPaged ? (state.total || list.length) : list.length;
 /* R230：骨架期空态不抢跑（对齐资源页 renderProducts 口径）——数据在路上时保持灰行 */
 if (window.__adminSkelP && !list.length) { empty.classList.remove('show'); return; }
 if (!__reuse) box.innerHTML = '';
 /* R193（用户 22:32 拍板）：后台空态统一前台三件套（48px 固定SVG图标+标题+清除按钮；R285 条18 📦 已换 SVG），样式在 ui-common.css 全站同一份 */
 empty.classList.toggle('show', !list.length);

 // 移除旧分页
 var oldPager = document.getElementById('adminPager');
 if (oldPager) oldPager.parentNode.removeChild(oldPager);

 if (list.length === 0) {
 /* v623：上面为了让刷新时不跳动，给列表锁了一个 min-height（等于上一屏高度）。
    一旦搜不到东西，这个高度还在，空态就被顶到 2500px 之外，用户看到的是一片空白。
    空列表时必须把锁解开。 */
 box.style.minHeight = '';
 /* R230：数据已到但为空——先收掉骨架再走空态（对齐资源页） */
 if (__reuse) box.innerHTML = '';
 // v326（用户 10-06 15:18）：空态文案四档——搜索/分类/状态/全空，对应【该搜索/分类/状态暂无资源】/【暂无资源】。
 document.getElementById('productEmptyTitle').textContent = __getAdminEmptyText();
 /* R183 条17：搜索空态提供【清除搜索】按钮（与前台同步；非搜索空态不显示） */
 var __oe = empty.querySelector('.empty-clear-btn');
 if (__oe) __oe.parentNode.removeChild(__oe);
 var __kw = (document.getElementById('adminSearch').value || '').trim();
 if (__kw) {
 var __cb = document.createElement('button');
 __cb.type = 'button'; __cb.className = 'empty-clear-btn'; __cb.textContent = '清除搜索';
 __cb.addEventListener('click', function () {
 document.getElementById('adminSearch').value = '';
 var __a2 = document.getElementById('adminSearchClear');
 if (__a2) __a2.classList.remove('show');
 adminPage = 1; loadProducts();
 });
 empty.appendChild(__cb);
 }
 /* v346 条49：后台空态补【去添加资源】出口（此前后台空态只有灰字、无下一步按键，与前台不一致） */
 var __fcv = document.getElementById('filterCat').value;
 var __fsv = document.getElementById('filterStatus').value;
 if (!__kw && (!__fcv || __fcv === '0') && !__fsv) {
 var __add = document.createElement('button');
 __add.type = 'button'; __add.className = 'empty-clear-btn'; __add.textContent = '前往添加资源';
 __add.addEventListener('click', function () { var __b = document.getElementById('addProductBtn'); if (__b) __b.click(); });
 empty.appendChild(__add);
 }
 updateBatchBar(); return;
 }

 // R303：分页（后端分页时元数据来自响应，前端跳过 slice）
 var totalPages, pageList, start;
 if (state._backendPaged) {
 totalPages = state.totalPages || 1;
 pageList = list;
 start = 0;
 } else {
 totalPages = Math.ceil(list.length / ADMIN_PAGE_SIZE);
 if (adminPage > totalPages) adminPage = totalPages;
 start = (adminPage - 1) * ADMIN_PAGE_SIZE;
 pageList = list.slice(start, start + ADMIN_PAGE_SIZE);
 }
 __adminTotalPages = totalPages; /* R239：回写总页数，供到底续滑翻页判定用 */

 /* R303（P13）：管理页资源行构建——提取为独立函数供 diff 复用 */
 function __buildProductRow(p, idx, catNameMap, searchKw) {
 var row = document.createElement('div');
 row.className = 'product-row';
 row.classList.add('stagger-in'); row.style.animationDelay = Math.min(idx * 20, 180) + 'ms'; /* R192 二②；R211 二批（用户 09-20）：错峰 30ms 递升改 20ms/项、180ms 封顶（与前台卡片同款） */
 row.draggable = false;
 row.dataset.id = p.id;
 row.dataset.idx = idx;
 var handle = document.createElement('span'); handle.className = 'drag-handle'; handle.tabIndex = 0; handle.setAttribute('role', 'button');
 /* v587 用户 11-09（第 1/13 条）：拖拽手柄一直是【看起来能拖、实际拖不动】——
 行是 draggable=false，手柄也没设 true，但 dragstart/dragover/drop 监听全在。
 现在把 draggable 挂到手柄上（只有按住六点才能拖，避免整行误拖），
 dragstart 会从手柄冒泡到行，行上的监听照旧生效。 */
 handle.draggable = true;
 handle.setAttribute('aria-label', '拖动排序（也可用方向键）'); /* v336 条196 修复：原误写 h.* 致后台列表渲染崩溃 */
 handle.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); var row = handle.closest('[data-id]'); var sib = ev.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling; if (row && sib && row.parentNode) { row.parentNode.insertBefore(ev.key === 'ArrowUp' ? row : sib, ev.key === 'ArrowUp' ? sib : row); try { toast('已' + (ev.key === 'ArrowUp' ? '上移' : '下移') + '，记得保存顺序', 'success'); } catch (e) { if (window.__silent) window.__silent(e); } } } });; handle.draggable = true; handle.title = '拖动排序'; handle.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>'; /* R285 条19：拖拽抓手换六点网格图标 */ row.appendChild(handle);

 // 拖拽事件
 row.addEventListener('dragstart', function (e) {
 e.dataTransfer.setData('text/plain', p.id);
 this.classList.add('dragging');
 e.dataTransfer.effectAllowed = 'move';
 });
 row.addEventListener('dragend', function () {
 this.classList.remove('dragging');
 document.querySelectorAll('.product-row').forEach(function (r) { r.classList.remove('drag-over'); });
 });
 row.addEventListener('dragover', function (e) {
 e.preventDefault();
 e.dataTransfer.dropEffect = 'move';
 this.classList.add('drag-over');
 });
 row.addEventListener('dragleave', function () {
 this.classList.remove('drag-over');
 });
 row.addEventListener('drop', function (e) {
 e.preventDefault();
 this.classList.remove('drag-over');
 var draggedId = Number(e.dataTransfer.getData('text/plain'));
 var targetId = p.id;
 if (draggedId === targetId) return;
 reorderProducts(draggedId, targetId);
 });

 // 复选框
 var cb = document.createElement('input');
 cb.type = 'checkbox';
 cb.className = 'row-check';
 cb.dataset.id = p.id;
 /* v584：整列复选框读屏只念【复选框】，念完不知道选的是哪个资源。
 补上名称后是【选择资源：XXX】——批量操作才敢用键盘/读屏走。 */
 cb.setAttribute('aria-label', '选择资源：' + String(p.title || '未命名').slice(0, 40));
 cb.style.flexShrink = '0';
 cb.style.width = '20px';
 cb.style.height = '20px';
 cb.style.cursor = 'pointer';
 cb.style.accentColor = 'var(--blue1)';
 cb.checked = !!state.prodSelected[p.id]; cb.addEventListener('change', function () {
  state.prodSelected[p.id] = this.checked;
  updateBatchBar();
  /* v793（老板：选中项要自动滚入视野；后台此前只有翻页才 scrollIntoView）：单行勾选时若该行在视口外，滚进来。
     注意【全选】不滚——20 行不可能同时可见，滚到末尾反而把用户甩走（全选口径写进规范）。
     v793b（QA 实测落点差 12px：复选框底边 962 / 视口底 950）：updateBatchBar 里 __setBatchBar 是
     __foldAnim(dur:220) 的高度过渡，同时把 margin-bottom 0→12px 一起带走 —— 同步量到的是【过渡中间态】，
     算出来的目标比最终布局少正好一个 margin（12px）。所以「测量 + 滚动」推到 rAF（布局已提交），
     并在过渡结束后（260ms > 220ms）再校一次；第二遍只在仍出视口时才滚，落在带内就是空操作，不会来回跳。 */
  if (this.checked) {
   var _cb2 = cb;
   var _doScrollIntoView = function () {
    if (!_cb2.checked) return; /* 260ms 内用户又取消了：不要再把他滚走 */
    try {
     var r = _cb2.getBoundingClientRect();
     var vh = window.innerHeight || document.documentElement.clientHeight;
     if (r.top < 60 || r.bottom > vh - 20) _cb2.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { if (window.__silent) window.__silent(e); }
   };
   try {
    requestAnimationFrame(_doScrollIntoView);
    setTimeout(_doScrollIntoView, 260);
   } catch (e) { if (window.__silent) window.__silent(e); }
  }
 });

 var img = document.createElement('img');
 img.className = 'thumb';
 img.decoding = 'async'; /* R193c ⑩：后台缩略图异步解码 */
 /* v541：替代文字用资源标题——图挂了、读屏时都知道这张是什么，不再是一张"无名图" */
 img.alt = String(p.title || '资源封面').slice(0, 40);
 /* R304 P14：去 lazy——当前页图片全部一起加载（老板 09-30 拍板【按我的思路做只有翻页才加载翻页后的内容数据】，全系统按页加载） */
 var _origImg = p.img || '';
 var _noCover = !String(_origImg).trim(); /* v720：真・没有封面（与【有地址但加载失败】分开） */
 img.style.opacity = '0';
 img.onload = function () { this.style.opacity = '1'; this.classList.add('img-in'); }; /* R183 条2：缩略图入场动画（同二维码口径） */
 img.onerror = function () {
 /* R304 P18：小图 404（存量旧图还没补到小图）先回退原图，不能空图；原图也失败才走占位符 */
 if (_origImg && this.getAttribute('src') !== _origImg) { this.src = _origImg; return; }
 this.onerror = null; this.src = window.WN_MEDIA_FALLBACK; this.style.opacity = '1'; if (this && this.classList) this.classList.add('media-fail');
 };
 /* v691b：服务端 cleanProduct 现在会给 p.thumb（只有确实存在小图时才非空）。
   原来无条件 thumbOf() 会让后台列表也发一堆注定 404 的 _t.webp（实测 12 个）。 */
 if (_noCover) {
 /* v720：没封面 → 浅色底占位（不再是放大到 64px 的灰人），并打 .no-cover 供筛选/肉眼识别 */
 img.classList.add('no-cover');
 img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
 img.style.opacity = '1';
 } else {
 img.src = (p && p.thumb) ? p.thumb : (_origImg || window.WN_MEDIA_FALLBACK);
 }

 var info = document.createElement('div');
 info.className = 'info';
 var t = document.createElement('div');
 t.className = 'p-title';
 var __kw = ((document.getElementById('adminSearch') || {}).value || '').trim();
 if (__kw && p.title) { /* R192 二④：搜索命中高亮（安全转义后包 mark.hl，与前台同款） */
 var __esc = window.escapeHtml || function (x) { return String(x); }; /* v378：复用全站唯一转义（原内联第一份实现已删） */
 var __lo = String(p.title).toLowerCase(), __k = __kw.toLowerCase(), __o = '', __i = 0, __h;
 if (__k) { while ((__h = __lo.indexOf(__k, __i)) !== -1) { __o += __esc(p.title.slice(__i, __h)) + '<mark class="hl">' + __esc(p.title.slice(__h, __h + __k.length)) + '</mark>'; __i = __h + __k.length; } }
 t.innerHTML = __o + __esc(p.title.slice(__i));
 } else t.textContent = p.title || '（无标题）';
 var s = document.createElement('div');
 s.className = 'p-sub';
 // R24：简介部分颜色复用资源页弹窗简介的蓝色（var(--blue1)），分类名保持灰色
 // R146（用户 00:34）：分隔点改黑色；简介后追加深色点+橙色金额（无金额整段不渲染）
 /* v536：没有简介时不再挂那个【，】——原来列表里会出现【wifi・】【，简介】这种孤零零的点 */
 var _catTxt = String(catName[p.cid] || '').trim() || '未分类';
 /* v736 条1（老板 12-02 拍板，历史口径【累计收藏 N，分类，简介，价格，账号 时间】已被取代）：
    新的行格式：`收藏 4 ・ 移动 ・ ¥20 ・ 1747358421 ・ 12-02 00:34`
      ・ 分隔符：全站统一用 U+00B7【・】（不是 U+30FB【・】，后者只出现在页面标题里）；
      ・ 【累计收藏 N】→【收藏 N】（与统计页口径不再靠"累计"两字区分，老板明确要短）；
      ・ **去掉简介标签**（【19 元月租 / 190G 通用流量 / 首月免月租】那一段）；
        注意：只是不上这一行，`p.desc` 字段照旧随接口下发、编辑窗照常可改，后台/导出/前台详情都不受影响；
      ・ 账号与时间原来是拼成一段（【1747358421 12-02 00:34】），现在拆成两段各自带间隔号。
    实现改成【先收集段落、再统一补间隔号】，避免像老代码那样手写 N 个 p-dot、
    某一分支不渲染时就留下孤零零的点（v536 修过一次同类问题）。 */
 var _segs = [];
 if (_noCover) _segs.push({ cls: 'p-nocover', text: '无封面' }); /* v720：方便老板一眼找出要补图的资源 */
 var _pHeat = Number(p && p.heat) || 0;
 _segs.push({ cls: 'p-edit-by p-heat', text: '收藏 ' + _pHeat, title: '被收藏 ' + _pHeat + ' 次（累计上报，非人数）' }); /* 复用既有次级灰字色（.p-sub .p-edit-by），不新增 CSS */
 _segs.push({ cls: '', text: _catTxt });
 var _pPriceText = formatPrice(p.price);
 if (_pPriceText) _segs.push({ cls: 'p-price', text: _pPriceText, brand: true }); /* v609：价格统一品牌橙（老板定稿） */
 /* v544：副标题末尾补【谁最后改的 + 时间】——多人共用后台时，看到价格不对能直接找到人，不用翻日志 */
 var _ub = String(p.updatedBy || p.updated_by || '').trim();
 var _ua = String(p.updated_at || '').trim();
 var _ut = '';
 if (_ua) {
 try {
 var _d = new Date(_ua.replace(' ', 'T') + 'Z');
 if (!isNaN(_d.getTime())) { _d = new Date(_d.getTime() + 8 * 3600e3); _ut = _d.toISOString().slice(5, 16).replace('T', ' '); }
 } catch (eT) { if (window.__silent) window.__silent(eT); }
 }
 if (_ub) _segs.push({ cls: 'p-edit-by', text: _ub, title: '最后一次修改的账号：' + _ub });
 if (_ut) _segs.push({ cls: 'p-edit-by', text: _ut, title: '最后一次修改时间：' + _ut });
 _segs.forEach(function (sg, si) {
 if (si) { /* 段与段之间统一一个间隔号（U+00B7） */
 var _dot = document.createElement('span');
 _dot.className = 'p-dot';
 _dot.textContent = '・';
 s.appendChild(_dot);
 }
 var _el = document.createElement('span');
 if (sg.cls) _el.className = sg.cls;
 if (sg.title) _el.title = sg.title;
 if (sg.brand) _el.setAttribute('data-contrast-skip', 'brand-orange');
 _el.textContent = sg.text;
 s.appendChild(_el);
 });
 info.appendChild(t);
 info.appendChild(s);

 // R82：显示/隐藏切换改用与编辑/复制/删除同款的胶囊按钮（点击直接切换），不再用下拉框
 var curStatus = (p.is_online && !p.is_hidden) ? 'online' : 'offline';
 var statusBtn = document.createElement('button');
 statusBtn.className = 'row-btn status-btn status-' + (curStatus === 'online' ? 'online' : 'hidden');
 statusBtn.textContent = curStatus === 'online' ? '显示' : '隐藏';
 statusBtn.setAttribute('data-perm', 'products.online');
 statusBtn.title = '点击切换为' + (curStatus === 'online' ? '隐藏（资源页不显示）' : '显示');
 /* v330 条18：统一 SVG 图标 + 优先级（pri 越小越先保留文字；空间不够时从数字大的开始收成纯图标） */
 if (window.__decorateBtn) window.__decorateBtn(statusBtn, curStatus === 'online' ? 'show' : 'hide', 2);
 statusBtn.addEventListener('click', function (e) {
 e.stopPropagation();
 if (window.__catToggleBusy) return; // v296（用户 10-04 02:14）：显示/隐藏切换防连点
 window.__catToggleBusy = true;
 var next = (p.is_online && !p.is_hidden) ? 'offline' : 'online';
 setProductStatus(p.id, next);
 setTimeout(function () { window.__catToggleBusy = false; }, 800); // 800ms 后解锁（与 productStatusBusy 同节奏）
 });


 var ops = document.createElement('div');
 ops.className = 'p-ops btn-fit-group'; /* v330 条18：按钮组——宽度不够时按 data-pri 收起文字 */
 var editBtn = document.createElement('button');
 editBtn.className = 'row-btn';
 editBtn.textContent = '编辑';
 editBtn.setAttribute('data-perm', 'products.edit'); /* v452：权限锁下沉到行内键（原来只拦点击不隐藏，子账号看得见点不动） */
 editBtn.title = '编辑'; /* v395-5：补 title——原创建处遗漏，纯图标态（窄屏 ico-only）下既无文字也无 title/aria-label，悬停无提示、读屏念不出（复制/显示键都有，唯独编辑/删除/资源码漏） */
 if (window.__decorateBtn) window.__decorateBtn(editBtn, 'edit', 1); /* v330 条18：编辑优先级最高，空间不够也优先留文字 */
 editBtn.addEventListener('click', function () { openEdit(p); });
 var copyBtn = document.createElement('button');
 copyBtn.className = 'row-btn';
 copyBtn.textContent = '复制';
 copyBtn.setAttribute('data-perm', 'products.add');
 copyBtn.title = '复制该资源为新资源';
 if (window.__decorateBtn) window.__decorateBtn(copyBtn, 'copy', 3); 
 copyBtn.addEventListener('click', function () { copyProduct(p); });
 var delBtn = document.createElement('button');
 delBtn.className = 'row-btn danger';
 delBtn.textContent = '删除';
 delBtn.setAttribute('data-perm', 'products.del');
 delBtn.title = '删除'; /* v395-5：同 editBtn——补 title 供纯图标态悬停/读屏 */
 if (window.__decorateBtn) window.__decorateBtn(delBtn, 'del', 6); /* v330 条18：删除优先级最低，先收成纯图标 */
 delBtn.addEventListener('click', function () {
 /* v650（老板 11-18 裁定第 3 条：删除＝直接删 + 撤销，用 9.0/9.12 那套）：
 撤销 v626 C2 的【先弹确认框】。行内单条删除回到 9.0 验收基线的口径——
 点下去立刻删（乐观删，行 180ms 收起），底部 Toast 给 10 秒撤销，撤销走回收站点恢复接口，
 回收站点还能再找回 60 天。确认框只留给不可逆/影响面大的危险级操作（彻底删除、清空数据、批量）。
 依据：规范 9.0【删除链路＝立即删除 + 可撤销（不是确认框）】、9.12【拿'应该有确认框'去断言会把正常设计误报成 bug】。 */
 delProduct(p.id);
 });
 // R126（用户定稿 15:21）：资源码改为下拉选项查看框（复用全站 select-picker 下拉组件，
 // 与显示/隐藏下拉同款结构）——点开展示该资源各类型的资源码（无码显示"无资源码"），点码即复制。
 // R139（用户定稿）：下拉内码/无码项按键化，与编辑弹窗类型列表 codeBtn/noCodeBtn 完全同款（row-btn）
 var codePicker = document.createElement('div');
 /* v666（老板裁定）：码面板入口归【资源码与发码】（products.code），不再归【信息】（info.view）。
 原来没勾【信息】的子账号连码面板都看不到，而勾了【信息】的人反倒能打开码面板——跟面板语义相反。
 info.view 继续管信息中心/解锁正文那些敏感信息，只是这一块不再归它管。 */
 codePicker.setAttribute('data-perm', 'products.code');
 // R131（用户 16:14 定稿）：code-picker 钩子类用于容器布局对齐 .p-ops .row-btn（CSS 处理）
 codePicker.className = 'select-picker code-picker';
 // R255（老板 17:53【资源码选择框看不见】根因修复）：code-picker 与通用 makeSelectPicker 不同，
 // 此前从未挂 data-picker-id——R247 起 select-picker 面板打开时先被移到 document.body（脱离容器裁剪），
 // 再由 positionCatPanel 定位；但 positionCatPanel 内 picker.querySelector('.cat-picker-panel') 找不到
 // 已移走的面板，只能靠 data-picker-id fallback 找——code-picker 没挂 id 就两条路都断，面板
 // position:fixed 无 top/left 落在 body 末尾 hypothetical 位置（实测 390 端 top=982 整体在屏幕外），
 // 表现为【点了资源码下拉看不见】。挂上 id 后与 makeSelectPicker 同机制，定位/关闭/重复打开全链路接通。
 var __cpid = 'cp-' + Math.random().toString(36).slice(2, 9);
 codePicker.dataset.pickerId = __cpid;
 var cpDisp = document.createElement('div');
 // R131：display 挂 row-btn 类——视觉/按压反馈/各断点布局全部继承旁边按键，仅保留下拉开合
 cpDisp.className = 'cat-picker-display row-btn';
 var cpTxt = document.createElement('span');
 cpTxt.className = 'cpd-text';
 cpTxt.textContent = '资源'; /* v368 条2：按老板拍板改名 */
 var cpArrow = document.createElement('span');
 cpArrow.className = 'toggle-arrow';
 cpArrow.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
 cpDisp.appendChild(cpTxt); cpDisp.appendChild(cpArrow);
 cpDisp.title = '资源码'; /* v395-5：补 title——收成纯钥匙图标态（v341 条5）时悬停有提示、读屏有名字 */
 var cpPanel = document.createElement('div');
 cpPanel.className = 'cat-picker-panel';
 cpPanel.dataset.pickerId = __cpid; /* R255：挂同一 id——positionCatPanel/文档点击关闭链按 data-picker-id 找到已移入 body 的本面板 */
 /* v341 条4/5：资源码控件统一成【图标+文字】，空间不够时自动只留钥匙图标（全站同一套 __btnFit 机制） */
 try { if (window.__decorateBtn) window.__decorateBtn(cpDisp, 'key', 4); } catch (e) { if (window.__silent) window.__silent(e); }
 codePicker.appendChild(cpDisp); codePicker.appendChild(cpPanel);
 function renderCodePanel(variants) {
 cpPanel.innerHTML = '';
 if (!variants || !variants.length) {
 cpPanel.innerHTML = window.__adminEmpty('暂无类型'); /* v349 条9：统一空态；v781：副标题已删 */
 return;
 }
 variants.forEach(function (v) {
 var item = document.createElement('div');
 item.className = 'cp-item';
 var nm = document.createElement('span');
 nm.className = 'cp-name'; /* R179：挂类进 uiTip 白名单（资源码面板类型名 R177 起截断省略，此前不在名单点了没反应——【有些省略号点击不显示】漏网主角） */
 nm.textContent = v.name || '（未命名）';
 // R146：类型名不折行（面板窄于内容时截断省略，绝不竖排换行）
 // R177（用户 19:18）：类型名可显示宽度统一上限——原来 flex:1 1 auto 弹性吸收，
 // 长名称一串显示几十字、短名称只显示一点；统一 max-width:150px 截断，全面板口径一致
 nm.style.cssText = 'font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1 1 auto;min-width:0;max-width:150px;';
 nm.title = v.name || '（未命名）'; // 悬停原生提示看全名（超长被截断时）
 item.appendChild(nm);
 // R146（用户 00:34）：类型名与码键之间加各自金额（橙色，与资源页价格同色）
 var _vPriceText = formatPrice(v.price);
 if (_vPriceText) {
 var _vp = document.createElement('span');
 _vp.className = 'cp-price';
 _vp.setAttribute('data-contrast-skip', 'brand-orange');
 _vp.textContent = _vPriceText;
 item.appendChild(_vp);
 } else { /* R154：无金额行保留金额槽位（空占位），¥/码键跨行对齐 */
 var _vpp = document.createElement('span');
 _vpp.className = 'price-slot-ph';
 item.appendChild(_vpp);
 }
 if (v.resourceCode && v.resourceCode.trim()) {
 // R139（用户定稿）：码按键与编辑弹窗类型列表 codeBtn 同款（row-btn+monospace+600+letter-spacing），
 // 替换 R98 浅蓝胶囊——字体样式统一用"编辑弹窗类型列表那套"；点按键复制并收起面板
 var cd = document.createElement('button');
 cd.type = 'button';
 cd.className = 'row-btn code-slot'; /* R154：码键固定槽位，跨行对齐 */
 // R144（用户 23:57）：有码=蓝底白字（参考"显示"按键配色），宽高不变
 cd.style.cssText = 'font-family:monospace;letter-spacing:1px;font-weight:600;background:var(--blue1);color:#fff;border-color:var(--blue1);';
 cd.textContent = v.resourceCode;
 /* v341 条4/5：码键在赋值文字之后再挂图标（先挂会被 textContent 覆盖），并参与【空间不够收成纯图标】 */
 try { if (window.__decorateBtn) window.__decorateBtn(cd, 'key', 5); } catch (e2) { if (window.__silent) window.__silent(e2); }
 cd.title = v.resourceCode + '（点击复制并生成新码）'; /* R179：固定宽截断后悬停 title 看全码 */
 item.appendChild(cd);
 (function (cvObj, cdEl) {
 /* v664（老板：发码放开给子账号）：权限位从【硬判超级管理员】改为 products.code——
 超级管理员照旧（__permCan 里 role==='super' 直接 true），子账号勾了【资源码与发码】就能点。 */
 if (window.__permCan && !window.__permCan('products.code')) {
 cdEl.disabled = true;
 cdEl.style.cursor = 'default';
 cdEl.title = window.__permWhy ? window.__permWhy('products.code') : '该功能未开放';
 return;
 }
 /* R221（老板 15:44 拍板・复制即换码）：点码键=发码——当前码复制给客户（60 天兑换窗口
 从本次点按起算），面板立即出新码、下方发码记录即时更新，面板不再收起 */
 cdEl.addEventListener('click', function (ev) {
 ev.stopPropagation();
 if (cdEl.disabled || window.__issueInFlight) return; /* R231 条26：防连点（发码期间锁键） */
 cdEl.disabled = true; if (window.__btnBusy) window.__btnBusy(cdEl, '发码中'); else cdEl.textContent = '发码中';
 __issueCode(cvObj, function () { renderCodePanel(variants); });
 });
 })(v, cd);
 } else {
 // R139：无码按键与类型列表 noCodeBtn 同款（row-btn 灰字、无动作），同步替换灰胶囊
 var nc = document.createElement('button');
 nc.type = 'button';
 nc.className = 'row-btn code-slot'; /* R154：无码键同槽位宽，跨行对齐 */
 // R144：无码键字体颜色参考编辑按键（var(--text-light)）
 nc.style.cssText = 'color:var(--text-light);cursor:default;';
 nc.textContent = '无资源码';
 item.appendChild(nc);
 item.style.cursor = 'default';
 }
 cpPanel.appendChild(item);
 });
 }
 renderCodePanel(p.variants);
 // R227（老板 19:40【其他页面也要同步更新】）：面板重绘函数挂到 DOM 元素上——
 // 弹窗里发新码后 __issueCode 通过 querySelectorAll('.code-picker') 找到各面板当场重绘，码键立即变新码
 codePicker.__renderCodePanel = renderCodePanel;
 codePicker.__product = p;
 // 无 variants 缓存时首次打开拉取（复用 loadVariants 的回写口径）
 // R221：每次打开都用最新缓存即时重绘——发码后新码/发码记录即时可见（不再只画一次）
 cpDisp.addEventListener('click', function () {
 if (!p.variants) {
 api('admin/variants?product_id=' + p.id).then(function (res) {
 if (res && res.ok) {
 p.variants = (res.list || []).slice();
 var _pp = (state.products || []).find(function (x) { return x.id === p.id; });
 if (_pp) _pp.variants = (res.list || []).slice();
 renderCodePanel(p.variants);
 /* v443 条14（老板反馈【有些资源按键点击了不显示】）：首次点击时面板还是空的，
 全局开合逻辑按空面板收起了；数据此刻才回来——这里补一次完整展开，不用再点第二下。 */
 /* v797（与分类下拉同一条修法，两处时序必须一致，别再各写一套）：
 原来是"搬 DOM + 切 .open"挤在同一个任务里 —— 浏览器拿不到 before-change style，
 opacity / visibility 过渡被整段跳过，这个下拉就是【啪】地出现（QA 在分类下拉上做过 rAF 逐帧采样
 + 四次受控实验定位到同一根因）。改法与展开侧逐句对齐：
 ① 容器加类 → ② 面板搬到 body（此刻在 body 上又没有 .open，= 不可见但已参与布局）
 → ③ positionCatPanel（它读 scrollHeight / getBoundingClientRect，会**强制一次样式结算**，
把"opacity:0 / max-height 已落位"这个前态钉住）→ ④ 下一帧再切 .open，淡入才从 0 正常起跑。
 ⚠ 顺序不能反：先切类后定位，前态就丢了，过渡照样不发生。
 ⚠ 别按线性估算淡入进度：实测切类后 50ms opacity 已 ≈ 0.7（缓动 cubic-bezier(.22,1,.36,1) 前段极快，
 与分类下拉同一套曲线）。判据只看"50ms 时落在 (0,1) 区间"。
 ⚠ positionCatPanel 内部对 panel 为 null 是安全返回（`if (!panel || !disp) return;`），不抛错；
 所以这里保持无条件调用（与改前一致），_cpPanel 找不到时它自己按 data-picker-id 再兜一次。 */
 if (!codePicker.classList.contains('open')) {
 codePicker.classList.add('open');
 var _cpPanel = document.querySelector('.cat-picker-panel[data-picker-id="' + codePicker.dataset.pickerId + '"]');
 if (_cpPanel && _cpPanel.parentNode !== document.body) document.body.appendChild(_cpPanel);
 if (typeof positionCatPanel === 'function') positionCatPanel(codePicker);
 if (_cpPanel) requestAnimationFrame(function () {
 if (!codePicker.classList.contains('open')) return; /* 这一帧内又被关掉了：不要把它重新打开 */
 _cpPanel.classList.add('open');
 });
 }
 }
 });
 } else {
 renderCodePanel(p.variants);
 }
 });
 // R123（用户定稿 14:59）：复制换到显示前面——显示、编辑、删除三个连在一起（与分类管理按钮排布一致）
 ops.appendChild(codePicker);
 ops.appendChild(copyBtn);
 ops.appendChild(statusBtn);
 ops.appendChild(editBtn);
 ops.appendChild(delBtn);

 row.appendChild(cb);
 row.appendChild(img);
 row.appendChild(info);
 row.appendChild(ops);
 /* R304（顺带修复 v289 存量 bug）：提取 __buildProductRow（R303）时把 R230 的骨架同位替换
 遗留在了函数尾部，而外层 forEach 也做一次同位替换——同一骨架被替换两次，第二次
 skel.parentNode 已为 null 抛 TypeError（被空 .catch 吞掉），管理页首屏只渲染出第 1 行
 +19 条骨架、无分页条（v289 原包探针实测复现）。本函数改为纯构建，插入统一由调用方
 forEach 的三分支（diff 替换/骨架替换/追加）处理。 */
 return row;
 }

 var catName = {};
 state.categories.forEach(function (c) { catName[c.id] = c.name; });

 // R303（P13）：diff 更新——后端分页、非骨架期、有现有行时只重建变化行
 var diffMode = state._backendPaged && !__reuse && !window.__adminSkelP;
 var existingMap = {};
 if (diffMode) {
 box.querySelectorAll('.product-row').forEach(function(r) {
 if (r.dataset.id) existingMap[r.dataset.id] = r;
 });
 }

 pageList.forEach(function (p, idx) {
 var existing = diffMode ? existingMap[p.id] : null;
 if (existing && existing.__pData && __adminRowEqual(existing.__pData, p)) {
 existing.dataset.idx = idx;
 delete existingMap[p.id];
 return;
 }
 var row = __buildProductRow(p, idx, catName, kw);
 row.__pData = p; /* R303（P13）：缓存数据供下次 diff 比对 */
 if (diffMode && existing) {
 existing.parentNode.replaceChild(row, existing);
 delete existingMap[p.id];
 } else if (__reuse && __skels[idx]) {
 __skels[idx].parentNode.replaceChild(row, __skels[idx]);
 } else {
 box.appendChild(row);
 }
 box.style.minHeight = '';
 });
 if (diffMode) {
 for (var _eid in existingMap) {
 var _er = existingMap[_eid];
 if (_er && _er.parentNode) _er.parentNode.removeChild(_er);
 }
 }
 /* v452：行内键是动态建的，渲染完再套一次权限锁（无权的键直接不显示，而不是点了才提示） */
 try { if (window.__applyPermUI) window.__applyPermUI(); } catch (eP) { if (window.__silent) window.__silent(eP); }
 /* R230：真实条数少于骨架数时收尾移除多余骨架（资源页同款） */
 if (__reuse) { for (var __sj = pageList.length; __sj < __skels.length; __sj++) { if (__skels[__sj] && __skels[__sj].parentNode) __skels[__sj].parentNode.removeChild(__skels[__sj]); } }

 // 渲染完成淡入，避免批量操作/筛选时内容闪动
 setTimeout(function () { var _b = document.getElementById('productList'); if (_b) { _b.classList.remove('prod-fade'); void _b.offsetWidth; _b.classList.add('prod-fade'); } }, 10);
 // 分页控件（R14：改用全站统一 .uni-pager 组件——数据统计同款胶囊样式 + 跳页输入）
 var pager = document.createElement('div');
 pager.id = 'adminPager';
 box.parentNode.insertBefore(pager, box.nextSibling);
 if (window.buildUniPager) {
 window.buildUniPager(pager, {
 page: adminPage,
 totalPages: totalPages,
 total: state._backendPaged ? (state.total || list.length) : list.length, /* v327：后端分页时用接口返回的真实总数（list.length 只是当前页条数，永远 ≤ 页容量，【共 N 件】一直显示不准） */
 unit: '条', /* v627 P6：资源单位统一【条】（老板 11-13 定稿：资源=条、统计=条、分类=个），此处原写【个】 */
 /* R239：翻页动作收口 __adminTurnPage 单点——分页条按键（onPage）走本路径 */
 onPage: __adminTurnPage
 });
 } else if (totalPages > 1) {
 // 兜底：公共组件缺失时退回原方块样式（不应发生）
 var prev = document.createElement('button');
 prev.textContent = '上一页';
 prev.style.cssText = 'padding:6px 14px;border:1px solid var(--border,#ddd);background:var(--card-bg,#fff);color:var(--text,#222);border-radius:8px; /* v293（用户 10-04 02:14）：054圆角统一→6px不在5档阶梯，改8px跟全站最小档统一 */ cursor:pointer;font-size: 14px;';
 window.__setPagerDisabled(prev, adminPage === 1); // v297（用户 10-04 02:14）：C-242 翻页置灰走公共函数
 prev.onclick = function () { if (adminPage > 1) { adminPage--; if (state._backendPaged) loadProducts(); else renderProducts(); } };
 pager.appendChild(prev);
 var info = document.createElement('span');
 info.textContent = '第 ' + adminPage + ' 页，共 ' + totalPages + ' 页，' + (state._backendPaged ? (state.total || list.length) : list.length) + ' 条'; /* v627 P6：半角【N / M（共X件）】改中文句式；单位按老板定稿改【条】（资源=条、统计=条、分类=个） */
 info.style.cssText = 'color:var(--text-light,#666);font-size: 14px;';
 pager.appendChild(info);
 var next = document.createElement('button');
 next.textContent = '下一页';
 next.style.cssText = 'padding:6px 14px;border:1px solid var(--border,#ddd);background:var(--card-bg,#fff);color:var(--text,#222);border-radius:8px; /* v293（用户 10-04 02:14）：054圆角统一→6px不在5档阶梯，改8px跟全站最小档统一 */ cursor:pointer;font-size: 14px;';
 window.__setPagerDisabled(next, adminPage === totalPages); // v297（用户 10-04 02:14）：C-242 翻页置灰走公共函数
 next.onclick = function () { if (adminPage < totalPages) { adminPage++; if (state._backendPaged) loadProducts(); else renderProducts(); } };
 pager.appendChild(next);
 }

 updateBatchBar();
 if (window.__btnFit) { window.__btnFit(); setTimeout(function () { try { window.__btnFit(); } catch (e) { if (window.__silent) window.__silent(e); } }, 130); } /* v330 条18 + v369 条1：渲染后跑一次；布局晚定（字体/网格列宽就位）后再补跑一次，防止【量宽时没溢出、落位后溢出】漏收图标化 */
 }

 // ---------- 复制资源 ----------
 function copyProduct(p) {
 showConfirm('复制资源', '复制出一条相同内容，状态设为隐藏', function (closeConfirm) {
 var newProduct = {
 cid: p.cid,
 // R155（用户 19:36）：复制=全量复制——title 原样（去掉【（副本）】后缀）、sort 保持原值（不再排到末尾）、
 // is_hidden 照抄；与原资源唯一差异=is_online 隐藏。
 title: p.title || '未命名',
 desc: p.desc || '',
 detail: p.detail || '',
 img: p.img || '',
 detailImages: p.detailImages || [],
 detailVideos: p.detailVideos || [],
 contactUrl: p.contactUrl || '',
 /* v8xx（老板：专属客服「自定义弹窗」）：复制必须是真·全量复制（R155 的口径）——
    只带 contactUrl 不带开关，后端会按"带了客服链接 = 老口径"推断成 contact_custom=1，
    而 contactQr 又没带过来，副本的弹窗就会从「原资源那张专属码」变成「占位灰块」；
    只带开关不带 qr 同理。所以 6 个客服字段一起抄，副本与原件一字不差。
    ⚠ copyProduct 走的是 POST 新建，老板要求新建默认关 —— 那是**手工新增**的默认值，
      复制是照抄原件（原件关着，副本也关着；原件开着，副本也开着），两条口径不冲突。 */
 contactQr: p.contactQr || '',
 contactCustom: Number(p.contactCustom) === 1 ? 1 : 0,
 contactTitle: p.contactTitle || '',
 contactSub: p.contactSub || '',
 contactBtn: p.contactBtn || '',
 price: p.price || 0,
 // R137（用户 18:14）：复制补齐定时显示/隐藏时间——此前漏传，副本定时信息丢失
 schedule_on: p.schedule_on || null,
 schedule_off: p.schedule_off || null,
 variants: p.variants ? JSON.parse(JSON.stringify(p.variants)) : [],
 is_online: false,
 is_hidden: p.is_hidden ? 1 : 0,
 sort: p.sort || 0
 };
 api('admin/products', { method: 'POST', body: JSON.stringify(newProduct) }).then(function (res) {
 closeConfirm();
 if (res && res.ok) {
 var _vs = newProduct.variants || [], _chain = Promise.resolve(), _newId = res.id, _fail = 0;
 _vs.forEach(function (v) {
 _chain = _chain.then(function () {
 // R137（用户 18:14）：复制类型补齐 bindLimit（绑定上限）——此前漏传，复制后一律归 1
 return api('admin/variants', { method: 'POST', body: JSON.stringify({
 productId: _newId, name: v.name, title: v.title || '', desc: v.desc || '', img: v.img || '', video: v.video || '',
 contactUrl: v.contactUrl || '', price: v.price || 0, sort: v.sort || 0,
 resourceCode: v.resourceCode || '', resourceContent: v.resourceContent || '', isHidden: v.isHidden || 0,
 bindLimit: Math.max(1, parseInt(v.bindLimit, 10) || 1)
 }) }).then(function (r2) { if (!r2 || !r2.ok) _fail++; return r2; }).catch(function () { _fail++; });
 });
 });
 _chain.then(function () {
 clearCache();
 // R178：本地即时插入副本（隐藏状态），后台静默同步；不再 loadProducts() 全量重拉
 state.products.push({ id: _newId, cid: newProduct.cid, title: newProduct.title, desc: newProduct.desc || '',
 detail: newProduct.detail || '', img: newProduct.img || '',
 detailImages: (newProduct.detailImages || []).slice(), detailVideos: (newProduct.detailVideos || []).slice(),
 contactUrl: newProduct.contactUrl || '', price: newProduct.price || 0,
 /* v8xx：本地副本同样补齐客服 6 项（否者不刷新页面再点开编辑器，客服那行显示的是空的） */
 contactQr: newProduct.contactQr || '', contactCustom: newProduct.contactCustom ? 1 : 0,
 contactTitle: newProduct.contactTitle || '', contactSub: newProduct.contactSub || '',
 contactBtn: newProduct.contactBtn || '',
 is_online: 0, is_hidden: 1, schedule_on: newProduct.schedule_on || '', schedule_off: newProduct.schedule_off || '',
 sort: newProduct.sort || 0, variants: (_vs || []).map(function (v) { return Object.assign({}, v); }) });
 renderProducts(); refreshCatCnts(); silentSyncProducts();
 if (_fail) toast('资源已复制，但有 ' + _fail + ' 个类型复制失败，请检查新资源的类型列表', 'error');
 }).catch(function () { clearCache(); silentSyncProducts(); });
 toast('已复制，默认隐藏', 'success');
 } else {
 toast(res.msg || '复制失败', 'error');
 }
 __inflight[action] = false; }).catch(function () { closeConfirm(); toast('复制失败，请重试', 'error'); });
 });
 }

 // ---------- 拖拽排序 ----------
 function reorderProducts(draggedId, targetId) {
 var fromIdx = state.products.findIndex(function (p) { return p.id === draggedId; });
 var toIdx = state.products.findIndex(function (p) { return p.id === targetId; });
 if (fromIdx === -1 || toIdx === -1) return;
 /* v637（QA P1）：排序保存期间不并发处理新的拖动——两次拖动叠在一起会互相覆盖对方的 sort。
 但这不能变成【拖了没反应】：期间收到的拖动记下来，等这一轮存完（数据已刷新）立刻补上。 */
 if (window.__reorderBusy) { window.__pendingReorder = [draggedId, targetId]; return; }
 window.__reorderBusy = true;
 /* v387 A2：重排前先记各行旧位置，渲染后让所有行弹簧滑到新位（其余行让位不再瞬跳） */
 var _listEl = document.getElementById('productList');
 var _flip = (window.__motion && __motion.flipSnap && _listEl) ? __motion.flipSnap(_listEl, '.product-row') : null;
 var item = state.products.splice(fromIdx, 1)[0];
 state.products.splice(toIdx > fromIdx ? toIdx - 1 : toIdx, 0, item);
 __stateGen = (__stateGen || 0) + 1; /* v637：本地顺序又变了，在途的旧同步结果不许再覆盖它 */
 // v294（用户 10-04 02:14）：117 拖拽排序加保存中提示
 toast('正在保存排序', 'info');
 /* v637（QA P1）：这里以前把当前页每一条的全量字段（20 个）整体 PUT 回去，而且请求体里不带 updated_at
 —— 服务端 v294 的乐观锁（clientUpdatedAt !== dbUpdatedAt → 409）被整体绕过。
 实测：B 改了某条资源的简介 → A 用打开页面时的旧数据拖一次排序 → 200 成功，简介被安静地还原成旧值；
 拖一次等于把当前页 20 条的标题/简介/详情/价格/状态全部回滚，用户毫不知情。
 现在只发排序真正需要的两个字段 { sort, updated_at }：
 ・ 后端 v587 起 PUT 已是【传什么更新什么】，不传的字段不会被动（已核对 products/[id].js 的 FIELD_MAP）；
 ・ 带上 updated_at，乐观锁立刻恢复作用——别人改过就 409，而不是被覆盖。
 冲突时的处置见下方 Promise.all（明确告知 + 按服务端最新顺序刷新列表）。 */
 var _conflict = 0;
 var updates = state.products.map(function (p, i) {
 p.sort = i + 1;
 return api('admin/products/' + p.id, {
 method: 'PUT',
 body: JSON.stringify({ sort: p.sort, updated_at: p.updated_at || '' })
 }).then(function (r) {
 if (r && (r._status === 409 || (r.ok === false && /已被修改/.test(String(r.msg || ''))))) _conflict++;
 return r;
 }).catch(function () { return { ok: false }; });
 });
 Promise.all(updates).then(function (results) {
 var hasErr = results.some(function (r) { return !r || !r.ok; });
 /* 解锁：保存/刷新期间被挡下的那次拖动，在这里补做（dropQueue=true 表示列表正在整体刷新，丢掉不补） */
 var _unlock = function (dropQueue) {
 window.__reorderBusy = false;
 var q = window.__pendingReorder;
 window.__pendingReorder = null;
 if (q && !dropQueue) { try { reorderProducts(q[0], q[1]); } catch (eQ) { if (window.__silent) window.__silent(eQ); } }
 };
 if (_conflict > 0) {
 /* 有人在你拖之前改过这份数据：不解释成【保存失败】，也不假装成功 */
 toast('排序已被其他账号修改', 'warning');
 try { if (typeof window.__reloadAdminProducts === 'function') window.__reloadAdminProducts(); else __syncProductsNow(); } catch (eR) { if (window.__silent) window.__silent(eR); }
 renderProducts();
 try { if (_flip) _flip(); } catch (e) { if (window.__silent) window.__silent(e); }
 _unlock(true);
 return;
 }
 if (hasErr) {
 toast('排序保存失败，请重试', 'error'); // v294：088 拖拽排序失败提示
 renderProducts();
 try { if (_flip) _flip(); } catch (e) { if (window.__silent) window.__silent(e); }
 _unlock(true);
 return;
 }
 /* v330 条8：排序已就地生效（列表即刻为新顺序），不再弹成功提示条 */
 renderProducts();
 try { if (_flip) _flip(); } catch (e) { if (window.__silent) window.__silent(e); } /* v387 A2：FLIP 弹簧让位 */
 /* 排序写库后每条 updated_at 都变了：拉一次最新数据把新时间戳取回来，
 【取回来之后】才解锁——否则紧接着的第二次拖动会拿旧时间戳去比对，
 被服务端判成【别人改过】，用户明明只拖了两下却收到冲突提示。 */
 try {
 Promise.resolve(__syncProductsNow()).then(function () { _unlock(); }).catch(function () { _unlock(); });
 } catch (eS) { if (window.__silent) window.__silent(eS); _unlock(true); }
 }).catch(function () { window.__reorderBusy = false; }); /* 兜底解锁：无论成败都不能把拖动永久锁死 */
 }

// 更新批量操作栏状态
function updateBatchBar() {
 var checks = document.querySelectorAll('.row-check:checked');
 var count = checks.length;
 var bar = document.getElementById('batchBar');
 var countEl = document.getElementById('batchCount');
 var selectAll = document.getElementById('selectAll');
 /* v626 C1（老板 11-13）：批量条原来挂在 .toolbar 里，sticky 会被 .toolbar 自身的高度困住，
 滚到列表中部就跟着工具栏一起走掉。这里把它挪到列表容器下（同级、紧挨 #productList 之前），
 视觉位置不变，但包含块变成整块列表面板，吸顶才能一直生效。已挪过就不重复挪。 */
 try {
 var _pl = document.getElementById('productList');
 if (bar && _pl && _pl.parentNode && bar.parentNode !== _pl.parentNode) {
 _pl.parentNode.insertBefore(bar, _pl);
 }
 } catch (e1) { if (window.__silent) window.__silent(e1); }
 countEl.textContent = count;
 /* v626 C3（老板 11-13）：批量条文案改为【已选 N 条（本页）／共 M 条】——
 M 取当前筛选下的真实总数（renderProducts 里算好的 state._viewTotal，与分页条【共 N 件】同口径），
 只显示、不做跨页选中。 */
 var totalEl = document.getElementById('batchTotal');
 if (totalEl) {
 totalEl.textContent = (typeof state._viewTotal === 'number')
 ? state._viewTotal
 : (state._backendPaged ? (state.total || (state.products || []).length) : (state.products || []).length);
 }
 window.__setBatchBar(bar, count > 0); /* v370 条2：精确高度平滑展开，把下方列表缓缓推下 */
 try { window.__btnFit && window.__btnFit(); } catch (e) { if (window.__silent) window.__silent(e); } /* v336 条145：批量条显示后补跑按钮瘦身（显示前宽度为 0 会跳过） */
 var allChecks = document.querySelectorAll('.row-check');
 selectAll.checked = allChecks.length > 0 && count === allChecks.length;
 }

 // 批量操作
 var __batchBusy = false;
 var __inflight = {}; /* v336 条26：在途请求集合——同一动作未回来前再点直接忽略 */
 /* v349：防重标记必须在【所有出口】复位。
 原实现只在【复制】和【改分类成功】两处复位 —— 取消选中、批量显示、批量隐藏、批量修改价格、
 批量删除 只要点过一次，标记就永久为 true，之后再点按钮完全静默无反应（连提示都没有），
 改分类弹窗点叉取消也会锁死。现统一：动作一旦派发（弹出确认框或发出请求）就立即解除防重。 */
 function __bDone(a) { __inflight[a] = false; }
 function batchAction(action) {
 // v294（用户 10-04 02:14）：114 批量操作按钮加忙碌态
 if (__batchBusy) return;
 if (__inflight[action]) return; __inflight[action] = true; 
 /* v336 条139：批量操作本地即时生效（点了立刻变），失败按快照回滚——与删除分支同一套口径 */
 var __preSnapshot = JSON.stringify(state.products || []);
 if (action === 'clearSel') { state.prodSelected = {}; document.querySelectorAll('.row-check').forEach(function (cb) { cb.checked = false; }); var _sa = document.getElementById('selectAll'); if (_sa) _sa.checked = false; updateBatchBar(); __bDone(action); return; } var ids = Array.from(document.querySelectorAll('.row-check:checked')).map(function (cb) { return Number(cb.dataset.id); });
 if (ids.length === 0) { __bDone(action); return; }
 var actionNames = { online: '批量显示', offline: '批量隐藏', delete: '批量删除', changeCat: '批量修改分类', changePrice: '批量修改价格' };
 var msgs = {
 online: '共 ' + ids.length + ' 个资源，显示后重新出现',
 offline: '共 ' + ids.length + ' 个资源，隐藏后不再显示',
 delete: '确定删除选中的 ' + ids.length + ' 个资源？其类型和统计数据也会一并删除；删除后进【回收站点】保留 60 天，可恢复。'
 };

 // 改分类：弹出分类下拉选择
 if (action === 'changeCat') {
 var select = document.getElementById('batchCatSelect');
 buildCatPicker(document.getElementById('batchCatPicker'), select,
 document.getElementById('batchCatDisplay'), document.getElementById('batchCatPanel'),
 Number(select.value) || 0, { allowUncategorized: true, }); /* R215 条5：批量移动同步恢复二级【全部】 */
 __bDone(action); /* v349：弹窗已打开即可解除防重（用户取消也不会锁死按钮） */
 document.getElementById('batchCatMask').classList.add('open'); if (!document.getElementById('batchCatMask')._bm) { document.getElementById('batchCatMask')._bm = 1; document.getElementById('batchCatMask').addEventListener('click', function (e) { if (e.target === this) { this.classList.remove('open'); try { this.querySelectorAll('video').forEach(function (v) { v.pause(); }); } catch (e) { if (window.__silent) window.__silent(e); } } }); } /* R217：恢复点外关闭（R215 误删） */
 // 确认按钮事件（只绑定一次）
 var okBtn = document.getElementById('batchCatOk');
 okBtn.onclick = function () {
 var newCid = Number(select.value);
 if (isNaN(newCid)) { toast('请选择资源分类', 'error'); return; }
 document.getElementById('batchCatMask').classList.remove('open');
 var _catText = document.querySelector('#batchCatDisplay .cpd-text').textContent;
 showConfirm('批量修改分类', '共 ' + ids.length + ' 个资源，改完立即生效', function (closeConfirm) {
 api('admin/batch', { method: 'POST', body: JSON.stringify({ ids: ids, action: 'changeCat', cid: newCid }) }).then(function (res) {
 closeConfirm();
 if (res && res.ok) {
 toast('已改分类 ' + res.count + ' 项', 'success');
 /* v336 条139：本地已在请求前即时生效，此处只做后台静默对账 */ silentSyncProducts();
 }
 else toast(res.msg || '操作失败', 'error');
 __inflight[action] = false; }).catch(function () { closeConfirm(); __bDone(action); toast(window.T('netFail'), 'error'); }); // v294：087 网络提示统一 // v298（用户 10-04 20:30）：修复 v297 注释笔误致语法错误 // v349：失败也要解除防重
 });
 };
 return;
 }

 // 改价格：弹出价格输入
 if (action === 'changePrice') {
 __bDone(action); /* v349：输入框已弹出即可解除防重（用户取消也不会锁死按钮） */
 showInput('批量修改价格', '输入新价格（数字，0表示免费）', '请输入新价格', function (priceInput) {
 if (priceInput === null || priceInput === '') return;
 var newPrice = Number(priceInput);
 if (isNaN(newPrice) || newPrice < 0) { toast('请输入有效的价格', 'error'); return; }
 showConfirm('批量修改价格', '共 ' + ids.length + ' 个资源，改完立即生效', function (closeConfirm) {
 api('admin/batch', { method: 'POST', body: JSON.stringify({ ids: ids, action: 'changePrice', price: newPrice }) }).then(function (res) {
 closeConfirm();
 if (res && res.ok) {
 toast('已改价格 ' + res.count + ' 项', 'success');
 /* v336 条139：本地已在请求前即时生效 */ silentSyncProducts();
 }
 else toast(res.msg || '操作失败', 'error');
 }).catch(function () { closeConfirm(); __bDone(action); toast(window.T('netFail'), 'error'); }); // v294：087 网络提示统一 // v298（用户 10-04 20:30）：修复 v297 注释笔误致语法错误 // v349：失败也要解除防重
 });
 });
 return;
 }

 /* v546b（老板：批量删除按【立即删 + 撤销走恢复接口】改）——
 原实现是【先本地消失、10 秒后才真发请求】，提示却已经写【已删除】。实测：删 19 条后 3 秒刷新，
 19 条全回来（请求还没发），用户以为删了其实没删。
 现在改成：立刻发删除请求 → 成功才提示【已删除】 → 撤销时逐条调回收站点恢复接口。
 这样即使马上刷新/关页，删除也是真落了库。 */
if (action === 'delete') {
 var _runDelete = function () {
 var _snap = (state.products || []).slice();
 /* v664：记下【被删的整条数据 + 原位置】，撤销/部分失败时按原位放回（与单条删除同口径） */
 var _want = {}, _picked = [];
 (ids || []).forEach(function (x) { _want[String(x)] = true; });
 (state.products || []).forEach(function (p, i) {
 if (_want[String(p.id)]) { _picked.push({ p: p, idx: i }); delete _want[String(p.id)]; }
 });
 /* ① 先立墓碑（N 个 id 一起）：DELETE 一发出，任何晚到的旧快照都画不回这些行 */
 ids.forEach(function (id) { __tombMark(id); });
 /* ② 数据与 DOM 同一帧摘掉——不等接口、也不靠后续整表重画（原来要等接口回来才 silentSync 重画，
 期间一条在途 GET 落地就把整批行铺回来，用户看到【删了又回来】） */
 applyBatchLocal('delete', ids);
 __batchRemoveRows(ids);
 try { if (typeof updateBatchBar === 'function') updateBatchBar(); } catch (e0) { if (window.__silent) window.__silent(e0); }
 if (!document.querySelector('#productList .product-row')) renderProducts();
 api('admin/batch', { method: 'POST', body: JSON.stringify({ ids: ids, action: action }) }).then(function (res) {
 if (res && res.ok) {
 clearCache();
 __undoable(
 '已删除 ' + ids.length + ' 个资源，回收站点可找回',
 function () { silentSyncProducts(); },
 function () {
 /* v664：撤销走乐观——先按原位置放回（按 id 去重），再逐条调回收站点恢复接口；
 恢复失败的那几条重新立墓碑收回，并提示去回收站点手动恢复 */
 ids.forEach(function (id) { __tombDrop(id); });
 __batchRestoreRows(_picked, ids);
 var _failIds = [];
 var _seq = Promise.resolve();
 ids.forEach(function (id) {
 _seq = _seq.then(function () {
 return api('admin/recycle', { method: 'POST', body: JSON.stringify({ op: 'restore', kind: 'product', id: id }) })
 .then(function (r) { if (!r || !r.ok) _failIds.push(id); })
 .catch(function () { _failIds.push(id); });
 });
 });
 _seq.then(function () {
 clearCache();
 if (_failIds.length) {
 _failIds.forEach(function (id) {
 __tombMark(id); /* 没恢复成功的：服务器侧仍是已删，行不画回来 */
 state.products = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 });
 try { refreshCatCnts(); } catch (e1) { if (window.__silent) window.__silent(e1); }
 renderProducts();
 toast('有 ' + _failIds.length + ' 个资源恢复失败，请前往【回收站点】手动恢复', 'error');
 } else {
 toast('已恢复 ' + ids.length + ' 个资源', 'success');
 }
 silentSyncProducts();
 });
 }
 );
 /* 删除成功后立刻静默对账一次：只负责【补位 + 总数/分类计数对齐】，不负责让行消失 */
 silentSyncProducts();
 } else {
 /* 部分失败：接口 409 会带回 missingIds（这些资源本来就已经不在了＝算删成功）。
 其余的解墓碑按原位放回，行留在原地；只对【真删成功】的那几条保留墓碑 */
 var _missList = (res && res.missingIds) || [];
 var _miss = {};
 _missList.forEach(function (x) { _miss[String(x)] = true; });
 var _restoreIds = ids.filter(function (id) { return !_miss[String(id)]; });
 _restoreIds.forEach(function (id) { __tombDrop(id); });
 if (_restoreIds.length) __batchRestoreRows(_picked, _restoreIds);
 else { state.products = _snap; renderProducts(); }
 toast((res && res.msg) || '批量删除失败', 'error');
 }
 }).catch(function () {
 /* 网络异常：一条都没删成 → 解墓碑 + 按原位放回（行留在原地，不删半截） */
 toast(window.T('netFail'), 'error');
 ids.forEach(function (id) { __tombDrop(id); });
 __batchRestoreRows(_picked, ids);
 });
 };
 __bDone(action); /* v349：已派发即解除防重 */
 /* v626 C2（老板 11-13）：删除一律先确认——原【超过 10 条才确认，10 条以内直接删】的条数判断已去掉，
 处置一律 showConfirm（文案沿用上方 msgs.delete，未改措辞）。 */
 showConfirm(actionNames[action], msgs[action], function (closeConfirm) { closeConfirm(); _runDelete(); });
 return;
}

 showConfirm(actionNames[action], msgs[action], function (closeConfirm) {
 api('admin/batch', { method: 'POST', body: JSON.stringify({ ids: ids, action: action }) }).then(function (res) {
 closeConfirm();
 if (res && res.ok) {
 toast(actionNames[action] + '完成：成功 ' + res.count + ' 项', 'success');
 clearCache();
 // 性能修复（批量操作点确定后 1-2 秒才反应）：原先成功后调 loadProducts() 全量重拉接口
 // + 整表重渲染，网络往返期间界面毫无反馈；现改为本地即时更新 + 立即渲染（毫秒级），
 // 后台再静默同步一次，保证数据一致的同时操作反馈即时可见
 applyBatchLocal(action, ids); renderProducts(); silentSyncProducts();
 } else {
 __bDone(action); /* v637：失败也要解除防重，否则【已不存在/无权限】之后按钮永久点不动 */
 toast(res.msg || '操作失败', 'error');
 }
 }).catch(function () { closeConfirm(); __bDone(action); toast(window.T('netFail'), 'error'); }); // v294：087 网络提示统一 // v298（用户 10-04 20:30）：修复 v297 注释笔误致语法错误 // v349：失败也要解除防重
 });
 }

 // 批量更新资源字段（逐个调用 PUT API）
 // ---------- 性能：批量操作本地即时更新（乐观 UI）+ 后台静默同步 ----------
 function applyBatchLocal(action, ids, extra) {
 var idSet = {};
 ids.forEach(function (i) { idSet[Number(i)] = true; });
 __stateGen = (__stateGen || 0) + 1; /* v637：本地数据变了，在途的旧同步结果不许覆盖它 */
 if (action === 'delete') {
 state.products = state.products.filter(function (p) { return !idSet[p.id]; });
 state.prodSelected = {};
 document.querySelectorAll('.row-check').forEach(function (cb) { if (idSet[Number(cb.dataset.id)]) cb.checked = false; });
 } else {
 state.products.forEach(function (p) {
 if (!idSet[p.id]) return;
 if (action === 'online') { p.is_online = 1; p.is_hidden = 0; }
 else if (action === 'offline') { p.is_online = 0; p.is_hidden = 0; }
 else if (action === 'changeCat' && extra) p.cid = Number(extra.cid);
 else if (action === 'changePrice' && extra) p.price = Number(extra.price);
 });
 }
 try { refreshCatCnts(); } catch (e) { if (window.__silent) window.__silent(e); }
}

/* ===== v664：批量删除的【一次摘行】+【按 id 去重放回】两个小工具 =====
 与单条删除同一套口径（墓碑挡住晚到的旧快照，DOM 同一帧摘掉，不等接口、不靠整表重画）。 */
function __batchRemoveRows(ids) {
 var idSet = {}, i;
 ids.forEach(function (x) { idSet[String(x)] = true; });
 var rows = document.querySelectorAll('#productList .product-row[data-id]');
 var n = 0;
 for (i = 0; i < rows.length; i++) {
 if (idSet[String(rows[i].dataset.id)] && rows[i].parentNode) { rows[i].parentNode.removeChild(rows[i]); n++; }
 }
 return n;
}
/* picked: [{p: 资源对象, idx: 原位置}]；restoreIds: 这次要放回的 id（部分失败时只放回失败那几条） */
function __batchRestoreRows(picked, restoreIds) {
 var want = {}, drop = {};
 (restoreIds || []).forEach(function (x) { want[String(x)] = true; });
 var add = (picked || []).filter(function (it) { return want[String(it.p.id)]; });
 add.forEach(function (it) { drop[String(it.p.id)] = true; });
 /* 先按 id 去重再插：旧实现直接 splice，若删后有条在途快照已把该条塞回 state.products，
 撤销就会插出两条一模一样的行 */
 var cur = (state.products || []).filter(function (x) { return !drop[String(x.id)]; });
 add.sort(function (a, b) { return a.idx - b.idx; }).forEach(function (it) {
 cur.splice(Math.min(it.idx, cur.length), 0, it.p);
 });
 state.products = cur;
 __stateGen = (__stateGen || 0) + 1;
 try { refreshCatCnts(); } catch (e) { if (window.__silent) window.__silent(e); }
 renderProducts();
}
 // 静默同步：不转圈、不打断当前操作，仅在后台拉一次最新数据校正本地状态（防多端编辑漂移）
 var __silentSyncT = 0;
 /* v637：本地数据版本号。请求在途期间本地又改过（比如又拖了一次），先发出去的那份响应回来时
 已经过时——不拦住它就会把新顺序/新 updated_at 覆盖回旧的（实测：连拖两下，界面回跳到上一版顺序）。 */
 var __stateGen = 0;
 /* v637（QA P1）：拆成【立即同步】+【防抖同步】两个入口。
 拖拽排序成功后必须立刻把每条的最新 updated_at 拿回来——否则下一次拖动会用自己那份旧时间戳
 去比对，被服务端判成【别人改过】而误报冲突。 */
 function __syncProductsNow() {
 /* v333 修：原来直接 api('admin/products') 不带任何参数 —— 后端【不传 page_size = 返回全部】，
 于是增删改之后 600ms，列表会突然从【第 3 页 20 条】变成【全部几百条】，而分页条还是旧页码。
 现改为带上与当前列表完全一致的页码/每页条数/搜索/筛选，并同步总数与页数。 */
 var _kw = (document.getElementById('adminSearch').value || '').trim();
 var _cat = document.getElementById('filterCat').value;
 var _st = document.getElementById('filterStatus').value;
 var _qs = '?page=' + adminPage + '&page_size=' + ADMIN_PAGE_SIZE;
 if (_kw) _qs += '&kw=' + encodeURIComponent(_kw);
 if (_cat && _cat !== '0') _qs += '&cid=' + encodeURIComponent(_cat);
 if (_st) _qs += '&status=' + encodeURIComponent(_st);
 /* v637：返回 Promise——拖拽排序要等这份最新数据（含新的 updated_at）回来才解锁下一次拖动 */
 var __gen = __stateGen || 0;
 return api('admin/products' + _qs).then(function (res) {
 if (!res || !res.ok) return;
 if (__gen !== (__stateGen || 0)) return; /* 这份结果是本地更早那次改动的快照，丢掉（已被新数据取代） */
 state.products = __tombStrip(res.list || []); /* v651：静默同步晚于删除返回时，墓碑剔除已删资源，别把行画回来 */
 if (res.total_pages !== undefined) {
 state.totalPages = res.total_pages || 1;
 state.total = res.total || 0;
 state._backendPaged = true;
 /* 静默同步拿到的就是当前这一份查询的最新结果 —— 顺手更新内存缓存，
 否则下次翻回来还会先渲染改动前的旧数据。 */
 try {
 var _k = __adminProductCacheKey(adminPage, _kw, _cat, _st);
 __adminProductCache[_k] = {
 products: state.products,
 totalPages: state.totalPages,
 total: state.total,
 _backendPaged: state._backendPaged,
 timestamp: Date.now()
 };
 } catch (e2) { if (window.__silent) window.__silent(e2); }
 }
 renderProducts();
 }).catch(function () {});
 }
 function silentSyncProducts() {
 clearTimeout(__silentSyncT);
 __silentSyncT = setTimeout(__syncProductsNow, 600);
 }

 // R178（用户 19:20 评论⑦扩展到全系统）：分类静默同步——本地即时更新后 600ms 防抖重拉一次，
 // 与服务器对账（loadCategories 本身无 loading 态，用户无感知）
 var __silentCatT = null;
 function silentSyncCategories() {
 clearTimeout(__silentCatT);
 __silentCatT = setTimeout(function () { if (typeof loadCategories === 'function') loadCategories(); }, 600);
 }



 /* ===== v330 条26：全系统"后悔时间"统一 10 秒 =====
 范式：视觉上立刻删除（乐观删），10 秒后才真正提交；期间底部撤销条可一键复原。
 撤销 = 取消待提交（服务端还没删），零数据丢失；真删失败自动回滚并红字提示。 */
 var UNDO_MS = 10000;
 function __undoable(label, commitFn, undoFn) {
 var timer = setTimeout(function () { try { commitFn(); } catch (e) { if (window.__silent) window.__silent(e); } }, UNDO_MS);
 try {
 window.uiToast(label, 'success', function () {
 clearTimeout(timer);
 try { if (undoFn) undoFn(); } catch (e) { if (window.__silent) window.__silent(e); }
 });
 } catch (e) { clearTimeout(timer); try { commitFn(); } catch (e2) { if (window.__silent) window.__silent(e2); } } /* toast 异常：不留悬空，直接提交 */
 }

 function delProduct(id) {
 var p = (state.products || []).filter(function (x) { return x.id === id; })[0];
 if (!p) return;
 var _idx = state.products.indexOf(p);
 var _delRow = document.querySelector('#productList [data-id="' + id + '"]');
 /* v651：先立墓碑再动 DOM——墓碑挡住【在途旧快照把行画回来】，DOM 立刻移除保证点击即有反应。
 顺序很关键：墓碑必须在任何 await/渲染之前就位，否则那条在途 GET 回来时还能把行铺回去。 */
 __tombMark(id);
 /* v637 同款：本地数据已变，在途的静默同步结果作废（否则它会把删除前的快照覆盖回来） */
 __stateGen = (__stateGen || 0) + 1;
 /* 乐观删：从数据源与 DOM 同步移除（同一帧完成，不等接口、不靠后续整表刷新补救） */
 state.products = (state.products || []).filter(function (x) { return x.id !== id; });
 if (state.prodSelected) { try { delete state.prodSelected[id]; } catch (e1) { if (window.__silent) window.__silent(e1); } }
 if (_delRow && _delRow.parentNode) _delRow.parentNode.removeChild(_delRow);
 try { refreshCatCnts(); } catch (e) { if (window.__silent) window.__silent(e); }
 try { if (typeof updateBatchBar === 'function') updateBatchBar(); } catch (e2) { if (window.__silent) window.__silent(e2); }
 /* 删掉的是本页最后一条时，同步把空态/分页画对（不等接口回来） */
 if (!document.querySelector('#productList .product-row')) renderProducts();
 /* v546b：与批量删除同口径——立刻落库，撤销走回收站点恢复。
 原来也是【本地先消失、10 秒后才发 DELETE】，中途刷新就白删（提示却已写【已删除】）。 */
 api('admin/products/' + id, { method: 'DELETE' }).then(function (res) {
 if (res && res.ok) {
 clearCache();
 __undoable(
 '已删除【' + (p.title || '未命名') + '】，回收站点可找回',
 function () { silentSyncProducts(); },
 function () {
 /* v651：撤销也走乐观——点下去行立刻回到原位（恢复接口 1.5~2s，不能让用户点完啥也不动），
 接口失败才把行收回并提示（那说明服务器侧确实还是【已删】）。 */
 __tombDrop(id);
 /* v651：先按 id 去重再插入。旧实现直接 splice 放回，若删后有条在途快照已把该条塞回 state.products，
 就会插出两条一模一样的行（实测撤销后 21 条、其中一条重复）。 */
 var _cur3 = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 _cur3.splice(Math.min(_idx, _cur3.length), 0, p);
 state.products = _cur3;
 try { refreshCatCnts(); } catch (e0) { if (window.__silent) window.__silent(e0); }
 renderProducts();
 api('admin/recycle', { method: 'POST', body: JSON.stringify({ op: 'restore', kind: 'product', id: id }) })
 .then(function (r2) {
 if (r2 && r2.ok) {
 clearCache();
 toast('已恢复 ' + (p.title || '未命名'), 'success');
 silentSyncProducts(); /* 撤销后与服务器对账：总数/分页/分类计数回到真实值 */
 } else {
 /* 恢复没成功：服务器侧仍是【已删】——把行收回、重新立墓碑，提示手动去回收站点恢复 */
 __tombMark(id);
 state.products = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 try { refreshCatCnts(); } catch (e1) { if (window.__silent) window.__silent(e1); }
 renderProducts();
 toast((r2 && r2.msg) || '恢复失败，请手动恢复', 'error');
 }
 })
 .catch(function () {
 __tombMark(id);
 state.products = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 try { refreshCatCnts(); } catch (e1) { if (window.__silent) window.__silent(e1); }
 renderProducts();
 toast('恢复失败，请手动恢复', 'error');
 });
 }
 );
 /* v651：删除成功后立刻静默对账一次——把本页空出的坑位由下一页资源补上，总数/分类计数同步为真实值。
 行的移除在前面已经同步完成，这次请求只负责【补位】，不再承担【让行消失】的职责。 */
 silentSyncProducts();
 } else {
 toast((res && res.msg) || '删除失败', 'error');
 __tombDrop(id); /* v651：删除失败——解除墓碑 */
 var _cur = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 _cur.splice(Math.min(_idx, _cur.length), 0, p);
 state.products = _cur; renderProducts(); /* 真删失败 → 回滚 */
 }
 }).catch(function () {
 toast(window.T('delFail'), 'error');
 __tombDrop(id); /* v651：网络异常——解除墓碑并回滚 */
 var _cur2 = (state.products || []).filter(function (x) { return String(x.id) !== String(id); });
 _cur2.splice(Math.min(_idx, _cur2.length), 0, p);
 state.products = _cur2; renderProducts();
 });
}

 // 显示/隐藏直接切换：online=显示 / offline=隐藏（带完整数据，后端为全量更新）
 // 显示/隐藏直接切换：online=显示 / offline=隐藏（乐观更新：点击立即生效，管理页异步保存）
 var __productStatusBusy = false;
 function setProductStatus(id, status) {
 if (__productStatusBusy) return;
 var target = state.products.filter(function (p) { return p.id === id; })[0];
 if (!target) return;
 var cur = (target.is_online && !target.is_hidden) ? 'online' : 'offline';
 if (cur === status) return;
 __productStatusBusy = true;
 var prevOnline = target.is_online, prevHidden = target.is_hidden;
 // 立即在本地生效并重渲染，保证“点击即响应”（显示=资源页可见，隐藏=不可见）
 target.is_online = (status === 'online');
 target.is_hidden = false;
 window.__skipRenderOnce = true; var _sr = document.querySelector('#productList [data-id="' + id + '"]'); if (_sr) { var _sb = _sr.querySelector('.status-btn'); if (_sb) { _sb.textContent = status === 'online' ? '显示' : '隐藏'; _sb.classList.remove('status-online', 'status-hidden'); _sb.classList.add(status === 'online' ? 'status-online' : 'status-hidden'); _sb.title = '点击切换为' + (status === 'online' ? '隐藏（资源页不显示）' : '显示'); } }
 renderProducts();
 var data = {
 cid: target.cid, title: target.title, desc: target.desc, detail: target.detail,
 img: target.img, detailImages: target.detailImages || [],
 detailVideos: target.detailVideos || [], contactUrl: target.contactUrl || '',
 price: target.price || 0, sort: target.sort,
 schedule_on: target.schedule_on || '', schedule_off: target.schedule_off || '',
 is_online: target.is_online, is_hidden: target.is_hidden
 };
 api('admin/products/' + id, { method: 'PUT', body: JSON.stringify(data) }).then(function (res) {
 __productStatusBusy = false;
 /* v330 条8/25：状态已就地翻转（按钮立刻变"显示/隐藏"），不再重复弹成功提示条 */
 if (res && res.ok) { clearCache(); }
 else {
 // 失败回滚
 target.is_online = prevOnline; target.is_hidden = prevHidden; window.__skipRenderOnce = false;
 renderProducts();
 toast(res.msg || '操作失败，状态已回滚', 'error');
 }
 }).catch(function () {
 __productStatusBusy = false;
 /* v330 条25：网络异常同样回滚——乐观 UI 必须"要么成功、要么复原"，不留中间态 */
 target.is_online = prevOnline; target.is_hidden = prevHidden; window.__skipRenderOnce = false;
 renderProducts();
 toast(window.T('netFail'), 'error'); // v294：087 网络提示统一
 });
 }

 /* v439 #67：筛选条件记忆——变更即存会话，刷新/重登后恢复工作现场 */
 (function () {
 var ids = ['adminSearch', 'filterCat', 'filterStatus'];
 var save = function () {
 try {
 var st = {};
 ids.forEach(function (id) { var el = document.getElementById(id); if (el) st[id] = el.value; });
 sessionStorage.setItem('wnzyq_filter_mem', JSON.stringify(st));
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 };
 ids.forEach(function (id) {
 var el = document.getElementById(id);
 if (!el) return;
 el.addEventListener('change', save);
 if (id === 'adminSearch') el.addEventListener('input', save);
 });
 /* 恢复（首次进入资源页签时应用一次） */
 try {
 var st = JSON.parse(sessionStorage.getItem('wnzyq_filter_mem') || '{}');
 var changed = false;
 ids.forEach(function (id) { if (st[id] !== undefined && document.getElementById(id)) { document.getElementById(id).value = st[id]; changed = true; } });
 if (changed && (st.filterCat || st.filterStatus || st.adminSearch)) {
 try { if (document.getElementById('adminSearch')) document.getElementById('adminSearch').dispatchEvent(new Event('input', { bubbles: true })); } catch (e1) {}
 }
 } catch (e2) { if (window.__silent) window.__silent(e2); }
 })();