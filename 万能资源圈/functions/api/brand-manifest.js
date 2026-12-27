/**
 * GET /api/brand-manifest —— 站点品牌清单（Web App Manifest，v7.12 三.5 品牌统一）
 *
 * 老板口径（v7.12 三.5）：品牌名称 / 图标全站统一 —— 后台改「店铺名 / Logo」后，
 * 浏览器标签页、PWA 安装名、分享卡片、图标都要跟着变，而不是各自写死「万能资源圈」。
 *
 * 数据源：settings 的 `shop_name` / `shop_logo`（与公开 /api/settings 同一份键），
 * 兜底：名字「万能资源圈」、图标 /api/brand-icon（圆形品牌图标；DB 异常或无值都按兜底走，绝不 500）。
 *
 * 缓存：这是要「改名后尽快可见」的东西，所以只给 60 秒 + must-revalidate，
 *       并清 public cache（settings 保存时 clearPublicCache 已带 /api/brand-manifest，
 *       见 _utils.clearPublicCache 的路径列表——本接口的键不带查询串，删除即命中）。
 *
 * 注意：index.html 里 <link rel="manifest"> 的指向由前端组改（本文件不碰 assets/html）。
 */
import { PUBLIC_SETTING_KEYS } from '../_utils.js';

const FALLBACK_NAME = '万能资源圈';
/* v7.13（老板 12-25）：全站图标统一走圆形品牌图标接口，不再读 assets/images 包内图片 */
const FALLBACK_ICON = '/api/brand-icon';
const DEFAULT_DESC = '汇聚软件工具、在线课程、电子书、游戏点卡、AI 工具等虚拟资源';
const THEME_COLOR = '#1976D2';

/* v7.13：包内不再携带 logo 图片，manifest 图标统一指向 /api/brand-icon（圆形品牌图标） */

export async function onRequestGet(context) {
  const { env } = context;
  let name = FALLBACK_NAME;
  let desc = DEFAULT_DESC;
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('shop_name','shop_slogan')").all();
    const map = {};
    for (const r of (results || [])) map[r.key] = r.value;
    if (map.shop_name && String(map.shop_name).trim()) name = String(map.shop_name).trim().slice(0, 20);
    if (map.shop_slogan && String(map.shop_slogan).trim()) desc = String(map.shop_slogan).trim().slice(0, 120);
    /* 只用 PUBLIC_SETTING_KEYS 里确认公开的键（防未来有人往 settings 里塞敏感键被这里读出来） */
    if (PUBLIC_SETTING_KEYS.indexOf('shop_name') === -1) name = FALLBACK_NAME;
  } catch (e) { /* DB 异常 → 全用兜底，绝不 500（manifest 挂掉会让浏览器报错并反复重试） */ }

  const manifest = {
    name: name,
    short_name: name,
    description: desc,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    /* v7.13：圆形品牌图标（自定义 logo 由 /api/brand-icon 自己解析并裁圆；旧值/空按默认）
       v7.22（A11Y-16）：原来两条都指 SVG、`sizes` 却一条写 `any` 一条写 `512x512` ——
       而那个 SVG 的 viewBox 只有 64×64，`512x512` 是假的（Chrome 装 PWA 时会觉得"给的尺寸不对"，
       降低安装成功率）。现在按图片【真实的格式】登记：
         · SVG 那条 `sizes` 写 `any`（矢量图本来就不该声明固定像素）；
         · 512 那条指向位图版 `/api/brand-icon?fmt=png`（512×512 PNG，见 brand-icon.js 的 `?fmt=png`）。 */
    icons: [
      { src: FALLBACK_ICON, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: FALLBACK_ICON + '?fmt=png', sizes: '512x512', type: 'image/png', purpose: 'any' }
    ],
  };

  const res = new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=60, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
  return res;
}

export async function onRequestHead(context) {
  const r = await onRequestGet(context);
  return new Response(null, { status: r.status, headers: r.headers });
}

/* v7.13：补 OPTIONS —— 本地真后端（dev/_local_backend）不跑 _middleware.js，
   没有它 OPTIONS 会 405；线上由中间件统一回 204 + Allow，这里保持一致。 */
export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { Allow: 'GET, HEAD, OPTIONS' } });
}
