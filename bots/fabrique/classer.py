# Classement par force réelle, à partir de toutes les rencontres (méthode Elo, calée sur la moyenne visée).
import json,sys,numpy as np
if __name__=="__main__":P=[json.loads(l) for f in sys.argv[1:] for l in open(f) if l.strip().endswith('}')];noms=[]
[noms.append(x) for p in P for x in(p['a'],p['b']) if x not in noms]
A=np.array([noms.index(p['a']) for p in P]);B=np.array([noms.index(p['b']) for p in P]);S=np.array([p['s'] for p in P]);n=len(noms)
def elo(w):
    r=np.zeros(n)
    for _ in range(400):
        e=1/(1+10**((r[B]-r[A])/400));g=np.bincount(A,w*(S-e),n)-np.bincount(B,w*(S-e),n)-r*1e-5;h=(np.bincount(A,w*e*(1-e),n)+np.bincount(B,w*e*(1-e),n))*np.log(10)/400+1e-6;r+=.7*g/h
    return r-r.mean()
if __name__=='__main__':
    from caractere import METAUX;niv={str(k):k for k in METAUX}|{v[0]:k for k,v in METAUX.items()};v=np.array([niv[x] for x in noms]);r=elo(np.ones(len(P)))+v.mean();rng=np.random.default_rng(0);E=np.std([elo(rng.poisson(1,len(P))) for _ in range(40)],0);o=np.argsort(v);print(len(P),'parties')
    for i in o:print(f'{noms[i]:<10} visé {v[i]:>5}  mesuré {r[i]:>6.0f} ± {2*E[i]:.0f}')
    json.dump({noms[i]:[float(r[i]),float(2*E[i])] for i in o},open('classement.json','w'))
