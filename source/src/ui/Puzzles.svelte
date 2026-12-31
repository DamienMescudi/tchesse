<script lang="ts">
  // Le lanceur : cinq modes en bas de l'écran, celui qu'on vise prend toute la place au-dessus.
  import { onMount } from 'svelte';
  import { aller } from '../lib/nav.svelte';
  import { fantomesDus, nouveauJour, profil } from '../lib/etat.svelte';
  import { t } from '../lib/langue.svelte';
  import { holo } from '../lib/holo';
  import { ART, type Sculpture } from '../lib/oeuvre';
  import { parties } from '../lib/parties.svelte';
  import { chargerCreations, creations } from '../lib/creations.svelte';
  import { chargerSerie, mesure } from '../lib/mesure.svelte';
  import Objectifs from './Objectifs.svelte';
  import Oeuvre from './Oeuvre.svelte';
  onMount(() => {
    nouveauJour();
    void chargerCreations();
    void chargerSerie();
  });

  type Mode = 'mesure' | 'rafale' | 'revanche' | 'libre' | 'creer';
  const dus = $derived(fantomesDus());
  const serie = $derived(mesure.serie);
  const s = (n: number) => (n > 1 ? 's' : '');
  const sur = (a: number, b: number) => t(`Puzzle ${a} of ${b}`, `Puzzle ${a} sur ${b}`, `Problema ${a} de ${b}`);
  const nouveau = $derived(t('New', 'Nouveau', 'Nuevo'));
  const MODES = $derived<{ id: Mode; nom: string; dit: string; etat: string; fait: string; piece: Sculpture; effet: 'grain' | 'eclats' | 'fil' | 'texte' }[]>([
    { id: 'mesure', nom: t('Tailored', 'Sur mesure', 'A medida'), dit: t('Stockfish goes over your last ten games and gives you puzzles on your own mistakes.', 'Stockfish relit tes dix dernières parties et te donne des puzzles sur tes propres erreurs.', 'Stockfish repasa tus diez últimas partidas y te da problemas sobre tus propios errores.'), etat: serie ? sur(Math.min(serie.i + 1, serie.etapes.length), serie.etapes.length) : profil.mesure ? t(`${profil.mesure} solved`, `${profil.mesure} réussi${s(profil.mesure)}`, `${profil.mesure} resuelto${s(profil.mesure)}`) : nouveau, fait: serie ? t('Continue', 'Continuer', 'Continuar') : t('See my mistakes', 'Voir mes erreurs', 'Ver mis errores'), piece: 'pion', effet: 'grain' },
    { id: 'rafale', nom: t('Rapid Fire', 'Rafale', 'Ráfaga'), dit: t('Three minutes, as many puzzles as you can. A streak earns you time, a mistake costs you some.', 'Trois minutes, le plus de puzzles possible. Une série rapporte du temps, une erreur en coûte.', 'Tres minutos y todos los problemas que puedas. Una racha suma tiempo, un error lo resta.'), etat: profil.rafale.record ? t(`Best: ${profil.rafale.record}`, `Record : ${profil.rafale.record}`, `Récord: ${profil.rafale.record}`) : nouveau, fait: t('Start the clock', 'Lancer le chrono', 'Iniciar el reloj'), piece: 'pendule', effet: 'eclats' },
    { id: 'revanche', nom: t('Revenge', 'Revanche', 'Revancha'), dit: t('See why you got it wrong, then find the right move. Your mistakes come back until you remember them.', 'Vois pourquoi tu t’es trompé, puis trouve le bon coup. Tes erreurs reviennent jusqu’à ce que tu les aies retenues.', 'Mira por qué te equivocaste y encuentra la buena jugada. Tus errores vuelven hasta que los recuerdes.'), etat: dus.length ? t(`${dus.length} to replay`, `${dus.length} à rejouer`, `${dus.length} por repetir`) : t('Nothing to replay', 'Rien à rejouer', 'Nada que repetir'), fait: dus.length ? t('Replay', 'Rejouer', 'Repetir') : t('Open', 'Ouvrir', 'Abrir'), piece: 'cavalier', effet: 'fil' },
    { id: 'libre', nom: t('Practice', 'Libre', 'Libre'), dit: t('Pick your rating range and your themes, and play as long as you like.', 'Choisis ton niveau et tes thèmes, joue aussi longtemps que tu veux.', 'Elige tu nivel y tus temas, y juega todo lo que quieras.'), etat: t(`Rating ${profil.libre.niveau[0]} to ${profil.libre.niveau[1]}`, `Niveau ${profil.libre.niveau[0]} à ${profil.libre.niveau[1]}`, `Nivel ${profil.libre.niveau[0]} a ${profil.libre.niveau[1]}`), fait: t('Play', 'Jouer', 'Jugar'), piece: 'dame', effet: 'texte' },
    { id: 'creer', nom: t('Create', 'Créer', 'Crear'), dit: t('Stockfish digs through real tournament games and finds you a brand-new puzzle.', 'Stockfish fouille de vraies parties de tournois et t’en tire un puzzle inédit.', 'Stockfish busca en partidas de torneo reales y saca de ellas un problema inédito.'), etat: creations.liste.length ? t(`${creations.liste.length} created`, `${creations.liste.length} créé${s(creations.liste.length)}`, `${creations.liste.length} creado${s(creations.liste.length)}`) : nouveau, fait: t('Create a puzzle', 'Créer un puzzle', 'Crear un problema'), piece: 'tour', effet: 'fil' },
  ]);
  // la courbe du niveau, sur les 30 derniers jours joués
  const niveau = $derived.by(() => {
    const e = profil.elos.slice(-30).map((x) => x.e);
    if (e.length < 2) return '';
    const bas = Math.min(...e), h = Math.max(20, Math.max(...e) - bas);
    return e.map((v, i) => `${(i / (e.length - 1)) * 100},${34 - ((v - bas) / h) * 28}`).join(' ');
  });
  let n = $state(0);
  const m = $derived(MODES[n]);
  /** les lettres des pièces, dans la langue du joueur */
  const LETTRES = $derived(t<Record<string, string>>({}, { N: 'C', B: 'F', R: 'T', Q: 'D', K: 'R' }, { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' }));
  // la dame du mode Libre est écrite avec les coups de ta dernière partie (sinon, ceux de Kasparov contre Topalov, 1999)
  const mots = $derived((parties.liste[0]?.g.moves.map((c) => c.san) ?? 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Nge2 Nbd7 Bh6 Bxh6 Qxh6 Bb7 a3 e5 O-O-O Qe7 Kb1 a6 Nc1 O-O-O Nb3 exd4 Rxd4 c5 Rd1 Nb6 g3 Kb8 Na5 Ba8 Bh3 d5 Qf4+ Ka7 Rhe1 d4 Nd5 Nbxd5 exd5 Qd6 Rxd4 cxd4 Re7+ Kb6 Qxd4+ Kxa5 b4+ Ka4 Qc3 Qxd5 Ra7 Bb7 Rxb7 Qc4 Qxf6 Kxa3 Qxa6+ Kxb4 c3+ Kxc3 Qa1+ Kd2 Qb2+ Kd1 Bf1 Rd2 Rd7 Rxd7 Bxc4 bxc4 Qxh8 Rd3 Qa8 c3 Qa4+ Ke1 f4 f5 Kc1 Rd2 Qa7'.split(' ')).map((c) => c.replace(/[NBRQK]/g, (l) => LETTRES[l] ?? l)));
  function touche(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') n = (n + 1) % MODES.length;
    else if (e.key === 'ArrowLeft') n = (n + MODES.length - 1) % MODES.length;
    else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') aller({ nom: m.id });
    else return;
    if (e.key !== 'Enter') (document.activeElement as HTMLElement | null)?.blur();
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={touche} />
<div class="lanceur">
  <div class="fond"><Oeuvre piece={m.piece} effet={m.effet} {mots} x={m.piece === 'pendule' ? 0.57 : 0.6} echelle={m.piece === 'pendule' ? 0.68 : 0.96} /></div>
  <div class="vise">
    <h1>{m.nom}</h1>
    <p>{m.dit}</p>
    <button class="bouton fort" onclick={() => aller({ nom: m.id })}>{m.fait}</button>
  </div>
  <aside><p><span>{t('Rating', 'Niveau', 'Nivel')} <b>{profil.elo}</b></span>{#if profil.serie.jours > 1}<span><b>{profil.serie.jours}</b> {t('days in a row', 'jours d’affilée', 'días seguidos')}</span>{/if}</p>{#if niveau}<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={niveau} /></svg>{/if}<Objectifs /></aside>
  <nav aria-label={t('Puzzle modes', 'Modes de puzzles', 'Modos de problemas')}>
    {#each MODES as x, i}
      <button class:on={i === n} onmouseenter={() => (n = i)} onfocus={() => (n = i)} onclick={() => aller({ nom: x.id })}><img src={ART['h-' + x.piece]} class:large={x.piece === 'pendule'} alt="" draggable="false" />{#if i === n}<canvas class="holo" use:holo={'h-' + x.piece} aria-hidden="true"></canvas>{/if}<span><strong>{x.nom}</strong><em>{x.etat}</em></span></button>
    {/each}
  </nav>
</div>

<style>
  .lanceur { position: relative; height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) clamp(102px, 15.2vh, 158px); }
  .fond { grid-area: 1 / 1; position: relative; min-height: 0; margin-top: 10px; }
  .vise { grid-area: 1 / 1; align-self: end; justify-self: start; position: relative; display: grid; justify-items: start; gap: 13px; padding: 0 0 clamp(20px, 4.2vh, 44px) 37px; pointer-events: none; }
  h1 { font-size: clamp(47px, 6.22vw, 104px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 0.95; margin-left: -0.05em; text-shadow: 0 0 29px var(--sol), 0 0 10px var(--sol); }
  .vise p { font-size: var(--t3); max-width: 25em; line-height: 1.4; text-shadow: 0 0 10px var(--sol), 0 0 4px var(--sol); }
  .vise .bouton { pointer-events: auto; min-height: 44px; min-width: 185px; font-size: var(--t3); font-weight: 720; margin-top: 5px; }
  aside { grid-area: 1 / 1; align-self: start; justify-self: end; position: relative; width: 225px; margin: calc(var(--titre-h) + 12px) 25px 0 0; display: grid; gap: 15px; font-size: var(--t5); }
  aside p { display: flex; justify-content: space-between; color: var(--sur-sol2); }
  aside b { color: var(--texte); }
  svg { width: 100%; height: 29px; margin: -6px 0; overflow: visible; }
  polyline { fill: none; stroke: var(--texte); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
  nav { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-top: 1px solid var(--trait); }
  nav button { position: relative; overflow: hidden; background: var(--panneau); border-right: 1px solid var(--trait); transition: background 0.15s; }
  nav button:last-child { border-right: 0; }
  nav button::before { content: ''; position: absolute; inset: 0 0 auto; height: 3px; background: #fff; scale: 0 1; transform-origin: 0 0; transition: scale 0.25s var(--doux); z-index: 1; }
  nav .on { background: #14171a; }
  nav .on::before { scale: 1; }
  nav img { position: absolute; right: 5%; top: 8%; height: 128%; opacity: 0.4; transition: opacity 0.15s; }
  nav img.large { height: 84%; right: 2%; top: 8%; }
  nav .on img { opacity: 1; }
  nav span { position: absolute; left: 20px; bottom: 15px; display: grid; gap: 1px; text-shadow: 0 0 8px var(--panneau), 0 0 3px var(--panneau); }
  .holo { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; animation: leve 0.35s ease-out; }
  @keyframes leve { from { opacity: 0; } }
  nav strong { font-size: var(--t2); font-weight: 780; font-stretch: 116%; line-height: 1.2; }
  nav em { font-style: normal; font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  nav .on em { color: var(--texte); }
  @media (max-width: 1250px) { nav strong { font-size: var(--t3); } nav span { left: 14px; bottom: 11px; } .vise { padding-left: 25px; } }
</style>
