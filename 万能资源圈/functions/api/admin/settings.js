/**
 * GET  /api/admin/settings   → 获取全部平台设置（需登录）
 * PUT  /api/admin/settings   → 批量更新平台设置（需登录）
 * body (PUT): { shop_name, shop_logo, contact_url, ... }
 */
import { json, requireAuth, requirePerm, ensureAdminUsers, readJSON, sweepDroppedKeys, fillSettingDefaults } from '../../_utils.js';
import { parsePerms, can } from '../../_perms.js';
import { checkBindLimit, checkHttpUrl, charLength } from '../../_validate.js';

// 允许设置的 key 白名单
/* v383：新增 group_url（交流群聊跳转链接）+ contact_qr/group_qr/gzh_qr（三张二维码图片），链接/图片全部后台可改 */
/* v8xx（老板：三个按键的名称/副标题都能改，公众号讯再加一条链接）：
   + contact_sub（咨询客服副标题）、group_title/group_sub（交流群聊名称/副标题）、
     gzh_title/gzh_sub（公众号讯名称/副标题）、gzh_url（公众号讯链接，此前没有这个能力）。
   ⚠ 咨询客服的**名称**是老板明确锁死的，所以这里**没有** contact_title —— 而且它不在白名单里
     就意味着"提交了会被静默丢弃、还返回 ok:true"（假成功），下面 onRequestPut 里专门拦成 400。
   v8xx-2（老板：弹窗里那颗跳转键上显示的字也要能改）：
   + group_btn / gzh_btn（群聊 / 公众号讯的按键文字）。contact_btn 同样不在白名单，见 LOCKED_KEYS。 */
/* v816（A1）：contact_btn 解锁——弹窗里那颗跳转键的文字，后台可改、可保存、留空回落出厂「咨询客服」
   （与 group_btn/gzh_btn 同一条口径 __btnText 的 v || def）。此前它在 LOCKED_KEYS 里、提交会 400。 */
const ALLOWED_KEYS = ['shop_name', 'shop_logo', 'contact_url', 'group_url', 'contact_qr', 'group_qr', 'gzh_qr', 'announcement', 'announcement_mode', 'announcements', 'resource_bind_limit', 'sub_freeze', 'contact_sub', 'group_title', 'group_sub', 'gzh_title', 'gzh_sub', 'gzh_url', 'group_btn', 'gzh_btn', 'contact_btn'] /* R54：r2_public_base 已废弃删除（图片走 /img/ 路由，无需直连地址） */

/* v8xx：老板锁死的键 —— 出现在请求体里就**显式 400**，不许静默丢弃。
   现状是「不在 ALLOWED_KEYS 就跳过、照样 ok:true」，于是任何人（或将来某个前端）
   提交 contact_title 都得到"保存成功"，刷新却一个字没变 —— 这是最难查的一类假成功：
   用户会反复重试、以为是缓存问题，运维翻遍日志也看不到异常。
   v8xx-2：contact_btn 并列进锁死表 —— 【咨询客服】这四个字在导航页/资源页/管理页都用，
   改了访客认不出是客服（老板原话）。它的出厂值在 _utils.js 的 CONTACT_BUTTON_DEFAULTS，
   读取时照常下发，只是**不接受写入**。 */
/* v816（A1）：contact_btn 已从锁死表移除（改由 ALLOWED_KEYS 放行）。只剩 contact_title 锁死。 */
const LOCKED_KEYS = {
  contact_title: { name: '咨询客服', msg: '操作受限' },
};

/* v8xx：三键文案的长度上限。依据是导航页按钮的实际宽度，不是拍脑袋：
   · 名称（group_title/gzh_title）：手机 390px 下四键一行，每键可用宽度约 80~84px，
     16px 字约 5 个汉字一行，允许折两行 → 上限取 12 字（再长就会顶破按钮、压住图标）；
     电脑 1280px 下更宽松，12 字是两端都不难看的保守值。现网出厂文案是 4 字（交流群聊/公众号讯）。
   · 副标题（contact_sub/group_sub/gzh_sub）：手机 12px、电脑 14px，且是按钮下/弹窗里的说明行，
     比名称多留一点余量 → 20 字。现网最长出厂副标题「长按图片识别，添加人工客服」是 13 字。
   · 按键文字（group_btn/gzh_btn，v8xx-2）：是弹窗里那颗跳转键的标签，键本身宽度有限且居中，
     比名称更短 → 8 字（现网出厂是 4 字：加入群聊 / 关注公众号）。
   超长一律 400（不截断）：截断后静默存一半，老板看到的是"我明明打了字，怎么少了一半"。 */
const TITLE_MAX = 12;
const SUB_MAX = 20;
const BTN_MAX = 8;
const TEXT_LIMIT = { group_title: TITLE_MAX, gzh_title: TITLE_MAX, contact_sub: SUB_MAX, group_sub: SUB_MAX, gzh_sub: SUB_MAX, group_btn: BTN_MAX, gzh_btn: BTN_MAX, contact_btn: BTN_MAX };
/* 超长报错时怎么称呼这个键——写在一张表里，别在判断里堆三元表达式 */
const TEXT_LABEL = { group_title: '名称', gzh_title: '名称', group_btn: '按键文字', gzh_btn: '按键文字', contact_btn: '按键文字' };

export async function onRequestGet(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;

  /* v448 修复越权：原来这里只有 requireAuth —— 任何【已登录】的子账号（包括 perms={} 的零权限号）
     都能读到平台运营配置（客服链接/群链接/二维码键/公告/绑定上限等）。写操作却要 settings.write，
     读写权限不对称。改为与写操作对齐：超级管理员放行；子账号需持公告或批量导入相关权限才可读
     （公告编辑、批量导入都要读这份设置，不能一刀切 403）。 */
  {
    const { can, parsePerms } = await import('../../_perms.js');
    const perms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    const allowed = auth.role === 'super'
      || can('settings.write', auth.role, perms)
      || can('ann.view', auth.role, perms) || can('ann.edit', auth.role, perms) || can('ann.add', auth.role, perms)
      || can('batch.import', auth.role, perms);
    if (!allowed) return json({ ok: false, msg: '该功能未开放' }, 403);
  }

  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of results) {
    /* v7.41（LG-02）：err_day_<YYYYMMDD> 是 /api/error 的全站日增计数内部键（settings 表里存放），
       不是业务设置项 —— 不下发给后台设置面板（否则会混进"设置"对象里被误当可保存项回写）。 */
    if (/^err_day_/.test(String(r.key || ''))) continue;
    obj[r.key] = r.value;
  }
  /* v8xx：跟公开接口用同一份兜底（_utils.fillSettingDefaults，唯一源）。
     为什么后台读也要补：这里回填的是【输入框】，老板看到什么就会存什么。
       · 老库根本没有这批新键（v8xx 的 6 个文案键 + v8xx-2 的 3 个按键文字键）→ 不补的话输入框是空的，老板那一行什么都没动就点【保存】，
         会把空串写进库，而空串现在 = 主动清空 → 前台三键当场消失（"我啥也没改怎么就没了"）。
       · 补上之后输入框显示的就是【此刻前台生效的出厂值】，存回去也是这个值，所见即所得。
       · 老板真清空过的键（库里就是空串）不受影响：fillSettingDefaults 只补"键不存在"，空串原样返回，
         所以输入框仍是空的 —— 两种状态在后台也能一眼分清。 */
  fillSettingDefaults(obj);
  /* v7.10（CAP-02）：公告并发保护版本号 —— settings 表 key=announcements_ver，没有则 ''。
     从 settings 对象里摘掉原始 key，避免污染既有 settings 形状；单独用 ann_version 下发。 */
  const annVersion = obj.announcements_ver != null ? String(obj.announcements_ver) : '';
  delete obj.announcements_ver;
  return json({ ok: true, settings: obj, ann_version: annVersion });
}

export async function onRequestPut(context) {
  const { env, request } = context;
  await ensureAdminUsers(env); /* v440 修复：移到解构后 */
  /* #116：平台设置仅超级管理员；但子账号有公告权限时可保存公告相关键（功能锁落地） */
  const b = await readJSON(request);
  const bodyKeys = Object.keys(b || {});
  /* v8xx（老板：咨询客服名称锁死）：命中锁死的键就显式 400，且必须在任何写库动作之前。
     文案照老板原话「名字不能改，副标题可以改」——告诉用户**该改哪一栏**，
     而不是笼统的「参数不合法」（那样他只会再试一次）。 */
  for (const lk of Object.keys(LOCKED_KEYS)) {
    if (bodyKeys.indexOf(lk) !== -1) {
      return json({ ok: false, msg: LOCKED_KEYS[lk].msg, key: lk }, 400);
    }
  }
  /* v7xx（权限审计 H3-A）：`announcements` 归一化成 JSON 字符串再往下走。
     前端历来传的是 JSON 字符串，但只要有调用方直接传数组，`String(array)` 会变成 "[object Object]"：
       · 上面 v666 的 diff 段解析失败 → 当成"所有真实公告都被删了" → 误判需要 ann.del；
       · 下面 annScope 范围合并段解析失败 → 当成"范围内的公告全被删了" → **真的把数据删掉**。
     两种都是误伤，先在入口统一形态。
     另外：非空但解析不出来的串一律 400 —— 放它进去的后果是把 settings.announcements 写成
     一段坏 JSON，前台公告面板直接打不开（比删数据更难查）。空串是合法的（= 清空）。 */
  if (b && Array.isArray(b.announcements)) {
    try { b.announcements = JSON.stringify(b.announcements); } catch (e) { b.announcements = '[]'; }
  }
  if (b && typeof b.announcements === 'string' && b.announcements.trim() !== '') {
    let _okAnn = false;
    try { _okAnn = Array.isArray(JSON.parse(b.announcements)); } catch (eA) { _okAnn = false; }
    if (!_okAnn) return json({ ok: false, msg: '数据失效' }, 400);
  }
  /* v675（老板：【公告设置/公告显示方式/绑定上限 下级可以自己设置自己的】）：
     整份设置不再一律要 settings.write，改成**按提交的字段分流**——
       店铺名/Logo/客服码/群码/公众号码/页面风格 → settings.write（超级管理员独占，不变）
       announcement_mode（公告弹出频率）        → settings.mode（全局，无范围锁）
       resource_bind_limit（全局绑定上限默认值）  → settings.bindlimit（全局，无范围锁）
       公告内容 announcement/announcements      → 先过 ann.edit（后面还有 v666 的 diff 细判 del/hide/add/edit）
     混合提交：缺任何一个都 403，且**点名缺哪项**（不用笼统的【该功能未开放】）。 */
  {
    const WRITE_KEYS = ['shop_name', 'shop_logo', 'logo', 'style', 'theme', 'ann_anchor', 'shop_slogan', 'resource_bind_limit']; /* v676：绑定上限全局默认值后台**没有入口**，归 settings.write 兜底，不再单设权限项。
       ⚠ v7xx（权限审计 H4 反向）：`sub_freeze` 已从这里**摘掉**——它是【应急冻结】总闸，
         放进来等于「持有 settings.write 的子账号可以自己解冻全站」，止血开关反被被止血的人打开。
         现在只允许超级管理员通过下面的显式判断改它。 */
    /* v8xx：三键的名称/副标题/公众号讯链接与「客服与二维码」是同一件事（设置信息面板里同一屏），
       所以跟着 contact_url 一起走 settings.contact。**必须加进来**：不加的话，一个只提交
       group_title 的请求 hasWrite/hasContact 全 false → 落到下面 `__need.push('settings.write')`
       的兜底分支 → 持 settings.contact 的子账号改不了自己那一栏，而超管改得了，两边行为不一致。 */
    const CONTACT_KEYS = ['contact_url', 'contact_qr', 'group_url', 'group_qr', 'gzh_qr',
      'contact_sub', 'group_title', 'group_sub', 'gzh_title', 'gzh_sub', 'gzh_url'];
    const hasWrite = bodyKeys.some((k) => WRITE_KEYS.indexOf(k) !== -1);
    const hasContact = bodyKeys.some((k) => CONTACT_KEYS.indexOf(k) !== -1); /* v676：客服/群/三张码 → settings.contact */
    const hasMode = bodyKeys.indexOf('announcement_mode') !== -1;
    /* v676：resource_bind_limit 已并入 WRITE_KEYS，不再单独判权 */
    const hasAnn = bodyKeys.some((k) => k === 'announcement' || k === 'announcements'); /* v675：公告**内容**才要 ann.edit；announcement_mode 只归 settings.mode，别混 */
    const __LBL = { 'settings.write': '店铺信息与风格', 'settings.contact': '客服与码图', 'settings.mode': '公告显示方式', 'settings.bindlimit': '设备绑定上限', 'ann.edit': '编辑公告' }; /* v712 QA（A-13）：settings.write 的权限名与前端（admin-shell perms 表 / admin-media TIP_DENY）统一叫【店铺信息与风格】，原来写【平台设置】导致同一次保存界面提示与接口 403 文案名字不一致 */
    const __need = [];
    if (hasWrite) __need.push('settings.write');
    if (hasContact) __need.push('settings.contact');
    if (hasMode) __need.push('settings.mode');

    if (hasAnn) __need.push('ann.edit');
    if (!__need.length) __need.push('settings.write'); /* 空提交/未知字段：按最严的来 */
    let __auth = null;
    for (const __act of __need) {
      const __r = await requirePerm(env, request, __act);
      if (__r instanceof Response) {
        /* v7.12（B-11）：未登录是 401，不是「缺少权限」403。
           原来把 requireAuth 返回的 401 Response 吞掉改写成 403，用户会话过期后看到的是
           "缺少【平台设置】权限，请联系管理员开通"，会跑去找管理员开权限。 */
        if (__r.status === 401) return __r;
        return json({ ok: false, msg: '操作受限', need: __act }, 403);
      }
      __auth = __r;
    }
    var auth = __auth;
  }
  if (auth instanceof Response) return auth;

  /* v7xx（权限审计 H4 反向：冻结总闸不得被子账号自己打开）：
     sub_freeze 已从 WRITE_KEYS 摘出，这里再显式拦一道——哪怕以后有人把它加回去，
     也仍然只有超级管理员能改。子账号发 sub_freeze → 直接 403（不写库、不留半截状态）。 */
  if (auth.role !== 'super' && bodyKeys.indexOf('sub_freeze') !== -1) {
    return json({ ok: false, msg: '该功能未开放' }, 403);
  }

  /* ===== v7.12（B-06 + L-05）：设置项写入侧 schema =====
     第一轮审计 B-06：`announcement_mode:12345` / `resource_bind_limit:"abc"` / `0` 全部 200 落库（假成功），
     后台公告下拉 selectedIndex=-1（空白）并把空串"传染"回库（L-05）。
     现在：非法值一律 400 并点名 key；合法值做 trim/归一（存字符串，与 settings 表 value TEXT 一致）。
     L-05 双保险：读取侧由 `_utils.fillSettingDefaults` 兜底（公开/后台/shop-home 三处共用）。 */
  if (b && typeof b === 'object') {
    /* ① announcement_mode 白名单（合法值：always / daily / session / off） */
    if (Object.prototype.hasOwnProperty.call(b, 'announcement_mode')) {
      const m = String(b.announcement_mode == null ? '' : b.announcement_mode).trim();
      if (['always', 'daily', 'session', 'off'].indexOf(m) === -1) {
        return json({
          ok: false,
          msg: '数据失效',
          key: 'announcement_mode',
        }, 400);
      }
      b.announcement_mode = m;
    }
    /* ② resource_bind_limit 整数 1~100（原来 1e18 / "abc" / 0 都能落库） */
    if (Object.prototype.hasOwnProperty.call(b, 'resource_bind_limit')) {
      const r = checkBindLimit(b.resource_bind_limit, '设备绑定上限');
      if (!r.ok) return json({ ok: false, msg: r.msg, key: 'resource_bind_limit' }, 400);
      b.resource_bind_limit = String(r.value);
    }
    /* ③ shop_name：trim 后 1~20 字（按字符数）。纯空白/空串 → **回落默认品牌名「万能资源圈」**
       （老板 v7.12 三.5：品牌名称全站统一，店铺名不允许是空的 —— 空名会让全站 title/分享卡片没名字；
       写默认值而不是 400，是因为老库/后台没有这个输入框时提交空串不能让整份设置保存失败）。 */
    if (Object.prototype.hasOwnProperty.call(b, 'shop_name')) {
      let v = String(b.shop_name == null ? '' : b.shop_name).trim();
      if (!v) v = '万能资源圈';
      const n = charLength(v);
      if (n > 20) {
        return json({ ok: false, msg: '超出限制', key: 'shop_name' }, 400);
      }
      b.shop_name = v;
    }
    /* ④ shop_logo：只允许空、站内路径（/assets/、/uploads/、/img/ 等以 / 开头）或 http(s) 外链；
       长度 ≤ 500；`javascript:` / `data:` 等一律拒（前台会把它放进 <img src> / 链接）。 */
    if (Object.prototype.hasOwnProperty.call(b, 'shop_logo')) {
      const v = String(b.shop_logo == null ? '' : b.shop_logo).trim();
      if (v) {
        if (v.length > 500) return json({ ok: false, msg: '超出限制', key: 'shop_logo' }, 400);
        if (/^javascript:/i.test(v) || /^data:/i.test(v) || /^vbscript:/i.test(v)) {
          return json({ ok: false, msg: '数据失效', key: 'shop_logo' }, 400);
        }
        const isLocal = v.charAt(0) === '/' && v.charAt(1) !== '/';
        const isHttp = /^https?:\/\//i.test(v);
        if (!isLocal && !isHttp) {
          return json({ ok: false, msg: '数据失效', key: 'shop_logo' }, 400);
        }
        if (isHttp) {
          const chk = checkHttpUrl(v);
          if (!chk.ok) return json({ ok: false, msg: chk.msg, key: 'shop_logo' }, 400);
        }
        if (/[\s"'<>]/.test(v)) return json({ ok: false, msg: '数据失效', key: 'shop_logo' }, 400);
      }
      b.shop_logo = v;
    }
    /* ⑤ 三张二维码图（contact_qr / group_qr / gzh_qr）：按现有口径（上传地址或任意 https 外链）**不收紧协议**，
       只做最基本的兜底：拒 javascript:/data: 脚本协议 + 长度限制 + 不含引号/尖括号。
       为什么不动协议白名单：历史上这三张图允许填外链图床地址，收紧会破坏已经在用的配置。 */
    for (const k of ['contact_qr', 'group_qr', 'gzh_qr']) {
      if (Object.prototype.hasOwnProperty.call(b, k) && typeof b[k] === 'string') {
        const v = b[k].trim();
        if (v) {
          if (v.length > 1000) return json({ ok: false, msg: '超出限制', key: k }, 400);
          if (/^\s*javascript:/i.test(v) || /^\s*data:text\/html/i.test(v)) {
            return json({ ok: false, msg: '数据失效', key: k }, 400);
          }
          if (/["'<>]/.test(v)) return json({ ok: false, msg: '数据失效', key: k }, 400);
        }
        b[k] = v;
      }
    }
  }

  /* v666（老板：公告删除/隐藏要单独授权）：公告没有独立接口，整份数组一次 PUT，
     光看请求分不清这次是"改文字"还是"删了一条"还是"只是点了隐藏"——所以这里对
     【库里现在的公告】和【这次提交的公告】做一次 diff，按动作分别要权限：
       提交里没有的真实 id → 删除 → ann.del
       hidden 变化         → 显示/隐藏 → ann.hide
       库里没有的真实 id   → 新增 → ann.add
       其它（标题/正文/排序/等级）变化 → 编辑 → ann.edit
     ⚠ 必须在下面 annScope 范围过滤**之前**算，否则范围外的公告会被误判成"这条被删了"。
     ⚠ 缺权限时**整体拒绝**（不做部分保存），避免"删成功了改没成功"的中间态。
     ⚠ 只认真实数字 id（>0）：前端会塞一条合成的默认公告（id='def'/0），它不是"新增"，按编辑处理。 */
  if (auth.role !== 'super' && b && ('announcements' in b)) {
    const _perms = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
    const _cur = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('announcements').first();
    let _curArr = []; try { _curArr = JSON.parse((_cur && _cur.value) || '[]') || []; } catch (e) { _curArr = []; }
    let _inArr = []; try { _inArr = JSON.parse(String(b.announcements || '[]')) || []; } catch (e) { _inArr = []; }
    if (!Array.isArray(_curArr)) _curArr = [];
    if (!Array.isArray(_inArr)) _inArr = [];
    const _realId = (id) => /^\d+$/.test(String(id)) && Number(id) > 0;
    const _curMap = new Map(_curArr.map((x) => [String(x && x.id), x]));
    const _inMap = new Map(_inArr.map((x) => [String(x && x.id), x]));
    const _sig = (o) => JSON.stringify([o && o.title, o && o.content, o && o.sort, o && o.level, o && o.isDefault]);
    const _need = new Set();
    _inMap.forEach((v, id) => {
      const old = _curMap.get(id);
      if (!old) { if (_realId(id)) _need.add('ann.add'); else _need.add('ann.edit'); return; }
      if (Number(!!old.hidden) !== Number(!!v.hidden)) _need.add('ann.hide');
      if (_sig(old) !== _sig(v)) _need.add('ann.edit');
    });
    _curMap.forEach((v, id) => { if (!_inMap.has(id) && _realId(id)) _need.add('ann.del'); });
    /* 顺序固定，报错文案才稳定可预期 */
    const _LABEL = { 'ann.del': '删除公告', 'ann.hide': '显示与隐藏', 'ann.add': '发布公告', 'ann.edit': '编辑公告' };
    for (const _act of ['ann.del', 'ann.hide', 'ann.add', 'ann.edit']) {
      if (_need.has(_act) && !can(_act, auth.role, _perms)) {
        return json({ ok: false, msg: '操作受限', need: _act }, 403);
      }
    }
  }

  /* v546：跳转链接只收 http(s)。前端已拦一道，这里再拦一道——
     实测【abc】【javascript:alert(1)】都能直接写进库，前台客服键拿这个值 window.open，等于把坏链接发给客户。
     v8xx：gzh_url（公众号讯链接）是同一类东西，一并纳入；空串放行（空 = 该键不显示，合法状态）。
     v7.12（B-06）：原来只校验 `^https?://` 前缀，`https://a.com/" onmouseover="alert(1)` 能落库。
     改走 `_validate.checkHttpUrl`：必须是能用 new URL() 解析的完整网址，且不含引号/尖括号/空白。 */
  for (const k of ['contact_url', 'group_url', 'gzh_url']) {
    if (b && typeof b[k] === 'string') {
      const chk = checkHttpUrl(b[k]);
      if (!chk.ok) return json({ ok: false, msg: chk.msg, key: k }, 400);
      b[k] = chk.value;
    }
  }

  /* v8xx：三键文案的入参收口（只处理请求里真带了的键，没带的不动库）。
       · 首尾空白一律 trim —— 前端多打一个空格，按钮上就多一个空档，肉眼以为是排版坏了；
       · 超长 400，不截断（截断=静默改用户输入，比报错更难查）；
       · 空串**放行**：空是合法状态，且 v8xx 起服务端**不再**把空串回落成出厂文案——
         空串 = 老板主动留空，读取时原样下发，前台据此不显示（名称空 → 整键可收、副标题空 → 那行收掉）。
         只有【键不存在】（老库没这批新键）才由 _utils.fillSettingDefaults() 兜底出厂值。 */
  for (const k of Object.keys(TEXT_LIMIT)) {
    if (b && typeof b[k] === 'string') {
      const v = b[k].trim();
      /* 用 Array.from 按「字符」数，不按 UTF-16 码元数：一个 emoji 在 length 里算 2，
         按 length 卡会让老板"打 6 个表情就超长"这种莫名其妙的报错。 */
      const n = Array.from(v).length;
      if (n > TEXT_LIMIT[k]) {
        const what = TEXT_LABEL[k] || '副标题';
        return json({ ok: false, msg: '超出限制', key: k }, 400);
      }
      b[k] = v;
    }
  }

  /* v354：保存前记下旧值——保存完成后把"旧有新无"的上传文件自动追删（后端核对全库引用，绝不误删） */
  let __oldSettings = '';
  try { const { results } = await env.DB.prepare('SELECT value FROM settings').all(); for (const r of (results || [])) __oldSettings += (r.value || '') + '\n'; } catch (e) {}

  /* ===== v7.41（ADV-07）：公告范围锁「整包拒绝」预检（必须放在下面范围合并之前）=====
     背景（报告 ADV-07 / 规范 §37.5）：annScope 只有 1 条的子账号，同一包里既改范围内又改范围外 →
     下面的合并逻辑把范围外那条「原样保留」= 静默丢弃，却仍回 200「保存成功」；
     而只改范围外时（因数组里少了别的公告）是 403 操作受限 → 同一越权意图两种响应。
     口径：请求包里**任一**变更落在 annScope 之外（改/删/隐/恢复范围外条目，或新增一个范围外的新 id）→ **整包 403**，
     响应与「只改范围外」一致（msg 操作受限 / need:ann.del）；范围内正常保存仍是 200。
     「变更」判定：对范围外条目做规范化签名（键排序，值字符串化）比对 —— 前端整包回传时未改动的条目签名必然相等，
     只有真被改过（含 hidden / deleted / sort 等任一字段）才算越权。合成默认公告（id 非数字如 'def'，原本就不在库里）
     不算新增，维持旧口径（合并不收、不据此 403，避免 UI 在无默认公告时误拦范围内保存）。 */
  if (auth.role !== 'super' && b && ('announcements' in b)) {
    let _scopeDenied = false;
    try {
      const _sp = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
      if (Array.isArray(_sp.annScope)) {
        const _allowed = new Set(_sp.annScope.map(String));
        const _curRow = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('announcements').first();
        let _curArr = []; try { _curArr = JSON.parse((_curRow && _curRow.value) || '[]') || []; } catch (eS0) { _curArr = []; }
        if (!Array.isArray(_curArr)) _curArr = [];
        let _inArr = []; try { _inArr = JSON.parse(String(b.announcements || '[]')) || []; } catch (eS1) { _inArr = []; }
        if (!Array.isArray(_inArr)) _inArr = [];
        const _inMap = new Map(_inArr.map((x) => [String(x && x.id), x]));
        const _curMap = new Map(_curArr.map((x) => [String(x && x.id), x]));
        const _sig = (o) => {
          if (!o || typeof o !== 'object') return String(o);
          const ks = Object.keys(o).filter((k) => o[k] !== undefined).sort();
          return JSON.stringify(ks.map((k) => [k, o[k] == null ? null : String(o[k])]));
        };
        _curArr.forEach((a) => {
          const id = String(a && a.id);
          if (_allowed.has(id)) return; /* 范围内：改/删都允许（粗细由上面 ann.* diff 锁与合并逻辑管） */
          if (!_inMap.has(id)) { _scopeDenied = true; return; } /* 想删范围外的 */
          if (_sig(_inMap.get(id)) !== _sig(a)) _scopeDenied = true; /* 想改范围外的 */
        });
        _inMap.forEach((v, id) => {
          if (_curMap.has(id)) return;
          if (/^\d+$/.test(id) && Number(id) > 0) _scopeDenied = true; /* 新增：新 id 结构上不可能落在授权范围里 */
        });
      }
    } catch (eScope) { _scopeDenied = false; }
    if (_scopeDenied) return json({ ok: false, msg: '操作受限', need: 'ann.del' }, 403);
  }

  /* v454：公告范围锁——子账号只能在授权的公告 id 上改/删，范围外的公告原样保留（老板：可以只让他改某一个公告）
     v7xx（权限审计 H3-A：公告范围锁可绕过）：
       原条件 `if (onlyAnn && ...)` —— onlyAnn = 「body 里恰好只有 3 个公告键」。
       于是攻击者只要混一个无害字段进请求体（`contact_url` 填库里的原值、`announcement_mode` 原值、
       `ann_anchor` 都行），onlyAnn 立刻变 false → **整段范围合并被跳过** → 下面第 156 行的
       ALLOWED_KEYS 循环把原始数组原样写库 → 全站公告（含别人的）随便改。
       修法：去掉 onlyAnn —— 合并逻辑本身只依赖 announcements 与 annScope，与"还带了什么别的键"无关，
       所以只要这次请求带了 announcements 就必须过范围过滤，去掉条件不会误伤任何正常保存。 */
  if (auth.role !== 'super' && b && ('announcements' in b)) {
    try {
      const perms = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
      const scope = perms.annScope;
      if (Array.isArray(scope)) {
        const allowed = new Set(scope.map(String));
        const cur = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('announcements').first();
        let curArr = []; try { curArr = JSON.parse((cur && cur.value) || '[]') || []; } catch (e) { curArr = []; }
        /* v7xx：空串 / 未传 = 空数组（"清空公告"也要过范围锁——否则 annScope 只填 '1' 的账号
           发 `announcements:''` 就能把全站公告一次清空，等于范围锁不存在）。
           解析失败（理论上进不来，入口已 400）时**一个字都不动**，绝不当成"全删"。 */
        let inArr = null;
        const _rawIn = (b.announcements == null || String(b.announcements).trim() === '') ? '[]' : String(b.announcements);
        try { inArr = JSON.parse(_rawIn); } catch (eI) { inArr = null; }
        if (Array.isArray(inArr)) {
          const inMap = new Map(inArr.map(x => [String(x && x.id), x]));
          const merged = (Array.isArray(curArr) ? curArr : []).map(a => {
            const id = String(a && a.id);
            if (!allowed.has(id)) return a;                 /* 不在范围内：一个字都不许动 */
            return inMap.has(id) ? inMap.get(id) : null;    /* 在范围内：可改，也可删（提交里没有=删） */
          }).filter(Boolean);
          inArr.forEach(x => {
            const id = String(x && x.id);
            if (!(curArr || []).some(a => String(a && a.id) === id) && allowed.has(id)) merged.push(x);
          });
          b.announcements = JSON.stringify(merged);
        }
      }
    } catch (e) { /* 解析失败按原样保存，交给上面的权限锁兜底 */ }
  }

  /* v7.10（CAP-02）：公告乐观锁 —— 请求带了 announcements 且带了 ann_base_ver（字符串）时，
     写入前比对库里当前 announcements_ver；不一致 → 409 conflict，不写任何设置、不写审计。
     未带 ann_base_ver 不校验（兼容旧调用 / 强制覆盖）。必须放在所有权限校验与范围合并之后、任何写库之前。 */
  if (b && Object.prototype.hasOwnProperty.call(b, 'announcements')
    && b.ann_base_ver !== undefined && b.ann_base_ver !== null) {
    const baseVer = String(b.ann_base_ver);
    const curRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements_ver'").first();
    const curVer = curRow && curRow.value != null ? String(curRow.value) : '';
    if (baseVer !== curVer) {
      return json({ ok: false, conflict: true, msg: '数据未变' }, 409);
    }
  }

  let __annWrote = false;
  let __newAnnVer = '';
  for (const key of ALLOWED_KEYS) {
    if (key in b) {
      const val = String(b[key] || '');
      const existing = await env.DB.prepare('SELECT key FROM settings WHERE key = ?').bind(key).first();
      if (existing) {
        await env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(val, key).run();
      } else {
        await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind(key, val).run();
      }
      if (key === 'announcements') __annWrote = true;
    }
  }

  /* v7.10（CAP-02）：成功写入 announcements 后刷新 announcements_ver（含子账号范围合并分支，
     因为它们最终也走上面同一个 ALLOWED_KEYS 写入循环）。 */
  if (__annWrote) {
    __newAnnVer = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const exVer = await env.DB.prepare("SELECT key FROM settings WHERE key = 'announcements_ver'").first();
    if (exVer) await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements_ver'").bind(__newAnnVer).run();
    else await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('announcements_ver', ?)").bind(__newAnnVer).run();
  }

  try { await sweepDroppedKeys(env, __oldSettings, JSON.stringify(b)); } catch (e) {} /* v354：换掉的图/删掉的公告里的文件自动追删 */
  /* v439 #64：设置变更留痕（60 天自动清理覆盖） */
  /* v789 修 H5：路径少一层 ../ → 更新设置审计从来没执行过。catch 也不能空吞，审计是安全能力，静默失败等于没有。 */
  try { const { audit } = await import('../../_utils.js'); const keys = Object.keys(b).filter(function (k) { return ALLOWED_KEYS.indexOf(k) >= 0; }); await audit(env, request, '更新设置', keys.join('、')); } catch (e1) { console.error('[audit] 更新设置留痕失败:', e1 && e1.message); }
  try { const { clearPublicCache } = await import('../../_utils.js'); await clearPublicCache(request); } catch (e6) {} /* v633：改完设置立刻失效公开缓存 */
  /* v7.10（CAP-02）：响应回传最新公告版本号（本次没写公告则回库里现值），供前端刷新基线 */
  let __outAnnVer = __newAnnVer;
  if (!__annWrote) {
    try {
      const vr = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements_ver'").first();
      __outAnnVer = vr && vr.value != null ? String(vr.value) : '';
    } catch (eV2) { __outAnnVer = ''; }
  }
  return json({ ok: true, msg: '保存成功', ann_version: __outAnnVer });
}

/**
 * POST /api/admin/settings  → 批量导入追加单条公告（v440 复检新增：此前接口不存在，导入公告必 405）
 * body: { annAdd: { title, content, sort, hidden } }
 * 权限：ann.add（发公告）；软删口径与 PUT 一致——追加不会碰已删公告条目。
 */
export async function onRequestPost(context) {
  const { env, request } = context;
  await ensureAdminUsers(env); /* v440 修复：移到解构后 */
  const auth = await requirePerm(env, request, 'ann.add');
  if (auth instanceof Response) return auth;

  /* v7xx（权限审计 M10：new 公告不受 annScope 约束）。
     风险：annScope（公告范围锁）在 PUT 里只约束"改/删已有公告"，而这里【追加新公告】
     完全没看范围。于是范围被限定成 ['1'] 的账号照样能发一条新公告给全站看——
     范围锁只锁住了"改别人那几条"，没锁住"自己造一条"。
     口径：范围是限定列表的账号**不能新建公告**。理由：新公告的 id 一定是新的，
     结构上不可能落在它被授权的 id 列表里；自动把新 id 加进它的 annScope 等于让它
     自己给自己扩权（也正是要堵的那件事）。要发公告就请管理员把范围调成"全部"。 */
  {
    const _pp = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));
    if (Array.isArray(_pp.annScope)) {
      return json({ ok: false, msg: '操作受限' }, 403);
    }
  }

  const b = await readJSON(request);
  const item = b && b.annAdd;
  if (!item || !String(item.title || '').trim()) return json({ ok: false, msg: '请先填写' }, 400);

  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
  let list = [];
  try { list = JSON.parse((row && row.value) || '[]') || []; } catch (e) { list = []; }
  if (!Array.isArray(list)) list = [];
  list = list.filter(x => !x.deleted); /* 已删公告不参与追加展示顺序，但保留原条目（与回收站语义一致） */
  const deletedKept = [];
  try { const raw = JSON.parse((row && row.value) || '[]'); if (Array.isArray(raw)) raw.forEach(x => { if (x && x.deleted) deletedKept.push(x); }); } catch (e2) {}
  const nextId = list.concat(deletedKept).reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
  list.push({
    id: nextId,
    title: String(item.title || '').trim(),
    content: String(item.content || ''),
    sort: Number(item.sort) || 0,
    hidden: item.hidden ? 1 : 0,
    level: 1,
  });
  const val = JSON.stringify(list.concat(deletedKept));
  const existing = await env.DB.prepare('SELECT key FROM settings WHERE key = ?').bind('announcements').first();
  if (existing) await env.DB.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(val, 'announcements').run();
  else await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind('announcements', val).run();
  /* 同步旧的 announcement 聚合字段（前台旧口径兜底） */
  try { await env.DB.prepare("UPDATE settings SET value = '' WHERE key = 'announcement'").run(); } catch (e3) {}
  /* v7.10（CAP-02）：追加入口同样写了 announcements，刷新版本号并回传 */
  let __postAnnVer = '';
  try {
    __postAnnVer = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const __exVer = await env.DB.prepare("SELECT key FROM settings WHERE key = 'announcements_ver'").first();
    if (__exVer) await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements_ver'").bind(__postAnnVer).run();
    else await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('announcements_ver', ?)").bind(__postAnnVer).run();
  } catch (eV3) { __postAnnVer = ''; }
  /* v789 修 H5：同上，路径少一层 ../ → 导入公告审计从来没执行过。 */
  try { const { audit } = await import('../../_utils.js'); await audit(env, request, '导入公告', String(item.title || '').trim()); } catch (e4) { console.error('[audit] 导入公告留痕失败:', e4 && e4.message); }
  try { const { clearPublicCache } = await import('../../_utils.js'); await clearPublicCache(request); } catch (e5) {} /* v633：公开设置现在有 60 秒缓存，写完必须清 */
  return json({ ok: true, id: nextId, ann_version: __postAnnVer });
}
