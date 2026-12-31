// L'étude d'une partie : Stockfish la lit, le rapport est rangé, et mes gaffes deviennent des puzzles à moi.
import { analyse, saveDoc } from './backend';
import { chantier, derouler, etiqueter, REGLE_GAFFE } from './atelier';
import type { Color } from './chess';
import type { EngineLine } from './evalmath';
import type { Tag } from './explain';
import { allonger, avancer, hanter, profil, ranger, type Fiche } from './etat.svelte';
import type { ParsedGame } from './pgn';
import { buildReport, MAUVAIS, type Report } from './report';

type Gaffe = { id: string; ply: number };
let suites: Promise<void> = Promise.resolve();

/** Null si l'analyse a été coupée. `lu` est appelé à chaque position lue. */
export async function etudier(g: ParsedGame, moi: Color, profondeur: number, lu: (k: number, lignes: EngineLine[]) => void, vivant: () => boolean): Promise<Report | null> {
  const evals = await analyse(g.fens, profondeur, 3, lu);
  if (!evals || !vivant()) return null;
  const r = buildReport(g, evals, moi, profondeur);
  await saveDoc(`partie-${g.id}`, r);
  const fautes: Fiche['fautes'] = {};
  const gaffes: Gaffe[] = [];
  for (const p of r.plies) {
    if (p.color !== moi || !MAUVAIS.includes(p.verdict)) continue;
    const t = p.note.tag as Tag;
    fautes[t] = (fautes[t] ?? 0) + 1;
    // mes vraies fautes deviennent des puzzles à moi
    if (p.loss < 14 || !p.note.correct?.length) continue;
    const id = `moi-${g.id}-${p.ply}`;
    gaffes.push({ id, ply: p.ply });
    hanter({
      id, fen: g.fens[p.ply], moves: [p.note.correct[0]], rating: profil.elo, themes: [], plays: 0,
      perso: { blancs: g.white, noirs: g.black, joue: p.san, partie: g.id, ply: p.ply },
    });
  }
  // la suite de ces puzzles se calcule derrière, sans faire attendre le rapport
  if (gaffes.length) suites = suites.then(() => prolonger(g, evals, gaffes, Math.min(18, profondeur)));
  await ranger({
    id: g.id, blancs: g.white, noirs: g.black, moi, resultat: g.result, date: g.date, titre: r.titre, precision: r[moi].precision, ouverture: r.opening?.nom, fautes, comptes: r[moi].comptes, cadeaux: r.cadeaux, le: Date.now(), langue: r.langue,
  });
  avancer('analyse');
  return r;
}

/** Une gaffe devient un puzzle en plusieurs coups, tant que chaque bonne réponse est la seule. */
async function prolonger(g: ParsedGame, evals: EngineLine[][], gaffes: Gaffe[], profondeur: number) {
  const liste = gaffes.map((x) => chantier(g.fens[x.ply], evals[x.ply]));
  try {
    await derouler(liste, (fens) => analyse(fens, profondeur, 2, undefined, false), REGLE_GAFFE);
  } catch {
    return; // sans moteur, les puzzles restent en un coup
  }
  liste.forEach((c, i) => c.coups.length && allonger(gaffes[i].id, c.coups, etiqueter(c.fen, c.coups)));
}
