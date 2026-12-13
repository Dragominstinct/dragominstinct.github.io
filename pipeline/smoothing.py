from shapely.geometry import Polygon,Point
from shapely.ops import unary_union
from geography import parts

def smooth_footprint(geom,land,width):
    # Open narrow spurs; close tiny notches. Then restore area using a small offset,
    # clipped to actual land. Relative tolerances preserve the scale of small towns.
    if geom.is_empty:return geom
    if not list(parts(geom)):return geom
    target=geom.area
    main=unary_union([Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>max(width*width*5,target*.007)]) for p in parts(geom) if p.area>target*.007]);
    opening=main.buffer(-width).buffer(width)
    if opening.is_empty:return geom.simplify(width*.50,preserve_topology=True)
    g=opening.buffer(width*1.04).buffer(-width*1.04).simplify(width*.64,preserve_topology=True).intersection(land)
    if g.is_empty:return geom
    lo,hi=-width*1.4,width*2.8
    for _ in range(15):
        mid=(lo+hi)/2; v=g.buffer(mid).intersection(land)
        if v.area<target:lo=mid
        else:hi=mid
    v=g.buffer((lo+hi)/2).intersection(land).simplify(width*.31,preserve_topology=True).buffer(0)
    if v.is_empty or abs(v.area-target)>max(2.0,.035*target):return geom.simplify(width*.55,preserve_topology=True)
    return v


def round_city_shape(geom, land, scale):
    """Smooth the silhouette in geographic scale, preserve total area, stay on land."""
    if geom.is_empty or geom.area<=0:return geom
    scale=min(scale,(geom.area/3.141592653589793)**.5/18.0)
    if scale<.015:return geom
    prior=smooth_footprint(geom,land,3.9*scale)
    polys=list(parts(prior))
    if not polys:return geom
    core=max(polys,key=lambda a:a.area)
    h=core.buffer(7.7*scale,quad_segs=12).buffer(-7.7*scale,quad_segs=12).simplify(3.7*scale,preserve_topology=True)
    h=h.buffer(-5.8*scale,quad_segs=12).buffer(5.8*scale,quad_segs=12)
    if h.is_empty:h=core
    target=geom.area
    def at(offset):
        q=h.buffer(offset,quad_segs=16).intersection(land)
        return unary_union([p for p in parts(q) if p.area>target*.009])
    lo,hi=-4*scale,11*scale
    for _ in range(8):
        if at(hi).area>=target:break
        hi*=1.5
    for _ in range(17):
        m=(lo+hi)*.5
        if at(m).area>target:hi=m
        else:lo=m
    out=at((hi+lo)*.5)
    return out if not out.is_empty and abs(out.area/target-1)<.008 else prior
