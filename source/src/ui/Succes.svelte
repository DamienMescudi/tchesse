<script lang="ts">
  // Les rangs : ta pièce en grand, ton rang écrit dans son métal, et les huit rangs debout sur une étagère.
  // Les objectifs ont leur propre page : douze scènes, chacune dans le métal du rang qu'elle a atteint.
  import { t } from '../lib/langue.svelte';
  import { aller, type Vue } from '../lib/nav.svelte';
  import { classer, dire, etatDe, FAMILLES, nb, plancher, RANGS, rangDe, TOTAL, totalPour } from '../lib/paliers.svelte';
  import { ART } from '../lib/oeuvre';
  import Icone from './Icone.svelte';
  import Oeuvre from './Oeuvre.svelte';

  const etats = $derived(FAMILLES.map(etatDe));
  const siens = $derived(etats.map((e) => rangDe(e.rang, e.f.paliers.length)));
  const c = $derived(classer(etats.map((e) => e.rang)));
  const haut = RANGS.length - 1;
  let galerie = $state(false);
  let survol = $state<number | null>(null);
  let pose = $state<number | null>(null);
  const vu = $derived(survol ?? pose ?? c.rang);
  // ce qui te retient d'abord, sinon le palier le plus proche
  const suivant = $derived(Math.min(haut, c.rang + 1));
  const aRemonter = $derived(siens.map((r) => c.rang < haut && r < plancher(suivant)));
  const freins = $derived(etats.filter((_, i) => aRemonter[i]).sort((a, b) => b.part - a.part));
  const utile = $derived(freins[0] ?? etats.filter((e) => e.but !== null).sort((a, b) => b.part - a.part)[0]);
  const reste = $derived(Math.max(0, totalPour(suivant) - c.total));
  const phrases = $derived.by((): [string, string] => {
    const cible = RANGS[suivant].nom;
    if (vu === c.rang) {
      if (vu === haut) return [t('The highest rank.', 'Le plus haut rang.', 'El rango más alto.'), t(`${c.total} of ${TOTAL} tiers`, `${c.total} paliers sur ${TOTAL}`, `${c.total} niveles de ${TOTAL}`)];
      const noms = freins.slice(0, 3).map((e) => e.f.nom), autres = freins.length - noms.length;
      return [
        reste ? t(`${reste} more tier${reste > 1 ? 's' : ''} to reach ${cible}`, `Encore ${reste} palier${reste > 1 ? 's' : ''} avant ${cible}`, `${reste > 1 ? `Te faltan ${reste} niveles` : 'Te falta 1 nivel'} para ${cible}`) : t(`Enough tiers for ${cible}`, `Assez de paliers pour ${cible}`, `Niveles suficientes para ${cible}`),
        freins.length ? t(`Raise these first: ${noms.join(', ')}${autres ? ` and ${autres} other${autres > 1 ? 's' : ''}` : ''}`, `À remonter d’abord : ${noms.join(', ')}${autres ? ` et ${autres} autre${autres > 1 ? 's' : ''}` : ''}`, `Mejora primero: ${noms.join(', ')}${autres ? ` y ${autres} más` : ''}`)
          : utile ? t(`Closest one: ${dire(utile.f, utile.but!)}`, `Le plus proche : ${dire(utile.f, utile.but!)}`, `El más cercano: ${dire(utile.f, utile.but!)}`) : '',
      ];
    }
    if (vu < c.rang) return [t('Rank passed', 'Rang passé', 'Rango superado'), vu ? t(`It took ${totalPour(vu)} of ${TOTAL} tiers`, `Il fallait ${totalPour(vu)} paliers sur ${TOTAL}`, `Hacían falta ${totalPour(vu)} niveles de ${TOTAL}`) : t('The starting point', 'Le point de départ', 'El punto de partida')];
    return [t(`It takes ${totalPour(vu)} tiers, you have ${c.total}`, `Il faut ${totalPour(vu)} paliers, tu en as ${c.total}`, `Hacen falta ${totalPour(vu)} niveles, tienes ${c.total}`), plancher(vu) ? t(`and no goal below ${RANGS[plancher(vu)].nom}`, `et aucun objectif sous ${RANGS[plancher(vu)].nom}`, `y ningún objetivo por debajo de ${RANGS[plancher(vu)].nom}`) : t(`out of ${TOTAL} in total`, `sur ${TOTAL} en tout`, `de ${TOTAL} en total`)];
  });
  const OU: Record<string, Vue> = {
    resolus: { nom: 'libre' }, suite: { nom: 'libre' }, cote: { nom: 'libre' }, jours: { nom: 'puzzles' }, mesure: { nom: 'mesure' }, rafale: { nom: 'rafale' }, fantomes: { nom: 'revanche' }, analyses: { nom: 'analyse' },
    fourchettes: { nom: 'libre', themes: ['fork'] }, clouages: { nom: 'libre', themes: ['pin', 'skewer'] }, finales: { nom: 'libre', themes: ['endgame'] }, mats: { nom: 'libre', themes: ['mate'] },
  };
  const SCENE: Record<string, string> = { resolus: 'puzzles', suite: 'sansfaute', jours: 'jours', cote: 'niveau', mesure: 'mesure', rafale: 'rafale', fantomes: 'revanches', fourchettes: 'fourchettes', clouages: 'clouages', finales: 'finales', mats: 'mats', analyses: 'analyses' };
  // le métal de chaque rang, pour écrire son nom ; et sa taille sur l'étagère
  const METAL = [
    '#d3d7db,#858d94,#b4bac0,#737b82', '#ffdcbc,#cf7e45,#f3b78c,#a85f30', '#ffffff,#a9b2bb,#f4f7f9,#8f98a1', '#fff2cb,#e3a730,#ffe08c,#bd8220',
    '#f1fffe,#80c9c8,#dcf6f5,#66a5a5', '#f2f8ff,#6ba8f6,#d3e7ff,#5080dd', '#f7ebff,#ab6df0,#93a0ff,#8450d8', '#ffe2a6,#ff9b64,#dc6cba,#8b7bff,#84d3ff',
  ];
  const HAUT = [0.6, 0.84, 0.84, 0.7, 0.93, 1, 0.97, 1];
  // la pièce se reconstruit : brisée tant que le rang est loin, entière quand il est passé
  const BORDS: [number, number][] = [[0.18, 0.82], [0.27, 0.74], [0.27, 0.73], [0.17, 0.83], [0.27, 0.73], [0.29, 0.71], [0.11, 0.86], [0.06, 0.94]];
  const coupe = $derived.by(() => {
    const [g, d] = BORDS[vu], p = vu < c.rang || (vu === haut && c.rang === haut) ? 1.1 : vu > c.rang ? (vu === haut ? 0.66 : 0.42) : 0.36 + 0.46 * c.part;
    return g + (d - g) * p;
  });
  // le mot vient se ranger contre la pièce : on connaît son axe et sa demi-largeur, rapportée à sa hauteur
  const axe = $derived([0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 0.67, 0.7][vu]);
  // toutes au même sol, à leur vraie taille : un pion reste plus petit qu'un roi
  const TAILLE = [0.66, 0.9, 0.99, 0.74, 0.99, 0.99, 0.99, 0.99];
  const demi = $derived((0.5 - BORDS[vu][0]) * TAILLE[vu] * (vu === haut ? 1 : vu === 6 ? 0.89 : 0.8));
  const place = $derived(((c.rang + 0.5 + (c.rang === haut ? 0 : c.part)) / RANGS.length) * 100);
  let minuteur: ReturnType<typeof setTimeout>;
  const viser = (r: number | null) => (clearTimeout(minuteur), (minuteur = setTimeout(() => (survol = r), 60)));
  let mot = $state<HTMLElement>();
  // la lumière glisse sur le métal du mot
  const eclaire = (e: PointerEvent) => mot?.style.setProperty('--hx', String(e.clientX / innerWidth));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (galerie = false)} />
{#if galerie}
  <div class="galerie">
    <div class="haut"><button class="rond retour" onclick={() => (galerie = false)} aria-label={t('Back to your rank', 'Retour au rang', 'Volver al rango')}><Icone nom="gauche" taille={20} /></button><h1>{t('Goals', 'Objectifs', 'Objetivos')}</h1><p><b>{c.total}</b> {t(`of ${TOTAL} tiers`, `paliers sur ${TOTAL}`, `de ${TOTAL} niveles`)}</p></div>
    <div class="murs">
      {#each etats as e, i (e.f.id)}
        {@const n = e.f.paliers.length}
        <button class:vierge={!e.rang} style="--k:{RANGS[siens[i]].couleur};--metal:{siens[i] === haut ? `linear-gradient(#7fb4ff,#a77bff 40%,#ff9a62 80%)` : 'var(--k)'};--i:{i}" onclick={() => aller(OU[e.f.id])}>
          <img src={ART['t-' + SCENE[e.f.id]]} alt="" draggable="false" />
          <span class="nom"><strong>{e.f.nom}</strong><em>{RANGS[siens[i]].nom}</em>{#if aRemonter[i]}<small>{t('Needs work', 'À remonter', 'Por mejorar')}</small>{/if}</span>
          <span class="val"><span>{nb(e.v)}{e.but === null ? '' : ` / ${nb(e.but)}`} {e.v > 1 || (e.but ?? 0) > 1 ? e.f.des : e.f.un}</span><span class="plus">{e.but === null ? t('All tiers reached', 'Tout est atteint', 'Todo conseguido') : t(`${nb(e.but - e.v)} more for tier ${e.rang + 1} of ${n}`, `Encore ${nb(e.but - e.v)} pour le palier ${e.rang + 1} sur ${n}`, `${e.but - e.v === 1 ? 'Falta' : 'Faltan'} ${nb(e.but - e.v)} para el nivel ${e.rang + 1} de ${n}`)}</span></span>
          <i style="--p:{e.part * 100}%"></i>
        </button>
      {/each}
    </div>
  </div>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="rangs" onpointermove={eclaire}>
    <div class="haute" style="--axe:{axe};--demi:{demi}">
    <div class="fond"><Oeuvre piece={`r-${RANGS[vu].id}`} effet="eclats" {coupe} teinte={vu === haut ? 0.9 : vu === 6 ? 0.55 : 0.16} x={axe} echelle={TAILLE[vu]} sol /></div>
    <div class="vise">
      <h1 bind:this={mot} style="--m:{METAL[vu]}" class:long={RANGS[vu].nom.length > 9} aria-live="polite"><span>{RANGS[vu].nom}{#if vu === c.rang && c.division}<em>&nbsp;{c.division}</em>{/if}</span></h1>
      <p><b>{phrases[0]}</b><span>{phrases[1]}</span></p>
      <div class="actes">{#if utile}<button class="bouton fort" onclick={() => aller(OU[utile.f.id])}>{t('Play', 'Jouer', 'Jugar')}</button>{/if}<button class="bouton" onclick={() => (galerie = true)}>{t('See the goals', 'Voir les objectifs', 'Ver los objetivos')}</button></div>
    </div>
    </div>
    <nav aria-label={t('The eight ranks', 'Les huit rangs', 'Los ocho rangos')} onmouseleave={() => viser(null)} style="--spectre-r:linear-gradient(90deg,{RANGS.map((r) => r.couleur).join(',')});--ou:{place}%">
      <i class="fil"></i><i class="fil lu"></i><i class="ici" style="--k:{RANGS[c.rang].couleur}"></i>
      {#each RANGS as r, i}
        <button class:on={i === vu} class:loin={i > c.rang} aria-pressed={pose === i} aria-current={i === c.rang ? 'step' : undefined} style="--k:{r.couleur};--h:{HAUT[i]}" onmouseenter={() => viser(i)} onfocus={() => viser(i)} onblur={() => viser(null)} onclick={() => (pose = i === c.rang || pose === i ? null : i)}><img src={ART[`m-r-${r.id}`]} alt="" draggable="false" /><span>{r.nom}</span></button>
      {/each}
    </nav>
  </div>
{/if}

<style>
  .rangs { --sol-h: clamp(140px, 20vh, 214px); container-type: size; position: relative; height: 100%; overflow: hidden; }
  /* la ligne des rangs attend en petit ; dès qu'on la survole elle grandit, et la statue avec son texte lui laisse la place */
  .haute { position: absolute; inset: 0; pointer-events: none; transform-origin: calc(var(--axe) * 100%) 26%; transition: scale 0.5s var(--doux); }
  .rangs:has(nav:hover, nav :focus-visible) .haute { scale: 0.89; }
  .fond { position: absolute; inset: 12px 0 calc(var(--sol-h) - 14px); }
  .vise { --h: calc(100cqh - var(--sol-h)); position: absolute; left: 26px; right: calc(100cqw * (1 - var(--axe)) + var(--h) * var(--demi) + clamp(10px, 1.5vw, 30px)); bottom: calc(var(--sol-h) + var(--h) * 0.25); display: grid; grid-template-columns: minmax(0, 1fr); justify-items: safe end; text-align: right; pointer-events: none; }
  h1 { --hx: 0.3; font-size: clamp(50px, 6.9vw, 122px); line-height: 1; letter-spacing: -0.04em; font-stretch: 125%; font-weight: 880; margin-right: -0.1em; white-space: nowrap; }
  h1.long { font-size: clamp(42px, 4.7vw, 86px); }
  h1 span { display: block; padding: 0 0.12em 0.16em 0.02em; margin-bottom: -0.02em; background: linear-gradient(104deg, var(--m), var(--m)) calc(var(--hx) * 100%) 0 / 230% 100%; background-clip: text; color: transparent; filter: drop-shadow(0 0 18px rgb(4 5 6 / 0.9)); }
  h1 em { font-style: normal; font-weight: 260; font-stretch: 112%; letter-spacing: -0.02em; }
  .vise p { font-size: var(--t3); line-height: 1.45; text-shadow: 0 0 10px var(--sol), 0 0 4px var(--sol); }
  .vise p > * { display: block; }
  .vise p b { font-weight: 650; }
  .vise p span { font-size: var(--t4); color: var(--sur-sol2); min-height: 1.45em; }
  .actes { display: flex; gap: 10px; margin-top: 20px; pointer-events: auto; }
  .actes .bouton { min-height: 44px; min-width: 150px; padding-inline: 22px; font-size: var(--t3); font-weight: 720; }

  /* l'étagère : les huit pièces serrées au centre, sur un sol noir poli qui se perd dans l'ombre, et un filet de lumière qui va jusqu'à toi */
  nav { --t: clamp(60px, 9.8vh, 106px); --bas: clamp(66px, 9.8vh, 106px); --col: clamp(88px, 7.1vw, 136px); --fuite: linear-gradient(90deg, transparent, #000 20%, #000 80%, transparent); position: absolute; left: 50%; translate: -50% 0; bottom: 0; height: var(--sol-h); display: grid; grid-template-columns: repeat(8, var(--col)); }
  nav::before { content: ''; position: absolute; inset: auto calc(var(--col) * -1.1) 0; height: var(--bas); background: linear-gradient(rgb(2 3 3 / 0.75), transparent 82%); mask: var(--fuite); }
  .fil { position: absolute; left: calc(var(--col) * -1.1); right: calc(var(--col) * -1.1); bottom: var(--bas); height: 1px; background: #3a4046; mask: var(--fuite); }
  .fil.lu { left: 0; right: 0; background: var(--spectre-r); clip-path: inset(-1px calc(100% - var(--ou)) -1px 0); mask: linear-gradient(90deg, transparent, #000 7%); }
  .ici { position: absolute; left: var(--ou); bottom: calc(var(--bas) - 3px); width: 7px; height: 7px; margin-left: -3px; border-radius: 50%; background: #fff; box-shadow: 0 0 10px 3px var(--k), 0 0 34px 10px color-mix(in srgb, var(--k) 55%, transparent); z-index: 1; }
  nav button { position: relative; display: flex; align-items: flex-end; justify-content: center; padding-bottom: calc(var(--bas) + 1px); }
  nav img { height: calc(var(--t) * var(--h)); display: block; -webkit-box-reflect: below 1px linear-gradient(transparent 62%, rgb(0 0 0 / 0.34)); transform: scale(0.76); transition: filter 0.25s, transform 0.45s var(--doux); transform-origin: 50% 100%; }
  /* chaque pièce grandit sur place : rien ne se déplace sous la souris */
  nav:hover img, nav:has(:focus-visible) img { transform: none; }
  nav:hover span, nav:has(:focus-visible) span { scale: 1; }
  nav .loin img { filter: brightness(0.3) saturate(0.55); }
  nav button:hover img, nav .on img { filter: none; }
  nav .on img { transform: scale(0.82); }
  nav:hover .on img, nav:has(:focus-visible) .on img { transform: scale(1.12); }
  nav span { position: absolute; left: 50%; translate: -50% 0; bottom: calc(var(--bas) - clamp(35px, 4.9vh, 48px)); font-size: var(--t4); scale: 0.9; font-weight: 650; color: #7d858c; white-space: nowrap; transition: color 0.2s, scale 0.45s var(--doux); text-shadow: 0 0 6px #050607, 0 0 3px #050607; }
  nav button:not(.loin) span { color: var(--sur-sol2); }
  nav button[aria-current] span { color: #fff; }
  nav button.on span { color: var(--k); }

  .galerie { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr); animation: vient 0.3s var(--doux); }
  .haut { display: flex; align-items: center; gap: 8px; padding: var(--titre-h) 40px 8px 26px; }
  .haut .retour { position: relative; }
  .haut h1 { font-size: 34px; line-height: 1.1; margin: 0; letter-spacing: -0.03em; }
  .haut p { margin-left: auto; padding-top: 14px; color: var(--sur-sol2); }
  .haut b { color: #fff; font-weight: 750; }
  .murs { display: grid; grid-template: repeat(3, minmax(0, 1fr)) / repeat(4, minmax(0, 1fr)); gap: 1px; padding-top: 1px; background: #1d2023; }
  .murs button { position: relative; overflow: hidden; isolation: isolate; background: #000; display: grid; align-content: end; padding: 0 20px clamp(12px, 1.8vh, 20px); }
  .murs button::before { content: ''; position: absolute; inset: 0; z-index: -1; background: var(--metal); mix-blend-mode: color; }
  .murs button::after { content: ''; position: absolute; inset: 45% 0 0; z-index: -1; background: linear-gradient(transparent, rgb(3 4 5 / 0.88) 70%); }
  .murs img { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; object-position: 50% 32%; filter: brightness(0.82); transition: filter 0.25s, scale 0.5s var(--doux); animation: vient 0.5s var(--doux) backwards; animation-delay: calc(var(--i) * 22ms); }
  .murs .vierge img { filter: brightness(0.42); }
  .murs button:hover img, .murs button:focus-visible img { filter: brightness(1.12); scale: 1.035; }
  .nom { display: flex; align-items: baseline; gap: 10px; white-space: nowrap; }
  .nom strong { font-size: var(--t2); font-weight: 780; font-stretch: 116%; letter-spacing: -0.01em; }
  .nom em { font-style: normal; font-weight: 700; color: var(--k); }
  .nom small { margin-left: auto; font-size: var(--t5); font-weight: 650; }
  .val { display: grid; font-weight: 600; color: #c0c6cc; white-space: nowrap; }
  .val > span { grid-area: 1 / 1; overflow: hidden; text-overflow: ellipsis; transition: opacity 0.15s; }
  .val .plus { opacity: 0; color: #fff; }
  .murs button:hover .val > :first-child, .murs button:focus-visible .val > :first-child { opacity: 0; }
  .murs button:hover .plus, .murs button:focus-visible .plus { opacity: 1; }
  .murs i { position: absolute; left: 0; bottom: 0; height: 3px; width: var(--p); background: var(--k); }
  @keyframes vient { from { opacity: 0; } }
  @media (max-width: 1250px) { .murs button { padding-inline: 13px; } .nom { gap: 7px; } .nom strong { font-size: var(--t3); } .nom em, .val { font-size: var(--t5); } }
</style>
