// v336 条52：导航页资源总数专用轻接口（替代拉整页 products，只回一个数字）
import { ensureSoftDelete, json } from '../../_utils.js';
export async function onRequestGet(context) {
  const { env } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  try {
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE is_online = 1 AND is_hidden = 0 AND deleted_at IS NULL /* v440：软删不计入前台总数 */').first();
    const res = json({ ok: true, total: (r && r.n) || 0 });
    /* v348 条29：原 60 秒太长（后台改完前台最多要等一分钟才更新）→ 缩到 10 秒并要求回源确认 */
    res.headers.set('Cache-Control', 'public, max-age=10, must-revalidate');
    return res;
  } catch (e) {
    /* v7.12（B-18）：失败不再返回 200 + total:0（调用方会把 0 当真实总数）。
       改成 503 + ok:false，并且**不带 total 字段**（避免任何调用方把缺省读成 0）。 */
    console.error('[stats/count] 统计失败:', (e && e.message) || e);
    return json({ ok: false, msg: '统计失败，请稍后重试' }, 503);
  }
}
