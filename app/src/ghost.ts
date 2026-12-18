// The two hard-to-see bombers: one built from flat facets, one that is all wing. Neither has a round body, so they are drawn here from panels and a height map.
import { V, M, Wing, ball, bar, box, cap, grid, lerp, range, smooth, type Geo, type V3, type WSta } from './geo';
import { LIVERIES, type Kit } from './materials';
import { DETAIL, Node, leg, rect, store, type Pre, type StoreKey, type Zone } from './parts';
import { finishAircraft, type Aircraft, type Moving } from './modular';
import type { Bomber } from './bomber';

export function buildGhost(s: Bomber, kit: Kit, rows: number): Aircraft {
  const lv = LIVERIES[s.livery] ?? LIVERIES.ram, lite = DETAIL.lite, facet = s.frame === 'facet';
  const nodes: Node[] = [], mk = (name: string, zone: Zone, ex: V3, pivot = V()) => { const n = new Node(name, zone, pivot, ex); nodes.push(n); return n; };
  const controls: Moving[] = [], gear: Moving[] = [], bay: Moving[] = [], rack: Aircraft['rack'] = [], stores: StoreKey[] = [];
  const gn = (name: string, pivot: V3, axis: V3, p: Pre, sd = 1) => { const n = mk(name, 'gear', V(0, -1.3, 0), pivot); n.place(p, M()); gear.push({ node: n, axis, kind: 'gear', side: sd }); };
  /** One flat panel facing `out`. */
  const flat = (pts: V3[], out: V3): Geo => { const c = V(); pts.forEach((p) => c.add(p)); c.divideScalar(pts.length); const n = V(); pts.forEach((p, i) => n.add(p.clone().sub(c).cross(pts[(i + 1) % pts.length].clone().sub(c)))); n.normalize(); if (n.dot(out) < 0) n.negate(); return cap(pts, n); };
  const X = (p: V3) => V(-p.x, p.y, p.z), UP = V(0, 1, 0), DN = V(0, -1, 0);
  /** The same panel on both sides. */
  const both = (n: Node, key: string, pts: V3[], out: V3, paint = key === 'paint') => { for (const q of [pts, pts.map(X)]) { const g = flat(q, q === pts ? out : X(out)); if (paint) n.add('paint', g); else n.s(key as any, g); } };
  /** Liner, bombs and two doors in a flat floor at height y. The hole runs zA to zB and out to x = w, with a keel down the middle. The roof stays at top, or just under the skin where the body is thinner than that. */
  const inner: Node[] = [];
  const hold = (n0: Node, y: number, top: number, zA: number, zB: number, w: number, cols: number[], kB: number, skin?: (x: number, z: number) => number) => {
    const zm = (zA + zB) / 2, L = zA - zB, n = n0.child('bay inside', V(0, y, zm), 'cargo'), roof = (x: number, z: number) => (skin ? Math.max(y + 0.08, Math.min(top, skin(x, z) - 0.09)) : top), zs0 = range(zA, zB, skin ? 14 : 1), xs0 = skin ? range(-w, w, 8) : [-w, w]; inner.push(n);
    n.s('primer', grid((z, x, o) => { o.set(x, roof(x, z), z); }, zs0, xs0, { flip: true })); // roof, seen from below
    for (const [x, out] of [[w, 1], [-w, -1], [0.05, -1], [-0.05, 1]]) n.s('primer', grid((z, v, o) => { o.set(x, lerp(y, roof(x, z), v), z); }, zs0, [0, 1], { flip: out < 0 }));
    for (const [z, f] of [[zA, false], [zB, true]] as const) n.s('primer', grid((x, v, o) => { o.set(x, lerp(y, roof(x, z), v), z); }, xs0, [0, 1], { flip: f }));
    for (let r = 0; r <= rows; r++) { const z = lerp(zA - 0.05, zB + 0.05, r / rows), q = roof(w, z); n.s('primerD', box(w * 2, 0.07, 0.07, V(0, q - 0.05, z))); }
    for (let r = 0; r < rows; r++) for (const c of cols) for (const sd of [1, -1]) { const z = zA - L * ((r + 0.5) / rows), at = V(sd * c, y + Math.min((top - y) * 0.5, (roof(c, z) - y) * 0.5), z), b = n.child('bomb', at, 'cargo'); b.place(store(s.load), M(at, [0, 0, 0], kB)); rack.push({ key: s.load, node: b, wing: false, out: false }); stores.push(s.load); }
    for (const sd of [1, -1]) { const d = n0.child('Bay door', V(sd * w, y, zm), 'cargo'), q = [V(sd * 0.004, y, zA), V(sd * w, y, zA), V(sd * w, y, zB), V(sd * 0.004, y, zB)]; d.add('paint', flat(q, DN)); d.s('primer', flat(q.map((p) => V(p.x, p.y + 0.03, p.z)), UP)); bay.push({ node: d, axis: V(0, 0, 1), kind: 'bay', side: sd }); }
  };
  const P = (x: number, y: number, z: number, ch: number, th: number): WSta => ({ x, y, z, ch, th });
  let contact: [V3, V3], eye: V3, zN: number, zT: number;

  if (facet) {
    zN = 7.4; zT = -6.2; const L = 1.9 * rows, zA = rows === 3 ? 2.75 : 2.4, zB = zA - L, yb = -0.56, w = 0.8;
    const N = V(0, 0, zN), E1 = V(0.93, 0, 5.2), E2 = V(2.15, 0, 2.3), E3 = V(3.5, 0, -0.9), E4 = V(5.2, 0, -4.92), E5 = V(5.55, 0, -5.95), E6 = V(2.35, 0, -3.2), E7 = V(1.75, 0, -4.9), E8 = V(0, 0, zT);
    const C0 = V(0, 0.6, 5.0), C1 = V(0.66, 0.64, 3.6), A = V(0, 1.5, 3.0), A2 = V(0, 1.5, 2.0), I0 = V(1.72, 0.3, 2.25), I1 = V(0.8, 0.62, 2.85), I2 = V(0.86, 1.04, 2.0), I3 = V(1.6, 0.68, 1.5);
    const T0 = V(0, 0.64, -3.6), T3 = V(1.72, 0.42, -3.25), t0 = V(0, 0.3, -3.6), t3 = V(1.72, 0.2, -3.27), P1 = V(2.5, 0.3, -1.1), P2 = V(5.12, 0.06, -5.0), H1 = P1.clone().lerp(E6, 0.66), H2 = P2.clone().lerp(E5, 0.5), h1 = H1.clone().setY(0), h2 = H2.clone().setY(0);
    const K0 = V(0, -0.4, 5.5), K1 = V(0.92, yb, 3.5), K1m = V(0, yb, 3.5), K2 = V(1.0, yb, -3.4), K2m = V(0, yb, -3.4);
    const nF = mk('Nose section', 'body', V(0, 0, 2.2)), nM = mk('Hold', 'cargo', V()), nW = mk('Wings', 'aero', V(0, 0, -0.6)), nE = mk('Engines', 'engine', V(0, 1.2, -0.8));
    both(nF, 'paint', [N, E1, C1], UP); both(nF, 'paint', [N, C1, C0], UP); both(nF, 'paint', [C0, C1, A], V(0.5, 0.6, 1)); both(nF, 'paint', [C1, I2, A2], UP); both(nF, 'paint', [C1, A2, A], UP); both(nF, 'paint', [E1, E2, I0], UP); both(nF, 'paint', [E1, I0, I1], UP); both(nF, 'paint', [E1, I1, C1], UP); both(nF, 'paint', [C1, I1, I2], V(1, 0.5, 0));
    both(nF, 'paint', [N, K0, E1], DN); both(nF, 'paint', [K0, K1, E1], DN); both(nF, 'paint', [K0, K1m, K1], DN); both(nF, 'paint', [E1, K1, E2], DN);
    // windows: each pane is its facet drawn in a little, proud of the frame
    const pane = (q: V3[], out: V3, k = 0.76) => { const c = V(); q.forEach((p) => c.add(p)); c.divideScalar(q.length); const n = out.clone().normalize().multiplyScalar(0.022); both(nF, 'visor', q.map((p) => p.clone().sub(c).multiplyScalar(k).add(c).add(n)), out); };
    pane([C0, C1, A], V(0.62, 0.62, 0.75), 0.74); pane([C1, V(0.8, 0.9, 2.5), V(0, 1.5, 2.45), A], V(0.75, 0.75, 0.1), 0.72);
    for (const [x, y] of [[0.1, 0.02], [0.34, 0.06]]) for (const sd of [1, -1]) nF.s('steel', bar(V(sd * x, y, 7.15 - x * 2), V(sd * x, y, 7.95 - x * 2.2), 0.018, 6, 0.008)); // air data spikes
    nF.s('visor', ball(0.17, V(0, 0.36, 5.75), V(1, 0.7, 1), 14), ball(0.17, V(0.3, -0.43, 4.6), V(1, 0.7, 1), 14));
    both(nW, 'paint', [A2, I2, T0], UP); both(nW, 'paint', [I2, I3, T3], UP); both(nW, 'paint', [I2, T3, T0], UP); both(nW, 'paint', [I0, E2, I3], UP); both(nW, 'paint', [E2, E3, P1], UP); both(nW, 'paint', [E2, P1, I3], UP); both(nW, 'paint', [I3, P1, T3], UP); both(nW, 'paint', [E3, E4, P2], UP); both(nW, 'paint', [E3, P2, P1], UP); both(nW, 'paint', [E4, E5, H2, P2], UP); both(nW, 'paint', [P1, P2, H2, H1], UP); both(nW, 'paint', [P1, H1, E6, T3], UP);
    both(nW, 'paint', [E3, E4, E5, h2, h1], DN); both(nW, 'paint', [E3, h1, E6], DN); both(nW, 'paint', [E2, K1, E3], DN); both(nW, 'paint', [K1, K2, E3], DN); both(nW, 'paint', [K2, E6, E3], DN); both(nW, 'paint', [K2, E7, E6], DN); both(nW, 'paint', [K2m, K2, E7], DN); both(nW, 'paint', [K2m, E7, E8], DN); both(nW, 'paint', [T3, E6, E7], V(1, 0.6, 0)); both(nW, 'paint', [T3, E7, t3], V(1, 0.6, 0)); both(nW, 'dark', [H1, H2, h2, h1], V(0, 0, -1));
    for (const sd of [1, -1] as const) { const m = (p: V3) => (sd > 0 ? p.clone() : X(p)), n = nW.child('elevon', m(H1.clone().lerp(h1, 0.5)), 'aero'); n.add('paint', flat([H1, H2, E5, E6].map(m), UP), flat([h1, h2, E5, E6].map(m), DN)); controls.push({ node: n, axis: m(H2).sub(m(H1)).setY(0).normalize().multiplyScalar(sd), kind: 'aileron', side: sd }); }
    // floor round the bay
    const ed = (z: number) => lerp(K1.x, K2.x, (K1.z - z) / (K1.z - K2.z)); both(nM, 'paint', [V(0, yb, K1.z), K1, V(ed(zA), yb, zA), V(0, yb, zA)], DN); both(nM, 'paint', [V(0, yb, zB), V(ed(zB), yb, zB), K2, K2m], DN); both(nM, 'paint', [V(w, yb, zA), V(ed(zA), yb, zA), V(ed(zB), yb, zB), V(w, yb, zB)], DN); hold(nM, yb, 0.14, zA, zB, w, [0.4], 0.7);
    // intakes behind radar-proof grilles, and slots that spread the heat over a tiled shelf
    both(nE, 'black', [I0, I1, I2, I3], V(0.4, 0.4, 1)); both(nE, 'hole', [T0, T3, t3, t0], V(0, 0, -1)); both(nE, 'hot', [t0, t3, E7, E8], UP);
    if (!lite) for (const sd of [1, -1]) { const m = (p: V3) => (sd > 0 ? p.clone() : X(p)), nn = V(sd * 0.2, 0.45, 1).normalize().multiplyScalar(0.015), k = 6 + s.engine * 2; for (let i = 0; i <= k; i++) { const t = i / k; nE.s('dark', bar(m(I1.clone().lerp(I0, t)).add(nn), m(I2.clone().lerp(I3, t)).add(nn), 0.014, 5)); } for (let i = 0; i <= 5; i++) { const t = i / 5; nE.s('dark', bar(m(I1.clone().lerp(I2, t)).add(nn), m(I0.clone().lerp(I3, t)).add(nn), 0.014, 5)); } for (let i = 0; i <= 8; i++) { const t = i / 8; nE.s('burnt', bar(m(T0.clone().lerp(T3, t)), m(t0.clone().lerp(t3, t)), 0.022, 5)); } }
    if (s.engine > 1) both(nE, 'ceramic', [V(0, 0.312, -3.62), V(1.7, 0.212, -3.3), V(1.72, 0.14, -3.3 - 0.3 * s.engine), V(0, 0.312 - 0.035 * s.engine, -3.62 - 0.3 * s.engine)], UP);
    for (const sd of [1, -1] as const) { // all-moving V-tail on the spine
      const f = new Wing([P(0.26, 0.28, -3.5, 2.3, 0.16), P(0.62, 0.72, -3.95, 2.1, 0.14), P(1.95, 2.35, -5.75, 1.25, 0.05)], sd, { round: 0 }), n = mk(sd > 0 ? 'Left fin' : 'Right fin', 'aero', V(sd * 0.8, 0.9, -1.2)), k = f.u(0.62); n.add('paint', f.slab(0, k, 0, 1)); const r = n.child('ruddervator', f.mid(k, 0.5)); r.add('paint', f.slab(k + 0.01, 1, 0, 1)); controls.push({ node: r, axis: f.mid(1, 0.5).sub(f.mid(k, 0.5)).normalize(), kind: 'ruddervator', side: sd });
      n.add('decal', f.decal(1.3, 0.45, 0.75, 0.75, sd > 0, 0.006, rect(lv.num + s.num)));
    }
    const gy = -2.0; gn('Nose gear', V(0, yb, 4.5), V(-1, 0, 0), leg({ top: V(0, yb + 0.25, 4.5), axle: V(0, gy + 0.28, 4.5), r: 0.28, w: 0.18, door: 1, light: true, steer: true, heavy: 1.1 })); for (const sd of [1, -1]) gn('Main gear', V(sd * 1.25, -0.4, -0.9), V(1, 0, 0), leg({ top: V(sd * 1.2, -0.3, -0.9), axle: V(sd * 1.5, gy + 0.36, -1.0), r: 0.36, w: 0.24, door: sd as 1 | -1, heavy: 1.3 }), sd);
    contact = [V(0, gy, 4.5), V(0, gy, -1.0)]; eye = V(0, 1.12, 2.95);
  } else {
    // ------------------------------------------------------------ all wing: two outlines and two height maps
    const tipX = 12.3, endX = 13.1, TE: [number, number][] = [[0, -5.35], [2.4, -3.77], [4.9, -5.42], [8.4, -3.11], [endX, -6.21]], N0 = 5.2, SW = 0.66;
    const le = (x: number) => { const a = Math.abs(x); return N0 - SW * Math.sqrt(a * a + 0.05) + SW * 0.2236 - (a > tipX ? (a - tipX) * 3.2 : 0); }, te = (x: number) => { const a = Math.abs(x); let i = 1; while (i < TE.length - 1 && a > TE[i][0]) i++; const [x0, z0] = TE[i - 1], [x1, z1] = TE[i]; return lerp(z0, z1, (a - x0) / (x1 - x0)); };
    const zs = (x: number, q: number) => lerp(le(x), te(x), q), foil = (q: number) => (q < 0.34 ? Math.sin((Math.PI / 2) * (q / 0.34)) ** 0.8 : Math.cos((Math.PI / 2) * ((q - 0.34) / 0.66)) ** 1.1), win = (a: number, b: number, c: number, d: number, z: number) => smooth(a, b, z) * (1 - smooth(c, d, z));
    const thick = (x: number) => { const a = Math.abs(x); return a < 4.9 ? lerp(0.66, 0.5, a / 4.9) : a < 8.4 ? lerp(0.5, 0.2, (a - 4.9) / 3.5) : lerp(0.2, 0.07, (a - 8.4) / (endX - 8.4)); };
    const hump = (x: number, z: number) => 0.86 * Math.exp(-((Math.abs(x) / 1.12) ** 2.4)) * win(-5.2, -0.5, 2.6, 4.75, z) ** 0.9, eng = (x: number, z: number) => 0.34 * Math.exp(-((Math.abs(Math.abs(x) - 2.5) / 0.78) ** 4)) * win(-3.9, -1.6, 1.15, 2.3, z), yb = -0.66, zA = 2.85, w = 1.34, rowL = 1.56, zB = zA - rowL * rows;
    const top = (x: number, z: number) => { const q = (le(x) - z) / Math.max(0.01, le(x) - te(x)); return thick(x) * foil(Math.min(1, Math.max(0, q))) + hump(x, z) + eng(x, z); };
    const bot = (x: number, z: number) => { const q = Math.min(1, Math.max(0, (le(x) - z) / Math.max(0.01, le(x) - te(x)))), belly = 0.62 * (1 - smooth(1.5, 3.6, Math.abs(x))) * win(-4.9, -3.75, 3.05, 4.3, z) * smooth(0, 0.09, q) * (1 - smooth(0.885, 1, q)); return Math.max(yb, -(thick(x) * 0.62 * foil(q) + belly)); };
    const xs = [...range(0, 0.6, 6), ...range(0.6, 2.4, 14).slice(1), ...range(2.4, 4.9, 12).slice(1), ...range(4.9, 8.4, 8).slice(1), ...range(8.4, 9, 2).slice(1), ...range(9, 12, 6).slice(1), ...range(12, tipX, 2).slice(1), ...range(tipX, endX, 5).slice(1)], part = (a: number, b: number) => xs.filter((x) => x >= a - 1e-6 && x <= b + 1e-6), qs = range(0, 1, lite ? 18 : 30).map((t) => t ** 1.35), cut = (v: number) => [...qs.filter((q) => q < v - 0.01), v];
    const nM = mk('Hold', 'cargo', V()), nE = mk('Engines', 'engine', V(0, 1.4, 0)), hinge = 0.76;
    for (const sd of [1, -1] as const) {
      const n = mk(sd > 0 ? 'Left wing' : 'Right wing', 'aero', V(sd * 1.6, 0, 0)), flipT = sd > 0, T = (x: number[], q: number[], k: Node) => { k.add('paint', grid((u, v, o) => { const z = zs(v, u); o.set(sd * v, top(v, z), z); }, q, x, { flip: !flipT })); }, B = (x: number[], q: number[], k: Node) => { k.add('paint', grid((u, v, o) => { const z = zs(v, u); o.set(sd * v, bot(v, z), z); }, q, x, { flip: flipT })); };
      const tail = [hinge + 0.006, 0.88, 1], cs: [number, number, string][] = [[5.3, 8.2, 'elevator'], [9, 12, 'aileron']];
      T(part(0, 4.9), qs, n); let u = 4.9; // plain skin, then skin with a flap behind it, and so on out to the tip
      for (const [a, b, name] of cs) { const f = (p: number, q: number) => [p, ...xs.filter((x) => x > p + 0.02 && x < q - 0.02), q]; T(f(u, a), qs, n); B(f(u, a), qs, n); T(f(a, b), cut(hinge), n); B(f(a, b), cut(hinge), n); const pv = V(sd * a, 0, zs(a, hinge)), k = n.child(name, pv); T(f(a + 0.02, b - 0.02), tail, k); B(f(a + 0.02, b - 0.02), tail, k); n.s('dark', grid((p, v, o) => { const z = zs(v, hinge); o.set(sd * v, lerp(bot(v, z), top(v, z), p), z); }, [0, 1], f(a, b), { flip: sd < 0 })); controls.push({ node: k, axis: V(sd * b, 0, zs(b, hinge)).sub(pv).normalize().multiplyScalar(sd), kind: name, side: sd }); u = b; }
      { const f = [u, ...xs.filter((x) => x > u + 0.02)]; T(f, qs, n); B(f, qs, n); }
      // belly, with the hole for the bay
      const under = (x0: number, x1: number, z0: (x: number) => number, z1: (x: number) => number, nz: number) => nM.add('paint', grid((p, v, o) => { const z = lerp(z0(v), z1(v), p); o.set(sd * v, bot(v, z), z); }, range(0, 1, nz).map((t) => (z0 === le && z1 === te ? 0.5 - 0.5 * Math.cos(t * Math.PI) : z0 === le ? t ** 1.5 : t)), [x0, ...xs.filter((x) => x > x0 + 0.02 && x < x1 - 0.02), x1], { flip: flipT }));
      under(w, 4.9, le, te, 44); under(0, w, le, () => zA, 20); under(0, w, () => zB, te, 18);
      // engines buried in the wing: a toothed scoop on top, a cool shelf behind
      const zi = (x: number) => 1.72 - 0.34 * Math.abs(((x - 1.82) / 0.68) % 1 - 0.5) * 2, lip = 0.2 + 0.02 * s.engine, e0 = 1.82, e1 = 3.18, ex = range(e0, e1, 16), rise = (x: number, q: number) => lip * smooth(0, 0.14, (x - e0) / (e1 - e0)) * smooth(0, 0.14, (e1 - x) / (e1 - e0)) * (1 - smooth(0, 1, q));
      nE.add('paint', grid((q, v, o) => { const z = zi(v) - q * 1.9; o.set(sd * v, top(v, z) + 0.006 + rise(v, q), z); }, range(0, 1, 14), ex, { flip: !flipT })); nE.s('hole', grid((q, v, o) => { const z = zi(v) - 0.015; o.set(sd * v, top(v, z) + lerp(0.004, rise(v, 0) * 0.98, q), z); }, [0, 1], ex, { flip: sd < 0 }), grid((q, v, o) => { const z = zi(v) - 0.015; o.set(sd * v, top(v, z) + lerp(0.004, rise(v, 0) * 0.98, q), z); }, [0, 1], ex, { flip: sd > 0 }));
      nE.s('dark', grid((q, v, o) => { const z = zi(v) + 0.62 - q * 0.62; o.set(sd * v, top(v, z) + 0.008, z); }, range(0, 1, 6), range(e0 + 0.1, e1 - 0.1, 10), { flip: !flipT }));
      const zo = -2.15; nE.s('hole', grid((q, v, o) => { const z = zo - q * 0.34; o.set(sd * v, top(v, z) + 0.012, z); }, range(0, 1, 3), range(1.95, 3.05, 8), { flip: !flipT })); nE.s('burnt', grid((q, v, o) => { const z = lerp(zo - 0.34, te(v) + 0.1, q); o.set(sd * v, top(v, z) + 0.01, z); }, range(0, 1, 8), range(1.95, 3.05, 8), { flip: !flipT })); if (s.engine > 1) nE.s('ceramic', grid((q, v, o) => { const z = lerp(zo - 0.5, te(v) + 0.35, q); o.set(sd * v, top(v, z) + 0.016, z); }, range(0, 1, 8), range(s.engine > 2 ? 2.02 : 2.2, s.engine > 2 ? 2.98 : 2.8, 6), { flip: !flipT }));
      // windows
      for (const [a, b, z0, z1, sk] of [[0.035, 0.4, 3.98, 3.42, 0.28], [0.45, 0.8, 3.86, 3.2, 0.62]]) nM.s('visor', grid((p, v, o) => { const z = lerp(z0, z1, p) - (v - a) * sk; o.set(sd * v, top(v, z) + 0.014, z); }, range(0, 1, 6), range(a, b, 6), { flip: !flipT }));
      n.add('decal', grid((p, v, o) => { const x = lerp(6.1, 7.2, sd > 0 ? v : 1 - v), z = zs(6.65, 0.42) + 0.55 - p * 1.1; o.set(sd * x, top(x, z) + 0.01, z); }, range(0, 1, 5), range(0, 1, 5), { flip: false, uv: (p, v) => { const r = rect(sd > 0 ? lv.badge : lv.num + s.num); return [lerp(r[0], r[2], 1 - v), lerp(r[3], r[1], p)]; } }));
    }
    hold(nM, yb, 0.5, zA, zB, w, [0.38, 0.96], 0.6, top); nM.s('visor', ball(0.16, V(0.5, bot(0.5, 3.6), 3.6), V(1, 0.6, 1), 14));
    const gy = -2.3; gn('Nose gear', V(0, yb, 3.35), V(-1, 0, 0), leg({ top: V(0, yb + 0.35, 3.35), axle: V(0, gy + 0.32, 3.35), r: 0.32, w: 0.18, twin: true, door: 1, light: true, steer: true, heavy: 1.3 }));
    for (const sd of [1, -1]) for (const dz of [0.48, -0.48]) gn('Main gear', V(sd * 2.2, -0.4, -1.6), V(1, 0, 0), leg({ top: V(sd * 2.2, -0.3, -1.6), axle: V(sd * 2.35, gy + 0.42, -1.6 + dz), r: 0.42, w: 0.22, twin: true, door: dz > 0 ? (sd as 1 | -1) : 0, heavy: 1.5 }), sd);
    contact = [V(0, gy, 3.35), V(0, gy, -1.6)]; eye = V(0.24, top(0.24, 3.2) - 0.18, 3.2); zN = N0; zT = -6.2;
  }
  return finishAircraft(nodes, kit.paint(lv, zN, zT, 1.2), kit, true, { props: [], controls, gear, swing: [], nozzles: [], bay, flames: [], contact, fixedGear: false, smoke: [], dropped: 0, stores, wingKg: 0, rack, muzzles: [], headroom: 1, inside: inner, swivel: [], lift: [], fold: [], hook: [], probe: [], eye, tip: null, turrets: [] });
}
