<script lang="ts">
  // Une tuile du panneau, comme celles du menu des modes : un nom, parfois un nombre, un objet sculpté. Choisie, elle s'irise.
  import { holo } from '../lib/holo';
  import { ART } from '../lib/oeuvre';
  let { art, nom, nb, sur, on = false, film = true, petite = false, onclick }: { art: string; nom: string; nb?: number | string; sur?: number; on?: boolean; film?: boolean; petite?: boolean; /** sans action, la tuile ne fait qu'afficher */ onclick?: () => void } = $props();
</script>
{#snippet dedans()}
  <img src={ART[art]} alt="" draggable="false" />
  {#if on && film}<canvas use:holo={art} aria-hidden="true"></canvas>{/if}
  {#if nb !== undefined}<b class="gros">{nb}{#if sur !== undefined}<small>/{sur}</small>{/if}</b>{/if}
  <span>{nom}</span>
{/snippet}
{#if onclick}<button class="t" class:on class:petite class:piece={art.startsWith('h-')} aria-pressed={on} {onclick}>{@render dedans()}</button>
{:else}<div class="t fixe" class:on class:petite>{@render dedans()}</div>{/if}

<style>
  .t { position: relative; min-width: 0; overflow: hidden; isolation: isolate; background: linear-gradient(#131618, #0e1011); transition: background 0.15s; outline-offset: -3px; }
  .t::before { content: ''; position: absolute; z-index: 1; inset: 0 0 auto; height: 2px; background: #fff; scale: 0 1; transform-origin: 0 0; transition: scale 0.25s var(--doux); }
  button.on::before { scale: 1; }
  button:hover:not(.on) { background: linear-gradient(#1c2023, #131618); }
  img { position: absolute; z-index: -2; right: 7px; top: 0; bottom: 0; margin: auto 0; height: min(86%, 112px); opacity: 0.6; /* pas de translate : le film se cale sur la place réelle de l'image */ transition: opacity 0.15s; pointer-events: none; }
  button:hover img { opacity: 0.85; }
  .on img { opacity: 1; }
  canvas { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; animation: leve 0.35s ease-out; }
  @keyframes leve { from { opacity: 0; } }
  span { position: absolute; left: 14px; right: 10px; bottom: 10px; font-weight: 720; font-stretch: 108%; line-height: 1.2; color: var(--texte2); text-shadow: 0 0 6px #0b0d0e, 0 0 3px #0b0d0e; transition: color 0.12s; }
  .on span, button:hover span, .fixe span { color: var(--texte); }
  b { position: absolute; left: 14px; top: 13px; font-size: 32px; }
  /* petite : l'objet au-dessus, le nom dessous, centrés */
  .petite img { right: 50%; top: 9px; bottom: auto; margin: 0; height: calc(100% - 41px); translate: 50% 0; }
  .petite span { left: 3px; right: 3px; bottom: 9px; text-align: center; font-size: var(--t5); font-stretch: 100%; white-space: nowrap; }
  /* une pièce entière dépasse en bas */
  .piece img { top: 9px; bottom: auto; right: -4px; margin: 0; height: 128%; }
  @media (max-width: 1250px) { .piece img { right: -17px; } }
</style>
