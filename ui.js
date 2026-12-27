/* ui.js — the whole link-box interface, shared by the PWA and the extension.
   mount(rootElement, {store, variant:'pwa'|'popup', onSaveTab}) returns an api.
   store contract: load() -> Promise<{items, tags}>, save({items, tags}) -> Promise<void> */
(function (root) {
  'use strict';
  var C = root.LinkBoxCore;
  var D = root.LinkBoxDocx;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function mount(rootEl, opts) {
    opts = opts || {};
    var store = opts.store;
    var variant = opts.variant || 'pwa';
    var isPopup = variant === 'popup';
    var state = {
      items: [], tags: [], q: '', status: 'all', tag: null,
      sort: 'new', openPanel: null, loading: true
    };
    var api = {};

    rootEl.innerHTML = shell();
    var el = {
      root: rootEl,
      count: rootEl.querySelector('#count'),
      unopened: rootEl.querySelector('#unopened'),
      paste: rootEl.querySelector('#pasteInput'),
      title: rootEl.querySelector('#titleInput'),
      note: rootEl.querySelector('#noteInput'),
      addExtra: rootEl.querySelector('#addExtra'),
      addBtn: rootEl.querySelector('#addBtn'),
      moreBtn: rootEl.querySelector('#moreBtn'),
      search: rootEl.querySelector('#search'),
      chips: rootEl.querySelector('#chips'),
      tagChips: rootEl.querySelector('#tagChips'),
      sort: rootEl.querySelector('#sort'),
      list: rootEl.querySelector('#list'),
      empty: rootEl.querySelector('#empty'),
      emptyTitle: rootEl.querySelector('#emptyTitle'),
      emptySub: rootEl.querySelector('#emptySub'),
      toast: rootEl.querySelector('#toast'),
      file: rootEl.querySelector('#importFile'),
      saveTab: rootEl.querySelector('#saveTabBtn')
    };

    function shell() {
      return '' +
        '<div class="app">' +
        (isPopup
          ? '<div class="popup-bar">' +
            '<button class="btn primary" id="saveTabBtn" type="button">احفظ الصفحة دي</button>' +
            '<button class="btn" id="addBtn" type="button">أضف لينك</button>' +
            '</div>' +
            '<div class="add-card" id="addCard" hidden>' +
            '<textarea id="pasteInput" rows="2" placeholder="الصق اللينك…" dir="auto"></textarea>' +
            '<div class="add-extra" id="addExtra" hidden><input id="titleInput" type="text" placeholder="العنوان (اختياري)" dir="auto"><input id="noteInput" type="text" placeholder="ملاحظة (اختياري)" dir="auto"></div>' +
            '<div class="add-row"><button class="btn primary" id="addConfirm" type="button">حفظ</button><button class="btn ghost" id="moreBtn" type="button">عنوان / ملاحظة</button></div>' +
            '</div>'
          : '<header class="app-header">' +
            '<div class="header-row"><h1>صندوق اللينكات</h1><span class="count" id="count">0</span></div>' +
            '<p class="sub" id="unopened">لسه مفتوحش: 0</p>' +
            '</header>' +
            '<section class="add-card">' +
            '<label class="field"><span class="label">أضف لينك</span>' +
            '<textarea id="pasteInput" rows="2" placeholder="الصق اللينك، أو أي نص فيه لينك…" dir="auto" autocapitalize="off" spellcheck="false"></textarea></label>' +
            '<div class="add-extra" id="addExtra" hidden>' +
            '<input id="titleInput" type="text" placeholder="العنوان (اختياري)" dir="auto">' +
            '<input id="noteInput" type="text" placeholder="ملاحظة (اختياري)" dir="auto"></div>' +
            '<div class="add-row"><button class="btn primary" id="addBtn" type="button">أضف</button>' +
            '<button class="btn ghost" id="moreBtn" type="button">عنوان / ملاحظة</button></div>' +
            '</section>') +
        '<section class="controls">' +
        '<input id="search" type="search" placeholder="ابحث في اللينكات…" dir="auto" autocapitalize="off" spellcheck="false">' +
        '<div class="chips" id="chips"></div>' +
        '<div class="chips tags-row" id="tagChips"></div>' +
        '<div class="sort-row"><label for="sort">الترتيب</label>' +
        '<select id="sort"><option value="new">الأحدث</option><option value="old">الأقدم</option><option value="tag">حسب التصنيف</option></select></div>' +
        '</section>' +
        '<section class="list" id="list" aria-live="polite"></section>' +
        '<p class="empty" id="empty" hidden><strong id="emptyTitle">الصندوق فاضي.</strong><span id="emptySub">شارك أي لينك واختار «صندوق اللينكات»، أو الصقه فوق.</span></p>' +
        '<footer class="app-footer">' +
        '<div class="export-row">' +
        '<button class="btn" id="csvBtn" type="button">CSV</button>' +
        '<button class="btn" id="docxBtn" type="button">Word</button>' +
        '<button class="btn" id="copyBtn" type="button">نسخ الكل</button>' +
        '<button class="btn" id="importBtn" type="button">استيراد CSV</button>' +
        '</div>' +
        '<input type="file" id="importFile" accept=".csv,text/csv,text/plain" hidden>' +
        (isPopup
          ? '<div class="popup-links"><a href="' + esc(opts.fullPageUrl || 'links.html') + '" target="_blank">الصفحة الكاملة</a><span id="count">0</span></div>'
          : '<p class="hint">كل حاجة على جهازك بس. مفيش سيرفر ولا حساب.</p>') +
        '</footer>' +
        '</div>' +
        '<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>';
    }

    // ---------- storage ----------
    function load() {
      return store.load().then(function (data) {
        state.items = C.sortItems((data && data.items) || []);
        state.tags = (data && data.tags) || [];
        state.loading = false;
        render();
      }).catch(function (err) {
        state.loading = false;
        toast('مشكلة في قراءة التخزين');
        console.error(err);
      });
    }

    function persist() {
      return store.save({ items: state.items, tags: state.tags }).catch(function (err) {
        toast('مش قادر يحفظ');
        console.error(err);
      });
    }

    // ---------- helpers ----------
    var toastTimer = null;
    function toast(msg) {
      el.toast.textContent = msg;
      el.toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
    }
    api.toast = toast;

    function visible() {
      var items = state.items.filter(function (it) {
        if (state.status === 'unopened' && !C.isUnopened(it)) return false;
        if (state.status !== 'all' && state.status !== 'unopened' && it.status !== state.status) return false;
        if (state.tag && !C.hasTag(it, state.tag)) return false;
        return C.matches(it, state.q);
      });
      if (state.sort === 'old') {
        items = items.slice().sort(function (a, b) { return String(a.addedAt).localeCompare(String(b.addedAt)); });
      } else if (state.sort === 'tag') {
        items = items.slice().sort(function (a, b) {
          var at = (a.tags || [])[0] || '\uffff';
          var bt = (b.tags || [])[0] || '\uffff';
          if (at !== bt) return at.localeCompare(bt, 'ar');
          return String(b.addedAt).localeCompare(String(a.addedAt));
        });
      }
      return items;
    }

    function addTag(name) {
      var t = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 32);
      if (!t) return '';
      if (state.tags.indexOf(t) === -1) {
        state.tags.push(t);
        state.tags.sort(function (a, b) { return a.localeCompare(b, 'ar'); });
      }
      return t;
    }

    // ---------- render ----------
    function render() {
      var total = state.items.length;
      var unopened = state.items.filter(C.isUnopened).length;
      if (el.count) el.count.textContent = total;
      if (el.unopened) el.unopened.textContent = 'لسه مفتوحش: ' + unopened + ' من ' + total;

      // status chips
      var counts = { all: total, unopened: unopened };
      C.STATUSES.forEach(function (s) { counts[s.id] = 0; });
      state.items.forEach(function (it) { counts[it.status] = (counts[it.status] || 0) + 1; });

      var chips = [{ id: 'all', label: 'الكل' }, { id: 'unopened', label: 'لسه مفتوحش' }].concat(C.STATUSES);
      el.chips.innerHTML = chips.map(function (c) {
        var on = state.status === c.id;
        return '<button class="chip" type="button" data-status="' + c.id + '" aria-pressed="' + on + '">' +
          esc(c.label) + '<span class="n">' + (counts[c.id] || 0) + '</span></button>';
      }).join('');

      // tag chips
      var tcounts = C.tagCounts(state.items, state.tags);
      var tagNames = Object.keys(tcounts).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
      el.tagChips.innerHTML =
        '<button class="chip" type="button" data-tag="" aria-pressed="' + (state.tag === null) + '">كل التصنيفات</button>' +
        tagNames.map(function (t) {
          return '<span class="tag-chip-wrap">' +
            '<button class="chip" type="button" data-tag="' + esc(t) + '" aria-pressed="' + (state.tag === t) + '">' +
            esc(t) + '<span class="n">' + (tcounts[t] || 0) + '</span></button>' +
            '<button class="tag-del" type="button" data-deltag="' + esc(t) + '" title="حذف التصنيف" aria-label="حذف التصنيف ' + esc(t) + '">×</button>' +
            '</span>';
        }).join('') +
        '<button class="chip new-tag" type="button" data-newtag="1">＋ تصنيف</button>';

      // list
      var items = visible();
      el.list.innerHTML = items.map(card).join('');
      var hasAny = state.items.length > 0;
      el.empty.hidden = items.length > 0;
      if (!items.length) {
        el.emptyTitle.textContent = hasAny ? 'مفيش نتايج.' : 'الصندوق فاضي.';
        el.emptySub.textContent = hasAny
          ? 'جرّب كلمة تانية أو شيل الفلتر.'
          : 'شارك أي لينك من أي تطبيق واختار «صندوق اللينكات»، أو الصقه فوق.';
      }
      var label = items.length === state.items.length ? 'الكل' : 'المعروض';
      document.querySelectorAll('#csvBtn, #docxBtn, #copyBtn').forEach(function (b) {
        b.textContent = b.id === 'csvBtn' ? 'CSV (' + items.length + ')'
          : b.id === 'docxBtn' ? 'Word (' + items.length + ')'
          : 'نسخ ' + label;
      });
    }

    function card(it) {
      var tags = (it.tags || []).map(function (t) {
        return '<button class="tag-pill" type="button" data-act="unTag" data-tag="' + esc(t) + '" title="شيل التصنيف">' + esc(t) + ' ×</button>';
      }).join('');
      var statusOpts = C.STATUSES.map(function (s) {
        return '<option value="' + s.id + '"' + (it.status === s.id ? ' selected' : '') + '>' + esc(s.label) + '</option>';
      }).join('');
      var openPanel = state.openPanel === it.id;
      var panel = '';
      if (openPanel) {
        var picker = state.tags.map(function (t) {
          var on = C.hasTag(it, t);
          return '<label class="tag-opt"><input type="checkbox" data-act="toggleTag" data-tag="' + esc(t) + '"' + (on ? ' checked' : '') + '><span>' + esc(t) + '</span></label>';
        }).join('');
        panel = '<div class="panel">' +
          '<div class="panel-title">تصنيفات اللينك</div>' +
          (picker ? '<div class="tag-opts">' + picker + '</div>' : '<p class="muted">مفيش تصنيفات لسه — اكتب اسم تحت.</p>') +
          '<div class="row"><input type="text" data-act="newTagInput" placeholder="تصنيف جديد…" maxlength="32" dir="auto">' +
          '<button class="btn mini primary" type="button" data-act="addNewTag">أضف</button></div>' +
          '</div>';
      }
      var noteEdit = state.noteEdit === it.id
        ? '<div class="note-edit"><textarea rows="2" data-act="noteInput" dir="auto">' + esc(it.note || '') + '</textarea>' +
          '<div class="row"><button class="btn mini primary" type="button" data-act="saveNote">حفظ الملاحظة</button>' +
          '<button class="btn mini ghost" type="button" data-act="cancelNote">إلغاء</button></div></div>'
        : '';
      return '<article class="card' + (it.status === 'dropped' ? ' is-dropped' : '') + '" data-id="' + esc(it.id) + '">' +
        '<div class="card-top"><span class="badge">' + esc(it.platform) + '</span>' +
        '<span class="date">' + esc(C.fmtDate(it.addedAt)) + '</span>' +
        (state.confirmDel === it.id
          ? '<button class="btn mini danger" type="button" data-act="delYes">متأكد؟</button>' +
            '<button class="btn mini ghost" type="button" data-act="delNo">لا</button>'
          : '<button class="icon-btn" type="button" data-act="del" aria-label="حذف" title="حذف">×</button>') +
        '</div>' +
        '<h3><a href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + '</a></h3>' +
        '<div class="url">' + esc(C.domainOf(it.url)) + '</div>' +
        (tags ? '<div class="tags">' + tags + '</div>' : '') +
        (it.note ? '<div class="note">' + esc(it.note) + '</div>' : '') +
        noteEdit + panel +
        '<div class="actions">' +
        '<button class="btn mini" type="button" data-act="open">افتح</button>' +
        '<select class="status-select st-' + esc(it.status) + '" data-act="status" aria-label="الحالة">' + statusOpts + '</select>' +
        '<button class="btn mini" type="button" data-act="tag">تصنيف' + ((it.tags || []).length ? ' (' + it.tags.length + ')' : '') + '</button>' +
        '<button class="btn mini" type="button" data-act="note">ملاحظة</button>' +
        '</div></article>';
    }

    // ---------- mutations ----------
    function itemById(id) {
      for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
      return null;
    }

    function updateItem(id, patch) {
      var it = itemById(id);
      if (!it) return;
      Object.keys(patch).forEach(function (k) { it[k] = patch[k]; });
      persist();
      render();
    }

    function addLink(rawText, extra) {
      extra = extra || {};
      var url = C.extractUrl(rawText) || C.extractUrl(extra.url || '');
      if (!url) { toast('مفيش لينك في النص'); return null; }
      var dup = C.findDuplicate(state.items, url);
      if (dup) {
        state.q = '';
        state.status = 'all';
        state.tag = null;
        render();
        var node = el.list.querySelector('[data-id="' + dup.id + '"]');
        if (node) {
          node.classList.add('hit');
          node.scrollIntoView({ block: 'center', behavior: 'smooth' });
          setTimeout(function () { node.classList.remove('hit'); }, 1600);
        }
        toast('اللينك موجود بالفعل');
        return dup;
      }
      var leftover = C.textWithoutUrls(rawText || '');
      var item = C.makeItem({
        url: url,
        title: extra.title || '',
        note: extra.note || (leftover && leftover.length > 2 ? leftover.slice(0, 200) : ''),
        tags: extra.tags || [],
        status: extra.status || 'new'
      });
      state.items.unshift(item);
      persist();
      render();
      return item;
    }
    api.addLink = addLink;

    // ---------- exports ----------
    function download(blob, name) {
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
    }

    function exportCSV() {
      var items = visible();
      if (!items.length) { toast('مفيش حاجة تتصدّر'); return; }
      download(new Blob([C.toCSV(items)], { type: 'text/csv;charset=utf-8' }), 'linkbox-' + C.fileStamp() + '.csv');
      toast('نزل ملف CSV');
    }

    function exportDocx() {
      var items = visible();
      if (!items.length) { toast('مفيش حاجة تتصدّر'); return; }
      var bytes = D.build(items, {
        title: 'صندوق اللينكات',
        subtitle: items.length + ' لينك — اتصدّر ' + C.fmtDate(new Date().toISOString()),
        statusLabel: C.statusLabel,
        fmtDate: C.fmtDate
      });
      download(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        'linkbox-' + C.fileStamp() + '.docx');
      toast('نزل ملف Word');
    }

    function copyAll() {
      var items = visible();
      if (!items.length) { toast('مفيش حاجة تنسخ'); return; }
      var text = C.toTextList(items);
      var done = function () { toast('اتنسخ ' + items.length + ' لينك'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else fallback();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('النسخ مش متاح هنا'); }
        ta.remove();
      }
    }
    api.exportCSV = exportCSV;
    api.exportDocx = exportDocx;

    function importCSV(file) {
      var reader = new FileReader();
      reader.onload = function () {
        var incoming = C.itemsFromCSV(String(reader.result || ''));
        if (!incoming.length) { toast('ملف CSV مفهوش لينكات'); return; }
        var added = 0, skipped = 0;
        incoming.forEach(function (it) {
          if (C.findDuplicate(state.items, it.url)) { skipped++; return; }
          (it.tags || []).forEach(addTag);
          state.items.unshift(it);
          added++;
        });
        state.items = C.sortItems(state.items);
        persist();
        render();
        toast('اتضاف ' + added + (skipped ? ' · اتخطى ' + skipped + ' مكرر' : ''));
      };
      reader.readAsText(file, 'utf-8');
    }

    // ---------- events ----------
    function cardIdFrom(node) {
      var card = node.closest('.card');
      return card ? card.getAttribute('data-id') : null;
    }

    el.list.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-act]');
      if (!btn) return;
      var id = cardIdFrom(btn);
      var it = id ? itemById(id) : null;
      var act = btn.getAttribute('data-act');

      if (act === 'open') {
        if (it) window.open(it.url, '_blank', 'noopener');
        return;
      }
      if (act === 'del') { state.confirmDel = id; render(); return; }
      if (act === 'delNo') { state.confirmDel = null; render(); return; }
      if (act === 'delYes') {
        state.items = state.items.filter(function (x) { return x.id !== id; });
        state.confirmDel = null;
        persist(); render(); toast('اتحذف');
        return;
      }
      if (act === 'tag') { state.openPanel = state.openPanel === id ? null : id; render(); return; }
      if (act === 'unTag') {
        if (it) {
          var t = btn.getAttribute('data-tag');
          updateItem(id, { tags: (it.tags || []).filter(function (x) { return x !== t; }) });
        }
        return;
      }
      if (act === 'toggleTag') {
        if (!it) return;
        var tag = btn.getAttribute('data-tag');
        var list = (it.tags || []).slice();
        var at = list.indexOf(tag);
        if (at === -1) list.push(tag); else list.splice(at, 1);
        updateItem(id, { tags: list });
        return;
      }
      if (act === 'addNewTag') {
        var input = btn.closest('.panel').querySelector('[data-act="newTagInput"]');
        var name = addTag(input.value);
        if (!name) { toast('اكتب اسم التصنيف'); return; }
        if (it) updateItem(id, { tags: (it.tags || []).concat([name]) });
        else { persist(); render(); }
        return;
      }
      if (act === 'note') { state.noteEdit = state.noteEdit === id ? null : id; render(); return; }
      if (act === 'cancelNote') { state.noteEdit = null; render(); return; }
      if (act === 'saveNote') {
        var ta = btn.closest('.note-edit').querySelector('[data-act="noteInput"]');
        updateItem(id, { note: ta.value.trim() });
        state.noteEdit = null;
        render();
        toast('اتحفظت الملاحظة');
        return;
      }
    });

    el.list.addEventListener('change', function (ev) {
      var sel = ev.target.closest('[data-act="status"]');
      if (!sel) return;
      var id = cardIdFrom(sel);
      updateItem(id, { status: sel.value });
      toast('الحالة: ' + C.statusLabel(sel.value));
    });

    el.list.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && ev.target.matches('[data-act="newTagInput"]')) {
        ev.preventDefault();
        var btn = ev.target.closest('.panel').querySelector('[data-act="addNewTag"]');
        if (btn) btn.click();
      }
      if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && ev.target.matches('[data-act="noteInput"]')) {
        var save = ev.target.closest('.note-edit').querySelector('[data-act="saveNote"]');
        if (save) save.click();
      }
    });

    el.chips.addEventListener('click', function (ev) {
      var chip = ev.target.closest('[data-status]');
      if (!chip) return;
      state.status = chip.getAttribute('data-status');
      render();
    });

    el.tagChips.addEventListener('click', function (ev) {
      var del = ev.target.closest('[data-deltag]');
      if (del) {
        var name = del.getAttribute('data-deltag');
        if (!window.confirm('تحذف التصنيف «' + name + '» من كل اللينكات؟')) return;
        state.tags = state.tags.filter(function (t) { return t !== name; });
        state.items.forEach(function (it) {
          it.tags = (it.tags || []).filter(function (t) { return t !== name; });
        });
        if (state.tag === name) state.tag = null;
        persist(); render();
        return;
      }
      var nw = ev.target.closest('[data-newtag]');
      if (nw) {
        var v = window.prompt('اسم التصنيف الجديد:');
        var t = addTag(v);
        if (t) { persist(); render(); toast('اتضاف تصنيف «' + t + '»'); }
        return;
      }
      var chip = ev.target.closest('[data-tag]');
      if (!chip) return;
      var val = chip.getAttribute('data-tag');
      state.tag = val === '' ? null : val;
      render();
    });

    el.search.addEventListener('input', function () { state.q = el.search.value; render(); });
    el.sort.addEventListener('change', function () { state.sort = el.sort.value; render(); });
    el.moreBtn.addEventListener('click', function () {
      el.addExtra.hidden = !el.addExtra.hidden;
      if (!el.addExtra.hidden && el.title) el.title.focus();
    });

    function submitAdd() {
      var text = el.paste ? el.paste.value : '';
      var item = addLink(text, {
        title: el.title ? el.title.value : '',
        note: el.note ? el.note.value : ''
      });
      if (item) {
        if (el.paste) el.paste.value = '';
        if (el.title) el.title.value = '';
        if (el.note) el.note.value = '';
        toast('اتحفظ');
      }
      if (el.paste) el.paste.focus();
    }

    if (el.addBtn) el.addBtn.addEventListener('click', function () {
      if (isPopup && el.paste && el.paste.offsetParent === null) {
        var card = rootEl.querySelector('#addCard');
        if (card) { card.hidden = false; el.paste.focus(); return; }
      }
      submitAdd();
    });
    var addConfirm = rootEl.querySelector('#addConfirm');
    if (addConfirm) addConfirm.addEventListener('click', submitAdd);
    if (el.paste) el.paste.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); submitAdd(); }
    });

    rootEl.querySelector('#csvBtn').addEventListener('click', exportCSV);
    rootEl.querySelector('#docxBtn').addEventListener('click', exportDocx);
    rootEl.querySelector('#copyBtn').addEventListener('click', copyAll);
    rootEl.querySelector('#importBtn').addEventListener('click', function () { el.file.click(); });
    el.file.addEventListener('change', function () {
      if (el.file.files && el.file.files[0]) importCSV(el.file.files[0]);
      el.file.value = '';
    });

    if (el.saveTab && opts.onSaveTab) {
      el.saveTab.addEventListener('click', function () { opts.onSaveTab(api); });
    }

    api.refresh = load;
    api.state = state;
    api.ready = load();
    return api;
  }

  root.LinkBoxUI = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
