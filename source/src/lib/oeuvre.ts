// Les images de l'appli : six pièces sculptées et rendues par nos soins, puis défaites en direct
// (éclats, filaire, texte, grain). Rien n'est coloré ici sauf ce qui se décompose.
const F = import.meta.glob<string>('../art/*.webp', { query: '?url', import: 'default', eager: true });
export const ART = Object.fromEntries(Object.entries(F).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1, -5), v])) as Record<string, string>;
export type Sculpture = 'pion' | 'cavalier' | 'tour' | 'dame' | 'pendule' | `r-${string}`;

const cache = new Map<string, Promise<HTMLImageElement>>();
export function image(nom: string): Promise<HTMLImageElement> {
  let p = cache.get(nom);
  if (!p) {
    p = new Promise((ok, non) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = non;
      i.src = ART[nom];
    });
    cache.set(nom, p);
  }
  return p;
}
/** Les pixels d'une image, réduite à la taille voulue. */
export async function pixels(nom: string, w: number, h: number): Promise<ImageData> {
  const i = await image(nom);
  const c = new OffscreenCanvas(w, h);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(i, 0, 0, w, h);
  return x.getImageData(0, 0, w, h);
}
/** Hasard reproductible. */
export function des(graine: number) {
  let s = graine >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D im,fi;uniform vec2 taille;uniform vec4 cadre;uniform float coupe,temps,miroir;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 lire(sampler2D s,vec2 q,float l){q.x=mix(q.x,1.-q.x,miroir);vec4 c=textureLod(s,clamp(q,0.,1.),l);vec2 b=step(0.,q)*step(q,vec2(1.));return c*b.x*b.y;}
vec3 iris(float t){ // bleu profond, ciel, blanc froid, corail, paille, lilas
  vec3 c[7]=vec3[7](vec3(.10,.30,.62),vec3(.30,.70,.90),vec3(.90,.95,1.),vec3(.95,.42,.30),vec3(.97,.88,.62),vec3(.84,.64,.86),vec3(.16,.55,.56));
  t=fract(t)*7.;int i=int(t);return mix(c[i],c[(i+1)%7],smoothstep(.25,.75,fract(t)));}
void main(){
  vec2 px=vec2(gl_FragCoord.x,taille.y-gl_FragCoord.y);vec2 p=(px-cadre.xy)/cadre.zw;
  vec4 net=lire(im,p,0.);vec4 r=net;
  if(p.x>coupe){
    float asp=cadre.w/cadre.z;
    vec4 w=lire(fi,p,0.);float bat=floor(temps*.5);
    vec2 b=floor(p*vec2(11.,11.*asp));float n=h1(b+bat*.017);
    vec3 t=mix(vec3(1.),iris(p.y*1.1+p.x*.8+temps*.02),.55);
    r=vec4(w.rgb*t*1.15,w.a);
    r.rgb+=vec3(.9,.95,1.)*(1.-smoothstep(0.,.002,p.x-coupe))*step(.35,net.a)*.7;
  }
  o=vec4(min(r.rgb,vec3(1.)),clamp(max(r.a,max(r.r,max(r.g,r.b))),0.,1.));
}`;

/** La pièce à moitié rendue, à moitié en filaire. La coupe suit la souris ; l'image respire lentement et s'arrête quand on ne la voit plus. */
export function filer(cv: HTMLCanvasElement, nom: Sculpture, reg: { coupe?: number; echelle?: number; x?: number; calme?: boolean; miroir?: boolean } = {}) {
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false })!;
  if (!gl) return () => {};
  const sh = (t: number, s: string) => {
    const x = gl.createShader(t)!;
    gl.shaderSource(x, s);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
    return x;
  };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(pr, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(pr, n);
  const U = { taille: u('taille'), cadre: u('cadre'), coupe: u('coupe'), temps: u('temps'), miroir: u('miroir') };
  gl.uniform1i(u('im'), 0);
  gl.uniform1i(u('fi'), 1);
  const texture = (n: number, i: HTMLImageElement) => {
    gl.activeTexture(gl.TEXTURE0 + n);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const repos = reg.coupe ?? 0.5;
  const fixe = reg.calme || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let coupe = fixe ? repos : 0.95, but = repos, ratio = 0.8, pret = false, mort = false, dernier = 0, raf = 0, bouge = 0;
  const t0 = performance.now();
  Promise.all([image('h-' + nom), image('f-' + nom)]).then(([a, b]) => {
    if (mort) return;
    ratio = a.width / a.height;
    texture(0, a);
    texture(1, b);
    pret = true;
    raf = requestAnimationFrame(tour);
  });
  function tour(t: number) {
    if (mort) return;
    raf = requestAnimationFrame(tour);
    const vif = Math.abs(but - coupe) > 0.0008 || t < bouge;
    if (!pret || (dernier && t - dernier < (vif ? 15 : 120)) || (fixe && dernier && !vif && !change())) return;
    dernier = t;
    coupe += (but - coupe) * (vif ? 0.09 : 1);
    dessiner((t - t0) / 1000);
  }
  let lw = 0, lh = 0;
  const change = () => cv.clientWidth !== lw || cv.clientHeight !== lh;
  function dessiner(s: number) {
    const d = Math.min(2, devicePixelRatio || 1);
    lw = cv.clientWidth;
    lh = cv.clientHeight;
    const w = Math.round(lw * d), h = Math.round(lh * d);
    if (cv.width !== w || cv.height !== h) (cv.width = w), (cv.height = h);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const H = h * (reg.echelle ?? 1), W = H * ratio;
    gl.uniform2f(U.taille, w, h);
    gl.uniform4f(U.cadre, w * (reg.x ?? 0.5) - W / 2, (h - H) / 2, W, H);
    gl.uniform1f(U.coupe, coupe);
    gl.uniform1f(U.temps, fixe ? 3 : s);
    gl.uniform1f(U.miroir, reg.miroir ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const hote = cv.parentElement!;
  const suit = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    but = repos + ((e.clientX - r.left) / r.width - 0.5) * 0.34;
    bouge = performance.now() + 300;
  };
  const lache = () => (but = repos);
  hote.addEventListener('pointermove', suit);
  hote.addEventListener('pointerleave', lache);
  return () => {
    mort = true;
    cancelAnimationFrame(raf);
    hote.removeEventListener('pointermove', suit);
    hote.removeEventListener('pointerleave', lache);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

/** La pièce écrite avec du texte : plus la matière prend la lumière, plus la lettre est claire. */
export async function ecrire(cv: HTMLCanvasElement, nom: Sculpture, mots: string[], reg: { x?: number; echelle?: number } = {}) {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h || !mots.length) return;
  const corps = Math.max(8, Math.min(12, h / 72));
  cv.width = w * d;
  cv.height = h * d;
  const x = cv.getContext('2d')!;
  x.scale(d, d);
  const gh = 420, gw = Math.round(gh * 0.8), im = await pixels('g-' + nom, gw, gh), chrome = await pixels('h-' + nom, gw, gh);
  await document.fonts.load(`700 ${corps}px "Mona Sans Variable"`);
  const H = h * (reg.echelle ?? 1), W = H * 0.8, ox = w * (reg.x ?? 0.5) - W / 2, pas = corps * 1.06, al = des(7);
  const flux = mots.join(' ') + ' ';
  x.textBaseline = 'middle';
  x.font = `720 ${corps}px "Mona Sans Variable"`;
  const larg = new Map<string, number>();
  let k = 0;
  for (let y = pas / 2; y < H; y += pas) {
    for (let px = ox; px < ox + W; ) {
      const c = flux[k % flux.length];
      let l = larg.get(c);
      if (l === undefined) larg.set(c, (l = x.measureText(c).width + 0.35));
      const i = (Math.min(gh - 1, Math.floor((y / H) * gh)) * gw + Math.min(gw - 1, Math.floor(((px + l / 2 - ox) / W) * gw))) * 4;
      if (im.data[i + 3] > 128) {
        const lum = (im.data[i + 1] * 0.45 + chrome.data[i + 1] * 0.75) / 255;
        const bas = Math.max(0, (y / H - 0.74) / 0.22);
        if (al() > bas * 0.9 - lum * 0.35) {
          x.globalAlpha = Math.min(1, 0.09 + Math.pow(lum, 1.25) * 1.7);
          x.fillStyle = '#f3f5f6';
          x.fillText(c, px, y + (h - H) / 2);
        }
        k++;
      }
      px += l;
    }
  }
}

/** La pièce en poussière : une constellation de points, dense dans la lumière, qui se disperse d'un côté. */
export async function saupoudrer(cv: HTMLCanvasElement, nom: Sculpture, reg: { x?: number; echelle?: number } = {}) {
  const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  cv.width = w * d;
  cv.height = h * d;
  const x = cv.getContext('2d')!;
  const gh = 500, gw = 400, im = await pixels('g-' + nom, gw, gh);
  const al = des(11), H = h * (reg.echelle ?? 1), W = H * 0.8, ox = w * (reg.x ?? 0.5) - W / 2, oy = (h - H) / 2;
  const n = Math.round((W * H) / 2.1);
  for (let i = 0; i < n; i++) {
    const u = al(), v = al(), j = (Math.floor(v * gh) * gw + Math.floor(u * gw)) * 4;
    if (im.data[j + 3] < 128) continue;
    const lum = im.data[j + 1] / 255;
    if (al() > Math.pow(lum, 1.15) * 1.25 + 0.015) continue;
    const vent = Math.max(0, u - 0.5) * 2, part = al() < vent * 0.5 ? Math.pow(al(), 3) : 0;
    const X = ox + u * W + part * W * 0.62, Y = oy + v * H - part * H * 0.16 * al();
    const t = al() < 0.06 ? 1.6 : 1;
    x.fillStyle = `rgba(243,245,246,${(0.35 + al() * 0.65) * (1 - part * 0.6)})`;
    x.fillRect(Math.round(X * d), Math.round(Y * d), t * d * 0.8, t * d * 0.8);
  }
}
