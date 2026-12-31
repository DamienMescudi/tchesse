// La langue du logiciel. Un texte s'écrit une fois par langue, côte à côte : t('Settings', 'Réglages', 'Ajustes').
// Il se relit à chaque affichage : ne jamais ranger un texte traduit dans une constante de module ni dans un fichier.
export type Langue = 'en' | 'fr' | 'es';
export const LANGUES: [Langue, string][] = [['en', 'English'], ['fr', 'Français'], ['es', 'Español']];

const etat = $state<{ code: Langue }>({ code: 'en' });
export const langue = () => etat.code;
export function parler(code: Langue) {
  etat.code = code;
  document.documentElement.lang = code;
}

export const t = <T>(en: T, fr: T, es: T): T => (etat.code === 'en' ? en : etat.code === 'fr' ? fr : es);
export const pays = () => t('en-US', 'fr-FR', 'es-ES');
export const nombre = (n: number) => n.toLocaleString(pays());
/** 3.5 en anglais, 3,5 ailleurs. */
export const decimales = (n: number, k: number) => t(n.toFixed(k), n.toFixed(k).replace('.', ','), n.toFixed(k).replace('.', ','));
export const pourcent = (n: number | string) => t(`${n}%`, `${n} %`, `${n} %`);
/** la taille d'un fichier : 13 MB, 13 Mo */
export const mega = (octets: number) => `${Math.round(octets / 1e6)} ${t('MB', 'Mo', 'MB')}`;
/** 1st, 2nd… ; 1er, 2e… ; 1.º, 2.º… */
export function rang(n: number): string {
  const fin = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return t(`${n}${fin}`, n === 1 ? '1er' : `${n}e`, `${n}.º`);
}
/** « a, b et c » */
export function enumere(l: string[]): string {
  if (l.length < 2) return l[0] ?? '';
  const der = l[l.length - 1];
  return `${l.slice(0, -1).join(', ')} ${t('and', 'et', /^h?i(?!e)/i.test(der) ? 'e' : 'y')} ${der}`;
}
