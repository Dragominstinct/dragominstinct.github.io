// بلياردو نيو كلاسيك — أوفلاين + وصول التحديث للتطبيق المثبّت.
// الكاش باسم رقم البناء، فكل بناء جديد بيجيب كاش جديد.
// فتح التطبيق (navigation) بيجيب من الشبكة الأول، والباقي من الكاش وبيتحدّث في الخلفية.
const BUILD = '145';
const CACHE = 'pool-gen' + BUILD;
const SHELL = ['./', './index.html'];
const BYPASS = /(^|\/)(sw\.js|build\.json)$/;

self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(
        caches.open(CACHE).then((c) =>
            Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))),
        ),
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('pool-gen')).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('message', (e) => {
    if (e.data === 'skip-waiting') self.skipWaiting();
});

function put(req, res) {
    if (!res || !res.ok || res.type === 'opaque') return res;
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    return res;
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== location.origin) return;
    if (BYPASS.test(url.pathname)) return;

    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }))
                .then((res) => put(req, res))
                .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))),
        );
        return;
    }

    e.respondWith(
        caches.match(req).then((hit) => {
            const net = fetch(req).then((res) => put(req, res)).catch(() => null);
            if (hit) { e.waitUntil(net); return hit; }
            return net.then((res) => res || caches.match('./index.html'));
        }),
    );
});
