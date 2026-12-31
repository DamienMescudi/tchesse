<script lang="ts">
  // Un téléchargement en cours : ce qui se passe, où il en est.
  import { pourcent, t } from '../lib/langue.svelte';
  let { nom, part, controle }: { nom: string; part: number; controle: boolean } = $props();
  const n = $derived(Math.floor(part * 100));
</script>
<div class="charge">
  <p role="status">{controle ? t('Checking the file and installing it.', 'Je vérifie le fichier et je l’installe.', 'Compruebo el archivo y lo instalo.') : nom}{#if !controle}<b>{pourcent(n)}</b>{/if}</p>
  <span class="barre" role="progressbar" aria-label={nom} aria-valuemin={0} aria-valuemax={100} aria-valuenow={n}><i style="scale:{part} 1"></i></span>
</div>
<style>
  .charge { display: grid; gap: 10px; }
  p { display: flex; justify-content: space-between; gap: 12px; font-weight: 650; }
  b { font-variant-numeric: tabular-nums; }
  .barre { height: 6px; border-radius: 3px; overflow: hidden; background: var(--creux2); }
  .barre i { display: block; height: 100%; background: linear-gradient(90deg, #8d959c, #f2f4f5); transform-origin: 0 50%; transition: scale 0.25s linear; }
</style>
