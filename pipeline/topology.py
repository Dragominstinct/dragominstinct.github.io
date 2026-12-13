from geography import *
from shapely import set_precision
from shapely.geometry import GeometryCollection
import re

def geom_path(s):
    rings=[]
    for p in s.split('Z'):
        pts=re.findall(r'(-?[\d.]+) (-?[\d.]+)',p)
        if len(pts)>=3:
            g=Polygon([(float(x),float(y)) for x,y in pts]).buffer(0)
            if g.area>0:rings.append(g)
    # SVG uses even-odd, so nested rings are holes instead of a second solid polygon.
    out=Polygon()
    for r in rings:out=out.symmetric_difference(r)
    return out.buffer(0)

def poly(g):
    if g.geom_type in ('Polygon','MultiPolygon'):return g
    return unary_union(list(parts(g)))

def paths(g):
    def ring(r):return 'M'+' L'.join(f'{x:.3f} {y:.3f}' for x,y in r.coords)+' Z'
    return ' '.join(ring(p.exterior)+''.join(' '+ring(r) for r in p.interiors) for p in parts(g))

def partition(iso, land, c, sources, old, P):
    grid=.02
    land=poly(set_precision(land.buffer(0),grid)); used=Polygon(); zones={}; ncity=len(c['cities'])
    for i,z in enumerate(c['cities'],1):
        g=poly(set_precision(project(shape(sources[z['id']]['geometry']),P).buffer(0),grid).intersection(land)).difference(used).buffer(0)
        assert g.area>0,z['id'];zones[i]=g;used=poly(used.union(g))
    zones[0]=poly(land.difference(used)); final=[]
    for i,g in zones.items():
        if g.is_empty or g.area<=0:continue
        if i:
            c0=c['cities'][i-1]; centre=pxy(c0['lon'],c0['lat'],P); base=[centre]
            rp=g.representative_point(); base.append((rp.x,rp.y))
            step=max(38,min(145,(g.area/3.2)**.5)); md=step*.55
        else:
            base=[]; step=205;md=92
        base+= [(d['x'],d['y']) for d in old if g.covers(Point(d['x'],d['y']))]
        fs=districts(g,base,step,md,np.random.default_rng(5+i))
        for j,(q,h) in enumerate(fs): final.append((i,j,poly(h)))
    together=unary_union([h for _,_,h in final]); delta=together.symmetric_difference(land).area;diff=sum(g.area for _,_,g in final)-together.area
    assert delta<max(1,land.area*.00010),(iso,'gap',delta)
    assert abs(diff)<max(1,land.area*.00010),(iso,'overlap',diff)
    ds=[]
    for i,j,g in sorted(final,key=lambda p:(p[1],p[0])):
        q=g.representative_point(); k=f'{iso}-p{j+1}-r{i}'; ds.append({'id':k,'x':q.x,'y':q.y,'area':g.area,'d':paths(g),'region':i})
    assert len(ds)==len({r['id'] for r in ds})
    print(iso,len(ds),'whole city districts',[(i,sum(d['region']==i for d in ds)) for i in range(1,ncity+1)],'neutral',sum(d['region']==0 for d in ds), 'gaps/overlap',round(delta,3),round(diff,3),flush=True)
    return ds

if __name__=='__main__':
    import sys
    g=load();rows=cities();sources=json.loads((HERE/'city-footprints.json').read_text());p=HERE/'topo';p.mkdir(exist_ok=True)
    olddir=HERE/'build';
    for iso in sys.argv[1:] or ROSTER:
        c=rows[iso]; P=c['proj'] if iso=='EGY' else fit(g[iso]); geom=project(g[iso],P); old=json.loads((olddir/f'{iso}.json').read_text())['districts'];
        ds=partition(iso,geom,c,sources,old,P);
        (p/f'{iso}.json').write_text(json.dumps(ds,separators=(',',':')))
