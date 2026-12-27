/**
 * POST /api/track
 * 前台埋点（公开接口）：记录资源浏览 / 点击咨询客服
 * body: { product_id: 1, type: 'view' | 'contact' | 'resource_unlock' }
 * 前台用"发了就不管"方式调用，失败不影响页面
 *
 * R168（用户定稿）：统计口径三项——
 * ① 总浏览去水：view 埋点按【同一设备（IP）+ 同一资源】1 小时窗口去重，窗口内重复打开只记一次；
 * ② 管理员自己浏览前台不计入：带管理员会话 Cookie 的请求一律不记（后台看数据不污染前台统计）；
 * ③ 时区统一北京时间：聚合口径见 admin/stats.js（存储仍为 UTC，展示/切日一律 +8 小时）。
 *
 * R169（用户定稿）：①的去重口径同步到全部埋点类型——view / contact / resource_unlock
 * 统一按【同一设备（IP）+ 同一资源 + 同一类型】1 小时窗口去重（同一设备同一点击 1 小时内只算一次）。
 */
import { json, readJSON, getCookie, getAuthAdmin, rateLimit } from '../_utils.js';
import { maybeDailyCleanup } from '../_cleanup.js'; /* v7.7：全站唯一的 60 天清理标准（老板 12-23 第 1 条） */

// 允许的埋点类型白名单：不认识的类型一律按 'view' 记录
/* v732（老板已批准【收藏热度】）：新增 favorite——访客点星【新增收藏成功】时上报一条匿名记录。
   口径说明（写代码/写文案都不能忘）：收藏本身存在访客各自的 localStorage，服务端看不到；
   这里累计的是【上报次数】，≈ 热度，不是精确人数。沿用既有去重口径
   （同 IP + 同资源 + 同类型 1 小时去重；取消收藏不扣）。 */
const VALID_TRACK_TYPES = ['view', 'contact', 'resource_unlock', 'ann_read', 'favorite']; /* v439 #118：公告阅读；v732：收藏热度 */
/* v7.7：进程内 10 分钟节流时间戳已随清理逻辑一起搬进 functions/_cleanup.js（maybeDailyCleanup），
   本文件不再需要它。 */

/* v632a：IP → 不可逆哈希（24 位十六进制）。只用于【同设备 1 小时去重】，不需要还原原始 IP。
   盐值取固定串即可：哈希只在本库内部做比对，不对外暴露，也不需要跨环境可迁移。 */
const __IP_SALT = 'wnzyq-track-v1';
async function __hashIp(ip) {
  if (!ip) return '';
  try {
    const buf = new TextEncoder().encode(__IP_SALT + '|' + ip);
    const dig = await crypto.subtle.digest('SHA-256', buf);
    const arr = new Uint8Array(dig).slice(0, 12);
    let out = '';
    for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
    return out;
  } catch (e) {
    /* 极端环境下没有 crypto.subtle：宁可记为“未知来源”，也不退回明文 */
    return '';
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  /* v626 D2（老板 11-13）：公开埋点限流 60 次/分钟/IP，超限对访客静默丢弃（返回 ok，不打扰页面） */
  if (!rateLimit(request, 'track', 60)) return json({ ok: true });
  const body = await readJSON(request);
  const pid = Number(body.product_id);
  const type = VALID_TRACK_TYPES.indexOf(body.type) !== -1 ? body.type : 'view';
  if (!pid) return json({ ok: false, msg: '缺少资源 ID' }, 400);

  // R168-②：管理员自己浏览前台不计入——带管理会话 Cookie 的请求直接跳过（普通访客无此 Cookie，零额外开销）
  const tok = getCookie(request, 'wnzyq_token');
  if (tok) {
    try {
      const admin = await getAuthAdmin(env, request);
      if (admin) return json({ ok: true, skipped: 'admin' });
    } catch (e) { /* 会话校验失败按普通访客继续记录 */ }
  }

  const ip = request.headers.get('CF-Connecting-IP') || '';
  /* v632a（老板 22:38【改一个隐私项】）：访客 IP 不再明文入库，改存不可逆哈希。
     stats 表每条浏览记录都带完整 IP（保留 60 天），属个人信息；
     而它唯一的用途只是【1 小时内同一个人不重复计数】——哈希完全够用。
     取 SHA-256 前 12 字节转 24 位十六进制：量级上撞车可忽略，且无法反推原始 IP。
     历史明文会在 60 天内自然清掉；过渡期同一人最多被多记一次，可接受。 */
  const ipHash = await __hashIp(ip);
  try { const { ensureStatsColumns } = await import('../_utils.js'); await ensureStatsColumns(env); } catch (eM) {} /* v441b：stats.region 幂等补列（缺列=埋点 INSERT 一直失败） */
  /* ══════════ v7.7（老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）══════════
     60 天清理**从此只有一套实现**：全在 functions/_cleanup.js ——
       · 清单在 SIMPLE_TABLES（9 张表）+ purgeExpiredRecycle（回收站到期：资源/分类/账号/软删公告）
       · 空收藏空间回收 + storage_report 也在那里
     本文件**一个 DELETE 都不再自己写**：只负责每天触发一次，仍然走 waitUntil 后台跑、
     仍然不阻塞埋点响应（v633 的初衷不变）。
     为什么归一：以前 track.js / cleanup.js / admin/errors.js / admin/vitals.js / admin/recycle.js
     五处各写一套，连「client_errors 按 created_at 还是 last_at」「web_vitals 留 90 天还是 60 天」都打架。 */
  const __cleanupJob = (async function () {
    /* v7.22（S-24）：把自己的 origin 一起传下去 —— 清理真删掉图仓对象时才能顺手失效边缘缓存
       （后台定时任务没有 request，所以只能在调用方这里取 request.url 的 origin 传进去）。 */
    try { return await maybeDailyCleanup(env, { request: request }); }
    catch (e) { console.error('每日清理失败（不影响埋点):', e && e.message); }
  })();
  if (context.waitUntil) context.waitUntil(__cleanupJob);


  // R169：去重口径统一到全部类型——【同设备+同资源+同类型】1 小时窗口内已有记录则本次不记
  // （created_at 为 UTC，与 datetime('now','-1 hour') 同系直接比较，窗口 1 小时与时区无关）
  /* v633：顺手把【资源是否存在】一起判了（同一个 SELECT 两个 EXISTS，不多一次往返、不多一次计费）。
     原来 product_id 完全不校验，脚本随便填个 999999 就写进 stats，攒一堆查不到资源的脏行；
     公告阅读（ann_read）的 id 是公告 id 不是资源 id，所以它不做这项校验。 */
  try {
    const chk = await env.DB.prepare(
      `SELECT
         EXISTS(SELECT 1 FROM stats WHERE type = ? AND product_id = ? AND ip = ? AND created_at >= datetime('now', '-1 hour')) AS dup,
         EXISTS(SELECT 1 FROM products WHERE id = ? AND deleted_at IS NULL) AS live`
    ).bind(type, pid, ipHash, pid).first();
    if (chk && chk.dup) return json({ ok: true, deduped: true });
    if (type !== 'ann_read' && chk && !chk.live) return json({ ok: true, skipped: 'no-product' });
  } catch (e) { console.error('埋点去重查询失败（降级为记录):', e); }

  await env.DB.prepare('INSERT INTO stats (product_id, type, ip, region) VALUES (?, ?, ?, ?)')
    .bind(pid, type, ipHash, (request.cf && request.cf.region) || '')
    .run();

  /* v534：顺带自动采集——和上面 60 天清理完全同一个思路，纯代码实现，不碰任何定时配置。
     当天第一次有人访问就把勾了【每天自动】的平台采一遍；交给 waitUntil 后台跑，这条埋点照常立刻返回。 */
  try {
    const job = import('../_autocollect.js')
      .then(function (m) { return m.maybeAutoCollect(context); })
      .catch(function (e) { console.error('自动采集失败（不影响埋点):', e && e.message); });
    if (context.waitUntil) context.waitUntil(job);
  } catch (eA) { console.error('自动采集挂载失败（不影响埋点):', eA && eA.message); }

  return json({ ok: true });
}
