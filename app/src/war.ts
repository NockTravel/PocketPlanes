// The other side of the river: missile sites, bunkers, stores and a fleet far out to sea, all hidden until somebody finds them. Also the submarine, sonar buoys and the recon camera.
// What you find is kept between flights, so one plane can look and the next can strike.
import * as THREE from 'three';
import { V, bar, box, merge, revolve, tube, type Geo } from './geo';
import { solid, type PalKey } from './materials';
import { FARP, RUN, SHIP, STRIPS, crossing, height, river, valley } from './land';
import { normalisePatrol, patrolStats } from './patrol';
import type { Flight, Target } from './flight';
import { far } from './units';

const KEY = 'pocket-planes-war', clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** A radar with missiles: how far they reach, m, how sure it is of you, and seconds to the next shot */
export interface Sam { range: number; track: number; cool: number }
interface Buoy { o: THREE.Object3D; ring: THREE.Mesh; vy: number; wet: boolean; hear: number; next: number }
interface Fish { o: THREE.Object3D; pos: THREE.Vector3; h: number; t: number; /** what it is after */ goal?: Target }
const load = (): { seed: number; found: string[] } => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? ''); if (s && Number.isFinite(s.seed) && Array.isArray(s.found)) return s; } catch { /* first time, or no storage */ } return { seed: 1, found: [] }; };

export class War {
  sites: Target[] = []; sub!: Target; buoys: Buoy[] = []; /** buoys left */ stock = 0; /** white of the shutter, 1 to 0 */ flash = 0; /** surest radar on you, 0 to 1 */ eyed = 0; private fish: Fish[] = []; private mem = load(); private tick = 0; private toldT = 0; /** one launch at a time, whoever fires */ private calmT = 0; private shutter = 0; private heard = 0; private geo: THREE.BufferGeometry | null = null;
  constructor(private f: Flight) {}
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.mem)); } catch { /* fine without it */ } }
  get total() { return this.sites.length; } get found() { return this.sites.filter((t) => t.found).length; }
  private get role() { const s = this.f.spec; return s.kind === 'patrol' ? s.role : ''; }
  /** Camera reach or how far a buoy hears, m. */ private get see() { const s = this.f.spec; return s.kind === 'patrol' ? patrolStats(s).see * 1000 : 5200; }

  /** Everything the enemy has beyond the practice range. */
  place(add: (parts: [PalKey, Geo][], at: THREE.Vector3, r: number, hp: number, name: string) => Target) {
    const launcher = (n: number): [PalKey, Geo][] => { const q: [PalKey, Geo][] = [['olive', box(3, 1, 8, V(0, 1.2, 0))], ['olive', box(2.8, 1.9, 2, V(0, 2.3, 3.2))], ['visor', box(2.5, 0.7, 0.1, V(0, 2.6, 4.24))], ['tyre', box(3.2, 0.9, 7.4, V(0, 0.5, 0))], ['olive', box(2.6, 0.5, 2.4, V(0, 2, -1.6))], ['lgrey', box(2.4, 2.2, 2.2, V(9, 1.2, -3))], ['dark', bar(V(9, 2, -3), V(9, 6, -3), 0.2, 8)], ['white', box(3.4, 1.8, 0.3, V(9, 6.4, -2.8), [-0.25, 0, 0])]]; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.95; q.push(['white', bar(V(x, 2.1, -2.8), V(x, 5.2, 1.6), 0.3, 10)], ['red', bar(V(x, 5.2, 1.6), V(x, 5.75, 2.4), 0.3, 10, 0.03)]); } return q; };
    const bunker: [PalKey, Geo][] = [['grey', box(16, 5, 12, V(0, 2, 0))], ['lgrey', box(18, 1.2, 14, V(0, 4.8, 0))], ['dark', box(5, 3.2, 0.4, V(0, 1.6, 6.1))], ['olive', box(24, 2.4, 18, V(0, 0.4, -1))], ['dark', bar(V(6, 5, -3), V(6, 13, -3), 0.18, 6)]];
    const depot: [PalKey, Geo][] = [['crate', box(4, 3, 4, V(-9, 1.5, 4))], ['crate', box(4, 2.4, 4, V(-9, 1.2, -2))], ['olive', box(5, 2.6, 9, V(9, 1.8, 0))], ['tyre', box(5.2, 0.9, 8, V(9, 0.5, 0))]]; for (const z of [-5, 5]) depot.push(['white', revolve([[3.6, 0], [3.6, 3.4], [-3.6, 3.4], [-3.6, 0]], 18).rotateX(-Math.PI / 2).translate(0, 3.6, z)], ['red', revolve([[0.4, 3.45], [-0.4, 3.45]], 18).rotateX(-Math.PI / 2).translate(0, 5, z)]);
    const hull = (L: number, w: number): [PalKey, Geo][] => [['grey', box(w, 5, L, V(0, 2, 0))], ['grey', bar(V(0, 2, L / 2), V(0, 3.2, L / 2 + 13), w * 0.49, 4, 0.4)], ['red', box(w + 0.1, 1, L + 0.1, V(0, 0, 0))]];
    const ship: [PalKey, Geo][] = [...hull(62, 11), ['lgrey', box(8, 7, 16, V(0, 8, -6))], ['lgrey', box(5, 5, 8, V(0, 14, -5))], ['dark', bar(V(0, 15, -6), V(0, 27, -6), 0.35, 6)], ['white', box(6, 2.5, 8, V(0, 5.6, 18), [-0.2, 0, 0])]];
    const carrier: [PalKey, Geo][] = [['grey', box(30, 12, 220, V(0, 6, 0))], ['grey', bar(V(0, 7, 110), V(0, 9, 140), 13, 4, 3)], ['red', box(30.2, 1.4, 220.2, V(0, 0.4, 0))], ['dark', box(58, 1.6, 250, V(0, 13, 4))], ['yellow', box(0.8, 0.2, 200, V(-8, 13.9, -6), [0, 0.12, 0])], ['lgrey', box(9, 14, 30, V(22, 20, 10))], ['lgrey', box(7, 6, 14, V(22, 30, 12))], ['dark', bar(V(22, 32, 8), V(22, 48, 8), 0.5, 6)]]; for (let i = 0; i < 5; i++) carrier.push(['orange', box(8, 1, 2, V(14, 15, -80 + i * 17))], ['orange', box(1.4, 1.4, 9, V(14, 15, -80 + i * 17))]);
    const site = (id: string, t: Target, sam?: number) => { t.site = id; t.found = this.mem.found.includes(id); if (sam) { t.sam = { range: sam, track: 0, cool: 4 }; t.emit = true; } this.sites.push(t); };
    for (let i = 0; i < 4; i++) site('sam' + i, add(launcher(i < 2 ? 2 : 4), V(), 9, 10, 'Missile site'), i < 2 ? 7600 : 4800);
    site('bunker', add(bunker, V(), 11, 34, 'Bunker')); site('depot0', add(depot, V(), 12, 14, 'Depot')); site('depot1', add(depot, V(), 12, 14, 'Depot'));
    site('carrier', add(carrier, V(), 62, 150, 'Carrier'), 4400); site('ship0', add(ship, V(), 30, 40, 'Ship'), 5600); site('ship1', add(ship, V(), 30, 40, 'Ship'), 5600);
    for (const t of this.sites) if (['carrier', 'ship0', 'ship1'].includes(t.site!)) t.sea = true;
    this.sub = add([['dark', box(0.1, 0.1, 0.1)]], V(), 12, 40, 'Submarine'); this.sub.deep = true; this.layout();
  }
  /** Same seed, same places. */
  private layout() {
    let k = this.mem.seed * 7919 + 17; const rnd = () => { k = (k * 48271) % 2147483647; return k / 2147483647; }; for (let i = 0; i < 5; i++) rnd(); const used: THREE.Vector3[] = [], land = this.sites.filter((t) => !['carrier', 'ship0', 'ship1'].includes(t.site!));
    for (const t of land) { // the flattest, highest spot of a few that isn't in a river or on top of another site
      let best: THREE.Vector3 | null = null, top = -1e9; for (let n = 0, ok = 0; n < 90 && ok < 5; n++) { const x = -1300 + rnd() * 8800, z = (t.sam && t.sam.range > 6000 ? 12300 : 9600) + rnd() * 5600, y = height(x, z), tilt = Math.max(...[[40, 0], [-40, 0], [0, 40], [0, -40]].map(([a, b]) => Math.abs(height(x + a, z + b) - y))); if (y < 12 || y > 460 || tilt > 9 || valley(x, z) < 420 || used.some((u) => Math.hypot(u.x - x, u.z - z) < 1500)) continue; ok++; const w = (t.sam ? y : -y) - tilt * 10; if (w > top) { top = w; best = V(x, y, z); } }
      best ??= V(1200 + used.length * 900, 0, 12000); best.y = Math.max(0, height(best.x, best.z)); t.pos.copy(best); t.o.rotation.y = Math.PI + (rnd() - 0.5) * 0.8; used.push(best);
    }
    const fx = -8800 - rnd() * 1800, fz = 22500 + rnd() * 2500; this.home.set(fx, 0, fz); this.lair.set(SHIP.x + 900 + rnd() * 1600, 0, 4200 + rnd() * 2600); this.lairA = rnd() * 6; this.sail(0);
  }
  /** where the fleet patrols */ home = V(); private lair = V(); private lairA = 0; private hide = 0;
  /** A different set of places to find. */
  redo() { this.mem = { seed: (this.mem.seed % 9973) + 1 + Math.floor(Math.random() * 40), found: [] }; this.save(); for (const t of this.sites) { t.found = false; t.dead = 0; t.hp = t.max; t.o.visible = true; if (t.sam) t.sam.track = 0; } this.layout(); }
  /** On the map from now on. */
  private spotted(t: Target) { if (t.found) return; t.found = true; if (t.site && !this.mem.found.includes(t.site)) { this.mem.found.push(t.site); this.save(); } }
  private bearing(t: Target) { const s = this.f.sim, g = t.pos.clone().sub(s.pos), a = s.heading - Math.atan2(g.x, g.z); return `${(Math.round((((a * 180) / Math.PI + 720) % 360) / 30) + 11) % 12 + 1} o'clock`; }

  reset() { for (const b of this.buoys) { this.f.scene.remove(b.o, b.ring); b.ring.geometry.dispose(); } for (const q of this.fish) this.f.scene.remove(q.o); this.buoys = []; this.fish = []; this.eyed = 0; this.toldT = 0; this.sub.found = false; this.hide = 0; for (const t of this.sites) if (t.sam) { t.sam.track = 0; t.sam.cool = 4; } const s = this.f.spec; this.stock = s.kind === 'patrol' && s.role === 'sub' ? 6 + normalisePatrol(s).kit * 4 : 0; }
  private sail(dt: number) {
    const t = this.f.time * 0.0035, a = this.home, put = (id: string, dx: number, dz: number) => { const s = this.sites.find((q) => q.site === id)!; s.pos.set(a.x + Math.sin(t) * 1400 + dx, Math.sin(this.f.time * 0.5 + s.seed) * 0.4 - 0.4, a.z + Math.cos(t) * 1400 + dz); s.vel.set(Math.cos(t), 0, -Math.sin(t)).multiplyScalar(4.9); s.o.rotation.y = Math.atan2(s.vel.x, s.vel.z); }; put('carrier', 0, 0); put('ship0', 620, 380); put('ship1', -640, -420);
    const b = this.sub; this.lairA += dt * (this.fish.length ? 0.009 : 0.0045); const w = this.lairA, R = 1150; b.pos.set(this.lair.x + Math.cos(w) * R, -16, this.lair.z + Math.sin(w) * R * 1.3); b.vel.set(-Math.sin(w), 0, Math.cos(w)).multiplyScalar(6);
  }
  /** Can it be seen on your displays? Sites stay hidden until found. */
  known(t: Target) { return t.deep ? !!t.found : !t.site || !!t.found; }

  update(dt: number) {
    const f = this.f, s = f.sim; this.sail(dt); this.flash = Math.max(0, this.flash - dt * 5); this.shutter = Math.max(0, this.shutter - dt); this.toldT -= dt; this.calmT -= dt; this.swim(dt); this.listen(dt);
    if ((this.tick += dt) < 0.2) return; const step = this.tick; this.tick = 0; let sure = 0; if (s.end || s.onGround) { this.eyed = 0; return; }
    const A = f.aware, arm = f.types.some((q) => q.key === 'arm'), ears = arm || A.crew !== 'solo', safe = f.safe, radar = this.role === 'radar' ? this.see * 0.75 : A.radar >= 2 ? A.range * 0.13 : 0;
    for (const t of this.sites) {
      if (t.dead > 0) { if (t.sam) t.sam.track = 0; continue; } const d = t.pos.distanceTo(s.pos), open = d < 20000 && f.sees(t.pos.clone().setY(t.pos.y + 6), s.pos);
      if (!t.found && open && (d < 1800 || d < radar || (arm && t.emit && d < 15000) || (t.name !== 'Missile site' && !t.name.includes('unker') && !t.name.includes('epot') && A.radar && d < A.range * 0.8))) { this.spotted(t); if (f.note.t <= 0.8) f.say(`${d < 1800 ? 'Eyes on' : arm && t.emit ? 'Heard a radar' : 'Radar found'}: ${t.name.toLowerCase()}, ${this.bearing(t)}, ${far(d)}`, 3.5); }
      if (!t.sam) continue; const m = t.sam, reach = m.range * clamp(f.notice / (f.gap > 0 ? 8000 : 12000), 0.14, 1.12), on = open && !safe && d < reach; m.cool -= step; m.track = clamp(m.track + (on ? step / 3.2 : -step / 1.6)); sure = Math.max(sure, m.track);
      if (m.track > 0.12 && on && this.toldT <= 0 && !f.incoming) { this.toldT = 11; f.say(ears ? `Radar on us from ${this.bearing(t)}. Get low or get behind a hill` : 'Something has you on radar. Get low', 3.5); }
      if (m.track >= 1 && m.cool <= 0 && this.calmT <= 0 && f.shots.filter((q) => q.site && q.target).length < 2) { m.cool = 17; this.calmT = 6; this.spotted(t); f.sam(t); }
      if (!on) for (const q of f.shots) if (q.site === t && q.target && m.track < 0.5) { q.target = null; q.life = Math.min(q.life, q.t + 3); f.say('It lost you', 2); }
    }
    // ships shoot back at what skims in: send more than one
    for (const q of f.shots) if (q.key === 'ship' && q.target && !q.tried && q.pos.distanceTo(q.target.pos) < 1500) { q.tried = true; if (Math.random() < (q.target.site === 'carrier' ? 0.45 : 0.3)) { f.boom(q.pos, 12); q.life = 0; q.target = null; f.say('Their guns got that one. Send more together', 3.5); } else if (f.note.t <= 0.5) f.say('Missile is through their guns', 2); }
    for (const q of f.shots) if (q.site && q.target && q.site.dead > 0) { q.target = null; q.life = Math.min(q.life, q.t + 3); }
    this.eyed = sure;
  }

  // ---------------------------------------------------------------- camera
  photo() {
    const f = this.f, s = f.sim; if (this.shutter > 0) return; if (f.spec.kind === 'modular' && s.agl() > 1500) { f.say('Too high for this camera. Get below 5,000 ft', 2.5); return; } this.shutter = 1.2; this.flash = 1; const fresh: string[] = []; let old = 0; const ahead = s.vel.clone().setY(0).normalize();
    for (const t of this.sites) { const g = t.pos.clone().sub(s.pos), d = g.length(); if (t.dead > 0 || d > this.see || (d > 2500 && g.setY(0).normalize().dot(ahead) < 0.1) || !f.sees(t.pos.clone().setY(t.pos.y + 6), s.pos)) continue; if (t.found) old++; else { this.spotted(t); fresh.push(t.name.toLowerCase()); } }
    const n = [...new Set(fresh)].map((q) => { const c = fresh.filter((x) => x === q).length; return c > 1 ? `${c} ${q}s` : q; }).join(', '); f.say(fresh.length ? `Photo: ${n}. ${this.found} of ${this.total} on the map` : old ? 'Photo: nothing new in this one' : 'Photo: nothing there', 3.5);
  }

  // ---------------------------------------------------------------- hunting the submarine
  drop() {
    const f = this.f, s = f.sim; if (this.stock <= 0) return; if (height(s.pos.x, s.pos.z) > -3) { f.say('Buoys only work in the sea', 2.5); return; }
    this.stock--; this.geo ??= merge([solid(tube(0.5, 1.6, -1.6, 12).rotateX(-Math.PI / 2), 'orange'), solid(tube(0.9, 0.3, -0.3, 14).rotateX(-Math.PI / 2), 'white')]); const o = new THREE.Mesh(this.geo, f.kit.solidMat); o.position.copy(s.pos).add(V(0, -3, 0));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.982, 1, 80).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8ff0c4, transparent: true, opacity: 0, fog: false, depthWrite: false })); ring.frustumCulled = false; f.scene.add(o, ring); this.buoys.push({ o, ring, vy: -8, wet: false, hear: 0, next: 1 });
  }
  private listen(dt: number) {
    const f = this.f, s = f.sim, b = this.sub; if (b.dead > 0) { b.found = false; for (const q of this.buoys) { q.hear = 0; (q.ring.material as THREE.MeshBasicMaterial).opacity = 0; } return; } let n = 0, near = 1e9; const reach = 1500 + (this.role === 'sub' ? this.see * 0.09 : 0);
    for (const q of this.buoys) {
      if (!q.wet) { q.o.position.addScaledVector(s.end ? V() : s.vel, dt * 0.4); q.o.position.y += q.vy * dt * 4; if (q.o.position.y <= 0) { q.wet = true; q.o.position.y = 0; q.ring.position.set(q.o.position.x, 1.2, q.o.position.z); } continue; }
      q.o.position.y = Math.sin(f.time * 1.3 + q.next) * 0.3; const d = Math.hypot(b.pos.x - q.o.position.x, b.pos.z - q.o.position.z), was = q.hear; if ((q.next -= dt) <= 0) { q.next = 1.5; q.hear = d < reach ? d * (1 + (Math.random() - 0.5) * 0.1) : 0; if (q.hear && !was && f.note.t <= 1) f.say(`Buoy ${this.buoys.indexOf(q) + 1} hears something. It's somewhere on that ring`, 3.5); }
      const m = q.ring.material as THREE.MeshBasicMaterial; m.opacity += ((q.hear ? 0.95 : 0) - m.opacity) * Math.min(1, dt * 3); if (q.hear) q.ring.scale.setScalar(q.ring.scale.x + (q.hear - q.ring.scale.x) * Math.min(1, dt * 4)); if (q.hear) { n++; near = Math.min(near, q.hear); }
    }
    const over = this.role === 'sub' && !s.onGround && s.agl() < 260 && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < 420; if (over && !b.found) { f.say('Tail boom: metal right under us', 3.5); this.hide = 25; } else if (n >= 3 || (n >= 2 && near < 600)) { if (!b.found) f.say(`${n} buoys agree. Submarine marked, drop a torpedo near it`, 4); this.hide = 30; }
    b.found = (this.hide -= dt) > 0; void this.heard;
  }
  /** A torpedo hit the water: it swims off after anything it can hear. */
  splash(o: THREE.Object3D, p: THREE.Vector3, v: THREE.Vector3) { const q = o; q.position.set(p.x, -2, p.z); this.f.scene.add(q); this.fish.push({ o: q, pos: q.position, h: Math.atan2(v.x, v.z), t: 0 }); if (this.f.note.t <= 1) this.f.say('Torpedo in the water', 2.5); }
  private swim(dt: number) {
    this.fish = this.fish.filter((q) => {
      if (!q.goal || q.goal.dead > 0) { const cost = (t: Target) => { const g = t.pos.clone().sub(q.pos); return Math.hypot(g.x, g.z) * (2.5 - 1.5 * Math.cos(Math.atan2(g.x, g.z) - q.h)); }, near = [this.sub, ...this.sites.filter((t) => t.sea)].filter((t) => t.dead <= 0 && Math.hypot(t.pos.x - q.pos.x, t.pos.z - q.pos.z) < 1500).sort((x, y) => cost(x) - cost(y))[0]; q.goal = near; } // whatever is most nearly in front of it
      const b = q.goal ?? this.sub;
      q.t += dt; const g = b.pos.clone().sub(q.pos), d = Math.hypot(g.x, g.z), hot = b.dead <= 0 && d < 1500; if (hot) { const a = Math.atan2(g.x, g.z) - q.h; q.h += clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.9 * dt, 0.9 * dt); } else q.h += 0.35 * dt;
      q.pos.x += Math.sin(q.h) * 55 * dt; q.pos.z += Math.cos(q.h) * 55 * dt; q.o.rotation.set(0, q.h, 0); if (Math.random() < dt * 22) this.f.puffs.add(V(q.pos.x, 0.5, q.pos.z), V(0, 0.6, 0), 2.6, 1.6, 4, [0.95, 0.98, 1], [0.85, 0.93, 0.95]);
      if (hot && d < (b.sea ? 30 : 22)) { this.f.boom(V(q.pos.x, 1, q.pos.z), 70, true); this.f.hurt(b, b.sea ? 95 : 60); this.f.scene.remove(q.o); return false; } if (q.t > 45 || height(q.pos.x, q.pos.z) > -2) { this.f.scene.remove(q.o); this.f.say('Torpedo ran out without finding it', 3); return false; } return true;
    });
  }

  // ---------------------------------------------------------------- map
  /** Everything found so far, north to the right. */
  draw(cv: HTMLCanvasElement) {
    const D = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 340, Z0 = -6200, Z1 = 28600, X0 = -11800, X1 = 8600, k = w / (Z1 - Z0), h = Math.round((X1 - X0) * k), c = cv.getContext('2d')!; cv.width = w * D; cv.height = h * D; cv.style.height = h + 'px'; c.setTransform(D, 0, 0, D, 0, 0);
    const N = 3, px = (z: number) => (z - Z0) * k, py = (x: number) => (X1 - x) * k; for (let i = 0; i < w; i += N) for (let j = 0; j < h; j += N) { const z = Z0 + (i + N / 2) / k, x = X1 - (j + N / 2) / k, y = height(x, z), sh = clamp(0.5 + (height(x + 130, z - 130) - y) / 160); c.fillStyle = y < 0 ? '#2f7f8f' : `rgb(${Math.round(70 + y * 0.16 + sh * 60)},${Math.round(98 + y * 0.1 + sh * 56)},${Math.round(60 + y * 0.12 + sh * 30)})`; c.fillRect(i, j, N + 0.8, N + 0.8); }
    const line = (P: [number, number][], col: string, lw: number) => { c.beginPath(); P.forEach(([x, z], i) => (i ? c.lineTo(px(z), py(x)) : c.moveTo(px(z), py(x)))); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }, rg = (a: number, b: number, s: number) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s); line(rg(Z0, Z1, 400).map((z) => [river(z), z]), '#59b5c4', 1.6); line(rg(-2300, X1, 400).map((x) => [x, crossing(x)]), '#59b5c4', 1.6); line([[0, RUN - 900], [0, RUN + 900]], '#f5f1e4', 3); line([[FARP.x, STRIPS.dirt.z0], [FARP.x, STRIPS.dirt.z1]], '#d9b98a', 2.4);
    const boxes: [number, number, number][] = [], T = (t: string, x: number, y: number, col = '#f5f1e4', al: CanvasTextAlign = 'center') => { c.font = '600 13px "Saira Variable",Saira,Arial,sans-serif'; c.textAlign = al; const half = c.measureText(t).width / 2, mid = clamp(al === 'left' ? x + half : x, half + 4, w - half - 4); if (boxes.some(([a, b, q]) => Math.abs(a - mid) < q + half + 3 && Math.abs(b - y) < 14)) return; boxes.push([mid, y, half]); x = al === 'left' ? mid - half : mid; c.lineWidth = 3; c.strokeStyle = 'rgba(8,30,30,.75)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }, dot = (p: THREE.Vector3, col: string, r = 3.5) => { c.beginPath(); c.arc(px(p.z), py(p.x), r, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(8,30,30,.8)'; c.lineWidth = 1.5; c.stroke(); };
    for (const t of this.sites) if (t.found && t.sam) { c.beginPath(); c.arc(px(t.pos.z), py(t.pos.x), t.sam.range * k, 0, 7); c.fillStyle = 'rgba(255,75,51,.13)'; c.fill(); c.strokeStyle = 'rgba(255,110,80,.75)'; c.lineWidth = 1; c.stroke(); }
    dot(V(SHIP.x, 0, SHIP.z), '#8fd8ff', 4); T('Our ship', px(SHIP.z) + 8, py(SHIP.x) + 4, '#f5f1e4', 'left'); T('Runway', px(RUN), py(0) - 8); T('Forward base', px(FARP.z), py(FARP.x) - 8); let boat = false; for (const t of this.sites) if (t.found) { const sea = ['carrier', 'ship0', 'ship1'].includes(t.site!); dot(t.pos, t.dead > 0 ? '#8b9196' : t.sam ? '#ff4b33' : '#ffd257', t.site === 'carrier' ? 5 : 3.5); if (sea) { if (!boat) T('Their fleet', px(t.pos.z), py(t.pos.x) + 18); boat = true; } else T(t.name === 'Missile site' ? 'Missiles' : t.name, px(t.pos.z), py(t.pos.x) - 8); }
    const s = this.f.sim, a = s.heading; c.save(); c.translate(px(s.pos.z), py(s.pos.x)); c.rotate(-a); c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, 6); c.lineTo(-3, 0); c.lineTo(-6, -6); c.closePath(); c.fillStyle = '#ff7d33'; c.fill(); c.strokeStyle = '#0c302f'; c.lineWidth = 1.5; c.stroke(); c.restore();
  }
  dispose() { this.reset(); this.geo?.dispose(); }
}
