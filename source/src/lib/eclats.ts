// La cassure : la pièce est taillée en éclats irréguliers, de vrais petits solides avec leur épaisseur.
// À gauche de la faille ils tiennent ensemble ; à droite ils se détachent, tournent et dérivent.
// La souris les pousse là où elle passe : ils ont une masse, donc de l'élan, et reviennent en douceur.
import { des, image, pixels, type Sculpture } from './oeuvre';

const VS = `#version 300 es
precision highp float;precision highp sampler2D;
layout(location=0) in vec4 pos;   // point dans l'éclat (x, y), profondeur, distance au bord
layout(location=1) in vec4 pale;  // centre de l'éclat (x, y), numéro, 0 = face, 1 = tranche
layout(location=2) in vec2 nor;   // normale de la tranche
uniform sampler2D etat;uniform vec2 taille;uniform vec4 cadre;uniform float ratio;
out vec2 uv;out vec3 n;out float bord,tr;flat out float dd,chaud,num;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0, 0,c,s, 0,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s, 0,1,0, s,0,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0, -s,c,0, 0,0,1);}
void main(){
  int i=int(pale.z);vec4 A=texelFetch(etat,ivec2(i,0),0),B=texelFetch(etat,ivec2(i,1),0);
  mat3 R=rz(A.z)*ry(B.y)*rx(B.x);
  vec3 q=R*vec3(pos.xy*A.w,pos.z*A.w);
  vec2 p=pale.xy+A.xy+q.xy*(1.+q.z*1.6);
  n=R*(pale.w>.5?vec3(nor,0.):vec3(0.,0.,1.));
  uv=(pale.xy+pos.xy)/vec2(ratio,1.);bord=pos.w;tr=pale.w;dd=B.z;chaud=B.w;num=pale.z;
  vec2 px=cadre.xy+p*cadre.w;gl_Position=vec4(px.x/taille.x*2.-1.,1.-px.y/taille.y*2.,0.,1.);
}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D im;uniform float miroir,cote,teinte;
in vec2 uv;in vec3 n;in float bord,tr;flat in float dd,chaud,num;out vec4 o;
float h(float x){return fract(sin(x*91.17)*43758.55);}
// les couleurs de revenu de l'acier chauffé : argent, paille, bronze, pourpre, bleu, ciel ; elles glissent avec l'angle
vec3 film(float x){
  vec3 c[7]=vec3[7](vec3(.86,.89,.94),vec3(.96,.82,.54),vec3(.86,.47,.27),vec3(.58,.27,.50),vec3(.20,.35,.80),vec3(.50,.76,.97),vec3(.90,.94,1.));
  x=abs(fract(x*.5)*2.-1.)*5.999;int i=int(x);return mix(c[i],c[i+1],smoothstep(0.,1.,fract(x)));}
vec4 lire(vec2 q){q.x=mix(q.x,1.-q.x,miroir);return texture(im,clamp(q,0.,1.));}
void main(){
  vec3 N=normalize(n);float libre=smoothstep(0.,.10,dd+chaud*.05);
  vec4 c=lire(uv+N.xy*.10*libre*(1.-tr));vec4 s=lire(uv);
  float a=mix(s.a,smoothstep(.55,.92,s.a),libre);if(a<.004)discard;
  float face=clamp(N.z,0.,1.);
  // la teinte suit la matière (deux éclats voisins se ressemblent), puis l'angle de chacun
  vec3 t=film(.55+.42*sin(uv.x*5.3+uv.y*3.1)*cos(uv.y*6.7-uv.x*2.)+.16*(h(num)-.5)+(1.-face)*.9+N.x*.22);vec3 metal=c.rgb/max(c.a,.3);metal=metal/max(max(metal.r,max(metal.g,metal.b)),.12)*.82;t=mix(metal,t,teinte);
  vec3 L=normalize(vec3(-.45,-.65,.62));
  float dif=max(dot(N,L),0.),spec=pow(max(dot(reflect(vec3(0.,0.,-1.),N),L),0.),22.);
  vec3 col;
  if(tr>.5){
    col=(t*.75+.18)*(.12+1.1*dif)+vec3(1.,.98,.95)*spec*.8;a*=libre;
  }else{
    float k=libre*(.42+.40*smoothstep(0.,.5,dd));
    vec3 m=mix(s.rgb,c.rgb,libre)/max(mix(s.a,c.a,libre),.3)*mix(1.,.95,libre);
    if(libre<.01)m=s.rgb/max(s.a,.004);
    col=m*mix(vec3(1.),t*1.45,k)+(t*(.10+.62*(1.-face*face)))*k+vec3(1.)*spec*.55*libre;
    float b=1.-smoothstep(0.,1.6,bord*cote);           // l'arête accroche la lumière
    col+=mix(vec3(.9,.95,1.),t*1.2,.4)*b*libre*(.16+.70*dif);
  }
  col=min(col,vec3(1.));o=vec4(col*a,a);
}`;
const VP = `#version 300 es
precision highp float;
layout(location=0) in vec4 g;     // naissance (x, y), deux hasards
uniform vec2 taille;uniform vec4 cadre;uniform float temps,dpr,part;uniform vec4 souris;
out vec3 c;out float al;
void main(){
  float age=fract(temps*(.045+.06*g.w)+g.z*7.31),v=pow(age,1.35);
  vec2 p=g.xy+v*vec2(.20+.42*g.w,(g.y-.52)*.34-.05);
  p+=age*.055*vec2(sin(p.y*9.+temps*.31+g.z*20.),cos(p.x*8.-temps*.27+g.w*17.));
  vec2 m=p-souris.xy;float r=length(m)+1e-4;p+=m/r*exp(-r*r*55.)*.075*souris.z;
  vec2 px=cadre.xy+p*cadre.w;gl_Position=vec4(px.x/taille.x*2.-1.,1.-px.y/taille.y*2.,0.,1.);
  gl_PointSize=max(1.,dpr*(.7+2.3*pow(g.z,5.))*(1.-.5*age));
  float f=.5+.5*sin(temps*(1.+3.*g.w)+g.z*40.);
  c=mix(vec3(.88,.93,1.),g.w<.5?vec3(.50,.70,1.):vec3(1.,.80,.52),.6*g.z);
  al=smoothstep(0.,.08,age)*(1.-smoothstep(.45,1.,age))*(.25+.75*f)*part;
}`;
const FP = `#version 300 es
precision mediump float;in vec3 c;in float al;out vec4 o;void main(){float r=length(gl_PointCoord-.5);float a=al*(1.-smoothstep(.3,.5,r));o=vec4(min(c,vec3(1.))*a,a);}`;

type P = [number, number];
const aire = (p: P[]) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2;
const milieu = (p: P[]): P => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];

/** Fend une plaque de proche en proche jusqu'à la taille d'éclat voulue à cet endroit. */
function fendre(plaque: P[], voulu: (m: P) => number, r: () => number): P[][] {
  const finis: P[][] = [], file: P[][] = [plaque];
  while (file.length) {
    const p = file.pop()!, m = milieu(p);
    if (aire(p) < voulu(m) * (0.45 + 1.9 * r() * r())) {
      finis.push(p);
      continue;
    }
    // en travers de la longueur, avec un angle franc : des éclats pointus plutôt que des carreaux
    let long = 0, ang = 0;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > long) (long = l), (ang = Math.atan2(b[1] - a[1], b[0] - a[0]));
    });
    const t = ang + Math.PI / 2 + (r() - 0.5) * 1.5, nx = -Math.sin(t), ny = Math.cos(t);
    const d = (m[0] + (r() - 0.5) * long * 0.22) * nx + (m[1] + (r() - 0.5) * long * 0.22) * ny;
    const A: P[] = [], B: P[] = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d;
      (da >= 0 ? A : B).push(a);
      if (da >= 0 !== db >= 0) {
        const k = da / (da - db), q: P = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        A.push(q);
        B.push(q);
      }
    });
    if (A.length < 3 || B.length < 3) finis.push(p);
    else file.push(A, B);
  }
  return finis;
}

export function briser(cv: HTMLCanvasElement, nom: Sculpture, reg: { coupe?: number; echelle?: number; x?: number; /** posée au sol du cadre, plutôt que centrée en hauteur */ sol?: boolean; calme?: boolean; miroir?: boolean; /** 1 = acier chauffé, 0 = la couleur du métal */ teinte?: number } = {}) {
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true })!;
  if (!gl) return () => {};
  const programme = (v: string, f: string) => {
    const pr = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
      const x = gl.createShader(t)!;
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
      gl.attachShader(pr, x);
    }
    gl.linkProgram(pr);
    return { pr, u: (n: string) => gl.getUniformLocation(pr, n) };
  };
  const E = programme(VS, FS), G = programme(VP, FP);
  const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coupe = reg.coupe ?? 0.5;
  let ratio = 0.8, N = 0, sommets = 0, grains = 0, mort = false, raf = 0, avant = 0, duree = 0, ouvert = 0;
  let etat = new Float32Array(0), S = new Float32Array(0), F = new Float32Array(0);
  let voile: WebGLVertexArrayObject, voileG: WebGLVertexArrayObject;
  // la souris, dans le repère de la pièce (hauteur = 1)
  const m = { x: 9, y: 9, vx: 0, vy: 0, la: 0, but: 0, tx: 9, ty: 9 };

  Promise.all([image('h-' + nom), image('h-' + nom).then((i) => pixels('h-' + nom, Math.round((240 * i.width) / i.height), 240))]).then(([im, px]) => {
    if (mort) return;
    ratio = im.width / im.height;
    const r = des(nom.length * 977 + nom.charCodeAt(0));
    const alpha = (x: number, y: number) => {
      let i = Math.round((x / ratio) * (px.width - 1));
      if (reg.miroir) i = px.width - 1 - i;
      const j = Math.round(y * (px.height - 1));
      return i < 0 || j < 0 || i >= px.width || j >= px.height ? 0 : px.data[(j * px.width + i) * 4 + 3] / 255;
    };
    // une faille qui serpente, pas une ligne
    const faille = (y: number) => coupe * ratio + 0.045 * Math.sin(y * 7.3 + 1.1) + 0.028 * Math.sin(y * 17.9 + 0.4) + 0.012 * Math.sin(y * 41);
    const voulu = ([x, y]: P) => {
      const s = x - faille(y);
      return s < 0 ? 0.0011 + Math.min(1, -s / 0.12) * 0.0022 : 0.0011 * Math.pow(1 - Math.min(1, s / 0.34), 1.5) + 0.00009;
    };
    const V: number[] = [], C: number[] = [], naissances: number[] = [];
    for (const p of fendre([[0, 0], [ratio, 0], [ratio, 1], [0, 1]], voulu, r)) {
      const c = milieu(p), l = [c, ...p, ...p.map((a): P => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2])].map(([x, y]) => alpha(x, y)), max = Math.max(...l);
      const s = c[0] - faille(c[1]) + (r() - 0.5) * 0.05, d = Math.max(0, Math.min(1, s / 0.36));
      if (max < 0.012 || (d > 0.12 && max < 0.6)) continue;
      const t = Math.sqrt(aire(p)), id = N++;
      // centre, détachement, taille, puis des hasards propres à l'éclat
      C.push(c[0], c[1], d, t, r(), r(), r(), r());
      if (d > 0.05 && l[0] > 0.6) naissances.push(c[0], c[1], d);
      const ep = -Math.min(0.02, t * 0.42), loc = p.map((a): P => [a[0] - c[0], a[1] - c[1]]);
      const sens = Math.sign(loc.reduce((q, a, i) => q + a[0] * loc[(i + 1) % loc.length][1] - loc[(i + 1) % loc.length][0] * a[1], 0));
      loc.forEach((a, i) => {
        const b = loc[(i + 1) % loc.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (sens * (b[1] - a[1])) / w, ny = (-sens * (b[0] - a[0])) / w;
        for (const [q, z] of [[a, 0], [b, 0], [b, ep], [a, 0], [b, ep], [a, ep]] as [P, number][]) V.push(q[0], q[1], z, 0, c[0], c[1], id, 1, nx, ny);
      });
      loc.forEach((a, i) => {
        const b = loc[(i + 1) % loc.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = Math.abs(a[0] * b[1] - a[1] * b[0]) / w;
        V.push(0, 0, 0, h, c[0], c[1], id, 0, 0, 0, a[0], a[1], 0, 0, c[0], c[1], id, 0, 0, 0, b[0], b[1], 0, 0, c[0], c[1], id, 0, 0, 0);
      });
    }
    F = new Float32Array(C);
    S = new Float32Array(N * 12); // x y vx vy, angle va, bascule x vx, bascule y vy, chaleur
    etat = new Float32Array(N * 8);
    sommets = V.length / 10;
    voile = gl.createVertexArray()!;
    gl.bindVertexArray(voile);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
    for (const [i, n, o] of [[0, 4, 0], [1, 4, 16], [2, 2, 32]]) gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o);
    const g: number[] = [];
    for (let i = 0; i < 1500 && naissances.length; i++) {
      const k = Math.floor(r() * (naissances.length / 3)) * 3;
      g.push(naissances[k] + (r() - 0.5) * 0.03, naissances[k + 1] + (r() - 0.5) * 0.03, r(), r());
    }
    grains = g.length / 4;
    voileG = gl.createVertexArray()!;
    gl.bindVertexArray(voileG);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 2, 0, gl.RGBA, gl.FLOAT, null);
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (fixe) for (let i = 0; i < 260; i++) pousser(1 / 60);
    raf = requestAnimationFrame(tour);
  });

  /** Un pas de physique : chaque éclat est tenu à sa place par un ressort, d'autant plus mou qu'il est détaché. */
  function pousser(dt: number) {
    duree += dt;
    ouvert += (1 - ouvert) * Math.min(1, dt * 1.9);
    m.la += (m.but - m.la) * Math.min(1, dt * 7);
    const nx = m.x + (m.tx - m.x) * Math.min(1, dt * 16), ny = m.y + (m.ty - m.y) * Math.min(1, dt * 16);
    m.vx = (nx - m.x) / dt;
    m.vy = (ny - m.y) / dt;
    m.x = nx;
    m.y = ny;
    const vite = Math.min(2.4, Math.hypot(m.vx, m.vy)), frein = vite / (Math.hypot(m.vx, m.vy) || 1), t = duree, R = 0.15;
    for (let i = 0; i < N; i++) {
      const f = i * 8, s = i * 12, cx = F[f], cy = F[f + 1], d = F[f + 2] * ouvert, h1 = F[f + 4], h2 = F[f + 5], h3 = F[f + 6], h4 = F[f + 7];
      const leger = 1 - Math.min(1, F[f + 3] / 0.034);
      // la dérive : vers la droite, en éventail, portée par un courant lent
      const l = d * d * (0.10 + 0.24 * h1 + 0.14 * leger) + d * 0.028;
      const c1 = Math.sin(cy * 6.1 + t * 0.33 + h2 * 2) + 0.6 * Math.sin(cx * 11 - t * 0.21 + cy * 4), c2 = Math.cos(cx * 7.3 + t * 0.27 + h3 * 2) + 0.6 * Math.sin(cy * 9.7 + t * 0.24);
      let bx = l + c1 * 0.017 * d, by = l * ((cy - 0.5) * 1.1 - 0.12 + (h2 - 0.5) * 0.7) + c2 * 0.020 * d;
      let px = 0, py = 0, w = 0;
      const ox = cx + S[s] - m.x, oy = cy + S[s + 1] - m.y, r2 = (ox * ox + oy * oy) / (R * R);
      if (r2 < 1 && m.la > 0.01) {
        w = (1 - r2) * (1 - r2) * m.la;
        const r = Math.sqrt(ox * ox + oy * oy) + 1e-4, prise = 0.14 + 0.86 * Math.min(1, d * 5);
        bx += (ox / r) * w * 0.030 * prise;
        by += (oy / r) * w * 0.030 * prise;
        const g = w * prise * (0.8 + 0.8 * leger);
        px = (m.vx * frein * 2.6 + (ox / r) * vite * 1.7) * g;
        py = (m.vy * frein * 2.6 + (oy / r) * vite * 1.7) * g;
        S[s + 10] = Math.min(1, S[s + 10] + w * vite * dt * 3.2);
      }
      S[s + 10] *= Math.exp(-dt / 0.9);
      const chaud = S[s + 10], k = d > 0.02 ? 34 - 24 * Math.sqrt(d) : 70, c = 2 * Math.sqrt(k) * 0.52;
      S[s + 2] += (k * (bx - S[s]) - c * S[s + 2] + px) * dt;
      S[s + 3] += (k * (by - S[s + 1]) - c * S[s + 3] + py) * dt;
      S[s] += S[s + 2] * dt;
      S[s + 1] += S[s + 3] * dt;
      // la rotation suit : détachement, courant, puis coup de souris
      const el = Math.min(1, d * 2.2), sx = (h1 - 0.5) * 2, sy = (h2 - 0.5) * 2;
      const ba = sx * el * 0.9 + el * 0.35 * Math.sin(t * (0.18 + 0.3 * h3) + h4 * 6) + chaud * sy * 0.5;
      const bu = el * (sy * 0.75 + 0.42 * Math.sin(t * (0.25 + 0.4 * h4) + h1 * 6)) + chaud * sx * 0.8;
      const bv = el * ((h3 - 0.5) * 1.6 + 0.42 * Math.cos(t * (0.22 + 0.4 * h1) + h2 * 6)) + chaud * (h4 - 0.5) * 1.6;
      const kr = 16, cr = 4.4;
      S[s + 5] += (kr * (ba - S[s + 4]) - cr * S[s + 5] + px * sy * 3) * dt;
      S[s + 4] += S[s + 5] * dt;
      S[s + 7] += (kr * (bu - S[s + 6]) - cr * S[s + 7] - py * 5) * dt;
      S[s + 6] += S[s + 7] * dt;
      S[s + 9] += (kr * (bv - S[s + 8]) - cr * S[s + 9] + px * 5) * dt;
      S[s + 8] += S[s + 9] * dt;
      const e = i * 4, b = N * 4 + e, borne = (v: number) => Math.max(-1.25, Math.min(1.25, v));
      etat[e] = S[s];
      etat[e + 1] = S[s + 1];
      etat[e + 2] = S[s + 4];
      etat[e + 3] = (1 - 0.42 * d * h3) * (1 - Math.max(0, (d - 0.72) / 0.28) * (0.5 + 0.5 * h4)) - chaud * 0.10 + (d > 0.02 ? 0 : 0.004);
      etat[b] = borne(S[s + 6]);
      etat[b + 1] = borne(S[s + 8]);
      etat[b + 2] = d;
      etat[b + 3] = chaud;
    }
  }
  function tour(t: number) {
    if (mort) return;
    raf = requestAnimationFrame(tour);
    const vif = m.la > 0.02 || m.but > 0 || ouvert < 0.97 || cv.clientWidth !== lw || cv.clientHeight !== lh;
    if (avant && ((!vif && t - avant < 30) || (fixe && !vif))) return;
    const dt = Math.min(0.05, avant ? (t - avant) / 1000 : 0.016);
    avant = t;
    if (!fixe) for (let i = 0, n = Math.max(1, Math.round(dt / 0.0167)); i < n; i++) pousser(dt / n);
    dessiner();
  }
  let lw = 0, lh = 0;
  const cadre = () => {
    const H = lh * (reg.echelle ?? 1);
    return [lw * (reg.x ?? 0.5) - (H * ratio) / 2, reg.sol ? lh * 0.995 - H : (lh - H) / 2, H * ratio, H];
  };
  function dessiner() {
    const d = Math.min(2, devicePixelRatio || 1);
    lw = cv.clientWidth;
    lh = cv.clientHeight;
    const w = Math.round(lw * d), h = Math.round(lh * d);
    if (cv.width !== w || cv.height !== h) (cv.width = w), (cv.height = h);
    const c = cadre().map((v) => v * d) as [number, number, number, number];
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(E.pr);
    gl.activeTexture(gl.TEXTURE1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 2, gl.RGBA, gl.FLOAT, etat);
    gl.uniform1i(E.u('im'), 0);
    gl.uniform1i(E.u('etat'), 1);
    gl.uniform2f(E.u('taille'), w, h);
    gl.uniform4f(E.u('cadre'), ...c);
    gl.uniform1f(E.u('ratio'), ratio);
    gl.uniform1f(E.u('miroir'), reg.miroir ? 1 : 0);
    gl.uniform1f(E.u('cote'), c[3] / d);
    gl.uniform1f(E.u('teinte'), reg.teinte ?? 1);
    gl.bindVertexArray(voile);
    gl.drawArrays(gl.TRIANGLES, 0, sommets);
    gl.useProgram(G.pr);
    gl.uniform2f(G.u('taille'), w, h);
    gl.uniform4f(G.u('cadre'), ...c);
    gl.uniform1f(G.u('temps'), duree);
    gl.uniform1f(G.u('dpr'), d);
    gl.uniform1f(G.u('part'), ouvert);
    gl.uniform4f(G.u('souris'), m.x, m.y, m.la, 0);
    gl.bindVertexArray(voileG);
    gl.drawArrays(gl.POINTS, 0, grains);
  }
  const hote = cv.parentElement!;
  const suit = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect(), c = cadre();
    m.tx = (e.clientX - r.left - c[0]) / c[3];
    m.ty = (e.clientY - r.top - c[1]) / c[3];
    if (!m.but) (m.x = m.tx), (m.y = m.ty);
    m.but = 1;
  };
  const lache = () => (m.but = 0);
  if (!reg.calme && !fixe) hote.addEventListener('pointermove', suit), hote.addEventListener('pointerleave', lache);
  return () => {
    mort = true;
    cancelAnimationFrame(raf);
    hote.removeEventListener('pointermove', suit);
    hote.removeEventListener('pointerleave', lache);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
