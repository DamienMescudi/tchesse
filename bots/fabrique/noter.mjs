// Stockfish note tous les coups légaux, à chaque profondeur, mémoire vidée entre deux positions : la profondeur 1 est vraiment « de près ».
import {spawn} from 'node:child_process';import {createReadStream,createWriteStream,existsSync,readFileSync} from 'node:fs';import {createInterface} from 'node:readline';
const [,,entree,sortie,P='10',N='20',limite='1e9']=process.argv;const prof=+P;
const fait=existsSync(sortie)?readFileSync(sortie,'utf8').split('\n').length-1:0;const out=createWriteStream(sortie,{flags:'a'});
const file=[];let i=0;for await(const l of createInterface({input:createReadStream(entree)})){if(i++<fait||i>+limite+fait)continue;file.push(l)}
const total=file.length,t=Date.now();let n=0,k=0;
await Promise.all(Array.from({length:+N},()=>new Promise(fin=>{const e=spawn('../../engine/stockfish.exe');let buf='',x,ev;
 const next=()=>{const l=file[k++];if(!l){e.stdin.write('quit\n');return fin()}x=JSON.parse(l);ev={};e.stdin.write(`ucinewgame\nposition fen ${x.fen}\ngo depth ${prof}\n`)};
 e.stdout.on('data',d=>{buf+=d;let q;while((q=buf.indexOf('\n'))>=0){const l=buf.slice(0,q).trim();buf=buf.slice(q+1);if(l==='readyok')next();else if(l.startsWith('info depth')&&l.includes(' pv ')&&!l.includes('bound')){const w=l.split(' '),D=+w[2],s=w.indexOf('score'),u=w[w.indexOf('pv')+1];const v=w[s+1]==='mate'?(+w[s+2]>0?20000-+w[s+2]*10:-20000-+w[s+2]*10):Math.max(-9999,Math.min(9999,+w[s+2]));(ev[u]??=[])[D-1]=v}
  else if(l.startsWith('bestmove')){for(const u in ev)for(let z=0;z<prof;z++)ev[u][z]??=ev[u][z-1]??null;out.write(JSON.stringify({...x,ev})+'\n');n++;next()}}});
 e.stdin.write('uci\nsetoption name Threads value 1\nsetoption name Hash value 2\nsetoption name MultiPV value 256\nisready\n')})));
out.end();console.log(n,'positions en',((Date.now()-t)/1000).toFixed(1),'s,',(n/((Date.now()-t)/1000)).toFixed(0),'par seconde, reste',total-n);
