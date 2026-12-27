/* core.js — shared logic for the PWA and the extension (no dependencies) */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LinkBoxCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STATUSES = [
    { id: 'new', label: 'جديد' },
    { id: 'later', label: 'هفتحه بعدين' },
    { id: 'important', label: 'مهم' },
    { id: 'read', label: 'اتقرا' },
    { id: 'dropped', label: 'اترمى' }
  ];

  // "مفتوحش" = not read yet and not thrown away
  function isUnopened(item) {
    return item.status !== 'read' && item.status !== 'dropped';
  }

  function statusLabel(id) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i].id === id) return STATUSES[i].label;
    return STATUSES[0].label;
  }

  var PLATFORMS = [
    [/(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/, 'يوتيوب'],
    [/(^|\.)whatsapp\.com$|(^|\.)wa\.me$/, 'واتساب'],
    [/(^|\.)facebook\.com$|(^|\.)fb\.watch$|(^|\.)fb\.com$|(^|\.)fb\.me$/, 'فيسبوك'],
    [/(^|\.)instagram\.com$/, 'إنستجرام'],
    [/(^|\.)tiktok\.com$/, 'تيك توك'],
    [/(^|\.)twitter\.com$|(^|\.)x\.com$|(^|\.)t\.co$/, 'إكس'],
    [/(^|\.)telegram\.me$|(^|\.)telegram\.org$|(^|\.)t\.me$/, 'تيليجرام'],
    [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, 'لينكدإن'],
    [/(^|\.)github\.com$|(^|\.)github\.io$/, 'جيت هاب'],
    [/(^|\.)notion\.so$|(^|\.)notion\.site$/, 'نوشن'],
    [/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$|(^|\.)sites\.google\.com$|(^|\.)photos\.google\.com$|(^|\.)google\.com$/, 'جوجل'],
    [/(^|\.)medium\.com$/, 'ميديوم'],
    [/(^|\.)reddit\.com$/, 'ريديت'],
    [/(^|\.)pinterest\.[a-z.]+$/, 'بينترست'],
    [/(^|\.)threads\.net$/, 'ثريدز'],
    [/(^|\.)snapchat\.com$/, 'سناب'],
    [/(^|\.)amazon\.[a-z.]+$/, 'أمازون'],
    [/(^|\.)khamsat\.com$/, 'خمسات'],
    [/(^|\.)fiverr\.com$/, 'فايفر'],
    [/(^|\.)wikipedia\.org$/, 'ويكيبيديا'],
    [/(^|\.)stackoverflow\.com$/, 'ستاك أوفر فلو'],
    [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'شات جي بي تي'],
    [/(^|\.)cloudflare\.com$|(^|\.)pages\.dev$/, 'كلاودفلير'],
    [/(^|\.)vercel\.app$/, 'فيرسل'],
    [/(^|\.)netlify\.app$/, 'نتليفاي'],
    [/(^|\.)apps\.apple\.com$/, 'آب ستور'],
    [/(^|\.)play\.google\.com$/, 'جوجل بلاي']
  ];

  function domainOf(url) {
    try {
      var u = new URL(url);
      return u.hostname.replace(/^www\./i, '');
    } catch (e) {
      return '';
    }
  }

  function platformOf(url) {
    var host = domainOf(url).toLowerCase();
    if (!host) return 'لينك';
    for (var i = 0; i < PLATFORMS.length; i++) {
      if (PLATFORMS[i][0].test(host)) return PLATFORMS[i][1];
    }
    return host;
  }

  function trimUrl(u) {
    var s = String(u).trim();
    // cut trailing punctuation people leave around links
    s = s.replace(/[.,;:!?؟،؛"'»”’]+$/g, '');
    while (s.slice(-1) === ')' && (s.match(/\(/g) || []).length < (s.match(/\)/g) || []).length) {
      s = s.slice(0, -1).replace(/[.,;:!?؟،؛"'»”’]+$/g, '');
    }
    return s;
  }

  function normalizeUrl(u) {
    if (!u) return '';
    var s = trimUrl(u);
    try {
      var url = new URL(s);
      var host = url.hostname.toLowerCase();
      var path = url.pathname.replace(/\/+$/, '');
      var search = url.search;
      var hash = url.hash;
      return url.protocol + '//' + host + path + search + hash;
    } catch (e) {
      return s;
    }
  }

  function extractUrl(text) {
    if (!text) return '';
    var s = String(text);
    var m = s.match(/https?:\/\/[^\s<>"'«»]+/i);
    if (m) return trimUrl(m[0]);
    // bare domain like "youtu.be/xyz" or "example.com/page" (not an email)
    var re = /(^|[\s(«"'])((?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)(\/[^\s<>"'«»]*)?/gi;
    var hit;
    while ((hit = re.exec(s)) !== null) {
      var before = hit[1] || '';
      var after = s.slice(hit.index + hit[0].length);
      if (before === '@' || /^@/.test(after)) continue; // an email, not a link
      var candidate = hit[2] + (hit[3] || '');
      if (!/\.[a-z]{2,24}(\/|$)/i.test(candidate)) continue;
      return trimUrl('https://' + candidate);
    }
    return '';
  }

  function textWithoutUrls(text) {
    if (!text) return '';
    return String(text)
      .replace(/https?:\/\/[^\s<>"'«»]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function titleFromUrl(url) {
    var host = domainOf(url);
    try {
      var u = new URL(url);
      var last = u.pathname.split('/').filter(Boolean).pop() || '';
      last = decodeURIComponent(last).replace(/[-_+]/g, ' ').replace(/\.[a-z0-9]{2,5}$/i, '').trim();
      if (last && last.length > 2 && !/^\d+$/.test(last)) return last.slice(0, 120);
    } catch (e) {}
    return host || url;
  }

  var dateFmt = null;
  try {
    dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {}

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    if (dateFmt) {
      try { return dateFmt.format(d); } catch (e) {}
    }
    return d.toISOString().slice(0, 10);
  }

  function fmtDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return fmtDate(iso) + ' — ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fileStamp(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function uid() {
    return 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function sortItems(items) {
    return items.slice().sort(function (a, b) {
      return String(b.addedAt || '').localeCompare(String(a.addedAt || ''));
    });
  }

  function cleanTags(list) {
    var out = [];
    (list || []).forEach(function (t) {
      var s = String(t || '').trim().replace(/\s+/g, ' ').slice(0, 32);
      if (s && out.indexOf(s) === -1) out.push(s);
    });
    return out;
  }

  function makeItem(fields) {
    var url = normalizeUrl(fields.url || '');
    return {
      id: fields.id || uid(),
      url: url,
      title: (fields.title || '').trim() || titleFromUrl(url),
      note: (fields.note || '').trim(),
      status: fields.status || 'new',
      tags: cleanTags(fields.tags),
      addedAt: fields.addedAt || new Date().toISOString(),
      platform: platformOf(url)
    };
  }

  // every tag that exists on items, plus the saved registry, with counts
  function tagCounts(items, registry) {
    var counts = {};
    (registry || []).forEach(function (t) { counts[t] = 0; });
    items.forEach(function (it) {
      (it.tags || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    return counts;
  }

  function hasTag(item, tag) {
    return (item.tags || []).indexOf(tag) !== -1;
  }

  function findDuplicate(items, url) {
    var n = normalizeUrl(url);
    for (var i = 0; i < items.length; i++) {
      if (normalizeUrl(items[i].url) === n) return items[i];
    }
    return null;
  }

  function matches(item, q) {
    if (!q) return true;
    var needle = q.toLowerCase().trim();
    if (!needle) return true;
    var hay = [item.title, item.url, item.note, item.platform, statusLabel(item.status), domainOf(item.url), (item.tags || []).join(' ')]
      .join(' ').toLowerCase();
    return hay.indexOf(needle) !== -1;
  }

  function csvCell(v) {
    var s = v === null || v === undefined ? '' : String(v);
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(items) {
    var head = ['العنوان', 'الرابط', 'المنصة', 'الحالة', 'التصنيفات', 'التاريخ', 'ملاحظة'];
    var rows = [head.map(csvCell).join(',')];
    items.forEach(function (it) {
      rows.push([
        it.title, it.url, it.platform, statusLabel(it.status), (it.tags || []).join(' | '), fmtDate(it.addedAt), it.note
      ].map(csvCell).join(','));
    });
    return '\ufeff' + rows.join('\r\n') + '\r\n';
  }

  function toTextList(items) {
    if (!items.length) return '';
    return items.map(function (it, i) {
      var parts = [(i + 1) + '. ' + it.title, it.url, '[' + it.platform + ' · ' + statusLabel(it.status) + ' · ' + fmtDate(it.addedAt) + ']'];
      if (it.tags && it.tags.length) parts.push('تصنيف: ' + it.tags.join('، '));
      if (it.note) parts.push('ملاحظة: ' + it.note);
      return parts.join('\n');
    }).join('\n\n');
  }

  // ---- CSV import (tolerant: our own export, Excel-exported, or plain url lines) ----
  function parseCSV(text) {
    var s = String(text || '').replace(/^\ufeff/, '');
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inQuotes) {
        if (c === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else cell += c;
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') { row.push(cell); cell = ''; }
        else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else if (c === '\r') { /* skip */ }
        else cell += c;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  function itemsFromCSV(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var header = rows[0].map(function (c) { return String(c).trim(); });
    var idx = {
      title: header.findIndex(function (h) { return h === 'العنوان' || /title/i.test(h); }),
      url: header.findIndex(function (h) { return h === 'الرابط' || /url|link/i.test(h); }),
      platform: header.findIndex(function (h) { return h === 'المنصة' || /platform/i.test(h); }),
      status: header.findIndex(function (h) { return h === 'الحالة' || /status/i.test(h); }),
      date: header.findIndex(function (h) { return h === 'التاريخ' || /date/i.test(h); }),
      note: header.findIndex(function (h) { return h === 'ملاحظة' || /note/i.test(h); }),
      tags: header.findIndex(function (h) { return h === 'التصنيفات' || /tag|category/i.test(h); })
    };
    var hasHeader = idx.url !== -1;
    var body = hasHeader ? rows.slice(1) : rows;
    var out = [];
    body.forEach(function (r) {
      var rawUrl = hasHeader ? r[idx.url] : r[0];
      var url = extractUrl(rawUrl || '');
      if (!url) return;
      var status = 'new';
      if (hasHeader && idx.status !== -1) {
        var sl = String(r[idx.status] || '').trim();
        STATUSES.forEach(function (st) { if (st.label === sl || st.id === sl) status = st.id; });
      }
      var addedAt = new Date().toISOString();
      if (hasHeader && idx.date !== -1 && r[idx.date]) {
        var d = new Date(String(r[idx.date]).trim());
        if (!isNaN(d.getTime())) addedAt = d.toISOString();
      }
      var tags = [];
      if (hasHeader && idx.tags !== -1 && r[idx.tags]) {
        tags = String(r[idx.tags]).split(/[|،,]/).map(function (t) { return t.trim(); }).filter(Boolean);
      }
      out.push(makeItem({
        url: url,
        title: hasHeader && idx.title !== -1 ? r[idx.title] : '',
        note: hasHeader && idx.note !== -1 ? r[idx.note] : '',
        tags: tags,
        status: status,
        addedAt: addedAt
      }));
    });
    return out;
  }

  function xmlEscape(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
      // strip control chars that break XML
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }

  return {
    STATUSES: STATUSES,
    statusLabel: statusLabel,
    isUnopened: isUnopened,
    cleanTags: cleanTags,
    tagCounts: tagCounts,
    hasTag: hasTag,
    domainOf: domainOf,
    platformOf: platformOf,
    extractUrl: extractUrl,
    textWithoutUrls: textWithoutUrls,
    titleFromUrl: titleFromUrl,
    normalizeUrl: normalizeUrl,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    fileStamp: fileStamp,
    uid: uid,
    sortItems: sortItems,
    makeItem: makeItem,
    findDuplicate: findDuplicate,
    matches: matches,
    toCSV: toCSV,
    toTextList: toTextList,
    parseCSV: parseCSV,
    itemsFromCSV: itemsFromCSV,
    xmlEscape: xmlEscape
  };
});
