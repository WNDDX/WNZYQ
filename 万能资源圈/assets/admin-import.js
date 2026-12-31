(function () {
'use strict';
var NS = 'urn:schemas-microsoft-com:office:spreadsheet';
function __phSkel(n, cls) {
var cnt = n || 4;
var rows = '';
for (var i = 0; i < cnt; i++) {
var w = i % 3 === 0 ? '58%' : (i % 3 === 1 ? '92%' : '76%');
rows += '<div class="sk-line" style="height:13px;width:' + w + ';margin:9px 0"></div>';
}
return '<div class="' + (cls || 'extc-loading') + '" aria-busy="true"><div class="skel" aria-hidden="true">' + rows + '</div></div>';
}
var esc = window.escapeHtml || function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
function __failRetryHTML(msg) {
return '<div class="imp-err">' + esc(msg) + ' <button type="button" class="row-btn" data-retry="1" style="margin-left:8px">重试</button></div>';
}
function __bindRetry(box, fn) {
try { var b = box && box.querySelector('[data-retry="1"]'); if (b) b.addEventListener('click', fn); } catch (e) {}
}
function __modalUiGet(k) {
try {
var all = JSON.parse(sessionStorage.getItem('wnzyq_modal_ui') || '{}') || {};
var seg = all && (typeof all === 'object') ? all[k] : null;
return (seg && typeof seg === 'object') ? seg : {};
} catch (e) { return {}; }
}
function __modalUiSave(k, patch) {
try {
var all = JSON.parse(sessionStorage.getItem('wnzyq_modal_ui') || '{}') || {};
if (!all || typeof all !== 'object') all = {};
var cur = (all[k] && typeof all[k] === 'object') ? all[k] : {};
for (var p in (patch || {})) { if (Object.prototype.hasOwnProperty.call(patch, p)) cur[p] = patch[p]; }
all[k] = cur;
sessionStorage.setItem('wnzyq_modal_ui', JSON.stringify(all));
} catch (e2) { if (window.__silent) window.__silent(e2); }
}
function catOptions() {
var cats = (window.state && state.categories) || [];
return cats.map(function (c) { return c.name; });
}
var __crcT = (function () { var t = [], n, k, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) { c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); } t[n] = c >>> 0; } return t; })();
function __crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) { c = __crcT[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); } return (c ^ 0xFFFFFFFF) >>> 0; }
function __u16(n) { return [n & 255, (n >>> 8) & 255]; }
function __u32(n) { return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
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
function __sheetXml(cfg) {
var hdr = cfg.headerRows == null ? 1 : cfg.headerRows;
var cols = '';
if (cfg.widths && cfg.widths.length) {
cols = '<cols>' + cfg.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
}
var rowsXml = cfg.rows.map(function (r, ri) {
var cells = r.map(function (v, ci) {
var ref = __colName(ci) + (ri + 1);
var st = ri < hdr ? 1 : 2;
if (v === '' || v == null) return '<c r="' + ref + '" s="' + st + '"/>';
return '<c r="' + ref + '" s="' + st + '" t="inlineStr"><is><t xml:space="preserve">' + esc(String(v)) + '</t></is></c>';
}).join('');
return '<row r="' + (ri + 1) + '"' + (ri < hdr ? ' ht="26" customHeight="1"' : '') + '>' + cells + '</row>';
}).join('');
var dv = '';
if (cfg.dv && cfg.dv.length) {
dv = '<dataValidations count="' + cfg.dv.length + '">' + cfg.dv.map(function (d) {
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
window.__parseAnySheet = function (buf) {
return parseXlsx(buf, true).then(function (book) {
var best = null;
Object.keys(book || {}).forEach(function (name) {
var rs = book[name] || [];
if (!rs.length) return;
if (!best || rs.length > best.rows.length) best = { name: name, rows: rs };
});
if (!best) return [];
var rows = best.rows.filter(function (r) { return r && r.join('').trim(); });
if (!rows.length) return [];
var hi = -1;
for (var i = 0; i < Math.min(6, rows.length); i++) {
var line = rows[i].join('|');
if (/标题|名称|商品|产品|套餐/.test(line) && /图|链接|地址|url|备注|价格|id/i.test(line)) { hi = i; break; }
if (/标题|名称/.test(line) && rows[i].filter(Boolean).length >= 2) { hi = i; break; }
}
if (hi < 0) hi = 0;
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
try { window.__lastSheet = { sheet: best.name, head: head, iT: iT, iC: iC, iU: iU, hi: hi, sample: out.slice(0, 3) }; } catch (e0) {}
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
function buildTemplate() {
var opts = catOptions().filter(Boolean);
if (!opts.length) opts = ['（请先在【分类管理】中新增分类）'];
var lastOpt = opts.length + 1;
var CAT_DV = '分类选项';
var LV_DV = '分类级别选项';
var ST_DV = '显示状态选项';
var OPT_NAMES = [
{ name: '分类选项', ref: '选项!$A$2:$A$' + lastOpt },
{ name: '分类级别选项', ref: '选项!$B$2:$B$3' },
{ name: '显示状态选项', ref: '选项!$C$2:$C$3' },
{ name: '时间选项', ref: '选项!$D$2:$D$9' }
];
var ROWSN = 30;
var d2 = new Date(), pd = function (n) { return n < 10 ? '0' + n : '' + n; };
var fname = '' + d2.getFullYear() + pd(d2.getMonth() + 1) + pd(d2.getDate()) + '-' + pd(d2.getHours()) + pd(d2.getMinutes()) + '-导入模板.xlsx';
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
function download(name, content) { try { window.__tplName = name; } catch (e0) {}
var blob = new Blob(['\ufeff' + content], { type: 'application/vnd.ms-excel;charset=utf-8' });
var a = document.createElement('a');
a.href = URL.createObjectURL(blob); a.download = name;
document.body.appendChild(a); a.click(); a.remove();
setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
}
function parseWorkbook(text) {
var doc = new DOMParser().parseFromString(text, 'text/xml');
var out = {};
Array.prototype.forEach.call(doc.getElementsByTagName('Worksheet'), function (ws) {
var name = ws.getAttribute('ss:Name') || ws.getAttribute('name') || '';
var rows = [];
var table = ws.getElementsByTagName('Table')[0];
if (!table) { out[name] = rows; return; }
Array.prototype.forEach.call(table.getElementsByTagName('Row'), function (row, ri) {
if (ri === 0) return;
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
var PRICE_RE = /^(\d+(\.\d*)?|\.\d+)$/;
function priceCheck(v) {
var s = String(v == null ? '' : v).trim();
if (!s) return { ok: true, val: 0, raw: s };
if (!PRICE_RE.test(s)) return { ok: false, val: 0, raw: s };
return { ok: true, val: Number(s) || 0, raw: s };
}
function preview(data) {
var lines = [];
var cats = catOptions();
var res = data['资源'] || [], cat = data['分类'] || [], ann = data['公告'] || [], vars = data['类型'] || [];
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
return { lines: lines, bad: bad, badRes: badRes, badCat: badCat, badVar: badVar, badAnn: badAnn, okCount: okRes + okVar + okCat + okAnn, '资源': res, '类型': vars, '分类': cat, '公告': ann };
}
function apiCall(path, opts) {
opts = opts || {};
if (!window.WNApi || !window.WNApi.request) {
return Promise.resolve({ ok: false, msg: '公共脚本未加载，请刷新页面重试' });
}
return window.WNApi.request('/api/' + path, {
method: opts.method || 'GET',
body: opts.body,
headers: { 'Content-Type': 'application/json' },
credentials: 'same-origin'
});
}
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
if (resRows.length || varRows.length) {
seq = seq.then(function () {
return apiCall('admin/products?page_size=0').then(function (x) {
((x && x.list) || []).forEach(learnProduct);
}).catch(function () {});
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
if (catIdByName[name]) { dupLine('分类【' + name + '】已存在，跳过'); return null; }
var pid = 0;
if (r[2]) { pid = catIdByName[r[2]] || 0; if (!pid) say('分类【' + name + '】：所属一级【' + r[2] + '】未找到，按一级导入'); }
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
seq = seq.then(function () {
if (titleId[title]) { dupLine('资源【' + title + '】已存在，跳过'); return null; }
return apiCall('admin/products', { method: 'POST', body: JSON.stringify({
bulkImport: 1,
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
varKeys[vk] = 1;
return apiCall('admin/batch', { method: 'POST', body: JSON.stringify({
action: 'import.variant',
productId: pid, name: vName, price: pc2.val, desc: r[3] || '',
resourceCode: String(r[4] || '').trim() === '●●●●' ? '' : String(r[4] || '').trim(),
resourceContent: r[5] || '', bindLimit: (function () { var _s = String(r[6] == null ? '' : r[6]).trim(); if (_s === '' || _s === '无上限' || _s === '不限' || Number(_s) === 0) return 0; var _n = Number(_s); return isFinite(_n) && _n >= 1 ? _n : 1; })(),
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
return window.bjNow().slice(5, 16);
}
function renderImpHist(host) {
if (!host) return;
var a = impHistRead();
var h = '<div class="imp-hist-h">导入历史，本机最近 10 次</div>';
if (!a.length) {
h += (window.__adminEmpty ? window.__adminEmpty('暂无导入记录') : '<div class="imp-hist-empty">暂无导入记录</div>');
} else {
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
var __st = window.__maskStash ? window.__maskStash.take('importMask') : null;
if (__st) { window.__maskStash.reopen(__st); return; }
var old = document.getElementById('importMask');
if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return;
if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'importMask';
mask.setAttribute('data-stash-node', '1');
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="批量导入"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">批量导入</h2><div class="form" id="impBody">' +
'<p class="imp-lead">先导入分类，再导资源</p>' +
'<button type="button" class="export-btn imp-tpl-btn" id="impTpl">下载模板</button>' +
'<div class="upfield imp-up" id="impUpField">' +
'<div class="upfield-pv" id="impUpPv" aria-hidden="true"></div>' +
'<div class="upfield-side">' +
'<input class="input upfield-url" id="impFileName" type="text" readonly value="" placeholder="未选择表格文件" aria-label="已选表格文件">' +
'<button type="button" class="btn-blue upfield-btn" id="impUploadBtn">上传表格</button>' +
'</div>' +
'<input type="file" id="impFile" accept=".xlsx,.xls,.xml" style="display:none">' +
'</div>' +
'<div id="impPrev" style="margin-top:10px"></div>' +
'<div class="imp-hist" id="impHist"></div></div>' +
'<div class="modal-footer"><button type="button" class="modal-close" data-x="1">关闭</button></div></div>';
document.body.appendChild(mask);
var __impPv0 = mask.querySelector('#impUpPv');
if (__impPv0 && window.__btnIcon) __impPv0.innerHTML = window.__btnIcon('list');
try { if (window.__autoDecorate) window.__autoDecorate(mask); } catch (eAD0) { if (window.__silent) window.__silent(eAD0); }
renderImpHist(mask.querySelector('#impHist'));
requestAnimationFrame(function () {
mask.classList.add('open');
try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {}
});
if (window.lockBodyScroll) window.lockBodyScroll(true);
mask.addEventListener('click', function (e) {
if (e.target === mask || e.target.closest('[data-x]')) {
var __drop = !!e.target.closest('[data-x]') && !window.__draftKeep;
if (window.__maskStash) window.__maskStash.closeOrStash(mask, __drop, '导入');
else { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
}
});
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
mask.querySelector('#impUploadBtn').addEventListener('click', function () { mask.querySelector('#impFile').click(); });
mask.querySelector('#impFile').addEventListener('change', function () {
var f = this.files && this.files[0];
if (!f) {
var nm0 = mask.querySelector('#impFileName'); if (nm0) { nm0.value = ''; nm0.title = ''; }
var pv0 = mask.querySelector('#impUpPv'); if (pv0) pv0.innerHTML = (window.__btnIcon ? window.__btnIcon('list') : '');
var pr0 = mask.querySelector('#impPrev'); if (pr0) pr0.innerHTML = '';
try { if (window.__upfieldSync) window.__upfieldSync(); } catch (e0) {}
return;
}
var fname = String(f.name || '');
(function () {
var sz = Number(f.size) || 0;
var szTxt = sz < 1024 ? (sz + ' B') : (sz < 1048576 ? ((sz / 1024).toFixed(0) + ' KB') : ((sz / 1048576).toFixed(1) + ' MB'));
var extTxt = (fname.split('.').pop() || '').toUpperCase().slice(0, 4) || '表格';
var nmEl = mask.querySelector('#impFileName');
if (nmEl) { nmEl.value = fname; nmEl.title = fname; }
var pvEl = mask.querySelector('#impUpPv');
if (pvEl) {
pvEl.innerHTML = (window.__btnIcon ? window.__btnIcon('list') : '') +
'<b class="imp-up-ext">' + esc(extTxt) + '</b><span class="imp-up-size">' + esc(szTxt) + '</span>';
}
})();
var rd = new FileReader();
rd.onload = function () {
var buf = rd.result, isZip = false;
try { var head = new Uint8Array(buf, 0, 4); isZip = head[0] === 0x50 && head[1] === 0x4B; } catch (eH) { isZip = false; }
var MSG_EMPTY = '文件是空的，没有可导入的数据';
var MSG_CORRUPT = '文件格式不对或已损坏，请用模板重新导出';
var MSG_JSON = '这是备份格式（JSON），不能直接导入。恢复备份请联系技术支持；日常批量导入请下载 Excel 模板。';
var showNote = function (msg) {
var box = mask.querySelector('#impPrev');
if (box) box.innerHTML = '<div class="imp-warn">' + esc(msg) + '</div>' +
'<button class="export-btn" id="impGo" style="width:100%" disabled>确认导入</button>';
if (window.showToast) window.showToast(msg, 'error');
};
var hasSheet = function (book) { return Object.keys(book || {}).length > 0; };
var rowCount = function (book) { var n = 0; Object.keys(book || {}).forEach(function (k) { n += (book[k] || []).length; }); return n; };
var doneParse = function (data) {
var pv = preview(data);
var body = mask.querySelector('#impPrev');
var total = (pv['资源'] || []).length + (pv['类型'] || []).length + (pv['分类'] || []).length + (pv['公告'] || []).length;
var headLine = '';
if (!total) headLine = '<div class="imp-warn">文件里没有可导入的行，请按模板填写后重新导出</div>';
else if (total && pv.okCount === 0) headLine = '<div class="imp-warn">' + (total > 1 ? total + ' 行全部有问题' : '这一行有问题') + '（明细见下），没有可导入的数据</div>';
body.innerHTML = headLine + '<div class="imp-log">' + esc(pv.lines.join('\n')) + '</div>' +
'<button class="export-btn" id="impGo" style="width:100%"' + (total ? '' : ' disabled') + '>确认导入</button>';
body.querySelector('#impGo').addEventListener('click', function () {
if (window.__btnBusy) window.__btnBusy(this);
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
sum2.textContent = '导入中断，请重试';
live.appendChild(sum2);
if (window.showToast) window.showToast('导入中断，请重试', 'error');
});
});
};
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
if (/^\s*[{[]/.test(text)) { showNote(MSG_JSON); return; }
if (text.indexOf('<') < 0) { showNote(MSG_CORRUPT); return; }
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
function __paintStorageLine(mask) {
try {
var el = mask && mask.querySelector ? mask.querySelector('#chkStor') : null;
if (!el) return;
var D1_TOTAL = 500 * 1024 * 1024;
var mb = function (n) { var v = Number(n) || 0; return (v / 1048576).toFixed(1) + ' MB'; };
var paint = function (txt, tone) {
try { el.className = 'chk-stor' + (tone ? ' ' + tone : ''); el.textContent = txt; el.hidden = false; } catch (e0) {}
};
apiCall('admin/info').then(function (res) {
if (!document.body || !document.body.contains(mask)) return;
if (!res || res.ok === false) { try { el.hidden = true; } catch (e1) {} return; }
var a = res.storage_alert || null;
var r = res.storage_report || null;
if (!a && !r) { paint('暂无存储报告（等下一次清理生成）', ''); return; }
var d1 = (a && Number(a.d1Bytes)) || (r && Number(r.estBytes)) || 0;
var pct = (a && isFinite(Number(a.pct))) ? Number(a.pct) : (Math.round(d1 / D1_TOTAL * 1000) / 10);
var warn = (a && Number(a.warnBytes)) ? Math.round(Number(a.warnBytes) / D1_TOTAL * 100) : 70;
var crit = (a && Number(a.critBytes)) ? Math.round(Number(a.critBytes) / D1_TOTAL * 100) : 85;
var line = '存储水位：D1 估算 ' + pct + '%（' + mb(d1) + ' / 500MB）｜提醒 ' + warn + '% / 严重 ' + crit + '%';
var lv = a && a.level;
if (lv === 'warn' || lv === 'crit') line += ' ⚠ 存储提醒：已达' + (lv === 'crit' ? '严重线' : '提醒线');
paint(line, lv === 'crit' ? 'is-crit' : (lv === 'warn' ? 'is-warn' : ''));
}).catch(function () { try { el.hidden = true; } catch (e2) {} });
} catch (e) { if (window.__silent) window.__silent(e); }
}
function sysCheck(silent) {
return new Promise(function (resolve) {
var products = (window.state && state.products) || [];
if (!products.length) { if (!silent && window.showToast) window.showToast('当前没有资源可检查', 'info'); resolve(null); return; }
var _shell = null;
if (!silent) {
var _old = document.getElementById('sysCheckMask'); if (_old) _old.remove();
_shell = document.createElement('div');
_shell.className = 'modal-mask'; _shell.id = 'sysCheckMask';
_shell.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="系统体检"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">系统体检</h2>' +
'<div style="font-size: 14px;color:var(--text-light);margin:0 0 12px">正在检查图片和外链，最长约半分钟</div>' +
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
var _cov = p.img || '';
addImg(_cov, '封面', 'img', -1);
(p.coverImages || []).forEach(function (u, i) {
if (!u) return;
if (u === _cov) return;
addImg(u, '封面组', 'cover_images', i);
});
(p.detailImages || []).forEach(function (u, i) { addImg(u, '详情图', 'detail_images', i); });
});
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
if (!imgs.length && !links.length) { var _eS = document.getElementById('sysCheckMask'); if (_eS) _eS.remove(); if (!silent && window.showToast) window.showToast('没有可检查的内容', 'info'); resolve(null); return; }
if (!silent && window.showToast) window.showToast('系统体检中：图片 ' + imgs.length + ' 张，外链 ' + links.length + ' 条', 'info');
var refMap = {};
imgs.forEach(function (it) { (refMap[it.src] = refMap[it.src] || []).push(it); });
var testList = Object.keys(refMap).map(function (src) { return { src: src, refs: refMap[src] }; });
var broken = [], oversize = [], done = 0, total = testList.length;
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
var imgDone = new Promise(function (res) { window.__sysImgFinish = res; });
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
var done2 = 0;
var finish2 = function () { done2++; };
testList.forEach(function (it) {
var im = new Image();
var fin = function (ok) { done++; if (!ok) broken.push(it); __tickProg(); finish(); };
im.onload = function () { fin(true); };
im.onerror = function () { fin(false); };
setTimeout(function () { if (!im.complete) fin(false); }, 8000);
im.src = window.__imgSrcProxy ? window.__imgSrcProxy(it.src) : it.src;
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
var dups = testList.filter(function (t) { return t.refs.length > 1; });
var envJobs = [
fetch('/api/health', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (h) {
return { name: '后端连通', ok: !!(h && h.ok && h.ready), detail: (h && h.ready) ? '数据库就绪' : ((h && h.msg) || '未就绪（首次部署请先初始化）') };
}).catch(function () { return { name: '后端连通', ok: false, detail: '接口不通' }; }),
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
fetch('/api/admin/stats?days=2', { cache: 'no-store', credentials: 'include' }).then(function (r) { return r.json(); }).then(function (j) {
var n = (j && j.overview) ? j.overview.favorites : undefined;
if (n === undefined || n === null) return { name: '收藏埋点', ok: false, detail: '接口未返回 favorites 字段（埋点链路可能未生效）' };
return { name: '收藏埋点', ok: true, detail: '通道正常，近 2 天上报 ' + Number(n) + ' 条' };
}).catch(function () { return { name: '收藏埋点', ok: false, detail: '统计接口不通' }; })
];
Promise.all(envJobs).then(function (env) {
var R0 = { totalImgs: imgs.length, testList: testList, broken: broken, dups: dups, links: links, oversize: oversize, env: env };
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
function sysAlertCount(R0) {
return (R0.broken || []).length + (R0.oversize || []).length + (R0.links || []).filter(function (L) { return L.ok === false; }).length + (R0.env || []).filter(function (e) { return !e.ok; }).length;
}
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
im.src = window.__imgSrcProxy ? window.__imgSrcProxy(src) : src;
});
});
}
function replaceOversize(it, btn) {
if (btn) { if (window.__btnBusy) window.__btnBusy(btn); }
compressBlob(it.src).then(function (nb) {
if (!window.__uploadToBucket) throw new Error('上传组件未就绪');
var fname = 'c' + Date.now() + (/png/i.test(nb.type) ? '.png' : '.jpg');
return window.__uploadToBucket(new File([nb], fname, { type: nb.type }));
}).then(function (newUrl) {
if (!newUrl) throw new Error('上传失败');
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
var row = btn && btn.closest('[data-osidx]');
if (row) renderOversizeRowState(row, it);
if (btn) { if (window.__btnIdle) window.__btnIdle(btn); }
}).catch(function (e) {
if (window.showToast) window.showToast('替换失败：' + (e.message || '未知错误'), 'error');
if (btn) { if (window.__btnIdle) window.__btnIdle(btn); }
});
}
function restoreOversize(it, btn) {
if (btn) { if (window.__btnBusy) window.__btnBusy(btn); }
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
if (btn) { if (window.__btnIdle) window.__btnIdle(btn); }
}).catch(function () { if (window.showToast) window.showToast('恢复失败', 'error'); if (btn) { if (window.__btnIdle) window.__btnIdle(btn); } });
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
function renderSysResult(R0) {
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
var uncheckedLinks = (R0.links || []).filter(function (L) { return L.ok === null; }).length;
var linkRows = badLinks.map(function (L) {
return '<div class="chk-row">' +
'<span class="chk-thumb chk-thumb-bad">⚠</span>' +
'<span class="chk-main"><b>' + esc(L.where) + '</b><span class="chk-sub">' + esc(L.href) + '</span></span>' +
(L.pid ? '<button type="button" class="btn-blue btn-inline-pd" data-goto-pid="' + esc(String(L.pid)) + '">去处理</button>' : '') + '</div>';
});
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
var _prevMask = document.getElementById('sysCheckMask');
var _wasClosed = !!window.__chkClosedEarly || !!(_prevMask && (_prevMask.dataset.userClosed === '1' || !_prevMask.classList.contains('open')));
window.__chkClosedEarly = false;
if (_wasClosed) {
var _m0 = document.getElementById('sysCheckMask'); if (_m0) _m0.remove(); return; }
mask.className = 'modal-mask'; mask.id = 'sysCheckMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="系统体检"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">系统体检</h2>' +
'<div class="chk-sum">' + chips + '</div>' +
'<div class="chk-stor" id="chkStor" hidden></div>' +
'<div class="chk-scroll">' + body + '</div></div>';
document.body.appendChild(mask);
__paintStorageLine(mask);
requestAnimationFrame(function () {
mask.classList.add('open');
try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {}
});
var __chkPage = {};
var bindOsRows = function () {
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
Array.prototype.forEach.call(holder.querySelectorAll('img.chk-thumb'), function (im) {
im.addEventListener('error', function () { this.style.visibility = 'hidden'; });
});
};
['env', 'broken', 'dups', 'links', 'os'].forEach(paintChk);
mask.addEventListener('click', function (e) {
var go = e.target.closest && e.target.closest('[data-goto-pid]');
if (go) { gotoEditProduct(go.getAttribute('data-goto-pid')); return; }
if (e.target === mask || e.target.closest('[data-x]')) { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
});
}
function gotoEditProduct(pid) {
if (!pid) return;
if (typeof window.__openEdit !== 'function') { if (window.showToast) window.showToast('请稍后重试', 'error'); return; }
fetch('/api/admin/products/' + encodeURIComponent(pid), { credentials: 'include' })
.then(function (r) { return r.json(); })
.then(function (j) {
if (!j || !j.ok || !j.product) { if (window.showToast) window.showToast((j && j.msg) || '这条资源取不到（可能已删除）', 'error'); return; }
window.__openEdit(j.product);
})
.catch(function () { if (window.showToast) window.showToast('打开失败，请重试', 'error'); });
}
function usersCall(method, body, done, fail, urlOverride) { fetch(urlOverride || '/api/admin/users', { method: method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
.then(function (r) { return r.json(); })
.then(function (x) { if (x && x.ok) { if (done) done(x); } else { if (window.showToast) window.showToast((x && x.msg) || '操作失败', 'error'); if (fail) fail(x); } })
.catch(function () { if (window.showToast) window.showToast(window.T('netFail'), 'error'); if (fail) fail(); });
}
function usAsk(title, msg, opts, onOk) {
opts = opts || {};
var old = document.getElementById('usAskMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var m = document.createElement('div');
m.className = 'modal-mask'; m.id = 'usAskMask';
m.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" style="max-width:var(--modal-w-md)">'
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
var btn = this; if (window.__btnBusy) window.__btnBusy(btn);
onOk(String(v).trim(), function () { close(); }, function () { if (window.__btnIdle) window.__btnIdle(btn); });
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
var warn = (subtree > 0)
? '该账号下有 <b>' + subtree + '</b> 个下级账号，删除后它们会<b>上移到当前账号名下</b>，照常可以登录（不会失效）。'
: '删除后该账号立即无法登录，其新增的内容按分类范围保留。';
usAsk('删除账号', '确认删除【' + esc(u.username) + '】？<br>' + warn +
'<br>账号会进入<b>回收站点</b>保留 60 天，期间可以恢复。', { okText: '删除' }, function (v, done, fail) {
usersCall('DELETE', null, function () { if (window.showToast) window.showToast('已移入回收站点', 'success'); done(); renderUsersList(); }, fail, '/api/admin/users?id=' + u.id);
});
}
function openUsers() {
try { if (window.loadCategories) window.loadCategories(true); } catch (e) {}
var old = document.getElementById('usersMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'usersMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="账号管理"><button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>' +
'<h2 class="modal-title">账号管理</h2><div class="form" id="usBody">' +
'<div style="padding:10px 0">' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '</div></div></div>' ;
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
var PERM_GROUPS = ['products', 'cats', 'ann', 'batch', 'data', 'info', 'external', 'account', 'settings', 'system', 'danger'];
var PERM_SCOPE_KEYS = { users: 1, catsScope: 1, codeScope: 1, annScope: 1 };
function permSummary(raw) {
var p = {};
try { p = typeof raw === 'string' ? (JSON.parse(raw || '{}') || {}) : (raw || {}); } catch (e) { p = {}; }
if (!p || typeof p !== 'object' || Array.isArray(p)) p = {};
var LABEL = window.__permLabel || {};
var items = [], seen = {};
var pushGroup = function (g) {
var v = p[g];
if (!v || typeof v !== 'object' || Array.isArray(v)) return;
seen[g] = 1;
Object.keys(v).forEach(function (k) {
if (!v[k]) return;
var key = g + '.' + k;
items.push({ key: key, name: LABEL[key] || key });
});
};
PERM_GROUPS.forEach(pushGroup);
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
try { window.__usReload = renderUsersList; } catch (eReloadUs) {}
window.__usTagsOpen = window.__usTagsOpen || {};
function __usUiLoad() {
if (window.__usUiLoaded) return;
window.__usUiLoaded = true;
try {
var seg = __modalUiGet('users') || {};
window.__usCollapsed = window.__usCollapsed || {};
if (Array.isArray(seg.expanded)) seg.expanded.forEach(function (x) { var n = Number(x); if (!isNaN(n)) window.__usCollapsed[n] = false; });
if (Array.isArray(seg.tagsOpen)) seg.tagsOpen.forEach(function (x) { var n = Number(x); if (!isNaN(n)) window.__usTagsOpen[n] = 1; });
if (seg.page) window.__usPage = Math.max(1, Number(seg.page) || 1);
} catch (e) {}
}
function __usUiPersist() {
try {
var ex = [], tg = [];
var col = window.__usCollapsed || {};
Object.keys(col).forEach(function (k) { if (col[k] === false) ex.push(Number(k)); });
var tops = window.__usTagsOpen || {};
Object.keys(tops).forEach(function (k) { if (tops[k]) tg.push(Number(k)); });
__modalUiSave('users', { expanded: ex, tagsOpen: tg, page: Math.max(1, Number(window.__usPage) || 1) });
} catch (e) {}
}
function renderUsersList() {
var body = document.getElementById('usBody'); if (!body) return;
fetch('/api/admin/users', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
if (!x || !x.ok) { body.innerHTML = __failRetryHTML((x && x.msg) || '加载失败'); __bindRetry(body, function () { renderUsersList(); }); return; }
var me = x.me || {}; window.__usMe = me; window.__usList = x.list || [];
var isSuper = me.role === 'super';
var list = window.__usList;
var __usBarHtml = function () {
return '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
+ '<button type="button" class="btn-blue btn-inline-pd" id="usAdd" data-perm="account.add">新增账号</button>'
+ '<span class="pm-hint" style="margin:0">子账号只能挂在当前账号名下</span></div>';
};
if (!list.length) {
var __usEmptyHint = (!window.__permCan || window.__permCan('account.add'))
? '点【新增账号】创建一个'
: '当前账号不能新增，请找有权限的账号';
body.innerHTML = __usBarHtml() + (window.__adminEmpty ? window.__adminEmpty('还没有子账号', __usEmptyHint) : '还没有子账号');
var __usAdd0 = body.querySelector('#usAdd');
if (__usAdd0) __usAdd0.addEventListener('click', function () { usersForm(null); });
try { if (window.__applyPermUI) window.__applyPermUI(); } catch (ePB0) { if (window.__silent) window.__silent(ePB0); }
return;
}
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
__usUiLoad();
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
var collapsed = hasKids ? (window.__usCollapsed[u.id] !== false) : false;
var isMe = u.username === me.username;
var canManage = isSuper || Number(u.parentId) === Number(me.id);
var ops = canManage && !isMe ? '<button type="button" class="row-btn" data-perm="account.edit" data-ua="edit" data-id="' + u.id + '">编辑</button>'
+ '<button type="button" class="row-btn" data-perm="account.pwd" data-ua="pwd" data-id="' + u.id + '">改密</button>'
+ '<button type="button" class="row-btn" data-perm="account.status" data-ua="status" data-id="' + u.id + '" data-st="' + (u.status ? 0 : 1) + '">' + (u.status ? '冻结' : '解冻') + '</button>'
+ '<button type="button" class="row-btn danger" data-perm="account.del" data-ua="del" data-id="' + u.id + '" data-n="' + (u.childrenCount || 0) + '" data-nsub="' + (u.subtreeCount || 0) + '">删除</button>' : '';
var __pm = permSummary(u.perms);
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
__roleTitle = __pm.items.map(function (it) { return it.name; }).join('\n')
+ (__pm.scopes.length ? ('\n' + __pm.scopes.join('\n')) : '');
} else {
__roleText = '无权限';
__roleTitle = '这个账号没有任何权限\n登录后看不到任何功能\n请联系管理员开通';
}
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
var foldHtml = '<button type="button" class="u-fold' + (hasKids ? '' : ' is-leaf') + (collapsed ? ' collapsed' : '') + '" data-fold="' + u.id + '" aria-label="展开或收起" aria-expanded="' + (hasKids ? (collapsed ? 'false' : 'true') : 'false') + '"><svg class="toggle-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg></button>';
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
body.innerHTML = __usBarHtml()
+ '<div class="u-tree">' + rows + '</div>'
+ (__usTotal > __usSize ? '<div class="uni-pager" id="usPager"></div>' : '');
try {
var __uaIco = { edit: 'edit', pwd: 'key', status: '', del: 'del' };
Array.prototype.forEach.call(body.querySelectorAll('.u-row .u-ops [data-ua]'), function (b) {
if (b.querySelector('.btn-ico')) return;
var ua = b.getAttribute('data-ua') || '';
var ic = ua === 'status' ? (b.getAttribute('data-st') === '1' ? 'show' : 'hide') : (__uaIco[ua] || '');
if (ic && window.__decorateBtn) window.__decorateBtn(b, ic);
});
} catch (eUI) { if (window.__silent) window.__silent(eUI); }
try { if (window.__autoDecorate) window.__autoDecorate(body); } catch (eADec) { if (window.__silent) window.__silent(eADec); }
try {
var __ub = document.getElementById('usBody');
if (__ub && !__ub.__permOb) {
__ub.__permOb = new MutationObserver(function () { try { if (window.__applyPermUI) window.__applyPermUI(); } catch (e0) {} });
__ub.__permOb.observe(__ub, { childList: true, subtree: true });
}
} catch (ePA) { if (window.__silent) window.__silent(ePA); }
try { if (window.__applyPermUI) window.__applyPermUI(); } catch (ePB) { if (window.__silent) window.__silent(ePB); }
(function () {
var pg = document.getElementById('usPager');
if (pg && window.buildUniPager) {
window.buildUniPager(pg, {
page: __usPage, totalPages: __usPages, total: __usTotal, unit: '个',
onPage: function (p8) { window.__usPage = p8; __usUiPersist(); renderUsersList(); }
});
}
})();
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
window.__usCollapsed[id] = !wasCollapsed; __usUiPersist();
this.classList.toggle('collapsed', !wasCollapsed);
this.setAttribute('aria-expanded', wasCollapsed ? 'true' : 'false');
applyFold();
});
});
applyFold();
body.querySelectorAll('.u-tags-box').forEach(function (bx) {
var tg = bx.querySelector('.u-tags');
if (tg && tg.scrollHeight <= 24) {
bx.classList.remove('is-clipped');
var f0 = bx.querySelector('.u-tagfold');
if (f0) f0.classList.add('is-leaf');
}
var _tbId = Number(bx.getAttribute('data-tagbox'));
if (_tbId && window.__usTagsOpen[_tbId]) {
bx.classList.remove('is-clipped');
var f1 = bx.querySelector('.u-tagfold');
if (f1) { f1.classList.add('open'); f1.setAttribute('aria-expanded', 'true'); }
}
});
body.querySelectorAll('[data-tagfold]').forEach(function (b) {
b.addEventListener('click', function (ev) {
ev.stopPropagation();
var box = this.parentNode;
var tg = box ? box.querySelector('.u-tags') : null;
var clipped = !(box && box.classList.contains('is-clipped'));
this.classList.toggle('open', !clipped);
this.setAttribute('aria-expanded', clipped ? 'false' : 'true');
try { var _tgId = Number(this.getAttribute('data-tagfold')); if (!isNaN(_tgId)) { if (!clipped) window.__usTagsOpen[_tgId] = 1; else delete window.__usTagsOpen[_tgId]; __usUiPersist(); } } catch (eTG) {}
if (tg && window.__foldAnim) {
var _tagCloseH = 0;
try {
var _tfc2 = tg.querySelector('.u-tag');
var _tfh2 = 0;
if (_tfc2) {
try { _tfh2 = parseFloat(getComputedStyle(_tfc2).height) || 0; } catch (eH6) { _tfh2 = 0; }
if (!(_tfh2 > 0)) _tfh2 = _tfc2.offsetHeight || 0;
}
if (_tfh2 > 0) _tagCloseH = Math.ceil(_tfh2) + 1;
} catch (eTH) { _tagCloseH = 0; }
if (!_tagCloseH || _tagCloseH < 12) _tagCloseH = 22;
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
body.innerHTML = __failRetryHTML('网络没连上，稍后再试');
__bindRetry(body, function () { renderUsersList(); });
});
}
var PM_GROUPS = [
{ t: '资源管理', k: 'products', items: [['view', '查看资源'], ['add', '新增资源'], ['del', '删除资源'], ['edit', '编辑资源', [['price', '修改价格'], ['online', '上架/下架'], ['moveCat', '移动分类']]], ['restore', '恢复回收站点'], ['purge', '彻底删除'], ['code', '资源码与发码'], ['bind', '绑定设备']] },
{ t: '分类管理', k: 'cats', items: [['view', '查看分类'], ['add', '新增分类'], ['del', '删除分类'], ['edit', '编辑分类', [['sort', '拖动排序']]]] },
{ t: '公告', k: 'ann', items: [['view', '查看公告'], ['add', '发布公告'], ['del', '删除公告'], ['edit', '编辑公告', [['hide', '显示与隐藏']]]] },
{ t: '批量操作', k: 'batch', items: [['import', '批量导入'], ['price', '批量修改价格'], ['online', '批量上架/下架'], ['del', '批量删除']] },
{ t: '数据统计', k: 'data', items: [['export', '导出数据'], ['stats', '查看总量', [['detail', '查看明细'], ['ip', '查看访客IP']]]] },
{ t: '资源采集', k: 'external', items: [['view', '打开采集'], ['add', '添加平台'], ['edit', '编辑资源与平台'], ['del', '删除资源与平台'], ['fetch', '采集与上架'], ['probe', '试采地址'], ['platform', '平台设置']] },
{ t: '账号管理', k: 'account', items: [['view', '查看账号'], ['add', '新增账号'], ['edit', '编辑账号与权限'], ['pwd', '重置密码'], ['status', '停用与启用'], ['sub', '管理下级'], ['del', '删除账号']] },
{ t: '系统维护', k: 'system', items: [['logs', '操作日志'], ['vitals', '性能实测'], ['err', '前端报错']] },
{ t: '备份与恢复', k: 'danger', items: [['recycle', '回收站点'], ['clear', '清空数据']] },
{ t: '平台设置', k: 'settings', items: [['ann', '公告设置'], ['contact', '客服与二维码'], ['mode', '公告显示方式']] }
];
function usersForm(u) {
var isEdit = !!(u && u.id);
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
mask.setAttribute('data-stash-node', '1');
var secHtml = PM_GROUPS.map(function (g) {
var __onOf = function (key) {
return isEdit ? gval(g.k, key) : (g.k === 'products' && key === 'view') || (g.k === 'cats' && key === 'view') || (g.k === 'ann' && key === 'view');
};
var __box = function (key, label, cls, parentKey) {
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
+ '<button type="button" class="pm-all" data-all="' + g.k + '" aria-label="全选本组权限" aria-pressed="false">全选</button></div>'
+ __blocks.join('') + '</div>';
}).join('');
secHtml += '<div class="pm-sec"><div class="pm-sec-hd"><b>其它</b></div><div class="pm-grid">'
+ '<label class="pm-chk"><input type="checkbox" data-pa="info" data-pk="view"' + (isEdit ? (gval('info', 'view') ? ' checked' : '') : ' checked') + '><span>信息</span></label>'
+ '<label class="pm-chk"><input type="checkbox" data-pa="users" data-pk="_"' + (isEdit && perms.users ? ' checked' : '') + '><span>管理下级账号</span></label>'
+ '</div></div>';
var catHtml = (function () {
if (!cats.length) return '<span class="pm-hint">暂无分类</span>';
var isOn = function (c) { return Array.isArray(catsScope) ? catsScope.indexOf(Number(c.id)) !== -1 : false; };
var tops = cats.filter(function (c) { return !Number(c.parent_id || 0); });
var kidsOf = function (id) { return cats.filter(function (c) { return Number(c.parent_id || 0) === Number(id); }); };
if (!tops.length) tops = cats.slice();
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
var tplHtml = '';
var scopeHtml = '<div class="pm-sec"><div class="pm-sec-hd"><b>数据范围（能碰哪些分类）</b></div>'
+ '<div class="pm-grid" style="grid-template-columns:1fr">'
+ '<label class="pm-chk"><input type="radio" name="ufScope" value="all"' + (catsScope === 'all' ? ' checked' : '') + '><span>全部分类（勾选此项后无需再选择下级）</span></label>'
+ '<label class="pm-chk"><input type="radio" name="ufScope" value="pick"' + (catsScope !== 'all' ? ' checked' : '') + '><span>只给下面勾选的分类（别的分类看不见也动不了）</span></label>'
+ '</div><p class="pm-hint" id="ufScopeNote">不选任何分类＝该账号看不到资源</p>'
+ '<div class="pm-chips" id="ufCatChips">' + catHtml + '</div></div>';
var codeHtml = '<div class="pm-sec"><div class="pm-sec-hd"><b>资源码可见</b></div><div class="pm-grid" style="grid-template-columns:1fr">'
+ '<label class="pm-chk"><input type="radio" name="ufCode" value="own"' + (codeScope === 'own' ? ' checked' : '') + '><span>只看自己新增的</span></label>'
+ '<label class="pm-chk"><input type="radio" name="ufCode" value="scoped"' + (codeScope === 'scoped' ? ' checked' : '') + '><span>范围内资源的都能看</span></label>'
+ '<label class="pm-chk"><input type="radio" name="ufCode" value="all"' + (codeScope === 'all' ? ' checked' : '') + '><span>全部都能看</span></label>'
+ '</div></div>';
var annHtml = '<div class="pm-sec" id="ufAnnSec"><div class="pm-sec-hd"><b>公告范围（能改哪些公告）</b></div>'
+ '<div class="pm-grid" style="grid-template-columns:1fr">'
+ '<label class="pm-chk"><input type="radio" name="ufAnn" value="all"' + (annScope === 'all' ? ' checked' : '') + '><span>全部公告</span></label>'
+ '<label class="pm-chk"><input type="radio" name="ufAnn" value="pick"' + (annScope !== 'all' ? ' checked' : '') + '><span>只能改下面勾选的公告</span></label>'
+ '</div><div class="pm-chips" id="ufAnnChips" aria-busy="true" aria-hidden="true"><span class="skel" style="display:inline-block"><span class="sk-line" style="display:inline-block;width:96px;height:14px;margin:0;border-radius:999px"></span></span></div></div>';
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
if (__selfTree[xid]) return;
var xpid = Number(x.parentId || 0);
if (xpid && !usAll.some(function (z) { return Number(z.id) === xpid && !__selfTree[Number(z.id)]; })) xpid = 0;
parentOpts += '<option value="' + xid + '" data-parent="' + xpid + '"' + (isEdit && Number(u.parentId) === xid ? ' selected' : '') + '>' + esc(x.username) + (x.note ? '（' + esc(x.note) + '）' : '') + '</option>';
});
}
setTimeout(function () { try { if (window.__wrapSelects) window.__wrapSelects(mask); } catch (e) {} }, 30);
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="子账号编辑">'
+ '<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button>'
+ '<h2 class="modal-title" style="margin-bottom:10px">' + (isEdit ? '编辑账号：' + esc(u.username) : '新增账号') + '</h2>'
+ '<div class="form usf-body" id="usFormBody">'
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
if (e.target === mask || e.target.closest('[data-x]')) {
var __drop = !!e.target.closest('[data-x]') && !window.__draftKeep;
if (window.__maskStash) window.__maskStash.closeOrStash(mask, __drop, '账号填写的内容', __ufKey);
else { mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
}
});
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
__syncAllLabels();
});
});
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
mask.addEventListener('change', function (e) {
var t = e.target;
if (!t || !t.getAttribute) return;
var grp = t.getAttribute('data-pa');
if (!grp) return;
var pk = t.getAttribute('data-pk');
var pkey = t.getAttribute('data-parent');
if (pkey) {
if (t.checked) {
var par = mask.querySelector('[data-pa="' + grp + '"][data-pk="' + pkey + '"]');
if (par && !par.checked) { par.checked = true; try { par.dispatchEvent(new Event('change', { bubbles: true })); } catch (e1) {} }
}
} else if (!t.checked) {
var kidsOut = mask.querySelectorAll('[data-pa="' + grp + '"][data-parent="' + pk + '"]');
Array.prototype.forEach.call(kidsOut, function (c) {
if (c.checked) { c.checked = false; try { c.dispatchEvent(new Event('change', { bubbles: true })); } catch (e2) {} }
});
}
__syncAllLabels();
});
function __scopeLock(radioName, chipsId) {
var chips = mask.querySelector('#' + chipsId);
if (!chips) return;
var r = mask.querySelector('input[name="' + radioName + '"]:checked');
var isAll = !r || r.value === 'all';
chips.classList.toggle('is-off', isAll);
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
fetch('/api/admin/settings', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
var st = (x && x.settings) || {};
var arr = [];
try { arr = JSON.parse(st.announcements || '[]') || []; } catch (e) { arr = []; }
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
__scopeLock('ufAnn', 'ufAnnChips');
}).catch(function () {
var box = mask.querySelector('#ufAnnChips'); if (box) box.innerHTML = '<span class="pm-hint">公告读取失败</span>';
});
mask.querySelector('#ufSave').addEventListener('click', function () {
var pv = {};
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
var btn = this; if (window.__btnBusy) window.__btnBusy(btn);
var restore = function () { if (window.__btnIdle) window.__btnIdle(btn); };
if (isEdit) {
usersCall('PUT', { id: u.id, op: 'update', perms: pv, note: note }, function () {
if (window.showToast) window.showToast(window.T('saved'), 'success');
if (window.__maskStash) { try { delete window.__maskStash._box[__ufKey]; } catch (e) {} }
if (window.__btnIdle) window.__btnIdle(btn);
mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); renderUsersList();
}, restore);
} else {
var un = (mask.querySelector('#ufUser') || {}).value || '';
var pw = (mask.querySelector('#ufPwd') || {}).value || '';
var psel = mask.querySelector('#ufParent');
usersCall('POST', { username: un, password: pw, note: note, perms: pv, parentId: psel ? Number(psel.value) || 0 : 0 }, function () {
if (window.showToast) window.showToast('账号已创建', 'success');
if (window.__maskStash) { try { delete window.__maskStash._box[__ufKey]; } catch (e) {} }
if (window.__btnIdle) window.__btnIdle(btn);
mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); renderUsersList();
}, restore);
}
});
}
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
if (window.showToast) window.showToast(op === 'restore' ? '已恢复' : '已删除', 'success');
if (done) done();
} else if (window.showToast) window.showToast((x && x.msg) || '操作失败', 'error');
})
.catch(function () { if (window.showToast) window.showToast(window.T('netFail'), 'error'); });
}
function openRecycle() {
var old = document.getElementById('recycleMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'recycleMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="回收站点">' +
(window.__frag ? window.__frag.modalHead('回收站点') : '<button class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16"><use href="#wn-ico-x"/></svg></button><h2 class="modal-title">回收站点</h2>') +
'<div class="rc-tools"><label class="rc-all"><input type="checkbox" id="rcAll" aria-label="全选"> 全选</label><input class="input" id="rcQ" type="text" data-wn-search autocomplete="off" placeholder="搜索资源、分类或公告的名称"></div>' +
'<div class="batch-bar" id="rcBar"><span class="batch-count-label">已选 <b id="rcCount">0</b> 项</span>' +
'<div class="batch-group"><button type="button" class="batch-btn" id="rcRestoreAll">恢复选中</button>' +
'<button type="button" class="batch-btn danger" id="rcPurgeAll">彻底删除</button>' +
'<button type="button" class="batch-btn" id="rcClearSel">取消选中</button></div></div>' +
'<div class="form" id="rcBody">' +
'<p class="imp-lead">保留 60 天，到期清除</p>' +
'<div style="padding:10px 0">' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;margin-bottom:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '<div class="sk-line" style="height:34px;border-radius:8px;background:linear-gradient(90deg,var(--bg-light,#f5f7fa) 55%,var(--sk-hi,#e8eaef) 75%,var(--bg-light,#f5f7fa) 95%);background-size:200% 100%;animation:skShimmer var(--dur-shimmer) linear infinite"></div>' + '</div></div></div>' ;
document.body.appendChild(mask);
requestAnimationFrame(function () {
mask.classList.add('open');
try { var xb = mask.querySelector('[data-x]'); if (xb) xb.focus({ preventScroll: true }); } catch (eF) {}
});
if (window.lockBodyScroll) window.lockBodyScroll(true);
mask.addEventListener('click', function (e) {
if (e.target === mask || e.target.closest('[data-x]')) { try { if (RC) __rcUiSnap(); } catch (eRCS) {} mask.classList.remove('open'); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 200); }
});
var __rcUi = __modalUiGet('recycle');
var RC = { items: [], q: (typeof __rcUi.q === 'string') ? __rcUi.q.slice(0, 60) : '', onlyExpiring: !!__rcUi.onlyExpiring, page: Math.max(1, parseInt(__rcUi.page, 10) || 1), render: null, ready: false };
try { var _rcQInit = mask.querySelector('#rcQ'); if (_rcQInit && RC.q) _rcQInit.value = RC.q; } catch (eRUI) {}
function __rcUiSnap() { try { __modalUiSave('recycle', { q: RC.q, onlyExpiring: !!RC.onlyExpiring, page: Math.max(1, Number(RC.page) || 1) }); } catch (eRUS) {} }
var _rcQ = mask.querySelector('#rcQ');
if (_rcQ) _rcQ.addEventListener('input', function () {
RC.q = String(this.value || '').trim();
RC.page = 1;
__rcUiSnap();
if (RC.render) RC.render();
});
function __rcFail(bodyEl, msg) {
if (!bodyEl) return;
bodyEl.innerHTML = __failRetryHTML(msg);
__bindRetry(bodyEl, function () { if (window.__recycleReload) window.__recycleReload(); else __rcFetch(); });
if (window.__setBatchDisabled) window.__setBatchDisabled(mask.querySelector('#rcBar'), true);
}
function __rcApply(x) {
var body = mask.querySelector('#rcBody'); if (!body) return;
if (!x || !x.ok) { __rcFail(body, '服务器忙，稍后再试'); return; }
var _kindName = { product: '资源', category: '分类', ann: '公告', account: '账号' };
var _daysLeft = function (t) {
var d = new Date(String(t || '').replace('T', ' ').replace('Z', '').replace(' ', 'T') + 'Z');
if (isNaN(d.getTime())) return 99;
return Math.max(0, Math.ceil(60 - (Date.now() - d.getTime()) / 86400000));
};
RC.items = [];
(x.products || []).forEach(function (p) { RC.items.push({ kind: 'product', id: p.id, name: p.title || ('资源#' + p.id), t: p.deleted_at, fav: Number(p.favorites) || 0 }); });
(x.categories || []).forEach(function (c) { RC.items.push({ kind: 'category', id: c.id, name: c.name || ('分类#' + c.id), t: c.deleted_at }); });
(x.announcements || []).forEach(function (a) { RC.items.push({ kind: 'ann', id: a.id, name: a.title || '公告', t: a.deleted_at }); });
(x.accounts || []).forEach(function (u) { RC.items.push({ kind: 'account', id: u.id, name: u.username || ('账号#' + u.id), t: u.deleted_at, n: Number(u.product_count) || 0 }); });
RC.items.sort(function (a, b) { return (a.kind === 'account' ? 0 : 1) - (b.kind === 'account' ? 0 : 1); });
RC.ready = true;
var _rowHtml = function (it) {
var left = _daysLeft(it.t);
return '<div class="rc-row" data-kind="' + esc(String(it.kind || '')) + '">' +
'<input type="checkbox" class="rc-ck" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '" aria-label="选中" style="width:20px;height:20px;flex:0 0 20px;margin:0;accent-color:var(--blue1);cursor:pointer">' +
'<span class="rc-name">' + esc(it.name) + '<span class="rc-meta">' + fmtDelTime(it.t) + ' 删除' +
(left <= 7 ? '<i class="rc-warn">还剩 ' + left + ' 天</i>' : '') +
(it.kind === 'product' ? '<i class="rc-fav">收藏 ' + (it.fav || 0) + '</i>' : '') +
'</span></span>' +
'<button type="button" class="row-btn" data-rc="restore" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '">恢复</button>' +
'<button type="button" class="row-btn danger" data-rc="purge" data-kind="' + it.kind + '" data-id="' + esc(String(it.id)) + '">删除</button></div>';
};
RC.render = function () {
var bodyEl = mask.querySelector('#rcBody'); if (!bodyEl) return;
var lead = '<p class="imp-lead">保留 60 天，到期清除</p>';
if (!RC.items.length) {
bodyEl.innerHTML = lead + (window.__adminEmpty ? window.__adminEmpty('该站点暂无内容') : '该站点暂无内容');
if (typeof _syncSel === 'function') _syncSel();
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
? window.__adminEmpty('未找到相关内容')
: '<div class="extc-loading">未找到相关内容</div>');
var _sb0 = bodyEl.querySelector('#rcSoonBtn');
if (_sb0) _sb0.addEventListener('click', function () { RC.onlyExpiring = !RC.onlyExpiring; RC.page = 1; __rcUiSnap(); RC.render(); });
if (typeof _syncSel === 'function') _syncSel();
return;
}
var st = window.__slicePage(list, RC.page, window.LIST_PAGE_SIZE || 20);
RC.page = st.page;
var secHtml = '';
['account', 'product', 'category', 'ann'].forEach(function (k) {
var rows = st.items.filter(function (it) { return it.kind === k; });
if (!rows.length) return;
var totalK = list.filter(function (it) { return it.kind === k; }).length;
secHtml += '<div class="rc-sec"><b class="rc-sec-h">' + _kindName[k] + ' ' + totalK + '</b>' + rows.map(_rowHtml).join('') + '</div>';
});
bodyEl.innerHTML = lead + notice + secHtml + window.pagerBox('rcPager');
var _sb = bodyEl.querySelector('#rcSoonBtn');
if (_sb) _sb.addEventListener('click', function () { RC.onlyExpiring = !RC.onlyExpiring; RC.page = 1; __rcUiSnap(); RC.render(); });
var pgEl = bodyEl.querySelector('#rcPager');
if (pgEl && window.buildUniPager) {
window.buildUniPager(pgEl, {
page: st.page, totalPages: st.totalPages, total: st.total, unit: '项',
onPage: function (p5) { RC.page = p5; __rcUiSnap(); RC.render(); }
});
}
if (typeof _syncSel === 'function') _syncSel();
};
RC.render();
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
var none = on === 0;
['#rcRestoreAll', '#rcPurgeAll', '#rcClearSel'].forEach(function (sel) {
var b = mask.querySelector(sel);
if (!b) return;
b.disabled = none;
if (none) { b.setAttribute('aria-disabled', 'true'); b.title = '先勾选要处理的项'; }
else { b.removeAttribute('aria-disabled'); b.removeAttribute('title'); }
});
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
var _runBatch = function (op, label) {
var list = _picked();
if (!list.length) return;
if (op === 'purge' && window.showConfirm) {
var _accN = 0, _pN = 0;
list.forEach(function (c) {
if (c.getAttribute('data-kind') !== 'account') return;
_accN++;
var _aid = String(c.getAttribute('data-id'));
for (var _k = 0; _k < RC.items.length; _k++) {
if (RC.items[_k].kind === 'account' && String(RC.items[_k].id) === _aid) { _pN += (Number(RC.items[_k].n) || 0); break; }
}
});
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
if (window.__recycleReload) window.__recycleReload(); else openRecycle();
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
var _acc = null;
if (kind === 'account') {
for (var _i = 0; _i < RC.items.length; _i++) {
if (RC.items[_i].kind === 'account' && String(RC.items[_i].id) === String(id)) { _acc = RC.items[_i]; break; }
}
}
var _n = _acc ? (Number(_acc.n) || 0) : 0;
if (_n > 0) {
window.showConfirm('删除账号', '该账号名下还有 ' + _n + ' 个资源，彻底删除后这些资源会转到超级管理员名下，资源本身不受影响（数量/状态/分类都不变）。', function (closeConfirm) { closeConfirm(); recycleCall(op, kind, id, function () { if (window.__recycleReload) window.__recycleReload(); else openRecycle(); }); });
} else {
window.showConfirm('删除', '删除后无法恢复，是否继续', function (closeConfirm) { closeConfirm(); recycleCall(op, kind, id, function () { if (window.__recycleReload) window.__recycleReload(); else openRecycle(); }); });
}
} else recycleCall(op, kind, id, function () { if (window.__recycleReload) window.__recycleReload(); else openRecycle(); });
});
}
function __rcFetch(onDone) {
return fetch('/api/admin/recycle', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (x) {
__rcApply(x);
try { if (typeof onDone === 'function') onDone(); } catch (eD) { if (window.__silent) window.__silent(eD); }
}).catch(function () { __rcFail(mask.querySelector('#rcBody'), window.T ? window.T('netFail') : '网络没连上，稍后再试'); });
}
window.__recycleReload = function () {
var mm = document.getElementById('recycleMask');
if (!mm || !mm.classList.contains('open')) { openRecycle(); return; }
var keep = window.__keepChecks ? window.__keepChecks(mm, '.rc-ck') : null;
var b0 = mm.querySelector('#rcBody'); var sc0 = b0 ? b0.scrollTop : 0;
__rcFetch(function () { if (keep) keep(); if (b0) b0.scrollTop = sc0; });
};
__rcFetch();
}
function openCronHelp() {
var old = document.getElementById('cronHelpMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'cronHelpMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="采集说明">' +
'<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button>' +
'<div class="modal-title">采集说明</div>' +
'<div class="cron-status" id="cronStatus" aria-busy="true"><div class="skel" aria-hidden="true"><div class="sk-line" style="height:13px;width:62%;margin:9px 0"></div><div class="sk-line" style="height:13px;width:45%;margin:9px 0"></div></div></div>' +
'<div class="modal-footer"><button type="button" class="btn-blue btn-inline-pd" id="cronRunNow">采集</button>' +
'<button type="button" class="modal-close" data-x="1">关闭</button></div>' +
'</div>';
document.body.appendChild(mask);
requestAnimationFrame(function () {
mask.classList.add('open');
var _xc = mask.querySelector('.modal-close-x');
if (_xc) { try { _xc.focus({ preventScroll: true }); } catch (e0) {} }
});
if (window.syncBodyLock) window.syncBodyLock();
var close = function () { mask.classList.remove('open'); document.removeEventListener('keydown', onEsc); setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180); };
var onEsc = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
document.addEventListener('keydown', onEsc, true);
mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });
var host = mask.querySelector('#cronStatus');
var paint = function (st) {
if (!host) return;
if (!st) { host.innerHTML = '<span class="cs-bad">状态读取失败，关掉重开试试</span>'; return; }
var row = function (k, v, cls) {
return '<div class="cs-row"><span>' + k + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>';
};
var line = [];
var pfN = Number(st.platforms || 0);
var autoOn = Number(st.autoOn || 0);
var autoHide = Number(st.autoHide || 0);
line.push(row('平台总数', pfN + ' 个'));
line.push(row('会自动采的平台', autoOn + ' 个'));
line.push(row('会自动隐藏的平台', autoHide + ' 个'));
if (autoOn === 0) line.push(row('今天', '未开启自动采集'));
else line.push(row('今天', st.todayDone ? '已自动采完' : '还没采', st.todayDone ? 'cs-ok' : ''));
if (st.progress && st.progress.total) {
line.push(row('今天进度', (Number(st.progress.idx) || 0) + ' / ' + st.progress.total));
}
var lastAt = '';
if (st.last && st.last.at) lastAt = String(st.last.at);
else if (st.lastAutoAt) {
var dT = new Date(String(st.lastAutoAt).replace(' ', 'T') + 'Z');
lastAt = isNaN(dT.getTime()) ? String(st.lastAutoAt).slice(0, 16) : window.bjFromMs(dT.getTime()).slice(0, 16);
}
if (lastAt) line.push(row('上次自动', lastAt));
if (st.last) {
line.push(row('上次平台', (Number(st.last.platforms) || 0) + ' 个'));
line.push(row('上次新增', (Number(st.last.added) || 0) + ' 个'));
var fails = (st.last.fails instanceof Array) ? st.last.fails : [];
line.push(row('上次失败', fails.length + ' 个'));
if (fails.length) line.push(row('失败平台', fails.join('、')));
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
if (window.__btnBusy) window.__btnBusy(btn);
if (host) host.innerHTML = '<span class="cs-bad">正在采集</span>';
fetch('/api/cron/collect', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
.then(function (r) { return r.json(); })
.then(function (r) {
if (window.__btnIdle) window.__btnIdle(btn);
if (window.showToast) window.showToast(r && r.ok ? ('采完了，新增 ' + ((r && r.added) || 0) + ' 个资源') : ((r && r.msg) || '采集失败'), r && r.ok ? 'success' : 'error');
load();
})
.catch(function () { if (window.__btnIdle) window.__btnIdle(btn); if (window.showToast) window.showToast('网络没连上，没采成', 'error'); load(); });
});
}
window.openCronHelp = openCronHelp;
function openVitals() {
var old = document.getElementById('vitalsMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'vitalsMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="性能实测">' +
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
'<div class="logs-body" id="vitalsBody">' + __phSkel(6) + '</div>' +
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
'<div style="font-size:28px;font-weight:700;line-height:1.2">' + v + '<span style="font-size:12px;font-weight:400">' + (v === '—' ? '' : unit) + '</span></div>' +
'<div style="font-size:12px;margin-top:2px"><span style="color:' + _color(k) + '">' + (_word(k) || '无数据') + '</span>' +
(rate == null ? '' : '<span style="color:var(--text-light,#666)">，达标 ' + rate + '%</span>') + '</div>' +
'</div>';
}
function paint(d) {
if (!d || !d.total) {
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
html += '<div class="vt-sec">样本 ' + d.total + ' 次；手机端 vs 桌面端</div>';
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
html += '<div class="vt-sec">按页面（样本多的排前面）</div>';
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
function __vitalsFail(days0) {
body.innerHTML = __failRetryHTML('读取失败，请稍后再试。');
__bindRetry(body, function () { load(days0); });
}
function load(days) {
body.innerHTML = __phSkel(6);
fetch('/api/admin/vitals?days=' + days, { credentials: 'same-origin' })
.then(function (r) { return r.json(); })
.then(function (d) { if (!d || !d.ok) { __vitalsFail(days); return; } paint(d); })
.catch(function () { __vitalsFail(days); });
}
mask.querySelector('#vitalsRange').addEventListener('click', function (e) {
var b = e.target.closest && e.target.closest('.logs-rbtn');
if (!b) return;
mask.querySelectorAll('#vitalsRange .logs-rbtn').forEach(function (x) { x.classList.remove('on'); });
b.classList.add('on');
var __vD2 = Number(b.getAttribute('data-days')) || 7;
__modalUiSave('vitals', { days: __vD2 });
load(__vD2);
});
var __vUi = __modalUiGet('vitals');
var __vD = ([1, 7, 30].indexOf(Number(__vUi.days)) >= 0) ? Number(__vUi.days) : 7;
try { mask.querySelectorAll('#vitalsRange .logs-rbtn').forEach(function (x) { x.classList.toggle('on', Number(x.getAttribute('data-days')) === __vD); }); } catch (eVU) {}
load(__vD);
}
function openErrs() {
var old = document.getElementById('errMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'errMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="前端报错">' +
(window.__frag ? window.__frag.modalHead('前端报错') : '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><div class="modal-title">前端报错</div>') +
'<div class="logs-range" id="errRange">' +
'<span class="logs-range-t">时间范围</span>' +
'<button type="button" class="logs-rbtn on" data-days="1">1 天</button>' +
'<button type="button" class="logs-rbtn" data-days="7">7 天</button>' +
'<button type="button" class="logs-rbtn" data-days="30">30 天</button>' +
'<button type="button" class="row-btn" id="errClear" style="margin-left:auto">清空记录</button>' +
'</div>' +
'<div class="logs-daily" id="errSum">' + __phSkel(2, 'logs-d-empty') + '</div>' +
'<div class="logs-tools">' +
'<input class="input" id="errQ" type="text" data-wn-search autocomplete="off" placeholder="搜索报错内容或页面，比如 TypeError">' +
'<button type="button" class="btn-blue btn-inline" id="errGo">搜索</button>' +
'</div>' +
'<div class="logs-body" id="errBody">' + __phSkel(6) + '</div>' +
'<div class="uni-pager" id="errPager"></div>' +
'</div>';
document.body.appendChild(mask);
requestAnimationFrame(function () { mask.classList.add('open'); });
if (window.syncBodyLock) window.syncBodyLock();
var close = function () {
try { __modalUiSave('errs', { days: days, page: page, q: q }); } catch (eECS) {}
mask.classList.remove('open');
setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
};
mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });
var __eUi = __modalUiGet('errs');
var days = ([1, 7, 30].indexOf(Number(__eUi.days)) >= 0) ? Number(__eUi.days) : 1;
var page = Math.max(1, parseInt(__eUi.page, 10) || 1);
var q = (typeof __eUi.q === 'string') ? __eUi.q.slice(0, 60) : '';
try {
mask.querySelectorAll('#errRange .logs-rbtn').forEach(function (x) { x.classList.toggle('on', Number(x.getAttribute('data-days')) === days); });
var _eQInit = mask.querySelector('#errQ'); if (_eQInit && q) _eQInit.value = q;
} catch (eEUI) {}
function bjTime(v) {
var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
if (isNaN(d.getTime())) return String(v || '');
return window.bjFromMs(d.getTime()).slice(0, 16);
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
var total = Number(d.total) || 0, size = Number(d.size) || 20;
var pages = Math.max(1, Math.ceil(total / size));
var _errPager = mask.querySelector('#errPager');
if (window.buildUniPager) {
window.buildUniPager(_errPager, {
page: page, totalPages: pages, total: total, unit: '种',
onPage: function (p) { page = p; __modalUiSave('errs', { page: page }); load(); }
});
} else { _errPager.innerHTML = ''; }
}
function errFail(msg) {
var eb = mask.querySelector('#errBody'); if (!eb) return;
var sb = mask.querySelector('#errSum'); if (sb) sb.innerHTML = '';
var ep = mask.querySelector('#errPager'); if (ep) ep.innerHTML = '';
eb.innerHTML = __failRetryHTML(msg);
__bindRetry(eb, function () { load(); });
}
function load() {
fetch('/api/admin/errors?days=' + days + '&page=' + page + '&q=' + encodeURIComponent(q), { credentials: 'include' })
.then(function (r) { return r.json(); })
.then(function (d) {
if (!d || !d.ok) { errFail('读取失败（可能没权限）'); return; }
paintSum(d); paint(d);
})
.catch(function () { errFail('网络异常，读取失败'); });
}
mask.querySelector('#errRange').addEventListener('click', function (e) {
var b = e.target.closest('.logs-rbtn'); if (!b) return;
mask.querySelectorAll('#errRange .logs-rbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
days = Number(b.getAttribute('data-days')) || 7; page = 1; __modalUiSave('errs', { days: days, page: 1 }); load();
});
mask.querySelector('#errGo').addEventListener('click', function () {
q = String(mask.querySelector('#errQ').value || '').trim(); page = 1; __modalUiSave('errs', { q: q, page: 1 }); load();
});
mask.querySelector('#errQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); mask.querySelector('#errGo').click(); } });
mask.querySelector('#errPager').addEventListener('click', function (e) {
var b = e.target.closest('[data-pg]'); if (!b || b.disabled) return;
page = Math.max(1, Number(b.getAttribute('data-pg')) || 1); __modalUiSave('errs', { page: page }); load();
});
mask.querySelector('#errClear').addEventListener('click', function () {
var btn = this;
var go = function (done) {
if (window.__btnBusy) window.__btnBusy(btn);
fetch('/api/admin/errors?confirm=all', { method: 'DELETE', credentials: 'include' })
.then(function (r) { return r.json(); })
.then(function (d) {
if (window.__btnIdle) window.__btnIdle(btn);
if (typeof done === 'function') done();
toast(d && d.ok ? '已清空' : '清空失败', d && d.ok ? 'success' : 'error');
page = 1; load();
})
.catch(function () { if (window.__btnIdle) window.__btnIdle(btn); if (typeof done === 'function') done(); toast('网络异常', 'error'); });
};
if (window.showConfirm) window.showConfirm('清空记录', '清空后记录将无法恢复', go, null);
else go();
});
load();
}
function __logsSkelHTML() {
var need = Math.max(6, Math.min(16, Math.round((window.innerHeight * 0.46) / 34)));
var rows = '';
for (var i = 0; i < need; i++) {
rows += '<div class="log-row log-skel skel" aria-hidden="true"><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line"></span></div>';
}
return rows;
}
function openLogs() {
var old = document.getElementById('logsMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'logsMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="操作日志">' +
(window.__frag ? window.__frag.modalHead('操作日志') : '<button type="button" class="modal-close-x" aria-label="关闭" data-x="1"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><div class="modal-title">操作日志</div>') +
'<p class="imp-lead"></p>' +
'<div class="logs-range" id="logsRange">' +
'<span class="logs-range-t">时间范围</span>' +
'<button type="button" class="logs-rbtn on" data-days="1">1 天</button>' +
'<button type="button" class="logs-rbtn" data-days="7">7 天</button>' +
'<button type="button" class="logs-rbtn" data-days="30">30 天</button>' +
'<button type="button" class="logs-exp export-btn" id="logsExport">导出表格</button>' +
'</div>' +
'<div class="logs-daily" id="logsDaily">' + __phSkel(2, 'logs-d-empty') + '</div>' +
'<div class="logs-tools">' +
'<input class="input" id="logsQ" type="text" data-wn-search autocomplete="off" placeholder="搜索动作或对象，比如 删除、分类、资源">' +
'<button type="button" class="btn-blue btn-inline" id="logsGo">搜索</button>' +
'</div>' +
'<div class="log-tip">点开看全文</div>' +
'<div class="logs-body" id="logsBody">' + __logsSkelHTML() + '</div>' +
'<div class="uni-pager" id="logsPager"></div>' +
'</div>';
document.body.appendChild(mask);
requestAnimationFrame(function () { mask.classList.add('open'); });
if (window.syncBodyLock) window.syncBodyLock();
try {
var _lb0 = mask.querySelector('#logsBody');
if (_lb0) { _lb0.setAttribute('aria-busy', 'true'); _lb0.innerHTML = __logsSkelHTML(); }
} catch (eSk) { if (window.__silent) window.__silent(eSk); }
var close = function () {
try { __modalUiSave('logs', { page: page, days: days, q: q, who: who }); } catch (eLCS) {}
mask.classList.remove('open');
setTimeout(function () { mask.remove(); if (window.syncBodyLock) window.syncBodyLock(); }, 180);
};
mask.addEventListener('click', function (e) { if (e.target === mask || (e.target.closest && e.target.closest('[data-x]'))) close(); });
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
var __lUi = __modalUiGet('logs');
var page = Math.max(1, parseInt(__lUi.page, 10) || 1);
var q = (typeof __lUi.q === 'string') ? __lUi.q.slice(0, 60) : '';
var days = ([1, 7, 30].indexOf(Number(__lUi.days)) >= 0) ? Number(__lUi.days) : 1;
var who = (typeof __lUi.who === 'string') ? __lUi.who.slice(0, 60) : '';
try {
mask.querySelectorAll('.logs-rbtn').forEach(function (x) { x.classList.toggle('on', Number(x.getAttribute('data-days')) === days); });
var _lQInit = mask.querySelector('#logsQ'); if (_lQInit && q) _lQInit.value = q;
} catch (eLUI) {}
var actF = '', dayF = '', lastSum = null;
function applyRowFilter() {
var rows = mask.querySelectorAll('#logsBody .log-row');
var shown = 0;
rows.forEach(function (r) {
var a = (r.querySelector('.log-a') || {}).textContent || '';
var t = (r.querySelector('.log-t') || {}).textContent || '';
var ok = (!actF || a.replace(/\s+/g, '') === String(actF).replace(/\s+/g, '')) && (!dayF || t.indexOf(dayF) >= 0);
if (!ok && r.classList.contains('is-open')) closeLogRow(r);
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
var RANGE_TXT = { 1: '1 天', 7: '7 天', 30: '30 天' };
function bjTime(v) {
var d = new Date(String(v || '').replace(' ', 'T') + 'Z');
if (isNaN(d.getTime())) return String(v || '');
return window.bjFromMs(d.getTime()).slice(0, 16);
}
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
try { if (box.offsetHeight > 0) window.__logsDailyH = box.offsetHeight; } catch (eDH) { if (window.__silent) window.__silent(eDH); }
}
function paint(d) {
var body = mask.querySelector('#logsBody');
var list = (d && d.list) || [];
if (!list.length) {
body.innerHTML = window.__adminEmpty
? window.__adminEmpty(
q ? '未找到相关日志' : (who ? '该账号暂无日志' : '暂无日志')
)
: '<div class="extc-loading">' + (q ? '未找到相关日志'
: (who ? '该账号暂无日志' : '暂无日志')) + '</div>';
} else {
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
pager.style.minHeight = '';
window.buildUniPager(pager, {
page: (d && d.page) || 1,
totalPages: Math.max(1, Math.ceil(((d && d.total) || 0) / ((d && d.size) || 20))),
total: (d && d.total) || 0, unit: '条',
onPage: function (p2) { page = p2; __modalUiSave('logs', { page: page }); load(); }
});
}
paintSum(d && d.summary);
applyRowFilter();
try { window.__logsPagerH = pager ? pager.offsetHeight : 0; } catch (ePH) { if (window.__silent) window.__silent(ePH); }
}
var _daily = mask.querySelector('#logsDaily');
if (_daily) _daily.addEventListener('click', function (e) {
var a1 = e.target.closest && e.target.closest('[data-actf]');
if (a1) { var v1 = a1.getAttribute('data-actf'); actF = (actF === v1) ? '' : v1; paintSum(lastSum || {}); applyRowFilter(); return; }
var a2 = e.target.closest && e.target.closest('[data-dayf]');
if (a2) { var v2 = a2.getAttribute('data-dayf'); dayF = (dayF === v2) ? '' : v2; paintSum(lastSum || {}); applyRowFilter(); }
});
function load() {
var body = mask.querySelector('#logsBody');
body.innerHTML = __logsSkelHTML();
try {
var _d0 = mask.querySelector('#logsDaily');
if (_d0 && window.__logsDailyH > 0) _d0.style.minHeight = window.__logsDailyH + 'px';
var _p0 = mask.querySelector('#logsPager');
if (_p0 && window.__logsPagerH > 0) _p0.style.minHeight = window.__logsPagerH + 'px';
} catch (eRS) { if (window.__silent) window.__silent(eRS); }
fetch('/api/admin/logs?page=' + page + '&size=20&days=' + days
+ '&q=' + encodeURIComponent(q) + '&who=' + encodeURIComponent(who),
{ credentials: 'same-origin' })
.then(function (r) { return r.json(); })
.then(function (d) { if (!d || !d.ok) throw new Error((d && d.msg) || '读取失败'); paint(d); })
.catch(function (e) {
body.innerHTML = __failRetryHTML(e.message || '读取失败，请重试');
__bindRetry(body, function () { load(); });
});
}
var rangeEl = mask.querySelector('#logsRange');
if (rangeEl) rangeEl.addEventListener('click', function (e) {
var b = e.target.closest && e.target.closest('.logs-rbtn'); if (!b) return;
days = Number(b.getAttribute('data-days')) || 7;
page = 1;
__modalUiSave('logs', { days: days, page: 1 });
mask.querySelectorAll('.logs-rbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
load();
});
mask.addEventListener('click', function (e) {
var w = e.target.closest && e.target.closest('.log-who'); if (!w) return;
var name = w.getAttribute('data-who');
who = (who === name) ? '' : name;
page = 1; __modalUiSave('logs', { who: who, page: 1 }); load();
});
mask.addEventListener('click', function (e) {
if (e.target.closest && e.target.closest('#logsWhoClear')) { who = ''; page = 1; __modalUiSave('logs', { who: '', page: 1 }); load(); }
});
mask.querySelector('#logsGo').addEventListener('click', function () { q = mask.querySelector('#logsQ').value.trim(); page = 1; __modalUiSave('logs', { q: q, page: 1 }); load(); });
mask.querySelector('#logsQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { q = this.value.trim(); page = 1; __modalUiSave('logs', { q: q, page: 1 }); load(); } });
var expBtn = mask.querySelector('#logsExport');
if (expBtn) expBtn.addEventListener('click', function () {
if (typeof window.__downloadXLS !== 'function' || typeof window.__exportStamp !== 'function') {
if (window.showToast) window.showToast('请刷新页面再导出', 'error');
return;
}
if (window.__btnBusy) window.__btnBusy(expBtn);
var back = function () { if (window.__btnIdle) window.__btnIdle(expBtn); };
fetch('/api/admin/logs?page=1&size=0&days=' + days
+ '&q=' + encodeURIComponent(q) + '&who=' + encodeURIComponent(who),
{ credentials: 'same-origin' })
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
: '已导出 ' + (rows.length - 1) + ' 条（' + RANGE_TXT[days] + (who ? '，' + who : '') + '）', d.truncated ? 'info' : 'success');
})
.catch(function (e) { back(); if (window.showToast) window.showToast('导出失败：' + (e.message || '请重试'), 'error'); });
});
load();
}
function openReset() {
var old = document.getElementById('resetMask'); if (old && window.__reuseIfOpen && window.__reuseIfOpen(old)) return; if (old) old.remove();
var mask = document.createElement('div');
mask.className = 'modal-mask'; mask.id = 'resetMask';
mask.innerHTML = '<div class="modal-box" role="dialog" aria-modal="true" aria-label="清空数据">' +
(window.__frag ? window.__frag.modalHead('清空数据') : '<button type="button" class="modal-close-x" data-x="1" aria-label="关闭"><svg class="wn-ico" width="16" height="16" aria-hidden="true"><use href="#wn-ico-x"/></svg></button><h2 class="modal-title">清空数据</h2>') +
'<p class="imp-lead"><b>将删除：</b>资源、分类、统计、绑定、日志、公告<br>' +
'<b>将保留：</b>账号、店铺名、客服码、风格设置</p>' +
'<p class="imp-lead">删除后无法找回，先备份</p>' +
'<div class="logs-tools"><button type="button" class="export-btn" id="rsBackup">导出备份表格</button>' +
'<button type="button" class="export-btn" id="rsClean">清理无用文件</button></div>' +
'<p class="imp-lead" id="rsCleanMsg" style="min-height:20px;margin:2px 0 0"></p>' +
'<div class="imp-log imp-log-live" id="rsCleanList" hidden></div>' +
'<label for="rsConfirm">输入当前超级管理员密码以确认</label>' +
'<input class="input" id="rsConfirm" type="password" autocomplete="current-password" placeholder="当前密码" aria-label="输入当前超级管理员密码以确认">' +
'<p class="imp-err" id="rsErr" style="min-height:20px;margin:4px 0 0;padding:0"></p>' +
'<div class="modal-footer"><button type="button" class="modal-inner-btn" id="rsGo" disabled>确认清空</button>' +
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
inp.addEventListener('input', function () {
if (errEl) errEl.textContent = '';
go.disabled = String(inp.value).length < 6;
});
(function () {
var cb = mask.querySelector('#rsClean');
var cmsg = mask.querySelector('#rsCleanMsg');
var clist = mask.querySelector('#rsCleanList');
if (!cb) return;
var pending = 0;
var esc = function (s) { return (window.escapeHtml ? window.escapeHtml(s) : String(s)); };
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
var renderEmpty = function (title, hint) {
if (!clist) return;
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
if (window.__btnIdle) window.__btnIdle(cb);
};
cb.textContent = IDLE_LABEL;
cb.setAttribute('aria-pressed', 'false');
cb.addEventListener('click', function () {
if (pending > 0) {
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
if (window.__btnBusy) window.__btnBusy(cb);
setMsg('正在删除 ' + pending + ' 个文件');
fetch('/api/admin/global-cleanup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
.then(function (r) { return r.json(); }).then(function (d) {
if (!d || !d.ok) { setMsg((d && d.msg) || '清理失败：服务端没有返回结果，请重试', true); reset(); return; }
if (d.skipped) {
setMsg(d.msg || '刚清理过（60 秒内），这次没有重复执行');
if (window.showToast) window.showToast('刚清理过，稍后再试', 'info');
reset(); return;
}
var moreClean = (typeof d.remain === 'number') ? d.remain : 0;
var failedN = (typeof d.failed === 'number') ? d.failed : 0;
if (failedN > 0) {
var names = (d.failedSample || []).map(function (k) { return String(k || '').split('/').pop(); }).join('、');
setMsg('已清理 ' + (d.deleted || 0) + ' 个，但还有 ' + failedN + ' 个未删除'
+ (names ? '（' + names + (failedN > (d.failedSample || []).length ? ' 等' : '') + '）' : '')
+ '。上述文件仍在存储中，可再次点击重试', true);
reset(); return;
}
if (cmsg) cmsg.className = 'imp-lead';
setMsg((moreClean > 0)
? '已清理 ' + (d.deleted || 0) + ' 个文件（单次上限 ' + (d.limit || 12) + ' 个，还有 ' + moreClean + ' 个，可再点一次继续清理）'
: '已清理 ' + (d.deleted || 0) + ' 个文件');
if (window.showToast) window.showToast('已清理 ' + (d.deleted || 0) + ' 个无用文件', 'success');
reset();
}).catch(function () { setMsg('网络没连上，没清成', true); reset(); });
return;
}
if (window.__btnBusy) window.__btnBusy(cb);
setMsg('');
fetch('/api/admin/global-cleanup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dryRun: true }) })
.then(function (r) { return r.json(); }).then(function (d) {
if (window.__btnIdle) window.__btnIdle(cb);
if (d && d.ok && d.throttled) return;
if (!d || !d.ok) { setMsg((d && d.msg) || '扫描失败：服务端没有返回结果，请重试', true); return; }
pending = d.count || 0;
if (!pending) {
cb.textContent = IDLE_LABEL; cb.setAttribute('aria-pressed', 'false');
if (cmsg) cmsg.className = 'imp-lead';
setMsg('没有可清理的无用文件');
renderEmpty('暂无无用文件', '被任何内容引用的文件、以及 24 小时内新上传的文件都不会动');
return;
}
cb.textContent = '永久删除 ' + pending + ' 个（不可恢复）';
cb.setAttribute('aria-pressed', 'true');
if (cmsg) cmsg.className = 'imp-lead';
setMsg('仅统计完成：扫描到 ' + pending + ' 个没人引用的文件' + (d.bytes ? '，约 ' + fmt(d.bytes) : '') + '。点这颗键会永久删除、不可恢复，还会再确认一次。');
renderList(d.sample, pending);
}).catch(function () { if (window.__btnIdle) window.__btnIdle(cb); setMsg('网络没连上，没扫成', true); });
});
})();
mask.querySelector('#rsBackup').addEventListener('click', function () {
var eb = document.getElementById('exportBtn');
if (eb) { eb.click(); if (window.showToast) window.showToast('导出中，稍后确认清空', 'info'); }
else if (window.showToast) window.showToast('请到数据统计页导出', 'error');
});
go.addEventListener('click', function () {
if (String(inp.value).length < 6) return;
if (window.__btnBusy) window.__btnBusy(go);
fetch('/api/admin/reset', {
method: 'POST', credentials: 'same-origin',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ password: String(inp.value) })
}).then(function (r) { return r.json(); }).then(function (d) {
if (window.__btnIdle) window.__btnIdle(go);
if (!d || !d.ok) {
if (errEl) errEl.textContent = (d && d.msg) || '清空失败';
else if (window.showToast) window.showToast((d && d.msg) || '清空失败', 'error');
return;
}
close();
if (window.showToast) window.showToast('已清空，正在刷新', 'success');
setTimeout(function () { try { location.reload(); } catch (e0) { if (window.__silent) window.__silent(e0); } }, 500);
}).catch(function () {
if (window.__btnIdle) window.__btnIdle(go);
if (window.showToast) window.showToast('网络没连上，没清成', 'error');
});
});
}
(function wait() {
var panel = document.getElementById('panel-settings');
if (panel && !document.getElementById('batchImportBtn')) {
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
row('资源采集', btnHtml('openExtCollectBtn', '资源采集', ' data-perm="external.view"'))
+ row('批量导入', '<button type="button" class="export-btn" id="batchImportBtn" data-perm="batch.import">批量导入</button>')
+ row('回收站点', btnHtml('recycleBtn', '回收站点', ' data-perm="danger.recycle"'))
);
try {
if (!window.__permLabel) window.__permLabel = {};
if (!window.__permLabel['system.check']) window.__permLabel['system.check'] = '系统体检';
} catch (ePL) { if (window.__silent) window.__silent(ePL); }
mkGroup('系统维护',
row('系统体检', btnHtml('imgCheckBtn', '系统体检', ' data-perm="system.check"', 1))
+ row('前端报错', btnHtml('errLogBtn', '前端报错', ' data-perm="system.err"'))
+ row('性能实测', btnHtml('vitalsBtn', '性能实测', ' data-perm="system.vitals"'))
+ row('清空测试数据', btnHtml('resetBtn', '清空数据', ' data-perm="danger.clear"')));
var accGrp = mkGroup('账号安全', row('账号权限', btnHtml('usersBtn', '账号管理', ' data-perm="users"', 1))
+ row('操作日志（保留 60 天）', btnHtml('logsBtn', '操作日志', ' data-perm="system.logs"')));
var grp = accGrp;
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
try { if (window.__scrollIntoCenter) window.__scrollIntoCenter(b); } catch (eC) {}
});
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
try {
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
if (window.__syscheckAlertChanged) window.__syscheckAlertChanged();
}
}).catch(function () {});
}, 8000);
}
}
} catch (eA) { if (window.__silent) window.__silent(eA); }
return;
}
setTimeout(wait, 300);
})();
(function () {
if (!window.__ctxMenu) return;
var cm = window.__ctxMenu;
function chkCopy(t) {
t = String(t || '');
if (!t) return;
var okMsg = (window.T ? window.T('copied') : '链接已复制');
var failMsg = '复制失败，请手动复制';
function done(ok) { if (window.showToast) window.showToast(ok ? okMsg : failMsg, ok ? 'success' : 'error'); }
if (typeof window.__copyText === 'function') {
try { window.__copyText(t).then(done, function () { done(false); }); return; } catch (e0) {}
}
function fb() {
var ok = false;
try {
var ta = document.createElement('textarea');
ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
document.body.appendChild(ta); ta.select(); ok = !!document.execCommand('copy');
document.body.removeChild(ta);
} catch (e) { ok = false; }
done(ok);
}
try {
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(t).then(function () { done(true); }).catch(fb);
} else fb();
} catch (e) { fb(); }
}
var __urlRe = /^(https?:\/\/|\/\/|\/)[^\s]+$/i;
function urlOf(row) {
var s = row.querySelector('.chk-sub');
var t = s ? String(s.textContent || '').trim() : '';
if (__urlRe.test(t)) return t;
var im = row.querySelector('img.chk-thumb');
var u = im ? String(im.getAttribute('src') || '').trim() : '';
return __urlRe.test(u) ? u : '';
}
cm.bind(document, '.chk-row', function (row) {
if (typeof window.__ctxBuild !== 'function') return [];
var items = [];
var go = row.querySelector('[data-goto-pid]');
if (go) items.push({ label: '定位资源', fn: function () { go.click(); } });
var u = urlOf(row);
if (u) items.push({ label: '复制链接', fn: function () { chkCopy(u); } });
if (!items.length) return [];
return window.__ctxBuild([items]);
}, 10);
})();
})();
