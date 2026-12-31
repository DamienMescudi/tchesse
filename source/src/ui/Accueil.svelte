<script lang="ts">
  // L'affiche de ta dernière partie : le cavalier en plein écran, le résultat, un seul bouton.
  import { onMount } from 'svelte';
  import { readClipboard } from '../lib/backend';
  import { readGame, looksLikePgn, type ParsedGame } from '../lib/pgn';
  import { biblio, nouveauJour, profil } from '../lib/etat.svelte';
  import { mega, pourcent, t } from '../lib/langue.svelte';
  import { installer, maj, relancer, versionDe } from '../lib/maj.svelte';
  import { MOT, CADENCE, ficheDe, parties, quand, rafraichir, type Partie } from '../lib/parties.svelte';
  import { nomJoueur } from '../lib/bots/noms';
  import { aller } from '../lib/nav.svelte';
  import { lireRapport } from '../lib/rapports';
  import Icone from './Icone.svelte';
  import Mini from './Mini.svelte';
  import Oeuvre from './Oeuvre.svelte';
  import Pseudo from './Pseudo.svelte';
  import Telechargement from './Telechargement.svelte';

  let copie = $state.raw<{ g: ParsedGame; pgn: string } | null>(null);
  async function presse() {
    try {
      const s = await readClipboard();
      const g = looksLikePgn(s) ? readGame(s) : null;
      copie = g && !biblio.fiches.some((f) => f.id === g.id) && !parties.liste.some((p) => p.g.id === g.id) ? { g, pgn: s } : null;
    } catch {
      copie = null;
    }
  }
  function retour() {
    void rafraichir().then(presse);
  }
  onMount(() => {
    nouveauJour();
    retour();
  });
  async function ouvrir(p: Partie) {
    if (ficheDe(p)) {
      const r = await lireRapport(p.g.id);
      if (r) return aller({ nom: 'rapport', rapport: r });
    }
    aller({ nom: 'analyse', id: p.g.id, lance: true });
  }
  const der = $derived(profil.pseudo ? parties.liste[0] : undefined);
  const fin = (p: Partie): [string, string] => {
    const u = p.g.moves[p.g.moves.length - 1].uci;
    return [u.slice(0, 2), u.slice(2, 4)];
  };
  // ton Elo Chess.com en blitz et en rapide
  const elos = $derived((['blitz', 'rapid'] as const).flatMap((c) => {
    const p = parties.liste.find((x) => x.c.time_class === c), v = parties.elos[c] ?? p?.c[p.moi].rating;
    return v ? [{ c, v }] : [];
  }));
  // le cavalier se pousse vers la gauche quand le texte a besoin de la place
  let [L, H, bloc] = $state([0, 0, 0]);
  const x = $derived(L && bloc ? Math.max(0.16, Math.min(0.33, (L - 48 - bloc - 0.38 * H) / L)) : 0.33);
</script>

<svelte:window onfocus={retour} />
<div class="accueil" bind:clientWidth={L} bind:clientHeight={H}>
  <div class="fond"><Oeuvre piece="cavalier" effet="eclats" miroir coupe={0.49} {x} /></div>
  <div class="haut">
    {#if elos.length}<dl>{#each elos as e (e.c)}<div><dt>{CADENCE[e.c]}</dt><dd>{e.v}</dd></div>{/each}</dl>{/if}
    {#if maj.occupe}<div class="copie"><Telechargement nom={t('Downloading the update', 'Téléchargement de la mise à jour', 'Descargando la actualización')} part={maj.part} controle={maj.etape === 'controle'} /></div>
    {:else if maj.neuve && maj.etape === 'prete'}<div class="copie" role="status"><Icone nom="check" taille={18} /><span><strong>{t('Update ready', 'Mise à jour prête', 'Actualización lista')}</strong>{versionDe(maj.neuve.nom)}</span><button class="bouton mini fort" onclick={relancer}>{t('Restart', 'Redémarrer', 'Reiniciar')}</button></div>
    {:else if maj.neuve && !maj.tard}<div class="copie"><Icone nom={maj.erreur ? 'attention' : 'recharger'} taille={18} /><span class:long={maj.erreur}><strong>{maj.erreur ? t('Update not installed', 'Mise à jour pas installée', 'Actualización no instalada') : t('Update available', 'Mise à jour disponible', 'Actualización disponible')}</strong>{maj.erreur || `${versionDe(maj.neuve.nom)}, ${mega(maj.neuve.octets)}`}</span><button class="bouton mini fort" onclick={installer}>{maj.erreur ? t('Try again', 'Réessayer', 'Reintentar') : t('Install', 'Installer', 'Instalar')}</button><button class="rond tard" onclick={() => (maj.tard = true)} aria-label={t('Later', 'Plus tard', 'Más tarde')} title={t('Later', 'Plus tard', 'Más tarde')}><Icone nom="fermer" taille={13} /></button></div>{/if}
    {#if copie}<div class="copie"><Icone nom="coller" taille={18} /><span><strong>{t('Game copied', 'Partie copiée', 'Partida copiada')}</strong>{copie.g.white} {t('vs', 'contre', 'contra')} {copie.g.black}</span><button class="bouton mini" onclick={() => aller({ nom: 'analyse', pgn: copie!.pgn })}>{t('Open', 'Ouvrir', 'Abrir')}</button></div>{/if}
  </div>
  <div class="dernier" class:petit={!der} bind:clientWidth={bloc}>
    {#if der}
      {@const f = ficheDe(der)}
      <button class="ech" onclick={() => ouvrir(der)} aria-label={t('Open this game', 'Ouvrir cette partie', 'Abrir esta partida')}><Mini fen={der.g.fens[der.g.fens.length - 1]} noirs={der.moi === 'black'} dernier={fin(der)} /></button>
      <h1>{MOT[der.issue]}</h1>
      <p class="deux"><span>{t('against', 'contre', 'contra')} {nomJoueur(der.lui.nom, der.g.link)}</span><b>{quand(der.c.end_time)}{#if f?.precision != null}, {pourcent(Math.round(f.precision))} {t('accuracy', 'de précision', 'de precisión')}{/if}</b></p>
      <button class="bouton fort" onclick={() => ouvrir(der)}>{f ? t('View analysis', 'Voir l’analyse', 'Ver el análisis') : t('Analyze this game', 'Analyser cette partie', 'Analizar esta partida')}</button>
    {:else if profil.pseudo && parties.charge}
      <h1>{t('One moment', 'Un instant', 'Un momento')}</h1>
      <p>{t('Looking for your latest game on Chess.com.', 'Je cherche ta dernière partie sur Chess.com.', 'Busco tu última partida en Chess.com.')}</p>
    {:else}
      <!-- première ouverture, ou pseudo à corriger -->
      <h1>{profil.pseudo ? t('Nothing found', 'Rien trouvé', 'Sin resultados') : t('Welcome', 'Bienvenue', '¡Hola!')}</h1>
      <p role={profil.pseudo ? 'alert' : undefined}>{profil.pseudo ? parties.erreur : t('Enter your Chess.com username and your latest game will show up here. No password.', 'Écris ton pseudo Chess.com et ta dernière partie s’affichera ici. Pas de mot de passe.', 'Escribe tu usuario de Chess.com y tu última partida aparecerá aquí. Sin contraseña.')}</p>
      <div class="saisie"><Pseudo accueil geste={t('See my games', 'Voir mes parties', 'Ver mis partidas')} onvalide={() => rafraichir(true)} /></div>
    {/if}
  </div>
</div>

<style>
  .accueil { position: relative; height: 100%; overflow: hidden; }
  .fond { position: absolute; inset: 18px 0 22px; }
  .dernier { --mot: clamp(40px, 4.96vw, 87px); --cap: calc(var(--mot) * 0.73); font-size: var(--t3); position: absolute; right: 40px; bottom: clamp(27px, 4.62vh, 50px); display: grid; grid-template-columns: auto auto; column-gap: clamp(17px, 1.51vw, 27px); justify-items: start; pointer-events: none; }
  .dernier > * { grid-column: 2; }
  .dernier button, .saisie { pointer-events: auto; }
  /* l'échiquier fait exactement la hauteur du mot, de ses deux lignes et du bouton */
  .ech { grid-area: 1 / 1 / 4 / 2 !important; width: calc(var(--cap) + 15px + 2.6em + 18px + 44px); border-radius: 3px; transition: scale 0.2s var(--doux); }
  .ech:hover { scale: 1.03; }
  h1 { font-size: var(--mot); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 1; text-box: trim-both cap alphabetic; height: var(--cap); margin-left: -0.05em; white-space: nowrap; text-shadow: 0 0 29px var(--sol), 0 0 10px var(--sol); }
  p { width: 0; min-width: 100%; font-weight: 600; line-height: 1.3; margin-top: 15px; text-shadow: 0 0 10px var(--sol), 0 0 4px var(--sol); }
  .deux { height: 2.6em; width: auto; }
  .deux > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .deux b { font-weight: 600; font-size: var(--t4); line-height: 1.45; color: var(--sur-sol2); }
  .bouton { height: 44px; min-width: 185px; font-size: var(--t3); font-weight: 720; margin-top: 18px; }
  /* sans partie à montrer, le mot est plus discret : c'est le champ qu'on doit voir */
  .petit { --mot: clamp(30px, 3.1vw, 54px); font-size: var(--t4); }
  .saisie { width: 100%; min-width: 350px; margin-top: 16px; }
  .haut { position: absolute; right: 40px; top: calc(var(--titre-h) + 12px); display: grid; gap: 18px; justify-items: end; pointer-events: none; }
  dl { margin: 0; display: flex; gap: 26px; }
  dl div { display: grid; justify-items: end; gap: 3px; }
  dt { font-size: var(--t5); font-weight: 600; line-height: 1.2; color: var(--sur-sol2); }
  dd { margin: 0; font-size: clamp(20px, 1.5vw, 28px); font-weight: 760; font-stretch: 112%; letter-spacing: -0.01em; line-height: 1; font-variant-numeric: tabular-nums; }
  .copie { pointer-events: auto; display: flex; align-items: center; gap: 11px; max-width: 353px; padding: 10px 12px 10px 15px; background: var(--panneau); border-radius: 3px; }
  .copie span { flex: 1; min-width: 0; font-size: var(--t5); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .copie > :global(.charge) { flex: 1; min-width: 290px; padding: 4px 3px 6px 0; }
  .copie .long { white-space: normal; line-height: 1.35; }
  .copie .tard { width: 26px; height: 26px; margin: 0 -5px 0 -5px; }
  .copie strong { display: block; font-size: var(--t4); }
  .copie .bouton { height: auto; min-width: 0; margin: 0; font-size: var(--t5); }
</style>
