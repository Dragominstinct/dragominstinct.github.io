from geography import *
from smoothing import smooth_footprint
from paint import sample,raster
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter,maximum_filter
import hashlib

def city_surface(image,green,sea,gs,rows,P,world,geo_foot):
    W,H=image.size; regions={}; tones={}; im=np.asarray(image).astype(np.float32); C=sample(P,W,H,7)
    urban=gaussian_filter(maximum_filter(C==8,3).astype(np.float32),2.25 if world else 3.2)
    protected=(im[:,:,2]>im[:,:,0]+12)&(im[:,:,1]>im[:,:,0]+12)
    yy,xx=np.ogrid[:H,:W]; noise=gaussian_filter(np.random.default_rng(71).standard_normal((H,W),dtype=np.float32),1.3)*3.6
    build_mask=np.zeros((H,W),dtype=bool)
    buildings=Image.new('RGBA',image.size); dr=ImageDraw.Draw(buildings)
    for iso,land in gs.items():
        for c in rows[iso]['cities']:
            ident=c['id']; obj=geo_foot.get(ident)
            if not obj:continue
            geom=obj['surface'] if 'surface' in obj else project(shape(obj['geometry']),P).intersection(land).buffer(0)
            if 'surface' not in obj and not geom.is_empty:
                unit=abs(P['kx'])/140
                tol=min(3.05*unit,(geom.area/np.pi)**.5*.096)
                geom=smooth_footprint(geom,land,max(.25,tol))
            if geom.is_empty:continue
            regions[ident]=geom
            x,y=pxy(c['lon'],c['lat'],P); m=raster(geom,image.size); mm=m&~protected; build_mask|=mm
            R=max(5,(geom.area/np.pi)**.5);rad=max(5,min(27,R*.7)); near=(xx-x)**2+(yy-y)**2<rad**2
            denom=near.sum(); forte=(near&green).sum()/max(1,denom); whole=(m&green).sum()/max(1,m.sum()); isgreen=obj.get('tone')=='green' if obj.get('tone') else (forte>.26 or whole>.56); tones[ident]='green' if isgreen else 'sand'
            color_id=int(ident.rsplit('c',1)[-1])
            dark=np.array([57+color_id%3*3,96+color_id%4*4,60+color_id%3*4] if isgreen else [154+color_id%3*9,118+color_id%4*6,77+color_id%4*4]);
            # Dark dense core; lighter outskirts retain desert, farmland and mountain relief.
            core=urban[mm]; t=.18+core*.53
            if isgreen:
                # Farmland can stay green, desert stays warm even in a Nile city's territory.
                signal=green[mm]|(core>.18)
                mix=np.where(signal[:,None],dark[None,:],np.array([182+color_id%3*8,158+color_id%4*5,111+color_id%3*6]))
            else:mix=dark[None,:]
            if obj.get('urban_core_only'):
                R0=max(2,1.85*(geom.area/np.pi)**.5)
                falloff=np.clip(1-((xx-x)**2+(yy-y)**2)**.5/R0,0,1)
                t=falloff[mm]**.84*.60
                mix=np.array([39,65,56]) if isgreen else np.array([86,68,51])
            elif obj.get('solid_city'):
                t=.61+core*.22
                sand_palette=np.array([143+color_id%3*11,111+color_id%4*7,77+color_id%3*7])
                mix=np.where(green[mm][:,None], np.array([65,110,66]),sand_palette) if isgreen else sand_palette[None,:]
            elif ident=='EGY-c2': t=.56+core*.24
            im[mm]=im[mm]*(1-t[:,None])+mix*t[:,None]+noise[mm,None]
            lo,b,hi,t=geom.bounds; prng=np.random.default_rng(int.from_bytes(hashlib.sha256(ident.encode()).digest()[:4],'big'))
            step=4 if geom.area<16000 else (5 if geom.area<90000 else 6)
            # Blocks, not dots: fill each street cell with a solid mass whose size,
            # offset and orientation vary, and leave the gaps between cells as streets.
            for v in range(max(0,round(b)),min(H,round(t)+1),step):
                for u in range(max(0,round(lo)),min(W,round(hi)+1),step):
                    if not mm[v,u]:continue
                    density=float(urban[v,u]); prob=.52+.46*min(1,density*1.9)
                    if obj.get('urban_core_only'):prob=float(falloff[v,u])**.74*(.78+.21*min(1,density*1.75))
                    elif obj.get('solid_city'):prob=.30+.62*min(1,density*1.75)
                    elif ident=='EGY-c2':prob=.40+.55*min(1,density*1.75)
                    if prng.random()>prob:continue
                    ww=int(prng.integers(max(2,step-2),max(3,step))); hh=int(prng.integers(max(2,step-2),max(3,step)))
                    q=u+int(prng.integers(0,max(1,step-ww))); a=v+int(prng.integers(0,max(1,step-hh)))
                    q2=min(q+ww-1,W-1); a2=min(a+hh-1,H-1)
                    if not mm[min(a2,H-1),min(q2,W-1)]:continue
                    dense=density>.20
                    # Colour from the ground it stands on: the block takes the hue of the
                    # terrain under it, darkened into roof mass, so Nile cities read green,
                    # desert cities sand and snowy ground stays pale.
                    base=im[v,u].astype(np.float32)
                    # Same colour family as the ground, but clearly darker and more
                    # saturated, so the city separates from its landscape at a glance.
                    shade=.46 if dense else .58
                    if obj.get('urban_core_only'):shade=.40
                    elif obj.get('solid_city'):shade=.50
                    elif ident=='EGY-c2':shade=.48
                    roof=base*shade
                    lum=float(roof.mean())
                    roof=np.clip(lum+(roof-lum)*1.60,0,255)
                    tall=prng.random()<.22
                    roof=roof*(1.06 if tall else 1.0)
                    lit=np.clip(roof*1.20+16,0,255); dark=np.clip(roof*.62,0,255)
                    if not world:
                        dr.rectangle((min(q2+1,W-1),min(a2+1,H-1),min(q2+1+(1 if tall else 0),W-1),min(a2+1+(1 if tall else 0),H-1)),fill=tuple(int(x) for x in dark)+(255,))
                    dr.rectangle((q,a,q2,a2),fill=tuple(int(x) for x in roof)+(255,))
                    if not world:
                        # One light direction for every city: lit on the top and left edges,
                        # shadow on the bottom and right, so the mass reads as buildings.
                        dr.line((q,a,q2,a),fill=tuple(int(x) for x in lit)+(255,))
                        dr.line((q,a,q,a2),fill=tuple(int(x) for x in lit)+(255,))
                        dr.line((q,a2,q2,a2),fill=tuple(int(x) for x in dark)+(255,))
                        dr.line((q2,a,q2,a2),fill=tuple(int(x) for x in dark)+(255,))
                        if tall and q2-q>1 and a2-a>1:
                            dr.rectangle((q+1,a+1,min(q2-1,q+2),min(a2-1,a+1)),fill=tuple(int(x) for x in lit)+(255,))
    layer=np.array(buildings);layer[:,:,3]=np.where(build_mask,layer[:,:,3],0); final=Image.alpha_composite(Image.fromarray(np.clip(im,0,255).astype(np.uint8)).convert('RGBA'),Image.fromarray(layer)).convert('RGB')
    return final,regions,tones
