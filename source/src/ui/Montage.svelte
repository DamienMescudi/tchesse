<script lang="ts">
  // L'échiquier où l'on pose les pièces : on les prend au-dessus et au-dessous du plateau, on les glisse, ou on en choisit une et on clique les cases.
  import { onDestroy, untrack } from 'svelte';
  import { Chessground } from '@lichess-org/chessground';
  import type { Api } from '@lichess-org/chessground/api';
  import type { Key } from '@lichess-org/chessground/types';
  import '@lichess-org/chessground/assets/chessground.base.css';
  import { opposite, type Color, type Role } from '../lib/chess';
  import { t } from '../lib/langue.svelte';
  import Icone from './Icone.svelte';
  import Piece from './Piece.svelte';

  let { plateau, orientation = 'white', onpose }: { plateau: string; orientation?: Color; onpose: (plateau: string) => void } = $props();
  const ROLES = $derived<[Role, string, string][]>([
    ['king', t('white king', 'roi blanc', 'rey blanco'), t('black king', 'roi noir', 'rey negro')], ['queen', t('white queen', 'dame blanche', 'dama blanca'), t('black queen', 'dame noire', 'dama negra')],
    ['rook', t('white rook', 'tour blanche', 'torre blanca'), t('black rook', 'tour noire', 'torre negra')], ['bishop', t('white bishop', 'fou blanc', 'alfil blanco'), t('black bishop', 'fou noir', 'alfil negro')],
    ['knight', t('white knight', 'cavalier blanc', 'caballo blanco'), t('black knight', 'cavalier noir', 'caballo negro')], ['pawn', t('white pawn', 'pion blanc', 'peón blanco'), t('black pawn', 'pion noir', 'peón negro')],
  ]);
  /** ce que fait un clic sur une case : poser cette pièce, gommer, ou prendre la pièce qui s'y trouve */
  let outil = $state.raw<{ role: Role; color: Color } | 'gomme' | 'main'>('main');
  const tient = (role: Role, color: Color) => typeof outil === 'object' && outil.role === role && outil.color === color;

  let el: HTMLElement;
  let api: Api | undefined;
  const dire = () => onpose(api!.getFen());
  $effect(() => {
    const fen = plateau;
    const conf = { orientation, coordinates: true, autoCastle: false, disableContextMenu: true, movable: { free: true, color: 'both' as const, showDests: false }, premovable: { enabled: false }, draggable: { showGhost: true, distance: 3, deleteOnDropOff: true },
      drawable: { enabled: false }, highlight: { lastMove: false, check: false }, animation: { enabled: true, duration: 180 }, events: { change: dire, dropNewPiece: () => (outil = 'main') } };
    untrack(() => {
      if (!api) api = Chessground(el, { fen, ...conf });
      else api.set(fen === api.getFen() ? conf : { fen, ...conf });
    });
  });
  onDestroy(() => api?.destroy());

  function prendre(e: MouseEvent, role: Role, color: Color) {
    if (e.button) return;
    outil = tient(role, color) ? 'main' : { role, color };
    if (outil !== 'main') api!.dragNewPiece({ role, color }, e, true);
  }
  // ---------- poser et gommer, case après case ----------
  let geste: { efface: boolean; vues: Set<Key>; x: number; y: number } | null = null;
  function toucher(e: MouseEvent) {
    const g = geste!, neuves = new Map<Key, { role: Role; color: Color } | undefined>();
    // la souris va plus vite que ses messages : on repasse par toutes les cases du trajet
    const pas = Math.ceil(Math.hypot(e.clientX - g.x, e.clientY - g.y) / 12) || 1;
    for (let i = 1; i <= pas; i++) {
      const k = api!.getKeyAtDomPos([g.x + ((e.clientX - g.x) * i) / pas, g.y + ((e.clientY - g.y) * i) / pas]);
      if (!k || g.vues.has(k)) continue;
      g.vues.add(k);
      neuves.set(k, g.efface || typeof outil !== 'object' ? undefined : { ...outil });
    }
    [g.x, g.y] = [e.clientX, e.clientY];
    if (!neuves.size) return;
    api!.setPieces(neuves);
    dire();
  }
  function debut(e: MouseEvent) {
    if (e.button === 2 || (e.button === 0 && outil !== 'main')) {
      e.stopPropagation();
      e.preventDefault();
      const k = api!.getKeyAtDomPos([e.clientX, e.clientY]) as Key, p = api!.state.pieces.get(k);
      // recliquer la même pièce l'enlève
      geste = { efface: e.button === 2 || outil === 'gomme' || (typeof outil === 'object' && p?.role === outil.role && p.color === outil.color), vues: new Set(), x: e.clientX, y: e.clientY };
      toucher(e);
    }
  }
</script>

<svelte:window onmousemove={(e) => geste && (e.buttons ? toucher(e) : (geste = null))} onmouseup={() => (geste = null)} onkeydown={(e) => e.key === 'Escape' && ((outil = 'main'), (document.activeElement as HTMLElement | null)?.blur())} />

{#snippet reserve(color: Color)}
  <div class="bande" class:n={color === 'black'} role="toolbar" aria-label={color === 'white' ? t('White pieces', 'Pièces blanches', 'Piezas blancas') : t('Black pieces', 'Pièces noires', 'Piezas negras')}>
    {#each ROLES as [role, blanc, noir]}{@const nom = color === 'white' ? blanc : noir}<button class:on={tient(role, color)} aria-pressed={tient(role, color)} aria-label={nom} title={nom} onmousedown={(e) => prendre(e, role, color)} onclick={(e) => e.detail === 0 && (outil = tient(role, color) ? 'main' : { role, color })}><Piece {role} noir={color === 'black'} /></button>{/each}
    {#if color === orientation}
      <span class="outils">
        <button class="ico" class:on={outil === 'main'} aria-pressed={outil === 'main'} onclick={() => (outil = 'main')} title={t('Move pieces', 'Déplacer les pièces', 'Mover las piezas')} aria-label={t('Move pieces', 'Déplacer les pièces', 'Mover las piezas')}><Icone nom="curseur" taille={19} /></button>
        <button class="ico" class:on={outil === 'gomme'} aria-pressed={outil === 'gomme'} onclick={() => (outil = outil === 'gomme' ? 'main' : 'gomme')} title={t('Eraser (or right-click a square)', 'Gomme (ou clic droit sur une case)', 'Borrar (o clic derecho en una casilla)')} aria-label={t('Eraser', 'Gomme', 'Borrar')}><Icone nom="gomme" taille={19} /></button>
      </span>
    {/if}
  </div>
{/snippet}

{@render reserve(opposite(orientation))}
<div class="pl"><div class="cadre" class:pose={outil !== 'main'} role="presentation" onmousedowncapture={debut}><div class="cg" bind:this={el}></div></div></div>
{@render reserve(orientation)}

<style>
  .cadre { position: relative; width: 100%; aspect-ratio: 1; border-radius: 3px; box-shadow: 0 4px 0 color-mix(in srgb, var(--fonce) 42%, #0a0b0c), 0 0 0 1px rgb(0 0 0 / 0.5), 0 22px 34px -12px #000; }
  .cg { position: absolute; inset: 0; }
  .pose :global(cg-board) { cursor: crosshair !important; }
  /* comme sur l'échiquier : les noires se lisent sur une case claire, les blanches sur une foncée */
  .bande { gap: 6px; --case: var(--fonce); }
  .bande.n { --case: var(--clair); }
  .bande button { width: 42px; height: 42px; padding: 3px; border-radius: 3px; display: grid; place-items: center; background: var(--case); transition: filter 0.12s; }
  .bande button:hover { filter: brightness(1.18); }
  .bande .on { box-shadow: 0 0 0 2px var(--sol), 0 0 0 4px var(--prim); }
  .outils { margin-left: auto; display: flex; gap: 6px; }
  .bande .ico { background: none; color: var(--sur-sol2); }
  .bande .ico:hover { background: var(--creux2); }
  .bande .ico.on { background: var(--choisi); color: #fff; box-shadow: inset 0 0 0 2px var(--prim); }
</style>
