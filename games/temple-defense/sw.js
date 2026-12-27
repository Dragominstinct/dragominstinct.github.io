// Service worker للعبة: تخزين كامل عشان تفتح أوفلاين، وتنقّل من الشبكة الأول
// عشان أي نشر جديد يوصل للتطبيق المثبّت من أول فتحة.
const CACHE = 'temple-defense-v120';
const ASSETS = ['./', './index.html', './icon-256.png', '../shared/core.js'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(
    ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})),
  )));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE && k.startsWith('temple-defense-')).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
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
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res && res.ok) { const c = caches.open(CACHE); c.put(req, res.clone()); }
    return res;
  }).catch(() => null)));
});
