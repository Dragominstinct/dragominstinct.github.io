from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import math,json,subprocess
home=Path('/tmp/worldcover83'); names=set()
for f in Path('/tmp/game/src/game/countries').glob('*.json'):
 for c in json.loads(f.read_text())['cities']:
  for y in range(3*math.floor((c['lat']-.40)/3),3*math.floor((c['lat']+.40)/3)+1,3):
   for x in range(3*math.floor((c['lon']-.51)/3),3*math.floor((c['lon']+.51)/3)+1,3): names.add(f'{"NS"[y<0]}{abs(y):02}{"EW"[x<0]}{abs(x):03}')
def pull(t):
 n=f'ESA_WorldCover_10m_2021_v200_{t}_Map.tif'; o=home/n; url='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'+n
 if not o.exists():
  tmp=o.with_suffix('.tmp'); subprocess.run(['curl','-fsSL','--retry','2','--max-time','45',url,'-o',str(tmp)],check=True); tmp.replace(o)
 return t,o.stat().st_size
print('tiles',len(names),flush=True)
with ThreadPoolExecutor(10) as p:
 for t,n in p.map(pull,sorted(names)): print(t,n,flush=True)
