<script lang="ts">
  import { profil, QUETES } from '../lib/etat.svelte';
  import { t } from '../lib/langue.svelte';
  import Icone from './Icone.svelte';
</script>
<div class="o">
  {#each profil.jour.quetes as q}{@const fait = q.fait >= q.but}
    <div class:fait><span class="r" style="--p:{(q.fait / q.but) * 100}%"><i>{#if fait}<Icone nom="check" taille={13} />{/if}</i></span><span>{QUETES[q.id](q.but)}</span><b class="chiffres">{fait ? t('Done', 'Fait', 'Hecho') : `${q.fait} / ${q.but}`}</b></div>
  {/each}
</div>
<style>
  .o { display: grid; gap: 8px; }
  .o > div { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: 10px; }
  .r { width: 24px; height: 24px; border-radius: 50%; padding: 4px; background: conic-gradient(var(--prim) var(--p), #343a40 0); }
  .r i { display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; background: var(--panneau); }
  .fait .r { background: #3FA15A; }
  .fait .r i { background: none; color: #fff; }
  .fait > span:nth-child(2) { color: var(--texte2); }
  b { font-size: var(--t5); }
</style>
