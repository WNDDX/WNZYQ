/**
 * GET /api/settings
 * 公开接口：返回前台需要的平台设置（店名、logo、客服链接、公告、资源码绑定上限）
 * R92：改白名单过滤——只下发前台确实要用的键，未来新增敏感设置不会顺带泄露
 */
import { json, publicAnnouncements, fillSettingDefaults } from '../_utils.js';

/* v383：+ group_url（群聊跳转链接）+ contact_qr/group_qr/gzh_qr（三张二维码）——导航页三弹窗全量走设置值 */
/* v8xx（老板：三个按键的名字/副标题可改，公众号讯加链接）：+ contact_sub/group_title/group_sub/gzh_title/gzh_sub/gzh_url。
   公开键表在仓库里有两份（本文件、_utils.js 的 PUBLIC_SETTING_KEYS），两边必须同步加，
   否则会出现「/api/settings 有、/api/shop/home 没有」这种一半新一半旧的下发（规范 §17.16 #1）。
   v8xx-2（老板：弹窗里那颗跳转键上显示的字也要能改）：+ contact_btn/group_btn/gzh_btn。
   contact_btn 虽然不接受写入（客服那颗固定，见 admin/settings.js 的 LOCKED_KEYS），
   但**必须下发**——前台要拿它渲染【咨询客服】那颗键，不下发就只能在前端再抄一份写死文案。 */
const PUBLIC_KEYS = ['shop_name', 'shop_logo', 'contact_url', 'group_url', 'contact_qr', 'group_qr', 'gzh_qr', 'announcement', 'announcement_mode', 'announcements', 'resource_bind_limit', 'contact_sub', 'group_title', 'group_sub', 'gzh_title', 'gzh_sub', 'gzh_url', 'contact_btn', 'group_btn', 'gzh_btn'];

export async function onRequestGet(context) {
  const { env, request } = context;
  /* v633：边缘缓存 —— 用【时间分桶】而不是【固定键 + 主动清】。
     教训：先前做成固定键 /api/settings + 保存后 cache.delete()，实测删不掉
     （保存返回 ok、库里已是新值，公开接口却还是旧的，足足 65 秒才对），
     老板改完客服链接刷新看不到，会以为没保存。Cache API 的 delete 在这个环境不可靠，
     所以改成每 5 秒换一个键：桶号一变就是新键，天然【过期】，根本不需要清。
     代价：后台改完最多 5 秒前台才更新（刷新一下即可），换来的是 5 秒内所有访客共用一份，
     比原来【每个访客读一次 12 行 settings】省得多。 */
  const cache = caches.default;
  const origin = new URL(request.url).origin;
  const bucket = Math.floor(Date.now() / 5000);
  const cacheKey = new Request(new URL('/api/settings?b=' + bucket, origin).toString());
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e0) {}
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of results) {
    if (PUBLIC_KEYS.indexOf(r.key) !== -1) obj[r.key] = r.key === 'announcements' ? publicAnnouncements(r.value) : r.value; /* #68：软删公告不下发公开端 */
  }
  /* v8xx（缺键回落）：线上已初始化的库没有 contact_sub/group_title/.../group_btn/gzh_btn 这批新键
     （install.js 的 DEFAULT_SETTINGS 只在空表时插入，且对已初始化站点直接 403，不写迁移）。
     这里在【读取时】补齐出厂文案，前端永远拿得到确定的字符串，不会因为 undefined 把按钮渲染成空白。
     补的规则与默认值出处见 _utils.js 的 CONTACT_BUTTON_DEFAULTS / fillSettingDefaults。 */
  fillSettingDefaults(obj);
  const response = json({ ok: true, settings: obj });
  /* v633：max-age=0 → 浏览器每次回源；s-maxage=5 → 只让边缘缓存 5 秒。
     这样后台改完最坏等 5 秒（刷新一下就好），而不是本机也存 5 秒、变成 10 秒。 */
  try { response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=5'); } catch (e1) {}
  try { if (context.waitUntil) context.waitUntil(cache.put(cacheKey, response.clone())); } catch (e2) {}
  return response;
}
