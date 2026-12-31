<script lang="ts">
  // Une pièce sculptée, plein cadre, dans une des quatre écritures.
  import { briser } from '../lib/eclats';
  import { ecrire, filer, saupoudrer, type Sculpture } from '../lib/oeuvre';
  let { piece, effet, mots = [], coupe, echelle, x, calme = false, miroir = false, teinte, sol = false }: { piece: Sculpture; effet: 'eclats' | 'fil' | 'texte' | 'grain'; mots?: string[]; coupe?: number; echelle?: number; x?: number; calme?: boolean; miroir?: boolean; teinte?: number; sol?: boolean } = $props();
  let cv = $state<HTMLCanvasElement>();
  $effect(() => {
    if (!cv) return;
    if (effet === 'eclats' || effet === 'fil') return (effet === 'fil' ? filer : briser)(cv, piece, { coupe, echelle, calme, miroir, teinte, sol, get x() { return x; } }); // x est relu à chaque image : le déplacer ne relance pas tout
    const c = cv;
    const tracer = () => void (effet === 'texte' ? ecrire(c, piece, mots, { echelle, x }) : saupoudrer(c, piece, { echelle, x }));
    let t: ReturnType<typeof setTimeout>;
    let fois = 0;
    const o = new ResizeObserver(() => (clearTimeout(t), (t = setTimeout(tracer, fois++ ? 120 : 0))));
    o.observe(c);
    return () => (clearTimeout(t), o.disconnect());
  });
</script>
{#key effet + piece}<canvas bind:this={cv} class={effet} aria-hidden="true"></canvas>{/key}
<style>
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .texte, .grain { animation: leve 0.5s ease-out; }
  @keyframes leve { from { opacity: 0; } }
</style>
