/**
 * functions/_validate.js —— 后端入参校验公共助手（v7.10）
 *
 * 背景：
 *   · DEF-02：新增/修改/批量挪分类写 products.cid 前，必须确认分类存在且未删（cid=0 合法）。
 *   · 问题 9（规范 OPT-01）：资源标题 ≤100 字、分类名 ≤50 字，与 admin.html maxlength /
 *     assets/admin-data.js 的 limits 表同口径，只拦新写入、不迁移旧数据。
 *
 * 文件名以下划线开头 → Pages Functions 不当作路由（同 _utils.js）。
 * 仅放纯校验，不引入任何业务写操作，避免循环依赖。
 */

export const PRODUCT_TITLE_MAX = 100;
export const CATEGORY_NAME_MAX = 50;

/**
 * 按「字符」数长度（与 settings.js 文案上限同口径：emoji 算 1 个字，不按 UTF-16 码元算）。
 * @param {*} value 任意值（null/undefined 视为空串）
 * @returns {number}
 */
export function charLength(value) {
  const s = String(value == null ? '' : value);
  return Array.from(s).length;
}

/**
 * 校验分类 id 是否可用：0=【全部】放行；>0 必须在 categories 里且 deleted_at IS NULL。
 * @param {object} env Workers 环境（要 env.DB）
 * @param {number|string} cid 分类 id
 * @returns {Promise<boolean>} true=合法
 */
export async function categoryExists(env, cid) {
  const n = Number(cid) || 0;
  if (n === 0) return true;
  if (n < 0) return false;
  try {
    const row = await env.DB.prepare('SELECT id FROM categories WHERE id = ? AND deleted_at IS NULL').bind(n).first();
    return !!row;
  } catch (e) {
    return false;
  }
}

/**
 * 文案长度超限时的统一提示；未超限返回空串。
 * @param {*} value 待检查文本
 * @param {number} max 最大字符数
 * @param {string} label 字段中文名（如 '资源标题' / '分类名称'）
 * @returns {string} 超限提示 or ''
 */
export function lengthLimitMsg(value, max, label) {
  const n = charLength(value);
  if (n > max) {
    return String(label || '内容') + '最多 ' + max + ' 个字（当前 ' + n + ' 个），请精简后再保存';
  }
  return '';
}

/* ══════════════════════════════════════════════════════════════════════════════
   v7.12（B-04 数值边界）：数值字段的统一区间校验
   ══════════════════════════════════════════════════════════════════════════════
   背景（第一轮审计 B-04）：`sort=1e18` / `price=1e30` / `resource_bind_limit=1e18` 都能 200 落库，
   随后整表读不出来（本地 node:sqlite 直接 500，线上 D1 返回 double 但排序/展示被污染）。
   口径：超范围 / NaN / 科学计数法 / 负数 → 400 并点名是哪个字段；**只拦新写入，不迁移旧数据**。
   边界值取「业务上可能出现的最大值再留一档余量」，不是拍脑袋：
     · price  0 ~ 9999999.99（两位小数）—— 虚拟资源单价不可能到千万；
     · sort   0 ~ 999999（整数）—— 排序是个手填的小整数；
     · bind_limit 1 ~ 100（整数）—— 一台设备上限，100 已是极端。
   ⚠ 前端 max 是另一组（前端组）在补；这里只做服务端兜底，两边口径一致以本文件为准。
   ========================================================================== */

/** 价格上限（保留两位小数） */
export const PRICE_MAX = 9999999.99;
/** 排序值上限（整数） */
export const SORT_MAX = 999999;
/** 设备绑定上限（整数）：全局默认与类型级共用同一区间（老板 v7.12 三.3 口径 1~100） */
export const BIND_LIMIT_MIN = 1;
export const BIND_LIMIT_MAX = 100;

/**
 * 通用数值校验。
 * @param {*} raw 原始值（number 或 string）
 * @param {string} label 字段中文名（报错用）
 * @param {object} spec { min, max, integer, decimals }
 * @returns {{ok: boolean, value?: number, msg?: string}}
 */
export function checkNumberField(raw, label, spec) {
  const s0 = (spec && spec.label) || label || '数值';
  let n;
  if (typeof raw === 'number') {
    n = raw;
  } else {
    const s = String(raw == null ? '' : raw).trim();
    if (s === '') return { ok: false, msg: s0 + '不能为空' };
    /* 科学计数法（1e18 / 1E30）一律拒：这两个字段是人手填的小数字，出现 e 必然是脚本或误填 */
    if (/[eE]/.test(s)) return { ok: false, msg: s0 + '格式不正确（不支持科学计数法）' };
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return { ok: false, msg: s0 + '须为数字' };
    n = Number(s);
  }
  if (!Number.isFinite(n)) return { ok: false, msg: s0 + '须为有效数字' };
  const min = (spec && spec.min != null) ? spec.min : 0;
  const max = (spec && spec.max != null) ? spec.max : SORT_MAX;
  if (n < min || n > max) {
    return { ok: false, msg: s0 + '超出允许范围（' + min + ' ~ ' + max + '）' };
  }
  if (spec && spec.integer) {
    if (Math.abs(n - Math.round(n)) > 1e-9) return { ok: false, msg: s0 + '须为整数' };
    return { ok: true, value: Math.round(n) };
  }
  const decimals = (spec && spec.decimals != null) ? spec.decimals : 2;
  const p = Math.pow(10, decimals);
  return { ok: true, value: Math.round(n * p) / p };
}

/** 价格：0 ~ 9999999.99，保留 2 位小数 */
export function checkPrice(raw, label) {
  return checkNumberField(raw, label || '价格', { min: 0, max: PRICE_MAX, decimals: 2 });
}

/** 排序：0 ~ 999999 整数 */
export function checkSort(raw, label) {
  return checkNumberField(raw, label || '排序值', { min: 0, max: SORT_MAX, integer: true });
}

/** 设备绑定上限：1 ~ 100 整数 */
export function checkBindLimit(raw, label) {
  return checkNumberField(raw, label || '绑定设备上限', { min: BIND_LIMIT_MIN, max: BIND_LIMIT_MAX, integer: true });
}

/**
 * 跳转链接校验：只认 http/https 的**完整网址**，且不允许引号/尖括号/空白/控制字符
 * （v7.12 B-06：原来只校验 `^https?://` 前缀，`https://a.com/" onmouseover="alert(1)` 能落库）。
 * @param {*} raw
 * @returns {{ok: boolean, value: string, msg?: string}}
 */
export function checkHttpUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return { ok: true, value: '' }; /* 留空合法：该键不显示 */
  if (/^javascript:/i.test(s) || /^data:/i.test(s) || /^vbscript:/i.test(s)) {
    return { ok: false, msg: '只支持 http:// 或 https:// 开头的网址' };
  }
  if (!/^https?:\/\//i.test(s)) return { ok: false, msg: '请填写完整的跳转网址（以 http:// 或 https:// 开头）' };
  if (/[\s"'<>\\]/.test(s)) return { ok: false, msg: '网址中不能包含空格、引号、尖括号等字符' };
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, msg: '只支持 http:// 或 https:// 开头的网址' };
    if (!u.hostname) return { ok: false, msg: '请填写完整的跳转网址' };
  } catch (e) {
    return { ok: false, msg: '网址格式不正确，请检查后重填' };
  }
  if (s.length > 500) return { ok: false, msg: '网址过长（最多 500 个字符）' };
  return { ok: true, value: s };
}

/* ══════════════════════════════════════════════════════════════════════════════
   v7.12（B-10）：500 对外不暴露内部原始错误
   ==========================================================================
   原来多个入口把 e.message 原样回给客户端（`接口错误：no such column: xxx`、
   `新增资源错误：Value is too large...`）——可探测表/列名。现在统一：
     · console.error 里留完整细节（运维看得见）；
     · 响应体只给「人话 + 一个 8 位 ref」，用户报障时能对上日志行。
   ========================================================================== */

/** 生成 8 位随机错误标记（只用于日志对账，不含任何信息） */
export function newErrRef() {
  try {
    const arr = new Uint8Array(4);
    crypto.getRandomValues(arr);
    return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return Math.random().toString(16).slice(2, 10);
  }
}

/**
 * 统一 500 响应体（调用方 `json(failBody('新增资源', e), 500)`）。
 * @param {string} scope 日志里用的动作名
 * @param {*} err 原始异常
 * @param {string} [userMsg] 给用户看的人话（默认「操作失败，请稍后重试」）
 * @returns {{ok: boolean, msg: string, ref: string}}
 */
export function failBody(scope, err, userMsg) {
  const ref = newErrRef();
  try {
    console.error('[500] ' + String(scope || 'error') + ' ref=' + ref + ':', (err && (err.stack || err.message)) || err);
  } catch (e) { /* 打日志失败不影响响应 */ }
  return { ok: false, msg: userMsg || '操作失败，请稍后重试', ref: ref };
}
