/* الحرب الكبرى — تدفق البداية زي الشرق الأوسط بالحرف:
 * نطاق الخريطة ← الصعوبة والسرعة ← اختيار الدولة بالأعلام ← ابدأ.
 * مفتاح الحفظ الخاص بالعالم وحده: unite-egypt.world.save.v1
 */
(function () {
    var KEY = 'unite-egypt.world.save.v1';
    var st = document.createElement('style');
    st.textContent = 'body.egw-flow-open .eg-zoom,body.egw-flow-open .eg-vignette{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
    var idx = null, isoMap = {}, idxP = null;
    var pick = { diff: 'amateur', speed: 'normal', country: 'EGY' };
    var host = null, screen = null;
    var DIFFS = [
        { id: 'bot', name: 'بوت', desc: 'خصم بطيء: يبني جيشه على مهله ويهاجم أقل.', glyph: 'star' },
        { id: 'amateur', name: 'هاوي', desc: 'متوازن: يبني ويهاجم بانتظام.', glyph: 'shield' },
        { id: 'pro', name: 'محترف', desc: 'شرس: يبني أسرع، ويستغل أي ثغرة في حدودك.', glyph: 'crown' }
    ];
    var SPEEDS = [
        { id: 'normal', name: 'عادي', desc: 'يوم حقيقي = يومان في اللعبة' },
        { id: 'fast', name: 'أسرع', desc: 'يوم حقيقي = 5 أيام في اللعبة' }
    ];
    var GLYPH = {
        star: 'M12 2.5 15 9l7 .9-5.1 4.8 1.3 7L12 18.2 5.8 21.7l1.3-7L2 9.9 9 9l3-6.5Z',
        shield: 'M12 2 4.5 5v6.4c0 4.6 3.1 8.7 7.5 10.1 4.4-1.4 7.5-5.5 7.5-10.1V5L12 2Zm0 3.6 5 1.9v3.9c0 3.3-2 6.3-5 7.5-3-1.2-5-4.2-5-7.5V7.5l5-1.9Z',
        crown: 'M3 7l4 3 5-6 5 6 4-3-2 12H5L3 7Z',
        bolt: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z'
    };

    function loadIdx() {
        if (!idxP) {
            idxP = Promise.all([
                fetch('./world/index.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }),
                fetch('./world/w/flags.json', { cache: 'force-cache' }).then(function (r) { return r.json(); }).catch(function () { return {}; })
            ]).then(function (a) { idx = a[0]; isoMap = a[1] || {}; return idx; });
        }
        return idxP;
    }
    function nameOf(iso) {
        if (!idx) return iso;
        for (var i = 0; i < idx.countries.length; i++) if (idx.countries[i].id === iso) return idx.countries[i].nameAr || iso;
        return iso;
    }
    function flagUrl(iso) {
        var c2 = (isoMap[iso] || '').toLowerCase();
        return c2 ? './wflags/' + c2 + '.png' : '';
    }
    function emojiFlag(iso) {
        var c2 = (isoMap[iso] || '').toUpperCase();
        if (c2.length !== 2) return '🏳';
        return String.fromCodePoint(0x1F1E6 + c2.charCodeAt(0) - 65, 0x1F1E6 + c2.charCodeAt(1) - 65);
    }
    function state() {
        try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) return s; } catch (e) {}
        return { v: 1, day: 1, owner: {}, capital: null, stage: 'world' };
    }
    function writeState(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

    function close() {
        if (host && host.parentNode) host.parentNode.removeChild(host);
        host = null; screen = null;
        document.body.classList.remove('egw-flow-open');
    }
    function shell(cls) {
        close();
        host = document.createElement('div');
        host.className = 'eg-intro eg-menu';
        host.setAttribute('data-egw-flow', '1');
        host.style.cssText = 'position:fixed;inset:0;z-index:9600';
        screen = document.createElement('div');
        screen.className = cls;
        host.appendChild(screen);
        document.body.appendChild(host);
        document.body.classList.add('egw-flow-open');
        return screen;
    }
    function row(o, on, kind) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'eg-menu-row';
        var g = kind === 'speed' ? GLYPH.bolt : GLYPH[o.glyph] || GLYPH.star;
        b.innerHTML = '<span class="eg-menu-glyph"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="eg-ico"><path d="' + g + '" fill="currentColor"></path></svg></span>' +
            '<span class="eg-menu-text"><b>' + (on ? '✓ ' : '') + o.name + '</b><em>' + o.desc + '</em></span>';
        return b;
    }
    function head(title, back) {
        var h = document.createElement('div');
        h.className = 'eg-menu-head';
        h.innerHTML = '<button type="button" class="eg-menu-back" aria-label="رجوع">‹</button><b>' + title + '</b>';
        h.querySelector('.eg-menu-back').addEventListener('click', back);
        return h;
    }
    function titleBlock(parent, eyebrow) {
        var glow = document.createElement('div'); glow.className = 'eg-intro-glow';
        var eye = document.createElement('div'); eye.className = 'eg-intro-eyebrow'; eye.textContent = eyebrow;
        var t = document.createElement('h1'); t.className = 'eg-intro-title'; t.textContent = 'صعود الإمبراطوريات';
        var rule = document.createElement('div'); rule.className = 'eg-intro-rule';
        parent.appendChild(glow); parent.appendChild(eye); parent.appendChild(t); parent.appendChild(rule);
    }
    function buttons(primaryLabel, onPrimary, onBack) {
        var w = document.createElement('div');
        w.style.cssText = 'display:flex;gap:8px;margin-top:10px';
        var p = document.createElement('button');
        p.type = 'button'; p.className = 'eg-btn'; p.style.cssText = 'flex:1 1 0%'; p.textContent = primaryLabel;
        p.addEventListener('click', onPrimary);
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'eg-btn';
        b.style.cssText = 'flex:1 1 0%;background:rgba(255,255,255,.08);color:#eaf2f8;box-shadow:none';
        b.textContent = 'رجوع';
        b.addEventListener('click', onBack);
        w.appendChild(p); w.appendChild(b);
        return w;
    }

    function screenDifficulty() {
        var s = shell('eg-intro eg-menu');
        var card = document.createElement('div');
        card.className = 'eg-menu-card';
        titleBlock(card, 'الحرب الكبرى · اليوم');
        card.appendChild(head('اختر الصعوبة والسرعة', close));
        var n1 = document.createElement('div'); n1.className = 'eg-menu-note'; n1.style.cssText = 'margin:10px 0 0'; n1.textContent = 'الصعوبة';
        var l1 = document.createElement('div'); l1.className = 'eg-menu-list';
        l1.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:6px';
        DIFFS.forEach(function (d) {
            var b = row(d, pick.diff === d.id);
            b.addEventListener('click', function () { pick.diff = d.id; screenDifficulty(); });
            l1.appendChild(b);
        });
        var n2 = document.createElement('div'); n2.className = 'eg-menu-note'; n2.style.cssText = 'margin:10px 0 0'; n2.textContent = 'سرعة الوقت';
        var l2 = document.createElement('div'); l2.className = 'eg-menu-list';
        l2.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:6px';
        SPEEDS.forEach(function (d) {
            var b = row(d, pick.speed === d.id, 'speed');
            b.addEventListener('click', function () { pick.speed = d.id; screenDifficulty(); });
            l2.appendChild(b);
        });
        card.appendChild(n1); card.appendChild(l1); card.appendChild(n2); card.appendChild(l2);
        card.appendChild(buttons('ابدأ', screenCountry, close));
        s.appendChild(card);
    }

    function screenCountry() {
        var s = shell('eg-cityscreen');
        var map = document.createElement('div'); map.className = 'eg-citymap';
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 ' + idx.board.w + ' ' + idx.board.h);
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.setAttribute('class', 'eg-citymap-svg');
        map.appendChild(svg);
        var gFill = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        svg.appendChild(gFill);
        idx.countries.forEach(function (c) {
            var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            p.setAttribute('d', c.outline);
            p.setAttribute('fill', c.id === pick.country ? '#c9a227' : (c.color || '#7d8a5f'));
            p.setAttribute('fill-opacity', c.id === pick.country ? 0.95 : 0.35);
            p.setAttribute('stroke', c.id === pick.country ? '#ffe7aa' : (c.id === 'ATA' ? 'none' : '#0d1a22'));
            p.setAttribute('stroke-width', c.id === pick.country ? 2.4 : 0.7);
            p.setAttribute('vector-effect', 'non-scaling-stroke');
            p.setAttribute('data-pick', c.id);
            gFill.appendChild(p);
        });
        s.appendChild(map);

        var top = document.createElement('div'); top.className = 'eg-cityscreen-top';
        var field = document.createElement('label'); field.className = 'eg-countryfield';
        field.innerHTML = '<span class="eg-flag" role="img" style="width:28px;height:18px"><img class="eg-flagimg" src="' + flagUrl(pick.country) + '" alt="" draggable="false"></span>' +
            '<input placeholder="اكتب اسم الدولة" aria-label="ابحث"><span class="eg-countryfield-ico" aria-hidden="true">⌕</span>';
        top.appendChild(field);
        s.appendChild(top);

        var strip = document.createElement('div'); strip.className = 'eg-chipstrip';
        var all = idx.countries.slice().sort(function (a, b) { return (a.nameAr || '').localeCompare(b.nameAr || '', 'ar'); });
        var selBtn = null;
        all.forEach(function (c) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'eg-chipbtn' + (c.id === pick.country ? ' on' : '');
            b.setAttribute('aria-label', c.nameAr || c.id);
            b.setAttribute('data-iso', c.id);
            var url = flagUrl(c.id);
            b.innerHTML = '<span class="eg-flag" role="img" aria-label="' + (c.nameAr || c.id) + '" style="width:' + (c.id === pick.country ? 32 : 24) + 'px;height:' + (c.id === pick.country ? 21 : 16) + 'px">' +
                (url ? '<img class="eg-flagimg" src="' + url + '" alt="" draggable="false">' : emojiFlag(c.id)) + '</span>';
            b.addEventListener('click', function () { pick.country = c.id; screenCountry(); });
            if (c.id === pick.country) selBtn = b;
            strip.appendChild(b);
        });
        s.appendChild(strip);

        var go = document.createElement('div'); go.className = 'eg-citygo';
        var ok = document.createElement('button');
        ok.type = 'button'; ok.className = 'eg-btn'; ok.textContent = 'موافق';
        ok.addEventListener('click', startCampaign);
        go.appendChild(ok);
        s.appendChild(go);

        var back = document.createElement('button');
        back.type = 'button'; back.className = 'eg-menu-back';
        back.setAttribute('aria-label', 'رجوع');
        back.textContent = '‹';
        back.style.cssText = 'position:absolute;top:10px;left:10px;z-index:5';
        back.addEventListener('click', function () { screenDifficulty(); });
        s.appendChild(back);

        // اختيار من الخريطة
        svg.addEventListener('click', function (e) {
            var p = e.target && e.target.getAttribute ? e.target.getAttribute('data-pick') : null;
            if (p) { pick.country = p; screenCountry(); }
        });
        // البحث
        var input = field.querySelector('input');
        input.value = nameOf(pick.country);
        input.addEventListener('input', function () {
            var q = input.value.trim();
            if (!q) return;
            for (var i = 0; i < all.length; i++) {
                if ((all[i].nameAr || '').indexOf(q) === 0) {
                    var btn = strip.querySelector('[data-iso="' + all[i].id + '"]');
                    if (btn) btn.scrollIntoView({ block: 'nearest', inline: 'center' });
                    break;
                }
            }
        });
        input.addEventListener('change', function () {
            var q = input.value.trim();
            for (var i = 0; i < all.length; i++) {
                if ((all[i].nameAr || '') === q || all[i].id === q.toUpperCase()) { pick.country = all[i].id; screenCountry(); return; }
            }
        });
        if (selBtn) setTimeout(function () { try { selBtn.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }, 60);
    }

    function startCampaign() {
        var s = state();
        s.v = 1;
        s.stage = 'world';
        s.country = pick.country;
        s.difficulty = pick.diff;
        s.speed = pick.speed;
        if (!s.day) s.day = 1;
        writeState(s);
        close();
        if (window.__egwOpen) window.__egwOpen();
    }

    window.__egwFlow = {
        start: function () { loadIdx().then(function () { screenDifficulty(); }).catch(function () { screenDifficulty(); }); },
        pick: function () { return pick; }
    };
})();
