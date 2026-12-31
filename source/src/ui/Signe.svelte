<script lang="ts">
  import { signeSvg } from '../lib/signes';
  import type { Verdict } from '../lib/report';
  let { v, taille = 26 }: { v: Verdict; taille?: number } = $props();
</script>
<svg class="signe" viewBox="0 0 40 40" width={taille} height={taille} aria-hidden="true">{@html signeSvg(v)}</svg>
<style>.signe { display: block; flex: none; }</style>
