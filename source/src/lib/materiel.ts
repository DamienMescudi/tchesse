// Pièces capturées et avance matérielle, lues dans la position.
import type { Role } from './pieces';
const DEPART: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const PRIX: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const NOMS: Record<string, Role> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
export interface Materiel { pris: Role[]; plus: number }
export function materielDe(fen: string): Record<'white' | 'black', Materiel> {
  const n: Record<string, number> = {};
  for (const c of fen.split(' ')[0]) n[c] = (n[c] ?? 0) + 1;
  const de = (l: string, noir: boolean) => n[noir ? l : l.toUpperCase()] ?? 0;
  const pris = (noir: boolean) => Object.keys(DEPART).flatMap((l) => Array(Math.max(0, DEPART[l] - de(l, noir))).fill(NOMS[l]) as Role[]);
  const valeur = (noir: boolean) => Object.keys(PRIX).reduce((s, l) => s + PRIX[l] * de(l, noir), 0);
  const d = valeur(false) - valeur(true);
  return { white: { pris: pris(true), plus: d }, black: { pris: pris(false), plus: -d } };
}
export const horloge = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
