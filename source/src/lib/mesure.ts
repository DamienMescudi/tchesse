// Sur mesure : reconnaître le type d'une erreur, puis trouver des puzzles qui demandent la même idée.
import { getPuzzles, type Puzzle } from './backend';
import { etiqueter } from './atelier';
import { captureOf, makeSan, minorsAndMajors, moveOf, posOf, type Color, type Role } from './chess';
import type { Tag } from './explain';
import { t } from './langue.svelte';
import { MAUVAIS, type Report } from './report';

export type Motif = 'mat' | 'fourchette' | 'enprise' | 'clouage' | 'enfilade' | 'decouverte' | 'piegee' | 'defenseur' | 'pion' | 'finale';
type Dit = [nom: string, rate: string, permis: string];
const dit = (en: Dit, fr: Dit, es: Dit) => ({ get nom() { return t(en, fr, es)[0]; }, get rate() { return t(en, fr, es)[1]; }, get permis() { return t(en, fr, es)[2]; } });
/** `rate` : l'occasion était pour moi ; `permis` : je l'ai offerte à l'adversaire. */
export const MOTIFS: Record<Motif, { nom: string; rate: string; permis: string }> = {
  mat: dit(['Checkmates', 'You had a checkmate', 'You allowed a checkmate'], ['Mats', 'Tu avais un mat', 'Tu as permis un mat'], ['Mates', 'Tenías un mate', 'Permitiste un mate']),
  fourchette: dit(['Forks', 'You had a fork', 'You allowed a fork'], ['Fourchettes', 'Tu avais une fourchette', 'Tu as permis une fourchette'], ['Ataques dobles', 'Tenías un ataque doble', 'Permitiste un ataque doble']),
  enprise: dit(['Hanging pieces', 'A piece was free to take', 'You left a piece hanging'], ['Pièces en prise', 'Une pièce était à prendre', 'Tu as laissé une pièce en prise'], ['Piezas colgadas', 'Había una pieza que capturar', 'Dejaste una pieza colgada']),
  clouage: dit(['Pins', 'You had a pin', 'You got pinned'], ['Clouages', 'Tu avais un clouage', 'Tu t’es fait clouer'], ['Clavadas', 'Tenías una clavada', 'Te clavaron una pieza']),
  enfilade: dit(['Skewers', 'You had a skewer', 'You allowed a skewer'], ['Enfilades', 'Tu avais une enfilade', 'Tu as permis une enfilade'], ['Enfiladas', 'Tenías una enfilada', 'Permitiste una enfilada']),
  decouverte: dit(['Discoveries', 'You had a discovered attack', 'You allowed a discovered attack'], ['Découvertes', 'Tu avais une attaque à la découverte', 'Tu as permis une attaque à la découverte'], ['Descubiertas', 'Tenías un ataque a la descubierta', 'Permitiste un ataque a la descubierta']),
  piegee: dit(['Trapped pieces', 'You could trap a piece', 'Your piece got trapped'], ['Pièces piégées', 'Tu pouvais piéger une pièce', 'Ta pièce s’est fait piéger'], ['Piezas atrapadas', 'Podías atrapar una pieza', 'Te atraparon una pieza']),
  defenseur: dit(['Defenders', 'You could remove a defender', 'A piece lost its defender'], ['Défenseurs', 'Tu pouvais retirer un défenseur', 'Une pièce a perdu son défenseur'], ['Defensores', 'Podías eliminar un defensor', 'Una pieza se quedó sin defensor']),
  pion: dit(['Passed pawns', 'Your pawn could run', 'You let a pawn run'], ['Pions passés', 'Ton pion pouvait filer', 'Tu as laissé filer un pion'], ['Peones pasados', 'Tu peón podía escaparse', 'Dejaste escapar un peón']),
  finale: dit(['Endgames', 'The endgame turned here', 'The endgame turned here'], ['Finales', 'La finale a basculé ici', 'La finale a basculé ici'], ['Finales', 'El final cambió aquí', 'El final cambió aquí']),
};

export interface Erreur {
  id: string;
  partie: string;
  /** tel qu'il est rangé dans la partie : l'écran le traduit s'il s'agit d'un bot */
  contre: string;
  /** adresse de la partie, si elle vient de Chess.com */
  lien?: string;
  ply: number;
  /** la position où je me suis trompé, ce que j'ai joué, ce qu'il fallait jouer */
  fen: string;
  joue: string;
  joueSan: string;
  bon: string;
  bonSan: string;
  moi: Color;
  motif: Motif;
  permis: boolean;
  /** les thèmes Lichess à travailler */
  themes: string[];
  /** ce à quoi un puzzle doit ressembler : la phase, la pièce qui frappe, le nombre de pièces */
  phase: string[];
  role?: Role;
  pieces: number;
  /** longueur du mat, s'il y en a un */
  mat?: number;
  /** points de chances de gain perdus */
  cout: number;
}

const PERMIS: Partial<Record<Tag, Motif>> = { 'mat-permis': 'mat', couloir: 'mat', 'en-prise': 'enprise', menace: 'enprise', defenseur: 'defenseur', fourchette: 'fourchette', clouage: 'clouage', enfilade: 'enfilade', decouverte: 'decouverte', piegee: 'piegee', promotion: 'pion' };
const PHASES = ['middlegame', 'endgame', 'pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame'];
const tactique = (t: string[]): Motif | undefined =>
  t.includes('mate') ? 'mat' : t.includes('fork') ? 'fourchette' : t.includes('skewer') ? 'enfilade' : t.includes('pin') ? 'clouage' : t.some((x) => ['discoveredAttack', 'discoveredCheck', 'doubleCheck'].includes(x)) ? 'decouverte' : t.includes('hangingPiece') ? 'enprise' : t.includes('promotion') ? 'pion' : undefined;
const franche = (t: string[]) => (tactique(t) === 'enprise' ? undefined : tactique(t));

/** Les thèmes d'une suite : les deux premiers coups pour l'idée, toute la suite pour savoir si elle mate. */
function lire(fen: string, suite: string[] | undefined): string[] {
  if (!suite?.length) return [];
  const impair = (n: number) => suite.slice(0, Math.min(n, suite.length) - (Math.min(n, suite.length) % 2 ? 0 : 1));
  const tout = etiqueter(fen, impair(9));
  return tout.includes('mate') ? tout : etiqueter(fen, impair(3));
}

/** Mes erreurs dans une partie ; `floues` compte celles qui n'ont pas de tactique précise, donc pas de puzzle fiable. */
export function erreursDe(r: Report, contre: string): { liste: Erreur[]; floues: number } {
  const liste: Erreur[] = [];
  let floues = 0;
  for (const p of r.plies) {
    if (p.color !== r.me || !MAUVAIS.includes(p.verdict) || (p.loss < 8 && p.verdict !== 'rate') || !p.note.correct?.length) continue;
    const fen = r.game.fens[p.ply], apres = r.game.fens[p.ply + 1];
    const mien = lire(fen, p.note.correct), sien = lire(apres, p.note.punition);
    const tag = p.note.tag as Tag;
    let permis = false;
    let motif: Motif | undefined;
    if (tag === 'mat-rate') motif = 'mat';
    else if (tag === 'occasion') motif = tactique(mien) ?? (captureOf(posOf(fen), moveOf(p.note.correct[0])) ? 'enprise' : undefined);
    else if (PERMIS[tag]) (permis = true), (motif = PERMIS[tag]);
    // sans mot clair du rapport, une simple reprise ne suffit pas : il faut une vraie tactique
    else if (franche(sien)) (permis = true), (motif = franche(sien));
    else motif = franche(mien);
    const la = permis ? sien : mien, ou = permis ? apres : fen, suite = permis ? p.note.punition : p.note.correct;
    if (!motif && la.includes('endgame')) motif = 'finale';
    if (!motif) {
      floues++;
      continue;
    }
    const pos = posOf(ou);
    const phase = la.length ? la.filter((x) => PHASES.includes(x)) : minorsAndMajors(pos.board) > 6 ? ['middlegame'] : ['endgame'];
    const n = la.includes('mate') ? Math.ceil((suite!.length + (suite!.length % 2 ? 0 : -1)) / 2) : 2;
    const cible = phase.find((x) => x !== 'endgame' && x.endsWith('Endgame'));
    const themes: Record<Motif, string[]> = {
      mat: la.includes('backRankMate') || tag === 'couloir' ? ['backRankMate'] : la.includes('smotheredMate') ? ['smotheredMate'] : [`mateIn${Math.min(3, n)}`],
      fourchette: ['fork'], enprise: ['hangingPiece'], clouage: ['pin'], enfilade: ['skewer'], decouverte: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'],
      piegee: ['trappedPiece'], defenseur: permis ? ['hangingPiece'] : ['capturingDefender', 'deflection'], pion: ['advancedPawn', 'promotion'], finale: [cible ?? 'endgame'],
    };
    const avant = posOf(fen);
    liste.push({
      id: `${r.game.id}-${p.ply}`, partie: r.game.id, contre, lien: r.game.link, ply: p.ply, fen, joue: p.uci, joueSan: p.san, bon: p.note.correct[0], bonSan: makeSan(avant, moveOf(p.note.correct[0])), moi: r.me,
      motif, permis, themes: themes[motif], phase, role: suite?.[0] ? pos.board.getRole(moveOf(suite[0]).from) : undefined, pieces: pos.board.occupied.size(), mat: la.includes('mate') ? n : undefined, cout: p.loss,
    });
  }
  return { liste, floues };
}

/** À quel point un puzzle rappelle une erreur. */
export function ressemble(p: Puzzle, e: Erreur, cible: number): number {
  const pos = posOf(p.fen);
  pos.play(moveOf(p.moves[0]));
  let s = 0;
  for (const x of e.phase) if (p.themes.includes(x)) s += x === 'middlegame' || x === 'endgame' ? 3 : 2;
  if (e.phase[0] && !p.themes.includes(e.phase[0])) s -= 1;
  if (e.role && pos.board.getRole(moveOf(p.moves[1]).from) === e.role) s += 3;
  s -= Math.abs(pos.board.occupied.size() - e.pieces) / 5;
  s -= Math.abs(p.rating - cible) / 120;
  return s + (p.plays > 500 ? 0.5 : 0);
}

export interface Etape {
  p: Puzzle;
  e: Erreur;
  ok?: boolean;
}
export const TAILLE = 10;
/** Répartit la série entre les types d'erreurs, selon ce qu'ils ont coûté, sans jamais en laisser un prendre toute la place. */
export function repartir(erreurs: Erreur[], taille = TAILLE): Erreur[] {
  const par = new Map<Motif, Erreur[]>();
  for (const e of [...erreurs].sort((a, b) => b.cout - a.cout)) par.set(e.motif, [...(par.get(e.motif) ?? []), e]);
  const groupes = [...par.values()].map((l) => ({ l, poids: l.reduce((s, e) => s + Math.min(40, Math.max(10, e.cout)), 0), pris: 0 }));
  const out: Erreur[] = [];
  const max = groupes.length > 2 ? Math.ceil(taille * 0.4) : taille;
  while (out.length < taille && groupes.length) {
    // le groupe le plus en retard sur sa part, sauf celui qu'on vient de servir
    const dernier = out[out.length - 1]?.motif;
    const libres = groupes.filter((g) => g.pris < max);
    const g = (libres.filter((x) => x.l[0].motif !== dernier).length ? libres.filter((x) => x.l[0].motif !== dernier) : libres.length ? libres : groupes).reduce((a, b) => (b.poids / (b.pris + 1) > a.poids / (a.pris + 1) ? b : a));
    out.push(g.l[g.pris++ % g.l.length]);
  }
  return out;
}
/** Compose la série : pour chaque erreur, le puzzle qui lui ressemble le plus parmi des dizaines, du plus facile au plus dur. */
export async function composer(erreurs: Erreur[], elo: number, vus: string[]): Promise<Etape[]> {
  // peu d'erreurs, petite série : dix fois la même idée lasserait
  const plan = repartir(erreurs, Math.min(TAILLE, erreurs.length * 3));
  const pris = new Set<string>();
  const out: Etape[] = [];
  for (const [i, e] of plan.entries()) {
    const cible = Math.max(500, Math.min(2700, elo - 120 + Math.round((200 * i) / Math.max(1, plan.length - 1))));
    let lot: Puzzle[] = [];
    for (const large of [90, 220, 500]) {
      const skip = [...vus.slice(-3000), ...pris];
      lot = await getPuzzles({ min: cible - large, max: cible + large, any: e.themes, none: e.motif === 'mat' ? [] : e.motif === 'finale' ? ['mate', 'hangingPiece'] : ['mate'], count: 40, minPop: 70, skip });
      if (lot.length >= 8) break;
    }
    const p = lot.map((x) => ({ x, s: ressemble(x, e, cible) })).sort((a, b) => b.s - a.s)[0]?.x;
    if (!p) continue;
    pris.add(p.id);
    out.push({ p, e });
  }
  return out;
}
