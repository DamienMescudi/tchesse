// Le tracé des flèches de l'échiquier, en cases : (0, 0) en haut à gauche, (8, 8) en bas à droite.
export interface Fleche {
  de: string;
  /** même case que `de` : la case est entourée */
  vers: string;
  /** vert : le coup à jouer ; rouge : le coup qui fait mal ; ambre : ce que le joueur dessine ; au labo, il a aussi les autres et le bleu */
  ton: 'bien' | 'mal' | 'bleu' | 'toi';
}
type P = [number, number];
/** où commence le corps, où il s'arrête, et la taille de la pointe */
const DEPART = 0.36, ARRIVEE = 0.3, POINTE = 0.32, AILE = 0.17, CREUX = 0.07, RETRAIT = 0.06, COURBE = 0.3;

const centre = (c: string, noirs: boolean): P => {
  const x = c.charCodeAt(0) - 97, y = +c[1] - 1;
  return noirs ? [7.5 - x, y + 0.5] : [x + 0.5, 7.5 - y];
};
const sens = (p: P, q: P): P => {
  const n = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return [(q[0] - p[0]) / n, (q[1] - p[1]) / n];
};
const pas = (p: P, u: P, l: number): P => [p[0] + u[0] * l, p[1] + u[1] * l];
const e = (p: P) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`;

/** Le corps (un trait), la pointe (une forme pleine), et les deux bouts entre lesquels la couleur se fond. */
export function tracer(f: Pick<Fleche, 'de' | 'vers'>, noirs: boolean): { corps: string; pointe: string; debut: P; fin: P } {
  const a = centre(f.de, noirs), b = centre(f.vers, noirs);
  if (f.de === f.vers) return { corps: `M${e([a[0] - 0.43, a[1] - 0.43])}h.86v.86h-.86Z`, pointe: '', debut: a, fin: a };
  const dx = b[0] - a[0], dy = b[1] - a[1];
  // le cavalier tourne : d'abord ses deux cases, puis la dernière
  const saut = Math.abs(dx * dy) === 2;
  const coude: P = saut ? (Math.abs(dx) > Math.abs(dy) ? [b[0], a[1]] : [a[0], b[1]]) : a;
  const u = sens(coude, b), v = saut ? sens(a, coude) : u;
  const debut = pas(a, v, DEPART), fin = pas(b, u, -ARRIVEE);
  const virage = saut ? `L${e(pas(coude, v, -COURBE))}Q${e(coude)} ${e(pas(coude, u, COURBE))}` : '';
  /** un point à `l` du bout, écarté de `k` */
  const bout = (l: number, k: number): P => [b[0] - u[0] * (RETRAIT + l) - u[1] * k, b[1] - u[1] * (RETRAIT + l) + u[0] * k];
  return { corps: `M${e(debut)}${virage}L${e(fin)}`, pointe: `M${e(bout(0, 0))}L${e(bout(POINTE, AILE))}L${e(bout(POINTE - CREUX, 0))}L${e(bout(POINTE, -AILE))}Z`, debut, fin };
}
