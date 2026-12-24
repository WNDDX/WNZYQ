/**
 * GET /api/categories
 * 返回分类列表（公开接口，前台用），含两级分类结构，过滤隐藏分类
 * 带 5 分钟缓存
 */
import { ensureSoftDelete, json } from '../_utils.js';

export async function onRequestGet(context) {
  const { request, env } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  const cacheKey = new Request(new URL(request.url).toString()); /* v633：同上，键要与清除缓存一致 */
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
