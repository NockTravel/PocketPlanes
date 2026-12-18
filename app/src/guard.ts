// What looks after the airfield and the ship: guns and missiles that see off anybody who follows you home, and close-in guns that shoot missiles down.
// Turrets really turn before they fire, and they never score for you.
import * as THREE from 'three';
import { V, ball, bar, box, merge, revolve, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import { FIELD, RUN, SHIP, height } from './land';
import type { Flight, Target } from './flight';
import { far } from './units';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), rnd = (w: number) => (Math.random() - 0.5) * 2 * w, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Marks a missile as the base's own. */ export const BASE = 'base';
/** Nobody starts on you inside this, m, and most who followed you turn back at its edge. */ export const COVER = 5500;
const MISSILE = 5200, BOLD = 0.25; // how far the missiles reach, and how many fighters press on regardless

type Kind = 'ciws' | 'flak' | 'rail';
/** reach m, turn rad/s, rounds/s, damage/s to a plane, chance/s of stopping a missile */
const GUNS = { ciws: { reach: 1600, turn: 4.5, rate: 46, hurt: 3.4, stop: 3.4 }, flak: { reach: 1800, turn: 1.7, rate: 13, hurt: 2.2, stop: 0.3 } };
interface Mount { kind: Kind; at: 'field' | 'ship'; yaw: THREE.Group; tip: THREE.Group; p: THREE.Vector3; /** which side of the ship, so it never fires across the deck */ side: number; a: number; e: number; turn: number; shot: number; barrel: number; hot: number; stock: number; cool: number; seed: number }
interface Round { p: THREE.Vector3; v: THREE.Vector3; t: number }

export class Guards {
  group = new THREE.Group(); private mounts: Mount[] = []; private rounds: Round[] = []; private lines: THREE.LineSegments; private cap: number; private told = 0; private hinted = false; private went = 0; private ship = V(SHIP.x, SHIP.y, SHIP.z); private field = V(0, FIELD, RUN);
  constructor(private f: Flight, private kit: Kit, private mobile: boolean) {
    const Y = SHIP.y - 2.4, up = (x: number, z: number) => V(x, Math.max(FIELD, height(x, z)), z);
    this.add('flak', 'field', up(-60, RUN + 640), 0); this.add('flak', 'field', up(56, RUN - 720), 0); this.add('rail', 'field', up(-128, RUN + 250), 0);
    for (const [k, x, z] of [['ciws', -30, 100], ['ciws', -31, -108], ['ciws', 35, 20], ['rail', -35, -58]] as const) this.add(k, 'ship', V(SHIP.x + x, Y, SHIP.z + z), Math.sign(x));
    this.cap = mobile ? 150 : 260; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.cap * 6), 3).setUsage(THREE.DynamicDrawUsage)); this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 2.1, 0.7), transparent: true, opacity: 0.95, fog: false })); this.lines.frustumCulled = false; this.group.add(this.lines); f.scene.add(this.group); this.reset();
  }
  reset() { this.rounds = []; this.hinted = false; this.told = -99; this.went = 0; for (const m of this.mounts) { m.stock = this.busy ? 2 : 4; m.cool = 3; m.hot = 0; } this.lines.geometry.setDrawRange(0, 0); }

  // ---------------------------------------------------------------- building them
  private mesh(q: [PalKey, Geo][]) { return new THREE.Mesh(merge(q.map(([k, g]) => solid(g, k))), this.kit.solidMat); }
  private add(kind: Kind, at: Mount['at'], p: THREE.Vector3, side: number) {
    const g = new THREE.Group(), yaw = new THREE.Group(), tip = new THREE.Group(), post: [PalKey, Geo][] = [], top: [PalKey, Geo][] = [], arm: [PalKey, Geo][] = []; g.position.copy(p);
    if (at === 'ship') post.push(['grey', box(6.4, 0.8, 6.4, V(0, -0.4, 0))], ['grey', box(5, 2.4, 4.6, V(-side * 1.4, -1.9, 0))], ['lgrey', box(0.1, 1, 6.2, V(side * 3.1, 0.5, 0))], ['lgrey', box(6.2, 1, 0.1, V(0, 0.5, 3.1))], ['lgrey', box(6.2, 1, 0.1, V(0, 0.5, -3.1))]);
    else for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; if (kind === 'flak' && i > 1 && i < 4) continue; for (const [y, k] of [[0.35, 0], [0.95, 0.14]]) post.push(['tan', box(1.9, 0.62, 0.95, V(0, 0, 0), [0, 0, 0]).rotateY(a + k + Math.PI / 2).translate(Math.cos(a + k) * 6.6, y, Math.sin(a + k) * 6.6)]); }
    if (kind === 'ciws') { // a white dome on a gatling gun
      post.push(['lgrey', box(3.3, 1, 3.3, V(0, 0.5, 0))]); top.push(['lgrey', tube(1.5, 0, 0.5, 18).rotateX(-Math.PI / 2).translate(0, 1, 0)], ['white', box(0.45, 2.3, 1.7, V(1.15, 2.5, 0))], ['white', box(0.45, 2.3, 1.7, V(-1.15, 2.5, 0))]); tip.position.set(0, 3, 0);
      arm.push(['lgrey', box(1.7, 1.3, 2.4, V(0, 0, 0))], ['white', tube(1.05, 0.5, 2.7, 20).rotateX(-Math.PI / 2).translate(0, 0, -0.35)], ['white', ball(1.05, V(0, 2.7, -0.35), V(1, 0.9, 1), 18)], ['dark', tube(0.34, 1.1, 1.5, 12)], ['dark', tube(0.34, 2.7, 2.85, 12)]); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, x = Math.cos(a) * 0.2, y = Math.sin(a) * 0.2; arm.push(['dark', bar(V(x, y, 1.1), V(x, y, 3.5), 0.07, 6)]); }
    } else if (kind === 'flak') { // two long barrels and a small radar, on tracks
      post.push(['olive', box(3, 1, 6.6, V(0, 1.15, 0))], ['tyre', box(3.6, 0.95, 6.9, V(0, 0.5, 0))]); top.push(['olive', box(2.5, 1.2, 3.4, V(0, 2.25, -0.3))], ['olive', tube(1.2, 1.55, 1.75, 18).rotateX(-Math.PI / 2)], ['visor', box(1.1, 0.35, 0.08, V(0, 2.5, 1.43))], ['lgrey', revolve([[0.5, 0.62], [0.25, 0.4], [0.15, 0]], 16).translate(0, 2.6, 1.5)], ['dark', bar(V(0, 2.8, -1.5), V(0, 3.9, -1.5), 0.1, 6)], ['lgrey', box(2.6, 0.8, 0.25, V(0, 4.1, -1.5), [-0.2, 0, 0])]); tip.position.set(0, 2.5, 0.2);
      for (const x of [1.75, -1.75]) arm.push(['olive', box(0.75, 0.75, 2.2, V(x, 0, -0.2))], ['dark', bar(V(x, 0, 0.9), V(x, 0, 5.2), 0.1, 8)], ['dark', tube(0.17, 4.9, 5.4, 10).translate(x, 0, 0)]);
    } else if (at === 'ship') { // a box of eight
      post.push(['lgrey', box(2.6, 1, 2.6, V(0, 0.5, 0))]); top.push(['lgrey', tube(1.1, 0, 1.3, 16).rotateX(-Math.PI / 2).translate(0, 1, 0)]); tip.position.set(0, 3.2, 0); arm.push(['lgrey', box(3.8, 2, 3.6, V(0, 0, 0))]); for (let i = 0; i < 8; i++) arm.push(['dark', box(0.74, 0.8, 0.06, V((i % 4 - 1.5) * 0.9, i > 3 ? 0.47 : -0.47, 1.82))]);
    } else { // four rails on a truck, and a radar beside it
      post.push(['olive', box(2.6, 1, 8, V(0, 1.2, 0))], ['olive', box(2.5, 1.8, 1.9, V(0, 2.3, 3.2))], ['visor', box(2.3, 0.7, 0.1, V(0, 2.6, 4.2))], ['tyre', box(2.9, 0.9, 7.4, V(0, 0.5, 0))], ['olive', box(2.4, 2, 2.2, V(-10, 1.2, -3))], ['dark', bar(V(-10, 2, -3), V(-10, 5.6, -3), 0.16, 6)], ['white', box(3, 1.5, 0.3, V(-10, 6, -2.9), [-0.25, 0, 0])]); top.push(['olive', tube(1.1, 1.7, 2.2, 14).rotateX(-Math.PI / 2)]); yaw.position.set(0, 0, -1.6); tip.position.set(0, 2.7, 0); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.72; arm.push(['dark', box(0.16, 0.16, 3.4, V(x, 0, 0.3))], ['white', bar(V(x, 0.3, -1.5), V(x, 0.3, 2.1), 0.2, 10)], ['yellow', bar(V(x, 0.3, 2.1), V(x, 0.3, 2.8), 0.2, 10, 0.03)]); }
    }
    g.add(this.mesh(post)); yaw.add(this.mesh(top)); tip.add(this.mesh(arm)); yaw.add(tip); g.add(yaw); this.group.add(g);
    this.mounts.push({ kind, at, yaw, tip, p: p.clone().add(V(0, 3, 0)), side, a: side < 0 ? -Math.PI / 2 : side > 0 ? Math.PI / 2 : 0, e: kind === 'rail' ? 0.55 : 0.15, turn: 0, shot: 0, barrel: 0, hot: 0, stock: 4, cool: 3, seed: this.mounts.length * 2.3 });
  }

  // ---------------------------------------------------------------- what they cover
  /** A raid on this very place is the mission, so nobody turns back and the missiles are few. */ private get busy() { const s = this.f.sortie; return !!s && s.phase === 'go' && (s.m.id === 'cap' || s.m.id === 'defend'); }
  /** The place whose guns reach this far, if any. */
  near(p: THREE.Vector3, r = COVER): 'field' | 'ship' | null { const d = (q: THREE.Vector3) => Math.hypot(p.x - q.x, p.z - q.z); const a = d(this.field), b = d(this.ship); return Math.min(a, b) > r ? null : a < b ? 'field' : 'ship'; }
  /** Nobody starts on you here. */ covers(p: THREE.Vector3) { return !this.busy && !!this.near(p); }
  private get voice() { return (this.near(this.f.sim.pos, COVER + 1500) ?? (this.f.site === 'ship' ? 'ship' : 'field')) === 'ship' ? 'Ship' : 'Tower'; }

  update(dt: number, t: number) {
    const f = this.f, me = f.sim.pos; this.nerve(t);
    const eye = f.cam.position; for (const m of this.mounts) { const far2 = Math.hypot(m.p.x - eye.x, m.p.z - eye.z); if (Math.hypot(m.p.x - me.x, m.p.z - me.z) < 9000 || m.at === 'ship' || this.busy) { if (m.kind === 'rail') this.rail(m, dt); else this.gun(m, dt, t, far2); } }
    const a = this.lines.geometry.attributes.position as THREE.BufferAttribute; let k = 0; this.rounds = this.rounds.filter((b) => { b.t -= dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); if (b.t < 0) return false; a.setXYZ(k++, b.p.x, b.p.y, b.p.z); a.setXYZ(k++, b.p.x - b.v.x * 0.017, b.p.y - b.v.y * 0.017, b.p.z - b.v.z * 0.017); return true; }); this.lines.geometry.setDrawRange(0, k); if (k) a.needsUpdate = true;
  }
  /** Fighters on your tail think twice at the edge of the guns. Most go home. */
  private nerve(now: number) {
    const f = this.f, me = f.sim.pos, H = f.hunters, here = this.near(me, COVER + 600); if (H.length && !this.hinted && !this.busy && !f.sim.end && this.near(me, 10000) && !here) { this.hinted = true; f.say(`${this.voice}: bring them to us. Our missiles reach ${far(MISSILE)}`, 4); }
    for (const t of f.targets) if (t.kind === 'air') { if (t.nerve !== undefined && !t.job && !this.near(t.pos, COVER + 2500)) t.nerve = undefined; if (!t.job || this.busy || !here || !this.near(t.pos, COVER + 700)) continue; t.nerve ??= Math.random() < (t.skill ?? 1) - 1 + BOLD ? 1 : 0; if (t.nerve === 0) { t.job = false; t.alert = 5; t.shy = now + 35; this.went++; } }
    if (this.went && !f.hunters.length) { this.went = 0; if (now - this.told > 12) { this.told = now; f.say(`${this.voice}: they've turned back. You're covered`, 3.5); } }
  }
  /** Turns towards a spot. True once it points there. */
  private slew(m: Mount, at: THREE.Vector3, turn: number, dt: number) {
    const d = at.clone().sub(m.p), yaw = Math.atan2(d.x, d.z), el = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.2, 1.45), da = wrap(yaw - m.a), de = el - m.e, s = turn * dt; m.a += clamp(da, -s, s); m.e += clamp(de, -s, s); m.yaw.rotation.y = m.a; m.tip.rotation.x = -m.e; return Math.abs(da) < 0.07 && Math.abs(de) < 0.07;
  }
  private rail(m: Mount, dt: number) {
    const f = this.f; m.cool -= dt; if (m.stock <= 0 && m.cool <= 0) m.stock = 4; const t = f.targets.filter((q) => q.kind === 'air' && q.job && !q.plan && q.dead <= 0 && q.pos.distanceTo(m.p) < MISSILE && !f.shots.some((h) => h.by === BASE && h.target === q)).sort((a, b) => a.pos.distanceTo(m.p) - b.pos.distanceTo(m.p))[0]; if (!t) return;
    const high = t.pos.clone().add(V(0, t.pos.distanceTo(m.p) * 0.3, 0)); if (!this.slew(m, high, 1.6, dt) || m.cool > 0 || m.stock <= 0) return; m.stock--; m.cool = m.stock ? 6 : this.busy ? 1e9 : 45; const dir = high.sub(m.p).normalize(); f.launch(m.p.clone(), dir.clone().multiplyScalar(70), t, 'heat', Math.random() < 0.62 - ((t.skill ?? 1) - 1) * 0.4, 24, BASE);
    for (let i = 0; i < 10; i++) f.puffs.add(m.p.clone().add(V(rnd(2), -1, rnd(2))), dir.clone().multiplyScalar(-12).add(V(rnd(5), 2, rnd(5))), 1.8, 2, 8, [0.85, 0.83, 0.78], [0.75, 0.74, 0.72]); f.say(`${m.at === 'ship' ? 'Ship' : 'Tower'}: missile away. Keep clear of them`, 2.5);
  }
  private gun(m: Mount, dt: number, time: number, away: number) {
    const f = this.f, g = GUNS[m.kind as 'ciws' | 'flak'], me = f.sim.pos, open = (p: THREE.Vector3) => { const d = p.distanceTo(m.p); return d < g.reach && d > 25 && (!m.side || (p.x - m.p.x) * m.side > -14 || p.y - m.p.y > d * 0.36); }, by = <T extends { pos: THREE.Vector3 }>(L: T[]) => L.sort((a, b) => a.pos.distanceTo(m.p) - b.pos.distanceTo(m.p))[0];
    const q = by(f.shots.filter((s) => ((s.foe && s.target) || s.lob) && s.life > 0 && open(s.pos))), t: Target | undefined = q ? undefined : by(f.targets.filter((s) => s.kind === 'air' && s.dead <= 0 && !s.ward && s !== f.awacs && open(s.pos))), it = q ?? t;
    if (!it) { m.hot = 0; this.slew(m, m.p.clone().add(V(Math.sin((m.side ? (m.side * Math.PI) / 2 : m.seed) + Math.sin(time * 0.25 + m.seed) * 0.9) * 100, 14, Math.cos((m.side ? (m.side * Math.PI) / 2 : m.seed) + Math.sin(time * 0.25 + m.seed) * 0.9) * 100)), 0.5, dt); return; }
    const d = it.pos.distanceTo(m.p), lead = it.pos.clone().addScaledVector(it.vel, d / 1050), on = this.slew(m, lead, g.turn, dt), dir = lead.sub(m.p).normalize(), mine = me.clone().sub(m.p), along = mine.dot(dir); if (!on || (along > 0 && along < d + 60 && mine.addScaledVector(dir, -along).length() < 16)) { m.hot = 0; return; } // never through you
    m.hot += dt; if (m.hot < 0.12) return; const keen = 1 - 0.65 * (d / g.reach);
    if (q) { if (q.foe && Math.random() < g.stop * keen * dt) { f.boom(q.pos, 9); q.target = null; q.life = 0; f.say(m.kind === 'ciws' ? 'Close-in guns got the missile' : 'Airfield guns got the missile', 2.5); } } else if (t) { if (Math.random() < dt * 9 * keen) f.puffs.add(t.pos.clone().add(V(rnd(4), rnd(3), rnd(4))), t.vel, 0.3, 1.4, 3.6, [3.4, 2, 0.7], [0.25, 0.23, 0.2]); f.byBase(() => f.hurt(t, g.hurt * keen * dt * (t.plan ? 0.4 : 1))); }
    const every = 1 / (g.rate * (this.mobile || away > 2500 ? 0.6 : 1)); m.shot -= dt; m.tip.updateWorldMatrix(true, false); while (m.shot <= 0) { m.shot += every; m.barrel ^= 1; if (this.rounds.length >= this.cap) break; const p = m.tip.localToWorld(m.kind === 'ciws' ? V(0, 0, 3.6) : V(m.barrel ? 1.75 : -1.75, 0, 5.5)), v = dir.clone(), w = m.kind === 'ciws' ? 0.007 : 0.011; v.x += rnd(w); v.y += rnd(w); v.z += rnd(w); this.rounds.push({ p, v: v.multiplyScalar(1050), t: Math.min(1.9, d / 1050 + 0.2) }); if (away < 4000 && Math.random() < 0.5) f.puffs.add(p.clone(), V(), 0.05, 0.9, 1.8, [4, 2.6, 1], [2, 1, 0.3]); }
  }
  /** A bomb on its way to the ship. True if the guns will get it. */ saves(at: THREE.Vector3) { return Math.hypot(at.x - this.ship.x, at.z - this.ship.z) < 400 && Math.random() < 0.35; }
}
