<script lang="ts">
  import { onMount } from 'svelte';
  import { getPuzzles, puzzleStats, type Puzzle, type PuzzleStats } from '../lib/backend';
  import { FAMILLES, THEMES } from '../lib/themes';
  import { noter, profil, sauver } from '../lib/etat.svelte';
  import { lireErreur } from '../lib/erreurs';
  import { nombre, rang, t } from '../lib/langue.svelte';
  import type { Color } from '../lib/chess';
  import Resoudre from './Resoudre.svelte';
  import Bilan from './Bilan.svelte';
  import Choix from './Choix.svelte';
  import Icone from './Icone.svelte';
  import Joker from './Joker.svelte';
  import San from './San.svelte';
  import Trait from './Trait.svelte';
  import Tete from './Tete.svelte';

  let { themes: depart }: { themes?: string[] } = $props();
  let choix = $state<string[]>([]);
  let [bas, haut] = $state([800, 1000]);
  let stats = $state.raw<PuzzleStats | null>(null);
  let p = $state.raw<Puzzle | null>(null);
  let fini = $state<null | { ok: boolean; delta: number }>(null);
  /** erreurs déjà faites sur ce puzzle, quand on continue à chercher : la première seule compte pour le niveau */
  let rate = $state<null | { n: number; san: string; delta: number }>(null);
  const chercher = $derived(!profil.libre.reponse);
  let suite = $state(0);
  let camp = $state<Color>('white');
  let vide = $state('');
  let ouvert = $state(false);
  let cote = $state<HTMLElement>();
  let resoudre = $state<ReturnType<typeof Resoudre>>();
  /** avec un indice, le puzzle ne compte plus pour le niveau */
  let aide = $state(false);
  let reserve: Puzzle[] = [];

  onMount(async () => {
    const centre = Math.round(profil.elo / 100) * 100;
    if (depart?.length) {
      choix = [...depart];
      bas = Math.max(400, centre - 200);
      haut = Math.max(600, centre + 100);
    } else {
      choix = [...profil.libre.themes];
      [bas, haut] = profil.joues ? profil.libre.niveau : [Math.max(400, centre - 200), centre + 100];
    }
    stats = await puzzleStats();
    await suivant();
  });

  const hist = $derived.by(() => {
    if (!stats) return [];
    const m = new Map<number, number>();
    if (!choix.length) for (const [b, n] of stats.buckets) m.set(b, n);
    else for (const x of choix) for (const [b, n] of stats.by_theme[x] ?? []) m.set(b, Math.max(m.get(b) ?? 0, n));
    return Array.from({ length: 28 }, (_, i) => 400 + i * 100).map((b) => ({ b, n: m.get(b) ?? 0 }));
  });
  const max = $derived(Math.max(1, ...hist.map((h) => h.n)));
  const dispo = $derived(hist.filter((h) => h.b >= bas && h.b < haut).reduce((s, h) => s + h.n, 0));

  async function suivant() {
    fini = null;
    rate = null;
    aide = false;
    vide = '';
    if (!reserve.length) {
      try {
        reserve = await getPuzzles({ min: bas, max: haut - 1, any: $state.snapshot(choix), count: 6, minPop: 70, skip: profil.vus.slice(-3000) });
        if (!reserve.length) reserve = await getPuzzles({ min: bas, max: haut - 1, any: $state.snapshot(choix), count: 6, skip: profil.vus.slice(-3000) });
      } catch (e) {
        vide = lireErreur(e);
      }
    }
    p = reserve.shift() ?? null;
    if (!p && !vide) vide = t('No puzzle matches. Widen the rating range or remove a theme.', 'Aucun puzzle ne correspond. Élargis le niveau ou enlève un thème.', 'Ningún problema coincide. Amplía el nivel o quita un tema.');
  }
  function change() {
    profil.libre = { ...profil.libre, niveau: [bas, haut], themes: $state.snapshot(choix) };
    sauver();
    reserve = [];
    void suivant();
  }
  function bascule(id: string) {
    choix = choix.includes(id) ? choix.filter((x) => x !== id) : [...choix, id];
    change();
  }
  // premier clic : une tranche ; glisser : une plage
  let ancre: number | null = null;
  function presse(b: number) {
    ancre = b;
    [bas, haut] = [b, b + 100];
  }
  function glisse(b: number) {
    if (ancre === null) return;
    [bas, haut] = [Math.min(ancre, b), Math.max(ancre, b) + 100];
  }
  function lache() {
    if (ancre === null) return;
    ancre = null;
    change();
  }
  function fin(ok: boolean) {
    const delta = rate ? rate.delta : noter(p!, ok, !aide).delta;
    suite = ok && !rate ? suite + 1 : 0;
    fini = { ok, delta };
    cote?.scrollTo({ top: 0, behavior: 'smooth' }); // le résultat s'affiche en haut de la colonne
  }
  function erreur(san: string) {
    if (rate) return void (rate = { ...rate, n: rate.n + 1, san });
    suite = 0;
    rate = { n: 1, san, delta: noter(p!, false, !aide).delta };
  }
  const indice = () => resoudre?.indice() && (aide = true);
  function regler(reponse: boolean) {
    profil.libre.reponse = reponse;
    sauver();
  }
  function touche(e: KeyboardEvent) {
    if (fini && (e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).tagName !== 'BUTTON') (e.preventDefault(), void suivant());
  }
  // les idées les plus travaillées, à portée de clic ; les autres sont derrière « Tous »
  const IDEES = $derived<[string, string, string[]][]>([
    ['o-roi', t('Mates', 'Mats', 'Mates'), ['mateIn1', 'mateIn2', 'mateIn3']], ['o-fourchette', t('Forks', 'Fourchettes', 'Dobles'), ['fork']], ['o-punaise', t('Pins', 'Clouages', 'Clavadas'), ['pin']], ['o-cible', t('Hanging', 'En prise', 'Colgadas'), ['hangingPiece']],
    ['o-eclair', t('Discoveries', 'Découvertes', 'Descubiertas'), ['discoveredAttack']], ['o-brochette', t('Skewers', 'Enfilades', 'Enfiladas'), ['skewer']], ['o-couronne', t('Promotions', 'Promotions', 'Promociones'), ['promotion']], ['o-drapeau', t('Endgames', 'Finales', 'Finales'), ['endgame']],
  ]);
  const pris = (l: string[]) => l.every((x) => choix.includes(x));
  function idee(l: string[]) {
    choix = pris(l) ? choix.filter((x) => !l.includes(x)) : [...choix, ...l.filter((x) => !choix.includes(x))];
    change();
  }
  const autres = $derived(choix.filter((x) => !IDEES.some(([, , l]) => l.includes(x) && pris(l))));
  const nomChoix = $derived(choix.map((x) => THEMES[x]?.nom ?? x).join(', ') || t('All themes', 'Tous les thèmes', 'Todos los temas'));
</script>

<svelte:window onkeydown={touche} onpointerup={lache} />
<div class="scene">
  <section class="jeu">
    <div class="bande"><strong class="ch">{nomChoix}</strong><span class="et">{bas} {t('to', 'à', 'a')} {haut}</span></div>
    <div class="pl">{#if p}{#key p.id}<Resoudre bind:this={resoudre} puzzle={p} combo={suite} insister={chercher} onfin={fin} onrate={erreur} onpret={(c) => (camp = c)} />{/key}{:else}<div class="trou"><p>{vide || t('Finding a puzzle…', 'Je cherche un puzzle…', 'Buscando un problema…')}</p></div>{/if}</div>
    {#if p}<Trait {camp} texte={fini ? t('Final position', 'Position finale', 'Posición final') : undefined} />{/if}
  </section>
  <section class="panneau">
    <Tete nom={t('Practice', 'Libre', 'Libre')} piece="dame">{t('Rating', 'Niveau', 'Nivel')} {profil.elo}</Tete>
    <div class="corps" bind:this={cote}>
      {#if fini && p}<Bilan puzzle={p} ok={fini.ok} delta={fini.delta} titre={fini.ok && rate ? t(`Solved on the ${rang(rate.n + 1)} try`, `Trouvé au ${rang(rate.n + 1)} essai`, `Resuelto al ${rang(rate.n + 1)} intento`) : undefined} />
      {:else if rate}<div class="phrase" role="status"><h2 class="faux">{t('It’s not', 'Ce n’est pas', 'No es')} <San san={rate.san} /></h2><p class="doux">{t('Keep looking, as long as you like.', 'Cherche encore, autant que tu veux.', 'Sigue buscando, todo lo que quieras.')}{aide ? ` ${t('The highlighted square is the piece to move.', 'La case surlignée est celle de la pièce à jouer.', 'La casilla resaltada es la de la pieza que debes mover.')}` : ''}</p></div>
      {:else}<div class="phrase"><h2>{t('Find the best move', 'Trouve le meilleur coup', 'Busca la mejor jugada')}</h2>{#if aide || suite > 1}<p class="doux">{aide ? t('With a hint, this puzzle doesn’t count toward your rating.', 'Avec un indice, ce puzzle ne compte pas pour ton niveau.', 'Con una pista, este problema no cuenta para tu nivel.') : t(`${suite} solved in a row.`, `${suite} réussites d’affilée.`, `${suite} aciertos seguidos.`)}</p>{/if}</div>{/if}

      <div class="section niv">
        <h3>{t('Difficulty', 'Difficulté', 'Dificultad')}</h3><p class="compte"><b class="gros">{bas}<small> {t('to', 'à', 'a')} {haut}</small></b><span class="petit doux">{nombre(dispo)}<br />{t('puzzles', 'puzzles', 'problemas')}</span></p>
        <div class="hist bord" role="group" aria-label={t('Choose the rating', 'Choisir le niveau', 'Elegir el nivel')}>
          {#each hist as h}
            <button class:on={h.b >= bas && h.b < haut} onpointerdown={() => presse(h.b)} onpointerenter={() => glisse(h.b)} aria-label={t(`Rating ${h.b}, ${h.n} puzzles`, `Niveau ${h.b}, ${h.n} puzzles`, `Nivel ${h.b}, ${h.n} problemas`)} title={t(`${h.b}: ${nombre(h.n)} puzzles. Drag to widen.`, `${h.b} : ${nombre(h.n)} puzzles. Glisse pour élargir.`, `${h.b}: ${nombre(h.n)} problemas. Arrastra para ampliar.`)}><i style="height:{(h.n / max) * 100}%"></i></button>
          {/each}
        </div>
      </div>

      <div class="section themes">
        <h3>{t('Themes', 'Thèmes', 'Temas')}<button class="lien" onclick={() => (ouvert = !ouvert)} aria-expanded={ouvert}>{ouvert ? t('Close the list', 'Fermer la liste', 'Cerrar la lista') : t('See all themes', 'Voir tous les thèmes', 'Ver todos los temas')}</button></h3>
        {#if autres.length}<div class="chips">{#each autres as x}<button class="chip on" title={t('Remove', 'Enlever', 'Quitar')} onclick={() => bascule(x)}>{THEMES[x]?.nom ?? x}<Icone nom="non" taille={13} /></button>{/each}</div>{/if}
        {#if ouvert}
          {#each FAMILLES as f}
            <h4>{f.nom}</h4>
            <div class="chips">{#each f.themes.filter((x) => stats?.themes[x] && !choix.includes(x)) as x}<button class="chip" title={THEMES[x].def} onclick={() => bascule(x)}>{THEMES[x].nom}</button>{/each}</div>
          {/each}
        {:else}<div class="tuiles t4 idees">{#each IDEES as [art, nom, l]}<Choix {art} {nom} petite film={false} on={pris(l)} onclick={() => idee(l)} />{/each}</div>{/if}
      </div>

      <div class="section colle">
        <h3>{t('If I get it wrong', 'Si je me trompe', 'Si me equivoco')}</h3>
        <div class="segments"><button class:on={chercher} aria-pressed={chercher} onclick={() => regler(false)}>{t('Keep trying', 'Chercher encore', 'Seguir buscando')}</button><button class:on={!chercher} aria-pressed={!chercher} onclick={() => regler(true)}>{t('Show the answer', 'Réponse directe', 'Ver la respuesta')}</button></div>
      </div>
    </div>
    <div class="pied">{#if fini}<button class="bouton fort geant" onclick={suivant}>{t('Next', 'Suivant', 'Siguiente')}</button>{:else}<div class="deux"><Joker art="torche" nom={t('Hint', 'Indice', 'Pista')} effet={t('Shows the piece to move', 'Montre la pièce à jouer', 'Muestra la pieza que debes mover')} pret={!!p} onuse={indice} /><div><button class="bouton" disabled={!p} onclick={() => resoudre?.montrer()}>{t('See the answer', 'Voir la réponse', 'Ver la respuesta')}</button><button class="bouton" disabled={!p} onclick={suivant}>{t('Skip this puzzle', 'Passer ce puzzle', 'Saltar este problema')}</button></div></div>{/if}</div>
  </section>
</div>

<style>
  .et { margin-left: auto; color: var(--sur-sol2); font-weight: 600; white-space: nowrap; }
  .ch { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .trou { aspect-ratio: 1; display: grid; place-items: center; text-align: center; padding: 20%; border-radius: 3px; background: var(--creux); font-weight: 600; }
  /* les barres vont d'un bord à l'autre et se posent sur le trait de la section suivante */
  .niv { grid-template-columns: 1fr auto; align-items: start; row-gap: 12px; }
  .niv .compte { justify-self: end; gap: 11px; }
  .niv .gros { font-size: 27px; }
  .niv .gros small { margin-left: 0.24em; }
  .niv .compte span { line-height: 1.2; text-align: right; }
  .hist { grid-column: 1 / -1; display: flex; gap: 2px; height: 78px; margin-bottom: -16px; touch-action: none; }
  .hist button { flex: 1; display: flex; align-items: flex-end; cursor: ew-resize; }
  .hist i { width: 100%; background: linear-gradient(#3a4147, #171a1d); transition: height 0.4s var(--doux), background 0.12s; min-height: 3px; }
  .hist button:hover i { background: linear-gradient(#87919a, #2a2f34); }
  .hist .on i { background: linear-gradient(#fff, #b9c1c8) !important; box-shadow: 0 0 16px rgb(190 210 255 / 0.4); }
  .themes h3 .lien { font-size: var(--t5); }
  .idees { grid-auto-rows: 86px; }
  .themes + .colle { border-top: 0; padding-top: 0; }
  h4 { margin: 7px 0 0; font-size: var(--t5); font-weight: 650; color: var(--texte2); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { display: flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 3px; background: var(--creux); font-weight: 650; font-size: var(--t5); }
  .chip:hover { background: var(--creux2); }
  .chip.on { background: var(--prim); color: var(--sur-prim); }
  .deux { display: grid; grid-template-columns: 94px minmax(0, 1fr); gap: 5px; }
  .deux > div { display: grid; gap: 5px; }
  .faux { color: #ff8a75; }
</style>
