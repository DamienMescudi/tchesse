// Tout ce que TCHESSE retient du joueur, sauvegardé dans data/profil.json.
import { loadDoc, saveDoc, type Puzzle } from './backend';
import { regleSon, type Groupe } from './son';
import type { Verdict } from './report';
import type { Tag } from './explain';
import type { Difficulte } from './atelier';
import type { Sorte } from './creations.svelte';
import type { Choix } from './duel.svelte';
import { parler, rang, t, type Langue } from './langue.svelte';

export interface Fantome {
  p: Puzzle;
  /** réussites d'affilée : à 3, le puzzle est acquis */
  etape: number;
  du: number; // timestamp à partir duquel il revient
  ne: number;
}
export type QueteId = 'resoudre' | 'serie' | 'rafale' | 'fantomes' | 'analyse' | 'fourchettes' | 'mats' | 'mesure';
export interface Quete {
  id: QueteId;
  but: number;
  fait: number;
}
export interface Profil {
  langue: Langue;
  pseudo: string;
  son: boolean;
  volume: number;
  /** les groupes de sons gardés */
  sons: Record<Groupe, boolean>;
  plateau: string;
  perso: { clair: string; fonce: string };
  pieces: string;
  elo: number;
  joues: number;
  resolus: number;
  serie: { jours: number; dernier: string; record: number };
  jour: { date: string; quetes: Quete[]; resolus: number };
  rafale: { record: number; combo: number; parties: number };
  /** puzzles réussis dans « Sur mesure » */
  mesure: number;
  fantomes: Fantome[];
  chasses: number;
  /** plus longue suite sans faute */
  suite: number;
  /** paliers déjà fêtés, par famille */
  paliers?: Record<string, number>;
  /** plus haut rang déjà annoncé, en divisions */
  rang?: number;
  vus: string[];
  themes: Record<string, [number, number]>; // réussis, ratés
  elos: { d: string; e: number }[];
  libre: { niveau: [number, number]; themes: string[]; /** montre la réponse dès la première erreur */ reponse?: boolean };
  profondeur: number;
  /** explications des coups dépliées dans l'analyse */
  remarques?: boolean;
  /** derniers choix dans « Créer un puzzle » */
  atelier?: { sorte: Sorte; dur: Difficulte };
  /** contre chaque bot : gagnées, perdues, nulles */
  bots?: Record<string, [number, number, number]>;
  /** derniers choix dans « Jouer » */
  duel?: Choix;
}
const neuf = (): Profil => ({
  langue: 'en',
  pseudo: '', son: true, volume: 0.7, sons: { coups: true, echec: true, resultats: true, alertes: true }, plateau: 'iris', perso: { clair: '#EFE3CF', fonce: '#8C6A7A' }, pieces: 'argent', elo: 900, joues: 0, resolus: 0,
  serie: { jours: 0, dernier: '', record: 0 },
  jour: { date: '', quetes: [], resolus: 0 },
  rafale: { record: 0, combo: 0, parties: 0 }, mesure: 0,
  fantomes: [], chasses: 0, suite: 0, vus: [], themes: {}, elos: [], libre: { niveau: [800, 1000], themes: [] }, profondeur: 20,
});

export const profil = $state<Profil>(neuf());

export interface Annonce {
  id: number;
  titre: string;
  texte: string;
  icone: string;
  bruit?: 'rang' | 'pret';
}
export const annonces = $state<Annonce[]>([]);
let an = 1;
// pendant une Rafale, les annonces attendent la fin du chrono
export const scene = $state({ prise: false });
export function annoncer(titre: string, texte: string, icone = 'check', bruit?: Annonce['bruit']) {
  const id = an++;
  annonces.push({ id, titre, texte, icone, bruit });
  if (annonces.length === 1) passer();
}
/** Une annonce à la fois ; quand plusieurs attendent, elles passent plus vite. */
function passer() {
  setTimeout(() => {
    if (!scene.prise) annonces.shift();
    if (annonces.length) passer();
  }, annonces.length > 1 ? 2200 : 4200);
}

const appliquerSon = () => regleSon(profil.son, profil.volume, $state.snapshot(profil.sons));
/** Coupe ou remet tous les sons. Remettre le son avec un volume à zéro n'aurait aucun effet : il remonte. */
export function toutSon(on: boolean) {
  profil.son = on;
  if (on && !profil.volume) profil.volume = 0.7;
  appliquerSon();
  sauver();
}
export function volumeSon(v: number) {
  profil.volume = v;
  profil.son = v > 0;
  appliquerSon();
  sauver();
}
export function groupeSon(g: Groupe, on: boolean) {
  profil.sons[g] = on;
  appliquerSon();
  sauver();
}

let timer: ReturnType<typeof setTimeout> | undefined;
let pret = false;
export function sauver() {
  if (!pret) return; // jamais écraser un profil pas encore lu
  clearTimeout(timer);
  timer = setTimeout(() => void ecrire(), 250);
}
export const ecrire = () => saveDoc('profil', $state.snapshot(profil)).catch(() => annoncer(t('Can’t save', 'Sauvegarde impossible', 'No se puede guardar'), t('Check that the app folder isn’t read-only.', 'Vérifie que le dossier du logiciel n’est pas en lecture seule.', 'Comprueba que la carpeta del programa no sea de solo lectura.'), 'attention'));

export async function charger() {
  const p = await loadDoc<Partial<Profil>>('profil');
  if (p) Object.assign(profil, { ...neuf(), ...p });
  parler(profil.langue);
  moderniser();
  pret = true;
  appliquerSon();
  nouveauJour();
}

/** Les puzzles tirés de mes parties portaient un titre en français : on n'en garde que les deux noms. */
function moderniser() {
  for (const { p } of profil.fantomes) {
    const ancien = (p.perso as { titre?: string } | undefined)?.titre;
    if (!p.perso || ancien === undefined) continue;
    const m = /^(.*?) contre (.*?)(?:, \d+er? coup)?$/.exec(ancien);
    const { joue, partie, ply } = p.perso;
    p.perso = { blancs: m?.[1] ?? '', noirs: m?.[2] ?? '', joue, partie, ply };
  }
}
/** « X contre Y, 12e coup » */
export function titrePerso(x: Puzzle): string {
  const p = x.perso!, n = +x.fen.split(' ')[5];
  if (!p.blancs && !p.noirs) return t(`Move ${n}`, `${rang(n)} coup`, `Jugada ${n}`);
  return t(`${p.blancs} vs ${p.noirs}, move ${n}`, `${p.blancs} contre ${p.noirs}, ${rang(n)} coup`, `${p.blancs} contra ${p.noirs}, jugada ${n}`);
}

// ---------- jours, quêtes ----------
export const jourDe = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hier = () => jourDe(new Date(Date.now() - 864e5));
export const QUETES: Record<QueteId, (n: number) => string> = {
  resoudre: (n) => t(`Solve ${n} puzzles`, `Résoudre ${n} puzzles`, `Resuelve ${n} problemas`),
  serie: (n) => t(`Solve ${n} puzzles in a row`, `Enchaîner ${n} puzzles sans faute`, `Encadena ${n} problemas sin fallar`),
  rafale: (n) => t(`Score ${n} in Rapid Fire`, `Marquer ${n} points en Rafale`, `Consigue ${n} puntos en Ráfaga`),
  fantomes: (n) => t(`Win ${n} revenge puzzles`, `Réussir ${n} revanches`, `Gana ${n} revanchas`),
  analyse: () => t('Analyze a game', 'Analyser une partie', 'Analiza una partida'),
  fourchettes: (n) => t(`Find ${n} forks`, `Trouver ${n} fourchettes`, `Haz ${n} ataques dobles`),
  mats: (n) => t(`Deliver ${n} checkmates`, `Mater ${n} fois`, `Da ${n} jaques mate`),
  mesure: (n) => t(`Solve ${n} tailored puzzles`, `Réussir ${n} puzzles sur mesure`, `Resuelve ${n} problemas a medida`),
};
export function nouveauJour() {
  const d = jourDe();
  if (profil.jour.date === d) return;
  let g = [...d].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  const tire = () => (g = (g * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const facile: Quete[] = [{ id: 'resoudre', but: 8, fait: 0 }, { id: 'mats', but: 4, fait: 0 }, { id: 'analyse', but: 1, fait: 0 }];
  const moyen: Quete[] = [{ id: 'serie', but: 5, fait: 0 }, { id: 'fourchettes', but: 3, fait: 0 }, { id: 'rafale', but: Math.max(8, Math.round(profil.rafale.record * 0.7)), fait: 0 }];
  const dur: Quete[] = [{ id: 'mesure', but: 5, fait: 0 }];
  if (profil.fantomes.length >= 2) dur.push({ id: 'fantomes', but: 2, fait: 0 });
  const un = (a: Quete[]) => a[Math.floor(tire() * a.length)];
  profil.jour = { date: d, quetes: [un(facile), un(moyen), un(dur)], resolus: 0 };
  if (profil.serie.dernier !== d && profil.serie.dernier !== hier()) profil.serie.jours = 0;
  sauver();
}
export function avancer(id: QueteId, n = 1, absolu = false) {
  nouveauJour();
  const q = profil.jour.quetes.find((x) => x.id === id);
  if (!q || q.fait >= q.but) return;
  q.fait = Math.min(q.but, absolu ? Math.max(q.fait, n) : q.fait + n);
  if (q.fait >= q.but) {
    const toutes = profil.jour.quetes.every((x) => x.fait >= x.but);
    annoncer(toutes ? t('Perfect day', 'Journée parfaite', 'Día perfecto') : t('Daily goal complete', 'Objectif du jour atteint', 'Objetivo del día cumplido'), toutes ? t('You’ve completed all of today’s goals.', 'Tous les objectifs du jour sont faits.', 'Has cumplido todos los objetivos de hoy.') : `${QUETES[q.id](q.but)}.`, 'calendrier');
    const d = jourDe();
    if (profil.serie.dernier !== d) {
      profil.serie.jours = profil.serie.dernier === hier() ? profil.serie.jours + 1 : 1;
      profil.serie.dernier = d;
      profil.serie.record = Math.max(profil.serie.record, profil.serie.jours);
    }
  }
  sauver();
}

// ---------- résultat d'un puzzle ----------
let suite = 0;
export function noter(p: Puzzle, ok: boolean, classe = true): { delta: number } {
  nouveauJour();
  let delta = 0;
  if (!p.perso) {
    profil.vus.push(p.id);
    if (profil.vus.length > 4000) profil.vus.splice(0, profil.vus.length - 4000);
    for (const x of p.themes) {
      profil.themes[x] ??= [0, 0];
      profil.themes[x][ok ? 0 : 1]++;
    }
    if (classe) {
      const k = profil.joues < 25 ? 48 : profil.joues < 80 ? 28 : 18;
      const attendu = 1 / (1 + 10 ** ((p.rating - profil.elo) / 400));
      delta = Math.round(k * ((ok ? 1 : 0) - attendu));
      profil.elo = Math.max(400, profil.elo + delta);
      profil.joues++;
      const d = jourDe();
      const der = profil.elos[profil.elos.length - 1];
      if (der?.d === d) der.e = profil.elo;
      else profil.elos.push({ d, e: profil.elo });
    }
  }
  if (ok) {
    profil.resolus++;
    profil.jour.resolus++;
    suite++;
    profil.suite = Math.max(profil.suite, suite);
    avancer('resoudre');
    avancer('serie', suite, true);
    if (p.themes.includes('fork')) avancer('fourchettes');
    if (p.themes.includes('mate')) avancer('mats');
  } else {
    suite = 0;
    hanter(p);
  }
  sauver();
  return { delta };
}

// ---------- revanches : un puzzle raté revient jusqu'à trois réussites ----------
const JOUR = 864e5;
export function hanter(p: Puzzle) {
  const f = profil.fantomes.find((x) => x.p.id === p.id);
  if (f) (f.etape = 0), (f.du = Date.now() + 6e5);
  else profil.fantomes.push({ p: $state.snapshot(p) as Puzzle, etape: 0, du: Date.now() + (p.perso ? 0 : 6e5), ne: Date.now() });
  if (profil.fantomes.length > 400) profil.fantomes.shift();
  sauver();
}
/** La solution d'une gaffe, une fois sa suite calculée. Modifiée sur place : le puzzle est peut-être déjà à l'écran. */
export function allonger(id: string, coups: string[], themes: string[]) {
  const f = profil.fantomes.find((x) => x.p.id === id);
  if (!f || f.p.moves[0] !== coups[0]) return;
  f.p.moves = coups;
  f.p.themes = themes;
  sauver();
}
export function affronter(id: string, ok: boolean): 'chasse' | 'recule' | 'revient' {
  const i = profil.fantomes.findIndex((x) => x.p.id === id);
  if (i < 0) return 'recule';
  const f = profil.fantomes[i];
  if (!ok) {
    f.etape = 0;
    f.du = Date.now() + 6e5;
    sauver();
    return 'revient';
  }
  f.etape++;
  avancer('fantomes');
  if (f.etape >= 3) {
    profil.fantomes.splice(i, 1);
    profil.chasses++;
    return 'chasse';
  }
  f.du = Date.now() + (f.etape === 1 ? JOUR : 3 * JOUR) - 36e5 * 4;
  sauver();
  return 'recule';
}
export const fantomesDus = () => profil.fantomes.filter((f) => f.du <= Date.now()).sort((a, b) => a.du - b.du);

// ---------- bibliothèque de parties ----------
export interface Fiche {
  id: string;
  blancs: string;
  noirs: string;
  moi: 'white' | 'black';
  resultat: string;
  date?: string;
  titre: string;
  precision: number | null;
  ouverture?: string;
  fautes: Partial<Record<Tag, number>>;
  comptes: Partial<Record<Verdict, number>>;
  cadeaux: { recus: number; pris: number };
  le: number;
  /** langue du titre et de l'ouverture */
  langue?: Langue;
}
export const biblio = $state<{ fiches: Fiche[] }>({ fiches: [] });
export async function chargerBiblio() {
  biblio.fiches = (await loadDoc<Fiche[]>('parties')) ?? [];
}
export async function ranger(f: Fiche) {
  biblio.fiches = [f, ...biblio.fiches.filter((x) => x.id !== f.id)].slice(0, 500);
  await saveDoc('parties', $state.snapshot(biblio.fiches));
}
