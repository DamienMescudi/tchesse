<script lang="ts">
  import { t } from '../lib/langue.svelte';
  import Icone from './Icone.svelte';
  let { issue }: { issue: 'gagne' | 'perdu' | 'nul' } = $props();
</script>
<span class="issue {issue}" title={issue === 'gagne' ? t('Won', 'Gagnée', 'Ganada') : issue === 'perdu' ? t('Lost', 'Perdue', 'Perdida') : t('Draw', 'Nulle', 'Tablas')}><Icone nom={issue === 'gagne' ? 'plus' : issue === 'perdu' ? 'moins' : 'egal'} taille={13} /></span>
