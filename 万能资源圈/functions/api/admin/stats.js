/**
 * GET /api/admin/stats
 * 数据统计（需登录）
 */
import { bjDayEndUtcExclusive, bjDayStartUtc, bjNow, bjRangeFilter, bjToday, ensureBindingsTable, ensureSoftDelete, json, requirePerm, toUtcStamp, RETENTION_DAYS } from '../../_utils.js';

/* v616：60 秒同参记忆。
   背景：2026-11-12 线上 D1 免费额度（每日 500 万行读取）被用光，全站接口 500。
   元凶是这个接口——它一次要跑十来条 COUNT(*)/GROUP BY 扫 stats 表，
   而刷新一次页面/连跑几轮自动化就会把同一份统计重复算很多遍。
   命中记忆时不碰数据库，行数读取直接归零；数据最多旧 60 秒（统计页本来就不是秒级要求）。
   记忆键带上角色与分类范围，避免子账号读到超级管理员的口径。 */
const __statsMemo = new Map();
function __memoGet(k) {
  const v = __statsMemo.get(k);
  if (v && Date.now() - v.t < 60000) return v.d;
  if (v) __statsMemo.delete(k);
  return null;
}
function __memoSet(k, d) {
  if (__statsMemo.size > 40) __statsMemo.clear();
  __statsMemo.set(k, { t: Date.now(), d });
}

/* ===== v788 性能修复：把"按北京日过滤"从 SQL 表达式改成"应用层算好的 UTC 区间" =====
   实测症状：数据统计页一次请求读 7,300 行 / 99,570 B / 1,382 ms，每次都全表扫。
   根因：原写法 `AND date(stats.created_at,'+8 hours') >= ?` 把**列包在函数里**。
   SQLite 只有在"裸列 比较 常量"时才能用索引，列一旦被函数包住就只能整表扫 ——
   idx_stats_created、idx_stats_type_created 两个索引虽然建好了，但一条统计 SQL 都用不到（活着但死的）。
   改法：+8 小时的时区补偿全部在应用层算成 UTC 边界字符串（统一实现在 _utils.js 的 bjRangeFilter），
   SQL 里只写 `stats.created_at >= ? AND stats.created_at < ?`（左闭右开），让索引真正生效。
   口径不变：北京时间的一天仍是 [当日 00:00, 次日 00:00)，与 date(x,'+8 hours') 完全等价。 */

export async function onRequestGet(context) {
  try { /* v440 自诊断壳 */
  const { env, request } = context;
  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await (await import('../../_utils.js')).ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'data.stats');
  /* v633：先判 Response 再取 auth.role（原来这句在下面几行之后）——未登录时 auth 是 401 响应，
     auth.role 取到 undefined 会被当成"超级管理员全量"去拼 SQL；虽然最后仍然 return 401，
     但一旦 catScopeSQL 抛异常就会变成 500，把"没登录"伪装成"服务器坏了"。 */
  if (auth instanceof Response) return auth;
  /* #116 范围锁 + 软删口径（复检修正）：sub 统计只算授权分类；软删（数据缓存中）资源一律不计入统计。
     super 时 scopeIds=null，所有片段为空，SQL 与既有口径一致（仅补 deleted_at 过滤）。 */
  const { catScopeSQL, parsePerms, can } = await import('../../_perms.js');
  const _pObj = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  const _sc = catScopeSQL(auth.role, _pObj);
  /* v666：面板上【查看总量】和【查查看明细】两个勾，实际只有第一个在拦。
     现在拆开：data.stats 管概览/趋势，data.detail 管三张明细表（资源明细 / 分类统计 / 浏览记录）。
     ⚠ recent（浏览记录）里只拆"有没有这张表"，不动访客 IP 打码（那是 data.ip 的事，别串）。 */
  const hasDetail = can('data.detail', auth.role, _pObj);
  const scopeIds = _sc ? _sc.ids : null;
  const pScope = scopeIds ? ' AND p.cid IN (' + scopeIds.map(() => '?').join(',') + ')' : '';
  const scopeJoin = scopeIds ? ' JOIN products p ON p.id = stats.product_id AND p.deleted_at IS NULL AND p.cid IN (' + scopeIds.map(() => '?').join(',') + ')' : '';
  const SP = scopeIds || [];

  // R168-③：时区统一北京时间口径（全系统统一，一天为北京时间 0:00-24:00）——
  // 存储仍为 UTC，所有按日/按小时聚合一律 date(x, '+8 hours') 切日；"今天/30天前"的默认范围也按北京日期取
  // v7.8：北京"今天"用全站唯一实现（原 `new Date(Date.now() + 8*3600*1000)…` 本地写法已收敛）
  const todayBJ = bjToday();

  // 日期范围参数
  const url = new URL(request.url);
  const __memoKey = url.searchParams.toString() + '|' + (auth.role || '') + '|' + (scopeIds ? scopeIds.join(',') : 'all') + '|d' + (hasDetail ? 1 : 0); /* v666：明细权限要进缓存键，否则同范围两个账号共用到错的那份 */
  const __memo = __memoGet(__memoKey);
  if (__memo) {
    return new Response(JSON.stringify(__memo), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=300', 'X-Stats-Cache': 'hit' },
    });
  }
  /* v788：日期参数先做格式校验（YYYY-MM-DD）。
     原来 start_date=abc 会一路算到 new Date('abc').toISOString() 抛 RangeError，
     用户看到的是"接口错误：Invalid time value"；更糟的是这类异常一旦被吞掉，
     边界变成空串后 `created_at >= ''` 会匹配全表（= 统计悄悄变成全量口径）。
     校验不过就按"没传"处理，退回近 30 天默认范围。 */
  const _rawStart = String(url.searchParams.get('start_date') || '').slice(0, 10);
  const _rawEnd = String(url.searchParams.get('end_date') || '').slice(0, 10);
  const _isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  const startDate = _isDay(_rawStart) ? _rawStart : '';
  const endDate = _isDay(_rawEnd) ? _rawEnd : '';

  // 计算30天前的日期（最大可查范围，北京口径）—— v7.8：`bjNow(-29).slice(0,10)` 与原来的
  // `new Date(Date.now() + 8*3600*1000 - 29*86400000).toISOString().slice(0,10)` 逐字节相同
  const maxStartStr = bjNow(-29).slice(0, 10);

  // 日期范围：自定义则用自定义，但开始日期不能早于30天前；否则默认近30天（均按北京日期）
  let effectiveStart = maxStartStr;
  let effectiveEnd = todayBJ;

  // stats表单表用的日期过滤（明确指定 stats.created_at；北京时区切日）
  // 安全修复：日期值一律通过 SQL 绑定参数（?）传入，不再拼接进 SQL 字符串
  let statsDateFilter, statsDateParams;
  if (startDate && endDate) {
    effectiveStart = String(startDate).slice(0, 10) > maxStartStr ? String(startDate).slice(0, 10) : maxStartStr;
    effectiveEnd = String(endDate).slice(0, 10);
  }
  // R213 P0-1（质检 R212）：上期窗口计算移到自定义范围应用之后——
  // 原先先用默认 30 天区间算 prevStart/prevEnd 再应用自定义范围，导致 1/7 天档环比与上期曲线仍按 30 天口径取数
  // R57：环比上期——与当前查询范围等长、紧邻之前的一段（1天档=昨天；默认30天=前30天；自定义N天=前N天）
  const rangeDays = Math.round((new Date(effectiveEnd) - new Date(effectiveStart)) / 86400000) + 1;
  const prevEndD = new Date(effectiveStart); prevEndD.setDate(prevEndD.getDate() - 1);
  const prevStartD = new Date(effectiveStart); prevStartD.setDate(prevStartD.getDate() - rangeDays);
  const prevStart = prevStartD.toISOString().slice(0, 10);
  const prevEnd = prevEndD.toISOString().slice(0, 10);
  // R168-③：环比日期过滤同样按北京时区切日（v788：列不套函数，改走索引）
  const __prevRange = bjRangeFilter('stats.created_at', prevStart, prevEnd);
  const prevDateFilter = __prevRange.sql;
  const prevDateParams = __prevRange.params;
  // R168-③：自定义与默认走同一套北京时区日过滤（原先默认分支用 UTC now-30days 粗过滤，与按日切分口径不一致）
  // v788：`date(col,'+8 hours') >= ?` → `col >= ? AND col < ?`，索引可用（详见文件顶部 bjRangeFilter 注释）
  const __curRange = bjRangeFilter('stats.created_at', effectiveStart, effectiveEnd);
  statsDateFilter = __curRange.sql;
  statsDateParams = __curRange.params;

  /* v788：浏览记录（recent）分页。
     原来这条 SQL 一个 LIMIT 都没有：60 天内全部明细分一次性下发（实测就是 99,570 B 的大头），
     而前端表格一页只显示 20 条 —— 99% 的字节是白传的。
     现在改成后端分页：默认 200 条（= 前端 10 页，够正常翻），可用 recent_limit 调到最多 1000。*/
  const recentLimit = Math.min(1000, Math.max(20, parseInt(url.searchParams.get('recent_limit') || '200', 10) || 200));
  const recentOffset = Math.max(0, parseInt(url.searchParams.get('recent_offset') || '0', 10) || 0);
  /* v7.7（审计 A1）：窗口边界用全站唯一的保留期常量 `RETENTION_DAYS`（functions/_utils.js），
     不再写死 60 —— 原来这里硬编码 `60 * 86400000`，与清理那边是两个 60。 */
  const recentCutoff = toUtcStamp(Date.now() - RETENTION_DAYS * 86400000); /* 60 天窗口边界也在应用层算好（原为 datetime('now','-60 days')） */

  // 1. 总览 + 2. 按资源统计 + 3. 趋势 + 4. 按分类统计 + 5. 浏览记录
  // 性能修复：原先 10+ 个 D1 查询逐个 await 串行执行（每次往返 50-200ms，累计 1-2.5 秒），
  // 现改为 Promise.all 全并行，总耗时 ≈ 最慢单查询，统计接口从 2.35s 级降到亚秒级
  // R92：绑定统计（存量口径，不按 30 天窗口过滤）——ensure 幂等建表，旧库未重跑 install 也能查
  await ensureBindingsTable(env);

  const byProductDateFilter = statsDateFilter.replace(/stats\.created_at/g, 's.created_at');
  const [oProducts, oOnline, oHidden, oViews, oContacts, oUnlocks, oFavorites, oBindings, byProductRes, trendRowsRes, byCategoryRes, recentRes, hourlyRowsRes, prevTotalRes, prevTrendRes, prevHourlyRes] = await Promise.all([
    count(env.DB, `SELECT COUNT(*) AS n FROM products p WHERE p.deleted_at IS NULL${pScope}`, SP),
    // 两态口径：显示 = is_online=1 且未隐藏；隐藏 = 其余全部（历史遗留数据统一归入隐藏）
    count(env.DB, `SELECT COUNT(*) AS n FROM products p WHERE p.deleted_at IS NULL AND p.is_online = 1 AND p.is_hidden = 0${pScope}`, SP),
    count(env.DB, `SELECT COUNT(*) AS n FROM products p WHERE p.deleted_at IS NULL AND (p.is_online = 0 OR p.is_hidden = 1)${pScope}`, SP),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats${scopeJoin} WHERE stats.type = 'view'${statsDateFilter}`, [...SP, ...statsDateParams]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats${scopeJoin} WHERE stats.type = 'contact'${statsDateFilter}`, [...SP, ...statsDateParams]),
    count(env.DB, `SELECT COUNT(*) AS n FROM stats${scopeJoin} WHERE stats.type = 'resource_unlock'${statsDateFilter}`, [...SP, ...statsDateParams]),
    /* v735 条8 D6（老板：【时间是根据哪里统计的啊，并不是一直都是默认60天啊，参考其他模块啊，要一模一样】）：
       收藏与上面三项**用同一个 statsDateFilter / scopeJoin** ⇒ 1天/7天/30天/自定义全部跟着走。 */
    count(env.DB, `SELECT COUNT(*) AS n FROM stats${scopeJoin} WHERE stats.type = 'favorite'${statsDateFilter}`, [...SP, ...statsDateParams]),
    // R92：绑定设备总数（存量，与 30 天窗口无关——绑定数是"当前多少设备持有通行证"的概念）
    count(env.DB, `SELECT COUNT(*) AS n FROM resource_bindings rb JOIN products p ON p.id = rb.product_id WHERE p.deleted_at IS NULL${pScope}`, SP),
    env.DB.prepare(
      `SELECT p.id, p.title, p.is_online, p.is_hidden,
              COALESCE(SUM(CASE WHEN s.type='view' THEN 1 ELSE 0 END),0) AS views,
              COALESCE(SUM(CASE WHEN s.type='contact' THEN 1 ELSE 0 END),0) AS contacts,
              COALESCE(SUM(CASE WHEN s.type='resource_unlock' THEN 1 ELSE 0 END),0) AS resource_unlocks,
              COALESCE(SUM(CASE WHEN s.type='favorite' THEN 1 ELSE 0 END),0) AS favorites, /* v735 条8 D8：按资源统计加【收藏】列 */
              COALESCE((SELECT COUNT(*) FROM resource_bindings rb WHERE rb.product_id = p.id),0) AS bindings
       FROM products p
       LEFT JOIN stats s ON s.product_id = p.id${byProductDateFilter}
       WHERE p.deleted_at IS NULL${pScope}
       GROUP BY p.id
       ORDER BY views DESC, p.id DESC`
    ).bind(...statsDateParams, ...SP).all(),
    env.DB.prepare(
      `SELECT date(stats.created_at, '+8 hours') AS day, stats.type, COUNT(*) AS cnt
       FROM stats${scopeJoin}
       WHERE 1=1${statsDateFilter}
       GROUP BY day, stats.type ORDER BY day ASC`
    ).bind(...SP, ...statsDateParams).all(),
    env.DB.prepare(
      `SELECT c.id, c.name,
              COUNT(p.id) AS product_count,
              COALESCE(SUM(s2.views),0) AS total_views
       FROM categories c
       LEFT JOIN products p ON p.cid = c.id AND p.deleted_at IS NULL${scopeIds ? ' AND p.cid IN (' + scopeIds.map(() => '?').join(',') + ')' : ''}
       LEFT JOIN (
         SELECT product_id, COUNT(*) AS views FROM stats WHERE stats.type='view'${statsDateFilter} GROUP BY product_id
       ) s2 ON s2.product_id = p.id
       GROUP BY c.id
       ORDER BY c.sort ASC, c.id ASC`
    ).bind(...SP, ...statsDateParams).all(),
    // 浏览记录：v788 改为后端分页（原来无 LIMIT，60 天内全部明细分一次性下发 = 99,570 B 的元凶）；
    // R73：查询窗口 30→60 天，与全系统 60 天保留统一（保留的都查得到）
    scopeIds
      ? env.DB.prepare(
          `SELECT s.id, s.type, s.created_at, p.title, p.img
           FROM stats s
           JOIN products p ON p.id = s.product_id AND p.deleted_at IS NULL AND p.cid IN (${scopeIds.map(() => '?').join(',')})
           WHERE s.created_at >= ?
           ORDER BY s.id DESC LIMIT ? OFFSET ?`
        ).bind(...scopeIds, recentCutoff, recentLimit, recentOffset).all()
      : env.DB.prepare(
          `SELECT s.id, s.type, s.created_at, p.title, p.img
           FROM stats s
           LEFT JOIN products p ON p.id = s.product_id
           WHERE s.created_at >= ?
           ORDER BY s.id DESC LIMIT ? OFFSET ?`
        ).bind(recentCutoff, recentLimit, recentOffset).all(),
    // R29（优化项8）：单日范围时按小时聚合（1天档/自定义同日选择走这里，与趋势同口径）；R168-③：+8 小时=北京时间小时
    // v788：`date(col,'+8 hours') = ?` 同样把列包进函数 → 改裸列左闭右开区间（等价、可走索引）
    effectiveStart === effectiveEnd
      ? env.DB.prepare(
          `SELECT strftime('%H', stats.created_at, '+8 hours') AS hour, stats.type, COUNT(*) AS cnt
           FROM stats${scopeJoin}
           WHERE stats.created_at >= ? AND stats.created_at < ?
           GROUP BY hour, stats.type ORDER BY hour ASC`
        ).bind(...SP, bjDayStartUtc(effectiveStart), bjDayEndUtcExclusive(effectiveStart)).all()
      : Promise.resolve(null),
    // R57：上期总量（四项流量指标一次聚合；v735：加 favorite，否则【对比上期】对收藏永远没有对比值）
    env.DB.prepare(
      `SELECT stats.type, COUNT(*) AS cnt
       FROM stats${scopeJoin}
       WHERE stats.type IN ('view','contact','resource_unlock','favorite')${prevDateFilter}
       GROUP BY stats.type`
    ).bind(...SP, ...prevDateParams).all(),
    // R57：上期按日趋势（与当前 trend 同形状，按索引对齐）
    env.DB.prepare(
      `SELECT date(stats.created_at, '+8 hours') AS day, stats.type, COUNT(*) AS cnt
       FROM stats${scopeJoin}
       WHERE 1=1${prevDateFilter}
       GROUP BY day, stats.type ORDER BY day ASC`
    ).bind(...SP, ...prevDateParams).all(),
    // R57：单日范围时上期（昨日）按小时聚合（与 hourly 同形状）；R168-③：+8 小时=北京时间小时
    // v788：同 hourly，改裸列左闭右开区间
    effectiveStart === effectiveEnd
      ? env.DB.prepare(
          `SELECT strftime('%H', stats.created_at, '+8 hours') AS hour, stats.type, COUNT(*) AS cnt
           FROM stats${scopeJoin}
           WHERE stats.created_at >= ? AND stats.created_at < ?
           GROUP BY hour, stats.type ORDER BY hour ASC`
        ).bind(...SP, bjDayStartUtc(prevEnd), bjDayEndUtcExclusive(prevEnd)).all()
      : Promise.resolve(null),
  ]);

  const overview = {
    products: oProducts,
    online: oOnline,
    /* v735 条8 补充52：与 dashboard 同口径同改名 —— hidden → invisible（不可见 = 下架 + 隐藏）。
       两个接口保持同一个词，避免【同一个字段两处含义不同】再被当 bug 报一次。 */
    invisible: oHidden,
    views: oViews,
    contacts: oContacts,
    resource_unlocks: oUnlocks,
    favorites: oFavorites, /* v735 条8 D6：区间口径的收藏数（跟着 1天/7天/30天/自定义） */
    bindings: oBindings, // R92：已绑定设备总数（存量口径，不参与环比——环比体系仅流量三卡）
  };
  // R57：上期总量（供概览卡【较上期 ±x%】小字）
  const prevTotals = (prevTotalRes && prevTotalRes.results) || [];
  const overview_prev = {
    views: prevTotals.find((r) => r.type === 'view')?.cnt || 0,
    contacts: prevTotals.find((r) => r.type === 'contact')?.cnt || 0,
    resource_unlocks: prevTotals.find((r) => r.type === 'resource_unlock')?.cnt || 0,
    favorites: prevTotals.find((r) => r.type === 'favorite')?.cnt || 0, /* v735 条8 D6：收藏的上期值（对比上期要用） */
  };
  const byProduct = byProductRes.results || [];
  const trendRows = trendRowsRes.results || [];
  const byCategory = byCategoryRes.results || [];
  const recent = recentRes.results || [];
  // 补全日期范围
  const trend = [];
  const startD = new Date(effectiveStart);
  const endD = new Date(effectiveEnd);
  for (let d = new Date(startD); d <= endD; d.setDate(d.getDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    const dayRows = trendRows.filter((r) => r.day === day);
    trend.push({
      day,
      views: dayRows.find((r) => r.type === 'view')?.cnt || 0,
      contacts: dayRows.find((r) => r.type === 'contact')?.cnt || 0,
      resource_unlocks: dayRows.find((r) => r.type === 'resource_unlock')?.cnt || 0,
      favorites: dayRows.find((r) => r.type === 'favorite')?.cnt || 0, /* v735 条8 D7：趋势加【收藏】 */
    });
  }

  // R57：上期日趋势——按当前范围逐日偏移到上期同位置（与 trend 一一对应，供柱状图浅色对比柱）
  const prevTrendRows = (prevTrendRes && prevTrendRes.results) || [];
  const trend_prev = [];
  for (let i = 0; i < trend.length; i++) {
    const d = new Date(prevStartD); d.setDate(d.getDate() + i);
    const day = d.toISOString().slice(0, 10);
    const dayRows = prevTrendRows.filter((r) => r.day === day);
    trend_prev.push({
      day,
      views: dayRows.find((r) => r.type === 'view')?.cnt || 0,
      contacts: dayRows.find((r) => r.type === 'contact')?.cnt || 0,
      resource_unlocks: dayRows.find((r) => r.type === 'resource_unlock')?.cnt || 0,
      favorites: dayRows.find((r) => r.type === 'favorite')?.cnt || 0, /* v735 条8 D7：趋势加【收藏】 */
    });
  }

  // 注：第 4 段（按分类统计）与第 5 段（浏览记录）已在上方 Promise.all 中并行执行；
  // 历史串行版本代码（重复声明 byCategory/recent 且 recent 带 LIMIT 20）已删除——
  // 重复 const 声明会直接抛 SyntaxError 导致接口 500，串行 await 也会把耗时拖回 2 秒级

  // R29（优化项8）：单日范围时组装 24 小时粒度序列（无数据的小时补 0），与 trend 同形状
  let hourly = null;
  if (hourlyRowsRes) {
    const hourRows = hourlyRowsRes.results || [];
    hourly = [];
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, '0');
      const rows = hourRows.filter((r) => r.hour === hh);
      hourly.push({
        hour: hh,
        views: rows.find((r) => r.type === 'view')?.cnt || 0,
        contacts: rows.find((r) => r.type === 'contact')?.cnt || 0,
        resource_unlocks: rows.find((r) => r.type === 'resource_unlock')?.cnt || 0,
        favorites: rows.find((r) => r.type === 'favorite')?.cnt || 0, /* v735 条8 D7：24 小时序列加【收藏】 */
      });
    }
  }

  // R57：单日范围时组装上期（昨日）24 小时序列（与 hourly 同形状，供柱状图对比）
  let hourly_prev = null;
  if (prevHourlyRes) {
    const prevHourRows = prevHourlyRes.results || [];
    hourly_prev = [];
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, '0');
      const rows = prevHourRows.filter((r) => r.hour === hh);
      hourly_prev.push({
        hour: hh,
        views: rows.find((r) => r.type === 'view')?.cnt || 0,
        contacts: rows.find((r) => r.type === 'contact')?.cnt || 0,
        resource_unlocks: rows.find((r) => r.type === 'resource_unlock')?.cnt || 0,
        favorites: rows.find((r) => r.type === 'favorite')?.cnt || 0, /* v735 条8 D7：24 小时序列加【收藏】 */
      });
    }
  }

  const __payload = {
    ok: true,
    hourly,
    hourly_prev,
    overview_prev,
    trend_prev,
    overview,
    byProduct: hasDetail ? byProduct.map((r) => ({
      id: r.id, title: r.title, is_online: r.is_online, is_hidden: r.is_hidden,
      views: r.views, contacts: r.contacts, resource_unlocks: r.resource_unlocks,
      favorites: r.favorites, /* v735 条8 D8：按资源统计的【收藏】列 */
      bindings: r.bindings, // R92：该资源已绑定设备数（存量）
    })) : [],
    trend,
    byCategory: hasDetail ? byCategory : [],
    recent: hasDetail ? recent.map((r) => ({
      id: r.id, type: r.type, created_at: r.created_at,
      title: r.title || '（已删除）', img: r.img || '',
    })) : [],
    /* v788：浏览记录改为后端分页后，把分页口径一并回传 —— 前端据此知道"这一页是多少条、还能不能往后翻"。
       truncated=true 表示 60 天内还有更多明细，加大 recent_limit（最多 1000）或带 recent_offset 继续取。 */
    recent_limit: recentLimit,
    recent_offset: recentOffset,
    recent_truncated: hasDetail ? recent.length >= recentLimit : false,
    detail: hasDetail, /* v666：false = 这个账号没有【查看明细】，前端三张表显示"没有【查看明细】权限" */
  };
  __memoSet(__memoKey, __payload); /* v616：同一份参数 60 秒内不再重算 */
  return new Response(JSON.stringify(__payload), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=300' },
  });
  } catch (e) {
    return json({ ok: false, msg: '接口错误：' + (e && e.message || String(e)) }); /* v440 自诊断：线上真库错误直出 */
  }
}

async function count(db, sql, params) {
  const r = await db.prepare(sql).bind(...(params || [])).first();
  return r ? r.n : 0;
}
