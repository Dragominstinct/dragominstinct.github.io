// يخلي اللعبة تشتغل أوفلاين بعد أول تحميل
const CACHE = 'last-one-standing-v151';
const CORE = [
  './',
  './index.html',
  './game.js',
  './world.js',
  './fighter.js',
  './rig.js',
  './audio.js',
  './rifle.js',
  './models-manifest.js',
  './lobby.css',
  './lobby.js',
  './fonts/cairo-arabic.woff2',
  './lobby-img/lobby-portrait.webp',
  './lobby-img/lobby-landscape.webp',
  './lobby-img/avatar.webp',
  './lobby-img/card-sky.webp',
  './lobby-img/map-thumb.webp',
  './vendor/three.module.min.js',
  './vendor/jsm/loaders/GLTFLoader.js',
  './vendor/jsm/utils/BufferGeometryUtils.js',
  './vendor/jsm/utils/SkeletonUtils.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => {})
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // الموديلات والملفات الثابتة: الكاش الأول
  if (/\.(glb|js|css|png|webp)$/.test(url.pathname) || url.pathname.endsWith('/')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
