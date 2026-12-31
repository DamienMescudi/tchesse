<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { DrawShape } from '@lichess-org/chessground/draw';
  import type { BrushColor, Key } from '@lichess-org/chessground/types';
  import { chessgroundDests } from 'chessops/compat';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import { posOf, moveOf, squareRank, type Color, type Role } from '../lib/chess';
  import { tracer, type Fleche } from '../lib/fleches';
  import { t } from '../lib/langue.svelte';
  import { son } from '../lib/son';
  import Piece from './Piece.svelte';

  let {
    fen, orientation = 'white', jouable = null, dernier = null, fleches = [], formes = [], cases = {}, rev = 0, teinte, vitesse = 260, avance = false, oncoup, pinceau, traces, ontraces,
  }: {
    fen: string; orientation?: Color; jouable?: Color | 'both' | null; dernier?: [string, string] | null; fleches?: Fleche[]; formes?: DrawShape[];
    cases?: Record<string, string>; rev?: number; teinte?: string; vitesse?: number; /** préparer son coup pendant que l'autre réfléchit */ avance?: boolean; oncoup?: (uci: string) => void;
    /** la couleur du clic droit ; sans elle, tout est ambre et s'efface au coup suivant */ pinceau?: Fleche['ton']; /** les dessins de cette position, et ce qu'ils deviennent */ traces?: Fleche[]; ontraces?: (f: Fleche[]) => void;
  } = $props();

  const uid = $props.id();
  let el: HTMLElement;
  let api: Api | undefined;
  let promo = $state<{ uci: string; color: Color } | null>(null);
  const PROMOS: { role: Role; l: string; nom: () => string }[] = [
    { role: 'queen', l: 'q', nom: () => t('Queen', 'Dame', 'Dama') }, { role: 'knight', l: 'n', nom: () => t('Knight', 'Cavalier', 'Caballo') },
    { role: 'rook', l: 'r', nom: () => t('Rook', 'Tour', 'Torre') }, { role: 'bishop', l: 'b', nom: () => t('Bishop', 'Fou', 'Alfil') },
  ];

  // les flèches du joueur, au clic droit : chessground les suit, on les dessine comme les autres
  let dessins = $state.raw<Fleche[]>([]);
  const BROSSE: Record<Fleche['ton'], BrushColor> = { bien: 'green', mal: 'red', bleu: 'blue', toi: 'yellow' };
  const TON = Object.fromEntries(Object.entries(BROSSE).map(([k, v]) => [v, k])) as Record<string, Fleche['ton']>;
  /** avec le trait en cours, sauf quand il vient d'être fini : il est déjà dans la liste */
  function lire(fini = false) {
    const d = api?.state.drawable;
    if (d) dessins = [...d.shapes, ...(!fini && d.current?.mouseSq ? [d.current] : [])].map((s) => ({ de: s.orig, vers: s.dest ?? s.orig, ton: pinceau ? TON[s.brush ?? ''] ?? pinceau : 'toi' }));
  }
  function dessine() {
    lire(true);
    ontraces?.(dessins);
  }
  // au labo, chaque position garde ses dessins ; chessground, lui, les efface dès qu'on lui donne une position
  const garde = $derived(!!traces);
  function remettre() {
    if (!traces || !api) return;
    dessins = $state.snapshot(traces);
    api.setShapes(dessins.map((f) => ({ orig: f.de as Key, dest: f.vers === f.de ? undefined : (f.vers as Key), brush: BROSSE[f.ton] })));
  }
  const suivre = () => {
    const trait = api?.state.drawable.current;
    if (trait && pinceau) trait.brush = BROSSE[pinceau];
    if (dessins.length || api?.state.drawable.current) requestAnimationFrame(() => lire());
  };
  let vue = '';

  function apres(from: string, to: string) {
    const pos = posOf(fen);
    const m = moveOf(from + to);
    if (pos.board.getRole(m.from) === 'pawn' && [0, 7].includes(squareRank(m.to))) promo = { uci: from + to, color: pos.turn };
    else oncoup?.(from + to);
  }
  function choisir(l: string | null) {
    const p = promo;
    promo = null;
    if (p && l) oncoup?.(p.uci + l);
    else api?.set({ fen });
  }

  $effect(() => {
    void rev;
    const pos = posOf(fen);
    const conf = {
      fen, orientation, coordinates: true, turnColor: pos.turn, // jamais viewOnly : chessground ne branche la souris qu'à la création
      viewOnly: false, disableContextMenu: true,
      check: pos.isCheck() ? pos.turn : false,
      lastMove: (dernier ?? undefined) as Key[] | undefined,
      animation: { enabled: true, duration: vitesse },
      highlight: { lastMove: true, check: true, custom: new Map(Object.entries(cases)) as Map<Key, string> },
      movable: { free: false, color: jouable ?? undefined, dests: jouable ? (chessgroundDests(pos) as Map<Key, Key[]>) : new Map(), showDests: true, events: { after: apres } },
      premovable: { enabled: avance, showDests: true, events: { set: son.prepare } },
      draggable: { showGhost: true, distance: 4 },
      drawable: { enabled: true, onChange: dessine, eraseOnMovablePieceClick: !garde },
    };
    untrack(() => {
      if (api && fen !== vue && !garde) {
        api.setShapes([]);
        dessins = [];
      }
      vue = fen;
      if (api) {
        if (!dernier) api.state.lastMove = undefined;
        api.set(conf);
        if (avance && jouable === pos.turn) api.playPremove();
      } else api = Chessground(el, conf);
      remettre();
    });
  });
  $effect(() => {
    const f = $state.snapshot(formes) as DrawShape[];
    void fen;
    untrack(() => api?.setAutoShapes(f));
  });
  $effect(() => {
    void traces;
    untrack(remettre);
  });
  onDestroy(() => api?.destroy());
</script>

<svelte:window onpointerup={suivre} />
<div class="cadre" onpointermove={suivre} data-jouable={jouable ?? ''} class:fige={!jouable} style={teinte ? `--dernier:${teinte}` : ''}>
  <div class="cg" bind:this={el}></div>
  <svg class="fleches" viewBox="0 0 8 8" aria-hidden="true">
    {#each [...fleches, ...dessins] as f, i (`${i}${f.de}${f.vers}${f.ton}`)}
      {@const t = tracer(f, orientation === 'black')}
      <g class={f.ton} class:dessin={i >= fleches.length}>
        <linearGradient id="{uid}-{i}" gradientUnits="userSpaceOnUse" x1={t.debut[0]} y1={t.debut[1]} x2={t.fin[0]} y2={t.fin[1]}><stop offset="0" stop-opacity="0.5" /><stop offset="0.6" /></linearGradient>
        <path class="corps" d={t.corps} stroke={t.pointe ? `url(#${uid}-${i})` : 'currentColor'} />
        <path class="pointe" d={t.pointe} />
      </g>
    {/each}
  </svg>
  {#if promo}
    <div class="promo" role="dialog" aria-label={t('Choose the promotion', 'Choisir la promotion', 'Elegir la promoción')}>
      {#each PROMOS as p}
        <button onclick={() => choisir(p.l)} aria-label={p.nom()}><Piece role={p.role} noir={promo.color === 'black'} /></button>
      {/each}
      <button class="non" onclick={() => choisir(null)}>{t('Cancel', 'Annuler', 'Cancelar')}</button>
    </div>
  {/if}
</div>

<style>
  /* le plateau a une tranche et repose sur la table */
  .cadre { position: relative; width: 100%; aspect-ratio: 1; border-radius: 3px; box-shadow: 0 4px 0 color-mix(in srgb, var(--fonce) 42%, #0a0b0c), 0 0 0 1px rgb(0 0 0 / 0.5), 0 22px 34px -12px #000; }
  .cg { position: absolute; inset: 0; }
  .fleches { position: absolute; inset: 0; z-index: 3; width: 100%; height: 100%; pointer-events: none; }
  /* une lame qui se fond au départ et se remplit vers la pointe ; l'ombre douce la détache des cases claires */
  .fleches { filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.55)); }
  .fleches g { animation: voile 0.16s ease-out; }
  .fleches stop { stop-color: currentColor; }
  .corps { fill: none; stroke-width: 0.1; stroke-linecap: round; stroke-linejoin: round; }
  .pointe { fill: currentColor; stroke: currentColor; stroke-width: 0.03; stroke-linejoin: round; }
  .bien { color: #46b878; }
  .mal { color: #e0604e; }
  .bleu { color: #4f9be0; }
  .fleches .toi { color: #dda63a; }
  .fleches .dessin { animation: none; }
  .fige :global(cg-board) { cursor: default !important; }
  .promo { position: absolute; inset: 0; z-index: 30; display: grid; grid-template-columns: repeat(4, 18%); gap: 2%; place-content: center; background: rgb(8 22 26 / 0.55); border-radius: 3px; animation: voile 0.15s; }
  @keyframes voile { from { opacity: 0; } }
  .promo button { aspect-ratio: 1; background: var(--clair); border-radius: 3px; padding: 7%; box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.16), 0 8px 17px -8px rgb(0 0 0 / 0.5); }
  .promo button:hover { background: #f5ce3c; }
  .promo .non { grid-column: 1 / -1; aspect-ratio: auto; justify-self: center; padding: 8px 17px 11px; margin-top: 10px; font-weight: 700; background: var(--panneau); color: var(--texte); }
</style>
