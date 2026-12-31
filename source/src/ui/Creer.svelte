<script lang="ts">
  // L'atelier : Stockfish fouille de vraies parties de tournoi et en sort un puzzle inédit.
  import { onDestroy, onMount } from 'svelte';
  import { partiesInfos, type Puzzle } from '../lib/backend';
  import { DIFFICULTES, difficulteDe, type Difficulte, type Essai } from '../lib/atelier';
  import { ajouter, arreter, chargerCreations, chercher, creations, jouer, prevoir, SORTES, type Creation, type Sorte } from '../lib/creations.svelte';
  import { makeSan, moveOf, posOf, type Color } from '../lib/chess';
  import { noter, profil, sauver } from '../lib/etat.svelte';
  import { lireErreur } from '../lib/erreurs';
  import { son } from '../lib/son';
  import { nombre, pays, t } from '../lib/langue.svelte';
  import Affiche from './Affiche.svelte';
  import Bilan from './Bilan.svelte';
  import Choix from './Choix.svelte';
  import Icone from './Icone.svelte';
  import Mini from './Mini.svelte';
  import Plateau from './Plateau.svelte';
  import Resoudre from './Resoudre.svelte';
  import San from './San.svelte';
  import Tete from './Tete.svelte';
  import Trait from './Trait.svelte';

  let vue = $state<'accueil' | 'cherche' | 'jeu'>('accueil');
  let sorte = $state<Sorte>(profil.atelier?.sorte ?? 'tout');
  let dur = $state<Difficulte>(profil.atelier?.dur ?? difficulteDe(profil.elo));
  let total = $state(0);
  let erreur = $state('');
  let p = $state.raw<Puzzle | null>(null);
  /** change à chaque puzzle posé, même si c'est le même */
  let pose = $state(0);
  let fini = $state<null | { ok: boolean }>(null);
  let aide = $state(false);
  let camp = $state<Color>('white');
  let resoudre = $state<ReturnType<typeof Resoudre>>();
  let cote = $state<HTMLElement>();

  // ce qu'on voit pendant la recherche : les positions vraiment examinées, une à une
  let compte = $state({ vus: 0, plusieurs: 0, courts: 0 });
  let montre = $state.raw<Essai | null>(null);
  let attente: Essai[] = [];
  let film: ReturnType<typeof setInterval> | undefined;
  /** la recherche en cours : une recherche arrêtée qui se termine en retard ne doit rien toucher */
  let essai = 0;

  onMount(() => {
    void chargerCreations();
    partiesInfos().then((i) => (total = i.parties), (e) => (erreur = lireErreur(e)));
  });
  onDestroy(() => {
    essai++;
    clearInterval(film);
    arreter();
  });

  const nom = (n: string) => n.split(',').map((x) => x.trim()).filter((x) => x && !/\d/.test(x)).reverse().join(' ');
  const s = (n: number) => (n > 1 ? 's' : '');
  const estime = (n: number) => t(`Estimated rating: ${n}`, `Niveau estimé : ${n}`, `Nivel estimado: ${n}`);

  function choisir(s: Sorte, d: Difficulte) {
    [sorte, dur] = [s, d];
    profil.atelier = { sorte: s, dur: d };
    sauver();
  }
  async function creer() {
    if (vue === 'cherche') return;
    const moi = ++essai;
    clearInterval(film);
    erreur = '';
    compte = { vus: 0, plusieurs: 0, courts: 0 };
    attente = [];
    montre = null;
    let verdicts = 0;
    vue = 'cherche';
    film = setInterval(() => {
      const e = attente.shift();
      if (e) (montre = e), compte.vus++;
    }, 170);
    let trouve: Puzzle | null = null;
    try {
      trouve = await chercher(sorte, dur, 25, {
        lot(l) {
          if (moi !== essai) return;
          attente = l;
          compte.vus = verdicts;
        },
        // Stockfish rend ses avis plus vite que l'écran ne montre les positions : le total suit le plus avancé des deux
        avis(_, r) {
          if (moi !== essai) return;
          compte.vus = Math.max(compte.vus, ++verdicts);
          if (r === 'plusieurs' || r === 'facile') compte.plusieurs++;
          else if (r === 'court') compte.courts++;
        },
      });
      if (!trouve && moi === essai) erreur = t('Nothing this time. Try again, or change the type or the difficulty.', 'Rien trouvé cette fois. Relance, ou change le type ou la difficulté.', 'Esta vez no ha salido nada. Vuelve a intentarlo, o cambia el tipo o la dificultad.');
    } catch (e) {
      if (moi === essai) erreur = lireErreur(e);
    }
    if (moi !== essai) return;
    clearInterval(film);
    if (!trouve) return void (vue = 'accueil');
    ajouter(trouve);
    son.pret();
    poser(trouve);
  }
  function stop() {
    essai++;
    clearInterval(film);
    vue = 'accueil';
    arreter();
  }
  function poser(x: Puzzle) {
    p = x;
    pose++;
    fini = null;
    aide = false;
    vue = 'jeu';
    cote?.scrollTo({ top: 0 });
    void prevoir(sorte, dur);
  }
  function fin(ok: boolean) {
    // un puzzle créé ne change pas le niveau : sa difficulté n'est qu'une estimation
    if (jouer(p!.id, ok)) noter(p!, ok, false);
    fini = { ok };
    cote?.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const rejouer = (c: Creation) => {
    if (vue === 'cherche') stop();
    poser($state.snapshot(c.p) as Puzzle);
  };
  function touche(e: KeyboardEvent) {
    if ((e.key === 'Enter' || e.key === ' ') && (vue === 'accueil' || fini) && (e.target as HTMLElement).tagName !== 'BUTTON') (e.preventDefault(), void creer());
  }

  const o = $derived(p?.origine);
  const faute = $derived(p ? makeSan(posOf(p.fen), moveOf(p.moves[0])) : '');
  const n = $derived(p ? Math.ceil((p.moves.length - 1) / 2) : 0);
  const quand = $derived(o?.date ? new Date(o.date.replace(/\./g, '-') + 'T12:00').toLocaleDateString(pays(), { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  // un puzzle commence par la faute d'en face : on le montre du côté de celui qui cherche
  const noirs = (x: Puzzle) => x.fen.split(' ')[1] === 'w';
  const OBJET: Record<string, string> = { tout: 'o-de', mat: 'o-roi', gain: 'o-jetons', finale: 'o-drapeau' };
  const PIECE: Record<string, string> = { facile: 'h-pion', moyen: 'h-cavalier', dur: 'h-dame' };
  const ETAT = $derived({ neuf: t('Not played yet', 'Pas encore joué', 'Sin jugar'), reussi: t('Solved', 'Réussi', 'Resuelto'), rate: t('Missed', 'Raté', 'Fallado') });
</script>

<svelte:window onkeydown={touche} />
<div class="scene">
  <section class="jeu" class:plein={vue === 'accueil'}>
    {#if vue === 'accueil'}<Affiche piece="tour" effet="fil" mot={t('Create', 'Créer', 'Crear')} dit={t('Start searching', 'Lancer la recherche', 'Empezar la búsqueda')} onclick={creer} />
    {:else if vue === 'cherche'}
      <div class="bande"><strong class="ch">{montre ? `${nom(montre.m.partie.blancs)} ${t('vs', 'contre', 'contra')} ${nom(montre.m.partie.noirs)}` : t('Stockfish is opening the games', 'Stockfish ouvre les parties', 'Stockfish está abriendo las partidas')}</strong></div>
      <div class="pl">{#if montre}<Plateau fen={montre.fen} orientation={montre.fen.split(' ')[1] === 'w' ? 'white' : 'black'} dernier={[montre.faute.slice(0, 2), montre.faute.slice(2, 4)]} vitesse={0} />{:else}<div class="trou"></div>{/if}</div>
      <div class="bande"><span class="et g">{montre?.m.partie.tournoi ?? ''}</span></div>
    {:else if p}
      <div class="bande"><strong>{t('Brand-new puzzle', 'Puzzle inédit', 'Problema inédito')}</strong><span class="et">{estime(p.rating)}</span></div>
      <div class="pl">{#key pose}<Resoudre bind:this={resoudre} puzzle={p} onfin={fin} onpret={(c) => (camp = c)} />{/key}</div>
      <Trait {camp} texte={fini ? t('Final position', 'Position finale', 'Posición final') : undefined} />
    {/if}
  </section>

  <section class="panneau">
    <Tete nom={t('Create', 'Créer', 'Crear')} piece="tour">{#if creations.liste.length}{@const k = creations.liste.length}{t(`${k} brand-new puzzle${s(k)}`, `${k} puzzle${s(k)} inédit${s(k)}`, `${k} problema${s(k)} inédito${s(k)}`)}{/if}</Tete>
    <div class="corps" bind:this={cote}>
      {#if vue === 'cherche'}
        <div class="compte"><b class="gros">{compte.vus}</b><p><strong>{t(`position${compte.vus === 1 ? '' : 's'} checked`, `position${s(compte.vus)} examinée${s(compte.vus)}`, compte.vus === 1 ? 'posición examinada' : 'posiciones examinadas')}</strong>{t('We need one where only one move wins, twice in a row.', 'Il en faut une où un seul coup gagne, deux fois de suite.', 'Hace falta una en la que solo gane una jugada, dos veces seguidas.')}</p></div>
        <div class="nombres bord" aria-live="off">
          <div><b class="gros">{compte.plusieurs}</b><span>{t('ruled out, several good moves', 'écartées, plusieurs bons coups', 'descartadas, varias jugadas buenas')}</span></div>
          <div><b class="gros">{compte.courts}</b><span>{t('ruled out, too short', 'écartées, trop courtes', 'descartadas, demasiado cortas')}</span></div>
        </div>
      {:else if vue === 'jeu' && p}
        {#if fini}
          <Bilan puzzle={p} ok={fini.ok} />
          {#if o}<div class="part">
            <h3>{t('The game', 'La partie', 'La partida')}</h3>
            <p><strong>{nom(o.blancs)}</strong>{#if o.eb}{' '}<span class="doux">{o.eb}</span>{/if} {t('vs', 'contre', 'contra')} <strong>{nom(o.noirs)}</strong>{#if o.en}{' '}<span class="doux">{o.en}</span>{/if}</p>
            <p class="petit doux">{o.tournoi}{quand ? `, ${quand}` : ''}. {t('Move', 'Coup', 'Jugada')} {Math.floor(o.ply / 2) + 1}.</p>
          </div>{/if}
        {:else}
          <div class="phrase"><h2>{t('Punish the mistake', 'Punis la faute', 'Castiga el error')}</h2><p>{camp === 'white' ? t('Black just played', 'Les Noirs viennent de jouer', 'Las negras acaban de jugar') : t('White just played', 'Les Blancs viennent de jouer', 'Las blancas acaban de jugar')} <span class="puce"><San san={faute} /></span>. {sorte === 'mat' && p.themes.includes('mate') ? t(`Mate in ${n} move${s(n)}.`, `Fais mat en ${n} coup${s(n)}.`, `Da mate en ${n} jugada${s(n)}.`) : t(`Find the answer, in ${n} move${s(n)}.`, `Trouve la réponse, en ${n} coup${s(n)}.`, `Encuentra la respuesta, en ${n} jugada${s(n)}.`)}</p>
            {#if aide}<p class="doux">{t('The highlighted square is the piece to move.', 'La case surlignée est celle de la pièce à jouer.', 'La casilla resaltada es la de la pieza que debes mover.')}</p>{/if}</div>
        {/if}
      {:else}
        <div class="phrase"><h2>{t('Never played before', 'Jamais joué avant', 'Nunca jugado antes')}</h2><p class="doux">{total ? t(`Stockfish pulls it from a real game, out of ${nombre(total)}.`, `Stockfish le tire d’une vraie partie, parmi ${nombre(total)}.`, `Stockfish lo saca de una partida real, entre ${nombre(total)}.`) : t('Stockfish pulls it from a real tournament game.', 'Stockfish le tire d’une vraie partie de tournoi.', 'Stockfish lo saca de una partida de torneo real.')}</p></div>
      {/if}
      {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}

      {#if vue === 'accueil' || fini}
        <div class="groupe"><h3>{t('Puzzle type', 'Type de puzzle', 'Tipo de problema')}</h3><div class="tuiles sortes" role="group" aria-label={t('Puzzle type', 'Type de puzzle', 'Tipo de problema')}>{#each Object.entries(SORTES) as [k, dit]}<Choix art={OBJET[k]} nom={dit} on={sorte === k} onclick={() => choisir(k as Sorte, dur)} />{/each}</div></div>
        <div class="groupe"><h3>{t('Difficulty', 'Difficulté', 'Dificultad')}</h3><div class="tuiles t3 durs" role="group" aria-label={t('Difficulty', 'Difficulté', 'Dificultad')}>{#each Object.entries(DIFFICULTES) as [k, dit]}<Choix art={PIECE[k]} nom={dit} on={dur === k} onclick={() => choisir(sorte, k as Difficulte)} />{/each}</div></div>
      {/if}

      {#if creations.liste.length && vue !== 'cherche'}
        <div class="bloc"><h3>{t('Puzzles I created', 'Mes puzzles créés', 'Mis problemas creados')}</h3>
          <div class="col">{#each creations.liste.slice(0, 12) as c (c.p.id)}
            <button class:ici={vue === 'jeu' && c.p.id === p?.id} onclick={() => rejouer(c)} title="{ETAT[c.etat]}. {estime(c.p.rating)}" aria-label={t(`Play again, estimated rating ${c.p.rating}, ${ETAT[c.etat]}`, `Rejouer, niveau estimé ${c.p.rating}, ${ETAT[c.etat]}`, `Jugar otra vez, nivel estimado ${c.p.rating}, ${ETAT[c.etat]}`)}><Mini fen={c.p.fen} noirs={noirs(c.p)} /><span>{#if c.etat !== 'neuf'}<i class:ok={c.etat === 'reussi'}><Icone nom={c.etat === 'reussi' ? 'check' : 'non'} taille={10} /></i>{/if}{c.p.rating}</span></button>
          {/each}</div>
        </div>
      {/if}
    </div>
    <div class="pied">
      {#if vue === 'cherche'}<button class="bouton pas" onclick={stop}>{t('Stop', 'Arrêter', 'Parar')}</button>
      {:else if vue === 'jeu' && !fini}<div class="deux"><button class="bouton pas" disabled={aide} onclick={() => { if (resoudre?.indice()) aide = true; }}>{t('Hint', 'Indice', 'Pista')}</button><button class="bouton pas" onclick={creer}><Icone nom="saut" taille={17} />{t('Another one', 'Un autre', 'Otro')}</button></div>
      {:else}<button class="bouton fort geant" onclick={creer}>{fini ? t('Create the next one', 'Créer le suivant', 'Crear el siguiente') : t('Create a puzzle', 'Créer un puzzle', 'Crear un problema')}</button>{/if}
    </div>
  </section>
</div>

<style>
  .et { margin-left: auto; color: var(--sur-sol2); font-weight: 600; white-space: nowrap; }
  .et.g { margin-left: 0; overflow: hidden; text-overflow: ellipsis; }
  .ch { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .trou { aspect-ratio: 1; border-radius: 3px; background: var(--creux); }
  .part { display: grid; gap: 4px; }
  .part p strong { font-size: var(--t3); }
  /* deux choix différents : chacun son titre, et de l'air entre les deux */
  .groupe { display: grid; gap: 10px; margin-top: 4px; }
  .groupe + .groupe { margin-top: 12px; }
  .groupe h3 { font-size: var(--t3); }
  .sortes { grid-auto-rows: clamp(64px, 9.4vh, 104px); }
  .durs { grid-auto-rows: clamp(70px, 10.4vh, 112px); }
  .bloc { display: grid; gap: 10px; }
  .col { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .col button { display: grid; gap: 6px; border-radius: 3px; }
  .col button:hover :global(.mini) { outline: 2px solid var(--nul); outline-offset: 2px; }
  .col .ici :global(.mini) { outline: 2px solid var(--texte); outline-offset: 2px; }
  .col span { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: var(--t5); font-weight: 650; color: var(--texte2); }
  .col i { width: 15px; height: 15px; display: grid; place-items: center; border-radius: 50%; background: var(--rouge); color: #fff; }
  .col i.ok { background: var(--vert); }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .pas { min-height: 45px; }
</style>
