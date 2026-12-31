// La mise à jour du logiciel : cherchée à chaque lancement, installée seulement si on le demande.
import { majChercher, majIci, majInstaller, majRelancer } from './backend';
import { lireErreur } from './erreurs';
import { annoncer, ecrire } from './etat.svelte';
import { t } from './langue.svelte';
import { nav } from './nav.svelte';

export const maj = $state({
  ici: '',
  neuve: null as { nom: string; octets: number } | null,
  etape: '' as '' | 'cherche' | 'jour' | 'charge' | 'controle' | 'prete',
  part: 0,
  /** « plus tard » : l'accueil n'en parle plus jusqu'au prochain lancement */
  tard: false,
  souci: '',
  get occupe() {
    return this.etape === 'charge' || this.etape === 'controle';
  },
  get erreur() {
    return this.souci && lireErreur(this.souci);
  },
});
export const versionDe = (n: string) => t(`Version ${n}`, `Version ${n}`, `Versión ${n}`);

export async function auLancement() {
  const [ici, fraiche] = await majIci();
  maj.ici = ici;
  if (fraiche) annoncer(t('Update installed', 'Mise à jour faite', 'Actualización instalada'), versionDe(ici));
  // sans connexion, inutile d'en parler : on regardera au prochain lancement
  maj.neuve = await majChercher().catch(() => null);
}
export async function chercher() {
  maj.etape = 'cherche';
  maj.souci = '';
  try {
    maj.neuve = await majChercher();
    maj.etape = maj.neuve ? '' : 'jour';
  } catch (e) {
    maj.etape = '';
    maj.souci = String(e);
  }
}
export async function installer() {
  if (maj.occupe) return;
  maj.etape = 'charge';
  maj.part = 0;
  maj.souci = '';
  try {
    await majInstaller((p) => {
      maj.part = p;
      if (p >= 1) maj.etape = 'controle';
    });
    maj.etape = 'prete';
    if (!['accueil', 'reglages'].includes(nav.vue.nom)) annoncer(t('Update ready', 'Mise à jour prête', 'Actualización lista'), t('It will be there next time you open the app.', 'Elle sera là à la prochaine ouverture.', 'La tendrás la próxima vez que abras el programa.'));
  } catch (e) {
    maj.etape = '';
    maj.souci = String(e);
  }
}
export async function relancer() {
  await ecrire();
  await majRelancer();
}
