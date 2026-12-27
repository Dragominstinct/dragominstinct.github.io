#!/usr/bin/env bash
# Bump the build stamp and stamp the hub and every game page with it, then commit.
# Run this before every push: ./tools/publish.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json, re, os, glob, datetime
d = json.load(open('build.json', encoding='utf-8'))
d['build'] = int(d['build']) + 1
d['stamp'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
json.dump(d, open('build.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
n = d['build']
h = open('index.html', encoding='utf-8').read()
h = re.sub(r'href="\./games/([a-z0-9\-]+)/(\?v=\d+)?"', lambda m: 'href="./games/%s/?v=%d"' % (m.group(1), n), h)
open('index.html', 'w', encoding='utf-8').write(h)
# كل صفحة لعبة تحت games/ بتاخد الطابع — اكتشاف تلقائي، مفيش ليستة بالإيد
# عشان أي لعبة جديدة تتظبط لوحدها من غير ما حد يفتكر يضيفها هنا.
for f in sorted(glob.glob('games/*/index.html')):
    s = open(f, encoding='utf-8').read()
    if 'data-build=' not in s:
        continue
    s2 = re.sub(r'data-build="\d+"', 'data-build="%d"' % n, s)
    if s2 != s:
        open(f, 'w', encoding='utf-8').write(s2)
# الألعاب اللي بتستدعي games/shared/core.js: اللينك بياخد ?v= البيلد
# عشان تعديل في الملف المشترك يوصل للجهاز بدل نسخة قديمة في كاش المتصفح.
for f in sorted(glob.glob('games/*/index.html')):
    s3 = open(f, encoding='utf-8').read()
    if '../shared/core.js' not in s3:
        continue
    s4 = re.sub(r'src="(\.\./shared/core\.js)(\?v=\d+)?"', 'src="\\1?v=%d"' % n, s3)
    if s4 != s3:
        open(f, 'w', encoding='utf-8').write(s4)

# ---- ١) كل service worker: كاش جديد كل نشر (prefix-vN) ----
import glob as _glob
for f in sorted(_glob.glob('games/*/sw.js')):
    t = open(f, encoding='utf-8').read()
    m = re.search(r"const CACHE = '([a-z0-9\-]+?)-v\d+';", t)
    if not m:
        continue
    t2 = re.sub(r"const CACHE = '[a-z0-9\-]+?-v\d+';", "const CACHE = '%s-v%d';" % (m.group(1), n), t, count=1)
    if t2 != t:
        open(f, 'w', encoding='utf-8').write(t2)

# ---- ٢) رقم الإصدار ظاهر جوه كل صفحة (الهَب وكل لعبة) ----
# الهَب: سطر عادي تحت كل حاجة (مش فوق المحتوى).
HUB_BADGE = ('<div class="build-tag" id="buildTag" style="text-align:center;'
             'font:600 10px/1.8 system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;'
             'color:#8b97a8;padding:20px 0 10px;letter-spacing:.02em">النسخة __N__</div>')
# الألعاب: شريحة صغيرة تحت في النص، مش بتعطّل أي لمس.
GAME_BADGE = ('<div class="build-tag" id="buildTag" style="position:fixed;bottom:1px;left:50%;'
              'transform:translateX(-50%);font:600 9px/1.5 system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;'
              'color:#fff;background:rgba(0,0,0,.42);padding:1px 7px;border-radius:7px;opacity:.7;'
              'pointer-events:none;z-index:99999;letter-spacing:.02em;white-space:nowrap">النسخة __N__</div>')

def _put(f, tpl):
    t = open(f, encoding='utf-8').read()
    badge = tpl.replace('__N__', str(n))
    if 'id="buildTag"' in t:
        t2 = re.sub(r'<div class="build-tag" id="buildTag"[^>]*>[^<]*</div>', badge, t, count=1)
    elif '</body>' in t:
        t2 = t.replace('</body>', badge + '</body>', 1)
    else:
        return
    if t2 != t:
        open(f, 'w', encoding='utf-8').write(t2)

_put('index.html', HUB_BADGE)
for f in sorted(_glob.glob('games/*/index.html')):
    _put(f, GAME_BADGE)
print('build', n)
PY
git add -A build.json index.html games icons sw.js tools/publish.sh
git -c user.name="Instinct Agent" -c user.email="agent@instinct.com" commit -q -m "build stamp: hub links carry ?v= and every game page reloads itself when the published build is newer"
echo "publish.sh: committed build $(python3 -c "import json;print(json.load(open('build.json'))['build'])")"
