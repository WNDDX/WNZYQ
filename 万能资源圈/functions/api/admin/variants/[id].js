/**
 * 资源类型的更新/删除（需登录）
 * PUT    /api/admin/variants/:id   → 更新类型
 * DELETE /api/admin/variants/:id   → 删除类型
 */
import { clearPublicCache, ensureBindingsTable, ensureCodeIssuesTable, ensureSoftDelete, ensureVariantColumns, json, productScopeOk, readJSON, requireAuth, requirePerm, sweepDroppedKeys } from '../../../_utils.js';

/* #116 信息锁：掩码回写保护——前端回显的码是掩码 ●●●●，保存时保留库里的真码 */
export async function onRequestPut(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  const auth = await requirePerm(env, request, 'products.edit');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '缺少类型 id' }, 400);

  const b = await readJSON(request);
  const name = String(b.name || '').trim();
  if (!name) return json({ ok: false, msg: '请填写类型名称' }, 400);
  await ensureVariantColumns(env);

  /* #116 范围锁：经类型找资源校验 */
  const vrow = await env.DB.prepare('SELECT product_id FROM product_variants WHERE id = ?').bind(id).first();
  if (!vrow) return json({ ok: false, msg: '类型不存在' }, 404);
  const sc = await productScopeOk(env, auth, vrow.product_id);
  if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);

  /* v354：改类型前记下旧内容——保存后把"旧有新无"的上传文件自动追删（后端核对全库引用，绝不误删） */
  let __oldVariant = '';
  let __oldCode = '';
  let __oldContent = ''; /* v7xx（M7）：掩码提交时要还原的专属内容 */
  try {
    const __or = await env.DB.prepare('SELECT "desc",img,video,resource_content,resource_code FROM product_variants WHERE id = ?').bind(id).first();
    if (__or) {
      __oldVariant = [__or.desc, __or.img, __or.video, __or.resource_content].join('\n');
      __oldCode = __or.resource_code || '';
      __oldContent = __or.resource_content || '';
    }
  } catch (e) {}

  /* #116 信息锁：无权看码的人提交掩码 → 保留原码 */
  let outCode = String(b.resourceCode || '');
  const __codeRaw = outCode;
  const __masked = (__codeRaw === '●●●●');
  if (__masked) outCode = __oldCode;
  /* v546b：只校验【这次真的改了码】的情况——老数据里的短码原样保留，不至于一编辑就存不回去 */
  outCode = outCode ? String(outCode).toUpperCase() : '';
  const __codeChanged = !__masked && outCode !== String(__oldCode || '').toUpperCase();
  if (__codeChanged && outCode && !/^[A-Z0-9]{8}$/.test(outCode)) return json({ ok: false, msg: '资源码须为 8 位字母或数字' }, 400);

  /* 专属内容：三种情况要分开看
       ① body 里压根没有这个字段        → 保留原值（改前 `String(b.resourceContent || '')` 会清空）
       ② 掩码回写且内容为空串（看不到码的人保存表单，编辑器被清过）→ 保留原值，**不算改动**
       ③ 其余（正常提交）              → 用提交值，且与旧值不同就算"改了专属内容" */
  const __hasContentKey = ('resourceContent' in b) || ('resource_content' in b);
  const __contentRaw = String(b.resourceContent != null ? b.resourceContent : (b.resource_content != null ? b.resource_content : ''));
  const __contentMaskArtifact = __masked && __contentRaw === '' && String(__oldContent || '') !== '';
  const __contentChanged = __hasContentKey && !__contentMaskArtifact && __contentRaw !== String(__oldContent || '');
  const outContent = (!__hasContentKey || __contentMaskArtifact) ? __oldContent : __contentRaw;

  /* v7xx（权限审计 M7：编辑类型可绕过 products.code 改码）。
     风险：`products.edit` 的语义是"能改这个类型"，但请求体里的 resourceCode / resourceContent
     是**码本身的写入通道**——有 edit 没有 code 的账号直写 resource_code，就能把已经发给客户的码
     改掉（客户手上的码当场失效），绕过 `products.code` 这把功能锁。
     口径：**只有真的改了码 / 专属内容**才额外要 products.code；
       · 普通编辑（名称/图片/价格/排序/绑定上限）行为完全不变，仍只需 products.edit；
       · 掩码回写（●●●● + 空内容）不算"改"，不触发（否则无权看码的人连改名都会被 403）。 */
  if (__codeChanged || __contentChanged) {
    const __g = await requirePerm(env, request, 'products.code');
    if (__g instanceof Response) return __g;
  }

  // R106：绑定设备上限挪进类型表单（<1 或非法一律按 1）
  const bindLimit = Math.max(1, parseInt(b.bindLimit, 10) || 1);
  await env.DB.prepare(
    `UPDATE product_variants SET name=?, title=?, "desc"=?, img=?, video=?, contact_url=?, price=?, sort=?, resource_code=?, resource_content=?, is_hidden=?, bind_limit=?
     WHERE id=?`
  )
    .bind(
      name,
      String(b.title || '').trim(),
      String(b.desc || ''),
      String(b.img || ''),
      String(b.video || ''),
      String(b.contactUrl || ''),
      Number(b.price) || 0,
      Number(b.sort) || 0,
      outCode,
      outContent, /* v7xx：掩码/未传字段 → 保留原专属内容（改前会被清空） */
      b.isHidden ? 1 : 0,
      bindLimit,
      id
    )
    .run();

  await clearPublicCache(request);
  try { await sweepDroppedKeys(env, __oldVariant, JSON.stringify({ d: b.desc, i: b.img, v: b.video, r: b.resourceContent })); } catch (e) {} /* v354 */
  try { const { audit } = await import('../../../_utils.js'); await audit(env, request, '编辑类型', String(b.name || '') || ('#' + id)); } catch (e) {}
  return json({ ok: true });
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
  if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);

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
