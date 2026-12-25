/**
 * v459 外部链接台账（老板：把别家平台的商品链接收进来，点一下直达登录后的商品页，能看标题/封面/描述）
 *
 * GET  /api/admin/external?platform=&status=&q=   → { ok, platforms, links, counts }
 * POST /api/admin/external  { op, ... }
 *   platform.save / platform.del                        （仅超级管理员）
 *   link.add / link.update / link.del / link.check
 * DELETE /api/admin/external?id=                        → 软删进回收站语义
 *
 * 只取标题 / 封面 / 描述（文字 + 图或视频链接），**不取价格**。
 * 状态判定按关键词表（方案 v3 第四节）：已售出 > 已删除 > 已下架 > 需登录 > 在售 > 判不出。
 */
import { ensureAdminUsers, json, readJSON, requireAuth, requirePerm, audit, bjToday, bjNow } from '../../_utils.js';
import { parsePerms } from '../../_perms.js';
import { checkHttpUrl, failBody } from '../../_validate.js';

/* ===== v781 数据安全：两张表的状态必须同进同退 =====
   `external_goods.auto_hidden`（采集池：这条是不是被系统自动藏的）和 `products.is_hidden`
   （上架后的资源：前台是否可见）是同一件事的两个投影。原实现是两条 UPDATE 各自 try-catch、失败只吞掉：
     ① 第一条成功第二条失败（或反过来）→ 两表**永久相反**：后台以为已放出、前台查不到，或者相反；
     ② 外层还套了一层 `catch (eAudit) {}`，连失败都没人知道，接口照样 `{ ok: true }`。
   修法：两条 UPDATE 放进一次 `DB.batch()`——D1 没有交互式 BEGIN/COMMIT，batch 是唯一原子手段，
   同一批次里任一语句失败整体回滚，于是「要么两表都改，要么两表都不改」，不可能再相反。
   代价：失败时这条资源保持**上一次的一致状态**（该藏没藏 / 该放没放），接口会把失败条数和原因报出来，
   下次采集会自动重算重试（这部分本来就是派生状态，可自愈）。 */

/**
 * 执行一组语句，尽量原子。
 * @param {object} env Workers 环境（要 env.DB）
 * @param {Array} stmts 已 bind 好的语句数组
 * @returns {Promise<Array>} 每条语句的结果（含 meta.changes）
 */
export async function dbBatch(env, stmts) {
  if (typeof env.DB.batch === 'function') return await env.DB.batch(stmts);
  /* 本地测试/旧运行时不提供 batch：退化成逐条。此时**没有**原子性，
     所以调用方会把异常记进 sync_errors 报出来，绝不静默。 */
  const out = [];
  for (const s of stmts) out.push(await s.run());
  return out;
}

/**
 * 原子地设置「系统自动隐藏」这一个逻辑状态：采集池标记 + 上架后的资源前台可见性。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {number} goodsId external_goods.id
 * @param {number} productId products.id（0 = 这条还没上架，只改采集池）
 * @param {number} flag 1 = 自动隐藏，0 = 取消自动隐藏
 * @returns {Promise<{goods:number, product:number}>} 两条 UPDATE 各自改了几行（用于校验）
 */
export async function setAutoHidden(env, goodsId, productId, flag) {
  const f = flag ? 1 : 0;
  const gid = Number(goodsId) || 0;
  const pid = Number(productId) || 0;
  if (!gid) throw new Error('缺少采集记录 ID');
  const stmts = [
    env.DB.prepare('UPDATE external_goods SET auto_hidden = ? WHERE id = ?').bind(f, gid)
  ];
  if (pid) stmts.push(env.DB.prepare('UPDATE products SET is_hidden = ? WHERE id = ?').bind(f, pid));
  const res = await dbBatch(env, stmts);
  return {
    goods: Number((res && res[0] && res[0].meta && res[0].meta.changes) || 0),
    product: pid ? Number((res && res[1] && res[1].meta && res[1].meta.changes) || 0) : 0
  };
}

/* ===== 建表（懒迁移，线上旧库直接跑） ===== */
async function ensureExternal(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS external_platforms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    domain TEXT NOT NULL DEFAULT '',
    login_url TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    settle_note TEXT NOT NULL DEFAULT '',
    fetch_mode TEXT NOT NULL DEFAULT 'paste',
    sort INTEGER NOT NULL DEFAULT 0,
    req_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS external_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform_id INTEGER NOT NULL DEFAULT 0,
    platform TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    url_backup TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    desc_text TEXT NOT NULL DEFAULT '',
    desc_media TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'onsale',
    status_hit TEXT NOT NULL DEFAULT '',
    url_ok INTEGER NOT NULL DEFAULT 1,
    url_msg TEXT NOT NULL DEFAULT '',
    last_checked TEXT,
    sort INTEGER NOT NULL DEFAULT 0,
    req_id TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    deleted_at TEXT
  )`).run();
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ext_links_pf ON external_links(platform_id)').run(); } catch (e) {}
  /* v459 热修：Cloudflare 会把【执行时间偏长】的 POST 再跑一遍，而 INSERT 不幂等 ——
     实测点一次保存，库里出现两条一模一样的记录（同一个请求、只发了 1 次 fetch）。
     给写操作加请求幂等键 reqId：同一 reqId 再来一次，直接返回上次那条，不再插。 */
  try { await env.DB.prepare("ALTER TABLE external_platforms ADD COLUMN req_id TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE external_links ADD COLUMN req_id TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_ext_pf_req ON external_platforms(req_id) WHERE req_id <> ''").run(); } catch (e) {}
  try { await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_ext_lk_req ON external_links(req_id) WHERE req_id <> ''").run(); } catch (e) {}
  /* v79c 外链巡检证据（老板：判下架/失效容易判错）：
     · check_fails   连续「抓取失败」次数（网络/超时/403/5xx/验证页/空响应）——只累计，不改状态
     · last_reason   上一次判定依据（给人和日志看懂为什么判成这样）
     · next_check_at 下次建议重试时间（按失败次数退避） */
  try { await env.DB.prepare('ALTER TABLE external_links ADD COLUMN check_fails INTEGER NOT NULL DEFAULT 0').run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE external_links ADD COLUMN last_reason TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE external_links ADD COLUMN next_check_at TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
}

/* ===== 状态关键词表（方案 v3 第四节；顺序即优先级） ===== */
const KW = {
  sold: ['已售出', '已卖出', '已售完', '卖掉啦', '已经卖出', '宝贝已卖出', '此商品已售出', '交易成功', '交易完成', '已成交',
    '订单已完成', '买家已付款', '已拍下', '已被购买', '已抢光', '库存0', '库存 0', '剩余0件', '剩余 0 件'],
  deleted: ['商品不存在', '宝贝不存在', '商品已删除', '已删除', '该宝贝已被删除', '找不到该商品', '页面不存在',
    '已失效', '已过期', '该商品已失效', '商品已下架或删除'],
  offdown: ['已下架', '商品已下架', '已关闭', '已停止出售', '违规下架', '审核不通过', '已冻结', '暂不销售'],
  needlogin: ['请先登录', '请登录', '登录后查看', '需要登录', '安全验证', '滑动验证', '人机验证', '访问验证', '验证码'],
  onsale: ['立即购买', '马上抢', '加入购物车', '拍下', '立即下单', '剩余', '库存', '在售', '可购买']
};
/* v79c：KW_ORDER 不再用（判定顺序改成「标题/状态区强证据 → 正文弱证据」，见 judgeLinkPage） */
const KW_LABEL = { sold: '已售出', deleted: '已下架', offdown: '已下架', needlogin: '待核对', onsale: '在售' };
const LINK_STATUS_LABEL = { onsale: '在售', sold: '已售出', offdown: '已下架', broken: '链接失效', check: '待核对' };

/* ===== v79c 外链巡检判定（老板：判错才是大问题）=====
   原则：**抓取失败 / 被拦截 / 超时 / 验证页 / 空响应 ≠ 失效**；**正文里飘过一句下架词 ≠ 失效**。
   证据分三档：
     ① 强证据：关键词出现在【标题】或【商品状态区】（class/id 带 status/shelf/stock/tag/badge 等的小元素）
        → 明确写「已售出 / 已下架 / 已删除」才判对应状态；明确写「在售 / 立即购买…」才恢复 onsale；
     ② 弱证据：下架词只出现在正文其它位置（推荐位、页脚、活动文案）→ 只记原因，**不改状态**；
     ③ 不确定：网络/超时/403/5xx/验证页/空响应 → 保留原状态，只累计 check_fails 并给下次重试时间；
        HTTP 404/410 连续 2 次才判 broken（一次可能是假 404/反爬）；
        「需登录/验证页」记为 check（待核对），但不把已判定的 sold/offdown/broken 降回 check。
   所有判定都带 reason，写进 last_reason + 备注。 */
export const LINK_CHECK = {
  NOTFOUND_CONFIRM: 2,          /* 连续 2 次 HTTP 404/410 才认定链接失效（broken） */
  BASE_BACKOFF_MIN: 10,         /* 第一次失败 10 分钟后重试，之后翻倍 */
  MAX_BACKOFF_MIN: 240,
  OK_BACKOFF_MIN: 720           /* 判定成功后 12 小时内不必再看 */
};
const LINK_FAIL_LABEL = {
  timeout: '抓取超时', network: '网络连不上', blocked: '被源站拦截', verify: '验证页拦截',
  empty: '页面空响应', http_403: 'HTTP 403 禁止访问', forbidden: 'HTTP 403 禁止访问',
  http_429: 'HTTP 429 被限流', http_5xx: 'HTTP 5xx 服务端错误', server: 'HTTP 5xx 服务端错误',
  http_404: 'HTTP 404 页面不存在', http_410: 'HTTP 410 页面已删除', notfound: 'HTTP 404 页面不存在'
};
const LINK_NOTFOUND = { http_404: 1, http_410: 1, notfound: 1 };

/* 把入参里的抓取失败归成一类（兼容 result/fail 字符串 或 status 数字） */
export function linkFailKind(b) {
  let kind = String((b && (b.result || b.fail)) || '').trim().toLowerCase();
  const status = Number((b && b.status) || 0) || 0;
  if (!kind && status) {
    if (status === 401 || status === 403) kind = 'http_403';
    else if (status === 404) kind = 'http_404';
    else if (status === 410) kind = 'http_410';
    else if (status === 429) kind = 'http_429';
    else if (status >= 500) kind = 'http_5xx';
  }
  if (!kind) return '';
  if (LINK_FAIL_LABEL[kind]) return kind;
  if (/timeout|abort|timed/.test(kind)) return 'timeout';
  if (/404/.test(kind)) return 'http_404';
  if (/410/.test(kind)) return 'http_410';
  if (/429/.test(kind)) return 'http_429';
  if (/40[13]|forbid/.test(kind)) return 'http_403';
  if (/5\d\d|server|error/.test(kind)) return 'http_5xx';
  if (/verify|login|captcha|challenge/.test(kind)) return 'verify';
  if (/empty/.test(kind)) return 'empty';
  return 'network';
}

/* 从页面原文里切出三块：标题 / 商品状态区 / 正文（HTML 才分层；纯文本整段当标题区，兼容老「粘贴文本」调用） */
export function inspectLinkHtml(raw) {
  const s = String(raw || '');
  const isHtml = /<[a-z!/][^>]*>/i.test(s);
  if (!isHtml) {
    const lines = s.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    const compact = s.replace(/\s+/g, '');
    return {
      kind: 'text',
      title: lines[0] || '',
      statusZone: compact.length <= 400 ? s : lines.slice(0, 2).join(' '),
      body: s
    };
  }
  const clean = s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const pick = function (re) {
    const mm = clean.match(re);
    return mm ? plainText(mm[1]) : '';
  };
  const title = (pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{0,200})["']/i)
    || pick(/<meta[^>]+content=["']([^"']{0,200})["'][^>]+property=["']og:title["']/i)
    || pick(/<title[^>]*>([\s\S]{0,200}?)<\/title>/i)
    || pick(/<h1[^>]*>([\s\S]{0,200}?)<\/h1>/i)).slice(0, 200);
  /* 商品状态区：class/id 里带 status / shelf / soldout / stock / state / tag / badge / label 的小元素文本 */
  const ZONE_ATTR_RE = /(?:class|id)\s*=\s*["'][^"']*(?:goods-?status|item-?status|product-?status|status|shelf|sold-?out|soldout|stock|state|tag|badge|label|notice)[^"']*["']/i;
  const ZONE_TAG_RE = /<(span|div|p|em|i|strong|b|small|li|dd|td)\b([^>]*)>([\s\S]{0,400}?)<\/\1>/gi;
  const zone = [];
  let zm, guard = 0;
  while ((zm = ZONE_TAG_RE.exec(clean)) && zone.length < 12 && guard < 400) {
    guard++;
    if (!ZONE_ATTR_RE.test(zm[2] || '')) continue;
    const t = plainText(zm[3]);
    if (t && t.length <= 120) zone.push(t);
  }
  const body = plainText(clean).slice(0, 12000);
  return { kind: 'html', title: title, statusZone: zone.join(' | ').slice(0, 800), body: body };
}

/* 只看页面内容：返回 { verdict, fail, status, hit, label, zone, reason } */
export function judgeLinkPage(raw) {
  const page = inspectLinkHtml(raw);
  const zoneText = (page.title + ' ' + page.statusZone).trim();
  const body = page.body || '';
  const plainLen = body.replace(/\s+/g, '').length;

  const find = function (txt, keys) {
    for (const k of keys) {
      for (const w of KW[k]) {
        if (txt.indexOf(w) >= 0) return { key: k, word: w };
      }
    }
    return null;
  };

  if (plainLen === 0 && page.kind === 'html') {
    return { verdict: 'uncertain', fail: 'empty', status: '', hit: '', label: '', zone: '', reason: '页面没有可读内容（空响应），不判失效' };
  }

  /* 验证页 / 需登录：只看标题，或者整页很短（正常商品页也常藏一个登录框，不能拿正文里的登录词当验证页） */
  let verifyHit = '';
  for (const w of KW.needlogin) { if (page.title.indexOf(w) >= 0) { verifyHit = w; break; } }
  if (!verifyHit && plainLen < 600) { for (const w of KW.needlogin) { if (body.indexOf(w) >= 0) { verifyHit = w; break; } } }
  if (verifyHit) {
    return { verdict: 'needlogin', fail: '', status: 'check', hit: verifyHit, label: '待核对', zone: '标题/验证页', reason: '页面要求登录或验证（' + verifyHit + '），不判失效，记为待核对' };
  }

  /* 强证据：标题 / 商品状态区 */
  const zGone = find(zoneText, ['sold', 'deleted', 'offdown']);
  if (zGone) {
    const st = zGone.key === 'deleted' ? 'offdown' : zGone.key;
    return { verdict: 'gone', fail: '', status: st, hit: zGone.word, label: KW_LABEL[zGone.key], zone: '标题/状态区', reason: '标题或商品状态区明确写着【' + zGone.word + '】' };
  }
  const zSale = find(zoneText, ['onsale']);
  if (zSale) {
    return { verdict: 'onsale', fail: '', status: 'onsale', hit: zSale.word, label: '在售', zone: '标题/状态区', reason: '标题或商品状态区显示【' + zSale.word + '】' };
  }

  /* 弱证据：只在正文其它位置出现 → 只记录，不改状态 */
  const bGone = find(body, ['sold', 'deleted', 'offdown']);
  if (bGone) {
    return { verdict: 'weak_gone', fail: '', status: '', hit: bGone.word, label: '', zone: '正文', reason: '只在正文出现【' + bGone.word + '】（不在标题/状态区），证据不足，保持原状态' };
  }
  const bSale = find(body, ['onsale']);
  if (bSale) {
    return { verdict: 'weak_onsale', fail: '', status: '', hit: bSale.word, label: '', zone: '正文', reason: '正文出现【' + bSale.word + '】，未出现在标题/状态区，保持原状态' };
  }
  return { verdict: 'none', fail: '', status: '', hit: '', label: '', zone: '', reason: '页面里没看出明确状态，保持原状态' };
}

/* 旧函数名保留（其它地方若调用按强证据口径走）：返回 { status, hit, label }，空 status = 不改原状态 */
function judgeStatus(text) {
  const j = judgeLinkPage(text);
  return { status: j.verdict === 'gone' || j.verdict === 'onsale' ? j.status : '', hit: j.hit, label: j.label };
}

/* ===== 链接形态：是不是【商品详情页】（只提示不拦，老板说判不准别卡他） ===== */
function urlShape(url) {
  const raw = String(url || '').trim();
  if (!raw) return { ok: 0, msg: '请先填写商品链接' };
  let u;
  try { u = new URL(raw); } catch (e) { return { ok: 0, msg: '请填写完整网址' }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: 0, msg: '只支持网页链接' };
  /* v463：实测号卡商城的商品页是 hash 路由 —— https://ck.nxqingxian.cn/shop#/pages/goods/index?goodsId=2163&promoCode=xxx
     pathname 只有 /shop，参数全在 # 后面，原来既读不到 goodsId、又被路径里的 /index 误判成列表页。
     现在：把 hash 一起纳入判断 + 认 goodsId/productId/skuId/itemId 这类驼峰参数 + 去掉 /index 这个危险黑名单
     （uni-app 的路由大量叫 pages/xxx/index，拿它当列表页特征会大面积误报）。 */
  const full = (u.pathname + '?' + u.searchParams.toString() + u.hash).toLowerCase();
  const hasId = /[?&#](?:goods|product|sku|item)?_?id=[^&\s]+/.test(full);
  if (hasId) return { ok: 1, msg: '' };   /* 带商品 id = 详情页，这个判断优先，后面不再猜 */
  const badPaths = ['/list', '/search', '/category', '/cate', '/shoplist', '/result'];
  for (const b of badPaths) {
    if (full.indexOf(b) >= 0) {
      return { ok: 0, msg: '请打开商品详情页' };
    }
  }
  for (const g of ['/item', '/goods', '/product', '/detail', '/p/']) {
    if (full.indexOf(g) >= 0) return { ok: 1, msg: '' };
  }
  return { ok: 0, msg: '请确认已打开商品详情页' };
}

/* 从域名猜平台名（只有平台档案里没匹配上时才用） */
function guessPlatform(host) {
  const h = String(host || '').toLowerCase();
  if (/goofish|2\.taobao/.test(h)) return '闲鱼';
  if (/taobao/.test(h)) return '淘宝';
  if (/tmall/.test(h)) return '天猫';
  if (/yangkeduo|pinduoduo/.test(h)) return '拼多多';
  if (/1688/.test(h)) return '1688';
  if (/xiaohongshu|xhs/.test(h)) return '小红书';
  if (/douyin/.test(h)) return '抖音';
  return '';
}

function normMedia(raw) {
  let arr = [];
  try { arr = JSON.parse(raw || '[]'); } catch (e) { arr = []; }
  if (!Array.isArray(arr)) arr = [];
  return JSON.stringify(arr.slice(0, 40).map(x => ({
    t: (x && x.t === 'video') ? 'video' : 'image',
    u: String((x && x.u) || '').slice(0, 1200)
  })).filter(x => /^https?:\/\//i.test(x.u)));
}

/**
 * 采集池列表查询（v7.10 问题13 / 规范 OPT-05：查看不该算「提交」）
 *
 * 背景：打开资源采集弹窗只是**读**，原来也发 `POST /api/admin/external {op:'goods.list'}`，
 *   每一眼查看都在日志/审计里落一条「提交」记录，看久了分不清谁真的改过东西。
 *   现在 POST 的 goods.list 分支与 GET 读路径共用这一份实现（唯一源，行为完全一致），
 *   后台/脚本可以走 `GET /api/admin/external?op=goods.list&page=…`；老 POST 调用保持可用（兼容历史）。
 *
 * @param {object} env Workers 环境（要 env.DB）
 * @param {object} auth 已通过 `external.view` 的 auth 对象（用 role / username 做范围约束）
 * @param {object} p 入参：{ platform_id, status, q, page, page_size }（page 传 0/空 = 老口径 LIMIT 300）
 * @returns {Promise<Response>} JSON 响应
 */
async function goodsListQuery(env, auth, p) {
  const q0 = p || {};
  const pid = Number(q0.platform_id || 0) || 0;
  const st = String(q0.status || '').slice(0, 12);
  /* v7.8（审计 B 尾巴）：支持**服务端真分页** —— 传 `page`（≥1）才启用：
       入参 page / page_size（clamp 1..100，默认 20）/ q（≤60 字，title|platform|src_url 模糊）/ platform_id / status
       回参 { ok, goods, total, page, page_size, totalPages }
     **不传 page 的老调用（脚本 / 其它入口）行为一字不变**：LIMIT 300 + total/limit/truncated（见下）。 */
  const pageReq = Math.floor(Number(q0.page || 0));
  const usePaging = pageReq > 0;
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(q0.page_size || 20)) || 20));
  let whereG = '1=1';
  const binds = [];
  if (pid) { whereG += ' AND platform_id = ?' + (binds.length + 1); binds.push(pid); }
  if (st) { whereG += ' AND status = ?' + (binds.length + 1); binds.push(st); }
  if (auth.role !== 'super') { whereG += ' AND created_by = ?' + (binds.length + 1); binds.push(auth.username); }
  /* 搜索只在服务端分页路径生效（老的「不带 page」调用不传 q，口径不变） */
  const qs = String(q0.q || '').trim().slice(0, 60);
  if (usePaging && qs) {
    const n = binds.length + 1;
    whereG += ' AND (title LIKE ?' + n + ' OR platform LIKE ?' + (n + 1) + ' OR src_url LIKE ?' + (n + 2) + ')';
    binds.push('%' + qs + '%', '%' + qs + '%', '%' + qs + '%');
  }
  const fromG = ' FROM external_goods WHERE ' + whereG;
  const cntStmtG = binds.length ? env.DB.prepare('SELECT COUNT(*) AS n' + fromG).bind(...binds) : env.DB.prepare('SELECT COUNT(*) AS n' + fromG);
  const cntRowG = await cntStmtG.first();
  const goodsTotal = Number((cntRowG && cntRowG.n) || 0);

  if (usePaging) {
    /* 页码夹在 [1, totalPages]：越界页不报错，等价于最后一页（前端会拿回 page 自校正） */
    const totalPages = Math.max(1, Math.ceil(goodsTotal / pageSize));
    const page = Math.min(pageReq, totalPages);
    const offset = (page - 1) * pageSize;
    const qp = 'SELECT *' + fromG + ' ORDER BY id DESC LIMIT ?' + (binds.length + 1) + ' OFFSET ?' + (binds.length + 2);
    const rsP = await env.DB.prepare(qp).bind(...binds, pageSize, offset).all();
    /* v7.8：前端「平台台账」每个平台的『N 个资源』原来数的是已载入的整包；分页后只能数当前页 →
       这里给一份按 platform_id 分组的**全量**计数（只受 created_by 权限范围约束，不受当前筛选影响，
       与改造前 S.goods 的口径一致）。失败就给空对象（前端退回数当前页）。 */
    let byPlat = {};
    try {
      const bpSql = 'SELECT platform_id AS pid, COUNT(*) AS n FROM external_goods WHERE 1=1'
        + (auth.role !== 'super' ? ' AND created_by = ?1' : '') + ' GROUP BY platform_id';
      const bpStmt = auth.role !== 'super' ? env.DB.prepare(bpSql).bind(auth.username) : env.DB.prepare(bpSql);
      const bpr = await bpStmt.all();
      ((bpr && bpr.results) || []).forEach(function (x) { byPlat[String(x.pid)] = Number(x.n) || 0; });
    } catch (eBP) { byPlat = {}; }
    return json({
      ok: true,
      goods: (rsP && rsP.results) || [],
      total: goodsTotal,
      page: page,
      page_size: pageSize,
      totalPages: totalPages,
      byPlatform: byPlat
    });
  }

  /* 老路径（不带 page）：仍是一次最多 300 条 + total/limit/truncated。
     v7.7（审计 B）：原来 LIMIT 300 静默截断（超 300 条就丢、前端也不知道「还有更多」）。 */
  const GOODS_LIMIT = 300;
  const q = 'SELECT *' + fromG + ' ORDER BY id DESC LIMIT ' + GOODS_LIMIT;
  const stmt = binds.length ? env.DB.prepare(q).bind(...binds) : env.DB.prepare(q);
  const { results } = await stmt.all();
  return json({
    ok: true,
    goods: results || [],
    total: goodsTotal,
    limit: GOODS_LIMIT,
    truncated: goodsTotal > GOODS_LIMIT
  });
}

/* ===== GET：平台档案 + 链接列表 ===== */
export async function onRequestGet(context) {
  const { env, request } = context;
  try {
    await ensureSchema(env);
    const auth = await requirePerm(env, request, 'external.view');
    if (auth instanceof Response) return auth;

    const url = new URL(request.url);
    /* v7.10（问题13 / 规范 OPT-05）：采集池列表支持 GET 读取 —— 打开【资源采集】只是查看，
       不该每次都发一条 POST 留下「提交」记录。老 POST {op:'goods.list'} 保持兼容，
       GET 与 POST 共用 goodsListQuery 同一份实现（不复制逻辑，两路口径不会漂移）。 */
    if (String(url.searchParams.get('op') || '') === 'goods.list') {
      return await goodsListQuery(env, auth, {
        platform_id: url.searchParams.get('platform_id'),
        status: url.searchParams.get('status'),
        q: url.searchParams.get('q'),
        page: url.searchParams.get('page'),
        page_size: url.searchParams.get('page_size')
      });
    }
    const pf = Number(url.searchParams.get('platform') || 0) || 0;
    const status = String(url.searchParams.get('status') || '').slice(0, 12);
    const q = String(url.searchParams.get('q') || '').trim().slice(0, 40);

    const pfRes = await env.DB.prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM external_links l WHERE l.platform_id = p.id AND l.deleted_at IS NULL) AS cnt
       FROM external_platforms p ORDER BY p.sort ASC, p.id ASC`
    ).all();

    /* v7.7（审计 B）：外链列表 —— 两处修正：
       ① 截断不再静默：`total`（同一个 WHERE 的 COUNT(*)）+ `truncated`（total > limit）+ `limit` 随响应回；
       ② 子账号「只看自己登记的」从「SQL 之后 JS 过滤」挪进 SQL —— 否则 LIMIT 500 是按全站先取的，
          自己那条排在第 501 位就永远看不到；总数也用同一个 WHERE 数。 */
    let where = 'deleted_at IS NULL';
    const binds = [];
    if (pf) { where += ' AND platform_id = ?' + (binds.length + 1); binds.push(pf); }
    if (status) { where += ' AND status = ?' + (binds.length + 1); binds.push(status); }
    if (q) {
      const n = binds.length + 1;
      /* 三个独立编号各绑一次：D1 的 bind 是按位置走的，同一个 ?n 复用有风险 */
      where += ` AND (title LIKE ?${n} OR note LIKE ?${n + 1} OR url LIKE ?${n + 2})`;
      binds.push('%' + q + '%', '%' + q + '%', '%' + q + '%');
    }
    const isSuper = auth.role === 'super';
    /* 子账号：只给自己登记的（后续可扩到下级；先按最小权限来） */
    if (!isSuper) { where += ' AND created_by = ?' + (binds.length + 1); binds.push(auth.username); }

    const LINK_LIMIT = 500;
    const fromSql = ' FROM external_links WHERE ' + where;
    const cntStmtX = binds.length ? env.DB.prepare('SELECT COUNT(*) AS n' + fromSql).bind(...binds) : env.DB.prepare('SELECT COUNT(*) AS n' + fromSql);
    const cntRowX = await cntStmtX.first();
    const linkTotal = Number((cntRowX && cntRowX.n) || 0);

    /* 排序：优先失效/待核对，其次最久没巡检的 */
    const sql = 'SELECT *' + fromSql + ` ORDER BY CASE status WHEN 'offdown' THEN 0 WHEN 'broken' THEN 0 WHEN 'check' THEN 1 ELSE 2 END ASC,
             COALESCE(last_checked, '1970-01-01') ASC, sort ASC, id DESC LIMIT ` + LINK_LIMIT;

    const stmt = binds.length ? env.DB.prepare(sql).bind(...binds) : env.DB.prepare(sql);
    const { results } = await stmt.all();

    const perms = parsePerms(typeof auth.perms === 'string' ? auth.perms : JSON.stringify(auth.perms || {}));

    const links = results || [];

    const counts = { all: links.length, onsale: 0, sold: 0, offdown: 0, broken: 0, check: 0 };
    links.forEach(l => { if (counts[l.status] != null) counts[l.status]++; });

    /* v462：导出 CSV（老板要拿出去对结算） */
    if (url.searchParams.get('format') === 'csv') {
      const permsOk = isSuper || !!(perms.external && perms.external.export);
      if (!permsOk) return json({ ok: false, msg: '该功能未开放' }, 403);
      const ST = { onsale: '在售', sold: '已售出', offdown: '已下架', broken: '链接失效', check: '待核对' };
      const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""').replace(/\r?\n/g, ' / ') + '"';
      const head = ['平台', '标题', '状态', '商品链接', '备用链接', '封面图', '描述文字', '描述图或视频', '备注', '上次巡检', '登记时间', '登记人'];
      const lines = [head.map(cell).join(',')];
      links.forEach(l => {
        let media = '';
        try { media = (JSON.parse(l.desc_media || '[]') || []).map(x => (x.t === 'video' ? '[视频] ' : '') + x.u).join(' | '); } catch (e) { media = ''; }
        lines.push([l.platform, l.title, ST[l.status] || l.status, l.url, l.url_backup, l.cover, l.desc_text, media, l.note, l.last_checked, l.created_at, l.created_by].map(cell).join(','));
      });
      const csv = '\ufeff' + lines.join('\r\n');
      /* v7.8：北京时间用 `_utils.bjToday()`（原 `new Date(Date.now() + 8*3600000)…` 本地写法） */
      const fn = '外部链接-' + bjToday() + '.csv';
      return new Response(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="' + encodeURIComponent(fn) + '"; filename*=UTF-8\'\'' + encodeURIComponent(fn)
        }
      });
    }

    return json({
      ok: true,
      platforms: pfRes.results || [],
      links,
      /* v7.7（审计 B）：截断如实告知 —— total 是同一 WHERE 的 COUNT(*)，truncated = total > limit（本次 500） */
      total: linkTotal,
      limit: LINK_LIMIT,
      truncated: linkTotal > LINK_LIMIT,
      counts,
      me: { username: auth.username, role: auth.role, perms }
    });
  } catch (e) {
    return json({ ok: false, msg: '读取失败：' + (e && e.message || '未知错误') }, 500);
  }
}

/* ===== POST：平台与链接的增改删、状态判定 ===== */
export async function onRequestPost(context) {
  const { env, request } = context;
  try {
    await ensureSchema(env);
    const auth0 = await requireAuth(env, request);
    if (auth0 instanceof Response) return auth0;
    const b = await readJSON(request);
    const op = String(b.op || '');
    const isSuper = auth0.role === 'super';

    /* --- 平台档案：只有超级管理员能加/删/改 --- */
    if (op.indexOf('platform.') === 0) {
      /* v667（老板裁定 B【开放给有平台设置权的子账号】）：平台档案不再超级管理员独占，改认 external.platform。
         没有权限统一回【该功能未开放】（不再用【只有总管能维护平台档案】那句）。
         ⚠ 平台档案是**全局**的（不属于任何分类）→ **没有范围锁**，有 external.platform 就能管所有平台。
         v666 那条【只提交 auto_collect → external.auto】的分支已按老板裁定删除（开关改回跟保存按钮走，
         前端不再单独提交，留着是死代码），面板上的 external.auto / external.autohide 两项也一并删了。 */
      const auth = await requirePerm(env, request, 'external.platform');
      if (auth instanceof Response) return auth;

      if (op === 'platform.save') {
        const id = Number(b.id || 0) || 0;
        const reqId = String(b.reqId || '').slice(0, 60);
        if (!id && reqId) {
          const dup = await env.DB.prepare('SELECT id FROM external_platforms WHERE req_id = ?').bind(reqId).first();
          if (dup) return json({ ok: true, id: dup.id, dup: true });
        }
        const name = String(b.name || '').trim().slice(0, 40);
        if (!name) return json({ ok: false, msg: '平台名不能为空' }, 400);
        const domain = String(b.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').slice(0, 80);
        const mallUrl = String(b.mall_url || '').trim().slice(0, 600);
        /* v7.12（A-08）：商城地址非空必须是 http/https 的完整网址（原来是任意串都存）。
           采集/跳转都会拿它去 fetch，填 `abc` 或 `javascript:` 只会得到一条永远失败的记录。 */
        if (mallUrl) {
          const _mu = checkHttpUrl(mallUrl);
          if (!_mu.ok) return json({ ok: false, msg: '商城地址：' + _mu.msg, key: 'mall_url' }, 400);
        }
        const loginUrl = String(b.login_url || '').trim().slice(0, 500);
        const note = String(b.note || '').slice(0, 2000);
        const settle = String(b.settle_note || '').slice(0, 300);
        const mode = b.fetch_mode === 'server' ? 'server' : 'paste';
        const sort = Number(b.sort || 0) || 0;
        const autoC = b.auto_collect ? 1 : 0;   /* v530：每天 0 点自动采一次 */
        /* v7.15（老板 12-26：关掉「源站下架时自动隐藏本店资源」开关不生效）：原来 platform.save 只写 auto_collect、
           根本没写 auto_hide（新建/编辑都落回默认 1），开关怎么关都存不进去。现在两个开关一起落库（缺省 1）。 */
        const autoH = (b.auto_hide === undefined || b.auto_hide === null) ? 1 : (b.auto_hide ? 1 : 0);
        if (id) {
          try { await env.DB.prepare('UPDATE external_platforms SET name=?, domain=?, login_url=?, note=?, settle_note=?, fetch_mode=?, sort=?, mall_url=?, auto_collect=?, auto_hide=? WHERE id=?')
            .bind(name, domain, loginUrl, note, settle, mode, sort, mallUrl, autoC, autoH, id).run(); }
          catch (eU) {
            try { await env.DB.prepare('UPDATE external_platforms SET name=?, domain=?, login_url=?, note=?, settle_note=?, fetch_mode=?, sort=?, mall_url=?, auto_collect=? WHERE id=?')
              .bind(name, domain, loginUrl, note, settle, mode, sort, mallUrl, autoC, id).run(); }
            catch (eU2) { await env.DB.prepare('UPDATE external_platforms SET name=?, domain=?, login_url=?, note=?, settle_note=?, fetch_mode=?, sort=?, mall_url=? WHERE id=?')
              .bind(name, domain, loginUrl, note, settle, mode, sort, mallUrl, id).run(); }
          }
          try { await audit(env, request, '修改采集平台', name + (autoC ? '（开启每天自动采集）' : '') + (!autoH ? '（关闭源站下架自动隐藏）' : '')); } catch (eA) {}
          return json({ ok: true, id });
        }
        try {
          const r = await env.DB.prepare('INSERT INTO external_platforms (name, domain, login_url, note, settle_note, fetch_mode, sort, req_id, mall_url, auto_collect, auto_hide) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
            .bind(name, domain, loginUrl, note, settle, mode, sort, reqId, mallUrl, autoC, autoH).run();
          try { await audit(env, request, '新增采集平台', name + (autoC ? '（开启每天自动采集）' : '') + (!autoH ? '（关闭源站下架自动隐藏）' : '')); } catch (eA2) {}
          return json({ ok: true, id: (r.meta && r.meta.last_row_id) || 0 });
        } catch (eIns) {
          /* 唯一索引撞了 = 同一个请求重放，把已有那条还回去 */
          if (reqId) {
            const dup2 = await env.DB.prepare('SELECT id FROM external_platforms WHERE req_id = ?').bind(reqId).first();
            if (dup2) return json({ ok: true, id: dup2.id, dup: true });
          }
          throw eIns;
        }
      }
      if (op === 'platform.del') {
        const id = Number(b.id || 0) || 0;
        if (!id) return json({ ok: false, msg: '缺少平台 ID' }, 400);
        const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM external_links WHERE platform_id=? AND deleted_at IS NULL').bind(id).first();
        if (used && used.n > 0) return json({ ok: false, msg: '该平台下仍有 ' + used.n + ' 条链接，先删链接再删平台' }, 400);
        await env.DB.prepare('DELETE FROM external_platforms WHERE id=?').bind(id).run();
        try { await audit(env, request, '删除采集平台', '#' + id); } catch (eA3) {}
        /* v476：删平台时，它采来的商品会变成【孤儿】——platform_id 指向不存在的平台，
           界面上按平台筛永远看不到，等于悄悄占着库。改成置为【未归平台】（0），
           商品还在、在【全部平台】里能看到，不会误删老板辛苦采的货。 */
        let orphan = 0;
        try {
          const r0 = await env.DB.prepare('UPDATE external_goods SET platform_id=0 WHERE platform_id=?').bind(id).run();
          orphan = (r0.meta && r0.meta.changes) || 0;
        } catch (e) {}
        return json({ ok: true, orphan: orphan });
      }
      return json({ ok: false, msg: '未知操作：' + op }, 400);
    }

    /* --- 链接：按 op 校验权限 --- */
    /* v664：probe（只探不写）必须显式映射到 external.probe ——
       否则会先被这道通用门按 external.edit 拦掉，下面 probe 自己那道校验永远走不到（死代码）。 */
    const needPerm = op === 'probe' ? 'external.probe'
      : (op === 'link.add' ? 'external.add'
      : (op === 'link.del' ? 'external.del'
      : (op === 'link.touch' ? 'external.view' : 'external.edit')));
    const auth = await requirePerm(env, request, needPerm);
    if (auth instanceof Response) return auth;

    if (op === 'link.add' || op === 'link.update') {
      const id = Number(b.id || 0) || 0;
      const platformId = Number(b.platform_id || 0) || 0;
      const rawUrl = String(b.url || '').trim().slice(0, 1200);
      if (!rawUrl) return json({ ok: false, msg: '商品链接不能为空' }, 400);
      if (!/^https?:\/\//i.test(rawUrl)) return json({ ok: false, msg: '请填写完整网址' }, 400);
      let host = '';
      try { host = new URL(rawUrl).host; } catch (e) { return json({ ok: false, msg: '链接格式不正确' }, 400); }

      let platformName = String(b.platform || '').trim().slice(0, 40);
      if (!platformName && platformId) {
        const p = await env.DB.prepare('SELECT name FROM external_platforms WHERE id=?').bind(platformId).first();
        if (p) platformName = p.name;
      }
      if (!platformName) platformName = guessPlatform(host) || host;

      const shape = urlShape(rawUrl);
      const payload = [
        platformId,
        platformName,
        rawUrl,
        String(b.url_backup || '').trim().slice(0, 1200),
        String(b.title || '').trim().slice(0, 300),
        String(b.cover || '').trim().slice(0, 1200),
        String(b.desc_text || '').slice(0, 8000),
        normMedia(b.desc_media),
        String(b.note || '').slice(0, 4000),
        String(b.status || 'onsale').slice(0, 12) || 'onsale',
        shape.ok ? 1 : 0,
        shape.msg || ''
      ];

      if (id) {
        const old = await env.DB.prepare('SELECT id, created_by FROM external_links WHERE id=? AND deleted_at IS NULL').bind(id).first();
        if (!old) return json({ ok: false, msg: '该链接已失效' }, 404);
        if (!isSuper && String(old.created_by) !== String(auth.username)) return json({ ok: false, msg: '仅可修改本人登记的平台' }, 403);
        await env.DB.prepare(`UPDATE external_links SET platform_id=?, platform=?, url=?, url_backup=?, title=?, cover=?,
          desc_text=?, desc_media=?, note=?, status=?, url_ok=?, url_msg=? WHERE id=?`).bind(...payload, id).run();
        return json({ ok: true, id, url_warn: shape.ok ? '' : shape.msg });
      }

      const reqId = String(b.reqId || '').slice(0, 60);
      if (reqId) {
        const dup = await env.DB.prepare('SELECT id FROM external_links WHERE req_id = ?').bind(reqId).first();
        if (dup) return json({ ok: true, id: dup.id, dup: true, url_warn: shape.ok ? '' : shape.msg });
      }
      try {
        const r = await env.DB.prepare(`INSERT INTO external_links
          (platform_id, platform, url, url_backup, title, cover, desc_text, desc_media, note, status, url_ok, url_msg, created_by, last_checked, req_id)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'), ?)`).bind(...payload, auth.username, reqId).run();
        return json({ ok: true, id: (r.meta && r.meta.last_row_id) || 0, url_warn: shape.ok ? '' : shape.msg });
      } catch (eIns) {
        if (reqId) {
          const dup2 = await env.DB.prepare('SELECT id FROM external_links WHERE req_id = ?').bind(reqId).first();
          if (dup2) return json({ ok: true, id: dup2.id, dup: true, url_warn: shape.ok ? '' : shape.msg });
        }
        throw eIns;
      }
    }

    if (op === 'link.del') {
      const id = Number(b.id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      const old = await env.DB.prepare('SELECT id, created_by FROM external_links WHERE id=? AND deleted_at IS NULL').bind(id).first();
      /* v7.12（B-13）：删除不存在/已删的 id → 404（与 products 一致；原来回 200 {ok:true} 是假成功） */
      if (!old) return json({ ok: false, msg: '记录不存在或已删除' }, 404);
      if (!isSuper && String(old.created_by) !== String(auth.username)) return json({ ok: false, msg: '仅可删除本人登记的平台' }, 403);
      await env.DB.prepare("UPDATE external_links SET deleted_at = datetime('now') WHERE id=?").bind(id).run();
      return json({ ok: true });
    }

    /* ---------- v591：只探不写（老板 11-09 第 9 条）----------
       给【这个地址到底能不能采】和平台横评用：拉一次页面、走同一套解析，只返回条数和样例，
       一条都不入库。这样测十个八个平台不会污染采集库。 */
    if (op === 'probe') {
      /* v664：只探不写，单独给 external.probe，不再借用 external.fetch（否则有采集权就能到处探站） */
      const authP = await requirePerm(env, request, 'external.probe');
      if (authP instanceof Response) return authP;
      const one = String(b.url || '').trim().slice(0, 1200);
      if (!/^https?:\/\//i.test(one)) return json({ ok: false, msg: '请填写完整网址' }, 400);
      const out = { ok: true, url: one, via: '', count: 0, samples: [], bytes: 0 };
      let ha = null;
      try { ha = await tryHaokaWeb(one); } catch (eH) {}
      if (ha && ha.items && ha.items.length) {
        out.via = 'api'; out.count = ha.items.length;
        out.samples = ha.items.slice(0, 5).map(function (x) { return x.title; });
        return json(out);
      }
      const pg = await fetchPage(one, 15000);
      out.bytes = (pg.text || '').length;
      if (!pg.ok) return json({ ok: false, msg: '无法访问（HTTP ' + pg.status + '）', url: one, bytes: out.bytes }, 200);
      const list = parseGoodsList(pg.text, one);
      out.via = 'html'; out.count = list.length;
      out.gone = list.filter(function (x) { return x.gone; }).length;
      out.samples = list.slice(0, 5).map(function (x) { return x.title; });
      return json(out);
    }

    /* ---------- v470 采集：抓某平台的商城页 → 商品池 ---------- */
    if (op === 'collect' || op === 'find.one') {
      const authC = await requirePerm(env, request, 'external.fetch');
      if (authC instanceof Response) return authC;
      const isSuperC = auth0.role === 'super';

      if (op === 'find.one') {
        /* 粘一条商品链接来解析（抓不到列表的站用这个兜底） */
        const one = String(b.url || '').trim().slice(0, 1200);
        if (!/^https?:\/\//i.test(one)) return json({ ok: false, msg: '请填写完整网址' }, 400);
        const pg = await fetchPage(one, 15000);
        if (!pg.ok) return json({ ok: false, msg: '无法访问该链接（HTTP ' + pg.status + '）' }, 400);
        let title = plainText((pg.text.match(/<title[^>]*>([\s\S]{0,300}?)<\/title>/i) || [])[1] || '');
        /* 有些站 title 是【加载中】或站点名，退一步用正文里像商品的标题 */
        if (!title || title.length < 5 || /^(加载中|首页|商城|号卡|登录)$/.test(title)) {
          const cand = parseGoodsList(pg.text, one);
          if (cand.length) title = cand[0].title;
        }
        const imgs = parseDetail(pg.text, one);
        const desc = plainText((pg.text.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,300})["']/i) || [])[1] || '');
        if (!imgs.length && !title) {
          return json({ ok: false, shell: pg.text.length < 3000, msg: pg.text.length < 3000
            ? '这条链接的页面是个空壳（前端渲染的站，服务器拿不到内容）。改用【粘整页内容】那条路。'
            : '这条链接能打开，但页面里找不到商品图，可能是别的东西在挡（登录/验证）。' }, 200);
        }
        /* v501：顺便把这件资源的下单链接找出来（详情页里像【立即下单/立即领取】的链接）
           v546p（实测京东）：原正则只管关键词，结果把 360buyimg 的图片地址当成【下单链接】了——
           老板点进去是一张图。这里排掉图片/静态资源/图床域名，找不到就退回原链接。 */
        const isAssetUrl = function (u) {
          if (/\.(png|jpe?g|webp|gif|svg|ico|css|js|woff2?)(\?|#|$)/i.test(u)) return true;
          /* v546q（实测京东）：360buyimg / alicdn / qpic 这类图床域名不带路径，
             上一条规则认不出来，结果【下单链接】存成了图床根地址。这里按域名关键词再排一次。 */
          return /\/\/([\w-]+\.)*(360buyimg|alicdn|bdimg|qpic|hdslb|xiaohongshu|byteimg|sinaimg|zhimg|doubanio)\b/i.test(u)
            || /\/\/(img|image|img\d|pic|pics|static|cdn|oss|res)[\w.-]*\./i.test(u);
        };
        /* v587 用户 11-08（第 11 条：【下单链接都不对啊】）真根因：
           原来只要 href 里出现 buy|order|goods|pid 就算候选，然后**取第一个**，找不到就退回商品页原链接。
           于是【商品详情页】被当成【下单页】存了下来——用户点进去看到的不是下单。
           现在按【像不像下单页】打分排序，分数最高者胜：
             带 /order/ 路径  +10（下单页的典型路径）
             带 uid= 参数     +6（分销/下单页几乎必带 uid）
             带 pid= 参数     +6（商品 id，下单页必带）
             buy|pay 关键词   +4
           全部为 0 分（没有一个是下单特征）时才退回原链接，并在字段上留痕，便于排查。 */
        const buyCand = (pg.text.match(/href=["']([^"']*(?:buy|order|goods|goodsId=|pid=|uid=)[^"']*)["']/gi) || [])
          .map(function (x) { return absUrl(x.replace(/^href=["']|["']$/gi, ''), one); })
          .filter(function (u) { return u && !isAssetUrl(u); })
          .map(function (u) {
            var sc = 0;
            if (/\/order(\/|\?|$)/i.test(u)) sc += 10;
            if (/[?&]uid=/i.test(u)) sc += 6;
            if (/[?&]pid=/i.test(u)) sc += 6;
            if (/buy|pay|cart/i.test(u)) sc += 4;
            return { u: u, sc: sc };
          })
          .sort(function (a2, b2) { return b2.sc - a2.sc; });
        let buyHref = (buyCand[0] && buyCand[0].sc > 0) ? buyCand[0].u : one;
        /* v587 用户 11-08（第 4 条：【我要的是下单链接，不是商品详情链接；下单那个链接也会有商品信息】）：
           有些平台的下单页是 JS 拼的，HTML 里抓不到（实测夏沐号卡页面 20 个 href 里一个 order 都没有）。
           它们的下单链接有固定形状，按域名内置规则直接拼：
             kk.sviphk.cn/order/index?uid={k}&pid={pid}
               {k}   = 原链接里的 k 参数（= 分销 uid）
               {pid} = 商品页上的 pid（在 onclick="openPopup('good?pid=1954')" 里）
           参数全部取自原链接和原页面，原链接一个字都不改。 */
        const BUY_PATTERNS = {
          'kk.sviphk.cn': 'https://kk.sviphk.cn/order/index?uid={k}&pid={pid}'
        };
        try {
          const _host = new URL(one).hostname.toLowerCase();
          const _rule = BUY_PATTERNS[_host];
          if (_rule) {
            const _uu = new URL(one);
            const _kk = _uu.searchParams.get('k') || _uu.searchParams.get('uid') || '';
            const _pm = pg.text.match(/[?&]pid=(\d+)/i) || pg.text.match(/pid["']?\s*[:=]\s*["']?(\d+)/i);
            const _pp = _pm ? _pm[1] : '';
            if (_kk && _pp) {
              buyHref = _rule.replace(/\{k\}/g, _kk).replace(/\{pid\}/g, _pp);
            }
          }
        } catch (eRule) {}
        /* v597（老板 11-10 第 7 条【平台5的采集链接也是错的】）：号卡图文站（/article/good?pid=&k=）
           的下单页固定是 {origin}/order/index?uid={k}&pid={pid}。原来只给 kk.sviphk.cn 写死了一个域名，
           换一家（如 55555.wang）就把【商品详情页】当订单页存，点进去根本不是下单。
           现在改成通用规则：只要链接里同时有 k/uid 与 pid，就按这个形状拼；已经指向 /order/ 的不动。 */
        try {
          const _au = new URL(one);
          if (!/\/order(\/|\?|$)/i.test(buyHref)) {
            const _k2 = _au.searchParams.get('k') || _au.searchParams.get('uid') || '';
            let _pid2 = _au.searchParams.get('pid') || '';
            if (!_pid2) { const m2 = pg.text.match(/[?&]pid=(\d+)/i); if (m2) _pid2 = m2[1]; }
            if (_k2 && _pid2) buyHref = _au.origin + '/order/index?uid=' + encodeURIComponent(_k2) + '&pid=' + encodeURIComponent(_pid2);
          }
        } catch (eArt) {}
        /* v587（第 11 条）：平台配了下单链接模板时，按模板拼——比"猜 href"可靠得多。
           参数只从【原链接】和【原页面】里取，原链接 itself 一个字符都不改。 */
        try {
          const _pf = await env.DB.prepare('SELECT buy_pattern FROM external_platforms WHERE domain=? OR mall_url LIKE ?')
            .bind(new URL(one).hostname, '%' + new URL(one).hostname + '%').first();
          const _tpl = (_pf && String(_pf.buy_pattern || '').trim()) || '';
          if (_tpl) {
            const _u = new URL(one);
            const _k = _u.searchParams.get('k') || _u.searchParams.get('uid') || '';
            const _pidM = pg.text.match(/[?&]pid=(\d+)/i) || pg.text.match(/["']pid["']\s*[:=]\s*["']?(\d+)/i);
            const _pid = _pidM ? _pidM[1] : '';
            let _built = _tpl.replace(/\{k\}/g, _k).replace(/\{pid\}/g, _pid).replace(/\{url\}/g, one);
            if (_k || _pid) buyHref = _built;   /* 模板里用到的参数至少要有一个有着落才采用 */
          }
        } catch (eTpl) {}
        /* v546p：京东/淘宝这类站，服务端拿到的常常是【登录墙 / 站点首页】而不是商品本身——
           标题是站点名、一张商品图都没有。这种别报成功，说清楚，让老板换【粘贴】。 */
        const weak = (!imgs.length) && (!desc || desc.length < 40);
        /* v547（实测拼多多/闲鱼/微博/1688）：抓到的是【验证页 / 站点首页 / 已下架页】，
           标题长这样：Sina Visitor System、闲鱼 - 闲不住？上闲鱼、阿里巴巴-1688商品无法查看或已下架、
           拼多多。这些还被判成成功，入库就是垃圾。现在一律判失败并说清楚。 */
        /* v561（36 个平台横评实测）：两类"假成功"必须拦下——
           ① 链接本身就是站点首页（京东首页 / Shopify 官网 / 有赞官网），采到的标题是站点名、没有商品；
           ② 标题是【站点名 + 副标题】的落地页（京东全球版-、博客园-开发者的网上家园、rednote-）。
           判首页用 URL 路径最稳（根路径一定是首页）；判落地页用"站点名开头 + 分隔符"。 */
        const SITE_RE = '拼多多|闲鱼|淘宝网?|淘寶|天猫|天貓|京东|微博|小红书|rednote|抖音|快手|阿里巴巴|1688|唯品会|苏宁|当当|shopify|博客园|花瓣|站酷|游民星空|小鹅通|有赞|豆瓣|知乎';
        let _path = '/';
        try { _path = new URL(one).pathname || '/'; } catch (e0) {}
        const isSiteRoot = (_path === '/' || _path === '' || /^\/(index|home)\.(html?|php|aspx?)$/i.test(_path));
        if (isSiteRoot) {
          return json({ ok: false, home: true, msg: '请进入商品详情页后再复制链接' }, 200);
        }
        const junkTitle = /(Sina Visitor System|访客系统|安全验证|滑动验证|人机验证|访问验证|验证码|无法查看|已下架|商品不存在|宝贝不存在|页面不存在|创作你的创作)/i.test(title)
          || new RegExp('^(' + SITE_RE + ')\s*(?:[-－|｜:：,，]|\s|$)', 'i').test(String(title).trim());
        if (junkTitle) {
          return json({ ok: false, junk: true, msg: '未抓取到内容，请粘贴完整页面' }, 200);
        }
        if (!imgs.length && (!desc || desc.length < 40)) {
          return json({ ok: false, weak: true, msg: '仅抓取到标题，请粘贴完整页面' }, 200);
        }
        return json({ ok: true, title: title.slice(0, 90), cover: imgs[0] || '', media: imgs, desc: desc.slice(0, 1000), buy_url: buyHref, weak: weak });
      }

      const pid = Number(b.platform_id || 0) || 0;
      const p = await env.DB.prepare('SELECT * FROM external_platforms WHERE id=?').bind(pid).first();
      if (!p) return json({ ok: false, msg: '请先选择平台' }, 400);
      const mall = String(b.url || p.mall_url || '').trim();
      if (!mall) return json({ ok: false, msg: '该平台尚未填写【商城地址】' }, 400);
      if (!/^https?:\/\//i.test(mall)) return json({ ok: false, msg: '请填写完整的商城网址' }, 400);

      let pg;
      try { pg = await fetchPage(mall, 15000); }
      catch (e) { return json({ ok: false, msg: '抓取超时，请稍后再试' }, 200); }
      if (!pg.ok) {
        return json({ ok: false, msg: pg.status >= 500
          ? '源站拒绝了服务器抓取（HTTP ' + pg.status + '）——这类站常按机房 IP 拦，只能开浏览器点【打开平台】看，或用【粘贴】'
          : (pg.status === 0 ? '连不上这个商城（超时或被直接断开）——换【打开平台】用浏览器看，或用【粘贴】' : '打不开这个商城（HTTP ' + pg.status + '）') }, 200);
      }

      /* v501：先走商站接口（uni-app 那类站 HTML 里永远是 0 条），不行再解析 HTML，最后同域探测 */
      let list = [];
      let via = 'html';
      let apiTotal = 0;   /* v79c：接口/页面声明的总数（用于盘点时判断「是否只抓了第一页」） */
      const apiHit = await tryHaokaWeb(mall);
      if (apiHit && apiHit.items.length) {
        list = apiHit.items; via = 'api';
        apiTotal = Number(apiHit.total || 0) || 0;
      }
      if (!list.length) { list = parseGoodsList(pg.text, mall); }

      /* v546u（实测 47 个真实号卡平台）：这个行业几乎都是同一套模板站——
         首页 /index?k=xxx 只出 1~4 条甚至 0 条，真正的商品列表在 /article/goods 上。
         实测 ek.haokaya.com 首页 1 条、同站 /article/goods 19 条；
         ka.hkw10000.cn 首页 4 条、列表页 18 条。
         原来只在【一条都没抓到】时才探同域，抓到 1~4 条的站就被判成【能用】，其实是残的。
         现在少于 5 条就探一遍，探到更多就用探到的。 */
      let fixedAddr = '';
      if (list.length < 5) {
        try {
          const u0 = new URL(mall);
          const cands = ['/article/goods', '/article/goods/', '/goods', '/shop', '/goodslist', '/product', '/list'];
          /* v546y（实测）：老板粘的是【我店铺】的地址 /index?k=店铺码，探测真列表页时
             原来拼成 origin + /article/goods，把 k= 店铺码丢了——采回来的商品全成了平台默认店的，
             佣金算别人。这里把原链接的 query 一起带过去。 */
          for (const c of cands) {
            if (u0.pathname === c) continue;
            const cand = u0.origin + c + (u0.search || '');
            let pg2;
            try { pg2 = await fetchPage(cand, 8000, { retry: false }); } catch (e) { continue; }
            if (!pg2.ok) continue;
            const api2 = await tryHaokaWeb(cand);
            if (api2 && api2.items.length > list.length) { list = api2.items; via = 'api'; apiTotal = Number(api2.total || 0) || 0; fixedAddr = cand; break; }
            const l2 = parseGoodsList(pg2.text, cand);
            if (l2.length > list.length && l2.length >= 3) { list = l2; apiTotal = 0; fixedAddr = cand; break; }
          }
        } catch (e) {}
      }

      /* v501：HTML 路子只有列表信息，详情图/下单链接/描述都在详情页里。
         老板要【上架后别再手填】，所以这里趁采集就把详情补齐——只补前 12 条（控制请求数，
         Workers 单次请求有子请求上限），剩下的点【上架】时再按需抓。 */
      if (via !== 'api') {
        /* v546m：原来只补前 12 条，19 条的站会有 7 条没详情／没简介／点不进去。
           Cloudflare 单次请求子请求上限 50，补 20 条 + 列表 1 条仍在安全线内。 */
        const need = list.filter(function (x) { return x.link && !x.detail; }).slice(0, 20);
        for (let i = 0; i < need.length; i += 4) {
          const batch = need.slice(i, i + 4);
          await Promise.all(batch.map(async function (g) {
            try {
              const dp = await fetchPage(g.link, 6000, { retry: false });
              if (!dp.ok) return;
              const imgs = parseDetail(dp.text, g.link).filter(function (u) { return u !== g.cover; }).slice(0, 20);
              g.detail = imgs;
              const d = plainText((dp.text.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,300})["']/i) || [])[1] || '') ||
                plainText((dp.text.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{0,300})["']/i) || [])[1] || '');
              if (!g.desc && d) g.desc = d;
              /* v546m：号卡站详情页多半没有 meta description，老板要【信息全一点】——
                 退一步取正文纯文本（先剥脚本/样式，避免把代码当简介）。 */
              if (!g.desc) {
                const bodyTxt = plainText(dp.text
                  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
                  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                  .replace(/<head[\s\S]*?<\/head>/gi, ' '));
                /* v546m：直接截正文，抓到的常是站点名/导航（实测【五湖通信号卡系统|】）。
                   改成按句切开，只留像套餐说明的句子（含流量/套餐/通话/元/G/月租这类词）。 */
                const cand = String(bodyTxt || '').split(/[。|｜\n\r,，、；;]+/)
                  .map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
                  .filter(function (s) { return s.length >= 6 && s.length <= 300; })
                  .filter(function (s) { return /(流量|套餐|通话|月租|首月|元|G\b|国内|分钟|发货|激活|归属)/.test(s); });
                /* v547（老板：能采的都采）：原来只留 4 句共 200 字，号卡详情页里的
                   【套餐归属 / 配送方式 / 开卡方式 / 首充渠道 / 年龄限制 / 套餐合约 / 禁发区域 / 结算规则】
                   基本都被截掉。现在留 8 句、每句 120 字、总 900 字。 */
                if (cand.length) g.desc = cand.slice(0, 8).map(function (s) { return s.slice(0, 120); }).join('；').slice(0, 900);
                /* v547（老板：能采的都采）：详情页里的价格和正文原来全丢了。
                   这里把【XX元】抓成价格、正文全文塞进 extra，上架时能直接用。 */
                try {
                  const ex = {};
                  const priceM = /(?:月租|套餐|售价)?\s*(\d{1,4}(?:\.\d{1,2})?)\s*元/.exec(String(g.title || '') + ' ' + String(bodyTxt || ''));
                  if (priceM) ex.price = Number(priceM[1]);
                  const fullTxt = plainText(dp.text.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
                  if (fullTxt) ex.raw = fullTxt.slice(0, 3000);
                  if (Object.keys(ex).length) g.extra = JSON.stringify(ex);
                } catch (eEx) {}
              }
              if (!g.buy) g.buy = g.link;
            } catch (e) {}
          }));
        }
      }
      /* v546u：同域探测已提前到解析完之后（少于 5 条就试），这里只留失败判定。 */
      if (!list.length) {
        const shell = pg.text.length < 4000 || /<!-- 商品将通过JS动态加载|id="productList"\s*>\s*</i.test(pg.text);
        return json({
          ok: false, zero: true, shell: shell,
          bytes: pg.text.length,
          msg: shell
            ? '这个地址是首页壳（资源要靠浏览器里的 JS 才加载出来，服务端抓不到），同域的常见列表页也没探到。两个办法：①请前往源站找到真正的资源列表页，替换地址后重新采集 ②用【粘贴】一条条加'
            : '页面能打开（' + pg.text.length + ' 字节），但这种排版我没见过，解析不出。用【粘贴】兜底，或把商城地址发我，我针对它调规则。',
          tip: !haokaCodes(mall).length
            ? '这个地址不带渠道码（店铺首页）：把它换成分享出来的 /s/xxxx 那种链接再采，接口即可返回数据'
            : (shell ? '首页壳 → 换列表页地址或用粘贴' : '排版没见过 → 用粘贴兜底')
        }, 200);
      }
      /* v546w（老板：采到的商品必须是我店铺的，不是平台公共商品）：
         这些模板站的商品详情链接本身不带店铺标识——列表页带 k=xxx（我的店），
         详情页却是 article/good?pid=5873，客户点【去下单】就落到平台默认店，佣金算别人的。
         这里把来源店铺的专属参数（k / shop_id / mall_id / agent_id / promoCode / userCode）
         原样补到每条商品链接上，商品链接自己已经带的不重复加。 */
      try {
        const ownKeys = ['k', 'shop_id', 'mall_id', 'agent_id', 'promoCode', 'userCode'];
        /* v546y：店铺参数优先从老板粘的原始链接里读（mall），探测后的地址可能只剩列表路径。 */
        const grab = function (u) {
          try { const o = new URL(u); const r = {}; ownKeys.forEach(function (k) { const v = o.searchParams.get(k); if (v) r[k] = v; }); return r; } catch (e) { return {}; }
        };
        const ownMap = Object.assign({}, grab(fixedAddr || ''), grab(mall || ''));
        const ownPairs = ownKeys.filter(function (k) { return ownMap[k]; })
          .map(function (k) { return k + '=' + encodeURIComponent(ownMap[k]); });
        if (ownPairs.length) {
          list.forEach(function (g) {
            if (!g.link) return;
            try {
              const gu = new URL(g.link);
              const miss = ownPairs.filter(function (p) { return !gu.searchParams.has(p.split('=')[0]); });
              const q = (g.link.indexOf('?') >= 0 ? '&' : '?') + miss.join('&');
              if (miss.length) g.link = g.link + q;
              /* v547：客户点【去下单】用的是 buy_url，原来它没跟着补码——必须一起带。 */
              if (g.buy && !/[?&](k|promocode|shop_id|mall_id|agent_id|usercode)=/i.test(g.buy)) {
                g.buy = g.buy + ((g.buy.indexOf('?') >= 0 ? '&' : '?') + miss.join('&'));
              }
            } catch (eL) {}
          });
        }
      } catch (eOwn) {}
      let _ownN = 0;
      try { _ownN = (function () { const u = new URL(fixedAddr || mall); return ['k','shop_id','mall_id','agent_id','promoCode','userCode'].filter(function (k) { return u.searchParams.get(k); }).length; })(); } catch (e) {}
      const _ownList = list.filter(function (g) { return /[?&](k|promoCode|shop_id|mall_id|agent_id)=/i.test(g.link || ''); }).length;

      /* ===== v79c 入库 + 盘点：与后台自动采集共用一套（ingestGoodsList） =====
         旧实现三处硬伤（详见 ingestGoodsList 注释）：只按标题认人（改个标题 → 新增一条 + 旧条判下架）、
         新插入的行没写 last_seen_at（同一次盘点立刻把新行算成 missing=1）、missing>=1 就自动隐藏
         （一次偶然没采到/只抓了一页就藏）。现在统一走 ingestGoodsList。 */
      const _ing = await ingestGoodsList(env, { id: pid, name: p.name, auto_hide: p.auto_hide }, list, {
        username: auth0.username, via: via, html: pg.text, declaredTotal: via === 'api' ? apiTotal : 0,
        cap: 120, source: 'collect'
      });
      const added = _ing.added;
      const dup = _ing.dup;
      const cap = Math.min(list.length, 120); /* 返回值沿用：saved = 本次最多入库条数 */
      /* v495/v501：探到真列表页就写回平台档案——下次不用重探，平台上显示的也是能抓的那个地址 */
      if (fixedAddr) {
        try { await env.DB.prepare('UPDATE external_platforms SET mall_url=? WHERE id=?').bind(fixedAddr, pid).run(); } catch (e) {}
      }
      const _syncErr = _ing.sync_errors || [];
      if (_syncErr.length) {
        /* 留痕：以前这些错误一声不响，线上只能靠「老板说前台看不到」倒查 */
        try { await audit(env, request, '采集后自动上下架未全部成功', '#' + pid + ' ' + _syncErr.slice(0, 5).join(' | ').slice(0, 200)); } catch (eAS) {}
      }

      return json({
        ok: true, found: list.length, added, dup, saved: cap, bytes: pg.text.length,
        missing_marked: _ing.missing_marked, auto_hidden: _ing.auto_hidden, partial: _ing.partial,
        partial_reason: _ing.partial_reason || '', restored: _ing.restored,
        pool_cleaned: _ing.cleaned || 0,
        alive: _ing.alive, matched: _ing.matched,
        /* v781：同步失败如实上报。**刻意不用 ok:false**——采集本身是成功的（商品已入库），
           回 ok:false 会让老板以为一条都没采到、反复重采；而同步是派生状态，下次采集会重算重试。
           这里给 warn 是为了让这条错误在界面上有地方露出来（前端读 d.warn 就显示提示）。 */
        sync_failed: _syncErr.length,
        sync_errors: _syncErr.slice(0, 5),
        warn: _syncErr.length
          ? ('已采集 ' + added + ' 条，但有 ' + _syncErr.length + ' 处自动上下架没同步成功（两表已整体回滚，不会出现一边上架一边看不到）；下次采集会自动重试')
          : '',
        via: via, fixed_addr: fixedAddr, own_params: _ownN, own_links: _ownList,
        samples: list.slice(0, 5).map(function (x) { return x.title; })
      });
    }

    /* v7.10（问题13 / 规范 OPT-05）：goods.list 查询统一走 goodsListQuery（与 GET 读路径同一份实现）；
       POST 保留只为兼容历史调用，新的只读入口用 GET /api/admin/external?op=goods.list */
    if (op === 'goods.list') {
      const authG = await requirePerm(env, request, 'external.view');
      if (authG instanceof Response) return authG;
      return await goodsListQuery(env, authG, b);
    }

    /* 粘一条 / 手动加一条进池（find.one 抓到的东西落库） */
    if (op === 'goods.add') {
      const authA = await requirePerm(env, request, 'external.add');
      if (authA instanceof Response) return authA;
      const title = String(b.title || '').trim().slice(0, 90);
      if (!title) return json({ ok: false, msg: '标题不能为空' }, 400);
      const pid = Number(b.platform_id || 0) || 0;
      let pfName = '';
      if (pid) {
        const pf = await env.DB.prepare('SELECT name FROM external_platforms WHERE id=?').bind(pid).first();
        pfName = (pf && pf.name) || '';
      }
      const cover = String(b.cover || '').trim().slice(0, 800);
      const srcUrl = String(b.src_url || '').trim().slice(0, 1200);
      const media = Array.isArray(b.media) ? b.media.slice(0, 30).map(function (u) { return String(u).slice(0, 800); }) : [];
      const detailHtml = String(b.detail_html || '').slice(0, 60000)
        || media.map(function (u) { return '<p><img src="' + u + '"></p>'; }).join('');
      const reqId2 = String(b.reqId || '').slice(0, 60);
      if (reqId2) {
        const dup0 = await env.DB.prepare('SELECT id FROM external_goods WHERE req_id=?').bind(reqId2).first();
        if (dup0) return json({ ok: true, id: dup0.id, dup: true });
      }
      /* v546q（实测）：不选平台时 pid=0，原来直接跳过去重判断，
         同一条链接反复【粘贴→保存】就会在池子里堆成好几条。没平台就按 标题+来源链接 去重。 */
      const dup1 = pid
        ? await env.DB.prepare('SELECT id FROM external_goods WHERE platform_id=? AND title=?').bind(pid, title).first()
        : await env.DB.prepare('SELECT id FROM external_goods WHERE title=? AND src_url=?').bind(title, srcUrl).first();
      if (dup1) return json({ ok: true, id: dup1.id, dup: true, msg: '该商品已存在于商品池' });
      const descrAdd = String(b.descr || '').slice(0, 1200);
      const buyAdd = String(b.buy_url || '').slice(0, 1200);
      try {
        const r = await env.DB.prepare('INSERT INTO external_goods (platform_id, platform, src_url, title, cover, descr, buy_url, detail_html, detail_media, created_by, req_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .bind(pid, pfName, srcUrl, title, cover, descrAdd, buyAdd || srcUrl, detailHtml, JSON.stringify(media), auth0.username, reqId2).run();
        return json({ ok: true, id: (r.meta && r.meta.last_row_id) || 0 });
      } catch (eAdd) {
        return json({ ok: false, msg: '保存失败：' + (eAdd && eAdd.message || '') }, 500);
      }
    }

    /* 改池里的东西（标题 / 封面 / 详情图） */
    if (op === 'goods.update') {
      const authUp = await requirePerm(env, request, 'external.edit');
      if (authUp instanceof Response) return authUp;
      const id = Number(b.id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      const sets = [], binds = [];
      if (b.title != null) { sets.push('title=?'); binds.push(String(b.title).trim().slice(0, 90)); }
      if (b.cover != null) { sets.push('cover=?'); binds.push(String(b.cover).trim().slice(0, 800)); }
      if (b.src_url != null) { sets.push('src_url=?'); binds.push(String(b.src_url).trim().slice(0, 1200)); }
      if (b.detail_html != null) { sets.push('detail_html=?'); binds.push(String(b.detail_html).slice(0, 60000)); }
      if (b.descr != null) { sets.push('descr=?'); binds.push(String(b.descr).slice(0, 1200)); }
      if (b.buy_url != null) { sets.push('buy_url=?'); binds.push(String(b.buy_url).slice(0, 1200)); }
      if (Array.isArray(b.media)) {
        sets.push('detail_media=?');
        binds.push(JSON.stringify(b.media.slice(0, 30).map(function (u) { return String(u).slice(0, 800); })));
      }
      if (!sets.length) return json({ ok: false, msg: '未提供需修改的字段' }, 400);
      binds.push(id);
      await env.DB.prepare('UPDATE external_goods SET ' + sets.join(', ') + ' WHERE id=?').bind(...binds).run();
      return json({ ok: true });
    }

    /* 批量导入（从别家后台导出的商品列表 / 粘贴多行） */
    if (op === 'goods.import') {
      const authIm = await requirePerm(env, request, 'external.add');
      if (authIm instanceof Response) return authIm;
      const pid = Number(b.platform_id || 0) || 0;
      let pfName = String(b.platform || '').slice(0, 40);
      if (pid) {
        const pf = await env.DB.prepare('SELECT name FROM external_platforms WHERE id=?').bind(pid).first();
        pfName = (pf && pf.name) || pfName;
      }
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 500) : [];
      if (!rows.length) return json({ ok: false, msg: '没有可导入的行' }, 400);
      let added = 0, dup = 0, bad = 0;
      for (const r0 of rows) {
        const title = String((r0 && r0.title) || '').trim().slice(0, 90);
        if (!title) { bad++; continue; }
        const cover = String((r0 && r0.cover) || '').trim().slice(0, 800);
        const srcUrl = String((r0 && r0.src_url) || '').trim().slice(0, 1200);
        try {
          const hit = pid
            ? await env.DB.prepare('SELECT * FROM external_goods WHERE platform_id=? AND title=?').bind(pid, title).first()
            : await env.DB.prepare("SELECT * FROM external_goods WHERE title=? AND platform='' ").bind(title).first();
          if (hit) {
            dup++;
            /* v482：重复导入时不要直接跳过——之前可能是没带封面/链接导进去的，
               这次带了就补上（原来【已存在就跳过】，导致重新导入也补不全，实测踩到）。 */
            try {
              const nCover = (cover && !hit.cover) ? cover : hit.cover;
              const nUrl = (srcUrl && !hit.src_url) ? srcUrl : hit.src_url;
              const nPid = (!hit.platform_id && pid) ? pid : hit.platform_id;
              if (nCover !== hit.cover || nUrl !== hit.src_url || nPid !== hit.platform_id) {
                await env.DB.prepare('UPDATE external_goods SET cover=?, src_url=?, platform_id=?, platform=CASE WHEN platform=\'\' THEN ? ELSE platform END WHERE id=?')
                  .bind(nCover, nUrl, nPid, pfName, hit.id).run();
              }
            } catch (eU) {}
            continue;
          }
          await env.DB.prepare('INSERT INTO external_goods (platform_id, platform, src_url, title, cover, created_by) VALUES (?,?,?,?,?,?)')
            .bind(pid, pfName, srcUrl, title, cover, auth0.username).run();
          added++;
        } catch (e) { bad++; }
      }
      return json({ ok: true, added, dup, bad, total: rows.length });
    }

    if (op === 'goods.del') {
      const authD = await requirePerm(env, request, 'external.del');
      if (authD instanceof Response) return authD;
      const id = Number(b.id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      /* v7.12（B-13）：看 changes —— 删不存在的 id 不再回 200 假成功，按 404 明确告知 */
      const _dr = await env.DB.prepare('DELETE FROM external_goods WHERE id=?').bind(id).run();
      const _dchg = Number((_dr && _dr.meta && _dr.meta.changes) || 0);
      if (!_dchg) return json({ ok: false, msg: '记录不存在或已删除' }, 404);
      try { await audit(env, request, '删除采集资源', '#' + id); } catch (eA4) {}
      return json({ ok: true, deleted: _dchg });
    }

    if (op === 'goods.clear') {
      /* 一次清空某平台采集来的商品（逐条删太慢，实测 240 条要跑几分钟） */
      const authCl = await requirePerm(env, request, 'external.del');
      if (authCl instanceof Response) return authCl;
      /* all=true 清空整个商品池；platform_id=0 清【未归平台】的那批 */
      if (b.all) {
        const r0 = await env.DB.prepare('DELETE FROM external_goods').run();
        return json({ ok: true, deleted: (r0.meta && r0.meta.changes) || 0 });
      }
      const pid = Number(b.platform_id || 0) || 0;
      const r = await env.DB.prepare('DELETE FROM external_goods WHERE platform_id=?').bind(pid).run();
      return json({ ok: true, deleted: (r.meta && r.meta.changes) || 0 });
    }

    if (op === 'goods.use') {
      const authU = await requirePerm(env, request, 'external.edit');
      if (authU instanceof Response) return authU;
      const id = Number(b.id || 0) || 0;
      const pitemId = Number(b.product_id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      await env.DB.prepare("UPDATE external_goods SET status='used', used_product_id=? WHERE id=?").bind(pitemId, id).run();
      return json({ ok: true });
    }

    /* 点【打开】= 我看过了：只刷新巡检时间，不改状态（判断要真看到页面内容才做） */
    if (op === 'link.touch') {
      const id = Number(b.id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      await env.DB.prepare("UPDATE external_links SET last_checked = datetime('now') WHERE id=? AND deleted_at IS NULL").bind(id).run();
      return json({ ok: true });
    }

    /* 状态判定（v79c 证据分级）：
       入参可以用 b.text/b.html（页面原文）或 b.result/b.status（抓取层结果：timeout/network/403/5xx…）。
       v7.10（CAP-01）：都【未传】时由服务器抓这条 url（fetchPage，与采集同一套）再走同一套 judgeLinkPage 判定，
       浏览器抓不了外站（CORS/登录墙），后台 UI 只需传 { op:'link.check', id }。
       规则见 judgeLinkPage / linkFailKind：抓取失败/被拦/验证页/空响应只累计 check_fails、保留原状态；
       只有标题或商品状态区明确写「已售出/已下架/已删除」才判对应状态；正文里出现的下架词不改状态。 */
    if (op === 'link.check') {
      const id = Number(b.id || 0) || 0;
      if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
      const when = bjNow().slice(0, 16); /* v7.8：`bjNow()` 是 'YYYY-MM-DD HH:MM:SS'，截 16 位与原写法逐字节相同 */
      const row = await env.DB.prepare('SELECT * FROM external_links WHERE id=? AND deleted_at IS NULL').bind(id).first();
      if (!row) return json({ ok: false, msg: '该链接已失效' }, 404);
      const cur = String(row.status || 'onsale');
      const prevFails = Number(row.check_fails || 0) || 0;

      /* 客户端是否提供了抓取证据（text/html 页面原文，或 result/fail/status 抓取层结果） */
      const clientProvided = !!(b && (b.text != null || b.html != null || b.result != null || b.fail != null || b.status != null));
      let failKind = '';
      let pageText = '';
      if (clientProvided) {
        failKind = linkFailKind(b);
        pageText = String(b.text || b.html || '').slice(0, 20000);
      } else {
        /* v7.10（CAP-01）：服务端抓页 —— 超时/403/5xx/空响应 → uncertain 保留原状态；
           HTTP 404/410 累计 check_fails，连续 2 次才判 broken（与客户端口径完全一致）。 */
        let pg = null;
        try { pg = await fetchPage(String(row.url || ''), 15000); }
        catch (eF) { pg = { ok: false, status: 0, text: '', aborted: true }; }
        if (!pg || !pg.ok) {
          if (!pg || pg.aborted || !pg.status) failKind = 'timeout';
          else failKind = linkFailKind({ status: pg.status });
          if (!failKind) failKind = 'network';
        } else {
          pageText = String(pg.text || '').slice(0, 20000);
          if (!pageText.trim()) failKind = 'empty';
        }
      }

      let status = cur, fails = 0, hit = '', label = '', verdict = '', reason = '', uncertain = false;
      if (failKind) {
        uncertain = true;
        fails = prevFails + 1;
        verdict = 'uncertain';
        reason = (LINK_FAIL_LABEL[failKind] || '抓取失败') + ' → 不确定，保留原状态（连续第 ' + fails + ' 次）';
        if (LINK_NOTFOUND[failKind] && fails >= LINK_CHECK.NOTFOUND_CONFIRM) {
          verdict = 'notfound_confirmed';
          status = 'broken';
          reason = (LINK_FAIL_LABEL[failKind] || 'HTTP 404') + ' 连续 ' + fails + ' 次 → 判定链接失效';
        }
      } else {
        const j = judgeLinkPage(pageText);
        verdict = j.verdict; hit = j.hit; label = j.label; reason = j.reason;
        if (j.fail) {
          uncertain = true;
          fails = prevFails + 1;
          verdict = 'uncertain';
          reason = j.reason + '（连续第 ' + fails + ' 次）';
        } else if (j.verdict === 'gone') {
          status = j.status; fails = 0;
        } else if (j.verdict === 'onsale') {
          status = 'onsale'; fails = 0;
        } else if (j.verdict === 'needlogin') {
          /* 需登录/验证：只在「没结论/在售/待核对」时记 check，不把已判定的已售出/已下架/失效降级 */
          status = (cur === '' || cur === 'onsale' || cur === 'check') ? 'check' : cur;
          fails = 0;
        } else {
          /* weak_gone / weak_onsale / none：证据不足，不动状态；weak 也不计入抓取失败 */
          status = cur; fails = 0;
        }
      }

      let noteLine = when + ' 巡检：' + reason + (hit ? '（命中【' + hit + '】）' : '');
      if (status !== cur) {
        noteLine += '；状态：' + (LINK_STATUS_LABEL[cur] || cur) + ' → ' + (LINK_STATUS_LABEL[status] || status);
      }
      const newNote = ((row.note || '') + '\n' + noteLine).trim().slice(-4000);
      /* 下次建议重试：失败按 10/20/40… 分钟退避（上限 240），成功一次 12 小时后再看 */
      const backoff = fails > 0
        ? Math.min(LINK_CHECK.MAX_BACKOFF_MIN, LINK_CHECK.BASE_BACKOFF_MIN * Math.pow(2, Math.min(fails - 1, 5)))
        : LINK_CHECK.OK_BACKOFF_MIN;
      await env.DB.prepare(
        "UPDATE external_links SET status=?, status_hit=?, last_reason=?, check_fails=?, next_check_at=datetime('now', ?), note=?, last_checked=datetime('now') WHERE id=?"
      ).bind(status, hit || (row.status_hit || ''), String(reason).slice(0, 200), fails, '+' + backoff + ' minutes', newNote, id).run();
      return json({
        ok: true, status: status, prev_status: cur, hit: hit, label: label, verdict: verdict,
        reason: reason, fails: fails, uncertain: uncertain, next_check_min: backoff, note: noteLine
      });
    }

    return json({ ok: false, msg: '未知操作：' + op }, 400);
  } catch (e) {
    return json({ ok: false, msg: '操作失败：' + (e && e.message || '未知错误') }, 500);
  }
}

/* ===== DELETE：等同于 link.del（软删） ===== */
export async function onRequestDelete(context) {
  const { env, request } = context;
  try {
    await ensureAdminUsers(env);
    await ensureExternal(env);
    const auth = await requirePerm(env, request, 'external.del');
    if (auth instanceof Response) return auth;
    const id = Number(new URL(request.url).searchParams.get('id') || 0) || 0;
    if (!id) return json({ ok: false, msg: '缺少 ID' }, 400);
    const old = await env.DB.prepare('SELECT id, created_by FROM external_links WHERE id=? AND deleted_at IS NULL').bind(id).first();
    /* v7.12（B-13）：DELETE 不存在/已删的 id → 404（与 products 一致） */
    if (!old) return json({ ok: false, msg: '记录不存在或已删除' }, 404);
    if (auth.role !== 'super' && String(old.created_by) !== String(auth.username)) return json({ ok: false, msg: '仅可删除本人登记的平台' }, 403);
    await env.DB.prepare("UPDATE external_links SET deleted_at = datetime('now') WHERE id=?").bind(id).run();
    return json({ ok: true });
  } catch (e) {
    /* v7.12（B-10）：500 不回显内部原始错误 */
    return json(failBody('删除外链台账', e, '删除失败，请稍后重试'), 500);
  }
}

/* ================= v470 采集（老板重新定义：从外站抓商品 → 商品池 → 他挑着上架） =================
   与上面的【台账】共存，但主入口改成：平台设置 → 外部商品采集 → 弹窗。
   只抓：标题 / 封面 / 详情长图。价格不抓（老板自己定价）。 */

export async function ensureCollect(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS external_goods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform_id INTEGER NOT NULL DEFAULT 0,
    platform TEXT NOT NULL DEFAULT '',
    src_url TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    detail_html TEXT NOT NULL DEFAULT '',
    detail_media TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'new',
    used_product_id INTEGER NOT NULL DEFAULT 0,
    collected_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_by TEXT NOT NULL DEFAULT '',
    req_id TEXT NOT NULL DEFAULT ''
  )`).run();
  try { await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_ext_goods_req ON external_goods(req_id) WHERE req_id <> ''").run(); } catch (e) {}
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ext_goods_pf ON external_goods(platform_id)').run(); } catch (e) {}
  /* 平台档案补两个字段（商城地址 / 后台地址），老的 domain/login_url 保留兼容 */
  try { await env.DB.prepare("ALTER TABLE external_platforms ADD COLUMN mall_url TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  /* v530：定时采集——每个平台可单独开关；last_auto_at 记录上次自动采的时间 */
  try { await env.DB.prepare('ALTER TABLE external_platforms ADD COLUMN auto_collect INTEGER NOT NULL DEFAULT 0').run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE external_platforms ADD COLUMN last_auto_at TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  /* v587 用户 11-08（第 9 条）：【以对方平台实时信息为主】
     · last_seen_at  最后一次在对方平台【还看得到】的时间——用来判断谁消失了
     · missing       连续采不到的轮次。1 次可能是网络抖动，连续 2 次才认定下架
     · auto_hidden   是否被系统自动隐藏（用于恢复时区分【人手动藏的】和【系统藏的】）
     · auto_hide     平台级开关：采到对方下架时，是否自动把我们也藏起来 */
  try { await env.DB.prepare("ALTER TABLE external_goods ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE external_goods ADD COLUMN missing INTEGER NOT NULL DEFAULT 0').run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE external_goods ADD COLUMN auto_hidden INTEGER NOT NULL DEFAULT 0').run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE external_platforms ADD COLUMN auto_hide INTEGER NOT NULL DEFAULT 1').run(); } catch (e) {}
  /* v587 用户 11-08（第 11 条）：下单链接模板。
     很多平台的下单页是 JS 动态拼的，服务端抓 HTML 抓不到那条链接（实测夏沐号卡：页面里只有
     onclick="openPopup('good?pid=1954')"，没有任何 order href）。
     但它们有规律：https://kk.sviphk.cn/order/index?uid={k}&pid={pid}
       {k}   = 你给我的那条链接里的 k 参数（= 分销 uid）
       {pid} = 页面里商品的 pid
     所以让平台自己配一条模板，采集时按模板拼——参数全部**取自原链接和原页面**，不改原链接一个字符。 */
  try { await env.DB.prepare("ALTER TABLE external_platforms ADD COLUMN buy_pattern TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  /* v501：老板要【描述】和【下单链接】——原来只有标题/封面/详情图，上架后还得自己补 */
  try { await env.DB.prepare("ALTER TABLE external_goods ADD COLUMN descr TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE external_goods ADD COLUMN buy_url TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  /* v512：接口给的其它有用字段（月租/流量/通话/归属/标签）存下来，上架填不进去的至少能看 */
  try { await env.DB.prepare("ALTER TABLE external_goods ADD COLUMN extra TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  /* v79c 采集匹配 & 多轮确认（老板：资源采集里下架/失效判错太多）：
     · src_key  商品链接归一化指纹（去 tracking 参数 / 尾斜杠 / # 路由参数排序）——
                源站改了标题也能凭链接认回同一条，不再「新增一条 + 旧条判下架」 */
  try { await env.DB.prepare("ALTER TABLE external_goods ADD COLUMN src_key TEXT NOT NULL DEFAULT ''").run(); } catch (e) {}
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ext_goods_srckey ON external_goods(platform_id, src_key)').run(); } catch (e) {}
}

/* ===== v79c 采集入库 + 盘点（手动采集与后台自动采集共用同一套） =====
   老板原话：「很多链接失效了 / 很多资源下架或失效，之前说过下架失效的处理方式，你都没处理好，
   主要的问题是你判断下架和失效都容易判断错」。

   旧实现（v587~v597）三处硬伤，逐条对应修法：
     ① 认人只靠 [platform_id + title] → 源站改个标题就变成「新增一条 + 旧条目再也没见过 → 判下架」。
        → 现在先按归一化链接（src_key）认人，再退回标题；凭链接命中时顺便把标题刷新成源站新标题，不新增。
     ② INSERT 没写 last_seen_at（默认 ''），同一次请求末尾的批量盘点立刻把它算成 missing=1 ——
        新采的资源一入库就挂着【源站已移除】，上架后还会被自动隐藏。
        → 新行插入时直接写 last_seen_at=datetime('now')；盘点改成「显式见到才清零，没见到才 +1」。
     ③ missing >= 1 就自动隐藏（ensureCollect 注释写的是「连续 2 次」，代码是 1 次）——
        一次偶然没采到、少抓一页、源站改版就会把在售资源藏掉。
        → 连续 MISSING_HIDE_THRESHOLD（=2）轮 missing 才隐藏；1 轮只记 missing=1 给后台看，不动前台。
     另外补完整性保护（不只看「60%」那一条）：本轮条数 < 上次在架一半、命中旧条目不足 6 成、
   或页面/接口声明总数大于本轮解析条数 → 本轮视为「没抓全」，不记缺失、不隐藏。
   所有判定可自愈：下次采到 → missing=0 / auto_hidden=0 / products.is_hidden=0。 */
export const MISSING_HIDE_THRESHOLD = 2;   /* 连续 2 轮没采到才自动隐藏 */
/* v7.10（问题13）：采集池不堆积 —— 未发布（used_product_id=0 且非 used）条目连续 3 轮没见到自动清理。
   missing=1 本轮未见到、missing=2 源站已移除（后台提示），到 3 才认定已下架很久、清出池子。
   已发布/已使用条目绝不删；partial（没抓全）轮次不清理。 */
export const MISSING_CLEANUP_THRESHOLD = 3;
const MISSING_CAP = 99;                     /* missing 上限，防无限累加 */
const TRACK_PARAM_RE = /^(?:utm_[a-z0-9_]*|gclid|fbclid|msclkid|spm|scm|from|share|share_from|source|ref|refer|referrer|_t|ts|timestamp|scene|clicktime|sdclkid|isappinstalled|_openid)$/i;

/* 商品链接归一化：协议、www、尾斜杠、tracking 参数都不算区别；参数排序（hash 路由里的 goodsId/promoCode 同理） */
export function normSrcUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    const normParams = function (pairs) {
      const arr = [];
      for (const kv of pairs) {
        const k = String(kv[0] || '').toLowerCase();
        if (!k || TRACK_PARAM_RE.test(k)) continue;
        arr.push(k + '=' + String(kv[1] == null ? '' : kv[1]));
      }
      arr.sort();
      return arr.join('&');
    };
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = (u.pathname || '/').replace(/\/+$/, '') || '/';
    const search = normParams(u.searchParams.entries());
    let hash = '';
    if (u.hash && u.hash.length > 1) {
      const h = u.hash.replace(/^#/, '');
      const qi = h.indexOf('?');
      const hp = (qi >= 0 ? h.slice(0, qi) : h).replace(/\/+$/, '').toLowerCase();
      const hq = qi >= 0 ? normParams(new URLSearchParams(h.slice(qi + 1)).entries()) : '';
      hash = '#' + hp + (hq ? '?' + hq : '');
    }
    return host + path + (search ? '?' + search : '') + hash;
  } catch (e) { return s.toLowerCase(); }
}

function normTitleKey(t) { return String(t || '').replace(/\s+/g, '').toLowerCase(); }

/* 页面/接口里声明的商品总数（用来识别「只抓到了第一页」）。
   认：共 N 条 / 共 N 篇 / 共 N 页（>1 页时按 页数×本轮条数 估一个总数）；
   认不出就返回 0（不参与保护判断）。保守方向：宁可判成「没抓全」也不误藏。 */
export function declaredTotalFromHtml(html, listLen) {
  const t = String(html || '');
  const n0 = Number(listLen) || 0;
  const cnt = t.match(/共\s*(\d{1,5})\s*[条个件篇]/) || t.match(/(?:totalCount|totalNum|total_count|total)["']?\s*[:=]\s*["']?(\d{1,5})/i);
  if (cnt) {
    const n = Number(cnt[1]) || 0;
    if (n > 0 && n <= 9999) return n;
  }
  const pg = t.match(/共\s*(\d{1,3})\s*页/);
  if (pg) {
    const pages = Number(pg[1]) || 0;
    if (pages >= 2 && pages <= 200) return Math.max(pages * Math.max(n0, 1), n0 + 1);
  }
  return 0;
}

/**
 * 本轮看到的商品列表 → 入库 / 刷新 + 盘点（缺失、自动隐藏、恢复）。
 * @param {object} env Workers 环境（要 env.DB）
 * @param {object} pf 平台档案（至少 { id, name }；auto_hide 未传时从库里读）
 * @param {Array} list 本轮解析出的商品数组（title/link/cover/desc/buy/detail/extra/gone）
 * @param {object} opt { username, via, html, declaredTotal, cap, source }
 * @returns {Promise<object>} 统计（added/dup/seen/missing_marked/auto_hidden/restored/partial/sync_errors…）
 */
export async function ingestGoodsList(env, pf, list, opt) {
  opt = opt || {};
  const pid = Number(pf && pf.id) || 0;
  const items = Array.isArray(list) ? list : [];
  const out = {
    added: 0, dup: 0, seen: 0, missing_marked: 0, auto_hidden: 0, restored: 0,
    partial: false, partial_reason: '', sync_errors: [], alive: 0, matched: 0, via: String(opt.via || '')
  };
  if (!pid || !items.length) return out;

  /* 平台名 + 是否开启「对方下架时自动隐藏我们这边」（auto_hide 列由 ensureCollect 保证存在） */
  let pfName = String((pf && pf.name) || '');
  let autoHide = (pf && pf.auto_hide != null) ? !!Number(pf.auto_hide) : false;
  try {
    const pRow = await env.DB.prepare('SELECT name, auto_hide FROM external_platforms WHERE id=?').bind(pid).first();
    if (pRow) {
      if (pRow.name) pfName = String(pRow.name);
      autoHide = !!Number(pRow.auto_hide || 0);
    }
  } catch (eP) { /* 读不到就按不自动隐藏（宁可不藏） */ }

  /* 现有采集池一次读全，内存里认人：先 src_key/链接，再标题 */
  let rows = [], hasSrcKey = true;
  try {
    const r = await env.DB.prepare('SELECT id, title, src_url, src_key, last_seen_at, missing, auto_hidden, used_product_id, status FROM external_goods WHERE platform_id=?').bind(pid).all();
    rows = (r && r.results) || [];
  } catch (e1) {
    hasSrcKey = false;
    try {
      const r2 = await env.DB.prepare("SELECT id, title, src_url, '' AS src_key, last_seen_at, missing, auto_hidden, used_product_id, status FROM external_goods WHERE platform_id=?").bind(pid).all();
      rows = (r2 && r2.results) || [];
    } catch (e2) {
      out.sync_errors.push('读取采集池失败：' + ((e2 && e2.message) || '未知错误'));
      return out;
    }
  }
  const bySrc = new Map(), byTitle = new Map();
  rows.forEach(function (row) {
    const k = String(row.src_key || '') || normSrcUrl(row.src_url);
    if (k) bySrc.set(k, row);
    const t = normTitleKey(row.title);
    if (t && !byTitle.has(t)) byTitle.set(t, row);
  });

  const seenIds = new Set();
  let goneSeen = 0;   /* 本轮「明确标了已下架/已售出」的已存在条目数（盘点时也算有效证据，不当成「没抓全」） */
  const MAX_SCAN = 200;                                        /* 与解析器上限一致 */
  const MAX_ADD = Number(opt.cap) > 0 ? Number(opt.cap) : 120; /* 单轮最多新增条数（沿用原 120 上限） */
  const scan = items.slice(0, MAX_SCAN);

  for (let i = 0; i < scan.length; i++) {
    const g = scan[i] || {};
    const title = String(g.title || '').trim().slice(0, 90);
    if (!title) continue;
    const link = String(g.link || '').trim().slice(0, 1200);
    const key = normSrcUrl(link);
    const tKey = normTitleKey(title);
    const urlRow = key ? bySrc.get(key) : null;
    const titleRow = tKey ? byTitle.get(tKey) : null;
    const hit = urlRow || titleRow || null;
    const byUrl = !!(urlRow && urlRow === hit);
    const detail = Array.isArray(g.detail) ? g.detail : [];
    const dHtml = detail.length ? detail.map(function (u) { return '<p><img src="' + u + '"></p>'; }).join('') : '';

    if (hit) {
      out.dup++;
      if (g.gone) { goneSeen++; continue; }   /* 对方页面自己写着已下架/售出：这轮不算「见到」，让盘点记一次缺失（连续 2 轮才藏） */
      seenIds.add(hit.id);
      /* 标题：凭链接认回来且源站改了标题 → 跟着更新（标题漂移不再产生重复条目）；
         凭标题认回说明标题没变（可能有空白/大小写差异），保留原样，避免覆盖老板手改的标题。 */
      const newTitle = (byUrl && title) ? title : (hit.title || title);
      const cover = String(g.cover || '').slice(0, 800);
      const descr = String(g.desc || '').slice(0, 1200);
      const buy = String(g.buy || g.link || '').slice(0, 1200);
      const media = detail.length ? JSON.stringify(detail) : '';
      const extra = String(g.extra || '').slice(0, 600);
      const srcUrl = link || String(hit.src_url || '');
      const srcKey = key || String(hit.src_key || '');
      const sql = 'UPDATE external_goods SET title=?, last_seen_at=datetime(\'now\'), missing=0,'
        + ' cover = CASE WHEN ?<>\'\' THEN ? ELSE cover END,'
        + ' descr = CASE WHEN ?<>\'\' THEN ? ELSE descr END,'
        + ' buy_url = CASE WHEN ?<>\'\' THEN ? ELSE buy_url END,'
        + ' detail_html = CASE WHEN ?<>\'\' THEN ? ELSE detail_html END,'
        + ' detail_media = CASE WHEN ?<>\'\' THEN ? ELSE detail_media END,'
        + ' extra = CASE WHEN ?<>\'\' THEN ? ELSE extra END,'
        + ' src_url = CASE WHEN ?<>\'\' THEN ? ELSE src_url END'
        + (hasSrcKey ? ', src_key = CASE WHEN ?<>\'\' THEN ? ELSE src_key END' : '')
        + ' WHERE id=?';
      const binds = [newTitle, cover, cover, descr, descr, buy, buy, dHtml, dHtml, media, media, extra, extra, srcUrl, srcUrl];
      if (hasSrcKey) binds.push(srcKey, srcKey);
      binds.push(hit.id);
      try {
        await env.DB.prepare(sql).bind(...binds).run();
      } catch (eU) {
        try { await env.DB.prepare("UPDATE external_goods SET last_seen_at=datetime('now'), missing=0 WHERE id=?").bind(hit.id).run(); } catch (eU2) {}
      }
      if (byUrl) { hit.title = newTitle; }
      if (key) { hit.src_key = key; hit.src_url = srcUrl; }
      continue;
    }

    /* 新增：页面自己写着已下架的（新采到就是下架状态）不入库 */
    if (g.gone) continue;
    if (out.added >= MAX_ADD) continue;
    let nid = 0;
    const insertSql = 'INSERT INTO external_goods (platform_id, platform, src_url, '
      + (hasSrcKey ? 'src_key, ' : '')
      + 'title, cover, descr, buy_url, detail_html, detail_media, extra, created_by, last_seen_at) '
      + 'VALUES (?,?,?,' + (hasSrcKey ? '?,' : '') + '?,?,?,?,?,?,?,?, datetime(\'now\'))';
    const insBinds = hasSrcKey
      ? [pid, pfName, link, key, title, String(g.cover || '').slice(0, 800), String(g.desc || '').slice(0, 1200), String(g.buy || g.link || '').slice(0, 1200), dHtml, JSON.stringify(detail), String(g.extra || '').slice(0, 600), String(opt.username || 'auto')]
      : [pid, pfName, link, title, String(g.cover || '').slice(0, 800), String(g.desc || '').slice(0, 1200), String(g.buy || g.link || '').slice(0, 1200), dHtml, JSON.stringify(detail), String(g.extra || '').slice(0, 600), String(opt.username || 'auto')];
    try {
      const r = await env.DB.prepare(insertSql).bind(...insBinds).run();
      nid = Number((r && r.meta && r.meta.last_row_id) || 0) || 0;
    } catch (eIns) {
      out.sync_errors.push('新增采集「' + title.slice(0, 20) + '」失败：' + ((eIns && eIns.message) || '未知错误'));
    }
    if (!nid) {
      /* 极端情况拿不到 last_row_id：按链接/标题回查一次，避免刚入库的行被当成「没见到」记缺失 */
      try {
        const back = hasSrcKey
          ? await env.DB.prepare('SELECT id FROM external_goods WHERE platform_id=? AND (src_key=? OR title=?) ORDER BY id DESC LIMIT 1').bind(pid, key, title).first()
          : await env.DB.prepare('SELECT id FROM external_goods WHERE platform_id=? AND title=? ORDER BY id DESC LIMIT 1').bind(pid, title).first();
        if (back && back.id) nid = Number(back.id) || 0;
      } catch (eB) {}
    }
    if (nid) {
      seenIds.add(nid);
      const row = { id: nid, title: title, src_url: link, src_key: key };
      if (key) bySrc.set(key, row);
      if (tKey) byTitle.set(tKey, row);
      out.added++;
    }
  }

  out.seen = seenIds.size;
  const rec = await reconcilePlatform(env, pid, seenIds, {
    rows: rows,
    listLen: items.length,
    declaredTotal: Number(opt.declaredTotal) || declaredTotalFromHtml(opt.html || '', items.length),
    autoHide: autoHide,
    explicitGone: goneSeen
  });
  out.partial = rec.partial;
  out.partial_reason = rec.partial_reason || '';
  out.missing_marked = rec.missing_marked || 0;
  out.auto_hidden = rec.auto_hidden || 0;
  out.restored = rec.restored || 0;
  out.cleaned = rec.pool_cleaned || 0;
  out.alive = rec.alive || 0;
  out.matched = rec.matched || 0;
  (rec.sync_errors || []).forEach(function (m) { out.sync_errors.push(m); });
  return out;
}

/**
 * 盘点一个平台：本轮没见到的记一次缺失；连续 MISSING_HIDE_THRESHOLD 轮才自动隐藏；再见到就恢复。
 * @param {object} env Workers 环境
 * @param {number} pid 平台 id
 * @param {Set|Array} seenIds 本轮「确实见到」的 external_goods.id
 * @param {object} opt { rows?, listLen?, declaredTotal?, autoHide?, explicitGone? }
 * @returns {Promise<object>} { partial, partial_reason, missing_marked, auto_hidden, restored, alive, matched, sync_errors }
 */
export async function reconcilePlatform(env, pid, seenIds, opt) {
  opt = opt || {};
  const out = { partial: false, partial_reason: '', missing_marked: 0, auto_hidden: 0, restored: 0, pool_cleaned: 0, sync_errors: [], alive: 0, matched: 0 };
  const pidN = Number(pid) || 0;
  if (!pidN) return out;
  const seen = (seenIds instanceof Set) ? seenIds : new Set(Array.isArray(seenIds) ? seenIds : []);
  let rows = Array.isArray(opt.rows) ? opt.rows : null;
  if (!rows) {
    try {
      const r = await env.DB.prepare('SELECT id, title, src_url, last_seen_at, missing, auto_hidden, used_product_id, status FROM external_goods WHERE platform_id=?').bind(pidN).all();
      rows = (r && r.results) || [];
    } catch (e) {
      out.sync_errors.push('读取采集池失败：' + ((e && e.message) || '未知错误'));
      return out;
    }
  }
  if (!rows.length) return out;
  let autoHide = !!opt.autoHide;
  if (opt.autoHide == null) {
    try {
      const p = await env.DB.prepare('SELECT auto_hide FROM external_platforms WHERE id=?').bind(pidN).first();
      autoHide = !!(p && Number(p.auto_hide));
    } catch (e) { autoHide = false; }
  }
  const listLen = Number(opt.listLen) || 0;
  const declaredTotal = Number(opt.declaredTotal) || 0;

  const confirmed = rows.filter(function (r) { return String(r.last_seen_at || '') !== ''; });
  const alive = confirmed.length;
  const matched = rows.filter(function (r) { return seen.has(r.id) && String(r.last_seen_at || '') !== ''; }).length;
  out.alive = alive; out.matched = matched;
  /* 明确标了「已下架/已售出」的条目不算「命中」，但它是有效证据：
     全是这种条目时不能判成「没抓全」，否则这些条目永远攒不到 missing 阈值。 */
  const explicitGone = Number(opt.explicitGone) || 0;

  /* 完整性保护（证据不足就不判缺失）：四条任一命中 → 本轮只当「没抓全」 */
  let partial = false, why = '';
  if (!seen.size && !explicitGone) { partial = true; why = '本轮没有任何匹配到的条目'; }
  else if (declaredTotal > 0 && listLen < declaredTotal) { partial = true; why = '页面/接口声明共 ' + declaredTotal + ' 条，本轮只解析到 ' + listLen + ' 条（像只采了第一页）'; }
  else if (alive >= 3 && listLen < Math.ceil(alive * 0.5)) { partial = true; why = '本轮只解析到 ' + listLen + ' 条，不足上次在架 ' + alive + ' 条的一半（像只采了第一页）'; }
  else if (alive >= 8 && (matched + explicitGone) < Math.ceil(alive * 0.6)) { partial = true; why = '只认回 ' + (matched + explicitGone) + '/' + alive + ' 条旧商品，低于 6 成（抓取不完整或源站改版）'; }
  out.partial = partial; out.partial_reason = why;

  const plan = rows.map(function (r) {
    const old = Number(r.missing || 0) || 0;
    const isSeen = seen.has(r.id);
    const next = isSeen ? 0 : (partial ? old : Math.min(MISSING_CAP, old + 1));
    return {
      id: r.id, old: old, next: next, seen: isSeen,
      autoHidden: Number(r.auto_hidden || 0) || 0,
      usedPid: Number(r.used_product_id || 0) || 0,
      used: (Number(r.used_product_id || 0) || 0) > 0 || String(r.status || '') === 'used'
    };
  });

  const stmts = [];
  if (!partial) {
    /* 先全平台 +1（missing<99 才加），随后把本轮见到的清零 —— 两条都在同一个 batch 里，原子 */
    stmts.push(env.DB.prepare('UPDATE external_goods SET missing = missing + 1 WHERE platform_id = ? AND missing < ' + MISSING_CAP).bind(pidN));
  }
  const seenArr = Array.from(seen);
  for (let i = 0; i < seenArr.length; i += 80) {
    const chunk = seenArr.slice(i, i + 80);
    const ph = chunk.map(function () { return '?'; }).join(',');
    stmts.push(env.DB.prepare("UPDATE external_goods SET missing = 0, last_seen_at = datetime('now') WHERE id IN (" + ph + ')').bind(...chunk));
  }
  if (stmts.length) {
    try { await dbBatch(env, stmts); } catch (eM) {
      out.sync_errors.push('盘点写入失败：' + ((eM && eM.message) || '未知错误'));
      return out;
    }
  }
  out.missing_marked = plan.filter(function (x) { return x.next > x.old; }).length;

  /* v7.10（问题13）：采集池不堆积 —— 未发布且未使用、连续多轮（默认 ≥3）没见到的条目自动清理。
     严格条件：本轮不是 partial（没抓全绝不误删）、next 达清理阈值、used_product_id=0 且 status≠used。
     SQL 里再写一遍同样的保护条件（防内存判断与库不一致时误删已发布条目）。 */
  if (!partial) {
    const _cleanIds = plan
      .filter(function (x) { return !x.used && x.next >= MISSING_CLEANUP_THRESHOLD; })
      .map(function (x) { return x.id; });
    if (_cleanIds.length) {
      try {
        for (let i = 0; i < _cleanIds.length; i += 80) {
          const chunk = _cleanIds.slice(i, i + 80);
          const ph = chunk.map(function () { return '?'; }).join(',');
          const dr = await env.DB.prepare(
            "DELETE FROM external_goods WHERE id IN (" + ph + ") AND used_product_id = 0 AND COALESCE(status,'') <> 'used'"
          ).bind(...chunk).run();
          out.pool_cleaned += Number((dr && dr.meta && dr.meta.changes) || 0);
        }
      } catch (eC) {
        out.sync_errors.push('清理未发布采集条目失败：' + ((eC && eC.message) || '未知错误'));
      }
    }
  }

  /* 恢复：本轮【确实见到】（missing 归零）且历史上被系统自动藏过 → 放出来。
     只认 x.seen：partial 轮没见到的条目不能凭旧 missing=0 误恢复（上次恢复失败留下的残留态）。 */
  for (const x of plan) {
    if (x.seen && x.next === 0 && x.autoHidden === 1) {
      try {
        const r = await setAutoHidden(env, x.id, x.usedPid, 0);
        if (!r.goods || (x.usedPid > 0 && !r.product)) {
          out.sync_errors.push('放开采集#' + x.id + '：目标行不存在（采集标记改 ' + r.goods + ' 行 / 资源改 ' + r.product + ' 行）');
          continue;
        }
        out.restored++;
      } catch (eR) { out.sync_errors.push('放开采集#' + x.id + '：' + ((eR && eR.message) || '未知错误')); }
    }
  }
  /* 隐藏：平台开了 auto_hide + 本轮不是「没抓全」+ 连续缺失达到阈值 + 已上架 + 之前不是自动藏。
     1 轮缺失只记 missing=1（后台卡片上能看到「源站已移除」提醒），达到 2 轮才动前台可见性。 */
  if (autoHide && !partial) {
    for (const x of plan) {
      if (x.next >= MISSING_HIDE_THRESHOLD && x.usedPid > 0 && x.autoHidden === 0) {
        try {
          const r = await setAutoHidden(env, x.id, x.usedPid, 1);
          if (!r.goods || !r.product) {
            out.sync_errors.push('隐藏采集#' + x.id + '：目标行不存在（采集标记改 ' + r.goods + ' 行 / 资源改 ' + r.product + ' 行），本次未计入');
            continue;
          }
          out.auto_hidden++;
        } catch (eH) { out.sync_errors.push('隐藏采集#' + x.id + '：' + ((eH && eH.message) || '未知错误')); }
      }
    }
  }
  return out;
}

/* ===== v473 解析器（真实数据驱动：上一版 77 个站只命中 21 个，其中 5 个标题是脏的）=====
   改三处：
   ① 标签剥离改成【引号安全】—— <a aria-label="查看XX卡"> 这种属性里带 > 的，旧正则会在 > 处切断，
      把 aria-label="查看电信苏酥卡 当正文（实测 vip.777haoka.cn），还会留下 "pan> 竣工即可交付"。
   ② 图片过滤不再整体排除 /static/ 与 /assets/ —— 很多站的商品图就在那里，只排图标特征。
   ③ 标题判定收紧：必须像商品（含 卡/WiFi/宽带/流量包/套餐，且带运营商或数字），
      滤掉【通用收集信息】【中国移动 · 查单】这类噪声。 */
function isBadImg(u) {
  if (!u) return true;
  if (!/^https?:/i.test(u)) return true;
  if (/\.svg(\?|$)/i.test(u)) return true;
  if (/(icon|logo|avatar|qrcode|qr_|sprite|placeholder|blank|loading|tabbar|banner|swiper|advert|arrow|close|share)/i.test(u)) return true;
  if (/(\/static\/|\/assets\/)/i.test(u) && !/(upload|attachment|goods|cover|product|card)/i.test(u)) return true;
  return false;
}
/* v474：建表/改表原本每次请求都跑一遍（十几个 CREATE / ALTER），实测页面里一次 POST 要 4~6 秒，
   按钮转圈半天像卡死。表结构不会变，改成每个 isolate 只跑一次，后续请求直接跳过。 */
let __SCHEMA_OK = false;
async function ensureSchema(env) {
  if (__SCHEMA_OK) return;
  await ensureAdminUsers(env);
  await ensureExternal(env);
  await ensureCollect(env);
  __SCHEMA_OK = true;
}

const BAD_IMG = { test: function (u) { return isBadImg(u); } }; /* 老调用点兼容 */

function absUrl(u, base) {
  u = String(u || '').trim();
  if (!u || /^data:/i.test(u)) return '';
  if (u.indexOf('//') === 0) return 'https:' + u;
  if (/^https?:\/\//i.test(u)) return u;
  try { return new URL(u, base).href; } catch (e) { return ''; }
}
/* 引号安全的标签剥离：属性值里的 > 不会提前截断标签 */
function stripTags(s) {
  return String(s || '').replace(/<[^<>]*(?:(?:"[^"]*"|'[^']*')[^<>]*)*>/g, '\u0001');
}
function decodeEnt(s) {
  return String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); });
}
export function plainText(s) {
  return decodeEnt(String(s || '').replace(/<[^<>]*(?:(?:"[^"]*"|'[^']*')[^<>]*)*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

const NOISE = /(查单|收集信息|订单查询|客服|登录|注册|公告|须知|说明|规则|提示|注意|首页|全部商品|搜索|分享|下载|返回顶部|关于我们|资讯|新闻|攻略|百科|教程)/;
const GOODS_WORD = /(卡|WiFi|WIFI|wifi|宽带|流量包|套餐|随身|物联)/;
const OP_WORD = /(联通|电信|移动|广电|5G|4G|三网|虚拟)/;
function looksLikeGoods(t) {
  if (!t || t.length < 5 || t.length > 90) return false;
  if (!/[\u4e00-\u9fa5]/.test(t)) return false;
  /* v546v（实测 172hk.com.cn / m.wywlhk.cn）：页面里的广告链接、导航碎片被当成商品存进去，
     标题长这样：`172 号卡资讯, rget="_blank" title="飞利猫随身`、`z-link" href="https://`。
     带 HTML 属性、引号、网址的一律不是商品名。 */
  if (/[=<>]/.test(t)) return false;
  if (/(href|target|_blank|src|class|title)\s*=/i.test(t)) return false;
  if (/https?:\/\//i.test(t)) return false;
  if (NOISE.test(t)) return false;
  if (!GOODS_WORD.test(t)) return false;
  return OP_WORD.test(t) || /\d/.test(t);
}

/* 通用解析：围绕【像商品的图】在其上下文里找标题与下单链接。
   不依赖 class 名，所以多套号卡模板共用一套规则。 */
export function parseGoodsList(html, baseUrl) {
  const out = [], seen = {};
  const imgRe = /<img\b[^>]*>/gi;
  let m;
  while ((m = imgRe.exec(html))) {
    const tag = m[0];
    const srcRaw = (tag.match(/(?:data-src|data-original|data-lazy-src|data-echo|src)=["']([^"']+)["']/i) || [])[1];
    const src = absUrl(srcRaw, baseUrl);
    if (isBadImg(src)) continue;
    const ctx = html.slice(Math.max(0, m.index - 600), m.index + 1400);
    const parts = stripTags(ctx).split('\u0001').map(plainText).filter(Boolean);
    const title = parts.filter(looksLikeGoods)[0] || '';
    if (!title) continue;
    const hrefs = (ctx.match(/href=["']([^"']+)["']/gi) || [])
      .map(x => absUrl(x.replace(/^href=["']|["']$/gi, ''), baseUrl))
      .filter(h => h && !/\.(css|js|png|jpe?g|webp|gif|svg)(\?|$)/i.test(h));
    /* v546m（实测 55555.wang 只有 2/19 条拿到链接）：很多站的商品卡根本不是 <a href>，
       而是 onclick="openPopup('good?pid=5873')" / location.href='...' 这种 JS 跳转。
       原来只认 href，于是 17 条只剩标题封面、点不进去也补不了详情。
       这里把 onclick 里的跳转地址也捞出来，跟 href 一起参与筛选。 */
    const clickRe = /(?:openPopup|openUrl|openWin|window\.open|location\.assign)\s*\(\s*['"]([^'"]{2,300})['"]|location\.href\s*=\s*['"]([^'"]{2,300})['"]/gi;
    let cm;
    const clickHrefs = [];
    while ((cm = clickRe.exec(ctx))) {
      const cu = absUrl(cm[1] || cm[2], baseUrl);
      if (cu && hrefs.indexOf(cu) < 0) hrefs.push(cu);
      if (cu && clickHrefs.indexOf(cu) < 0) clickHrefs.push(cu);
    }
    /* v546m：分页/筛选链接里也带 goods，会被误认成商品链接（实测 55555.wang 全抓成 ?page=1）。
       这些一律不当商品链接；onclick 里的跳转才是真正的商品页，优先取它。 */
    const isPager = (h) => /[?&](page|p|pageno|pn)=\d/i.test(h) || /[?&](yys|status|value|keyword|kw|q|sort)=/i.test(h);
    const hitGoods = (h) => !isPager(h) && /(pid=|\/order|detail|goods|goodsId=|\/card\/|\/buy)/i.test(h);
    const link = clickHrefs.filter(hitGoods)[0] || hrefs.filter(hitGoods)[0] || '';
    /* 有下单链接的算高置信；没链接但标题同时含【商品词 + 运营商】也留（不少站用 JS 跳转，href 拿不到） */
    if (!link && !(GOODS_WORD.test(title) && OP_WORD.test(title))) continue;
    /* 同站同标题只留一条：同一张商品图常在页面里出现两次（列表 + 推荐位），
       用 link|title 去重挡不住（无链接时 key 相同但 title 相同却各占一条）——实测【联通陕西山暮卡】重复出现。 */
    const key = title.replace(/\s+/g, '');
    if (seen[key]) { if (!seen[key].link && link) seen[key].link = link; continue; }
    /* v587 用户 11-08（第 4 条）：这里原来只产出 link（商品详情页），没有 buy——入库时 g.buy 为空就退回 link，
       于是【下单链接】永远等于【商品页链接】。现在每条商品单独算下单链接：
       从它自己的 pid + 原链接里的 k，按平台规则拼出来（参数全部取自原页面和原链接）。 */
    let _buy = '';
    try {
      /* v597（老板 11-10 第 7 条【平台5的采集链接也是错的】）：
         原来这里把下单链接硬编码成 kk.sviphk.cn 一家，别的图文站（55555.wang 等）直接把
         【商品详情页】当订单页存。现在只要拿到 pid 且有 k/uid，就按通用形状拼：
         {origin}/order/index?uid={k}&pid={pid}；拼不出来才退回 link。 */
      const _u0 = new URL(baseUrl);
      const _pidM0 = (link || '').match(/[?&]pid=(\d+)/i) || (ctx.match(/[?&]pid=(\d+)/i) || []);
      const _pid0 = _pidM0 ? _pidM0[1] : '';
      const _k0 = _u0.searchParams.get('k') || _u0.searchParams.get('uid') || '';
      if (_pid0 && _k0) {
        _buy = _u0.origin + '/order/index?uid=' + encodeURIComponent(_k0) + '&pid=' + encodeURIComponent(_pid0);
      }
    } catch (eBuy) {}
    /* v597（老板 11-10 第 7 条【下架了你还能采集到？现在采集的数据都显示已下架】）：
       原来拿【商品图周边一整块上下文】去测下架词，隔壁商品/筛选栏上有个【已下架】，
       这一条就被标成下架——于是整页商品全变【对方已下架】。
       现在只认【标题里写着已下架/售罄/失效】的，页面其它位置的字不再牵连。 */
    /* v79c（老板：判断下架容易判错）：原正则带【活动结束 / 已过期 / 暂停销售 / 售罄（单独）】这些
       营销/时效文案——商品标题里带「活动结束」不等于这个商品下架；而且 v597 之后它只看标题，
       不会再把隔壁推荐位/筛选栏的字算进来。现在只留【明确的商品已没了】的词。 */
    const GONE_RE = /已下架|已售罄|已售完|已抢光|已抢完|已删除|商品不存在|该商品不存在|宝贝不存在|已失效|商品已失效/;
    const _gone = GONE_RE.test(title) ? 1 : 0;
    const rec = { title: title.slice(0, 90), cover: src, link: link || '', buy: _buy, pid: '', gone: _gone };
    seen[key] = rec;
    out.push(rec);
    if (out.length >= 200) break;
  }
  /* v591（老板 11-09 第 9 条）：图文路径抓不到 / 抓太少时，再补一轮【按商品链接抓】——
     很多发卡站、独立商城的列表卡是纯 `<a>文字</a>`，没有商品图，图文规则一条都命中不了。 */
  if (out.length < 3) {
    try {
      parseGoodsByLinks(html, baseUrl).forEach(function (r) {
        const k2 = String(r.title || '').replace(/\s+/g, '');
        if (!k2) return;
        if (out.some(function (x) { return String(x.title || '').replace(/\s+/g, '') === k2; })) return;
        out.push(r);
      });
    } catch (eL) {}
  }
  return out;
}

/* v591：【按链接抓】——从商品类 <a> 里取标题/封面/链接。
   只认商品形态的地址（product/goods/item/detail/buy/pid=/id=数字），
   并且要求整页至少 3 个，避免把导航、页脚当商品。 */
export function parseGoodsByLinks(html, baseUrl) {
  const out = [], seen = {};
  const A_RE = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]{0,500}?)<\/a>/gi;
  const NAV = /^(首页|全部|更多|上一页|下一页|登录|注册|购物车|我的|订单|搜索|分类|关于|联系我们|帮助|公告|店铺首页|会员|充值|退出|返回|查看全部)$/;
  let m;
  while ((m = A_RE.exec(html))) {
    const href = absUrl(m[1], baseUrl);
    if (!href || !/^https?:/i.test(href)) continue;
    if (!/(\/product|\/products|\/goods|\/item|\/detail|\/buy|\/p\/|\/sku|pid=|goodsId=|[?&]id=\d+)/i.test(href)) continue;
    const inner = m[2];
    const parts = stripTags(inner).split('\u0001').map(plainText).filter(Boolean);
    let title = parts.filter(function (t) { return t.length >= 2 && t.length <= 60 && !NAV.test(t); })[0] || '';
    if (!title) {
      const alt = (inner.match(/alt=["']([^"']{2,60})["']/i) || [])[1] || '';
      title = String(alt).trim();
    }
    if (!title) continue;
    const img = (inner.match(/<img[^>]*(?:data-src|data-original|data-lazy-src|src)=["']([^"']+)["']/i) || [])[1] || '';
    if (seen[href]) continue;
    seen[href] = 1;
    out.push({ title: title.slice(0, 90), cover: absUrl(img, baseUrl), link: href, buy: href, pid: '',
      /* v79c：按链接抓的这条路原来永远 gone:0，同一套标题标准要一致（只认标题里的明确下架词） */
      gone: /已下架|已售罄|已售完|已抢光|已抢完|已删除|商品不存在|该商品不存在|宝贝不存在|已失效/.test(title) ? 1 : 0 });
    if (out.length >= 200) break;
  }
  return out.length >= 3 ? out : [];
}

/* ================= v501 商站接口适配器（老板：【很多平台都采集不到】） =================
   老板给的平台清单里，一大半是同一家的 uni-app 商城：页面只有 1KB 壳，商品全靠浏览器里的 JS 拉，
   服务端解析 HTML 永远是 0 条。这类站其实有公开接口：
     GET {origin}/api/shop/goodsList?promoCode={渠道码}
   返回里 标题(name)/封面(tips)/详情图(details)/描述(des) 全都齐（实测 hk.usim.vip、app.kaziyou.cn、hk5.kyaowang.cn）。
   渠道码 = 分享链接 /s/{code} 的最后一段，或地址里的 promoCode / id 参数。
   接口优先、HTML 其次、同域探测兜底 —— 三条路都不通才报失败，并说清原因。 */
const UA_DEFAULT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

function haokaCodes(u) {
  const out = [];
  const add = function (v) { v = String(v || '').trim(); if (v && out.indexOf(v) < 0) out.push(v); };
  try {
    const o = new URL(u);
    /* v546w（老板：要采的是【我店铺】的商品，不是我店铺以外平台的公共商品）：
       这类商城的专属链接是 hash 路由，店铺标识写在 # 后面——
       例：https://my.86hk.vip/#/pages/micro_store/index?agent_id=791fa38f1ffd60e1
       原来只读 pathname 和 search，hash 里的 mall_id / agent_id 完全读不到，
       于是这类站一律被判成【空壳】。现在先把 hash 里的参数也捞出来。 */
    let hashQ = '';
    if (o.hash && o.hash.indexOf('?') >= 0) hashQ = o.hash.slice(o.hash.indexOf('?') + 1);
    try {
      const hp = new URLSearchParams(hashQ);
      ['mall_id', 'mallId', 'agent_id', 'agentId', 'shop_id', 'shopId', 'promoCode', 'promocode', 'code', 'userCode', 'id']
        .forEach(function (k) { add(hp.get(k)); });
    } catch (eH) {}
    const segs = o.pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1] || '';
    if (last && !/^(shop|index|h5|web|login|s|r|m|product)$/i.test(last)) add(last);
    /* v591（老板 11-09 第 9 条，多平台实测补齐）：hash 路由里的段也要当渠道码候选——
       实测飞利猫是 #/index/0e99ec3bec8eec3d/1，真正的店铺码是中间那段 16 位十六进制，
       按 pathname 只能拿到 "1"（拿 "1" 去问接口当然要不到东西）。 */
    try {
      const hs = String(o.hash || '').replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
      hs.forEach(function (seg) {
        if (/^[A-Za-z0-9_-]{10,64}$/.test(seg) && !/^\d+$/.test(seg)) add(seg);
      });
    } catch (eHS) {}
    ['promoCode', 'promocode', 'code', 'id', 'agent_id', 'mall_id', 'userCode', 'shop_id'].forEach(function (k) {
      add(o.searchParams.get(k));
    });
  } catch (e) {}
  return out;
}

export async function tryHaokaWeb(mall) {
  const codes = haokaCodes(mall);
  if (!codes.length) return null;
  let origin = '';
  try { origin = new URL(mall).origin; } catch (e) { return null; }
  for (const c of codes) {
    let j;
    try {
      const r = await fetch(origin + '/api/shop/goodsList?promoCode=' + encodeURIComponent(c), {
        headers: { 'User-Agent': UA_DEFAULT, 'Accept': 'application/json' }
      });
      if (!/json/i.test(r.headers.get('content-type') || '')) continue;
      j = await r.json();
    } catch (e) { continue; }
    if (!j || j.code !== 0 || !j.data || !Array.isArray(j.data.list)) continue;
    const items = j.data.list.map(function (g) {
      const id = g.id;
      /* v597（老板 11-10 第 7 条）：老板给了标准形态 —— https://sznxwl.com/shop#/pages/goods/index?promoCode=fK9OCsg6&goodsId=2189
         原来拼的是 {origin}/#/pages/goods/index?id={id}&promoCode={code}：少了 /shop 挂载路径、参数名是 id 不是 goodsId、顺序也反了，
         点进去是空页 —— 这就是【采集链接不是我想要的】的根因。 */
      const buy = origin + '/shop#/pages/goods/index?promoCode=' + encodeURIComponent(c) + '&goodsId=' + encodeURIComponent(id);
      const imgs = (Array.isArray(g.details) ? g.details : []).filter(Boolean).slice(0, 20);
      /* v512：能拿到的都拿——月租/优惠价/通用流量/定向流量/通话/结算方式/归属/标签，
         上架时填不进去的字段放进【更多信息】，老板要看的时候不用再跑回对方平台 */
      const tags = (Array.isArray(g.tagsSelect) ? g.tagsSelect : []).map(function (t) { return String(t && t.label || ''); }).filter(Boolean).slice(0, 8);
      const ex = {
        月租: g.monthFee || '', 优惠价: g.favourMonthFee || '', 通用流量: g.commonFlow || '',
        定向流量: g.fixedFlow || '', 通话: g.callDuration || '', 归属: g.numberRegionName || g.provinceCode || '',
        结算方式: g.settleMode === 2 ? '秒返' : (g.settleMode === 1 ? '月返' : ''), 标签: tags
      };
      const exTxt = Object.keys(ex).map(function (k) {
        const v = ex[k];
        return (Array.isArray(v) ? v.join('、') : v) ? k + '：' + (Array.isArray(v) ? v.join('、') : v) : '';
      }).filter(Boolean).join('；');
      return {
        title: String(g.name || '').slice(0, 90),
        cover: String(g.tips || imgs[0] || ''),
        desc: String(g.des || '').slice(0, 300) || exTxt.slice(0, 300),
        detail: imgs,
        link: buy,
        buy: buy,
        extra: exTxt.slice(0, 600)
      };
    }).filter(function (x) { return x.title && x.title.length >= 3; });
    if (items.length) {
      /* v79c：把接口声明的总数一并带回（total/totalCount/count），盘点时用来识别「只拿到第一页」 */
      return { items: items, code: c, origin: origin, total: Number(j.data.total || j.data.totalCount || j.data.count || 0) || 0 };
    }
  }
  return null;
}

/* v511：抓取策略修正——v510 的【失败就再等 18 秒重试】直接把整次请求拖过函数时限，
   结果三个站从【超时】变成【HTTP 0】（连状态都没拿到）。现在改成：
   ① 只有【服务器明确回了 4xx/5xx】才换桌面 UA 再试一次（这种重试几十毫秒就回来）
   ② 超时/网络异常一律不重试（重试只会更慢）
   ③ 两次的等待都压在 12 秒以内，整次采集不会超过函数时限 */
export async function fetchPage(url, timeoutMs, opt) {
  opt = opt || {};
  const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
  const UA_DESK = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
  const base = Math.min(timeoutMs || 12000, 12000);

  async function once(ua, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, ms);
    try {
      const r = await fetch(url, {
        signal: ctrl.signal,
        headers: {
          'User-Agent': ua,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Upgrade-Insecure-Requests': '1'
        },
        redirect: 'follow'
      });
      const buf = await r.arrayBuffer();
      const text = new TextDecoder('utf-8').decode(buf.slice(0, 600000));
      return { ok: r.ok, status: r.status, text: text, aborted: false };
    } catch (e) {
      return { ok: false, status: 0, text: '', aborted: true };
    } finally { clearTimeout(timer); }
  }

  const first = await once(UA_MOBILE, base);
  if (first.ok || first.aborted || opt.retry === false) return first;
  /* 只有对方明确给了状态码才换桌面头重试（多半是被 UA/头掐掉，换头就过） */
  const second = await once(UA_DESK, 8000);
  return second.ok ? second : (second.status ? second : first);
}

/* 从商品详情页抓长图（详情） */
export function parseDetail(html, baseUrl) {
  const imgs = [];
  const re = /<img\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const s = absUrl((m[0].match(/(?:data-src|data-original|data-lazy-src|data-echo|src)=["']([^"']+)["']/i) || [])[1], baseUrl);
    if (isBadImg(s)) continue;
    if (imgs.indexOf(s) >= 0) continue;
    imgs.push(s);
    if (imgs.length >= 24) break;
  }
  return imgs;
}
