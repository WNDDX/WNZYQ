/**
 * 资源类型管理（需登录）
 * GET  /api/admin/variants?product_id=xxx  → 某资源的类型列表
 * POST /api/admin/variants                   → 新增类型
 * body: { productId, name, desc, img, video, contactUrl, sort, resourceCode, resourceContent, isHidden }
 */
import { json, requireAuth, requirePerm, productScopeOk, readJSON, cleanVariant, ensureVariantColumns, ensureBindingsTable, ensureCodeIssuesTable } from '../../_utils.js';
import { visibleCode, parsePerms } from '../../_perms.js';

export async function onRequestGet(context) {
  const { env, request } = context;
  const auth = await requirePerm(env, request, 'products.view');
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const productId = Number(url.searchParams.get('product_id') || 0);
  if (!productId) return json({ ok: false, msg: '缺少资源类型' }, 400);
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
    item.resourceCode = visibleCode(item.resourceCode, auth.role, perms, sc.createdBy, auth.username, sc.cid); /* #116 信息锁 */
    list.push(item);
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
  if (!productId) return json({ ok: false, msg: '缺少资源 ID' }, 400);
  if (!name) return json({ ok: false, msg: '请填写类型名称' }, 400);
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

  // R106：绑定设备上限挪进类型表单（<1 或非法一律按 1）
  const bindLimit = Math.max(1, parseInt(b.bindLimit, 10) || 1);
  /* X1/v440：掩码兜底——复制资源时前端可能把列表里的打码头【●●●●】原样回传，入库前置空 */
  var newCode = String(b.resourceCode || '').trim();
  if (newCode === '●●●●') newCode = '';
  /* v546b：资源码统一 8 位大写字母/数字（前台解锁按 8 位自动提交，短码永远解不开） */
  newCode = newCode ? newCode.toUpperCase() : '';
  if (newCode && !/^[A-Z0-9]{8}$/.test(newCode)) return json({ ok: false, msg: '资源码须为 8 位字母或数字' }, 400);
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
      Number(b.price) || 0,
      Number(b.sort) || 0,
      newCode, /* v440：掩码兜底后的码 */
      String(b.resourceContent || ''),
      b.isHidden ? 1 : 0,
      bindLimit
    )
    .run();

  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '新增类型', name); } catch (e) {}
  return json({ ok: true, id: r.meta.last_row_id });
  } catch (e1) { return json({ ok: false, msg: '新增类型错误：' + (e1 && e1.message ? e1.message : String(e1)) }, 500); }
}
