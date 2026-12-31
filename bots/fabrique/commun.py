import json,os,numpy as np,torch
from instinct import Instinct,decode
dev='cuda'
def charge(p,inst):
    M=json.load(open(p+'.json'));F=len(M['noms']);K=len(M['ctx']);X=np.fromfile(p+'.X',np.float32).reshape(-1,F);C=np.fromfile(p+'.C',np.float32).reshape(-1,K);B=np.fromfile(p+'.B',np.uint8).reshape(-1,80);U=np.fromfile(p+'.U',np.uint16).astype(np.int64)
    n=np.array(M['n']);o=np.concatenate([[0],np.cumsum(n)[:-1]]);P=torch.load(inst,weights_only=True);net=Instinct(*P['cfg']).to(dev);net.load_state_dict(P['etat']);net.eval()
    L=np.empty(len(U),np.float32);nt,ot,Ut=torch.tensor(n),torch.tensor(o),torch.tensor(U)
    with torch.no_grad(),torch.autocast('cuda',torch.bfloat16):
        for a in range(0,len(n),2048):
            idx=torch.arange(a,min(a+2048,len(n)));m=int(nt[idx].max());pos=torch.arange(m)[None]+ot[idx][:,None];mask=torch.arange(m)[None]<nt[idx][:,None];pos=torch.where(mask,pos,torch.zeros_like(pos));b,e,q,_=decode(torch.from_numpy(B[a:a+2048]).to(dev));l=net(b,e,q).float().gather(1,Ut[pos].to(dev)).masked_fill(~mask.to(dev),-1e9);l=torch.log_softmax(l,1).clamp_min(-12).cpu();L[pos[mask].numpy()]=l[mask].numpy()
    G=lambda v:v.to(dev)
    return dict(M=M,noms=M['noms']+['instinct'],ctx=M['ctx'],X=G(torch.tensor(np.concatenate([X,L[:,None]],1))),C=G(torch.tensor(C)),n=G(nt),o=G(ot),h=G(torch.tensor(M['h'])),r=G(torch.tensor(M['r'],dtype=torch.float32)),b=np.array(M['b']),j=np.array(M['j']),g=np.array(M['g']),i=np.array(M['i']),t=M['t'])
def lot(D,idx):
    idx=idx.to(dev);n=D['n'][idx];m=int(n.max());a=torch.arange(m,device=dev)[None];mask=a<n[:,None];pos=torch.where(mask,a+D['o'][idx][:,None],0)
    return D['X'][pos],D['C'][idx],D['r'][idx],mask,D['h'][idx]
class Bot(torch.nn.Module):
    """La réflexion : un tout petit réseau, assez léger pour tourner dans le logiciel."""
    def __init__(s,F,K,a=96,b=48):
        super().__init__();L=torch.nn.Linear;s.l1=L(F+K+2,a);s.l2=L(a,b);s.l3=L(b,1);s.lin=L(F,1,bias=False);torch.nn.init.zeros_(s.lin.weight)
        s.register_buffer('mu',torch.zeros(F));s.register_buffer('sd',torch.ones(F));s.p=torch.nn.Dropout(.05)
    def forward(s,X,C,r):
        Z=(X-s.mu)/s.sd;q=((r-1300)/600)[:,None,None].expand(-1,X.shape[1],1);c=C[:,None].expand(-1,X.shape[1],-1)
        z=torch.cat([Z,c,q,q*q],-1);g=lambda v:torch.nn.functional.gelu(v,approximate='tanh');return (s.l3(g(s.l2(s.p(g(s.l1(z))))))+s.lin(Z)).squeeze(-1)
def logp(net,X,C,r,mask,t=1.):return torch.log_softmax((net(X,C,r)/t).masked_fill(~mask,-1e9),-1)
@torch.no_grad()
def juge(net,D,idx,t=None,modele=None):
    """Par position : coup deviné, surprise, puis profil d'erreurs du bot face à celui des humains."""
    net.eval();N=D['noms'];p10=N.index('perte10');en=N.index('pendApres');R=[]
    for k in range(0,len(idx),4096):
        X,C,r,m,h=lot(D,idx[k:k+4096]);L=logp(net,X,C,r,m,1. if t is None else t(r)[:,None]) if modele is None else modele(X,m);P=L.exp();l=X[...,p10];hl=l.gather(1,h[:,None])[:,0];pn=X[...,en]
        c=[(L.argmax(1)==h).float(),-L.gather(1,h[:,None])[:,0],(l.masked_fill(~m,9).argmin(1)==h).float(),(P*l).sum(1),hl]
        for s in(.1,.2,.3):c+=[(P*(l>s)).sum(1),(hl>s).float()]
        R.append(torch.stack(c+[(P*(pn>.3)).sum(1),(pn.gather(1,h[:,None])[:,0]>.3).float()],1).cpu())
    return torch.cat(R).numpy()
COL=['devine','surprise','stockfish','perte bot','perte hum','>10 bot','>10 hum','>20 bot','>20 hum','>30 bot','>30 hum','laisse bot','laisse hum']
def tableau(R,b):
    print('niveau  '+' '.join(f'{c:>10}' for c in COL))
    for x in sorted(set(b)):v=R[b==x].mean(0);print(f'{x:>6}  '+' '.join(f'{(a if i==1 else a*100):>10.2f}' for i,a in enumerate(v)),(b==x).sum())
    v=R.mean(0);print('  tous  '+' '.join(f'{(a if i==1 else a*100):>10.2f}' for i,a in enumerate(v)))
