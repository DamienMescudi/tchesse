// Sur mesure : lit mes dix dernières parties, garde la liste de mes erreurs, et la série en cours (data/mesure.json).
import { cancelAnalysis, loadDoc, saveDoc } from './backend';
import { nomJoueur } from './bots/noms';
import { lireErreur } from './erreurs';
import { etudier } from './etude';
import { avancer, biblio, noter, profil, sauver } from './etat.svelte';
import { t } from './langue.svelte';
import { composer, erreursDe, type Erreur, type Etape, type Motif } from './mesure';
import { ficheDe, parties, rafraichir, type Partie } from './parties.svelte';
import { lireRapport } from './rapports';

export interface Serie {
  le: number;
  i: number;
  etapes: Etape[];
}
export const PARTIES = 10;
type Lue = { id: string; contre: string; liste: Erreur[]; floues: number };
export const mesure = $state<{
  etat: 'repos' | 'lit' | 'pret';
  /** parties lues, dans l'ordre où elles ont été jouées */
  lues: Lue[];
  total: number;
  /** la partie sous les yeux de Stockfish */
  ici: { contre: string; fen: string; part: number } | null;
  erreur: string;
  serie: Serie | null;
}>({ etat: 'repos', lues: [], total: 0, ici: null, erreur: '', serie: null });

const connues = new Map<string, Lue>();
let tour = 0;
let serieLue: Promise<void> | undefined;
export const chargerSerie = () => (serieLue ??= loadDoc<Serie>('mesure').then((s) => {
  if (s?.etapes?.length && s.i < s.etapes.length) mesure.serie = s;
}));
const garder = () => saveDoc('mesure', $state.snapshot(mesure.serie)).catch(() => {});

export const erreurs = () => mesure.lues.flatMap((l) => l.liste);

/** Lit les dix dernières parties ; celles qui sont déjà analysées ne coûtent rien. */
export async function lireParties() {
  const moi = ++tour;
  mesure.erreur = '';
  mesure.etat = 'lit';
  mesure.ici = null;
  try {
    await rafraichir();
    if (moi !== tour) return;
    // sans réseau, les parties déjà rangées suffisent
    const jeux: { id: string; contre: string; p?: Partie }[] = parties.chess.length
      ? parties.liste.slice(0, PARTIES).map((p) => ({ id: p.g.id, contre: p.lui.nom, p }))
      : [...biblio.fiches].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, PARTIES).map((f) => ({ id: f.id, contre: f.moi === 'white' ? f.noirs : f.blancs }));
    if (!jeux.length) mesure.erreur = parties.erreur;
    mesure.total = jeux.length;
    const rang = new Map(jeux.map((j, i) => [j.id, i]));
    mesure.lues = mesure.lues.filter((l) => rang.has(l.id));
    const poser = (l: Lue) => {
      connues.set(l.id, l);
      mesure.lues = [...mesure.lues.filter((x) => x.id !== l.id), l].sort((a, b) => rang.get(a.id)! - rang.get(b.id)!);
    };
    const aLire: typeof jeux = [];
    for (const j of jeux) {
      const deja = connues.get(j.id);
      if (deja) {
        poser(deja);
        continue;
      }
      const r = !j.p || ficheDe(j.p) ? await lireRapport(j.id) : null;
      if (moi !== tour) return;
      if (r) poser({ id: j.id, contre: j.contre, ...erreursDe(r, j.contre) });
      else if (j.p) aLire.push(j);
    }
    for (const j of aLire) {
      const { g, moi: camp } = j.p!;
      const contre = nomJoueur(j.contre, g.link);
      mesure.ici = { contre, fen: g.fens[0], part: 0 };
      let vu = 0;
      const r = await etudier(g, camp, Math.min(18, profil.profondeur), (k) => {
        if (moi !== tour || k < vu) return;
        vu = k;
        mesure.ici = { contre, fen: g.fens[k], part: (k + 1) / g.fens.length };
      }, () => moi === tour);
      if (moi !== tour) return;
      if (!r) break; // une autre analyse a pris la main
      poser({ id: j.id, contre: j.contre, ...erreursDe(r, j.contre) });
    }
  } catch (e) {
    if (moi === tour) mesure.erreur = lireErreur(e);
  }
  if (moi !== tour) return;
  mesure.ici = null;
  mesure.etat = 'pret';
}
export function arreterLecture() {
  if (mesure.etat !== 'lit') return;
  tour++;
  mesure.etat = 'repos';
  if (mesure.ici) void cancelAnalysis();
  mesure.ici = null;
}

// ---------- la série ----------
export async function commencer(motif: Motif | null) {
  const l = $state.snapshot(erreurs()) as Erreur[];
  const etapes = await composer(motif ? l.filter((e) => e.motif === motif) : l, profil.elo, $state.snapshot(profil.vus));
  if (!etapes.length) throw t('No puzzle matches your level right now.', 'Aucun puzzle ne correspond à ton niveau pour l’instant.', 'Ahora mismo no hay ningún problema de tu nivel.');
  mesure.serie = { le: Date.now(), i: 0, etapes };
  void garder();
}
/** Enregistre le résultat de l'étape en cours ; renvoie la variation de niveau. */
export function repondre(ok: boolean, classe: boolean): number {
  const s = mesure.serie!;
  s.etapes[s.i].ok = ok;
  const { delta } = noter($state.snapshot(s.etapes[s.i].p), ok, classe);
  if (ok) {
    profil.mesure++;
    avancer('mesure');
    sauver();
  }
  void garder();
  return delta;
}
export function etapeSuivante() {
  mesure.serie!.i++;
  void garder();
}
export function quitterSerie() {
  mesure.serie = null;
  void garder();
}
