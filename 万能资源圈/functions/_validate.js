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
