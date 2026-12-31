<script lang="ts">
  // Le champ qui demande le pseudo Chess.com : une seule barre, le nom à gauche, l'action à droite.
  import { profil, sauver } from '../lib/etat.svelte';
  import { t } from '../lib/langue.svelte';
  let { geste, accueil = false, onvalide }: { geste?: string; /** sur l'affiche de l'accueil */ accueil?: boolean; onvalide: () => void } = $props();
  let saisie = $state(profil.pseudo);
  let el: HTMLInputElement;
  // un pseudo déjà enregistré peut être effacé
  const vide = $derived(!saisie.trim() && !profil.pseudo);
  // sur l'accueil, il n'y a rien d'autre à faire : le curseur attend déjà
  $effect(() => { if (accueil) el.focus(); });
  function valider(e: SubmitEvent) {
    e.preventDefault();
    if (vide) return el.focus();
    profil.pseudo = saisie.trim();
    sauver();
    onvalide();
  }
</script>
<form class:accueil onsubmit={valider}>
  <input bind:this={el} bind:value={saisie} placeholder={t('Your Chess.com username', 'Ton pseudo Chess.com', 'Tu usuario de Chess.com')} maxlength="40" autocomplete="off" spellcheck="false" aria-label={t('Chess.com username', 'Pseudo Chess.com', 'Usuario de Chess.com')} />
  <button class="bouton fort" disabled={vide}>{geste ?? t('Confirm', 'Valider', 'Confirmar')}</button>
</form>
<style>
  form { position: relative; display: flex; width: 100%; height: 42px; overflow: hidden; border-radius: 3px; background: #15181a; box-shadow: inset 0 0 0 1px var(--relief-bord); transition: background 0.15s; }
  /* le même trait blanc que sur une tuile choisie */
  form::before { content: ''; position: absolute; z-index: 1; inset: 0 0 auto; height: 2px; background: #fff; scale: 0 1; transform-origin: 0 0; transition: scale 0.35s var(--doux); pointer-events: none; }
  form:focus-within { background: #1c2023; }
  form:focus-within::before { scale: 1; }
  input { flex: 1; min-width: 0; border: 0; background: none; padding: 0 14px; font-size: var(--t4); font-weight: 680; font-stretch: 108%; outline: none; user-select: text; }
  input::placeholder { color: var(--texte2); font-weight: 560; }
  .bouton { flex: none; height: 100%; margin: 0; padding: 0 17px; border-radius: 0; }
  .bouton:disabled { opacity: 1; background: #262b2f; color: var(--texte2); }
  .accueil { height: 44px; background: rgb(18 21 23 / 0.86); }
</style>
