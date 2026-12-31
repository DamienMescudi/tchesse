// Mes parties : les dernières de Chess.com, et celles jouées ici contre les bots.
import { chesscomElos, chesscomRecent, loadDoc, saveDoc, type ChessComGame } from './backend';
import { estBot } from './bots/noms';
import { readGame, type ParsedGame } from './pgn';
import { lireErreur } from './erreurs';
import { biblio, profil } from './etat.svelte';
import { nombre, pays, t } from './langue.svelte';
import type { Color } from './chess';
import type { Report } from './report';

export interface Partie {
  c: ChessComGame;
  g: ParsedGame;
  moi: Color;
  issue: 'gagne' | 'perdu' | 'nul';
  lui: { nom: string; elo: number };
}
export const parties = $state<{ chess: Partie[]; bots: Partie[]; /** toutes, la dernière jouée d'abord */ readonly liste: Partie[]; /** Elo Chess.com du moment */ elos: { blitz?: number; rapid?: number }; pseudo: string; charge: boolean; /** Chess.com a répondu, bien ou mal */ vu: boolean; /** ce qui n'a pas marché, en code */ souci: string; /** la même chose, en clair */ readonly erreur: string; le: number }>({
  chess: [], bots: [],
  get liste(): Partie[] { return melange; },
  elos: {}, pseudo: '', charge: false, vu: false, souci: '', le: 0,
  get erreur() {
    return this.souci === 'aucune' ? t('No recent standard games on this account.', 'Aucune partie classique récente sur ce compte.', 'No hay partidas estándar recientes en esta cuenta.') : this.souci && lireErreur(this.souci);
  },
});

// tant que Chess.com n'a pas répondu, on ne montre pas une liste à moitié pleine
const melange: Partie[] = $derived(profil.pseudo.trim() && !parties.vu ? [] : [...parties.chess, ...parties.bots].sort((a, b) => b.c.end_time - a.c.end_time));

// ---------- contre les bots ----------
interface Jouee { pgn: string; moi: Color; le: number }
let jouees: Jouee[] = [];
function dIci(g: ParsedGame, moi: Color, le: number): Partie {
  const camp = (c: Color) => ({ username: g[c], rating: (c === 'white' ? g.whiteElo : g.blackElo) ?? 0, result: '' });
  const c: ChessComGame = { url: g.id, pgn: '', end_time: le / 1000, time_class: 'bot', white: camp('white'), black: camp('black') }, lui = c[moi === 'white' ? 'black' : 'white'];
  return { c, g, moi, issue: issueDe(g.result, moi), lui: { nom: lui.username, elo: lui.rating } };
}
export async function chargerJouees() {
  jouees = (await loadDoc<Jouee[]>('jouees')) ?? [];
  const l = jouees.map((x) => dIci(readGame(x.pgn), x.moi, x.le));
  // celles d'avant n'étaient gardées qu'avec leur analyse
  for (const f of biblio.fiches) {
    if (!estBot(f.moi === 'white' ? f.noirs : f.blancs) || l.some((p) => p.g.id === f.id)) continue;
    const r = await loadDoc<Report>(`partie-${f.id}`).catch(() => null);
    if (r && !r.game.link) l.push(dIci(r.game, f.moi, f.le));
  }
  parties.bots = l;
}
/** Range une partie finie contre un bot. */
export function garderJouee(pgn: string, moi: Color) {
  const le = Date.now(), p = dIci(readGame(pgn), moi, le);
  parties.bots = [p, ...parties.bots.filter((x) => x.g.id !== p.g.id)];
  jouees = [{ pgn, moi, le }, ...jouees].slice(0, 100);
  void saveDoc('jouees', jouees).catch(() => {});
}

// ---------- sur Chess.com ----------
const NUL = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
let enCours: Promise<void> | undefined;

/** Va chercher les parties. Sans `force`, se contente de ce qui a été lu il y a moins d'une minute. */
export function rafraichir(force = false): Promise<void> {
  const pseudo = profil.pseudo.trim();
  if (!pseudo) {
    parties.chess = [];
    parties.elos = {};
    parties.souci = '';
    parties.pseudo = '';
    return Promise.resolve();
  }
  if (enCours && parties.pseudo === pseudo) return enCours;
  if (!force && parties.pseudo === pseudo && Date.now() - parties.le < 60_000 && !parties.souci) return Promise.resolve();
  if (parties.pseudo !== pseudo) {
    parties.vu = false;
    parties.chess = [];
    parties.elos = {};
  }
  parties.pseudo = pseudo;
  parties.charge = true;
  parties.souci = '';
  // sans réponse, l'Elo des dernières parties suffit
  chesscomElos(pseudo)
    .then((e) => {
      if (parties.pseudo === pseudo) parties.elos = { blitz: e.blitz ?? undefined, rapid: e.rapid ?? undefined };
    })
    .catch(() => {});
  enCours = (async () => {
    try {
      const brut = await chesscomRecent(pseudo, 30);
      if (parties.pseudo !== pseudo) return;
      const p = pseudo.toLowerCase();
      parties.chess = brut.flatMap((c) => {
        try {
          const blanc = c.white.username.toLowerCase() === p;
          const moi = blanc ? c.white : c.black;
          const lui = blanc ? c.black : c.white;
          return [{ c, g: readGame(c.pgn), moi: blanc ? 'white' : 'black', issue: moi.result === 'win' ? 'gagne' : NUL.includes(moi.result) ? 'nul' : 'perdu', lui: { nom: lui.username, elo: lui.rating } } as Partie];
        } catch {
          return []; // abandonnée avant le premier coup, ou variante
        }
      });
      parties.le = Date.now();
      if (!parties.chess.length) parties.souci = 'aucune';
    } catch (e) {
      if (parties.pseudo === pseudo) parties.souci = e instanceof Error ? e.message : String(e);
    } finally {
      parties.charge = false;
      parties.vu = true;
      enCours = undefined;
    }
  })();
  return enCours;
}
export const ficheDe = (p: Partie) => biblio.fiches.find((f) => f.id === p.g.id);
export const CADENCE: Record<string, string> = {
  get rapid() { return t('Rapid', 'Rapide', 'Rápida'); },
  blitz: 'Blitz',
  bullet: 'Bullet',
  get daily() { return t('Daily', 'Différé', 'Por correspondencia'); },
};
const jourMois = (d: Date, month: 'long' | 'short') => d.toLocaleDateString(pays(), { day: 'numeric', month });
export function quand(sec: number): string {
  const d = new Date(sec * 1000);
  const min = Math.round((Date.now() - +d) / 60000);
  if (min < 2) return t('just now', 'à l’instant', 'ahora mismo');
  if (min < 60) return t(`${min} min ago`, `il y a ${min} min`, `hace ${min} min`);
  const heures = Math.round(min / 60);
  if (min < 60 * 12) return t(`${heures} h ago`, `il y a ${heures} h`, `hace ${heures} h`);
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(+d).setHours(0, 0, 0, 0)) / 864e5);
  const h = d.toLocaleTimeString(pays(), { hour: t('numeric', '2-digit', '2-digit'), minute: '2-digit' });
  if (jours === 0) return t(`today at ${h}`, `aujourd’hui à ${h}`, `hoy a las ${h}`);
  if (jours === 1) return t(`yesterday at ${h}`, `hier à ${h}`, `ayer a las ${h}`);
  const j = jourMois(d, 'long');
  return t(`on ${j}`, `le ${j}`, `el ${j}`);
}
/** La même date, pour une vignette. */
export function quandCourt(sec: number): string {
  const d = new Date(sec * 1000);
  const min = Math.round((Date.now() - +d) / 60000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(+d).setHours(0, 0, 0, 0)) / 864e5);
  return jours === 0 ? `${Math.round(min / 60)} h` : jours === 1 ? t('1 day', 'Hier', 'Ayer') : jourMois(d, 'short');
}
export const ICONE_CADENCE: Record<string, string> = { rapid: 'rapide', blitz: 'blitz', bullet: 'bullet', daily: 'differe' };
/** « 600+5 » devient « 10 min + 5 s ». */
export function cadenceDe(tc?: string): string {
  if (!tc) return '';
  if (tc.includes('/')) {
    const j = Math.round(+tc.split('/')[1] / 86400);
    return t(`${j} day${j === 1 ? '' : 's'} per move`, `${j} jour${j > 1 ? 's' : ''} par coup`, `${j} día${j === 1 ? '' : 's'} por jugada`);
  }
  const [b, i] = tc.split('+').map(Number);
  if (!b) return '';
  return (b < 60 ? `${b} s` : `${nombre(b / 60)} min`) + (i ? ` + ${i} s` : '');
}
const FINS: [RegExp, () => string][] = [
  [/checkmate/i, () => t('Checkmate', 'Échec et mat', 'Jaque mate')],
  [/resign/i, () => t('Resignation', 'Abandon', 'Rendición')],
  [/on time|timeout vs/i, () => t('On time', 'Au temps', 'Por tiempo')],
  [/abandon/i, () => t('Game abandoned', 'Partie quittée', 'Partida abandonada')],
  [/agreement/i, () => t('Draw by agreement', 'Nulle par accord', 'Tablas de mutuo acuerdo')],
  [/repetition/i, () => t('Threefold repetition', 'Répétition de la position', 'Triple repetición')],
  [/stalemate/i, () => t('Stalemate', 'Pat', 'Ahogado')],
  [/insufficient/i, () => t('Insufficient material', 'Matériel insuffisant', 'Material insuficiente')],
  [/50/i, () => t('50-move rule', 'Règle des 50 coups', 'Regla de los 50 movimientos')],
];
export const finDe = (fin?: string) => (fin ? (FINS.find(([r]) => r.test(fin))?.[1]() ?? fin) : '');
export const issueDe = (res: string, moi: Color): Partie['issue'] => (res === '1-0' || res === '0-1' ? (res === (moi === 'white' ? '1-0' : '0-1') ? 'gagne' : 'perdu') : 'nul');
/** Le résultat, en un mot de titre. */
export const MOT: Readonly<Record<Partie['issue'], string>> = {
  get gagne() { return t('Victory', 'Victoire', 'Victoria'); },
  get perdu() { return t('Defeat', 'Défaite', 'Derrota'); },
  get nul() { return t('Draw', 'Nulle', 'Tablas'); },
};
/** Le jour seul, pour ranger une liste. */
export function jourDe(sec: number) {
  const d = new Date(sec * 1000), n = new Date(), j = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
  return j <= 0 ? t('Today', 'Aujourd’hui', 'Hoy') : j === 1 ? t('Yesterday', 'Hier', 'Ayer') : d.toLocaleDateString(pays(), { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
}
