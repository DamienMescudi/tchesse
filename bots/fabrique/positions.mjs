// Des parties aux positions : on garde ce que le joueur a vraiment joué, et de quoi décrire la situation.
import {readFileSync,writeFileSync} from 'node:fs';import {parsePgn,parseComment} from 'chessops/pgn';import {parseSan} from 'chessops/san';import {Chess,castlingSide} from 'chessops/chess';import {makeFen} from 'chessops/fen';import {makeUci,makeSquare} from 'chessops/util';
const uci=(p,m)=>{const s=castlingSide(p,m);if(s){const r=m.from-(m.from%8);return makeSquare(m.from)+makeSquare(r+(s==='h'?6:2))}return makeUci(m)};
const [,,sortie,parCamp='8',max='13000',saut='0']=process.argv;let g=1234567;const al=()=>((g=(g*1103515245+12345)&0x7fffffff)/0x7fffffff);
const L=readFileSync('parties.jsonl','utf8').trim().split('\n').slice(+saut);const n={},out=[],ouv={};
L.forEach((l,gi)=>{const x=JSON.parse(l);const G=parsePgn(x.m)[0];if(!G)return;const pos=Chess.default();const P=[];const inc=+(x.tc.split('+')[1]??0);
 for(const d of G.moves.mainline()){const m=parseSan(pos,d.san);if(!m)return;const c=parseComment((d.comments??[]).join(' ')).clock;P.push({fen:makeFen(pos.toSetup()),u:uci(pos,m),c,s:pos.turn==='white'?0:1,l:[...pos.allDests().values()].reduce((a,q)=>a+q.size(),0)});pos.play(m)}
 if(P.length<16)return;
 for(const s of [0,1]){const b=x.b[s];if(!b||(n[b]??0)>=+max)continue;
  for(const p of P.slice(0,16).filter(p=>p.s===s)){const k=p.fen.split(' ').slice(0,4).join(' ');((ouv[b]??={})[k]??={})[p.u]=(ouv[b][k][p.u]??0)+1}
  const Q=P.map((p,i)=>({...p,i})).filter(p=>p.s===s&&p.i>=6&&p.l>1);
  for(let k=0;k<+parCamp&&Q.length;k++){const p=Q.splice(Math.floor(al()*Q.length),1)[0];
   out.push({b,r:x.r[s],j:x.j[s],g:gi+ +saut,i:p.i,fen:p.fen,h:p.u,d:P[p.i-1]?.u,dd:P[p.i-2]?.u,c:p.c,t:p.c!==undefined&&P[p.i-2]?.c!==undefined?Math.max(0,P[p.i-2].c-p.c+inc):null});n[b]=(n[b]??0)+1}}});
for(let i=out.length-1;i>0;i--){const j=Math.floor(al()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
writeFileSync(sortie,out.map(x=>JSON.stringify(x)).join('\n')+'\n');for(const b in ouv)for(const k in ouv[b])if(Object.values(ouv[b][k]).reduce((a,c)=>a+c,0)<3)delete ouv[b][k];writeFileSync(sortie.replace('.jsonl','.ouvertures.json'),JSON.stringify(ouv));console.log(L.length,'parties →',out.length,'positions',n);
