// Les objectifs : douze familles, chacune avec ses paliers. Tous ensemble, ils donnent ton rang.
import { annoncer, biblio, profil, sauver } from './etat.svelte';
import { nombre, t } from './langue.svelte';
import type { Role } from './pieces';

export interface Famille {
  id: string;
  nom: string;
  /** une icône, ou la figurine d'une pièce */
  icone?: string;
  piece?: Role;
  /** ce qui est compté, au singulier puis au pluriel */
  un: string;
  des: string;
  paliers: number[];
  valeur: () => number;
}
const theme = (...ids: string[]) => ids.reduce((s, x) => s + (profil.themes[x]?.[0] ?? 0), 0);
type Dit = [nom: string, un: string, des: string];
const famille = (id: string, en: Dit, fr: Dit, es: Dit, reste: Pick<Famille, 'icone' | 'piece' | 'paliers' | 'valeur'>): Famille => ({ id, get nom() { return t(en, fr, es)[0]; }, get un() { return t(en, fr, es)[1]; }, get des() { return t(en, fr, es)[2]; }, ...reste });
export const FAMILLES: Famille[] = [
  famille('resolus', ['Puzzles', 'puzzle solved', 'puzzles solved'], ['Puzzles', 'puzzle résolu', 'puzzles résolus'], ['Problemas', 'problema resuelto', 'problemas resueltos'], { icone: 'puzzles', paliers: [1, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000], valeur: () => profil.resolus }),
  famille('suite', ['Flawless', 'puzzle in a row', 'puzzles in a row'], ['Sans-faute', 'puzzle d’affilée', 'puzzles d’affilée'], ['Sin fallos', 'problema seguido', 'problemas seguidos'], { icone: 'erreurs', paliers: [3, 5, 10, 15, 20, 30, 50, 100], valeur: () => profil.suite }),
  famille('jours', ['Streak', 'day in a row', 'days in a row'], ['Assiduité', 'jour d’affilée', 'jours d’affilée'], ['Constancia', 'día seguido', 'días seguidos'], { icone: 'flamme', paliers: [1, 3, 7, 14, 30, 60, 100, 200, 365], valeur: () => profil.serie.record }),
  famille('cote', ['Rating', 'puzzle rating', 'puzzle rating'], ['Niveau', 'de niveau puzzle', 'de niveau puzzle'], ['Puntuación', 'de puntuación en problemas', 'de puntuación en problemas'], { icone: 'cote', paliers: [1000, 1100, 1200, 1300, 1400, 1500, 1700, 1900, 2100, 2300], valeur: () => profil.elos.reduce((m, x) => Math.max(m, x.e), profil.elo) }),
  famille('mesure', ['Tailored', 'tailored puzzle', 'tailored puzzles'], ['Sur mesure', 'puzzle sur mesure', 'puzzles sur mesure'], ['A medida', 'problema a medida', 'problemas a medida'], { piece: 'pawn', paliers: [5, 20, 50, 100, 200, 400, 800, 1500], valeur: () => profil.mesure }),
  famille('rafale', ['Rapid Fire', 'point in Rapid Fire', 'points in Rapid Fire'], ['Rafale', 'point en Rafale', 'points en Rafale'], ['Ráfaga', 'punto en Ráfaga', 'puntos en Ráfaga'], { icone: 'rafale', paliers: [5, 10, 15, 20, 25, 30, 40, 50], valeur: () => profil.rafale.record }),
  famille('fantomes', ['Revenge', 'revenge win', 'revenge wins'], ['Revanches', 'revanche gagnée', 'revanches gagnées'], ['Revanchas', 'revancha ganada', 'revanchas ganadas'], { icone: 'revanche', paliers: [1, 5, 15, 30, 60, 100, 200], valeur: () => profil.chasses }),
  famille('fourchettes', ['Forks', 'fork', 'forks'], ['Fourchettes', 'fourchette', 'fourchettes'], ['Ataques dobles', 'ataque doble', 'ataques dobles'], { piece: 'knight', paliers: [5, 20, 50, 100, 200, 400, 800], valeur: () => theme('fork') }),
  famille('clouages', ['Pins', 'pin or skewer', 'pins and skewers'], ['Clouages', 'clouage ou enfilade', 'clouages et enfilades'], ['Clavadas', 'clavada o enfilada', 'clavadas y enfiladas'], { piece: 'bishop', paliers: [5, 20, 50, 100, 200, 400, 800], valeur: () => theme('pin', 'skewer') }),
  famille('finales', ['Endgames', 'endgame won', 'endgames won'], ['Finales', 'finale gagnée', 'finales gagnées'], ['Finales', 'final ganado', 'finales ganados'], { piece: 'rook', paliers: [10, 30, 75, 150, 300, 600, 1200], valeur: () => theme('endgame') }),
  famille('mats', ['Checkmates', 'checkmate found', 'checkmates found'], ['Mats', 'mat trouvé', 'mats trouvés'], ['Mates', 'mate encontrado', 'mates encontrados'], { piece: 'king', paliers: [5, 20, 50, 100, 250, 500, 1000, 2000], valeur: () => theme('mate') }),
  famille('analyses', ['Analysis', 'game analyzed', 'games analyzed'], ['Analyses', 'partie analysée', 'parties analysées'], ['Análisis', 'partida analizada', 'partidas analizadas'], { icone: 'analyse', paliers: [1, 5, 15, 30, 60, 120, 250], valeur: () => biblio.fiches.length }),
];
export const nb = nombre;
export const dire = (f: Famille, n: number) => `${nb(n)} ${n > 1 ? f.des : f.un}`;

export interface Etat {
  f: Famille;
  v: number;
  /** nombre de paliers franchis */
  rang: number;
  /** seuil suivant, ou null si tout est franchi */
  but: number | null;
  /** avancée vers le suivant, de 0 à 1 */
  part: number;
}
export function etatDe(f: Famille): Etat {
  const v = f.valeur();
  const rang = f.paliers.filter((p) => v >= p).length;
  const but = f.paliers[rang] ?? null;
  // le niveau puzzle part de 900, pas de zéro
  const bas = f.id === 'cote' ? (rang ? f.paliers[rang - 1] : 900) : 0;
  return { f, v, rang, but, part: but === null ? 1 : Math.max(0, Math.min(1, (v - bas) / (but - bas))) };
}
export const TOTAL = FAMILLES.reduce((s, f) => s + f.paliers.length, 0);

// ---------- le classement ----------
export interface Rang {
  id: 'fer' | 'bronze' | 'argent' | 'or' | 'platine' | 'diamant' | 'master' | 'grandmaster';
  nom: string;
  couleur: string;
  /** part des paliers à atteindre, en % */
  des: number;
}
export const RANGS: Rang[] = [
  { id: 'fer', get nom() { return t('Iron', 'Fer', 'Hierro'); }, couleur: '#9AA2A9', des: 0 },
  { id: 'bronze', get nom() { return t('Bronze', 'Bronze', 'Bronce'); }, couleur: '#D58A57', des: 10 },
  { id: 'argent', get nom() { return t('Silver', 'Argent', 'Plata'); }, couleur: '#DDE3E8', des: 25 },
  { id: 'or', get nom() { return t('Gold', 'Or', 'Oro'); }, couleur: '#F2C14E', des: 40 },
  { id: 'platine', get nom() { return t('Platinum', 'Platine', 'Platino'); }, couleur: '#8FD9D6', des: 55 },
  { id: 'diamant', get nom() { return t('Diamond', 'Diamant', 'Diamante'); }, couleur: '#7DB8FF', des: 70 },
  { id: 'master', get nom() { return t('Master', 'Master', 'Maestro'); }, couleur: '#C08CF2', des: 85 },
  { id: 'grandmaster', get nom() { return t('Grandmaster', 'Grand Master', 'Gran Maestro'); }, couleur: '#FF9D6B', des: 95 },
];
const dernier = RANGS.length - 1;
/** Le rang d'un objectif pris seul : le dernier palier vaut Grand Master, le premier vaut Bronze. */
export const rangDe = (n: number, sur: number) => (n ? Math.max(1, Math.floor((n * dernier) / sur)) : 0);
/** Paliers nécessaires en tout. */
export const totalPour = (r: number) => Math.ceil((RANGS[r].des * TOTAL) / 100);
/** Un rang tolère un objectif juste en dessous de lui, jamais plus bas. */
export const plancher = (r: number) => Math.max(0, r - 1);

export interface Classement {
  /** 0 = Fer, 7 = Grand Master */
  rang: number;
  /** 1 à 3, ou 0 tout en haut */
  division: number;
  total: number;
  /** le total suffirait, mais un objectif est trop en retard */
  retenu: boolean;
  /** avancée dans le rang, de 0 à 1 */
  part: number;
}
/** Deux conditions pour chaque rang : assez de paliers en tout, et aucun objectif à plus d'un rang derrière. */
export function classer(rangs: number[]): Classement {
  const total = rangs.reduce((s, n) => s + n, 0), siens = rangs.map((n, i) => rangDe(n, FAMILLES[i].paliers.length)), bas = Math.min(...siens);
  let rang = 0;
  while (rang < dernier && total >= totalPour(rang + 1) && bas >= plancher(rang + 1)) rang++;
  if (rang === dernier) return { rang, division: 0, total, retenu: false, part: 1 };
  const de = totalPour(rang), a = totalPour(rang + 1), part = Math.min(1, (total - de) / (a - de));
  return { rang, division: Math.min(3, 1 + Math.floor(part * 3)), total, retenu: total >= a, part };
}
export const nomRang = (c: Classement) => RANGS[c.rang].nom + (c.division ? ` ${c.division}` : '');

/** Compare aux paliers déjà connus et annonce les nouveaux. */
export function verifier(rangs: number[]) {
  const c = classer(rangs), cran = c.rang * 3 + c.division;
  if (profil.rang === undefined) (profil.rang = cran), sauver();
  if (!profil.paliers) {
    profil.paliers = Object.fromEntries(FAMILLES.map((f, i) => [f.id, rangs[i]]));
    return sauver();
  }
  let neuf = false;
  FAMILLES.forEach((f, i) => {
    const avant = profil.paliers![f.id] ?? 0;
    if (rangs[i] <= avant) return;
    neuf = true;
    profil.paliers![f.id] = rangs[i];
    annoncer(t(`${f.nom}, tier ${rangs[i]}`, `${f.nom}, palier ${rangs[i]}`, `${f.nom}, nivel ${rangs[i]}`), `${dire(f, f.paliers[rangs[i] - 1])}.`, 'succes');
  });
  if (cran > profil.rang) {
    const monte = Math.floor((profil.rang - 1) / 3) < c.rang;
    profil.rang = cran;
    neuf = true;
    const reste = c.rang < dernier ? totalPour(c.rang + 1) - c.total : 0, cible = RANGS[c.rang + 1]?.nom ?? '';
    annoncer(nomRang(c), monte ? t('New rank.', 'Nouveau rang.', 'Nuevo rango.')
      : reste > 0 ? t(`${reste} more ${reste > 1 ? 'tiers' : 'tier'} to reach ${cible}.`, `Encore ${reste} ${reste > 1 ? 'paliers' : 'palier'} avant ${cible}.`, `${reste > 1 ? `Te faltan ${reste} niveles` : 'Te falta 1 nivel'} para ${cible}.`)
      : t(`One goal is keeping you from ${cible}.`, `Un objectif te retient avant ${cible}.`, `Un objetivo te separa de ${cible}.`), 'succes', monte ? 'rang' : undefined);
  }
  if (neuf) sauver();
}
