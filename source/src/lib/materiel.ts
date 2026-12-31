// Pièces capturées et avance matérielle, lues dans la position.
import { INITIAL_FEN } from './chess';
import type { Role } from './pieces';
const PRIX: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const NOMS: Record<string, Role> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
export interface Materiel { pris: Role[]; plus: number }
/** `depart` : la position d'où la partie est partie, pour ne compter que ce qui a vraiment été pris. */
export function materielDe(fen: string, depart = INITIAL_FEN): Record<'white' | 'black', Materiel> {
  const compte = (f: string) => {
    const n: Record<string, number> = {};
    for (const c of f.split(' ')[0]) n[c] = (n[c] ?? 0) + 1;
    return (l: string, noir: boolean) => n[noir ? l : l.toUpperCase()] ?? 0;
  };
  const [de, avant] = [compte(fen), compte(depart)];
  const pris = (noir: boolean) => Object.keys(PRIX).flatMap((l) => Array(Math.max(0, avant(l, noir) - de(l, noir))).fill(NOMS[l]) as Role[]);
  const valeur = (noir: boolean) => Object.keys(PRIX).reduce((s, l) => s + PRIX[l] * de(l, noir), 0);
  const d = valeur(false) - valeur(true);
  return { white: { pris: pris(true), plus: d }, black: { pris: pris(false), plus: -d } };
}
export const horloge = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
