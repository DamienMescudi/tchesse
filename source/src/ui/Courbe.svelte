<script lang="ts">
  // La courbe, et dessous une réglette : chaque moment clé y a son trait, relié à un petit point posé sur la courbe.
  import { pourcent, t } from '../lib/langue.svelte';
  import { VERDICTS, type PlyReport } from '../lib/report';
  import San from './San.svelte';
  import Signe from './Signe.svelte';
  let { plies, numero, depart, actuel, moi, onva }: { plies: PlyReport[]; /** « 12. » ou « 12… » */ numero: (ply: number) => string; depart: number; actuel: number; moi: 'white' | 'black'; onva: (ply: number) => void } = $props();
  let boite: HTMLElement;
  let survol = $state<number | null>(null);
  const n = $derived(plies.length);
  const x = (i: number) => ((i + 1) / n) * 100; // i = -1 au départ
  // comme partout : les Blancs en clair, en bas 
  const y = (w: number) => 95 - w * 0.9;
  const pts = $derived([[0, y(depart)], ...plies.map((p) => [x(p.ply), y(p.win)])]);
  // arrondi monotone (Fritsch-Carlson) : adoucit sans jamais dépasser une vraie valeur
  const trait = $derived.by(() => {
    const m = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
    const pente = pts.map((_, i) => (i === 0 ? (m[0] ?? 0) : i === pts.length - 1 ? m[i - 1] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i])));
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const h = (pts[i][0] - pts[i - 1][0]) / 3;
      d += `C${pts[i - 1][0] + h},${pts[i - 1][1] + pente[i - 1] * h} ${pts[i][0] - h},${pts[i][1] - pente[i] * h} ${pts[i][0]},${pts[i][1]}`;
    }
    return d;
  });
  const notables = $derived(plies.filter((p) => ['brillant', 'tresbon', 'erreur', 'gaffe', 'rate'].includes(p.verdict)));
  /** Le coup visé : le moment clé le plus proche s'il est à portée, sinon le coup exact sous la souris. */
  const lire = (e: MouseEvent) => {
    const r = boite.getBoundingClientRect(), px = e.clientX - r.left, ou = (p: PlyReport) => Math.abs((x(p.ply) / 100) * r.width - px);
    const cible = notables.reduce<PlyReport | null>((m, p) => (!m || ou(p) < ou(m) ? p : m), null);
    if (cible && ou(cible) <= 9) return cible.ply;
    return Math.max(-1, Math.min(n - 1, Math.round((px / r.width) * n) - 1));
  };
  const montre = $derived(survol ?? actuel);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_click_events_have_key_events -->
<div class="courbe" bind:this={boite} role="img" aria-label={t('Winning chances throughout the game', 'Chances de gain au fil de la partie', 'Opciones de victoria a lo largo de la partida')} onclick={(e) => onva(lire(e))} onmousemove={(e) => (survol = lire(e))} onmouseleave={() => (survol = null)}>
  <div class="f"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="argent" x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(100)"><stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#a3abb3" /></linearGradient></defs><path class="aire" d="{trait} L100,100 L0,100Z" /><path class="mi" d="M0,50H100" /></svg></div>
  <b class="ici" style="left:{x(montre)}%"></b>
  {#each notables as p}
    <i class="tige" class:vu={p.ply === montre} style="left:{x(p.ply)}%;--y:{y(p.win)};--c:{VERDICTS[p.verdict].couleur}"></i>
  {/each}
  {#if survol !== null && survol >= 0}
    {@const p = plies[survol]}
    <span class="bulle" style="left:clamp(0px, calc({x(survol)}% - 92px), calc(100% - 184px))">{#if notables.includes(p)}<Signe v={p.verdict} taille={16} />{/if}<b>{numero(survol)} <San san={p.san} /></b><span>{pourcent(Math.round(moi === 'white' ? p.win : 100 - p.win))} {t('for you', 'pour toi', 'para ti')}</span></span>
  {/if}
</div>

<style>
  .courbe { --h: 66px; --r: 9px; position: relative; height: calc(var(--h) + var(--r)); flex: none; cursor: pointer; }
  .f { position: absolute; inset: 0 0 var(--r); overflow: hidden; background: linear-gradient(#24282c, #15181a); }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .aire { fill: url(#argent); }
  .mi { stroke: #80868c; stroke-width: 1; vector-effect: non-scaling-stroke; fill: none; opacity: 0.55; }
  /* du point sur la courbe jusqu'au repère du coup, dans la réglette */
  .tige { position: absolute; top: calc(var(--h) * var(--y) / 100); bottom: 0; width: 1px; margin-left: -0.5px; background: color-mix(in srgb, var(--c) 78%, #000); pointer-events: none; }
  .tige::before { content: ''; position: absolute; left: 50%; top: 0; width: 6px; height: 6px; translate: -50% -50%; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 1.5px var(--panneau); transition: scale 0.12s; }
  .tige::after { content: ''; position: absolute; left: 50%; bottom: 0; width: 3px; height: calc(var(--r) - 3px); translate: -50% 0; background: var(--c); transition: scale 0.12s; transform-origin: 50% 100%; }
  .tige.vu { width: 2px; margin-left: -1px; z-index: 1; background: var(--c); }
  .tige.vu::before { scale: 1.5; box-shadow: 0 0 0 1.5px #fff; }
  .tige.vu::after { scale: 1.7 1.2; }
  .ici { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--prim-haut); box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35); pointer-events: none; transition: left 0.2s var(--doux); }
  .bulle { position: absolute; bottom: calc(100% + 5px); z-index: 3; width: 184px; display: flex; align-items: center; justify-content: center; gap: 6px; background: var(--relief); color: var(--texte); padding: 4px 6px; border-radius: 3px; font-size: var(--t5); pointer-events: none; white-space: nowrap; box-shadow: 0 3px 10px rgb(0 0 0 / 0.6); }
  .bulle > span { color: var(--texte2); }
</style>
