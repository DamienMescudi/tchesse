// La précision de chaque partie, avec la formule du logiciel. node precision.mjs positions.jsonl sortie.json
import {createReadStream,writeFileSync} from 'node:fs';import {createInterface} from 'node:readline';import {gameAccuracy,moveAccuracy,winPct} from './evalmath.mjs';
const gain=v=>Math.abs(v)>=19000?(v>0?100:0):winPct({cp:v,mate:null});const [,,entree,sortie]=process.argv;const G=new Map();
for await(const l of createInterface({input:createReadStream(entree)})){let x;try{x=JSON.parse(l)}catch{continue}const e=x.ev?.[x.h];if(!e)continue;let top=-1e9;for(const u in x.ev)top=Math.max(top,x.ev[u][9]);let g=G.get(x.g);if(!g)G.set(x.g,g={b:x.b,j:x.j,p:[]});g.p.push([x.i,+gain(top).toFixed(3),+gain(e[9]).toFixed(3)])}
const R=[];for(const [g,v] of G){v.p.sort((a,b)=>a[0]-b[0]);R.push({g,b:v.b,j:v.j,p:v.p})}
// précision jusqu'au demi-coup « fin » : les bots n'abandonnent pas, on arrête leurs parties là où s'arrêtent celles des vrais joueurs
export const mesurer=(p,fin=1e9)=>{const q=p.filter(x=>x[0]<=fin);if(q.length<8)return null;const n=q.at(-1)[0]+2,w=Array(n);for(const [i,a,b] of q){w[i]=a;w[i+1]=b}for(let i=1;i<n;i++)w[i]??=w[i-1];for(let i=n-2;i>=0;i--)w[i]??=w[i+1];const per=q.map(([i,a,b])=>[i,Math.max(0,a-b)]);const pr=f=>{const s=per.filter(([i])=>f(i));return s.length<4?null:+gameAccuracy(w,s.map(([i,l])=>({ply:i,acc:moveAccuracy(l)}))).toFixed(2)};const t=f=>+(100*per.filter(([,l])=>f(l)).length/per.length).toFixed(2);
 return{precision:pr(()=>true),debut:pr(i=>i<16),milieu:pr(i=>i>=16&&i<40),finale:pr(i=>i>=40),perte:+(per.reduce((a,[,l])=>a+l,0)/per.length).toFixed(3),parfaits:t(l=>l<=2),imprecisions:t(l=>l>5&&l<=10),erreurs:t(l=>l>10&&l<=20),gaffes:t(l=>l>20),n:per.length}};
// longueurs : celles des vraies parties si on les donne
let L=null;if(process.argv[4]){L={};for(const x of JSON.parse((await import('node:fs')).readFileSync(process.argv[4],'utf8')))(L[x.b]??=[]).push(x.fin);for(const b in L)L[b].sort((a,c)=>a-c)}
const parB={};for(const r of R)(parB[r.b]??=[]).push(r);const S=[];for(const b in parB){const v=parB[b].sort((x,y)=>x.p.at(-1)[0]-y.p.at(-1)[0]||x.g-y.g);v.forEach((r,k)=>{const fin=L?L[b][Math.min(L[b].length-1,Math.floor((k+.5)/v.length*L[b].length))]:1e9;const m=mesurer(r.p,fin);if(m)S.push({b:+b,j:r.j,g:r.g,fin:r.p.at(-1)[0],...m})})}
writeFileSync(sortie,JSON.stringify(S));console.log(S.length,'parties mesurées');
