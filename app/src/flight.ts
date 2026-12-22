// Flight test: puts the plane you built on the runway, with targets to shoot at and a HUD.
import { PERF, type Foe } from './foes';
import * as THREE from 'three';
import { V, ball, bar, box, merge, revolve, smooth, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import { normalise, type Aircraft, hanging } from './modular';
import { has } from './points';
import { DETAIL, STORE_KG, type StoreKey } from './parts';
import { ease, rig, stance } from './rig';
import { analyse } from './systems';
import { bases, SITE, warBases, type Base, type Site } from './bases';
import { FARP, FARP2, FIELD, Land, PAD, RUN, SHIP, STRIPS, ground, height, shipAt, wire } from './land';
import { normalisePatrol, patrolStats } from './patrol';
import { STRING, bomberStats, ghostly, normaliseBomber } from './bomber';
import { Cab } from './cab';
import { Mirrors } from './mirrors';
import { Friends, copyOf } from './wing';
import { War, type Sam } from './war';
import { Boat } from './boat';
import { Damage, SAYS } from './damage';
import { BASE, Guards } from './guard';
import { DECK, THICK, eyes, wx, type When } from './weather';
import { Sortie, type Job } from './missions';
import { front, keep, sail } from './front';
import { career } from './career';
import { SEEK, burning, plume, type Plume } from './exhaust';
import { Sim, craftFrom, craftFromBomber, craftFromDelivery, craftFromPatrol, launchMax, type Input } from './sim';
import { FLEET, type Spec } from './specs';
import { far, fpm, knots } from './units';

export type Start = 'takeoff' | 'air' | 'approach';
export type { Site } from './bases';
export interface Tanker { o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; heading: number; speed: number; t: number; /** taking fuel */ link: boolean; /** flying itself to the hose */ join: boolean; leaving: boolean; tug: number; hose: THREE.Line; cone: THREE.Object3D; tip: THREE.Vector3 }
type Kind = 'air' | 'ground';
export interface Target { o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; r: number; hp: number; max: number; kind: Kind; name: string; dead: number; seed: number; /** seconds left of running from you */ alert: number; bank: number; /** coming after you */ job: boolean; /** one of your wingmen or drones, for enemies to go after */ mate?: boolean; /** went after a wingman, and comes back for you after */ back?: boolean; /** seconds to its next burst, below zero while firing */ gun: number; /** has a radar that can be heard and homed on */ emit?: boolean; /** hidden until found: its name in the saved map */ site?: string; found?: boolean; sam?: Sam; /** under water */ deep?: boolean; /** a ship */ sea?: boolean; /** how bright it looks to a heat-seeker: 1 an ordinary jet */ hot?: number; /** followed you to the guns: 0 turned back, 1 came on anyway */ nerve?: number; /** what kind of fighter, for how it flies */ type?: Foe; /** in a fight: chasing, breaking hard, or running to get its speed back */ mode?: 'chase' | 'break' | 'extend'; modeT?: number; /** which way it breaks */ side?: number; /** seconds you have sat on its tail, and whether it has seen you there */ tailT?: number; saw?: boolean; /** won't come after you again before this time */ shy?: number; /** its own top speed, m/s. Without one it keeps up with whatever you fly */ top?: number; /** flies itself: a raider on its way in */ plan?: (dt: number) => void; /** where a fighter circles until it has somebody to chase */ post?: { x: number; y: number; z: number; R: number }; /** one of ours it goes for instead of you */ prey?: Target; /** 1 ordinary, 1.5 an ace */ skill?: number; /** one of ours */ ward?: boolean }
interface Shot { key: StoreKey | 'rocket'; o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; target: Target | null; life: number; /** dropped by the crew on this */ goal?: Target; /** fired at you */ foe?: boolean; /** fired by a friend, and how hard it can turn, g */ by?: unknown; pull?: number; /** the missile site steering it */ site?: Target; /** the ship's guns have had their go */ tried?: boolean; /** a raider's bomb on its way down */ lob?: boolean }
const STORE: Partial<Record<StoreKey, { label: string; mode: 'air' | 'lock' | 'fall' | 'rocket' | 'drop' | 'shoot' | 'buoy' | 'crate'; /** only homes on radars */ emit?: boolean; /** only homes on ships */ sea?: boolean; /** has a rocket motor */ motor?: boolean; range?: number; cone?: number; time?: number; blast?: number }>> = {
  heat: { label: 'Heat', mode: 'air', range: 3800, cone: 0.42, time: 0.7, blast: 16 }, radar: { label: 'Radar', mode: 'air', range: 9000, cone: 0.5, time: 1.1, blast: 18 }, long: { label: 'Long', mode: 'air', range: 16000, cone: 0.55, time: 1.5, blast: 22 },
  iron: { label: 'Bombs', mode: 'fall', blast: 62 }, guided: { label: 'Laser', mode: 'lock', range: 7000, cone: 0.65, time: 0.7, blast: 55 }, glide: { label: 'Glide', mode: 'lock', range: 14000, cone: 0.7, time: 0.8, blast: 40 }, rockets: { label: 'Rockets', mode: 'rocket', blast: 20 }, tank: { label: 'Tanks', mode: 'drop', blast: 14 },
  arm: { label: 'Anti-radar', mode: 'lock', emit: true, motor: true, range: 15000, cone: 0.9, time: 0.9, blast: 34 }, ship: { label: 'Anti-ship', mode: 'lock', sea: true, motor: true, range: 18000, cone: 0.9, time: 1, blast: 34 }, torp: { label: 'Torpedo', mode: 'fall', blast: 20 }, camera: { label: 'Photo', mode: 'shoot' }, buoy: { label: 'Buoy', mode: 'buoy' }, crate: { label: 'Crate', mode: 'crate' },
};
const GUN = { none: null, mg: { rate: 22, dmg: 1, spread: 0.004, v: 820 }, cannon: { rate: 12, dmg: 3, spread: 0.003, v: 880 }, rotary: { rate: 34, dmg: 2, spread: 0.0045, v: 1000 } };
const G = 9.81, lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** How far over a hilltop they need to see, m. */ const MASK = 110;
/** One ring buffer of soft puffs for fire, smoke, dust and trails. Motion runs on the GPU. */
class Puffs {
  pts: THREE.Points; private i = 0; private n: number; private u = { uT: { value: 0 }, uS: { value: 1 }, uL: { value: 1 } }; private A: Record<string, THREE.BufferAttribute> = {};
  constructor(n: number) {
    this.n = n; const g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['v', 3], ['a', 4], ['c', 3], ['d', 3], ['o', 1]] as const) { const b = new THREE.BufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.A[k] = b; }
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute vec3 v,c,d; attribute vec4 a; attribute float o; uniform float uT,uS,uL; varying float vA; varying vec3 vC; void main(){ float t=uT-a.x, k=t/a.y; vA=k<0.||k>1.?0.:(1.-k)*min(1.,k*40.+.55)*o; vC=mix(c,d,smoothstep(.0,.45,k)); vC*=mix(uL,1.,smoothstep(1.,1.4,max(vC.r,vC.g))); float dr=1.-exp(-t*1.4); vec3 p=position+v*dr/1.4+vec3(0.,t*1.2*step(.5,a.y),0.); vec4 m=modelViewMatrix*vec4(p,1.); float sz=mix(a.z,a.w,sqrt(clamp(k,0.,1.))), z=max(-m.z,.1); vec4 c0=projectionMatrix*m; m.xyz*=max(.15,1.-sz*.75/z); vec4 c1=projectionMatrix*m; gl_Position=vA<=0.?vec4(2.,2.,2.,1.):vec4(c0.xy/c0.w*c1.w,c1.zw); vA*=smoothstep(sz*.25,sz*.9,z); gl_PointSize=min(500.,uS*sz/z); }', fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC,smoothstep(1.,.15,r)*vA*.85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 6;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, life: number, s0: number, s1: number, c: number[], d: number[], /** 0 to 1 */ solid = 1) {
    const i = this.i; this.i = (i + 1) % this.n; const A = this.A;
    A.position.setXYZ(i, p.x, p.y, p.z); A.v.setXYZ(i, v.x, v.y, v.z); A.a.setXYZW(i, this.u.uT.value, life, s0, s1); A.c.setXYZ(i, c[0], c[1], c[2]); A.d.setXYZ(i, d[0], d[1], d[2]); A.o.setX(i, solid);
    for (const k in A) { const a = A[k]; a.addUpdateRange(i * a.itemSize, a.itemSize); a.needsUpdate = true; }
  }
  /** how bright plain smoke looks; fire glows whatever the light */ set lum(v: number) { this.u.uL.value = v; }
  tick(t: number, scale: number) { this.u.uT.value = t; this.u.uS.value = scale; }
}
const rnd = (s: number) => (Math.random() - 0.5) * 2 * s;

export class Flight {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(58, 1, 0.8, 42000); sim!: Sim; ac!: Aircraft; input: Input = { pitch: 0, roll: 0, throttle: 0, gearDown: true, brake: false, free: true, easy: true, hover: false, dump: false };
  paused = false; mode: Start = 'takeoff'; hits = 0; note = { text: '', t: 0 }; gunOn = false; ammo = 0;
  /** weapon types still on the racks, and which one the button fires */ types: { key: StoreKey; left: number }[] = []; pick = 0; lock: { t: Target | null; k: number } = { t: null, k: 0 };
  site: Site = 'field'; /** vertical planes: take a short run instead of going straight up */ dash = false; inside = false; tanker: Tanker | null = null; /** targets you know about, most pressing first */ seen: { t: Target; d: number; rank: number; /** how you know: your radar, your eyes, the camera, infrared, the datalink, or it was found before */ by?: 'radar' | 'eyes' | 'tcs' | 'irst' | 'link' | 'known' }[] = []; /** the radar is switched off: nothing for their warning receivers to hear */ silent = false; private linked = new Set<Target>(); private linkT = 0; private cab: Cab | null = null; /** two small mirrors at the top corners of the cockpit view */ mirrors: Mirrors | null = null; private eye = V(); private hide: THREE.Object3D[] = []; private camR = new THREE.Quaternion(); private pull = 0; private vLast = 0; private motes!: THREE.LineSegments; private moteP: THREE.Vector3[] = []; private call = 6; private told = new Set<Target>(); private limits: { up: number; down: number } | null = null;
  private land: Land; private sun = new THREE.DirectionalLight(0xfff1dc, 3.3); puffs: Puffs; private t = 0; private camQ = new THREE.Quaternion(); private cz = 0; private st = { hook: 0, probe: 0, gear: 0, doors: 0, droop: 0, flap: 0, burn: 0, r: 0, p: 0 };
  // ---- enemies
  /** they only fly about, and never come for you */ calm = false; /** what is left of the plane, percent */ hp = 100; /** seconds left of the hole in their radar cover */ gap = 0; /** flares left */ flares = 0; /** red flash after a hit */ ouch = 0; private grace = 8; private lostT = 0; private nextT = 0; private foeT = 14; private flareT = 0; private laserT = 0; private zap: [THREE.Vector3, THREE.Vector3, number] | null = null; private flak: { p: THREE.Vector3; v: THREE.Vector3; t: number }[] = []; private tracer2!: THREE.LineSegments; awacs!: Target; private ours!: THREE.Object3D; private hint = 22;
  /** time of day and weather */ when: When = { hour: 'day', air: 'clear' }; private hemi = new THREE.HemisphereLight(0xcfe3f2, 0x6a6a4c, 0.55); private lit = -1;
  /** Changes the light, the sky and the cloud. Fine to call while flying. */
  weather(w: When) {
    this.when = { ...w }; this.land.weather(w); const l = this.land.now, pm = new THREE.PMREMGenerator(this.r), es = new THREE.Scene(), sky = this.land.sky.clone(), flr = new THREE.Mesh(new THREE.CircleGeometry(19000, 24).rotateX(-Math.PI / 2).translate(0, -1500, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x66704c).multiplyScalar(l.lum) })); sky.position.set(0, 0, 0); es.add(sky, flr);
    this.env?.dispose(); this.env = pm.fromScene(es, 0, 1, 25000); pm.dispose(); flr.geometry.dispose(); flr.material.dispose(); this.scene.environment = this.env.texture; this.lit = -1; this.lamps(); if (this.sim) this.sim.retune(this.craft());
  }
  private lamps() { const l = this.land.now; if (this.lit === l.lampI + l.vis) return; this.lit = l.lampI + l.vis; this.sun.color.copy(l.lamp); this.sun.intensity = l.lampI; this.hemi.intensity = l.hemi; this.scene.environmentIntensity = l.env; const f = this.scene.fog as THREE.FogExp2; f.color.setRGB(l.hz[0] * 0.76, l.hz[1] * 0.78, l.hz[2] * 0.82); f.density = 0.75 / l.vis * 1.15; this.puffs.lum = Math.max(0.1, l.lum); }
  /** Inside the cloud layer, where nobody can see you. */ get murky() { const y = this.sim.pos.y; return this.when.air !== 'clear' && Math.abs(y - DECK) < THICK; }
  /** Cloud between two points. Radar sees through it; eyes, cameras, lasers and heat-seekers don't. */ veil(a: THREE.Vector3, b: THREE.Vector3) { return this.when.air !== 'clear' && (this.murky || (this.when.air === 'rain' && (a.y - DECK) * (b.y - DECK) < 0)); }
  private me: Target = { o: new THREE.Object3D(), pos: V(), vel: V(), r: 5, hp: 1, max: 1, kind: 'air', name: 'You', dead: 0, seed: 0, alert: 0, bank: 0, job: false, gun: 0 };
  /** whoever flies with you */ friends!: Friends;
  targets: Target[] = []; shots: Shot[] = []; private bullets: { p: THREE.Vector3; v: THREE.Vector3; t: number; dmg?: number }[] = []; private tracer: THREE.LineSegments; private gunT = 0; private muzzle = 0; private salvo = 0; private salvoT = 0; private pods = 0; private bayT = 0; private stores: StoreKey[] = []; private side = 1; private boomed = false; private env!: THREE.WebGLRenderTarget; private trailT = 0; private lost = false; private lostA = 0; private power = 1; private rocketG: THREE.BufferGeometry;
  constructor(private r: THREE.WebGLRenderer, public kit: Kit, private make: (s: Spec) => Aircraft, public spec: Spec, private mobile: boolean, job?: Job, from?: Site, stockId = 'larrikin') {
    this.first = spec;
    sail(!!job); this.land = new Land(kit, mobile, !!job && front.river); this.scene.add(this.land.group);
    this.sun.position.copy(this.land.sunDir).multiplyScalar(60); this.scene.add(this.sun, this.sun.target, this.hemi);
    if (!mobile) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536); const c = this.sun.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 20; c.far = 110; this.sun.shadow.bias = -0.0009; this.sun.shadow.normalBias = 0.04; }
    this.scene.fog = new THREE.FogExp2(0xc3d3da, 0.000075);
    this.puffs = new Puffs(mobile ? 1400 : 2600); this.scene.add(this.puffs.pts); this.guards = new Guards(this, kit, mobile); this.weather(job ? wx.job : wx.free);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(140 * 6), 3).setUsage(THREE.DynamicDrawUsage)); this.tracer = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 1.7, 0.5), transparent: true, opacity: 0.95, fog: false })); this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(62 * 6), 3).setUsage(THREE.DynamicDrawUsage)); this.tracer2 = new THREE.LineSegments(g2, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 0.5, 0.35), transparent: true, opacity: 0.95, fog: false })); this.tracer2.frustumCulled = false; this.scene.add(this.tracer2);
    this.rocketG = merge([solid(tube(0.06, 0.8, -0.8, 8), 'lgrey'), solid(revolve([[1.15, 0], [0.8, 0.06]], 8), 'yellow')]);
    { const g = new THREE.BufferGeometry(), n = mobile ? 34 : 60; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < n; i++) this.moteP.push(V(rnd(70), rnd(45), rnd(110))); this.motes = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, fog: false, depthWrite: false })); this.motes.frustumCulled = false; this.scene.add(this.motes); }
    this.build(); this.populate(); this.friends = new Friends(this, spec.kind === 'modular' ? normalise(spec).mates! : spec.kind === 'bomber' ? normaliseBomber(spec).mates! : spec.kind === 'patrol' ? normalisePatrol(spec).mates! : 'none', () => { DETAIL.lite = true; try { if (spec.kind === 'patrol') return this.make(FLEET.find((q) => q.id === (spec.ops === 'carrier' ? 'seaeagle' : 'brumby'))!.spec); if (spec.kind === 'bomber') return this.make(FLEET.find((q) => q.id === (spec.frame === 'fortress' ? 'larrikin' : ghostly(spec) ? 'nightjar' : 'brumby'))!.spec); const a = this.make(this.spec); a.body.position.copy(this.ac.body.position); return a; } finally { DETAIL.lite = false; } }, this.quiet); this.dash = this.ops === 'vertical' && this.sim.mass / 1000 > this.limits!.up; this.places = job ? warBases(this.spec, this.sim.c) : bases(this.spec, this.sim.c); if (job) { for (const t of this.targets) if (!t.site && !t.deep && t !== this.awacs) t.o.visible = false; this.targets = [this.awacs, ...this.war.sites, this.war.sub]; this.sortie = new Sortie(this, job, stockId); } this.site = this.ops === 'carrier' ? 'ship' : this.ops === 'vertical' && !this.dash ? 'pad' : this.ops === 'rough' ? (['dirt', 'road'] as Site[]).find((q) => this.places.find((b) => b.id === q)?.ok) ?? 'field' : 'field'; if (from && this.places.some((b) => b.id === from && b.ok)) { this.site = from; if (this.ops === 'vertical') this.dash = ['field', 'road'].includes(from) || (from === 'ship' && this.sim.mass / 1000 > this.limits!.up); } this.start('takeoff');
  }

  // ---------------------------------------------------------------- the plane
  private build() {
    if (this.ac) { this.dmg.clear(); this.scene.remove(this.ac.group); this.ac.dispose(); }
    DETAIL.lite = true; try { this.ac = this.make(this.spec); } finally { DETAIL.lite = false; }
    const ac = this.ac, [A, B] = ac.contact, main = Math.abs(A.x - B.x) < 9 && ac.contact[0].z > ac.contact[1].z && this.spec.kind !== 'delivery' && this.ac.gear.some((g) => g.node.name === 'Tail wheel') ? A : B;
    this.cz = main === A ? A.z - 0.35 : B.z + 0.45; const s = stance(ac, this.cz); ac.body.position.set(0, 0, -this.cz);
    if (!this.mobile) ac.group.traverse((o: any) => { if (o.isMesh) o.frustumCulled = false; });
    this.scene.add(ac.group); this.stores = ac.stores.slice(); this.side = 1; this.pods = 0;
    if (!this.sim) this.sim = new Sim(this.craft(), ground, s.height, -s.up); else { this.sim.h0 = s.height; this.sim.sit = -s.up; this.sim.retune(this.craft()); }
    this.sim.wire = wire; this.limits = launchMax(this.sim.c); this.eye.copy(ac.eye).add(ac.body.position); this.hide = []; for (const n of ac.nodes) if (/^(Canopy|Cockpit section|Refuelling probe)/.test(n.g.name) || (this.spec.kind !== 'modular' && /^(Nose section|Hold|Tail section|Cowling|Engine$|Nose gear|Chin|Top turret|Aim pod)/.test(n.g.name))) this.hide.push(n.g); this.look(this.inside); if (!this.mobile) { const c = this.sun.shadow.camera, q = Math.max(13, ac.size.len * 0.62, ac.size.span * 0.58); c.left = c.bottom = -q; c.right = c.top = q; c.updateProjectionMatrix(); }
    this.ammo = { none: 0, mg: 900, cannon: 420, rotary: 700 }[this.gunKind()]; this.count(); this.plume = plume(this.spec); this.cab?.fresh();
  }
  /** everywhere this plane is built for, worked out at take-off weight */ places: Base[] = [];
  /** a spot to set down on rather than a strip to run along */ private get spotty() { return this.ops === 'vertical' && ['pad', 'farp', 'farp2', 'ship'].includes(this.site); }
  private get strip() { return STRIPS[this.site === 'road' || this.site === 'dirt' || this.site === 'river' ? this.site : 'field']; }
  get ops() { const s = this.spec; return s.kind === 'modular' ? normalise(s).ops : s.kind === 'patrol' ? normalisePatrol(s).ops : 'runway'; }
  get canTank() { const s = this.spec; if (this.sortie?.m.dry) return false; return !!this.ac.tip && (s.kind === 'patrol' ? s.probe : s.kind === 'modular' && normalise(s).probe); }
  /** Lowest place on screen where the world can be seen, 0 to 1. */ get floor() { return this.inside && this.cab && !this.lost ? this.cab.edge() : 1; }
  /** The stores display, css px, and whether this cockpit has a head-up display. */ get panel() { return this.inside && this.cab && !this.lost ? { ...this.cab.rect, glass: this.cab.glass, map: this.cab.mapRect, radar: this.aware.set } : null; }
  get time() { return this.t; } get sunDir() { return this.land.sunDir; }
  /** Where to head for a landing. */
  get home() { const c = this.sim.c, z = this.sim.vel.z >= 0 ? -600 : 600; return c.floats ? V(-5200, 2, RUN + z) : this.ops !== 'runway' && this.site === 'ship' ? V(SHIP.x + SHIP.strip, SHIP.y, SHIP.z - (this.ops === 'vertical' ? 18 : 92)) : this.site === 'pad' ? V(PAD.x, FIELD, PAD.z) : this.site === 'farp' ? V(FARP.x, FIELD, FARP.z) : this.site === 'farp2' ? V(FARP2.x, FIELD, FARP2.z) : this.site === 'field' ? V(0, FIELD + 2, RUN + z) : V(this.strip.x, FIELD + 2, z < 0 ? this.strip.z0 + 150 : this.strip.z1 - 150); }
  get homeName() { return this.sim.c.floats ? 'Bay' : this.ops !== 'runway' && this.site === 'ship' ? 'Ship' : SITE[this.site === 'ship' ? 'field' : this.site]; }
  /** tonnes over what the ship or the engine can take for a landing; 0 when fine or when it doesn't matter */
  get tooHeavy() { return this.limits && (this.site === 'ship' || this.spotty) ? Math.max(0, this.sim.mass / 1000 - this.limits.down) : 0; }
  /** What radar and crew let you know about: how far, how wide, and how many targets you can follow at once. */
  get aware() {
    const s = this.spec, off = this.silent; if (s.kind === 'bomber') return { radar: off ? 0 : 2, set: 2, range: 12000, cone: 0.85, tracks: 6, round: true, crew: 'two' as const, irst: 0, tcs: 0, link: false }; if (s.kind === 'patrol') { const r = s.role === 'radar' ? 3 : 2; return { radar: off ? 0 : r, set: r, range: patrolStats(s).see * 1000, cone: 1.1, tracks: s.role === 'radar' ? 8 : 4, round: true, crew: 'two' as const, irst: 0, tcs: 0, link: false }; }
    const m = s.kind === 'modular' ? normalise(s) : null, r = m && !this.dmg.faults.has('radar') ? Math.max(0, m.radar - (this.power > 1.6 ? 1 : 0)) : 0, two = m?.crew === 'two', cpu = m?.crew === 'computer';
    const se = m?.sensor ?? 'none', hi = m?.stage === 3, cam = se === 'camera' || se === 'both', ir = se === 'irst' || se === 'both';
    return { radar: this.silent ? 0 : r, set: r, range: [4000, 7000, 12000, 20000][r], cone: [0.6, 0.6, 0.85, 1.1][r], tracks: two ? 6 : cpu ? 4 : Math.max(1, ir || m?.link ? 2 : 1), round: r > 0 && (r === 3 || cpu || two), crew: two ? ('two' as const) : cpu ? ('computer' as const) : ('solo' as const), irst: ir ? (hi ? 15000 : 10000) : 0, tcs: cam ? (hi ? 20000 : 14000) : 0, link: !!m?.link };
  }
  /** Cockpit or chase view. */
  look(inside: boolean) { this.inside = inside; this.hide.forEach((g) => (g.visible = !inside)); if (inside && !this.mirrors) this.mirrors = new Mirrors(); if (inside && !this.cab) this.cab = new Cab(this.env.texture, this.spec); this.cam.near = inside ? 0.45 : 0.8; this.framed = false; }
  /** false when the picture has to be laid out again */ private framed = false;
  private gunKind() { const s = this.spec; if (s.kind !== 'modular') return 'none'; const m = normalise(s); return m.gun === 'none' && has(m.pts, 'gunpod') ? 'rotary' : m.gun; }
  get armed() { return this.hasGun || this.types.length > 0; }
  get hasGun() { return this.gunKind() !== 'none' && this.ac.muzzles.length > 0; }
  /** how far off enemies notice you, m, and whether any have */ spot = 12000; spotted = false; private sw = 0; private swSet = 0; private swV = 0;
  /** Holes and broken systems. */ dmg = new Damage(); /** two engines or more, so one can fail */ get twin() { const s = this.spec; return s.kind === 'modular' ? ['tail2', 'apart', 'stack', 'boom', 'wing', 'dorsal', 'pushpull'].includes(normalise(s).loc) : s.kind === 'delivery' ? s.frame !== 'hopper' : !(s.kind === 'patrol' && s.frame === 'soar'); }
  private craft() { const c = this.dmg.apply(this.whole(), this.twin); return this.when.air === 'rain' ? { ...c, wet: true } : c; }
  private whole() { const s0 = this.spec; const fixed = this.ac.fixedGear; if (s0.kind === 'delivery') return { ...craftFromDelivery(s0), fixed }; if (s0.kind === 'patrol') { this.spot = patrolStats(s0).spot * 1000; return craftFromPatrol(s0, this.ac.rack.filter((q) => !q.node.g.userData.gone).length); } if (s0.kind === 'bomber') { this.spot = bomberStats(s0).spot * 1000; return craftFromBomber(s0, this.ac.rack.filter((q) => !q.node.g.userData.gone).length, this.ac.swing.length ? (this.swSet = this.sw) : 0); } const s = s0.wing === 'swing' ? { ...s0, sweep: (this.swSet = this.sw) } : s0, on = hanging(this.ac), r = analyse(s, this.stores, on.wing, true, this.ac.rack.filter((q) => q.out && !q.node.g.userData.gone).length, on.lean); this.power = r.power; this.spot = r.spot * 1000; this.st.droop = clamp((r.wing - 0.7) * 1.5); return { ...craftFrom(r, normalise(s).engine === 'prop'), fixed }; }
  private count() { const m = new Map<StoreKey, number>(); for (const r of this.ac.rack) if (!r.node.g.userData.gone && STORE[r.key]) m.set(r.key, (m.get(r.key) ?? 0) + (r.key === 'rockets' ? 1 : 1)); const was = this.types[this.pick]?.key; const role = this.spec.kind === 'patrol' ? this.spec.role : ''; if (role === 'camera' || this.ac.rack.some((r) => r.key === 'campod' && !r.node.g.userData.gone)) m.set('camera', 1); if (this.sortie?.crates) m.set('crate', this.sortie.crates); if (role === 'sub') m.set('buoy', this.war?.stock ?? 1); this.types = (['crate', 'camera', 'buoy', 'torp', 'heat', 'radar', 'long', 'arm', 'ship', 'guided', 'glide', 'iron', 'rockets', 'tank'] as StoreKey[]).filter((k) => m.has(k)).map((key) => ({ key, left: m.get(key)! })); this.pick = Math.max(0, this.types.findIndex((t) => t.key === was)); if (this.types[this.pick]?.key !== was) this.autoMfd(); }
  label(i = this.pick) { const t = this.types[i]; return t ? { name: STORE[t.key]!.label, left: t.key === 'rockets' ? t.left * 4 - this.pods : t.left } : null; }
  swap() { if (this.types.length) { this.pick = (this.pick + 1) % this.types.length; this.lock = { t: null, k: 0 }; this.autoMfd(); } }
  /** What the radar screen shows: a north-up map, the air picture, or the ground with its radars. Tapping it steps round; picking a weapon sets it to suit. */ mfd: 'map' | 'air' | 'gnd' = 'air';
  /** Radar off, or back on. */ radarOff() { if (!this.aware.set) return; this.silent = !this.silent; const A = this.aware; this.say(this.silent ? `Radar off. ${A.link && A.irst ? 'Infrared and the datalink only' : A.link ? 'Datalink only' : A.irst ? 'Infrared only' : 'Eyes only'}` : 'Radar on', 2); }
  mfdNext() { if (this.aware.set) this.mfd = ({ map: 'air', air: 'gnd', gnd: 'map' } as const)[this.mfd]; }
  private autoMfd() { const w = this.want; if (this.types.length) this.mfd = w === 'air' ? 'air' : w === 'ground' ? 'gnd' : this.mfd; }

  start(m: Start) {
    const hurt = this.dmg.faults.size > 0; this.dmg.clear(); for (const w of this.wrecks) this.scene.remove(w.o); this.wrecks = []; if (this.ac.rack.some((r) => r.node.g.userData.gone)) this.build(); else if (hurt) this.sim.retune(this.craft());
    this.spread = 0; if (this.ac.swing.length && (this.sw || this.swSet)) { this.sw = this.swV = 0; this.sim.retune(this.craft()); } // swing wings start spread, so speeds worked out below are for the wing it will fly with
    const s = this.sim, c = s.c, i = this.input, wet = c.floats, x = wet ? -5200 : 0, base = wet ? 0 : FIELD, ship = this.site === 'ship' && this.ops !== 'runway', vert = this.ops === 'vertical'; this.mode = m; this.boomed = false; this.ac.group.visible = true; this.paused = false; this.dismiss(true); this.chosen = null; this.run = null; this.beam = null; i.dump = false; i.hover = false; this.told.clear(); this.call = 7;
    s.place(0, 0, 900, 0, 100); const spot = ship ? V(SHIP.x + SHIP.strip, SHIP.y, SHIP.z - 18) : this.site === 'pad' ? V(PAD.x, FIELD, PAD.z) : this.site === 'farp' ? V(FARP.x, FIELD, FARP.z) : this.site === 'farp2' ? V(FARP2.x, FIELD, FARP2.z) : V(0, FIELD, RUN - 600), settle = vert && this.spotty, way = this.strip, short = way !== STRIPS.field;
    if (m === 'takeoff') {
      i.throttle = 0; i.gearDown = true; s.gear = 0; s.power = 0;
      if (ship && !vert) { s.place(SHIP.x + SHIP.cat, SHIP.z + SHIP.catZ - 2, null, 0, 0); s.cat = { t: 0, d: 0 }; this.spread = this.ac.fold.length || this.ac.swing.length ? 1.2 : 0; s.hold = this.spread > 0; if (s.hold) this.say('Spreading the wings', 6); else this.ready(); }
      else if (vert && this.dash) { if (ship) s.place(SHIP.x + SHIP.strip, SHIP.z + 4, null, 0, 0); else s.place(way.x, short ? way.z0 + 14 : RUN - 790, null, 0, 0); this.say('Full throttle. It lifts off by itself', 6); }
      else if (vert) { s.place(spot.x, spot.z, null, 0, 0); i.hover = true; s.jet = 1; this.say('Throttle past halfway to lift off', 6); }
      else { s.place(wet ? x : way.x, short ? way.z0 + 14 : RUN - 790, null, 0, 0); this.say(this.mobile ? 'Slide the throttle up' : 'Throttle up with W'); }
    } else if (m === 'air') { const cruise = Math.min(c.vMax * 0.62, c.vLimit * 0.72, c.thin ? 700 : 230), vs = s.stall(0), big = this.spec.kind === 'bomber' ? this.spec.frame : null, high = this.spec.kind === 'patrol' && this.spec.frame === 'needle'; s.place(x, big ? { fortress: -3600, strato: -6800, dart: -6400, facet: -4600, wing: -5800 }[big] : high ? -9500 : -2600, base + (high ? 6200 : big ? { fortress: 1000, strato: 1700, dart: 600, facet: 900, wing: 1500 }[big] : 520), 0, Math.max(cruise, vs * 1.6)); i.throttle = 0.65; i.gearDown = false; s.gear = 1; s.power = 0.65; this.say(this.armed ? 'Targets ahead' : 'You have control'); }
    else {
      const down = ship || settle ? this.limits : null, fuel = down ? clamp((down.down * 970 - c.dry) / c.fuelKg, 0.15, c.fuel0) : c.fuel0; s.place(0, 0, 900, 0, 100, fuel); i.gearDown = true;
      if (settle) { const v = s.stall(1) * 1.75; s.place(spot.x, spot.z - 1500, spot.y + s.h0 + 85, 0, v, fuel); i.throttle = s.trim(v, 0); this.say('Tap Hover to slow down, then settle onto the spot', 7); }
      else { const k = ship ? 0.06 : 0.0524, v = ship ? s.stall(1) * 1.24 : s.stall(0) * 1.3, z = ship ? SHIP.z - 86 : short ? way.z0 + 150 : RUN - 600, D = ship ? 3300 : 3700, th = s.trim(v, -k); s.place(ship ? SHIP.x + SHIP.strip : wet ? x : way.x, z - D, (ship ? SHIP.y : base) + s.h0 + D * Math.tan(k), 0, v, fuel); s.vel.y = -v * k; s.q.setFromUnitVectors(V(0, 0, 1), s.vel.clone().normalize()); i.throttle = th; this.say(wet ? 'Ease down onto the bay' : ship ? this.boat.hint : 'Two red, two white lights: on the right path', 6); }
      s.gear = 0; s.flap = 1; s.power = i.throttle;
    }
    this.st.gear = s.gear; this.st.hook = 0; this.camQ.copy(s.q); this.camR.copy(s.q); this.vLast = s.speed; this.pull = 0; this.shots.forEach((q) => this.scene.remove(q.o)); this.shots = []; this.bullets = []; this.lock = { t: null, k: 0 }; this.salvo = 0; this.hits = 0; for (const t of this.targets) { t.dead = 0; t.hp = t.max; t.o.visible = true; }
    if (this.sortie) { if (front.blind > 0) { this.awacs.dead = 1e9; this.awacs.o.visible = false; } if (m === 'air') { const h = this.home, k = ship ? 1 : 0; s.place(h.x, (ship ? SHIP.z : this.site === 'field' ? RUN : h.z) + (k ? 400 : 300), Math.max(base, 0) + 520, 0, Math.max(Math.min(c.vMax * 0.62, c.vLimit * 0.72, 230), s.stall(0) * 1.6)); } if (this.sortie.m.fuel) s.fuel = Math.min(s.fuel, this.sortie.m.fuel); this.hello = m === 'air'; }
    this.friends.reset(m === 'air'); this.silent = false; this.linkT = 0; this.boat.reset(); this.more = 0; this.hp = 100; this.ouch = 0; this.grace = m === 'air' ? 6 : 10; this.lostT = 9; this.glimpse = 0; this.spotted = false; this.nextT = 0; this.foeT = 16; this.hint = 22; this.flak = []; this.flares = this.spec.kind !== 'delivery' && this.spec.flares ? 8 : 0; for (const t of this.targets) t.job = false; this.war.reset(); this.spent = {}; this.soon = []; this.guards.reset(); if (this.sortie) { this.sortie.begin(); if (this.hello) this.say(`${this.sortie.m.name}. ${this.sortie.line}`, 5); } this.count(); this.lost = false; this.refresh(); this.scan();
  }
  /** Wings stowed for the crowded deck: above 1 they wait a moment, then 1 to 0 as they spread. */ private spread = 0;
  private ready() { this.say(this.mobile ? 'Full throttle to launch' : 'Hold W for full throttle and launch', 6); }
  /** Nozzles down to hover, or aft to fly away. */
  toggleHover() {
    const s = this.sim, i = this.input; if (this.ops !== 'vertical' || s.end) return;
    if (!i.hover && !s.onGround && s.speed > s.stall(1) * 2.3) { this.say(`Slow to ${knots(s.stall(1) * 2.2 * 3.6)} kt first`, 3); return; }
    i.hover = !i.hover; if (s.onGround) { this.say(i.hover ? 'Nozzles down' : 'Nozzles back, for a short run', 3); return; } if (i.hover) { i.throttle = 0.5; i.gearDown = true; this.say('Throttle middle holds height. Push the stick to move', 5); } else { i.throttle = 0.9; this.say('Nozzles swinging back', 2.5); }
  }
  say(text: string, t = 4) { this.note = { text, t }; }

  // ---------------------------------------------------------------- things to shoot
  private populate() {
    const mk = (parts: [PalKey, Geo][]) => { const m = new THREE.Mesh(merge(parts.map(([k, g]) => solid(g, k))), this.kit.solidMat); this.scene.add(m); return m; };
    const add = (o: THREE.Object3D, p: THREE.Vector3, r: number, hp: number, kind: Kind, name: string) => { o.position.copy(p); this.targets.push({ o, pos: o.position, vel: V(), r, hp, max: hp, kind, name, dead: 0, seed: this.targets.length * 1.7, alert: 0, bank: 0, job: false, gun: 2 + (this.targets.length % 3) }); };
    const drone = (): [PalKey, Geo][] => [['orange', revolve([[4.6, 0], [4, 0.35], [2.5, 0.62], [-3, 0.55], [-4.4, 0.36], [-4.4, 0]], 14)], ['orange', box(9, 0.14, 1.7, V(0, 0, -0.3))], ['white', box(1.6, 0.16, 1.72, V(3.7, 0, -0.3))], ['white', box(1.6, 0.16, 1.72, V(-3.7, 0, -0.3))], ['orange', box(3.4, 0.12, 1, V(0, 0.1, -3.8))], ['white', box(0.14, 1.7, 1.2, V(0, 0.9, -3.8))], ['burnt', revolve([[-4.4, 0.34], [-4.8, 0.3], [-4.8, 0]], 12)]];
    for (let i = 0; i < 7; i++) add(mk(drone()), V(0, 500, 3000), 6.5, 5, 'air', 'Drone');
    // a big jet with a radar dish on its back: one of theirs, and one of ours
    const eye = (body: PalKey, mark: PalKey): THREE.Object3D => { const W = (q: number): Geo => { const a = new THREE.BufferGeometry(), P = [[0, 6], [q * 20, -5], [q * 20, -7.4], [0, -1]], v: number[] = []; for (const t of [[0, 1, 2], [0, 2, 3]]) for (const up of [0.35, -0.2]) { const o = (up > 0) === q > 0 ? [t[0], t[2], t[1]] : t; for (const k of o) v.push(P[k][0], up - 0.3 + Math.abs(P[k][0]) * 0.07, P[k][1]); } a.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); a.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); a.setIndex([...Array(v.length / 3).keys()]); a.computeVertexNormals(); return a; };
      const q: [PalKey, Geo][] = [[body, revolve([[19, 0], [18.2, 1], [16, 1.9], [12, 2.2], [-8, 2.2], [-16, 1.1], [-19, 0.2]], 18)], ['visor', box(2.2, 0.7, 1.2, V(0, 1.2, 16.6), [0.5, 0, 0])], [mark, revolve([[-10.4, 2.06], [-11.6, 1.88]], 18).scale(1.03, 1.03, 1)], [body, W(1)], [body, W(-1)], [body, box(13, 0.25, 2.6, V(0, 0.9, -16.6))], [body, box(0.35, 6, 3.4, V(0, 4, -16), [-0.35, 0, 0])], [mark, box(0.37, 1.3, 2.9, V(0, 6.4, -16.9), [-0.35, 0, 0])], ['dark', box(0.4, 4, 1, V(1.6, 4, -3.4), [0, 0, 0.35])], ['dark', box(0.4, 4, 1, V(-1.6, 4, -3.4), [0, 0, -0.35])]];
      for (const x of [7, 12.5, -7, -12.5]) q.push(['lgrey', revolve([[2.2, 0.75], [1.6, 1.05], [-1.2, 0.9], [-2.6, 0.45]], 12).translate(x, -0.9 + Math.abs(x) * 0.06, 4.4 - Math.abs(x) * 0.55)]);
      const o = mk(q), d = new THREE.Mesh(merge([solid(revolve([[0.75, 0], [0.6, 4.2], [0, 5.2], [-0.6, 4.2], [-0.75, 0]], 26).rotateX(-Math.PI / 2), 'dark'), solid(box(9.6, 0.35, 1.3, V(0, 0.75, 0)), mark)]), this.kit.solidMat); d.position.set(0, 6.3, -3.4); d.name = 'dish'; o.add(d); return o; };
    add(eye('grey', 'red'), V(900, 2100, 8600), 17, 30, 'air', 'AWACS'); this.awacs = this.targets[this.targets.length - 1]; this.ours = eye('white', 'yellow');
    const truck = (): [PalKey, Geo][] => [['olive', box(2.4, 1.9, 4.6, V(0, 2.1, -0.9))], ['olive', box(2.3, 1.5, 1.7, V(0, 1.75, 2.5))], ['visor', box(2.1, 0.7, 0.1, V(0, 2, 3.36))], ['tyre', box(2.6, 0.95, 6.2, V(0, 0.5, 0.1))]];
    const tank = (): [PalKey, Geo][] => [['tan', box(3.3, 1.1, 6.6, V(0, 1.1, 0))], ['tyre', box(3.8, 0.9, 6.8, V(0, 0.5, 0))], ['tan', box(2.4, 0.9, 3, V(0, 2.05, -0.3))], ['dark', bar(V(0, 2.1, 1), V(0, 2.3, 5.6), 0.12, 8)]];
    const fuel = (): [PalKey, Geo][] => [['white', revolve([[5, 0], [5, 5], [-5, 5], [-5, 0]], 20).rotateX(-Math.PI / 2).translate(0, 5, 0)], ['red', revolve([[0.5, 5.05], [-0.5, 5.05]], 20).rotateX(-Math.PI / 2).translate(0, 7, 0)]];
    const dish = (): [PalKey, Geo][] => [['lgrey', box(5, 3, 5, V(0, 1.5, 0))], ['dark', bar(V(0, 3, 0), V(0, 6, 0), 0.4, 8)], ['white', revolve([[1.4, 3.6], [0.3, 2], [0, 0.1]], 18).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.4).setPosition(0, 7, 0))]];
    const G0 = (x: number, z: number, o: THREE.Object3D, r: number, hp: number, n: string) => add(o, V(x, Math.max(0, height(x, z)), z), r, hp, 'ground', n);
    for (let i = 0; i < 5; i++) G0(-60 + i * 22, 3300 + i * 7, mk(truck()), 4.5, 3, 'Truck'); for (let i = 0; i < 4; i++) G0(110 + (i % 2) * 34, 4100 + i * 26, mk(tank()), 5, 12, 'Tank');
    for (let i = 0; i < 3; i++) G0(-190 + i * 16, 4700, mk(fuel()), 8, 8, 'Fuel'); G0(40, 5200, mk(dish()), 7, 8, 'Radar'); G0(-230, 3700, mk(dish()), 7, 8, 'Radar');
    for (const t of this.targets) if (t.name === 'Radar') t.emit = true; this.war = new War(this); this.war.place((parts, at, r, hp, n) => { add(mk(parts), at, r, hp, 'ground', n); return this.targets[this.targets.length - 1]; });
    // aiming circle on the range
    const ring = new THREE.Mesh(new THREE.RingGeometry(26, 29, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9e4d4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); ring.position.set(0, FIELD + 0.4, 3900); this.scene.add(ring); this.moveTargets(0);
  }
  private moveTargets(dt: number) {
    let i = 0;
    for (const t of this.targets) {
      if (t.dead > 0) { t.dead -= dt; if (t.kind === 'ground' && (t.dead < 900 || t.dead > 1e9 - 90) && Math.random() < dt * 5) this.puffs.add(t.pos.clone().add(V(rnd(2), 2, rnd(2))), V(rnd(2) + 3, 9, rnd(2)), 5, 4, 22, [0.09, 0.085, 0.08], [0.2, 0.2, 0.2]); if (t.dead <= 0) { t.hp = t.max; t.o.visible = true; } }
      if (t.plan || t.dead > 900) { if (t === this.awacs) t.o.visible = false; continue; }
      if (t === this.awacs) { // wide circles at the back, watching for everyone else
        const a = this.t * 0.062 + 1, R = 2000; t.pos.set(700 + Math.cos(a) * R, 2150, 10600 + Math.sin(a) * R); t.vel.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(R * 0.062); t.o.lookAt(t.pos.clone().add(t.vel)); t.o.rotateZ(0.22); t.o.getObjectByName('dish')!.rotation.y = this.t * 1.1;
      } else if (t.kind === 'air') { // circles on patrol, comes for you when told where you are, and breaks away when you get the drop on it
        const me = this.sim, w = 0.028 + i * 0.004, a = this.t * w + t.seed * 2, R = 1500 + i * 260, at = V(Math.cos(a) * R, 420 + i * 130 + Math.sin(this.t * 0.2 + t.seed) * 50, 5200 + Math.sin(a) * R); if (t.post) at.set(t.post.x + Math.cos(a) * t.post.R, t.post.y + Math.sin(this.t * 0.2 + t.seed) * 60, t.post.z + Math.sin(a) * t.post.R); else if (i > 4) at.set(this.war.home.x + Math.cos(a) * 1900, 700 + i * 60, this.war.home.z + Math.sin(a) * 1900); i++; // the last two guard their carrier
        const to = me.pos.clone().sub(t.pos), d = to.length(), mine = this.fwd().dot(to) < -d * 0.9, threat = !me.end && !me.onGround && t.dead <= 0 && ((this.lock.t === t && this.lock.k >= 1 && d < 3500) || (mine && d < 900) || this.shots.some((q) => q.target === t) || this.friends.list.some((m) => m.goal === t && m.pos.distanceTo(t.pos) < 1500)); t.alert = threat ? (t.job ? 2.2 : 5) : Math.max(0, t.alert - dt); if (!t.post && (!dt || (t.pos.distanceTo(at) > 14000 && d > 9000))) { t.pos.copy(at); t.vel.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(R * w); }
        else {
          if (dt && t.dead <= 0) this.friends.tempt(t, dt);
          const q = !t.job && t.prey && t.prey.dead <= 0 ? t.prey : null, mine2 = q ? q.pos : this.spotted || d < 600 ? me.pos : this.guess, gap = mine2.distanceTo(t.pos), pace = q ? q.vel.length() : me.speed, threat = t.alert > 0 && d < 3500, leaving = !t.job && (t.shy ?? 0) > this.t, run = leaving && d < 3500, hunt = t.job || !!q, top = t.top ? Math.min(t.top, Math.max(110, me.c.vMax * 1.15)) : clamp(me.c.vMax * 0.96, 95, 300), my = (q ? q.vel : me.vel).clone(), tail = my.clone().normalize();
          if (threat && !hunt && !leaving && d < 2500) t.job = true; // take a shot at a patrol and it fights back
          if ((hunt || threat) && !leaving) this.dogfight(t, dt, q, mine2, gap, top, my, threat, d); else { t.mode = undefined;
          const aim = hunt ? (gap > 1300 ? mine2.clone().addScaledVector(my, clamp(gap / (top + my.length()), 0, 7)) : mine2.clone().addScaledVector(tail, gap > 420 ? 0 : -230).addScaledVector(my, clamp(gap / 900))).sub(t.pos) : null;
          const want = run ? to.clone().negate().setY(0).normalize().add(V(Math.cos(this.t * 0.75 + t.seed), 0, Math.sin(this.t * 0.75 + t.seed)).multiplyScalar(0.9)) : aim ?? at.clone().sub(t.pos).multiplyScalar(0.004).add(V(-Math.sin(a), 0, Math.cos(a)));
          const sp = run ? Math.min(top, 150) : hunt ? (gap > 1300 ? top : clamp(pace * 1.02 + (gap - 380) * 0.07, 62, top)) : clamp(45 + t.pos.distanceTo(at) * 0.05, 45, 130), yw = Math.atan2(t.vel.x, t.vel.z), lim = (hunt ? 0.46 : run ? 0.4 : 0.34) * (t.skill ?? 1), acc = hunt ? 34 : 18;
          let turn = Math.atan2(want.x, want.z) - yw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); const rate = clamp(turn * (hunt ? 1.5 : 0.9), -lim, lim), h = yw + rate * dt, v0 = Math.hypot(t.vel.x, t.vel.z), v = v0 + clamp(sp - v0, -acc * dt, acc * dt), floor = Math.max(0, height(t.pos.x, t.pos.z), height(t.pos.x + t.vel.x * 4, t.pos.z + t.vel.z * 4)) + (hunt ? 70 : 160), y = hunt ? mine2.y + (gap < 90 ? 60 : 0) + Math.sin(t.seed * 9) * Math.min(60, gap * 0.05) : at.y + (run ? Math.sin(this.t * 0.8 + t.seed) * 160 : 0), vy = clamp((Math.max(y, floor) - t.pos.y) * (hunt ? 0.6 : 0.3), hunt ? -70 : -14, hunt ? 55 : 16);
          t.vel.set(Math.sin(h) * v, t.vel.y + clamp(vy - t.vel.y, -40 * dt, 40 * dt), Math.cos(h) * v); t.pos.addScaledVector(t.vel, dt); t.bank += (clamp(-rate * 2.6, -1.1, 1.1) - t.bank) * Math.min(1, dt * 3);
          if (hunt && q) this.maul(t, q, dt, gap); else if (hunt) this.shootAt(t, dt, d); }
        }
        t.o.lookAt(t.pos.clone().add(t.vel)); t.o.rotateZ(-t.bank); if (t.hp < t.max * 0.6 && t.dead <= 0 && Math.random() < dt * 25) this.puffs.add(t.pos.clone(), t.vel.clone().multiplyScalar(0.2), 2.2, 1.2, 6, [0.08, 0.08, 0.08], [0.25, 0.24, 0.23]);
      }
    }
  }
  /** Nobody picks a fight with you here. */
  /** A fighter in a fight, flying on its energy: hard turns cost speed, climbing costs speed, and it can only turn as hard as its speed allows.
   *  It attacks while you are in front of it, breaks into you when you get behind it, and the fast deltas would rather dive away and come back. */
  private dogfight(t: Target, dt: number, q: Target | null, mine2: THREE.Vector3, gap: number, top: number, my: THREE.Vector3, threat: boolean, d: number) {
    const P = PERF[t.type ?? 'drone'], sk = t.skill ?? 1, vc = Math.min(top * 0.95, (t.top ?? top) * P.vc), wi = P.wi * sk, v0 = Math.max(30, t.vel.length()), yw = Math.atan2(t.vel.x, t.vel.z), fwd = V(Math.sin(yw), 0, Math.cos(yw));
    const me = this.sim, toMe = me.pos.clone().sub(t.pos).setY(0), side = Math.sign(fwd.z * toMe.x - fwd.x * toMe.z) || 1, onTail = d < lerp(700, 1500, clamp((sk - 0.85) / 0.35)) && fwd.angleTo(toMe) > 1.75, missile = this.shots.some((m) => m.target === t && !m.foe);
    // it has to see you first: a green pilot is slow to look round, and few look behind and below
    if (onTail) { t.tailT = (t.tailT ?? 0) + dt; if (!t.saw && t.tailT > 1.5 - sk && Math.random() < dt * sk * (me.pos.y < t.pos.y - 60 ? 0.35 : 1.1)) t.saw = true; } else if ((t.tailT = Math.max(0, (t.tailT ?? 0) - dt * 0.5)) <= 0) t.saw = false;
    const defend = (threat && onTail && !!t.saw) || missile;
    t.modeT = (t.modeT ?? 0) - dt;
    if (defend) {
      if (t.mode !== 'break' && t.mode !== 'extend') { const run = v0 > vc * 1.05 && !missile && Math.random() < { dart: 0.6, swept: 0.1, twin: 0.2, bomber: 0, drone: 0.15 }[t.type ?? 'drone']; t.mode = run ? 'extend' : 'break'; t.modeT = run ? 5 + Math.random() * 3 : 2 + Math.random() * 2; t.side = side; }
      else if (t.mode === 'break' && t.modeT <= 0) { t.modeT = 1.5 + Math.random() * 2; t.side = Math.random() < 0.3 * sk ? -(t.side ?? 1) : side; } // now and then a reversal, otherwise keep turning into you
    } else if (t.mode === 'break' || (t.mode === 'extend' && t.modeT <= 0)) t.mode = 'chase';
    t.mode ??= 'chase';
    const closing = gap < 300 && my.lengthSq() > 1 && fwd.dot(my.clone().setY(0).normalize()) < 0.2; // about to fly past
    if (t.mode === 'chase' && closing && t.type === 'dart' && Math.random() < dt * 1.5) { t.mode = 'extend'; t.modeT = 3 + Math.random() * 3; } // a delta won't turn with you: it runs on and comes back
    const wNow = wi * (v0 < vc ? v0 / vc : vc / v0), sus = Math.min(wNow, wi * Math.sqrt(Math.max(0, P.A * (1 - (v0 / top) ** 2)) / P.B)), keep = lerp(sus, wNow, clamp((v0 - vc * 0.72) / (vc * 0.3))); // pulls its hardest only while it has the speed to spare
    let rate: number, sp: number, ty: number;
    if (t.mode === 'break') { rate = (t.side ?? side) * (v0 > vc * 0.7 ? wNow : keep); sp = top; ty = t.pos.y - 10; }
    else if (t.mode === 'extend') { const away = fwd.clone().addScaledVector(toMe.normalize(), -0.6); let e = Math.atan2(away.x, away.z) - yw; e = Math.atan2(Math.sin(e), Math.cos(e)); rate = clamp(e * 1.2, -sus, sus); sp = top; ty = t.pos.y + (t.type === 'dart' && t.pos.y > 900 ? -25 : 30); }
    else {
      const tail = my.lengthSq() > 1 ? my.clone().normalize() : fwd, aim = gap > 1300 ? mine2.clone().addScaledVector(my, clamp(gap / (top + my.length()), 0, 7)) : closing || gap < 160 ? mine2.clone().addScaledVector(tail, -180) : mine2.clone().addScaledVector(my, clamp(gap / 760, 0, 1.2));
      aim.sub(t.pos); let e = Math.atan2(aim.x, aim.z) - yw; e = Math.atan2(Math.sin(e), Math.cos(e)); rate = clamp(e * 2, -keep, keep);
      sp = gap > 1300 ? top : clamp(Math.max(vc * 0.85, my.length() + (gap - 380) * 0.07), vc * 0.8, top); ty = mine2.y + (gap < 120 ? 50 : 0) + (gap > 1300 ? Math.sin(t.seed * 9) * 60 : 0);
    }
    const floor = Math.max(0, height(t.pos.x, t.pos.z), height(t.pos.x + t.vel.x * 4, t.pos.z + t.vel.z * 4)) + 70; let up = clamp((Math.max(ty, floor) - t.pos.y) * 0.6, -70, 55); if (v0 < vc * 0.5 && t.pos.y > floor + 30) up = Math.min(up, -12); // too slow to climb: the nose drops
    const vy = t.vel.y + clamp(up - t.vel.y, -30 * dt, 30 * dt), thr = clamp((sp - v0) / 10 + (v0 / top) ** 2, 0, 1), acc = P.A * (thr - (v0 / top) ** 2) - P.B * (rate / wi) ** 2 - (9.8 * vy) / v0;
    const v = clamp(v0 + acc * dt, 35, top * 1.35), vh = Math.sqrt(Math.max(100, v * v - vy * vy)), h = yw + rate * dt; t.vel.set(Math.sin(h) * vh, vy, Math.cos(h) * vh); t.pos.addScaledVector(t.vel, dt);
    t.bank += (-clamp(Math.atan((rate * v) / 9.8), -1.4, 1.4) - t.bank) * Math.min(1, dt * 4);
    if (t.mode !== 'extend' && (t.job || q)) { if (q) this.maul(t, q, dt, gap); else this.shootAt(t, dt, d); }
  }
  /** an enemy fighter is turning with you close by */
  get duel() { const s = this.sim; return this.targets.some((t) => t.kind === 'air' && t.dead <= 0 && t.mode !== undefined && t.pos.distanceTo(s.pos) < 3000); }
  get safe() { const s = this.sim, k = this.tanker; return (this.calm && !this.sortie) || !!s.end || s.onGround || (!this.armed && !this.sortie) || this.grace > 0 || (this.input.gearDown && this.home.distanceTo(s.pos) < 5000) || !!(k && (k.link || k.join)); }
  /** Drones coming for you right now. */ get hunters() { return this.targets.filter((t) => t.job && t.dead <= 0); }
  /** How far off you are noticed at the moment, m. Half as far while they have no radar plane. */ get notice() { return this.spot * (this.silent ? 0.72 : 1) * (this.quiet && this.ac.bay.length && this.st.doors > 0.3 ? 3 : 1) * (this.gap > 0 ? 0.5 : 1) * lerp(1, this.sim.c.low ? 0.09 : 0.13, this.low); }
  /** The same for a missile site's radar, which looks up from the ground and loses less to the clutter. */ get echo() { return this.notice * (lerp(1, this.sim.c.low ? 0.16 : 0.22, this.low) / lerp(1, this.sim.c.low ? 0.09 : 0.13, this.low)); }
  /** Built for stealth. */ private get quiet() { const s = this.spec; return s.kind === 'bomber' ? ghostly(s) : s.kind === 'modular' && s.stealth; }
  /** 1 down in the clutter under 100 m, 0 above 450 m. */ get low() { const s = this.sim; return s.onGround ? 1 : 1 - smooth(100, 450, s.agl()); }
  /** Nothing but air between two points. over: how far clear of a hilltop the line has to pass, m, away from its ends: a plane skimming a ridge is lost against it. */ sees(a: THREE.Vector3, b: THREE.Vector3, over = 1) { const D = Math.hypot(a.x - b.x, a.z - b.z), n = Math.min(a.y, b.y) > 850 ? 1 : clamp(Math.round(D / 130), 6, 60); for (let k = 1; k < n; k++) { const t = k / n, m = Math.min(over, 1 + Math.min(t, 1 - t) * D * 0.16), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (a.y + (b.y - a.y) * t < height(x, z) + m) return false; } return true; }
  private clock(t: Target) { const s = this.sim, g = t.pos.clone().sub(s.pos), a = s.heading - Math.atan2(g.x, g.z); return `${(Math.round((((a * 180) / Math.PI + 720) % 360) / 30) + 11) % 12 + 1} o'clock, ${far(g.length())}`; }
  /** how badly they have been losing you lately: breaking sight again and again counts, s */ private trail = 0;
  /** Out of sight they fly to where you ought to be by now. */ private guess = V(); private guessV = V();
  /** The alarm has gone up: they come looking for this long, seen or not, s. */ rouse(t: number) { this.lostT = 5 - t; this.trail = 0; this.guess.copy(this.sim.pos); this.guessV.copy(this.sim.vel).multiplyScalar(0.5); }
  /** Who is after you. Their radar plane lets more of them come at once, and from further off. */
  private hunt(dt: number) {
    const s = this.sim, A = this.awacs; this.me.pos.copy(s.pos); this.me.vel.copy(s.vel); this.ouch = Math.max(0, this.ouch - dt); if (!s.onGround) this.grace -= dt; this.foeT -= dt; this.nextT -= dt; this.flareT -= dt; this.laserT -= dt;
    const a = this.t * 0.05, R = 1700; this.ours.position.set(-1500 + Math.cos(a) * R, 2500, -5600 + Math.sin(a) * R); this.ours.rotation.set(0, -a, 0); this.ours.rotateZ(0.2); this.ours.getObjectByName('dish')!.rotation.y = this.t * 1.1;
    const was = this.gap; this.gap = Math.max(0, A.dead); if (was > 0 && this.gap <= 0 && !s.onGround && this.armed) this.say('Overwatch: they have a new radar plane up', 4);
    const H = this.hunters, safe = this.safe; this.lostT = this.spotted && !safe ? 0 : this.lostT + dt; if (this.spotted || !H.length) { this.guess.copy(s.pos); this.guessV.copy(s.vel); } else if (this.lostT < 6) { this.guess.addScaledVector(this.guessV, dt); this.guess.y = Math.max(this.guess.y, height(this.guess.x, this.guess.z) + 60); }
    this.trail = this.lostT <= 0 ? Math.max(0, this.trail - dt * 0.6) : Math.min(9, this.trail + dt); if (H.length && (safe || this.lostT > 5 || (this.lostT > 0 && this.trail > 5 - 1.5 * this.low))) { this.trail = 0; for (const t of H) t.job = false; if (!safe) this.say('Overwatch: they lost you', 3.5); }
    else if (!safe && this.lostT === 0 && H.length < (this.sortie ? this.sortie.wolves : A.dead > 0 ? 2 : 3) && this.nextT <= 0 && !this.guards.covers(s.pos)) {
      const q = this.targets.filter((t) => t.kind === 'air' && t !== A && !t.plan && t.dead <= 0 && !t.job && t.alert <= 0 && !(t.shy! > this.t)).sort((x, y) => x.pos.distanceTo(s.pos) - y.pos.distanceTo(s.pos))[0];
      if (q && q.pos.distanceTo(s.pos) < 11000) { q.job = true; q.gun = 2; this.nextT = 5; if (this.note.t <= 0.5) this.say(`Overwatch: ${this.sortie ? 'fighter' : 'drone'} on you, ${this.clock(q)}`, 3.5); }
    }
    if (!safe && this.gap <= 0 && (this.hint -= dt) < 0 && this.note.t <= 0) { this.hint = 1e9; this.say(`Overwatch: their radar plane is at your ${this.clock(A)}. Without it they see half as far`, 6); }
    this.glow = burning(this.plume, s.fuel > 0 && !s.onGround ? s.power : 0, s.c.burner); // throttled back, a heat-seeker can lose you
    if (this.glow.heat < 0.42) for (const q of this.shots) if (q.foe && q.key === 'heat' && q.target && q.pos.distanceTo(s.pos) > 350 && Math.random() < dt * 0.55) { q.target = null; q.life = Math.min(q.life, q.t + 3); this.say('It lost your heat', 2); }
    this.guard(); this.war.update(dt); this.guards.update(dt, this.t);
  }
  /** what the engine gives off */ private plume!: Plume; /** heat and smoke at this throttle */ glow = { heat: 1, smoke: 0 };
  /** the mission being flown, if any */ sortie: Sortie | null = null; private soon: { t: number; go: () => void }[] = []; private mate: Aircraft | null = null; /** enemy bombs on their way down to the ship */ lobbing = 0;
  /** weapons used since take-off, for the bill */ spent: Partial<Record<StoreKey, number>> = {}; private use(k: StoreKey) { this.spent[k] = (this.spent[k] ?? 0) + 1; }
  private hello = false; /** Does something in a moment. */ later(t: number, go: () => void) { this.soon.push({ t, go }); }
  /** A friendly plane to look after. */ friendly(id: string) { DETAIL.lite = true; try { this.mate ??= this.make(FLEET.find((q) => q.id === id)!.spec); } finally { DETAIL.lite = false; } return copyOf(this.mate, this.kit); }
  /** Nothing left to hit the ground with. */ get dryOfBombs() { return !this.types.some((q) => ['iron', 'guided', 'glide', 'rockets', 'arm', 'ship', 'torp'].includes(q.key)) && this.home.distanceTo(this.sim.pos) > 2500; }
  /** A gunner fires a round at you. */ pot(p: THREE.Vector3, vel: THREE.Vector3, spread: number) { const s = this.sim, g = s.pos.clone().sub(p), k = g.length() / 760, v = g.addScaledVector(s.vel.clone().sub(vel), k).normalize(); v.x += rnd(spread); v.y += rnd(spread); v.z += rnd(spread); this.flak.push({ p: p.clone(), v: v.multiplyScalar(760).add(vel), t: 0 }); if (this.flak.length > 60) this.flak.shift(); }
  /** A friend's round, for show. */ streak(p: THREE.Vector3, to: THREE.Vector3, vel: THREE.Vector3) { const v = to.clone().sub(p).normalize(); v.x += rnd(0.03); v.y += rnd(0.03); v.z += rnd(0.03); this.bullets.push({ p: p.clone(), v: v.multiplyScalar(820).add(vel), t: 1.6, dmg: 0 }); if (this.bullets.length > 138) this.bullets.shift(); }
  /** guns and missiles at the airfield and on the ship */ guards: Guards; private theirs = false; /** Whatever happens in here was the base's doing, not yours. */ byBase(go: () => void) { this.theirs = true; try { go(); } finally { this.theirs = false; } }
  /** A raider lets its bombs go at something. */ lob(t: Target, at: THREE.Vector3, hit: () => void) { this.lobbing++; const s = t.pos.distanceTo(at) / 230, got = this.guards.saves(at), B: Shot[] = []; for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(this.rocketG, this.kit.solidMat); o.scale.setScalar(2.4); o.position.copy(t.pos); this.scene.add(o); const g = at.clone().add(V(rnd(40), 0, rnd(60))).sub(t.pos).divideScalar(s); this.shots.push({ key: 'iron', o, pos: o.position, vel: V(g.x, g.y + (G * s) / 2, g.z), t: 0, target: null, life: s + 1, lob: true }); B.push(this.shots[this.shots.length - 1]); } if (got) this.later(s * 0.84, () => { this.lobbing--; for (const b of B) { this.boom(b.pos, 12); b.life = 0; } this.say('Close-in guns got the bombs', 3); }); else this.later(s, () => { this.lobbing--; this.boom(at, 60); hit(); }); }
  /** A fighter goes for one of ours. */ private maul(t: Target, q: Target, dt: number, d: number) { const f = t.vel.clone().normalize(), to = q.pos.clone().sub(t.pos); t.gun -= dt; if (t.gun < -1.2) t.gun = 2.5 + Math.random() * 2; if (t.gun < 0 && d < 800 && to.angleTo(f) < 0.35) { if (Math.random() < dt * 10) { const v = to.clone().normalize(); v.x += rnd(0.012); v.y += rnd(0.012); v.z += rnd(0.012); this.flak.push({ p: t.pos.clone().addScaledVector(f, 5), v: v.multiplyScalar(760).add(t.vel), t: 0.6 }); if (this.flak.length > 60) this.flak.shift(); } this.hurt(q, dt * 5 * (t.skill ?? 1)); } else if (t.gun < 0) t.gun = 0.3; }
  war!: War; /** landing on the ship */ boat = new Boat(this);
  /** A missile site lets one go at you. */
  sam(t: Target, at: Target = this.me) { const o = new THREE.Mesh(this.rocketG, this.kit.solidMat), g = at.pos.clone().sub(t.pos).normalize(); o.scale.setScalar(2.6); o.position.copy(t.pos).add(V(0, 7, 0)); this.scene.add(o); this.shots.push({ key: 'radar', o, pos: o.position, vel: g.multiplyScalar(70).add(V(0, 60, 0)), t: 0, target: at, life: 17, foe: true, pull: 15, site: at === this.me ? t : undefined }); for (let i = 0; i < 14; i++) this.puffs.add(t.pos.clone().add(V(rnd(5), 1, rnd(5))), V(rnd(14), 3, rnd(14)), 2.2, 4, 12, [0.8, 0.75, 0.65], [0.7, 0.66, 0.6]); if (at === this.me) this.say(`Missile launch, ${this.clock(t)}. Turn hard`, 3); }
  /** The nearest missile coming at you. */ get incoming() { const p = this.sim.pos; let b: { d: number; pos: THREE.Vector3; heat: boolean } | null = null; for (const q of this.shots) if (q.foe && q.target === this.me && !this.sim.end) { const d = q.pos.distanceTo(p); if (!b || d < b.d) b = { d, pos: q.pos, heat: q.key === 'heat' }; } return b; }
  /** A friend lets one go. */
  launch(from: THREE.Vector3, vel: THREE.Vector3, t: Target, key: 'heat' | 'glide', guides: boolean, pull: number, by: unknown) { const o = new THREE.Mesh(this.rocketG, this.kit.solidMat), f = vel.clone().normalize(); o.scale.setScalar(1.6); o.position.copy(from).addScaledVector(f, 5).add(V(0, -1, 0)); this.scene.add(o); if (!guides) f.add(V(rnd(0.08), rnd(0.05), rnd(0.08))).normalize(); this.shots.push({ key, o, pos: o.position, vel: f.multiplyScalar(vel.length() + 10), t: 0, target: guides ? t : null, life: key === 'heat' ? 14 : 40, by, pull: key === 'heat' ? pull : pull * 0.3 }); }
  private shootAt(t: Target, dt: number, d: number) {
    const s = this.sim, f = t.vel.clone().normalize(), to = s.pos.clone().sub(t.pos), k = d / 760, at = to.clone().addScaledVector(s.vel.clone().sub(t.vel), k), off = at.angleTo(f); t.gun -= dt;
    if (t.gun < -0.8) t.gun = 3.5 + Math.random() * 2.5;
    if (t.gun < 0 && d < 800 && off < 0.3) { if (Math.random() < dt * 9) { const p = t.pos.clone().addScaledVector(f, 5), v = at.normalize(); v.x += rnd(0.011); v.y += rnd(0.011); v.z += rnd(0.011); this.flak.push({ p, v: v.multiplyScalar(760).add(t.vel), t: 0 }); if (this.flak.length > 60) this.flak.shift(); this.puffs.add(p, t.vel, 0.08, 1.2, 2, [4, 2.2, 0.8], [2, 0.8, 0.2]); } } else if (t.gun < 0) t.gun = 0.3;
    if (this.foeT <= 0 && d > 800 && d < SEEK * clamp(this.glow.heat, 0.4, 1.7) * (this.when.air === 'rain' ? 0.7 : 1) && to.angleTo(f) < 0.4 && !this.veil(t.pos, s.pos) && this.spotted && this.sees(t.pos, s.pos, MASK)) { this.foeT = this.gap > 0 ? 30 : 20; const o = new THREE.Mesh(this.rocketG, this.kit.solidMat); o.scale.setScalar(1.7); o.position.copy(t.pos).addScaledVector(f, 5); this.scene.add(o); this.shots.push({ key: 'heat', o, pos: o.position, vel: t.vel.clone().addScaledVector(f, 30), t: 0, target: this.me, life: 11, foe: true }); this.say('Heat-seeker! Turn hard, throttle back', 2.5); }
  }
  /** Flares go by themselves when a missile gets close, and the laser turret burns one now and then. */
  private guard() {
    const s = this.sim, m = this.shots.filter((q) => q.foe && q.target === this.me).sort((a, b) => a.pos.distanceTo(s.pos) - b.pos.distanceTo(s.pos))[0]; if (!m) return; const d = m.pos.distanceTo(s.pos), sp = this.spec, b = sp.kind === 'modular' ? sp : null;
    if (b?.turret && d < 750 && this.laserT <= 0 && s.fuel > 0) { this.laserT = 14; this.zap = [this.world(V(0, 0.9, 0)), m.pos, 0.25]; this.boom(m.pos, 9); m.life = 0; m.target = null; this.say('Laser turret burned the missile', 2.5); return; }
    if (this.flares > 0 && d < 900 && this.flareT <= 0) { this.flareT = 1.5; this.flares--; const back = this.fwd().multiplyScalar(-12), lost = Math.random() < (m.key === 'heat' ? clamp(1 - 0.36 * this.glow.heat, 0.32, 0.9) : 0.65); for (let k = 0; k < 10; k++) this.puffs.add(s.pos.clone(), s.vel.clone().multiplyScalar(0.8).add(back).add(V(rnd(16), -8 + rnd(8), rnd(16))), 1.6 + Math.random(), 1.4, 2.6, [6, 4.6, 2.4], [1.2, 0.9, 0.7]); if (lost) { m.target = null; m.life = Math.min(m.life, m.t + 4); } this.say(lost ? 'Flares fooled it' : 'Flares missed. Turn hard', 2); }
  }
  private flyFlak(dt: number) {
    const a = this.tracer2.geometry.attributes.position as THREE.BufferAttribute, s = this.sim, d = V(); let k = 0;
    this.flak = this.flak.filter((b) => { b.t += dt; const p0 = b.p.clone(); b.p.addScaledVector(b.v, dt); d.copy(b.p).sub(p0); const w = s.pos.clone().sub(p0), u = clamp(w.dot(d) / Math.max(1e-6, d.lengthSq())); if (!s.end && w.sub(d.clone().multiplyScalar(u)).length() < 3.3) { this.puffs.add(p0.addScaledVector(d, u), s.vel, 0.3, 1.2, 3, [4, 2.4, 0.8], [0.3, 0.25, 0.2]); this.harm(2); return false; } return b.t < 1.7; });
    for (const b of this.flak) { const e = b.v.clone().multiplyScalar(0.016); a.setXYZ(k++, b.p.x, b.p.y, b.p.z); a.setXYZ(k++, b.p.x - e.x, b.p.y - e.y, b.p.z - e.z); }
    if (this.zap && (this.zap[2] -= dt) > 0) { const [p, q] = this.zap; a.setXYZ(k++, p.x, p.y, p.z); a.setXYZ(k++, q.x, q.y, q.z); } else this.zap = null;
    this.tracer2.geometry.setDrawRange(0, k); a.needsUpdate = true;
  }
  /** You took a hit. Armour halves it. */
  private harm(d: number) {
    const s = this.sim, sp = this.spec; if (s.end || (this.calm && !this.sortie)) return; this.hp -= d * (sp.kind === 'delivery' ? 0.5 : sp.kind === 'bomber' ? (sp.frame === 'dart' ? 0.7 : ghostly(sp) ? 0.9 : 0.45) : sp.kind === 'modular' && sp.armour ? 0.5 : 1); this.ouch = 0.35; { const f = this.dmg.hit(this.ac, d, 100 - this.hp, this.twin, this.aware.radar > 0 && this.spec.kind === 'modular'); if (f && this.hp > 0) { s.retune(this.craft()); const b = this.nearest(); this.say(`${f === 'engine' && this.twin ? 'One engine is out' : SAYS[f]}. ${b.name} is closest, ${far(b.d)}`, 5); } }
    if (this.hp <= 0) { this.hp = 0; s.crash('Shot down', `${sp.kind === 'modular' && !sp.armour ? 'Armour plate halves the damage. ' : ''}${sp.kind === 'modular' && !sp.flares ? 'Flares throw off missiles. ' : ''}Turn hard when they get behind you, or take out their radar plane so they lose sight of you.`); }
  }
  /** Somewhere to put down, whichever is closest. */
  /** Bases this plane can use, and where they are. */ fields(): { name: string; p: THREE.Vector3 }[] { const at: Partial<Record<Site, THREE.Vector3>> = { field: V(0, FIELD, RUN), road: V(STRIPS.road.x, FIELD, -1400), dirt: V(STRIPS.dirt.x, FIELD, 1550), river: V(STRIPS.river.x, FIELD, 5880), ship: V(SHIP.x, SHIP.y, SHIP.z), pad: V(PAD.x, FIELD, PAD.z), farp: V(FARP.x, FIELD, FARP.z), farp2: V(FARP2.x, FIELD, FARP2.z) }; return this.sim.c.floats ? [] : this.places.filter((b) => (b.id === 'field' || b.ok || b.need > 0) && at[b.id]).map((b) => ({ name: b.name, p: at[b.id]! })); }
  nearest(): { name: string; d: number; p: THREE.Vector3 } { const L = this.fields().map((b) => ({ ...b, d: b.p.distanceTo(this.sim.pos) })).sort((a, b) => a.d - b.d); return L[0] ?? { name: this.homeName, p: this.home, d: this.home.distanceTo(this.sim.pos) }; }
  boom(p: THREE.Vector3, size: number, wet = false) {
    const n = this.mobile ? 0.6 : 1;
    for (let i = 0; i < 12 * n; i++) this.puffs.add(p.clone().add(V(rnd(size * 0.1), rnd(size * 0.06) + size * 0.06, rnd(size * 0.1))), V(rnd(size * 0.8), Math.random() * size * 0.9, rnd(size * 0.8)), 0.7 + Math.random() * 0.8, size * 0.25, size * 0.75, wet ? [0.9, 0.95, 1] : [3.2, 1.6, 0.45], wet ? [0.8, 0.86, 0.9] : [0.5, 0.12, 0.03]);
    for (let i = 0; i < 12 * n; i++) this.puffs.add(p.clone().add(V(rnd(size * 0.15), size * 0.1, rnd(size * 0.15))), V(rnd(size * 0.45), Math.random() * size * 0.6, rnd(size * 0.45)), 2.5 + Math.random() * 3, size * 0.3, size * 1.1, wet ? [0.85, 0.9, 0.93] : [0.07, 0.065, 0.06], wet ? [0.7, 0.78, 0.82] : [0.24, 0.23, 0.22]);
  }
  /** Damage everything inside a blast. */
  /** rad is the size of the fireball; what it wrecks is a lot closer in, about a target's width from where it lands. */
  private blast(p: THREE.Vector3, rad: number, dmg: number) {
    const R = rad * 0.45; for (const t of this.targets) if (t.dead <= 0 && !t.deep) { const d = Math.max(0, t.pos.distanceTo(p) - t.r); if (d < R) this.hurt(t, dmg * (1 - d / R) ** 2); }
  }
  hurt(t: Target, d: number) { if (t.mate) { this.friends.hit(t, d); return; } if (t.ward) { if (t.dead > 0) return; t.hp -= d * (d > 10 ? 1.3 : 1); if (t.hp <= 0) { t.hp = 0; t.dead = 1e9; this.sortie?.lost(t); } return; } if (t === this.me) { this.harm(Math.min(d, 34)); return; } t.hp -= d; if (t.kind === 'air') t.alert = Math.max(t.alert, 1.5); if (t.sea && d > 40 && t.hp > 0 && t.dead <= 0) this.say(`${t.name} hit and burning, still afloat`, 3); if (t.hp > 0 || t.dead > 0) return; t.dead = this.sortie ? 1e9 : t === this.awacs ? 100 : t.site ? 1e9 : t.deep ? 150 : 25; if (t.site && t.site !== 'x') this.war.lost(t); if (this.sortie) { if (t === this.awacs) { front.blind = 3; keep(); } this.sortie.killed(t, this.theirs); } t.job = false; t.o.visible = false; if (!this.theirs) this.hits++; if (t.kind === 'air' && t !== this.awacs && this.wrecks.length < 5) { const o = t.o.clone(); o.visible = true; this.scene.add(o); this.wrecks.push({ o, vel: t.vel.clone(), spin: V(rnd(1.6), 0, rnd(4) + Math.sign(rnd(1)) * 1.5), t: 0, r: t.r * 0.5 }); } this.boom(t.pos.clone().add(V(0, 2, 0)), t.name === 'Carrier' ? 110 : t.name === 'Ship' || t.deep || t === this.awacs ? 60 : t.kind === 'air' ? 26 : 30); if (t === this.awacs) { for (const q of this.targets) q.job = false; this.say(this.sortie ? 'Their radar plane is down. They only see half as far for three missions' : 'Their radar plane is down. For 100 seconds they can only see you from half as far', 6); } else this.say(this.theirs ? `${this.guards.near(t.pos, 7000) === 'ship' ? 'The ship' : 'The airfield'} shot down a ${t.name.toLowerCase()}` : `${t.name} destroyed`, 2.5); if (this.lock.t === t) this.lock = { t: null, k: 0 }; }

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
  /** Turret gunners pick their own targets: whoever is closest and in reach of their guns. */
  private gunners(dt: number) {
    const T = this.ac.turrets; if (!T?.length || !dt) return; const s = this.sim, inv = this.ac.group.quaternion.clone().invert();
    T.forEach((u, i) => {
      let best: THREE.Vector3 | null = null, near = 1300; const from = this.world(u.at); if (!s.end && !s.onGround) for (const t of this.targets) { if (t.kind !== 'air' || t.dead > 0) continue; const d = t.pos.distanceTo(from); if (d > near) continue; const k = d / 820, to = t.pos.clone().addScaledVector(t.vel.clone().sub(s.vel), k).add(V(0, 0.5 * G * k * k, 0)).sub(from).normalize().applyQuaternion(inv); if (to.dot(u.mid) > u.min) { best = to; near = d; } }
      const q = new THREE.Quaternion().setFromUnitVectors(u.rest, best ?? u.rest), g = u.node.g, gap = g.quaternion.angleTo(q); g.quaternion.slerp(q, Math.min(1, (dt * 3.2) / Math.max(gap, 1e-3)));
      if (best && gap < 0.06 && near < 950 && Math.sin(this.t * 2.1 + i * 1.7) > -0.2 && Math.random() < dt * 8) { const a = best.applyQuaternion(this.ac.group.quaternion); from.addScaledVector(a, u.r); a.x += rnd(0.012); a.y += rnd(0.012); a.z += rnd(0.012); this.bullets.push({ p: from, v: a.multiplyScalar(820).add(s.vel), t: 0, dmg: 0.9 }); if (this.bullets.length > 138) this.bullets.shift(); this.puffs.add(from, s.vel, 0.07, 0.6, 1.1, [4, 2.4, 0.8], [2, 0.8, 0.2]); }
    });
  }
  private flyBullets(dt: number) {
    const g = GUN[this.gunKind()], a = this.tracer.geometry.attributes.position as THREE.BufferAttribute, d = V(); let k = 0;
    this.bullets = this.bullets.filter((b) => {
      b.t += dt; const p0 = b.p.clone(); b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); d.copy(b.p).sub(p0); const L = d.length();
      for (const t of this.targets) if (t.dead <= 0) { const w = t.pos.clone().sub(p0), u = clamp(w.dot(d) / (L * L)); if (w.sub(d.clone().multiplyScalar(u)).length() < t.r) { this.puffs.add(p0.addScaledVector(d, u), V(0, 2, 0), 0.4, 2, 5, [3, 1.8, 0.6], [0.3, 0.25, 0.2]); this.hurt(t, b.dmg ?? g?.dmg ?? 1); return false; } }
      const h = Math.max(0, height(b.p.x, b.p.z)); if (b.p.y < h) { if (Math.random() < 0.5) this.puffs.add(V(b.p.x, h + 0.5, b.p.z), V(rnd(2), 7, rnd(2)), 0.9, 1.5, 6, h > 0 ? [0.3, 0.25, 0.18] : [0.85, 0.9, 0.95], h > 0 ? [0.4, 0.36, 0.3] : [0.8, 0.85, 0.9]); return false; }
      return b.t < 2.6;
    });
    for (const b of this.bullets) { const e = b.v.clone().multiplyScalar(0.016); a.setXYZ(k++, b.p.x, b.p.y, b.p.z); a.setXYZ(k++, b.p.x - e.x, b.p.y - e.y, b.p.z - e.z); }
    this.tracer.geometry.setDrawRange(0, k); a.needsUpdate = true;
  }
  /** Computer or back-seater: pick the next target yourself. */
  get canSwitch() { const A = this.aware; return A.tracks > 1 && this.choices().length > 1; }
  private choices() { const w = this.types[this.pick] && STORE[this.types[this.pick].key]!, kind = this.want, A = this.aware; return this.seen.filter((q) => (kind === 'any' || q.t.kind === kind) && (!w?.emit || q.t.emit) && (!w?.sea || q.t.sea) && (w?.label !== 'Torpedo' || q.t.deep || q.t.sea) && (w?.label === 'Torpedo' || !q.t.deep) && (!w?.range || q.d < w.range * 1.3)).slice(0, A.tracks); }
  nextTarget() { const L = this.choices(); if (this.aware.tracks < 2 || !L.length) return; const at = L.findIndex((q) => q.t === (this.chosen ?? this.lock.t ?? this.seen[0]?.t)); this.chosen = L[(at + 1) % L.length].t; if (this.lock.t !== this.chosen) this.lock = { t: null, k: 0 }; this.chose = 12; }
  /** the target picked by hand; let go of once it's gone or after a while out of sight */ chosen: Target | null = null; private chose = 0;
  private seek(dt: number) {
    const c = this.chosen; if (c) { if (c.dead > 0 || (this.want !== 'any' && c.kind !== this.want)) this.chosen = null; else if (c.pos.clone().sub(this.sim.pos).angleTo(this.fwd()) > 1.1) { if ((this.chose -= dt) < 0) this.chosen = null; } else this.chose = this.bomber ? 45 : 12; }
    const t = this.types[this.pick], w = t && STORE[t.key]; if (!w || (w.mode !== 'air' && w.mode !== 'lock')) { this.lock = { t: null, k: 0 }; return; }
    const f = this.fwd(), A = this.aware, busy = (q: Target) => A.tracks > 1 && !w.sea && this.shots.some((h) => h.target === q), ok = (q: Target) => { if (q.dead > 0 || busy(q) || q.deep || (w.emit && !q.emit) || (w.sea && !q.sea) || !this.war.known(q) || q.kind !== (w.mode === 'air' ? 'air' : 'ground')) return 9; if ((t.key === 'heat' || t.key === 'guided') && this.veil(q.pos, this.sim.pos)) return 9; if ((t.key === 'radar' || t.key === 'long' || t.key === 'ship') && this.silent) return 9; const d = q.pos.clone().sub(this.sim.pos), L = d.length(); if (L > w.range! * (t.key === 'heat' ? (this.when.air === 'rain' ? 0.7 : 1) * (q.hot ?? 1) * (0.95 + 0.2 * Math.cos(d.angleTo(q.vel))) * (A.irst ? 1.35 : 1) : 1)) return 9; const a = d.angleTo(f); return a < w.cone! ? a + L / 40000 : 9; };
    if (this.lock.t && ok(this.lock.t) === 9) this.lock = { t: null, k: 0 };
    if (this.chosen) { if (this.lock.t !== this.chosen) this.lock = ok(this.chosen) < 9 ? { t: this.chosen, k: 0 } : { t: null, k: 0 }; }
    else if (!this.lock.t) { let best = 9; for (const q of this.targets) { const a = ok(q); if (a < best) { best = a; this.lock = { t: q, k: 0 }; } } }
    if (this.lock.t) this.lock.k = Math.min(1, this.lock.k + dt / (w.time! * Math.max(1, t.key === 'radar' || t.key === 'long' ? this.power : 1)));
  }
  /** The back-seater or the computer can work out an iron bomb drop. */
  get bomber() { const t = this.types[this.pick]; return !!t && STORE[t.key]!.mode === 'fall' && this.aware.crew !== 'solo'; }
  /** What the target button does right now. */
  get picker(): 'pick' | 'next' | 'cancel' | '' { if (!this.armed || this.sim.onGround || this.input.gearDown) return ''; if (this.canSwitch) return this.bomber && !this.chosen ? 'pick' : 'next'; return this.bomber ? (this.chosen ? 'cancel' : this.choices().length ? 'pick' : '') : ''; }
  pickTarget() { const k = this.picker; if (k === 'cancel') { this.chosen = null; this.say('Drop cancelled', 2); } else if (k === 'pick') { this.chosen = this.choices()[0].t; this.chose = 45; } else if (k) this.nextTarget(); if (this.bomber && this.chosen && k !== 'cancel') this.say(`${this.voice}Fly down the line. I'll drop on the ${this.chosen.name.toLowerCase()}`.replace("I'll drop", this.voice ? "I'll drop" : 'It drops'), 4); }
  private get voice() { return this.spec.kind === 'bomber' ? 'Bomb aimer: ' : this.spec.kind === 'patrol' ? 'Crew: ' : this.aware.crew === 'two' ? 'RIO: ' : ''; }
  /** The bomb run: metres still to go, metres the target sits right of the line, seconds to the drop. */ run: { t: Target; go: number; off: number; s: number; ok: boolean } | null = null; private lastGo = -1;
  private bombRun() {
    const s = this.sim, t = this.chosen; this.run = null; if (!this.bomber || !t || t.kind !== 'ground' || s.onGround || s.end || this.input.gearDown || this.shots.some((q) => q.goal === t)) { this.lastGo = -1; return; }
    const hit = this.impact(), v = V(s.vel.x, 0, s.vel.z), sp = v.length(); if (!hit || sp < 25) return; v.divideScalar(sp);
    const to = t.pos.clone().sub(hit).setY(0), go = to.dot(v), off = to.x * -v.z + to.z * v.x, ok = Math.abs(off) < 32 + t.r * 0.6; this.run = { t, go, off, s: go / sp, ok };
    if (go / sp < 5 && ok) this.bayT = Math.max(this.bayT, 1); const lead = ((this.string - 1) / 2) * 0.13 * sp; if (this.lastGo > lead && go <= lead) { if (ok) { this.fire(t); this.say(`${this.voice}${this.string > 1 ? 'Bombs' : 'Bomb'} away`, 2.5); } else if (Math.abs(off) < 900) this.say(`${this.voice}${far(Math.abs(off))} off the line. Come round again`, 4); }
    this.lastGo = go;
  }
  /** The laser spot for a falling laser bomb. It has to stay on the target until the bomb hits. */ beam: { t: Target; s: number; ok: boolean; why: string } | null = null;
  private lase() {
    const b = this.shots.find((q) => q.key === 'guided' && q.target), was = this.beam; if (!b) { this.beam = null; return; }
    const s = this.sim, t = b.target!, d = t.pos.clone().sub(s.pos), L = d.length(), u = d.clone().divideScalar(L), up = V(0, 1, 0).applyQuaternion(s.q); let why = '';
    if (L > 9000) why = 'too far away'; else if (this.veil(t.pos, s.pos)) why = 'cloud is in the way'; else if (u.angleTo(this.fwd()) > 2.45 || u.dot(up) > 0.3) why = 'your plane is in the way'; else for (let k = 1; k < 14; k++) { const p = s.pos.clone().addScaledVector(d, k / 14); if (p.y < height(p.x, p.z) + 1) { why = 'a hill is in the way'; break; } }
    this.beam = { t, s: t.pos.distanceTo(b.pos) / Math.max(60, b.vel.length()), ok: !why, why }; if (why && (!was || was.ok)) this.say(`Laser lost: ${why}`, 3); else if (!why && was && !was.ok) this.say('Laser back on', 2);
  }
  /** How many go at each press. Bombers drop a string that walks across the target. */
  get string() { const s = this.spec, t = this.types[this.pick]; return s.kind === 'bomber' && t?.key === 'iron' ? Math.min(t.left, STRING[s.frame]) : 1; } private more = 0; private moreT = 0; private moreGoal: Target | undefined;
  /** goal is the target the crew is dropping on; left out when you press the button yourself */
  fire(goal?: Target) {
    const t = this.types[this.pick], s = this.sim; if (!t || s.end || this.paused) return; const w = STORE[t.key]!;
    if (s.onGround) { this.say('Take off first', 2); return; }
    if (w.mode === 'shoot') { this.war.photo(); return; } if (w.mode === 'buoy') { if (this.war.stock > 0) this.use('buoy'); this.war.drop(); this.count(); return; } if (w.mode === 'crate') { this.sortie?.release(); this.count(); return; }
    if (w.mode === 'rocket') { this.salvo = Math.min(4, this.salvo + 4); return; }
    if ((w.mode === 'air' || w.mode === 'lock') && (!this.lock.t || this.lock.k < 1)) { if (this.silent && (t.key === 'radar' || t.key === 'long' || t.key === 'ship')) { this.say('Radar is off. Hold the radar screen to turn it on', 2.5); return; } this.say(this.lock.t ? 'Locking on. Hold it there' : w.mode === 'air' ? 'No target. Point at a drone' : w.sea ? 'No ship found yet. Point your radar out to sea' : w.emit ? 'No radar heard. Point at a missile site, a radar or a ship' : 'No target. Point at the ground range', 2); return; }
    if (t.key === 'guided' && this.beam && this.beam.t !== this.lock.t) { this.say('The laser is busy. Wait for the hit', 2.5); return; }
    if (this.spec.kind === 'bomber' && w.mode === 'fall') { if (this.more > 0) return; this.more = this.string; this.moreT = 0; this.moreGoal = goal; this.bayT = 3; return; }
    this.release(goal);
  }
  private release(goal?: Target) {
    const t = this.types[this.pick], s = this.sim; if (!t) return; const w = STORE[t.key]!;
    const left = this.ac.rack.filter((r) => r.key === t.key && !r.node.g.userData.gone), px = (r: (typeof left)[0]) => r.node.pivot.x, r = left.sort((a, b) => (this.spec.kind === 'bomber' ? a.node.pivot.y - b.node.pivot.y || b.node.pivot.z - a.node.pivot.z : Math.abs(px(b)) - Math.abs(px(a)))).find((q) => Math.sign(px(q)) === this.side) ?? left[0]; if (!r) return;
    this.side *= -1; this.bayT = 1.6; const o = r.node.g; o.visible = true; o.updateWorldMatrix(true, true); this.scene.attach(o); o.userData.gone = true;
    const down = V(0, -1, 0).applyQuaternion(s.q); this.shots.push({ key: t.key, o, pos: o.position, vel: s.vel.clone().addScaledVector(down, w.mode === 'air' ? 5 : 3), t: 0, target: w.mode === 'air' || w.mode === 'lock' ? this.lock.t : null, goal, life: w.mode === 'air' ? 18 : 60 });
    this.use(t.key); this.shed(t.key); this.count();
  }
  /** The load got lighter: drag, weight, wing stress and top speed all follow. */
  private shed(k: StoreKey) { const i = this.stores.indexOf(k); if (i >= 0) this.stores.splice(i, 1); this.sim.retune(this.craft()); }
  private rockets(dt: number) {
    this.salvoT -= dt; if (this.salvo <= 0 || this.salvoT > 0) return; const left = this.ac.rack.filter((r) => r.key === 'rockets' && !r.node.g.userData.gone); if (!left.length) { this.salvo = 0; return; }
    const total = left.length * 4; if (this.pods >= total) { this.salvo = 0; return; }
    this.salvoT = 0.09; this.salvo--; const r = left[this.pods % left.length]; this.pods++; const o = new THREE.Mesh(this.rocketG, this.kit.solidMat), p = r.node.g.getWorldPosition(V()).addScaledVector(this.fwd(), 1.5); o.position.copy(p); this.scene.add(o);
    const aim = this.fwd(); aim.x += rnd(0.006); aim.y += rnd(0.006) + 0.012; this.shots.push({ key: 'rocket', o, pos: o.position, vel: this.sim.vel.clone().addScaledVector(aim, 90), t: 0, target: null, life: 8 });
    if (this.pods >= total) { this.salvo = 0; for (const q of left) { q.node.g.userData.gone = true; q.node.g.visible = false; this.use('rockets'); this.shed('rockets'); } this.pods = 0; this.say('Rockets gone. Empty pods dropped', 2.5); this.count(); }
  }
  private flyShots(dt: number) {
    const d = V(), z = V(0, 0, 1);
    this.shots = this.shots.filter((s) => {
      s.t += dt; const w = s.key === 'rocket' ? STORE.rockets! : STORE[s.key]!, sp = s.vel.length(), dir = d.copy(s.vel).normalize().clone(), fast = w.mode === 'air' || !!w.motor, skim = s.key === 'ship', powered = s.key === 'rocket' ? s.t < 1.1 : fast && s.t > 0.35 && s.t < (skim ? 99 : s.site ? 11 : 7);
      if (powered) { s.vel.addScaledVector(dir, (s.key === 'rocket' ? 520 : skim ? clamp((305 - sp) * 4, -60, 150) : sp < (s.foe ? 620 : 1050) ? 260 : 0) * dt); for (let j = 0; j < 2; j++) this.puffs.add(s.pos.clone().addScaledVector(dir, -1.8 - j * sp * dt * 0.5), dir.clone().multiplyScalar(-6).add(V(rnd(1), rnd(1), rnd(1))), s.key === 'rocket' ? 1.3 : 3.2, 1.1, s.key === 'rocket' ? 3.4 : 7, [2.4, 2.1, 1.7], [0.93, 0.94, 0.95]); this.puffs.add(s.pos.clone().addScaledVector(dir, -1.9), s.vel, 0.06, 2.4, 1.6, [5, 2.6, 0.8], [4, 1.6, 0.4]); }
      if (s.target && s.target.dead > 0) s.target = null;
      if (s.target && s.t > 0.35 && (s.key !== 'guided' || this.beam?.ok)) { // steer at where it will be
        const to = s.target.pos.clone().sub(s.pos), L = to.length(), lead = to.addScaledVector(s.target.vel, L / Math.max(sp, 120)); if (skim && s.target && L > 700) { const v = clamp(s.pos.y * 4, 260, 1600), up = Math.max(0, height(s.pos.x + dir.x * 350, s.pos.z + dir.z * 350), height(s.pos.x, s.pos.z)) + 9; lead.setY(0).normalize().multiplyScalar(v); lead.y = up - s.pos.y; } if (w.mode === 'lock' && !w.motor) lead.y += (s.key === 'glide' ? 0.055 : 0.02) * L * clamp(L / 900);
        lead.normalize(); const turn = ((s.pull ? s.pull : s.foe ? 17 : w.mode === 'air' ? 42 : w.motor ? 20 : s.key === 'glide' ? 4.5 : 6) * G * dt) / sp, a = dir.angleTo(lead); if (a > 1e-4) { const k = Math.min(1, turn / a); const v = s.vel.length(); s.vel.copy(dir.lerp(lead, k).normalize().multiplyScalar(v)); }
        if (s.target.pos.distanceTo(s.pos) < s.target.r + (w.mode === 'air' ? 9 : 4)) { if (s.by === BASE) { const q = s.target; this.boom(s.pos, 16); this.byBase(() => this.hurt(q, 60)); this.scene.remove(s.o); return false; } this.boom(s.pos, w.blast! * 0.9); this.hurt(s.target, s.foe ? (s.site ? 34 : 20) : skim ? 85 : 60); this.blast(s.pos, w.blast!, 12); this.scene.remove(s.o); return false; }
      }
      s.vel.y -= (fast && s.t > 0.35 ? 0.6 : s.key === 'glide' ? 2.2 : s.key === 'rocket' ? 3 : G) * dt; if (w.mode === 'fall' || w.mode === 'drop') s.vel.multiplyScalar(1 - 0.02 * dt);
      s.pos.addScaledVector(s.vel, dt); s.o.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(z, d.copy(s.vel).normalize()), Math.min(1, dt * 3));
      const gy = height(s.pos.x, s.pos.z), hit = s.pos.y < Math.max(0, gy), near = s.key === 'rocket' && this.targets.some((t) => t.dead <= 0 && t.pos.distanceTo(s.pos) < t.r + 3);
      if (hit && s.key === 'torp' && gy < -2 && this.spec.kind === 'modular' && (Math.hypot(s.vel.x, s.vel.z) > 190 || s.vel.y < -38)) { this.boom(s.pos.clone().setY(0.5), 12, true); this.say('The torpedo broke up. Drop it below 200 ft and 370 kt', 4); this.scene.remove(s.o); return false; }
      if (hit && s.key === 'torp' && gy < -2) { this.boom(s.pos.clone().setY(0.5), 10, true); this.war.splash(s.o, s.pos, s.vel); return false; }
      if (hit || near) { if (hit) s.pos.y = Math.max(0, gy) + 0.5; this.boom(s.pos, w.blast! * (s.key === 'iron' ? 1 : 0.9), hit && gy < 0); this.blast(s.pos, w.blast!, w.mode === 'drop' ? 6 : s.key === 'rocket' ? 8 : 60); if (s.goal && s.goal.dead <= 0 && this.more <= 0 && !this.shots.some((q) => q !== s && q.goal === s.goal && q.t < s.t)) this.say(`${this.voice}Missed. Come round again`, 3); this.scene.remove(s.o); return false; }
      if (s.t > s.life) { this.scene.remove(s.o); return false; } return true;
    });
  }
  /** Where a bomb, a rocket or a crate would land if released now. */
  impact(): THREE.Vector3 | null {
    if (this.sortie?.crates) return this.sortie.impact;
    const t = this.types[this.pick]; if (!t || this.sim.onGround) return null; const m = STORE[t.key]!.mode; if (m !== 'fall' && m !== 'rocket') return null;
    const p = this.sim.pos.clone(), v = this.sim.vel.clone(), f = this.fwd(); if (m === 'rocket') v.addScaledVector(f, 90); else v.addScaledVector(V(0, -1, 0).applyQuaternion(this.sim.q), 3);
    const fall = clamp(Math.sqrt(Math.max(0, p.y) / 4.9) / 110, 0.035, 0.16); let q = p.clone(), gap = 1;
    for (let i = 0; i < 260; i++) { const h = m === 'rocket' ? 0.05 : fall; if (m === 'rocket' && i * h < 1.1) v.addScaledVector(v.clone().normalize(), 520 * h); v.y -= (m === 'rocket' ? 3 : G) * h; if (m === 'fall') v.multiplyScalar(1 - 0.02 * h); q.copy(p); p.addScaledVector(v, h); const y = Math.max(0, height(p.x, p.z)), g = p.y - y; if (g < 0) { p.lerpVectors(q, p, gap / (gap - g)); p.y = Math.max(0, height(p.x, p.z)); return p; } gap = g; } return null;
  }

  // ---------------------------------------------------------------- each frame
  update(dt: number) {
    if (this.paused) return;
    const s = this.sim, i = this.input; this.t += dt; this.note.t -= dt; if (this.soon.length) { const now = this.soon.filter((q) => (q.t -= dt) <= 0); this.soon = this.soon.filter((q) => q.t > 0); now.forEach((q) => q.go()); }
    const was = s.onGround, lift = s.jet, n = Math.max(1, Math.ceil(dt / 0.0085)); this.moveTanker(dt); if (!this.refuel(dt)) for (let k = 0; k < n; k++) s.step(dt / n, i);
    if (i.dump && (this.tooHeavy <= 0 || s.fuel < 0.1)) { i.dump = false; this.say(this.tooHeavy > 0 ? 'Still too heavy. Drop stores' : 'Light enough to land', 4); }
    if (s.onGround) i.gearDown = true; if (i.brake && s.onGround && !i.hover) i.throttle = 0;
    if (was && !s.onGround && s.event !== 'cat') this.say(this.ops === 'vertical' && !i.hover && s.jet > 0.2 ? 'Off and climbing. Keep the nose level' : s.jet > 0.5 ? (this.canTank && s.fuel < 0.7 ? 'Up. Tap Fly, then call the tanker' : 'Up. Tap Fly to swing the nozzles back') : `Airborne. ${this.mobile ? (this.ac.fixedGear ? 'Flaps up' : 'Gear up') + ' when you are ready' : 'G for ' + (this.ac.fixedGear ? 'flaps' : 'gear')}`, 5);
    this.turnaround(dt);
    if (!was && s.onGround && s.touch !== null && !s.event) this.say(`${s.touch < 1.4 ? 'Greased it' : s.touch < 3.9 ? 'Good landing' : 'Hard landing'}. ${fpm(s.touch)} ft/min${s.speed > 12 && !(this.ops === 'carrier' && this.site === 'ship') ? `. Hold ${this.mobile ? 'Brake' : 'Space to brake'}` : ''}`, 5);
    if (s.event) { const e = s.event; s.event = ''; if (e === 'cat') { this.say('Launch!', 1.5); for (let k = 0; k < 14; k++) this.puffs.add(s.pos.clone().add(V(rnd(2), -s.h0, rnd(8))), V(rnd(3), 2, rnd(3)), 1.6, 1.5, 7, [0.95, 0.97, 1], [0.85, 0.88, 0.9]); } else if (e.startsWith('trap')) { this.say(this.boat.grade(+e[4]), 6); career.traps++; if (this.boat.last === 'Perfect') career.perfect++; } else if (e === 'snap') this.say('Too heavy. The wire snapped. Full throttle!', 4); else if (e === 'bolter') this.say('Missed the wires. Full throttle, go round', 4); }
    if (!was && !s.onGround && lift > 0.03 && s.jet <= 0 && !i.hover) { i.gearDown = false; this.say(this.canTank && s.fuel < 0.7 ? 'Flying. Call the tanker to top up' : 'Flying on the wings', 4); }
    this.refresh(dt); this.fight(dt); this.scan(dt); this.chatter(dt); this.boat.update(dt); { const b = this.boat.now; this.land.guide(this.boat.aid === 'paddles' && this.ops === 'carrier' ? 'paddles' : 'ball', b ? clamp(b.up / 1.1, -1, 1) : 0, b ? clamp(b.side / 22, -1, 1) : 0, !!b?.wave, b ? b.d : 400, this.t); } this.sortie?.update(dt);
  }

  /** Stop at any base after landing and the ground crew rearm, refuel and patch it up. */ private stopT = 0;
  /** The cockpit's ground-crew card: on a mission they ask what you want this time. */ crewCall?: () => void; /** what it took off with */ readonly first: Spec;
  /** Stopped on a base, not out in a field. */ private get parked() { const s = this.sim; return s.onGround && s.touch !== null && s.speed <= 1 && !s.end && !s.c.floats && !(ground(s.pos.x, s.pos.z).kind === 'grass' && this.home.distanceTo(s.pos) > 950); }
  /** A forward base nobody has stocked yet. */ private get bare() { return !!this.sortie && ['dirt', 'farp'].includes(this.site) && !front.stocked && this.home.distanceTo(this.sim.pos) < 950; }
  /** A ground crew here can turn this plane round with a new load, mid-mission. */ get crewHere() { return !!this.crewCall && !!this.sortie && (this.spec.kind === 'modular' || this.spec.kind === 'bomber') && this.parked && !this.bare; }
  /** Rearm with a new load: fuel, repairs, ammunition, and whatever you picked. */
  refit(s: Spec) { this.spec = s; this.build(); this.rearm(); this.sortie?.again(); this.stopT = 99; }
  private rearm() { const s = this.sim; this.dmg.clear(); this.ammo = { none: 0, mg: 900, cannon: 420, rotary: 700 }[this.gunKind()]; s.retune(this.craft()); s.fuel = Math.max(s.fuel, Math.min(s.c.fuel0, this.sortie?.m.fuel ?? 1)); this.hp = 100; this.flares = this.spec.kind !== 'delivery' && this.spec.flares ? 8 : 0; this.friends.reset(false); this.say(`Rearmed and refuelled. ${this.mobile ? 'Steer with the stick and throttle up' : 'Ready to go again'}`, 5); }
  private turnaround(dt: number) {
    const s = this.sim; if (!this.parked) { this.stopT = 0; return; } const was = this.stopT; this.stopT += dt; const gone = this.ac.rack.some((r) => r.node.g.userData.gone), bare = this.bare;
    if (this.crewHere && this.sortie!.turnable) { if (was < 1.2 && this.stopT >= 1.2) this.crewCall!(); return; } const need = !bare && (gone || s.fuel < s.c.fuel0 - 0.04 || this.hp < 99 || this.ammo < 60); if (bare && was < 0.8 && this.stopT >= 0.8) this.say('Nothing here yet. It needs a delivery first', 4);
    if (was < 0.8 && this.stopT >= 0.8 && need) this.say('Ground crew are on it', 3); if (was < 4 && this.stopT >= 4) { if (need) { if (gone) this.build(); this.rearm(); } }
  }

  // ---------------------------------------------------------------- tanker
  private drogue(k: Tanker, o = V()) { const f = V(Math.sin(k.heading), 0, Math.cos(k.heading)), r = V(-f.z, 0, f.x); return o.copy(k.pos).addScaledVector(f, -44).addScaledVector(r, 11.5).add(V(Math.sin(this.t * 0.7) * 0.5, -6.5 + Math.sin(this.t * 1.1) * 0.35, 0)); }
  callTanker() {
    const s = this.sim; if (!this.canTank || s.onGround || this.tanker) return; const S: Geo[] = [], a = (k: PalKey, ...q: Geo[]) => q.forEach((g) => S.push(solid(g, k)));
    a('lgrey', revolve([[19, 0], [18, 1.1], [15.5, 2], [11, 2.4], [-9, 2.4], [-17, 1.2], [-20, 0.2]], 20)); a('visor', box(2.4, 0.8, 1.2, V(0, 1.25, 16.3), [0.5, 0, 0])); a('orange', revolve([[-11.5, 2.2], [-12.5, 2.04]], 20).scale(1.02, 1.02, 1));
    for (const q of [1, -1]) { a('lgrey', bar(V(q * 1.5, -0.6, 4), V(q * 19, 1.2, -8), 0.5, 4, 0.2).applyMatrix4(new THREE.Matrix4()), box(1, 0.1, 0.1, V(q * 2, 0, 0))); const w = new THREE.BufferGeometry(), P = [[q * 1.5, -0.5, 6.5], [q * 20, 1.3, -7], [q * 20, 1.25, -9.2], [q * 1.5, -0.6, -2]], up = P.map((p) => [p[0], p[1] + 0.35, p[2]]), v: number[] = []; for (const [A, B, C] of [[0, 1, 2], [0, 2, 3]]) { v.push(...up[A], ...(q > 0 ? up[B] : up[C]), ...(q > 0 ? up[C] : up[B])); v.push(...P[A], ...(q > 0 ? P[C] : P[B]), ...(q > 0 ? P[B] : P[C])); } w.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2)); w.setIndex([...Array(v.length / 3).keys()]); w.computeVertexNormals(); a('lgrey', w);
      for (const x of [7, 12.5]) { a('white', revolve([[2.2, 0.75], [1.6, 1.05], [-1.2, 0.9], [-2.6, 0.45]], 14).translate(q * x, -1.1 + x * 0.04, 4.6 - x * 0.62)); a('dark', tube(0.72, 2.15, 2.1, 14).translate(q * x, -1.1 + x * 0.04, 4.6 - x * 0.62)); } a('orange', revolve([[1.6, 0], [1.2, 0.45], [-1.6, 0.4], [-2, 0.1]], 12).translate(q * 11.5 * 1, -0.35, -5.6)); a('lgrey', box(6, 0.25, 2.6, V(q * 3.6, 0.9, -17.4), [0, q * 0.35, 0])); } a('lgrey', box(0.35, 6.2, 3.4, V(0, 4.4, -17), [-0.35, 0, 0])); a('orange', box(0.37, 1.4, 2.9, V(0, 7, -17.9), [-0.35, 0, 0]));
    const o = new THREE.Mesh(merge(S), this.kit.solidMat), hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3)); const hose = new THREE.Line(hg, new THREE.LineBasicMaterial({ color: 0x16181a })); hose.frustumCulled = false; const cone = new THREE.Mesh(merge([solid(revolve([[0.5, 0.1], [0.1, 0.14], [-0.35, 0.55], [-0.4, 0.5], [0.05, 0.1]], 16), 'white'), solid(revolve([[-0.3, 0.5], [-0.36, 0.56]], 16), 'orange')]), this.kit.solidMat);
    const h = s.heading, ahead = V(Math.sin(h), 0, Math.cos(h)), speed = clamp(Math.max(s.stall(0) * (this.canTank ? Math.sqrt((s.c.dry + s.c.fuelKg) / s.mass) : 1) * 1.32, 88), 70, Math.min(s.c.vMax, s.c.vLimit) * 0.7), pos = s.pos.clone().addScaledVector(ahead, 500 + clamp(Math.max(0, s.speed - speed) ** 2 / 44, 450, 2200)); pos.y = Math.max(s.pos.y + 30, 620, this.clear(pos, ahead));
    this.scene.add(o, hose, cone); this.tanker = { o, hose, cone, pos, vel: ahead.multiplyScalar(speed), heading: h, speed, t: 0, link: false, join: false, leaving: false, tug: 0, tip: V() }; this.input.gearDown = false; this.say('Tanker ahead. Point at it, then let go of the stick', 6);
  }
  /** Safe height for the next few kilometres. */
  private clear(p: THREE.Vector3, d: THREE.Vector3) { let h = 0; for (let k = 0; k < 8; k++) h = Math.max(h, height(p.x + d.x * k * 450, p.z + d.z * k * 450)); return h + 330; }
  private dismiss(now = false) { const k = this.tanker; if (!k) return; if (!now) { k.leaving = true; k.link = false; k.t = 0; return; } this.scene.remove(k.o, k.hose, k.cone); for (const q of [k.o, k.hose, k.cone] as THREE.Mesh[]) q.geometry.dispose(); (k.hose.material as THREE.Material).dispose(); this.tanker = null; }
  private moveTanker(dt: number) {
    const k = this.tanker; if (!k || !dt) return; k.t += dt; const far = Math.hypot(k.pos.x, k.pos.z), f = V(Math.sin(k.heading), 0, Math.cos(k.heading));
    // it heads home only once it's done: while you join and take fuel it holds a straight line, or you'd be dragged round its turn
    if (far > 8500 && k.leaving) { const want = Math.atan2(-k.pos.x, -k.pos.z); let d = want - k.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); k.heading += clamp(d, -0.03, 0.03) * dt; }
    const y = k.leaving ? k.pos.y + 60 : Math.max(620, this.clear(k.pos, f)), vy = clamp((y - k.pos.y) * 0.12, -6, k.leaving ? 14 : 9), sp = k.speed + (k.leaving ? Math.min(60, k.t * 9) : 0); k.vel.lerp(f.multiplyScalar(sp).setY(vy), 1 - Math.exp(-dt * 0.8)); k.pos.addScaledVector(k.vel, dt);
    k.o.position.copy(k.pos); k.o.rotation.set(-0.02, k.heading, Math.sin(this.t * 0.4) * 0.012, 'YXZ'); if ((k.leaving && k.t > 14) || k.pos.distanceTo(this.sim.pos) > 9000) this.dismiss(true);
  }
  /** Joining and taking fuel. Hands off the stick, the plane flies itself onto the hose; a firm pull breaks away. Returns true when it did the flying. */
  private refuel(dt: number) {
    const k = this.tanker, s = this.sim, i = this.input; if (!k || s.end) return false; const D = this.drogue(k, k.tip), tip = this.ac.tip!.clone().add(this.ac.body.position); let flown = false;
    const gap = k.pos.clone().sub(s.pos), dist = gap.length(), front = gap.dot(this.fwd()) / Math.max(dist, 1), q = V(0, 1, 0), at = D.clone().sub(tip.applyAxisAngle(q, k.heading)); // where the plane has to be for the probe to sit in the basket
    if (k.leaving) { this.hang(k, D); return false; }
    const pushed = !i.free && Math.max(Math.abs(i.roll), Math.abs(i.pitch)) > 0.45; k.tug = pushed ? k.tug + dt : 0; if (pushed) k.join = false;
    if (k.link && k.tug > 0.2) { k.link = false; this.say(`Broke away with ${Math.round(s.fuel * 100)}% fuel`, 3); }
    if (!s.onGround && s.jet <= 0 && i.free && dist < 3200 && (k.join || front > 0.3 || dist < 170)) { k.join = true;
      const back = at.clone().addScaledVector(k.vel.clone().normalize(), -26).add(V(0, -2, 0)), off = s.pos.clone().sub(at), behind = -off.dot(k.vel.clone().normalize()), wide = Math.hypot(off.x + 0, off.y, off.z) - Math.abs(behind), lined = k.link || (behind > -1 && behind < 45 && off.addScaledVector(k.vel.clone().normalize(), behind).length() < 2.6); void wide;
      const n = Math.max(1, Math.ceil(dt / 0.0085)); for (let j = 0; j < n; j++) s.formate(dt / n, lined ? at : back, k.vel); flown = true; if (!k.link && s.pos.distanceTo(at) < 0.9) { k.link = true; this.say('Contact. Taking fuel', 3); }
    }
    if (k.link) { s.pos.lerp(at, 1 - Math.exp(-dt * 5)); s.fuel = Math.min(1, s.fuel + dt * 0.1); if (s.fuel >= 0.999) { s.fuel = 1; this.dismiss(); this.say(`Full. Now ${(s.mass / 1000).toFixed(1)} t`, 5); } }
    this.hang(k, k.link ? this.world(this.ac.tip!) : D); return flown;
  }
  private hang(k: Tanker, end: THREE.Vector3) { const f = V(Math.sin(k.heading), 0, Math.cos(k.heading)), r = V(-f.z, 0, f.x), a = k.pos.clone().addScaledVector(r, 11.5).addScaledVector(f, -7.5).add(V(0, -0.4, 0)), P = k.hose.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < 13; i++) { const t = i / 12, p = a.clone().lerp(end, t); p.y -= Math.sin(t * Math.PI) * 1.6; P.setXYZ(i, p.x, p.y, p.z); } P.needsUpdate = true; k.cone.position.copy(end); k.cone.rotation.set(0, k.heading, 0); }

  // ---------------------------------------------------------------- who is where
  /** 0 to 1: a glimpse on its way to being spotted. Down low it takes them longer to be sure. */ glimpse = 0; /** somebody is near enough to see you but there's a hill in the way */ hid = false;
  private scan(dt = 0) {
    const A = this.aware, s = this.sim, f = this.fwd();
    if (A.link && (this.linkT -= dt || 1) < 0) { this.linkT = 0.5; this.linked.clear(); const o = this.ours.position; if (this.ours.visible) for (const t of this.targets) if (t.kind === 'air' && t.dead <= 0 && t !== this.awacs && t.pos.distanceTo(o) < 42000 && (t.pos.y - Math.max(0, height(t.pos.x, t.pos.z)) > 300 || this.sees(o, t.pos, 30))) this.linked.add(t); } else if (!A.link) this.linked.clear();
    const lit = eyes(this.when), L: { t: Target; d: number; w: number; rank: number; by: 'radar' | 'eyes' | 'tcs' | 'irst' | 'link' | 'known' }[] = [];
    for (const t of this.targets) { if (t.dead > 0 || !this.war.known(t)) continue; const g = t.pos.clone().sub(s.pos), d = g.length(), a = g.angleTo(f), look = d < (A.crew === 'two' ? (this.spec.kind === 'modular' && normalise(this.spec).abreast ? 4200 : 5000) : 3500) && (a < 1.2 || A.crew === 'two'), air = t.kind === 'air';
      const by = A.radar > 0 && d < A.range && (A.round || a < A.cone) ? 'radar' : look || (!A.radar && d < 6500 && a < 0.7) ? 'eyes' : A.irst && air && a < 1.0 && d < A.irst * clamp(t.hot ?? 1, 0.6, 1.6) * (t.pos.y - Math.max(0, height(t.pos.x, t.pos.z)) < 250 ? 0.6 : 1) ? 'irst' : A.tcs && a < 0.26 && d < A.tcs * (air ? 1 : 0.6) * lit && this.sees(s.pos, t.pos, 4) ? 'tcs' : this.linked.has(t) ? 'link' : t.job || t === this.awacs || (t.found && d < 24000) ? 'known' : null;
      if (!by) continue; L.push({ t, d, w: d * (1.9 - 0.9 * Math.cos(a)) * (this.want === 'any' || t.kind === this.want ? 1 : 3) * (by === 'link' || by === 'known' ? 1.4 : 1), rank: 0, by }); }
    L.sort((a, b) => a.w - b.w); L.forEach((q, i) => (q.rank = i)); this.seen = L;
    let raw = false; this.hid = false; const low = this.low, near = this.notice, dark = lit; if (!s.onGround) for (const t of this.targets) { // near enough to notice you, and nothing in the way
      if (t.dead > 0 || !(t.kind === 'air' || (t.emit && !t.site))) continue; const r = t === this.awacs ? this.spot * 1.3 * lerp(1, 0.2, low) : t.kind === 'air' ? Math.max(near, this.glow.smoke * 7000 * (1 - 0.6 * low)) * dark * (this.veil(t.pos, s.pos) ? 0.12 : 1) : near; if (t.pos.distanceTo(s.pos) > r) continue; if (this.sees(t.pos.clone().setY(t.pos.y + 4), s.pos, MASK)) { raw = true; break; } this.hid = true;
    }
    this.glimpse = raw ? Math.min(1, this.glimpse + (dt || 1) / (0.4 + 1.3 * low)) : Math.max(0, this.glimpse - dt / 1.5); this.spotted = raw && (this.spotted || this.glimpse >= 1); if (raw) this.hid = false;
  }
  /** The back-seater talks. */
  private chatter(dt: number) {
    const A = this.aware, s = this.sim; this.call -= dt; if (A.crew !== 'two' || this.call > 0 || this.note.t > 0 || s.onGround || s.end || this.input.gearDown || this.tanker) return; const sea = this.spec.kind === 'patrol' && this.spec.role === 'sub', m = this.seen.find((q) => (sea ? q.t.job : q.t.kind === (this.want === 'ground' ? 'ground' : 'air')) && !this.told.has(q.t) && q.d < 7000); if (!m) { this.call = 4; if (this.told.size) this.told.clear(); return; }
    this.told.add(m.t); this.call = 8; const g = m.t.pos.clone().sub(s.pos), a = s.heading - Math.atan2(g.x, g.z), h = (Math.round((((a * 180) / Math.PI + 720) % 360) / 30) + 11) % 12 + 1, e = g.y / m.d; this.say(`${this.spec.kind === 'bomber' ? 'Navigator' : this.spec.kind === 'patrol' ? 'Crew' : 'RIO'}: ${m.t.name.toLowerCase()}, ${h} o'clock${e > 0.12 ? ' high' : e < -0.12 ? ' low' : ''}, ${far(m.d)}`, 3.5);
  }
  /** Everything that only depends on where the plane is now. */
  private refresh(dt = 0) {
    const s = this.sim, i = this.input;
    s.attitude(this.ac.group.quaternion); this.ac.group.position.copy(s.pos);
    this.bayT -= dt; const st = this.st; st.r = ease(st.r, i.roll, 12, dt); st.p = ease(st.p, i.pitch, 12, dt); st.hook = ease(st.hook, this.ops === 'carrier' && this.input.gearDown && (!s.onGround || s.trap > 0) && this.site === 'ship' ? 1 : 0, 5, dt); st.probe = ease(st.probe, this.tanker && !this.tanker.leaving ? 1 : 0, 3, dt); st.burn = ease(st.burn, s.jet > 0.1 ? 0.35 + 0.3 * s.power : s.c.prop || s.fuel <= 0 ? 0 : s.c.burner ? clamp((s.power - 0.82) / 0.1) + 0.12 * s.power : 0.25 + 0.75 * s.power, 8, dt);
    if (this.spread > 0 && dt) { this.spread = Math.max(0, this.spread - dt / 2.8); if (!this.spread) { s.hold = false; this.ready(); } }
    const spec = this.spec, swings = this.ac.swing.length > 0, sweep = swings ? this.sw : 0; if (swings) { // speed sweeps them back, pulling brings them forward for the turn, and they take their time about it
      const least = clamp((s.kmh * 1.1 - 1000) / 1600), ask = s.onGround || i.gearDown ? 0 : Math.max(least, clamp((s.kmh - 430) / 650) - 0.5 * clamp(Math.max(i.pitch, Math.abs(i.roll) * 0.7, (s.n - 1.5) / 5))), pace = clamp((ask - this.sw) * 1.2, -0.13, 0.13);
      this.swV += clamp(pace - this.swV, -0.16 * dt, 0.16 * dt); this.sw = dt ? clamp(this.sw + this.swV * dt) : clamp((s.kmh - 430) / 650) * (s.onGround || i.gearDown ? 0 : 1); if (!dt) this.swV = 0; if (this.spread > 0) { this.sw = smooth(0, 1, this.spread); this.swV = 0; }
      if (Math.abs(this.sw - this.swSet) > 0.06) s.retune(this.craft()); } st.doors = ease(st.doors, this.bayT > 0 ? 1 : 0, 6, dt);
    rig(this.ac, this.kit, { explode: 0, gear: s.gear, doors: spec.kind === 'delivery' ? 0 : st.doors, power: this.inside && s.speed > 15 ? Math.max(0.72, 0.5 + s.power * 0.5) : s.power > 0.02 || s.speed > 30 ? 0.5 + s.power * 0.5 : 0, sweep, droop: st.droop * (s.onGround ? 1 : 0) - (s.onGround ? 0 : clamp(s.n / 9, -0.3, 1)), hot: clamp((s.hot - 0.85) * 2.4), burn: st.burn, roll: st.r, pitch: st.p, yaw: s.onGround ? st.r : st.r * 0.4, flap: s.flap, jet: s.jet, fold: smooth(0, 1, this.spread), hook: st.hook, probe: st.probe, brake: s.slab, seat: this.inside }, this.t, dt);
    if (spec.kind === 'bomber') for (const r of this.ac.rack) if (!r.node.g.userData.gone) r.node.g.visible = st.doors > 0.02; // nobody sees them behind closed doors
    if (this.dmg.faults.has('engine') && this.twin && this.ac.flames.length > 1) this.ac.flames[0].g.visible = false; this.ac.group.updateMatrixWorld(true); this.camera(dt || 1);
    this.land.update(s.pos, this.cam.position, s.heading, s.end ? 1e4 : s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y, this.ac.size, this.t, this.cam, s.vel, dt); if (this.when.air !== 'clear') this.lamps(); if (this.when.hour !== 'day' && dt) this.beacons();
    this.sun.position.copy(s.pos).addScaledVector(this.land.sunDir, 60); this.sun.target.position.copy(s.pos); this.sun.target.updateMatrixWorld();
    this.puffs.tick(this.t, this.r.domElement.height / 2 / Math.tan((this.cam.fov * Math.PI) / 360));
  }
  private fight(dt: number) {
    const s = this.sim;
    this.fall(dt); if (!s.end) { this.dmg.update(this.ac); if (this.dmg.faults.has('tank') && !s.onGround && s.fuel > 0.1) s.fuel = Math.max(0.1, s.fuel - dt * 0.0035); } this.hunt(dt); this.moveTargets(dt); this.flyFlak(dt); this.friends.update(dt); this.seek(dt); this.bombRun(); this.lase(); if (this.more > 0 && (this.moreT -= dt) <= 0 && (this.st.doors > 0.6 || s.end)) { this.moreT = 0.13; this.more--; this.release(this.moreGoal); } this.gunners(dt); this.guns(dt); this.rockets(dt); this.flyBullets(dt); this.flyShots(dt);
    this.stream();
    if (s.c.thin && s.speed > 1050 && !s.end) { const g = clamp((s.speed - 1050) / 600), L = this.ac.size.len; for (const [x, z] of [[0, 0.5], [0.9, 0.36], [-0.9, 0.36], [2.6, 0.1], [-2.6, 0.1]]) this.puffs.add(this.ac.group.localToWorld(V(x, 0.1, z * L - 0.4)), s.vel, 0.05, 1.3, 0.9, [3.2 * g, 1.1 * g, 0.3 * g], [1.6 * g, 0.4 * g, 0.1 * g]); } // the skin glows past Mach 3
    if (!s.end && s.speed > 60 && s.n > 4.2 && !s.onGround) for (const e of [1, -1]) for (let j = 0; j < 3; j++) this.puffs.add(this.ac.group.localToWorld(V(e * this.ac.size.span * 0.485, 0, -1.2)).addScaledVector(s.vel, -dt * (j / 3)), s.vel.clone().multiplyScalar(0.03), 0.55, 0.22, 0.75, [0.96, 0.98, 1], [0.9, 0.94, 0.97]);
    if (s.onGround && this.input.brake && s.speed > 14 && s.agl() < 1 && !s.c.floats && !s.trap && Math.random() < dt * 40) for (const e of [1, -1]) this.puffs.add(this.ac.group.localToWorld(V(e * Math.min(1.6, this.ac.size.span * 0.12) + rnd(0.3), 0, 0)).setY(s.pos.y - s.h0 + 0.25), s.vel.clone().multiplyScalar(0.3).setY(1.2), 0.9, 0.5, 2.6, [0.8, 0.82, 0.84], [0.62, 0.64, 0.66]);
    if (s.reverse > 0.5 && s.onGround && Math.random() < dt * 45) for (const e of [1, -1]) this.puffs.add(this.ac.group.localToWorld(V(e * 1.4, 0.3, -this.ac.size.len * 0.36)), s.vel.clone().multiplyScalar(1.25).add(V(rnd(5), 3, rnd(5))), 0.8, 0.8, 4.2, [0.72, 0.68, 0.6], [0.62, 0.58, 0.5]); // reverse thrust blows forward
    if (this.input.dump && !s.end) for (const e of [1, -1]) this.puffs.add(this.ac.group.localToWorld(V(e * this.ac.size.span * 0.42, -0.1, -1.5)), V(rnd(1), -1, rnd(1)), 1.6, 0.4, 3.2, [0.9, 0.93, 0.95], [0.8, 0.84, 0.87]);
    if (s.wash > 0.05 && !s.end && Math.random() < 0.75) { const g = ground(s.pos.x, s.pos.z), a = Math.random() * 6.283, wet = g.kind === 'water', c = wet || g.kind === 'deck' ? [0.9, 0.94, 0.97] : [0.5, 0.45, 0.36]; this.puffs.add(V(s.pos.x + Math.cos(a) * 3, g.y + 0.5, s.pos.z + Math.sin(a) * 3), V(Math.cos(a) * 17 * s.wash, 1.5, Math.sin(a) * 17 * s.wash), 1.3, 0.8, 3.6 * s.wash + 1, c, c); }
    // smoke from the display pods, a hot engine, dust on grass
    this.trailT -= dt; if (this.trailT <= 0 && !s.end) { this.trailT = 0.03; const gap = this.mobile ? 3.4 : 2.2, m = clamp(Math.ceil((s.speed * Math.max(dt, 0.03)) / gap), 1, 12); if (this.ac.smoke.length && s.speed > 25) this.ac.smoke.forEach((p, k) => { const w = this.world(p); for (let j = 0; j < m; j++) this.puffs.add(w.clone().addScaledVector(s.vel, (-j / m) * Math.max(dt, 0.03)), V(rnd(0.5), rnd(0.5), rnd(0.5)), this.mobile ? 3.6 : 5.5, 1.1, 5.5, k % 2 ? [0.10, 0.25, 0.75] : [0.95, 0.25, 0.05], k % 2 ? [0.3, 0.45, 0.8] : [0.95, 0.5, 0.3]); }); if (this.glow.smoke > 0.04 && s.speed > 25 && !this.dmg.faults.has('engine')) { const g = this.glow.smoke, oily = this.plume.oily, P = this.ac.flames.length ? this.ac.flames.map((n) => n.g.getWorldPosition(V())) : this.ac.props.map((q) => q.spin.g.getWorldPosition(V()).addScaledVector(this.fwd(), -1.6).add(V(0, -0.2, 0))), c = oily ? [0.5, 0.53, 0.58] : [0.12, 0.125, 0.135], e = oily ? [0.68, 0.71, 0.75] : [0.3, 0.315, 0.34], n = P.length > 4 ? P.length / 2 : P.length, step = Math.max(dt, 0.034), s0 = (oily ? 0.5 : 1.15) + 0.8 * g, most = clamp(Math.ceil((s.speed * step) / (s0 * 0.55)), 1, Math.floor((this.mobile ? 16 : 28) / n)), back = s.vel.clone().normalize(); for (const [j, p] of P.entries()) { if (P.length > 4 && j % 2) continue; for (let k = 0; k < most; k++) this.puffs.add(p.clone().addScaledVector(s.vel, (-(k + Math.random() * 0.4) / most) * step).addScaledVector(back, -1), V(rnd(0.5), rnd(0.5), rnd(0.5)), (this.mobile ? 1.5 : 2.4) * (0.4 + 0.8 * g), Math.max(s0, ((s.speed * step) / most) * 1.5), (oily ? 0.9 : 1.6) + 3.8 * g, c, e, clamp((oily ? 0.1 : 0.08) + g * 0.95)); } } this.bleed(Math.max(dt, 0.034)); if (s.hot > 1) this.puffs.add(this.world(V(0, 0.2, this.cz - 4)), V(rnd(1), 1, rnd(1)), 2.2, 1, 5, s.fire > 0 ? [2.6, 1, 0.2] : [0.2, 0.2, 0.2], [0.1, 0.1, 0.1]); if (s.onGround && s.speed > 12 && ground(s.pos.x, s.pos.z).kind !== 'runway') for (const e of [1, -1]) this.puffs.add(this.ac.group.localToWorld(V(e * (this.ac.contact[1].x ? Math.abs(this.ac.contact[1].x) : 1.1), 0, -1.6)).setY(s.pos.y - s.h0 + 0.3), V(rnd(1), 1.6, rnd(1)), 0.9, 0.5, 2.8, s.c.floats ? [0.9, 0.95, 1] : [0.42, 0.36, 0.26], s.c.floats ? [0.8, 0.88, 0.92] : [0.5, 0.45, 0.36]); }
    if (s.end && !this.boomed) { this.boomed = true; const w = ground(s.pos.x, s.pos.z).kind === 'water'; this.ac.group.visible = false; this.boom(s.pos, 46, w && s.pos.y < 20); this.lost = true; this.gunOn = false; this.note.t = 0; const b = s.vel.clone().setY(0).normalize().multiplyScalar(-85), p = s.pos.clone().add(b).add(V(b.z * 0.4, 34, -b.x * 0.4)); p.y = Math.max(p.y, height(p.x, p.z) + 12); this.cam.position.copy(p); this.lostA = Math.atan2(p.z - s.pos.z, p.x - s.pos.x) - this.t * 0.25; }
  }
  /** Wingtip lights, and the glow of other people's engines. */
  private beacons() { const s = this.sim, w = this.ac.size.span * 0.49, on = (p: THREE.Vector3, v: THREE.Vector3, c: number[], r: number) => this.puffs.add(p, v, 0.04, r, r, c, c); if (!s.end) { on(this.world(V(w, 0.1, this.cz - 1)), s.vel, [3, 0.15, 0.08], 0.5); on(this.world(V(-w, 0.1, this.cz - 1)), s.vel, [0.1, 2.6, 0.4], 0.5); } for (const t of this.targets) if (t.kind === 'air' && t.dead <= 0) { const d = t.pos.distanceTo(s.pos); if (d < 5000) on(t.pos.clone().addScaledVector(t.vel, -t.r / Math.max(40, t.vel.length())), t.vel, [3.4, 1.5, 0.5], 1.3 + d / 900); } }
  /** Smoke, vapour and fire from whatever is broken. */
  private bleed(step: number) {
    const s = this.sim, F = this.dmg.faults, at = (x: number, y: number, z: number) => this.world(V(x, y, z)), back = s.vel.clone().multiplyScalar(0.12), along = s.vel.clone().multiplyScalar(0.93), W = this.ac.size.span, puff = (p: THREE.Vector3, life: number, a: number, b: number, c: number[], d: number[], solid = 1, fire = false) => { const m = fire ? 2 : clamp(Math.ceil((s.speed * step) / (a * 0.9)), 1, 7); for (let k = 0; k < m; k++) this.puffs.add(p.clone().addScaledVector(s.vel, fire ? -0.01 * Math.random() : (-(k + Math.random() * 0.4) / m) * step), (fire ? along : back).clone().add(V(rnd(1), rnd(1), rnd(1))), life, fire ? a : Math.max(a, ((s.speed * step) / m) * 1.3), b, c, d, solid); };
    if (F.has('engine')) { const n = this.ac.flames[0], p = n ? n.g.getWorldPosition(V()) : this.ac.props[0] ? this.ac.props[0].spin.g.getWorldPosition(V()) : at(0, 0.2, this.cz - 4); puff(p, 1.8, 1, 5, [0.06, 0.055, 0.05], [0.2, 0.19, 0.18]); if (this.hp < 35) puff(p, 0.22, 1.7, 0.7, [4, 1.5, 0.3], [1.6, 0.4, 0.1], 0.9, true); }
    for (const [f, x] of [['wingL', 1], ['wingR', -1]] as const) if (F.has(f)) puff(at(x * W * 0.27, 0, this.cz - 1.5), 1, 0.6, 2.6, [0.35, 0.34, 0.33], [0.55, 0.54, 0.53]); if (F.has('tank') && s.fuel > 0.1) puff(at(W * 0.16, -0.1, this.cz - 2), 1.2, 0.9, 3, [0.62, 0.65, 0.68], [0.62, 0.66, 0.7], 0.6); if (this.hp < 22) { puff(at(0, 0.4, this.cz), 1.6, 1, 5, [0.05, 0.05, 0.05], [0.18, 0.17, 0.16]); puff(at(0, 0.4, this.cz), 0.2, 1.3, 0.5, [4, 1.6, 0.3], [1.6, 0.4, 0.1], 0.9, true); }
  }
  /** Shot down but not gone: they fall, burning, until they hit something. */ private wrecks: { o: THREE.Object3D; vel: THREE.Vector3; spin: THREE.Vector3; t: number; r: number }[] = [];
  private fall(dt: number) { this.wrecks = this.wrecks.filter((w) => { w.t += dt; w.vel.y -= 9.8 * dt; w.vel.multiplyScalar(1 - 0.12 * dt); w.o.position.addScaledVector(w.vel, dt); w.o.rotateX(w.spin.x * dt); w.o.rotateZ(w.spin.z * dt); if (Math.random() < dt * 45) { this.puffs.add(w.o.position.clone(), V(rnd(2), 2, rnd(2)), 2.6, w.r * 0.3, w.r * 1.2, [0.05, 0.05, 0.05], [0.2, 0.19, 0.18]); this.puffs.add(w.o.position.clone(), w.vel.clone().multiplyScalar(0.6), 0.3, w.r * 0.35, w.r * 0.2, [4, 1.5, 0.3], [1.5, 0.4, 0.1]); } const p = w.o.position, y = height(p.x, p.z); if (p.y > Math.max(0, y) && w.t < 25) return true; this.boom(p.clone().setY(Math.max(0, y) + 1), w.r * 4, y < 0); this.scene.remove(w.o); return false; }); }
  private camera(dt: number) {
    const s = this.sim, asp = this.cam.aspect, sz = this.ac.size; this.cam.fov = (asp < 1 ? 66 : 54) + clamp(s.speed / 500) * 8; this.cam.updateProjectionMatrix();
    if (this.lost) { const a = this.lostA + this.t * 0.25; const p = s.pos.clone().add(V(Math.cos(a) * 92, 36, Math.sin(a) * 92)); p.y = Math.max(p.y, height(p.x, p.z) + 6); this.cam.position.lerp(p, 1 - Math.exp(-dt * 2)); this.cam.up.set(0, 1, 0); this.cam.lookAt(s.pos); return; }
    const wobble = (k: number) => Math.sin(this.t * 31 * k) * 0.6 + Math.sin(this.t * 53 * k + 1) * 0.4, j = s.shake + this.ouch * 1.6;
    if (this.inside) { const att = this.ac.group.quaternion; this.cam.position.copy(this.eye).applyQuaternion(att).add(s.pos); this.cam.quaternion.copy(att).multiply(SEAT); if (j > 0.01) { this.cam.position.y += wobble(1) * j * 0.02; this.cam.rotateX(wobble(1.2) * j * 0.004); } this.cab?.update(dt, this); return; }
    // chase: follow the path, lean only part of the way with the wings, and ease in and out of every move
    const low = s.onGround || s.hovering, want = new THREE.Quaternion(); if (low) want.setFromAxisAngle(V(0, 1, 0), s.heading); else { const b = s.bank(), w = clamp((1.75 - Math.abs(b)) / 0.5) * clamp((0.95 - Math.abs(s.vel.y) / Math.max(s.speed, 1)) / 0.15); want.copy(s.q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -b * 0.6 * w)); }
    const k = 1 - Math.exp(-dt * (low ? 9 : 17)); this.camR.slerp(want, k); this.camQ.slerp(this.camR, k);
    // tilt the picture about the line of sight. Tilting it with the plane would swing the view the wrong way as a turn begins
    const cq = this.camQ, rx = V(1, 0, 0).applyQuaternion(cq), uy = V(0, 1, 0).applyQuaternion(cq), fy = V(0, 0, 1).applyQuaternion(cq).y, tilt = low ? 0 : Math.atan2(rx.y, uy.y) * clamp((0.95 - Math.abs(fy)) / 0.15) * clamp((1.2 - Math.abs(Math.atan2(rx.y, uy.y))) / 0.3), flat = cq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -tilt));
    const acc = dt > 0 && dt < 0.5 ? (s.speed - this.vLast) / dt : 0; this.vLast = s.speed; this.pull += (clamp(acc / 30, -0.5, 1) - this.pull) * (1 - Math.exp(-Math.min(dt, 0.1) * 3));
    const th = Math.tan((this.cam.fov * Math.PI) / 360), d = (Math.max(sz.len * 1.5, (sz.span * (asp < 1 ? 0.68 : 0.56)) / (th * asp)) + 2) * (1 + this.pull * 0.13), m = j * 0.13;
    this.cam.position.copy(s.pos).add(V(wobble(1.3) * m, sz.height * 0.62 + d * 0.13 + wobble(1) * m, -d).applyQuaternion(flat)); const gy = Math.max(0, height(this.cam.position.x, this.cam.position.z), shipAt(this.cam.position.x, this.cam.position.z)) + 1.2; if (this.cam.position.y < gy) this.cam.position.y = gy;
    this.cam.quaternion.copy(flat).multiply(FLIP).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -tilt));
  }
  /** Specks in the air streaming past: without them high and fast looks like standing still. */
  private stream() {
    const a = this.motes.geometry.attributes.position as THREE.BufferAttribute, c = this.cam.position, v = this.sim.vel, sp = this.sim.speed, e = v.clone().multiplyScalar(0.011); this.motes.visible = sp > 35 && !this.sim.end; (this.motes.material as THREE.LineBasicMaterial).opacity = clamp((sp - 35) / 260) * 0.26; if (!this.motes.visible) return;
    this.moteP.forEach((p, i) => { for (const [k, r] of [['x', 70], ['y', 45], ['z', 110]] as const) { const q = p[k] - c[k]; if (q > r || q < -r) p[k] = c[k] + ((((q + r) % (2 * r)) + 2 * r) % (2 * r)) - r; } a.setXYZ(i * 2, p.x, p.y, p.z); a.setXYZ(i * 2 + 1, p.x - e.x, p.y - e.y, p.z - e.z); }); a.needsUpdate = true;
  }
  draw(w: number, h: number) {
    const a = w / h; if (Math.abs(a - this.cam.aspect) > 1e-4 || !this.framed) { this.framed = true; this.cam.aspect = a; const x = this.inside ? 0 : a < 1 ? w * 0.045 : 0; this.cam.setViewOffset(w, h, x, h * (a < 1 ? (this.inside ? 0.1 : 0.07) : 0.03), w, h); this.cab?.fit(this.cam, w, h); } // lift the plane clear of the thumbs
     this.r.shadowMap.needsUpdate = !this.mobile; this.r.render(this.scene, this.cam); if (this.inside && !this.lost) { this.cab?.draw(this.r); this.mirrors?.draw(this, this.r, this.scene, w, h, this.mobile); }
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
  dispose() { this.dmg.dispose(); this.sortie?.clear(); this.mate?.dispose(); this.dismiss(true); this.war.dispose(); this.cab?.dispose(); this.mirrors?.dispose(); this.friends.dispose(); this.land.dispose(); this.ac.dispose(); this.env.dispose(); this.rocketG.dispose(); this.scene.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); }); }
}
const FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0, 0)));
const SEAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
