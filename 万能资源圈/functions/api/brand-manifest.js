/**
 * GET /api/brand-manifest —— 站点品牌清单（Web App Manifest，v7.12 三.5 品牌统一）
 *
 * 老板口径（v7.12 三.5）：品牌名称 / 图标全站统一 —— 后台改「店铺名 / Logo」后，
 * 浏览器标签页、PWA 安装名、分享卡片、图标都要跟着变，而不是各自写死「万能资源圈」。
 *
 * 数据源：settings 的 `shop_name` / `shop_logo`（与公开 /api/settings 同一份键），
 * 兜底：名字「万能资源圈」、图标 /assets/images/logo.png（DB 异常或无值都按兜底走，绝不 500）。
 *
 * 缓存：这是要「改名后尽快可见」的东西，所以只给 60 秒 + must-revalidate，
 *       并清 public cache（settings 保存时 clearPublicCache 已带 /api/brand-manifest，
 *       见 _utils.clearPublicCache 的路径列表——本接口的键不带查询串，删除即命中）。
 *
 * 注意：index.html 里 <link rel="manifest"> 的指向由前端组改（本文件不碰 assets/html）。
 */
import { PUBLIC_SETTING_KEYS } from '../_utils.js';

const FALLBACK_NAME = '万能资源圈';
const FALLBACK_ICON = '/assets/images/logo.png';
const DEFAULT_DESC = '汇聚软件工具、在线课程、电子书、游戏点卡、AI 工具等虚拟资源';
const THEME_COLOR = '#1976D2';

/** 按扩展名推断 MIME（推断不出按 png） */
function iconTypeOf(url) {  const s = String(url || '').split('?')[0].toLowerCase();
  if (/\.svg$/.test(s)) return 'image/svg+xml';
  if (/\.webp$/.test(s)) return 'image/webp';
  if (/\.jpe?g$/.test(s)) return 'image/jpeg';
  if (/\.ico$/.test(s)) return 'image/x-icon';
  return 'image/png';
}

function iconSizeOf(url) {
  const s = String(url || '').split('?')[0].toLowerCase();
  if (/\.svg$/.test(s)) return 'any';
  return '512x512';
}

/** v7.12（线上旧数据实测）：settings 里历史存过不带前导斜杠的 `assets/images/logo.png`。
    manifest 里的 src 是相对 /api/ 解析的（→ /api/assets/... 404），所以这里统一补成站点根路径；
    http(s)/data 外链保持原样。 */
function normLogo(u) {
  const s = String(u == null ? '' : u).trim().slice(0, 500);
  if (!s) return '';
  if (/^(?:https?:)?\/\//i.test(s) || /^data:/i.test(s) || s.charAt(0) === '/') return s;
  return '/' + s;
}

export async function onRequestGet(context) {
  const { env } = context;
  let name = FALLBACK_NAME;
  let logo = FALLBACK_ICON;
  let desc = DEFAULT_DESC;
  try {
    const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('shop_name','shop_logo','shop_slogan')").all();
    const map = {};
    for (const r of (results || [])) map[r.key] = r.value;
    if (map.shop_name && String(map.shop_name).trim()) name = String(map.shop_name).trim().slice(0, 20);
    if (map.shop_logo && String(map.shop_logo).trim()) logo = normLogo(map.shop_logo) || FALLBACK_ICON;
    if (map.shop_slogan && String(map.shop_slogan).trim()) desc = String(map.shop_slogan).trim().slice(0, 120);
    /* 只用 PUBLIC_SETTING_KEYS 里确认公开的键（防未来有人往 settings 里塞敏感键被这里读出来） */
    if (PUBLIC_SETTING_KEYS.indexOf('shop_name') === -1) name = FALLBACK_NAME;
  } catch (e) { /* DB 异常 → 全用兜底，绝不 500（manifest 挂掉会让浏览器报错并反复重试） */ }

  const icons = [];
  /* 默认图标（站点自带，始终可用） */
  icons.push({ src: FALLBACK_ICON, sizes: '512x512', type: 'image/png', purpose: 'any' });
  icons.push({ src: FALLBACK_ICON, sizes: '192x192', type: 'image/png', purpose: 'any' });
  /* 自定义 logo（与默认不同才追加，避免重复项） */
  if (logo && logo !== FALLBACK_ICON) {
    icons.push({ src: logo, sizes: iconSizeOf(logo), type: iconTypeOf(logo), purpose: 'any' });
  }

  const manifest = {
    name: name,
    short_name: name,
    description: desc,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: icons,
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
