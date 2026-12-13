from geography import *
from paint import bake, raster, lake_data
from city_surface import city_surface
from topology import geom_path, paths
from shapely import union_all
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from shapely.geometry import LineString
from shapely.ops import nearest_points
from scipy.ndimage import gaussian_filter
import hashlib, math, sys
KF='/usr/share/fonts/truetype/noto/NotoKufiArabic-Bold.ttf'
LF='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
WHITE=(255,255,255,239)
CITY_PATCH_WIDTH=126.0  # one patch size for every city, measured off Cairo in the game

def path(g):
    def ring(r):return 'M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in r.coords)+' Z'
    return ' '.join(ring(p.exterior)+''.join(' '+ring(r) for r in p.interiors) for p in parts(g))

def outline(draw,g,width,fill=WHITE):
    for p in parts(g):
        draw.line(list(p.exterior.coords),fill=fill,width=width,joint='curve')
        for r in p.interiors: draw.line(list(r.coords),fill=fill,width=width,joint='curve')

def layer(size):
    im=Image.new('RGBA',size);return im,ImageDraw.Draw(im)

def ship(d,x,y,s):
    color=(255,255,255,255); bg=(48,98,122,255); w=max(1,round(s*.16))
    d.rounded_rectangle((x-1.08*s,y-1.1*s,x+1.08*s,y+1.1*s),radius=max(1,int(s*.13)),fill=bg,outline=color,width=w)
    d.ellipse((x-.16*s,y-.78*s,x+.16*s,y-.46*s),outline=color,width=w)
    d.line((x,y-.45*s,x,y+.63*s),fill=color,width=w)
    d.line((x-.38*s,y-.24*s,x+.38*s,y-.24*s),fill=color,width=w)
    d.arc((x-.63*s,y-.24*s,x+.63*s,y+.66*s),0,180,fill=color,width=w)

def citypill(im,x,y,r,tone,ident):
    d=ImageDraw.Draw(im); green=tone=='green'
    rng=np.random.default_rng(int.from_bytes(hashlib.sha256(ident.encode()).digest()[:4],'big'))
    col,edge,house,street=((60,114,66),(28,62,36),[(132,186,128),(226,226,190),(180,208,168)],(102,151,94)) if green else ((167,133,85),(97,73,47),[(192,153,98),(241,221,176),(218,187,132)],(200,161,107))
    verts=[(x+r*(.89+.22*rng.random())*math.cos(i*math.tau/16),y+r*(.89+.22*rng.random())*math.sin(i*math.tau/16)) for i in range(16)]
    d.polygon([(u+r*.10,v+r*.12) for u,v in verts],fill=(25,37,22,94));d.polygon(verts,fill=col+(255,),outline=edge+(255,))
    poly=Polygon(verts)
    for j,b in enumerate(np.linspace(-.91,.91,16)):
        for k,a in enumerate(np.linspace(-.91,.91,16)):
            if j in (4,10) or k in (5,11): continue
            bx=x+(a+rng.uniform(-.016,.016))*r; by=y+(b+rng.uniform(-.016,.016))*r
            if not poly.contains(Point(bx,by)) or (bx-x)**2+(by-y)**2>(r*.85)**2:continue
            s=r*rng.uniform(.035,.065); t=r*rng.uniform(.030,.053); c=house[int(rng.integers(3))]
            d.rectangle((bx-s,by-t,bx+s,by+t),fill=c+(255,),outline=edge+(120,) if r>=22 else None)
    s=r*.25; lx,ly=x-r*.32,y-r*.23; lw=max(1,round(r*.026)); roof=(96,152,92) if green else (174,117,65)
    d.rectangle((lx-1.45*s,ly-.78*s,lx+1.45*s,ly+.95*s),fill=(240,232,190,255),outline=edge+(255,),width=lw)
    d.ellipse((lx-.7*s,ly-1.65*s,lx+.7*s,ly-.12*s),fill=roof+(255,),outline=edge+(255,),width=lw)
    b=r*.40; bx,by=x+r*.55,y-r*.91
    d.rectangle((bx,by,bx+b,by+b),fill=(202,58,48,255),outline=(255,255,255,255),width=lw)
    q=r*.18; py=y-r*1.08
    d.polygon([(x-q*.53,py+q*.42),(x+q*.53,py+q*.42),(x,py+q*1.51)],fill=(122,232,144,255))
    d.ellipse((x-q,py-q,x+q,py+q),fill=(122,232,144,255)); d.ellipse((x-q*.41,py-q*.41,x+q*.41,py+q*.41),fill=(255,255,255,255))

def coast_move(x,y,r,g,sea):
    d=Point(x,y); bound=g.boundary; near=nearest_points(d,bound)[1]; dx,dy=x-near.x,y-near.y; dist=math.hypot(dx,dy)
    w,h=sea.shape[1],sea.shape[0]
    def sea_around(nx,ny):
        if not (0<=nx<w and 0<=ny<h):return False
        rad=max(2,int(r*.7)); return np.mean(sea[max(0,int(ny)-rad):min(h,int(ny)+rad+1),max(0,int(nx)-rad):min(w,int(nx)+rad+1)])>.17
    coast=dist<max(5,r*1.35) and sea_around(near.x,near.y)
    if dist<r and dist>.01:
        dx/=dist;dy/=dist
        for scale in (.58,.41,.26):
            u,v=x+dx*r*scale,y+dy*r*scale
            if g.contains(Point(u,v)) and bound.distance(Point(u,v))>dist:x,y=u,v;break
    return x,y, (near.x,near.y) if coast else None

def tone_at(x,y,r,green,g):
    size=green.shape; rad=max(3,round(r*1.32)); x0,x1=max(0,round(x)-rad),min(size[1],round(x)+rad+1); y0,y1=max(0,round(y)-rad),min(size[0],round(y)+rad+1)
    area=green[y0:y1,x0:x1]
    if not area.size:return 'sand'
    # Close fields can encircle a bare urban-class centre. Require coverage, not one patch.
    xx,yy=np.meshgrid(np.arange(x0,x1)-x,np.arange(y0,y1)-y); weights=np.exp(-(xx*xx+yy*yy)/max(1,(r*.89)**2))
    return 'green' if (weights*area).sum()/weights.sum()>.123 else 'sand'

def place_label(d,c,i,x,y,r,dims,used,world):
    ar=c['nameAr']; n=f'({i})' if i else ''
    initial=max(13,round(r*.46 if not world else r*1.10)); minsize=13 if world else 13
    W,H=dims
    for fs in range(initial,minsize-1,-1):
        f=ImageFont.truetype(KF,fs); fn=ImageFont.truetype(LF,round(fs*.84)); stroke=max(2,round(fs*.105)); nw=d.textlength(n,font=fn)+4 if n else 0
        aw=d.textlength(ar,font=f); tw=aw+nw
        offsets=[(0,r*1.6+4),(r+tw/2+8,2),(-r-tw/2-8,2),(0,-r*1.85-4),(r+tw/2,r*1.55),(-r-tw/2,r*1.55),(0,r*2.55)]
        if world or len(used)>1:
            for rr in ((26,38,53,72,94,118,142) if world else (75,95,120,150,190,235,280,360,470)):
                offsets.extend((math.cos(a)*(rr+tw*.4),math.sin(a)*rr) for a in (math.pi,0,-math.pi*.72,math.pi*.72,-math.pi*.28,math.pi*.28,-math.pi/2,math.pi/2))
        for dx,dy in offsets:
            a,b=round(x+dx-tw/2),round(y+dy)
            boxes=[d.textbbox((a+nw,b),ar,font=f,stroke_width=stroke,anchor='lm')]
            if nw: boxes.append(d.textbbox((a,b),n,font=fn,stroke_width=stroke,anchor='lm'))
            bb=(min(q[0] for q in boxes)-3,min(q[1] for q in boxes)-3,max(q[2] for q in boxes)+3,max(q[3] for q in boxes)+3)
            if bb[0]<3 or bb[1]<3 or bb[2]>W-3 or bb[3]>H-3 or any(bb[0]<v[2] and bb[2]>v[0] and bb[1]<v[3] and bb[3]>v[1] for v in used): continue
            used.append(bb)
            u=max(bb[0],min(bb[2],x)); v=max(bb[1],min(bb[3],y)); dd=math.hypot(u-x,v-y)
            lead=None
            if dd>r*1.5+6:
                u0=x+(u-x)*r/dd;v0=y+(v-y)*r/dd;lead=(u0,v0,u,v)
            return (a,b,n,nw,ar,f,fn,stroke,lead,bb)
    return None

def draw_labels(d,placements):
    for a,b,n,nw,ar,f,fn,stroke,lead,bb in placements:
        if lead:
            d.line(lead,fill=(37,62,51,255),width=3);d.line(lead,fill=(245,240,216,255),width=1)
    for a,b,n,nw,ar,f,fn,stroke,lead,bb in placements:
        if n:d.text((a,b),n,font=fn,fill='white',stroke_width=stroke,stroke_fill=(28,48,32,255),anchor='lm')
        d.text((a+nw,b),ar,font=f,fill='white',stroke_width=stroke,stroke_fill=(28,48,32,255),anchor='lm')

def water_cells(sea,world):
    h,w=sea.shape; rng=np.random.default_rng(23); step=102 if world else 150
    points=[]
    for k in range(math.ceil(w*h/(step*step)*30)):
        x,y=rng.uniform(0,w-1),rng.uniform(0,h-1)
        if not sea[round(y),round(x)]:continue
        if rng.random() < .16:continue
        if any((a-x)**2+(b-y)**2<(step*.57)**2 for a,b in points):continue
        local=step*(.7+.31*math.cos(x/177+y/205)+.20*math.sin(y/181))
        if k>140 and any((a-x)**2+(b-y)**2<max(step*.77,local)**2 for a,b in points):continue
        points.append((x,y))
    frame=box(-2,-2,w+2,h+2)
    cells=districts(frame,points,max(w,h)*4,1,rng)
    network=unary_union([c.boundary for q,c in cells]).difference(frame.boundary)
    return network

def sea_lines(d,g,world):
    if g.geom_type=='LineString':
        for (x0,y0),(x1,y1) in zip(g.coords,list(g.coords)[1:]):
            ll=math.hypot(x1-x0,y1-y0); n=max(1,round(ll/17))
            pts=[]
            for t in np.linspace(0,1,n+1):
                x=x0+t*(x1-x0);y=y0+t*(y1-y0)
                # Shared deterministic displacement at all crossings, disappears nowhere at a tile join.
                xx=x+6*math.sin(y/34+x/72)+3*math.sin(x/24-y/39)
                yy=y+5*math.sin(x/29-y/63)+3*math.sin(y/41+x/25)
                pts.append((xx,yy))
            d.line(pts,fill=(255,255,255,225),width=2 if world else 3,joint='curve')
    elif hasattr(g,'geoms'):
        for k in g.geoms:sea_lines(d,k,world)

def decorate(base,sea,lakes,green,gs,rows,P,allplaces,world,citygeo=None):
    size=base.size; w,h=size; g=unary_union(list(gs.values())); rng=np.random.default_rng(23)
    surfaces={};tones={}; outlines={}; output={}; painted={}
    for iso,land in gs.items():
        c=rows[iso]; local=c['proj'] if iso=='EGY' else fit(load_geos[iso]); districts_data=json.loads((HERE/'topo'/f'{iso}.json').read_text()); output[iso]=districts_data
        meshes=[]; group={}
        for item in districts_data:
            h0=geom_path(item['d'])
            if world:
                h=transform(lambda x,y:(P['ox']+(np.asarray(x)-local['ox'])*P['kx']/local['kx'],P['oy']+(np.asarray(y)-local['oy'])*P['ky']/local['ky']),h0)
            else:h=h0
            reg=item['region']
            if reg:group.setdefault(reg,[]).append(h)
            else:meshes.append(h)
        for i,city in enumerate(c['cities'],1):
            row=next((row for row in districts_data if row['id']==f'{iso}-city{i}'),None)
            def proj_cell(h):
                return transform(lambda x,y:(P['ox']+(np.asarray(x)-local['ox'])*P['kx']/local['kx'],P['oy']+(np.asarray(y)-local['oy'])*P['ky']/local['ky']),h) if world else h
            h=proj_cell(geom_path(row.get('visualD',row['d']))) if row else union_all(group[i],grid_size=.015 if world else .03).buffer(.035).buffer(-.035)
            x,y=pxy(city['lon'],city['lat'],P); core_anchor=Point(x,y)
            if not h.covers(core_anchor):core_anchor=nearest_points(h,core_anchor)[0]
            painted[city['id']]={**citygeo[city['id']], 'surface':h, 'urban_core_only':True}
            meshes.append(h)
        outlines[iso]=(meshes, [proj_cell(geom_path(d['d'])) for d in districts_data if '-city' not in d['id']])
    base,surfaces,tones=city_surface(base,green,sea,gs,rows,P,world,painted if not __import__('os').environ.get('NOCITY') else {})
    im=base.convert('RGBA') # Sea keeps its texture but no district grid.
    network,d=layer(size); patch,pt=layer(size)
    for iso,(all_shapes,small) in outlines.items():
        # District boundaries are drawn only by the game vector layer.
        for h in all_shapes:
            for pp in parts(h):
                pt.polygon(list(pp.exterior.coords),fill=(63,103,91,25))
                for ring in pp.interiors:pt.polygon(list(ring.coords),fill=(0,0,0,0))
            # No boundaries burned into the art.
    im=Image.alpha_composite(Image.alpha_composite(im,patch),network); di=ImageDraw.Draw(im)
    if world:
        for g0 in gs.values():outline(di,g0,5,(111,105,82,255))
    for g0 in gs.values():outline(di,g0,3 if world else 4,(255,255,255,255))
    art,ad=layer(size); cityrows=[]
    for iso,land in gs.items():
        for i,c in enumerate(rows[iso]['cities'],1):
            x0,y0=pxy(c['lon'],c['lat'],P); r=(13 if c['capital'] else 9) if world else CITY_PATCH_WIDTH/2
            if world:
                other=[math.hypot(x0-pxy(k['lon'],k['lat'],P)[0],y0-pxy(k['lon'],k['lat'],P)[1]) for k in rows[iso]['cities'] if c['id']!=k['id']]; r=min(r,max(5,min(other,default=r*2)*.38))
            else:
                other=[math.hypot(x0-pxy(k['lon'],k['lat'],P)[0],y0-pxy(k['lon'],k['lat'],P)[1]) for k in rows[iso]['cities'] if c['id']!=k['id']]; r=min(r,max(25,min(other,default=r*3)*.41))
            x,y,coast=coast_move(x0,y0,r,land,sea); tone=tones.get(c['id']) or tone_at(x0,y0,r,green,land)
            if c['id'] in surfaces:
                geom=surfaces[c['id']]; safe=geom.buffer(-5 if world else -13)
                anchor=Point(x0,y0)
                if not safe.is_empty and not safe.covers(anchor):x,y=nearest_points(anchor,safe)[1].coords[0]
                elif not geom.covers(anchor):x,y=geom.representative_point().coords[0]
                else:x,y=x0,y0
                rr0=(8 if world else 16) if c['capital'] else (6 if world else 13)
                rr=min(rr0,max(.22,math.sqrt(geom.area)*.19))
                d=ImageDraw.Draw(art)
                d.ellipse((x-rr*1.1,y-rr*.08,x+rr*1.2,y+rr*.8),fill=(34,40,27,96))
                for sc,dy,col,edge in ((1,.2,(133,107,65),(41,48,36)),(.86,0,(207,176,111),(75,69,44)),(.66,-.2,(163,130,75),(75,69,44)),(.49,-.35,(232,208,150),(75,69,44)),(.27,-.60,(103,132,83),(60,78,48))):
                    d.polygon([(x+rr*sc*math.cos(j*math.pi/3),y+rr*dy+.60*rr*sc*math.sin(j*math.pi/3)) for j in range(6)],fill=col+(255,),outline=edge+(255,))
                dot=rr*.30; t0=rr*1.58; dy=t0 if geom.covers(Point(x,y-t0-dot)) else -t0
                d.ellipse((x-dot,y-dy-dot,x+dot,y-dy+dot),fill=(132,229,148,255),outline=(246,242,211,255),width=1)
                r=(9 if world else 45) if c['capital'] else (7 if world else 39)
            else:citypill(art,x,y,r,tone,c['id'])
            cityrows.append((iso,c,i,x,y,r,coast,tone))
    a=np.array(art); keep=raster(g.buffer(1.7 if world else 3),size);a[:,:,3]*=keep.astype(np.uint8)
    im=Image.alpha_composite(im,Image.fromarray(a));di=ImageDraw.Draw(im)
    used=[(x-r*1.1,y-r*1.35,x+r*1.1,y+r*1.09) for iso,c,i,x,y,r,coast,t in cityrows]
    skipped=[]; placements=[]
    for iso,c,i,x,y,r,coast,tone in sorted(cityrows,key=lambda row:not row[1]['capital']):
        if coast:
            u,v=coast; dx,dy=u-x,v-y; n=math.hypot(dx,dy) or 1; s=max(3,r*.17)
            u+=dx/n*s*.7;v+=dy/n*s*.7
            ship(di,u,v,s)
            used.append((u-s-2,v-s-2,u+s+2,v+s+2))
    secondary=[]
    secondary_numbers={"Al Khums":5,"Surt":6,"Kirkuk":7,"Al Hillah":8}
    if world:
        for p in allplaces:
            if p['name'] not in secondary_numbers:continue
            x,y=pxy(p['lon'],p['lat'],P);r=3
            secondary.append((p,x,y,r)); used.append((x-r-2,y-r-2,x+r+2,y+r+2))
            di.ellipse((x-r,y-r,x+r,y+r),fill=(248,244,225,255),outline=(38,58,42,255),width=1)
    for iso,c,i,x,y,r,coast,tone in sorted(cityrows,key=lambda row:(not row[1]['capital'],row[2])):
        # The number after a city name is its level (Cairo 5 ... Halayeb 1), not its
        # position in the list: the index made a 32-district city read as (1).
        p=place_label(di,c,(LEVELS.get(iso,{}) or {}).get(c['nameAr']) or c.get('level') or i,x,y,r,size,used,world)
        if p:placements.append(p)
        else:skipped.append(c['id'])
    for c,x,y,r in secondary:
        p=place_label(di,c,secondary_numbers[c['name']],x,y,r,size,used,world)
        if p:placements.append(p)
        else:skipped.append(c['nameAr'])
    rects=[p[-1] for p in placements]
    assert all(a[2]<=b[0] or b[2]<=a[0] or a[3]<=b[1] or b[3]<=a[1] for i,a in enumerate(rects) for b in rects[i+1:])
    draw_labels(di,placements)
    print('city tones',[(c['nameAr'],t) for iso,c,i,x,y,r,coast,t in cityrows if iso=='EGY'], 'skipped labels',skipped,flush=True)
    return im.convert('RGB'),output

def main():
    global load_geos
    from time import perf_counter
    t=perf_counter(); out=HERE/'build'; out.mkdir(exist_ok=True); rows=cities(); g=load(); load_geos=g; lakes=unary_union(lake_data()).simplify(.001,preserve_topology=True)
    places=json.loads((SRC/'places.json').read_text()); mode=sys.argv[1:]; citygeo=json.loads((HERE/'city-footprints.json').read_text())
    global LEVELS
    LEVELS={}
    for _iso in ROSTER:
        _p=Path('/tmp/game-cell-nodes-preview/src/game/countries')/f'{_iso}.json'
        if _p.exists():
            try: LEVELS[_iso]={c['nameAr']:c.get('level') for c in json.loads(_p.read_text())['cities']}
            except Exception: pass
    if not mode or mode[0]=='world':
        W,H=2880,2380; l,b,r,u=BBOX;kx=W/(r-l);ky=H/(u-b);P=dict(kx=kx,ky=ky,ox=-l*kx,oy=u*ky)
        im=Image.open(out/'world-terrain.webp').convert('RGB'); ca=np.asarray(im).astype(np.int16); sea=(ca[:,:,2]>ca[:,:,0]+20)&(ca[:,:,1]>ca[:,:,0]+10); lakes0=None; green=(ca[:,:,1]>ca[:,:,0]*1.05)&raster(project(unary_union(list(g.values())),P),(W,H))
        mp,cells=decorate(im,sea,lakes0,green,{i:project(x,P) for i,x in g.items()},rows,P,places,True,citygeo)
        pass
        mp.save(out/'world-map.webp',quality=88,method=5)
        (out/'world-districts.json').write_text(json.dumps(cells,separators=(',',':')))
        print('world counts',sum(map(len,cells.values())),{i:len(v) for i,v in cells.items()},round(perf_counter()-t,1),flush=True)
    else:
        for iso in (ROSTER if mode[0]=='all' else [i for i in mode if not i.startswith('-')]):
            W,H=1920,1800; P=rows[iso]['proj'] if iso=='EGY' else fit(g[iso]); active=g[iso]
            frame=box(-P['ox']/P['kx'],(P['oy']-H)/P['ky'],(W-P['ox'])/P['kx'],P['oy']/P['ky']);
            ll=lakes.intersection(frame)
            if '--cached-terrain' in mode:
                im=Image.open(out/f'{iso}-terrain.webp').convert('RGB'); arr=np.asarray(im); ca=arr.astype(np.int16); sea=(ca[:,:,2]>ca[:,:,0]+20)&(ca[:,:,1]>ca[:,:,0]+10); lakes0=None
                green=(ca[:,:,1]>ca[:,:,0]*1.05)&raster(project(active,P),(W,H))
            else:
                im,sea,lakes0,green=bake(P,W,H,active,ll,False,g['EGY'] if iso=='EGY' else None)
                im.save(out/f'{iso}-terrain.webp',quality=86,method=5)
            land=project(active,P); mp,cells=decorate(im,sea,lakes0,green,{iso:land},rows,P,places,False,citygeo)
            mp.save(out/f'{iso}-map.webp',quality=90,method=5)
            pass

            country=rows[iso];country.update(proj=P,outline=[path(p) for p in parts(land)],terrain=f'{iso}-terrain.webp',districts=cells[iso]);
            for c in country['cities']:c.update(dict(zip(('x','y'),pxy(c['lon'],c['lat'],P))))
            (out/f'{iso}.json').write_text(json.dumps(country,ensure_ascii=False,separators=(',',':')))
            print(iso, len(cells[iso]),round(perf_counter()-t,1),flush=True)
if __name__=='__main__':main()
