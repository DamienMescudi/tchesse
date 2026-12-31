<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { DrawShape } from '@lichess-org/chessground/draw';
  import type { Fleche } from '../lib/fleches';
  import { VERDICTS, MAUVAIS, type Report, type PlyReport, type Verdict } from '../lib/report';
  import { makeFen, makeSan, moveOf, posOf, sanLine } from '../lib/chess';
  import { evalText, winPct, type EngineLine } from '../lib/evalmath';
  import { live, stopLive, analyse } from '../lib/backend';
  import { aller } from '../lib/nav.svelte';
  import { lireErreur } from '../lib/erreurs';
  import { profil, sauver } from '../lib/etat.svelte';
  import { decimales, pourcent, rang, t } from '../lib/langue.svelte';
  import { enLangue } from '../lib/rapports';
  import { nomJoueur } from '../lib/bots/noms';
  import { son } from '../lib/son';
  import { DIRE, signeSvg } from '../lib/signes';
  import { materielDe } from '../lib/materiel';
  import { issueDe, MOT } from '../lib/parties.svelte';
  import Signe from './Signe.svelte';
  import Icone from './Icone.svelte';
  import Plateau from './Plateau.svelte';
  import Courbe from './Courbe.svelte';
  import Riche from './Riche.svelte';
  import San from './San.svelte';
  import Piece from './Piece.svelte';
  import Joueur from './Joueur.svelte';
  import Jauge from './Jauge.svelte';
  import Coups from './Coups.svelte';
  import Tete from './Tete.svelte';

  let { rapport, depart = -1 }: { rapport: Report; depart?: number } = $props();
  /** le rapport, avec ses phrases dans la langue choisie */
  const r = $derived(enLangue(rapport));
  type Onglet = 'resume' | 'loin' | 'erreurs';
  let onglet = $state<Onglet>('resume');
  let ply = $state(untrack(() => depart));
  let tourne = $state(false);
  let survol = $state.raw<{ fen: string; uci: string } | null>(null);
  // exploration : une ligne libre à partir d'une position de la partie
  let libre = $state.raw<{ depuis: number; fen: string; uci: string | null; sans: string[]; auto: boolean } | null>(null);
  let direct = $state.raw<{ fen: string; depth: number; lines: EngineLine[] } | null>(null);
  let exo = $state.raw<{ i: number; p: PlyReport; etat: 'cherche' | 'verif' | 'bravo' | 'rate' | 'solution'; msg: string; aide?: boolean } | null>(null);
  let film: ReturnType<typeof setTimeout> | undefined;

  const moi = $derived(r.me);
  const lui = $derived(r.me === 'white' ? 'black' : 'white');
  const orientation = $derived(tourne ? lui : moi);
  const courant = $derived<PlyReport | null>(ply >= 0 ? r.plies[ply] : null);
  const fen = $derived(libre ? libre.fen : r.game.fens[ply + 1]);
  const montreFen = $derived(survol?.fen ?? fen);
  const nomDe = (c: 'white' | 'black') => nomJoueur(r.game[c], r.game.link);
  const issue = $derived(issueDe(r.game.result, r.me));
  const eloDe = (c: 'white' | 'black') => (c === 'white' ? r.game.whiteElo : r.game.blackElo);
  const fautes = $derived(r.plies.filter((p) => p.color === moi && (p.loss >= 8 || p.verdict === 'rate') && p.note.correct?.length));

  // ---------- barre d'évaluation ----------
  const jauge = $derived.by(() => {
    if (libre) {
      const l = direct?.fen === libre.fen ? direct.lines[0] : undefined;
      // pas encore d'évaluation en direct : on garde celle de la partie plutôt que de vider la barre
      if (!l) return { w: libre.depuis < 0 ? r.winStart : r.plies[libre.depuis].win, t: '' };
      const blanc = libre.fen.split(' ')[1] === 'w';
      const w = winPct(l);
      return { w: blanc ? w : 100 - w, t: evalText(l, blanc) };
    }
    if (!courant) return { w: r.winStart, t: '' };
    const blanc = fen.split(' ')[1] === 'w';
    if (courant.mate === 0) return { w: courant.win, t: courant.win > 50 ? '1-0' : '0-1' };
    return { w: courant.win, t: evalText(courant, blanc) };
  });

  // ---------- dessins sur le plateau ----------
  const badge = (sq: string, v: Verdict): DrawShape => ({
    orig: sq as 'a1',
    customSvg: { center: 'orig', html: `<g transform="translate(64 -12) scale(1.05)">${signeSvg(v)}</g>` },
  });
  const fl = (uci: string, ton: Fleche['ton']): Fleche => ({ de: uci.slice(0, 2), vers: uci.slice(2, 4), ton });
  const fleches = $derived.by<Fleche[]>(() => {
    if (survol) return [fl(survol.uci, 'bien')];
    if (exo) return exo.etat === 'solution' ? [fl(exo.p.best!, 'bien')] : [];
    if (libre) {
      const l = !libre.auto && direct?.fen === libre.fen ? direct.lines[0]?.pv[0] : undefined;
      return l ? [fl(l, 'bien')] : [];
    }
    return courant?.note.fleches.map((f) => fl(f.from + f.to, f.ton)) ?? [];
  });
  const formes = $derived(courant && !survol && !exo && !libre ? [badge(courant.uci.slice(2, 4), courant.verdict)] : []);
  const cases = $derived<Record<string, string>>(exo?.aide && ['cherche', 'rate'].includes(exo.etat) ? { [exo.p.best!.slice(0, 2)]: 'indice' } : !survol && !libre && !exo && courant && onglet === 'resume' ? Object.fromEntries(courant.note.cases.map((c) => [c.sq, c.ton])) : {});
  const dernier = $derived.by<[string, string] | null>(() => {
    if (survol) return null;
    const u = exo ? null : libre ? libre.uci : courant?.uci;
    return u ? [u.slice(0, 2), u.slice(2, 4)] : null;
  });
  const teinte = $derived(!libre && !survol && !exo && courant ? VERDICTS[courant.verdict].couleur + 'a8' : undefined);

  // ---------- navigation ----------
  /** la feuille des coups suit la partie, sauf quand on vise un coup depuis le haut de la page : le graphique ne doit pas filer sous la souris */
  let suit = $state(true);
  function va(p: number, feuille = true) {
    clearTimeout(film);
    survol = null;
    exo = null;
    if (libre) quitter();
    const avant = ply;
    ply = Math.max(-1, Math.min(r.plies.length - 1, p));
    onglet = 'resume';
    suit = feuille;
    if (ply === avant + 1 && ply >= 0) (r.plies[ply].san.includes('x') ? son.prise : son.coup)();
  }
  function touche(e: KeyboardEvent) {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).tagName === 'BUTTON') return;
    if (e.key.startsWith('Arrow')) (document.activeElement as HTMLElement | null)?.blur();
    if (e.key === 'ArrowRight' || ((e.key === 'Enter' || e.key === ' ') && onglet === 'resume' && !libre)) suite();
    else if (e.key === 'ArrowLeft') va(ply - 1);
    else if (e.key === 'Home') va(-1);
    else if (e.key === 'End') va(r.plies.length - 1);
    else if (e.key === 'Escape' && libre) quitter();
    else return;
    e.preventDefault();
  }

  // ---------- Stockfish en direct : à la demande, et toujours pendant une exploration ----------
  let moteur = $state(false);
  let enDirect = false;
  $effect(() => {
    const f = fen;
    const actif = onglet === 'resume' && !exo && (libre ? !libre.auto : moteur);
    if (!actif || posOf(f).isEnd()) {
      if (enDirect) void stopLive();
      enDirect = false;
      return;
    }
    const t = setTimeout(() => ((enDirect = true), void live(f, (u) => (direct = { fen: f, ...u }))), 90);
    return () => clearTimeout(t);
  });
  const lignes = $derived(direct?.fen === fen ? direct : null);

  // ---------- exploration ----------
  function explorer(f: string, uci: string | null, sans: string[], depuis: number, auto = false) {
    libre = { depuis, fen: f, uci, sans, auto };
  }
  function jouer(uci: string) {
    if (exo) return void repondre(uci);
    const pos = posOf(fen);
    const m = moveOf(uci);
    const san = makeSan(pos, m);
    pos.play(m);
    son[san.includes('x') ? 'prise' : 'coup']();
    const suivant = !libre && r.plies[ply + 1]?.uci === uci;
    if (suivant) return va(ply + 1);
    clearTimeout(film);
    explorer(makeFen(pos.toSetup()), uci, [...(libre?.sans ?? []), san], libre?.depuis ?? ply);
    onglet = 'resume';
  }
  function quitter() {
    clearTimeout(film);
    libre = null;
  }
  /** Rejoue une variante sur le plateau, coup par coup. */
  function derouler(depart: number, ucis: string[]) {
    clearTimeout(film);
    survol = null;
    let f = r.game.fens[depart + 1];
    const ligne = sanLine(f, ucis, 7);
    const sans: string[] = [];
    libre = { depuis: depart, fen: f, uci: null, sans: [], auto: true };
    const pas = (i: number) => {
      const pos = posOf(f);
      pos.play(moveOf(ligne[i].uci));
      f = makeFen(pos.toSetup());
      sans.push(ligne[i].san);
      son[ligne[i].san.includes('x') ? 'prise' : 'coup']();
      const fini = i + 1 >= ligne.length;
      if (fini) explorer(f, ligne[i].uci, [...sans], depart);
      else {
        libre = { depuis: depart, fen: f, uci: ligne[i].uci, sans: [...sans], auto: true };
        film = setTimeout(() => pas(i + 1), 1000);
      }
    };
    if (ligne.length) film = setTimeout(() => pas(0), 550);
  }
  function puce(uci: string, p?: number) {
    if (p !== undefined) return va(p);
    if (!courant) return;
    if (uci === courant.note.correct?.[0]) derouler(ply - 1, courant.note.correct);
    else if (uci === courant.note.punition?.[0]) derouler(ply, courant.note.punition);
  }
  function survoler(uci: string | null) {
    if (!uci || !courant || libre) return void (survol = null);
    const bon = uci === courant.note.correct?.[0];
    survol = { fen: r.game.fens[bon ? ply : ply + 1], uci };
  }

  // ---------- rejouer mes erreurs ----------
  let rev = $state(0);
  const exercice = (i: number) => rejouer(fautes[i], i);
  function rejouer(p: PlyReport, i = fautes.indexOf(p)) {
    quitter();
    onglet = 'erreurs';
    ply = p.ply - 1;
    exo = { i, p, etat: 'cherche', msg: '' };
  }
  async function repondre(uci: string) {
    const x = exo!;
    if (x.etat !== 'cherche' && x.etat !== 'rate') return;
    const f = r.game.fens[x.p.ply];
    const pos = posOf(f);
    const san = makeSan(pos, moveOf(uci));
    pos.play(moveOf(uci));
    const fini = (ok: boolean, msg: string) => {
      if (exo?.p !== x.p) return;
      if (ok) {
        son.juste(3);
        libre = { depuis: x.p.ply - 1, fen: makeFen(pos.toSetup()), uci, sans: [san], auto: true };
      } else {
        son.faux();
        rev++;
      }
      exo = { ...x, etat: ok ? 'bravo' : 'rate', msg };
    };
    if (uci === x.p.best) return fini(true, t('Exactly Stockfish’s move.', 'Exactement le coup de Stockfish.', 'Exactamente la jugada de Stockfish.'));
    if (uci === x.p.uci) return fini(false, t('That’s the move you played. Look for something else.', 'C’est le coup que tu avais joué. Cherche autre chose.', 'Esa es la jugada que hiciste. Busca otra cosa.'));
    exo = { ...x, etat: 'verif', msg: t('Stockfish is checking your idea…', 'Stockfish vérifie ton idée…', 'Stockfish está comprobando tu idea…') };
    try {
      const res = await analyse([f, makeFen(pos.toSetup())], 16, 1, undefined, false);
      const avant = res?.[0][0] ? winPct(res[0][0]) : 50;
      const apres = pos.isCheckmate() ? 100 : res?.[1][0] ? 100 - winPct(res[1][0]) : 0;
      const perte = avant - apres;
      const a = Math.round(apres), b = Math.round(avant);
      fini(perte <= 4, perte <= 4
        ? t('It’s not Stockfish’s first choice, but it’s just as good.', 'Ce n’est pas le premier choix de Stockfish, mais c’est tout aussi bon.', 'No es la primera opción de Stockfish, pero es igual de buena.')
        : t(`Keep looking: this move leaves you with ${a}% winning chances, and you can keep ${b}%.`, `Mieux vaut chercher encore : ce coup te laisse ${a} % de chances, on peut en garder ${b} %.`, `Mejor sigue buscando: esta jugada te deja un ${a} % de opciones, y puedes conservar un ${b} %.`));
    } catch (e) {
      exo = { ...x, etat: 'rate', msg: lireErreur(e) };
    }
  }

  // ---------- le parcours : le coup par coup d'abord ; le reste se consulte si on veut ----------
  /** Va au prochain coup de cette qualité, en reprenant au début après le dernier. */
  function chercher(c: 'white' | 'black', v: Verdict) {
    const l = r.plies.filter((p) => p.color === c && p.verdict === v);
    va((l.find((p) => p.ply > ply) ?? l[0]).ply, false);
  }
  const expliquer = () => ((profil.remarques = !profil.remarques), sauver());
  const NOTABLES: Verdict[] = ['brillant', 'tresbon', 'rate', 'erreur', 'gaffe'];
  function suite() {
    if (ply + 1 < r.plies.length) va(ply + 1);
    else montrer('loin');
  }
  const prochain = $derived(r.plies.findIndex((p) => p.ply > ply && NOTABLES.includes(p.verdict)));
  function montrer(o: 'resume' | 'loin') {
    quitter();
    exo = null;
    survol = null;
    onglet = o;
  }
  onDestroy(() => {
    clearTimeout(film);
    void stopLive();
  });

  const LIGNES: Verdict[] = ['brillant', 'tresbon', 'meilleur', 'excellent', 'bon', 'theorie', 'imprecision', 'rate', 'erreur', 'gaffe'];
  const PH = $derived({ ouverture: t('Opening', 'Ouverture', 'Apertura'), milieu: t('Middlegame', 'Milieu', 'Medio juego'), finale: t('Endgame', 'Finale', 'Final') });
  const pct = (x: number | null | undefined) => (x === null || x === undefined ? '' : decimales(x, 1));
  /** chances de gain du joueur après le coup `p` */
  const chances = (p: number) => {
    const w = p < 0 ? r.winStart : r.plies[p].win;
    return Math.round(moi === 'white' ? w : 100 - w);
  };
  const numero = (p: number) => `${Math.floor(p / 2) + 1}${p % 2 ? '…' : '.'}`;
  const pendule = (c: 'white' | 'black') => [...r.plies.slice(0, ply + 1)].reverse().find((x) => x.color === c)?.clock;
  const materiel = $derived(materielDe(fen));
  /** note d'une phase, dite avec les mêmes pastilles que les coups */
  const notePhase = (x: number): Verdict => (x >= 92 ? 'meilleur' : x >= 82 ? 'excellent' : x >= 72 ? 'bon' : x >= 60 ? 'imprecision' : x >= 45 ? 'erreur' : 'gaffe');
  const cles = $derived([...r.plies].filter((p) => p.color === moi && MAUVAIS.includes(p.verdict)).sort((a, b) => b.loss - a.loss).slice(0, 4).sort((a, b) => a.ply - b.ply));
  const ONGLETS = $derived<[Onglet, string][]>([['resume', t('Summary', 'Résumé', 'Resumen')], ['loin', t('Lessons', 'Leçons', 'Lecciones')], ['erreurs', t('Mistakes', 'Erreurs', 'Errores')]]);
  const reessayer = $derived(t('Try again', 'Réessayer', 'Reintentar'));
  const auxPuzzles = $derived(t('Go to puzzles', 'Passer aux puzzles', 'Ir a los problemas'));
  const dansPartie = $derived(t('See it in the game', 'Voir dans la partie', 'Ver en la partida'));
  const numeroDe = (p: number) => Math.floor(p / 2) + 1;
  const ouvrir = (o: Onglet) => {
    if (o !== 'erreurs') return montrer(o);
    if (fautes.length) return exercice(exo?.i ?? 0);
    quitter();
    onglet = 'erreurs';
  };
  /** le plus grand compte, pour l'échelle des barres du résumé */
  const plusGros = $derived(Math.max(1, ...LIGNES.flatMap((v) => [r.white.comptes[v] ?? 0, r.black.comptes[v] ?? 0])));
  const lignesVues = $derived(LIGNES.filter((v) => r.white.comptes[v] || r.black.comptes[v]));
</script>

<svelte:window onkeydown={touche} />

{#snippet joueur(c: 'white' | 'black')}<Joueur nom={nomDe(c)} elo={eloDe(c)} noir={c === 'black'} materiel={materiel[c]} pendule={pendule(c)} />{/snippet}
{#snippet compte(c: 'white' | 'black', v: Verdict, k: number)}{#if k}<button title={t(`${VERDICTS[v].nom}: see the next one`, `${VERDICTS[v].nom} : voir le suivant`, `${VERDICTS[v].nom}: ver el siguiente`)} onclick={() => chercher(c, v)}>{k}</button>{:else}<b class="z">0</b>{/if}{/snippet}
{#snippet moteurs(l: NonNullable<typeof direct>)}
  <ul class="moteur">{#each l.lines as x}<li><strong>{evalText(x, l.fen.split(' ')[1] === 'w')}</strong><span>{#each sanLine(l.fen, x.pv, 7) as m}<San san={m.san} />{' '}{/each}</span></li>{/each}</ul>
{/snippet}

<div class="scene">
  <section class="jeu">
    {@render joueur(orientation === 'white' ? 'black' : 'white')}
    <Jauge blancs={jauge.w} texte={jauge.t} inverse={orientation === 'black'} />
    <div class="pl"><Plateau fen={montreFen} {orientation} jouable={exo ? (exo.etat === 'cherche' || exo.etat === 'rate' ? moi : null) : libre?.auto || survol ? null : 'both'} {dernier} {fleches} {formes} {cases} {rev} {teinte} oncoup={jouer} /></div>
    {@render joueur(orientation)}
  </section>

  <section class="panneau">
    <Tete nom={MOT[issue]} piece={issue === 'perdu' ? 'couche' : 'roi'} retour={{ dit: t('Back to my games', 'Revenir à mes parties', 'Volver a mis partidas'), va: () => aller({ nom: 'analyse', id: r.game.id }) }}>
      {t('against', 'contre', 'contra')} {nomDe(lui)}
      {#snippet onglets()}{#each ONGLETS as [id, nom]}<button role="tab" aria-selected={onglet === id} class:on={onglet === id} onclick={() => ouvrir(id)}>{nom}</button>{/each}{/snippet}
    </Tete>

    {#if onglet === 'resume'}
      <div class="corps">
        <div class="fil bord">
          <div class="duel">
            {#each [moi, lui] as const as c}<div class:lui={c === lui}><b class="gros">{pct(r[c].precision) || '–'}</b><span title={nomDe(c)}>{c === moi ? t('your accuracy', 'ta précision', 'tu precisión') : nomDe(c)}</span></div>{/each}
          </div>
          <Courbe plies={r.plies} depart={r.winStart} actuel={ply} {moi} onva={(p) => va(p, false)} />
        </div>
        <div class="tab" role="table" aria-label={t('Comparison of the two players', 'Comparaison des deux joueurs', 'Comparación de los dos jugadores')}>
          {#each lignesVues as v}
            {@const a = r[moi].comptes[v] ?? 0}{@const b = r[lui].comptes[v] ?? 0}
            <div class="l" role="row" style="--c:{VERDICTS[v].couleur}">{@render compte(moi, v, a)}<span class="jau g"><i style="width:{(a / plusGros) * 100}%"></i></span><span class="nv"><Signe {v} taille={17} />{VERDICTS[v].nom}<Signe {v} taille={17} /></span><span class="jau"><i style="width:{(b / plusGros) * 100}%"></i></span>{@render compte(lui, v, b)}</div>
          {/each}
        </div>
        <div class="nombres bord phases">
          {#each Object.entries(PH) as [k, nom]}
            {@const a = r[moi].phases[k as 'milieu']}{@const b = r[lui].phases[k as 'milieu']}
            {#if a !== undefined || b !== undefined}<div><h3>{#if a !== undefined}<Signe v={notePhase(a)} taille={15} />{/if}{nom}</h3><b class="gros">{#if a !== undefined}{Math.round(a)}<small>%</small>{:else}–{/if}</b><span>{b !== undefined ? t(`opponent ${Math.round(b)}%`, `${Math.round(b)} % en face`, `rival ${Math.round(b)} %`) : ''}</span></div>{/if}
          {/each}
        </div>
        <div class="liste bord"><Coups coups={r.game.moves} verdicts={r.plies.map((p) => p.verdict)} actuel={libre ? -2 : ply} onva={va} page {suit} /></div>
        <div class="phrase mot bord"><h2>{r.titre}</h2><p class="doux"><Riche texte={r.recit} /></p></div>
      </div>
      <div class="dit">
        {#if libre}
          <div class="avis libre">
            <div class="ht"><h2>{libre.auto ? t('What follows', 'La suite', 'La continuación') : t('Your line', 'Ta variante', 'Tu variante')}</h2><button class="bouton mini" onclick={quitter}><Icone nom="gauche" taille={13} />{t('Back to the game', 'Retour à la partie', 'Volver a la partida')}</button></div>
            <p class="var">{#each libre.sans as s}<span class="puce"><San san={s} /></span> {/each}</p>
            {#if !libre.auto}{#if lignes}{@render moteurs(lignes)}{:else}<p class="petit doux">{posOf(fen).isEnd() ? t('The game is over.', 'La partie est finie.', 'La partida ha terminado.') : t('Stockfish is thinking…', 'Stockfish réfléchit…', 'Stockfish está pensando…')}</p>{/if}{/if}
          </div>
        {:else if courant}
          {#key ply}
            <div class="avis">
              <button class="ht" aria-expanded={!!profil.remarques} onclick={expliquer}><Signe v={courant.verdict} taille={24} /><strong><San san={courant.san} /> {DIRE[courant.verdict]}</strong>{#if jauge.t}<span class="ev">{jauge.t}</span>{/if}<span class="pq">{profil.remarques ? t('Hide', 'Masquer', 'Ocultar') : t('Why?', 'Pourquoi ?', '¿Por qué?')}</span></button>
              {#if profil.remarques}<div class="txt">
              {#if MAUVAIS.includes(courant.verdict)}<p class="nomf">{courant.note.titre}<span>{t('Winning chances:', 'Chances de gain :', 'Opciones de ganar:')} {pourcent(chances(ply - 1))} → {pourcent(chances(ply))}</span></p>{/if}
              <p><Riche texte={courant.note.texte} onclic={puce} onsurvol={survoler} /></p>
              {#if courant.note.mieux}<p><Riche texte={courant.note.mieux} onclic={puce} onsurvol={survoler} /></p>{/if}
              {#if courant.note.correct?.length || (MAUVAIS.includes(courant.verdict) && courant.note.punition?.length)}
                <div class="actions">
                  {#if MAUVAIS.includes(courant.verdict) && courant.note.punition?.length}<button class="bouton mini" onclick={() => derouler(ply, courant.note.punition!)}><Icone nom="attention" taille={13} />{t('Refutation', 'La punition', 'La refutación')}</button>{/if}
                  {#if courant.note.correct?.length}<button class="bouton mini" onclick={() => derouler(ply - 1, courant.note.correct!)}><Icone nom="ampoule" taille={13} />{t('Best move', 'Le bon coup', 'Mejor jugada')}</button>{/if}
                  {#if courant.color === moi && MAUVAIS.includes(courant.verdict) && courant.note.correct?.length}<button class="bouton mini" onclick={() => rejouer(courant)}><Icone nom="revanche" taille={13} />{reessayer}</button>{/if}
                </div>
              {/if}
              </div>{/if}
            </div>
          {/key}
        {:else}
          <div class="avis"><p class="ht"><strong>{r.opening ? r.opening.nom : t('Starting position', 'Position de départ', 'Posición inicial')}</strong></p></div>
        {/if}
      </div>
      <div class="rang">
        <button class="bascule" role="switch" aria-checked={moteur || !!libre} disabled={!!libre} onclick={() => (moteur = !moteur)}><i></i>{t('Live Stockfish', 'Stockfish en direct', 'Stockfish en directo')}</button>
        {#if lignes}<span class="petit doux chiffres">{t('Depth', 'Profondeur', 'Profundidad')} {lignes.depth}</span>{/if}
      </div>
      {#if moteur && !libre}<div class="vivant">{#if lignes}{@render moteurs(lignes)}{:else}<p class="petit doux">{posOf(fen).isEnd() ? t('The game is over.', 'La partie est finie.', 'La partida ha terminado.') : t('Stockfish is thinking…', 'Stockfish réfléchit…', 'Stockfish está pensando…')}</p>{/if}</div>{/if}
      <div class="pied nav">
        <button class="bouton" onclick={() => va(-1)} aria-label={t('Start', 'Début', 'Inicio')} title={t('Start', 'Début', 'Inicio')} disabled={ply < 0}><Icone nom="debut" taille={17} /></button>
        <button class="bouton" onclick={() => va(ply - 1)} aria-label={t('Previous move', 'Coup précédent', 'Jugada anterior')} title={t('Previous move', 'Coup précédent', 'Jugada anterior')} disabled={ply < 0}><Icone nom="gauche" taille={17} /></button>
        <button class="bouton fort geant" onclick={suite}>{ply + 1 < r.plies.length ? t('Next', 'Suivant', 'Siguiente') : t('My lessons', 'Mes leçons', 'Mis lecciones')}</button>
        <button class="bouton" onclick={() => va(prochain)} disabled={prochain < 0} aria-label={t('Next key moment', 'Prochain moment clé', 'Próximo momento clave')} title={t('Next key moment', 'Prochain moment clé', 'Próximo momento clave')}><Icone nom="fin" taille={17} /></button>
        <button class="bouton" onclick={() => (tourne = !tourne)} aria-label={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')} title={t('Flip the board', 'Retourner le plateau', 'Girar el tablero')}><Icone nom="tourner" taille={17} /></button>
      </div>
    {:else if onglet === 'loin'}
      <div class="corps">
        {#if r.lecons.length}
          <ol class="lecons">
            {#each r.lecons as l, i}
              <li><b class="gros">{i + 1}</b><div><h2>{l.titre}</h2><p>{l.regle}</p>
                <p class="refs">{#each l.plies as p}<button class="puce" onclick={() => va(p)}>{numero(p)}&nbsp;<San san={r.plies[p].san} /></button>{/each}<button class="lien" onclick={() => aller({ nom: 'libre', themes: l.themes })}>{t('Practice', 'M’entraîner', 'Practicar')}</button></p></div></li>
            {/each}
          </ol>
        {:else}<div class="phrase"><h2>{t('Nothing serious to fix', 'Rien à corriger de sérieux', 'Nada serio que corregir')}</h2><p class="doux">{t('No clear mistakes on your side in this game.', 'Pas de faute franche de ton côté dans cette partie.', 'Ningún error claro por tu parte en esta partida.')}</p></div>{/if}
        {#if cles.length}
          <div class="section"><h3>{t('Where it was decided', 'Où ça s’est joué', 'Dónde se decidió')}</h3>
          <div class="cles">
            {#each cles as p}
              {@const a = chances(p.ply - 1)}{@const b = chances(p.ply)}
              <button onclick={() => va(p.ply)}><Signe v={p.verdict} taille={24} /><span class="c"><strong>{numero(p.ply)} <San san={p.san} /></strong><span class="petit doux">{p.note.titre}</span></span><span class="perte"><b>−{a - b}</b><span class="petit doux">{a} → {pourcent(b)}</span></span></button>
            {/each}
          </div></div>
        {/if}
        {#if r.positif || r.cadeaux.recus || r.temps || r.opening}
          <div class="section"><h3>{t('Also', 'Et aussi', 'Y además')}</h3>
          <div class="faits">
            {#if r.positif}<div><Icone nom="bilan" taille={20} /><p><strong>{t('Well spotted.', 'Bien vu.', 'Bien visto.')}</strong> <Riche texte={r.positif} onclic={puce} /></p></div>{/if}
            {#if r.cadeaux.recus}<div><Icone nom="cadeau" taille={20} /><p><strong>{t('Gifts.', 'Cadeaux.', 'Regalos.')}</strong> {r.cadeaux.recus > 1 ? t(`Your opponent gave you ${r.cadeaux.recus}, and you took ${r.cadeaux.pris || 'none'}.`, `Ton adversaire t’en a fait ${r.cadeaux.recus}, tu en as pris ${r.cadeaux.pris || 'zéro'}.`, `Tu rival te hizo ${r.cadeaux.recus} y aprovechaste ${r.cadeaux.pris || 'ninguno'}.`)
                : r.cadeaux.pris ? t('Your opponent gave you one, and you took it.', 'Ton adversaire t’en a fait un, et tu l’as pris.', 'Tu rival te hizo uno y lo aprovechaste.')
                : t('Your opponent gave you one, and you let it slip.', 'Ton adversaire t’en a fait un, et tu l’as laissé passer.', 'Tu rival te hizo uno y lo dejaste escapar.')}</p></div>{/if}
            {#if r.temps}<div><Icone nom="horloge" taille={20} /><p><strong>{t('Clock.', 'Pendule.', 'Reloj.')}</strong> {r.temps}</p></div>{/if}
            {#if r.opening}<div><Icone nom="livre" taille={20} /><p><strong>{r.opening.nom}.</strong> {t(`The game follows theory up to move ${numeroDe(r.opening.bookPly)}.`, `Vous suivez la théorie jusqu’au ${rang(numeroDe(r.opening.bookPly))} coup.`, `La partida sigue la teoría hasta la jugada ${numeroDe(r.opening.bookPly)}.`)}</p></div>{/if}
          </div></div>
        {/if}
      </div>
      <div class="pied">{#if fautes.length}<button class="bouton fort geant" onclick={() => exercice(0)}>{fautes.length > 1 ? t(`Retry my ${fautes.length} mistakes`, `Rejouer mes ${fautes.length} erreurs`, `Corregir mis ${fautes.length} errores`) : t('Retry my mistake', 'Rejouer mon erreur', 'Corregir mi error')}</button>{:else}<button class="bouton fort geant" onclick={() => aller({ nom: 'puzzles' })}>{auxPuzzles}</button>{/if}</div>
    {:else if exo}
      <div class="corps">
        {#if exo.i >= 0 && fautes.length > 1}<div class="pas">{#each fautes as f, i}<button aria-label={t(`Mistake ${i + 1} of ${fautes.length}`, `Erreur ${i + 1} sur ${fautes.length}`, `Error ${i + 1} de ${fautes.length}`)} class:on={i === exo.i} onclick={() => exercice(i)}><Signe v={f.verdict} taille={17} /><San san={f.san} /></button>{/each}</div>{/if}
        <div class="phrase"><h2>{exo.etat === 'bravo' ? t('That’s it.', 'C’est ça.', '¡Eso es!') : exo.etat === 'solution' ? t('The solution', 'La solution', 'La solución') : t('Find something better', 'Trouve mieux', 'Encuentra algo mejor')}</h2>
          <p>{t(`On move ${numeroDe(exo.p.ply)}, you played`, `Au ${rang(numeroDe(exo.p.ply))} coup, tu as joué`, `En la jugada ${numeroDe(exo.p.ply)} jugaste`)} <span class="puce"><San san={exo.p.san} /></span>. {exo.etat === 'cherche' ? t('On the board, play the move you should have found.', 'Joue sur l’échiquier le coup qu’il fallait trouver.', 'Haz en el tablero la jugada que había que encontrar.') : ''}</p></div>
        {#if exo.etat !== 'bravo' && exo.etat !== 'solution'}
          {@const a = chances(exo.p.ply - 1)}{@const b = chances(exo.p.ply)}
          <div class="cout bord"><p class="compte"><b class="gros">−{a - b}<small>%</small></b><span><strong>{t('chance of winning', 'de chances de gagner', 'de opciones de ganar')}</strong>{t(`You go from ${a}% to ${b}%.`, `Tu passes de ${a} % à ${b} %.`, `Pasas del ${a} % al ${b} %.`)}</span></p><span class="pertes"><i style="width:{b}%"></i><i class="b" style="width:{a - b}%"></i></span></div>
          <button class="bouton ind" disabled={exo.aide} onclick={() => (exo = { ...exo!, aide: true })}><Icone nom="ampoule" taille={17} />{t('Show me the piece to move', 'Montre-moi la pièce à jouer', 'Enséñame qué pieza mover')}</button>
        {/if}
        {#if exo.msg}<p class="msg {exo.etat}" role="status">{exo.msg}</p>{/if}
        {#if exo.etat === 'bravo' || exo.etat === 'solution'}<div class="avis libre"><p><Riche texte={exo.p.note.texte} /></p>{#if exo.p.note.mieux}<p><Riche texte={exo.p.note.mieux} /></p>{/if}</div>{/if}
      </div>
      <div class="pied deux">
        {#if exo.etat === 'bravo' || exo.etat === 'solution'}
          <button class="bouton" onclick={() => va(exo!.p.ply)}>{dansPartie}</button>
          {#if exo.i >= 0 && exo.i + 1 < fautes.length}<button class="bouton fort geant" onclick={() => exercice(exo!.i + 1)}>{t('Next mistake', 'Erreur suivante', 'Siguiente error')}</button>{:else}<button class="bouton fort geant" onclick={() => montrer('loin')}>{t('Finish', 'Terminer', 'Terminar')}</button>{/if}
        {:else}
          <button class="bouton" onclick={() => va(exo!.p.ply)}>{dansPartie}</button>
          <button class="bouton geant" disabled={exo.etat === 'verif'} onclick={() => (exo = { ...exo!, etat: 'solution', msg: '' })}>{t('Show me', 'Montre-moi', 'Enséñame')}</button>
        {/if}
      </div>
    {:else}
      <div class="rien"><Icone nom="check" taille={40} /><h2>{t('No mistakes to retry', 'Aucune erreur à rejouer', 'Ningún error que corregir')}</h2><p>{t('You made no clear mistakes in this game.', 'Tu n’as pas fait de faute franche dans cette partie.', 'No cometiste ningún error claro en esta partida.')}</p><button class="bouton" onclick={() => aller({ nom: 'puzzles' })}>{auxPuzzles}</button></div>
    {/if}
  </section>
</div>

<style>
  /* les deux précisions, face à face, et le fil de la partie posé dessous */
  .fil { flex: none; margin-top: -17px; border-bottom: 1px solid var(--trait); }
  .duel { display: grid; grid-template-columns: 1fr 1fr; }
  .duel div { display: grid; gap: 5px; padding: 15px 18px 14px; min-width: 0; }
  .duel .lui { justify-items: end; text-align: right; border-left: 1px solid var(--trait); }
  .duel .gros { font-size: clamp(44px, 3.8vw, 60px); }
  .duel .lui .gros { font-weight: 300; font-stretch: 112%; }
  .duel span { font-size: var(--t5); font-weight: 600; color: var(--texte2); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* mes coups à gauche, les siens à droite, dans la couleur du verdict */
  .tab { display: grid; grid-template-columns: 24px minmax(0, 1fr) minmax(122px, max-content) minmax(0, 1fr) 24px; column-gap: 9px; }
  .l { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: center; min-height: 26px; }
  .l > :is(b, button) { font-weight: 780; font-size: var(--t3); line-height: 22px; border-radius: 3px; }
  .l > :last-child { text-align: right; }
  /* un compte se clique : il mène au prochain coup de cette qualité */
  .l > button { margin: 0 -5px; padding: 0 5px; }
  .l > button:hover { background: var(--relief); }
  /* le signe encadre le nom : un de mon côté, un du sien */
  .nv { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: var(--t5); font-weight: 650; white-space: nowrap; }
  .jau { display: flex; height: 5px; background: #15181a; }
  .jau.g { justify-content: flex-end; }
  .jau i { background: var(--c); }
  .z { color: var(--texte2); font-weight: 500 !important; }
  @media (max-height: 800px) { .l { min-height: 22px; } }
  .phases > div { justify-items: center; align-content: start; gap: 5px; padding: 11px 6px 10px; text-align: center; }
  .phases h3 { display: flex; align-items: center; gap: 6px; font-size: var(--t5); }
  .phases .gros { font-size: 21px; }
  .phases div > span { font-size: 11px; }

  /* la feuille des coups touche les bords et suit directement les phases */
  .liste { flex: none; margin-top: -10px; }
  /* le mot de la fin, sous le dernier coup */
  .mot { flex: none; margin-top: -8px; padding: 17px 18px 3px; border-top: 1px solid var(--trait); }
  .rang { flex: none; display: flex; align-items: center; justify-content: space-between; height: 37px; padding: 0 18px 0 12px; border-top: 1px solid var(--trait); }
  .bascule { display: flex; align-items: center; gap: 9px; font-weight: 650; padding: 5px 7px; border-radius: 3px; }
  .bascule i { width: 32px; height: 18px; border-radius: 18px; background: var(--nul); position: relative; transition: background 0.15s; }
  .bascule i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgb(0 0 0 / 0.35); transition: translate 0.15s; }
  .bascule[aria-checked='true'] i { background: var(--prim); }
  .bascule[aria-checked='true'] i::after { translate: 13px 0; }
  .vivant { flex: none; padding: 2px 18px 10px; min-height: 66px; }
  .rang + .nav, .vivant + .nav { border-top: 0; padding-top: 2px; }
  .moteur { list-style: none; padding: 0; margin: 0; display: grid; gap: 3px; }
  .moteur li { display: grid; grid-template-columns: 49px minmax(0, 1fr); align-items: baseline; font-size: var(--t5); }
  .moteur li > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }

  /* le coup en cours reste sous les yeux, où qu'on soit dans la page */
  .dit { flex: none; max-height: 36%; overflow-y: auto; border-top: 1px solid var(--trait); }
  .avis, .txt { display: grid; gap: 8px; }
  .txt { padding: 0 18px 13px 50px; animation: entre 0.18s var(--doux); }
  .avis.libre { padding: 10px 18px 13px; }
  .corps .avis.libre { padding: 0; }
  .ht { width: 100%; min-height: 42px; padding: 0 18px; }
  .libre .ht { padding: 0; min-height: 29px; }
  .ht strong { flex: 1; min-width: 0; font-size: var(--t4); }
  .pq { font-size: var(--t5); font-weight: 600; color: var(--texte2); }
  button.ht:hover .pq { color: var(--texte); text-decoration: underline; text-underline-offset: 4px; }
  .avis h2 { font-size: var(--t3); flex: 1; line-height: 1.25; }
  .ht { display: flex; align-items: center; gap: 9px; }
  .ev { font-weight: 750; font-size: var(--t5); }
  .nomf { font-weight: 700; }
  .nomf span { display: block; font-weight: 500; font-size: var(--t5); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 3px; }
  .var { line-height: 2; }

  .nav { grid-template-columns: 42px 42px 1fr 42px 42px; gap: 7px; }
  .nav .bouton { padding: 0 0 4px; }
  .deux { grid-template-columns: auto 1fr; align-items: stretch; }
  .deux .geant { font-size: var(--t3); }

  .lecons { list-style: none; padding: 0; margin: -17px -18px -16px; }
  .lecons li { display: grid; grid-template-columns: 54px minmax(0, 1fr); padding: 19px 18px 18px; border-bottom: 1px solid var(--trait); }
  .lecons .gros { font-size: 52px; }
  .lecons div { display: grid; gap: 6px; }
  .lecons h2 { font-size: 21px; font-weight: 820; letter-spacing: -0.03em; line-height: 1.1; }
  .refs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 5px; }
  .refs .lien { margin-left: auto; }
  .lecons + .section { border-top: 0; }
  .cles { margin: -4px -18px 0; }
  .cles button { width: 100%; display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 8px 18px; outline-offset: -3px; }
  .cles button:hover { background: var(--creux); }
  .c { display: grid; line-height: 1.3; }
  .perte { display: grid; justify-items: end; line-height: 1.2; }
  .perte b { font-size: 19px; font-weight: 820; font-stretch: 118%; letter-spacing: -0.03em; color: var(--mal); }
  .faits { display: grid; gap: 12px; }
  .faits > div { display: grid; grid-template-columns: 20px 1fr; gap: 12px; }
  .faits > div > :global(.ic) { color: var(--accent); }

  .pas { display: flex; flex-wrap: wrap; gap: 6px; }
  .pas button { display: flex; align-items: center; gap: 6px; padding: 5px 9px 5px 6px; border-radius: 3px; background: var(--creux); font-weight: 650; }
  .pas button:hover:not(.on) { background: var(--creux2); }
  .pas .on { background: var(--choisi); box-shadow: inset 0 0 0 2px var(--prim); }
  /* ce que le coup a coûté : la part rouge est partie */
  .cout { display: grid; gap: 14px; padding: 15px 18px 0; border-top: 1px solid var(--trait); }
  .cout .compte span { display: grid; gap: 2px; color: var(--texte2); }
  .cout .compte > .gros { font-size: clamp(54px, 4.7vw, 72px); }
  .pertes { display: flex; height: 6px; margin: 0 -18px; background: var(--creux2); }
  .pertes i { background: linear-gradient(#fff, #aeb6bd); }
  .pertes .b { background: #D8432E; }
  .ind { justify-self: start; align-self: flex-start; }
  .msg { padding: 10px 13px; border-radius: 3px; font-weight: 650; background: var(--creux); }
  .msg.bravo { background: var(--bien-doux); }
  .msg.rate { background: var(--mal-doux); }
</style>
