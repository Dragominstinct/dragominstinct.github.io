/* Metro BuildIt ISO — أوفلاين كامل */
const CACHE = 'metro-buildit-iso-v140';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './art.js',
  './game.js',
  './three.module.min.js',
  './manifest.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
    // التنقّل: الشبكة الأول عشان أي نشر جديد يوصل للتطبيق المثبّت، والكاش لما النت يقطع.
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

  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
