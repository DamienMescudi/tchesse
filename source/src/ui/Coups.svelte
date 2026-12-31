<script lang="ts">
  // La feuille de partie : numéros, figurines, verdicts, et le temps passé sur chaque coup.
  import { decimales } from '../lib/langue.svelte';
  import type { GameMove } from '../lib/pgn';
  import type { Verdict } from '../lib/report';
  import San from './San.svelte';
  import Signe from './Signe.svelte';
  let { coups, verdicts, actuel, onva, page = false, suit = true, premier = 1 }: { coups: GameMove[]; verdicts?: (Verdict | undefined)[]; actuel: number; onva: (ply: number) => void; /** posée dans une page qui défile, au lieu de défiler elle-même */ page?: boolean; suit?: boolean; /** le numéro du premier coup */ premier?: number } = $props();
  /** une partie qui part d'une position posée peut commencer par les Noirs, à n'importe quel numéro */
  const vide = $derived(coups[0]?.color === 'black' ? 1 : 0);
  const tours = $derived(Array.from({ length: Math.ceil((coups.length + vide) / 2) }, (_, i) => i * 2 - vide));
  const max = $derived(Math.max(1, ...coups.map((c) => c.spent ?? 0)));
  const chrono = $derived(coups.some((c) => c.spent !== undefined));
  const duree = (s: number) => (s < 60 ? `${decimales(s, 1)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')}` : `${Math.floor(s / 3600)} h`);
  let boite: HTMLElement;
  const cadre = () => (page ? boite.closest('.corps')! : boite);
  /** Garde le coup en cours visible. Dans une page, seulement si la feuille est déjà sous les yeux. */
  function suivre() {
    if (page && (!suit || boite.getBoundingClientRect().top > cadre().getBoundingClientRect().bottom - 30)) return;
    boite.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  $effect(() => {
    if (actuel < 0) return void boite.scrollTo({ top: 0 });
    void coups;
    suivre();
  });
  // une remarque qui s'ouvre rétrécit la place : le coup en cours reste visible
  $effect(() => {
    const o = new ResizeObserver(suivre);
    o.observe(cadre());
    return () => o.disconnect();
  });
</script>
<div class="feuille" class:page bind:this={boite}>
  {#each tours as t}
    <div class="tour">
      <span class="num">{(t + vide) / 2 + premier}.</span>
      {#each [t, t + 1] as p}
        {#if coups[p]}<button class:on={p === actuel} onclick={() => onva(p)}>{#if verdicts?.[p]}<Signe v={verdicts[p]!} taille={15} />{/if}<San san={coups[p].san} /></button>{:else}<span></span>{/if}
      {/each}
      {#if chrono}<span class="tps">{#each [t, t + 1] as p}{#if coups[p]?.spent !== undefined}<span class:n={coups[p].color === 'black'}><i style="width:{Math.max(2, (coups[p].spent! / max) * 46)}px"></i><em>{duree(coups[p].spent!)}</em></span>{/if}{/each}</span>{/if}
    </div>
  {/each}
</div>
<style>
  .feuille { position: relative; flex: 1; min-height: 0; overflow-y: auto; }
  .page { flex: none; overflow: visible; }
  .page button { scroll-margin-block: 34px; }
  .tour { display: grid; grid-template-columns: 39px minmax(0, 1fr) minmax(0, 1fr) 99px; align-items: center; min-height: 30px; padding-right: 7px; }
  .num { padding-left: 15px; color: var(--texte2); font-weight: 600; font-size: var(--t5); }
  button { justify-self: start; display: flex; align-items: center; gap: 6px; min-height: 25px; padding: 2px 8px; border-radius: 3px; font-weight: 650; }
  button:hover:not(.on) { background: var(--creux2); }
  button.on { background: var(--prim); color: var(--sur-prim); }
  .tps { display: grid; line-height: 13px; }
  .tps > span { display: grid; grid-template-columns: 40px 1fr; align-items: center; gap: 5px; height: 13px; }
  .tps i { justify-self: end; height: 8px; border-radius: 2px; background: #dfe3e6; }
  .tps .n i { background: #646b72; }
  .tps em { font-style: normal; font-size: 11px; color: var(--texte2); white-space: nowrap; }
</style>
