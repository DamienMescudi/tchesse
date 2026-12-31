import { Chess, castlingSide } from 'chessops/chess';
import { parseFen, makeFen, INITIAL_FEN } from 'chessops/fen';
import { makeSan } from 'chessops/san';
import { makeSquare, makeUci, opposite, parseUci, squareFile, squareRank } from 'chessops/util';
import { attacks, between, bishopAttacks, kingAttacks, knightAttacks, pawnAttacks, ray, rookAttacks } from 'chessops/attacks';
import { SquareSet } from 'chessops/squareSet';
import type { Board } from 'chessops/board';
import type { Color, Move, NormalMove, Role, Square } from 'chessops/types';

export { Chess, INITIAL_FEN, makeFen, makeSan, makeSquare, opposite, squareFile, squareRank, between };
export type { Color, Role, Square, Move };

export const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

export const posOf = (fen: string): Chess => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** UCI standard (roque écrit e1g1), pour comparer proprement avec Stockfish. */
export function uciOf(pos: Chess, move: Move): string {
  const side = castlingSide(pos, move);
  if (side && 'from' in move) {
    const rank = squareRank(move.from) * 8;
    return makeSquare(move.from) + makeSquare(rank + (side === 'h' ? 6 : 2));
  }
  return makeUci(move);
}

export const moveOf = (uci: string): NormalMove => parseUci(uci) as NormalMove;

export function after(pos: Chess, move: Move): Chess {
  const p = pos.clone();
  p.play(move);
  return p;
}

/** Case réellement visée (chessops code le roque « roi prend tour »). */
export function destOf(pos: Chess, m: NormalMove): Square {
  const u = uciOf(pos, m);
  return moveOf(u).to;
}

export interface Capture {
  sq: Square;
  role: Role;
  color: Color;
}

export function captureOf(pos: Chess, m: NormalMove): Capture | undefined {
  if (castlingSide(pos, m)) return undefined;
  const target = pos.board.get(m.to);
  if (target) return { sq: m.to, role: target.role, color: target.color };
  if (pos.board.getRole(m.from) === 'pawn' && m.to === pos.epSquare) {
    const sq = m.to + (pos.turn === 'white' ? -8 : 8);
    return { sq, role: 'pawn', color: opposite(pos.turn) };
  }
  return undefined;
}

export function attackersTo(board: Board, sq: Square, color: Color, occ: SquareSet = board.occupied): SquareSet {
  return board[color].intersect(
    rookAttacks(sq, occ)
      .intersect(board.rook.union(board.queen))
      .union(bishopAttacks(sq, occ).intersect(board.bishop.union(board.queen)))
      .union(knightAttacks(sq).intersect(board.knight))
      .union(kingAttacks(sq).intersect(board.king))
      .union(pawnAttacks(opposite(color), sq).intersect(board.pawn)),
  );
}

/** Bilan d'un échange complet sur une case quand `from` prend en premier. */
export function see(board: Board, from: Square, to: Square): number {
  const first = board.get(from);
  const target = board.get(to);
  if (!first) return 0;
  const gain = [target ? VALUE[target.role] : 0];
  let occ = board.occupied.without(from);
  let onSquare = VALUE[first.role];
  let side = opposite(first.color);
  for (;;) {
    const att = attackersTo(board, to, side, occ).intersect(occ);
    let best: Square | undefined;
    let bestVal = Infinity;
    for (const s of att) {
      const v = VALUE[board.getRole(s)!];
      if (v < bestVal) (bestVal = v), (best = s);
    }
    if (best === undefined) break;
    // un roi ne reprend pas sur une case encore défendue
    if (bestVal === VALUE.king && attackersTo(board, to, opposite(side), occ.without(best)).intersect(occ).nonEmpty()) break;
    gain.push(onSquare - gain[gain.length - 1]);
    onSquare = bestVal;
    occ = occ.without(best);
    side = opposite(side);
  }
  for (let i = gain.length - 1; i > 0; i--) gain[i - 1] = -Math.max(-gain[i - 1], gain[i]);
  return gain[0];
}

export const withTurn = (pos: Chess, turn: Color): Chess => {
  if (pos.turn === turn) return pos;
  const p = pos.clone();
  p.turn = turn;
  p.epSquare = undefined;
  return p;
};

export interface Hanging {
  sq: Square;
  role: Role;
  gain: number;
  by: Square;
  defended: boolean;
}

/** Pièces de `color` que l'adversaire gagnerait à prendre s'il avait le trait. */
export function hanging(pos: Chess, color: Color): Hanging[] {
  const foe = opposite(color);
  const p = withTurn(pos, foe);
  const ctx = p.ctx();
  const out: Hanging[] = [];
  for (const sq of p.board[color]) {
    const role = p.board.getRole(sq)!;
    if (role === 'king') continue;
    let best: Hanging | undefined;
    for (const by of attackersTo(p.board, sq, foe)) {
      if (!p.dests(by, ctx).has(sq)) continue;
      const gain = see(p.board, by, sq);
      if (gain > 0 && (!best || gain > best.gain || (gain === best.gain && VALUE[p.board.getRole(by)!] < VALUE[p.board.getRole(best.by)!])))
        best = { sq, role, gain, by, defended: attackersTo(p.board, sq, color).nonEmpty() };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.gain - a.gain);
}

export interface Pin {
  slider: Square;
  front: Square;
  back: Square;
}

/** Alignements : une pièce à longue portée, une pièce devant, une pièce derrière. */
export function alignments(board: Board, by: Color): Pin[] {
  const out: Pin[] = [];
  const foe = board[opposite(by)];
  for (const slider of board[by].intersect(board.bishop.union(board.rook).union(board.queen))) {
    const piece = board.get(slider)!;
    for (const front of attacks(piece, slider, board.occupied).intersect(foe)) {
      const beyond = attacks(piece, slider, board.occupied.without(front)).diff(attacks(piece, slider, board.occupied));
      const back = beyond.intersect(foe).intersect(ray(slider, front)).first();
      if (back !== undefined) out.push({ slider, front, back });
    }
  }
  return out;
}

export function attacksOf(board: Board, sq: Square): SquareSet {
  const p = board.get(sq);
  return p ? attacks(p, sq, board.occupied) : SquareSet.empty();
}

export interface San {
  san: string;
  uci: string;
}

/** Transforme une variante Stockfish en coups lisibles, en s'arrêtant au premier coup illégal. */
export function sanLine(fen: string, ucis: string[], max = 12): San[] {
  const pos = posOf(fen);
  const out: San[] = [];
  for (const u of ucis.slice(0, max)) {
    const m = parseUci(u);
    if (!m || !pos.isLegal(m)) break;
    out.push({ san: makeSan(pos, m), uci: u });
    pos.play(m);
  }
  return out;
}

export const minorsAndMajors = (b: Board) => b.occupied.diff(b.pawn).diff(b.king).size();
