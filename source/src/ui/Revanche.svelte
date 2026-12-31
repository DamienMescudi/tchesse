<script lang="ts">
  import { affronter, fantomesDus, noter, profil, titrePerso, type Fantome } from '../lib/etat.svelte';
  import { t } from '../lib/langue.svelte';
  import { aller } from '../lib/nav.svelte';
  import type { Color } from '../lib/chess';
  import Resoudre from './Resoudre.svelte';
  import Bilan from './Bilan.svelte';
  import Affiche from './Affiche.svelte';
  import Icone from './Icone.svelte';
  import Mini from "./Mini.svelte";
  import Tete from './Tete.svelte';
  import Trait from './Trait.svelte';
  import San from './San.svelte';

  let file = $state.raw<Fantome[]>(fantomesDus().slice(0, 20));
  let k = $state(0);
  let fini = $state<null | { ok: boolean; sort: string }>(null);
  let chasses = $state(0);
  let camp = $state<Color>('white');
  const f = $derived(file[k]);
  function fin(ok: boolean) {
    const sort = affronter(f.p.id, ok);
    if (ok) noter(f.p, true, false);
    if (sort === 'chasse') chasses++;
    fini = { ok, sort };
  }
  function suivant() {
    fini = null;
    k++;
  }
  const passer = () => (file = [...file.slice(0, k), ...file.slice(k + 1), file[k]]);
  // un puzzle Lichess commence par le coup d'en face, une gaffe de partie non
  const noirs = (p: Fantome['p']) => p.fen.split(' ')[1] === (p.perso ? 'b' : 'w');
  function touche(e: KeyboardEvent) {
    if (fini && (e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).tagName !== 'BUTTON') (e.preventDefault(), suivant());
  }
  const TXT = $derived<Record<string, string>>({
    chasse: t('Got it for good. This puzzle won’t come back.', 'Acquis. Ce puzzle ne reviendra plus.', 'Dominado. Este problema ya no volverá.'),
    recule: t('It’ll be back in a few days, to check that it stuck.', 'Il reviendra dans quelques jours, pour vérifier que c’est acquis.', 'Volverá dentro de unos días, para comprobar que lo dominas.'),
    revient: t('It’ll be back in a little while.', 'Il reviendra tout à l’heure.', 'Volverá dentro de un rato.'),
  });
  const niveau = (n: number) => t(`Rating ${n}`, `Niveau ${n}`, `Nivel ${n}`);
  const blancs = $derived(camp === 'white');
  /** ce qui attend encore, une fois la file finie */
  const reste = $derived.by(() => {
    const n = profil.fantomes.length, un = n === 1;
    if (file.length) return (chasses ? t(`${chasses} learned for good. `, `${chasses} acquis pour de bon. `, `${chasses} ${chasses > 1 ? 'dominados' : 'dominado'} para siempre. `) : '') + t(`${n} will be back over the next hours and days.`, `${n} ${un ? 'reviendra' : 'reviendront'} dans les heures et les jours qui viennent.`, `${n} ${un ? 'volverá' : 'volverán'} en las próximas horas y días.`);
    if (n) return t(`${n} ${un ? 'puzzle' : 'puzzles'} will be back a little later.`, `${n} ${un ? 'puzzle reviendra' : 'puzzles reviendront'} un peu plus tard.`, `${n} ${un ? 'problema volverá' : 'problemas volverán'} un poco más tarde.`);
    return t('The puzzles you miss and the blunders from your analyzed games will show up here.', 'Les puzzles que tu rates et les gaffes de tes parties analysées arriveront ici.', 'Aquí llegarán los problemas que falles y los errores graves de tus partidas analizadas.');
  });
</script>

<svelte:window onkeydown={touche} />
<div class="scene">
  <section class="jeu" class:plein={!f}>
    {#if f}<div class="bande"><strong>{f.p.perso ? t('From your game', 'Tirée de ta partie', 'De tu partida') : t('Missed puzzle', 'Puzzle raté', 'Problema fallado')}</strong><span class="et">{f.p.perso ? titrePerso(f.p.perso) : niveau(f.p.rating)}</span></div>{/if}
    <div class="pl" class:vide={!f}>{#if f}{#key f.p.id + k}<Resoudre puzzle={f.p} onfin={fin} onpret={(c) => (camp = c)} />{/key}{/if}</div>
    {#if !f}<Affiche piece="cavalier" effet="fil" mot={file.length ? t('Finished', 'Terminé', 'Terminado') : t('Revenge', 'Revanche', 'Revancha')} />{/if}
    {#if f}<Trait {camp} texte={fini ? t('Final position', 'Position finale', 'Posición final') : undefined} />{/if}
  </section>
  <section class="panneau">
    <Tete nom={t('Revenge', 'Revanche', 'Revancha')} piece="cavalier">{#if f}{t(`${k + 1} of ${file.length}`, `${k + 1} sur ${file.length}`, `${k + 1} de ${file.length}`)}{/if}</Tete>
    {#if f}
      {@const n = fini?.ok ? (fini.sort === 'chasse' ? 3 : f.etape) : f.etape}
      <div class="corps">
        {#if fini}<Bilan puzzle={f.p} ok={fini.ok} /><p class="suite">{TXT[fini.sort]}</p>
        {:else}
          <div class="phrase"><h2>{f.p.perso ? t('Your own blunder', 'Ta propre gaffe', 'Tu propio error grave') : t('You missed this one', 'Tu l’avais raté', 'Este lo fallaste')}</h2>
          {#if f.p.perso}{@const c = f.p.moves.length > 2 ? Math.ceil(f.p.moves.length / 2) : 0}<p>{t('You played', 'Tu avais joué', 'Jugaste')} <span class="puce"><San san={f.p.perso.joue} /></span>. {t(`Find something better for ${blancs ? 'White' : 'Black'}${c ? `, in ${c} moves` : ''}.`, `Trouve mieux avec les ${blancs ? 'Blancs' : 'Noirs'}${c ? `, en ${c} coups` : ''}.`, `Encuentra algo mejor con ${blancs ? 'blancas' : 'negras'}${c ? `, en ${c} jugadas` : ''}.`)}</p>{:else}<p>{t(`This time, find the right move for ${blancs ? 'White' : 'Black'}.`, `Cette fois, trouve le bon coup des ${blancs ? 'Blancs' : 'Noirs'}.`, `Esta vez, encuentra la jugada correcta de las ${blancs ? 'blancas' : 'negras'}.`)}</p>{/if}</div>
        {/if}
        <div class="ligne" style="--n:{n}" role="img" aria-label={t(`Solved ${n} of 3 times`, `${n} réussite${n > 1 ? 's' : ''} sur 3`, `${n} ${n === 1 ? 'acierto' : 'aciertos'} de 3`)}>
          {#each t(['Today', 'Next day', '3 days later'], ['Aujourd’hui', 'Le lendemain', '3 jours après'], ['Hoy', 'Un día después', '3 días después']) as jour, i}<span class:f={i < n} class:ici={i === n}><i>{#if i < n}<Icone nom="check" taille={14} />{:else}{i + 1}{/if}</i>{jour}</span>{/each}
        </div>
        {#if file.length > k + 1}<div class="file"><h3>{t('Up next', 'Ensuite', 'Después')}</h3><div>{#each file.slice(k + 1, k + 5) as x (x.p.id)}<span><Mini fen={x.p.fen} noirs={noirs(x.p)} /><em>{x.p.perso ? t('Your game', 'Ta partie', 'Tu partida') : niveau(x.p.rating)}</em></span>{/each}</div></div>{/if}
      </div>
      <div class="pied">{#if fini}<button class="bouton fort geant" onclick={suivant}>{t('Next', 'Suivant', 'Siguiente')}</button>{:else}<button class="bouton passe" disabled={k + 1 >= file.length} onclick={passer}>{t('Skip', 'Passer', 'Saltar')}</button>{/if}</div>
    {:else}
      <div class="rien"><Icone nom="check" taille={44} />
        <h2>{file.length ? t('Done for today', 'Terminé pour aujourd’hui', 'Terminado por hoy') : t('Nothing to replay', 'Rien à rejouer', 'Nada que repetir')}</h2>
        <p>{reste}</p>
        <button class="bouton" onclick={() => aller({ nom: 'puzzles' })}>{t('Choose another mode', 'Choisir un autre mode', 'Elegir otro modo')}</button></div>
    {/if}
  </section>
</div>

<style>
  .vide { display: none; }
  .et { margin-left: auto; color: var(--sur-sol2); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .passe { min-height: 44px; }
  .suite { font-weight: 700; }
  .file { display: grid; gap: 11px; margin: 0 -18px; padding: 15px 18px 0; border-top: 1px solid var(--trait); }
  .file > div { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px 12px; }
  .file span { display: grid; gap: 6px; }
  .file em { font-style: normal; font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  @media (max-height: 1000px) { .file span:nth-child(n + 3) { display: none; } }
  /* trois réussites pour l'acquérir : la même ligne que celle des rangs */
  .ligne { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); margin: 4px -18px 0; padding: 0 10px; }
  .ligne::before { content: ''; position: absolute; left: 0; right: 0; top: 17px; height: 1px; background: linear-gradient(90deg, #f2f4f5 calc((var(--n) + 0.5) * 33.3% - 30px), #3a4046 calc((var(--n) + 0.5) * 33.3% + 10px), transparent); }
  .ligne span { position: relative; display: grid; justify-items: center; gap: 8px; font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  .ligne i { width: 35px; height: 35px; display: grid; place-items: center; border-radius: 50%; font-style: normal; font-weight: 780; font-size: var(--t4); background: #16191b; box-shadow: inset 0 0 0 1px #3a4046, 0 0 0 5px var(--panneau); }
  .ligne .ici { color: var(--texte); }
  .ligne .ici i { background: linear-gradient(#fff, #aeb6bd); color: #0b0c0e; box-shadow: 0 0 0 5px var(--panneau), 0 0 24px 2px rgb(190 210 255 / 0.45); }
  .ligne .f i { background: #3FA15A; color: #fff; box-shadow: 0 0 0 5px var(--panneau); }
</style>
