# Rendus -> webp : halo doux cuit dans l'image, silhouette dans l'alpha.
import sys,glob,os,numpy as np
from PIL import Image,ImageFilter
D=sys.argv[1]
for f in sorted(glob.glob('out/'+(sys.argv[2] if len(sys.argv)>2 else '[hgftrio]-*')+'.png')):
    n=os.path.basename(f)[:-4];im=Image.open(f).convert('RGBA')
    if n[0]=='t': im.convert('RGB').convert('L').convert('RGB').save(f'{D}/{n}.webp',quality=84,method=6);continue
    if n[0]=='r':                                                         # rangs : la grande, et une petite pour l'échelle
        n='h-'+n;bb=im.getchannel('A').point(lambda v:255*(v>40)).getbbox();q=im.crop(bb);q=q.resize((round(q.width*150/q.height),150),Image.LANCZOS);q.save(f'{D}/m{n[1:]}.webp',quality=88,method=6)
    if n.startswith('h-j-'):                                             # jokers : 420 px, remontés pour la petite taille
        im=im.resize((420,420),Image.LANCZOS);n=n[2:]
    a=np.asarray(im).astype(np.float32)/255;rgb=a[...,:3]*a[...,3:];al=a[...,3]
    if n[0]=='i': r_,g_,b_,l_=im.split();im=Image.merge('RGBA',[q.point(lambda v:min(255,round(255*(v/255)**.62*1.12))) for q in (r_,g_,b_)]+[l_]);im.resize((144,144),Image.LANCZOS).save(f'{D}/{n}.webp',quality=90,method=6);continue
    if n[0]=='o': r_,g_,b_,l_=im.split();im=Image.merge('RGBA',[q.point(lambda v:min(255,round(255*(v/255)**.82*1.06))) for q in (r_,g_,b_)]+[l_]);im.resize((360,360),Image.LANCZOS).save(f'{D}/{n}.webp',quality=86,method=6);continue
    if n[0]=='g': im.save(f'{D}/{n}.webp',quality=80,method=6);continue
    if n=='j-torche':                                                     # le faisceau s'éteint avant le bord
        y,x=np.mgrid[0:420,0:420];k=np.clip(np.minimum(np.minimum(x,419-x),np.minimum(y,419-y))/95,0,1);k=np.where(al>.9,1,k*k*(3-2*k));al=al*k;rgb=rgb*k[...,None]
    if n[0]=='j': rgb=np.clip(rgb,0,None);rgb=np.where(al[...,None]>.9,np.clip(rgb**.78*1.12+.035,0,1),rgb)
    elif n=='h-pendule': rgb=rgb*(1-.22*np.clip((rgb.mean(-1,keepdims=True)-.45)/.4,0,1))
    elif n[0]=='h':
        c=np.array([.92,.97,1.])
        if n[2:4]=='r-': m=(rgb*(rgb.max(-1,keepdims=True)>.6)).reshape(-1,3).mean(0);c=m/max(m.max(),1e-4)
        l=rgb.max(-1) if n[2:4]=='r-' else rgb.mean(-1);hi=np.clip((l-.55)/.45,0,1)
        g=0
        for s,k in ((5,.30),(18,.26),(60,.22)): g=g+k*np.asarray(Image.fromarray((hi*255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))).astype(np.float32)/255
        rgb=np.clip(rgb+g[...,None]*c,0,1);al=np.maximum(al,np.clip(g*1.0,0,1))
    out=np.dstack([np.where(al[...,None]>1e-3,rgb/np.maximum(al[...,None],1e-3),0).clip(0,1),al])
    Image.fromarray((out*255).round().astype('uint8'),'RGBA').save(f'{D}/{n}.webp',quality=86,method=6)
print(sum(os.path.getsize(x) for x in glob.glob(D+'/*.webp'))//1024,'Ko',len(glob.glob(D+'/*.webp')))
