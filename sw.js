/* Caches the app shell only. Record data is never cached or served from here:
   every /rest/ and /auth/ request belongs to Supabase on another origin and is
   passed straight through to the network. */
var SHELL = 'smao-shell-v35';
var FILES = ['./', './index.html', './config.js',
  './assets/app.js?v=143', './assets/clock.js?v=1', './assets/paged.js?v=2', './assets/inspections.js?v=2', './assets/people.js?v=5', './assets/riskreg.js?v=3', './assets/annual.js?v=2', './assets/app.css?v=45', './assets/roster.css', './assets/stamp.css',
  './assets/hr.js?v=32', './assets/logbook.js?v=16', './assets/policy.js?v=13',
  './assets/keys.js?v=14', './assets/accounts.js?v=2', './assets/emergency.js?v=4',
  './assets/due.js?v=4', './assets/monthly.js?v=2', './manifest.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(FILES.map(function (f) {
      return c.add(new Request(f, { cache: 'reload' })).catch(function () { return null; });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;                       /* writes never come through here */
  if (url.origin !== self.location.origin) return;              /* the database is another origin */
  if (url.pathname.indexOf('/rest/') >= 0 || url.pathname.indexOf('/auth/') >= 0) return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      var copy = r.clone();
      caches.open(SHELL).then(function (c) { c.put(e.request, copy); });
      return r;
    }).catch(function () {
      return caches.match(e.request).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    })
  );
});
