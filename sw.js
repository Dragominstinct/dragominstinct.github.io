// Service worker for the games hub at the site root.
//
// Chrome only offers a real install ("تثبيت التطبيق") when the page has a
// manifest AND a service worker with a fetch handler. With no worker at all the
// hub fell back to a plain shortcut ("إضافة إلى الشاشة الرئيسية"). This file is
// that missing piece, and nothing more than that.
//
// The rules:
//   - a navigation is network-first, so opening the hub always asks the server
//     first and a new publish is never stuck behind a stale cache;
//   - the hub shell (page, manifest, icons) is kept so the hub still opens with
//     no connection, and it refreshes itself in the background on each visit;
//   - /games/ is never intercepted. Every game has its own update path, and
//     egypt has its own worker; caching games here would pin them to old builds.
//   - build.json is never cached: the game pages read it to notice a new publish.
//
// Bump CACHE in the same commit that changes the shell.
const CACHE = 'hub-shell-v1';
const SHELL = ['/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
const BYPASS = /^\/(games\/|sw\.js$|build\.json$)/;

self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(
        caches.open(CACHE).then((c) =>
            Promise.all(
                ['/', ...SHELL].map((u) =>
                    c.add(new Request(u, { cache: 'reload' })).catch(() => {}),
                ),
            ),
        ),
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('hub-')).map((k) => caches.delete(k))),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (BYPASS.test(url.pathname)) return;

    // Navigation: the server first, the cached shell only when the network fails.
    if (req.mode === 'navigate') {
        e.respondWith(
            (async () => {
                try {
                    const res = await fetch(req);
                    if (res && res.ok) {
                        const c = await caches.open(CACHE);
                        c.put('/index.html', res.clone());
                    }
                    return res;
                } catch {
                    return (
                        (await caches.match('/index.html')) ||
                        (await caches.match('/')) ||
                        Response.error()
                    );
                }
            })(),
        );
        return;
    }

    // Shell assets: answer from the cache, refresh it in the background.
    if (SHELL.includes(url.pathname)) {
        e.respondWith(
            (async () => {
                const c = await caches.open(CACHE);
                const hit = await c.match(url.pathname);
                const net = fetch(req)
                    .then((res) => {
                        if (res && res.ok) c.put(url.pathname, res.clone());
                        return res;
                    })
                    .catch(() => null);
                return hit || (await net) || Response.error();
            })(),
        );
    }
});
