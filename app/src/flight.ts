// Flight test: puts the plane you built on the runway, with targets to shoot at and a HUD.
import * as THREE from 'three';
import { V, ball, bar, box, merge, revolve, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import { normalise, type Aircraft } from './modular';
import { DETAIL, STORE_KG, type StoreKey } from './parts';
import { ease, rig, stance } from './rig';
import { analyse } from './systems';
import { FIELD, Land, ground, height } from './land';
import { Sim, craftFrom, craftFromDelivery, type Input } from './sim';
import type { Spec } from './specs';

export type Start = 'takeoff' | 'air' | 'approach';
type Kind = 'air' | 'ground';
interface Target { o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; r: number; hp: number; max: number; kind: Kind; name: string; dead: number; seed: number }
interface Shot { key: StoreKey | 'rocket'; o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; target: Target | null; life: number }
const STORE: Partial<Record<StoreKey, { label: string; mode: 'air' | 'lock' | 'fall' | 'rocket' | 'drop'; range?: number; cone?: number; time?: number; blast?: number }>> = {
  heat: { label: 'Heat', mode: 'air', range: 3800, cone: 0.42, time: 0.7, blast: 16 }, radar: { label: 'Radar', mode: 'air', range: 9000, cone: 0.5, time: 1.1, blast: 18 }, long: { label: 'Long', mode: 'air', range: 16000, cone: 0.55, time: 1.5, blast: 22 },
  iron: { label: 'Bombs', mode: 'fall', blast: 62 }, guided: { label: 'Laser', mode: 'lock', range: 7000, cone: 0.65, time: 0.7, blast: 55 }, glide: { label: 'Glide', mode: 'lock', range: 14000, cone: 0.7, time: 0.8, blast: 40 }, rockets: { label: 'Rockets', mode: 'rocket', blast: 20 }, tank: { label: 'Tanks', mode: 'drop', blast: 14 },
};
const GUN = { none: null, mg: { rate: 22, dmg: 1, spread: 0.004, v: 820 }, cannon: { rate: 12, dmg: 3, spread: 0.003, v: 880 }, rotary: { rate: 34, dmg: 2, spread: 0.0045, v: 1000 } };
const G = 9.81, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** One ring buffer of soft puffs for fire, smoke, dust and trails. Motion runs on the GPU. */
class Puffs {
  pts: THREE.Points; private i = 0; private n: number; private u = { uT: { value: 0 }, uS: { value: 1 } }; private A: Record<string, THREE.BufferAttribute> = {};
  constructor(n: number) {
    this.n = n; const g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['v', 3], ['a', 4], ['c', 3], ['d', 3]] as const) { const b = new THREE.BufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.A[k] = b; }
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute vec3 v,c,d; attribute vec4 a; uniform float uT,uS; varying float vA; varying vec3 vC; void main(){ float t=uT-a.x, k=t/a.y; vA=k<0.||k>1.?0.:(1.-k)*min(1.,k*40.+.55); vC=mix(c,d,smoothstep(.0,.45,k)); float dr=1.-exp(-t*1.4); vec3 p=position+v*dr/1.4+vec3(0.,t*1.2*step(.5,a.y),0.); vec4 m=modelViewMatrix*vec4(p,1.); float sz=mix(a.z,a.w,sqrt(clamp(k,0.,1.))), z=max(-m.z,.1); vec4 c0=projectionMatrix*m; m.xyz*=max(.15,1.-sz*.75/z); vec4 c1=projectionMatrix*m; gl_Position=vA<=0.?vec4(2.,2.,2.,1.):vec4(c0.xy/c0.w*c1.w,c1.zw); vA*=smoothstep(sz*.25,sz*.9,z); gl_PointSize=min(500.,uS*sz/z); }', fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC,smoothstep(1.,.15,r)*vA*.85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 6;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, life: number, s0: number, s1: number, c: number[], d: number[]) {
    const i = this.i; this.i = (i + 1) % this.n; const A = this.A;
    A.position.setXYZ(i, p.x, p.y, p.z); A.v.setXYZ(i, v.x, v.y, v.z); A.a.setXYZW(i, this.u.uT.value, life, s0, s1); A.c.setXYZ(i, c[0], c[1], c[2]); A.d.setXYZ(i, d[0], d[1], d[2]);
    for (const k in A) A[k].needsUpdate = true;
  }
  tick(t: number, scale: number) { this.u.uT.value = t; this.u.uS.value = scale; }
}
const rnd = (s: number) => (Math.random() - 0.5) * 2 * s;

export class Flight {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(58, 1, 0.8, 42000); sim!: Sim; ac!: Aircraft; input: Input = { pitch: 0, roll: 0, throttle: 0, gearDown: true, brake: false, free: true };
  paused = false; mode: Start = 'takeoff'; hits = 0; note = { text: '', t: 0 }; gunOn = false; ammo = 0;
  /** weapon types still on the racks, and which one the button fires */ types: { key: StoreKey; left: number }[] = []; pick = 0; lock: { t: Target | null; k: number } = { t: null, k: 0 };
  private land: Land; private sun = new THREE.DirectionalLight(0xfff1dc, 3.3); private puffs: Puffs; private t = 0; private camQ = new THREE.Quaternion(); private cz = 0; private st = { gear: 0, doors: 0, droop: 0, flap: 0, burn: 0, r: 0, p: 0 };
  private targets: Target[] = []; private shots: Shot[] = []; private bullets: { p: THREE.Vector3; v: THREE.Vector3; t: number }[] = []; private tracer: THREE.LineSegments; private gunT = 0; private muzzle = 0; private salvo = 0; private salvoT = 0; private pods = 0; private bayT = 0; private stores: StoreKey[] = []; private wingKg = 0; private side = 1; private boomed = false; private env: THREE.WebGLRenderTarget; private trailT = 0; private lost = false; private lostA = 0; private power = 1; private rocketG: THREE.BufferGeometry;
  constructor(private r: THREE.WebGLRenderer, private kit: Kit, private make: (s: Spec) => Aircraft, public spec: Spec, private mobile: boolean) {
    this.land = new Land(kit, mobile); this.scene.add(this.land.group);
    this.sun.position.copy(this.land.sunDir).multiplyScalar(60); this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xcfe3f2, 0x6a6a4c, 0.55));
    if (!mobile) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); const c = this.sun.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 20; c.far = 110; this.sun.shadow.bias = -0.0009; this.sun.shadow.normalBias = 0.04; }
    this.scene.fog = new THREE.FogExp2(0xc3d3da, 0.000075);
    const pm = new THREE.PMREMGenerator(r), es = new THREE.Scene(), sky = this.land.sky.clone(), flr = new THREE.Mesh(new THREE.CircleGeometry(19000, 24).rotateX(-Math.PI / 2).translate(0, -1500, 0), new THREE.MeshBasicMaterial({ color: 0x66704c })); es.add(sky, flr);
    this.env = pm.fromScene(es, 0, 1, 25000); pm.dispose(); flr.geometry.dispose(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.8;
    this.puffs = new Puffs(mobile ? 1400 : 2600); this.scene.add(this.puffs.pts);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 6), 3).setUsage(THREE.DynamicDrawUsage)); this.tracer = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 1.7, 0.5), transparent: true, opacity: 0.95, fog: false })); this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    this.rocketG = merge([solid(tube(0.06, 0.8, -0.8, 8), 'lgrey'), solid(revolve([[1.15, 0], [0.8, 0.06]], 8), 'yellow')]);
    this.build(); this.populate(); this.start('takeoff');
  }

  // ---------------------------------------------------------------- the plane
  private build() {
    if (this.ac) { this.scene.remove(this.ac.group); this.ac.dispose(); }
    DETAIL.lite = true; try { this.ac = this.make(this.spec); } finally { DETAIL.lite = false; }
    const ac = this.ac, [A, B] = ac.contact, main = Math.abs(A.x - B.x) < 9 && ac.contact[0].z > ac.contact[1].z && this.spec.kind === 'modular' && this.ac.gear.some((g) => g.node.name === 'Tail wheel') ? A : B;
    this.cz = main === A ? A.z - 0.35 : B.z + 0.45; const s = stance(ac, this.cz); ac.body.position.set(0, 0, -this.cz);
    if (!this.mobile) ac.group.traverse((o: any) => { if (o.isMesh) o.frustumCulled = false; });
    this.scene.add(ac.group); this.stores = ac.stores.slice(); this.wingKg = ac.wingKg; this.side = 1; this.pods = 0;
    if (!this.sim) this.sim = new Sim(this.craft(), ground, s.height, -s.up); else { this.sim.h0 = s.height; this.sim.sit = -s.up; this.sim.retune(this.craft()); }
    this.ammo = { none: 0, mg: 900, cannon: 420, rotary: 700 }[this.gunKind()]; this.count();
  }
  private gunKind() { const s = this.spec; return s.kind === 'modular' ? normalise(s).gun : 'none'; }
  get armed() { return this.hasGun || this.types.length > 0; }
  get hasGun() { return this.gunKind() !== 'none' && this.ac.muzzles.length > 0; }
  private craft() { const s = this.spec; if (s.kind === 'delivery') return craftFromDelivery(s); const r = analyse(s, this.stores, this.wingKg); this.power = r.power; this.st.droop = clamp((r.wing - 0.7) * 1.5); return craftFrom(r, normalise(s).engine === 'prop'); }
  private count() { const m = new Map<StoreKey, number>(); for (const r of this.ac.rack) if (!r.node.g.userData.gone && STORE[r.key]) m.set(r.key, (m.get(r.key) ?? 0) + (r.key === 'rockets' ? 1 : 1)); const was = this.types[this.pick]?.key; this.types = (['heat', 'radar', 'long', 'guided', 'glide', 'iron', 'rockets', 'tank'] as StoreKey[]).filter((k) => m.has(k)).map((key) => ({ key, left: m.get(key)! })); this.pick = Math.max(0, this.types.findIndex((t) => t.key === was)); }
  label(i = this.pick) { const t = this.types[i]; return t ? { name: STORE[t.key]!.label, left: t.key === 'rockets' ? t.left * 4 - this.pods : t.left } : null; }
  swap() { if (this.types.length) { this.pick = (this.pick + 1) % this.types.length; this.lock = { t: null, k: 0 }; } }

  start(m: Start) {
    if (this.ac.rack.some((r) => r.node.g.userData.gone)) this.build();
    const s = this.sim, c = s.c, wet = c.floats, x = wet ? -5200 : 0, base = wet ? 0 : FIELD; this.mode = m; this.boomed = false; this.ac.group.visible = true; this.paused = false;
    const cruise = Math.min(c.vMax * 0.62, c.vLimit * 0.72, 230), vs = s.stall(0);
    if (m === 'takeoff') { s.place(x, -790, null, 0, 0); this.input.throttle = 0; this.input.gearDown = true; s.gear = 0; s.power = 0; this.say(this.mobile ? 'Slide the throttle up' : 'Throttle up with W'); }
    else if (m === 'air') { s.place(x, -1200, base + 520, 0, Math.max(cruise, vs * 1.6)); this.input.throttle = 0.65; this.input.gearDown = false; s.gear = 1; s.power = 0.65; this.say(this.armed ? 'Targets ahead' : 'You have control'); }
    else { const v = vs * 1.3, th = s.trim(v, -0.052); s.place(x, -4300, base + s.h0 + 3700 * Math.tan(0.0524), 0, v); s.vel.y = -v * 0.0524; s.q.setFromUnitVectors(V(0, 0, 1), s.vel.clone().normalize()); this.input.throttle = th; this.input.gearDown = true; s.gear = 0; s.flap = 1; s.power = th; this.say(wet ? 'Ease down onto the bay' : 'Two red, two white lights: on the right path', 6); }
    this.st.gear = s.gear; this.camQ.copy(s.q); this.shots.forEach((q) => this.scene.remove(q.o)); this.shots = []; this.bullets = []; this.lock = { t: null, k: 0 }; this.salvo = 0; this.hits = 0; for (const t of this.targets) { t.dead = 0; t.hp = t.max; t.o.visible = true; }
    this.lost = false; this.refresh();
  }
  say(text: string, t = 4) { this.note = { text, t }; }

  // ---------------------------------------------------------------- things to shoot
  private populate() {
    const mk = (parts: [PalKey, Geo][]) => { const m = new THREE.Mesh(merge(parts.map(([k, g]) => solid(g, k))), this.kit.solidMat); this.scene.add(m); return m; };
    const add = (o: THREE.Object3D, p: THREE.Vector3, r: number, hp: number, kind: Kind, name: string) => { o.position.copy(p); this.targets.push({ o, pos: o.position, vel: V(), r, hp, max: hp, kind, name, dead: 0, seed: this.targets.length * 1.7 }); };
    const drone = (): [PalKey, Geo][] => [['orange', revolve([[4.6, 0], [4, 0.35], [2.5, 0.62], [-3, 0.55], [-4.4, 0.36], [-4.4, 0]], 14)], ['orange', box(9, 0.14, 1.7, V(0, 0, -0.3))], ['white', box(1.6, 0.16, 1.72, V(3.7, 0, -0.3))], ['white', box(1.6, 0.16, 1.72, V(-3.7, 0, -0.3))], ['orange', box(3.4, 0.12, 1, V(0, 0.1, -3.8))], ['white', box(0.14, 1.7, 1.2, V(0, 0.9, -3.8))], ['burnt', revolve([[-4.4, 0.34], [-4.8, 0.3], [-4.8, 0]], 12)]];
    for (let i = 0; i < 5; i++) add(mk(drone()), V(0, 500, 3000), 6.5, 5, 'air', 'Drone');
    const truck = (): [PalKey, Geo][] => [['olive', box(2.4, 1.9, 4.6, V(0, 2.1, -0.9))], ['olive', box(2.3, 1.5, 1.7, V(0, 1.75, 2.5))], ['visor', box(2.1, 0.7, 0.1, V(0, 2, 3.36))], ['tyre', box(2.6, 0.95, 6.2, V(0, 0.5, 0.1))]];
    const tank = (): [PalKey, Geo][] => [['tan', box(3.3, 1.1, 6.6, V(0, 1.1, 0))], ['tyre', box(3.8, 0.9, 6.8, V(0, 0.5, 0))], ['tan', box(2.4, 0.9, 3, V(0, 2.05, -0.3))], ['dark', bar(V(0, 2.1, 1), V(0, 2.3, 5.6), 0.12, 8)]];
    const fuel = (): [PalKey, Geo][] => [['white', revolve([[5, 0], [5, 5], [-5, 5], [-5, 0]], 20).rotateX(-Math.PI / 2).translate(0, 5, 0)], ['red', revolve([[0.5, 5.05], [-0.5, 5.05]], 20).rotateX(-Math.PI / 2).translate(0, 7, 0)]];
    const dish = (): [PalKey, Geo][] => [['lgrey', box(5, 3, 5, V(0, 1.5, 0))], ['dark', bar(V(0, 3, 0), V(0, 6, 0), 0.4, 8)], ['white', revolve([[1.4, 3.6], [0.3, 2], [0, 0.1]], 18).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.4).setPosition(0, 7, 0))]];
    const ship = (): [PalKey, Geo][] => [['grey', box(11, 5, 62, V(0, 2, 0))], ['grey', bar(V(0, 2, 31), V(0, 3.2, 44), 5.4, 4, 0.4)], ['lgrey', box(8, 7, 16, V(0, 8, -6))], ['lgrey', box(5, 5, 8, V(0, 14, -5))], ['dark', bar(V(0, 15, -6), V(0, 27, -6), 0.35, 6)], ['red', box(11.1, 1, 62.1, V(0, 0, 0))]];
    const G0 = (x: number, z: number, o: THREE.Object3D, r: number, hp: number, n: string) => add(o, V(x, Math.max(0, height(x, z)), z), r, hp, 'ground', n);
    for (let i = 0; i < 5; i++) G0(-60 + i * 22, 3300 + i * 7, mk(truck()), 4.5, 3, 'Truck'); for (let i = 0; i < 4; i++) G0(110 + (i % 2) * 34, 4100 + i * 26, mk(tank()), 5, 12, 'Tank');
    for (let i = 0; i < 3; i++) G0(-190 + i * 16, 4700, mk(fuel()), 8, 8, 'Fuel'); G0(40, 5200, mk(dish()), 7, 8, 'Radar'); G0(-230, 3700, mk(dish()), 7, 8, 'Radar');
    for (let i = 0; i < 3; i++) G0(-5100 - i * 420, 1800 + i * 900, mk(ship()), 30, 40, 'Ship');
    // aiming circle on the range
    const ring = new THREE.Mesh(new THREE.RingGeometry(26, 29, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9e4d4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); ring.position.set(0, FIELD + 0.4, 3900); this.scene.add(ring); this.moveTargets(0);
  }
  private moveTargets(dt: number) {
    let i = 0;
    for (const t of this.targets) {
      if (t.dead > 0) { t.dead -= dt; if (t.kind === 'ground' && Math.random() < dt * 5) this.puffs.add(t.pos.clone().add(V(rnd(2), 2, rnd(2))), V(rnd(2) + 3, 9, rnd(2)), 5, 4, 22, [0.09, 0.085, 0.08], [0.2, 0.2, 0.2]); if (t.dead <= 0) { t.hp = t.max; t.o.visible = true; } }
      if (t.kind === 'air') { const w = 0.028 + i * 0.004, a = this.t * w + t.seed * 2, R = 1500 + i * 260, cz = 3600, p = t.pos.clone(); t.pos.set(Math.cos(a) * R, 420 + i * 130 + Math.sin(this.t * 0.2 + t.seed) * 50, cz + Math.sin(a) * R); if (dt > 0) t.vel.copy(t.pos).sub(p).divideScalar(dt); t.o.lookAt(t.pos.clone().add(V(-Math.sin(a), 0, Math.cos(a)))); t.o.rotateZ(0.35); i++; }
      else if (t.name === 'Ship') { t.vel.set(0, 0, 4); t.pos.z += 4 * dt; if (t.pos.z > 6000) t.pos.z = -3000; t.o.position.y = Math.sin(this.t * 0.5 + t.seed) * 0.4 - 0.4; }
    }
  }
  private boom(p: THREE.Vector3, size: number, wet = false) {
    const n = this.mobile ? 0.6 : 1;
    for (let i = 0; i < 12 * n; i++) this.puffs.add(p.clone().add(V(rnd(size * 0.1), rnd(size * 0.06) + size * 0.06, rnd(size * 0.1))), V(rnd(size * 0.8), Math.random() * size * 0.9, rnd(size * 0.8)), 0.7 + Math.random() * 0.8, size * 0.25, size * 0.75, wet ? [0.9, 0.95, 1] : [3.2, 1.6, 0.45], wet ? [0.8, 0.86, 0.9] : [0.5, 0.12, 0.03]);
    for (let i = 0; i < 12 * n; i++) this.puffs.add(p.clone().add(V(rnd(size * 0.15), size * 0.1, rnd(size * 0.15))), V(rnd(size * 0.45), Math.random() * size * 0.6, rnd(size * 0.45)), 2.5 + Math.random() * 3, size * 0.3, size * 1.1, wet ? [0.85, 0.9, 0.93] : [0.07, 0.065, 0.06], wet ? [0.7, 0.78, 0.82] : [0.24, 0.23, 0.22]);
  }
  /** Damage everything inside a blast. */
  private blast(p: THREE.Vector3, rad: number, dmg: number) {
    for (const t of this.targets) if (t.dead <= 0) { const d = t.pos.distanceTo(p) - t.r; if (d < rad) this.hurt(t, dmg * (1 - 0.6 * clamp(d / rad))); }
  }
  private hurt(t: Target, d: number) { t.hp -= d; if (t.hp > 0 || t.dead > 0) return; t.dead = 25; t.o.visible = false; this.hits++; this.boom(t.pos.clone().add(V(0, 2, 0)), t.name === 'Ship' ? 60 : t.kind === 'air' ? 26 : 30); this.say(`${t.name} destroyed`, 2.5); if (this.lock.t === t) this.lock = { t: null, k: 0 }; }

  // ---------------------------------------------------------------- weapons
  private world(p: THREE.Vector3) { return this.ac.body.localToWorld(p.clone()); }
  private fwd(o = V()) { return o.set(0, 0, 1).applyQuaternion(this.ac.group.quaternion); }
  private guns(dt: number) {
    const g = GUN[this.gunKind()]; this.gunT = Math.max(0, this.gunT - dt); if (!g || !this.gunOn || this.ammo <= 0 || this.sim.end || !this.ac.muzzles.length) return;
    while (this.gunT <= 0 && this.ammo > 0) {
      this.gunT += 1 / g.rate; this.ammo--; const m = this.ac.muzzles[this.muzzle++ % this.ac.muzzles.length], p = this.world(m), aim = this.fwd().multiplyScalar(700).add(this.sim.pos).sub(p).normalize(); aim.x += rnd(g.spread); aim.y += rnd(g.spread) + 0.004; aim.z += rnd(g.spread);
      this.bullets.push({ p, v: aim.multiplyScalar(g.v).add(this.sim.vel), t: 0 }); if (this.bullets.length > 138) this.bullets.shift();
      this.puffs.add(p, this.sim.vel.clone().multiplyScalar(1.35), 0.07, 0.7, 1.3, [4, 2.4, 0.8], [2, 0.8, 0.2]);
    }
  }
  private flyBullets(dt: number) {
    const g = GUN[this.gunKind()], a = this.tracer.geometry.attributes.position as THREE.BufferAttribute, d = V(); let k = 0;
    this.bullets = this.bullets.filter((b) => {
      b.t += dt; const p0 = b.p.clone(); b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); d.copy(b.p).sub(p0); const L = d.length();
      for (const t of this.targets) if (t.dead <= 0) { const w = t.pos.clone().sub(p0), u = clamp(w.dot(d) / (L * L)); if (w.sub(d.clone().multiplyScalar(u)).length() < t.r) { this.puffs.add(p0.addScaledVector(d, u), V(0, 2, 0), 0.4, 2, 5, [3, 1.8, 0.6], [0.3, 0.25, 0.2]); this.hurt(t, g?.dmg ?? 1); return false; } }
      const h = Math.max(0, height(b.p.x, b.p.z)); if (b.p.y < h) { if (Math.random() < 0.5) this.puffs.add(V(b.p.x, h + 0.5, b.p.z), V(rnd(2), 7, rnd(2)), 0.9, 1.5, 6, h > 0 ? [0.3, 0.25, 0.18] : [0.85, 0.9, 0.95], h > 0 ? [0.4, 0.36, 0.3] : [0.8, 0.85, 0.9]); return false; }
      return b.t < 2.6;
    });
    for (const b of this.bullets) { const e = b.v.clone().multiplyScalar(0.016); a.setXYZ(k++, b.p.x, b.p.y, b.p.z); a.setXYZ(k++, b.p.x - e.x, b.p.y - e.y, b.p.z - e.z); }
    this.tracer.geometry.setDrawRange(0, k); a.needsUpdate = true;
  }
  private seek(dt: number) {
    const t = this.types[this.pick], w = t && STORE[t.key]; if (!w || (w.mode !== 'air' && w.mode !== 'lock')) { this.lock = { t: null, k: 0 }; return; }
    const f = this.fwd(), ok = (q: Target) => { if (q.dead > 0 || q.kind !== (w.mode === 'air' ? 'air' : 'ground')) return 9; const d = q.pos.clone().sub(this.sim.pos), L = d.length(); if (L > w.range!) return 9; const a = d.angleTo(f); return a < w.cone! ? a + L / 40000 : 9; };
    if (this.lock.t && ok(this.lock.t) === 9) this.lock = { t: null, k: 0 };
    if (!this.lock.t) { let best = 9; for (const q of this.targets) { const a = ok(q); if (a < best) { best = a; this.lock = { t: q, k: 0 }; } } }
    if (this.lock.t) this.lock.k = Math.min(1, this.lock.k + dt / (w.time! * Math.max(1, t.key === 'radar' || t.key === 'long' ? this.power : 1)));
  }
  fire() {
    const t = this.types[this.pick], s = this.sim; if (!t || s.end || this.paused) return; const w = STORE[t.key]!;
    if (s.onGround) { this.say('Take off first', 2); return; }
    if (w.mode === 'rocket') { this.salvo = Math.min(4, this.salvo + 4); return; }
    if ((w.mode === 'air' || w.mode === 'lock') && (!this.lock.t || this.lock.k < 1)) { this.say(this.lock.t ? 'Locking on. Hold it there' : w.mode === 'air' ? 'No target. Point at a drone' : 'No target. Point at the ground range', 2); return; }
    const left = this.ac.rack.filter((r) => r.key === t.key && !r.node.g.userData.gone), px = (r: (typeof left)[0]) => r.node.pivot.x, r = left.sort((a, b) => Math.abs(px(b)) - Math.abs(px(a))).find((q) => Math.sign(px(q)) === this.side) ?? left[0]; if (!r) return;
    this.side *= -1; this.bayT = 1.6; const o = r.node.g; o.updateWorldMatrix(true, true); this.scene.attach(o); o.userData.gone = true;
    const down = V(0, -1, 0).applyQuaternion(s.q); this.shots.push({ key: t.key, o, pos: o.position, vel: s.vel.clone().addScaledVector(down, w.mode === 'air' ? 5 : 3), t: 0, target: w.mode === 'air' || w.mode === 'lock' ? this.lock.t : null, life: w.mode === 'air' ? 18 : 60 });
    this.shed(t.key); this.count();
  }
  /** The load got lighter: drag, weight, wing stress and top speed all follow. */
  private shed(k: StoreKey) { const i = this.stores.indexOf(k); if (i >= 0) this.stores.splice(i, 1); this.wingKg = Math.max(0, this.wingKg - STORE_KG[k]); this.sim.retune(this.craft()); }
  private rockets(dt: number) {
    this.salvoT -= dt; if (this.salvo <= 0 || this.salvoT > 0) return; const left = this.ac.rack.filter((r) => r.key === 'rockets' && !r.node.g.userData.gone); if (!left.length) { this.salvo = 0; return; }
    const total = left.length * 4; if (this.pods >= total) { this.salvo = 0; return; }
    this.salvoT = 0.09; this.salvo--; const r = left[this.pods % left.length]; this.pods++; const o = new THREE.Mesh(this.rocketG, this.kit.solidMat), p = r.node.g.getWorldPosition(V()).addScaledVector(this.fwd(), 1.5); o.position.copy(p); this.scene.add(o);
    const aim = this.fwd(); aim.x += rnd(0.006); aim.y += rnd(0.006) + 0.012; this.shots.push({ key: 'rocket', o, pos: o.position, vel: this.sim.vel.clone().addScaledVector(aim, 90), t: 0, target: null, life: 8 });
    if (this.pods >= total) { this.salvo = 0; for (const q of left) { q.node.g.userData.gone = true; q.node.g.visible = false; this.shed('rockets'); } this.pods = 0; this.say('Rockets gone. Empty pods dropped', 2.5); this.count(); }
  }
  private flyShots(dt: number) {
    const d = V(), z = V(0, 0, 1);
    this.shots = this.shots.filter((s) => {
      s.t += dt; const w = s.key === 'rocket' ? STORE.rockets! : STORE[s.key]!, sp = s.vel.length(), dir = d.copy(s.vel).normalize().clone(), powered = s.key === 'rocket' ? s.t < 1.1 : w.mode === 'air' && s.t > 0.35 && s.t < 7;
      if (powered) { s.vel.addScaledVector(dir, (s.key === 'rocket' ? 520 : sp < 1050 ? 260 : 0) * dt); for (let j = 0; j < 2; j++) this.puffs.add(s.pos.clone().addScaledVector(dir, -1.8 - j * sp * dt * 0.5), dir.clone().multiplyScalar(-6).add(V(rnd(1), rnd(1), rnd(1))), s.key === 'rocket' ? 1.3 : 3.2, 1.1, s.key === 'rocket' ? 3.4 : 7, [2.4, 2.1, 1.7], [0.93, 0.94, 0.95]); this.puffs.add(s.pos.clone().addScaledVector(dir, -1.9), s.vel, 0.06, 2.4, 1.6, [5, 2.6, 0.8], [4, 1.6, 0.4]); }
      if (s.target && s.target.dead > 0) s.target = null;
      if (s.target && s.t > 0.35) { // steer at where it will be
        const to = s.target.pos.clone().sub(s.pos), L = to.length(), lead = to.addScaledVector(s.target.vel, L / Math.max(sp, 120)); if (w.mode === 'lock') lead.y += (s.key === 'glide' ? 0.055 : 0.02) * L * clamp(L / 900);
        lead.normalize(); const turn = ((w.mode === 'air' ? 42 : s.key === 'glide' ? 4.5 : 6) * G * dt) / sp, a = dir.angleTo(lead); if (a > 1e-4) { const k = Math.min(1, turn / a); const v = s.vel.length(); s.vel.copy(dir.lerp(lead, k).normalize().multiplyScalar(v)); }
        if (s.target.pos.distanceTo(s.pos) < s.target.r + (w.mode === 'air' ? 9 : 4)) { this.boom(s.pos, w.blast! * 0.9); this.hurt(s.target, 60); this.blast(s.pos, w.blast!, 12); this.scene.remove(s.o); return false; }
      }
      s.vel.y -= (w.mode === 'air' && s.t > 0.35 ? 0.6 : s.key === 'glide' ? 2.2 : s.key === 'rocket' ? 3 : G) * dt; if (w.mode === 'fall' || w.mode === 'drop') s.vel.multiplyScalar(1 - 0.02 * dt);
      s.pos.addScaledVector(s.vel, dt); s.o.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(z, d.copy(s.vel).normalize()), Math.min(1, dt * 3));
      const gy = height(s.pos.x, s.pos.z), hit = s.pos.y < Math.max(0, gy), near = s.key === 'rocket' && this.targets.some((t) => t.dead <= 0 && t.pos.distanceTo(s.pos) < t.r + 3);
      if (hit || near) { if (hit) s.pos.y = Math.max(0, gy) + 0.5; this.boom(s.pos, w.blast! * (s.key === 'iron' ? 1 : 0.9), hit && gy < 0); this.blast(s.pos, w.blast!, w.mode === 'drop' ? 6 : s.key === 'rocket' ? 8 : 60); this.scene.remove(s.o); return false; }
      if (s.t > s.life) { this.scene.remove(s.o); return false; } return true;
    });
  }
  /** Where a bomb or rocket would land if released now. */
  impact(): THREE.Vector3 | null {
    const t = this.types[this.pick]; if (!t || this.sim.onGround) return null; const m = STORE[t.key]!.mode; if (m !== 'fall' && m !== 'rocket') return null;
    const p = this.sim.pos.clone(), v = this.sim.vel.clone(), f = this.fwd(); if (m === 'rocket') v.addScaledVector(f, 90); else v.addScaledVector(V(0, -1, 0).applyQuaternion(this.sim.q), 3);
    for (let i = 0; i < 260; i++) { const h = m === 'rocket' ? 0.05 : 0.12; if (m === 'rocket' && i * h < 1.1) v.addScaledVector(v.clone().normalize(), 520 * h); v.y -= (m === 'rocket' ? 3 : G) * h; if (m === 'fall') v.multiplyScalar(1 - 0.02 * h); p.addScaledVector(v, h); const y = Math.max(0, height(p.x, p.z)); if (p.y < y) { p.y = y; return p; } } return null;
  }

  // ---------------------------------------------------------------- each frame
  update(dt: number) {
    if (this.paused) return;
    const s = this.sim, i = this.input; this.t += dt; this.note.t -= dt;
    const was = s.onGround, n = Math.max(1, Math.ceil(dt / 0.0085)); for (let k = 0; k < n; k++) s.step(dt / n, i);
    if (was && !s.onGround) this.say(this.mobile ? 'Airborne. Gear up when you are ready' : 'Airborne. G for gear');
    if (!was && s.onGround && s.touch !== null) this.say(s.touch < 1.4 ? `Greased it. ${s.touch.toFixed(1)} m/s` : s.touch < 3.2 ? `Good landing. ${s.touch.toFixed(1)} m/s` : `Hard landing. ${s.touch.toFixed(1)} m/s`, 5);
    this.refresh(dt); this.fight(dt);
  }
  /** Everything that only depends on where the plane is now. */
  private refresh(dt = 0) {
    const s = this.sim, i = this.input;
    s.attitude(this.ac.group.quaternion); this.ac.group.position.copy(s.pos);
    this.bayT -= dt; const st = this.st; st.r = ease(st.r, i.roll, 12, dt); st.p = ease(st.p, i.pitch, 12, dt); st.burn = ease(st.burn, s.c.prop || s.fuel <= 0 ? 0 : s.c.burner ? clamp((s.power - 0.82) / 0.1) + 0.12 * s.power : 0.25 + 0.75 * s.power, 8, dt);
    const spec = this.spec, sweep = spec.kind === 'modular' ? spec.sweep : 0; st.doors = ease(st.doors, this.bayT > 0 ? 1 : 0, 6, dt);
    rig(this.ac, this.kit, { explode: 0, gear: s.gear, doors: spec.kind === 'delivery' ? 0 : st.doors, power: s.power > 0.02 || s.speed > 30 ? 0.5 + s.power * 0.5 : 0, sweep, droop: st.droop * (s.onGround ? 1 : 0) - (s.onGround ? 0 : clamp(s.n / 9, -0.3, 1)), hot: clamp((s.hot - 0.85) * 2.4), burn: st.burn, roll: st.r, pitch: st.p, yaw: s.onGround ? st.r : st.r * 0.4, flap: s.flap }, this.t, dt);
    this.ac.group.updateMatrixWorld(true); this.camera(dt || 1);
    this.land.update(s.pos, this.cam.position, s.heading, s.end ? 1e4 : s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y, this.ac.size, this.t);
    this.sun.position.copy(s.pos).addScaledVector(this.land.sunDir, 60); this.sun.target.position.copy(s.pos); this.sun.target.updateMatrixWorld();
    this.puffs.tick(this.t, this.r.domElement.height / 2 / Math.tan((this.cam.fov * Math.PI) / 360));
  }
  private fight(dt: number) {
    const s = this.sim;
    this.moveTargets(dt); this.seek(dt); this.guns(dt); this.rockets(dt); this.flyBullets(dt); this.flyShots(dt);
    // smoke from the display pods, a hot engine, dust on grass
    this.trailT -= dt; if (this.trailT <= 0 && !s.end) { this.trailT = 0.03; const gap = this.mobile ? 3.4 : 2.2, m = clamp(Math.ceil((s.speed * Math.max(dt, 0.03)) / gap), 1, 12); if (this.ac.smoke.length && s.speed > 25) this.ac.smoke.forEach((p, k) => { const w = this.world(p); for (let j = 0; j < m; j++) this.puffs.add(w.clone().addScaledVector(s.vel, (-j / m) * Math.max(dt, 0.03)), V(rnd(0.5), rnd(0.5), rnd(0.5)), this.mobile ? 3.6 : 5.5, 1.1, 5.5, k % 2 ? [0.10, 0.25, 0.75] : [0.95, 0.25, 0.05], k % 2 ? [0.3, 0.45, 0.8] : [0.95, 0.5, 0.3]); }); if (s.hot > 1) this.puffs.add(this.world(V(0, 0.2, this.cz - 4)), V(rnd(1), 1, rnd(1)), 2.2, 1, 5, s.fire > 0 ? [2.6, 1, 0.2] : [0.2, 0.2, 0.2], [0.1, 0.1, 0.1]); if (s.onGround && s.speed > 12 && ground(s.pos.x, s.pos.z).kind !== 'runway') for (const e of [1, -1]) this.puffs.add(this.ac.group.localToWorld(V(e * (this.ac.contact[1].x ? Math.abs(this.ac.contact[1].x) : 1.1), 0, -1.6)).setY(s.pos.y - s.h0 + 0.3), V(rnd(1), 1.6, rnd(1)), 0.9, 0.5, 2.8, s.c.floats ? [0.9, 0.95, 1] : [0.42, 0.36, 0.26], s.c.floats ? [0.8, 0.88, 0.92] : [0.5, 0.45, 0.36]); }
    if (s.end && !this.boomed) { this.boomed = true; const w = ground(s.pos.x, s.pos.z).kind === 'water'; this.ac.group.visible = false; this.boom(s.pos, 46, w && s.pos.y < 20); this.lost = true; this.gunOn = false; this.note.t = 0; const b = s.vel.clone().setY(0).normalize().multiplyScalar(-85), p = s.pos.clone().add(b).add(V(b.z * 0.4, 34, -b.x * 0.4)); p.y = Math.max(p.y, height(p.x, p.z) + 12); this.cam.position.copy(p); this.lostA = Math.atan2(p.z - s.pos.z, p.x - s.pos.x) - this.t * 0.25; }
  }
  private camera(dt: number) {
    const s = this.sim, asp = this.cam.aspect, sz = this.ac.size; this.cam.fov = (asp < 1 ? 66 : 54) + clamp(s.speed / 500) * 8; this.cam.updateProjectionMatrix();
    if (this.lost) { const a = this.lostA + this.t * 0.25; const p = s.pos.clone().add(V(Math.cos(a) * 92, 36, Math.sin(a) * 92)); p.y = Math.max(p.y, height(p.x, p.z) + 6); this.cam.position.lerp(p, 1 - Math.exp(-dt * 2)); this.cam.up.set(0, 1, 0); this.cam.lookAt(s.pos); return; }
    const want = s.onGround ? new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.heading) : s.q; this.camQ.slerp(want, 1 - Math.exp(-dt * (s.onGround ? 4 : 5.2)));
    const th = Math.tan((this.cam.fov * Math.PI) / 360), d = Math.max(sz.len * 1.5, (sz.span * (asp < 1 ? 0.68 : 0.56)) / (th * asp)) + 2, j = s.shake * 0.16;
    this.cam.position.copy(s.pos).add(V(rnd(j), sz.height * 0.62 + d * 0.13 + rnd(j), -d * (1 + clamp(s.power - 0.5) * 0.08)).applyQuaternion(this.camQ)); const gy = Math.max(0, height(this.cam.position.x, this.cam.position.z)) + 1.2; if (this.cam.position.y < gy) this.cam.position.y = gy;
    this.cam.quaternion.copy(this.camQ).multiply(FLIP);
  }
  draw(w: number, h: number) {
    const a = w / h; if (Math.abs(a - this.cam.aspect) > 1e-4 || !this.cam.view) { this.cam.aspect = a; this.cam.setViewOffset(w, h, a < 1 ? w * 0.07 : 0, h * (a < 1 ? 0.085 : 0.03), w, h); } // lift the plane clear of the thumbs
     this.r.shadowMap.needsUpdate = !this.mobile; this.r.render(this.scene, this.cam);
  }
  /** Screen position of a world point, or null behind the camera. */
  project(p: THREE.Vector3, w: number, h: number) { const q = p.clone().project(this.cam); return q.z > 1 || q.z < -1 ? null : { x: ((q.x + 1) / 2) * w, y: ((1 - q.y) / 2) * h }; }
  aim(dist = 900) { return this.fwd().multiplyScalar(dist).add(this.sim.pos); }
  get marks() { return this.targets.filter((t) => t.dead <= 0).map((t) => ({ t, d: t.pos.distanceTo(this.sim.pos) })); }
  /** Which kind of target suits what is loaded. */
  get want(): 'air' | 'ground' | 'any' { const t = this.types[this.pick], m = t && STORE[t.key]!.mode; return !t ? 'any' : m === 'air' ? 'air' : m === 'drop' ? 'any' : 'ground'; }
  /** Where to point the guns so the rounds arrive with the target. */
  lead(t: Target) { const g = GUN[this.gunKind()]!, d = this.range(t), k = d / g.v; return t.pos.clone().addScaledVector(t.vel.clone().sub(this.sim.vel), k).add(V(0, 0.5 * G * k * k - 0.004 * d, 0)); }
  range(t: Target) { return t.pos.distanceTo(this.sim.pos); }
  dispose() { this.land.dispose(); this.ac.dispose(); this.env.dispose(); this.rocketG.dispose(); this.scene.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); }); }
}
const FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0, 0)));
