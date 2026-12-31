<script lang="ts">
  // Les coups du labo : la ligne principale sur deux colonnes, les variantes et les notes dessous, là où elles partent.
  import type { Noeud } from '../lib/labo.svelte';
  import { t } from '../lib/langue.svelte';
  import San from './San.svelte';
  let { racine, chemin, onva }: { racine: Noeud; chemin: number[]; onva: (chemin: number[]) => void } = $props();

  type Case = { n: Noeud; c: number[] } | null;
  type Bloc = { tour: string; b: Case; n: Case } | { note: string } | { de: Noeud; c: number[] };
  const ici = $derived(chemin.join());
  const trait = (n: Noeud) => n.fen.split(' ')[1];
  /** « 12. » ou « 12… », pour le coup qui part de ce nœud */
  const numero = (n: Noeud, noir = trait(n) === 'b') => `${n.fen.split(' ')[5]}${noir ? '…' : '.'}`;
  const blocs = $derived.by(() => {
    const l: Bloc[] = [];
    let n = racine, c: number[] = [], ouvert: Extract<Bloc, { tour: string }> | null = null;
    if (n.note) l.push({ note: n.note });
    while (n.suite.length) {
      const s = n.suite[0], ou = { n: s, c: [...c, 0] };
      if (trait(n) === 'w') l.push((ouvert = { tour: numero(n), b: ou, n: null }));
      else if (ouvert) (ouvert.n = ou), (ouvert = null);
      else l.push({ tour: numero(n, false), b: null, n: ou });
      const autres = n.suite.slice(1);
      if (s.note || autres.length) {
        ouvert = null;
        if (s.note) l.push({ note: s.note });
        autres.forEach((_, i) => l.push({ de: n, c: [...c, i + 1] }));
      }
      c = [...c, 0];
      n = s;
    }
    return l;
  });
  let boite: HTMLElement;
  $effect(() => {
    void ici;
    void blocs;
    boite.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  });
</script>

{#snippet coup(n: Noeud, c: number[])}<button class:on={c.join() === ici} aria-current={c.join() === ici} onclick={() => onva(c)}>{#if n.san === '--'}{t('pass', 'passe', 'pasa')}{:else}<San san={n.san} />{/if}</button>{/snippet}
<!-- une variante se lit d'une traite ; ce qui en part encore se met entre parenthèses -->
{#snippet suite(de: Noeud, c: number[], debut: boolean)}
  {@const n = de.suite[c.at(-1)!]}
  <span class="k">{#if debut || trait(de) === 'w'}<i>{numero(de)}</i>{/if}{@render coup(n, c)}</span>
  {#if n.note}<em>{n.note}</em>{/if}
  {#if c.at(-1) === 0}{#each de.suite.slice(1) as _, i}<span class="par">({@render suite(de, [...c.slice(0, -1), i + 1], true)})</span>{/each}{/if}
  {#if n.suite.length}{@render suite(n, [...c, 0], !!n.note || (c.at(-1) === 0 && de.suite.length > 1))}{/if}
{/snippet}

<div class="arbre" bind:this={boite}>
  {#each blocs as b}
    {#if 'tour' in b}<div class="tour"><span class="num">{b.tour}</span>{#each [b.b, b.n] as x}{#if x}{@render coup(x.n, x.c)}{:else}<span class="vide">…</span>{/if}{/each}</div>
    {:else if 'note' in b}<p class="note">{b.note}</p>
    {:else}<p class="var">{@render suite(b.de, b.c, true)}</p>{/if}
  {/each}
</div>

<style>
  .arbre { position: relative; }
  .tour { display: grid; grid-template-columns: 39px minmax(0, 1fr) minmax(0, 1fr); align-items: center; min-height: 30px; padding-right: 18px; }
  .num { padding-left: 15px; color: var(--texte2); font-weight: 600; font-size: var(--t5); }
  .vide { padding-left: 8px; color: var(--texte2); }
  button { display: inline-flex; align-items: center; justify-self: start; min-height: 25px; padding: 2px 8px; border-radius: 3px; font-weight: 650; }
  button:hover:not(.on) { background: var(--creux2); }
  button.on { background: var(--prim); color: var(--sur-prim); }
  .note, .var { padding: 6px 18px 8px 23px; border-left: 2px solid var(--trait); margin: 2px 0 4px 15px; }
  .note { line-height: 1.45; user-select: text; }
  .var { font-size: var(--t5); line-height: 1.9; background: var(--creux); }
  /* une lettre invisible devant : la figurine s'aligne sur le texte, pas l'inverse */
  .var button::before { content: '\200b'; }
  .var button { min-height: 0; padding: 1px 5px; line-height: 1.45; }
  .var i { font-style: normal; color: var(--texte2); font-weight: 600; margin-right: 1px; }
  .var em { font-style: normal; color: var(--texte2); margin: 0 4px 0 2px; }
  .k { white-space: nowrap; }
  .par { color: var(--texte2); }
  .par :global(button:not(.on)) { color: var(--texte); }
</style>
