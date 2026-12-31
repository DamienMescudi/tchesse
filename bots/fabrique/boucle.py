# La boucle : jouer, comparer aux humains, corriger un peu, garder seulement si c'est mieux.
# node decrire.mjs reference.jsonl dx4 8 suivi, puis : python boucle.py ../../source/src/lib/bots/instinct.bin ../../source/src/lib/bots/reflexion.bin ../../source/src/lib/bots/temps.bin dx4 ../../source/src/lib/bots/bots.json regl 60 22 20 styles.json
import os;os.environ['OMP_NUM_THREADS']='8'
import sys,json,subprocess,time,numpy as np
from detecteur import *
I,W,T,HUM,DEPART,SORTIE,MIN,N,PAR=sys.argv[1:10];ECOLE=sys.argv[10] if len(sys.argv)>10 else None;NIV=list(range(400,2201,200))
SUIVIS=['perte10@debut','perte10@milieu','perte10@fin','perte1','instinct','retour','memePiece','troc','avance','recule','prise','echec','echecEnprise','enprise','pendApres','soutenu','longueur','menace','developpe','roque','pionBord','dameTot','mobilite','rPion','rDame','rRoi','presDernier','bougeAttaquee','passe','pendAncien','echangeSee','sauve','protege','double','versRoi','rCavalier','rTour','abri','pionCentre','souspion']
TR=[0,16,28,40,54,70,90,120]
def mesures(D,ref=None):
    """Par niveau : pour chaque trait, combien de fois le coup joué l'a, et à quel point le changer déplacerait les coups."""
    N_=D['noms'];S=D['X'][D['o']+D['h']].cpu().numpy();g=D['C'][:,3].cpu().numpy();ok=(g>.05)&(g<.95)&(D['i']<120);q={'debut':D['i']<16,'milieu':(D['i']>=16)&(D['i']<40),'fin':D['i']>=40};R={};tr=np.digitize(D['i'],TR)-1;W={}
    for b in NIV:W[b]=np.bincount(tr[ok&(D['b']==b)],minlength=8)[:8]/max(1,(ok&(D['b']==b)).sum())
    for b in NIV:
        r=[]
        for k in SUIVIS:
            t,_,w=k.partition('@');m=ok&(D['b']==b)&(q[w] if w else True);v=S[m,N_.index(t)];p=np.ones(len(v)) if ref is None else (ref[b]/np.maximum(W[b],1e-3))[tr[m]];mo=np.average(v,weights=p);r.append((mo,np.average((v-mo)**2,weights=p)+1e-4,p.sum()**2/(p**2).sum()))
        R[b]=np.array(r)
    return (R,W) if ref is None else R
def styles(D):
    """De combien deux joueurs d'un même niveau diffèrent vraiment, une fois ôté le hasard."""
    N_=D['noms'];S=D['X'][D['o']+D['h']].cpu().numpy();g=D['C'][:,3].cpu().numpy();ok=(g>.05)&(g<.95)&(D['i']<120);R={}
    for b in NIV:
        r=[]
        for k in SUIVIS:
            m=ok&(D['b']==b);v=S[m,N_.index(k.split('@')[0])];j=D['j'][m];u,inv,c=np.unique(j,return_inverse=True,return_counts=True);mo=np.bincount(inv,v)/c;f=c>=60;r.append(np.sqrt(max(1e-8,np.average((mo[f]-v.mean())**2,weights=c[f])-np.average(v.var()/c[f],weights=c[f]))))
        R[b]=np.array(r)
    M=mesures(D)[0];z=np.sqrt(np.mean([R[b]**2 for b in NIV],0));return {b:np.maximum(z,.13*np.abs(M[b][:,0])) for b in NIV}
def cycle(G,graine):
    n=int(PAR);R=[{'c':[G[b],G[b]],'n':n} for b in NIV]+[{'c':[G[b+200],G[b]],'n':2*n} for b in NIV[:-1]];P={'I':I,'W':W,'T':T,'N':int(N),'garder':True,'graine':graine,'rencontres':R};json.dump(P,open(f'{SORTIE}.plan.json','w'))
    t=time.time();subprocess.run(['node','duel.mjs',f'{SORTIE}.plan.json',f'{SORTIE}.j'],check=True,stdout=subprocess.DEVNULL);subprocess.run(['node','decrire.mjs',f'{SORTIE}.j.pos.jsonl',f'{SORTIE}.d','8','suivi'],check=True,stdout=subprocess.DEVNULL);D=charge(f'{SORTIE}.d',os.path.basename(I).replace('.bin','.pt'));L=[json.loads(l) for l in open(f'{SORTIE}.j.jsonl') if l.strip().endswith('}')]
    return D,[(p['k']-10,p['s']) for p in L if p['k']>=10],time.time()-t
def ecarts(E):
    """Écart de niveau mesuré entre voisins, en points ; les vieux tours comptent moins."""
    r=[]
    for i in range(9):
        w=sum(v for e,v in E for k,_ in e if k==i);s=(sum(v*x for e,v in E for k,x in e if k==i)+1)/(w+2);r.append(400*np.log10(s/(1-s)))
    return np.array(r)
if __name__=='__main__':
    fin=time.time()+float(MIN)*60;PT=os.path.basename(I).replace('.bin','.pt');hum=charge(HUM,PT);A=parties(hum);H,REF=mesures(hum);LON=longueurs(hum)
    if ECOLE:
        from caractere import METAUX;Z={int(b):np.array(v) for b,v in json.load(open(ECOLE)).items()} if ECOLE.endswith('.json') else styles(charge(ECOLE,PT))
        for b in NIV:
            for k,v in METAUX[b][1].items():H[b][SUIVIS.index(k),0]+=v*Z[b][SUIVIS.index(k)]
    G={str(b):{'nom':str(b),'b':b,'r':b,'temp':1.,'plancher':.002,'gouts':{},'force':0.} for b in NIV} if DEPART=='-' else json.load(open(DEPART));G={g['b']:g|{'force':-g['gouts'].get('perte10',0)-g['gouts'].get('leurre',0)} for g in G} if isinstance(G,list) else {int(b):g for b,g in G.items()}
    if ECOLE:
        for b in NIV:G[b]['nom'],_,G[b]['habitudes']=METAUX[b]
    E=[];best=9;k=0;P3=[i for i,x in enumerate(SUIVIS) if 'perte10' in x];SQ=lambda b:np.sqrt(H[b][:,1])
    while time.time()<fin:
        k+=1;D,e,t=cycle(G,100000*k+int(time.time())%50000);B=mesures(D,REF);r=detecter(A[:2],parties(D,couper(D,LON,k))[:2],A[2],k%4==1);E=[(x,v*.55) for x,v in E if v>.05]+[(e,1.)];d=ecarts(E);niv=np.concatenate([[0],np.cumsum(d)]);niv+=1300-niv.mean();cible=1300+130*(np.arange(10)-4.5);PB,PH=[np.array([np.average(M[b][P3,0],weights=M[b][P3,2]) for b in NIV]) for M in(B,H)];ep=(PB-PH)/PH
        prof=np.mean([np.mean(np.abs(B[b][:,0]-H[b][:,0])/SQ(b)) for b in NIV]);pe=[f'{100*x:.1f}/{100*y:.1f}' for x,y in zip(PB,PH)];echelle=np.sqrt(np.mean((niv-cible)**2));n=(r['tous']-.5)+prof*2+np.abs(ep).mean()*.8+echelle/2500
        print(f'{time.strftime("%H:%M")} tour {k} ({t:.0f} s) détecteur {r["tous"]*100:.0f} % | profil {prof:.3f} | niveaux {[int(x) for x in niv]} | pertes {pe} | note {n:.3f}'+('  MIEUX' if n<best else ''),flush=True)
        if n<best and k>1:best=n;json.dump(G,open(f'{SORTIE}.json','w'),ensure_ascii=False,indent=1)
        json.dump(G,open(f'{SORTIE}.dernier.json','w'),ensure_ascii=False,indent=1);json.dump(G,open(f'{SORTIE}.tour{k}.json','w'),ensure_ascii=False);pas=.3/(1+k/10)
        com=np.mean([(H[b][:,0]-B[b][:,0])/H[b][:,1] for b in NIV],0)
        for i,b in enumerate(NIV):
            q=(H[b][:,0]-B[b][:,0])/H[b][:,1];z=(H[b][:,0]-B[b][:,0])**2/(H[b][:,1]/H[b][:,2]+B[b][:,1]/B[b][:,2]);w=z/(z+4);c=pas*(w*q+(1-w)*com*.5);c[P3]=pas*com[P3]
            for j,s in enumerate(SUIVIS):m,l=(1.2,9) if 'perte' in s else (.5,4);G[b]['gouts'][s]=round(float(np.clip(G[b]['gouts'].get(s,0)+np.clip(c[j],-m,m),-l,l)),3)
            # le niveau : plus fort = il voit mieux ses erreurs ; plus faible = les coups piégés l'attirent davantage
            f=G[b]['force']=round(float(np.clip(G[b]['force']+np.clip(((cible[i]-niv[i])/400*3+12*ep[i])*pas,-1.5,1.5),-14,25)),3);G[b]['gouts']['perte10']=-max(0,f);G[b]['gouts']['leurre']=max(0,-f)
    print('FINI')
