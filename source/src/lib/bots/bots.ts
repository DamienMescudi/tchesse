// Les dix bots : ce qu'ils voient (Stockfish, à courte vue), ce qu'ils choisissent, et le temps qu'ils y passent.
import { noterCoups } from '../backend';
import { t } from '../langue.svelte';
import { apresCoup, chances, coder, duree, envies, lirePoids, moveOf, posOf, tirer, type Poids, type Reglage } from './cerveau';
import type { Vue } from './traits';
import REGLAGES from './bots.json';
import instinct from './instinct.bin?url';
import reflexion from './reflexion.bin?url';
import temps from './temps.bin?url';

export interface Bot {
  /** son repère, en français dans toutes les langues ; à l'écran : `nomBot` */
  nom: string;
  /** sans, il n'est pas à notre échelle : c'est Stockfish */
  elo?: number;
  /** son caractère, en une phrase */
  readonly mot: string;
}
const MOTS: Record<string, () => string> = {
  Étain: () => t('Folds at the first knock, forgets its pieces.', 'Plie au moindre choc, oublie ses pièces.', 'Se dobla al primer golpe y olvida sus piezas.'),
  Plomb: () => t('Heavy: pushes its pawns and rarely castles.', 'Lourd : pousse ses pions et roque rarement.', 'Pesado: avanza sus peones y rara vez se enroca.'),
  Cuivre: () => t('Impulsive: brings its queen out early and gives lots of checks.', 'Impulsif : sort sa dame tôt et donne beaucoup d’échecs.', 'Impulsivo: saca la dama pronto y da muchos jaques.'),
  Zinc: () => t('Protective: defends everything, even when nothing needs it.', 'Protecteur : défend tout, même pour rien.', 'Protector: lo defiende todo, aunque no haga falta.'),
  Mercure: () => t('Slippery: loves knights and double attacks.', 'Insaisissable : adore les cavaliers et les doubles attaques.', 'Escurridizo: adora los caballos y los ataques dobles.'),
  Nickel: () => t('Clean and classical: openings by the book.', 'Propre et classique : les ouvertures du manuel.', 'Limpio y clásico: aperturas de manual.'),
  Cobalt: () => t('Goes straight for your king.', 'Fonce sur ton roi.', 'Va directo a por tu rey.'),
  Chrome: () => t('Smooth and solid: everything defended, few checks.', 'Lisse et solide : tout est défendu, peu d’échecs.', 'Liso y sólido: todo defendido, pocos jaques.'),
  Titane: () => t('Light and tough: its king moves far more than the others.', 'Léger et résistant : son roi bouge bien plus que les autres.', 'Ligero y resistente: su rey se mueve mucho más que los demás.'),
  Tungstène: () => t('Cold and precise: its rooks work harder than the others.', 'Froid et précis : ses tours travaillent plus que les autres.', 'Frío y preciso: sus torres trabajan más que las demás.'),
};
const regler = REGLAGES as unknown as (Reglage & { b: number })[];
export const BOTS: Bot[] = regler.map((r) => ({ nom: r.nom, elo: r.b, get mot() { return MOTS[r.nom](); } }));
/** Le onzième adversaire ne fait pas semblant : c'est le moteur lui-même, sans aucun bridage. */
export const STOCKFISH: Bot = { nom: 'Stockfish', get mot() { return t('Full strength. Even world champions lose to it.', 'À pleine puissance. Même les champions du monde perdent contre lui.', 'A plena potencia. Hasta los campeones del mundo pierden contra él.'); } };
export const ADVERSAIRES = [...BOTS, STOCKFISH];
export const botDe = (nom: string) => ADVERSAIRES.find((b) => b.nom === nom) ?? BOTS[0];

let poids: Promise<[Poids, Poids, Poids]> | undefined;
const charger = () => (poids ??= Promise.all([instinct, reflexion, temps].map(async (u) => lirePoids(await (await fetch(u)).arrayBuffer()))).then((p) => p as [Poids, Poids, Poids], (e) => ((poids = undefined), Promise.reject(e))));

/** En deux temps, comme à l'entraînement : tout de près, puis de loin seulement les coups qu'on pourrait vraiment jouer. */
async function regarder(fen: string, envie: (coups: string[]) => Float32Array) {
  const ev: Record<string, number[]> = {};
  const lire = (notes: [string, number, number][], des: number) => {
    for (const [u, p, n] of notes) if (p > des) (ev[u] ??= [])[p - 1] = n;
    for (const u in ev) for (let p = 0; p < 10; p++) ev[u][p] ??= ev[u][p - 1] ?? 0;
  };
  lire(await noterCoups(fen, 6), 0);
  const u = Object.keys(ev);
  let vus = u, deja: Record<string, number> | null = null;
  if (u.length > 12) {
    const L = envie(u), n = u.map((_, i) => i);
    deja = Object.fromEntries(u.map((x, i) => [x, L[i]]));
    vus = [...new Set([...[...n].sort((a, b) => L[b] - L[a]).slice(0, 8), ...[...n].sort((a, b) => ev[u[b]][5] - ev[u[a]][5]).slice(0, 5)])].map((i) => u[i]);
  }
  // l'ordre des coups compte aussi : Stockfish ne les note pas tout à fait pareil dans un autre
  lire(await noterCoups(fen, 10, vus), 6);
  return { ev, deja };
}

export type Suivi = NonNullable<Vue['suivi']>[number];
export interface Reponse {
  uci: string;
  suivi: Suivi;
}
/** Le coup d'un bot. `coups` : la partie jusqu'ici ; `suivi` : ce qu'il a retenu de ses propres coups. */
export async function repondre(nom: string, fen: string, coups: string[], suivi: Suivi[], pendule?: number): Promise<Reponse> {
  const r = regler.find((x) => x.nom === nom)!;
  const [I, W, T] = await charger();
  const pos = posOf(fen);
  // le numéro du coup vient de la position : une partie peut commencer ailleurs qu'au début
  const [ply, d, dd] = [(pos.fullmoves - 1) * 2 + +(pos.turn === 'black'), coups.at(-1), coups.at(-2)];
  // une case « en passant » dès qu'un pion avance de deux cases, même si personne ne peut le prendre : c'est ainsi qu'il a appris
  const der = d ? moveOf(d) : null;
  if (der && pos.board.getRole(der.to) === 'pawn' && Math.abs(der.from - der.to) === 16) pos.epSquare = (der.from + der.to) >> 1;
  const { ev, deja } = await regarder(fen, (u) => envies(I, coder(pos, r.r, ply, pendule, d, dd), u, pos.turn === 'black'));
  const tous = Object.keys(ev);
  let uci = tous[0], secondes = 0;
  if (tous.length > 1) {
    const q: Vue = { fen, d, dd, ply, pendule, ev, suivi };
    const R = chances(I, W, q, r, deja);
    const i = tirer(R.p, Math.random);
    uci = R.ucis[i];
    const z = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    secondes = Math.min(duree(T, q, R, i, r.r, z), (pendule ?? 600) * 0.3);
  }
  return { uci, suivi: { ...apresCoup(ev, uci), temps: secondes } };
}
