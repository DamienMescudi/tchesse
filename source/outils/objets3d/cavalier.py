# Cavalier de la même famille que les pièces tournées : fût fin, tête petite, plans lisses.
import numpy as np, torch, cv2, trimesh, sys
from skimage import measure
from scipy.interpolate import splprep, splev
dev='cuda';H=0.2
x0,x1,y0,y1,z0,z1=-22,28,-16,16,12,104
xs=torch.arange(x0,x1,H,device=dev);ys=torch.arange(y0,y1,H,device=dev);zs=torch.arange(z0,z1,H,device=dev)
S=10
def courbe(P,n=1600,s=0):
    tck,_=splprep(np.array(P,float).T,s=s,k=3);return np.array(splev(np.linspace(0,1,n),tck)).T
# avant : poitrail, gorge, ganache, menton, lèvre, nez, chanfrein, front (arêtes vives aux points doublés entre deux courbes)
A=courbe([(9.2,13),(8.6,18),(9.0,26),(10.4,34),(10.6,41),(8.6,48.5),(5.2,55.5),(3.2,61.2),(3.4,64.6)],500)
B=courbe([(3.4,64.6),(6.4,64.5),(10.0,62.9),(13.3,60.9),(15.6,60.2)],260)
C=courbe([(15.6,60.2),(17.4,60.5),(18.6,61.6),(20.2,62.6),(21.4,64.6),(21.6,67.2),(20.8,70.0),(18.6,73.8),(14.8,79.6),(11.2,85.0),(8.4,88.6)],600)
D_=courbe([(8.4,88.6),(4.6,90.2),(0.2,89.6),(-5.2,86.4),(-9.8,80.4),(-12.6,72.4),(-13.4,62.8),(-12.4,52),(-10.4,41),(-9.0,30),(-8.8,20),(-9.2,13)],900)
C0=np.vstack([A,B,C,D_])
def mask(poly):
    m=np.zeros((int((z1-z0)*S),int((x1-x0)*S)),np.uint8)
    cv2.fillPoly(m,[np.stack([(poly[:,0]-x0)*S,(poly[:,1]-z0)*S],1).round().astype(np.int32)],255);return m
m=mask(np.vstack([C0,[(-9.2,0),(9.2,0)]]))
d=(cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5))/S
d=cv2.GaussianBlur(d,(0,0),2.0)
gx=((xs-x0)*S).long().clamp(0,d.shape[1]-1);gz=((zs-z0)*S).long().clamp(0,d.shape[0]-1)
D=torch.tensor(d,device=dev,dtype=torch.float32)[gz][:,gx]
X=xs[None,:].expand(len(zs),-1);Z=zs[:,None].expand(-1,len(xs))
pts=torch.stack([X.reshape(-1),Z.reshape(-1)],1)
def sm(a,b,v): t=((v-a)/(b-a)).clamp(0,1);return t*t*(3-2*t)
def dcourbe(c):
    c=torch.tensor(c,device=dev,dtype=torch.float32);return torch.cat([torch.cdist(q,c).min(1)[0] for q in pts.split(40000)]).view_as(X)
def cote(c):   # >0 d'un côté de la courbe
    c=torch.tensor(c,device=dev,dtype=torch.float32);out=[]
    for q in pts.split(40000):
        j=torch.cdist(q,c).min(1)[1].clamp(1,len(c)-2);t=c[j+1]-c[j-1];w=q-c[j];out.append(t[:,0]*w[:,1]-t[:,1]*w[:,0])
    return torch.cat(out).view_as(X)
# demi-épaisseur : ronde au pied (comme un fût), qui s'affine vers la tête
T=9.2-1.9*sm(14,46,Z)-0.5*sm(50,62,Z)+0.35*sm(66,76,Z)-2.3*sm(9,21,X)*sm(58,62,Z)
# ganache : un seul grand plan arrondi, coupé net par une ligne de mâchoire
g=courbe([(3.0,64.4),(-0.6,67.4),(-1.9,71.6),(-0.4,76.2),(3.4,79.4)],240)
gd,gs=dcourbe(g),cote(g)
jr=torch.sqrt((X-5.4)**2+(Z-71.2)**2)
T=T+1.35*(1-(jr/8.6)**2).clamp(min=0)**0.55
# crinière : une crête nette le long du dos, avec un seul biseau
cr=courbe([(6.8,87.4),(1.0,85.8),(-4.2,81.4),(-7.6,74.0),(-8.6,64),(-7.9,53),(-6.4,42),(-5.6,32),(-6.6,24),(-10.5,19)],700)
cd,cs=dcourbe(cr),cote(cr)
arr=(cs<0).float() if cs[int((60-z0)/H),int((-12-x0)/H)]<0 else (cs>0).float()
T=T+arr*(0.95*sm(0.0,0.55,cd)-0.16*cd.clamp(max=6))
R=9.4-1.6*sm(56,66,Z)-1.6*sm(12,20,X)*sm(56,62,Z)
e=(1-D/R).clamp(min=0)
Y=ys[:,None,None]
F=(e[None]**2.0+(Y.abs()/T[None])**2.05)-1
def ell(cx,cy,cz,rx,ry,rz,rot=0.):
    c,s=np.cos(rot),np.sin(rot);dx,dz=X[None]-cx,Z[None]-cz
    return torch.sqrt(((dx*c+dz*s)/rx)**2+((Y.abs()-cy)/ry)**2+((-dx*s+dz*c)/rz)**2)-1
def smin(a,b,k): h=(0.5+0.5*(b-a)/k).clamp(0,1);return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
# œil : une amande creusée ; naseau : une virgule ; bouche : un trait
F=smax(F,-ell(11.2,6.9,77.6,2.5,1.5,0.95,-0.62)*0.6,0.05)
F=smax(F,-ell(19.6,4.4,65.6,1.5,1.5,0.72,-1.0)*0.6,0.05)
b=courbe([(18.9,61.9),(16.2,63.0),(13.2,64.6),(11.0,66.4)],160);bd=dcourbe(b)
F=smax(F,(0.42-bd)[None]*0.9-0.30*(3.4-Y.abs()).clamp(min=0),0.05)
# oreilles : deux lames, dans le prolongement de la crête
t=((Z-85.0)/14.0).clamp(0,1);cx=3.4-1.6*t+2.6*t*t;w=4.3*((1-t).clamp(min=0)**0.7)*(0.7+0.9*t).clamp(max=1)+0.04;cy=2.9+0.7*t
o=torch.sqrt(((X-cx)/w)[None]**2+((Y.abs()-cy)/(w*0.56)[None])**2)-1
o=torch.maximum(o,torch.maximum((84.4-Z)/3,(Z-99)/3)[None])
o=smax(o,-torch.maximum(torch.sqrt(((X-(cx+w*0.95))/(w*0.7))[None]**2+((Y.abs()-cy-0.15)/(w*0.34)[None])**2)-1,((88.4-Z)/2)[None]),0.1)
F=smin(F,o,0.14)
F=torch.maximum(F,((12.8-Z)/3)[None])
V=F.clamp(-1.5,1.5)[None,None];k=torch.tensor([1,4,6,4,1.],device=dev);k/=k.sum()
for ax in range(3):
    sh=[1]*5;sh[2+ax]=5;pad=[0,0,0];pad[ax]=2;V=torch.nn.functional.conv3d(V,k.view(sh),padding=pad)
V=np.pad(V[0,0].cpu().numpy(),1,constant_values=1.5)
v,f,_,_=measure.marching_cubes(V,0);v=(v-1)*H;v=np.stack([v[:,2]+x0,v[:,0]+y0,v[:,1]+z0],1)
me=trimesh.Trimesh(v,f[:,::-1],process=True);me=max(me.split(only_watertight=False),key=lambda q:len(q.faces))
trimesh.smoothing.filter_taubin(me,iterations=16)
if me.volume<0: me.invert()
me.export('mesh/tete.ply');print(len(me.vertices),me.bounds.round(1).tolist())
