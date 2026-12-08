/**
 * GET /api/shop/home
 * 前台首页聚合接口（R308）：一次返回首屏全部数据
 * 带版本号：客户端传 ?v=lastVersion，没变则返回 { unchanged: true }
 */
import { PUBLIC_SETTING_KEYS, cleanProduct, cleanVariantPublic, ensureProductColumns, ensureSoftDelete, ensureThumbOk, ensureVariantColumns, json, publicAnnouncements, scheduleSql, versionToken } from '../../_utils.js'; // v299（用户 10-04 23:11）：修复引用层级错误致 Cloudflare 构建失败；v7xx：版本串与定时谓词改走 _utils 唯一源

// v317（用户 10-05 18:40）：根因→老板拍板规则1/2/3/4+优化2/3/4，v315全量返回需改回首屏只拿第一页，翻页/切分类/搜索点到才拉；修法→恢复20条分页，首屏一趟拿第一页+分类+设置，其余前端按需拉取。
/* v383：+ group_url/contact_qr/group_qr/gzh_qr——客服/群聊链接与三张二维码全量走设置值 */
/* v7xx：这份键表不再写在本地——改由 _utils.js 的 PUBLIC_SETTING_KEYS 提供唯一源。
   原因：同一个键表原来抄了两份（本文件下发用、版本指纹用），加一个新键很容易只改一处，
   结果"设置里能看到、版本号里漏算" → 改了前台不刷新。现在下发与指纹共用这一份。 */
const PUBLIC_KEYS = PUBLIC_SETTING_KEYS;
const HOME_PAGE_SIZE = 20;

/* v631U（老板 09:28 拍板：有备无患，提前加固）——本接口是全站唯一"每次访问都真打 D1"的入口，
   而它内部要跑 3 个 COUNT：商品总数是 O(资源数) 的全表计数。
   资源到 2000 条时，每天约 1000 次访问就会吃满 D1 免费额度（500 万行/天）。
   这里按 /api/products 已有的做法加 20 秒边缘缓存：
     · 命中缓存时一次 D1 都不打（连版本号都不算）
     · 冷路径把 3 个 COUNT 合成 1 条 SQL（3 次往返 → 1 次）
   ⚠ 缓存键刻意不带 ?v= —— 否则每个客户端版本各存一份，命中率崩掉，
     而且可能把【unchanged】响应喂给新访客（那是空数据）。
   代价：后台改完最多 20 秒才在前台看到，与 /api/products 的 20 秒完全一致。 */
const CACHE_TTL = 20;

function cacheKeyFor(url) {
  /* 固定键：只用 origin，不带任何查询参数 */
  return new Request(new URL('/__cf_home_cache_v631u', url.origin).toString(), { method: 'GET' });
}

async function readFullCache(url) {
  try {
    const hit = await caches.default.match(cacheKeyFor(url));
    return hit || null;
  } catch (e) { return null; }
}

/* v634（QA 第二轮 P1）：版本串里 s 那一段原来取的是 settings 表的**行数**——改公告只是 UPDATE 某一行的
   value，行数一字不变 → 版本号不变 → 老访客回 unchanged、永远用本地旧公告（新访客反而正常）。
   该教训在 v7xx 收敛为全站一条：版本串必须对【值】做指纹（唯一源 _utils.js versionToken）。
   历史沿革：v634 在本文件里对 11 个公开键做值 hash；v7xx 把它挪进 _utils 供前后台共用。 */
/* v7xx：版本串不再由本文件自己算——改走 _utils.js 的 versionToken()，与 /api/admin/dashboard 同一份语义。
   原来的两份实现（本文件：settings 取【值 hash】；dashboard：settings 取【COUNT(*)】、分类取 MAX(id)）
   语义不同，于是"改一个设置的值 / 改一个分类名"只有前台版本号会变，后台一直 unchanged →
   后台看到的是 sessionStorage 里的旧数据，这正是"改了没反应"类投诉的温床。
   opts 说明（为什么首页与后台的两个口径仍要区分）：
     · publicKeysOnly:true —— 设置指纹只算【前台真正展示的键】（PUBLIC_SETTING_KEYS）。
       后台内部键（如统计保留天数）改了跟访客所见无关，不该顶翻全体访客的版本号让他们重拉全量。
     · withThumb:true —— 追加【有小图的资源数】。payload 里有 thumb（由 products.thumb_ok 决定），
       它不进版本串的话，老访客带旧 v 来、服务端比对相等就回 unchanged，前端一辈子用本地旧 payload（没 thumb）→ 永远取原图。
   版本串格式变化（p… → v2p…）会让老客户端不等一次、重拉一次全量：一次性、可接受，
   正好让老访客把旧缓存换掉，因此不加兼容分支。 */
async function computeVersion(env) {
  return versionToken(env, { publicKeysOnly: true, withThumb: true });
}

export async function onRequestGet(context) {
  const { request, env } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  /* v339 条225：原来 9 次串行查库（每次一个跨区域来回）导致进页接口首字节 2.5 秒+。
     改为 4 轮并行——第 1 轮把互不依赖的查询全部同时发出，实测首字节显著下降。 */
  const url = new URL(request.url);
  const clientV = url.searchParams.get('v') || '';

  /* v631U：命中边缘缓存就直接回，一次 D1 都不打（连版本号都不算）。
     这是"资源变多不再变贵"的关键——成本从【每次访问 × 资源数】降到【每 20 秒 × 资源数】。 */
  const cached = await readFullCache(url);
  if (cached) {
    try {
      const body = await cached.text();
      const j = JSON.parse(body);
      if (j && j.ok === true && j.version) {
        if (clientV && j.version === clientV) {
          /* 【没变化】这条绝不能带 max-age：否则新访客可能收到空数据 */
          return json({ ok: true, unchanged: true, version: j.version }, 200, { 'Cache-Control': 'no-store' }, request);
        }
        return new Response(body, {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'public, max-age=' + CACHE_TTL,
            'X-Home-Cache': 'hit',   /* 诊断用：确认边缘缓存是否生效 */
          },
        });
      }
    } catch (e) { /* 缓存内容损坏 → 当未命中，走下面真实查询 */ }
  }

  // 第 1 轮（并行）：版本指纹 + 定时预检 + 列迁移 + 分类 + 设置
  /* v7xx：定时预检的 4 处谓词统一走 scheduleSql()（唯一源）。
     原来是手写 `schedule_on <= datetime('now','+8 hours')`——而写入侧 normScheduleTime() 存的是
     "YYYY-MM-DDTHH:MM"（带 T），字符串比大小第 10 位 'T'(84) > ' '(32) ⇒【同一天内】的定时永远判不到点，
     要等到次日 0 点才生效（＝首页的定时上下架一直比 /api/products 晚一整天的元凶）。
     need_show / need_hide 的对称性：show 用 【已下架且 schedule_on 到点】、改成上线；
                                   hide 用 【已上线且 schedule_off 到点】、改成下架。
     两半各自都用自己那列（on 对 on、off 对 off），没有写反。 */
  const [version, pre, , catRes, setRes] = await Promise.all([
    computeVersion(env),
    env.DB.prepare(
      `SELECT
         EXISTS(SELECT 1 FROM products WHERE is_online = 0 AND schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= datetime('now', '+8 hours') AND deleted_at IS NULL) AS need_show,
         EXISTS(SELECT 1 FROM products WHERE is_online = 1 AND schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= datetime('now', '+8 hours') AND deleted_at IS NULL) AS need_hide`
    ).first().catch(() => null),
    (async () => { await ensureProductColumns(env); await ensureVariantColumns(env); })().catch(() => {}),
    env.DB.prepare('SELECT id, name, sort, parent_id, is_hidden FROM categories WHERE is_hidden = 0 AND deleted_at IS NULL ORDER BY sort ASC, id ASC').all().catch(() => ({ results: [] })),
    env.DB.prepare('SELECT key, value FROM settings').all().catch(() => ({ results: [] })),
  ]);

  if (clientV && clientV === version) {
    return json({ ok: true, unchanged: true, version }, 200, { 'Cache-Control': 'no-store' }, request);
  }

  // 第 2 轮：定时显示/隐藏（绝大多数请求是空操作，有需要才写库）
  try {
    if (pre && pre.need_show) {
      await env.DB.prepare(
        `UPDATE products SET is_online = 1, is_hidden = 0, updated_at = datetime('now')
         WHERE is_online = 0 AND schedule_on IS NOT NULL AND ${scheduleSql('schedule_on')} <= datetime('now', '+8 hours') AND deleted_at IS NULL` /* v440：定时上线不碰数据缓存中的资源 */
      ).run();
    }
    if (pre && pre.need_hide) {
      await env.DB.prepare(
        `UPDATE products SET is_online = 0, updated_at = datetime('now')
         WHERE is_online = 1 AND schedule_off IS NOT NULL AND ${scheduleSql('schedule_off')} <= datetime('now', '+8 hours') AND deleted_at IS NULL`
      ).run();
    }
  } catch (e) {}

  // 第 3 轮（并行）：总数 + 第一页资源
  const [countRes, prodRes] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE is_online = 1 AND is_hidden = 0 AND deleted_at IS NULL').first(),
    env.DB.prepare(
      'SELECT * FROM products WHERE is_online = 1 AND is_hidden = 0 AND deleted_at IS NULL ORDER BY sort ASC, id DESC LIMIT ? OFFSET ?'
    ).bind(HOME_PAGE_SIZE, 0).all(),
  ]);
  const total = countRes ? countRes.n : 0;
  const prodRows = prodRes.results || [];

  // 第 4 轮：类型（依赖资源 id 列表）
  const ids = prodRows.map((p) => p.id);
  let variantsByProduct = {};
  if (ids.length > 0) {
    const placeholders = ids.map(() => '?').join(',');
    const { results: vrows } = await env.DB.prepare(
      `SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY sort ASC, id ASC`
    ).bind(...ids).all();
    for (const v of vrows) {
      if (!variantsByProduct[v.product_id]) variantsByProduct[v.product_id] = [];
      if (v.is_hidden) continue;
      variantsByProduct[v.product_id].push(cleanVariantPublic(v));
    }
  }
  /* v692：首屏卡片的小图判据（thumb_ok 为 NULL 的行现场探一次并落库，稳态零 I/O）。
     探测必须在 cleanProduct 之前，否则首屏拿到的 thumb 恒为空、永远取原图。 */
  await ensureThumbOk(env, prodRows);
  const products = prodRows.map((p) => {
    const item = cleanProduct(p);
    item.variants = variantsByProduct[p.id] || [];
    return item;
  });

  const categories = catRes.results || [];
  const settings = {};
  for (const r of (setRes.results || [])) {
    if (PUBLIC_KEYS.indexOf(r.key) !== -1) settings[r.key] = r.key === 'announcements' ? publicAnnouncements(r.value) : r.value; /* #68：软删公告不下发公开端 */
  }

  // v317（用户 10-05 18:40）：首屏返回第一页分页元数据，前端按后端分页口径渲染
  const payload = {
    ok: true,
    version,
    products: {
      list: products,
      total,
      page: 1,
      page_size: HOME_PAGE_SIZE,
      total_pages: Math.ceil(total / HOME_PAGE_SIZE)
    },
    categories,
    settings
  };
  const res = json(payload, 200, { 'Cache-Control': 'public, max-age=' + CACHE_TTL, 'X-Home-Cache': 'miss' }, request);
  /* v631U：写边缘缓存（waitUntil，不拖慢响应）。只缓存成功构造的完整数据，
     【unchanged】那条在更上面就返回了，不会进这里。 */
  try { context.waitUntil(caches.default.put(cacheKeyFor(url), res.clone())); } catch (e) {}
  return res;
}
