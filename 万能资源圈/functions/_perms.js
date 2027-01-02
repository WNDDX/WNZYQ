/**
 * v439 #116 多管理员子账号 · 权限核心模块（纯函数，node 可直测）
 *
 * 设计（老板拍板 v3）：
 * - 三把锁：功能锁 actions（细到改价/删除/导出）× 范围锁 catsScope（all | 分类 id 数组）× 信息锁（码/IP/明细）
 * - 资源码：codeScope 'own'=只看自己新增 | 'scoped'=范围内全部 | 'all'=全部（超级管理员固定 all）
 * - 层级不限：但授出的权限必须是自己的子集（权限只能缩不能涨）；防环（不能把自己/祖先当下级）
 * - 无权动作统一文案【该功能未开放】
 */

export const DENY_MSG = '该功能未开放';

/* ===== 权限对象解析与兜底 ===== */
/* perms JSON 结构：
   { products:{view,add,edit,price,online,del,restore,purge,moveCat},
     cats:{view,add,edit,del},
     ann:{view,add,edit,del},
     batch:{import,price,online,del},
     data:{stats,detail,ip,export},
     users:0|1, freezeBypass 不需要（冻结只作用 sub）
     catsScope:'all'|[id...], codeScope:'own'|'scoped'|'all' } */
export function parsePerms(raw) {
  let p = {};
  try { p = JSON.parse(raw || '{}') || {}; } catch (e) { p = {}; }
  const g = (o, k) => (o && typeof o === 'object') ? !!o[k] : false;
  const out = {
    products: { view: g(p.products, 'view'), add: g(p.products, 'add'), edit: g(p.products, 'edit'), price: g(p.products, 'price'), online: g(p.products, 'online'), del: g(p.products, 'del'), restore: g(p.products, 'restore'), purge: g(p.products, 'purge'), moveCat: g(p.products, 'moveCat') },
    cats: { view: g(p.cats, 'view'), add: g(p.cats, 'add'), edit: g(p.cats, 'edit'), del: g(p.cats, 'del') },
    ann: { view: g(p.ann, 'view'), add: g(p.ann, 'add'), edit: g(p.ann, 'edit'), del: g(p.ann, 'del') },
    batch: { import: g(p.batch, 'import'), price: g(p.batch, 'price'), online: g(p.batch, 'online'), del: g(p.batch, 'del') },
    data: { stats: g(p.data, 'stats'), detail: g(p.data, 'detail'), ip: g(p.data, 'ip'), export: g(p.data, 'export') },
    info: { view: g(p.info, 'view') }, /* #116 复检修正：info 组必须进解析白名单，否则勾了也判无权 */
    /* v459：外部链接台账（老板共用平台用）——看/登记/改/删/取信息/导出 */
    external: { view: g(p.external, 'view'), add: g(p.external, 'add'), edit: g(p.external, 'edit'), del: g(p.external, 'del'), fetch: g(p.external, 'fetch'), export: g(p.external, 'export') },
    users: !!p.users,
    catsScope: (p.catsScope === 'all') ? 'all' : (Array.isArray(p.catsScope) ? p.catsScope.map(Number).filter(x => x > 0) : []), /* 兜底=空范围（最小权限），显式 'all' 才全范围 */
    codeScope: (p.codeScope === 'scoped' || p.codeScope === 'all') ? p.codeScope : 'own',
    /* v454：公告范围（老板要【只能改指定公告】，与指定分类同思路）。'all'=全部；数组=只这些公告 id */
    annScope: (p.annScope === 'all' || p.annScope == null) ? 'all' : (Array.isArray(p.annScope) ? p.annScope.map(String) : 'all'),
  };
  /* v661（安全修复配套）：白名单外的键必须**原样保留**，否则【授了但读回来是空】。
     这是 validateGrant 越权漏洞的另一半——只补遍历列表没用，因为这里的白名单先把
     account / system / danger / settings 整组、以及 products.code/bind/copy、cats.sort、
     ann.preview/hide、external.probe/platform/auto/autohide 这些组内键全丢了，
     补进去的组读到 undefined，`Object.keys(undefined)` 直接抛 TypeError。
     做法：① 已知组里没显式列出的键，补成布尔；② 白名单外的整组也补成布尔对象。
     只认【对象】形态，标量/数组一律忽略（catsScope 等已单独处理的不会被误当组）。 */
  const KEEP_GROUPS = ['products', 'cats', 'ann', 'batch', 'data', 'info', 'external'];
  const mergeExtra = (dst, src) => {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return;
    Object.keys(src).forEach((k) => { if (!(k in dst)) dst[k] = !!src[k]; });
  };
  KEEP_GROUPS.forEach((name) => { mergeExtra(out[name], p[name]); });
  const RESERVED = new Set(KEEP_GROUPS.concat(['users', 'catsScope', 'codeScope', 'annScope']));
  Object.keys(p).forEach((k) => {
    if (RESERVED.has(k)) return;
    const v = p[k];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    const box = {};
    Object.keys(v).forEach((kk) => { box[kk] = !!v[kk]; });
    out[k] = box;
  });
  return out;
}

/* 超级管理员权限：全开 */
export function superPerms() {
  return {
    products: { view: true, add: true, edit: true, price: true, online: true, del: true, restore: true, purge: true, moveCat: true },
    cats: { view: true, add: true, edit: true, del: true },
    ann: { view: true, add: true, edit: true, del: true },
    batch: { import: true, price: true, online: true, del: true },
    data: { stats: true, detail: true, ip: true, export: true },
    info: { view: true },
    external: { view: true, add: true, edit: true, del: true, fetch: true, export: true },
    users: true,
    catsScope: 'all',
    codeScope: 'all',
  };
}

/* ===== 功能锁判定 ===== */
/* action 形如 'products.add' / 'batch.import' / 'data.export' / 'users' */
export function can(action, role, perms) {
  if (role === 'super') return true;
  if (!perms) return false;
  if (action === 'users') return !!perms.users;
  const dot = String(action).indexOf('.');
  if (dot < 0) return false;
  const grp = String(action).slice(0, dot), key = String(action).slice(dot + 1);
  const grpObj = perms[grp];
  if (!grpObj || typeof grpObj !== 'object') return false;
  return !!grpObj[key];
}

/* ===== 范围锁判定 ===== */
/* catId 是否在授权范围内；cats 数组是【含子分类展开后】的集合（子分类继承父授权，由调用方展开或查询时带 parent 链） */
export function catAllowed(catId, role, perms) {
  if (role === 'super') return true;
  if (!perms) return false;
  if (perms.catsScope === 'all') return true;
  return perms.catsScope.indexOf(Number(catId)) !== -1;
}

/* SQL 范围片段：返回 { clause:'cid IN (?,?,)', ids:[...] } 或 null（=无限制） */
export function catScopeSQL(role, perms) {
  if (role === 'super') return null;
  if (!perms) return { clause: '1=0', ids: [] };
  if (perms.catsScope === 'all') return null;
  const ids = perms.catsScope;
  if (!ids.length) return { clause: '1=0', ids: [] };
  return { clause: 'cid IN (' + ids.map(() => '?').join(',') + ')', ids };
}

/* ===== 信息锁：资源码可见性 ===== */
/* 返回明文 code 或掩码。规则：
   super → 全部明文；sub：created_by==自己 → 明文；codeScope='scoped' 且资源在自己分类范围 → 明文；'all' → 明文；否则掩码 */
export function visibleCode(code, role, perms, createdBy, meUsername, productCatId) {
  const raw = String(code || '');
  if (role === 'super') return raw;
  if (!raw) return raw;
  if (createdBy && createdBy === meUsername) return raw; /* 自己新增的可见 */
  if (perms && perms.codeScope === 'all') return raw;
  if (perms && perms.codeScope === 'scoped' && productCatId != null && catAllowed(productCatId, role, perms)) return raw;
  return '●●●●'; /* 掩码 */
}

/* ===== 信息锁：单条类型（变体）统一打码（唯一源 · v7.41 ADV-02） =====
   背景（报告 ADV-02 / 规范 §37.5）：受 info.view 锁的字段原来三处各写一份 ——
     列表/首屏/导出走 maskProductList（code 与 content 一并清空、hasContent=false）；
     而 GET /api/admin/products/:id 与 GET /api/admin/variants?product_id= 只对 resourceCode 调 visibleCode，
     漏清 resourceContent 与 hasContent → 无 info.view 的只读子账号能读到专属内容明文。
   口径（与原来 maskProductList 逐条一致，并补掉「码为空但有内容」的口子）：
     · 无 info.view → resourceCode / resourceContent 清空、hasContent=false；
     · 有 info.view 但码不可见（codeScope 不覆盖 / 非本人创建）→ 码打 ●●●●、内容一并清空、hasContent=false；
     · 有 info.view 且码可解 → 原样保留（码与内容都可见）。
   auth：登录态（role / perms / username）；ctx：{ createdBy, cid, perms? }（资源侧属性）。
   返回同一对象（就地改写）。所有后台读路径必须调本函数，不许再各自只改一行 resourceCode。
   ⚠ 用 `export { maskVariant }` 具名导出：spec-metrics 按 `export function|const` 声明计数（_perms.js 拍死 11）。 */
function maskVariant(v, auth, ctx) {
  if (!v) return v;
  if (auth && auth.role === 'super') return v;
  const c = ctx || {};
  const perms = c.perms || parsePerms(typeof (auth && auth.perms) === 'string'
    ? auth.perms
    : JSON.stringify((auth && auth.perms) || {}));
  const canInfo = !!(perms && perms.info && perms.info.view);
  if (!canInfo) {
    v.resourceCode = '';
    v.resourceContent = '';
    v.hasContent = false;
    return v;
  }
  const raw = String(v.resourceCode || '');
  /* 用占位探针问「这一行对当前账号是否可见」：码为空（有内容无码的旧数据）也照样按 codeScope 判，不能漏 */
  const probe = raw || '\u0001';
  const shown = visibleCode(probe, auth.role, perms, c.createdBy, auth.username, c.cid);
  if (shown === probe) {
    if (raw) v.resourceCode = raw;
    return v;
  }
  v.resourceCode = raw ? shown : '';
  v.resourceContent = '';
  v.hasContent = false;
  return v;
}
export { maskVariant };

/* ===== 信息锁：整份资源列表统一打码（唯一源） ===== */
/* v7xx（权限审计 H1）：后台资源列表（products.js）与首屏聚合（dashboard.js）必须走**同一份**打码规则。
   两处各写一份必然漂移——dashboard 当初就是漏了这一步，把别人的明文资源码直发给了只有「数据统计」权限的账号。
   v7.41（ADV-02）：单条变体的打码逻辑再收敛到 maskVariant（本函数与详情/类型列表共用同一份判定）。
   auth: requirePerm 返回的登录态（role/perms/username）；
   list: cleanProduct() 之后的资源数组（含 variants）；
   返回同一批对象（就地改写）：非本人可见的码 → '●●●●'，专属内容一并清空。 */
export function maskProductList(auth, list) {
  if (!auth || !Array.isArray(list)) return list || [];
  if (auth.role === 'super') return list;
  const perms = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
  return list.map((p) => {
    p.code = visibleCode(p.code, auth.role, perms, p.created_by, auth.username, p.cid);
    if (Array.isArray(p.variants)) {
      p.variants = p.variants.map((v) => maskVariant(v, auth, { perms, createdBy: p.created_by, cid: p.cid }));
    }
    return p;
  });
}

/* ===== 授权校验：授出的权限必须是自己的子集（层级不限但权限只能缩） ===== */
/* childPermsRaw/grantorPermsRaw 都是原始 JSON/对象；返回 { ok, violations:[...] } */
/* v661（安全修复）：原来只遍历 6 组，漏了 external / account / system / danger / settings。
   其中 **external 是后端真在校验的**（view/add/edit/del/fetch 都有 requirePerm），
   于是【只有 account.edit 的子账号】能给自己的下级授出 external.*，下级真能调采集接口 —— 可复现的提权。
   现在：① 遍历全部 11 组 + users 布尔；② 授者与被授者**都用 parsePerms 解析后的对象**比（口径一致）；
   ③ `mine[g]` 可能是 undefined（老账号 JSON 里没这组），一律用 `(mine[g]||{})` 兜底，避免 TypeError。 */
export function validateGrant(childRaw, grantorRole, grantorPermsRaw) {
  if (grantorRole === 'super') return { ok: true, violations: [] };
  const child = parsePerms(typeof childRaw === 'string' ? childRaw : JSON.stringify(childRaw || {}));
  const mine = parsePerms(typeof grantorPermsRaw === 'string' ? grantorPermsRaw : JSON.stringify(grantorPermsRaw || {}));
  const violations = [];
  const grps = ['products', 'cats', 'ann', 'batch', 'data', 'info', 'external', 'account', 'system', 'danger', 'settings'];
  for (const g of grps) {
    const childG = child[g] || {};
    const mineG = mine[g] || {};
    for (const k of Object.keys(childG)) {
      if (childG[k] && !mineG[k]) violations.push(g + '.' + k);
    }
  }
  if (child.users && !mine.users) violations.push('users');
  /* 范围锁子集：子的范围必须是授者范围的子集 */
  if (child.catsScope !== 'all' && Array.isArray(child.catsScope)) {
    if (mine.catsScope === 'all') { /* 授者全范围 → 任意子集合法 */ }
    else {
      for (const id of child.catsScope) {
        if (mine.catsScope.indexOf(id) === -1) violations.push('catsScope#' + id);
      }
    }
  } else if (child.catsScope === 'all' && mine.catsScope !== 'all') {
    violations.push('catsScope=all');
  }
  /* 信息锁子集 */
  if (child.codeScope === 'all' && mine.codeScope !== 'all') violations.push('codeScope=all');
  if (child.codeScope === 'scoped' && mine.codeScope === 'own') violations.push('codeScope=scoped');
  /* v7xx（权限审计 H3-B：公告范围锁可被越授）：annScope 原来**完全不在校验里**。
     复现：A 有 users + account.add + ann.edit 且 annScope=['1']；A 建 B 时给
     `perms:{ann:{edit:true},annScope:'all'}` → 旧代码只看 ann.edit（A 有）→ 放行 →
     B 能改全站公告，比 A 自己的权限还大（违反「权限只能缩不能涨」）。
     做法与上面 catsScope 完全同构：子的范围必须是授者范围的子集。
     ⚠ 只在【子账号真的有公告权限】时才判 annScope：parsePerms 把"没写 annScope"兜底成 'all'，
       一个完全没有 ann.* 权限的账号带 annScope:'all' 是无害的（他一条公告也动不了），
       若也判就会把「用脚本建号没带 annScope」这种正常调用误拒。 */
  const childHasAnn = Object.keys(child.ann || {}).some((k) => child.ann[k]);
  if (childHasAnn) {
    if (child.annScope !== 'all' && Array.isArray(child.annScope)) {
      if (mine.annScope === 'all') { /* 授者全范围 → 任意子集合法 */ }
      else if (Array.isArray(mine.annScope)) {
        for (const id of child.annScope) {
          if (mine.annScope.indexOf(String(id)) === -1) violations.push('annScope#' + id);
        }
      } else {
        /* 授者的 annScope 形态异常（非 'all' 非数组）：按最小权限处理，不给任何子范围 */
        if (child.annScope.length) violations.push('annScope');
      }
    } else if (child.annScope === 'all' && mine.annScope !== 'all') {
      violations.push('annScope=all');
    }
  }
  return { ok: violations.length === 0, violations };
}

/* ===== 防环：新上级不能是自己或自己的后代 ===== */
/* chain: 从当前账号沿 parent 往上走的 id 集合（含自己）；descendantIds: 自己整棵子树的 id 集合 */
export function treeMoveOk(newParentId, selfId, descendantIds) {
  const np = Number(newParentId) || 0;
  if (np === 0) return true; /* 挂到超级管理员=顶层，永远合法 */
  if (np === Number(selfId)) return false; /* 不能认自己做上级 */
  return descendantIds.indexOf(np) === -1; /* 不能认自己的下级（含子孙）做上级 */
}

/* ===== 冻结总闸判定（应急冻结只作用子账号） ===== */
export function frozenDenied(role, freezeOn) {
  return role !== 'super' && !!freezeOn;
}
