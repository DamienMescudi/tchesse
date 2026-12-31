# Combien de temps un joueur réfléchit : dépend du moment, de la pendule, du niveau et de l'évidence du coup.
import sys,torch,numpy as np
from commun import *
def entrees(X,C,r,L,h):
    """X traits du coup joué ; L log-chances de tous les coups."""
    p=L.exp();e=-(p*L.clamp_min(-20)).sum(1);return torch.cat([C,((r-1300)/600)[:,None],e[:,None],p.max(1).values[:,None],L.gather(1,h[:,None]).clamp_min(-9)],1)
class Temps(torch.nn.Module):
    def __init__(s,F,K):
        super().__init__();s.t1=torch.nn.Linear(F+K+4,48);s.t2=torch.nn.Linear(48,2);s.register_buffer('mu',torch.zeros(F+K+4));s.register_buffer('sd',torch.ones(F+K+4))
    def forward(s,V):
        z=s.t2(torch.nn.functional.gelu(s.t1((V-s.mu)/s.sd),approximate='tanh'));return z[:,0],z[:,1].clamp(-2,1)
if __name__=='__main__':
    src,inst,ref,out=sys.argv[1:5];D=charge(src,inst);F=len(D['noms']);net=Bot(F,len(D['ctx'])).to(dev);net.load_state_dict(torch.load(ref,weights_only=True)['etat']);net.eval()
    ok=torch.tensor([i for i,t in enumerate(D['t']) if t is not None and t<300]);T=torch.tensor([0. if t is None else t for t in D['t']]);V=[];Y=[]
    with torch.no_grad():
        for k in range(0,len(ok),4096):
            q=ok[k:k+4096];X,C,r,m,h=lot(D,q);L=logp(net,X,C,r,m);V.append(torch.cat([X[torch.arange(len(q),device=dev),h],entrees(X,C,r,L,h)],1));Y.append(torch.log(T[q]+.5).to(dev))
    V,Y=torch.cat(V),torch.cat(Y);n=len(Y);p=torch.randperm(n,generator=torch.Generator().manual_seed(1));tr,va=p[n//10:].to(dev),p[:n//10].to(dev);t=Temps(F,len(D['ctx'])).to(dev);t.mu[:]=V.mean(0);t.sd[:]=V.std(0).clamp_min(.02);o=torch.optim.AdamW(t.parameters(),2e-3,weight_decay=.05);per=lambda i:(lambda m,s:(s+.5*((Y[i]-m)/s.exp())**2).mean())(*t(V[i]))
    best=9;st=None
    for ep in range(80):
        q=tr[torch.randperm(len(tr),device=dev)]
        for k in range(0,len(q),1024):o.zero_grad();per(q[k:k+1024]).backward();o.step()
        with torch.no_grad():v=float(per(va))
        if v<best:best,st=v,{a:b.clone() for a,b in t.state_dict().items()}
    t.load_state_dict(st);torch.save({'etat':st},out);
    with torch.no_grad():m,s=t(V[va]);print(n,'temps, écart',round(best,3),'naïf',round(float((Y[va].std().log()+.5)),3),'corrélation',round(float(torch.corrcoef(torch.stack([m,Y[va]]))[0,1]),3),'médiane vraie',round(float(Y[va].exp().median()-.5),1),'bot',round(float((m+s.exp()*torch.randn_like(m)).exp().median()-.5),1))
