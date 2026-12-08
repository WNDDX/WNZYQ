/**
 * collect.cjs —— 只读采集真实使用数据（audit-usage）
 * 只发 GET；唯一一次 POST 是 /api/admin/login 取会话。
 * 不点任何后台按钮、不写任何业务数据。
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const BASE = 'https://wnzyq.pages.dev';
const OUT = path.join(__dirname, 'out');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const CRED = JSON.parse(fs.readFileSync('C:/Users/万能的大熊/Desktop/部署文件/测试/万能资源圈-站外文档/万能资源圈-工作档案/dev/test-credentials.json', 'utf8'));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

function bjDay(offsetDays) {
  return new Date(Date.now() + 8 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);
}
const TODAY = bjDay(0);
const D7 = bjDay(-6);
const D30 = bjDay(-29);

const TARGETS = [
  { id: 'stats_30d', url: `/api/admin/stats?start_date=${D30}&end_date=${TODAY}&recent_limit=1000` },
  { id: 'stats_7d', url: `/api/admin/stats?start_date=${D7}&end_date=${TODAY}&recent_limit=1000` },
  { id: 'stats_1d', url: `/api/admin/stats?start_date=${TODAY}&end_date=${TODAY}&recent_limit=1000` },
  { id: 'logs_30d_all', url: '/api/admin/logs?page=1&size=0&days=30' },
  { id: 'logs_7d_all', url: '/api/admin/logs?page=1&size=0&days=7' },
  { id: 'logs_1d_all', url: '/api/admin/logs?page=1&size=0&days=1' },
  { id: 'vitals_30d', url: '/api/admin/vitals?days=30' },
  { id: 'vitals_7d', url: '/api/admin/vitals?days=7' },
  { id: 'vitals_1d', url: '/api/admin/vitals?days=1' },
  { id: 'errors_30d', url: '/api/admin/errors?days=30&page=1&size=100&q=' },
  { id: 'errors_7d', url: '/api/admin/errors?days=7&page=1&size=100&q=' },
  { id: 'products_all', url: '/api/admin/products?page=1&page_size=100' },
  { id: 'categories', url: '/api/admin/categories' },
  { id: 'dashboard', url: '/api/admin/dashboard?v=1' },
  { id: 'users', url: '/api/admin/users' },
];

(async () => {
  const browser = await chromium.launch({ executablePath: EDGE });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });

  const login = await page.evaluate(async (cred) => {
    const r = await fetch('/api/admin/login', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cred.user, password: cred.pass }),
    });
    return { status: r.status, body: (await r.text()).slice(0, 120) };
  }, CRED);
  console.error('[login]', JSON.stringify(login));

  const meta = { today: TODAY, d7: D7, d30: D30, login };
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));

  for (const t of TARGETS) {
    const r = await page.evaluate(async (url) => {
      const t0 = performance.now();
      const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
      const txt = await res.text();
      const ms = Math.round(performance.now() - t0);
      return { status: res.status, bytes: txt.length, ms, txt };
    }, t.url);
    let json = null;
    try { json = JSON.parse(r.txt); } catch (e) {}
    fs.writeFileSync(path.join(OUT, t.id + '.json'), JSON.stringify(json || { raw: r.txt.slice(0, 500) }, null, 1));
    console.error(`[got] ${t.id} ${r.status} ${r.bytes}B ${r.ms}ms ok=${json && json.ok}`);
  }

  await browser.close();
})().catch(e => { console.error('ERR:', e.message.slice(0, 300)); process.exit(1); });
