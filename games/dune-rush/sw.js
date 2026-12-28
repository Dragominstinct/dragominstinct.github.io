// Service worker للعبة: كل الملفات بتتخزن عشان اللعبة تفتح أوفلاين.
const CACHE = 'dune-rush-v142';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './vendor/three.min.js',
  './js/main.js', './js/terrain.js', './js/car.js', './js/car-model.js', './js/quality.js', './js/fx.js',
  './js/oasis.js', './js/fracture.js', './js/scorpion.js', './js/audio.js',
  './js/controls.js', './js/race.js', './js/hud.js', './js/util.js', './js/track.js', './js/merge.js',
  './vendor/gltfloader.min.js',
  './vendor/draco/draco_decoder.js',
  './vendor/draco/draco_wasm_wrapper.js',
  './vendor/draco/draco_decoder.wasm',
  './assets/car.glb',
  './icons/dune-rush.webp',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(
    ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})),
  )));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE && k.startsWith('dune-rush-')).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // التنقّل: الشبكة الأول، والكاش لما النت يقطع — كده أي نشر جديد يوصل
  // للتطبيق المثبّت من أول فتحة بدل ما يفضل على نسخة الكاش القديمة.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(new Request(req.url, { cache: 'no-store' }));
        if (res && res.ok) { const c = await caches.open(CACHE); c.put('./index.html', res.clone()); }
        return res;
      } catch (err) {
        return (await caches.match('./index.html', { ignoreSearch: true })) || new Response('offline', { status: 503 });
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) {
      fetch(req).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
      }).catch(() => {});
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const fallback = await caches.match('./index.html');
      return fallback || new Response('offline', { status: 503 });
    }
  })());
});
