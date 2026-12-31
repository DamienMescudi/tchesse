<script lang="ts">
  // Dans les réglages : la version installée, et la suivante quand elle est sortie.
  import { mega, t } from '../lib/langue.svelte';
  import { chercher, installer, maj, relancer } from '../lib/maj.svelte';
  import Icone from './Icone.svelte';
  import Telechargement from './Telechargement.svelte';
</script>

{#if maj.occupe}
  <Telechargement nom={t('Downloading the update', 'Téléchargement de la mise à jour', 'Descargando la actualización')} part={maj.part} controle={maj.etape === 'controle'} />
{:else if maj.etape === 'prete' && maj.neuve}
  <p class="doux">{t(`Version ${maj.neuve.nom} is ready. It will open next time, or right now.`, `La version ${maj.neuve.nom} est prête. Elle s’ouvrira la prochaine fois, ou tout de suite.`, `La versión ${maj.neuve.nom} está lista. Se abrirá la próxima vez, o ahora mismo.`)}</p>
  <button class="bouton seul" onclick={relancer}>{t('Restart now', 'Redémarrer maintenant', 'Reiniciar ahora')}</button>
{:else if maj.neuve}
  <p class="doux">{t(`Version ${maj.neuve.nom} is out. You have ${maj.ici}. Your games and settings stay as they are.`, `La version ${maj.neuve.nom} est sortie. Tu as la ${maj.ici}. Tes parties et tes réglages ne bougent pas.`, `Ha salido la versión ${maj.neuve.nom}. Tienes la ${maj.ici}. Tus partidas y ajustes no cambian.`)}</p>
  <button class="bouton seul" onclick={installer}>{t('Install', 'Installer', 'Instalar')} ({mega(maj.neuve.octets)})</button>
{:else if maj.etape === 'jour'}
  <p class="ok" role="status"><Icone nom="check" taille={17} />{t(`${maj.ici} is the latest version.`, `La ${maj.ici}, c’est la dernière version.`, `La ${maj.ici} es la última versión.`)}</p>
{:else}
  <p class="doux">{t(`You have version ${maj.ici}. The app looks for a new one each time it opens.`, `Tu as la version ${maj.ici}. Le logiciel regarde à chaque ouverture s’il y en a une nouvelle.`, `Tienes la versión ${maj.ici}. El programa busca una nueva cada vez que se abre.`)}</p>
  <button class="bouton seul" disabled={maj.etape === 'cherche'} onclick={chercher}>{maj.etape === 'cherche' ? t('Checking…', 'Je regarde…', 'Buscando…') : t('Check for updates', 'Chercher une mise à jour', 'Buscar actualizaciones')}</button>
{/if}
{#if maj.erreur}<p class="erreur" role="alert">{maj.erreur}</p>{/if}

<style>
  .seul { justify-self: start; min-width: 130px; }
  .ok { display: flex; align-items: center; gap: 8px; font-weight: 650; color: var(--bien); }
</style>
