from topology import *
from shapely import union_all, set_precision
from heapq import heappop,heappush
from shapely.ops import nearest_points
import math


# ---- district policy (his rule, 13 Dec) -------------------------------------
# Area in km² per district, by country size band. Named values: change one here and
# every country in that band follows.
BAND_KM2_PER_DISTRICT=[(500000,8000),(1000000,12000),(10000000,16000),(30000000,30000)]
# No country may exceed this many districts.
MAX_DISTRICTS=250
# The one city patch size, measured off Cairo's patch in the game (map units).
CITY_PATCH_WIDTH=126.0
# Named provinces (his call, 13 Dec): Palestine is one city, القدس, holding two provinces,
# القدس and غزة, instead of a single province covering the whole country. A country listed
# here gets exactly these provinces, cut from its real land, whatever the ladder would say.
PROVINCE_NAMES={'PSE':[{'nameAr':'القدس'},{'nameAr':'غزة','lon':34.45,'lat':31.45}]}

# Real total area in km² (Wikipedia, list of countries and dependencies by area;
# Qatar, Lebanon and Palestine from their own pages: Palestine = West Bank 5,655 + Gaza 365).
COUNTRY_AREA_KM2={'EGY':1001450,'SDN':1878000,'KWT':17818,'QAT':11581,'ERI':117600,'DJI':23200,
'SAU':2149690,'TUR':783562,'IRN':1648195,'IRQ':438317,'SYR':185180,'YEM':455503,'LBY':1759540,
'JOR':89318,'ISR':21937,'PSE':6020,'ARE':83600,'OMN':309500,'LBN':10452,'ETH':1104300,'SOM':637657}

def hexagon(x,y,r):return Polygon([(x+r*math.cos(i*math.pi/3),y+r*math.sin(i*math.pi/3)) for i in range(6)])

def layout(iso,c,land,P,step=None):
    grid=.005
    land=poly(set_precision(land,grid)); co=np.array([pxy(k['lon'],k['lat'],P) for k in c['cities']]); n=len(co)
    measured=json.loads((HERE/'urban-measurements.json').read_text()); radii=[]; zones=[]
    live=json.loads((Path('/tmp/game/src/game/countries')/f'{iso}.json').read_text())
    live_cores={z['id']:geom_path(z['footprint']) for z in live['cities']}
    # Preserve the accepted Egypt/Iraq dimensions and the red Riyadh outline.
    # Other settlements use a playable envelope between the counted hard surfaces
    # and the previous oversized catchment. This is a style/scale calibration,
    # not a second set of measured built-up areas.
    # Egypt's live 83 cities are the sizing standard Hamo pointed at: Cairo 126x109,
    # Alexandria 91x67, Aswan 36x31 map units. Fit a smooth ladder anchored on those
    # two ends of the range, so every country's patch reads as a city at the same zoom.
    ladder_a, ladder_b = 12.8, 0.3134  # kept for reference only; CITY_PATCH_WIDTH now rules
    for i,(x,y) in enumerate(co):
        ident=c['cities'][i]['id']; record=measured[ident]; km2=record['urban_km2']; base=live_cores.get(ident)
        # Egypt and Iraq keep their accepted live cores where those already read as a city.
        # The ones he named as pins (Aswan, Arish, Halayeb) fall through to the floored ladder below.
        if iso=='EGY' and (base.bounds[2]-base.bounds[0])>=88:
            zones.append(base);radii.append(round((base.bounds[2]-base.bounds[0])/2,2));continue
        # Egypt's live 83 patches are the standard: a fixed hexagon clipped by coast
        # and by the bisector with the neighbouring seat, never a pin.
        # Patch floor: no city may read as a pin. Aswan, Arish, Aqaba and Halayeb were the ones
        # he pointed at, so the ladder now bottoms out at 88 map units instead of 100 by luck of clipping.
        # One patch size for every city in every country (his rule, 13 Dec): Cairo's own
        # patch as drawn in the game, measured as width 126.0 map units, height 109.1,
        # regular hexagon, radius 63. Nothing scales with the country or the real city.
        width=CITY_PATCH_WIDTH; r=width/2
        seat=Point(x,y); q=seat if land.covers(seat) else nearest_points(seat,land)[1]
        dmin=min((math.dist((x,y),co[j]) for j in range(n) if j!=i),default=1e9)
        r=min(r,max(44.,0.5*dmin))
        available=land
        for j,(ox,oy) in enumerate(co):
            if i==j:continue
            dx=(ox-x); dy=(oy-y); norm=math.hypot(dx,dy); dx/=norm;dy/=norm
            mx=(x+ox)/2; my=(y+oy)/2; span=10000
            a=(mx-dy*span,my+dx*span); b=(mx+dy*span,my-dx*span)
            half=Polygon([a,b,(b[0]-span*dx,b[1]-span*dy),(a[0]-span*dx,a[1]-span*dy)])
            available=available.intersection(half)
        full=(3*math.sqrt(3)/2)*r*r
        h=poly(set_precision(hexagon(q.x,q.y,r).intersection(available),grid))
        if h.area<full*.22:h=poly(set_precision(hexagon(q.x,q.y,r).intersection(land),grid))
        assert h.area>full*.10,(iso,i,'core mostly off land',h.area,full)
        for j,w in enumerate(zones):assert h.intersection(w).area<max(.02,full*.03),(iso,i,j,'cores overlap')
        radii.append(round(r,2));zones.append(h)
    patches=[poly(g) for g in zones]
    named=PROVINCE_NAMES.get(iso)
    if named and len(named)>n:
        # The city seats stand as they are; each extra named province takes the ground on its
        # own side of the line between it and the nearest seat. Palestine: غزة is the strip
        # nearer غزة, and القدس keeps the city plus everything on its side.
        seats=[Point(x,y) for x,y in co]
        extra=[(k,Point(*pxy(k['lon'],k['lat'],P))) for k in named[n:]]
        rest=poly(set_precision(land.difference(union_all(zones,grid_size=grid)),grid))
        pieces=[]
        for k,a in extra:
            s0=min(seats,key=lambda q:q.distance(a))
            dx=s0.x-a.x; dy=s0.y-a.y; norm=math.hypot(dx,dy); dx/=norm; dy/=norm
            mx=(s0.x+a.x)/2; my=(s0.y+a.y)/2; span=10000
            p1=(mx-dy*span,my+dx*span); p2=(mx+dy*span,my-dx*span)
            side=Polygon([p1,p2,(p2[0]-span*dx,p2[1]-span*dy),(p1[0]-span*dx,p1[1]-span*dy)])
            piece=poly(set_precision(rest.intersection(side),grid))
            assert piece.area>land.area*.005,(iso,k['nameAr'],'named province got almost no ground',piece.area)
            pieces.append((k,piece)); rest=poly(set_precision(rest.difference(piece),grid))
        cells=[poly(zones[0].union(rest))]+[p for _,p in pieces]
        ids=[dict(id=f'{iso}-city1',x=co[0][0],y=co[0][1],area=cells[0].area,d=paths(cells[0]),visualD=paths(zones[0]),region=1,nameAr=named[0]['nameAr'],nameEn=named[0]['nameAr'])]
        for j,(k,p) in enumerate(pieces):
            q=p.representative_point()
            ids.append(dict(id=f'{iso}-d{j+1}',x=q.x,y=q.y,area=p.area,d=paths(p),region=1,nameAr=k['nameAr'],nameEn=k['nameAr']))
        assert all(g.area>0 for g in cells)
        print(iso,len(cells),'named provinces',[(d['nameAr'],round(d['area'])) for d in ids],flush=True)
        return zones,cells,ids
    if n==1:
        rr=land.representative_point(); xy=Point(*co[0]); q=xy if land.covers(xy) else rr
        return zones, [land], [dict(id=f'{iso}-city1',x=q.x,y=q.y,area=land.area,d=paths(land),visualD=paths(zones[0]),region=1)]
    ext=poly(land.difference(union_all(zones,grid_size=grid))); rng=np.random.default_rng(312)
    # District count, 13 Dec, his approved rule: one named constant per area band,
    # country total = round(area / band constant), capped at 250, floored at one
    # district per city. Nothing per-country below; adding a country means adding its
    # area to the table and naming its cities.
    area_km2=COUNTRY_AREA_KM2.get(iso) or ((land.area/(P['kx']*P['ky']))*111.32*math.cos(math.radians((P['oy']-land.centroid.y)/P['ky']))*110.57)
    per=BAND_KM2_PER_DISTRICT[-1][1]
    for limit,km2_each in BAND_KM2_PER_DISTRICT:
        if area_km2<limit: per=km2_each; break
    # Ladder on top of the bands: under 20,000 km² one city and no districts inside it
    # (the city patch is the province), 20,000-50,000 one city and one district,
    # 50,000-100,000 two cities and two districts, above that the band arithmetic.
    if area_km2<20000: total=1
    elif area_km2<50000: total=1
    elif area_km2<100000: total=2
    else: total=min(MAX_DISTRICTS,max(n,round(area_km2/per)))
    cap=total-n
    if total<=n:
        # Every province is a city (Jordan, the Emirates): split the country between the
        # seats instead of folding all the ground into one city. Each city keeps its patch
        # and takes the land on its own side of the line to its neighbours.
        cells=[]
        for i,(x,y) in enumerate(co):
            avail=land
            for j,(ox,oy) in enumerate(co):
                if i==j:continue
                dx=(ox-x); dy=(oy-y); norm=math.hypot(dx,dy); dx/=norm;dy/=norm
                mx=(x+ox)/2; my=(y+oy)/2; span=10000
                a=(mx-dy*span,my+dx*span); b=(mx+dy*span,my-dx*span)
                half=Polygon([a,b,(b[0]-span*dx,b[1]-span*dy),(a[0]-span*dx,a[1]-span*dy)])
                avail=avail.intersection(half)
            cells.append(poly(set_precision(avail.intersection(land),grid)))
        left=poly(set_precision(land.difference(union_all(cells,grid_size=grid)),grid))
        if not left.is_empty:
            for piece in parts(left):
                k=min(range(len(cells)),key=lambda j:cells[j].distance(piece))
                cells[k]=poly(cells[k].union(piece))
        assert abs(sum(g.area for g in cells)-land.area)<max(1,land.area*.00003),(iso,'split does not close')
        ids=[dict(id=f'{iso}-city{i+1}',x=co[i][0],y=co[i][1],area=cells[i].area,d=paths(cells[i]),visualD=paths(patches[i]),region=i+1) for i in range(n)]
        print(iso,len(cells),'every province a city',[(i+1,round(cells[i].area)) for i in range(n)],flush=True)
        return zones,cells,ids
    step=(max(45.,min(240.,(ext.area/max(1,cap))**.5)))*1.12
    # Independent patch sizes generate dense pockets and sparse country, with deliberate large/small tails.
    minx,miny,maxx,maxy=ext.bounds; target=max(3,round(ext.area/(step*step))); patch_sites=[]
    while len(patch_sites)<16:
        q=(rng.uniform(minx,maxx),rng.uniform(miny,maxy))
        if ext.covers(Point(*q)):patch_sites.append(q)
    profile=np.array([.29,.45,.52,.68,.75,.91,.97,1.08,1.24,1.42,1.58,1.72,1.88,2.08,2.28,2.62]);rng.shuffle(profile)
    pts=[]; staged=[]; site_tree=cKDTree(patch_sites)
    for it in range(target*70):
        q=(rng.uniform(minx,maxx),rng.uniform(miny,maxy)); scale=float(profile[site_tree.query(q)[1]])
        if not ext.covers(Point(*q)):continue
        if all(math.dist(q,p)>=step*.83*(scale+sc)/2 for p,sc in staged):
            staged.append((q,scale));pts.append(q)
    # Explicitly seed the sparse and dense components once before constructing the tessellation.
    for q,sc in zip(patch_sites,profile):
        if all(math.dist(q,p)>step*sc*.58 for p in pts):pts.append(q)
    rest=[poly(k) for _,k in districts(ext,pts,max(maxx-minx,maxy-miny)*5,step*.105,rng)] if not ext.is_empty else []
    # Islands and isolated slivers join the nearest connected district, so no cell exists only
    # through the island join and none is left without a neighbour (Eritrea's Dahlak cells).
    def _tidy(rs):
        if len(rs)<2:return rs
        tr=STRtree(rs); out=list(rs); dead=set()
        for i,g in enumerate(rs):
            if i in dead:continue
            touch=[int(j) for j in tr.query(g.buffer(.02)) if j!=i and g.boundary.intersection(rs[j].buffer(.02)).length>.5]
            if touch:continue
            near=min((j for j in range(len(rs)) if j!=i and j not in dead),key=lambda j:rs[j].distance(g),default=None)
            if near is None:continue
            out[near]=poly(out[near].union(g)); dead.add(i)
        return [g for k,g in enumerate(out) if k not in dead]
    rest=_tidy(rest)
    # Deterministic cap, without replacing the uneven mesh with an even grid.
    while len(rest)>cap:
        tr=STRtree(rest); pair=None
        for i in sorted(range(len(rest)),key=lambda j:rest[j].area):
            g=rest[i]; js=[int(j) for j in tr.query(g.buffer(.02)) if i!=j and g.boundary.intersection(rest[j].buffer(.02)).length>.50]
            if js:
                j=min(js,key=lambda q:rest[q].area);pair=(i,j);break
        if pair is None:
            # Nothing adjacent left to merge: fold the smallest leftover into the nearest
            # city zone, so a country whose rule count equals its city count still closes.
            i=min(range(len(rest)),key=lambda j:rest[j].area)
            z=min(range(len(zones)),key=lambda k:zones[k].distance(rest[i]))
            zones[z]=poly(zones[z].union(rest[i]))
            rest=[g for k,g in enumerate(rest) if k!=i]
            continue
        i,j=pair
        merged=poly(rest[i].union(rest[j]));rest=[g for k,g in enumerate(rest) if k not in pair]+[merged]
    cells=zones+rest; adj=[[] for k in cells]; points=[g.representative_point() for g in cells]; tr=STRtree(cells)
    for i,g in enumerate(cells):
        q=g.buffer(.12)
        for j in tr.query(q):
            if i>=j or cells[j].boundary.intersection(q,grid_size=.001).length<.9:continue
            t=points[i].distance(points[j]);adj[i].append((j,t));adj[j].append((i,t))
    missing_edges=sum(not q for q in adj);
    owner=[None]*len(cells); dist=[math.inf]*len(cells); queue=[]
    # Fair share: each city claims territory at a rate set by its own patch size, so the
    # capital ends up with the largest block and a small coastal town with a small one,
    # instead of every seat grabbing whatever is nearest.
    za=np.array([max(1e-9,g.area) for g in zones]); wts=np.clip((za/za.mean())**.5,.55,2.2)
    for i in range(n): dist[i]=0;owner[i]=i+1;heappush(queue,(0,i+1,i))
    while queue:
        d,cid,i=heappop(queue)
        if d!=dist[i] or cid!=owner[i]:continue
        for j,l in adj[i]:
            if j<n:continue
            t=d+l/wts[cid-1]
            if t<dist[j]:dist[j]=t;owner[j]=cid;heappush(queue,(t,cid,j))
    # Fair share pass: every seat holds a believable slice. Under-served cities take districts
    # from the biggest holder, and no city may keep more than 30% of the country.
    share=max(2,round(len(cells)*.08)); top=max(share+1,round(len(cells)*.30))
    for _ in range(8*len(cells)):
        cnt=[owner.count(i+1) for i in range(n)]
        under=[i for i in range(n) if cnt[i]<share]
        over=[i for i in range(n) if cnt[i]>top]
        if under: recv=under[0]
        elif over: recv=min(range(n),key=lambda i:cnt[i])
        else: break
        donors=[i for i in range(n) if i!=recv and cnt[i]>share+1 and (not over or cnt[i]>top or i==max(range(n),key=lambda k:cnt[k]))]
        if not donors: break
        donor=max(donors,key=lambda i:cnt[i])
        best=None
        for j in range(n,len(cells)):
            if owner[j] is None or owner[j]-1!=donor: continue
            touch=any(owner[k]==recv+1 for k,_ in adj[j] if owner[k] is not None)
            d=points[j].distance(points[recv])
            key=(0 if touch else 1,d)
            if best is None or key<best[0]: best=(key,j)
        if best is None: break
        owner[best[1]]=recv+1
    fallback=0; ids=[]
    for i,(g,q) in enumerate(zip(cells,points)):
        if i<n and g.covers(Point(*co[i])):q=Point(*co[i]);
        if not owner[i]:
            fallback+=1;owner[i]=min(range(n),key=lambda j:(zones[j].distance(g),j))+1
        ids.append(dict(id=f'{iso}-city{i+1}',x=q.x,y=q.y,area=g.area,d=paths(g),visualD=paths(patches[i]),region=owner[i]) if i<n else dict(id=f'{iso}-d{i-n+1}',x=q.x,y=q.y,area=g.area,d=paths(g),region=owner[i]))
    u=unary_union(cells); assert land.symmetric_difference(u).area<max(1,land.area*.00003); assert sum(g.area for g in cells)-u.area<max(1,land.area*.00003); assert all(g.area>0 for g in zones)
    print(iso,len(cells),'radii',radii,'district area p10/50/90',(np.quantile([q.area for q in rest],[.1,.5,.9]).round().astype(int).tolist() if rest else []),'ownership',[(i+1,owner.count(i+1)) for i in range(n)],'fallback',fallback,'isolated',missing_edges,flush=True)
    return zones,cells,ids
