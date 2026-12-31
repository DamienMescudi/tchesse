// Les rapports rangés dans data/, toujours rendus dans la langue du logiciel.
import { loadDoc, saveDoc } from './backend';
import { biblio, profil, sauver } from './etat.svelte';
import { langue, parler, type Langue } from './langue.svelte';
import { relire, type Report } from './report';

export const enLangue = (r: Report): Report => ((r.langue ?? 'fr') === langue() ? r : relire(r));
export async function lireRapport(id: string): Promise<Report | null> {
  const r = await loadDoc<Report>(`partie-${id}`);
  return r && enLangue(r);
}

export function changerLangue(code: Langue) {
  if (code === langue()) return;
  parler(code);
  profil.langue = code;
  sauver();
  void relireFiches();
}
/** Les titres et les ouvertures de la liste des analyses, une partie à la fois pour ne rien figer. */
export async function relireFiches() {
  const code = langue();
  let change = false;
  for (const f of [...biblio.fiches]) {
    if ((f.langue ?? 'fr') === code) continue;
    const r = await lireRapport(f.id).catch(() => null);
    if (langue() !== code) return;
    const x = biblio.fiches.find((y) => y.id === f.id);
    if (!r || !x) continue;
    Object.assign(x, { titre: r.titre, ouverture: r.opening?.nom, langue: code });
    change = true;
    await new Promise((ok) => setTimeout(ok));
  }
  if (change) await saveDoc('parties', JSON.parse(JSON.stringify(biblio.fiches)));
}
