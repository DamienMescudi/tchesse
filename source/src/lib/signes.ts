// Les pastilles de verdict, avec les codes que tout le monde connaît (!!, !, étoile, pouce, livre, ?!, ?, ??).
import { t } from './langue.svelte';
import { VERDICTS, type Verdict } from './report';
const BLANC = 'fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
const DESSIN: Partial<Record<Verdict, string>> = {
  meilleur: '<path fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" d="M20 9.6l3.1 6.6 7.2.9-5.3 5 1.4 7.1L20 25.7l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z"/>',
  excellent: '<path fill="#fff" d="M11 18.6h3.4v11H11a1.6 1.6 0 0 1-1.6-1.6v-7.8a1.6 1.6 0 0 1 1.6-1.6zm5.4 0 3.7-7.6c.5-1 1.3-1.4 2.2-1.2 1.4.3 2.2 1.6 2 3l-.6 3.8h4.9c1.7 0 2.9 1.5 2.5 3.1l-1.8 7.6c-.3 1.4-1.5 2.3-2.9 2.3h-10z"/>',
  bon: `<path ${BLANC} d="M12.5 20.6l5.2 5.2 10-11"/>`,
  theorie: '<path fill="#fff" d="M19 13.4c-2.6-1.9-5.6-2.4-9-2.2v15.4c3.4-.2 6.4.3 9 2.2zm2 0c2.6-1.9 5.6-2.4 9-2.2v15.4c-3.4-.2-6.4.3-9 2.2z"/>',
  force: `<path ${BLANC} d="M11.5 20h16M21.5 13.6 28 20l-6.5 6.4"/>`,
  rate: `<path ${BLANC} d="M14 14l12 12M26 14 14 26"/>`,
};
/** Contenu SVG (repère 40 × 40). */
export function signeSvg(v: Verdict): string {
  const { couleur, signe } = VERDICTS[v];
  const corps = DESSIN[v] ?? `<text x="20" y="27.6" text-anchor="middle" font-family="Mona Sans Variable" font-weight="850" font-size="${signe.length > 1 ? 20 : 23}" letter-spacing="-0.5" fill="#fff">${signe}</text>`;
  return `<circle cx="20" cy="20" r="19" fill="${couleur}"/>${corps}`;
}
/** Ce qu'on lit après le coup : « Cf3 est le meilleur coup ». */
export const DIRE: Record<Verdict, string> = {
  get brillant() { return t('is brilliant', 'est un coup brillant', 'es una jugada brillante'); },
  get tresbon() { return t('is a great move', 'est un très bon coup', 'es una gran jugada'); },
  get meilleur() { return t('is the best move', 'est le meilleur coup', 'es la mejor jugada'); },
  get excellent() { return t('is excellent', 'est excellent', 'es excelente'); },
  get bon() { return t('is a good move', 'est un bon coup', 'es una buena jugada'); },
  get theorie() { return t('is a book move', 'est un coup de théorie', 'es una jugada de teoría'); },
  get force() { return t('was forced', 'était forcé', 'era forzada'); },
  get imprecision() { return t('is an inaccuracy', 'est une imprécision', 'es una imprecisión'); },
  get rate() { return t('is a miss', 'est une occasion manquée', 'es una ocasión perdida'); },
  get erreur() { return t('is a mistake', 'est une erreur', 'es un error'); },
  get gaffe() { return t('is a blunder', 'est une gaffe', 'es un error grave'); },
};
