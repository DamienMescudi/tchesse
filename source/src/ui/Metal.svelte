<script lang="ts">
  // Un bot : sa masse de métal, qui coule d'un métal à l'autre et réagit à la partie.
  import { untrack } from 'svelte';
  import { couler, type Humeur } from '../lib/bots/metal';
  let { nom, humeur = 'calme' }: { nom: string; humeur?: Humeur } = $props();
  let boite: HTMLElement;
  let vie = $state.raw<ReturnType<typeof couler>>();
  $effect(() => {
    const v = untrack(() => couler(boite, nom, humeur));
    vie = v;
    return () => v.fin();
  });
  $effect(() => void vie?.metal(nom));
  $effect(() => void vie?.humeur(humeur));
</script>
<div bind:this={boite} aria-hidden="true"></div>
<style>
  div { width: 100%; height: 100%; pointer-events: none; }
  div :global(canvas) { display: block; width: 100%; height: 100%; animation: leve 0.5s ease-out; }
  @keyframes leve { from { opacity: 0; } }
</style>
