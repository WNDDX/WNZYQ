/**
 * v534 顺带自动采集（老板 r14：定时不要配任何东西，要像系统自带的"清数据"那样自己跑）
 *
 * 做法与 track.js 里那套 60 天清理完全一致——不配环境变量、不配外部定时器、不依赖 GitHub Actions：
 *   · 每次有人访问（前台埋点 / 后台打开），先看一眼 settings 里的当天状态；
 *   · 当天还没采过，就把活交给 context.waitUntil() 在后台跑，页面照常返回，不卡人；
 *   · 一次只跑 15 秒，没采完的记下进度（auto_collect_state.idx），下一次访问接着采剩下的；
 *   · 全部采完写 done=true，当天之后再访问只多一条 SELECT，等于零成本。
 *
 * 复用：抓取/解析全部 import 自 admin/external.js（tryHaokaWeb / parseGoodsList / fetchPage），
 *       与手动采集是同一套实现，不复制解析逻辑，避免两套漂移（v496 教训）。
 */
import { ensureCollect, tryHaokaWeb, parseGoodsList, fetchPage, ingestGoodsList } from './api/admin/external.js';
import { bjToday, bjNow } from './_utils.js'; /* v7.8：北京时间统一实现（本地那份 bjToday 已删） */

const CAP = 120;              /* 单平台单次最多入库条数 */
const BUDGET_MS = 15000;      /* 单次后台任务的时间预算（留余量给 CF 的 30 秒限） */
const LOCK_MS = 120000;       /* 正在跑的锁：2 分钟内不再起第二个 */
const STATE_KEY = 'auto_collect_state';
const LOCK_KEY = 'auto_collect_lock';
const LAST_KEY = 'auto_collect_last';
/* v79c：原 FALLBACK_TITLE（空标题补成「未命名资源」）已不需要——
   入库统一走 external.js 的 ingestGoodsList，空标题直接跳过，不再造「未命名资源」这种假条目 */

/* v7.8：原先这里自备的 bjToday() 已删 —— 统一 import { bjToday, bjNow } from './_utils.js'（全站唯一实现） */

async function readSetting(env, key) {
  try {
    const r = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
    return r && r.value != null ? String(r.value) : '';
  } catch (e) { return ''; }
}

async function writeSetting(env, key, value) {
  try {
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?')
      .bind(key, value, value).run();
  } catch (e) {}
}

export async function readState(env) {
  const raw = await readSetting(env, STATE_KEY);
  if (raw) {
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        return { day: String(o.day || ''), idx: Number(o.idx) || 0, total: Number(o.total) || 0, done: !!o.done };
      }
    } catch (e) {}
  }
  return { day: '', idx: 0, total: 0, done: false };
}

async function lockFresh(env) {
  const raw = await readSetting(env, LOCK_KEY);
  if (!raw) return false;
  const t = Date.parse(String(raw).replace(' ', 'T') + 'Z');
  return isFinite(t) && (Date.now() - t) < LOCK_MS;
}

/* 采一个平台：接口优先 → 页面解析 → 入库 + 盘点（与手动采集走同一套 ingestGoodsList，避免两套规则漂移）
   v7.22（S-18）：增加第 3 个参数 origin（来自触发这次自动采集的请求）——
   自动隐藏/恢复改了 products.is_hidden 后要清公开缓存，清缓存需要站点 origin。
   v7.30（老板 12-28：线上大量过期商品没被处理）：
     · 抓不到列表（list 为空）**不再直接返回**：照常走一轮盘点（本轮没见到的 missing+1 →
       未上架的清出池、已上架的按 auto_hide 自动隐藏），只把 ok 置 false + msg 说明「本次没抓到」。
   v7.31（老板 12-28：检查算在每天自动采集里面，不开自动就不检查）：
     · 每日任务只服务 auto_collect=1 的平台 → 这里不再有「只核对不新增」的分支，
       原 `noNew: !Number(p.auto_collect)` 传参已去掉（ingestGoodsList 的 noNew 分支保留给别的调用方用）。 */
export async function collectOne(env, p, origin) {
  const mall = String(p.mall_url || '').trim();
  if (!mall) return { id: p.id, name: p.name, ok: false, msg: '未填写商城地址' };

  let list = [];
  let via = 'api';
  let declaredTotal = 0;
  let pageHtml = '';
  try {
    const apiHit = await tryHaokaWeb(mall);
    if (apiHit && apiHit.items && apiHit.items.length) {
      list = apiHit.items;
      declaredTotal = Number(apiHit.total || 0) || 0;
    }
  } catch (e) {}
  if (!list.length) {
    via = 'html';
    try {
      const pg = await fetchPage(mall, 12000, { retry: false });
      if (pg && pg.ok) {
        pageHtml = String(pg.text || '');
        list = parseGoodsList(pageHtml, mall);
      }
    } catch (e) {}
  }

  /* v79c：不再「只新增」——统一走 ingestGoodsList（按归一化链接再按标题认人、刷新已有条目、
     盘点 missing、自动隐藏/恢复、并把已上架资源的内容同步回 products）。
     v7.30：空列表同样进这个函数 —— 抓不到 ≠ 什么都不用判（旧实现在这里 return，
     等于给池里所有过时条目发了免死金牌：missing 永远是 0/1，从不失效也从不清理）。 */
  const ing = await ingestGoodsList(env, { id: p.id, name: p.name }, list, {
    username: 'auto', via: via, html: pageHtml, declaredTotal: via === 'api' ? declaredTotal : 0,
    cap: CAP, source: 'autocollect',
    origin: String(origin || '') /* v7.22（S-18）：自动隐藏/恢复/内容同步后清公开缓存 */
    /* v7.31：不再传 noNew —— 本函数只对开了【每天自动采集】的平台调用（见 listAutoPlatforms） */
  });

  try { await env.DB.prepare("UPDATE external_platforms SET last_auto_at = datetime('now') WHERE id=?").bind(p.id).run(); } catch (e) {}
  const sc = (ing.sync_errors || []);
  const empty = !list.length;
  return {
    id: p.id, name: p.name, ok: !empty, found: list.length, added: ing.added, dup: ing.dup, via: via,
    missing_marked: ing.missing_marked, auto_hidden: ing.auto_hidden, restored: ing.restored,
    patched: ing.patched || 0, skipped_new: ing.skipped_new || 0,
    pool_cleaned: ing.cleaned || 0,
    partial: ing.partial, partial_reason: ing.partial_reason || '',
    msg: empty ? '本次未采集到资源（源站改版或访问被拦截）' : '',
    sync_failed: sc.length, sync_errors: sc.slice(0, 5),
    warn: sc.length ? ('采集完成，但有 ' + sc.length + ' 处自动上下架没同步成功，下次采集会自动重试') : ''
  };
}

/**
 * 每天要采集的平台：开了【每天自动采集】的（且填了商城地址）。
 * v7.31（老板 12-28：检查算在每天自动采集里面，不开自动就不检查）：
 *   撤掉 v7.30 的「或 auto_hide = 1」——只开【源站下架时自动隐藏】的平台不再进每日任务
 *   （auto_hide 只在真去采的时候生效：源站下架 → 本店同款自动隐藏）。
 *   `auto_day` 把 last_auto_at（UTC）换算成北京时间日期，用来判断「今天是否已采集过」。
 */
export async function listAutoPlatforms(env) {
  try {
    const r = await env.DB.prepare("SELECT id, name, mall_url, auto_collect, auto_hide, last_auto_at, date(last_auto_at, '+8 hours') AS auto_day FROM external_platforms WHERE auto_collect = 1 AND COALESCE(mall_url,'') <> '' ORDER BY sort ASC, id ASC").all();
    return (r && r.results) || [];
  } catch (e) { return []; }
}

/**
 * 真正干活：按「今天还没检查过」挑平台，最多跑 budget 毫秒，进度写回 state。
 * v7.30：不再靠 state.idx 续跑（那个下标是按平台顺序记的，平台一增删就串位），
 *   改成看每个平台自己的 last_auto_at（北京时间日期 ≠ 今天 = 今天还没检查过）——
 *   每个平台每天保证被检查一次，采完的当天不再重复；预算用完的下次访问接着采剩下的。
 * @param {object} env Workers 环境
 * @param {object} opt { budget?, origin?, force? }
 * @returns {Promise<{day:string,done:boolean,idx:number,total:number,added:number,detail:Array}>}
 */
export async function runAutoCollect(env, opt) {
  opt = opt || {};
  const budget = Number(opt.budget) > 0 ? Number(opt.budget) : BUDGET_MS;
  const origin = String(opt.origin || ''); /* v7.22（S-18）：透传给 collectOne → 清公开缓存用 */
  const day = bjToday();
  const force = !!opt.force;

  await ensureCollect(env);
  const all = await listAutoPlatforms(env);
  const checkedToday = all.filter(function (r) { return String(r.auto_day || '') === day; }).length;
  /* 待采 = 今天还没检查过的（force 时忽略「今天采过」，全部重跑一遍） */
  const rows = force ? all : all.filter(function (r) { return String(r.auto_day || '') !== day; });

  if (!rows.length) {
    await writeSetting(env, STATE_KEY, JSON.stringify({ day: day, idx: all.length, total: all.length, done: true }));
    return { day: day, done: true, idx: all.length, total: all.length, added: 0, detail: [] };
  }

  const t0 = Date.now();
  const detail = [];
  let i = 0;
  while (i < rows.length) {
    /* 至少采一个，之后按预算收手，剩下的下次访问接着来 */
    if (i > 0 && Date.now() - t0 > budget) break;
    const p = rows[i];
    try { detail.push(await collectOne(env, p, origin)); }
    catch (e) {
      /* v7.30：异常也要落 last_auto_at —— 否则这个平台今天会被反复重试，把预算全吃掉 */
      try { await env.DB.prepare("UPDATE external_platforms SET last_auto_at = datetime('now') WHERE id=?").bind(p.id).run(); } catch (eU) {}
      detail.push({ id: p.id, name: p.name, ok: false, msg: '采集失败：' + ((e && e.message) || '') });
    }
    i++;
  }

  const added = detail.reduce(function (a, x) { return a + (x.added || 0); }, 0);
  const left = rows.length - i;
  const done = left <= 0;
  const idxNow = Math.min(all.length, checkedToday + i);
  await writeSetting(env, STATE_KEY, JSON.stringify({ day: day, idx: idxNow, total: all.length, done: done }));

  /* 上次结果摘要（界面用）：只留必要字段，别把 detail 全塞进去 */
  try {
    const fails = detail.filter(function (x) { return !x.ok; }).map(function (x) { return String(x.name || '').slice(0, 20); });
    await writeSetting(env, LAST_KEY, JSON.stringify({
      at: bjNow().slice(0, 16), /* v7.8：原 new Date(Date.now() + 8*3600*1000).toISOString().slice(0,16).replace('T',' ') */
      platforms: detail.length, added: added, fails: fails.slice(0, 8)
    }));
  } catch (e) {}

  return { day: day, done: done, idx: idxNow, total: all.length, added: added, detail: detail };
}

/**
 * 便宜的门卫：给任何一次访问顺手挂上（前台埋点 / 后台打开都调）。
 * opt.force = true 时忽略"今天已完成"，立刻从头再采一遍（后台手动按钮用）。
 * 返回 { started, day, done, idx, total, added, detail } —— 用 waitUntil 时 started=true 但结果稍后才落库。
 */
export async function maybeAutoCollect(context, opt) {
  opt = opt || {};
  const env = context && context.env;
  const out = { started: false, day: bjToday(), done: false, idx: 0, total: 0, added: 0 };
  if (!env || !env.DB) return out;

  const day = out.day;
  const st = opt.force ? { day: '', idx: 0, total: 0, done: false } : await readState(env);

  /* 最常见路径：今天已经全采完 → 只多这一条 SELECT 就返回。
     v7.30：但「已完成」之后如果又新增/新开了自动开关的平台（今天还没检查过），照样要采 ——
     否则老板刚开的平台当天永远不检查。pending 数一条 SQL 就能问出来（索引友好，成本可忽略）。
     v7.31：pending 只数 auto_collect = 1 的平台（与 listAutoPlatforms 同一口径：不开自动就不检查）。 */
  if (st.day === day && st.done) {
    let pending = 0;
    if (opt.force) pending = 1;
    else {
      try {
        const rp = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM external_platforms WHERE auto_collect = 1"
          + " AND COALESCE(mall_url,'') <> '' AND COALESCE(date(last_auto_at, '+8 hours'), '') <> ?"
        ).bind(day).first();
        pending = Number((rp && rp.n) || 0);
      } catch (e) { pending = 0; }
    }
    if (!pending) { out.done = true; out.idx = st.idx; out.total = st.total; return out; }
  }

  if (!opt.force && await lockFresh(env)) { out.idx = st.idx; out.total = st.total; return out; }

  await writeSetting(env, LOCK_KEY, new Date().toISOString().slice(0, 19).replace('T', ' '));

  /* v7.22（S-18）：拿触发这次自动采集的请求 origin（自动隐藏/恢复后清公开缓存用；取不到就留空跳过） */
  const _origin = (function () { try { return new URL(context.request.url).origin; } catch (eO) { return ''; } })();

  const job = async function () {
    try {
      const r = await runAutoCollect(env, { budget: opt.budget, origin: opt.origin || _origin, force: !!opt.force });
      out.done = r.done; out.idx = r.idx; out.total = r.total; out.added = r.added;
    } catch (e) {
      console.error('自动采集失败（不影响访问):', e && e.message);
    } finally {
      try { await writeSetting(env, LOCK_KEY, '1970-01-01 00:00:00'); } catch (e) {}
    }
  };

  /* 手动触发的调用方要结果 → 直接等；普通的顺手挂载 → 交给 waitUntil，页面不排队 */
  if (opt.wait) { await job(); out.started = true; return out; }
  if (context.waitUntil) { context.waitUntil(job()); out.started = true; return out; }
  await job(); out.started = true;
  return out;
}

/* 界面用：今天采没采、上次结果（给设置页【自动采集】弹窗读） */
export async function autoCollectStatus(env) {
  const day = bjToday();
  let st = { day: '', idx: 0, total: 0, done: false };
  try { st = await readState(env); } catch (e) {}
  let last = null;
  try {
    const raw = await readSetting(env, LAST_KEY);
    if (raw) last = JSON.parse(raw);
  } catch (e) {}
  /* v7.33（老板：信息要做全、别用逗号堆成一句）——多回一个真实字段 autoHide：
     平台台账里【源站下架时自动隐藏】这个开关开着的有几个。与 autoOn 同一句 SQL 里取，不多查一次库。 */
  let platforms = 0, autoOn = 0, autoHide = 0, lastAuto = '';
  try {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN auto_collect=1 THEN 1 ELSE 0 END) AS a, SUM(CASE WHEN auto_hide=1 THEN 1 ELSE 0 END) AS h, MAX(last_auto_at) AS t FROM external_platforms").first();
    if (r) { platforms = Number(r.n) || 0; autoOn = Number(r.a) || 0; autoHide = Number(r.h) || 0; lastAuto = String(r.t || ''); }
  } catch (e) {}
  return {
    day: day,
    todayDone: !!(st.day === day && st.done),
    progress: st.day === day ? { idx: st.idx, total: st.total } : { idx: 0, total: 0 },
    lastAutoAt: lastAuto,
    last: last,
    platforms: platforms,
    autoOn: autoOn,
    autoHide: autoHide
  };
}
