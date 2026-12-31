<script lang="ts">
  // La version de Stockfish et son téléchargement : dans les réglages, et au premier lancement quand il n'est pas là.
  import { mega, t } from '../lib/langue.svelte';
  import { chercher, installer, MESURE, moteur, plusRecent } from '../lib/stockfish.svelte';
  import Icone from './Icone.svelte';
  import Telechargement from './Telechargement.svelte';
  const occupe = $derived(moteur.etape === 'charge' || moteur.etape === 'controle');
</script>

{#if occupe}
  <Telechargement nom={t('Downloading Stockfish', 'Téléchargement de Stockfish', 'Descargando Stockfish')} part={moteur.part} controle={moteur.etape === 'controle'} />
{:else if !moteur.nom}
  <button class="bouton fort premier" onclick={installer}>{t('Download Stockfish', 'Télécharger Stockfish', 'Descargar Stockfish')}</button>
{:else if moteur.etape === 'neuf' && moteur.neuf}
  <p class="doux">{t(`${moteur.neuf.nom} is out. You have ${moteur.nom}.`, `${moteur.neuf.nom} est sorti. Tu as ${moteur.nom}.`, `Ha salido ${moteur.neuf.nom}. Tienes ${moteur.nom}.`)}{#if plusRecent(moteur.neuf.nom)}{' '}{t(`The bots were tuned with Stockfish ${MESURE}, so their level may shift a little.`, `Les bots ont été réglés avec Stockfish ${MESURE} : leur niveau peut bouger un peu.`, `Los bots se ajustaron con Stockfish ${MESURE}: su nivel puede variar un poco.`)}{/if}</p>
  <button class="bouton seul" onclick={installer}>{t('Install', 'Installer', 'Instalar')} {moteur.neuf.nom} ({mega(moteur.neuf.octets)})</button>
{:else}
  {#if moteur.etape === 'jour' || moteur.etape === 'fini'}
    <p class="ok" role="status"><Icone nom="check" taille={17} />{moteur.etape === 'fini' ? t(`${moteur.nom} is installed.`, `${moteur.nom} est installé.`, `${moteur.nom} está instalado.`) : t(`${moteur.nom} is the latest version.`, `${moteur.nom}, c’est la dernière version.`, `${moteur.nom} es la última versión.`)}</p>
  {:else}
    <p class="doux">{t(`${moteur.nom} runs your analyses and lets the bots see the board.`, `${moteur.nom} calcule tes analyses et sert d’yeux aux bots.`, `${moteur.nom} calcula tus análisis y permite a los bots ver el tablero.`)}</p>
    <button class="bouton seul" disabled={moteur.etape === 'cherche'} onclick={chercher}>{moteur.etape === 'cherche' ? t('Checking…', 'Je regarde…', 'Buscando…') : t('Check for updates', 'Chercher une mise à jour', 'Buscar actualizaciones')}</button>
  {/if}
{/if}
{#if moteur.erreur}<p class="erreur" role="alert">{moteur.erreur}</p>{/if}

<style>
  .seul { justify-self: start; min-width: 130px; }
  .premier { height: 44px; min-width: 210px; justify-self: start; font-size: var(--t3); font-weight: 720; }
  .ok { display: flex; align-items: center; gap: 8px; font-weight: 650; color: var(--bien); }
</style>
