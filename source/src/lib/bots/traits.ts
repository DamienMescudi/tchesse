// Ce qu'un joueur remarque dans un coup. Tout est mesuré du point de vue de celui qui joue.
import { castlingSide } from 'chessops/chess';
import { kingAttacks } from 'chessops/attacks';
import {
  VALUE, after, attackersTo, attacksOf, captureOf, destOf, hanging, minorsAndMajors, moveOf, opposite, posOf, see, squareFile, squareRank, uciOf, withTurn,
  type Chess, type Role, type Square,
} from '../chess';

export const PROFS = [1, 2, 3, 4, 6, 8, 10];
const ROLES: Role[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const NOMS = [
  'perte1', 'perte2', 'perte3', 'perte4', 'perte6', 'perte8', 'perte10', 'cp1', 'cp10', 'best1', 'best10', 'leurre', 'mat1', 'matgagnant', 'matsubi1', 'matsubi2',
  'prise', 'echangeSee', 'reprise', 'troc', 'prisePion', 'enprise', 'pendApres', 'sauve', 'bougeAttaquee', 'pendVisible', 'pendLoin', 'pendCavalier', 'pendNouveau', 'pendAncien', 'echec', 'echecEnprise', 'roque', 'promo',
  'rPion', 'rCavalier', 'rFou', 'rTour', 'rDame', 'rRoi', 'developpe', 'memePiece', 'retour', 'recule', 'avance', 'longueur', 'centre', 'presDernier', 'presMien',
  'menace', 'double', 'viseDame', 'viseDernier', 'doublePas', 'abri', 'pionBord', 'passe', 'pionCentre', 'perdRoque', 'versRoi', 'mobilite', 'souspion', 'soutenu', 'protege', 'dameTot', 'nbPrises',
];
export const CTX = ['ply', 'phase', 'enEchec', 'gain10', 'gain1', 'pendule', 'presse', 'choix', 'pendAvant', 'ecart2', 'bons', 'ouverture', 'suivi', 'forme', 'derniere', 'cadeau', 'allure', 'gaffes', 'pire'];
export interface Vue {
  fen: string;
  /** dernier coup adverse, et mon coup d'avant */
  d?: string;
  dd?: string;
  ply: number;
  pendule?: number;
  /** mes coups d'avant dans la partie : points perdus, valeur juste après, secondes */
  suivi?: { perte: number; apres: number; temps: number }[];
  /** note de chaque coup, profondeur par profondeur, en centipions pour celui qui joue */
  ev: Record<string, number[]>;
}
const gain = (cp: number) => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
const dist = (a: Square, b: Square) => Math.max(Math.abs(squareFile(a) - squareFile(b)), Math.abs(squareRank(a) - squareRank(b)));
const centre = (s: Square) => Math.max(Math.abs(squareFile(s) - 3.5), Math.abs(squareRank(s) - 3.5));

/** Ce que la partie a laissé dans la tête : la forme du jour, la dernière erreur, le cadeau adverse, l'allure. */
export function memoire(s: Vue['suivi'], maintenant: number): number[] {
  if (!s?.length) return [0, 0.05, 0, 0, 0.5, 0, 0];
  let forme = 0.05, allure = 1.7, gaffes = 0;
  for (const x of s) { forme += (Math.min(0.5, x.perte) - forme) * 0.12; allure += (Math.log(x.temps + 0.5) - allure) * 0.25; gaffes += +(x.perte > 0.15); }
  const d = s[s.length - 1];
  return [Math.min(1, s.length / 20), forme * 5, Math.min(0.6, d.perte), Math.max(-0.2, Math.min(0.6, maintenant - d.apres)), allure / 3.4, Math.min(5, gaffes) / 5, maintenant - Math.max(...s.map((x) => x.apres))];
}
/** Points de victoire perdus par un coup, et valeur de la position après lui. */
export const apresCoup = (ev: Record<string, number[]>, u: string) => { const a = gain(ev[u][9]); return { perte: Math.max(...Object.values(ev).map((e) => gain(e[9]))) - a, apres: a }; };

export function traits(q: Vue): { ucis: string[]; X: Float32Array; C: Float32Array } {
  const pos: Chess = posOf(q.fen);
  const us = pos.turn;
  const foe = opposite(us);
  const a = pos.board;
  const r7 = (s: Square) => (us === 'white' ? squareRank(s) : 7 - squareRank(s));
  const ucis = Object.keys(q.ev);
  const n = NOMS.length;
  const X = new Float32Array(ucis.length * n);
  const top = PROFS.map((p) => Math.max(...ucis.map((u) => q.ev[u][p - 1])));
  const gtop = top.map(gain);
  const avant = hanging(pos, us);
  const pendA = new Map(avant.map((h) => [h.sq, h.gain]));
  const dTo = q.d ? moveOf(q.d).to : undefined;
  const mien = q.dd ? moveOf(q.dd) : undefined;
  const debut = q.ply < 24 && minorsAndMajors(a) > 10;
  const roiEux = a.kingOf(foe)!;
  const roiMoi = a.kingOf(us)!;
  const zone = kingAttacks(roiEux);
  const roquable = pos.castles.castlingRights.intersect(a[us]).nonEmpty();
  ucis.forEach((u, i) => {
    const m = moveOf(u);
    const e = q.ev[u];
    const role = a.getRole(m.from)!;
    const cap = captureOf(pos, m);
    const to = destOf(pos, m);
    const roque = castlingSide(pos, m);
    const next = after(pos, m);
    const b = next.board;
    const f: number[] = [];
    PROFS.forEach((p, k) => f.push(gtop[k] - gain(e[p - 1])));
    f.push(Math.min(1, (top[0] - e[0]) / 500), Math.min(1, (top[6] - e[9]) / 500), +(e[0] >= top[0] - 1), +(e[9] >= top[6] - 1), gain(e[0]) - gain(e[9]));
    f.push(+(e[0] >= 19990), +(e[9] > 15000), +(e[9] <= -19990), +(e[9] <= -19980 && e[9] > -19990));
    const s = cap ? see(a, m.from, m.to) : 0;
    f.push(cap ? VALUE[cap.role] / 9 : 0, cap ? s / 9 : 0, +(!!cap && dTo === m.to), +(!!cap && VALUE[cap.role] === VALUE[role]), +(!!cap && role === 'pawn'));
    // ce que l'adversaire peut ramasser ensuite, et pourquoi on pourrait ne pas le voir
    const H = next.isEnd() ? [] : hanging(next, us);
    const ici = H.find((h) => h.sq === to);
    const h0 = H[0];
    const nouveau = H.find((h) => h.sq !== to && !pendA.has(h.sq));
    const ancien = H.find((h) => h.sq !== to && pendA.has(h.sq));
    f.push((ici?.gain ?? 0) / 9, (h0?.gain ?? 0) / 9, Math.max(0, (avant[0]?.gain ?? 0) - (h0?.gain ?? 0)) / 9, (pendA.get(m.from) ?? 0) / 9);
    f.push(h0 && h0.by === dTo ? h0.gain / 9 : 0, h0 && dist(h0.by, h0.sq) >= 4 ? h0.gain / 9 : 0, h0 && b.getRole(h0.by) === 'knight' ? h0.gain / 9 : 0, (nouveau?.gain ?? 0) / 9, (ancien?.gain ?? 0) / 9);
    const ech = next.isCheck();
    f.push(+ech, +(ech && !!ici), +!!roque, +!!m.promotion);
    for (const r of ROLES) f.push(+(r === role && !roque));
    const dr = r7(to) - r7(m.from);
    f.push(+((role === 'knight' || role === 'bishop') && r7(m.from) === 0 && dr > 0), +(mien?.to === m.from), +(mien?.to === m.from && mien?.from === to), Math.max(0, -dr) / 7, Math.max(0, dr) / 7, dist(m.from, to) / 7, (centre(m.from) - centre(to)) / 3.5);
    f.push(dTo === undefined ? 0.5 : dist(to, dTo) / 7, mien ? dist(m.from, mien.to) / 7 : 0.5);
    const vues = [...attacksOf(b, to).intersect(b[foe])];
    const cibles = vues.filter((x) => { const r = b.getRole(x)!; return r === 'king' || VALUE[r] > VALUE[role] || attackersTo(b, x, foe).isEmpty(); });
    const val = (x: Square) => Math.min(9, VALUE[b.getRole(x)!]);
    f.push(cibles.length ? Math.max(...cibles.map(val)) / 9 : 0, +(cibles.filter((x) => val(x) >= 3).length >= 2), +vues.some((x) => b.getRole(x) === 'queen'), +(dTo !== undefined && vues.includes(dTo)));
    const pion = role === 'pawn';
    let passe = false;
    if (pion) {
      passe = true;
      for (const p of a.pawn.intersect(a[foe])) if (Math.abs(squareFile(p) - squareFile(m.from)) <= 1 && r7(p) > r7(m.from)) passe = false;
    }
    f.push(+(pion && dr === 2), +(pion && dist(m.from, roiMoi) <= 2 && squareFile(roiMoi) !== 4 && r7(roiMoi) <= 1), +(pion && [0, 7].includes(squareFile(m.from))), passe ? r7(to) / 7 : 0, +(pion && [3, 4].includes(squareFile(to)) && [3, 4].includes(r7(to))));
    f.push(+(roquable && !roque && (role === 'king' || role === 'rook')), (attacksOf(b, to).intersect(zone).size() - attacksOf(a, m.from).intersect(zone).size()) / 8, (attacksOf(b, to).size() - attacksOf(a, m.from).size()) / 14);
    f.push(+attackersTo(b, to, foe).intersect(b.pawn).nonEmpty(), Math.min(3, attackersTo(b, to, us).size()) / 3);
    f.push(+[...attacksOf(b, to).intersect(b[us])].some((x) => pendA.has(x)), +(role === 'queen' && debut), Math.min(6, vues.length) / 6);
    X.set(f, i * n);
  });
  const g10 = ucis.map((u) => gain(q.ev[u][9])).sort((x, y) => y - x);
  const C = Float32Array.from([
    Math.min(1, q.ply / 100), minorsAndMajors(a) / 14, +pos.isCheck(), gtop[6], gtop[0], Math.min(1, (q.pendule ?? 600) / 600), +((q.pendule ?? 600) < 60), Math.min(1, ucis.length / 50),
    Math.min(1, (avant[0]?.gain ?? 0) / 9), g10.length > 1 ? g10[0] - g10[1] : 1, g10.filter((x) => g10[0] - x < 0.05).length / Math.max(1, g10.length), +debut, ...memoire(q.suivi, gtop[6]),
  ]);
  return { ucis, X, C };
}
export { uciOf, moveOf, posOf, withTurn };
