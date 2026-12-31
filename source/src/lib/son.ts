// Les sons, tous fabriqués ici : une goutte ronde pour les pièces, des notes graves et feutrées pour le reste.
// Trois règles : aucune attaque sèche, aucune note au-dessus de 330 Hz, jamais deux sons l'un sur l'autre.
export type Groupe = 'coups' | 'echec' | 'resultats' | 'alertes';
export const GROUPES: Groupe[] = ['coups', 'echec', 'resultats', 'alertes'];

interface Sortie {
  a: AudioContext;
  bus: AudioNode;
  maitre: GainNode;
  bruit: AudioBuffer;
  /** les endroits du bruit qui sonnent aussi fort les uns que les autres */
  grains: number[];
}
let sortie: Sortie | undefined;
let actif = true;
let volume = 0.7;
let permis: Record<Groupe, boolean> = { coups: true, echec: true, resultats: true, alertes: true };

/** Monte en cosinus, descend toute seule, finit à zéro : jamais de clic. */
function forme(att: number, tau: number, dur: number, force: number) {
  const n = 256, c = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) {
    const t = (i / (n - 1)) * dur;
    const e = t < att ? 0.5 - 0.5 * Math.cos((Math.PI * t) / att) : Math.exp(-(t - att) / tau);
    c[i] = force * e * (t > dur * 0.75 ? 0.5 + 0.5 * Math.cos((Math.PI * (t - dur * 0.75)) / (dur * 0.25)) : 1);
  }
  return c;
}
function brancher(): Sortie {
  const a = new AudioContext(), bus = a.createGain(), filtre = a.createBiquadFilter(), maitre = a.createGain();
  filtre.type = 'lowpass';
  filtre.frequency.value = 900;
  filtre.Q.value = 0.5;
  maitre.gain.value = volume;
  // une petite pièce sombre autour du son
  const n = Math.floor(a.sampleRate * 0.5), imp = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = imp.getChannelData(c);
    let p = 0;
    for (let i = 0; i < n; i++) {
      p += (Math.random() * 2 - 1 - p) * 0.05;
      d[i] = p * Math.min(1, i / (a.sampleRate * 0.012)) * Math.pow(1 - i / n, 3);
    }
  }
  const salle = a.createConvolver(), humide = a.createGain();
  salle.buffer = imp;
  humide.gain.value = 0.16;
  bus.connect(filtre);
  filtre.connect(maitre);
  filtre.connect(salle).connect(humide).connect(maitre);
  maitre.connect(a.destination);

  // toujours le même bruit, et seulement ses endroits de force moyenne : aucun coup ne ressort plus que les autres
  const bruit = a.createBuffer(1, a.sampleRate, a.sampleRate), b = bruit.getChannelData(0);
  let g = 7;
  for (let i = 0; i < b.length; i++) b[i] = (g = (g * 1103515245 + 12345) >>> 0) / 2 ** 31 - 1;
  const w = 1 - Math.exp((-2 * Math.PI * 330) / a.sampleRate), essais: [number, number][] = [];
  for (let k = 0; k < 60; k++) {
    const o = k * 0.012, i0 = Math.floor(o * a.sampleRate);
    let x = 0, y = 0, e = 0;
    for (let i = 0; i < a.sampleRate * 0.09; i++) {
      x += (b[i0 + i] - x) * w;
      y += (x - y) * w;
      const t = i / a.sampleRate;
      e += (y * (t < 0.018 ? t / 0.018 : Math.exp(-(t - 0.018) / 0.028))) ** 2;
    }
    essais.push([o, e]);
  }
  const milieu = essais.map((x) => x[1]).sort((p, q) => p - q)[30], ecart = (e: number) => Math.abs(Math.log(e / milieu));
  const grains = essais.sort((p, q) => ecart(p[1]) - ecart(q[1])).slice(0, 6).map((x) => x[0]);
  return { a, bus, maitre, bruit, grains };
}
function voie(s: Sortie, t0: number, att: number, tau: number, dur: number, force: number) {
  const g = s.a.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(forme(att, tau, dur, force), t0, dur);
  g.connect(s.bus);
  return g;
}
/** Une pièce posée : un souffle grave et un corps rond. Jamais deux fois tout à fait la même. */
function goutte(s: Sortie, t0: number, force = 1, haut = 1) {
  const { a } = s, h = haut * (1 + (Math.random() - 0.5) * 0.05), f = force * (1 + (Math.random() - 0.5) * 0.12);
  const n = a.createBufferSource(), f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter();
  n.buffer = s.bruit;
  for (const x of [f1, f2]) {
    x.type = 'lowpass';
    x.frequency.value = 340 * h;
    x.Q.value = 0.4;
  }
  n.connect(f1).connect(f2).connect(voie(s, t0, 0.016, 0.014, 0.086, 0.18 * f));
  n.start(t0, s.grains[Math.floor(Math.random() * s.grains.length)], 0.086);
  const o = a.createOscillator();
  o.frequency.value = 196 * h;
  o.connect(voie(s, t0, 0.016, 0.028, 0.156, 0.056 * f));
  o.start(t0);
  o.stop(t0 + 0.156);
}
/** Une note ronde et courte. Rend de quoi la faire taire avant qu'elle ne sonne. */
function note(s: Sortie, t0: number, hz: number, force = 1, longueur = 1, att = 0.018) {
  const voies = ([[0.9988, 0.5, 1], [1.0012, 0.5, 1], [2, 0.14, 0.55]] as const).map(([k, part, d]) => {
    const o = s.a.createOscillator(), tau = 0.15 * d * longueur, dur = att + tau * 5, g = voie(s, t0, att, tau, dur, 0.042 * part * force);
    o.frequency.value = hz * k;
    o.connect(g);
    o.start(t0);
    o.stop(t0 + dur);
    return g;
  });
  return () => voies.forEach((g) => g.disconnect());
}
const DO3 = 130.8, RE3 = 146.8, MI3 = 164.8, FAD3 = 185, LA3 = 220, SI3 = 246.9, RE4 = 293.7;
/** une série de puzzles monte cette échelle, puis reste en haut */
const SERIE = [RE3, MI3, FAD3, LA3, SI3, RE4];

/** Rien si le son est coupé, ou ce groupe-là. */
function ouvrir(g: Groupe): Sortie | undefined {
  if (!actif || volume <= 0 || !permis[g]) return;
  sortie ??= brancher();
  if (sortie.a.state === 'suspended') void sortie.a.resume();
  return sortie;
}
const des = (s: Sortie) => s.a.currentTime + 0.005;
/** quand la dernière pièce aura fini de se poser */
let libre = 0;
let dernier = { quand: 0, lui: false };
/** coupe la note du coup, si un résultat vient la remplacer */
let taire: (() => void) | undefined;

function coup(san: string, lui = false) {
  const t = performance.now(), presse = t - dernier.quand < 120 && !(dernier.lui && !lui);
  dernier = { quand: t, lui };
  taire = undefined;
  // une flèche du clavier gardée enfoncée fait défiler la partie en silence
  if (presse) return;
  const s = ouvrir('coups'), force = lui ? 0.72 : 1, haut = lui ? 0.88 : 1;
  let t0 = 0;
  if (s) {
    // un pré-move part en même temps que le coup d'en face : il attend que l'autre soit posé
    t0 = Math.max(des(s), libre);
    libre = t0 + 0.19;
    if (san.startsWith('O-O')) {
      goutte(s, t0, 0.85 * force, haut);
      goutte(s, t0 + 0.14, 0.7 * force, 0.9 * haut);
      libre += 0.14;
    } else if (san.includes('x')) {
      goutte(s, t0, 1.05 * force, 0.84 * haut);
      goutte(s, t0 + 0.085, 0.5 * force, haut);
    } else goutte(s, t0, force, haut);
    if (san.includes('=')) {
      const bas = note(s, t0 + 0.07, RE3, 0.5), haute = note(s, t0 + 0.22, LA3, 0.55);
      taire = () => (bas(), haute());
      return;
    }
  }
  if (!/[+#]/.test(san)) return;
  const e = ouvrir('echec');
  if (e) taire = note(e, (t0 || des(e)) + 0.05, LA3, 0.55, 0.7);
}
/** Un résultat remplace la note du même coup (échec, promotion), et attend que la pièce soit posée. */
function resultat(f: (s: Sortie, t0: number) => void) {
  const s = ouvrir('resultats');
  if (!s) return;
  taire?.();
  taire = undefined;
  f(s, Math.max(des(s), libre - 0.05));
}
function alerte(f: (s: Sortie, t0: number) => void) {
  const s = ouvrir('alertes');
  if (s) f(s, des(s));
}
const suite = (s: Sortie, t0: number, notes: number[], pas: number, force: number, longueur: number, att?: number) => notes.forEach((hz, i) => note(s, t0 + i * pas, hz, force, longueur, att));

export const son = {
  /** Un coup joué, d'après sa notation. `lui` : c'est l'autre qui joue. */
  coup,
  /** un pré-move préparé, pas encore joué */
  prepare() {
    const s = ouvrir('coups');
    if (s) goutte(s, des(s), 0.4, 1.12);
  },
  victoire: () => resultat((s, t) => suite(s, t, [RE3, FAD3, LA3, RE4], 0.15, 0.8, 1.5)),
  defaite: () => resultat((s, t) => suite(s, t, [FAD3, RE3], 0.225, 0.72, 1.2)),
  nulle: () => resultat((s, t) => void note(s, t, LA3, 0.65, 1.2)),
  reussi: (serie = 0) => resultat((s, t) => void note(s, t, SERIE[Math.min(serie, SERIE.length - 1)], 0.85)),
  erreur: () => resultat((s, t) => void note(s, t, DO3, 0.95, 0.35)),
  /** chacune des dix dernières secondes */
  seconde: () => alerte((s, t) => goutte(s, t, 0.35, 1.05)),
  rang: () => alerte((s, t) => suite(s, t, [RE3, LA3, RE4], 0.09, 0.7, 1.7, 0.12)),
  /** ce qu'on attendait est prêt */
  pret: () => alerte((s, t) => void note(s, t, LA3, 0.55)),
};
/** Un exemple de chaque groupe, pour les réglages. */
export const EXEMPLES: Record<Groupe, () => void> = { coups: () => coup('e4'), echec: () => coup('Qh5+'), resultats: son.victoire, alertes: son.rang };
/** Un exemple de ce qui n'est pas coupé. */
export function exemple() {
  const g = GROUPES.find((x) => permis[x]);
  if (g) EXEMPLES[g]();
}

export function regleSon(on: boolean, vol: number, groupes: Record<Groupe, boolean>) {
  [actif, volume, permis] = [on, vol, groupes];
  sortie?.maitre.gain.setTargetAtTime(on ? vol : 0, sortie.a.currentTime, 0.03);
}
