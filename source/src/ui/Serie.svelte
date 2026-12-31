<script lang="ts">
  // Au-dessus de l'échiquier : où on en est dans la série, un trait par position.
  let { faits, ici = -1 }: { /** réussi, raté, ou pas encore fait */ faits: (boolean | undefined)[]; ici?: number } = $props();
</script>
<span class="serie">{#each faits as ok, i}<i class:f={ok} class:x={ok === false} class:ici={i === ici && ok === undefined}></i>{/each}</span>
<style>
  .serie { display: flex; gap: 4px; flex: 1; justify-content: flex-end; }
  i { width: clamp(16px, 2vw, 34px); height: 7px; border-radius: 2px; background: rgb(255 255 255 / 0.17); }
  .ici { background: var(--sur-sol); }
  .f { background: #3FA15A; }
  .x { background: #D8432E; }
</style>
