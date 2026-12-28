/* وحدات 3D على خريطة صعود الإمبراطوريات.
 *
 * مجسمات 3D حقيقية اترندرت لصور من ١٦ زاوية (sprites)، وبتترسم على canvas فوق الخريطة
 * وبتتحرك مع الزوم والتحريك عن طريق getScreenCTM بتاعة مجموعة الخريطة نفسها.
 * بتقرأ الحالة من window.__egState اللي الباندل بيطلّعه — مفيش أي لمس لكود اللعبة.
 */
(function () {
    'use strict';
    var BASE = './3d/';
    var YAW = 16;
    var SPR = {};
    var MAN = null;
    var cv = null, ctx = null, mapEl = null;
    var centres = {}, cityPts = {};
    var lastKey = '';
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var enabled = true;
    var dbg = /[?&]eg3d=1/.test(location.search);

    // حجم كل نوع على الشاشة (CSS px) عند الزوم المرجعي
    var REAL = /(\?|&)real/.test(location.search);
    var _ts = (location.search.match(/[?&]tsize=(\d+)/)||[])[1];
    var ANCH = { soldier64: 0.92, abrams64: 0.92, m10964: 0.92, apache64: 0.92, m6064: 0.92, t6264: 0.92, bm2164: 0.92, m11364: 0.92, ypr64: 0.92, bmp164: 0.92, m27064: 0.92, fahd64: 0.92, s30064: 0.92, buk64: 0.92, tor64: 0.92, e2c64: 0.92, f1664: 0.92, mi1764: 0.92, rafale64: 0.92, ka5264: 0.92, mig2964: 0.92, mirage64: 0.92, tank64: 0.92, tank2: 0.92 };
    var SIZE = { squad: 26, tank: 29, ifv: 28, spg: 29, jet: 33, town: 24, city: 30, capital: 38, soldier: 25, tank2: 29, soldier64: 19, abrams64: _ts ? +_ts : 56, m10964: 46, apache64: 42, f1664: 34, mi1764: 34, m6064: 54, bm2164: 49, m11364: 46, ypr64: 46, t6264: 54, bmp164: 46, m27064: 49, rafale64: 34, ka5264: 34, mig2964: 34, mirage64: 34, fahd64: 46, s30064: 53, buk64: 51, tor64: 50, e2c64: 37, tank64: _ts ? +_ts : 78 };
    // ترتيب الوحدات جوه المحافظة
    var UNIT_ORDER = ['inf', 'arm', 'art', 'air'];
    var _q = (function(){ try { return new URLSearchParams(location.search); } catch (e) { return { get: function(){ return null; } }; } })();
    var _air = _q.get('airspr'), _arm = _q.get('armspr'), _art = _q.get('artspr'), _inf = _q.get('infspr');
    // علامة الدولة: شريط لون صغير تحت الوحدة — بيفرّق بين وحدتين نفس الشكل (ميغ/رافال) حسب صاحب المحافظة
    var OWN_COL = {
        1: '#c0392b', 2: '#c9a227', 3: '#2e86c1', 4: '#27ae60',
        5: '#8e44ad', 6: '#d35400', 7: '#16a085', 8: '#7f8c8d'
    };
    function ownCol(id) { return OWN_COL[id] || '#9aa08e'; }
    function drawFlag(own, cx, cy, size, air) {
        var w = 9 * dpr, h = 6 * dpr;
        // الشريحة تلزق في قاعدة الوحدة نفسها (المجسم بيرتفع 0.55×الحجم للطيران)
        var baseY = cy + (air ? -size * 0.30 : 0) + size * 0.37;
        var x = cx * dpr - w / 2, y = baseY * dpr;
        ctx.save();
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = ownCol(own);
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(12,14,10,0.75)';
        ctx.lineWidth = Math.max(1, dpr * 0.8);
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    }

    var UNIT_SPR = REAL ? { inf: (_inf || 'soldier64'), arm: (_arm || 'abrams64'), art: (_art || 'm10964'), air: (_air || 'apache64') } : { inf: 'squad', arm: 'tank', art: 'spg', air: 'jet' };

    // أرسنال كل دولة: أكتر من موديل للنوع الواحد، بيتوزّعوا على المحافظات
    // عشان الجيش ما يبقاش كله نفس العربية. الأسماء لازم تكون مسجّلة في MAN.
    var ARSENALS = {
        egypt: { inf: ['soldier64'], arm: ['abrams64', 't6264', 'bmp164'], art: ['m10964', 'm27064'], air: ['apache64', 'ka5264', 'rafale64'] }
    };
    var _ARS = null;
    var _OVER = { inf: _inf, arm: _arm, art: _art, air: _air };
    function sprFor(key, pid) {
        if (_OVER[key]) return _OVER[key];   // ?infspr=… بيتغلب على الأرسنال (للفحص)
        var list = (_ARS && _ARS[key]) || [UNIT_SPR[key]];
        if (list.length === 1) return list[0];
        var h = 0, id = String(pid || '');
        for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
        return list[h % list.length];
    }

    function loadSprites() {
        MAN = { soldier64: [128, 64, 8], abrams64: [128, 64, 8], m10964: [128, 64, 8], apache64: [128, 64, 8], f1664: [128, 64, 8], mi1764: [128, 64, 8], m6064: [128, 64, 8], bm2164: [128, 64, 8], m11364: [128, 64, 8], ypr64: [128, 64, 8], t6264: [128, 64, 8], bmp164: [128, 64, 8], m27064: [128, 64, 8], rafale64: [128, 64, 8], ka5264: [128, 64, 8], mig2964: [128, 64, 8], mirage64: [128, 64, 8], fahd64: [128, 64, 8], s30064: [128, 64, 8], buk64: [128, 64, 8], tor64: [128, 64, 8], e2c64: [128, 64, 8], tank64: [128, 64, 8], soldier: [176, 16], tank2: [176, 16], squad: [128, 16], tank: [128, 16], ifv: [128, 16], spg: [128, 16], jet: [128, 16], town: [176, 16], city: [192, 16], capital: [208, 16] };
        for (var k in MAN) {
            var im = new Image();
            im.onload = function () { lastKey = ''; };   // الصور بتوصل بعد أول رسم — نعيد الرسم
            im.src = BASE + k + '.png?v=24';
            SPR[k] = im;
        }
    }

    function ensureCanvas() {
        mapEl = document.querySelector('.eg-map');
        if (!mapEl) return false;
        if (!cv) {
            cv = document.createElement('canvas');
            cv.id = 'eg3d-layer';
            cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';
            ctx = cv.getContext('2d');
        }
        if (cv.parentNode !== mapEl) mapEl.appendChild(cv);
        return true;
    }

    function resize() {
        if (!cv) return;
        var r = mapEl.getBoundingClientRect();
        var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    }

    function mapGroup() {
        var svg = document.querySelector('svg.eg-svg');
        if (!svg) return null;
        for (var i = 0; i < svg.children.length; i++) if (svg.children[i].tagName === 'g') return svg.children[i];
        return null;
    }

    // فحص حقيقي على شكل المحافظة (مش المستطيل المحيط): نقطة جوه المضلع ولا لأ
    function insideProv(id, sx, sy, r) {
        var el = document.querySelector('[data-prov="' + id + '"]');
        if (!el) return true;
        var g = (el.isPointInFill ? el : el.querySelector('path'));
        if (!g || !g.isPointInFill) return true;
        var ctm = g.getScreenCTM();
        if (!ctm) return true;
        try {
            var p = new DOMPoint(sx + r.left, sy + r.top).matrixTransform(ctm.inverse());
            return g.isPointInFill(p);
        } catch (e) { return true; }
    }

    function provCentre(id) {
        if (centres[id]) return centres[id];
        var el = document.querySelector('[data-prov="' + id + '"]');
        if (!el || !el.getBBox) return null;
        var b = el.getBBox();
        var c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        centres[id] = c;
        return c;
    }

    var provDims = {};
    function provSize(id, m) {
        var el = document.querySelector('[data-prov="' + id + '"]');
        if (!el || !el.getBBox) return null;
        var b = el.getBBox();
        var p1 = toScreen(m, { x: b.x, y: b.y }), p2 = toScreen(m, { x: b.x + b.width, y: b.y + b.height });
        return { w: Math.abs(p2.x - p1.x), h: Math.abs(p2.y - p1.y) };
    }

    function cityCentre(id) {
        if (cityPts[id]) return cityPts[id];
        var el = document.querySelector('[data-city="' + id + '"]');
        if (!el || !el.getBBox) return null;
        var b = el.getBBox();
        var c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        cityPts[id] = c;
        return c;
    }

    function toScreen(m, p) {
        return { x: (m.a * p.x + m.c * p.y + m.e), y: (m.b * p.x + m.d * p.y + m.f) };
    }

    function frameIndex(deg, n) {
        var total = n || YAW;
        var i = Math.round(((deg % 360) + 360) % 360 / (360 / total));
        return i % total;
    }

    var AR = '٠١٢٣٤٥٦٧٨٩';
    function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }

    // بلاطة صغيرة تحت المجسم: «×٣» = ٣ وحدات من النوع اللي فوقها
    function badgeBox(text, cx, top, mine) {
        var fs = Math.max(12, Math.round(12 * dpr));
        ctx.font = '800 ' + fs + 'px "Noto Kufi Arabic","Segoe UI",Tahoma,sans-serif';
        var w = ctx.measureText(text).width + fs * 1.0, h = fs * 1.34;
        return { x: cx * dpr - w / 2, y: top * dpr, w: w, h: h, fs: fs };
    }

    function drawBadge(text, cx, top, mine, own) {
        var b = badgeBox(text, cx, top, mine);
        var x = b.x, y = b.y, w = b.w, h = b.h, r = h * 0.45;
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(8,12,20,0.90)';
        ctx.fill();
        ctx.strokeStyle = mine ? 'rgba(242,204,107,0.95)' : 'rgba(224,120,105,0.9)';
        ctx.lineWidth = Math.max(1, dpr * 1.1);
        ctx.stroke();
        ctx.fillStyle = mine ? '#ffe09a' : '#ffc9bd';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, x + w / 2, y + h / 2 + b.fs * 0.05);
        if (false) {   // شريط الدولة اتشال: البلاطة بقت «×رقم» مقروءة بس
            var fw = 7 * dpr, fh = 5 * dpr;
            ctx.fillStyle = ownCol(own);
            ctx.fillRect(x + 3 * dpr, y + (h - fh) / 2, fw, fh);
            ctx.strokeStyle = 'rgba(10,12,8,0.85)'; ctx.lineWidth = Math.max(1, dpr * 0.7);
            ctx.strokeRect(x + 3 * dpr, y + (h - fh) / 2, fw, fh);
        }
    }

    function drawSprite(name, sx, sy, size, yawDeg, opts) {
        var im = SPR[name];
        if (!im || !im.complete || !im.width) return false;
        var fw = MAN[name][0], n = MAN[name][1], nc = MAN[name][2] || n;
        var idx = frameIndex(yawDeg || 135, n) % n;
        var ax = (idx % nc) * fw, ay = Math.floor(idx / nc) * fw;
        var h = size, w = size;
        var an = ANCH[name] || 0.86;
        var dx = sx - w / 2, dy = sy - h * an;
        if (opts && opts.air) dy -= size * 0.30;
        ctx.drawImage(im, ax, ay, fw, fw, dx * dpr, dy * dpr, w * dpr, h * dpr);
        return true;
    }

    function visibleSet(G) {
        var owner = G.owner || {}, set = {}, i;
        var mine = [];
        for (var pid in owner) if (owner[pid] === G.player) { set[pid] = 1; mine.push(pid); }
        if (window.__egTargets) for (i = 0; i < mine.length; i++) {
            try { var t = window.__egTargets(mine[i]) || []; for (var j = 0; j < t.length; j++) set[t[j].id] = 1; } catch (e) {}
        }
        return set;
    }

    function collect(G, m) {
        var items = [];
        var owner = G.owner || {}, units = G.units || {}, gar = G.garrison || {};
        _ARS = ARSENALS[G.country] || null;
        var vis = visibleSet(G);
        for (var pid in owner) {
            if (!vis[pid]) continue;
            var c = provCentre(pid);
            if (!c) continue;
            var u = units[pid] || {};
            var n = 0, list = [], trueN = {};
            for (var i = 0; i < UNIT_ORDER.length; i++) {
                var k = UNIT_ORDER[i], q = u[k] || 0;
                if (q > 0) { trueN[k] = q; list.push([k, Math.min(q, 3)]); n += Math.min(q, 3); }
            }
            if (!list.length) continue;
            var trueTotal = 0;
            for (var tv = 0; tv < list.length; tv++) trueTotal += list[tv][1];
            var zoomed = m.a >= 0.55;   // مقياس الخريطة مش مقياس الرسم
            // الطيران بيتقدّم عشان يبان: من غيره الخريطة كلها بتبقى مشاة
            list.sort(function (a, b) {
                return ((b[0] === 'air') ? 1 : 0) - ((a[0] === 'air') ? 1 : 0) || b[1] - a[1];
            });
            if (!zoomed) {
                list = [[list[0][0], Math.min(list[0][1], 1)]];
            } else {
                var capped = [];
                // وحدة واحدة لكل نوع (٤ أنواع كحد أقصى) — عشان الأنواع كلها تبان مش نوع واحد ياخد المكان
                for (var ci = 0; ci < list.length && capped.length < 4; ci++) capped.push([list[ci][0], 1]);
                list = capped;
            }
            var sp = toScreen(m, c);
            var dims = provSize(pid, m);
            // قاعدة: الوحدة تفضل جوه حدود محافظتها — الحجم بيتحدد من حجم المحافظة نفسها مش برقم ثابت
            var fit = dims ? Math.min(dims.w * 0.72, dims.h * 1.30) : 999;
            var mine = owner[pid] === G.player;
            if (!zoomed) {
                // واحدة لكل محافظة + رقم القوة
                var best = list[0][0], bn = -1;
                // الطيران ليه أولوية في الظهور: الوحدة اللي بتفرق في الشكل
                for (var bi = 0; bi < list.length; bi++) {
                    var sc = list[bi][1] * (list[bi][0] === 'air' ? 1.7 : 1);
                    if (sc > bn) { bn = sc; best = list[bi][0]; }
                }
                items.push({ name: sprFor(best, pid), cx: sp.x, cy: sp.y + 4, col: 0.5, row: 0.5, yaw: 135, air: best === 'air', mine: mine, own: owner[pid], pid: pid, fit: fit, badge: trueTotal > 1 ? trueTotal : 0 });
            } else {
                var idx = 0, nf = list.length;
                // تشكيل: عمودين × صفوف. الحجم بيتحدد من الخلية جوه المحافظة،
                // والمسافات بين الوحدات بتبقى قد الوحدة نفسها عشان الاتنين يبانوا اتنين.
                var rows = Math.ceil(nf / 2);
                var spanY = (rows - 1) * 0.86 + 1;   // قد التشكيل بالطول بوحدات الحجم
                var fitF = nf > 1
                    ? Math.min(dims ? dims.w * 0.24 : 999, dims ? dims.h * 0.86 / spanY : 999)
                    : fit;
                for (var j = 0; j < list.length; j++) {
                    for (var q2 = 0; q2 < list[j][1]; q2++) {
                        var cc = idx % 2, rr = Math.floor(idx / 2);
                        items.push({
                            name: sprFor(list[j][0], pid),
                            cx: sp.x, cy: sp.y + 4,
                            col: cc + 0.5, row: rr + 0.5,
                            gx: (cc - 0.5) * 1.02, gy: (rr - (rows - 1) / 2) * 0.86,
                            yaw: 135, air: list[j][0] === 'air',
                            mine: mine, own: owner[pid], pid: pid, fit: fitF,
                            badge: (trueN[list[j][0]] > 1 ? trueN[list[j][0]] : 0)
                        });
                        idx++;
                    }
                }
            }
        }
        // marches
        var marches = G.marches || [];
        for (var mi = 0; mi < marches.length; mi++) {
            var mo = marches[mi];
            var a = provCentre(mo.from), b = provCentre(mo.to);
            if (!a || !b) continue;
            var p = mo.totalHours ? 1 - (mo.leftHours / mo.totalHours) : 0.5;
            p = Math.max(0, Math.min(1, p));
            var wp = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
            var s2 = toScreen(m, wp);
            var deg = Math.atan2((b.x - a.x), -(b.y - a.y)) * 180 / Math.PI;
            var uu = mo.units || {}, k2 = 0;
            for (var key in uu) if (uu[key] > 0) { k2 = 1; break; }
            items.push({ name: UNIT_SPR[key] || 'squad', x: s2.x, y: s2.y, yaw: deg, moving: true, mine: true, pri: 0 });
        }
        items.sort(function (p1, p2) { return p1.y - p2.y; });
        return items;
    }

    function drawTrails(G, m) {
        var ms = G.marches || [];
        for (var i = 0; i < ms.length; i++) {
            var a = provCentre(ms[i].from), b = provCentre(ms[i].to);
            if (!a || !b) continue;
            var p1 = toScreen(m, a), p2 = toScreen(m, b);
            ctx.save();
            ctx.setLineDash([dpr * 4, dpr * 3.5]);
            ctx.lineWidth = Math.max(1, dpr * 1.4);
            ctx.strokeStyle = 'rgba(242,204,107,0.75)';
            ctx.beginPath(); ctx.moveTo(p1.x * dpr, p1.y * dpr); ctx.lineTo(p2.x * dpr, p2.y * dpr); ctx.stroke();
            ctx.restore();
        }
    }

    function drawCities(G, m, zoomScale) {
        if (m.a < 0.6) return;
        var cap = G.capital;
        var caps = G.capitals || {};
        for (var pid in caps) {
            var id = caps[pid];
            var c = cityCentre(id) || provCentre(id);
            if (!c) continue;
            var sp = toScreen(m, c);
            var name = (id === cap) ? 'capital' : 'city';
            drawSprite(name, sp.x, sp.y + 2, SIZE[name] * zoomScale, 135);
        }
    }

    // أرضية للشاشة كلها تحت الخريطة: رمل + بحر بيكمّل حدود المضلعات — مفيش خلفية غامقة حوالين الخريطة
    var bgcv = null, bgctx = null, _hudT = 0;
    var MAPIMG = new Image(); MAPIMG.src = './maps/EGY.webp';
    function ensureBackdrop() {
        var host = document.querySelector('.eg-map');
        if (!host) return null;
        if (bgcv && bgcv.parentNode === host) return bgcv;
        bgcv = document.createElement('canvas');
        bgcv.id = 'eg3d-bg';
        bgcv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0';
        // ترتيب الطبقات جوه .eg-map: الأرضية (0) ← خريطة اللعبة (1) ← الوحدات (2)
        var svgEl = host.querySelector('.eg-svg');
        if (svgEl) { svgEl.style.position = 'relative'; svgEl.style.zIndex = '1'; }
        if (cv) cv.style.zIndex = '2';
        if (getComputedStyle(host).zIndex === 'auto') host.style.zIndex = '0';
        host.insertBefore(bgcv, host.firstChild);
        bgctx = bgcv.getContext('2d');
        return bgcv;
    }

    function drawBackdrop(m, r) {
        var host = document.querySelector('.eg-map'), svg = document.querySelector('.eg-svg');
        if (!host || !svg) return;
        if (!ensureBackdrop()) return;
        var w = Math.round(r.width), h = Math.round(r.height), d2 = window.devicePixelRatio || 1;
        if (bgcv.width !== Math.round(w * d2) || bgcv.height !== Math.round(h * d2)) { bgcv.width = Math.round(w * d2); bgcv.height = Math.round(h * d2); }
        var c = bgctx;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = '#e8d7b2';                       // رمل
        c.fillRect(0, 0, bgcv.width, bgcv.height);
        // edge-clamp: الخريطة تترسم مرة واحدة، والمساحة اللي برّاها تتعبأ بشريط حد الخريطة ممدود
        var imEl = null, ims = svg.querySelectorAll('image');
        for (var ii = 0; ii < ims.length; ii++) { var q0 = ims[ii].getBoundingClientRect(); if (q0.width > 40) { imEl = ims[ii]; break; } }
        if (!imEl || !MAPIMG || !MAPIMG.complete || !MAPIMG.width) return;
        var pr = imEl.getBoundingClientRect();
        var L = pr.left - r.left, T = pr.top - r.top, R = pr.right - r.left, B = pr.bottom - r.top;
        var MW = MAPIMG.naturalWidth, MH = MAPIMG.naturalHeight;
        c.setTransform(d2, 0, 0, d2, 0, 0);
        // edge-clamp: سطر واحد من الحد، مع blur أفقي بس (يمسح التذبذب ويحوّل الانتقال لتدرّج)،
        // وبعده تدرّج ١٢ بكسل بالسطر الخام عند الحد نفسه عشان ما يبقاش فيه أي خط
        var BL = 25, SM = 12, SL = 6;
        function stripH(srcY) {
            var t = document.createElement('canvas'); t.width = MW * 3; t.height = 161;
            var g = t.getContext('2d'); g.filter = 'blur(' + BL + 'px)';
            for (var k = 0; k < 3; k++) g.drawImage(MAPIMG, 0, srcY, MW, 1, k * MW, 0, MW, 161);
            return t;
        }
        function stripV(srcX) {
            var t = document.createElement('canvas'); t.width = 161; t.height = MH * 3;
            var g = t.getContext('2d'); g.filter = 'blur(' + BL + 'px)';
            for (var k = 0; k < 3; k++) g.drawImage(MAPIMG, srcX, 0, 1, MH, 0, k * MH, 161, MH);
            return t;
        }
        function seamH(cv, x, y, w, dir) {   // dir=+1 الشريط تحت الحد، -1 فوقه
            for (var q = 0; q < SL; q++) {
                var yy = dir > 0 ? y + q * (SM / SL) : y - (q + 1) * (SM / SL);
                c.globalAlpha = Math.pow(1 - q / SL, 1.4);
                c.drawImage(cv, MW, 80, MW, 1, x, yy, w, SM / SL + 0.6);
            }
            c.globalAlpha = 1;
        }
        function seamV(cv, x, y, h, dir) {
            for (var q = 0; q < SL; q++) {
                var xx = dir > 0 ? x + q * (SM / SL) : x - (q + 1) * (SM / SL);
                c.globalAlpha = Math.pow(1 - q / SL, 1.4);
                c.drawImage(cv, 80, MH, 1, MH, xx, y, SM / SL + 0.6, h);
            }
            c.globalAlpha = 1;
        }
        // انعكاس حقيقي لحدود الخريطة على الأربع جهات: الشريط الملاصق للحد بيتعكس،
        // فمفيش خط ولا شريط لون مسطّح — وبعدها تدرّج بلون الحد نفسه يدوّب الطرف الخارجي
        function edgeColour(px, py) {
            var t1 = document.createElement('canvas'); t1.width = 1; t1.height = 1;
            var g1 = t1.getContext('2d');
            g1.drawImage(MAPIMG, px, py, 1, 1, 0, 0, 1, 1);
            var d = g1.getImageData(0, 0, 1, 1).data;
            return 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
        }
        var colTop = edgeColour(Math.round(MW * 0.5), 1);
        var colBot = edgeColour(Math.round(MW * 0.5), MH - 2);
        var colL = edgeColour(1, Math.round(MH * 0.5));
        var colR = edgeColour(MW - 2, Math.round(MH * 0.5));
        var dispW = Math.max(1, R - L), dispH = Math.max(1, B - T);
        if (T > 0) {
            var bhT = T;
            var srcT = Math.max(2, Math.round(bhT * MH / dispH));
            c.save(); c.translate(0, T); c.scale(1, -1);
            c.drawImage(MAPIMG, 0, 0, MW, srcT, 0, 0, w, bhT);
            c.restore();
            var gT = c.createLinearGradient(0, Math.max(0, T - bhT), 0, T);
            gT.addColorStop(0, colTop); gT.addColorStop(0.5, colTop); gT.addColorStop(1, 'rgba(255,255,255,0)');
            c.save(); c.globalAlpha = 0.92; c.fillStyle = gT; c.fillRect(0, Math.max(0, T - bhT), w, bhT); c.restore();
        }
        if (B < h) {
            var bhB = h - B;
            var srcB = Math.max(2, Math.round(bhB * MH / dispH));
            c.save(); c.translate(0, B); c.scale(1, -1);
            c.drawImage(MAPIMG, 0, MH - srcB, MW, srcB, 0, -bhB, w, bhB);
            c.restore();
            var gB = c.createLinearGradient(0, B, 0, B + bhB);
            gB.addColorStop(0, 'rgba(255,255,255,0)'); gB.addColorStop(0.5, colBot); gB.addColorStop(1, colBot);
            c.save(); c.globalAlpha = 0.92; c.fillStyle = gB; c.fillRect(0, B, w, bhB); c.restore();
        }
        if (L > 0) {
            var bwL = L;
            var srcL = Math.max(2, Math.round(bwL * MW / dispW));
            c.save(); c.translate(L, 0); c.scale(-1, 1);
            c.drawImage(MAPIMG, 0, 0, srcL, MH, 0, 0, bwL, h);
            c.restore();
            var gL = c.createLinearGradient(Math.max(0, L - bwL), 0, L, 0);
            gL.addColorStop(0, colL); gL.addColorStop(0.5, colL); gL.addColorStop(1, 'rgba(255,255,255,0)');
            c.save(); c.globalAlpha = 0.92; c.fillStyle = gL; c.fillRect(Math.max(0, L - bwL), 0, bwL, h); c.restore();
        }
        if (R < w) {
            var bwR = w - R;
            var srcR = Math.max(2, Math.round(bwR * MW / dispW));
            c.save(); c.translate(R, 0); c.scale(-1, 1);
            c.drawImage(MAPIMG, MW - srcR, 0, srcR, MH, 0, 0, bwR, h);
            c.restore();
            var gR = c.createLinearGradient(R, 0, R + bwR, 0);
            gR.addColorStop(0, 'rgba(255,255,255,0)'); gR.addColorStop(0.5, colR); gR.addColorStop(1, colR);
            c.save(); c.globalAlpha = 0.92; c.fillStyle = gR; c.fillRect(R, 0, bwR, h); c.restore();
        }
    }

    // تحت الخريطة: الصحرا تكمّل صحرا — بنغطي هامش صورة الخريطة الفاضي بشريط من آخر صف صحرا
    var _desRow = -1, _desCv = null;
    function findDesertRow() {
        if (_desRow > 0) return _desRow;
        if (MAPIMG && MAPIMG.complete && MAPIMG.width) { _desRow = Math.round(MAPIMG.naturalHeight * 0.86); return _desRow; }
        if (!MAPIMG || !MAPIMG.complete || !MAPIMG.width) return -1;
        var MW = MAPIMG.naturalWidth, MH = MAPIMG.naturalHeight;
        var t = document.createElement('canvas'); t.width = 1; t.height = 1;
        var g = t.getContext('2d');
        function px(x, y) {
            g.clearRect(0, 0, 1, 1); g.drawImage(MAPIMG, x, y, 1, 1, 0, 0, 1, 1);
            var d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
        }
        var xs = [Math.round(MW * 0.3), Math.round(MW * 0.5), Math.round(MW * 0.7)];
        var base = xs.map(function (x) { return px(x, MH - 1); });
        for (var y = MH - 3; y > MH * 0.5; y -= 3) {
            var cnt = 0;
            for (var i = 0; i < xs.length; i++) {
                var c = px(xs[i], y);
                if (Math.abs(c[0] - base[i][0]) + Math.abs(c[1] - base[i][1]) + Math.abs(c[2] - base[i][2]) > 30) cnt++;
            }
            if (cnt >= 2) { _desRow = Math.min(MH - 1, y + 4); break; }
        }
        if (_desRow < 0) _desRow = Math.round(MH * 0.86);
        return _desRow;
    }
    function desertStrip() {
        if (_desCv) return _desCv;
        var row = findDesertRow(); if (row < 0) return null;
        var MW = MAPIMG.naturalWidth;
        var t = document.createElement('canvas'); t.width = MW * 3; t.height = 161;
        var g = t.getContext('2d'); g.filter = 'blur(25px)';
        for (var k = 0; k < 3; k++) g.drawImage(MAPIMG, 0, row, MW, 1, k * MW, 0, MW, 161);
        _desCv = t; return t;
    }
    function bottomCover(m, r) {
        if (!MAPIMG || !MAPIMG.complete || !MAPIMG.width) return;
        var MW = MAPIMG.naturalWidth, MH = MAPIMG.naturalHeight;
        // أول صف من هامش الصورة الفاضي (اللي تحت الصحرا) — بنغطيه
        var edgeRow = MH - 1;
        var tc = document.createElement('canvas'); tc.width = 1; tc.height = 1;
        var tg = tc.getContext('2d');
        function rowPx(y) {
            tg.clearRect(0, 0, 1, 1); tg.drawImage(MAPIMG, Math.round(MW * 0.5), y, 1, 1, 0, 0, 1, 1);
            var d = tg.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
        }
        var base = rowPx(MH - 1);
        for (var y = MH - 2; y > MH * 0.7; y -= 2) {
            var c = rowPx(y);
            if (Math.abs(c[0] - base[0]) + Math.abs(c[1] - base[1]) + Math.abs(c[2] - base[2]) > 30) { edgeRow = y + 2; break; }
        }
        // لو فيه ستريك غامق في آخر صفوف الفن، نبدأ الفِل فوقه عشان نغطيه
        function rowMean(y) {
            var acc = 0, k = 0;
            for (var xi = 1; xi <= 7; xi++) {
                tg.clearRect(0, 0, 1, 1);
                tg.drawImage(MAPIMG, Math.round(MW * xi / 8), y, 1, 1, 0, 0, 1, 1);
                var dd = tg.getImageData(0, 0, 1, 1).data; acc += (dd[0] + dd[1] + dd[2]) / 3; k++;
            }
            return acc / k;
        }
        var baseMean = rowMean(Math.min(MH - 1, edgeRow + 6));
        var guard = 0;
        while (edgeRow > 200 && guard < 40) {
            if (rowMean(edgeRow - 1) < baseMean - 18) { edgeRow -= 1; guard++; } else break;
        }
        var yEdge = m.f + edgeRow * m.d - r.top - 3 - 40;   // بنمد الفِل ٤٠ بكسل جوه الخريطة عشان التضاريس الغامقة تذوب   // ٨ بكسل فوق الحد عشان نمسح ستروك الخريطة
        if (!(yEdge < r.height - 2)) return;
        if (yEdge < r.height * 0.5) yEdge = r.height * 0.5;
        var host = document.querySelector('.eg-map'); if (!host) return;
        var fill = document.getElementById('eg3d-botfill');
        if (!fill) { fill = document.createElement('div'); fill.id = 'eg3d-botfill'; host.appendChild(fill); }
        var key = Math.round(yEdge) + 'x' + Math.round(r.width) + 'x' + Math.round(m.d * 1000);
        if (fill.getAttribute('data-key') !== key) {
            var hh = Math.max(4, Math.round(r.height - yEdge)), ww = Math.round(r.width);
            var cvb = document.createElement('canvas'); cvb.width = ww; cvb.height = hh;
            var g = cvb.getContext('2d');
            // لون الصحرا عند حد الخريطة بالظبط
            var sb = rowPx(Math.max(0, edgeRow - 2));
            g.fillStyle = 'rgb(' + sb[0] + ',' + sb[1] + ',' + sb[2] + ')';
            g.fillRect(0, 0, ww, hh);
            // بلاط من رقعة صحرا حقيقية من الخريطة نفسها (من غير نيل ولا حدود)
            var PS = 300;
            var ts = Math.max(22, Math.round(PS * m.d));
            var step = Math.max(6, Math.round(ts * 0.34));
            g.filter = 'blur(1px)';
            var tile = document.createElement('canvas'); tile.width = ts; tile.height = ts;
            var tcx = tile.getContext('2d');
            for (var ty = -ts; ty < hh + ts; ty += step) {
                for (var tx = -ts; tx < ww + ts; tx += step) {
                    // رقعة عشوائية من صحرا الخريطة (منطقة صحرا خالص) — مفيش تكرار
                    var sx = 150 + Math.random() * 120, sy = 650 + Math.random() * 180;
                    tcx.clearRect(0, 0, ts, ts);
                    tcx.drawImage(MAPIMG, sx, sy, PS, PS, 0, 0, ts, ts);
                    g.save();
                    g.translate(tx + (Math.random() - 0.5) * step, ty + (Math.random() - 0.5) * step);
                    g.rotate(((Math.random() * 4) | 0) * Math.PI / 2);
                    g.drawImage(tile, -ts / 2, -ts / 2);
                    g.restore();
                }
            }
            g.filter = 'none';
            // تلاشي شفافية على آخر ٤٠ بكسل: الخريطة بتفضل باينة فوق وبتدوب في الرمل
            g.globalCompositeOperation = 'destination-out';
            var gfo = g.createLinearGradient(0, 0, 0, 41);
            gfo.addColorStop(0, 'rgba(0,0,0,1)');
            gfo.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = gfo; g.fillRect(0, 0, ww, 41);
            g.globalCompositeOperation = 'source-over';
            // تدرّج خفيف لتحت
            var grd = g.createLinearGradient(0, 0, 0, hh);
            grd.addColorStop(0, 'rgba(0,0,0,0)');
            grd.addColorStop(1, 'rgba(90,70,40,0.10)');
            g.fillStyle = grd; g.fillRect(0, 0, ww, hh);
            fill.setAttribute('data-key', key);
            fill.style.backgroundImage = 'url(' + cvb.toDataURL() + ')';
        }
        fill.style.cssText += ';position:absolute;left:0;right:0;pointer-events:none;background-repeat:no-repeat;background-size:100% 100%;z-index:2;top:' + Math.round(yEdge) + 'px;height:' + Math.round(r.height - yEdge) + 'px;';
    }

    // لوحات الهيدر مصمتة: مفيش وحدة بتبان من ورا لوحة اليوم/التاريخ أو صف الموارد
    // ===== تجنيد من بانل المحافظة =====
    var REC_KEYS = [['inf', 'مشاة'], ['arm', 'مدرعات'], ['art', 'مدفعية'], ['air', 'طيران']];
    var _recPid = null;
    function recToast(msg) {
        var t = document.getElementById('eg3d-toast');
        if (!t) { t = document.createElement('div'); t.id = 'eg3d-toast'; document.body.appendChild(t); }
        t.textContent = msg;
        t.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:rgba(9,18,28,0.96);color:#f5e6b8;border:1px solid rgba(201,162,39,0.55);border-radius:12px;padding:8px 14px;font:600 13px/1.4 system-ui,sans-serif;z-index:9999;pointer-events:none;direction:rtl';
        clearTimeout(_recT); _recT = setTimeout(function () { t.style.display = 'none'; }, 2200); t.style.display = 'block';
    }
    var _recT = 0;
    var AR_TO_LAT = { '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4', '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9' };
    function latNum(t) { return (t || '').replace(/[\u0660-\u0669]/g, function (c) { return AR_TO_LAT[c] || c; }); }

    function armyLatin() {
        var els = document.querySelectorAll('.eg-sheet.attack .eg-army-left');
        for (var i = 0; i < els.length; i++) {
            var e = els[i], want = latNum(e.textContent);
            if (e.textContent !== want) e.textContent = want;
        }
    }

    function paceMenu(btn) {
        var r = btn.getBoundingClientRect();
        var opt = { bubbles: true, cancelable: true, clientX: Math.round(r.x + r.width / 2), clientY: Math.round(r.y + r.height / 2), pointerId: 1, pointerType: 'touch', isPrimary: true };
        btn.dispatchEvent(new PointerEvent('pointerdown', opt));
        setTimeout(function () { btn.dispatchEvent(new PointerEvent('pointerup', opt)); }, 650);
    }

    var _paceInit = 0, _paceDefault = 0;
    function paceUX() {
        var btn = document.querySelector('button.eg-round.pace');
        if (!btn) return;
        // القائمة بتتغطى بزرارَي «الجيش والمصرف» و«المصرف» (z-index أعلى) — بنخفيهم وانت فاتح القائمة
        var menuOpen = !!document.querySelector('.eg-pace-menu');
        var pills = document.querySelectorAll('.ec-btn-army');
        for (var pi = 0; pi < pills.length; pi++) {
            var pv = menuOpen ? 'none' : '';
            if (pills[pi].style.display !== pv) pills[pi].style.display = pv;
        }
        var lab = btn.querySelector('.eg-pace-label');
        if (!lab) return;
        var name = (lab.textContent || '').replace('السرعة:', '').trim();
        if (name && lab.textContent.indexOf('السرعة:') < 0) lab.textContent = 'السرعة: ' + name;
        if (!_paceDefault && /واقعي/.test(name)) {
            _paceDefault = 1;
            btn.click();
            var n = 0;
            var iv = setInterval(function () {
                var opts = document.querySelectorAll('.eg-pace-opt');
                for (var i = 0; i < opts.length; i++) {
                    if (/معتدل/.test(opts[i].textContent)) { opts[i].click(); clearInterval(iv); return; }
                }
                if (++n > 15) clearInterval(iv);
            }, 200);
        }
    }

    function dedupeOrders() {
        var sh = document.querySelector('.eg-sheet.vid');
        if (!sh) return;
        var inside = {};
        var inner = sh.querySelectorAll('.eg-unit .eg-btn');
        for (var i = 0; i < inner.length; i++) inside[(inner[i].textContent || '').replace(/\s+/g, ' ').trim()] = 1;
        var outer = sh.querySelectorAll(':scope > .eg-btn, :scope > div > .eg-btn');
        for (var j = 0; j < outer.length; j++) {
            var e = outer[j];
            if (e.closest('.eg-unit')) continue;
            var t = (e.textContent || '').replace(/\s+/g, ' ').trim();
            if (inside[t] && !e.__egHid) { e.__egHid = 1; e.style.display = 'none'; }
        }
    }
    function recruitUI() {
        var sheet = document.querySelector('.eg-sheet.vid');
        if (!sheet || !window.__egState || !window.__egRecruit) return;
        var h3 = sheet.querySelector('.eg-sheet-head h3');
        if (!h3) return;
        var nm = (h3.textContent || '').trim();
        var S = window.__egState, pid = null, k;
        for (k in S.owner) {
            if (S.owner[k] !== S.player) continue;
            var n = window.__egName ? window.__egName(k) : k;
            if (n === nm || n.indexOf(nm) === 0 || nm.indexOf(n) === 0) { pid = k; break; }
        }
        var box = sheet.querySelector('.eg-recruit');
        if (!pid) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement('div'); box.className = 'eg-recruit';
            box.style.cssText = 'margin:10px 12px 14px;direction:rtl';
            var lab = document.createElement('div');
            lab.textContent = 'تجنيد';
            lab.style.cssText = 'font:700 13px system-ui,sans-serif;color:#f5e6b8;margin-bottom:6px';
            box.appendChild(lab);
            var row = document.createElement('div');
            row.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:8px';
            for (var i = 0; i < REC_KEYS.length; i++) {
                (function (key, label) {
                    var btn = document.createElement('button');
                    btn.type = 'button'; btn.textContent = label;
                    btn.style.cssText = 'background:rgba(18,34,48,0.95);color:#f2e2b6;border:1px solid rgba(201,162,39,0.45);border-radius:10px;padding:9px 6px;font:600 13px system-ui,sans-serif';
                    btn.addEventListener('click', function (ev) {
                        ev.stopPropagation();
                        var pid2 = btn.getAttribute('data-pid');
                        var r = null;
                        try { r = window.__egRecruit(pid2, key); } catch (e) { r = { ok: false, why: String(e) }; }
                        if (r && r.ok) { recToast('تم تجنيد ' + label); if (window.__eg3dForce) window.__eg3dForce(); }
                        else recToast((r && r.why) || 'مش متاح');
                    });
                    row.appendChild(btn);
                })(REC_KEYS[i][0], REC_KEYS[i][1]);
            }
            box.appendChild(row);
            sheet.appendChild(box);
        }
        var bs = box.querySelectorAll('button');
        for (var b2 = 0; b2 < bs.length; b2++) bs[b2].setAttribute('data-pid', pid);
    }

    function hideBrokenProv() {
        if (document.getElementById('eg3d-provfix')) return;
        var st = document.createElement('style'); st.id = 'eg3d-provfix';
        st.textContent = '[data-prov="EGY-d63"]{display:none!important} .eg-pname{transform:translateY(-3.6px)}'
            + '.eg-sheet.vid.eg-sheet{width:min(330px,calc(100vw - 22px))!important;height:auto!important;max-height:calc(100vh - 110px)!important;overflow-y:auto!important;overflow-x:hidden!important}'
            + '.eg-sheet.vid .eg-sheet-head{min-height:0!important}'
            + '.eg-sheet.vid h3{font-size:14px!important;line-height:1.3!important;max-height:2.7em!important;overflow:hidden!important;display:block!important;width:auto!important}'
            + '.eg-sheet.vid .eg-units{height:auto!important;overflow:visible!important}'
            + '.eg-sheet.vid .eg-stacks{height:auto!important;overflow:visible!important}'
            + '.eg-sheet.vid .eg-unit{height:auto!important;min-height:0!important;display:flex!important;flex-direction:column!important;gap:6px!important;padding:8px!important}'
            + '.eg-sheet.vid .eg-unit{display:grid!important;grid-template-columns:1fr!important;gap:6px!important;height:auto!important;min-height:0!important;padding:8px!important}'
            + '.eg-sheet.vid .eg-unit-main{width:100%!important;height:auto!important;position:static!important}'
            + '.eg-sheet.vid .eg-unit .eg-btn{width:100%!important;min-height:26px!important;height:auto!important;white-space:normal!important;font-size:11px!important;line-height:1.3!important;padding:5px 6px!important;box-sizing:border-box!important}'
            + '.eg-sheet.vid .eg-recruit{margin-bottom:58px!important}'
            + '.eg-sheet.attack{z-index:9000!important;transform:none!important;left:8px!important;right:8px!important;width:auto!important;max-width:350px!important;box-sizing:border-box!important}'
            + '.eg-sheet.attack .eg-verdict{width:auto!important}'
            + '.eg-speed{z-index:9000!important}'
            + '.eg-pace-menu{z-index:100000!important}'
            + 'body:has(.eg-pace-menu) .ec-btn-army{display:none!important}';
        (document.head || document.documentElement).appendChild(st);
    }

    function opaqueHud() {
        var now = Date.now();
        if (now - _hudT < 900) return;
        _hudT = now;
        var pairs = [['.eg-stamp', 'rgb(6,17,27)'], ['.eg-rescell', 'rgb(8,20,32)'], ['.eg-resbar', 'rgb(6,16,25)'], ['.eg-top', 'rgb(6,16,25)']];
        for (var i = 0; i < pairs.length; i++) {
            var els = document.querySelectorAll(pairs[i][0]);
            for (var j = 0; j < els.length; j++) if (els[j].style.background !== pairs[i][1]) els[j].style.background = pairs[i][1];
        }
    }

    // الشريط الغامق يكمل لحد آخر كارت الدولة: باتش بنفس لون الهيدر تحت الكارت
    function hudFill() {
        var top = document.querySelector('.eg-top'), card = top && top.querySelector('.eg-flagcard');
        if (!top || !card) return;
        var tr = top.getBoundingClientRect(), cr = card.getBoundingClientRect();
        var over = Math.round(cr.bottom - tr.bottom);
        var el = document.getElementById('eg3d-hudfill');
        if (over <= 0) { if (el) el.style.display = 'none'; return; }
        if (!el) { el = document.createElement('div'); el.id = 'eg3d-hudfill'; top.appendChild(el); }
        if (card.style.position !== 'relative') { card.style.position = 'relative'; card.style.zIndex = '1'; }
        var SOLID = 'rgb(9,18,28)';
        if (card.style.background !== SOLID) card.style.background = SOLID;
        var bg = SOLID;
        var rl = Math.round(tr.right - cr.right);
        el.style.cssText = 'position:absolute;bottom:-' + (over + 1) + 'px;right:' + rl + 'px;width:' + Math.round(cr.width) + 'px;height:' + (over + 1) + 'px;background:' + bg + ';border-bottom-left-radius:14px;border-bottom-right-radius:14px;pointer-events:none;z-index:0;';
        el.style.display = 'block';
    }
    setInterval(hudFill, 500);

    // ضبط ارتفاع الهيدر: كارت الدولة لازم يبقى جوه الشريط الغامق (مستقل عن حلقة الرسم)
    function fitHeader() {
        var top = document.querySelector('.eg-top');
        if (!top) return false;
        var card = top.querySelector('.eg-flagcard');
        if (!card) return false;
        var st = document.getElementById('eg3d-hudcss');
        if (!st) { st = document.createElement('style'); st.id = 'eg3d-hudcss'; document.head.appendChild(st); }
        var keep = top.style.height;
        top.style.height = 'auto';
        var nat = card.getBoundingClientRect().bottom - top.getBoundingClientRect().top;
        top.style.height = keep;
        if (!(nat > 40 && nat < 400)) return false;
        st.textContent = '.eg-top{height:' + Math.ceil(nat + 4) + 'px !important;align-content:flex-start !important;}';
        return true;
    }
    var _fitN = 0;
    var _fitT = setInterval(function () {
        _fitN++;
        if (fitHeader() || _fitN > 60) clearInterval(_fitT);
    }, 400);

    // حد أدنى للزوم: الخريطة لازم تغطي الشاشة كلها — مفيش فراغ غامق حوالين الخريطة
    var _coverT = 0, _coverClick = 0, _coverN = 0;
    function ensureCover() {
        var now = Date.now();
        if (now - _coverT < 350) return;
        _coverT = now;
        if (_coverN > 24) return;
        var svg = document.querySelector('.eg-svg');
        var host = document.querySelector('.eg-map');
        if (!svg || !host) return;
        var hr = host.getBoundingClientRect();
        if (!hr.width || !hr.height) return;
        var ps = svg.querySelectorAll('[data-prov]'), box = null;
        for (var i = 0; i < ps.length; i++) {
            var r = ps[i].getBoundingClientRect();
            if (!r.width || !r.height) continue;
            if (!box) box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
            else { if (r.left < box.l) box.l = r.left; if (r.top < box.t) box.t = r.top; if (r.right > box.r) box.r = r.right; if (r.bottom > box.b) box.b = r.bottom; }
        }
        if (!box) return;
        var covX = (box.r - box.l) / hr.width, covY = (box.b - box.t) / hr.height;
        if (Math.min(covX, covY) >= 0.995) return;      // الخريطة مغطية الشاشة: تمام
        if (now - _coverClick < 650) return;
        var btns = document.querySelectorAll('button');
        for (var j = 0; j < btns.length; j++) {
            var b2 = btns[j];
            if (!b2.offsetParent) continue;
            if ((b2.getAttribute('aria-label') || '') === 'Zoom in') { _coverClick = now; _coverN++; b2.click(); return; }
        }
    }

    if (!window.__egPaceTimer) { window.__egPaceTimer = setInterval(function () { try { paceUX(); armyLatin(); } catch (e) {} }, 900); }

    function tick() {
        requestAnimationFrame(tick);
        if (!enabled || document.body.classList.contains('egw-open')) {
            if (cv && cv.style.display !== 'none') cv.style.display = 'none';
            return;
        }
        if (!ensureCanvas()) return;
        if (cv.style.display === 'none') cv.style.display = 'block';
        var G = window.__egState;
        if (!G || !G.owner) { ctx.clearRect(0, 0, cv.width, cv.height); return; }
        var g = mapGroup();
        if (!g) return;
        var m = g.getScreenCTM();
        if (!m) return;
        resize();
        var r = mapEl.getBoundingClientRect();
        var k = m.a;
        var zoomScale = k < 0.62 ? 0.8 : Math.min(1.35, Math.pow(k / 0.42, 0.2));
        var ms = G.marches || [], msum = 0;
        for (var mi2 = 0; mi2 < ms.length; mi2++) msum += (ms[mi2].leftHours || 0);
        var key = G.day + '|' + (G.units ? Object.keys(G.units).length : 0) + '|' + ms.length + '|' + msum + '|' +
            (m.a.toFixed(4)) + '|' + Math.round(m.e) + '|' + Math.round(m.f) + '|' + cv.width + 'x' + cv.height + '|' + zoomScale.toFixed(3);
        if (key === lastKey) return;   // مفيش حركة ولا تغيّر في الحالة: منعادش الرسم
        lastKey = key;
        drawBackdrop(m, r);
        bottomCover(m, r);
        hideBrokenProv();
        recruitUI();
        dedupeOrders();
        armyLatin();
        paceUX();
        opaqueHud();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        var mm = { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e - r.left, f: m.f - r.top };
        drawTrails(G, mm);
        drawCities(G, mm, zoomScale);
        var items = collect(G, mm);
        // الأولوية: محافظاتك، وبعدين الأكبر قوة، وبعدين اللي فوق
        items.sort(function (a, b) {
            var pa = a.pri != null ? a.pri : (a.mine ? 1 : 2), pb = b.pri != null ? b.pri : (b.mine ? 1 : 2);
            if (pa !== pb) return pa - pb;
            if ((b.badge || 0) !== (a.badge || 0)) return (b.badge || 0) - (a.badge || 0);
            return a.y - b.y;
        });
        var nMarch = 0;
        for (var nm = 0; nm < items.length; nm++) if (items[nm].moving) nMarch++;
        window.__eg3dLast = { items: items.length, march: nMarch, key: key, names: items.map(function(z){return z.name;}), zoomScale: zoomScale, sample: items.slice(0,6).map(function(z){return [z.name, Math.round(z.x||0), Math.round(z.y||0), Math.round(z.fit||0)];}), all: items.map(function(z){return [z.pid, Math.round(z.x||0), Math.round(z.y||0), z.badge||0, z.name];}), flags: (window.__egFlags||[]).slice(0,8), badges: items.filter(function(x){return x.badge;}).map(function(x){return x.badge;}) };
        var placed = [];
        function clashes(box, pid) {
            for (var q = 0; q < placed.length; q++) {
                var p2 = placed[q];
                if (pid != null && p2.pid === pid) continue;   // تشكيل نفس المحافظة مش تعارض
                if (box.x < p2.x + p2.w && box.x + box.w > p2.x && box.y < p2.y + p2.h && box.y + box.h > p2.y) return true;
            }
            return false;
        }
        var onlyMarch = dbg && /marches/.test(location.search);
        var drawn = 0, skipped = 0, firstErr = null; window.__egFlags = [];
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            if (onlyMarch && !it.moving) continue;
            if (it.x < -80 || it.y < -80 || it.x > r.width + 80 || it.y > r.height + 120) continue;
            // لو التشكيل لمس محافظة تانية: نصغّره بدل ما نشيل الوحدة
            var baseSize = Math.min(SIZE[it.name] * zoomScale, it.fit || 999);
            var size = baseSize, okPlace = false;
            var facs = [1, 0.86, 0.74, 0.63, 0.54, 0.46];
            for (var fi = 0; fi < facs.length && !okPlace; fi++) {
                size = baseSize * facs[fi];
                if (it.cx != null) {
                    if (it.gx != null) { it.x = it.cx + it.gx * size; it.y = it.cy + it.gy * size; }
                    else { it.x = it.cx; it.y = it.cy; }
                }
                var chip = { x: it.x - size * 0.32, y: it.y - size * 0.66, w: size * 0.64, h: size * 0.80 + (it.badge ? size * 0.22 : 0) };
                // جسم الوحدة لازم يكون جوه مضلع المحافظة نفسه — مش المستطيل المحيط
                var hw = size * 0.46, top = it.y - size * 0.92, bot = it.y + size * 0.06;
                var inPoly = insideProv(it.pid, it.x - hw, top, r) && insideProv(it.pid, it.x + hw, top, r) &&
                             insideProv(it.pid, it.x - hw, bot, r) && insideProv(it.pid, it.x + hw, bot, r) &&
                             insideProv(it.pid, it.x, it.y - size * 0.5, r);
                if (inPoly && !clashes(chip, it.pid)) { chip.pid = it.pid; placed.push(chip); okPlace = true; }
            }
            if (!okPlace) { skipped++; continue; }
            if (it.name === 'tank64' || it.name === 'tank2' || it.name === 'abrams64') {
                var grd = ctx.createRadialGradient(it.x*dpr, it.y*dpr, 0, it.x*dpr, it.y*dpr, size*0.40*dpr);
                grd.addColorStop(0, 'rgba(0,0,0,0.26)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.12)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.save(); ctx.fillStyle = grd; ctx.beginPath();
                ctx.ellipse(it.x*dpr, (it.y + size*0.03)*dpr, size*0.40*dpr, size*0.11*dpr, 0, 0, Math.PI*2);
                ctx.fill(); ctx.restore();
            }
            if (it.air) {   // shadow cast away from the aircraft: this is what sells the altitude
                var gx = it.x + size * 0.34, gy = it.y + size * 0.05;
                var grd2 = ctx.createRadialGradient(gx*dpr, gy*dpr, 0, gx*dpr, gy*dpr, size*0.38*dpr);
                grd2.addColorStop(0, 'rgba(0,0,0,0.30)'); grd2.addColorStop(0.6, 'rgba(0,0,0,0.13)'); grd2.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.save(); ctx.fillStyle = grd2; ctx.beginPath();
                ctx.ellipse(gx*dpr, gy*dpr, size*0.34*dpr, size*0.12*dpr, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
            }
            it.size = size; var okDraw = false;
            try { okDraw = drawSprite(it.name, it.x, it.y, size, it.yaw, { air: it.air }) !== false; if (okDraw) drawn++; }
            catch (e) { if (!firstErr) firstErr = String(e).slice(0, 120) + ' @' + it.name; }
            it.okd = okDraw;
            if (it.badge) drawBadge('×' + arNum(it.badge), it.x, it.y + size * 0.10, it.mine, null);
        }
        window.__eg3dLast.drawn = drawn;
        window.__eg3dLast.skipped = skipped;
        window.__eg3dLast.err = firstErr;
        window.__eg3dLast.flags = (window.__egFlags || []).slice(0, 60);
        window.__eg3dLast.placed = items.filter(function(z){return z.okd;}).slice(0, 24).map(function(z){return [z.name, Math.round(z.x||0), Math.round(z.y||0), Math.round(z.fit||0), Math.round(z.size||0), z.pid];});
        window.__eg3dLast.missing = Object.keys(SPR).filter(function(k){return !SPR[k].complete || !SPR[k].width;});
        var perName = {}; for (var pn = 0; pn < items.length; pn++) { var zz = items[pn]; perName[zz.name] = (perName[zz.name]||0) + (zz.okd?1:0) + '/' + ((perName[zz.name]||'').split('/')[1] ? (+(perName[zz.name].split('/')[1])+1) : 1); }
        window.__eg3dLast.perName = perName;
        if (dbg) {
            ctx.fillStyle = '#0f0';
            for (var pid2 in G.owner) {
                var c2 = provCentre(pid2); if (!c2) continue;
                var s3 = toScreen(mm, c2);
                ctx.fillRect(s3.x * dpr - 2, s3.y * dpr - 2, 4, 4);
            }
        }
    }

    function boot() {
        loadSprites();
        ensureCanvas();
        requestAnimationFrame(tick);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    window.__eg3d = { enable: function (v) { enabled = !!v; }, redraw: function () { lastKey = ''; }, spr: function () { return SPR; }, frame: frameIndex };
})();
