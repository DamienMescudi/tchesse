<script lang="ts">
  // Le labo : poser une position ou en coller une, jouer les deux camps, essayer des variantes, dessiner et noter pour expliquer.
  import { onDestroy, onMount } from 'svelte';
  import { live, stopLive } from '../lib/backend';
  import { nomBot, nomJoueur } from '../lib/bots/noms';
  import { ouvertureDe } from '../lib/book';
  import { opposite, posOf, type Color } from '../lib/chess';
  import { enCours } from '../lib/duel.svelte';
  import { lireErreur } from '../lib/erreurs';
  import { evalText, winPct, type EngineLine } from '../lib/evalmath';
  import type { Fleche } from '../lib/fleches';
  import { annote, auBout, avance, COINS, couper, DEPART, entrer, estPrincipale, fenDe, garder, jeter, jouer, labo, ligneDe, lire, noeudA, ouvrirEtude, ouvrirPartie, ouvrirPosition, passants, passer, peutPasser, pgnDe, poseDe, promouvoir, ranger, recule, roquable, souciDe, va, voisine, type Pose } from '../lib/labo.svelte';
  import { pays, t } from '../lib/langue.svelte';
  import { materielDe } from '../lib/materiel';
  import { aller, nav } from '../lib/nav.svelte';
  import { son } from '../lib/son';
  import Arbre from './Arbre.svelte';
  import Icone from './Icone.svelte';
  import Jauge from './Jauge.svelte';
  import Joueur from './Joueur.svelte';
  import Lignes from './Lignes.svelte';
  import Mini from './Mini.svelte';
  import Montage from './Montage.svelte';
  import Plateau from './Plateau.svelte';
  import Tete from './Tete.svelte';

  type Onglet = 'poser' | 'explorer' | 'garde';
  let onglet = $state<Onglet>('explorer');
  let pret = $state(false);
  let cote = $state<Color>('white');
  onMount(async () => {
    await entrer();
    const v = nav.vue.nom === 'labo' ? nav.vue : null;
    if (v?.partie) ((cote = v.cote ?? 'white'), ouvrirPartie(v.partie, v.ply));
    pret = true;
  });
  onDestroy(() => {
    void stopLive();
    void ranger();
  });

  // ---------- explorer ----------
  const n = $derived(noeudA(labo.chemin));
  const mat = $derived(materielDe(n.fen, labo.e.racine.fen));
  const trait = $derived<Color>(n.fen.split(' ')[1] === 'w' ? 'white' : 'black');
  const dernier = $derived<[string, string] | null>(n.uci ? [n.uci.slice(0, 2), n.uci.slice(2, 4)] : null);
  const ouverture = $derived(ouvertureDe(ligneDe(labo.chemin).map((x) => x.fen)));
  const nomDe = (c: Color) => nomJoueur((c === 'white' ? labo.e.blancs : labo.e.noirs) ?? (c === 'white' ? 'Blancs' : 'Noirs'));
  const etat = $derived.by(() => {
    const p = posOf(n.fen), blanc = trait === 'white';
    if (p.isCheckmate()) return blanc ? t('Checkmate, Black wins', 'Échec et mat, les Noirs gagnent', 'Jaque mate, ganan las negras') : t('Checkmate, White wins', 'Échec et mat, les Blancs gagnent', 'Jaque mate, ganan las blancas');
    if (p.isEnd()) return t('Draw', 'Partie nulle', 'Tablas');
    return blanc ? t('White to move', 'Aux Blancs de jouer', 'Juegan las blancas') : t('Black to move', 'Aux Noirs de jouer', 'Juegan las negras');
  });
  function coup(uci: string) {
    const san = jouer(uci);
    if (san) son.coup(san);
  }
  function suivant() {
    if (!n.suite.length) return;
    avance();
    if (n.uci) son.coup(n.san);
  }
  const COULEURS = $derived<[Fleche['ton'], string][]>([['toi', t('Amber', 'Ambre', 'Ámbar')], ['bien', t('Green', 'Vert', 'Verde')], ['mal', t('Red', 'Rouge', 'Rojo')], ['bleu', t('Blue', 'Bleu', 'Azul')]]);
  let pinceau = $state<Fleche['ton']>('toi');

  // Stockfish, seulement si on le demande
  let moteur = $state(false);
  let direct = $state.raw<{ fen: string; depth: number; lines: EngineLine[] } | null>(null);
  let panne = $state('');
  $effect(() => {
    const f = n.fen;
    if (!moteur || onglet !== 'explorer' || posOf(f).isEnd()) return void stopLive();
    const h = setTimeout(() => live(f, (u) => (direct = { fen: f, ...u })).then(() => (panne = ''), (e) => (panne = lireErreur(e))), 90);
    return () => clearTimeout(h);
  });
  const lignes = $derived(moteur && direct?.fen === n.fen ? direct : null);
  // en attendant la nouvelle évaluation, la barre garde la précédente
  let jauge = $state.raw({ w: 50, t: '' });
  $effect(() => {
    const l = lignes?.lines[0];
    if (l) jauge = { w: trait === 'white' ? winPct(l) : 100 - winPct(l), t: evalText(l, trait === 'white') };
    else if (posOf(n.fen).isCheckmate()) jauge = trait === 'white' ? { w: 0, t: '0-1' } : { w: 100, t: '1-0' };
  });
  // sur une position qu'on a dessinée, seules les flèches du joueur restent : le coup de Stockfish se lit à droite
  const fleches = $derived<Fleche[]>(lignes?.lines[0] && !n.dessins.length ? [{ de: lignes.lines[0].pv[0].slice(0, 2), vers: lignes.lines[0].pv[0].slice(2, 4), ton: 'bien' }] : []);

  // jouer d'ici contre un bot : s'il y a déjà une partie en cours, on prévient avant de la laisser tomber
  let autre = $state('');
  async function defier() {
    const d = await enCours();
    if (d && !autre) return void (autre = nomBot(d.bot));
    aller({ nom: 'jouer', depart: n.fen });
  }
  $effect(() => {
    void labo.chemin;
    autre = '';
  });

  // ---------- poser les pièces ----------
  let pose = $state.raw<Pose>(DEPART);
  let avant = $state.raw<Pose[]>([]);
  let texte = $state('');
  let avis = $state('');
  let rate = $state(false);
  const fen = $derived(fenDe(pose));
  const souci = $derived(souciDe(pose));
  const change = $derived(fen.split(' ').slice(0, 4).join() !== n.fen.split(' ').slice(0, 4).join());
  function poser(p: Partial<Pose>) {
    const q = { ...pose, ...p };
    if (JSON.stringify(q) === JSON.stringify(pose)) return;
    avant = [...avant.slice(-60), pose];
    pose = q;
  }
  const annuler = () => {
    if (avant.length) ((pose = avant.at(-1)!), (avant = avant.slice(0, -1)));
  };
  function ouvrir(o: Onglet) {
    if (o === 'poser' && onglet !== 'poser') {
      pose = poseDe(n.fen);
      avant = [];
    }
    avis = '';
    rate = false;
    nom = labo.e.nom;
    onglet = o;
  }
  function explorer() {
    if (souci) return;
    if (change) ouvrirPosition(fen);
    ouvrir('explorer');
  }
  function charger() {
    try {
      const r = lire(texte);
      if (r.pose) return poser(r.pose);
      texte = '';
      ouvrir('explorer');
      if (r.coupe) avis = t(`I stopped at “${r.coupe}”: that move isn’t possible there.`, `Je me suis arrêté à « ${r.coupe} » : ce coup est impossible à cet endroit.`, `Me he parado en «${r.coupe}»: esa jugada es imposible ahí.`);
    } catch (e) {
      rate = true;
      avis = lireErreur(e);
    }
  }
  const ROQUES = $derived<[keyof typeof COINS, string][]>([['K', t('White, short', 'Blancs, petit', 'Blancas, corto')], ['Q', t('White, long', 'Blancs, grand', 'Blancas, largo')], ['k', t('Black, short', 'Noirs, petit', 'Negras, corto')], ['q', t('Black, long', 'Noirs, grand', 'Negras, largo')]]);

  // ---------- enregistrer ----------
  let nom = $state('');
  let copie = $state('');
  async function copier(quoi: 'fen' | 'pgn') {
    await navigator.clipboard.writeText(quoi === 'fen' ? n.fen : pgnDe(labo.e));
    copie = quoi;
    setTimeout(() => (copie = ''), 1800);
  }
  const gardee = $derived(labo.gardees.some((g) => g.id === labo.e.id));
  let jete = $state('');

  function touche(e: KeyboardEvent) {
    if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
    if (onglet === 'poser') {
      if (!((e.ctrlKey || e.metaKey) && e.key === 'z')) return;
      annuler();
    } else if (onglet === 'explorer') {
      const f = { ArrowRight: suivant, ArrowLeft: recule, ArrowUp: () => voisine(-1), ArrowDown: () => voisine(1), Home: () => va([]), End: auBout, Delete: couper }[e.key];
      if (!f) return;
      f();
    } else return;
    e.preventDefault();
  }
  const ONGLETS = $derived<[Onglet, string][]>([['poser', t('Set up', 'Placer', 'Colocar')], ['explorer', t('Explore', 'Explorer', 'Explorar')], ['garde', t('Saved', 'Enregistrées', 'Guardadas')]]);
</script>

<svelte:window onkeydown={touche} />
{#if pret}
<div class="scene">
  <section class="jeu">
    {#if onglet === 'poser'}
      <Montage plateau={pose.plateau} orientation={cote} onpose={(plateau) => poser({ plateau })} />
    {:else}
      <Joueur nom={nomDe(opposite(cote))} noir={cote === 'white'} materiel={mat[opposite(cote)]} />
      {#if moteur}<Jauge blancs={jauge.w} texte={jauge.t} inverse={cote === 'black'} />{/if}
      <div class="pl"><Plateau fen={n.fen} orientation={cote} jouable="both" {dernier} {fleches} oncoup={coup} vitesse={180} {pinceau} traces={n.dessins} ontraces={(f) => annote({ dessins: f })} /></div>
      <Joueur nom={nomDe(cote)} noir={cote === 'black'} materiel={mat[cote]} />
    {/if}
  </section>

  <section class="panneau">
    <Tete nom={t('Lab', 'Labo', 'Laboratorio')} piece="dame" retour={null}>
      {onglet === 'poser' ? t('Build any position', 'Construis ta position', 'Construye tu posición') : ouverture && labo.chemin.length ? ouverture.nom : etat}
      {#snippet onglets()}{#each ONGLETS as [id, dit]}<button role="tab" aria-selected={onglet === id} class:on={onglet === id} onclick={() => ouvrir(id)}>{dit}</button>{/each}{/snippet}
    </Tete>

    {#if onglet === 'explorer'}
      <div class="corps plat">
        {#if avis}<p class="erreur marge" role="alert">{avis}</p>{/if}
        {#if labo.e.racine.suite.length || labo.e.racine.note}<Arbre racine={labo.e.racine} chemin={labo.chemin} onva={va} />
        {:else}<p class="doux marge">{t('Play the moves for both sides on the board. Go back and play something else: a variation appears.', 'Joue les coups des deux camps sur l’échiquier. Reviens en arrière et joue autre chose : une variante se crée.', 'Haz en el tablero las jugadas de los dos bandos. Vuelve atrás y juega otra cosa: aparece una variante.')}</p>{/if}
      </div>
      <div class="expli">
        <textarea class="champ" rows="2" value={n.note} oninput={(e) => annote({ note: e.currentTarget.value })} aria-label={t('Note on this position', 'Note sur cette position', 'Nota sobre esta posición')} placeholder={t('A note on this position', 'Une note sur cette position', 'Una nota sobre esta posición')}></textarea>
        <div class="gestes">
          <button class="bouton mini" disabled={!peutPasser(n.fen)} onclick={passer} title={t('The other side plays, to show a threat', 'L’autre camp joue, pour montrer une menace', 'Juega el otro bando, para mostrar una amenaza')}>{t('Skip turn', 'Passer le tour', 'Pasar el turno')}</button>
          {#if !estPrincipale(labo.chemin)}<button class="bouton mini" onclick={promouvoir}>{t('Make main line', 'Mettre en premier', 'Línea principal')}</button>{/if}
          {#if labo.chemin.length}<button class="bouton mini" onclick={couper}>{t('Delete from here', 'Effacer d’ici', 'Borrar desde aquí')}</button>{/if}
        </div>
        <div class="dessin" title={t('Right-click and drag for an arrow, right-click a square to mark it', 'Clic droit et glisse pour une flèche, clic droit sur une case pour la marquer', 'Clic derecho y arrastra para una flecha, clic derecho en una casilla para marcarla')}>
          <span class="petit doux">{t('Right-click to draw', 'Clic droit pour dessiner', 'Clic derecho para dibujar')}</span>
          <span class="tons" role="radiogroup" aria-label={t('Drawing color', 'Couleur du dessin', 'Color del dibujo')}>{#each COULEURS as [k, dit]}<button role="radio" class="ton {k}" class:on={pinceau === k} aria-checked={pinceau === k} aria-label={dit} title={dit} onclick={() => (pinceau = k)}></button>{/each}</span>
          {#if n.dessins.length}<button class="lien petit" onclick={() => annote({ dessins: [] })}>{t('Clear', 'Effacer', 'Borrar')}</button>{/if}
        </div>
      </div>
      <div class="rang">
        <button class="bascule" role="switch" aria-checked={moteur} onclick={() => (moteur = !moteur)}><i></i>{t('Live Stockfish', 'Stockfish en direct', 'Stockfish en directo')}</button>
        {#if lignes}<span class="petit doux chiffres">{t('Depth', 'Profondeur', 'Profundidad')} {lignes.depth}</span>{/if}
      </div>
      {#if moteur}<div class="vivant">{#if panne}<p class="erreur" role="alert">{panne}</p>{:else if lignes}<Lignes fen={lignes.fen} lines={lignes.lines} onjouer={coup} />{:else}<p class="petit doux">{posOf(n.fen).isEnd() ? t('The game is over.', 'La partie est finie.', 'La partida ha terminado.') : t('Stockfish is thinking…', 'Stockfish réfléchit…', 'Stockfish está pensando…')}</p>{/if}</div>{/if}
      <div class="pied">
        {#if autre}<p class="petit doux" role="alert">{t(`You have a game in progress against ${autre}. It will be dropped.`, `Tu as une partie en cours contre ${autre}. Elle sera abandonnée.`, `Tienes una partida en curso contra ${autre}. Se perderá.`)}</p>{/if}
        <div class="nav">
          <button class="bouton" onclick={() => va([])} disabled={!labo.chemin.length} aria-label={t('Start', 'Début', 'Inicio')} title={t('Start', 'Début', 'Inicio')}><Icone nom="debut" taille={17} /></button>
          <button class="bouton" onclick={recule} disabled={!labo.chemin.length} aria-label={t('Previous move', 'Coup précédent', 'Jugada anterior')} title={t('Previous move', 'Coup précédent', 'Jugada anterior')}><Icone nom="gauche" taille={17} /></button>
          <button class="bouton fort geant" disabled={posOf(n.fen).isEnd()} onclick={defier}>{autre ? t('Play anyway', 'Jouer quand même', 'Jugar de todos modos') : t('Play from here', 'Jouer d’ici', 'Jugar desde aquí')}</button>
          <button class="bouton" onclick={suivant} disabled={!n.suite.length} aria-label={t('Next move', 'Coup suivant', 'Jugada siguiente')} title={t('Next move', 'Coup suivant', 'Jugada siguiente')}><Icone nom="droite" taille={17} /></button>
          <button class="bouton" onclick={() => (cote = opposite(cote))} aria-label={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')} title={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')}><Icone nom="tourner" taille={17} /></button>
        </div>
      </div>
    {:else if onglet === 'poser'}
      <div class="corps">
        <div class="bloc">
          <div class="trois"><button class="bouton" onclick={() => poser(DEPART)}>{t('Starting position', 'Position de départ', 'Posición inicial')}</button><button class="bouton" onclick={() => poser({ plateau: '8/8/8/8/8/8/8/8' })}>{t('Empty', 'Vider', 'Vaciar')}</button><button class="bouton" disabled={!avant.length} onclick={annuler}>{t('Undo', 'Annuler', 'Deshacer')}</button></div>
          <p class="petit doux">{t('Drag the pieces onto the board, or pick one and click the squares. Right-click removes a piece.', 'Glisse les pièces sur l’échiquier, ou choisis-en une et clique les cases. Un clic droit enlève une pièce.', 'Arrastra las piezas al tablero, o elige una y haz clic en las casillas. El clic derecho quita una pieza.')}</p>
        </div>
        <div class="bloc"><h3>{t('Who plays?', 'À qui de jouer ?', '¿A quién le toca?')}</h3><div class="segments" role="radiogroup" aria-label={t('Side to move', 'Camp au trait', 'Bando que juega')}>{#each [['white', t('White', 'Blancs', 'Blancas')], ['black', t('Black', 'Noirs', 'Negras')]] as const as [k, dit]}<button role="radio" aria-checked={pose.trait === k} class:on={pose.trait === k} onclick={() => poser({ trait: k })}>{dit}</button>{/each}</div></div>
        <div class="bloc"><h3>{t('Castling still allowed', 'Roques encore permis', 'Enroques aún posibles')}</h3><div class="roques">{#each ROQUES as [k, dit]}{@const peut = roquable(pose, k)}<button class="bouton" role="checkbox" aria-checked={peut && pose.roques[k]} class:on={peut && pose.roques[k]} disabled={!peut} onclick={() => poser({ roques: { ...pose.roques, [k]: !pose.roques[k] } })}>{#if peut && pose.roques[k]}<Icone nom="check" taille={14} />{/if}{dit}</button>{/each}</div></div>
        {#if passants(pose).length}<div class="bloc"><h3>{t('En passant possible on', 'Prise en passant possible en', 'Captura al paso posible en')}</h3><div class="segments" role="radiogroup" aria-label={t('En passant', 'Prise en passant', 'Captura al paso')}>{#each ['', ...passants(pose)] as c}{@const on = c === '' ? !passants(pose).includes(pose.passant) : pose.passant === c}<button role="radio" aria-checked={on} class:on onclick={() => poser({ passant: c })}>{c || t('No', 'Non', 'No')}</button>{/each}</div></div>{/if}
        <div class="bloc"><h3>{t('Or paste a position or a game', 'Ou colle une position ou une partie', 'O pega una posición o una partida')}</h3>
          <textarea class="champ" rows="3" bind:value={texte} placeholder={t('FEN or PGN', 'FEN ou PGN', 'FEN o PGN')} aria-label={t('Position or game to open', 'Position ou partie à ouvrir', 'Posición o partida que abrir')} oninput={() => ((rate = false), (avis = ''))}></textarea>
          {#if rate}<p class="erreur" role="alert">{avis}</p>{/if}
          <button class="bouton seul" disabled={!texte.trim()} onclick={charger}>{t('Open', 'Ouvrir', 'Abrir')}</button></div>
      </div>
      <div class="pied">
        {#if souci}<p class="erreur" role="status">{souci}</p>{/if}
        <div class="nav deux"><button class="bouton fort geant" disabled={!!souci} onclick={explorer}>{t('Explore this position', 'Explorer cette position', 'Explorar esta posición')}</button><button class="bouton" onclick={() => (cote = opposite(cote))} aria-label={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')} title={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')}><Icone nom="tourner" taille={17} /></button></div>
      </div>
    {:else}
      <div class="corps">
        <form class="bloc" onsubmit={(e) => (e.preventDefault(), garder(nom), (nom = labo.e.nom))}>
          <h3>{gardee ? t('This one is saved', 'Celle-ci est enregistrée', 'Esta ya está guardada') : t('Save what’s on the board', 'Enregistrer ce qui est sur l’échiquier', 'Guardar lo que hay en el tablero')}</h3>
          <div class="ligne"><input class="champ" bind:value={nom} maxlength="60" placeholder={t('A name', 'Un nom', 'Un nombre')} aria-label={t('Name', 'Nom', 'Nombre')} /><button class="bouton fort">{gardee ? t('Rename', 'Renommer', 'Renombrar') : t('Save', 'Enregistrer', 'Guardar')}</button></div>
          <div class="deux"><button type="button" class="bouton" onclick={() => copier('fen')} title={t('The position on the board', 'La position qui est sur l’échiquier', 'La posición que está en el tablero')}><Icone nom={copie === 'fen' ? 'check' : 'copier'} taille={16} />{copie === 'fen' ? t('Copied', 'Copiée', 'Copiada') : t('Copy FEN', 'Copier FEN', 'Copiar FEN')}</button><button type="button" class="bouton" onclick={() => copier('pgn')} title={t('All the moves, with variations, notes and arrows', 'Tous les coups, avec les variantes, les notes et les flèches', 'Todas las jugadas, con las variantes, las notas y las flechas')}><Icone nom={copie === 'pgn' ? 'check' : 'copier'} taille={16} />{copie === 'pgn' ? t('Copied', 'Copié', 'Copiado') : t('Copy PGN', 'Copier PGN', 'Copiar PGN')}</button></div>
        </form>
        {#if labo.gardees.length}
          <ul class="liste">
            {#each labo.gardees as g (g.id)}
              <li class:on={g.id === labo.e.id}>
                <button class="ouvre" onclick={() => (ouvrirEtude(g.id), ouvrir('explorer'))}><span class="vue"><Mini fen={g.racine.fen} /></span><span class="quoi"><strong>{g.nom}</strong><span class="petit doux">{new Date(g.jour).toLocaleDateString(pays(), { day: 'numeric', month: 'long' })}</span></span></button>
                {#if jete === g.id}<button class="bouton mini danger" onclick={() => (jeter(g.id), (jete = ''))} onblur={() => (jete = '')} {@attach (el) => el.focus()}>{t('Delete', 'Supprimer', 'Eliminar')}</button>{:else}<button class="rond" onclick={() => (jete = g.id)} aria-label={t(`Delete ${g.nom}`, `Supprimer ${g.nom}`, `Eliminar ${g.nom}`)} title={t('Delete', 'Supprimer', 'Eliminar')}><Icone nom="effacer" taille={17} /></button>{/if}
              </li>
            {/each}
          </ul>
        {:else}<p class="doux">{t('Nothing saved yet. Your variations, notes and arrows are kept with the position.', 'Rien d’enregistré pour l’instant. Les variantes, les notes et les flèches se gardent avec la position.', 'Aún no hay nada guardado. Las variantes, las notas y las flechas se guardan con la posición.')}</p>{/if}
      </div>
    {/if}
  </section>
</div>
{/if}

<style>
  .plat { padding: 8px 0; gap: 0; }
  .marge { margin: 9px 18px; }
  .expli { flex: none; display: grid; gap: 9px; padding: 11px 18px; border-top: 1px solid var(--trait); }
  textarea { width: 100%; resize: none; line-height: 1.4; padding: 8px 11px; }
  .gestes { display: flex; flex-wrap: wrap; gap: 6px; }
  .dessin { display: flex; align-items: center; gap: 12px; min-height: 24px; }
  .tons { display: flex; gap: 4px; }
  .ton { width: 24px; height: 24px; border-radius: 3px; display: grid; place-items: center; }
  .ton::after { content: ''; width: 14px; height: 14px; border-radius: 50%; background: var(--c); }
  .ton:hover { background: var(--creux2); }
  .ton.on { box-shadow: inset 0 0 0 2px var(--prim); }
  .toi { --c: #dda63a; } .bien { --c: #46b878; } .mal { --c: #e0604e; } .bleu { --c: #4f9be0; }
  .dessin .lien { margin-left: auto; }
  .nav { display: grid; grid-template-columns: 42px 42px 1fr 42px 42px; gap: 7px; }
  .nav .bouton { padding: 0 0 4px; }
  .nav.deux { grid-template-columns: 1fr 42px; }

  .bloc { display: grid; grid-template-columns: minmax(0, 1fr); gap: 9px; }
  .bloc h3 { font-size: var(--t3); }
  .trois { display: grid; grid-template-columns: auto 1fr 1fr; gap: 7px; }
  .trois .bouton { padding-inline: 10px; white-space: nowrap; }
  .roques { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .roques .bouton { color: var(--texte2); }
  .roques .on { color: var(--texte); background: var(--choisi); box-shadow: inset 0 0 0 2px var(--prim); }
  .seul { justify-self: start; min-width: 130px; }

  .ligne { display: flex; gap: 7px; }
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .liste { list-style: none; margin: 0 -18px; padding: 0; border-top: 1px solid var(--trait); }
  .liste li { display: flex; align-items: center; gap: 8px; padding-right: 14px; border-bottom: 1px solid var(--trait); }
  .liste .on { background: var(--creux); }
  .ouvre { flex: 1; min-width: 0; display: flex; align-items: center; gap: 13px; padding: 10px 0 10px 18px; outline-offset: -3px; }
  .ouvre:hover strong { text-decoration: underline; text-underline-offset: 4px; }
  .vue { flex: none; width: 62px; }
  .quoi { display: grid; gap: 2px; min-width: 0; }
  .quoi strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .danger { background: var(--rouge); color: #fff; }
  .danger:hover:not(:disabled) { background: #ea5540; }
</style>
