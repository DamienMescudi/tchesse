<script lang="ts">
  // Mes parties : les cinq dernières en vignettes, celle qu'on choisit s'ouvre sur l'échiquier.
  import { onDestroy, onMount } from 'svelte';
  import { cancelAnalysis } from '../lib/backend';
  import { nomJoueur } from '../lib/bots/noms';
  import { lireErreur } from '../lib/erreurs';
  import { etudier as etude } from '../lib/etude';
  import { pays, t } from '../lib/langue.svelte';
  import { readGame, type ParsedGame } from '../lib/pgn';
  import { lireRapport } from '../lib/rapports';
  import { leconDe, type Report, type Verdict } from '../lib/report';
  import { annoncer, biblio, profil, sauver, type Fiche } from '../lib/etat.svelte';
  import { nav, aller } from '../lib/nav.svelte';
  import { INITIAL_FEN, type Color } from '../lib/chess';
  import { evalText, winPct } from '../lib/evalmath';
  import { ouvertureDe } from '../lib/book';
  import { materielDe } from '../lib/materiel';
  import { son } from '../lib/son';
  import type { Tag } from '../lib/explain';
  import { CADENCE, cadenceDe, ficheDe, finDe, ICONE_CADENCE, issueDe, jourDe, MOT, parties, quand, quandCourt, rafraichir, type Partie } from '../lib/parties.svelte';
  import Icone from './Icone.svelte';
  import Pseudo from './Pseudo.svelte';
  import Issue from './Issue.svelte';
  import Mini from './Mini.svelte';
  import Signe from './Signe.svelte';
  import Piece from './Piece.svelte';
  import Joueur from './Joueur.svelte';
  import Jauge from './Jauge.svelte';
  import Coups from './Coups.svelte';
  import Plateau from './Plateau.svelte';
  import Tete from './Tete.svelte';

  type Onglet = 'recentes' | 'toutes' | 'coller' | 'portrait';
  let onglet = $state<Onglet>('recentes');
  let sous = $state<'coups' | 'infos'>('coups');
  /** la partie posée sur l'échiquier */
  let sujet = $state.raw<{ g: ParsedGame; moi: Color | null; p?: Partie } | null>(null);
  let rapport = $state.raw<Report | null>(null);
  let ply = $state(-1);
  let texte = $state('');
  let erreur = $state('');
  let calcul = $state.raw<{ g: ParsedGame; moi: Color; i: number; n: number } | null>(null);
  // chances des Blancs pour chaque position déjà lue
  let faits = $state<(number | null)[]>([]);
  let vu = $state(0);
  let evalVue = $state.raw<{ w: number; t: string }>({ w: 50, t: '' });
  let arret = false;

  const cinq = $derived(parties.liste.slice(0, 5));
  const reste = $derived(cinq.filter((p) => !ficheDe(p)).length);

  onMount(async () => {
    const v = nav.vue.nom === 'analyse' ? nav.vue : null;
    if (v?.pgn) {
      if (v.moi) {
        // une partie jouée ici : pas besoin de demander qui je suis
        const g = readGame(v.pgn), p = parties.liste.find((x) => x.g.id === g.id);
        if (!p || !cinq.includes(p)) onglet = 'toutes';
        montrer(g, v.moi, p);
      } else {
        texte = v.pgn;
        onglet = 'coller';
        lire();
      }
      if (v.lance && sujet?.moi) void action();
      void rafraichir();
      return;
    }
    const attendu = v?.id;
    // une partie qui ne vient pas de Chess.com se retrouve dans la liste complète
    const f = attendu && (parties.liste.length || !profil.pseudo) && !parties.liste.some((p) => p.g.id === attendu) ? ficheId(attendu) : undefined;
    if (f) {
      onglet = 'toutes';
      await poserFiche(f);
      return void rafraichir();
    }
    if (parties.liste.length) poser(parties.liste.find((p) => p.g.id === attendu) ?? parties.liste[0]);
    await rafraichir();
    if (arret) return;
    if (!sujet && parties.liste.length) poser(parties.liste.find((p) => p.g.id === attendu) ?? parties.liste[0]);
    if (v?.lance && sujet) void action();
  });
  onDestroy(() => {
    arret = true;
    if (calcul) void cancelAnalysis();
  });

  const ficheId = (id: string) => biblio.fiches.find((f) => f.id === id);
  function montrer(g: ParsedGame, moi: Color | null, p?: Partie, r?: Report) {
    erreur = '';
    sujet = { g, moi, p };
    ply = g.moves.length - 1;
    rapport = r ?? null;
    if (!r && ficheId(g.id)) void lireRapport(g.id).then((x) => (sujet?.g.id === g.id && x ? (rapport = x) : 0));
  }
  function poser(p: Partie) {
    if (calcul) return;
    montrer(p.g, p.moi, p);
  }
  async function poserFiche(f: Fiche) {
    if (calcul) return;
    const r = await lireRapport(f.id);
    if (r) montrer(r.game, r.me, undefined, r);
    else annoncer(t('Report not found', 'Rapport introuvable', 'Informe no encontrado'), t('This game’s file was deleted from the data folder.', 'Le fichier de cette partie a été supprimé du dossier data.', 'El archivo de esta partida se ha borrado de la carpeta data.'), 'attention');
  }

  function ouvrir(o: Onglet) {
    if (!calcul && o !== onglet) {
      if (o === 'coller') ((sujet = null), (rapport = null), (texte = ''), (erreur = ''));
      else if (onglet === 'coller' && parties.liste.length) poser(parties.liste[0]);
    }
    onglet = o;
  }

  // ---------- coller ----------
  function lire() {
    erreur = '';
    try {
      const g = readGame(texte);
      const p = profil.pseudo.toLowerCase();
      montrer(g, p && g.white.toLowerCase() === p ? 'white' : p && g.black.toLowerCase() === p ? 'black' : null);
    } catch (e) {
      sujet = null;
      erreur = lireErreur(e);
    }
  }
  function camp(c: Color) {
    sujet = { ...sujet!, moi: c };
    // on retient le pseudo la première fois, si la partie vient bien de Chess.com ; ensuite, seuls les réglages le changent
    if (!profil.pseudo && sujet.g.link?.startsWith('https://www.chess.com/')) {
      profil.pseudo = c === 'white' ? sujet.g.white : sujet.g.black;
      sauver();
    }
  }
  async function enregistrer() {
    await rafraichir(true);
    if (parties.liste.length) poser(parties.liste[0]);
  }
  async function actualiser() {
    await rafraichir(true);
    if (parties.liste.length && !calcul) poser(parties.liste[0]);
  }

  // ---------- analyser ----------
  async function etudier(g: ParsedGame, moi: Color, i: number, n: number, profondeur: number): Promise<Report | null> {
    faits = g.fens.map(() => null);
    vu = 0;
    evalVue = { w: 50, t: '' };
    calcul = { g, moi, i, n };
    return etude(g, moi, profondeur, (k, lignes) => {
      const blanc = g.fens[k].split(' ')[1] === 'w', w = lignes[0] ? winPct(lignes[0]) : 50;
      faits[k] = blanc ? w : 100 - w;
      if (k < vu) return;
      vu = k;
      if (lignes[0]) evalVue = { w: faits[k]!, t: evalText(lignes[0], blanc) };
    }, () => !arret);
  }
  async function lancer() {
    if (!sujet?.moi || calcul) return;
    try {
      const r = await etudier(sujet.g, sujet.moi, 1, 1, profil.profondeur);
      if (r) return son.pret(), aller({ nom: 'rapport', rapport: r });
    } catch (e) {
      erreur = lireErreur(e);
    }
    calcul = null;
  }
  /** Analyse d'un coup les cinq dernières, en passant celles déjà faites. */
  async function lot() {
    const jeux = cinq.filter((p) => !ficheDe(p));
    let r: Report | null = null;
    try {
      for (let i = 0; i < jeux.length; i++) {
        montrer(jeux[i].g, jeux[i].moi, jeux[i]);
        if (!(r = await etudier(jeux[i].g, jeux[i].moi, i + 1, jeux.length, Math.min(18, profil.profondeur)))) break;
      }
    } catch (e) {
      erreur = lireErreur(e);
    }
    calcul = null;
    if (r && !arret) {
      poser(cinq[0]);
      annoncer(t('Your games are ready', 'Tes parties sont prêtes', 'Tus partidas están listas'), t('Pick one to open its report.', 'Choisis-en une pour ouvrir son bilan.', 'Elige una para abrir su informe.'), 'check', 'pret');
    }
  }
  function stop() {
    void cancelAnalysis();
    calcul = null;
  }
  /** Une partie déjà analysée s'ouvre ; Stockfish ne la relit jamais. */
  async function action() {
    if (!sujet?.moi || calcul) return;
    const r = rapport ?? (ficheId(sujet.g.id) ? await lireRapport(sujet.g.id) : null);
    if (r) aller({ nom: 'rapport', rapport: r });
    else await lancer();
  }

  // ---------- l'échiquier ----------
  const jeu = $derived(sujet?.g);
  const nomDe = (g: ParsedGame, c: Color) => nomJoueur(g[c], g.link);
  const ici = $derived(calcul ? vu - 1 : ply);
  const fen = $derived(jeu ? jeu.fens[ici + 1] : INITIAL_FEN);
  const moi = $derived<Color>(sujet?.moi ?? 'white');
  const lui = $derived<Color>(moi === 'white' ? 'black' : 'white');
  const mat = $derived(materielDe(fen, jeu?.fens[0]));
  const dernier = $derived.by<[string, string] | null>(() => {
    const u = ici >= 0 ? jeu?.moves[ici]?.uci : undefined;
    return u ? [u.slice(0, 2), u.slice(2, 4)] : null;
  });
  const jauge = $derived.by(() => {
    if (calcul) return evalVue;
    if (!rapport) return null;
    const p = ply >= 0 ? rapport.plies[ply] : null;
    if (!p) return { w: rapport.winStart, t: '' };
    return { w: p.win, t: p.mate === 0 ? (p.win > 50 ? '1-0' : '0-1') : evalText(p, fen.split(' ')[1] === 'w') };
  });
  const pendule = (c: Color) => {
    for (let i = ici; i >= 0; i--) if (jeu!.moves[i].color === c) return jeu!.moves[i].clock;
    return undefined;
  };
  function va(p: number) {
    if (calcul || !jeu) return;
    const n = Math.max(-1, Math.min(jeu.moves.length - 1, p));
    if (n === ply + 1) son.coup(jeu.moves[n].san);
    ply = n;
  }
  function touche(e: KeyboardEvent) {
    if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
    if (e.key === 'ArrowRight') va(ply + 1);
    else if (e.key === 'ArrowLeft') va(ply - 1);
    else if (e.key === 'Home') va(-1);
    else if (e.key === 'End') va(1e4);
    else return;
    e.preventDefault();
  }

  // ---------- la partie choisie, en mots ----------
  const issue = $derived(sujet?.moi ? issueDe(sujet.g.result, sujet.moi) : null);
  const infos = $derived.by(() => {
    if (!jeu) return [];
    const o = ouvertureDe(jeu.fens), c = cadenceDe(jeu.timeControl), rythme = sujet?.p?.c.time_class, n = Math.ceil(jeu.moves.length / 2);
    const l: [string, string][] = [];
    if (o) l.push([t('Opening', 'Ouverture', 'Apertura'), `${o.nom} (${o.eco})`]);
    l.push([t('Result', 'Fin de partie', 'Resultado'), finDe(jeu.termination) || jeu.result]);
    const cadence = [rythme && CADENCE[rythme], c].filter(Boolean).join(', ');
    if (cadence) l.push([t('Time control', 'Cadence', 'Ritmo'), cadence]);
    if (sujet?.p) l.push([t('Played', 'Jouée', 'Jugada'), quand(sujet.p.c.end_time)]);
    else if (jeu.date) l.push([t('Played on', 'Jouée le', 'Jugada el'), new Date(jeu.date).toLocaleDateString(pays(), { day: 'numeric', month: 'long', year: 'numeric' })]);
    l.push([t('Length', 'Longueur', 'Duración'), t(`${n} move${n === 1 ? '' : 's'}`, `${n} coups`, `${n} jugada${n === 1 ? '' : 's'}`)]);
    return l;
  });
  const resume = $derived.by<[Verdict, number, string][]>(() => {
    if (!rapport) return [];
    const c = rapport[rapport.me].comptes, n = (v: Verdict) => c[v] ?? 0;
    // zéro se met au pluriel en anglais et en espagnol, pas en français
    const s = (k: number, en: [string, string], fr: [string, string], es: [string, string]) => t(en[+(k !== 1)], fr[+(k > 1)], es[+(k !== 1)]);
    const bons = n('brillant') + n('tresbon');
    return [
      ['meilleur', n('meilleur'), s(n('meilleur'), ['best', 'best'], ['meilleur', 'meilleurs'], ['mejor', 'mejores'])],
      bons ? ['tresbon', bons, s(bons, ['great', 'great'], ['très bon', 'très bons'], ['muy buena', 'muy buenas'])] : ['erreur', n('erreur'), s(n('erreur'), ['mistake', 'mistakes'], ['erreur', 'erreurs'], ['error', 'errores'])],
      ['gaffe', n('gaffe'), s(n('gaffe'), ['blunder', 'blunders'], ['gaffe', 'gaffes'], ['grave', 'graves'])],
    ];
  });
  const duo = (g: ParsedGame) => `${nomDe(g, 'white')} ${t('vs', 'contre', 'contra')} ${nomDe(g, 'black')}`;
  /** le haut du panneau dit de quelle partie on parle */
  const titre = $derived.by<{ nom: string; dit: string }>(() => {
    if (onglet === 'portrait') return { nom: t('Profile', 'Portrait', 'Perfil'), dit: portrait ? t(`${portrait.n} games analyzed`, `${portrait.n} parties analysées`, `${portrait.n} partidas analizadas`) : '' };
    if (onglet === 'coller' && !sujet) return { nom: t('Paste', 'Coller', 'Pegar'), dit: t('a game from Chess.com', 'une partie de Chess.com', 'una partida de Chess.com') };
    if (!sujet) return { nom: t('Analysis', 'Analyse', 'Análisis'), dit: '' };
    if (!issue) return { nom: t('Analysis', 'Analyse', 'Análisis'), dit: duo(sujet.g) };
    return { nom: MOT[issue], dit: `${t('against', 'contre', 'contra')} ${nomDe(sujet.g, lui)}` };
  });
  const jours = $derived.by(() => {
    const l: { j: string; l: Partie[] }[] = [];
    for (const p of parties.liste) {
      const j = jourDe(p.c.end_time);
      if (l.at(-1)?.j === j) l.at(-1)!.l.push(p);
      else l.push({ j, l: [p] });
    }
    return l;
  });
  const vieilles = $derived(biblio.fiches.filter((f) => !parties.liste.some((p) => p.g.id === f.id)));
  const precision = (f?: Fiche) => (f?.precision == null ? null : Math.round(f.precision));

  const portrait = $derived.by(() => {
    const f = biblio.fiches;
    if (f.length < 3) return null;
    const par = new Map<string, { n: number; tag: Tag }>();
    let total = 0, recus = 0, pris = 0, som = 0, nb = 0;
    for (const x of f) {
      recus += x.cadeaux.recus;
      pris += x.cadeaux.pris;
      if (x.precision != null) (som += x.precision), nb++;
      for (const [tag, n] of Object.entries(x.fautes) as [Tag, number][]) {
        const titre = leconDe(tag).titre;
        const c = par.get(titre) ?? { n: 0, tag };
        c.n += n;
        par.set(titre, c);
        total += n;
      }
    }
    const top = [...par].map(([titre, c]) => ({ titre, tag: c.tag, part: Math.round((c.n / total) * 100) })).sort((a, b) => b.part - a.part).slice(0, 5);
    return { n: f.length, top, precision: nb ? Math.round(som / nb) : null, punis: recus ? Math.round((pris / recus) * 100) : null };
  });
  const ONGLETS: [Onglet, string][] = $derived([['recentes', t('Recent', 'Dernières', 'Últimas')], ['toutes', t('All', 'Toutes', 'Todas')], ['coller', t('Paste', 'Coller', 'Pegar')], ['portrait', t('Profile', 'Portrait', 'Perfil')]]);
</script>

<svelte:window onkeydown={touche} />
<div class="scene">
  <section class="jeu">
    {#if jeu}
      <Joueur nom={nomDe(jeu, lui)} elo={lui === 'white' ? jeu.whiteElo : jeu.blackElo} noir={lui === 'black'} materiel={mat[lui]} pendule={pendule(lui)} />
      {#if jauge}<Jauge blancs={jauge.w} texte={jauge.t} inverse={moi === 'black'} />{/if}
    {/if}
    <div class="pl"><Plateau {fen} orientation={moi} {dernier} vitesse={calcul ? 140 : 220} /></div>
    {#if jeu}<Joueur nom={nomDe(jeu, moi)} elo={moi === 'white' ? jeu.whiteElo : jeu.blackElo} noir={moi === 'black'} materiel={mat[moi]} pendule={pendule(moi)} />{/if}
  </section>

  <section class="panneau">
    <Tete nom={titre.nom} piece={onglet !== 'portrait' && issue === 'perdu' && sujet ? 'couche' : 'roi'} retour={null}>
      {titre.dit}
      {#snippet onglets()}{#each ONGLETS as [id, nom]}<button role="tab" aria-selected={onglet === id} class:on={onglet === id} onclick={() => ouvrir(id)}>{nom}</button>{/each}{/snippet}
    </Tete>

    {#if onglet === 'recentes' && !profil.pseudo}
      <div class="rien"><Icone nom="compte" taille={40} /><h2>{t('Your Chess.com games', 'Tes parties Chess.com', 'Tus partidas de Chess.com')}</h2><p>{t('Enter your username once. Your last five games will be here every time you open the app.', 'Donne ton pseudo une fois. Tes cinq dernières parties seront là à chaque ouverture.', 'Escribe tu usuario una vez. Tus cinco últimas partidas estarán aquí cada vez que entres.')}</p>
        <Pseudo onvalide={enregistrer} /></div>
    {:else if onglet === 'recentes' && !cinq.length}
      <div class="rien"><Icone nom={parties.erreur ? 'attention' : 'recharger'} taille={40} /><h2>{parties.erreur ? t('No games to show', 'Aucune partie à montrer', 'No hay partidas que mostrar') : t('Looking for your games', 'Je cherche tes parties', 'Busco tus partidas')}</h2><p>{parties.erreur || t('A few seconds on Chess.com.', 'Quelques secondes sur Chess.com.', 'Unos segundos en Chess.com.')}</p>{#if parties.erreur}<Pseudo geste={t('Try again', 'Réessayer', 'Reintentar')} onvalide={enregistrer} />{/if}</div>
    {:else if onglet === 'portrait'}
      {#if portrait}
        <div class="corps">
          <div class="nombres bord haut">
            {#if portrait.precision !== null}<div><b class="gros">{portrait.precision}<small>%</small></b><span>{t('average accuracy', 'de précision moyenne', 'de precisión media')}</span></div>{/if}
            {#if portrait.punis !== null}<div><b class="gros">{portrait.punis}<small>%</small></b><span>{t('of opponents’ gifts taken', 'des cadeaux adverses pris', 'de los regalos rivales aprovechados')}</span></div>{/if}
          </div>
          <h2>{t('Your recurring mistakes', 'Les fautes qui reviennent', 'Los errores que se repiten')}</h2>
          <div class="top">
            {#each portrait.top as x}<button onclick={() => aller({ nom: 'libre', themes: leconDe(x.tag).themes })} title={t('Practice this theme', 'Travailler ce thème', 'Practicar este tema')}><b class="gros">{x.part}<small>%</small></b><span><strong>{x.titre}</strong><span class="petit doux">{leconDe(x.tag).regle}</span></span><i style="width:{(x.part / portrait.top[0].part) * 100}%"></i></button>{/each}
          </div>
        </div>
        <div class="pied"><button class="bouton fort geant" onclick={() => aller({ nom: 'libre', themes: leconDe(portrait.top[0].tag).themes })} disabled={!portrait.top.length}>{t('Practice the first one', 'Travailler la première', 'Practicar el primero')}</button></div>
      {:else}{@const n = 3 - biblio.fiches.length}<div class="rien"><Icone nom="portrait" taille={40} /><h2>{t(`${n} more ${n === 1 ? 'analysis' : 'analyses'} to go`, `Encore ${n} analyse${n > 1 ? 's' : ''}`, `${n === 1 ? 'Falta' : 'Faltan'} ${n} análisis`)}</h2><p>{t('Once you’ve analyzed three games, your recurring mistakes will show up here, along with how to work on them.', 'Après trois parties analysées, tu verras ici les fautes qui reviennent et comment les travailler.', 'Cuando hayas analizado tres partidas, verás aquí los errores que se repiten y cómo trabajarlos.')}</p></div>{/if}
    {:else}
      {#if onglet === 'recentes'}
        <div class="cinq">
          <div class="vig" role="listbox" aria-label={t('Your recent games', 'Tes dernières parties', 'Tus últimas partidas')}>
            {#each cinq as p (p.c.url)}
              {@const n = precision(ficheDe(p))}{@const u = p.g.moves[p.g.moves.length - 1].uci}
              <button role="option" aria-selected={sujet?.g.id === p.g.id} class:on={sujet?.g.id === p.g.id} disabled={!!calcul} onclick={() => poser(p)}>
                <span class="ech"><Mini fen={p.g.fens[p.g.fens.length - 1]} noirs={p.moi === 'black'} dernier={[u.slice(0, 2), u.slice(2, 4)]} /><span class="coin"><Issue issue={p.issue} /></span></span>
                <b class:pas={n === null}>{#if n !== null}{n}<small>%</small>{:else}{quandCourt(p.c.end_time)}{/if}</b>
                <span class="petit">{nomJoueur(p.lui.nom, p.g.link)}</span>
              </button>
            {/each}
          </div>
          {#if reste > 1 && !calcul}<div class="h"><span class="petit doux">{reste === cinq.length ? t('None analyzed yet.', 'Aucune n’est analysée.', 'Ninguna está analizada.') : t(`${reste} not analyzed yet.`, `${reste} ne sont pas analysées.`, `${reste} sin analizar.`)}</span><button class="lien" onclick={lot}>{reste === cinq.length ? t('Analyze all', 'Tout analyser', 'Analizar todas') : t(`Analyze these ${reste}`, `Analyser les ${reste}`, `Analizar las ${reste}`)}</button></div>{/if}
        </div>
      {:else if onglet === 'coller' && !sujet}
        <div class="corps"><div class="phrase"><p class="doux">{t('On Chess.com, open the game, then Share, PGN, and copy everything.', 'Sur Chess.com, ouvre la partie puis Partager, PGN, tout copier.', 'En Chess.com, abre la partida y luego Compartir, PGN y copia todo.')}</p></div>
          <!-- svelte-ignore a11y_autofocus -->
          <textarea class="champ" autofocus bind:value={texte} spellcheck="false" placeholder={t('Ctrl+V here', 'Ctrl+V ici', 'Ctrl+V aquí')} oninput={() => (erreur = '')} onpaste={() => setTimeout(lire)}></textarea>
          {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}</div>
        <div class="pied"><button class="bouton fort geant" disabled={!texte.trim()} onclick={lire}>{t('Open the game', 'Ouvrir la partie', 'Abrir la partida')}</button></div>
      {/if}

      {#if onglet === 'toutes'}
        <ul class="toutes">
          {#each jours as g (g.j)}
            <li class="jour">{g.j}</li>
            {#each g.l as p (p.c.url)}
              {@const n = precision(ficheDe(p))}
              <li><button class:on={sujet?.g.id === p.g.id} disabled={!!calcul} onclick={() => poser(p)} ondblclick={action}><Issue issue={p.issue} /><span class="nom"><strong>{nomJoueur(p.lui.nom, p.g.link)}</strong> <span class="doux">{p.lui.elo || ''}</span></span><span class="cad">{#if p.g.timeControl}<Icone nom={ICONE_CADENCE[p.c.time_class] ?? 'horloge'} taille={13} />{cadenceDe(p.g.timeControl)}{/if}</span><b class="gros" class:vide={n === null}>{#if n !== null}{n}<small>%</small>{:else}–{/if}</b></button></li>
            {/each}
          {/each}
          {#if vieilles.length}<li class="jour">{t('Already analyzed', 'Déjà analysées', 'Ya analizadas')}</li>{/if}
          {#each vieilles as f (f.id)}
            <li><button class:on={sujet?.g.id === f.id} disabled={!!calcul} onclick={() => poserFiche(f)} ondblclick={action}><Issue issue={issueDe(f.resultat, f.moi)} /><span class="nom"><strong>{nomJoueur(f.moi === 'white' ? f.noirs : f.blancs)}</strong><small>{f.titre}</small></span><span></span>{#if f.precision != null}<b class="gros">{Math.round(f.precision)}<small>%</small></b>{/if}</button></li>
          {/each}
          {#if !parties.liste.length && !vieilles.length && !sujet}<li class="rien"><Icone nom="parties" taille={40} /><h2>{t('Nothing here yet', 'Rien pour l’instant', 'Nada por ahora')}</h2><p>{parties.erreur || t('Your Chess.com games and your analyses will be kept here.', 'Tes parties Chess.com et tes analyses se rangeront ici.', 'Tus partidas de Chess.com y tus análisis se guardarán aquí.')}</p></li>{/if}
        </ul>
      {:else if sujet}
        {#if onglet === 'coller'}
          <div class="colle"><h3>{duo(sujet.g)}</h3><button class="bouton mini" disabled={!!calcul} onclick={() => ((sujet = null), (texte = ''))}>{t('Paste another game', 'Coller une autre partie', 'Pegar otra partida')}</button></div>
          {#if !sujet.moi}<div class="qui"><h2>{t('Which player were you?', 'Tu jouais qui ?', '¿Quién eras tú?')}</h2><div>{#each ['white', 'black'] as const as c}<button class="bouton" onclick={() => camp(c)}><span class="case-p" class:n={c === 'black'}><Piece role="king" noir={c === 'black'} /></span>{nomDe(sujet.g, c)}</button>{/each}</div></div>{/if}
        {/if}
        <div class="sous" role="tablist"><button role="tab" aria-selected={sous === 'coups'} class:on={sous === 'coups'} onclick={() => (sous = 'coups')}>{t('Moves', 'Coups', 'Jugadas')}</button><button role="tab" aria-selected={sous === 'infos'} class:on={sous === 'infos'} onclick={() => (sous = 'infos')}>{t('Info', 'Infos', 'Datos')}</button>{#if onglet === 'recentes'}<button class="rond" onclick={actualiser} disabled={parties.charge || !!calcul} class:tourne={parties.charge} aria-label={t('Refresh my games', 'Actualiser mes parties', 'Actualizar mis partidas')} title={t('Refresh my games', 'Actualiser mes parties', 'Actualizar mis partidas')}><Icone nom="recharger" taille={15} /></button>{/if}</div>
        {#if sous === 'coups'}<Coups premier={+sujet.g.fens[0].split(' ')[5]} coups={sujet.g.moves} verdicts={rapport?.plies.map((p) => p.verdict)} actuel={ici} onva={va} />
        {:else}<div class="infos">
          {#if rapport}<div class="nombres">{#each [moi, lui] as x}<div><b class="gros">{rapport[x].precision == null ? '–' : Math.round(rapport[x].precision!)}<small>%</small></b><span>{x === rapport.me ? t('your accuracy', 'ta précision', 'tu precisión') : t(`${nomDe(rapport.game, x)}’s`, `celle de ${nomDe(rapport.game, x)}`, `la de ${nomDe(rapport.game, x)}`)}</span></div>{/each}</div>{/if}
          <dl>{#each infos as [k, v]}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}</dl></div>{/if}
      {/if}

      {#if sujet}
        <div class="pied">
          {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
          {#if calcul}
            {@const n = faits.filter((x) => x !== null).length}
            <p class="etat"><strong>{calcul.n > 1 ? t(`Game ${calcul.i} of ${calcul.n}`, `Partie ${calcul.i} sur ${calcul.n}`, `Partida ${calcul.i} de ${calcul.n}`) : t('Stockfish is reviewing your game', 'Stockfish relit ta partie', 'Stockfish revisa tu partida')}</strong><span class="doux chiffres">{n} / {faits.length}</span></p>
            <span class="lecture" role="progressbar" aria-label={t('Analysis progress', 'Progression de l’analyse', 'Progreso del análisis')} aria-valuemin={0} aria-valuemax={faits.length} aria-valuenow={n}>{#each faits as w}<i class:lu={w !== null} style="--w:{w === null ? 0 : Math.max(3, Math.min(97, w))}%"></i>{/each}</span>
            <button class="bouton" onclick={stop}>{t('Stop', 'Arrêter', 'Detener')}</button>
          {:else}
            {#if rapport}<div class="nombres bord verdicts">{#each resume as [v, k, mot]}<div class:zero={!k}><b class="gros">{k}</b><span><Signe {v} taille={15} />{mot}</span></div>{/each}</div>
            {:else if !issue}<p class="etat"><strong>{t('Pick your side to start the analysis.', 'Choisis ton camp pour lancer l’analyse.', 'Elige tu bando para empezar el análisis.')}</strong></p>{/if}
            <button class="bouton fort geant" onclick={action} disabled={!sujet.moi}>{rapport ? t('View analysis', 'Voir l’analyse', 'Ver el análisis') : t('Analyze', 'Analyser', 'Analizar')}</button>
          {/if}
        </div>
      {/if}
    {/if}
  </section>
</div>

<style>
  .cinq { flex: none; }
  .h { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 18px; border-bottom: 1px solid var(--trait); }
  .h > span { flex: 1; }
  .h .lien { font-size: var(--t5); }
  .sous .rond { flex: 0 0 34px; height: 34px; margin: 1px 6px 0 2px; }
  .tourne :global(.ic) { animation: tour 0.9s linear infinite; }
  @keyframes tour { to { rotate: 1turn; } }
  /* cinq tuiles bord à bord, comme le menu des modes */
  .vig { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1px; background: var(--trait); border-bottom: 1px solid var(--trait); }
  .vig button { position: relative; min-width: 0; display: grid; padding: 10px 8px 9px; background: var(--panneau); line-height: 1.25; outline-offset: -3px; transition: background 0.12s; }
  .vig button::before { content: ''; position: absolute; inset: 0 0 auto; height: 2px; background: #fff; scale: 0 1; transform-origin: 0 0; transition: scale 0.25s var(--doux); }
  .vig button.on::before { scale: 1; }
  .vig button:hover:not(:disabled, .on) { background: #15181a; }
  .vig button.on { background: linear-gradient(#2a2f35, #171a1d); }
  .ech { position: relative; display: block; margin-bottom: 9px; }
  .coin { position: absolute; right: -4px; bottom: -5px; border-radius: 3px; box-shadow: 0 0 0 2px var(--panneau); }
  .on .coin { box-shadow: 0 0 0 2px #1f2327; }
  .vig b { font-size: 17px; font-weight: 820; font-stretch: 118%; letter-spacing: -0.03em; }
  .vig b small { font-size: 0.78em; font-weight: 400; margin-left: 1px; color: var(--texte2); }
  .vig b.pas { font-size: var(--t5); font-weight: 650; font-stretch: 100%; letter-spacing: 0; line-height: 21px; color: var(--texte2); }
  .vig .petit { font-size: 11.5px; font-weight: 600; color: var(--texte2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vig .on .petit { color: var(--texte); }

  .infos { flex: 1; min-height: 0; overflow-y: auto; }
  .infos .nombres { border-top: 0; }
  .infos .nombres span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  dl { margin: 0; }
  dl div { display: grid; grid-template-columns: 116px 1fr; gap: 12px; padding: 12px 18px; border-bottom: 1px solid var(--trait); }
  dt { color: var(--texte2); }
  dd { margin: 0; font-weight: 700; }

  .lecture { display: flex; height: 54px; background: var(--creux); }
  .lecture i { flex: 1 1 0; min-width: 0; box-shadow: inset -1px 0 0 var(--panneau); }
  .lecture .lu { background: linear-gradient(to top, #f2f4f5 var(--w), #3b4147 0); animation: lu 0.5s ease-out; }
  @keyframes lu { from { background-color: #fff; filter: brightness(2.2); } }
  .etat { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 20px; }
  /* le compte des coups, posé en haut du pied */
  .verdicts { margin-top: -13px; border-top: 0; }
  .verdicts > div { padding: 11px 6px 11px 18px; gap: 3px; }
  .verdicts .gros { font-size: 27px; }
  .verdicts span { display: flex; align-items: center; gap: 6px; font-weight: 600; white-space: nowrap; }
  .verdicts .zero .gros, .verdicts .zero :global(.signe) { opacity: 0.45; }

  .toutes { flex: 1; min-height: 0; overflow-y: auto; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .toutes .jour { position: sticky; top: 0; z-index: 1; padding: 13px 18px 7px; font-size: var(--t5); font-weight: 700; color: var(--texte2); background: linear-gradient(var(--panneau) 82%, transparent); }
  .toutes li:not(.jour, .rien) { border-bottom: 1px solid #1b1f22; }
  .toutes button { position: relative; width: 100%; min-height: 43px; display: grid; grid-template-columns: 18px minmax(0, 1fr) auto 54px; align-items: center; gap: 12px; padding: 5px 18px; outline-offset: -3px; }
  .toutes button:hover:not(.on, :disabled) { background: var(--creux); }
  .toutes button.on { background: linear-gradient(90deg, #2a2f35, #15181a); box-shadow: inset 2px 0 0 #fff; }
  .toutes .gros { justify-self: end; font-size: 20px; }
  .toutes .vide { opacity: 0.4; }
  .cad { display: flex; align-items: center; gap: 5px; font-size: var(--t5); color: var(--texte2); white-space: nowrap; }
  .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nom small { display: block; font-size: var(--t5); color: var(--texte2); overflow: hidden; text-overflow: ellipsis; }

  .rien > :global(form) { margin-top: 14px; }
  textarea { flex: 1; resize: none; min-height: 134px; }
  .colle h3 { min-width: 0; overflow-wrap: anywhere; }
  .colle .bouton { flex: none; }
  .colle { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 15px; }
  .qui { flex: none; padding: 4px 15px 15px; display: grid; gap: 10px; }
  .qui > div { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .qui .bouton { justify-content: flex-start; padding: 7px 10px 10px 7px; overflow: hidden; }

  .haut { margin-top: -17px; border-top: 0; }
  .haut .gros { font-size: 44px; }
  /* chaque faute : sa part, son nom, la règle, et un trait à sa mesure */
  .top { margin: -4px -18px -17px; border-top: 1px solid var(--trait); }
  .top button { position: relative; width: 100%; display: grid; grid-template-columns: 82px minmax(0, 1fr); align-items: center; padding: 14px 18px 15px; border-bottom: 1px solid var(--trait); outline-offset: -3px; transition: background 0.12s; }
  .top button:hover { background: var(--creux); }
  .top .gros { font-size: 33px; }
  .top span { display: grid; gap: 2px; }
  .top strong { font-size: var(--t3); }
  .top i { position: absolute; left: 0; bottom: -1px; height: 2px; background: linear-gradient(90deg, #fff, #6f7880); }
</style>
