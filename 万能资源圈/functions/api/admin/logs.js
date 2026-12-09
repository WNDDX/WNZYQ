/**
 * v530 操作日志（老板：谁在什么时候改了设置/删了资源，保留 60 天）
 * v540 加【员工操作日报】：按人 / 按动作 / 按天汇总，可选今天 / 近 7 天 / 近 30 天。
 *
 * GET /api/admin/logs?page=1&size=20&who=&q=&days=7
 *   → { ok, list:[{id, at, who, action, target}], total, page, size, days,
 *       summary:{ range, total, people:[{who,n}], actions:[{action,n}], byDay:[{day,n}] } }
 *
 * 数据源：复用已有的 audit_log 表（系统本来就在写）。
 * 不建新表、不新增写入点——20 多个业务调用点自动被覆盖。
 */
import { bjDayStartUtc, bjToday, ensureAdminUsers, ensureAuditIndexes, json, requirePerm, toUtcStamp } from '../../_utils.js';

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    await ensureAdminUsers(env);

    /* v674（老板 11-19：日志要能单独授权）：权限从【账号管理】改为【操作日志】。
       原来挂 users，等于【有账号管理权就能看全站操作记录】，语义不对——
       日志属于系统维护，不在账号管理范畴。 */
    const auth = await requirePerm(env, request, 'system.logs');
    if (auth instanceof Response) return auth;

    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    /* v540：一页固定 20 条（老板：所有长列表只显示 20 条 + 翻页） */
    /* v543：size=0 = 导出用全量（最多 3000 条，够 60 天用；界面永远走 20 条分页） */
    const sizeRaw = parseInt(url.searchParams.get('size') || '20', 10);
    const allRows = sizeRaw === 0;
    const size = allRows ? 3000 : Math.min(100, Math.max(5, sizeRaw || 20));
    const who = (url.searchParams.get('who') || '').slice(0, 40);
    const q = (url.searchParams.get('q') || '').slice(0, 60);
    /* 时间范围：1=今天 7=近 7 天 30=近 30 天（其它值按 7 处理） */
    let days = parseInt(url.searchParams.get('days') || '7', 10) || 7;
    if ([1, 7, 30].indexOf(days) === -1) days = 7;

    /* 表可能还没建（全新库）：建一次空表，返回空列表而不是 500 */
    try {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT (datetime('now')), admin TEXT NOT NULL DEFAULT 'admin', action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '')").run();
    } catch (e) {}

    /* v788（性能）：audit_log 原来 0 索引 —— 打开一次日志要跑 5 条 SQL，条条全表扫
       （实测 4,064 行 × 5 ≈ 16,377 行/次、1,933 ms）。这里幂等补 3 个索引（每次冷启动只跑一遍，
       见 _utils.ensureAuditIndexes 里"为什么是这 3 个复合索引"的实测选型说明）。 */
    await ensureAuditIndexes(env);

    /* 时间窗口：1 天 = 北京时间今天 0 点起；7 / 30 天 = 滚动 N 天。
       v788：窗口边界一律在**应用层**算好再绑参数 —— SQL 里不再写 datetime('now',…) 这类时区运算：
         · 裸列比较才能吃到 idx_audit_log_created 的索引（原来 5 条 SQL 全是 SCAN 4,064 行）
         · 边界成了一个可绑定的常量，EXPLAIN QUERY PLAN 里能直接看到 SEARCH … USING INDEX
       口径没变：1 天 = 北京今天 00:00 起；N 天 = 此刻往前滚 N×24 小时。 */
    const RANGE_START = days === 1 ? bjDayStartUtc(bjToday()) : toUtcStamp(Date.now() - days * 86400000);
    const RANGE = 'created_at >= ?';
    const rangeBinds = [RANGE_START];

    /* v7xx（权限审计 M5b：操作日志没有范围，与信息中心口径互相矛盾）。
       风险：有 system.logs 的子账号能翻到**全站所有账号**的动作明细（谁删了什么、谁改了哪条资源），
       而 info.js 明写「别人的 audit 不给 sub 看」——同一个 audit_log，两个入口两套口径。
       口径（与 info.js 对齐）：非超管只能看**自己 + 自己整棵子树**的动作；
       超管不受限（= 现有行为，manager 查员工账仍走 ?who= 筛选）。
       ⚠ 过滤必须同时加在 ①列表 ②总数 ③员工日报三段（people/actions/byDay），
         只过滤列表的话，people 里照样把全站账号名和条数泄出去。 */
    let adminScope = null;
    if (auth.role !== 'super') {
      adminScope = [String(auth.username || '')];
      try {
        const all = (await env.DB.prepare('SELECT id, username, parent_id FROM admin_users WHERE deleted_at IS NULL').all()).results || [];
        const byParent = {};
        all.forEach(function (r) { (byParent[r.parent_id] = byParent[r.parent_id] || []).push(r); });
        const seen = {};
        const walk = function (pid) {
          (byParent[pid] || []).forEach(function (r) {
            if (seen[r.id]) return; /* 防脏数据成环 */
            seen[r.id] = 1;
            adminScope.push(String(r.username || ''));
            walk(r.id);
          });
        };
        walk(auth.id);
        /* 防御：树异常深时别把 IN 的绑定参数撑爆（D1 单语句绑定数有上限） */
        if (adminScope.length > 200) adminScope = adminScope.slice(0, 200);
      } catch (eS) { /* 查不到子树就只看自己（最小权限） */ }
    }
    const scopeSql = adminScope ? ('admin IN (' + adminScope.map(function () { return '?'; }).join(',') + ')') : '';

    const where = [RANGE];
    const binds = rangeBinds.slice(); /* v788：窗口下界（RANGE 里的 ?）要排在最前面，顺序不能颠倒 */
    if (scopeSql) { where.push(scopeSql); for (const n of adminScope) binds.push(n); }
    if (who) { where.push('admin = ?'); binds.push(who); }
    if (q) { where.push('(action LIKE ? OR target LIKE ?)'); binds.push('%' + q + '%'); binds.push('%' + q + '%'); }
    const w = 'WHERE ' + where.join(' AND ');

    let q1 = env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log ' + w);
    if (binds.length) q1 = q1.bind.apply(q1, binds);
    const totalRow = await q1.first();

    let q2 = env.DB.prepare('SELECT id, created_at AS at, admin AS who, action, target FROM audit_log ' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?');
    q2 = q2.bind.apply(q2, binds.concat([size, allRows ? 0 : (page - 1) * size]));
    const rows = await q2.all();

    /* ===== 员工操作日报：同一时间窗口内按人 / 按动作 / 按天汇总（搜索词也算进去） ===== */
    const sumWhere = [RANGE];
    const sumBinds = rangeBinds.slice(); /* v788：同上，窗口下界必须先绑 */
    if (scopeSql) { sumWhere.push(scopeSql); for (const n of adminScope) sumBinds.push(n); } /* v7xx M5b：日报/汇总同口径 */
    if (q) { sumWhere.push('(action LIKE ? OR target LIKE ?)'); sumBinds.push('%' + q + '%'); sumBinds.push('%' + q + '%'); }
    const sw = 'WHERE ' + sumWhere.join(' AND ');
    const runAgg = async (sql) => {
      try {
        let st = env.DB.prepare(sql);
        if (sumBinds.length) st = st.bind.apply(st, sumBinds);
        const r = await st.all();
        return (r && r.results) || [];
      } catch (e) { return []; }
    };
    const people = await runAgg('SELECT admin AS who, COUNT(*) AS n FROM audit_log ' + sw + ' GROUP BY admin ORDER BY n DESC LIMIT 20');
    const actions = await runAgg('SELECT action, COUNT(*) AS n FROM audit_log ' + sw + ' GROUP BY action ORDER BY n DESC LIMIT 8');
    const byDay = await runAgg("SELECT date(created_at, '+8 hours') AS day, COUNT(*) AS n FROM audit_log " + sw + ' GROUP BY day ORDER BY day DESC LIMIT 31');

    return json({
      ok: true,
      list: (rows && rows.results) || [],
      total: (totalRow && totalRow.n) || 0,
      page, size, days,
      /* v544：导出上限 3000 条——到顶了要告诉前端，别静默少导 */
      truncated: allRows && ((totalRow && totalRow.n) || 0) > size,
      summary: {
        range: days,
        total: (totalRow && totalRow.n) || 0,
        people: people || [],
        actions: actions || [],
        byDay: byDay || []
      }
    });
  } catch (e) {
    return json({ ok: false, msg: '日志读取失败：' + (e && e.message || '未知错误') }, 500);
  }
}
