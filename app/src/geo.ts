// Geometry kit. Units are metres, nose points to +Z, up is +Y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = THREE.Vector3;
export type Geo = THREE.BufferGeometry;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export const M = (p: V3 = V(), r: [number, number, number] = [0, 0, 0], s: number | V3 = 1) =>
  new THREE.Matrix4().compose(
    p,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])),
    typeof s === 'number' ? V(s, s, s) : s,
  );

type Fn = (u: number, v: number, o: V3) => void;

/** Surface patch over a parametric function, with exact finite-difference normals so neighbouring patches never show a seam. */
export function grid(
  fn: Fn,
  us: number[],
  vs: number[],
  opt: { flip?: boolean; uv?: (u: number, v: number, p: V3) => [number, number]; off?: number } = {},
): Geo {
  const nu = us.length, nv = vs.length;
  const pos = new Float32Array(nu * nv * 3), nor = new Float32Array(nu * nv * 3), uv = new Float32Array(nu * nv * 2);
  const p = V(), a = V(), b = V(), c = V(), d = V(), n = V();
  const su = Math.sign(us[nu - 1] - us[0]) || 1, sv = Math.sign(vs[nv - 1] - vs[0]) || 1;
  const eu = Math.abs(us[nu - 1] - us[0]) * 2e-4, ev = Math.abs(vs[nv - 1] - vs[0]) * 2e-4;
  const normalAt = (u: number, v: number, iu: number, iv: number) => {
    fn(iu === 0 ? u : u - su * eu, v, a);
    fn(iu === nu - 1 ? u : u + su * eu, v, b);
    fn(u, iv === 0 ? v : v - sv * ev, c);
    fn(u, iv === nv - 1 ? v : v + sv * ev, d);
    return n.crossVectors(b.sub(a), d.sub(c));
  };
  let k = 0;
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++, k++) {
      const u = us[i], v = vs[j];
      normalAt(u, v, i, j);
      if (n.lengthSq() < 1e-18) {
        const uu = i === nu - 1 ? u - su * eu * 20 : u + su * eu * 20;
        normalAt(uu, v, 1, j);
        if (n.lengthSq() < 1e-20) normalAt(u, j === nv - 1 ? v - sv * ev * 20 : v + sv * ev * 20, i, 1);
      }
      n.normalize();
      if (opt.flip) n.negate();
      fn(u, v, p);
      const t = opt.uv ? opt.uv(u, v, p) : [i / (nu - 1), j / (nv - 1)];
      if (opt.off) p.addScaledVector(n, opt.off);
      p.toArray(pos, k * 3);
      n.toArray(nor, k * 3);
      uv[k * 2] = t[0];
      uv[k * 2 + 1] = t[1];
    }
  const idx: number[] = [];
  for (let i = 0; i < nu - 1; i++)
    for (let j = 0; j < nv - 1; j++) {
      const A = i * nv + j, B = A + nv, C = B + 1, D = A + 1;
      if (opt.flip) idx.push(A, C, B, A, D, C);
      else idx.push(A, B, C, A, C, D);
    }
  return make(pos, nor, uv, idx);
}

export function make(pos: ArrayLike<number>, nor: ArrayLike<number>, uv: ArrayLike<number>, idx: number[]): Geo {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/** Flat ribbon between two point rows, wound to face `n`. */
export function ribbon(A: V3[], B: V3[], n: V3): Geo {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const N = n.clone().normalize(), t = V();
  for (let i = 0; i < A.length; i++) {
    pos.push(...A[i].toArray(), ...B[i].toArray());
    nor.push(...N.toArray(), ...N.toArray());
    uv.push(A[i].z / 4, A[i].x / 4, B[i].z / 4, B[i].x / 4);
  }
  for (let i = 0; i < A.length - 1; i++) {
    const a = i * 2, quad = [a, a + 1, a + 3, a, a + 3, a + 2];
    t.crossVectors(B[i].clone().sub(A[i]), B[i + 1].clone().sub(A[i]));
    if (t.lengthSq() < 1e-14) t.crossVectors(B[i + 1].clone().sub(A[i]), A[i + 1].clone().sub(A[i]));
    if (t.dot(N) < 0) quad.reverse();
    idx.push(...quad);
  }
  return make(pos, nor, uv, idx);
}

/** Filled disc from a closed ring of points. */
export function cap(ring: V3[], n: V3, uvScale = 1): Geo {
  const c = V();
  ring.forEach((p) => c.add(p));
  c.multiplyScalar(1 / ring.length);
  const pts = [c, ...ring];
  const N = n.clone().normalize();
  const pos = pts.flatMap((p) => p.toArray());
  const uv = pts.flatMap((p) => [(p.x - c.x) * uvScale * 0.5 + 0.5, (p.y - c.y) * uvScale * 0.5 + 0.5]);
  const idx: number[] = [], t = V();
  for (let i = 0; i < ring.length; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % ring.length);
    t.crossVectors(pts[a].clone().sub(c), pts[b].clone().sub(c));
    if (t.dot(N) < 0) idx.push(0, b, a);
    else idx.push(0, a, b);
  }
  return make(pos, pts.flatMap(() => N.toArray()), uv, idx);
}

// ---------------------------------------------------------------- lofted bodies

/** One cross-section. w/t/b: half width, height above and below centre. n: 2 = ellipse, 4 = boxy. f: 0 round, 1 faceted with side chines. tr: trench between twin engines. */
export interface Sta { z: number; x?: number; y?: number; w: number; t: number; b?: number; n?: number; nb?: number; f?: number; tr?: number; /** waist between stacked engines */ ts?: number }
const KEYS = ['x', 'y', 'w', 't', 'b', 'n', 'nb', 'f', 'tr', 'ts'] as const;
type Sec = Record<(typeof KEYS)[number], number>;

export class Loft {
  zs: number[];
  private col: Record<string, number[]> = {};
  private slope: Record<string, number[]> = {};
  private cz = NaN;
  private cs = {} as Sec;
  faceted: boolean;
  mod?: (o: V3, z: number, a: number, s: Sec) => void;
  constructor(public stas: Sta[]) {
    const s = [...stas].sort((a, b) => a.z - b.z);
    this.zs = s.map((q) => q.z);
    const get = (q: Sta, k: string) => (q as any)[k] ?? ({ x: 0, y: 0, b: q.t, n: 2, nb: q.n ?? 2, f: 0, tr: 0, ts: 0 } as any)[k];
    for (const k of KEYS) {
      const v = s.map((q) => get(q, k));
      this.col[k] = v;
      this.slope[k] = pchip(this.zs, v);
    }
    this.faceted = this.col.f.some((f) => f > 0.3);
  }
  get z0() { return this.zs[this.zs.length - 1]; }
  get z1() { return this.zs[0]; }
  at(z: number): Sec {
    if (z === this.cz) return this.cs;
    const Z = this.zs, n = Z.length;
    let i = 0;
    while (i < n - 2 && z > Z[i + 1]) i++;
    const h = Z[i + 1] - Z[i], t = clamp((z - Z[i]) / h), t2 = t * t, t3 = t2 * t;
    for (const k of KEYS) {
      const v = this.col[k], m = this.slope[k];
      this.cs[k] = (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1];
    }
    this.cz = z;
    return this.cs;
  }
  /** a runs 0..1 around the section: 0 = +X side, .25 = top, .5 = -X side, .75 = bottom */
  raw(z: number, a: number, o: V3) {
    const s = this.at(z);
    const A = a * Math.PI * 2, c = Math.cos(A), q = Math.sin(A);
    const ex = 2 / (q >= 0 ? s.n : s.nb);
    let X = s.w * Math.sign(c) * Math.pow(Math.abs(c), ex);
    let Y = (q >= 0 ? s.t : s.b) * Math.sign(q) * Math.pow(Math.abs(q), ex);
    if (s.f > 0.001) {
      const g = (((a % 1) + 1) % 1) * 6, i = Math.floor(g) % 6, r = g - Math.floor(g);
      const kt = 0.46 * s.w, kb = 0.6 * s.w;
      const HX = [s.w, kt, -kt, -s.w, -kb, kb, s.w], HY = [0, s.t, s.t, 0, -s.b, -s.b, 0];
      X = lerp(X, lerp(HX[i], HX[i + 1], r), s.f);
      Y = lerp(Y, lerp(HY[i], HY[i + 1], r), s.f);
    }
    if (s.tr > 0.001) Y *= 1 - s.tr * Math.exp(-((X / (0.36 * s.w)) ** 2));
    if (s.ts > 0.001) X *= 1 - s.ts * Math.exp(-((Y / (0.34 * s.t)) ** 2));
    o.set(s.x + X, s.y + Y, z);
  }
  p = (z: number, a: number, o: V3) => {
    this.raw(z, a, o);
    this.mod?.(o, z, a, this.at(z));
  };
  /** Height of the skin above (or below) a given x. */
  skinY(z: number, x: number, top = true) {
    const o = V(), s = this.at(z);
    const X = clamp(Math.abs(x - s.x), 0, s.w * 0.999);
    let lo = 0, hi = 0.25;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      this.raw(z, top ? m : 1 - m, o);
      if (o.x - s.x > X) lo = m; else hi = m;
    }
    return o.y;
  }
  ring(z: number, n = 48) { return range(0, 1, n).slice(0, n).map((a) => { const o = V(); this.p(z, a, o); return o; }); }
  /** Decal wrapped on the body. side 1 is the aircraft's left. a is the height as a ring fraction above the waterline, rect the atlas cell. */
  decal(z: number, len: number, a: number, h: number, side: 1 | -1 | number, rect: [number, number, number, number], off = 0.008): Geo {
    const q = this.at(z - len / 2), per = Math.PI * 2 * Math.sqrt((q.w * q.w + q.t * q.t) / 2), da = h / per;
    return grid((u, v, o) => { const r = lerp(a + da / 2, a - da / 2, v); this.p(z - u * len, ((side > 0 ? r : 0.5 - r) + 1) % 1, o); }, range(0, 1, Math.max(6, Math.ceil(len * 5))), range(0, 1, 7), {
      flip: side > 0, off, uv: (u, v) => [lerp(rect[0], rect[2], side > 0 ? u : 1 - u), lerp(rect[3], rect[1], v)],
    });
  }
  /** Skin between z stations listed nose to tail. */
  skin(zs: number[], o: { a0?: number; a1?: number; na?: number; off?: number; uv?: (u: number, v: number, p: V3) => [number, number]; k?: number } = {}): Geo[] {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? 1, na = o.na ?? 48, k = o.k ?? 1;
    const uv = o.uv ?? ((z: number, a: number) => [z / 4, a * k] as [number, number]);
    if (this.faceted && a0 === 0 && a1 === 1)
      return range(0, 6, 6).slice(0, 6).map((i) => grid(this.p, zs, range(i / 6, (i + 1) / 6, na / 6), { uv, off: o.off }));
    return [grid(this.p, zs, range(a0, a1, na), { uv, off: o.off })];
  }
}

function pchip(x: number[], y: number[]) {
  const n = x.length, d: number[] = [], m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  if (n === 2) return [d[0], d[0]];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
      m[i] = (w0 + w1) / (w0 / d[i - 1] + w1 / d[i]);
    }
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  return m;
}

// ---------------------------------------------------------------- wings and fins

/** Spanwise station. x: span, z: leading edge, ch: chord, th: thickness in metres. */
export interface WSta { x: number; y: number; z: number; ch: number; th: number }

export class Wing {
  x0: number; x1: number; ur: number;
  constructor(public st: WSta[], public side: 1 | -1 = 1, public opt: { round?: number; ur?: number; camber?: number } = {}) {
    this.x0 = st[0].x;
    this.x1 = st[st.length - 1].x;
    this.ur = opt.ur ?? 0.965;
  }
  u(x: number) { return (x - this.x0) / (this.x1 - this.x0); }
  sec(u: number) {
    const x = lerp(this.x0, this.x1, u), S = this.st;
    let i = 0;
    while (i < S.length - 2 && x > S[i + 1].x) i++;
    const t = (x - S[i].x) / (S[i + 1].x - S[i].x), a = S[i], b = S[i + 1];
    let y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t), ch = lerp(a.ch, b.ch, t), th = lerp(a.th, b.th, t);
    if (u > this.ur) {
      const e = clamp((u - this.ur) / (1 - this.ur)), k = Math.sqrt(1 - e * e * 0.995);
      const c2 = ch * lerp(1, k, this.opt.round ?? 0.12);
      z -= (ch - c2) * 0.4;
      ch = c2;
      th *= k;
    }
    return { x, y, z, ch, th };
  }
  /** q is the square root of the chord fraction, so the leading edge stays round. */
  pt(u: number, q: number, up: boolean, o: V3) {
    const s = this.sec(u), c = q * q;
    const yt = 5 * s.th * (0.2969 * q - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
    o.set(s.x * this.side, s.y + (this.opt.camber ?? 0) * s.ch * 4 * c * (1 - c) + (up ? yt : -yt), s.z - c * s.ch);
  }
  at(u: number, c: number, up = false) { const o = V(); this.pt(u, Math.sqrt(c), up, o); return o; }
  mid(u: number, c: number) { return this.at(u, c, true).add(this.at(u, c, false)).multiplyScalar(0.5); }
  us(u0: number, u1: number) {
    const brk = [u0, ...this.st.map((s) => this.u(s.x)), this.ur, u1].filter((u) => u >= u0 - 1e-6 && u <= u1 + 1e-6).sort((a, b) => a - b);
    const out = [u0];
    for (let i = 1; i < brk.length; i++) {
      const a = brk[i - 1], b = brk[i];
      if (b - a < 1e-5) continue;
      if (a >= this.ur - 1e-6) range(0, 1, 7).slice(1).forEach((t) => out.push(lerp(a, b, Math.sin((t * Math.PI) / 2))));
      else range(a, b, Math.max(1, Math.round((b - a) * 8))).slice(1).forEach((u) => out.push(u));
    }
    return out;
  }
  /** Closed solid covering a span and chord window. Control surfaces are just a second window behind the hinge. */
  slab(u0: number, u1: number, c0: number, c1: number, nq = 11): Geo {
    const us = this.us(u0, u1), qs = range(Math.sqrt(c0), Math.sqrt(c1), c0 > 0 ? 4 : nq), S = this.side;
    const uv = (_u: number, _q: number, p: V3) => [p.z / 4, p.x / 4] as [number, number];
    const out = [
      grid((u, q, o) => this.pt(u, q, true, o), us, qs, { flip: S < 0, uv }),
      grid((u, q, o) => this.pt(u, q, false, o), us, qs, { flip: S > 0, uv }),
    ];
    const row = (c: number, up: boolean) => us.map((u) => this.at(u, c, up));
    if (c1 < 1) out.push(ribbon(row(c1, true), row(c1, false), V(0, 0, -1)));
    if (c0 > 0) out.push(ribbon(row(c0, true), row(c0, false), V(0, 0, 1)));
    for (const [u, d] of [[u0, -1], [u1, 1]] as const)
      out.push(ribbon(qs.map((q) => this.at(u, q * q, true)), qs.map((q) => this.at(u, q * q, false)), V(d * S, 0, 0)));
    return merge(out);
  }
  /** Decal that stays square to the aircraft: centred on span x and chord fraction c, w along the airflow, h along the span. rot: 0 reads from the tip side, see uv. */
  decal(x: number, c: number, w: number, h: number, up: boolean, off: number, rect: [number, number, number, number], mode: 'fin' | 'wing' = 'wing'): Geo {
    const s0 = this.sec(this.u(x)), zc = s0.z - c * s0.ch, [a, b, d, e] = rect;
    return grid((i, j, o) => {
      const X = clamp(x + (i - 0.5) * h, this.x0, this.x1 * 0.999), u = this.u(X), s = this.sec(u), z = zc + (0.5 - j) * w;
      this.pt(u, Math.sqrt(clamp((s.z - z) / s.ch, 0.0004, 0.9996)), up, o);
    }, range(0, 1, 10), range(0, 1, 10), {
      flip: (this.side < 0) === up, off,
      uv: (i, j) => {
        if (mode === 'fin') return [lerp(a, d, up ? 1 - j : j), lerp(b, e, i)];
        return [lerp(a, d, (this.side > 0) === up ? 1 - i : i), lerp(e, b, j)];
      },
    });
  }
  /** Skin patch for decals. uv runs 0..1 over the patch. */
  patch(u0: number, u1: number, c0: number, c1: number, up: boolean, off: number, rect: [number, number, number, number]): Geo {
    const us = range(u0, u1, 8), qs = range(Math.sqrt(c0), Math.sqrt(c1), 8);
    const [a, b, c, d] = rect;
    return grid((u, q, o) => this.pt(u, q, up, o), us, qs, {
      flip: (this.side < 0) === up, off,
      uv: (u, q) => {
        const U = (u - u0) / (u1 - u0), W = (q * q - c0) / (c1 - c0);
        return [lerp(a, c, this.side > 0 === up ? 1 - U : U), lerp(b, d, 1 - W)];
      },
    });
  }
}

// ---------------------------------------------------------------- primitives (long axis on Z)

/** Solid of revolution about Z from [z, r] points, creased where the profile turns sharply. */
export function revolve(prof: [number, number][], seg = 24, a0 = 0, a1 = Math.PI * 2, crease = 0.6): Geo {
  const nrm = prof.slice(1).map((p, i) => {
    const dz = p[0] - prof[i][0], dr = p[1] - prof[i][1], l = Math.hypot(dz, dr) || 1;
    return [dr / l, -dz / l]; // outward when profile runs toward -Z
  });
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const ends = [i, i + 1].map((k) => {
      const other = k === i ? nrm[i - 1] : nrm[i + 1], me = nrm[i];
      if (!other || other[0] * me[0] + other[1] * me[1] < Math.cos(crease)) return me;
      const x = me[0] + other[0], y = me[1] + other[1], l = Math.hypot(x, y);
      return [x / l, y / l];
    });
    const base = pos.length / 3;
    for (let j = 0; j <= seg; j++) {
      const a = a0 + ((a1 - a0) * j) / seg, c = Math.cos(a), s = Math.sin(a);
      for (let k = 0; k < 2; k++) {
        const [z, r] = prof[i + k], [nz, nr] = ends[k];
        pos.push(c * r, s * r, z);
        nor.push(c * nr, s * nr, nz);
        uv.push(z / 4, (j / seg) * 0.5);
      }
    }
    for (let j = 0; j < seg; j++) {
      const a = base + j * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  return make(pos, nor, uv, idx);
}
export const tube = (r: number, z0: number, z1: number, seg = 16, r2 = r) =>
  revolve([[z0, 0], [z0, r], [z1, r2], [z1, 0]], seg);
export const box = (w: number, h: number, d: number, p: V3 = V(), r: [number, number, number] = [0, 0, 0]): Geo =>
  new THREE.BoxGeometry(w, h, d).applyMatrix4(M(p, r));
export const ball = (r: number, p: V3 = V(), s: V3 = V(1, 1, 1), seg = 20): Geo =>
  new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).applyMatrix4(M(p, [0, 0, 0], s));
/** Round bar between two points. */
export function bar(a: V3, b: V3, r: number, seg = 10, r2 = r): Geo {
  const d = b.clone().sub(a), l = d.length();
  const g = tube(r, 0, l, seg, r2);
  // tube profile runs +Z here, so wind it the other way
  flip(g);
  return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()), V(1, 1, 1)));
}
/** Streamlined bar (struts): oval section, long side on Z. */
export function strut(a: V3, b: V3, ch: number, th: number): Geo {
  const d = b.clone().sub(a), l = d.length(), up = d.clone().normalize();
  const g = bar(V(), V(0, 0, l), 0.5, 12);
  const z = V(0, 0, 1).addScaledVector(up, -up.z).normalize(), x = V().crossVectors(up, z);
  const m = new THREE.Matrix4().makeBasis(x.multiplyScalar(th), z.multiplyScalar(ch), up);
  m.setPosition(a);
  if (m.determinant() < 0) flip(g);
  return g.applyMatrix4(m);
}
export function flip(g: Geo) {
  const i = g.index!.array as any;
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  const n = g.attributes.normal.array as Float32Array;
  for (let k = 0; k < n.length; k++) n[k] = -n[k];
  return g;
}
export const mirrorX = (g: Geo) => {
  const c = g.clone();
  for (const k of ['position', 'normal']) {
    const a = c.attributes[k].array as Float32Array;
    for (let i = 0; i < a.length; i += 3) a[i] = -a[i];
  }
  const i = c.index!.array as any;
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  return c;
};
export const merge = (g: Geo[]): Geo => (g.length === 1 ? g[0] : mergeGeometries(g, false)!);

/** how far a swing wing turns from spread to swept right back, radians: 17 to 72 degrees, like the F-111 and MiG-23 */
export const SWING = 0.96;
