/* كتالوج الأسلحة v3 — طبقة عرض مستقلة فوق اللعبة.
 * بتقرا catalog/catalog-v31.json وبتعرض الدول والفئات والأنظمة والصور.
 * مفيش أي لمس لكود اللعبة أو الباندل.
 */
(function () {
    'use strict';
    var DATA = null, LOADING = false, FAILED = false;
    var state = { country: null, cat: null, q: '' };
    var root = null, body = null, head = null;

    var CAT_AR = {
        tank: 'دبابات', afv: 'مدرعات', artillery: 'مدفعية', sam: 'دفاع جوي',
        fighter: 'مقاتلات', helicopter: 'مروحيات', ucav: 'مسيّرات', aew: 'إنذار مبكر',
        ship: 'سفن', atgm: 'صواريخ مضادة', ballistic: 'صواريخ باليستية', submarine: 'غواصات'
    };

    // تنضيف قيم المواصفات: المصدر فيه &nbsp; ووحدات ملزوقة بلا مسافة
    var SPEC_FIXES = 0;
    function specClean(v) {
        if (v == null) return v;
        if (String(v).indexOf('\u2066') >= 0) return v;   // v3.1 بيبعت القيمة معزولة أصلًا
        var s = String(v), orig = s;
        s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
        s = s.replace(/^\s*\|[a-z_]+\s*=\s*/i, '');                       // بقايا قوالب ويكي
        s = s.replace(/^\s*present\s*[-\u2013\u2014]\s*(\d{4})\s*$/i, '$1 \u2013 \u0627\u0644\u0622\u0646'); // present-1979
        s = s.replace(/^(\d{4})\s*[-\u2013\u2014]\s*present\s*$/i, '$1 \u2013 \u0627\u0644\u0622\u0646'); // 1979-present
        s = s.replace(/\bat\s+([\d,]+)\s*rpm\b/gi, '\u0639\u0646\u062f $1 \u0644\u0641\u0629/\u062f\u0642\u064a\u0642\u0629'); // at 2,600 rpm
        s = s.replace(/([\d,]+)\s*rpm\b/gi, '$1 \u0644\u0641\u0629/\u062f\u0642\u064a\u0642\u0629');
        s = s.replace(/\s(?=\d[A-Z][A-Za-z0-9]*[:\/])/g, ' \u00b7 ');            // 2A5: 59.5 t
        s = s.replace(/\b(\d{1,3})(\d{3})\b/g, function (m, a, b) {            // 1100 → 1,100 (مش سنة)
            if (/^(19|20)\d{2}$/.test(m)) return m;
            return a + ',' + b;
        });
        s = s.replace(/([a-z\)])([A-Z][A-Za-z]*\s*:)/g, '$1 \u00b7 $2');     // rpmF2: / kmMk3:
        s = s.replace(/([a-z\)])([A-Z][a-z])/g, '$1 \u00b7 $2');               // requirementsAF-40
        s = s.replace(/([0-9])([a-z]{3,})/g, '$1 $2');                          // 1,500shp
        s = s.replace(/([0-9])(rounds|round|people|troops)\b/g, '$1 $2');
        s = s.replace(/([0-9])(mm|cm|km|kg|kW|MW|hp|litre|tons)\b/g, '$1 $2');  // 25mm → 25 mm
        s = s.replace(/\s{2,}/g, ' ').trim();
        if (s !== orig) SPEC_FIXES++;
        return s;
    }
    function cleanCatalog(d) {
        if (!d || !d.countries) return d;
        // مصر الأول في القائمة
        d.countries.sort(function (a, b) {
            if (a.iso === 'EGY') return -1;
            if (b.iso === 'EGY') return 1;
            return 0;
        });
        d.countries.forEach(function (c) {
            (c.categories || []).forEach(function (cat) {
                (cat.systems || []).forEach(function (sys) {
                    var f = sys.specs && sys.specs.fields;
                    if (!f) return;
                    Object.keys(f).forEach(function (k) { f[k] = specClean(f[k]); });
                });
            });
        });
        window.__egSpecFixes = SPEC_FIXES;
        return d;
    }

    // كل الأرقام لاتينية 0-9 في الواجهة
    function lat(s) {
        if (s == null) return '';
        return String(s).replace(/[\u0660-\u0669]/g, function (d) {
            return String(d.charCodeAt(0) - 0x0660);
        }).replace(/[\u06F0-\u06F9]/g, function (d) {
            return String(d.charCodeAt(0) - 0x06F0);
        });
    }
    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt != null) e.textContent = txt;
        return e;
    }
    function imgPath(file) {
        if (!file) return null;
        return './catalog/img/' + String(file).replace(/\.png$/i, '') + '.webp';
    }
    function confLabel(c) {
        if (!c) return '';
        if (c === 'estimate') return 'تقدير';
        if (c === 'unavailable') return 'غير متاح';
        if (c === 'published') return 'منشور';
        if (c === 'confirmed') return 'مؤكد';
        if (c === 'approx') return 'تقريبي';
        return lat(c);
    }
    function qtyText(q) {
        if (!q) return 'غير متاح';
        if (q.confidence === 'unavailable' || q.value == null || q.value === '') return 'غير متاح';
        var v = lat(q.value).replace(/\b(\d{1,3})(\d{3})\b/g, function (m, a, b) {
            return /^(19|20)\d{2}$/.test(m) ? m : a + ',' + b;
        });
        var u = q.unit ? ' ' + lat(q.unit) : '';
        var c = (q.confidence_ar && String(q.confidence_ar).trim()) || confLabel(q.confidence);
        return v + u + (c ? ' — ' + c : '');
    }

    function load(cb) {
        if (DATA) { cb(true); return; }
        if (LOADING) { setTimeout(function () { load(cb); }, 120); return; }
        LOADING = true;
        fetch('./catalog/catalog-v31.json').then(function (r) {
            if (!r.ok) throw new Error('http ' + r.status);
            return r.json();
        }).then(function (d) {
            DATA = cleanCatalog(d); LOADING = false; FAILED = false; cb(true);
        }).catch(function (e) {
            LOADING = false; FAILED = true;
            console.warn('[catalog] load failed', e);
            cb(false);
        });
    }

    function ensureRoot() {
        if (root) return;
        root = el('div', 'egc-overlay');
        root.setAttribute('dir', 'rtl');
        root.innerHTML =
            '<div class="egc-panel">' +
            '<div class="egc-head"><button class="egc-close" aria-label="إغلاق">✕</button>' +
            '<div class="egc-title">كتالوج الأسلحة</div>' +
            '<div class="egc-sub" id="egc-counts">بيانات موثّقة</div></div>' +
            '<div class="egc-body"></div>' +
            '</div>';
        document.body.appendChild(root);
        body = root.querySelector('.egc-body');
        root.querySelector('.egc-close').addEventListener('click', function () { close(); });
        root.addEventListener('click', function (e) { if (e.target === root) close(); });
    }

    function style() {
        if (document.getElementById('egc-style')) return;
        var s = document.createElement('style');
        s.id = 'egc-style';
        s.textContent = [
            '.egc-overlay{position:fixed;inset:0;z-index:9999;background:rgba(8,10,7,.86);display:none;',
            'backdrop-filter:blur(2px);font-family:"Noto Kufi Arabic",system-ui,sans-serif;color:#e8dcc0}',
            '.egc-overlay.on{display:block}',
            '.egc-panel{position:absolute;inset:0;display:flex;flex-direction:column;background:#12160f}',
            '.egc-head{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:10px 12px;',
            'background:linear-gradient(180deg,#1c2318,#141a12);border-bottom:1px solid #2b3326}',
            '.egc-title{font-size:15px;font-weight:700;color:#e8dcc0}',
            '.egc-sub{font-size:10.5px;color:#9aa48c}',
            '.egc-close{margin-inline-start:auto;background:#2a3324;color:#e8dcc0;border:0;border-radius:8px;',
            'width:30px;height:30px;font-size:15px}',
            '.egc-body{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 10px 26px}',
            '.egc-search{width:100%;box-sizing:border-box;margin:0 0 10px;padding:9px 11px;border-radius:10px;',
            'border:1px solid #2b3326;background:#1a2117;color:#e8dcc0;font-size:13px;font-family:inherit}',
            '.egc-cgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}',
            '.egc-ccard{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:11px;',
            'background:#1a2117;border:1px solid #2b3326;cursor:pointer}',
            '.egc-ccard:active{background:#222c1d}',
            '.egc-cflag{width:26px;height:18px;object-fit:cover;border-radius:3px;flex:0 0 auto;background:#2b3326}',
            '.egc-cname{font-size:12.5px;line-height:1.2}',
            '.egc-ccount{font-size:10px;color:#9aa48c}',
            '.egc-back{display:inline-flex;align-items:center;gap:6px;background:#2a3324;color:#e8dcc0;',
            'border:0;border-radius:9px;padding:7px 11px;font-size:12px;margin:0 0 9px;font-family:inherit}',
            '.egc-cats{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}',
            '.egc-chip{padding:6px 10px;border-radius:999px;background:#1a2117;border:1px solid #2b3326;',
            'font-size:11.5px;color:#cdc3a6}',
            '.egc-chip.on{background:#3a4a2c;border-color:#5d7442;color:#f0e7cd}',
            '.egc-list{display:flex;flex-direction:column;gap:8px}',
            '.egc-row{display:flex;gap:9px;padding:8px;border-radius:12px;background:#1a2117;border:1px solid #2b3326;cursor:pointer}',
            '.egc-thumb{width:64px;height:64px;flex:0 0 auto;border-radius:9px;background:#0f140d;object-fit:contain}',
            '.egc-thumb.na{display:flex;align-items:center;justify-content:center;color:#5c6650;font-size:10px;text-align:center}',
            '.egc-rmain{flex:1 1 auto;min-width:0}',
            '.egc-rname{font-size:13px;font-weight:700;line-height:1.25}',
            '.egc-ren{font-size:10px;color:#8d9880;direction:ltr;text-align:right}',
            '.egc-rqty{font-size:11px;color:#c9b57a;margin-top:2px}',
            '.egc-rrole{font-size:11px;color:#b9c0ad;margin-top:3px;line-height:1.35;display:-webkit-box;',
            '-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
            '.egc-sheet{position:absolute;inset:0;background:#12160f;display:flex;flex-direction:column;z-index:2}',
            '.egc-shead{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid #2b3326}',
            '.egc-sbody{flex:1 1 auto;overflow-y:auto;padding:12px 12px 30px}',
            '.egc-hero{width:100%;height:180px;object-fit:contain;background:#0f140d;border-radius:12px;margin-bottom:10px}',
            '.egc-h1{font-size:17px;font-weight:800}',
            '.egc-h2{font-size:11.5px;color:#8d9880;direction:ltr;text-align:right}',
            '.egc-kv{display:flex;gap:8px;font-size:12px;padding:5px 0;border-bottom:1px dashed #232b1e}',
            '.egc-k{color:#8d9880;flex:0 0 82px}',
            '.egc-v{flex:1 1 auto;color:#e8dcc0;line-height:1.4;overflow-wrap:anywhere}',
            '.egc-v.ltr{direction:ltr;unicode-bidi:isolate;text-align:left}',
            '.egc-sec{margin-top:12px;font-size:12.5px;font-weight:700;color:#c9b57a}',
            '.egc-p{font-size:12px;line-height:1.6;color:#d7d0ba;margin-top:4px}',
            '.egc-ul{margin:5px 0 0;padding-inline-start:16px;font-size:12px;line-height:1.55;color:#d7d0ba}',
            '.egc-credit{font-size:9.5px;color:#6f7a66;margin-top:10px;line-height:1.5;direction:ltr;text-align:left;',
            'word-break:break-word;overflow-wrap:anywhere}',
            '.egc-btn{position:fixed;z-index:9000;inset-inline-start:10px;bottom:96px;width:44px;height:44px;',
            'border-radius:12px;background:#1c2318;border:1px solid #3d4a33;color:#e8dcc0;font-size:19px;',
            'display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,.45)}',
            '.egc-btn:active{background:#28321f}',
            '.egc-err{padding:20px;font-size:13px;color:#e0a37a;text-align:center}'
        ].join('');
        document.head.appendChild(s);
    }

    var ISO2 = { ARE: 'ae', DJI: 'dj', ERI: 'er', ETH: 'et', IRN: 'ir', IRQ: 'iq', ISR: 'il',
        JOR: 'jo', KWT: 'kw', LBN: 'lb', LBY: 'ly', OMN: 'om', PSE: 'ps', QAT: 'qa',
        SAU: 'sa', SDN: 'sd', SOM: 'so', SYR: 'sy', TUR: 'tr', YEM: 'ye', EGY: 'eg' };
    function flagFor(iso) {
        var k = ISO2[String(iso).toUpperCase()];
        return k ? './wflags/' + k + '.png' : '';
    }

    function headerCounts(d) {
        var el2 = root && root.querySelector('#egc-counts');
        if (!el2 || !d || !d.countries) return;
        var nc = d.countries.length, ns = 0;
        d.countries.forEach(function (c) {
            (c.categories || []).forEach(function (cat) { ns += (cat.systems || []).length; });
        });
        el2.textContent = String(nc) + ' دولة · ' + String(ns) + ' نظام · بيانات موثّقة';
    }

    function renderCountries() {
        state.country = null; state.cat = null;
        body.innerHTML = '';
        var q = el('input', 'egc-search');
        q.placeholder = 'ابحث عن دولة أو نظام…';
        q.value = state.q;
        q.addEventListener('input', function () { state.q = q.value; });
        q.addEventListener('change', function () { renderSearch(); });
        q.addEventListener('keydown', function (e) { if (e.key === 'Enter') renderSearch(); });
        body.appendChild(q);

        var grid = el('div', 'egc-cgrid');
        DATA.countries.forEach(function (c) {
            var n = 0;
            (c.categories || []).forEach(function (cat) { n += (cat.systems || []).length; });
            var card = el('div', 'egc-ccard');
            var fl = el('img', 'egc-cflag');
            fl.src = flagFor(c.iso);
            fl.onerror = function () { fl.style.visibility = 'hidden'; };
            var box = el('div');
            box.appendChild(el('div', 'egc-cname', c.name_ar || c.name_en || c.iso));
            box.appendChild(el('div', 'egc-ccount', lat(n) + ' نظام'));
            card.appendChild(fl); card.appendChild(box);
            card.addEventListener('click', function () { openCountry(c); });
            grid.appendChild(card);
        });
        body.appendChild(grid);
    }

    function renderSearch() {
        var q = (state.q || '').trim();
        if (q.length < 2) { renderCountries(); return; }
        var hits = [];
        DATA.countries.forEach(function (c) {
            (c.categories || []).forEach(function (cat) {
                (cat.systems || []).forEach(function (s) {
                    var hay = [s.name_ar, s.name_en, s.variant_ar, s.variant_en, c.name_ar, c.name_en].join(' ').toLowerCase();
                    if (hay.indexOf(q.toLowerCase()) >= 0) hits.push({ c: c, s: s });
                });
            });
        });
        body.innerHTML = '';
        var back = el('button', 'egc-back', '‹ رجوع للدول');
        back.addEventListener('click', renderCountries);
        body.appendChild(back);
        body.appendChild(el('div', 'egc-sub', lat(hits.length) + ' نتيجة'));
        var list = el('div', 'egc-list');
        hits.slice(0, 80).forEach(function (h) {
            list.appendChild(rowFor(h.c, h.s, true));
        });
        body.appendChild(list);
    }

    function rowFor(country, s, withCountry) {
        var row = el('div', 'egc-row');
        var p = imgPath(s.image && s.image.file);
        if (p) {
            var im = el('img', 'egc-thumb');
            im.loading = 'lazy'; im.src = p; im.alt = s.name_ar || '';
            im.onerror = function () { im.replaceWith(naThumb()); };
            row.appendChild(im);
        } else {
            row.appendChild(naThumb());
        }
        var main = el('div', 'egc-rmain');
        var nm = el('div', 'egc-rname', s.name_ar || s.name_en || '');
        if (withCountry) nm.textContent = (s.name_ar || s.name_en) + ' · ' + (country.name_ar || country.iso);
        main.appendChild(nm);
        if (s.name_en) main.appendChild(el('div', 'egc-ren', s.name_en));
        main.appendChild(el('div', 'egc-rqty', qtyText(s.qty)));
        if (s.role_ar) main.appendChild(el('div', 'egc-rrole', lat(s.role_ar)));
        row.appendChild(main);
        row.addEventListener('click', function () { openSystem(country, s); });
        return row;
    }

    function naThumb() {
        var d = el('div', 'egc-thumb na', 'لا توجد صورة');
        return d;
    }

    function openCountry(c) {
        state.country = c; state.cat = null;
        body.innerHTML = '';
        var back = el('button', 'egc-back', '‹ كل الدول');
        back.addEventListener('click', renderCountries);
        body.appendChild(back);
        var t = el('div', 'egc-h1', c.name_ar || c.iso);
        body.appendChild(t);
        if (c.coverage_ar) body.appendChild(el('div', 'egc-sub', lat(c.coverage_ar)));

        var cats = el('div', 'egc-cats');
        var all = el('div', 'egc-chip on', 'الكل');
        all.addEventListener('click', function () { state.cat = null; paintCats(); paintList(); });
        cats.appendChild(all);
        (c.categories || []).forEach(function (cat) {
            var key = cat.key || cat.category || cat.name_en;
            var chip = el('div', 'egc-chip', cat.ar || CAT_AR[key] || cat.en || key);
            chip.dataset.cat = key;
            chip.addEventListener('click', function () {
                state.cat = (state.cat === key) ? null : key;
                paintCats(); paintList();
            });
            cats.appendChild(chip);
        });
        body.appendChild(cats);
        var list = el('div', 'egc-list');
        list.id = 'egc-list';
        body.appendChild(list);

        function paintCats() {
            [].forEach.call(cats.children, function (ch) {
                var k = ch.dataset.cat || null;
                ch.classList.toggle('on', (k || null) === (state.cat || null));
            });
        }
        function paintList() {
            list.innerHTML = '';
            (c.categories || []).forEach(function (cat) {
                var key = cat.key || cat.category || cat.name_en;
                if (state.cat && key !== state.cat) return;
                (cat.systems || []).forEach(function (s) { list.appendChild(rowFor(c, s, false)); });
            });
        }
        paintList();
    }

    function openSystem(country, s) {
        var sheet = el('div', 'egc-sheet');
        var head = el('div', 'egc-shead');
        var back = el('button', 'egc-back', '‹ رجوع');
        back.addEventListener('click', function () { sheet.remove(); });
        head.appendChild(back);
        sheet.appendChild(head);

        var sb = el('div', 'egc-sbody');
        var p = imgPath(s.image && s.image.file);
        if (p) {
            var hero = el('img', 'egc-hero');
            hero.src = p; hero.alt = s.name_ar || '';
            hero.onerror = function () { hero.remove(); };
            sb.appendChild(hero);
        }
        sb.appendChild(el('div', 'egc-h1', s.name_ar || s.name_en || ''));
        if (s.variant_ar) sb.appendChild(el('div', 'egc-sub', 'الطراز: ' + lat(s.variant_ar)));
        if (s.name_en) sb.appendChild(el('div', 'egc-h2', s.name_en + (s.variant_en ? ' · ' + s.variant_en : '')));

        kv(sb, 'الدولة', country.name_ar || country.iso);
        kv(sb, 'الفئة', CAT_AR[s.category] || s.category || '');
        kv(sb, 'العدد', qtyText(s.qty));
        if (s.qty && s.qty.note_ar) kv(sb, 'ملاحظة', lat(s.qty.note_ar));
        if (s.origin_ar) kv(sb, 'المنشأ', lat(s.origin_ar));
        if (s.role_ar) kv(sb, 'الدور', lat(s.role_ar));

        if (s.depth) {
            if (s.depth.strengths_ar && s.depth.strengths_ar.length) {
                sb.appendChild(el('div', 'egc-sec', 'نقاط القوة'));
                sb.appendChild(ul(s.depth.strengths_ar));
            }
            if (s.depth.weaknesses_ar && s.depth.weaknesses_ar.length) {
                sb.appendChild(el('div', 'egc-sec', 'نقاط الضعف'));
                sb.appendChild(ul(s.depth.weaknesses_ar));
            }
            if (s.depth.best_use_ar) {
                sb.appendChild(el('div', 'egc-sec', 'أفضل استخدام'));
                sb.appendChild(el('div', 'egc-p', lat(s.depth.best_use_ar)));
            }
            if (s.depth.how_to_defeat_ar) {
                sb.appendChild(el('div', 'egc-sec', 'إزاي تتعامل معاه'));
                sb.appendChild(el('div', 'egc-p', lat(s.depth.how_to_defeat_ar)));
            }
            if (s.depth.threat_ar) {
                sb.appendChild(el('div', 'egc-sec', 'التهديد'));
                sb.appendChild(el('div', 'egc-p', lat(s.depth.threat_ar)));
            }
        }
        if (s.desc_ar) {
            sb.appendChild(el('div', 'egc-sec', 'الوصف'));
            sb.appendChild(el('div', 'egc-p', lat(s.desc_ar)));
        }
        if (s.specs && s.specs.fields) {
            sb.appendChild(el('div', 'egc-sec', 'المواصفات'));
            var fa = s.specs.fields_ar || {};
            var gl = (DATA && DATA.spec_field_labels_ar) || {};
            Object.keys(s.specs.fields).forEach(function (k) {
                var label = fa[k] || gl[k] || specLabel(k);
                kv(sb, label, lat(s.specs.fields[k]), true);
            });
        } else if (s.specs && s.specs.status) {
            kv(sb, 'المواصفات', lat(s.specs.status) === 'unavailable' ? 'غير متاح' : lat(s.specs.status));
        }
        if (s.image && (s.image.artist || s.image.license)) {
            var cr = el('div', 'egc-credit',
                'Image: ' + (s.image.artist || 'unknown') + ' · ' + (s.image.license || '') +
                (s.image.source_page ? ' · ' + s.image.source_page : '') +
                (s.image.via_ar ? ' · ' + s.image.via_ar : ''));
            sb.appendChild(cr);
        }
        sheet.appendChild(sb);
        root.appendChild(sheet);
    }

    var SPEC_AR = {
        length: 'الطول', width: 'العرض', height: 'الارتفاع', weight: 'الوزن', speed: 'السرعة',
        range: 'المدى', crew: 'الطاقم', engine: 'المحرك', power: 'القوة',
        main_armament: 'التسليح الرئيسي', secondary: 'التسليح الثانوي', armament: 'التسليح',
        number: 'إجمالي الإنتاج', service: 'دخل الخدمة', unit_cost: 'سعر الوحدة', calibre: 'العيار',
        caliber: 'العيار', ceiling: 'سقف الطيران', rounds: 'الذخيرة', missiles: 'الصواريخ',
        warhead: 'الرأس الحربي', rate_of_fire: 'معدل النيران', penetration: 'الاختراق',
        guidance: 'التوجيه', sensors: 'الحساسات', radar: 'الرادار', main_gun: 'المدفع الرئيسي'
    };
    // أي مفتاح مش معروف مايظهرش إنجليزي في الواجهة
    function specLabel(k) { return SPEC_AR[k] || 'بيان'; }

    function kv(parent, k, v, ltr) {
        if (v == null || v === '') return;
        var row = el('div', 'egc-kv');
        row.appendChild(el('div', 'egc-k', k));
        var d = el('div', 'egc-v' + (ltr ? ' ltr' : ''), v);
        row.appendChild(d);
        parent.appendChild(row);
    }
    function ul(arr) {
        var u = el('ul', 'egc-ul');
        arr.forEach(function (x) { u.appendChild(el('li', null, lat(x))); });
        return u;
    }

    function open() {
        style(); ensureRoot();
        root.classList.add('on');
        load(function (ok) {
            body.innerHTML = '';
            headerCounts(DATA);
            if (!ok) {
                body.appendChild(el('div', 'egc-err', 'الكتالوج مش متحمّل. اتأكد من الملف catalog/catalog-v31.json.'));
                return;
            }
            renderCountries();
        });
    }
    function close() { if (root) root.classList.remove('on'); }

    function button() {
        if (document.querySelector('.egc-btn')) return;
        style();
        var b = el('button', 'egc-btn', '📖');
        b.setAttribute('aria-label', 'كتالوج الأسلحة');
        b.addEventListener('click', open);
        document.body.appendChild(b);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', button);
    } else {
        button();
    }
    window.__egCatalog = { open: open, close: close };
})();
