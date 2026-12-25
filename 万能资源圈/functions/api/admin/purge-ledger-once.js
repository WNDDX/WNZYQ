/* 临时一次性清理：删除旧外链台账表与历史审计（执行后本文件立即删除） */
import { json, requireAuth } from '../../_utils.js';
export async function onRequestPost(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;
  if (auth.role !== 'super') return json({ ok: false, msg: '仅超级管理员' }, 403);
  let dropped = false, auditDel = 0, err = '';
  try { await env.DB.prepare('DROP TABLE IF EXISTS external_links').run(); dropped = true; } catch (e) { err += 'drop:' + e.message + ';'; }
  try { const r = await env.DB.prepare("DELETE FROM audit_log WHERE action LIKE '%外链%' OR target LIKE '%外链%' OR action LIKE '%外链台账%'").run(); auditDel = Number((r.meta && r.meta.changes) || 0); } catch (e2) { err += 'audit:' + e2.message + ';'; }
  return json({ ok: true, dropped, auditDel, err });
}
