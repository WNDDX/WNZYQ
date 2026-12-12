/**
 * POST /api/admin/reset —— 清空测试数据（v545）
 *
 * 老板：要重新测一遍，先把系统里现有的测试资源/分类/统计清干净。
 *
 * 设计原则（怕误删生产数据）：
 *  ① 只有超级管理员能调（sensitive.super）；子账号即使有全部业务权限也调不动。
 *  ② 必须带 body.password === 当前超级管理员密码，密码不对不执行——防手滑、防误触。
 *     （老板 2026-11-19 裁定：原来是手打【清空】两个字，改成输超级管理员密码。）
 *  ③ 只清【业务数据】，**不动账号、不动店铺设置**；公告内容一并清空（属于内容）。
 *  ④ 执行前把每张表删了多少条写进操作日志，事后能查。
 *  ⑤ 图片/视频文件不在这里删——交给【设置 → 系统体检 → 全局清理孤儿文件】，避免这里删库、那里还留着引用。
 *
 * ===== v781 数据安全整改：半清空不许报成功 =====
 * 原实现是「每张表 try { DELETE } catch { counts = -1 }」，最后**无条件** `return { ok: true }`。
 * 后果：products 清掉了、categories 因为任何原因没清掉 → 前台资源全空、分类还在，`products.cid` 全指向
 * 已删分类；老板看到的结果是「没清干净」，再点一次 → 把刚导入的测试数据一起清掉（不可逆）。
 *
 * 现在改成：
 *  ① **失败必须报失败**：任何一张表没清掉 → `{ ok:false, failed:[...] }` + HTTP 500，
 *     前端（assets/admin-import.js 的清空弹窗）本来就会读 `!d.ok` 并把 `d.msg` 红字显示出来，
 *     所以老板看到的是「哪几张表没清掉」，而不是假的成功。
 *  ② **每张表内部走一次 batch()**：`DELETE FROM 表` 与「重置该表自增 id」合成一个隐式事务，要么都生效要么都不生效，
 *     不会再出现「数据删了、自增没归零」这种半截状态。
 *     （D1 没有交互式 BEGIN/COMMIT，batch() 是唯一原子手段；不同表之间仍无法原子——这是 D1 的硬限制。）
 *  ③ **回读校验**：清完对每张表真的 `SELECT COUNT(*)` 一次，只有确实为 0 才算清干净。
 *     这道校验也顺手兜住了「DELETE 返回成功但行还在」这类最坏情况。
 *  ④ 库里**不存在**的表（老库缺表）不算失败，记进 `skipped`——否则这类库永远清不成功。
 *
 * 为什么没做「两阶段改名」（方案③）：
 *   D1 同样没有跨语句事务，RENAME 只能一张张来，中途失败会留下半套 `_trash_YYYYMMDD_*` 表，
 *   还得再写一套失败清理逻辑。收益（可回滚）不抵复杂度，本轮不做；真需要回滚就走 D1 的备份导出。
 */
import { json, requirePerm, readJSON, verifyPassword, audit, clearPublicCache, CONTACT_BUTTON_DEFAULTS } from '../../_utils.js';

/* 表名白名单守卫：TABLES 是写死的常量，但既然要拼进 SQL，落笔前再校验一次，
   以后有人把它改成动态来源（比如从请求里取表名）也不会变成 SQL 注入。 */
const IDENT_OK = /^[a-z_][a-z0-9_]*$/;

/* 需要一并重置自增 id 的表（新数据从 1 开始，便于比对测试结果）。
   注意：必须和下面 TABLES 里的表名一致，否则 batch 里那条 `sqlite_sequence` 会删不到东西。 */
const SEQ_TABLES = ['products', 'product_variants', 'categories', 'stats', 'external_goods', 'external_platforms'];

/**
 * 执行一组语句，尽量原子。
 *
 * D1 运行时提供 `DB.batch()`：多条语句在一个隐式事务里执行，任一失败整体回滚——这是本仓库唯一
 * 可靠的原子手段（见 _utils.js `ensureThumbOk`，全仓也只有那一处在用）。本地测试/旧运行时不提供
 * batch 时退化成逐条执行：此时**没有**原子性，但失败会照常抛出，由调用方记成失败——绝不吞掉。
 *
 * @param {object} env Workers 环境（要有 env.DB）
 * @param {Array} stmts 已 bind 好的 D1PreparedStatement 数组
 * @returns {Promise<Array>} 每条语句的执行结果（含 meta.changes）
 */
async function dbBatch(env, stmts) {
  if (typeof env.DB.batch === 'function') return await env.DB.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

export async function onRequestPost(context) {
  const { env, request } = context;
  try {
    await (await import('../../_utils.js')).ensureAdminUsers(env);
    /* v674（老板 11-19【权限全放开，但高危项要输管理员密码】）：
       ① 权限从 `sensitive.super` 改为 `danger.clear`——面板可勾、可分配给子账号；
       ② 但密码永远是【超级管理员密码】，不是子账号自己的密码。 */
    const auth = await requirePerm(env, request, 'danger.clear');
    if (auth instanceof Response) return auth;

    const body = await readJSON(request);
    const pwd = String((body && body.password) || '');
    if (!pwd) return json({ ok: false, msg: '请输入超级管理员密码' }, 400);

    /* 老板 2026-11-19：清空是不可逆操作，光敲两个字不够，要验证是本人。
       v674：密码验证对象固定为超级管理员（admins 表），不再按 auth.id 查——
       否则子账号拿到权限后，输自己的密码就能清空全站。 */
    const meRow = await env.DB.prepare('SELECT * FROM admins ORDER BY id LIMIT 1').first();
    if (!meRow) return json({ ok: false, msg: '超级管理员账号不存在' }, 404);
    const pv = await verifyPassword(pwd, meRow);
    if (!pv || !pv.ok) return json({ ok: false, msg: '超级管理员密码不正确' }, 400);

    /* 按依赖顺序删：先明细，后主表
       v7xx（权限审计 M9：反取证通道）：`audit_log` **不在这里**。
       原来 ["audit_log","操作日志"] 在这张表里 —— 持有 danger.clear（面板**可授**给子账号）
       且知道超管密码的人，一次「清空测试数据」就能把 60 天全部操作留痕抹掉，
       而这件事藏在一个听起来无害的按钮下面。清业务测试数据有正当理由，清审计日志没有：
       审计日志是"谁在什么时候干了什么"的唯一记录，清掉它本身就该被记录、而不是被删除。
       本函数末尾的 audit() 仍会写一条「清空测试数据」，留痕链路完整。 */
    const TABLES = [
      ['product_variants', '资源类型'],
      ['products', '资源'],
      ['categories', '分类'],
      ['stats', '访问统计'],
      ['resource_bindings', '设备绑定'],
      ['code_issues', '发码记录'],
      ['external_goods', '采集到的资源'],
      ['external_platforms', '采集平台'],
    ];

    /* 先问一次有没有 sqlite_sequence：这个系统表在没有 AUTOINCREMENT 表时**不存在**，
       把它塞进 batch 会让整条语句一起回滚 → 反而一行都删不掉。 */
    let hasSeq = false;
    try {
      const seqRow = await env.DB.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'").first();
      hasSeq = !!(seqRow && seqRow.ok);
    } catch (e) { hasSeq = false; }

    const counts = {};   /* 每张表删了多少条；-1 = 这张表删失败了 */
    const failed = [];   /* 失败的表（用中文名，直接进提示语） */
    const skipped = [];  /* 库里本来就没有的表——不需要清，不算失败 */

    for (const [t, label] of TABLES) {
      if (!IDENT_OK.test(t)) { counts[label] = -1; failed.push(label); continue; }
      try {
        const stmts = [env.DB.prepare('DELETE FROM ' + t)];
        if (hasSeq && SEQ_TABLES.indexOf(t) >= 0) {
          /* 自增归零和清表放进同一个 batch：要么「数据清空 + 自增归零」一起生效，要么一起不生效 */
          stmts.push(env.DB.prepare('DELETE FROM sqlite_sequence WHERE name = ?').bind(t));
        }
        const res = await dbBatch(env, stmts);
        const first = res && res[0];
        counts[label] = Number((first && first.meta && typeof first.meta.changes === 'number') ? first.meta.changes : 0);
      } catch (e) {
        const msg = (e && e.message) || '';
        if (/no such table/i.test(msg)) {
          /* 老库缺这张表：本来就没数据可清，记 0 并按【跳过】处理，不能让整次清空永远失败 */
          counts[label] = 0;
          skipped.push(label);
        } else {
          counts[label] = -1;
          failed.push(label);
        }
      }
    }

    /* 公告 + 客服（二维码、企微链接、群二维码、群链接）都在设置表里。
       v545b（老板：客服二维码也不用留）：这几项一并清空；只留店铺名、Logo、公告弹出频率这类外观配置。
       v8xx：三键的名称/副标题与公众号讯链接同属"客服那一套"，一并清空。
       ⚠ v8xx 口径变更（老板：留空就不显示）：_utils.fillSettingDefaults() 现在【只给"键不存在"兜底】，
       空串原样下发（= 老板主动清空）。所以不能再"置空串、指望读取时回落成出厂文案"——
       这里清完会真的没有文案，而本节的原意是【客服/群聊/公众号讯全部恢复出厂】。
       为了保住这个原意，文案键改成**写入显式出厂值**（值取自 _utils 的 CONTACT_BUTTON_DEFAULTS 唯一源，
       不在这儿另抄一份字面量）；图片/链接类仍然置空串 —— 它们空 = 不显示，本来就该空。 */
    try {
      await env.DB.prepare(
        "UPDATE settings SET value = '' WHERE key IN ('announcement','announcements','contact_qr','contact_url','group_qr','group_url','gzh_qr','gzh_url')"
      ).run();
      for (const k of Object.keys(CONTACT_BUTTON_DEFAULTS)) {
        await env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?')
          .bind(CONTACT_BUTTON_DEFAULTS[k], k).run();
      }
      counts['公告与客服'] = 1;
    } catch (e) {
      counts['公告与客服'] = -1;
      failed.push('公告与客服');
    }

    /* 回读校验：真的再数一遍。DELETE 没抛错不等于真的清干净了，只有数出来是 0 才算成功。 */
    const remaining = {};
    for (const [t, label] of TABLES) {
      if (counts[label] === -1) continue;              /* 已经判失败，不必再回读 */
      if (skipped.indexOf(label) >= 0) continue;       /* 表不存在，回读只会再报一次错 */
      try {
        const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM ' + t).first();
        const n = Number((r && r.n) || 0);
        remaining[label] = n;
        if (n > 0 && failed.indexOf(label) < 0) failed.push(label);
      } catch (e) {
        /* 回读本身失败不改判：DELETE 没抛错 + 没有更硬的证据，按成功算（下面 failed 为空就报成功） */
      }
    }

    /* 审计照写：哪怕半途失败，也要留下「谁在什么时候清过、清到哪一步」的记录 */
    try {
      await audit(env, request, '清空测试数据', JSON.stringify({ ok: failed.length === 0, counts, failed, skipped }));
    } catch (e) {}

    /* 公开接口有缓存，清完要让前台立刻看到空。失败也不影响下面的结论，但会体现在返回里。 */
    let cacheOk = true;
    try { await clearPublicCache(request); } catch (e) { cacheOk = false; }

    if (failed.length) {
      /* 关键：**不许报成功**。前端读到 !ok 会把这句红字显示在清空弹窗里，老板不会误以为清干净了。 */
      return json({
        ok: false,
        msg: '清空没有全部成功：' + failed.join('、') + ' 没清掉（其余已清空）。请把这条错误发给技术；'
           + '如需重试，先确认这期间没有新导入的数据，否则重试会把新数据一起清掉。',
        failed: failed,
        skipped: skipped,
        counts: counts,
        remaining: remaining,
        cache_fresh: cacheOk
      }, 500);
    }

    return json({ ok: true, counts: counts, skipped: skipped, remaining: remaining, cache_fresh: cacheOk });
  } catch (e) {
    return json({ ok: false, msg: '清空失败：' + ((e && e.message) || '未知错误') }, 500);
  }
}
