// Flight model. A point mass with a lift vector, flown by load factor, so it is stable at any frame rate and easy to tune.
// Everything about a plane comes from its hangar report: change the build and it flies differently.
import * as THREE from 'three';
import type { Delivery } from './delivery';
import { deliveryStats } from './specs';
import { NTH, bomberStats, normaliseBomber, type Bomber } from './bomber';
import { normalisePatrol, patrolStats, type Patrol } from './patrol';
import type { Report } from './systems';
import { fpm, knots } from './units';
import { TAILS, type Tail } from './tails';

const G = 9.81, RHO = 1.225, KMH = 3.6;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Craft { /** rain on the runway: the wheels grip less */ wet?: boolean; /** wheels that never fold away */ fixed?: boolean;
  /** kg without fuel, kg of fuel when full, share at take-off, kg burned a second flat out */ dry: number; fuelKg: number; fuel0: number; burn: number;
  thrust: number; /** N it can point down in a hover, if not all of it */ lift?: number; area: number; /** m/s the engine can reach, and m/s the airframe can take */ vMax: number; vLimit: number; gMax: number; /** t under the wings, and wing strength: together with weight these set the safe g */ hung: number; strength: number; roll: number;
  heat: number; heatSeconds: number; balance: number; /** 1 left wing heavy, -1 right */ lean: number; /** thrust a top intake loses in a hard pull */ blank: number; burner: boolean; prop: boolean; floats: boolean; ops: 'runway' | 'carrier' | 'vertical' | 'rough'; /** short-strip kit: bigger flaps and reverse thrust */ short?: boolean; /** flies on its nozzles past the stall */ agile?: boolean; /** low-level kit */ low?: boolean; /** how the tail flies */ tail?: Tail; /** only reaches full speed in thin air, high up */ thin?: boolean;
}
type Lean = Omit<Report, 'run' | 'warns' | 'launchMax' | 'landMax' | 'dashMax'>;
export const craftFrom = (r: Lean, prop: boolean): Craft => ({ dry: r.dry * 1000, fuelKg: r.fuelCap * 1000, fuel0: r.fuel, burn: (r.burnRate * 1000) / 60, thrust: r.thrust * 1000, lift: r.lift * 1000, area: r.area, vMax: r.engineSpeed / KMH, vLimit: r.speedLimit / KMH, gMax: r.gMax, hung: r.hung, strength: r.strength, roll: r.roll, heat: r.heat, heatSeconds: r.heatSeconds, balance: r.balance, lean: r.lean, blank: r.blank, burner: r.burner, prop, floats: false, ops: r.ops, short: r.ops === 'rough', agile: r.agile, low: r.low, tail: r.tail });
export function craftFromDelivery(s: Delivery): Craft {
  const d = deliveryStats(s), f = { hopper: 0, courier: 1, hauler: 2, freighter: 3 }[s.frame], mass = (d.empty + d.load * 0.6) * 1000;
  return { dry: mass * 0.88, fuelKg: mass * 0.12, fuel0: 1, burn: (mass * 0.12) / (240 * 60), thrust: mass * G * [0.36, 0.34, 0.3, 0.32][f] * (1 + 0.12 * (s.engine - 1)), area: [17, 34, 105, 165][f], vMax: d.speed / KMH, vLimit: (d.speed * 1.25) / KMH, gMax: 3.8, hung: 0, strength: mass, roll: [75, 55, 38, 32][f], heat: 0.5, heatSeconds: Infinity, balance: 0, lean: 0, blank: 0, burner: false, prop: s.frame !== 'freighter', floats: s.gear === 'floats', ops: 'runway' };
}
/** left: bombs still aboard. sweep: 0 wings spread, 1 folded back, for the one that can. */
export function craftFromBomber(a: Bomber, left?: number, sweep = 0): Craft {
  const s = normaliseBomber(a), d = bomberStats(s, left), f = NTH[s.frame], cap = d.fuel / s.fuel, full = (d.empty + cap + 6) * 1000, top = lerp(d.slow, d.speed, sweep);
  return { dry: (d.empty + d.load) * 1000, fuelKg: cap * 1000, fuel0: s.fuel, burn: (d.fuel * 1000) / (d.minutes * 60), thrust: d.thrust * 1000, area: d.area * (1 - 0.2 * sweep), vMax: top / KMH, vLimit: (f === 2 ? lerp(1300, d.speed * 1.06, sweep) : d.speed * 1.18) / KMH, gMax: [3.4, 2.8, 4.6, 5.2, 3.4][f] * (1 + 0.1 * sweep), hung: 0, strength: (0.00013 * full) / 0.8, roll: [42, 32, 78, 95, 46][f], heat: [0.62, 0.6, 0.94, 0.6, 0.6][f], heatSeconds: Infinity, balance: 0, lean: 0, blank: 0, burner: f === 2, prop: f === 0, floats: false, ops: 'runway' };
}
/** left: torpedoes still aboard. */
export function craftFromPatrol(a: Patrol, left?: number): Craft {
  const s = normalisePatrol(a), d = patrolStats(s, left), f = { deck: 0, needle: 1, soar: 2 }[s.frame], cap = d.fuel / s.fuel, full = (d.empty + cap + 2) * 1000;
  return { dry: (d.empty + d.load) * 1000, fuelKg: cap * 1000, fuel0: s.fuel, burn: (d.fuel * 1000) / (d.minutes * 60), thrust: d.thrust * 1000, area: d.area, vMax: d.speed / KMH, vLimit: (d.speed * [1.25, 1.06, 1.18][f]) / KMH, gMax: [3.6, 5.5, 2.7][f], hung: 0, strength: (0.00013 * full) / 0.8, roll: [60, 85, 34][f], heat: [0.5, 0.93, 0.6][f], heatSeconds: Infinity, balance: 0, lean: 0, blank: 0, burner: f === 1, thin: f === 1, prop: f === 0 && s.engine < 3, floats: false, ops: s.ops };
}
/** The ship's catapult: stroke in metres, energy in joules, hardest shove in m/s2. And the most energy an arrestor wire soaks up. */
export const CAT = { L: 95, E: 12e6, a: 31 }, WIRE = 32e6, /** share of full thrust that points down in a hover */ LIFT = 0.8;
/** A short run: how far it has on the ship, and the share of thrust that holds it up with the nozzles halfway. */
export const DASH = { L: 140, up: 0.56 };
const slow = (c: Craft) => (2 * G) / (RHO * c.area * (1.5 + 0.5 * (c.tail?.flaps ?? 1))); // stall speed squared per kg, flaps down
/** Heaviest launch and landing for planes that don't use a runway, t. */
export function launchMax(c: Craft): { up: number; down: number; /** with a short run, vertical planes only */ run?: number } | null {
  if (c.ops === 'vertical') { // lift from the jet, plus what the wings give at the speed it reaches by the bow
    const t = DASH.up * c.thrust, w = (0.9 * G * 1.55 * DASH.L * c.thrust) / slow(c), run = (t + Math.sqrt(t * t + 4.12 * G * w)) / (2.06 * G) / 1000;
    return { run, up: ((c.lift ?? c.thrust) * LIFT) / (G * 1.06) / 1000, down: ((c.lift ?? c.thrust) * LIFT) / (G * 1.02) / 1000 }; }
  if (c.ops === 'carrier') return { up: Math.sqrt((2 * CAT.E + 1.5 * CAT.L * c.thrust) / (0.98 * slow(c))) / 1000, down: Math.sqrt((2 * WIRE) / (1.5 * slow(c))) / 1000 };
  return null;
}

/** Metres of runway needed at full throttle. Infinity when it never gets there. */
export function takeoffRun(c: Craft, kind: 'runway' | 'dirt' = 'runway') {
  const s = new Sim(c, () => ({ y: 0, kind }), 1, 0), i: Input = { pitch: 0, roll: 0, throttle: 1, gearDown: true, brake: false, free: true, easy: true, hover: false, dump: false }; s.place(0, 0, null, 0, 0); s.power = 1; s.flap = 1;
  for (let t = 0; t < 120; t += 0.1) { s.step(0.1, i); if (s.speed > s.stall(1) * 1.06) return Math.max(40, s.pos.z * 1.08); if (s.end) break; } return Infinity;
}

export interface Input { /** -1..1, positive pulls the nose up */ pitch: number; /** -1..1, positive rolls right */ roll: number; throttle: number; gearDown: boolean; brake: boolean; /** nobody is holding the stick: fly level */ free: boolean; /** smooth steering: the stick picks a turn and a climb, and the plane works out the rest. Otherwise the stick is roll and pull. */ easy: boolean; /** nozzles down */ hover: boolean; dump: boolean }
export type Ground = (x: number, z: number) => { y: number; kind: 'runway' | 'dirt' | 'grass' | 'water' | 'deck' };
export type End = { title: string; text: string } | null;

/** How much tighter than real the turns are, below the speed of sound. */ const TIGHT = 1.45;
export class Sim {
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); /** flight-path frame: +z along the velocity, +y lift, +x left */ q = new THREE.Quaternion();
  n = 1; alpha = 0; rr = 0; hot = 0.3; stress = 0; fire = 0; fuel = 1; power = 0; flap = 0; gear = 0; nose = 0; shake = 0; time = 0; mass = 1; gLimit = 9;
  onGround = true; airborneOnce = false; end: End = null; stalled = false; /** last touchdown, m/s of sink */ touch: number | null = null; heading = 0;
  /** nozzles: 0 aft, 1 straight down */ jet = 0; /** airbrakes, 0 to 1 */ slab = 0; /** catapult: waiting, then metres run */ cat: { t: number; d: number } | null = null; /** deck crew are not ready: no launch yet */ hold = false; /** slowing on an arrestor wire, m/s2 */ trap = 0; /** something worth telling the pilot */ event = ''; /** sitting with nozzles down but too heavy to rise */ heavy = false; wash = 0;
  /** just landed: stays down until the stick is eased or power goes back on */ private down = false; private cd = 0; private a = new THREE.Vector3(); private sx = 0; private sy = 0; private yr = 0; private missed = false;
  constructor(public c: Craft, public ground: Ground, /** centre of gravity above the wheels, and nose-up angle when parked */ public h0: number, public sit: number) { this.fuel = c.fuel0; this.retune(c); }

  /** Call again when the load changes: bombs gone means lighter, cleaner and faster. Dropped tanks take their fuel with them. */
  retune(c: Craft) { if (c !== this.c) this.fuel = Math.min(1, (this.fuel * this.c.fuelKg) / c.fuelKg); this.c = c; this.cd = this.thrustAt(1, c.vMax) / (c.vMax * c.vMax); this.weigh(); }
  private weigh() { const c = this.c; this.mass = c.dry + c.fuelKg * this.fuel; this.gLimit = Math.max(1.5, c.gMax * Math.min(1, 0.85 / ((0.00013 * this.mass + c.hung) / c.strength))); }
  /** the speed it turns fastest at: any slower the wing runs out of lift, any faster it hits its g limit and the circle gets wider */
  get corner() { return this.stall(0) * Math.sqrt(Math.max(1, this.gLimit)); }
  stall(flap = this.flap) { return Math.sqrt((2 * this.mass * G) / (RHO * this.c.area * (1.5 + (this.c.short ? 0.85 : 0.5) * (this.c.tail?.flaps ?? 1) * flap))); }
  get speed() { return this.vel.length(); }
  get kmh() { return this.speed * KMH; }
  get hovering() { return !this.onGround && this.jet > 0.02; }
  agl() { return this.pos.y - this.ground(this.pos.x, this.pos.z).y - this.h0; }
  bank() { const x = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q); return Math.atan2(x.y, u.y); }
  /** Attitude to draw: the flight path plus angle of attack. */
  attitude(o: THREE.Quaternion) { o.copy(this.q).multiply(tmpQ.setFromAxisAngle(X, -this.alpha)); return this.onGround ? o : o.multiply(tmpQ.setFromAxisAngle(Y, -this.dr * 0.28)); }

  private share(t: number) { return this.c.burner ? (t < 0.85 ? (t / 0.85) * 0.66 : 0.66 + ((t - 0.85) / 0.15) * 0.34) : t; }
  private thrustAt(t: number, v: number) { const c = this.c, s = this.share(t); return c.thrust * s * (c.prop ? clamp(1.12 - 0.62 * (v / c.vMax), 0.2, 1.12) : 0.82 + 0.18 * clamp(v / c.vMax)); }

  /** Throttle that holds speed v, wheels and flaps down, climbing at this slope. */
  trim(v: number, slope: number) { const m0 = this.mass, D = this.cd * v * v * 1.85 + m0 * G * (0.07 * Math.min(1.5, (v / this.stall(0)) ** 2 / 1.7) + 0.085 * Math.min(2, (this.stall(0) / v) ** 2) + slope); let a = 0, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (this.thrustAt(m, v) < D) a = m; else b = m; } return (a + b) / 2; }

  place(x: number, z: number, y: number | null, heading: number, v: number, fuel = this.c.fuel0) {
    const g = this.ground(x, z); this.onGround = y === null; this.pos.set(x, y === null ? g.y + this.h0 : y, z); this.heading = heading; this.fuel = fuel; this.weigh();
    this.vel.set(Math.sin(heading) * v, 0, Math.cos(heading) * v); this.q.setFromAxisAngle(Y, heading); this.nose = this.onGround ? this.sit : 0; this.alpha = this.nose; this.airborneOnce = !this.onGround;
    Object.assign(this, { dr: 0, dv: 0, ask0: 0, dead: 0, post: 0, following: false, keep: 0, loop: false, slip: 0, n: 1, rr: 0, hot: 0.3, stress: 0, fire: 0, shake: 0, end: null, touch: null, stalled: false, down: false, jet: 0, cat: null, hold: false, slab: 0, trap: 0, event: '', heavy: false, sx: 0, sy: 0, yr: 0, wash: 0, missed: false });
  }
  /** how far past the stall it is hanging on its nozzles, 0 to 1 */ post = 0; /** riding the shape of the ground */ following = false;
  /** climb angle to hold once the stick is let go */ private keep = 0; private loop = false; private slip = 0; /** side-to-side sway: how far and how fast */ private dr = 0; private dv = 0; private ask0 = 0; /** seconds left of a deep stall */ dead = 0;
  /** slowing on reverse thrust, m/s2 */ reverse = 0;
  crash(title: string, text: string) { if (!this.end) this.end = { title, text }; }

  /** Heat and fuel for a share of full thrust. Returns how much of it the engine still gives. */
  private engine(dt: number, s: number) {
    const c = this.c, load = s * c.heat;
    if (load > 1 && c.heatSeconds < 1e6) this.hot += ((0.7 / c.heatSeconds) * dt * (load - 1)) / (c.heat - 1);
    else this.hot = Math.max(0.3 + 0.55 * load, this.hot - (1.02 - load) * 0.09 * dt);
    if (this.hot > 1.12) { this.fire += dt; if (this.fire > 8) this.crash('Engine fire', 'It ran past its heat limit for too long. Ease the throttle when the heat bar turns red.'); } else this.fire = Math.max(0, this.fire - dt);
    // thick air down low costs fuel, an afterburner most of all
    const h = this.pos.y, thirst = (h < 2500 ? lerp(1.7, 1, clamp(h / 2500)) : lerp(1, 0.6, clamp((h - 2500) / 4000))) * (c.burner && s > 0.68 ? 1 + 0.9 * clamp(1 - h / 3000) : 1);
    this.fuel = Math.max(0, this.fuel - (Math.max(s, 0.04) * c.burn * dt * thirst) / c.fuelKg);
    return this.fuel > 0 ? (this.hot > 1 ? 0.6 : 1) : 0;
  }

  step(dt: number, i: Input) {
    if (this.end) return;
    const c = this.c; this.time += dt; this.weigh();
    const V = this.speed, Vs0 = this.stall(0), ease = 1 - Math.exp(-dt * 26);
    this.sx = lerp(this.sx, i.free ? 0 : i.roll, ease); this.sy = lerp(this.sy, i.free ? 0 : i.pitch, ease); // takes the steps out of touch input
    this.gear = clamp(this.gear + (i.gearDown ? -dt : dt) / 1.3); // 0 down, 1 up
    this.flap = clamp(this.flap + (i.gearDown && (this.onGround || V < Vs0 * 1.9) ? dt : -dt) / 2);
    this.power = lerp(this.power, this.fuel > 0 ? i.throttle : 0, 1 - Math.exp(-dt * (c.prop ? 4 : 2.6)));
    this.slab = clamp(this.slab + (i.brake ? dt : -dt) * 4);
    if (i.dump) this.fuel = Math.max(0.05, this.fuel - dt * 0.05);
    this.wash = 0;
    if (!this.onGround && (this.jet > 0.02 || (i.hover && V < this.stall(1) * 2.3))) return this.hang(dt, i);

    if (this.onGround) return this.roll(dt, i, V);
    const T = this.thrustAt(this.power, V) * this.engine(dt, this.share(this.power)) * (1 - c.blank * clamp((this.n - 3) / 3)); if (this.end) return;

    // ---- lift. The stick asks for a push in some direction, the plane banks to point its wings that way, and the air decides how much there is
    const Vs = this.stall(), tl = c.tail ?? TAILS.single, avail = (V / Vs) ** 2 * lerp(tl.grip, 1, clamp((V / Vs - 1.3) / 1.2)) + (c.agile ? ((0.6 * T) / (this.mass * G)) * clamp((230 - V) / 90) : 0), F = this.vel.clone().normalize(), U = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), bank = this.bank(), x = this.sx, y = this.sy, pow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
    const cosG = Math.sqrt(Math.max(0, 1 - F.y * F.y)), rate = ((Math.min(c.roll, 220) * Math.PI) / 180) * clamp(V / (Vs * 2), c.agile ? 0.7 : 0.3, 1);
    // low-level kit: below 400 m it looks ahead and rides the shape of the ground
    let tfr: number | null = null; if (c.low && !i.gearDown && V > Vs * 1.3 && this.agl() < (this.following ? 900 : 400)) { const gy = (t: number) => this.ground(this.pos.x + this.vel.x * t, this.pos.z + this.vel.z * t).y, over = 23 + V * 0.025, bend = (clamp(Math.min(avail, this.gLimit), 1.5, 4.5) - 1) * G * 0.5, top = gy(0) + over - this.pos.y; tfr = top / (V * (top > 0 ? 1 : 1.5)); for (const t of [0.4, 0.8, 1.2, 1.7, 2.3, 3, 3.8, 4.8, 6, 7.5, 9.2]) tfr = Math.max(tfr, (gy(t) + over - this.pos.y) / (V * Math.max(0.4, t - 0.5)) - (bend * Math.max(0, t - 0.8)) / (2 * V)); // it can still pull up on the way there, so far hills count for less
      tfr = clamp(tfr, -0.6, 0.8); } this.following = tfr !== null;
    let want: number, ask: number, slip = 0;
    if (!i.free) this.keep = F.y;
    if (i.easy || i.free) {
      const top = Math.max(0.4, Math.min(avail * 0.97, this.gLimit * 0.97)), over = (this.loop = !i.free && y > (this.loop ? 0.3 : 0.5) && (Math.abs(F.y) > (this.loop ? 0.7 : 0.86) || U.y < (this.loop ? 0.25 : 0))); // going over the top
      if (over) { want = cosG * U.y + pow(y, 1.25) * (top - 0.5); ask = x * rate * 0.6; }
      else {
        if (i.free && (this.keep < 0.05 || V < Vs * 1.6)) this.keep *= Math.exp(-dt * 1.4); // let go: a climb carries on while there is speed for it, a dive levels out
        const path = tfr !== null ? tfr : i.gearDown ? clamp(F.y, -0.06, 0.05) : Math.max(clamp(this.keep, -0.3, 0.42), this.agl() < 160 && V > Vs * 1.3 ? 0.07 : -1); let up = cosG, side = 0;
        if (tfr !== null && (i.free || Math.abs(y) < 0.1)) up += clamp(((tfr - F.y) * V) / (G * 0.75), -2.2, Math.max(0.5, Math.min(6, top - cosG))); else if (i.free) up += clamp((path - F.y) * 2, F.y > 0 && this.agl() < 80 ? 0 : -1.2, 2.2);
        if (!i.free) { up += y >= 0 ? pow(y, 1.25) * Math.max(0, top - cosG) : -pow(-y, 1.25) * Math.min(2.2, 0.55 * top + 0.5); side = pow(x, 1.3) * 0.88 * Math.sqrt(Math.max(0.12, top * top - 1)); }
        const l = Math.hypot(up, side); if (l > top) { up *= top / l; side *= top / l; }
        const tilt = Math.atan2(side, Math.max(up, 0.3)); let gap = tilt - bank; if (gap > Math.PI) gap -= 2 * Math.PI; if (gap < -Math.PI) gap += 2 * Math.PI;
        ask = clamp(gap * (i.free ? 3.6 : 4.8), -rate, rate); want = up * Math.cos(bank) + side * Math.sin(bank); if (V > Vs * 1.25) slip = clamp(side - this.n * Math.sin(bank), -1.6, 1.6) * 0.6 * tl.yaw; // rudder: the nose starts round while the wings are still rolling
      }
    } else {
      const level = Math.abs(bank) < 1.3 && U.y > 0, hold = level ? clamp(cosG / Math.max(Math.cos(bank), 0.4), 0, 2.5) : cosG * U.y, top = Math.max(hold, Math.min(avail * 0.98, c.gMax));
      want = y >= 0 ? lerp(hold, top, pow(y, 1.35)) : lerp(hold, -Math.min(3, avail * 0.6), pow(-y, 1.35)); ask = pow(x, 1.5) * rate - c.lean * 0.5 * clamp((2 * Vs) / V) ** 2; // a lopsided load pulls, less so at speed
    }
    // after a roll the nose swings from side to side until the fins settle it
    { const w = 2.9; this.dv += ((ask - this.ask0) * 1.5 * tl.sway - w * w * this.dr - 2 * tl.calm * w * this.dv) * dt; this.dr = clamp(this.dr + this.dv * dt, -0.6, 0.6); this.ask0 = lerp(this.ask0, ask, 1 - Math.exp(-dt * 5)); if (!i.gearDown) slip += this.dr * 2.4; }
    // a T-tail in the wake of a stalled wing can't push the nose down, so it hangs there until the speed comes back
    if (tl.deep) { if (this.stalled) this.dead = 1.6; else this.dead = Math.max(0, this.dead - dt * (V > Vs * 1.35 ? 3 : 0.5)); if (this.dead > 0) want = Math.min(want, 0.75) * 0.9 + 0.08; }
    ask = clamp(ask, -rate * (1 + 0.45 * Math.min(0, c.lean)), rate * (1 - 0.45 * Math.max(0, c.lean)));
    // past the stall on the nozzles: slow down, pull right back, and the nose swings round ahead of the path
    const ps = c.agile && !i.free && this.fuel > 0 && V > 15 ? clamp((y - 0.8) / 0.18) * clamp((200 - V) / 45) : 0; this.post = lerp(this.post, ps, 1 - Math.exp(-dt * (ps > this.post ? 3.4 : 4.2)));
    this.stalled = !c.agile && V < Vs * 1.22 && (want > avail * 0.96 || avail < 1); want = clamp(want, -avail * 0.7, avail);
    const heavy = Math.max(0, -c.balance - 0.2), twitch = Math.max(0, c.balance - 0.2);
    this.n = lerp(this.n, want * (1 + twitch * 0.1 * Math.sin(this.time * 9)), 1 - Math.exp(-dt / ((0.085 * (1 + heavy * 2.5)) / (1 + twitch) / tl.pitch ** 2)));

    // ---- drag: tuned so full throttle settles at the speed shown in the hangar. Throttle shut opens the airbrakes a little, the brake all the way, easing off before it can stall
    const gearOut = 1 - this.gear, shut = i.throttle < 0.03 && this.airborneOnce ? 1 : 0, air = Math.max(shut, this.slab * 2.6 * clamp((V / Vs0 - 1.02) / 0.25)), D = this.cd * (c.thin ? lerp(4.2, 1, clamp(this.pos.y / 7500)) : 1) * V * V * (1 + 0.5 * gearOut + 0.35 * this.flap + 0.9 * air) + this.mass * 1.3 * air + this.mass * G * (0.045 * gearOut + 0.025 * this.flap) * Math.min(1.5, (V / Vs0) ** 2 / 1.7) + this.mass * G * 0.085 * tl.bleed * this.n * this.n * Math.min(2, (Vs0 / Math.max(V, 20)) ** 2) + this.post * this.post * 0.55 * V * V * c.area;
    // a nudge past real physics: the path bends harder than the wings alone would manage, most of all below the speed of sound
    const tight = i.gearDown ? 1 : lerp(TIGHT, 1.12, clamp((V - 290) / 130));
    this.a.copy(U).multiplyScalar(this.n * G); this.a.y -= G; this.a.addScaledVector(F, G * F.y).multiplyScalar(tight).addScaledVector(F, (T - D) / this.mass - G * F.y); this.slip = lerp(this.slip, slip, 1 - Math.exp(-dt * 14)); if (Math.abs(this.slip) > 0.01) { const l = Math.hypot(F.x, F.z) || 1; this.a.x -= (F.z / l) * this.slip * G; this.a.z += (F.x / l) * this.slip * G; }
    this.vel.addScaledVector(this.a, dt);
    const nF = this.a.copy(this.vel).normalize(); this.q.premultiply(tmpQ.setFromUnitVectors(F.set(0, 0, 1).applyQuaternion(this.q), nF)); // keep the frame lined up with the path
    this.rr = lerp(this.rr, ask, 1 - Math.exp(-dt / 0.1));
    this.q.premultiply(tmpQ.setFromAxisAngle(nF, this.rr * dt)).normalize();
    this.alpha = lerp(this.alpha, clamp((this.n / Math.max(avail, 0.2)) * 0.23, -0.14, 0.32) + (this.stalled ? 0.04 : 0) + this.post * 1.12, 1 - Math.exp(-dt * 9));
    this.heading = Math.atan2(nF.x, nF.z); this.jet = 0;
    this.pos.addScaledVector(this.vel, dt);

    // ---- what the airframe thinks of all this
    const over = this.n / this.gLimit, fast = V / c.vLimit;
    this.shake = clamp((fast - 0.97) * 6) + clamp((over - 0.95) * 3) * 0.6 + (this.stalled ? 0.5 : 0);
    this.stress = Math.max(0, this.stress + (over > 1.04 ? (over - 1) * 1.7 * dt : 0) + (fast > 1.05 ? (fast - 1.03) * 1.1 * dt : 0) - (over <= 1.04 && fast <= 1.05 ? 0.25 * dt : 0));
    if (this.stress > 1) return over > 1.04 ? this.crash('The wings folded', `They broke at ${this.n.toFixed(1)} g. This build is only safe to ${this.gLimit.toFixed(1)} g at this weight.`) : this.crash('It shook itself apart', `Past ${knots(c.vLimit * KMH)} kt this airframe can't hold together. Throttle back or fit faster wings.`);
    this.meet(V, Vs0);
  }

  /** Touching down, or worse. */
  private meet(V: number, Vs0: number) {
    const c = this.c, g = this.ground(this.pos.x, this.pos.z), gap = this.pos.y - this.h0 - g.y; if (gap > 0) { this.airborneOnce ||= gap > 6; return; }
    const sink = -this.vel.y, tilt = Math.abs(this.bank()), slow = this.jet > 0.5;
    if (g.kind === 'deck' && gap < -2.5) return this.crash('Hit the ship', 'Stay above the deck until you are over it.');
    if (g.kind === 'water' && !c.floats) return this.crash('Into the water', 'Only planes on floats can land out here.');
    if (g.kind !== 'water' && c.floats) return this.crash('Floats on dry land', 'This one needs water to land on.');
    if (sink > 22 || (g.kind === 'grass' && V > Vs0 * 1.9)) return this.crash('Into the ground', sink > 22 ? `It was dropping at ${fpm(sink, 100)} feet a minute. Start pulling out higher up.` : 'That was terrain, not runway.');
    if (!c.floats && !c.fixed && this.gear > 0.25) return this.crash('Wheels up', 'It slid in on its belly. Put the gear down before you land.');
    if (tilt > 0.42) return this.crash('Wingtip strike', 'Level the wings before you touch down.');
    const most = c.ops === 'carrier' ? 10 : c.short ? 9 : slow ? 6 : 7.5;
    if (sink > most) return this.crash('Hit too hard', `You came down at ${fpm(sink, 50)} feet a minute. ${slow ? 'Keep the throttle just below halfway near the ground.' : 'Ease back just before the ground to slow the drop.'}`);
    if (this.airborneOnce) this.touch = sink;
    this.onGround = true; this.pos.y = g.y + this.h0; this.nose = slow ? this.sit : Math.max(this.sit, this.alpha); this.vel.y = 0; if (V > 3 && !slow) this.heading = Math.atan2(this.vel.x, this.vel.z); this.n = 1; this.down = this.airborneOnce; this.missed = false;
  }

  /** Riding the jet instead of the wings. Throttle picks climb or sink, stick turns and moves forward or back. */
  private hang(dt: number, i: Input) {
    const c = this.c, m = this.mass, sn = Math.sin(this.heading), cs = Math.cos(this.heading), v = this.vel, vf = v.x * sn + v.z * cs, vs = -v.x * cs + v.z * sn, Vs = this.stall(1), up = i.throttle, agl = this.agl();
    let climb = up > 0.58 ? ((up - 0.58) / 0.42) * 9 : up < 0.42 ? (-(0.42 - up) / 0.42) * 7 : 0; if (climb < 0) climb = Math.max(climb, -(0.9 + Math.max(0, agl) * 0.2)); if (!i.hover) climb = 2.2;
    const aim = i.hover ? (i.brake ? 0 : this.sy < 0 ? -this.sy * 38 : -this.sy * 10) : Vs * 1.7, lift = (c.lift ?? c.thrust) * LIFT * (this.fuel > 0 ? (this.hot > 1 ? 0.6 : 1) : 0);
    let ay = clamp((climb - v.y) * 2, -5, 6); const wing = Math.min(G + ay, G * Math.max(0, vf / Vs) ** 2); let need = Math.max(0, G + ay - wing) * m; const short = need > lift * 1.001; this.heavy = (G - G * Math.max(0, vf / Vs) ** 2) * m > lift; if (short) { need = lift; ay = lift / m + wing - G; }
    const left = Math.sqrt(Math.max(0, lift * lift - need * need)) / m, af = clamp((aim - vf) * (i.brake ? 1.4 : 0.8), i.brake ? -9.5 : -6.5, Math.min(i.hover ? 5 : 8, left + 0.6));
    this.engine(dt, Math.min(1, Math.hypot(need, m * Math.max(0, af)) / Math.max(lift, 1)) * 0.92); if (this.end) return;
    this.yr = lerp(this.yr, this.sx * 1.0 * (1 - 0.55 * clamp(vf / 70)), 1 - Math.exp(-dt * 5)); this.heading -= this.yr * dt;
    v.x += (sn * af + cs * vs * 1.5) * dt; v.z += (cs * af - sn * vs * 1.5) * dt; v.y += ay * dt; this.pos.addScaledVector(v, dt);
    const down = !i.hover && vf > Vs * 1.1 ? 0 : need < 1 ? 0.15 : Math.atan2(need, m * Math.max(0, af)) / (Math.PI / 2); this.jet = clamp(this.jet + clamp(down - this.jet, -dt * 0.9, dt * 0.9), i.hover ? 0.03 : 0);
    const tip = clamp(0.04 - af * 0.035 + 0.1 * clamp(vf / Vs) * (af < 0 ? 1 : 0.4), -0.2, 0.26), lean = -clamp(this.yr * (0.1 + vf * 0.012), -0.6, 0.6), k = 1 - Math.exp(-dt * 4), was = this.rollNow();
    this.alpha = lerp(this.alpha, tip, k); this.q.setFromAxisAngle(Y, this.heading).multiply(tmpQ.setFromAxisAngle(Z, lerp(was, -lean, k))); this.n = 1 + ay / G; this.rr = 0; this.stalled = false; this.stress = Math.max(0, this.stress - dt * 0.25); this.shake = agl < 12 ? 0.12 : 0.05; this.wash = clamp(1 - agl / 16) * clamp(need / (m * G));
    if (!i.hover && this.jet < 0.03) { const f = this.a.copy(v).normalize(); this.q.premultiply(tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1).applyQuaternion(this.q), f)); this.jet = 0; } // flying on the wings again
    this.meet(Math.hypot(v.x, v.z), this.stall(0));
  }
  private rollNow() { return this.bank(); }

  /** On the wheels (or floats). */
  private roll(dt: number, i: Input, V0: number) {
    const c = this.c, m = this.mass, g = this.ground(this.pos.x, this.pos.z), Vs = this.stall(), rough = g.kind === 'grass' ? 0.07 : g.kind === 'dirt' ? 0.035 : g.kind === 'water' ? 0.05 : 0.018;
    if (g.y < this.pos.y - this.h0 - 1.2) { this.onGround = false; this.n = 0.4; this.trap = 0; return; } // off the edge
    if (g.kind === 'water' && !c.floats) return this.crash('Into the water', 'The wheels ran out of land.');
    const dash = c.ops === 'vertical' && !i.hover && !this.down && i.throttle > 0.6; // a short run: nozzles come halfway down as it picks up speed
    this.jet = clamp(this.jet + clamp((i.hover ? 1 : dash && V0 > 9 ? 0.5 : 0) - this.jet, -dt * 0.8, dt * 0.8));
    if (i.hover) { // nozzles down: brakes on, and up it goes if the engine can lift the weight
      const go = i.throttle > 0.58, k = this.engine(dt, go ? 0.92 : 0.1); this.wash = this.jet * clamp((this.power - 0.1) * 1.4); this.heavy = go && this.jet > 0.95 && (c.lift ?? c.thrust) * LIFT * k < m * G * 1.02;
      const V = Math.max(0, V0 - 5 * dt); this.vel.setLength(V0 > 0.01 ? V : 0); this.pos.addScaledVector(this.vel, dt); this.n = 1; this.shake = go ? 0.15 : 0; this.nose = this.alpha = lerp(this.alpha, this.sit, 1 - Math.exp(-dt * 4)); this.q.setFromAxisAngle(Y, this.heading);
      if (go && !this.heavy && this.jet > 0.95 && this.power > 0.5) { this.onGround = false; this.vel.y = 0.6; this.pos.y += 0.06; this.touch = null; } return;
    }
    const T = this.thrustAt(this.power, V0) * this.engine(dt, this.share(this.power)); if (this.end) return;
    if (this.cat) { // catapult
      const k = this.cat; this.n = 1; this.alpha = this.nose = lerp(this.nose, this.sit, 0.1); this.q.setFromAxisAngle(Y, this.heading); this.shake = k.d > 0 ? 0.7 : this.power * 0.12;
      if (k.d <= 0) { this.vel.set(0, 0, 0); k.t = i.throttle > 0.8 && !this.hold ? k.t + dt : 0; if (k.t < 0.9) return; this.event = 'cat'; }
      const a = Math.min(CAT.E / (CAT.L * m), CAT.a) + T / m, V = V0 + a * dt; k.d += V * dt; this.vel.set(Math.sin(this.heading) * V, 0, Math.cos(this.heading) * V); this.pos.addScaledVector(this.vel, dt);
      if (k.d >= CAT.L) { this.cat = null; this.onGround = false; this.vel.y = V * 0.012; this.q.premultiply(tmpQ.setFromUnitVectors(this.a.set(Math.sin(this.heading), 0, Math.cos(this.heading)), this.vel.clone().normalize())); this.n = Math.min(1, (V / this.stall()) ** 2); this.nose = this.alpha = 0.14; this.touch = null; } return;
    }
    if (i.brake || (i.throttle < 0.03 && this.airborneOnce)) this.down = true; // weight goes onto the wheels, so they can grip
    const lift = clamp((V0 / Vs) ** 2 * (this.down ? 0.18 : 0.7), 0, 1);
    if (g.kind === 'deck' && c.ops === 'carrier' && this.down && !this.trap && !this.missed && V0 > 12) { const w = this.wire?.(this.pos.x, this.pos.z) ?? 0; if (w > 0) { if (0.5 * m * V0 * V0 > WIRE * 1.35) { this.missed = true; this.event = 'snap'; } else { this.trap = (V0 * V0) / 150; this.event = 'trap' + w; } } else if (w < 0) { this.missed = true; this.event = 'bolter'; } }
    const stop = this.trap ? 0 : i.brake ? (c.wet ? 0.42 : 0.62) : i.throttle < 0.03 ? (c.wet ? 0.18 : 0.25) : 0, res = this.trap + (rough + stop) * G * (1 - lift) + (this.cd * 1.5 * V0 * V0) / m + (this.reverse = i.brake && c.short && V0 > 8 && this.fuel > 0 ? Math.min(5, (0.42 * c.thrust) / m) : 0), push = this.trap ? 0 : (T * Math.cos((this.jet * Math.PI) / 2)) / m;
    const V = Math.max(0, V0 + push * dt - Math.min(res * dt, V0 + push * dt)); if (this.trap && V < 0.5) { this.trap = 0; this.missed = true; }
    this.heading -= this.sx * 0.75 * clamp(V / 6) * (1 / (1 + V / 22)) * dt;
    // the tail comes up with speed on a taildragger; pulling back raises the nose once there is air over the wing
    const bite = clamp((V / Vs - 0.72) / 0.3), rest = lerp(this.sit, Math.min(this.sit, 0.02), clamp((V / Vs - 0.35) / 0.35)), heavy = Math.max(0, -c.balance - 0.2);
    this.nose = lerp(this.nose, rest + bite * Math.max(0, i.pitch) * 0.2 * (1 - heavy * 0.5), 1 - Math.exp(-dt * 3));
    this.alpha = this.nose; this.n = 1; this.rr = 0; this.stalled = false; this.heavy = false; this.stress = Math.max(0, this.stress - dt * 0.3); this.shake = g.kind === 'grass' ? clamp(V / 60) * 0.5 : g.kind === 'dirt' ? clamp(V / 60) * 0.28 : this.trap ? 0.8 : i.brake ? clamp(V / 50) * 0.22 : 0;
    this.q.setFromAxisAngle(Y, this.heading); this.vel.set(Math.sin(this.heading) * V, 0, Math.cos(this.heading) * V);
    this.pos.addScaledVector(this.vel, dt); const g2 = this.ground(this.pos.x, this.pos.z); if (g2.y > this.pos.y - this.h0 - 1.2) this.pos.y = g2.y + this.h0;
    if (this.down && ((i.pitch < 0.05 && this.nose < this.sit + 0.03 && i.throttle > 0.3) || i.throttle > 0.6)) this.down = false;
    if (dash && this.jet > 0.48 && c.thrust * DASH.up * (this.power / Math.max(i.throttle, 0.6)) * (this.hot > 1 ? 0.6 : 1) + m * G * 0.9 * Math.min(1, (V / this.stall(1)) ** 2) > m * G * 1.03) { this.onGround = false; this.vel.y = 1; this.pos.y += 0.05; this.n = 1.05; this.touch = null; return; }
    if (!this.down && !this.trap && ((V > Vs * 1.04 && i.pitch > 0.12 && this.nose > 0.085) || V > Vs * (g.kind === 'deck' ? 1.12 : 1.6))) { // off the ground
      this.onGround = false; this.vel.y = V * 0.045; this.q.premultiply(tmpQ.setFromUnitVectors(this.a.set(Math.sin(this.heading), 0, Math.cos(this.heading)), this.vel.clone().normalize())); this.pos.y += 0.05; this.n = 1.1; this.touch = null;
    }
  }
  /** Which arrestor wire is under the hook: 1 to 4, 0 for none yet, -1 once they are all behind. */ wire: ((x: number, z: number) => number) | null = null;

  /** Flown for you, close behind the tanker: eases towards a point that is moving at tv. */
  formate(dt: number, at: THREE.Vector3, tv: THREE.Vector3) {
    if (this.end) return; this.time += dt; this.weigh(); this.gear = clamp(this.gear + dt / 1.3); this.flap = clamp(this.flap - dt / 2); this.engine(dt, 0.35);
    const to = at.clone().sub(this.pos), far = to.length(), T = tv.length(), on = tv.clone().divideScalar(T), gain = to.multiplyScalar(Math.min(0.42, 58 / Math.max(far, 1))), past = gain.dot(on) + T * 0.24; if (past < 0) gain.addScaledVector(on, -past); // gone past: ease off and let the tanker come by
    const a = tv.clone().add(gain).sub(this.vel).multiplyScalar(1.6), most = far > 150 ? 26 : 16; if (a.length() > most) a.setLength(most);
    this.vel.addScaledVector(a, dt); this.pos.addScaledVector(this.vel, dt); const f = this.a.copy(this.vel).normalize(), left = new THREE.Vector3(f.z, 0, -f.x).normalize(), tilt = clamp(-a.dot(left) / G, -0.6, 0.6), b = this.bank();
    this.q.premultiply(tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1).applyQuaternion(this.q), f)).premultiply(tmpQ.setFromAxisAngle(f, clamp((tilt - b) * 2.5, -1, 1) * dt)).normalize();
    this.heading = Math.atan2(f.x, f.z); this.n = lerp(this.n, 1, dt * 3); this.rr = 0; this.stalled = false; this.stress = Math.max(0, this.stress - dt * 0.3); this.shake = 0.04; this.power = lerp(this.power, 0.6, dt * 2); this.alpha = lerp(this.alpha, clamp((this.stall() / this.speed) ** 2 * 0.23, 0, 0.2), dt * 4); this.jet = 0;
  }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), tmpQ = new THREE.Quaternion();
