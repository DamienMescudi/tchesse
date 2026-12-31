<script lang="ts">
  // Petit échiquier immobile : aperçus, dernières parties, réglages.
  import type { Role } from '../lib/pieces';
  import Piece from './Piece.svelte';
  let { fen, noirs = false, dernier }: { fen: string; noirs?: boolean; dernier?: [string, string] } = $props();
  const R: Record<string, Role> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const cases = $derived.by(() => {
    const out: { sq: string; r?: Role; n?: boolean }[] = [];
    fen.split(' ')[0].split('/').forEach((l, i) => {
      let f = 0;
      for (const c of l) {
        if (/\d/.test(c)) for (let k = 0; k < +c; k++) out.push({ sq: 'abcdefgh'[f++] + (8 - i) });
        else out.push({ sq: 'abcdefgh'[f++] + (8 - i), r: R[c.toLowerCase()], n: c === c.toLowerCase() });
      }
    });
    return noirs ? out.reverse() : out;
  });
</script>
<div class="mini" aria-hidden="true">
  {#each cases as c}<i class:d={dernier?.includes(c.sq)}>{#if c.r}<Piece role={c.r} noir={c.n} />{/if}</i>{/each}
</div>
<style>
  .mini { display: grid; grid-template-columns: repeat(8, 1fr); aspect-ratio: 1; width: 100%; border-radius: 3px; overflow: hidden; background: var(--damier) 0 0 / 25% 25%; }
  i { aspect-ratio: 1; min-width: 0; position: relative; }
  .d { background: rgb(247 208 62 / 0.7); }
</style>
