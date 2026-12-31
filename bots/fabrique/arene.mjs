// L'arène : des centaines de parties à la fois, chaque bot joue avec le vrai cerveau du logiciel.
import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';import {spawn} from 'node:child_process';import {readFileSync} from 'node:fs';
export class Arene{
 constructor(I,W,N=20,T=null){this.libres=[];this.att=[];this.W=Array.from({length:N},()=>{const w=new Worker(new URL(import.meta.url),{workerData:{I,W,T}});w.on('message',r=>{const f=w.ok;w.ok=null;this.rendre(w);f(r)});w.on('error',e=>{console.error(e);process.exit(1)});this.libres.push(w);return w})}
 rendre(w){const x=this.att.shift();if(x)this.donner(w,x);else this.libres.push(w)}
 donner(w,[j,ok]){w.ok=ok;w.postMessage(j)}
 jouer(j){return new Promise(ok=>{const w=this.libres.pop();w?this.donner(w,[j,ok]):this.att.push([j,ok])})}
 fin(){this.W.forEach(w=>w.postMessage(null))}}
const CAD=[["600", 0.9838553215077606], ["600+5", 0.014412416851441241], ["900+10", 0.0009700665188470067], ["900", 0.00034645232815964526], ["3600", 0.00020787139689578714], ["1800", 0.0001385809312638581]];
export const alea=g=>{let a=g>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}};
if(!isMainThread&&workerData?.I){
 const M=await import('./cerveau.mjs');const lire=f=>{const b=readFileSync(f);return M.lirePoids(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};const cache={};const poids=f=>cache[f]??=lire(f);const I=poids(workerData.I),W=poids(workerData.W),TM=workerData.T?poids(workerData.T):null;
 const e=spawn('../../engine/stockfish.exe');let buf='',ev,ok,mini=0;e.stdout.on('data',d=>{buf+=d;let q;while((q=buf.indexOf('\n'))>=0){const l=buf.slice(0,q).trim();buf=buf.slice(q+1);
  if(l.startsWith('info depth')&&l.includes(' pv ')&&!l.includes('bound')){const w=l.split(' '),D=+w[2],s=w.indexOf('score'),u=w[w.indexOf('pv')+1];if(D>mini)(ev[u]??=[])[D-1]=w[s+1]==='mate'?(+w[s+2]>0?20000-+w[s+2]*10:-20000-+w[s+2]*10):Math.max(-9999,Math.min(9999,+w[s+2]))}else if(l.startsWith('bestmove')){for(const u in ev)for(let z=0;z<10;z++)ev[u][z]??=ev[u][z-1]??0;ok(ev)}}});
 e.stdin.write('uci\nsetoption name Threads value 1\nsetoption name Hash value 2\nsetoption name MultiPV value 256\n');
 const noter=fen=>new Promise(r=>{ok=r;ev={};mini=0;e.stdin.write(`ucinewgame\nposition fen ${fen}\ngo depth 10\n`)});
 // En deux temps : tout de près, puis de loin seulement les coups qu'on pourrait vraiment jouer.
 const vite=async(fen,L)=>{await new Promise(r=>{ok=r;ev={};mini=0;e.stdin.write(`ucinewgame\nposition fen ${fen}\ngo depth 6\n`)});const u=Object.keys(ev),n=u.map((x,i)=>i);if(u.length>12){const l=L(u);const A=[...n].sort((a,b)=>l[b]-l[a]).slice(0,8),B=[...n].sort((a,b)=>ev[u[b]][5]-ev[u[a]][5]).slice(0,5);u.splice(0,u.length,...new Set([...A,...B].map(i=>u[i])))}await new Promise(r=>{ok=r;mini=6;e.stdin.write(`go depth 10 searchmoves ${u.join(' ')}\n`)});return ev};
 parentPort.on('message',async j=>{if(!j){e.stdin.write('quit\n');return setTimeout(()=>process.exit(0),300)}
  if(j.noter){const R=[];for(const x of j.noter){const pos=M.posOf(x.fen);const av=x.c===undefined?undefined:x.c+(x.t??0);const o=M.coder(pos,x.r,x.i,av,x.d,x.dd);R.push(JSON.stringify({...x,ev:await vite(x.fen,u=>M.envies(I,o,u,pos.turn==='black'))}))}return parentPort.postMessage(R)}
  const h=alea(j.graine);const n01=()=>Math.sqrt(-2*Math.log(1-h()))*Math.cos(2*Math.PI*h());const pos=M.posOf(j.fen??'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');const coups=[],P=[],vu={},SU=[[],[]];const cad=(()=>{if(j.tc)return j.tc;let x=h();for(const [k,p] of CAD)if((x-=p)<0)return k;return'600'})().split('+').map(Number);const inc=cad[1]??0;const horl=[cad[0],cad[0]];let res=null,pq='';
  while(res===null){const s=pos.turn==='white'?0:1,g=j.c[s];const fen=M.makeFen(pos.toSetup());const k=fen.split(' ').slice(0,4).join(' ');vu[k]=(vu[k]??0)+1;const nu=coups.length;
   if(vu[k]>=3){res=.5;pq='répétition';break}if(pos.halfmoves>=100){res=.5;pq='50 coups';break}
   if(pos.isEnd()){const o=pos.outcome();res=o.winner?+(o.winner==='white'):.5;pq=o.winner?'mat':'nulle';break}
   const po=M.coder(pos,g.r,nu,horl[s],coups[nu-1],coups[nu-2]);let LI=null;const E=j.fond?await noter(fen):await vite(fen,u=>{const L=M.envies(g.I?poids(g.I):I,po,u,s===1);LI=Object.fromEntries(u.map((x,i)=>[x,L[i]]));return L});const l=Object.values(E).map(v=>v[9]);const top=Math.max(...l);
   if(nu>=(j.max??240)){const v=s?-top:top;res=v>300?1:v<-300?0:.5;pq='longueur';break}
   const q={fen,d:coups[nu-1],dd:coups[nu-2],ply:nu,pendule:horl[s],ev:E,suivi:SU[s]};let c;const u=Object.keys(E);let t=0;
   if(u.length===1)c=u[0];else{const R=M.chances(g.I?poids(g.I):I,g.W?poids(g.W):W,q,g,LI);const i=M.tirer(R.p,h);c=R.ucis[i];t=TM?M.duree(TM,q,R,i,g.r,n01()):Math.exp(1.6+.9*n01());t=Math.min(t,horl[s]*.3);P.push({b:g.b??g.r,r:g.r,j:j.graine*2+s,g:j.graine*2+s,i:nu,fen,h:c,d:q.d,dd:q.dd,c:horl[s]-t,t,ev:j.garder?E:undefined,p:R.p[i]})}
   SU[s].push({...M.apresCoup(E,c),temps:t});horl[s]=Math.max(5,horl[s]-t+inc);coups.push(c);pos.play(M.versCoup(pos,c))}
  parentPort.postMessage({res,pq,coups,P,c:j.c.map(x=>x.nom)})})}
