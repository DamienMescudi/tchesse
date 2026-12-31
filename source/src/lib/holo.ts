// Le film holographique d'une tuile : de la glace pilée, comme sur une carte brillante.
// Chaque facette a sa pente ; selon la position de la souris elle s'allume en argent, en bleu ou en violet. La pièce prend le même reflet.
import { image } from './oeuvre';

const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D im;uniform vec2 taille,m;uniform vec4 cadre;uniform float temps,dpr,seul;out vec4 o;
vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
vec3 ton(float x){ // argent, ciel, bleu, violet, lilas, argent
  vec3 c[6]=vec3[6](vec3(.90,.94,1.),vec3(.50,.80,1.),vec3(.34,.48,1.),vec3(.56,.36,1.),vec3(.84,.66,1.),vec3(.90,.94,1.));
  x=fract(x)*5.;int i=int(x);return mix(c[i],c[i+1],smoothstep(0.,1.,fract(x)));}
// une icône seule : pas de facettes autour, le métal irisé et son halo de la même couleur
void icone(vec2 px,vec2 v){
  vec2 u=(px-cadre.xy)/cadre.zw;float a=0.,w=0.;
  for(int i=0;i<40;i++){float k=(float(i)+.5)/40.,t=float(i)*2.39996;vec2 q=u+sqrt(k)*.62*vec2(cos(t),sin(t));float g=exp(-k*2.6);
    a+=g*textureLod(im,clamp(q,0.,1.),2.).a*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);w+=g;}
  a/=w;vec4 s=texture(im,clamp(u,0.,1.))*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
  float souffle=.9+.1*sin(temps*1.3),l=pow(s.g/max(s.a,.01),.92)*1.08;
  vec3 lueur=ton(u.y*.42+u.x*.30+temps*.045)*pow(a,1.5)*.95*souffle;
  vec3 t=ton(l*.62+u.y*.50-u.x*.42+dot(v,vec2(.5,.4))+temps*.045);
  float eclat=exp(-pow(dot(v,vec2(.82,.57))*3.2,2.));
  vec3 c=l*mix(vec3(1.),t*1.35,.66*(1.-.75*smoothstep(.62,.95,l)))*(1.10+.45*eclat);
  vec3 col=mix(lueur,min(c,vec3(1.)),s.a);o=vec4(col,max(s.a,max(col.r,max(col.g,col.b))));}
void main(){
  vec2 px=vec2(gl_FragCoord.x,taille.y-gl_FragCoord.y),p=px/taille.y,v=p-m*vec2(taille.x/taille.y,1.);
  if(seul>.5){icone(px,v);return;}
  vec2 g=px/(19.*dpr),b=floor(g),f=fract(g),id=b;float d1=9.,d2=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 q=vec2(x,y),r=q+h2(b+q)-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;id=b+q;}else if(d<d2)d2=d;}
  vec2 h=h2(id+7.3),n=(h-.5)*2.;
  float ang=dot(n,v)*.95+dot(n,vec2(cos(temps*.31),sin(temps*.23)))*.16+dot(p,vec2(.16,.10));
  vec3 c=ton(ang*.9+h.x*.35);
  float feu=pow(.5+.5*cos(6.2832*(ang*1.5+h.y)),9.),halo=exp(-dot(v,v)*1.15),bord=1.-smoothstep(0.,.10,sqrt(d2)-sqrt(d1));
  float place=mix(.28,1.,smoothstep(.10,.62,px.x/taille.x));             // calme sous le texte
  vec3 col=c*(.035+.07*halo+feu*(.13+.42*halo)+bord*(.02+.10*halo))*place;
  vec2 u=(px-cadre.xy)/cadre.zw;vec4 s=texture(im,clamp(u,0.,1.))*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
  float l=s.g/max(s.a,.01);
  vec3 r=ton(l*.55+u.y*.75+dot(v,vec2(.55,.35))+temps*.012);
  vec3 pc=l*mix(vec3(1.),r*1.28,.70*(1.-.45*smoothstep(.75,1.,l)))+c*feu*(.10+.30*halo)*smoothstep(.02,.35,l);
  col=mix(col,min(pc,vec3(1.)),s.a);
  o=vec4(col,max(s.a,max(col.r,max(col.g,col.b))));
}`;

/** À poser sur un canvas voisin de l'image, dans la tuile. Les icônes (`i-…`) s'irisent seules, sans film autour. */
export function holo(cv: HTMLCanvasElement, nom: string) {
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  const tuile = cv.parentElement!, img = tuile.querySelector('img')!;
  if (!gl) return {};
  const pr = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const x = gl.createShader(t)!;
    gl.shaderSource(x, s);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
    gl.attachShader(pr, x);
  }
  gl.bindAttribLocation(pr, 0, 'a');
  gl.linkProgram(pr);
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['taille', 'm', 'cadre', 'temps', 'dpr', 'seul'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mort = false, raf = 0, avant = 0, sur = false, x = 0.72, y = 0.4, tx = x, ty = y;
  void image(nom).then((i) => {
    if (mort) return;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    raf = requestAnimationFrame(tour);
  });
  function tour(t: number) {
    if (mort) return;
    raf = requestAnimationFrame(tour);
    if (avant && (fixe || (!sur && t - avant < 30))) return;
    const dt = Math.min(0.05, (t - avant) / 1000);
    avant = t;
    // sans la souris, la lumière se promène doucement
    if (!sur) (tx = 0.7 + 0.24 * Math.sin(t / 3100)), (ty = 0.45 + 0.35 * Math.cos(t / 4300));
    const k = 1 - Math.exp(-dt * (sur ? 9 : 1.6));
    x += (tx - x) * k;
    y += (ty - y) * k;
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) (cv.width = w), (cv.height = h);
    gl!.viewport(0, 0, w, h);
    gl!.uniform2f(U.taille, w, h);
    gl!.uniform2f(U.m, x, y);
    gl!.uniform4f(U.cadre, (img.offsetLeft - cv.offsetLeft) * d, (img.offsetTop - cv.offsetTop) * d, img.offsetWidth * d, img.offsetHeight * d);
    gl!.uniform1f(U.temps, t / 1000);
    gl!.uniform1f(U.dpr, d);
    gl!.uniform1f(U.seul, nom.startsWith('i-') ? 1 : 0);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  const suit = (e: PointerEvent) => {
    const r = tuile.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width;
    ty = (e.clientY - r.top) / r.height;
    sur = true;
  };
  const lache = () => (sur = false);
  tuile.addEventListener('pointermove', suit);
  tuile.addEventListener('pointerleave', lache);
  return {
    destroy() {
      mort = true;
      cancelAnimationFrame(raf);
      tuile.removeEventListener('pointermove', suit);
      tuile.removeEventListener('pointerleave', lache);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
