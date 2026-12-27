// Service worker لمترو بولت إت: يخزّن اللعبة كاملة عشان تفتح أوفلاين،
// والتنقّل بيتجاب من الشبكة الأول عشان أي نشر جديد يوصل للتطبيق المثبّت.
const CACHE = 'metro-buildit-iso-v1';
const ASSETS = ['./', './index.html', './game.js', './style.css', './art.js', './three.module.min.js', './manifest.json'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(
    ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})),
  )));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE && k.startsWith('metro-buildit-iso-')).map((k) => caches.delete(k)),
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
        const hit = await caches.match('./index.html', { ignoreSearch: true });
        return hit || new Response('offline', { status: 503 });
      }
    })());
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res && res.ok) { const c = caches.open(CACHE); c.put(req, res.clone()); }
    return res;
  }).catch(() => null)));
});
