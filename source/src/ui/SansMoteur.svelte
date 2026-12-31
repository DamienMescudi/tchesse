<script lang="ts">
  // Premier lancement sans Stockfish : l'affiche, et un seul bouton pour aller le chercher.
  import { t } from '../lib/langue.svelte';
  import { moteur } from '../lib/stockfish.svelte';
  import Oeuvre from './Oeuvre.svelte';
  import Stockfish from './Stockfish.svelte';
  let { onpret }: { onpret: () => void } = $props();
  $effect(() => {
    if (moteur.etape === 'fini') onpret();
  });
</script>

<main>
  <div class="fond"><Oeuvre piece="cavalier" effet="eclats" miroir coupe={0.49} x={0.3} /></div>
  <section>
    <h1>{t('Stockfish is missing', 'Il manque Stockfish', 'Falta Stockfish')}</h1>
    <p>{t('It’s the free engine behind your analyses. I get it from its official page, check the file, and that’s it: about 80 MB, just once.', 'C’est le moteur gratuit qui calcule tes analyses. Je le prends sur sa page officielle, je vérifie le fichier, et c’est fini : environ 80 Mo, une seule fois.', 'Es el motor gratuito que calcula tus análisis. Lo descargo de su página oficial, compruebo el archivo y listo: unos 80 MB, una sola vez.')}</p>
    <Stockfish />
  </section>
</main>

<style>
  main { flex: 1; min-height: 0; position: relative; overflow: hidden; }
  .fond { position: absolute; inset: 18px 0 22px; }
  section { position: absolute; right: 40px; bottom: clamp(27px, 4.62vh, 50px); width: min(440px, 42vw); display: grid; gap: 16px; }
  h1 { font-size: clamp(30px, 3.1vw, 54px); font-weight: 860; font-stretch: 125%; letter-spacing: -0.035em; line-height: 1; text-shadow: 0 0 29px var(--sol), 0 0 10px var(--sol); }
  p { font-weight: 600; line-height: 1.35; text-shadow: 0 0 10px var(--sol), 0 0 4px var(--sol); }
</style>
