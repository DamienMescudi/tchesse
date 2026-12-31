// Les noms rangés dans les parties jouées ici restent en français (« Étain », « Toi ») : ce sont des repères. À l'écran, ils prennent la langue du moment.
import { t } from '../langue.svelte';

/** anglais, espagnol */
const METAUX: Record<string, [string, string]> = {
  Étain: ['Tin', 'Estaño'], Plomb: ['Lead', 'Plomo'], Cuivre: ['Copper', 'Cobre'], Zinc: ['Zinc', 'Zinc'], Mercure: ['Mercury', 'Mercurio'], Nickel: ['Nickel', 'Níquel'],
  Cobalt: ['Cobalt', 'Cobalto'], Chrome: ['Chrome', 'Cromo'], Titane: ['Titanium', 'Titanio'], Tungstène: ['Tungsten', 'Tungsteno'],
};
/** Un des adversaires du logiciel, d'après le nom rangé dans la partie. */
export const estBot = (nom: string) => nom in METAUX || nom === 'Stockfish';
export function nomBot(cle: string): string {
  const m = METAUX[cle];
  return m ? t(m[0], cle, m[1]) : cle;
}
/** Le nom d'un joueur tel qu'il est rangé dans une partie. Un pseudo Chess.com (la partie a un lien) ne se traduit jamais. */
export function nomJoueur(nom: string, lien?: string): string {
  if (lien) return nom;
  if (nom === 'Toi') return t('You', 'Toi', 'Tú');
  if (nom === 'Blancs') return t('White', 'Blancs', 'Blancas');
  if (nom === 'Noirs') return t('Black', 'Noirs', 'Negras');
  return nomBot(nom);
}
