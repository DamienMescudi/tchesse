# Parties rapides classées de Chess.com, par niveau. On garde les coups, les pendules et les niveaux, jamais les pseudos.
import hashlib,secrets,json,urllib.request,urllib.error,random,re,time,sys
FIN=time.time()+float(sys.argv[1])*60;CIBLE=int(sys.argv[2]);B=list(range(400,2201,200));random.seed(4242)
def get(u):
    for k in range(4):
        try:return json.load(urllib.request.urlopen(urllib.request.Request('https://api.chess.com/pub/'+u,headers={'User-Agent':'chess-level-test/1.0'}),timeout=20))
        except urllib.error.HTTPError as e:
            if e.code!=429:return None
            time.sleep(20*(k+1))
        except Exception:time.sleep(2)
    return None
SEL=secrets.token_hex(16)
code=lambda w:int(hashlib.sha256((SEL+w).encode()).hexdigest()[:12],16) # numéro anonyme, la clé disparaît avec le programme
bande=lambda r:next((b for b in B if abs(r-b)<=60),None)
graines=[]
for c in('US','IN','GB','BR','DE','PL','CA','ES'):graines+=random.sample((get(f'country/{c}/players')or{}).get('players',[]) or ['x'],k=1) if False else (get(f'country/{c}/players')or{}).get('players',[])[:4000]
random.shuffle(graines)
forts=[]
for t in('CM','NM','WFM'):forts+=(get('titled/'+t)or{}).get('players',[])
random.shuffle(forts)
cand={b:[] for b in B};connu=set();lus=set();num={};n={b:0 for b in B};par={};vues=set();req=0;dernier=time.time()
f=open('grandes2.jsonl','a',encoding='utf8')
print(len(graines),'joueurs de départ,',len(forts),'joueurs forts',flush=True)
while time.time()<FIN and min(n.values())<CIBLE:
    b=min(B,key=lambda x:n[x]);j=None
    while cand[b] and j is None:
        x=cand[b].pop(random.randrange(len(cand[b])))
        if x not in lus:j=x
    if j is None:
        src=forts if b>=1600 and forts else graines
        if not src:break
        j=src.pop()
        if j in lus:continue
    lus.add(j);a=(get(f'player/{j}/games/archives')or{}).get('archives',[]);req+=1
    for u in reversed(a[-6:]):
        d=get(u.split('/pub/')[1]);req+=1;pris=0
        for g in (d or{}).get('games',[]):
            if g.get('rules')!='chess' or g.get('time_class')!='rapid' or not g.get('rated') or not g.get('pgn') or g['url'] in vues:continue
            tc=g['time_control'];base=int(tc.split('+')[0]) if tc.split('+')[0].isdigit() else 0
            if base<600:continue
            vues.add(g['url']);c={}
            for s in('white','black'):
                w=g[s]['username'].lower();q=bande(g[s]['rating'])
                if w not in connu and q:connu.add(w);cand[q].append(w)
                k=(code(w),q);num[w]=k[0]
                if q and n[q]<CIBLE*1.6 and par.get(k,0)<60:c[s]=k
            m=g['pgn'].split('\n\n')[-1].strip()
            if not c or m.count('[%clk')<20:continue
            for k in c.values():par[k]=par.get(k,0)+1;n[k[1]]+=1
            pris+=1
            f.write(json.dumps({'tc':tc,'r':[g['white']['rating'],g['black']['rating']],'j':[num[g['white']['username'].lower()],num[g['black']['username'].lower()]],'b':[c['white'][1] if 'white' in c else 0,c['black'][1] if 'black' in c else 0],'fin':[g['white']['result'],g['black']['result']],'m':m})+'\n')
        if pris>=40:break
        time.sleep(.1)
    if time.time()-dernier>60:dernier=time.time();f.flush();print(time.strftime('%H:%M'),req,'lectures',n,flush=True)
f.close();print('FINI',req,'lectures',n,flush=True)
