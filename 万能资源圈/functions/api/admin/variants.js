/**
 * 资源类型管理（需登录）
 * GET  /api/admin/variants?product_id=xxx  → 某资源的类型列表
 * POST /api/admin/variants                   → 新增类型
 * body: { productId, name, desc, img, video, contactUrl, sort, resourceCode, resourceContent, isHidden }
 */
import { clearPublicCache, json, requireAuth, requirePerm, productScopeOk, readJSON, cleanVariant, ensureVariantColumns, ensureBindingsTable, ensureCodeIssuesTable } from '../../_utils.js';
import { maskVariant, parsePerms } from '../../_perms.js';
import { checkPrice, checkSort, checkBindLimit, failBody } from '../../_validate.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const auth = await requirePerm(env, request, 'products.view');
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const productId = Number(url.searchParams.get('product_id') || 0);
  if (!productId) return json({ ok: false, msg: '数据失效' }, 400);
  await ensureVariantColumns(env);

  /* #116 范围锁 */
  const sc = await productScopeOk(env, auth, productId);
  if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);

  const { results } = await env.DB.prepare(
    'SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort ASC, id ASC'
  ).bind(productId).all();

  // R92：顺带返回每类型的已绑定设备数（后台类型行的【绑定 N】徽章用）
  await ensureBindingsTable(env);
  // R106：绑定计数查询防御——表异常时按 0 处理，不再让整个类型列表 500
  let bindRows = [];
  try {
    const r = await env.DB.prepare(
      'SELECT variant_id, COUNT(*) AS n FROM resource_bindings WHERE product_id = ? GROUP BY variant_id'
    ).bind(productId).all();
    bindRows = r.results || [];
  } catch (e) { console.error('R106 绑定计数查询失败（按0兜底）:', e && e.message); }
  const bindMap = {};
  for (const r of bindRows) bindMap[r.variant_id] = r.n;

  await ensureCodeIssuesTable(env);
  const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const list = [];
  for (const v of results) {
    const item = Object.assign(cleanVariant(v), {
      bindings: bindMap[v.id] || 0,
    });
    /* v7.41（ADV-02）：原来这里只打码 resourceCode，漏清 resourceContent ——
       改调 _perms.maskVariant（与资源列表/详情/首屏同一份判定：无 info.view 或码不可见 → 内容一并清空、hasContent=false） */
    list.push(maskVariant(item, auth, { perms, createdBy: sc.createdBy, cid: sc.cid }));
  }
  return json({ ok: true, list });
}

export async function onRequestPost(context) {
  try { /* v441b：错误自曝壳 */
  const { env, request } = context;
  const auth = await requirePerm(env, request, 'products.add');
  if (auth instanceof Response) return auth;

  const b = await readJSON(request);
  const productId = Number(b.productId) || 0;
  const name = String(b.name || '').trim();
  if (!productId) return json({ ok: false, msg: '数据失效' }, 400);
  if (!name) return json({ ok: false, msg: '请先填写' }, 400);
  await ensureVariantColumns(env);

  /* #116 范围锁 */
  const sc = await productScopeOk(env, auth, productId);
  if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);

  /* v7xx（权限审计 M7：新建类型可绕过 products.code 直写资源码）。
     风险：`products.add` 的语义是"能建类型"，但请求体里的 resourceCode / resourceContent
     是**资源码本身的写入通道**——有 add 没有 code 的账号，建一个带码的类型就等于直接设码，
     绕开了 `products.code`（发码/改码是单独一项权限，它决定客户手里的码还能不能用）。
     口径：只有真的带了**非空**的码/专属内容才额外要 products.code；
     只填名称/图片/价格的普通新增完全不受影响（前端表单这两个字段默认是空串，不能误伤）。
     `●●●●` 是列表下发的掩码，复制资源时会被原样回传（下面 newCode 会把它兜底成空串），
     它不是"要设码"，所以也算普通新增。 */
  {
    const __hasCodeKey = ('resourceCode' in b) || ('resource_code' in b);
    const __hasContentKey = ('resourceContent' in b) || ('resource_content' in b);
    const __codeIn = String(b.resourceCode != null ? b.resourceCode : (b.resource_code != null ? b.resource_code : '')).trim();
    const __contentIn = String(b.resourceContent != null ? b.resourceContent : (b.resource_content != null ? b.resource_content : '')).trim();
    const __wantsCode = (__hasCodeKey && __codeIn && __codeIn !== '●●●●') || (__hasContentKey && __contentIn);
    if (__wantsCode) {
      const __g = await requirePerm(env, request, 'products.code');
      if (__g instanceof Response) return __g;
    }
  }

  /* v7.12（B-04 数值边界）：price / sort / bindLimit 上界校验（只校验这次真传了的字段）。
     v7.12 C4（QA 验收）：**显式传了 0（或任何 <1 的数值）要 400**，不再静默归一成 1 ——
     同一语义的 settings.resource_bind_limit=0 早就是 400，两处必须一套口径（规范 §10 铁律 10）。
     区间/文案只认 _validate.checkBindLimit 这一处（1~100 整数）；未传 / undefined / null / ''（含纯空白）
     仍按默认 1，正常创建不受影响。 */
  let _price = 0;
  if (b.price !== undefined && b.price !== null && b.price !== '') {
    const _p = checkPrice(b.price, '类型价格');
    if (!_p.ok) return json({ ok: false, msg: _p.msg, key: 'price' }, 400);
    _price = _p.value;
  }
  let _sort = 0;
  if (b.sort !== undefined && b.sort !== null && b.sort !== '') {
    const _s = checkSort(b.sort, '排序值');
    if (!_s.ok) return json({ ok: false, msg: _s.msg, key: 'sort' }, 400);
    _sort = _s.value;
  }
  /* v7.19（老板 12-26）：绑定设备上限【留空=无上限】，落库 bind_limit=0；
     填了仍是 1~100 整数（显式 0 也视作无上限；负数/小数/>100/非数字 → 400）。
     未传该字段（老调用方）保持默认 1 不变。 */
  let bindLimit = 1;
  const __bindHas = Object.prototype.hasOwnProperty.call(b, 'bindLimit') || Object.prototype.hasOwnProperty.call(b, 'bind_limit');
  const __bindRaw = (b.bindLimit != null ? b.bindLimit : b.bind_limit);
  const __bindStr = (__bindRaw === undefined || __bindRaw === null) ? '' : String(__bindRaw).trim();
  if (__bindHas && __bindStr === '') {
    bindLimit = 0; /* 显式留空 = 无上限 */
  } else if (__bindHas && Number(__bindStr) === 0) {
    bindLimit = 0; /* 0 = 无上限（兼容 API 调用） */
  } else if (__bindStr !== '') {
    const _b = checkBindLimit(__bindRaw, '绑定设备上限');
    if (!_b.ok) return json({ ok: false, msg: _b.msg, key: 'bindLimit' }, 400);
    bindLimit = _b.value;
  }
  /* X1/v440：掩码兜底——复制资源时前端可能把列表里的打码头【●●●●】原样回传，入库前置空 */
  var newCode = String(b.resourceCode || '').trim();
  if (newCode === '●●●●') newCode = '';
  /* v546b：资源码统一 8 位大写字母/数字（前台解锁按 8 位自动提交，短码永远解不开） */
  newCode = newCode ? newCode.toUpperCase() : '';
  if (newCode && !/^[A-Z0-9]{8}$/.test(newCode)) return json({ ok: false, msg: '数据失效' }, 400);
  const r = await env.DB.prepare(
    `INSERT INTO product_variants (product_id, name, title, "desc", img, video, contact_url, price, sort, resource_code, resource_content, is_hidden, bind_limit)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  )
    .bind(
      productId,
      name,
      String(b.title || '').trim(),
      String(b.desc || ''),
      String(b.img || ''),
      String(b.video || ''),
      String(b.contactUrl || ''),
      _price,
      _sort,
      newCode, /* v440：掩码兜底后的码 */
      String(b.resourceContent || ''),
      b.isHidden ? 1 : 0,
      bindLimit
    )
    .run();

  /* v7.22（S-18）：新建类型后公开缓存必须失效 —— 原来只有【改/删】清，新类型要等
     /api/products 20 秒 / 单品详情靠请求时重算，后台已显示、前台看不到。 */
  try { await clearPublicCache(request); } catch (eC) {}
  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '新增类型', name); } catch (e) {}
  return json({ ok: true, id: r.meta.last_row_id });
  } catch (e1) { return json(failBody('新增类型', e1, '新增失败'), 500); }
}
