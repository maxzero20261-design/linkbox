/* sw.js — offline shell for صندوق اللينكات (works at a domain root or a sub-path) */
var CACHE = 'linkbox-v3';
var SCOPE = self.registration.scope; // absolute, ends with "/"
var FILES = [
  '', 'index.html', 'styles.css', 'core.js', 'docx.js', 'ui.js', 'app.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'
];
var ASSETS = FILES.map(function (p) { return SCOPE + p; });

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ASSETS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;
  if (url.href.indexOf(SCOPE) !== 0) return;

  // pages: network first so updates land, cache as the offline fallback
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(SCOPE + 'index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match(SCOPE + 'index.html').then(function (hit) {
          return hit || caches.match(SCOPE);
        });
      })
    );
    return;
  }

  // static files: network first, cache as the offline fallback
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req);
    })
  );
});
