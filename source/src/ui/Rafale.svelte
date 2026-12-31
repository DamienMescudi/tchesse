<script lang="ts">
  import { onDestroy } from 'svelte';
  import { getPuzzles, type Puzzle } from '../lib/backend';
  import { avancer, noter, profil, sauver } from '../lib/etat.svelte';
  import { son } from '../lib/son';
  import { scene } from '../lib/etat.svelte';
  import { aller } from '../lib/nav.svelte';
  import { lireErreur } from '../lib/erreurs';
  import { t } from '../lib/langue.svelte';
  import type { Color } from '../lib/chess';
  import Resoudre from './Resoudre.svelte';
  import Icone from './Icone.svelte';
  import Affiche from './Affiche.svelte';
  import Tete from './Tete.svelte';
  import Trait from './Trait.svelte';

  const DUREE = 180_000;
  const PALIERS = [{ c: 5, s: 3 }, { c: 12, s: 5 }, { c: 20, s: 7 }, { c: 30, s: 10 }];
  let etat = $state<'pret' | 'charge' | 'jeu' | 'fin'>('pret');
  let file = $state.raw<Puzzle[]>([]);
  let k = $state(0);
  let score = $state(0);
  let combo = $state(0);
  let mieux = $state(0);
  let notes = $state<{ ok: boolean; n: number }[]>([]);
  let rates = $state(0);
  let reste = $state(DUREE);
  let camp = $state<Color>('white');
  let bonus = $state<{ id: number; t: string; bon: boolean } | null>(null);
  let record = $state(false);
  let erreur = $state('');
  let fin = 0;
  let raf = 0;
  let tic = 0;
  let base = 0;

  async function charger(depuis: number, n: number) {
    const lots = await Promise.all(Array.from({ length: n }, (_, i) => {
      const c = Math.min(3000, base + (depuis + i) * 90);
      return getPuzzles({ min: c - 45, max: c + 45, any: ['oneMove', 'short'], count: 5, minPop: 85, minPlays: 300, skip: profil.vus.slice(-1500) });
    }));
    return lots.flat();
  }
  // les règles se lisent une fois ; ensuite le bouton du menu lance directement
  if (profil.rafale.parties) void go();
  async function go() {
    etat = 'charge';
    erreur = '';
    base = Math.max(480, Math.min(profil.elo - 320, 1500));
    try {
      file = await charger(0, 12);
    } catch (e) {
      erreur = lireErreur(e);
    }
    if (!file.length) return void ((etat = 'pret'), (erreur ||= t('No puzzle found.', 'Aucun puzzle trouvé.', 'No se ha encontrado ningún problema.')));
    k = score = combo = mieux = rates = 0;
    record = false;
    notes = [];
    reste = DUREE;
    etat = 'jeu';
    scene.prise = true; // les annonces attendent la fin du chrono
    fin = performance.now() + DUREE;
    tic = 11;
    boucle();
  }
  function boucle() {
    reste = Math.max(0, fin - performance.now());
    const s = Math.ceil(reste / 1000);
    if (s < tic && s > 0) (tic = s), son.seconde();
    if (reste <= 0) return terminer();
    raf = requestAnimationFrame(boucle);
  }
  function terminer() {
    cancelAnimationFrame(raf);
    etat = 'fin';
    setTimeout(() => (scene.prise = false), 900);
    record = score > profil.rafale.record;
    profil.rafale = { record: Math.max(score, profil.rafale.record), combo: Math.max(mieux, profil.rafale.combo), parties: profil.rafale.parties + 1 };
    avancer('rafale', score, true);
    if (record) son.victoire();
    else son.nulle();
    sauver();
  }
  function temps(s: number) {
    fin += s * 1000;
    if (s > 0) tic = 11;
    bonus = { id: Math.random(), t: `${s > 0 ? '+' : '−'}${Math.abs(s)} s`, bon: s > 0 };
  }
  function onfin(ok: boolean) {
    if (etat !== 'jeu') return;
    const p = file[k];
    noter(p, ok, false);
    notes.push({ ok, n: p.rating });
    if (ok) {
      score++;
      combo++;
      mieux = Math.max(mieux, combo);
      const pal = PALIERS.find((x) => x.c === combo) ?? (combo > 30 && combo % 10 === 0 ? { c: combo, s: 10 } : undefined);
      if (pal) temps(pal.s);
    } else {
      rates++;
      combo = 0;
      temps(-10);
    }
    setTimeout(() => {
      if (etat !== 'jeu') return;
      if (k + 1 >= file.length) return terminer();
      k++;
      if (file.length - k === 10) void charger(Math.ceil(file.length / 5), 6).then((x) => (file = [...file, ...x])).catch(() => {});
    }, ok ? 260 : 520);
  }
  onDestroy(() => {
    cancelAnimationFrame(raf);
    scene.prise = false;
  });
  const niveau = (n: number) => t(`Rating ${n}`, `Niveau ${n}`, `Nivel ${n}`);
  const lancer = $derived(t('Start the clock', 'Lancer le chrono', 'Iniciar el reloj'));
  const rejouer = $derived(t('Play again', 'Rejouer', 'Jugar otra vez'));
  const termine = $derived(t('Finished', 'Terminé', 'Terminado'));
  const s = (n: number) => (n > 1 ? 's' : '');
  const mm = $derived(`${Math.floor(Math.ceil(reste / 1000) / 60)}:${String(Math.ceil(reste / 1000) % 60).padStart(2, '0')}`);
  const prochain = $derived(PALIERS.find((x) => x.c > combo) ?? { c: Math.ceil((combo + 1) / 10) * 10, s: 10 });
  const precedent = $derived([...PALIERS].reverse().find((x) => x.c <= combo)?.c ?? 0);
</script>

{#snippet historique()}
  <!-- chaque puzzle est une barre : plus il était dur, plus elle est haute -->
  <div class="barres bord" role="img" aria-label={t(`${score} solved out of ${notes.length}`, `${score} réussis sur ${notes.length}`, `${score} resueltos de ${notes.length}`)}>{#each notes as n}<span class:ok={n.ok} style="height:{Math.max(9, Math.min(100, ((n.n - 500) / (Math.max(1500, ...notes.map((x) => x.n)) - 500)) * 100))}%" title="{niveau(n.n)}, {n.ok ? t('solved', 'réussi', 'resuelto') : t('missed', 'raté', 'fallado')}"><em>{n.n}</em></span>{/each}{#each Array(Math.max(0, profil.rafale.record - notes.length)) as _, i}<i class:but={i === profil.rafale.record - notes.length - 1}></i>{/each}</div>
{/snippet}

<div class="scene" class:urgent={etat === 'jeu' && reste < 10_000}>
  <section class="jeu" class:plein={etat !== 'jeu'}>
    {#if etat === 'jeu'}<div class="bande"><strong>{t('Puzzle', 'Puzzle', 'Problema')} {k + 1}</strong><span class="et">{niveau(file[k].rating)}</span></div>{/if}
    {#if etat !== 'jeu'}<Affiche piece="pendule" effet="eclats" mot={etat === 'fin' ? (record ? t('Record', 'Record', 'Récord') : termine) : t('3 minutes', '3 minutes', '3 minutos')} dit={etat === 'fin' ? rejouer : lancer} onclick={go} />{/if}
    <div class="pl" class:vide={etat !== 'jeu'}>
      {#if etat === 'jeu'}{#key k}<Resoudre puzzle={file[k]} {combo} rapide {onfin} onpret={(c) => (camp = c)} />{/key}
      {/if}
    </div>
    {#if etat === 'jeu'}<Trait {camp} />{/if}
  </section>
  <section class="panneau">
    <Tete nom={t('Rapid Fire', 'Rafale', 'Ráfaga')} piece="pendule">{#if profil.rafale.record}{t('Best:', 'Record :', 'Récord:')} {profil.rafale.record}{/if}</Tete>
    {#if etat === 'pret' || etat === 'charge'}
      <div class="corps">
        <ul class="regles">
          <li><b class="gros">3:00</b><p><strong>{t('One puzzle after another', 'Les puzzles s’enchaînent', 'Un problema tras otro')}</strong>{t('Harder and harder.', 'De plus en plus durs.', 'Cada vez más difíciles.')}</p></li>
          <li><b class="gros">+3 s</b><p><strong>{t('Five solved in a row', 'Cinq réussites d’affilée', 'Cinco aciertos seguidos')}</strong>{t('Then at 12, 20 and 30, up to +10 s.', 'Puis à 12, 20 et 30, jusqu’à +10 s.', 'Luego a los 12, 20 y 30, hasta +10 s.')}</p></li>
          <li><b class="gros">−10 s</b><p><strong>{t('One mistake', 'Une erreur', 'Un error')}</strong>{t('And your streak starts over.', 'Et la série repart de zéro.', 'Y la racha vuelve a cero.')}</p></li>
        </ul>
        {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
      </div>
      <div class="pied"><button class="bouton fort geant" onclick={go} disabled={etat === 'charge'}>{etat === 'charge' ? t('Getting puzzles ready', 'Je prépare les puzzles', 'Preparando los problemas') : lancer}</button></div>
    {:else if etat === 'jeu'}
      <div class="temps"><span aria-label={mm}>{#each mm as c}<i class:p={c === ':'}>{c}</i>{/each}</span>{#if bonus}{#key bonus.id}<em class:bon={bonus.bon}>{bonus.t}</em>{/key}{/if}</div>
      <div class="nombres"><div><b class="gros">{score}</b><span>{t('solved', `résolu${s(score)}`, score === 1 ? 'resuelto' : 'resueltos')}</span></div><div><b class="gros">{combo}</b><span>{t('in a row', 'd’affilée', combo === 1 ? 'seguido' : 'seguidos')}</span></div></div>
      <div class="palier"><span class="crans" aria-hidden="true">{#each Array(prochain.c - precedent) as _, i}<i class:f={i < combo - precedent}></i>{/each}</span><span class="petit"><strong>+{prochain.s} s</strong> {t(`in ${prochain.c - combo} more`, `dans ${prochain.c - combo}`, `en ${prochain.c - combo} más`)}</span></div>
      <div class="corps plein">{@render historique()}</div>
    {:else}
      <div class="corps plein">
        <div class="compte score"><b class="gros">{score}</b><p><strong>{record ? t('New record', 'Nouveau record', 'Nuevo récord') : score >= profil.rafale.record * 0.8 && score ? t('So close to your best', 'Tout près du record', 'Muy cerca del récord') : termine}</strong>{record ? t('Next time, you’ll have to beat it.', 'Il faudra faire mieux la prochaine fois.', 'La próxima vez tendrás que superarlo.') : t(`Record to beat: ${profil.rafale.record}`, `Record à battre : ${profil.rafale.record}`, `Récord a batir: ${profil.rafale.record}`)}</p></div>
        <div class="nombres bord"><div><b class="gros">{rates}</b><span>{t('missed', `raté${s(rates)}`, rates === 1 ? 'fallado' : 'fallados')}</span></div><div><b class="gros">{mieux}</b><span>{t('best streak', 'meilleure série', 'mejor racha')}</span></div></div>
        {@render historique()}
      </div>
      <div class="pied"><button class="bouton fort geant" onclick={go}>{rejouer}</button>{#if rates}<button class="lien autre" onclick={() => aller({ nom: 'puzzles' })}>{t('Missed ones are waiting in Revenge', 'Les ratés t’attendent dans Revanche', 'Los fallados te esperan en Revancha')}</button>{/if}</div>
    {/if}
  </section>
</div>

<style>
  .vide { display: none; }
  .et { margin-left: auto; color: var(--sur-sol2); font-weight: 600; }
  /* les règles, en grands chiffres, réparties sur la hauteur */
  .regles { flex: 0 1 430px; list-style: none; padding: 0; margin: -17px -18px 0; display: grid; }
  .regles li { display: grid; align-content: center; gap: 9px; padding: 14px 18px; border-bottom: 1px solid var(--trait); }
  .regles .gros { font-size: clamp(44px, 4.3vw, 64px); }
  .regles p { color: var(--texte2); }
  .regles strong { display: block; font-size: var(--t3); color: var(--texte); }
  .temps { flex: none; padding: 20px 18px 16px; display: flex; align-items: baseline; gap: 13px; font-size: clamp(92px, 7.6vw, 116px); font-weight: 850; font-stretch: 118%; line-height: 1; letter-spacing: -0.045em; margin-left: -0.04em; }
  .temps i { display: inline-block; width: 0.63em; text-align: center; font-style: normal; }
  .temps i.p { width: 0.32em; }
  .urgent .temps > span { color: var(--mal); }
  .temps em { font-style: normal; font-size: var(--t2); font-weight: 780; letter-spacing: 0; color: var(--mal); animation: monte 1.4s var(--doux) forwards; }
  .temps em.bon { color: var(--bien); }
  @keyframes monte { 0% { translate: 0 8px; opacity: 0; } 20%, 75% { translate: 0; opacity: 1; } 100% { opacity: 0; translate: 0 -8px; } }
  .palier { flex: none; display: flex; align-items: center; gap: 12px; padding: 14px 18px 0; }
  .crans { flex: 1; display: flex; gap: 4px; }
  .crans i { flex: 1; height: 5px; border-radius: 1px; background: var(--creux2); }
  .crans .f { background: var(--accent); }
  .plein { padding-bottom: 0; }
  /* les places vides mènent au record */
  .barres i { position: relative; flex: 1 1 0; min-width: 2px; height: 5px; background: var(--creux2); }
  .barres .but { background: #868e96; }
  .barres .but::after { content: 'Record'; position: absolute; right: 0; bottom: calc(100% + 6px); font: 600 var(--t5)/1 'Mona Sans Variable', sans-serif; color: var(--texte2); }
  .barres { flex: 1; min-height: 60px; margin-top: 6px; padding: 24px 18px 0; display: flex; align-items: flex-end; gap: 3px; }
  .barres span { position: relative; flex: 1 1 0; min-width: 2px; background: linear-gradient(#ff8b78, #7a2519); transform-origin: 50% 100%; animation: pousse 0.35s var(--doux); }
  .barres .ok { background: linear-gradient(#7fd296, #1d4f2d); }
  .barres em { position: absolute; left: 0; bottom: calc(100% + 5px); font-style: normal; font-size: var(--t5); font-weight: 700; line-height: 1; display: none; }
  .barres span:last-child em { display: block; }
  @keyframes pousse { from { scale: 1 0; } }
  .score .gros { font-size: clamp(92px, 7.6vw, 116px); }
  .autre { justify-self: center; }
</style>
