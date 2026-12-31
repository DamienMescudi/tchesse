<script lang="ts" module>
  // Une seule famille d'icônes : Phosphor (voir src/icones/LICENCE.md).
  const F = import.meta.glob<string>('../icones/*.svg', { query: '?raw', import: 'default', eager: true });
  const ICONES = Object.fromEntries(Object.entries(F).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -4), v]));
</script>
<script lang="ts">
  let { nom, taille = 22 }: { nom: string; taille?: number } = $props();
</script>
<span class="ic" style="width:{taille}px;height:{taille}px" aria-hidden="true">{@html ICONES[nom]}</span>
<style>
  .ic { display: block; flex: none; }
  .ic :global(svg) { display: block; width: 100%; height: 100%; }
</style>
