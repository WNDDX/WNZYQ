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
 * 本文件保留的"非保留期"逻辑：R36 图仓孤儿清理 + 当前各表行数统计。
 *
 * 需要 header: x-cleanup-token = 环境变量 CLEANUP_TOKEN
 * 安全策略：设置了 CLEANUP_TOKEN 就必须带对 token；
 * 未设置 CLEANUP_TOKEN 时仅允许本地调试（localhost/127.0.0.1）调用，
 * 公网一律拒绝，防止陌生人直接清空统计数据
 */
import { json } from '../_utils.js';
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
    const summary = await runRetentionCleanup(env);

    // 4. R36：图仓孤儿清理（这项**不在**保留期口径里，属"上传失败/换图留下的孤儿"，仍留在这个手动入口）
    try {
      if (env.IMAGE_BUCKET) {
        const bucket = env.IMAGE_BUCKET;
        const isKV = typeof bucket.getWithMetadata === 'function';
        const allKeys = [];
        for (const prefix of ['images/', 'videos/']) {
          let cursor = null;
          for (let page = 0; page < 5; page++) { // 每个前缀最多翻 5 页
            const res = cursor ? await bucket.list({ prefix, cursor }) : await bucket.list({ prefix });
            const items = isKV ? (res.keys || []).map((k) => k.name) : (res.objects || []).map((o) => o.key);
            allKeys.push(...items);
            const done = isKV ? res.list_complete : !res.truncated;
            if (done || !res.cursor) break;
            cursor = res.cursor;
          }
        }
        if (allKeys.length) {
          const mediaRe = /^(?:images|videos)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(?:png|jpg|jpeg|webp|gif|mp4|webm|mov)$/;
          const valid = allKeys.filter((k) => mediaRe.test(k)).slice(0, 500);
          const orphans = [];
          for (const key of valid) {
            const like = '%' + key + '%';
            const usedBy = await env.DB.prepare(
              `SELECT (SELECT COUNT(*) FROM products WHERE img LIKE ? OR detail LIKE ? OR detail_images LIKE ? OR detail_videos LIKE ?)
                    + (SELECT COUNT(*) FROM product_variants WHERE "desc" LIKE ? OR img LIKE ? OR video LIKE ? OR resource_content LIKE ?) AS n`
            ).bind(like, like, like, like, like, like, like, like).first();
            if (!usedBy || usedBy.n === 0) orphans.push(key);
          }
          if (orphans.length) await Promise.all(orphans.map((k) => env.IMAGE_BUCKET.delete(k)));
          results.orphan_media_scanned = valid.length;
          results.orphan_media_deleted = orphans.length;
        }
      }
    } catch (e) {
      console.error('R36 图仓孤儿清理失败（不影响其它清理):', e);
      results.orphan_media_error = e.message;
    }

    // 5. 统计当前各表行数（用于监控）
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

    return json(Object.assign({ ok: true, msg: '清理完成', retention_days: RETENTION_DAYS }, summary, { results: results }));
  } catch (err) {
    /* v7.12（B-10）：内部错误只进日志，响应体给通用文案 + ref（原来回显 err.message 原文） */
    const { failBody } = await import('../_validate.js');
    return json(failBody('清理接口', err, '清理失败，请稍后重试'), 500);
  }
}

