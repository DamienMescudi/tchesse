// L'atelier : tirer un puzzle d'une vraie partie.
// Stockfish dit quel est le meilleur coup ; un puzzle existe quand ce coup est le seul bon, et
// il dure tant que la réponse suivante reste unique elle aussi.
import { attackersTo, captureOf, makeFen, minorsAndMajors, moveOf, opposite, posOf, squareRank, uciOf, VALUE, after, type Chess, type Color } from './chess';
import type { Moment, Puzzle } from './backend';
import { winPct, type EngineLine } from './evalmath';
import { t } from './langue.svelte';
import { motifOf } from './tactics';

/** Renvoie, pour chaque position, les meilleurs coups de Stockfish ; null si l'analyse a été coupée. */
export type Analyser = (fens: string[]) => Promise<EngineLine[][] | null>;

export interface Regle {
  /** avance du bon coup sur le deuxième, en points de chances de gain */
  ecart: number;
  /** la même avance, à partir du deuxième coup à trouver */
  suite: number;
  /** chances de gain minimales après le bon coup */
  gagnant: number;
  /** nombre maximal de coups à trouver */
  max: number;
}
export const REGLE: Regle = { ecart: 30, suite: 20, gagnant: 70, max: 6 };
/** Pour une gaffe à rejouer : la bonne réponse peut n'être « que » de tenir la position. L'écart est celui d'une « erreur » dans le rapport. */
export const REGLE_GAFFE: Regle = { ecart: 10, suite: 10, gagnant: 0, max: 5 };

export interface Chantier {
  /** position de départ, au joueur de trouver */
  fen: string;
  /** avis de Stockfish sur cette position, si on l'a déjà */
  lignes?: EngineLine[];
  /** la solution : mon coup, la réponse, mon coup… ; finit toujours par un coup à trouver */
  coups: string[];
  mat: boolean;
  /** au moins une étape avait plusieurs bonnes réponses, et la solution s'arrête juste avant */
  coupe: boolean;
  /** dès le premier coup, il n'y avait rien à chercher */
  oblige?: boolean;
}
export const chantier = (fen: string, lignes?: EngineLine[]): Chantier => ({ fen, lignes, coups: [], mat: false, coupe: false });

/** Le meilleur coup est-il le seul bon ? */
export function seulBon(pos: Chess, l: EngineLine[], r: Regle): boolean {
  if (!l[0]) return false;
  if (l[0].mate === 1) return true; // tous les mats en un sont acceptés comme réponse
  const w = winPct(l[0]);
  if (w < r.gagnant) return false;
  if (!l[1]) return legaux(pos) === 1;
  return w - winPct(l[1]) >= r.ecart;
}
export function legaux(pos: Chess): number {
  let n = 0;
  for (const d of pos.allDests().values()) n += d.size();
  return n;
}

/**
 * Déroule plusieurs solutions de front : à chaque tour, une seule analyse pour toutes les
 * positions en attente, ce qui occupe tous les cœurs.
 */
export async function derouler(liste: Chantier[], analyser: Analyser, r: Regle = REGLE): Promise<boolean> {
  // `force` : pour chaque coup à trouver, dit s'il n'y avait rien à chercher (coup obligatoire, ou roi qui sort d'un échec)
  type Cours = { c: Chantier; pos: Chess; force: boolean[]; lignes?: EngineLine[] };
  let cours: Cours[] = liste.map((c) => ({ c, pos: posOf(c.fen), force: [], lignes: c.lignes }));
  const tous = cours;
  let complet = true;
  while (cours.length) {
    const attente = cours.filter((x) => !x.lignes);
    if (attente.length) {
      const res = await analyser(attente.map((x) => makeFen(x.pos.toSetup())));
      if (!res) {
        complet = false;
        break;
      }
      attente.forEach((x, i) => (x.lignes = res[i]));
    }
    cours = cours.filter((x) => {
      const l = x.lignes!;
      x.lignes = undefined;
      if (!seulBon(x.pos, l, x.c.coups.length ? { ...r, ecart: r.suite } : r)) {
        x.c.coupe = true;
        return false;
      }
      const m = moveOf(l[0].pv[0]);
      const oblige = legaux(x.pos) === 1 || (x.pos.isCheck() && !captureOf(x.pos, m));
      if (oblige && !x.c.coups.length) x.c.oblige = true;
      x.force.push(oblige);
      x.c.coups.push(uciOf(x.pos, m));
      x.pos.play(m);
      if (x.pos.isEnd()) {
        x.c.mat = x.pos.isCheckmate();
        return false;
      }
      if (x.force.length >= r.max) return false;
      // la meilleure défense, que Stockfish vient de donner dans la même variante
      const rep = l[0].pv[1] && moveOf(l[0].pv[1]);
      if (!rep || !x.pos.isLegal(rep)) return false;
      x.c.coups.push(uciOf(x.pos, rep));
      x.pos.play(rep);
      return !x.pos.isEnd();
    });
  }
  for (const { c, force } of tous) {
    if (c.coups.length % 2 === 0) c.coups.pop();
    // la solution ne traîne pas sur un coup où il n'y avait rien à chercher
    while (!c.mat && force.length > 1 && force[force.length - 1]) {
      force.pop();
      c.coups.splice(-2);
    }
  }
  return complet;
}

// ---------- ce qu'il y a dans un puzzle ----------
const materiel = (pos: Chess, c: Color) => {
  let n = 0;
  for (const s of pos.board[c]) n += VALUE[pos.board.getRole(s)!];
  return n - VALUE.king;
};
const bilan = (pos: Chess, c: Color) => materiel(pos, c) - materiel(pos, opposite(c));

const MOTIF: Record<string, string> = { fourchette: 'fork', clouage: 'pin', decouverte: 'discoveredAttack', 'echec-double': 'doubleCheck', promotion: 'promotion' };
/**
 * Les thèmes d'un puzzle, avec les mots de Lichess. `fen` : au joueur de trouver ; `sol` : sa solution.
 * Seuls les thèmes reconnus de façon fiable sont donnés.
 */
export function etiqueter(fen: string, sol: string[]): string[] {
  const t = new Set<string>();
  const pos = posOf(fen);
  const moi = pos.turn;
  const depart = bilan(pos, moi);
  const n = Math.ceil(sol.length / 2);
  t.add(n === 1 ? 'oneMove' : n === 2 ? 'short' : n === 3 ? 'long' : 'veryLong');
  phase(pos).forEach((x) => t.add(x));
  /** cases où une pièce doit tomber plus tard pour que le thème soit vrai */
  const promis: [number, string][] = [];
  let gratuit = 0;
  sol.forEach((u, i) => {
    const m = moveOf(u);
    if (i % 2 === 0) {
      const k = motifOf(pos, m);
      const role = pos.board.getRole(m.from);
      const cap = captureOf(pos, m);
      if (cap) for (const [sq, th] of promis) if (sq === cap.sq) t.add(th);
      if (k?.kind === 'mat') {
        if (k.couloir && couloirNet(after(pos, m))) t.add('backRankMate');
        if (k.etouffe) t.add('smotheredMate');
      } else if (k?.kind === 'gratuit') {
        if (i === 0 && !k.defended && !pos.isCheck()) gratuit = VALUE[k.victim.role];
      } else if (k?.kind === 'enfilade') promis.push([k.pin.back, 'skewer']);
      else if (k && MOTIF[k.kind]) t.add(MOTIF[k.kind]);
      if (m.promotion) {
        t.add('promotion');
        if (m.promotion !== 'queen') t.add('underPromotion');
      }
      if (role === 'pawn' && [1, 6].includes(squareRank(m.to))) t.add('advancedPawn');
      if (role === 'pawn' && m.to === pos.epSquare) t.add('enPassant');
      if (k?.kind === 'decouverte' && after(pos, m).isCheck() && !after(pos, m).ctx().checkers.has(m.to)) t.add('discoveredCheck');
    }
    pos.play(m);
    // sacrifice : encore deux points de moins qu'au départ, même après mon coup suivant
    if (i % 2 === 0 && i > 0 && !m.promotion && bilan(pos, moi) - depart <= -2) t.add('sacrifice');
  });
  if (gratuit && bilan(pos, moi) - depart >= gratuit - 1) t.add('hangingPiece');
  if (pos.isCheckmate()) {
    t.add('mate');
    t.add(`mateIn${Math.min(n, 5)}`);
  }
  return [...t];
}
/** Mat du couloir : devant le roi, rien que ses propres pièces, et aucune n'est attaquée. */
function couloirNet(pos: Chess): boolean {
  const k = pos.board.kingOf(pos.turn)!;
  const rang = pos.turn === 'white' ? 1 : 6;
  return [-1, 0, 1].every((d) => {
    const f = (k & 7) + d;
    return f < 0 || f > 7 || attackersTo(pos.board, rang * 8 + f, opposite(pos.turn)).isEmpty();
  });
}
function phase(pos: Chess): string[] {
  const b = pos.board;
  const n = minorsAndMajors(b);
  if (n > 6) return ['middlegame'];
  const seuls = (...r: ('knight' | 'bishop' | 'rook' | 'queen')[]) => {
    const autres = b.occupied.diff(b.pawn).diff(b.king);
    return autres.nonEmpty() && r.every((x) => b[x].nonEmpty()) && r.reduce((s, x) => s.diff(b[x]), autres).isEmpty();
  };
  const f = n === 0 ? 'pawnEndgame' : seuls('rook') ? 'rookEndgame' : seuls('bishop') ? 'bishopEndgame' : seuls('knight') ? 'knightEndgame' : seuls('queen') ? 'queenEndgame' : seuls('queen', 'rook') ? 'queenRookEndgame' : '';
  if (f === 'queenRookEndgame' && b.queen.size() !== 1) return ['endgame'];
  return f ? ['endgame', f] : ['endgame'];
}

// ---------- niveau estimé ----------
/** Ce qui rend un puzzle facile ou dur, en chiffres. */
export function traits(fen: string, sol: string[]): number[] {
  const pos = posOf(fen);
  const moi = pos.turn;
  const depart = bilan(pos, moi);
  const n = Math.ceil(sol.length / 2);
  let echecs = 0;
  let prises = 0;
  let calmes = 0;
  let choix = 0;
  let recul = 0;
  let reponses = 0;
  let pire = 0;
  let premier = [0, 0, 0, 0];
  const avant = moi === 'white' ? 1 : -1;
  const pieces = pos.board.occupied.size();
  const roles = [0, 0, 0, 0, 0];
  sol.forEach((u, i) => {
    const m = moveOf(u);
    if (i % 2 === 0) {
      const cap = captureOf(pos, m);
      const ech = after(pos, m).isCheck();
      if (ech) echecs++;
      if (cap) prises++;
      if (!ech && !cap && !m.promotion) calmes++;
      choix += Math.log(legaux(pos));
      const role = pos.board.getRole(m.from)!;
      if ((squareRank(m.to) - squareRank(m.from)) * avant < 0) recul++;
      roles[['pawn', 'knight', 'bishop', 'rook', 'queen'].indexOf(role)]++;
      if (i === 0) {
        const k = motifOf(pos, m);
        premier = [+ech, cap ? VALUE[cap.role] : 0, +(k?.kind === 'gratuit'), +(!ech && !cap)];
      }
    } else reponses += Math.log(Math.max(1, legaux(pos)));
    pos.play(m);
    if (i % 2 === 1) pire = Math.min(pire, bilan(pos, moi) - depart);
  });
  const mat = +pos.isCheckmate();
  return [
    1, n, n * n, +(n === 1), mat, mat * n, mat * +(n === 1), echecs / n, prises / n, calmes, calmes / n, choix / n, recul, sol.length > 1 ? reponses / (n - 1 || 1) : 0,
    Math.min(9, -pire), +(pire <= -2), ...premier, pieces, pieces * n, ...roles.slice(0, 5).map((x) => x / n), bilan(pos, moi) - depart, depart,
  ];
}
/** Appris sur 48 000 puzzles Lichess ; erreur moyenne : 300 points. */
const POIDS = [516.5, 223.36, -13.45, 373.27, -191.52, -15.89, -300.05, 96.4, -62.25, -41.25, 511.15, 186.95, 63.78, 90.26, -13.52, 33.76, -73.25, -5.8, -23.85, -61.53, -14.47, 6.18, -82.1, -189.75, -131.3, -193.26, -135.02, -31.33, -20.78];
export const estimer = (fen: string, sol: string[]) => Math.max(500, Math.min(2800, Math.round(traits(fen, sol).reduce((s, v, i) => s + v * POIDS[i], 0) / 50) * 50));

// ---------- de la partie au puzzle ----------
export type Difficulte = 'facile' | 'moyen' | 'dur';
export const DIFFICULTES: Record<Difficulte, string> = {
  get facile() { return t('Easy', 'Facile', 'Fácil'); },
  get moyen() { return t('Medium', 'Moyen', 'Medio'); },
  get dur() { return t('Hard', 'Difficile', 'Difícil'); },
};
/** Un mat se voit plus vite qu'un gain de matériel : à chacun ses seuils. */
export const difficulteDe = (niveau: number, mat = false): Difficulte => (niveau < (mat ? 1150 : 1450) ? 'facile' : niveau < (mat ? 1450 : 1800) ? 'moyen' : 'dur');
const CENTRE: Record<Difficulte, [number, number]> = { facile: [1300, 950], moyen: [1600, 1300], dur: [2000, 1600] };

/** Pourquoi une position n'a pas donné de puzzle. */
export type Refus = 'plusieurs' | 'court' | 'facile';
export interface Essai {
  m: Moment;
  /** position avant la faute, la faute, position à résoudre */
  avant: string;
  faute: string;
  fen: string;
}
/** Rejoue la partie jusqu'à la faute. */
export function preparer(m: Moment): Essai | null {
  const pos = posOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  for (let i = 0; i < m.ply; i++) pos.play(moveOf(m.partie.coups[i]));
  const avant = makeFen(pos.toSetup());
  const faute = m.partie.coups[m.ply];
  if (!faute || !pos.isLegal(moveOf(faute))) return null;
  pos.play(moveOf(faute));
  return pos.isEnd() ? null : { m, avant, faute, fen: makeFen(pos.toSetup()) };
}

/**
 * Garde les moments qui ont le plus de chances de donner la difficulté voulue. Dans la partie, le
 * joueur a le plus souvent trouvé la punition : la suite jouée donne une idée du puzzle, sans Stockfish.
 */
export function presager(moments: Moment[], d: Difficulte, garder: number): Moment[] {
  const loin = moments.map((m) => {
    const e = m.genre > 10 ? null : preparer(m);
    const suite = m.partie.coups.slice(m.ply + 1, m.ply + 4);
    if (!e || suite.length < 3) return { m, k: m.genre > 10 ? 0 : 999 };
    const mat = m.genre !== 2 && m.genre !== 3;
    const v = estimer(e.fen, suite);
    return { m, k: difficulteDe(v, mat) === d ? 0 : Math.abs(v - CENTRE[d][+mat]) };
  });
  return loin.sort((a, b) => a.k - b.k).slice(0, garder).map((x) => x.m);
}

/**
 * Cherche des puzzles dans un lot de moments. Un premier coup d'œil rapide écarte la plupart
 * des positions, puis Stockfish vérifie sérieusement chaque étape de celles qui restent.
 */
export async function fabriquer(moments: Moment[], vite: Analyser, fort: Analyser, suivi: { lot?: (essais: Essai[]) => void; avis?: (e: Essai, r: Refus | Puzzle) => void } = {}): Promise<Puzzle[] | null> {
  const dire = suivi.avis;
  const essais = moments.map(preparer).filter((e): e is Essai => {
    if (!e) return false;
    const pos = posOf(e.fen);
    // déjà une tour de plus : il n'y a plus rien à trouver
    if (bilan(pos, pos.turn) < 5) return true;
    dire?.(e, 'facile');
    return false;
  });
  suivi.lot?.(essais);
  const vus = await vite(essais.map((e) => e.fen));
  if (!vus) return null;
  const large = { ...REGLE, ecart: REGLE.ecart - 10, gagnant: REGLE.gagnant - 8 };
  const bons = essais.filter((e, i) => {
    if (seulBon(posOf(e.fen), vus[i], large)) return true;
    dire?.(e, 'plusieurs');
    return false;
  });
  const chantiers = bons.map((e) => chantier(e.fen));
  if (!(await derouler(chantiers, fort))) return null;
  const out: Puzzle[] = [];
  chantiers.forEach((c, i) => {
    const e = bons[i];
    const veutMat = [1, 4, 5].includes(e.m.genre);
    // un mat promis doit aller au bout ; ailleurs, au moins deux coups à trouver
    if (!c.coups.length || (veutMat && !c.mat)) return dire?.(e, 'plusieurs');
    if (!c.mat && (c.oblige || c.coups.length < 3)) return dire?.(e, 'court');
    const { id, blancs, noirs, eb, en, date, tournoi } = e.m.partie;
    const p: Puzzle = {
      id: `cree-${id}-${e.m.ply}`, fen: e.avant, moves: [e.faute, ...c.coups], rating: estimer(e.fen, c.coups), themes: etiqueter(e.fen, c.coups), plays: 0,
      origine: { partie: id, ply: e.m.ply, blancs, noirs, eb, en, date, tournoi },
    };
    out.push(p);
    dire?.(e, p);
  });
  return out;
}
