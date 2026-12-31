/**
 * GET /api/admin/export   数据导出全量数据通道（R221 数据导出全面升级，需登录）
 *
 * 老板 15:44 拍板：导出内容要全面——库里可导的、对老板有业务价值的都给；
 * 每日趋势 / 按资源统计不再限近 30 天，按库内实际保留的全量导（stats 滚动保留 60 天）。
 * 导出的数据集（前端按工作表渲染，见 admin.js exportAllData）：
 *   products  资源清单（含全量浏览/咨询/解锁/绑定计数）
 *   variants  资源类型（全部类型 + 所属资源）
 *   categories 分类清单（含资源数）
 *   bindings  绑定设备明细（resource_bindings 全量：所属资源/类型、码、绑定时间、最近访问、UA）
 *   issues    发码记录（code_issues 全量：码、发放时间、状态、剩余有效天数、绑定时间）
 *   trend     每日趋势（全量保留天数，北京时区切日，空档日期补 0）
 *   byProduct 按资源统计（全量口径，不限 30 天窗口）
 *   recent    访问记录明细（stats 全量：时间/资源/类型/IP）
 * 纯技术表（admins / sessions / login_attempts）含敏感凭据，不导出。
 */
import { ensureAdminUsers, ensureBindingsTable, ensureCodeIssuesTable, ensureProductColumns, ensureSoftDelete, ensureVariantColumns, json, requirePerm, RETENTION_DAYS, bjToday } from '../../_utils.js';

/* R307（用户 09-30 拍板【不再做限制，没有封顶】）：访问记录明细不再封顶 10000 条——
   RECENT_LIMIT 人为上限已移除，改为 id 游标分批全量拉取（每批 5000 条拼接），
   大数据量不靠单次大查询、不加人为条数上限；游标每轮严格递减，循环必然终止。 */
const RECENT_BATCH = 5000;

/* ===== v8xx（性能问题 2：每日趋势那条 date() 毁索引）=====
   原 SQL（本次**不改**，原因见下）：
     SELECT date(created_at,'+8 hours') AS day, type, COUNT(*) AS cnt
     FROM stats GROUP BY day, type ORDER BY day ASC
   计划是 `SCAN stats USING COVERING INDEX idx_stats_type_created` + **两个**临时 B 树
   （GROUP BY 一个、ORDER BY 一个）。

   先试了「照抄 stats.js 加范围条件」这条路，实测**更慢**，所以没采用：
     候选A：加 `WHERE created_at >= ? AND created_at < ?`（60 天窗口，边界在应用层算）
        → 计划变成 SEARCH ... USING INDEX idx_stats_created，但表达式还在 GROUP BY 里，
          于是要在【非覆盖】索引上逐行回表取 type，临时 B 树一个不少：
           24,000 行实测 13.33 ms → 18.74 ms（慢了 40%）。
   最终采用【表达式索引】——让 SQLite 直接按 (北京日, type) 的顺序读索引，分组白拿、还不回表：
     CREATE INDEX idx_stats_day_type ON stats(date(created_at,'+8 hours'), type)
     改后计划：`SCAN stats USING INDEX idx_stats_day_type` + 只剩 ORDER BY 一个 B 树（241 组，可忽略）
     24,000 行实测 13.33 ms → 2.63 ms（≈5×），输出逐行一致（已比对）。

   代价（已实测，明账）：stats 每次 INSERT 要多维护一个索引，
     7.13 µs/行 → 7.59 µs/行（+6.5%）。D1 计费按"读/写行数"，多一个索引不增加计费行数，
     只多一点点 CPU/WAL；而埋点本身已按【同设备+同资源+同类型 1 小时】去重，写入量可控。
     索引只在导出接口被调用时幂等创建一次（每个 isolate 一次），不在前台热路径上。
   为什么不去掉 ORDER BY 省掉最后一个 B 树：输出顺序会变成"依赖优化器选择"的隐式行为，
     以后换个索引就可能乱序，不值得。 */
let __trendIdxEnsured = false;
async function ensureTrendDayIndex(env) {
  if (__trendIdxEnsured) return;
  try {
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_stats_day_type ON stats(date(created_at,'+8 hours'), type)").run();
    __trendIdxEnsured = true;
  } catch (e) {
    /* 建不上不拦导出：退回原来的全表扫，结果完全一样，只是慢 */
    console.error('v8xx 每日趋势表达式索引创建失败（导出仍可用）:', e && e.message);
  }
}
async function fetchAllRecent(DB, scopeIds) {
  let rows = [];
  let cursor = Number.MAX_SAFE_INTEGER;
  for (;;) {
    const b = await DB.prepare(
      `SELECT s.id, s.created_at, s.type, s.ip, p.title AS product_title
       FROM stats s LEFT JOIN products p ON p.id = s.product_id
       WHERE s.id <= ?${scopeIds && scopeIds.length ? ' AND s.product_id IN (SELECT id FROM products WHERE cid IN (' + scopeIds.map(() => '?').join(',') + '))' : ''}
       ORDER BY s.id DESC LIMIT ?`
    ).bind(cursor, ...(scopeIds && scopeIds.length ? scopeIds : []), RECENT_BATCH).all();
    const part = (b && b.results) || [];
    rows = rows.concat(part);
    if (part.length < RECENT_BATCH) break;
    cursor = part[part.length - 1].id - 1;
  }
  return rows;
}

export async function onRequestGet(context) {
  try { /* v440 自诊断壳 */
  const { env, request } = context;
  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */
  await ensureAdminUsers(env);
  const auth = await requirePerm(env, request, 'data.export');
  if (auth instanceof Response) return auth;
  /* #116 信息锁：子账号导出的资源码按其可见规则打码（防用导出绕过码可见范围） */
  const { visibleCode, parsePerms, catScopeSQL } = await import('../../_perms.js');
  const _myPerms = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
  /* v633：#116 三把锁补漏——导出原来只做了【功能锁（data.export）】和【信息锁（资源码打码）】，
     唯独漏了【范围锁】：子账号只要勾了导出，别个分类的资源、类型、发码记录、绑定设备全能导走。
     现在超级管理员（scope=null）SQL 一个字都不变；子账号按授权分类过滤。 */
  const _scope = catScopeSQL(auth.role, _myPerms);
  const _sids = _scope ? _scope.ids : null;
  const _pIn = _sids ? ' AND p.cid IN (' + _sids.map(() => '?').join(',') + ')' : '';
  const _statIn = _sids ? ' WHERE product_id IN (SELECT id FROM products WHERE deleted_at IS NULL AND cid IN (' + _sids.map(() => '?').join(',') + '))' : '';
  const _sp = _sids || [];

  await ensureProductColumns(env);
  await ensureVariantColumns(env);
  await ensureBindingsTable(env);
  await ensureCodeIssuesTable(env);
  await ensureTrendDayIndex(env); /* v8xx：每日趋势走 (北京日,type) 表达式索引，SCAN→索引扫描 */
  const DB = env.DB;

  const [
    productsRes, variantsRes, categoriesRes, bindingsRes, issuesRes,
    trendRes, byProductRes, recentRes, recentTotalRes,
  ] = await Promise.all([
    DB.prepare(
      `SELECT p.id, p.cid, p.title, p."desc", p.detail, p.img, p.contact_url, p.price, p.is_online, p.is_hidden, p.sort, p.created_at,
              COALESCE((SELECT COUNT(*) FROM stats s WHERE s.product_id = p.id AND s.type='view'),0) AS views,
              COALESCE((SELECT COUNT(*) FROM stats s WHERE s.product_id = p.id AND s.type='contact'),0) AS contacts,
              COALESCE((SELECT COUNT(*) FROM stats s WHERE s.product_id = p.id AND s.type='resource_unlock'),0) AS resource_unlocks,
              /* v732：收藏热度（累计上报次数，≈热度不是人数）；规范 17.15 → 导出只能是末列，前端表头加在最后一列 */
              COALESCE((SELECT COUNT(*) FROM stats s WHERE s.product_id = p.id AND s.type='favorite'),0) AS favorites,
              COALESCE((SELECT COUNT(*) FROM resource_bindings rb WHERE rb.product_id = p.id),0) AS bindings
       FROM products p WHERE p.deleted_at IS NULL${_pIn}
       ORDER BY p.sort ASC, p.id DESC`
    ).bind(..._sp).all(),
    DB.prepare(
      `SELECT v.id, v.product_id, p.title AS product_title, v.name, v.title AS vtitle, v."desc", v.price,
              v.resource_code, v.resource_content, v.bind_limit, v.is_hidden, v.sort,
              p.created_by AS p_created_by, p.cid AS p_cid,
              COALESCE((SELECT COUNT(*) FROM resource_bindings rb WHERE rb.variant_id = v.id),0) AS bindings
       FROM product_variants v JOIN products p ON p.id = v.product_id AND p.deleted_at IS NULL${_pIn}
       ORDER BY v.product_id ASC, v.sort ASC, v.id ASC` /* v440：软删资源不进导出 */
    ).bind(..._sp).all(),
    DB.prepare(
      `SELECT c.id, c.name, c.parent_id, c.sort, c.is_hidden,
              (SELECT COUNT(*) FROM products p WHERE p.cid = c.id AND p.deleted_at IS NULL) AS product_count
       FROM categories c WHERE c.deleted_at IS NULL
       ORDER BY c.sort ASC, c.id ASC`
    ).all(),
    DB.prepare(
      `SELECT rb.id, p.title AS product_title, v.name AS variant_name, rb.code, rb.created_at, rb.last_access, rb.ua
       FROM resource_bindings rb
       LEFT JOIN product_variants v ON v.id = rb.variant_id
       LEFT JOIN products p ON p.id = rb.product_id
       WHERE 1=1${_pIn}
       ORDER BY rb.id ASC`
    ).bind(..._sp).all(),
    DB.prepare(
      `SELECT ci.id, p.title AS product_title, v.name AS variant_name, ci.code, ci.issued_at, ci.status, ci.bound_at
       FROM code_issues ci
       LEFT JOIN product_variants v ON v.id = ci.variant_id
       LEFT JOIN products p ON p.id = ci.product_id
       WHERE 1=1${_pIn}
       ORDER BY ci.id ASC`
    ).bind(..._sp).all(),
    // 每日趋势：全量保留天数（不限 30 天），北京时区切日
    DB.prepare(
      `SELECT date(created_at, '+8 hours') AS day, type, COUNT(*) AS cnt
       FROM stats${_statIn}
       GROUP BY day, type ORDER BY day ASC`
    ).bind(..._sp).all(),
    // 按资源统计：全量口径
    // v442 修复（老板反馈【导出统计数据统计错误】）：原 SQL 把 LEFT JOIN 写在 WHERE 之后（FROM→WHERE→JOIN 非法顺序），
    // 该工作表一导就报 near "LEFT": syntax error。改为标准顺序 FROM→LEFT JOIN→WHERE。
    DB.prepare(
      `SELECT p.id, p.title,
              COALESCE(SUM(CASE WHEN s.type='view' THEN 1 ELSE 0 END),0) AS views,
              COALESCE(SUM(CASE WHEN s.type='contact' THEN 1 ELSE 0 END),0) AS contacts,
              COALESCE(SUM(CASE WHEN s.type='resource_unlock' THEN 1 ELSE 0 END),0) AS resource_unlocks,
              /* v736（线上实测：导出的【按资源统计】收藏列全 0，而同一次导出的【资源】表末列是对的
                 —— 那份 favorites 在 products 查询里，这里漏了）——补同一口径：累计上报次数，非人数 */
              COALESCE(SUM(CASE WHEN s.type='favorite' THEN 1 ELSE 0 END),0) AS favorites,
              COALESCE((SELECT COUNT(*) FROM resource_bindings rb WHERE rb.product_id = p.id),0) AS bindings
       FROM products p
       LEFT JOIN stats s ON s.product_id = p.id
       WHERE p.deleted_at IS NULL${_pIn}
       GROUP BY p.id
       ORDER BY views DESC, p.id DESC`
    ).bind(..._sp).all(),
    // R307（用户 09-30）：导出不再做条数限制，没有封顶——全量游标分批拉取
    fetchAllRecent(env.DB, _sp),
    DB.prepare('SELECT COUNT(*) AS n FROM stats').first(),
  ]);

  // 分类名映射（一级/二级路径展示用）
  const catRows = categoriesRes.results || [];
  const catName = {};
  catRows.forEach((c) => { catName[c.id] = c.name; });

  // 每日趋势：空档日期补 0（从首条数据日到今天，北京口径）
  const trendRows = trendRes.results || [];
  const trend = [];
  if (trendRows.length) {
    const byDay = {};
    /* 每日趋势的 type → 列名**白名单**（v737）。
       原来这里用三元 + 末尾 `else 'resource_unlocks'` 兜底，于是任何没列出的 type
       （ann_read / login / audit / bind…）都被当成"解锁"；再叠上赋值 `= r.cnt`（不是累加），
       两个 type 撞同一个 key 时后者直接覆盖前者 —— 线上表现就是【解锁】列合计 66，
       恰好等于【公告阅读】66，而库里 resource_unlock 一条都没有。 */
    const TREND_KEY = { view: 'views', contact: 'contacts', favorite: 'favorites', resource_unlock: 'resource_unlocks' };
    trendRows.forEach((r) => {
      /* v736（线上实测：导出的【每日趋势】收藏列 28 天全 0）——原来只有三档三元，
         `favorite` 落进最后的 else 分支被当成 `resource_unlocks`，于是收藏既不出数、
         又会把当天【解锁】数盖掉。v737 起改为上面的白名单，收藏有独立档位。 */
      if (!byDay[r.day]) byDay[r.day] = { views: 0, contacts: 0, resource_unlocks: 0, favorites: 0 };
      const key = TREND_KEY[r.type];
      if (!key) return; /* 未知类型不进任何列（forEach 回调里用 return 跳过，等价 continue） */
      /* 累加而不是赋值：同一天两个 type 落到同一个 key 时不会互相覆盖（v737） */
      byDay[r.day][key] += Number(r.cnt) || 0;
    });
    const days = Object.keys(byDay).sort();
    const d = new Date(days[0] + 'T00:00:00Z');
    const today = bjToday(); /* v7.8：全站唯一实现（原 new Date(Date.now() + 8*3600*1000)… 本地写法已收敛） */
    for (; d.toISOString().slice(0, 10) <= today; d.setDate(d.getDate() + 1)) {
      const day = d.toISOString().slice(0, 10);
      const row = byDay[day] || { views: 0, contacts: 0, resource_unlocks: 0, favorites: 0 };
      trend.push({ day, views: row.views, contacts: row.contacts, resource_unlocks: row.resource_unlocks, favorites: row.favorites });
      if (day === today) break;
    }
  }

  // 发码记录：状态文案与剩余天数（口径与 unlock.js 的 60 天窗口一致）
  // v7.7（审计 A1）：三处 60 改成全站唯一常量 `RETENTION_DAYS`（functions/_utils.js），与 unlock 验码窗口同源。
  const nowMs = Date.now();
  const issues = (issuesRes.results || []).map((r) => {
    let ageDays = RETENTION_DAYS;
    try {
      const t = new Date(String(r.issued_at).replace(' ', 'T') + 'Z').getTime();
      ageDays = Math.max(0, Math.floor((nowMs - t) / 86400000));
    } catch (e) { /* 解析失败按满窗计 */ }
    let statusText = '待用';
    if (r.status === 'bound') statusText = '已用';
    else if (ageDays >= RETENTION_DAYS) statusText = '已过期';
    return {
      product_title: r.product_title || '（已删除）',
      variant_name: r.variant_name || '（已删除）',
      code: r.code,
      issued_at: r.issued_at,
      status: statusText,
      remaining_days: Math.max(0, RETENTION_DAYS - ageDays),
      bound_at: r.bound_at || '',
    };
  });

  /* v736：补齐与前端 `window.__TYPE_LABEL`（ui-common.js）同一份口径。
     原来只有三项，`favorite` 等落进 `|| r.type` 兜底 ⇒ 导出里会出现英文 `favorite`。
     现在前端走 __typeLabel 拿中文，这张表只作 type_text 兜底，但两边口径必须一致。 */
  const TYPE_TEXT = {
    view: '浏览', contact: '咨询客服', resource_unlock: '资源码解锁', favorite: '新增收藏',
    /* v736：favorite 的中文从【收藏】改成【新增收藏】—— 前端 __TYPE_LABEL 已同步（老板口径：
       五格 / 筛选下拉 / 明细类型 / 导出的类型列，同一件事只能有一个叫法）。 */
    ann_read: '公告阅读', bind: '资源解锁', login: '设备登录', audit: '系统操作',
  };

  /* v633：把平台设置一起导出去。
     原来 8 个工作表全是"数据"，平台自身的配置（平台名、客服链接、群链接、
     三个二维码、公告、绑定上限）一条都没有——老板一直以为"点导出 = 备份好了"，
     真出事重建时这些全得靠回忆。这里只导白名单里的运营配置，不含任何密钥类字段。 */
  const SETTING_LABEL = {
    shop_name: '平台名称', shop_logo: '平台 Logo', contact_url: '客服链接', group_url: '群链接',
    contact_qr: '客服二维码', group_qr: '群二维码', gzh_qr: '公众号二维码',
    /* v8xx：三键自定义文案与公众号讯链接也纳入备份。
       副作用评估（已确认可接受）：本表是【导出】用的键→中文标签映射，只影响「设置」这张
       工作表多出最多 6 行；且下面按 `kv[k] !== ''` 过滤，线上老库在老板真去改之前一个空行都不会多。
       全仓没有反向读取这张表做导入的代码（grep「平台名称」只在 export.js 命中），
       所以加键不会让导入认错列、也不会多出必填项。 */
    contact_sub: '客服副标题', group_title: '群聊名称', group_sub: '群聊副标题',
    gzh_title: '公众号讯名称', gzh_sub: '公众号讯副标题', gzh_url: '公众号讯链接',
    announcement: '公告内容', announcement_mode: '公告展示方式', announcements: '公告列表（JSON）',
    resource_bind_limit: '每码绑定设备上限', sub_freeze: '子账号冻结'
  };
  let settingRows = [];
  let annRows = [];
  try {
    const sr = await DB.prepare('SELECT key, value FROM settings').all();
    const kv = {};
    (sr.results || []).forEach(function (r) { kv[r.key] = r.value; });
    settingRows = Object.keys(SETTING_LABEL)
      .filter(function (k) { return kv[k] !== undefined && kv[k] !== ''; })
      .map(function (k) { return { key: k, label: SETTING_LABEL[k], value: kv[k] }; });
    /* v633：公告单独摊成一张【公告】表——导入正好读这个表名，备份才能真正导回。
       公告存在 settings.announcements 的 JSON 里，这里摊平并跳过回收站里的。 */
    try {
      const arr = kv.announcements ? JSON.parse(kv.announcements) : [];
      annRows = (Array.isArray(arr) ? arr : []).filter(function (a) { return a && !a.deleted; })
        .map(function (a) { return { title: String(a.title || '').slice(0, 200), content: String(a.content || '').slice(0, 32000), sort: Number(a.sort) || 0, hidden: a.hidden ? 1 : 0 }; });
    } catch (eA) { annRows = []; }
  } catch (e) { settingRows = []; }

  return json({
    ok: true,
    generated_at: new Date().toISOString(),
    settings: settingRows,
    announcements: annRows,
    products: (productsRes.results || []).map((p) => ({
      id: p.id,
      title: p.title || '',
      cat: p.cid === 0 ? '全部' : (catName[p.cid] || '未分类'),
      is_online: p.is_online,
      is_hidden: p.is_hidden,
      price: p.price || 0,
      views: p.views,
      contacts: p.contacts,
      resource_unlocks: p.resource_unlocks,
      bindings: p.bindings,
      desc: p.desc || '',
      /* v633：封面也漏了——导出的【封面图片链接】列一直是空的，备份导回去资源全部变成无封面占位图。 */
      img: p.img || '',
      /* v633：详情原本没下发，导出的【资源详情】列永远是空的——备份等于丢了正文。
         这里补上；Excel 单元格上限 32767 字符，超长的截断并标注，至少不会让整个导出失败。 */
      detail: String(p.detail || '').slice(0, 32000),
      detail_truncated: String(p.detail || '').length > 32000,
      contact_url: p.contact_url || '',
      sort: p.sort || 0,
      created_at: p.created_at,
      /* v732：收藏热度（累计上报次数）——前端【资源】表末列输出 */
      favorites: p.favorites || 0,
    })),
    variants: (variantsRes.results || []).map((v) => ({
      product_title: v.product_title || '（已删除）',
      name: v.name || '',
      vtitle: v.vtitle || '',
      desc: v.desc || '',
      price: v.price || 0,
      /* #116 信息锁：子账号导出按其码可见规则打码（防用导出绕过【只看自己新增的码】） */
      resource_code: auth.role === 'super' ? (v.resource_code || '') : visibleCode(v.resource_code || '', auth.role, _myPerms, v.p_created_by || '', auth.username, v.p_cid || 0),
      has_content: !!(v.resource_content && String(v.resource_content).trim()),
      /* v633：解锁后内容也导出（否则备份恢复后客户拿到的码是空的）。
         只有超级管理员才给明文——子账号本来就没有【看全部解锁内容】的权限，导出不能成为后门。 */
      resource_content: auth.role === 'super' ? String(v.resource_content || '') : '',
      bind_limit: (v.bind_limit === null || v.bind_limit === undefined || v.bind_limit === '') ? null : Number(v.bind_limit), /* v7.19：0=无上限保留，NULL=未设置 */
      is_hidden: v.is_hidden || 0,
      sort: v.sort || 0,
      bindings: v.bindings,
    })),
    categories: catRows.map((c) => ({
      id: c.id,
      name: c.name || '',
      level: c.id === 0 ? '固定' : (c.parent_id ? '二级' : '一级'),
      parent: c.parent_id ? (catName[c.parent_id] || '') : '',  /* v633：一级分类的【所属一级】留空——原来写的是破折号，导回时会被当成一个叫【—】的上级分类去找，白报一条警告 */
      sort: c.sort || 0,
      is_hidden: c.is_hidden ? 1 : 0,
      product_count: c.product_count || 0,
    })),
    bindings: (bindingsRes.results || []).map((b) => ({
      product_title: b.product_title || '（已删除）',
      variant_name: b.variant_name || '（已删除）',
      code: b.code || '',
      created_at: b.created_at,
      last_access: b.last_access,
      ua: b.ua || '',
    })),
    issues,
    trend,
    byProduct: (byProductRes.results || []).map((p) => ({
      title: p.title || '',
      views: p.views,
      contacts: p.contacts,
      resource_unlocks: p.resource_unlocks,
      favorites: p.favorites || 0, /* v736：与 SQL 的 favorites 汇总配对，缺这行前端读 p.favorites 永远是 0 */
      bindings: p.bindings,
    })),
    recent: (recentRes || []).map((r) => {
      /* #116 信息锁：sub 无 data.ip 时访客地址脱敏 */
      let ip = r.ip || '';
      if (auth.role !== 'super' && !(_myPerms && _myPerms.data && _myPerms.data.ip)) {
        const seg = ip.split('.');
        ip = seg.length >= 4 ? seg[0] + '.' + seg[1] + '.*.*' : ip.slice(0, 3) + '***';
      }
      return {
        created_at: r.created_at,
        /* v736（线上实测：【访问类型】440 行全是【未知】）——这里原来只下发 type_text，没有 type。
           而前端 `admin-data.js:676` 是 `__typeLabel(r.type)`（前端唯一映射表），读到的 r.type 是 undefined
           → `__typeLabel(undefined)` → '' → '未知'，440 行全中。前端那个 `r.type_text || r.type` 兜底
           永远走不到，因为它的判断条件是【__typeLabel 存不存在】而不是【有没有 type】。
           现在把 type 原样下发，前端映射表（含 favorite/ann_read/bind/login/audit）即可命中；
           type_text 保留，给不走前端映射的消费者（如 CSV 直读）当兜底。 */
        type: r.type || '',
        type_text: TYPE_TEXT[r.type] || r.type,
        product_title: r.product_title || '（已删除）',
        ip,
      };
    }),
    counts: {
      products: (productsRes.results || []).length,
      variants: (variantsRes.results || []).length,
      categories: catRows.length,
      bindings: (bindingsRes.results || []).length,
      issues: issues.length,
      trend: trend.length,
      byProduct: (byProductRes.results || []).length,
      // R307（用户 09-30）：不再输出 recent_limit 封顶字段（已无封顶）
      recent: (recentRes || []).length,
      recent_total: recentTotalRes ? recentTotalRes.n : 0,
    },
  });
  } catch (e) {
    try { console.error('[export] 接口错误:', (e && e.message) || e); } catch (eL) {}
    return json({ ok: false, msg: '操作异常' }); /* v440 自诊断：错误细节改走 console.error，对外只回短句 */
  }
}
