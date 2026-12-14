/**
 * test-login-audit.cjs —— 只读回归：验证 H5（登录留痕）修好后的三个判据
 * 唯一写操作 = 一次正常登录（会新增 session / audit_log / admin_logins 各 1 行，属运维数据不是业务数据）
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const BASE = 'https://wnzyq.pages.dev';
const OUT = path.join(__dirname, 'out');
const CRED = JSON.parse(fs.readFileSync('C:/Users/万能的大熊/Desktop/部署文件/测试/万能资源圈-站外文档/万能资源圈-工作档案/dev/test-credentials.json', 'utf8'));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

(async () => {
  const b = await chromium.launch({ executablePath: EDGE });
  /* 自测标注约定（audit-perm 提出）：探针请求一律带 UA 标记，便于在 admin_logins 里按 UA 剔除自测行。
     ⚠ 注意：audit_log 表**没有 UA 列**，所以 登录 审计行无法按 UA 过滤 —— 这里额外落一份本地台账
     out/probe-ledger.json（记录探针产生的 audit_log id / 时间 / 动作），做 30 天切片时按 id 精确排除。 */
  const UA = 'audit-usage-login-probe/1.0';
  const ctx = await b.newContext({ viewport: { width: 1600, height: 950 }, userAgent: UA + ' (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0' });
  const p = await ctx.newPage();
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });

  const ledgerPath = path.join(OUT, 'probe-ledger.json');
  const ledger = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) : [];

  const before = await p.evaluate(async () => {
    const r = await (await fetch('/api/admin/logs?page=1&size=20&days=1', { credentials: 'same-origin' })).json();
    return r && r.total;
  });

  const login = await p.evaluate(async (cred) => {
    const r = await fetch('/api/admin/login', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cred.user, password: cred.pass }),
    });
    return { status: r.status, body: await r.text() };
  }, CRED);

  const after = await p.evaluate(async () => {
    const logs = await (await fetch('/api/admin/logs?page=1&size=20&days=1', { credentials: 'same-origin' })).json();
    const info = await (await fetch('/api/admin/info', { credentials: 'same-origin' })).json();
    const dash = await (await fetch('/api/admin/dashboard?v=probe', { credentials: 'same-origin' })).json();
    return { logs, info, version: dash && dash.version };
  });

  const res = {
    version: after.version,
    totalBefore: before,
    totalAfter: after.logs && after.logs.total,
    loginRows: (after.logs && after.logs.list || []).filter(x => x.action === '登录'),
    loginPeople: (after.logs && after.logs.summary && after.logs.summary.people) || [],
    loginActions: (after.logs && after.logs.summary && after.logs.summary.actions) || [],
    infoDeltaLogin: after.info && after.info.delta && after.info.delta.login,
    infoRecentLoginRows: ((after.info && after.info.recent) || []).filter(x => String(x.type || x.action || '') === 'login' || x.action === '登录').slice(0, 6),
    infoKeys: after.info ? Object.keys(after.info) : null,
  };
  fs.writeFileSync(path.join(OUT, 'regress_login.json'), JSON.stringify({ login, ...res }, null, 1));

  /* 台账：把本次探针产生的 登录 行（含 id）记下来，供日后 30 天切片精确排除 */
  res.loginRows.forEach(r => ledger.push({ at: r.at, id: r.id, action: r.action, who: r.who, ua: UA, kind: 'login-probe' }));
  ledger.push({ at: new Date().toISOString(), kind: 'run', note: 'login-probe', loginRows: res.loginRows.length, deltaLogin: res.infoDeltaLogin, version: res.version });
  fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1));

  console.log(JSON.stringify({ login, ...res }, null, 1));
  await b.close();
})().catch(e => { console.error('ERR:', e.message.slice(0, 200)); process.exit(1); });
