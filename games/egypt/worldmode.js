/* الحرب الكبرى — معاينة خريطة العالم داخل نفس اللعبة.
 *
 * بياناتها من ./world/ (تحميل عند الطلب) وليها مفتاح حفظ خاص بيها:
 * unite-egypt.world.save.v1 — مفتاح حملة الشرق الأوسط ما يتقراش ولا يتكتبش هنا.
 */
(function () {
    var KEY = 'unite-egypt.world.save.v1';
    var W = 18189.47, H = 9114.89;
    var root = null, svg = null, gWorld = null, gDist = null, gRoute = null, gMark = null;
    var idx = null, net = null, loaded = {};
    var view = { k: 1, x: W / 2, y: H / 2 };
    var state = null;
    var sel = null;
    var busy = false;

    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    }
    function load() {
        try {
            var s = localStorage.getItem(KEY);
            if (s) { state = JSON.parse(s); return state; }
        } catch (e) {}
        state = { v: 1, day: 1, owner: {}, capital: null, stage: 'world' };
        save();
        return state;
    }
    function money(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); }

    function el(tag, attrs, parent) {
        var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }

    function applyView() {
        if (!gWorld) return;
        var t = 'translate(' + view.x + ' ' + view.y + ') scale(' + view.k + ') translate(' + (-W / 2) + ' ' + (-H / 2) + ')';
        gWorld.setAttribute('transform', t);
    }

    function drawCountries() {
        if (!idx) return;
        gWorld.innerHTML = '';
        el('rect', { x: 0, y: 0, width: W, height: H, fill: '#20323d' }, gWorld);
        idx.countries.forEach(function (c) {
            el('path', {
                d: c.outline,
                fill: c.color || '#7d8a5f',
                'fill-opacity': 0.72,
                stroke: '#0d1a22',
                'stroke-width': 1.2,
                'vector-effect': 'non-scaling-stroke',
                'data-wc': c.id,
            }, gWorld);
        });
        gDist = el('g', {}, gWorld);
        gRoute = el('g', {}, gWorld);
        gMark = el('g', {}, gWorld);
    }

    function districtsFor(iso) {
        if (loaded[iso]) return loaded[iso];
        loaded[iso] = null;
        fetch('./world/c/' + iso + '.json', { cache: 'force-cache' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                loaded[iso] = d;
                if (d) drawDistricts(iso, d);
            })
            .catch(function () {});
        return null;
    }

    function drawDistricts(iso, d) {
        if (!gDist || !d) return;
        var g = gDist.querySelector('[data-dg="' + iso + '"]');
        if (g) return;
        g = el('g', { 'data-dg': iso }, gDist);
        d.districts.forEach(function (x) {
            var own = state.owner[x.id];
            el('path', {
                d: x.worldD,
                fill: own ? '#c9a227' : 'transparent',
                'fill-opacity': own ? 0.35 : 0,
                stroke: '#f3e6c8',
                'stroke-width': 0.6,
                'vector-effect': 'non-scaling-stroke',
                'data-wd': x.id,
            }, g);
        });
    }

    function maybeLoadDistricts() {
        if (!idx || view.k < 2.2) return;
        var cw = W / view.k, ch = H / view.k;
        var x0 = view.x - cw / 2, y0 = view.y - ch / 2, x1 = view.x + cw / 2, y1 = view.y + ch / 2;
        idx.countries.forEach(function (c) {
            var b = c.wbbox; // [x0,y0,x1,y1] in world coords
            if (!b) return;
            var inside = !(b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1);
            if (inside && !loaded[c.id]) districtsFor(c.id);
        });
    }

    function open() {
        if (root) return;
        load();
        root = document.createElement('div');
        root.className = 'egw-root';
        root.innerHTML =
            '<div class="egw-top">' +
            '<button type="button" class="egw-x" aria-label="إغلاق">✕</button>' +
            '<span class="egw-title">الحرب الكبرى · خريطة العالم</span>' +
            '<span class="egw-info" id="egw-info">…</span>' +
            '</div>' +
            '<svg class="egw-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' +
            '<g id="egw-world"></g></svg>' +
            '<div class="egw-zoom">' +
            '<button type="button" data-z="in" aria-label="تكبير">+</button>' +
            '<button type="button" data-z="out" aria-label="تصغير">−</button>' +
            '<button type="button" data-z="fit" aria-label="الخريطة كلها">⤢</button>' +
            '</div>';
        document.body.appendChild(root);
        svg = root.querySelector('.egw-svg');
        gWorld = root.querySelector('#egw-world');
        root.querySelector('.egw-x').addEventListener('click', close);
        root.querySelectorAll('.egw-zoom button').forEach(function (b) {
            b.addEventListener('click', function () {
                var z = b.getAttribute('data-z');
                if (z === 'fit') { view = { k: 1, x: W / 2, y: H / 2 }; }
                else if (z === 'in') view.k *= 1.8;
                else view.k /= 1.8;
                clamp(); applyView(); maybeLoadDistricts();
            });
        });
        bindGestures();
        var info = root.querySelector('#egw-info');
        info.textContent = 'بحمّل الخريطة…';
        Promise.all([
            fetch('./world/index.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }),
            fetch('./world/network.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }),
        ])
            .then(function (res) {
                idx = res[0];
                net = res[1];
                drawCountries();
                applyView();
                info.textContent = idx.countries.length + ' دولة · ' + net.nodes.length + ' عقدة';
                window.__egw = { idx: idx, net: net, state: state, view: view, applyView: applyView, drawDistricts: drawDistricts };
            })
            .catch(function (e) {
                info.textContent = 'فشل تحميل الخريطة';
            });
    }

    function close() {
        if (root && root.parentNode) root.parentNode.removeChild(root);
        root = null; svg = null; gWorld = null; gDist = null;
    }

    function clamp() {
        if (!(view.k > 0)) view.k = 1;
        view.k = Math.max(0.7, Math.min(40, view.k));
        var hw = W / (2 * view.k), hh = H / (2 * view.k);
        view.x = Math.min(Math.max(view.x, hw), W - hw);
        view.y = Math.min(Math.max(view.y, hh), H - hh);
    }

    function bindGestures() {
        var pts = new Map(), drag = null, pinch = null, moved = false;
        svg.style.touchAction = 'none';
        svg.addEventListener('pointerdown', function (e) {
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.size === 1) { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; moved = false; }
            if (pts.size === 2) {
                var p = Array.from(pts.values());
                pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), k: view.k };
            }
        });
        svg.addEventListener('pointermove', function (e) {
            if (!pts.has(e.pointerId)) return;
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            var p = Array.from(pts.values());
            if (p.length >= 2 && pinch) {
                var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
                if (pinch.d > 8) { view.k = pinch.k * (d / pinch.d); clamp(); applyView(); moved = true; }
            } else if (p.length === 1 && drag) {
                var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
                if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                moved = true;
                var r = svg.getBoundingClientRect();
                var u = Math.max(W / r.width, H / r.height) / view.k;
                view.x = drag.vx - dx * u;
                view.y = drag.vy - dy * u;
                clamp(); applyView();
            }
        });
        function end(e) {
            if (!pts.has(e.pointerId)) return;
            pts.delete(e.pointerId);
            if (pts.size < 2) pinch = null;
            if (pts.size === 0) {
                if (!moved) tap(e);
                drag = null; moved = false;
            }
        }
        svg.addEventListener('pointerup', end);
        svg.addEventListener('pointercancel', end);
    }

    function tap(e) {
        var t = document.elementFromPoint(e.clientX, e.clientY);
        var d = t && t.closest ? t.closest('[data-wd]') : null;
        var c = t && t.closest ? t.closest('[data-wc]') : null;
        var info = root && root.querySelector('#egw-info');
        if (d && info) {
            var id = d.getAttribute('data-wd');
            sel = id;
            info.textContent = id;
            d.setAttribute('fill', '#ffe798');
            d.setAttribute('fill-opacity', '0.55');
        } else if (c && info) {
            info.textContent = c.getAttribute('data-wc');
        }
    }

    // زر الدخول: بيظهر على شاشة اختيار نطاق الخريطة
    function ensureEntry() {
        if (document.querySelector('.egw-entry')) return;
        var host = document.querySelector('.eg-root');
        if (!host) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'egw-entry';
        b.textContent = 'الحرب الكبرى (معاينة)';
        b.addEventListener('click', function (ev) { ev.stopPropagation(); open(); });
        host.appendChild(b);
    }
    try {
        new MutationObserver(function () { ensureEntry(); }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(ensureEntry, 3000);
    window.__egwOpen = open;
})();
