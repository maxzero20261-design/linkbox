/* docx.js — builds a real .docx (Office Open XML in a ZIP) with a table, no dependencies.
   Works in the browser (window.LinkBoxDocx) and in Node (module.exports) for testing. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LinkBoxDocx = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  // ZIP with stored (uncompressed) entries — valid for any unzip tool and for Word.
  function zipStore(files) {
    var chunks = [];
    var central = [];
    var offset = 0;
    var now = new Date();
    var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() / 2) & 31);
    var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    function u16(n) { return [n & 0xFF, (n >>> 8) & 0xFF]; }
    function u32(n) { return [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF]; }

    files.forEach(function (f) {
      var name = utf8(f.name);
      var data = typeof f.data === 'string' ? utf8(f.data) : f.data;
      var crc = crc32(data);
      var local = [].concat(
        u32(0x04034b50), u16(20), u16(0x0800), u16(0),
        u16(dosTime), u16(dosDate), u32(crc), u32(data.length), u32(data.length),
        u16(name.length), u16(0)
      );
      chunks.push(new Uint8Array(local), name, data);
      central.push({
        name: name, crc: crc, size: data.length, offset: offset,
        time: dosTime, date: dosDate
      });
      offset += local.length + name.length + data.length;
    });

    var centralStart = offset;
    var centralChunks = [];
    var centralSize = 0;
    central.forEach(function (e) {
      var rec = [].concat(
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
        u16(e.time), u16(e.date), u32(e.crc), u32(e.size), u32(e.size),
        u16(e.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(e.offset)
      );
      centralChunks.push(new Uint8Array(rec), e.name);
      centralSize += rec.length + e.name.length;
    });

    var end = new Uint8Array([].concat(
      u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length),
      u32(centralSize), u32(centralStart), u16(0)
    ));

    var total = offset + centralSize + end.length;
    var out = new Uint8Array(total);
    var pos = 0;
    chunks.concat(centralChunks).forEach(function (c) { out.set(c, pos); pos += c.length; });
    out.set(end, pos);
    return out;
  }

  var W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  function run(text, opts) {
    opts = opts || {};
    var rPr = '<w:rPr>' +
      (opts.bold ? '<w:b/>' : '') +
      (opts.color ? '<w:color w:val="' + opts.color + '"/>' : '') +
      '<w:sz w:val="' + (opts.size || 20) + '"/><w:szCs w:val="' + (opts.size || 20) + '"/>' +
      '<w:rtl/><w:lang w:bidi="ar-EG"/></w:rPr>';
    var body = String(text === null || text === undefined ? '' : text).split(/\r?\n/).map(function (line) {
      return '<w:t xml:space="preserve">' + esc(line) + '</w:t>';
    }).join('<w:br/>');
    return '<w:r>' + rPr + body + '</w:r>';
  }

  function para(text, opts) {
    opts = opts || {};
    var pPr = '<w:pPr>' +
      '<w:bidi/>' +
      (opts.align ? '<w:jc w:val="' + opts.align + '"/>' : '<w:jc w:val="right"/>') +
      (opts.spacing ? '<w:spacing w:before="' + opts.spacing + '" w:after="' + (opts.spacingAfter || 60) + '"/>' : '') +
      '</w:pPr>';
    return '<w:p>' + pPr + run(text, opts) + '</w:p>';
  }

  function cell(text, opts) {
    opts = opts || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + (opts.width || 1500) + '" w:type="dxa"/>' +
      (opts.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + opts.shade + '"/>' : '') +
      '<w:vAlign w:val="top"/></w:tcPr>' +
      para(text, { bold: opts.bold, size: opts.size || 18 }) +
      '</w:tc>';
  }

  function buildDocx(items, opts) {
    opts = opts || {};
    var title = opts.title || 'صندوق اللينكات';
    var subtitle = opts.subtitle || '';
    var headers = ['#', 'العنوان', 'الرابط', 'المنصة', 'الحالة', 'التصنيفات', 'التاريخ', 'ملاحظة'];
    var widths = [400, 2800, 3600, 1100, 1200, 1500, 1300, 1900];

    var headRow = '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + headers.map(function (h, i) {
      return cell(h, { bold: true, width: widths[i], shade: 'F1F1F3', size: 18 });
    }).join('') + '</w:tr>';

    var bodyRows = items.map(function (it, i) {
      var cells = [
        String(i + 1),
        it.title || '',
        it.url || '',
        it.platform || '',
        (opts.statusLabel ? opts.statusLabel(it.status) : it.status) || '',
        (it.tags || []).join('، '),
        opts.fmtDate ? opts.fmtDate(it.addedAt) : String(it.addedAt || ''),
        it.note || ''
      ];
      return '<w:tr>' + cells.map(function (c, ci) {
        return cell(c, { width: widths[ci], size: 18 });
      }).join('') + '</w:tr>';
    }).join('');

    var tablePr = '<w:tblPr><w:bidiVisual/><w:tblStyle w:val="TableGrid"/>' +
      '<w:tblW w:w="0" w:type="auto"/>' +
      '<w:tblBorders>' +
      '<w:top w:val="single" w:sz="4" w:space="0" w:color="D4D4D8"/>' +
      '<w:left w:val="single" w:sz="4" w:space="0" w:color="D4D4D8"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="D4D4D8"/>' +
      '<w:right w:val="single" w:sz="4" w:space="0" w:color="D4D4D8"/>' +
      '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E4E4E7"/>' +
      '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E4E4E7"/>' +
      '</w:tblBorders></w:tblPr>' +
      '<w:tblGrid>' + widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';

    var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document ' + W_NS + '><w:body>' +
      para(title, { bold: true, size: 32, spacing: 0, spacingAfter: 80 }) +
      (subtitle ? para(subtitle, { size: 18, color: '71717A', spacingAfter: 200 }) : '') +
      (items.length
        ? '<w:tbl>' + tablePr + headRow + bodyRows + '</w:tbl>'
        : para('مفيش لينكات في التصدير ده.', { size: 20 })) +
      '<w:sectPr><w:bidi/><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' +
      '<w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/>' +
      '</w:sectPr>' +
      '</w:body></w:document>';

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';

    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    var docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles ' + W_NS + '>' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Arial"/>' +
      '<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr>' +
      '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/>' +
      '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>' +
      '</w:styles>';

    return zipStore([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: documentXml },
      { name: 'word/_rels/document.xml.rels', data: docRels },
      { name: 'word/styles.xml', data: styles }
    ]);
  }

  return { build: buildDocx, zip: zipStore, crc32: crc32, utf8: utf8 };
});
