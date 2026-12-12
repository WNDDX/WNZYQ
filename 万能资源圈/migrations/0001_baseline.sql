-- 万能资源圈 · schema 基线（v790 导出）
-- 来源：functions/api/install.js 的 CREATE_SQL（线上 20 张表的完整定义）
-- 用途：新环境一键建库；wrangler d1 execute wnzyq --file=migrations/0001_baseline.sql
-- 覆盖范围：install.js 的 CREATE_SQL = 11 张表 + 21 个索引（已用 node:sqlite 空库实测 32 条全过）
-- 另有 9 张表（client_errors / external_platforms / external_links / external_goods / uploads /
--   web_vitals / fav_shares / code_issues / admin_logins）的 CREATE 散在 _utils.js 的 ensure* 函数里，
--   由运行期自愈补建 —— 新建库跑完本基线 + 访问一次后台即可全部就位（已验证）
-- 注意：注释里不许出现分号（install.js 用 split(分号) 拆语句）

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
  created_by    TEXT    NOT NULL DEFAULT ''  /* v787 修复 - 原来这句结尾写成了分号、且上一行缺逗号，
                                                 products 表没被右括号闭合 -> 全新库初始化必 500。
                                                 注意：本条注释里不许出现分号，install.js 用 split(分号) 拆 SQL */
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
  expires_at TEXT NOT NULL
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

-- 运行期仍会跑的幂等补列（56 条 ALTER，见 _utils.js 的 ensure* 函数）
-- 这些不在基线里，因为它们是历史迁移；新建库跑完基线后 ALTER 会全部失败并被 catch 吞掉（正常）
