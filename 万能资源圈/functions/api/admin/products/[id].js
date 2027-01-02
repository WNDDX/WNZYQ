/**
 * GET    /api/admin/products/:id   → 单条资源详情（含类型，编辑回显用）
 * PUT    /api/admin/products/:id   → 更新资源（含显示/隐藏 is_online）
 * DELETE /api/admin/products/:id   → 删除资源（同时删其类型和统计）
 * 均需登录
 */

import { json, normScheduleTime, requireAuth, requirePerm, ensureAdminUsers, readJSON, cleanProduct, cleanVariant, clearPublicCache, ensureSoftDelete, ensureProductColumns, ensureUpdatedBy, ensureVariantColumns, audit, checkContactUrl, toFlag, toCid, checkSchedule } from '../../../_utils.js';
import { catAllowed, maskVariant, parsePerms } from '../../../_perms.js';
import { PRODUCT_TITLE_MAX, categoryExists, lengthLimitMsg, checkPrice, checkSort } from '../../../_validate.js';

/* #116 范围锁：资源是否在当前身份的授权分类内 */
async function scopeOk(env, auth, cid) {
  if (auth.role === 'super') return true;
  const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  return catAllowed(Number(cid) || 0, auth.role, perms);
}

export async function onRequestGet(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await ensureProductColumns(env); await ensureVariantColumns(env); /* v440：线上旧库列迁移 */  await ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'products.view');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '数据失效' }, 400);

  const row = await env.DB.prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!row) return json({ ok: false, msg: '数据失效' }, 404);
  if (!(await scopeOk(env, auth, row.cid))) return json({ ok: false, msg: '该功能未开放' }, 403);

  const { results: vrows } = await env.DB.prepare(
    'SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort ASC, id ASC'
  ).bind(id).all();

  const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const product = cleanProduct(row);
  /* v7.41（ADV-02）：原来这里只对 cv.resourceCode 调 visibleCode —— 漏清 resourceContent，
     无 info.view 的只读子账号在详情接口能读到专属内容明文。改调 _perms.maskVariant（与列表/首屏/类型列表同一份判定）。 */
  product.variants = (vrows || []).map(v => maskVariant(cleanVariant(v), auth, { perms, createdBy: row.created_by, cid: row.cid }));
  return json({ ok: true, product });
}

export async function onRequestPut(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await ensureProductColumns(env); await ensureVariantColumns(env); /* v440：线上旧库列迁移 */  await ensureUpdatedBy(env); /* v545：最后修改人列，独立守卫 */
  /* v667（老板批：三项【半接】修复）——入口门原来只认 products.edit，
     于是只勾【修改价格 / 上下架 / 移动分类】的子账号在门口就被一刀切 403，
     下面 118/126/131 三段细分校验永远走不到（实测：只给 price 也是 403）。
     现在门放宽成四项任一；**但立刻用字段白名单收口**——没有 products.edit 的账号，
     本次 PUT 只允许带 price / is_online / is_hidden / cid / updated_at（乐观锁），
     带了 title/desc/detail/img/cover_images 等任何一个就 403。
     ⚠ 白名单是硬要求：只放宽门不放白名单，等于给"只勾改价"的人开了改标题正文的后门。 */
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;
  const b = await readJSON(request);
  {
    const { can, frozenDenied, parsePerms } = await import('../../../_perms.js');
    const __p = typeof auth.perms === 'string' ? parsePerms(auth.perms) : (auth.perms || null);
    if (auth.role !== 'super') { /* 冻结总闸：与 requirePerm 同口径（应急冻结时子账号一律动不了） */
      let __frz = false;
      try { const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sub_freeze'").first(); __frz = !!(r && r.value === '1'); } catch (e) { __frz = false; }
      if (frozenDenied(auth.role, __frz)) return json({ ok: false, msg: '该功能未开放' }, 403);
    }
    const __canEdit = can('products.edit', auth.role, __p);
    const __canFine = can('products.price', auth.role, __p) || can('products.online', auth.role, __p) || can('products.moveCat', auth.role, __p);
    if (!__canEdit && !__canFine) return json({ ok: false, msg: '该功能未开放' }, 403);
    if (!__canEdit) {
      const __ALLOW = ['price', 'is_online', 'is_hidden', 'cid', 'updated_at'];
      const __bad = Object.keys(b || {}).filter((k) => __ALLOW.indexOf(k) === -1);
      if (__bad.length) return json({ ok: false, msg: '该功能未开放' }, 403);
    }
  }

  /* v7.41（ADV-03）：is_online / is_hidden 入参统一 toFlag —— 字符串 "0"/"false" 必须是假（原来 `b.is_online ? 1 : 0`
     把 "0" 当真 → 写 0 得 1）；既非真值写法也非假值写法（如 "abc"、2）一律 400「数据失效」，不静默归一。
     放在权限门之后、所有分支之前：后面 FIELD_MAP 与状态变更判定（stChg）拿到的都是已归一的 0/1。 */
  for (const __fk of ['is_online', 'is_hidden']) {
    if (Object.prototype.hasOwnProperty.call(b, __fk)) {
      const __fv = toFlag(b[__fk]);
      if (__fv < 0) return json({ ok: false, msg: '数据失效', key: __fk }, 400);
      b[__fk] = __fv;
    }
  }

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '数据失效' }, 400);

  /* ===== v7xx（权限审计 H2：三段 partial 分支绕过范围锁）=====
     原来范围校验在下面几十行之后（"原分类必须在授权范围内"），而
       :partial==='contact'（改客服链接/二维码）和 :partial==='imgfield'|'imgrestore'（改封面/详情图）
     这两段分支**在范围校验之前就 return ok 了**，于是「有 products.edit、范围只有 A 类」的账号
     可以对 B 类的任意资源：
       PUT {"partial":"contact","contactUrl":"https://attacker..."} → 200（把别人的客户引流走）
       PUT {"partial":"imgfield","field":"img","value":"/img/..."} → 200（替换别人的商品封面）
     修法：把范围校验提到**所有 partial 分支之前**（就这一次读取，顺带把 title 留给审计用），
     并且查询带 `deleted_at IS NULL` —— 原来这几段 partial 连回收站里已软删的资源都能改。
     顺带：partial:'contact' 原来完全没有审计留痕，现在补上（与 imgfield 一致）。 */
  const currentRow = await env.DB.prepare('SELECT updated_at, cid, title FROM products WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!currentRow) return json({ ok: false, msg: '数据失效' }, 404);
  if (!(await scopeOk(env, auth, currentRow.cid))) return json({ ok: false, msg: '该功能未开放' }, 403);

  /* v667：body 已在上面（判权限时）读过一次——readJSON 只能读一次，这里不能重复读 */
  /* v633：客服链接不许是图片地址。但只在【这次真的改了】时才判——
     库里原有的历史坏值（比如把图片地址填进客服链接的那条），老板打开编辑原样保存不能被拦，
     否则会以为编辑功能坏了。所以先读旧值，新值等于旧值就放行。 */
  {
    const _newContact = String((b && b.contactUrl) == null ? '' : b.contactUrl).trim();
    if (_newContact) {
      let _oldContact = null;
      try { const _row = await env.DB.prepare('SELECT contact_url FROM products WHERE id = ?').bind(id).first(); _oldContact = _row ? String(_row.contact_url || '') : ''; } catch (eO) { _oldContact = null; }
      if (_oldContact === null || _newContact !== _oldContact) {
        const _bad = checkContactUrl(_newContact);
        if (_bad) return json({ ok: false, msg: _bad }, 400);
      }
    }
  }

  // v385 条11：部分更新模式——编辑弹窗内【专属咨询客服】行内保存只更新这两列（下方全量 UPDATE 会把缺失字段清空）
  if (b.partial === 'contact') {
    await env.DB.prepare("UPDATE products SET contact_url=?, contact_qr=?, updated_at=datetime('now') WHERE id=?")
      .bind(String(b.contactUrl || ''), String(b.contactQr || ''), id).run();
    /* v7xx：原来这一段没有任何留痕——改客服链接=把客户引流走，是业务级不可逆动作，必须记谁改的 */
    await audit(env, request, '修改客服设置', '#' + id + ' ' + String(currentRow.title || '').slice(0, 60));
    await clearPublicCache(request);
    return json({ ok: true });
  }

  // v439 #79：超大图压缩替换/恢复原图——只动一个图片字段；替换前把原图记入 original_urls（JSON）供随时恢复
  if (b.partial === 'imgfield' || b.partial === 'imgrestore') {
    const field = String(b.field || '');
    if (!['img', 'cover_images', 'detail_images'].includes(field)) return json({ ok: false, msg: '数据失效' }, 400);
    try { await env.DB.prepare('ALTER TABLE products ADD COLUMN original_urls TEXT').run(); } catch (e) {}
    const row = await env.DB.prepare('SELECT img, cover_images, detail_images, original_urls FROM products WHERE id = ? AND deleted_at IS NULL').bind(id).first();
    if (!row) return json({ ok: false, msg: '数据失效' }, 404);
    let bak = {};
    try { bak = JSON.parse(row.original_urls || '{}') || {}; } catch (e) { bak = {}; }
    let newVal;
    if (b.partial === 'imgfield') {
      newVal = String(b.value || '');
      bak[field] = field === 'img' ? row.img : row[field]; /* 替换前留存原图 */
    } else {
      newVal = bak[field]; /* 恢复：取回原图 */
      if (!newVal) return json({ ok: false, msg: '数据失效' }, 400);
      delete bak[field];
    }
    await env.DB.prepare(`UPDATE products SET ${field}=?, original_urls=?, updated_at=datetime('now') WHERE id=?`)
      .bind(newVal, JSON.stringify(bak), id).run();
    await clearPublicCache(request);
    await audit(env, request, b.partial === 'imgfield' ? '超大图压缩替换' : '恢复原图', '#' + id + ' ' + field);
    return json({ ok: true });
  }

  // v294（用户 10-04 02:14）：211 并发编辑乐观锁——读取当前 updated_at，与前端传来的比对
  /* v7xx：currentRow（含 cid/title）已在本函数开头读过一次——范围锁也已经在所有 partial 分支之前判过，
     这里不再重复一次 SELECT（同一请求内刚读过，数据只会更新不会更旧）。 */
  /* #116 范围锁：原分类必须在授权范围内；挪分类（cid 变化）需 moveCat 权限且新分类也授权 */
  const myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  /* v587（第 2 条）：改成【传什么更新什么】之后，没传 cid 就不能拿 0 去比——否则会被当成"挪到未分类"而误拒。 */
  const cidGiven = (b.cid !== undefined && b.cid !== null);
  /* v7.41（ADV-04）：cid 不再 `Number(b.cid) || 0` 静默归一 —— 空/null → 0；非整数字符串（如 "abc"）400「数据失效」，
     与 cid=99999 / -1 同口径（POST /api/admin/products 同改）。 */
  let newCid = Number(currentRow.cid) || 0;
  if (cidGiven) {
    const _cidR = toCid(b.cid);
    if (!_cidR.ok) return json({ ok: false, msg: '数据失效' }, 400);
    newCid = _cidR.value;
  }
  /* DEF-02：写 products.cid 前校验目标分类存在且未删（cid=0 放行）。传了 cid 就校验，
     即使是同一个值——避免把失效分类继续写回库。 */
  if (cidGiven && !(await categoryExists(env, newCid))) {
    return json({ ok: false, msg: '数据失效' }, 400);
  }
  if (cidGiven && newCid !== Number(currentRow.cid)) {
    const { can } = await import('../../../_perms.js');
    if (!can('products.moveCat', auth.role, myPerms)) return json({ ok: false, msg: '该功能未开放' }, 403);
    if (!(await scopeOk(env, auth, newCid))) return json({ ok: false, msg: '该功能未开放' }, 403);
  }
  /* #116 功能锁细粒度：改价 / 上下架 单独校验（有变化且无权 → 拒） */
  {
    const { can } = await import('../../../_perms.js');
    const origRow = await env.DB.prepare('SELECT price, is_online, is_hidden FROM products WHERE id = ?').bind(id).first();
    if (origRow) {
      if (b.price !== undefined && Number(b.price) !== Number(origRow.price) && !can('products.price', auth.role, myPerms)) return json({ ok: false, msg: '该功能未开放' }, 403);
      /* 只判【真的传了】的那一项：没传 is_online 不能按 0 去比，否则每次只改别的字段都会被误判成"下架" */
      const _onlineGiven = (b.is_online !== undefined), _hiddenGiven = (b.is_hidden !== undefined);
      const stChg = (_onlineGiven && (b.is_online ? 1 : 0) !== Number(origRow.is_online))
                 || (_hiddenGiven && (b.is_hidden ? 1 : 0) !== Number(origRow.is_hidden || 0));
      if (stChg && !can('products.online', auth.role, myPerms)) return json({ ok: false, msg: '该功能未开放' }, 403);
    }
  }
  const clientUpdatedAt = String(b.updated_at || '').trim();
  const dbUpdatedAt = String(currentRow.updated_at || '').trim();
  if (clientUpdatedAt && dbUpdatedAt && clientUpdatedAt !== dbUpdatedAt) {
    return json({ ok: false, msg: '数据未变' }, 409);
  }

  /* ===== v587 用户 11-09（第 2 条）：PUT 改成【传什么更新什么】 =====
     原来是一条写死的 `UPDATE products SET cid=?, title=?, ...`，没传的字段会被绑成空——
     实测我只传 {schedule_off,is_online} 就把 title 和 cid 清成了空，前台卡片直接没标题。
     现在按 body 里实际出现的键动态拼 SET：
       · 传了 → 更新
       · 没传 → 原值不动
     前端【保存资源】传的是全量，行为与以前完全一致；脚本/第三方只传一个字段也不会再清数据。 */
  const asArr = function (v) {
    var x = v;
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { x = []; } }
    if (!Array.isArray(x)) x = [];
    return JSON.stringify(x.filter(function (u) { return typeof u === 'string' && u.trim(); }));
  };
  /* ===== v7.12（B-04 数值边界）：price / sort 上界校验 =====
     第一轮审计：`PUT {"sort":1e18}` / `{"price":1e30}` 也能 200 落库 → 整表读不出来。
     只校验**这次真传了**的字段（没传就保持原值）。 */
  if (b.price !== undefined && b.price !== null && b.price !== '') {
    const _p = checkPrice(b.price, '价格');
    if (!_p.ok) return json({ ok: false, msg: _p.msg, key: 'price' }, 400);
    b.price = _p.value;
  }
  if (b.sort !== undefined && b.sort !== null && b.sort !== '') {
    const _s = checkSort(b.sort, '排序值');
    if (!_s.ok) return json({ ok: false, msg: _s.msg, key: 'sort' }, 400);
    b.sort = _s.value;
  }

  /* ===== v7.41（ADV-05）：定时上下架时间严格校验（与 POST 同一份 checkSchedule）=====
     本次提交的字段必须合法（YYYY-MM-DDTHH:MM 真实日期），否则 400；两端同时在时要求 off > on。
     只提交一端时，另一端取库里现值参与 off>on 比较 —— 但若库里那端是历史脏值（格式本就不合法），
     不参与比较也不拦保存（口径：只拦新写、不迁移/不清算历史脏值）。 */
  {
    const _hasOn = Object.prototype.hasOwnProperty.call(b, 'schedule_on');
    const _hasOff = Object.prototype.hasOwnProperty.call(b, 'schedule_off');
    if (_hasOn || _hasOff) {
      let _effOn = '', _effOff = '';
      if (_hasOn) {
        const _rOn = checkSchedule(b.schedule_on, '');
        if (!_rOn.ok) return json({ ok: false, msg: '数据失效', key: 'schedule_on' }, 400);
        _effOn = _rOn.on || '';
      }
      if (_hasOff) {
        const _rOff = checkSchedule('', b.schedule_off);
        if (!_rOff.ok) return json({ ok: false, msg: '数据失效', key: 'schedule_off' }, 400);
        _effOff = _rOff.off || '';
      }
      if (!_hasOn || !_hasOff) {
        const _cr = await env.DB.prepare('SELECT schedule_on, schedule_off FROM products WHERE id = ?').bind(id).first();
        if (!_hasOn) { const _r = checkSchedule(_cr && _cr.schedule_on, ''); _effOn = _r.ok ? (_r.on || '') : ''; }
        if (!_hasOff) { const _r = checkSchedule('', (_cr && _cr.schedule_off) || ''); _effOff = _r.ok ? (_r.off || '') : ''; }
      }
      const _cmp = checkSchedule(_effOn, _effOff);
      if (!_cmp.ok) return json({ ok: false, msg: '数据失效', key: _cmp.key }, 400);
      if (_hasOn) b.schedule_on = _effOn;
      if (_hasOff) b.schedule_off = _effOff;
    }
  }

  /* body 键 → [数据库列, 取值转换] */
  const FIELD_MAP = {
    cid: ['cid', function (v) { return Number(v) || 0; }], /* v7.41（ADV-04）：已过 toCid 校验，这里只数值化 */
    title: ['title', function (v) { return String(v || '').trim(); }],
    desc: ['"desc"', function (v) { return String(v || ''); }],
    detail: ['detail', function (v) { return String(v || ''); }],
    img: ['img', function (v) { return String(v || ''); }],
    coverImages: ['cover_images', asArr],
    cover_images: ['cover_images', asArr],
    detailImages: ['detail_images', asArr],
    detailVideos: ['detail_videos', asArr],
    contactUrl: ['contact_url', function (v) { return String(v || ''); }],
    contactQr: ['contact_qr', function (v) { return String(v || ''); }],
    /* v8xx（老板：编辑资源里的专属客服「自定义弹窗」开关）：
       4 项都在白名单里 —— 少了任何一行，编辑窗保存后这个值不会落库，
       下次打开又是空的（PUT 是「传什么更新什么」，没进 FIELD_MAP 的键被静默丢掉）。
       长度上限与设置信息同口径（名称 12 / 副标题 24 / 按键文字 8），HTML maxlength 是第一道闸，
       这里再截一次：脚本直接打接口也能被挡住，不会把超长文案塞进弹窗。 */
    contactCustom: ['contact_custom', function (v) { return v ? 1 : 0; }],
    contactTitle: ['contact_title', function (v) { return String(v || '').trim().slice(0, 12); }],
    contactSub: ['contact_sub', function (v) { return String(v || '').trim().slice(0, 24); }],
    contactBtn: ['contact_btn', function (v) { return String(v || '').trim().slice(0, 8); }],
    price: ['price', function (v) { return Math.max(0, Number(v) || 0); }], /* v633：同 POST，负数落到 0 */
    is_online: ['is_online', function (v) { return v ? 1 : 0; }], /* v7.41（ADV-03）：b 已在上面过 toFlag（值只会是 0/1） */
    is_hidden: ['is_hidden', function (v) { return v ? 1 : 0; }], /* v7.41（ADV-03）：同上 */
    schedule_on: ['schedule_on', normScheduleTime], /* v7.41（ADV-05）：b 已在上面过 checkSchedule（值只会是合法串或 ''） */
    schedule_off: ['schedule_off', normScheduleTime],
    sort: ['sort', function (v) { return Number(v) || 0; }],
  };

  const _sets = [], _binds = [], _doneCols = {};
  for (const k of Object.keys(b)) {
    const def = FIELD_MAP[k];
    if (!def) continue;
    const col = def[0];
    if (_doneCols[col]) continue; /* coverImages 与 cover_images 同时传时只取一个 */
    _doneCols[col] = 1;
    _sets.push(col + '=?');
    _binds.push(def[1](b[k]));
  }
  if (!_sets.length) return json({ ok: false, msg: '数据失效' }, 400);

  /* 标题：只有【传了标题】才校验非空；没传就保持原值（不能因为一个定时任务请求就被拒） */
  if (_doneCols['title']) {
    const _t = String(b.title || '').trim();
    if (!_t) return json({ ok: false, msg: '请先填写' }, 400);
    /* 问题 9（规范 OPT-01）：标题上限 100 字 */
    const _tErr = lengthLimitMsg(_t, PRODUCT_TITLE_MAX, '资源标题');
    if (_tErr) return json({ ok: false, msg: _tErr }, 400);
  }

  _sets.push('updated_by=?'); _binds.push(auth.username);
  _sets.push("updated_at=datetime('now')");
  _binds.push(id);

  await env.DB.prepare('UPDATE products SET ' + _sets.join(', ') + ' WHERE id=?').bind(..._binds).run();

  await clearPublicCache(request);

  /* v588：写库统一收在这一个出口——审计 + 返回。
     原文件在这里被一段旧版全量 UPDATE 的残骸截断过（多出一个 }），wrangler 打包直接报 Unexpected }。 */
  try { await audit(env, request, '编辑资源', String(b.title || '').trim() || String(currentRow.title || '') || ('#' + id)); } catch (e) {}
  return json({ ok: true });
}

export async function onRequestDelete(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await ensureProductColumns(env); await ensureVariantColumns(env); /* v440：线上旧库列迁移 */  await ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'products.del');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '数据失效' }, 400);

  // R31-#7：删除资源前先取出图片字段，删除后联动清理图仓里的自有图片（外链图不归我们管，跳过）
  // R36：清理范围扩到详情视频 + 类型（desc/img/video/resource_code 之外的富文本字段）
  /* v439 #68：删除改软删除（进回收站保 60 天，到期由日清扫彻底清）——文件/类型/统计保留可恢复 */
  /* v7.10（OPT-02）：删除前先确认目标存在且未删 —— 不存在直接 404，不写“删除成功”审计噪声 */
  const row = await env.DB.prepare('SELECT title, cid FROM products WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!row) return json({ ok: false, msg: '数据失效' }, 404);
  if (!(await scopeOk(env, auth, row.cid))) return json({ ok: false, msg: '该功能未开放' }, 403);
  await env.DB.prepare("UPDATE products SET deleted_at = datetime('now') WHERE id = ? AND deleted_at IS NULL").bind(id).run();
  await audit(env, request, '删除资源（进回收站）', row.title || ('#' + id));

  await clearPublicCache(request);
  return json({ ok: true });
}
