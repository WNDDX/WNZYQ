/**
 * GET    /api/admin/recycle          → 回收站列表（软删除的资源/分类 + 已删除公告），顺带清理满 60 天的
 * POST   /api/admin/recycle          → { op: 'restore' | 'purge', kind: 'product' | 'category' | 'ann', id }
 * v439 #68：删除全部走软删除进回收站，保 60 天（复用 60 天自动清理口径：到期彻底清）
 * v687（老板 11-21 04:10）：**彻底删除账号前，先把名下资源/分类归属转给超级管理员，再删账号**（顺序不能反，见 transferOwnedToSuper）
 * v7.7（老板 12-23 第 1 条「同类逻辑归一成一套标准」）：到期清理走 `functions/_cleanup.js` 统一标准
 *   （`purgeExpiredRecycle`）；`dbBatch` / `transferOwnedToSuper` 也改成 import 同一份，本文件不再自留副本。
 */
import { json, requireAuth, requirePerm, ensureSoftDelete, ensureAdminUsers, audit, clearPublicCache, scheduleSql } from '../../_utils.js';
import { parsePerms, can, catScopeSQL } from '../../_perms.js';
import { purgeExpiredRecycle, purgeOneProduct, dbBatch, transferOwnedToSuper } from '../../_cleanup.js';
import { restoreCatProducts, clearCatProductMap } from '../../_catmap.js';
import { failBody } from '../../_validate.js';

/* 说明：`dbBatch`（D1 的 batch() 原子提交）与 `transferOwnedToSuper`（彻底删账号前先转归属给超管）
   已搬到 `functions/_cleanup.js`（v7.7 统一标准），这里只 import，**不再留副本**——
   两份实现 = 迟早打架。原因与不变量见 `_cleanup.js` 里这两个函数的注释。 */

export async function onRequestGet(context) {
  const { env, request } = context;
  /* v676（老板：权限放开、授予时把关）：回收站列表改判 danger.recycle（原来是 products.view，
     等于【能看资源就能看回收站】）。恢复/彻底删仍走各自的 products.restore / products.purge。 */
  const auth = await requirePerm(env, request, 'danger.recycle');
  if (auth instanceof Response) return auth;
  await ensureSoftDelete(env);
  const myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const scope = catScopeSQL(auth.role, myPerms);

  /* 满 60 天的回收站条目彻底清除 —— v7.7 起统一走 `functions/_cleanup.js` 的 purgeExpiredRecycle()
     （资源联动清类型/统计/绑定/发码/图仓文件；子账号先转归属再删；分类摘 cid 与 parent_id 后删；软删公告从 JSON 摘除）。
     这里不再自写 DELETE：保留期口径全站只有一份（老板 12-23 第 1 条）。清理失败不阻塞列表。 */
  try { await purgeExpiredRecycle(env, { request: request }); } catch (e) { console.error('回收站到期清理失败（不阻塞列表）:', e && e.message); }

  let prows;
  if (scope) {
    prows = (await env.DB.prepare("SELECT id, title, img, deleted_at, (SELECT COUNT(*) FROM stats s WHERE s.product_id = products.id AND s.type='favorite') AS favorites FROM products WHERE deleted_at IS NOT NULL AND " + scope.clause + " ORDER BY deleted_at DESC").bind(...scope.ids).all()).results || [];
  } else {
    prows = (await env.DB.prepare("SELECT id, title, img, deleted_at, (SELECT COUNT(*) FROM stats s WHERE s.product_id = products.id AND s.type='favorite') AS favorites FROM products WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC").all()).results || [];
  }
  const { results: crows } = await env.DB.prepare("SELECT id, name, deleted_at FROM categories WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC").all();

  /* 公告：settings.announcements JSON 里带 deleted 标记的条目 */
  let anns = [];
  try {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
    if (row && row.value) {
      const arr = JSON.parse(row.value);
      anns = (arr || []).filter(a => a.deleted).map(a => ({ id: a.id, title: a.title, deleted_at: a.deletedAt || '' }));
    }
  } catch (e) {}

  /* v680（老板 11-21：删账号要能回收）：账号也进回收站。
     只有超级管理员看得到——账号是权限体系本身，子账号不该看到【有哪些账号被删过】。 */
  let arows = [];
  if (auth.role === 'super') {
    try {
      await env.DB.prepare("ALTER TABLE admin_users ADD COLUMN deleted_at TEXT").run();
    } catch (e) {}
    try {
      /* v687（老板 11-21 04:10）：顺带带上【这个账号名下有多少资源】——
         前端【彻底删除账号】的确认框要说清【这 N 个资源会转到超级管理员名下】。
         `created_by` 存的是用户名，所以按 username 相关子查询计数（回收站里的资源也算，因为它同样会被转走）。 */
      arows = (await env.DB.prepare("SELECT u.id, u.username, u.role, u.deleted_at, (SELECT COUNT(*) FROM products WHERE created_by = u.username) AS product_count FROM admin_users u WHERE u.deleted_at IS NOT NULL ORDER BY u.deleted_at DESC").all()).results || [];
    } catch (e) { arows = []; }
  }

  return json({ ok: true, products: prows || [], categories: crows || [], announcements: anns, accounts: arows });
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;
  await ensureSoftDelete(env);
  /* v687：`admin_users` 的列迁移（`deleted_at` / `status_before`）统一走 ensureAdminUsers。
     这里必须显式调一次——本文件的 GET/POST 都不经过 users.js，而【只被回收站访问过的 isolate】
     如果缺这一列，下面恢复账号的 UPDATE 会 `no such column: status_before` → 恢复直接 500。
     （v684 就因为只在一个入口建列，线上踩过【子账号整个后台 500 且报错指不到真因】。） */
  await ensureAdminUsers(env);

  const b = await request.json().catch(() => ({}));
  const op = String(b.op || '');
  const kind = String(b.kind || '');
  /* v7.12（A-10）：公告 id 可以是字符串（'def' 之类的合成分）。原来一律 `Number(b.id)||0` →
     `String('def')` 与 `String(0)` 对不上 → 恢复/彻底删公告恒 404。
     现在保留原始串（annIdStr）用于公告分支的所有比较。 */
  const annIdStr = String(b.id == null ? '' : b.id).trim();
  const id = Number(b.id) || 0;
  /* v7.12（B-17）：先鉴权、再校验入参。
     原来零权限账号 `POST /api/admin/recycle {}` 拿到 400「参数错误」（入参校验在前）——
     应该先 403。kind/op 非法时按「任一回收站动作权限」兜底判权。 */
  if (kind === 'account') {
    const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    if (!can('account.del', auth.role, _pp)) return json({ ok: false, msg: '该功能未开放' }, 403);
  } else if (kind === 'ann') {
    const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    if (!can('ann.del', auth.role, _pp)) return json({ ok: false, msg: '该功能未开放' }, 403);
  } else {
    const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    const _okAny = (op === 'restore')
      ? (can('products.restore', auth.role, _pp) || can('account.del', auth.role, _pp) || can('ann.del', auth.role, _pp))
      : (can('products.purge', auth.role, _pp) || can('products.restore', auth.role, _pp) || can('account.del', auth.role, _pp) || can('ann.del', auth.role, _pp));
    if (!_okAny) return json({ ok: false, msg: '该功能未开放' }, 403);
  }
  if (!op || !kind || (!id && kind !== 'ann' && !annIdStr)) return json({ ok: false, msg: '数据失效' }, 400);
  if (kind === 'ann' && !annIdStr) return json({ ok: false, msg: '数据失效' }, 400);
  /* v684（复查 #13）：原来 op/kind 拼错会一路走到 `{ok:true}`，界面显示"成功"其实什么都没做。加白名单。 */
  if (['restore', 'purge'].indexOf(op) === -1) return json({ ok: false, msg: '数据失效' }, 400);
  if (['product', 'category', 'ann', 'account'].indexOf(kind) === -1) return json({ ok: false, msg: '数据失效' }, 400);
  /* #116：恢复/彻底删除分别鉴权 + 范围锁 */
  {
    const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    /* v684（复查 #11）：账号的恢复/彻底删语义上属于账号管理，不该借用 products.* 的键 */
    /* v7xx（权限审计 M11：公告的恢复/彻底删借用了 products.restore / products.purge）。
       这是一处明确的**键/动作错配**：公告（settings.announcements 里的条目）根本没有
       "资源恢复/资源彻底删"这层语义，却挂在 products.* 两个键上，结果是
         · 只有【公告删除】权限（ann.del）的账号动不了回收站里的公告；
         · 反而只有【资源彻底删】权限的账号能把公告从 announcements 里永久摘掉。
       口径：公告的恢复与彻底删都归 `ann.del`——恢复是删除的逆操作，同一个键最自然，
       也不必新增一个"只有回收站里那几个按钮用得上"的权限位。 */
    const need = (kind === 'account')
      ? 'account.del'
      : (kind === 'ann')
        ? 'ann.del'
        : (op === 'restore' ? 'products.restore' : 'products.purge');
    if (!can(need, auth.role, perms)) return json({ ok: false, msg: '该功能未开放' }, 403);
    /* v7xx（M11 配套）：既然改判 ann.del，就必须同时补齐**公告范围锁**——
       否则"能恢复/彻底删任意公告 id"会和 M10 一样绕过 annScope（改/删已有公告是过了范围锁的，
       从回收站这条侧门进来却不用）。范围是限定列表时，id 不在列表里一律拒。 */
    if (kind === 'ann') {
      const scope = perms && perms.annScope;
      if (Array.isArray(scope) && scope.map(String).indexOf(String(annIdStr)) === -1) {
        return json({ ok: false, msg: '该功能未开放' }, 403);
      }
    }
    if (kind === 'product') {
      const row = await env.DB.prepare('SELECT cid FROM products WHERE id = ?').bind(id).first();
      if (row) {
        const scope = catScopeSQL(auth.role, perms);
        if (scope && scope.ids.indexOf(Number(row.cid)) === -1) return json({ ok: false, msg: '该功能未开放' }, 403);
      }
    }
    if (kind === 'category' && auth.role !== 'super') return json({ ok: false, msg: '该功能未开放' }, 403); /* 分类回收站仅超级管理员 */
  }

  if (kind === 'product') {
    if (op === 'restore') {
      /* v789（数据一致性洞4）：恢复资源不再只是 `deleted_at = NULL`。
         原来恢复后**从不检查可见性**，三种"恢复了但前台没有"的坑全留着：
           ① 该资源 cid 指向的分类已被删除/不存在 → 恢复后它落在"已删分类"里，分类视图查不到；
           ② 被过期 schedule 压制 → 下一次前台请求就把它重新下架（洞1 的另一面）；
           ③ 删除前是 (is_online=0) 或 (is_hidden=1) → 恢复后立刻还是不可见，用户以为没恢复。
         修法：
           · cid 指向的分类若已删/不存在 → 归入【全部】cid=0，并在返回体告知；
           · 过期的 schedule_on / schedule_off 一并消费置 NULL（恢复＝回到删除前状态，
             不允许"已过期的定时"在恢复后立刻再次改变可见性）；
           · **不擅改** is_online / is_hidden（尊重删除前的真实状态），但把"恢复后是否可见"如实返回，
             前端据此提示用户"还需手动上架/取消隐藏"。
         恢复对象必须是回收站里的行（deleted_at IS NOT NULL），否则 404，避免把活跃资源误当恢复对象。 */
      const info = await env.DB.prepare(
        `SELECT id, cid, is_online, is_hidden, schedule_on, schedule_off,
           (schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= datetime('now', '+8 hours')) AS on_expired,
           (schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= datetime('now', '+8 hours')) AS off_expired
         FROM products WHERE id = ? AND deleted_at IS NOT NULL`
      ).bind(id).first();
      if (!info) return json({ ok: false, msg: '数据失效' }, 404);

      /* ① cid 失效检测：分类已删（deleted_at 非空）或压根不存在 → 归 0 */
      let newCid = Number(info.cid) || 0;
      let cidFixed = false;
      if (newCid > 0) {
        const cat = await env.DB.prepare('SELECT id FROM categories WHERE id = ? AND deleted_at IS NULL').bind(newCid).first();
        if (!cat) { cidFixed = true; newCid = 0; }
      }
      /* ② 过期定时消费：只有"已过期"的才清（未来的定时是尚未到点的合法计划，保留） */
      const sets = ['deleted_at = NULL'];
      const vals = [];
      if (cidFixed) { sets.push('cid = ?'); vals.push(newCid); }
      const clearedOn = !!info.on_expired;
      const clearedOff = !!info.off_expired;
      if (clearedOn) sets.push('schedule_on = NULL');
      if (clearedOff) sets.push('schedule_off = NULL');
      await env.DB.prepare('UPDATE products SET ' + sets.join(', ') + ' WHERE id = ?').bind(...vals, id).run();

      /* ③ 可见性如实反馈：保持原 is_online/is_hidden，只判断"恢复后现在看不看得到" */
      const visible = Number(info.is_online) === 1 && Number(info.is_hidden) !== 1;
      const whyHidden = Number(info.is_online) === 0
        ? '下架'
        : (Number(info.is_hidden) === 1 ? '隐藏' : '不可见');
      let msg;
      msg = '恢复成功';
      await audit(env, request, '回收站恢复资源',
        '#' + id + (visible ? '（恢复后可见）' : '（恢复后仍' + whyHidden + '）') + (cidFixed ? '，cid→0' : ''));
      await clearPublicCache(request);
      return json({
        ok: true,
        visible: visible,
        cid: newCid,
        cidFixed: cidFixed,
        scheduleCleared: (clearedOn || clearedOff),
        is_online: info.is_online,
        is_hidden: info.is_hidden,
        msg: msg
      });
    } else if (op === 'purge') {
      /* v7.10（OPT-02）：目标不存在直接 404，不写成功审计 */
      const pre = await env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(id).first();
      if (!pre) return json({ ok: false, msg: '数据失效' }, 404);
      /* v7.7（老板 12-23 第 1 条 · 审计 A5）：彻底删一条资源改调 `purgeOneProduct(env, id)`（`_cleanup.js`）——
         与「到期自动清」共用同一份 DELETE 序列，不再两处各写一套。
         改造前这里只取 products 自己的 img/detail/detail_images/detail_videos 去清图仓，
         而到期那套连【变体里的 img/video/desc/resource_content】一起取 →
         手动彻底删会在图仓留下变体图的永久孤儿。现在统一按更全的那份口径。
         删除动作本身（删哪 5 张表 / 先删行后清图仓）都在 purgeOneProduct 里；本文件只留业务壳：
         失败如实报 500（不假装成功）+ 审计。 */
      const pr = await purgeOneProduct(env, id, request.url); /* v7.22（S-24）：带上 origin，删掉的图顺手失效边缘缓存 */
      if (!pr || !pr.ok) {
        const why = (pr && pr.error) || '操作异常';
        try { await audit(env, request, '回收站彻底删除资源失败', '#' + id + '（' + why + '）'); } catch (eA3) {}
        /* v7.12（B-10）：内部错误只进日志/审计，响应体给通用文案 + ref */
        return json(failBody('彻底删除资源', why, '删除失败'), 500);
      }
      await audit(env, request, '回收站彻底删除资源', '#' + id);
    }
  } else if (kind === 'category') {
    /* v7.10（OPT-02）：分类不存在 → 404，不写成功审计；有效操作保持原逻辑 */
    const crow = await env.DB.prepare('SELECT id FROM categories WHERE id = ?').bind(id).first();
    if (!crow) return json({ ok: false, msg: '数据失效' }, 404);
    if (op === 'restore') {
      /* v7.41（ADV-08）：恢复父分类必须连带恢复「同批被级联软删」的子分类 ——
         删父类时 categories/[id].js 用同一次 UPDATE 把父+子一起置 deleted_at 并写同一个 deleted_batch。
         这里按批次恢复子分类；本列上线前被删的历史数据（deleted_batch 为 NULL）按
         「parent_id 匹配 + deleted_at 与父类完全相同（同一条 UPDATE 的产物）」兜底；
         手工单独删的子类 deleted_at / 批次都不同，不会被误恢复。 */
      const _root = await env.DB.prepare('SELECT id, deleted_at, deleted_batch FROM categories WHERE id = ?').bind(id).first();
      const _rootBatch = (_root && _root.deleted_batch) ? String(_root.deleted_batch) : '';
      const _rootDelAt = (_root && _root.deleted_at) ? String(_root.deleted_at) : '';
      let _kidIds = [];
      try {
        let _kids = { results: [] };
        if (_rootBatch) {
          _kids = await env.DB.prepare(
            'SELECT id FROM categories WHERE parent_id = ? AND deleted_at IS NOT NULL AND deleted_batch = ?'
          ).bind(id, _rootBatch).all();
        } else if (_rootDelAt) {
          _kids = await env.DB.prepare(
            'SELECT id FROM categories WHERE parent_id = ? AND deleted_at IS NOT NULL AND deleted_batch IS NULL AND deleted_at = ?'
          ).bind(id, _rootDelAt).all();
        }
        _kidIds = ((_kids && _kids.results) || []).map((r) => Number(r.id)).filter((n) => n > 0);
      } catch (eKid) { _kidIds = []; /* 子类查询失败不拦父类恢复（按旧行为只恢复父类） */ }
      await env.DB.prepare('UPDATE categories SET deleted_at = NULL, deleted_batch = NULL WHERE id = ?').bind(id).run();
      if (_kidIds.length) {
        const _kph = _kidIds.map(() => '?').join(',');
        await env.DB.prepare(
          'UPDATE categories SET deleted_at = NULL, deleted_batch = NULL WHERE id IN (' + _kph + ') AND parent_id = ?'
        ).bind(..._kidIds, id).run();
      }
      /* v7.12（L-02）：恢复分类 = 恢复到删除前 —— 把「因删这个分类被改成 cid=0 的资源」回填回来
         （只回填**仍然 cid=0** 的；期间被人改到别的分类的不覆盖）。名单来自删除时记的映射表。
         v7.41（ADV-08）：子分类同样有各自的资源名单，一并回填。 */
      const _rs = await restoreCatProducts(env, id);
      let _kidProdRestored = 0;
      for (const _kid of _kidIds) {
        try { const _kr = await restoreCatProducts(env, _kid); _kidProdRestored += Number((_kr && _kr.restored) || 0); } catch (eKr) {}
      }
      try {
        const { audit } = await import('../../_utils.js');
        await audit(env, request, '回收站恢复分类', '#' + id
          + (_kidIds.length ? '（连带恢复 ' + _kidIds.length + ' 个子分类）' : '')
          + (_rs.restored ? '（回填 ' + _rs.restored + ' 个资源）' : '')
          + (_kidProdRestored ? '（子分类回填 ' + _kidProdRestored + ' 个资源）' : ''));
      } catch (eA2) {}
      await clearPublicCache(request);
      /* 兼容旧字段：restored 仍是本分类回填的资源数；新增 restoredChildren / childProductsRestored 告知连带结果 */
      return json({ ok: true, restored: _rs.restored, restoredChildren: _kidIds.length, childProductsRestored: _kidProdRestored });
    } else if (op === 'purge') {
      /* v789（数据一致性洞3·彻底删同理）：彻底删分类前，把它相关的**父子链路与资源归属**一并处理干净，
         否则会留下两类孤儿：① 子分类的 parent_id 指向已物理不存在的分类（列表查不到、却仍能当父级被选中）；
         ② 资源（含回收站里的）cid 仍指着这个已删分类，日后恢复时又落进"不存在的分类"里。
         处理：资源 cid→0（【全部】）、子分类 parent_id→0（升为一级）、最后删分类本体。
         三件事进**一次 batch**（D1 无交互式事务）。这里对**含已软删的资源**也一并重指 cid——
         否则某条回收站资源日后恢复时会带着失效 cid 复活，等于把洞3 又造一遍。 */
      const stmts = [
        env.DB.prepare("UPDATE products SET cid = 0, updated_at = datetime('now') WHERE cid = ?").bind(id),
        env.DB.prepare('UPDATE categories SET parent_id = 0 WHERE parent_id = ?').bind(id),
        env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id)
      ];
      await dbBatch(env, stmts); /* dbBatch：有 batch 走原子事务，无则逐条（失败照抛） */
      /* v7.12（L-02）：分类彻底删了 → 映射表里它的名单也没用了，清掉（幂等） */
      await clearCatProductMap(env, id);
      await audit(env, request, '回收站彻底删除分类', '#' + id + '（其下资源已归入【全部】、子分类升为一级）');
    }
  } else if (kind === 'account') {
    /* v680：账号回收站——只有超级管理员能恢复/彻底删；超级管理员自己的账号不允许从这里动。 */
    if (auth.role !== 'super') return json({ ok: false, msg: '该功能未开放' }, 403);
    const t = await env.DB.prepare('SELECT id, username, role, deleted_at FROM admin_users WHERE id = ?').bind(id).first();
    if (!t) return json({ ok: false, msg: '数据失效' }, 404);
    if (t.role === 'super') return json({ ok: false, msg: '操作受限' }, 403);
    if (op === 'restore') {
      if (!t.deleted_at) return json({ ok: false, msg: '数据失效' }, 400);
      /* 用户名可能已被新账号占用（删了又建同名），恢复前先查重 */
      const dup = await env.DB.prepare('SELECT id FROM admin_users WHERE username = ? AND deleted_at IS NULL AND id <> ?').bind(t.username, id).first();
      if (dup) return json({ ok: false, msg: '恢复失败' }, 400);
      /* v687：恢复要**还原删除前的冻结状态**，不能一律 `status = 1`。
         原来是先冻结（status=0）、再删除，恢复后写 1 → 账号变成可用，把【冻结】这个安全动作悄悄抹掉了。
         现在写 `COALESCE(status_before, 1)`：
           · `status_before` 有值（v687 之后被软删的账号）→ 用它，冻结的恢复后仍是冻结；
           · `status_before` 为 NULL → **兜底 1**。为什么兜底 1 而不是 0：这一列上线**之前**就被删的老账号没有这个值，
             而当时软删的语义是【status 置 0 只是为了停用登录，不代表用户被冻结过】——
             老数据里根本无从区分【冻结后删】和【直接删】，兜底 0 会把正常运行的老账号全变成冻结、超级管理员还得逐个解冻；
             兜底 1 等价于**旧行为**（恢复＝可用），既不误伤老数据，也不丢新数据的冻结语义。
         顺手把 `status_before` 清 NULL：避免下一次真删时（万一同行读不到 status 的旧值）残留上次的旧状态。 */
      await env.DB.prepare("UPDATE admin_users SET deleted_at = NULL, status = COALESCE(status_before, 1), status_before = NULL WHERE id = ?").bind(id).run();
      await audit(env, request, '回收站恢复账号', t.username);
    } else if (op === 'purge') {
      /* v684（复查阻断 #3）：原来不校验 deleted_at —— 拿一个【活跃账号】的 id 直接 POST 就能物理删掉它，
         删完它的下级 parent_id 指向不存在的行：列表里查不到、却照样能登录，成了幽灵账号。 */
      if (!t.deleted_at) return json({ ok: false, msg: '数据失效' }, 400);
      /* v687（老板 11-21 04:10）：**先转归属、再上移下级、最后删账号** —— 这个顺序是主控指定的硬要求。
         理由：资源/分类的 `created_by` 存的是用户名，账号一旦 DELETE 就查不到名字了，转不出去；
         所以【转】必须发生在【删】之前，一步都不能后置。只改 `created_by`，
         `status` / `deleted_at` / 价格 / 分类 / 上下架一律不动（老板：【资源状态不变】）。
         转给超级管理员后【同名新账号继承旧资源】也就不成立了（`created_by` 已不是那个用户名），**不写任何继承逻辑**。
         v781（数据安全）：转不出去就**不许删**——返回 400 中止，并说清怎么修。
         改前是「尽力转、转不成就继续删」，结果是资源永久无主、不可恢复；
         改成「删不了就不删」是**有意的行为变更**：账号留在回收站里随时可再试，资源归属不会丢。 */
      const moved = await transferOwnedToSuper(env, t.username);
      if (!moved.ok) {
        try {
          await audit(env, request, '彻底删除账号被中止', t.username + '（' + moved.reason + '）');
        } catch (eA0) {}
        return json({
          ok: false,
          msg: '删除失败',
          reason: moved.reason
        }, 400);
      }
      /* 再把下级上移 / 清会话 / 删账号 —— 一次 batch 提交，三条要么都生效要么都不生效。
         原来 `DELETE FROM sessions` 后面挂了 `.catch(() => {})` 吞错，失败也会继续删账号，
         留下「账号没了、会话还在」的幽灵登录态。 */
      let delRes;
      try {
        delRes = await dbBatch(env, [
          env.DB.prepare('UPDATE admin_users SET parent_id = 0 WHERE parent_id = ?').bind(id),
          env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(id, 'u'),
          env.DB.prepare('DELETE FROM admin_users WHERE id = ?').bind(id)
        ]);
      } catch (eDel) {
        try { await audit(env, request, '彻底删除账号失败', t.username + '（' + ((eDel && eDel.message) || '操作异常') + '）'); } catch (eA2) {}
        return json({
          ok: false,
          msg: '删除失败'
        }, 500);
      }
      const gone = Number((delRes && delRes[2] && delRes[2].meta && delRes[2].meta.changes) || 0);
      if (!gone) {
        /* 归属已经转好了、账号却没删掉（并发下已被别处删掉 / 行不存在）——如实报失败，不假装成功 */
        try { await audit(env, request, '彻底删除账号未生效', t.username); } catch (eA1) {}
        return json({ ok: false, msg: '删除失败' }, 400);
      }
      await audit(env, request, '回收站彻底删除账号',
        t.username + '（名下资源 ' + moved.products + ' 个、分类 ' + moved.categories + ' 个已转给【' + moved.to + '】）');
    }
  } else if (kind === 'ann') {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
    /* v7.10（OPT-02）：公告条目不存在 → 404，不写成功审计、不覆写 announcements */
    let _annRow = null;
    if (row && row.value) {
      let arr0 = [];
      try { arr0 = JSON.parse(row.value) || []; } catch (e0) { arr0 = []; }
      if (Array.isArray(arr0)) _annRow = arr0.filter(a => String(a && a.id) === String(annIdStr))[0] || null;
    }
    if (!_annRow) return json({ ok: false, msg: '数据失效' }, 404);
    if (row && row.value) {
      let arr = [];
      try { arr = JSON.parse(row.value) || []; } catch (e) { arr = []; }
      if (op === 'restore') {
        arr = arr.map(a => { if (String(a.id) === String(annIdStr)) { delete a.deleted; delete a.deletedAt; } return a; });
        await audit(env, request, '回收站恢复公告', '#' + annIdStr);
      } else if (op === 'purge') {
        arr = arr.filter(a => String(a.id) !== String(annIdStr));
        await audit(env, request, '回收站彻底删除公告', '#' + annIdStr);
      }
      await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements'").bind(JSON.stringify(arr)).run();
      /* CAP-02 配套：公告内容变了就刷新版本号，让后台公告编辑的并发保护能感知回收站侧改动 */
      try {
        const v = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        const ex = await env.DB.prepare("SELECT key FROM settings WHERE key = 'announcements_ver'").first();
        if (ex) await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements_ver'").bind(v).run();
        else await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('announcements_ver', ?)").bind(v).run();
      } catch (eV) {}
    }
  }

  await clearPublicCache(request);
  return json({ ok: true });
}
