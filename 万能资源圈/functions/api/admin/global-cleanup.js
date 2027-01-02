/**
 * POST /api/admin/global-cleanup —— 全局孤儿清理（v354，用户拍板：全系统一切没用上的上传文件都自动清）
 * 规则：列出存储仓全部文件 → 核对是否仍被任何内容引用（资源/类型/设置，公告也存在设置里）→ 没人用的删除。
 * 保护：①上传台账——24 小时内的新文件可能是编辑中途的，不删；台账之前的历史遗留（如拖拽 bug 期的黑户）直接删。
 * 节流：两套，互不干扰 ——
 *   ① **真删**：60 秒（存 `settings.last_global_sweep`，跨 isolate 有效）；
 *   ② **预扫（dryRun）**：5 秒**进程内**（模块级时间戳，不写库 —— 老板要求【预扫零副作用】，见 __dryRunAt）。
 * 返回体：两个分支都带 `remain`（= 本次扫出的候选总数 − 本次删除数），前端据此判断【还有更多】，
 *         不再用 `deleted >= 100` 猜（v687 修的【已知不精确】）。
 *
 * ── v7.22（S-09 / Q6）：列仓改为 **cursor 游标分页** ────────────────────────────────
 *   原来固定「5 页 × 500 = 最多 2500 个 key」：桶比这更大时，后面的 key 永远发现不了（`remain` 也不含后面的）。
 *   现在：
 *     · 每页 `SCAN_PAGE_LIMIT` 个 key，单次调用最多翻 `SCAN_MAX_PAGES` 页（省子请求）；
 *     · 游标存 `settings.global_cleanup_cursor`（入参 `cursor` 优先），下次调用接着翻 → **整桶能扫完**；
 *     · 这一段还有没删完的候选（`remain>0`）→ 游标**不前进**（下次重扫同一段）；本段清空 → 前进 / 翻到末尾清空；
 *     · 单次真删上限 `DELETE_MAX` 由 100 收到 12：Workers Free 单次调用 50 个子请求，而删完要逐个
 *       `keyExists` 核对（v736）+ 删台账，100 个就是 200+ 次子请求，必被截断。现在 < 50 次有余量。
 *   ⚠ 预扫（dryRun）**不写游标**（老板要求【预扫零副作用】）：它只读入参 cursor 或已存游标，返回值顺带给出
 *     `truncated` / `nextCursor`，脚本要翻完可以自己把 nextCursor 传回来。
 *
 * ⚠⚠ **`uploads` 台账是【24 小时保护】的唯一依据，任何新增的上传入口都必须调 `recordUpload(env, key)`**（`_utils.js` 导出）。
 *    判断逻辑就在下面：`const created = ledger[key]; if (created && ageH < 24) continue;` —— **台账里没有这个 key ＝ 立刻可删**，
 *    不管它是 1 秒前刚上传的。漏记一次＝那条上传通道完全没有保护（v688 之前 `upload-image.js` 的主图/小图、`upload.js` 就是漏的，
 *    QA 实测【上传 24 秒后就被清掉】）。小图（`_t.webp`）、缩略图、任何独立 key 都要各自记一笔。
 *    记台账必须放在 `put` **成功之后**、并用 try/catch 包住（台账失败不能导致上传失败）。
 */
import { json, requirePerm, buildContentText, readJSON, audit } from '../../_utils.js';/* v680：去掉密码校验后 verifyPassword 不再使用，避免死导入 */

const GRACE_HOURS = 24;
/* v7.22（S-09 / Q6）：单次真删上限 100 → 12。见文件头「cursor 游标分页」那一段的预算说明。 */
const DELETE_MAX = 12;
/* 存在性核对最多核多少个（= 2×DELETE_MAX，留一倍余量） */
const CONFIRM_MAX = 24;
/* 列仓分页：每页多少个 key / 单次调用最多翻几页 / 游标存哪个 settings 键 */
const SCAN_PAGE_LIMIT = 300;
const SCAN_MAX_PAGES = 2;
const CURSOR_KEY = 'global_cleanup_cursor';

/* v687（补【预扫没有节流】这笔欠账）：dryRun 的**进程内**节流状态。
   为什么需要它：预扫是整条链路里最重的一步——列 key + 查 `uploads` + `buildContentText` 拉全库文本，
   而它偏偏是免费的、可被反复触发的（前端在请求期间会 disable 那颗键，但重开弹窗 / 脚本能绕过）→ 白烧 D1 日读额度。
   为什么是进程内变量而不是写库：往 `settings` 写时间戳就等于【预扫有副作用】，直接违反老板 11-21 那条
   【预扫零副作用】，也会把 v684 修过的【预扫把真删的节流窗口吃掉】那个坑重新挖开。
   ⇒ 只活在当前 isolate 的内存里。**代价：isolate 重启/换实例后时间戳归零、节流失效**，
     这是刻意接受的可接受代价——它只负责挡住【手抖连点 / 重开弹窗立刻再点】，不承担配额管控职责。 */
const DRY_RUN_MIN_MS = 5000;
let __dryRunAt = 0;        /* 上一次预扫开始的时间戳（0 = 本 isolate 还没预扫过） */
let __dryRunCache = null;  /* 上一次预扫的完整返回体；5 秒内重复调用直接复用它（带上 throttled:true） */

/* v736（老板 13 条 第 7 条【点了永久删除，再扫描还能扫出来】）：逐个 key 核对【到底还在不在】。
   为什么必须有这一步：`bucket.list()` 是**最终一致**的——KV 的 list 结果在边缘有缓存，
   刚删掉的 key 在接下来一小段时间里仍会出现在列表里（R2 是强一致，KV 不是）。
   于是出现死循环观感：真删成功 → 立刻再扫 → 列表里还有它 → 又被当成候选 → 点了还是【已清理】。
   这里在【列为候选】之前和【删完之后】各核一次存在性，判据按存储类型取最强的那一个：
     · R2   → head(key)：一次元数据请求，不下载字节；
     · KV   → get(key)：返回 null＝确实没有（不取 stream，省流量）。
   代价：候选最多核 CONFIRM_MAX 个（单次真删上限 DELETE_MAX，留一倍余量）。超出部分按列表原样处理并标注，
   不假装核过。 */
async function keyExists(bucket, key, isKV) {
  try {
    if (!isKV && typeof bucket.head === 'function') { const o = await bucket.head(key); return !!o; }
    /* KV 没有 head，只能 get；但**必须按 stream 取并立刻取消**——
       视频/附件单个几十 MB，按默认类型 get 会把整个文件读进内存，候选多就是一次内存风暴。 */
    if (typeof bucket.get === 'function') {
      const v = await bucket.get(key, 'stream');
      if (!v) return false;
      try { if (typeof v.cancel === 'function') v.cancel(); } catch (eC) {}
      return true;
    }
    return true;
  } catch (e) {
    return true; /* 核对本身出错 → 当作还在（宁可多留，绝不误删） */
  }
}

/** 游标落库（`''` = 翻到末尾/回到开头）。写失败不影响本次清理（最多下次从头扫）。 */
async function writeCursor(env, cursor) {
  try {
    await env.DB.prepare(
      "INSERT INTO settings (key, value) VALUES ('" + CURSOR_KEY + "', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(String(cursor || '')).run();
  } catch (e) { /* 游标写不进去：下次调用从头扫，不影响本次已经删掉的文件 */ }
}

/** 一次 batch 删掉若干条台账行（有 DB.batch 用 batch，否则逐条）。 */
async function deleteLedgerRows(env, keys) {
  if (!keys || !keys.length) return;
  const stmts = keys.map(function (k) { return env.DB.prepare('DELETE FROM uploads WHERE key = ?').bind(k); });
  if (typeof env.DB.batch === 'function') { await env.DB.batch(stmts); return; }
  for (const s of stmts) await s.run();
}

export async function onRequestPost(context) {
  const { env, request } = context; await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'system.file');
  if (auth instanceof Response) return auth;
  /* v684（复查建议）：`system.file` 在 v677 已从权限面板删掉，正常授权路径给不出这颗权限；
     但老账号的 perms JSON 里如果残留 true，它仍然能调、而且现在不用密码。
     删文件不可逆，这里直接锁死只有超级管理员能调。 */
  if (auth.role !== 'super') return json({ ok: false, msg: '操作受限' }, 403);

  /* v680（老板 11-21 明确）：【这些占用的数据不重要，都删除了说明不重要了，就不需要密码了，点击确认删除即可】。
     所以去掉 v674 的超级管理员密码门槛，保留 system.file 权限（能进【清空测试数据】的人本来就只有超级管理员）。
     但没有密码就意味着**更没有后悔药**，因此加了两道保护：
     ① 先 dryRun 预扫，把【能清几个、占多少空间】摆出来，让用户看着数字点确认；
     ② 真正删除前仍然核对引用（被任何内容引用的文件一律不删）+ 24 小时新上传保护期。 */
  const _b = await readJSON(request);
  const dryRun = !!(_b && _b.dryRun);
  /* v7.41（LG-05 · 原 S-09 ③）：`legacy` 选项 —— 非正规式命名的历史遗留 key 默认**只统计**（计入返回的
     `legacyCount`，不进候选、不删，对旧调用完全兼容）；显式传 `legacy:true` 才纳入候选，纳入后照走
     「引用核对（buildContentText）→ 24h 台账保护 → 单次删除上限 DELETE_MAX(12)」全部现有约束。
     ⚠ 例外：`fav-cold/` 前缀是收藏冷归档正文（`_cleanup.js` archiveColdSpaces 写的 `fav-cold/<gid>.json`），
       不是用户上传件，**永不算 legacy 上传**、不进候选（只由冷归档还原 / 行删除 / coldSweep 片处理）。 */
  const legacy = !!(_b && _b.legacy);

  const bucket = env.IMAGE_BUCKET;
  if (!bucket) return json({ ok: false, msg: '操作异常' }, 400);

  /* v687：预扫的 5 秒进程内节流（时间戳是模块级变量，不读也不写数据库，见文件头 __dryRunAt 那一段）。
     命中时：上一次有结果就**原样复用**（附 throttled:true 告诉前端【这是复用，不是重新扫的】），
     上一次还在跑（并发请求，缓存还没写）就给一个安全占位。两种情况前端都按【静默忽略】处理，不弹错。 */
  if (dryRun) {
    if (__dryRunAt && (Date.now() - __dryRunAt) < DRY_RUN_MIN_MS) {
      /* v7.41（LG-05）：缓存里这份的 legacy 选项与本次不同（比如刚选了 legacy 又点普通预扫）→ 不复用，重扫一遍 */
      const sameOpt = __dryRunCache && (!!__dryRunCache.legacyUsed === legacy);
      if (!__dryRunCache || sameOpt) {
        return json(__dryRunCache
          ? Object.assign({}, __dryRunCache, { throttled: true })
          : { ok: true, dryRun: true, throttled: true, scanned: 0, count: 0, remain: 0, bytes: 0, sample: [], legacyCount: 0, msg: '数据未变' });
      }
    }
    /* 先占时间戳再干活：并发的第二笔请求走上面的分支，不会同时跑两份重活 */
    __dryRunAt = Date.now();
  }

  /* 节流：**只作用于真删** —— 真删成功后 60 秒内不重复；预扫（dryRun）完全不进这块，不读也不写状态
     （老板要求【预扫零副作用】，这一步是那句要求的落点）。
     v684 修：原来节流不分 dryRun，预扫就把时间戳写了 → 紧随其后的【确认清理】必被 skip，
     【扫 → 删】两步流程永远删不掉（前端还显示【已清理 0 个】）。
     v684b 定：① 窗口 30 分钟 → **60 秒**（进后台自动调用早已删除，这里只为防连点；
                清满一批想再来一批，不该再等半小时）；
               ② 时间戳挪到【删完之后】写（见函数尾部），预扫 / 引用核对失败 / 中途被打断都不污染窗口。 */
  if (!dryRun) {
    try {
      const last = await env.DB.prepare("SELECT value FROM settings WHERE key = 'last_global_sweep'").first();
      if (last && last.value) {
        const ageMin = (Date.now() - Date.parse(String(last.value).replace(' ', 'T') + 'Z')) / 60000;
        if (isFinite(ageMin) && ageMin < 1) return json({ ok: true, skipped: true, deleted: 0, msg: '数据未变' });
      }
    } catch (e) {}
  }

  /* 列出存储仓文件（KV / R2 两种存储都兼容）—— v7.22（S-09）：cursor 游标分页，见文件头说明 */
  const isKV = typeof bucket.getWithMetadata === 'function';
  const RE = /^(?:images|videos|files)\/\d{4}\/\d{2}\/[0-9a-fA-F-]{36}(?:_t)?\.[a-zA-Z0-9]+$/;

  /* 起始游标：入参 cursor 优先（给脚本显式翻页），否则接着上次存的游标翻 */
  let startCursor = (_b && typeof _b.cursor === 'string') ? _b.cursor.slice(0, 1024) : '';
  if (!startCursor) {
    try {
      const cr = await env.DB.prepare("SELECT value FROM settings WHERE key = '" + CURSOR_KEY + "'").first();
      startCursor = cr && cr.value ? String(cr.value) : '';
    } catch (e) { startCursor = ''; }
  }

  const keys = [];
  const sizeOf = {}; /* dryRun 用：key → 字节数（KV 拿不到体积时为 undefined） */
  let nextCursor = '';
  let hasMore = false; /* 桶里还有下一页没扫到 */
  try {
    let cur = startCursor;
    for (let page = 0; page < SCAN_MAX_PAGES; page++) {
      const opt = { limit: SCAN_PAGE_LIMIT };
      if (cur) opt.cursor = cur;
      const r = await bucket.list(opt);
      let more = '';
      if (isKV) {
        for (const k of (r.keys || [])) keys.push(k.name);
        more = (r.list_complete || !r.cursor) ? '' : String(r.cursor);
      } else {
        for (const o of (r.objects || [])) { keys.push(o.key); if (typeof o.size === 'number') sizeOf[o.key] = o.size; }
        more = (r.truncated && r.cursor) ? String(r.cursor) : '';
      }
      if (!more) { nextCursor = ''; hasMore = false; break; }
      nextCursor = more;
      hasMore = true;
      cur = more;
    }
  } catch (e) { __dryRunAt = 0; return json({ ok: false, msg: '加载异常' }, 500); }

  const regular = keys.filter(function (k) { return RE.test(k); });
  /* v7.41（LG-05）：非正规式命名的历史遗留 key（含 fav-cold/ 冷归档对象的单独排除，见上） */
  const legacyAll = keys.filter(function (k) { return !RE.test(k); });
  const legacyPool = legacyAll.filter(function (k) { return k.indexOf('fav-cold/') !== 0; });
  const legacyCount = legacyPool.length;
  /* 默认（legacy 未开）：候选 = 正规式 key（与改前完全一致）；显式 legacy:true：并入 legacyPool */
  const cand = legacy ? regular.concat(legacyPool) : regular;
  if (!cand.length) {
    /* v687：空结果也算一次有效预扫 —— 进缓存，5 秒内重复点直接复用，不再白跑一遍【列仓 + 拉全库文本】 */
    if (dryRun) {
      const empty = { ok: true, dryRun: true, scanned: 0, count: 0, remain: 0, bytes: 0, sample: [], legacyCount: legacyCount, legacyUsed: legacy, truncated: hasMore, nextCursor: nextCursor };
      __dryRunCache = empty;
      return json(empty);
    }
    /* 真删：这一段没候选 → 游标前进（翻到末尾时 nextCursor 已是空串 = 下一轮从头开始） */
    await writeCursor(env, nextCursor);
    return json({ ok: true, scanned: 0, deleted: 0, remain: 0, legacyCount: legacyCount, legacyUsed: legacy, truncated: hasMore, nextCursor: nextCursor });
  }

  /* 引用核对：一次拉全库内容（buildContentText 内部约 4~5 次 D1 查询） */
  const text = await buildContentText(env);
  /* v687：核对失败时把预扫节流的时间戳清零 —— 这一次什么都没扫成，不该让用户 5 秒内重试被节流挡住 */
  if (text === null) { __dryRunAt = 0; return json({ ok: false, msg: '操作异常' }, 500); }

  /* v7.22（S-09）：**先按引用过滤、再只为没人引用的读台账** ——
     24h 保护只对被引用核对判为孤儿的 key 有意义；顺序反了会让台账查询次数按候选总数涨（撞子请求预算）。 */
  const orphanKeys = cand.filter(function (k) { return text.indexOf(k) === -1; });
  const ledger = {};
  if (orphanKeys.length) {
    try {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS uploads (key TEXT PRIMARY KEY, created_at TEXT NOT NULL)').run();
      for (let i = 0; i < orphanKeys.length; i += 80) {
        const part = orphanKeys.slice(i, i + 80);
        const ph = part.map(function () { return '?'; }).join(',');
        const { results } = await env.DB.prepare('SELECT key, created_at FROM uploads WHERE key IN (' + ph + ')').bind(...part).all();
        for (const r of (results || [])) ledger[r.key] = r.created_at;
      }
    } catch (e) {}
  }

  const toDelete = [];
  for (const key of orphanKeys) {
    const created = ledger[key];
    if (created) {
      const ageH = (Date.now() - Date.parse(String(created).replace(' ', 'T') + 'Z')) / 3600000;
      if (isFinite(ageH) && ageH < GRACE_HOURS) continue; /* 新上传，可能正在编辑中（24h 保护保留） */
    }
    toDelete.push(key); /* 不在台账=历史遗留黑户；超 24h=被遗弃 */
    /* v687：**不再在这里 break**。原来那句 `if (!dryRun && toDelete.length >= 100) break;` 让真删只能收集到 100 个，
       `toDelete.length` 于是不等于【本次扫出的候选总数】—— remain 就没法如实回答【还剩多少个】。
       现在候选一律收全（跟预扫同一套循环，成本一样），【单次最多删 DELETE_MAX 个】的限制挪到下面删除那一步切片。 */
  }

  if (dryRun) {
    let bytes = 0;
    /* v736：预扫也核一遍存在性（见 keyExists 的说明）——把【列表缓存里已经删掉的 key】剔掉，
       否则用户刚删完再扫，看到的还是同一批（这就是老板说的【多次删除依然无效】）。
       只核前 CONFIRM_MAX 个：候选通常是个位数，这个上限只用于兜住极端情况。 */
    let confirmed = toDelete;
    if (toDelete.length) {
      const probe = toDelete.slice(0, CONFIRM_MAX);
      const alive = [];
      for (const k of probe) { if (await keyExists(bucket, k, isKV)) alive.push(k); }
      confirmed = alive.concat(toDelete.slice(CONFIRM_MAX));
      if (alive.length !== probe.length) {
        /* 列表里已经不存在的 key 顺手从台账里清掉：它已经不在桶里了，留着只是脏数据。
           v7.22：合成一次 batch（原来逐个 run = 每个 key 一次子请求）。 */
        try {
          const gone = probe.filter(function (k) { return alive.indexOf(k) === -1; });
          await deleteLedgerRows(env, gone);
        } catch (e) {}
      }
    }
    bytes = 0;
    for (const k of confirmed) { const b = sizeOf[k]; if (typeof b === 'number') bytes += b; }
    /* v687：契约统一 —— 预扫也带 `remain`（= 候选总数，因为一个都没删），前端不用再来回分辨分支语义。
       v7.22：预扫**不写游标**（零副作用），只把 truncated/nextCursor 回给调用方自己翻页。 */
    const payload = { ok: true, dryRun: true, scanned: cand.length, count: confirmed.length, remain: confirmed.length, bytes: bytes, sample: confirmed.slice(0, 5), stale: (toDelete.length - confirmed.length), legacyCount: legacyCount, legacyUsed: legacy, truncated: hasMore, nextCursor: nextCursor };
    __dryRunCache = payload; /* 给 5 秒进程内节流复用（见文件头 __dryRunAt） */
    return json(payload);
  }

  /* v687/v7.22：单次真删上限在这一步生效 —— 只动前 DELETE_MAX 个，`toDelete` 里剩下的留给下一次点击 */
  const batch = toDelete.slice(0, DELETE_MAX);
  let deleted = 0;
  try {
    if (!isKV && batch.length) { await bucket.delete(batch); }
    else { for (const k of batch) { try { await bucket.delete(k); } catch (e) {} } }
  } catch (e) {}
  /* v736（老板 13 条 第 7 条）：删完必须**核对**，不能把【发了 delete 请求】当成【删掉了】。
     老代码不管是批量删（R2）还是逐个删（KV），都直接把 batch.length 记成成功数 ——
     存储侧静默失败（权限/配额/临时故障，KV 的 delete 对不存在的 key 也不报错）时，
     前端照样显示【已清理 N 个】，用户再扫还是那几个，就成了【多次删除依然无效】。
     现在逐个核一遍存在性：真的没了才算 deleted，还在的进 failed。 */
  const failed = [];
  let verified = 0;
  for (const k of batch) {
    if (await keyExists(bucket, k, isKV)) failed.push(k);
    else { deleted++; verified++; }
  }

  /* v7.22（S-24）：**真删掉的对象，顺手把边缘缓存里那份也删掉**。
     为什么必须做：`/img/<key>` 与 `/files/<key>` 两条路由都是「1 年 immutable + caches.default.put」，
     只删存储里的对象（bucket.delete）不会动已写进边缘缓存的那份 —— 客户/访客还能继续取到
     已经删掉的图（误传的敏感图同理）。这里对【确认删成功】的 key 做 best-effort 失效：
     键就是路由用的那个 URL（cache.match/put 用的就是同一个 URL 字符串）。
     全部包在 try/catch 里：缓存 API 不可用 / 删除失败都**绝不影响主流程**（对象已经删了就是删了）。
     已知限制：① 浏览器端那份 1 年 immutable 缓存清不掉（只有换 key 或用户清缓存才会消失）；
               ② 边缘缓存是节点级的，这里只删当前节点；其它节点靠 1 年 TTL 自然过期。 */
  try {
    const origin = new URL(request.url).origin;
    for (const k of batch) {
      if (failed.indexOf(k) !== -1) continue; /* 没删成功的不用清（对象还在） */
      for (const p of ['/img/', '/files/']) {
        try { await caches.default.delete(new URL(p + k, origin).toString()); } catch (eC) {}
      }
    }
  } catch (eC) { /* 清缓存失败不影响清理结果 */ }

  /* 台账只清【确认删掉】的那些：失败的留着（下次还在 24h 保护/候选里，便于重试）。
     v7.22：合成一次 batch（原来每个 key 一次子请求）。 */
  try {
    const done = batch.filter(function (k) { return failed.indexOf(k) === -1; });
    await deleteLedgerRows(env, done);
  } catch (e) {}
  /* v736：真删过了，就作废预扫缓存——否则 5 秒内再点【扫描】拿到的是删除前那份结果，
     用户看到【还是这 N 个】会以为没删掉（这也是【删完再扫又出来】的一半原因）。 */
  if (deleted > 0) { __dryRunCache = null; __dryRunAt = 0; }
  /* v684b：时间戳挪到【删完之后】写，而且**只在真的删到东西时**才占用节流窗口。
     两层理由：① 预扫 / 引用核对失败 / 中途被打断都不该消耗配额；
               ② deleted === 0（一个都没删到，比如候选都被引用或全部删除失败）时如果也写，
                  用户 60 秒内再点就会被判【刚清理过】——明明什么都没发生却被限流，说不通。 */
  if (deleted > 0) {
    try {
      await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('last_global_sweep', datetime('now')) ON CONFLICT(key) DO UPDATE SET value = datetime('now')").run();
    } catch (e) {}
  }
  const remain = Math.max(0, toDelete.length - deleted);

  /* v7.22（S-09）：游标落库 —— 这一段还有没删完的候选（remain>0）就**不前进**（下次重扫同一段），
     本段已清空才前进到 nextCursor（翻到末尾时它是空串 = 下一轮从头开始）。 */
  await writeCursor(env, remain > 0 ? startCursor : nextCursor);

  /* v684：去掉密码后必须留痕——谁在什么时候删了多少个文件，事后要查得到。
     v7.22：把 auth.username 直接传进去，省掉 audit 内部再查一次会话。 */
  try { await audit(env, request, '清理无用文件', '扫描 ' + cand.length + ' 个，删除 ' + deleted + ' 个' + (failed.length ? '，失败 ' + failed.length + ' 个' : ''), auth.username); } catch (e) {}
  /* v736（老板 13 条 第 7 条：【删除失败必须明确报错，不能静默】）：
     三种返回口径，前端据此必须给出不同的话：
       · 全成功 → ok:true, failed:0
       · 部分失败 → ok:true + failed:N + failedSample（前端必须把【N 个未删除】说出来，不能只报成功数）
       · 一个都没删掉（batch 非空却 0 成功）→ **ok:false + msg**，走错误通道（红字 + error toast），
         绝不返回 ok:true 让界面显示【已清理 0 个】蒙混过去 */
  if (batch.length && deleted === 0) {
    return json({
      ok: false,
      msg: '删除失败',
      scanned: cand.length, deleted: 0, failed: batch.length, remain: remain,
      failedSample: failed.slice(0, 3), truncated: hasMore, nextCursor: nextCursor
    }, 500);
  }
  /* v687：`remain` = 本次扫出的候选总数 − 本次实际删除数。
     v7.22：补 `truncated` / `nextCursor`（桶里还有下一页没扫到）与 `limit`（单次删除上限）。 */
  return json({ ok: true, scanned: cand.length, deleted: deleted, remain: remain, failed: failed.length, failedSample: failed.slice(0, 3), verified: verified, legacyCount: legacyCount, legacyUsed: legacy, truncated: hasMore, nextCursor: nextCursor, limit: DELETE_MAX });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204 });
}
