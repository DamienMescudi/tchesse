<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { chargerJouees } from './lib/parties.svelte';
  import { charger, chargerBiblio, annonces, scene, profil, toutSon, ecrire } from './lib/etat.svelte';
  import { health } from './lib/backend';
  import { varsDe } from './lib/palettes';
  import { exemple, son } from './lib/son';
  import { nav, aller, type Vue } from './lib/nav.svelte';
  import { etatDe, FAMILLES, verifier } from './lib/paliers.svelte';
  import { ART } from './lib/oeuvre';
  import { holo } from './lib/holo';
  import { lireErreur } from './lib/erreurs';
  import { relireFiches } from './lib/rapports';
  import { t } from './lib/langue.svelte';
  import { portraitsDe } from './lib/bots/metal';
  import { ranger } from './lib/labo.svelte';
  import { identifier } from './lib/stockfish.svelte';
  import { auLancement } from './lib/maj.svelte';
  import Icone from './ui/Icone.svelte';
  import Accueil from './ui/Accueil.svelte';
  import Jouer from './ui/Jouer.svelte';
  import Labo from './ui/Labo.svelte';
  import Reglages from './ui/Reglages.svelte';
  import Analyse from './ui/Analyse.svelte';
  import Rapport from './ui/Rapport.svelte';
  import Succes from './ui/Succes.svelte';
  import Puzzles from './ui/Puzzles.svelte';
  import Mesure from './ui/Mesure.svelte';
  import Rafale from './ui/Rafale.svelte';
  import Libre from './ui/Libre.svelte';
  import Revanche from './ui/Revanche.svelte';
  import Creer from './ui/Creer.svelte';
  import SansMoteur from './ui/SansMoteur.svelte';

  const fen = getCurrentWindow();
  let pret = $state(false);
  /** « puzzles », ou l'erreur attrapée au démarrage */
  let panne = $state.raw<unknown>(null);
  let sansMoteur = $state(false);
  onMount(async () => {
    try {
      const h = await health();
      if (!h.puzzles) panne = 'puzzles';
      sansMoteur = !h.engine;
      if (h.engine) void identifier();
      await charger();
      await chargerBiblio();
      void chargerJouees().catch(() => {});
      void relireFiches();
    } catch (e) {
      panne = e ?? '';
    }
    pret = true;
    void auLancement();
    // les métaux se préparent en coulisse, pour que « Jouer » s'ouvre d'un coup
    setTimeout(portraitsDe, 1200);
  });
  // chaque progrès est comparé aux paliers, où qu'il ait eu lieu
  $effect(() => {
    if (!pret || panne !== null) return;
    const rangs = FAMILLES.map((f) => etatDe(f).rang);
    untrack(() => verifier(rangs));
  });
  const vars = $derived(varsDe(profil));
  type But = 'accueil' | 'jouer' | 'analyse' | 'puzzles' | 'labo' | 'succes' | 'reglages';
  const MENU: { nom: But; dit: string; dans: Vue['nom'][] }[] = $derived([
    { nom: 'accueil', dit: t('Home', 'Accueil', 'Inicio'), dans: ['accueil'] },
    { nom: 'jouer', dit: t('Play', 'Jouer', 'Jugar'), dans: ['jouer'] },
    { nom: 'analyse', dit: t('Analysis', 'Analyse', 'Análisis'), dans: ['analyse', 'rapport'] },
    { nom: 'puzzles', dit: t('Puzzles', 'Puzzles', 'Problemas'), dans: ['puzzles', 'mesure', 'rafale', 'libre', 'revanche', 'creer'] },
    { nom: 'labo', dit: t('Lab', 'Labo', 'Laboratorio'), dans: ['labo'] },
    { nom: 'succes', dit: t('Ranks', 'Rangs', 'Rangos'), dans: ['succes'] },
  ]);
  const bruit = $derived(profil.son ? t('Mute', 'Couper le son', 'Silenciar') : t('Unmute', 'Remettre le son', 'Activar el sonido'));
  function muet() {
    toutSon(!profil.son);
    if (profil.son) exemple();
  }
  // une annonce sonne quand elle s'affiche, une seule fois
  let sonnee = 0;
  $effect(() => {
    const a = scene.prise ? undefined : annonces[0];
    if (!a?.bruit || a.id === sonnee) return;
    sonnee = a.id;
    son[a.bruit]();
  });
  async function fermer() {
    await Promise.all([ecrire(), ranger()]);
    await fen.close();
  }
</script>

<div class="monde" style={vars}>
  <nav class="rail" aria-label={t('Navigation', 'Navigation', 'Navegación')} data-tauri-drag-region>
    <span class="logo" aria-hidden="true" data-tauri-drag-region><img src={ART.logo} alt="" draggable="false" /></span>
    {#each MENU as m}{@const on = m.dans.includes(nav.vue.nom)}<button class:on aria-current={on ? 'page' : undefined} onclick={() => aller({ nom: m.nom })}><img src={ART['i-' + m.nom]} alt="" draggable="false" />{#if on}<canvas use:holo={'i-' + m.nom} aria-hidden="true"></canvas>{/if}<span>{m.dit}</span></button>{/each}
    <span class="vide" data-tauri-drag-region></span>
    <button class="bref" onclick={muet} aria-pressed={!profil.son} aria-label={bruit} title={bruit}><img src={ART[profil.son ? 'i-son' : 'i-muet']} alt="" draggable="false" /></button>
    <button class:on={nav.vue.nom === 'reglages'} onclick={() => aller({ nom: 'reglages' })}><img src={ART['i-reglages']} alt="" draggable="false" />{#if nav.vue.nom === 'reglages'}<canvas use:holo={'i-reglages'} aria-hidden="true"></canvas>{/if}<span>{t('Settings', 'Réglages', 'Ajustes')}</span></button>
  </nav>
  <div class="zone">
    <header data-tauri-drag-region>
      <button onclick={() => fen.minimize()} aria-label={t('Minimize', 'Réduire', 'Minimizar')}><Icone nom="reduire" taille={13} /></button>
      <button onclick={() => fen.toggleMaximize()} aria-label={t('Maximize', 'Agrandir', 'Maximizar')}><Icone nom="agrandir" taille={13} /></button>
      <button class="x" onclick={fermer} aria-label={t('Close', 'Fermer', 'Cerrar')}><Icone nom="fermer" taille={13} /></button>
    </header>
    {#if panne !== null}
      <main class="panne"><Icone nom="attention" taille={47} /><h1>{t('A file is missing.', 'Il manque un fichier.', 'Falta un archivo.')}</h1><p>{panne === 'puzzles' ? t('The puzzle database (data/puzzles.db) is missing next to TCHESSE.exe.', 'Il manque la base de puzzles (data/puzzles.db) à côté de TCHESSE.exe.', 'Falta la base de problemas (data/puzzles.db) junto a TCHESSE.exe.') : lireErreur(panne)}</p></main>
    {:else if pret && sansMoteur}
      <SansMoteur onpret={() => (sansMoteur = false)} />
    {:else if pret}
      {#key nav.cle}
        <main>
          {#if nav.vue.nom === 'accueil'}<Accueil />
          {:else if nav.vue.nom === 'jouer'}<Jouer />
          {:else if nav.vue.nom === 'labo'}<Labo />
          {:else if nav.vue.nom === 'reglages'}<Reglages />
          {:else if nav.vue.nom === 'analyse'}<Analyse />
          {:else if nav.vue.nom === 'rapport'}<Rapport rapport={nav.vue.rapport} depart={nav.vue.ply} />
          {:else if nav.vue.nom === 'puzzles'}<Puzzles />
          {:else if nav.vue.nom === 'succes'}<Succes />
          {:else if nav.vue.nom === 'mesure'}<Mesure />
          {:else if nav.vue.nom === 'rafale'}<Rafale />
          {:else if nav.vue.nom === 'libre'}<Libre themes={nav.vue.themes} />
          {:else if nav.vue.nom === 'revanche'}<Revanche />
          {:else if nav.vue.nom === 'creer'}<Creer />{/if}
        </main>
      {/key}
    {/if}
  </div>
  <div class="annonces" role="status">
    {#each scene.prise ? [] : annonces.slice(0, 1) as a (a.id)}
      <div class="annonce"><span class="m"><Icone nom={a.icone} taille={14} /></span><strong>{a.titre}</strong><span>{a.texte}</span></div>
    {/each}
  </div>
</div>

<style>
  .monde { height: 100%; display: grid; grid-template-columns: var(--rail-l) minmax(0, 1fr); position: relative; isolation: isolate; background: radial-gradient(90% 80% at 34% 38%, var(--sol-haut), var(--sol) 75%); color: var(--sur-sol); }
  .monde::before { content: ''; position: absolute; inset: 0; z-index: -1; background: var(--grain); }
  .rail { display: flex; flex-direction: column; gap: clamp(6px, 1.35vh, 12px); padding: 14px 8px 14px; background: var(--rail); box-shadow: inset -1px 0 0 #1b1e21; }
  .logo { height: 39px; margin: 8px auto 18px; }
  .logo img { height: 100%; display: block; pointer-events: none; }
  .rail button { position: relative; display: grid; justify-items: center; align-content: center; gap: 6px; height: clamp(64px, 8.6vh, 74px); border-radius: 3px; font-size: var(--t5); font-weight: 650; color: var(--sur-sol2); transition: color 0.15s; }
  .rail button:hover, .rail button.on { color: #fff; }
  /* les icônes sont sculptées comme les pièces ; celle de l'onglet ouvert s'irise et éclaire autour d'elle */
  .rail button img { width: 36px; height: 36px; filter: brightness(0.6); transition: filter 0.15s; pointer-events: none; }
  .rail button:hover img { filter: brightness(1.05); }
  .rail canvas { position: absolute; inset: -6px -8px; width: calc(100% + 16px); height: calc(100% + 12px); pointer-events: none; animation: leve 0.35s ease-out; }
  .rail button span { position: relative; }
  .rail .bref { height: 44px; }
  .rail .bref img { width: 28px; height: 28px; }
  @keyframes leve { from { opacity: 0; } }
  .vide { flex: 1; }
  .zone { position: relative; min-width: 0; display: flex; flex-direction: column; }
  header { position: absolute; inset: 0 0 auto; z-index: 20; height: var(--titre-h); display: flex; justify-content: flex-end; }
  /* la barre qui déplace la fenêtre s'ouvre au-dessus de la flèche de retour du panneau, sinon elle prend ses clics */
  .zone:has(:global(.entete .retour)) > header { --g: calc(100% - var(--pan)); --d: calc(100% - var(--pan) + 58px); clip-path: polygon(0 0, var(--g) 0, var(--g) 100%, var(--d) 100%, var(--d) 0, 100% 0, 100% 100%, 0 100%); }
  header button { width: 39px; height: 27px; display: grid; place-items: center; color: var(--sur-sol2); }
  header button:hover { background: rgb(255 255 255 / 0.12); color: #fff; }
  header .x:hover { background: #D8432E; }
  main { flex: 1; min-height: 0; position: relative; animation: leve 0.14s ease-out; }
  .panne { padding: 10vh 8vw; display: grid; gap: 10px; align-content: start; }
  .annonces { position: fixed; left: calc(var(--rail-l) + 15px); top: 4px; z-index: 100; pointer-events: none; max-width: calc(100vw - var(--rail-l) - 160px); }
  .annonce { display: flex; align-items: center; gap: 8px; height: 29px; padding: 0 13px 0 4px; border-radius: 3px; background: var(--panneau); color: var(--texte); font-size: var(--t5); white-space: nowrap; animation: entre 0.25s var(--doux); box-shadow: 0 0 0 1px var(--trait), 0 7px 17px -4px #000; }
  .annonce .m { width: 22px; height: 22px; flex: none; display: grid; place-items: center; border-radius: 3px; background: var(--prim); color: var(--sur-prim); }
  .annonce > span:last-child { color: var(--texte2); overflow: hidden; text-overflow: ellipsis; }
</style>
