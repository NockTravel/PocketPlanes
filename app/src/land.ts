// The test range: airfield, hills, sea, trees, sky. Height comes from one formula kept identical in JS and GLSL,
// so what you see is what the wheels touch.
import * as THREE from 'three';
import { V, M, ball, bar, box, merge, revolve, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import { SKY } from './scene';
import type { Ground } from './sim';

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const FIELD = 12;
export function height(x: number, z: number) {
  const s = Math.sin, u = x + 260 * s(z * 0.0011 + 1.3) + 90 * s(z * 0.0037 + x * 0.0013), v = z + 260 * s(x * 0.0009 + 0.7) + 90 * s(x * 0.0031 - z * 0.0017);
  let h = 45 + 110 * s(u * 0.00052 + 0.4) * s(v * 0.00047 + 1.9) + 66 * s(u * 0.0012 + v * 0.0009) + 34 * s(u * 0.0023 - v * 0.0029 + 1) + 15 * s(u * 0.0061 + v * 0.0047) * s(v * 0.0053) + 5 * s(u * 0.013) * s(v * 0.011);
  h += ss(2400, 9000, x) * 420 * (0.5 + 0.5 * s(u * 0.0009 + v * 0.0007));
  const sea = ss(2500, 3700, -x + 420 * s(z * 0.0009)); h = h * (1 - sea) - 40 * sea;
  const flat = (1 - ss(420, 1300, Math.abs(x))) * (1 - ss(6300, 7600, Math.abs(z)));
  return h * (1 - flat) + FIELD * flat;
}
const H_GLSL = /* glsl */ `
 float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
 float H(vec2 p){ float x=p.x,z=p.y; float u=x+260.*sin(z*.0011+1.3)+90.*sin(z*.0037+x*.0013), v=z+260.*sin(x*.0009+.7)+90.*sin(x*.0031-z*.0017);
  float h=45.+110.*sin(u*.00052+.4)*sin(v*.00047+1.9)+66.*sin(u*.0012+v*.0009)+34.*sin(u*.0023-v*.0029+1.)+15.*sin(u*.0061+v*.0047)*sin(v*.0053)+5.*sin(u*.013)*sin(v*.011);
  h+=ss(2400.,9000.,x)*420.*(.5+.5*sin(u*.0009+v*.0007)); float sea=ss(2500.,3700.,-x+420.*sin(z*.0009)); h=h*(1.-sea)-40.*sea;
  float fl=(1.-ss(420.,1300.,abs(x)))*(1.-ss(6300.,7600.,abs(z))); return h*(1.-fl)+12.*fl; }`;

export const onPaved = (x: number, z: number) => (Math.abs(x) < 24 && Math.abs(z) < 905) || (x > 24 && x < 96 && (Math.abs(Math.abs(z) - 780) < 13 || Math.abs(z) < 13)) || (x > 70 && x < 96 && Math.abs(z) < 793) || (x > 90 && x < 260 && z > -190 && z < 150);
export const ground: Ground = (x, z) => { const h = height(x, z); return { y: Math.max(h, 0), kind: h < 0 ? 'water' : onPaved(x, z) ? 'runway' : 'grass' }; };

const hash = (a: number, b: number) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

export class Land {
  group = new THREE.Group(); sunDir = V(0.42, 0.62, 0.66).normalize(); sky: THREE.Mesh;
  private u: Record<string, THREE.IUniform>; private ter: THREE.Mesh; private trees: THREE.InstancedMesh; private tc = V(1e9, 0, 1e9); private clouds: THREE.Sprite[] = []; private papi: { m: THREE.MeshBasicMaterial; dir: number; a: number }[] = []; private sock: THREE.Object3D;
  constructor(kit: Kit, mobile: boolean) {
    this.u = { uO: { value: new THREE.Vector2() }, uSun: { value: this.sunDir }, uT: { value: 0 }, uPl: { value: new THREE.Vector4(0, 0, 0, 1e4) }, uPs: { value: new THREE.Vector2(10, 10) } };
    // ---- ground: one grid, fine underneath and coarse far away
    const n = mobile ? 52 : 68, line: number[] = []; for (let i = -n; i <= n; i++) line.push(Math.sign(i) * 24 * Math.abs(i) * (1 + Math.pow(Math.abs(i) / (n * 0.34), 2.15)));
    const W = line.length, pos = new Float32Array(W * W * 3), idx: number[] = [];
    for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) { pos[(i * W + j) * 3] = line[j]; pos[(i * W + j) * 3 + 2] = line[i]; if (i < W - 1 && j < W - 1) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.ter = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `uniform vec2 uO; varying vec3 vW; varying vec3 vN; varying float vH; ${H_GLSL}
        void main(){ vec2 p=position.xz+uO; float h=H(p); float e=10.+length(position.xz)*.03; vN=normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),2.*e,H(p-vec2(0.,e))-H(p+vec2(0.,e)))); vH=h; vec3 w=vec3(p.x,max(h,0.),p.y); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: SKY + /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying float vH; uniform float uT; uniform vec4 uPl; uniform vec2 uPs;
        float bx(vec2 p,vec2 c,vec2 h){ vec2 d=abs(p-c)-h; float w=max(fwidth(p.x)+fwidth(p.y),.02); return 1.-smoothstep(-w,w,max(d.x,d.y)); }
        void main(){ vec2 p=vW.xz; vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec3 n=normalize(vN); vec3 c; float spec=0.;
         vec2 m=p;
         if(vH<.0){ float dp=clamp(-vH/34.,0.,1.); vec2 w=m*.03; float a=n2(w*1.7+uT*.35)-n2(w*1.7+3.-uT*.3), b=n2(w.yx*1.9-uT*.33)-n2(w.yx*1.9+5.+uT*.28); float nr=smoothstep(260.,20.,D); a+=nr*.55*(n2(w*9.+uT*.9)-n2(w*9.+7.-uT*.8)); b+=nr*.55*(n2(w.yx*10.-uT*.85)-n2(w.yx*10.+3.+uT*.8)); float fl=1./(1.+D*.0012); n=normalize(vec3(a*.28*fl,1.,b*.28*fl));
           c=mix(vec3(.10,.36,.36),vec3(.018,.10,.16),dp); float fr=pow(1.-max(dot(-V,n),0.),4.); vec3 r=reflect(V,n); r.y=abs(r.y); c=mix(c,sky(r),.08+.6*fr); spec=pow(max(dot(r,uSun),0.),180.)*1.4; c=mix(vec3(.72,.74,.70),c,smoothstep(.0,.06,dp+ (n2(m*.06+uT*.12)-.5)*.05)); 
         } else {
           float a=f2(m*.0042), b=f2(m*.021+9.), d=n2(m*.31); c=mix(vec3(.115,.135,.050),vec3(.235,.205,.095),smoothstep(.34,.66,a)); c*=.78+.44*b; c*=.9+.2*d*smoothstep(900.,60.,D); float gr=D<220.?(n2(m*2.3)-.5)*smoothstep(220.,15.,D):0.; c*=1.+gr*.5;
           vec2 fc=floor((p+vec2(60.*sin(p.y*.002),0.))/vec2(330.,250.)); float fh=h2(fc+3.); vec2 fe=abs(fract((p+vec2(60.*sin(p.y*.002),0.))/vec2(330.,250.))-.5); float farm=smoothstep(.52,.60,f2(m*.0011+20.))*smoothstep(.80,.93,n.y)*step(120.,abs(p.x)); // paddocks
           vec3 fld=mix(vec3(.26,.22,.085),vec3(.10,.16,.045),fh); fld=mix(fld,vec3(.20,.115,.06),step(.8,fh)); fld*=.9+.2*step(.5,fract((fh>.5?p.x:p.y)*.06)); c=mix(c,fld,farm); c=mix(c,vec3(.065,.085,.04),farm*step(.485,max(fe.x,fe.y))*smoothstep(5000.,1500.,D));
           float wood=smoothstep(.55,.63,f2(m*.0026+40.))*(1.-farm); c=mix(c,vec3(.050,.080,.034)*(.7+.6*n2(m*.12)),wood*.85);
           c=mix(c,vec3(.17,.145,.12)*(.75+.5*b),smoothstep(.87,.74,n.y)); c=mix(c,vec3(.52,.46,.32),smoothstep(9.,2.5,vH+b*4.));
           // airfield paint
           float ax=abs(p.x), az=abs(p.y); float tar=bx(p,vec2(0.),vec2(22.5,900.)); float tw=max(max(bx(p,vec2(83.,0.),vec2(10.,790.)),bx(vec2(p.x,az),vec2(52.,780.),vec2(32.,10.))),bx(p,vec2(52.,0.),vec2(32.,10.)));
           float ap=bx(p,vec2(176.,-20.),vec2(84.,168.)); c=mix(c,vec3(.085,.088,.092)*(.86+.28*f2(m*.09)+gr*.16),max(tar,tw)); c*=1.-.28*tar*smoothstep(.12,.02,abs(fract(p.x/7.5+.5)-.5)*7.5)*smoothstep(160.,20.,D); c=mix(c,vec3(.30,.295,.275)*(.9+.2*f2(m*.05)),ap*(1.-tar)); c=mix(c,vec3(.2),ap*step(.97,max(fract(p.x/14.),fract(p.y/14.)))*.6*smoothstep(700.,100.,D));
           float tyre=tar*smoothstep(9.,0.,ax)*smoothstep(520.,700.,az)*smoothstep(880.,760.,az); c=mix(c,vec3(.03),tyre*.55);
           vec3 wh=vec3(.72,.72,.69); float mk=tar*max(max(bx(vec2(ax,az),vec2(0.,0.),vec2(.45,1e4))*step(.5,fract(p.y/60.))*step(az,740.), bx(vec2(ax,az),vec2(20.8,0.),vec2(.5,890.))), max(bx(vec2(ax,az),vec2(11.,868.),vec2(8.6,16.))*step(.45,fract(ax/3.6)), bx(vec2(ax,az),vec2(8.,600.),vec2(3.,26.))));
           c=mix(c,wh,mk); c=mix(c,vec3(.62,.44,.06),max(bx(p,vec2(83.,0.),vec2(.25,788.)),bx(vec2(p.x,az),vec2(52.,780.),vec2(34.,.25)))*tw);
         }
         // the plane's own shadow
         vec2 q=p-(uPl.xy+vec2(0.)-uSun.xz/uSun.y*uPl.w); float ch=cos(uPl.z),sh=sin(uPl.z); vec2 l=vec2(q.x*ch-q.y*sh,q.x*sh+q.y*ch); float so=1.+uPl.w*.02; float fz=max(1.-length(l/vec2(uPs.x*.07*so,uPs.x*.5*so)),1.-length(l/vec2(uPs.y*.5*so,uPs.x*.13*so))); float shd=smoothstep(0.,.35*so,fz)*.62/(1.+uPl.w*.012);
         float dl=max(dot(n,uSun),0.); if(vH>=0.) c*=vec3(.42,.50,.60)*.9+vec3(1.5,1.34,1.08)*1.75*dl*(1.-shd); else c*=1.-shd*.5; c+=spec*vec3(1.,.9,.7);
         float f=1.-exp(-pow(D/11500.,1.7)); vec3 hz=sky(normalize(vec3(V.x,.012,V.z))); c=mix(c,hz,f);
         gl_FragColor=vec4(c,1.);
         #include <tonemapping_fragment>
         #include <colorspace_fragment>
        }`,
    }));
    this.ter.frustumCulled = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: this.sunDir } }, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY + `void main(){ vec3 d=normalize(vD); vec3 c=sky(d); if(d.y>.01){ vec2 q=d.xz/(d.y+.10)*1.3; float k=smoothstep(.50,.78,f2(q))*smoothstep(.01,.22,d.y); c=mix(c,vec3(.97),k*.6); } gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.group.add(this.sky, this.ter);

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
    this.group.add(new THREE.Mesh(merge(S), kit.solidMat));
    this.sock = new THREE.Mesh(solid(revolve([[0, 0.7], [-5, 0.3]], 12), 'orange'), kit.solidMat); this.sock.position.set(-60, y + 7, -520); this.group.add(this.sock);
    for (const dir of [1, -1]) for (let i = 0; i < 4; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), b = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), m); b.position.set(dir * (36 + i * 7), y + 1.2, -dir * 600); this.group.add(b); this.papi.push({ m, dir, a: [3.5, 3.17, 2.83, 2.5][i] }); }

    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
    for (let i = 0; i < 26; i++) { const a = 64 + (hash(i, 1) - 0.5) * 66, b = 70 + (hash(i, 2) - 0.5) * 34, r = 14 + hash(i, 3) * 22, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < (mobile ? 16 : 30); i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.82, depthWrite: false, fog: false })); p.position.set((hash(i, 5) - 0.5) * 12000, 950 + hash(i, 6) * 900, (hash(i, 7) - 0.5) * 12000); p.scale.set(520 + hash(i, 8) * 700, 220 + hash(i, 9) * 220, 1); this.clouds.push(p); this.group.add(p); }
  }
  /** p: plane position, agl: height above ground. */
  update(p: THREE.Vector3, cam: THREE.Vector3, heading: number, agl: number, size: { len: number; span: number }, t: number) {
    this.u.uT.value = t; (this.u.uO.value as THREE.Vector2).set(Math.round(cam.x / 48) * 48, Math.round(cam.z / 48) * 48);
    (this.u.uPl.value as THREE.Vector4).set(p.x, p.z, heading, Math.max(0, agl)); (this.u.uPs.value as THREE.Vector2).set(size.len, size.span);
    this.sky.position.copy(cam);
    for (const c of this.clouds) { for (const k of ['x', 'z'] as const) { const d = c.position[k] - cam[k]; if (d > 6000) c.position[k] -= 12000; else if (d < -6000) c.position[k] += 12000; } }
    for (const q of this.papi) { const d = (-q.dir * 600 - p.z) * q.dir, a = (Math.atan2(p.y - FIELD - 1, Math.max(d, 1)) * 180) / Math.PI; q.m.color.set(d > 0 && a > q.a ? 0xffffff : 0xff2a14); }
    this.sock.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.15;
    if (Math.hypot(p.x - this.tc.x, p.z - this.tc.z) > 160) { this.tc.copy(p); this.plant(p.x, p.z); }
  }
  private plant(cx: number, cz: number) {
    const C = 64, R = this.trees.instanceMatrix.count > 500 ? 1500 : 1100, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(), p = V(); let k = 0; const cells: [number, number, number][] = [];
    for (let i = Math.floor((cx - R) / C); i <= (cx + R) / C; i++) for (let j = Math.floor((cz - R) / C); j <= (cz + R) / C; j++) { const h = hash(i, j), d = Math.hypot(i * C - cx, j * C - cz); if (d < R && h < 0.36 + 0.4 * Math.max(0, Math.sin(i * 0.21) * Math.sin(j * 0.17))) cells.push([i, j, d]); }
    cells.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of cells) { if (k >= this.trees.instanceMatrix.count) break; const x = (i + hash(i + 7, j)) * C, z = (j + hash(i, j + 7)) * C; if ((Math.abs(x) < 70 && Math.abs(z) < 2600) || (x > 20 && x < 290 && Math.abs(z) < 860)) continue; const h = height(x, z); if (h < 7) continue; const f = 0.9 + hash(i + 3, j + 5) * 1.1; m.compose(p.set(x, h, z), q.setFromAxisAngle(V(0, 1, 0), hash(i, j + 3) * 6.28), s.set(f, f * (0.85 + hash(j, i) * 0.4), f)); this.trees.setMatrixAt(k++, m); }
    this.trees.count = k; this.trees.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.traverse((m: any) => { m.geometry?.dispose(); if (m.material && m.material !== (this.trees.material as any)) { m.material.map?.dispose(); m.material.dispose(); } }); this.trees.dispose(); }
}
void tube;
