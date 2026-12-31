import { Channel, invoke } from '@tauri-apps/api/core';
import type { EngineLine } from './evalmath';

export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
  plays: number;
  /** position tirée de mes parties : pas de coup adverse au début, réponse vérifiée par Stockfish */
  perso?: { blancs: string; noirs: string; joue: string; partie: string; ply: number };
  /** puzzle créé dans l'atelier, à partir d'une partie de tournoi ; son niveau est une estimation */
  origine?: { partie: number; ply: number; blancs: string; noirs: string; eb: number | null; en: number | null; date: string | null; tournoi: string };
}
/** Une partie de tournoi (data/parties.db). */
export interface PartieTournoi {
  id: number;
  blancs: string;
  noirs: string;
  eb: number | null;
  en: number | null;
  tb: string | null;
  tn: string | null;
  resultat: string;
  date: string | null;
  tournoi: string;
  url: string | null;
  coups: string[];
}
/** Un moment où un joueur a laissé filer la partie. */
export interface Moment {
  /** 1 : mat en un, 4 : mat en deux, 5 : mat plus long, 2 : gain, 3 : finale, 12 et 13 : les mêmes quand la punition n'a pas été vue */
  genre: number;
  ply: number;
  partie: PartieTournoi;
}
export interface PuzzleQuery {
  min: number;
  max: number;
  any?: string[];
  none?: string[];
  count: number;
  minPop?: number;
  minPlays?: number;
  skip?: string[];
}
export interface ChessComGame {
  url: string;
  pgn: string;
  end_time: number;
  time_class: string;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
}
export interface PuzzleStats {
  total: number;
  themes: Record<string, number>;
  buckets: [number, number][];
  by_theme: Record<string, [number, number][]>;
}

export const health = () => invoke<{ engine: boolean; puzzles: boolean; home: string }>('health');
export const readClipboard = () => invoke<string>('read_clipboard');
export async function loadDoc<T>(name: string): Promise<T | null> {
  const s = await invoke<string | null>('load_doc', { name });
  return s ? (JSON.parse(s) as T) : null;
}
let efface = false;
export const saveDoc = async (name: string, v: unknown) => {
  if (!efface) await invoke<void>('save_doc', { name, json: JSON.stringify(v) });
};
export const deleteDoc = (name: string) => invoke<void>('delete_doc', { name });
export const chesscomRecent = (username: string, limit = 30) => invoke<ChessComGame[]>('chesscom_recent', { username, limit });
export const chesscomElos = (username: string) => invoke<{ blitz: number | null; rapid: number | null }>('chesscom_elos', { username });
export const puzzleStats = () => invoke<PuzzleStats>('puzzle_stats');
export const getPuzzles = (query: PuzzleQuery) => invoke<Puzzle[]>('puzzles', { query: { any: [], none: [], minPop: 0, minPlays: 0, skip: [], ...query } });
export const partiesInfos = () => invoke<{ parties: number; moments: number }>('parties_infos');
export const partiesTirer = (genres: number[], nombre: number) => invoke<Moment[]>('parties_tirer', { genres, nombre });

let nextId = 1;
/** Analyse des positions ; `onDone` est appelé au fil de l'eau. Renvoie null si annulée. */
export async function analyse(fens: string[], depth: number, multipv: number, onDone?: (index: number, lines: EngineLine[]) => void, exclusive = true): Promise<EngineLine[][] | null> {
  const out: EngineLine[][] = fens.map(() => []);
  const ch = new Channel<{ index: number; lines: EngineLine[] }>();
  let got = 0;
  let wake: (() => void) | undefined;
  ch.onmessage = (m) => {
    out[m.index] = m.lines;
    got++;
    onDone?.(m.index, m.lines);
    wake?.();
  };
  const ok = await invoke<boolean>('analyze', { id: nextId++, fens, depth, multipv, exclusive, onDone: ch });
  if (!ok) return null;
  // les derniers messages du canal peuvent arriver juste après la réponse
  const limit = Date.now() + 3000;
  while (got < fens.length && Date.now() < limit) await new Promise<void>((r) => ((wake = r), setTimeout(r, 100)));
  return out;
}
export const cancelAnalysis = () => invoke<void>('cancel_analysis');
export function live(fen: string, onInfo: (u: { depth: number; lines: EngineLine[] }) => void) {
  const ch = new Channel<{ depth: number; lines: EngineLine[] }>();
  ch.onmessage = onInfo;
  return invoke<void>('live_start', { fen, onInfo: ch });
}
/** Ce qu'un bot voit d'une position : [coup, profondeur, note], pour tous les coups ou seulement ceux qu'on lui nomme. */
export const noterCoups = (fen: string, depth: number, coups: string[] = []) => invoke<[string, number, number][]>('noter_coups', { fen, depth, coups });
export const stockfishNom = () => invoke<string | null>('stockfish_nom');
export const stockfishDerniere = () => invoke<{ nom: string; octets: number }>('stockfish_derniere');
/** Télécharge et installe la dernière version officielle ; `onAvance` reçoit la part déjà reçue, de 0 à 1. */
export const stockfishInstaller = (onAvance: (part: number) => void) => telecharger<string>('stockfish_installer', onAvance);
function telecharger<T>(commande: string, onAvance: (part: number) => void) {
  const avance = new Channel<number>();
  avance.onmessage = onAvance;
  return invoke<T>(commande, { avance });
}
/** Le coup de Stockfish à pleine puissance. `pendule` : secondes restantes aux Blancs, aux Noirs, et l'ajout par coup. */
export const stockfishJoue = (depart: string, coups: string[], pendule: [number, number, number] | null) => invoke<string>('stockfish_joue', { depart, coups, pendule });
/** Le numéro de cette version, et si elle vient d'être installée. */
export const majIci = () => invoke<[string, boolean]>('maj_ici');
export const majChercher = () => invoke<{ nom: string; octets: number } | null>('maj_chercher');
export const majInstaller = (onAvance: (part: number) => void) => telecharger<string>('maj_installer', onAvance);
export const majRelancer = () => invoke<void>('maj_relancer');
export const stopLive = () => invoke<void>('live_stop');
/** Efface tout ce que le joueur a laissé, puis repart comme à la première ouverture. Rien ne doit se réenregistrer entre-temps. */
export async function toutEffacer() {
  efface = true;
  try {
    await stopLive();
    await cancelAnalysis();
    await invoke<void>('reset');
    location.reload();
  } catch (e) {
    efface = false;
    throw e;
  }
}
