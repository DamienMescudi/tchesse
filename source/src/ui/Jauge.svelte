<script lang="ts">
  // La barre d'évaluation, à gauche du plateau.
  let { blancs, texte = '', inverse = false }: { blancs: number; texte?: string; inverse?: boolean } = $props();
  const court = $derived(texte.replace(/^[+−-]/, '').replace(/([.,]\d)\d$/, '$1'));
  // l'évaluation se lit du côté de celui qui mène
  const enHaut = $derived(blancs < 50 !== inverse);
</script>
<div class="jauge" class:inverse aria-hidden="true">
  <div style="height:{texte === '1-0' ? 100 : texte === '0-1' ? 0 : Math.max(4, Math.min(96, blancs))}%"></div>
  {#if court}<span class:haut={enHaut} class:clair={blancs < 50}>{court}</span>{/if}
</div>
<style>
  .jauge { position: relative; border-radius: 3px; background: #1b1e21; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1); }
  .inverse { justify-content: flex-start; }
  div div { background: #f2f4f5; transition: height 0.55s var(--doux); }
  span { position: absolute; left: -4px; right: -4px; bottom: 5px; text-align: center; font-size: 9px; font-weight: 700; font-stretch: 80%; color: #0d0f10; }
  .haut { bottom: auto; top: 5px; }
  .clair { color: #f2f4f5; }
</style>
