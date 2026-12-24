/**
 * v439 #116 多管理员子账号管理（仅 super 或有 users 权限者）
 * GET    /api/admin/users          → 列表（含权限/状态/备注/最近登录/子树规模）
 * POST   /api/admin/users          → 创建 { username, password, note, perms, parentId }
 * PUT    /api/admin/users          → 编辑 { id, op: 'update'|'resetpwd'|'status'|'transfer'|'move', ... }
 * DELETE /api/admin/users?id=      → 删除（其下级账号统一上移成为超级管理员下级）
 * 安全：授出权限必须是授者权限子集；防环；动作全部留痕
 */
import { audit, ensureAdminUsers, ensureSoftDelete, hashPasswordNew, json, readJSON, requireAuth } from '../../_utils.js';
import { parsePerms, superPerms, validateGrant, treeMoveOk } from '../../_perms.js';

/* #116 复检修正：范围锁勾一级分类自动含其下二级（否则二级资源看不到） */
async function expandCatsScope(env, ids) {
  if (!Array.isArray(ids) || !ids.length) return ids;
  const clean = ids.map(Number).filter(x => x > 0);
  if (!clean.length) return [];
  const ph = clean.map(() => '?').join(',');
  const { results } = await env.DB.prepare(
    `SELECT id FROM categories WHERE deleted_at IS NULL AND (id IN (${ph}) OR parent_id IN (${ph}))`
  ).bind(...clean, ...clean).all();
  const set = new Set(clean);
  for (const r of (results || [])) set.add(Number(r.id));
  return Array.from(set);
}

/* 当前操作者权限对象（super 用 superPerms） */
function myPerms(me) {
  return me.role === 'super' ? superPerms() : parsePerms(me.perms);
}

/* ===== v7.12（B-02 + L-03 + 老板 三.3=A）账号权限三件套 =====
   ① B-02：`PUT /api/admin/users` 缺 op 时原来默认走 `update`（最危险的那条）→ 一次漏传 op
      就把目标账号权限清空。现在 op 缺失 → 400「缺少操作类型」。
   ② L-03：后台「编辑账号→保存」提交的 perms 是由面板勾选框**重算**的，面板上没勾选框的权限键
      （system.file / settings.write / danger.backup…）会被静默抹掉。现在 `update` 只覆盖
      **本次提交里出现过的键**，未提交的组 / 范围锁（catsScope/codeScope/annScope）/ users 布尔
      一律保留旧值；`perms` 压根没提交 → 整个权限原样保留（只改 note）。
   ③ 老板 三.3=A：维护权限（清文件/清缓存/备份恢复等，即 system.* / danger.*）**只给总管理员**，
      不授给子账号 → 创建/更新时若含这些键 → 400 明确提示；历史遗留的 system/danger 组在
      下一次保存时自动剥掉（总管理员自身权限不受影响 —— 它不在 admin_users 表里）。 */
const SUPER_ONLY_GROUPS = ['system', 'danger'];

/** 列出 perms 里为真的 system.* / danger.* 键（用于 400 提示） */
function superOnlyKeys(perms) {
  const bad = [];
  if (!perms || typeof perms !== 'object' || Array.isArray(perms)) return bad;
  for (const g of SUPER_ONLY_GROUPS) {
    const grp = perms[g];
    if (grp == null) continue;
    if (typeof grp === 'object' && !Array.isArray(grp)) {
      for (const k of Object.keys(grp)) { if (grp[k]) bad.push(g + '.' + k); }
    } else if (grp) {
      bad.push(g);
    }
  }
  return bad;
}

/** 剥掉 system / danger 两组（子账号不允许拥有） */
function stripSuperOnly(perms) {
  const out = (perms && typeof perms === 'object' && !Array.isArray(perms)) ? Object.assign({}, perms) : {};
  for (const g of SUPER_ONLY_GROUPS) { if (Object.prototype.hasOwnProperty.call(out, g)) delete out[g]; }
  return out;
}

/** 解析库里的 perms 串为对象（坏 JSON → {}） */
function parsePermsObj(raw) {
  try {
    const o = JSON.parse(raw || '{}');
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}

/**
 * 合并权限：只覆盖 incoming 里**出现过**的键（组级整组覆盖），
 * 没出现的组 / catsScope / codeScope / annScope / users 全部保留旧值（L-03）。
 */
function mergePerms(oldRaw, incoming) {
  const old = parsePermsObj(oldRaw);
  const out = Object.assign({}, old);
  const inc = (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) ? incoming : {};
  for (const k of Object.keys(inc)) { out[k] = inc[k]; }
  return out;
}

const SUPER_ONLY_MSG = 'system.* / danger.* 权限仅超级管理员可拥有，不能授予子账号';

/* 取自己的后代 id 集合（防环用） */
async function descendantIds(env, rootId) {
  const all = await env.DB.prepare('SELECT id, parent_id FROM admin_users WHERE deleted_at IS NULL').all(); /* v684：已删账号不进树，否则子管理员还能对它操作 */
  const byParent = {};
  for (const r of (all.results || [])) { (byParent[r.parent_id] = byParent[r.parent_id] || []).push(r.id); }
  const out = [];
  const walk = (id) => { (byParent[id] || []).forEach(cid => { out.push(cid); walk(cid); }); };
  walk(rootId);
  return out;
}

export async function onRequestGet(context) {
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  const me = await requireAuth(env, request);
  if (me instanceof Response) return me;
  const { can, parsePerms } = await import('../../_perms.js');
  const perms = typeof me.perms === 'string' ? parsePerms(me.perms) : null;
  /* v673（老板：账号 6 项要各自生效）：`users` 只是【能不能进账号管理页】的总闸，
     进页面后每个动作再要自己的细分权限。列表 = account.view。 */
  if (!can('users', me.role, perms) || !can('account.view', me.role, perms)) return json({ ok: false, msg: '该功能未开放' }, 403);
  /* super 看全部；sub 管理员看自己名下整棵树 */
  let rows;
  if (me.role === 'super') {
    rows = (await env.DB.prepare("SELECT id, username, role, parent_id, perms, status, note, created_at, last_seen FROM admin_users WHERE deleted_at IS NULL ORDER BY id ASC").all()).results || [];
  } else {
    const all = (await env.DB.prepare("SELECT id, username, role, parent_id, perms, status, note, created_at, last_seen FROM admin_users WHERE deleted_at IS NULL ORDER BY id ASC").all()).results || [];
    const mine = all.filter(r => r.id === me.id);
    const byParent = {};
    all.forEach(r => { (byParent[r.parent_id] = byParent[r.parent_id] || []).push(r); });
    const tree = [];
    const walk = id => (byParent[id] || []).forEach(r => { tree.push(r); walk(r.id); });
    walk(me.id);
    rows = mine.concat(tree);
  }
  const safe = rows.map(r => ({
    id: r.id, username: r.username, role: r.role, parentId: r.parent_id,
    perms: r.perms, status: r.status, note: r.note, createdAt: r.created_at, lastSeen: r.last_seen,
    subtreeCount: 0,
  }));
  /* 子树规模（列表展示用） */
  const byParent = {};
  safe.forEach(r => { (byParent[r.parentId] = byParent[r.parentId] || []).push(r); });
  const cnt = r => { let n = 0; (byParent[r.id] || []).forEach(c => { n += 1 + cnt(c); }); return n; };
  safe.forEach(r => { r.subtreeCount = cnt(r); });
  /* #116：直接下级数（删除确认文案口径——只有直接下级上移到超级管理员） */
  safe.forEach(r => { r.childrenCount = (byParent[r.id] || []).length; });
  return json({ ok: true, list: safe, me: { id: me.id, username: me.username, role: me.role } });
}

export async function onRequestPost(context) {
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  const me = await requireAuth(env, request);
  if (me instanceof Response) return me;
  const { can, parsePerms } = await import('../../_perms.js');
  const myPermsObj = typeof me.perms === 'string' ? parsePerms(me.perms) : null;
  if (!can('users', me.role, myPermsObj) || !can('account.add', me.role, myPermsObj)) return json({ ok: false, msg: '该功能未开放' }, 403);

  const b = await readJSON(request);
  const username = String(b.username || '').trim();
  const password = String(b.password || '');
  const note = String(b.note || '').slice(0, 100);
  const parentId = me.role === 'super' ? (Number(b.parentId) || 0) : me.id; /* 子管理员只能挂在自己名下 */
  if (!/^[A-Za-z0-9_\-]{2,20}$/.test(username)) return json({ ok: false, msg: '账号长度 2 至 20 位，仅限字母与数字' }, 400);
  if (password.length < 6 || password.length > 50) return json({ ok: false, msg: '密码长度 6 至 50 位' }, 400);

  const dup = await env.DB.prepare('SELECT id FROM admin_users WHERE username = ?').bind(username).first();
  const dupA = await env.DB.prepare('SELECT id FROM admins WHERE username = ?').bind(username).first();
  if (dup || dupA) return json({ ok: false, msg: '该账号已存在' }, 400);

  /* 权限子集校验（授出权限必须是自己的子集） */
  const grantorPerms = myPerms(me);
  /* v7.12（老板 三.3=A）：system.* / danger.* 只给总管理员 —— 显式授予子账号直接 400（不静默丢弃） */
  {
    const _badSuper = superOnlyKeys(b.perms);
    if (_badSuper.length) return json({ ok: false, msg: SUPER_ONLY_MSG + '：' + _badSuper.join('、') }, 400);
  }
  const v = validateGrant(b.perms || {}, me.role, grantorPerms);
  if (!v.ok) return json({ ok: false, msg: '权限超出当前账号范围：' + v.violations.join('、') }, 400);
  /* 范围校验：parentId 必须是自己的下级树内账号或自己（防认错爹） */
  if (parentId !== 0 && me.role === 'super') {
    /* 超级管理员可挂任意已有账号下 */
    const t = await env.DB.prepare('SELECT id FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(parentId).first(); /* v684：不许挂到已删账号名下（否则列表看不见但能登录干活） */
    if (!t) return json({ ok: false, msg: '上级账号不存在' }, 400);
  }

  const { salt, hash } = await hashPasswordNew(password);
  try { if (b.perms && Array.isArray(b.perms.catsScope)) b.perms.catsScope = await expandCatsScope(env, b.perms.catsScope); } catch (e) { /* 展开失败按原勾选 */ }
  /* v7.12：落库前剥掉 system/danger（上面已显式拒绝，这里只是双保险） */
  const permsJson = JSON.stringify(stripSuperOnly(b.perms || {}));
  const r = await env.DB.prepare('INSERT INTO admin_users (username, pwd_hash, salt, role, parent_id, perms, status, note) VALUES (?, ?, ?, ?, ?, ?, 1, ?)')
    .bind(username, hash, salt, 'sub', parentId, permsJson, note).run();
  /* v677（实测发现）：D1 的 `meta.last_row_id` **不可靠**——批量连续插入时返回的是自增值而非真实 rowid
     （实测返回 158/159/160，真实 id 是 155/156/157）。调用方拿这个 id 去 DELETE 会删错人。
     改成插入后按 username 回查一次；回查失败才退回 last_row_id（保持兼容）。 */
  const ins = await env.DB.prepare('SELECT id FROM admin_users WHERE username = ?').bind(username).first();
  await audit(env, request, '创建子账号', username + (note ? '（' + note + '）' : ''));
  return json({ ok: true, id: ins ? ins.id : (r.meta && r.meta.last_row_id) });
}

export async function onRequestPut(context) {
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  const me = await requireAuth(env, request);
  if (me instanceof Response) return me;
  const { can, parsePerms } = await import('../../_perms.js');
  const myPermsObj = typeof me.perms === 'string' ? parsePerms(me.perms) : null;
  /* v673：先读 body 才能按 op 判权——每个 op 一个细分权限：
     update→account.edit｜resetpwd→account.pwd｜status→account.status｜move/transfer→account.sub */
  const b = await readJSON(request);
  const id = Number(b.id) || 0;
  /* v7.12（B-02）：op **必须显式给**。原来 `String(b.op || 'update')` —— 漏传 op 就走最危险的
     update 分支，把目标账号权限整体覆盖成 `{}`（实测改一次状态就把权限清空）。 */
  const op = String(b.op == null ? '' : b.op).trim();
  const __ACT = { update: 'account.edit', resetpwd: 'account.pwd', status: 'account.status', move: 'account.sub', transfer: 'account.sub' };
  if (!can('users', me.role, myPermsObj)) return json({ ok: false, msg: '该功能未开放' }, 403);
  if (!op) return json({ ok: false, msg: '缺少操作类型（op），可选：update / resetpwd / status / move / transfer' }, 400);
  if (!can(__ACT[op] || 'account.edit', me.role, myPermsObj)) return json({ ok: false, msg: '该功能未开放' }, 403);
  if (!id) return json({ ok: false, msg: '缺少账号 ID' }, 400);
  const target = await env.DB.prepare('SELECT id, username, role, parent_id, perms, note FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(id).first(); /* v684 */
  if (!target) return json({ ok: false, msg: '账号不存在' }, 404);
  /* 权限边界：sub 管理员只能操作自己名下整棵树；super 全部 */
  if (me.role !== 'super') {
    const desc = await descendantIds(env, me.id);
    if (desc.indexOf(id) === -1) return json({ ok: false, msg: '该功能未开放' }, 403);
  }

  if (op === 'update') {
    /* ===== v7.12（B-02 后半 + L-03）：`update` 不再整体覆盖 perms =====
       · `perms` 没提交（undefined/null）→ **原样保留**旧权限（只改 note）；
       · `perms` 提交了 → 只覆盖提交里出现过的键（组级整组覆盖），
         未提交的组 / catsScope / codeScope / annScope / users 保留旧值
         （否则后台面板上没勾选框的 system.file / settings.write / danger.backup 会被静默抹掉）；
       · system.* / danger.* 显式授予子账号 → 400（老板 三.3=A）；历史遗留的在写回时剥掉。 */
    const hasPerms = Object.prototype.hasOwnProperty.call(b, 'perms') && b.perms !== undefined && b.perms !== null;
    let finalPerms;
    if (hasPerms) {
      const incoming = (b.perms && typeof b.perms === 'object' && !Array.isArray(b.perms)) ? b.perms : {};
      const _badSuper = superOnlyKeys(incoming);
      if (_badSuper.length) return json({ ok: false, msg: SUPER_ONLY_MSG + '：' + _badSuper.join('、') }, 400);
      /* 子集校验只看「这次提交的部分」（合并保留下来的历史键不重复校验，
         否则给一个老账号改备注就会被"超出范围"挡住，动不了） */
      const v = validateGrant(incoming, me.role, myPerms(me));
      if (!v.ok) return json({ ok: false, msg: '权限超出当前账号范围：' + v.violations.join('、') }, 400);
      /* #116 复检修正：范围勾选展开子分类（与创建口径一致） */
      try { if (Array.isArray(incoming.catsScope)) incoming.catsScope = await expandCatsScope(env, incoming.catsScope); } catch (e) { /* 展开失败按原勾选 */ }
      finalPerms = stripSuperOnly(mergePerms(target.perms, incoming));
    } else {
      finalPerms = stripSuperOnly(parsePermsObj(target.perms));
    }
    /* note 同理：没提交就保留旧备注（原来一律写成空串） */
    const note = (b.note !== undefined && b.note !== null) ? String(b.note).slice(0, 100) : String(target.note || '');
    await env.DB.prepare('UPDATE admin_users SET perms = ?, note = ? WHERE id = ?')
      .bind(JSON.stringify(finalPerms), note, id).run();
    await audit(env, request, '修改子账号权限', target.username + (note ? '（' + note + '）' : ''));
    return json({ ok: true, perms: finalPerms, note: note });
  }
  if (op === 'resetpwd') {
    /* 绝对管理权：super 改任何下级密码，不需要旧密码 */
    const password = String(b.password || '');
    if (password.length < 6 || password.length > 50) return json({ ok: false, msg: '密码长度 6 至 50 位' }, 400);
    const { salt, hash } = await hashPasswordNew(password);
    await env.DB.prepare('UPDATE admin_users SET pwd_hash = ?, salt = ? WHERE id = ?').bind(hash, salt, id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(id, 'u').run(); /* 改密即踢下线 */
    await audit(env, request, '重置子账号密码', target.username);
    return json({ ok: true });
  }
  if (op === 'status') {
    const status = Number(b.status) ? 1 : 0;
    /* v7xx（权限审计 M4：被上级冻结的账号可自行解冻 / 下级可解冻上级冻的人）。
       风险：`account.status` 是个双向开关，原来只判「有没有这个权限」，不判方向。
       于是①有 account.status 的子账号能把自己树上【被超级管理员冻结】的账号解冻——
       让【应急冻结/单人冻结】这个止血动作失效（冻结了等于没冻）。
       口径：**解冻只能超级管理员做**。冻结(sub→0)不受影响，子账号照旧可用。
       ⚠ 为什么不必为「子账号自己解冻自己」留例外：本函数上面 :147-150 的范围锁对
         `id === me.id` 本身就不放行（descendantIds 不含自己），子账号根本走不到这里；
         而真正被冻结的账号连登录都过不了（getAuthAdmin 见 status=0 直接返回 null）——
         所以"自救"这条路径客观上不存在，一刀切不会造成任何"冻住解不开"的死结。 */
    if (status === 1 && me.role !== 'super') {
      return json({ ok: false, msg: '解冻需由超级管理员操作' }, 403);
    }
    await env.DB.prepare('UPDATE admin_users SET status = ? WHERE id = ?').bind(status, id).run();
    if (!status) await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(id, 'u').run(); /* 停用即踢下线 */
    await audit(env, request, status ? '解冻账号' : '冻结账号', target.username);
    return json({ ok: true });
  }
  if (op === 'move') {
    /* 挪树：换上级。防环 + sub 只能挪自己树内 */
    const newParent = Number(b.newParentId) || 0;
    const desc = await descendantIds(env, id);
    if (!treeMoveOk(newParent, id, desc)) return json({ ok: false, msg: '不可将本人或下属设为上级' }, 400);
    if (me.role !== 'super') {
      if (newParent !== 0 && newParent !== me.id) {
        const descMe = await descendantIds(env, me.id);
        if (descMe.indexOf(newParent) === -1) return json({ ok: false, msg: '仅可转移至本人名下' }, 403);
      }
    } else if (newParent !== 0) {
      const t = await env.DB.prepare('SELECT id FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(newParent).first(); /* v684 */
      if (!t) return json({ ok: false, msg: '上级账号不存在' }, 400);
    }
    await env.DB.prepare('UPDATE admin_users SET parent_id = ? WHERE id = ?').bind(newParent, id).run();
    await audit(env, request, '调整子账号上级', target.username + ' → ' + (newParent === 0 ? '超级管理员' : '#' + newParent));
    return json({ ok: true });
  }
  if (op === 'transfer') {
    /* 离职交接：把该账号（可选含子树）的资源与子树移交目标账号 */
    const toId = Number(b.toId) || 0;
    const to = await env.DB.prepare('SELECT id, username, role, status FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(toId).first(); /* v684：资源不能交接给已删账号 */
    if (!to || !to.status) return json({ ok: false, msg: '接收账号不存在或已停用' }, 400);
    if (toId === id) return json({ ok: false, msg: '不可交接给本人' }, 400);
    /* v7xx（权限审计 M3：交接的接收方不校验账号树）。
       风险：原来只校验「接收账号存在且启用」，于是持 account.sub 的子账号能把
       自己名下（含子树）的资源 `created_by` 一把改到**任意他人**名下——
       自己范围里"资源消失"、别人平白多出一批资源，属于跨树越权。
       口径与 :147-150 的「操作对象必须在本人树内」完全一致：非超管的接收方只能是
       自己的后代，或者自己本人（把下属资源收编回自己名下是合法动作，不能误伤）。 */
    if (me.role !== 'super') {
      const descTo = await descendantIds(env, me.id);
      if (toId !== me.id && descTo.indexOf(toId) === -1) {
        return json({ ok: false, msg: '接收账号不在当前账号树内' }, 403);
      }
    }
    const includeTree = !!b.includeTree;
    let ids = [id];
    if (includeTree) ids = [id].concat(await descendantIds(env, id));
    for (const uid of ids) {
      await env.DB.prepare('UPDATE products SET created_by = ? WHERE created_by = (SELECT username FROM admin_users WHERE id = ?)').bind(to.username, uid).run();
    }
    await audit(env, request, '子账号资源交接', target.username + ' → ' + to.username + (includeTree ? '（含子树 ' + ids.length + ' 个账号）' : ''));
    return json({ ok: true, moved: ids.length });
  }
  return json({ ok: false, msg: '未知操作' }, 400);
}

export async function onRequestDelete(context) {
  const { env, request } = context;

  await ensureSoftDelete(env); /* v440：先迁移软删列（线上旧库无此列，缺它接口 500） */  await ensureAdminUsers(env);
  const me = await requireAuth(env, request);
  if (me instanceof Response) return me;
  const { can, parsePerms } = await import('../../_perms.js');
  const myPermsObj = typeof me.perms === 'string' ? parsePerms(me.perms) : null;
  if (!can('users', me.role, myPermsObj) || !can('account.del', me.role, myPermsObj)) return json({ ok: false, msg: '该功能未开放' }, 403);
  const url = new URL(request.url);
  const id = Number(url.searchParams.get('id')) || 0;
  if (!id) return json({ ok: false, msg: '缺少账号 ID' }, 400);
  const target = await env.DB.prepare('SELECT id, username, role FROM admin_users WHERE id = ? AND deleted_at IS NULL').bind(id).first(); /* v684：已删账号不能再被删一次（会把 60 天计时清零） */
  if (!target) return json({ ok: false, msg: '账号不存在' }, 404);
  if (me.role !== 'super') {
    const desc = await descendantIds(env, me.id);
    if (desc.indexOf(id) === -1) return json({ ok: false, msg: '该功能未开放' }, 403);
  }
  /* 拍板规则：删除后其下级账号统一上移成为超级管理员（parent=0）的下级 */
  await env.DB.prepare('UPDATE admin_users SET parent_id = 0 WHERE parent_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ? AND utype = ?').bind(id, 'u').run();
  /* v680（老板 11-21：账号要能进回收站）：原来直接 DELETE 硬删，删错只能重建。
     改成软删——打 deleted_at 标记，进【回收站】保留 60 天，可恢复可彻底删。 */
  try { await env.DB.prepare("ALTER TABLE admin_users ADD COLUMN deleted_at TEXT").run(); } catch (e) {}
  /* v687（修【恢复会把冻结变回启用】）：软删时把**删除前**的 status 存进 `status_before`，恢复时还原。
     `SET status_before = status` 读的是**同一行的旧值**（SQL 的 UPDATE 所有赋值表达式都按旧行求值），
     所以先冻结（status=0）再删除的账号，status_before 记的是 0；正常账号记的是 1。
     本列由 `_utils.ensureAdminUsers()` 统一 ALTER 出来（本函数入口已调用），这里不再重复加列。 */
  await env.DB.prepare("UPDATE admin_users SET deleted_at = datetime('now'), status_before = status, status = 0 WHERE id = ?").bind(id).run();
  await audit(env, request, '删除子账号（已移入回收站）', target.username + '（其下级已上移至超级管理员名下，账号可在回收站恢复）');
  return json({ ok: true });
}
