// Reconnaissance de motifs : à partir d'un coup, dire ce qu'il fait vraiment.
import { ray } from 'chessops/attacks';
import type { NormalMove } from 'chessops/types';
import {
  VALUE, after, alignments, attackersTo, attacksOf, captureOf, destOf, hanging, moveOf, opposite, posOf, see, squareFile, squareRank, withTurn,
  type Capture, type Chess, type Color, type Role, type Square,
} from './chess';

export type Motif =
  | { kind: 'mat'; couloir: boolean; etouffe: boolean }
  | { kind: 'fourchette'; by: Square; targets: Square[] }
  | { kind: 'clouage'; pin: { slider: Square; front: Square; back: Square } }
  | { kind: 'enfilade'; pin: { slider: Square; front: Square; back: Square } }
  | { kind: 'decouverte'; slider: Square; target: Square }
  | { kind: 'echec-double' }
  | { kind: 'defenseur'; victim: Square }
  | { kind: 'piegee'; victim: Square }
  | { kind: 'promotion' }
  | { kind: 'gratuit'; victim: Capture; defended: boolean };

/** Le motif principal d'un coup, du plus parlant au moins parlant. */
export function motifOf(pos: Chess, m: NormalMove): Motif | undefined {
  const us = pos.turn;
  const foe = opposite(us);
  const next = after(pos, m);
  const to = destOf(pos, m);
  const cap = captureOf(pos, m);
  const board = next.board;

  if (next.isCheckmate()) {
    const k = board.kingOf(foe)!;
    const home = foe === 'white' ? 0 : 7;
    const giver = board.getRole(to);
    const couloir =
      squareRank(k) === home &&
      squareRank(to) === home &&
      (giver === 'rook' || giver === 'queen') &&
      [-1, 0, 1].every((d) => {
        const f = squareFile(k) + d;
        if (f < 0 || f > 7) return true;
        const s = f + (home === 0 ? 1 : 6) * 8;
        return board[foe].has(s);
      });
    const etouffe = giver === 'knight' && next.ctx().checkers.size() === 1 && attacksOf(board, k).diff(board[foe]).isEmpty();
    return { kind: 'mat', couloir, etouffe };
  }
  if (m.promotion) return { kind: 'promotion' };
  if (next.isCheck() && next.ctx().checkers.moreThanOne()) return { kind: 'echec-double' };

  // prise d'une pièce que rien ne protège vraiment
  if (cap && VALUE[cap.role] >= 3 && see(pos.board, m.from, m.to) >= VALUE[cap.role] - 0.5) {
    return { kind: 'gratuit', victim: cap, defended: attackersTo(pos.board, cap.sq, foe).nonEmpty() };
  }

  const mover = board.getRole(to)!;
  const safe = prenable(next, to) <= 0;

  // fourchette : au moins deux cibles réelles
  const targets: Square[] = [];
  for (const s of attacksOf(board, to).intersect(board[foe])) {
    const role = board.getRole(s)!;
    if (role === 'king') targets.push(s);
    else if (VALUE[role] >= 3 || mover === 'pawn') {
      const undefended = attackersTo(board, s, foe).isEmpty();
      if (VALUE[role] > VALUE[mover] || undefended) targets.push(s);
    }
  }
  if (safe && targets.length >= 2 && mover !== 'king') {
    targets.sort((a, b) => VALUE[board.getRole(b)!] - VALUE[board.getRole(a)!]);
    return { kind: 'fourchette', by: to, targets: targets.slice(0, 3) };
  }

  // attaque à la découverte : une pièce restée en place se met à viser quelque chose
  for (const slider of board[us].without(to)) {
    const r = board.getRole(slider)!;
    if (r !== 'bishop' && r !== 'rook' && r !== 'queen') continue;
    const fresh = attacksOf(board, slider).diff(attacksOf(pos.board, slider)).intersect(board[foe]);
    for (const t of fresh) {
      const tr = board.getRole(t)!;
      if (tr === 'king' || VALUE[tr] > VALUE[r] || (VALUE[tr] >= 3 && attackersTo(board, t, foe).isEmpty())) return { kind: 'decouverte', slider, target: t };
    }
  }

  // clouage / enfilade nouvellement créés
  const had = new Set(alignments(pos.board, us).map((a) => `${a.front}-${a.back}`));
  for (const a of alignments(board, us)) {
    if (had.has(`${a.front}-${a.back}`) || a.slider !== to || !safe) continue;
    const f = board.getRole(a.front)!;
    const b = board.getRole(a.back)!;
    const sl = board.getRole(a.slider)!;
    if (VALUE[f] >= 3 && VALUE[b] > VALUE[f] && VALUE[b] > VALUE[sl]) return { kind: 'clouage', pin: a };
    const backLoose = attackersTo(board, a.back, foe).without(a.front).isEmpty() || VALUE[b] > VALUE[sl];
    if (VALUE[f] > VALUE[b] && VALUE[b] >= 3 && backLoose && (f === 'king' || VALUE[f] > VALUE[sl])) return { kind: 'enfilade', pin: a };
  }

  // capture du défenseur : la pièce prise en protégeait une autre
  if (cap) {
    const was = new Set(hanging(pos, foe).map((h) => h.sq));
    const guarded = attacksOf(pos.board, cap.sq);
    const v = hanging(next, foe).find((h) => !was.has(h.sq) && guarded.has(h.sq) && VALUE[h.role] >= 3);
    if (v) return { kind: 'defenseur', victim: v.sq };
  }

  // pièce piégée : attaquée, sans case de repli
  for (const h of hanging(next, foe)) {
    if (VALUE[h.role] < 3 || next.isCheck()) continue;
    const p = withTurn(next, foe);
    let escape = false;
    for (const d of p.dests(h.sq)) {
      const t = after(p, { from: h.sq, to: d });
      const got = p.board.getRole(d) ? VALUE[p.board.getRole(d)!] : 0;
      if (prenable(t, d) <= got) {
        escape = true;
        break;
      }
    }
    if (!escape && attackersTo(board, h.sq, us).has(to)) return { kind: 'piegee', victim: h.sq };
  }
  return undefined;
}

/** Ce que le camp au trait gagnerait à prendre sur `sq`. */
export function prenable(pos: Chess, sq: Square): number {
  let best = 0;
  const ctx = pos.ctx();
  for (const a of attackersTo(pos.board, sq, pos.turn)) if (pos.dests(a, ctx).has(sq)) best = Math.max(best, see(pos.board, a, sq));
  return best;
}

export interface Ledger {
  /** bilan matériel net pour le camp qui joue le premier coup */
  net: number;
  won: Role[];
  lost: Role[];
  promoted: boolean;
  /** l'adversaire va à dame dans la suite, et la garde */
  subie: boolean;
  /** première prise subie par ce camp */
  firstLoss?: { index: number; cap: Capture; by: Square };
  firstWin?: { index: number; cap: Capture; by: Square };
  /** nombre de coups jusqu'au point calme */
  length: number;
}

/** Suit une variante jusqu'à une position calme et fait les comptes. */
export function ledger(fen: string, ucis: string[], max = 9): Ledger {
  const pos = posOf(fen);
  const us = pos.turn;
  const steps: { cap?: Capture; by: Square; promo?: Role; reprise: boolean; color: Color }[] = [];
  const promus = new Set<Square>();
  for (const u of ucis.slice(0, max + 2)) {
    const m = moveOf(u);
    if (!m || !pos.isLegal(m)) break;
    const pris = captureOf(pos, m);
    // une dame tout juste promue puis reprise ne vaut qu'un pion dans le décompte
    const reprise = !!pris && promus.has(pris.sq);
    const cap = pris && reprise ? { ...pris, role: 'pawn' as Role } : pris;
    if (pris) promus.delete(pris.sq);
    if (m.promotion || promus.delete(m.from)) promus.add(m.to);
    const color = pos.turn;
    pos.play(m);
    steps.push({ cap, by: m.from, promo: m.promotion, reprise, color });
  }
  // dernier point calme : le coup suivant n'est ni une prise ni une promotion
  let stop = steps.length;
  for (let k = Math.min(max, steps.length); k >= 1; k--) {
    const n1 = steps[k];
    if ((!n1 || (!n1.cap && !n1.promo)) && !(steps[k - 1].cap && !n1 && k < 3 && steps.length > k)) {
      stop = k;
      break;
    }
  }
  const won: Role[] = [];
  const lost: Role[] = [];
  let net = 0;
  let promoted = false;
  let subie = false;
  let firstLoss: Ledger['firstLoss'];
  let firstWin: Ledger['firstWin'];
  steps.slice(0, stop).forEach((s, index) => {
    const mine = s.color === us;
    if (s.cap) {
      net += (mine ? 1 : -1) * VALUE[s.cap.role];
      if (s.reprise && mine) (subie = false), (net += 8);
      else if (s.reprise) net -= 8;
      (mine ? won : lost).push(s.cap.role);
      if (mine) firstWin ??= { index, cap: s.cap, by: s.by };
      else firstLoss ??= { index, cap: s.cap, by: s.by };
    }
    if (s.promo) {
      net += (mine ? 1 : -1) * (VALUE[s.promo] - 1);
      if (mine) promoted = true;
      else subie = true;
    }
  });
  return { net, won, lost, promoted, subie, firstLoss, firstWin, length: stop };
}

/** La ligne a → b était-elle bouchée par `via` ? */
export const opensLine = (pos: Chess, from: Square, slider: Square, target: Square) =>
  from !== slider && ray(slider, target).has(from) && !attacksOf(pos.board, slider).has(target);
