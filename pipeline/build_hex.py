from hex_layout import *
import sys, os
geo=load();c=cities()

def floor_cities(ds, land, floor_w=88.0):
    """Grow any city cell that reads as a pin, into its neighbours. Count and names stay."""
    from shapely.ops import unary_union
    gs=[geom_path(d['d']) for d in ds]
    cities=[i for i,d in enumerate(ds) if d.get('seat')]
    for i in cities:
        g=gs[i]; w=g.bounds[2]-g.bounds[0]
        if w>=floor_w: continue
        cx,cy=ds[i]['x'],ds[i]['y']
        want=hexagon(cx,cy,floor_w/2).intersection(land)
        others=unary_union([gs[j] for j in cities if j!=i])
        want=want.difference(others).buffer(0)
        if want.is_empty: continue
        added=want.difference(g).buffer(0)
        if added.is_empty: continue
        for j in range(len(gs)):
            if j==i or j in cities: continue
            if gs[j].intersects(added):
                gs[j]=gs[j].difference(added).buffer(0)
        gs[i]=g.union(added).buffer(0)
    for i,d in enumerate(ds):
        d['d']=paths(gs[i]); d['area']=gs[i].area
        rp=gs[i].representative_point(); d['x'],d['y']=rp.x,rp.y
    return ds

# Small-country ladder (his rule, 13 Dec). Where it cuts cities, the capital stays and the
# next one kept is the country's main city by measured urban area.
SMALL_CITY_COUNT={'QAT':1,'KWT':1,'LBN':1,'PSE':1,'DJI':1,'ISR':1,'JOR':2,'ARE':2}
DROPPED={}
def trim_cities(iso,cs):
    want=SMALL_CITY_COUNT.get(iso)
    if not want or len(cs)<=want: return cs
    meas=json.loads((HERE/'urban-measurements.json').read_text())
    def size(c): return meas.get(c['id'],{}).get('urban_km2') or 0
    keep=[c for c in cs if c.get('capital')][:1]
    for c in sorted(cs,key=lambda c:-size(c)):
        if len(keep)>=want: break
        if c not in keep: keep.append(c)
    DROPPED[iso]=[c['nameAr'] for c in cs if c not in keep]
    order=[c for c in cs if c in keep]
    return order

for iso in sys.argv[1:] or ROSTER:
    c[iso]['cities']=trim_cities(iso,c[iso]['cities'])
    p=c[iso]['proj'] if iso=='EGY' else fit(geo[iso]); land=project(geo[iso],p)
    _,_,ds=layout(iso,c[iso],land,p,205 if iso=='EGY' else None)
    # EGY_LAYOUT=live keeps Egypt at live build 83's 111 cells; the pin-sized city cells
    # (Aswan, Arish, Halayeb, Shalateen) are then grown into their neighbours, which is the
    # one thing he asked to change there. Cairo, Alexandria, Luxor and the rest are untouched.
    if iso=='EGY' and os.environ.get('EGY_LAYOUT','live')=='live':
        ds=json.loads((Path('/tmp/game/src/game/countries/EGY.json')).read_text())['districts']
        ds=floor_cities(ds,land)
        print('EGY floored',len(ds),flush=True)
    (HERE/'topo'/f'{iso}.json').write_text(json.dumps(ds,separators=(',',':')))
print('DROPPED',DROPPED,flush=True)
