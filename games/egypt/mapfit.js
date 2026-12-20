/* خريطة العالم بعد التوحيد: الشاشة كانت بتفتح والماب مزحومة برّه الشاشة.
 *
 * لما بتوحّد بلدك وبتدوس «افتح خريطة العالم»، الخريطة بتتنقل لوضع العالم لكن
 * التكبير والتحريك بيفضلوا من منظر البلد (مقرب على مصر مثلًا)، فاللوحة كلها
 * بتطلع برّه الشاشة: التضاريس وألوان الدول والحدود كلها مرسومة لكن مش ظاهرة،
 * ويفضل ظاهر بس خط الشبكة. زرار «إظهار الخريطة كلها» بيرجّع المنظر صح.
 * الملف ده بيدوس الزرار ده مرة واحدة لما وضع العالم يتفتح.
 */
(function () {
    var WORLD = /خريطة العالم|Grand War|world map/i;

    function svg() {
        return document.querySelector('svg.eg-svg');
    }

    function boardOffScreen() {
        var s = svg();
        if (!s) return false;
        var g = null;
        for (var i = 0; i < s.children.length; i++) {
            if (s.children[i].tagName === 'g') { g = s.children[i]; break; }
        }
        if (!g || !g.getScreenCTM) return false;
        var r = s.getBoundingClientRect();
        if (!r.width) return false;
        var m = g.getScreenCTM();
        var corners = [[0, 0], [2880, 0], [0, 2380], [2880, 2380], [1440, 1190]];
        var inside = 0;
        for (var c = 0; c < corners.length; c++) {
            var pt = s.createSVGPoint();
            pt.x = corners[c][0];
            pt.y = corners[c][1];
            var sp = pt.matrixTransform(m);
            if (sp.x > r.left && sp.x < r.right && sp.y > r.top && sp.y < r.bottom) inside++;
        }
        return inside === 0;
    }

    function fit() {
        var b = null;
        var all = document.querySelectorAll('.eg-zoom button');
        for (var i = 0; i < all.length; i++) {
            if (/whole map|كلها/i.test(all[i].getAttribute('aria-label') || '')) { b = all[i]; break; }
        }
        if (b) { try { b.click(); } catch (e) {} }
        return !!b;
    }

    var tries = 0;
    function fitSoon() {
        tries = 0;
        var tick = function () {
            tries++;
            if (!boardOffScreen() || tries > 6) return;
            fit();
            if (tries < 6) setTimeout(tick, 500);
        };
        setTimeout(tick, 700);
    }

    document.addEventListener(
        'click',
        function (e) {
            var t = e.target;
            var el = t && t.closest ? t.closest('button') : null;
            if (el && WORLD.test(el.textContent || '')) fitSoon();
        },
        true
    );

    // لو الصفحة فتحت وهي في وضع العالم ومفيش حاجة ظاهرة
    setTimeout(function () {
        if (boardOffScreen()) fit();
    }, 2500);
})();
