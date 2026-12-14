#!/usr/bin/env bash
# Bump the build stamp and stamp the hub and every game page with it, then commit.
# Run this before every push: ./tools/publish.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json, re, os, datetime
d = json.load(open('build.json', encoding='utf-8'))
d['build'] = int(d['build']) + 1
d['stamp'] = datetime.datetime.now().astimezone().isoformat(timespec='seconds')
json.dump(d, open('build.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
n = d['build']
h = open('index.html', encoding='utf-8').read()
h = re.sub(r'href="\./games/([a-z0-9\-]+)/(\?v=\d+)?"', lambda m: 'href="./games/%s/?v=%d"' % (m.group(1), n), h)
open('index.html', 'w', encoding='utf-8').write(h)
for f in ['games/egypt/index.html', 'games/snake/index.html', 'games/global-command/index.html',
          'games/metropolis/index.html', 'games/metropolis-preview/index.html',
          'games/metro-buildit-iso/index.html', 'games/metro-skyline-preview/index.html']:
    if not os.path.exists(f):
        continue
    s = open(f, encoding='utf-8').read()
    s = re.sub(r'data-build="\d+"', 'data-build="%d"' % n, s)
    open(f, 'w', encoding='utf-8').write(s)
print('build', n)
PY
git add -A build.json index.html games/egypt/index.html games/snake/index.html games/global-command/index.html games/metropolis/index.html games/metropolis-preview/index.html games/metro-buildit-iso/index.html games/metro-skyline-preview/index.html
git -c user.name="Instinct Agent" -c user.email="agent@instinct.com" commit -q -m "build stamp: hub links carry ?v= and every game page reloads itself when the published build is newer"
echo "publish.sh: committed build $(python3 -c "import json;print(json.load(open('build.json'))['build'])")"
