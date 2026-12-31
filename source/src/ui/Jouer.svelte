<script lang="ts">
  // Jouer contre un des dix bots, ou contre Stockfish : on choisit son adversaire, on joue, on analyse.
  import { onDestroy, onMount } from 'svelte';
  import { ADVERSAIRES, BOTS, botDe } from '../lib/bots/bots';
  import { portraitsDe } from '../lib/bots/metal';
  import { nomBot } from '../lib/bots/noms';
  import { ouvertureDe } from '../lib/book';
  import { opposite, posOf } from '../lib/chess';
  import { abandonner, commencer, duel, entrer, FINS, jouer, pgnDe, quitter, relancer, reprendreCoup, reste, sortir, trait, type Choix } from '../lib/duel.svelte';
  import { biblio, profil } from '../lib/etat.svelte';
  import { readGame } from '../lib/pgn';
  import { t } from '../lib/langue.svelte';
  import { materielDe } from '../lib/materiel';
  import { aller, nav } from '../lib/nav.svelte';
  import { MOT, parties } from '../lib/parties.svelte';
  import Coups from './Coups.svelte';
  import Icone from './Icone.svelte';
  import Joueur from './Joueur.svelte';
  import Metal from './Metal.svelte';
  import Mini from './Mini.svelte';
  import Plateau from './Plateau.svelte';
  import Tete from './Tete.svelte';

  let pret = $state(false);
  /** la position du labo d'où partira la prochaine partie */
  let depart = $state(nav.vue.nom === 'jouer' ? nav.vue.depart : undefined);
  onMount(async () => {
    await entrer();
    // le labo a déjà demandé s'il pouvait laisser tomber la partie en cours
    if (depart) quitter();
    pret = true;
  });
  onDestroy(sortir);

  // ---------- choisir ----------
  /** la première fois, le bot le plus proche de ton niveau en rapide */
  const proche = () => {
    const x = parties.liste.find((q) => q.c.time_class === 'rapid'), e = parties.elos.rapid ?? x?.c[x.moi].rating ?? 800;
    return [...BOTS].sort((a, b) => Math.abs(a.elo! - e) - Math.abs(b.elo! - e))[0].nom;
  };
  let choix = $state<Choix>(profil.duel ? { ...profil.duel } : { bot: proche(), camp: 'hasard', cadence: '600' });
  const CAMPS: [Choix['camp'], string][] = $derived([['white', t('White', 'Blancs', 'Blancas')], ['black', t('Black', 'Noirs', 'Negras')], ['hasard', t('Random', 'Au hasard', 'Al azar')]]);
  const CADENCES: [string, string][] = $derived([['', t('None', 'Aucune', 'Ninguno')], ['300', '5 min'], ['600', '10 min'], ['900+10', '15 + 10']]);
  let portraits = $state.raw<Record<string, string>>({});
  void portraitsDe().then((x) => (portraits = x));
  const vise = $derived(botDe(choix.bot));
  const battu = (nom: string) => !!profil.bots?.[nom]?.[0];
  const battus = $derived(BOTS.filter((b) => battu(b.nom)).length);
  /** « 1 victoire », « 3 victoires » ; le pluriel des trois langues est régulier ici, sauf « losses » */
  const s = (n: number, en: string, fr: string, es: string, ens = en + 's') => `${n} ${n > 1 ? t(ens, fr + 's', es + 's') : t(en, fr, es)}`;
  const bilan = (nom: string) => {
    const [g, x, n] = profil.bots?.[nom] ?? [0, 0, 0];
    return [g && s(g, 'win', 'victoire', 'victoria'), x && s(x, 'loss', 'défaite', 'derrota', 'losses'), n && s(n, 'draw', 'nulle', 'empate')].filter(Boolean).join(', ');
  };

  // ---------- jouer ----------
  const p = $derived(pret ? duel.p : null);
  const bot = $derived(p ? botDe(p.bot) : null);
  const lui = $derived(p ? opposite(p.moi) : 'black');
  /** le coup qu'on relit ; null : la position du moment */
  let relu = $state<number | null>(null);
  const bout = $derived((p?.coups.length ?? 0) - 1);
  const vu = $derived(relu === null ? bout : Math.min(relu, bout));
  const fen = $derived(p?.fens[vu + 1] ?? '');
  const mat = $derived(fen ? materielDe(fen, p?.fens[0]) : null);
  const dernier = $derived.by<[string, string] | null>(() => {
    const u = p?.coups[vu]?.uci;
    return u ? [u.slice(0, 2), u.slice(2, 4)] : null;
  });
  const ouverture = $derived(p && bout > 0 ? ouvertureDe(p.fens) : null);
  const monTour = $derived(!!p && !p.fin && trait(p) === p.moi);
  const issue = $derived(p?.fin ? (p.fin.gagne === null ? 'nul' : p.fin.gagne === p.moi ? 'gagne' : 'perdu') : null);
  const etat = $derived.by(() => {
    if (!p) return '';
    if (p.fin && issue) return `${t('against', issue === 'nul' ? 'avec' : 'contre', 'contra')} ${nomBot(bot!.nom)}, ${FINS[p.fin.par]()}`;
    if (vu < bout) return t('You’re viewing an earlier move', 'Tu relis un coup passé', 'Estás viendo una jugada anterior');
    if (monTour) return posOf(p.fens.at(-1)!).isCheck() ? t('Check. Your move', 'Échec. À toi de jouer', 'Jaque. Te toca jugar') : t('Your move', 'À toi de jouer', 'Te toca jugar');
    return t('Thinking', 'Réfléchit', 'Pensando');
  });
  // quand un coup tombe, on revient à la partie
  $effect(() => {
    void bout;
    relu = null;
    sur = false;
  });
  const va = (n: number) => (relu = n >= bout ? null : Math.max(-1, n));

  // abandonner se confirme : le premier clic ne fait que demander
  let sur = $state(false);
  function lacher() {
    if (!p) return;
    if (p.coups.length < 2) quitter();
    else if (sur) abandonner();
    else sur = true;
  }
  function autre() {
    // après une victoire, le suivant est déjà choisi
    const i = ADVERSAIRES.findIndex((b) => b.nom === p!.bot);
    depart = p!.libre ? p!.fens[0] : undefined;
    choix.bot = ADVERSAIRES[Math.min(ADVERSAIRES.length - 1, issue === 'gagne' && !p!.repris ? i + 1 : i)].nom;
    quitter();
  }
  const revanche = () => commencer({ bot: p!.bot, camp: opposite(p!.moi), cadence: p!.cadence }, p!.libre ? p!.fens[0] : undefined);
  const analysee = $derived(!!p?.fin && p.coups.length > 1 && biblio.fiches.some((f) => f.id === readGame(pgnDe(p!)).id));
  const analyser = () => aller({ nom: 'analyse', pgn: pgnDe(p!), moi: p!.moi, lance: true });

  function touche(e: KeyboardEvent) {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key];
    if (p) {
      if (n === -1 || n === 1) va(vu + n);
      else if (e.key === 'Home') va(-1);
      else if (e.key === 'End') va(bout);
      else return;
    } else if (n && pret) {
      const i = ADVERSAIRES.findIndex((b) => b.nom === choix.bot) + n;
      if (ADVERSAIRES[i]) choix.bot = ADVERSAIRES[i].nom;
    } else if (e.key === 'Enter' && pret && (e.target as HTMLElement).tagName !== 'BUTTON') commencer(choix, depart);
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={touche} />
{#if pret}
<div class="scene">
  {#if p && bot}
    <section class="jeu">
      <Joueur nom={nomBot(bot.nom)} elo={bot.elo} noir={lui === 'black'} materiel={mat?.[lui]} pendule={reste(lui)} />
      <div class="pl"><Plateau {fen} orientation={p.moi} {dernier} jouable={p.fin || vu < bout ? null : p.moi} avance oncoup={jouer} vitesse={200} /></div>
      <Joueur nom={profil.pseudo || t('You', 'Toi', 'Tú')} noir={p.moi === 'black'} materiel={mat?.[p.moi]} pendule={reste(p.moi)} />
    </section>
  {:else}
    <section class="jeu plein">
      <div class="metal"><Metal nom={vise.nom} /></div>
      <div class="vise"><h1>{nomBot(vise.nom)}</h1><p>{vise.mot}</p>{#if bilan(vise.nom)}<p class="bilan">{bilan(vise.nom)}</p>{/if}</div>
    </section>
  {/if}

  <section class="panneau">
    {#if p && bot}
      <Tete nom={issue ? MOT[issue] : nomBot(bot.nom)} retour={null}>
        {#snippet image()}<Metal nom={bot.nom} humeur={duel.humeur} />{/snippet}
        <span role="status">{etat}</span>
      </Tete>
      {#if ouverture}<p class="ouv">{ouverture.nom}</p>{/if}
      {#if p.coups.length}<Coups premier={+p.fens[0].split(' ')[5]} coups={p.coups} actuel={vu} onva={va} />{:else}<div class="attente"></div>{/if}
      <div class="pied">
        {#if duel.panne}<p class="erreur" role="alert">{duel.panne}</p><button class="bouton" onclick={relancer}>{t('Try again', 'Réessayer', 'Reintentar')}</button>{/if}
        {#if p.fin}
          {#if p.libre}<p class="petit doux">{t('This game started from your own position, so it doesn’t count in your record.', 'Cette partie est partie de ta position : elle ne compte pas dans ton bilan.', 'Esta partida empezó desde tu posición, así que no cuenta en tu historial.')}</p>
          {:else if issue === 'gagne' && p.repris}<p class="petit doux">{t(`You took back ${s(p.repris, 'move', 'coup', 'jugada')}, so this win doesn’t count in your record.`, `Tu as repris ${s(p.repris, 'move', 'coup', 'jugada')} : cette victoire ne compte pas dans ton bilan.`, `Has deshecho ${s(p.repris, 'move', 'coup', 'jugada')}: esta victoria no cuenta en tu historial.`)}</p>
          {:else if bilan(bot.nom)}<p class="petit doux">{t(`Against ${nomBot(bot.nom)}: `, `Contre ${bot.nom} : `, `Contra ${nomBot(bot.nom)}: `)}{bilan(bot.nom)}.</p>{/if}
          <div class="deux"><button class="bouton pas" onclick={revanche}>{t('Rematch', 'Revanche', 'Revancha')}</button><button class="bouton pas" onclick={autre}>{t('Another bot', 'Autre bot', 'Otro bot')}</button></div>
          <button class="bouton fort geant" disabled={p.coups.length < 2} onclick={analyser}>{analysee ? t('View analysis', 'Voir l’analyse', 'Ver el análisis') : t('Analyze the game', 'Analyser la partie', 'Analizar la partida')}</button>
        {:else}
          <div class="deux" class:seul={!!p.cadence}>
            {#if !p.cadence}<button class="bouton pas" disabled={!p.coups.some((c) => c.color === p.moi)} onclick={reprendreCoup}>{t('Take back my move', 'Reprendre mon coup', 'Deshacer mi jugada')}</button>{/if}
            <button class="bouton pas" class:sur onclick={lacher} onblur={() => (sur = false)}>{p.coups.length < 2 ? t('Leave', 'Quitter', 'Salir') : sur ? t('Yes, resign', 'Confirmer l’abandon', 'Sí, abandonar') : t('Resign', 'Abandonner', 'Abandonar')}</button>
          </div>
        {/if}
      </div>
    {:else}
      <Tete nom={t('Play', 'Jouer', 'Jugar')} piece="cavalier" retour={null}>{battus ? t(`${battus} of ${BOTS.length} bots beaten`, `${battus} bot${battus > 1 ? 's' : ''} battu${battus > 1 ? 's' : ''} sur ${BOTS.length}`, `Has vencido a ${battus} de ${BOTS.length} bots`) : t('Ten bots, then Stockfish', 'Dix bots, puis Stockfish', 'Diez bots y, al final, Stockfish')}</Tete>
      <div class="corps">
        <div class="tuiles bots" role="radiogroup" aria-label={t('Opponent', 'Adversaire', 'Rival')}>
          {#each ADVERSAIRES as b (b.nom)}
            <button class:large={!b.elo} role="radio" aria-checked={choix.bot === b.nom} class:on={choix.bot === b.nom} onclick={() => (choix.bot = b.nom)}>{#if portraits[b.nom]}<img src={portraits[b.nom]} alt="" draggable="false" />{/if}<strong>{nomBot(b.nom)}</strong><span>{b.elo ?? t('Full strength', 'Pleine puissance', 'Máxima potencia')}{#if battu(b.nom)}<i title={t('Already beaten', 'Déjà battu', 'Ya vencido')}><Icone nom="check" taille={9} /></i>{/if}</span></button>
          {/each}
        </div>
        {#if depart}<div class="groupe"><h3>{t('Starting position', 'Position de départ', 'Posición inicial')}</h3><div class="depart"><span><Mini fen={depart} /></span><p>{t('Yours, from the Lab', 'La tienne, venue du labo', 'La tuya, del laboratorio')}</p><button class="bouton mini" onclick={() => (depart = undefined)}>{t('Use the normal one', 'Remettre la normale', 'Usar la normal')}</button></div></div>{/if}
        <div class="groupe"><h3>{t('Your pieces', 'Tes pièces', 'Tus piezas')}</h3><div class="segments" role="radiogroup" aria-label={t('Your pieces', 'Tes pièces', 'Tus piezas')}>{#each CAMPS as [k, dit]}<button role="radio" aria-checked={choix.camp === k} class:on={choix.camp === k} onclick={() => (choix.camp = k)}>{dit}</button>{/each}</div></div>
        <div class="groupe"><h3>{t('Clock', 'Pendule', 'Reloj')}</h3><div class="segments" role="radiogroup" aria-label={t('Clock', 'Pendule', 'Reloj')}>{#each CADENCES as [k, dit]}<button role="radio" aria-checked={choix.cadence === k} class:on={choix.cadence === k} onclick={() => (choix.cadence = k)}>{dit}</button>{/each}</div></div>
      </div>
      <div class="pied"><button class="bouton fort geant" onclick={() => commencer(choix, depart)}>{t('Play against', 'Jouer contre', 'Jugar contra')} {nomBot(vise.nom)}</button></div>
    {/if}
  </section>
</div>
{/if}

<style>
  .metal { position: absolute; inset: var(--titre-h) 0 clamp(70px, 13vh, 130px); }
  .vise { position: absolute; left: 34px; right: 34px; bottom: 29px; display: grid; gap: 6px; pointer-events: none; text-shadow: 0 0 22px var(--sol), 0 0 8px var(--sol); }
  .vise h1 { font-size: clamp(47px, 6.22vw, 104px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 0.95; margin-left: -0.05em; }
  .vise p { font-size: var(--t3); font-weight: 600; }
  .vise .bilan { color: var(--sur-sol2); }
  .bots { margin-top: -17px; border-top: 0; grid-auto-rows: clamp(50px, 12vh - 36px, 82px); }
  .bots button { position: relative; overflow: hidden; display: grid; align-content: center; gap: 1px; padding-left: 16px; background: linear-gradient(#131618, #0e1011); outline-offset: -3px; transition: background 0.15s; }
  .bots button::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 2px; background: #fff; scale: 1 0; transition: scale 0.25s var(--doux); }
  .bots .on::before { scale: 1; }
  .bots button:hover:not(.on) { background: linear-gradient(#1c2023, #131618); }
  .bots .on { background: linear-gradient(90deg, #2a2f35, #171a1d); }
  .bots img { position: absolute; right: 8px; top: 0; bottom: 0; margin: auto 0; height: min(100%, 72px); opacity: 0.72; transition: opacity 0.15s; animation: leve 0.4s ease-out; }
  @keyframes leve { from { opacity: 0; } }
  .bots .on img, .bots button:hover img { opacity: 1; }
  .bots strong { font-size: var(--t3); font-weight: 740; font-stretch: 108%; line-height: 1.2; }
  .bots span { display: flex; align-items: center; gap: 6px; font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  .bots .on span { color: var(--texte); }
  .bots i { width: 14px; height: 14px; display: grid; place-items: center; border-radius: 50%; background: var(--vert); color: #fff; }
  .bots .large { grid-column: 1 / -1; }
  .depart { display: flex; align-items: center; gap: 12px; }
  .depart span { flex: none; width: 76px; }
  .depart p { flex: 1; font-weight: 650; }
  .groupe { display: grid; gap: 9px; }
  .groupe h3 { font-size: var(--t3); }
  .ouv { flex: none; padding: 10px 18px; border-bottom: 1px solid var(--trait); font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .attente { flex: 1; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .deux.seul { grid-template-columns: 1fr; }
  .pas { min-height: 45px; }
  .sur { background: var(--mal-doux); color: var(--mal); }
</style>
