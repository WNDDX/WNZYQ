/**
 * 管理后台分类的更新/删除（需登录）
 * PUT    /api/admin/categories/:id   → 更新分类（支持部分字段：name/sort/parent_id/is_hidden 任一组合）
 * DELETE /api/admin/categories/:id   → 删除分类（子分类一并删除，其下资源归入【全部】cid=0）
 *
 * 契约与前端 assets/admin.js 对齐：
 *  - 单字段更新：{ is_hidden } 切换显示隐藏；{ sort } 拖拽排序保存
 *  - 完整保存：{ name, sort, parent_id, is_hidden }（编辑弹窗确定）
 */
import { audit, clearPublicCache, ensureAdminUsers, ensureSoftDelete, json, readJSON, requireAuth, requirePerm } from '../../../_utils.js';
import { parsePerms, catAllowed } from '../../../_perms.js';
import { CATEGORY_NAME_MAX, lengthLimitMsg, checkSort, failBody } from '../../../_validate.js';
import { buildCatProductMapStmts } from '../../../_catmap.js';

/* #116：sub 只能改/删自己创建的分类（cats.edit/del），超管不限 */
async function catScopeOk(env, auth, catId, needEdit) {
  const row = await env.DB.prepare('SELECT id, created_by FROM categories WHERE id = ? AND deleted_at IS NULL').bind(Number(catId) || 0).first();
  if (!row) return { ok: false, missing: true };
  if (auth.role === 'super') return { ok: true, row };
  const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  if (!catAllowed(Number(catId) || 0, auth.role, perms)) return { ok: false };
  if (row.created_by !== auth.username) return { ok: false }; /* 上级建的分类不能动 */
  return { ok: true, row };
}

// 允许更新的字段白名单（防止请求体传入非法字段名）
const ALLOWED_CAT_FIELDS = ['name', 'sort', 'parent_id', 'is_hidden'];

export async function onRequestPut(context) {
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  /* v664：先读 body，才能分清这次是【拖动排序】还是【编辑分类】——
     只传 sort 一个字段 → 要 cats.sort；带了 name/parent_id/is_hidden → 要 cats.edit。
     readJSON 只吃 body，requirePerm 只读 Cookie/头，两者顺序互不影响。 */
  const b = await readJSON(request);
  const __keys = Object.keys(b || {}).filter((k) => ALLOWED_CAT_FIELDS.indexOf(k) !== -1);
  const __sortOnly = __keys.length === 1 && __keys[0] === 'sort';
  const auth = await requirePerm(env, request, __sortOnly ? 'cats.sort' : 'cats.edit');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '数据失效' }, 400); // 【全部】(id=0) 不可改
  const _sc = await catScopeOk(env, auth, id, true);
  /* v7.12（B-23）：分类不存在/已软删 → 404（原来一律 403「该功能未开放」，
     用户会把「记录已被删」误报成「你没权限」，跑去找管理员开权限） */
  if (!_sc.ok) return json({ ok: false, msg: _sc.missing ? '数据失效' : '该功能未开放' }, _sc.missing ? 404 : 403);

  const sets = [];
  const vals = [];

  // 只处理白名单内的字段
  if (b.name !== undefined && ALLOWED_CAT_FIELDS.includes('name')) {
    const name = String(b.name || '').trim();
    if (!name) return json({ ok: false, msg: '请先填写' }, 400);
    /* 问题 9（规范 OPT-01）：分类名上限 50 字 */
    const _nErr = lengthLimitMsg(name, CATEGORY_NAME_MAX, '分类名称');
    if (_nErr) return json({ ok: false, msg: _nErr }, 400);
    sets.push('name=?'); vals.push(name);
  }
  if (b.sort !== undefined && ALLOWED_CAT_FIELDS.includes('sort')) {
    /* v7.12（B-04 数值边界）：sort 0~999999 整数（原来 1e18 能落库 → 整表读不出来） */
    if (b.sort === null || b.sort === '') { sets.push('sort=?'); vals.push(0); }
    else {
      const _s = checkSort(b.sort, '排序值');
      if (!_s.ok) return json({ ok: false, msg: _s.msg, key: 'sort' }, 400);
      sets.push('sort=?'); vals.push(_s.value);
    }
  }
  if (b.parent_id !== undefined && ALLOWED_CAT_FIELDS.includes('parent_id')) {
    const parentId = Number(b.parent_id) || 0;
    if (parentId !== 0) {
      const parent = await env.DB.prepare('SELECT id, parent_id FROM categories WHERE id = ? AND deleted_at IS NULL').bind(parentId).first();
      if (!parent) return json({ ok: false, msg: '数据失效' }, 400);
      if (Number(parent.parent_id) !== 0) return json({ ok: false, msg: '操作受限' }, 400);
      if (Number(parent.id) === id) return json({ ok: false, msg: '操作受限' }, 400);
    }
    sets.push('parent_id=?'); vals.push(parentId);
  }
  if (b.is_hidden !== undefined && ALLOWED_CAT_FIELDS.includes('is_hidden')) { sets.push('is_hidden=?'); vals.push(b.is_hidden ? 1 : 0); }

  if (!sets.length) return json({ ok: false, msg: '数据失效' }, 400);
  vals.push(id);
  await env.DB.prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id=?`).bind(...vals).run();

  await clearPublicCache(request);
  try { const { audit } = await import('../../../_utils.js'); await audit(env, request, '修改分类', '#' + id); } catch (e) {}
  return json({ ok: true });
}

export async function onRequestDelete(context) {
  try { /* v441b：错误自曝壳——线上 500 黑盒改为返回具体错误 */
  const { env, request, params } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'cats.del');
  if (auth instanceof Response) return auth;

  const id = Number(params.id);
  if (!id) return json({ ok: false, msg: '数据失效' }, 400); // 【全部】(id=0) 不可删
  const _sc = await catScopeOk(env, auth, id, false);
  if (!_sc.ok) return json({ ok: false, msg: _sc.missing ? '数据失效' : '该功能未开放' }, _sc.missing ? 404 : 403);

  // 子分类 id 一并删除
  const { results: children } = await env.DB.prepare(
    'SELECT id FROM categories WHERE parent_id = ? AND deleted_at IS NULL'
  ).bind(id).all();
  /* v7xx（权限审计 M1：级联删子分类不校验范围）：
     原来 catScopeOk 只校验了目标分类 `id` 自己，随后把 children **全部**一起软删——
     子分类若是授权之后由别人新建的（不在 catsScope 里，expandCatsScope 只在授权那一刻展开），
     也会被顺手删掉（跨账号删别人的分类，且进回收站 60 天）。
     现在逐个校验子分类：有一个不在我权限内就整体拒绝，**不做部分删除**——
     否则会出现「父分类删了、子分类还在」，子分类的 parent_id 指向一个已删分类，
     树结构和前台分类接口都会处于中间态。 */
  const ids = [id];
  for (const c of (children || [])) {
    const _csc = await catScopeOk(env, auth, c.id, false);
    if (!_csc.ok) {
      return json({ ok: false, msg: '操作受限' }, 403);
    }
    ids.push(Number(c.id));
  }

  /* v439 #68：删除改软删除（进回收站保 60 天）——子分类一并进回收站。 */
  /* v789（数据一致性洞3）：删除分类时**必须处理其下资源的 cid**。
     原来只把分类置 deleted_at，代码里根本没有"其下资源归入【全部】cid=0"这段（文件头注释是假的）。
     后果：分类一删，/api/products 的子分类查询带 `deleted_at IS NULL` → 这批资源的分类入口没了，
     它们从所有分类视图消失，却仍在【全部】/首页可见 —— "资源还在、分类里找不到"，且后台无修复入口。
     修法：软删分类的同时把它（含子分类）名下的资源 cid 改指 0（【全部】），并同步 updated_at 让前台版本号刷新。
     两条 UPDATE 进**一次 batch**（D1 无交互式事务，batch 是唯一原子手段）：要么都生效、要么都不生效，
     绝不出现"分类删了、资源 cid 还指着已删分类"的半截状态。 */
  const placeholders = ids.map(() => '?').join(',');
  /* v7.12（L-02：恢复分类回填资源归属）：在把 cid 改 0 之前，先把「哪些资源因为删这些分类被挪走」
     记进 category_restore_map（cat_id, product_id）。回收站恢复分类时按这份名单回写 cid。
     ⚠ 必须在 UPDATE products 之前 snapshot —— 放同一次 batch 里、插在两条 UPDATE 之前。 */
  /* v7.41（ADV-08）：这一批被连带软删的分类（父 + 子）共写一个 deleted_batch 批次号，
     回收站恢复父分类时按同一批次把子分类一起恢复（原来只有 deleted_at，恢复端无从区分「同批级联删」
     与「后来手工单独删」，只恢复了父类 → 子类滞留回收站 60 天后被彻底清）。
     列由 ensureSoftDelete 幂等补（老库首次访问自动 ALTER）。 */
  const _delBatch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const mapPlan = await buildCatProductMapStmts(env, ids);
  const delStmts = mapPlan.stmts.concat([
    env.DB.prepare(
      `UPDATE products SET cid = 0, updated_at = datetime('now') WHERE cid IN (${placeholders}) AND deleted_at IS NULL`
    ).bind(...ids),
    env.DB.prepare(
      `UPDATE categories SET deleted_at = datetime('now'), deleted_batch = ? WHERE id IN (${placeholders})`
    ).bind(_delBatch, ...ids),
  ]);
  let movedProducts = 0;
  const updIdx = mapPlan.stmts.length; /* 更新 products 那条语句在 delStmts 里的位置（前面有 N 条映射插入） */
  if (typeof env.DB.batch === 'function') {
    const res = await env.DB.batch(delStmts);
    movedProducts = Number((res && res[updIdx] && res[updIdx].meta && res[updIdx].meta.changes) || 0);
  } else {
    for (let si = 0; si < delStmts.length; si++) {
      const r = await delStmts[si].run();
      if (si === updIdx) movedProducts = Number((r && r.meta && r.meta.changes) || 0);
    }
  }
  await audit(env, request, '删除分类（进回收站）', ids.length + ' 个分类' + (movedProducts ? '，' + movedProducts + ' 个资源归入【全部】' : ''));

  await clearPublicCache(request);
  return json({ ok: true, movedProducts });
  } catch (eD) { return json(failBody('删除分类', eD, '删除失败'), 500); }
}
