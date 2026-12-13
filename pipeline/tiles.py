from pathlib import Path
from PIL import Image
import sys, math, io, requests, threading
from concurrent.futures import ThreadPoolExecutor
LC='https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual/default/GoogleMapsCompatible_Level8/7/{y}/{x}.png'
EL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/{x}/{y}.png'
ROOT=Path('/tmp/region/tiles'); ROOT.mkdir(exist_ok=True)
local=threading.local()
def tile(z,x,y):
    if z==8:
        p=Path(f'/tmp/bake/tiles/8/{x}/{y}.png')
        if p.exists() and p.stat().st_size>60: return p
    return ROOT/f'{z}-{x}-{y}.png'
def fetch(t):
    z,x,y=t; p=tile(*t)
    if p.exists() and p.stat().st_size>60: return None
    if not hasattr(local,'session'): local.session=requests.Session()
    url=(LC if z==7 else EL).format(x=x,y=y)
    for i in range(3):
        try:
            r=local.session.get(url,timeout=(4,9)); r.raise_for_status(); im=Image.open(io.BytesIO(r.content)); im.load()
            if im.size!=(256,256): raise ValueError(im.size)
            p.write_bytes(r.content); return None
        except Exception as e:
            err=e
    return (t,str(err))
def merc(lat,z): return (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*(2**z)
def lng(lon,z): return (lon+180)/360*(2**z)
if __name__=='__main__':
    z=int(sys.argv[1]); yr=sys.argv[2:]; ya,yb=(map(int,yr) if yr else (math.floor(merc(44,z)),math.floor(merc(-3,z))))
    tt=[(z,x,y) for y in range(ya,yb+1) for x in range(math.floor(lng(8,z)),math.floor(lng(65,z))+1)]
    with ThreadPoolExecutor(24) as ex: errors=[s for s in ex.map(fetch,tt) if s]
    print(len(tt),'tiles,',len(errors),'errors',errors[:12],flush=True)
    sys.exit(bool(errors))
