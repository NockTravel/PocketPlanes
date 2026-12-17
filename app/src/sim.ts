// Flight model. A point mass with a lift vector, flown by load factor, so it is stable at any frame rate and easy to tune.
// Everything about a plane comes from its hangar report: change the build and it flies differently.
import * as THREE from 'three';
import type { Delivery } from './delivery';
import { deliveryStats } from './specs';
import type { Report } from './systems';

const G = 9.81, RHO = 1.225, KMH = 3.6;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Craft {
  mass: number; thrust: number; area: number; /** m/s the engine can reach, and m/s the airframe can take */ vMax: number; vLimit: number; gLimit: number; gMax: number; roll: number;
  heat: number; heatSeconds: number; fuelMinutes: number; balance: number; burner: boolean; prop: boolean; floats: boolean;
}
export const craftFrom = (r: Omit<Report, 'run' | 'warns'>, prop: boolean): Craft => ({ mass: r.mass * 1000, thrust: r.thrust * 1000, area: r.area, vMax: r.engineSpeed / KMH, vLimit: r.speedLimit / KMH, gLimit: r.gLimit, gMax: r.gMax, roll: r.roll, heat: r.heat, heatSeconds: r.heatSeconds, fuelMinutes: r.fuelMinutes, balance: r.balance, burner: r.burner, prop, floats: false });
export function craftFromDelivery(s: Delivery): Craft {
  const d = deliveryStats(s), f = { hopper: 0, courier: 1, hauler: 2, freighter: 3 }[s.frame], mass = (d.empty + d.load * 0.6) * 1000;
  return { mass, thrust: mass * G * [0.36, 0.34, 0.3, 0.32][f] * (1 + 0.12 * (s.engine - 1)), area: [17, 34, 105, 165][f], vMax: d.speed / KMH, vLimit: (d.speed * 1.25) / KMH, gLimit: 3.8, gMax: 3.8, roll: [75, 55, 38, 32][f], heat: 0.5, heatSeconds: Infinity, fuelMinutes: 240, balance: 0, burner: false, prop: s.frame !== 'freighter', floats: s.gear === 'floats' };
}

/** Metres of runway needed at full throttle. Infinity when it never gets there. */
export function takeoffRun(c: Craft) {
  const s = new Sim(c, () => ({ y: 0, kind: 'runway' }), 1, 0), i: Input = { pitch: 0, roll: 0, throttle: 1, gearDown: true, brake: false, free: true }; s.place(0, 0, null, 0, 0); s.power = 1; s.flap = 1;
  for (let t = 0; t < 120; t += 0.1) { s.step(0.1, i); if (s.speed > s.stall(1) * 1.06) return Math.max(40, s.pos.z * 1.08); if (s.end) break; } return Infinity;
}

export interface Input { /** -1..1, positive pulls the nose up */ pitch: number; /** -1..1, positive rolls right */ roll: number; throttle: number; gearDown: boolean; brake: boolean; /** nobody is holding the stick: fly level */ free: boolean }
export type Ground = (x: number, z: number) => { y: number; kind: 'runway' | 'grass' | 'water' };
export type End = { title: string; text: string } | null;

export class Sim {
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); /** flight-path frame: +z along the velocity, +y lift, +x left */ q = new THREE.Quaternion();
  n = 1; alpha = 0; rr = 0; hot = 0.3; stress = 0; fire = 0; fuel = 1; power = 0; flap = 0; gear = 0; nose = 0; shake = 0; time = 0;
  onGround = true; airborneOnce = false; end: End = null; stalled = false; /** last touchdown, m/s of sink */ touch: number | null = null; heading = 0;
  /** just landed: stays down until the stick is eased or power goes back on */ private down = false; private cd = 0; private a = new THREE.Vector3();
  constructor(public c: Craft, public ground: Ground, /** centre of gravity above the wheels, and nose-up angle when parked */ public h0: number, public sit: number) { this.retune(c); }

  /** Call again when the load changes: bombs gone means lighter, cleaner and faster. */
  retune(c: Craft) { this.c = c; this.cd = this.thrustAt(1, c.vMax) / (c.vMax * c.vMax); }
  stall(flap = this.flap) { return Math.sqrt((2 * this.c.mass * G) / (RHO * this.c.area * (1.5 + 0.5 * flap))); }
  get speed() { return this.vel.length(); }
  get kmh() { return this.speed * KMH; }
  agl() { return this.pos.y - this.ground(this.pos.x, this.pos.z).y - this.h0; }
  bank() { const x = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q), u = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q); return Math.atan2(x.y, u.y); }
  /** Attitude to draw: the flight path plus angle of attack. */
  attitude(o: THREE.Quaternion) { return o.copy(this.q).multiply(tmpQ.setFromAxisAngle(X, -this.alpha)); }

  private share(t: number) { return this.c.burner ? (t < 0.85 ? (t / 0.85) * 0.66 : 0.66 + ((t - 0.85) / 0.15) * 0.34) : t; }
  private thrustAt(t: number, v: number) { const c = this.c, s = this.share(t); return c.thrust * s * (c.prop ? clamp(1.12 - 0.62 * (v / c.vMax), 0.2, 1.12) : 0.82 + 0.18 * clamp(v / c.vMax)); }

  /** Throttle that holds speed v, wheels and flaps down, climbing at this slope. */
  trim(v: number, slope: number) { const c = this.c, D = this.cd * v * v * 1.85 + c.mass * G * (0.07 * Math.min(1.5, (v / this.stall(0)) ** 2 / 1.7) + 0.085 * Math.min(2, (this.stall(0) / v) ** 2) + slope); let a = 0, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (this.thrustAt(m, v) < D) a = m; else b = m; } return (a + b) / 2; }

  place(x: number, z: number, y: number | null, heading: number, v: number) {
    const g = this.ground(x, z); this.onGround = y === null; this.pos.set(x, y === null ? g.y + this.h0 : y, z); this.heading = heading;
    this.vel.set(Math.sin(heading) * v, 0, Math.cos(heading) * v); this.q.setFromAxisAngle(Y, heading); this.nose = this.onGround ? this.sit : 0; this.alpha = this.nose; this.airborneOnce = !this.onGround;
    Object.assign(this, { n: 1, rr: 0, hot: 0.3, stress: 0, fire: 0, fuel: 1, shake: 0, end: null, touch: null, stalled: false, down: false });
  }
  private crash(title: string, text: string) { if (!this.end) this.end = { title, text }; }

  step(dt: number, i: Input) {
    if (this.end) return;
    const c = this.c; this.time += dt;
    const V = this.speed, Vs0 = this.stall(0);
    this.gear = clamp(this.gear + (i.gearDown ? -dt : dt) / 1.3); // 0 down, 1 up
    this.flap = clamp(this.flap + (i.gearDown && (this.onGround || V < Vs0 * 1.9) ? dt : -dt) / 2);
    this.power = lerp(this.power, this.fuel > 0 ? i.throttle : 0, 1 - Math.exp(-dt * (c.prop ? 2.6 : 1.5)));

    // ---- engine: heat and fuel
    const s = this.share(this.power), load = s * c.heat;
    if (load > 1 && c.heatSeconds < 1e6) this.hot += ((0.7 / c.heatSeconds) * dt * (load - 1)) / (c.heat - 1);
    else this.hot = Math.max(0.3 + 0.55 * load, this.hot - (1.02 - load) * 0.09 * dt);
    const derate = this.hot > 1 ? 0.6 : 1;
    if (this.hot > 1.12) { this.fire += dt; if (this.fire > 8) return this.crash('Engine fire', 'It ran past its heat limit for too long. Ease the throttle when the heat bar turns red.'); } else this.fire = Math.max(0, this.fire - dt);
    this.fuel = Math.max(0, this.fuel - (s * dt) / (c.fuelMinutes * 60));
    const T = this.fuel > 0 ? this.thrustAt(this.power, V) * derate : 0;

    if (this.onGround) return this.roll(dt, i, T, V);

    // ---- lift: stick asks for g, the air decides how much there is
    const Vs = this.stall(), avail = (V / Vs) ** 2, F = this.vel.clone().normalize(), U = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q), bank = this.bank(), level = Math.abs(bank) < 1.3 && U.y > 0;
    const cosG = Math.sqrt(Math.max(0, 1 - F.y * F.y)), hold = level ? clamp(cosG / Math.max(Math.cos(bank), 0.4), 0, 2.5) : cosG * U.y, top = Math.min(avail * 0.98, c.gMax), p = Math.sign(i.pitch) * Math.abs(i.pitch) ** 1.35;
    let want = p >= 0 ? lerp(hold, Math.max(top, hold), p) : lerp(hold, -Math.min(3, avail * 0.6), -p);
    if (i.free && level) want += clamp(((i.gearDown ? clamp(F.y, -0.06, 0.05) : 0) - F.y) * 1.6, F.y > 0 && this.agl() < 80 ? 0 : -0.5, 1.4); // hands off: ease back to level flight, or hold the approach path with the wheels down
    this.stalled = want > avail && V < Vs * 1.25; want = clamp(want, -avail * 0.7, avail);
    const heavy = Math.max(0, -c.balance - 0.2), twitch = Math.max(0, c.balance - 0.2);
    this.n = lerp(this.n, want * (1 + twitch * 0.12 * Math.sin(this.time * 9)), 1 - Math.exp(-dt / (0.16 * (1 + heavy * 2.5) / (1 + twitch))));

    // ---- drag: tuned so full throttle settles at the speed shown in the hangar
    const gearOut = 1 - this.gear, D = this.cd * V * V * (1 + 0.5 * gearOut + 0.35 * this.flap + (i.brake ? 0.9 : 0)) + c.mass * G * (0.045 * gearOut + 0.025 * this.flap) * Math.min(1.5, (V / Vs0) ** 2 / 1.7) + c.mass * G * 0.085 * this.n * this.n * Math.min(2, (Vs0 / Math.max(V, 20)) ** 2);
    this.a.copy(U).multiplyScalar(this.n * G); this.a.y -= G; this.a.addScaledVector(F, (T - D) / c.mass);
    this.vel.addScaledVector(this.a, dt);
    const nF = this.a.copy(this.vel).normalize(); this.q.premultiply(tmpQ.setFromUnitVectors(F.set(0, 0, 1).applyQuaternion(this.q), nF)); // keep the frame lined up with the path

    // ---- roll. Part stick asks for a bank angle and holds it; the last bit of travel keeps rolling. Let go and the wings level.
    const rate = (Math.min(c.roll, 210) * Math.PI) / 180 * clamp(V / (Vs * 2), 0.3, 1), ax = Math.abs(i.roll), flat = Math.abs(F.y) < 0.8;
    const ask = i.free ? (flat ? clamp(-bank * 1.6, -rate, rate) : 0) : ax > 0.9 ? Math.sign(i.roll) * rate : level && flat ? clamp((Math.sign(i.roll) * (ax / 0.9) ** 1.25 * 1.22 - bank) * 3, -rate, rate) : ax > 0.15 ? i.roll * rate * 0.7 : 0;
    this.rr = lerp(this.rr, ask, 1 - Math.exp(-dt / 0.13));
    this.q.premultiply(tmpQ.setFromAxisAngle(nF, this.rr * dt)).normalize();
    this.alpha = lerp(this.alpha, clamp((this.n / Math.max(avail, 0.2)) * 0.23, -0.14, 0.32) + (this.stalled ? 0.05 : 0), 1 - Math.exp(-dt * 6));
    this.heading = Math.atan2(nF.x, nF.z);
    this.pos.addScaledVector(this.vel, dt);

    // ---- what the airframe thinks of all this
    const over = this.n / c.gLimit, fast = V / c.vLimit;
    this.shake = clamp((fast - 0.97) * 6) + clamp((over - 0.95) * 3) * 0.6 + (this.stalled ? 0.5 : 0);
    this.stress = Math.max(0, this.stress + (over > 1.04 ? (over - 1) * 1.7 * dt : 0) + (fast > 1.05 ? (fast - 1.03) * 1.1 * dt : 0) - (over <= 1.04 && fast <= 1.05 ? 0.25 * dt : 0));
    if (this.stress > 1) return over > 1.04 ? this.crash('The wings folded', `They broke at ${this.n.toFixed(1)} g. This build is only safe to ${c.gLimit.toFixed(1)} g with the load it's carrying.`) : this.crash('It shook itself apart', `Past ${Math.round((c.vLimit * KMH) / 10) * 10} km/h this airframe can't hold together. Throttle back or fit faster wings.`);

    // ---- touching down, or worse
    const g = this.ground(this.pos.x, this.pos.z), gap = this.pos.y - this.h0 - g.y;
    if (gap > 0) { this.airborneOnce ||= gap > 6; return; }
    const sink = -this.vel.y, tilt = Math.abs(this.bank());
    if (g.kind === 'water' && !c.floats) return this.crash('Into the water', 'Only planes on floats can land out here.');
    if (g.kind !== 'water' && c.floats) return this.crash('Floats on dry land', 'This one needs water to land on.');
    if (sink > 22 || (g.kind === 'grass' && V > Vs0 * 1.9)) return this.crash('Into the ground', sink > 22 ? `It was dropping at ${Math.round(sink)} metres a second. Start pulling out higher up.` : 'That was terrain, not runway.');
    if (!c.floats && this.gear > 0.25) return this.crash('Wheels up', 'It slid in on its belly. Put the gear down before you land.');
    if (tilt > 0.42) return this.crash('Wingtip strike', 'Level the wings before you touch down.');
    if (sink > 7.5) return this.crash('Hit too hard', `You came down at ${sink.toFixed(1)} metres a second. Ease back just before the ground to slow the drop.`);
    if (this.airborneOnce) this.touch = sink;
    this.onGround = true; this.pos.y = g.y + this.h0; this.nose = Math.max(this.sit, this.alpha); this.vel.y = 0; this.heading = Math.atan2(this.vel.x, this.vel.z); this.n = 1; this.down = this.airborneOnce;
  }

  /** On the wheels (or floats). */
  private roll(dt: number, i: Input, T: number, V0: number) {
    const c = this.c, g = this.ground(this.pos.x, this.pos.z), Vs = this.stall(), rough = g.kind === 'grass' ? 0.07 : g.kind === 'water' ? 0.05 : 0.018, lift = clamp((V0 / Vs) ** 2 * (this.down ? 0.18 : 0.7), 0, 1);
    if (g.kind === 'water' && !c.floats) return this.crash('Into the water', 'The wheels ran out of land.');
    const stop = i.brake || i.throttle < 0.03 ? 0.42 : 0, res = (rough + stop) * G * (1 - lift) + (this.cd * 1.5 * V0 * V0) / c.mass;
    const V = Math.max(0, V0 + (T / c.mass) * dt - Math.min(res * dt, V0 + (T / c.mass) * dt));
    this.heading -= i.roll * 0.75 * clamp(V / 6) * (1 / (1 + V / 22)) * dt;
    // the tail comes up with speed on a taildragger; pulling back raises the nose once there is air over the wing
    const bite = clamp((V / Vs - 0.72) / 0.3), rest = lerp(this.sit, Math.min(this.sit, 0.02), clamp((V / Vs - 0.35) / 0.35)), heavy = Math.max(0, -c.balance - 0.2);
    this.nose = lerp(this.nose, rest + bite * Math.max(0, i.pitch) * 0.2 * (1 - heavy * 0.5), 1 - Math.exp(-dt * 3));
    this.alpha = this.nose; this.n = 1; this.rr = 0; this.stalled = false; this.stress = Math.max(0, this.stress - dt * 0.3); this.shake = g.kind === 'grass' ? clamp(V / 60) * 0.5 : 0;
    this.q.setFromAxisAngle(Y, this.heading); this.vel.set(Math.sin(this.heading) * V, 0, Math.cos(this.heading) * V);
    this.pos.addScaledVector(this.vel, dt); this.pos.y = this.ground(this.pos.x, this.pos.z).y + this.h0;
    if (this.down && ((i.pitch < 0.05 && this.nose < this.sit + 0.03 && i.throttle > 0.3) || i.throttle > 0.6)) this.down = false;
    if (!this.down && ((V > Vs * 1.04 && i.pitch > 0.12 && this.nose > 0.085) || V > Vs * 1.6)) { // off the ground
      this.onGround = false; this.vel.y = V * 0.045; this.q.premultiply(tmpQ.setFromUnitVectors(this.a.set(Math.sin(this.heading), 0, Math.cos(this.heading)), this.vel.clone().normalize())); this.pos.y += 0.05; this.n = 1.1; this.touch = null;
    }
  }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion();
