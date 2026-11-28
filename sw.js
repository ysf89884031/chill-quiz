/* CHILL 益智問答：離線快取（service worker）
   VERSION 與 ASSETS 由 tools/build.py 自動產生；版本變了，瀏覽器就會在背景下載新版。 */
/* BUILD:START */
const VERSION = '2026.11.28-c0d9da';
const ASSETS = [
  "./",
  "js/version.js",
  "assets/fonts/display-800-0.woff2",
  "assets/fonts/tc-500-0.woff2",
  "assets/fonts/tc-500-1.woff2",
  "assets/fonts/tc-500-2.woff2",
  "assets/fonts/tc-700-0.woff2",
  "assets/fonts/tc-700-1.woff2",
  "assets/fonts/tc-700-2.woff2",
  "assets/fonts/tc-900-0.woff2",
  "assets/fonts/tc-900-1.woff2",
  "assets/fonts/tc-900-2.woff2",
  "assets/icon.svg",
  "bank/cold.js",
  "css/app.css",
  "css/fonts.css",
  "css/presenter.css",
  "index.html",
  "js/app.js",
  "js/core.js",
  "js/display.js",
  "js/presenter.js",
  "js/sound.js",
  "js/types/mcq.js",
  "manifest.webmanifest",
  "presenter.html",
  "themes/cold.js"
];
/* BUILD:END */

const CACHE = 'chillquiz-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) =>
    fetch(new Request(u, { cache: 'reload' })).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => null)
  ))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('chillquiz-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'skipWaiting') self.skipWaiting();
  if (d.type === 'status' && e.ports[0]) {
    caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) => c.match(u)))).then((hits) => {
      e.ports[0].postMessage({ version: VERSION, total: ASSETS.length, cached: hits.filter(Boolean).length });
    });
  }
});

// 先用快取（離線、不受網速影響），快取沒有才連網
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && new URL(req.url).pathname.endsWith('/')) c.put(req, r.clone());
    return r;
  }).catch(() => (req.mode === 'navigate' ? c.match('index.html') : Response.error())))));
});
