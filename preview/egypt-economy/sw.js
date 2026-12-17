// Offline shell for the economy preview (preview/egypt-economy).
//
// The bundle in this folder registers ./sw.js and then, when it has a
// controller, fetches ./version.json and compares its `build` with the build
// the bundle was compiled with. Two rules follow from that:
//
//   - version.json must carry the SAME build as the bundle (93). If it carried
//     a newer number the app would delete its caches, unregister this worker and
//     reload itself on every open.
//   - the cache is named empires-gen<build>, the prefix the bundle cleans up,
//     and the worker itself is never cached.
//
// Strategy: navigation network-first (so a new publish shows up immediately),
// everything else stale-while-revalidate (so the app opens with no connection
// and picks up new files in the background). Nothing is precached in bulk: the
// map images in this folder are ~20 MB and caching them all on install would be
// slow on a phone; they are cached the first time they are used.
const BUILD = '93';
const CACHE = 'empires-gen' + BUILD;
const SHELL = ['./', './index.html', './manifest.webmanifest', './economy.js'];
const BYPASS = /(^|\/)(sw\.js|version\.json)$/;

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
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('empires-gen')).map((k) => caches.delete(k))))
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
            const net = fetch(req)
                .then((res) => put(req, res))
                .catch(() => null);
            if (hit) {
                e.waitUntil(net);
                return hit;
            }
            return net.then((res) => res || Response.error());
        }),
    );
});
