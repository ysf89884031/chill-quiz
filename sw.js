/* CHILL 益智問答：離線快取（service worker）
   VERSION 與 ASSETS 由 tools/build.py 自動產生；版本變了，瀏覽器就會在背景下載新版。 */
/* BUILD:START */
const VERSION = '2026.11.29-62f280';
const ASSETS = [
  "./",
  "js/version.js",
  "assets/audio/ksong/s01-1.mp3",
  "assets/audio/ksong/s01-2.mp3",
  "assets/audio/ksong/s01-3.mp3",
  "assets/audio/ksong/s02-1.mp3",
  "assets/audio/ksong/s02-2.mp3",
  "assets/audio/ksong/s03-1.mp3",
  "assets/audio/ksong/s03-2.mp3",
  "assets/audio/ksong/s03-3.mp3",
  "assets/audio/ksong/s04-1.mp3",
  "assets/audio/ksong/s04-2.mp3",
  "assets/audio/ksong/s04-3.mp3",
  "assets/audio/ksong/s05-1.mp3",
  "assets/audio/ksong/s05-2.mp3",
  "assets/audio/ksong/s06-1.mp3",
  "assets/audio/ksong/s06-2.mp3",
  "assets/audio/ksong/s07-1.mp3",
  "assets/audio/ksong/s07-2.mp3",
  "assets/audio/ksong/s07-3.mp3",
  "assets/audio/ksong/s08-1.mp3",
  "assets/audio/ksong/s08-2.mp3",
  "assets/audio/ksong/s08-3.mp3",
  "assets/audio/ksong/s09-1.mp3",
  "assets/audio/ksong/s09-2.mp3",
  "assets/audio/ksong/s09-3.mp3",
  "assets/fonts/display-800-0.woff2",
  "assets/fonts/tc-500-0.woff2",
  "assets/fonts/tc-500-1.woff2",
  "assets/fonts/tc-500-2.woff2",
  "assets/fonts/tc-500-3.woff2",
  "assets/fonts/tc-700-0.woff2",
  "assets/fonts/tc-700-1.woff2",
  "assets/fonts/tc-700-2.woff2",
  "assets/fonts/tc-700-3.woff2",
  "assets/fonts/tc-900-0.woff2",
  "assets/fonts/tc-900-1.woff2",
  "assets/fonts/tc-900-2.woff2",
  "assets/fonts/tc-900-3.woff2",
  "assets/icon.svg",
  "assets/img/brand/adidas-logo.webp",
  "assets/img/brand/adidas-product.jpg",
  "assets/img/brand/asus-laptop.jpg",
  "assets/img/brand/asus-logo.webp",
  "assets/img/brand/chanel-logo.webp",
  "assets/img/brand/chanel-product.jpg",
  "assets/img/brand/dezheng-logo.webp",
  "assets/img/brand/dezheng-product.jpg",
  "assets/img/brand/ferrari-logo.webp",
  "assets/img/brand/ferrari-product.jpg",
  "assets/img/brand/giant-bike.jpg",
  "assets/img/brand/giant-logo.webp",
  "assets/img/brand/gucci-logo.webp",
  "assets/img/brand/gucci-product.jpg",
  "assets/img/brand/hermes-logo.webp",
  "assets/img/brand/hermes-product.jpg",
  "assets/img/brand/kfc-logo.webp",
  "assets/img/brand/kfc-product.jpg",
  "assets/img/brand/lamborghini-logo.webp",
  "assets/img/brand/lamborghini-product.jpg",
  "assets/img/brand/lv-logo.webp",
  "assets/img/brand/lv-product.jpg",
  "assets/img/brand/mazda-logo.webp",
  "assets/img/brand/mazda-product.jpg",
  "assets/img/brand/mizuno-logo.webp",
  "assets/img/brand/mizuno-shoe.jpg",
  "assets/img/brand/pepsi-can.jpg",
  "assets/img/brand/pepsi-logo.webp",
  "assets/img/brand/porsche-logo.webp",
  "assets/img/brand/porsche-product.jpg",
  "assets/img/brand/puma-logo.webp",
  "assets/img/brand/puma-product.jpg",
  "assets/img/brand/redbull-logo.webp",
  "assets/img/brand/redbull-product.jpg",
  "assets/img/brand/swarovski-bracelet.jpg",
  "assets/img/brand/swarovski-logo.webp",
  "assets/img/brand/tsmc-logo.webp",
  "assets/img/brand/tsmc-wafer.jpg",
  "assets/img/brand/zwilling-knife.jpg",
  "assets/img/brand/zwilling-logo.webp",
  "assets/img/pic/pic-001.jpg",
  "assets/img/pic/pic-002.jpg",
  "assets/img/pic/pic-003.jpg",
  "assets/img/pic/pic-004.jpg",
  "assets/img/pic/pic-005.jpg",
  "assets/img/pic/pic-006.jpg",
  "assets/img/pic/pic-007.jpg",
  "assets/img/pic/pic-008.jpg",
  "assets/img/pic/pic-009.jpg",
  "assets/img/pic/pic-011.jpg",
  "assets/img/pic/pic-012.jpg",
  "assets/img/pic/pic-013.jpg",
  "assets/img/pic/pic-014.jpg",
  "assets/img/pic/pic-015.jpg",
  "assets/img/pic/pic-016.jpg",
  "assets/img/pic/pic-017.jpg",
  "assets/img/pic/pic-018.jpg",
  "assets/img/pic/pic-019.jpg",
  "assets/img/pic/pic-020.jpg",
  "assets/img/pic/pic-021.jpg",
  "assets/img/pic/pic-022.jpg",
  "assets/img/pic/pic-023.jpg",
  "assets/img/pic/pic-024.jpg",
  "assets/img/pic/pic-025.jpg",
  "assets/img/pic/pic-026.jpg",
  "assets/img/pic/pic-027.jpg",
  "assets/img/who/who-001.jpg",
  "assets/img/who/who-002.jpg",
  "bank/brand.js",
  "bank/cold.js",
  "bank/ksong.js",
  "bank/pic.js",
  "bank/tags.json",
  "bank/who.js",
  "css/app.css",
  "css/fonts.css",
  "css/presenter.css",
  "index.html",
  "js/app.js",
  "js/core.js",
  "js/display.js",
  "js/editor-image.js",
  "js/editor-media.js",
  "js/editor.js",
  "js/figure.js",
  "js/media.js",
  "js/presenter.js",
  "js/sound.js",
  "js/types/choice.js",
  "js/types/fill.js",
  "js/types/open.js",
  "js/types/truefalse.js",
  "js/vendor/qrcode.js",
  "manifest.webmanifest",
  "presenter.html",
  "samples/media/anim-life.webm",
  "samples/media/b04a.jpg",
  "samples/media/b04q.jpg",
  "samples/media/b09a.jpg",
  "samples/media/b13a.jpg",
  "samples/media/g-twinkle.mp3",
  "samples/media/h-naruto.mp4",
  "samples/media/logo-ferrari.jpg",
  "samples/media/logo-ferrari.png",
  "samples/media/logo-giant.jpg",
  "samples/media/logo-hermes.jpg",
  "samples/media/logo-kfc.jpg",
  "samples/media/logo-lambo.jpg",
  "samples/media/logo-mazda.jpg",
  "samples/media/logo-porsche.jpg",
  "samples/media/logo-puma.jpg",
  "samples/media/p03a.jpg",
  "samples/media/p08a.jpg",
  "samples/samples.js",
  "templates.html",
  "themes/brand.js",
  "themes/cold.js",
  "themes/ksong.js",
  "themes/pic.js",
  "themes/who.js"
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
