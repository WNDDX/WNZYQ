/**
 * GET /api/admin/info?last=<ISO时间>
 * 信息中心（需登录）：距上次查看的增量 + 今日概览 + 明细列表（谁/什么时候/做了什么）
 * 数据源：stats 表（view/contact/resource_unlock）+ resource_bindings 表（领取绑定），不建新表
 */
import { json, requireAuth, requirePerm, ensureAdminUsers, ensureBindingsTable, ensureStatsColumns, bjToday } from '../../_utils.js';

export async function onRequestGet(context) {
  try { /* v440 自诊断壳：线上真库错误直出 */
  const { env, request } = context;
  await ensureAdminUsers(env); /* v440 修复：移到解构后（此前 env 未初始化即引用 → 500） */

  /* v789：老库的 admin_logins 没有 admin 列 —— UNION 引用它之前必须确保存在，否则整条查询 500 */
  try { await env.DB.prepare("ALTER TABLE admin_logins ADD COLUMN admin TEXT NOT NULL DEFAULT ''").run(); } catch (eCol) {}
  const auth = await requirePerm(env, request, 'info.view');
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  let last = url.searchParams.get('last') || '';
  /* v434 修复：接受带 Z 结尾的 ISO（旧前端 markSeen 存的格式），归一化后使用 */
  if (/Z$/.test(last)) last = last.slice(0, 19).replace('T', ' ');
  if (!/^\d{4}-\d{2}-\d{2}[T ][0-9:.]+$/.test(last)) {
    // 无有效上次时间：默认取 24 小时前（首次使用不亮红点只看概览）
    last = new Date(Date.now() - 86400000).toISOString().slice(0, 19).replace('T', ' ');
  }
  last = last.slice(0, 19).replace('T', ' ');

  // 30 天封顶（防数字爆炸，与统计页最大范围同口径）——v434 修复：原多加了 +8h 使下限前移 8 小时
  const floor = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  if (last < floor) last = floor;
  /* v454：明细流窗口 = 最近 7 天（和【距上次查看】解耦） */
  // 今日 0 点（北京口径，与统计页一致）
  const todayBJ = bjToday(); /* v7.8：全站唯一实现（原 new Date(Date.now() + BJ)… 本地写法已收敛） */
  const todayStartUTC = new Date(new Date(todayBJ + 'T00:00:00+08:00').getTime() - 0).toISOString().slice(0, 19).replace('T', ' ');

  /* v587 用户 11-08：【全部统一 0 点刻度】。明细窗口原为【最近 24 小时】滚动窗口，与【今日概览】的自然日口径对不上，两个数永远打架。 */
  const windowStart = todayStartUTC; /* v458：老板拍板【一天内的可以了】——明细窗口 7 天收成 24 小时 */


  await ensureBindingsTable(env);
  try { await ensureStatsColumns(env); } catch (eS) {} /* v441b：stats.region 幂等补列（明细 SQL 用 s.region，缺列即报错） */
  /* v439 #63/#64：登录/审计表兜底建表（首次使用前确保 recent UNION 不因缺表 500） */
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS admin_logins (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), device TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '', ua TEXT NOT NULL DEFAULT '')").run();
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), admin TEXT NOT NULL DEFAULT 'admin', action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '')").run();
    /* v7xx（fix-perm 实测）：补列必须在**建表之后**再跑一次。
       上面第 16 行那条 ALTER 是"给老库补列"用的，但新装库里 admin_logins 根本不存在 →
       它静默失败 → 这里 CREATE 出来的表没有 admin 列 → 下面 recent 的 UNION 引用 g.admin
       直接 `no such column: g.admin`，整个信息中心返回 ok:false（实测复现：
       `{"ok":false,"msg":"信息中心错误：no such column: g.admin"}`）。
       现在建完表立刻补一次，两条路径（老库 / 新库）都能拿到 admin 列。 */
    try { await env.DB.prepare("ALTER TABLE admin_logins ADD COLUMN admin TEXT NOT NULL DEFAULT ''").run(); } catch (eCol2) {}
  } catch (e) {}

  const whoFilter = (url.searchParams.get('who') || '').slice(0, 20); /* #116：按人筛选留痕 */
  const isSub = auth.role !== 'super';
  const [dView, dContact, dUnlock, dFav, dBind, dLogin, dAudit, tView, tContact, tUnlock, tFav, tBind, recent] = await Promise.all([ /* v439：+登录增量+#116 下级动作增量；v735 条8 A1/A2：+收藏 */
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='view' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='contact' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='resource_unlock' AND created_at > ?1").bind(todayStartUTC).first(),
    /* v735 条8 A1：第 5 格【新增收藏】——与另外四项完全同口径（今日 0 点起，北京时间）。 */
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='favorite' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM resource_bindings WHERE created_at > ?1').bind(todayStartUTC).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM admin_logins WHERE created_at > ?1').bind(last).first().catch(() => ({ n: 0 })),
    env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE created_at > ?1 AND admin != 'admin'").bind(last).first().catch(() => ({ n: 0 })), /* #116：下级动作增量（排除超级管理员自己的 admin 记录） */
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='view' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='contact' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='resource_unlock' AND created_at > ?1").bind(todayStartUTC).first(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM stats WHERE type='favorite' AND created_at > ?1").bind(todayStartUTC).first(), /* v735 条8 A2：【今日概览】里的收藏 */
    env.DB.prepare('SELECT COUNT(*) AS n FROM resource_bindings WHERE created_at > ?1').bind(todayStartUTC).first(),
    // 明细：stats 事件（含资源名）+ 绑定事件 + 管理登录 + 审计，按时间倒序取 100 条（v439 #63/#64）
    /* v7xx（权限审计 M5）：每一行都带上【资源维度】pid（第 7 列），供下面按 catsScope 过滤。
       —— 视图/咨询/解锁/收藏/绑定这 5 类事件都是「某个资源上的事」，必须受范围锁约束；
          `ann_read` 的 s.product_id 存的是**公告 id**（不是资源 id），不属资源维度，故恒给 0；
          管理登录、审计留痕没有资源维度，也恒给 0（这两类另有自己的过滤口径）。 */
    env.DB.prepare(
      `SELECT * FROM (
         SELECT s.created_at AS at, s.type AS type, s.ip AS who, COALESCE(s.region, '') AS region,
                CASE WHEN s.type = 'ann_read' THEN '公告#' || s.product_id ELSE COALESCE(p.title, '已删除资源') END AS title, '' AS extra,
                CASE WHEN s.type = 'ann_read' THEN 0 ELSE COALESCE(s.product_id, 0) END AS pid
           FROM stats s LEFT JOIN products p ON p.id = s.product_id
          WHERE s.created_at > ?1
         UNION ALL
         SELECT b.created_at, 'bind', '设备 ' || substr(b.device_token, 1, 6), COALESCE(b.region, ''), COALESCE(p.title, '已删除资源'), COALESCE(v.title, ''), COALESCE(b.product_id, 0)
           FROM resource_bindings b
           LEFT JOIN products p ON p.id = b.product_id
           LEFT JOIN product_variants v ON v.id = b.variant_id
          WHERE b.created_at > ?1
         UNION ALL
         /* v789（audit-perm 提示的坑）：账号名不能塞进 who 列 —— :97-102 对非 audit 行的 who 做 IP 脱敏，
            塞进 who 会被掩成 174***。账号名放第 6 列 extra，who 保持设备串。 */
         SELECT g.created_at, 'login', g.device, '', '管理后台',
                (CASE WHEN COALESCE(g.admin,'') <> '' THEN '账号 ' || g.admin ELSE '新设备登录' END), 0
           FROM admin_logins g WHERE g.created_at > ?1
         UNION ALL
         SELECT a.created_at, 'audit', a.admin, '', a.action, a.target, 0
           FROM audit_log a WHERE a.created_at > ?1
       ) ORDER BY at DESC LIMIT 100`
    ).bind(windowStart).all()   /* v454/v458：明细流固定看最近 24 小时（下面再标未读），不跟着 last 走 */
  ]);

  let rows = (recent.results || []).map(function (r) { return { at: r.at, type: r.type, who: r.who || '', region: r.region || '', title: r.title || '', extra: r.extra || '', pid: Number(r.pid) || 0, unread: String(r.at || '') > String(last) }; }); /* v454：未读标记（比上次查看新） */
  /* #116：子账号视角——别人的操作留痕与管理登录不给看 */
  if (isSub) rows = rows.filter(function (r) { return !(r.type === 'audit' && r.who !== auth.username) && r.type !== 'login'; });
  /* #116：按人筛选（超级管理员查某个员工的账） */
  if (whoFilter) rows = rows.filter(function (r) { return r.type === 'audit' ? r.who === whoFilter : true; });
  /* v7xx（权限审计 M5：访客/绑定明细只做了 IP 脱敏，资源维度没有范围锁）。
     风险：只要有 info.view，就能看到**全站**每个资源的浏览/咨询/解锁/绑定明细
     （标题+时间+地域+设备），绕过 catsScope 这个范围锁——信息锁做了一半（IP），范围锁整条漏掉。
     口径：非超管且 catsScope 为限定列表时，明细里【资源维度】的行只保留范围内的资源；
     `ann_read`（公告 id，不是资源）、`login`、`audit` 三类不属资源维度，照旧（audit 已在上面按人过滤）。
     ⚠ 只过滤**明细行**，不动上面的聚合计数（今日浏览/绑定数等）：那几个数本来就是全站口径，
       与 view/contact 的计数同源同口径，本期不改变它们的语义（改了会让"今日概览"跟统计页对不上）。 */
  if (isSub) {
    try {
      const { parsePerms, catScopeSQL } = await import('../../_perms.js');
      const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
      const _scope = catScopeSQL(auth.role, _pp); /* null = 不限范围（超管 / catsScope:'all'） */
      if (_scope) {
        const RES_TYPES = { view: 1, contact: 1, resource_unlock: 1, favorite: 1, bind: 1 };
        const pids = [];
        for (const r of rows) { if (RES_TYPES[r.type] && r.pid && pids.indexOf(r.pid) === -1) pids.push(r.pid); }
        let allow = new Set();
        if (pids.length && _scope.ids.length) {
          const inP = pids.map(function () { return '?'; }).join(',');
          const inC = _scope.ids.map(function () { return '?'; }).join(',');
          let stmt = env.DB.prepare('SELECT id FROM products WHERE id IN (' + inP + ') AND cid IN (' + inC + ')');
          stmt = stmt.bind.apply(stmt, pids.concat(_scope.ids));
          const rr = await stmt.all();
          allow = new Set(((rr && rr.results) || []).map(function (x) { return Number(x.id); }));
        }
        rows = rows.filter(function (r) { return !RES_TYPES[r.type] ? true : (!!r.pid && allow.has(Number(r.pid))); });
      }
    } catch (eS2) { /* 过滤失败一律按"看不到"处理，绝不因为一次查询异常把全站明细放出去 */
      rows = rows.filter(function (r) { return !r.pid; });
    }
  }
  /* #116 复检修正：信息锁（IP）——sub 无 data.ip 权限时访客地址脱敏（此前勾不勾都看得到全站访客 IP） */
  if (isSub) {
    try {
      const { parsePerms, can } = await import('../../_perms.js');
      const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
      if (!can('data.ip', auth.role, _pp)) {
        rows = rows.map(function (r) {
          if (r.type === 'audit') return r; /* 自己的操作留痕不脱敏 */
          const seg = String(r.who || '').split('.');
          r.who = seg.length >= 4 ? seg[0] + '.' + seg[1] + '.*.*' : (String(r.who || '').slice(0, 3) + '***');
          return r;
        });
      }
    } catch (eM) { /* 脱敏失败按原文返回 */ }
  }

  /* v7.22（S-14）：带上存储水位报告 + 告警 —— `_cleanup.js` 每天写 `settings.storage_report` /
     `storage_alert`，此前**全仓没有任何读取方**（护栏写得出、看不见）。
     这里原样回传，前端（系统体检）之后可直接显示；解析失败 / 键不存在一律给 null，
     且只在本接口（已 requirePerm('info.view') 登录态）返回，未登录拿不到。 */
  let storageReport = null;
  let storageAlert = null;
  try {
    const rs = await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('storage_report', 'storage_alert')").all();
    for (const r of ((rs && rs.results) || [])) {
      let v = null;
      try { v = r.value ? JSON.parse(r.value) : null; } catch (eJ) { v = null; }
      if (r.key === 'storage_report') storageReport = v;
      else if (r.key === 'storage_alert') storageAlert = v;
    }
  } catch (eStore) { /* 读不到就给 null，不影响信息中心原有字段 */ }

  return json({
    ok: true,
    lastSeen: last,
    delta: { view: (dView && dView.n) || 0, contact: (dContact && dContact.n) || 0, unlock: (dUnlock && dUnlock.n) || 0, favorite: (dFav && dFav.n) || 0, bind: (dBind && dBind.n) || 0, login: (dLogin && dLogin.n) || 0, audit: (dAudit && dAudit.n) || 0 },
    today: { view: (tView && tView.n) || 0, contact: (tContact && tContact.n) || 0, unlock: (tUnlock && tUnlock.n) || 0, favorite: (tFav && tFav.n) || 0, bind: (tBind && tBind.n) || 0 },
    /* v7.22（S-14）：存储水位/告警（可能为 null = 清理链还没写过或解析失败） */
    storage_report: storageReport,
    storage_alert: storageAlert,
    /* pid 只在服务端用于范围过滤，不下发（对外字段与改前完全一致） */
    recent: rows.map(function (r) { return { at: r.at, type: r.type, who: r.who, region: r.region, title: r.title, extra: r.extra, unread: r.unread }; }),
    serverNow: new Date().toISOString()
  });
  } catch (e) {
    try { console.error('[info] 信息中心错误:', (e && e.message) || e); } catch (eL) {}
    return json({ ok: false, msg: '操作异常' });
  }
}
