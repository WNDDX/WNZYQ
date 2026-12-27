/**
 * GET /api/categories
 * 返回分类列表（公开接口，前台用），含两级分类结构，过滤隐藏分类
 * 带 5 分钟缓存
 */
import { ensureSoftDelete, json } from '../_utils.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  /* v7.22（S-18）：缓存键只保留【真正影响结果】的查询参数（白名单）——
     原来键 = 完整 URL（request.url），于是 `?x=随机数` 每次都生成新键并 cache.put，
     既能拿脚本刷满边缘缓存，也让 clearPublicCache 删的裸键 '/api/categories' 永远对不上。
     本接口结果只取决于分类数据本身（无任何查询参数会改变结果）→ 白名单为空，键固定为 origin+pathname。 */
  const _cu = new URL(request.url);
  const normUrl = new URL(_cu.origin + _cu.pathname);
  const CAT_KEEP = []; /* 无查询参数影响结果；如日后新增（如 ?parent=1）须同步加这里 + clearPublicCache 的键 */
  CAT_KEEP.forEach(function (k) { if (_cu.searchParams.has(k)) normUrl.searchParams.set(k, _cu.searchParams.get(k)); });
  const cacheKey = new Request(normUrl.toString()); /* v633：键要与清除缓存一致 */
  const cache = caches.default;

  const cached = await cache.match(cacheKey);
  if (cached) return new Response(cached.body, cached);

  const { results } = await env.DB.prepare(
    'SELECT id, name, sort, parent_id, is_hidden FROM categories WHERE is_hidden = 0 AND deleted_at IS NULL ORDER BY sort ASC, id ASC' /* v440：软删分类前台不可见 */
  ).all();

  const response = new Response(JSON.stringify({ ok: true, list: results }), {
    /* v633：300 秒 → 60 秒。后台刚加/改的分类，访客最多 1 分钟就能看到；
       分类本身变动极少，1 分钟缓存的省额度效果与 5 分钟几乎没差别。 */
    /* v7.12（B-09）：自建 Response 也要带防嗅探头（原来只有 json() 出来的接口有）+ 显式 charset */
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' },
  });
  context.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}
