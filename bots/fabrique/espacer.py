# Répartit les dix bots à écarts réguliers, d'après les rencontres jouées. python espacer.py <tour> <parties par paire>
import json,sys,subprocess,numpy as np

def mesure(F):
    P=[json.loads(l) for f in F for l in open(f) if l.strip().endswith('}')];return P
ordre=['Étain','Plomb','Cuivre','Zinc','Mercure','Nickel','Cobalt','Chrome','Titane','Tungstène']
def elo(P):
    A=np.array([ordre.index(p['a']) for p in P]);B=np.array([ordre.index(p['b']) for p in P]);S=np.array([p['s'] for p in P]);r=np.zeros(10)
    for _ in range(500):
        e=1/(1+10**((r[B]-r[A])/400));g=np.bincount(A,S-e,10)-np.bincount(B,S-e,10);h=(np.bincount(A,e*(1-e),10)+np.bincount(B,e*(1-e),10))*np.log(10)/400+1e-6;r+=.7*g/h
    return r-r.mean()+1300
if __name__=='__main__':
    tours,n=int(sys.argv[1]),int(sys.argv[2]);P=mesure(['tournoi.jsonl'])
    for t in range(tours+1):
        r=elo(P);print('tour',t,[int(x) for x in r],'écarts',[int(x) for x in np.diff(r)],flush=True);G=json.load(open('../../source/src/lib/bots/bots.json'))
        if t==tours:break
        cible=1300+97*(np.arange(10)-4.5)
        for i,g in enumerate(G):
            q=g['gouts'];f=-q.get('perte10',0)-q.get('leurre',0)+float(np.clip((cible[i]-r[i])/55*.8,-1.5,1.5));q['perte10']=-max(0,round(f,3));q['leurre']=max(0,-round(f,3))
        json.dump(G,open('../../source/src/lib/bots/bots.json','w'),ensure_ascii=False,indent=1);D=[]
        for i,a in enumerate(G):
            if i+1<10:D.append({'c':[G[i+1],a],'n':n})
            if i+2<10:D.append({'c':[G[i+2],a],'n':n//2})
        json.dump({'I':'../../source/src/lib/bots/instinct.bin','W':'../../source/src/lib/bots/reflexion.bin','T':'../../source/src/lib/bots/temps.bin','N':22,'graine':20000000+t*100000,'rencontres':D},open('espacer.plan.json','w'));subprocess.run(['node','duel.mjs','espacer.plan.json','espacer'],check=True,stdout=subprocess.DEVNULL);P=mesure(['espacer.jsonl'])
    print({g['nom']:round(-g['gouts'].get('perte10',0)-g['gouts'].get('leurre',0),2) for g in G})
