// Reusable parts: engines, propellers, nozzles, weapons, undercarriage, cockpits. Every part is a Pre (prefab) that a Node places.
import * as THREE from 'three';
import { ATLAS, solid, type PalKey } from './materials';
import { V, M, Loft, Wing, ball, bar, box, cap, clamp, grid, lerp, merge, range, revolve, ribbon, smooth, strut, tube, type Geo, type Sta, type V3 } from './geo';

export type Zone = 'engine' | 'aero' | 'weapons' | 'defence' | 'radar' | 'special' | 'cargo' | 'gear' | 'show' | 'body';
type Bucket = 'paint' | 'solid' | 'glass' | 'decal' | 'flame' | 'disc';

export class Pre {
  /** cockpits only: clear air above the tallest helmet, metres */
  room = 0; /** where the pilot looks from */ eye = V();
  items: [Bucket, Geo][] = [];
  add(b: Bucket, ...g: Geo[]) { g.forEach((x) => this.items.push([b, x])); return this; }
  s(k: PalKey, ...g: Geo[]) { g.forEach((x) => this.items.push(['solid', solid(x, k)])); return this; }
  fade(k: PalKey, k2: PalKey, z0: number, z1: number, ...g: Geo[]) { g.forEach((x) => this.items.push(['solid', solid(x, k, k2, z0, z1)])); return this; }
  place(p: Pre, m: THREE.Matrix4) {
    const neg = m.determinant() < 0;
    for (const [b, g0] of p.items) {
      const g = g0.clone().applyMatrix4(m);
      if (neg) { const i = g.index!.array as any; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } }
      this.items.push([b, g]);
    }
    return this;
  }
}

export interface Mats { paint: THREE.Material; solid: THREE.Material; glass: THREE.Material; decal: THREE.Material; flame: THREE.Material; disc: THREE.Material }

/** A module that can move: it explodes, swivels, spins or retracts as one piece. Geometry is authored in aircraft space. */
export class Node extends Pre {
  g = new THREE.Group();
  kids: Node[] = [];
  /** +1 or -1 for parts that bend with the left or right wing */
  flex = 0;
  /** +1 or -1 for parts that a twin fuselage keeps only on that side's outer body */
  outer = 0;
  constructor(public name: string, public zone: Zone, public pivot: V3 = V(), public explode: V3 = V()) { super(); }
  child(name: string, pivot: V3, zone: Zone = this.zone, explode: V3 = V()) { const n = new Node(name, zone, pivot, explode); this.kids.push(n); return n; }
  /** Deep copy. Records old to new in `map` so moving parts can be found again. */
  copy(map: Map<Node, Node>): Node {
    const c = new Node(this.name, this.zone, this.pivot.clone(), this.explode.clone());
    c.flex = this.flex; c.outer = this.outer; c.items = this.items.map(([b, g]) => [b, g.clone()]); c.kids = this.kids.map((k) => k.copy(map)); map.set(this, c);
    return c;
  }
  /** Slides the module sideways but keeps its paint pattern as if it were still on the centreline. */
  shift(dx: number) {
    for (const [b, g] of this.items) { if (b === 'paint' && !g.attributes.aPos) g.setAttribute('aPos', g.attributes.position.clone()); g.translate(dx, 0, 0); }
    this.pivot.x += dx; this.kids.forEach((k) => k.shift(dx));
  }
  finish(m: Mats, parent: V3 = V()): THREE.Group {
    const by = new Map<Bucket, Geo[]>();
    for (const [b, g] of this.items) (by.get(b) ?? by.set(b, []).get(b)!).push(g);
    for (const [b, gs] of by) {
      const g = merge(gs);
      if (b === 'paint' && !g.attributes.aPos) g.setAttribute('aPos', g.attributes.position.clone());
      g.translate(-this.pivot.x, -this.pivot.y, -this.pivot.z);
      const mesh = new THREE.Mesh(g, m[b]);
      mesh.castShadow = b === 'paint' || b === 'solid';
      mesh.receiveShadow = mesh.castShadow;
      mesh.renderOrder = { paint: 0, solid: 0, decal: 1, glass: 3, flame: 4, disc: 4 }[b];
      mesh.userData.zone = this.zone;
      mesh.userData.bucket = b;
      this.g.add(mesh);
    }
    this.g.name = this.name;
    this.g.position.copy(this.pivot).sub(parent);
    this.g.userData = { zone: this.zone, base: this.g.position.clone(), explode: this.explode };
    for (const k of this.kids) this.g.add(k.finish(m, this.pivot));
    this.items = [];
    return this.g;
  }
}

export const rect = (k: string) => ATLAS[k];
/** Painted box with panel texture at true scale. */
export const pbox = (w: number, h: number, d: number, p: V3 = V()): Geo => {
  const g = box(w, h, d, p), q = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < q.count; i++) u.setXY(i, q.getZ(i) / 4, (q.getY(i) + q.getX(i)) / 4);
  return g;
};

// ================================================================ propellers

export function propeller(parent: Node, at: V3, o: { R: number; blades: number; style: 'wood' | 'metal' | 'scimitar'; hub: number; len: number; dir?: 1 | -1; push?: boolean; hubKey?: PalKey }) {
  const n = parent.child('prop', at.clone(), 'engine'), bl = n.child('blades', at.clone(), 'engine');
  const R = o.R, sc = o.style === 'scimitar', wd = o.style === 'wood', c = R * (wd ? 0.15 : sc ? 0.23 : 0.17);
  const sw = sc ? R * 0.16 : 0;
  const w = new Wing([
    { x: o.hub * 0.55, y: 0, z: c * 0.3, ch: c * 0.6, th: 0.06 }, { x: R * 0.35, y: 0, z: c * 0.5 + sw * 0.25, ch: c, th: 0.05 },
    { x: R * 0.7, y: 0, z: c * 0.48 + sw * 0.1, ch: c * 0.98, th: 0.032 }, { x: R, y: 0, z: c * 0.3 - sw, ch: c * (sc ? 0.5 : 0.62), th: 0.015 },
  ], 1, { round: wd ? 0.9 : 0.7, ur: 0.93, camber: 0.03 });
  const twist = (g: Geo) => {
    for (const k of ['position', 'normal']) {
      const a = g.attributes[k].array as Float32Array, P = g.attributes.position.array as Float32Array;
      if (k === 'position') g.userData.x = Array.from({ length: a.length / 3 }, (_, i) => P[i * 3]);
      for (let i = 0; i < a.length; i += 3) {
        const x = (g.userData.x as number[])[i / 3], b = ((90 - lerp(58, 24, clamp(x / R))) * Math.PI) / 180 * (o.dir ?? 1);
        const y = a[i + 1], z = a[i + 2], C = Math.cos(b), S = Math.sin(b);
        a[i + 1] = y * C - z * S; a[i + 2] = y * S + z * C;
      }
    }
    return g;
  };
  const body = twist(w.slab(0, 0.9, 0, 1, 7)), tip = twist(w.slab(0.9, 1, 0, 1, 7));
  for (let i = 0; i < o.blades; i++) {
    const m = M(at, [0, 0, (i / o.blades) * Math.PI * 2 + 0.35]);
    bl.s(wd ? 'wood' : sc ? 'carbon' : 'dark', body.clone().applyMatrix4(m));
    bl.s(sc ? 'white' : 'yellow', tip.clone().applyMatrix4(m));
  }
  const d = o.push ? -1 : 1, prof: [number, number][] = range(0, 1, 9).map((t) => [o.len * Math.cos((t * Math.PI) / 2), o.hub * Math.sin((t * Math.PI) / 2)]);
  prof.push([-0.12, o.hub], [-0.12, 0]);
  n.s(o.hubKey ?? 'red', revolve(prof, 28).applyMatrix4(M(at, [d < 0 ? Math.PI : 0, 0, 0])));
  const disc = parent.child('disc', at.clone(), 'engine');
  disc.add('disc', new THREE.CircleGeometry(R, 40).applyMatrix4(M(at)));
  return { spin: n, blades: bl, disc, dir: o.dir ?? 1 };
}
export type Prop = ReturnType<typeof propeller>;

// ================================================================ jet innards

export function fanFace(R: number, blades = 22, cone: PalKey = 'lgrey', hub = 0.34): Pre {
  const p = new Pre();
  p.s('hole', cap(range(0, 1, 28).slice(0, 28).map((t) => V(Math.cos(t * 6.2832) * R, Math.sin(t * 6.2832) * R, -0.1)), V(0, 0, 1)));
  const g: Geo[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    g.push(grid((u, v, o) => {
      const r = lerp(hub * R, R * 0.985, u), tw = lerp(0.5, 1.15, u), w = (v - 0.5) * R * lerp(0.2, 0.3, u);
      const b = a + u * 0.22 + (w * Math.sin(tw)) / r;
      o.set(Math.cos(b) * r, Math.sin(b) * r, -w * Math.cos(tw) - 0.03);
    }, range(0, 1, 4), range(0, 1, 2)));
  }
  p.s('fan', ...g);
  p.s(cone, revolve(range(0, 1, 7).map((t) => [R * 0.42 * Math.cos((t * Math.PI) / 2), hub * R * Math.sin((t * Math.PI) / 2)] as [number, number]).concat([[-0.08, hub * R]]), 20));
  return p;
}

/** Set while building for flight: leaves out parts that only show in the hangar. */
export const DETAIL = { lite: false };

/** Bare engine core: shows when the airframe is exploded. Runs forward from z = 0. */
export function core(R: number, len: number, stage: number): Pre {
  const p = new Pre(), r = R * 0.94;
  if (DETAIL.lite) return p;
  p.place(fanFace(r * 0.93, 24), M(V(0, 0, len)));
  p.s('alu', revolve([[len + 0.04, r * 0.93], [len + 0.04, r], [len - 0.28, r], [len - 0.28, r * 0.9]], 32));
  p.s('steel', revolve([[len - 0.28, r * 0.9], [len * 0.62, r * 0.7], [len * 0.62, r * 0.76], [len * 0.56, r * 0.76]], 32));
  p.fade('copper', 'steel', len * 0.3, len * 0.56, revolve([[len * 0.56, r * 0.76], [len * 0.44, r * 0.86], [len * 0.3, r * 0.82]], 32));
  p.fade('burnt', 'hot', 0, len * 0.3, revolve([[len * 0.3, r * 0.82], [0, r * 0.95]], 32));
  for (const z of [0.9, 0.78, 0.7, 0.5, 0.36, 0.2, 0.08]) p.s('dark', revolve([[len * z + 0.02, r * 0.7], [len * z + 0.02, r * (z > 0.6 ? 0.95 : 0.9)], [len * z - 0.02, r * (z > 0.6 ? 0.95 : 0.9)], [len * z - 0.02, r * 0.7]], 32));
  const gold: Geo[] = [];
  for (let i = 0; i < 7 + stage * 2; i++) {
    const a = i * 2.4 + 0.5, q = r * 0.86, z0 = len * (0.2 + 0.07 * (i % 4)), z1 = len * (0.6 + 0.06 * (i % 3));
    gold.push(bar(V(Math.cos(a) * q, Math.sin(a) * q, z0), V(Math.cos(a + 0.25) * q, Math.sin(a + 0.25) * q, z1), 0.014, 6));
  }
  p.s('gold', ...gold);
  p.s('dark', box(r * 0.7, r * 0.34, len * 0.22, V(0, -r * 0.86, len * 0.56)), box(r * 0.3, r * 0.2, len * 0.12, V(r * 0.5, -r * 0.72, len * 0.42)));
  p.s('olive', tube(r * 0.13, 0.22, 0, 12).applyMatrix4(M(V(-r * 0.28, -r * 1.0, len * 0.6))), tube(r * 0.1, 0.3, 0, 12).applyMatrix4(M(V(r * 0.3, -r * 1.02, len * 0.56))));
  return p;
}

export interface Nozzle { pre: Pre; flame: Pre; len: number }
export type JetKind = 'turbofan' | 'turbojet' | 'afterburner' | 'vector' | 'ramjet';

function flameCone(z: number, r: number, len: number, sx = 1, sy = 1): Pre {
  const f = new Pre(), mk = (R: number, L: number) => grid((u, a, o) => {
    const rr = R * (0.96 - 0.1 * Math.sin(u * 3)) * Math.pow(1 - u, 0.55) + 0.01;
    o.set(Math.cos(a) * rr * sx, Math.sin(a) * rr * sy, z - u * L);
  }, range(0, 1, 18), range(0, Math.PI * 2, 20), { uv: (u) => [u, 0] });
  return f.add('flame', mk(r, len), mk(r * 0.6, len * 0.62));
}
const glowDisc = (z: number, r: number, sx = 1, sy = 1) => new Pre().add('flame', grid((u, a, o) => o.set(Math.cos(a) * r * u * sx, Math.sin(a) * r * u * sy, z), [0.02, 0.5, 1], range(0, Math.PI * 2, 20), { uv: (u) => [0.15 + u * 0.35, 0] }));

/** Exhaust for a jet of interface radius R, mounted at z = 0 and running aft. */
/** Splits a part at z: what stays with the engine, and what swings. */
function cutZ(p: Pre, z: number): { fore: Pre; aft: Pre } {
  const fore = new Pre(), aft = new Pre();
  for (const [b, g] of p.items) {
    const P = g.attributes.position, I = g.index!.array, sets: number[][] = [[], []];
    for (let i = 0; i < I.length; i += 3) sets[(P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3 > z ? 0 : 1].push(I[i], I[i + 1], I[i + 2]);
    sets.forEach((idx, k) => {
      if (!idx.length) return; const map = new Map<number, number>(), keep: number[] = [], out = new THREE.BufferGeometry(), ni = idx.map((v) => { let n = map.get(v); if (n === undefined) { n = keep.length; map.set(v, n); keep.push(v); } return n; });
      for (const name of Object.keys(g.attributes)) { const a = g.attributes[name] as THREE.BufferAttribute, n = a.itemSize, arr = new (a.array.constructor as Float32ArrayConstructor)(keep.length * n); keep.forEach((v, i) => { for (let c = 0; c < n; c++) arr[i * n + c] = a.array[v * n + c]; }); out.setAttribute(name, new THREE.BufferAttribute(arr, n, a.normalized)); }
      out.setIndex(ni); (k ? aft : fore).items.push([b, out as Geo]);
    });
  }
  return { fore, aft };
}
/** Nozzle with its hot core kept still: only the part behind the hinge swings, round a ball that fills the gap. */
export function nozzle(kind: JetKind, stage: 1 | 2 | 3, R: number): Nozzle & { core: Pre } {
  const n = wholeNozzle(kind, stage, R), { fore, aft } = cutZ(n.pre, -0.03);
  aft.s('burnt', revolve(range(0.25, 1.75, 9).map((a) => [HINGE + R * 0.93 * Math.cos(a), R * 0.93 * Math.sin(a)] as [number, number]), 32));
  return { ...n, pre: aft, core: fore };
}
/** where nozzles swing from, behind the end of the body */ export const HINGE = -0.1;
function wholeNozzle(kind: JetKind, stage: 1 | 2 | 3, R: number): Nozzle {
  const p = new Pre(), f = new Pre();
  const inner = (z: number, r: number, deep = 1.3, r2 = R * 0.84) => p.fade('burnt', 'black', z, deep * 0.6, revolve([[z, r], [0.15, r2], [deep, r2]], 32));
  const turbine = (z: number, r: number) => { p.place(fanFace(r, 30, 'burnt', 0.45), M(V(0, 0, z), [Math.PI, 0, 0])); };
  if (kind === 'turbojet') {
    const L = 0.5 + stage * 0.09, e = R * 0.8;
    p.fade('hot', 'steel', -L, -0.12, revolve([[0.06, R * 1.005], [-0.2, R * 0.99], [-L, e * 1.04], [-L - 0.02, e], [-L, e * 0.97]], 36));
    if (stage > 1) for (let i = 0; i < 3 * stage; i++) p.s('dark', revolve([[-0.12 - i * 0.05, R], [-0.13 - i * 0.05, R * 1.012], [-0.15 - i * 0.05, R * 1.01], [-0.16 - i * 0.05, R * 0.985]], 36));
    inner(-L, e * 0.97);
    turbine(0.9, R * 0.82);
    p.fade('burnt', 'steel', -0.4, 0.8, revolve([[0.85, R * 0.42], [0.2, R * 0.34], [-L * 0.75, 0.01]], 24));
    f.place(glowDisc(0.5, R * 0.7), M());
    return { pre: p, flame: f, len: L };
  }
  if (kind === 'turbofan') {
    const L = 0.5, e = R * 0.95;
    p.s('steel', revolve([[0.06, R * 1.01], [-L, e], [-L - 0.015, e * 0.985], [-L, e * 0.97]], 40));
    if (stage === 3) for (let i = 0; i < 16; i++) { // chevrons
      const a = (i / 16) * 6.2832, w = 6.2832 / 16;
      p.s('steel', grid((u, v, o) => { const b = a + (v - 0.5) * w * (1 - u), r = e * (1 - u * 0.04); o.set(Math.cos(b) * r, Math.sin(b) * r, -L - u * 0.17); }, [0, 0.5, 0.98], range(0, 1, 4)));
    }
    inner(-L, e * 0.97, 1.0, R * 0.95);
    const lobes = 6 + stage * 2; // lobed mixer
    p.fade('hot', 'steel', -0.36, 0.4, grid((u, a, o) => {
      const r = R * lerp(0.62, 0.58, u) * (1 + 0.17 * u * Math.cos(a * lobes)); o.set(Math.cos(a) * r, Math.sin(a) * r, lerp(0.7, -0.3, u));
    }, range(0, 1, 6), range(0, 6.28319, lobes * 8)));
    p.fade('burnt', 'steel', -0.8, 0.3, revolve([[0.6, R * 0.36], [0, R * 0.32], [-0.75, 0.01]], 24));
    p.s('hole', cap(range(0, 1, 24).slice(0, 24).map((t) => V(Math.cos(t * 6.2832) * R * 0.93, Math.sin(t * 6.2832) * R * 0.93, 0.7)), V(0, 0, -1)));
    f.place(glowDisc(0.3, R * 0.5), M());
    return { pre: p, flame: f, len: L + 0.17 };
  }
  const petals = (L: number, e: number, n: number, k1: PalKey, k2: PalKey, r0 = R, z0 = -0.14) => {
    const w = 6.2832 / n;
    for (let i = 0; i < n; i++) {
      const a = i * w;
      p.fade(k1, k2, z0 - L, z0, revolve([[z0, r0 * 1.0], [z0 - L * 0.45, lerp(r0, e, 0.36) * 1.015], [z0 - L, e], [z0 - L - 0.012, e * 0.97], [z0 - L, e * 0.955], [z0 - L * 0.4, lerp(r0, e, 0.4) * 0.95]], 3, a + w * 0.06, a + w * 0.94));
      p.fade('burnt', 'dark', z0 - L, z0, revolve([[z0, r0 * 0.97], [z0 - L * 0.45, lerp(r0, e, 0.36) * 0.985], [z0 - L * 0.96, e * 0.97]], 2, a - w * 0.1, a + w * 0.1));
    }
    p.fade('black', 'burnt', z0 - L, 0.3, revolve([[z0 - L * 0.95, e * 0.95], [z0 - L * 0.4, r0 * 0.74], [z0, r0 * 0.8], [1.3, r0 * 0.86]], 32));
  };
  const burner = () => {
    turbine(1.25, R * 0.84);
    for (const r of [0.28, 0.52, 0.74]) p.s('burnt', revolve([[0.72, R * r], [0.7, R * (r + 0.035)], [0.64, R * (r + 0.02)], [0.7, R * r]], 28));
    for (let i = 0; i < 8; i++) p.s('burnt', box(R * 0.6, 0.02, 0.05, V(Math.cos(i * 0.7854) * R * 0.5, Math.sin(i * 0.7854) * R * 0.5, 0.68), [0, 0, i * 0.7854]));
  };
  if (kind === 'afterburner') {
    const L = 0.6 + stage * 0.1, e = R * [0.74, 0.8, 0.88][stage - 1], n = [12, 15, 18][stage - 1];
    p.s('dark', revolve([[0.05, R * 1.01], [-0.15, R * 1.01], [-0.16, R * 0.98]], 40));
    petals(L, e, n, stage === 3 ? 'steel' : 'hot', stage === 3 ? 'dark' : 'steel');
    if (stage === 3) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * 6.2832, r = lerp(R, e, 0.3) * 1.03; p.s('alu', box(0.035, 0.03, 0.3, V(Math.cos(a) * r, Math.sin(a) * r, -0.32), [0, 0, a])); }
    burner();
    f.place(flameCone(-L - 0.05, e * 0.9, 3.2 + stage * 0.8), M()).place(glowDisc(0.6, R * 0.8), M());
    return { pre: p, flame: f, len: L + 0.15 };
  }
  if (kind === 'vector') {
    burner();
    if (stage === 1) { // round nozzle in a swivelling ring
      p.s('dark', revolve([[0.05, R * 1.01], [-0.1, R * 1.01], [-0.11, R * 0.96]], 40)); p.s('steel', revolve([[-0.1, R * 1.0], [-0.13, R * 1.03], [-0.25, R * 1.03], [-0.28, R * 0.99]], 40));
      petals(0.62, R * 0.8, 14, 'hot', 'steel', R * 0.99, -0.28); for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * 6.2832; p.s('alu', box(0.07, 0.05, 0.14, V(Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03, -0.19), [0, 0, a + Math.PI / 2])); }
      f.place(flameCone(-0.95, R * 0.72, 4), M()).place(glowDisc(0.6, R * 0.8), M());
      return { pre: p, flame: f, len: 1.0 };
    }
    if (stage === 2) { // ball-joint round nozzle
      p.s('dark', revolve([[0.05, R * 1.0], [-0.06, R * 1.0], [-0.07, R * 0.9]], 40));
      p.s('alu', revolve(range(0.2, 1.35, 10).map((a) => [-0.3 + 0.36 * Math.cos(a), R * 1.0 * Math.pow(Math.sin(a), 0.5)] as [number, number]), 40));
      petals(0.8, R * 0.8, 16, 'hot', 'steel', R * 0.99, -0.22);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; p.s('steel', bar(V(Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97, -0.02), V(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, -0.5), 0.016, 6)); }
      f.place(flameCone(-1.0, R * 0.72, 4.4), M()).place(glowDisc(0.6, R * 0.8), M());
      return { pre: p, flame: f, len: 1.05 };
    }
    // flat nozzle: the round duct squares off smoothly into two long flaps with closed sides, each ending in one shallow point
    const W = R * 0.98, z1 = -0.62, z2 = -1.3, H1 = R * 0.66, H2 = R * 0.36, y = (z: number) => lerp(H1, H2, smooth(0, 1, (z1 - z) / (z1 - z2)) * 0.5 + ((z1 - z) / (z1 - z2)) * 0.5), end = (u: number) => z2 - 0.2 * (1 - Math.abs(u * 2 - 1));
    const lf = new Loft([{ z: 0.05, w: R, t: R, n: 2 }, { z: -0.2, w: R, t: R * 0.97, n: 2.2 }, { z: -0.45, w: R * 0.99, t: R * 0.78, n: 4.5 }, { z: z1, w: W, t: H1, n: 12 }]);
    p.fade('steel', 'dark', z1 - 0.2, 0.1, ...lf.skin(range(0.05, z1, 12), { na: 56 }));
    for (const s of [1, -1]) {
      const flap = (off: number, flip: boolean) => grid((v, u, o) => { const z = lerp(z1, end(u), v); o.set((u * 2 - 1) * (W - off), s * (y(Math.max(z, z2)) - off * 0.8), z); }, range(0, 1, 8), range(0, 1, 16), { flip });
      p.fade('hot', 'steel', z2 - 0.15, z1 - 0.15, flap(0, s > 0)); p.fade('ceramic', 'burnt', z2 - 0.1, z1, flap(0.045, s < 0));
      p.s('steel', grid((v, u, o) => { const z = end(u); o.set((u * 2 - 1) * W, s * (H2 - v * 0.036), z - 0.001); }, [0, 1], range(0, 1, 16), { flip: s > 0 })); // trailing edge
      for (const u of [0.25, 0.5, 0.75]) p.s('dark', grid((v, t, o) => { const z = lerp(z1 - 0.06, end(u) + 0.05, v); o.set((u * 2 - 1) * W + (t - 0.5) * 0.014, s * (y(Math.max(z, z2)) + 0.003), z); }, range(0, 1, 5), [0, 1], { flip: s > 0 })); // seams
      for (const [off, flip] of [[0, s > 0], [0.04, s < 0]] as const) p.fade('burnt', 'steel', z2, z1, grid((v, t, o) => { const z = lerp(z1, z2, v), h = y(z); o.set(s * (W - off), lerp(-h, h, t), z); }, range(0, 1, 6), [0, 0.5, 1], { flip: !flip })); // closed sides
    }
    p.fade('black', 'burnt', z1, 0.4, ...new Loft([{ z: 1.3, w: R * 0.84, t: R * 0.84 }, { z: 0, w: R * 0.84, t: R * 0.82, n: 2.4 }, { z: z1, w: W * 0.95, t: H1 * 0.92, n: 8 }]).skin(range(1.3, z1, 10)));
    f.place(flameCone(z2, R * 0.92, 4.2, 1, 0.34), M()).place(glowDisc(0.6, R * 0.8), M());
    return { pre: p, flame: f, len: 1.5 };
  }
  // ramjet: plain bell with a plug
  const L = 0.85 + stage * 0.12, e = R * (1.04 + stage * 0.05);
  p.fade('hot', 'dark', -L, 0, revolve([[0.05, R * 1.01], [-0.12, R * 0.94], [-0.25, R * 0.92], [-L * 0.6, R * 1.0], [-L, e], [-L - 0.02, e * 0.985], [-L, e * 0.97]], 44));
  for (let i = 0; i < 5; i++) { const z = lerp(-0.3, -L * 0.94, i / 4), r = lerp(R * 0.93, e, i / 4); p.s('steel', revolve([[z + 0.02, r * 1.004], [z + 0.012, r * 1.035], [z - 0.012, r * 1.035], [z - 0.02, r * 1.004]], 44)); }
  p.fade('burnt', 'black', -L, 0.6, revolve([[-L, e * 0.97], [-L * 0.6, R * 0.955], [-0.25, R * 0.87], [1.3, R * 0.88]], 36));
  p.fade('ceramic', 'burnt', -L * 0.9, 0.5, revolve([[1.0, R * 0.3], [0.1, R * 0.52], [-0.15, R * 0.52], [-L * (0.95 + stage * 0.12), 0.01]], 28));
  for (let i = 0; i < 4; i++) p.s('burnt', box(R * 1.1, 0.03, 0.3, V(0, 0, 0.5), [0, 0, (i * Math.PI) / 4]));
  f.place(flameCone(-L, e * 0.92, 5 + stage), M()).place(glowDisc(0.4, R * 0.85), M());
  return { pre: p, flame: f, len: L };
}

/** Self-contained podded jet. Front lip at +len/2. */
export function pod(kind: JetKind, stage: 1 | 2 | 3): { pre: Pre; flame: Pre; R: number; len: number } {
  const p = new Pre(), f = new Pre();
  if (kind === 'turbofan') {
    const R = [0.52, 0.62, 0.74][stage - 1], len = R * 3.3, z0 = len / 2, zb = z0 - len * 0.62;
    const lf = new Loft([{ z: z0 - 0.06, w: R * 0.96, t: R * 0.96 }, { z: z0 - len * 0.2, w: R * 1.07, t: R * 1.07 }, { z: zb + 0.2, w: R * 1.0, t: R * 1.0 }, { z: zb, w: R * 0.9, t: R * 0.9 }]);
    p.add('paint', ...lf.skin(range(z0 - 0.06, zb, 14), { na: 40 }));
    p.s('chrome', revolve([[z0 - 0.3, R * 0.83], [z0 - 0.1, R * 0.84], [z0 - 0.02, R * 0.88], [z0, R * 0.92], [z0 - 0.02, R * 0.95], [z0 - 0.07, R * 0.965]].reverse().map((q) => q as [number, number]).reverse() as [number, number][], 40, 0, 6.2832, 2));
    p.s('duct', revolve([[z0 - 0.75, R * 0.88], [z0 - 0.25, R * 0.83]].reverse() as [number, number][], 40).applyMatrix4(M()));
    p.place(fanFace(R * 0.88, 18 + stage * 4, 'dark', 0.3), M(V(0, 0, z0 - 0.62)));
    p.s('black', revolve([[zb, R * 0.88], [zb + 0.4, R * 0.86]], 36), cap(range(0, 1, 30).slice(0, 30).map((t) => V(Math.cos(t * 6.2832) * R * 0.87, Math.sin(t * 6.2832) * R * 0.87, zb + 0.38)), V(0, 0, -1)));
    if (stage === 3) for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.2832, w = 6.2832 / 18; p.s('steel', grid((u, v, o) => { const b = a + (v - 0.5) * w * (1 - u), r = R * 0.9 * (1 - u * 0.03); o.set(Math.cos(b) * r, Math.sin(b) * r, zb - u * 0.16); }, [0, 0.5, 0.98], range(0, 1, 4))); }
    p.fade('hot', 'alu', -z0 + 0.2, zb, revolve([[zb + 0.4, R * 0.62], [zb, R * 0.6], [-z0 + 0.25, R * 0.42], [-z0 + 0.24, R * 0.4], [-z0 + 0.5, R * 0.4]], 32));
    p.fade('burnt', 'steel', -z0 - 0.2, -z0 + 0.5, revolve([[-z0 + 0.6, R * 0.26], [-z0 + 0.25, R * 0.24], [-z0 - 0.2, 0.01]], 20));
    f.place(glowDisc(-z0 + 0.4, R * 0.36), M());
    return { pre: p, flame: f, R: R * 1.07, len };
  }
  const R = { turbojet: 0.34, afterburner: 0.4, vector: 0.42, ramjet: 0.46 }[kind] + stage * 0.02, len = { turbojet: 2.7, afterburner: 3.5, vector: 3.4, ramjet: 3.8 }[kind], z0 = len / 2;
  const lf = new Loft([{ z: z0, w: R * 0.8, t: R * 0.8 }, { z: z0 - 0.5, w: R * 1.04, t: R * 1.04 }, { z: z0 - 1.6, w: R * 1.12, t: R * 1.12, b: R * 1.2 }, { z: -z0, w: R, t: R }]);
  p.add('paint', ...lf.skin(range(z0, -z0, 20), { na: 36 }));
  p.fade('black', 'duct', z0 - 0.9, z0, revolve([[z0 - 1, R * 0.82], [z0 - 0.01, R * 0.76], [z0 + 0.015, R * 0.785], [z0, R * 0.8]], 36, 0, 6.2832, 2));
  if (kind === 'turbojet') p.place(fanFace(R * 0.8, 20, 'alu', 0.36), M(V(0, 0, z0 - 0.45)));
  else { p.s('hole', cap(range(0, 1, 24).slice(0, 24).map((t) => V(Math.cos(t * 6.2832) * R * 0.82, Math.sin(t * 6.2832) * R * 0.82, z0 - 0.95)), V(0, 0, 1))); p.s('dark', revolve([[z0 + (kind === 'ramjet' ? 0.55 : 0.28), 0], [z0 - 0.1, R * 0.4], [z0 - 0.7, R * 0.44]], 24, 0, 6.2832, 1.2)); }
  const nz = wholeNozzle(kind, stage, R);
  p.place(nz.pre, M(V(0, 0, -z0))); f.place(nz.flame, M(V(0, 0, -z0)));
  return { pre: p, flame: f, R: R * 1.14, len };
}

// ================================================================ stores. Origin is the attach point on top, body hangs below.

const cross = (z: number, r0: number, span: number, c0: number, c1: number, sweep: number, n = 4, rot = Math.PI / 4, th = 0.018): Geo[] =>
  range(0, 1, n).slice(0, n).map((t) => new Wing([{ x: r0 * 0.8, y: 0, z, ch: c0, th }, { x: r0 + span, y: 0, z: z - sweep, ch: c1, th: th * 0.6 }], 1, { round: 0 }).slab(0, 1, 0, 1, 4).applyMatrix4(M(V(), [0, 0, t * Math.PI * 2 + rot])));
const ogive = (z0: number, r: number, l: number, n = 8, blunt = 0.12): [number, number][] => range(0, 1, n).map((t) => [z0 - t * l, r * (blunt * Math.sqrt(t) + (1 - blunt) * (1 - (1 - t) ** 2))]);
const hang = (p: Pre, r: number) => new Pre().place(p, M(V(0, -r, 0)));

export type StoreKey = 'heat' | 'radar' | 'long' | 'iron' | 'guided' | 'glide' | 'rockets' | 'tank' | 'gunpod' | 'jammer' | 'pod' | 'radarpod' | 'smoke' | 'arm' | 'ship' | 'torp' | 'campod' | 'camera' | 'buoy' | 'crate';
export const STORE_KG: Record<StoreKey, number> = { heat: 90, radar: 160, long: 190, iron: 230, guided: 280, glide: 130, rockets: 190, tank: 900, gunpod: 280, jammer: 180, pod: 190, radarpod: 110, smoke: 45, arm: 360, ship: 540, torp: 230, campod: 210, camera: 0, buoy: 0, crate: 0 };
export const STORE_DRAG: Record<StoreKey, number> = { heat: 0.5, radar: 0.8, long: 1, iron: 1.5, guided: 1.7, glide: 1.1, rockets: 1.6, tank: 2.4, gunpod: 1.6, jammer: 1.2, pod: 1, radarpod: 1.4, smoke: 0.4, arm: 1.5, ship: 2, torp: 1.4, campod: 1.1, camera: 0, buoy: 0, crate: 0 };

const cache = new Map<string, Pre>();
export function store(k: StoreKey): Pre {
  if (cache.has(k)) return cache.get(k)!;
  const p = new Pre();
  let r = 0.1;
  if (k === 'heat') {
    r = 0.078;
    p.s('lens', ball(r * 0.82, V(0, 0, 1.42))); p.s('steel', revolve([[1.44, r * 0.72], [1.3, r], [1.28, r]], 18));
    p.s('lgrey', revolve([[1.28, r], [-1.45, r], [-1.45, 0]], 18), ...cross(1.12, r, 0.15, 0.22, 0.06, 0.16), ...cross(-0.95, r, 0.24, 0.5, 0.3, 0.2));
    p.s('yellow', revolve([[0.72, r * 1.02], [0.66, r * 1.02]], 18)); p.s('olive', revolve([[0.2, r * 1.02], [0.13, r * 1.02]], 18)); p.s('hole', revolve([[-1.455, r * 0.7], [-1.456, 0]], 14));
  } else if (k === 'radar') {
    r = 0.1;
    p.s('radomeL', revolve(ogive(1.85, r, 0.5), 20)); p.s('white', revolve([[1.35, r], [-1.75, r], [-1.75, 0]], 20), ...cross(0.2, r, 0.24, 0.42, 0.08, 0.3), ...cross(-1.35, r, 0.2, 0.36, 0.16, 0.2));
    p.s('yellow', revolve([[0.95, r * 1.02], [0.88, r * 1.02]], 20)); p.s('olive', revolve([[-0.35, r * 1.02], [-0.45, r * 1.02]], 20)); p.s('grey', box(0.03, 0.03, 2.2, V(0, -r, -0.2)));
    p.s('hole', revolve([[-1.755, r * 0.7], [-1.756, 0]], 14));
  } else if (k === 'long') {
    r = 0.12;
    p.s('radome', revolve(ogive(2.15, r, 0.65), 20)); p.s('lgrey', revolve([[1.5, r], [-1.95, r * 0.96], [-1.95, 0]], 20), ...cross(-1.5, r, 0.24, 0.4, 0.2, 0.2));
    for (const s of [1, -1]) { p.s('lgrey', ...new Loft([{ z: 0.35, x: s * 0.13, y: -0.11, w: 0.055, t: 0.06, n: 4 }, { z: -1.8, x: s * 0.12, y: -0.09, w: 0.06, t: 0.065, n: 4 }]).skin(range(0.35, -1.8, 3), { na: 16 })); p.s('hole', cap([V(s * 0.08, -0.16, 0.36), V(s * 0.18, -0.16, 0.36), V(s * 0.18, -0.06, 0.36), V(s * 0.08, -0.06, 0.36)], V(0, 0, 1))); }
    p.s('red', revolve([[1.46, r * 1.02], [1.4, r * 1.02]], 20)); p.s('yellow', revolve([[0.9, r * 1.02], [0.82, r * 1.02]], 20)); p.s('hole', revolve([[-1.955, r * 0.7], [-1.956, 0]], 14));
  } else if (k === 'arm') { // listens for radars, so the nose is all aerial
    r = 0.125; p.s('radomeL', revolve(ogive(1.9, r, 0.5), 20)); p.s('white', revolve([[1.4, r], [-1.9, r], [-1.9, 0]], 20), ...cross(0.15, r, 0.34, 0.75, 0.1, 0.6, 4, Math.PI / 4), ...cross(-1.5, r, 0.2, 0.36, 0.2, 0.12, 4, Math.PI / 4)); p.s('orange', revolve([[1.36, r * 1.02], [1.22, r * 1.02]], 20)); p.s('dark', revolve([[-0.5, r * 1.02], [-0.6, r * 1.02]], 20)); p.s('hole', revolve([[-1.905, r * 0.7], [-1.906, 0]], 14));
  } else if (k === 'ship') { // skims the waves: a fat body, stub wings and a little scoop underneath
    r = 0.17; p.s('radomeL', revolve(ogive(1.85, r, 0.42), 22)); p.s('white', revolve([[1.43, r], [-1.5, r], [-1.85, r * 0.72], [-1.85, 0]], 22), ...cross(0.25, r, 0.3, 0.5, 0.22, 0.2, 4, Math.PI / 4), ...cross(-1.35, r * 0.9, 0.2, 0.3, 0.16, 0.12, 4, Math.PI / 4), box(0.13, 0.1, 0.9, V(0, -r - 0.02, -0.35))); p.s('hole', box(0.1, 0.07, 0.02, V(0, -r - 0.025, 0.105)), revolve([[-1.855, r * 0.55], [-1.856, 0]], 14)); p.s('sea', revolve([[1.3, r * 1.02], [1.12, r * 1.02]], 22)); p.s('red', revolve([[0.86, r * 1.02], [0.8, r * 1.02]], 22));
  } else if (k === 'torp') {
    r = 0.17; p.s('orange', revolve([...ogive(1.3, r, 0.3, 6, 0.5), [0.95, r]], 22)); p.s('lgrey', revolve([[1.0, r], [-0.95, r], [-1.25, r * 0.5], [-1.25, 0]], 22), ...cross(-1.0, r * 0.7, 0.14, 0.24, 0.18, 0.04, 4, Math.PI / 4, 0.014)); p.s('olive', revolve([[0.3, r * 1.02], [0.2, r * 1.02]], 22)); p.s('steel', tube(r * 0.72, -1.24, -1.34, 16));
  } else if (k === 'iron') {
    r = 0.19;
    p.s('olive', revolve([...ogive(1.0, r, 0.75, 8, 0.2), [-0.35, r], [-0.95, r * 0.55], [-1.2, r * 0.45], [-1.2, 0]], 22), ...cross(-0.72, r * 0.6, 0.17, 0.5, 0.42, 0.06, 4, Math.PI / 4, 0.014));
    p.s('yellow', revolve([[0.5, r * 0.905], [0.42, r * 0.95]], 22)); p.s('steel', revolve([[1.1, 0], [1.09, 0.03], [0.99, 0.045]], 12));
  } else if (k === 'guided') {
    r = 0.2;
    p.s('lens', ball(0.075, V(0, 0, 1.62))); p.s('dark', revolve([[1.66, 0.05], [1.56, 0.08], [1.2, 0.09], [1.12, 0.12]], 18)); p.s('grey', revolve([[1.12, 0.12], [0.85, r * 0.86], [0.6, r], [-0.45, r], [-1.0, r * 0.62], [-1.3, r * 0.55], [-1.3, 0]], 22), ...cross(1.42, 0.08, 0.17, 0.26, 0.08, 0.16));
    p.s('lgrey', ...cross(-0.75, r * 0.6, 0.3, 0.55, 0.3, 0.22)); p.s('yellow', revolve([[0.56, r * 1.01], [0.48, r * 1.01]], 22));
  } else if (k === 'glide') {
    r = 0.13;
    p.s('grey', ...new Loft([{ z: 0.95, y: -0.02, w: 0.02, t: 0.02, n: 3 }, { z: 0.6, w: 0.1, t: 0.1, n: 4 }, { z: 0.3, w: 0.12, t: 0.13, n: 5 }, { z: -0.9, w: 0.11, t: 0.12, n: 5 }]).skin([0.95, 0.88, 0.75, 0.6, 0.45, 0.3, -0.3, -0.9], { na: 24 }));
    p.s('hole', cap([V(-0.1, -0.1, -0.9), V(0.1, -0.1, -0.9), V(0.1, 0.1, -0.9), V(-0.1, 0.1, -0.9)], V(0, 0, -1)));
    for (const s of [1, -1] as const) p.s('dark', new Wing([{ x: 0.03, y: 0.13, z: 0.35, ch: 0.16, th: 0.022 }, { x: 0.16, y: 0.13, z: -0.95, ch: 0.12, th: 0.015 }], s).slab(0, 1, 0, 1, 4));
    p.s('lgrey', ...cross(-0.72, 0.1, 0.16, 0.2, 0.12, 0.08)); p.s('yellow', box(0.25, 0.27, 0.05, V(0, 0, 0.12)));
  } else if (k === 'rockets') {
    r = 0.22;
    p.s('olive', revolve([[0.85, r * 0.98], [0.8, r], [-0.75, r], [-1.0, r * 0.7], [-1.0, 0]], 24)); p.s('dark', cap(range(0, 1, 24).slice(0, 24).map((t) => V(Math.cos(t * 6.2832) * r * 0.98, Math.sin(t * 6.2832) * r * 0.98, 0.85)), V(0, 0, 1)));
    const h: V3[] = [V()]; for (let i = 0; i < 6; i++) h.push(V(Math.cos(i * 1.0472) * 0.075, Math.sin(i * 1.0472) * 0.075)); for (let i = 0; i < 12; i++) h.push(V(Math.cos(i * 0.5236 + 0.26) * 0.155, Math.sin(i * 0.5236 + 0.26) * 0.155));
    for (const q of h) { p.s('olive', tube(0.027, 0.92, 0.84, 8).translate(q.x, q.y, 0)); p.s('yellow', revolve([[0.99, 0.004], [0.92, 0.02]], 8).translate(q.x, q.y, 0)); }
    p.s('yellow', revolve([[0.66, r * 1.01], [0.6, r * 1.01]], 24));
  } else if (k === 'tank') {
    r = 0.33;
    const lf = new Loft([{ z: 2.4, w: 0.01, t: 0.01 }, { z: 2.2, w: 0.11, t: 0.11 }, { z: 1.5, w: 0.27, t: 0.27 }, { z: 0.7, w: r, t: r }, { z: -0.6, w: r, t: r }, { z: -1.7, w: 0.2, t: 0.2 }, { z: -2.3, w: 0.04, t: 0.04 }]);
    p.add('paint', ...lf.skin(range(2.4, -2.3, 26), { na: 26 }), ...cross(-1.45, 0.18, 0.26, 0.55, 0.3, 0.25, 2, 0));
  } else if (k === 'gunpod') {
    r = 0.22;
    p.add('paint', ...new Loft([{ z: 1.3, w: 0.1, t: 0.1 }, { z: 0.9, w: r, t: r }, { z: -0.8, w: r, t: r }, { z: -1.4, w: 0.06, t: 0.06 }]).skin(range(1.3, -1.4, 14), { na: 24 }));
    p.s('dark', tube(0.04, 1.75, 1.2, 10), tube(0.07, 1.34, 1.2, 12)); p.s('hole', tube(0.022, 1.755, 1.6, 8));
  } else if (k === 'pod') { // targeting pod: a fat tube with a glass eye that looks down
    p.s('lgrey', revolve([[1.0, 0.1], [0.95, 0.17], [-0.9, 0.17], [-1.1, 0.06]], 20).translate(0, -0.2, 0)); p.s('dark', revolve([[1.02, 0.12], [0.8, 0.178], [0.74, 0.178]], 20).translate(0, -0.2, 0)); p.s('lens', ball(0.13, V(0, -0.23, 0.98))); p.s('eye', ball(0.035, V(0.05, -0.27, 1.09), V(1, 1, 1), 10)); p.s('steel', box(0.06, 0.1, 0.5, V(0, -0.04, 0)));
  } else if (k === 'campod') { // three windows: ahead, to each side, and straight down
    p.s('lgrey', revolve([[1.35, 0.02], [1.25, 0.12], [1.0, 0.19], [-1.1, 0.19], [-1.5, 0.05]], 22).translate(0, -0.21, 0)); p.s('orange', revolve([[0.5, 0.194], [0.42, 0.194]], 22).translate(0, -0.21, 0)); p.s('visor', box(0.2, 0.15, 0.3, V(0, -0.24, 1.05)), box(0.4, 0.13, 0.26, V(0, -0.2, 0.68)), box(0.18, 0.4, 0.3, V(0, -0.205, 0.1)), box(0.4, 0.13, 0.26, V(0, -0.2, -0.45))); p.s('steel', box(0.06, 0.1, 0.5, V(0, -0.04, 0)));
  } else if (k === 'jammer') {
    r = 0.17;
    p.s('lgrey', ...new Loft([{ z: 1.25, w: 0.12, t: 0.12, n: 3 }, { z: 1.0, w: 0.16, t: 0.17, n: 3 }, { z: -1.2, w: 0.16, t: 0.17, n: 3 }, { z: -1.45, w: 0.1, t: 0.1, n: 3 }]).skin(range(1.25, -1.45, 12), { na: 24 }));
    p.s('tan', ball(0.12, V(0, 0, 1.25), V(1, 1, 0.8)), ball(0.1, V(0, 0, -1.45), V(1, 1, 0.8))); p.s('dark', box(0.2, 0.02, 0.4, V(0, -0.172, 0.6)), box(0.2, 0.02, 0.4, V(0, -0.172, -0.5)), box(0.02, 0.12, 0.16, V(0, -0.22, 0.1)), box(0.02, 0.12, 0.16, V(0, -0.22, -0.15)));
  } else if (k === 'radarpod') {
    r = 0.25;
    p.s('radomeL', revolve(range(0, 1, 9).map((t) => [0.95 + 0.4 * Math.cos((t * Math.PI) / 2) - 0.2, r * Math.sin((t * Math.PI) / 2)] as [number, number]), 26));
    p.add('paint', ...new Loft([{ z: 0.75, w: r, t: r }, { z: 0.1, w: r * 0.98, t: r * 0.98 }, { z: -1.2, w: 0.03, t: 0.03 }]).skin(range(0.75, -1.2, 12), { na: 26 }));
    p.s('dark', revolve([[0.77, r * 1.01], [0.72, r * 1.01]], 26));
  } else {
    r = 0.09;
    p.s('orange', revolve([...ogive(0.75, r, 0.3), [-0.5, r], [-0.7, r * 0.6], [-0.7, 0]], 18)); p.s('hole', tube(0.045, -0.68, -0.74, 10)); p.s('white', revolve([[0.2, r * 1.02], [0.05, r * 1.02]], 18));
  }
  const out = hang(p, r);
  cache.set(k, out);
  return out;
}

/** Wing pylon: top on the skin, foot level at depth d. */
export function pylon(top: V3, d: number, ch: number): Geo {
  const w = new Wing([{ x: -0.06, y: 0, z: ch * 0.62, ch: ch * 1.15, th: 0.075 }, { x: d, y: 0, z: ch * 0.42, ch: ch * 0.95, th: 0.07 }], 1, { round: 0, ur: 0.999 });
  return w.slab(0, 1, 0, 1, 6).applyMatrix4(M(top, [0, 0, -Math.PI / 2]));
}

// ================================================================ guns

export function barrel(len: number, r: number): Pre {
  return new Pre().s('dark', tube(r, len, 0, 10)).s('black', tube(r * 1.45, len, len - 0.12, 10)).s('hole', tube(r * 0.6, len + 0.004, len - 0.02, 8));
}
export function gatling(len: number): Pre {
  const p = new Pre();
  for (let i = 0; i < 6; i++) p.s('steel', tube(0.021, len, 0, 8).translate(Math.cos(i * 1.0472) * 0.05, Math.sin(i * 1.0472) * 0.05, 0));
  p.s('dark', tube(0.082, len - 0.1, len - 0.14, 16), tube(0.082, len * 0.5, len * 0.5 - 0.04, 16), tube(0.095, 0.1, 0, 16));
  return p;
}

// ================================================================ undercarriage

export interface Leg { top: V3; axle: V3; r: number; w: number; twin?: boolean; door?: 1 | -1 | 0; light?: boolean; spat?: boolean; steer?: boolean; heavy?: number }
export function leg(o: Leg): Pre {
  const p = new Pre(), { top, axle, r, w } = o, k = o.heavy ?? 1;
  const wheel = (x: number) => {
    const t = w / 2, prof: [number, number][] = [[t * 0.7, r * 0.55], [t, r * 0.72], [t * 0.96, r * 0.9], [t * 0.55, r], [-t * 0.55, r], [-t * 0.96, r * 0.9], [-t, r * 0.72], [-t * 0.7, r * 0.55]];
    const m = M(V(axle.x + x, axle.y, axle.z), [0, Math.PI / 2, 0]);
    p.s('tyre', revolve(prof, 26, 0, 6.2832, 1.2).applyMatrix4(m));
    p.s('hub', revolve([[t * 0.72, 0], [t * 0.74, r * 0.2], [t * 0.5, r * 0.3], [t * 0.5, r * 0.46], [t * 0.74, r * 0.57]], 26).applyMatrix4(m), revolve([[-t * 0.74, r * 0.57], [-t * 0.5, r * 0.46], [-t * 0.5, r * 0.3], [-t * 0.74, r * 0.2], [-t * 0.72, 0]], 26).applyMatrix4(m));
  };
  if (o.spat) {
    const lf = new Loft([{ z: axle.z + r * 1.5, x: axle.x, y: axle.y + r * 0.1, w: 0.02, t: 0.02 }, { z: axle.z + r * 0.9, x: axle.x, y: axle.y + r * 0.12, w: w * 0.75, t: r * 0.75 }, { z: axle.z, x: axle.x, y: axle.y + r * 0.2, w: w * 0.95, t: r * 0.98, b: r * 0.8 }, { z: axle.z - r * 2.3, x: axle.x, y: axle.y + r * 0.35, w: 0.02, t: 0.04 }]);
    p.add('paint', ...lf.skin(range(axle.z + r * 1.5, axle.z - r * 2.3, 16), { na: 24 }), strut(top, axle.clone().add(V(0, r * 0.5, 0)), 0.2, 0.06));
    wheel(0);
    return p;
  }
  const side = o.twin ? w * 0.78 : 0, off = o.twin ? 0 : w * 0.5 + 0.06 * k;
  const ax = o.twin ? 0 : -(o.door || 1) * off, foot = V(axle.x + ax, axle.y, axle.z), mid = top.clone().lerp(foot, 0.52);
  p.s('strut', bar(top, mid, 0.062 * k, 14)); p.s('chrome', bar(mid, foot, 0.04 * k, 14)); p.s('strut', bar(mid.clone().lerp(top, -0.02), mid.clone().lerp(top, 0.06), 0.074 * k, 14));
  p.s('strut', bar(foot.clone().add(V(-0.03, 0, 0)), foot.clone().add(V(o.twin ? 0.03 : -ax, 0, 0)), 0.045 * k, 10));
  if (o.twin) { p.s('strut', bar(V(axle.x - side, axle.y, axle.z), V(axle.x + side, axle.y, axle.z), 0.04 * k, 10)); wheel(side); wheel(-side); } else wheel(0);
  // torque link, drag brace, brake line
  const kn = mid.clone().lerp(foot, 0.45).add(V(0, 0, -0.16 * k));
  p.s('strut', strut(mid, kn, 0.03, 0.07 * k), strut(kn, foot, 0.03, 0.07 * k), strut(mid.clone().lerp(top, 0.25), top.clone().add(V(0, 0.02, (o.steer ? -1 : 1) * top.distanceTo(foot) * 0.55)), 0.06 * k, 0.05 * k));
  p.s('rubber', bar(top.clone().add(V(0.05 * k, 0, 0.05)), foot.clone().add(V(0.02, 0.08, 0.05)), 0.009, 6));
  if (o.light) { p.s('chrome', tube(0.075, 0.07, -0.05, 16).translate(mid.x, mid.y + 0.16, mid.z + 0.1)); p.s('lampW', tube(0.06, 0.078, 0.06, 16).translate(mid.x, mid.y + 0.16, mid.z + 0.1)); }
  if (o.door) {
    const h = top.distanceTo(foot) * 0.62, x = top.x + o.door * 0.2 * k;
    p.add('paint', pbox(0.028, h, r * 1.9, V(x, top.y - h / 2, top.z)));
    p.s('strut', bar(V(x, top.y - h * 0.55, top.z), V(foot.x, lerp(top.y, foot.y, 0.4), top.z), 0.016, 6));
  }
  return p;
}

// ================================================================ crew and cockpit

function pilot(at: V3, helmet: PalKey = 'helmet'): Pre {
  const p = new Pre();
  p.s('seat', box(0.46, 0.08, 0.42, V(0, 0.04, 0.02)), box(0.44, 0.74, 0.1, V(0, 0.4, -0.24), [-0.16, 0, 0]), box(0.28, 0.16, 0.14, V(0, 0.78, -0.3), [-0.16, 0, 0]));
  p.s('steel', bar(V(-0.2, 0.0, -0.22), V(-0.2, 0.74, -0.36), 0.025, 8), bar(V(0.2, 0.0, -0.22), V(0.2, 0.74, -0.36), 0.025, 8));
  p.s('yellow', revolve([[0.012, 0.03], [0.012, 0.045], [-0.012, 0.045], [-0.012, 0.03]], 14).applyMatrix4(M(V(-0.06, 0.87, -0.27))), revolve([[0.012, 0.03], [0.012, 0.045], [-0.012, 0.045], [-0.012, 0.03]], 14).applyMatrix4(M(V(0.06, 0.87, -0.27))));
  p.s('suit', ball(0.2, V(0, 0.34, -0.08), V(1, 1.3, 0.72)), ball(0.1, V(0.2, 0.5, -0.07)), ball(0.1, V(-0.2, 0.5, -0.07)), bar(V(0.22, 0.48, -0.06), V(0.24, 0.26, 0.12), 0.06, 10), bar(V(-0.22, 0.48, -0.06), V(-0.24, 0.26, 0.12), 0.06, 10), bar(V(0.24, 0.26, 0.12), V(0.14, 0.24, 0.32), 0.05, 10), bar(V(-0.24, 0.26, 0.12), V(-0.18, 0.2, 0.32), 0.05, 10));
  p.s('strap', box(0.05, 0.4, 0.03, V(0.09, 0.42, 0.075), [-0.1, 0, 0.12]), box(0.05, 0.4, 0.03, V(-0.09, 0.42, 0.075), [-0.1, 0, -0.12]));
  p.s(helmet, ball(0.165, V(0, 0.76, -0.04), V(0.95, 1.05, 1.08), 26)); p.s('visor', ball(0.15, V(0, 0.765, 0.02), V(0.96, 0.66, 1.02), 24)); p.s('black', ball(0.075, V(0, 0.66, 0.1), V(0.9, 1, 1)), bar(V(0.02, 0.63, 0.15), V(0.12, 0.36, 0.1), 0.02, 8));
  return new Pre().place(p, M(at));
}

export interface CockpitOpt { zc: number; width: number; height: number; seats: 1 | 2; style: 'bubble' | 'framed' | 'sleek'; tub: number; front?: number; back?: number; open?: boolean; /** two seats side by side under one wide canopy, pilot on the left (F-111, Su-34) */ abreast?: boolean }
/** Sinks the tub into the body skin. Call before skinning. */
export function carveTub(body: Loft, o: CockpitOpt) {
  const { zF, zR } = cockpitSpan(o);
  body.mod = (p, z, a, s) => {
    if (z > zF || z < zR || a < 0.02 || a > 0.48) return;
    const w = footprint(o, z) * 0.98, d = 1 - Math.abs(p.x) / Math.max(w, 0.02);
    if (d <= 0) return;
    const deck = s.y + s.t;
    p.y = Math.min(p.y, lerp(p.y, deck - o.tub - 0.05, clamp(d / 0.14)));
  };
}
export const cockpitSpan = (o: CockpitOpt) => ({ zF: o.zc + (o.front ?? 1.2), zR: o.zc - (o.back ?? (o.seats === 2 && !o.abreast ? 2.5 : 1.35)) });
const footprint = (o: CockpitOpt, z: number) => {
  const { zF, zR } = cockpitSpan(o), u = clamp((zF - z) / (zF - zR));
  return o.width * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.72))), 0.5);
};
export function cockpit(body: Loft, o: CockpitOpt): { glass: Pre; fixed: Pre } {
  const { zF, zR } = cockpitSpan(o), L = zF - zR, glass = new Pre(), fixed = new Pre(), tandem = o.seats === 2 && !o.abreast, xs = o.abreast ? o.width * 0.47 : 0; // xs: how far each seat sits off the middle
  const pk = tandem ? 0.36 : 0.46, pe = tandem ? 0.68 : pk, base = new Map<number, number>();
  const sill = (z: number) => { const k = Math.round(z * 4000); if (!base.has(k)) base.set(k, body.skinY(z, footprint(o, z))); return base.get(k)!; };
  const H = (u: number) => o.height * (u < pk ? Math.pow(Math.sin((Math.PI / 2) * (u / pk)), o.style === 'framed' ? 0.8 : 0.95) : Math.pow(Math.cos((Math.PI / 2) * clamp((u - pe) / (1 - pe))), o.style === 'bubble' ? 0.75 : 1));
  const S = (u: number, b: number, q: V3) => {
    const z = zF - u * L, w = footprint(o, z), A = Math.PI * b, ex = o.style === 'framed' ? 0.8 : 0.9;
    const top = body.skinY(z, 0), y0 = sill(z), h = top - y0 + H(u) * (tandem ? 1 + 0.08 * smooth(0.3, 0.55, u) : 1);
    q.set(w * Math.sign(Math.cos(A)) * Math.pow(Math.abs(Math.cos(A)), ex), y0 + h * Math.pow(Math.sin(A), 0.86), z);
  };
  const us = range(0, 1, 36).map((t) => 0.5 - 0.5 * Math.cos(t * Math.PI)), bs = range(0, 1, 28);
  glass.add('glass', grid(S, us, bs));
  const arc = (u: number, w: number, off = 0.012) => glass.add('paint', grid(S, range(u - w, u + w, 2), bs, { off, uv: (_a, _b, p) => [p.z / 4, p.x / 4] }));
  const rail = (b0: number, b1: number) => glass.add('paint', grid(S, range(0.012, 0.988, 36), [b0, (b0 + b1) / 2, b1], { off: 0.014, uv: (_a, _b, p) => [p.z / 4, p.y / 4] }));
  rail(0, 0.05); rail(0.95, 1);
  if (o.style !== 'sleek') arc(0.27, 0.011);
  if (o.style === 'framed') { arc(0.42, 0.007); arc(0.57, 0.007); arc(0.72, 0.007); rail(0.485, 0.515); }
  if (tandem) arc(0.56, 0.01);
  if (o.abreast) { rail(0.488, 0.512); if (o.style !== 'sleek') arc(0.62, 0.009); } // a frame down the middle between the two hatches
  // tub lining, crew, coaming, instruments
  fixed.s('tub', grid((z, v, q) => {
    const w = footprint(o, z) * 0.955, k = v * 2 - 1, top = body.at(z).y + body.at(z).t, d = clamp((1 - Math.abs(k)) / 0.2);
    q.set(k * w, lerp(body.skinY(z, Math.abs(k) * w) - 0.02, top - o.tub, d), z);
  }, range(zF - 0.03, zR + 0.03, 60), [0, 0.05, 0.1, ...range(0.16, 0.84, 10), 0.9, 0.95, 1], { flip: true }));
  // sill: a rounded coaming that covers the cut edge
  for (const sd of [1, -1]) glass.add('paint', grid((z, v, q) => {
    const a = v * Math.PI * 1.6 - 0.9, w = footprint(o, z); q.set(sd * (w + Math.cos(a) * 0.03), sill(z) + Math.sin(a) * 0.034 + 0.004, z);
  }, range(zF - 0.002, zR + 0.002, 70).map((z, i) => (i % 70 ? z : z)), range(0, 1, 7), { flip: sd < 0, uv: (_a, _b, p) => [p.z / 4, p.y / 4] }));
  const deck = (z: number) => body.at(z).y + body.at(z).t - o.tub;
  // seats drop until the helmet and headrest clear the glass, whatever the canopy
  const ex = o.style === 'framed' ? 0.8 : 0.9, bAt = (x: number) => { const c = Math.pow(clamp(Math.abs(x) / Math.max(o.width, 0.05), 0, 0.98), 1 / ex); return Math.acos(Math.sign(x) * c) / Math.PI; }; // where across the canopy a seat at x sits
  const roof = (z: number, x = 0) => { const q = V(), u = (zF - z) / L; let y = 9; const b0 = x ? bAt(x) : 0.37; for (const b of x ? [b0 - 0.06, b0, b0 + 0.06] : [0.37, 0.5]) { S(u, b, q); y = Math.min(y, q.y); } return y; };
  const seat = (z: number, lift: number, h: PalKey, x = 0) => { const y = Math.min(deck(z) + lift, roof(z - 0.04, x) - 0.955, roof(z + 0.12, x) - 0.9, roof(z - 0.27, x) - 0.94); fixed.place(pilot(V(x, y, z), h), M()); return roof(z - 0.04, x) - y - 0.933; };
  const room = [seat(o.zc - 0.12, 0.02, 'helmet', xs)]; { const z = o.zc - 0.1; fixed.eye = V(xs, Math.min(deck(z) + 0.02, roof(z, xs) - 0.955) + 0.82, z); }
  if (tandem) room.push(seat(o.zc - 1.3, 0.1, 'orange'));
  if (o.abreast) room.push(seat(o.zc - 0.12, 0.02, 'orange', -xs));
  fixed.room = Math.min(...room);
  const dash = (z: number, lift: number) => {
    const y = deck(z) + lift, w = footprint(o, z);
    fixed.s('black', ...new Loft([{ z: z + 0.5, y, w: w * 0.6, t: 0.03, b: 0.14, n: 3 }, { z: z + 0.12, y, w: w * 0.84, t: 0.11, b: 0.28, n: 3.5 }, { z, y, w: w * 0.84, t: 0.11, b: 0.28, n: 3.5 }]).skin(range(z + 0.5, z, 5), { na: 24 }));
    fixed.s('dark', box(w * 1.6, 0.34, 0.02, V(0, y - 0.1, z + 0.005)));
    for (const c of o.abreast ? [xs, -xs] : [0]) for (const [x, yy] of [[-0.13, -0.06], [0.13, -0.06], [0, -0.17]]) fixed.s('screen', box(0.15, 0.1, 0.012, V(c + x, y + yy, z - 0.01)));
  };
  dash(o.zc + 0.5, 0.36);
  if (tandem) dash(o.zc - 0.68, 0.42);
  const hy = deck(o.zc + 0.55) + 0.56;
  fixed.s('dark', box(0.13, 0.05, 0.2, V(xs, hy - 0.07, o.zc + 0.58)));
  glass.add('glass', box(0.15, 0.13, 0.004, V(xs, hy + 0.02, o.zc + 0.55), [-0.5, 0, 0]));
  return { glass, fixed };
}

/** Wing with ailerons and flaps cut out as separate hinged pieces. */
export function controlWing(n: Node, w: Wing, cuts: { u0: number; u1: number; c: number; name: string }[], out: { node: Node; axis: V3; kind: string; side: number }[], /** everything past u goes on this hinged panel */ fold?: { u: number; node: Node }) {
  const cs = [...cuts].sort((a, b) => a.u0 - b.u0);
  let u = 0; const plain = (a: number, b: number) => { if (fold && a < fold.u && b > fold.u) { n.add('paint', w.slab(a, fold.u, 0, 1)); fold.node.add('paint', w.slab(fold.u, b, 0, 1)); } else (fold && a >= fold.u ? fold.node : root).add('paint', w.slab(a, b, 0, 1)); }, root = n;
  for (const c of cs) {
    if (c.u0 > u + 1e-4) plain(u, c.u0);
    n = fold && c.u0 >= fold.u ? fold.node : root;
    n.add('paint', w.slab(c.u0, c.u1, 0, c.c));
    const g = 0.004, a = w.mid(c.u0, c.c), b = w.mid(c.u1, c.c), k = n.child(c.name, a);
    k.add('paint', w.slab(c.u0 + g, c.u1 - g, c.c + 0.006, 1));
    out.push({ node: k, axis: b.sub(a).normalize().multiplyScalar(w.side), kind: c.name, side: w.side });
    u = c.u1;
  }
  plain(u, 1);
}

export const tubeAlong = (pts: V3[], r: number, seg = 8): Geo => merge(pts.slice(1).map((p, i) => bar(pts[i], p, r, seg)));
export { ribbon };
