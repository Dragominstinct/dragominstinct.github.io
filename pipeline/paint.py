from pathlib import Path
import json, math
import numpy as np
import shapefile
from PIL import Image, ImageFilter, ImageDraw
from shapely.geometry import shape, box
from shapely.ops import unary_union
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter, minimum_filter, median_filter, map_coordinates
from geography import parts,project,pxy,HERE
from tiles import merc,lng,tile
MAP={(191,191,189):0,(240,185,103):1,(255,213,0):2,(250,239,115):3,(245,222,179):4,(49,204,49):5,(33,138,33):5,(152,204,49):5,(141,186,141):6,(150,250,150):6,(218,235,157):6,(134,202,227):7,(71,131,181):7,(255,0,0):8,(186,141,141):9,(153,147,86):10}
PAL=np.array([(228,211,166),(222,197,145),(219,216,150),(211,210,144),(116,176,74),(109,156,81),(145,183,87),(66,132,172),(202,202,194),(154,194,144),(192,194,140)],dtype=np.float32)

def raster(g,size):
    im=Image.new('L',size,0); dr=ImageDraw.Draw(im)
    for p in parts(g):
        dr.polygon(list(p.exterior.coords),fill=255)
        for ring in p.interiors:dr.polygon(list(ring.coords),fill=0)
    return np.asarray(im)>0

def sample(P,w,h,z):
    lon=(np.arange(w)+.5-P['ox'])/P['kx']; lat=(P['oy']-np.arange(h)-.5)/P['ky']
    xx=(lon+180)/360*2**z*256; yy=(1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*2**z*256
    x0,x1=int(min(xx)//256),int(max(xx)//256);y0,y1=int(min(yy)//256),int(max(yy)//256)
    a=np.empty(((y1-y0+1)*256,(x1-x0+1)*256),dtype=np.float32 if z==8 else np.uint8)
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            rgb=np.asarray(Image.open(tile(z,x,y)).convert('RGB'))
            if z==8:
                b=rgb[:,:,0].astype(np.float32)*256+rgb[:,:,1]+rgb[:,:,2]/256.-32768
            else:
                b=np.zeros((256,256),np.uint8)
                for k,v in MAP.items():b[np.all(rgb==k,axis=-1)]=v
            a[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=b
    xx=xx-x0*256; yy=yy-y0*256
    if z==7:return a[yy.astype(int)[:,None],xx.astype(int)[None,:]]
    ix=np.clip(xx.astype(int),0,a.shape[1]-2); iy=np.clip(yy.astype(int),0,a.shape[0]-2)
    fx=(xx-ix).astype(np.float32)[None,:]; fy=(yy-iy).astype(np.float32)[:,None]
    return (a[iy[:,None],ix]*(1-fx)+a[iy[:,None],ix+1]*fx)*(1-fy)+(a[iy[:,None]+1,ix]*(1-fx)+a[iy[:,None]+1,ix+1]*fx)*fy

def texture(w,h,rng,scale):
    n=np.asarray(Image.fromarray((rng.random((max(2,h//scale+2),max(2,w//scale+2)))*255).astype(np.uint8)).resize((w,h),Image.Resampling.BICUBIC),dtype=np.float32)
    return (n-n.mean())/max(n.std(),1)

def lake_data():
    r=shapefile.Reader('/tmp/bake/ne_10m_lakes.shp',encodingErrors='ignore'); out=[]
    for sr in r.iterShapeRecords():
        l,b,x,t=sr.shape.bbox
        if l<65 and x>8 and b<44 and t>-3:
            g=shape(sr.shape.__geo_interface__).buffer(0)
            if not g.is_empty:out.append(g)
    return out

def rivers():
    r=shapefile.Reader('/tmp/bake/ne_10m_rivers_lake_centerlines.shp',encodingErrors='ignore')
    for sr in r.iterShapeRecords():
        l,b,x,t=sr.shape.bbox
        if l<65 and x>8 and b<44 and t>-3:
            name=sr.record['name_en'] or sr.record['name'] or ''
            if name in ('Nile','Blue Nile','White Nile','Tigris','Euphrates','Jordan','Shatt al Arab') or (name and sr.record['scalerank']<=5):
                yield shape(sr.shape.__geo_interface__), name, sr.record['scalerank']

def bake(P,w,h,active,lakegeo,world=False,egypt=None):
    rng=np.random.default_rng(11); size=(w,h); S=w/(2880 if world else 1920)
    C=sample(P,w,h,7); E=sample(P,w,h,8)
    inside=raster(project(active,P),size)
    sea=(C==7)&~inside
    lakes=raster(project(lakegeo,P),size) & (inside | (C==7))
    land=~(sea|lakes)
    img=PAL[C].copy(); img[sea|lakes]=PAL[7]; img[(C==7)&land]=PAL[0]
    n=texture(w,h,rng,max(4,int(20*S)))*5+texture(w,h,rng,max(2,int(6*S)))*2
    img+=n[...,None]
    # Match Egypt's shaded rock palette. Keep truly vegetated highlands visible.
    rough=gaussian_filter(np.abs(E-gaussian_filter(E,max(2.5,5*S))),max(1.6,2.5*S))
    m=(gaussian_filter(((E>=600)&((rough>13)|(E>=1750))).astype(np.float32),max(1.2,3*S))>.43)&land
    forest=(C==5); crops=((C==4)|(C==6)) & land
    local_relief=E-gaussian_filter(E,max(3,12*S)); shade=np.clip(local_relief/38,-10,10)
    selected=m&~forest&~crops
    img[selected]=img[selected]*.22+np.array([122,108,86])*.78
    img[m&forest]=img[m&forest]*.88+np.array([122,108,86])*.12
    s=max(1,round(3*S)); shift=np.zeros_like(m);shift[s:,s:]=m[:-s,:-s]
    img[selected&~shift]=[166,152,126]
    shift[:]=False;shift[:-s,-s:]=False;shift[:-s,:-s]=m[s:,s:]
    img[selected&~shift]*=.85
    img[land]+=shade[land,None]
    mt=texture(w,h,rng,max(2,int(4*S)))*6
    img[selected]+=mt[selected,None]
    crops=maximum_filter(crops,size=3 if world else 5)&land
    edge=crops&~minimum_filter(crops,size=3)
    img[crops]=img[crops]*.18+PAL[4]*.82
    img[edge]=img[edge]*.5+np.array([76,124,52])*.5
    ys,xs=np.nonzero(crops); p=rng.random(len(ys))<.055; img[ys[p],xs[p]]=[84,136,56]
    neutral=land&~inside
    img[neutral]=img[neutral]*.12+np.array([231,222,199])*.88
    ys,xs=np.nonzero(sea); p=rng.random(len(ys))<.0016
    for y,x in zip(ys[p],xs[p]):
        L=int(rng.integers(4,10)*max(.7,S));img[y,x:x+L]=[118,172,200]
        if y+1<h and sea[y+1,x]:img[y+1,x:x+L]=[92,152,186]
    im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)); mask=Image.fromarray(inside.astype(np.uint8)*255)
    rv=Image.new('RGBA',size); dr=ImageDraw.Draw(rv)
    F=3 if not world else 1
    if F>1: rv=Image.new('RGBA',(w*F,h*F));dr=ImageDraw.Draw(rv)
    for line,name,rank in rivers():
        gg=project(line,P).intersection(box(-8,-8,w+8,h+8)); ismajor=name in ('Nile','Blue Nile','White Nile','Tigris','Euphrates','Jordan','Shatt al Arab')
        if gg.is_empty:continue
        rw=(3.8 if ismajor else 2.1)*max(.8,S) if world else (5.5 if ismajor else 3)
        for width,color in [(rw+2,(46,104,152,255)),(rw,(70,142,196,255))]:
            for p in parts(gg.simplify(.45).buffer(width/2,cap_style=1,join_style=1)):
                dr.polygon([(x*F,y*F) for x,y in p.exterior.coords],fill=color)
    if F>1:rv=rv.resize(size,Image.Resampling.LANCZOS)
    a=np.array(rv);a[:,:,3]=np.where(inside,a[:,:,3],0);im=Image.alpha_composite(im.convert('RGBA'),Image.fromarray(a)).convert('RGB')
    green=(crops|forest)&inside
    if egypt:
        old=Image.open('/tmp/art/base.png'); gmask=Image.fromarray(np.load('/tmp/art/green.npy').astype(np.uint8)*255)
        ep=json.load(open('/tmp/game/src/game/countries/EGY.json'))['proj']
        kx=ep['kx']/P['kx'];ky=ep['ky']/P['ky']; aff=(kx,0,ep['ox']-P['ox']*kx,0,ky,ep['oy']-P['oy']*ky)
        em=raster(project(egypt,P),size)
        approved=old.transform(size,Image.Transform.AFFINE,aff,Image.Resampling.BICUBIC)
        # Preserve approved Egyptian paint in the interior, but cross-fade at the national
        # boundary in the shared region map. The separate country map still uses the hard clip.
        alpha=(np.clip(distance_transform_edt(em)/33,0,1)*255).astype(np.uint8) if world else em.astype(np.uint8)*255
        im.paste(approved,mask=Image.fromarray(alpha))
        green[em]=np.asarray(gmask.transform(size,Image.Transform.AFFINE,aff,Image.Resampling.NEAREST))[em]>100
    return im,sea,lakes,green
