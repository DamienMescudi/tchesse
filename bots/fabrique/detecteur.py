# Le détecteur de robots : on lui donne des parties entières, il doit dire « humain » ou « bot ». 50 % = il ne voit pas la différence.
import os;os.environ['OMP_NUM_THREADS']='5'
import sys,json,numpy as np,torch,warnings;warnings.filterwarnings('ignore')
from commun import charge
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.metrics import roc_auc_score
def longueurs(D):
    """Jusqu'à quel coup vont les vraies parties, par niveau : abandon, pendule, mat."""
    L={}
    for g in np.unique(D['g']):
        k=D['g']==g;L.setdefault(int(D['b'][k][0]),[]).append(int(D['i'][k].max()))
    return L
def couper(D,L,graine=0):
    """Donne aux parties de bots les mêmes longueurs qu'aux vraies : la plus longue est arrêtée où s'arrête la plus longue, et ainsi de suite."""
    r=np.random.default_rng(graine);fin={};long_={}
    for g,b,i in zip(D['g'],D['b'],D['i']):long_.setdefault(int(b),{});long_[int(b)][int(g)]=max(i,long_[int(b)].get(int(g),0))
    for b,v in long_.items():
        G=sorted(v,key=lambda g:v[g]+r.random());q=np.quantile(L[b],(np.arange(len(G))+.5)/len(G))
        for g,x in zip(G,q):fin[g]=x
    return np.array([i<=fin[int(g)] for g,i in zip(D['g'],D['i'])])
def parties(D,garde=None):
    N=D['noms'];n=D['n'].cpu().numpy();o=D['o'].cpu().numpy();h=D['h'].cpu().numpy();X=D['X'].cpu().numpy();C=D['C'].cpu().numpy();S=X[o+h];L=X[:,N.index('instinct')];t=np.array([np.nan if v is None else v for v in D['t']],float)
    rang=np.array([(L[a:a+k]>L[a+j]).sum() for a,k,j in zip(o,n,h)]);ent=np.array([-(np.exp(L[a:a+k])*L[a:a+k]).sum() for a,k in zip(o,n)])
    lt=np.log(t+.5);f=np.concatenate([S,np.stack([np.minimum(rang,10),ent,(rang==0),lt,lt*ent],1)],1);nom=N+['rang','hesitation','premier choix','temps','temps x hesitation'];g10=C[:,3];ok=(g10>.05)&(g10<.95)&(D['i']<120)&(True if garde is None else garde)
    R=[];G=[];p=N.index('perte10')
    for g in np.unique(D['g']):
        k=np.where((D['g']==g)&ok)[0]
        if len(k)<10:continue
        k=k[np.argsort(D['i'][k])];v=f[k];ph=D['i'][k];l=v[:,p];seg=[np.nanmean(l[(ph>=a)&(ph<b)]) if ((ph>=a)&(ph<b)).any() else np.nan for a,b in((0,16),(16,40),(40,120))]
        gros=l>.15;suite=(gros[1:]&gros[:-1]).sum()/max(1,gros.sum());c=np.nan if len(l)<12 else np.corrcoef(l[1:],l[:-1])[0,1]
        R.append(np.concatenate([np.nanmean(v,0),np.nanstd(v,0),seg,[gros.mean(),(l>.3).mean(),(l<.005).mean(),suite,c,np.sort(l)[-1],np.nanmedian(v[:,-2]),len(k)]]));G.append((g,D['b'][k[0]],D['j'][k[0]]))
    return np.array(R),np.array(G),[a+' (moy)' for a in nom]+[a+' (var)' for a in nom]+['perte début','perte milieu','perte fin','erreurs','bourdes','coups parfaits','erreurs à la suite','lien entre erreurs','pire coup','temps médian','nb coups']
def detecter(A,B,nom,detail=True,sauf=('nb coups',)):
    (H,gh),(R,gr)=A,B;z=[i for i,x in enumerate(nom) if x not in sauf];X=np.concatenate([H,R])[:,z];y=np.r_[np.zeros(len(H)),np.ones(len(R))];g=np.r_[gh[:,2],-1-gr[:,0]//2];b=np.r_[gh[:,1],gr[:,1]];P=np.zeros(len(y))
    for a,c in StratifiedGroupKFold(5,shuffle=True,random_state=0).split(X,y,g):P[c]=HistGradientBoostingClassifier(max_iter=150,learning_rate=.05,max_leaf_nodes=8,l2_regularization=5,class_weight='balanced',random_state=0).fit(X[a],y[a]).predict_proba(X[c])[:,1]
    r={'tous':roc_auc_score(y,P)};
    for v in sorted(set(b)):
        k=b==v
        if 0<y[k].sum()<k.sum():r[int(v)]=roc_auc_score(y[k],P[k])
    if detail:
        print('détecteur :',{k:round(v*100) for k,v in r.items()});d=(np.nanmean(R,0)-np.nanmean(H,0))/(np.sqrt((np.nanvar(R,0)+np.nanvar(H,0))/2)+1e-6)
        for i in np.argsort(-np.abs(d))[:14]:print(f'   {nom[i]:<28} écart {d[i]:+.2f}   humain {np.nanmean(H[:,i]):.3f}  bot {np.nanmean(R[:,i]):.3f}')
    return r
if __name__=='__main__':
    h,r,inst=sys.argv[1:4];A=parties(charge(h,inst));DB=charge(r,inst);B=parties(DB,couper(DB,longueurs(charge(h,inst))));print(len(A[0]),'parties humaines',len(B[0]),'parties de bots');detecter(A[:2],B[:2],A[2]);print('sans le temps',{k:round(v*100) for k,v in detecter(A[:2],B[:2],A[2],False,['nb coups']+[x for x in A[2] if 'temps' in x]).items()})
