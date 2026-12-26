/* الحرب الكبرى — معاينة خريطة العالم داخل نفس اللعبة.
 *
 * بياناتها من ./world/ (تحميل عند الطلب) وليها مفتاح حفظ خاص بيها:
 * unite-egypt.world.save.v1 — مفتاح حملة الشرق الأوسط ما يتقراش ولا يتكتبش هنا.
 */
(function () {
    var KEY = 'unite-egypt.world.save.v1';
    var st = document.createElement('style');
    st.textContent = 'body.egw-open .eg-svg{opacity:0!important;pointer-events:none!important}body.egw-open .eg-root{z-index:2147480000!important;pointer-events:none!important}body.egw-open .eg-map{background:transparent!important}body.egw-open .eg-sheet{pointer-events:auto!important}body.egw-open .egw-top{display:none!important}body.egw-open .egw-hud{display:flex!important;background:linear-gradient(180deg,rgba(7,18,29,.94) 0%,rgba(7,18,29,.82) 72%,rgba(7,18,29,0) 100%)!important}body.egw-open .egw-hud{flex-wrap:nowrap!important;gap:8px!important}body.egw-open .egw-hud .eg-resbar{display:flex!important;align-items:center!important;gap:9px!important;min-width:0!important}body.egw-open .egw-hud .egw-daypill{flex:0 0 auto!important;padding:3px 8px!important;font-size:10px!important}body.egw-open .egw-hud .egw-daypill .eg-daybar{display:none!important}body.egw-open .egw-hud .eg-resbar{gap:6px!important}body.egw-open .egw-hud .eg-resbar b,body.egw-open .egw-hud .eg-money b{font-size:11.5px!important}body.egw-open .egw-hud .egw-lbl{font-size:9px!important}body.egw-open .egw-hud{padding:calc(4px + env(safe-area-inset-top, 0px)) 6px 0!important;height:auto!important;min-height:44px!important}body.egw-open .egw-hud .egw-daypill{padding:2px 6px!important}body.egw-open .eg-root .eg-top-left{display:none!important}body.egw-open .eg-root svg text{display:none!important}body.egw-open .eg-labels,body.egw-open .eg-labellayer,body.egw-open .eg-citylabels{display:none!important}body.egw-open .eg-root>.eg-top{display:none!important;z-index:2147481000!important;pointer-events:auto!important;position:fixed!important;top:0!important;left:0!important;right:0!important;margin:0!important}body.egw-open .eg-sheet{position:fixed!important;z-index:2147482000!important;width:100%!important;max-width:100vw!important;left:0!important;right:0!important;top:auto!important;bottom:0!important;height:50%!important;max-height:50vh!important;border-radius:18px 18px 0 0!important;overflow-y:auto!important;box-shadow:0 -10px 30px rgba(0,0,0,.55)!important}.egw-root{background:#0a1a24}' +
        'body.egw-open .eg-root>.eg-dock,body.egw-open .eg-root>.eg-speed,body.egw-open .eg-zoom,body.egw-open .eg-pickzoom,body.egw-open .ec-btn-army,body.egw-open .ec-dock{display:none!important}' +
        '.egw-daypill{display:flex;align-items:center;gap:7px;font-size:11px;color:#f3ead4;background:#081420b8;border:1px solid rgba(226,196,128,.22);border-radius:8px;padding:4px 9px;direction:rtl}' +
        '.egw-daypill .eg-daybar{width:54px;height:4px;display:block;margin:0}' +
        '.egw-hud .eg-resbar{direction:rtl}' +
        '.egw-hud .eg-rescell{flex-direction:row;gap:4px;min-width:0;padding:3px 8px}' +
        '.egw-lbl{font-style:normal;font-size:10px;opacity:.7;font-weight:700}' +
        '.egw-svg[data-z=far] .egw-city,' +
        '.egw-svg[data-z=far] .egw-city:not(.egw-cap),.egw-svg[data-z=mid] .egw-city:not(.egw-cap),.egw-svg[data-z=near] .egw-city.egw-minor{display:none}' +
        '.egw-svg[data-z=far] .egw-clabel:not(.egw-clabel-home){display:none}.egw-svg .egw-clabel[data-hide=\"1\"]{display:none}' + '.egw-svg[data-z=far] .egw-slabel{display:none}.egw-svg .egw-slabel[data-hide="1"]{display:none}.egw-svg .egw-portdot,.egw-svg .egw-plink{display:none}.egw-svg[data-z=near] .egw-portdot,.egw-svg[data-z=deep] .egw-portdot,.egw-svg[data-z=near] .egw-plink,.egw-svg[data-z=deep] .egw-plink{display:block}' +
        '.egw-svg[data-z=mid] .egw-clabel:not(.egw-clabel-cap){display:none}' +
        '.egw-svg[data-z=near] .egw-clabel-minor{display:none}' +
        '.egw-svg[data-z=far] .egw-dc,.egw-svg[data-z=mid] .egw-dc,.egw-svg[data-z=near] .egw-dc{display:none}' +
        '.egw-svg[data-z=far] .egw-netline,.egw-svg[data-z=mid] .egw-netline,.egw-svg[data-z=near] .egw-netline{display:none}' +
        '.egw-svg .egw-plabel{display:none}.egw-svg[data-z=deep] .egw-plabel{display:block}.egw-svg .egw-plabel[data-hide="1"]{display:none}';
    (document.head || document.documentElement).appendChild(st);
    var W = 18189.47, H = 9114.89;
    var root = null, svg = null, gWorld = null, gInner = null, gGreen = null, gLand = null, gLandSoft = null, gBord = null, defsEl = null, gUseL = null, gUseR = null, gDist = null, gRoute = null, gPath = null, gMark = null, lastK = 0, labT;
    var idx = null, net = null, terr = null, sea = null, ports = null, rivers = null, green = null, gTerr = null, gSea = null, gPort = null, gSeaRoute = null, gRiver = null, blurEl = null, netT, loaded = {};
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
    function countryName(iso) {
        if (!idx) return iso;
        for (var i = 0; i < idx.countries.length; i++) if (idx.countries[i].id === iso) return idx.countries[i].nameAr || iso;
        return iso;
    }
    function districtName(id) {
        if (!id) return '';
        var iso = String(id).split('-')[0];
        var d = loaded[iso];
        if (d && d.districts) for (var i = 0; i < d.districts.length; i++) if (d.districts[i].id === id) return d.districts[i].nameAr || id;
        return id;
    }
    var stats = null, loadT = 0;
    function loadStats() {
        if (stats) return;
        stats = {};
        fetch('./world/stats.json', { cache: 'force-cache' }).then(function (r) { return r.json(); })
            .then(function (j) { stats = j || {}; fillHud(); }).catch(function () {});
    }
    // الدول اللي عندها ملف تضاريس فعلًا في maps/ — الباقي بيترسم بالـrelief الأساسي
    var TERR = { ARE:1,DJI:1,EGY:1,ERI:1,ETH:1,IRN:1,IRQ:1,ISR:1,JOR:1,KWT:1,LBN:1,LBY:1,OMN:1,PSE:1,QAT:1,SAU:1,SDN:1,SOM:1,SYR:1,TUR:1,YEM:1 };
    var TERR_FADE = 18;   // وحدات عالم: عرض ذوبان التضاريس على الحدود اللي جارها من غير تضاريس
    var AR_D = '٠١٢٣٤٥٦٧٨٩';
    function arNum(x) {
        return String(x).replace(/[0-9]/g, function (d) { return AR_D[+d]; }).replace(/\./g, '٫');
    }
    function fmt(n) {
        n = Math.round(n || 0);
        if (n >= 1e6) return arNum((n / 1e6).toFixed(1)) + ' مليون';
        if (n >= 1e3) return arNum((n / 1e3).toFixed(1)) + ' ألف';
        return arNum(n);
    }
    function fillHud() {
        var t = document.getElementById('egw-treas');
        if (!t) return;
        var G = window.__egState || null;
        var iso0 = (G && G.country) || (state && state.country) || null;
        var c = iso0 ? (stats || {})[String(iso0).toUpperCase()] : null;
        var inc = c ? c.income : 0, pop = c ? c.pop : 0, army = c ? c.army : 0;
        var gold = G && G.gold != null ? G.gold : (state && state.treasury ? state.treasury : 0);
        var day = (G && G.day) || (state && state.day) || 1;
        if (G && G.owner && G.player != null) {
            var own = 0, arm = 0;
            for (var pid in G.owner) if (G.owner[pid] === G.player) { own++; arm += (G.garrison[pid] || 0); }
            if (arm) army = arm;

        }
        t.textContent = fmt(gold);
        var i1 = document.getElementById('egw-inc'); if (i1) i1.textContent = fmt(inc);
        var i2 = document.getElementById('egw-pop'); if (i2) i2.textContent = fmt(pop);
        var i3 = document.getElementById('egw-army'); if (i3) i3.textContent = fmt(army);
        var d = document.getElementById('egw-day'); if (d) d.textContent = 'يوم ' + arNum(day);
    }
    function diffName(id) {
        return id === 'pro' ? 'محترف' : id === 'bot' ? 'بوت' : 'هاوي';
    }
    function speedName(id) { return id === 'fast' ? 'أسرع' : 'عادي'; }
    function money(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n); }

    function el(tag, attrs, parent) {
        var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }

    function applyView() {
        if (!gWorld) return;
        if (view.k > 60) view.k = 60;
        if (view.k < 0.9) view.k = 0.9;
        if (dragging) {
            gWorld.setAttribute('transform', 'translate(' + view.x + ' ' + view.y + ') scale(' + view.k + ') translate(' + (-W / 2) + ' ' + (-H / 2) + ')');
            return;
        }
        // شغل الأسماء تقيل، فبنعمله لما الزوم يتغيّر أو لما التحريك يستقر — مش في كل فريم.
        if (view.k !== lastK) {
            lastK = view.k;
            if (typeof syncZoomLayers === 'function') syncZoomLayers();
        } else {
            clearTimeout(labT);
            labT = setTimeout(function () { if (typeof syncZoomLayers === 'function') syncZoomLayers(); }, 120);
        }
        if (typeof maybeLoadDistricts === 'function') { clearTimeout(loadT); loadT = setTimeout(maybeLoadDistricts, 260); }
        clearTimeout(netT); netT = setTimeout(function () { drawNet(); }, 140);
        if (gRoute) gRoute.style.display = (view.k >= 6) ? 'inline' : 'none';
        if (view.k >= 6.5) ensureNet();
        if (view.k >= 1.6) ensureTerr();
        var t = 'translate(' + view.x + ' ' + view.y + ') scale(' + view.k + ') translate(' + (-W / 2) + ' ' + (-H / 2) + ')';
        gWorld.setAttribute('transform', t);
        syncWrap();
    }

    // الخريطة ملفوفة ٣٦٠°: بنشغّل نسخة واحدة زيادة بس لما تكون حافّة الخريطة على الشاشة.
    function syncWrap() {
        if (!gUseL || !gUseR) return;
        var b = visibleBoard();
        gUseL.style.display = b.x0 < 0 ? 'inline' : 'none';
        gUseR.style.display = b.x1 > W ? 'inline' : 'none';
    }

    function drawCountries() {
        if (!idx) return;
        gWorld.innerHTML = '';
        gInner = el('g', { 'id': 'egw-inner' }, gWorld);
        el('rect', { x: 0, y: 0, width: W, height: H, fill: '#2a627f' }, gInner);
        el('image', {
            href: './maps/world-relief.webp', x: 0, y: 0, width: W, height: H,
            preserveAspectRatio: 'none', 'class': 'egw-relief',
        }, gInner);
        idx.countries.forEach(function (c) {
            if (c.id === 'ATA') { c.color = '#2a627f'; }
            var mine = c.id === (state && state.country);
            el('path', {
                d: c.outline,
                fill: c.color || '#7d8a5f',
                'fill-opacity': mine ? 0.34 : 0.26,
                'data-op': mine ? 0.34 : 0.26,
                stroke: c.id === 'ATA' ? 'none' : '#0b1220',
                'stroke-width': mine ? 1.5 : 0.7,
                'vector-effect': 'non-scaling-stroke',
                'data-wc': c.id,
            }, gInner);
        });
        // تضاريس حقيقية لكل دولة من maps/<ISO>.webp (بيانات غطاء أرضي) مقصوصة على حدود الدولة
        if (!defsEl) { defsEl = svg.querySelector('defs'); if (!defsEl) defsEl = el('defs', {}, svg); }
        // ذوبان التضاريس: نسخة مموّهة تحت الصورة الحادة، بتمتد ~TERR_FADE برّه حدود الدولة.
        // بتشتغل تلقائيًا بس على الحدود اللي جارها من غير تضاريس، لأن أي جار عنده تضاريس
        // صورته الحادة بترسم فوقها.
        var soft = el('filter', { id: 'egw-soft', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defsEl);
        el('feGaussianBlur', { stdDeviation: (TERR_FADE / 2.6).toFixed(1) }, soft);
        gLandSoft = el('g', { 'class': 'egw-soft' }, gInner);
        gLand = el('g', { 'class': 'egw-land' }, gInner);
        idx.countries.forEach(function (c) {
            if (!c.bbox || !c.wbbox || !c.canvas) return;
            if (!TERR[c.id]) return;                    // مفيش ملف تضاريس → مفيش صورة ولا 404
            var cp = 'egc-' + c.id;
            var cpe = el('clipPath', { id: cp }, defsEl);
            el('path', { d: c.outline }, cpe);
            var bb = c.bbox, wb = c.wbbox, cv = c.canvas;
            var sx = (wb[2] - wb[0]) / (bb[2] - bb[0]), sy = (wb[3] - wb[1]) / (bb[3] - bb[1]);
            var f = TERR_FADE;
            // قناع مموّه على شكل الدولة: بيخلّي النسخة المموّهة تذوب للبرّه تدريجيًا
            // من حدود الدولة لحد ~TERR_FADE، من غير أي حرف حاد (الحرف الحاد هو الخط الفاتح).
            var mk = 'egm-' + c.id;
            var m = el('mask', { id: mk, maskUnits: 'userSpaceOnUse',
                x: (wb[0] - f).toFixed(1), y: (wb[1] - f).toFixed(1),
                width: (wb[2] - wb[0] + 2 * f).toFixed(1), height: (wb[3] - wb[1] + 2 * f).toFixed(1) }, defsEl);
            el('path', { d: c.outline, fill: '#fff', filter: 'url(#egw-soft)' }, m);
            el('image', {
                x: (wb[0] - f).toFixed(1), y: (wb[1] - f).toFixed(1),
                width: (wb[2] - wb[0] + 2 * f).toFixed(1), height: (wb[3] - wb[1] + 2 * f).toFixed(1),
                preserveAspectRatio: 'none', mask: 'url(#' + mk + ')',
                opacity: 1, href: './maps/' + c.id + '.webp', 'class': 'egw-softimg',
            }, gLandSoft);
            // القناع = شكل الدولة + خط أبيض بعرض ٦ (٣ وحدات برّه الحدود): الصورة بتتراكب
            // على جيرانها ٣ وحدات فبتقفل أي فراغ بكسل عند الزوايا (ركن مصر/ليبيا/السودان)
            var bm = 'egb-' + c.id;
            var mb = el('mask', { id: bm }, defsEl);
            el('path', { d: c.outline, fill: '#fff', stroke: '#fff', 'stroke-width': 6, 'stroke-linejoin': 'round' }, mb);
            el('image', {
                x: (wb[0] - bb[0] * sx).toFixed(1), y: (wb[1] - bb[1] * sy).toFixed(1),
                width: (cv.w * sx).toFixed(1), height: (cv.h * sy).toFixed(1),
                preserveAspectRatio: 'none', mask: 'url(#' + bm + ')',
                opacity: 1, href: './maps/' + c.id + '.webp',
                'class': 'egw-landimg', 'data-src': './maps/' + c.id + '.webp',
            }, gLand);
        });
        var reliefTop = el('image', {
            x: 0, y: 0, width: W, height: H,
            preserveAspectRatio: 'none', opacity: 0.42,
            style: 'mix-blend-mode:multiply', 'class': 'egw-relief-top',
        }, gInner);
        setTimeout(function () { if (reliefTop && reliefTop.setAttribute) reliefTop.setAttribute('href', './maps/world-relief.webp'); }, 350);
        // خط الحدود فوق صور التضاريس: بيقفل الخط الفاتح اللي بيسيب فراغ بكسل بين صورتين متجاورتين
        gBord = el('g', { 'class': 'egw-bord' }, gInner);
        idx.countries.forEach(function (c) {
            if (!c.outline || c.id === 'ATA') return;
            el('path', {
                d: c.outline, fill: 'none', stroke: '#22201a',
                'stroke-opacity': 0.45, 'stroke-width': 2.0,
                'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round',
                'class': 'egw-bordline',
            }, gBord);
        });
        setTimeout(function () { ensureSea(); }, 250);
        setInterval(function () {
            try { if (document.body.classList.contains('egw-open')) sweepMenus(); } catch (e8) {}
            try { if (window.__egState || state) paintOwners(); } catch (e9) {}
        }, 1600);
        gGreen = el('g', { 'class': 'egw-greenlayer' }, gInner);
        gSea = el('g', { 'class': 'egw-sea' }, gInner);
        drawSea();
        gTerr = el('g', { 'class': 'egw-terr' }, gInner);
        drawTerrain();
        gRiver = el('g', { 'class': 'egw-rivers' }, gInner);
        drawRivers();
        gDist = el('g', {}, gInner);
        gRoute = el('g', {}, gInner);
        gPath = el('g', {}, gInner);
        gMark = el('g', {}, gInner);
        gPort = el('g', { 'class': 'egw-port' }, gInner);
        gSeaRoute = el('g', { 'class': 'egw-searoute' }, gInner);
        drawPorts();
        drawNet();
        gUseL = el('use', { href: '#egw-inner', x: -W, 'class': 'egw-wrap' }, gWorld);
        gUseR = el('use', { href: '#egw-inner', x: W, 'class': 'egw-wrap' }, gWorld);
        gUseL.style.display = 'none'; gUseR.style.display = 'none';
    }

    function mst(nodes) {
        if (nodes.length < 2) return [];
        var inT = [0], left = nodes.slice(1), out = [];
        while (left.length) {
            var bj = 0, bd = Infinity;
            for (var i = 0; i < inT.length; i++) {
                for (var j = 0; j < left.length; j++) {
                    var dx = nodes[inT[i]].x - left[j].x, dy = nodes[inT[i]].y - left[j].y, dd = dx * dx + dy * dy;
                    if (dd < bd) { bd = dd; bj = j; }
                }
            }
            var pick = left[bj];
            out.push([nodes[inT[0] === undefined ? 0 : 0], pick]);
            out[out.length - 1] = [nearestIn(nodes, inT, pick), pick];
            inT.push(nodes.indexOf(pick));
            left.splice(bj, 1);
        }
        return out;
    }

    function nearestIn(nodes, inT, p) {
        var best = nodes[inT[0]], bd = Infinity;
        for (var i = 0; i < inT.length; i++) {
            var n = nodes[inT[i]], dx = n.x - p.x, dy = n.y - p.y, dd = dx * dx + dy * dy;
            if (dd < bd) { bd = dd; best = n; }
        }
        return best;
    }

    var cityIndex = [];
    // بلد اللاعب (أو مصر قبل ما يختار): أسماؤها ليها أولوية ومش بتتشال أبدًا
    function focusIso() { return (state && state.country) || 'EGY'; }
    function normName(x) {
        if (!x) return '';
        var t = String(x).replace(/[\u064B-\u0652\u0640]/g, '').replace(/^(مقاطعة|محافظة)\s*/, '').trim();
        t = t.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, '');
        if (t.indexOf('ال') === 0 && t.length > 3) t = t.slice(2);
        return t;
    }
    var dragging = false;
    var _lm = null;
    function landMask() {
        if (_lm !== null) return _lm;
        _lm = false;
        try {
            var cw = 1820, ch = 912;
            var cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            var cx = cv.getContext('2d');
            if (!cx || !idx) return _lm;
            cx.fillStyle = '#000'; cx.fillRect(0, 0, cw, ch);
            cx.fillStyle = '#fff';
            cx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
            idx.countries.forEach(function (c) {
                if (!c.outline || c.id === 'ATA') return;
                try { cx.fill(new Path2D(c.outline), 'nonzero'); } catch (e) {}
            });
            var data = cx.getImageData(0, 0, cw, ch).data;
            var bits = new Uint8Array(cw * ch);
            for (var i = 0; i < bits.length; i++) bits[i] = data[i * 4] > 110 ? 1 : 0;
            _lm = { bits: bits, w: cw, h: ch };
        } catch (e) { _lm = false; }
        return _lm;
    }
    function onLand(x, y) {
        var m = landMask();
        if (!m) return true;
        var px = Math.floor(x * m.w / W), py = Math.floor(y * m.h / H);
        if (px < 0 || py < 0 || px >= m.w || py >= m.h) return false;
        return m.bits[py * m.w + px] === 1;
    }
    function wetLine(a, b) {
        for (var i = 2; i <= 10; i++) {
            var t = i / 12;
            if (onLand(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
        }
        return true;
    }
    function dryLine(a, b) {
        for (var i = 1; i < 12; i++) {
            var t = i / 12;
            if (!onLand(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
        }
        return true;
    }

    function netOp() { return Math.min(0.62, Math.max(0, (view.k - 5.2) * 0.2)).toFixed(2); }
    var lastNetKey = '';
    var seaLoading = false;
    function ensureSea() {
        if (sea || seaLoading) return;
        seaLoading = true;
        fetch('./world/sea.json').then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) { sea = d; seaLoading = false; if (gSea) { gSea.innerHTML = ''; drawSea(); } })
            .catch(function () { seaLoading = false; });
    }

    var terrLoading = false;
    function ensureTerr() {
        if (terr || terrLoading) return;
        terrLoading = true;
        fetch('./world/terrain.json').then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) { terr = d; terrLoading = false; if (gTerr) { gTerr.innerHTML = ''; drawTerrain(); } })
            .catch(function () { terrLoading = false; });
    }

    var netLoading = false;
    function ensureNet() {
        if (net || netLoading) return;
        netLoading = true;
        fetch('./world/network.json').then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) { net = d; netLoading = false; lastNetKey = ''; drawNet(); })
            .catch(function () { netLoading = false; });
    }

    function drawNet() {
        if (!gRoute) return;
        if (!net) { ensureNet(); return; }
        var netKey = view.k.toFixed(3) + '|' + Math.round(view.x) + '|' + Math.round(view.y);
        if (netKey === lastNetKey) return;
        lastNetKey = netKey;
        gRoute.innerHTML = '';
        var b = visibleBoard();
        var pad = 400, n = 0, nsea = 0;
        if (view.k < 3.2) { window.__egwNetDrawn = 0; window.__egwNetWet = 0; return; }
        if (!net._by) {
            var m = {};
            net.nodes.forEach(function (x) { m[x.id] = x; });
            net._by = m;
        }
        var byId = net._by;
        var op = netOp();
        var vis = {};
        net.nodes.forEach(function (nd) {
            if (nd.x < b.x0 - pad || nd.x > b.x1 + pad || nd.y < b.y0 - pad || nd.y > b.y1 + pad) return;
            vis[nd.id] = nd.kind === 'district' ? 1 : 2;
        });
        var seaOn = view.k >= 4.2;
        var myIso = (state && state.country) || (window.__egState && window.__egState.country) || null;
        // شبكة الطرق: بتاعت بلد اللاعب بس، أو خطوط المقاطعة المختارة (مش overlay للعالم كله)
        var selId = sel || null;
        net.edges.forEach(function (e) {
            var A = byId[e.a], B = byId[e.b];
            if (!A || !B || !vis[A.id] || !vis[B.id]) return;
            var onSel = !!selId && (A.id === selId || B.id === selId);
            if (!onSel && myIso && A.id.slice(0, 3) !== myIso && B.id.slice(0, 3) !== myIso) return;
            if (e.kind === 'coast') {
                if (!seaOn) return;
                el('path', {
                    d: 'M' + A.x.toFixed(1) + ' ' + A.y.toFixed(1) + ' L' + B.x.toFixed(1) + ' ' + B.y.toFixed(1),
                    fill: 'none', stroke: '#7fd4ef', 'stroke-width': 0.9,
                    'stroke-opacity': Math.min(0.5, op * 0.8).toFixed(2),
                    'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke',
                    'class': 'egw-netline egw-net-coast',
                }, gRoute);
                nsea++;
                return;
            }
            if (e.kind === 'sea') {
                if (!seaOn) return;
                var d = '';
                var pth = e.path && e.path.length ? e.path : [[A.x, A.y], [B.x, B.y]];
                for (var i = 0; i < pth.length; i++) d += (i ? ' L' : 'M') + pth[i][0].toFixed(1) + ' ' + pth[i][1].toFixed(1);
                el('path', {
                    d: d, fill: 'none', stroke: '#7fd4ef', 'stroke-width': 1.1,
                    'stroke-opacity': Math.min(0.75, op * 1.15).toFixed(2), 'stroke-linecap': 'round',
                    'stroke-dasharray': '7 6', 'vector-effect': 'non-scaling-stroke',
                    'class': 'egw-netline egw-net-sea',
                }, gRoute);
                nsea++;
                return;
            }
            el('path', {
                d: 'M' + A.x.toFixed(1) + ' ' + A.y.toFixed(1) + ' L' + B.x.toFixed(1) + ' ' + B.y.toFixed(1),
                fill: 'none', stroke: onSel ? '#f0d68a' : '#2b3742', 'stroke-width': onSel ? 1.9 : 1.15,
                'stroke-opacity': onSel ? 0.95 : op, 'stroke-linecap': 'round',
                'vector-effect': 'non-scaling-stroke',
                'class': 'egw-netline egw-net-land',
            }, gRoute);
            n++;
        });
        window.__egwNetDrawn = n;
        window.__egwNetWet = nsea;
        drawSeaRoutes();
        clearTimeout(labT);
        labT = setTimeout(function () { if (typeof syncZoomLayers === 'function') syncZoomLayers(true); }, 200);
    }

    function districtsFor(iso) {
        if (loaded[iso]) return loaded[iso];
        loaded[iso] = null;
        fetch('./world/c/' + iso + '.json', { cache: 'force-cache' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                loaded[iso] = d;
                if (d) { drawDistricts(iso, d); drawPorts(); }
            })
            .catch(function () {});
        return null;
    }

    var TERR_COL = {
        'Desert': '#d8b25c', 'Range/mtn': '#6d5a3a', 'Plateau': '#a98f52', 'Plain': '#8fa15c',
        'Basin': '#7d6a44', 'Lowland': '#9aa869', 'Delta': '#7fa05a', 'Valley': '#8a7a4e',
        'Foothills': '#9b8a55', 'Tundra': '#b9c2b0', 'Wetlands': '#6f8f7a',
    };

    // حدود المناطق البحرية ترسم على الساحل فقط: أي حافة بعيدة عن الأرض (حدود مع محيط مفتوح) تتشال.
    function coastStroke(f) {
        var out = '';
        f.r.forEach(function (ring) {
            for (var i = 0; i < ring.length; i++) {
                var a = ring[i], b = ring[(i + 1) % ring.length];
                var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
                var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
                dx /= L; dy /= L;
                if (!onLand(mx - dy * 14, my + dx * 14) && !onLand(mx + dy * 14, my - dx * 14)) continue;
                out += 'M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1];
            }
        });
        return out;
    }

    function drawSea() {
        if (!gSea || !sea || !sea.f) return;
        gSea.innerHTML = '';
        var merged = el('path', {
            d: '', fill: '#2f6f86', 'fill-opacity': 0.10, 'fill-rule': 'nonzero',
            stroke: 'none', 'class': 'egw-seaf',
        }, gSea);
        var allD = '';
        sea.f.forEach(function (f) {
            var d = '';
            f.r.forEach(function (ring) {
                d += 'M' + ring.map(function (q) { return q[0] + ' ' + q[1]; }).join(' L') + ' Z';
            });
            if (!d) return;
            allD += d;
            var tone = 0.10;
            var sd = '';
            if (sd) el('path', {
                d: sd, fill: 'none', stroke: '#9fd0e0', 'stroke-width': 0.7, 'stroke-opacity': 0.14,
                'vector-effect': 'non-scaling-stroke', 'class': 'egw-seac',
            }, gSea);
            var big = (f.a || 0) >= 90000 || /Persian Gulf|Gulf of Aden|Gulf of Oman|Gulf of Sidra|Levantine|Suez/.test(f.n || '');
            if (f.ar && big) {
                var attrs = {
                    x: f.c[0], y: f.c[1], 'class': 'egw-slabel', 'text-anchor': 'middle',
                    fill: '#d6ecf4', stroke: '#0a1a24', 'stroke-width': 3, 'paint-order': 'stroke', 'font-style': 'italic',
                    'data-cx': f.c[0], 'data-cy': f.c[1], 'data-hw': f.hw || 0, 'data-z2': 'mid',
                };
                if (f.ang && Math.abs(f.ang) < 32) attrs.transform = 'rotate(' + f.ang + ' ' + f.c[0] + ' ' + f.c[1] + ')';
                var t = el('text', attrs, gSea);
                t.textContent = f.ar;
            }
        });
        merged.setAttribute('d', allD);
    }

    function drawSeaRoutes() {
        if (!gSeaRoute || !ports || !ports.f) return;
        gSeaRoute.innerHTML = '';
        var n = 0;
        if (view.k < 5) { window.__egwSeaRoute = 0; return; }
        var b = visibleBoard(), pad = 420, bySea = {};
        ports.f.forEach(function (pt) {
            if (pt.x < b.x0 - pad || pt.x > b.x1 + pad || pt.y < b.y0 - pad || pt.y > b.y1 + pad) return;
            (bySea[pt.sea] = bySea[pt.sea] || []).push(pt);
        });
        Object.keys(bySea).forEach(function (sid) {
            var arr = bySea[sid];
            if (arr.length < 2) return;
            var cand = [];
            for (var i = 0; i < arr.length; i++) {
                for (var j = i + 1; j < arr.length; j++) {
                    var dx = arr[i].x - arr[j].x, dy = arr[i].y - arr[j].y, dd = dx * dx + dy * dy;
                    if (dd > 16900) continue;
                    cand.push([dd, i, j]);
                }
            }
            cand.sort(function (p, q) { return p[0] - q[0]; });
            var deg = {}, used = 0;
            for (var c = 0; c < cand.length && used < arr.length; c++) {
                var a = cand[c][1], b2 = cand[c][2];
                if ((deg[a] || 0) >= 2 || (deg[b2] || 0) >= 2) continue;
                if (!wetLine(arr[a], arr[b2])) continue;
                el('path', {
                    d: 'M' + arr[a].x.toFixed(1) + ' ' + arr[a].y.toFixed(1) + ' L' + arr[b2].x.toFixed(1) + ' ' + arr[b2].y.toFixed(1),
                    fill: 'none', stroke: '#8fbccb', 'stroke-width': 0.7, 'stroke-opacity': 0,
                    'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke',
                    'class': 'egw-sealine',
                }, gSeaRoute);
                deg[a] = (deg[a] || 0) + 1; deg[b2] = (deg[b2] || 0) + 1; used++; n++;
            }
        });
        window.__egwSeaRoute = n;
    }

    function drawPorts() {
        if (!gPort || !ports || !ports.f) return;
        gPort.innerHTML = '';
        // اسم الميناء ما يتكررش لو نفس الاسم مرسوم أصلًا كمقاطعة أو مدينة — الميناء بيفضل نقطة ووصل
        var dupNames = {};
        Object.keys(loaded).forEach(function (iso) {
            var dd = loaded[iso];
            if (!dd || !dd.districts) return;
            dd.districts.forEach(function (x) { var nn = normName(x.nameAr); if (nn) dupNames[nn] = 1; });
        });
        for (var ci4 = 0; ci4 < cityIndex.length; ci4++) { var nc4 = normName(cityIndex[ci4].name); if (nc4) dupNames[nc4] = 1; }
        // أسماء محافظات مصر: أي ميناء اسمه اسم محافظة ما يترسمش (قاعدة حمو) — النقطة تفضل
        ['القاهرة','الجيزة','القليوبية','الشرقية','الدقهلية','دمياط','كفر الشيخ','الغربية','المنوفية','البحيرة','الإسكندرية','الفيوم','المنيا','أسيوط','سوهاج','الأقصر','أسوان','شمال سيناء','جنوب سيناء','الوادي الجديد','بورسعيد','السويس','الإسماعيلية','مطروح','البحر الأحمر','بني سويف','قنا'].forEach(function (gn) { dupNames[normName(gn)] = 1; });
        var b = visibleBoard(), pad = 120;
        ports.f.forEach(function (pt) {
            if (pt.x < b.x0 - pad || pt.x > b.x1 + pad || pt.y < b.y0 - pad || pt.y > b.y1 + pad) return;
            if (pt.dx != null && (pt.dx - pt.x) * (pt.dx - pt.x) + (pt.dy - pt.y) * (pt.dy - pt.y) < 4900) {
                el('path', {
                    d: 'M' + pt.x + ' ' + pt.y + ' L' + pt.dx + ' ' + pt.dy,
                    fill: 'none', stroke: '#9fd0e0', 'stroke-width': 0.6, 'stroke-opacity': 0.5,
                    'stroke-dasharray': '2 2.5', 'vector-effect': 'non-scaling-stroke', 'class': 'egw-plink',
                }, gPort);
            }
            el('circle', {
                cx: pt.x, cy: pt.y, r: 3.2, fill: '#ffe7aa', stroke: '#0b1220', 'stroke-width': 1,
                'vector-effect': 'non-scaling-stroke', 'class': 'egw-portdot',
            }, gPort);
            if (pt.n && !(dupNames[normName(pt.n)])) {
                var pt2 = el('text', {
                    x: pt.x, y: pt.y, 'class': 'egw-plabel', 'text-anchor': 'middle',
                    fill: '#bfe0ec', stroke: '#06121a', 'stroke-width': 1.1, 'paint-order': 'stroke', opacity: 0.72,
                    'font-style': 'italic', 'data-px': pt.x, 'data-py': pt.y,
                }, gPort);
                pt2.textContent = pt.n;
            }
        });
    }

    // الزراعة: الدلتا كلها + شريط الوادي — حدود حادة، مفيش هالة
    function drawGreen() {
        if (!gGreen || !green) return;
        gGreen.innerHTML = '';
        var col = green.color || '#4f8b39';
        [['valley', 0.5]].forEach(function (pair) {
            var d = green[pair[0]];
            if (!d) return;
            el('path', {
                d: d, fill: col, 'fill-opacity': pair[1], stroke: col,
                'stroke-width': 0.6, 'stroke-opacity': pair[1],
                'class': 'egw-green', 'data-nosw': '1', 'shape-rendering': 'geometricPrecision',
            }, gGreen);
        });
    }

    function drawRivers() {
        if (!gRiver || !rivers || !rivers.rivers) return;
        gRiver.innerHTML = '';
        var sc0 = svgScale();
        var cls = { '3.0': '', '1.8': '', '1.2': '', '0.9': '' };
        rivers.rivers.forEach(function (rv) {
            var px = rv.r <= 1 ? '3.0' : rv.r <= 2 ? '1.8' : rv.r <= 4 ? '1.2' : '0.9';
            cls[px] += rv.d;
        });
        Object.keys(cls).forEach(function (px) {
            if (!cls[px]) return;
            el('path', {
                d: cls[px], fill: 'none', stroke: px === '3.0' ? '#2b7cb5' : '#3f8fc4', 'stroke-width': (parseFloat(px) / (view.k * sc0)).toFixed(2),
                'stroke-opacity': px === '3.0' ? 1 : px === '1.8' ? 0.8 : 0.62, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
                'data-sw': px, 'class': 'egw-river',
            }, gRiver);
        });
    }

    function drawTerrain() {
        if (!gTerr || !terr || !terr.f) return;
        gTerr.innerHTML = '';
        return;
        var defs = svg.querySelector('defs');
        if (!defs) { defs = el('defs', {}, svg); }
        var fl = el('filter', { id: 'egw-terr-blur', x: '-10%', y: '-10%', width: '120%', height: '120%' }, defs);
        blurEl = el('feGaussianBlur', { stdDeviation: 8 }, fl);
        gTerr.setAttribute('filter', 'url(#egw-terr-blur)');
        terr.f.forEach(function (f) {
            var d = '';
            f.r.forEach(function (ring) {
                d += 'M' + ring.map(function (q) { return q[0] + ' ' + q[1]; }).join(' L') + ' Z';
            });
            if (!d) return;
            el('path', {
                d: d, fill: TERR_COL[f.c] || '#8a8a6a', 'fill-opacity': 0.32,
                'fill-rule': 'evenodd', stroke: 'none', 'class': 'egw-terrf',
            }, gTerr);
        });
    }

    function mix(fg, bg, a) {
        function px(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
        var f = px(fg), b = px(bg), o = '#';
        for (var i = 0; i < 3; i++) {
            var v = Math.round(f[i] * a + b[i] * (1 - a));
            o += ('0' + v.toString(16)).slice(-2);
        }
        return o;
    }

    // المدينة = هيكساجون كبير فيه مباني جوّاه، لونه من تضاريس المكان (زرع/رمل/صخر/تلج)
    var TERCOL = { green: '#6f9a4a', sand: '#d8c08a', rock: '#9c8b72', snow: '#e6edf2' };
    function cityHex(c, g) {
        var R = c.capital ? 15 : 11;
        var gg = el('g', {
            'class': (c.capital ? 'egw-city egw-cap' : 'egw-city') + ' egw-citymark',
            'data-s': R, 'data-wx': c.wx, 'data-wy': c.wy,
            style: 'pointer-events:none',
        }, g);
        var pts = [];
        for (var i = 0; i < 6; i++) {
            var a = Math.PI / 2 + i * Math.PI / 3;
            pts.push((Math.cos(a)).toFixed(3) + ' ' + (Math.sin(a)).toFixed(3));
        }
        el('path', {
            d: 'M' + pts.join(' L') + ' Z', fill: TERCOL[c.ter] || TERCOL.sand,
            'fill-opacity': 0.97, stroke: '#16232c', 'stroke-width': 0.085,
            'stroke-opacity': 0.95, 'stroke-linejoin': 'round',
        }, gg);
        [[-0.52, -0.34, 0.40, 0.34], [-0.06, -0.40, 0.34, 0.28], [-0.34, 0.08, 0.30, 0.34], [0.06, 0.02, 0.36, 0.30]].forEach(function (b) {
            el('rect', {
                x: b[0], y: b[1], width: b[2], height: b[3],
                fill: '#1d2c37', 'fill-opacity': 0.5, stroke: '#0c161d', 'stroke-width': 0.035,
            }, gg);
        });
        return gg;
    }

    function drawDistricts(iso, d) {
        if (!gDist || !d) return;
        var g = gDist.querySelector('[data-dg="' + iso + '"]');
        if (g) return;
        g = el('g', { 'data-dg': iso }, gDist);
        var col = '#7d8a5f';
        for (var i = 0; i < idx.countries.length; i++) if (idx.countries[i].id === iso) col = idx.countries[i].color || col;
        var op = Math.min(0.78, Math.max(0, (view.k - 1.8) * 0.30));
        d.districts.forEach(function (x) {
            var own = state.owner[x.id];
            el('path', {
                d: x.worldD,
                fill: own ? '#c9a227' : 'transparent',
                'fill-opacity': own ? 0.35 : 0,
                stroke: '#0b1220',
                'stroke-width': 1.15,
                'stroke-opacity': op,
                'vector-effect': 'non-scaling-stroke',
                'data-wd': x.id,
            }, g);
        });
        d.districts.forEach(function (x) {
            if (x.wx == null) return;
            // نقطة الالتقاء موجودة في البيانات بس مش بترسم على الخريطة (قاعدة حمو)
        });
        drawNet();
        (d.cities || []).forEach(function (c) {
            cityHex(c, g);
            cityIndex.push({ iso: iso, wx: c.wx, wy: c.wy, name: c.nameAr || '', cap: !!c.capital, ci: (d.cities || []).indexOf(c) + 1 });
            var major = c.capital || (c.pop || 0) >= 500000 || (c.level != null && c.level <= 1);
            var t = el('text', {
                x: c.wx, y: c.wy,
                'class': 'egw-clabel' + (c.capital ? ' egw-clabel-cap' : major ? ' egw-clabel-major' : ' egw-clabel-minor') + (c.capital && iso === focusIso() ? ' egw-clabel-home' : '') + (iso === focusIso() ? ' egw-clabel-mine' : ''),
                'text-anchor': 'middle', direction: 'rtl', style: 'unicode-bidi:isolate', fill: '#fff6dd', stroke: '#060e16', 'stroke-width': 2.0, 'paint-order': 'stroke',
                'data-cy': c.wy, 'data-wx': c.wx, 'data-pop': (c.capital ? 1e9 : 0) + (c.pop || 0),
            }, g);
            t.textContent = c.nameAr || '';
        });
        clearTimeout(labT);
        labT = setTimeout(function () { if (typeof syncZoomLayers === 'function') syncZoomLayers(true); }, 200);
    }

    // سطر الاسم فوق النقطة ولا تحتها: نختار الجهة اللي على الأرض مش على البحر.
    function labelSide(t, wx, wy, fs) {
        var len = (t.textContent || '').length || 1;
        var hw = len * 0.42 * fs * 0.5;
        function wet(yy) {
            var w = 0;
            for (var s = -2; s <= 2; s++) { if (!onLand(wx + s * hw * 0.5, yy)) w++; }
            return w;
        }
        var up = wet(wy - fs * 1.15), dn = wet(wy + fs * 1.55);
        if (up >= 2 && dn <= 1) return -1;
        return 1;
    }

    function cullLabels(k) {
        if (!svg) return;
        var r = svg.getBoundingClientRect();
        if (!r || !r.width) return;
        var sc = Math.max(r.width / W, r.height / H) || 1;
        var offX = (r.width - W * sc) / 2, offY = (r.height - H * sc) / 2;
        var kk = k * sc;
        function sx(wx) { return (k * (wx - W / 2) + view.x) * sc + offX; }
        function sy(wy) { return (k * (wy - H / 2) + view.y) * sc + offY; }
        var placed = [];
        function hits(x, y, half, fh, pad) {
            var n = 0;
            for (var p = 0; p < placed.length; p++) {
                if (Math.abs(placed[p][1] - y) < (placed[p][3] + fh) / 2 + pad &&
                    Math.abs(placed[p][0] - x) < placed[p][2] + half + pad) n++;
            }
            return n;
        }

        var bd = visibleBoard(), bpad = 160;
        var rawL = svg.querySelectorAll('.egw-clabel');
        var labs = [];
        for (var ri = 0; ri < rawL.length; ri++) {
            var rl = rawL[ri], rcl = rl.getAttribute('class') || '';
            if (k < 2.2 && rcl.indexOf('egw-clabel-home') < 0) continue;        // بعيد: بلدك بس
            else if (k < 3.4 && rcl.indexOf('egw-clabel-cap') < 0) continue;    // متوسط: العواصم
            if (k < 6 && rcl.indexOf('egw-clabel-minor') >= 0) continue;
            var rwx = parseFloat(rl.getAttribute('data-wx')), rwy = parseFloat(rl.getAttribute('data-cy'));
            if (!(rwx >= bd.x0 - bpad && rwx <= bd.x1 + bpad && rwy >= bd.y0 - bpad && rwy <= bd.y1 + bpad)) continue;
            labs.push(rl);
        }
        var homeIso = state && state.country;
        labs.sort(function (a, b) {
            var ah = a.getAttribute('class').indexOf('egw-clabel-mine') >= 0 ? 1 : 0;
            var bh = b.getAttribute('class').indexOf('egw-clabel-mine') >= 0 ? 1 : 0;
            if (ah !== bh) return bh - ah;
            return parseFloat(b.getAttribute('data-pop') || 0) - parseFloat(a.getAttribute('data-pop') || 0);
        });
        for (var i = 0; i < labs.length; i++) {
            var t = labs[i];
            var fs = parseFloat(t.getAttribute('font-size') || '9.5');
            var wxp = parseFloat(t.getAttribute('data-wx')), wyp = parseFloat(t.getAttribute('data-cy'));
            var x = sx(wxp), y = sy(wyp);
            var half = (t.textContent || '').length * 0.42 * fs * kk;
            var fh = Math.max(7, fs * kk);
            var isHome = t.getAttribute('class').indexOf('egw-clabel-mine') >= 0;
            var marg = 13;
            var side = labelSide(t, wxp, wyp, fs) > 0 ? 1 : -1;
            var ly = sy(side > 0 ? (wyp - fs * 0.62) : (wyp + fs * 1.15));
            if (hits(x, ly, half, fh, 5) > 0) { var lyAlt = sy(side > 0 ? (wyp + fs * 1.15) : (wyp - fs * 0.62)); if (hits(x, lyAlt, half, fh, 5) === 0) { ly = lyAlt; side = -side; } }
            var hide = (hits(x, ly, half, fh, marg) > 0 ? 1 : 0);
            var cdx = 0, cdy = 0;
            if (!hide) placed.push([x, ly + cdy, half, fh]);
            if (hide) t.setAttribute('data-hide', '1'); else t.removeAttribute('data-hide');
            var baseY = side > 0 ? (wyp - fs * 0.62) : (wyp + fs * 1.15);
            t.setAttribute('y', (baseY + (kk > 0 ? cdy / kk : 0)).toFixed(1));
            t.setAttribute('x', (wxp + (kk > 0 ? cdx / kk : 0)).toFixed(1));
            // النص العربي بيتوسّط على البكسلة مش على نقطة المدينة — نعيد توسيطه على صندوقه الحقيقي
            try {
                var bbx = t.getBBox(), ax = wxp + (kk > 0 ? cdx / kk : 0), cur = bbx.x + bbx.width / 2;
                if (Math.abs(cur - ax) > 0.8) t.setAttribute('x', (ax - (cur - ax)).toFixed(1));
            } catch (e) {}
        }
        // تمريرة أخيرة بالقياس الحقيقي للصندوق: أي اسم بيتصادم فعليًا مع اسم أعلى أولوية يتشال
        // قياس واحد لكل الأسماء (قراءة) وبعدين القرار (كتابة) — عشان ما نعملش reflow لكل اسم
        var list = [], rects = [];
        for (var q2 = 0; q2 < labs.length; q2++) {
            var t3 = labs[q2];
            if (t3.getAttribute('data-hide') === '1') continue;
            var rb = t3.getBoundingClientRect();
            if (!rb.width) continue;
            list.push(t3); rects.push(rb);
        }
        var keepRects = [];
        for (var q4 = 0; q4 < list.length; q4++) {
            var t4 = list[q4], rb2 = rects[q4], clash = false;
            for (var p3 = 0; p3 < keepRects.length; p3++) {
                var kb = keepRects[p3];
                if (rb2.left < kb.right + 10 && rb2.right > kb.left - 10 && rb2.top < kb.bottom + 2 && rb2.bottom > kb.top - 2) { clash = true; break; }
            }
            var mine4 = (t4.getAttribute('class') || '').indexOf('egw-clabel-mine') >= 0;
            if (clash && mine4) {
                // الاسم ما يبعدش عن نقطته أكتر من سطر واحد: سطر واحد بس، ولو لسه متزاحم يتشال
                var h4 = rb2.bottom - rb2.top;
                var ny4 = rb2.top - (h4 + 6), free4 = true;
                for (var p5 = 0; p5 < keepRects.length; p5++) {
                    var k5 = keepRects[p5];
                    if (rb2.left < k5.right + 10 && rb2.right > k5.left - 10 && ny4 < k5.bottom + 2 && ny4 + h4 > k5.top - 2) { free4 = false; break; }
                }
                if (!free4) {
                    // سطر واحد تحت كمان قبل ما نشيل الاسم
                    var ny5 = rb2.top + (h4 + 6); free4 = true;
                    for (var p6 = 0; p6 < keepRects.length; p6++) {
                        var k6 = keepRects[p6];
                        if (rb2.left < k6.right + 10 && rb2.right > k6.left - 10 && ny5 < k6.bottom + 2 && ny5 + h4 > k6.top - 2) { free4 = false; break; }
                    }
                    if (free4) ny4 = ny5;
                }
                if (free4) {
                    var dyw4 = (ny4 - rb2.top) / (kk > 0 ? kk : 1);
                    t4.setAttribute('y', (parseFloat(t4.getAttribute('y') || '0') + dyw4).toFixed(1));
                    keepRects.push({ left: rb2.left, right: rb2.right, top: ny4, bottom: ny4 + h4 });
                } else { t4.setAttribute('data-hide', '1'); }
            } else if (clash) { t4.setAttribute('data-hide', '1'); }
            else { keepRects.push(rb2); }
        }
        var _hid = 0; for (var _q = 0; _q < labs.length; _q++) if (labs[_q].getAttribute('data-hide') === '1') _hid++;
        window.__cullDbg = { ver: 'v6', n: labs.length, hid: _hid, kk: +kk.toFixed(3), k: k };
        // اسم الميناء ما يقعدش جنب اسم مدينة: لو بيتزاحم مع أي اسم ظاهر يتشال (الميناء بيفضل نقطة)
        var pls3 = svg.querySelectorAll('.egw-plabel');
        for (var pi3 = 0; pi3 < pls3.length; pi3++) {
            var pn3 = pls3[pi3];
            var prb3 = pn3.getBoundingClientRect();
            if (!prb3.width) continue;
            var phide3 = false;
            for (var pk3 = 0; pk3 < keepRects.length; pk3++) {
                var kr3 = keepRects[pk3];
                if (prb3.left < kr3.right + 6 && prb3.right > kr3.left - 6 && prb3.top < kr3.bottom + 3 && prb3.bottom > kr3.top - 3) { phide3 = true; break; }
            }
            if (phide3) pn3.setAttribute('data-hide', '1'); else pn3.removeAttribute('data-hide');
        }
        // مفيش اسم يترسم تحت الـHUD: بنحسب آخر الشريط العلوي وبنشيل أي اسم داخل فيه
        var topCut = 0;
        try {
            var hudEl = root ? root.querySelector('.eg-top') : null;
            if (hudEl) { var hr = hudEl.getBoundingClientRect(); if (hr.height > 0) topCut = hr.bottom + 2; }
        } catch (e) {}
        var srect = null;
        try { srect = svg.getBoundingClientRect(); } catch (e) {}
        var allL = svg.querySelectorAll('.egw-slabel,.egw-clabel,.egw-plabel');
        for (var ti = 0; ti < allL.length; ti++) {
            var tr = allL[ti].getBoundingClientRect();
            if (!tr.width) continue;
            // أي اسم بيدخل تحت الـHUD أو بيخرج بره الشاشة بيتشال — مش بيتقص
            if (topCut > 0 && tr.top < topCut) { allL[ti].setAttribute('data-hide', '1'); continue; }
            if (srect && (tr.left < srect.left + 2 || tr.right > srect.right - 2 || tr.bottom > srect.bottom - 2)) allL[ti].setAttribute('data-hide', '1');
        }
        var seas2 = [].slice.call(svg.querySelectorAll('.egw-slabel'));
        for (var q = 0; q < seas2.length; q++) {
            var st = seas2[q];
            var sfs = parseFloat(st.getAttribute('font-size') || '9.5');
            var x2 = sx(parseFloat(st.getAttribute('data-cx'))), y2 = sy(parseFloat(st.getAttribute('data-cy')));
            var half2 = (st.textContent || '').length * 0.42 * sfs * kk;
            var hide2 = hits(x2, y2, half2, sfs * kk, 10) > 0;
            if (!hide2) placed.push([x2, y2, half2, sfs * kk]);
            if (hide2) st.setAttribute('data-hide', '1'); else st.removeAttribute('data-hide');
        }

        var shown = {};
        for (var ci = 0; ci < labs.length; ci++) {
            if (labs[ci].getAttribute('data-hide') !== '1') shown[(labs[ci].textContent || '').trim()] = 1;
        }
        var pls = [].slice.call(svg.querySelectorAll('.egw-plabel'));
        for (var pl = 0; pl < pls.length; pl++) {
            var pt = pls[pl];
            if (shown[(pt.textContent || '').trim()]) { pt.setAttribute('data-hide', '1'); continue; }
            var pfs = parseFloat(pt.getAttribute('font-size') || '8');
            var px = sx(parseFloat(pt.getAttribute('data-px'))), py = sy(parseFloat(pt.getAttribute('data-py'))) + 8;
            var phalf = (pt.textContent || '').length * 0.42 * pfs * kk;
            var phide = hits(px, py, phalf, pfs * kk, 2.6) > 0;
            if (!phide) placed.push([px, py, phalf, pfs * kk]);
            if (phide) pt.setAttribute('data-hide', '1'); else pt.removeAttribute('data-hide');
        }
    }

    var lastLayKey = '';
    function syncZoomLayers(force) {
        if (!svg) return;
        var k = view.k;
        var layKey = k.toFixed(4) + '|' + Math.round(view.x / 300) + '|' + Math.round(view.y / 300);
        if (!force && layKey === lastLayKey) return;
        lastLayKey = layKey;
        var z = k >= 6 ? 'deep' : k >= 3.4 ? 'near' : k >= 2.2 ? 'mid' : 'far';
        if (svg.getAttribute('data-z') !== z) svg.setAttribute('data-z', z);
        // حجم الاسم ثابت على الشاشة: بنستخدم مقياس الـSVG الحقيقي مش رقم ثابت (البورتريه بقى slice فالمقياس اتغيّر)
        var fs = Math.max(0.4, 9.5 / (k * (svgScale() || 0.03621)));
        // الأسماء تكبر شوية مع التقريب عشان تبقى مقروءة في الزوم العميق
        fs *= Math.min(2.2, Math.max(1, 1 + (k - 4.5) * 0.15));
        var sl = svg.querySelectorAll('.egw-slabel');
        for (var si2 = 0; si2 < sl.length; si2++) {
            var sbase = fs * 0.74;
            var shw = parseFloat(sl[si2].getAttribute('data-hw') || '0');
            var slen = (sl[si2].textContent || '').length || 1;
            var scap = shw > 0 ? (2 * shw * 0.92) / (slen * 0.52) : sbase;
            sl[si2].setAttribute('font-size', Math.min(sbase, scap).toFixed(1));
            sl[si2].setAttribute('dominant-baseline', 'middle');
        }
        var bd0 = visibleBoard(), pad0 = 260;
        if (gRiver) gRiver.style.display = k >= 4.5 ? 'inline' : 'none';
        if (gRiver) { var sc1 = svgScale(); var rvs = gRiver.childNodes; for (var ri2 = 0; ri2 < rvs.length; ri2++) { var rv2 = rvs[ri2]; if (rv2.getAttribute && rv2.getAttribute('data-nosw') === '1') continue; if (rv2.setAttribute) rv2.setAttribute('stroke-width', (parseFloat(rv2.getAttribute('data-sw') || 1) / (k * sc1)).toFixed(2)); } }
        if (gPort) gPort.style.display = k >= 2.6 ? 'inline' : 'none';
        if (gLand && k >= 1.7) {
            var limgs = gLand.childNodes;
            for (var li = 0; li < limgs.length; li++) {
                var im2 = limgs[li];
                if (!im2.getAttribute || im2.getAttribute('href')) continue;
                var ds = im2.getAttribute('data-src');
                if (ds) im2.setAttribute('href', ds);
            }
        }
        var wcs = svg.querySelectorAll('[data-wc]');
        var addop = k < 1.5 ? 0.30 : k < 2.6 ? 0.15 : 0;
        for (var wi = 0; wi < wcs.length; wi++) {
            var ob = parseFloat(wcs[wi].getAttribute('data-op') || '0.26');
            wcs[wi].setAttribute('fill-opacity', (ob + addop).toFixed(2));
        }
        var scC = svgScale();
        var cds = svg.querySelectorAll('.egw-citymark');
        for (var ci2 = 0; ci2 < cds.length; ci2++) {
            var dr = parseFloat(cds[ci2].getAttribute('data-s') || 8);
            var cwx = cds[ci2].getAttribute('data-wx'), cwy = cds[ci2].getAttribute('data-wy');
            cds[ci2].setAttribute('transform', 'translate(' + cwx + ' ' + cwy + ') scale(' + (dr / (k * scC)).toFixed(4) + ')');
        }
        var gs = svg.querySelectorAll('.egw-clabel');
        for (var i = 0; i < gs.length; i++) {
            var gx = parseFloat(gs[i].getAttribute('data-wx')), gy = parseFloat(gs[i].getAttribute('data-cy'));
            if (gx < bd0.x0 - pad0 || gx > bd0.x1 + pad0 || gy < bd0.y0 - pad0 || gy > bd0.y1 + pad0) continue;
            gs[i].setAttribute('font-size', fs.toFixed(1));
            gs[i].setAttribute('y', (gy - fs * 0.55).toFixed(1));
        }
        var plsz = svg.querySelectorAll('.egw-plabel');
        for (var pj = 0; pj < plsz.length; pj++) {
            plsz[pj].setAttribute('font-size', (fs * 0.62).toFixed(1));
            plsz[pj].setAttribute('y', (parseFloat(plsz[pj].getAttribute('data-py') || 0) + fs * 0.95).toFixed(1));
        }
        if (typeof cullLabels === 'function') { try { cullLabels(k); } catch (e) { window.__cullErr = String(e && e.message || e); } }
        if (blurEl) blurEl.setAttribute('stdDeviation', Math.max(1.5, Math.min(16, 11 / k)).toFixed(1));
        var nop = Math.min(0.2, Math.max(0, (k - 5.6) * 0.085));
        var lns = svg.querySelectorAll('.egw-net-land');
        for (var li = 0; li < lns.length; li++) lns[li].setAttribute('stroke-opacity', nop.toFixed(2));
        var sns = svg.querySelectorAll('.egw-net-sea');
        for (var si = 0; si < sns.length; si++) sns[si].setAttribute('stroke-opacity', Math.min(0.5, nop * 1.3).toFixed(2));
        var sls = svg.querySelectorAll('.egw-sealine');
        var slop = Math.min(0.3, Math.max(0, (k - 4.9) * 0.16));
        for (var si3 = 0; si3 < sls.length; si3++) sls[si3].setAttribute('stroke-opacity', slop.toFixed(2));
        var dop = Math.min(0.52, Math.max(0, (k - 1.8) * 0.2));
        var ds = svg.querySelectorAll('[data-dg] path[data-wd]');
        for (var j = 0; j < ds.length; j++) ds[j].setAttribute('stroke-opacity', dop.toFixed(2));
    }

    function visibleBoard() {
        var r = svg ? svg.getBoundingClientRect() : null;
        if (!r || !r.width) return { x0: 0, y0: 0, x1: W, y1: H };
        var sc = Math.max(r.width / W, r.height / H) || 1;
        var halfW = Math.min(W / 2, (r.width / sc) / 2), halfH = Math.min(H / 2, (r.height / sc) / 2), k = view.k;
        var ax = W / 2 + (W / 2 - halfW - view.x) / k, bx = W / 2 + (W / 2 + halfW - view.x) / k;
        var ay = H / 2 + (H / 2 - halfH - view.y) / k, by = H / 2 + (H / 2 + halfH - view.y) / k;
        return { x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) };
    }

    // بنحمّل مقاطعات بلدين في المرة عشان مايتعملش كل الشغل في فريم واحد ويتلخّم التحريك
    function maybeLoadDistricts() {
        if (!idx || view.k < 1.8) return;
        var b = visibleBoard(), n = 0, more = false;
        idx.countries.forEach(function (c) {
            var w = c.wbbox;
            if (!w) return;
            var inside = !(w[2] < b.x0 || w[0] > b.x1 || w[3] < b.y0 || w[1] > b.y1);
            if (!inside || loaded[c.id]) return;
            if (n >= 2) { more = true; return; }
            n++; districtsFor(c.id);
        });
        if (more) { clearTimeout(loadT); loadT = setTimeout(maybeLoadDistricts, 180); }
    }

    // اللانشر بتاع اللعبة بيفضل مرسوم فوق الخريطة لو فتحنا العالم من غير ما اللعبة تقفله،
    // فبنشيله من الـDOM خالص وقت اللعب ونرجّعه لما نقفل.
    var parkedMenus = [];
    function sweepMenus() {
        var ns = document.querySelectorAll('.eg-intro.eg-menu');
        for (var i = 0; i < ns.length; i++) {
            var n = ns[i];
            if (!n.parentNode) continue;
            parkedMenus.push({ n: n, p: n.parentNode, next: n.nextSibling });
            n.parentNode.removeChild(n);
        }
    }
    function restoreMenus() {
        for (var i = 0; i < parkedMenus.length; i++) {
            var it = parkedMenus[i];
            try {
                if (it.next && it.next.parentNode === it.p) it.p.insertBefore(it.n, it.next);
                else it.p.appendChild(it.n);
                it.n.style.display = '';
            } catch (e) {}
        }
        parkedMenus = [];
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
            '<svg class="egw-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice">' +
            '<g id="egw-world"></g></svg>' +
            '<div class="eg-top egw-hud" style="top:0;height:44px;align-items:center;justify-content:space-between;direction:rtl;padding:4px 10px 0">' +
            '<div class="eg-resbar" id="egw-res">' +
            '<div class="eg-money" title="خزينة الدولة"><b id="egw-treas">٠</b></div>' +
            '<div class="eg-rescell ec-cell" title="الدخل اليومي"><i class="egw-lbl">دخل</i><b id="egw-inc">0</b></div>' +
            '<div class="eg-rescell ec-cell" title="السكان"><i class="egw-lbl">سكان</i><b id="egw-pop">0</b></div>' +
            '<div class="eg-rescell ec-cell" title="الجيش"><i class="egw-lbl">جيش</i><b id="egw-army">0</b></div>' +
            '</div>' +
            '</div>' +
            '<div class="egw-zoom">' +
            '<button type="button" data-z="in" aria-label="تكبير">+</button>' +
            '<button type="button" data-z="out" aria-label="تصغير">−</button>' +
            '<button type="button" data-z="fit" aria-label="الخريطة كلها">⤢</button>' +
            '</div>';
        document.body.appendChild(root);
        document.body.classList.add('egw-open');
        // كل رقم في شاشة الخريطة عربي-هندي، ما عدا الساعات (00:00) والعدادات
        if (!window.__egwAr) {
            window.__egwAr = 1;
            var conv = function () {
                if (!document.body.classList.contains('egw-open')) return;
                var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, list = [];
                while ((n = w.nextNode())) list.push(n);
                for (var i = 0; i < list.length; i++) {
                    var t = list[i], v = t.nodeValue;
                    if (!v || !/[0-9]/.test(v)) continue;
                    var skip = 0, el2 = t.parentElement;
                    for (var k = 0; k < 4 && el2; k++) {
                        var cl = String(el2.className || '') + ' ' + (el2.id || '');
                        if (/clock|time|timer/i.test(cl)) { skip = 1; break; }
                        el2 = el2.parentElement;
                    }
                    if (skip) continue;
                    var nv = v.replace(/[0-9]/g, function (d) { return AR_D[+d]; });
                    if (nv !== v) t.nodeValue = nv;
                }
            };
            setInterval(conv, 900);
        }
        sweepMenus();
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
            Promise.resolve(null),
            Promise.resolve(null),
            Promise.resolve(null),
            fetch('./world/ports.json', { cache: 'force-cache' }).then(function (r) { return r.ok ? r.json() : null; }),
            fetch('./world/rivers.json', { cache: 'force-cache' }).then(function (r) { return r.ok ? r.json() : null; }),
            fetch('./world/green.json', { cache: 'force-cache' }).then(function (r) { return r.ok ? r.json() : null; }),
        ])
            .then(function (res) {
                idx = res[0];
                if (res[1]) net = res[1];
                if (res[2]) terr = res[2];
                if (res[3]) sea = res[3];
                ports = res[4];
                rivers = res[5];
                green = res[6];
                drawCountries();
                drawGreen();
                drawRivers();
                if (state && state.country) districtsFor(state.country);
                applyView();
        loadStats();
        fillHud();
                var dsum = 0;
                idx.countries.forEach(function (cc) { dsum += cc.districts || 0; });
                info.textContent = (state.country ? countryName(state.country) + ' · ' : '') +
                    diffName(state.difficulty) + ' · ' + speedName(state.speed) + ' · اليوم ' + (state.day || 1);
                window.__egw = { idx: idx, net: net, state: state, view: view, applyView: applyView, drawDistricts: drawDistricts, route: route, drawRoute: drawRoute, drawNet: drawNet, drawSeaRoutes: drawSeaRoutes, loaded: loaded, onLand: onLand, landMask: landMask, dryLine: dryLine, wetLine: wetLine };
            })
            .catch(function (e) {
                info.textContent = 'فشل تحميل الخريطة';
            });
    }

    function close() {
        restoreMenus();
        document.body.classList.remove('egw-open');
        if (root && root.parentNode) root.parentNode.removeChild(root);
        root = null; svg = null; gWorld = null; gDist = null;
    }

    // view.x/view.y هما مكان مركز الخريطة على الـ viewBox، فحدود التحريك بتتحسب من الزوم نفسه:
    // مركز العالم لازم يفضل بين نص شباك العرض و(العرض - نص الشباك) عشان الخريطة تغطي الشاشة كلها.
    function clamp() {
        if (!(view.k > 0)) view.k = 1;
        view.k = Math.max(0.7, Math.min(40, view.k));
        var k = view.k;
        // الخريطة بتلف ٣٦٠° على كل الزومات: مفيش حد شرق/غرب، المحيط الهادي بيوصل لأمريكا وروسيا
        var per = k * W;
        view.x = ((view.x % per) + per) % per;
        var yt = H - k * H / 2, yb = k * H / 2;
        view.y = yt > yb ? H / 2 : Math.min(Math.max(view.y, yt), yb);
    }
    var lastSc = 0.0376;
    function svgScale() {
        var r = svg ? svg.getBoundingClientRect() : null;
        if (r && r.width > 200 && r.height > 120) { var v = Math.max(r.width / W, r.height / H); if (v > 0.004 && v < 0.2) lastSc = v; }
        return lastSc;
    }
    function wrapX(x) { var v = ((x % W) + W) % W; return v; }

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
                if (pinch.d > 8) { view.k = pinch.k * (d / pinch.d); clamp(); dragging = true; applyView(); moved = true; }
            } else if (p.length === 1 && drag) {
                var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
                if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
                moved = true; dragging = true;
                var r = svg.getBoundingClientRect();
                var u = Math.max(W / r.width, H / r.height);
                var px0 = drag.vx + dx * u;
                view.x = px0;
                view.y = drag.vy + dy * u;
                clamp();
                if (Math.abs(view.x - px0) > view.k * W / 2) drag.vx += view.x - px0;
                applyView();
            }
        });
        function end(e) {
            if (!pts.has(e.pointerId)) return;
            pts.delete(e.pointerId);
            if (pts.size < 2) pinch = null;
            if (pts.size === 0) {
                if (!moved) tap(e);
                drag = null; moved = false;
                if (dragging) { dragging = false; applyView(); maybeLoadDistricts(); }
            }
        }
        svg.addEventListener('pointerup', end);
        svg.addEventListener('pointercancel', end);
    }

    // خريطة اللعبة بتحتاج ضغطة واحدة عشان تعرّف __egOpenCity — بنعملها في نقطة ميتة
    function primeGameMap(tries) {
        tries = tries == null ? 6 : tries;
        if (window.__egOpenCity || tries <= 0) return;
        try {
            var sv = document.querySelector('.eg-svg');
            if (!sv) return;
            var r = sv.getBoundingClientRect();
            var x = r.left + 4, y = r.top + r.height - 6;
            ['pointerdown', 'pointerup'].forEach(function (tp) {
                sv.dispatchEvent(new PointerEvent(tp, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', isPrimary: true }));
            });
        } catch (e) { window.__egPrimeErr = String(e && e.message || e); }
        setTimeout(function () { primeGameMap(tries - 1); }, 450);
    }

    // تلوين المقاطعات بلون صاحبها من حالة اللعبة نفسها (__egState.owner)
    var OWNCOL = ['#c9a227', '#b0503c', '#3f7f6f', '#7a5aa8', '#4f6f9e', '#a8803c', '#8f5c8f'];
    var ownerMapCache = null;
    function buildOwnerMap() {
        ownerMapCache = {};
        var provs = document.querySelectorAll('.eg-svg [data-prov]');
        var mine = svg.querySelectorAll('[data-dg] path[data-wd]');
        if (!provs.length || !mine.length) return;
        // نفس مساحة المعرفات (EGY-dN) في اللعبة وخريطتي: اربطها مباشرة قبل أي هندسة
        var st0 = window.__egState || {}, ow0 = st0.owner || {};
        for (var q = 0; q < mine.length; q++) {
            var wid = mine[q].getAttribute('data-wd');
            if (wid && ow0[wid] !== undefined && ow0[wid] !== null) ownerMapCache[wid] = wid;
        }
        window.__egOwnerDirect = Object.keys(ownerMapCache).length;
        for (var i = 0; i < provs.length; i++) {
            var pid0 = provs[i].getAttribute('data-prov');
            if (pid0 && ownerMapCache[pid0]) continue;
            var p = provs[i], bb = p.getBBox ? p.getBBox() : null;
            if (!bb || !bb.width) continue;
            var ctm = p.getScreenCTM && p.getScreenCTM();
            if (!ctm) continue;
            var pt = svg.createSVGPoint(); pt.x = bb.x + bb.width / 2; pt.y = bb.y + bb.height / 2;
            var sp = pt.matrixTransform(ctm);
            var w = toWorld(sp.x, sp.y);
            var hit = null;
            for (var j = 0; j < mine.length; j++) {
                if (inFill(mine[j], w.x, w.y)) { hit = mine[j].getAttribute('data-wd'); break; }
            }
            if (!hit) {
                // مفيش احتواء: ناخد أقرب مقاطعة عندي بالمسافة
                var best = 1e18;
                for (var k2 = 0; k2 < mine.length; k2++) {
                    var mb = mine[k2].getBBox ? mine[k2].getBBox() : null;
                    if (!mb || !mb.width) continue;
                    var mc = mine[k2].getScreenCTM && mine[k2].getScreenCTM();
                    if (!mc) continue;
                    var mp = svg.createSVGPoint(); mp.x = mb.x + mb.width / 2; mp.y = mb.y + mb.height / 2;
                    var mw = toWorld(mp.matrixTransform(mc).x, mp.matrixTransform(mc).y);
                    var dd = (mw.x - w.x) * (mw.x - w.x) + (mw.y - w.y) * (mw.y - w.y);
                    if (dd < best) { best = dd; hit = mine[k2].getAttribute('data-wd'); }
                }
            }
            if (hit) ownerMapCache[p.getAttribute('data-prov')] = hit;
        }
        window.__egOwnerMap = Object.keys(ownerMapCache).length;
    }
    function paintOwners() {
        if (!svg) return false;
        var paths = svg.querySelectorAll('[data-dg] path[data-wd]');
        if (!paths.length) return false;
        var st = window.__egState;
        var gold = {}, painted = 0, i, pth, id, gid, ow;
        var myF = 0;
        if (st && st.owner) {
            var provN = document.querySelectorAll('.eg-svg [data-prov]').length;
            if (!ownerMapCache || Object.keys(ownerMapCache).length < Math.max(4, provN * 0.6)) buildOwnerMap();
            // الربط المباشر (نفس المعرّف) بيغلب أي ربط هندسي — من غير كده مقاطعات
            // الجيران بتسرق لونها فوق مقاطعاتي
            var byMy = {};
            for (gid in ownerMapCache) {
                if (ownerMapCache[gid] === gid) continue;
                ow = st.owner[gid];
                if (ow === undefined || ow === null) continue;
                byMy[ownerMapCache[gid]] = ow;
            }
            for (gid in ownerMapCache) {
                if (ownerMapCache[gid] !== gid) continue;
                ow = st.owner[gid];
                if (ow === undefined || ow === null) continue;
                byMy[ownerMapCache[gid]] = ow;
            }
            if (st.capital !== undefined && st.owner[st.capital] !== undefined && st.owner[st.capital] !== null) myF = st.owner[st.capital];
            else if (st.player && typeof st.player === 'number') myF = st.player;
            for (var mid in byMy) if (byMy[mid] === myF) gold[mid] = 1;
        } else {
            // مفيش حالة أطلس (حملة حرب كبرى لوحدها): دولة سيف العالم هي بلد اللاعب،
            // فكل مقاطعاتها ملوّنة والجيران محايدين — قاعدة حمو.
            var iso = (state && state.country) || focusIso();
            var grp = iso ? svg.querySelector('[data-dg="' + iso + '"]') : null;
            if (grp) {
                var ps = grp.querySelectorAll('path[data-wd]');
                for (i = 0; i < ps.length; i++) {
                    id = ps[i].getAttribute('data-wd');
                    if (id) gold[id] = 1;
                }
            }
        }
        window.__egMyFaction = myF;
        for (i = 0; i < paths.length; i++) {
            pth = paths[i];
            id = pth.getAttribute('data-wd');
            if (!pth.hasAttribute('data-ofill')) pth.setAttribute('data-ofill', pth.getAttribute('fill') || '');
            if (gold[id]) {
                pth.setAttribute('fill', '#c9a227');
                pth.setAttribute('fill-opacity', '0.62');
                pth.setAttribute('stroke', '#c9a227');
                pth.setAttribute('stroke-opacity', '0.75');
                pth.setAttribute('data-own', String(myF));
                painted++;
                continue;
            }
            var of = pth.getAttribute('data-ofill');
            if (of) pth.setAttribute('fill', of); else pth.removeAttribute('fill');
            pth.removeAttribute('fill-opacity');
            pth.removeAttribute('stroke');
            pth.removeAttribute('stroke-opacity');
            pth.removeAttribute('data-own');
        }
        window.__egOwnPainted = painted;
        return painted > 0;
    }

    function animate(r) {
        if (!gMark || !r || !r.hops.length) return;
        var pts = [];
        r.hops.forEach(function (e) {
            (e.path || []).forEach(function (p) { pts.push(p); });
        });
        if (pts.length < 2) return;
        gMark.innerHTML = '';
        var dot = el('circle', { r: 6, fill: '#fff2c6', stroke: '#0b1220', 'stroke-width': 1.4 }, gMark);
        var i = 0;
        var timer = setInterval(function () {
            if (i >= pts.length) { clearInterval(timer); return; }
            dot.setAttribute('cx', pts[i][0]);
            dot.setAttribute('cy', pts[i][1]);
            i++;
        }, 40);
        r.__timer = timer;
    }

    function nodeIndex() {
        if (!net) return null;
        if (net.__i) return net.__i;
        var i = {};
        net.nodes.forEach(function (n) { i[n.id] = n; });
        var adj = {};
        net.edges.forEach(function (e) {
            (adj[e.a] = adj[e.a] || []).push([e.b, e.km || 1, e]);
            (adj[e.b] = adj[e.b] || []).push([e.a, e.km || 1, e]);
        });
        net.__i = { node: i, adj: adj };
        return net.__i;
    }

    function route(fromId, toId, opts) {
        var ix = nodeIndex();
        if (!ix || !ix.node[fromId] || !ix.node[toId]) return null;
        var allow = Array.isArray(opts) ? opts : (opts && opts.allow) || null;
        var dist = {}, prev = {}, seen = {};
        dist[fromId] = 0;
        var pq = [[0, fromId]];
        while (pq.length) {
            pq.sort(function (a, b) { return a[0] - b[0]; });
            var cur = pq.shift(), id = cur[1];
            if (seen[id]) continue;
            seen[id] = 1;
            if (id === toId) break;
            (ix.adj[id] || []).forEach(function (nb) {
                if (allow && allow.indexOf(nb[2].kind) < 0) return;
                var nd = dist[id] + nb[1];
                if (dist[nb[0]] == null || nd < dist[nb[0]]) {
                    dist[nb[0]] = nd; prev[nb[0]] = [id, nb[2]];
                    pq.push([nd, nb[0]]);
                }
            });
        }
        if (dist[toId] == null) return null;
        var hops = [], c = toId;
        while (prev[c]) { hops.push(prev[c][1]); c = prev[c][0]; }
        hops.reverse();
        return { km: dist[toId], hops: hops };
    }

    // خط التاريخ: الضلع اللي بين طرفي اللوحة بيتقسم عند الحد بدل ما يترسم خط عبر الشاشة
    function seamSafePath(pts) {
        var out = [], cur = null;
        for (var i = 1; i < pts.length; i++) {
            var a = pts[i - 1], b = pts[i];
            var dx = b[0] - a[0];
            if (Math.abs(dx) > W / 2) {
                // crossing the seam: split at x=0 or x=W
                var edge = dx > 0 ? 0 : W;
                var t = (edge - a[0]) / dx;
                var ya = a[1] + (b[1] - a[1]) * t;
                if (cur) { cur.push([edge, ya]); out.push(cur); }
                else out.push([[a[0], a[1]], [edge, ya]]);
                cur = [[edge === 0 ? W : 0, ya], [b[0], b[1]]];
            } else {
                if (!cur) cur = [[a[0], a[1]]];
                cur.push([b[0], b[1]]);
            }
        }
        if (cur) out.push(cur);
        return out
            .filter(function (seg) { return seg.length > 1; })
            .map(function (seg) { return 'M' + seg.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L'); })
            .join(' ');
    }

    function drawRoute(r) {
        if (!gPath) return;
        gPath.innerHTML = '';
        if (!r) return;
        r.hops.forEach(function (e) {
            var pts = e.path && e.path.length > 1 ? e.path : [[e.ax, e.ay], [e.bx, e.by]];
            if (!pts || !pts.length) return;
            var d = seamSafePath(pts);
            if (!d) return;
            el('path', {
                d: d,
                fill: 'none',
                stroke: e.kind === 'sea' ? '#5fd0e6' : e.kind === 'coast' ? '#ffd27d' : '#ffe798',
                'stroke-width': 2.4,
                'stroke-opacity': 0.95,
                'vector-effect': 'non-scaling-stroke',
                'stroke-linejoin': 'round',
                'stroke-linecap': 'round',
            }, gPath);
        });
    }

    function screenToWorld(cx, cy) {
        var r = svg.getBoundingClientRect();
        var sc = Math.max(r.width / W, r.height / H) || 1;
        var offX = (r.width - W * sc) / 2, offY = (r.height - H * sc) / 2;
        return { x: (cx - r.left - offX) / sc, y: (cy - r.top - offY) / sc, sc: sc };
    }
    function toWorld(cx, cy) {
        var p = screenToWorld(cx, cy);
        return { x: (p.x - view.x) / view.k + W / 2, y: (p.y - view.y) / view.k + H / 2, sc: p.sc };
    }
    function inFill(node, wx, wy) {
        try {
            for (var i = -1; i <= 1; i++) {
                if (node.isPointInFill(new DOMPoint(wx + i * W, wy))) return true;
            }
        } catch (err) {}
        return false;
    }
    function pickCity(cx, cy) {
        var p = toWorld(cx, cy);
        var best = null, bd = Infinity;
        for (var i = 0; i < cityIndex.length; i++) {
            var c = cityIndex[i];
            var dx = c.wx - p.x; dx -= Math.round(dx / W) * W;
            var dy = c.wy - p.y;
            var dd = dx * dx + dy * dy;
            if (dd < bd) { bd = dd; best = c; }
        }
        if (!best) return null;
        var lim = 16 / (p.sc * view.k);
        return bd <= lim * lim ? best : null;
    }
    function markAt(wx, wy) {
        if (!gMark) return;
        gMark.innerHTML = '';
        var p = screenToWorld(0, 0);
        var rr = 13 / (p.sc * view.k);
        el('circle', { cx: wx, cy: wy, r: rr, fill: 'none', stroke: '#ffe798', 'stroke-width': 2, 'stroke-opacity': 0.95, 'vector-effect': 'non-scaling-stroke' }, gMark);
    }
    function tap(e) {
        if (!svg) return;
        var info = root && root.querySelector('#egw-info');
        var p = toWorld(e.clientX, e.clientY);
        // اللعبة: (١) أول ضغطة على مدينة بتبدأ الحملة بدوال اللعبة نفسها (v8/z8)
        // (٢) بعد كده كل ضغطة على مدينة بتنادي __egOpenCity بتاع اللعبة فالبانل يفتح فوق خريطتي
        try {
            var c0 = pickCity(e.clientX, e.clientY);
            if (c0) {
                if (!window.__egState && window.__egStartWorld && window.__egSet) {
                    var stt = window.__egStartWorld(0, c0.iso, c0.ci || 1);
                    if (stt) {
                        window.__egSet(stt);
                        window.__egwCity = c0;
                        try { if (window.__sfx && window.__sfx.play) window.__sfx.play('tap'); } catch (e3) {}
                        setTimeout(primeGameMap, 260);
                        setTimeout(paintOwners, 350); setTimeout(paintOwners, 900); setTimeout(paintOwners, 1800); setTimeout(paintOwners, 3000);
                        if (info) info.textContent = (c0.name || 'مدينة') + ' · بدأت الحملة';
                        return;
                    }
                }
                if (window.__egState && window.__egOpenCity) {
                    try { window.__egOpenCity(c0.ci || 1); } catch (e5) { window.__egOpenErr = String(e5 && e5.message || e5); }
                    try { if (window.__sfx && window.__sfx.play) window.__sfx.play('tap'); } catch (e6) {}
                    markAt(c0.wx, c0.wy);
                    if (info) info.textContent = (c0.name || 'مدينة') + ' · ' + countryName(c0.iso);
                    return;
                }
            }
        } catch (e4) { window.__egStartErr = String(e4 && e4.message || e4); }
        // الضغط على المدينة يروح للعبة نفسها: بنخفي طبقتي لجزء من الثانية عشان
        // elementFromPoint بتاع اللعبة يشوف عناصرها هي، وبنبعت له نفس الحدث
        try {
            var sent = false;
            var prevVis = svg.style.visibility;
            svg.style.visibility = 'hidden';
            var hitEl = document.elementFromPoint(e.clientX, e.clientY);
            svg.style.visibility = prevVis;
            var target = hitEl && hitEl.closest && hitEl.closest('[data-pick-city],[data-city],[data-baked-city],[data-prov]');
            if (target) {
                ['pointerdown', 'pointerup'].forEach(function (tp) {
                    try {
                        target.dispatchEvent(new PointerEvent(tp, { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, pointerId: 1, pointerType: 'touch', isPrimary: true }));
                    } catch (er2) {}
                });
                sent = true;
            }
            window.__egTapSent = sent ? (target.getAttribute('data-pick-city') || target.getAttribute('data-city') || target.getAttribute('data-prov') || 'yes') : 'none';
            if (sent) return;
        } catch (err) { window.__egTapErr = String(err && err.message || err); }
        var city = pickCity(e.clientX, e.clientY);
        var snd = function () { try { if (window.__sfx && window.__sfx.play) window.__sfx.play('tap'); } catch (err) {} };
        if (city && info) {
            snd();
            markAt(city.wx, city.wy);
            info.textContent = (city.name || 'مدينة') + ' · ' + countryName(city.iso) + (city.cap ? ' · العاصمة' : '');
            return;
        }
        var nodes = svg.querySelectorAll('[data-dg] path[data-wd]');
        for (var i = 0; i < nodes.length; i++) {
            var d = nodes[i];
            if (!inFill(d, p.x, p.y)) continue;
            snd();
            var id = d.getAttribute('data-wd');
            var nm = districtName(id);
            markAt(p.x, p.y);
            if (sel && sel !== id) {
                var r = route(sel, id);
                drawRoute(r);
                info.textContent = r ? (districtName(sel) || sel) + ' ← ' + (nm || id) + ' · ' + Math.round(r.km) + ' كم · ' + r.hops.length + ' خطوة' : 'مفيش مسار';
                if (r) animate(r);
                sel = null;
            } else {
                sel = id;
                info.textContent = nm || id;
                d.setAttribute('fill', '#ffe798');
                d.setAttribute('fill-opacity', '0.55');
            }
            return;
        }
        var cs = svg.querySelectorAll('path[data-wc]');
        for (var j = 0; j < cs.length; j++) {
            if (!inFill(cs[j], p.x, p.y)) continue;
            snd();
            info.textContent = countryName(cs[j].getAttribute('data-wc'));
            return;
        }
    }

    // المدخل جوه قائمة نطاق الخريطة: بنفتح صف «الحرب الكبرى» المقفول بدل ما نحط زرار برّه
    var openedAt = 0;
    function fromRow(ev) {
        if (ev) { ev.stopPropagation(); if (ev.cancelable) ev.preventDefault(); }
        var now = Date.now();
        if (now - openedAt < 900) return;
        openedAt = now;
        if (window.__egwFlow && window.__egwFlow.start) window.__egwFlow.start();
        else open();
    }
    function ensureEntry() {
        var rows = document.querySelectorAll('button.eg-menu-row, .eg-menu-list button, .eg-menu-list [role=button]');
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (r.getAttribute('data-egw-hooked') === '2') continue;
            if ((r.innerText || '').replace(/\s+/g, ' ').indexOf('الحرب الكبرى') < 0) continue;
            r.setAttribute('data-egw-hooked', '2');
            r.classList.remove('locked');
            r.removeAttribute('disabled');
            var lk = r.querySelector('.eg-menu-lock');
            if (lk) lk.remove();
            var walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), n;
            while ((n = walk.nextNode())) {
                if (/قريبًا|قريبا/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/قريبًا|قريبا/g, '٢٤٣ دولة');
                if (/[0-9]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/[0-9]/g, function (d) { return AR_D[+d]; });
            }
            r.style.opacity = '1';
            r.style.cursor = 'pointer';
            r.addEventListener('pointerdown', fromRow, true);
            r.addEventListener('touchstart', fromRow, true);
            r.addEventListener('click', fromRow, true);
        }
        // كل الأرقام في القوائم عربي-هندي (نفس الدالة)، ما عدا أي ساعة أو عدّاد
        var mroots = document.querySelectorAll('.eg-intro, .eg-menu, .eg-menu-list');
        for (var mi = 0; mi < mroots.length; mi++) {
            var w2 = document.createTreeWalker(mroots[mi], NodeFilter.SHOW_TEXT), t2, arr = [];
            while ((t2 = w2.nextNode())) arr.push(t2);
            for (var ai = 0; ai < arr.length; ai++) {
                var tx = arr[ai], val = tx.nodeValue;
                if (!val || !/[0-9]/.test(val)) continue;
                var e3 = tx.parentElement, bad = 0;
                for (var kk = 0; kk < 4 && e3; kk++) {
                    if (/clock|time|timer/i.test(String(e3.className || '') + ' ' + (e3.id || ''))) { bad = 1; break; }
                    e3 = e3.parentElement;
                }
                if (bad) continue;
                tx.nodeValue = val.replace(/[0-9]/g, function (d) { return AR_D[+d]; });
            }
        }
    }
    try {
        new MutationObserver(function () { ensureEntry(); }).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    setTimeout(ensureEntry, 3000);
    window.__egwOpen = open;
})();
