/**
 * GET /api/cleanup
 * 手动触发清理旧数据（由管理员手动调用）
 * R207（用户 09-18 14:39）：老板已拍板不恢复定时版，清理走访问顺带（track.js R30-#10）。
 *
 * v7.7（老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）：**本接口不再自己写 DELETE**。
 *   保留期清理全站只有一份实现 = `functions/_cleanup.js`（返回 `summary`，见各字段）：
 *     · 简单表 9 张：stats(created_at) / sessions(created_at) / login_attempts(last_attempt) /
 *       code_issues(issued_at) / audit_log(created_at) / admin_logins(created_at) /
 *       web_vitals(created_at) / client_errors(last_at) / external_goods(collected_at)
 *     · 回收站到期彻底清：products（联动图仓/变体/统计/绑定/发码）/ categories /
 *       admin_users（先转归属）/ 软删公告
 *     · 空收藏空间回收 + settings.storage_report
 *   改造前这里只删 stats/sessions/login_attempts 三张表，和每日任务那份清单互相打架。
 * 全系统统一保留 60 天（R73 用户定稿，v7.7 起由 `RETENTION_DAYS` 单一常量管）。
 *
 * v7.22（S-03 数据安全）：**已删除原来的 R36「图仓孤儿文件直接删」整块**。
 *   该块按 products 4 列 + variants 4 列做引用核对，**漏了 settings（logo/客服码/群码/公众号码/公告图）、
 *   products.cover_images / contact_qr / original_urls** —— 只要配了 CLEANUP_TOKEN 并在线上调用，
 *   任何只被这些字段引用的图都会被判"孤儿"永久删除（而且在用的 logo / 二维码会先没）。
 *   现在文件清理**只走** `functions/api/admin/global-cleanup.js` 那一条路（引用核对与
 *   `buildContentText()` 同源 + uploads 24h 台账保护），本接口**不做任何文件删除**。
 * 本文件只保留：保留期清理（`runRetentionCleanup`）+ 当前各表行数统计 + 清一次公开缓存。
 *
 * 需要 header: x-cleanup-token = 环境变量 CLEANUP_TOKEN
 * 安全策略：设置了 CLEANUP_TOKEN 就必须带对 token；
 * 未设置 CLEANUP_TOKEN 时仅允许本地调试（localhost/127.0.0.1）调用，
 * 公网一律拒绝，防止陌生人直接清空统计数据
 */
import { clearPublicCache, json } from '../_utils.js';
import { runRetentionCleanup, RETENTION_DAYS } from '../_cleanup.js';

export async function onRequestGet(context) {
  const { env, request } = context;

  // Token 校验（如果设置了环境变量）
  const expectedToken = env.CLEANUP_TOKEN || '';
  if (expectedToken) {
    const token = request.headers.get('x-cleanup-token') || '';
    if (token !== expectedToken) {
      return json({ ok: false, msg: '未授权' }, 401);
    }
  } else {
    const host = new URL(request.url).hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return json({ ok: false, msg: '未配置清理口令，暂不可用' }, 401);
    }
  }

  const results = {};

  try {
    /* v7.7（老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）：
       60 天清理**只有一套实现**，在 functions/_cleanup.js。
       这个手动入口原来只删 stats / sessions / login_attempts 三张表 —— 和每日任务那份清单（11 项）
       不一致，同一件事两套清单迟早一边漏。现在直接跑同一套完整清理：
         简单表 9 张（stats/sessions/login_attempts/code_issues/audit_log/admin_logins/
                     web_vitals/client_errors/external_goods）
         + 回收站到期彻底清（资源/分类/账号/软删公告）
         + 空收藏空间回收 + 存储报告。 */
    /* v7.22（S-24）：把 origin 传下去 —— 本次清理真删掉图仓对象（回收站到期 / 孤儿）时
       才能顺手把这个站点已写进边缘缓存的那份也失效（否则 1 年 immutable 还挂着）。 */
    const summary = await runRetentionCleanup(env, { origin: request.url });

    /* v7.22（S-03）：原第 4 步「R36 图仓孤儿清理」整块已删除 —— 它引用核对不全，会误删在用图片。
       孤儿文件清理只走 `functions/api/admin/global-cleanup.js`（同源引用核对 + uploads 24h 台账）。
       本接口不再调用任何 bucket.delete / IMAGE_BUCKET 相关操作。 */

    // 4. 统计当前各表行数（用于监控）
    const counts = {};
    const TABLES = { products: 'products', categories: 'categories', stats: 'stats', sessions: 'sessions', login_attempts: 'login_attempts' };
    for (const key of Object.keys(TABLES)) {
      try {
        const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM ' + TABLES[key]).first();
        counts[key] = r ? r.n : 0;
      } catch (e) {
        counts[key] = -1;
      }
    }
    results.current_counts = counts;

    /* v7.22（S-18）：清理可能删掉了到期回收站资源/分类/公告 → 主动失效公开缓存 */
    try { await clearPublicCache(request); } catch (eC) {}

    return json(Object.assign({ ok: true, msg: '清理完成', retention_days: RETENTION_DAYS }, summary, { results: results }));
  } catch (err) {
    /* v7.12（B-10）：内部错误只进日志，响应体给通用文案 + ref（原来回显 err.message 原文） */
    const { failBody } = await import('../_validate.js');
    return json(failBody('清理接口', err, '清理失败，请稍后重试'), 500);
  }
}
