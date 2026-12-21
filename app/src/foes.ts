// The other side's planes, kept simple because you mostly see them small: three fighters from three eras and a bomber. Nose to +z.
import * as THREE from 'three';
import { V, Loft, Wing as Foil, ball, box, cap, merge, range, revolve, tube, type Geo } from './geo';
import { solid, type PalKey } from './materials';

export type Foe = 'swept' | 'dart' | 'twin' | 'bomber';
const cache = new Map<string, THREE.BufferGeometry>();
export function foeGeo(kind: Foe, ace = false): THREE.BufferGeometry {
  const id = kind + ace; if (cache.has(id)) return cache.get(id)!;
  const S: Geo[] = [], a = (k: PalKey, ...g: Geo[]) => g.forEach((q) => S.push(solid(q, k))), top: PalKey = ace ? 'dark' : { swept: 'lgrey', dart: 'lgrey', twin: 'sea', bomber: 'tan' }[kind] as PalKey, under: PalKey = ace ? 'grey' : 'lgrey', mark: PalKey = ace ? 'yellow' : 'red';
  const wing = (st: { x: number; y: number; z: number; ch: number; th: number }[], from = 0.82) => { for (const s of [1, -1] as const) { const w = new Foil(st, s, { round: 0.1 }); a(top, w.slab(0, from, 0, 1)); a(mark, w.slab(from, 1, 0, 1)); } }, fin = (st: { x: number; y: number; z: number; ch: number; th: number }[], at: THREE.Vector3, lean = 0) => { const w = new Foil(st, 1), m = new THREE.Matrix4().makeRotationZ(Math.PI / 2 - lean).setPosition(at); a(top, w.slab(0, 0.72, 0, 1).applyMatrix4(m)); a(mark, w.slab(0.72, 1, 0, 1).applyMatrix4(m)); };
  if (kind === 'swept') { // a stubby barrel with a hole in the front
    const f = new Loft([{ z: 4.6, w: 0.5, t: 0.5 }, { z: 3.4, w: 0.68, t: 0.7 }, { z: 0.5, w: 0.82, t: 0.84 }, { z: -3, w: 0.66, t: 0.68 }, { z: -4.9, w: 0.46, t: 0.48 }]); a(top, ...f.skin(range(4.6, -4.9, 22), { na: 28 })); a('hole', cap(f.ring(4.58, 24), V(0, 0, 1))); a('burnt', cap(f.ring(-4.9, 24), V(0, 0, -1))); a(mark, revolve([[4.66, 0.47], [4.6, 0.52], [4.3, 0.56]], 24)); a('visor', ball(0.5, V(0, 0.72, 1.9), V(0.7, 0.75, 2), 12));
    wing([{ x: 0.6, y: 0, z: 1.9, ch: 2.7, th: 0.28 }, { x: 4.7, y: -0.12, z: -1.6, ch: 1.6, th: 0.12 }]); fin([{ x: 0, y: 0, z: 0, ch: 2.5, th: 0.2 }, { x: 2.4, y: 0, z: -1.9, ch: 1.1, th: 0.08 }], V(0, 0.5, -2.2)); for (const s of [1, -1] as const) a(top, new Foil([{ x: 0.1, y: 1.6, z: -3.4, ch: 1.1, th: 0.1 }, { x: 1.7, y: 1.62, z: -4.4, ch: 0.6, th: 0.05 }], s).slab(0, 1, 0, 1));
  } else if (kind === 'dart') { // a tube with a cone in its mouth and a small delta
    const f = new Loft([{ z: 6.2, w: 0.44, t: 0.44 }, { z: 4.6, w: 0.6, t: 0.62 }, { z: 1.4, w: 0.68, t: 0.82, b: 0.68 }, { z: -3.2, w: 0.68, t: 0.8, b: 0.68 }, { z: -6, w: 0.52, t: 0.54 }]); a(top, ...f.skin(range(6.2, -6, 24), { na: 28 })); a('hole', cap(f.ring(6.18, 24), V(0, 0, 1))); a('radome', revolve([[7.4, 0], [6.6, 0.2], [6.1, 0.32]], 18)); a(mark, revolve([[6.25, 0.43], [6.15, 0.46], [5.7, 0.5]], 22)); a('burnt', cap(f.ring(-6, 24), V(0, 0, -1))); a('visor', ball(0.45, V(0, 0.62, 3.6), V(0.8, 0.8, 1.9), 12)); a('steel', tube(0.03, 8.4, 6.4, 6));
    wing([{ x: 0.5, y: 0, z: 2.1, ch: 5.1, th: 0.24 }, { x: 3.6, y: 0, z: -2.6, ch: 0.5, th: 0.05 }]); fin([{ x: 0, y: 0, z: 0, ch: 3.2, th: 0.2 }, { x: 2.3, y: 0, z: -2.3, ch: 1.2, th: 0.07 }], V(0, 0.7, -2.6)); for (const s of [1, -1] as const) { a(top, new Foil([{ x: 0.5, y: 0, z: -4.2, ch: 1.6, th: 0.1 }, { x: 2, y: 0, z: -5.8, ch: 0.7, th: 0.04 }], s).slab(0, 1, 0, 1)); a('white', tube(0.08, 1.2, -1.4, 8).translate(s * 2.4, -0.35, -0.6)); }
  } else if (kind === 'twin') { // blended body, two engines, two fins
    const f = new Loft([{ z: 8.4, y: 0.1, w: 0.04, t: 0.04 }, { z: 7, y: 0.14, w: 0.42, t: 0.4 }, { z: 5, y: 0.3, w: 0.56, t: 0.66 }, { z: 2, y: 0.3, w: 1.0, t: 0.6, b: 0.4 }, { z: -2, y: 0.2, w: 1.7, t: 0.5, b: 0.3, n: 2.8 }, { z: -6, y: 0.15, w: 1.3, t: 0.3, b: 0.22, n: 3 }]); a(top, ...f.skin(range(8.4, -6, 26), { na: 32 })); a('radome', revolve([[8.6, 0], [8.2, 0.14], [7.4, 0.34]], 18).translate(0, 0.12, 0)); a('visor', ball(0.5, V(0, 0.98, 4.2), V(0.8, 0.9, 2), 12));
    for (const s of [1, -1] as const) { a(under, box(0.85, 0.9, 5.4, V(s * 1.15, -0.35, 0.2), [0.05, 0, 0])); a('hole', box(0.72, 0.74, 0.1, V(s * 1.15, -0.2, 2.94))); a('grey', tube(0.52, -2.4, -7.2, 18).translate(s * 1.15, -0.1, 0)); a('burnt', revolve([[-7.15, 0.5], [-6.8, 0]], 16).translate(s * 1.15, -0.1, 0)); fin([{ x: 0, y: 0, z: 0, ch: 2.9, th: 0.18 }, { x: 2.7, y: 0, z: -1.8, ch: 1.3, th: 0.06 }], V(s * 1.75, 0.3, -3.2), s * 0.06); a(top, new Foil([{ x: 1.8, y: 0, z: -4.6, ch: 2.2, th: 0.12 }, { x: 4, y: 0, z: -6.4, ch: 0.9, th: 0.05 }], s).slab(0, 1, 0, 1)); a('white', tube(0.09, 1.6, -1.6, 8).translate(s * 4.2, -0.35, -0.4)); }
    wing([{ x: 0.8, y: 0.25, z: 4.4, ch: 6.6, th: 0.2 }, { x: 1.9, y: 0.22, z: 1.6, ch: 4.6, th: 0.26 }, { x: 6.4, y: 0.16, z: -2.2, ch: 1.5, th: 0.08 }]);
  } else { // a fat twin-jet bomber with a gunner in the tail
    const f = new Loft([{ z: 11, y: 0, w: 0.5, t: 0.5 }, { z: 9.6, w: 1.1, t: 1.1 }, { z: 6, w: 1.35, t: 1.4 }, { z: -5, w: 1.3, t: 1.35 }, { z: -10.5, y: 0.5, w: 0.6, t: 0.6 }]); a(top, ...f.skin(range(11, -10.5, 24), { na: 30 })); a('visor', ball(0.75, V(0, 0.15, 10.5), V(0.9, 0.9, 0.8), 14), box(1.5, 0.5, 1.4, V(0, 1.15, 8.4), [0.35, 0, 0]), ball(0.5, V(0, 0.5, -10.5), V(1, 1, 0.9), 12)); for (const s of [1, -1]) a('dark', tube(0.04, -10.8, -12, 6).translate(s * 0.16, 0.5, 0));
    wing([{ x: 1, y: 0.2, z: 3.4, ch: 5, th: 0.5 }, { x: 15.5, y: 0.1, z: -5.2, ch: 2.2, th: 0.16 }], 0.9); fin([{ x: 0, y: 0, z: 0, ch: 4.4, th: 0.3 }, { x: 4.8, y: 0, z: -2.6, ch: 2, th: 0.12 }], V(0, 1, -5.6)); for (const s of [1, -1] as const) { a(top, new Foil([{ x: 0.4, y: 1.6, z: -7.2, ch: 2.6, th: 0.2 }, { x: 6, y: 1.8, z: -9, ch: 1.3, th: 0.08 }], s).slab(0, 1, 0, 1)); a('grey', revolve([[5, 0.72], [3.6, 0.95], [-2, 0.9], [-4, 0.55]], 18).translate(s * 2.4, 0, 0)); a('hole', revolve([[4.95, 0.7], [4.6, 0]], 16).translate(s * 2.4, 0, 0)); a('burnt', revolve([[-3.95, 0.52], [-3.7, 0]], 16).translate(s * 2.4, 0, 0)); }
  }
  const g = merge(S); cache.set(id, g); return g;
}
/** A crate under a parachute. */
export function crateGeo() { if (cache.has('crate')) return cache.get('crate')!; const c: Geo[] = [solid(box(2, 1.7, 2, V(0, 0, 0)), 'crate'), solid(box(2.06, 0.22, 2.06, V(0, 0.2, 0)), 'dark'), solid(revolve([[8.4, 0], [8.1, 1.8], [7, 3.2], [5.6, 3.7]], 22).rotateX(-Math.PI / 2), 'white'), solid(revolve([[7.95, 1.9], [7.2, 3.1]], 22).scale(1.02, 1.02, 1).rotateX(-Math.PI / 2), 'orange')]; for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) c.push(solid(box(0.05, 5.6, 0.05, V(x * 1.6, 3.2, z * 1.6), [z * 0.32, 0, -x * 0.32]), 'dark')); const g = merge(c); cache.set('crate', g); return g; }

/** How each kind of enemy fighter flies. wi: its best turn, rad/s, at corner speed vc (a share of its top speed); slower it has less lift, faster it hits its g limit.
 *  A: how hard the engine pulls, m/s², at full throttle from a standstill. B: speed lost each second in its hardest turn, m/s². Where those meet is the turn it can keep up. */
export interface Perf { wi: number; vc: number; A: number; B: number }
export const PERF: Record<Foe | 'drone', Perf> = {
  /** early swept-wing jet: turns well and keeps it up, slow to pick up speed */ swept: { wi: 0.46, vc: 0.6, A: 9, B: 10 },
  /** delta: fast and quick to accelerate, but a hard turn soaks up its speed. It slashes and runs */ dart: { wi: 0.4, vc: 0.7, A: 14, B: 24 },
  /** big twin: turns hard and has the power to keep turning */ twin: { wi: 0.48, vc: 0.6, A: 16, B: 15 },
  bomber: { wi: 0.2, vc: 0.7, A: 6, B: 8 },
  drone: { wi: 0.4, vc: 0.6, A: 9, B: 11 },
};
