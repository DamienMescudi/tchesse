// Les puzzles créés dans l'atelier : la recherche, la réserve d'avance, et la collection (data/creations.json).
import { analyse, cancelAnalysis, loadDoc, partiesTirer, saveDoc, type Puzzle } from './backend';
import { difficulteDe, fabriquer, presager, type Difficulte, type Essai, type Refus } from './atelier';
import { t } from './langue.svelte';

export type Sorte = 'tout' | 'mat' | 'gain' | 'finale';
export const SORTES: Record<Sorte, string> = {
  get tout() { return t('Random', 'Au hasard', 'Al azar'); },
  get mat() { return t('Checkmate', 'Mat', 'Mate'); },
  get gain() { return t('Advantage', 'Gain', 'Ventaja'); },
  get finale() { return t('Endgame', 'Finale', 'Final'); },
};
/** les genres de moments à fouiller (voir Moment.genre) */
const GENRES: Record<Exclude<Sorte, 'tout'>, Record<Difficulte, number[]>> = {
  mat: { facile: [1, 4, 4], moyen: [4, 5], dur: [5] },
  gain: { facile: [2], moyen: [2, 12], dur: [12] },
  finale: { facile: [3], moyen: [3, 13], dur: [13] },
};
/** « Au hasard » choisit d'abord un type, sinon les mats, bien plus rapides à trouver, prendraient toute la place. */
const auSort = (d: Difficulte) => (d === 'dur' ? (['gain', 'finale'] as const) : (['mat', 'gain', 'finale'] as const))[Math.floor(Math.random() * (d === 'dur' ? 2 : 3))];
const sorteDe = (p: Puzzle): Sorte => (p.themes.includes('mate') ? 'mat' : p.themes.includes('endgame') ? 'finale' : 'gain');

export interface Creation {
  p: Puzzle;
  le: number;
  etat: 'neuf' | 'reussi' | 'rate';
}
export const creations = $state<{ liste: Creation[] }>({ liste: [] });
let lues: Promise<void> | undefined;
export const chargerCreations = () => (lues ??= loadDoc<Creation[]>('creations').then((l) => {
  creations.liste = l ?? [];
}));
const garder = () => saveDoc('creations', $state.snapshot(creations.liste)).catch(() => {});
export function ajouter(p: Puzzle) {
  creations.liste = [{ p, le: Date.now(), etat: 'neuf' as const }, ...creations.liste.filter((c) => c.p.id !== p.id)].slice(0, 300);
  void garder();
}
/** Note le résultat ; vrai si c'est la première fois que ce puzzle est joué. */
export function jouer(id: string, ok: boolean): boolean {
  const c = creations.liste.find((x) => x.p.id === id);
  if (!c) return true;
  const premiere = c.etat === 'neuf';
  c.etat = ok ? 'reussi' : 'rate';
  void garder();
  return premiere;
}

// ---------- la recherche ----------
/** trouvés en cherchant autre chose, ou d'avance */
let reserve: Puzzle[] = [];
let tour = 0;
const LOT = 40;
const va = (p: Puzzle, s: Sorte, d: Difficulte) => sorteDe(p) === s && difficulteDe(p.rating, s === 'mat') === d;
const connu = (id: string) => reserve.some((p) => p.id === id) || creations.liste.some((c) => c.p.id === id);

export interface Suivi {
  /** un nouveau lot de positions part à l'examen */
  lot?: (essais: Essai[]) => void;
  avis?: (e: Essai, r: Refus | Puzzle) => void;
}
/** Fouille les parties jusqu'à trouver ce qui est demandé. Null : recherche arrêtée, ou rien au bout de `lots`. */
export async function chercher(s: Sorte, d: Difficulte, lots = 25, suivi: Suivi = {}): Promise<Puzzle | null> {
  const moi = ++tour;
  const vise = s === 'tout' ? auSort(d) : s;
  await chargerCreations();
  for (let k = 0; ; k++) {
    if (moi !== tour) return null;
    const i = reserve.findIndex((p) => va(p, vise, d));
    if (i >= 0) return reserve.splice(i, 1)[0];
    if (k >= lots) return null;
    const moments = presager(await partiesTirer(GENRES[vise][d], LOT * 5), d, LOT);
    if (moi !== tour) return null;
    const r = await fabriquer(moments, (f) => analyse(f, 12, 2), (f) => analyse(f, 18, 2), { lot: suivi.lot, avis: suivi.avis });
    if (!r) return null;
    reserve = [...reserve, ...r.filter((p) => !connu(p.id))].slice(-120);
  }
}
/** Pendant que le joueur réfléchit, prépare le suivant. */
export async function prevoir(s: Sorte, d: Difficulte) {
  const p = await chercher(s, d, 4).catch(() => null);
  if (p) reserve.unshift(p);
}
export function arreter() {
  tour++;
  void cancelAnalysis();
}
