/**
 * POST /api/admin/upload-image → 上传图片到自有图仓
 * 绑定名 IMAGE_BUCKET，两种桶都支持（自动识别，均绑到 Pages 的函数绑定里）：
 *   ① KV 命名空间（免费层 1GB 存储，无需绑卡——推荐）
 *   ② R2 存储桶（需绑卡验证；绑了也能用）
 * 需登录。图片通过本站路由 /img/<key> 访问（自家域名 + CDN 缓存，无需填任何公开地址）。
 * R32：改为免绑卡 KV 方案 + 自家路由直出，URL 为相对路径 /img/...
 */
import { clearPublicCache, json, requireAuth , putToBucket, recordUpload, sniffMatchesType, rateLimit } from '../../_utils.js';

const ALLOWED_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

// KV 命名空间特有 getWithMetadata；R2 桶没有
function isKVBucket(bucket) { return typeof bucket.getWithMetadata === 'function'; }

/* v692：把【这张封面已经有小图】写进 products.thumb_ok。
   读侧（/api/products、/api/shop/home）只认这一列，所以每次真的产出小图都得置 1，
   否则资源列表会一直取原图（大图），小图等于白存。
   两个调用点：
     ① 主图上传带 file2（新图，刚传完还没入库 → 通常 0 行命中，但编辑旧资源替换封面时能对上）；
     ② mode=thumb 存量补传成功（老图补回小图，命中 1 行）。
   key 是图仓相对 key（images/YYYY/MM/uuid.ext），库里 img 存的是 '/img/' + key 或裸 key，两种都覆盖。 */
async function markThumbOk(env, key) {
  try {
    if (!key) return 0;
    const r = await env.DB.prepare('UPDATE products SET thumb_ok = 1 WHERE img = ? OR img = ?')
      .bind('/img/' + key, key).run();
    return (r && r.meta && r.meta.changes) || 0;
  } catch (e) { return 0; } /* 列还没加上/库抖动：不改上传结果，读侧下次探测会自愈 */
}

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
    return json({ ok: false, msg: '图床尚未配置（两步即可完成，全程免费，无需绑定支付方式）：① Cloudflare 控制台 → 存储和数据库 → KV → 创建命名空间；② Pages 项目 → 设置 → 函数 → KV 命名空间绑定，变量名填 IMAGE_BUCKET，保存后重新部署，再回来上传' }, 400);
  }

  let form;
  try { form = await request.formData(); } catch (e) {
    return json({ ok: false, msg: '请通过上传按钮选择图片' }, 400);
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ ok: false, msg: '未接收到图片文件' }, 400);

  /* R304 P18（用户 09-30 02:00【列表和管理页用小图】）：mode=thumb 存量补生成——
     管理页后台首次访问发现小图 404 时，前端 canvas 生成 webp 小图补传到原图同目录。
     base=原图 key（须匹配图仓图片正则），小图 key = 同目录 uuid_t.webp。 */
  const THUMB_BASE_RE = /^images\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp|gif)$/i;
  if (String(form.get('mode') || '') === 'thumb') {
    const base = String(form.get('base') || '');
    if (!THUMB_BASE_RE.test(base)) return json({ ok: false, msg: 'base 参数不合法' }, 400);
    if (file.type !== 'image/webp') return json({ ok: false, msg: '小图仅支持 webp 格式' }, 400);
    if (file.size > 2 * 1024 * 1024) return json({ ok: false, msg: '小图体积超过 2MB' }, 400);
    const tkey = base.replace(/\.(png|jpe?g|webp|gif)$/i, '_t.webp');
    if (isKVBucket(bucket)) {
      await bucket.put(tkey, await file.arrayBuffer(), { metadata: { contentType: 'image/webp' } });
    } else {
      await bucket.put(tkey, file.stream(), {
        httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
      });
    }
    /* v7.22（S-19）：recordUpload 返回 boolean；台账失败不拦上传，但要留告警（原 try/catch 永不触发） */
    try { if (!(await recordUpload(env, tkey, auth.username))) console.error('[upload-image] 小图台账写入失败:', tkey); } catch (e) { console.error('[upload-image] 小图台账异常:', e && e.message); }
    await markThumbOk(env, base); /* v692：补传成功 → 对应的资源立刻改走小图 */
    /* v7.22（S-18）：thumb_ok 变了 → 公开缓存必须失效（否则列表最长 20 秒还按原图/旧判断） */
    try { await clearPublicCache(request); } catch (eC) {}
    return json({ ok: true, key: tkey, url: '/img/' + tkey });
  }

  const type = String(file.type || '').toLowerCase();
  const ext = ALLOWED_TYPES[type];
  if (!ext) return json({ ok: false, msg: '不支持该格式' }, 400);
  /* v432 #38：文件头魔数校验——声明类型与真实内容不符即拒（防伪装） */
  if (!(await sniffMatchesType(file, type))) return json({ ok: false, msg: '文件格式不符合要求' }, 400);
  /* R307 U6/U7（用户 09-30 拍板【全系统图片和视频都不做这种限制，取消检查】）：
     后端图片 10MB 硬性拒绝已移除。图片【超 10MB 先压缩】由前端 canvas 链处理
     （admin.js needCompress：非 PNG >1.5MB / PNG >8MB 自动压缩后再传），后端不再拦截。
     平台侧：KV 单值 25MB（Cloudflare 硬上限，代码无法解除）；R2 无限制。 */

  const now = new Date();
  const key = 'images/' + now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + crypto.randomUUID() + '.' + ext;

  if (isKVBucket(bucket)) {
    // KV：内容 + contentType 存 metadata（读的时候取回）
    await bucket.put(key, await file.arrayBuffer(), { metadata: { contentType: type } });
  } else {
    // R2：流式写入 + HTTP 元数据
    await bucket.put(key, file.stream(), {
      httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' },
    });
  }
  /* v688（QA 实测 P1）：**主图也必须记台账**，否则【24 小时内新上传的不删】对图片是假承诺。
     原来整个文件只有上面 `mode=thumb` 那段记了台账，主图（以及下面同请求带的 file2 小图）都没记
     → `global-cleanup.js` 的 `const created = ledger[key]` 取不到 → 刚传的封面图**立刻**被列为可删候选。
     真实后果：用户在编辑弹窗传了封面/详情图但还没保存，任何人点一次【清理无用文件】（已不要密码）就永久删掉，
     再保存就是一条 404 的图片链接。台账失败不影响上传（recordUpload 内部已 try/catch）。 */
  /* v7.22（S-19）：recordUpload 返回 boolean —— 台账失败不拦上传，但必须告警（原来 catch 永不触发） */
  try { if (!(await recordUpload(env, key, auth.username))) console.error('[upload-image] 主图台账写入失败:', key); } catch (e) { console.error('[upload-image] 主图台账异常:', e && e.message); }

  /* R304 P18：file2 = 前端 canvas 生成的小图（最大边 400px、webp、q0.8），随原图同一请求
     提交，存为同目录 uuid_t.webp；缺 file2（老前端/生成失败）不报错，小图缺失读取侧回退原图 */
  const file2 = form.get('file2');
  let hasThumb = false; /* v692：本次请求是否真的产出了小图（决定要不要回 thumbUrl、要不要置 thumb_ok） */
  if (file2 && typeof file2 !== 'string' && file2.size > 0 && file2.size <= 2 * 1024 * 1024) {
    try {
      const tkey = key.replace(/\.(png|jpe?g|webp|gif)$/i, '_t.webp');
      if (isKVBucket(bucket)) {
        await bucket.put(tkey, await file2.arrayBuffer(), { metadata: { contentType: 'image/webp' } });
      } else {
        await bucket.put(tkey, file2.stream(), {
          httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
        });
      }
      /* v688：小图同样记台账 —— 它是独立 key，不记就会【原图受 24h 保护、小图立刻可删】，
         删完列表缩略图全 404（比原图被删更早暴露，但一样是数据损失）。 */
      try { if (!(await recordUpload(env, tkey, auth.username))) console.error('[upload-image] 小图台账写入失败:', tkey); } catch (e) { console.error('[upload-image] 小图台账异常:', e && e.message); }
      hasThumb = true; /* v692 */
      await markThumbOk(env, key); /* v692：本次真的产出了小图 → 该资源可以走小图了 */
      /* v7.22（S-18）：thumb_ok 变化 → 公开列表缓存失效（修「补完小图列表还拿原图」） */
      try { await clearPublicCache(request); } catch (eC) {}
    } catch (e) { /* 小图写失败不阻塞原图 */ }
  }

  // R32：图片走自家路由 /img/<key>（相对路径，浏览器自动用当前域名），无需任何公开地址配置
  /* v692：顺带回一个 thumbUrl——新图（含 file2 小图）上传后前端即可知道小图地址，
     不需要再去 HEAD 探测一次。没产出小图时为 ''。 */
  return json({ ok: true, key, url: '/img/' + key, thumbUrl: hasThumb ? ('/img/' + key.replace(/\.(png|jpe?g|webp|gif)$/i, '_t.webp')) : '' });
}
