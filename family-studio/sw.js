/* Clipko · 원클릭 AI 영상 스튜디오 · 오프라인 캐시 (network-first for pages, cache-first for assets) */
const V = 'clipko-20261231-clipko19';
const Q = '?v=20261231clipko19';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'cloud.js',
  'assets/sample-snow.webp',
  'assets/demo-showreel-family.jpg',
  'splash/splash-icon.png',
  'assets/fonts/PretendardVariable.woff2',
  'assets/fonts/Gaegu-Bold.woff2',
  '../clipko-biz/assets/fonts/InstrumentSerif-Italic.woff2', /* clipko19 · 랜딩 「one moment.」 에디토리얼 세리프 (sibling 공유 폰트) */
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

  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/family-studio/') || url.pathname.endsWith('/family-studio/index.html');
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
