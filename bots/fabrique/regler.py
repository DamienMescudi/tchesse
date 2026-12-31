# D'abord : node precision.mjs reference.jsonl reference.json. À lancer après chaque retouche de caractère, puis « bash tournoi.sh » pour l'examen.
# Règle la force de chaque bot : la précision des vrais joueurs de son niveau, et des écarts réguliers en duel entre voisins. python regler.py humains.json <tours> <parties par bot> [bots de départ] [fixe : ne touche plus à l'équilibre début, milieu, fin]
import json,sys,subprocess,time,numpy as np
from juger import NIV,courbe,par,lire,equivalent
hum,tours,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);H=lire(hum);PH=('debut','milieu','finale');CL=('precision',)+PH
C={k:courbe(H,k)[0] for k in CL};cible=lambda k,b:float(C[k]((b-1300)/900))
force=lambda g:-g['gouts'].get('perte10',0)-g['gouts'].get('leurre',0)
def pose(g,f):g['gouts']['perte10']=-max(0,round(f,3));g['gouts']['leurre']=max(0,-round(f,3))
G=json.load(open(sys.argv[4] if len(sys.argv)>4 else '../../source/src/lib/bots/bots.json'));O=[];E=[]
for t in range(tours+1):
    d=time.time();json.dump({'I':'../../source/src/lib/bots/instinct.bin','W':'../../source/src/lib/bots/reflexion.bin','T':'../../source/src/lib/bots/temps.bin','N':22,'garder':True,'graine':int(time.time())%100000*10000,'rencontres':[{'c':[g,g],'n':n} for g in G]+[{'c':[G[i+1],G[i]],'n':n} for i in range(9)]},open('regl.plan.json','w'));subprocess.run(['node','duel.mjs','regl.plan.json','regl'],check=True,stdout=subprocess.DEVNULL);soi={x['g'] for x in map(json.loads,open('regl.jsonl')) if x['a']==x['b']}
    with open('regl.soi.jsonl','w') as s:s.writelines(l for l in open('regl.pos.jsonl') if int(l.split('"g":')[1].split(',')[0])//2 in soi)
    subprocess.run(['node','precision.mjs','regl.soi.jsonl',f'regl.tour{t}.json',hum],check=True,stdout=subprocess.DEVNULL)
    B=lire(f'regl.tour{t}.json');V={k:par(B,k) for k in CL}
    for i,g in enumerate(G):O.append((i,force(g),V['precision'][g['b']].mean(),len(V['precision'][g['b']]),[g['gouts'].get('perte10@'+k,0) for k in('debut','milieu','fin')]))
    print(f'{time.strftime("%H:%M")} tour {t} ({time.time()-d:.0f} s) précision',' '.join(f"{V['precision'][b].mean():.1f}/{cible('precision',b):.1f}" for b in NIV),'| joue comme',[int(equivalent(C['precision'],V['precision'][b].mean())) for b in NIV],flush=True)
    for k in PH:print('      ',k,' '.join(f'{V[k][b].mean():.1f}/{cible(k,b):.1f}' for b in NIV),flush=True)
    L=[json.loads(l) for l in open('regl.jsonl')];q=[np.mean([x['s'] for x in L if x['k']==10+i]) for i in range(9)];E.append((np.array([force(g) for g in G]),np.array([400*np.log10((a+.01)/(1.01-a)) for a in q])));print('       duels contre le voisin du dessous',' '.join(f'{100*a:.0f}' for a in q),flush=True)
    json.dump(G,open(f'regl.bots{t}.json','w'),ensure_ascii=False,indent=1)
    # pente commune (points de précision par cran de force), puis niveau propre à chaque bot ; tous les tours comptent
    I=np.array([o[0] for o in O]);F=np.array([o[1] for o in O]);Y=np.array([o[2] for o in O]);W=np.array([o[3] for o in O],float);m=lambda v:np.array([np.average(v[I==i],weights=W[I==i]) for i in range(10)]);mf,my=m(F),m(Y);dF,dY=F-mf[I],Y-my[I];p=((W*dF*dY).sum()+2.2*400)/((W*dF*dF).sum()+400);print('       pente',round(p,2),flush=True)
    # deux exigences pesées ensemble : la précision (± 0,7 point) et un écart régulier entre voisins (± 25 points)
    # points de duel par cran de force, mesurés sur tous les tours (55 au départ)
    X=np.array([np.diff(a) for a,_ in E]);Yd=np.array([b for _,b in E]);dX,dY=X-X.mean(0),Yd-Yd.mean(0);pd=((dX*dY).sum()+55*8)/((dX**2).sum()+8);print('       un cran vaut',round(pd),'points de duel',flush=True)
    A=[];Z=[]
    for i,g in enumerate(G):v=np.zeros(10);v[i]=p/.7;A.append(v);Z.append((cible('precision',g['b'])-my[i]+p*mf[i])/.7)
    fm=np.mean([a for a,_ in E],0);gm=np.mean([b for _,b in E],0);vise=max(90,gm.mean())
    for i in range(9):v=np.zeros(10);v[i+1],v[i]=pd/25,-pd/25;A.append(v);Z.append((vise-gm[i]+pd*(fm[i+1]-fm[i]))/25)
    sol=np.linalg.lstsq(np.array(A),np.array(Z),rcond=None)[0]
    for i,g in enumerate(G):
        f=sol[i];pose(g,force(g)+float(np.clip(f-force(g),-1.5,1.5)))
        if len(sys.argv)>5:continue
        # chaque phase : ce qui dépasse l'écart moyen, à petits pas
        e=np.array([(cible(k,g['b'])-V[k][g['b']].mean()) for k in PH]);s=np.array([V[k][g['b']].std()/np.sqrt(len(V[k][g['b']])) for k in PH]);e=(e-e.mean())*(e-e.mean())**2/((e-e.mean())**2+2*s**2)
        for k,x in zip(('debut','milieu','fin'),e):g['gouts']['perte10@'+k]=round(g['gouts'].get('perte10@'+k,0)-float(np.clip(x/p*.4,-1,1)),3)
json.dump(G,open('regl.bots.json','w'),ensure_ascii=False,indent=1);print('FINI')
