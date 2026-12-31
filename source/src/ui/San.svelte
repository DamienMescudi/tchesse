<script lang="ts">
  import { figurine, type Role } from '../lib/pieces';
  let { san }: { san: string } = $props();
  const R: Record<string, Role> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const head = $derived(R[san[0]]);
  const promo = $derived(san.match(/=([NBRQ])/)?.[1]);
  const corps = $derived((head ? san.slice(1) : san).replace(/=[NBRQ]/, '='));
  const bouts = $derived(promo ? corps.split('=') : [corps]);
</script>
{#if head}<span class="fig">{@html figurine(head)}</span>{/if}<span aria-hidden="true">{bouts[0]}{#if promo}=<span class="fig">{@html figurine(R[promo])}</span>{bouts[1]}{/if}</span><span class="lu">{san}</span>
<style>.lu { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }</style>
