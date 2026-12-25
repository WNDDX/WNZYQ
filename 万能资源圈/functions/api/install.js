/**
 * POST /api/install
 * 一键初始化系统（幂等）：
 *   1. 建表（表不存在才建）
 *   2. 写入固定分类"全部"（空时才写）
 *   3. 不写入任何示例资源（管理员自行添加）
 *   4. 创建管理员（账密由部署者首次初始化时通过请求体指定，代码不保存任何明文凭据）
 *   5. 写入默认平台设置（含类型表资源码/隐藏字段）
 * 首次部署后手动调用：curl -X POST https://你的域名/api/install -d '{"username":"...","password":"..."}'
 */
import { json, hashPasswordNew } from '../_utils.js';

// 建表 SQL（与 schema.sql 一致）
const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  sort       INTEGER NOT NULL DEFAULT 0,
  parent_id  INTEGER NOT NULL DEFAULT 0,
  is_hidden  INTEGER NOT NULL DEFAULT 0,
  deleted_at    TEXT
);
CREATE TABLE IF NOT EXISTS products (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  cid           INTEGER NOT NULL DEFAULT 0,
  title         TEXT    NOT NULL DEFAULT '',
  "desc"        TEXT    NOT NULL DEFAULT '',
  detail        TEXT    NOT NULL DEFAULT '',
  img           TEXT    NOT NULL DEFAULT '',
  thumb_ok      INTEGER,               -- v692：封面小图（_t.webp）可服务性：NULL=未探测 / 0=没有 / 1=有
  cover_images  TEXT    NOT NULL DEFAULT '[]', -- 封面轮播图（JSON 数组）
  detail_images TEXT    NOT NULL DEFAULT '[]',
  detail_videos TEXT    NOT NULL DEFAULT '[]',
  contact_url   TEXT    NOT NULL DEFAULT '',
  contact_qr    TEXT    NOT NULL DEFAULT '', -- v385 条11：该资源专属咨询客服二维码（空=回退平台设置）
  contact_custom INTEGER NOT NULL DEFAULT 0, -- v8xx（老板）：专属客服【自定义弹窗】总开关（0=完全用系统客服 / 1=用本资源这四项）
  contact_title  TEXT    NOT NULL DEFAULT '', -- v8xx：弹窗标题（空=回退【咨询客服】）
  contact_sub    TEXT    NOT NULL DEFAULT '', -- v8xx：弹窗副标题（空=整行收掉，与设置信息同口径）
  contact_btn    TEXT    NOT NULL DEFAULT '', -- v8xx：跳转键文字（空=回退【咨询客服】）
  price         REAL    NOT NULL DEFAULT 0,
  is_online     INTEGER NOT NULL DEFAULT 1,
  is_hidden     INTEGER NOT NULL DEFAULT 0,
  deleted_at    TEXT,                  -- v439 #68 回收站软删除标记
  schedule_on   TEXT,                          -- 定时显示时间（NULL=不定时）
  schedule_off  TEXT,                          -- 定时隐藏时间（NULL=不定时）
  sort          INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  created_by    TEXT    NOT NULL DEFAULT '', /* v787 修复 - 原来这句结尾写成了分号、且上一行缺逗号，
                                                 products 表没被右括号闭合 -> 全新库初始化必 500。
                                                 注意：本条注释里不许出现分号，install.js 用 split(分号) 拆 SQL */
  updated_by    TEXT    NOT NULL DEFAULT ''  /* v7.10 BUG-03：最后修改人列（公开 /api/products?brief=1 会读它） */
);
CREATE TABLE IF NOT EXISTS product_variants (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL,
  name        TEXT    NOT NULL DEFAULT '',
  title       TEXT    NOT NULL DEFAULT '',    -- R148：类型标题（前台选中类型信息栏第一行黑字显示；空=回退类型名称）
  "desc"      TEXT    NOT NULL DEFAULT '',
  img         TEXT    NOT NULL DEFAULT '',
  video       TEXT    NOT NULL DEFAULT '',
  contact_url TEXT    NOT NULL DEFAULT '',
  price       REAL    NOT NULL DEFAULT 0,
  sort        INTEGER NOT NULL DEFAULT 0,
  resource_code    TEXT NOT NULL DEFAULT '',
  resource_content TEXT NOT NULL DEFAULT '',
  is_hidden        INTEGER NOT NULL DEFAULT 0,
  bind_limit       INTEGER,              -- R106：类型级绑定设备上限（NULL=按全局设置兜底）
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  pwd_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'sub',
  parent_id INTEGER NOT NULL DEFAULT 0,
  perms TEXT NOT NULL DEFAULT '{}',
  status INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT,
  deleted_at TEXT,           -- v684：账号软删（进回收站保 60 天）。老库靠 _utils.ensureAdminUsers 的 ALTER 补，本行只影响新库
  status_before INTEGER      -- v687：软删前的 status（恢复时还原【是否被冻结】）。同样老库靠 ensureAdminUsers 的 ALTER 补
);
  CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  admin_id   INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  utype      TEXT NOT NULL DEFAULT 'a'
);
CREATE TABLE IF NOT EXISTS login_attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  ip            TEXT NOT NULL DEFAULT '',
  username      TEXT NOT NULL DEFAULT '',
  failed_count  INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT NOT NULL DEFAULT '',
  last_attempt  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip, username);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS stats (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  type       TEXT NOT NULL,
  ip         TEXT NOT NULL DEFAULT '',
  region     TEXT NOT NULL DEFAULT '', -- v386：访客省份（CF request.cf.region，如 Zhejiang）
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stats_product ON stats(product_id);
CREATE INDEX IF NOT EXISTS idx_stats_created ON stats(created_at);
CREATE INDEX IF NOT EXISTS idx_products_online ON products(is_online);
CREATE INDEX IF NOT EXISTS idx_products_cid ON products(cid);
CREATE INDEX IF NOT EXISTS idx_products_hidden ON products(is_hidden);
CREATE INDEX IF NOT EXISTS idx_products_sort ON products(sort);
/* v631U（有备无患）：软删列与"上架中列表"的复合索引。
   idx_products_deleted 让 COUNT(WHERE deleted_at IS NULL) 只读窄索引项；
   idx_products_online_list 是首页/列表那条 WHERE+ORDER BY 的覆盖索引，资源上千后省掉临时排序。 */
CREATE INDEX IF NOT EXISTS idx_products_deleted ON products(deleted_at);
CREATE INDEX IF NOT EXISTS idx_products_online_list ON products(is_online, is_hidden, deleted_at, sort);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_stats_type_created ON stats(type, created_at);
CREATE INDEX IF NOT EXISTS idx_stats_day_type ON stats(date(created_at,'+8 hours'), type);
CREATE INDEX IF NOT EXISTS idx_stats_product_type ON stats(product_id, type);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS resource_bindings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id   INTEGER NOT NULL,
  product_id   INTEGER NOT NULL,
  device_token TEXT NOT NULL,
  ua           TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_access  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bindings_variant_device ON resource_bindings(variant_id, device_token);
CREATE INDEX IF NOT EXISTS idx_bindings_variant ON resource_bindings(variant_id);
CREATE INDEX IF NOT EXISTS idx_bindings_product ON resource_bindings(product_id);
/* v788：#64 数据变更留痕表 + 索引，收进 install（全新库一次建齐；老库由 _utils.ensureAuditIndexes 运行期自愈）。
   ⚠ install 接口在**已初始化**的站点会直接 403，所以这里的 CREATE INDEX 只对"全新库"生效——
   线上存量库靠 ensureAuditIndexes，两处必须保持一致（索引定义别只改一边）。
   索引选型（实测 4,064 行）：created 单列给窗口 COUNT；另两个复合索引
   (created_at,admin) / (created_at,action) 给 GROUP BY —— 单列 admin/action 反而更慢，详见 _utils.js 注释。 */
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  admin      TEXT NOT NULL DEFAULT 'admin',
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_admin ON audit_log(created_at, admin);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_action ON audit_log(created_at, action);
`;

// 固定分类：只有"全部"，其他分类由管理员自行添加
const DEFAULT_CATEGORIES = [
  { id: 0, name: '全部', sort: 0 },
];

// 安全修复：不再在代码中硬编码任何默认账号/密码（旧版明文密码已删除）。
// 首次初始化时由部署者通过请求体指定管理员账密：POST /api/install {"username":"...","password":"..."}
// 仅在 admins 表为空时生效；已初始化的站点重跑本接口不会创建/重置任何管理员。

/* v333：判断 admins 表是否已存在且有记录（服务和守卫两处都要用） */
async function adminsExist(env) {
  try {
    const a = await env.DB.prepare('SELECT COUNT(*) AS n FROM admins').first();
    return !!(a && a.n > 0);
  } catch (e) {
    return false; /* 表还不存在（首次部署）→ 视为未初始化 */
  }
}

// 默认平台设置
/* v8xx（老板：三个按键的名字/副标题都能改，公众号讯加链接）：
   + 三键的出厂文案与公众号讯链接（consult 客服的名称锁死，所以只有 contact_sub）。
   与 _utils.js 的 CONTACT_BUTTON_DEFAULTS **必须逐字一致**——那边是"读取时补默认值"的唯一源，
   这里是"新建站点时直接写进库"，两边文案不一致就会出现「新站和老站同一条设置显示不同」。
   ⚠ 只加新键，既有键的值一个字没动。 */
const DEFAULT_SETTINGS = [
  { key: 'shop_name', value: '万能资源圈' },
  { key: 'shop_logo', value: '' }, /* v7.13：默认空=走 /api/brand-icon 内置圆形徽标，包内不再带图片 */
  { key: 'contact_url', value: 'https://work.weixin.qq.com/kfid/kfc39748ad948e8b691' },
  { key: 'group_url', value: 'https://work.weixin.qq.com/gm/8036a2badd7daab25b1764b62c3bff9a' }, // v383：群聊跳转链接（二维码三键 contact_qr/group_qr/gzh_qr 默认空，后台【设置信息】上传）
  { key: 'resource_bind_limit', value: '1' }, // R92→R94：一码允绑设备上限，默认 1 台（后台可调，无上限）
  { key: 'contact_sub', value: '长按图片识别，添加人工客服' }, // v8xx：咨询客服副标题（名称锁死不可改）
  { key: 'group_title', value: '交流群聊' },                   // v8xx：交流群聊名称
  { key: 'group_sub', value: '长按图片识别，加入交流群聊' },     // v8xx：交流群聊副标题
  { key: 'gzh_title', value: '公众号讯' },                     // v8xx：公众号讯名称
  { key: 'gzh_sub', value: '长按图片识别，关注公众号讯' },       // v8xx：公众号讯副标题
  { key: 'gzh_url', value: '' },                              // v8xx：公众号讯链接（空=不显示该弹窗）
  /* v8xx-2（老板：弹窗里那颗跳转键上显示的字也要能改）——三键按键文字的出厂值，
     逐字抄 index.html 的 openService/openGroup/openGzh 原先写死的那三个字符串。
     contact_btn 在 admin/settings.js 的 LOCKED_KEYS 里（客服那颗固定不可改），
     但新站要直接带着这个值建库，前台才有【咨询客服】那颗键的字。 */
  { key: 'contact_btn', value: '咨询客服' },                    // v8xx-2：客服跳转键文字（固定）
  { key: 'group_btn', value: '加入群聊' },                      // v8xx-2：群聊跳转键文字
  { key: 'gzh_btn', value: '关注公众号' },                      // v8xx-2：公众号讯跳转键文字
];

export async function onRequestPost(context) {
  const { env } = context;

  try {
    // 检查数据库绑定是否生效
    if (!env.DB) {
      return json({ ok: false, msg: '系统未就绪，请联系管理员' }, 500);
    }

    /* v333 安全加固①：已初始化站点直接挡回去（原来每次调用都会重跑上百条建表语句，
       任何人都可以反复打这个接口刷写配额）。表还在的情况下一律 403，不再往下执行。 */
    if (await adminsExist(env)) {
      return json({ ok: false, msg: '系统已初始化，接口已停用' }, 403);
    }

    /* v333 安全加固②：若站长在面板里配了 INSTALL_TOKEN，则必须带上才允许初始化 ——
       防止"你还没来得及建管理员，管理员名额被别人抢先占"。没配 token 时保持原行为，不影响老站点。 */
    const wantTok = String((env.INSTALL_TOKEN || '') || '');
    if (wantTok) {
      let given = '';
      try {
        given = String(context.request.headers.get('x-install-token') || '');
        if (!given) {
          const clone = context.request.clone();
          const b = await clone.json().catch(() => ({}));
          given = String((b && b.installToken) || '');
        }
      } catch (e) { given = ''; }
      if (given !== wantTok) {
        return json({ ok: false, msg: '安装口令不对' }, 403);
      }
    }

    // 1. 建表（拆分成单条执行，避免 exec 多语句问题）
    const sqlStatements = CREATE_SQL.split(';').filter(s => s.trim());
    for (const sql of sqlStatements) {
      try {
        await env.DB.prepare(sql).run();
      } catch (e) {
        // 忽略表已存在等错误
        console.error('SQL执行错误：', sql.substring(0, 50), e.message);
      }
    }

    // 1.5 迁移：为已部署的数据库添加新字段（schedule_on / schedule_off / cover_images）
    try {
      const cols = await env.DB.prepare("PRAGMA table_info(products)").all();
      const colNames = cols.results.map(c => c.name);
      // v386：stats / resource_bindings 补 region 列（访客省份，CF request.cf.region）
      try {
        const sCols = await env.DB.prepare("PRAGMA table_info(stats)").all();
        if (!(sCols.results || []).some(c => c.name === 'region')) {
          await env.DB.exec("ALTER TABLE stats ADD COLUMN region TEXT NOT NULL DEFAULT ''");
        }
        const bCols = await env.DB.prepare("PRAGMA table_info(resource_bindings)").all();
        if (!(bCols.results || []).some(c => c.name === 'region')) {
          await env.DB.exec("ALTER TABLE resource_bindings ADD COLUMN region TEXT NOT NULL DEFAULT ''");
        }
      } catch (e2) { /* 忽略迁移错误（调用方按空 region 兜底） */ }
      if (!colNames.includes('cover_images')) {
        await env.DB.exec("ALTER TABLE products ADD COLUMN cover_images TEXT NOT NULL DEFAULT '[]'");
      }
      if (!colNames.includes('schedule_on')) {
        await env.DB.exec("ALTER TABLE products ADD COLUMN schedule_on TEXT");
      }
      if (!colNames.includes('schedule_off')) {
        await env.DB.exec("ALTER TABLE products ADD COLUMN schedule_off TEXT");
      }
      if (!colNames.includes('contact_qr')) { /* v385 条11：专属客服二维码列 */
        await env.DB.exec("ALTER TABLE products ADD COLUMN contact_qr TEXT NOT NULL DEFAULT ''");
      }
      /* v8xx（老板：编辑资源里的专属客服也要能自定义，而且带一个默认关闭的开关）：
         这 4 列一起补。contact_custom 补完【必须立刻回填一次】——
         v385 起 contact_url/contact_qr 是「有值就生效」的老口径，新开关默认 0 会让
         已经配过专属客服的存量资源当场失效（访客被引到错的码）。
         回填只挂在「这一列是本次新建」的分支里，所以只跑一次：
         之后管理员手动把某条关掉，不会被下一次 install 又打开。 */
      if (!colNames.includes('contact_custom')) {
        await env.DB.exec("ALTER TABLE products ADD COLUMN contact_custom INTEGER NOT NULL DEFAULT 0");
        await env.DB.prepare("UPDATE products SET contact_custom = 1 WHERE COALESCE(contact_url,'') <> '' OR COALESCE(contact_qr,'') <> ''").run();
      }
      if (!colNames.includes('contact_title')) await env.DB.exec("ALTER TABLE products ADD COLUMN contact_title TEXT NOT NULL DEFAULT ''");
      if (!colNames.includes('contact_sub')) await env.DB.exec("ALTER TABLE products ADD COLUMN contact_sub TEXT NOT NULL DEFAULT ''");
      if (!colNames.includes('contact_btn')) await env.DB.exec("ALTER TABLE products ADD COLUMN contact_btn TEXT NOT NULL DEFAULT ''");
      /* v7.10 BUG-03：老库补 updated_by（公开读接口也会自己调 ensureUpdatedBy，这里是迁移路径双保险） */
      if (!colNames.includes('updated_by')) await env.DB.exec("ALTER TABLE products ADD COLUMN updated_by TEXT NOT NULL DEFAULT ''");
    } catch (e) { /* 忽略迁移错误 */ }

    // 1.6 迁移：为已部署的类型表补充 资源码/专属内容/隐藏 字段（幂等）
    try {
      const vcols = await env.DB.prepare("PRAGMA table_info(product_variants)").all();
      const vcolNames = vcols.results.map(c => c.name);
      if (!vcolNames.includes('resource_code')) await env.DB.exec("ALTER TABLE product_variants ADD COLUMN resource_code TEXT NOT NULL DEFAULT ''");
      if (!vcolNames.includes('resource_content')) await env.DB.exec("ALTER TABLE product_variants ADD COLUMN resource_content TEXT NOT NULL DEFAULT ''");
      if (!vcolNames.includes('is_hidden')) await env.DB.exec("ALTER TABLE product_variants ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0");
    } catch (e) { /* 忽略类型表迁移错误 */ }

    // 2. 默认分类（仅"全部"）
    const cat = await env.DB.prepare('SELECT COUNT(*) AS n FROM categories').first();
    if (!cat || cat.n === 0) {
      for (const c of DEFAULT_CATEGORIES) {
        await env.DB.prepare('INSERT INTO categories (id, name, sort) VALUES (?, ?, ?)')
          .bind(c.id, c.name, c.sort).run();
      }
    }

    // 3. 不写入示例资源（留空，管理员自行添加）

    // 4. 管理员（仅 admins 表为空时创建；账密来自请求体，代码里不保存任何明文凭据）
    const adm = await env.DB.prepare('SELECT COUNT(*) AS n FROM admins').first();
    if (!adm || adm.n === 0) {
      let initUser = '', initPass = '';
      try {
        const body = await context.request.json();
        initUser = String((body && body.username) || '').trim();
        initPass = String((body && body.password) || '');
      } catch (e) { /* 请求体缺失/非 JSON 时保持为空，走下方校验 */ }
      /* v333：管理页的自动初始化（api('install')）是不带 body 的 —— 过去必然走到下面的
         【缺账密】分支，首次部署建不出管理员，只能手动 curl。现补一条环境变量兜底：
         站长在 Cloudflare 面板配 INSTALL_ADMIN_USER / INSTALL_ADMIN_PASS 后，首次部署可直接秒建。
         没配则维持原行为（要求请求体带账密），不会凭空造一个谁都不知道密码的管理员。 */
      if (!initUser || !initPass) {
        const eu = String((env.INSTALL_ADMIN_USER || '') || '').trim();
        const ep = String((env.INSTALL_ADMIN_PASS || '') || '');
        if (eu && ep) { initUser = eu; initPass = ep; }
      }
      if (!/^[A-Za-z0-9_]{3,32}$/.test(initUser) || initPass.length < 8 || initPass.length > 64) {
        return json({ ok: false, msg: '请先设置管理员账号' }, 400);
      }
      // R29：新管理员密码一律 PBKDF2 多轮哈希
      const { salt, hash } = await hashPasswordNew(initPass);
      await env.DB.prepare('INSERT INTO admins (username, password_hash, salt) VALUES (?, ?, ?)')
        .bind(initUser, hash, salt).run();
    }

    // 5. 默认平台设置
    const st = await env.DB.prepare('SELECT COUNT(*) AS n FROM settings').first();
    if (!st || st.n === 0) {
      for (const s of DEFAULT_SETTINGS) {
        await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
          .bind(s.key, s.value).run();
      }
    } else {
      // R92 迁移：已部署库补写 resource_bind_limit 默认值（已有该键则不动）
      // R94：默认改为 1 台——补写用 1；R92 部署后仍是默认 2（用户没手动调过）的也归一到 1，手动调过的值不动
      await env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
        .bind('resource_bind_limit', '1').run();
      await env.DB.prepare("UPDATE settings SET value='1' WHERE key='resource_bind_limit' AND value='2'").run();
    }

    // 5.1 R92 迁移：建绑定表（CREATE IF NOT EXISTS 幂等，重跑 install 或任意 unlock/统计请求都会自动补建）

    return json({ ok: true, msg: '初始化完成' });
  } catch (e) {
    // R29：错误细节只进服务端日志，对外返回通用提示（与全局错误策略对齐）
    console.error('初始化失败：', e);
    return json({ ok: false, msg: '初始化失败，请重试' }, 500);
  }
}
