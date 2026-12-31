import type { Color } from './chess';
import type { ParsedGame } from './pgn';
import type { Report } from './report';
export type Vue =
  | { nom: 'accueil' } | { nom: 'reglages' } | { nom: 'jouer'; /** une position du labo, à la place du début */ depart?: string } | { nom: 'labo'; /** une partie à y ouvrir, et le coup où se placer */ partie?: ParsedGame; ply?: number; cote?: Color } | { nom: 'analyse'; pgn?: string; /** mon camp, quand le PGN ne le dit pas */ moi?: Color; id?: string; lance?: boolean } | { nom: 'rapport'; rapport: Report; /** coup à montrer d'abord */ ply?: number } | { nom: 'puzzles' } | { nom: 'succes' } | { nom: 'mesure' }
  | { nom: 'rafale' } | { nom: 'libre'; themes?: string[] } | { nom: 'revanche' } | { nom: 'creer' };
let vue = $state.raw<Vue>({ nom: 'accueil' });
let cle = $state(0);
export const nav = {
  get vue() {
    return vue;
  },
  get cle() {
    return cle;
  },
};
export function aller(v: Vue) {
  vue = v;
  cle++;
}
