<script lang="ts">
  // Texte avec coups cliquables : « … [[Nxe5|f3e5]] … »
  import San from './San.svelte';
  let { texte, onclic, onsurvol }: { texte: string; onclic?: (uci: string, ply?: number) => void; onsurvol?: (uci: string | null) => void } = $props();
  const morceaux = $derived(
    texte.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((m) => {
      const c = m.match(/^\[\[([^|]+)\|([^|\]]+)(?:\|(\d+))?\]\]$/);
      return c ? { san: c[1], uci: c[2], ply: c[3] ? +c[3] : undefined } : { txt: m };
    }),
  );
</script>
{#each morceaux as m}{#if 'san' in m}{#if onclic}<button class="puce" onclick={() => onclic(m.uci!, m.ply)} onmouseenter={() => onsurvol?.(m.uci!)} onmouseleave={() => onsurvol?.(null)}><San san={m.san!} /></button>{:else}<span class="puce"><San san={m.san!} /></span>{/if}{:else}{m.txt}{/if}{/each}
