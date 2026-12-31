<script lang="ts">
  // La bande d'un joueur, au-dessus ou au-dessous du plateau.
  import type { Materiel } from '../lib/materiel';
  import { horloge } from '../lib/materiel';
  import Piece from './Piece.svelte';
  let { nom, elo, noir = false, materiel, pendule }: { nom: string; elo?: number; noir?: boolean; materiel?: Materiel; pendule?: number } = $props();
</script>
<div class="bande">
  <span class="case-p" class:n={noir}><Piece role="king" {noir} /></span>
  <div class="id">
    <span class="q"><strong>{nom}</strong>{#if elo}<span>{elo}</span>{/if}</span>
    {#if materiel}<span class="pris">{#each materiel.pris as p, i}<b class:col={i && materiel.pris[i - 1] === p}><Piece role={p} plein /></b>{/each}{#if materiel.plus > 0}<em>+{materiel.plus}</em>{/if}</span>{/if}
  </div>
  {#if pendule !== undefined}<span class="pen chiffres" class:noir>{horloge(pendule)}</span>{/if}
</div>
<style>
  .id { display: grid; line-height: 1.25; min-width: 0; }
  .q { display: flex; gap: 6px; min-width: 0; }
  .q strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .q span { color: var(--sur-sol2); }
  .pris { display: flex; align-items: center; height: 15px; color: var(--sur-sol2); }
  .pris b { width: 15px; height: 15px; margin-left: 1px; }
  .pris b.col { margin-left: -9px; }
  .pris b:first-child { margin-left: -3px; }
  .pris em { font-style: normal; font-size: var(--t5); font-weight: 650; margin-left: 4px; }
  .pen { margin-left: auto; font-weight: 700; font-size: var(--t3); min-width: 69px; text-align: center; padding: 5px 8px; border-radius: 3px; background: #f2f4f5; color: #0d0f10; }
  .pen.noir { background: #050607; box-shadow: inset 0 0 0 1px var(--relief-bord); color: #f2f4f5; }
</style>
