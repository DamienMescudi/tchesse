// Le labo : une position qu'on pose, des coups pour les deux camps, des variantes, des flèches et des notes pour expliquer.
// Tout est un arbre : la racine est la position de départ, chaque nœud un coup, son premier enfant la suite principale.
import { ChildNode, emptyHeaders, makeComment, makePgn, Node, parseComment, parsePgn, startingPosition, type CommentShapeColor, type PgnNodeData } from 'chessops/pgn';
import { INITIAL_BOARD_FEN, parseBoardFen, parseFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';
import { parseSquare } from 'chessops/util';
import { legaux } from './atelier';
import { loadDoc, saveDoc } from './backend';
import { Chess, INITIAL_FEN, makeFen, makeSan, makeSquare, moveOf, opposite, posOf, uciOf, withTurn, type Color } from './chess';
import { ouvertureDe } from './book';
import type { Fleche } from './fleches';
import { t } from './langue.svelte';
import type { ParsedGame } from './pgn';

export interface Noeud {
  /** « -- » : un tour passé ; vide à la racine */
  san: string;
  uci: string;
  fen: string;
  note: string;
  dessins: Fleche[];
  suite: Noeud[];
}
export interface Etude {
  id: string;
  /** donné en l'enregistrant ; vide tant qu'elle ne l'est pas */
  nom: string;
  jour: number;
  /** coups ajoutés à la main : au-delà de quelques-uns, on ne la laisse pas se perdre */
  fait: number;
  blancs?: string;
  noirs?: string;
  racine: Noeud;
}
const noeud = (fen: string, san = '', uci = ''): Noeud => ({ san, uci, fen, note: '', dessins: [], suite: [] });
const neuve = (fen: string): Etude => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, nom: '', jour: Date.now(), fait: 0, racine: noeud(fen) });

export const labo = $state({ e: neuve(INITIAL_FEN), /** où l'on est : à chaque étage, le rang de la branche suivie */ chemin: [] as number[], gardees: [] as Etude[] });
let lu: Promise<void> | undefined;
export const entrer = () =>
  (lu ??= loadDoc<{ e: Etude; chemin: number[]; gardees: Etude[] }>('labo').then((d) => {
    if (d?.e?.racine) Object.assign(labo, d);
  }, () => {}));

let timer: ReturnType<typeof setTimeout> | undefined;
/** Range le labo. Une étude enregistrée suit ce qu'on y change. */
export async function ranger() {
  clearTimeout(timer);
  timer = undefined;
  if (!lu) return;
  const i = labo.gardees.findIndex((g) => g.id === labo.e.id);
  const s = $state.snapshot(labo) as typeof labo;
  if (i >= 0) labo.gardees[i] = s.gardees[i] = s.e;
  await saveDoc('labo', s).catch(() => {});
}
function bouge() {
  clearTimeout(timer);
  timer = setTimeout(ranger, 400);
}

// ---------- se promener ----------
export function noeudA(chemin: number[], racine = labo.e.racine): Noeud {
  let n = racine;
  for (const i of chemin) n = n.suite[i] ?? n;
  return n;
}
/** De la racine au nœud, tous les nœuds traversés. */
export function ligneDe(chemin: number[]): Noeud[] {
  const l = [labo.e.racine];
  for (const i of chemin) l.push(l.at(-1)!.suite[i]);
  return l;
}
export function va(chemin: number[]) {
  labo.chemin = chemin;
  bouge();
}
export const recule = () => va(labo.chemin.slice(0, -1));
export const avance = () => va([...labo.chemin, 0]);
export function auBout() {
  const c = [...labo.chemin];
  for (let n = noeudA(c); n.suite.length; n = n.suite[0]) c.push(0);
  va(c);
}
/** La variante d'à côté, au même coup. */
export function voisine(sens: 1 | -1) {
  const c = [...labo.chemin], i = c.pop();
  if (i === undefined) return;
  const n = noeudA(c).suite.length;
  if (n > 1) va([...c, (i + sens + n) % n]);
}

// ---------- jouer ----------
function pousser(san: string, uci: string, fen: string) {
  const n = noeudA(labo.chemin);
  let i = n.suite.findIndex((x) => x.uci === uci && x.san === san);
  if (i < 0) {
    i = n.suite.push(noeud(fen, san, uci)) - 1;
    labo.e.fait++;
  }
  va([...labo.chemin, i]);
}
/** Joue un coup ; s'il y en avait déjà un autre ici, une variante se crée. Rend le coup écrit, ou rien s'il est impossible. */
export function jouer(uci: string): string | null {
  const pos = posOf(noeudA(labo.chemin).fen), m = moveOf(uci);
  if (!pos.isLegal(m)) return null;
  const san = makeSan(pos, m), u = uciOf(pos, m);
  pos.play(m);
  pousser(san, u, makeFen(pos.toSetup()));
  return san;
}
/** Le même camp rejoue : pour montrer une menace. Impossible en échec. */
export const peutPasser = (fen: string) => !posOf(fen).isCheck() && !posOf(fen).isEnd();
function passe(pos: Chess): Chess {
  const p = withTurn(pos, opposite(pos.turn));
  p.halfmoves++;
  if (p.turn === 'white') p.fullmoves++;
  return p;
}
export function passer() {
  const fen = noeudA(labo.chemin).fen;
  if (peutPasser(fen)) pousser('--', '', makeFen(passe(posOf(fen)).toSetup()));
}
/** Une note ou des dessins sur la position où l'on est. */
export function annote(x: Partial<Pick<Noeud, 'note' | 'dessins'>>) {
  Object.assign(noeudA(labo.chemin), x);
  labo.e.fait = Math.max(labo.e.fait, TRAVAIL);
  bouge();
}
/** Efface le coup où l'on est, et tout ce qui le suit. */
export function couper() {
  const c = [...labo.chemin], i = c.pop();
  if (i === undefined) return;
  noeudA(c).suite.splice(i, 1);
  va(c);
}
export const estPrincipale = (chemin: number[]) => chemin.every((i) => i === 0);
/** La branche où l'on est devient la suite principale, à chaque étage. */
export function promouvoir() {
  const c = labo.chemin;
  c.forEach((i, k) => {
    const s = noeudA(c.slice(0, k).map(() => 0)).suite;
    s.unshift(...s.splice(i, 1));
  });
  va(c.map(() => 0));
}

// ---------- ouvrir ----------
/** À partir de là, une étude jamais enregistrée rejoint quand même la liste. */
const TRAVAIL = 6;
/** Change d'étude, sans laisser perdre le travail déjà fait sur celle qu'on quitte. */
function poser(e: Etude, chemin: number[] = []) {
  if (labo.e.id !== e.id && labo.e.fait >= TRAVAIL && !labo.gardees.some((g) => g.id === labo.e.id)) garder('');
  labo.e = e;
  va(chemin);
}
export const ouvrirPosition = (fen: string) => poser(neuve(fen));
export const ouvrirEtude = (id: string) => {
  const g = labo.gardees.find((x) => x.id === id);
  if (g) poser($state.snapshot(g) as Etude);
};
export function ouvrirPartie(g: ParsedGame, ply = -1) {
  const e = neuve(g.startFen);
  e.blancs = g.white;
  e.noirs = g.black;
  let n = e.racine;
  g.moves.forEach((m, i) => (n.suite.push(noeud(g.fens[i + 1], m.san, m.uci)), (n = n.suite[0])));
  poser(e, Array(Math.max(0, ply + 1)).fill(0));
}
/** Enregistre l'étude du moment. Sans nom, elle prend celui de son ouverture ou de ses joueurs. */
export function garder(nom: string) {
  labo.e.nom = nom.trim() || nomDe(labo.e);
  labo.e.jour = Date.now();
  labo.gardees = [$state.snapshot(labo.e) as Etude, ...labo.gardees.filter((g) => g.id !== labo.e.id)];
  bouge();
}
export function jeter(id: string) {
  labo.gardees = labo.gardees.filter((g) => g.id !== id);
  bouge();
}
function nomDe(e: Etude): string {
  if (e.nom) return e.nom;
  if (e.blancs && e.noirs) return `${e.blancs} – ${e.noirs}`;
  const fens = [e.racine.fen];
  for (let n = e.racine; n.suite.length; n = n.suite[0]) fens.push(n.suite[0].fen);
  return ouvertureDe(fens)?.nom ?? t('Untitled position', 'Position sans titre', 'Posición sin título');
}

// ---------- poser les pièces ----------
export interface Pose {
  /** les pièces, au format FEN */
  plateau: string;
  trait: Color;
  roques: Record<'K' | 'Q' | 'k' | 'q', boolean>;
  /** la case où un pion peut être pris en passant */
  passant: string;
}
export const COINS: Record<keyof Pose['roques'], [string, string]> = { K: ['e1', 'h1'], Q: ['e1', 'a1'], k: ['e8', 'h8'], q: ['e8', 'a8'] };
export const DEPART: Pose = { plateau: INITIAL_BOARD_FEN, trait: 'white', roques: { K: true, Q: true, k: true, q: true }, passant: '' };
export function poseDe(fen: string): Pose {
  const [plateau, c, r = '-', p = '-'] = fen.split(' ');
  return { plateau, trait: c === 'b' ? 'black' : 'white', roques: { K: r.includes('K'), Q: r.includes('Q'), k: r.includes('k'), q: r.includes('q') }, passant: p === '-' ? '' : p };
}
const planche = (p: Pose) => parseBoardFen(p.plateau).unwrap();
/** Un roque demande le roi et la tour chez eux. */
export function roquable(p: Pose, k: keyof Pose['roques']): boolean {
  const b = planche(p), c: Color = k < 'a' ? 'white' : 'black', [roi, tour] = COINS[k].map((s) => b.get(parseSquare(s)!));
  return roi?.role === 'king' && roi.color === c && tour?.role === 'rook' && tour.color === c;
}
/** Les cases où la prise en passant est possible : un pion adverse vient d'avancer de deux, un pion à soi le touche. */
export function passants(p: Pose): string[] {
  const b = planche(p), blanc = p.trait === 'white', l: string[] = [];
  for (let c = 0; c < 8; c++) {
    const case_ = (rang: number) => (rang - 1) * 8 + c, [pris, cible, venu] = blanc ? [5, 6, 7] : [4, 3, 2];
    const a = b.get(case_(pris));
    if (a?.role !== 'pawn' || a.color === p.trait || b.get(case_(cible)) || b.get(case_(venu))) continue;
    if ([-1, 1].some((d) => c + d >= 0 && c + d < 8 && b.get(case_(pris) + d)?.role === 'pawn' && b.get(case_(pris) + d)?.color === p.trait)) l.push(makeSquare(case_(cible)));
  }
  return l;
}
export function fenDe(p: Pose): string {
  const r = (['K', 'Q', 'k', 'q'] as const).filter((k) => p.roques[k] && roquable(p, k)).join('');
  return `${p.plateau} ${p.trait === 'white' ? 'w' : 'b'} ${r || '-'} ${passants(p).includes(p.passant) ? p.passant : '-'} 0 1`;
}
/** Ce qui empêche de jouer cette position ; vide si elle est bonne. */
export function souciDe(p: Pose): string {
  const b = planche(p);
  if ([b.white, b.black].some((c) => b.king.intersect(c).size() !== 1)) return t('Each side needs exactly one king.', 'Il faut un roi blanc et un roi noir, un seul de chaque.', 'Hace falta un rey blanco y un rey negro, uno solo de cada.');
  if ([b.white, b.black].some((c) => c.size() > 16)) return t('A side can’t have more than 16 pieces.', 'Un camp ne peut pas avoir plus de 16 pièces.', 'Un bando no puede tener más de 16 piezas.');
  for (const s of b.pawn) if (s < 8 || s > 55) return t('A pawn can’t stand on the first or last rank.', 'Un pion ne peut pas être sur la première ou la dernière rangée.', 'Un peón no puede estar en la primera ni en la última fila.');
  const pos = Chess.fromSetup(parseFen(fenDe(p)).unwrap());
  if (pos.isErr) return p.trait === 'white' ? t('It’s White’s turn, but the black king is already in check.', 'C’est aux Blancs de jouer, mais le roi noir est déjà en échec.', 'Juegan las blancas, pero el rey negro ya está en jaque.') : t('It’s Black’s turn, but the white king is already in check.', 'C’est aux Noirs de jouer, mais le roi blanc est déjà en échec.', 'Juegan las negras, pero el rey blanco ya está en jaque.');
  // au-delà, Stockfish ne suit plus : aucune vraie partie n'en offre autant
  if ((['white', 'black'] as const).some((c) => legaux(withTurn(pos.value as Chess, c)) > 218)) return t('Too many queens: Stockfish can’t read this position.', 'Trop de dames : Stockfish ne sait pas lire cette position.', 'Demasiadas damas: Stockfish no puede leer esta posición.');
  return '';
}

// ---------- lire et écrire ----------
const COULEUR: Record<Fleche['ton'], CommentShapeColor> = { bien: 'green', mal: 'red', bleu: 'blue', toi: 'yellow' };
const TON = Object.fromEntries(Object.entries(COULEUR).map(([k, v]) => [v, k])) as Record<CommentShapeColor, Fleche['ton']>;
function annoter(n: Noeud, l: string[] = []) {
  const c = l.map(parseComment);
  n.note = c.map((x) => x.text.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
  n.dessins = c.flatMap((x) => x.shapes).filter(Boolean).map((s) => ({ de: makeSquare(s.from), vers: makeSquare(s.to), ton: TON[s.color] }));
}
/** Ouvre ce qu'on a collé : une position (FEN) ou une partie (PGN), avec ses variantes et ses notes. Rend la position à retoucher si elle ne se joue pas telle quelle. */
export function lire(brut: string): { pose?: Pose; coupe?: string } {
  const texte = brut.replace(/\r/g, '').replace(/\u00a0/g, ' ').trim();
  const f = parseFen(texte);
  if (f.isOk) {
    const p = poseDe(makeFen(f.value));
    if (souciDe(p)) return { pose: p };
    ouvrirPosition(makeFen(posOf(texte).toSetup()));
    return {};
  }
  const debut = texte.search(/\[\w+ "/), g = parsePgn(debut > 0 ? texte.slice(debut) : texte)[0];
  if (!g || (!g.moves.children.length && !g.headers.has('FEN'))) throw new Error(t('I don’t see a position or a game in there.', 'Je ne vois ni position ni partie là-dedans.', 'Aquí no veo ni una posición ni una partida.'));
  const v = g.headers.get('Variant');
  const dep = startingPosition(g.headers);
  if (dep.isErr || (v && !/^(standard|from position)$/i.test(v))) throw new Error(t('Only standard chess can be opened here.', 'Seules les parties d’échecs classiques s’ouvrent ici.', 'Aquí solo se abren partidas de ajedrez clásico.'));
  const e = neuve(makeFen(dep.value.toSetup()));
  const nom = (k: string) => { const x = g.headers.get(k); return x && x !== '?' ? x : undefined; };
  e.blancs = nom('White');
  e.noirs = nom('Black');
  annoter(e.racine, g.comments);
  let coupe: string | undefined;
  const suivre = (de: Node<PgnNodeData>, vers: Noeud, pos: Chess) => {
    for (const x of de.children) {
      const nul = /^(--|Z0|0000|@@@@)$/.test(x.data.san), m = nul ? undefined : parseSan(pos, x.data.san);
      if (!m && !(nul && !pos.isCheck())) {
        coupe ??= x.data.san;
        continue;
      }
      let apres: Chess;
      if (m) (apres = pos.clone()).play(m);
      else apres = passe(pos);
      const n = noeud(makeFen(apres.toSetup()), m ? makeSan(pos, m) : '--', m ? uciOf(pos, m) : '');
      annoter(n, [...(x.data.startingComments ?? []), ...(x.data.comments ?? [])]);
      vers.suite.push(n);
      suivre(x, n, apres);
    }
  };
  suivre(g.moves, e.racine, dep.value as Chess);
  if (coupe && !e.racine.suite.length) throw new Error(t(`The move “${coupe}” isn’t possible from this position.`, `Le coup « ${coupe} » est impossible depuis cette position.`, `La jugada «${coupe}» es imposible desde esta posición.`));
  poser(e);
  return { coupe };
}
/** L'étude entière, au format des échecs : variantes, notes et flèches comprises. */
export function pgnDe(e: Etude): string {
  const h = emptyHeaders();
  const mot = (n: Noeud) => {
    const c = makeComment({ text: n.note.replace(/[{}]/g, '') || undefined, shapes: n.dessins.map((d) => ({ color: COULEUR[d.ton], from: parseSquare(d.de)!, to: parseSquare(d.vers)! })) });
    return c ? [c] : undefined;
  };
  h.set('Event', e.nom || '?');
  h.set('White', e.blancs ?? '?');
  h.set('Black', e.noirs ?? '?');
  h.set('Result', '*');
  if (e.racine.fen !== INITIAL_FEN) (h.set('SetUp', '1'), h.set('FEN', e.racine.fen));
  const racine = new Node<PgnNodeData>();
  const suivre = (de: Noeud, vers: Node<PgnNodeData>) => de.suite.forEach((n) => {
    const x = new ChildNode<PgnNodeData>({ san: n.san, comments: mot(n) });
    vers.children.push(x);
    suivre(n, x);
  });
  suivre(e.racine, racine);
  return makePgn({ headers: h, comments: mot(e.racine), moves: racine });
}
