<script lang="ts">
  // Joue un puzzle : coup adverse, réponse, vérification, solution.
  import { onDestroy, untrack } from 'svelte';
  import type { Puzzle } from '../lib/backend';
  import { analyse } from '../lib/backend';
  import { makeFen, makeSan, moveOf, posOf, uciOf, type Color } from '../lib/chess';
  import { winPct } from '../lib/evalmath';
  import { son } from '../lib/son';
  import Plateau from './Plateau.svelte';

  let { puzzle, combo = 0, rapide = false, insister = false, onfin, onrate, onpret }: {
    puzzle: Puzzle; combo?: number; rapide?: boolean;
    /** après une erreur, le coup est repris et on continue à chercher */
    insister?: boolean;
    onfin: (ok: boolean) => void; onrate?: (san: string) => void; onpret?: (camp: Color) => void;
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
        onpret?.(camp);
        return;
      }
      camp = trait === 'white' ? 'black' : 'white';
      i = 1;
      etat = 'intro';
      dans(rapide ? 260 : 520, () => {
        pousser(p.moves[0], true);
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
    if (!bon && puzzle.perso) {
      etat = 'verif';
      try {
        const r = await analyse([fen, makeFen(essai.toSetup())], 15, 1, undefined, false);
        if (!vivant) return;
        if (r?.[0][0] && r[1][0]) autre = bon = winPct(r[0][0]) - (100 - winPct(r[1][0])) <= 4;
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
      return;
    }
    etat = 'perdu';
    son.erreur();
    flash('non');
    rev++;
    onfin(false);
    if (!rapide) dans(650, () => solution(i));
  }
  function reussi(uci: string, fini: boolean) {
    pousser(uci);
    i++;
    if (fini || i >= puzzle.moves.length) {
      etat = 'gagne';
      son.reussi(combo);
      flash('ok');
      onfin(true);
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
  export const enJeu = () => etat === 'joue';
</script>

<div class="res {effet}">
  <Plateau {fen} orientation={camp} jouable={etat === 'joue' ? camp : null} {dernier} {cases} {rev} {oncoup} vitesse={rapide ? 160 : 270} />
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
