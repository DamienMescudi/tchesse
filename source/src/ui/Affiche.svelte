<script lang="ts">
  // La place de l'échiquier quand il n'y a rien à lire dessus : une pièce, un mot. Un clic lance ce que le mot annonce.
  import type { Sculpture } from '../lib/oeuvre';
  import Oeuvre from './Oeuvre.svelte';
  let { piece, effet, mot, dit = '', onclick }: { piece: Sculpture; effet: 'eclats' | 'fil' | 'texte' | 'grain'; mot: string; dit?: string; onclick?: () => void } = $props();
</script>
{#snippet dedans()}
  <span class="o"><Oeuvre {piece} {effet} calme={!onclick} echelle={piece === 'pendule' ? 0.86 : 1} miroir={piece === 'cavalier' && effet === 'eclats'} coupe={piece === 'cavalier' && effet === 'eclats' ? 0.49 : 0.5} /></span>
  <span class="l"><strong style="--n:{Math.max(7, mot.length)}">{mot}</strong>{#if dit}<span>{dit}</span>{/if}</span>
{/snippet}
{#if onclick}<button class="affiche" {onclick}>{@render dedans()}</button>{:else}<div class="affiche">{@render dedans()}</div>{/if}
<style>
  .affiche { position: absolute; inset: 0; display: block; width: 100%; height: 100%; min-height: 0; container-type: inline-size; color: var(--sur-sol); text-align: left; }
  .o { position: absolute; inset: 22px 0 87px; }
  .l { position: absolute; left: 34px; right: 0; bottom: 29px; display: grid; gap: 4px; pointer-events: none; text-shadow: 0 0 22px var(--sol), 0 0 8px var(--sol); }
  .l strong { font-size: min(calc(94cqw / var(--n)), 111px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 0.95; margin-left: -0.05em; }
  .l span { font-size: var(--t3); font-weight: 600; color: var(--sur-sol); }
  .affiche:is(button):hover .l span { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
</style>
