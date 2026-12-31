// Le cerveau d'un bot : l'instinct (ce qu'un joueur de ce niveau a envie de jouer), puis la réflexion (ce qu'il remarque en regardant de près).
import { castlingSide } from 'chessops/chess';
import { conv } from './conv';
import { makeFen } from 'chessops/fen';
import { NOMS, CTX, apresCoup, traits, type Vue } from './traits';
import { moveOf, posOf, type Chess } from '../chess';
export { NOMS, CTX, apresCoup, traits, moveOf, posOf, makeFen, castlingSide };

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
/** La position en 80 octets, toujours vue du côté de celui qui joue. */
export function coder(pos: Chess, r: number, ply: number, pendule: number | undefined, d?: string, dd?: string): Uint8Array {
  const o = new Uint8Array(80);
  const f = pos.turn === 'white' ? 0 : 56;
  for (const q of pos.board.occupied) {
    const p = pos.board.get(q)!;
    o[q ^ f] = 1 + ROLES.indexOf(p.role) + (p.color === pos.turn ? 0 : 6);
  }
  const cr = pos.castles.castlingRights;
  (f ? [63, 56, 7, 0] : [7, 0, 63, 56]).forEach((q, k) => { if (cr.has(q)) o[64] |= 1 << k; });
  o[65] = pos.epSquare === undefined ? 255 : pos.epSquare ^ f;
  o.fill(255, 66, 70);
  if (d) { const m = moveOf(d); o[66] = m.from ^ f; o[67] = m.to ^ f; }
  if (dd) { const m = moveOf(dd); o[68] = m.from ^ f; o[69] = m.to ^ f; }
  const c = Math.min(1800, Math.round(pendule ?? 600));
  o[72] = r & 255; o[73] = r >> 8; o[74] = Math.min(255, ply); o[76] = c & 255; o[77] = c >> 8;
  return o;
}
/** Numéro d'un coup dans la sortie de l'instinct. */
export const numero = (uci: string, noir: boolean) => { const m = moveOf(uci); const f = noir ? 56 : 0; return (m.from ^ f) * 64 + (m.to ^ f); };

export type Poids = Record<string, { d: Float32Array; s: number[] }>;
export function lirePoids(buf: ArrayBuffer): Poids {
  const n = new DataView(buf).getUint32(0, true);
  const T = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as [string, number[]][];
  let p = 4 + n;
  const out: Poids = {};
  for (const [nom, s] of T) { const l = s.reduce((a, x) => a * x, 1); out[nom] = { d: new Float32Array(buf.slice(p, p + l * 4)), s }; p += l * 4; }
  return out;
}
function lin(W: Poids, nom: string, x: Float32Array): Float32Array {
  const { d, s: [o, n] } = W[nom + '.weight'];
  const b = W[nom + '.bias']?.d;
  const y = new Float32Array(o);
  for (let i = 0; i < o; i++) { let a = b ? b[i] : 0; for (let j = 0, k = i * n; j < n; j++, k++) a += d[k] * x[j]; y[i] = a; }
  return y;
}
const relu = (x: Float32Array) => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; };
function norme(W: Poids, nom: string, x: Float32Array, C: number) {
  let m = 0, v = 0;
  for (const a of x) m += a;
  m /= x.length;
  for (const a of x) v += (a - m) * (a - m);
  const s = 1 / Math.sqrt(v / x.length + 1e-5), w = W[nom + '.weight'].d, b = W[nom + '.bias'].d;
  for (let c = 0; c < C; c++) for (let u = c * 64; u < c * 64 + 64; u++) x[u] = (x[u] - m) * s * w[c] + b[c];
  return x;
}
export function instinct(W: Poids, o: Uint8Array): (n: number) => number {
  const C = W['case'].s[1];
  const x = new Float32Array(C * 64);
  const pe = W['piece.weight'].d, ca = W['case'].d, mq = W['marq'].d;
  const roq = lin(W, 'roq', Float32Array.from([0, 1, 2, 3], (k) => (o[64] >> k) & 1));
  for (let u = 0; u < 64; u++) for (let c = 0; c < C; c++) x[c * 64 + u] = pe[o[u] * C + c] + ca[u * C + c] + roq[c];
  for (let k = 0; k < 5; k++) if (o[65 + k] < 64) for (let c = 0; c < C; c++) x[c * 64 + o[65 + k]] += mq[k * C + c];
  const e = (o[72] + 256 * o[73] - 1300) / 600;
  const q = relu(lin(W, 'q.2', relu(lin(W, 'q.0', Float32Array.of(e, e * e, o[74] / 100, Math.min(600, o[76] + 256 * o[77]) / 600)))));
  let h = relu(conv(W['e.weight'].d, W['e.bias'].d, x, C));
  for (let b = 0; W[`bl.${b}.a.weight`]; b++) {
    const n = `bl.${b}.`;
    const g = lin(W, n + 'f', q);
    const y = norme(W, n + 'n2', conv(W[n + 'b.weight'].d, undefined, relu(norme(W, n + 'n1', conv(W[n + 'a.weight'].d, undefined, h, C), C)), C), C);
    for (let c = 0; c < C; c++) for (let u = c * 64; u < c * 64 + 64; u++) y[u] = Math.max(0, h[u] + y[u] * (1 + g[c]) + g[C + c]);
    h = y;
  }
  const cote = (nom: string) => Array.from({ length: 64 }, (_, u) => lin(W, nom, Float32Array.from({ length: C }, (_, c) => h[c * 64 + u])));
  const D = cote('de'), V = cote('vers'), B = W['biais'].d, sq = Math.sqrt(D[0].length);
  return (n) => { const a = D[n >> 6], b = V[n & 63]; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / sq + B[n]; };
}
/** log-probabilité de chaque coup légal selon l'instinct seul. */
export function envies(W: Poids, o: Uint8Array, ucis: string[], noir: boolean): Float32Array {
  const f = instinct(W, o);
  const l = ucis.map((u) => f(numero(u, noir)));
  const m = Math.max(...l);
  const z = Math.log(l.reduce((a, x) => a + Math.exp(x - m), 0)) + m;
  return Float32Array.from(l, (x) => Math.max(-12, x - z));
}
const tanh = (x: number) => (x > 9 ? 1 : x < -9 ? -1 : Math.tanh(x));
const gelu = (x: Float32Array) => { for (let i = 0; i < x.length; i++) { const v = x[i]; x[i] = 0.5 * v * (1 + tanh(0.7978845608 * (v + 0.044715 * v * v * v))); } return x; };
/** Note finale de chaque coup : traits remarqués + instinct, pour un joueur de niveau r. */
export function reflexion(W: Poids, X: Float32Array, C: Float32Array, L: Float32Array, r: number): Float32Array {
  const n = L.length, F = X.length / n, mu = W['mu'].d, sd = W['sd'].d, li = W['lin.weight'].d;
  const e = (r - 1300) / 600;
  const v = new Float32Array(F + 1 + C.length + 2);
  v.set(C, F + 1); v[v.length - 2] = e; v[v.length - 1] = e * e;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < F; k++) v[k] = (X[i * F + k] - mu[k]) / sd[k];
    v[F] = (L[i] - mu[F]) / sd[F];
    let s = lin(W, 'l3', gelu(lin(W, 'l2', gelu(lin(W, 'l1', v)))))[0];
    for (let k = 0; k <= F; k++) s += li[k] * v[k];
    out[i] = s;
  }
  return out;
}
export interface Reglage {
  nom: string;
  /** niveau visé dans les parties humaines */
  r: number;
  temp: number;
  /** en dessous de cette chance, le coup n'est jamais joué */
  plancher: number;
  /** goûts : poids ajoutés à certains traits */
  gouts: Partial<Record<string, number>>;
  /** ouvertures préférées : coup → envie en plus, pendant les premiers coups */
  habitudes?: Record<string, number>;
}
export function chances(I: Poids, W: Poids, q: Vue, g: Reglage, deja?: Record<string, number> | null): { ucis: string[]; p: Float64Array; X: Float32Array; L: Float32Array; C: Float32Array } {
  const pos = posOf(q.fen);
  const { ucis, X, C } = traits(q);
  const L = deja ? Float32Array.from(ucis, (u) => deja[u]) : envies(I, coder(pos, g.r, q.ply, q.pendule, q.d, q.dd), ucis, pos.turn === 'black');
  const s = reflexion(W, X, C, L, g.r);
  const F = NOMS.length;
  // « trait », ou « trait@debut », « trait@milieu », « trait@fin »
  const quand = q.ply < 16 ? 'debut' : q.ply < 40 ? 'milieu' : 'fin';
  for (const cle in g.gouts) {
    const [k, w] = cle.split('@');
    if (w && w !== quand && !(w === 'dur' && C[3] < 0.35)) continue;
    const j = NOMS.indexOf(k);
    for (let i = 0; i < s.length; i++) s[i] += g.gouts[cle]! * (j < 0 ? (k === 'instinct' ? L[i] : 0) : X[i * F + j]);
  }
  if (g.habitudes && q.ply < 12) ucis.forEach((u, i) => { if (L[i] > -7) s[i] += g.habitudes![u] ?? 0; });
  let m = -Infinity;
  for (const x of s) m = Math.max(m, x);
  const p = Float64Array.from(s, (x) => Math.exp((x - m) / g.temp));
  let z = p.reduce((a, x) => a + x, 0);
  for (let i = 0; i < p.length; i++) if (p[i] / z < g.plancher) p[i] = 0;
  z = p.reduce((a, x) => a + x, 0);
  for (let i = 0; i < p.length; i++) p[i] /= z;
  return { ucis, p, X, L, C };
}
export function tirer(p: Float64Array, hasard: () => number): number {
  let x = hasard();
  for (let i = 0; i < p.length; i++) if ((x -= p[i]) < 0) return i;
  return p.indexOf(Math.max(...p));
}
/** Coup UCI ordinaire → coup de la bibliothèque (roque écrit e1g1). */
export const versCoup = (pos: Chess, u: string) => {
  const m = moveOf(u);
  if (pos.board.getRole(m.from) === 'king' && Math.abs((m.from & 7) - (m.to & 7)) === 2) return { from: m.from, to: (m.from & 56) + (m.to > m.from ? 7 : 0) };
  return m;
};
/** Temps de réflexion, en secondes ; `z` est un tirage de loi normale. */
export function duree(T: Poids, q: Vue, R: { p: Float64Array; X: Float32Array; L: Float32Array; C: Float32Array }, i: number, r: number, z: number): number {
  const F = NOMS.length;
  let e = 0, m = 0;
  for (const p of R.p) { if (p > 0) e -= p * Math.log(p); m = Math.max(m, p); }
  const v = Float32Array.from([...R.X.subarray(i * F, i * F + F), R.L[i], ...R.C, (r - 1300) / 600, e, m, Math.max(-9, Math.log(R.p[i]))]);
  const mu = T['mu'].d, sd = T['sd'].d;
  for (let k = 0; k < v.length; k++) v[k] = (v[k] - mu[k]) / sd[k];
  const o = lin(T, 't2', gelu(lin(T, 't1', v)));
  return Math.max(0.1, Math.exp(o[0] + Math.exp(Math.max(-2, Math.min(1, o[1]))) * z) - 0.5);
}
