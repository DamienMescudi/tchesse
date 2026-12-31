<script lang="ts">
  // Ce que voit Stockfish : une ligne par bon coup, avec son évaluation.
  import { sanLine } from '../lib/chess';
  import { evalText, type EngineLine } from '../lib/evalmath';
  import San from './San.svelte';
  let { fen, lines, onjouer }: { fen: string; lines: EngineLine[]; /** un clic joue le premier coup de la ligne */ onjouer?: (uci: string) => void } = $props();
</script>
{#snippet ligne(x: EngineLine)}<strong>{evalText(x, fen.split(' ')[1] === 'w')}</strong><span>{#each sanLine(fen, x.pv, 7) as m}<San san={m.san} />{' '}{/each}</span>{/snippet}
<ul>{#each lines as x}<li>{#if onjouer}<button onclick={() => onjouer(x.pv[0])}>{@render ligne(x)}</button>{:else}{@render ligne(x)}{/if}</li>{/each}</ul>
<style>
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 3px; }
  li, button { font-size: var(--t5); }
  li:not(:has(button)), button { display: grid; grid-template-columns: 49px minmax(0, 1fr); align-items: baseline; }
  button { width: calc(100% + 12px); margin: 0 -6px; padding: 1px 6px; border-radius: 3px; }
  button:hover { background: var(--creux2); }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
</style>
