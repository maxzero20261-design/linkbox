/* app.js — PWA shell: local storage, share-target intake, service worker */
(function () {
  'use strict';
  var C = window.LinkBoxCore;
  var KEY = 'linkbox.v1';

  var store = {
    load: function () {
      try {
        var raw = localStorage.getItem(KEY);
        var d = raw ? JSON.parse(raw) : null;
        return Promise.resolve({
          items: (d && d.items) || [],
          tags: (d && d.tags) || []
        });
      } catch (e) {
        return Promise.resolve({ items: [], tags: [] });
      }
    },
    save: function (state) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ v: 1, items: state.items, tags: state.tags }));
        return Promise.resolve();
      } catch (e) {
        return Promise.reject(e);
      }
    }
  };

  var app = window.LinkBoxUI.mount(document.getElementById('app'), {
    store: store,
    variant: 'pwa'
  });

  // ---------- Web Share Target intake (?share=1&title=..&text=..&url=..) ----------
  function banner(item) {
    var host = document.querySelector('#app .app');
    if (!host) return;
    var old = document.getElementById('shareBanner');
    if (old) old.remove();
    var box = document.createElement('section');
    box.className = 'share-banner';
    box.id = 'shareBanner';
    var title = document.createElement('p');
    title.className = 'share-title';
    title.textContent = 'اتحفظ في الصندوق ✓';
    var sub = document.createElement('p');
    sub.className = 'share-sub';
    sub.textContent = item ? item.title + ' — ' + C.domainOf(item.url) : '';
    var row = document.createElement('div');
    row.className = 'share-actions';
    if (item) {
      var open = document.createElement('button');
      open.className = 'btn primary';
      open.type = 'button';
      open.textContent = 'افتح اللينك';
      open.addEventListener('click', function () { window.open(item.url, '_blank', 'noopener'); });
      row.appendChild(open);
    }
    var ok = document.createElement('button');
    ok.className = 'btn ghost';
    ok.type = 'button';
    ok.textContent = 'تمام';
    ok.addEventListener('click', function () { box.remove(); });
    row.appendChild(ok);
    box.appendChild(title);
    box.appendChild(sub);
    box.appendChild(row);
    var header = host.querySelector('.app-header');
    if (header && header.nextSibling) host.insertBefore(box, header.nextSibling);
    else host.insertBefore(box, host.firstChild);
    setTimeout(function () { if (box.isConnected) box.remove(); }, 20000);
  }

  function handleShare() {
    var p = new URLSearchParams(location.search);
    var looksShared = p.has('share') || p.has('url') || p.has('text') || p.has('title');
    if (!looksShared) return;

    var title = p.get('title') || '';
    var text = p.get('text') || '';
    var url = p.get('url') || '';

    // a shared title that is only the URL itself is not a real title
    var cleanTitle = title && !/^https?:\/\//i.test(title.trim()) ? title.trim() : '';
    if (C.normalizeUrl(cleanTitle) === C.normalizeUrl(url)) cleanTitle = '';

    var found = C.extractUrl(url) || C.extractUrl(text);
    if (found) {
      var item = app.addLink(url || text, { title: cleanTitle, url: url });
      banner(item);
      app.toast('اتحفظ في الصندوق');
    } else {
      var paste = document.querySelector('#pasteInput');
      if (paste) { paste.value = text || title || ''; paste.focus(); }
      app.toast('مفيش لينك في النص — اظبطه وأضفه');
    }
    // clean the URL so a refresh doesn't add it twice
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
  }

  app.ready.then(function () {
    handleShare();
    if (new URLSearchParams(location.search).has('add')) {
      var paste = document.querySelector('#pasteInput');
      if (paste) paste.focus();
    }
  });

  // ---------- service worker ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (e) {
        console.warn('SW registration failed', e);
      });
    });
  }
})();
