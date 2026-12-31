<script lang="ts">
  // En haut du panneau de chaque mode : sa pièce sculptée sous le même film irisé que dans le menu, son nom, et par où on sort.
  import type { Snippet } from 'svelte';
  import { holo } from '../lib/holo';
  import { t } from '../lib/langue.svelte';
  import { aller } from '../lib/nav.svelte';
  import { ART } from '../lib/oeuvre';
  import Icone from './Icone.svelte';
  type Piece = 'pion' | 'pendule' | 'cavalier' | 'dame' | 'tour' | 'roi' | 'couche';
  let { nom, piece = 'roi', image, retour, onglets, children }: { nom: string; piece?: Piece; /** autre chose qu'une pièce */ image?: Snippet; /** sans rien, on revient au menu des modes ; null, pas de flèche */ retour?: { dit: string; va: () => void } | null; /** dans l'analyse, les onglets se posent en bas de l'en-tête */ onglets?: Snippet; children?: Snippet } = $props();
  const art = $derived(piece === 'couche' ? 'o-roi' : 'h-' + piece);
  const fleche = $derived(retour === undefined ? { dit: t('All modes', 'Tous les modes', 'Todos los modos'), va: () => aller({ nom: 'puzzles' }) } : retour);
</script>
<header class="entete {piece}" class:mince={!!onglets}>
  {#if image}<div class="image">{@render image()}</div>
  {:else}<img src={ART[art]} alt="" draggable="false" />
  {#key art}<canvas use:holo={art} aria-hidden="true"></canvas>{/key}{/if}
  {#if fleche}<button class="rond retour" onclick={fleche.va} aria-label={fleche.dit} title={fleche.dit}><Icone nom="gauche" taille={20} /></button>{/if}
  <h1>{nom}</h1>
  {#if children}<div class="infos">{@render children()}</div>{/if}
  {#if onglets}<div class="onglets" role="tablist">{@render onglets()}</div>{/if}
</header>
<style>
  .entete { flex: none; position: relative; height: clamp(136px, 20vh, 190px); margin-top: calc(-1 * var(--titre-h)); display: grid; align-content: end; padding: 0 18px 15px; overflow: hidden; isolation: isolate; background: linear-gradient(#0a0b0c, var(--panneau)); }
  /* la pièce déborde en bas et laisse la gauche au titre */
  img { position: absolute; z-index: -2; top: 24px; right: 4%; height: 178%; pointer-events: none; }
  .pion img { right: -9%; height: 170%; }
  .cavalier img { right: 1%; height: 168%; }
  .tour img { right: 0; }
  .pendule img { height: 82%; top: 40px; right: 3%; }
  canvas { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; animation: vient 0.5s ease-out; }
  /* la pièce et le film se fondent dans le panneau, sans coupure */
  img, canvas { mask-image: linear-gradient(#000 58%, transparent 99%); }
  /* un bot prend plus de place qu'une pièce : c'est lui l'adversaire */
  .entete:has(.image) { height: clamp(190px, 31vh, 320px); }
  .image { position: absolute; z-index: -2; top: 8px; bottom: -4px; right: -5%; aspect-ratio: 1; }
  .entete::after { content: ''; position: absolute; z-index: -1; inset: 40% 0 0; background: linear-gradient(transparent, rgb(13 15 16 / 0.7)); pointer-events: none; }
  .roi img { right: 1%; top: 6px; height: 170%; }
  .couche img { right: 4%; top: 12px; height: 78%; }
  /* l'analyse a beaucoup à montrer : l'en-tête y est plus bas */
  .mince { height: clamp(134px, 17.4vh, 160px); padding-bottom: 0; }
  .mince h1 { font-size: clamp(27px, 2.2vw, 34px); padding-right: 96px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-bottom: 0.08em; }
  .mince .infos { margin-top: 3px; padding-right: 92px; }
  .mince .onglets { margin: 5px -18px 0; }
  /* rien ne passe derrière les onglets : la pièce s'éteint juste au-dessus */
  .mince canvas { inset: 0 0 42px; width: 100%; height: calc(100% - 42px); mask-image: linear-gradient(#000 62%, transparent 98%); }
  .mince img { opacity: 0; }
  .rond { position: absolute; left: 9px; top: 7px; color: #fff; }
  h1 { font-size: clamp(30px, 2.5vw, 40px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 1; margin-left: -0.04em; text-shadow: 0 0 16px #08090a, 0 0 5px #08090a; }
  .infos { display: flex; align-items: center; gap: 10px; margin-top: 7px; min-height: 22px; font-size: var(--t4); font-weight: 600; color: #dfe4e8; text-shadow: 0 0 8px #08090a, 0 0 3px #08090a; }
  @keyframes vient { from { opacity: 0; } }
</style>
