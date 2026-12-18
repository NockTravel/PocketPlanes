// Time of day and weather: the light, the sky, the cloud layer, rain, and the lights that come on at night.
import * as THREE from 'three';
import { V } from './geo';

export type Hour = 'day' | 'dusk' | 'night'; export type Air = 'clear' | 'cloud' | 'rain';
export interface When { hour: Hour; air: Air }
export const HOURS: [Hour, string][] = [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], AIRS: [Air, string][] = [['clear', 'Clear'], ['cloud', 'Cloudy'], ['rain', 'Rain']];
/** Middle of the cloud layer, m, and half its thickness. */ export const DECK = 1700, THICK = 110;
const KEY = 'pocket-planes-sky', ok = <T extends string>(L: [T, string][], v: unknown, d: T): T => (L.some(([k]) => k === v) ? (v as T) : d);
/** free: what you picked for flying about. job: the next mission's. */
export const wx: { free: When; job: When } = { free: { hour: 'day', air: 'clear' }, job: { hour: 'day', air: 'clear' } };
try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); wx.free = { hour: ok(HOURS, s.hour, 'day'), air: ok(AIRS, s.air, 'clear') }; wx.job.hour = ok(HOURS, s.job, 'day'); } catch { /* first time, or no storage */ }
export const keepSky = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...wx.free, job: wx.job.hour })); } catch { /* fine without it */ } };
/** Today's weather for a mission. Same mission, same day, same weather. */
export function forecast(id: string, day: number): Air { let k = day * 613 + 7; for (const c of id) k = (k * 31 + c.charCodeAt(0)) % 99991; k = (k * 48271) % 2147483647; const r = (k % 1000) / 1000; return r < 0.52 ? 'clear' : r < 0.8 ? 'cloud' : 'rain'; }
export const SAID: Record<Air, string> = { clear: 'Clear skies.', cloud: 'Broken cloud at 5,600 ft. They lose sight of you inside it.', rain: 'Solid cloud at 5,600 ft. Cameras, lasers and heat-seekers can\'t see through it. Slippery runway.' };
export const DARK: Record<Hour, string> = { day: '', dusk: 'The sun is low in the west.', night: 'Their pilots notice you much later in the dark, and the runway lights are on.' };
/** How far off their pilots notice you, against a clear day. */ export const eyes = (w: When) => ({ day: 1, dusk: 0.88, night: 0.6 })[w.hour] * (w.air === 'rain' ? 0.75 : 1);

export interface Light { sun: THREE.Vector3; hz: number[]; zn: number[]; disc: number[]; amb: number[]; ray: number[]; /** how bright ordinary things are, 1 by day */ lum: number; vis: number; stars: number; over: number; lamp: THREE.Color; lampI: number; hemi: number; env: number }
const L: Record<Hour, Light> = {
  day: { sun: V(0.42, 0.62, 0.66).normalize(), hz: [0.8, 0.87, 0.9], zn: [0.2, 0.44, 0.74], disc: [1, 0.86, 0.62], amb: [0.378, 0.45, 0.54], ray: [2.625, 2.345, 1.89], lum: 1, vis: 11500, stars: 0, over: 0, lamp: new THREE.Color(0xfff1dc), lampI: 3.3, hemi: 0.55, env: 0.8 },
  dusk: { sun: V(0.9, 0.2, 0.34).normalize(), hz: [0.86, 0.5, 0.32], zn: [0.14, 0.2, 0.42], disc: [1.5, 0.72, 0.28], amb: [0.36, 0.33, 0.42], ray: [3.3, 1.75, 0.85], lum: 0.62, vis: 11000, stars: 0.12, over: 0, lamp: new THREE.Color(0xffb070), lampI: 3, hemi: 0.4, env: 0.8 },
  night: { sun: V(-0.4, 0.6, 0.6).normalize(), hz: [0.05, 0.075, 0.125], zn: [0.008, 0.016, 0.045], disc: [0.3, 0.34, 0.42], amb: [0.1, 0.13, 0.2], ray: [0.3, 0.37, 0.52], lum: 0.14, vis: 12000, stars: 1, over: 0, lamp: new THREE.Color(0xa9bdea), lampI: 0.75, hemi: 0.16, env: 1 },
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t, mix3 = (a: number[], b: number[], t: number) => a.map((v, i) => mix(v, b[i], t));
/** up: 0 below the cloud layer, 1 above it. */
export function light(w: When, up: number): Light {
  const a = L[w.hour]; if (w.air === 'clear') return a; if (w.air === 'cloud') return { ...a, ray: a.ray.map((v) => v * mix(0.82, 1, up)), lampI: a.lampI * mix(0.85, 1, up), vis: mix(9500, 13000, up), over: 0.45 * (1 - up) };
  const g = w.hour === 'night' ? 0.085 : w.hour === 'dusk' ? 0.4 : 0.74, t = 1 - up; return { ...a, hz: mix3(a.hz, [0.72 * g, 0.77 * g, 0.8 * g], t), zn: mix3(a.zn, [0.46 * g, 0.5 * g, 0.54 * g], t), disc: mix3(a.disc, [0, 0, 0], t), amb: mix3(a.amb, a.amb.map((v, i) => (v * 0.6 + [0.42, 0.45, 0.48][i] * g * 0.75) * 1.05), t), ray: a.ray.map((v) => v * mix(1, 0.1, t)), lum: mix(a.lum, a.lum * 0.8, t), vis: mix(13000, 4300, t), stars: a.stars * up, over: t, lampI: a.lampI * mix(1, 0.14, t), hemi: a.hemi * mix(1, 1.5, t), env: a.env };
}

export const SKY2 = /* glsl */ `varying vec3 vD; uniform vec3 uSun,uHz,uZn,uSc; uniform sampler2D uN;
 vec3 sky(vec3 d){ float h=max(d.y,0.); vec3 c=mix(uHz,uZn,pow(h,.48)); float s=max(dot(d,uSun),0.); c+=uSc*(pow(s,420.)*5.+pow(s,18.)*.16+pow(s,3.)*.1*(1.-h)); return c; }
 float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n2(vec2 p){return texture2D(uN,p/32.).g;} float f2(vec2 p){return texture2D(uN,p/32.).r;}`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const SKYFRAG = SKY2 + `uniform float uStar,uOver,uLum; void main(){ vec3 d=normalize(vD); vec3 c=sky(d);
 if(uStar>0.&&d.y>0.){ vec2 q=d.xz/(d.y+.35)*70.; vec2 i=floor(q); float r=h2(i); if(r>.82){ vec2 o=vec2(h2(i+3.),h2(i+9.))*.7+.15; c+=uStar*(1.-uOver)*smoothstep(.16,.0,length(fract(q)-o))*(r-.82)*5.*smoothstep(.0,.25,d.y); } }
 if(d.y>.01){ vec2 q=d.xz/(d.y+.10)*1.3; float k=smoothstep(.50,.78,f2(q))*smoothstep(.01,.22,d.y); c=mix(c,vec3(.97)*max(uLum,.06),k*.6*(1.-uOver)); } gl_FragColor=vec4(c,1.);${END}}`;

/** The cloud layer, the murk inside it, and the rain below. */
export class Sky {
  group = new THREE.Group(); private sheet: THREE.Mesh; private murk: THREE.Mesh; private rain: THREE.LineSegments; private cu: Record<string, THREE.IUniform>; private ru: Record<string, THREE.IUniform>;
  constructor(u: Record<string, THREE.IUniform>, mobile: boolean) {
    this.cu = { uN: u.uN, uSun: u.uSun, uHz: u.uHz, uZn: u.uZn, uSc: u.uSc, uLum: u.uLum, uCam: { value: V() }, uC: { value: 1 }, uT: u.uT, uTop: { value: 0 } };
    this.sheet = new THREE.Mesh(new THREE.CircleGeometry(15000, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: this.cu, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: SKY2 + `varying vec3 vW; uniform vec3 uCam; uniform float uC,uT,uLum,uTop; void main(){ vec2 p=vW.xz+vec2(uT*9.,uT*4.); float n=f2(p*.0016)*.62+f2(p*.0061+7.)*.38; float a=uC>.9?1.:smoothstep(.53,.64,n); vec3 V=vW-uCam; float D=length(V); float s=f2(p*.0032+3.); vec3 lo=vec3(.40,.43,.46)*(.72+.6*s), hi=vec3(.93,.94,.96)*(.62+.6*s); if(uC<.9) lo=mix(vec3(.86,.88,.9),vec3(.56,.59,.63),smoothstep(.56,.8,n)); vec3 c=mix(lo,hi,uTop)*uLum; c+=uSc*.12*uTop*s; c=mix(c,sky(normalize(vec3(V.x,.012,V.z))),smoothstep(uC>.9?2500.:5000.,13500.,D)); a*=smoothstep(15000.,uC>.9?14500.:9000.,D); gl_FragColor=vec4(c,a);${END}}` }));
    this.sheet.position.y = DECK; this.sheet.renderOrder = 3; this.sheet.frustumCulled = false;
    this.murk = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, opacity: 0 })); this.murk.renderOrder = 5; this.murk.frustumCulled = false;
    const n = mobile ? 900 : 1500, P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = [Math.random() * 30, Math.random() * 20, Math.random() * 30]; P.set([...q, ...q], i * 6); E[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('e', new THREE.BufferAttribute(E, 1));
    this.ru = { uCam: { value: V() }, uGo: { value: V() }, uDir: { value: V() }, uK: { value: 1 } }; this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.ru, vertexShader: 'attribute float e; uniform vec3 uCam,uGo,uDir; varying float vA; void main(){ vec3 b=vec3(30.,20.,30.); vec3 q=mod(position+uGo-uCam,b)-b*.5; float l=length(q); vA=(1.-smoothstep(5.,16.,l))*smoothstep(.8,3.,l)*(1.-e*.6); gl_Position=projectionMatrix*viewMatrix*vec4(uCam+q+uDir*e,1.); }', fragmentShader: 'varying float vA; uniform float uK; void main(){ gl_FragColor=vec4(vec3(.78,.84,.9)*uK,vA*.85); }' })); this.rain.frustumCulled = false; this.rain.renderOrder = 7;
    this.group.add(this.sheet, this.murk, this.rain);
  }
  private go = V();
  update(w: When, cam: THREE.Camera, vel: THREE.Vector3, dt: number, lum: number) {
    const c = cam.position, on = w.air !== 'clear', wet = w.air === 'rain'; this.group.visible = on; if (!on) return; this.sheet.position.x = c.x; this.sheet.position.z = c.z; (this.cu.uCam.value as THREE.Vector3).copy(c); this.cu.uC.value = wet ? 1 : 0.5; this.cu.uTop.value = THREE.MathUtils.smoothstep(c.y, DECK - 30, DECK + 30);
    const k = Math.max(0, 1 - Math.abs(c.y - DECK) / (THICK * (wet ? 1.5 : 1))), m = this.murk.material as THREE.MeshBasicMaterial; m.opacity = Math.min(1, k * 2.2) * (wet ? 1 : 0.72); this.murk.visible = k > 0; m.color.setScalar((wet ? 0.62 : 0.8) * lum); const f = V(0, 0, -1).applyQuaternion(cam.quaternion); this.murk.position.copy(c).addScaledVector(f, 75); this.murk.quaternion.copy(cam.quaternion);
    this.rain.visible = wet && c.y < DECK; if (this.rain.visible) { const fall = V(2, -11, 1); this.go.addScaledVector(fall, dt); for (const [a, b] of [['x', 30], ['y', 20], ['z', 30]] as const) this.go[a] %= b; (this.ru.uGo.value as THREE.Vector3).copy(this.go); (this.ru.uCam.value as THREE.Vector3).copy(c); (this.ru.uDir.value as THREE.Vector3).copy(fall).sub(vel).multiplyScalar(-0.02).clampLength(0.35, 2.6); this.ru.uK.value = Math.max(0.45, lum); }
  }
}

/** Lights that come on when it gets dark. Each one is a dot that never shrinks out of sight. */
export function lamps(P: { p: THREE.Vector3; c: number; s?: number }[]) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(P.length * 3), col = new Float32Array(P.length * 3), sz = new Float32Array(P.length), c = new THREE.Color(); P.forEach((q, i) => { pos.set([q.p.x, q.p.y, q.p.z], i * 3); c.set(q.c); col.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], i * 3); sz[i] = q.s ?? 1.5; }); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('c', new THREE.BufferAttribute(col, 3)); g.setAttribute('s', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uS: { value: 900 }, uA: { value: 1 }, uV: { value: 12000 } }, vertexShader: 'attribute vec3 c; attribute float s; uniform float uS,uV; varying vec3 vC; varying float vA; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); float z=max(1.,-q.z); vA=exp(-z/uV*1.3); vC=c; gl_PointSize=clamp(uS*s/z,2.6,26.); gl_Position=projectionMatrix*q; gl_Position.z-=.0004*gl_Position.w; }', fragmentShader: `varying vec3 vC; varying float vA; uniform float uA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(smoothstep(1.,.0,r)+smoothstep(.45,.1,r)*1.5),smoothstep(1.,.1,r)*vA*uA);${END}}` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
