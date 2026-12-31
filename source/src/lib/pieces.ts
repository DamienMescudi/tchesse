/// <reference types="vite/client" />
// Jeux de pièces libres (voir src/pieces/LICENCES.md).
import { t } from './langue.svelte';
export type Role = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export const LETTRE: Record<Role, string> = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };

const BRUT = import.meta.glob<string>('../pieces/*/*.svg', { query: '?raw', import: 'default', eager: true });
// « Argent » reprend le dessin de « Galet », le brun des Noirs remplacé par un noir neutre.
// Sur un échiquier très sombre (« argent-nuit »), les Noirs prennent un contour argenté pour rester lisibles.
const lire = (jeu: string, nom: string) => {
  if (!jeu.startsWith('argent')) return BRUT[`../pieces/${jeu}/${nom}.svg`];
  const s = BRUT[`../pieces/staunty/${nom}.svg`];
  return jeu === 'argent' ? s.replace(/#5f5955/gi, '#383c41').replace(/#1e1e1e/gi, '#0a0b0c') : s.replace(/#5f5955/gi, '#14171a').replace(/#1e1e1e/gi, '#b4bdc6');
};

export const JEUX: { id: string; nom: string }[] = [
  { id: 'argent', get nom() { return t('Silver', 'Argent', 'Plata'); } },
  { id: 'staunty', get nom() { return t('Pebble', 'Galet', 'Guijarro'); } },
  { id: 'gioco', get nom() { return t('Hazelnut', 'Noisette', 'Avellana'); } },
  { id: 'tatiana', get nom() { return t('Velvet', 'Velours', 'Seda'); } },
  { id: 'maestro', get nom() { return t('Ivory', 'Ivoire', 'Marfil'); } },
  { id: 'papercut', get nom() { return t('Paper', 'Papier', 'Papel'); } },
  { id: 'rhosgfx', get nom() { return t('Clay', 'Terre cuite', 'Barro'); } },
  { id: 'merida', get nom() { return t('Tourney', 'Tournoi', 'Torneo'); } },
  { id: 'celtic', get nom() { return t('Slate', 'Ardoise', 'Pizarra'); } },
  { id: 'california', get nom() { return t('Licorice', 'Réglisse', 'Regaliz'); } },
  { id: 'cburnett', get nom() { return t('Classic', 'Classique', 'Clásico'); } },
];
export const jeuDe = (id: string) => (JEUX.some((j) => j.id === id) ? id : 'argent');

const cache = new Map<string, string>();
/** Image d'une pièce, prête pour `src` ou `url()`. */
export function pieceSrc(jeu: string, role: Role, noir: boolean): string {
  const cle = `${jeu}/${noir ? 'b' : 'w'}${LETTRE[role]}`;
  let u = cache.get(cle);
  if (!u) cache.set(cle, (u = `data:image/svg+xml,${encodeURIComponent(lire(jeu, cle.split('/')[1]))}`));
  return u;
}
/** Figurine d'une seule couleur, qui prend celle du texte (notation, icônes). */
export const figurine = (role: Role): string => lire('mono', LETTRE[role]).replace(/#888/g, 'currentColor');
