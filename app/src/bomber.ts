// Bombers: a slow piston fortress, a high-flying eight-jet, and a fast swing-wing. Each has its own engine, bomb bay and gun upgrades.
import * as THREE from 'three';
import { V, M, Loft, Wing, ball, bar, box, cap, grid, lerp, range, revolve, smooth, strut, tube, type Sta, type V3, type WSta } from './geo';
import { LIVERIES, type Kit } from './materials';
import { DETAIL, Node, Pre, STORE_KG, barrel, controlWing, leg, nozzle, pod, propeller, pylon, rect, store, type Prop, type StoreKey, type Zone } from './parts';
import { buildGhost } from './ghost';
import { finishAircraft, type Aircraft, type Mate, type Moving, type Turret } from './modular';

export type BFrame = 'fortress' | 'strato' | 'dart' | 'facet' | 'wing';
/** Place in the number tables below. */
export const NTH: Record<BFrame, 0 | 1 | 2 | 3 | 4> = { fortress: 0, strato: 1, dart: 2, facet: 3, wing: 4 };
/** Built to stay off radar. */
export const ghostly = (s: { frame: BFrame }) => s.frame === 'facet' || s.frame === 'wing';
/** How many iron bombs go at a time. */
export const STRING: Record<BFrame, number> = { fortress: 4, strato: 6, dart: 4, facet: 2, wing: 4 };
export interface Bomber { kind: 'bomber'; frame: BFrame; livery: string; num: number; engine: 1 | 2 | 3; /** how many bombs the bay takes */ bay: 1 | 2 | 3; load: 'iron' | 'guided' | 'glide'; /** gun turrets */ guns: 0 | 1 | 2; /** points the laser */ pod: boolean; flares: boolean; fuel: number; mates?: Mate }
/** Most turrets each can have: the fast one has none, it runs away instead. */
export const GUNS: Record<BFrame, 0 | 1 | 2> = { fortress: 2, strato: 1, dart: 0, facet: 0, wing: 0 };
const ROWS: Record<BFrame, [number, number, number]> = { fortress: [1, 2, 3], strato: [2, 3, 4], dart: [2, 3, 4], facet: [1, 2, 3], wing: [2, 3, 4] }, LEVELS: Record<BFrame, number> = { fortress: 3, strato: 3, dart: 2, facet: 1, wing: 2 };
export const bombs = (s: Bomber) => ROWS[s.frame][s.bay - 1] * LEVELS[s.frame] * 2;

export function normaliseBomber(a: Bomber): Bomber {
  const s = { ...a }; s.guns = Math.min(s.guns, GUNS[s.frame]) as 0 | 1 | 2; if (s.load === 'guided') s.pod = true; s.fuel = [0.25, 0.5, 0.75].includes(s.fuel) ? s.fuel : 1; s.mates ??= s.frame === 'fortress' ? 'wingman' : 'ai'; if (ghostly(s)) s.guns = 0; return s;
}
export interface BomberStats { speed: number; slow: number; climb: number; empty: number; fuel: number; load: number; thrust: number; area: number; minutes: number; spot: number }
/** t, kN, m2, km/h. left is how many bombs are still aboard. */
export function bomberStats(a: Bomber, left = bombs(normaliseBomber(a))): BomberStats {
  const s = normaliseBomber(a), f = NTH[s.frame], e = s.engine - 1, b = s.bay - 1, empty = [11.5, 33, 26, 8.6, 25][f] + [0.7, 1.9, 1.3, 0.4, 1.1][f] * b + s.guns * 0.55 + (s.pod ? 0.19 : 0) + (s.flares ? 0.2 : 0) + [0.25, 1, 0.9, 0.2, 0.8][f] * e, fuel = [3.4, 17, 14.5, 4.6, 15][f], load = (left * STORE_KG[s.load]) / 1000, full = empty + fuel + load;
  const thrust = [60, 158, 205, 62, 132][f] * (1 + [0.15, 0.13, 0.12, 0.12, 0.12][f] * e), speed = [455, 950, 2080, 990, 960][f] * (1 + [0.09, 0.025, 0.07, 0.02, 0.02][f] * e) * (1 - 0.01 * b) * (1 - 0.015 * s.guns);
  return { speed, slow: f === 2 ? 1120 : speed, climb: [7, 16, 62, 34, 20][f] * (1 + 0.2 * e) * Math.sqrt([17.5, 56, 45, 14.6, 43][f] / full), empty, fuel: fuel * s.fuel, load, thrust, area: [78, 142, 112, 48, 150][f], minutes: ([26, 19, 8.5, 15, 25][f] / (1 + 0.1 * e)) * s.fuel, spot: [15, 18, 9, 2.4, 2.8][f] };
}

export function buildBomber(spec: Bomber, kit: Kit): Aircraft {
  if (ghostly(spec)) return buildGhost(normaliseBomber(spec), kit, ROWS[spec.frame][spec.bay - 1]);
  const s = normaliseBomber(spec) as Bomber & { frame: 'fortress' | 'strato' | 'dart' }, lv = LIVERIES[s.livery] ?? LIVERIES.drab, f = s.frame, e = s.engine, lite = DETAIL.lite;
  const nodes: Node[] = [], mk = (name: string, zone: Zone, ex: V3, pivot = V()) => { const n = new Node(name, zone, pivot, ex); nodes.push(n); return n; };
  const props: Prop[] = [], controls: Moving[] = [], gear: Moving[] = [], flames: Node[] = [], bay: Moving[] = [], swing: Moving[] = [], rack: Aircraft['rack'] = [], turrets: Turret[] = [], stores: StoreKey[] = [];
  const raw: Sta[] = f === 'fortress' ? [
    { z: 7.7, y: -0.12, w: 0.05, t: 0.05 }, { z: 7.52, y: -0.12, w: 0.36, t: 0.34 }, { z: 7.1, y: -0.1, w: 0.62, t: 0.58, b: 0.62 }, { z: 6.3, y: -0.06, w: 0.82, t: 0.74, b: 0.84 }, { z: 5.35, w: 0.93, t: 0.86, b: 0.98 }, { z: 4.62, w: 0.96, t: 1.3, b: 1.0 }, { z: 3.7, w: 0.97, t: 1.3, b: 1.0 },
    { z: 2.3, w: 0.97, t: 1.12, b: 1.0 }, { z: -1.2, w: 0.95, t: 1.05, b: 0.98 }, { z: -3.2, w: 0.84, t: 0.98, b: 0.86 }, { z: -5.8, w: 0.58, t: 0.84, b: 0.46 }, { z: -8.2, w: 0.42, t: 0.68, b: 0.08 }, { z: -9.4, w: 0.34, t: 0.52, b: 0.08 },
  ] : f === 'strato' ? [
    { z: 11, y: -0.3, w: 0.04, t: 0.04 }, { z: 10.8, y: -0.3, w: 0.36, t: 0.34 }, { z: 10.2, y: -0.22, w: 0.72, t: 0.62, b: 0.7 }, { z: 9.4, y: -0.1, w: 0.95, t: 0.86, b: 0.98, n: 2.3 }, { z: 8.5, w: 1.04, t: 1.32, b: 1.14, n: 2.6 }, { z: 7.2, w: 1.08, t: 1.36, b: 1.22, n: 3 },
    { z: -4.6, w: 1.08, t: 1.34, b: 1.22, n: 3 }, { z: -7.6, w: 0.86, t: 1.26, b: 0.72, n: 2.6 }, { z: -10.4, w: 0.48, t: 1.08, b: 0.02, n: 2.4 }, { z: -12.2, w: 0.24, t: 0.86, b: -0.22 },
  ] : [
    { z: 12.2, y: -0.34, w: 0.02, t: 0.02 }, { z: 11.6, y: -0.3, w: 0.17, t: 0.16 }, { z: 10.4, y: -0.18, w: 0.42, t: 0.38, b: 0.4 }, { z: 9.2, y: -0.06, w: 0.64, t: 0.6, b: 0.62 }, { z: 8.1, w: 0.78, t: 0.98, b: 0.76 }, { z: 6.8, w: 0.88, t: 1.02, b: 0.86, n: 2.3 },
    { z: 4.6, w: 0.96, t: 0.96, b: 0.95, n: 2.6 }, { z: -1, w: 1.0, t: 0.9, b: 0.95, n: 2.8 }, { z: -5, w: 0.86, t: 0.84, b: 0.78, n: 2.6 }, { z: -8.6, w: 0.5, t: 0.62, b: 0.42, n: 2.3 }, { z: -11.4, w: 0.12, t: 0.26, b: 0.04 },
  ];
  const body = new Loft(raw), zN = raw[0].z, zT = raw[raw.length - 1].z, step = (a: number, b: number, d = 0.16) => range(a, b, Math.max(2, Math.ceil((a - b) / d))), belly = (z: number) => { const q = body.at(z); return q.y - q.b; };
  const rows = ROWS[f][s.bay - 1], PITCH = s.load === 'guided' ? 2.5 : 2.0, kB = s.load === 'guided' && f !== 'fortress' ? 0.78 : 0.82, zA = { fortress: 2.9, strato: 4.1, dart: 5.4 }[f], zB = zA - rows * PITCH * (s.load === 'guided' ? 0.84 : 1), a1 = { fortress: 4.9, strato: 7.6, dart: 7.0 }[f], a2 = Math.min(zB - 0.4, { fortress: -3.6, strato: -5.6, dart: -5.2 }[f]);
  const nF = mk('Nose section', 'body', V(0, 0, 2.6)), nM = mk('Hold', 'cargo', V()), nA = mk('Tail section', 'body', V(0, 0, -2.6));

  // ------------------------------------------------------------ body, with the bomb bay cut out of the belly
  const glassTo = zN - 1.15;
  if (f === 'fortress') { // glazed nose with a bomb aimer's view
    nF.add('glass', ...body.skin(range(0, 1, 12).map((t) => zN - 1.15 * t ** 1.7), { na: 40 })); for (let i = 0; i < 8; i++) { const a = i / 8 + 0.0625, P = (z: number) => { const o = V(); body.p(z, a, o); return o; }; for (const [z0, z1] of [[zN - 0.02, zN - 0.3], [zN - 0.3, zN - 0.7], [zN - 0.7, glassTo]]) nF.s('dark', bar(P(z0), P(z1), 0.016, 5)); }
    for (const z of [zN - 0.32, zN - 0.72, glassTo]) { const R = range(0, 1, 28).map((a) => { const o = V(); body.p(z, a, o); return o; }); R.slice(1).forEach((p, i) => nF.s('dark', bar(R[i], p, 0.016, 5))); }
    nF.s('primerD', cap(body.ring(glassTo - 0.02, 36), V(0, 0, 1))); nF.s('seat', box(0.4, 0.1, 0.4, V(0, -0.52, glassTo + 0.15)), box(0.4, 0.5, 0.08, V(0, -0.28, glassTo + 0.02))); nF.s('suit', ball(0.19, V(0, -0.22, glassTo + 0.2), V(1, 1.3, 0.8))); nF.s('tan', ball(0.13, V(0, 0.1, glassTo + 0.24))); nF.s('steel', box(0.16, 0.2, 0.22, V(0, -0.34, zN - 0.42)), tube(0.05, 0.12, -0.1, 10).translate(0, -0.2, zN - 0.4));
    nF.add('paint', ...body.skin(step(glassTo, a1)));
  } else nF.add('paint', ...body.skin([...range(0, 1, 16).map((t) => zN - 1.2 * t ** 1.8), ...step(zN - 1.2, a1).slice(1)]));
  const shut = (n: Node, z: number, dir: 1 | -1) => { const q = { ...body.at(z) }, cy = q.y + (q.t - q.b) / 2; n.s('primer', cap(range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(z, a, o); return V(o.x * 0.985, (o.y - cy) * 0.985 + cy, o.z); }), V(0, 0, dir))); for (const x of [-1, 1]) n.s('primerD', box(0.06, (q.t + q.b) * 0.62, 0.05, V(x * q.w * 0.6, cy, z + dir * 0.02))); };
  shut(nF, a1, -1); shut(nM, a1, 1); shut(nM, a2, -1); shut(nA, a2, 1);
  const A0 = 0.645, A1 = 0.855;
  nM.add('paint', ...body.skin(step(a1, zA)), ...body.skin(step(zA, zB), { a0: A1 - 1, a1: A0, na: 42 }), ...body.skin(step(zB, a2)));
  { // liner, racks and bombs
    const zm = (zA + zB) / 2, L = zA - zB, h = V(); body.p(zm, A1, h); const hx = h.x * 0.97, top = { fortress: 0.62, strato: 0.5, dart: -0.02 }[f], y0 = Math.max(...[zA, zm, zB].map((z) => { const o = V(); body.p(z, A1, o); return o.y; })) + 0.03, mid = (top + y0) / 2;
    nM.s('primer', box(hx * 2, 0.03, L, V(0, top, zm)), box(0.03, top - y0, L, V(hx, mid, zm)), box(0.03, top - y0, L, V(-hx, mid, zm)), box(hx * 2, top - y0 + 0.3, 0.03, V(0, mid - 0.12, zA - 0.01)), box(hx * 2, top - y0 + 0.3, 0.03, V(0, mid - 0.12, zB + 0.01)));
    for (const r of range(0, rows, rows)) { const z = lerp(zA - 0.05, zB + 0.05, r / rows); for (const x of [0, hx * 0.96, -hx * 0.96]) nM.s('primerD', box(0.05, top - y0 + 0.1, 0.06, V(x, mid, z))); }
    const lv0 = LEVELS[f], gap = { fortress: 0.43, strato: 0.43, dart: 0.4 }[f], x0 = Math.min(hx * 0.52, 0.34), low = Math.min(...[zA, zB].map(belly)) + (f === 'dart' ? 0.52 : 0.54);
    for (let r = 0; r < rows; r++) for (let l = 0; l < lv0; l++) for (const sd of [1, -1]) { const z = zA - (zA - zB) * ((r + 0.5) / rows) + (s.load === 'iron' ? 0.06 : -0.08), n = nM.child('bomb', V(sd * x0, low + l * gap, z), 'cargo'); n.place(store(s.load), M(V(sd * x0, low + l * gap, z), [0, 0, 0], kB)); rack.push({ key: s.load, node: n, wing: false, out: false }); stores.push(s.load); nM.s('steel', box(0.05, 0.05, 0.3, V(sd * x0, low + l * gap + 0.03, z))); }
    for (const sd of [1, -1]) { const a = sd > 0 ? A1 : A0, hh = V(); body.p(zm, a, hh); const d = nM.child('Bay door', hh, 'cargo'), r = sd > 0 ? range(0.7505, A1 - 0.001, 8) : range(A0 + 0.001, 0.7495, 8); d.add('paint', grid(body.p, step(zA - 0.01, zB + 0.01), r, { uv: (z, q) => [z / 4, q] })); d.s('primer', grid(body.p, step(zA - 0.02, zB + 0.02), r, { off: 0.03, flip: true })); bay.push({ node: d, axis: V(0, 0, 1), kind: 'bay', side: sd }); }
  }
  nA.add('paint', ...body.skin(step(a2, zT))); if (f !== 'dart') nA.s('dark', cap(body.ring(zT, 30), V(0, 0, -1)));

  // ------------------------------------------------------------ windows
  const win = (n: Node, zP: number, zQ: number, a0: number, aB: number, skew = 0) => { for (const [p, q] of [[a0, aB], [0.5 - a0, 0.5 - aB]]) n.s('visor', grid((u, v, o) => body.p(lerp(zP, zQ, u) + skew * v, (lerp(p, q, v) + 1) % 1, o), range(0, 1, 8), range(0, 1, 8), { off: 0.006, flip: q < p })); };
  if (f === 'fortress') { win(nF, 5.2, 4.74, 0.172, 0.245, -0.02); win(nF, 5.02, 4.5, 0.1, 0.16, -0.12); win(nF, 4.44, 4.02, 0.11, 0.16); for (const z of [6.3, 5.75]) win(nF, z, z - 0.3, 0.02, 0.07); win(nA, -4.1, -4.75, 0.04, 0.12); win(nA, -4.2, -4.4, 0.16, 0.19); }
  else if (f === 'strato') { win(nF, 9.06, 8.66, 0.178, 0.245, -0.02); win(nF, 8.98, 8.5, 0.12, 0.168, -0.1); win(nF, 8.44, 8.14, 0.125, 0.168); nF.s('tan', ball(0.2, V(0.34, belly(9.5) + 0.1, 9.5), V(1, 0.8, 1.5)), ball(0.2, V(-0.34, belly(9.5) + 0.1, 9.5), V(1, 0.8, 1.5))); }
  else { win(nF, 8.86, 8.2, 0.16, 0.245, -0.06); win(nF, 8.7, 7.92, 0.09, 0.148, -0.16); for (const sd of [1, -1] as const) { const c = new Wing([{ x: 0.4, y: -0.16, z: 9.9, ch: 0.9, th: 0.07 }, { x: 1.35, y: -0.4, z: 9.3, ch: 0.42, th: 0.03 }], sd); nF.add('paint', c.slab(0, 1, 0, 1)); } }
  if (f !== 'fortress') nF.s('radome', ...body.skin(range(0, 1, 10).map((t) => zN - (f === 'dart' ? 1.6 : 0.9) * t ** 1.8), { off: 0.004 })); if (f === 'dart') nF.s('steel', bar(V(0, -0.34, zN - 0.05), V(0, -0.34, zN + 0.9), 0.02, 6, 0.008));

  // ------------------------------------------------------------ wings
  const P = (x: number, y: number, z: number, ch: number, th: number): WSta => ({ x, y, z, ch, th }), wings: Wing[] = [];
  const W = f === 'fortress' ? { st: [P(0.5, -0.5, 2.75, 4.1, 0.66), P(6, -0.16, 2.2, 3.0, 0.44), P(12, 0.28, 1.25, 1.35, 0.16)], round: 0.75, ur: 0.9, camber: 0.022 }
    : f === 'strato' ? { st: [P(0.6, 1.05, 5.0, 5.7, 0.74), P(5, 0.94, 1.7, 4.0, 0.46), P(14, 0.5, -4.5, 1.7, 0.15)], round: 0.2, ur: 0.985, camber: 0.014 }
    : { st: [P(2.45, 0.16, 0.6, 2.2, 0.3), P(3.3, 0.16, 0.93, 3.2, 0.36), P(11.6, 0.06, -1.9, 1.25, 0.1)], round: 0.25, ur: 0.975, camber: 0.012 };
  const G = [P(0.45, 0.2, 7.3, 11.0, 0.9), P(1.3, 0.2, 5.7, 9.2, 0.74), P(2.2, 0.19, 4.35, 7.8, 0.6), P(3.1, 0.17, 2.75, 6.0, 0.46), P(4.23, 0.16, 0.086, 3.1, 0.3)]; // the fast one's fixed glove, which its wings fold back into
  for (const sd of [1, -1] as const) {
    if (f === 'dart') { const g = new Wing(G, sd, { round: 0.02, ur: 0.995, camber: 0.004 }); mk(sd > 0 ? 'Left glove' : 'Right glove', 'body', V(sd * 1, 0, 0)).add('paint', g.slab(0, 1, 0, 1)); }
    const w = new Wing(W.st, sd, W), n = mk(sd > 0 ? 'Left wing' : 'Right wing', 'body', V(sd * 3, f === 'strato' ? 1 : 0.4, 0), f === 'dart' ? V(sd * 2.85, 0.16, -0.5) : V()); wings.push(w); n.flex = f === 'strato' ? sd : 0;
    controlWing(n, w, [{ u0: f === 'dart' ? 0.17 : 0.14, u1: 0.56, c: 0.75, name: 'flap' }, { u0: 0.6, u1: 0.93, c: 0.76, name: 'aileron' }], controls); if (f === 'dart') swing.push({ node: n, axis: V(0, 1, 0), kind: 'swing', side: sd });
    const dx = lerp(w.x0, w.x1, 0.74), dd = w.sec(0.74).ch * 0.6; for (const top of [true, false]) n.add('decal', w.decal(dx, 0.4, dd, dd, top, 0.008, rect(top && sd < 0 ? lv.num + s.num : lv.badge)));
    n.s(sd > 0 ? 'lampR' : 'lampG', ball(0.05, w.mid(0.985, 0.1), V(0.8, 0.6, 1.5), 12));
  }

  // ------------------------------------------------------------ engines
  if (f === 'fortress') for (const x of [3.05, 6.05]) for (const sd of [1, -1] as const) {
    const w = wings[sd > 0 ? 0 : 1], S = w.sec(w.u(x)), r = [0.6, 0.64, 0.5][e - 1], y = S.y + 0.02, zf = S.z + 1.65, zb = S.z - S.ch * (x < 4 ? 1.02 : 0.8), n = mk(`Engine ${sd > 0 ? 'L' : 'R'}${x}`, 'engine', V(sd * 0.7, -0.2, 2.6)), X = sd * x;
    const at = (z0: number, rr: number, q: Partial<Sta> = {}): Sta => ({ z: z0, x: X, y, w: rr, t: rr, ...q });
    if (e < 3) { // ring cowl over a nine-cylinder radial
      n.add('paint', revolve([[zf - 0.85, r * 1.0], [zf - 0.3, r * 1.03], [zf - 0.05, r * 0.95], [zf + 0.02, r * 0.86], [zf - 0.06, r * 0.78], [zf - 0.5, r * 0.8]].reverse() as [number, number][], 34, 0, 6.2832, 1.6).translate(X, y, 0)); n.s('dark', tube(r * 0.74, zf - 0.5, zf - 0.56, 24).translate(X, y, 0), revolve([[zf + 0.08, 0], [zf - 0.05, 0.19], [zf - 0.45, 0.22]], 18).translate(X, y, 0));
      for (let i = 0; i < 9; i++) { const m = M(V(X, y, zf - 0.28), [0, 0, (i / 9) * 6.2832]); n.s('dark', bar(V(0.16, 0, 0), V(r * 0.76, 0, 0), 0.085, 8).applyMatrix4(m)); if (!lite) for (let j = 0; j < 3; j++) n.s('alu', tube(0.11, 0.012, -0.012, 10).applyMatrix4(M(V(0.26 + j * 0.075, 0, 0), [0, Math.PI / 2, 0])).applyMatrix4(m)); }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; n.s('dark', box(0.02, 0.14, 0.16, V(X + Math.cos(a) * r * 1.0, y + Math.sin(a) * r * 1.0, zf - 0.92), [0, 0, a])); }
      const lf = new Loft([at(zf - 0.8, r * 0.95), at(S.z - 0.3, r * 0.86, { t: r * 0.6, b: r * 0.95 }), at(S.z - S.ch * 0.5, r * 0.7, { t: r * 0.34, b: r * 0.85 }), at(zb, 0.05, { y: y - 0.05 })]); n.add('paint', ...lf.skin(range(zf - 0.8, zb, 26), { na: 34 })); n.s('burnt', bar(V(X + sd * r * 0.7, y - r * 0.62, zf - 1.0), V(X + sd * r * 0.95, y - r * 0.78, zf - 1.5), 0.085, 12)); n.s('hole', bar(V(X + sd * r * 0.95, y - r * 0.78, zf - 1.501), V(X + sd * r * 0.955, y - r * 0.783, zf - 1.51), 0.07, 12));
    } else { const lf = new Loft([at(zf + 0.2, r * 0.62), at(zf - 0.4, r * 0.95, { b: r * 1.2 }), at(S.z, r, { b: r * 1.2, n: 2.4 }), at(S.z - S.ch * 0.5, r * 0.8, { t: r * 0.4, b: r }), at(zb, 0.05)]); n.add('paint', ...lf.skin(range(zf + 0.2, zb, 28), { na: 34 })); n.s('dark', cap(lf.ring(zf + 0.2, 26), V(0, 0, 1))); n.s('hot', bar(V(X + sd * r * 0.7, y, S.z + 0.5), V(X + sd * r * 1.4, y - 0.04, S.z + 0.05), 0.11, 14)); n.s('hole', bar(V(X + sd * r * 1.4, y - 0.04, S.z + 0.049), V(X + sd * r * 1.41, y - 0.04, S.z + 0.04), 0.095, 14)); }
    props.push(propeller(n, V(X, y, zf + (e === 3 ? 0.32 : 0.16)), { R: [1.36, 1.42, 1.4][e - 1], blades: [3, 4, 6][e - 1], style: e === 3 ? 'scimitar' : 'metal', hub: e === 3 ? 0.3 : 0.17, len: e === 3 ? 0.5 : 0.28, dir: sd, hubKey: e === 3 ? 'lgrey' : 'alu' }));
  } else if (f === 'strato') for (const x of [4.5, 8.8]) for (const sd of [1, -1] as const) { // Mk I single pods, Mk II pairs, Mk III four big fans
    const w = wings[sd > 0 ? 0 : 1], u = w.u(x), S = w.sec(u), big = e === 3, sc = big ? 1.2 : 1.12, p = pod(big ? 'turbofan' : 'turbojet', big ? 3 : 1), n = mk(`Engine ${sd > 0 ? 'L' : 'R'}${x}`, 'engine', V(sd * 1, -0.9, 2.2)), y = S.y - p.R * sc - (big ? 0.42 : 0.5), z = S.z + p.len * sc * 0.42; n.flex = 0;
    for (const dx of e === 2 ? [-0.44, 0.44] : [0]) { const at = V(sd * x + dx, y, z); n.place(p.pre, M(at, [0, 0, 0], sc)); const fl = n.child('flame', at); fl.place(p.flame, M(at, [0, 0, 0], sc)); flames.push(fl); }
    if (e === 2) n.add('paint', new Loft([{ z: z + 0.9, x: sd * x, y, w: 0.3, t: 0.1 }, { z: z + 0.5, x: sd * x, y, w: 0.34, t: 0.3 }, { z: z - 1.3, x: sd * x, y, w: 0.3, t: 0.16 }]).skin(range(z + 0.9, z - 1.3, 8), { na: 20 })[0]); n.add('paint', pylon(w.at(u, 0.16).add(V(0, 0.08, 0)), 0.62, 2.4));
  } else for (const sd of [1, -1] as const) { // two afterburners in a box under each glove
    const X = sd * 1.72, n = mk('Engine ' + (sd > 0 ? 'L' : 'R'), 'engine', V(sd * 0.9, -0.8, -1.2)), zi = 0.9, zb = -6.9, y = -0.42, box4 = new Loft([{ z: zi, x: X, y, w: 0.84, t: 0.4, b: 0.46, n: 5 }, { z: zi - 1.2, x: X, y, w: 0.88, t: 0.46, b: 0.5, n: 4.4 }, { z: -4.4, x: X, y, w: 0.93, t: 0.5, b: 0.5, n: 3.4 }, { z: zb, x: X, y: y + 0.06, w: 0.9, t: 0.46, b: 0.46, n: 2.8 }]), R = 0.41 + e * 0.015, nz = nozzle('afterburner', e, R);
    n.add('paint', ...box4.skin(step(zi, zb, 0.25), { na: 44 })); n.s('hole', cap(box4.ring(zi - 0.04, 40), V(0, 0, 1))); n.s('steel', box(0.06, 0.8, 0.5, V(X, y - 0.03, zi - 0.1))); for (const t of [0.36, -0.4]) n.s('steel', box(1.6, 0.04, 0.3, V(X, y + t, zi - 0.1))); n.s('dark', cap(box4.ring(zb, 40), V(0, 0, -1)));
    for (const dx of [-0.46, 0.46]) { const at = V(X + dx, y + 0.06, zb + 0.1); n.place(nz.core, M(at)); n.place(nz.pre, M(at)); const fl = n.child('flame', at); fl.place(nz.flame, M(at)); flames.push(fl); }
  }

  // ------------------------------------------------------------ tail
  {
    const T = { fortress: { c: 3.3, h: 3.05, z: -5.6, sw: 1.2, r: 0.85, ur: 0.78, sp: 4.7, ch: 2.2, sz: -6.5, sy: 0.3, ss: 0.5 }, strato: { c: 4.6, h: 4.3, z: -6.9, sw: 3.0, r: 0.2, ur: 0.97, sp: 5.3, ch: 2.9, sz: -8.6, sy: 0.62, ss: 3.0 }, dart: { c: 4.3, h: 3.7, z: -6.2, sw: 2.9, r: 0.2, ur: 0.97, sp: 3.5, ch: 2.6, sz: -8.4, sy: 1.75, ss: 2.3 } }[f];
    const y = body.skinY(T.z - T.c * 0.5, 0) - 0.08, n = mk('Fin', 'body', V(0, 1.8, -1.8)), fin = new Wing([P(-0.3, 0, 0.1, T.c, 0.24), P(0, 0, 0, T.c, 0.24), P(T.h, 0, -T.sw, T.c * (f === 'fortress' ? 0.58 : 0.42), 0.1)], 1, { round: T.r, ur: T.ur }), m = M(V(0, y, T.z), [0, 0, Math.PI / 2]), u = fin.u(0) + 0.05;
    n.add('paint', fin.slab(0, u, 0, 1).applyMatrix4(m), fin.slab(u, 0.93, 0, 0.68).applyMatrix4(m), fin.slab(0.93, 1, 0, 1).applyMatrix4(m)); const a = fin.mid(u, 0.68).applyMatrix4(m), b = fin.mid(0.93, 0.68).applyMatrix4(m), r = n.child('rudder', a); r.add('paint', fin.slab(u + 0.005, 0.925, 0.687, 1).applyMatrix4(m)); controls.push({ node: r, axis: b.sub(a).normalize(), kind: 'rudder', side: 1 });
    if (f === 'fortress') { const fl = new Wing([P(-0.12, 0, 4.6, 5.4, 0.2), P(0.5, 0, 2.2, 3.2, 0.2), P(1.5, 0, 0.3, 1.8, 0.16), P(T.h * 0.8, 0, -T.sw * 0.7, 1.0, 0.1)], 1, { round: 0 }); n.add('paint', fl.slab(0, 1, 0, 1, 7).applyMatrix4(M(V(0, Math.min(y, body.skinY(T.z + 2.5, 0)) - 0.04, T.z), [0, 0, Math.PI / 2]))); }
    else { const fl = new Wing([P(0, 0, 2.6, 3.2, 0.16), P(0.75, 0, -0.1, 1, 0.1)], 1, { round: 0 }); n.add('paint', fl.slab(0, 1, 0, 1, 6).applyMatrix4(M(V(0, Math.min(y, body.skinY(T.z + 1.6, 0)) - 0.03, T.z), [0, 0, Math.PI / 2]))); }
    const ds = f === 'fortress' ? 1.15 : 1.0; for (const t of [true, false]) n.add('decal', fin.decal(T.h * 0.5, 0.4, ds, ds, t, 0.009, rect((lv.fin ?? lv.num) + s.num), 'fin').applyMatrix4(m));
    for (const sd of [1, -1] as const) { const x0 = f === 'dart' ? 0 : 0.2, w = new Wing([P(x0, T.sy, T.sz, T.ch, 0.2), P(T.sp, T.sy + (f === 'strato' ? 0.15 : 0), T.sz - T.ss, T.ch * (f === 'fortress' ? 0.55 : 0.4), 0.07)], sd, { round: f === 'fortress' ? 0.75 : 0.25, ur: f === 'fortress' ? 0.85 : 0.97 }), q = mk('Stabiliser ' + sd, 'body', V(sd * 1.6, f === 'dart' ? 1.2 : 0.2, -2)); controlWing(q, w, [{ u0: 0.12, u1: 0.95, c: 0.66, name: 'elevator' }], controls); }
    if (f === 'dart') n.add('paint', ball(0.2, V(0, T.sy, T.sz - T.ch * 0.4), V(0.9, 0.9, 7), 18));
  }

  // ------------------------------------------------------------ guns
  const tur = (name: string, at: V3, rest: V3, r: number, mid: V3, min: number, o: { metal?: boolean; squash?: number; gun?: number } = {}) => {
    const n = mk(name, 'defence', at.clone().normalize().multiplyScalar(0.8), at), turn = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), rest), side = V(1, 0, 0).applyQuaternion(turn), up = V(0, 1, 0).applyQuaternion(turn), L = o.gun ?? 1.15;
    if (o.metal) n.add('paint', ball(r, at, V(1, 1, 1), 22)); else { n.add('glass', ball(r, at, V(1, o.squash ?? 1, 1), 24)); n.s('dark', ball(r * 0.6, at, V(1, 0.9, 1), 14)); for (let i = 0; i < 4; i++) { const R = range(0, 1, 14).map((t) => { const a = t * Math.PI * 2, b = (i / 4) * Math.PI; return V(Math.cos(a) * Math.cos(b) * r * 1.005, Math.sin(a) * r * 1.005 * (o.squash ?? 1), Math.cos(a) * Math.sin(b) * r * 1.005).add(at); }); if (!lite) R.slice(1).forEach((p, j) => n.s('dark', bar(R[j], p, 0.014, 5))); } }
    for (const q of [1, -1]) n.place(barrel(L, 0.034), new THREE.Matrix4().compose(at.clone().addScaledVector(side, q * 0.15).addScaledVector(up, 0.02).addScaledVector(rest, r * 0.45), turn, V(1, 1, 1))); turrets.push({ node: n, at: at.clone(), rest: rest.clone(), mid: mid.clone().normalize(), min, r: r + L * 0.7 });
  };
  const ring = (at: V3, r: number, n: Node, ax: 'y' | 'z' = 'y') => n.s('steel', revolve([[0.05, r * 1.04], [0.05, r * 1.16], [-0.06, r * 1.2]], 26, 0, 6.2832, 2).applyMatrix4(M(at, ax === 'y' ? [-Math.PI / 2, 0, 0] : [0, 0, 0])));
  if (f === 'fortress' && s.guns > 0) {
    const top = V(0, body.skinY(3.55, 0) + 0.14, 3.55); ring(top.clone().setY(top.y - 0.12), 0.42, nF); tur('Top turret', top, V(0, 0.12, 1).normalize(), 0.42, V(0, 1, 0.15), -0.02); tur('Tail guns', V(0, 0.2, zT - 0.02), V(0, 0, -1), 0.34, V(0, 0, -1), 0.45, { gun: 1 });
    if (s.guns > 1) { const bz = Math.min(zB - 0.75, -2.5), by = belly(bz) - 0.12; ring(V(0, by + 0.16, bz), 0.44, nA.items.length ? nA : nM); tur('Ball turret', V(0, by, bz), V(0, -0.1, -1).normalize(), 0.44, V(0, -1, 0), -0.05); tur('Chin turret', V(0, belly(6.35) - 0.06, 6.35), V(0, 0, 1), 0.32, V(0, -0.3, 1), 0.3, { metal: true, gun: 1 }); for (const sd of [1, -1]) { const z = -4.45, w = body.at(z).w; tur(sd > 0 ? 'Left waist gun' : 'Right waist gun', V(sd * (w + 0.02), 0.22, z), V(sd, 0, 0), 0.17, V(sd, 0, 0), 0.4, { metal: true, gun: 1 }); } }
  }
  if (f === 'strato' && s.guns > 0) tur('Tail guns', V(0, 0.52, zT - 0.02), V(0, 0, -1), 0.34, V(0, 0, -1), 0.4, { metal: true, gun: 1.1 });
  if (s.pod) { const z = { fortress: 5.5, strato: 8.4, dart: 7.4 }[f], x = { fortress: 0.55, strato: 0.62, dart: 0.46 }[f], y = body.skinY(z, x, false) + 0.04; mk('Aim pod', 'cargo', V(0.3, -0.7, 0.4)).place(store('pod'), M(V(x, y, z))); }

  // ------------------------------------------------------------ lettering
  for (const sd of [1, -1]) { const z = { fortress: -2.0, strato: 6.9, dart: 6.6 }[f]; nM.add('decal', body.decal(Math.min(z, a1 - 0.1), 1.25, { fortress: 0.02, strato: 0.06, dart: 0.03 }[f], 1.25, sd, rect(lv.badge), 0.01)); nF.add('decal', body.decal({ fortress: 4.35, strato: 8.2, dart: 7.8 }[f], 0.5, 0.035, 0.22, sd, rect('stencil'))); }

  // ------------------------------------------------------------ undercarriage
  const gn = (name: string, pivot: V3, axis: V3, p: Pre, sd = 1) => { const n = mk(name, 'gear', V(0, -1.3, 0), pivot); n.place(p, M()); gear.push({ node: n, axis, kind: 'gear', side: sd }); };
  let contact: [V3, V3];
  if (f === 'fortress') { // taildragger, mains fold up into the inner nacelles
    const x = 3.05, S = wings[0].sec(wings[0].u(x)), zM = S.z + 0.35, yT = S.y - 0.4, gy = -2.35, zW = -7.4, yW = belly(zW);
    for (const sd of [1, -1]) gn('Main gear', V(sd * x, yT, zM), V(1, 0, 0), leg({ top: V(sd * x, yT + 0.1, zM), axle: V(sd * x, gy + 0.56, zM + 0.1), r: 0.56, w: 0.36, door: sd as 1 | -1, heavy: 1.8 }), sd);
    gn('Tail wheel', V(0, yW, zW), V(1, 0, 0), leg({ top: V(0, yW + 0.15, zW + 0.15), axle: V(0, yW - 0.34, zW - 0.1), r: 0.2, w: 0.14, door: 0, heavy: 0.9 })); contact = [V(0, gy, zM + 0.1), V(0, yW - 0.54, zW - 0.1)];
  } else if (f === 'strato') { // two pairs in the belly and a little wheel near each wingtip
    const gy = -2.75; for (const [z, st] of [[6.0, true], [-5.0, false]] as const) for (const sd of [1, -1]) gn(st ? 'Nose gear' : 'Main gear', V(sd * 0.62, belly(z) + 0.1, z), V(st ? -1 : 1, 0, 0), leg({ top: V(sd * 0.62, belly(z) + 0.25, z), axle: V(sd * 0.72, gy + 0.46, z), r: 0.46, w: 0.26, twin: true, door: st ? (sd as 1 | -1) : 0, heavy: 1.5, steer: st }), sd);
    for (const sd of [1, -1]) { const w = wings[sd > 0 ? 0 : 1], q = w.mid(w.u(12.2), 0.45); gn('Outrigger', q.clone(), V(0, 0, -sd), leg({ top: q.clone(), axle: V(q.x, gy + 0.36, q.z), r: 0.24, w: 0.14, door: sd as 1 | -1, heavy: 0.9 }), sd); } contact = [V(0, gy, 6.0), V(0, gy, -5.0)];
  } else {
    const gy = -2.45, zNg = 7.5, zM = -2.9; gn('Nose gear', V(0, belly(zNg), zNg), V(-1, 0, 0), leg({ top: V(0, belly(zNg) + 0.2, zNg), axle: V(0, gy + 0.34, zNg - 0.1), r: 0.34, w: 0.18, twin: true, door: 1, light: true, steer: true, heavy: 1.4 }));
    for (const sd of [1, -1]) for (const dz of [0.46, -0.46]) gn('Main gear', V(sd * 0.72, -0.7, zM), V(1, 0, 0), leg({ top: V(sd * 0.72, -0.55, zM), axle: V(sd * 0.95, gy + 0.42, zM + dz), r: 0.42, w: 0.22, twin: true, door: dz > 0 ? (sd as 1 | -1) : 0, heavy: 1.5 }), sd); contact = [V(0, gy, zNg), V(0, gy, zM)];
  }

  const paint = kit.paint(lv, zN, zT, 1.05), eye = { fortress: V(0.32, 0.98, 4.5), strato: V(0.36, 1.0, 8.5), dart: V(0.3, 0.72, 7.9) }[f];
  void strut; void smooth; void PITCH;
  return finishAircraft(nodes, paint, kit, false, { props, controls, gear, swing, nozzles: [], bay, flames, contact, fixedGear: false, smoke: [], dropped: 0, stores, wingKg: 0, rack, muzzles: [], headroom: 1, swivel: [], lift: [], fold: [], hook: [], probe: [], eye, tip: null, turrets });
}
