import json, numpy as np, math, sys, rasterio
from scipy import ndimage as ndi
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import shape, mapping
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from pathlib import Path
sys.path.insert(0,'/tmp/region')
from geography import load
ROOT=Path('/tmp/worldcover83'); land=load(); cities=[(cc['id'],c) for f in Path('/tmp/game/src/game/countries').glob('*.json') for cc in [json.loads(f.read_text())] for c in cc['cities']]; n=9600; u=1/12000; B=12
for iso,c in cities:
 if c["id"]=="DJI-c1": c.update(lat=11.58901,lon=43.14503)

def calc(v):
 iso,c=v; x,y=c['lon'],c['lat']; W=round(x/u)-n//2; N=round(y/u)+n//2; E=W+n; S=N-n
 mask=np.zeros((n,n),dtype=bool)
 for i in range(math.floor(S/36000),math.ceil(N/36000)):
  for j in range(math.floor(W/36000),math.ceil(E/36000)):
   left=max(W,j*36000);right=min(E,(j+1)*36000);bot=max(S,i*36000);top=min(N,(i+1)*36000)
   if left>=right or bot>=top:continue
   t=f'{"NS"[i<0]}{abs(i*3):02}{"EW"[j<0]}{abs(j*3):03}'
   with rasterio.open(ROOT/f'ESA_WorldCover_10m_2021_v200_{t}_Map.tif') as dataset:
    w=rasterio.windows.Window(left-j*36000,(i+1)*36000-top,right-left,top-bot); z=dataset.read(1,window=w)
    mask[N-top:N-bot,left-W:right-W]=(z==50)
 # Neighbourhood clustering on ~100 m blocks. Close gaps to group blocks, but count only original class-50 pixels.
 counts=mask.reshape(n//B,B,n//B,B).sum(axis=(1,3),dtype='uint16'); del mask
 btf=from_origin(W*u,N*u,B*u,B*u);inside=geometry_mask([mapping(land[iso])],counts.shape,btf,invert=True,all_touched=False); counts[~inside]=0
 xx,yy=np.meshgrid((np.arange(n//B)+.5)*B*u+W*u,N*u-(np.arange(n//B)+.5)*B*u); km=111.195; cos=math.cos(math.radians(y)); dist=((xx-x)*cos*km)**2+((yy-y)*km)**2
 # Do not let two named cities both claim the same connected conurbation.
 for otheriso,q in cities:
  if otheriso!=iso or c['id']==q['id']:continue
  if abs(x-q['lon'])<.82 and abs(y-q['lat'])<.82:
   other=((xx-q['lon'])*cos*km)**2+((yy-q['lat'])*km)**2; counts[other<dist]=0
 dense=counts>=B*B*.22; selected=ndi.binary_closing(dense,iterations=2)|dense; lab,_=ndi.label(selected,structure=np.ones((3,3))); seedmask=dense&(dist<=36)
 if not seedmask.any():return c['id'],dict(error='no dense urban pixels within 6km of existing seat',x=x,y=y)
 # Rank nearby candidates by proximity to the seat, then measure the connected settlement cluster.
 near=np.unique(lab[dense&(dist<=9)]); masses=np.bincount(lab.ravel(),weights=counts.ravel()); target=int(max(near,key=lambda i:masses[i])) if len(near) else lab[np.unravel_index(np.argmin(np.where(seedmask,dist,np.inf)),dist.shape)]; cluster=lab==target; near_km=float(np.min(dist[cluster&dense])**.5)
 # No contribution from artificial closing pixels not mapped as built-up.
 actual=int(counts[cluster].sum()); assert actual>0
 km2=actual*(u*km)**2*cos; a=cluster&dense; border=bool(a[0,:].any() or a[-1,:].any() or a[:,0].any() or a[:,-1].any());
 return c['id'],dict(urban_km2=round(km2,4),pixels=actual,nearest_km=round(near_km,3),touches_window=border,x=x,y=y)
if len(sys.argv)>1: cities_to_do=[v for v in cities if v[1]["id"] in sys.argv[1:]]
else: cities_to_do=cities
result={}
with ThreadPoolExecutor(4) as ex:
 for k,v in ex.map(calc,cities_to_do): result[k]=v; print(k,v,flush=True)
(ROOT/'measured-final.json').write_text(json.dumps(result,indent=2))
