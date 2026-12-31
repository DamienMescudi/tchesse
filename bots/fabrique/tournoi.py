# Le programme du tournoi, puis ce qu'il faut pour le bilan. python tournoi.py plan <parties entre voisins> [graine]  |  python tournoi.py bilan
import json,sys,collections,subprocess
G=json.load(open('../../source/src/lib/bots/bots.json'))
if sys.argv[1]=='plan':
    n=int(sys.argv[2]);D=[]
    for i,a in enumerate(G):
        D.append({'c':[a,a],'n':max(4,min(200,n))})
        if i+1<10:D.append({'c':[G[i+1],a],'n':n})
        if i+2<10:D.append({'c':[G[i+2],a],'n':max(2,n*5//24)})
    json.dump({'I':'../../source/src/lib/bots/instinct.bin','W':'../../source/src/lib/bots/reflexion.bin','T':'../../source/src/lib/bots/temps.bin','N':22,'garder':True,'graine':int(sys.argv[3]) if len(sys.argv)>3 else 50000001,'rencontres':D},open('tournoi.plan.json','w'));print(sum(d['n'] for d in D),'parties prévues')
else:
    L=[json.loads(l) for l in open('tournoi.jsonl')];S=collections.defaultdict(list)
    for x in L:S[x['a'],x['b']].append(x['s'])
    soi={x['g'] for x in L if x['a']==x['b']};k=0
    with open('tournoi.soi.jsonl','w') as f,open('tournoi.duels.jsonl','w') as d:
        for l in open('tournoi.pos.jsonl'):
            if int(l.split('"g":')[1].split(',')[0])//2 in soi:f.write(l)
            elif k<90000:d.write(l);k+=1
    p=lambda a,b:round(100*sum(S[a,b])/len(S[a,b]));dv=json.load(open('devine.json'));N={}
    # la précision : le bot face à la courbe des vrais joueurs du paquet de contrôle
    for a in(['controle.jsonl','controle.json'],['tournoi.soi.jsonl','soi.json','controle.json']):subprocess.run(['node','precision.mjs',*a],check=True)
    from juger import courbe,par,lire;c=courbe(lire('controle.json'),'precision')[0];V=par(lire('soi.json'),'precision')
    for i,g in enumerate(G):
        t=[]
        if i:t.append(f"Contre {G[i-1]['nom']}, juste en dessous, il prend {p(g['nom'],G[i-1]['nom'])} % des points.")
        if i<9:t.append(f"Contre {G[i+1]['nom']}, juste au-dessus, "+('' if i else 'il prend ')+f"{100-p(G[i+1]['nom'],g['nom'])} %"+('.' if i else ' des points.'))
        N[g['b']]={'nom':g['nom'],'niveau':g['b'],'devine':dv[str(g['b'])]['devine'],'precision':[float(V[g['b']].mean()),float(c((g['b']-1300)/900))],'duel':' '.join(t)}
    # Nickel : sa réponse à e4 se compte en ouvertures, pas en coups ; 47 % est le chiffre des vrais joueurs 1400
    e4=[x['coups'].split()[1] for x in L if x['coups'].startswith('e2e4 ') and (x['a'] if x['inv'] else x['b'])=='Nickel']
    json.dump({'profil':['tournoi.soi.jsonl'],'humains':['controle.jsonl'],'duels':[{'parties':'tournoi.jsonl','positions':'tournoi.duels.jsonl'}],'niveaux':N,'signes':{'1400':[round(100*e4.count('e7e5')/max(1,len(e4))),47]}},open('bilan.plan.json','w'),ensure_ascii=False)
