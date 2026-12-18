// The test range: airfield, hills, sea, trees, sky. Height comes from one formula kept identical in JS and GLSL,
// so what you see is what the wheels touch.
import * as THREE from 'three';
import { V, M, Loft, ball, bar, box, merge, range, revolve, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import { DECK, SKY2, SKYFRAG, Sky, lamps, light, type Light, type When } from './weather';
import type { Ground } from './sim';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const FIELD = 12, /** how far up the map the middle of the runway sits: well back, so there is room to climb and turn before anything happens */ RUN = -4000;
/** River valleys to hide in: one runs up the east side and one crosses it behind the targets. */
export const river = (z: number) => 2350 + 560 * Math.sin(z * 0.00092 + 0.6) + 190 * Math.sin(z * 0.0029), crossing = (x: number) => 9200 + 620 * Math.sin(x * 0.00081 + 1) + 170 * Math.sin(x * 0.0026);
/** Metres to the middle of the nearest valley. */
export const valley = (x: number, z: number) => Math.min(Math.abs(x - river(z)) / Math.hypot(1, 0.515 * Math.cos(z * 0.00092 + 0.6) + 0.551 * Math.cos(z * 0.0029)), Math.abs(z - crossing(x)) / Math.hypot(1, 0.502 * Math.cos(x * 0.00081 + 1) + 0.442 * Math.cos(x * 0.0026)));
export function height(x: number, z: number) {
  const s = Math.sin, u = x + 260 * s(z * 0.0011 + 1.3) + 90 * s(z * 0.0037 + x * 0.0013), v = z + 260 * s(x * 0.0009 + 0.7) + 90 * s(x * 0.0031 - z * 0.0017);
  let h = 45 + 110 * s(u * 0.00052 + 0.4) * s(v * 0.00047 + 1.9) + 66 * s(u * 0.0012 + v * 0.0009) + 34 * s(u * 0.0023 - v * 0.0029 + 1) + 15 * s(u * 0.0061 + v * 0.0047) * s(v * 0.0053) + 5 * s(u * 0.013) * s(v * 0.011);
  h += ss(2400, 9000, x) * 420 * (0.5 + 0.5 * s(u * 0.0009 + v * 0.0007));
  const d = valley(x, z), k = 1 - ss(95, 430, d), rim = ss(170, 520, d) * (1 - ss(720, 1500, d)); const near = 1 - ss(600, 1100, d); h = (h + (Math.max(h, 16) - h) * near + 190 * rim) * (1 - k) + (d < 26 ? -3 : -3 + 12 * ss(26, 60, d)) * k;
  const sea = ss(2500, 3700, -x + 420 * s(z * 0.0009)); h = h * (1 - sea) - 40 * sea;
  const flat = (1 - ss(420, 1300, Math.abs(x))) * (1 - ss(6300, 7600, z)) * (1 - ss(10300, 11600, -z));
  return h * (1 - flat) + FIELD * flat;
}
const V_GLSL = /* glsl */ `
 #define RUNZ float(${RUN})
 float VD(vec2 p){ float x=p.x,z=p.y; return min(abs(x-(2350.+560.*sin(z*.00092+.6)+190.*sin(z*.0029)))/length(vec2(1.,.515*cos(z*.00092+.6)+.551*cos(z*.0029))), abs(z-(9200.+620.*sin(x*.00081+1.)+170.*sin(x*.0026)))/length(vec2(1.,.502*cos(x*.00081+1.)+.442*cos(x*.0026)))); }`;
const H_GLSL = V_GLSL + /* glsl */ `
 float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
 float H(vec2 p){ float x=p.x,z=p.y; float u=x+260.*sin(z*.0011+1.3)+90.*sin(z*.0037+x*.0013), v=z+260.*sin(x*.0009+.7)+90.*sin(x*.0031-z*.0017);
  float h=45.+110.*sin(u*.00052+.4)*sin(v*.00047+1.9)+66.*sin(u*.0012+v*.0009)+34.*sin(u*.0023-v*.0029+1.)+15.*sin(u*.0061+v*.0047)*sin(v*.0053)+5.*sin(u*.013)*sin(v*.011);
  h+=ss(2400.,9000.,x)*420.*(.5+.5*sin(u*.0009+v*.0007)); float d=VD(p);
  float k=1.-ss(95.,430.,d), rim=ss(170.,520.,d)*(1.-ss(720.,1500.,d)); h=(mix(h,max(h,16.),1.-ss(600.,1100.,d))+190.*rim)*(1.-k)+(d<26.?-3.:-3.+12.*ss(26.,60.,d))*k;
  float sea=ss(2500.,3700.,-x+420.*sin(z*.0009)); h=h*(1.-sea)-40.*sea;
  float fl=(1.-ss(420.,1300.,abs(x)))*(1.-ss(6300.,7600.,z))*(1.-ss(10300.,11600.,-z)); return h*(1.-fl)+12.*fl; }`;

/** The carrier: anchored west of the field, bow to +z. Deck outline is half-width to port and starboard at a few stations. */
/** The strip by the river is a copy of the forward base this far away, there only once engineers have built it. */ const TWO = { x: -530, z: 4330 }; let built = false;
export const SHIP = { x: -7200, z: 0, y: 19.5, strip: 7, cat: -11, catZ: 46, wires: [-108, -96, -84, -72] };
export const PAD = { x: -84, z: RUN - 300 };
/** Places to take off along +z: middle line, ends, half the width. The road runs on past its marked strip in both directions. */
export const STRIPS = { field: { x: 0, z0: RUN - 900, z1: RUN + 900, w: 22.5 }, road: { x: -340, z0: -2000, z1: -800, w: 8.5 }, dirt: { x: 330, z0: 1150, z1: 1950, w: 13 }, river: { x: 330 + TWO.x, z0: 1150 + TWO.z, z1: 1950 + TWO.z, w: 13 } };
/** The metal mat at the forward base, beside the dirt strip. */
export const FARP = { x: 284, z: 1330, r: 13 }, FARP2 = { x: FARP.x + TWO.x, z: FARP.z + TWO.z, r: 13 };
const dirt = (x: number, z: number): boolean => (built && x < 0 && dirt(x - TWO.x, z - TWO.z)) || (Math.abs(x - STRIPS.dirt.x) < STRIPS.dirt.w && z > STRIPS.dirt.z0 - 6 && z < STRIPS.dirt.z1 + 6) || (x > FARP.x - 40 && x < STRIPS.dirt.x && z > FARP.z - 34 && z < FARP.z + 60);
const EDGE: [z: number, port: number, starboard: number][] = [[146, 15, 15], [118, 19, 24], [62, 30, 33], [-40, 34, 33], [-146, 30, 25]];
const edge = (z: number) => { for (let i = 1; i < EDGE.length; i++) if (z >= EDGE[i][0]) { const a = EDGE[i], b = EDGE[i - 1], t = (z - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; } return [0, 0]; };
/** Height of the ship under this point, or 0 when it isn't there. */
export function shipAt(x: number, z: number) { const lx = x - SHIP.x, lz = z - SHIP.z; if (lz > 146 || lz < -146 || Math.abs(lx) > 35) return 0; const [p, s] = edge(lz); if (lx > p || lx < -s) return 0; return lx < -21 && lz > 14 && lz < 62 ? SHIP.y + 20 : SHIP.y; }
export const wire = (x: number, z: number) => { const lz = z - SHIP.z; if (!shipAt(x, z)) return 0; if (lz > SHIP.wires[3] + 8) return -1; if (Math.abs(x - SHIP.x - SHIP.strip) > 20) return 0; const i = SHIP.wires.findIndex((w) => lz >= w && lz < w + 5); return i + 1; };
const apron = (x: number, z: number) => (Math.abs(x) < 24 && Math.abs(z) < 905) || (x > 24 && x < 96 && (Math.abs(Math.abs(z) - 780) < 13 || Math.abs(z) < 13)) || (x > 70 && x < 96 && Math.abs(z) < 793) || (x > 90 && x < 260 && z > -190 && z < 150);
export const onPaved = (x: number, z: number) => apron(x, z - RUN) || (Math.abs(x - STRIPS.road.x) < (z > STRIPS.road.z0 && z < STRIPS.road.z1 ? STRIPS.road.w : 4.6)) || (Math.abs(x - FARP.x) < FARP.r && Math.abs(z - FARP.z) < FARP.r) || (built && Math.abs(x - FARP2.x) < FARP2.r && Math.abs(z - FARP2.z) < FARP2.r) || (Math.hypot(x - PAD.x, z - PAD.z) < 19);
export const ground: Ground = (x, z) => { const d = shipAt(x, z); if (d) return { y: d, kind: 'deck' }; const h = height(x, z); return { y: Math.max(h, 0), kind: h < 0 ? 'water' : onPaved(x, z) ? 'runway' : dirt(x, z) ? 'dirt' : 'grass' }; };

const NOISE = SKY2;
function noiseMap() {
  const N = 512, P = 32, g = new Float32Array(P * 8 * P * 8), px = new Uint8Array(N * N * 4), cell = (x: number, y: number, n: number) => g[((y % n) + n) % n * 256 + (((x % n) + n) % n)]; let s = 7; for (let i = 0; i < g.length; i++) { s = (s * 48271) % 2147483647; g[i] = s / 2147483647; }
  const val = (x: number, y: number, n: number) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = cell(i, j, n), b = cell(i + 1, j, n), c = cell(i, j + 1, n), d = cell(i + 1, j + 1, n); return a + (b - a) * f + (c - a) * h + (a - b - c + d) * f * h; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * P, v = (y / N) * P, a = val(u, v, P), f = a * 0.5 + val(u * 2, v * 2, 64) * 0.27 + val(u * 4, v * 4, 128) * 0.14 + val(u * 8, v * 8, 256) * 0.09, k = (y * N + x) * 4; px[k] = f * 255; px[k + 1] = a * 255; px[k + 3] = 255; }
  const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const hash = (a: number, b: number) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class Land {
  group = new THREE.Group(); sunDir = V(0.42, 0.62, 0.66).normalize(); sky: THREE.Mesh;
  private u: Record<string, THREE.IUniform>; private ter: THREE.Mesh; private trees: THREE.InstancedMesh; private tc = V(1e9, 0, 1e9); private clouds: THREE.Sprite[] = []; private papi: { m: THREE.MeshBasicMaterial; dir: number; a: number; z: number; y: number; x: number }[] = []; private sock: THREE.Object3D;
  constructor(kit: Kit, mobile: boolean, /** the strip by the river is there */ river2 = false) {
    built = river2;
    const uN = { value: noiseMap() }; this.u = { uN, uO: { value: new THREE.Vector2() }, uSun: { value: this.sunDir }, uHz: { value: V() }, uZn: { value: V() }, uSc: { value: V() }, uAmb: { value: V() }, uRay: { value: V() }, uLum: { value: 1 }, uVis: { value: 11500 }, uStar: { value: 0 }, uOver: { value: 0 }, uT: { value: 0 }, uB2: { value: river2 ? 1 : 0 }, uPl: { value: new THREE.Vector4(0, 0, 0, 1e4) }, uPs: { value: new THREE.Vector2(10, 10) } };
    // ---- ground: one grid, fine underneath and coarse far away
    const n = mobile ? 66 : 90, line: number[] = []; for (let i = -n; i <= n; i++) line.push(Math.sign(i) * 24 * Math.abs(i) * (1 + Math.pow(Math.abs(i) / (n * 0.42), 2.2)));
    const W = line.length, pos = new Float32Array(W * W * 3), idx: number[] = [];
    for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) { pos[(i * W + j) * 3] = line[j]; pos[(i * W + j) * 3 + 2] = line[i]; if (i < W - 1 && j < W - 1) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.ter = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `uniform vec2 uO; varying vec3 vW; varying vec3 vN; varying float vH; ${H_GLSL}
        void main(){ vec2 p=position.xz+uO; float h=H(p); float e=10.+length(position.xz)*.03; vN=normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),2.*e,H(p-vec2(0.,e))-H(p+vec2(0.,e)))); vH=h; vec3 w=vec3(p.x,max(h,0.),p.y); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: NOISE + V_GLSL + /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying float vH; uniform float uT,uB2,uLum,uVis,uOver; uniform vec3 uAmb,uRay; uniform vec4 uPl; uniform vec2 uPs;
        float bx(vec2 p,vec2 c,vec2 h){ vec2 d=abs(p-c)-h; float w=max(fwidth(p.x)+fwidth(p.y),.02); return 1.-smoothstep(-w,w,max(d.x,d.y)); }
        float pw2(vec2 p){ return max(fwidth(p.x)+fwidth(p.y),.05); }
        void main(){ vec2 p=vW.xz; vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec3 n=normalize(vN); vec3 c; float spec=0.;
         vec2 m=p;
         float rd=VD(p)+(n2(p*.02)-.5)*9.; bool wet=vH<.0||(rd<38.&&vH<40.); if(wet){ float dp=max(clamp(-vH/34.,0.,1.),smoothstep(38.,8.,rd)*.3); vec2 w=m*.03; float a=n2(w*1.7+uT*.35)-n2(w*1.7+3.-uT*.3), b=n2(w.yx*1.9-uT*.33)-n2(w.yx*1.9+5.+uT*.28); float nr=smoothstep(260.,20.,D); a+=nr*.3*(n2(w*9.+uT*.9)-n2(w*9.+7.-uT*.8)); b+=nr*.3*(n2(w.yx*10.-uT*.85)-n2(w.yx*10.+3.+uT*.8)); float fl=1./(1.+D*.0012); n=normalize(vec3(a*.28*fl,1.,b*.28*fl));
           c=mix(vec3(.10,.36,.36),vec3(.018,.10,.16),dp)*uLum; float fr=pow(1.-max(dot(-V,n),0.),4.); vec3 r=reflect(V,n); r.y=abs(r.y); c=mix(c,sky(r),.08+.6*fr); spec=pow(max(dot(r,uSun),0.),240.)*.9; c=mix(vec3(.72,.74,.70)*uLum,c,smoothstep(.0,.06,dp+ (n2(m*.06+uT*.12)-.5)*.05)); 
         } else {
           float a=f2(m*.0042), b=f2(m*.021+9.), d=n2(m*.31); c=mix(vec3(.115,.135,.050),vec3(.235,.205,.095),smoothstep(.34,.66,a)); c*=.78+.44*b; c*=.9+.2*d*smoothstep(900.,60.,D); float gr=D<220.?(n2(m*2.3)-.5)*smoothstep(220.,15.,D):0.; c*=1.+gr*.5;
           vec2 fc=floor((p+vec2(60.*sin(p.y*.002),0.))/vec2(330.,250.)); float fh=h2(fc+3.); vec2 fe=abs(fract((p+vec2(60.*sin(p.y*.002),0.))/vec2(330.,250.))-.5); float farm=smoothstep(.52,.60,f2(m*.0011+20.))*smoothstep(.80,.93,n.y)*step(120.,abs(p.x)); // paddocks
           vec3 fld=mix(vec3(.26,.22,.085),vec3(.10,.16,.045),fh); fld=mix(fld,vec3(.20,.115,.06),step(.8,fh)); fld*=.9+.2*step(.5,fract((fh>.5?p.x:p.y)*.06)); c=mix(c,fld,farm); c=mix(c,vec3(.065,.085,.04),farm*step(.485,max(fe.x,fe.y))*smoothstep(5000.,1500.,D));
           float wood=smoothstep(.55,.63,f2(m*.0026+40.))*(1.-farm); c=mix(c,vec3(.050,.080,.034)*(.7+.6*n2(m*.12)),wood*.85);
           c=mix(c,vec3(.17,.145,.12)*(.75+.5*b),smoothstep(.87,.74,n.y)); c=mix(c,vec3(.52,.46,.32),smoothstep(9.,2.5,vH+b*4.));
           // airfield paint
           vec2 rp=p; p.y-=RUNZ; float ax=abs(p.x), az=abs(p.y); float tar=bx(p,vec2(0.),vec2(22.5,900.)); float tw=max(max(bx(p,vec2(83.,0.),vec2(10.,790.)),bx(vec2(p.x,az),vec2(52.,780.),vec2(32.,10.))),bx(p,vec2(52.,0.),vec2(32.,10.)));
           float ap=bx(p,vec2(176.,-20.),vec2(84.,168.)); c=mix(c,vec3(.085,.088,.092)*(.86+.28*f2(m*.09)+gr*.16),max(tar,tw)); c*=1.-.28*tar*smoothstep(.12,.02,abs(fract(p.x/7.5+.5)-.5)*7.5)*smoothstep(160.,20.,D); c=mix(c,vec3(.30,.295,.275)*(.9+.2*f2(m*.05)),ap*(1.-tar)); c=mix(c,vec3(.2),ap*step(.97,max(fract(p.x/14.),fract(p.y/14.)))*.6*smoothstep(700.,100.,D));
           float pr=length(p-vec2(-84.,-300.)), pw=max(fwidth(pr),.05); c=mix(c,vec3(.25,.25,.24)*(.9+.2*f2(m*.2)),1.-smoothstep(19.-pw,19.+pw,pr)); c=mix(c,vec3(.75,.74,.7),(1.-smoothstep(.4,.4+pw,abs(pr-15.)))+max(bx(p,vec2(-84.,-300.),vec2(.5,5.)),bx(p,vec2(-84.,-300.),vec2(5.,.5))));
           float tyre=tar*smoothstep(9.,0.,ax)*smoothstep(520.,700.,az)*smoothstep(880.,760.,az); c=mix(c,vec3(.03),tyre*.55);
           float dashy=fract(p.y/60.); vec2 fp=p; p=rp; // the road, its marked strip, and the forward base
           float rx=abs(p.x+340.), rz=abs(p.y+1400.), rin=step(rz,600.), hw=mix(4.6,8.5,rin), rw=max(fwidth(p.x),.03), road=1.-smoothstep(hw-rw,hw+rw,rx); c=mix(c,vec3(.24,.19,.125)*(.8+.4*f2(m*.2)),(1.-smoothstep(hw+.6,hw+3.2,rx+1.4*n2(m*.35)))*.85); c=mix(c,vec3(.098,.1,.104)*(.84+.32*f2(m*.1)+gr*.14),road);
           float far=smoothstep(2600.,900.,D), rm=max((1.-smoothstep(.14,.14+rw,abs(rx-hw+.55)))*.85,(1.-smoothstep(.12,.12+rw,rx))*step(.6,fract(p.y/(rin>.5?24.:12.)))); rm=max(rm,rin*step(572.,rz)*step(rx,7.)*step(.5,fract(rx/2.4))); rm=max(rm,rin*(1.-smoothstep(0.,.3,abs(rz-430.)-9.))*step(1.6,rx)*step(rx,4.)); c=mix(c,vec3(.74,.73,.68),rm*road*far);
           if(uB2>.5&&p.x<60.&&p.y>4700.) p-=vec2(float(${TWO.x}),float(${TWO.z}));
           vec2 dq=abs(p-vec2(330.,1550.))-vec2(13.,405.); float dn=(f2(m*.11)-.5)*9.+(n2(m*.6)-.5)*2.5, dd=max(dq.x,dq.y)+dn; vec2 yq=abs(p-vec2(290.,1343.))-vec2(36.,44.); dd=min(dd,max(yq.x,yq.y)+dn*1.4); float ds=1.-smoothstep(-1.5,1.8,dd); vec3 dc=mix(vec3(.32,.205,.115),vec3(.42,.30,.185),f2(m*.06)); dc*=.86+.28*n2(m*.9)+gr*.3; float rut=smoothstep(1.1,.2,abs(abs(p.x-330.+1.2*sin(p.y*.012))-2.4))*smoothstep(0.,-30.,dq.y); dc*=.86; dc*=1.-.3*rut*(.6+.6*n2(m*.18)); c=mix(c,dc,ds);
           float mt=bx(p,vec2(284.,1330.),vec2(13.)); vec3 mc=vec3(.31,.31,.275)*(.85+.3*f2(m*.3)); mc*=1.-.35*step(.93,max(fract(p.x/1.5),fract(p.y/3.)))*smoothstep(260.,40.,D); c=mix(c,mc,mt); c=mix(c,vec3(.74,.73,.68),mt*(1.-smoothstep(.35,.35+pw2(p),abs(length(p-vec2(284.,1330.))-8.)))*.85);
           vec3 wh=vec3(.72,.72,.69); float mk=tar*max(max(bx(vec2(ax,az),vec2(0.,0.),vec2(.45,1e4))*step(.5,dashy)*step(az,740.), bx(vec2(ax,az),vec2(20.8,0.),vec2(.5,890.))), max(bx(vec2(ax,az),vec2(11.,868.),vec2(8.6,16.))*step(.45,fract(ax/3.6)), bx(vec2(ax,az),vec2(8.,600.),vec2(3.,26.))));
           c=mix(c,wh,mk); c=mix(c,vec3(.62,.44,.06),max(bx(fp,vec2(83.,0.),vec2(.25,788.)),bx(vec2(p.x,az),vec2(52.,780.),vec2(34.,.25)))*tw); p=rp;
         }
         // the plane's own shadow
         vec2 q=p-(uPl.xy+vec2(0.)-uSun.xz/uSun.y*uPl.w); float ch=cos(uPl.z),sh=sin(uPl.z); vec2 l=vec2(q.x*ch-q.y*sh,q.x*sh+q.y*ch); float so=1.+uPl.w*.02; float fz=max(1.-length(l/vec2(uPs.x*.07*so,uPs.x*.5*so)),1.-length(l/vec2(uPs.y*.5*so,uPs.x*.13*so))); float shd=smoothstep(0.,.35*so,fz)*.62/(1.+uPl.w*.012);
         float dl=max(dot(n,uSun),0.); shd*=1.-uOver; if(!wet) c*=uAmb+uRay*dl*(1.-shd); else c*=1.-shd*.5; c+=spec*uSc*(1.-uOver);
         float f=1.-exp(-pow(D/uVis,1.7)); vec3 hz=sky(normalize(vec3(V.x,.012,V.z))); c=mix(c,hz,f);
         gl_FragColor=vec4(c,1.);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
        }`,
    }));
    this.ter.frustumCulled = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKYFRAG }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.sky2 = new Sky(this.u, mobile); this.group.add(this.sky, this.ter, this.sky2.group);

    // ---- gum trees, scattered around the plane as it moves
    const tree = merge([solid(bar(V(0, -0.5, 0), V(0.3, 5, 0.1), 0.22, 5, 0.13), 'lgrey'), solid(ball(2.6, V(0.4, 6.6, 0), V(1, 0.72, 1), 7), 'gum'), solid(ball(1.9, V(-1.5, 5.2, 0.8), V(1, 0.7, 1), 6), 'gum2'), solid(ball(1.7, V(1.5, 5.4, -1.2), V(1, 0.7, 1), 6), 'gum')]);
    this.trees = new THREE.InstancedMesh(tree, kit.solidMat, mobile ? 420 : 900); this.trees.frustumCulled = false; this.group.add(this.trees);

    // ---- airfield
    const S: Geo[] = [], s = (k: PalKey, ...q: Geo[]) => q.forEach((x) => S.push(solid(x, k))), y = FIELD;
    const shed = (x: number, z: number, w: number, d: number, k: PalKey) => { s('lgrey', box(w, 6, d, V(x, y + 3, z))); s(k, revolve([[d / 2, 0], [d / 2, w / 2], [-d / 2, w / 2], [-d / 2, 0]], 20, 0, Math.PI).applyMatrix4(M(V(x, y + 6, z), [0, 0, 0], V(1, 0.42, 1)))); s('dark', box(0.3, 5.2, d * 0.7, V(x - w / 2 - 0.05, y + 2.6, z))); };
    for (const [z, k] of [[-130, 'olive'], [-70, 'sea'], [-10, 'olive']] as const) shed(236, z, 34, 42, k);
    s('lgrey', box(9, 16, 9, V(232, y + 8, 60)), box(18, 5, 14, V(232, y + 2.5, 74))); s('visor', box(11.5, 3.4, 11.5, V(232, y + 17.6, 60))); s('lgrey', box(12.5, 0.8, 12.5, V(232, y + 19.7, 60))); s('red', bar(V(232, y + 20, 60), V(232, y + 27, 60), 0.12, 5));
    for (const z of [105, 116, 127]) s('white', revolve([[4, 0], [4, 4.4], [-4, 4.4], [-4, 0]], 18).applyMatrix4(M(V(234, y + 4, z), [-Math.PI / 2, 0, 0])));
    for (let i = 0; i < 4; i++) { s('yellow', box(2, 1.7, 5, V(120 + i * 9, y + 1.3, 128))); s('tyre', box(2.2, 0.7, 4.2, V(120 + i * 9, y + 0.4, 128))); }
    for (let z = -900; z <= 900; z += 60) for (const x of [-23.6, 23.6]) s('lampW', box(0.3, 0.5, 0.3, V(x, y + 0.25, z)));
    for (let i = 1; i < 10; i++) for (const e of [1, -1]) for (const x of [-7, 0, 7]) s('lampW', box(0.5, 0.8, 0.5, V(x, y + 0.4, e * (900 + i * 30))));
    s('lgrey', bar(V(-60, y, -520), V(-60, y + 7, -520), 0.12, 6));
    const base = new THREE.Mesh(merge(S), kit.solidMat); base.position.z = RUN; this.group.add(base);
    this.sock = new THREE.Mesh(solid(revolve([[0, 0.7], [-5, 0.3]], 12), 'orange'), kit.solidMat); this.sock.position.set(-60, y + 7, RUN - 520); this.group.add(this.sock);
    for (const dir of [1, -1]) for (let i = 0; i < 4; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), b = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), m); b.position.set(dir * (36 + i * 7), y + 1.2, RUN - dir * 600); this.group.add(b); this.papi.push({ m, dir, a: [3.5, 3.17, 2.83, 2.5][i], z: RUN - dir * 600, y: FIELD + 1, x: 0 }); }
    this.forward(kit);
    this.ship(kit);

    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
    for (let i = 0; i < 26; i++) { const a = 64 + (hash(i, 1) - 0.5) * 66, b = 70 + (hash(i, 2) - 0.5) * 34, r = 14 + hash(i, 3) * 22, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < (mobile ? 16 : 30); i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.82, depthWrite: false, fog: false })); p.position.set((hash(i, 5) - 0.5) * 12000, 950 + hash(i, 6) * 900, (hash(i, 7) - 0.5) * 12000); p.scale.set(520 + hash(i, 8) * 700, 220 + hash(i, 9) * 220, 1); this.clouds.push(p); this.group.add(p); }
    this.night = lamps(this.bulbs(kit)); this.night.visible = false; this.group.add(this.night); this.weather({ hour: 'day', air: 'clear' });
  }
  /** what it's like outside */ when: When = { hour: 'day', air: 'clear' }; /** the light right now */ now!: Light; private sky2: Sky; private night: THREE.Points; private was = -1;
  weather(w: When) { this.when = { ...w }; this.was = -1; this.shade(0); }
  /** up: 0 under the cloud layer, 1 above it */
  private shade(up: number) {
    if (up === this.was) return; this.was = up; const l = (this.now = light(this.when, up)), u = this.u, set = (k: string, v: number[]) => (u[k].value as THREE.Vector3).set(v[0], v[1], v[2]); this.sunDir.copy(l.sun); set('uHz', l.hz); set('uZn', l.zn); set('uSc', l.disc); set('uAmb', l.amb); set('uRay', l.ray); u.uLum.value = l.lum; u.uVis.value = l.vis; u.uStar.value = l.stars; u.uOver.value = l.over;
    const dark = this.when.hour !== 'day' || this.when.air === 'rain', m = this.night.material as THREE.ShaderMaterial; this.night.visible = dark && !(this.when.air === 'rain' && up > 0.5); m.uniforms.uA.value = this.when.hour === 'night' ? 1 : 0.8; m.uniforms.uV.value = l.vis; const c = new THREE.Color().setScalar(0.94 * Math.max(0.07, l.lum)); if (this.when.hour === 'dusk') c.multiply(new THREE.Color(1.25, 0.92, 0.82)); for (const p of this.clouds) { p.visible = this.when.air !== 'rain'; p.material.color.copy(c); }
  }
  /** Where the lights go: runways, pads, the ship, and farmhouses here and there. */
  private bulbs(_: Kit) {
    const P: { p: THREE.Vector3; c: number; s?: number }[] = [], W = 0xfff0c8, G = 0x58ff86, R = 0xff3a1c, B = 0x5a8cff, add = (x: number, y: number, z: number, c = W, s = 1.5) => P.push({ p: V(x, y, z), c, s }), y = FIELD + 0.8;
    for (let z = -900; z <= 900; z += 60) for (const e of [1, -1]) { add(e * 23.6, y, RUN + z, Math.abs(z) > 899 ? (z * 1 > 0 ? R : G) : W); if (z > -800 && z < 800) add(83 + e * 10, y, RUN + z, B, 0.9); } for (let i = 1; i < 10; i++) for (const e of [1, -1]) for (const x of [-7, 0, 7]) add(x, y, RUN + e * (900 + i * 30), W, 2); for (let x = -18; x <= 18; x += 6) { add(x, y, RUN - 900, G); add(x, y, RUN + 900, G); } add(232, FIELD + 28, RUN + 60, R, 3); for (const z of [-130, -70, -10]) add(218, FIELD + 6, RUN + z, 0xffd08a, 3);
    for (const q of built ? [STRIPS.road, STRIPS.dirt, STRIPS.river] : [STRIPS.road, STRIPS.dirt]) for (let z = q.z0; z <= q.z1; z += 80) for (const e of [1, -1]) add(q.x + e * (q.w + 2), y, z, 0xffb45a, 1.1); for (const f of [PAD, FARP, ...(built ? [FARP2] : [])]) for (const a of [-1, 1]) for (const b of [-1, 1]) add(f.x + a * 12, y, f.z + b * 12, G, 1.1);
    const X = SHIP.x, Y = SHIP.y + 0.6, Z = SHIP.z, st = SHIP.strip; for (let z = -140; z <= 138; z += 20) { for (const e of [1, -1]) add(X + st + e * 13.6, Y, Z + z, W, 1); if (z <= 60) add(X + st, Y, Z + z, 0x9fd0ff, 1); } for (let i = 0; i < 6; i++) add(X + st, Y - 2.2 - i * 2.1, Z - 142, R, 1.4); add(X - 27, Y + 33, Z + 37, R, 3); for (const [a, b] of [[46, 12], [36, 12], [26, 8], [43, 17]]) add(X - 22, Y + b, Z + a, 0xffd08a, 2);
    for (let i = 0; i < 70; i++) { const x = (hash(i, 31) - 0.5) * 15000, z = -6500 + hash(i, 32) * 17000, h = height(x, z); if (h < 12 || h > 260 || (Math.abs(x) < 400 && z < 0)) continue; for (let k = 0; k < 1 + hash(i, 33) * 6; k++) { const a = x + (hash(i, k + 40) - 0.5) * 220, b = z + (hash(i, k + 50) - 0.5) * 220; add(a, Math.max(h, height(a, b)) + 4, b, k % 3 ? 0xffc072 : 0xffe9c4, 2.2); } } return P;
  }
  /** p: plane position, agl: height above ground. */
  update(p: THREE.Vector3, cam: THREE.Vector3, heading: number, agl: number, size: { len: number; span: number }, t: number, eye?: THREE.Camera, vel = V(), dt = 0) {
    this.u.uT.value = t; (this.u.uO.value as THREE.Vector2).set(Math.round(cam.x / 48) * 48, Math.round(cam.z / 48) * 48);
    (this.u.uPl.value as THREE.Vector4).set(p.x, p.z, heading, Math.max(0, agl)); (this.u.uPs.value as THREE.Vector2).set(size.len, size.span);
    this.sky.position.copy(cam); if (this.when.air !== 'clear') this.shade(Math.round(THREE.MathUtils.smoothstep(cam.y, DECK - 60, DECK + 60) * 24) / 24); if (eye) this.sky2.update(this.when, eye, vel, dt, this.now.lum);
    for (const c of this.clouds) { for (const k of ['x', 'z'] as const) { const d = c.position[k] - cam[k]; if (d > 6000) c.position[k] -= 12000; else if (d < -6000) c.position[k] += 12000; } }
    for (const q of this.papi) { const d = (q.z - p.z) * q.dir, a = (Math.atan2(p.y - q.y, Math.max(d, 1)) * 180) / Math.PI; q.m.color.set(d > 0 && a > q.a ? 0xffffff : 0xff2a14); }
    this.sock.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.15;
    const far = Math.hypot(p.x - this.tc.x, p.z - this.tc.z) > 900; this.tc.copy(p); if (far) for (let k = 0; k < 12; k++) this.plant(p.x, p.z); else this.plant(p.x, p.z);
  }
  private lens = new THREE.Group(); private meat!: THREE.Mesh; private wave: THREE.Mesh[] = []; private bats = new THREE.Group(); private arms: THREE.Group[] = [];
  /** Sets the lights beside the deck. up runs from -1, low, to 1, high; away is how far off the plane is, m. */
  guide(kind: 'ball' | 'paddles', up: number, side: number, wave: boolean, away: number, t: number) {
    const on = Math.sin(t * 14) > 0; this.lens.visible = kind === 'ball'; this.bats.visible = !this.lens.visible; this.lens.scale.setScalar(Math.min(3.2, Math.max(1, away / 320))); this.bats.scale.setScalar(Math.min(3, Math.max(1, away / 130)));
    this.meat.visible = !wave; this.meat.position.y = up * 2.2; (this.meat.material as THREE.MeshBasicMaterial).color.set(up < -0.8 ? 0xff3a1c : 0xffab2a); for (const m of this.wave) m.visible = wave && on;
    this.arms.forEach((a, i) => { const q = i ? -1 : 1; a.rotation.z = q * (wave ? 1.2 + Math.sin(t * 9) * 0.4 : up * 0.85) ; }); this.bats.rotation.z = wave ? 0 : -side * 0.25;
  }
  private cells = new Map<number, number>(); private who: Float64Array | null = null; private spare: number[] = []; private row = 0; private scan = 0;
  /** Trees come and go at the edge of sight, a few rows of the map each frame so there is never a hitch. */
  private plant(cx: number, cz: number) {
    const T = this.trees, C = 64, N = T.instanceMatrix.count, R = N > 500 ? 1500 : 1100, R2 = R * R, m = tm; let dirty = false;
    if (!this.who) { this.who = new Float64Array(N).fill(-1); for (let i = N; i--;) { this.spare.push(i); T.setMatrixAt(i, m.makeScale(0, 0, 0)); } T.count = N; dirty = true; }
    for (let k = 0; k < Math.ceil(N / 10); k++) { const at = (this.scan = (this.scan + 1) % N), key = this.who[at]; if (key < 0) continue; const i = Math.floor(key / 8192) - 4096, j = (key % 8192) - 4096, dx = i * C - cx, dz = j * C - cz; if (dx * dx + dz * dz > R2 * 1.1) { this.cells.delete(key); this.who[at] = -1; this.spare.push(at); T.setMatrixAt(at, m.makeScale(0, 0, 0)); dirty = true; } }
    if (this.cells.size > 5000) for (const [key, at] of this.cells) if (at < 0) this.cells.delete(key);
    const i0 = Math.floor((cx - R) / C), rows = Math.ceil((2 * R) / C) + 1;
    for (let k = 0; k < 4; k++) {
      const i = i0 + (this.row = (this.row + 1) % rows), dx = i * C - cx, half = Math.sqrt(Math.max(0, R2 - dx * dx));
      for (let j = Math.ceil((cz - half) / C); j <= (cz + half) / C; j++) {
        const key = (i + 4096) * 8192 + j + 4096; if (this.cells.has(key)) continue; let at = -1;
        if (hash(i, j) < 0.36 + 0.4 * Math.max(0, Math.sin(i * 0.21) * Math.sin(j * 0.17))) {
          const x = (i + hash(i + 7, j)) * C, z = (j + hash(i, j + 7)) * C, rz = z - RUN, clear = (Math.abs(x) < 70 && Math.abs(rz) < 2600) || (x > 20 && x < 290 && Math.abs(rz) < 860) || Math.hypot(x - PAD.x, z - PAD.z) < 90 || Math.hypot(x + 130, rz - 250) < 45 || Math.abs(x + 340) < (z > -2700 && z < -100 ? 46 : 16) || (x > 235 && x < 392 && z > 700 && z < 2500) || (built && x > 235 + TWO.x && x < 392 + TWO.x && z > 700 + TWO.z && z < 2500 + TWO.z), h = clear ? 0 : height(x, z);
          if (h >= 7) { if (!this.spare.length) continue; at = this.spare.pop()!; const f = 0.9 + hash(i + 3, j + 5) * 1.1; T.setMatrixAt(at, m.compose(tp.set(x, h, z), tq.setFromAxisAngle(UP, hash(i, j + 3) * 6.28), ts.set(f, f * (0.85 + hash(j, i) * 0.4), f))); this.who[at] = key; dirty = true; }
        }
        this.cells.set(key, at);
      }
    }
    if (dirty) T.instanceMatrix.needsUpdate = true;
  }
  /** Roadside and forward base: what makes a strip look like somebody works there. */
  private forward(kit: Kit) {
    const S: Geo[] = [], s = (k: PalKey, ...q: Geo[]) => q.forEach((x) => S.push(solid(x, k))), y = FIELD, post = (x: number, z: number, h: number, k: PalKey = 'white') => { s(k, box(0.16, h, 0.12, V(x, y + h / 2, z))); s('red', box(0.18, 0.14, 0.14, V(x, y + h * 0.82, z))); };
    const truck = (x: number, z: number, a: number, tank: boolean) => { const q: [PalKey, Geo][] = [['olive', box(2.3, 1.7, 1.8, V(0, 1.85, 3.2))], ['visor', box(2.1, 0.7, 0.08, V(0, 2.2, 4.12))], ['tyre', box(2.5, 0.9, 1, V(0, 0.45, 3.1))], ['tyre', box(2.5, 0.9, 2.2, V(0, 0.45, -1.8))], ['dark', box(2.1, 0.3, 8, V(0, 1, 0.2))], tank ? ['olive', revolve([[2, 0], [2, 1.05], [-3.4, 1.05], [-3.4, 0]], 18).translate(0, 2.1, -0.4)] : ['olive', box(2.4, 2, 5.2, V(0, 2.15, -0.9))]]; for (const [k, g] of q) s(k, g.applyMatrix4(M(V(x, y, z), [0, a, 0]))); };
    const tent = (x: number, z: number, w: number, d: number, a: number) => { s('olive', revolve([[d / 2, 0], [d / 2, w / 2], [-d / 2, w / 2], [-d / 2, 0]], 12, 0, Math.PI).applyMatrix4(M(V(x, y, z), [0, a, 0], V(1, 0.82, 1)))); s('dark', box(w * 0.32, w * 0.3, 0.1, V(0, w * 0.15, d / 2 + 0.03)).applyMatrix4(M(V(x, y, z), [0, a, 0]))); };
    const net = (x: number, z: number, w: number, d: number) => { const g = new THREE.PlaneGeometry(w, d, 8, 6).rotateX(-Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w, v = P.getZ(i) / d; P.setY(i, 3.9 - 2.5 * Math.max(Math.abs(u), Math.abs(v)) ** 2.4 * 1.9 + 0.45 * Math.sin(i * 2.3)); } g.computeVertexNormals(); s('olive', g.translate(x, y, z)); const b = g.clone(), I = b.index!.array as any; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } b.computeVertexNormals(); s('dark', b.translate(0, -0.04, 0)); for (const [i, j] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) s('lgrey', bar(V(x + i * w, y, z + j * d), V(x + i * w, y + 3.6, z + j * d), 0.06, 5)); };
    // road: reflector posts, cones at the ends, signs, a fuel truck and a ute in the lay-by
    const r = STRIPS.road; for (let z = r.z0 - 1500; z <= r.z1 + 1500; z += 75) { const on = z > r.z0 - 10 && z < r.z1 + 10; for (const e of [1, -1]) post(r.x + e * (on ? 12 : 7), z, 0.9); }
    for (const z of [r.z0, r.z1]) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s('orange', revolve([[0.75, 0.03], [0, 0.26]], 8).applyMatrix4(M(V(r.x + e * (9.4 + i * 1.5), y, z), [-Math.PI / 2, 0, 0])));
    for (const [z, e] of [[r.z0 - 260, 1], [r.z1 + 260, -1]] as const) { s('lgrey', bar(V(r.x - e * 9, y, z), V(r.x - e * 9, y + 3.4, z), 0.07, 6)); s('yellow', box(1.7, 1.7, 0.08, V(r.x - e * 9, y + 3.2, z), [0, 0, Math.PI / 4])); s('dark', box(0.9, 0.16, 0.1, V(r.x - e * 9, y + 3.2, z)), box(0.2, 0.9, 0.1, V(r.x - e * 9, y + 3.2, z))); }
    truck(r.x - 19, r.z0 + 70, 0.1, true); truck(r.x - 25, r.z0 + 92, 2.2, false); net(r.x - 36, r.z0 + 60, 17, 14); tent(r.x - 37, r.z0 + 84, 6, 9, 1.2);
    this.group.add(new THREE.Mesh(merge(S.splice(0)), kit.solidMat));
    // forward base: tents, nets, fuel bladders, drums, marker boards and a sock
    const d = STRIPS.dirt, f = FARP; for (let z = d.z0; z <= d.z1; z += 80) for (const e of [1, -1]) s(z === d.z0 || z === d.z1 ? 'orange' : 'white', box(1.1, 0.5, 0.1, V(d.x + e * 16.5, y + 0.35, z)));
    net(f.x - 32, f.z - 14, 18, 16); net(f.x - 32, f.z + 8, 18, 16); tent(f.x - 34, f.z + 30, 7, 11, 1.57); tent(f.x - 34, f.z + 42, 7, 11, 1.57); tent(f.x - 20, f.z + 52, 6, 8, 0.2); truck(f.x - 15, f.z + 27, -0.6, true); truck(f.x + 4, f.z + 40, 1.7, false); truck(f.x - 32, f.z - 14, 1.5, false);
    for (const [x, z] of [[-9, 46], [-1, 49]]) s('dark', ball(2.6, V(f.x + x - 4, y + 0.3, f.z + z + 12), V(1.3, 0.32, 1), 14)); for (let i = 0; i < 9; i++) s(i % 3 ? 'olive' : 'red', tube(0.3, 0.45, -0.45, 10).applyMatrix4(M(V(f.x + 10 + (i % 3) * 0.75, y + 0.45, f.z + 26 + Math.floor(i / 3) * 0.75), [Math.PI / 2, 0, 0])));
    for (let i = 0; i < 4; i++) s('crate', box(1.3, 0.8, 0.9, V(f.x - 20 + (i % 2) * 1.5, y + 0.4 + Math.floor(i / 2) * 0.8, f.z + 18 + i * 0.12))); for (let i = 0; i < 15; i++) s('tan', box(1.5, 1, 0.8, V(f.x - 17 - (i % 5) * 1.55 + (i > 9 ? 0.8 : 0), y + 0.5 + (i > 9 ? 1 : 0), f.z + (i > 4 && i < 10 ? -27 : -25.8)))); s('lgrey', bar(V(d.x + 24, y, d.z0 + 40), V(d.x + 24, y + 6, d.z0 + 40), 0.1, 6), bar(V(f.x - 24, y, f.z + 34), V(f.x - 24, y + 9, f.z + 34), 0.07, 5)); s('orange', revolve([[0, 0.6], [-4, 0.26]], 12).applyMatrix4(M(V(d.x + 24, y + 6, d.z0 + 40), [0, 0.6, 0])));
    for (const [x, z] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) s('lampW', ball(0.22, V(f.x + x, y + 0.2, f.z + z), V(1, 1, 1), 8));
    const fb = new THREE.Mesh(merge(S), kit.solidMat); this.group.add(fb); if (built) { const two = new THREE.Mesh(fb.geometry, kit.solidMat); two.position.set(TWO.x, 0, TWO.z); this.group.add(two); }
    for (const q of built ? [r, d, STRIPS.river] : [r, d]) for (const dir of [1, -1]) for (let i = 0; i < 4; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), m), z = dir > 0 ? q.z0 + 150 : q.z1 - 150; b.position.set(q.x + dir * (q.w + 8 + i * 3), y + 0.9, z); this.group.add(b); this.papi.push({ m, dir, a: [3.5, 3.17, 2.83, 2.5][i], z, y: y + 1, x: q.x }); }
  }
  private ship(kit: Kit) {
    const S: Geo[] = [], s = (k: PalKey, ...q: Geo[]) => q.forEach((g) => S.push(solid(g, k))), g = new THREE.Group(), Y = SHIP.y; g.position.set(SHIP.x, 0, SHIP.z);
    const hull = new Loft([{ z: 138, y: 8, w: 1.5, t: 9.5, b: 8, n: 2.4 }, { z: 112, y: 8, w: 11, t: 9.8, b: 11, n: 3 }, { z: 60, y: 8, w: 18, t: 10, b: 13, n: 4 }, { z: -110, y: 8, w: 19, t: 10, b: 13, n: 4 }, { z: -141, y: 8, w: 16, t: 10, b: 9, n: 4 }]);
    s('grey', ...hull.skin(range(138, -141, 22), { na: 28 })); s('grey', box(34, 16, 1, V(0, 10, -141)));
    const pts = [...EDGE.map(([z, p]) => [p, z]), ...EDGE.slice().reverse().map(([z, , q]) => [-q, z])], skirt = new THREE.BufferGeometry(), sp: number[] = [], sn: number[] = [], su: number[] = []; // deck edge
    pts.forEach(([x, z], i) => { const [x2, z2] = pts[(i + 1) % pts.length], l = Math.hypot(x2 - x, z2 - z), nx = -(z2 - z) / l, nz = (x2 - x) / l, sg = nx * x + nz * z > 0 ? 1 : -1, q = [[x, Y], [x2, Y], [x2 * 0.93, Y - 5], [x * 0.93, Y - 5]], zz = [z, z2, z2, z]; for (const k of sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { sp.push(q[k][0], q[k][1], zz[k]); sn.push(nx * sg, 0, nz * sg); su.push(0, 0); } });
    skirt.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); skirt.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); skirt.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); skirt.setIndex([...Array(sp.length / 3).keys()]); s('grey', skirt);
    // island, masts, dishes
    s('grey', box(9, 9, 40, V(-27, Y + 4.5, 38)), box(8, 5, 26, V(-27, Y + 11.5, 36)), box(7, 4, 13, V(-27, Y + 16, 42)), box(5, 8, 8, V(-27, Y + 17, 26))); s('visor', box(8.3, 1.5, 11, V(-26.7, Y + 12.2, 46)), box(7.3, 1.4, 10, V(-26.8, Y + 16.4, 43.6))); s('dark', bar(V(-27, Y + 18, 38), V(-27, Y + 33, 37), 0.5, 8), bar(V(-27, Y + 27, 34), V(-27, Y + 27, 42), 0.2, 6), box(3.6, 2.4, 0.6, V(-27, Y + 24, 40)), tube(1.7, 0.5, -0.5, 16).applyMatrix4(M(V(-27, Y + 21.5, 26), [Math.PI / 2, 0, 0])));
    for (const [x, z] of [[-24, 76], [-17, 78], [-25, 0], [-18, -4]]) s('yellow', box(2, 1.3, 3.6, V(x, Y + 0.9, z))); for (const z of SHIP.wires) s('dark', bar(V(SHIP.strip - 17, Y + 0.12, z), V(SHIP.strip + 17, Y + 0.12, z), 0.09, 5)); s('lgrey', box(5, 1.2, 2.4, V(36, Y - 0.6, -52)));
    g.add(new THREE.Mesh(merge(S), kit.solidMat));
    // painted deck: one picture, so the lines never flicker from far away
    const c = document.createElement('canvas'); c.width = 512; c.height = 2048; const x = c.getContext('2d')!, U = (v: number) => 256 - v * 6.8, W = (v: number) => 1024 - v * 6.8; x.fillStyle = '#4b4f50'; x.fillRect(0, 0, 512, 2048); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${i % 2 ? '20,22,24' : '120,122,120'},${0.03 + hash(i, 4) * 0.05})`; const r = 6 + hash(i, 5) * 40; x.fillRect(hash(i, 1) * 512, hash(i, 2) * 2048, r * 0.5, r * 2); }
    const line = (x0: number, z0: number, x1: number, z1: number, w: number, col: string, dash: number[] = []) => { x.strokeStyle = col; x.lineWidth = w * 6.8; x.setLineDash(dash.map((d) => d * 6.8)); x.beginPath(); x.moveTo(U(x0), W(z0)); x.lineTo(U(x1), W(z1)); x.stroke(); }, st = SHIP.strip;
    x.fillStyle = 'rgba(15,16,17,.4)'; x.fillRect(U(st + 5), W(-40), 68, 560); line(st - 13, -144, st - 13, 138, 0.8, '#e9e6da'); line(st + 13, -144, st + 13, 124, 0.8, '#e9e6da'); line(st, -144, st, 140, 0.7, '#e9e6da', [6, 4]); line(st - 13, -134, st + 13, -134, 1.1, '#e9e6da');
    for (const q of [SHIP.cat, SHIP.cat - 11]) { line(q, SHIP.catZ - 4, q, 143, 0.5, '#1c1e1f'); line(q - 2.4, SHIP.catZ - 4, q + 2.4, SHIP.catZ - 4, 0.7, '#d9a21b'); line(q, SHIP.catZ - 30, q, SHIP.catZ - 6, 0.35, '#d9a21b', [3, 2]); } line(SHIP.cat + 6, 20, SHIP.cat + 6, 140, 0.5, '#c23a22', [5, 3]);
    x.strokeStyle = '#e9e6da'; x.setLineDash([]); x.lineWidth = 5; x.beginPath(); x.arc(U(st), W(-18), 62, 0, 7); x.stroke(); x.fillStyle = '#e9e6da'; x.textAlign = 'center'; x.font = '110px "Saira Stencil One",Impact,sans-serif'; x.save(); x.translate(U(st), W(116)); x.fillText('07', 0, 0); x.restore();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const top = new THREE.BufferGeometry(), tp: number[] = [], tu: number[] = [], ti: number[] = []; EDGE.forEach(([z, p, q], i) => { tp.push(p, Y, z, -q, Y, z); for (const v of [p, -q]) tu.push(U(v) / 512, 1 - W(z) / 2048); if (i) { const k = i * 2; ti.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    top.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); top.setIndex(ti); top.computeVertexNormals(); const deck = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide })); deck.receiveShadow = true; g.add(deck); this.group.add(g);
    // the landing lens on its sponson: green bars, a ball that moves, and red lights that flash to send you round
    const lamp = (col: number) => { const m = new THREE.MeshBasicMaterial({ color: col, fog: false, toneMapped: false }); return m; }, bulb = new THREE.SphereGeometry(0.42, 8, 6), put = (m: THREE.Material, x: number, y: number) => { const b = new THREE.Mesh(bulb, m); b.position.set(x, y, -0.5); this.lens.add(b); return b; };
    this.lens.position.set(SHIP.x + 37.5, Y + 2.6, SHIP.z - 52); this.lens.add(new THREE.Mesh(merge([solid(box(1.6, 5, 0.6, V(0, 0, 0)), 'dark'), solid(box(9.6, 0.7, 0.5, V(0, 0, 0.05)), 'dark')]), kit.solidMat)); const green = lamp(0x58ff86); for (const x of [1.6, 2.6, 3.6, 4.5]) for (const q of [1, -1]) put(green, x * q, 0); this.meat = put(lamp(0xffab2a), 0, 0); this.meat.scale.setScalar(1.5); for (const y of [1.3, 2.2, -1.3, -2.2]) for (const q of [1, -1]) this.wave.push(put(lamp(0xff2a14), q * 1.5, y)); this.group.add(this.lens);
    // a man with paddles, for planes from before there was a lens
    const man: Geo[] = [solid(box(0.5, 0.75, 0.3, V(0, 1.15, 0)), 'yellow'), solid(ball(0.17, V(0, 1.72, 0), V(1, 1.1, 1), 10), 'tan'), solid(box(0.2, 0.8, 0.24, V(0.14, 0.4, 0)), 'olive'), solid(box(0.2, 0.8, 0.24, V(-0.14, 0.4, 0)), 'olive'), solid(box(2.6, 0.12, 2, V(0, -0.06, 0)), 'lgrey')]; this.bats.add(new THREE.Mesh(merge(man), kit.solidMat)); for (const q of [1, -1]) { const a = new THREE.Group(); a.position.set(q * 0.27, 1.45, 0); a.add(new THREE.Mesh(merge([solid(box(0.62, 0.11, 0.11, V(q * 0.31, 0, 0)), 'yellow'), solid(tube(0.3, 0.03, -0.03, 14).translate(q * 0.9, 0, 0), 'orange')]), kit.solidMat)); this.bats.add(a); this.arms.push(a); } this.bats.position.set(SHIP.x + 31.5, Y, SHIP.z - 112); this.group.add(this.bats);
    // centreline lights down the deck, and a string of red ones hanging off the stern in line with them
    const dl: Geo[] = []; for (let z = -140; z <= 60; z += 12) dl.push(solid(box(0.35, 0.14, 0.35, V(st, Y + 0.08, z)), 'lampW')); for (let z = -140; z <= 110; z += 24) for (const q of [1, -1]) dl.push(solid(box(0.3, 0.2, 0.3, V(st + q * 13.6, Y + 0.1, z)), 'lampW')); for (let i = 0; i < 6; i++) dl.push(solid(box(0.7, 0.7, 0.4, V(st, Y - 1.6 - i * 2.1, -141.8)), 'lampR')); g.add(new THREE.Mesh(merge(dl), kit.solidMat));
  }
  dispose() { this.group.traverse((m: any) => { m.geometry?.dispose(); if (m.material && m.material !== (this.trees.material as any)) { m.material.map?.dispose(); m.material.dispose(); } }); this.trees.dispose(); (this.u.uN.value as THREE.Texture).dispose(); }
}
void tube;
