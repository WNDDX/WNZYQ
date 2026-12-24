/**
 * functions/_cleanup.js —— **全站唯一的「60 天保留期」清理标准**（v7.7 · 老板 12-23 第 1 条）
 *
 * 文件名以下划线开头 → Pages Functions 不会把它当路由（同 functions/_utils.js 的约定）。
 *
 * ┌─ 口径（唯一一把尺）─────────────────────────────────────────────────────────┐
 * │ 老板 12-23 第 1 条：**同类逻辑必须归一成一套标准**。保留期清理以前至少有 5 份实现，│
 * │ 而且彼此打架：                                                                  │
 * │   · functions/api/track.js      每日任务：11 张表的清单（含按 created_at 删 client_errors）│
 * │   · functions/api/cleanup.js    手动入口：只删 stats/sessions/login_attempts 三张  │
 * │   · functions/api/admin/errors.js  自己按 last_at 删 client_errors（与 track 打架）│
 * │   · functions/api/admin/vitals.js  自己按 90 天删 web_vitals（天数都不一样）        │
 * │   · functions/api/admin/recycle.js 打开回收站时自己清到期（含 products/categories/  │
 * │                                    admin_users/公告，其中 admin_users **只有它清**）│
 * │ 从现在起只认这一份：**任何"保留期到点就清"的逻辑，只许加进下面的清单或函数，       │
 * │ 不许在接口里另写 DELETE**（老板原话：新增的也要走一模一样那一套）。                │
 * └───────────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ 分工登记（v7.7 · 审计 A7）：站内有**两条**「删孤儿文件」的逻辑，**不是重复实现、本轮也没合并**，别搞混：
 *   · `functions/api/cleanup.js` 的 R36 图仓孤儿 —— 只扫 `env.IMAGE_BUCKET`（`images/` + `videos/` 前缀，按
 *     `images|videos/YYYY/MM/<uuid>.<ext>` 正规式取候选）→ 逐条核对 products / product_variants 引用 → 删孤儿。
 *     属「手动清理入口（GET /api/cleanup）顺手做的一次上传孤儿清扫」，**没有**台账保护。
 *   · `functions/api/admin/global-cleanup.js` 的全局孤儿 —— **列整桶全部 key**（含非正规式命名的历史遗留）
 *     + 引用核对（资源/类型/设置文本 `buildContentText`）+ **24 小时上传台账保护**（`uploads` 表，
 *     上传入口必须调 `recordUpload()`），带 60 秒真删节流 / 5 秒预扫节流、单次最多删 100 个、返回 `remain`。
 *     属「后台手动那颗『全局孤儿清理』键」。
 *   两者入口、口径、保护机制都不同（一个只认正规式路径 + 无台账；一个认全部 key + 台账保护），
 *   真要合并得先把「台账保护」「非正规式历史遗留」这两条语义并清楚 —— **本轮不动**。
 *   ⇒ 但**「保留期到点就清」（60 天）只有本文件一处**：任何新增的保留期清理，只许加进下面的 SIMPLE_TABLES
 *     或 purgeExpiredRecycle / purgeOneProduct，不要在接口里另写 DELETE。
 *
 * 对外只有四样东西：
 *   RETENTION_DAYS        保留期（天），全站唯一常量（v7.7 起定义在 `functions/_utils.js`，这里 import 后再导出）
 *   runRetentionCleanup   完整跑一遍（不判断"今天清过没"）—— 手动入口 / 运维脚本直接用
 *   maybeDailyCleanup     「跨天一次」+ 进程内 10 分钟节流 —— 埋点顺带触发用
 *   purgeExpiredRecycle   「到期彻底清」（回收站那批：资源/分类/账号/公告），recycle.js 也直接调它
 *   archiveColdSpaces / runFavStorageGuard   长期存储自动护栏（v7.8，见「三·补」那一段）
 * 另外导出 dbBatch / transferOwnedToSuper / purgeOneProduct：它们是「彻底清」的必要零件，回收站手动彻底删也用同一份
 *   （原来这几个函数只活在 admin/recycle.js 或各写一套，到期清理归一后必须共用，否则就是两份实现）。
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 护栏（v7.8 · 长期存储保证第二步）：每日 check → 70% 提醒写入 settings.storage_alert +
 * client_errors（后台「前端报错」页可见，同一档位只写一次）；≥85% 加压归档（每次 1000 个，
 * 平时每天 200 个）；沉睡 > 365 天且未归档的收藏空间，把 data 明文搬到 R2
 * `fav-cold/<gid>.json`，D1 那一行只留 15 字节 `{"_archived":1}`。
 * 读取自动透明还原（见 `api/fav/space/_lib.js` 的 readSpaceDataRaw：主人 init 会写回 D1 自愈，
 * 分享 GET 只读不写回）。
 * ══════════════════════════════════════════════════════════════════════════════
 */
import { deleteBucketImages, RETENTION_DAYS, bjNow, bjToday } from './_utils.js';

/* v7.7（审计 A1）：`RETENTION_DAYS` 的**定义**搬到了 `functions/_utils.js`（唯一常量，见那里的说明）——
   因为本文件要用 `_utils.js` 的 deleteBucketImages，常量若留在本文件就会两边互相 import（循环依赖）。
   这里 import 进来后**原样再导出一次**：老的 `import { RETENTION_DAYS } from './_cleanup.js'` 调用方不受影响。 */
export { RETENTION_DAYS };

/* SQLite 时间表达式（按 UTC 的 datetime('now') 比，与各表 created_at 的写入口径一致） */
function expiredExpr() {
  return "datetime('now', '-" + RETENTION_DAYS + " days')";
}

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
export async function dbBatch(env, stmts) {
  if (typeof env.DB.batch === 'function') return await env.DB.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

/**
 * 彻底删除账号**之前**，把它名下的资源/分类归属转给超级管理员（v687 老板拍板：改成不会继承，
 * 那些资源都会到超级管理员这里继承、资源状态不变）。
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
export async function transferOwnedToSuper(env, username) {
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

/* ══════════════════════════════════════════════════════════════════════════════
   一、到期彻底清（回收站那批）
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 彻底删掉**一条资源**（products + 派生行 + 图仓文件）—— 全站唯一一份。
 *
 * v7.7（老板 12-23 第 1 条 · 审计 A5）：这句「彻底删一条资源」原来有**两套 DELETE 序列**：
 *   ① `purgeExpiredRecycle()`（到期自动清，本文件）
 *   ② `admin/recycle.js` 的 POST `{ op:'purge', kind:'product' }`（手动彻底删）
 * 两边删的表一样（products / product_variants / stats / resource_bindings / code_issues + 图仓），
 * 但**取的图仓源不一样**：到期这套连变体里的 img/video/desc/resource_content 一起取来清，
 * 手动那套只取 products 自己的 4 个字段 → 手动彻底删会在图仓留下变体图的永久孤儿。
 * 现在两处都调这一个函数（按**更全**的那份口径），删哪些表、什么顺序、何时清图仓不再有两份真相。
 *
 * 顺序不要改：
 *   ① 先取图仓源（删行之后就查不到了）
 *   ② 删 5 张表（products → product_variants → stats → resource_bindings → code_issues）
 *   ③ **最后**清图仓 —— `deleteBucketImages()` 自带引用保护，会把仍在库里的行算作引用者；
 *      先删图会把这条资源自己的图当成【别处在用】而漏删。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {number|string} productId 资源 id
 * @returns {Promise<{ok:boolean, error:string}>} `ok:false` 时 `error` 是人话原因（调用方决定怎么报）
 */
export async function purgeOneProduct(env, productId) {
  const id = Number(productId);
  if (!env || !env.DB) return { ok: false, error: '没有数据库绑定' };
  if (!id) return { ok: false, error: '资源 id 无效' };
  try {
    /* ① 先取图仓源（删行之后就查不到了）。v790：连类型里的 img/video 一起取，
       否则类型里的图/视频会成为 R2 永久孤儿；再把"详情/专属内容"两个文本字段也带上
       （它们里面同样嵌着图片地址，取全一点只会多删孤儿，不会误删在用的图：
       deleteBucketImages 自带引用保护）。读失败不阻塞删行。 */
    let row = null;
    try {
      row = await env.DB.prepare(
        'SELECT p.img, p.detail, p.detail_images, p.detail_videos, v.img AS vimg, v.video AS vvideo, v."desc" AS vdesc, v.resource_content AS vrc'
        + ' FROM products p LEFT JOIN product_variants v ON v.product_id = p.id WHERE p.id = ?'
      ).bind(id).first();
    } catch (e0) { console.error('彻底删除资源：读图仓源失败（继续删行）:', e0 && e0.message); }

    /* ② 删 5 张表 */
    await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
    await env.DB.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(id).run();
    await env.DB.prepare('DELETE FROM stats WHERE product_id = ?').bind(id).run();
    /* v790：到期清理漏了这两张（手动 purge 那条路早就补了）→ 残留永久孤儿 */
    try { await env.DB.prepare('DELETE FROM resource_bindings WHERE product_id = ?').bind(id).run(); }
    catch (e1) { console.error('彻底删除资源：清除绑定失败:', e1 && e1.message); }
    try { await env.DB.prepare('DELETE FROM code_issues WHERE product_id = ?').bind(id).run(); }
    catch (e2) { console.error('彻底删除资源：清除发码失败:', e2 && e2.message); }

    /* ③ 图仓清理必须放在删行之后（见函数头注释） */
    const sources = [];
    if (row) sources.push(row.img, row.detail, row.detail_images, row.detail_videos, row.vimg, row.vvideo, row.vdesc, row.vrc);
    if (sources.length) {
      try { await deleteBucketImages(env, sources); }
      catch (e3) { console.error('彻底删除资源：图仓清理失败（不影响删行）:', e3 && e3.message); }
    }
    return { ok: true, error: '' };
  } catch (e) {
    return { ok: false, error: (e && e.message) || '未知错误' };
  }
}

/**
 * 「软删满 60 天」的条目彻底删除 —— 与用户点【彻底删除】效果一致，只是由系统按时间做。
 *
 * 与改造前 recycle.js:98-170 的那段逐条等价（每步 try/catch，一条失败不影响后续）：
 *   ① 资源：先收图仓源 → 删 products / product_variants / stats / resource_bindings / code_issues → 删图
 *   ② 子账号：先 transferOwnedToSuper 成功才删（失败整条跳过，下一轮还会重试）；
 *             batch：下级上移 + 删它的会话 + 删账号
 *   ③ 分类：batch 把资源 cid / 子分类 parent_id 摘干净 + 删分类（不留孤儿）
 *   ④ 软删公告：deleted && deletedAt 早于 60 天 → 从 settings.announcements 摘掉（公告存 JSON，无表可删）
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @returns {Promise<{products:number, categories:number, adminUsers:number, announcements:number, errors:string[]}>}
 */
export async function purgeExpiredRecycle(env) {
  const out = { products: 0, categories: 0, adminUsers: 0, announcements: 0, errors: [] };
  if (!env || !env.DB) return out;
  const exp = expiredExpr();

  /* ── ① 到期资源 ───────────────────────────────────────────────────────────── */
  try {
    const rs = await env.DB.prepare("SELECT id FROM products WHERE deleted_at IS NOT NULL AND deleted_at < " + exp).all();
    for (const r of ((rs && rs.results) || [])) {
      /* v7.7（审计 A5）：「彻底删一条资源」只有一份实现 = purgeOneProduct（回收站手动「彻底删除」也调它）。
         这里不再自己写 DELETE 序列：删哪些表 / 什么顺序 / 何时清图仓，只有一处说了算。 */
      const pr = await purgeOneProduct(env, r.id);
      if (pr && pr.ok) out.products++;
      else {
        console.error('到期清理：资源 ' + r.id + ' 彻底删除失败（跳过，不影响后续）:', (pr && pr.error) || '未知错误');
        out.errors.push('product#' + r.id + ': ' + ((pr && pr.error) || ''));
      }
    }
  } catch (e) { console.error('到期清理：查询到期资源失败:', e && e.message); }

  /* ── ② 到期子账号（非 super）───────────────────────────────────────────────── */
  try {
    const acc = await env.DB.prepare(
      "SELECT id, username FROM admin_users WHERE deleted_at IS NOT NULL AND deleted_at < " + exp + " AND role <> 'super'"
    ).all();
    for (const a of ((acc && acc.results) || [])) {
      /* v687（老板 11-21 04:10）：到期自动彻底删除也必须**先转归属、再上移下级、最后删账号**，
         否则这些老账号名下的资源会因为【用户名查不到了】永远无主。
         v781：转归属失败（取不到超管 / 两条 UPDATE 没落地）→ **这一轮跳过，不删账号**。
         代价只是这行在回收站里多待一天（下次打开还会重试），换来的是绝不产生查不到归属的资源。 */
      const moved = await transferOwnedToSuper(env, a.username);
      if (!moved.ok) {
        console.error('回收站到期清理：跳过账号 ' + a.username + '（' + moved.reason + '）');
        out.errors.push('account ' + a.username + ' 跳过: ' + moved.reason);
        continue;
      }
      try {
        /* 一次 batch：下级上移 + 清会话 + 删账号，三条要么都生效要么都不生效（D1 无交互式事务） */
        await dbBatch(env, [
          env.DB.prepare('UPDATE admin_users SET parent_id = 0 WHERE parent_id = ?').bind(a.id),
          env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(a.id, 'u'),
          env.DB.prepare('DELETE FROM admin_users WHERE id = ?').bind(a.id)
        ]);
        out.adminUsers++;
      } catch (e1) {
        /* 整体回滚：账号还在、下级还在、会话还在——不会留下半截状态。下一轮会自动重试。 */
        console.error('回收站到期清理：删除账号 ' + a.username + ' 失败（已回滚）:', e1 && e1.message);
        out.errors.push('account#' + a.id + ' 删除失败: ' + ((e1 && e1.message) || ''));
      }
    }
  } catch (e) { /* 迁移/清理失败不阻塞后续 */ }

  /* ── ③ 到期分类 ───────────────────────────────────────────────────────────── */
  try {
    const cats = await env.DB.prepare("SELECT id FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < " + exp).all();
    for (const r of ((cats && cats.results) || [])) {
      /* v789（与手动彻底删同一口径）：到期物理删分类前，先把资源 cid、子分类 parent_id 摘干净，
         否则留下"cid 指向不存在分类 / parent_id 指向不存在分类"的孤儿。三件事一次 batch。 */
      try {
        await dbBatch(env, [
          env.DB.prepare("UPDATE products SET cid = 0, updated_at = datetime('now') WHERE cid = ?").bind(r.id),
          env.DB.prepare('UPDATE categories SET parent_id = 0 WHERE parent_id = ?').bind(r.id),
          env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(r.id)
        ]);
        out.categories++;
        /* v7.12（L-02）：分类已物理删除 → 它在「分类→资源」恢复映射表里的名单也没用了，清掉 */
        try { await env.DB.prepare('DELETE FROM category_restore_map WHERE cat_id = ?').bind(r.id).run(); } catch (eMap) { /* 表未建过=正常 */ }
      } catch (eC) { console.error('到期清理分类失败（跳过该条，不影响后续）:', eC && eC.message); }
    }
  } catch (e) { console.error('到期清理：查询到期分类失败:', e && e.message); }

  /* ── ④ 软删公告（存 settings.announcements JSON，没有表可删）────────────────── */
  try {
    const annRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
    if (annRow && annRow.value) {
      let arr = [];
      try { arr = JSON.parse(annRow.value) || []; } catch (eJ) { arr = []; }
      if (Array.isArray(arr) && arr.length) {
        /* 软删字段就是 deleted（布尔）+ deletedAt（ISO 时间串）—— 与 admin/recycle.js 回收站列表同一份口径 */
        const cut = Date.now() - RETENTION_DAYS * 86400000;
        const kept = arr.filter((a) => !(a && a.deleted && a.deletedAt && new Date(a.deletedAt).getTime() < cut));
        if (kept.length !== arr.length) {
          await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements'").bind(JSON.stringify(kept)).run();
          out.announcements = arr.length - kept.length;
        }
      }
    }
  } catch (e) { console.error('软删公告 60 天物理清失败（继续）:', e && e.message); }

  return out;
}

/* ══════════════════════════════════════════════════════════════════════════════
   二、简单表清单（保留期到点整表按时间列删）
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 「按时间列滚动删除」的表清单 —— **想加新表就往这里加一行，不要在接口里另写 DELETE**。
 *
 * 说明几处容易被改错的：
 *   · `code_issues` 按 `issued_at` 一刀切（不带状态条件）：
 *       issued —— 60 天窗口已过，本来就不能兑换了；
 *       bound  —— 码的兑换资格 60 天后同样过期（unlock 的 in_window 判的就是 issued_at）；
 *                 **设备通行证不受影响**：它存在 resource_bindings（永久，60 天不清），
 *                 所以删这行不会让任何老客户掉线，也不会丢绑定记录；
 *       revoked—— 换码时被作废的历史码，同样按时间清。
 *       唯一副作用：码字符串 60 天后可以被重新生成（36^8 空间，撞车概率可忽略）。
 *   · `client_errors` 按 **`last_at`**（v7.7 统一）：这张表是"同一个错反复出现只累加 cnt"，
 *       last_at 才是它"最近还在发生"的时间；以前 track.js 按 created_at 删、admin/errors.js 按
 *       last_at 删，两张口径互相打架，现在只认 last_at 一条。
 *   · `external_goods`（采集库，v7.6 老板 12-23 拍板）：未发布(status='new')与已发布(status='used')
 *      一律按 60 天删，时间列是 `collected_at`。已知副作用：已发布商品对应的采集行被删后，
 *      该商品不再参与「源站列表消失 → 自动隐藏」联动（admin/external.js 依赖 used_product_id）；
 *      商品本身照常展示、可手动上下架。
 *   · `products` / `categories` **不在这里** —— 它们不是"整表按时间删"，要联动清图仓/派生行/
 *      摘 cid 与 parent_id，由 purgeExpiredRecycle 一处负责（免得两条路两种删法）。
 */
const SIMPLE_TABLES = [
  { name: 'stats', dateCol: 'created_at' },
  { name: 'sessions', dateCol: 'created_at' },
  { name: 'login_attempts', dateCol: 'last_attempt' },
  { name: 'code_issues', dateCol: 'issued_at' },
  { name: 'audit_log', dateCol: 'created_at' },
  { name: 'admin_logins', dateCol: 'created_at' },
  { name: 'web_vitals', dateCol: 'created_at' },
  { name: 'client_errors', dateCol: 'last_at' },
  { name: 'external_goods', dateCol: 'collected_at' }
];

/** 这座库里到底有哪些表（web_vitals / client_errors / external_goods / fav_spaces 都是"用到才建"的，
 *  没建过就删会抛 no such table —— 先筛一遍最稳，代价只有一次 sqlite_master 查询）。 */
async function tableSet(env) {
  try {
    const r = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    return new Set(((r && r.results) || []).map((x) => x.name));
  } catch (e) {
    return null; /* 拿不到就当作"都存在"，让每步自己的 try/catch 兜 */
  }
}

/* ══════════════════════════════════════════════════════════════════════════════
   三、空收藏空间回收 + 存储报告（v7.6 的两个基建，随清理一起搬过来统一管）
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 空收藏空间回收（审计《长期存储与冗余 v1》§1.2 的 A 处）。
 *   v7.6 起 init 不再建空行，但历史遗留的空行还在（以前每打开一次 /shop 就建一行 data='{}'）。
 *   这里回收「data 是空壳 + 至少 1 天没来过」的行，**每次限 500 行**（每天一批，量很快收敛）。
 *   ⚠ 被 fav_links 引用的行**不删**：链接是「码 → 空间」的占位，删了就等于让旧码指向空处、或被后来者的新夹占用。
 *   ⚠ last_seen_at 存的是北京时间字符串（fav/space/_lib.bjNow），datetime('now') 是 UTC ——
 *     实际门槛约 32 小时，比字面上的 1 天更保守（宁可不删），不会误伤刚用过 1 天的空行。
 * @returns {Promise<number>} 本次删掉的行数
 */
async function reclaimEmptyFavSpaces(env, exist) {
  let n = 0;
  try {
    if (exist && !exist.has('fav_spaces')) return 0;
    const hasLinks = !exist || exist.has('fav_links');
    const rs = await env.DB.prepare(
      "SELECT id FROM fav_spaces WHERE (data = '' OR data = '{}' OR data IS NULL) AND last_seen_at < datetime('now', '-1 day') LIMIT 500"
    ).all();
    for (const r of ((rs && rs.results) || [])) {
      try {
        if (hasLinks) {
          const d = await env.DB.prepare(
            'DELETE FROM fav_spaces WHERE id = ? AND NOT EXISTS (SELECT 1 FROM fav_links WHERE space_id = ?)'
          ).bind(r.id, r.id).run();
          n += Number((d && d.meta && d.meta.changes) || 0);
        } else {
          const d = await env.DB.prepare('DELETE FROM fav_spaces WHERE id = ?').bind(r.id).run();
          n += Number((d && d.meta && d.meta.changes) || 0);
        }
      } catch (eL) { console.error('空收藏空间回收单条失败（继续）:', eL && eL.message); }
    }
  } catch (eC) { console.error('空收藏空间回收失败（继续）:', eC && eC.message); }
  return n;
}

/**
 * 存储报告（审计 §5.2 自动护栏第一步）：各表行数 + fav_spaces 行数/字节 + external_goods 行数/字节，
 * 写进 settings.storage_report。后面「到 70% 提醒 / 85% 冷归档」就有数据可依，不靠人猜。
 * 纯只读统计，不改任何业务数据；整段失败只留日志、返回 null。
 */
async function writeStorageReport(env) {
  try {
    const tr = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    const names = ((tr && tr.results) || [])
      .map((r) => String((r && r.name) || ''))
      .filter((n) => n && n.indexOf('sqlite_') !== 0);
    const counts = {};
    for (const n of names) {
      try {
        const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM "' + n + '"').first();
        counts[n] = c ? (Number(c.n) || 0) : 0;
      } catch (eT) { /* 单表统计失败就跳过这一张，不连累其它表 */ }
    }
    let fav = [0, 0];
    if (names.indexOf('fav_spaces') !== -1) {
      try {
        const r = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS b FROM fav_spaces").first();
        fav = [r ? (Number(r.n) || 0) : 0, r ? (Number(r.b) || 0) : 0];
      } catch (eF) {}
    }
    let ext = [0, 0];
    if (names.indexOf('external_goods') !== -1) {
      /* 只统计真正吃存储的几列（详情 HTML / 媒体清单 / 描述 / 封面）。
         descr 是后补列（external.js 里 ALTER 加的），老库可能还没有 → 先看 PRAGMA 再拼 SUM，
         否则 SUM 里写了个不存在的列会让整条 SQL 报 no such column（那就永远拿不到这个数）。 */
      let cols = [];
      try {
        cols = (((await env.DB.prepare('PRAGMA table_info(external_goods)').all()).results) || []).map((c) => c.name);
      } catch (eP) { cols = []; }
      const want = ['detail_html', 'detail_media', 'descr', 'cover']
        .filter((c) => !cols.length || cols.indexOf(c) !== -1);
      const sumExpr = want.length ? want.map((c) => 'COALESCE(LENGTH("' + c + '"), 0)').join(' + ') : '0';
      try {
        const r = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(' + sumExpr + '), 0) AS b FROM external_goods').first();
        ext = [r ? (Number(r.n) || 0) : 0, r ? (Number(r.b) || 0) : 0];
      } catch (eX) {}
    }
    /* v7.8：北京时间统一走 _utils.js 的 bjNow()（全站唯一实现，不再手写 +8 小时偏移） */
    const at = bjNow();
    const report = { at: at, tables: counts, fav: fav, ext: ext };
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage_report', ?)")
      .bind(JSON.stringify(report)).run();
    return report;
  } catch (eR) {
    console.error('storage_report 生成失败（继续）:', eR && eR.message);
    return null;
  }
}

/* ══════════════════════════════════════════════════════════════════════════════
   三·补、长期存储自动护栏（v7.8 · 长期存储保证第二步）
   （放在「四、对外入口」之前，因为它被 runRetentionCleanup 调用）
   ① 每日 check（runFavStorageGuard）：收藏空间字节占比 → ok / warn(≥70%) / crit(≥85%)
      · 每次跑都写 settings.storage_alert（当前水位快照）
      · 只有**跨档那一刻**（warn/crit 且与上次 level 不同）才往 client_errors 写一条提醒
        —— 那是后台「前端报错」页看得见的红字，用来告诉人"空间快满了"，同档不重复刷屏
   ② 冷归档（archiveColdSpaces）：沉睡 > 365 天且没归档过的空间，data 原文搬到
      R2 `fav-cold/<gid>.json`，D1 那行只留 `{"_archived":1}`（15 字节）。
      读取侧透明还原，见 api/fav/space/_lib.js 的 readSpaceDataRaw。
   ══════════════════════════════════════════════════════════════════════════════ */

/** D1 免费单库容量（500MB）——阈值提醒的分母。 */
export const D1_FREE_TOTAL = 500 * 1024 * 1024;
const ARCHIVE_DAYS = 365;        /* 沉睡超过这么久才搬（不是 60 天：60 天是"记录类"保留期，收藏空间是用户的长期数据） */
const ARCHIVE_BASE_MAX = 200;    /* 平时每天最多搬多少个空间 */
const ARCHIVE_HOT_MAX = 1000;    /* ≥85%（crit）时加班 */
const ARCHIVE_PREFIX = 'fav-cold/';
const ARCHIVED_MARK = '{"_archived":1}'; /* 归档标记：15 字节，也是读侧判定「这行正文在 R2」的依据 */

/** 单个空间归档后的标记串（写成函数是为了和 _lib.js 里的判定字面量对得上：都叫 `_archived`）。 */
function archivedMark() { return ARCHIVED_MARK; }

/**
 * 冷归档：把沉睡很久的收藏空间的 data 搬进 R2（`fav-cold/<gid>.json`，明文 JSON）。
 *
 * 顺序：**先 put 成功、再改行**。反过来（先改行后 put）一旦 put 失败，那一行的正文就没了。
 * 改行用 `UPDATE fav_spaces SET data = ? WHERE id = ?`（只把 data 换成标记，其它列不动，
 * last_seen_at 不变 → 下次按 last_seen_at 排序时它仍是最老的那批，但 data 已带 `_archived` 会被排除）。
 *
 * @param {object} env Workers 环境（要 env.DB / env.IMAGE_BUCKET）
 * @param {{limit?:number, favBytes?:number}} [opts]
 * @returns {Promise<{ok:boolean, scanned:number, archived:number, errors:string[], reason:string}>}
 */
export async function archiveColdSpaces(env, opts) {
  const out = { ok: false, scanned: 0, archived: 0, errors: [], reason: '' };
  if (!env || !env.DB) { out.reason = 'no-db'; return out; }
  const bucket = env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.put !== 'function') { out.reason = 'no-bucket'; return out; }

  const o = opts || {};
  const favBytes = Number(o.favBytes) || 0;
  const archiveBytes = Number(env.FAV_ARCHIVE_BYTES) || Math.round(D1_FREE_TOTAL * 0.85);
  const limit = Math.max(1, Number(o.limit) || (favBytes >= archiveBytes ? ARCHIVE_HOT_MAX : ARCHIVE_BASE_MAX));

  /* last_seen_at 存的是**北京时间的字符串**（见 _lib.js 的 bjNow）——所以截止串也必须用 bjNow(-365)，
     拿 UTC 的 datetime('now') 去比会差 8 小时（边界那一天的行会被误判/漏判）。 */
  const cutoff = bjNow(-ARCHIVE_DAYS);

  let rows = [];
  try {
    const r = await env.DB.prepare(
      "SELECT id, data FROM fav_spaces WHERE last_seen_at < ? AND data NOT LIKE '%\"_archived\"%' ORDER BY last_seen_at ASC LIMIT ?"
    ).bind(cutoff, limit).all();
    rows = (r && r.results) || [];
  } catch (e) {
    out.reason = 'query-failed';
    out.errors.push('查询候选失败: ' + ((e && e.message) || ''));
    console.error('冷归档：查询候选失败:', e && e.message);
    return out;
  }
  out.scanned = rows.length;
  if (!rows.length) { out.ok = true; return out; }

  /* 并发 ≤10：R2 put 是网络调用，串行 1000 个会超时；但完全并发又会同时打穿 R2 的速率限制。
     每 10 个一批、批内 Promise.all、批间串行 —— 顺序确定、日志好读，失败也只影响自己那条。 */
  const marked = [];
  for (let i = 0; i < rows.length; i += 10) {
    const chunk = rows.slice(i, i + 10);
    await Promise.all(chunk.map(async (r) => {
      const id = String((r && r.id) || '');
      const raw = String((r && r.data) == null ? '' : r.data).trim();
      /* 空 / 空壳 / 解析不了 / 已归档 —— 一律跳过（不动它，留给人工看或下一次） */
      if (!id || !raw || raw === '{}') return;
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { return; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      if (parsed._archived) return;

      const key = ARCHIVE_PREFIX + id + '.json';
      try {
        /* 不调 recordUpload（uploads 台账只记用户上传，见 dev/tests/upload-ledger.cjs 的 NON_UPLOAD_EXEMPT 白名单）：
           这里写的是系统冷归档 fav-cold/<gid>.json，不是用户上传；它也不会被「清理无用文件」误删
           （global-cleanup.js 的候选正则只认 images|videos|files/YYYY/MM/<uuid>.<ext>，fav-cold/ 前缀不进候选）。 */
        await bucket.put(key, raw);
      } catch (eP) {
        out.errors.push(id + ' put: ' + ((eP && eP.message) || ''));
        console.error('冷归档：写入 R2 失败（跳过该行）', key, eP && eP.message);
        return;
      }
      marked.push(id);
    }));
  }

  /* 每 100 条一批 UPDATE（D1 的 batch 上限内）—— 只有 put 成功的才改行 */
  for (let i = 0; i < marked.length; i += 100) {
    const chunk = marked.slice(i, i + 100);
    try {
      const stmts = chunk.map((id) => env.DB.prepare('UPDATE fav_spaces SET data = ? WHERE id = ?').bind(archivedMark(), id));
      await dbBatch(env, stmts);
      out.archived += chunk.length;
    } catch (eU) {
      /* 这一批没改成功 → 这些行 data 还是原文（重了 R2 一份拷贝，无害）；下一轮不会重复搬
         （因为 R2 已存在同名 key，put 覆盖同内容），但行仍是原文 → 下次还会再搬一次，最终一致。 */
      out.errors.push('mark: ' + ((eU && eU.message) || ''));
      console.error('冷归档：回写归档标记失败（R2 已写入，D1 原文保留）:', eU && eU.message);
    }
  }
  out.ok = true;
  return out;
}

/**
 * 每日存储护栏：算水位 → 跨档写一条提醒（client_errors，后台「前端报错」页可见）→ 每天都跑一次冷归档。
 *
 * ⚠ 冷归档**不管档位每天都跑**：日常把 >365 天的沉睡空间搬走（200 个/天），
 *   到 crit 档就加班（1000 个/天）——不能等满了才第一次搬（那就来不及了）。
 *
 * @param {object} env Workers 环境（要 env.DB；可选 env.IMAGE_BUCKET）
 * @param {object|null} report writeStorageReport 的返回（fav[0]=行数, fav[1]=字节数）
 * @returns {Promise<{level:string, favBytes:number, warnBytes:number, archiveBytes:number, archived:number, alerted:boolean, errors?:string[]}>}
 */
export async function runFavStorageGuard(env, report) {
  const out = { level: 'ok', favBytes: 0, warnBytes: 0, archiveBytes: 0, archived: 0, alerted: false };
  if (!env || !env.DB) return out;
  try {
    /* 阈值可被 env 覆盖（本地测试把 500MB 的 70%/85% 缩成几百字节才测得动） */
    const warnBytes = Number(env.FAV_WARN_BYTES) || Math.round(D1_FREE_TOTAL * 0.70);
    const archiveBytes = Number(env.FAV_ARCHIVE_BYTES) || Math.round(D1_FREE_TOTAL * 0.85);
    const favBytes = report && report.fav ? (Number(report.fav[1]) || 0) : 0;
    const favRows = report && report.fav ? (Number(report.fav[0]) || 0) : 0;
    const level = favBytes >= archiveBytes ? 'crit' : (favBytes >= warnBytes ? 'warn' : 'ok');
    out.level = level; out.favBytes = favBytes; out.warnBytes = warnBytes; out.archiveBytes = archiveBytes;

    /* 上一档水位（用于「跨档那一刻才提醒」）——读不到就当空（第一次会写一条，这是对的） */
    let prevLevel = '';
    try {
      const prev = await env.DB.prepare("SELECT value FROM settings WHERE key = 'storage_alert'").first();
      if (prev && prev.value) { try { prevLevel = String((JSON.parse(prev.value) || {}).level || ''); } catch (e) { prevLevel = ''; } }
    } catch (e) { prevLevel = ''; }

    /* 不管阈值每天都跑一次冷归档；crit 时加班 */
    const arch = await archiveColdSpaces(env, { limit: level === 'crit' ? ARCHIVE_HOT_MAX : ARCHIVE_BASE_MAX, favBytes });
    out.archived = Number((arch && arch.archived) || 0);
    if (arch && arch.errors && arch.errors.length) out.errors = arch.errors.slice(0, 5);

    /* 总是写回当前快照（不管 ok/warn/crit）—— 运维/前端要能随时看到"现在多少、阈值多少" */
    try {
      const payload = { at: bjNow(), favBytes: favBytes, favRows: favRows, warnBytes: warnBytes, archiveBytes: archiveBytes, level: level, archived: out.archived };
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage_alert', ?)").bind(JSON.stringify(payload)).run();
    } catch (eS) { console.error('storage_alert 写入失败（继续）:', eS && eS.message); }

    /* 提醒：只有非 ok 且档位变了才写一条（同档不重复；从 crit 回到 warn 也是一次新跨档 → 会再写一条，
       这是对的：说明确实退了一档）。从非 ok 回到 ok 只更新 storage_alert，不写红字。 */
    if (level !== 'ok' && level !== prevLevel) {
      try {
        const hasCE = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'client_errors'").first();
        if (hasCE) {
          /* 体积按量级挑单位：≥1MB 用 MB（生产常态），不足 1MB 用 KB ——
             否则阈值被 env 压到几百字节做测试时会印出「收藏空间 0 MB」这种读不出信息的字。 */
          const sz = (n) => (n >= 1048576 ? (Math.round(n / 1048576 * 10) / 10) + ' MB' : Math.round(n / 1024) + ' KB');
          const rawPct = favBytes / D1_FREE_TOTAL * 100;
          const pct = rawPct >= 1 ? Math.round(rawPct) : Math.round(rawPct * 100) / 100;
          const msg = ('【提醒】云空间占用已达 ' + pct + '%（收藏空间 ' + sz(favBytes) + '，提醒线 ' + sz(warnBytes)
            + ' / 归档线 ' + sz(archiveBytes) + '）；已自动冷归档 ' + out.archived + ' 个沉睡空间').slice(0, 200);
          await env.DB.prepare(
            "INSERT INTO client_errors (kind, msg, page, ua, ip_hash, cnt) VALUES ('custom', ?, '/api/_cleanup', 'system', '', 1)"
          ).bind(msg).run();
          out.alerted = true;
        }
      } catch (eA) { console.error('存储护栏提醒写入 client_errors 失败（不影响清理）:', eA && eA.message); }
    }
  } catch (e) {
    console.error('收藏存储护栏异常（不影响清理主流程）:', e && e.message);
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════════════════════
   四、对外入口
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 完整跑一遍 60 天清理（**不判断"今天清过没"**，每次调用都真删）。
 * 手动入口（GET /api/cleanup）用它；每日任务也用它。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @returns {Promise<{deleted: object, recycled: object, favSpaces: number, storage: object|null, guard: object|null, errors: string[]}>}
 */
export async function runRetentionCleanup(env) {
  const summary = { deleted: {}, recycled: null, favSpaces: 0, storage: null, guard: null, errors: [] };
  if (!env || !env.DB) { summary.errors.push('no-db'); return summary; }
  const exp = expiredExpr();
  const exist = await tableSet(env);

  /* ① 简单表：整表按时间列滚动删 */
  for (const t of SIMPLE_TABLES) {
    if (exist && !exist.has(t.name)) continue;
    try {
      const r = await env.DB.prepare('DELETE FROM ' + t.name + ' WHERE ' + t.dateCol + ' < ' + exp).run();
      summary.deleted[t.name] = Number((r && r.meta && r.meta.changes) || 0);
    } catch (e) {
      console.error('60 天清理：' + t.name + ' 失败（继续）:', e && e.message);
      summary.deleted[t.name] = -1;
      summary.errors.push(t.name + ': ' + ((e && e.message) || ''));
    }
  }

  /* ② 到期彻底清（资源/分类/账号/软删公告）—— 与回收站手动彻底删同一份实现 */
  summary.recycled = await purgeExpiredRecycle(env);
  if (summary.recycled && summary.recycled.errors && summary.recycled.errors.length) {
    summary.errors.push.apply(summary.errors, summary.recycled.errors);
  }

  /* ③ 空收藏空间回收 */
  summary.favSpaces = await reclaimEmptyFavSpaces(env, exist);

  /* ④ 存储报告 */
  summary.storage = await writeStorageReport(env);

  /* ⑤ 长期存储自动护栏（v7.8）：阈值提醒 + 沉睡空间冷归档到 R2。
     必须排在 storage 之后 —— 水位就是 report.fav[1]（收藏空间字节数）。 */
  summary.guard = await runFavStorageGuard(env, summary.storage);

  return summary;
}

/* 进程内节流时间戳（同实例 10 分钟只尝试一次） */
let __cleanupTryAt = 0;

/**
 * 「每日清理」的触发口：**跨天一次**（settings.last_cleanup_date，按北京时间日期）+ 进程内 10 分钟节流。
 *
 * R298（用户 09-30）：60 天清理统一每天一次 —— 纯代码实现，不碰后台定时配置。
 * v633：同实例 10 分钟内只尝试一次 —— 埋点不阻塞响应后，短时间多笔请求会同时启动多份清理任务，
 *       都在读【今天清过没】之前就开跑，等于同一批表被删好几遍、互抢写锁。
 * R307 U8（用户 09-30 拍板【全系统统一用固定按北京时间加 8 小时算】）：日期用固定 +8 偏移，
 *       与 stats.js / export.js 完全一致。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @returns {Promise<object>} 跳过时返回 `{skipped:'throttle'|'done-today'}`，否则返回 runRetentionCleanup 的结果
 */
export async function maybeDailyCleanup(env) {
  if (Date.now() - __cleanupTryAt < 10 * 60 * 1000) return { skipped: 'throttle' };
  __cleanupTryAt = Date.now();
  try {
    /* v7.8：北京时间统一走 _utils.js 的 bjToday() */
    const today = bjToday();
    const last = await env.DB.prepare("SELECT value FROM settings WHERE key = 'last_cleanup_date'").first();
    if (last && last.value === today) return { skipped: 'done-today' };
    const r = await runRetentionCleanup(env);
    /* 日期戳只在真跑完之后写：中途抛错就不写，下一笔埋点会重试（否则当天就再也不会清了） */
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_cleanup_date', ?)").bind(today).run();
    return r;
  } catch (e) {
    console.error('每日清理失败（不影响埋点):', e);
    return { ok: false, msg: (e && e.message) || String(e) };
  }
}
