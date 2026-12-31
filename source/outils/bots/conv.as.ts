// Le calcul lourd de l'instinct : une convolution 3×3, quatre cases à la fois.
export function place(n: i32): usize { return heap.alloc(n) as usize; }
export function conv(w: usize, x: usize, y: usize, C: i32): void {
  memory.fill(y, 0, (C as usize) << 8);
  for (let o = 0; o < C; o++) {
    const Y = y + ((o as usize) << 8);
    for (let c = 0; c < C; c++) {
      const k = w + (((o * C + c) * 9) << 2);
      const a = v128.load32_splat(k), b = v128.load32_splat(k + 4), d = v128.load32_splat(k + 8), e = v128.load32_splat(k + 12), f = v128.load32_splat(k + 16), g = v128.load32_splat(k + 20), h = v128.load32_splat(k + 24), i = v128.load32_splat(k + 28), j = v128.load32_splat(k + 32);
      let p = x + ((c * 100) << 2), z = Y;
      for (let r = 0; r < 8; r++) {
        for (let u = 0; u < 2; u++) {
          let s = v128.load(z);
          s = f32x4.add(s, f32x4.mul(a, v128.load(p)));
          s = f32x4.add(s, f32x4.mul(b, v128.load(p + 4)));
          s = f32x4.add(s, f32x4.mul(d, v128.load(p + 8)));
          s = f32x4.add(s, f32x4.mul(e, v128.load(p + 40)));
          s = f32x4.add(s, f32x4.mul(f, v128.load(p + 44)));
          s = f32x4.add(s, f32x4.mul(g, v128.load(p + 48)));
          s = f32x4.add(s, f32x4.mul(h, v128.load(p + 80)));
          s = f32x4.add(s, f32x4.mul(i, v128.load(p + 84)));
          s = f32x4.add(s, f32x4.mul(j, v128.load(p + 88)));
          v128.store(z, s);
          p += 16; z += 16;
        }
        p += 8;
      }
    }
  }
}
