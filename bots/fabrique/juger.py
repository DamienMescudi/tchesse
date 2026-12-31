# Chaque bot est-il au niveau de précision des vrais joueurs ? python juger.py humains.json bots.json
import json,sys,numpy as np
NIV=np.arange(400,2201,200);CLES=['precision','debut','milieu','finale','perte','parfaits','imprecisions','erreurs','gaffes']
lire=lambda f:json.load(open(f))
def par(D,k):return {b:np.array([x[k] for x in D if x['b']==b and x[k] is not None]) for b in NIV}
def courbe(D,k):
    """La courbe des vrais joueurs, lissée : le hasard d'un seul niveau ne fausse plus la cible."""
    V=par(D,k);y=np.array([V[b].mean() for b in NIV]);e=np.array([V[b].std()/np.sqrt(len(V[b])) for b in NIV]);return np.poly1d(np.polyfit((NIV-1300)/900,y,2,w=1/e)),y,e
def equivalent(c,v):
    x=np.linspace(-1.6,1.6,1601);y=c(x);d=np.sign(c(1)-c(-1));return 1300+900*x[np.argmin(np.abs(y-v))]
if __name__=='__main__':
    H,B=lire(sys.argv[1]),lire(sys.argv[2])
    for k in CLES:
        c,y,e=courbe(H,k);V=par(B,k);print(f'{k:<13}'+' '.join(f'{V[b].mean():5.1f}/{c((b-1300)/900):<5.1f}' for b in NIV))
    c,y,e=courbe(H,'precision');V=par(B,'precision');HV=par(H,'precision');print('joue comme  ',' '.join(f'{equivalent(c,V[b].mean()):>11.0f}' for b in NIV));print('marge ±     ',' '.join(f'{2*V[b].std()/np.sqrt(len(V[b])):>11.1f}' for b in NIV));print('écart-type  ',' '.join(f'{V[b].std():5.1f}/{HV[b].std():<5.1f}' for b in NIV))
