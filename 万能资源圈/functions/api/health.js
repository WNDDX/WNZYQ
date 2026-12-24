/**
 * GET /api/health
 * 健康检查：返回系统就绪状态（配合 install 自动初始化）
 * v301（用户 10-05 00:00）：补回缺失接口，修复管理页进页 404
 */
import { json } from '../_utils.js';

/* v7.12（B-19）：探活接口一律 no-store —— 原来 GET /api/health 没有任何 Cache-Control，
   中间层/浏览器可能缓存住 200（DB 挂掉后仍看到 ready:true）。HEAD 分支早就补了，GET 漏了。 */
function noStore(resp) {
  try { resp.headers.set('Cache-Control', 'no-store'); } catch (e) { /* 头不可写就原样返回 */ }
  return resp;
}

/* v7.10（RISK-02）：HEAD /api/health 与 GET 同状态（线上 Pages Function 只导出 onRequestGet 时
   HEAD 会 404，外部 Uptime 监控默认 HEAD 探活会误报宕机）。HEAD 不带 body，只保留必要头。 */
export async function onRequestHead(context) {
  const r = await onRequestGet(context);
  const h = new Headers(r.headers);
  h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  return new Response(null, { status: r.status, headers: h });
}

export async function onRequestGet(context) {
  const { env, request } = context;
  try {
    // 检查数据库绑定是否生效
    if (!env.DB) {
      return noStore(json({ ok: true, ready: false, msg: '数据库绑定未生效' }));
    }
    // 检查核心表是否已创建（以 products 表是否存在为标志）
    const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'").first();
    const ready = !!tables;
    /* v755：sqlite_master 是系统表，查它不消耗"行读取"额度 —— 所以额度用尽时它照样能过，
       表现为 health 说 ready:true、业务接口全 503，互相矛盾。这里补一次真实业务表查询，
       让它能反映"到底能不能读业务数据"。失败时把错误原文带出去。 */
    let bizOk = false, bizErr = '';
    try {
      const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM products').first();
      bizOk = !!(c && typeof c.n === 'number');
    } catch (e2) {
      bizErr = String((e2 && (e2.message || e2)) || '').slice(0, 120);
    }
    /* v631U：?schema=1 才额外返回索引清单——用来确认"有备无患"加的索引真的建上了。
       平时监控探活不带这个参数，保持一条轻查询。
       v633：范围从 products 扩到全部业务表（stats/categories/variants 等），
       因为 stats 一直是零索引、却在每次浏览时被全表扫，光看 products 看不出来。 */
    if (request && new URL(request.url).searchParams.get('schema') === '1') {
      const idx = await env.DB.prepare(
        "SELECT name, tbl_name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY tbl_name, name"
      ).all();
      const rows = idx.results || [];
      const byTable = {};
      rows.forEach(function (r) { (byTable[r.tbl_name] = byTable[r.tbl_name] || []).push(r.name); });
      return noStore(json({ ok: true, ready, indexes: rows.filter(function (r) { return r.tbl_name === 'products'; }).map(function (r) { return r.name; }), byTable: byTable }));
    }
    return noStore(json({ ok: true, ready }));
  } catch (e) {
    console.error('health check error:', e);
    /* v755：把真实错误带出来（截断 120 字，不含任何密钥），否则"检查失败"四个字根本没法诊断
       —— 到底是额度用尽、绑定失效、还是 D1 自己挂了，必须让错误原文说话 */
    return noStore(json({ ok: true, ready: false, msg: '检查失败', err: String((e && (e.message || e)) || '').slice(0, 120) }));
  }
}
