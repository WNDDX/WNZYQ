/**
 * POST /api/upload
 * 通用图片上传（管理页封面图等使用）
 * v301（用户 10-05 00:00）：补回缺失接口
 *
 * ── v7.12（B-03：完善但不删，老板 四.5）─────────────────────────────────────────
 *   第一轮审计 B-03：本接口**只认登录不认权限**（零权限子账号能写桶），
 *   且没有大小上限、没有魔数校验（伪造 MIME 的任意内容会被原样存进 images/）。
 *   现在与 admin/upload-image 同一口径补齐（老板口径：旧入口不删、要完善 ——
 *   因为前台唯一入口 `#fImgUpload`（assets/admin-media.js）走的就是这条）：
 *     ① 权限：sub 需 products.edit 或 products.add（与 upload-image/video/file 完全一致）；
 *     ② 限流：rateLimit(tag 'upload', 60/min) —— 与三个新接口同一个桶；
 *     ③ 大小：10MB 上限（KV 单值硬上限 25MB；图片主图在 upload-image 侧无上限是因为
 *        前端 canvas 先压缩，这里没有压缩环节，给 10MB 兜底，超了明确 413）；
 *     ④ 类型：MIME 白名单（png/jpeg/webp/gif）+ **魔数嗅探** sniffMatchesType（防伪装）；
 *     ⑤ 台账：recordUpload 补记上传人（自动追删通道要用）。
 *   返回结构保持旧调用方兼容：{ ok, key, url }。
 * ========================================================================== */
import { json, requireAuth, recordUpload, sniffMatchesType, rateLimit } from '../_utils.js';

const ALLOWED_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_SIZE = 10 * 1024 * 1024; /* 10MB：KV 单值 25MB 硬上限之内留余量 */

function isKVBucket(bucket) { return typeof bucket.getWithMetadata === 'function'; }

export async function onRequestPost(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  if (auth instanceof Response) return auth;

  /* #116 口径（与 upload-image / upload-video / upload-file 逐字一致）：
     子账号需有 products.edit 或 products.add，防无权者刷存储；super 不限。 */
  if (auth.role !== 'super') {
    const { parsePerms, can } = await import('../_perms.js');
    const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    if (!(can('products.edit', auth.role, _pp) || can('products.add', auth.role, _pp))) {
      return json({ ok: false, msg: '该功能未开放' }, 403);
    }
  }
  /* v432 #39：上传写接口防刷（与三个 admin/upload-* 共用 'upload' 桶，60 次/分钟） */
  if (!rateLimit(request, 'upload', 60)) return json({ ok: false, msg: '操作过于频繁，请于一分钟后重试' }, 429);

  const bucket = env.IMAGE_BUCKET;
  if (!bucket) {
    return json({ ok: false, msg: '图床尚未配置' }, 400);
  }

  let form;
  try { form = await request.formData(); } catch (e) {
    return json({ ok: false, msg: '上传格式不正确' }, 400);
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ ok: false, msg: '未接收到图片文件' }, 400);

  const type = String(file.type || '').toLowerCase();
  const ext = ALLOWED_TYPES[type];
  if (!ext) return json({ ok: false, msg: '只支持常见图片格式（png/jpg/webp/gif）' }, 400);

  /* 大小上限（file.size 由 FormData 解析得到；缺失时按 0 不拦） */
  if (Number(file.size) > MAX_SIZE) {
    return json({ ok: false, msg: '图片体积超过 10MB，请压缩后再上传' }, 413);
  }
  /* 魔数校验（防伪装：声明 image/png 但内容不是 PNG 的直接拒） */
  if (!(await sniffMatchesType(file, type))) {
    return json({ ok: false, msg: '文件格式不符合要求（内容与声明的类型不一致）' }, 400);
  }

  const now = new Date();
  const key = 'images/' + now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + crypto.randomUUID() + '.' + ext;

  if (isKVBucket(bucket)) {
    await bucket.put(key, await file.arrayBuffer(), { metadata: { contentType: type } });
  } else {
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' },
    });
  }
  /* v688（QA 实测 P1）：记上传台账，这是 `global-cleanup` 那条【24 小时内新上传的不删】的唯一依据。
     v705（老板 11-27【失败当成功】专项第 3 条）：台账失败 → 先尽量删掉刚传的，再返回失败，让用户重试。
     v7.22（S-19）：`recordUpload` 现在返回 boolean（成功 true / 失败 false，内部仍 try/catch 不抛）——
     原来它什么都不返回、也不抛，下面那个 `catch` 分支**永远走不到**：台账失败被静默吞掉，
     文件留在桶里却不在 24h 保护台账中（可能立刻被当孤儿删，或永远成孤儿）。
     现在改为按返回值判：false → 回滚刚上传的文件 + 返回 500，让用户重试（台账失败时不给成功）。 */
  let __ledgerOk = false;
  try {
    __ledgerOk = (await recordUpload(env, key, auth.username)) === true;
  } catch (e) {
    __ledgerOk = false;
  }
  if (!__ledgerOk) {
    console.error('[upload] 台账写入失败，已回滚本次上传：', key);
    try { await bucket.delete(key); } catch (e2) { /* 删不掉就留给 global-cleanup 按孤儿兜底 */ }
    return json({ ok: false, msg: '上传记录异常，请重试' }, 500);
  }

  return json({ ok: true, key, url: '/img/' + key });
}
