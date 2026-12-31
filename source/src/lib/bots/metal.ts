// Un bot = une masse de métal liquide. Une seule forme, dix métaux et un miroir noir, cinq humeurs. Tout est calculé, aucune image.
export interface Metal {
  teinte: [number, number, number];
  rugueux: number;
  /** ce que la surface bouge toute seule, et à quelle vitesse */
  repos: number;
  vif: number;
  /** nombre de pics quand il attaque */
  pics: number;
  lourd: number;
  gouttes?: number;
  irise?: number;
  facettes?: number;
}
export const METAUX: Record<string, Metal> = {
  Étain: { teinte: [0.86, 0.87, 0.86], rugueux: 0.42, repos: 0.16, vif: 0.55, pics: 64, lourd: 0.22 },
  Plomb: { teinte: [0.42, 0.45, 0.5], rugueux: 0.55, repos: 0.07, vif: 0.25, pics: 52, lourd: 0.34 },
  Cuivre: { teinte: [0.93, 0.56, 0.4], rugueux: 0.2, repos: 0.17, vif: 1.25, pics: 84, lourd: 0.04 },
  Zinc: { teinte: [0.66, 0.72, 0.78], rugueux: 0.36, repos: 0.05, vif: 0.45, pics: 90, lourd: 0.1 },
  Mercure: { teinte: [0.94, 0.95, 0.96], rugueux: 0.02, repos: 0.26, vif: 1.1, pics: 72, lourd: 0.1, gouttes: 1 },
  Nickel: { teinte: [0.8, 0.76, 0.69], rugueux: 0.16, repos: 0.08, vif: 0.6, pics: 110, lourd: 0.02 },
  Cobalt: { teinte: [0.48, 0.6, 0.86], rugueux: 0.14, repos: 0.13, vif: 1.0, pics: 96, lourd: 0 },
  Chrome: { teinte: [0.9, 0.93, 0.97], rugueux: 0.0, repos: 0.035, vif: 0.4, pics: 150, lourd: 0 },
  Titane: { teinte: [0.66, 0.64, 0.63], rugueux: 0.24, repos: 0.09, vif: 0.7, pics: 130, lourd: -0.06, irise: 1 },
  Tungstène: { teinte: [0.5, 0.51, 0.54], rugueux: 0.1, repos: 0.02, vif: 0.3, pics: 150, lourd: 0, facettes: 1 },
  // pas un métal : une sphère parfaite, noire, qui ne tremble jamais
  Stockfish: { teinte: [0.16, 0.17, 0.2], rugueux: 0.05, repos: 0, vif: 0.35, pics: 120, lourd: 0, irise: 1 },
};
/** pics, fige, chute, coque : ce que l'humeur fait à la matière */
export const HUMEURS = { calme: [0, 0, 0, 0], reflechit: [0, 1, 0, 0], attaque: [1, 0, 0, 0], bourde: [0, 0, 1, 0], defend: [0, 0, 0, 1] };
export type Humeur = keyof typeof HUMEURS;

const FS = `#version 300 es
precision highp float;
uniform vec2 R; uniform float t; uniform vec4 H; uniform vec3 T; uniform float rug,repos,pics,lourd,gouttes,irise,facettes; out vec4 o;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bruit(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z)*2.-1.;}
// distance au plus proche des n points répartis régulièrement sur la sphère : là où poussent les pics
float pres(vec3 p,float n){float ph=min(atan(p.y,p.x),3.14159265),c=p.z,k=max(2.,floor(log(n*3.14159265*2.2360680*(1.-c*c))/log(2.618034)));float F=pow(1.618034,k)/2.2360680;vec2 fk=vec2(floor(F+.5),floor(F*1.618034+.5));
 #define G(a,b) (fract((a)*(b)))
 mat2 B=mat2(6.2831853*(G(fk.x+1.,.618034)-.618034),-2.*fk.x/n,6.2831853*(G(fk.y+1.,.618034)-.618034),-2.*fk.y/n);mat2 iB=inverse(B);vec2 cc=floor(iB*vec2(ph,c-(1.-1./n)));float d=8.;
 for(int s=0;s<4;s++){float ct=dot(vec2(B[0].y,B[1].y),vec2(s&1,s>>1)+cc)+(1.-1./n);ct=clamp(ct,-1.,1.)*2.-ct;float i=floor(n*.5-ct*n*.5),a=6.2831853*fract(i*.618034);ct=1.-(2.*i+1.)/n;float st=sqrt(max(0.,1.-ct*ct));vec3 q=vec3(cos(a)*st,sin(a)*st,ct);d=min(d,dot(q-p,q-p));}return sqrt(d);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float carte(vec3 p){
 float chute=H.z,coque=H.w;vec3 q=p;float bas=lourd+chute*.62;q.y+=bas*.42;q.y/=1.-bas*.62;q.xz/=1.+bas*.26;
 float l=length(q);vec3 n=q/max(l,1e-4);float a=repos*(1.-coque*.92)*(1.-H.y*.35)+chute*.07;
 float d=l-.92;if(d>.95)return d*.6;
 float b=bruit(n*1.35+vec3(0,-t*.32,t*.21))*.72+bruit(n*2.7-vec3(t*.24,0,t*.17))*.28;
 if(facettes>.01){vec3 u=normalize(n+.0001);float m=0.;for(int i=0;i<9;i++){float y=1.-(2.*float(i)+1.)/9.,r=sqrt(1.-y*y),w=2.39996*float(i)+.4;m=max(m,abs(dot(u,vec3(cos(w)*r,y,sin(w)*r))));}d+=(m-.9)*.62*(1.-coque*.6)*facettes;}
 d-=a*b*1.25;
 if(H.x>.002){vec3 v=normalize(vec3(.12,.22,1.));float face=smoothstep(-.75,.75,dot(n,v)+.25*b);float e=pres(n.xzy,pics)*sqrt(pics)*.5;float s=exp(-e*e*3.1)*.6+max(0.,1.-e*1.15)*.55;d-=H.x*face*s*(.16+.17/sqrt(pics/60.))*(.8+.35*sin(t*2.6+b*6.));}
 if(H.y>.002){float g=bruit(n*7.+3.);d-=H.y*.012*smoothstep(.0,.5,g);}
 if(coque>.002){float g=abs(fract((n.y*.5+.5)*4.5+.25)-.5);d+=coque*.028*(1.-smoothstep(.0,.05,g));}
 if(chute>.01){float y=p.y+.7+.1*(1.-chute);d=smin(d,length(vec3(p.x*.8,y*5.,p.z*.8))*.4-.44*chute,.55*chute);}
 if(gouttes>.01){for(int i=0;i<4;i++){float k=float(i)*1.7+t*.55;vec3 c=vec3(cos(k)*1.12,sin(k*1.3+float(i))*.55-chute*.9,sin(k)*.9)*(1.-coque*.55)*(.45+.55*gouttes);d=smin(d,length(p-c)-(.11+.035*float(i&1))*gouttes,.34);}}
 return d*.55;}
vec3 norm(vec3 p){vec2 e=vec2(.0016,-.0016);return normalize(e.xyy*carte(p+e.xyy)+e.yyx*carte(p+e.yyx)+e.yxy*carte(p+e.yxy)+e.xxx*carte(p+e.xxx));}
float bande(float x,float c,float l,float f){return smoothstep(l+f,l,abs(x-c));}
// la même, sur un angle : elle fait le tour sans couture
float tour(float x,float c,float l,float f){return smoothstep(l+f,l,abs(mod(x-c+3.14159265,6.2831853)-3.14159265));}
// le studio : du noir, et quelques panneaux de lumière
vec3 studio(vec3 d,float r){float f=.03+r*.75;float a=atan(d.x,d.z);float y=d.y;float L=0.;L+=1.6*bande(y,.84,.07,f)*bande(d.x,-.1,.45,f);L+=1.25*tour(a,-1.45,.12,f)*bande(y,.12,.5,f);L+=.8*tour(a,1.62,.06,f)*bande(y,.05,.7,f);L+=.12*tour(a,-.55,.05,f+.1)*bande(y,.1,.3,f+.1);L+=.35*tour(a,2.6,.35,f)*bande(y,.2,.4,f);L+=.2*bande(y,-.55,.06,f+.08);L+=.012+.035*smoothstep(-.2,.9,y);L*=1.-.35*r;return vec3(L)*mix(vec3(.93,.97,1.04),vec3(1.03,1.,.96),smoothstep(-1.,1.,d.x));}
float ombre(vec3 p,vec3 n){float s=0.,k=1.;for(int i=1;i<5;i++){float h=.07*float(i);s+=(h-carte(p+n*h)/.55)*k;k*=.6;}return clamp(1.-1.5*s,0.,1.);}
vec3 image(vec2 px){vec2 u=(px*2.-R)/min(R.x,R.y);vec3 ro=vec3(0,.12,4.6),rd=normalize(vec3(u*.36,-1.));rd.y-=.026;rd=normalize(rd);float z=2.6;bool ok=false;vec3 p;
 for(int i=0;i<110;i++){p=ro+rd*z;float d=carte(p);if(d<.0012){ok=true;break;}z+=d;if(z>6.6)break;}
 if(!ok)return vec3(-1);
 vec3 n=norm(p);vec3 r=reflect(rd,n);float fr=pow(1.-max(0.,dot(n,-rd)),5.);float ao=ombre(p,n);
 vec3 e=studio(r,rug);vec3 c=T;if(irise>.01)c=mix(c,c*(.75+.6*cos(6.2831*(vec3(.02,.33,.6)+dot(n,-rd)*.85+.1*n.y))),.26*irise);
 vec3 k=e*mix(c,vec3(1),fr*.8);k+=c*.012*(n.y*.5+.5);return k*(.25+.75*ao);}
void main(){vec3 s=vec3(0);float a=0.;for(int j=0;j<AA;j++)for(int i=0;i<AA;i++){vec3 c=image(gl_FragCoord.xy+(vec2(i,j)+.5)/float(AA)-.5);if(c.x>=0.){s+=c;a+=1.;}}if(a>0.){s/=a;s=s*1.35;s=(s*(2.51*s+.03))/(s*(2.43*s+.59)+.14);s=pow(clamp(s,0.,1.),vec3(1./2.2));}float al=a/float(AA*AA);o=vec4(s*al,al);}`;


const NOMBRES = ['rugueux', 'repos', 'vif', 'pics', 'lourd', 'gouttes', 'irise', 'facettes'] as const;
const plat = (m: Metal) => [...m.teinte, ...NOMBRES.map((k) => m[k] ?? 0)];
const VS = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}';

/** Le métal à l'écran. Il n'y en a jamais qu'un : sa toile passe d'un écran à l'autre, et le calcul n'est préparé qu'une fois. */
class Coulee {
  private u: Record<string, WebGLUniformLocation | null> = {};
  private t = 7;
  private h = [0, 0, 0, 0];
  private but = [0, 0, 0, 0];
  private m = plat(Object.values(METAUX)[0]);
  private vers = this.m;
  private constructor(readonly toile: HTMLCanvasElement, private g: WebGL2RenderingContext, p: WebGLProgram) {
    g.useProgram(p);
    for (const n of ['R', 't', 'H', 'T', 'rug', 'repos', 'pics', 'lourd', 'gouttes', 'irise', 'facettes']) this.u[n] = g.getUniformLocation(p, n);
  }
  /** Prépare le calcul sans bloquer la fenêtre. */
  static async creer(): Promise<Coulee> {
    const toile = document.createElement('canvas');
    const g = toile.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!g) throw new Error('pas de WebGL 2');
    const suite = g.getExtension('KHR_parallel_shader_compile');
    const p = g.createProgram()!;
    for (const [t, c] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS.replaceAll('AA', '2')]] as const) {
      const x = g.createShader(t)!;
      g.shaderSource(x, c);
      g.compileShader(x);
      g.attachShader(p, x);
    }
    g.linkProgram(p);
    while (suite && !g.isContextLost() && !g.getProgramParameter(p, suite.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 30));
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? '');
    return new Coulee(toile, g, p);
  }
  /** Change de métal : la matière coule de l'un à l'autre, ou change d'un coup. */
  metal(nom: string, net = false) {
    this.vers = plat(METAUX[nom]);
    if (net) this.m = this.vers;
  }
  humeur(nom: Humeur, net = false) {
    this.but = HUMEURS[nom];
    if (net) this.h = [...this.but];
  }
  /** avance de dt secondes et dessine */
  image(dt: number) {
    const { g, u } = this;
    this.m = this.m.map((x, i) => x + (this.vers[i] - x) * (1 - Math.exp(-dt * 5)));
    const [r, v, b, rug, repos, vif, pics, lourd, gouttes, irise, facettes] = this.m;
    // la matière part vite et revient lentement
    this.h = this.h.map((x, i) => x + (this.but[i] - x) * (1 - Math.exp(-dt * (this.but[i] > x ? 5.5 : 2.6))));
    this.t += dt * vif * (1 - 0.97 * this.h[1]) * (1 + this.h[0] * 0.6);
    g.viewport(0, 0, this.toile.width, this.toile.height);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.uniform2f(u.R, this.toile.width, this.toile.height);
    g.uniform1f(u.t, this.t);
    g.uniform4fv(u.H, this.h);
    g.uniform3f(u.T, r, v, b);
    for (const [k, x] of Object.entries({ rug, repos, pics, lourd, gouttes, irise, facettes })) g.uniform1f(u[k], x);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
}

let vivant: Promise<Coulee> | undefined;
const portraits: Record<string, string> = {};
const coulee = () =>
  (vivant ??= Coulee.creer().then((x) => {
    // au passage, une petite image fixe de chaque métal
    x.toile.width = x.toile.height = 132;
    for (const n in METAUX) (x.metal(n, true), x.image(0), (portraits[n] = x.toile.toDataURL('image/webp', 0.92)));
    // une carte graphique qui redémarre efface tout : la prochaine fois, on recommence
    x.toile.addEventListener('webglcontextlost', () => (vivant = undefined), { once: true });
    return x;
  }));
/** L'image de chaque métal ; vide si la machine ne sait pas les dessiner : les noms suffisent. */
export const portraitsDe = () => coulee().then(() => portraits, () => ({}) as Record<string, string>);

/** Pose le métal dans une boîte et le fait vivre. Si la machine peine, l'image devient moins fine plutôt que saccadée. */
export function couler(boite: HTMLElement, nom: string, humeur: Humeur) {
  const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x: Coulee | undefined, raf = 0, avant = 0, finesse = 1, lent = 0, n = 0, sale = true, taille = '', mort = false;
  const tour = (t: number) => {
    raf = requestAnimationFrame(tour);
    const dt = Math.min(0.05, (t - avant) / 1000);
    if (avant && n++ > 20) {
      lent += (t - avant - lent) * 0.08;
      if (lent > 26 && finesse > 0.4) (finesse *= 0.75), (lent = 0), (n = 0);
    }
    avant = t;
    const d = Math.min(1.5, devicePixelRatio || 1) * finesse, w = Math.round(boite.clientWidth * d), h = Math.round(boite.clientHeight * d);
    if (!w || !h) return;
    if (taille !== w + 'x' + h) (taille = w + 'x' + h), (x!.toile.width = w), (x!.toile.height = h), (sale = true);
    if (fixe && !sale) return;
    sale = false;
    x!.image(dt);
  };
  coulee().then((c) => {
    if (mort) return;
    x = c;
    x.metal(nom, true);
    x.humeur(humeur, true);
    boite.append(x.toile);
    raf = requestAnimationFrame(tour);
  }, () => {});
  return {
    metal: (m: string) => (x?.metal(m, fixe), (nom = m), (sale = true)),
    humeur: (q: Humeur) => (x?.humeur(q, fixe), (humeur = q), (sale = true)),
    fin: () => ((mort = true), cancelAnimationFrame(raf), x?.toile.parentElement === boite && x.toile.remove()),
  };
}
