/**
 * GET /api/admin/vitals?days=7 —— 真实访客性能（p75）
 *
 * 为什么用 p75 而不是平均值：
 *   平均值会被"网速快的那批人"拉低，看不出真实体感。Google 的 Core Web Vitals 一律用 p75：
 *   意思是【75% 的访客体验比这个数更好】。它描述的是"大多数人"，不是"平均人"。
 *
 * 判定线（Google 现行口径）：
 *   LCP ≤2500 好 / ≤4000 待改进 / >4000 差
 *   CLS ≤0.1  好 / ≤0.25 待改进 / >0.25 差
 *   INP ≤200  好 / ≤500  待改进 / >500  差
 *
 * 权限：sensitive.super（和前端报错同级——这是运维数据）
 * 保留：**60 天**（v7.7 统一；改造前这里是 90 天，与全站 60 天口径不一致）。
 *       v7.7 起本文件不再自己 DELETE —— 清理由 `functions/_cleanup.js` 统一负责
 *       （SIMPLE_TABLES: `{ name: 'web_vitals', dateCol: 'created_at' }`，每日 maybeDailyCleanup 触发）。
 */
import { json, requirePerm } from '../../_utils.js';

const MAX_ROWS = 5000; /* 样本上限：几百条就足够看 p75，取太多没意义还费 CPU */

function p75(arr) {
  const a = arr.filter(x => x != null && x > 0).sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.min(a.length - 1, Math.floor(a.length * 0.75))];
}
const r1 = v => (v == null ? null : Math.round(v * 100) / 100);

function grade(metric, v) {
  if (v == null) return '';
  if (metric === 'lcp') return v <= 2500 ? 'good' : v <= 4000 ? 'mid' : 'bad';
  if (metric === 'cls') return v <= 0.1 ? 'good' : v <= 0.25 ? 'mid' : 'bad';
  if (metric === 'inp') return v <= 200 ? 'good' : v <= 500 ? 'mid' : 'bad';
  if (metric === 'ttfb') return v <= 800 ? 'good' : v <= 1800 ? 'mid' : 'bad';
  return '';
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const auth = await requirePerm(env, request, 'system.vitals');
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const days = [1, 7, 30].indexOf(parseInt(url.searchParams.get('days') || '7', 10)) >= 0
    ? parseInt(url.searchParams.get('days') || '7', 10) : 7;

  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS web_vitals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      path TEXT NOT NULL DEFAULT '',
      lcp REAL NOT NULL DEFAULT 0, cls REAL NOT NULL DEFAULT 0, inp REAL NOT NULL DEFAULT 0,
      fcp REAL NOT NULL DEFAULT 0, ttfb REAL NOT NULL DEFAULT 0,
      vw INTEGER NOT NULL DEFAULT 0, conn TEXT NOT NULL DEFAULT '', ip_hash TEXT NOT NULL DEFAULT ''
    )`).run();
  } catch (e) {}

  /* v7.7（老板 12-23 第 1 条【同类逻辑必须归一成一套标准】）：这里的"读取时顺手删超期数据"已删除。
     原来这里按 KEEP_DAYS=90 删，而全站统一口径是 60 天 —— 同一件事两个天数。
     现在 web_vitals 的 60 天清理由 `functions/_cleanup.js` 统一负责（SIMPLE_TABLES 里
     `{ name: 'web_vitals', dateCol: 'created_at' }`，每日 maybeDailyCleanup 触发），本接口只读不删。 */

  const RANGE = days === 1
    ? "created_at >= datetime('now', '+8 hours', 'start of day', '-8 hours')"
    : "created_at >= datetime('now', '-" + days + " day')";

  try {
    const rows = await env.DB.prepare(
      'SELECT path, lcp, cls, inp, fcp, ttfb, vw FROM web_vitals WHERE ' + RANGE + ' ORDER BY id DESC LIMIT ' + MAX_ROWS
    ).all();

    const all = (rows && rows.results) || [];
    /* 自检脚本会用 /__p75_probe 这类路径灌已知值来验 p75 算法。
       这些样本必须从**真实统计**里排除，否则会把 p75 拉高（10 条探针能占 18% 的权重），
       老板看到的就是假数字。但 pages 里保留它们（带标记），方便排查"测试到底写没写进去"。 */
    const list = all.filter(x => !/^\/__/.test(x.path || ''));
    const total = list.length;

    const overall = {
      lcp: r1(p75(list.map(x => x.lcp))),
      cls: r1(p75(list.map(x => x.cls))),
      inp: r1(p75(list.map(x => x.inp))),
      fcp: r1(p75(list.map(x => x.fcp))),
      ttfb: r1(p75(list.map(x => x.ttfb)))
    };

    /* 达标率：有多少比例的样本落在【好】里 —— 比单个 p75 更能说明整体 */
    const goodRate = (metric, thres) => {
      const vals = list.map(x => x[metric]).filter(v => v > 0);
      if (!vals.length) return null;
      const ok = vals.filter(v => v <= thres).length;
      return Math.round((ok / vals.length) * 100);
    };

    /* 按页面分组：哪个页面最慢，一眼看出来（含探针，标记出来） */
    const byPath = {};
    all.forEach(x => {
      const k = x.path || '/';
      (byPath[k] = byPath[k] || []).push(x);
    });
    const pages = Object.keys(byPath).map(k => {
      const arr = byPath[k];
      return {
        path: k,
        test: /^\/__/.test(k),
        n: arr.length,
        lcp: r1(p75(arr.map(x => x.lcp))),
        cls: r1(p75(arr.map(x => x.cls))),
        inp: r1(p75(arr.map(x => x.inp))),
        ttfb: r1(p75(arr.map(x => x.ttfb))),
        mobile: Math.round((arr.filter(x => x.vw > 0 && x.vw < 768).length / arr.length) * 100)
      };
    }).sort((a, b) => b.n - a.n);

    /* 手机 vs 桌面：这两个群体的差距，往往比"优化前后"的差距还大 */
    const mob = list.filter(x => x.vw > 0 && x.vw < 768);
    const desk = list.filter(x => x.vw >= 768);
    const split = {
      mobile: { n: mob.length, lcp: r1(p75(mob.map(x => x.lcp))), cls: r1(p75(mob.map(x => x.cls))), inp: r1(p75(mob.map(x => x.inp))) },
      desktop: { n: desk.length, lcp: r1(p75(desk.map(x => x.lcp))), cls: r1(p75(desk.map(x => x.cls))), inp: r1(p75(desk.map(x => x.inp))) }
    };

    return json({
      ok: true, days, total,
      overall,
      grade: {
        lcp: grade('lcp', overall.lcp), cls: grade('cls', overall.cls),
        inp: grade('inp', overall.inp), ttfb: grade('ttfb', overall.ttfb)
      },
      good: {
        lcp: goodRate('lcp', 2500), cls: goodRate('cls', 0.1), inp: goodRate('inp', 200), ttfb: goodRate('ttfb', 800)
      },
      split,
      pages: pages.slice(0, 10)
    });
  } catch (e) {
    return json({ ok: true, total: 0, overall: {}, pages: [], msg: '读取失败' });
  }
}
