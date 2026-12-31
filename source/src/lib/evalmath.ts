// Formules publiques de Lichess (probabilité de gain et précision).
import { decimales } from './langue.svelte';

export interface EngineLine {
  depth: number;
  cp: number | null;
  mate: number | null;
  pv: string[];
}

/** Chances de gain (0–100) du camp au trait. */
export function winPct(l: Pick<EngineLine, 'cp' | 'mate'>): number {
  if (l.mate !== null && l.mate !== undefined) return l.mate > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, l.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export const moveAccuracy = (loss: number) =>
  Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * Math.max(0, loss)) - 3.166924740191411 + 1));

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const std = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};

/**
 * Précision d'un camp : moyenne pondérée par la tension de la position,
 * mélangée à la moyenne harmonique (une gaffe pèse lourd).
 * `wins` = chances des Blancs avant chaque coup (+ position finale).
 */
export function gameAccuracy(wins: number[], accs: { ply: number; acc: number }[]): number | null {
  if (!accs.length) return null;
  const size = Math.max(2, Math.min(8, Math.floor(wins.length / 10)));
  const weight = (ply: number) => {
    const start = Math.max(0, Math.min(wins.length - size, ply - Math.floor(size / 2)));
    return Math.max(0.5, Math.min(12, std(wins.slice(start, start + size))));
  };
  let ws = 0;
  let sum = 0;
  let inv = 0;
  for (const { ply, acc } of accs) {
    const w = weight(ply);
    ws += w;
    sum += acc * w;
    inv += 1 / Math.max(1, acc);
  }
  return (sum / ws + accs.length / inv) / 2;
}

export function evalText(l: Pick<EngineLine, 'cp' | 'mate'>, whiteToMove: boolean): string {
  if (l.mate !== null && l.mate !== undefined) return (l.mate > 0 === whiteToMove ? '+' : '−') + 'M' + Math.abs(l.mate);
  const v = ((l.cp ?? 0) * (whiteToMove ? 1 : -1)) / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + decimales(Math.abs(v), Math.abs(v) >= 10 ? 1 : 2);
}
