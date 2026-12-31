<script lang="ts">
  import { toutEffacer } from '../lib/backend';
  import { lireErreur } from '../lib/erreurs';
  import { groupeSon, profil, sauver, toutSon, volumeSon } from '../lib/etat.svelte';
  import { langue, LANGUES, t } from '../lib/langue.svelte';
  import { damier, JEUX, PLATEAUX } from '../lib/palettes';
  import { parties, rafraichir } from '../lib/parties.svelte';
  import { changerLangue } from '../lib/rapports';
  import { EXEMPLES, exemple, GROUPES, type Groupe } from '../lib/son';
  import Plateau from './Plateau.svelte';
  import Piece from './Piece.svelte';
  import Icone from './Icone.svelte';
  import Pseudo from './Pseudo.svelte';
  import MiseAJour from './MiseAJour.svelte';
  import Stockfish from './Stockfish.svelte';

  type Onglet = 'apparence' | 'general';
  const ONGLETS = $derived<[Onglet, string][]>([['apparence', t('Appearance', 'Apparence', 'Aspecto')], ['general', t('General', 'Général', 'General')]]);
  let onglet = $state<Onglet>(profil.pseudo ? 'apparence' : 'general');
  let etat = $state<'' | 'cherche' | 'ok' | 'non'>('');
  async function compte() {
    if (!profil.pseudo) return void ((etat = ''), rafraichir());
    etat = 'cherche';
    await rafraichir(true);
    etat = parties.erreur ? 'non' : 'ok';
  }
  function perso(k: 'clair' | 'fonce', v: string) {
    profil.perso[k] = v;
    profil.plateau = 'perso';
    sauver();
  }
  const SONS: Record<Groupe, () => [nom: string, dit: string]> = {
    coups: () => [t('Moves', 'Coups', 'Jugadas'), t('Moves, captures, castling, premoves, promotions.', 'Coups, prises, roques, pré-moves, promotions.', 'Jugadas, capturas, enroques, premoves, promociones.')],
    echec: () => [t('Check', 'Échec', 'Jaque'), t('A low note when a king is in check.', 'Une note grave quand un roi est en échec.', 'Una nota grave cuando un rey está en jaque.')],
    resultats: () => [t('Results', 'Résultats', 'Resultados'), t('Win, loss, draw, puzzle solved or missed.', 'Victoire, défaite, nulle, puzzle réussi ou raté.', 'Victoria, derrota, tablas, problema resuelto o fallado.')],
    alertes: () => [t('Alerts', 'Alertes', 'Avisos'), t('Last ten seconds, new rank, analysis ready.', 'Dix dernières secondes, nouveau rang, analyse prête.', 'Últimos diez segundos, nuevo rango, análisis listo.')],
  };
  // remettre un son le fait entendre
  function tout() {
    toutSon(!profil.son);
    if (profil.son) exemple();
  }
  function groupe(g: Groupe) {
    groupeSon(g, !profil.sons[g]);
    if (profil.sons[g]) EXEMPLES[g]();
  }
  // tout effacer se confirme : le premier clic ne fait que demander
  let zero = $state<'' | 'demande' | 'efface'>('');
  let rate = $state.raw<unknown>(null);
  async function effacer() {
    zero = 'efface';
    try {
      await toutEffacer();
    } catch (e) {
      zero = '';
      rate = e;
    }
  }
  const PROF = $derived<[number, string, string][]>([
    [16, t('Quick', 'Rapide', 'Rápida'), t('A few seconds per game. Sees blunders and common tactics.', 'Quelques secondes par partie. Voit les gaffes et les tactiques courantes.', 'Unos segundos por partida. Ve los errores graves y las tácticas comunes.')],
    [20, t('Deep', 'Profonde', 'Profunda'), t('Under a minute. Also sees hidden ideas.', 'Moins d’une minute. Voit aussi les idées cachées.', 'Menos de un minuto. También ve las ideas ocultas.')],
    [24, t('Extreme', 'Extrême', 'Extrema'), t('Several minutes. For the games that really matter.', 'Plusieurs minutes. Pour les parties qui comptent vraiment.', 'Varios minutos. Para las partidas que de verdad importan.')],
  ]);
  // une belle position pour juger : l'Immortelle de Kasparov, juste avant Txd4
  const FEN = 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 0 24';
</script>

<div class="scene">
  <section class="jeu"><div class="bande"></div><div class="pl"><Plateau fen={FEN} /></div></section>
  <section class="panneau">
    <div class="onglets" role="tablist">{#each ONGLETS as [id, nom]}<button role="tab" aria-selected={onglet === id} class:on={onglet === id} onclick={() => (onglet = id)}>{nom}</button>{/each}</div>
    <div class="corps">
      {#if onglet === 'apparence'}
        <div class="bloc"><h2>{t('Board', 'Échiquier', 'Tablero')}</h2>
          <div class="plats">{#each PLATEAUX as p}<button class:on={profil.plateau === p.id} aria-pressed={profil.plateau === p.id} onclick={() => ((profil.plateau = p.id), sauver())}><span class="ech" style="background-image:{damier(p.clair, p.fonce)}"></span>{p.nom}</button>{/each}</div>
          <div class="perso" class:on={profil.plateau === 'perso'}><button class="bouton mini" onclick={() => ((profil.plateau = 'perso'), sauver())}>{t('My colors', 'Mes couleurs', 'Mis colores')}</button><label><input type="color" value={profil.perso.clair} oninput={(e) => perso('clair', e.currentTarget.value)} />{t('Light', 'Claires', 'Claras')}</label><label><input type="color" value={profil.perso.fonce} oninput={(e) => perso('fonce', e.currentTarget.value)} />{t('Dark', 'Foncées', 'Oscuras')}</label></div></div>
        <div class="bloc"><h2>{t('Pieces', 'Pièces', 'Piezas')}</h2>
          <div class="plats">{#each JEUX as j}<button class:on={profil.pieces === j.id} aria-pressed={profil.pieces === j.id} onclick={() => ((profil.pieces = j.id), sauver())}><span class="ech duo"><b><Piece role="knight" jeu={j.id} /></b><b class="s"><Piece role="queen" noir jeu={j.id} /></b></span>{j.nom}</button>{/each}</div></div>
      {:else}
        <div class="bloc"><h2>{t('Language', 'Langue', 'Idioma')}</h2>
          <div class="segments" role="radiogroup" aria-label={t('Language', 'Langue', 'Idioma')}>{#each LANGUES as [code, nom]}<button role="radio" lang={code} aria-checked={langue() === code} class:on={langue() === code} onclick={() => changerLangue(code)}>{nom}</button>{/each}</div></div>
        <div class="bloc"><h2>{t('Your Chess.com username', 'Ton pseudo Chess.com', 'Tu usuario de Chess.com')}</h2><p class="doux">{t('It’s all it takes to read your public games. No password.', 'Il suffit pour lire tes parties publiques. Pas de mot de passe.', 'Basta para leer tus partidas públicas. Sin contraseña.')}</p>
          <Pseudo geste={etat === 'cherche' ? t('Checking…', 'Je vérifie…', 'Comprobando…') : t('Save', 'Enregistrer', 'Guardar')} onvalide={compte} />
          {#if etat === 'ok'}{@const k = parties.liste.length}<p class="ok" role="status"><Icone nom="check" taille={17} />{t(`${k} game${k === 1 ? '' : 's'} found.`, `${k} partie${k > 1 ? 's trouvées' : ' trouvée'}.`, `${k} partida${k === 1 ? ' encontrada' : 's encontradas'}.`)}</p>{:else if etat === 'non'}<p class="erreur" role="alert">{parties.erreur}</p>{/if}</div>
        <div class="bloc"><h2>{t('Analysis depth', 'Profondeur de l’analyse', 'Profundidad del análisis')}</h2>
          <div class="prof" role="radiogroup" aria-label={t('Analysis depth', 'Profondeur d’analyse', 'Profundidad del análisis')}>{#each PROF as [d, nom, dit]}<button role="radio" aria-checked={profil.profondeur === d} class:on={profil.profondeur === d} onclick={() => ((profil.profondeur = d), sauver())}><i></i><span><strong>{nom}</strong><span class="petit doux">{dit}</span></span></button>{/each}</div></div>
        <div class="bloc"><h2>{t('Sounds', 'Sons', 'Sonidos')}</h2>
          <div class="vol"><Icone nom={profil.son && profil.volume > 0 ? 'son' : 'muet'} taille={20} /><input type="range" min="0" max="1" step="0.05" value={profil.son ? profil.volume : 0} style="--v:{(profil.son ? profil.volume : 0) * 100}%" oninput={(e) => volumeSon(+e.currentTarget.value)} onchange={exemple} aria-label={t('Volume', 'Volume', 'Volumen')} /></div>
          <div class="sons">
            <button class="bascule" role="switch" aria-checked={profil.son} onclick={tout}><strong>{t('All sounds', 'Tous les sons', 'Todos los sonidos')}</strong><i></i></button>
            {#each GROUPES as g}{@const [nom, dit] = SONS[g]()}<button class="bascule" role="switch" aria-checked={profil.sons[g]} disabled={!profil.son} onclick={() => groupe(g)}><span><strong>{nom}</strong><span class="petit doux">{dit}</span></span><i></i></button>{/each}
          </div></div>
        <div class="bloc"><h2>{t('Updates', 'Mises à jour', 'Actualizaciones')}</h2><MiseAJour /></div>
        <div class="bloc"><h2>Stockfish</h2><Stockfish /></div>
        <div class="bloc"><h2>{t('Reset', 'Remise à zéro', 'Empezar de cero')}</h2>
          {#if zero}
            <p role="alert">{t('Your username, analyzed games, puzzles, ranks and settings will be erased for good.', 'Ton pseudo, tes parties analysées, tes puzzles, tes rangs et tes réglages seront effacés pour de bon.', 'Tu usuario, tus partidas analizadas, tus problemas, tus rangos y tus ajustes se borrarán para siempre.')}</p>
            <div class="sur"><button class="bouton" disabled={zero === 'efface'} onclick={() => (zero = '')} {@attach (el) => el.focus()}>{t('Cancel', 'Annuler', 'Cancelar')}</button><button class="bouton danger" disabled={zero === 'efface'} onclick={effacer}>{t('Yes, erase everything', 'Oui, tout effacer', 'Sí, borrar todo')}</button></div>
          {:else}
            <p class="doux">{t('Erases all your data and starts over, as if you’d never opened the app.', 'Efface toutes tes données et repart comme à la première ouverture.', 'Borra todos tus datos y vuelve a empezar como la primera vez.')}</p>
            <button class="bouton seul" onclick={() => ((zero = 'demande'), (rate = null))}>{t('Erase everything', 'Tout effacer', 'Borrar todo')}</button>
            {#if rate}<p class="erreur" role="alert">{t('Not everything could be erased.', 'Tout n’a pas pu être effacé.', 'No se ha podido borrar todo.')} {lireErreur(rate)}</p>{/if}
          {/if}</div>
      {/if}
    </div>
  </section>
</div>

<style>
  .corps { gap: 24px; }
  h2 { font-size: var(--t3); }
  .bloc { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .plats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
  .plats button { display: grid; gap: 5px; justify-items: center; font-size: var(--t5); font-weight: 650; color: var(--texte2); }
  .plats button:hover, .plats .on { color: var(--texte); }
  .ech { width: 100%; aspect-ratio: 1.15; border-radius: 3px; background-size: 100% 100%; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12); overflow: hidden; }
  .duo { display: grid; grid-template-columns: 1fr 1fr; aspect-ratio: 1.5; }
  .duo b { background: var(--fonce); display: grid; align-items: center; min-width: 0; }
  .duo .s { background: var(--clair); }
  .plats button:hover > .ech { box-shadow: 0 0 0 2px var(--panneau), 0 0 0 4px var(--nul); }
  .plats .on > .ech { box-shadow: 0 0 0 2px var(--panneau), 0 0 0 4px var(--prim) !important; }
  .perso { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 3px; background: var(--creux); }
  .perso.on { box-shadow: inset 0 0 0 2px var(--prim); }
  .perso label { display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; }
  input[type='color'] { appearance: none; width: 27px; height: 27px; padding: 0; border: 0; border-radius: 3px; overflow: hidden; background: none; cursor: pointer; }
  input[type='color']::-webkit-color-swatch-wrapper { padding: 0; }
  input[type='color']::-webkit-color-swatch { border: 0; }
  .vol { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 13px; }
  input[type='range'] { appearance: none; height: 8px; border-radius: 3px; background: linear-gradient(var(--prim), var(--prim)) 0 0 / var(--v) 100% no-repeat, var(--creux2); cursor: pointer; }
  input[type='range']::-webkit-slider-thumb { appearance: none; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.4), inset 0 0 0 1px rgb(0 0 0 / 0.1); }
  .sons { display: grid; border-top: 1px solid var(--trait); }
  .sons .bascule { justify-content: space-between; gap: 14px; padding: 9px 0; border-bottom: 1px solid var(--trait); border-radius: 0; font-weight: 500; }
  .sons .bascule > span { display: grid; }
  .sons .bascule:disabled { opacity: 0.4; }
  .seul { justify-self: start; min-width: 130px; }
  .sur { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
  .danger { background: var(--rouge); color: #fff; }
  .danger:hover:not(:disabled) { background: #ea5540; }
  .danger:active:not(:disabled) { background: #b93522; }
  .prof { display: grid; gap: 7px; }
  .prof button { display: grid; grid-template-columns: 18px 1fr; gap: 12px; align-items: center; padding: 12px 13px; border-radius: 3px; background: var(--creux); }
  .prof button:hover:not(.on) { background: var(--creux2); }
  .prof .on { background: var(--choisi); box-shadow: inset 0 0 0 2px var(--prim); }
  .prof i { width: 18px; height: 18px; border-radius: 50%; background: var(--panneau); box-shadow: inset 0 0 0 2px var(--nul); }
  .prof .on i { box-shadow: inset 0 0 0 5px var(--prim); }
  .prof button > span { display: grid; }
  .ok { display: flex; align-items: center; gap: 8px; font-weight: 650; color: var(--bien); }
</style>
