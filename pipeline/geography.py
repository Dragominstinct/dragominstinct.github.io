from pathlib import Path
import json
import numpy as np
from shapely.geometry import shape, Point, Polygon, box
from shapely.ops import unary_union, transform
from shapely import make_valid, get_parts
from scipy.spatial import Voronoi, cKDTree
from shapely.strtree import STRtree

SMALL_CITY_COUNT={'QAT':1,'KWT':1,'LBN':1,'PSE':1,'DJI':1,'ISR':1,'JOR':2,'ARE':2}
SRC=Path('/tmp/geo'); GAME=Path('/tmp/game/src/game/countries'); HERE=Path('/tmp/region-urban-preview')
ROSTER='EGY SDN KWT QAT ERI DJI SAU TUR IRN IRQ SYR YEM LBY JOR ISR PSE ARE OMN LBN ETH SOM'.split()
BBOX=(8,-3,65,44)

def parts(g):
    if g.is_empty: return
    if g.geom_type=='Polygon': yield g
    elif hasattr(g,'geoms'):
        for p in g.geoms: yield from parts(p)

def features(path): return json.loads(path.read_text())['features']
def merge(fs): return unary_union([shape(f['geometry']).buffer(0) for f in fs]).buffer(0)

def load():
    gs={i:merge(features(SRC/f'adm0/{i}-ADM0.geojson')).simplify(.002,preserve_topology=True) for i in ROSTER}
    exceptions={f['properties']['BRK_NAME']:shape(f['geometry']).buffer(0) for f in features(HERE/'disputed.json') if f['properties']['BRK_NAME'] in {'East Jerusalem','Golan Heights',"No Man's Land (Jerusalem)"}}
    # Explicit preview boundary policy, kept in geographic data rather than rendering.
    gs['PSE']=unary_union([merge(features(HERE/'pse_admin0.geojson')),exceptions['East Jerusalem']]).buffer(0)
    gs['ISR']=gs['ISR'].difference(unary_union([gs['PSE'],exceptions['Golan Heights'],exceptions["No Man's Land (Jerusalem)"]])).buffer(0)
    gs['SYR']=gs['SYR'].union(exceptions['Golan Heights']).buffer(0)
    # Do not double-fill land where two source country polygons overlap; preserve approved Egypt outline and Halaib placement.
    order=['EGY','PSE','SYR','ISR','KWT','QAT','DJI','ERI','LBN','JOR','IRQ','ARE','OMN']+[i for i in ROSTER if i not in {'EGY','PSE','SYR','ISR','KWT','QAT','DJI','ERI','LBN','JOR','IRQ','ARE','OMN'}]
    occupied=Polygon()
    for i in order:
        gs[i]=gs[i].difference(occupied).buffer(0)
        occupied=occupied.union(gs[i]).buffer(0)
    return gs

def cities():
    rows={i:json.loads((GAME/f'{i}.json').read_text()) for i in ROSTER}
    rows['DJI']['cities'][0].update(lat=11.58901,lon=43.14503)
    rows['LBN']['nameAr']='لبنان'
    # Saudi city list: Jeddah comes off (its patch squeezed Mecca at this scale); Haql (حقل)
    # takes the north-west Gulf of Aqaba coast instead, so the province split has room.
    rows['SAU']['cities']=[c for c in rows['SAU']['cities'] if c['id']!='SAU-c2']
    rows['SAU']['cities'].append({'id':'SAU-c7','nameAr':'حقل','lon':34.9383,'lat':29.2867,'capital':False})
    rows["LBN"]["cities"]=[]
    rows["PSE"]["cities"][0].update(lon=35.234,lat=31.777)
    for idx,(name,lon,lat) in enumerate([('بيروت',35.5077624,33.873921),('طرابلس',35.83166068,34.43826709),('صيدا',35.3687866,33.5630276)],1):
        rows['LBN']['cities'].append({'id':f'LBN-c{idx}','nameAr':name,'lon':lon,'lat':lat,'capital':idx==1})
    # Small-country ladder (his rule, 13 Dec): where it cuts cities, the capital stays and
    # the next kept is the main city by measured urban area. Applied here so every step
    # (layout, art, pack) sees the same city list.
    meas=json.loads((HERE/'urban-measurements.json').read_text()) if (HERE/'urban-measurements.json').exists() else {}
    for iso,want in SMALL_CITY_COUNT.items():
        cs=rows.get(iso,{}).get('cities') or []
        if len(cs)<=want: continue
        size=lambda c: meas.get(c.get('id',''),{}).get('urban_km2') or 0
        keep=[c for c in cs if c.get('capital')][:1]
        for c in sorted(cs,key=lambda c:-size(c)):
            if len(keep)>=want: break
            if c not in keep: keep.append(c)
        rows[iso]['cities']=[c for c in cs if c in keep]
    return rows

def project(g,P):
    return transform(lambda x,y:(P['ox']+P['kx']*np.asarray(x),P['oy']-P['ky']*np.asarray(y)),g)

def fit(g):
    l,b,r,t=g.bounds; s=min(1920/((r-l)*65.6413*1.12),1800/((t-b)*73.6652*1.12)); kx,ky=65.6413*s,73.6652*s
    return dict(kx=kx,ky=ky,ox=960-kx*(l+r)/2,oy=900+ky*(b+t)/2)

def pxy(lon,lat,p):return p['ox']+p['kx']*lon,p['oy']-p['ky']*lat

def districts(g,points,step,minsep,rng,extras=()):
    seeds=[]
    for q in [*points,*extras]:
        if g.covers(Point(*q)) and all(np.hypot(q[0]-x,q[1]-y)>minsep*.45 for x,y in seeds): seeds.append(q)
    l,b,r,t=g.bounds
    for y in np.arange(b+step*.35,t,step):
        for x in np.arange(l+step*.35,r,step):
            q=(x+rng.uniform(-.22,.22)*step,y+rng.uniform(-.22,.22)*step)
            if g.covers(Point(*q)) and all(np.hypot(q[0]-a,q[1]-bb)>minsep for a,bb in seeds): seeds.append(q)
    if not seeds: seeds=[g.representative_point().coords[0]]
    p=np.asarray(seeds); k=100*max(r-l,t-b,1)
    v=Voronoi(np.vstack([p,p+[-k,0],p+[k,0],p+[0,-k],p+[0,k]])); out=[]
    for i,q in enumerate(seeds):
        rr=v.regions[v.point_region[i]]
        assert rr and -1 not in rr
        cell=Polygon(v.vertices[rr]).intersection(g)
        assert not cell.is_empty and cell.covers(Point(*q))
        out.append((q,cell))
    assert abs(sum(s.area for _,s in out)-g.area)<.001*max(g.area,1)
    return out
