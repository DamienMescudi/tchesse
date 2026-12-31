<script lang="ts">
  // Sous l'échiquier : à qui de jouer.
  import type { Color } from '../lib/chess';
  import { t } from '../lib/langue.svelte';
  import Piece from './Piece.svelte';
  let { camp, texte }: { camp: Color; texte?: string } = $props();
</script>
<div class="bande"><span class="case-p" class:n={camp === 'black'}><Piece role="king" noir={camp === 'black'} /></span><strong>{texte ?? (camp === 'white' ? t('White to move', 'Aux Blancs de jouer', 'Juegan las blancas') : t('Black to move', 'Aux Noirs de jouer', 'Juegan las negras'))}</strong></div>
