<script lang="ts">
  // Sur mesure : mes dix dernières parties, mes erreurs, et pour chacune un puzzle qui demande la même idée.
  import { onDestroy, onMount } from 'svelte';
  import type { Fleche } from '../lib/fleches';
  import type { Color } from '../lib/chess';
  import { lireErreur } from '../lib/erreurs';
  import { profil } from '../lib/etat.svelte';
  import { nomJoueur } from '../lib/bots/noms';
  import { rang, t } from '../lib/langue.svelte';
  import { MOTIFS, type Erreur, type Motif } from '../lib/mesure';
  import { arreterLecture, chargerSerie, commencer, erreurs, etapeSuivante, lireParties, mesure, quitterSerie, repondre } from '../lib/mesure.svelte';
  import { aller } from '../lib/nav.svelte';
  import { OBJET_MOTIF } from '../lib/objets3d';
  import { lireRapport } from '../lib/rapports';
  import Affiche from './Affiche.svelte';
  import Bilan from './Bilan.svelte';
  import Choix from './Choix.svelte';
  import Icone from './Icone.svelte';
  import Joker from './Joker.svelte';
  import Pseudo from './Pseudo.svelte';
  import Mini from './Mini.svelte';
  import Plateau from './Plateau.svelte';
  import Resoudre from './Resoudre.svelte';
  import San from './San.svelte';
  import Tete from './Tete.svelte';
  import Trait from './Trait.svelte';

  let vue = $state<'attente' | 'accueil' | 'jeu' | 'fin'>('attente');
  let choisi = $state<Motif | null>(null);
  let exemple = $state(0);
  let compose = $state(false);
  let souci = $state('');
  let fini = $state<null | { ok: boolean; delta: number }>(null);
  /** erreurs déjà faites sur ce puzzle, quand on continue à chercher : la première seule compte */
  let rate = $state<null | { n: number; san: string; delta: number }>(null);
  let aide = $state(false);
  let camp = $state<Color>('white');
  let resoudre = $state<ReturnType<typeof Resoudre>>();
  let cote = $state<HTMLElement>();

  onMount(async () => {
    await chargerSerie();
    if (mesure.serie) return void (vue = 'jeu');
    vue = 'accueil';
    void lireParties();
  });
  onDestroy(() => {
    arreterLecture();
    if (mesure.serie && mesure.serie.i >= mesure.serie.etapes.length) quitterSerie();
  });

  // ---------- mes erreurs ----------
  const toutes = $derived(erreurs());
  const groupes = $derived.by(() => {
    const m = new Map<Motif, Erreur[]>();
    for (const e of toutes) m.set(e.motif, [...(m.get(e.motif) ?? []), e]);
    return [...m].map(([motif, l]) => ({ motif, l, poids: l.reduce((s, e) => s + e.cout, 0) })).sort((a, b) => b.l.length - a.l.length || b.poids - a.poids);
  });
  const vues = $derived(choisi ? (groupes.find((g) => g.motif === choisi)?.l ?? toutes) : toutes);
  const ex = $derived<Erreur | undefined>(vues[((exemple % vues.length) + vues.length) % vues.length]);
  const fleches = $derived<Fleche[]>(ex ? [{ de: ex.joue.slice(0, 2), vers: ex.joue.slice(2, 4), ton: 'mal' }, { de: ex.bon.slice(0, 2), vers: ex.bon.slice(2, 4), ton: 'bien' }] : []);
  /** « Tu avais un mat en 3 » */
  const dire = (e: Erreur) => {
    const m = MOTIFS[e.motif][e.permis ? 'permis' : 'rate'];
    if (!e.mat) return m;
    const mat = e.motif === 'mat';
    return t(mat ? `You ${e.permis ? 'allowed' : 'had'} mate in ${e.mat}` : m, `${m} en ${e.mat}`, mat ? `${e.permis ? 'Permitiste' : 'Tenías'} mate en ${e.mat}` : m);
  };
  const quel = (e: Erreur) => {
    const n = Math.floor(e.ply / 2) + 1;
    return t(`move ${n}`, `${rang(n)} coup`, `jugada ${n}`);
  };
  const nomDe = (e: Erreur) => nomJoueur(e.contre, e.lien);
  const contre = (e: Erreur) => t(`Against ${nomDe(e)}, ${quel(e)}`, `Contre ${nomDe(e)}, ${quel(e)}`, `Contra ${nomDe(e)}, ${quel(e)}`);
  const fallait = $derived(t('Best was', 'Il fallait', 'Lo mejor era'));
  const nouvelle = $derived(t('New set', 'Nouvelle série', 'Nueva serie'));
  const reessayer = $derived(t('Try again', 'Réessayer', 'Reintentar'));
  const sur = (a: number, b: number) => t(`${a} of ${b}`, `${a} sur ${b}`, `${a} de ${b}`);
  const s = (n: number) => (n > 1 ? 's' : '');
  function choisir(m: Motif | null) {
    choisi = m;
    exemple = 0;
  }
  async function revoir(e: Erreur) {
    const r = await lireRapport(e.partie);
    if (r) aller({ nom: 'rapport', rapport: r, ply: e.ply });
  }

  // ---------- la série ----------
  const serie = $derived(mesure.serie);
  const etape = $derived(serie?.etapes[serie.i]);
  const bons = $derived(serie?.etapes.filter((x) => x.ok).length ?? 0);
  async function lancer(motif: Motif | null = choisi) {
    if (compose || !toutes.length) return;
    compose = true;
    souci = '';
    try {
      await commencer(motif);
      poser();
    } catch (e) {
      souci = lireErreur(e);
    }
    compose = false;
  }
  function poser() {
    fini = null;
    rate = null;
    aide = false;
    vue = 'jeu';
    cote?.scrollTo({ top: 0 });
  }
  function fin(ok: boolean) {
    const delta = rate ? rate.delta : repondre(ok, !aide);
    fini = { ok, delta };
    cote?.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function erreur(san: string) {
    if (rate) return void (rate = { ...rate, n: rate.n + 1, san });
    rate = { n: 1, san, delta: repondre(false, !aide) };
  }
  function suivant() {
    etapeSuivante();
    if (mesure.serie!.i < mesure.serie!.etapes.length) return poser();
    vue = 'fin';
    void lireParties(); // de nouvelles parties ont pu arriver pendant la série
  }
  function abandonner() {
    quitterSerie();
    vue = 'accueil';
    void lireParties();
  }
  /** le bilan de la série, type par type */
  const bilan = $derived.by(() => {
    const m = new Map<Motif, (boolean | undefined)[]>();
    for (const x of serie?.etapes ?? []) m.set(x.e.motif, [...(m.get(x.e.motif) ?? []), x.ok]);
    return [...m].sort((a, b) => b[1].length - a[1].length);
  });
  function touche(e: KeyboardEvent) {
    if (['BUTTON', 'INPUT'].includes((e.target as HTMLElement).tagName)) return;
    if (vue === 'accueil' && ex && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return void (exemple += e.key === 'ArrowRight' ? 1 : -1);
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (vue === 'jeu' && fini) suivant();
    else if (vue === 'accueil' || vue === 'fin') void lancer(vue === 'fin' ? null : choisi);
  }
</script>

<svelte:window onkeydown={touche} />
{#snippet points()}
  <div class="tuiles pousse">{#each bilan as [m, l], i}<div class:large={bilan.length % 2 && i === bilan.length - 1}><Choix art={OBJET_MOTIF[m]} nom={MOTIFS[m].nom} nb={l.filter(Boolean).length} sur={l.length} /></div>{/each}</div>
{/snippet}
<div class="scene">
  <section class="jeu" class:plein={vue === 'fin' || (vue !== 'jeu' && !ex && !mesure.ici)}>
    {#if vue === 'jeu' && serie && etape}
      <div class="bande"><strong>{t('Puzzle', 'Puzzle', 'Problema')} {sur(serie.i + 1, serie.etapes.length)}</strong><span class="serie">{#each serie.etapes as x, i}<i class:f={x.ok} class:x={x.ok === false} class:ici={i === serie.i && x.ok === undefined}></i>{/each}</span></div>
      <div class="pl">{#key etape.p.id}<Resoudre bind:this={resoudre} puzzle={etape.p} insister={!profil.libre.reponse} onfin={fin} onrate={erreur} onpret={(c) => (camp = c)} />{/key}</div>
      <Trait {camp} texte={fini ? t('Final position', 'Position finale', 'Posición final') : undefined} />
    {:else if vue === 'fin' && serie}<Affiche piece="pion" effet="grain" mot={sur(bons, serie.etapes.length)} dit={nouvelle} onclick={() => lancer(null)} />
    {:else if ex}
      <div class="bande"><strong class="ch">{contre(ex)}</strong><button class="lien" onclick={() => revoir(ex)}>{t('See the game', 'Voir la partie', 'Ver la partida')}</button></div>
      <div class="pl"><Plateau fen={ex.fen} orientation={ex.moi} {fleches} vitesse={0} /></div>
      <div class="bande"><span class="ch">{dire(ex)}. {fallait} <span class="puce"><San san={ex.bonSan} /></span></span>
        {#if vues.length > 1}<span class="nav"><button class="rond" onclick={() => exemple--} aria-label={t('Previous mistake', 'Erreur précédente', 'Error anterior')}><Icone nom="gauche" taille={18} /></button><span class="chiffres">{((exemple % vues.length) + vues.length) % vues.length + 1} / {vues.length}</span><button class="rond" onclick={() => exemple++} aria-label={t('Next mistake', 'Erreur suivante', 'Error siguiente')}><Icone nom="droite" taille={18} /></button></span>{/if}</div>
    {:else if mesure.ici}
      <div class="bande"><strong class="ch">{t(`Stockfish is reading your game against ${mesure.ici.contre}`, `Stockfish lit ta partie contre ${mesure.ici.contre}`, `Stockfish está leyendo tu partida contra ${mesure.ici.contre}`)}</strong></div>
      <div class="pl"><Plateau fen={mesure.ici.fen} vitesse={0} /></div>
    {:else if vue === 'accueil'}<Affiche piece="pion" effet="grain" mot={t('Tailored', 'Sur mesure', 'A medida')} />{/if}
  </section>

  <section class="panneau">
    <Tete nom={t('Tailored', 'Sur mesure', 'A medida')} piece="pion">{#if vue === 'jeu' && serie}{t(`${bons} solved`, `${bons} réussi${s(bons)}`, `${bons} resuelto${bons === 1 ? '' : 's'}`)}{:else if mesure.total}{@const n = mesure.total}{t(n > 1 ? `Last ${n} games` : 'Last game', `${n} dernière${s(n)} partie${s(n)}`, n > 1 ? `Últimas ${n} partidas` : 'Última partida')}{/if}</Tete>
    <div class="corps" bind:this={cote}>
      {#if vue === 'jeu' && etape}
        {#if fini}
          <Bilan puzzle={etape.p} ok={fini.ok} delta={fini.delta} titre={fini.ok && rate ? t(`Solved on the ${rang(rate.n + 1)} try`, `Trouvé au ${rang(rate.n + 1)} essai`, `Resuelto al ${rang(rate.n + 1)} intento`) : undefined} theme={etape.e.themes.find((x) => etape!.p.themes.includes(x))} />
          <div class="mienne"><h3>{t('In your game', 'Dans ta partie', 'En tu partida')}</h3>
            <div><Mini fen={etape.e.fen} noirs={etape.e.moi === 'black'} dernier={[etape.e.joue.slice(0, 2), etape.e.joue.slice(2, 4)]} />
              <p><strong>{dire(etape.e)}.</strong><span class="doux">{contre(etape.e)}</span><span>{t('Played', 'Joué', 'Jugaste')} <span class="puce"><San san={etape.e.joueSan} /></span></span><span>{fallait} <span class="puce"><San san={etape.e.bonSan} /></span></span></p></div>
            <button class="lien" onclick={() => revoir(etape!.e)}>{t('Review this moment', 'Revoir ce moment', 'Ver ese momento')}</button></div>
        {:else}
          <div class="compte"><b class="gros">{serie!.i + 1}<small>/{serie!.etapes.length}</small></b>
            {#if rate}<p role="status"><strong class="faux">{t('It’s not', 'Ce n’est pas', 'No es')} <San san={rate.san} /></strong>{t('Keep looking, as long as you like.', 'Cherche encore, autant que tu veux.', 'Sigue buscando, todo lo que quieras.')}</p>
            {:else}<p><strong>{t('Find the best move', 'Trouve le meilleur coup', 'Busca la mejor jugada')}</strong>{aide ? t('With a hint, your rating won’t change.', 'Avec un indice, ton niveau ne bouge pas.', 'Con una pista, tu nivel no cambia.') : t(`You missed the same idea against ${nomDe(etape.e)}.`, `La même idée t’a échappé contre ${nomDe(etape.e)}.`, `Se te escapó la misma idea contra ${nomDe(etape.e)}.`)}</p>{/if}</div>
        {/if}
        {#if !fini}{@render points()}{/if}
      {:else if vue === 'fin' && serie}
        <div class="phrase"><h2>{bons === serie.etapes.length ? t('Flawless', 'Sans faute', 'Sin fallos') : t('Set complete', 'Série terminée', 'Serie terminada')}</h2><p class="doux">{bons === serie.etapes.length ? t('You know how to spot these mistakes now.', 'Ces erreurs-là, tu sais les voir.', 'Estos errores ya sabes verlos.') : t('The puzzles you missed are waiting in Revenge.', 'Les puzzles ratés t’attendent dans Revanche.', 'Los problemas fallados te esperan en Revancha.')}</p></div>
        {@render points()}
      {:else if vue === 'accueil'}
        {#if (!profil.pseudo || mesure.erreur) && !mesure.total}
          <div class="phrase"><h2>{t('Your Chess.com username', 'Ton pseudo Chess.com', 'Tu usuario de Chess.com')}</h2><p class="doux">{t('It’s used to read your latest games.', 'Il sert à lire tes dernières parties.', 'Sirve para leer tus últimas partidas.')}</p></div>
          <Pseudo geste={mesure.erreur ? reessayer : undefined} onvalide={() => void lireParties()} />
        {:else}
          {#if toutes.length}<div class="compte"><b class="gros">{toutes.length}</b><p><strong>{t(`mistake${s(toutes.length)} to work on`, `erreur${s(toutes.length)} à travailler`, `${toutes.length > 1 ? 'errores' : 'error'} por trabajar`)}</strong>{t('One puzzle for each, with the same idea.', 'Un puzzle pour chacune, avec la même idée.', 'Un problema para cada uno, con la misma idea.')}</p></div>
          {:else}<div class="phrase"><h2>{mesure.etat === 'lit' ? t('Reading your games', 'Je lis tes parties', 'Leyendo tus partidas') : t('Nothing to fix', 'Rien à corriger', 'Nada que corregir')}</h2><p class="doux">{mesure.etat === 'lit' ? t('Your mistakes show up here as soon as Stockfish finds them.', 'Tes erreurs s’affichent ici dès que Stockfish en trouve.', 'Tus errores aparecen aquí en cuanto Stockfish los encuentra.') : t('No clear mistakes in your latest games. Come back once you’ve played a few more.', 'Aucune erreur nette dans tes dernières parties. Reviens après en avoir joué d’autres.', 'Ningún error claro en tus últimas partidas. Vuelve cuando hayas jugado alguna más.')}</p></div>{/if}
          {#if mesure.etat === 'lit' && mesure.total}
            <div class="lit" role="status"><p><span class="ch">{mesure.ici ? t(`Reading your game against ${mesure.ici.contre}`, `Je lis ta partie contre ${mesure.ici.contre}`, `Leyendo tu partida contra ${mesure.ici.contre}`) : t('Your games are on their way', 'Tes parties arrivent', 'Tus partidas están llegando')}</span><b class="chiffres">{sur(Math.min(mesure.total, mesure.lues.length + 1), mesure.total)}</b></p>
              <span class="dix">{#each Array(mesure.total) as _, i}<i><u style="width:{i < mesure.lues.length ? 100 : i === mesure.lues.length ? (mesure.ici?.part ?? 0) * 100 : 0}%"></u></i>{/each}</span></div>
          {/if}
          {#if groupes.length}
            <div class="tuiles pousse" role="group" aria-label={t('Types of mistakes', 'Types d’erreurs', 'Tipos de errores')}>
              {#if groupes.length > 1}<div class="large"><Choix art="o-de" nom={t('Mix everything', 'Tout mélanger', 'Mezclar todo')} on={!choisi} onclick={() => choisir(null)} /></div>{/if}
              {#each groupes as g, i (g.motif)}<div class:large={groupes.length % 2 && i === groupes.length - 1}><Choix art={OBJET_MOTIF[g.motif]} nom={MOTIFS[g.motif].nom} nb={g.l.length} on={choisi === g.motif || groupes.length === 1} onclick={() => choisir(g.motif)} /></div>{/each}
            </div>
          {/if}
        {/if}
        {#if mesure.erreur || souci}<p class="erreur" role="alert">{souci || mesure.erreur}</p>{/if}
      {/if}
    </div>
    <div class="pied">
      {#if vue === 'jeu' && fini}<button class="bouton fort geant" onclick={suivant}>{serie && serie.i + 1 >= serie.etapes.length ? t('See the results', 'Voir le bilan', 'Ver el resultado') : t('Next', 'Suivant', 'Siguiente')}</button>
      {:else if vue === 'jeu'}<div class="deux"><Joker art="torche" nom={t('Hint', 'Indice', 'Pista')} effet={t('Shows the piece to move', 'Montre la pièce à jouer', 'Muestra la pieza que debes mover')} pret onuse={() => resoudre?.indice() && (aide = true)} /><div><button class="bouton" onclick={() => resoudre?.montrer()}>{t('See the answer', 'Voir la réponse', 'Ver la respuesta')}</button><button class="bouton" onclick={abandonner}>{t('Change set', 'Changer de série', 'Cambiar de serie')}</button></div></div>
      {:else if vue === 'fin'}<button class="bouton fort geant" disabled={compose || !toutes.length} onclick={() => lancer(null)}>{nouvelle}</button><button class="lien autre" onclick={abandonner}>{t('See my mistakes', 'Voir mes erreurs', 'Ver mis errores')}</button>
      {:else if mesure.erreur && mesure.total && !toutes.length}<button class="bouton fort geant" onclick={() => lireParties()}>{reessayer}</button>
      {:else if mesure.total || (profil.pseudo && !mesure.erreur)}<button class="bouton fort geant" disabled={compose || !toutes.length} onclick={() => lancer()}>{choisi ? `${t('Practice:', 'Travailler :', 'Practicar:')} ${MOTIFS[choisi].nom.toLowerCase()}` : t('Start the set', 'Commencer la série', 'Empezar la serie')}</button>{/if}
    </div>
  </section>
</div>

<style>
  .ch { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .bande .lien { margin-left: auto; flex: none; font-size: var(--t5); }
  .nav { margin-left: auto; flex: none; display: flex; align-items: center; gap: 2px; font-weight: 650; }
  .nav .rond { width: 29px; height: 29px; }
  .serie { display: flex; gap: 4px; flex: 1; justify-content: flex-end; }
  .serie i { width: clamp(16px, 2vw, 34px); height: 7px; border-radius: 2px; background: rgb(255 255 255 / 0.17); }
  .serie .ici { background: var(--sur-sol); }
  .f { background: #3FA15A !important; }
  .x { background: #D8432E !important; }
  .faux { color: #ff8a75; }
  .lit { display: grid; gap: 9px; }
  .lit p { display: flex; justify-content: space-between; gap: 12px; font-weight: 600; }
  .dix { display: flex; gap: 3px; }
  .dix i { flex: 1; height: 5px; border-radius: 1px; background: var(--creux2); overflow: hidden; }
  .dix u { display: block; height: 100%; background: #e9ecee; transition: width 0.3s linear; }
  /* les tuiles se partagent la hauteur qui reste */
  .pousse { flex: 0 1 auto; grid-auto-rows: clamp(88px, 15vh, 168px); }
  .pousse > div { display: grid; }
  .large { grid-column: 1 / -1; }
  .mienne { display: grid; gap: 12px; justify-items: start; }
  .mienne > div { display: grid; grid-template-columns: 156px minmax(0, 1fr); gap: 16px; align-items: center; width: 100%; }
  .mienne p { display: grid; gap: 7px; }
  .mienne p strong { font-size: var(--t3); line-height: 1.25; }
  .deux { display: grid; grid-template-columns: 94px minmax(0, 1fr); gap: 5px; }
  .deux > div { display: grid; gap: 5px; }
  .autre { justify-self: center; }
</style>
