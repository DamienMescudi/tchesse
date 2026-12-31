import sys,time,torch,numpy as np
from commun import *
src,inst,out,minutes=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]);D=charge(src,inst);torch.manual_seed(1);part=D['j']%10
tr=torch.tensor(np.where(part>=2)[0]);va=torch.tensor(np.where(part==1)[0]);print(len(tr),'apprentissage',len(va),'contrôle',flush=True)
F=len(D['noms']);net=Bot(F,len(D['ctx'])).to(dev);net.mu[:]=D['X'].mean(0).to(dev);net.sd[:]=D['X'].std(0).clamp_min(.02).to(dev);net.lin.weight.data[0,F-1]=float(net.sd[F-1])
I=juge(net,D,va,modele=lambda X,m:torch.log_softmax(X[...,F-1].masked_fill(~m,-1e9),1));print('instinct seul : devine %.1f surprise %.4f perte %.2f contre %.2f'%(I[:,0].mean()*100,I[:,1].mean(),I[:,3].mean()*100,I[:,4].mean()*100))
opt=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=.01);t0=time.time();best=9;bad=ep=0;etat=None
while time.time()-t0<minutes*60:
    net.train();perm=tr[torch.randperm(len(tr))];ep+=1
    for k in range(0,len(perm),1024):
        X,C,r,m,h=lot(D,perm[k:k+1024]);z=-logp(net,X,C,r,m).gather(1,h[:,None]).mean();opt.zero_grad();z.backward();torch.nn.utils.clip_grad_norm_(net.parameters(),1.);opt.step()
    v=juge(net,D,va)[:,1].mean()
    if v<best-1e-4:best,bad,etat=v,0,{k:x.clone() for k,x in net.state_dict().items()}
    else:
        bad+=1
        if bad in(4,8):
            for g in opt.param_groups:g['lr']*=.3
        if bad>=12:break
net.load_state_dict(etat);torch.save({'etat':etat},out);print(ep,'tours',round(time.time()-t0),'s, surprise',round(float(best),4));tableau(juge(net,D,va),D['b'][va.numpy()])
