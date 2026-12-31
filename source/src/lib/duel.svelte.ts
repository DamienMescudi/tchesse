// La partie en cours contre un bot. Elle vit ici, pas dans l'écran : on peut aller voir ailleurs et la reprendre.
import { loadDoc, saveDoc, stockfishJoue } from './backend';
import { posOf, makeFen, makeSan, INITIAL_FEN, moveOf, opposite, see, uciOf, after, type Color } from './chess';
import { botDe, repondre, STOCKFISH, type Reponse, type Suivi } from './bots/bots';
import { versCoup } from './bots/cerveau';
import type { Humeur } from './bots/metal';
import { lireErreur } from './erreurs';
import { profil, sauver } from './etat.svelte';
import { t } from './langue.svelte';
import { materielDe } from './materiel';
import { garderJouee } from './parties.svelte';
import type { GameMove } from './pgn';
import { son } from './son';

export interface Choix {
  bot: string;
  camp: Color | 'hasard';
  /** « 600 », « 900+10 », ou rien : sans pendule */
  cadence: string;
}
export type Fin = 'mat' | 'abandon' | 'temps' | 'pat' | 'repetition' | 'materiel' | 'cinquante';
export interface Duel {
  bot: string;
  moi: Color;
  cadence: string;
  coups: GameMove[];
  fens: string[];
  suivi: Suivi[];
  pendules: Record<Color, number>;
  /** coups que j'ai repris : une victoire avec reprise ne compte pas */
  repris: number;
  jour: string;
  /** partie d'une position choisie au labo : elle ne compte pas dans le bilan */
  libre?: boolean;
  fin?: { gagne: Color | null; par: Fin };
}
/** Comment la partie s'est finie, à la suite de « contre Étain, ». */
export const FINS: Record<Fin, () => string> = {
  mat: () => t('by checkmate', 'échec et mat', 'por jaque mate'),
  abandon: () => t('by resignation', 'abandon', 'por abandono'),
  temps: () => t('on time', 'au temps', 'por tiempo'),
  pat: () => t('by stalemate', 'pat', 'por ahogado'),
  repetition: () => t('by threefold repetition', 'même position trois fois', 'por triple repetición'),
  materiel: () => t('by insufficient material', 'plus assez de pièces pour mater', 'por material insuficiente'),
  cinquante: () => t('by the 50-move rule', 'cinquante coups sans prise ni pion', 'por la regla de los 50 movimientos'),
};
const ANGLAIS: Record<Fin, string> = { mat: 'won by checkmate', abandon: 'won by resignation', temps: 'won on time', pat: 'drawn by stalemate', repetition: 'drawn by repetition', materiel: 'drawn by insufficient material', cinquante: 'drawn by 50-move rule' };

let p = $state<Duel | null>(null);
let pense = $state(false);
let panne = $state.raw<unknown>(null);
let humeur = $state<Humeur>('calme');
let maintenant = $state(0);
/** début du coup en cours ; 0 quand la pendule est arrêtée */
let depuis = $state(0);
/** un coup de bot demandé avant un abandon, une reprise ou un départ ne doit plus arriver */
let tour = 0;
let ici = false;
let battement: ReturnType<typeof setInterval> | undefined;
let lu = false;

export const duel = {
  get p() { return p; },
  get pense() { return pense; },
  get panne() { return panne === null ? '' : lireErreur(panne); },
  get humeur() { return humeur; },
};
export const trait = (d: Duel): Color => (d.fens.at(-1)!.split(' ')[1] === 'w' ? 'white' : 'black');
const inc = (d: Duel) => +(d.cadence.split('+')[1] ?? 0);
/** Secondes restantes, à l'instant. */
export function reste(c: Color): number | undefined {
  if (!p?.cadence) return undefined;
  return Math.max(0, p.pendules[c] - (depuis && trait(p) === c ? Math.max(0, maintenant - depuis) / 1000 : 0));
}
const garder = () => void saveDoc('duel', $state.snapshot(p)).catch(() => {});

// ---------- entrer et sortir de l'écran ----------
/** La partie rangée au dernier départ, une seule fois. */
async function relire() {
  if (!lu) {
    const d = await loadDoc<Duel>('duel').catch(() => null);
    lu = true;
    if (d?.coups && !p) p = d;
  }
}
/** La partie qui n'est pas finie, s'il y en a une. */
export async function enCours(): Promise<Duel | null> {
  await relire();
  return p && !p.fin ? p : null;
}
export async function entrer() {
  ici = true;
  await relire();
  if (ici) reprendre();
}
export function sortir() {
  ici = false;
  geler();
  if (p && !p.fin) garder();
}
/** Arrête tout, en gardant le temps déjà passé sur le coup en cours. */
function geler() {
  tour++;
  pense = false;
  clearInterval(battement);
  if (p?.cadence && depuis) p.pendules[trait(p)] = Math.max(0, p.pendules[trait(p)] - (performance.now() - depuis) / 1000);
  depuis = 0;
}
function reprendre() {
  if (!p || p.fin) return;
  lancer();
  if (trait(p) !== p.moi) void auBot();
}
function lancer() {
  clearInterval(battement);
  // le premier coup de chacun ne coûte pas de temps
  depuis = maintenant = p!.cadence && p!.coups.length > 1 ? performance.now() : 0;
  if (!depuis) return;
  let seconde = 11;
  battement = setInterval(() => {
    maintenant = performance.now();
    const c = trait(p!), s = Math.ceil(reste(c)!);
    if (c === p!.moi && s > 0 && s < seconde) (seconde = s), son.seconde();
    if (c === p!.moi && reste(c)! <= 0) finir(posOf(p!.fens.at(-1)!).hasInsufficientMaterial(opposite(c)) ? null : opposite(c), posOf(p!.fens.at(-1)!).hasInsufficientMaterial(opposite(c)) ? 'materiel' : 'temps');
  }, 100);
}

// ---------- jouer ----------
/** `depart` : une position du labo, à la place du début. */
export function commencer(c: Choix, depart?: string) {
  geler();
  profil.duel = { ...c };
  sauver();
  const base = parseInt(c.cadence) || 0;
  const n = new Date();
  p = {
    bot: c.bot, moi: c.camp === 'hasard' ? (Math.random() < 0.5 ? 'white' : 'black') : c.camp, cadence: c.cadence, coups: [], fens: [depart ?? INITIAL_FEN], libre: !!depart, suivi: [], pendules: { white: base, black: base }, repris: 0,
    jour: `${n.getFullYear()}.${String(n.getMonth() + 1).padStart(2, '0')}.${String(n.getDate()).padStart(2, '0')}`,
  };
  panne = null;
  humeur = 'calme';
  garder();
  reprendre();
}
/** Mon coup. */
export function jouer(uci: string) {
  if (!p || p.fin || trait(p) !== p.moi) return;
  poser(uci);
}
function poser(uci: string) {
  const d = p!, fen = d.fens.at(-1)!, pos = posOf(fen), camp = pos.turn;
  const m = moveOf(uci), coup = versCoup(pos, uci);
  if (!pos.isLegal(coup)) return;
  const g: GameMove = { san: makeSan(pos, coup), uci: uciOf(pos, m), color: camp };
  if (d.cadence) {
    const passe = depuis ? (performance.now() - depuis) / 1000 : 0;
    d.pendules[camp] = Math.max(0, d.pendules[camp] - passe) + (d.coups.length > 1 ? inc(d) : 0);
    g.clock = Math.round(d.pendules[camp] * 10) / 10;
    if (depuis) g.spent = Math.round(passe * 10) / 10;
  }
  const apres = after(pos, coup);
  d.coups.push(g);
  d.fens.push(makeFen(apres.toSetup()));
  depuis = 0;
  son.coup(g.san, camp !== d.moi);
  humeur = ressentir(d, g, camp, g.san.includes('x') ? see(pos.board, m.from, m.to) : 0);
  const cle = (f: string) => f.split(' ').slice(0, 4).join(' ');
  if (apres.isCheckmate()) return finir(camp, 'mat');
  if (apres.isStalemate()) return finir(null, 'pat');
  if (apres.isInsufficientMaterial()) return finir(null, 'materiel');
  if (d.fens.filter((f) => cle(f) === cle(d.fens.at(-1)!)).length >= 3) return finir(null, 'repetition');
  if (apres.halfmoves >= 100) return finir(null, 'cinquante');
  garder();
  reprendre();
}
/** Le métal ne réagit qu'à ce qui se voit sur l'échiquier : il ne dit jamais si un coup est bon ou mauvais. */
function ressentir(d: Duel, g: GameMove, camp: Color, gain: number): Humeur {
  const lui = opposite(d.moi), avance = (f: string) => materielDe(f)[lui].plus;
  if (camp === lui) return g.san.includes('+') || g.san.includes('#') || g.san.includes('x') ? 'attaque' : g.san.startsWith('O-O') ? 'defend' : 'calme';
  // il vient de perdre du matériel pour de bon : ni un échange, ni une simple reprise
  if (gain >= 2 && d.fens.length > 2 && avance(d.fens.at(-1)!) - avance(d.fens.at(-3)!) <= -2) return 'bourde';
  return g.san.includes('+') ? 'defend' : 'calme';
}
/** Stockfish ne fait pas semblant de réfléchir : son temps, c'est son calcul. */
async function deStockfish(d: Duel): Promise<Reponse> {
  const uci = await stockfishJoue(d.fens[0], d.coups.map((c) => c.uci), d.cadence ? [d.pendules.white, d.pendules.black, inc(d)] : null);
  return { uci, suivi: { perte: 0, apres: 0, temps: 0 } };
}
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));
async function auBot() {
  const moi = ++tour, d = p!, debut = performance.now();
  pense = true;
  panne = null;
  try {
    // la réaction à mon coup reste visible un instant avant qu'il se fige pour réfléchir
    void dormir(humeur === 'calme' ? 250 : 900).then(() => { if (moi === tour && pense) humeur = 'reflechit'; });
    const r = d.bot === STOCKFISH.nom ? await deStockfish(d) : await repondre(d.bot, d.fens.at(-1)!, d.coups.map((c) => c.uci), $state.snapshot(d.suivi) as Suivi[], d.cadence ? d.pendules[trait(d)] : undefined);
    if (moi !== tour) return;
    // sans pendule, personne n'a envie d'attendre : il répond plus vite
    const attente = d.cadence ? r.suivi.temps : Math.min(3.5, 0.4 + r.suivi.temps * 0.3);
    await dormir(Math.max(0.45, attente) * 1000 - (performance.now() - debut));
    if (moi !== tour) return;
    pense = false;
    d.suivi.push(r.suivi);
    poser(r.uci);
  } catch (e) {
    if (moi !== tour) return;
    pense = false;
    humeur = 'calme';
    panne = e;
  }
}
export const relancer = () => reprendre();
/** Revient à mon coup d'avant. Seulement sans pendule. */
export function reprendreCoup() {
  if (!p || p.fin || p.cadence) return;
  const n = p.coups.length - (trait(p) === p.moi ? 2 : 1);
  if (n < 0) return;
  geler();
  // la réponse du bot n'a peut-être pas encore été jouée
  if (trait(p) === p.moi) p.suivi.pop();
  p.coups.splice(n);
  p.fens.splice(n + 1);
  p.repris++;
  humeur = 'calme';
  garder();
  reprendre();
}
export const abandonner = () => { if (p && !p.fin) finir(opposite(p.moi), 'abandon'); };
/** Range la partie : retour au choix du bot. */
export function quitter() {
  geler();
  p = null;
  humeur = 'calme';
  garder();
}
function finir(gagne: Color | null, par: Fin) {
  geler();
  const d = p!;
  d.fin = { gagne, par };
  if (d.coups.length > 1) garderJouee(pgnDe(d), d.moi);
  humeur = gagne === null ? 'calme' : gagne === d.moi ? 'bourde' : 'attaque';
  garder();
  if (gagne === d.moi) son.victoire();
  else if (gagne) son.defaite();
  else son.nulle();
  // abandonner avant d'avoir joué n'est pas une défaite
  if (d.coups.length > 1 && !d.libre && !(gagne === d.moi && d.repris)) {
    const b = { ...profil.bots };
    const l = [...(b[d.bot] ?? [0, 0, 0])] as [number, number, number];
    l[gagne === null ? 2 : gagne === d.moi ? 0 : 1]++;
    b[d.bot] = l;
    profil.bots = b;
    sauver();
  }
}

// ---------- vers l'analyse ----------
const h = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
/** La partie au format des échecs, comme si elle venait de Chess.com. Les noms ne suivent pas la langue : ils font l'identité de la partie. */
export function pgnDe(d: Duel): string {
  const b = botDe(d.bot), moi = (profil.pseudo.trim() || 'Toi').replace(/["\\]/g, ''), blanc = d.moi === 'white';
  const res = !d.fin ? '*' : d.fin.gagne === null ? '1/2-1/2' : d.fin.gagne === 'white' ? '1-0' : '0-1';
  const nom = d.fin?.gagne ? (d.fin.gagne === d.moi ? moi : b.nom) : 'Game';
  const tetes: [string, string][] = [['Event', 'Game against a bot'], ['Date', d.jour], ['White', blanc ? moi : b.nom], ['Black', blanc ? b.nom : moi], ['Result', res]];
  if (b.elo) tetes.push([blanc ? 'BlackElo' : 'WhiteElo', `${b.elo}`]);
  if (d.libre) tetes.push(['SetUp', '1'], ['FEN', d.fens[0]]);
  if (d.cadence) tetes.push(['TimeControl', d.cadence]);
  if (d.fin) tetes.push(['Termination', `${nom} ${ANGLAIS[d.fin.par]}`]);
  const [, trait0, , , , no] = d.fens[0].split(' '), avant = (+no - 1) * 2 + +(trait0 === 'b');
  const coups = d.coups.map((c, i) => `${Math.floor((avant + i) / 2) + 1}${(avant + i) % 2 ? '...' : '.'} ${c.san}${c.clock === undefined ? '' : ` {[%clk ${h(c.clock)}]}`}`).join(' ');
  return `${tetes.map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${coups} ${res}`;
}
