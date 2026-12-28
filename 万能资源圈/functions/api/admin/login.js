/**
 * POST /api/admin/login
 * 管理员登录：校验用户名密码（带盐哈希），签发 token（24小时过期）
 * 登录限流：连续失败后锁定，锁定时间随失败次数递增（5分钟起步，最多24小时）
 * body: { username, password }
 * 成功返回 { token, username }
 */
import { json, readJSON, verifyPassword, upgradePasswordHash, randomToken, ensureAdminUsers } from '../../_utils.js';

// 获取客户端 IP
function getClientIP(request) {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0].trim() ||
    request.headers.get('X-Real-IP') ||
    ''
  );
}

// 计算锁定时间（分钟）：5次内不锁，第5次失败开始算，每5次增加一档，每档10分钟，最多24小时
function calcLockMinutes(failedCount) {
  if (failedCount < 5) return 0;
  var level = Math.floor(failedCount / 5); // 第5次=1档，第10次=2档...
  return Math.min(level * 10, 1440);
}

export async function onRequestPost(context) {
  const { env, request } = context;

  try {
    // 检查数据库绑定是否生效
    if (!env.DB) {
      return json({ ok: false, msg: '系统未就绪，请联系管理员' }, 500);
    }

    const body = await readJSON(request);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const ip = getClientIP(request);

    if (!username || !password) return json({ ok: false, msg: '请输入账号和密码' }, 400);
    // R307 U9（用户 09-30 拍板）：后端密码校验加 50 字符上限——与前端 maxlength=50 一致，
    // 超长直接拒绝，不进哈希比对
    if (password.length > 50) return json({ ok: false, msg: '密码最多 50 个字符' }, 400);

    // 1. 检查是否被锁定
    const attempt = await env.DB.prepare(
      'SELECT failed_count, locked_until FROM login_attempts WHERE ip = ? AND username = ?'
    ).bind(ip, username).first();

    if (attempt && attempt.locked_until) {
      const now = new Date();
      const lockUntil = new Date(attempt.locked_until.replace(' ', 'T') + 'Z');
      if (now < lockUntil) {
        const remainMin = Math.ceil((lockUntil - now) / 60000);
        const remainSec = Math.ceil((lockUntil - now) / 1000);
        return json({ ok: false, msg: `尝试次数过多，请 ${remainMin} 分钟后再试`, retryAfter: remainSec }, 429); // v294：125 返回retryAfter供前端显示
      }
    }

    // 2. 查找管理员：先查超级管理员（admins），未命中再查子账号（admin_users，v439 #116）
    let row = await env.DB.prepare('SELECT * FROM admins WHERE username = ?').bind(username).first();
    let isSub = false;
    if (!row) {
      await ensureAdminUsers(env);
      const sub = await env.DB.prepare("SELECT * FROM admin_users WHERE username = ? AND deleted_at IS NULL").bind(username).first();
      if (sub) {
        if (!sub.status) { await recordFailure(env, ip, username, attempt); return json({ ok: false, msg: '该账号已停用，请联系管理员' }, 403); }
        /* #116：应急冻结期间子账号一律拒绝登录（超级管理员不受影响） */
        try {
          const fz = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sub_freeze'").first();
          if (fz && fz.value === '1') return json({ ok: false, msg: '该功能未开放' }, 403);
        } catch (e) { /* 查询失败不拦登录（requirePerm 仍会拦操作） */ }
        row = sub; isSub = true;
      }
    }
    if (!row) {
      await recordFailure(env, ip, username, attempt);
      return json({ ok: false, msg: '账号或密码错误' }, 401);
    }

    // 3. 验证密码（R29：兼容旧 SHA256 与新 PBKDF2；旧格式验证通过后自动升级重哈希，用户无感知）
    const v = await verifyPassword(password, row);
    if (!v.ok) {
      await recordFailure(env, ip, username, attempt);
      return json({ ok: false, msg: '账号或密码错误' }, 401);
    }
    if (v.needUpgrade && !isSub) {
      try { await upgradePasswordHash(env, row.id, password); } catch (e) { console.error('密码哈希升级失败（不影响登录):', e); }
    }

    // 4. 登录成功：清除失败记录
    if (attempt) {
      await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ? AND username = ?')
        .bind(ip, username).run();
    }
    /* #116：子账号登录成功记最近活跃（子账号管理列表展示用） */
    if (isSub) {
      try { await env.DB.prepare("UPDATE admin_users SET last_seen = datetime('now') WHERE id = ?").bind(row.id).run(); } catch (e) { /* 不影响登录 */ }
    }

    // 5. 签发新 token（24 小时过期，允许多设备同时登录）；#116：子账号会话标 utype='u'
    const token = randomToken();
    await env.DB.prepare(
      "INSERT INTO sessions (token, admin_id, utype, expires_at) VALUES (?, ?, ?, datetime('now', '+24 hours'))"
    ).bind(token, row.id, isSub ? 'u' : 'a').run();

    // R30-#4：令牌只写进 HttpOnly Cookie（网页脚本读不到），不再随响应体下发
    // R298：60 天清理统一移到 track.js 每日清理，登录成功不再捎带删除

    const cookie = [
      'wnzyq_token=' + encodeURIComponent(token),
      'HttpOnly',
      'Secure',
      'SameSite=Lax',
      'Path=/',
      'Max-Age=86400',
    ].join('; ');
    /* v439 #63：新设备登录记录（详细设备信息）+ 审计 */
    try {
      const { recordAdminLogin, audit } = await import('../../_utils.js'); /* v789 修 H5：原来少一层 ../ —— _utils.js 在 functions/ 顶层，admin/ 下必须 ../../。
         路径解析失败 → 登录审计和 recordAdminLogin 从来没执行过（且被 catch 静默吞掉），
         导致「谁什么时候登录过后台」完全无留痕、新设备登录告警整体失效。 */
      await recordAdminLogin(env, request, row.username); /* v789：传真实账号（登录请求里没有新 cookie，反查会落成 admin） */
      await audit(env, request, '登录', '管理后台', row.username);
    } catch (e0) {}
    /* v7.22（S-04）：**清理触发冗余** —— 原来全仓只有前台 /api/track 会调 maybeDailyCleanup，
       站点没访客、只有管理员用后台 → 永远不清理、不归档、不写存储报告。
       现在登录成功也顺带触发同一个每日清理（waitUntil 后台跑、失败绝不影响登录；10 分钟进程内节流 +
       last_cleanup_date 双重幂等，多触发几次也只是多跑几片预算内的小片）。 */
    try {
      const job = import('../../_cleanup.js')
        /* v7.22（S-24）：把本次请求的 origin 传进去 —— 清理真删掉图仓对象时才能顺手失效边缘缓存 */
        .then(function (m) { return m.maybeDailyCleanup(env, { request: request }); })
        .catch(function (e1) { console.error('登录触发每日清理失败（不影响登录）:', e1 && e1.message); });
      if (context.waitUntil) context.waitUntil(job);
    } catch (eC) { console.error('每日清理挂载失败（不影响登录）:', eC && eC.message); }
    /* v7.30（老板 12-28：平台 2/3/4 从没被自动检查过）：
       **自动采集的触发冗余** —— 原来只有前台 /api/track 会调 maybeAutoCollect，
       站点没访客、只有管理员用后台时，每天根本没人触发「源站下架自动隐藏」。
       登录成功也顺手挂一次（waitUntil 后台跑、失败绝不影响登录；今天全检查过时只多一条 SELECT）。 */
    try {
      const jobA = import('../../_autocollect.js')
        .then(function (m) { return m.maybeAutoCollect(context); })
        .catch(function (eA) { console.error('登录触发自动采集失败（不影响登录）:', eA && eA.message); });
      if (context.waitUntil) context.waitUntil(jobA);
    } catch (eAC) { console.error('自动采集挂载失败（不影响登录）:', eAC && eAC.message); }
    return json({ ok: true, username: row.username }, 200, { 'Set-Cookie': cookie });
  } catch (e) {
    // R27：错误细节只进服务端日志，对外返回通用提示（与 _middleware.js 全局错误策略对齐，避免泄露内部信息）
    console.error('登录失败：', e);
    /* v616：数据库不可用（D1 额度用尽/连接失败/表缺失）时不能只说【开小差了】——
       老板和用户会一直重试，也看不出是维护。给一个明确、可等待的提示。 */
    const _m = String((e && e.message) || e).toLowerCase();
    const _dbDown = ['exceeded d1', 'daily row read limit', 'd1_error', 'database is locked', 'no such table', 'network connection lost', 'storage operation exceeded'].some(function (p) { return _m.indexOf(p) >= 0; });
    if (_dbDown) {
      return json({ ok: false, code: 'DB_BUSY', msg: '系统维护中，请稍后' }, 503, { 'Retry-After': '600' });
    }
    return json({ ok: false, msg: '服务器开小差了，请重试' }, 500);
  }
}

// 记录登录失败：更新失败次数和锁定时间（5次内不锁定）
async function recordFailure(env, ip, username, existing) {
  const newCount = (existing?.failed_count || 0) + 1;
  const lockMin = calcLockMinutes(newCount);
  const lockedUntil = lockMin > 0 ? `datetime('now', '+${lockMin} minutes')` : "''";

  if (existing) {
    await env.DB.prepare(
      `UPDATE login_attempts SET failed_count = ?, locked_until = ${lockedUntil}, last_attempt = datetime('now') WHERE ip = ? AND username = ?`
    ).bind(newCount, ip, username).run();
  } else {
    await env.DB.prepare(
      `INSERT INTO login_attempts (ip, username, failed_count, locked_until) VALUES (?, ?, ?, ${lockedUntil})`
    ).bind(ip, username, newCount).run();
  }
}
