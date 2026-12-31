<script lang="ts">
  import { jeuSur } from '../lib/palettes';
  import { figurine, pieceSrc, type Role } from '../lib/pieces';
  import { profil } from '../lib/etat.svelte';
  let { role, noir = false, plein = false, jeu }: { role: Role; noir?: boolean; plein?: boolean; jeu?: string } = $props();
</script>
{#if plein}<span class="piece" aria-hidden="true">{@html figurine(role)}</span>{:else}<img class="piece" src={pieceSrc(jeuSur(jeu ?? profil.pieces, profil), role, noir)} alt="" draggable="false" />{/if}
<style>
  .piece { display: block; width: 100%; height: 100%; }
  .piece :global(svg) { display: block; width: 100%; height: 100%; }
</style>
