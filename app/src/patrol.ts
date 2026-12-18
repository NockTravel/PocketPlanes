// Planes that look rather than fight: a folding-wing carrier twin that takes cargo, a radar dish or a sub-hunting kit, a very fast high flyer and a glider-winged one.
import * as THREE from 'three';
import { V, M, Loft, Wing, ball, bar, box, cap, grid, lerp, range, revolve, tube, type Sta, type V3, type WSta } from './geo';
import { LIVERIES, type Kit } from './materials';
import { DETAIL, Node, controlWing, leg, nozzle, pod, propeller, pylon, rect, store, type Pre, type Prop, type StoreKey, type Zone } from './parts';
import { finishAircraft, type Aircraft, type Mate, type Moving } from './modular';

export type PFrame = 'deck' | 'needle' | 'soar';
export type Role = 'cargo' | 'radar' | 'sub' | 'camera';
export interface Patrol { kind: 'patrol'; frame: PFrame; livery: string; num: number; engine: 1 | 2 | 3; /** what it is fitted out for, and how big that kit is */ role: Role; kit: 1 | 2 | 3; ops: 'runway' | 'carrier'; probe: boolean; flares: boolean; jammer: boolean; fuel: number; mates?: Mate }
const NTH = { deck: 0, needle: 1, soar: 2 } as const;
export const TORPS = [2, 4, 6] as const;
export function normalisePatrol(a: Patrol): Patrol {
  const s = { ...a }; if (s.frame !== 'deck') { s.role = 'camera'; s.ops = 'runway'; } else if (s.role === 'camera') s.role = 'cargo';
  s.fuel = [0.25, 0.5, 0.75].includes(s.fuel) ? s.fuel : 1; s.mates ??= s.role === 'radar' ? 'fleet' : 'none'; if (s.frame !== 'deck' && s.mates === 'fleet') s.mates = 'ai'; return s;
}
export interface PatrolStats { speed: number; climb: number; empty: number; fuel: number; load: number; thrust: number; area: number; minutes: number; spot: number; /** how far its sensors reach, km */ see: number }
/** t, kN, m2, km/h. left is how many torpedoes are still aboard. */
export function patrolStats(a: Patrol, left?: number): PatrolStats {
  const s = normalisePatrol(a), f = NTH[s.frame], e = s.engine - 1, k = s.kit - 1, fan = f === 0 && e === 2, empty = [7.9, 14.5, 6.1][f] + [0.2, 0.7, 0.25][f] * e + { cargo: 0.15, radar: 0.9 + 0.2 * k, sub: 0.6 + 0.1 * k, camera: 0.15 + 0.15 * k }[s.role] + (s.flares ? 0.1 : 0) + (s.jammer ? 0.15 : 0), load = s.role === 'cargo' ? 0.7 + 0.45 * k : s.role === 'sub' ? (left ?? TORPS[k]) * 0.23 : 0;
  return { speed: ([510, 3500, 740][f] + [35, 1400, 25][f] * e + (fan ? 170 : 0)) * (s.role === 'radar' ? 0.94 : 1), climb: [12, 150, 26][f] * (1 + [0.15, 0.3, 0.15][f] * e), empty, fuel: [2.3, 15.5, 4.2][f] * s.fuel, load, thrust: [62, 235, 46][f] * (1 + [0.1, 1.05, 0.1][f] * e), area: [78, 92, 66][f], minutes: [34, 13, 60][f] * s.fuel * (1 - 0.05 * e), spot: [14, 5.6 - 0.9 * e, 9][f] * (s.jammer ? 0.75 : 1), see: s.role === 'radar' ? 24 + 5 * k : s.role === 'sub' ? 9 + 2 * k : s.role === 'camera' ? (f === 2 ? 6.5 + 2 * k : 4.5 + 1.5 * k) : 4 };
}

export function buildPatrol(spec: Patrol, kit: Kit): Aircraft {
  const s = normalisePatrol(spec), lv = LIVERIES[s.livery] ?? LIVERIES.grey, f = s.frame, e = s.engine, k = s.kit, lite = DETAIL.lite, deck = f === 'deck', needle = f === 'needle', naval = s.ops === 'carrier';
  const nodes: Node[] = [], mk = (name: string, zone: Zone, ex: V3, pivot = V()) => { const n = new Node(name, zone, pivot, ex); nodes.push(n); return n; };
  const props: Prop[] = [], controls: Moving[] = [], gear: Moving[] = [], flames: Node[] = [], fold: Moving[] = [], hook: Moving[] = [], probe: Moving[] = [], rack: Aircraft['rack'] = [], stores: StoreKey[] = []; let tip: V3 | null = null, dish: Node | undefined;
  const P = (x: number, y: number, z: number, ch: number, th: number): WSta => ({ x, y, z, ch, th }), step = (a: number, b: number, d = 0.16) => range(a, b, Math.max(2, Math.ceil((a - b) / d)));
  const raw: Sta[] = deck ? [
    { z: 6.35, y: -0.2, w: 0.04, t: 0.04 }, { z: 6.15, y: -0.2, w: 0.34, t: 0.32 }, { z: 5.5, y: -0.1, w: 0.68, t: 0.62, b: 0.66 }, { z: 4.75, w: 0.86, t: 0.9, b: 0.86, n: 2.2 }, { z: 4.0, w: 0.94, t: 1.14, b: 0.94, n: 2.4 }, { z: 3.0, w: 0.96, t: 1.12, b: 0.96, n: 2.6 },
    { z: -2.4, w: 0.96, t: 1.1, b: 0.96, n: 2.6 }, { z: -4.6, y: 0.2, w: 0.82, t: 0.88, b: 0.78, n: 2.4 }, { z: -7.0, y: 0.5, w: 0.42, t: 0.5, b: 0.36 }, { z: -7.6, y: 0.56, w: 0.2, t: 0.24, b: 0.16 },
  ] : needle ? [
    { z: 11.2, y: 0.02, w: 0.03, t: 0.02, f: 1 }, { z: 10.2, y: 0.0, w: 0.4, t: 0.2, b: 0.2, f: 1 }, { z: 8.2, w: 0.82, t: 0.46, b: 0.32, f: 1 }, { z: 6.9, w: 1.0, t: 0.82, b: 0.4, f: 1 }, { z: 5.4, w: 1.1, t: 0.74, b: 0.46, f: 1 }, { z: 2.6, w: 1.16, t: 0.6, b: 0.5, f: 1 },
    { z: -3, w: 1.1, t: 0.56, b: 0.5, f: 0.8 }, { z: -7, w: 0.7, t: 0.44, b: 0.36, f: 0.6 }, { z: -9.6, y: 0.04, w: 0.1, t: 0.1, f: 0.4 },
  ] : [
    { z: 6.1, y: -0.12, w: 0.03, t: 0.03 }, { z: 5.8, y: -0.12, w: 0.22, t: 0.2 }, { z: 4.9, y: -0.05, w: 0.46, t: 0.42, b: 0.44 }, { z: 3.9, w: 0.58, t: 0.64, b: 0.56 }, { z: 3.0, w: 0.64, t: 0.72, b: 0.62 }, { z: 1.4, w: 0.7, t: 0.68, b: 0.66 },
    { z: -1.6, w: 0.7, t: 0.62, b: 0.64 }, { z: -4.4, w: 0.5, t: 0.5, b: 0.44 }, { z: -6.2, y: 0.06, w: 0.36, t: 0.36, b: 0.34 },
  ];
  const body = new Loft(raw), zN = raw[0].z, zT = raw[raw.length - 1].z, belly = (z: number) => { const q = body.at(z); return q.y - q.b; }, c1 = deck ? 2.9 : needle ? 5.2 : 2.4, c2 = deck ? -2.6 : needle ? -3.6 : -2.2;
  const nF = mk('Nose section', 'body', V(0, 0, 2.2)), nM = mk('Hold', 'cargo', V()), nA = mk('Tail section', 'body', V(0, 0, -2.2));
  nF.add('paint', ...body.skin([...range(0, 1, 16).map((t) => zN - 1.2 * t ** 1.8), ...step(zN - 1.2, c1).slice(1)])); nM.add('paint', ...body.skin(step(c1, c2))); nA.add('paint', ...body.skin(step(c2, zT)));
  for (const [n, z, d] of [[nF, c1, -1], [nM, c1, 1], [nM, c2, -1], [nA, c2, 1]] as const) n.s('primer', cap(range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(z, a, o); return o.multiply(V(0.985, 0.985, 1)); }), V(0, 0, d)));
  nA.s('dark', cap(body.ring(zT, 30), V(0, 0, -1))); nF.s(needle ? 'steel' : 'radome', ...body.skin(range(0, 1, 10).map((t) => zN - (deck ? 1.0 : 0.6) * t ** 1.8), { off: 0.004 })); if (!deck) nF.s('steel', bar(V(0, raw[0].y ?? 0, zN - 0.05), V(0, raw[0].y ?? 0, zN + (needle ? 1.0 : 0.5)), 0.022, 6, 0.008));
  const win = (zP: number, zQ: number, a0: number, aB: number, skew = 0) => { for (const [p, q] of [[a0, aB], [0.5 - a0, 0.5 - aB]]) nF.s('visor', grid((u, v, o) => body.p(lerp(zP, zQ, u) + skew * v, (lerp(p, q, v) + 1) % 1, o), range(0, 1, 8), range(0, 1, 8), { off: 0.008, flip: q < p })); };
  if (deck) { win(4.72, 4.24, 0.172, 0.245, -0.02); win(4.62, 4.06, 0.105, 0.162, -0.12); win(3.98, 3.62, 0.11, 0.162); if (s.role !== 'cargo') { win(2.6 + 0.9, 3.2, 0.03, 0.08); } }
  else if (needle) { win(7.72, 7.2, 0.17, 0.245, -0.05); win(7.6, 6.9, 0.1, 0.158, -0.14); win(6.3, 5.86, 0.11, 0.18, -0.05); }
  else { win(4.5, 4.02, 0.165, 0.247, -0.04); win(4.36, 3.3, 0.07, 0.155, -0.12); win(3.96, 3.2, 0.165, 0.247); }

  // ------------------------------------------------------------ wings
  const W = deck ? { st: [P(0.35, 1.0, 1.35, 2.75, 0.4), P(4, 1.06, 1.2, 2.5, 0.34), P(8.7, 1.2, 0.75, 1.5, 0.16)], round: 0.3, ur: 0.97, camber: 0.02 } : needle ? { st: [P(0.55, 0.02, 2.0, 9.6, 0.36), P(2.9, 0.02, -1.85, 5.5, 0.26), P(5.7, 0.02, -6.35, 1.15, 0.06)], round: 0.5, ur: 0.95 } : { st: [P(0.5, 0.06, 1.35, 2.5, 0.36), P(6, 0.0, 0.95, 1.9, 0.24), P(13.2, 0.2, 0.2, 0.85, 0.08)], round: 0.4, ur: 0.985, camber: 0.026 };
  const wings: Wing[] = [], foldX = 4.15;
  for (const sd of [1, -1] as const) {
    const w = new Wing(W.st, sd, W), n = mk(sd > 0 ? 'Left wing' : 'Right wing', 'aero', V(sd * 2.4, 0.5, 0)); wings.push(w); if (f === 'soar') n.flex = sd; let out: Node | null = null;
    if (naval) { const u = w.u(foldX), h = w.at(u, 0.4, true); out = n.child('Folding panel', h, 'aero'); fold.push({ node: out, axis: V(0, 0, 1), kind: 'fold', side: sd }); for (const c of [0.14, 0.3, 0.46, 0.62]) { const q = w.at(u, c, true); n.s('steel', bar(q.clone().add(V(0, -0.02, 0.07)), q.clone().add(V(0, -0.02, -0.07)), 0.035, 8)); } }
    const cuts = needle ? [{ u0: 0.06, u1: 0.38, c: 0.9, name: 'elevator' }, { u0: 0.62, u1: 0.92, c: 0.74, name: 'aileron' }] : [{ u0: 0.12, u1: deck ? 0.42 : 0.5, c: 0.74, name: 'flap' }, { u0: deck ? 0.52 : 0.58, u1: 0.93, c: 0.76, name: 'aileron' }]; controlWing(n, w, cuts, controls, out ? { u: w.u(foldX), node: out } : undefined);
    const to = out ?? n, dx = deck ? 6.2 : needle ? 4.35 : 8.6, dd = needle ? 0.7 : w.sec(w.u(dx)).ch * 0.62; for (const top of [true, false]) to.add('decal', w.decal(dx, needle ? 0.55 : 0.42, dd, dd, top, 0.008, rect(top && sd < 0 ? lv.num + s.num : lv.badge))); to.s(sd > 0 ? 'lampR' : 'lampG', ball(0.05, w.mid(0.985, 0.12), V(0.8, 0.6, 1.5), 12));
  }

  // ------------------------------------------------------------ engines
  for (const sd of [1, -1] as const) {
    const w = wings[sd > 0 ? 0 : 1];
    if (deck && e < 3) { // turboprops, with the wheels folding up behind them
      const x = 2.8, X = sd * x, S = w.sec(w.u(x)), y = S.y - 0.2, zf = S.z + 1.5, zb = S.z - S.ch - 0.5, n = mk(`Engine ${sd > 0 ? 'L' : 'R'}`, 'engine', V(sd * 0.5, -0.3, 2.2)), at = (z: number, r: number, q: Partial<Sta> = {}): Sta => ({ z, x: X, y, w: r, t: r, ...q }), lf = new Loft([at(zf, 0.3), at(zf - 0.5, 0.42, { b: 0.56 }), at(S.z, 0.46, { b: 0.62, n: 2.6 }), at(S.z - S.ch * 0.6, 0.42, { t: 0.24, b: 0.6, n: 2.6 }), at(zb, 0.16, { y: y - 0.06 })]);
      n.add('paint', ...lf.skin(range(zf, zb, 28), { na: 34 })); n.s('dark', cap(lf.ring(zf, 26), V(0, 0, 1))); n.s('hole', box(0.36, 0.2, 0.06, V(X, y - 0.46, zf - 0.28))); n.s('steel', box(0.42, 0.26, 0.05, V(X, y - 0.46, zf - 0.31))); n.s('hot', bar(V(X + sd * 0.3, y + 0.05, S.z - 0.3), V(X + sd * 0.58, y, S.z - 0.7), 0.12, 14)); n.s('hole', bar(V(X + sd * 0.58, y, S.z - 0.701), V(X + sd * 0.585, y, S.z - 0.71), 0.1, 14));
      props.push(propeller(n, V(X, y, zf + 0.22), { R: 1.62, blades: e === 1 ? 4 : 8, style: e === 1 ? 'metal' : 'scimitar', hub: 0.3, len: 0.5, dir: sd, hubKey: 'lgrey' }));
    } else if (deck) { // fat quiet fans under the wing
      const x = 2.55, S = w.sec(w.u(x)), p = pod('turbofan', 3), n = mk(`Engine ${sd > 0 ? 'L' : 'R'}`, 'engine', V(sd * 0.6, -0.7, 1.6)), at = V(sd * x, S.y - p.R - 0.34, S.z + 0.35); n.place(p.pre, M(at)); const fl = n.child('flame', at); fl.place(p.flame, M(at)); flames.push(fl); n.add('paint', pylon(w.at(w.u(x), 0.2).add(V(0, 0.06, 0)), 0.5, 1.7));
    } else if (needle) { // spiked nacelles half way out each wing
      const X = sd * 2.9, y = 0.04, zi = 1.0, zb = -6.9, r = 0.6, n = mk(`Engine ${sd > 0 ? 'L' : 'R'}`, 'engine', V(sd * 0.9, 0.5, 0)), nz = nozzle('afterburner', e, 0.5 + e * 0.015), lf = new Loft([{ z: zi, x: X, y, w: r * 0.86, t: r * 0.86 }, { z: zi - 1.4, x: X, y, w: r, t: r }, { z: -4.2, x: X, y, w: r * 1.03, t: r * 1.03 }, { z: zb, x: X, y, w: 0.54 + e * 0.015, t: 0.54 + e * 0.015 }]);
      n.add('paint', ...lf.skin(step(zi, zb, 0.25), { na: 44 })); n.s('hole', cap(lf.ring(zi - 0.3, 34), V(0, 0, 1))); n.fade('black', 'duct', zi - 0.3, zi, revolve([[zi - 0.3, r * 0.84], [zi, r * 0.85]], 36).translate(X, y, 0)); n.s('dark', revolve([[zi + 1.25, 0], [zi + 1.2, 0.02], [zi + 0.1, r * 0.46], [zi - 0.32, r * 0.5]], 30).translate(X, y, 0)); n.s('chrome', revolve([[zi - 0.02, r * 0.84], [zi + 0.02, r * 0.86], [zi - 0.05, r * 0.885]], 40).translate(X, y, 0)); n.s('dark', cap(lf.ring(zb, 34), V(0, 0, -1)));
      const at = V(X, y, zb + 0.08); n.place(nz.core, M(at)); n.place(nz.pre, M(at)); const fl = n.child('flame', at); fl.place(nz.flame, M(at)); flames.push(fl);
    } else { // scoops either side of one jet
      const n = mk(`Intake ${sd > 0 ? 'L' : 'R'}`, 'engine', V(sd * 0.7, 0.1, 0.6)), zi = 2.2, lf = new Loft([{ z: zi, x: sd * 0.74, y: 0.02, w: 0.27, t: 0.36, n: 2.6 }, { z: zi - 1.0, x: sd * 0.72, y: 0.02, w: 0.3, t: 0.4, n: 2.6 }, { z: -2.0, x: sd * 0.5, y: 0.02, w: 0.3, t: 0.42 }, { z: -4.2, x: sd * 0.25, y: 0.02, w: 0.22, t: 0.3 }]); n.add('paint', ...lf.skin(step(zi, -4.2, 0.25), { na: 30 })); n.s('hole', cap(lf.ring(zi - 0.06, 28), V(0, 0, 1))); n.s('steel', box(0.04, 0.7, 0.4, V(sd * 0.69, 0.02, zi + 0.02)));
    }
  }
  if (f === 'soar') { const n = mk('Engine', 'engine', V(0, 0.2, -1.6)), nz = nozzle('turbojet', e, 0.3), at = V(0, 0.06, zT + 0.06); n.place(nz.core, M(at)); n.place(nz.pre, M(at)); const fl = n.child('flame', at); fl.place(nz.flame, M(at)); flames.push(fl); }

  // ------------------------------------------------------------ tail
  const upright = (n: Node, x: number, y: number, z: number, h: number, ch: number, sw: number, o: { lean?: number; down?: number; rud?: boolean; num?: boolean; taper?: number } = {}) => {
    const w = new Wing([P(-(o.down ?? 0.1), 0, 0, ch, 0.17), P(0, 0, 0, ch, 0.17), P(h, 0, -sw, ch * (o.taper ?? 0.55), 0.07)], 1, { round: 0.25, ur: 0.96 }), m = M(V(x, y, z), [0, 0, Math.PI / 2 + (o.lean ?? 0)]);
    if (o.rud === false) { n.add('paint', w.slab(0, 1, 0, 1).applyMatrix4(m)); return; } n.add('paint', w.slab(0, 1, 0, 0.68).applyMatrix4(m)); const a = w.mid(0, 0.68).applyMatrix4(m), b = w.mid(0.95, 0.68).applyMatrix4(m), r = n.child('rudder', a); r.add('paint', w.slab(0.004, 0.996, 0.69, 1).applyMatrix4(m)); controls.push({ node: r, axis: b.sub(a).normalize(), kind: 'rudder', side: Math.sign(x) || 1 });
    if (o.num) for (const t of [true, false]) n.add('decal', w.decal(h * 0.48, 0.34, ch * 0.5, ch * 0.5, t, 0.009, rect((lv.fin ?? lv.num) + s.num), 'fin').applyMatrix4(m));
  };
  if (deck) { // four fins: nothing tall enough to hit the hangar roof
    const y = 0.86, z = -5.5; for (const sd of [1, -1] as const) { const w = new Wing([P(0.1, y, z, 1.9, 0.2), P(3.75, y + 0.24, z - 0.35, 1.35, 0.13)], sd, { round: 0 }), n = mk('Tailplane ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 1.2, 0.4, -1.6)); controlWing(n, w, [{ u0: 0.12, u1: 0.95, c: 0.68, name: 'elevator' }], controls); upright(n, sd * 3.75, y + 0.24, z + 0.1, 1.3, 1.75, 0.35, { down: 1.05, num: true, taper: 0.7 }); upright(n, sd * 1.35, y + 0.1, z, 1.15, 1.55, 0.35, { rud: false, taper: 0.7 }); }
  } else if (needle) for (const sd of [1, -1] as const) { const n = mk(sd > 0 ? 'Left fin' : 'Right fin', 'aero', V(sd * 0.5, 1.2, -0.8)); upright(n, sd * 2.9, 0.56, -4.1, 2.0, 2.9, 1.5, { lean: sd * 0.26, num: true, taper: 0.5 }); }
  else { const n = mk('Fin', 'aero', V(0, 1.4, -1.2)); upright(n, 0, body.skinY(-4.2, 0) - 0.06, -3.9, 2.0, 1.9, 0.85, { num: true, taper: 0.6 }); for (const sd of [1, -1] as const) { const w = new Wing([P(0.05, 0.42, -4.7, 1.35, 0.14), P(2.7, 0.46, -5.0, 0.8, 0.06)], sd, { round: 0.3 }), t = mk('Tailplane ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 1, 0.5, -1.4)); controlWing(t, w, [{ u0: 0.1, u1: 0.94, c: 0.66, name: 'elevator' }], controls); } }

  // ------------------------------------------------------------ what it is fitted out for
  const lens = (n: Node, x: number, y: number, z: number, r: number) => { n.s('steel', revolve([[0.03, r * 1.25], [0.03, r], [0, r]], 22, 0, 6.2832, 2).applyMatrix4(M(V(x, y, z), [Math.PI / 2, 0, 0]))); n.s('lens', ball(r, V(x, y + r * 0.35, z), V(1, 0.5, 1), 18)); };
  if (s.role === 'radar') { // the dish turns on its stand
    const R = [1.95, 2.2, 2.45][k - 1], z = -0.9, y = body.skinY(z, 0) + 1.05, n = mk('Dish stand', 'cargo', V(0, 1.0, 0)); for (const dz of [0.55, -0.55]) for (const sd of [1, -1]) n.s('lgrey', bar(V(sd * 0.5, body.skinY(z + dz, 0.5) - 0.05, z + dz * 1.4), V(sd * 0.14, y - 0.1, z + dz * 0.3), 0.055, 10)); n.s('dark', tube(0.24, 0.2, -0.3, 18).applyMatrix4(M(V(0, y, z), [-Math.PI / 2, 0, 0])));
    dish = mk('Radar dish', 'radar', V(0, 2.1, 0), V(0, y + 0.18, z)); const prof = range(0, 1, 12).map((t) => { const a = -Math.PI / 2 + Math.PI * t; return [Math.sin(a) * 0.25, Math.max(0, Math.cos(a)) ** 0.55 * R] as [number, number]; }).reverse(), at = M(V(0, y + 0.18, z), [-Math.PI / 2, 0, 0]); dish.s('radome', revolve(prof, 44).applyMatrix4(at)); dish.s('white', grid((u, v, o) => o.set(lerp(-0.16, 0.16, v), y + 0.18 + Math.max(0.02, 0.252 * Math.sqrt(Math.max(0, 1 - Math.abs(lerp(-0.9, 0.9, u)) ** 3.4))), z + lerp(-0.9, 0.9, u) * R), range(0, 1, 14), [0, 1], { flip: false }));
  } else if (s.role === 'sub') { // tail boom that feels for metal, tubes of sonar buoys, and torpedoes
    const n = mk('Sensor boom', 'radar', V(0, 0, -1.6)); n.add('paint', ...new Loft([{ z: zT + 0.5, y: 0.56, w: 0.2, t: 0.2 }, { z: zT - 1.9, y: 0.56, w: 0.1, t: 0.1 }]).skin(range(zT + 0.5, zT - 1.9, 6), { na: 20 })); n.s('orange', tube(0.12, zT - 1.85, zT - 2.5, 18).translate(0, 0.56, 0), ball(0.12, V(0, 0.56, zT - 2.5), V(1, 1, 1.5), 16));
    const y = belly(-3) + 0.14; for (let i = 0; i < 4 + k * 2; i++) for (let j = 0; j < 4; j++) { const x = (j - 1.5) * 0.26, z = -2.0 - i * 0.24, yy = body.skinY(z, Math.abs(x), false) - 0.008; nM.s('hole', tube(0.085, 0.004, -0.004, 12).applyMatrix4(M(V(x, yy, z), [Math.PI / 2, 0, 0]))); } void y;
    const spots: [number, number][] = [[0.42, 1.5], [0.42, -0.9], [1.72, 0.2]]; for (const [x, z] of spots.slice(0, k)) for (const sd of [1, -1]) { const wing = x > 1, at = V(sd * x, wing ? 0.36 : body.skinY(z, x, false) - 0.2, z), b = nM.child('torpedo', at, 'cargo'); b.place(store('torp'), M(at)); rack.push({ key: 'torp', node: b, wing, out: true }); stores.push('torp'); if (wing) nM.add('paint', pylon(wings[sd > 0 ? 0 : 1].at(wings[0].u(x), 0.3).add(V(0, 0.05, 0)), 0.5, 1.5)); else nM.s('steel', box(0.06, 0.14, 0.7, V(sd * x, at.y + 0.2, z))); }
    nF.s('lens', ball(0.22, V(0, belly(4.9) - 0.04, 4.9), V(1, 1, 1), 18)); nF.s('dark', tube(0.23, 0.05, -0.05, 20).applyMatrix4(M(V(0, belly(4.9) + 0.04, 4.9), [Math.PI / 2, 0, 0])));
  } else if (s.role === 'cargo') { // a big door in the side, and a belly pannier on the larger kits
    for (const sd of [1, -1]) { const a = sd > 0 ? [0.9, 1.07] : [0.6, 0.43]; nM.s('dark', grid((u, v, o) => body.p(lerp(1.9, 0.5, u), (lerp(a[0], a[1], v) + 1) % 1, o), [0, 0.02], range(0, 1, 8), { off: 0.006, flip: sd < 0 }), grid((u, v, o) => body.p(lerp(1.9, 0.5, u), (lerp(a[0], a[1], v) + 1) % 1, o), [0.98, 1], range(0, 1, 8), { off: 0.006, flip: sd < 0 })); for (const z of [2.6, 0.1, -0.6, -1.3, -2.0]) nM.s('visor', grid((u, v, o) => body.p(z - u * 0.3, (sd > 0 ? lerp(0.03, 0.075, v) : lerp(0.47, 0.425, v)), o), range(0, 1, 3), range(0, 1, 4), { off: 0.008, flip: sd < 0 })); }
    if (k > 1) { const n = mk('Pannier', 'cargo', V(0, -0.9, 0)), L = k === 3 ? 2.6 : 1.8, y = belly(0); n.add('paint', ...new Loft([{ z: L + 0.6, y: y + 0.1, w: 0.2, t: 0.05 }, { z: L, y, w: 0.62, t: 0.2, b: 0.28, n: 3.4 }, { z: -L, y, w: 0.62, t: 0.2, b: 0.28, n: 3.4 }, { z: -L - 1, y: y + 0.12, w: 0.2, t: 0.05 }]).skin(range(L + 0.6, -L - 1, 18), { na: 32 })); }
  } else { // cameras in the belly, and long noses or pods of sensors
    const n = mk('Cameras', 'cargo', V(0, -0.7, 0)), zs = needle ? [7.4, 5.2, 3.6] : [4.4, 3.2, 2.5]; for (const z of zs.slice(0, k)) for (const x of needle ? [0.42, -0.42] : [0]) lens(n, x, body.skinY(z, Math.abs(x), false) - 0.005, z, needle ? 0.17 : 0.2);
    if (f === 'soar' && k > 1) for (const sd of [1, -1] as const) { const x = 4.1, w = wings[sd > 0 ? 0 : 1], S = w.sec(w.u(x)), m = mk(`Sensor pod ${sd > 0 ? 'L' : 'R'}`, 'cargo', V(sd * 0.6, -0.3, 1)); m.add('paint', ...new Loft([{ z: 3.6, x: sd * x, y: S.y - 0.1, w: 0.03, t: 0.03 }, { z: 2.9, x: sd * x, y: S.y - 0.1, w: 0.26, t: 0.26 }, { z: 1.0, x: sd * x, y: S.y - 0.1, w: 0.36, t: 0.36 }, { z: -1.6, x: sd * x, y: S.y - 0.06, w: 0.3, t: 0.3 }, { z: -2.8, x: sd * x, y: S.y, w: 0.05, t: 0.05 }]).skin(range(3.6, -2.8, 26), { na: 28 })); m.s('radome', ball(0.27, V(sd * x, S.y - 0.1, 3.0), V(1, 1, 2.3), 18)); }
    if (f === 'soar' && k > 2) { const m = mk('Link pod', 'cargo', V(0, 1, 0)); m.add('paint', ...new Loft([{ z: 1.5, y: 0.7, w: 0.04, t: 0.04 }, { z: 0.8, y: 0.86, w: 0.3, t: 0.3 }, { z: -0.6, y: 0.86, w: 0.32, t: 0.32 }, { z: -1.8, y: 0.68, w: 0.05, t: 0.05 }]).skin(range(1.5, -1.8, 18), { na: 26 })); }
  }
  if (s.jammer) { const z = deck ? -4.6 : needle ? -2.2 : -3.2, n = mk('Jammer', 'defence', V(0, -0.6, 0)); n.s('lgrey', ball(0.17, V(0, belly(z) - 0.02, z), V(1, 0.8, 2.6), 18)); n.s('yellow', tube(0.172, 0.12, 0.05, 18).applyMatrix4(M(V(0, belly(z) - 0.02, z), [0, 0, 0], V(1, 0.8, 1)))); }

  // ------------------------------------------------------------ hook, probe, lettering
  if (naval) { const z = -5.0, y = belly(z) - 0.02, L = 1.5, n = mk('Arrestor hook', 'special', V(0, -0.8, -0.4), V(0, y, z)); for (let i = 0; i < 6; i++) n.s(i % 2 ? 'dark' : 'white', bar(V(0, y, z - (i / 6) * L), V(0, y, z - ((i + 1) / 6) * L), 0.035, 10)); n.s('steel', box(0.16, 0.07, 0.14, V(0, y - 0.03, z - L)), ball(0.06, V(0, y, z))); hook.push({ node: n, axis: V(1, 0, 0), kind: 'hook', side: 1 }); }
  if (s.probe && deck) { const z = 4.35, y = body.skinY(z, 0) + 0.08, L = 2.3, n = mk('Refuelling probe', 'special', V(0, 0.8, 0.8), V(0, y, z - 0.3)); nF.add('paint', ...new Loft([{ z: z + 0.2, y, w: 0.06, t: 0.06 }, { z: z - 0.3, y, w: 0.1, t: 0.1 }, { z: z - 1.2, y: body.skinY(z - 1.2, 0) - 0.04, w: 0.04, t: 0.04 }]).skin(range(z + 0.2, z - 1.2, 8), { na: 16 })); n.s('lgrey', bar(V(0, y, z - 0.3), V(0, y + 0.04, z + L * 0.82), 0.05, 12, 0.04)); n.s('steel', bar(V(0, y + 0.04, z + L * 0.82), V(0, y + 0.045, z + L * 0.94), 0.05, 12)); n.s('red', bar(V(0, y + 0.045, z + L * 0.94), V(0, y + 0.05, z + L), 0.04, 12, 0.02)); tip = V(0, y + 0.05, z + L); probe.push({ node: n, axis: V(0, 0, 1), kind: 'probe', side: 1 }); }
  for (const sd of [1, -1]) { nA.add('decal', body.decal(deck ? -3.4 : needle ? -4.4 : -2.9, needle ? 0.7 : 0.8, needle ? 0.12 : 0.02, needle ? 0.7 : 0.8, sd, rect(lv.badge), 0.01)); nF.add('decal', body.decal(deck ? 3.4 : needle ? 8.6 : 3.0, 0.5, 0.0, 0.22, sd, rect('stencil'))); }

  // ------------------------------------------------------------ undercarriage
  const gn = (name: string, pivot: V3, axis: V3, p: Pre, sd = 1) => { const n = mk(name, 'gear', V(0, -1.3, 0), pivot); n.place(p, M()); gear.push({ node: n, axis, kind: 'gear', side: sd }); return n; }; let contact: [V3, V3];
  if (deck) { const gy = -2.05, zG = 4.5, zM = -0.75, inb = e === 3, x = inb ? 1.15 : 2.8, yT = inb ? -0.6 : 0.5; const n = gn('Nose gear', V(0, belly(zG), zG), V(-1, 0, 0), leg({ top: V(0, belly(zG) + 0.2, zG), axle: V(0, gy + 0.25, zG - 0.08), r: 0.25, w: 0.15, twin: true, door: 1, light: true, steer: true, heavy: 1.25 })); if (naval) n.s('red', bar(V(0, gy + 0.3, zG + 0.02), V(0, gy + 0.15, zG + 0.6), 0.035, 8)); for (const sd of [1, -1]) gn('Main gear', V(sd * x, yT, zM), V(1, 0, 0), leg({ top: V(sd * x, yT + 0.1, zM), axle: V(sd * (x + 0.15), gy + 0.4, zM - 0.1), r: 0.4, w: 0.26, door: sd as 1 | -1, heavy: 1.5 }), sd); contact = [V(0, gy, zG), V(0, gy, zM - 0.1)]; }
  else if (needle) { const gy = -2.2, zG = 6.0, zM = -1.6; gn('Nose gear', V(0, belly(zG), zG), V(-1, 0, 0), leg({ top: V(0, belly(zG) + 0.2, zG), axle: V(0, gy + 0.28, zG - 0.08), r: 0.28, w: 0.16, twin: true, door: 1, light: true, steer: true, heavy: 1.2 })); for (const sd of [1, -1]) gn('Main gear', V(sd * 1.75, -0.1, zM), V(1, 0, 0), leg({ top: V(sd * 1.75, 0, zM), axle: V(sd * 1.85, gy + 0.34, zM), r: 0.34, w: 0.2, twin: true, door: sd as 1 | -1, heavy: 1.5 }), sd); contact = [V(0, gy, zG), V(0, gy, zM)]; }
  else { // two wheels in a row under the middle and a small one near each end to keep the tips up
    const gy = -1.5, zG = 0.9, zB = -4.3; gn('Main gear', V(0, belly(zG), zG), V(-1, 0, 0), leg({ top: V(0, belly(zG) + 0.2, zG), axle: V(0, gy + 0.32, zG), r: 0.32, w: 0.2, twin: true, door: 1, heavy: 1.3 })); gn('Back wheels', V(0, belly(zB), zB), V(1, 0, 0), leg({ top: V(0, belly(zB) + 0.15, zB), axle: V(0, gy + 0.18, zB), r: 0.18, w: 0.1, twin: true, door: 0, heavy: 0.8 }));
    for (const sd of [1, -1]) { const w = wings[sd > 0 ? 0 : 1], q = w.mid(w.u(6.6), 0.4); gn('Outrigger', q.clone(), V(1, 0, 0), leg({ top: q.clone(), axle: V(q.x, gy + 0.2, q.z), r: 0.2, w: 0.12, door: 0, heavy: 0.6 }), sd); } contact = [V(0, gy, zG), V(0, gy, zB)]; }
  void THREE; void lite;
  const a = finishAircraft(nodes, kit.paint(lv, zN, zT, 1), kit, needle, { props, controls, gear, swing: [], nozzles: [], bay: [], flames, contact, fixedGear: false, smoke: [], dropped: 0, stores, wingKg: 0, rack, muzzles: [], headroom: 1, swivel: [], lift: [], fold, hook, probe, eye: deck ? V(0.34, 0.78, 4.1) : needle ? V(0, 0.52, 7.1) : V(0, 0.5, 3.75), tip, turrets: [] }); a.dish = dish; return a;
}
