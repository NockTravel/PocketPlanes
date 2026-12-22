// Friends in the air. One skilled wingman who stays all flight, three AI drones that have to be called in, stay a while and need time before they can come back,
// or fleet command: two fighters and four drones at once, for bombers and radar planes.
import * as THREE from 'three';
import { V, Loft, Wing as Foil, box, cap, merge, range, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';
import type { Aircraft } from './modular';
import { rig } from './rig';
import { height } from './land';
import type { Flight, Target } from './flight';

export type Mates = 'none' | 'wingman' | 'ai' | 'fleet';
type Who = 'wingman' | 'ai';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), f_ok = (f: Flight) => f.note.t <= 0;
/** How good each kind is. turn in rad/s, hit: share of shots that guide, pull: how hard its missiles turn, g */
const KIND = { wingman: { air: 6, ground: 4, turn: 0.75, hit: 0.92, pull: 40, gap: 3.5 }, ai: { air: 2, ground: 2, turn: 0.5, hit: 0.6, pull: 24, gap: 5 } };
/** Who turns up, and for the ones you call: how long they stay and how long before they can come back, s */
const CREW: Record<Exclude<Mates, 'none'>, { who: Who[]; stay: number; rest: number; name: string }> = { wingman: { who: ['wingman'], stay: Infinity, rest: 0, name: 'Wingman' }, ai: { who: ['ai', 'ai', 'ai'], stay: 75, rest: 60, name: 'AI' }, fleet: { who: ['wingman', 'wingman', 'ai', 'ai', 'ai', 'ai'], stay: 90, rest: 90, name: 'Fleet' } };
interface Mate { who: Who; o: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; bank: number; slot: THREE.Vector3; goal: Target | null; air: number; ground: number; cool: number; /** what the enemy shoots at */ t: Target; /** seconds left of a hard break, and which way */ brk: number; side: number; /** said it's hit */ hurt: boolean }

/** A small tailless-looking jet drone, nose to +z. */
function droneGeo(): THREE.BufferGeometry {
  const S: Geo[] = [], a = (k: PalKey, ...g: Geo[]) => g.forEach((q) => S.push(solid(q, k))), f = new Loft([{ z: 4.4, w: 0.03, t: 0.03 }, { z: 3.6, w: 0.34, t: 0.24, b: 0.2, n: 2.4 }, { z: 1.4, w: 0.66, t: 0.46, b: 0.4, n: 2.8 }, { z: -1.6, w: 0.7, t: 0.44, b: 0.4, n: 2.8 }, { z: -3.6, w: 0.42, t: 0.34, b: 0.28, n: 2.4 }]);
  a('lgrey', ...f.skin(range(4.4, -3.6, 24), { na: 28 })); a('burnt', cap(f.ring(-3.6, 24), V(0, 0, -1))); a('dark', box(0.7, 0.16, 0.5, V(0, 0.48, 1.1), [0.2, 0, 0])); a('orange', box(0.5, 0.03, 0.7, V(0, 0.46, -0.6)));
  for (const s of [1, -1] as const) { a('lgrey', new Foil([{ x: 0.4, y: 0, z: 0.9, ch: 2.6, th: 0.2 }, { x: 3.7, y: 0.05, z: -1.3, ch: 0.9, th: 0.07 }], s, { round: 0.1 }).slab(0, 0.9, 0, 1)); a('orange', new Foil([{ x: 0.4, y: 0, z: 0.9, ch: 2.6, th: 0.2 }, { x: 3.7, y: 0.05, z: -1.3, ch: 0.9, th: 0.07 }], s, { round: 0.1 }).slab(0.9, 1, 0, 1)); a('grey', new Foil([{ x: 0, y: 0, z: 0, ch: 1.3, th: 0.1 }, { x: 1.5, y: 0, z: -0.9, ch: 0.6, th: 0.05 }], 1).slab(0, 1, 0, 1).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - s * 0.6).setPosition(s * 0.45, 0.2, -2.1))); }
  return merge(S);
}
/** The quiet kind: a dark little flying wing with no tail to show up on radar. */
function ghostGeo(): THREE.BufferGeometry {
  const S: Geo[] = [], a = (k: PalKey, ...g: Geo[]) => g.forEach((q) => S.push(solid(q, k))), f = new Loft([{ z: 3.6, w: 0.02, t: 0.02 }, { z: 2.4, w: 0.62, t: 0.3, b: 0.16, f: 1 }, { z: 0.6, w: 1.0, t: 0.56, b: 0.26, f: 1 }, { z: -1.6, w: 0.8, t: 0.4, b: 0.2, f: 1 }, { z: -2.9, w: 0.2, t: 0.06, b: 0.05, f: 1 }]);
  a('radome', ...f.skin(range(3.6, -2.9, 22), { na: 32 })); a('hole', box(0.8, 0.14, 0.1, V(0, 0.36, 1.5), [-0.5, 0, 0])); a('burnt', box(0.7, 0.04, 0.9, V(0, 0.3, -2.0), [-0.2, 0, 0]));
  for (const s of [1, -1] as const) { const w = new Foil([{ x: 0.3, y: 0, z: 1.9, ch: 4.2, th: 0.26 }, { x: 2.0, y: 0, z: 0.2, ch: 1.9, th: 0.16 }, { x: 4.6, y: 0, z: -2.2, ch: 1.0, th: 0.06 }], s, { round: 0.1 }); a('radome', w.slab(0, 0.94, 0, 1)); a('grey', w.slab(0.94, 1, 0, 1)); }
  return merge(S);
}
/** Your own plane, wheels up, boiled down to a few meshes. */
export function copyOf(ac: Aircraft, kit: Kit): THREE.Group {
  rig(ac, kit, { explode: 0, gear: 1, doors: 0, power: 0.9, sweep: 0.3, droop: 0, hot: 0, burn: 0, roll: 0, pitch: 0, yaw: 0, flap: 0, jet: 0, fold: 0, hook: 0, probe: 0 }, 0, 0); ac.group.updateMatrixWorld(true);
  const by = new Map<string, { m: THREE.Material; g: Geo[] }>(), out = new THREE.Group();
  ac.group.traverseVisible((o: any) => { const b = o.userData.bucket; if (!o.isMesh || b === 'flame') return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); (by.get(b) ?? by.set(b, { m: o.material, g: [] }).get(b)!).g.push(g); });
  for (const [b, { m, g }] of by) { const q = new THREE.Mesh(merge(g), m); q.renderOrder = { glass: 3, decal: 1, disc: 4 }[b] ?? 0; out.add(q); } return out;
}

export class Friends {
  list: Mate[] = []; /** seconds the called ones have left here, and until they can be called again */ left = 0; rest = 0; /** their orders: hunt planes, hunt the ground, both (a fleet), or stay close and only go when sent */ arm: 'air' | 'ground' | 'both' | 'hold' = 'air'; private away: { o: THREE.Object3D; vel: THREE.Vector3; t: number; fall?: boolean }[] = []; private look = 0; private told = 0; private late = 0; private geo: THREE.BufferGeometry | null = null; private twin: THREE.Group | null = null; private ac: Aircraft | null = null;
  constructor(private f: Flight, public kind: Mates, private build: () => Aircraft, /** fly stealthy drones */ private quiet = false) {}
  get here() { return this.list.length > 0; }
  private get crew() { return this.kind === 'none' ? null : CREW[this.kind]; }
  /** These have to be called in, and leave again. */ private get called() { return this.kind === 'ai' || this.kind === 'fleet'; }
  private has(m: Mate, w = this.arm) { return w === 'both' || w === 'hold' ? m.air + m.ground : m[w]; }
  /** What the button says: a number and a word. Off means it can't be pressed. */
  get button(): { big: string; text: string; off: boolean } | null {
    const f = this.f, s = f.sim, c = this.crew; if (!c || s.onGround || s.end || f.input.gearDown) return null; const n = this.list.reduce((a, m) => a + this.has(m), 0);
    if (!this.here) return this.called ? (this.rest > 0 ? { big: String(Math.ceil(this.rest)), text: `${c.name} back`, off: true } : { big: '', text: `Call ${this.kind === 'ai' ? 'AI' : 'fleet'}`, off: false }) : null;
    return this.called ? { big: String(Math.ceil(this.left)), text: 'Attack', off: !n } : { big: String(n), text: 'Wing', off: !n };
  }
  private voice() { return this.crew!.name + ': '; }
  reset(air: boolean) { this.clear(); this.left = this.rest = 0; this.arm = this.kind === 'fleet' ? 'both' : 'air'; this.late = this.kind === 'wingman' ? (air ? 0.01 : 4) : 0; }
  swap() { const L = this.kind === 'fleet' ? (['both', 'air', 'ground', 'hold'] as const) : (['air', 'ground', 'hold'] as const); this.arm = L[((L as readonly string[]).indexOf(this.arm) + 1) % L.length]; }
  /** The one button: call them in, or send them at something. */
  press() {
    const b = this.button; if (!b || b.off) return; const f = this.f, s = f.sim; if (!this.here) { this.arrive(true); this.left = this.crew!.stay; f.say(this.kind === 'fleet' ? 'Fleet: two fighters and four drones with you for 90 seconds' : 'AI: three drones on station for 75 seconds', 3.5); return; }
    const pickFor = (want: 'air' | 'ground') => { const mine = [f.lock.t, f.chosen].find((t) => t && t.dead <= 0 && !t.deep && t.kind === want) ?? null, L = f.targets.filter((t) => t.dead <= 0 && t.kind === want && t !== mine && !t.deep && f.war.known(t) && t.name !== 'AWACS' && t.pos.distanceTo(s.pos) < 14000).map((t) => ({ t, d: t.pos.distanceTo(s.pos) * (t.job ? 0.2 : 1) * (want === 'ground' && t.pos.clone().sub(s.pos).dot(s.vel) < 0 ? 4 : 1) })).sort((x, y) => x.d - y.d).map((q) => q.t); if (mine) L.unshift(mine); return L; };
    const sent: Target[] = [], send = (team: Mate[], want: 'air' | 'ground') => { const L = pickFor(want), go = team.filter((m) => m[want] > 0); if (!L.length || !go.length) return false; go.forEach((m, i) => { m.goal = L[i % Math.min(L.length, go.length)]; m.cool = Math.min(m.cool, 0.6); sent.push(m.goal); }); return true; };
    if (this.arm === 'both') for (const [who, a, g] of [['wingman', 'air', 'ground'], ['ai', 'ground', 'air']] as const) { const team = this.list.filter((m) => m.who === who); if (!send(team, a)) send(team, g); }
    else if (this.arm === 'hold') { const mine = f.lock.t ?? f.chosen, k = mine && mine.dead <= 0 && !mine.deep ? mine.kind : 'air'; if (!send(this.list, k)) send(this.list, k === 'air' ? 'ground' : 'air'); } else send(this.list, this.arm);
    const n = new Set(sent).size; if (!n) { f.say(`${this.voice()}nothing to hit`, 2); return; } const one = sent[0].name === 'AWACS' ? 'radar plane' : sent[0].name.toLowerCase();
    f.say(this.called ? `${this.voice()}attacking ${n > 1 ? `${n} targets` : `the ${one}`}` : `Wingman: going for the ${one}`, 2.5);
  }
  private arrive(far: boolean) {
    const f = this.f, s = f.sim, c = this.crew; if (!c) return; const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.heading); let twins = 0;
    for (const [i, who] of c.who.entries()) {
      const k = KIND[who]; let o: THREE.Object3D; if (who === 'ai') { this.geo ??= this.quiet ? ghostGeo() : droneGeo(); o = new THREE.Mesh(this.geo, f.kit.solidMat); } else { if (!this.twin) { this.ac = this.build(); this.twin = copyOf(this.ac, f.kit); } o = twins++ ? this.twin.clone() : this.twin; }
      const w = f.ac.size.span * 0.5, sd = i % 2 ? 1 : -1, slot = this.kind === 'ai' ? [V(-(w + 8), 2.5, 34), V(w + 8, 2.5, 34), V(-(w + 17), 6, 66)][i] : V(sd * (w + 9 + (i >> 1) * 10), 2.5 + (i >> 1) * 1.5, 30 - (i >> 1) * 12), pos = slot.clone().add(V(0, far ? 60 : 0, far ? -700 - i * 60 : 0)).applyQuaternion(q).add(s.pos); pos.y = Math.max(pos.y, height(pos.x, pos.z) + 120);
      o.position.copy(pos); f.scene.add(o); const vel = s.vel.clone(), hp = who === 'ai' ? 40 : 70; this.list.push({ who, o, pos: o.position, vel, bank: 0, slot, goal: null, air: k.air, ground: k.ground, cool: 1 + i * 0.4, t: { o, pos: o.position, vel, r: 6, hp, max: hp, kind: 'air', name: who === 'ai' ? 'Drone' : 'Wingman', dead: 0, seed: Math.random() * 9, alert: 0, bank: 0, job: false, gun: 0, mate: true }, brk: 0, side: 1, hurt: false });
    }
  }
  private go(why: string) { for (const m of this.list) this.away.push({ o: m.o, vel: m.vel.clone(), t: 0 }); this.list = []; this.left = 0; this.rest = this.crew!.rest; this.f.say(`${this.voice()}${why}. Back in ${this.rest} seconds`, 3.5); }
  update(dt: number) {
    const f = this.f, s = f.sim; if (!this.crew) return;
    this.away = this.away.filter((m) => { m.t += dt; m.vel.y += (m.fall ? -11 : 22) * dt; if (m.fall && Math.random() < dt * 30) f.puffs.add(m.o.position.clone(), m.vel.clone().multiplyScalar(0.15), 2.6, 1.6, 7, [0.08, 0.08, 0.08], [0.24, 0.23, 0.22]); m.o.position.addScaledVector(m.vel, dt); m.o.lookAt(m.o.position.clone().add(m.vel)); if (m.t < 9) return true; f.scene.remove(m.o); return false; });
    if (s.end) return; if (this.rest > 0) this.rest = Math.max(0, this.rest - dt);
    if (this.late > 0 && !s.onGround && !f.input.gearDown && (this.late -= dt) <= 0) { this.arrive(f.mode !== 'air'); if (f.mode !== 'air') f.say('Wingman: coming up beside you', 3); }
    if (!this.here) return; if (this.called) { this.left -= dt; if (this.left <= 0) return this.go('out of time, heading home'); if (this.list.every((m) => !m.air && !m.ground && !m.goal)) return this.go('all weapons gone, heading home'); if (s.onGround) return this.go('see you up there'); }
    if (this.arm !== 'hold' && !f.calm && (this.look -= dt) < 0) { this.look = 0.6; this.hunt(); }
    const yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s.heading);
    for (const m of this.list) {
      m.cool -= dt; const k = KIND[m.who], g = m.goal; if (g && (g.dead > 0 || m[g.kind] <= 0 || m.pos.distanceTo(s.pos) > 11000)) m.goal = null; const v0 = m.vel.clone(); let want: THREE.Vector3;
      // somebody on its tail: break hard. A good pilot picks the right moment and holds it longer; a drone just turns
      const foe = f.targets.find((e) => e.dead <= 0 && e.prey === m.t && e.pos.distanceTo(m.pos) < 1500 && m.vel.clone().normalize().angleTo(m.pos.clone().sub(e.pos)) < 0.9);
      if (foe && m.brk <= -1.5 && Math.random() < dt * (m.who === 'wingman' ? 3 : 1.2)) { m.brk = m.who === 'wingman' ? 2.5 + Math.random() * 2 : 1.5 + Math.random() * 1.5; const r = V(-m.vel.z, 0, m.vel.x), to = foe.pos.clone().sub(m.pos); m.side = Math.sign(r.dot(to)) || 1; if (m.who === 'wingman' && f.note.t <= 0) f.say('Wingman: bandit on my six, breaking', 2); }
      m.brk -= dt;
      if (m.brk > 0) { // turn into it, keep the speed up, and drop a little
        const dir = m.vel.clone().setY(0).normalize(), a = m.side * k.turn * (m.who === 'wingman' ? 1.7 : 1.3) * dt, c = Math.cos(a), sn = Math.sin(a), sp = Math.min(v0.length() + 30 * dt, m.who === 'ai' ? 240 : 310);
        want = V(dir.x * c + dir.z * sn, 0, -dir.x * sn + dir.z * c).multiplyScalar(sp).setY(clamp(v0.y - 20 * dt, -40, 10));
      } else if (m.goal) { // out after it: point ahead of where it's going, shoot when lined up, swing wide if too close
        const t = m.goal, to = t.pos.clone().sub(m.pos), d = to.length(), dir = m.vel.clone().normalize(), sp = clamp(Math.max(s.speed, t.vel.length() * 1.4), 110, m.who === 'ai' ? 230 : 300); if (t.kind === 'ground') to.y += Math.min(260, d * 0.12); const aim = to.addScaledVector(t.vel, d / (sp + 350)).normalize(), off = dir.angleTo(aim), near = d < (t.kind === 'air' ? 260 : 420);
        if (near) aim.copy(dir).add(V(0, 0.5, 0)).normalize(); const a = dir.angleTo(aim); want = (a > 1e-4 ? dir.lerp(aim, Math.min(1, (k.turn * dt) / a)) : dir).normalize().multiplyScalar(v0.length() + clamp(sp - v0.length(), -30 * dt, 45 * dt));
        if (m.cool <= 0 && !near && off < 0.3 && d < (t.kind === 'air' ? 2400 : 2800) && !f.shots.some((q) => q.by === m)) { m.cool = k.gap; m[t.kind]--; f.launch(m.pos, m.vel, t, t.kind === 'air' ? 'heat' : 'glide', Math.random() < k.hit * (t.kind === 'air' ? clamp(1.15 - 0.35 * (t.skill ?? 1), 0.6, 1) : 1), k.pull, m); if (!m[t.kind] && !m[t.kind === 'air' ? 'ground' : 'air'] && this.kind === 'wingman') f.say('Wingman: all out, staying with you', 3); }
      } else { // back beside you
        const at = m.slot.clone(); if (f.input.gearDown) at.y += 60; at.applyQuaternion(yaw).add(s.pos); const gap = at.sub(m.pos), far = gap.length(); want = s.vel.clone().add(gap.multiplyScalar(Math.min(1.1, 170 / Math.max(far, 1)))); if (want.length() < 60) want.setLength(60); const ch = want.clone().sub(v0), most = (far > 150 ? 60 : 46) * dt; if (ch.length() > most) ch.setLength(most); want = v0.clone().add(ch);
      }
      const floor = Math.max(0, height(m.pos.x, m.pos.z), height(m.pos.x + want.x * 2.5, m.pos.z + want.z * 2.5)) + 45; if (m.pos.y < floor) want.y = Math.max(want.y, (floor - m.pos.y) * 0.9);
      m.vel.copy(want); m.pos.addScaledVector(m.vel, dt); const acc = m.vel.clone().sub(v0).divideScalar(Math.max(dt, 1e-3)), h = Math.atan2(m.vel.x, m.vel.z), right = -acc.x * Math.cos(h) + acc.z * Math.sin(h), close = !m.goal && m.pos.distanceTo(s.pos) < 120; m.bank += (clamp(close ? s.bank() * 0.9 : Math.atan2(right, 12), -1.35, 1.35) - m.bank) * Math.min(1, dt * 5);
      m.o.lookAt(m.pos.clone().add(m.vel)); m.o.rotateZ(m.bank); if (close) m.o.rotateX(-s.alpha);
    }
  }
  /** Left to themselves they go after whatever is closest of the kind they were told to hunt, and spread out over several targets. */
  private hunt() {
    const f = this.f, s = f.sim; if (s.onGround || f.input.gearDown || s.end) return; const busy = new Map<Target, number>(); for (const m of this.list) if (m.goal) busy.set(m.goal, (busy.get(m.goal) ?? 0) + 1); let went: Target | null = null;
    for (const m of this.list) { if (m.goal || m.brk > 0) continue; const kinds = this.arm === 'both' ? (m.who === 'wingman' ? (['air', 'ground'] as const) : (['ground', 'air'] as const)) : this.arm === 'hold' ? [] : [this.arm];
      for (const want of kinds) { if (m[want] <= 0) continue; let best: Target | null = null, bw = Infinity;
        for (const t of f.targets) { if (t.dead > 0 || t.kind !== want || t.deep || !f.war.known(t)) continue; const dp = t.pos.distanceTo(s.pos), dm = t.pos.distanceTo(m.pos); if (want === 'air' ? dp > 7000 || dm > 8000 : dp > 4500 || (!t.found && !f.seen.some((q) => q.t === t))) continue;
          const w = dm * (t.job ? 0.35 : 1) * (t.prey === m.t ? 0.3 : 1) * (1 + (busy.get(t) ?? 0) * 1.5) * (t.name === 'AWACS' ? 2 : 1); if (w < bw) { bw = w; best = t; } }
        if (best) { m.goal = best; busy.set(best, (busy.get(best) ?? 0) + 1); m.cool = Math.max(m.cool, 0.8); went ??= best; break; } } }
    if (went && f.note.t <= 0 && f.time - this.told > 12) { this.told = f.time; const what = went.name === 'AWACS' ? 'radar plane' : went.name.toLowerCase(); f.say(`${this.voice()}${this.called ? 'engaging' : 'going for'} the ${what}`, 1.8); }
  }
  /** An enemy fighter may turn on one of these: the one shooting at it most likely, or one that's simply close. Later it comes back for you. */
  tempt(t: Target, dt: number) {
    const cur = t.prey?.mate ? t.prey : null;
    if (cur && (cur.dead > 0 || !this.list.some((m) => m.t === cur) || (t.back && Math.random() < dt * 0.05))) { t.prey = undefined; if (t.back) t.job = true; t.back = false; return; }
    if (cur || !this.list.length || !(t.job || t.alert > 0) || t.kind !== 'air') return;
    const chaser = this.list.find((m) => m.goal === t && m.pos.distanceTo(t.pos) < 2500), near = this.list.find((m) => m.pos.distanceTo(t.pos) < 1800), p = chaser ? 0.25 : near ? 0.06 : 0;
    if (p && Math.random() < dt * p) { const m = chaser ?? near!; t.back = t.job; t.job = false; t.prey = m.t; }
  }
  /** Gunfire hit one of them. */
  hit(t: Target, d: number) {
    const m = this.list.find((q) => q.t === t); if (!m || t.dead > 0) return; t.hp -= d;
    if (!m.hurt && t.hp < t.max * 0.6) { m.hurt = true; if (f_ok(this.f)) this.f.say(`${m.who === 'ai' ? 'AI: drone' : 'Wingman'} taking hits`, 2); }
    if (t.hp > 0) return; t.dead = 1e9; this.list = this.list.filter((q) => q !== m); this.away.push({ o: m.o, vel: m.vel.clone(), t: 0, fall: true }); this.f.say(m.who === 'ai' ? 'AI: drone down' : 'Wingman is going down', 3);
  }
  clear() { for (const m of [...this.list, ...this.away]) this.f.scene.remove(m.o); this.list = []; this.away = []; }
  dispose() { this.clear(); this.geo?.dispose(); this.twin?.traverse((m: any) => m.geometry?.dispose()); this.ac?.dispose(); }
}
