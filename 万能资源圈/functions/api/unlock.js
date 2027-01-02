/**
 * POST /api/unlock   公开接口：资源码验证 + 专属内容解锁（R92 一机一码·宽松模式）
 * body: { productId, variantId, code }
 *
 * 设计（与 R90 方案一致）：
 *   码 = 入场券，只管"第一次"——验证资源码成功后把当前设备绑定到该类型；
 *   绑定 = 通行证，管"以后每一次"——已绑定的设备不再验码，直接返回专属内容。
 *   宽松模式：管理员改码只废旧码的入场资格，已绑定设备不受影响、照常解锁。
 *
 * R221（老板 15:44 拍板·复制即换码 + 60 天兑换窗口）：
 *   验码不再只对"当前码"，改为查该类型 60 天窗口内的发码记录（code_issues）；
 *   后台点【复制】= 发码：旧码入 issued 记录（窗口从点复制时刻起算）+ 面板立即出新码；
 *   R96 绑满自动换码退役——换码只由后台复制触发，绑定上限（bind_limit）保留，限制单个码可绑设备数；
 *   v8xx（遗留问题 3）：加一道 status==='revoked' 的拒绝——识别库里**历史**被作废的码
 *     （v7.22 Q4 起换码/改码不再提前作废任何旧码，这条只用于兼容历史数据；当前面板码仍有复活例外）；
 *   60 天是兑换窗口：窗口内的码可兑换、绑定后设备永久可用；超 60 天的码兑换被拒（明确文案）；
 *   v7.22（Q4 老板最终口径）：**无上限类型与有上限类型完全同一套 60 天规则**
 *     （原先让 bind_limit=0 的码跳过 60 天窗口的 __vUnlimEarly 特例已移除）；
 *     换码不再提前作废任何旧码（换码时旧码从换码时刻重新起算 60 天窗口，到期自然失效）；
 *     库里已有的历史 revoked 行仍被拒绝（见下方第 5 步后的判定），当前面板码保留复活例外；
 *   升级迁移：库里还没有发码记录的类型按旧机制比对当前码，命中即顺手补一条 issued 记录
 *   （老客户手里已发的码照常可兑换，issued_at 取首次兑换时刻，窗口起点只晚不早于上线时刻）。
 *
 * 设备凭据：HttpOnly Cookie wnzyq_device（服务端随机 32 字节 hex，首次访问时种下，
 * JS 不可见、不被 XSS 读取，与登录会话 wnzyq_token 同一套思路）。
 *
 * 响应：
 *   { ok: true, content, bound }        解锁成功（bound=本次是否新绑定）
 *   { ok: false, need_code: true }      有码且未绑定、请求未携带码（前台显示输入框，HTTP 200 正常交互态）
 *   { ok: false, msg: '...' }           验证失败 / 超上限 / 资源不存在等
 *
 * v7.10（OPT-06 / STD-03）HTTP 状态码口径：
 *   缺参/非法参数 400 · 商品/规格不存在或已下架 404 · 资源码错误/已失效/已过期 401（凭据无效）
 *   绑定设备已满 409 · 触发限流 429 · 成功 200；业务失败响应体仍保留 { ok:false, msg } 兼容前端。
 *
 * 统计：resource_unlock 埋点仍由前台在内容渲染成功后统一上报（口径不变），本接口不写 stats。
 */
import { corsHeaders, ensureBindingsTable, ensureCodeIssuesTable, ensureSoftDelete, ensureVariantColumns, getCookie, getSetting, json, randomToken, readJSON, RETENTION_DAYS, bjToday } from '../_utils.js';

// 设备 Cookie 名与有效期（10 年，等效永久设备标识）
const DEVICE_COOKIE = 'wnzyq_device';

/* ===== v7.22（S-15）：无上限类型（bind_limit=0）的保护性硬顶 =====
   背景：无上限类型按设计「不判已绑台数」，于是任何拿到一个有效码的人（码 60 天内可兑）都能
   不断换 wnzyq_device cookie 把自己当新设备 → 每次 INSERT 一行 `resource_bindings`。
   行是必要数据（客户设备台账），但**没有上限、没有过期、也不在对账清单里**就是风险：
   一个脚本就能把它灌成几十万行，把库和后台绑定清单一起拖垮。
   护栏（只加硬顶，不改任何业务规则）：同一类型最多保留 CAP 条绑定记录，到达上限后
   **拒绝这台新设备的绑定**（已绑定的设备照旧放行 —— 它们在上面第 4 步的通行证分支就走了，
   根本到不了这里；有上限类型的限流逻辑也完全没动）。
   CAP 默认 5000，可用环境变量 `UNLIM_BIND_CAP` 覆盖（部署时可调大/调小，不必改代码）。
   为什么是 5000：一个无上限类型的正常场景是"一码多机"（换手机、清缓存、多浏览器），
   5000 条已经远超任何真实客户量级，同时把最坏情况下的行数钉死在一个可接受的量级；
   真到了 5000，说明出事了，应该有人去看（运维可以把 UNLIM_BIND_CAP 调高后重试，
   或者在后台删掉冗余绑定行）。 */
const UNLIM_BIND_CAP_DEFAULT = 5000;

/** 无上限类型的绑定硬顶（env 覆盖只在给出正整数时生效，乱填一律回落默认） */
function unlimBindCap(env) {
  const n = Number(env && env.UNLIM_BIND_CAP);
  if (isFinite(n) && n >= 1) return Math.floor(n);
  return UNLIM_BIND_CAP_DEFAULT;
}

/* ===== v7.41（LG-08 · 原 S-15）：撞硬顶不再静默 —— 每个类型每天最多写一条告警 =====
   背景：上一轮只加了硬顶（到 5000 条拒绝新绑定），但撞顶时只回 409「超出限制」，后台没有任何痕迹，
   运维看不到「哪个类型已经顶到 5000 了」。
   口径：
     · 写进 `client_errors`（kind='custom'，msg 以「【告警】」开头）—— 后台「信息中心 → 前端报错」页
       本来就在读这张表，告警直接可见（与 healthcheck.js / _cleanup.js 的告警同一约定，不用改前端）。
     · 限频：**同一类型（variant_id）每天（北京时间日期）最多 1 条**，状态存 settings 一个键
       `bind_cap_alert_day`：{"d":"YYYY-MM-DD","ids":["<variantId>",...]}（只留最近 200 个 id）；
       同类型今天已经告过 → 直接跳过（一次 D1 读，不写）。
     · 告警失败（表不存在/库抖动）只记日志，绝不影响 409 响应本身（拒绑定的决策不变）。
     · ⚠ 新增 settings 键 `bind_cap_alert_day` 不在 _utils.js 的 VOLATILE_SETTING_KEYS 里，建议后续由
       `_utils.js` 维护人补进去（否则每次写它会让后台版本串变一次；前台只用 PUBLIC_SETTING_KEYS 白名单，不受影响）。 */
const BIND_ALERT_KEY = 'bind_cap_alert_day';
const BIND_ALERT_MAX_IDS = 200;

/** client_errors 是懒建表（见 api/error.js / cron/healthcheck.js），撞顶前确保它在（每个 isolate 只建一次） */
let __ceTableOk = false;
async function ensureClientErrorsTable(env) {
  if (__ceTableOk) return;
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS client_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_at TEXT NOT NULL DEFAULT (datetime('now')),
      kind TEXT NOT NULL DEFAULT 'js',
      msg TEXT NOT NULL,
      stack TEXT NOT NULL DEFAULT '',
      page TEXT NOT NULL DEFAULT '',
      ua TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      cnt INTEGER NOT NULL DEFAULT 1
    )`).run();
    __ceTableOk = true;
  } catch (e) { /* 建不了就算了，下面插入失败只记日志 */ }
}

/**
 * 无上限类型撞硬顶时写一条告警（同类型每天最多 1 条）。
 * @returns {Promise<boolean>} 真的写了一条 = true（今天已告过/写失败 = false）
 */
async function recordBindCapAlert(env, variantId, productId, bindCount, cap) {
  if (!env || !env.DB) return false;
  const today = bjToday();
  const vid = String(variantId);
  let ids = [];
  try {
    const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(BIND_ALERT_KEY).first();
    if (row && row.value) {
      const o = JSON.parse(row.value);
      if (o && o.d === today && Array.isArray(o.ids)) ids = o.ids.map(String);
    }
  } catch (eR) { ids = []; /* 读不到按今天还没告过处理 */ }
  if (ids.indexOf(vid) !== -1) return false;

  await ensureClientErrorsTable(env);
  const msg = ('【告警】无上限类型绑定数已达硬顶（类型#' + variantId + '，资源#' + productId + '）：当时已绑 '
    + (Number(bindCount) || 0) + ' / 上限 ' + cap + '，已拒绝新设备绑定（UNLIM_BIND_CAP 可调）').slice(0, 300);
  try {
    await env.DB.prepare(
      "INSERT INTO client_errors (kind, msg, stack, page, ua, ip_hash, cnt) VALUES ('custom', ?, '', '/api/unlock', 'system', '', 1)"
    ).bind(msg).run();
  } catch (eI) {
    console.error('无上限类型撞顶告警写入失败（不影响 409）:', eI && eI.message);
    return false;
  }
  ids.push(vid);
  if (ids.length > BIND_ALERT_MAX_IDS) ids = ids.slice(-BIND_ALERT_MAX_IDS);
  try {
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(BIND_ALERT_KEY, JSON.stringify({ d: today, ids: ids })).run();
  } catch (eW) { /* 限频记账失败：最坏是同一天多写一两条告警，可接受 */ }
  return true;
}

/* v439 #98：资源码爆破防护——同设备连续输错 10 次 → 锁 15 分钟（输对立即清零；内存口径，重启清零可接受） */
const __wrongStreak = new Map();
function wrongGuard(device) {
  const k = device || 'anon';
  const rec = __wrongStreak.get(k);
  if (rec && rec.lockedUntil > Date.now()) return Math.ceil((rec.lockedUntil - Date.now()) / 60000);
  return 0;
}
function wrongHit(device) {
  const k = device || 'anon';
  const rec = __wrongStreak.get(k) || { n: 0, lockedUntil: 0 };
  rec.n += 1;
  if (rec.n >= 10) { rec.lockedUntil = Date.now() + 15 * 60000; rec.n = 0; }
  __wrongStreak.set(k, rec);
}
function wrongClear(device) { __wrongStreak.delete(device || 'anon'); }

export async function onRequestPost(context) {
  const { request, env } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  /* v440 复检加固：IP 级解锁限流——#98 的错码计数按设备 Cookie 记账，换 Cookie 即绕过；
     此处按 IP 兜底 30 次/分（正常访客充裕，脚本爆破被压平） */
  try {
    const { rateLimit } = await import('../_utils.js');
    if (!rateLimit(request, 'unlock', 30)) return json({ ok: false, msg: '超出限制' }, 429);
  } catch (e0) { /* 限流失败不拦正常访问 */ }
  const b = await readJSON(request);
  const productId = Number(b.productId) || 0;
  const variantId = Number(b.variantId) || 0;
  const code = String(b.code || '').trim();
  if (!(productId > 0) || !(variantId > 0)) {
    return json({ ok: false, msg: '数据失效' }, 400);
  }

  /* v439 #98：爆破防护——锁定中直接拒绝 */
  const __device = getCookie(request, DEVICE_COOKIE);
  const __lockMin = wrongGuard(__device);
  if (__lockMin > 0) {
    return json({ ok: false, msg: '超出限制' }, 429);
  }

  await ensureBindingsTable(env);
  // R106：确保 product_variants 有 bind_limit 列（老库自动补列；前台链路原本不走列确保）
  await ensureVariantColumns(env);

  // 1. 查类型 + 校验资源在线显示（下架/隐藏的类型不可解锁）
  //    R106 防御：极端情况下列补齐失败（如库只读）会令带 bind_limit 的查询报"无此列"——
  //    降级为去掉该列重查一次（上限按全局设置兜底），不再 500
  let v = null;
  try {
    v = await env.DB.prepare(
      `SELECT v.id, v.product_id, v.resource_code, v.resource_content, v.bind_limit,
              p.is_online, p.is_hidden
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.id = ? AND v.product_id = ? AND p.deleted_at IS NULL` /* v440：软删（回收站中）资源的码不可解锁 */
    ).bind(variantId, productId).first();
  } catch (e) {
    console.error('R106 类型查询失败（无 bind_limit 降级重查）:', e && e.message);
    v = await env.DB.prepare(
      `SELECT v.id, v.product_id, v.resource_code, v.resource_content,
              p.is_online, p.is_hidden
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.id = ? AND v.product_id = ? AND p.deleted_at IS NULL` /* v440：软删（回收站中）资源的码不可解锁 */
    ).bind(variantId, productId).first();
  }
  if (!v || !v.is_online || v.is_hidden) {
    return json({ ok: false, msg: '数据失效' }, 404);
  }

  const hasCode = !!(v.resource_code && String(v.resource_code).trim());
  const content = String(v.resource_content || '');

  // 2. 设备凭据：读 Cookie，没有则生成并种下（本次请求即生效）
  let extraHeaders = {};
  let device = '';
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const kv = part.trim().split('=');
    if (kv[0] === DEVICE_COOKIE) device = decodeURIComponent(kv.slice(1).join('=') || '');
  }
  if (!device) {
    device = randomToken();
    extraHeaders['Set-Cookie'] = DEVICE_COOKIE + '=' + device + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=315360000';
  }

  // 3. 无码类型：内容直接返回（前台"立即获取"键场景）
  if (!hasCode) {
    if (!content.trim()) return json({ ok: false, msg: '暂无内容' }, 400);
    wrongClear(getCookie(request, DEVICE_COOKIE)); /* v439 #98 */
    return json({ ok: true, content, bound: false }, 200, extraHeaders);
  }

  // 4. 有码：先查通行证——已绑定设备直接放行（宽松模式，不验码、换码不影响）
  // R106：绑定表查询防御——表异常时按"未绑定"继续验码，不再直接 500
  // R243 条3：通行证查询 + last_access 更新合并为一次往返——原先 SELECT 查通行证、命中后再发一条
  // UPDATE 刷 last_access（两次串行往返）；改为直接 UPDATE（unique index 保证 changes ∈ {0,1}），
  // meta.changes==1 即通行证存在且顺手刷了 last_access（供后台绑定清单展示），0 = 未绑定照常验码。
  // 已绑定路径串行往返 3 → 2（variant 查询 + 本条 UPDATE）。
  // v633：又改回【先 SELECT 再按需补写】——R243 那次的 UPDATE 是每次访问都写一行，
  // 写额度比读额度紧 50 倍，老客户反复看资源全耗在这。现在命中只读 1 行、6 小时内不重复写。
  /* v633：把【UPDATE 兼作查询】改成【SELECT 判定 + 必要时后台补写】。
     原写法每次已绑定设备看资源都要 UPDATE 一行——写额度是免费套餐里最紧的一项
     （10 万行/天，读是 500 万行/天，差 50 倍），老客户反复打开资源时全耗在刷【最近访问】上。
     现在：命中只读 1 行（有唯一索引，读 1 行），last_access 超过 6 小时才异步补写一次，
     后台【最近访问】的展示精度几乎不变，写次数降一个量级。 */
  let boundHit = false;
  try {
    const row = await env.DB.prepare(
      'SELECT id, last_access FROM resource_bindings WHERE variant_id = ? AND device_token = ? LIMIT 1'
    ).bind(variantId, device).first();
    boundHit = !!row;
    if (row) {
      let stale = true;
      if (row.last_access) {
        const t = new Date(String(row.last_access).replace(' ', 'T') + 'Z').getTime();
        if (!isNaN(t)) stale = (Date.now() - t) > 6 * 3600 * 1000;
      }
      if (stale) {
        const job = env.DB.prepare("UPDATE resource_bindings SET last_access = datetime('now') WHERE id = ?")
          .bind(row.id).run().catch(function () {});
        if (context.waitUntil) context.waitUntil(job);
      }
    }
  } catch (e) { console.error('R106 通行证查询失败（按未绑定降级）:', e && e.message); }
  if (boundHit) {
    wrongClear(getCookie(request, DEVICE_COOKIE)); /* v439 #98 */
    return json({ ok: true, content, bound: true }, 200, extraHeaders);
  }

  // 5. 未绑定：验码（不区分大小写，沿用前台既有验证口径）
  if (!code) {
    return json({ ok: false, need_code: true }, 200, extraHeaders);
  }

  // R221：验码改为查该类型 60 天窗口内的发码记录（不再只对当前码）
  // v7.7（审计 A1）：窗口的 60 天不再写死，用全站唯一常量 `RETENTION_DAYS`（functions/_utils.js）——
  // 与「发码记录 60 天后被清理」「issueCodeForVariant 的 active 判定」是同一个数，三处同源。
  await ensureCodeIssuesTable(env);
  const codeLower = code.toLowerCase();
  let issue = null;
  /* R243 条3：发码记录查询 + 60 天兑换窗口合并为一次往返——原先两条串行 SELECT
     （issue 记录、窗口判定）；改为单条多子查询 SELECT 一次带回（in_window 由子查询算出）。
     v643：随【提前判满】一并删掉了 bind_cnt 子查询——它已无消费者，留着等于每次解锁白算一次 COUNT */
  try {
    issue = await env.DB.prepare(
      `SELECT ci.id, ci.code, ci.status, ci.issued_at,
              (ci.issued_at >= datetime('now','-${RETENTION_DAYS} days')) AS in_window
       FROM code_issues ci
       WHERE ci.variant_id = ? AND LOWER(ci.code) = ?
       ORDER BY ci.id DESC LIMIT 1`
    ).bind(variantId, codeLower).first();
  } catch (e) { console.error('R221 发码记录查询失败（按旧机制降级）:', e && e.message); }

  if (!issue) {
    // R221 迁移回退：库里还没有该码的发码记录——按旧机制比对当前 resource_code
    // （升级前发出去的码 / 管理员手动改的码），命中即顺手补一条 issued 记录再走新链路
    if (codeLower === String(v.resource_code).trim().toLowerCase()) {
      try {
        await env.DB.prepare('INSERT INTO code_issues (variant_id, product_id, code) VALUES (?, ?, ?)')
          .bind(variantId, productId, String(v.resource_code).trim()).run();
        issue = await env.DB.prepare(
          `SELECT ci.id, ci.code, ci.status, ci.issued_at,
                  (ci.issued_at >= datetime('now','-${RETENTION_DAYS} days')) AS in_window
           FROM code_issues ci
           WHERE ci.variant_id = ? AND LOWER(ci.code) = ?
           ORDER BY ci.id DESC LIMIT 1`
        ).bind(variantId, codeLower).first();
      } catch (e) { console.error('R221 迁移发码记录写入失败：', e && e.message); }
    }
    if (!issue) {
      wrongHit(getCookie(request, DEVICE_COOKIE)); /* v439 #98：错码计数 */
      /* v7.10（OPT-06 / STD-03）：核对码错误从 HTTP 200 改为 401（凭据错误），响应体保留 {ok:false,msg} */
      return json({ ok: false, msg: '资源码错误' }, 401, extraHeaders);
    }
  }

  /* v8xx（遗留问题 3）：作废——库里历史被 revoke 掉的码不再可兑换
     （v7.22 Q4 起换码不再制造 revoked 行，这里只兼容历史数据）。
     位置很关键：必须在【第 4 步通行证查询】之后——已经绑定过的设备走上面的 boundHit 分支直接放行，
     不受这里影响（宽松模式：换码只废旧码的入场资格，老客户不掉线）。
     这里**不计入错码次数**（wrongHit）：它是个真码，只是过期作废了，
     把客户锁 15 分钟属于误伤；真正要防的瞎猜走上一步的 `if (!issue)` 分支。

     ⚠ 一个必须留的例外：如果这个被作废的码**正好是面板上当前的 resource_code**
     （管理员手动把码改回成某个旧码），那它必须能用——否则会出现
     "后台面板显示 A、客户输入 A 却被判失效"这种谁也解释不清的状态。
     这种情况把它复活成 issued（窗口从本次兑换重新起算）。
     安全性上不构成漏洞：只有【当前面板码】能走这条复活路，而每次换码后
     面板码都是新生成的随机码，攻击者手里的旧码不可能等于它。 */
  if (String(issue.status || '') === 'revoked') {
    const isCurrentCode = codeLower === String(v.resource_code || '').trim().toLowerCase();
    if (!isCurrentCode) {
      return json({ ok: false, msg: '数据失效' }, 401, extraHeaders);
    }
    try {
      await env.DB.prepare(
        "UPDATE code_issues SET status = 'issued', issued_at = datetime('now'), bound_at = NULL WHERE id = ?"
      ).bind(issue.id).run();
      issue.status = 'issued';
      issue.in_window = 1;
    } catch (e) {
      console.error('v8xx 复活当前面板码失败:', e && e.message);
      return json({ ok: false, msg: '数据失效' }, 401, extraHeaders);
    }
  }

  // R221：60 天兑换窗口——发放超过 60 天的码不再允许新设备兑换（明确文案）；
  // 已绑定设备走上方通行证路径不受影响（绑定 = 永久，跨 60 天照常解锁）
  // R243 条3：窗口判定改读合并 SELECT 带回的 in_window（不再单独发窗口查询）
  /* v7.22（Q4 老板最终口径）：**所有类型（无上限与有上限）完全同一套逻辑**——
     所有发行码一律按 `code_issues.issued_at + RETENTION_DAYS(60) 天` 判是否可兑；
     原来 v7.19 的 `__vUnlimEarly`（bind_limit=0 的码跳过 60 天窗口）已按最终口径移除。
     `unlimited` 现在只用于第 7 步"跳过设备数量上限（bind_limit=0）"，不再影响有效期。 */
  if (!issue.in_window) {
    return json({ ok: false, msg: '数据失效' }, 401, extraHeaders);
  }

  // 6. 码正确：绑定上限判定
  // R221：按"每个码"计数；后台可调，默认 1 台
  // R106：绑定设备上限挪进类型编辑表单——类型自身设置优先，未设置再按全局设置（默认 1）
  // v7.19（老板 12-26）：类型绑定上限留空=无上限（库中存 0）——不限绑定设备数，同一码谁都能解锁。
  // v7.22（Q4）：无上限**只管设备数量**（bind_limit=0 不判已绑台数），
  //   有效期与有上限完全一致（见上一步 60 天窗口，无上限不再有"长期有效"特例）。
  const _blRaw = (v.bind_limit === null || v.bind_limit === undefined || String(v.bind_limit).trim() === '') ? NaN : Number(v.bind_limit);
  const unlimited = _blRaw === 0;
  const limit = unlimited ? 0 : (_blRaw >= 1 ? Math.floor(_blRaw) : Math.max(1, parseInt(await getSetting(env, 'resource_bind_limit', '1'), 10) || 1));
  const bindCode = String(issue.code);
  /* v7.22（S-15）：无上限类型的保护性硬顶 —— 位置很关键，必须在**第 7 步绑定新设备之前**，
     且在第 4 步通行证分支之后（已绑定设备早就 return 了，不受影响）。
     只在【无上限类型】走这段：有上限类型的上限由第 7 步的条件插入原子判定，一行都不改。
     统计失败（D1 抖动）不拦人：宁可放行也不能因为一次 COUNT 失败把正常客户堵在门外，
     真正的兜底是下面的第 7 步 + 环境变量可调的 CAP。 */
  if (unlimited) {
    const cap = unlimBindCap(env);
    let bindCount = 0;
    try {
      const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM resource_bindings WHERE variant_id = ?').bind(variantId).first();
      bindCount = Number(cnt && cnt.n) || 0;
    } catch (e) { bindCount = 0; }
    if (bindCount >= cap) {
      /* v7.41（LG-08）：撞硬顶时写一次告警（client_errors kind='custom'，同类型每天 ≤1 条）——
         写失败/限频命中都不影响下面的 409 响应 */
      try { await recordBindCapAlert(env, variantId, productId, bindCount, cap); } catch (eA) { console.error('撞顶告警异常（不影响 409）:', eA && eA.message); }
      /* 409 = 业务冲突（与【已满】同口径；响应体仍是 {ok:false,msg} 兼容前端） */
      return json({ ok: false, msg: '超出限制' }, 409, extraHeaders);
    }
  }
  /* v643：这里原先还有一道【读快照计数 cnt → 判满 → 提前拒绝】，现已删除。
     它和下面第 7 步的条件插入是两个互不同步的判据：cnt 是第 5 步那条 SELECT 的快照，
     而同一设备并发时，那条子查询可能在【另一条同设备请求】的 INSERT 提交之后才求值（算出已满），
     但第 4 步的通行证查询在那之前跑过（查不到）——于是这台明明已经绑定的设备在这里被误判成新设备，
     直接报【已满】，根本走不到第 7 步的幂等复核。QA 用 4 并发 × 6 轮复现到 3/6 轮失败。
     现在上限只由第 7 步的【条件插入 + 落 0 行复核】一处判定（原子、且能区分"本设备已在"），
     判据唯一，不会再出现两处打架。代价：已满的请求要多走一次必然落 0 行的 INSERT，可忽略。 */

  // 7. 绑定本设备（记录当时的码）并返回内容
  //    R106 防御：绑定表异常导致写不进去时降级放行（码已验对，只是这台记不上账），不再 500
  // v294（用户 10-04 02:14）：212 并发解锁幂等——同一设备并发请求时，第二个可能撞唯一约束，
  // 此时设备已被第一个请求绑定，应视为绑定成功而非失败
  const ua = (request.headers.get('User-Agent') || '').slice(0, 200);
  let bound = true;
  try {
    /* v641 P0 并发超发修复：早先这里是【先读计数判满、再无条件 INSERT】，读与写之间没有原子性——
       多台不同设备同一时刻提交同一个码时会同时读到 0 台、全部通过检查、全部 INSERT → 超发。
       改为【条件插入】：把【已绑定数 < 上限】写进 INSERT 的 WHERE 子查询，
       由数据库在同一条语句、同一把写锁内一次性判定，条件不成立就落 0 行。
       参数共 9 个：前 6 个给 INSERT 的列，后 3 个给 WHERE 里的子查询（D1 用位置 ? 重复传值，不用 ?1 ?2 编号参数）。 */
    let _ins;
    if (unlimited) {
      /* v7.19：无上限类型——不判设备数，任何新设备都可绑定同一个码（重复/并发由已绑定查询与唯一索引幂等兜底） */
      _ins = await env.DB.prepare(
        `INSERT INTO resource_bindings (variant_id, product_id, device_token, ua, code, region)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(variantId, productId, device, ua, bindCode, (request.cf && request.cf.region) || '').run();
    } else {
      _ins = await env.DB.prepare(
        `INSERT INTO resource_bindings (variant_id, product_id, device_token, ua, code, region)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE (SELECT COUNT(*) FROM resource_bindings WHERE variant_id = ? AND code = ?) < ?`
      ).bind(variantId, productId, device, ua, bindCode, (request.cf && request.cf.region) || '', variantId, bindCode, limit).run();
    }

    /* 条件插入落 0 行 = 计数已达上限（本设备或别人占满都可能）。
       v643 修正注释：同设备并发时这里也会走到——第 1 条提交后，后续几条的 WHERE 子查询即算出【已满】，
       落 0 行且不报错，并不会【撞唯一约束走 catch】。所以下面的复核必须能区分【本设备已在】和【真满了】。 */
    const _changed = (_ins && _ins.meta && _ins.meta.changes) || 0;
    if (_changed === 0) {
      /* 再确认一次：是满了，还是本设备已经在里面了，还是别的意外。
         同一台设备并发提交时，第一条已经把行写进去了，后几条的 WHERE 子查询会算出【已绑定数 = 上限】而落 0 行，
         若此时一律报【已满】，就把 v294 的幂等语义修坏了（同一设备连点会看到【已满】而不是正常解锁）。
         所以一条查询同时取：该码已绑定总数 c + 本设备是否已在其中 mine。 */
      let _now = 0, _mine = 0;
      try {
        const _c = await env.DB.prepare(
          'SELECT COUNT(*) AS c, SUM(CASE WHEN device_token = ? THEN 1 ELSE 0 END) AS mine FROM resource_bindings WHERE variant_id = ? AND code = ?'
        ).bind(device, variantId, bindCode).first();
        _now = (_c && _c.c) || 0;
        _mine = (_c && _c.mine) || 0;
      } catch (e2) { _now = 0; _mine = 0; }
      if (_mine > 0) {
        bound = true; /* 本设备已在绑定表里（并发重复提交）：幂等成功，不能报【已满】 */
      } else if (!unlimited && _now >= limit) {
        /* v7.10（OPT-06）：绑定设备已满 → 409（业务冲突），响应体保留 {ok:false,msg} */
        return json({ ok: false, msg: '超出限制' }, 409, extraHeaders);
      } else {
        bound = false; /* 非预期情况：放行但不记绑定（沿用原来的降级语义） */
      }
    }
  } catch (e) {
    const msg = String(e && e.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      bound = true; // 已绑定，幂等返回成功
    } else {
      bound = false;
      console.error('R106 绑定记录写入失败（降级放行）:', msg);
    }
  }

  // 8. R221：该发码记录置为已用（bound_at=首次绑定时刻；已 bound 的不重复改）
  if (bound) {
    try {
      await env.DB.prepare(
        "UPDATE code_issues SET status = 'bound', bound_at = COALESCE(bound_at, datetime('now')) WHERE id = ? AND status = 'issued'"
      ).bind(issue.id).run();
    } catch (e) { /* 记录状态更新失败不影响本次解锁 */ }
  }
  return json({ ok: true, content, bound }, 200, extraHeaders);
}

export async function onRequestOptions(context) {
  return new Response(null, { status: 204, headers: corsHeaders(context.request) });
}
