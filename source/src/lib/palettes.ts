// Les couleurs : ce qu'on peut régler (plateau, pièces).
import { t } from './langue.svelte';
import { JEUX, jeuDe, pieceSrc, type Role } from './pieces';

export interface PlateauCouleurs {
  id: string;
  nom: string;
  clair: string;
  fonce: string;
}
export const PLATEAUX: PlateauCouleurs[] = [
  { id: 'iris', nom: 'Iris', clair: '#AAB2D5', fonce: '#292C33' },
  { id: 'argent', get nom() { return t('Silver', 'Argent', 'Plata'); }, clair: '#D3D7DB', fonce: '#7C858E' },
  { id: 'lagune', get nom() { return t('Lagoon', 'Lagune', 'Laguna'); }, clair: '#F1EFE2', fonce: '#5497A1' },
  { id: 'pelouse', get nom() { return t('Lawn', 'Pelouse', 'Césped'); }, clair: '#EFF2DB', fonce: '#6FA45B' },
  { id: 'planche', get nom() { return t('Walnut', 'Noyer', 'Nogal'); }, clair: '#F0DBB8', fonce: '#B27D50' },
  { id: 'bassine', get nom() { return t('Blue', 'Bleu', 'Azul'); }, clair: '#E6EEF6', fonce: '#6791BF' },
  { id: 'nuit', get nom() { return t('Night', 'Nuit', 'Noche'); }, clair: '#C6CEDC', fonce: '#5D6D90' },
  { id: 'carotte', get nom() { return t('Brick', 'Brique', 'Ladrillo'); }, clair: '#F6E3D3', fonce: '#C8714F' },
  { id: 'moutarde', get nom() { return t('Mustard', 'Moutarde', 'Mostaza'); }, clair: '#F8EFCB', fonce: '#CB9C33' },
  { id: 'aubergine', get nom() { return t('Plum', 'Prune', 'Ciruela'); }, clair: '#EDE5F1', fonce: '#8E6FAE' },
  { id: 'bonbon', get nom() { return t('Pink', 'Rose', 'Rosa'); }, clair: '#FAE9EF', fonce: '#D483A6' },
];

export interface Reglages {
  plateau: string;
  perso: { clair: string; fonce: string };
  pieces: string;
}
export const plateauDe = (r: Pick<Reglages, 'plateau' | 'perso'>): PlateauCouleurs =>
  r.plateau === 'perso' ? { id: 'perso', nom: t('Custom', 'Perso', 'Propio'), ...r.perso } : (PLATEAUX.find((p) => p.id === r.plateau) ?? PLATEAUX[0]);

/** Sur des cases foncées presque noires, les pièces noires changent de contour. */
export function jeuSur(jeu: string, r: Pick<Reglages, 'plateau' | 'perso'>): string {
  const n = parseInt(plateauDe(r).fonce.slice(1), 16);
  const clarte = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
  return jeuDe(jeu) === 'argent' && clarte < 84 ? 'argent-nuit' : jeuDe(jeu);
}

/** Damier 2×2 net, sans le crénelage des dégradés coniques. */
export const damier = (clair: string, fonce: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" preserveAspectRatio="none" shape-rendering="crispEdges"><path fill="${clair}" d="M0 0h2v2H0z"/><path fill="${fonce}" d="M1 0h1v1H1zM0 1h1v1H0z"/></svg>`)}")`;

const LETTRES: Record<Role, string> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const cachePieces = new Map<string, string>();
export function varsPieces(jeu: string): string {
  let s = cachePieces.get(jeu);
  if (!s) {
    s = (Object.entries(LETTRES) as [Role, string][]).map(([role, l]) => `--w${l}:url("${pieceSrc(jeu, role, false)}");--b${l}:url("${pieceSrc(jeu, role, true)}");`).join('');
    cachePieces.set(jeu, s);
  }
  return s;
}
/** Plateau et pièces choisis, en variables CSS. Le reste vient de app.css. */
export function varsDe(r: Reglages): string {
  const p = plateauDe(r);
  return `--clair:${p.clair};--fonce:${p.fonce};--damier:${damier(p.clair, p.fonce)};` + varsPieces(jeuSur(r.pieces, r));
}
export { JEUX };
