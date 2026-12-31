import torch,numpy as np,time,sys,math
from torch import nn
F=torch.nn.functional
class Bloc(nn.Module):
    def __init__(s,c,k):super().__init__();s.a=nn.Conv2d(c,c,3,padding=1,bias=False);s.b=nn.Conv2d(c,c,3,padding=1,bias=False);s.n1=nn.GroupNorm(1,c);s.n2=nn.GroupNorm(1,c);s.f=nn.Linear(k,2*c)
    def forward(s,x,q):
        g,d=s.f(q)[:,:,None,None].chunk(2,1);y=F.relu(s.n1(s.a(x)));y=s.n2(s.b(y))*(1+g)+d;return F.relu(x+y)
class Instinct(nn.Module):
    def __init__(s,c=64,n=6,k=32,d=48):
        super().__init__();s.cfg=(c,n,k,d);s.piece=nn.Embedding(13,c);s.case=nn.Parameter(torch.randn(64,c)*.02);s.marq=nn.Parameter(torch.randn(5,c)*.02);s.roq=nn.Linear(4,c);s.q=nn.Sequential(nn.Linear(4,k),nn.ReLU(),nn.Linear(k,k),nn.ReLU());s.e=nn.Conv2d(c,c,3,padding=1);s.bl=nn.ModuleList([Bloc(c,k) for _ in range(n)]);s.de=nn.Linear(c,d);s.vers=nn.Linear(c,d);s.biais=nn.Parameter(torch.zeros(64,64))
    def forward(s,B,ext,q):
        x=s.piece(B)+s.case+s.roq(ext['roq'])[:,None]
        x=x+torch.nn.functional.one_hot(ext['m'].clamp(max=64),65)[:,:,:64].to(x.dtype).transpose(1,2)@s.marq
        q=s.q(q);x=F.relu(s.e(x.transpose(1,2).reshape(len(B),-1,8,8)))
        for b in s.bl:x=b(x,q)
        x=x.flatten(2).transpose(1,2);return (s.de(x)@s.vers(x).transpose(1,2)/math.sqrt(s.cfg[3])+s.biais).flatten(1)
def decode(R):
    B=R[:,:64].long();c=R[:,64].long();roq=torch.stack([(c>>k)&1 for k in range(4)],1).float();m=torch.stack([R[:,65],R[:,66],R[:,67],R[:,68],R[:,69]],1).long()
    u=lambda k:R[:,k].long()+256*R[:,k+1].long();r=u(72).float();q=torch.stack([(r-1300)/600,((r-1300)/600)**2,R[:,74].float()/100,(u(76).float().clamp(max=600)/600)],1);return B,{'roq':roq,'m':m},q,u(70)
if __name__=='__main__':
    src,out,mn=sys.argv[1],sys.argv[2],float(sys.argv[3]);c,n=(int(sys.argv[4]),int(sys.argv[5])) if len(sys.argv)>5 else (64,6)
    A=torch.from_numpy(np.fromfile(src,np.uint8).reshape(-1,80)).cuda();va=A[A[:,75]==1][:60000];tr=A[A[:,75]>1];print(len(tr),'positions',flush=True)
    LOT=int(sys.argv[6]) if len(sys.argv)>6 else 2048;net=Instinct(c,n).cuda().to(memory_format=torch.channels_last);print(sum(p.numel() for p in net.parameters()),'poids');lr=2e-3*(LOT/2048)**.5;opt=torch.optim.AdamW(net.parameters(),lr,weight_decay=.02);t0=time.time();T=mn*60;k=0;ema={a:b.clone() for a,b in net.state_dict().items()};last=0
    def eva():
        s={a:b.clone() for a,b in net.state_dict().items()};net.load_state_dict(ema);net.eval();z=[];
        with torch.no_grad(),torch.autocast('cuda',torch.bfloat16):
            for i in range(0,len(va),4096):
                B,e,q,y=decode(va[i:i+4096]);l=net(B,e,q).float();z.append(torch.stack([F.cross_entropy(l,y,reduction='none'),(l.argmax(1)==y).float(),q[:,0]*600+1300],1))
        net.load_state_dict(s);net.train();return torch.cat(z)
    while (t:=time.time()-t0)<T:
        for g in opt.param_groups:g['lr']=lr*min(1,(k+1)/500)*(.02+.98*.5*(1+math.cos(math.pi*min(1,t/T))))
        B,e,q,y=decode(tr[torch.randint(len(tr),(LOT,),device='cuda')])
        with torch.autocast('cuda',torch.bfloat16):l=net(B,e,q)
        z=F.cross_entropy(l.float(),y);opt.zero_grad();z.backward();nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step();k+=1
        if k%10==0:
            f=min(.99,k/(k+200))
            for a,b in net.state_dict().items():ema[a].lerp_(b,1-f) if b.is_floating_point() else ema[a].copy_(b)
        if t-last>T/12:last=t;v=eva();print(f'{t/60:.1f} min, {k} pas, surprise {v[:,0].mean():.4f}, devine {v[:,1].mean()*100:.1f} %',flush=True)
    v=eva();torch.save({'etat':ema,'cfg':(c,n)},out);print('FIN surprise %.4f devine %.1f %%'%(v[:,0].mean(),v[:,1].mean()*100),{b:round(float(v[(v[:,2]-b).abs()<=100][:,1].mean())*100,1) for b in range(400,2201,200)})
