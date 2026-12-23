/**
 * GET /api/shop/hot
 * 前台【热度排序】用的公开接口：返回每个显示中资源的浏览 / 咨询 / 解锁 / 收藏次数，
 * 以及由这四项算出来的热度分 hot。
 *
 * 为什么单独开一个接口：
 *   - 这四次计数本来就在 stats 表里（后台【数据统计 → 资源明细】用的就是它），
 *     但只有 /api/admin/stats 这个管理员接口能拿到，前台排序拿不到。
 *   - 只在用户真的选了【热度类排序】时才会请求，正常访客零额外开销。
 *
 * 成本控制：
 *   - 只统计最近 30 天（更早的流量对"当前热度"没意义，也避免全表扫）；
 *   - 结果走 Cache API 缓存 300 秒，一个边缘节点 5 分钟只查一次 D1；
 *   - 查询失败一律返回空列表 + 200，前台自动退回【默认排序】，不弹错。
 */
import { json, RETENTION_DAYS } from '../../_utils.js';

const DAYS = 30;
const CACHE_SECONDS = 300;

/* v735 补充（团队复核意见 ②）：把【保留期】也变成代码里的常量 + 启动断言。
   v7.7（老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）：
     原来这里自备一份 `STATS_RETENTION_DAYS = 60`，注释还写着「与 track.js 清理任务里的
     `datetime('now','-60 days')` 保持一致」—— 那句话早过时了：track.js 已经不自己删表，
     统一清理搬到了 `functions/_cleanup.js`（清单 SIMPLE_TABLES）。
     现在保留期只在 **`functions/_utils.js` 的 `RETENTION_DAYS`** 一处定义（`_cleanup.js` 也用它），
     这里 import 过来用；名字保留 `STATS_RETENTION_DAYS` 只为可读性（= RETENTION_DAYS）。
   断言的意义不变：一旦有人把 DAYS 调到超过保留期，窗口内早期的行已经被清掉 ⇒ 热度静默偏小、还查不出原因。 */
const STATS_RETENTION_DAYS = RETENTION_DAYS;
if (DAYS > STATS_RETENTION_DAYS) {
  console.warn('[shop/hot] 热度统计窗口 ' + DAYS + ' 天 超过 stats 保留期 ' + STATS_RETENTION_DAYS +
    ' 天：窗口内早期数据已被清理，热度会偏小。要放宽请改 functions/_utils.js 的 RETENTION_DAYS。');
}

/* ============================================================================
   v735（老板第 2 条原话：
     【这里的热度应该也要加个收藏的逻辑进去，收藏说明热度高】
     【然后你写一下热度的逻辑如果算的】）

   热度分 = 浏览 × W.view + 咨询 × W.contact + 解锁 × W.unlock + 收藏 × W.favorite

   ---- 权重为什么是 1 / 5 / 8 / 10，而不是等差（1/4/7/10 或 1/3/6/9）----
   这四个数不是"排个序给个分"，是**每一档相对上一档的倍数**，倍数本身就是理由：

     W.view     = 1    基数。任何"看过"都算 1，不能再低——再低就等于这项不参与计算了。
     W.contact  = 5    = 浏览的 **5 倍**。点客服是**主动**行为（要抬手、要跳转），
                       而浏览可能只是手指滑过去的误触，所以差距要拉开到 5 倍这么明显。
     W.unlock   = 8    = 咨询的 **1.6 倍**（不是 2 倍，也不是 1.1 倍）。
                       理由：解锁要输对 8 位资源码 = 已经跨过门槛拿到内容，
                       比"问一句"硬得多；但咨询的人也可能转头就解锁，
                       两者不是"成交 vs 未成交"的断层，所以给 1.6 倍这种"明显更高但同一量级"的差。
     W.favorite = 10   = 解锁的 **1.25 倍**。收藏是主动留档、打算回来，
                       意向最强，但它是**没有成本**的动作（一次点击、不输码），
                       所以只比"真解锁"高一点点（1.25 倍），不能翻倍——
                       否则会出现"一堆只被收藏、从没人解锁"的资源压过真正成交的资源。

   ⇒ 一句话：**相邻两档的倍数逐级收窄（5 → 1.6 → 1.25）**，
     因为动作的"信息量"是边际递减的：浏览→咨询的信息量最大，解锁→收藏的最小。
     这就是为什么不能等差：等差等于假设"每跨一档的信息量一样"，而事实是越来越小。

   调参铁律：必须保持 浏览 < 咨询 < 解锁 < 收藏 的顺序，且相邻倍数应逐级收窄。
   以后谁想改数值，请连"倍数理由"一起改，否则就是拍脑袋。

   ---- 统计窗口 ----
   最近 30 天（DAYS）。"热度"要看当下而不是历史总量：半年前火过、现在没人看的不该排前面。
   30 天也小于 stats 表的 60 天保留期（STATS_RETENTION_DAYS），保证窗口内数据一定还在库里。

   ---- 计数口径（与 /api/track 完全一致，不许各算各的）----
     · 每条 = stats 表里一行，type 为 view / contact / resource_unlock / favorite；
     · 同一访客（IP 取不可逆哈希）+ 同一资源 + 同一类型，**1 小时窗口内只算一次**
       （去重在 track.js 落库前做，本接口只数行数，不重复去重）；
     · 管理员自己浏览前台不入库（带管理员会话的请求被 track.js 直接跳过）；
     · 收藏：只在"新增收藏成功"时上报一条，**取消收藏不扣**。收藏本体存在访客本机
       localStorage，服务端只看到"上报次数"，所以它是**热度代理值，不等于精确人数**。

   ---- 更新时机（哪些操作会让热度变）----
     · 访客打开资源详情                     → type='view'
     · 点【咨询客服】                       → type='contact'
     · 资源码验证通过、拿到专属内容         → type='resource_unlock'
     · 在资源卡 / 详情弹窗点星**新增**收藏  → type='favorite'
   四条写库后，本接口最多 CACHE_SECONDS(300) 秒内对外生效 ——
   即【热度不是实时的，最多滞后 5 分钟】，这是刻意用缓存换掉 D1 全表扫的代价。

   前台怎么用：shop.js 只有选了【热度】才拉本接口，按 hot 升/降序排；
   资源卡上不显示热度数字（老板没要求，且收藏是本机数据，写"XX 人收藏"会撒谎）。
   ============================================================================ */
const W = { view: 1, contact: 5, unlock: 8, favorite: 10 };

export async function onRequestGet(context) {
  const { request, env } = context;
  const cacheUrl = new URL(request.url);
  cacheUrl.search = ''; /* 缓存键不带随机参数 */
  const cacheKey = new Request(cacheUrl.toString(), request);
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) return new Response(cached.body, cached);

  let list = [];
  try {
    const rs = await env.DB.prepare(
      `SELECT p.id AS id,
              COALESCE(SUM(CASE WHEN s.type = 'view' THEN 1 ELSE 0 END), 0) AS views,
              COALESCE(SUM(CASE WHEN s.type = 'contact' THEN 1 ELSE 0 END), 0) AS contacts,
              COALESCE(SUM(CASE WHEN s.type = 'resource_unlock' THEN 1 ELSE 0 END), 0) AS unlocks,
              COALESCE(SUM(CASE WHEN s.type = 'favorite' THEN 1 ELSE 0 END), 0) AS favorites
         FROM products p
         LEFT JOIN stats s
                ON s.product_id = p.id
               AND s.created_at >= datetime('now', '-${DAYS} days')
        WHERE p.deleted_at IS NULL AND p.is_online = 1 AND p.is_hidden = 0
        GROUP BY p.id`
    ).all();
    list = (rs && rs.results ? rs.results : []).map(function (r) {
      const views = Number(r.views) || 0;
      const contacts = Number(r.contacts) || 0;
      const unlocks = Number(r.unlocks) || 0;
      const favorites = Number(r.favorites) || 0;
      return {
        id: r.id,
        views: views,
        contacts: contacts,
        unlocks: unlocks,
        favorites: favorites,
        /* v735：热度分＝四项加权。公式与理由见文件头注释，改权重必须同步改注释。 */
        hot: views * W.view + contacts * W.contact + unlocks * W.unlock + favorites * W.favorite,
      };
    });
  } catch (e) {
    /* 统计表缺失 / D1 额度紧张 / 迁移未跑 —— 一律静默降级，不让前台报错 */
    list = [];
  }

  const response = json(
    {
      ok: true,
      days: DAYS,
      /* v735：权重一起发出去，对账/排查时一眼能看出【这个分是怎么来的】 */
      weights: W,
      list: list,
    },
    200,
    { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
    request
  );
  context.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
