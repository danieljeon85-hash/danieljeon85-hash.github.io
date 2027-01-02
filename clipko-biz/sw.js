/* Clipko v2 · 서비스워커 — 페이지는 네트워크 우선, 자산은 캐시 우선(뒤에서 갱신) */
const V = 'clipko-20270102-v21l';
const Q = '?v=v21l';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'cloud.js',
  'app.css' + Q,
  'renderer.js' + Q,
  'core.js' + Q,
  'family.js' + Q,
  'biz.js' + Q,
  'assets/example-reel.mp4',
  'assets/example-reel.jpg',
  'assets/family-example-reel.mp4',
  'assets/family-example-reel.jpg',
  'assets/hero-winter-latte.jpg',
  'assets/sample-snow.webp',
  'assets/bgm/warm.m4a',
  'assets/bgm/bright.m4a',
  'assets/fonts/PretendardVariable.woff2',
  'assets/fonts/Gaegu-Bold.woff2',
  'icons/icon-192.png' + Q,
  'icons/icon-512.png' + Q,
  'icons/apple-touch-icon.png' + Q,
  'icons/favicon-32.png' + Q,
  'icons/favicon.svg' + Q
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V && k.indexOf('clipko-') === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.headers.get('range')) return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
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
