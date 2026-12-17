// Delivery aircraft: separate airframes with their own engine, hold and undercarriage upgrades.
import * as THREE from 'three';
import { V, M, Loft, Wing, ball, bar, box, cap, grid, lerp, range, revolve, strut, tube, type Sta, type V3, type WSta } from './geo';
import { LIVERIES, type Kit } from './materials';
import { Node, Pre, controlWing, leg, pod, propeller, pylon, rect, type Prop, type Zone } from './parts';
import { finishAircraft, type Aircraft, type Moving } from './modular';

export type Frame = 'hopper' | 'courier' | 'hauler' | 'freighter';
export interface Delivery { kind: 'delivery'; frame: Frame; livery: string; num: number; engine: 1 | 2 | 3; hold: 1 | 2 | 3; gear: 'wheels' | 'tundra' | 'floats' | 'skis'; doors: boolean; winglets: boolean }

/** Floats and skis only suit the two small frames. */
export function normaliseDelivery(a: Delivery): Delivery {
  const s = { ...a };
  if ((s.frame === 'hauler' || s.frame === 'freighter') && (s.gear === 'floats' || s.gear === 'skis')) s.gear = 'wheels';
  if (s.frame === 'freighter') s.gear = 'wheels';
  return s;
}

export function buildDelivery(spec: Delivery, kit: Kit): Aircraft {
  const s = normaliseDelivery(spec), lv = LIVERIES[s.livery] ?? LIVERIES.post, f = s.frame;
  const nodes: Node[] = [], mk = (name: string, zone: Zone, ex: V3, pivot = V()) => { const n = new Node(name, zone, pivot, ex); nodes.push(n); return n; };
  const props: Prop[] = [], controls: Moving[] = [], gear: Moving[] = [], flames: Node[] = [], bay: Moving[] = [];
  const st3 = s.hold === 3 ? { hopper: 0.8, courier: 1.4, hauler: 2.0, freighter: 2.4 }[f] : 0; // body stretch
  const C = {
    hopper: { zN: 3.2, zT: -5.0, w: 0.6, t: 0.92, b: 0.66, cut: [1.75, -1.2], wy: 0.94, wz: 1.15 },
    courier: { zN: 5.1, zT: -6.2, w: 0.86, t: 0.95, b: 0.86, cut: [3.0, -1.9], wy: 0.95, wz: 1.0 },
    hauler: { zN: 7.1, zT: -8.6, w: 1.32, t: 1.35, b: 1.3, cut: [4.2, -2.6], wy: 1.34, wz: 1.4 },
    freighter: { zN: 8.6, zT: -9.8, w: 1.22, t: 1.28, b: 1.26, cut: [5.4, -4.2], wy: -0.62, wz: 2.6 },
  }[f];
  const up = (z: number) => (z > 0.2 ? z + st3 / 2 : z - st3 / 2);
  const zN = up(C.zN), zT = up(C.zT);
  const raw: Sta[] = f === 'hopper' ? [
    { z: 3.2, w: 0.4, t: 0.38, b: 0.4 }, { z: 2.75, w: 0.5, t: 0.45, b: 0.52, n: 2.6 }, { z: 1.75, w: 0.57, t: 0.5, b: 0.64, n: 3 }, { z: 1.42, w: 0.58, t: 0.56, b: 0.66, n: 3.4 }, { z: 0.75, w: 0.6, t: 0.92, b: 0.66, n: 4 },
    { z: -0.7, w: 0.6, t: 0.94, b: 0.66, n: 4 }, { z: -1.7, w: 0.5, t: 0.74, b: 0.56, n: 3.4 }, { z: -3.6, w: 0.24, t: 0.5, b: 0.2, n: 2.6 }, { z: -5.0, w: 0.04, t: 0.36, b: -0.02 },
  ] : f === 'courier' ? [
    { z: 5.1, w: 0.03, t: 0.03, y: -0.28 }, { z: 5.0, w: 0.17, t: 0.15, y: -0.28 }, { z: 4.6, w: 0.42, t: 0.36, b: 0.38, y: -0.22 }, { z: 3.95, w: 0.64, t: 0.56, b: 0.62, y: -0.1, n: 2.4 }, { z: 3.0, w: 0.82, t: 0.93, b: 0.84, n: 3.1 },
    { z: 2.0, w: 0.86, t: 0.95, b: 0.86, n: 3.8 }, { z: -1.6, w: 0.86, t: 0.95, b: 0.86, n: 3.8 }, { z: -3.2, w: 0.66, t: 0.9, b: 0.52, n: 3.2 }, { z: -5.2, w: 0.28, t: 0.72, b: -0.08, n: 2.4 }, { z: -6.2, w: 0.05, t: 0.62, b: -0.5 },
  ] : f === 'hauler' ? [
    { z: 7.1, w: 0.03, t: 0.03, y: -0.5 }, { z: 6.95, w: 0.32, t: 0.28, y: -0.49 }, { z: 6.4, w: 0.74, t: 0.6, b: 0.66, y: -0.4 }, { z: 5.5, w: 1.08, t: 0.98, b: 1.02, y: -0.16 }, { z: 4.4, w: 1.28, t: 1.32, b: 1.26, n: 2.4 },
    { z: 3, w: 1.34, t: 1.36, b: 1.3, n: 2.6 }, { z: -2.2, w: 1.34, t: 1.36, b: 1.3, n: 2.6 }, { z: -4.4, w: 1.12, t: 1.3, b: 0.62, n: 2.6 }, { z: -6.8, w: 0.6, t: 1.16, b: -0.3, n: 2.4 }, { z: -8.6, w: 0.06, t: 1.02, b: -0.88 },
  ] : [
    { z: 8.6, w: 0.03, t: 0.03, y: -0.32 }, { z: 8.48, w: 0.24, t: 0.22, y: -0.32 }, { z: 7.9, w: 0.64, t: 0.56, b: 0.6, y: -0.24 }, { z: 6.9, w: 1.0, t: 1.0, b: 0.98, y: -0.1 }, { z: 5.6, w: 1.2, t: 1.26, b: 1.24 },
    { z: 4, w: 1.24, t: 1.3, b: 1.28 }, { z: -4.2, w: 1.24, t: 1.3, b: 1.28 }, { z: -7, w: 0.78, t: 1.16, b: 0.3 }, { z: -9.8, w: 0.12, t: 0.86, b: -0.62 },
  ];
  const body = new Loft(raw.map((q) => ({ ...q, z: up(q.z) }))), [a1, a2] = C.cut.map(up);
  const step = (a: number, b: number, d = 0.14) => range(a, b, Math.max(2, Math.ceil((a - b) / d)));
  const nF = mk('Nose section', 'body', V(0, 0, 2.2)), nM = mk('Hold', 'cargo', V()), nA = mk('Tail section', 'body', V(0, 0, -2.2));
  const front = f === 'hopper' ? zN : zN, fire = f === 'hopper' ? up(1.75) : 0;
  const dark = (n: Node, z: number, dir: 1 | -1) => {
    const q = { ...body.at(z) }, ring = range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(z, a, o); return o; }), cy = q.y + (q.t - q.b) / 2;
    n.s('primer', cap(ring.map((p) => V(p.x * 0.985, (p.y - cy) * 0.985 + cy, p.z)), V(0, 0, dir)));
    const w = q.w * 0.68, t = (q.t + q.b) * 0.31; n.s('black', box(w * 2, t * 2, 0.02, V(0, cy, z + dir * 0.01)));
    for (const x of [-1, 1]) n.s('primerD', box(0.06, t * 2.1, 0.05, V(x * w, cy, z + dir * 0.02))); for (const y of [-1, 1]) n.s('primerD', box(w * 2.1, 0.06, 0.05, V(0, cy + y * t, z + dir * 0.02)));
    if (n === nM) for (const x of [-0.5, 0.5]) { n.s('crate', box(w * 0.82, t * 1.15, 0.5, V(x * w, cy - t * 0.4, z + dir * -0.05))); n.s('strap', box(0.05, t * 1.17, 0.52, V(x * w, cy - t * 0.4, z + dir * -0.045))); }
  };
  if (f === 'hopper') { nF.add('paint', ...body.skin(step(fire, a1 - 0.001))); } else nF.add('paint', ...body.skin([...range(0, 1, 16).map((t) => front - 1.2 * t ** 1.8), ...step(front - 1.2, a1).slice(1)]));
  if (f !== 'hopper') { dark(nF, a1, -1); dark(nM, a1, 1); }
  // hold, with a cargo doorway in the left side
  const dz0 = { hopper: 0.35, courier: -0.3, hauler: -99, freighter: 4.6 }[f] + (f === 'freighter' ? st3 / 2 : -st3 / 2 * (f === 'courier' ? 1 : 0.6)), dw = { hopper: 1.1, courier: 1.5, hauler: 0, freighter: 1.9 }[f], open = s.doors && dw > 0, da0 = { hopper: 0.93, courier: 0.93, hauler: 0, freighter: 0.955 }[f], da1 = { hopper: 1.115, courier: 1.12, hauler: 0, freighter: 1.115 }[f];
  if (open) {
    nM.add('paint', ...body.skin(step(a1, dz0)), ...body.skin(step(dz0, dz0 - dw), { a0: da1 - 1, a1: da0, na: 42 }), ...body.skin(step(dz0 - dw, a2)));
    const q = { ...body.at(dz0 - dw / 2) }, yf = q.y - q.b * 0.72, yt = q.y + q.t * 0.72;
    const ne = Math.min(q.n, q.nb), xm = q.w * Math.pow(1 - Math.pow(0.72, ne), 1 / ne) * 0.96, xi = -q.w * 0.35, W0 = xm - xi, xc = (xm + xi) / 2, ym = (yt + yf) / 2; // stay inside the curved skin
    nM.s('primer', box(0.02, yt - yf, dw, V(xi, ym, dz0 - dw / 2)), box(W0, 0.03, dw, V(xc, yt, dz0 - dw / 2)), box(W0, yt - yf, 0.02, V(xc, ym, dz0 - 0.01)), box(W0, yt - yf, 0.02, V(xc, ym, dz0 - dw + 0.01)));
    nM.s('floor', box(W0, 0.03, dw, V(xc, yf, dz0 - dw / 2)));
    const cs = (yt - yf) * 0.46; for (let i = 0; i < 3; i++) { const z = dz0 - dw * (0.2 + 0.3 * i), h = cs * [1, 0.7, 1.25][i]; nM.s(i === 1 ? 'white' : 'crate', box(q.w * 0.7, h, dw * 0.26, V(q.w * 0.22, yf + h / 2 + 0.02, z))); nM.s(i === 1 ? 'orange' : 'strap', box(q.w * 0.715, h * 1.01, 0.05, V(q.w * 0.22, yf + h / 2 + 0.02, z))); }
    const h = V(); body.p(dz0 - dw / 2, da1 % 1, h); const d = nM.child('Cargo door', h, 'cargo');
    d.add('paint', grid((z, a, o) => body.p(z, a % 1, o), step(dz0 - 0.01, dz0 - dw + 0.01), range(da0, da1, 10), { uv: (z, a) => [z / 4, a] })); d.s('primer', grid((z, a, o) => body.p(z, a % 1, o), step(dz0 - 0.03, dz0 - dw + 0.03), range(da0 + 0.005, da1 - 0.002, 10), { off: -0.03, flip: false }));
    bay.push({ node: d, axis: V(0, 0, 1), kind: 'cargo', side: 1 });
  } else nM.add('paint', ...body.skin(step(a1, a2)));
  if (dw > 0) { const fr = (a0: number, a1x: number, zA: number, zB: number) => nM.s('dark', grid((z, a, o) => body.p(z, a % 1, o), [zA, (zA + zB) / 2, zB], range(a0, a1x, 10), { off: 0.004 })); if (!open) { fr(da0, da1, dz0 + 0.008, dz0 - 0.008); fr(da0, da1, dz0 - dw + 0.008, dz0 - dw - 0.008); } }
  dark(nM, a2, -1); dark(nA, a2, 1);
  // tail, with the loading ramp on the big hauler
  const ramp = f === 'hauler';
  if (ramp) {
    const r0 = a2 - 0.35, r1 = up(-5.6), A0 = 0.625, A1 = 0.875;
    nA.add('paint', ...body.skin(step(a2, r0)), ...body.skin(step(r0, r1), { a0: A1 - 1, a1: A0, na: 40 }), ...body.skin(step(r1, zT)));
    const yA = V(), yB = V(); body.p(r0, 0.75, yA); body.p(r1, 0.75, yB); const len = r0 - r1;
    nA.s('primer', grid((z, a, o) => { body.p(z, a, o); o.y += 0.55; o.x *= 0.95; }, step(r0, r1), range(A0, A1, 10))); nA.s('floor', box(1.8, 0.04, 0.5, V(0, yA.y + 0.02, r0 + 0.2)));
    const h = V(0, yA.y, r0), d = nA.child('Loading ramp', h, 'cargo'), m = mk('Ramp door', 'cargo', V(0, -0.6, -2.4)); void m;
    const T = (z: number) => (r0 - z) / len; void T;
    d.add('paint', ...body.skin(step(r0 - 0.01, r1 + 0.01), { a0: A0 + 0.004, a1: A1 - 0.004, na: 12 })); d.s('floor', grid((z, a, o) => { body.p(z, a, o); o.y += 0.06; }, step(r0 - 0.02, r1 + 0.03), range(A0 + 0.01, A1 - 0.01, 10)));
    for (let i = 1; i < 7; i++) { const z = lerp(r0, r1, i / 7), p = V(); body.p(z, 0.75, p); const q = V(); body.p(z, A1 - 0.02, q); d.s('steel', bar(V(-q.x * 0.9, p.y + 0.09, z), V(q.x * 0.9, p.y + 0.09, z), 0.016, 6)); }
    bay.push({ node: d, axis: V(1, 0, 0), kind: 'ramp', side: 1 });
    if (s.doors) for (let i = 0; i < 2; i++) { const z = r0 + 0.3 - i * 0.95; nA.s(i ? 'white' : 'crate', box(1.05, 0.85 - i * 0.2, 0.8, V(0, yA.y + 0.5 - i * 0.12, z - 0.15))); nA.s(i ? 'orange' : 'strap', box(1.06, 0.86 - i * 0.2, 0.06, V(0, yA.y + 0.5 - i * 0.12, z - 0.15)), box(0.06, 0.86 - i * 0.2, 0.81, V(0, yA.y + 0.5 - i * 0.12, z - 0.15))); }
  } else nA.add('paint', ...body.skin(step(a2, zT)));

  // ------------------------------------------------------------ windows
  const win = (n: Node, zA: number, zB: number, a0: number, aB: number, skew = 0) => n.s('visor', grid((u, v, o) => body.p(lerp(zA, zB, u) + skew * v, (lerp(a0, aB, v) + 1) % 1, o), range(0, 1, 8), range(0, 1, 8), { off: 0.006, flip: aB < a0 }));
  const both = (n: Node, zA: number, zB: number, a0: number, aB: number, sk = 0) => { win(n, zA, zB, a0, aB, sk); win(n, zA, zB, 0.5 - a0, 0.5 - aB, sk); };
  if (f === 'hopper') { const z = up(1.5); both(nM, z - 0.06, z - 0.6, 0.152, 0.246); both(nM, z - 0.3, z - 0.95, 0.06, 0.135, -0.22); both(nM, z - 1.35, z - 1.95, 0.065, 0.135); both(nM, z - 2.1, z - 2.7, 0.065, 0.135); }
  else if (f === 'courier') { const z = up(3.95); both(nF, z - 0.06, z - 0.7, 0.172, 0.247, 0.02); both(nF, z - 0.2, z - 0.86, 0.095, 0.162, -0.28); for (let i = 0; i < (s.hold > 1 ? 1 : 2); i++) both(nM, up(2.6) - i * 0.8, up(2.2) - i * 0.8, 0.085, 0.125); }
  else if (f === 'hauler') { const z = up(5.95); both(nF, z - 0.05, z - 0.62, 0.178, 0.247, 0.05); both(nF, z - 0.16, z - 0.82, 0.108, 0.168, -0.2); both(nF, z - 0.72, z - 1.2, 0.115, 0.16); both(nF, z + 0.06, z - 0.32, 0.035, 0.085, -0.1); for (const q of [2.6, -1.4]) both(nM, up(q), up(q) - 0.3, 0.07, 0.1); }
  else { const z = up(7.45); both(nF, z - 0.05, z - 0.46, 0.186, 0.247, 0.08); both(nF, z - 0.12, z - 0.62, 0.128, 0.178, -0.1); both(nF, z - 0.46, z - 0.86, 0.122, 0.162, -0.1); }
  if (f !== 'hopper') { nF.s('radome', ...body.skin(range(0, 1, 10).map((t) => front - 0.55 * t ** 1.8), { off: 0.004 })); nF.s('lampW', ball(0.06, V(0, body.at(front - 0.9).y - body.at(front - 0.9).b, front - 0.9), V(1, 0.5, 1), 10)); }

  // ------------------------------------------------------------ wings
  const P = (x: number, y: number, z: number, ch: number, th: number): WSta => ({ x, y, z, ch, th });
  const W = f === 'hopper' ? { st: [P(0, 0.94, 1.15, 1.75, 0.24), P(3.0, 0.98, 1.15, 1.75, 0.22), P(5.6, 1.1, 1.0, 1.35, 0.14)], round: 0.6, ur: 0.93, camber: 0.03 }
    : f === 'courier' ? { st: [P(0, 0.97, 1.15, 2.1, 0.32), P(2.4, 0.99, 1.15, 2.1, 0.3), P(7.1, 1.12, 0.85, 1.15, 0.13)], round: 0.35, ur: 0.95, camber: 0.025 }
    : f === 'hauler' ? { st: [P(0, 1.42, 1.9, 3.1, 0.5), P(3.4, 1.42, 1.9, 3.1, 0.46), P(10.4, 1.36, 1.35, 1.5, 0.17)], round: 0.3, ur: 0.97, camber: 0.022 }
    : { st: [P(0.5, -0.68, 3.5, 5.6, 0.62), P(1.2, -0.66, 3.1, 5.1, 0.56), P(3.6, -0.42, 1.25, 3.0, 0.34), P(9.6, 0.12, -2.75, 1.15, 0.12)], round: 0.2, ur: 0.985, camber: 0.012 };
  const back = { hopper: 0.22, courier: 0.35, hauler: 0.5, freighter: 0.5 }[f]; W.st.forEach((p) => (p.z -= back));
  const wings: Wing[] = [], wn: Node[] = [], len = 1;
  for (const sd of [1, -1] as const) {
    const w = new Wing(W.st, sd, W), n = mk(sd > 0 ? 'Left wing' : 'Right wing', 'body', V(sd * 2.6, f === 'freighter' ? 0 : 1.2, 0)); wings.push(w); wn.push(n);
    controlWing(n, w, [{ u0: f === 'hopper' ? 0.14 : 0.16, u1: 0.6, c: 0.74, name: 'flap' }, { u0: 0.63, u1: 0.94, c: 0.76, name: 'aileron' }], controls);
    const dx = lerp(w.x0, w.x1, 0.76), dd = w.sec(0.76).ch * 0.55; for (const top of [true, false]) n.add('decal', w.decal(dx, 0.4, dd, dd, top, 0.008, rect(top && sd < 0 ? lv.num + s.num : 'badge')));
    n.s(sd > 0 ? 'lampR' : 'lampG', ball(0.05, w.mid(0.985, 0.1), V(0.8, 0.6, 1.5), 12));
    if (s.winglets) { const t = w.sec(0.93), tp = w.mid(0.975, 0.02), wl = new Wing([P(0, 0, 0, t.ch * 0.92, 0.07), P(0.5 + W.st[0].ch * 0.12, 0, -0.55 - W.st[0].ch * 0.06, t.ch * 0.42, 0.035)], 1, { round: 0.3, ur: 0.93 }); n.add('paint', wl.slab(0, 1, 0, 1).applyMatrix4(M(tp, [0, 0, sd > 0 ? 1.3 : Math.PI - 1.3]))); }
    if (f === 'hopper') { const a = V(sd * 0.56, -0.5, up(0.4)), b = w.at(0.52, 0.3), c = w.at(0.52, 0.62), a2x = V(sd * 0.56, -0.5, up(0.22)); n.add('paint', strut(a, b, 0.16, 0.05), strut(a2x, c, 0.12, 0.04), strut(a.clone().lerp(b, 0.55), w.at(0.3, 0.3), 0.08, 0.03)); }
  }
  void len;

  // ------------------------------------------------------------ engines
  const e = s.engine;
  if (f === 'hopper') {
    const n = mk('Engine', 'engine', V(0, 0, 2.6)), cow = mk('Cowling', 'engine', V(0, 1.2, 2.6)), z0 = zN, tp = e === 3, r = 0.4;
    cow.add('paint', ...body.skin(step(z0, fire)));
    n.s('steel', box(0.5, 0.36, 0.9, V(0, 0, z0 - 0.85))); for (const sd of [1, -1]) for (let i = 0; i < 3; i++) { n.s('dark', tube(0.1, 0.16, 0, 12).applyMatrix4(M(V(sd * 0.25, 0, z0 - 0.55 - i * 0.3), [0, (sd * Math.PI) / 2, 0]))); }
    if (e < 3) { cow.s('dark', cap(body.ring(z0, 36), V(0, 0, 1))); for (const sd of [1, -1]) { cow.s('hole', ball(0.14, V(sd * 0.21, 0.02, z0), V(1, 0.72, 0.25), 18)); cow.s('burnt', bar(V(sd * 0.3, -0.42, z0 - 0.75), V(sd * 0.34, -0.66, z0 - 0.95), 0.035, 10)); } }
    else { cow.s('dark', cap(body.ring(z0, 36), V(0, 0, 1))); for (const sd of [1, -1]) { const x = body.at(z0 - 0.6).w; cow.s('chrome', bar(V(sd * x * 0.75, -0.12, z0 - 0.35), V(sd * (x + 0.16), -0.2, z0 - 0.85), 0.1, 16)); cow.s('hole', bar(V(sd * (x + 0.16), -0.2, z0 - 0.851), V(sd * (x + 0.164), -0.2, z0 - 0.857), 0.085, 16)); } const lf = new Loft([{ z: z0 - 0.15, y: -0.44, w: 0.17, t: 0.09, n: 3 }, { z: z0 - 1.1, y: -0.5, w: 0.16, t: 0.12 }]); cow.add('paint', ...lf.skin(range(z0 - 0.15, z0 - 1.1, 6), { na: 24 })); cow.s('hole', cap(lf.ring(z0 - 0.16, 20).map((p) => V(p.x * 0.85, -0.44 + (p.y + 0.44) * 0.8, z0 - 0.146)), V(0, 0, 1))); }
    void tp; void r;
    props.push(propeller(n, V(0, 0, z0 + 0.12), { R: [1.15, 1.2, 1.25][e - 1], blades: [2, 3, 5][e - 1], style: e === 1 ? 'wood' : e === 2 ? 'metal' : 'scimitar', hub: 0.2, len: 0.36, hubKey: e === 3 ? 'alu' : 'orange' }));
  } else if (f === 'freighter') {
    for (const sd of [1, -1] as const) { const w = wings[sd > 0 ? 0 : 1], p = pod('turbofan', e), x = 3.45, u = w.u(x), S = w.sec(u), n = mk('Engine ' + (sd > 0 ? 'L' : 'R'), 'engine', V(sd * 1.4, -0.8, 2.6)), sc = 1.22, at = V(sd * x, S.y - p.R * sc - 0.28, S.z + p.len * 0.42); n.place(p.pre, M(at, [0, 0, 0], sc)); const fl = n.child('flame', at); fl.place(p.flame, M(at, [0, 0, 0], sc)); flames.push(fl); n.add('paint', pylon(w.at(u, 0.22).add(V(0, 0.05, 0)), 0.45, 2.1)); }
  } else {
    const xs = f === 'courier' ? [2.25] : [3.3, 6.3];
    for (const x of xs) for (const sd of [1, -1] as const) {
      const w = wings[sd > 0 ? 0 : 1], S = w.sec(w.u(x)), big = f === 'hauler' ? 1.15 : 1, r = [0.34, 0.38, 0.42][e - 1] * big, zf = S.z + 1.75 * big, y = S.y - 0.14 * big, zb = S.z - S.ch * 0.85, n = mk(`Engine ${sd > 0 ? 'L' : 'R'}${x}`, 'engine', V(sd * 0.6, -0.3, 2.4));
      const lf = new Loft([{ z: zf, x: sd * x, y, w: r * 0.72, t: r * 0.72 }, { z: zf - 0.5, x: sd * x, y, w: r * 0.98, t: r * 0.95, b: r * 1.2 }, { z: S.z - 0.2, x: sd * x, y, w: r, t: r * 0.95, b: r * 1.15, n: 2.4 }, { z: zb, x: sd * x, y: y - 0.05, w: 0.05, t: 0.06 }]);
      n.add('paint', ...lf.skin(range(zf, zb, 26), { na: 36 })); n.s('dark', cap(lf.ring(zf, 30), V(0, 0, 1)));
      const q = new Loft([{ z: zf - 0.12, x: sd * x, y: y - r * 0.78, w: r * 0.5, t: r * 0.22, n: 2.8 }, { z: zf - 1.0, x: sd * x, y: y - r * 0.86, w: r * 0.5, t: r * 0.3 }]); n.add('paint', ...q.skin(range(zf - 0.12, zf - 1, 6), { na: 24 })); n.s('hole', cap(q.ring(zf - 0.13, 20).map((p) => V(sd * x + (p.x - sd * x) * 0.86, y - r * 0.78 + (p.y - y + r * 0.78) * 0.8, zf - 0.115)), V(0, 0, 1)));
      n.s('hot', bar(V(sd * x + r * 0.75, y - 0.02, S.z + 0.25), V(sd * x + r * 1.28, y - 0.04, S.z - 0.15), 0.1 * big, 16)); n.s('hole', bar(V(sd * x + r * 1.28, y - 0.04, S.z - 0.151), V(sd * x + r * 1.29, y - 0.04, S.z - 0.157), 0.085 * big, 16));
      props.push(propeller(n, V(sd * x, y, zf + 0.12), { R: f === 'courier' ? 1.28 : 1.42, blades: [3, 4, 6][e - 1], style: e === 3 ? 'scimitar' : 'metal', hub: 0.25 * big, len: 0.45, dir: sd, hubKey: e === 1 ? 'orange' : 'alu' }));
    }
  }

  // ------------------------------------------------------------ tail surfaces
  {
    const k = { hopper: 0.82, courier: 1.1, hauler: 1.7, freighter: 1.75 }[f], T = f === 'courier' || f === 'hauler', zt = zT + { hopper: 1.55, courier: 2.1, hauler: 3.5, freighter: 3.5 }[f], h = { hopper: 1.45, courier: 1.95, hauler: 3.1, freighter: 3.3 }[f], c0 = { hopper: 1.5, courier: 1.9, hauler: 3.1, freighter: 3.1 }[f], sw = f === 'freighter' ? h * 0.85 : h * 0.35, y = body.skinY(zt - c0 * 0.5, 0) - 0.05, n = mk('Fin', 'body', V(0, 1.6, -1.6));
    const fin = new Wing([P(-0.25, 0, 0.1, c0, 0.12 * k), P(0, 0, 0, c0, 0.12 * k), P(h, 0, -sw, c0 * 0.55, 0.06 * k)], 1, { round: f === 'hopper' ? 0.85 : 0.25, ur: f === 'hopper' ? 0.8 : 0.96 }), m = M(V(0, y, zt), [0, 0, Math.PI / 2]), u = fin.u(0) + 0.05;
    n.add('paint', fin.slab(0, u, 0, 1).applyMatrix4(m), fin.slab(u, 0.93, 0, 0.66).applyMatrix4(m), fin.slab(0.93, 1, 0, 1).applyMatrix4(m)); const a = fin.mid(u, 0.66).applyMatrix4(m), b = fin.mid(0.93, 0.66).applyMatrix4(m), r = n.child('rudder', a); r.add('paint', fin.slab(u + 0.005, 0.925, 0.667, 1).applyMatrix4(m)); controls.push({ node: r, axis: b.sub(a).normalize(), kind: 'rudder', side: 1 });
    const fl = new Wing([P(0, 0, c0 * 0.75, c0 * 1.2, 0.1 * k), P(h * 0.28, 0, -0.05, c0 * 0.4, 0.06)], 1, { round: 0 }); n.add('paint', fl.slab(0, 1, 0, 1, 6).applyMatrix4(M(V(0, Math.min(y, body.skinY(zt + c0 * 0.5, 0) - 0.04), zt), [0, 0, Math.PI / 2])));
    const pc = fin.mid(0.62, 0.36).applyMatrix4(m), ds = 0.42 * k; // parcel mark on both fin faces
    for (const sd of [1, -1]) { const rr = rect('parcel'), x = sd * (fin.sec(0.62).th / 2 + 0.012); n.add('decal', grid((q, v, o) => o.set(x, pc.y + (v - 0.5) * ds * 1.2, pc.z + (0.5 - q) * ds * 1.2), [0, 0.5, 1], [0, 0.5, 1], { flip: sd < 0, uv: (q, v) => [lerp(rr[0], rr[2], sd > 0 ? q : 1 - q), lerp(rr[1], rr[3], v)] })); }
    const top = fin.mid(0.97, 0.4).applyMatrix4(m), sp = { hopper: 1.75, courier: 2.35, hauler: 4.1, freighter: 3.7 }[f], ch = { hopper: 0.95, courier: 1.2, hauler: 1.95, freighter: 1.9 }[f], sy = T ? top.y : f === 'hopper' ? y + 0.02 : body.at(zt - 1.2).y + 0.55, sz = T ? top.z + ch * 0.55 : zt - (f === 'hopper' ? 0.4 : 0.9);
    for (const sd of [1, -1] as const) { const w = new Wing([P(0, sy, sz, ch, 0.1 * k), P(sp, sy + (f === 'freighter' ? 0.35 : 0), sz - (f === 'freighter' ? 2.2 : 0.25 * k), ch * (f === 'freighter' ? 0.45 : 0.62), 0.05 * k)], sd, { round: f === 'hopper' ? 0.8 : 0.3, ur: f === 'hopper' ? 0.85 : 0.95 }), q = mk('Stabiliser ' + sd, 'body', V(sd * 1.4, T ? 2.2 : 0.2, -2.0)); controlWing(q, w, [{ u0: 0.12, u1: 0.95, c: 0.64, name: 'elevator' }], controls); }
    if (T) n.add('paint', ball(0.13 * k, V(0, sy, sz - ch * 0.3), V(0.8, 0.8, 4), 18));
  }

  // ------------------------------------------------------------ hold upgrades
  const belly = (z: number) => { const q = body.at(z); return q.y - q.b; };
  if (s.hold >= 2) {
    const pz = { hopper: [1.5, -1.7], courier: [2.7, -2.4], hauler: [0, 0], freighter: [0, 0] }[f];
    if (pz[0]) { const d = f === 'hopper' ? 0.2 : 0.26, w = f === 'hopper' ? 0.46 : 0.66, y = belly(0) - d + 0.1, n = mk('Belly pod', 'cargo', V(0, -1.3, 0)), A = up(pz[0]), B = up(pz[1]), lf = new Loft([{ z: A, y: y + 0.12, w: 0.06, t: 0.04 }, { z: A - 0.55, y, w: w * 0.95, t: d, n: 3.4 }, { z: B + 1.3, y, w, t: d, n: 3.4 }, { z: B, y: y + 0.14, w: 0.08, t: 0.05 }]); n.add('paint', ...lf.skin(range(A, B, 26), { na: 36 })); for (const sd of [1, -1]) for (let i = 0; i < 2; i++) { const z = lerp(A, B, 0.36 + i * 0.26); n.s('dark', box(0.012, d * 1.0, 0.5, V(sd * (w + 0.002), y, z))); n.add('paint', box(0.016, d * 0.9, 0.47, V(sd * (w + 0.003), y, z))); n.s('steel', box(0.03, 0.03, 0.09, V(sd * (w + 0.014), y + d * 0.2, z))); } }
    else { // big frames: raised spine hold
      const n = mk('Upper hold', 'cargo', V(0, 1.6, 0)), A = f === 'hauler' ? up(4.3) : up(6.2), B = f === 'hauler' ? up(-4.6) : up(-5.4), T = (z: number) => body.at(z).y + body.at(z).t, w = C.w, h = f === 'hauler' ? 0.34 : 0.62;
      const lf = new Loft([{ z: A, y: T(A) - 0.5, w: w * 0.5, t: 0.46, b: 0.2 }, { z: A - 1.5, y: T(A - 1.5) - 0.6, w: w * 0.9, t: 0.6 + h * 0.9, b: 0.3, n: 2.3 }, { z: (A + B) / 2, y: T((A + B) / 2) - 0.6, w: w * 0.92, t: 0.6 + h, b: 0.3, n: 2.4 }, { z: B + 1.8, y: T(B + 1.8) - 0.6, w: w * 0.8, t: 0.6 + h * 0.75, b: 0.3, n: 2.2 }, { z: B, y: T(B) - 0.4, w: w * 0.4, t: 0.34, b: 0.2 }]);
      n.add('paint', ...lf.skin(range(A, B, 44), { na: 44 }));
    }
  }

  // ------------------------------------------------------------ lettering
  const nm = lv.num === 'n' ? 'post' : 'postD', tl = { hopper: 1.6, courier: 2.6, hauler: 3.6, freighter: 4.4 }[f], za = { hopper: dz0 - dw - 0.14, courier: up(1.9), hauler: up(3.4), freighter: up(3.2) }[f], at = { hopper: 0.02, courier: -0.04, hauler: 0.045, freighter: 0.05 }[f];
  for (const sd of [1, -1]) nM.add('decal', body.decal(za, tl, at, tl / 8, sd, rect(nm), 0.01));

  // ------------------------------------------------------------ undercarriage
  const g = s.gear, rB = { hopper: 0.28, courier: 0.32, hauler: 0.5, freighter: 0.44 }[f] * (g === 'tundra' ? 1.65 : 1), wB = rB * (g === 'tundra' ? 0.95 : 0.6), kB = { hopper: 0.9, courier: 1.1, hauler: 1.6, freighter: 1.5 }[f];
  const gn = (name: string, pivot: V3, axis: V3, p: Pre, sd = 1, fixed = false) => { const n = mk(name, 'gear', V(0, -1.2, 0), pivot); n.place(p, M()); gear.push({ node: n, axis, kind: fixed ? 'fixed' : 'gear', side: sd }); return n; };
  const podY = s.hold >= 2 && (f === 'hopper' || f === 'courier') ? 0.32 : 0;
  const gy = { hopper: -1.55, courier: -1.75, hauler: -2.05, freighter: -2.75 }[f] - podY - (g === 'tundra' ? rB * 0.5 : 0) - (f === 'freighter' ? (e - 1) * 0.16 : 0);
  let contact: [V3, V3], fixedGear = f === 'hopper';
  if (g === 'floats') {
    const L = f === 'hopper' ? 6.2 : 8.2, zF = f === 'hopper' ? 3.3 + st3 / 2 : 4.1 + st3 / 2, x = f === 'hopper' ? 1.15 : 1.7, r = f === 'hopper' ? 0.36 : 0.48, yF = (f === 'hopper' ? -1.75 : -2.15) - podY;
    for (const sd of [1, -1]) {
      const n = gn('Float', V(sd * x, yF, 0), V(1, 0, 0), new Pre(), sd, true), lf = new Loft([{ z: zF, x: sd * x, y: yF + 0.16, w: 0.04, t: 0.06 }, { z: zF - 0.5, x: sd * x, y: yF + 0.06, w: r * 0.66, t: r * 0.55, b: r * 0.6, n: 2.6, nb: 1.5 }, { z: zF - 1.6, x: sd * x, y: yF, w: r, t: r * 0.75, b: r * 1.05, n: 3.4, nb: 1.35 }, { z: zF - L * 0.54, x: sd * x, y: yF, w: r, t: r * 0.75, b: r * 1.05, n: 3.4, nb: 1.35 }, { z: zF - L * 0.56, x: sd * x, y: yF + 0.02, w: r * 0.98, t: r * 0.73, b: r * 0.7, n: 3.2, nb: 1.5 }, { z: zF - L, x: sd * x, y: yF + 0.2, w: 0.08, t: 0.1 }]);
      n.s('alu', ...lf.skin(range(zF, zF - L, 46), { na: 36 })); n.s('dark', box(r * 0.8, 0.012, L * 0.42, V(sd * x, yF + r * 0.75, zF - L * 0.45)), box(0.03, 0.4, 0.3, V(sd * x, yF - 0.12, zF - L - 0.08))); n.s('orange', box(r * 1.2, 0.02, 0.18, V(sd * x, yF + r * 0.76, zF - 1.0)));
      for (const z of [0.2, 0.52]) { const zz = zF - L * z; n.s('steel', strut(V(sd * C.w * 0.8, belly(zz) + 0.12, zz - 0.1), V(sd * x, yF + r * 0.7, zz), 0.12, 0.045), strut(V(sd * C.w * 0.8, belly(zz) + 0.12, zz - 0.1), V(sd * x, yF + r * 0.7, zz - L * 0.14), 0.08, 0.035)); if (sd > 0) n.s('steel', strut(V(x, yF + r * 0.35, zz), V(-x, yF + r * 0.35, zz), 0.1, 0.04)); }
    }
    contact = [V(0, yF - r * 1.05, 1), V(0, yF - r * 1.05, -1)]; fixedGear = true;
  } else if (g === 'skis') {
    const x = f === 'hopper' ? 1.05 : 1.5, zM = up(0.5) , yS = gy;
    const ski = (n: Node, cx: number, z: number, L: number, w: number) => n.s('orange', grid((u, v, o) => o.set(cx + (v - 0.5) * 2 * w * (u < 0.15 ? Math.pow(u / 0.15, 0.4) * 0.999 + 0.001 : 1), yS + 0.03 + 0.34 * Math.max(0, (0.28 - u) / 0.28) ** 2 + 0.05 * Math.max(0, (u - 0.9) / 0.1) ** 2, z + L * (0.5 - u)), range(0, 1, 26), range(0, 1, 4)));
    for (const sd of [1, -1]) { const n = gn('Main ski', V(sd * x, gy, zM), V(1, 0, 0), new Pre(), sd, true); ski(n, sd * x, zM, 2.5, 0.2); n.s('steel', strut(V(sd * C.w * 0.7, belly(zM) + 0.15, zM), V(sd * x, yS + 0.2, zM), 0.16, 0.06), bar(V(sd * (x - 0.1), yS + 0.18, zM), V(sd * (x + 0.1), yS + 0.18, zM), 0.05, 10), box(0.12, 0.16, 0.36, V(sd * x, yS + 0.1, zM)), bar(V(sd * x, yS + 0.06, zM + 0.8), V(sd * C.w * 0.7, belly(zM + 0.6) + 0.1, zM + 0.5), 0.012, 6)); }
    const zz = f === 'hopper' ? zT + 0.9 : up(3.7), n = gn('Small ski', V(0, belly(zz), zz), V(1, 0, 0), new Pre(), 1, true); if (f === 'hopper') { const y = belly(zz); n.s('steel', strut(V(0, y + 0.1, zz + 0.1), V(0, y - 0.22, zz - 0.05), 0.1, 0.05)); const yy = yS; void yy; n.s('orange', box(0.16, 0.025, 0.8, V(0, y - 0.25, zz - 0.05), [-0.18, 0, 0])); contact = [V(0, yS, zM), V(0, y - 0.28, zz)]; } else { ski(n, 0, zz, 1.7, 0.17); n.s('steel', strut(V(0, belly(zz) + 0.15, zz), V(0, yS + 0.1, zz), 0.14, 0.06), box(0.1, 0.14, 0.3, V(0, yS + 0.1, zz))); contact = [V(0, yS, zM), V(0, yS, zz)]; }
    fixedGear = true;
  } else if (f === 'hopper') {
    const zM = up(1.05), x = 1.05 + (g === 'tundra' ? 0.12 : 0);
    for (const sd of [1, -1]) gn('Main gear', V(sd * 0.5, belly(zM), zM), V(0, 0, 1), (() => { const p = leg({ top: V(sd * 0.42, belly(zM) + 0.16, zM), axle: V(sd * x, gy + rB, zM), r: rB, w: wB, door: 0, heavy: 0.9, spat: g === 'wheels' && e > 1 }); return p; })(), sd, true);
    const zW = zT + 0.75, yW = belly(zW); gn('Tail wheel', V(0, yW, zW), V(1, 0, 0), leg({ top: V(0, yW + 0.1, zW + 0.12), axle: V(0, yW - 0.2, zW - 0.06), r: 0.12 * (g === 'tundra' ? 1.3 : 1), w: 0.09, door: 0, heavy: 0.6 }), 1, true);
    contact = [V(0, gy, zM), V(0, yW - 0.32, zW - 0.06)];
  } else {
    const zNg = { courier: up(3.55), hauler: up(5.0), freighter: up(6.3), hopper: 0 }[f], zM = { courier: up(-0.35) - back, hauler: up(-0.7) + st3 / 2 - back * 0.6, freighter: -1.35 - back * 0.8, hopper: 0 }[f], yN = belly(zNg);
    gn('Nose gear', V(0, yN, zNg), V(-1, 0, 0), leg({ top: V(0, yN + 0.15, zNg), axle: V(0, gy + rB * 0.8, zNg - 0.1), r: rB * 0.8, w: wB * 0.75, twin: true, door: 1, light: true, steer: true, heavy: kB }));
    if (f === 'hauler') for (const sd of [1, -1]) { // sponsons with tandem wheels
      const n = mk('Sponson ' + sd, 'body', V(sd * 1.2, -0.4, 0)), lf = new Loft([{ z: zM + 2.6, x: sd * 1.3, y: -0.92, w: 0.05, t: 0.08 }, { z: zM + 1.5, x: sd * 1.42, y: -0.95, w: 0.4, t: 0.42, n: 2.8 }, { z: zM - 1.3, x: sd * 1.42, y: -0.95, w: 0.42, t: 0.44, n: 2.8 }, { z: zM - 2.8, x: sd * 1.25, y: -0.85, w: 0.05, t: 0.08 }]); n.add('paint', ...lf.skin(range(zM + 2.6, zM - 2.8, 26), { na: 32 }));
      for (const dz of [0.6, -0.6]) gn('Main gear', V(sd * 1.5, -0.95, zM + dz), V(1, 0, 0), leg({ top: V(sd * 1.5, -0.95, zM + dz), axle: V(sd * 1.5, gy + rB, zM + dz), r: rB, w: wB, twin: true, door: 0, heavy: 1.3 }), sd);
    } else for (const sd of [1, -1]) { const x = f === 'courier' ? 2.25 : 2.35, wy = f === 'courier' ? wings[0].sec(wings[0].u(x)).y - 0.45 : wings[0].at(wings[0].u(x), 0.6).y; gn('Main gear', V(sd * x, wy, zM), V(1, 0, 0), leg({ top: V(sd * x, wy + 0.15, zM), axle: V(sd * x, gy + rB, zM), r: rB, w: wB, twin: g !== 'tundra', door: g === 'tundra' ? 0 : (sd as 1 | -1), heavy: kB }), sd); }
    contact = [V(0, gy, zNg), V(0, gy, zM)];
  }
  const paint = kit.paint(lv, zN, zT, C.w * 1.08);
  void revolve; void THREE;
  return finishAircraft(nodes, paint, kit, false, { props, controls, gear, swing: [], nozzles: [], bay, flames, contact, fixedGear, smoke: [], dropped: 0, stores: [], wingKg: 0, rack: [], muzzles: [], headroom: 1, swivel: [], lift: [], fold: [], hook: [], probe: [], eye: V(0, body.skinY(up({ hopper: 1.2, courier: 3.4, hauler: 5.4, freighter: 6.9 }[f]), 0) - 0.3, up({ hopper: 1.2, courier: 3.4, hauler: 5.4, freighter: 6.9 }[f])), tip: null });
}
