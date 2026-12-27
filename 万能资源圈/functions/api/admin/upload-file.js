/**
 * POST /api/admin/upload-file → 上传任意文件到自有仓（复用 IMAGE_BUCKET）
 * v320（用户 10-05 22:37）：文件与图片/视频共用同一存储体系（IMAGE_BUCKET），
 * 存到 files/ 目录，通过 /files/<key> 下载。单文件 25MB 前端已拦截，后端做兜底保险。
 */
import { json, requireAuth , putToBucket, sniffMatchesType, rateLimit } from '../../_utils.js';

const MAX_FILE_SIZE = 25 * 1024 * 1024;

function isKVBucket(bucket) { return typeof bucket.getWithMetadata === 'function'; }

export async function onRequestPost(context) {
  const { env, request } = context;
  const auth = await requireAuth(env, request);
  /* v633：这一句必须紧跟在 requireAuth 后面。原来它写在本段末尾，于是【未登录/会话过期】时
     auth 实际是个 Response，auth.role 取到 undefined，请求掉进子账号分支、拿到 403【该功能未开放】——
     用户会话过期后看到的是权限错误，而不是【请重新登录】，前端也不会跳登录页。 */
  if (auth instanceof Response) return auth;
  /* #116：上传是资源编辑的一部分——sub 需有新增或编辑权限（防无权者刷存储）；super 不限 */
  if (auth.role !== 'super') {
    const { parsePerms, can } = await import('../../_perms.js');
    const _pp = typeof auth.perms === 'string' ? parsePerms(auth.perms) : null;
    if (!(can('products.edit', auth.role, _pp) || can('products.add', auth.role, _pp))) {
      return json({ ok: false, msg: '该功能未开放' }, 403);
    }
  }
  /* v432 #39：上传写接口防刷（30 次/分钟） */
  if (!rateLimit(request, 'upload', 60)) return json({ ok: false, msg: '操作过于频繁，请于一分钟后重试' }, 429);

  const bucket = env.IMAGE_BUCKET;
  if (!bucket) {
    return json({ ok: false, msg: '图片存储未配置' }, 400);
  }

  let form;
  try { form = await request.formData(); } catch (e) {
    return json({ ok: false, msg: '上传格式不正确' }, 400);
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ ok: false, msg: '未接收到文件' }, 400);

  if (file.size > MAX_FILE_SIZE) {
    return json({ ok: false, msg: '文件体积超过 25MB', error: 'size' }, 413);
  }

  const now = new Date();
  const extMatch = String(file.name || '').match(/\.([a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'bin';
  /* v348 条36：文件类型白名单——原先什么扩展名都能传，只看大小 25MB。
     现在只允许下面这些（与 files 路由 guessType 的映射一一对应，别处不会拿到不认识的类型）。 */
  const ALLOW = ['pdf','zip','rar','7z','tar','gz','doc','docx','xls','xlsx','ppt','pptx',
    'txt','md','json','csv','mp3','wav','ogg','flac','mp4','webm','avi','mov',
    'png','jpg','jpeg','webp','gif'];
  if (ALLOW.indexOf(ext) === -1) {
    return json({ ok: false, msg: '不支持的文件类型：.' + ext }, 400);
  }
  const key = 'files/' + now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + crypto.randomUUID() + '.' + ext;

  if (isKVBucket(bucket)) {
    await bucket.put(key, await file.arrayBuffer(), { metadata: { contentType: file.type || 'application/octet-stream', filename: file.name || '' } });
  } else {
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' },
      customMetadata: { filename: file.name || '' },
    });
  }

  /* v7.22（S-19）：recordUpload 返回 boolean —— 台账失败不拦上传，但要告警（原 catch 永不触发） */
  try { if (!(await recordUpload(env, key, auth.username))) console.error('[upload-file] 台账写入失败:', key); } catch (e) { console.error('[upload-file] 台账异常:', e && e.message); }
  return json({ ok: true, key, url: '/files/' + key });
}
