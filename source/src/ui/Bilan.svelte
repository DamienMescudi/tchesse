<script lang="ts">
  // Ce qu'on apprend d'un puzzle terminé : le thème, sa définition, la difficulté.
  import type { Puzzle } from '../lib/backend';
  import { titrePerso } from '../lib/etat.svelte';
  import { nombre, t } from '../lib/langue.svelte';
  import { objetDe } from '../lib/objets3d';
  import { ART } from '../lib/oeuvre';
  import { THEMES, themePrincipal } from '../lib/themes';
  let { puzzle, ok, delta = null, titre, theme }: { puzzle: Puzzle; ok: boolean; delta?: number | null; titre?: string; /** le thème à nommer, plutôt que le plus parlant */ theme?: string } = $props();
  // la longueur ne s'annonce pas ici : « Deux coups. Deux coups à trouver. » n'apprend rien
  const LONGUEURS = ['oneMove', 'short', 'long', 'veryLong'];
  const quoi = $derived(theme ?? themePrincipal(puzzle.themes.filter((x) => !LONGUEURS.includes(x))) ?? '');
  const su = $derived(THEMES[quoi]);
  const objet = $derived(objetDe(quoi));
</script>
<div class="b" class:ok role="status">
  {#if objet}<img src={ART[objet]} alt="" draggable="false" />{/if}
  <h2>{titre ?? (ok ? t('Solved', 'Réussi', 'Resuelto') : t('Missed', 'Raté', 'Fallado'))}</h2>
  {#if delta}<p class="d" class:monte={delta > 0}><b>{delta > 0 ? '+' : '−'}{Math.abs(delta)}</b> {t('rating', 'de niveau', 'de nivel')}</p>{/if}
  {#if su}<p class="t"><strong>{su.nom}</strong>{su.def}</p>{/if}
  <p class="petit doux">{puzzle.perso ? titrePerso(puzzle.perso)
    : puzzle.origine ? t(`Estimated rating: ${puzzle.rating}. Created by Stockfish from a tournament game.`, `Niveau estimé : ${puzzle.rating}. Créé par Stockfish, à partir d’une partie de tournoi.`, `Nivel estimado: ${puzzle.rating}. Creado por Stockfish a partir de una partida de torneo.`)
    : t(`Puzzle rated ${puzzle.rating}, played ${nombre(puzzle.plays)} times.`, `Puzzle de niveau ${puzzle.rating}, joué ${nombre(puzzle.plays)} fois.`, `Problema de nivel ${puzzle.rating}, jugado ${nombre(puzzle.plays)} veces.`)}</p>
</div>
<style>
  /* la lumière verte ou rouge vient de la gauche et s'éteint sur l'objet */
  .b { --c: 216 67 46; position: relative; isolation: isolate; overflow: hidden; flex: none; display: grid; align-content: center; gap: 8px; margin: -17px -18px 0; padding: 20px 18px 19px; min-height: 176px; border-bottom: 1px solid var(--trait); background: linear-gradient(100deg, rgb(var(--c) / 0.3), rgb(var(--c) / 0.09) 62%, transparent); animation: entre 0.25s var(--doux); }
  .b::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: rgb(var(--c)); }
  .ok { --c: 63 161 90; }
  img { position: absolute; z-index: -1; right: 4px; top: 10px; width: 124px; animation: pose 0.45s var(--doux); }
  h2 { font-size: clamp(31px, 2.7vw, 40px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.04em; line-height: 1; padding-right: 120px; }
  .d { font-weight: 600; color: var(--texte2); }
  .d b { font-size: var(--t2); font-weight: 780; color: var(--mal); }
  .monte b { color: var(--bien) !important; }
  .t { margin-top: 5px; padding-right: 96px; }
  .t strong { display: block; font-size: var(--t3); }
  @keyframes pose { from { opacity: 0; translate: 14px 0; rotate: 8deg; } }
</style>
