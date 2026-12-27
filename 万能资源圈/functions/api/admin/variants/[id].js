/**
 * 资源类型的更新/删除（需登录）
 * PUT    /api/admin/variants/:id   → 更新类型
 * DELETE /api/admin/variants/:id   → 删除类型
 */
import { clearPublicCache, ensureBindingsTable, ensureCodeIssuesTable, ensureSoftDelete, ensureVariantColumns, json, productScopeOk, readJSON, requireAuth, requirePerm, sweepDroppedKeys } from '../../../_utils.js';
import { refreshOldCodeWindow } from '../../../_codes.js';
import { checkPrice, checkSort, checkBindLimit } from '../../../_validate.js';

/* #116 信息锁：掩码回写保护——前端回显的码是掩码 ●●●●，保存时保留库里的真码 */
/* ===== v7.12（B-22 局部更新 + B-04 数值边界 + L-01 改码）=====
   B-22（第一轮审计）：原来 `PUT /api/admin/variants/:id` 必须把整个对象回传（缺 name 就 400
   「请填写类型名称」），与 `PUT /api/admin/products/:id`（传什么更新什么）口径不一致，
   脚本/批量改码容易踩。现在：**没传的字段一律沿用库里旧值**（只传 resourceCode 也能改码）；
   ⚠ 顺带修掉一个隐藏 bug：原来没传 resourceCode 时 outCode='' → 会把已有资源码清空。
   B-04：price 0~9999999.99（2 位小数）、sort 0~999999 整数、bindLimit 1~100 整数。
   v7.22（Q4 老板最终口径）：手动改码**不再提前作废旧码**（原 L-01 的 revokeStaleIssues 已删）——
   改为给被换下的旧码重新起算 60 天窗口（`_codes.refreshOldCodeWindow`），
   旧码 60 天内仍可兑换、满 60 天到期失效；已有绑定记录一律不动。 */
export async function onRequestPut(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  const auth = await requirePerm(env, request, 'products.edit');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '缺少类型 id' }, 400);

  const b = await readJSON(request);
  await ensureVariantColumns(env);

  /* 读旧行（含全部要保留的字段）。范围锁：经类型找资源校验 */
  const vrow = await env.DB.prepare('SELECT * FROM product_variants WHERE id = ?').bind(id).first();
  if (!vrow) return json({ ok: false, msg: '类型不存在' }, 404);
  const sc = await productScopeOk(env, auth, vrow.product_id);
  /* v7.12（B-23）：资源已删/不存在 → 404（不是「该功能未开放」403，免得用户以为是自己没权限） */
  if (!sc.ok) return json({ ok: false, msg: sc.missing ? '资源不存在或已删除' : '该功能未开放' }, sc.missing ? 404 : 403);

  /* 「这次到底传了哪些字段」——传了才覆盖，没传沿用旧值（B-22） */
  const hasKey = (k) => Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined;
  const hasAny = (arr) => arr.some((k) => hasKey(k));

  /* v354：改类型前记下旧内容——保存后把"旧有新无"的上传文件自动追删（后端核对全库引用，绝不误删） */
  const __oldCode = String(vrow.resource_code || '');
  const __oldContent = String(vrow.resource_content || '');
  const __oldVariant = [vrow.desc, vrow.img, vrow.video, vrow.resource_content].join('\n');

  let name = String(vrow.name || '');
  if (hasAny(['name'])) {
    name = String(b.name == null ? '' : b.name).trim();
    if (!name) return json({ ok: false, msg: '请填写类型名称' }, 400);
  }
  const title = hasAny(['title']) ? String(b.title || '').trim() : String(vrow.title || '');
  const desc = hasAny(['desc']) ? String(b.desc || '') : String(vrow.desc || '');
  const img = hasAny(['img']) ? String(b.img || '') : String(vrow.img || '');
  const video = hasAny(['video']) ? String(b.video || '') : String(vrow.video || '');
  const contactUrl = hasAny(['contactUrl']) ? String(b.contactUrl || '') : String(vrow.contact_url || '');

  /* B-04：price / sort 边界（只校验这次传了的） */
  let price = Number(vrow.price) || 0;
  if (hasKey('price') && b.price !== null && b.price !== '') {
    const _p = checkPrice(b.price, '类型价格');
    if (!_p.ok) return json({ ok: false, msg: _p.msg, key: 'price' }, 400);
    price = _p.value;
  }
  let sort = Number(vrow.sort) || 0;
  if (hasKey('sort') && b.sort !== null && b.sort !== '') {
    const _s = checkSort(b.sort, '排序值');
    if (!_s.ok) return json({ ok: false, msg: _s.msg, key: 'sort' }, 400);
    sort = _s.value;
  }

  // R106→v7.19：绑定设备上限 0/留空 = 无上限；未设置(NULL)仍回落 1；填了必须 1~100 整数。
  // 原值无上限(0)且这次没传该字段 → 保持 0，不能被 Math.max(1,..) 改回 1。
  const __oldBindRaw = (vrow.bind_limit === null || vrow.bind_limit === undefined || vrow.bind_limit === '') ? NaN : Number(vrow.bind_limit);
  let bindLimit = (__oldBindRaw === 0) ? 0 : Math.max(1, parseInt(vrow.bind_limit, 10) || 1);
  if (hasKey('bindLimit') || hasKey('bind_limit')) {
    const __bRaw = (b.bindLimit !== undefined ? b.bindLimit : b.bind_limit);
    const __bStr = (__bRaw === null || __bRaw === undefined) ? '' : String(__bRaw).trim();
    if (__bStr === '' || Number(__bStr) === 0) bindLimit = 0; /* 留空 / 0 = 无上限 */
    else {
      const _b = checkBindLimit(__bRaw, '绑定设备上限');
      if (!_b.ok) return json({ ok: false, msg: _b.msg, key: 'bindLimit' }, 400);
      bindLimit = _b.value;
    }
  }
  let isHidden = Number(vrow.is_hidden) ? 1 : 0;
  if (hasKey('isHidden')) isHidden = b.isHidden ? 1 : 0;

  /* #116 信息锁：无权看码的人提交掩码 → 保留原码；**没传 resourceCode → 也保留原码**（B-22） */
  let outCode = __oldCode;
  let __codeChanged = false;
  let __masked = false;
  const __hasCodeKey = hasAny(['resourceCode', 'resource_code']);
  if (__hasCodeKey) {
    const __codeRaw = String(b.resourceCode != null ? b.resourceCode : (b.resource_code != null ? b.resource_code : ''));
    __masked = (__codeRaw.trim() === '●●●●');
    if (__masked) {
      outCode = __oldCode;
    } else {
      const __trim = __codeRaw.trim();
      outCode = __trim ? __trim.toUpperCase() : '';
      /* v546b：只校验【这次真的改了码】的情况——老数据里的短码原样保留，不至于一编辑就存不回去 */
      __codeChanged = outCode !== String(__oldCode || '').toUpperCase();
      if (__codeChanged && outCode && !/^[A-Z0-9]{8}$/.test(outCode)) return json({ ok: false, msg: '资源码须为 8 位字母或数字' }, 400);
    }
  }

  /* 专属内容：三种情况要分开看
       ① body 里压根没有这个字段        → 保留原值
       ② 掩码回写且内容为空串（看不到码的人保存表单，编辑器被清过）→ 保留原值，**不算改动**
       ③ 其余（正常提交）              → 用提交值，且与旧值不同就算"改了专属内容" */
  const __hasContentKey = hasAny(['resourceContent', 'resource_content']);
  const __contentRaw = String(b.resourceContent != null ? b.resourceContent : (b.resource_content != null ? b.resource_content : ''));
  const __contentMaskArtifact = __masked && __contentRaw === '' && String(__oldContent || '') !== '';
  const __contentChanged = __hasContentKey && !__contentMaskArtifact && __contentRaw !== String(__oldContent || '');
  const outContent = (!__hasContentKey || __contentMaskArtifact) ? __oldContent : __contentRaw;

  /* v7xx（权限审计 M7：编辑类型可绕过 products.code 改码）。
     口径：**只有真的改了码 / 专属内容**才额外要 products.code；
       · 普通编辑（名称/图片/价格/排序/绑定上限）行为完全不变，仍只需 products.edit；
       · 掩码回写 / 未传码（B-22 局部更新）不算"改"，不触发。 */
  if (__codeChanged || __contentChanged) {
    const __g = await requirePerm(env, request, 'products.code');
    if (__g instanceof Response) return __g;
  }

  await env.DB.prepare(
    `UPDATE product_variants SET name=?, title=?, "desc"=?, img=?, video=?, contact_url=?, price=?, sort=?, resource_code=?, resource_content=?, is_hidden=?, bind_limit=?
     WHERE id=?`
  )
    .bind(
      name,
      title,
      desc,
      img,
      video,
      contactUrl,
      price,
      sort,
      outCode,
      outContent, /* v7xx：掩码/未传字段 → 保留原专属内容（改前会被清空） */
      isHidden,
      bindLimit,
      id
    )
    .run();

  /* ===== v7.22（Q4 老板最终口径）：手动改码不作废旧码，只给旧码重新起算 60 天窗口 =====
     与「换码」(issue-code.js → _utils.issueCodeForVariant → `_codes.refreshOldCodeWindow`) 同一份实现：
     被换下的旧码（__oldCode）→ code_issues 里已有记录就刷新 issued_at=now/清 revoked，
     没有就补插一条 issued。旧码 60 天内仍可兑换，满 60 天到期；已有绑定记录不动。
     ⚠ 不再调用 revokeStaleIssues（提前作废旧码已被老板最终口径否决）。 */
  let __refreshed = 0;
  if (__codeChanged) {
    try {
      await ensureCodeIssuesTable(env);
      if (__oldCode) {
        __refreshed = await refreshOldCodeWindow(env, id, vrow.product_id, __oldCode, auth.username);
      }
    } catch (eR) { console.error('改码给旧码重开 60 天窗口失败（不拦主流程）:', eR && eR.message); }
  }

  await clearPublicCache(request);
  try { await sweepDroppedKeys(env, __oldVariant, [desc, img, video, outContent].join('\n')); } catch (e) {} /* v354 */
  try {
    const { audit } = await import('../../../_utils.js');
    await audit(env, request, __codeChanged ? '编辑类型（含改资源码）' : '编辑类型',
      String(name || '') || ('#' + id) + (__codeChanged ? '（旧码按 60 天规则继续有效）' : ''));
  } catch (e) {}
  return json({ ok: true, codeChanged: __codeChanged, revoked: 0, refreshed: __refreshed });
}

export async function onRequestDelete(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  const auth = await requirePerm(env, request, 'products.del');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '缺少类型 id' }, 400);

  /* #116 范围锁 */
  const vrow = await env.DB.prepare('SELECT product_id FROM product_variants WHERE id = ?').bind(id).first();
  if (!vrow) return json({ ok: false, msg: '类型不存在' }, 404);
  const sc = await productScopeOk(env, auth, vrow.product_id);
  /* v7.12（B-23）：资源已删/不存在 → 404（不是「该功能未开放」403，免得用户以为是自己没权限） */
  if (!sc.ok) return json({ ok: false, msg: sc.missing ? '资源不存在或已删除' : '该功能未开放' }, sc.missing ? 404 : 403);

  /* v789（数据一致性洞2）：删类型必须**连带清掉挂在这个类型上的两张子表**——
     资源绑定 resource_bindings.variant_id、发码记录 code_issues.variant_id。
     原来只 `DELETE FROM product_variants WHERE id = ?` 一条，
     于是每次删类型都会在生产库留下指向"不存在的类型"的孤儿行：
     后台台账里出现"标题为空"的绑定、发码台账挂着已不存在的类型，且白占表空间。
     （全库 0 外键、0 ON DELETE CASCADE —— 父子关系只能由应用层手写 DELETE。）
     因为 D1 没有交互式事务，三张表的删除必须进**一次 batch**：要么全删、要么全不删，
     绝不允许出现"类型没了、绑定还在"的半截状态。 */
  await ensureBindingsTable(env);
  await ensureCodeIssuesTable(env);
  // 先查后删：把"这次会连带清掉多少"算出来，随响应返回给前端（供提示/台账核对）。
  /* 注意：**不阻断删除、也不要求额外确认参数**——前端 assets/admin-data.js:291 是
     `api('admin/variants/'+id,{method:'DELETE'}).then(res=>res.ok…)`，裸发 DELETE、只看 res.ok。
     若这里改成"有绑定就返回 needConfirm 不删"，前端会显示【删除失败】且类型其实没删——
     正是我们这一轮要消灭的"失败当成功/成功当失败"反模式。因此后端照删（这是修 bug 的核心），
     counts 只是附加信息，前端将来想做确认框可自行先查。 */
  let bindCount = 0;
  let codeCount = 0;
  try {
    const rb = await env.DB.prepare('SELECT COUNT(*) AS n FROM resource_bindings WHERE variant_id = ?').bind(id).first();
    bindCount = rb ? (Number(rb.n) || 0) : 0;
  } catch (e) { /* 旧库无表按 0 */ }
  try {
    const ci = await env.DB.prepare('SELECT COUNT(*) AS n FROM code_issues WHERE variant_id = ?').bind(id).first();
    codeCount = ci ? (Number(ci.n) || 0) : 0;
  } catch (e) { /* 旧库无表按 0 */ }

  try {
    if (typeof env.DB.batch === 'function') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM resource_bindings WHERE variant_id = ?').bind(id),
        env.DB.prepare('DELETE FROM code_issues WHERE variant_id = ?').bind(id),
        env.DB.prepare('DELETE FROM product_variants WHERE id = ?').bind(id),
      ]);
    } else {
      /* 无 batch 的旧运行时：逐条执行（无原子性），任一步失败照常抛出、不吞——由调用方报失败 */
      await env.DB.prepare('DELETE FROM resource_bindings WHERE variant_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM code_issues WHERE variant_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM product_variants WHERE id = ?').bind(id).run();
    }
  } catch (eD) {
    return json({ ok: false, msg: '删除类型失败，请重试' }, 500);
  }
  try { const { audit } = await import('../../../_utils.js'); await audit(env, request, '删除类型', '#' + id + (bindCount || codeCount ? '（连带清除绑定 ' + bindCount + ' 条、发码 ' + codeCount + ' 条）' : '')); } catch (e) {}
  await clearPublicCache(request);
  return json({ ok: true, clearedBindings: bindCount, clearedCodes: codeCount });
}
