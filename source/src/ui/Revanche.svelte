<script lang="ts">
  // Revanche : mes erreurs reviennent. Voir ce qui n'allait pas, trouver mieux, garder la règle.
  import { untrack } from 'svelte';
  import { nomJoueur } from '../lib/bots/noms';
  import { sanLine, type Color } from '../lib/chess';
  import { affronter, fantomesDus, noter, profil, type Fantome } from '../lib/etat.svelte';
  import type { Note, Tag } from '../lib/explain';
  import type { Fleche } from '../lib/fleches';
  import { rang, t } from '../lib/langue.svelte';
  import { aller } from '../lib/nav.svelte';
  import { objetDe } from '../lib/objets3d';
  import { ART } from '../lib/oeuvre';
  import { lireRapport } from '../lib/rapports';
  import { leconDe, type PlyReport, type Report } from '../lib/report';
  import { THEMES, themePrincipal } from '../lib/themes';
  import Affiche from './Affiche.svelte';
  import Icone from './Icone.svelte';
  import Joker from './Joker.svelte';
  import Resoudre from './Resoudre.svelte';
  import Riche from './Riche.svelte';
  import San from './San.svelte';
  import Serie from './Serie.svelte';
  import Signe from './Signe.svelte';
  import Tete from './Tete.svelte';
  import Trait from './Trait.svelte';

  const TAILLE = 10;
  /** la longueur d'un puzzle n'apprend rien */
  const LONGUEURS = ['oneMove', 'short', 'long', 'veryLong', 'middlegame', 'endgame'];
  /** Dix positions au plus, en changeant de partie à chaque fois : deux erreurs de la même partie se ressemblent trop. */
  function tirer(): Fantome[] {
    const tas = new Map<string, Fantome[]>();
    for (const f of fantomesDus()) {
      const d = f.p.perso?.partie ?? f.p.id;
      tas.set(d, [...(tas.get(d) ?? []), f]);
    }
    const l: Fantome[] = [];
    while (tas.size && l.length < TAILLE)
      for (const [d, x] of [...tas]) {
        if (l.length < TAILLE) l.push(x.shift()!);
        if (!x.length) tas.delete(d);
      }
    return l;
  }
  let file = $state.raw<Fantome[]>(tirer());
  let k = $state(0);
  const f = $derived<Fantome | undefined>(file[k]);
  const perso = $derived(f?.p.perso);

  // ---------- ce que l'analyse sait déjà de mes erreurs ----------
  let rapports = $state.raw<Partial<Record<string, Report>>>({});
  async function lire(l: Fantome[]) {
    for (const { p } of l) {
      const id = p.perso?.partie;
      if (!id || rapports[id]) continue;
      const r = await lireRapport(id).catch(() => null);
      if (r) rapports = { ...rapports, [id]: r };
    }
  }
  void lire(untrack(() => file));
  const rapport = $derived(perso && rapports[perso.partie]);
  const coup = $derived<PlyReport | undefined>(rapport?.plies[perso!.ply]);
  /** la raison d'une erreur, sauf quand elle donne la réponse */
  const raison = (n: Note | undefined) => (n && !n.texte.includes(`|${n.correct?.[0]}`) ? n.texte : '');
  /** pourquoi un essai ne va pas : l'occasion est encore là, on n'en parle pas au passé */
  const raisonEssai = (n: Note | undefined) => (n?.tag === 'mat-rate' ? t('There’s a checkmate here.', 'Il y a un mat dans cette position.', 'En esta posición hay mate.') : n?.tag === 'occasion' ? t('There’s more to win here.', 'Il y a plus à gagner ici.', 'Aquí se puede ganar más.') : raison(n));

  // ---------- la position en cours ----------
  let camp = $state<Color>('white');
  let resoudre = $state<ReturnType<typeof Resoudre>>();
  let aide = $state(false);
  let essai = $state.raw<null | { n: number; san: string; note?: Note }>(null);
  let fini = $state.raw<null | { ok: boolean; autre?: string }>(null);
  /** trouvé du premier coup et sans indice : c'est ça qui compte */
  let faits = $state.raw<{ ok: boolean; sort: ReturnType<typeof affronter> }[]>([]);
  let film = $state<'' | 'mien' | 'bon'>('');
  function juger(ok: boolean) {
    if (faits[k]) return;
    const sort = affronter(f!.p.id, ok);
    if (ok) noter(f!.p, true, false);
    faits = [...faits, { ok, sort }];
  }
  function rate(san: string) {
    essai = { n: (essai?.n ?? 0) + 1, san };
    juger(false);
  }
  function fin(ok: boolean, autre?: string) {
    juger(ok && !aide);
    fini = { ok, autre };
    film = '';
  }
  function poser(l = file, i = k + 1) {
    file = l;
    k = i;
    aide = false;
    essai = fini = null;
    film = '';
  }
  /** déjà ratée, on la laisse derrière ; pas encore essayée, elle repasse à la fin */
  const passer = () => (faits[k] ? poser() : poser([...file.slice(0, k), ...file.slice(k + 1), f!], k));
  function recommencer(l: Fantome[]) {
    faits = [];
    void lire(l);
    poser(l, 0);
  }

  /** le bon coup et sa suite */
  const suite = $derived(!f ? [] : perso ? (coup?.note.correct ?? f.p.moves).slice(0, 5) : f.p.moves.slice(1));
  const bon = $derived(f && sanLine(f.p.fen, f.p.moves, 2)[perso ? 0 : 1]?.san);
  /** « Il développait ton fou. » : le coup est déjà nommé juste au-dessus */
  const apport = $derived(coup?.note.mieux?.replace(/^\[\[[^\]]+\]\] (.)/, (_, c: string) => t(`It ${c}`, `Il ${c}`, c.toUpperCase())));
  /** mon coup et ce qui l'a puni : plus long quand la perte ne vient pas tout de suite */
  const punition = $derived(coup ? [coup.uci, ...(coup.note.punition ?? []).slice(0, coup.note.tag === 'calcul' ? 5 : 3)] : []);
  function voir(quoi: 'mien' | 'bon') {
    if (resoudre?.rejouer(quoi === 'mien' ? punition : suite, () => (film = fini ? film : ''))) film = quoi;
  }
  const fleches = $derived<Fleche[]>(coup && !essai && !fini && !film ? [{ de: coup.uci.slice(0, 2), vers: coup.uci.slice(2, 4), ton: 'mal' }] : []);

  // ---------- ce qu'il y a à retenir ----------
  interface Lecon { titre: string; regle: string; objet?: string }
  function leconPour(x: Fantome): Lecon | null {
    const p = x.p.perso, quoi = themePrincipal(x.p.themes.filter((y) => !LONGUEURS.includes(y))) ?? '', su = THEMES[quoi];
    // « Mat en 1 » n'est pas une leçon : la règle qui mène au mat, si
    const tag = p ? (rapports[p.partie]?.plies[p.ply].note.tag as Tag | undefined) : /^mate(In\d)?$/.test(quoi) ? 'mat-rate' : quoi === 'hangingPiece' ? 'occasion' : undefined;
    if (tag) {
      const { titre, regle, themes } = leconDe(tag);
      return { titre, regle, objet: objetDe(themes[0]) };
    }
    return su ? { titre: su.nom, regle: su.def, objet: objetDe(quoi) } : null;
  }
  const lecon = $derived(f && leconPour(f));
  const contre = $derived(perso && nomJoueur(f!.p.fen.split(' ')[1] === 'w' ? perso.noirs : perso.blancs, rapport?.game.link));
  const numero = $derived(perso ? +f!.p.fen.split(' ')[5] : 0);
  const coups = $derived(!f ? 0 : Math.ceil((perso ? f.p.moves.length : f.p.moves.length - 1) / 2));
  const RETOUR = $derived({
    chasse: t('You’ve got it. This position won’t come back.', 'C’est retenu. Cette position ne reviendra plus.', 'Aprendida. Esta posición ya no volverá.'),
    recule: f?.etape === 2 ? t('This position will come back one last time, in three days.', 'Cette position reviendra une dernière fois, dans trois jours.', 'Esta posición volverá una última vez, dentro de tres días.')
      : t('This position will come back tomorrow, to check that you remember it.', 'Cette position reviendra demain, pour vérifier que tu t’en souviens.', 'Esta posición volverá mañana, para comprobar que la recuerdas.'),
    revient: t('You’ll be able to try it again at the end.', 'Tu pourras la reprendre à la fin de la série.', 'Podrás repetirla al final de la serie.'),
  });

  // ---------- la fin de la série ----------
  const bons = $derived(faits.filter((x) => x.ok).length);
  const ratees = $derived(file.filter((_, i) => faits[i]?.ok === false));
  const aSuivre = $derived(!f && fantomesDus().length > 0);
  /** les règles qui m'ont manqué, les plus fréquentes d'abord */
  const travail = $derived.by(() => {
    const m = new Map<string, Lecon & { n: number }>();
    for (const x of ratees) {
      const l = leconPour(x);
      if (l) m.set(l.titre, { ...l, n: (m.get(l.titre)?.n ?? 0) + 1 });
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 3);
  });
  const sur = (a: number, b: number) => t(`${a} of ${b}`, `${a} sur ${b}`, `${a} de ${b}`);
  const voirSuite = $derived(t('Play it out', 'Voir la suite', 'Ver más'));
  const aRetenir = $derived(t('Remember', 'À retenir', 'Para recordar'));
  const autre = $derived(t('Choose another mode', 'Choisir un autre mode', 'Elegir otro modo'));
  const continuer = () => recommencer(tirer());
  const menu = () => aller({ nom: 'puzzles' });
  function touche(e: KeyboardEvent) {
    if (!fini || (e.key !== 'Enter' && e.key !== ' ') || (e.target as HTMLElement).tagName === 'BUTTON') return;
    e.preventDefault();
    poser();
  }
</script>

<svelte:window onkeydown={touche} />
{#snippet rejoue(quoi: 'mien' | 'bon')}<button class="bouton mini" onclick={() => voir(quoi)}><Icone nom="lecture" taille={12} />{voirSuite}</button>{/snippet}
<div class="scene">
  <section class="jeu" class:plein={!f}>
    {#if f}
      <div class="bande"><strong>{t('Position', 'Position', 'Posición')} {sur(k + 1, file.length)}</strong><Serie faits={file.map((_, i) => faits[i]?.ok)} ici={k} /></div>
      <div class="pl">{#key f.p.id + k}<Resoudre bind:this={resoudre} puzzle={f.p} insister {fleches} onfin={fin} onrate={rate} onraison={(note) => essai && (essai = { ...essai, note })} onpret={(c) => (camp = c)} />{/key}</div>
      <Trait {camp} texte={film === 'mien' ? t('After your move', 'Après ton coup', 'Después de tu jugada') : film === 'bon' ? t('After the right move', 'Après le bon coup', 'Después de la buena jugada') : fini ? t('Final position', 'Position finale', 'Posición final') : undefined} />
    {:else}<Affiche piece="cavalier" effet="fil" mot={faits.length ? sur(bons, faits.length) : t('Revenge', 'Revanche', 'Revancha')} />{/if}
  </section>
  <section class="panneau">
    <Tete nom={t('Revenge', 'Revanche', 'Revancha')} piece="cavalier">{#if perso}<span class="qui">{contre ? t(`Against ${contre}, move ${numero}`, `Contre ${contre}, ${rang(numero)} coup`, `Contra ${contre}, jugada ${numero}`) : t(`Move ${numero}`, `${rang(numero)} coup`, `Jugada ${numero}`)}</span>{:else if f}{t(`Puzzle rated ${f.p.rating}`, `Puzzle de niveau ${f.p.rating}`, `Problema de nivel ${f.p.rating}`)}{/if}</Tete>
    {#if f}
      <div class="corps">
        <div class="phrase" class:oui={fini?.ok} role="status">
          <h2>{!fini ? (perso ? t('Find something better', 'Trouve mieux', 'Encuentra algo mejor') : t('Find the right move', 'Trouve le bon coup', 'Encuentra la buena jugada'))
            : !fini.ok ? t('The answer', 'La réponse', 'La respuesta')
            : essai ? t(`Solved on the ${rang(essai.n + 1)} try`, `Trouvé au ${rang(essai.n + 1)} essai`, `Resuelto al ${rang(essai.n + 1)} intento`)
            : aide ? t('Solved with a hint', 'Trouvé avec un indice', 'Resuelto con una pista') : t('Solved', 'Trouvé', 'Resuelto')}</h2>
          {#if fini}<p class="doux">{RETOUR[faits[k].sort]}</p>{:else if coups > 1}<p class="doux">{t(`${coups} moves to find.`, `Il y a ${coups} coups à trouver.`, `Hay que encontrar ${coups} jugadas.`)}</p>{/if}
        </div>
        <div class="lignes bord">
          {#if perso}
            <div class="l"><Signe v={coup?.verdict ?? 'erreur'} taille={24} />
              <div><p class="nom">{t('Your move', 'Ton coup', 'Tu jugada')} <span class="puce"><San san={perso.joue} /></span>{#if punition.length > 1}{@render rejoue('mien')}{/if}</p>
                {#if coup}<p>{#if raison(coup.note)}<strong>{coup.note.titre}.</strong> <Riche texte={raison(coup.note)} />{:else}{coup.note.titre}.{/if}</p>{/if}</div></div>
          {/if}
          <div class="l">{#if fini}<Signe v="meilleur" taille={24} />{:else}<i class="quoi">?</i>{/if}
            <div><p class="nom">{t('The right move', 'Le bon coup', 'La correcta')} {#if fini && bon}<span class="puce"><San san={bon} /></span>{#if suite.length > 1}{@render rejoue('bon')}{/if}{/if}</p>
              {#if fini}
                {#if apport}<p><Riche texte={apport} /></p>{/if}
                {#if fini.autre}<p>{t('Your answer', 'Ta réponse', 'Tu respuesta')} <span class="puce"><San san={fini.autre} /></span> {t('is just as good.', 'est tout aussi bonne.', 'es igual de buena.')}</p>{/if}
              {:else if essai}<p class="faux"><strong><San san={essai.san} /> {essai.san === perso?.joue ? t('is the move you played.', 'est le coup que tu avais joué.', 'es la jugada que hiciste.') : t('isn’t it.', 'n’est pas le bon.', 'no es la buena.')}</strong></p>
                {#if essai.san !== perso?.joue && raisonEssai(essai.note)}<p><Riche texte={raisonEssai(essai.note)} /></p>{/if}<p class="doux">{t('Keep looking.', 'Cherche encore.', 'Sigue buscando.')}</p>
              {:else}<p class="doux">{t('Your turn: play it on the board.', 'À toi : joue-le sur l’échiquier.', 'Te toca: hazla en el tablero.')}</p>{/if}</div></div>
        </div>
        {#if fini && lecon}<div class="retenir bord">{#if lecon.objet}<img src={ART[lecon.objet]} alt="" draggable="false" />{/if}<h3>{aRetenir}</h3><p><strong>{lecon.titre}</strong>{lecon.regle}</p></div>{/if}
        {#if fini && rapport}<button class="lien" onclick={() => aller({ nom: 'rapport', rapport, ply: perso!.ply })}>{t('Review this moment in the game', 'Revoir ce moment dans la partie', 'Ver ese momento en la partida')}</button>{/if}
      </div>
      <div class="pied">
        {#if fini}<button class="bouton fort geant" onclick={() => poser()}>{k + 1 < file.length ? t('Next', 'Suivant', 'Siguiente') : t('See the results', 'Voir le bilan', 'Ver el resultado')}</button>
        {:else}<div class="deux"><Joker art="torche" nom={t('Hint', 'Indice', 'Pista')} effet={t('Shows the piece to move', 'Montre la pièce à jouer', 'Muestra la pieza que debes mover')} pret onuse={() => resoudre?.indice() && (aide = true)} /><div><button class="bouton" onclick={() => resoudre?.montrer()}>{t('See the answer', 'Voir la réponse', 'Ver la respuesta')}</button><button class="bouton" disabled={k + 1 >= file.length && !faits[k]} onclick={passer}>{t('Skip', 'Passer', 'Saltar')}</button></div></div>{/if}
      </div>
    {:else if faits.length}
      <div class="corps">
        <div class="phrase"><h2>{ratees.length ? t('Set complete', 'Série terminée', 'Serie terminada') : t('Flawless', 'Sans faute', 'Sin fallos')}</h2>
          <p class="doux">{ratees.length ? t(`Try the ${ratees.length === 1 ? 'one' : ratees.length} you missed again while it’s fresh.`, ratees.length === 1 ? 'Reprends celle qui t’a échappé tant que c’est frais.' : `Reprends les ${ratees.length} qui t’ont échappé tant que c’est frais.`, ratees.length === 1 ? 'Repite la que se te escapó mientras la tienes fresca.' : `Repite las ${ratees.length} que se te escaparon mientras las tienes frescas.`)
            : faits.every((x) => x.sort === 'chasse') ? t('You’ve got them all. They won’t come back.', 'Tout est retenu. Ces positions ne reviendront plus.', 'Todas aprendidas. Estas posiciones ya no volverán.') : t('These positions will come back over the next few days, to check that you remember them.', 'Ces positions reviendront dans les prochains jours, pour vérifier que tu t’en souviens.', 'Estas posiciones volverán en los próximos días, para comprobar que las recuerdas.')}</p></div>
        {#each travail as l, i (l.titre)}<div class="retenir bord">{#if l.objet}<img src={ART[l.objet]} alt="" draggable="false" />{/if}{#if !i}<h3>{aRetenir}</h3>{/if}<p><strong>{l.titre}{#if l.n > 1}<small>× {l.n}</small>{/if}</strong>{l.regle}</p></div>{/each}
      </div>
      <div class="pied">
        {#if ratees.length}<button class="bouton fort geant" onclick={() => recommencer(ratees)}>{ratees.length === 1 ? t('Try it again', 'La reprendre', 'Repetirla') : t(`Try these ${ratees.length} again`, `Reprendre ces ${ratees.length} positions`, `Repetir estas ${ratees.length}`)}</button><button class="lien autre" onclick={aSuivre ? continuer : menu}>{aSuivre ? t('Move on to the next ones', 'Passer aux suivantes', 'Pasar a las siguientes') : autre}</button>
        {:else}<button class="bouton fort geant" onclick={aSuivre ? continuer : menu}>{aSuivre ? t('Continue', 'Continuer', 'Continuar') : autre}</button>{/if}
      </div>
    {:else}
      <div class="rien"><Icone nom="check" taille={44} />
        <h2>{t('Nothing to replay', 'Rien à rejouer', 'Nada que repetir')}</h2>
        <p>{profil.fantomes.length ? t('Your positions will come back over the next few days.', 'Tes positions reviendront dans les prochains jours.', 'Tus posiciones volverán en los próximos días.') : t('The puzzles you miss and the mistakes from your analyzed games will show up here.', 'Les puzzles que tu rates et les erreurs de tes parties analysées arriveront ici.', 'Aquí llegarán los problemas que falles y los errores de tus partidas analizadas.')}</p>
        <button class="bouton" onclick={menu}>{autre}</button></div>
    {/if}
  </section>
</div>

<style>
  .qui { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 62%; }
  .oui h2 { color: var(--bien); }
  /* deux lignes qui ne bougent pas : mon coup, puis le bon, qui se remplit quand il est trouvé */
  .lignes { border: solid var(--trait); border-width: 1px 0; }
  .l { display: grid; grid-template-columns: 24px minmax(0, 1fr); gap: 13px; padding: 15px 18px 16px; }
  .l + .l { border-top: 1px solid var(--trait); }
  .l > div { display: grid; gap: 7px; }
  .nom { min-height: 26px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; font-size: var(--t3); font-weight: 720; }
  .quoi { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; border: 1.5px dashed var(--texte2); font-style: normal; font-weight: 780; color: var(--texte2); }
  .faux { color: var(--mal); }
  .nom .bouton { margin: -2px 0 -2px auto; }
  .retenir { position: relative; isolation: isolate; overflow: hidden; display: grid; gap: 6px; padding: 15px 18px 16px; background: linear-gradient(100deg, #191d20, #101214 70%); }
  .retenir:has(img) { padding-right: 108px; }
  .retenir h3 { color: var(--texte2); font-size: var(--t5); }
  .retenir strong { display: block; font-size: var(--t3); font-weight: 740; }
  .retenir small { margin-left: 7px; font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  .retenir img { position: absolute; z-index: -1; right: 8px; top: 0; bottom: 0; margin: auto 0; width: 92px; }
  .corps > * { flex-shrink: 0; }
  .corps > .lien { align-self: start; }
  .deux { display: grid; grid-template-columns: 94px minmax(0, 1fr); gap: 5px; }
  .deux > div { display: grid; gap: 5px; }
  .autre { justify-self: center; }
  @media (max-height: 800px) {
    .l { padding-block: 9px 10px; }
    .l > div { gap: 4px; }
    .corps { gap: 12px; }
    .retenir { padding-block: 10px; gap: 3px; }
  }
</style>
