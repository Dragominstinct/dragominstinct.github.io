// Offline shell for the installed app, and the update path that gets a new
// publish onto a phone that installed the old one.
//
// The first version of this file cached everything cache-first, including the
// navigation request. An installed app therefore kept serving the index.html it
// installed with, and every deploy after that was invisible on his phone: the
// screenshot he sent was generation 50 while the site was generation 51.
//
// The rules now:
//   - the cache is named for the build, so a new build gets a new cache;
//   - a navigation is network-first, so opening the app checks the server and
//     takes the new index.html (and therefore the new hashed bundle);
//   - everything else is stale-while-revalidate, so the app still opens with no
//     connection and picks up new files in the background;
//   - activate deletes every cache that is not the current build's.
//
// CACHE carries the build number. Bump it in the same commit as version.json.
const BUILD = '105';
const CACHE = 'empires-gen' + BUILD;
const SHELL = ['./', './index.html', './manifest.webmanifest', './version.json'];

// The build writes dist/precache.json: every file it produced. The worker caches all
// of them at install, so the first visit is enough and the app opens with no network.
// Caching only the shell was not enough: index.html came back offline but the hashed
// bundle behind it did not, and the installed app opened blank.
async function precache(c) {
    let files = SHELL;
    try {
        const res = await fetch(new Request('./precache.json', { cache: 'reload' }));
        if (res.ok) {
            const list = await res.json();
            if (list && Array.isArray(list.files) && list.files.length) files = list.files.concat(SHELL);
        }
    } catch {
        /* no manifest: the shell alone, as before */
    }
    await Promise.all(
        files.map((u) =>
            c.add(new Request(u, { cache: 'reload' })).catch(() => {}),
        ),
    );
}

// Never cached: the worker itself and the version stamp must always come from
// the network, or the app cannot notice a new build.
const BYPASS = /(^|\/)(sw\.js|version\.json)$/;

self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(
        caches.open(CACHE).then((c) => precache(c)),
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('empires-')).map((k) => caches.delete(k))))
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

    // A navigation is the one request that decides which build the app runs.
    // Network first, no-store so no HTTP cache can hand back the old page.
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }))
                .then((res) => put(req, res))
                .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))),
        );
        return;
    }

    // Everything else: serve the cached copy at once, refresh it in the
    // background so the next open has the new file.
    e.respondWith(
        caches.match(req).then((hit) => {
            const net = fetch(req)
                .then((res) => put(req, res))
                .catch(() => null);
            if (hit) {
                e.waitUntil(net);
                return hit;
            }
            return net.then((res) => res || caches.match('./index.html'));
        }),
    );
});
