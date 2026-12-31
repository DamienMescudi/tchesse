# Les réglages définitifs : la moyenne des derniers tours, pour que le hasard d'un seul tour ne décide de rien.
import json,glob,re,sys
# python moyenne.py <tours> <sortie de la boucle>
T=sorted(glob.glob(sys.argv[2]+'.tour*.json'),key=lambda f:int(re.search(r'tour(\d+)',f)[1]))[-int(sys.argv[1]):];L=[json.load(open(f)) for f in T];R=[]
for b in L[0]:
    g=L[0][b];gouts={k:round(sum(x[b]['gouts'].get(k,0) for x in L)/len(L),3) for k in g['gouts']};f=-gouts.get('perte10',0)-gouts.get('leurre',0);gouts['perte10']=-max(0,f);gouts['leurre']=max(0,-f);R.append({'nom':g['nom'],'b':g['b'],'r':g['r'],'temp':1,'plancher':g['plancher'],'gouts':{k:v for k,v in gouts.items() if abs(v)>=.03},'habitudes':g['habitudes']})
json.dump(R,open('../../source/src/lib/bots/bots.json','w'),ensure_ascii=False,indent=1);print(len(T),'tours moyennés')
