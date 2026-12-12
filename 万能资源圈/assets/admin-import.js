/* ===== v431 批量导入（平台设置，智能表格）=====
 复用：SpreadsheetML 多工作表格式（与统计导出同源）、现有弹窗骨架、现有 api() 入库接口。
 流程：下载模板（自动带下拉）→ 上传 → 预览纠错 → 确认导入 → 可撤销提示。 */
(function () {
 'use strict';
 var NS = 'urn:schemas-microsoft-com:office:spreadsheet';

 /* v781（老板 2026-12-06）：加载过程【只留闪光骨架，中间任何"加载/正在读取"文字全部去掉】。
  .sk-line 的流光背景由 admin.css / ui-common.css 全站一份提供，这里只生成灰条，
  aria-busy + aria-hidden：读屏知道在忙，但不会把占位念给用户听。 */
 function __phSkel(n, cls) {
  var cnt = n || 4;
  var rows = '';
  for (var i = 0; i < cnt; i++) {
   var w = i % 3 === 0 ? '58%' : (i % 3 === 1 ? '92%' : '76%');
   rows += '<div class="sk-line" style="height:13px;width:' + w + ';margin:9px 0"></div>';
  }
  /* 注意：.sk-line 的流光背景由祖先 .skel 提供（ui-common.css），所以灰条必须包在 .skel 里 */
  return '<div class="' + (cls || 'extc-loading') + '" aria-busy="true"><div class="skel" aria-hidden="true">' + rows + '</div></div>';
 }

 /* v545：转义统一复用 ui-common 的 escapeHtml（全站唯一实现，连引号一起转），本地不再各写一份 */
 var esc = window.escapeHtml || function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };

 /* 由现有分类生成【选项】表数据（下拉源） */
 function catOptions() {
 var cats = (window.state && state.categories) || [];
 return cats.map(function (c) { return c.name; });
 }

 /* 生成 SpreadsheetML 模板：分类/资源/类型/公告 四表 + 选项表（下拉源）
 v443 条5（老板拍板）：①信息要全面——资源带定时显示/隐藏时间列，新增【类型】表（类型名/价格/资源码/状态）；
 ②分类列恢复下拉选择（选项表=现有分类自动生成，不用手打）；③【使用说明】表不恢复（v442 已拍板去除）。 */
 /* ===== v456：真 .xlsx 生成与解析（纯 JS，不引第三方库）=====
 老板拍板：模板里的【所属分类 / 显示状态 / 分类级别】必须是**单元格下拉**，点一下出小箭头直接选，不用手打。
 老的 .xls（SpreadsheetML 2003）那种写法 Excel/WPS 里下拉箭头根本出不来（只有 Data 类型，没有 validation），
 所以这里改成生成标准 OOXML .xlsx：手写一份不压缩(store)的 zip，里面放 worksheet + dataValidations。
 上传时同一个文件也要能读回来 —— 用户用 Excel/WPS 存过之后是压缩包，故解析器同时支持 store 与 deflate。 */

 var __crcT = (function () { var t = [], n, k, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) { c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); } t[n] = c >>> 0; } return t; })();
 function __crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) { c = __crcT[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); } return (c ^ 0xFFFFFFFF) >>> 0; }
 function __u16(n) { return [n & 255, (n >>> 8) & 255]; }
 function __u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }

 /* 组装 zip（stored，不压缩：xlsx 体积小，省掉压缩库，任何解压器都认） */
 function __zip(files) {
 var enc = new TextEncoder(), parts = [], central = [], offset = 0, i;
 for (i = 0; i < files.length; i++) {
 var f = files[i], nb = enc.encode(f.name), crc = __crc32(f.data), sz = f.data.length;
 var lh = [].concat(__u32(0x04034b50), __u16(20), __u16(0x0800), __u16(0), __u16(0x5000), __u16(0x5D62),
 __u32(crc), __u32(sz), __u32(sz), __u16(nb.length), __u16(0));
 parts.push(new Uint8Array(lh), nb, f.data);
 central.push({ name: nb, crc: crc, size: sz, off: offset });
 offset += lh.length + nb.length + sz;
 }
 var cd = [], cdSize = 0;
 for (i = 0; i < central.length; i++) {
 var c = central[i];
 var h = [].concat(__u32(0x02014b50), __u16(20), __u16(20), __u16(0x0800), __u16(0), __u16(0x5000), __u16(0x5D62),
 __u32(c.crc), __u32(c.size), __u32(c.size), __u16(c.name.length), __u16(0), __u16(0), __u16(0), __u16(0), __u32(0), __u32(c.off));
 cd.push(new Uint8Array(h), c.name);
 cdSize += h.length + c.name.length;
 }
 var eocd = new Uint8Array([].concat(__u32(0x06054b50), __u16(0), __u16(0), __u16(files.length), __u16(files.length), __u32(cdSize), __u32(offset), __u16(0)));
 var total = offset + cdSize + eocd.length, out = new Uint8Array(total), pos = 0;
 parts.concat(cd, [eocd]).forEach(function (b) { out.set(b, pos); pos += b.length; });
 return out;
 }

 function __colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

 var __XLSX_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 var __REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

 /* 单表 XML：rows 为二维数组（首行=表头），dv 为下拉定义数组 */
 function __sheetXml(cfg) {
 var hdr = cfg.headerRows == null ? 1 : cfg.headerRows;
 var cols = '';
 if (cfg.widths && cfg.widths.length) {
 cols = '<cols>' + cfg.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
 }
 var rowsXml = cfg.rows.map(function (r, ri) {
 var cells = r.map(function (v, ci) {
 var ref = __colName(ci) + (ri + 1);
 var st = ri < hdr ? 1 : 2; /* 1=表头（粗体+浅蓝底） 2=数据区（细边框） */
 if (v === '' || v == null) return '<c r="' + ref + '" s="' + st + '"/>';
 return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + esc(String(v)) + '</t></is></c>';
 }).join('');
 return '<row r="' + (ri + 1) + '"' + (ri < hdr ? ' ht="26" customHeight="1"' : '') + '>' + cells + '</row>';
 }).join('');
 var dv = '';
 if (cfg.dv && cfg.dv.length) {
 dv = '<dataValidations count="' + cfg.dv.length + '">' + cfg.dv.map(function (d) {
 /* v537（老板）：模板里不要那些一弹出就挡半屏的说明气泡了——只留下拉本身，填错才提示 */
 return '<dataValidation type="list" allowBlank="1" showInputMessage="0" showErrorMessage="1"' +
 ' errorTitle="只能选列表里的值" error="' + esc(d.err || '请点单元格右侧的小三角，从列表里选；不要自己输入。') + '"' +
 ' sqref="' + d.sqref + '"><formula1>' + esc(d.formula) + '</formula1></dataValidation>';
 }).join('') + '</dataValidations>';
 }
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<worksheet xmlns="' + __XLSX_NS + '">' +
 '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + hdr + '" topLeftCell="A' + (hdr + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
 '<sheetFormatPr defaultRowHeight="20"/>' + cols +
 '<sheetData>' + rowsXml + '</sheetData>' + dv +
 '</worksheet>';
 }

 var __STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<styleSheet xmlns="' + __XLSX_NS + '">' +
 '<fonts count="2"><font><sz val="11"/><name val="等线"/></font><font><b/><sz val="11"/><color rgb="FF1B3A57"/><name val="等线"/></font></fonts>' +
 '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
 '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF3FD"/><bgColor indexed="64"/></patternFill></fill></fills>' +
 '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
 '<border><left style="thin"><color rgb="FFD6E4F0"/></left><right style="thin"><color rgb="FFD6E4F0"/></right><top style="thin"><color rgb="FFD6E4F0"/></top><bottom style="thin"><color rgb="FFD6E4F0"/></bottom><diagonal/></border></borders>' +
 '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
 '<cellXfs count="3">' +
 '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
 '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
 '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
 '</cellXfs>' +
 '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
 '</styleSheet>';

 /* sheets: [{name, rows, widths, dv}] → Uint8Array */
 function __buildXlsx(sheets) {
 var enc = new TextEncoder();
 var files = [];
 var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
 '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
 '<Default Extension="xml" ContentType="application/xml"/>' +
 '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
 '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
 sheets.map(function (sh, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
 '</Types>';
 files.push({ name: '[Content_Types].xml', data: enc.encode(ct) });
 files.push({ name: '_rels/.rels', data: enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
 '<Relationship Id="rId1" Type="' + __REL_NS + '/officeDocument" Target="xl/workbook.xml"/>' +
 '</Relationships>') });

 /* v523（老板：模板里还是点不出下拉）——原来 dataValidation 直接写【选项!$A$2:$A$31】跨表区域，
 这个写法在 Excel 里能用、在不少 WPS 版本里会静默失效（下拉箭头不出现）。改成【定义名称】引用，
 Excel 与 WPS 都认，这是兼容性最好的做法。 */
 var allNames = [];
 sheets.forEach(function (sh) { (sh.names || []).forEach(function (n) { allNames.push(n); }); });
 var defNames = allNames.length
 ? '<definedNames>' + allNames.map(function (n) { return '<definedName name="' + esc(n.name) + '">' + esc(n.ref) + '</definedName>'; }).join('') + '</definedNames>'
 : '';
 var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<workbook xmlns="' + __XLSX_NS + '" xmlns:r="' + __REL_NS + '"><sheets>' +
 sheets.map(function (sh, i) { return '<sheet name="' + esc(sh.name) + '" sheetId="' + (i + 1) + '"' + (sh.hidden ? ' state="hidden"' : '') + ' r:id="rId' + (i + 1) + '"/>'; }).join('') +
 '</sheets>' + defNames + '</workbook>';
 files.push({ name: 'xl/workbook.xml', data: enc.encode(wb) });

 var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
 '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
 sheets.map(function (sh, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + __REL_NS + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
 '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + __REL_NS + '/styles" Target="styles.xml"/>' +
 '</Relationships>';
 files.push({ name: 'xl/_rels/workbook.xml.rels', data: enc.encode(rels) });
 files.push({ name: 'xl/styles.xml', data: enc.encode(__STYLES) });

 sheets.forEach(function (sh, i) {
 files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: enc.encode(__sheetXml(sh)) });
 });
 return __zip(files);
 }

 /* ---- 读取：zip 目录 + store/deflate 解压 ---- */
 function __unzip(buf) {
 var dv = new DataView(buf), eocd = -1, i;
 for (i = buf.byteLength - 22; i >= 0 && i > buf.byteLength - 66000; i--) {
 if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
 }
 if (eocd < 0) throw new Error('这不是标准的 xlsx 文件');
 var cnt = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true);
 var out = {}, p = cdOff;
 for (i = 0; i < cnt; i++) {
 if (dv.getUint32(p, true) !== 0x02014b50) break;
 var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true),
 nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true),
 clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
 var name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen));
 var lnlen = dv.getUint16(lho + 26, true), lelen = dv.getUint16(lho + 28, true);
 out[name] = { method: method, data: new Uint8Array(buf, lho + 30 + lnlen + lelen, csize) };
 p += 46 + nlen + elen + clen;
 }
 return out;
 }

 function __readPart(files, name) {
 var f = files[name];
 if (!f) return Promise.resolve('');
 if (f.method === 0) return Promise.resolve(new TextDecoder('utf-8').decode(f.data));
 if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('当前浏览器不支持解压，请把这文件另存为 .xls 再导入'));
 var st = new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Response(st).arrayBuffer().then(function (ab) { return new TextDecoder('utf-8').decode(ab); });
 }

 function __colIdx(ref) {
 var m = String(ref || '').match(/^([A-Z]+)/); if (!m) return 0;
 var s = m[1], n = 0;
 for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
 return n - 1;
 }

 /* 一张表 → 二维数组（去掉表头行与全空行，与老 .xls 解析口径一致） */
 /* v480：加 keepHeader —— 原实现无条件砍掉第一行（当表头处理），
 外部采集要靠表头认出【封面/链接】是哪一列，砍了就只能瞎猜，实测封面和链接全丢。 */
 function __rowsFromSheet(xml, shared, keepHeader) {
 var doc = new DOMParser().parseFromString(xml, 'application/xml');
 var rs = doc.getElementsByTagName('row'), rows = [];
 for (var i = 0; i < rs.length; i++) {
 var cs = rs[i].getElementsByTagName('c'), cells = [];
 for (var j = 0; j < cs.length; j++) {
 var c = cs[j], col = __colIdx(c.getAttribute('r')), t = c.getAttribute('t'), v = '';
 if (t === 'inlineStr') { var is = c.getElementsByTagName('t')[0]; v = is ? is.textContent : ''; }
 else if (t === 's') { var vv = c.getElementsByTagName('v')[0]; v = vv ? (shared[+vv.textContent] || '') : ''; }
 else { var v2 = c.getElementsByTagName('v')[0]; v = v2 ? v2.textContent : ''; }
 while (cells.length < col) cells.push('');
 cells[col] = String(v == null ? '' : v).trim();
 }
 rows.push(cells);
 }
 var out = rows.filter(function (r) { return r.some(function (x) { return x; }); });
 return keepHeader ? out : out.slice(1);
 }

 /* v473：资源采集要复用这套 xlsx 解析（老板从别家后台导出的资源表；表头仍可能是对方写的【商品/产品】）。
 入口：把任意一张有数据的表读成 [{title, cover, src_url}]，前端自己认列。 */
 window.__parseAnySheet = function (buf) {
 return parseXlsx(buf, true).then(function (book) {
 /* v479：parseXlsx 返回的是【表名 → 行数组】的对象，不是数组——
 原来按数组遍历，一上传 xlsx 就报 (sheets||[]).forEach is not a function（实测踩到）。 */
 var best = null;
 Object.keys(book || {}).forEach(function (name) {
 var rs = book[name] || [];
 if (!rs.length) return;
 if (!best || rs.length > best.rows.length) best = { name: name, rows: rs };
 });
 if (!best) return [];
 var rows = best.rows.filter(function (r) { return r && r.join('').trim(); });
 if (!rows.length) return [];
 /* 找表头行（前 5 行里挑含【标题/名称/商品/产品】的那行） */
 var hi = -1;
 for (var i = 0; i < Math.min(6, rows.length); i++) {
 var line = rows[i].join('|');
 /* 表头特征：一行里同时出现【名称/标题】类和【图/链接】类，或就是很短的列名行 */
 if (/标题|名称|商品|产品|套餐/.test(line) && /图|链接|地址|url|备注|价格|id/i.test(line)) { hi = i; break; }
 if (/标题|名称/.test(line) && rows[i].filter(Boolean).length >= 2) { hi = i; break; }
 }
 if (hi < 0) hi = 0; /* 没认出表头：按第一行是数据、0/1/2 的位置猜 */
 var head = (rows[hi] || []).map(function (x) { return String(x == null ? '' : x).trim(); });
 var idx = function (re) {
 for (var k = 0; k < head.length; k++) { if (re.test(head[k])) return k; }
 return -1;
 };
 var iT = idx(/标题|名称|商品|产品|套餐/);
 var iC = idx(/封面|图片|主图|缩略/);
 var iU = idx(/链接|地址|url|网址/i);
 var hasHead = (iT >= 0 || iC >= 0 || iU >= 0);
 var start = hasHead ? hi + 1 : hi;
 if (iT < 0) iT = 0;
 /* 没认出列名时按【值长什么样】兜底：图片后缀的当封面，其余 http 的当链接 */
 var sniff = function (r) {
 var c = '', u = '';
 for (var k = 0; k < r.length; k++) {
 var v = String(r[k] == null ? '' : r[k]).trim();
 if (!/^https?:/i.test(v)) continue;
 if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(v)) { if (!c) c = v; }
 else if (!u) u = v;
 }
 return { c: c, u: u };
 };
 var out = [];
 for (var r = start; r < rows.length; r++) {
 var row = rows[r] || [];
 var title = String(row[iT] == null ? '' : row[iT]).trim();
 if (!title || title.length < 2) continue;
 var cover = iC >= 0 ? String(row[iC] == null ? '' : row[iC]).trim() : '';
 var url = iU >= 0 ? String(row[iU] == null ? '' : row[iU]).trim() : '';
 if (!/^https?:/i.test(cover)) cover = '';
 if (!/^https?:/i.test(url)) url = '';
 if (!cover || !url) { var sn = sniff(row); if (!cover) cover = sn.c; if (!url) url = sn.u; }
 if (!cover && !url) { var sn2 = sniff(row); cover = sn2.c; url = sn2.u; }
 out.push({ title: title.slice(0, 90), cover: cover, src_url: url });
 if (out.length >= 500) break;
 }
 try { window.__lastSheet = { sheet: best.name, head: head, iT: iT, iC: iC, iU: iU, hi: hi, sample: out.slice(0, 3) }; } catch (e0) {} /* 排查用 */
 return out;
 });
 };

 function parseXlsx(buf, keepHeader) {
 var files;
 try { files = __unzip(buf); } catch (e) { return Promise.reject(e); }
 return Promise.all([__readPart(files, 'xl/workbook.xml'), __readPart(files, 'xl/_rels/workbook.xml.rels'), __readPart(files, 'xl/sharedStrings.xml')]).then(function (a) {
 var wb = a[0], rels = a[1], sst = a[2];
 var shared = [], m2, siRe = /<si>([\s\S]*?)<\/si>/g;
 while ((m2 = siRe.exec(sst))) {
 var ts = m2[1].match(/<t[^>]*>[\s\S]*?<\/t>/g) || [];
 shared.push(ts.map(function (x) { return x.replace(/<[^>]+>/g, ''); }).join(''));
 }
 /* v456：rels 的属性顺序不固定（openpyxl 写的是 Type/Target/Id，Excel 写的是 Id/Type/Target），
 原来用一条正则卡死【Id 必须在 Target 前面】，遇到 WPS/openpyxl 存的文件就一张表都匹配不到 → 导入 0 条。
 改成逐个关系标签整段取，再分别抓 Id / Target，与顺序无关。 */
 var relMap = {}, rm, relRe = /<Relationship\b[^>]*\/?>/g;
 while ((rm = relRe.exec(rels))) {
 var rtag = rm[0];
 var rid2 = (rtag.match(/\bId="([^"]*)"/) || [])[1] || '';
 var rtg = (rtag.match(/\bTarget="([^"]*)"/) || [])[1] || '';
 if (rid2) relMap[rid2] = rtg;
 }
 var sheets = [], sm, sRe = /<sheet\b[^>]*\/?>/g;
 while ((sm = sRe.exec(wb))) {
 var tag = sm[0];
 var nm = (tag.match(/name="([^"]*)"/) || [])[1] || '';
 var rid = (tag.match(/r:id="([^"]+)"/) || [])[1] || '';
 sheets.push({ name: nm, target: relMap[rid] || '' });
 }
 return Promise.all(sheets.map(function (sh) {
 var t = sh.target; if (!t) return Promise.resolve(null);
 /* 路径归一：/xl/worksheets/x.xml、worksheets/x.xml、../worksheets/x.xml 都落到 xl/worksheets/x.xml */
 var path = t.charAt(0) === '/' ? t.slice(1)
 : (t.indexOf('worksheets/') >= 0 ? ('xl/' + t.slice(t.indexOf('worksheets/'))) : ('xl/' + t.replace(/^\.\//, '')));
 return __readPart(files, path).then(function (xml) { return { name: sh.name, rows: xml ? __rowsFromSheet(xml, shared, keepHeader) : [] }; });
 })).then(function (list) {
 var out = {};
 list.forEach(function (x) { if (x) out[x.name] = x.rows; });
 return out;
 });
 });
 }

 /* 生成 .xlsx 模板：资源 / 类型 / 分类 / 公告 + 选项（下拉源）
 v456：改成真 xlsx（老 .xls 那种下拉箭头出不来）。列序＝后台【新增资源】窗口的填写顺序。
 下拉列：所属分类、显示状态、分类级别 —— 只能选，不能自己乱写。 */
 function buildTemplate() {
 var opts = catOptions().filter(Boolean);
 if (!opts.length) opts = ['（请先在【分类管理】中新增分类）'];
 var lastOpt = opts.length + 1; /* 选项表 A2..A(lastOpt) */
 var CAT_DV = '分类选项';
 var LV_DV = '分类级别选项';
 var ST_DV = '显示状态选项';
 var OPT_NAMES = [
 { name: '分类选项', ref: '选项!$A$2:$A$' + lastOpt },
 { name: '分类级别选项', ref: '选项!$B$2:$B$3' },
 { name: '显示状态选项', ref: '选项!$C$2:$C$3' },
 { name: '时间选项', ref: '选项!$D$2:$D$9' } /* v537：两个"定时时间"列也改成下拉选，不用手打 */
 ];
 var ROWSN = 30; /* 预留 30 行空白（带边框 + 下拉） */
 var d2 = new Date(), pd = function (n) { return n < 10 ? '0' + n : '' + n; };
 var fname = '' + d2.getFullYear() + pd(d2.getMonth() + 1) + pd(d2.getDate()) + '-' + pd(d2.getHours()) + pd(d2.getMinutes()) + '-导入模板.xlsx';

 /* 每张表：表头 + 30 行空行（空行只给样式，让用户看得见格子） */
 var mk = function (heads) {
 var rows = [heads];
 for (var r = 0; r < ROWSN; r++) { var e = []; for (var c = 0; c < heads.length; c++) e.push(''); rows.push(e); }
 return rows;
 };

 var resHeads = ['资源标题', '所属分类', '资源简介', '资源详情', '资源价格', '封面图片链接', '排序', '显示状态', '定时显示时间', '定时隐藏时间', '专属客服链接', '专属客服二维码'];
 var varHeads = ['所属资源标题', '类型名称', '类型价格', '类型简介', '资源码', '解锁后内容', '绑定上限', '显示状态', '排序'];
 var catHeads = ['分类名称', '分类级别', '所属一级分类', '排序序号', '显示状态'];
 var annHeads = ['公告标题', '公告内容', '排序序号', '显示状态'];
 var optHeads = ['分类选项', '分类级别选项', '显示状态选项', '时间选项'];

 /* v537：定时时间给 8 个常用时间点（按下载当天算），下拉直接选；要别的点仍可手打 */
 var _dtNow = new Date();
 var _dtStr = function (dayOffset, hh) {
 var x = new Date(_dtNow.getTime() + dayOffset * 86400000);
 return x.getFullYear() + '-' + pd(x.getMonth() + 1) + '-' + pd(x.getDate()) + ' ' + pd(hh) + ':00';
 };
 var DT_OPTS = [_dtStr(0, 9), _dtStr(0, 18), _dtStr(1, 9), _dtStr(1, 18), _dtStr(2, 9), _dtStr(3, 9), _dtStr(7, 9), _dtStr(7, 18)];

 var optRows = [optHeads];
 for (var i = 0; i < Math.max(opts.length, DT_OPTS.length, 2); i++) {
 optRows.push([opts[i] || '', i === 0 ? '一级分类' : (i === 1 ? '二级分类' : ''), i === 0 ? '显示' : (i === 1 ? '隐藏' : ''), DT_OPTS[i] || '']);
 }

 var sheets = [
 { name: '资源', rows: mk(resHeads), widths: [26, 18, 30, 40, 12, 30, 8, 12, 18, 18, 30, 30], dv: [
 { sqref: 'B2:B' + (ROWSN + 1), formula: CAT_DV },
 { sqref: 'H2:H' + (ROWSN + 1), formula: ST_DV },
 { sqref: 'I2:I' + (ROWSN + 1), formula: '时间选项' },
 { sqref: 'J2:J' + (ROWSN + 1), formula: '时间选项' }
 ] },
 { name: '类型', rows: mk(varHeads), widths: [26, 18, 12, 30, 24, 40, 12, 12, 8], dv: [
 { sqref: 'H2:H' + (ROWSN + 1), formula: ST_DV }
 ] },
 { name: '分类', rows: mk(catHeads), widths: [22, 14, 22, 12, 12], dv: [
 { sqref: 'B2:B' + (ROWSN + 1), formula: LV_DV },
 { sqref: 'C2:C' + (ROWSN + 1), formula: CAT_DV },
 { sqref: 'E2:E' + (ROWSN + 1), formula: ST_DV }
 ] },
 { name: '公告', rows: mk(annHeads), widths: [26, 50, 12, 12], dv: [
 { sqref: 'D2:D' + (ROWSN + 1), formula: ST_DV }
 ] },
 /* v530：选项表设为隐藏工作表——它只是下拉源，用户填表时看不到，下拉照常能用 */
 { name: '选项', rows: optRows, widths: [24, 16, 16, 22], dv: [], names: OPT_NAMES, hidden: true }
 ];

 return { blob: new Blob([__buildXlsx(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: fname, xml: '' };
 }

 function downloadBlob(name, blob) {
 try { window.__tplName = name; } catch (e0) {}
 var a = document.createElement('a');
 a.href = URL.createObjectURL(blob); a.download = name;
 document.body.appendChild(a); a.click(); a.remove();
 setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
 }
 function download(name, content) { try { window.__tplName = name; } catch (e0) {} /* v437 探针可读文件名 */
 var blob = new Blob(['\ufeff' + content], { type: 'application/vnd.ms-excel;charset=utf-8' });
 var a = document.createElement('a');
 a.href = URL.createObjectURL(blob); a.download = name;
 document.body.appendChild(a); a.click(); a.remove();
 setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
 }

 /* 解析上传的 SpreadsheetML/HTML 表格 → {资源:[...],分类:[...],公告:[...]} */
 function parseWorkbook(text) {
 var doc = new DOMParser().parseFromString(text, 'text/xml');
 var out = {};
 Array.prototype.forEach.call(doc.getElementsByTagName('Worksheet'), function (ws) {
 var name = ws.getAttribute('ss:Name') || ws.getAttribute('name') || '';
 var rows = [];
 var table = ws.getElementsByTagName('Table')[0];
 if (!table) { out[name] = rows; return; }
 Array.prototype.forEach.call(table.getElementsByTagName('Row'), function (row, ri) {
 if (ri === 0) return; /* 首行表头 */
 var cells = [];
 Array.prototype.forEach.call(row.getElementsByTagName('Cell'), function (c) {
 var d = c.getElementsByTagName('Data')[0];
 cells.push(d ? (d.textContent || '').trim() : '');
 });
 if (cells.some(function (x) { return x; })) rows.push(cells);
 });
 out[name] = rows;
 });
 return out;
 }

/* ===== v63x 价格口径：与手工新增完全一致 =====
 手工那边 __sanitizePriceInput（admin-shell.js）只留数字和一个小数点，负号/字母根本敲不进去，留空存 0。
 所以导入也照这套判：空=0 合法；只允许数字与一个小数点；负数/字母/中文=非法。
 非法价格在预览阶段就拦下——原来 Number(r[4]) || 0 会把 abc 静默存成 0，价格丢了还报 ✓成功。 */
var PRICE_RE = /^(\d+(\.\d*)?|\.\d+)$/;
function priceCheck(v) {
 var s = String(v == null ? '' : v).trim();
 if (!s) return { ok: true, val: 0, raw: s }; /* 空值=0（与手工留空同口径） */
 if (!PRICE_RE.test(s)) return { ok: false, val: 0, raw: s };
 return { ok: true, val: Number(s) || 0, raw: s };
}

/* 预览：校验并统计
 v63x：校验结果按【行下标 → 原因】留档（badRes/badCat/badVar/badAnn），导入时照这份结果执行——
 预览判为不合格的行，导入不再偷偷建一条，预览与结果两边的口径才对得上。 */
function preview(data) {
 var lines = [];
 var cats = catOptions();
 var res = data['资源'] || [], cat = data['分类'] || [], ann = data['公告'] || [], vars = data['类型'] || []; /* v443 条5：类型表纳入预览校验 */
 /* v63x：同一份文件【分类】表里自带的分类也算存在——模板本来就是分类+资源一起导的，
    只看后台已有分类会把整份新模板的资源全判成【分类不存在】。 */
 var fileCats = {};
 cat.forEach(function (r) { var n = String((r && r[0]) || '').trim(); if (n) fileCats[n] = 1; });
 var catKnown = function (n) { var s = String(n || '').trim(); return cats.indexOf(s) >= 0 || !!fileCats[s]; };
 var bad = 0;
 var badRes = {}, badCat = {}, badVar = {}, badAnn = {};
 var flag = function (map, i, why, line) { map[i] = why; bad++; lines.push(line); };
 res.forEach(function (r, i) {
 var row = '资源第' + (i + 2) + '行：';
 if (!r[0]) { flag(badRes, i, '缺标题', row + '缺标题，跳过'); return; }
 if (r[1] && !catKnown(r[1])) { flag(badRes, i, '分类【' + r[1] + '】不存在，请先导分类', row + '分类【' + r[1] + '】不存在，请先导分类'); return; }
 var pc = priceCheck(r[4]);
 if (!pc.ok) flag(badRes, i, '价格【' + pc.raw + '】不是数字', row + '价格【' + pc.raw + '】不是数字，跳过');
 });
 cat.forEach(function (r, i) { if (!r[0]) flag(badCat, i, '缺名称', '分类第' + (i + 2) + '行：缺名称，跳过'); });
 ann.forEach(function (r, i) { if (!r[0]) flag(badAnn, i, '缺标题', '公告第' + (i + 2) + '行：缺标题，跳过'); });
 vars.forEach(function (r, i) {
 var row = '类型第' + (i + 2) + '行：';
 if (!r[0] || !r[1]) { flag(badVar, i, '缺所属资源标题或类型名称', row + '缺所属资源标题或类型名称，跳过'); return; }
 var pc2 = priceCheck(r[2]);
 if (!pc2.ok) flag(badVar, i, '价格【' + pc2.raw + '】不是数字', row + '价格【' + pc2.raw + '】不是数字，跳过');
 });
 var okRes = res.length - Object.keys(badRes).length;
 var okVar = vars.length - Object.keys(badVar).length;
 var okCat = cat.length - Object.keys(badCat).length;
 var okAnn = ann.length - Object.keys(badAnn).length;
 lines.unshift('校验完成：资源 ' + res.length + ' 条（可导入 ' + okRes + '）/ 类型 ' + vars.length + ' 条（可导入 ' + okVar + '）/ 分类 ' + cat.length + ' 条（可导入 ' + okCat + '）/ 公告 ' + ann.length + ' 条（可导入 ' + okAnn + '）' + (bad ? '；问题 ' + bad + ' 条' : '，全部可导入'));
 return { lines: lines, bad: bad, badRes: badRes, badCat: badCat, badVar: badVar, badAnn: badAnn, okCount: okRes + okVar + okCat + okAnn, '资源': res, '类型': vars, '分类': cat, '公告': ann }; /* v431b：键名与 doImport 对齐；v443 条5：补类型键；v63x：bad* 留档给 doImport */
}

 /* 入库：分类→资源→类型→公告（v431b：api() 是 admin-1 闭包内函数拿不到，改原生 fetch 同源带会话）
 v439 #69：加 onLog 回调——每条导入完成立即上报（实时回显，不等全部结束）
 v63x：①四张表都先按业务键判重（已存在就跳过，不再重复建）；②预览判为不合格的行不建、记失败；
       ③返回 {lines,created,skipped,ignored,failed} 计数——结果区不再靠字符串猜成败。 */
 function apiCall(path, opts) {
 opts = opts || {};
 /* v705（【失败当成功】专项第 7 条）：原来自己写 `fetch(...).then(r => r.json())`，**完全不看 HTTP 状态**。
 服务端 500 回的是 HTML 错误页 → `json()` reject → 调用方没有 catch 就整条导入链静默中断（界面上没提示）；
 401 过期回 JSON 时也只是把 `{ok:false}` 交给调用方，没有任何统一口径。
 改成走全站统一通道 `WNApi.request`（ui-common.js 里的唯一一份）：它已经把
 【非 JSON 的 4xx/5xx】【超时】【断网】统一收敛成 `{ok:false, msg}`，还带 401 兜底与 503 自动重试一次。
 契约不变（仍然 resolve 一个带 ok 的对象），调用方一行都不用改。 */
 if (!window.WNApi || !window.WNApi.request) {
 /* 公共脚本没加载（极少数：部署不全）——明确报错，别让它静默变成"导入 0 条" */
 return Promise.resolve({ ok: false, msg: '公共脚本未加载，请刷新页面重试' });
 }
 return window.WNApi.request('/api/' + path, {
 method: opts.method || 'GET',
 body: opts.body,
 headers: { 'Content-Type': 'application/json' },
 credentials: 'same-origin'
 });
 }

 /* 公告判重基准：公告存在 settings 的 announcements 里，内存里没有，现拉一次 */
 function annTitlesFrom(st) {
 var arr = [];
 if (window.parseAnnouncements) { try { arr = window.parseAnnouncements(st || {}, { sortLevel: true }) || []; } catch (e1) { arr = []; } }
 if (!arr.length) { try { var a2 = JSON.parse((st || {}).announcements || '[]'); if (Array.isArray(a2)) arr = a2; } catch (e2) { arr = []; } }
 var out = {};
 arr.forEach(function (a) { var t = String((a && a.title) || '').trim(); if (t && !a.deleted) out[t] = 1; });
 return out;
 }

 function doImport(data, onLog) {
 var log = [];
 var stat = { created: 0, skipped: 0, ignored: 0, failed: 0 };
 var say = function (line) { log.push(line); if (onLog) try { onLog(line); } catch (e) {} };
 var okLine = function (l) { stat.created++; say(l); };
 var dupLine = function (l) { stat.skipped++; say(l); };
 var ignLine = function (l) { stat.ignored++; say(l); };
 var failLine = function (l) { stat.failed++; say(l); };
 var badRes = data.badRes || {}, badCat = data.badCat || {}, badVar = data.badVar || {}, badAnn = data.badAnn || {};
 var resRows = data['资源'] || [], catRows = data['分类'] || [], varRows = data['类型'] || [], annRows = data['公告'] || [];

 /* ---- 判重索引 ----
    资源＝trim 后的标题，与手工新增同一口径（admin-shell 标题失焦查同名、admin-edit 保存前查同名，
    都是 String(title).trim() 直接比，不看分类）；类型＝所属资源＋类型名；公告＝标题。 */
 var titleId = {}, varKeys = {}, annTitles = {};
 var learnProduct = function (p) {
 if (!p) return;
 var t = String(p.title || '').trim();
 if (t && !titleId[t]) titleId[t] = p.id;
 (Array.isArray(p.variants) ? p.variants : []).forEach(function (v) {
 var vt = String((v && v.name) || '').trim();
 if (vt) varKeys[String(p.id) + '|' + vt] = 1;
 });
 };
 ((window.state && state.products) || []).forEach(learnProduct);

 /* 判重基准一律先从服务端对一次：内存里的 state 只是【上次渲染时】的快照，
    同一会话里连导两次时它不会自动包含上一次新建的条目。 */
 var catIdByName = {};
 ((window.state && state.categories) || []).forEach(function (c) { catIdByName[c.name] = c.id; });

 var seq = Promise.resolve();
 if (catRows.length) {
 seq = seq.then(function () {
 return apiCall('admin/categories').then(function (x) {
 ((x && x.list) || []).forEach(function (c) { var n = String((c && c.name) || '').trim(); if (n && !catIdByName[n]) catIdByName[n] = c.id; });
 }).catch(function () {});
 });
 }
 /* state.products 只装当前一页（20 条），拿它判重会漏——拉一次全量（page_size=0＝不分页） */
 if (resRows.length || varRows.length) {
 seq = seq.then(function () {
 return apiCall('admin/products?page_size=0').then(function (x) {
 ((x && x.list) || []).forEach(learnProduct);
 }).catch(function () {}); /* 拉不到就按内存里那份判重，宁可少判也不阻断导入 */
 });
 }
 if (annRows.length) {
 seq = seq.then(function () {
 return apiCall('admin/settings').then(function (x) {
 var add = annTitlesFrom((x && x.settings) || {});
 Object.keys(add).forEach(function (k) { annTitles[k] = 1; });
 }).catch(function () {});
 });
 }

 catRows.forEach(function (r, i) {
 if (badCat[i]) { failLine('分类第' + (i + 2) + '行失败：' + badCat[i]); return; }
 if (!r[0]) return;
 var name = String(r[0]).trim();
 seq = seq.then(function () {
 /* v633：同名分类已存在就跳过——原来直接 POST 新增，同一份文件导两次，
    分类就从 8 个变 16 个，前台分类条出现两排一模一样的名字。 */
 if (catIdByName[name]) { dupLine('分类【' + name + '】已存在，跳过'); return null; }
 var pid = 0;
 if (r[2]) { pid = catIdByName[r[2]] || 0; if (!pid) say('分类【' + name + '】：所属一级【' + r[2] + '】未找到，按一级导入'); }
 /* v671：导入建分类改走【导入专用动作】（后端按 batch.import 判权）——
 不再调 admin/categories（那个仍要 cats.add），避免"只勾批量导入导带新分类的行中途 403"。 */
 return apiCall('admin/batch', { method: 'POST', body: JSON.stringify({ action: 'import.category', name: name, parent_id: pid, sort: Number(r[3]) || 0, is_hidden: /隐藏/.test(r[4] || '') ? 1 : 0 }) }).then(function (x) {
 if (x && x.ok) { catIdByName[name] = x.id; okLine('分类【' + name + '】✓'); }
 else failLine('分类【' + name + '】失败' + (x && x.msg ? '：' + x.msg : ''));
 }).catch(function () { failLine('分类【' + name + '】失败'); });
 });
 });

 var prodIdByName = {};
 resRows.forEach(function (r, i) {
 if (badRes[i]) { failLine('资源第' + (i + 2) + '行失败：' + badRes[i]); return; }
 if (!r[0]) return;
 var title = String(r[0]).trim();
 var pc = priceCheck(r[4]);
 /* 判重必须排进队列里做——判重索引要先等上面那次全量拉取回来，
    写成同步判断就永远判不到（索引还是空的），同一份文件导两次照样翻倍。 */
 seq = seq.then(function () {
 if (titleId[title]) { dupLine('资源【' + title + '】已存在，跳过'); return null; }
 /* v454：列序对齐模板新列（标题/分类/简介/详情/价格/封面/排序/显示/定时显/定时隐/客服链接/客服二维码） */
 return apiCall('admin/products', { method: 'POST', body: JSON.stringify({
 bulkImport: 1, /* v669：标记【这是一次批量导入】——后端据此按 batch.import 判权（单条新增走 products.add） */
 title: title, cid: catIdByName[r[1]] || 0, desc: r[2] || '', detail: r[3] || '',
 price: pc.val, img: r[5] || '', sort: Number(r[6]) || 0,
 is_online: /隐藏/.test(r[7] || '') ? 0 : 1, is_hidden: /隐藏/.test(r[7] || '') ? 1 : 0,
 schedule_on: (r[8] || '').trim() || undefined, schedule_off: (r[9] || '').trim() || undefined,
 contactUrl: (r[10] || '').trim() || '', contactQr: (r[11] || '').trim() || ''
 }) }).then(function (x) {
 if (!(x && x.ok)) { failLine('资源【' + title + '】失败' + (x && x.msg ? '：' + x.msg : '')); return; }
 titleId[title] = x.id; prodIdByName[title] = x.id;
 okLine('资源【' + title + '】✓');
 }).catch(function () { failLine('资源【' + title + '】失败'); });
 });
 });

 /* v443 条5：类型表导入——所属资源标题（对应资源表标题）/类型名称/类型价格/资源码/显示状态
    v63x：按【所属资源＋类型名】判重；资源这次没新建但库里已有时，类型挂到那个已有资源上。 */
 varRows.forEach(function (r, i) {
 if (badVar[i]) { failLine('类型第' + (i + 2) + '行失败：' + badVar[i]); return; }
 if (!r[0] || !r[1]) return;
 var pTitle = String(r[0]).trim(), vName = String(r[1]).trim();
 var pc2 = priceCheck(r[2]);
 seq = seq.then(function () {
 var pid = prodIdByName[pTitle] || titleId[pTitle];
 if (!pid) { ignLine('类型【' + vName + '】：资源【' + pTitle + '】未在本次导入中创建，跳过'); return null; }
 var vk = String(pid) + '|' + vName;
 if (varKeys[vk]) { dupLine('类型【' + vName + '】已存在，跳过'); return null; }
 varKeys[vk] = 1; /* 先占位：同一份文件里重复的类型行不会重复建 */
 /* v454：类型列补齐（所属资源/名称/价格/简介/资源码/解锁后内容/绑定上限/显示/排序） */
 /* v671：导入建类型同样改走【导入专用动作】（后端按 batch.import + 范围锁判权），不调 admin/variants */
 return apiCall('admin/batch', { method: 'POST', body: JSON.stringify({
 action: 'import.variant',
 productId: pid, name: vName, price: pc2.val, desc: r[3] || '',
 resourceCode: String(r[4] || '').trim() === '●●●●' ? '' : String(r[4] || '').trim(),
 resourceContent: r[5] || '', bindLimit: Number(r[6]) || 1,
 isHidden: /隐藏/.test(r[7] || '') ? 1 : 0, sort: Number(r[8]) || 0
 }) });
 }).then(function (x) {
 if (x === null) return;
 if (x && x.ok) okLine('类型【' + vName + '】✓');
 else failLine('类型【' + vName + '】失败' + (x && x.msg ? '：' + x.msg : ''));
 }).catch(function () { failLine('类型【' + vName + '】失败'); });
 });

 annRows.forEach(function (r, i) {
 if (badAnn[i]) { failLine('公告第' + (i + 2) + '行失败：' + badAnn[i]); return; }
 if (!r[0]) return;
 var t = String(r[0]).trim();
 /* 同资源：判重放进队列，等公告判重基准（settings 里那份）拉回来再比 */
 seq = seq.then(function () {
 if (annTitles[t]) { dupLine('公告【' + t + '】已存在，跳过'); return null; }
 annTitles[t] = 1;
 return apiCall('admin/settings', { method: 'POST', body: JSON.stringify({ annAdd: { title: t, content: r[1] || '', sort: Number(r[2]) || 0, hidden: /隐藏/.test(r[3] || '') ? 1 : 0 } }) }).then(function (x) {
 if (x && x.ok) okLine('公告【' + t + '】✓');
 else failLine('公告【' + t + '】失败' + (x && x.msg ? '：' + x.msg : ''));
 }).catch(function () { failLine('公告【' + t + '】失败'); });
 });
 });

 return seq.then(function () { return { lines: log, created: stat.created, skipped: stat.skipped, ignored: stat.ignored, failed: stat.failed }; });
 }

 /* 向导弹窗（复用 modal 骨架） */
 /* ===== v534：导入历史（老板：导入完只弹一次 toast，关掉就查不到上次导了几条、哪条失败）=====
 存 localStorage，保留最近 10 次；只记时间/文件名/成功条数/失败原因摘要，不存内容。 */
 var IMP_HIST_KEY = 'wnzyq_import_hist';
 function impHistRead() {
 try { var a = JSON.parse(localStorage.getItem(IMP_HIST_KEY) || '[]'); return Array.isArray(a) ? a : []; }
 catch (e) { return []; }
 }
 function impHistPush(rec) {
 try {
 var a = impHistRead(); a.unshift(rec); a = a.slice(0, 10);
 localStorage.setItem(IMP_HIST_KEY, JSON.stringify(a));
 } catch (e) {}
 }
 function bjNow() {
 return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ');
 }
 function renderImpHist(host) {
 if (!host) return;
 var a = impHistRead();
 var h = '<div class="imp-hist-h">导入历史，本机最近 10 次</div>';
 if (!a.length) {
 h += (window.__adminEmpty ? window.__adminEmpty('暂无导入记录') : '<div class="imp-hist-empty">暂无导入记录</div>');
 } else {
 /* v781：行上带 data-his-idx（= 本机历史数组下标），右键【重新导入】据此从 localStorage 取原始记录 */
 h += a.map(function (r, i) {
 var bad = Number(r.bad) || 0;
 return '<div class="imp-hist-row" data-his-idx="' + i + '"><span class="t">' + esc(r.at || '') + '</span>' +
 '<span class="f" title="' + esc(r.file || '') + '">' + esc(r.file || '（未记文件名）') + '</span>' +
 '<span class="r ' + (bad ? 'is-bad' : 'is-ok') + '">' + (bad ? (r.ok || 0) + ' 成功 / ' + bad + ' 失败' : (r.ok || 0) + ' 条全成功') + '</span></div>' +
 (bad && r.note ? '<div class="imp-hist-note">' + esc(r.note) + '</div>' : '');
 }).join('');
 }
 host.innerHTML = h;
 }

 function openWizard() {
 /* v650（老板 11-18【全部点灰色都是暂存】）：上次点灰关掉的批量导入窗还在内存里 → 直接搬回来，
 已选文件、预览结果、滚动位置原样还在；不再每次从零重建。 */
 var __st = window.__maskStash ? window.__maskStash.take('importMask') : null;
 if (__st) { window.__maskStash.reopen(__st); return; }
 var old = document.getElementById('importMask');
 if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'importMask';
 mask.setAttribute('data-stash-node', '1'); /* v650b：点灰＝暂存（自己管，别被全局点外关闭拦走） */
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="批量导入"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
 '<h2 class="modal-title">批量导入</h2><div class="form" id="impBody">' +
 '<p class="imp-lead">先导入分类，再导资源</p>' +
 '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="export-btn" id="impTpl" style="flex:1">下载模板</button>' +
 '<button class="export-btn" id="impUploadBtn" style="flex:1">上传表格</button><input type="file" id="impFile" accept=".xlsx,.xls,.xml" style="display:none"></div>' +
 '<div id="impPrev" style="margin-top:10px"></div>' +
 '<div class="imp-hist" id="impHist"></div></div>' +
 '<div class="modal-footer"><button type="button" class="modal-close" data-x="1">关闭</button></div></div>';
 document.body.appendChild(mask);
 renderImpHist(mask.querySelector('#impHist'));
 requestAnimationFrame(function () {
 mask.classList.add('open');
 try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {} /* v439 #84 */
 });
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 mask.addEventListener('click', function (e) {
 /* v650：点遮罩空白＝暂存（节点留着），点 × / 关闭＝丢弃 */
 if (e.target === mask || e.target.closest('[data-x]')) {
 var __drop = !!e.target.closest('[data-x]');
 if (window.__maskStash) window.__maskStash.closeOrStash(mask, __drop, '导入');
 else { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
 }
 });
 /* v650：Esc 与点灰同口径＝暂存 */
 mask.addEventListener('keydown', function (e) {
 if (e.key !== 'Escape') return;
 e.preventDefault(); e.stopPropagation();
 if (window.__maskStash) window.__maskStash.closeOrStash(mask, false, '导入');
 }, true);
 mask.querySelector('#impTpl').addEventListener('click', function () {
 var tpl = buildTemplate();
 downloadBlob(tpl.name, tpl.blob);
 if (window.showToast) window.showToast('模板已下载', 'success');
 });
 mask.querySelector('#impUploadBtn').addEventListener('click', function () { mask.querySelector('#impFile').click(); }); /* v443 条5：上传键改 button 与下载键完全同款（原 label 结构渲染发灰） */
 mask.querySelector('#impFile').addEventListener('change', function () {
 var f = this.files && this.files[0]; if (!f) return;
 var fname = String(f.name || '');
 var rd = new FileReader();
 rd.onload = function () {
 /* v456：先看文件头——zip(PK) 走 xlsx 解析，其余按老 SpreadsheetML/HTML 表格解析 */
 var buf = rd.result, isZip = false;
 try { var head = new Uint8Array(buf, 0, 4); isZip = head[0] === 0x50 && head[1] === 0x4B; } catch (eH) { isZip = false; }
 /* v63x：说不清原因就等于没提示——三种"导不进来"各给一句人话，预览区第一行红字 + toast 同步 */
 var MSG_EMPTY = '文件是空的，没有可导入的数据';
 var MSG_CORRUPT = '文件格式不对或已损坏，请用模板重新导出';
 var MSG_JSON = '这是备份格式（JSON），不能直接导入。恢复备份请联系技术支持；日常批量导入请下载 Excel 模板。';
 var showNote = function (msg) {
 var box = mask.querySelector('#impPrev');
 if (box) box.innerHTML = '<div class="imp-warn">' + esc(msg) + '</div>' +
 '<button class="export-btn" id="impGo" style="width:100%" disabled>确认导入</button>';
 if (window.showToast) window.showToast(msg, 'error');
 };
 var hasSheet = function (book) { return Object.keys(book || {}).length > 0; }; /* 有工作表 ≠ 有数据：空模板也是 5 张空表 */
 var rowCount = function (book) { var n = 0; Object.keys(book || {}).forEach(function (k) { n += (book[k] || []).length; }); return n; };

 var doneParse = function (data) {
 var pv = preview(data);
 var body = mask.querySelector('#impPrev');
 var total = (pv['资源'] || []).length + (pv['类型'] || []).length + (pv['分类'] || []).length + (pv['公告'] || []).length; /* v431c：键名与 preview 返回值对齐（旧 pv.res 未同步=预览空白的真凶） */
 /* 整份文件一行都进不去时先说明白，不要只灰着按钮让用户猜 */
 var headLine = '';
 if (!total) headLine = '<div class="imp-warn">文件里没有可导入的行，请按模板填写后重新导出</div>';
 else if (total && pv.okCount === 0) headLine = '<div class="imp-warn">' + (total > 1 ? total + ' 行全部有问题' : '这一行有问题') + '（明细见下），没有可导入的数据</div>';
 body.innerHTML = headLine + '<div class="imp-log">' + esc(pv.lines.join('\n')) + '</div>' +
 '<button class="export-btn" id="impGo" style="width:100%"' + (total ? '' : ' disabled') + '>确认导入</button>';
 body.querySelector('#impGo').addEventListener('click', function () {
 this.disabled = true; if (window.__btnBusy) window.__btnBusy(this, '导入中'); else this.textContent = '导入中'; /* v651：走全站统一忙碌套（保留按钮内图标 + aria-busy + 12 秒自愈） */
 /* v439 #69：实时回显——每条导入完成立即上屏（成功绿/失败红/跳过灰），不等全部结束 */
 body.innerHTML = '<div id="impLive" class="imp-log imp-log-live"></div>';
 var live = body.querySelector('#impLive');
 var onLog = function (line) {
 var ln = document.createElement('div');
 ln.textContent = line;
 ln.className = /失败|错误/.test(line) ? 'is-bad' : (/跳过/.test(line) ? 'is-skip' : 'is-ok');
 live.appendChild(ln);
 try { live.scrollTop = live.scrollHeight; } catch (e2) {}
 };
 doImport(pv, onLog).then(function (R) {
 var lines = (R && R.lines) || [];
 var created = Number(R && R.created) || 0, skipped = Number(R && R.skipped) || 0;
 var ignored = Number(R && R.ignored) || 0, failed = Number(R && R.failed) || 0;
 var sum = document.createElement('div');
 sum.className = 'imp-log-sum ' + (failed ? 'is-bad' : (created ? 'is-ok' : ''));
 /* v63x：0 条绝不报"全部成功"；成功/跳过/失败三个数分开报，跟预览的"问题 N 条"对得上 */
 if (!lines.length) sum.textContent = '没有可导入的数据';
 else if (!created && !failed) sum.textContent = '没有新增：' + (skipped + ignored) + ' 条已存在或不可导入，已跳过';
 else {
 var parts = ['成功 ' + created + ' 条'];
 if (skipped) parts.push('已存在跳过 ' + skipped + ' 条');
 if (ignored) parts.push('其他跳过 ' + ignored + ' 条');
 if (failed) parts.push('失败 ' + failed + ' 条');
 sum.textContent = '导入完成：' + parts.join('，');
 }
 live.appendChild(sum);
 try { live.scrollTop = live.scrollHeight; } catch (e3) {}
 /* v534：记一条导入历史（时间 / 文件 / 成功数 / 失败摘要），下次打开弹窗能回看。
  v781（老板：导入历史里的【重新导入】要真能用）：历史里多存一份**错误明细 + 跳过/忽略数**，
  重新导入时就能把这次的结果原样摊给用户看，不用再猜。
  只存前 20 条失败行、总长截到 2000 字，localStorage 不会被一次导入撑爆。 */
 var _errLines = lines.filter(function (l) { return /失败|错误/.test(l); }).slice(0, 20);
 var _errs = [];
 var _errsLen = 0;
 for (var _ei = 0; _ei < _errLines.length; _ei++) {
  var _el = String(_errLines[_ei] || '');
  if (_errsLen + _el.length > 2000) break;
  _errs.push(_el.slice(0, 200));
  _errsLen += _el.length;
 }
 impHistPush({
 at: bjNow(), file: fname, total: lines.length,
 ok: created, bad: failed, skipped: skipped, ignored: ignored,
 note: _errLines.length ? String(_errLines[0] || '').slice(0, 80) : '',
 errs: _errs
 });
 renderImpHist(mask.querySelector('#impHist'));
 /* 导完顺手刷新列表内存副本，同一会话里再导一次也按最新标题判重 */
 try { if (window.__reloadAdminProducts) window.__reloadAdminProducts(); else if (window.loadProducts) window.loadProducts(true); } catch (e4) {}
 if (window.showToast) {
 if (!lines.length) window.showToast('没有可导入的数据', 'error');
 else if (!created && failed) window.showToast('全部导入失败' + failed + ' 条', 'error');
 else if (failed) window.showToast('导入完成：成功 ' + created + ' 条，失败 ' + failed + ' 条', 'info');
 else if (!created) window.showToast('没有新增，' + (skipped + ignored) + ' 条已存在或不可导入', 'info');
 else window.showToast('导入完成：成功 ' + created + ' 条', 'success');
 }
 }).catch(function () {
 var sum2 = document.createElement('div');
 sum2.className = 'imp-log-sum is-bad';
 sum2.textContent = '导入中断，请重试'; /* busy-ok: 日志汇总 div（.imp-log-sum），不是按钮，没有图标/disabled/aria-busy 概念 */
 live.appendChild(sum2);
 if (window.showToast) window.showToast('导入中断，请重试', 'error');
 });
 });
 };

 /* 选错文件先认类型：.json（备份）／空文件／非 XML 垃圾／一张表都没有——都不许静默 */
 if (/\.json$/i.test(fname)) { showNote(MSG_JSON); return; }
 if (isZip) {
 parseXlsx(buf).then(function (book) {
 if (!hasSheet(book)) { showNote(MSG_JSON); return; }
 if (!rowCount(book)) { showNote(MSG_EMPTY); return; }
 doneParse(book);
 }).catch(function () { showNote(MSG_CORRUPT); });
 } else {
 var text = '';
 try { text = new TextDecoder('utf-8').decode(buf); } catch (eT) { text = ''; }
 text = String(text == null ? '' : text).replace(/^\ufeff/, '');
 if (!text.trim()) { showNote(MSG_EMPTY); return; }
 if (/^\s*[{[]/.test(text)) { showNote(MSG_JSON); return; } /* 备份 JSON（含改名的）就是这种开头 */
 if (text.indexOf('<') < 0) { showNote(MSG_CORRUPT); return; } /* 二进制 .xls / 乱码，不是表格 XML */
 var book = null;
 try { book = parseWorkbook(text); } catch (eP) { showNote(MSG_CORRUPT); return; }
 if (!hasSheet(book)) { showNote(MSG_JSON); return; }
 if (!rowCount(book)) { showNote(MSG_EMPTY); return; }
 doneParse(book);
 }
 };
 rd.readAsArrayBuffer(f);
 });
 }

 /* ===== v438 系统体检（v439 增强）：①失效图片（缩略图+一键定位到资源编辑）
 ②重复图片引用 ③外链可达性检测 ④#115 环境检查（后端/SW/缓存/存储）⑤#79 超大图（>1MB，可压缩替换+可恢复）
 silent=true（#80 每日自动体检）：不弹窗不提示，只返回结果 ===== */
 function sysCheck(silent) {
 return new Promise(function (resolve) {
 var products = (window.state && state.products) || [];
 if (!products.length) { if (!silent && window.showToast) window.showToast('当前没有资源可检查', 'info'); resolve(null); return; }
 /* v442 条3（老板反馈：点体检不马上出弹窗很卡）：点击后立刻弹出【体检中】弹窗（骨架+进度文案），
 探测完成后由下方结果渲染处自动替换同一弹窗内容。中途关闭（_userClosed）则结束后不再打扰。 */
 var _shell = null;
 if (!silent) {
 var _old = document.getElementById('sysCheckMask'); if (_old) _old.remove();
 _shell = document.createElement('div');
 _shell.className = 'modal-mask'; _shell.id = 'sysCheckMask';
 _shell.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="系统体检"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
 '<h2 class="modal-title">系统体检</h2>' +
 '<div style="font-size: 14px;color:var(--text-light);margin:0 0 12px">正在检查图片和外链，最长约半分钟</div>' +
 /* v546h（老板反馈：体检约 30 秒只有骨架、不知道进行到哪）：加真实进度条，随检测逐张推进 */
 '<div style="margin:0 0 14px"><div style="height:6px;border-radius:99px;background:var(--border,#e6ecf5);overflow:hidden"><i id="chkProgFill" style="display:block;height:100%;width:0;border-radius:99px;background:var(--blue1,#1976D2);transition:width var(--dur-track) ease"></i></div>' +
 '<div id="chkProgTxt" style="font-size:12px;color:var(--text-light);margin-top:6px">正在准备检查清单</div></div>' +
 '<div class="chk-scroll"><div class="chk-skel">' +
 '<div class="sk-line" style="height:14px;width:70%"></div>' +
 '<div class="sk-line" style="height:14px;width:50%"></div>' +
 '<div class="sk-line" style="height:14px;width:62%"></div></div></div></div>';
 document.body.appendChild(_shell);
 requestAnimationFrame(function () { _shell.classList.add('open'); });
 _shell.addEventListener('click', function (e) {
 if (e.target === _shell || e.target.closest('[data-x]')) { _shell.dataset.userClosed = '1'; _shell.classList.remove('open'); setTimeout(function () { _shell.remove(); }, 200); }
 });
 }
 var imgs = [];
 products.forEach(function (p) {
 var pname = '【' + (p.title || ('资源#' + p.id)) + '】';
 var addImg = function (src, pos, field, idx) { if (src) imgs.push({ src: src, where: pname + pos, pid: p.id, field: field, idx: idx }); };
 /* v551 条5（老板：【系统体检里同图判定是不是有问题，实际上不同图】）：
 原逻辑把【封面 p.img】和【封面组第一张 cover_images[0]】各登记一次——
 这两者在资源页渲染的是同一张图（封面组第一张就是封面），URL 必然相同，
 于是每一个资源都会被判成【同图重复引用 2 处】，全是误报。
 现在封面组第一张若与封面同址就跳过，只登记一次；真正不同的图才参与重复判定。 */
 var _cov = p.img || '';
 addImg(_cov, '封面', 'img', -1);
 (p.coverImages || []).forEach(function (u, i) {
 if (!u) return;
 if (u === _cov) return; /* 与封面同址=同一张图，同一位置，不重复登记 */
 addImg(u, '封面组', 'cover_images', i);
 });
 (p.detailImages || []).forEach(function (u, i) { addImg(u, '详情图', 'detail_images', i); });
 });
 /* 外链收集（资源详情 + 类型专属内容里的 http 链接） */
 var links = []; var linkKey = {};
 products.forEach(function (p) {
 var pname = '【' + (p.title || ('资源#' + p.id)) + '】';
 var htmls = [p.detail || ''];
 (p.variants || []).forEach(function (v) { if (v.resourceContent) htmls.push(v.resourceContent); });
 htmls.forEach(function (h) {
 try {
 var dv = document.createElement('div'); dv.innerHTML = h;
 Array.prototype.forEach.call(dv.querySelectorAll('a[href]'), function (a) {
 var href = a.getAttribute('href') || '';
 if (/^https?:\/\//i.test(href) && href.indexOf(location.host) < 0) {
 var k = href + '|' + p.id;
 if (!linkKey[k]) { linkKey[k] = 1; links.push({ href: href, where: pname, pid: p.id }); }
 }
 });
 } catch (e0) { if (window.__silent) window.__silent(e0); }
 });
 });
 if (!imgs.length && !links.length) { var _eS = document.getElementById('sysCheckMask'); if (_eS) _eS.remove(); if (!silent && window.showToast) window.showToast('没有可检查的内容', 'info'); resolve(null); return; } /* v442：早退先撤【体检中】弹窗 */
 if (!silent && window.showToast) window.showToast('系统体检中：图片 ' + imgs.length + ' 张，外链 ' + links.length + ' 条', 'info');

 /* 图片按 URL 去重并发检测；引用关系统计重复；同趟 fetch 测体积（#79 超大图） */
 var refMap = {};
 imgs.forEach(function (it) { (refMap[it.src] = refMap[it.src] || []).push(it); });
 var testList = Object.keys(refMap).map(function (src) { return { src: src, refs: refMap[src] }; });
 var broken = [], oversize = [], done = 0, total = testList.length;
 /* v546h：真实进度条——图片与各条外链各自回一个就往前走一格，老板能看见卡在哪一步 */
 var _pgFill = document.getElementById('chkProgFill');
 var _pgTxt = document.getElementById('chkProgTxt');
 var _linkCnt = 0, _pTotal = total + links.length, _pLast = -1;
 function __tickProg(stage) {
 if (!_pgFill) return;
 var d = done + _linkCnt;
 var pct = _pTotal ? Math.round(d / _pTotal * 100) : 100;
 if (pct === _pLast && !stage) return;
 _pLast = pct;
 try { _pgFill.style.width = (stage ? 96 : pct) + '%'; } catch (eP) {}
 if (_pgTxt) _pgTxt.textContent = stage || ('正在检查：图片 ' + done + ' / ' + total + ' 张，外链 ' + _linkCnt + ' / ' + links.length + ' 条（' + pct + '%）');
 }
 __tickProg();
 /* v438b：双阶段齐活再渲染（图片+外链都回来才算完）；v439 #79：同源图 fetch 测大小 */
 var imgDone = new Promise(function (res) { window.__sysImgFinish = res; });
 /* v448 修复【外链检测必然误报】：CSP 的 connect-src 只允许 'self'，原来对每条外链发
 fetch(no-cors) 在线上必被安全策略拦截 —— 结果①控制台刷 CSP 违规 ②所有外链一律被标
 【疑似失效】（误报），体检结论不可信。现改为：
，图片类外链（扩展名可判）→ 用 Image 探测（img-src 允许 https:，不受 connect-src 限制）；
，网页类外链 → 不发起任何请求，标为【未检测】(ok=null)，不参与失效统计。
 渲染端原本就用 L.ok === false / === true 严格判断，null 天然被排除，无需改动下游。 */
 var linkDone = Promise.all(links.map(function (L) {
 return new Promise(function (res) {
 var href = String(L.href || '');
 if (/\.(png|jpe?g|gif|webp|svg|ico|bmp)(\?|#|$)/i.test(href)) {
 var imL = new Image(), settled = false;
 var done2 = function (v) { if (settled) return; settled = true; L.ok = v; _linkCnt++; __tickProg(); res(L); };
 imL.onload = function () { done2(true); };
 imL.onerror = function () { done2(false); };
 setTimeout(function () { done2(null); }, 6000);
 imL.src = href;
 } else {
 L.ok = null; L.unchecked = true; _linkCnt++; __tickProg(); res(L);
 }
 });
 })).then(function () { return links; });
 var finish = function () {
 if (done < total) return;
 window.__sysImgFinish();
 };
 /* v534（事故 #61）：done2/finish2 必须在循环之前声明——原来写在 forEach 之后，
 var 提升让循环里的 finish2 还是 undefined，跨域图走 else 分支时就成了 setTimeout(undefined, 0)，
 浏览器把它当字符串去执行（CSP 拦下并刷控制台），同时计数永远不 +1，
 导致 sizeDone 每次都要等满 8 秒超时（体检【点完要转圈很久】的真因之一，超时值见下方 setTimeout 的 8000）。 */
 var done2 = 0;
 var finish2 = function () { done2++; };
 testList.forEach(function (it) {
 var im = new Image();
 var fin = function (ok) { done++; if (!ok) broken.push(it); __tickProg(); finish(); };
 im.onload = function () { fin(true); };
 im.onerror = function () { fin(false); };
 setTimeout(function () { if (!im.complete) fin(false); }, 8000);
 im.src = it.src;
 /* #79 超大图：同源（/img/、相对路径）才 fetch 测体积，跨域拿不到就算了 */
 if (/^\/|^\./i.test(it.src) || it.src.indexOf(location.host) >= 0) {
 fetch(it.src, { cache: 'force-cache' }).then(function (r) { return r.blob(); }).then(function (bl) {
 it.size = bl.size; if (bl.size > 1024 * 1024) oversize.push(it); finish2();
 }).catch(function () { finish2(); });
 } else setTimeout(finish2, 0);
 });
 var sizeDone = new Promise(function (res) {
 var t = setInterval(function () { if (done2 >= total) { clearInterval(t); res(); } }, 120);
 setTimeout(function () { clearInterval(t); res(); }, 9000);
 });
 if (!total) finish();
 Promise.all([imgDone, linkDone, sizeDone]).then(function () {
 __tickProg('图片和外链已查完，正在核对运行环境');
 /* 重复引用：同 URL 被 2 处以上引用 */
 var dups = testList.filter(function (t) { return t.refs.length > 1; });
 /* #115 环境检查（并行四项） */
 var envJobs = [
 fetch('/api/health', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (h) {
 return { name: '后端连通', ok: !!(h && h.ok && h.ready), detail: (h && h.ready) ? '数据库就绪' : ((h && h.msg) || '未就绪（首次部署请先初始化）') };
 }).catch(function () { return { name: '后端连通', ok: false, detail: '接口不通' }; }),
 /* v631h（线上实测）：原来只认 reg.active，而后台页刚打开时 SW 常处在 installing/waiting，
   于是一次误报【未注册】——实测 getRegistrations() 明明有 1 个且已 activated。
   现在 active / waiting / installing 任一有 scriptURL 就算已注册。 */
 (navigator.serviceWorker ? navigator.serviceWorker.getRegistration() : Promise.resolve(null)).then(function (reg) {
 var anySw = reg ? (reg.active || reg.waiting || reg.installing || null) : null;
 var swUrl = anySw ? anySw.scriptURL : '';
 if (!swUrl) return { name: '离线缓存（SW）', ok: false, detail: '未注册' };
 return fetch(swUrl, { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
 var m = /wnzyq-v\d+/.exec(t);
 return { name: '离线缓存（SW）', ok: true, detail: '版本 ' + (m ? m[0] : '未知') };
 }).catch(function () { return { name: '离线缓存（SW）', ok: true, detail: '已注册（版本读取失败）' }; });
 }).catch(function () { return { name: '离线缓存（SW）', ok: false, detail: '浏览器不支持' }; }),
 (window.caches ? caches.keys() : Promise.resolve([])).then(function (keys) {
 return { name: '静态缓存', ok: true, detail: keys.length ? keys.join('、') : '暂无缓存' };
 }).catch(function () { return { name: '静态缓存', ok: false, detail: '不可用' }; }),
 Promise.resolve().then(function () {
 try { localStorage.setItem('__probe', '1'); localStorage.removeItem('__probe');
 return { name: '本地存储', ok: true, detail: 'localStorage / sessionStorage 可用' };
 } catch (e) { return { name: '本地存储', ok: false, detail: '被禁用（无痕模式可能影响登录保持）' }; }
 }),
 /* v735 条8 B5：收藏埋点（只读自检，不写任何数据）。
    收藏的埋点通道是 track(type='favorite') → 后台统计接口的 overview.favorites（区间口径）。
    这里拉一次接口，只验证：接口通、返回里有 favorites 字段、值是数字。
    值=0 **不算故障**——新站/没人收藏本来就该是 0，所以 ok=true，只把数字写进 detail。
    真断了（字段缺失/接口不通）才 ok=false，会进体检问题计数，信息中心能看到。 */
 fetch('/api/admin/stats?days=2', { cache: 'no-store', credentials: 'include' }).then(function (r) { return r.json(); }).then(function (j) {
 var n = (j && j.overview) ? j.overview.favorites : undefined;
 if (n === undefined || n === null) return { name: '收藏埋点', ok: false, detail: '接口未返回 favorites 字段（埋点链路可能未生效）' };
 return { name: '收藏埋点', ok: true, detail: '通道正常，近 2 天上报 ' + Number(n) + ' 条' };
 }).catch(function () { return { name: '收藏埋点', ok: false, detail: '统计接口不通' }; })
 ];
 Promise.all(envJobs).then(function (env) {
 var R0 = { totalImgs: imgs.length, testList: testList, broken: broken, dups: dups, links: links, oversize: oversize, env: env };
 /* #80：体检提醒标记——有问题记（信息中心提醒），复查正常清除 */
 try {
 var badN = sysAlertCount(R0);
 if (badN > 0) localStorage.setItem('wnzyq_syscheck_alert', JSON.stringify({ day: new Date().toDateString(), n: badN }));
 else localStorage.removeItem('wnzyq_syscheck_alert');
 if (window.__syscheckAlertChanged) window.__syscheckAlertChanged();
 } catch (eAl) {}
 if (silent) { resolve(R0); return; }
 renderSysResult(R0);
 resolve(R0);
 });
 });
 });
 }

 /* #80：体检问题计数（失效图+超大图+死链+环境异常）——提醒标记与信息中心条目共用 */
 function sysAlertCount(R0) {
 return (R0.broken || []).length + (R0.oversize || []).length + (R0.links || []).filter(function (L) { return L.ok === false; }).length + (R0.env || []).filter(function (e) { return !e.ok; }).length;
 }

 /* #79 压缩替换：canvas 压缩（PNG 保 PNG / 其余 JPEG 0.82，最大边 2000）→ 图仓 → 部分更新字段（原图可恢复） */
 function compressBlob(src) {
 return fetch(src, { cache: 'force-cache' }).then(function (r) { return r.blob(); }).then(function (bl) {
 return new Promise(function (res, rej) {
 var im = new Image();
 im.onload = function () {
 try {
 var mx = 2000, sc = Math.min(1, mx / Math.max(im.width, im.height));
 var cv = document.createElement('canvas'); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
 cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
 var isPng = /png/i.test(bl.type);
 cv.toBlob(function (nb) { nb ? res(nb) : rej(new Error('压缩失败')); }, isPng ? 'image/png' : 'image/jpeg', 0.82);
 } catch (e) { rej(e); }
 };
 im.onerror = function () { rej(new Error('图片读取失败')); };
 im.src = src;
 });
 });
 }
 function replaceOversize(it, btn) {
 if (btn) { btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '压缩中'); else btn.textContent = '压缩中'; } /* v651：统一忙碌套 */
 compressBlob(it.src).then(function (nb) {
 if (!window.__uploadToBucket) throw new Error('上传组件未就绪');
 var fname = 'c' + Date.now() + (/png/i.test(nb.type) ? '.png' : '.jpg');
 return window.__uploadToBucket(new File([nb], fname, { type: nb.type }));
 }).then(function (newUrl) {
 if (!newUrl) throw new Error('上传失败');
 /* 同 URL 的每处引用逐字段部分更新（原图由后端记入 original_urls 可恢复） */
 var seq = Promise.resolve();
 it.refs.forEach(function (ref) {
 seq = seq.then(function () {
 return fetch('/api/admin/products/' + ref.pid, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ partial: 'imgfield', field: ref.field, value: newUrl }) });
 });
 });
 return seq.then(function () { return newUrl; });
 }).then(function (newUrl) {
 it.replaced = newUrl;
 if (window.showToast) window.showToast('已换成压缩图', 'success');
 /* 就地刷新该行状态 */
 var row = btn && btn.closest('[data-osidx]');
 if (row) renderOversizeRowState(row, it);
 if (btn) { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = '压缩替换'; } /* v651：配对复原（清 is-busy/aria-busy 并把原文字还回去） */
 }).catch(function (e) {
 if (window.showToast) window.showToast('替换失败：' + (e.message || '未知错误'), 'error');
 if (btn) { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = '压缩替换'; } /* v651：配对复原（清 is-busy/aria-busy 并把原文字还回去） */
 });
 }
 function restoreOversize(it, btn) {
 if (btn) { btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '恢复中'); else btn.textContent = '恢复中'; } /* v651：统一忙碌套 */
 var seq = Promise.resolve();
 it.refs.forEach(function (ref) {
 seq = seq.then(function () {
 return fetch('/api/admin/products/' + ref.pid, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ partial: 'imgrestore', field: ref.field }) });
 });
 });
 seq.then(function () { it.replaced = null;
 if (window.showToast) window.showToast('已恢复原图', 'success');
 var row = btn && btn.closest('[data-osidx]');
 if (row) renderOversizeRowState(row, it);
 if (btn) { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = '压缩替换'; } /* v651：配对复原（清 is-busy/aria-busy 并把原文字还回去） */
 }).catch(function () { if (window.showToast) window.showToast('恢复失败', 'error'); if (btn) { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = '恢复原图'; } }); /* v651：配对复原 */
 }
 function renderOversizeRowState(row, it) {
 var act = row.querySelector('[data-osact]');
 if (!act) return;
 if (it.replaced) {
 act.innerHTML = '<span style="color:#2e7d32;font-size: 12px">✓ 已替换</span> <button type="button" class="btn-blue btn-inline-pd" data-osrestore="1">恢复原图</button>';
 var rb = act.querySelector('[data-osrestore]');
 rb.addEventListener('click', function () { restoreOversize(it, rb); });
 } else {
 act.innerHTML = '<button type="button" class="btn-blue btn-inline-pd" data-osrep="1">压缩替换</button>';
 var pb = act.querySelector('[data-osrep]');
 pb.addEventListener('click', function () { replaceOversize(it, pb); });
 }
 }
 /* 恢复历史：刷新体检时若上次替换过，从后端 original_urls 读不回前端状态——改为结果行打开时查一次（简化：本次会话内 it.replaced 记忆，跨会话点【压缩替换】重新替换原图也无损） */

 function renderSysResult(R0) {
 /* v614d：这里原来先无条件 remove 掉【体检中】弹窗，后面才去读它判断“用户关没关”——
 元素都没了，判断永远是“没关”，于是点了关闭结果弹窗又冒回来（journey-admin 的间歇性失败）。
 先在移除前把状态记下来。 */
 var _prev = document.getElementById('sysCheckMask');
 window.__chkClosedEarly = !!(_prev && (_prev.dataset.userClosed === '1' || !_prev.classList.contains('open')));
 if (_prev) _prev.remove();
 var brokenRows = R0.broken.map(function (it) {
 return '<div class="chk-row">' +
 '<span class="chk-thumb chk-thumb-bad">✕</span>' +
 '<span class="chk-main"><b>' + esc(it.refs[0].where) + '</b><span class="chk-sub">' + esc(it.src) + '</span></span>' +
 '<button type="button" class="btn-blue btn-inline-pd" data-goto-pid="' + esc(String(it.refs[0].pid)) + '">去处理</button></div>';
 });
 var dupRows = R0.dups.map(function (it) {
 var wheres = it.refs.map(function (r) { return r.where; }).join('、');
 return '<div class="chk-row">' +
 '<img class="chk-thumb" src="' + esc(it.src) + '" alt="重复引用的图片">' +
 '<span class="chk-main"><b>被 ' + it.refs.length + ' 处引用</b><span class="chk-sub">' + esc(wheres) + '</span></span></div>';
 });
 var badLinks = R0.links.filter(function (L) { return L.ok === false; });
 var okLinks = R0.links.filter(function (L) { return L.ok === true; }).length;
 var uncheckedLinks = (R0.links || []).filter(function (L) { return L.ok === null; }).length; /* v448：网页类外链受 CSP 限制无法自动检测，需人工核对 */
 var linkRows = badLinks.map(function (L) {
 return '<div class="chk-row">' +
 '<span class="chk-thumb chk-thumb-bad">⚠</span>' +
 '<span class="chk-main"><b>' + esc(L.where) + '</b><span class="chk-sub">' + esc(L.href) + '</span></span>' +
 (L.pid ? '<button type="button" class="btn-blue btn-inline-pd" data-goto-pid="' + esc(String(L.pid)) + '">去处理</button>' : '') + '</div>';
 });
 /* #79 超大图分组（>1MB，可压缩替换+恢复原图） */
 var osRows = (R0.oversize || []).map(function (it, oi) {
 return '<div class="chk-row" data-osidx="' + oi + '">' +
 '<img class="chk-thumb" src="' + esc(it.src) + '" alt="超大图片">' +
 '<span class="chk-main"><b>' + esc(it.refs[0].where) + ' <span class="chk-size">' + (it.size ? (it.size / 1024 / 1024).toFixed(2) + ' MB' : '') + '</span></b><span class="chk-sub">' + esc(it.src) + '</span></span>' +
 '<span class="chk-act" data-osact="1"></span>' +
 '<button type="button" class="row-btn" data-goto-pid="' + esc(String(it.refs[0].pid)) + '">去处理</button></div>';
 });
 var badEnv = (R0.env || []).filter(function (e) { return !e.ok; });
 var envRows = (R0.env || []).map(function (e) {
 return '<div class="chk-row">' +
 '<span class="chk-thumb ' + (e.ok ? 'chk-thumb-ok' : 'chk-thumb-bad') + '">' + (e.ok ? '✓' : '✕') + '</span>' +
 '<span class="chk-main"><b>' + esc(e.name) + '</b><span class="chk-sub">' + esc(e.detail) + '</span></span></div>';
 });
 /* v540：每个分组一页 20 条（体检结果可能上千条，原来一次性铺开会很卡） */
 var CHK_DATA = { env: envRows, broken: brokenRows, dups: dupRows, links: linkRows, os: osRows };
 var sec = function (title, tone, key, arr, note, count) {
 if (!arr || !arr.length) return '';
 return '<div class="chk-sec"><div class="chk-sec-h ' + tone + '"><span>' + title + '</span>' +
 (note ? '<span class="chk-note">' + note + '</span>' : '') +
 (count != null ? '<span class="chk-n">' + count + '</span>' : '') + '</div>' +
 '<div class="chk-sec-b" data-chk="' + key + '"></div></div>';
 };
 var body = sec('环境检查', badEnv.length ? 'is-bad' : 'is-ok', 'env', envRows, '后端 / 离线缓存 / 静态缓存 / 本地存储 / 收藏埋点',
 ((R0.env || []).length - badEnv.length) + '/' + (R0.env || []).length + ' 正常') +
 sec('失效图片', 'is-bad', 'broken', brokenRows, '点【去处理】直接打开对应资源编辑', R0.broken.length + ' 张') +
 sec('重复图片引用', 'is-warn', 'dups', dupRows, '同图多处使用，确认是否故意', R0.dups.length + ' 组') +
 sec('疑似失效外链', 'is-bad', 'links', linkRows, '跨域限制下只测图片类外链，网页链接需人工核对', badLinks.length + ' 条') +
 sec('超大图片', 'is-warn', 'os', osRows, '超 1MB 拖慢加载；压缩替换后原图留存可恢复', (R0.oversize || []).length + ' 张');
 var hasIssue = R0.broken.length || R0.dups.length || badLinks.length || (R0.oversize || []).length || badEnv.length;
 if (!hasIssue) body = '<div class="chk-empty">全部正常 ✓ 图片 ' + R0.totalImgs + ' 张，外链 ' + okLinks + '/' + R0.links.length + ' 条可达，环境 ' + (R0.env || []).length + '/' + (R0.env || []).length + '</div>';
 /* v534：顶部摘要改成一行小签（原来是灰字长句，挤成一团看不清哪个数是要紧的） */
 var chip = function (n, label, tone) {
 return '<span class="chk-chip' + (tone ? ' ' + tone : '') + '">' + label + ' <b>' + n + '</b></span>';
 };
 var chips = chip(R0.totalImgs, '图片', '') +
 chip(R0.broken.length, '失效', R0.broken.length ? 'is-bad' : '') +
 chip(R0.dups.length, '重复', R0.dups.length ? 'is-warn' : '') +
 chip(badLinks.length, '失效外链', badLinks.length ? 'is-bad' : '') +
 (uncheckedLinks ? chip(uncheckedLinks, '待人工核对', 'is-warn') : '') +
 chip((R0.oversize || []).length, '超大图', (R0.oversize || []).length ? 'is-warn' : '');
 var mask = document.createElement('div');
 /* v442 条3：用户中途关掉了【体检中】弹窗 → 结果不再弹窗打扰（仍照常 resolve 供自动体检用） */
 var _prevMask = document.getElementById('sysCheckMask');
 /* v614c：判“用户已经关了”要三种情况都算：显式点过 ×（userClosed）、
 或者弹窗已经不在 DOM、或者已经不含 open 类。原来只看 userClosed，
 结果“程序化把 open 拿掉”的关闭方式（以及遮罩被别处收起）会让结果弹窗又冒回来。 */
 var _wasClosed = !!window.__chkClosedEarly || !!(_prevMask && (_prevMask.dataset.userClosed === '1' || !_prevMask.classList.contains('open')));
 window.__chkClosedEarly = false;
 if (_wasClosed) {
 /* v631i（线上报错实测 id=99）：这里没有判空——体检弹窗若已被移除，getElementById 返回 null，
    .remove() 直接抛 TypeError，被前端报错通道记成一条【Cannot read properties of null (reading 'remove')】。
    功能本身不受影响（结果照样返回），但后台报错页会凭空多一条红。 */
 var _m0 = document.getElementById('sysCheckMask'); if (_m0) _m0.remove(); return; }
 mask.className = 'modal-mask'; mask.id = 'sysCheckMask';
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="系统体检" style="max-width:var(--modal-w-xl)"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
 '<h2 class="modal-title">系统体检</h2>' +
 '<div class="chk-sum">' + chips + '</div>' +
 '<div class="chk-scroll">' + body + '</div></div>'; /* v608（老板 11-12 第 14 条）：系统体检底部不要关闭键，头部 × 已够 */
 document.body.appendChild(mask);
 requestAnimationFrame(function () {
 mask.classList.add('open');
 try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {} /* v439 #84：弹窗打开聚焦关闭键 */
 });
 /* v540：分组渲染 + 每段一页 20 条（体检结果可能上千条） */
 var __chkPage = {};
 var bindOsRows = function () { /* #79 超大图行动作绑定（按 data-osidx 直接取对象） */
 Array.prototype.forEach.call(mask.querySelectorAll('[data-osidx]'), function (row) {
 var it = (R0.oversize || [])[Number(row.getAttribute('data-osidx'))];
 if (!it) return;
 renderOversizeRowState(row, it);
 });
 };
 var paintChk = function (key) {
 var holder = mask.querySelector('[data-chk="' + key + '"]');
 if (!holder) return;
 var st = window.__slicePage(CHK_DATA[key] || [], __chkPage[key] || 1, window.LIST_PAGE_SIZE || 20);
 __chkPage[key] = st.page;
 holder.innerHTML = st.items.join('') + (st.totalPages > 1 ? '<div class="uni-pager" data-chkpg="' + key + '"></div>' : '');
 var pg = holder.querySelector('[data-chkpg]');
 if (pg && window.buildUniPager) {
 window.buildUniPager(pg, {
 page: st.page, totalPages: st.totalPages, total: st.total, unit: '项',
 onPage: function (p9) { __chkPage[key] = p9; paintChk(key); }
 });
 }
 if (key === 'os') bindOsRows();
 /* 缩略图加载失败就藏起来（复用到每一页） */
 Array.prototype.forEach.call(holder.querySelectorAll('img.chk-thumb'), function (im) {
 im.addEventListener('error', function () { this.style.visibility = 'hidden'; });
 });
 };
 ['env', 'broken', 'dups', 'links', 'os'].forEach(paintChk);
 /* v534：缩略图 onerror 已改成 addEventListener（内联写法被 CSP 拦下）；v540 起并入 paintChk 每页生效 */
 mask.addEventListener('click', function (e) {
 var go = e.target.closest && e.target.closest('[data-goto-pid]');
 if (go) { gotoEditProduct(go.getAttribute('data-goto-pid')); return; }
 if (e.target === mask || e.target.closest('[data-x]')) { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
 });
 }

 /* 定位：关体检弹窗 → 切资源管理 → 找到资源行高亮 → 打开编辑弹窗 */
 function gotoEditProduct(pid) {
 /* v590（老板 11-09 第 11 条）：点【去处理】不许跳走（原来会关掉体检窗、切到资源页、再翻列表点编辑），
 就地在这层弹窗上打开这条资源的编辑弹窗——关掉编辑回到体检，位置一点不丢。 */
 if (!pid) return;
 if (typeof window.__openEdit !== 'function') { if (window.showToast) window.showToast('请稍后重试', 'error'); return; }
 fetch('/api/admin/products/' + encodeURIComponent(pid), { credentials: 'include' })
 .then(function (r) { return r.json(); })
 .then(function (j) {
 if (!j || !j.ok || !j.product) { if (window.showToast) window.showToast((j && j.msg) || '这条资源取不到（可能已删除）', 'error'); return; }
 window.__openEdit(j.product);
 /* v591：编辑弹窗在 DOM 里靠前，体检窗是后插进 body 的，同 z-index 时会盖在编辑窗上面——
 实测点【去处理】编辑窗打开了却看不见。这里把它提到 body 末尾，保证叠在体检上面。 */
 try {
 var em = document.getElementById('editMask');
 if (em && em.parentNode) em.parentNode.appendChild(em);
 } catch (eR) {}
 })
 .catch(function () { if (window.showToast) window.showToast('打开失败，请重试', 'error'); });
 }


 /* ===== v439 #116 子账号管理（拍板 v3：三把锁/层级不限/绝对管理权） ===== */
 function usersCall(method, body, done, fail, urlOverride) { fetch(urlOverride || '/api/admin/users', { method: method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined }) /* v443 条6：删除等需带 id 查询串的场景用 urlOverride */
 .then(function (r) { return r.json(); })
 .then(function (x) { if (x && x.ok) { if (done) done(x); } else { if (window.showToast) window.showToast((x && x.msg) || '操作失败', 'error'); if (fail) fail(x); } })
 .catch(function () { if (window.showToast) window.showToast(window.T('netFail'), 'error'); if (fail) fail(); });
 }
 /* v454：账号操作的小弹窗（改密/冻结/删除共用）——样式与全站弹窗一致，不再用浏览器原生 prompt */
 function usAsk(title, msg, opts, onOk) {
 opts = opts || {};
 var old = document.getElementById('usAskMask'); if (old) old.remove();
 var m = document.createElement('div');
 m.className = 'modal-mask'; m.id = 'usAskMask';
 m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" style="max-width:var(--modal-w-md)">' /* v807：usAsk 440(--modal-w-xs 已删) → 520 中档（老板拍板；规范 2.2.1 五档） */
 + '<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>'
 + '<h2 class="modal-title">' + esc(title) + '</h2>'
 + '<p style="font-size: 14px;color:var(--text-light);margin:0 0 10px;line-height:1.6">' + msg + '</p>'
 + (opts.input ? '<input class="input w-full-mb10" id="usAskInput" type="' + (opts.inputType || 'text') + '" maxlength="' + (opts.maxlength || 50) + '" placeholder="' + esc(opts.placeholder || '') + '">' : '')
 + '<div class="modal-footer"><button class="modal-inner-btn" id="usAskOk">' + esc(opts.okText || '确定') + '</button><button class="modal-close" data-x="1">关闭</button></div></div>';
 document.body.appendChild(m);
 requestAnimationFrame(function () { m.classList.add('open'); var i = m.querySelector('#usAskInput'); if (i) { try { i.focus({ preventScroll: true }); } catch (e) { i.focus(); } } });
 function close() { m.classList.remove('open'); setTimeout(function () { m.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180); }
 m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-x]')) close(); });
 m.querySelector('#usAskOk').addEventListener('click', function () {
 var v = m.querySelector('#usAskInput') ? m.querySelector('#usAskInput').value : '';
 if (opts.input && !String(v).trim()) { if (window.showToast) window.showToast('请填写内容', 'error'); return; }
 var btn = this; btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '处理中'); else btn.textContent = '处理中'; /* v651：统一忙碌套 */
 onOk(String(v).trim(), function () { close(); }, function () { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = opts.okText || '确定'; });
 });
 }
 function usersPwd(u) {
 usAsk('修改密码', '给【' + esc(u.username) + '】设置新密码（6-50 位）。', { input: true, inputType: 'password', placeholder: '新密码', okText: '确定' }, function (v, done, fail) {
 if (v.length < 6) { if (window.showToast) window.showToast('密码至少 6 位', 'error'); fail(); return; }
 usersCall('PUT', { id: u.id, op: 'resetpwd', password: v }, function () { if (window.showToast) window.showToast('密码已更新', 'success'); done(); }, fail);
 });
 }
 function usersStatus(u, st) {
 usAsk(st ? '解冻账号' : '冻结账号', (st ? '解冻后【' : '冻结后【') + esc(u.username) + (st ? '】可以重新登录。' : '】将无法登录（已有数据保留）。'), { okText: st ? '解冻' : '冻结' }, function (v, done, fail) {
 usersCall('PUT', { id: u.id, op: 'status', status: st }, function () { if (window.showToast) window.showToast(st ? '已解冻' : '已冻结', 'success'); done(); renderUsersList(); }, fail);
 });
 }
 function usersDel(u, children, subtree) {
 /* v680（老板 11-21）：删账号改成进回收站点——文案必须如实说【进回收站点、60 天可恢复、下级上移到当前账号名下】，
    原来写【下级一并失效】是错的（实际是上移），而且当时根本没有账号回收站点。 */
 var warn = (subtree > 0)
 ? '该账号下有 <b>' + subtree + '</b> 个下级账号，删除后它们会<b>上移到当前账号名下</b>，照常可以登录（不会失效）。'
 : '删除后该账号立即无法登录，其新增的内容按分类范围保留。';
 usAsk('删除账号', '确认删除【' + esc(u.username) + '】？<br>' + warn +
 '<br>账号会进入<b>回收站点</b>保留 60 天，期间可以恢复。', { okText: '删除' }, function (v, done, fail) {
 usersCall('DELETE', null, function () { if (window.showToast) window.showToast('已移入回收站点', 'success'); done(); renderUsersList(); }, fail, '/api/admin/users?id=' + u.id);
 });
 }

 function openUsers() {
 /* v512：进账号管理前先静默刷一次分类——否则刚新增的分类在【分类范围】里看不到，
 老板会以为新增没生效（实测：不刷就一直是登录那一刻的分类表） */
 try { if (window.loadCategories) window.loadCategories(true); } catch (e) {}
 var old = document.getElementById('usersMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'usersMask';
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="账号管理"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
 '<h2 class="modal-title">账号管理</h2><div class="form" id="usBody">' +
 '<div style="padding:10px 0">' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '</div></div></div>' /* v443 条13：加载统一为全站骨架 */;
 document.body.appendChild(mask);
 requestAnimationFrame(function () {
 mask.classList.add('open');
 try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {}
 });
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 mask.addEventListener('click', function (e) {
 if (e.target === mask || e.target.closest('[data-x]')) { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
 });
 renderUsersList();
 }
 /* ===== v741 ・ 账号标签按【真实权限】显示，不再按 parentId 判角色 =====
   背景（18.7 #88 只调查 → #104 修正）：`admin_users.role` 全表只有 'sub'——建表默认 `'sub'`（_utils.js:213）、
   建账号写死 `'sub'`（users.js:118-119）、全仓无 `UPDATE admin_users SET role`；
   `'super'` 只由 _utils.js:185 按 `sessions.utype='a'` 硬编码产生，而那只属于 `admins` 表那条唯一主账号，
   **永远不会出现在本列表**。所以老写法
       role==='super' ? '超级管理员' : (parentId ? '子账号' : '管理员')
   的第一档是死分支，第三档把 parentId=0 的普通子账号全标成【管理员】（线上实测 13 个），
   跟实际权限毫无关系——`parentId=0` 不带来任何额外权限。
   老板裁定（A 方案）：不改成【子账号】，要**显示真实权限**——标签【N 项权限】，悬停展开看是哪 N 项。
   权限数据结构与语义以 `functions/_perms.js` 的 `parsePerms()` 为准；本函数**只做展示统计、不做鉴权**
   （鉴权在后端 can()/catAllowed()，前端镜像在 __permCan()）。 */
 var PERM_GROUPS = ['products', 'cats', 'ann', 'batch', 'data', 'info', 'external', 'account', 'settings', 'system', 'danger'];
 var PERM_SCOPE_KEYS = { users: 1, catsScope: 1, codeScope: 1, annScope: 1 };
/* 返回 { n, items:[{key,name}], scopes:[行] }
   n / items 是【功能项】，严格一一对应（标签上的 N = 悬停里列出的条数，不许对不上）；
   scopes 是范围锁（分类范围 / 公告范围 / 资源码可见性），**不计进 n**，只在受限时单独列一行。
   为什么范围锁必须单列：线上 `qa636part2` 有【查看资源 + 查看分类】两项，但 raw 里没有 catsScope
   → parsePerms 兜底成空数组（=最小权限）→ 它一个分类都看不到、资源列表是空的。
   只写【2 项权限】会让老板以为它能用——【有权限但看不到东西】比【没权限】更难排查。 */
function permSummary(raw) {
  var p = {};
  try { p = typeof raw === 'string' ? (JSON.parse(raw || '{}') || {}) : (raw || {}); } catch (e) { p = {}; }
  if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
  var LABEL = window.__permLabel || {};
  var items = [], seen = {};
  var pushGroup = function (g) {
    var v = p[g];
    /* 只认【对象】形态的组；标量/数组一律跳过（catsScope 等已单独处理） */
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    seen[g] = 1;
    Object.keys(v).forEach(function (k) {
      if (!v[k]) return; /* 只数勾了的 */
      var key = g + '.' + k;
      items.push({ key: key, name: LABEL[key] || key });
    });
  };
  PERM_GROUPS.forEach(pushGroup);
  /* 白名单外的组也要数：parsePerms 会把白名单外的组原样保留成布尔对象，
     漏掉它们就会出现【勾了但不计数】的少报（与 v661 漏组提权同一类错误的展示版）。 */
  Object.keys(p).forEach(function (g) {
    if (seen[g] || PERM_SCOPE_KEYS[g]) return;
    pushGroup(g);
  });
  if (p.users) items.push({ key: 'users', name: LABEL.users || '账号管理' });

  var scopes = [];
  if (items.length) {
    if (p.catsScope !== 'all') {
      var cn = Array.isArray(p.catsScope) ? p.catsScope.length : 0;
      scopes.push('— 分类范围：' + (cn ? ('仅 ' + cn + ' 个分类') : '无（当前看不到任何分类）'));
    }
    if (Array.isArray(p.annScope)) scopes.push('— 公告范围：仅 ' + p.annScope.length + ' 条公告');
    if (p.codeScope === 'all' || p.codeScope === 'scoped') {
      scopes.push('— 资源码：' + (p.codeScope === 'all' ? '全部可见' : '授权范围内可见'));
    }
  }
  return { n: items.length, items: items, scopes: scopes };
}
/* v784：把账号列表刷新入口挂到 window —— 右键【批量勾选】的批量动作在 admin-shell.js 里，
   批量冻结/解冻/删除之后必须让账号树自己重铺一次（跨 IIFE 禁止用裸标识符，规范 18.7p 坑 4）。 */
try { window.__usReload = renderUsersList; } catch (eReloadUs) {}
function renderUsersList() {
 var body = document.getElementById('usBody'); if (!body) return;
 fetch('/api/admin/users', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
 if (!x || !x.ok) { body.innerHTML = '<div class="imp-err">' + esc((x && x.msg) || '加载失败') + '</div>'; return; }
 var me = x.me || {}; window.__usMe = me; window.__usList = x.list || [];
 var isSuper = me.role === 'super';
 var list = window.__usList;
 if (!list.length) { body.innerHTML = (window.__adminEmpty ? window.__adminEmpty('该账号暂无数据') : '该账号暂无数据'); return; }
 /* v454：按 parentId 铺成树（同分类管理：展开/收起、缩进表示层级） */
 var byParent = {};
 list.forEach(function (u) { var pid = Number(u.parentId || 0); (byParent[pid] = byParent[pid] || []).push(u); });
 var order = [], seen = {};
 (function walk(pid, depth) {
 (byParent[pid] || []).forEach(function (u) {
 if (seen[u.id]) return; seen[u.id] = 1;
 order.push({ u: u, depth: depth });
 walk(u.id, depth + 1);
 });
 })(0, 0);
 list.forEach(function (u) { if (!seen[u.id]) { seen[u.id] = 1; order.push({ u: u, depth: 0 }); } });
 window.__usCollapsed = window.__usCollapsed || {};
 /* v540：一页 20 条；同分类一样按"顶层账号 + 它的下级"整组分页，不把上下级拆开 */
 var __usPage = 1, __usPages = 1, __usTotal = order.length;
 var __usSize = window.LIST_PAGE_SIZE || 20;
 var __shown = order;
 if (order.length > __usSize) {
 var __ug = [], __uc = null;
 order.forEach(function (it) {
 if (it.depth === 0) { __uc = [it]; __ug.push(__uc); }
 else if (__uc) __uc.push(it);
 else { __uc = [it]; __ug.push(__uc); }
 });
 var __ups = [], __ub = [], __un = 0;
 __ug.forEach(function (g) {
 if (__un + g.length > __usSize && __ub.length) { __ups.push(__ub); __ub = []; __un = 0; }
 __ub = __ub.concat(g); __un += g.length;
 });
 if (__ub.length) __ups.push(__ub);
 __usPages = __ups.length;
 __usPage = Math.min(Math.max(1, parseInt(window.__usPage, 10) || 1), __usPages);
 window.__usPage = __usPage;
 __shown = __ups[__usPage - 1];
 } else { window.__usPage = 1; }
 var rows = __shown.map(function (it) {
 var u = it.u, hasKids = (byParent[u.id] || []).length > 0;
 /* v595：有下级的账号默认收起（undefined 视为收起），点了才展开 */
 var collapsed = hasKids ? (window.__usCollapsed[u.id] !== false) : false;
 var isMe = u.username === me.username;
 var canManage = isSuper || Number(u.parentId) === Number(me.id);
 /* v674：账号行内键挂 data-perm——后端已经会 403，但按钮看着能点、点了才报错是最差体验
    （与【禁用必须能说明原因】一致）。走现成的 __applyPermUI：没权限就置灰 + 悬停说清缺哪项。 */
 var ops = canManage && !isMe ? '<button type="button" class="row-btn" data-perm="account.edit" data-ua="edit" data-id="' + u.id + '">编辑</button>'
 + '<button type="button" class="row-btn" data-perm="account.pwd" data-ua="pwd" data-id="' + u.id + '">改密</button>'
 + '<button type="button" class="row-btn" data-perm="account.status" data-ua="status" data-id="' + u.id + '" data-st="' + (u.status ? 0 : 1) + '">' + (u.status ? '冻结' : '解冻') + '</button>'
 + '<button type="button" class="row-btn danger" data-perm="account.del" data-ua="del" data-id="' + u.id + '" data-n="' + (u.childrenCount || 0) + '" data-nsub="' + (u.subtreeCount || 0) + '">删除</button>' : '';
 /* v741：先把权限摘要算出来（角色标签 + 下方灰标签都要用） */
 var __pm = permSummary(u.perms);
 /* v741：角色标签。
    ① role==='super' 这一档**理论上永远不会命中**——本列表来自 admin_users，该表 role 只有 'sub'，
       'super' 只属于 admins 表那条主账号（_utils.js:185），它不进这个列表。**保留作兜底**，
       万一以后 admins 表那条也能进列表，不至于又显示成【无权限】把主账号吓一跳。
    ② 有上级 → 【子账号】，按老板口径**不改成权限摘要**（有上级本身就是有效信息）。
       悬停仍然给出它的真实权限，一行不多算。
    ③ 没上级 → 按真实权限：N>0 显示【N 项权限】，N=0 显示【无权限】。
       不再出现【管理员】这三个字：它既不是角色（admin_users 里没有这个角色），也不是权限（parentId=0 不带来任何权限）。 */
 var __roleText, __roleTitle;
 if (u.role === 'super') {
 __roleText = '超级管理员';
 __roleTitle = '主账号，拥有全部权限';
 } else if (Number(u.parentId || 0)) {
 __roleText = '子账号';
 __roleTitle = '挂在上一个账号名下的子账号，' + (__pm.n ? (__pm.n + ' 项权限') : '无任何权限')
 + (__pm.n ? ('\n' + __pm.items.map(function (it) { return it.name; }).join('\n')) : '')
 + (__pm.scopes.length ? ('\n' + __pm.scopes.join('\n')) : '');
 } else if (__pm.n > 0) {
 __roleText = __pm.n + ' 项权限';
 /* 悬停多行：先列 N 项功能（条数必须等于标签上的 N），再放范围锁（以【—】开头，不计数） */
 __roleTitle = __pm.items.map(function (it) { return it.name; }).join('\n')
 + (__pm.scopes.length ? ('\n' + __pm.scopes.join('\n')) : '');
 } else {
 __roleText = '无权限';
 __roleTitle = '这个账号没有任何权限\n登录后看不到任何功能\n请联系管理员开通';
 }
 /* v674：老账号【看得见动不了】——给一行灰字说明，超级管理员一眼就知道要补权限（只做标记，不做一键补齐）。
    v741 判据修正：原来要求 `users=1` 才触发，于是【一个都没勾】的账号（线上 test5050 / qa636zero2）
    反而不显示任何警示，挂着【管理员】+【启用】+【无下级】看着完全正常，给出去才发现是白板。
    现在分两档：
      ① 权限项数 = 0 → 【无权限，看不到功能】（parentId=0 时角色标签已经写了【无权限】，
         不再叠一遍灰字，避免同一个词连说两遍；有上级时角色标签只说【子账号】，这行就必须出）。
      ② 勾了【账号管理】但 account.* 7 项细分一个都没有 → 保留原话【仅能进入，无操作权限】
         （不是【仅能管理账号】：进得去但那面板里新增/编辑/冻结/删除全被 __applyPermUI 置灰，说【能管理】是反向撒谎）。
    ⚠ 文案长度是**卡着量出来定的**，不是随手缩的：`.u-tags-box.is-clipped .u-tags{max-height:22px;overflow:hidden}`
    （admin.css，v633【标签放不下就展开】）→ 标签只显示**第一行**，第二行默认看不见，要用户点 ▾ 才出来。
    实测可用宽：parentId=0 的行 314px、有上级的 296px / 278px。第一行已被【角色(56~67)+启用(44)】占掉 106px，
    写全【无权限，登录后看不到任何功能】（15 字 ≈ 198px）会把这行挤到第二行 → **警示被默认藏起来**，
    等于没改。改成 9 字（≈132px）后首行 244px < 296px，稳进第一行；完整解释放 title 悬停里。 */
 var __acctTag = '', __acctWhy = '';
 if (__pm.n === 0) {
 if (Number(u.parentId || 0)) { __acctTag = '无权限，看不到功能'; __acctWhy = '该账号未勾选任何权限，登录后无法使用任何功能，请联系管理员开通'; }
 } else {
 var __hasUsers = false;
 __pm.items.forEach(function (it) { if (it.key === 'users') __hasUsers = true; });
 if (__hasUsers && !__pm.items.some(function (it) { return it.key.indexOf('account.') === 0; })) {
 __acctTag = '仅能进入，无操作权限';
 __acctWhy = '能打开【账号管理】面板，但里面的新增/编辑/改密/冻结/删除一项都没开';
 }
 }
 var foldHtml = '<button type="button" class="u-fold' + (hasKids ? '' : ' is-leaf') + (collapsed ? ' collapsed' : '') + '" data-fold="' + u.id + '" aria-label="展开或收起" aria-expanded="' + (hasKids ? (collapsed ? 'false' : 'true') : 'false') + '"><svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg></button>'; /* v595：三角移到行尾（老板：标签最右侧） */
 return '<div class="u-row" data-uid="' + u.id + '" data-pid="' + Number(u.parentId || 0) + '" data-depth="' + it.depth + '">'
 + '<span class="u-name" style="margin-left:' + (it.depth * 18) + 'px"><b>' + esc(u.username) + '</b>' + (isMe ? ' <span style="color:var(--blue1);font-size: 12px">（我）</span>' : '')
 + '<span class="u-tags-box is-clipped" data-tagbox="' + u.id + '">'
 + '<span class="u-tags">'
 + '<span class="u-tag u-tag-role" title="' + esc(__roleTitle) + '">' + esc(__roleText) + '</span>'
 + '<span class="u-tag">' + (u.status ? '启用' : '已停用') + '</span>'
 + (__acctTag ? '<span class="u-tag" style="color:var(--text-faint)" title="' + esc(__acctWhy) + '">' + esc(__acctTag) + '</span>' : '')
 + '<span class="u-tag">' + (hasKids ? '下级 ' + (u.subtreeCount || 0) + ' 个' : '无下级') + '</span>'
 + '<span class="u-tag">最近活跃 ' + esc(String(u.lastSeen || '—').slice(0, 16)) + '</span>'
 + (u.note ? '<span class="u-tag u-tag-note">' + esc(u.note) + '</span>' : '')
 + '</span>'
 + '<button type="button" class="u-tagfold" data-tagfold="' + u.id + '" aria-label="展开或收起" aria-expanded="false"><svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg></button>'
 + '</span></span>'
 + '<span class="u-ops">' + ops + '</span>' + foldHtml + '</div>';
 }).join('');
 body.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
 + '<button type="button" class="btn-blue btn-inline-pd" id="usAdd" data-perm="account.add">新增账号</button>'
 + '<span class="pm-hint" style="margin:0">子账号只能挂在当前账号名下</span></div>'
 + '<div class="u-tree">' + rows + '</div>'
 + (__usTotal > __usSize ? '<div class="uni-pager" id="usPager"></div>' : '');
 /* v677（实测发现）：账号列表是 innerHTML 动态铺的，行内键（编辑/改密/冻结/删除）
    虽然都带了 data-perm，但铺完之后没人再跑一遍 __applyPermUI，
    结果 4 个键全是"看着能点、点了才 403"。
    ⚠ 用 setTimeout 不可靠：列表是"先铺骨架 → 拉到数据 → 再铺一次"的两段渲染，
    定时器可能落在两次之间；改用 MutationObserver 盯 #usBody，每次重铺都补一次重算。
    （`__permCan` 里有 `if (!me) return true`，身份未到时重算是空转，无害。） */
 try {
 var __ub = document.getElementById('usBody');
 if (__ub && !__ub.__permOb) {
 __ub.__permOb = new MutationObserver(function () { try { if (window.__applyPermUI) window.__applyPermUI(); } catch (e0) {} });
 __ub.__permOb.observe(__ub, { childList: true, subtree: true });
 }
 } catch (ePA) { if (window.__silent) window.__silent(ePA); }
 try { if (window.__applyPermUI) window.__applyPermUI(); } catch (ePB) { if (window.__silent) window.__silent(ePB); }
 /* v540：账号多了一页 20 条 */
 (function () {
 var pg = document.getElementById('usPager');
 if (pg && window.buildUniPager) {
 window.buildUniPager(pg, {
 page: __usPage, totalPages: __usPages, total: __usTotal, unit: '个',
 onPage: function (p8) { window.__usPage = p8; renderUsersList(); }
 });
 }
 })();

 /* v595（老板 11-10 第 6 条【无法点三角收起下级】）：
 旧实现里 hidden 表是空的、也从来没读 __usCollapsed —— 等于永远没有东西被收起，三角点了白点。
 现在沿祖先链判断：只要任一祖先是收起的，本行就隐藏。 */
 function applyFold() {
 var byId = {};
 body.querySelectorAll('.u-row').forEach(function (r) { byId[r.getAttribute('data-uid')] = r; });
 body.querySelectorAll('.u-row').forEach(function (r) {
 var pid = Number(r.getAttribute('data-pid') || 0);
 var hide = false, guard = 0;
 while (pid && guard++ < 30) {
 if (window.__usCollapsed[pid] !== false) { hide = true; break; }
 var pr = byId[pid]; if (!pr) break;
 pid = Number(pr.getAttribute('data-pid') || 0);
 }
 /* v597（老板 11-10 第 5 条）：原来是 display:none 硬切，一点动效都没有。
 现在先挂 .is-folding 做淡出+收高，180ms 后再真正 display:none；展开反向。 */
 if (hide) {
 if (r.style.display !== 'none' && !r.classList.contains('is-folding')) {
 r.classList.add('is-folding');
 setTimeout(function () {
 if (r.classList.contains('is-folding') && r.getAttribute('data-hide') === '1') r.style.display = 'none';
 }, 180);
 }
 r.setAttribute('data-hide', '1');
 } else {
 r.setAttribute('data-hide', '0');
 if (r.style.display === 'none') {
 r.style.display = '';
 void r.offsetHeight;
 setTimeout(function () { r.classList.remove('is-folding'); }, 20);
 } else {
 r.classList.remove('is-folding');
 }
 }
 });
 }
 body.querySelectorAll('[data-fold]').forEach(function (b) {
 b.addEventListener('click', function () {
 var id = Number(this.getAttribute('data-fold'));
 var wasCollapsed = window.__usCollapsed[id] !== false;
 window.__usCollapsed[id] = !wasCollapsed;
 this.classList.toggle('collapsed', !wasCollapsed);
 this.setAttribute('aria-expanded', wasCollapsed ? 'true' : 'false');
 /* v608（老板 11-12 第 6 条）：这里原来只改 window.__usCollapsed 和类名，**没有重算行显示**——
 所以点下去什么都不会发生。补一次 applyFold()（它负责按祖先链隐藏/显示子行 + 淡出动画）。 */
 applyFold();
 });
 });
 applyFold();
 /* v596（老板 11-10 第 6 条）：标签只有一行时不需要三角——量真实高度，装得下就收起三角 */
 body.querySelectorAll('.u-tags-box').forEach(function (bx) {
 var tg = bx.querySelector('.u-tags');
 if (tg && tg.scrollHeight <= 24) {
 bx.classList.remove('is-clipped');
 var f0 = bx.querySelector('.u-tagfold');
 if (f0) f0.classList.add('is-leaf');
 }
 });

 /* v596（老板 11-10 第 6 条）：标签折叠——第一行最右侧的三角，默认收起，点开看全部标签。
 复用系统 .toggle-arrow（同一个动画出口），只是外壳是 .u-tagfold。 */
 body.querySelectorAll('[data-tagfold]').forEach(function (b) {
 b.addEventListener('click', function (ev) {
 ev.stopPropagation();
 var box = this.parentNode;
 var tg = box ? box.querySelector('.u-tags') : null;
 var clipped = !(box && box.classList.contains('is-clipped'));
 this.classList.toggle('open', !clipped);
 this.setAttribute('aria-expanded', clipped ? 'false' : 'true');
 /* v713（全站统一）：原来只切 is-clipped 类，靠 CSS 的 max-height 22↔400 过渡。
    内容比 400 矮时可见高度在动画开头几帧就长到头（看着没动画）、比 400 高时被裁。
    现在走 __foldAnim：两端都是真实 px（收起 22 与 CSS 同值）。 */
 if (tg && window.__foldAnim) {
 /* v777（全系统折叠点复核）：原来收起终点硬编码 22 —— 但这一行的真实高是
    `margin-top 5 + 一颗标签 20 = 25`（`.u-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px}`，
    标签实测 20px）。停在 22 会把第一行标签的下沿裁掉 3px（下边框不完整），
    和"收起＝只留一行"的语义对不上。改成量第一颗标签的真实高 + margin-top。 */
 var _tagCloseH = 0;
 try {
 var _tcs2 = getComputedStyle(tg);
 var _tmt2 = parseFloat(_tcs2.marginTop) || 0;
 var _tfc2 = tg.querySelector('.u-tag');
 var _tfh2 = _tfc2 ? _tfc2.getBoundingClientRect().height : 0;
 if (_tfh2 > 0) _tagCloseH = Math.round(_tmt2 + _tfh2);
 } catch (eTH) { _tagCloseH = 0; }
 if (!_tagCloseH || _tagCloseH < 12) _tagCloseH = 25; /* 兜底 = 实测 5 + 20 */
 window.__foldAnim(tg, !clipped, function () { if (box) box.classList.toggle('is-clipped', clipped); }, { dur: 220, closedMaxHeight: _tagCloseH });
 } else if (box) {
 box.classList.toggle('is-clipped', clipped);
 }
 });
 });

 var addBtn = body.querySelector('#usAdd');
 if (addBtn) addBtn.addEventListener('click', function () { usersForm(null); });
 body.querySelectorAll('[data-ua]').forEach(function (b) {
 b.addEventListener('click', function () {
 var id = Number(this.getAttribute('data-id'));
 var ua = this.getAttribute('data-ua');
 var list2 = (window.__usList || []);
 var u = list2.filter(function (x) { return x.id === id; })[0] || {};
 if (ua === 'edit') usersForm(u);
 else if (ua === 'pwd') usersPwd(u);
 else if (ua === 'status') usersStatus(u, Number(this.getAttribute('data-st')));
 else if (ua === 'del') usersDel(u, Number(this.getAttribute('data-n') || 0), Number(this.getAttribute('data-nsub') || 0));
 });
 });
 }).catch(function () {
 body.innerHTML = '<div class="imp-err">网络没连上，稍后再试</div>';
 });
 }

 /* v454：权限分组（老板要求写全、排整齐）
 v598（老板 11-10 第 11 条）：文案一律用系统里已有的叫法——分组名对齐顶部菜单
 （资源管理 / 分类管理 / 数据统计 / 平台设置），条目一律"动词+名词"，
 不再自造【看资源 / 挪分类 / 信息中心】这种词。 */
 var PM_GROUPS = [
 /* v668：item 的第三项 = 子权限（主从关系）。只挂真正的主从，别硬凑：
    编辑资源 → 改价/显示隐藏/挪分类（都是"改一条资源"的一部分）
    编辑分类 → 拖动排序（排序是编辑分类的一部分）
    编辑公告 → 显示与隐藏（隐藏是编辑公告的一部分）
    查看总量 → 查查看明细/查看访客IP（明细和 IP 是总量的下钻）
    不挂：试采地址（独立工具）、平台设置（全局配置）、批量操作整组（每项都是独立批量能力）。 */
 { t: '资源管理', k: 'products', items: [['view', '查看资源'], ['add', '新增资源'], ['del', '删除资源'], ['edit', '编辑资源', [['price', '修改价格'], ['online', '显示/隐藏'], ['moveCat', '移动分类']]], ['restore', '恢复回收站点'], ['purge', '彻底删除'], ['code', '资源码与发码'], ['bind', '绑定设备']] },
 { t: '分类管理', k: 'cats', items: [['view', '查看分类'], ['add', '新增分类'], ['del', '删除分类'], ['edit', '编辑分类', [['sort', '拖动排序']]]] },
 { t: '公告', k: 'ann', items: [['view', '查看公告'], ['add', '发布公告'], ['del', '删除公告'], ['edit', '编辑公告', [['hide', '显示与隐藏']]]] },
 { t: '批量操作', k: 'batch', items: [['import', '批量导入'], ['price', '批量修改价格'], ['online', '批量显示与隐藏'], ['del', '批量删除']] },
 { t: '数据统计', k: 'data', items: [['export', '导出数据'], ['stats', '查看总量', [['detail', '查看明细'], ['ip', '查看访客IP']]]] },
 { t: '资源采集', k: 'external', items: [['view', '打开采集'], ['add', '添加平台'], ['edit', '编辑资源与平台'], ['del', '删除资源与平台'], ['fetch', '采集与发布'], ['probe', '试采地址'], ['platform', '平台设置']] }, /* v667（老板裁定：自动采集/自动隐藏都跟保存按钮走）：删掉【自动采集开关】【自动隐藏】两项——
 这两个开关现在跟平台档案一起保存，走的就是【平台设置】（external.platform），
 独立权限项永远没有触发点，留着就是假开关。v664 删【导出采集】的原因同理。 */
 { t: '账号管理', k: 'account', items: [['view', '查看账号'], ['add', '新增账号'], ['edit', '编辑账号与权限'], ['pwd', '重置密码'], ['status', '停用与启用'], ['sub', '管理下级'], ['del', '删除账号']] },
 /* v673（老板：这 18 个子账号永远用不上，删掉别再给勾）：
    删【系统维护】6 项（操作日志/系统体检/性能实测/前端报错/清理缓存/清理无用文件）、
    【备份与恢复】4 项（导出备份/导入恢复/回收站点/清空测试数据）、
    【平台设置】8 项（查看设置/店铺信息/客服与二维码/公告设置/页面风格/店铺名与Logo/公告显示方式/设备绑定上限）。
    ⚠ **只删面板项，后端校验不动**：`sensitive.super`（那 7 处）与 `settings.write` 仍原样拦着，
    超级管理员照旧全通；子账号从此看不到这 18 个勾选框，面板 61 项 → **43 项**。 */
 /* v676（老板：权限全放开，授予时自己把关）：把系统维护 6 项 + 备份 4 项**恢复成可分配权限**。
    其中低风险 6 项已接后端（`system.logs/check/vitals/err`、`danger.backup/recycle`）；
    **高危 4 项**（清空测试数据 / 导入恢复 / 清理无用文件 / 清理缓存）恢复勾选框，但后端仍是超级管理员独占，
    等老板定【要不要加超级管理员密码锁】再接线——现在勾了不生效，注释已标明。 */
 /* v677（三维审计后删除三个【背后没有东西】的勾选框）：
    - `system.check` 系统体检：走 `/api/health` 公开只读接口，**没有权限点可挂**；
    - `danger.backup` 导出备份：全仓无任何校验点，且与【数据统计 → 导出统计数据】是**同一个接口**（`export.js` 一次导全部），重复；
    - `danger.restore` 导入恢复：**功能根本不存在**（后台无按钮、代码无接口），纯死项。
    其余保留：`system.logs` 已改判 `system.logs`（原挂 `users`）、`system.file`/`danger.clear` 改为按权限 + 超级管理员密码。 */
 { t: '系统维护', k: 'system', items: [['logs', '操作日志'], ['vitals', '性能实测'], ['err', '前端报错']] }, /* v677：删【清理缓存】【清理无用文件】——前端根本没有对应按钮（后端接口是自动/定时触发的，`global-cleanup` 那时是会自动跑的），没有可点的地方就不该有勾选框。后来 v680 连自动调用也删了、v684 又在清空数据弹窗里给了手动入口【清理无用文件】。系统体检同理已删（公开接口）。 */
 { t: '备份与恢复', k: 'danger', items: [['recycle', '回收站点'], ['clear', '清空数据']] },
 /* v675（补记：v676 已只留 ann/contact/mode 三项，下面是当时的过程记录，保留不改写）
    把这三项从【删掉的 18 项】里**恢复成可分配的独立权限**（面板 43 → **46 项**）：
    - `settings.ann`      → 能不能用【公告设置】板块（公告内容本身仍受 `annScope` + `ann.*` diff 约束）
    - `settings.mode`     → 改 `announcement_mode`（公告弹出频率）——**全局配置，无范围锁**
    - `settings.bindlimit` → 改 `resource_bind_limit`（**全局默认值**，新建类型时用）——无范围锁
    ⚠ 与 `product_variants.bind_limit`（每个类型自己的上限，改资源时改、走 `products.edit`/`products.bind`）是**两件事**，别混。
    ⚠ 店铺信息/Logo/客服码/页面风格**不在**这一组里——它们仍归 `settings.write`（超级管理员独占，子账号永远没有）。 */
 /* v676（老板：【权限都放开点给吧，我给不给它们权限一切都是我决定】）：
    平台设置组**只留 3 项**——v675 恢复的 `bindlimit` 以及 `edit`/`logo`/`style`/`view` 共 5 项，
    查证后**背后没有功能**（`shop_name`/`shop_logo` 后台没入口、写死在 shop.html 的 SHOP_CONFIG；
    `style` 不在 settings.js 的 ALLOWED_KEYS；`bind_limit` 早已挪到类型表单 R106），一律**永久删掉**。
    判据（写进规范的教训）：**面板项必须先在 ALLOWED_KEYS + 页面 DOM + 接口 三处都找到，才算真功能。** */
 { t: '平台设置', k: 'settings', items: [['ann', '公告设置'], ['contact', '客服与二维码'], ['mode', '公告显示方式']] }
 ];
 function usersForm(u) {
 var isEdit = !!(u && u.id);
 /* v650（老板 11-18【全部点灰色都是暂存】）：按【新建 / 编辑哪一个账号】分开暂存，互不串味 */
 var __ufKey = 'usFormMask' + (isEdit ? '-u' + u.id : '-new');
 var __ufSt = window.__maskStash ? window.__maskStash.take(__ufKey) : null;
 if (__ufSt) { window.__maskStash.reopen(__ufSt); return; }
 var perms = {};
 try { perms = (isEdit ? (typeof u.perms === 'string' ? JSON.parse(u.perms) : (u.perms || {})) : {}) || {}; } catch (e) { perms = {}; }
 var gval = function (grp, key) { try { return !!(perms[grp] || {})[key]; } catch (e) { return false; } };
 var catsScope = (perms.catsScope === 'all' || !isEdit) ? 'all' : (Array.isArray(perms.catsScope) ? perms.catsScope : 'all');
 var codeScope = perms.codeScope || 'own';
 var annScope = perms.annScope || 'all';
 var cats = (window.state && window.state.categories) || [];
 var me = window.__usMe || {};
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'usFormMask';
 mask.setAttribute('data-stash-node', '1'); /* v650b：点灰＝暂存 */

 var secHtml = PM_GROUPS.map(function (g) {
 /* v668（老板：权限要有【主权限 / 细分权限】的层次，并复用【数据范围】那棵树的样式）：
    PM_GROUPS 的 item 支持第三项 = 子权限数组（如 ['edit','编辑资源',[['price','修改价格'],…]]）。
    渲染规则：
      ・ 有子项的父权限 → 单独占一行，用 .pm-catrow（和数据范围的父行同一套），右侧挂 .pm-catcnt【N 个细分】；
      ・ 子项 → 挂在 .pm-catkids 里（缩进 22px + 2px 竖线，和分类树一模一样）；
      ・ 没子项的权限 → 仍走原来的 .pm-grid（4 列自适应网格），连续几个叶子合成一块，保持原顺序。
    ⚠ 不做联动：父项自己的勾选框保留（它仍是独立权限），勾子项不自动勾父项、勾父项也不自动勾子项
      ——我们刚把【必须配 edit】那层前提拆掉，做成联动会把逻辑又绕回去。
    ⚠ 子项与父项用**同一个** data-pa（组名），所以【全选/清空】和 __syncAllLabel 天然覆盖子项。 */
 var __onOf = function (key) {
 return isEdit ? gval(g.k, key) : (g.k === 'products' && key === 'view') || (g.k === 'cats' && key === 'view') || (g.k === 'ann' && key === 'view');
 };
 var __box = function (key, label, cls, parentKey) {
 /* v670：子项额外带 data-parent（父项的 key），供主从联动用——勾子项自动勾父项、取消父项清子项 */
 return '<label class="' + cls + '"><input type="checkbox" data-pa="' + g.k + '" data-pk="' + key + '"' + (parentKey ? ' data-parent="' + parentKey + '"' : '') + (__onOf(key) ? ' checked' : '') + '><span>' + label + '</span></label>';
 };
 var __blocks = [], __run = [];
 g.items.forEach(function (it) {
 var kids = (it.length > 2 && Array.isArray(it[2])) ? it[2] : null;
 if (!kids) { __run.push(__box(it[0], it[1], 'pm-chk')); return; }
 if (__run.length) { __blocks.push('<div class="pm-grid">' + __run.join('') + '</div>'); __run = []; }
 __blocks.push('<div class="pm-catnode">'
 + '<label class="pm-catrow"><input type="checkbox" data-pa="' + g.k + '" data-pk="' + it[0] + '"' + (__onOf(it[0]) ? ' checked' : '') + '><span>' + it[1] + '</span>'
 + '<i class="pm-catcnt">' + kids.length + ' 个细分</i></label>'
 + '<div class="pm-catkids"><div class="pm-grid">' + kids.map(function (k2) { return __box(k2[0], k2[1], 'pm-catrow is-kid', it[0]); }).join('') + '</div></div>'
 + '</div>');
 });
 if (__run.length) __blocks.push('<div class="pm-grid">' + __run.join('') + '</div>');
 return '<div class="pm-sec" data-sec="' + g.k + '"><div class="pm-sec-hd"><b>' + g.t + '</b>'
 /* v665（老板：这排蓝字不像系统按键）：样式改系统行内键（见 admin.css .pm-all），
 文案跟着状态走——组内没全选显示【全选】，全选了显示【清空】，由 __syncAllLabels 在
 渲染后 / 点按钮后 / 手动勾任何一格后统一更新。类名仍叫 .pm-all，没新建类。 */
 + '<button type="button" class="pm-all" data-all="' + g.k + '" aria-label="全选本组权限" aria-pressed="false">全选</button></div>'
 + __blocks.join('') + '</div>';
 }).join('');

 /* 其它：信息 + 管理下级账号（v600：文案跟顶栏按钮一致，叫【信息】） */
 secHtml += '<div class="pm-sec"><div class="pm-sec-hd"><b>其它</b></div><div class="pm-grid">'
 + '<label class="pm-chk"><input type="checkbox" data-pa="info" data-pk="view"' + (isEdit ? (gval('info', 'view') ? ' checked' : '') : ' checked') + '><span>信息</span></label>'
 + '<label class="pm-chk"><input type="checkbox" data-pa="users" data-pk="_"' + (isEdit && perms.users ? ' checked' : '') + '><span>管理下级账号</span></label>'
 + '</div></div>';

 /* v517（老板：一二级分类要有层次感）：原来是一排扁平的胶囊，只靠【└】区分父子。
 现在改成一棵树：一级一行（粗体），它的子分类缩进挂在下面，带竖线。 */
 var catHtml = (function () {
 if (!cats.length) return '<span class="pm-hint">暂无分类</span>';
 var isOn = function (c) { return Array.isArray(catsScope) ? catsScope.indexOf(Number(c.id)) !== -1 : false; };
 var tops = cats.filter(function (c) { return !Number(c.parent_id || 0); });
 var kidsOf = function (id) { return cats.filter(function (c) { return Number(c.parent_id || 0) === Number(id); }); };
 if (!tops.length) tops = cats.slice(); /* 全是子分类的极端情况兜底 */
 return '<div class="pm-cattree">' + tops.map(function (t) {
 var kids = kidsOf(t.id);
 return '<div class="pm-catnode">' +
 '<label class="pm-catrow' + (kids.length ? ' has-kids' : '') + '">' +
 '<input type="checkbox" data-cat="' + t.id + '"' + (isOn(t) ? ' checked' : '') + '>' +
 '<span class="pm-catname">' + esc(t.name || ('分类#' + t.id)) + '</span>' +
 (kids.length ? '<i class="pm-catcnt">' + kids.length + ' 个子分类</i>' : '') +
 '</label>' +
 (kids.length ? '<div class="pm-catkids">' + kids.map(function (k) {
 return '<label class="pm-catrow is-kid"><input type="checkbox" data-cat="' + k.id + '"' + (isOn(k) ? ' checked' : '') + '><span class="pm-catname">' + esc(k.name || ('分类#' + k.id)) + '</span></label>';
 }).join('') + '</div>' : '') +
 '</div>';
 }).join('') + '</div>';
 })();

 /* v537（老板）：去掉【快速套用】三键——按需自己勾就行，不要这排小抄 */
 var tplHtml = '';

 var scopeHtml = '<div class="pm-sec"><div class="pm-sec-hd"><b>数据范围（能碰哪些分类）</b></div>'
 + '<div class="pm-grid" style="grid-template-columns:1fr">'
 + '<label class="pm-chk"><input type="radio" name="ufScope" value="all"' + (catsScope === 'all' ? ' checked' : '') + '><span>全部分类（勾选此项后无需再选择下级）</span></label>'
 + '<label class="pm-chk"><input type="radio" name="ufScope" value="pick"' + (catsScope !== 'all' ? ' checked' : '') + '><span>只给下面勾选的分类（别的分类看不见也动不了）</span></label>'
 + '</div><div class="pm-chips" id="ufCatChips">' + catHtml + '</div></div>';

 var codeHtml = '<div class="pm-sec"><div class="pm-sec-hd"><b>资源码可见</b></div><div class="pm-grid" style="grid-template-columns:1fr">'
 + '<label class="pm-chk"><input type="radio" name="ufCode" value="own"' + (codeScope === 'own' ? ' checked' : '') + '><span>只看自己新增的</span></label>'
 + '<label class="pm-chk"><input type="radio" name="ufCode" value="scoped"' + (codeScope === 'scoped' ? ' checked' : '') + '><span>范围内资源的都能看</span></label>'
 + '<label class="pm-chk"><input type="radio" name="ufCode" value="all"' + (codeScope === 'all' ? ' checked' : '') + '><span>全部都能看</span></label>'
 + '</div></div>';

 /* 公告范围：只让改指定公告（相当于分类范围的公告版） */
 var annHtml = '<div class="pm-sec" id="ufAnnSec"><div class="pm-sec-hd"><b>公告范围（能改哪些公告）</b></div>'
 + '<div class="pm-grid" style="grid-template-columns:1fr">'
 + '<label class="pm-chk"><input type="radio" name="ufAnn" value="all"' + (annScope === 'all' ? ' checked' : '') + '><span>全部公告</span></label>'
 + '<label class="pm-chk"><input type="radio" name="ufAnn" value="pick"' + (annScope !== 'all' ? ' checked' : '') + '><span>只能改下面勾选的公告</span></label>'
 + '</div><div class="pm-chips" id="ufAnnChips" aria-busy="true" aria-hidden="true"><span class="skel" style="display:inline-block"><span class="sk-line" style="display:inline-block;width:96px;height:14px;margin:0;border-radius:999px"></span></span></div></div>';

 /* v8xx（老板：一切有上下级的列表都参考分类状态这里的全部样式效果，只要是上下级的都复用）：
    `#ufParent` 是层级模式（admin-edit.js makeSelectPicker 的 opts.tree）的**唯一**使用者，
    意图靠 select 上的 data-tree="1" 带进去（中间经 window.__wrapSelects → __upgradeSelects 转发，不传参数）。
    数据侧在这里做两件事，缺一不可：
    ① 每个 option 带上 data-parent（父账号 id，顶层写 0）——层级由渲染侧按它铺，不在这里算深度，
       这样「上级候选」与账号树的 walk(pid, depth) 用的是同一份 parentId，不会出现两套父子口径；
    ② **排除自身子树**：原来只挡了「自己这一条」，A 的候选里仍然能选到 A 的下级 ——
       铺成树之后这个环更容易被点出来（A→B→A），账号树 walk 会因为环断掉/重复。
       现在从 A 出发沿 parentId 逐层收（含 A 自己），整棵子树都不进候选。
    ⚠ 线上数据现状：9 个账号里只有 1 个是二级（234 挂在 123123 下），所以改完面板里
      只会看到 **1 项缩进**，这是正常的，不是没生效。 */
 var parentOpts = '<option value="0" data-parent="0">（我自己这一级）</option>';
 if (me.role === 'super') {
 var usAll = window.__usList || [];
 var __selfTree = {};
 if (isEdit) {
  __selfTree[Number(u.id)] = 1;
  var __grew = true, __guard = 0;
  while (__grew && __guard++ < 200) {
   __grew = false;
   usAll.forEach(function (y) {
    var yid = Number(y.id), ypid = Number(y.parentId || 0);
    if (__selfTree[yid]) return;
    if (__selfTree[ypid]) { __selfTree[yid] = 1; __grew = true; }
   });
  }
 }
 usAll.forEach(function (x) {
  var xid = Number(x.id);
  if (__selfTree[xid]) return; /* 自己 + 全部下级：都不能当自己的上级 */
  var xpid = Number(x.parentId || 0);
  /* 父账号不在候选里（被上面那步裁掉 / parentId 指向不存在的账号）→ 按顶层渲染，
     否则会出现「父级缺失」的孤儿缩进：明明是一级，却缩进 28px 挂在一个看不见的父亲下面。 */
  if (xpid && !usAll.some(function (z) { return Number(z.id) === xpid && !__selfTree[Number(z.id)]; })) xpid = 0;
  parentOpts += '<option value="' + xid + '" data-parent="' + xpid + '"' + (isEdit && Number(u.parentId) === xid ? ' selected' : '') + '>' + esc(x.username) + (x.note ? '（' + esc(x.note) + '）' : '') + '</option>';
 });
 }

 /* v517：这个弹窗里还有动态生成的 <select>（上级账号），建完必须补一次系统下拉包装，
 否则又出现一个【原生长条下拉】，跟别处不一致 */
 setTimeout(function () { try { if (window.__wrapSelects) window.__wrapSelects(mask); } catch (e) {} }, 30);
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="子账号编辑" style="max-width:var(--modal-w-lg)">' /* v537（老板：分类框只占弹窗三分之一、太小气）——账号弹窗 520→680 */
 + '<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>'
 + '<h2 class="modal-title" style="margin-bottom:10px">' + (isEdit ? '编辑账号：' + esc(u.username) : '新增账号') + '</h2>'
 + '<div class="form usf-body" id="usFormBody">' /* v537：账号表单里权限有二十多项 + 分类树，520px 太挤，容器上挂 modal-wide */
 + (isEdit ? '' : '<label class="pm-hint pm-hint-block">2 到 20 位，字母或数字</label><input class="input" id="ufUser" style="width:100%;margin-bottom:8px" maxlength="20">')
 + (isEdit ? '' : '<label class="pm-hint pm-hint-block">6 到 50 位</label><input class="input" id="ufPwd" type="password" style="width:100%;margin-bottom:8px" maxlength="50">')
 + '<label class="pm-hint pm-hint-block">备注用途</label><input class="input w-full-mb10" id="ufNote" maxlength="100" value="' + esc(isEdit ? (u.note || '') : '') + '">'
 + (me.role === 'super' ? '<label class="pm-hint pm-hint-block">上级账号</label><select class="input w-full-mb10" id="ufParent" data-tree="1">' + parentOpts + '</select>' : '')
 + tplHtml + secHtml + scopeHtml + annHtml + codeHtml
 + '</div>'
 + '<div class="modal-footer"><button type="button" class="modal-inner-btn" id="ufSave">' + (isEdit ? '确定' : '创建账号') + '</button><button type="button" class="modal-close" data-x="1">关闭</button></div></div>';

 document.body.appendChild(mask);
 requestAnimationFrame(function () {
 mask.classList.add('open');
 try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {}
 });
 mask.addEventListener('click', function (e) {
 /* v650：点遮罩空白＝暂存（节点留着，下次打开还在），点 × / 关闭＝丢弃 */
 if (e.target === mask || e.target.closest('[data-x]')) {
 var __drop = !!e.target.closest('[data-x]');
 if (window.__maskStash) window.__maskStash.closeOrStash(mask, __drop, '账号填写的内容', __ufKey);
 else { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
 }
 });
 /* v650：Esc 与点灰同口径＝暂存 */
 mask.addEventListener('keydown', function (e) {
 if (e.key !== 'Escape') return;
 e.preventDefault(); e.stopPropagation();
 if (window.__maskStash) window.__maskStash.closeOrStash(mask, false, '账号填写的内容', __ufKey);
 }, true);
 mask.querySelectorAll('[data-all]').forEach(function (b) {
 b.addEventListener('click', function () {
 var grp = this.getAttribute('data-all');
 var boxes = [].slice.call(mask.querySelectorAll('[data-pa="' + grp + '"]'));
 var allOn = boxes.every(function (c) { return c.checked; });
 boxes.forEach(function (c) { c.checked = !allOn; });
 __syncAllLabels(); /* v665：点完立刻换文案（全选↔清空） */
 });
 });

 /* v665（老板：按钮文案要跟状态走）：一个组的按钮只反映自己那组，10 组互不影响。
   三处触发同步：① 弹窗建好时（编辑账号可能是【本来就全选】）② 点整组按钮后 ③ 手动勾单个勾选框后。
   状态口径 = 【这一组是否全勾上】：没全勾 → 显示【全选】；全勾 → 显示【清空】。
   无障碍：没全勾时 aria-label=全选本组权限 / aria-pressed=false，全勾时反过来。 */
 function __syncAllLabel(grp) {
 var boxes = [].slice.call(mask.querySelectorAll('[data-pa="' + grp + '"]'));
 if (!boxes.length) return;
 var btn = mask.querySelector('[data-all="' + grp + '"]');
 if (!btn) return;
 var allOn = boxes.every(function (c) { return c.checked; });
 btn.textContent = allOn ? '清空' : '全选';
 btn.setAttribute('aria-label', allOn ? '清空本组权限' : '全选本组权限');
 btn.setAttribute('aria-pressed', allOn ? 'true' : 'false');
 }
 function __syncAllLabels() { PM_GROUPS.forEach(function (g) { __syncAllLabel(g.k); }); }
 __syncAllLabels();
 /* v670（老板：不要加文字提示，改成联动）：主从联动四条规则——
 ① 勾某个**子权限** → 自动勾上它的**父权限**（后端是"编辑+细分"两个都要，不联动就会【勾了改价格用不了】）；
 ② **取消父权限** → 连带取消它所有子权限（避免"子项还勾着、父项没勾"的废状态）；
 ③ **勾父权限** → 子项不动（可能只想给编辑权，不给改价权）；
 ④ 取消子权限 → 父项不动（父项可能还因别的子项需要）。
 改动 .checked 不会自动触发 change，所以对被联动的那一格手动 dispatch，避免漏掉别的监听（也保证按钮文案跟着更新）。 */
 mask.addEventListener('change', function (e) {
 var t = e.target;
 if (!t || !t.getAttribute) return;
 var grp = t.getAttribute('data-pa');
 if (!grp) return;
 var pk = t.getAttribute('data-pk');
 var pkey = t.getAttribute('data-parent');
 if (pkey) {
 if (t.checked) { /* ① 勾子项 → 勾父项 */
 var par = mask.querySelector('[data-pa="' + grp + '"][data-pk="' + pkey + '"]');
 if (par && !par.checked) { par.checked = true; try { par.dispatchEvent(new Event('change', { bubbles: true })); } catch (e1) {} }
 }
 } else if (!t.checked) { /* ② 取消父项 → 清子项 */
 var kidsOut = mask.querySelectorAll('[data-pa="' + grp + '"][data-parent="' + pk + '"]');
 Array.prototype.forEach.call(kidsOut, function (c) {
 if (c.checked) { c.checked = false; try { c.dispatchEvent(new Event('change', { bubbles: true })); } catch (e2) {} }
 });
 }
 __syncAllLabels();
 });

 /* v736（老板 13 条 第 2 条：【公告范围】逻辑互斥但 UI 没互斥）：
   原来两个 radio（全部公告 / 只能改下面勾选的公告）只负责【存的时候按哪个口径】，
   下面那排 .pm-chip 勾选框始终可点 —— 选了【全部公告】还能继续勾具体公告，
   两个控件说的是相反的事，用户看不出到底哪个算数（存的时候按 radio 走，勾了等于白勾）。
   现在做成真二选一：选【全部】→ 整块 chips 置灰（复用 admin.css 里早就写好、一直没用的
   `.pm-chip.is-off{opacity:.4}`）+ 每个勾选框 disabled + 容器 aria-disabled；
   选【只能改】→ 全部恢复可点。
   ⚠ 只禁【能不能改】，**不清空已勾的值**：用户从 pick 切到 all 再切回 pick，之前勾的还在。
   分类范围（ufScope / #ufCatChips）是同一个组件、同一个毛病，一并收口——一处逻辑两处受益。 */
 function __scopeLock(radioName, chipsId) {
 var chips = mask.querySelector('#' + chipsId);
 if (!chips) return;
 var r = mask.querySelector('input[name="' + radioName + '"]:checked');
 var isAll = !r || r.value === 'all';
 chips.classList.toggle('is-off', isAll); /* 置灰＝这一刻的勾选框不生效 */
 /* ⚠ 置灰要靠**每个勾选框自己**带 is-off：admin.css 里写的是 `.pm-chip.is-off{opacity:.4}`（v808 由 .55 并到全站唯一档），
    挂在容器上不会让里面的胶囊变淡（第一版就这么写错了，截图对比几乎看不出差别）。
    分类范围那边是 `.pm-catrow` 那一套行，同样逐行挂。 */
 Array.prototype.forEach.call(chips.querySelectorAll('.pm-chip, .pm-catrow'), function (lab) {
 lab.classList.toggle('is-off', isAll);
 });
 chips.setAttribute('aria-disabled', isAll ? 'true' : 'false');
 if (isAll) chips.setAttribute('title', '当前已选择【全部】，下方勾选框不再生效');
 else chips.removeAttribute('title');
 Array.prototype.forEach.call(chips.querySelectorAll('input[type="checkbox"]'), function (c) {
 c.disabled = isAll;
 });
 }
 mask.addEventListener('change', function (e) {
 var t = e.target;
 if (!t || !t.name) return;
 if (t.name === 'ufAnn') __scopeLock('ufAnn', 'ufAnnChips');
 else if (t.name === 'ufScope') __scopeLock('ufScope', 'ufCatChips');
 });
 __scopeLock('ufAnn', 'ufAnnChips');
 __scopeLock('ufScope', 'ufCatChips');

 /* 公告列表（scope 用） */
 fetch('/api/admin/settings', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
 var st = (x && x.settings) || {};
 var arr = [];
 try { arr = JSON.parse(st.announcements || '[]') || []; } catch (e) { arr = []; }
 /* v608（老板 11-12 第 7 条）：系统默认公告优先级最高，永远排最前；
 其余按原有顺序不动（稳定排序），别因为一个排序把人工排好的顺序打乱。 */
 arr = arr.map(function (a2, i2) { return { a: a2, i: i2 }; }).sort(function (x, y) {
 var dx = (Number(x.a.id) === 0 || x.a.isDefault || String(x.a.title || '').trim() === '公告') ? 0 : 1;
 var dy = (Number(y.a.id) === 0 || y.a.isDefault || String(y.a.title || '').trim() === '公告') ? 0 : 1;
 return dx - dy || x.i - y.i;
 }).map(function (o) { return o.a; });
 var box = mask.querySelector('#ufAnnChips'); if (!box) return;
 if (!arr.length) { box.innerHTML = '<span class="pm-hint">暂无公告</span>'; return; }
 box.innerHTML = arr.map(function (a, i) {
 var id = String(a.id || ('a' + i));
 var on = annScope !== 'all' && Array.isArray(annScope) && annScope.indexOf(id) !== -1;
 return '<label class="pm-chip"><input type="checkbox" data-ann="' + esc(id) + '"' + (on ? ' checked' : '') + '><span>' + esc(String(a.title || '未命名公告').slice(0, 14)) + '</span></label>';
 }).join('');
 __scopeLock('ufAnn', 'ufAnnChips'); /* v736：公告是异步填进来的，填完必须补一次锁定——否则【全部公告】态下这排勾选框又能点了 */
 }).catch(function () {
 var box = mask.querySelector('#ufAnnChips'); if (box) box.innerHTML = '<span class="pm-hint">公告读取失败</span>';
 });

 mask.querySelector('#ufSave').addEventListener('click', function () {
 var pv = {};
 /* v736（老板 13 条 第 2 条）：【只能改】至少要勾选 X】却一个都没勾 → **不许保存**。
 以前这种组合能直接存下去，结果是【annScope: []】——这个账号一条公告都改不了，
 界面上却看不出哪里没配好（老板原话【逻辑互斥但 UI 没互斥】的另一半：值本身也得拦）。
 判据只在 pick 分支生效；选【全部】时下面的勾选框是 disabled 的，不参与校验。
 报错必须落到弹窗里看得见的位置：先把那块区域滚进视野，再用全站统一 toast 说明【缺什么】。 */
 var __pickEmpty = function (radioName, chipsId, what) {
 var r = mask.querySelector('input[name="' + radioName + '"]:checked');
 if (!r || r.value === 'all') return false;
 var chips = mask.querySelector('#' + chipsId);
 if (!chips) return false;
 var n = 0;
 Array.prototype.forEach.call(chips.querySelectorAll('input[type="checkbox"]'), function (c) { if (c.checked) n++; });
 if (n) return false;
 var sec = chips.closest ? chips.closest('.pm-sec') : null;
 try { if (sec) sec.scrollIntoView({ block: 'center' }); } catch (eSC) {}
 if (window.showToast) window.showToast('请至少勾一个' + what, 'error');
 return true;
 };
 if (__pickEmpty('ufAnn', 'ufAnnChips', '公告')) return;
 if (__pickEmpty('ufScope', 'ufCatChips', '分类')) return;
 mask.querySelectorAll('[data-pa]').forEach(function (c) {
 var g = c.getAttribute('data-pa'), k = c.getAttribute('data-pk');
 if (!c.checked) return;
 if (g === 'users') { pv.users = 1; return; }
 pv[g] = pv[g] || {}; pv[g][k] = 1;
 });
 var scopeMode = (mask.querySelector('input[name="ufScope"]:checked') || {}).value || 'all';
 var catIds = [];
 mask.querySelectorAll('[data-cat]').forEach(function (c) { if (c.checked) catIds.push(Number(c.getAttribute('data-cat'))); });
 pv.catsScope = scopeMode === 'all' ? 'all' : catIds;
 var annMode = (mask.querySelector('input[name="ufAnn"]:checked') || {}).value || 'all';
 var annIds = [];
 mask.querySelectorAll('[data-ann]').forEach(function (c) { if (c.checked) annIds.push(c.getAttribute('data-ann')); });
 pv.annScope = annMode === 'all' ? 'all' : annIds;
 pv.codeScope = (mask.querySelector('input[name="ufCode"]:checked') || {}).value || 'own';
 var note = (mask.querySelector('#ufNote') || {}).value || '';
 var btn = this;
 btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '保存中'); else btn.textContent = '保存中'; /* v651：统一忙碌套 */
 var restore = function () { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = isEdit ? '确定' : '创建账号'; };
 if (isEdit) {
 usersCall('PUT', { id: u.id, op: 'update', perms: pv, note: note }, function () {
 if (window.showToast) window.showToast(window.T('saved'), 'success');
 if (window.__maskStash) { try { delete window.__maskStash._box[__ufKey]; } catch (e) {} } /* v650：保存成功＝这条暂存作废 */
 mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); renderUsersList();
 }, restore);
 } else {
 var un = (mask.querySelector('#ufUser') || {}).value || '';
 var pw = (mask.querySelector('#ufPwd') || {}).value || '';
 var psel = mask.querySelector('#ufParent');
 usersCall('POST', { username: un, password: pw, note: note, perms: pv, parentId: psel ? Number(psel.value) || 0 : 0 }, function () {
 if (window.showToast) window.showToast('账号已创建', 'success');
 if (window.__maskStash) { try { delete window.__maskStash._box[__ufKey]; } catch (e) {} } /* v650：保存成功＝这条暂存作废 */
 mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); renderUsersList();
 }, restore);
 }
 });
 }

 /* ===== v439 #116 子账号管理入口（平台设置页注入组内） ===== */
 /* ===== v439 #68 回收站点：软删的资源/分类/公告在此保留 60 天，可恢复/彻底删除 =====
 复用：modal 骨架、btn-blue 按钮族、showConfirm 二次确认、showToast；到期清理复用 60 天口径 */
 function fmtDelTime(t) {
 var s = String(t || '').replace('T', ' ').replace('Z', '');
 return s.length > 16 ? s.slice(0, 16) : (s || '—');
 }
 function recycleCall(op, kind, id, done) {
 fetch('/api/admin/recycle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ op: op, kind: kind, id: id }) })
 .then(function (r) { return r.json(); })
 .then(function (x) {
 if (x && x.ok) {
 if (kind === 'product' && op === 'restore' && window.__reloadAdminProducts) { try { window.__reloadAdminProducts(); } catch (e0) {} }
 if (window.showToast) window.showToast(op === 'restore' ? '已恢复' : '已删除', 'success'); /* v512：文案统一两字 */
 if (done) done();
 } else if (window.showToast) window.showToast((x && x.msg) || '操作失败', 'error');
 })
 .catch(function () { if (window.showToast) window.showToast(window.T('netFail'), 'error'); });
 }
 function openRecycle() {
 var old = document.getElementById('recycleMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'recycleMask';
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="回收站点">' +
 (window.__frag ? window.__frag.modalHead('回收站点') : '<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button><h2 class="modal-title">回收站点</h2>') +
 '<div class="rc-tools"><label class="rc-all"><input type="checkbox" id="rcAll" aria-label="全选"> 全选</label><input class="input" id="rcQ" type="search" autocomplete="off" placeholder="搜索资源、分类或公告的名称"></div>' +
 /* v538（老板：回收站点要能批量恢复、批量删除）——复用全站批量条组件，不新造样式 */
 '<div class="batch-bar" id="rcBar"><span class="batch-count-label">已选 <b id="rcCount">0</b> 项</span>' +
 '<div class="batch-group"><button type="button" class="batch-btn" id="rcRestoreAll">恢复选中</button>' +
 '<button type="button" class="batch-btn danger" id="rcPurgeAll">彻底删除</button>' +
 '<button type="button" class="batch-btn" id="rcClearSel">取消选中</button></div></div>' +
 '<div class="form" id="rcBody">' +
 '<p class="imp-lead">保留 60 天，到期清除</p>' +
 '<div style="padding:10px 0">' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '</div></div></div>' /* v443 条13：加载统一为全站骨架 */;
 document.body.appendChild(mask);
 requestAnimationFrame(function () {
 mask.classList.add('open');
 try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {} /* v439 #84 */
 });
 if (window.lockBodyScroll) window.lockBodyScroll(true);
 mask.addEventListener('click', function (e) {
 if (e.target === mask || e.target.closest('[data-x]')) { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
 });
 /* v540：回收站点改成【数据驱动】——搜索和翻页都作用在同一份数据上，
 不再靠隐藏行（隐藏行会让"共几条"和翻页对不上） */
 var RC = { items: [], q: '', onlyExpiring: false, page: 1, render: null, ready: false };
 var _rcQ = mask.querySelector('#rcQ');
 if (_rcQ) _rcQ.addEventListener('input', function () {
 RC.q = String(this.value || '').trim();
 RC.page = 1;
 if (RC.render) RC.render();
 });
 fetch('/api/admin/recycle', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
 var body = mask.querySelector('#rcBody'); if (!body) return;
 if (!x || !x.ok) { body.innerHTML = '<div class="imp-err">服务器忙，稍后再试</div>'; return; }
 /* ===== v540 回收站点：一页 20 条 + 7 天内到期提醒 ===== */
 var _kindName = { product: '资源', category: '分类', ann: '公告', account: '账号' };
 /* 还剩几天彻底删除（保留 60 天，deleted_at 存的是 UTC） */
 var _daysLeft = function (t) {
 var d = new Date(String(t || '').replace('T', ' ').replace('Z', '').replace(' ', 'T') + 'Z');
 if (isNaN(d.getTime())) return 99;
 return Math.max(0, Math.ceil(60 - (Date.now() - d.getTime()) / 86400000));
 };
 RC.items = [];
 (x.products || []).forEach(function (p) { RC.items.push({ kind: 'product', id: p.id, name: p.title || ('资源#' + p.id), t: p.deleted_at, fav: Number(p.favorites) || 0 }); }); /* v735 条8 B3：带上收藏数（v736 条1 起文案统一叫【收藏】，历史口径【累计收藏】已被取代），恢复前能判断哪条值得恢复 */
 (x.categories || []).forEach(function (c) { RC.items.push({ kind: 'category', id: c.id, name: c.name || ('分类#' + c.id), t: c.deleted_at }); });
 (x.announcements || []).forEach(function (a) { RC.items.push({ kind: 'ann', id: a.id, name: a.title || '公告', t: a.deleted_at }); });
 /* v680：账号也进回收站点（后端只对超级管理员返回这一段，子账号拿到的是空数组） */
 /* v687（老板 11-21 04:10）：顺手记下【这个账号名下还有几个资源】（后端 accounts 带 product_count），
    【彻底删除账号】的确认框要靠它说清【这 N 个资源会转到超级管理员名下】。 */
 (x.accounts || []).forEach(function (u) { RC.items.push({ kind: 'account', id: u.id, name: u.username || ('账号#' + u.id), t: u.deleted_at, n: Number(u.product_count) || 0 }); });
 /* v684c（QA 实测）：分页是按 RC.items 的顺序切的，光把【分区渲染顺序】改到最前没用——
   账号仍然被排到第 4 页，老板删完账号开回收站点第一页什么都看不到，会判"功能没做"。
   所以条目层也要把账号排到最前（sort 稳定，组内相对顺序不变）。 */
 RC.items.sort(function (a, b) { return (a.kind === 'account' ? 0 : 1) - (b.kind === 'account' ? 0 : 1); });
 RC.ready = true;

 var _rowHtml = function (it) {
 var left = _daysLeft(it.t);
 return '<div class="rc-row">' +
 '<input type="checkbox" class="rc-ck" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '" aria-label="选中" style="width:16px;height:16px;flex:0 0 16px;margin:0;accent-color:var(--blue1);cursor:pointer">' +
 '<span class="rc-name">' + esc(it.name) + '<span class="rc-meta">' + fmtDelTime(it.t) + ' 删除' +
 (left <= 7 ? '<i class="rc-warn">还剩 ' + left + ' 天</i>' : '') +
 (it.kind === 'product' ? '<i class="rc-fav">收藏 ' + (it.fav || 0) + '</i>' : '') +
 /* v735 条8 B3：回收站点每行显示收藏数（v736 条1 起文案统一叫【收藏】，历史口径【累计收藏】已被取代） */ '</span></span>' +
 '<button type="button" class="row-btn" data-rc="restore" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '">恢复</button>' +
 '<button type="button" class="row-btn danger" data-rc="purge" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '">删除</button></div>';
 };

 RC.render = function () {
 var bodyEl = mask.querySelector('#rcBody'); if (!bodyEl) return;
 var lead = '<p class="imp-lead">保留 60 天，到期清除</p>';
 if (!RC.items.length) {
 bodyEl.innerHTML = lead + (window.__adminEmpty ? window.__adminEmpty('该站点暂无内容') : '该站点暂无内容');
 return;
 }
 var q = RC.q.toLowerCase();
 var soonN = RC.items.filter(function (it) { return _daysLeft(it.t) <= 7; }).length;
 var list = RC.items.filter(function (it) {
 if (RC.onlyExpiring && _daysLeft(it.t) > 7) return false;
 return !q || String(it.name).toLowerCase().indexOf(q) >= 0;
 });
 var notice = soonN
 ? '<div class="rc-soon"><span>有 <b>' + soonN + '</b> 项将于 7 天内被彻底删除，到期后无法找回</span>' +
 '<button type="button" class="row-btn" id="rcSoonBtn">' + (RC.onlyExpiring ? '看全部' : '只看这些') + '</button></div>'
 : '';
 if (!list.length) {
 bodyEl.innerHTML = lead + notice + (window.__adminEmpty
 ? window.__adminEmpty('未找到相关内容') /* v736：回收站点是【按条件筛】（含只看即将到期 + 关键词），统一说【筛选条件】，不再分两种文案 */
 : '<div class="extc-loading">未找到相关内容</div>');
 var _sb0 = bodyEl.querySelector('#rcSoonBtn');
 if (_sb0) _sb0.addEventListener('click', function () { RC.onlyExpiring = !RC.onlyExpiring; RC.page = 1; RC.render(); });
 return;
 }
 var st = window.__slicePage(list, RC.page, window.LIST_PAGE_SIZE || 20);
 RC.page = st.page;
 var secHtml = '';
 /* v680：这里漏了 'account' —— 账号已经进了 RC.items、也占了分页计数，却永远渲染不出行（QA 实测：接口有账号、界面看不到）。 */
 /* v684b（QA 建议）：账号分区放最前——删号是杀伤面最大的操作，别让它埋在 55 条资源后面找不着 */
 ['account', 'product', 'category', 'ann'].forEach(function (k) {
 var rows = st.items.filter(function (it) { return it.kind === k; });
 if (!rows.length) return;
 var totalK = list.filter(function (it) { return it.kind === k; }).length;
 secHtml += '<div class="rc-sec"><b class="rc-sec-h">' + _kindName[k] + ' ' + totalK + '</b>' + rows.map(_rowHtml).join('') + '</div>';
 });
 bodyEl.innerHTML = lead + notice + secHtml + window.pagerBox('rcPager');
 var _sb = bodyEl.querySelector('#rcSoonBtn');
 if (_sb) _sb.addEventListener('click', function () { RC.onlyExpiring = !RC.onlyExpiring; RC.page = 1; RC.render(); });
 var pgEl = bodyEl.querySelector('#rcPager');
 if (pgEl && window.buildUniPager) {
 window.buildUniPager(pgEl, {
 page: st.page, totalPages: st.totalPages, total: st.total, unit: '项',
 onPage: function (p5) { RC.page = p5; RC.render(); }
 });
 }
 /* 首次渲染时 _syncSel 还没赋值（它定义在后面），只做有则调用 */
 if (typeof _syncSel === 'function') _syncSel();
 };
 RC.render();

 /* v538：批量勾选 —— 计数、批量条显隐、全选联动（v540：列表重绘后由 RC.render 末尾再调一次） */
 var _bar = mask.querySelector('#rcBar');
 var _cnt = mask.querySelector('#rcCount');
 var _allBox = mask.querySelector('#rcAll');
 var _syncSel = function () {
 var cks = body.querySelectorAll('.rc-ck');
 var on = 0;
 cks.forEach(function (c) { if (c.checked) on++; });
 if (_cnt) _cnt.textContent = on;
 if (_bar) { _bar.classList.toggle('show', on > 0); _bar.style.maxHeight = on > 0 ? '80px' : '0px'; }
 if (_allBox) _allBox.checked = on > 0 && on === cks.length;
 };
 body.addEventListener('change', function (e) {
 if (e.target && e.target.classList && e.target.classList.contains('rc-ck')) _syncSel();
 });
 if (_allBox) _allBox.addEventListener('change', function () {
 var on = this.checked;
 body.querySelectorAll('.rc-ck').forEach(function (c) { c.checked = on; });
 _syncSel();
 });
 _syncSel();
 var _clearSel = function () { body.querySelectorAll('.rc-ck').forEach(function (c) { c.checked = false; }); _syncSel(); };
 var _cs = mask.querySelector('#rcClearSel'); if (_cs) _cs.addEventListener('click', _clearSel);
 var _picked = function () { return Array.prototype.slice.call(body.querySelectorAll('.rc-ck')).filter(function (c) { return c.checked; }); };
 /* 批量跑：一条条来，失败也继续，最后给一句总数 */
 var _runBatch = function (op, label) {
 var list = _picked();
 if (!list.length) return;
 if (op === 'purge' && window.showConfirm) {
 /* v687（主控 04:25 批准，不是可选项）：批量里可能混着账号，它们名下的资源会被**转到超级管理员名下**（不是一起删）。
    原来所有批量彻底删除都只说【永久删除后将无法恢复】，老板根本不知道资源去哪了。
    数量直接取选中项里 `kind === 'account'` 的条目上累加（账号条目已带 `n` = product_count），不再打接口。
    accN === 0 时保持原文案不动。 */
 var _accN = 0, _pN = 0;
 list.forEach(function (c) {
 if (c.getAttribute('data-kind') !== 'account') return;
 _accN++;
 var _aid = String(c.getAttribute('data-id'));
 for (var _k = 0; _k < RC.items.length; _k++) {
 if (RC.items[_k].kind === 'account' && String(RC.items[_k].id) === _aid) { _pN += (Number(RC.items[_k].n) || 0); break; }
 }
 });
 /* 纯文本，不许塞 HTML —— showConfirm 写的是 textContent，塞标签会原样显示（见规范 2.9.6） */
 var _pmsg = '永久删除后将无法恢复';
 if (_accN > 0) _pmsg += '。含 ' + _accN + ' 个账号，其名下共 ' + _pN + ' 个资源会转到超级管理员名下，资源本身不受影响。';
 window.showConfirm('彻底删除', _pmsg, function (closeConfirm) {
 closeConfirm(); _doBatch(op, list, label);
 });
 } else _doBatch(op, list, label);
 };
 var _doBatch = function (op, list, label) {
 var okN = 0, failN = 0;
 var step = function (i) {
 if (i >= list.length) {
 if (window.showToast) window.showToast(label + '：成功 ' + okN + ' 项' + (failN ? '，失败 ' + failN + ' 项' : ''), failN ? 'error' : 'success');
 openRecycle();
 return;
 }
 var c = list[i];
 fetch('/api/admin/recycle', {
 method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
 body: JSON.stringify({ op: op, kind: c.getAttribute('data-kind'), id: c.getAttribute('data-id') })
 }).then(function (r) { return r.json(); }).then(function (x) {
 if (x && x.ok) okN++; else failN++;
 }).catch(function () { failN++; }).then(function () { step(i + 1); });
 };
 step(0);
 };
 _syncSel();
 var _ra = mask.querySelector('#rcRestoreAll'); if (_ra) _ra.addEventListener('click', function () { _runBatch('restore', '恢复'); });
 var _pa = mask.querySelector('#rcPurgeAll'); if (_pa) _pa.addEventListener('click', function () { _runBatch('purge', '彻底删除'); });

 body.addEventListener('click', function (e) {
 var b = e.target.closest && e.target.closest('[data-rc]'); if (!b) return;
 var op = b.getAttribute('data-rc'), kind = b.getAttribute('data-kind'), id = b.getAttribute('data-id');
 if (op === 'purge' && window.showConfirm) {
 /* v687（老板 11-21 04:10）：彻底删除账号会把它名下的资源**转到超级管理员名下**（不是一起删掉），
    这件事必须在确认框里说清楚，否则用户会以为资源跟着账号一起没了。
    有资源才说这句；没有资源仍用原来那句【删除后无法恢复，是否继续】。
    注：`showConfirm` 是把 msg 写进 `textContent`（admin-shell.js），传 HTML 会原样显示标签，
    所以这里用纯文本而不是老板原话里的 `<b>`。 */
 var _acc = null;
 if (kind === 'account') {
 for (var _i = 0; _i < RC.items.length; _i++) {
 if (RC.items[_i].kind === 'account' && String(RC.items[_i].id) === String(id)) { _acc = RC.items[_i]; break; }
 }
 }
 var _n = _acc ? (Number(_acc.n) || 0) : 0;
 if (_n > 0) {
 window.showConfirm('删除账号', '该账号名下还有 ' + _n + ' 个资源，彻底删除后这些资源会转到超级管理员名下，资源本身不受影响（数量/状态/分类都不变）。', function (closeConfirm) { closeConfirm(); recycleCall(op, kind, id, function () { openRecycle(); }); });
 } else {
 window.showConfirm('删除', '删除后无法恢复，是否继续', function (closeConfirm) { closeConfirm(); recycleCall(op, kind, id, function () { openRecycle(); }); });
 }
 } else recycleCall(op, kind, id, function () { openRecycle(); });
 });
 }).catch(function () { var body = mask.querySelector('#rcBody'); if (body) body.innerHTML = '<div class="imp-err">服务器忙，稍后再试</div>'; });
 }

 /* ================= v534 自动采集 =================
 老板 r14：【定时不用做这些设置啊，就想我们系统自带清除一些数据那个机制一样啊】
 所以界面上不再出现 CRON_KEY / GitHub / 定时器这些词——机制与 track.js 的 60 天清理完全相同：
 每天第一次有人访问，后台顺手把活干完。这个弹窗只负责解释 + 给你看今天的进度 + 手动催一次。 */
/* v680 实测：当前无任何调用点、未挂 window，属死路径；恢复入口时必须同时验 #cronRunNow 的忙碌态 */
 function openCronHelp() {
 var old = document.getElementById('cronHelpMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'cronHelpMask';
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="自动采集">' +
 '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
 '<div class="modal-title">自动采集</div>' +
 '<p class="imp-lead">已录入的平台每天自动采集</p>' +
 '<div class="cron-step"><b>1</b><span>每天首次访问时，自动采集已开启的平台</span></div>' +
 '<div class="cron-step"><b>2</b><span>单次最多 15 秒，没采完下次接着采</span></div>' +
 '<div class="cron-step"><b>3</b><span>同一平台每天只采一次，重名自动跳过</span></div>' +
 '<div class="cron-step"><b>4</b><span>只取列表信息，详情图在查看时补抓</span></div>' +
 '<div class="cron-status" id="cronStatus" aria-busy="true"><div class="skel" aria-hidden="true"><div class="sk-line" style="height:13px;width:62%;margin:9px 0"></div><div class="sk-line" style="height:13px;width:45%;margin:9px 0"></div></div></div>' +
 '<div class="modal-footer"><button type="button" class="btn-blue btn-inline-pd" id="cronRunNow">现在采一次</button>' +
 '<button type="button" class="modal-close" data-x="1">关闭</button></div>' +
 '</div>';
 document.body.appendChild(mask);
 requestAnimationFrame(function () { mask.classList.add('open'); });
 if (window.syncBodyLock) window.syncBodyLock();
 var close = function () { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180); };
 mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });

 var host = mask.querySelector('#cronStatus');
 var paint = function (st) {
 if (!host) return;
 if (!st) { host.innerHTML = '<span class="cs-bad">状态读取失败，关掉重开试试</span>'; return; }
 var line = [];
 line.push('<div class="cs-row"><span>会自动采的平台</span><b>' + (st.total || st.autoOn || 0) + ' 个</b></div>');
 line.push('<div class="cs-row"><span>今天</span><b class="' + (st.todayDone ? 'cs-ok' : '') + '">' +
 (st.todayDone ? '已自动采完' : '还没采（下次有人访问就会跑）') + '</b></div>');
 if (st.progress && st.progress.total) {
 line.push('<div class="cs-row"><span>今天进度</span><b>' + (st.progress.idx || 0) + ' / ' + st.progress.total + '</b></div>');
 }
 if (st.last && st.last.at) {
 var extra = '新增 ' + (st.last.added || 0) + ' 个资源';
 if (st.last.fails && st.last.fails.length) extra += '，' + st.last.fails.length + ' 个没抓到（' + st.last.fails.join('、') + '）';
 line.push('<div class="cs-row"><span>上次自动</span><b>' + st.last.at + '，' + extra + '</b></div>');
 } else if (st.lastAutoAt) {
 /* v534：库里是 UTC，这里换算成北京时间再显示 */
 var dT = new Date(String(st.lastAutoAt).replace(' ', 'T') + 'Z');
 var txt = isNaN(dT.getTime()) ? String(st.lastAutoAt).slice(5, 16)
 : new Date(dT.getTime() + 8 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ');
 line.push('<div class="cs-row"><span>上次自动</span><b>' + txt + '</b></div>');
 }
 host.innerHTML = line.join('');
 };

 var load = function () {
 fetch('/api/cron/collect?op=status', { credentials: 'same-origin' })
 .then(function (r) { return r.json(); })
 .then(function (r) { paint(r && r.ok ? r.status : null); })
 .catch(function () { paint(null); });
 };
 load();

 var btn = mask.querySelector('#cronRunNow');
 btn.addEventListener('click', function () {
 btn.disabled = true; if (window.__btnBusy) window.__btnBusy(btn, '正在采'); else btn.textContent = '正在采'; /* v651：忙碌态守门抓出来的漏网（文案是【正在采】不带【中】，grep 漏了） */
 if (host) host.innerHTML = '<span class="cs-bad">正在采，平台多的要十几秒</span>';
 fetch('/api/cron/collect', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
 .then(function (r) { return r.json(); })
 .then(function (r) {
 /* v651：复原走 __btnIdle（摘 is-busy/aria-busy、解 disabled），再按业务改文案——
    成功后的文案是【再采一次】，与原文案【现在采一次】不同，所以要显式改一次（只改文字那一份，不碰图标）。 */
 btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn);
 var _lab1 = btn.querySelector('.btn-lab'); if (_lab1) _lab1.textContent = '再采一次'; else btn.textContent = '再采一次';
 if (window.showToast) window.showToast(r && r.ok ? ('采完了，新增 ' + ((r && r.added) || 0) + ' 个资源') : ((r && r.msg) || '采集失败'), r && r.ok ? 'success' : 'error');
 load();
 })
 .catch(function () { btn.disabled = false; if (window.__btnIdle) window.__btnIdle(btn); else btn.textContent = '现在采一次'; if (window.showToast) window.showToast('网络没连上，没采成', 'error'); load(); });
 });
 }

 /* ================= v530 操作日志（复用已有 audit_log 表，不新建数据） =================
 老板要【谁在什么时候改了设置/删了资源，保留 60 天，多人共用时必需】。
 数据本来就在写（_utils.js 的 audit()，20 多个业务动作），这次只做两件事：
 ① 把操作者从写死的 admin 改成真实账号 ② 加这个查询界面。 */
 /* ================= v571 前端报错（访客真实遇到的错，自动收上来） =================
 为什么有这块：以前只有【我跑测试时】能看见报错。访客用什么浏览器、点了哪里、报了什么，
 全靠老板转述。现在前端出错会自动 POST /api/error 存库，这里按时间范围 / 出错页面看。
 风格完全复用操作日志那套（时间范围 + 搜索 + 列表 + 分页），不新造一套。 */
 /* ==================== v585：性能实测（真实访客 RUM） ====================
 数据来自访客浏览器自己上报的 Core Web Vitals，按 p75 看。
 为什么不用平均值：平均值会被"网速快的那批人"拉低，看不出真实体感；
 p75 的意思是"75% 的访客比这个数更好"，这才是 Google 判定的口径。 */
 function openVitals() {
 var old = document.getElementById('vitalsMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'vitalsMask';
 mask.innerHTML = '<div class="modal-box modal-wide" role="dialog" aria-modal="true" aria-label="性能实测">' +
 '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
 '<div class="modal-title">性能实测（真实访客）</div>' +
 '<p class="imp-lead">取访客真实数据，数值越小越好<br>' +
 '有人访问过才会有数据</p>' +
 '<div class="logs-range" id="vitalsRange">' +
 '<span class="logs-range-t">时间范围</span>' +
 '<button type="button" class="logs-rbtn on" data-days="1">1 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="7">7 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="30">30 天</button>' +
 '</div>' +
 '<div class="logs-body" id="vitalsBody">' + __phSkel(6) + '</div>' + /* v608：性能实测底部不要关闭键 */
 '</div>';
 document.body.appendChild(mask);
 requestAnimationFrame(function () { mask.classList.add('open'); });
 if (window.syncBodyLock) window.syncBodyLock();

 var close = function () {
 mask.classList.remove('open');
 setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
 };
 mask.addEventListener('click', function (e) {
 if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close();
 });
 document.addEventListener('keydown', function esc(e) {
 if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
 });

 var body = mask.querySelector('#vitalsBody');
 var _color = function (k) {
 return k === 'good' ? 'var(--ok-ink,#2e7d32)' : k === 'mid' ? 'var(--warn-ink,#b26a00)' : k === 'bad' ? 'var(--bad-ink,#c62828)' : 'var(--text-light,#666)';
 };
 var _word = function (k) { return k === 'good' ? '良好' : k === 'mid' ? '待改进' : k === 'bad' ? '较差' : ''; };
 function card(label, val, unit, k, rate) {
 var v = (val == null || val === 0) ? '—' : val;
 return '<div style="flex:1 1 132px;background:var(--bg-light,#f5f7fa);border-radius:10px;padding:10px 12px;min-width:0">' +
 '<div style="font-size:12px;color:var(--text-light,#666);margin-bottom:2px">' + label + '</div>' +
 /* v680：24 不在 9.2 五档（且内联样式 grep CSS 查不到），数字卡按统计数字档走 28。
    注意：这行注释必须留在字符串**外面**——写进单引号里会被当 HTML 文本渲染出来。 */
 '<div style="font-size:28px;font-weight:700;line-height:1.2">' + v + '<span style="font-size:12px;font-weight:400">' + (v === '—' ? '' : unit) + '</span></div>' +
 '<div style="font-size:12px;margin-top:2px"><span style="color:' + _color(k) + '">' + (_word(k) || '无数据') + '</span>' +
 (rate == null ? '' : '<span style="color:var(--text-light,#666)">，达标 ' + rate + '%</span>') + '</div>' +
 '</div>';
 }

 function paint(d) {
 if (!d || !d.total) {
 /* v735 条7：原来是一行灰白条小字（老板截图就是这种），统一走 __adminEmpty。 */
 body.innerHTML = (window.__adminEmpty ? window.__adminEmpty('暂无访客数据') : '<div class="logs-d-empty">暂无访客数据</div>');
 return;
 }
 var o = d.overall || {}, g = d.grade || {}, good = d.good || {};
 var html = '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0 14px">' +
 card('首屏加载', o.lcp, ' ms', g.lcp, good.lcp) +
 card('布局稳定', o.cls, '', g.cls, good.cls) +
 card('交互响应', o.inp, ' ms', g.inp, good.inp) +
 card('首字节等待', o.ttfb, ' ms', g.ttfb, good.ttfb) +
 '</div>';

 html += '<div class="vt-sec">样本 ' + d.total + ' 次；手机端 vs 桌面端</div>'; /* v596：与表格单元格同一左边线，去掉贴边 */
 var sp = d.split || {};
 var rows = [['手机（<768px）', sp.mobile], ['桌面', sp.desktop]];
 html += '<table class="vitals-table" style="margin-bottom:16px">' +
 '<tr style="color:var(--text-light,#666);font-size:12px"><th style="text-align:left;font-weight:400">设备</th>' +
 '<th style="text-align:right;font-weight:400">样本</th><th style="text-align:right;font-weight:400">LCP</th>' +
 '<th style="text-align:right;font-weight:400">CLS</th><th style="text-align:right;font-weight:400">INP</th></tr>';
 rows.forEach(function (r) {
 var m = r[1] || {};
 html += '<tr style="border-top:1px solid var(--border-soft,#eef2f7)"><td>' + r[0] + '</td>' +
 '<td style="text-align:right">' + (m.n || 0) + '</td>' +
 '<td style="text-align:right">' + (m.lcp == null ? '—' : m.lcp) + '</td>' +
 '<td style="text-align:right">' + (m.cls == null ? '—' : m.cls) + '</td>' +
 '<td style="text-align:right">' + (m.inp == null ? '—' : m.inp) + '</td></tr>';
 });
 html += '</table>';

 if ((d.pages || []).length) {
 html += '<div class="vt-sec">按页面（样本多的排前面）</div>'; /* v596：同上 */
 html += '<table class="vitals-table">' +
 '<tr style="color:var(--text-light,#666);font-size:12px"><th style="text-align:left;font-weight:400">页面</th>' +
 '<th style="text-align:right;font-weight:400">样本</th><th style="text-align:right;font-weight:400">LCP</th>' +
 '<th style="text-align:right;font-weight:400">CLS</th><th style="text-align:right;font-weight:400">TTFB</th></tr>';
 d.pages.forEach(function (p) {
 html += '<tr style="border-top:1px solid var(--border-soft,#eef2f7)"><td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + p.path +
 (p.test ? ' <span style="color:var(--text-light,#666);font-size:12px">测试</span>' : '') + '</td>' +
 '<td style="text-align:right">' + p.n + '</td>' +
 '<td style="text-align:right">' + (p.lcp == null ? '—' : p.lcp) + '</td>' +
 '<td style="text-align:right">' + (p.cls == null ? '—' : p.cls) + '</td>' +
 '<td style="text-align:right">' + (p.ttfb == null ? '—' : p.ttfb) + '</td></tr>';
 });
 html += '</table>';
 }
 body.innerHTML = html;
 }

 function load(days) {
  body.innerHTML = __phSkel(6);
 fetch('/api/admin/vitals?days=' + days, { credentials: 'same-origin' })
 .then(function (r) { return r.json(); })
 .then(function (d) { paint(d); })
 .catch(function () { body.innerHTML = '<div class="logs-d-empty">读取失败，请稍后再试。</div>'; });
 }

 mask.querySelector('#vitalsRange').addEventListener('click', function (e) {
 var b = e.target.closest && e.target.closest('.logs-rbtn');
 if (!b) return;
 mask.querySelectorAll('#vitalsRange .logs-rbtn').forEach(function (x) { x.classList.remove('on'); });
 b.classList.add('on');
 load(b.getAttribute('data-days'));
 });

 load(7);
 }

 function openErrs() {
 var old = document.getElementById('errMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'errMask';
 mask.innerHTML = '<div class="modal-box modal-wide" role="dialog" aria-modal="true" aria-label="前端报错">' +
 (window.__frag ? window.__frag.modalHead('前端报错') : '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><div class="modal-title">前端报错</div>') +
 /* v735 条7：这里原来有一行**常驻**的灰字【暂无报错，说明线上运行正常】——
    它不管有没有报错都显示（有 30 天报错时还说"暂无报错"是假的），
    而且和下面的空态文案重复。按老板【不要加莫名其妙的描述】一律去掉，
    改由下方统一的空态负责说【暂无报错】，有报错时由 #errSum 的统计条负责说话。 */
 '<div class="logs-range" id="errRange">' +
 '<span class="logs-range-t">时间范围</span>' +
 '<button type="button" class="logs-rbtn on" data-days="1">1 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="7">7 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="30">30 天</button>' +
 '<button type="button" class="row-btn" id="errClear" style="margin-left:auto">清空记录</button>' +
 '</div>' +
 '<div class="logs-daily" id="errSum">' + __phSkel(2, 'logs-d-empty') + '</div>' +
 '<div class="logs-tools">' +
 '<input class="input" id="errQ" type="search" autocomplete="off" placeholder="搜索报错内容或页面，比如 TypeError">' +
 '<button type="button" class="btn-blue btn-inline" id="errGo">搜索</button>' +
 '</div>' +
 '<div class="logs-body" id="errBody">' + __phSkel(6) + '</div>' +
 '<div class="uni-pager" id="errPager"></div>' + /* v608：前端报错底部不要关闭键 */
 '</div>';
 document.body.appendChild(mask);
 requestAnimationFrame(function () { mask.classList.add('open'); });
 if (window.syncBodyLock) window.syncBodyLock();

 var close = function () {
 mask.classList.remove('open');
 setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
 };
 mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });

 var days = 1, page = 1, q = '';
 function bjTime(v) {
 var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
 if (isNaN(d.getTime())) return String(v || '');
 return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
 }
 var KIND_TXT = { js: '脚本错', promise: '异步错', resource: '加载失败', custom: '业务错' };

 function paintSum(d) {
 var box = mask.querySelector('#errSum');
 if (!box) return;
 var byPage = d.byPage || [];
 if (!d.total) {
 box.innerHTML = '<div class="logs-d-empty">这段时间没有前端报错，说明线上是干净的 ✓</div>';
 return;
 }
 var maxH = 1;
 byPage.forEach(function (x) { if ((x.hits || 0) > maxH) maxH = x.hits; });
 var ph = byPage.map(function (x) {
 var w = Math.max(4, Math.round((x.hits / maxH) * 100));
 return '<span class="log-who" title="' + esc(x.page || '') + '">' +
 '<span class="lw-n">' + esc(String(x.page || '/').slice(0, 26)) + '</span>' +
 '<span class="lw-bar"><i style="width:' + w + '%"></i></span>' +
 '<b>' + x.hits + '</b></span>';
 }).join('');
 box.innerHTML =
 '<div class="logs-d-head"><b>报错概览</b>' +
 '<span>共 ' + (Number(d.hits) || 0) + ' 次，' + (Number(d.total) || 0) + ' 种，' + (Number(d.devices) || 0) + ' 台设备</span>' +
 '</div>' +
 (ph ? '<div class="logs-d-people">' + ph + '</div>' : '');
 }

 function paint(d) {
 var body = mask.querySelector('#errBody');
 var list = d.list || [];
 if (!list.length) {
 body.innerHTML = (window.__adminEmpty ? window.__adminEmpty('暂无报错') : '<div class="logs-d-empty">暂无报错</div>');
 mask.querySelector('#errPager').innerHTML = '';
 return;
 }
 body.innerHTML = list.map(function (x) {
 var stack = String(x.stack || '').trim();
 /* v780：带上记录 id——右键【删除记录】要按条删（原来行上没有 id，只能清空全部） */
 return '<div class="err-row" data-id="' + Number(x.id || 0) + '">' +
 '<div class="err-top">' +
 '<span class="err-kind k-' + esc(x.kind || 'js') + '">' + esc(KIND_TXT[x.kind] || x.kind || '脚本错') + '</span>' +
 '<span class="err-msg">' + esc(x.msg || '') + '</span>' +
 (Number(x.cnt) > 1 ? '<span class="err-cnt">×' + x.cnt + '</span>' : '') +
 '</div>' +
 '<div class="err-meta">' +
 '<span>' + esc(bjTime(x.last_at)) + '</span>' +
 '<span class="err-page">' + esc(x.page || '/') + '</span>' +
 (x.ua ? '<span class="err-ua" title="' + esc(x.ua) + '">' + esc(String(x.ua).slice(0, 46)) + '</span>' : '') +
 '</div>' +
 (stack ? '<details class="err-stack"><summary>看调用栈</summary><pre>' + esc(stack) + '</pre></details>' : '') +
 '</div>';
 }).join('');
 /* 分页 */
 var total = Number(d.total) || 0, size = Number(d.size) || 20;
 var pages = Math.max(1, Math.ceil(total / size));
 /* v587 用户 11-07（【你说的翻页组件统一？】）：这里原来是手写的一对 row-btn，
 容器虽然叫 uni-pager，里面却是自己画的按钮 + uni-pager-info，跟全站 buildUniPager 的胶囊翻页根本不是一套。
 统一走公共组件，unit 用【种】保持原语义。 */
 var _errPager = mask.querySelector('#errPager');
 if (window.buildUniPager) {
 window.buildUniPager(_errPager, {
 page: page, totalPages: pages, total: total, unit: '种',
 onPage: function (p) { page = p; load(); }
 });
 } else { _errPager.innerHTML = ''; }
 }

 function load() {
 fetch('/api/admin/errors?days=' + days + '&page=' + page + '&q=' + encodeURIComponent(q), { credentials: 'include' })
 .then(function (r) { return r.json(); })
 .then(function (d) {
 if (!d || !d.ok) { mask.querySelector('#errBody').innerHTML = '<div class="logs-d-empty">读取失败（可能没权限）</div>'; return; }
 paintSum(d); paint(d);
 })
 .catch(function () { mask.querySelector('#errBody').innerHTML = '<div class="logs-d-empty">网络异常，读取失败</div>'; });
 }

 mask.querySelector('#errRange').addEventListener('click', function (e) {
 var b = e.target.closest('.logs-rbtn'); if (!b) return;
 mask.querySelectorAll('#errRange .logs-rbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
 days = Number(b.getAttribute('data-days')) || 7; page = 1; load();
 });
 mask.querySelector('#errGo').addEventListener('click', function () {
 q = String(mask.querySelector('#errQ').value || '').trim(); page = 1; load();
 });
 mask.querySelector('#errQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); mask.querySelector('#errGo').click(); } });
 mask.querySelector('#errPager').addEventListener('click', function (e) {
 var b = e.target.closest('[data-pg]'); if (!b || b.disabled) return;
 page = Math.max(1, Number(b.getAttribute('data-pg')) || 1); load();
 });
 mask.querySelector('#errClear').addEventListener('click', function () {
 var btn = this;
 var go = function () {
 btn.disabled = true;
 if (window.__btnBusy) window.__btnBusy(btn, '清理中'); /* v686：点了要等的按钮统一走 __btnBusy（结束时 __btnIdle 还原原文字） */
 fetch('/api/admin/errors?confirm=all', { method: 'DELETE', credentials: 'include' }) /* v787：清空全部必须带 confirm=all（后端三道口：id 必须正整数 / 清空要 confirm / 超级管理员兼容口），否则子账号点会被 400 */
 .then(function (r) { return r.json(); })
 .then(function (d) {
 if (window.__btnIdle) window.__btnIdle(btn); btn.disabled = false;
 toast(d && d.ok ? '已清空' : '清空失败', d && d.ok ? 'success' : 'error');
 page = 1; load();
 })
 .catch(function () { if (window.__btnIdle) window.__btnIdle(btn); btn.disabled = false; toast('网络异常', 'error'); });
 };
 if (window.showConfirm) window.showConfirm('清空后记录将无法恢复', go, null, '清空', '取消', true);
 else go();
 });
 load();
 }

 /* v745：操作日志骨架行。条数按列表区可视高度算（.logs-body 是 46vh 的滚动区），
 7~16 条之间取整 —— 完全撑满一屏，所以【加载中 → 加载完】高度不变。
 行高交给 CSS（.log-skel .sk-line{height:1.3em}），与真实行 32px 一致，不写死像素。 */
 function __logsSkelHTML() {
 var need = Math.max(6, Math.min(16, Math.round((window.innerHeight * 0.46) / 34)));
 var rows = '';
 for (var i = 0; i < need; i++) {
 rows += '<div class="log-row log-skel skel" aria-hidden="true"><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line"></span></div>';
 }
 return rows;
 }
 function openLogs() {
 var old = document.getElementById('logsMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'logsMask';
 mask.innerHTML = '<div class="modal-box modal-wide" role="dialog" aria-modal="true" aria-label="操作日志">' +
 (window.__frag ? window.__frag.modalHead('操作日志') : '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><div class="modal-title">操作日志</div>') +
 '<p class="imp-lead"></p>' +
 /* v540（老板：日报改成 1 天 / 7 天 / 30 天）——范围同时作用于上面日报和下面明细 */
 '<div class="logs-range" id="logsRange">' +
 '<span class="logs-range-t">时间范围</span>' +
 '<button type="button" class="logs-rbtn on" data-days="1">1 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="7">7 天</button>' +
 '<button type="button" class="logs-rbtn" data-days="30">30 天</button>' +
 /* v543：导出当前范围的全部记录（不是当前这一页），复用全站那份 XLS 导出器 */
 '<button type="button" class="logs-exp export-btn" id="logsExport">导出表格</button>' +
 '</div>' +
 '<div class="logs-daily" id="logsDaily">' + __phSkel(2, 'logs-d-empty') + '</div>' +
 '<div class="logs-tools">' +
 '<input class="input" id="logsQ" type="search" autocomplete="off" placeholder="搜索动作或对象，比如 删除、分类、资源">' +
 '<button type="button" class="btn-blue btn-inline" id="logsGo">搜索</button>' +
 '</div>' +
 /* 提示说明的是【下面这张表】，所以贴表格上方；放底部会跟【关闭】挤在一行，
 而且弹窗底部只有一个按键时它是撑满整行的（等分规则），插东西进去会破坏那个布局。 */
 '<div class="log-tip">点开看全文</div>' +
 '<div class="logs-body" id="logsBody">' + __logsSkelHTML() + '</div>' +
 '<div class="uni-pager" id="logsPager"></div>' + /* v608：操作日志底部不要关闭键 */
 '</div>';
 document.body.appendChild(mask);
 requestAnimationFrame(function () { mask.classList.add('open'); });
 if (window.syncBodyLock) window.syncBodyLock();
 /* v745（老板 12-02【加载态高度与内容不匹配】）：首屏也按住真实列表区高度铺骨架，
 见 __logsSkelHTML()；load() 里还会再铺一次（时间范围/搜索切换复用同一条路径）。 */
 try {
 var _lb0 = mask.querySelector('#logsBody');
 if (_lb0) { _lb0.setAttribute('aria-busy', 'true'); _lb0.innerHTML = __logsSkelHTML(); }
 } catch (eSk) { if (window.__silent) window.__silent(eSk); }

 var close = function () {
 mask.classList.remove('open');
 setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
 };
 mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });

 /* ---------- v602，点行展开看全文 ----------
 背景：390px 下四列被压到 74/80/71/67px，对象列真实内容 122px，
 永远显示成【5（开启每天自动采】。手机上没有 hover，title 也没用。
 做法：整行当按钮（role=button + tabindex），点一下在行下方铺一块完整信息，
 再点收起；同屏只留一条展开（列表本来就密，展开多条要来回滚）。
 为什么不用换行：规范 9.120 明令列表行不换行，行高会从 32 变成 48，扫读变慢。 */
 function closeLogRow(r) {
 r.classList.remove('is-open');
 r.setAttribute('aria-expanded', 'false');
 var n = r.nextElementSibling;
 if (n && n.classList && n.classList.contains('log-more')) n.remove();
 }
 function toggleLogRow(r) {
 var wasOpen = r.classList.contains('is-open');
 Array.prototype.forEach.call(mask.querySelectorAll('#logsBody .log-row.is-open'), closeLogRow);
 if (wasOpen) return;
 r.classList.add('is-open');
 r.setAttribute('aria-expanded', 'true');
 /* 时间取【带年份】那份：≤560px 时 .log-t-full 是 display:none，
 但这里要的是完整信息，不能拿父节点 textContent（会把长短两份拼起来）。 */
 var full = r.querySelector('.log-t-full');
 var t = full || r.querySelector('.log-t') || {};
 var w = r.querySelector('.log-w') || {}, a = r.querySelector('.log-a') || {}, g = r.querySelector('.log-g') || {};
 var more = document.createElement('div');
 more.className = 'log-more';
 more.innerHTML =
 '<div class="lm-r"><span class="lm-k">时间</span>' + esc((t.textContent || '').trim()) + '</div>' +
 '<div class="lm-r"><span class="lm-k">账号</span>' + esc((w.textContent || '').trim()) + '</div>' +
 '<div class="lm-r"><span class="lm-k">做了什么</span>' + esc((a.textContent || '').trim()) + '</div>' +
 '<div class="lm-r"><span class="lm-k">对象</span>' + esc((g.textContent || '').trim()) + '</div>';
 r.parentNode.insertBefore(more, r.nextSibling);
 }
 mask.querySelector('#logsBody').addEventListener('click', function (e) {
 var r = e.target.closest ? e.target.closest('.log-row') : null;
 if (r) toggleLogRow(r);
 });
 mask.querySelector('#logsBody').addEventListener('keydown', function (e) {
 if (e.key !== 'Enter' && e.key !== ' ') return;
 var r = e.target.closest ? e.target.closest('.log-row') : null;
 if (!r) return;
 e.preventDefault(); toggleLogRow(r);
 });

 var page = 1, q = '', days = 1, who = '';
 /* v590（老板 11-09 第 15 条）：做什么 / 按天两类标签也做成可点的筛选，和账号标签一致——
 原来只有账号能点，另外两类是死标签。这里就地按本页过滤，不打断时间范围。 */
 var actF = '', dayF = '', lastSum = null;
 function applyRowFilter() {
 var rows = mask.querySelectorAll('#logsBody .log-row');
 var shown = 0;
 rows.forEach(function (r) {
 var a = (r.querySelector('.log-a') || {}).textContent || '';
 var t = (r.querySelector('.log-t') || {}).textContent || '';
 var ok = (!actF || a.replace(/\s+/g, '') === String(actF).replace(/\s+/g, '')) && (!dayF || t.indexOf(dayF) >= 0);
 if (!ok && r.classList.contains('is-open')) closeLogRow(r); /* v602：被筛掉的行走开就一起收起，别留下孤零零的展开块 */
 r.style.display = ok ? '' : 'none';
 if (ok) shown++;
 });
 var body = mask.querySelector('#logsBody'); if (!body) return;
 var emp = body.querySelector('#logsFilterEmpty');
 if (!shown && rows.length) {
 if (!emp) { emp = document.createElement('div'); emp.id = 'logsFilterEmpty'; emp.className = 'logs-d-empty'; body.appendChild(emp); }
 emp.textContent = '本页没有【' + (actF || dayF) + '】的记录，翻页或换时间范围再试';
 } else if (emp) emp.remove();
 }
 var RANGE_TXT = { 1: '1 天', 7: '7 天', 30: '30 天' }; /* v543b：与数据统计页同一档位叫法（1 天 / 7 天 / 30 天），不再各处各说一套 */
 function bjTime(v) {
 var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
 if (isNaN(d.getTime())) return String(v || '');
 return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
 }

 /* v540：员工操作日报——按人 / 按动作 / 按天，服务端汇总（点数再多也只回几百字节） */
 function paintSum(sm) {
 var box = mask.querySelector('#logsDaily');
 if (!box) return;
 sm = sm || {};
 lastSum = sm || {};
 var people = sm.people || [], acts = sm.actions || [], byDay = sm.byDay || [];
 if (!sm.total) {
 box.innerHTML = '<div class="logs-d-empty">' + RANGE_TXT[days] + '内没有操作记录</div>';
 return;
 }
 var maxP = 1;
 people.forEach(function (p) { if ((p.n || 0) > maxP) maxP = p.n; });
 var ph = people.map(function (p) {
 var w = Math.max(4, Math.round((p.n / maxP) * 100));
 return '<button type="button" class="log-who' + (who === p.who ? ' on' : '') + '" data-who="' + esc(p.who || 'admin') + '" title="只看这个账号">' +
 '<span class="lw-n">' + esc(p.who || 'admin') + '</span>' +
 '<span class="lw-bar"><i style="width:' + w + '%"></i></span>' +
 '<b>' + p.n + '</b></button>';
 }).join('');
 var ah = acts.map(function (a) { return '<button type="button" class="logs-act' + (actF === a.action ? ' on' : '') + '" data-actf="' + esc(a.action || '') + '">' + esc(a.action || '') + ' <b>' + a.n + '</b></button>'; }).join('');
 var dh = byDay.slice(0, 10).map(function (x) { var _d = String(x.day || '').slice(5); return '<button type="button" class="logs-day' + (dayF === _d ? ' on' : '') + '" data-dayf="' + esc(_d) + '">' + esc(_d) + ' <b>' + x.n + '</b></button>'; }).join('');
 box.innerHTML =
 '<div class="logs-d-head"><b>操作日报，' + RANGE_TXT[days] + '</b>' +
 '<span>共 ' + sm.total + ' 条，' + people.length + ' 人参与</span>' +
 (who ? '<button type="button" class="row-btn" id="logsWhoClear">只看【' + esc(who) + '】×</button>' : '') +
 '</div>' +
 (people.length ? '<div class="logs-d-people">' + ph + '</div>' : '') +
 (acts.length ? '<div class="logs-d-line"><span class="ldl-t">做什么</span>' + ah + '</div>' : '') +
 (byDay.length ? '<div class="logs-d-line"><span class="ldl-t">按天</span>' + dh + '</div>' : '');
 /* v745：记下日报块的真实高度——下一次加载态用它占位，加载完不会再【咔】地长一截 */
 try { if (box.offsetHeight > 0) window.__logsDailyH = box.offsetHeight; } catch (eDH) { if (window.__silent) window.__silent(eDH); }
}

 function paint(d) {
 var body = mask.querySelector('#logsBody');
 var list = (d && d.list) || [];
 if (!list.length) {
 /* v735 条7：三档空态统一走 __adminEmpty（搜索筛空 / 账号无记录 / 整表空），
    并且按规范 5.2.1 保留【筛空】与【真没数据】的文案区分。 */
 body.innerHTML = window.__adminEmpty
 ? window.__adminEmpty(
 q ? '未找到相关日志' : (who ? '该账号暂无日志' : '暂无日志')
 )
 : '<div class="extc-loading">' + (q ? '未找到相关日志'
 : (who ? '该账号暂无日志' : '暂无日志')) + '</div>';
 } else {
 /* v602：窄屏四列挤到 67px，对象列 122px 的内容被省略号切掉（规范 11.6 第 1 条）。
 现在整行可点/可聚焦，点开在行下方就地铺一条完整信息（时间/账号/做了什么/对象）。 */
 body.innerHTML = '<div class="log-head" aria-hidden="true"><span>时间</span><span>账号</span><span>做了什么</span><span>对象</span></div>' + list.map(function (r) {
 return '<div class="log-row" data-who="' + esc(r.who || 'admin') + '" role="button" tabindex="0" aria-expanded="false">' +
 '<span class="log-t"><i class="log-t-full">' + esc(bjTime(r.at)) + '</i><i class="log-t-short">' + esc(String(bjTime(r.at)).replace(/^\d{4}-/, '')) + '</i></span>' +
 '<span class="log-w">' + esc(r.who || 'admin') + '</span>' +
 '<span class="log-a">' + esc(r.action || '') + '</span>' +
 '<span class="log-g" title="' + esc(r.target || '') + '">' + esc(r.target || '') + '</span>' +
 '</div>';
 }).join('');
 }
 var pager = mask.querySelector('#logsPager');
 if (pager && window.buildUniPager) {
 pager.style.minHeight = ''; /* v745：交回真实高度，清掉加载态的占位 */
 window.buildUniPager(pager, {
 page: (d && d.page) || 1,
 totalPages: Math.max(1, Math.ceil(((d && d.total) || 0) / ((d && d.size) || 20))),
 total: (d && d.total) || 0, unit: '条',
 onPage: function (p2) { page = p2; load(); }
 });
 }
 paintSum(d && d.summary);
 applyRowFilter();
 /* v745：记下分页条真实高度，下次加载态用它占位（无分页条时归零，避免占着空档） */
 try { window.__logsPagerH = pager ? pager.offsetHeight : 0; } catch (ePH) { if (window.__silent) window.__silent(ePH); }
 }

 /* v590（第 15 条）：账号标签之外，【做什么 / 按天】也做成可点筛选（就地过滤本页，不动时间范围） */
 var _daily = mask.querySelector('#logsDaily');
 if (_daily) _daily.addEventListener('click', function (e) {
 var a1 = e.target.closest && e.target.closest('[data-actf]');
 if (a1) { var v1 = a1.getAttribute('data-actf'); actF = (actF === v1) ? '' : v1; paintSum(lastSum || {}); applyRowFilter(); return; }
 var a2 = e.target.closest && e.target.closest('[data-dayf]');
 if (a2) { var v2 = a2.getAttribute('data-dayf'); dayF = (dayF === v2) ? '' : v2; paintSum(lastSum || {}); applyRowFilter(); }
 });

 function load() {
 var body = mask.querySelector('#logsBody');
 /* v745（老板 12-02【加载态高度与内容不匹配】）：加载态原来只有一行【正在读取】（98px），
 数据一到列表区撑到 414px，整个弹窗从 369px 猛长到 792px。
 现在按列表区可视高度铺骨架行：结构就是 .log-row（同 4 列栅格、同内边距），
 行内文字换成 1.3em 灰条 → 骨架行高 = 真实行高，加载中就占住真实位置。 */
 body.innerHTML = __logsSkelHTML();
 /* v745：日报块和分页条也按上一轮实测高度占位（首次没有历史时留自然高度），
 这样【加载中 → 加载完】整窗高度不再变化。 */
 try {
 var _d0 = mask.querySelector('#logsDaily');
 if (_d0 && window.__logsDailyH > 0) _d0.style.minHeight = window.__logsDailyH + 'px';
 var _p0 = mask.querySelector('#logsPager');
 if (_p0 && window.__logsPagerH > 0) _p0.style.minHeight = window.__logsPagerH + 'px';
 } catch (eRS) { if (window.__silent) window.__silent(eRS); }
 /* v540：一页 20 条 + 时间范围 + 按人筛选 */
 fetch('/api/admin/logs?page=' + page + '&size=20&days=' + days
 + '&q=' + encodeURIComponent(q) + '&who=' + encodeURIComponent(who),
 { credentials: 'same-origin', cache: 'no-cache' })
 .then(function (r) { return r.json(); })
 .then(function (d) { if (!d || !d.ok) throw new Error((d && d.msg) || '读取失败'); paint(d); })
 .catch(function (e) { body.innerHTML = '<div class="imp-err">' + esc(e.message || '读取失败，请重试') + '</div>'; });
 }

 /* 时间范围切换 */
 var rangeEl = mask.querySelector('#logsRange');
 if (rangeEl) rangeEl.addEventListener('click', function (e) {
 var b = e.target.closest && e.target.closest('.logs-rbtn'); if (!b) return;
 days = Number(b.getAttribute('data-days')) || 7;
 page = 1;
 mask.querySelectorAll('.logs-rbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
 load();
 });
 /* 日报里点某个账号 = 只看这个人（服务端筛，翻页也准） */
 mask.addEventListener('click', function (e) {
 var w = e.target.closest && e.target.closest('.log-who'); if (!w) return;
 var name = w.getAttribute('data-who');
 who = (who === name) ? '' : name;
 page = 1; load();
 });
 mask.addEventListener('click', function (e) {
 if (e.target.closest && e.target.closest('#logsWhoClear')) { who = ''; page = 1; load(); }
 });

 mask.querySelector('#logsGo').addEventListener('click', function () { q = mask.querySelector('#logsQ').value.trim(); page = 1; load(); });
 mask.querySelector('#logsQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { q = this.value.trim(); page = 1; load(); } });

 /* v543（清单第 20 条）：日志导出表格
 老板原话：月底核账、给员工做考核，现在只能一页页翻。
 做法：按当前【时间范围 + 搜索词 + 只看某个账号】拉全量（size=0），
 用系统已有的那份导出器（window.__downloadXLS）生成，不另写一套格式；
 导出的是整段范围，不是眼前这 20 条，导完在 toast 里报条数。 */
 var expBtn = mask.querySelector('#logsExport');
 if (expBtn) expBtn.addEventListener('click', function () {
 if (typeof window.__downloadXLS !== 'function' || typeof window.__exportStamp !== 'function') {
 if (window.showToast) window.showToast('请刷新页面再导出', 'error');
 return;
 }
 var oldTxt = expBtn.textContent;
 expBtn.disabled = true; if (window.__btnBusy) window.__btnBusy(expBtn, '导出中'); else expBtn.textContent = '导出中'; /* v651：统一忙碌套 */
 var back = function () { expBtn.disabled = false; if (window.__btnIdle) window.__btnIdle(expBtn); else expBtn.textContent = oldTxt; };
 fetch('/api/admin/logs?page=1&size=0&days=' + days
 + '&q=' + encodeURIComponent(q) + '&who=' + encodeURIComponent(who),
 { credentials: 'same-origin', cache: 'no-cache' })
 .then(function (r) { return r.json(); })
 .then(function (d) {
 if (!d || !d.ok) throw new Error((d && d.msg) || '读取失败');
 var rows = [['时间', '账号', '做了什么', '对象']];
 (d.list || []).forEach(function (r) { rows.push([bjTime(r.at), r.who || 'admin', r.action || '', r.target || '']); });
 window.__downloadXLS('操作日志-' + RANGE_TXT[days] + '-' + window.__exportStamp() + '.xls',
 [{ name: '操作日志', rows: rows }]);
 back();
 if (window.showToast) window.showToast(d.truncated
 ? '日志太多，只导出了最近 ' + (rows.length - 1) + ' 条；更早的请把时间范围改小再导'
 : '已导出 ' + (rows.length - 1) + ' 条（' + RANGE_TXT[days] + (who ? '，' + who : '') + '）', d.truncated ? 'info' : 'success'); /* v627 P3：中点符号改中文逗号（规范 16.12 第 6 条） */
 })
 .catch(function (e) { back(); if (window.showToast) window.showToast('导出失败：' + (e.message || '请重试'), 'error'); });
 });
 load();
 }

 /* ================= v545：清空测试数据 =================
 老板要重测一遍，先把测试资源清干净。这条是破坏性操作，所以按最保守的做法来：
 ① 只有超级管理员看得到这颗键、接口也只认超级管理员；
 ② 必须输入当前超级管理员密码才能点确认（老板 2026-11-19 裁定，原来手打【清空】两个字）；
 ③ 只删业务数据，账号/密码/店铺名/客服二维码全留着；
 ④ 弹窗里先给【导出备份】，删错了还能对着找。 */
 function openReset() {
 var old = document.getElementById('resetMask'); if (old) old.remove();
 var mask = document.createElement('div');
 mask.className = 'modal-mask'; mask.id = 'resetMask';
 mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="清空数据">' +
 (window.__frag ? window.__frag.modalHead('清空数据') : '<button type="button" class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><h2 class="modal-title">清空数据</h2>') +
 '<p class="imp-lead"><b>将删除：</b>资源、分类、统计、绑定、日志、公告<br>' +
 '<b>将保留：</b>账号、店铺名、客服码、风格设置</p>' +
 '<p class="imp-lead">删除后无法找回，请先备份</p>' +
 '<div class="logs-tools"><button type="button" class="export-btn" id="rsBackup">导出备份表格</button>' +
 /* v680（老板 11-21）：这颗键清的是【服务器上没人用的文件和缓存】，不含业务数据，所以不跟【清空】共用密码。
    为了不带密码也安全，做成两步：先扫（只报数、不删）→ 再点一次才真删。 */
 '<button type="button" class="export-btn" id="rsClean">清理无用文件</button></div>' +
 '<p class="imp-lead" id="rsCleanMsg" style="min-height:20px;margin:2px 0 0"></p>' +
 /* v736（老板 13 条 第 7 条：面板按系统既有规范重做）：候选清单原来是一条自己写的内联样式
    （max-height:132px / color:#8a94a0 / font-size:12px 全手写），与全站面板两套皮肤。
    改成复用既有类：.imp-log（浅灰底+细边框+等宽行距）+ .imp-log-live（最高 220px 可滚），
    空态与失败态一律走 window.__adminEmpty（全站统一空态），不再手拼 <div>・名字</div>。 */
 '<div class="imp-log imp-log-live" id="rsCleanList" hidden></div>' +
 '<label for="rsConfirm">输入当前超级管理员密码以确认</label>' +
 '<input class="input" id="rsConfirm" type="password" autocomplete="current-password" placeholder="当前密码" aria-label="输入当前超级管理员密码以确认">' +
 /* v736：错误提示复用 .imp-err（全站统一红字样式），不再内联 --danger 颜色 */
 '<p class="imp-err" id="rsErr" style="min-height:20px;margin:4px 0 0;padding:0"></p>' +
 '<div class="modal-footer"><button type="button" class="modal-inner-btn" id="rsGo" disabled>确认清空</button>' + /* v655b（老板 2026-11-19 选 B）：底部主键一律普通蓝，危险靠文案警示，不做颜色区分。原 danger-solid 那套已删——它从来只定义了 .row-btn 形态，挂在这颗键上根本不生效，白写了半年。 */
 '<button type="button" class="modal-close" data-x="1">关闭</button></div>' +
 '</div>';
 document.body.appendChild(mask);
 requestAnimationFrame(function () { mask.classList.add('open'); });
 if (window.syncBodyLock) window.syncBodyLock();

 var close = function () {
 mask.classList.remove('open');
 setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
 };
 mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });

 var inp = mask.querySelector('#rsConfirm');
 var go = mask.querySelector('#rsGo');
 var errEl = mask.querySelector('#rsErr');
 /* 密码规则与登录一致（6~64 位），不满 6 位就不给点，避免空敲 */
 inp.addEventListener('input', function () {
   if (errEl) errEl.textContent = '';
   go.disabled = String(inp.value).length < 6;
 });

 /* ===== 清理无用文件：第一次点=预扫（不删），第二次点=真删 ===== */
 (function () {
 var cb = mask.querySelector('#rsClean');
 var cmsg = mask.querySelector('#rsCleanMsg');
 var clist = mask.querySelector('#rsCleanList');
 if (!cb) return;
 var pending = 0;
 /* v705b（老板/规范 9.9.3 收尾）：这个键【扫】和【删】是同一个按钮，风险在**人**看不懂当前是哪一态。
    两态靠**文案**分辨（【清理无用文件（仅统计，不删除）】 / 【永久删除 N 个（不可恢复）】），
    并且真删前再走一层 showConfirm 二次确认。
    v736（老板 13 条 第 7 条：面板按系统既有规范重做）：把 v705b 给这颗键内联刷红底/红框/白字那段删掉——
    规范 2.9 / 17.32 定过【危险靠文案警示，不做颜色区分，底部主键一律普通蓝】，内联刷色等于给这一个键
    又造了一套皮肤（而且 setDanger 与 __btnBusy/__btnIdle 的忙碌态会互相覆盖内联样式）。
    现在只用文案 + aria-pressed 表达两态，颜色全部交回标准 .export-btn。 */
 var esc = function (s) { return (window.escapeHtml ? window.escapeHtml(s) : String(s)); };
 /* v736：说明文字有【普通 / 出错】两态，样式都走既有类（.imp-lead / .imp-err），不再内联上色。
    出错时**同时**弹 error toast —— 老板明确要求【删除失败必须明确报错，不能静默】：
    弹窗里的灰字容易被当成【说完了】，toast 是第二道保险。 */
 var setMsg = function (txt, isErr) {
 if (!cmsg) return;
 cmsg.textContent = txt || '';
 cmsg.className = isErr ? 'imp-err' : 'imp-lead';
 if (isErr && window.showToast) window.showToast(String(txt || '清理失败'), 'error');
 };
 var renderList = function (sample, total) {
 if (!clist) return;
 var keys = Array.isArray(sample) ? sample : [];
 if (!keys.length) { clist.hidden = true; clist.innerHTML = ''; return; }
 var html = keys.map(function (k) {
 var name = String(k || '').split('/').pop();
 var isThumb = /_t\.webp$/i.test(String(k || ''));
 var tag = isThumb ? '缩略图（跟随原图）' : '未被任何内容引用';
 return '<div>・ ' + esc(name) + ' <span class="pm-hint" style="display:inline">— ' + tag + '</span></div>';
 }).join('');
 if (typeof total === 'number' && total > keys.length) html += '<div class="pm-hint">另有 ' + (total - keys.length) + ' 个（本次只列前 ' + keys.length + ' 个）</div>';
 clist.innerHTML = html;
 clist.hidden = false;
 };
 /* v736：空态与失败态统一用全站空态组件，不再只留一行灰字（面板看起来像【点了没反应】） */
 var renderEmpty = function (title, hint) {
  if (!clist) return;
  /* v781（老板 2026-12-06）：空态只留大标题，副标题一律不显示（hint 参数保留只为调用处不用改） */
  clist.innerHTML = window.__adminEmpty
   ? window.__adminEmpty(title)
   : '<div class="logs-d-empty">' + esc(title) + '</div>';
  clist.hidden = false;
 };
 var fmt = function (b) {
 if (!b) return '0 B';
 if (b < 1024) return b + ' B';
 if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
 return (b / 1048576).toFixed(2) + ' MB';
 };
 var IDLE_LABEL = '清理无用文件（仅统计，不删除）';
 var reset = function () {
 pending = 0;
 cb.textContent = IDLE_LABEL;
 cb.setAttribute('aria-pressed', 'false');
 if (clist) { clist.hidden = true; clist.innerHTML = ''; }
 /* v695：本键进忙碌前是 enabled（disabled 是流程里自己置的），复原后必须显式解禁；
    __btnIdle 只按【进入忙碌前记录的状态】还原，不会替流程解禁。 */
 if (window.__btnIdle) window.__btnIdle(cb);
 cb.disabled = false;
 };
 cb.textContent = IDLE_LABEL; /* 进弹窗就是【只统计】态，按钮自己就说清楚 */
 cb.setAttribute('aria-pressed', 'false');
 cb.addEventListener('click', function () {
 if (pending > 0) {
 /* 第二步：真删 —— v705b：先一道二次确认（原生 showConfirm），框里必须写【不可恢复】。
    取消即回到【已扫到 N 个】那一态，什么都不删；确认才继续走下面的删除。
    用 __delGo 单次放行，避免确认回调再次弹确认（自递归）。 */
 if (!cb.__delGo && window.showConfirm) {
 window.showConfirm('永久删除文件',
 '即将永久删除 ' + pending + ' 个文件，删除后不可恢复。确定继续？',
 function (closeConfirm) {
 closeConfirm();
 cb.__delGo = 1;
 try { cb.click(); } catch (e0) { if (window.__silent) window.__silent(e0); }
 cb.__delGo = 0;
 },
 function () { setMsg('已取消，什么都没有删除'); });
 return;
 }
 cb.__delGo = 0;
 /* 第二步：真删 */
 cb.disabled = true; if (window.__btnBusy) window.__btnBusy(cb, '正在清理');
 setMsg('正在删除 ' + pending + ' 个文件'); /* busy-ok: cmsg 是弹窗里的说明文字，不是按钮；按钮在上面一行已走 __btnBusy */
 fetch('/api/admin/global-cleanup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
 .then(function (r) { return r.json(); }).then(function (d) {
 /* v736（老板 13 条 第 7 条）：删失败必须明确报错。
    后端这一版会把【发了 delete 但没删掉】判成 ok:false（0 成功）或 ok:true + failed:N（部分失败），
    前端必须把这两种都说出来，绝不能再只报【已清理 N 个】把失败盖过去。
    老代码这里 `console` 里什么都没有、界面只把 msg 写进灰字，用户根本看不出没删成。 */
 if (!d || !d.ok) { setMsg((d && d.msg) || '清理失败：服务端没有返回结果，请重试', true); reset(); return; }
 /* v684：后端节流命中时返回 ok:true + skipped:true + deleted:0（窗口现在 60 秒，见 global-cleanup.js 文件头）。
    原来不看 skipped，界面就会显示【已清理 0 个文件】——用户刚删完 100 个、马上想再删一批时
    会以为按钮坏了。这里按 skipped 单独出一句实话（这是分次清理的主路径，必须说清）。 */
 if (d.skipped) {
 setMsg(d.msg || '刚清理过（60 秒内），这次没有重复执行');
 if (window.showToast) window.showToast('刚清理过，稍后再试', 'info'); /* v684b：与后端 60 秒节流对齐，原来写 30 分钟 */
 reset(); return;
 }
 /* v687：判据用后端真算出来的 `d.remain`（= 候选总数 − 本次删除数），不用 `deleted >= 100` 猜。 */
 var moreClean = (typeof d.remain === 'number') ? d.remain : 0;
 var failedN = (typeof d.failed === 'number') ? d.failed : 0;
 /* v736：部分失败也要说清（v736 后端新增字段）。有失败时用错误样式 + red toast，不跟成功混在一起。 */
 if (failedN > 0) {
 var names = (d.failedSample || []).map(function (k) { return String(k || '').split('/').pop(); }).join('、');
 setMsg('已清理 ' + (d.deleted || 0) + ' 个，但还有 ' + failedN + ' 个未删除'
   + (names ? '（' + names + (failedN > (d.failedSample || []).length ? ' 等' : '') + '）' : '')
   + '。上述文件仍在存储中，可再次点击重试', true);
 reset(); return;
 }
 if (cmsg) cmsg.className = 'imp-lead';
 setMsg((moreClean > 0)
   ? '已清理 ' + (d.deleted || 0) + ' 个文件（单次上限 100 个，还有 ' + moreClean + ' 个，可再点一次继续清理）'
   : '已清理 ' + (d.deleted || 0) + ' 个文件');
 if (window.showToast) window.showToast('已清理 ' + (d.deleted || 0) + ' 个无用文件', 'success');
 reset();
 }).catch(function () { setMsg('网络没连上，没清成', true); reset(); });
 return;
 }
 /* 第一步：预扫，只报数不删 */
 cb.disabled = true; if (window.__btnBusy) window.__btnBusy(cb, '正在扫描');
 setMsg('');
 fetch('/api/admin/global-cleanup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dryRun: true }) })
 .then(function (r) { return r.json(); }).then(function (d) {
 if (window.__btnIdle) window.__btnIdle(cb);
 cb.disabled = false; /* v695：本键进忙碌前是 enabled，复原后必须显式解禁（__btnIdle 只按记录还原） */
 /* v687：预扫的 5 秒进程内节流命中（后端回 `throttled:true`）。这不是错误，是【刚扫过，别重复扫】——
    静默忽略即可：保留上一次的扫描结果（`pending`、键名、灰字都不动），只把键恢复可点，绝不弹错、不覆盖已有数字。 */
 if (d && d.ok && d.throttled) { cb.disabled = false; return; }
 if (!d || !d.ok) { setMsg((d && d.msg) || '扫描失败：服务端没有返回结果，请重试', true); cb.disabled = false; return; }
 pending = d.count || 0;
 if (!pending) {
 cb.textContent = IDLE_LABEL; cb.disabled = false; cb.setAttribute('aria-pressed', 'false');
 if (cmsg) cmsg.className = 'imp-lead';
 setMsg('没有可清理的无用文件');
 renderEmpty('暂无无用文件', '被任何内容引用的文件、以及 24 小时内新上传的文件都不会动');
 return;
 }
 cb.disabled = false;
 /* v705b：切到【永久删除】态 —— 文案说明【永久删除 / 不可恢复】，与【仅统计】态肉眼可分辨 */
 cb.textContent = '永久删除 ' + pending + ' 个（不可恢复）';
 cb.setAttribute('aria-pressed', 'true');
 if (cmsg) cmsg.className = 'imp-lead';
 /* KV 存储拿不到文件体积（bytes=0）——那就只报个数，别显示【0 B】这种假信息 */
 setMsg('仅统计完成：扫描到 ' + pending + ' 个没人引用的文件' + (d.bytes ? '，约 ' + fmt(d.bytes) : '') + '。点这颗键会永久删除、不可恢复，还会再确认一次。');
 /* 候选清单：缩略图标注【跟随原图】，让操作者点之前就看得出风险 */
 renderList(d.sample, pending);
 }).catch(function () { if (window.__btnIdle) window.__btnIdle(cb); cb.disabled = false; setMsg('网络没连上，没扫成', true); });
 });
 })();

 mask.querySelector('#rsBackup').addEventListener('click', function () {
 var eb = document.getElementById('exportBtn');
 if (eb) { eb.click(); if (window.showToast) window.showToast('导出中，稍后确认清空', 'info'); }
 else if (window.showToast) window.showToast('请到数据统计页导出', 'error');
 });

 go.addEventListener('click', function () {
 if (String(inp.value).length < 6) return;
 go.disabled = true; var t0 = go.textContent; if (window.__btnBusy) window.__btnBusy(go, '正在清空'); else go.textContent = '正在清空'; /* v651：忙碌态守门抓出来的漏网（文案不带【中】） */
 fetch('/api/admin/reset', {
 method: 'POST', credentials: 'same-origin',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ password: String(inp.value) })
 }).then(function (r) { return r.json(); }).then(function (d) {
 go.disabled = false; if (window.__btnIdle) window.__btnIdle(go); else go.textContent = t0; /* v651：配对复原 */
 if (!d || !d.ok) {
   /* 密码错是表单校验，不是会话失效：留在弹窗里给红字，别用 toast 一闪而过（v546b 同一口径） */
   if (errEl) errEl.textContent = (d && d.msg) || '清空失败';
   else if (window.showToast) window.showToast((d && d.msg) || '清空失败', 'error');
   return;
 }
 close();
 if (window.showToast) window.showToast('已清空，正在刷新', 'success');
 /* v545b：清空后后台列表原来不刷新（实测删完还挂着 19 行旧数据），因为各处都有内存缓存。
 数据整体换了，最稳的是整页重载——比逐个清除缓存可靠，也不会漏掉统计/分类的缓存。 */
 setTimeout(function () { try { location.reload(); } catch (e0) { if (window.__silent) window.__silent(e0); } }, 500);
 }).catch(function () {
 go.disabled = false; if (window.__btnIdle) window.__btnIdle(go); else go.textContent = t0; /* v651：配对复原 */
 if (window.showToast) window.showToast('网络没连上，没清成', 'error');
 });
 });
 }

 /* 平台设置页挂入口键（v434b：照【修改密码】组同款——独立白色卡片、各占一行、btn-inline-pd 自适应键宽，
 不再 flex 拉满半屏、不再游离在卡片外） */
 (function wait() {
 /* v441：资源页批量导入入口按老板拍板撤除（导入只留平台设置页入口） */
 var panel = document.getElementById('panel-settings');
 if (panel && !document.getElementById('batchImportBtn')) {
 /* v443 条15（老板反馈：模块要分开，像基本设置那样独立卡片不粘连）：
 三组各自独立 setting-group 白卡；【账号安全】卡内末尾挪入修改密码组 */
 /* v537（老板）：一列里"第一颗蓝、后面白"看着像两套东西——整列统一成行内键，只靠位置和文字区分。
    ⚠ v8xx-4（老板 2026-12-12 当面拍板）**已作废，方向反了**：「这一列全部改成蓝描边那种，不是让批量导入变灰。」
    → 现行口径：设置页每行右侧那一颗键**整列都是描边蓝键**（admin.css 的
      `.setting-row.is-inline>button:not(.export-btn)` 已改成 `.export-btn` 那套视觉，36 高）。
      所以下面「批量导入」写 `class="export-btn"` 不再是与众不同，它和其余 11 颗长得一模一样；
      别再看到"第一颗蓝"就把整列改回灰——那正是老板这次否掉的做法。 */
 /* v587 用户 11-08（第 3 条：【系统体检点击后依然会显示图标】）当时的处置：
 这一列全是【说明 + 按钮】的行式布局，96px 的键宽装不下【图标 + 4 个字】，判定溢出 → 收成纯图标，
 于是整列统一打 data-noico，让 __autoDecorate 跳过。
 v644（老板 11-17 定稿，见《规范》17.34）规则反过来了：**放不下就该只留图标**，不是把图标删掉。
 所以撤销 data-noico——这些键照常补图标；放得下时仍是纯文字（图标默认 display:none），
 真放不下时由 __btnFit 收成图标，二选一，不会出现【图标 + 文字挤成一团】。 */
 var btnHtml = function (id, lab, extra) {
 return '<button type="button" class="row-btn" id="' + id + '"' + (extra || '') + '>' + lab + '</button>';
 };
 var row = function (lab, btnStr) { return '<div class="setting-row is-inline"><label>' + lab + '</label>' + btnStr + '</div>'; };
 var mkGroup = function (title, rowsHtml) {
 var g = document.createElement('div');
 g.className = 'setting-group';
 g.innerHTML = '<h3>' + title + '</h3>' + rowsHtml;
 panel.appendChild(g);
 return g;
 };
 mkGroup('内容管理',
 row('资源采集', btnHtml('openExtCollectBtn', '资源采集', ' data-perm="external.view"')) /* v587：从【基本设置】移进来——采集属于内容管理 */
 + row('批量导入', '<button type="button" class="export-btn" id="batchImportBtn" data-perm="batch.import">批量导入</button>') /* v633：与【导出统计数据】同款描边键；v677：补权限标记
   v8xx-4（老板 2026-12-12）：这条 class **不再是例外**——设置页整列 12 颗已统一成同一套描边蓝键，
   它和旁边用 btnHtml() 生成的 11 颗在计算样式上完全一致（实测同为 1px var(--blue1) / 白底 / 蓝字 / 600 / 36 高 / 0 16 内距）。
   保留 export-btn 是因为它确实属于「导入」类动作键（语义归属），视觉由 admin.css 一处收口，两边不许分叉。 */
 + row('回收站点', btnHtml('recycleBtn', '回收站点', ' data-perm="danger.recycle"')) /* v677：补权限标记 */
 ); /* v587 用户 11-08：去掉【自动采集】入口——采集本来就是自动的，摆个按钮反而让人以为要手动点 */
 /* v587：cronBtn 已移除，监听一并去掉（保留 openCronHelp 函数供别处复用） */
 mkGroup('系统维护',
 row('系统体检', btnHtml('imgCheckBtn', '系统体检', '', 1))
 + row('前端报错', btnHtml('errLogBtn', '前端报错', ' data-perm="system.err"'))
 + row('性能实测', btnHtml('vitalsBtn', '性能实测', ' data-perm="system.vitals"'))
 + row('清空测试数据', btnHtml('resetBtn', '清空数据', ' data-perm="danger.clear"'))); /* v677：三处从 sensitive.super / users 改为对应面板项——权限已放开给子账号，按键要跟着按权限置灰 */
 var accGrp = mkGroup('账号安全', row('账号权限', btnHtml('usersBtn', '账号管理', ' data-perm="users"', 1))
 + row('操作日志（保留 60 天）', btnHtml('logsBtn', '操作日志', ' data-perm="system.logs"')));
 var grp = accGrp;
 /* 把静态【修改密码】组挪进【账号安全】组最末（保证修改密码永远在最下面）；
 原组自带 setting-group 白卡样式，挪进组内会双层嵌套 → 降级为普通块 */
 try {
 var pwdGrp = document.getElementById('pwdGroup');
 if (pwdGrp) { pwdGrp.className = ''; pwdGrp.style.marginTop = '6px'; accGrp.appendChild(pwdGrp); }
 } catch (eP) { if (window.__silent) window.__silent(eP); }
 panel.querySelector('#batchImportBtn').addEventListener('click', openWizard);
 panel.querySelector('#resetBtn').addEventListener('click', function () { openReset(); });
 panel.querySelector('#imgCheckBtn').addEventListener('click', function () { try { this.querySelector('.dot-badge') && this.querySelector('.dot-badge').remove(); } catch (eC) {} sysCheck(); });
 var _errBtn = panel.querySelector('#errLogBtn');
 if (_errBtn) _errBtn.addEventListener('click', function () { openErrs(); });
 var _vBtn = panel.querySelector('#vitalsBtn');
 if (_vBtn) _vBtn.addEventListener('click', function () { openVitals(); });
 panel.querySelector('#recycleBtn').addEventListener('click', openRecycle);
 panel.querySelector('#usersBtn').addEventListener('click', openUsers);
 var _lgBtn = panel.querySelector('#logsBtn');
 if (_lgBtn) _lgBtn.addEventListener('click', function () { openLogs(); });

 /* v530：设置页导航 + 折叠
 —— 原来 8 件事竖排，账号管理在 y≈896（视口 900），几乎要滚到底才看见。 */
 try {
 var groups = [].slice.call(panel.querySelectorAll('.setting-group'));
 if (groups.length) {
 var nav = document.createElement('div');
 nav.className = 'set-nav';
 nav.innerHTML = groups.map(function (g, i) {
 var t = (g.querySelector('h3') || {}).textContent || ('第' + (i + 1) + '组');
 g.setAttribute('data-set-group', String(i));
 return '<button type="button" data-goto="' + i + '">' + t.replace(/（.*?）/g, '') + '</button>';
 }).join('');
 panel.insertBefore(nav, panel.firstChild);
 nav.addEventListener('click', function (e) {
  var b = e.target.closest('[data-goto]'); if (!b) return;
  var g = groups[Number(b.getAttribute('data-goto'))];
  if (!g) return;
  g.classList.remove('collapsed');
  g.scrollIntoView({ behavior: 'smooth', block: 'start' });
  [].forEach.call(nav.children, function (x) { x.classList.toggle('on', x === b); });
  /* v783（老板第 5-② 条）：分组导航是横向可滚的，选中的那颗若被挤出可视区，
     就先把它居中滚进来（统一走 window.__scrollIntoCenter，不溢出不滚）。 */
  try { if (window.__scrollIntoCenter) window.__scrollIntoCenter(b); } catch (eC) {}
 });
 /* 点组标题折叠/展开；默认全展开，只记状态不强制收。
 v537（老板）：三角换成全站那枚 20px 蓝色箭头（与【资源明细】折叠键同款），
 折叠动效用与【资源明细】相同的 grid 轨道过渡，开合两个方向都有动画。 */
 groups.forEach(function (g) {
 var h = g.querySelector('h3');
 if (!h) return;
 if (!h.querySelector('.set-caret')) {
 var sp = document.createElement('span');
 sp.className = 'set-caret';
 sp.setAttribute('aria-hidden', 'true');
 sp.innerHTML = '<svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>';
 h.appendChild(sp);
 }
 if (!g.querySelector('.set-body')) {
 var body = document.createElement('div');
 body.className = 'set-body';
 var inner = document.createElement('div');
 inner.className = 'set-body-inner';
 var kids = [].slice.call(g.children).filter(function (c) { return c !== h; });
 kids.forEach(function (c) { inner.appendChild(c); });
 body.appendChild(inner);
 g.appendChild(body);
 }
 h.addEventListener('click', function () { g.classList.toggle('collapsed'); });
 });
 }
 } catch (eNav) {}

 /* #80 每日自动体检（复检改版）：跨天首次进管理页，延时 8s 静默跑；发现问题不再挂按钮红点，
 改为写本地提醒标记 → 信息中心置顶提醒条（带【去查看】键跳转体检详情），复查正常或看过即清 */
 try {
 /* #116 复检修正：自动体检仅超级管理员跑——子账号无体检入口也无权看全量结果，白耗资源+打扰 */
 if (!window.__me || window.__me.role === 'super') {
 var today = new Date().toDateString();
 if (localStorage.getItem('wnzyq_autocheck_day') !== today) {
 localStorage.setItem('wnzyq_autocheck_day', today);
 setTimeout(function () {
 sysCheck(true).then(function (R0) {
 if (!R0) return;
 var badN = R0.broken.length + R0.oversize.length + R0.links.filter(function (L) { return L.ok === false; }).length + R0.env.filter(function (e) { return !e.ok; }).length;
 if (badN > 0) {
 try { localStorage.setItem('wnzyq_syscheck_alert', JSON.stringify({ day: today, n: badN })); } catch (eW) {}
 if (window.__syscheckAlertChanged) window.__syscheckAlertChanged(); /* 通知信息中心刷新红点 */
 }
 }).catch(function () {});
 }, 8000);
 }
 } /* end super-only autocheck */
 } catch (eA) { if (window.__silent) window.__silent(eA); }
 return;
 }
 setTimeout(wait, 300);
 })();
})();
