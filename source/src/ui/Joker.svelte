<script lang="ts">
  // Le joker « Indice » : une torche, un nom, autant de fois qu'on veut.
  import { t } from '../lib/langue.svelte';
  import { ART } from '../lib/oeuvre';
  let { art, nom, effet, pret, onuse }: { art: string; nom: string; effet: string; pret: boolean; onuse: () => void } = $props();
</script>

<button class:pret aria-disabled={!pret} aria-label={t(`${nom}: ${effet}.`, `${nom} : ${effet}.`, `${nom}: ${effet}.`)} onclick={() => pret && onuse()}>
  <img src={ART['j-' + art]} alt="" draggable="false" />
  <span>{nom}</span>
</button>

<style>
  button { position: relative; height: 111px; overflow: hidden; border-radius: 3px; background: radial-gradient(70% 46% at 50% 62%, #2b3036, #141719 92%); outline-offset: -3px; cursor: default; }
  img { position: absolute; left: 50%; top: 18px; width: 71px; height: 71px; translate: -50% 0; transition: translate 0.2s var(--doux), scale 0.2s var(--doux), filter 0.2s; pointer-events: none; filter: brightness(0.72); }
  span { position: absolute; inset: auto 0 7px; text-align: center; font-size: var(--t5); font-weight: 700; line-height: 1.25; }
  .pret { cursor: pointer; }
  .pret img { filter: none; }
  .pret:hover { background: radial-gradient(80% 60% at 50% 60%, #59626b, #1b1f22 92%); }
  .pret:hover img { translate: -50% -4px; scale: 1.07; }
  .pret:active img { translate: -50% 0; scale: 0.97; }
</style>
