// Construit depuis outils/bots/conv.as.ts : le calcul lourd, en version rapide.
const OCTETS = Uint8Array.from(atob('AGFzbQEAAAABEANgBH9/f38AYAAAYAF/AX8CDQEDZW52BWFib3J0AAADBAMBAgAFAwEAAQYGAX8BQQALBxkDBXBsYWNlAAIEY29udgADBm1lbW9yeQIACAEBDAEECqQEAwcAQYwJJAALgwEBBH8gAEH8////A0sEQEGgCEHgCEEhQR0QAAALIwBBBGoiASAAQRNqQXBxQQRrIgBqIgI/ACIDQRB0QQ9qQXBxIgRLBEAgAyACIARrQf//A2pBgIB8cUEQdiIEIAMgBEobQABBAEgEQCAEQABBAEgEQAALCwsjACACJAAgADYCACABC5QDAgd/CXsgAkEAIANBCHT8CwADQCADIAhKBEAgAiAIQQh0aiEFQQAhBwNAIAMgB0oEQCAAIAMgCGwgB2pBJGxqIgT9CQIAIQsgBEEEav0JAgAhDCAEQQhq/QkCACENIARBDGr9CQIAIQ4gBEEQav0JAgAhDyAEQRRq/QkCACEQIARBGGr9CQIAIREgBEEcav0JAgAhEiAEQSBq/QkCACETIAEgB0GQA2xqIQYgBSEEQQAhCQNAIAlBCEgEQEEAIQoDQCAKQQJIBEAgBCAE/QAEACALIAb9AAQA/eYB/eQBIAwgBv0ABAT95gH95AEgDSAG/QAECP3mAf3kASAOIAb9AAQo/eYB/eQBIA8gBv0ABCz95gH95AEgECAG/QAEMP3mAf3kASARIAb9AARQ/eYB/eQBIBIgBv0ABFT95gH95AEgEyAG/QAEWP3mAf3kAf0LBAAgBkEQaiEGIARBEGohBCAKQQFqIQoMAQsLIAZBCGohBiAJQQFqIQkMAQsLIAdBAWohBwwBCwsgCEEBaiEIDAELCwsLbwQAQYwICwE8AEGYCAsvAgAAACgAAABBAGwAbABvAGMAYQB0AGkAbwBuACAAdABvAG8AIABsAGEAcgBnAGUAQcwICwE8AEHYCAslAgAAAB4AAAB+AGwAaQBiAC8AcgB0AC8AcwB0AHUAYgAuAHQAcw=='), (c) => c.charCodeAt(0));
interface Conv { memory: WebAssembly.Memory; place(n: number): number; conv(w: number, x: number, y: number, C: number): void }
const M = new WebAssembly.Instance(new WebAssembly.Module(OCTETS), { env: { abort() {} } }).exports as unknown as Conv;
const rangs = new WeakMap<Float32Array, number>();
let X = 0, Y = 0, taille = 0;
const vue = (p: number, n: number) => new Float32Array(M.memory.buffer, p, n);
/** Convolution 3×3 sur un plateau bordé de zéros (10×10) : pas de cas particulier au bord. */
export function conv(w: Float32Array, b: Float32Array | undefined, x: Float32Array, C: number): Float32Array {
  let k = rangs.get(w);
  if (k === undefined) { k = M.place(w.length * 4); vue(k, w.length).set(w); rangs.set(w, k); }
  if (C > taille) { X = M.place(C * 400); Y = M.place(C * 256); taille = C; }
  const P = vue(X, C * 100).fill(0);
  for (let c = 0; c < C; c++) for (let r = 0; r < 8; r++) P.set(x.subarray(c * 64 + r * 8, c * 64 + r * 8 + 8), c * 100 + (r + 1) * 10 + 1);
  M.conv(k, X, Y, C);
  const y = vue(Y, C * 64).slice();
  if (b) for (let o = 0; o < C; o++) for (let u = 0; u < 64; u++) y[o * 64 + u] += b[o];
  return y;
}
