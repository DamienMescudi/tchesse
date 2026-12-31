<script lang="ts">
  // Joue un puzzle : coup adverse, réponse, vérification, solution.
  import { onDestroy, untrack } from 'svelte';
  import type { Puzzle } from '../lib/backend';
  import { analyse } from '../lib/backend';
  import { makeFen, makeSan, moveOf, posOf, uciOf, type Color } from '../lib/chess';
  import { winPct, type EngineLine } from '../lib/evalmath';
  import { explainBad, type Note } from '../lib/explain';
  import { lineAt } from '../lib/report';
  import type { Fleche } from '../lib/fleches';
  import { son } from '../lib/son';
  import Plateau from './Plateau.svelte';

  let { puzzle, combo = 0, rapide = false, insister = false, fleches = [], onfin, onrate, onraison, onpret }: {
    puzzle: Puzzle; combo?: number; rapide?: boolean;
    /** après une erreur, le coup est repris et on continue à chercher */
    insister?: boolean;
    /** posées sur la position tant qu'on n'a rien essayé */ fleches?: Fleche[];
    /** `autre` : une réponse aussi bonne que celle qui était prévue */
    onfin: (ok: boolean, autre?: string) => void; onrate?: (san: string) => void;
    /** pourquoi l'essai ne marche pas, lu par Stockfish juste après */ onraison?: (note: Note) => void; onpret?: (camp: Color) => void;
  } = $props();

  type Etat = 'intro' | 'joue' | 'attend' | 'verif' | 'gagne' | 'perdu';
  let etat = $state<Etat>('intro');
  let fen = $state(untrack(() => puzzle.fen));
  let i = $state(0);
  let dernier = $state.raw<[string, string] | null>(null);
  let camp = $state<Color>('white');
  let rev = $state(0);
  let cases = $state.raw<Record<string, string>>({});
  let effet = $state<'' | 'ok' | 'non'>('');
  /** la position à résoudre, une fois le coup d'en face joué */
  let depart = '';
  let vivant = true;
  const minuteurs = new Set<ReturnType<typeof setTimeout>>();
  const dans = (ms: number, f: () => void) => {
    const t = setTimeout(() => (minuteurs.delete(t), vivant && f()), ms);
    minuteurs.add(t);
  };
  onDestroy(() => {
    vivant = false;
    minuteurs.forEach(clearTimeout);
  });

  $effect(() => {
    const p = puzzle;
    untrack(() => {
      minuteurs.forEach(clearTimeout);
      minuteurs.clear();
      fen = p.fen;
      dernier = null;
      cases = {};
      effet = '';
      const trait = posOf(p.fen).turn;
      if (p.perso) {
        camp = trait;
        i = 0;
        etat = 'joue';
        depart = fen;
        onpret?.(camp);
        return;
      }
      camp = trait === 'white' ? 'black' : 'white';
      i = 1;
      etat = 'intro';
      dans(rapide ? 260 : 520, () => {
        pousser(p.moves[0], true);
        depart = fen;
        etat = 'joue';
        onpret?.(camp);
      });
    });
  });

  function pousser(uci: string, lui = false) {
    const pos = posOf(fen);
    const m = moveOf(uci);
    const san = makeSan(pos, m);
    const std = uciOf(pos, m);
    pos.play(m);
    fen = makeFen(pos.toSetup());
    dernier = [std.slice(0, 2), std.slice(2, 4)];
    son.coup(san, lui);
    return pos;
  }
  function flash(e: 'ok' | 'non') {
    effet = '';
    requestAnimationFrame(() => (effet = e));
  }

  async function oncoup(uci: string) {
    if (etat !== 'joue') return;
    cases = {};
    const attendu = puzzle.moves[i];
    const pos = posOf(fen);
    const essai = posOf(fen);
    essai.play(moveOf(uci));
    let bon = uciOf(pos, moveOf(uci)) === uciOf(pos, moveOf(attendu)) || essai.isCheckmate();
    let autre = false;
    let lues: EngineLine[][] | null = null;
    if (!bon && puzzle.perso) {
      etat = 'verif';
      try {
        lues = await analyse([fen, makeFen(essai.toSetup())], 15, 1, undefined, false);
        if (!vivant) return;
        if (lues?.[0][0] && lues[1][0]) autre = bon = winPct(lues[0][0]) - (100 - winPct(lues[1][0])) <= 4;
      } catch { /* sans moteur, on s'en tient au coup attendu */ }
      etat = 'joue';
    }
    // la suite prévue ne vaut que pour le coup prévu : une autre bonne réponse termine le puzzle
    if (bon) return reussi(uci, autre || essai.isCheckmate());
    if (insister) {
      son.erreur();
      flash('non');
      rev++;
      onrate?.(makeSan(pos, moveOf(uci)));
      if (onraison) void raisonner(fen, uci, lues);
      return;
    }
    etat = 'perdu';
    son.erreur();
    flash('non');
    rev++;
    onfin(false);
    if (!rapide) dans(650, () => solution(i));
  }
  /** Dit pourquoi un essai est mauvais, avec les mêmes phrases que l'analyse d'une partie. */
  async function raisonner(ou: string, uci: string, lues: EngineLine[][] | null) {
    const pos = posOf(ou);
    pos.play(moveOf(uci));
    const suite = makeFen(pos.toSetup());
    try {
      const r = lues ?? (await analyse([ou, suite], 15, 1, undefined, false));
      if (!vivant || !r) return;
      const n = +ou.split(' ')[5];
      onraison?.(explainBad({ fen: ou, uci, before: lineAt(ou, r[0]), after: lineAt(suite, r[1]), me: camp, ply: (n - 1) * 2 + (camp === 'black' ? 1 : 0), moved: new Set() }));
    } catch { /* sans moteur, on sait seulement que ce n'est pas le bon coup */ }
  }
  function reussi(uci: string, fini: boolean) {
    const autre = fini && uciOf(posOf(fen), moveOf(uci)) !== uciOf(posOf(fen), moveOf(puzzle.moves[i])) ? makeSan(posOf(fen), moveOf(uci)) : undefined;
    pousser(uci);
    i++;
    if (fini || i >= puzzle.moves.length) {
      etat = 'gagne';
      son.reussi(combo);
      flash('ok');
      onfin(true, autre);
    } else {
      etat = 'attend';
      dans(rapide ? 160 : 320, () => {
        pousser(puzzle.moves[i], true);
        i++;
        etat = 'joue';
      });
    }
  }
  function solution(k: number) {
    if (k >= puzzle.moves.length) return;
    pousser(puzzle.moves[k]);
    cases = { [puzzle.moves[k].slice(2, 4)]: 'bien' };
    if (k + 1 < puzzle.moves.length) dans(850, () => (pousser(puzzle.moves[k + 1], true), dans(850, () => solution(k + 2))));
  }

  /** Joker « Indice » : montre la pièce à jouer. */
  export function indice() {
    if (etat !== 'joue') return false;
    cases = { [puzzle.moves[i].slice(0, 2)]: 'indice' };
    return true;
  }
  /** Abandonne la recherche et déroule la réponse. */
  export function montrer() {
    if (etat !== 'joue') return;
    etat = 'perdu';
    cases = {};
    onfin(false);
    solution(i);
  }
  /** Rejoue une suite depuis le début du puzzle. Tant qu'on cherche encore, l'échiquier revient ensuite à la position. */
  export function rejouer(coups: string[], apres?: () => void) {
    if (!depart || etat === 'attend' || etat === 'verif') return false;
    const cherche = etat === 'joue', avant = { fen, dernier };
    if (cherche) etat = 'attend';
    minuteurs.forEach(clearTimeout);
    minuteurs.clear();
    cases = {};
    fen = depart;
    dernier = null;
    const pas = (k: number) => {
      if (k < coups.length) return void (pousser(coups[k], k % 2 > 0), dans(k + 1 < coups.length ? 950 : 1500, () => pas(k + 1)));
      if (cherche) (({ fen, dernier } = avant), (etat = 'joue'));
      apres?.();
    };
    dans(450, () => pas(0));
    return true;
  }
</script>

<div class="res {effet}">
  <Plateau {fen} orientation={camp} jouable={etat === 'joue' ? camp : null} {dernier} {cases} {fleches} {rev} {oncoup} vitesse={rapide ? 160 : 270} />
</div>

<style>
  .res { position: relative; }
  .res::after { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; }
  .res.ok::after { animation: halo-ok 1.1s var(--doux); }
  .res.non { animation: hoche 0.5s ease-in-out; }
  .res.non::after { animation: halo-non 0.9s var(--doux); }
  /* une lueur qui s'ouvre autour du plateau, puis s'éteint */
  @keyframes halo-ok { 0% { opacity: 0.95; box-shadow: 0 0 0 0 var(--bien), 0 0 0 0 color-mix(in srgb, var(--bien) 60%, transparent); } 100% { opacity: 0; box-shadow: 0 0 0 4px var(--bien), 0 0 50px 22px color-mix(in srgb, var(--bien) 50%, transparent); } }
  @keyframes halo-non { 0% { opacity: 0.8; box-shadow: 0 0 0 4px var(--mal); } 100% { opacity: 0; box-shadow: 0 0 0 4px var(--mal); } }
  @keyframes hoche { 25% { transform: translateX(-4px); } 55% { transform: translateX(3px); } 80% { transform: translateX(-1px); } }
</style>
