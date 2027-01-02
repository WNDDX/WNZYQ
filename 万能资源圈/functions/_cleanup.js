/**
 * functions/_cleanup.js —— **全站唯一的「60 天保留期」清理标准**（v7.7 · 老板 12-23 第 1 条）
 *
 * 文件名以下划线开头 → Pages Functions 不会把它当路由（同 functions/_utils.js 的约定）。
 *
 * ┌─ 口径（唯一一把尺）─────────────────────────────────────────────────────────┐
 * │ 老板 12-23 第 1 条：**同类逻辑必须归一成一套标准**。保留期清理以前至少有 5 份实现，│
 * │ 而且彼此打架：                                                                  │
 * │   · functions/api/track.js      每日任务：11 张表的清单（含按 created_at 删 client_errors）│
 * │   · functions/api/cleanup.js    手动入口：只删 stats/sessions/login_attempts 三张  │
 * │   · functions/api/admin/errors.js  自己按 last_at 删 client_errors（与 track 打架）│
 * │   · functions/api/admin/vitals.js  自己按 90 天删 web_vitals（天数都不一样）        │
 * │   · functions/api/admin/recycle.js 打开回收站时自己清到期（含 products/categories/  │
 * │                                    admin_users/公告，其中 admin_users **只有它清**）│
 * │ 从现在起只认这一份：**任何"保留期到点就清"的逻辑，只许加进下面的清单或函数，       │
 * │ 不许在接口里另写 DELETE**（老板原话：新增的也要走一模一样那一套）。                │
 * └───────────────────────────────────────────────────────────────────────────────┘
 *
 * ⚠ 分工登记（v7.7 · 审计 A7；v7.22 S-03 收口）：站内**只剩一条**「删孤儿文件」的路径：
 *   · `functions/api/admin/global-cleanup.js` 的全局孤儿 —— **列整桶全部 key**（含非正规式命名的历史遗留）
 *     + 引用核对（资源/类型/设置文本 `buildContentText`）+ **24 小时上传台账保护**（`uploads` 表，
 *     上传入口必须调 `recordUpload()`），带 60 秒真删节流 / 5 秒预扫节流、单次最多删 100 个、返回 `remain`。
 *     属「后台手动那颗『全局孤儿清理』键」。
 *   · 原 `functions/api/cleanup.js` 的 R36 图仓孤儿清扫已在 v7.22（S-03）**整块删除**：
 *     它的引用核对漏了 settings / products.cover_images / contact_qr / original_urls，会误删在用的
 *     logo / 二维码 / 公告图，且不走 24h 台账保护。孤儿文件清理只认 global-cleanup 这一条。
 *   ⇒ 并且**「保留期到点就清」（60 天）只有本文件一处**：任何新增的保留期清理，只许加进下面的 SIMPLE_TABLES
 *     或 purgeExpiredRecycle / purgeOneProduct，不要在接口里另写 DELETE。
 *
 * ⚠ v7.22（老板 12-27 决策 Q5/Q6/Q7 + 审计 dev/_v722_audit/04_storage.md）改造要点：
 *   ① **S-05 / Q6 免费档预算**：Workers Free 是「单次调用 50 个子请求」，以前一次
 *      `runRetentionCleanup` 稳态就要 ~45 次 D1 调用（再叠归档 R2 put 必超），超限后 catch 吞掉
 *      → 存储报告 null、护栏当 0、`last_cleanup_date` 写不进 → 10 分钟后又重来。
 *      现在整条链拆成 **12 个可续跑的小片（slice）**，每次触发只在「单次 ≤20 次调用」的预算内
 *      跑几片，断点存 `settings.cleanup_progress`（JSON `{idx}`），**全部片都成功才写
 *      `last_cleanup_date`**（部分失败不算完成，下一笔触发从断点重试那一片）。
 *   ② **Q5 保留期统一 60 天**：`SIMPLE_TABLES` 9 张仍是 60 天；**新增 `uploads` 台账 60 天**
 *      （台账只记"上传时间 + 上传人"，清掉不影响 R2 文件）。`uploads` 不放进 SIMPLE_TABLES
 *      是因为它**可能压根不存在**（老库/没上传过）——放进批量 DELETE 会让整条 batch 回滚，
 *      所以单独一条 try/catch 的语句（在同一个 simple 片里）。
 *   ③ **S-02 / Q7 冗余清理**：清孤儿 `fav_links`（`space_id` 已不在 `fav_spaces`）+ 旧快照表
 *      `fav_shares` 的 60 天历史行（表可能不存在 → 独立 try/catch；接口写入已冻结）。
 *   ④ **S-06 / S-07 冷归档并发安全 + 生命周期**：归档回写改**条件更新**
 *      `UPDATE fav_spaces SET data=? WHERE id=? AND data=?`（旧原文当条件，0 行命中就跳过，
 *      绝不盖掉用户刚保存的新内容）；还原成功 / 行被删时 best-effort 删 `fav-cold/<id>.json`；
 *      另有 `coldSweep` 片清理「没有归档行指着」且 >24h 的对象；`storage_report` 记 `favCold`。
 *   ⑤ **S-08 删图口径**：`purgeProductsBatch` 取源补 `cover_images / contact_qr / original_urls`，
 *      提取 key 认派生 `_t.webp` 与 `files/` 路径，引用核对统一走 `_utils.buildContentText()`
 *      （全站唯一引用源，含 products 全列 + variants + settings）。
 *      注意：这里**不再调 `_utils.deleteBucketImages`** —— 它的正则不认 `_t.webp` / `files/`、
 *      引用核对只看 products 4 列 + variants 4 列（漏 settings / cover_images / contact_qr /
 *      original_urls），用它删图有「漏删缩略图」与「误删只被 settings 引用的图」两个毛病（S-08）。
 *   ⑥ **S-09 孤儿自动清扫**：新增 `orphans` 片 —— 每次只翻一页（cursor 续翻）、最多删 4 个，
 *      必须「在 uploads 台账里 + 已过 24h 台账保护 + 引用核对无引用」三条同时满足才删。
 *   ⑦ **S-10 护栏改全库水位**：`runFavStorageGuard` 不再只看 `fav_spaces` 字节，改为
 *      `fav 字节 + external_goods 字节 + 各表行数×均值估算`（估算口径见 `estimateD1Bytes`），
 *      70% 提醒 / 85% 严重，写 `settings.storage_alert`（并保留跨档写 client_errors 那条提醒）。
 *   ⑧ **S-20**：删掉 `DELETE FROM category_restore_map` 死 SQL（那张表 v7.12 就没了，每天白抛错）。
 *
 * 对外导出（导出面不许随手增删，调用方在 admin/recycle.js、api/cleanup.js、api/track.js）：
 *   RETENTION_DAYS / dbBatch / transferOwnedToSuper / purgeOneProduct / purgeExpiredRecycle /
 *   D1_FREE_TOTAL / archiveColdSpaces / runFavStorageGuard / runRetentionCleanup / maybeDailyCleanup
 *   （runRetentionCleanup 负责「今天清过没」判断与断点收尾；maybeDailyCleanup = 它 + 10 分钟进程内节流）
 */
import { RETENTION_DAYS, bjNow, bjToday, buildContentText } from './_utils.js';
import { deleteFavColdObject } from './api/fav/space/_lib.js';

/* v7.7（审计 A1）：`RETENTION_DAYS` 的**定义**搬到了 `functions/_utils.js`（唯一常量，见那里的说明）。
   这里 import 进来后**原样再导出一次**：老的 `import { RETENTION_DAYS } from './_cleanup.js'` 调用方不受影响。 */
export { RETENTION_DAYS };

/* ══════════════════════════════════════════════════════════════════════════════
   〇、预算与常量（v7.22 · Q6 免费档）
   ══════════════════════════════════════════════════════════════════════════════ */

/** D1 免费单库容量（500MB）—— 水位阈值（70% 提醒 / 85% 严重）的分母。 */
export const D1_FREE_TOTAL = 500 * 1024 * 1024;

/** 单次清理调用允许用掉的 D1/R2 调用次数（Q6：免费档单次 50 子请求，要给主请求留余量 → 20）。 */
const CLEANUP_OPS_LIMIT = 20;
/** 留给「读当日状态/断点（1 次）+ 写断点或完成标记（1~2 次）」——这几步在分片预算之外 */
const CLEANUP_RESERVED_OPS = 3;

const ARCHIVE_DAYS = 365;          /* 沉睡超过这么久才搬（60 天是"记录类"保留期，收藏空间是用户的长期数据） */
const ARCHIVE_PER_RUN = 8;         /* 每次触发最多搬几个空间（每个 1 次 R2 put，最后 1 次 batch 回写） */
const ARCHIVE_PREFIX = 'fav-cold/';
const ARCHIVED_MARK = '{"_archived":1}'; /* 归档标记：15 字节，也是读侧判定「这行正文在 R2」的依据 */

const FAV_RECLAIM_MAX = 20;        /* 空壳收藏空间每次最多回收多少行 */
const MEDIA_DELETE_MAX = 4;        /* 删资源时每次最多删几个图仓对象（剩下的留给孤儿清扫） */
const PRODUCTS_PER_SLICE = 20;     /* 回收站到期资源每次最多处理多少条 */
const ORPHAN_PAGE_LIMIT = 200;     /* 孤儿清扫每次从桶里取多少 key（一页） */
const ORPHAN_DELETE_MAX = 4;       /* 孤儿清扫每次最多删几个（R2 删除同样算子请求） */
const COLD_PAGE_LIMIT = 200;       /* 冷归档桶每次看多少个对象 */
const COLD_DELETE_MAX = 4;
const COLD_GRACE_MS = 24 * 3600 * 1000;  /* 冷归档对象至少放 24h 才允许当孤儿删（防「刚 put 还没回写」被误删） */
const PURGE_STANDALONE_MAX_OPS = 15;     /* 回收站手动入口单次最多用多少次（同样别撞 50 子请求） */
const GRACE_HOURS = 24;            /* 上传台账保护期（与 admin/global-cleanup.js、cleanup-files.js 同口径） */
const BUILD_CONTENT_OPS = 5;       /* buildContentText 内部约 4~5 次 D1 查询（PRAGMA + products + variants + settings） */

/* SQLite 时间表达式（按 UTC 的 datetime('now') 比，与各表 created_at 的写入口径一致） */
function expiredExpr() {
  return "datetime('now', '-" + RETENTION_DAYS + " days')";
}

/** 有没有 D1 的 batch()（真实 D1 / 本地 d1.mjs 都有；没有就退化成逐条，调用次数按条数算）。 */
function hasBatch(env) {
  return !!(env && env.DB && typeof env.DB.batch === 'function');
}

/**
 * 「调用次数预算」计量器 —— **单次清理不超过 20 次 D1/R2 调用**的唯一依据。
 * 每个片在动手前先 `meter.left() < cost` 判预算、每次真实调用前 `spend(1)`；
 * `limit` 传 Infinity 表示不限（回收站手动入口 / 单条资源彻底删那些短路径用）。
 */
function createMeter(limit) {
  const max = Number.isFinite(limit) ? Number(limit) : Infinity;
  let used = 0;
  return {
    limit: max,
    used: function () { return used; },
    left: function () { return max - used; },
    spend: function (n) { used += (n == null ? 1 : (Number(n) || 0)); return used <= max; },
    canSpend: function (n) { return used + (n == null ? 1 : (Number(n) || 0)) <= max; }
  };
}

/**
 * 执行一组语句（尽量原子），并把调用次数记进预算。
 * D1 没有交互式 BEGIN/COMMIT，`DB.batch()` 是唯一可靠的原子手段（多条语句一个隐式事务，
 * 任一失败整体回滚）。没有 batch 时退化成逐条：此时没有原子性，但失败会照常抛出。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {Array} stmts 已 bind 好的语句数组
 * @param {object|null} meter createMeter 的实例（可空 = 不记账）
 * @returns {Promise<Array>} 每条语句的结果（含 meta.changes）
 */
async function batched(env, stmts, meter) {
  if (!stmts || !stmts.length) return [];
  const can = hasBatch(env);
  if (meter) meter.spend(can ? 1 : stmts.length);
  if (can) return await env.DB.batch(stmts);
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

/**
 * 执行一组语句，尽量原子（对外导出的老名字 —— admin/recycle.js 在用，签名不变）。
 * @param {object} env Workers 环境
 * @param {Array} stmts 已 bind 好的语句数组
 * @returns {Promise<Array>}
 */
export async function dbBatch(env, stmts) {
  return await batched(env, stmts, null);
}

/** 这座库里到底有哪些表（web_vitals / client_errors / external_goods 等都是"用到才建"的）。 */
async function tableSet(env) {
  try {
    const r = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    return new Set(((r && r.results) || []).map((x) => x.name));
  } catch (e) {
    return null; /* 拿不到就返回 null，由各片自己决定怎么兜 */
  }
}

/**
 * 彻底删除账号**之前**，把它名下的资源/分类归属转给超级管理员（v687 老板拍板：改成不会继承，
 * 那些资源都会到超级管理员这里继承、资源状态不变）。
 *
 * 为什么必须【先转再删】：`products.created_by` / `categories.created_by` 存的是**用户名**（不是 id），
 * 账号一旦 DELETE 掉就再也查不到它叫过什么 → 顺序反了这批资源就永远查不出归属，成了"无主"。
 *
 * 只改 `created_by` 一个字段：**status / deleted_at / 价格 / 分类 一律不动**（老板明确【资源状态不变】）。
 *
 * v781 数据安全整改：两张表的 UPDATE 用一次 `batch()` 提交（要么都转、要么都不转），
 * 并且把结果明确报给调用方 —— `ok === false` 就是「不许删」。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {string} username 即将被彻底删除的账号用户名
 * @param {object} [meter] 调用次数预算（可空）
 * @returns {Promise<{ok:boolean, to:string, products:number, categories:number, reason:string}>}
 *   `ok` = 归属已经安全落地（含"无需转移"的情况）；`reason` = 失败原因（人话，直接进提示语）
 */
export async function transferOwnedToSuper(env, username, meter) {
  const name = String(username || '').trim();
  const out = { ok: false, to: '', products: 0, categories: 0, reason: '' };
  if (!name) { out.reason = '账号用户名为空，无法定位它名下的资源'; return out; }

  /* 超级管理员在 `admins` 表里，不在 `admin_users`（子账号表）—— 取 id 最小的那条，与全站其它【超级管理员是谁】口径一致 */
  try {
    if (meter) meter.spend(1);
    const r = await env.DB.prepare('SELECT username FROM admins ORDER BY id LIMIT 1').first();
    out.to = r && r.username ? String(r.username) : '';
  } catch (e) {
    out.to = '';
    out.reason = '读取超级管理员失败：' + ((e && e.message) || '操作异常');
    return out;
  }
  /* 取不到超级管理员（admins 表是空的 / 读不出来）→ 不能转，也不能删：
     把归属改成空串等于制造新的无主资源，所以这里返回 ok:false，让调用方中止删除。 */
  if (!out.to) { out.reason = '系统里还没有超级管理员账号'; return out; }
  if (out.to === name) { out.ok = true; out.reason = '该账号本身即超级管理员，无需转移'; return out; }

  try {
    const res = await batched(env, [
      env.DB.prepare('UPDATE products SET created_by = ? WHERE created_by = ?').bind(out.to, name),
      env.DB.prepare('UPDATE categories SET created_by = ? WHERE created_by = ?').bind(out.to, name)
    ], meter);
    out.products = Number((res && res[0] && res[0].meta && res[0].meta.changes) || 0);
    out.categories = Number((res && res[1] && res[1].meta && res[1].meta.changes) || 0);
    out.ok = true;
  } catch (e) {
    /* 一次 batch = 一个隐式事务：要么 (products, categories) 都转成功，要么都不转。
       绝不允许「资源转了、分类没转」这种半截状态。 */
    out.ok = false;
    out.reason = '转移归属失败：' + ((e && e.message) || '操作异常');
    console.error('彻底删除账号：转移归属失败，已中止删除:', out.reason);
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════════════════════
   一、到期彻底清（回收站那批）—— S-08 删图口径也在这里
   ══════════════════════════════════════════════════════════════════════════════ */

/* 图仓 key 提取（v7.22 · S-08）：
   · 认 `/img/...` 自家路由；
   · 也认**裸文本里直接出现的** `images/… | videos/… | files/…`（original_urls / 附件字段可能没带 /img/ 前缀）；
   · 认派生的 `_t.webp`（下面 collectMediaKeys 会按同一规则补一份派生 key）；
   · 认 `files/` 附件（原来只认 images|videos）。 */
const MEDIA_PATH_RE = /\/img\/((?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+)/g;
const MEDIA_RAW_RE = /(?:^|[^A-Za-z0-9_/-])((?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+)/g;
const IMG_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

/**
 * 从一组文本里收集图仓 key（含派生缩略图）。
 * 派生规则与 upload-image.js / `_utils.buildContentText` 完全一致：把扩展名换成 `_t.webp`。
 * 为什么要补：`_t.webp` 这个 key **永远不会出现在 DB 文本里**，不补就会每删一条资源留一张孤儿小图。
 * （`_utils.deleteBucketImages` 的正则 `(?:images|videos)/…\.[ext]` 不认 `_t.webp` 也不认 `files/`。）
 *
 * @param {Array} sources 文本来源（img / detail / detail_images / cover_images / contact_qr / …）
 * @returns {Array<string>} 去重后的 key 列表
 */
function collectMediaKeys(sources) {
  const keys = new Set();
  for (const src of (sources || [])) {
    if (!src) continue;
    const text = String(src);
    let m;
    MEDIA_PATH_RE.lastIndex = 0;
    while ((m = MEDIA_PATH_RE.exec(text)) !== null) keys.add(m[1]);
    MEDIA_RAW_RE.lastIndex = 0;
    while ((m = MEDIA_RAW_RE.exec(text)) !== null) keys.add(m[1]);
  }
  for (const key of Array.from(keys)) {
    if (key.indexOf('images/') !== 0) continue;
    if (key.indexOf('_t.') !== -1) continue;
    if (!IMG_EXT_RE.test(key)) continue;
    keys.add(key.replace(/\.[A-Za-z0-9]+$/, '_t.webp'));
  }
  return Array.from(keys);
}

/* ══════════════════════════════════════════════════════════════════════════════
   v7.22（S-24）：删掉图仓对象后，顺手失效**边缘缓存**
   ══════════════════════════════════════════════════════════════════════════════
   为什么：`/img/<key>` 与 `/files/<key>` 两条路由都带「1 年 immutable」并把整份响应
   `caches.default.put` 进了边缘缓存 —— 只 `bucket.delete(key)` 不会动缓存里那一份，
   已经彻底删掉的图（含误传的敏感图）还能被继续取出来。
   为什么这里用 **origin 字符串**而不是 request 对象：本文件的清理绝大多数是后台定时跑的
   （`maybeDailyCleanup` ← /api/track、/api/admin/login；`runRetentionCleanup` ← /api/cleanup；
   回收站到期 ← admin/recycle），它们**没有 request**。缓存键只要 origin + path，
   所以由调用方传 `opts.origin`（拿不到就传空 → 本段自动跳过，主流程完全不受影响）。
   ⚠ 与 `admin/global-cleanup.js` / `admin/cleanup-files.js` 里那两处**同一口径、同一限制**：
     ① 只清当前节点；② 浏览器端那份 1 年缓存清不掉（要失效只能换 key）。
   ⚠ 不计入 `meter`（不是 D1/R2 调用），也不抛错 —— 清缓存失败绝不影响删除计数与断点推进。 */

/** 从 opts 里取缓存用的 origin：`opts.origin` 或 `opts.request.url`（拿不到返回 ''） */
function cacheOriginOf(opts) {
  const raw = (opts && (opts.origin || (opts.request && opts.request.url))) || '';
  const s = String(raw || '').trim();
  if (!s) return '';
  try { return new URL(s).origin; } catch (e) { return ''; }
}

/** 尽力删掉这几个 key 的边缘缓存（`/img/` 与 `/files/` 两条路由）；无 origin 直接返回。
 *  入参容错：origin、完整 URL（如 `request.url`）、空值都收 —— 内部统一归一成 origin。 */
async function purgeEdgeCache(origin, keys) {
  const o = cacheOriginOf({ origin: origin });
  if (!o || !Array.isArray(keys) || !keys.length) return;
  try {
    if (typeof caches === 'undefined' || !caches || !caches.default) return; /* 本地/测试环境无 Cache API */
    for (const key of keys) {
      for (const p of ['/img/', '/files/']) {
        try { await caches.default.delete(o + p + key); } catch (e) { /* 单条失败不影响其余 */ }
      }
    }
  } catch (e) { /* 缓存 API 不可用 → 静默跳过（对象已经删了就是删了） */ }
}

/**
 * 批量彻底删掉 N 条资源（products + 派生行 + 图仓文件）—— **全站唯一一份删除序列**。
 * `purgeOneProduct`（单条，回收站手动彻底删）就是它的 `ids=[id]` 薄包装。
 *
 * 顺序不要改：
 *   ① 先取图仓源（删行之后就查不到了）
 *   ② 删表（products / product_variants / stats 一条 batch；resource_bindings / code_issues 各自 try/catch）
 *   ③ **最后**清图仓 —— 引用核对（buildContentText）要看到"这张图别人还在不在用"
 *
 * @param {object} env Workers 环境
 * @param {Array<number>} ids 资源 id 列表
 * @param {object|null} meter 调用次数预算（可空 = 不记账）
 * @param {string} [origin] v7.22（S-24）：站点 origin —— 有它才会在删掉图仓对象后清边缘缓存（没有就跳过）
 * @returns {Promise<{ok:boolean, purged:number, errors:Array<string>}>}
 */
async function purgeProductsBatch(env, ids, meter, origin) {
  const out = { ok: false, purged: 0, errors: [] };
  const list = (Array.isArray(ids) ? ids : []).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  if (!list.length) { out.ok = true; return out; }
  const spend = function (n) { if (meter) meter.spend(n == null ? 1 : n); };
  const ph = list.map(() => '?').join(',');

  /* ① 图仓源。v7.22（S-08）：补 cover_images / contact_qr / original_urls 三列（原来漏了 →
     这些字段里的图永远不删）；读失败**退回基础列集**再读一次（老库可能还没那三列）。 */
  const sources = [];
  spend(1);
  try {
    const rs = await env.DB.prepare(
      'SELECT p.img, p.detail, p.detail_images, p.detail_videos, p.cover_images, p.contact_qr, p.original_urls,'
      + ' v.img AS vimg, v.video AS vvideo, v."desc" AS vdesc, v.resource_content AS vrc'
      + ' FROM products p LEFT JOIN product_variants v ON v.product_id = p.id WHERE p.id IN (' + ph + ')'
    ).bind(...list).all();
    for (const r of ((rs && rs.results) || [])) {
      sources.push(r.img, r.detail, r.detail_images, r.detail_videos, r.cover_images, r.contact_qr, r.original_urls,
        r.vimg, r.vvideo, r.vdesc, r.vrc);
    }
  } catch (e0) {
    console.error('彻底删除资源：读图仓源失败（退回基础列再试）:', e0 && e0.message);
    spend(1);
    try {
      const rs = await env.DB.prepare(
        'SELECT p.img, p.detail, p.detail_images, p.detail_videos, v.img AS vimg, v.video AS vvideo, v."desc" AS vdesc, v.resource_content AS vrc'
        + ' FROM products p LEFT JOIN product_variants v ON v.product_id = p.id WHERE p.id IN (' + ph + ')'
      ).bind(...list).all();
      for (const r of ((rs && rs.results) || [])) {
        sources.push(r.img, r.detail, r.detail_images, r.detail_videos, r.vimg, r.vvideo, r.vdesc, r.vrc);
      }
    } catch (e1) { console.error('彻底删除资源：读图仓源失败（继续删行）:', e1 && e1.message); }
  }

  /* ② 删表：核心 3 张一次 batch（原子）；绑定/发码单独 try/catch（老库可能没有这两张表） */
  try {
    await batched(env, [
      env.DB.prepare('DELETE FROM products WHERE id IN (' + ph + ')').bind(...list),
      env.DB.prepare('DELETE FROM product_variants WHERE product_id IN (' + ph + ')').bind(...list),
      env.DB.prepare('DELETE FROM stats WHERE product_id IN (' + ph + ')').bind(...list)
    ], meter);
    out.purged = list.length;
  } catch (e2) {
    out.errors.push('删行失败: ' + ((e2 && e2.message) || ''));
    console.error('彻底删除资源：删行失败:', e2 && e2.message);
    return out;
  }
  spend(1);
  try { await env.DB.prepare('DELETE FROM resource_bindings WHERE product_id IN (' + ph + ')').bind(...list).run(); }
  catch (e3) { console.error('彻底删除资源：清除绑定失败（继续）:', e3 && e3.message); }
  spend(1);
  try { await env.DB.prepare('DELETE FROM code_issues WHERE product_id IN (' + ph + ')').bind(...list).run(); }
  catch (e4) { console.error('彻底删除资源：清除发码失败（继续）:', e4 && e4.message); }

  /* ③ 图仓清理必须放在删行之后（引用保护要看到「还有没有别人在用」） */
  const keys = collectMediaKeys(sources);
  if (keys.length) {
    try {
      spend(BUILD_CONTENT_OPS);
      /* v7.22（S-08）：引用核对统一走 buildContentText —— 覆盖 products 全部文本列（含
         cover_images / contact_qr / original_urls）+ product_variants + settings（公告/logo/二维码…）
         + 派生 `_t.webp`。核对失败（null）就一个都不删（宁可留着，绝不误删）。 */
      const text = await buildContentText(env);
      if (text === null) {
        console.error('彻底删除资源：引用核对失败，本次不删任何图仓对象（留给孤儿清扫重试）');
      } else {
        const bucket = env.IMAGE_BUCKET;
        if (bucket && typeof bucket.delete === 'function') {
          let deleted = 0;
          const goneKeys = []; /* v7.22（S-24）：真删成功的 key，出循环后统一清边缘缓存 */
          for (const key of keys) {
            if (text.indexOf(key) !== -1) continue;   /* 还被别处引用：坚决不删 */
            if (deleted >= MEDIA_DELETE_MAX) break;   /* 预算内一次最多删这么多，剩下的留给孤儿清扫 */
            if (meter && meter.left() < 1) break;
            spend(1);
            try { await bucket.delete(key); deleted++; goneKeys.push(key); }
            catch (e5) { console.error('图仓删除失败 ' + key, e5 && e5.message); }
          }
          /* v7.22（S-24）：这几个对象已经不在桶里了，缓存里那份还在等 1 年 TTL → 顺手失效 */
          await purgeEdgeCache(origin, goneKeys);
        }
      }
    } catch (e6) { console.error('彻底删除资源：图仓清理异常（不影响删行）:', e6 && e6.message); }
  }
  out.ok = true;
  return out;
}

/**
 * 彻底删掉**一条资源**（products + 派生行 + 图仓文件）—— 全站唯一一份。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {number|string} productId 资源 id
 * @param {string} [origin] v7.22（S-24）：站点 origin —— 传了才会在删掉图仓对象后清边缘缓存
 * @returns {Promise<{ok:boolean, error:string}>} `ok:false` 时 `error` 是人话原因（调用方决定怎么报）
 */
export async function purgeOneProduct(env, productId, origin) {
  const id = Number(productId);
  if (!env || !env.DB) return { ok: false, error: '操作异常' };
  if (!id) return { ok: false, error: '数据失效' };
  try {
    const r = await purgeProductsBatch(env, [id], null, origin);
    if (r.ok) return { ok: true, error: '' };
    return { ok: false, error: r.errors.join('；') || '操作异常' };
  } catch (e) {
    return { ok: false, error: (e && e.message) || '操作异常' };
  }
}

/* ══════════════════════════════════════════════════════════════════════════════
   二、简单表清单（保留期到点整表按时间列删）—— 60 天
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 「按时间列滚动删除」的表清单 —— **想加新表就往这里加一行，不要在接口里另写 DELETE**。
 *
 * 说明几处容易被改错的：
 *   · `code_issues` 按 `issued_at` 一刀切（不带状态条件）：
 *       issued —— 60 天窗口已过，本来就不能兑换了；
 *       bound  —— 码的兑换资格 60 天后同样过期（unlock 的 in_window 判的就是 issued_at）；
 *                 **设备通行证不受影响**：它存在 resource_bindings（永久，60 天不清），
 *                 所以删这行不会让任何老客户掉线，也不会丢绑定记录；
 *       revoked—— 换码时被作废的历史码，同样按时间清。
 *       唯一副作用：码字符串 60 天后可以被重新生成（36^8 空间，撞车概率可忽略）。
 *   · `sessions`（v7.22 · S-21）：按 **`expires_at`** 清（不是 `created_at`）——
 *       会话续期只刷新 `expires_at`、`created_at` 永远是首次登录时刻，按它删会把「连续使用超过 60 天」
 *       的管理员会话踢掉强制重登。`expires_at` 是 `datetime('now', '+24 hours')` 同格式 UTC 文本（有索引
 *       `idx_sessions_expires`），清的是「过期已满 60 天」的废会话，语义不变、表数不变。
 *   · `client_errors` 按 **`last_at`**（v7.7 统一）：这张表是"同一个错反复出现只累加 cnt"，
 *       last_at 才是它"最近还在发生"的时间。
 *   · `external_goods`（采集库，v7.6 老板 12-23 拍板）：未发布(status='new')与已发布(status='used')
 *      一律按 60 天删，时间列是 `collected_at`。已知副作用：已发布商品对应的采集行被删后，
 *      该商品不再参与「源站列表消失 → 自动隐藏」联动（admin/external.js 依赖 used_product_id）；
 *      商品本身照常展示、可手动上下架。
 *   · `products` / `categories` / `admin_users` **不在这里** —— 它们不是"整表按时间删"，要联动清图仓/
 *      派生行/摘 cid 与 parent_id/转归属，由回收站那四个小片负责（免得两条路两种删法）。
 *   · `uploads` 台账（v7.22 · Q5 起也是 60 天）**故意不放进这个数组**：这张表是"用到才建"的，
 *      塞进批量 DELETE 会让整条 batch 因 `no such table` 回滚 → 9 张表一起删不掉。
 *      它在 `sliceSimple` 里用单独一条 try/catch 的语句清（见那里的说明）。
 *   ⚠ 另一条硬口径：`dev/tools/spec-metrics.cjs` 的「保留期清理表数 = 12」= 这个数组的 9 张 +
 *     回收站 3 张（products/categories/admin_users）。**往这个数组加表要同步重拍那个数字 + 规范 §9.1.1**；
 *     本轮的 uploads 走单独语句，所以那两处都不用动。
 */
const SIMPLE_TABLES = [
  { name: 'stats', dateCol: 'created_at' },
  /* v7.22（S-21）：sessions 按过期时间清（续期只改 expires_at，按 created_at 会踢掉长期活跃会话） */
  { name: 'sessions', dateCol: 'expires_at' },
  { name: 'login_attempts', dateCol: 'last_attempt' },
  { name: 'code_issues', dateCol: 'issued_at' },
  { name: 'audit_log', dateCol: 'created_at' },
  { name: 'admin_logins', dateCol: 'created_at' },
  { name: 'web_vitals', dateCol: 'created_at' },
  { name: 'client_errors', dateCol: 'last_at' },
  { name: 'external_goods', dateCol: 'collected_at' }
];

/* ══════════════════════════════════════════════════════════════════════════════
   三、存储报告（水位数据）+ 冷归档 + 全库水位护栏
   ══════════════════════════════════════════════════════════════════════════════ */

/** 各表的「每行大约多少字节」估算表（D1 水位口径，见 estimateD1Bytes）。
 *  为什么是估算：D1 没有 `dbstat` 之类的接口，逐表逐列 `SUM(LENGTH(col))` 又太贵（每次几十次查询）。
 *  所以：**真正吃存储的两张表用真实字节**（fav_spaces 的 data、external_goods 的详情 HTML 等），
 *  其余表按行数 × 均值估算。估算偏保守（宁可早提醒）。 */
const TABLE_ROW_BYTES = {
  stats: 120,
  sessions: 160,
  login_attempts: 120,
  code_issues: 160,
  audit_log: 150,
  admin_logins: 120,
  web_vitals: 140,
  client_errors: 2600,
  uploads: 140,
  resource_bindings: 220,
  external_platforms: 600,
  admins: 300,
  admin_users: 300,
  categories: 200,
  product_variants: 900,
  products: 1800,
  settings: 400,
  fav_links: 140,
  fav_shares: 900
};
const TABLE_ROW_BYTES_DEFAULT = 200;

/** 估算当前 D1 用量（字节）。口径：`fav_spaces.data` 真实字节 + `external_goods` 真实字节
 *  + 其余各表「行数 × 每行均值」（fav_spaces / external_goods 不重复计行）。 */
function estimateD1Bytes(report) {
  if (!report || !report.tables) return 0;
  let total = 0;
  if (report.fav && report.fav.length > 1) total += Number(report.fav[1]) || 0;
  if (report.ext && report.ext.length > 1) total += Number(report.ext[1]) || 0;
  const tables = report.tables || {};
  for (const name of Object.keys(tables)) {
    if (name === 'fav_spaces' || name === 'external_goods') continue;  /* 已按真实字节算过 */
    const n = Number(tables[name]) || 0;
    if (!n) continue;
    total += n * (TABLE_ROW_BYTES[name] || TABLE_ROW_BYTES_DEFAULT);
  }
  return total;
}

/** 把「所有表的行数 + fav/ext 字节」拼成**一条** SQL（21 个标量子查询，只花 1 次调用）。 */
function countsSql(names, withExtBytes) {
  const parts = names.map((n) => '(SELECT COUNT(*) FROM "' + n + '") AS "' + n + '"');
  if (names.indexOf('fav_spaces') !== -1) {
    parts.push('(SELECT COALESCE(SUM(LENGTH(data)), 0) FROM fav_spaces) AS "__fav_b"');
  }
  if (withExtBytes && names.indexOf('external_goods') !== -1) {
    parts.push('(SELECT COALESCE(SUM(COALESCE(LENGTH("detail_html"), 0) + COALESCE(LENGTH("detail_media"), 0)'
      + ' + COALESCE(LENGTH("descr"), 0) + COALESCE(LENGTH("cover"), 0)), 0) FROM external_goods) AS "__ext_b"');
  }
  return 'SELECT ' + parts.join(', ');
}

/**
 * 存储报告（护栏第一步）：各表行数 + fav_spaces 行数/字节 + external_goods 行数/字节 + fav-cold 对象数
 * + `bindingsByVariant`（v7.41 · LG-08：按类型聚合的绑定数 `[{ variantId, count }]`，降序 LIMIT 20；
 *   表不存在/查询失败为 null），写进 `settings.storage_report`。
 * 正常 5 次 D1/R2 调用，v7.41 起 +1（bindingsByVariant）= 6（原来是 21 张表逐个 COUNT ≈ 25 次）。
 *
 * @param {object} env Workers 环境
 * @param {object|null} meter 调用次数预算
 * @returns {Promise<object|null>} 写进 settings 的那份 report（失败返回 null）
 */
async function writeStorageReport(env, meter) {
  const spend = function (n) { if (meter) meter.spend(n == null ? 1 : n); };
  try {
    spend(1);
    const tr = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    const names = ((tr && tr.results) || [])
      .map((r) => String((r && r.name) || ''))
      .filter((n) => n && n.indexOf('sqlite_') !== 0);
    if (!names.length) return null;

    let row = null;
    spend(1);
    try { row = await env.DB.prepare(countsSql(names, true)).first(); }
    catch (e1) {
      /* 老库 external_goods 缺列（descr/cover 等，都是后补列）→ 退回不带字节估算的那条 */
      spend(1);
      try { row = await env.DB.prepare(countsSql(names, false)).first(); }
      catch (e2) { console.error('storage_report 统计失败:', e2 && e2.message); return null; }
    }
    if (!row) return null;

    const counts = {};
    for (const n of names) counts[n] = Number(row[n]) || 0;
    const fav = [counts.fav_spaces || 0, Number(row.__fav_b) || 0];
    const ext = [counts.external_goods || 0, Number(row.__ext_b) || 0];

    /* fav-cold（R2/KV 冷归档）对象数/字节：只扫一页，别每次全量（S-07 要的计量，代价 1 次 list） */
    let favCold = null;
    const bucket = env.IMAGE_BUCKET;
    if (bucket && typeof bucket.list === 'function') {
      spend(1);
      try {
        const r = await bucket.list({ prefix: ARCHIVE_PREFIX, limit: COLD_PAGE_LIMIT });
        const isKV = typeof bucket.getWithMetadata === 'function';
        const list = (isKV ? (r && r.keys) : (r && r.objects)) || [];
        let bytes = 0;
        if (!isKV) for (const o of list) bytes += Number((o && o.size) || 0);
        const truncated = isKV ? !(r && r.list_complete) : !!(r && r.truncated);
        favCold = { count: list.length, bytes: bytes, bytesKnown: !isKV, capped: !!truncated };
      } catch (eC) { favCold = null; }
    }

    /* v7.41（LG-08）：按类型（variant）聚合绑定数 ——「每类型绑定数」（原 S-15：report 明细里没有它，
       无上限类型被灌到硬顶时后台只能在绑定清单里翻）。字段：report.bindingsByVariant = [{ variantId:number, count:number }]，
       按 count 降序、LIMIT 20（热点类型优先）；resource_bindings 是懒建表（ensureBindingsTable）——不存在/查询失败
       一律给 null，绝不让整份报告失败。counts 来自 sqlite_master 枚举，表在才会去查（省一次必然报错的调用）。 */
    let bindingsByVariant = null;
    if (counts.resource_bindings > 0) {
      spend(1);
      try {
        const br = await env.DB.prepare(
          'SELECT variant_id AS variantId, COUNT(*) AS count FROM resource_bindings GROUP BY variant_id ORDER BY count DESC, variant_id ASC LIMIT 20'
        ).all();
        bindingsByVariant = ((br && br.results) || []).map((x) => ({ variantId: Number(x.variantId) || 0, count: Number(x.count) || 0 }));
      } catch (eB) { bindingsByVariant = null; }
    }

    /* v7.8：北京时间统一走 _utils.js 的 bjNow() */
    /* v7.41（LG-08）：report 新增 `bindingsByVariant` = [{ variantId, count }]（按绑定数降序、LIMIT 20）——
       字段说明见上方。多花 1 次 D1 查询（仅当 resource_bindings 表存在时），预算 cost 同步 5 → 6。 */
    const report = { at: bjNow(), tables: counts, fav: fav, ext: ext, favCold: favCold, bindingsByVariant: bindingsByVariant };
    report.estBytes = estimateD1Bytes(report);

    spend(1);
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage_report', ?)")
      .bind(JSON.stringify(report)).run();
    return report;
  } catch (eR) {
    console.error('storage_report 生成失败（继续）:', eR && eR.message);
    return null;
  }
}

/** 单个空间归档后的标记串（写成函数是为了和 _lib.js 里的判定字面量对得上：都叫 `_archived`）。 */
function archivedMark() { return ARCHIVED_MARK; }

/**
 * 冷归档：把沉睡很久的收藏空间的 data 搬进 R2（`fav-cold/<gid>.json`，明文 JSON）。
 *
 * 顺序：**先 put 成功、再改行**。反过来（先改行后 put）一旦 put 失败，那一行的正文就没了。
 * v7.22（S-06）：改行用 **条件更新**
 *     `UPDATE fav_spaces SET data = ? WHERE id = ? AND data = ?`（第三参 = 刚才读到的旧原文）
 *   —— 用户在这中间保存过新内容时，0 行命中 → **跳过（不覆盖用户新内容）**，并把刚 put 的
 *   那份旧拷贝 best-effort 删掉（它已经不被任何行引用了）。
 *   原来是无条件 `UPDATE ... WHERE id = ?`：归档把用户刚保存的新收藏直接覆盖成 `{"_archived":1}`，
 *   R2 里那份还是旧的 → 下次还原出旧内容，静默丢新改动。
 *
 * @param {object} env Workers 环境（要 env.DB / env.IMAGE_BUCKET）
 * @param {{limit?:number, favBytes?:number, meter?:object}} [opts]
 * @returns {Promise<{ok:boolean, scanned:number, archived:number, errors:string[], reason:string}>}
 */
export async function archiveColdSpaces(env, opts) {
  const out = { ok: false, scanned: 0, archived: 0, errors: [], reason: '' };
  if (!env || !env.DB) { out.reason = 'no-db'; return out; }
  const bucket = env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.put !== 'function') { out.reason = 'no-bucket'; return out; }

  const o = opts || {};
  const meter = o.meter || null;
  const limit = Math.max(1, Number(o.limit) || ARCHIVE_PER_RUN);

  /* last_seen_at 存的是**北京时间的字符串**（见 _lib.js 的 bjNow）——所以截止串也必须用 bjNow(-365)，
     拿 UTC 的 datetime('now') 去比会差 8 小时（边界那一天的行会被误判/漏判）。 */
  const cutoff = bjNow(-ARCHIVE_DAYS);

  let rows = [];
  if (meter) meter.spend(1);
  try {
    const r = await env.DB.prepare(
      "SELECT id, data FROM fav_spaces WHERE last_seen_at < ? AND data NOT LIKE '%\"_archived\"%' ORDER BY last_seen_at ASC LIMIT ?"
    ).bind(cutoff, limit).all();
    rows = (r && r.results) || [];
  } catch (e) {
    /* v7.22：收藏表是「用到才建」的（全新库/还没人用收藏时 fav_spaces 不存在）——
       没有这张表 = 没有可归档的行，不是故障；否则分片会永远卡在 archive 片、当日清理做不完。 */
    if (/no such table/i.test(String((e && e.message) || ''))) { out.ok = true; return out; }
    out.reason = 'query-failed';
    out.errors.push('查询候选失败: ' + ((e && e.message) || ''));
    console.error('冷归档：查询候选失败:', e && e.message);
    return out;
  }
  out.scanned = rows.length;
  if (!rows.length) { out.ok = true; return out; }

  /* 并发 ≤10：R2 put 是网络调用，串行 1000 个会超时；但完全并发又会同时打穿 R2 的速率限制。
     每 10 个一批、批内 Promise.all、批间串行 —— 顺序确定、日志好读，失败也只影响自己那条。 */
  const marked = [];
  const oldRaw = new Map();   /* id → 刚读到的旧原文（条件更新的条件） */
  for (let i = 0; i < rows.length; i += 10) {
    const chunk = rows.slice(i, i + 10);
    await Promise.all(chunk.map(async (r) => {
      const id = String((r && r.id) || '');
      const raw = String((r && r.data) == null ? '' : r.data).trim();
      /* 空 / 空壳 / 解析不了 / 已归档 —— 一律跳过（不动它，留给人工看或下一次） */
      if (!id || !raw || raw === '{}') return;
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { return; }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      if (parsed._archived) return;

      const key = ARCHIVE_PREFIX + id + '.json';
      try {
        /* 不调 recordUpload（uploads 台账只记用户上传，见 dev/tests/upload-ledger.cjs 的 NON_UPLOAD_EXEMPT 白名单）：
           这里写的是系统冷归档 fav-cold/<gid>.json，不是用户上传；它也不会被「清理无用文件」误删
           （global-cleanup.js 的候选正则只认 images|videos|files/YYYY/MM/<uuid>.<ext>，fav-cold/ 前缀不进候选）。 */
        if (meter) meter.spend(1);
        await bucket.put(key, raw);
      } catch (eP) {
        out.errors.push(id + ' put: ' + ((eP && eP.message) || ''));
        console.error('冷归档：写入 R2 失败（跳过该行）', key, eP && eP.message);
        return;
      }
      oldRaw.set(id, raw);
      marked.push(id);
    }));
  }
  if (!marked.length) { out.ok = true; return out; }

  /* 回写归档标记：**条件更新**（旧原文当条件），一次 batch 提交 */
  let results = [];
  try {
    const stmts = marked.map((id) => env.DB.prepare('UPDATE fav_spaces SET data = ? WHERE id = ? AND data = ?')
      .bind(archivedMark(), id, oldRaw.get(id)));
    results = await batched(env, stmts, meter);
  } catch (eU) {
    /* 这一批没改成功 → 这些行 data 还是原文（多了 R2 一份拷贝，无害）；下一轮还会再搬一次，最终一致。 */
    out.errors.push('mark: ' + ((eU && eU.message) || ''));
    console.error('冷归档：回写归档标记失败（R2 已写入，D1 原文保留）:', eU && eU.message);
    out.ok = true;
    return out;
  }

  const conflict = [];
  for (let i = 0; i < marked.length; i++) {
    const changed = Number((results && results[i] && results[i].meta && results[i].meta.changes) || 0);
    if (changed > 0) out.archived++;
    else conflict.push(marked[i]);
  }
  /* 0 行命中 = 这一行在「读 → put → 写」之间被并发改过（多半是用户刚 save 了新内容）。
     我们刚 put 的那份是**旧内容**，已经没有任何行指着它 → best-effort 删掉，不留孤儿。
     注意：只有当这一行现在已经不是归档标记时才删（否则说明另一次归档正在用它）。 */
  if (conflict.length) {
    try {
      if (!meter || meter.canSpend(1 + conflict.length)) {
        if (meter) meter.spend(1);
        const ph = conflict.map(() => '?').join(',');
        const rs = await env.DB.prepare('SELECT id, data FROM fav_spaces WHERE id IN (' + ph + ')').bind(...conflict).all();
        const stillArchived = new Set();
        for (const r of ((rs && rs.results) || [])) {
          if (String(r.data || '').indexOf('"_archived"') !== -1) stillArchived.add(String(r.id));
        }
        for (const id of conflict) {
          if (stillArchived.has(id)) continue;
          if (meter) meter.spend(1);
          try { await deleteFavColdObject(env, id); } catch (eD) { /* best-effort */ }
        }
      }
    } catch (eC) { console.error('冷归档：处理并发冲突失败（不影响已归档的那些）:', eC && eC.message); }
  }
  out.ok = true;
  return out;
}

/**
 * 每日存储护栏（v7.22 · S-10 起是「**全库**水位」）：
 *   估算 D1 用量 = fav_spaces.data 字节 + external_goods 字节 + 其余各表行数×均值（见 estimateD1Bytes）
 *   70% 提醒 / 85% 严重（分母 = `D1_FREE_TOTAL`，可被 env 覆盖）
 *   · 每次都写 settings.storage_alert（当前快照，后台「信息中心」/体检读取）
 *   · 只有**跨档那一刻**才往 client_errors 写一条提醒（kind='custom'，后台「前端报错」页可见）
 *   ⚠ 冷归档不再是本函数顺手做的 —— 它是 `archive` 小片（同一个每日轮转里先跑），
 *     否则这里一归档就把单次调用预算撑爆（S-05）。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {object|null} report storage_report（为空则去 settings 里读一次）
 * @param {object} [meter] 调用次数预算
 * @returns {Promise<object>}
 */
export async function runFavStorageGuard(env, report, meter) {
  const out = {
    level: 'ok', d1Bytes: 0, pct: 0, favBytes: 0, favRows: 0,
    warnBytes: 0, critBytes: 0, archiveBytes: 0, archived: 0, alerted: false, favCold: null
  };
  if (!env || !env.DB) return out;
  const spend = function (n) { if (meter) meter.spend(n == null ? 1 : n); };
  try {
    /* 阈值可被 env 覆盖（本地测试把 500MB 的 70%/85% 缩成几百字节才测得动）
       v7.41（LG-07）：归档/严重线 = `env.FAV_ARCHIVE_BYTES`，**默认保持现行为 = D1_FREE_TOTAL 的 85%**
       （500MB × 0.85 = 425MB）。冷归档的目标桶就是 `env.IMAGE_BUCKET` 本身（见 archiveColdSpaces），
       **但线上这只桶是 KV（免费 1GB）还是 R2（免费 10GB）至今未确认**（v7.41 报告 §3.4 / §11.1 第 7 项）：
         · 若确认是 R2（10GB）：建议把 env.FAV_ARCHIVE_BYTES 调到按桶容量算的线（如 5GB 的 85%），本函数与
           save.js 的 85% 软水位都不用改代码；冷归档对象仍写同一只桶。
         · 若确认是 KV（1GB）：D1 水位 425MB 时 KV 仍有富余，默认值可用；但 KV 写入/列举额度更紧，别调大。
       只认正数：env 写错/写 0 一律回落默认，不会把阈值变成 0 导致天天报严重。 */
    const warnBytes = Number(env.FAV_WARN_BYTES) > 0 ? Number(env.FAV_WARN_BYTES) : Math.round(D1_FREE_TOTAL * 0.70);
    const critBytes = Number(env.FAV_ARCHIVE_BYTES) > 0 ? Number(env.FAV_ARCHIVE_BYTES) : Math.round(D1_FREE_TOTAL * 0.85);

    let rep = report || null;
    if (!rep) {
      spend(1);
      try {
        const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'storage_report'").first();
        if (row && row.value) rep = JSON.parse(row.value);
      } catch (eR) { rep = null; }
    }
    const favBytes = rep && rep.fav ? (Number(rep.fav[1]) || 0) : 0;
    const favRows = rep && rep.fav ? (Number(rep.fav[0]) || 0) : 0;
    const d1Bytes = estimateD1Bytes(rep);
    const pct = d1Bytes / D1_FREE_TOTAL * 100;
    const level = d1Bytes >= critBytes ? 'crit' : (d1Bytes >= warnBytes ? 'warn' : 'ok');
    out.level = level;
    out.d1Bytes = d1Bytes;
    out.pct = Math.round(pct * 10) / 10;
    out.favBytes = favBytes;
    out.favRows = favRows;
    out.warnBytes = warnBytes;
    out.critBytes = critBytes;
    out.archiveBytes = critBytes;
    out.favCold = (rep && rep.favCold) || null;

    /* 上一档水位（用于「跨档那一刻才提醒」）——读不到就当空（第一次会写一条，这是对的） */
    let prevLevel = '';
    spend(1);
    try {
      const prev = await env.DB.prepare("SELECT value FROM settings WHERE key = 'storage_alert'").first();
      if (prev && prev.value) {
        try { prevLevel = String((JSON.parse(prev.value) || {}).level || ''); } catch (e) { prevLevel = ''; }
      }
    } catch (e) { prevLevel = ''; }

    /* 总是写回当前快照（不管 ok/warn/crit）—— 运维/前端要能随时看到"现在多少、阈值多少" */
    spend(1);
    try {
      const payload = {
        at: bjNow(),
        level: level,
        d1Bytes: d1Bytes,
        pct: out.pct,
        favBytes: favBytes,
        favRows: favRows,
        warnBytes: warnBytes,
        critBytes: critBytes,
        archiveBytes: critBytes,
        archived: 0,
        favCold: out.favCold,
        tables: (rep && rep.tables) || {}
      };
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('storage_alert', ?)")
        .bind(JSON.stringify(payload)).run();
    } catch (eS) { console.error('storage_alert 写入失败（继续）:', eS && eS.message); }

    /* 提醒：只有非 ok 且档位变了才写一条（同档不重复；从 crit 回到 warn 也是一次新跨档 → 会再写一条，
       这是对的：说明确实退了一档）。从非 ok 回到 ok 只更新 storage_alert，不写红字。 */
    if (level !== 'ok' && level !== prevLevel) {
      spend(1);
      try {
        /* 体积按量级挑单位：≥1MB 用 MB（生产常态），不足 1MB 用 KB ——
           否则阈值被 env 压到几百字节做测试时会印出「0 MB」这种读不出信息的字。 */
        const sz = function (n) { return n >= 1048576 ? (Math.round(n / 1048576 * 10) / 10) + ' MB' : Math.round(n / 1024) + ' KB'; };
        const p = out.pct >= 1 ? Math.round(out.pct) : (Math.round(out.pct * 100) / 100);
        const msg = ('【提醒】云空间占用已达 ' + p + '%（估算 ' + sz(d1Bytes) + '，提醒线 ' + sz(warnBytes)
          + ' / 严重线 ' + sz(critBytes) + '；收藏空间 ' + sz(favBytes)
          + '，冷归档 ' + (out.favCold ? out.favCold.count : 0) + ' 个）').slice(0, 200);
        await env.DB.prepare(
          "INSERT INTO client_errors (kind, msg, page, ua, ip_hash, cnt) VALUES ('custom', ?, '/api/_cleanup', 'system', '', 1)"
        ).bind(msg).run();
        out.alerted = true;
      } catch (eA) { console.error('存储护栏提醒写入 client_errors 失败（不影响清理）:', eA && eA.message); }
    }
  } catch (e) {
    console.error('收藏存储护栏异常（不影响清理主流程）:', e && e.message);
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════════════════════
   四、每日清理的 12 个「小片」（每片自己声明最坏调用次数，预算不够就留到下次）
   ══════════════════════════════════════════════════════════════════════════════ */

/** 累计器：`recycled` 结构与 purgeExpiredRecycle 的返回一致（老调用方/接口读这几个字段） */
function ensureRecycled(summary) {
  if (!summary.recycled) {
    summary.recycled = { products: 0, categories: 0, adminUsers: 0, announcements: 0, errors: [] };
  }
  return summary.recycled;
}

/** 写一个游标（settings 里的小键）。空值 = 翻到末尾，不用写（省一次调用）。 */
async function saveCursor(env, key, next, meter) {
  const val = String(next || '');
  if (!val) return;
  if (meter) meter.spend(1);
  try {
    await env.DB.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key, val).run();
  } catch (e) { console.error('清理游标写入失败（下次会重扫同一段）:', e && e.message); }
}

/* 1) 简单表 9 张（一次 batch）+ uploads 台账（单独一条）
   v7.41（LG-06）：**每条 DELETE 都上 LIMIT 1000**（原来 9 条都是无 LIMIT 的整表 DELETE，积压大时可能撞 D1
   单语句执行上限）。写法用 `WHERE rowid IN (SELECT rowid FROM t WHERE <col> < ... LIMIT 1000)` ——
   SQLite 默认编译不带 SQLITE_ENABLE_UPDATE_DELETE_LIMIT，`DELETE ... LIMIT` 会语法错，这种写法哪儿都能跑。
   删除行数 === 1000 ⇒ 这张表这一片「可能还没删完」→ 本轮 slice 不算完成（ctx.failed=true，断点仍停在
   simple 片，下一轮触发接着删；其它表这轮大概率已经删到 0 行，重复跑不花额外代价）。
   只有整轮所有片都成功才会写 `last_cleanup_date`（口径不变：部分完成不算今天已清）。 */
const SIMPLE_DELETE_LIMIT = 1000;

async function sliceSimple(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;

  meter.spend(1);
  const exist = await tableSet(env);
  if (!exist) {
    ctx.failed = true;
    summary.errors.push('simple: 读不到表清单');
    return;
  }

  const stmts = [];
  const names = [];
  for (const t of SIMPLE_TABLES) {
    if (!exist.has(t.name)) continue;
    /* v7.41（LG-06）：加 LIMIT 1000（子查询取 rowid，兼容所有 SQLite 编译选项） */
    stmts.push(env.DB.prepare(
      'DELETE FROM ' + t.name + ' WHERE rowid IN (SELECT rowid FROM ' + t.name + ' WHERE ' + t.dateCol + ' < ' + expiredExpr() + ' LIMIT ' + SIMPLE_DELETE_LIMIT + ')'
    ));
    names.push(t.name);
  }
  const pending = [];   /* 本轮撞到 1000 行上限、还没删完的表（下一轮从同片继续） */
  if (stmts.length) {
    try {
      /* v7.22（S-05）：9 条 DELETE 合成**一次 batch**（1 次调用）—— 原来 9 张表逐个 run = 9 次 */
      const res = await batched(env, stmts, meter);
      for (let i = 0; i < names.length; i++) {
        const n = Number((res && res[i] && res[i].meta && res[i].meta.changes) || 0);
        summary.deleted[names[i]] = n;
        if (n >= SIMPLE_DELETE_LIMIT) pending.push(names[i]);
      }
    } catch (e) {
      ctx.failed = true;
      summary.errors.push('simple: ' + ((e && e.message) || ''));
      console.error('60 天清理：简单表批量删除失败:', e && e.message);
    }
  }

  /* uploads 台账（v7.22 · Q5：60 天）。表可能不存在（没上传过/老库）→ 单独一条 try/catch，
     绝不塞进上面的 batch（那样一条 no such table 会把 9 张表一起回滚掉）。
     v7.41（LG-06）：同样上 LIMIT 1000 + 撞上限记 pending（与上面 9 张表同一口径）。 */
  meter.spend(1);
  if (exist.has('uploads')) {
    try {
      const r = await env.DB.prepare(
        'DELETE FROM uploads WHERE rowid IN (SELECT rowid FROM uploads WHERE created_at < ' + expiredExpr() + ' LIMIT ' + SIMPLE_DELETE_LIMIT + ')'
      ).run();
      const n = Number((r && r.meta && r.meta.changes) || 0);
      summary.deleted.uploads = n;
      if (n >= SIMPLE_DELETE_LIMIT) pending.push('uploads');
    } catch (e) {
      summary.deleted.uploads = -1;
      summary.errors.push('uploads: ' + ((e && e.message) || ''));
    }
  } else {
    summary.deleted.uploads = 0;
  }

  /* v7.41（LG-06）：有表撞到 1000 行上限 → 这一片还没做完：不算完成、不推进断点（cleanup_progress.idx 仍停在 simple），
     下一次触发（10 分钟进程内节流后）继续删同一片，直到全部表 < 1000 行才继续后面的片。 */
  if (pending.length) {
    ctx.failed = true;
    summary.errors.push('simple: 单次上限 ' + SIMPLE_DELETE_LIMIT + ' 行，' + pending.join('/') + ' 仍有到期行，下一轮继续');
  }
}

/* 2) 收藏链接/旧快照冗余（v7.22 · S-02 + Q7） */
async function sliceFavOrphans(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;

  /* ① 孤儿 fav_links：space_id 在 fav_spaces 里已经查不到了（空间行被删/回收）→ 占着行没有意义 */
  meter.spend(1);
  try {
    const r = await env.DB.prepare('DELETE FROM fav_links WHERE space_id NOT IN (SELECT id FROM fav_spaces)').run();
    summary.deleted.fav_links = Number((r && r.meta && r.meta.changes) || 0);
  } catch (e) {
    const m = String((e && e.message) || '');
    if (/no such table/i.test(m)) summary.deleted.fav_links = 0;
    else { summary.deleted.fav_links = -1; summary.errors.push('fav_links: ' + m); ctx.failed = true; }
  }

  /* ② 旧快照表 fav_shares（Q7：旧 POST /api/fav/share 已冻结写入，历史行 60 天后清掉）。
        表可能已经不存在（线上按 Q7 DROP 过）→ 独立 try/catch，不连累上面那条。 */
  meter.spend(1);
  try {
    const r = await env.DB.prepare('DELETE FROM fav_shares WHERE created_at < ' + expiredExpr()).run();
    summary.deleted.fav_shares = Number((r && r.meta && r.meta.changes) || 0);
  } catch (e) {
    const m = String((e && e.message) || '');
    if (/no such table/i.test(m)) summary.deleted.fav_shares = 0;
    else { summary.deleted.fav_shares = -1; summary.errors.push('fav_shares: ' + m); ctx.failed = true; }
  }
}

/* 3) 空壳收藏空间回收（每次 ≤20 行；被 fav_links 引用的不删） */
async function sliceReclaim(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;

  meter.spend(1);
  let rows = [];
  try {
    const rs = await env.DB.prepare(
      "SELECT id FROM fav_spaces WHERE (data = '' OR data = '{}' OR data IS NULL) AND last_seen_at < datetime('now', '-1 day')"
      + " AND NOT EXISTS (SELECT 1 FROM fav_links WHERE space_id = fav_spaces.id) LIMIT " + FAV_RECLAIM_MAX
    ).all();
    rows = (rs && rs.results) || [];
  } catch (e) {
    const m = String((e && e.message) || '');
    if (!/no such table/i.test(m)) { summary.errors.push('reclaim: ' + m); ctx.failed = true; }
    return;
  }
  if (!rows.length) return;

  meter.spend(1);
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => '?').join(',');
  try {
    const d = await env.DB.prepare(
      'DELETE FROM fav_spaces WHERE id IN (' + ph + ') AND NOT EXISTS (SELECT 1 FROM fav_links WHERE space_id = fav_spaces.id)'
    ).bind(...ids).run();
    summary.favSpaces = Number((d && d.meta && d.meta.changes) || 0);
  } catch (eD) {
    summary.errors.push('reclaim-delete: ' + ((eD && eD.message) || ''));
    ctx.failed = true;
    return;
  }
  /* 这些行是**空壳**（data=''/'{}'/NULL），而冷归档只搬非空 data（archiveColdSpaces 会跳过空与 '{}'）
     → 它们不会有 fav-cold 对象。其它删 fav_spaces 行的路径（save.js 的空空间回收）已经自己删对象。 */
}

/* 4) 冷归档（每次 ≤8 个） */
async function sliceArchive(env, ctx) {
  const arch = await archiveColdSpaces(env, { limit: ARCHIVE_PER_RUN, meter: ctx.meter });
  ctx.summary.archived = Number(ctx.summary.archived || 0) + Number((arch && arch.archived) || 0);
  if (arch && arch.errors && arch.errors.length) {
    ctx.summary.errors.push.apply(ctx.summary.errors, arch.errors.slice(0, 3));
  }
  if (arch && arch.reason === 'query-failed') {
    ctx.failed = true;
    ctx.summary.errors.push('archive: 候选查询失败');
  }
}

/* 5) 冷归档桶的孤儿对象清扫（还原后/行删后留下的对象；每次 ≤4 个，且必须 >24h） */
async function sliceColdSweep(env, ctx) {
  const meter = ctx.meter;
  const bucket = env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.list !== 'function') return;
  const isKV = typeof bucket.getWithMetadata === 'function';

  meter.spend(1);
  let cur = '';
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'cold_sweep_cursor'").first();
    cur = r && r.value ? String(r.value) : '';
  } catch (e) { cur = ''; }

  meter.spend(1);
  let objs = [];
  let next = '';
  try {
    const opt = { prefix: ARCHIVE_PREFIX, limit: COLD_PAGE_LIMIT };
    if (cur) opt.cursor = cur;
    const r = await bucket.list(opt);
    if (isKV) {
      objs = ((r && r.keys) || []).map((k) => ({ key: String((k && k.name) || ''), uploaded: 0 }));
      next = (r && r.list_complete) ? '' : String((r && r.cursor) || '');
    } else {
      objs = ((r && r.objects) || []).map((o) => ({
        key: String((o && o.key) || ''),
        uploaded: (o && o.uploaded) ? new Date(o.uploaded).getTime() : 0
      }));
      next = (r && r.truncated) ? String((r && r.cursor) || '') : '';
    }
  } catch (e) {
    console.error('冷归档清扫：列桶失败（跳过本轮）:', e && e.message);
    return;
  }

  if (!objs.length) { await saveCursor(env, 'cold_sweep_cursor', next, meter); return; }

  /* 「仍然指着归档正文」的空间 id 集合 —— **必须全量取**，少一个就会误删那一行的正文 */
  meter.spend(1);
  let keep = null;
  try {
    const r = await env.DB.prepare("SELECT id FROM fav_spaces WHERE data LIKE '%\"_archived\"%'").all();
    keep = new Set(((r && r.results) || []).map((x) => String(x.id)));
  } catch (e) {
    /* 读不到（表不存在/库报错）→ 本轮一个都不删（保守） */
    console.error('冷归档清扫：读取归档行失败（本轮不删任何对象）:', e && e.message);
    return;
  }

  const nowMs = Date.now();
  const orphans = [];
  for (const o of objs) {
    if (!o.key || o.key.indexOf(ARCHIVE_PREFIX) !== 0) continue;
    const id = o.key.slice(ARCHIVE_PREFIX.length).replace(/\.json$/i, '');
    if (!id || keep.has(id)) continue;
    /* 没有上传时间（KV 列不出来）/ 太新：不敢删 —— 可能归档刚 put 完、行还没回写 */
    if (!o.uploaded || (nowMs - o.uploaded) < COLD_GRACE_MS) continue;
    orphans.push(o.key);
    if (orphans.length >= COLD_DELETE_MAX) break;
  }
  for (const k of orphans) {
    if (meter.left() < 2) break;   /* 留 1 次给游标写 */
    meter.spend(1);
    try { await bucket.delete(k); } catch (e) { console.error('冷归档清扫：删除失败 ' + k, e && e.message); }
  }
  await saveCursor(env, 'cold_sweep_cursor', next, meter);
}

/* 6) 存储报告 */
async function sliceReport(env, ctx) {
  ctx.summary.storage = await writeStorageReport(env, ctx.meter);
  if (!ctx.summary.storage) { ctx.failed = true; ctx.summary.errors.push('report: 生成失败'); }
}

/* 7) 全库水位护栏 */
async function sliceGuard(env, ctx) {
  ctx.summary.guard = await runFavStorageGuard(env, ctx.summary.storage, ctx.meter);
}

/* 8) 回收站到期资源（每次一批 ≤20 条，一次 batch 清行） */
async function sliceProducts(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;
  const acc = ensureRecycled(summary);

  meter.spend(1);
  let rows = [];
  try {
    const rs = await env.DB.prepare(
      'SELECT id FROM products WHERE deleted_at IS NOT NULL AND deleted_at < ' + expiredExpr() + ' LIMIT ' + PRODUCTS_PER_SLICE
    ).all();
    rows = (rs && rs.results) || [];
  } catch (e) {
    ctx.failed = true;
    summary.errors.push('products: ' + ((e && e.message) || ''));
    return;
  }
  if (!rows.length) return;

  const ids = rows.map((r) => r.id);
  /* v7.22（S-24）：把 ctx.origin 透传下去 —— 有它才会在删掉图仓对象后清边缘缓存 */
  const r = await purgeProductsBatch(env, ids, meter, ctx.origin);
  acc.products += Number(r.purged || 0);
  if (r.errors && r.errors.length) {
    acc.errors.push.apply(acc.errors, r.errors);
    summary.errors.push.apply(summary.errors, r.errors);
  }
  if (!r.ok) ctx.failed = true;
}

/* 9) 回收站到期子账号（先 transferOwnedToSuper 成功才删） */
async function sliceAccounts(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;
  const acc = ensureRecycled(summary);
  const perAccount = hasBatch(env) ? 3 : 6;   /* transfer(1+1|2) + batch(1|3) */

  meter.spend(1);
  let rows = [];
  try {
    const r = await env.DB.prepare(
      "SELECT id, username FROM admin_users WHERE deleted_at IS NOT NULL AND deleted_at < " + expiredExpr() + " AND role <> 'super'"
    ).all();
    rows = (r && r.results) || [];
  } catch (e) {
    const m = String((e && e.message) || '');
    if (!/no such table/i.test(m)) { summary.errors.push('accounts: ' + m); ctx.failed = true; }
    return;
  }
  for (const a of rows) {
    if (meter.left() < perAccount) break;
    /* v687（老板 11-21 04:10）：到期自动彻底删除也必须**先转归属、再上移下级、最后删账号**，
       否则这些老账号名下的资源会因为【用户名查不到了】永远无主。
       v781：转归属失败（取不到超管 / 两条 UPDATE 没落地）→ **这一轮跳过，不删账号**。 */
    const moved = await transferOwnedToSuper(env, a.username, meter);
    if (!moved.ok) {
      console.error('回收站到期清理：跳过账号 ' + a.username + '（' + moved.reason + '）');
      acc.errors.push('account ' + a.username + ' 跳过: ' + moved.reason);
      continue;
    }
    try {
      /* 一次 batch：下级上移 + 清会话 + 删账号，三条要么都生效要么都不生效（D1 无交互式事务） */
      await batched(env, [
        env.DB.prepare('UPDATE admin_users SET parent_id = 0 WHERE parent_id = ?').bind(a.id),
        env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(a.id, 'u'),
        env.DB.prepare('DELETE FROM admin_users WHERE id = ?').bind(a.id)
      ], meter);
      acc.adminUsers++;
    } catch (e1) {
      /* 整体回滚：账号还在、下级还在、会话还在——不会留下半截状态。下一轮会自动重试。 */
      console.error('回收站到期清理：删除账号 ' + a.username + ' 失败（已回滚）:', e1 && e1.message);
      acc.errors.push('account#' + a.id + ' 删除失败: ' + ((e1 && e1.message) || ''));
    }
  }
}

/* 10) 回收站到期分类（先摘 cid / parent_id 再删；S-20 死 SQL 已删） */
async function sliceCategories(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;
  const acc = ensureRecycled(summary);
  const perCat = hasBatch(env) ? 1 : 3;

  meter.spend(1);
  let rows = [];
  try {
    const r = await env.DB.prepare(
      'SELECT id FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < ' + expiredExpr()
    ).all();
    rows = (r && r.results) || [];
  } catch (e) {
    const m = String((e && e.message) || '');
    if (!/no such table/i.test(m)) { summary.errors.push('categories: ' + m); ctx.failed = true; }
    return;
  }
  for (const r of rows) {
    if (meter.left() < perCat) break;
    try {
      /* v789（与手动彻底删同一口径）：到期物理删分类前，先把资源 cid、子分类 parent_id 摘干净，
         否则留下"cid 指向不存在分类 / parent_id 指向不存在分类"的孤儿。三件事一次 batch。 */
      await batched(env, [
        env.DB.prepare("UPDATE products SET cid = 0, updated_at = datetime('now') WHERE cid = ?").bind(r.id),
        env.DB.prepare('UPDATE categories SET parent_id = 0 WHERE parent_id = ?').bind(r.id),
        env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(r.id)
      ], meter);
      acc.categories++;
      /* v7.22（S-20）：这里原来还有一条 `DELETE FROM category_restore_map WHERE cat_id = ?` ——
         那张表 v7.12 就已经不存在了（改成 categories.restore_pids 列、随行删除），每次到期清分类
         都白抛一次错、白耗 1 次子请求。死 SQL 已删除。 */
    } catch (eC) { console.error('到期清理分类失败（跳过该条，不影响后续）:', eC && eC.message); }
  }
}

/* 11) 软删公告 60 天物理清（公告存 settings JSON，没有表可删） */
async function sliceAnnouncements(env, ctx) {
  const meter = ctx.meter;
  const acc = ensureRecycled(ctx.summary);

  meter.spend(1);
  let annRow = null;
  try {
    annRow = await env.DB.prepare("SELECT value FROM settings WHERE key = 'announcements'").first();
  } catch (e) {
    ctx.summary.errors.push('announcements: ' + ((e && e.message) || ''));
    return;
  }
  if (!annRow || !annRow.value) return;
  let arr = [];
  try { arr = JSON.parse(annRow.value) || []; } catch (eJ) { arr = []; }
  if (!Array.isArray(arr) || !arr.length) return;
  /* 软删字段就是 deleted（布尔）+ deletedAt（ISO 时间串）—— 与 admin/recycle.js 回收站列表同一份口径 */
  const cut = Date.now() - RETENTION_DAYS * 86400000;
  const kept = arr.filter((a) => !(a && a.deleted && a.deletedAt && new Date(a.deletedAt).getTime() < cut));
  if (kept.length === arr.length) return;

  meter.spend(1);
  try {
    await env.DB.prepare("UPDATE settings SET value = ? WHERE key = 'announcements'").bind(JSON.stringify(kept)).run();
    acc.announcements = arr.length - kept.length;
  } catch (e) { console.error('软删公告 60 天物理清失败（继续）:', e && e.message); }
}

/* 12) 孤儿上传自动清扫（v7.22 · S-09）：每次只翻一页、最多删 4 个 */
const ORPHAN_KEY_RE = /^(?:images|videos|files)\//;

async function sliceOrphans(env, ctx) {
  const meter = ctx.meter;
  const summary = ctx.summary;
  const bucket = env.IMAGE_BUCKET;
  if (!bucket || typeof bucket.list !== 'function') return;
  const isKV = typeof bucket.getWithMetadata === 'function';

  /* 1) 上次扫到哪个游标（每轮只翻一页，翻完回卷） */
  meter.spend(1);
  let cur = '';
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'orphan_sweep_cursor'").first();
    cur = r && r.value ? String(r.value) : '';
  } catch (e) { cur = ''; }

  /* 2) 列一页 key */
  meter.spend(1);
  let keys = [];
  let next = '';
  try {
    const opt = { limit: ORPHAN_PAGE_LIMIT };
    if (cur) opt.cursor = cur;
    const r = await bucket.list(opt);
    if (isKV) {
      keys = ((r && r.keys) || []).map((k) => String((k && k.name) || '')).filter(Boolean);
      next = (r && r.list_complete) ? '' : String((r && r.cursor) || '');
    } else {
      keys = ((r && r.objects) || []).map((o) => String((o && o.key) || '')).filter(Boolean);
      next = (r && r.truncated) ? String((r && r.cursor) || '') : '';
    }
  } catch (e) {
    console.error('孤儿清扫：列桶失败（跳过本轮）:', e && e.message);
    return;
  }
  summary.orphans = { scanned: keys.length, deleted: 0 };

  const cand = keys.filter((k) => ORPHAN_KEY_RE.test(k));
  if (!cand.length) { await saveCursor(env, 'orphan_sweep_cursor', next, meter); return; }

  /* 3) 引用核对（全站唯一引用源：products 全列 + variants + settings + 派生 _t.webp） */
  meter.spend(BUILD_CONTENT_OPS);
  const text = await buildContentText(env);
  if (text === null) {
    /* 核对失败 → 本次一个都不删，游标也不动（下一轮重试同一页） */
    console.error('孤儿清扫：引用核对失败，本轮不动任何文件');
    return;
  }
  const free = cand.filter((k) => text.indexOf(k) === -1).slice(0, 40);
  if (!free.length) { await saveCursor(env, 'orphan_sweep_cursor', next, meter); return; }

  /* 4) 台账：只删「台账里记着、且已过 24 小时」的（没台账的历史遗留交给手动全局清理，不自动删） */
  meter.spend(1);
  const ledger = {};
  try {
    const ph = free.map(() => '?').join(',');
    const r = await env.DB.prepare('SELECT key, created_at FROM uploads WHERE key IN (' + ph + ')').bind(...free).all();
    for (const row of ((r && r.results) || [])) ledger[row.key] = row.created_at;
  } catch (e) {
    console.error('孤儿清扫：读上传台账失败（本轮不删任何文件）:', e && e.message);
    return;
  }
  const old = [];
  for (const k of free) {
    const created = ledger[k];
    if (!created) continue;   /* 台账没有 → 不是我们能自动删的（交给手动全局清理） */
    const ageH = (Date.now() - Date.parse(String(created).replace(' ', 'T') + 'Z')) / 3600000;
    if (!isFinite(ageH) || ageH < GRACE_HOURS) continue;   /* 24h 保护期 */
    old.push(k);
    if (old.length >= ORPHAN_DELETE_MAX) break;
  }
  if (!old.length) { await saveCursor(env, 'orphan_sweep_cursor', next, meter); return; }

  /* 5) 删对象 + 顺手删台账行（每个 R2 删除 1 次调用） */
  const gone = [];
  for (const k of old) {
    if (meter.left() < 2) break;   /* 留 1 次给游标写（台账删是 batch） */
    meter.spend(1);
    try { await bucket.delete(k); gone.push(k); }
    catch (e) { console.error('孤儿清扫：删除失败 ' + k, e && e.message); }
  }
  if (gone.length) {
    meter.spend(1);
    try {
      await batched(env, gone.map((k) => env.DB.prepare('DELETE FROM uploads WHERE key = ?').bind(k)), null);
    } catch (e) { console.error('孤儿清扫：台账删除失败（下次还会再扫到）:', e && e.message); }
    /* v7.22（S-24）：这几个孤儿对象已经从桶里删掉了，边缘缓存里那份还在（1 年 immutable）→
       有 origin 就顺手失效；没有（后台定时任务、拿不到 request）就跳过，主流程一字不变。 */
    await purgeEdgeCache(ctx.origin, gone);
  }
  summary.orphans = { scanned: keys.length, deleted: gone.length };
  await saveCursor(env, 'orphan_sweep_cursor', next, meter);
}

/* 每片：`cost(env)` = 最坏情况要花几次调用（预判预算用）；`run` 内部自己 spend */
const DAILY_SLICES = [
  { name: 'simple', cost: (env) => 1 + (hasBatch(env) ? 1 : SIMPLE_TABLES.length) + 1, run: sliceSimple },
  { name: 'favOrphans', cost: () => 2, run: sliceFavOrphans },
  { name: 'reclaim', cost: () => 2, run: sliceReclaim },
  { name: 'archive', cost: () => 1 + ARCHIVE_PER_RUN + 1, run: sliceArchive },
  { name: 'coldSweep', cost: () => 1 + 1 + 1 + COLD_DELETE_MAX + 1, run: sliceColdSweep },
  /* v7.41（LG-08）：writeStorageReport 多了一次 bindingsByVariant 查询 → 5 → 6 */
  { name: 'report', cost: () => 6, run: sliceReport },
  { name: 'guard', cost: () => 4, run: sliceGuard },
  { name: 'products', cost: (env) => 1 + 1 + (hasBatch(env) ? 1 : 3) + 2 + BUILD_CONTENT_OPS + MEDIA_DELETE_MAX + 1, run: sliceProducts },
  { name: 'accounts', cost: (env) => 1 + (hasBatch(env) ? 3 : 6), run: sliceAccounts },
  { name: 'categories', cost: (env) => 1 + (hasBatch(env) ? 1 : 3), run: sliceCategories },
  { name: 'announcements', cost: () => 2, run: sliceAnnouncements },
  { name: 'orphans', cost: () => 1 + 1 + BUILD_CONTENT_OPS + 1 + ORPHAN_DELETE_MAX + 1 + 1, run: sliceOrphans }
];

/* ══════════════════════════════════════════════════════════════════════════════
   五、对外入口
   ══════════════════════════════════════════════════════════════════════════════ */

/**
 * 「软删满 60 天」的条目彻底删除 —— 与用户点【彻底删除】效果一致，只是由系统按时间做。
 * 回收站列表（admin/recycle.js）打开时也直接调它（拿到的计数照旧）。
 *
 * v7.22：内部就是上面那 4 个回收站小片连跑 —— **实现只有一份**，每日轮转用的是同一批函数；
 * 这里用「单次 ≤15 次调用」的预算上限兜住（原来一次可能删几十条资源 → 撞 50 子请求），
 * 剩下的到期条目由每日轮转下一轮继续清。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {{maxOps?:number, origin?:string}} [opts] origin：v7.22（S-24）传了就会在删掉图仓对象后清边缘缓存
 * @returns {Promise<{products:number, categories:number, adminUsers:number, announcements:number, errors:string[]}>}
 */
export async function purgeExpiredRecycle(env, opts) {
  const out = { products: 0, categories: 0, adminUsers: 0, announcements: 0, errors: [] };
  if (!env || !env.DB) return out;
  const o = opts || {};
  const meter = createMeter(Math.max(2, Number(o.maxOps) || PURGE_STANDALONE_MAX_OPS));
  /* v7.22（S-24）：ctx.origin（没有就是 ''）—— 只有传了才清边缘缓存，行为与原来完全一致 */
  const ctx = { meter: meter, summary: { recycled: out, errors: [], deleted: {} }, failed: false, origin: cacheOriginOf(o) };
  try { await sliceProducts(env, ctx); } catch (e) { console.error('到期清理：资源片异常:', e && e.message); }
  try { await sliceAccounts(env, ctx); } catch (e) { console.error('到期清理：账号片异常:', e && e.message); }
  try { await sliceCategories(env, ctx); } catch (e) { console.error('到期清理：分类片异常:', e && e.message); }
  try { await sliceAnnouncements(env, ctx); } catch (e) { console.error('到期清理：公告片异常:', e && e.message); }
  return out;
}

/**
 * 完整跑「一轮清理」—— 但**一轮 = 若干小片**，受「单次 ≤20 次 D1/R2 调用」预算约束。
 * 没跑完的片留在 `settings.cleanup_progress`，下一次触发从这里接着跑；
 * **只有所有片都成功跑完才写 `settings.last_cleanup_date`**（部分失败不算完成，不写日期）。
 *
 * 手动入口（GET /api/cleanup）与每日任务都调这个函数。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {{daily?:boolean, origin?:string}} [opts] daily=true 时：今天已经完整清过就直接跳过；
 *        origin（v7.22 · S-24）：站点 origin —— 传了才会在删掉图仓对象后失效边缘缓存，不传则一切照旧
 * @returns {Promise<{deleted:object, recycled:object|null, favSpaces:number, storage:object|null, guard:object|null,
 *   archived:number, orphans:object|null, errors:string[], slices:string[], ops:number, progress:number, done:boolean}>}
 */
export async function runRetentionCleanup(env, opts) {
  const o = opts || {};
  const summary = {
    deleted: {}, recycled: null, favSpaces: 0, storage: null, guard: null, archived: 0, orphans: null,
    errors: [], slices: [], ops: 0, progress: 0, done: false
  };
  if (!env || !env.DB) { summary.errors.push('no-db'); return summary; }

  const limit = Math.max(4, Number(env.CLEANUP_MAX_OPS) || CLEANUP_OPS_LIMIT);
  const today = bjToday();

  /* ① 读「今天清过没 + 断点」（1 次查询；两个键一条 IN 查完） */
  let lastDate = '';
  let idx = 0;
  try {
    const st = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('last_cleanup_date', 'cleanup_progress')").all();
    for (const r of ((st && st.results) || [])) {
      if (r.key === 'last_cleanup_date') lastDate = String(r.value || '');
      else if (r.key === 'cleanup_progress') {
        try { idx = Number((JSON.parse(r.value) || {}).idx) || 0; } catch (e) { idx = 0; }
      }
    }
  } catch (e) { console.error('清理断点读取失败（按从头开始）:', e && e.message); }
  summary.ops = 1;

  if (o.daily && lastDate === today) {
    summary.done = true;
    summary.skipped = 'done-today';
    summary.progress = idx;
    return summary;
  }
  if (!Number.isFinite(idx) || idx < 0 || idx >= DAILY_SLICES.length) idx = 0;

  /* ② 在预算内跑尽量多的片：预算 = 总上限 − 断点读(已花 1) − 收尾写(≤2) */
  const meter = createMeter(Math.max(1, limit - CLEANUP_RESERVED_OPS));
  /* v7.22（S-24）：ctx.origin 透传给 products / orphans 两片（只有它存在才清边缘缓存） */
  const ctx = { meter: meter, summary: summary, failed: false, origin: cacheOriginOf(o) };

  for (; idx < DAILY_SLICES.length; idx++) {
    const sl = DAILY_SLICES[idx];
    let cost = 0;
    try { cost = Number(sl.cost(env)) || 0; } catch (e) { cost = 0; }
    /* 预算不够就停（留到下一次触发；断点不推进 → 下次从这一片继续）。
       例外：本次一片都还没跑时也照跑（否则预算被调小后整条链会永远卡在第一片）。 */
    if (meter.left() < cost && summary.slices.length > 0) break;
    ctx.failed = false;
    try {
      await sl.run(env, ctx);
    } catch (e) {
      ctx.failed = true;
      summary.errors.push(sl.name + ': ' + ((e && e.message) || String(e)));
      console.error('每日清理步骤 ' + sl.name + ' 抛错（停在断点，下次重试）:', e);
    }
    if (ctx.failed) break;      /* 失败：不推进断点、不算完成 */
    summary.slices.push(sl.name);
    /* v7.22（实测发现的双计数 bug）：这里原来还有一行 `idx++;`，而 for 头本身每轮也会 `idx++`
       → 每轮 idx 加 2，**每隔一片就跳过一片**（favOrphans / archive / report / products /
       categories / orphans 等永远跑不到，连 last_cleanup_date 都会误判为「整轮已完成」）。
       现在只靠 for 头的 idx++ 推进：成功一片 → 下一片；失败 break 时 idx 停在失败那一片（下次重试）。 */
  }

  summary.progress = idx;
  summary.ops = 1 + meter.used() + 1;

  /* ③ 收尾：全部片成功跑完才写「今天清过了」；否则只落断点（下一笔触发接着跑） */
  try {
    if (idx >= DAILY_SLICES.length) {
      summary.done = true;
      await batched(env, [
        env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('last_cleanup_date', ?)").bind(today),
        env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cleanup_progress', ?)").bind(JSON.stringify({ idx: 0 }))
      ], null);
      summary.progress = 0;
      summary.ops = 1 + meter.used() + (hasBatch(env) ? 1 : 2);
    } else {
      await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cleanup_progress', ?)")
        .bind(JSON.stringify({ idx: idx })).run();
    }
  } catch (e) { console.error('清理断点/完成标记写入失败（幂等，下次会重跑这一步）:', e && e.message); }

  return summary;
}

/* 进程内节流时间戳（同实例 10 分钟只尝试一次） */
let __cleanupTryAt = 0;

/**
 * 「每日清理」的触发口：**跨天一次**（settings.last_cleanup_date，按北京时间日期）+ 进程内 10 分钟节流。
 *
 * R298（用户 09-30）：60 天清理统一每天一次 —— 纯代码实现，不碰后台定时配置。
 * v633：同实例 10 分钟内只尝试一次 —— 埋点不阻塞响应后，短时间多笔请求会同时启动多份清理任务，
 *       都在读【今天清过没】之前就开跑，等于同一批表被删好几遍、互抢写锁。
 * v7.22（S-05）：一次调用只跑「预算内的几片」（单次 ≤20 次 D1/R2 调用），跑完整轮要几次触发
 *        （10 分钟一次，各 isolate 独立）；断点存 `settings.cleanup_progress`；
 *        **只有整轮都成功才写 last_cleanup_date**（部分失败不算完成，下一笔触发接着重试）。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {{origin?:string, request?:object}} [opts] v7.22（S-24）：调用方把自己的 origin 传进来
 *        （`{origin}` 或直接给 `{request}`，本函数会取 `request.url` 的 origin）——
 *        有它才会在删掉图仓对象后失效边缘缓存；不传则**完全退回原行为**（10 分钟节流/返回结构不变）
 * @returns {Promise<object>} 跳过时返回 `{skipped:'throttle'|'no-db'|'done-today'}`，否则返回 runRetentionCleanup 的结果
 */
export async function maybeDailyCleanup(env, opts) {
  if (Date.now() - __cleanupTryAt < 10 * 60 * 1000) return { skipped: 'throttle' };
  __cleanupTryAt = Date.now();
  if (!env || !env.DB) return { skipped: 'no-db' };
  try {
    /* v7.8：北京时间统一走 _utils.js 的 bjToday()（在 runRetentionCleanup 里用） */
    /* v7.22（S-24）：origin 只是"顺手清缓存"的输入，**不参与节流判定**，也不进返回结构 →
       10 分钟节流、断点、计数口径与原来一字不差（同一 isolate 里第一次带/不带 origin 都只跑一次）。 */
    return await runRetentionCleanup(env, { daily: true, origin: cacheOriginOf(opts) });
  } catch (e) {
    console.error('每日清理失败（不影响调用方):', e && e.message ? e.message : e);
    return { ok: false, msg: (e && e.message) || String(e) };
  }
}
