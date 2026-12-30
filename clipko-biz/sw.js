/* Clipko Biz · B2B 마케팅 자동완성 · 오프라인 캐시 (network-first for pages, cache-first for assets) */
const V = 'clipko-biz-20261230biz21';
const Q = '?v=20261230biz21';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'cloud.js',
  'assets/brand-b1-icon.png' + Q,
  'splash/splash-icon.png',
  'assets/hero-winter-latte.jpg',
  'assets/demo-showreel-biz.jpg',
  'assets/shield-demo.jpg',
  'assets/fonts/SUIT-Variable.woff2',
  'assets/fonts/InstrumentSerif-Italic.woff2',
  'assets/fonts/InstrumentSerif-Regular.woff2',
  'assets/fonts/Gaegu-Bold.woff2',
  'icons/icon-192.png' + Q,
  'icons/icon-512.png' + Q,
  'icons/apple-touch-icon.png' + Q,
  'icons/favicon.png' + Q
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.headers.get('range')) return; /* 영상 Range 요청은 캐시하지 않고 네트워크로 */
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/clipko-biz/') || url.pathname.endsWith('/clipko-biz/index.html');
  if (isPage) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(V).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(V).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
