// Le moteur d'analyse : sa version, sa mise à jour. L'état vit ici pour survivre à un changement d'écran pendant le téléchargement.
import { stockfishDerniere, stockfishInstaller, stockfishNom } from './backend';
import { lireErreur } from './erreurs';

/** version avec laquelle le niveau des bots a été mesuré */
export const MESURE = 19;
export const moteur = $state({
  /** « Stockfish 19 » ; vide s'il n'est pas là */
  nom: '',
  etape: '' as '' | 'cherche' | 'jour' | 'neuf' | 'charge' | 'controle' | 'fini',
  neuf: null as { nom: string; octets: number } | null,
  part: 0,
  /** ce qui n'a pas marché, en code */
  souci: '',
  get erreur() {
    return this.souci && lireErreur(this.souci);
  },
});
const numero = (nom: string) => parseFloat(nom.replace(/^\D+/, '')) || 0;
export const plusRecent = (nom: string) => numero(nom) > MESURE;
export async function identifier() {
  moteur.nom = (await stockfishNom()) ?? '';
}
export async function chercher() {
  moteur.etape = 'cherche';
  moteur.souci = '';
  try {
    moteur.neuf = await stockfishDerniere();
    moteur.etape = numero(moteur.neuf.nom) > numero(moteur.nom) ? 'neuf' : 'jour';
  } catch (e) {
    moteur.etape = '';
    moteur.souci = String(e);
  }
}
export async function installer() {
  if (moteur.etape === 'charge' || moteur.etape === 'controle') return;
  moteur.etape = 'charge';
  moteur.part = 0;
  moteur.souci = '';
  try {
    moteur.nom = await stockfishInstaller((p) => {
      moteur.part = p;
      if (p >= 1) moteur.etape = 'controle';
    });
    moteur.etape = 'fini';
  } catch (e) {
    moteur.etape = moteur.neuf && moteur.nom ? 'neuf' : '';
    moteur.souci = String(e);
  }
}
