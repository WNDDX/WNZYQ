/**
 * GET/HEAD /favicon.ico —— 浏览器自动请求的站点图标（v7.13）
 *
 * 包内 favicon.ico 已被移出（老板：一切图片走上传/接口，不随包携带）。
 * 旧链接 /favicon.ico、浏览器默认请求统一复用 /api/brand-icon 的圆形品牌图标
 * （返回 image/svg+xml，现代浏览器均支持 SVG favicon）。
 *
 * 说明：Cloudflare Pages Functions 支持带点文件名路由（functions/favicon.ico.js → /favicon.ico）。
 * 若静态目录里仍存在同名 favicon.ico，静态资源优先于 Functions；主理人收尾删除静态文件后本路由生效。
 */
export { onRequestGet, onRequestHead } from './api/brand-icon.js';
