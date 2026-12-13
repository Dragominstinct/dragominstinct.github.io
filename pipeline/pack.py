from geography import *
from topology import geom_path, paths
from shapely.geometry import Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree
import re, sys
CITY_PATCH_WIDTH=126.0  # one patch size for every city, measured off Cairo in the game
P=HERE/'build'; DEST=Path('/tmp/game-cell-nodes-preview/src/game/countries'); art=Path('/tmp/game-cell-nodes-preview/public/maps'); art.mkdir(exist_ok=True)
import shutil
from PIL import Image
names=dict(zip(ROSTER,'Egypt|Sudan|Kuwait|Qatar|Eritrea|Djibouti|Saudi Arabia|Turkey|Iran|Iraq|Syria|Yemen|Libya|Jordan|Israel|Palestine|United Arab Emirates|Oman|Lebanon|Ethiopia|Somalia'.split('|')))
keys=dict(zip(ROSTER,'egypt sudan kuwait qatar eritrea djibouti saudi turkey iran iraq syria yemen libya jordan israel palestine uae oman lebanon ethiopia somalia'.split()))
wp=dict(kx=2880/57,ky=2380/47,ox=-8*2880/57,oy=44*2380/47)
def parse(s):
    return unary_union([Polygon([(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+) (-?[\d.]+)',p)]).buffer(0) for p in s.split('Z') if p.strip()])
def convert_q(x,y,p):return wp['ox']+(float(x)-p['ox'])*wp['kx']/p['kx'], wp['oy']-(p['oy']-float(y))*wp['ky']/p['ky']
def convert_path(s,p):return re.sub(r'(-?[\d.]+) (-?[\d.]+)',lambda m:'%.2f %.2f'%convert_q(*m.groups(),p),s)
measure=json.loads((HERE/'urban-measurements.json').read_text())
for iso in ROSTER:
 c=json.loads((P/f'{iso}.json').read_text());c['nameEn']=names[iso];c['key']=keys[iso];c['atlas']=f'./maps/{iso}.webp'; c['nameAr']='إريتريا' if iso=='ERI' else c['nameAr']; proj=c['proj']
 _,_,_,_=proj['kx'],proj['ky'],proj['ox'],proj['oy']
 for city in c['cities']:city.update(wx=convert_q(city['x'],city['y'],proj)[0],wy=convert_q(city['x'],city['y'],proj)[1])
 ds=c['districts']; gs=[geom_path(d['d']) for d in ds]; tr=STRtree(gs); edges=[set() for _ in ds]
 for i,g in enumerate(gs):
  for j in tr.query(g.buffer(.22)):
   if i>=j: continue
   if g.boundary.intersection(gs[j].buffer(.19)).length<2.75:continue
   edges[i].add(int(j));edges[j].add(i)
 # Islands join the nearest region for gameplay; where there is real shared land, use the edge above.
 unseen=set(range(len(gs))); components=[]
 while unseen:
  stack=[unseen.pop()];done=set(stack)
  while stack:
   for j in edges[stack.pop()] & unseen:
    unseen.remove(j);done.add(j);stack.append(j)
  components.append(done)
 core=components[0]
 for comp in components[1:]:
  u,v=min(((i,j) for i in comp for j in core),key=lambda ij:gs[ij[0]].distance(gs[ij[1]]));edges[u].add(v);edges[v].add(u);core|=comp
 citymap={};cities=c['cities']
 for n,k in enumerate(cities,1):
  point=Point(k['x'],k['y']);i=min((i for i in range(len(ds)) if ds[i]['region']==n and i not in citymap),key=lambda i:(ds[i]['id']!=f'{iso}-city{n}',gs[i].distance(point),point.distance(Point(ds[i]['x'],ds[i]['y']))));citymap[i]=n;k['seat']=ds[i]['id']; k['level']=n; k['footprint']=ds[i].get('visualD',ds[i]['d']); k['urbanKm2']=measure[k['id']]['urban_km2']
  # One patch size for every city in every country: the standard hexagon, width 126 map units.
  import math as _m
  _cx,_cy=k['x'],k['y']; _r=CITY_PATCH_WIDTH/2
  _pts=[(_cx+_r*_m.cos(j*_m.pi/3),_cy+_r*_m.sin(j*_m.pi/3)) for j in range(6)]
  k['footprint']='M'+' L'.join('%.1f %.1f'%p for p in _pts+[_pts[0]])+' Z'
 # Paint ownership using the final gameplay graph (including island links).
 # Plain nearest-seat left Yemen 41/40/11/10/4 and Eritrea 70/10: two seats took the
 # country and the rest kept a sliver. Territory now grows at a rate set by each
 # patch's own size, then a fair-share pass gives every seat a believable slice and
 # stops any one city holding more than a third.
 from heapq import heappop,heappush
 carea={}
 for i,ci in citymap.items():
  fp=cities[ci-1].get('footprint') or ds[i]['d']; carea[ci]=max(1e-9,geom_path(fp).area)
 mean=sum(carea.values())/len(carea)
 wts={ci:min(2.2,max(.55,(a/mean)**.5)) for ci,a in carea.items()}
 if iso=='SAU': wts={ci:1.0 for ci in carea}  # his checked split comes from even growth
 queue=[]; best={}
 for i,ci in citymap.items():best[i]=(0.0,ci);heappush(queue,(0.0,ci,i))
 while queue:
  dist,ci,i=heappop(queue)
  if best.get(i)!=(dist,ci):continue
  for j in edges[i]:
   if j in citymap:continue
   l=max(.001,((ds[i]['x']-ds[j]['x'])**2+(ds[i]['y']-ds[j]['y'])**2)**.5)
   cand=(dist+l/wts[ci],ci)
   if j not in best or cand<best[j]:best[j]=cand;heappush(queue,(*cand,j))
 assert len(best)==len(ds)
 own={i:v[1] for i,v in best.items()}
 if iso not in ('EGY','SAU'):
  seatpt={ci:Point(cities[ci-1]['x'],cities[ci-1]['y']) for ci in range(1,len(cities)+1)}
  pts={i:Point(d['x'],d['y']) for i,d in enumerate(ds)}
  def counts(): return {ci:sum(1 for v in own.values() if v==ci) for ci in range(1,len(cities)+1)}
  def move(donor,recv):
   pick=None
   for i in range(len(ds)):
    if i in citymap or own[i]!=donor: continue
    touch=any(own[j]==recv for j in edges[i] if j not in citymap)
    key=(0 if touch else 1,pts[i].distance(seatpt[recv]))
    if pick is None or key<pick[0]: pick=(key,i)
   if pick is None: return False
   own[pick[1]]=recv; return True
  # His approved rule: each city holds a share of the country's districts set by the
  # size of its own patch, the biggest patch holding the most, the capital with no
  # automatic lead. Quotas are exact, so the shipped counts are the rule's counts.
  total=len(ds); rem=total-len(cities)
  tot=sum(carea.values())
  share=[rem*carea[ci]/tot for ci in range(1,len(cities)+1)]
  add=[int(x) for x in share]; left=rem-sum(add)
  for i in sorted(range(len(cities)),key=lambda i:-(share[i]-add[i]))[:max(0,left)]: add[i]+=1
  quota={ci:1+add[ci-1] for ci in range(1,len(cities)+1)}
  for _ in range(20*len(ds)):
   cnt=counts()
   over=[ci for ci in cnt if cnt[ci]>quota[ci]]
   under=[ci for ci in cnt if cnt[ci]<quota[ci]]
   if not over or not under: break
   donor=max(over,key=lambda ci:cnt[ci]-quota[ci])
   recv=max(under,key=lambda ci:quota[ci]-cnt[ci])
   if not move(donor,recv): break
 for i,d in enumerate(ds):
  if iso!='EGY':d['region']=own[i]
 # The number printed after a city name is its level: the reference's 1-5 city tier
 # (Cairo 5 ... Halayeb 1), never the city's position in the country's list, which is
 # what it was and what made a 32-district city read as (1). Egypt keeps the reference
 # values; every other country takes a tier from its share of the ground.
 if iso=='EGY':
  ref={'القاهرة':5,'الإسكندرية':4,'أسوان':3,'العريش':2,'حلايب وشلاتين':1,'الأقصر':3}
  for k in cities: k['level']=ref.get(k['nameAr'],3)
  for k in c['cities']: k['level']=ref.get(k['nameAr'],3)
 else:
  cnt={ci:sum(1 for d in ds if d['region']==ci) for ci in range(1,len(cities)+1)}; mx=max(cnt.values()) or 1
  for ci,k in enumerate(cities,1):
   k['level']=5 if ci==1 else max(1,min(4,round(4*(cnt[ci]/mx)**.5)))
  for k in c['cities']: k['level']=next(x['level'] for x in cities if x['id']==k['id'])
 (P/f'{iso}.json').write_text(json.dumps(c,ensure_ascii=False,separators=(',',':')))
 print(iso,'levels',[(k['nameAr'],k['level']) for k in cities],'own',[(ci,cnt[ci] if iso!='EGY' else sum(1 for d in ds if d['region']==ci)) for ci in range(1,len(cities)+1)],flush=True)
 for i,(d,g) in enumerate(zip(ds,gs)):
  city=d['region']; k=cities[city-1] if city and city<=len(cities) else None;is_seat=i in citymap
  x,y=d['x'],d['y']; wx,wy=convert_q(x,y,proj); bbox=list(g.bounds); wb=convert_q(bbox[0],bbox[1],proj)+convert_q(bbox[2],bbox[3],proj)
  d.update(region=city,neighbors=[ds[j]['id'] for j in sorted(edges[i])],bbox=bbox,wx=wx,wy=wy,worldD=convert_path(d['d'],proj),worldBbox=wb,seat=is_seat,nameAr=d.get('nameAr') or (k['nameAr'] if is_seat else f'مقاطعة {i+1}'),nameEn=d.get('nameEn') or (k['nameAr'] if is_seat else f'District {i+1}'),army=950 if is_seat else (125 if city==0 else 220)+min(360,round(d['area']/220)),pop=500000 if is_seat else 35000+round(d['area']*2),income=36 if is_seat else 11+min(21,round(d['area']/1200)))
 c['world']={'outline':[convert_path(p,proj) for p in c['outline']]}; c.pop('terrain',None)
 (DEST/f'{iso}.json').write_text(json.dumps(c,ensure_ascii=False,separators=(',',':')))
 shutil.copyfile(P/f'{iso}-map.webp',art/f'{iso}.webp')
 print(iso,len(ds),len(cities),len(components),len(set(d['region'] for d in ds)))
shutil.copyfile(P/'world-map.webp',art/'world.webp')
