/* Country / city picker map: pinch, drag and +/- zoom.
 *
 * The picker's map was drawn at a fixed viewBox fitted to the region, so it could
 * not be moved at all: on a phone a drag did nothing and the screen read as frozen.
 * This adds zoom and pan to that same SVG, and the +/- cluster the game map already
 * uses (same .eg-zoom markup and CSS) so the buttons on that screen are real.
 * A tap still picks a country or a city; a drag never picks.
 */
(function () {
    var base = null; // fitted viewBox from the app
    var k = 1;
    var dx = 0; // pan in viewBox units from the fitted centre
    var dy = 0;
    var MIN = 1;
    var MAX = 6;

    function clamp() {
        if (!base) return;
        if (!(k > 0) || !isFinite(k)) k = 1;
        if (k < MIN) k = MIN;
        if (k > MAX) k = MAX;
        if (!isFinite(dx)) dx = 0;
        if (!isFinite(dy)) dy = 0;
        var hw = base.w / (2 * k);
        var hh = base.h / (2 * k);
        var cx = base.x + base.w / 2 + dx;
        var cy = base.y + base.h / 2 + dy;
        var lo = base.x + hw;
        var hi = base.x + base.w - hw;
        var to = base.y + hh;
        var bo = base.y + base.h - hh;
        cx = hi >= lo ? Math.min(Math.max(cx, lo), hi) : base.x + base.w / 2;
        cy = bo >= to ? Math.min(Math.max(cy, to), bo) : base.y + base.h / 2;
        dx = cx - (base.x + base.w / 2);
        dy = cy - (base.y + base.h / 2);
    }

    function box() {
        clamp();
        var w = base.w / k;
        var h = base.h / k;
        return [base.x + base.w / 2 + dx - w / 2, base.y + base.h / 2 + dy - h / 2, w, h];
    }

    function boxStr() {
        var b = box();
        return b[0] + ' ' + b[1] + ' ' + b[2] + ' ' + b[3];
    }

    // called from the app on every render
    window.__egPVB = function (x, y, w, h) {
        if (!base || base.x !== x || base.y !== y || base.w !== w || base.h !== h) {
            base = { x: x, y: y, w: w, h: h };
            k = 1;
            dx = 0;
            dy = 0;
        }
        return boxStr();
    };

    function svg() {
        return document.querySelector('.eg-cityscreen svg.eg-citymap-svg');
    }

    function apply() {
        var s = svg();
        if (s && base) {
            s.setAttribute('viewBox', boxStr());
            s.setAttribute('data-pickzoom', k.toFixed(2));
        }
    }

    function unitsPerPx(s) {
        var r = s.getBoundingClientRect();
        if (!r.width || !r.height) return 1;
        var f = Math.min(r.width / base.w, r.height / base.h);
        return f > 0 ? 1 / f : 1;
    }

    var pts = new Map();
    var drag = null;
    var pinch = null;
    var moved = false;

    function dist(a, b) {
        return Math.hypot(a.x - b.x, a.y - b.y);
    }

    document.addEventListener(
        'pointerdown',
        function (e) {
            var s = svg();
            if (!s || !base || !s.contains(e.target)) return;
            if (e.target.closest && e.target.closest('.eg-pickzoom')) return;
            s.style.touchAction = 'none';
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pts.size === 1) {
                drag = { x: e.clientX, y: e.clientY, dx: dx, dy: dy };
                moved = false;
            } else if (pts.size === 2) {
                var p = Array.from(pts.values());
                pinch = { d: dist(p[0], p[1]), k: k, dx: dx, dy: dy };
            }
        },
        true
    );

    document.addEventListener(
        'pointermove',
        function (e) {
            if (!pts.has(e.pointerId)) return;
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            var s = svg();
            if (!s || !base) return;
            var p = Array.from(pts.values());
            if (p.length >= 2 && pinch) {
                var d = dist(p[0], p[1]);
                if (pinch.d > 8 && isFinite(d)) {
                    k = pinch.k * (d / pinch.d);
                    clamp();
                    apply();
                    moved = true;
                }
            } else if (p.length === 1 && drag) {
                var mx = e.clientX - drag.x;
                var my = e.clientY - drag.y;
                if (!moved && Math.abs(mx) < 7 && Math.abs(my) < 7) return;
                moved = true;
                var u = unitsPerPx(s);
                dx = drag.dx - mx * u;
                dy = drag.dy - my * u;
                clamp();
                apply();
            }
        },
        true
    );

    var swallowUntil = 0;

    function end(e) {
        if (!pts.has(e.pointerId)) return;
        var multi = pts.size > 1;
        pts.delete(e.pointerId);
        if (pts.size < 2) pinch = null;
        if (multi || moved) {
            // a drag or a pinch must never pick the country or city under the finger,
            // on either finger of a two-finger gesture
            swallowUntil = Date.now() + 500;
            e.stopPropagation();
            e.preventDefault();
        }
        if (pts.size === 0) {
            drag = null;
            moved = false;
        }
    }
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
    document.addEventListener(
        'click',
        function (e) {
            if (Date.now() < swallowUntil) {
                e.stopPropagation();
                e.preventDefault();
            }
        },
        true
    );

    var io = null;
    function buttons() {
        var cs = document.querySelector('.eg-cityscreen');
        if (!cs) return;
        if (cs.querySelector('.eg-pickzoom')) return;
        var d = document.createElement('div');
        d.className = 'eg-zoom eg-pickzoom';
        d.innerHTML =
            '<button type="button" aria-label="تكبير الخريطة">+</button>' +
            '<button type="button" aria-label="تصغير الخريطة">−</button>' +
            '<button type="button" aria-label="إرجاع الخريطة">⌂</button>';
        var b = d.querySelectorAll('button');
        b[0].addEventListener('click', function () {
            k *= 1.7;
            clamp();
            apply();
        });
        b[1].addEventListener('click', function () {
            k /= 1.7;
            clamp();
            apply();
        });
        b[2].addEventListener('click', function () {
            k = 1;
            dx = 0;
            dy = 0;
            apply();
        });
        cs.appendChild(d);
    }

    function start() {
        buttons();
        if (io) return;
        io = new MutationObserver(function () {
            buttons();
        });
        io.observe(document.body, { childList: true, subtree: true });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
