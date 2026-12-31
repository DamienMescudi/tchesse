// Sons feutrés : des pièces posées sur du tissu, et un petit kalimba pour les bonnes nouvelles.
// Rien d'aigu ni de sec : attaques douces, tout passe par un filtre grave et une légère pièce autour.
type Ctx = BaseAudioContext;
export interface Sortie {
  a: Ctx;
  bus: AudioNode;
}
let ctx: AudioContext | undefined;
let sortie: Sortie | undefined;
let maitre: GainNode | undefined;
let actif = true;
let volume = 0.7;

/** Chaîne de sortie commune : filtre doux, un peu de réverbération, volume. */
export function brancher(a: Ctx, vol: number): Sortie & { gain: GainNode } {
  const bus = a.createGain();
  const filtre = a.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.value = 2600;
  filtre.Q.value = 0.3;
  const gain = a.createGain();
  gain.gain.value = vol;
  // une pièce avec des rideaux : courte, sombre
  const n = Math.floor(a.sampleRate * 0.9);
  const imp = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = imp.getChannelData(c);
    let p = 0;
    for (let i = 0; i < n; i++) {
      p += (Math.random() * 2 - 1 - p) * 0.12;
      d[i] = p * Math.pow(1 - i / n, 3.2);
    }
  }
  const salle = a.createConvolver();
  salle.buffer = imp;
  const humide = a.createGain();
  humide.gain.value = 0.22;
  bus.connect(filtre);
  filtre.connect(gain);
  filtre.connect(salle).connect(humide).connect(gain);
  gain.connect(a.destination);
  return { a, bus, gain };
}

/** Une pièce posée sur le feutre : un petit corps grave, et le frottement du tissu. */
function poser({ a, bus }: Sortie, t: number, force: number, grave = 1) {
  const t0 = a.currentTime + t;
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(270 * grave, t0);
  o.frequency.exponentialRampToValueAtTime(150 * grave, t0 + 0.07);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.5 * force, t0 + 0.007);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
  o.connect(g).connect(bus);
  o.start(t0);
  o.stop(t0 + 0.17);

  const len = Math.floor(a.sampleRate * 0.07);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const x = i / len;
    d[i] = (Math.random() * 2 - 1) * Math.min(1, x * 14) * Math.pow(1 - x, 4);
  }
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const h = a.createGain();
  h.gain.value = 0.55 * force;
  s.connect(f).connect(h).connect(bus);
  s.start(t0);
}
/** Lame de kalimba : ronde, avec un soupçon d'octave. */
function lame({ a, bus }: Sortie, freq: number, t: number, vol: number, dur = 1.1) {
  const t0 = a.currentTime + t;
  for (const [k, v, d] of [[1, 1, dur], [2, 0.16, dur * 0.5], [3.02, 0.05, dur * 0.22]]) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = freq * k;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol * v, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g).connect(bus);
    o.start(t0);
    o.stop(t0 + d + 0.02);
  }
}
// gamme pentatonique : quelle que soit la note, ça tombe juste
const GAMME = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const hz = (demi: number) => 261.6 * Math.pow(2, demi / 12);

export const PARTITION: Record<string, (s: Sortie, combo?: number) => void> = {
  coup: (s) => poser(s, 0, 0.8),
  prise: (s) => (poser(s, 0, 0.9, 0.82), poser(s, 0.075, 0.45, 1.1)),
  juste: (s, combo = 0) => {
    const d = GAMME[Math.min(combo, GAMME.length - 1)];
    lame(s, hz(d), 0, 0.2);
    lame(s, hz(d + 7), 0.1, 0.14);
  },
  faux: (s) => (lame(s, hz(-7), 0, 0.2, 0.6), lame(s, hz(-10), 0.14, 0.18, 0.8)),
  victoire: (s) => [0, 4, 7, 11, 14].forEach((d, i) => lame(s, hz(d), i * 0.13, 0.17, 1.6)),
  // un petit appui mat
  tic: (s) => poser(s, 0, 0.22, 1.5),
};
function jouer(nom: string, combo?: number) {
  if (!actif || volume <= 0) return;
  if (!ctx) {
    ctx = new AudioContext();
    const b = brancher(ctx, volume);
    sortie = b;
    maitre = b.gain;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  PARTITION[nom](sortie!, combo);
}
export function regleSon(on: boolean, vol = volume) {
  actif = on;
  volume = vol;
  if (maitre && ctx) maitre.gain.setTargetAtTime(vol, ctx.currentTime, 0.03);
}
export const son = {
  coup: () => jouer('coup'),
  prise: () => jouer('prise'),
  juste: (combo = 0) => jouer('juste', combo),
  faux: () => jouer('faux'),
  victoire: () => jouer('victoire'),
  tic: () => jouer('tic'),
};
