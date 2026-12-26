/**
 * POST /api/admin/batch
 * 批量操作资源（需登录）
 * body: { ids: [1,2,3], action: 'online'|'offline'|'delete'|'changeCat'|'changePrice', cid?: number, price?: number }
 *   online      批量显示（资源页可见，同时清掉隐藏标记）
 *   offline     批量下架（资源页不显示，同时清掉隐藏标记）
 *   delete      批量删除（同时删类型和统计）
 *   changeCat   批量修改分类（需 cid）
 *   changePrice 批量修改价格（需 price）
 *
 * v8xx（遗留问题 1【(is_online=1, is_hidden=1) 幽灵态】）：
 *   旧版 hide/show 只改 is_hidden、完全不动 is_online，于是【hide 一条已上架的资源】会造出
 *   (is_online=1, is_hidden=1) —— 前台两条查询都带 is_hidden=0 ⇒ 任何入口都看不到；
 *   而后台的"隐藏"口径是 (is_online=0 OR is_hidden=1) ⇒ 它又被算成隐藏。
 *   用户看到的是"我明明上架了，客户就是看不到"，且没有任何一个开关能把它救回来（要两个都改）。
 *   现在两态已经统一到 online / offline（两者都同时写 is_online 与 is_hidden，互斥、无幽灵态），
 *   hide/show 从白名单里删除，收到即 400 并明确告知新动作名。
 *   改前已确认前端无任何调用方（assets/admin-list.js 的 actionNames 只有
 *   online/offline/delete/changeCat/changePrice；assets/admin-data.js 的分类批量隐藏走的是
 *   admin/categories/{id} PUT，与本接口无关），删除是零影响。
 */
import { deleteBucketImages, ensureSoftDelete, json, productScopeOk, readJSON, requireAuth, requirePerm } from '../../_utils.js';
import { parsePerms, can } from '../../_perms.js';
import { CATEGORY_NAME_MAX, categoryExists, lengthLimitMsg, checkPrice, checkSort, checkBindLimit } from '../../_validate.js';

export async function onRequestPost(context) {
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;

  const b = await readJSON(request);
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : [];
  const action = String(b.action || '');

  /* v8xx（遗留问题 1）：hide / show 已废弃——它们只写 is_hidden、不动 is_online，
     会把【已上架的资源】改成一个前台后台都不认的 (is_online=1, is_hidden=1) 幽灵态。
     这里**在鉴权之前**就明确拒掉（而不是让它走 batch.online 权限再报"该功能未开放"），
     否则调用方拿到 403 会以为是自己权限不够，继续在旧动作上折腾。 */
  if (action === 'hide' || action === 'show') {
    return json({
      ok: false,
      msg: '批量' + (action === 'hide' ? '隐藏' : '显示') + '动作已废弃，请改用 ' + (action === 'hide' ? 'offline（批量下架）' : 'online（批量显示）'),
      deprecated: action,
      useInstead: action === 'hide' ? 'offline' : 'online',
    }, 400);
  }

  /* v671（老板 A 案：批量导入顺带包含建分类/建类型；团长要求防伪造）：
     导入遇到【新分类 / 新类型】时，前端**不调** categories / variants（那两个接口仍各要自己的权限），
     改调下面两条**导入专用动作**——本入口自己按 batch.import 判权。
     所以【只勾 batch.import 直接调新建分类接口】仍然 403，不存在"客户端塞个标记就绕过 cats.add"的后门。
     归属：分类 created_by = 当前账号；类型挂 product_id（跟着资源走）。
     C-1 范围锁：新建分类的 id 会追加进该账号的 catsScope（仅数组形态；'all' 本来就看得到），
     否则 A 建完分类自己看不到（99 不在 [6] 里），会变成"导入成功了但什么都不见了"。 */
  if (action === 'import.category' || action === 'import.variant') {
    const au = await requirePerm(env, request, 'batch.import');
    if (au instanceof Response) return au;

    if (action === 'import.category') {
      const name = String(b.name || '').trim();
      if (!name) return json({ ok: false, msg: '分类名不能为空' }, 400);
      /* 问题 9（规范 OPT-01）：批量导入新建分类同样 50 字上限（原来静默 slice 到 60） */
      { const _nErr = lengthLimitMsg(name, CATEGORY_NAME_MAX, '分类名称'); if (_nErr) return json({ ok: false, msg: _nErr }, 400); }
      const parentId = Number(b.parent_id) || 0;
      /* v7xx（权限审计 M2：同一动作两条路、锁只装在一条路上）：
         categories.js POST 有「父分类必须在授权范围内」的检查（v440 复检专门补的），
         而这里**同一个动作**只判了 batch.import —— 于是只勾了「批量导入」的账号可以通过
         导入把二级分类挂到别人的一级分类下面（等于在别人的树里造节点）。
         这里照抄 categories.js 的写法，并补上「父分类必须存在且是一级」的同一套结构校验。 */
      if (parentId !== 0 && au.role !== 'super') {
        const { catAllowed } = await import('../../_perms.js');
        if (!catAllowed(parentId, au.role, typeof au.perms === 'string' ? parsePerms(au.perms) : null)) {
          return json({ ok: false, msg: '该功能未开放' }, 403);
        }
      }
      if (parentId !== 0) {
        const parent = await env.DB.prepare('SELECT id, parent_id FROM categories WHERE id = ? AND deleted_at IS NULL').bind(parentId).first();
        if (!parent) return json({ ok: false, msg: '所属一级分类不存在' }, 400);
        if (Number(parent.parent_id) !== 0) return json({ ok: false, msg: '仅支持两级分类' }, 400);
      }
      /* v7.12（B-04）：导入建分类同样要 sort 上界校验 */
      let _sortIn = 0;
      if (b.sort !== undefined && b.sort !== null && b.sort !== '') {
        const _sChk = checkSort(b.sort, '排序值');
        if (!_sChk.ok) return json({ ok: false, msg: _sChk.msg, key: 'sort' }, 400);
        _sortIn = _sChk.value;
      }
      const ins = await env.DB.prepare('INSERT INTO categories (name, sort, parent_id, is_hidden, created_by) VALUES (?,?,?,?,?)')
        .bind(name, _sortIn, parentId, b.is_hidden ? 1 : 0, au.username).run();
      const newId = (ins.meta && ins.meta.last_row_id) || 0;
      /* v7xx（权限审计 M2 附带：业务接口顺手改权限表）：
         原来这里直接 `UPDATE admin_users SET perms=? WHERE username=?` —— 一个业务动作在写权限表，
         一次写错就是提权。现在收紧成三条硬约束，任何一条不满足就不追加（最坏结果是"新分类暂时看不到"）：
           ① 只改**我自己**那一行（按 id + utype='u' 定位，不只按 username 字符串匹配）；
           ② 只接受数组形态的 catsScope（'all' 本来就能看到，无需追加）；
           ③ 只在数组里**追加刚建的这一个 id**，不合并任何来自外部的 perms 内容。 */
      if (newId && au.role !== 'super' && au.utype === 'u') {
        try {
          const rawStr = typeof au.perms === 'string' ? au.perms : JSON.stringify(au.perms || {});
          const perms = parsePerms(rawStr);
          if (Array.isArray(perms.catsScope)) {
            const mine = await env.DB.prepare('SELECT id, perms FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(au.id).first();
            const rowPerms = mine && mine.perms ? JSON.parse(mine.perms) : null;
            if (rowPerms && Array.isArray(rowPerms.catsScope)) {
              const ids = rowPerms.catsScope.map(Number).filter((x) => x > 0);
              if (ids.indexOf(Number(newId)) === -1) {
                ids.push(Number(newId));
                rowPerms.catsScope = ids;
                await env.DB.prepare("UPDATE admin_users SET perms = ? WHERE id = ? AND deleted_at IS NULL")
                  .bind(JSON.stringify(rowPerms), au.id).run();
              }
            }
          }
        } catch (e) { /* 追加失败不影响建分类本身（最坏是这条资源暂时看不到） */ }
      }
      try {
        const { audit } = await import('../../_utils.js');
        await audit(env, request, '导入新建分类', name + (parentId ? ('（父类#' + parentId + '）') : ''));
      } catch (e) {}
      return json({ ok: true, id: newId, created_by: au.username });
    }

    /* import.variant：类型跟着资源走，先过范围锁（资源必须在授权分类内） */
    const productId = Number(b.productId || b.product_id) || 0;
    if (!productId) return json({ ok: false, msg: '缺少资源 ID' }, 400);
    const sc = await productScopeOk(env, auth, productId);
    if (sc.missing) return json({ ok: false, msg: '资源不存在或已删除' }, 404);
    if (!sc.ok) return json({ ok: false, msg: '该功能未开放' }, 403);
    /* v7.12（B-04）：导入建类型的 price / sort / bindLimit 同样要有边界（原来 1e18 能落库） */
    let _vPrice = 0;
    if (b.price !== undefined && b.price !== null && b.price !== '') {
      const _pChk = checkPrice(b.price, '类型价格');
      if (!_pChk.ok) return json({ ok: false, msg: _pChk.msg, key: 'price' }, 400);
      _vPrice = _pChk.value;
    }
    let _vSort = 0;
    if (b.sort !== undefined && b.sort !== null && b.sort !== '') {
      const _sChk2 = checkSort(b.sort, '排序值');
      if (!_sChk2.ok) return json({ ok: false, msg: _sChk2.msg, key: 'sort' }, 400);
      _vSort = _sChk2.value;
    }
    /* v7.19：绑定设备上限留空/0 = 无上限(0)；填了必须 1~100 整数；未传默认 1 */
    let _vBind = 1;
    if (b.bindLimit !== undefined && b.bindLimit !== null) {
      const _bs = String(b.bindLimit).trim();
      if (_bs === '' || Number(_bs) === 0) _vBind = 0;
      else {
        const _bChk = checkBindLimit(b.bindLimit, '绑定设备上限');
        if (!_bChk.ok) return json({ ok: false, msg: _bChk.msg, key: 'bindLimit' }, 400);
        _vBind = _bChk.value;
      }
    }
    const vr = await env.DB.prepare(
      `INSERT INTO product_variants (product_id, name, title, "desc", img, video, contact_url, price, sort, resource_code, resource_content, is_hidden, bind_limit)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(
      productId, String(b.name || '标准').slice(0, 60), String(b.title || ''), String(b.desc || ''),
      String(b.img || ''), String(b.video || ''), String(b.contactUrl || ''), _vPrice,
      _vSort, String(b.resourceCode || ''), String(b.resourceContent || ''),
      b.isHidden ? 1 : 0, _vBind
    ).run();
    return json({ ok: true, id: (vr.meta && vr.meta.last_row_id) || 0 });
  }

  /* v7.12（B-17）：先鉴权、再校验入参 —— 原来零权限账号 `POST /api/admin/batch {}` 拿到的是
     400「请选择资源」（入参校验在鉴权之前，等于把「参数不足」这种语义提前给了无权的人）。
     这里只要他有**任一**批量相关权限就继续往下走（后面每个动作再精确判权），一个都没有 → 403。 */
  {
    const _perms0 = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    const _acts = ['batch.import', 'batch.price', 'batch.online', 'batch.del', 'products.price', 'products.online', 'products.del', 'products.moveCat'];
    if (!_acts.some((a) => can(a, auth.role, _perms0))) return json({ ok: false, msg: '该功能未开放' }, 403);
  }
  if (ids.length === 0) return json({ ok: false, msg: '请选择资源' }, 400);
  /* #116：批量动作逐项鉴权 + 范围锁（选中的资源必须全部在授权范围内） */
  const ACT = { online: 'batch.online', offline: 'batch.online', delete: 'batch.del', changeCat: 'products.moveCat', changePrice: 'batch.price' };
  const need = ACT[action];
  if (need) {
    const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    if (!can(need, auth.role, perms)) return json({ ok: false, msg: '该功能未开放' }, 403);
    /* v637（QA P2）：把【资源已不存在】和【没权限】分开报。
       productScopeOk 对软删/查不到的资源返回 { ok:false, missing:true }，原来一律当权限问题回 403【该功能未开放】——
       用户明明有权限，却被告诉'功能未开放'，会以为系统坏了（实测：批量操作一条已删资源即触发）。
       现在：已不存在的按 409 明确报条数，真正的越权才 403。 */
    const missing = [];
    const denied = [];
    for (const pid of ids) {
      const sc = await productScopeOk(env, auth, pid);
      if (sc.missing) { missing.push(pid); continue; }
      if (!sc.ok) denied.push(pid);
    }
    if (missing.length) {
      return json({
        ok: false,
        msg: '其中 ' + missing.length + ' 条资源已不存在（可能已被删除），请刷新后重试',
        missing: missing.length,
        missingIds: missing,
      }, 409);
    }
    if (denied.length) return json({ ok: false, msg: '该功能未开放' }, 403);
    /* #116 范围锁：挪分类的目标分类也必须在授权范围内（防止把资源挪出自己范围/挪进别人的） */
    if (action === 'changeCat') {
      const { catAllowed } = await import('../../_perms.js');
      if (!catAllowed(Number(b.cid) || 0, auth.role, perms)) return json({ ok: false, msg: '该功能未开放' }, 403);
    }
  }
  // R307（用户 09-30）：单次批量操作最多 500 条的限制已取消，不再做条数限制；
  // 底层单次执行机制（placeholders + 事务）保持不变
  if (!['online', 'offline', 'delete', 'changeCat', 'changePrice'].includes(action)) {
    return json({ ok: false, msg: '未知操作' }, 400);
  }

  /* v348 条30：不设条数上限（按老板要求），但一条 SQL 能带的变量有上限——
     一次塞几千个 id 会整批报错。现在按 200 条一批拆分执行，选多少都能稳稳做完。 */
  const CHUNK = 200;
  const chunks = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const ph = (arr) => arr.map(() => '?').join(',');

  if (action === 'delete') {
    /* v439 复检修正：批量删除与单个删除口径统一——纯软删除进回收站（60 天），
       类型/资源码/统计/图片全部保留，恢复后资源完整可用（此前批删硬删了类型/统计/图仓，
       恢复出来是空壳）。到期彻底清除由 track.js 日清扫负责（届时才清图仓）。 */
    for (const c of chunks) {
      await env.DB.prepare(`UPDATE products SET deleted_at = datetime('now') WHERE id IN (${ph(c)})`).bind(...c).run();
    }
  } else if (action === 'changeCat') {
    const cid = Number(b.cid);
    if (isNaN(cid)) return json({ ok: false, msg: '请提供分类 ID' }, 400);
    /* DEF-02：批量挪分类同样校验目标分类存在（cid=0【全部】放行） */
    if (!(await categoryExists(env, cid))) return json({ ok: false, msg: '所属分类不存在' }, 400);
    for (const c of chunks) {
      await env.DB.prepare(
        `UPDATE products SET cid = ?, updated_at = datetime('now') WHERE id IN (${ph(c)}) AND deleted_at IS NULL`
      ).bind(cid, ...c).run();
    }
  } else if (action === 'changePrice') {
    const price = Number(b.price);
    if (isNaN(price) || price < 0) return json({ ok: false, msg: '请提供有效价格' }, 400);
    for (const c of chunks) {
      await env.DB.prepare(
        `UPDATE products SET price = ?, updated_at = datetime('now') WHERE id IN (${ph(c)}) AND deleted_at IS NULL`
      ).bind(price, ...c).run();
    }
  } else if (action === 'online') {
    // 两态：显示 = is_online=1 且清掉 is_hidden（旧隐藏数据也能真正显示）
    for (const c of chunks) {
      await env.DB.prepare(
        `UPDATE products SET is_online = 1, is_hidden = 0, updated_at = datetime('now') WHERE id IN (${ph(c)}) AND deleted_at IS NULL`
      ).bind(...c).run();
    }
  } else if (action === 'offline') {
    // 两态：隐藏 = is_online=0 且清掉 is_hidden
    for (const c of chunks) {
      await env.DB.prepare(
        `UPDATE products SET is_online = 0, is_hidden = 0, updated_at = datetime('now') WHERE id IN (${ph(c)}) AND deleted_at IS NULL`
      ).bind(...c).run();
    }
  } else {
    /* v8xx：原来这里是 hide/show 的兼容分支（只写 is_hidden）。
       hide/show 已在入口处 400 拒掉、也不在白名单里，这里理论上到不了；
       保留一条防御性返回，避免以后有人往白名单里加动作却忘了加分支时"静默成功但什么都没改"。 */
    return json({ ok: false, msg: '未知操作' }, 400);
  }

  /* v440：批量动作留痕（#64 口径补全） */
  try {
    const LABEL = { online: '批量上架', offline: '批量下架', delete: '批量删除（进回收站）', changeCat: '批量挪分类', changePrice: '批量修改价格' };
    const { audit } = await import('../../_utils.js');
    await audit(env, request, LABEL[action] || ('批量' + action), ids.length + ' 个资源' + (action === 'changeCat' ? (' → 分类#' + b.cid) : action === 'changePrice' ? (' → ' + b.price) : ''));
  } catch (e) {}
  /* v633：批量操作也要清公开缓存。
     单条编辑/删除一直都清，唯独批量没清——于是【批量修改价格/批量上下架】之后前台最多 20 秒还是旧数据，
     用户改完刷新发现没变，会以为批量根本没生效。现在与单条同口径。 */
  try { const { clearPublicCache } = await import('../../_utils.js'); await clearPublicCache(request); } catch (eC) {}
  return json({ ok: true, count: ids.length });
}
