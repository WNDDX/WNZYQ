/**
 * GET    /api/admin/recycle          → 回收站列表（软删除的资源/分类 + 已删除公告），顺带清理满 60 天的
 * POST   /api/admin/recycle          → { op: 'restore' | 'purge', kind: 'product' | 'category' | 'ann', id }
 * v439 #68：删除全部走软删除进回收站，保 60 天（复用 60 天自动清理口径：到期彻底清）
 * v687（老板 11-21 04:10）：**彻底删除账号前，先把名下资源/分类归属转给超级管理员，再删账号**（顺序不能反，见 transferOwnedToSuper）
 */
import { json, requireAuth, requirePerm, ensureSoftDelete, ensureAdminUsers, audit, clearPublicCache, deleteBucketImages, scheduleSql } from '../../_utils.js';
import { parsePerms, can, catScopeSQL } from '../../_perms.js';

/**
 * 执行一组语句，尽量原子。
 *
 * D1 没有交互式 BEGIN/COMMIT，`DB.batch()` 是唯一可靠的原子手段（多条语句一个隐式事务，
 * 任一失败整体回滚）。本地测试/旧运行时不提供 batch 时退化成逐条执行：此时没有原子性，
 * 但失败会照常抛出，由调用方决定中止——绝不吞掉。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {Array} stmts 已 bind 好的语句数组
 * @returns {Promise<Array>} 每条语句的结果（含 meta.changes）
 */
async function dbBatch(env, stmts) {
  if (typeof env.DB.batch === 'function') return await env.DB.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

/**
 * v687（老板 11-21 04:10 拍板）：【改成不会继承，那些资源都会到我超级管理员这里继承，资源状态不变】。
 * 彻底删除账号**之前**，把它名下的资源/分类归属转给超级管理员。
 *
 * 为什么必须【先转再删】：`products.created_by` / `categories.created_by` 存的是**用户名**（不是 id），
 * 账号一旦 DELETE 掉就再也查不到它叫过什么 → 顺序反了这批资源就永远查不出归属，成了"无主"。
 *
 * 只改 `created_by` 一个字段：**status / deleted_at / 价格 / 分类 一律不动**（老板明确【资源状态不变】）。
 * 转给超级管理员后，用同名新账号"继承"旧资源这件事天然不成立（`created_by` 已经不是那个用户名了），
 * 所以**不写任何继承逻辑**。
 *
 * ===== v781 数据安全整改：转归属从「尽力而为」升级成「前置硬条件」 =====
 * 原实现两张表各 try-catch，失败只打一行 console 就往下走，调用方也不看结果继续删账号 ——
 * 于是「取不到超管」「UPDATE 失败」两种情况下账号照样被删，资源永久无主且**不可恢复**
 * （`created_by` 存的是用户名，账号没了就再也对不上人）。
 *
 * 现在：两张表的 UPDATE 用一次 `batch()` 提交（要么都转、要么都不转），并且把结果
 * 明确报给调用方 —— `ok === false` 就是「不许删」。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {string} username 即将被彻底删除的账号用户名
 * @returns {Promise<{ok:boolean, to:string, products:number, categories:number, reason:string}>}
 *   `ok` = 归属已经安全落地（含"无需转移"的情况）；`reason` = 失败原因（人话，直接进提示语）
 */
async function transferOwnedToSuper(env, username) {
  const name = String(username || '').trim();
  const out = { ok: false, to: '', products: 0, categories: 0, reason: '' };
  if (!name) { out.reason = '账号用户名为空，无法定位它名下的资源'; return out; }

  /* 超级管理员在 `admins` 表里，不在 `admin_users`（子账号表）—— 取 id 最小的那条，与全站其它【超级管理员是谁】口径一致 */
  try {
    const r = await env.DB.prepare('SELECT username FROM admins ORDER BY id LIMIT 1').first();
    out.to = r && r.username ? String(r.username) : '';
  } catch (e) {
    out.to = '';
    out.reason = '读取超级管理员失败：' + ((e && e.message) || '未知错误');
    return out;
  }
  /* 取不到超级管理员（admins 表是空的 / 读不出来）→ 不能转，也不能删：
     把归属改成空串等于制造新的无主资源，所以这里返回 ok:false，让调用方中止删除。 */
  if (!out.to) { out.reason = '系统里还没有超级管理员账号'; return out; }
  if (out.to === name) { out.ok = true; out.reason = '该账号本身即超级管理员，无需转移'; return out; }

  try {
    const res = await dbBatch(env, [
      env.DB.prepare('UPDATE products SET created_by = ? WHERE created_by = ?').bind(out.to, name),
      env.DB.prepare('UPDATE categories SET created_by = ? WHERE created_by = ?').bind(out.to, name)
    ]);
    out.products = Number((res && res[0] && res[0].meta && res[0].meta.changes) || 0);
    out.categories = Number((res && res[1] && res[1].meta && res[1].meta.changes) || 0);
    out.ok = true;
  } catch (e) {
    /* 一次 batch = 一个隐式事务：要么 (products, categories) 都转成功，要么都不转。
       绝不允许「资源转了、分类没转」这种半截状态。 */
    out.ok = false;
    out.reason = '转移归属失败：' + ((e && e.message) || '未知错误');
    console.error('彻底删除账号：转移归属失败，已中止删除:', out.reason);
  }
  return out;
}

export async function onRequestGet(context) {
  const { env, request } = context;
  /* v676（老板：权限放开、授予时把关）：回收站列表改判 danger.recycle（原来是 products.view，
     等于【能看资源就能看回收站】）。恢复/彻底删仍走各自的 products.restore / products.purge。 */
  const auth = await requirePerm(env, request, 'danger.recycle');
  if (auth instanceof Response) return auth;
  await ensureSoftDelete(env);
  const myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const scope = catScopeSQL(auth.role, myPerms);

  /* 满 60 天的回收站条目彻底清除（资源联动清类型/统计/图仓文件；分类直接删；公告从 JSON 摘除） */
  try {
    const expired = await env.DB.prepare("SELECT id FROM products WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-60 days')").all();
    for (const r of (expired.results || [])) {
      /* v790 修（fix-rest 发现）：原来只取 products 的图，没取 variant 的 img/video -> 到期清理时类型里的图变 R2 永久孤儿。
         和 track.js 的到期清理口径对齐（那边是 join product_variants 取的）。 */
      const row = await env.DB.prepare('SELECT p.img, p.detail, p.detail_images, p.detail_videos, v.img AS vimg, v.video AS vvideo FROM products p LEFT JOIN product_variants v ON v.product_id = p.id WHERE p.id = ?').bind(r.id).first();
      await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(r.id).run();
      await env.DB.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(r.id).run();
      await env.DB.prepare('DELETE FROM stats WHERE product_id = ?').bind(r.id).run();
      /* v790：到期清理漏了这两张（purge 那条路早就补了，到期这条路没跟上） */
      try { await env.DB.prepare('DELETE FROM resource_bindings WHERE product_id = ?').bind(r.id).run(); } catch (e1) { console.error('到期清理：清除绑定失败:', e1 && e1.message); }
      try { await env.DB.prepare('DELETE FROM code_issues WHERE product_id = ?').bind(r.id).run(); } catch (e2) { console.error('到期清理：清除发码失败:', e2 && e2.message); }
      const sources = [];
      if (row) sources.push(row.img, row.detail, row.detail_images, row.detail_videos, row.vimg, row.vvideo);
      if (sources.length) await deleteBucketImages(env, sources);
    }
    /* v684（复查 #5）：账号也必须 60 天到期清理，否则【保留 60 天】只是半句承诺，账号永远占在回收站里。
       track.js 的每日清单里没有 admin_users（grep = 0），所以放在这里保证一打开回收站就清。 */
    try {
      const expiredAcc = await env.DB.prepare("SELECT id, username FROM admin_users WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-60 days') AND role <> 'super'").all();
      for (const a of (expiredAcc.results || [])) {
        /* v687（老板 11-21 04:10）：到期自动彻底删除也必须**先转归属、再上移下级、最后删账号**，
           否则这些老账号名下的资源会因为【用户名查不到了】永远无主。顺序与手动彻底删除完全一致。
           v781：转归属失败（取不到超管 / 两条 UPDATE 没落地）→ **这一轮跳过，不删账号**。
           代价只是这行在回收站里多待一天（下次打开还会重试），换来的是绝不产生查不到归属的资源。 */
        const movedAcc = await transferOwnedToSuper(env, a.username);
        if (!movedAcc.ok) {
          console.error('回收站到期清理：跳过账号 ' + a.username + '（' + movedAcc.reason + '）');
          continue;
        }
        try {
          /* 一次 batch：下级上移 + 清会话 + 删账号，三条要么都生效要么都不生效（D1 无交互式事务） */
          await dbBatch(env, [
            env.DB.prepare('UPDATE admin_users SET parent_id = 0 WHERE parent_id = ?').bind(a.id),
            env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(a.id, 'u'),
            env.DB.prepare('DELETE FROM admin_users WHERE id = ?').bind(a.id)
          ]);
        } catch (e1) {
          /* 整体回滚：账号还在、下级还在、会话还在——不会留下半截状态。下一轮会自动重试。 */
          console.error('回收站到期清理：删除账号 ' + a.username + ' 失败（已回滚）:', e1 && e1.message);
        }
      }
    } catch (e) { /* 迁移/清理失败不阻塞列表 */ }
    const expiredCats = await env.DB.prepare("SELECT id FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-60 days')").all();
    for (const r of (expiredCats.results || [])) {
      /* v789（与手动彻底删同一口径）：到期物理删分类前，先把资源 cid、子分类 parent_id 摘干净，
         否则 window 内留下"cid 指向不存在分类 / parent_id 指向不存在分类"的孤儿。
         三件事一次 batch（D1 无交互式事务）。单条失败只影响这条分类，不阻塞后续。 */
      try {
        await dbBatch(env, [
          env.DB.prepare("UPDATE products SET cid = 0, updated_at = datetime('now') WHERE cid = ?").bind(r.id),
          env.DB.prepare('UPDATE categories SET parent_id = 0 WHERE parent_id = ?').bind(r.id),
          env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(r.id)
        ]);
      } catch (eC) { console.error('到期清理分类失败（跳过该条，不影响后续）:', eC && eC.message); }
    }
    /* 公告软删条目同口径：deletedAt 满 60 天物理摘除（公告存 JSON，无表可删） */
    const annRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first().catch(() => null);
    if (annRow && annRow.value) {
      let arr = [];
      try { arr = JSON.parse(annRow.value) || []; } catch (e) { arr = []; }
      const cut = Date.now() - 60 * 86400000;
      const kept = arr.filter(a => !(a && a.deleted && a.deletedAt && new Date(a.deletedAt).getTime() < cut));
      if (kept.length !== arr.length) {
        await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements'").bind(JSON.stringify(kept)).run();
      }
    }
  } catch (e) { /* 清理失败不阻塞列表 */ }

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
  const id = Number(b.id) || 0;
  if (!op || !kind || (!id && kind !== 'ann')) return json({ ok: false, msg: '参数错误' }, 400);
  /* v684（复查 #13）：原来 op/kind 拼错会一路走到 `{ok:true}`，界面显示"成功"其实什么都没做。加白名单。 */
  if (['restore', 'purge'].indexOf(op) === -1) return json({ ok: false, msg: '参数错误' }, 400);
  if (['product', 'category', 'ann', 'account'].indexOf(kind) === -1) return json({ ok: false, msg: '参数错误' }, 400);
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
      if (Array.isArray(scope) && scope.map(String).indexOf(String(id)) === -1) {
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
      if (!info) return json({ ok: false, msg: '该资源不在回收站中，无法恢复' }, 404);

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
      if (visible) {
        msg = '资源已恢复' + (cidFixed ? '；原分类已删除，已归入【全部】' : '');
      } else {
        msg = '资源已恢复，但它删除前是【' + whyHidden + '】状态，恢复后仍不可见 —— 请到资源列表手动'
          + (Number(info.is_online) === 0 ? '上架' : '取消隐藏')
          + (cidFixed ? '；原分类已删除，已归入【全部】' : '');
      }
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
      const row = await env.DB.prepare('SELECT img, detail, detail_images, detail_videos FROM products WHERE id = ?').bind(id).first();
      await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(id).run();
      await env.DB.prepare('DELETE FROM stats WHERE product_id = ?').bind(id).run();
      /* v633：补删派生数据——原来只清了 products/variants/stats，
         绑定设备（resource_bindings）和发码记录（code_issues）留成永远查不到资源的孤儿行：
         后台绑定清单里出现"标题为空"的设备、发码台账里挂着已不存在的资源，而且白占表空间。
         track.js 的 60 天自动清理本来就会删这两张，手动"彻底删除"必须同一口径。 */
      try { await env.DB.prepare('DELETE FROM resource_bindings WHERE product_id = ?').bind(id).run(); } catch (e1) { console.error('彻底删除：清除绑定失败:', e1 && e1.message); }
      try { await env.DB.prepare('DELETE FROM code_issues WHERE product_id = ?').bind(id).run(); } catch (e2) { console.error('彻底删除：清除发码失败:', e2 && e2.message); }
      const sources = [];
      if (row) sources.push(row.img, row.detail, row.detail_images, row.detail_videos);
      if (sources.length) await deleteBucketImages(env, sources);
      await audit(env, request, '回收站彻底删除资源', '#' + id);
    }
  } else if (kind === 'category') {
    if (op === 'restore') {
      await env.DB.prepare('UPDATE categories SET deleted_at = NULL WHERE id = ?').bind(id).run();
      await audit(env, request, '回收站恢复分类', '#' + id);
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
      await audit(env, request, '回收站彻底删除分类', '#' + id + '（其下资源已归入【全部】、子分类升为一级）');
    }
  } else if (kind === 'account') {
    /* v680：账号回收站——只有超级管理员能恢复/彻底删；超级管理员自己的账号不允许从这里动。 */
    if (auth.role !== 'super') return json({ ok: false, msg: '该功能未开放' }, 403);
    const t = await env.DB.prepare('SELECT id, username, role, deleted_at FROM admin_users WHERE id = ?').bind(id).first();
    if (!t) return json({ ok: false, msg: '账号不存在' }, 404);
    if (t.role === 'super') return json({ ok: false, msg: '超级管理员账号不能从这里删除或恢复' }, 403);
    if (op === 'restore') {
      if (!t.deleted_at) return json({ ok: false, msg: '该账号不在回收站中' }, 400);
      /* 用户名可能已被新账号占用（删了又建同名），恢复前先查重 */
      const dup = await env.DB.prepare('SELECT id FROM admin_users WHERE username = ? AND deleted_at IS NULL AND id <> ?').bind(t.username, id).first();
      if (dup) return json({ ok: false, msg: '已有同名账号在使用，无法恢复（可改名或彻底删除旧账号）' }, 400);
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
      if (!t.deleted_at) return json({ ok: false, msg: '该账号不在回收站中，无法从回收站彻底删除' }, 400);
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
          msg: '无法彻底删除【' + t.username + '】：名下资源转不到超级管理员（' + moved.reason + '）。'
             + '账号已保留，资源归属未被改动；请先在【账号管理】里确认存在超级管理员后再试。',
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
        try { await audit(env, request, '彻底删除账号失败', t.username + '（' + ((eDel && eDel.message) || '未知错误') + '）'); } catch (eA2) {}
        return json({
          ok: false,
          msg: '删除账号【' + t.username + '】时数据库报错，整批操作已回滚（账号、下级关系、会话都没动）：'
             + ((eDel && eDel.message) || '未知错误')
        }, 500);
      }
      const gone = Number((delRes && delRes[2] && delRes[2].meta && delRes[2].meta.changes) || 0);
      if (!gone) {
        /* 归属已经转好了、账号却没删掉（并发下已被别处删掉 / 行不存在）——如实报失败，不假装成功 */
        try { await audit(env, request, '彻底删除账号未生效', t.username); } catch (eA1) {}
        return json({ ok: false, msg: '账号【' + t.username + '】没有删掉（可能已被删除），请刷新回收站后重试' }, 400);
      }
      await audit(env, request, '回收站彻底删除账号',
        t.username + '（名下资源 ' + moved.products + ' 个、分类 ' + moved.categories + ' 个已转给【' + moved.to + '】）');
    }
  } else if (kind === 'ann') {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
    if (row && row.value) {
      let arr = [];
      try { arr = JSON.parse(row.value) || []; } catch (e) { arr = []; }
      if (op === 'restore') {
        arr = arr.map(a => { if (String(a.id) === String(id)) { delete a.deleted; delete a.deletedAt; } return a; });
        await audit(env, request, '回收站恢复公告', '#' + id);
      } else if (op === 'purge') {
        arr = arr.filter(a => String(a.id) !== String(id));
        await audit(env, request, '回收站彻底删除公告', '#' + id);
      }
      await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements'").bind(JSON.stringify(arr)).run();
    }
  }

  await clearPublicCache(request);
  return json({ ok: true });
}
