/** analyze.cjs —— 只读分析已采集的 JSON，输出表格到 stdout */
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out');
const R = (f) => JSON.parse(fs.readFileSync(path.join(OUT, f + '.json'), 'utf8'));

const s30 = R('stats_30d'), s7 = R('stats_7d'), s1 = R('stats_1d');
const l30 = R('logs_30d_all'), l7 = R('logs_7d_all');
const v30 = R('vitals_30d'), v7 = R('vitals_7d'), v1 = R('vitals_1d');
const e30 = R('errors_30d'), e7 = R('errors_7d');
const P = R('products_all');

const lines = [];
const p = (x) => lines.push(x);

p('### 资源目录');
p(`products total=${P.total} online=${P.list.filter(x => x.is_online && !x.is_hidden).length} hidden/offline=${P.list.filter(x => !(x.is_online && !x.is_hidden)).length}`);

p('\n### ① stats 30天 three-type');
p('| 指标 | 30天 | 前30天 | 7天 | 今天 |');
p('|---|---|---|---|---|');
p(`| 浏览 view | ${s30.overview.views} | ${s30.overview_prev.views} | ${s7.overview.views} | ${s1.overview.views} |`);
p(`| 咨询 contact | ${s30.overview.contacts} | ${s30.overview_prev.contacts} | ${s7.overview.contacts} | ${s1.overview.contacts} |`);
p(`| 解锁 resource_unlock | ${s30.overview.resource_unlocks} | ${s30.overview_prev.resource_unlocks} | ${s7.overview.resource_unlocks} | ${s1.overview.resource_unlocks} |`);
p(`| 收藏 favorite | ${s30.overview.favorites} | ${s30.overview_prev.favorites} | ${s7.overview.favorites} | ${s1.overview.favorites} |`);
p(`| 绑定设备 bindings(存量) | ${s30.overview.bindings} | - | ${s7.overview.bindings} | - |`);

p('\n### 60天全部埋点构成（recent 全量 ' + s30.recent.length + ' 条，未截断=' + (!s30.recent_truncated) + '）');
const byType = {}; s30.recent.forEach(x => byType[x.type] = (byType[x.type] || 0) + 1);
p('| type | 条数 |'); p('|---|---|');
Object.entries(byType).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => p(`| ${k} | ${n} |`));

p('\n### 每日浏览趋势（北京时间）');
p('| 日期 | 浏览 | 咨询 | 收藏 |');
p('|---|---|---|---|');
s30.trend.forEach(t => p(`| ${t.day} | ${t.views} | ${t.contacts} | ${t.favorites} |`));

p('\n### 按资源（30天）');
p('| id | 标题 | 浏览 | 咨询 | 解锁 | 收藏 | 咨询率 |');
p('|---|---|---|---|---|---|---|');
s30.byProduct.forEach(x => {
  const rate = x.views ? ((x.contacts / x.views) * 100).toFixed(1) + '%' : '-';
  p(`| ${x.id} | ${x.title} | ${x.views} | ${x.contacts} | ${x.resource_unlocks} | ${x.favorites} | ${rate} |`);
});

p('\n### ③ audit_log 30天');
p('| 动作 | 次数 | 占全部 |'); p('|---|---|---|');
l30.summary.actions.forEach(a => p(`| ${a.action} | ${a.n} | ${(a.n / l30.total * 100).toFixed(1)}% |`));
p(`\n总计 ${l30.total} 条；账号 ${l30.summary.people.length} 个`);
p('| 账号 | 条数 |'); p('|---|---|---|');
l30.summary.people.forEach(x => p(`| ${x.who} | ${x.n} |`));

// 分钟级聚集
const byMin = {};
l30.list.forEach(r => { const d = new Date(r.at.replace(' ', 'T') + 'Z'); const k = new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 16); byMin[k] = (byMin[k] || 0) + 1; });
const burst10 = Object.values(byMin).filter(n => n >= 10).reduce((a, b) => a + b, 0);
p(`\n分钟级聚集：共 ${Object.keys(byMin).length} 个活跃分钟；单分钟 ≥10 条动作的事件合计 ${burst10} 条（占 ${(burst10 / l30.total * 100).toFixed(1)}%）；最猛单分钟 ${Math.max(...Object.values(byMin))} 条`);

// 动作 × 天
const actDay = {};
l30.list.forEach(r => {
  const d = new Date(r.at.replace(' ', 'T') + 'Z');
  const bj = new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 10);
  actDay[bj] = actDay[bj] || {}; actDay[bj][r.action] = (actDay[bj][r.action] || 0) + 1;
});
p('\n### 每日后台操作（北京时间）');
p('| 日期 | 操作数 | 主要动作 |'); p('|---|---|---|');
Object.keys(actDay).sort().forEach(d => {
  const o = actDay[d]; const sum = Object.values(o).reduce((a, b) => a + b, 0);
  const main = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k}×${v}`).join('、');
  p(`| ${d} | ${sum} | ${main} |`);
});
const d161719 = ['2026-11-16', '2026-11-17', '2026-11-19'].reduce((a, d) => a + Object.values(actDay[d] || {}).reduce((x, y) => x + y, 0), 0);
p(`\n11-16/17/19 三天合计 ${d161719} 条，占 30 天 ${(d161719 / l30.total * 100).toFixed(1)}%`);

p('\n### ④ web_vitals');
p('| 周期 | 样本 | LCP p75 | CLS p75 | INP p75 | LCP好比例 | 手机样本 | 桌面样本 |');
p('|---|---|---|---|---|---|---|---|');
[[ '30天', v30], ['7天', v7], ['今天', v1]].forEach(([lbl, v]) => p(`| ${lbl} | ${v.total} | ${v.overall.lcp} | ${v.overall.cls} | ${v.overall.inp} | ${v.good.lcp}% | ${v.split.mobile.n} | ${v.split.desktop.n} |`));
p('\n按页面（30天）：');
p('| 页面 | 样本 | 占比 | LCP p75 | TTFB p75 | 手机占比 |');
p('|---|---|---|---|---|---|');
v30.pages.forEach(x => p(`| ${x.path} | ${x.n} | ${(x.n / v30.total * 100).toFixed(1)}% | ${x.lcp} | ${x.ttfb} | ${x.mobile}% |`));

p('\n### ⑤ client_errors');
p('| 周期 | 条数 | 累计次数 | 不同设备 |'); p('|---|---|---|---|');
p(`| 30天 | ${e30.total} | ${e30.hits} | ${e30.devices} |`);
p(`| 7天 | ${e7.total} | ${e7.hits} | ${e7.devices} |`);
p('\n按页面（30天）：');
p('| 页面 | 条数 | 累计次数 |'); p('|---|---|---|');
e30.byPage.forEach(x => p(`| ${x.page} | ${x.n} | ${x.hits} |`));
p('\n明细（30天 Top20，含 UA 标记）：');
p('| 最后发生 | 次数 | 类型 | 页面 | 消息 | UA 类型 |');
p('|---|---|---|---|---|---|');
e30.list.forEach(r => {
  const ua = r.ua || '';
  const isMobile = /Mobile|Android|iPhone/.test(ua) ? '手机' : /HeadlessChrome/.test(ua) ? '无头浏览器' : '桌面';
  p(`| ${(r.last_at || '').slice(5, 16)} | ${r.cnt} | ${r.kind} | ${r.page} | ${String(r.msg).slice(0, 46)} | ${isMobile} |`);
});

p('\n### 采集耗时');
fs.writeFileSync(path.join(__dirname, 'report-tables.md'), lines.join('\n'));
console.log(lines.join('\n'));
