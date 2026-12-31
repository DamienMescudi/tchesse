# Les grosses erreurs ont-elles l'air logiques ? « De près » : profondeurs 1 à 2. « De loin » : profondeur 10.
import os,sys;os.environ['OMP_NUM_THREADS']='2'
import json,numpy as np
def lire(p):
    M=json.load(open(p+'.json'));N=M['noms'];X=np.memmap(p+'.X',np.float32,'r').reshape(-1,len(N));C=np.memmap(p+'.C',np.float32,'r').reshape(-1,len(M['ctx']));n=np.array(M['n']);o=np.concatenate([[0],np.cumsum(n)[:-1]]);S=np.array(X[o+np.array(M['h'])]);return N,S,np.array(C[:,3]),np.array(M['b']),np.array(M['i'])
def resume(p):
    N,S,g,b,i=lire(p);f=lambda k:S[:,N.index(k)];ok=(g>.15)&(g<.95)&(i<120)&(f('perte10')>.2);pres=np.minimum(f('perte1'),f('perte2'));but=(f('prise')>0)|(f('echec')>0)|(f('menace')>0)|(f('roque')>0)|(f('developpe')>0)|(f('bougeAttaquee')>0)|(f('sauve')>0)|(f('versRoi')>0);R={}
    for x in list(range(400,2201,200))+[0]:
        k=ok&((b==x) if x else True);R[x]=(k.sum(),(pres[k]<.08).mean()*100,(pres[k]>.2).mean()*100,but[k].mean()*100,((pres[k]>.2)&~but[k]).mean()*100)
    return R
if __name__=='__main__':
    A,B=resume(sys.argv[1]),resume(sys.argv[2]);print('niveau  bonnes de près   mauvaises de près   avec un but   sans but ni logique   (bot / humain)')
    for x in A:print(f'{x or "tous":>5}  '+'   '.join(f'{B[x][i]:5.0f} / {A[x][i]:<5.0f}' for i in(1,2,3,4)),f'   {B[x][0]} et {A[x][0]} erreurs')
