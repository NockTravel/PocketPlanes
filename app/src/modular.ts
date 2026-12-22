// The one modular airframe behind every combat and aerobatic plane.
import * as THREE from 'three';
import { V, M, Loft, Wing, ball, bar, box, cap, clamp, grid, lerp, range, revolve, smooth, strut, tube, SWING, type Geo, type Sta, type V3, type WSta } from './geo';
import { LIVERIES, type Kit } from './materials';
import { settle } from './rules';
import { clip, fits, hang, has, points, type Load, type Slot } from './points';
import { DETAIL, HINGE, Node, Pre, STORE_KG, barrel, carveTub, cockpit, controlWing, core, fanFace, gatling, leg, nozzle, pod, propeller, pylon, rect, store, type CockpitOpt, type Prop, type StoreKey, type Zone } from './parts';

export type Engine = 'prop' | 'turbofan' | 'turbojet' | 'afterburner' | 'vector' | 'ramjet';
/** Engine layout. One engine: nose, tail1. Two: tail2 side by side, apart in their own ducts under the body, stack, wing, dorsal, boom (twin fuselage), pushpull. */
export type Loc = 'nose' | 'tail1' | 'tail2' | 'apart' | 'stack' | 'wing' | 'dorsal' | 'boom' | 'pushpull';
export type Intake = 'nose' | 'chin' | 'cheek' | 'dorsal' | 'shoulder';
export type WingShape = 'straight' | 'ellipse' | 'taper' | 'strake' | 'biplane' | 'swept' | 'delta' | 'double' | 'cropped' | 'forward' | 'swing' | 'diamond' | 'lambda';
export type Fins = 'single' | 'ttail' | 'cross' | 'twin' | 'canted' | 'vtail' | 'tailless' | 'none';
export interface Modular {
  kind: 'modular'; role: 'combat' | 'aerobatic'; livery: string; num: number;
  /** 1 warbird, 2 jet age, 3 modern. The body never changes shape because of another upgrade; only its nose and tail ends adapt to the engine. */
  body: 1 | 2 | 3;
  engine: Engine; stage: 1 | 2 | 3; loc: Loc; intake: Intake;
  wing: WingShape; fins: Fins; canards: boolean; ventral: boolean; seat: 'fwd' | 'mid' | 'aft'; sweep: number;
  gun: 'none' | 'mg' | 'cannon' | 'rotary'; missile: 'none' | 'heat' | 'radar' | 'long'; missiles: number; bomb: 'none' | 'iron' | 'guided' | 'glide' | 'rockets'; bombs: number; tanks: boolean;
  /** what hangs where. The five fields before this only describe presets; once read, this is the loadout */ pts?: Partial<Record<Slot, Load>>;
  armour: boolean; flares: boolean; jammer: boolean; turret: boolean; /** what looks ahead besides the radar: a long-range camera, an infrared tracker, or both */ sensor?: 'none' | 'camera' | 'irst' | 'both'; /** takes the radar plane's picture over a datalink */ link?: boolean;
  radar: 0 | 1 | 2 | 3; /** where it flies from */ ops: 'runway' | 'carrier' | 'vertical' | 'rough'; /** share of full internal fuel at take-off */ fuel: number; /** can take fuel from a tanker */ probe: boolean;
  crew: 'solo' | 'two' | 'computer'; /** with a second seat: side by side under one wide canopy instead of one behind the other (F-111, Su-34) */ abreast?: boolean; /** who flies with you. Left out, it follows the crew: AI drones need someone or something to direct them */ mates?: Mate; /** holds together past the stall on vectored thrust */ agile?: boolean; /** stiffer wings and a radar that follows the ground, for going in low */ low?: boolean; /** where a prop in the nose keeps its radiator */ scoop?: 'chin' | 'belly' | 'wings'; /** the glass, or a raised back that runs from behind the seat to the fin */ canopy?: 'framed' | 'bubble' | 'spine'; /** keeps the looks of its time when everything is upgraded */ classic?: boolean; stealth: boolean; supercruise: boolean; smoke: boolean;
}

/** Parts that only some planes have: swivelling nozzles and lift doors, wing folds, hook and refuelling probe. */
export interface Extras { swivel: Moving[]; lift: Moving[]; fold: Moving[]; hook: Moving[]; probe: Moving[]; turrets?: Turret[]; /** pilot's eye, and the tip of the probe */ eye: V3; tip: V3 | null; /** every hardpoint on the plane, loaded or not. side is 1 on the plane's left */ spots?: { id: Slot; side: number; at: V3 }[]; /** only seen while the bay doors are open */ inside?: Node[] }
export type Mate = 'none' | 'wingman' | 'ai' | 'fleet';
/** A gun turret. It swings from rest to aim anywhere within reach of mid: the cosine has to beat min. r is how far out the muzzles are. */
export interface Turret { node: Node; at: V3; rest: V3; mid: V3; min: number; r: number }
export interface Moving { node: Node; axis: V3; kind: string; side: number }
export interface Aircraft extends Extras {
  group: THREE.Group; body: THREE.Group; nodes: Node[]; props: Prop[]; controls: Moving[]; gear: Moving[]; swing: Moving[]; nozzles: Moving[]; bay: Moving[]; flames: Node[];
  /** weapons and tanks that can leave the plane, and where the guns fire from */
  rack: { key: StoreKey; node: Node; wing: boolean; out: boolean }[]; muzzles: V3[]; /** clear air above the tallest helmet */ headroom: number;
  contact: [V3, V3]; fixedGear: boolean; paint: THREE.MeshPhysicalMaterial; size: { len: number; span: number; height: number }; smoke: V3[]; dropped: number; stores: StoreKey[]; /** load hung under the wings, kg */ wingKg: number;
  /** turns while flying */ dish?: Node;
  dispose(): void;
}

/** The two stealth wings grow out of a chine along the body instead of bolting on at the side. */
export const blended = (s: Modular) => s.wing === 'diamond' || s.wing === 'lambda';

/** Keeps a spec buildable: returns a corrected copy. */
export function normalise(a: Modular): Modular {
  const s = { ...a };
  if (s.role === 'aerobatic') Object.assign(s, { gun: 'none', missile: 'none', bomb: 'none', tanks: false, armour: false, flares: false, jammer: false, turret: false, radar: 0, stealth: false });
  if (!['carrier', 'vertical', 'rough'].includes(s.ops)) s.ops = 'runway';
  s.agile = !!s.agile; s.low = !!s.low && s.role !== 'aerobatic';
  s.mates = s.role === 'aerobatic' ? 'none' : s.mates ?? (s.body === 1 || s.crew === 'solo' ? 'wingman' : 'ai');
  s.fuel = [0.25, 0.5, 0.75].includes(s.fuel) ? s.fuel : 1; s.probe = !!s.probe; s.abreast = !!s.abreast && s.crew === 'two' && s.body > 1 && s.loc !== 'boom'; s.sensor = s.stage > 1 && ['camera', 'irst', 'both'].includes(s.sensor!) && s.role !== 'aerobatic' ? s.sensor : 'none'; s.link = !!s.link && s.stage > 1 && s.role !== 'aerobatic';
  if (!s.pts) s.pts = hang(s, [...(s.tanks ? [['tank', 1]] : []), ...(s.bomb === 'guided' ? [['pod', 1]] : []), ...(s.bomb !== 'none' ? [[s.bomb, s.bombs]] : []), ...(s.missile !== 'none' ? [[s.missile, s.missiles]] : []), ...(s.jammer ? [['jammer', 1]] : [])] as [StoreKey, number][]);
  const t = settle({ ...s, pts: clip(s, s.pts) }); t.pts = clip(t, t.pts); t.tanks = has(t.pts, 'tank'); t.jammer = has(t.pts, 'jammer');
  return t;
}

type P5 = [z: number, w: number, t: number, b: number, n: number];
interface Tier {
  /** how far the wing has been set back */ back?: number;
  k: number; kp: number; kf: number; cs: number; fw: number; zc: Record<'fwd' | 'mid' | 'aft', number>; nose: number; A: P5; B: P5; C: P5; D: P5; zT: number; zShut: number; r0: [number, number, number];
  wz: number; wy: number; zi: number; zM: number; zG: number; c3: number; can: { front: number; back: number; width: number; height: number; tub: number };
}
/** The three bodies. Cockpit, wing and tail positions belong to the body, so they stay put whatever engine goes in. */
function tier(s: Modular): Tier {
  const a = s.role === 'aerobatic', early = s.body === 2 && !a && s.engine !== 'prop', /* first jets: short and deep */ L = early ? 0.89 : a || s.engine === 'prop' ? (s.body === 3 ? 0.84 : 0.91) : 1, g = early ? 1.14 : a ? 0.9 : 1, m = (q: P5): P5 => [q[0] * (s.body === 1 ? 1 : L), q[1] * g, q[2] * g, q[3] * g, q[4]];
  if (s.body === 1) return { k: a ? 0.82 : 0.92, kp: a ? 0.705 : 0.79, kf: a ? 0.656 : 0.736, cs: 0.8, fw: 1.25, zc: { fwd: 0.4, mid: -0.2, aft: -1.75 + (s.crew === 'two' ? 0.85 : 0) }, nose: 3.25, A: m([1.3, 0.52, 0.52, 0.66, 2.3]), B: m([0.1, 0.54, 0.56, 0.68, 2.4]), C: m([-1.4, 0.5, 0.56, 0.6, 2.3]), D: m([-3.1, 0.47, 0.5, 0.48, 2.1]), zT: a ? -4.6 : -5.1, zShut: a ? -4.9 : -5.7, r0: [0.4, 0.62, 0.4], wz: a ? 1.25 : 1.45, wy: blended(s) ? -0.04 : -0.38 * g, zi: 1.6, zM: -0.5, zG: 1.95, c3: -2.9, can: { front: 1.0, back: 1.2, width: 0.37, height: 0.46, tub: 0.53 } };
  if (s.engine === 'prop' && (s.loc === 'nose' || s.loc === 'pushpull')) { // an engine in the nose wants a short plane around it: pilot right behind, low wing under the seat, long slim tail
    const n = s.body === 3, q = (a ? 0.9 : 1) * (n ? 1 : 0.96), e = (x: P5): P5 => [x[0] * q, x[1] * g, x[2] * g, x[3] * g, x[4]];
    return { k: 0.84 * q, kp: (n ? 1.04 : 1) * q, kf: 0.84 * q, cs: 0.85, fw: 2.5 * q, zc: { fwd: 1.2 * q, mid: 0.75 * q, aft: -0.25 * q }, nose: 4.6 * q, A: e([1.5, 0.52, 0.55, 0.66, 2.2]), B: e([0.2, 0.55, 0.58, 0.68, 2.3]), C: e([-1.3, 0.53, 0.55, 0.6, 2.3]), D: e([-3.2, 0.42, 0.44, 0.44, 2.1]), zT: -5.4 * q, zShut: -5.9 * q, r0: n ? [0.3, 0.3, 0.3] : [0.42, 0.62, 0.42], wz: 1.85 * q, wy: blended(s) ? -0.04 : -0.36 * g, zi: 1.6, zM: -0.4 * q, zG: 2.25 * q, c3: -2.6 * q, can: { front: 1.2, back: 1.45, width: 0.4, height: 0.52, tub: 0.55 } };
  }
  if (s.body === 2) return { k: 0.88 * L, kp: early ? 0.86 : 0.88 * L, kf: early ? 0.8 : 0.86 * L, cs: early ? 0.98 : 0.9, fw: 4.1 * L, zc: { fwd: 2.95 * L, mid: 1.85 * L, aft: 0.25 * L }, nose: 5.7 * L, A: m([3.3, 0.55, 0.53, 0.58, 2.1]), B: m([1.6, 0.62, 0.61, 0.64, 2.2]), C: m([-0.4, 0.67, 0.65, 0.65, 2.2]), D: m([-2.9, 0.64, 0.62, 0.62, 2.1]), zT: -5.3 * L, zShut: -5.8 * L, r0: [0.42, 0.64, 0.42], wz: 1.9 * L, wy: -0.04, zi: 2.05 * L, zM: -1.15 * L, zG: 2.9 * L, c3: -2.45 * L, can: { front: 1.15, back: 1.35, width: 0.4, height: 0.48, tub: 0.55 } };
  return { k: L, kp: L, kf: L, cs: 1, fw: 5.75 * L, zc: { fwd: 4.35 * L, mid: 2.9 * L, aft: 0.95 * L }, nose: 7.0 * L, A: m([4.35, 0.57, 0.54, 0.62, 2.1]), B: m([2.4, 0.66, 0.64, 0.68, 2.3]), C: m([-0.4, 0.8, 0.7, 0.7, 2.3]), D: m([-3.2, 0.8, 0.68, 0.68, 2.2]), zT: -6.3 * L, zShut: -6.7 * L, r0: [0.44, 0.66, 0.46], wz: 2.1 * L, wy: s.stealth || blended(s) ? 0.02 : 0.2, zi: 2.5 * L, zM: -1.75 * L, zG: 3.7 * L, c3: -2.7 * L, can: { front: 1.3, back: 1.45, width: 0.43, height: s.stealth ? 0.42 : 0.5, tub: 0.56 } };
}

interface Frame { T: Tier; zN: number; zT: number; zc: number; body: Loft; k: number; /** warbird proportions */ wb: boolean; /** prop in the nose */ ne: boolean; fw: number; wz: number; wy: number; bw: number; radome: number; re: number; ex: [number, number][]; belly: (z: number) => number; r0: number; dw: number }

function frame(s: Modular): Frame {
  const T = tier(s), aero = s.role === 'aerobatic', wd = aero ? 0.9 : 1, f = s.stealth ? 1 : 0, sc = s.supercruise ? 1 : 0, two = s.crew === 'two', ab = s.abreast ? 1 : 0, /* side by side: a broad, flatter nose */ fx = 1 + 0.16 * f, { k, cs } = T;
  const twin = s.loc === 'tail2', stack = s.loc === 'stack', ne = s.engine === 'prop' && (s.loc === 'nose' || s.loc === 'pushpull'), inT = s.loc === 'tail1' || twin || stack, push = s.engine === 'prop' && (s.loc === 'tail1' || s.loc === 'pushpull'), jetT = inT && !push;
  const zc = T.zc[s.seat], zT = (inT || push ? T.zT : T.zShut) - sc * 0.6 * k + (s.fins === 'none' ? (push ? 0.8 : 1.9) : s.fins === 'tailless' ? 0.6 : 0) * k, intake = s.intake === 'nose' && inT && !ne;
  { // Set the wing back. With a tailplane it stops just ahead of it; with no tailplane it runs back to the end of the body, and the body itself is shorter.
    const te = T.wz - { straight: 2.9, ellipse: 3.1, taper: 3.05, strake: 4.1, biplane: 2.35, swept: 3.35, delta: 5.85, double: 5.9, cropped: 5.1, forward: 4, swing: 4.4, diamond: 6.05, lambda: 7.05 }[s.wing] * T.kp, bare = s.fins === 'none' || s.fins === 'tailless', wb = s.body === 1;
    const stabLE = wb ? zT + (inT || push ? 1.6 : 1.95) - 0.45 * T.kf : zT + (inT || push ? 2.75 : 2.5) * k - T.kf, want = wb ? 0.3 : ne ? 0.2 : blended(s) ? 0.4 : s.wing === 'swing' ? 0.5 : s.body === 2 ? 0.55 : s.wing === 'forward' ? 1.3 : ['swept', 'straight', 'ellipse', 'taper'].includes(s.wing) ? 0.85 : 0.7;
    const back = s.fins === 'none' ? (push ? clamp(te - zT - 0.35 * k, 0, 1.6 * k) : clamp(te - zT + 0.8 * k, 0.8 * k, 2.1 * k)) : bare ? clamp(te - zT - 0.5 * k, 0.6 * k, 1.9 * k) : s.fins === 'vtail' || s.fins === 'ttail' || s.fins === 'cross' ? want : Math.min(want, Math.max(0.1, te - stabLE - 0.15 * k));
    T.wz -= back; T.zM -= back * 0.55; T.back = back;
  }
  const rr = [0.3, 0.34, 0.42, 0.47][s.radar] * (f ? 1.05 : 1) * (0.5 + cs / 2), rl = [1.2, 1.35, 1.75, 1.95][s.radar] * (0.3 + 0.7 * k);
  const slimNose = ne && s.body === 3, len = slimNose ? 2.15 * (aero ? 0.92 : 1) : [1.8, 1.35, 2.1][s.stage - 1], r0 = slimNose ? 0.3 : T.r0[s.stage - 1]; // the modern body only takes turboprops, behind a long tapered nose
  const tip = intake ? T.nose - 0.35 * k + sc * 0.5 + (s.seat === 'fwd' ? 0.25 : 0) : Math.max(T.nose + sc * 0.7 * k + (two && !T.zM ? 0 : 0), zc + T.can.front + 0.16 + rl + (s.radar === 3 ? 0.3 : 0.12));
  const zN = ne ? T.fw + len : intake ? tip - 1.1 * k : tip;
  const re = twin || stack ? 0.47 * wd * cs : ({ prop: 0.2, turbofan: 0.6, turbojet: 0.48, afterburner: 0.54, vector: 0.56, ramjet: 0.6 }[s.engine] + (jetT ? s.stage * 0.015 : 0)) * wd * (push ? 1 : cs);
  const apart = twin && blended(s) ? 1.22 : 1, st: Sta[] = [];
  if (ne) {
    const fat = s.stage === 2 ? 1.12 : 1;
    if (slimNose) st.push({ z: zN, w: r0, t: r0, b: r0 }, { z: zN - 0.5, w: 0.39, t: 0.37, b: 0.45 }, { z: zN - 1.3, w: 0.5, t: 0.46, b: 0.6, n: 2.1 });
    else st.push({ z: zN, w: r0, t: r0, b: r0 }, { z: zN - 0.35, w: r0 * 1.06, t: r0 * 1.04, b: r0 * 1.12 });
    if (s.body === 1) st.push({ z: T.A[0], w: T.A[1] * fat, t: T.A[2] * fat, b: T.A[3] * fat, n: 2.3 }, { z: T.B[0], w: T.B[1] * fat, t: T.B[2], b: T.B[3], n: 2.4 });
    else st.push({ z: T.fw, w: Math.max(r0 * 1.02, T.A[1] * 0.97), t: Math.max(r0 * 0.98, T.A[2] * 0.96), b: Math.max(r0 * 1.08, T.A[3]), n: 2.1 });
  } else if (intake) {
    st.push({ z: zN, w: T.A[1] * 0.88, t: T.A[1] * 0.88, y: -0.05 }, { z: zN - 0.6 * k, w: T.A[1] * 1.01, t: T.A[1], y: -0.04 });
  } else {
    const p = s.body < 3 || aero ? 1.5 : 1.85;
    for (const q of [0, 0.03, 0.1, 0.22, 0.4, 0.62, 0.82, 1]) { const r = rr * Math.max(0.03, 1 - (1 - q) ** p); st.push({ z: zN - q * rl, y: s.body === 1 ? -0.06 : -0.13, w: r * fx * (1 + 0.1 * f) * (1 + 0.42 * ab * Math.min(1, q * 1.6)), t: r * (1 - 0.12 * f) * (1 - 0.05 * ab), f: f * 0.9, n: ab ? 2.3 : 2 }); }
  }
  const put = (q: Sta) => { if (st[st.length - 1].z - q.z > 0.28) st.push(q); }, area = 1 - 0.13 * sc, slim = inT || ne ? 1 : 0.94, tw = cs * wd;
  put({ z: Math.min(T.A[0], zN - rl - 0.5 * k), w: T.A[1] * fx * (1 + 0.55 * ab), t: T.A[2], b: T.A[3], f: f * 0.9, n: T.A[4] + 0.4 * ab });
  put({ z: T.B[0], w: (twin ? 0.76 * tw : T.B[1]) * fx * (1 + 0.38 * ab), t: T.B[2], b: T.B[3], f: f * 0.9, n: T.B[4] + 0.3 * ab });
  const cw = (twin ? 1.05 * tw : T.C[1]) * fx * area * slim * (1 + 0.1 * ab);
  put({ z: T.C[0], w: cw, t: T.C[2], b: T.C[3], f: f * 0.8, n: twin ? 2.9 : T.C[4], tr: twin ? 0.06 : 0 });
  let dw = T.D[1];
  if (twin) { dw = 1.2 * tw * fx * (0.5 + apart / 2); put({ z: T.D[0], w: dw, t: 0.62 * tw, b: 0.62 * tw, f: f * 0.5, n: 3.1, tr: apart > 1 ? 0.4 : 0.2 }); put({ z: zT, w: 1.04 * tw * apart, t: 0.55 * tw, b: 0.55 * tw, n: 3.2, tr: apart > 1 ? 0.62 : 0.36 }); }
  else if (stack) { // one engine above the other: a tall, slab-sided tail
    const h = re * 2.04; dw = Math.max(T.D[1] * 0.92, re * 1.12) * fx;
    put({ z: T.D[0] + 0.6 * k, w: dw * 1.02, t: h * 0.96, b: h * 0.98, y: -0.08, n: 2.7, ts: 0.06 }); put({ z: T.D[0] - 0.7 * k, w: dw, t: h, b: h, y: -0.1, n: 2.7, ts: 0.12 }); put({ z: zT, w: re + 0.03, t: h, b: h, y: -0.1, n: 2.5, ts: 0.26 });
  }
  else if (jetT) { dw = Math.max(T.D[1], re * 1.06) * fx; put({ z: T.D[0], w: dw, t: Math.max(T.D[2], re * 1.05), b: Math.max(T.D[3], re * 1.05), f: f * 0.5, n: T.D[4] }); put({ z: zT, w: re + 0.015, t: re + 0.015 }); }
  else if (push) { put({ z: T.D[0] + 0.5 * k, w: T.D[1] * 0.84, t: T.D[2] * 0.95, b: T.D[3] * 0.9, n: 2.2 }); put({ z: zT, w: 0.24, t: 0.24 }); }
  else if (s.body === 1) { put({ z: zT + 1.9, w: 0.28 * wd, t: 0.4, b: 0.36 * wd }); put({ z: zT, w: 0.05, t: 0.18, b: 0.1 }); }
  else { put({ z: T.D[0] - 0.2 * k, w: T.D[1] * 0.64 * fx, t: T.D[2] * 0.82, b: T.D[3] * 0.7, f: f * 0.5 }); put({ z: zT + 0.4, w: 0.15, t: 0.2, b: 0.16, y: 0.12 }); put({ z: zT, w: 0.03, t: 0.05, y: 0.14 }); }
  const body = new Loft(st), ex: [number, number][] = twin ? [[0.53 * tw * apart, 0], [-0.53 * tw * apart, 0]] : stack ? [[0, re * 1.02 - 0.1], [0, -re * 1.02 - 0.1]] : [[0, 0]];
  return { T, zN, zT, zc, body, k, wb: s.body === 1, ne, fw: T.fw, wz: T.wz, wy: T.wy, bw: cw * 0.98, radome: ne || intake ? 0 : rl, re, ex, belly: (z) => { const q = body.at(z); return q.y - q.b; }, r0, dw };
}

/** Leading edge of a modern swing wing: spread, and swept right back. The rig turns the panel by the difference. */
const SPREAD = 0.3, SWEPT = SPREAD + SWING;
/** The pivot sits the same distance behind both leading edges, the fixed shoulder's and the moving panel's. Both then touch one circle round it, and the panel's edge runs out of the shoulder's with no step at any angle.
 *  All metres: x out from the side of the body, z ahead of the wing's place. edge is where the shoulder stops: the point the swept panel carries on from. */
function hinge(neo: boolean, K: number) { const px = (neo ? 0.95 : 0.72) * K, pz = (neo ? -2.65 : -2.7) * K, low = neo ? SPREAD : 0.26, x0 = (neo ? 0.6 : 0.5) * K, z0 = (neo ? -1.5 : -1.55) * K, r = (x0 - px) * Math.sin(low) + (z0 - pz) * Math.cos(low), hi = low + 0.84, m = Math.tan(hi); return { px, pz, m, edge: { x: px + r * Math.sin(hi), z: pz + r * Math.cos(hi) } }; }
function planform(s: Modular, F: Frame): { st: WSta[]; round: number; ur: number; camber: number; cuts: { u0: number; u1: number; c: number; name: string }[] } {
  const k = F.T.kp, y = F.wy, x0 = F.bw * 0.55, b = F.bw, z = F.wz;
  const P = (x: number, zz: number, ch: number, th: number, dy = 0): WSta => ({ x, y: y + dy, z: z + zz * k, ch: ch * k, th: th * k });
  const ail = { u0: 0.66, u1: 0.94, c: 0.76, name: 'aileron' }, flap = { u0: 0.26, u1: 0.63, c: 0.76, name: 'flap' };
  const aero = s.role === 'aerobatic', old = F.wb, rx = [1.35, 0.75, 0][s.body - 1]; // shorter root extensions on shorter bodies
  switch (s.wing) {
    case 'straight': { const sp = b + (old ? 5.9 : 4.7) * k * (aero ? 0.86 : 1), dh = old ? 0.34 : 0.16; return { st: [P(x0, -0.6, 2.35, 0.32), P(b, -0.6, 2.3, 0.3), P(sp, -0.95, 1.3, 0.13, dh)], round: old && !aero ? 0.92 : 0.35, ur: old && !aero ? 0.8 : 0.96, camber: 0.012, cuts: [flap, ail] }; }
    case 'ellipse': { const sp = b + 4.95 * k / 0.79, c0 = 2.85 * k, st: WSta[] = [{ x: x0, y, z: z - 0.1 * k, ch: c0, th: 0.36 * k }]; for (const t of [0.06, 0.18, 0.32, 0.46, 0.58, 0.69, 0.78, 0.86, 0.92, 0.965, 0.99, 1]) { const ch = Math.max(0.16, c0 * Math.sqrt(Math.max(0, 1 - t ** 2.15))), x = lerp(b, sp, t); st.push({ x, y: y + 0.4 * t, z: z - 0.1 * k - (c0 - ch) * 0.3, ch, th: (0.36 - 0.25 * t) * k * Math.min(1, 0.35 + ch / (c0 * 0.5)) }); } return { st, round: 0, ur: 0.9995, camber: 0.014, cuts: [{ u0: 0.14, u1: 0.46, c: 0.78, name: 'flap' }, { u0: 0.5, u1: 0.86, c: 0.76, name: 'aileron' }] }; }
    case 'taper': { const sp = b + 5.0 * k / (old ? 0.79 : 1); return { st: [P(x0, 0.0, 2.95, 0.34), P(b, -0.1, 2.85, 0.33), P(b + 0.75 * k, -0.42, 2.5, 0.3), P(sp, -0.95, 1.2, 0.12, 0.34)], round: 0.08, ur: 0.985, camber: 0.01, cuts: [{ u0: 0.2, u1: 0.55, c: 0.77, name: 'flap' }, { u0: 0.57, u1: 0.94, c: 0.77, name: 'aileron' }] }; }
    case 'strake': { const q = rx * 0.9; return { st: [P(x0, 3.0 - q, 7.1 - q, 0.1), P(b, 2.75 - q, 6.8 - q, 0.11), P(b + 0.2 * k, 2.1 - q * 0.8, 6.1 - q * 0.8, 0.12), P(b + 0.38 * k, 1.3 - q * 0.55, 5.25 - q * 0.55, 0.15), P(b + 0.52 * k, 0.55 - q * 0.3, 4.45 - q * 0.3, 0.19), P(b + 0.68 * k, 0.0, 3.85, 0.23), P(b + 3.8 * k, -2.55, 1.05, 0.06, -0.05)], round: 0.06, ur: 0.985, camber: 0.004, cuts: [{ u0: 0.27, u1: 0.63, c: 0.78, name: 'flap' }, { u0: 0.65, u1: 0.95, c: 0.76, name: 'aileron' }] }; }
    case 'biplane': { const sp = b + 3.95 * k * (aero ? 0.94 : 1); return { st: [P(x0, -0.75, 1.6, 0.2), P(b, -0.75, 1.6, 0.19), P(sp, -0.75, 1.5, 0.15, 0.16)], round: 0.95, ur: 0.82, camber: 0.02, cuts: [{ ...ail, u0: 0.5, u1: 0.86 }] }; }
    case 'swept': return { st: [P(x0, 0.6, 3.9, 0.36), P(b, 0.35, 3.7, 0.34), P(b + 4.5 * k, -3.35, 1.35, 0.1, -0.1)], round: 0.25, ur: 0.97, camber: 0.004, cuts: [flap, ail] };
    case 'delta': return { st: [P(x0, 1.2, 7.0, 0.36), P(b, 0.75, 6.6, 0.34), P(b + 3.75 * k, -5.0, 0.55, 0.035, -0.06)], round: 0.1, ur: 0.985, camber: 0, cuts: [{ u0: 0.22, u1: 0.55, c: 0.87, name: 'flap' }, { u0: 0.57, u1: 0.9, c: 0.72, name: 'aileron' }] };
    case 'double': return { st: [P(x0, 2.9, 8.7, 0.3), P(b, 2.55, 8.35, 0.3), P(b + 0.95 * k, -0.6, 5.25, 0.25), P(b + 3.55 * k, -4.6, 0.6, 0.035, -0.04)], round: 0.08, ur: 0.985, camber: 0, cuts: [{ u0: 0.32, u1: 0.56, c: 0.87, name: 'flap' }, { u0: 0.59, u1: 0.9, c: 0.72, name: 'aileron' }] }; // double delta: a sharply swept inner wing out to a kink, then a gentler delta (Draken, F-16XL)
    case 'cropped': { const f = s.stealth ? 1 : 0; return { st: [P(x0, 2.6 - rx, 8.0 - rx, 0.2), P(b, 2.3 - f * 0.3 - rx, 7.4 - f * 0.3 - rx, 0.2), P(b + 0.55 * k, 0.15 + f * 0.75, 4.9 + f * 0.75, 0.26), P(b + (3.65 + f * 0.35) * k, -3.2 - f * 0.1, f ? 0.9 : 1.15, 0.07, -0.05 - f * 0.12)], round: f ? 0.02 : 0.15, ur: 0.98, camber: 0.002, cuts: [flap, ail] }; }
    case 'forward': return { st: [P(x0, 0.75, 4.9, 0.28), P(b, 0.5, 4.5, 0.28), P(b + 0.6 * k, -0.95, 2.85, 0.25), P(b + 4.2 * k, 0.6, 1.25, 0.08)], round: 0.15, ur: 0.97, camber: 0.004, cuts: [flap, ail] };
    case 'diamond': case 'lambda': { // the leading edge hugs the body outline from the nose back, then breaks into the wing
      const lam = s.wing === 'lambda', { body } = F, zf = F.ne ? F.fw + 0.1 : F.zN - F.radome - 0.12, zj = z + 0.45 * k, m = lam ? 1.08 : 0.84, xj = Math.max(body.at(zj).w, 0.4) + 0.2 * k, tipX = b + (lam ? 4.75 : 4.05) * k, tipZ = zj - (tipX - xj) * m;
      const te = lam ? zj - 7.5 * k : tipZ - 0.8 * k - (tipX - b) * 0.62, at = (x: number, le: number, t: number, th: number, dy = 0): WSta => ({ x, y: y + dy, z: le, ch: le - t, th }), st: WSta[] = [];
      for (let i = 0; i < 6; i++) { const t = i / 6, zz = lerp(zf, zj, t), x = body.at(zz).w + 0.035 + 0.1 * k * t * t; if (!st.length || x > st[st.length - 1].x + 0.02) st.push(at(x, zz, te, (0.1 + 0.2 * t) * k)); }
      while (st.length && st[st.length - 1].x > xj - 0.03) st.pop();
      st.unshift(at(Math.max(0.12, (st[0]?.x ?? xj) - 0.14), st[0]?.z ?? zj, te, 0.1 * k));
      st.push(at(xj, zj, te, 0.33 * k));
      const bx = Math.max(b, xj + 0.12); st.push(at(bx, zj - (bx - xj) * m, te, 0.34 * k));
      if (lam) { const xk = bx + 1.7 * k; st.push(at(xk, zj - (xk - xj) * m, te + 1.7 * k * 0.95, 0.2 * k, -0.03)); st.push(at(tipX, tipZ, tipZ - 0.95 * k, 0.05 * k, -0.12)); }
      else st.push(at(tipX, tipZ, tipZ - 0.8 * k, 0.05 * k, -0.06));
      const X0 = st[0].x, uu = (x: number) => (x - X0) / (tipX - X0), ub = uu(bx);
      return { st, round: 0.02, ur: 0.985, camber: 0, cuts: lam ? [{ u0: ub + 0.04, u1: uu(bx + 1.55 * k), c: 0.86, name: 'flap' }, { u0: uu(bx + 1.85 * k), u1: 0.66, c: 0.74, name: 'aileron' }, { u0: 0.68, u1: 0.95, c: 0.7, name: 'aileron' }] : [{ u0: ub + 0.05, u1: 0.58, c: 0.86, name: 'flap' }, { u0: 0.6, u1: 0.93, c: 0.76, name: 'aileron' }] };
    }
    default: if (s.body === 3) { // modern swing wing: a chine grows out of the nose into a broad glove whose edge lines up with the panel when it is swept right back
      const { body } = F, H = hinge(true, F.k), sh = b + H.edge.x, zs = z + H.edge.z, m = H.m, zb = zs + (sh - b) * m, zf = F.zc + 1.1 * k, te = z - 4.75 * k, st: WSta[] = [], at = (x: number, le: number, t: number, th: number): WSta => ({ x, y, z: le, ch: le - t, th }), zj = zb - 0.25 * k;
      for (let i = 0; i < 7; i++) { const t = i / 7, zz = lerp(zf, zj, t), x = body.at(zz).w + 0.03 + 0.3 * k * t * t; if (!st.length || x > st[st.length - 1].x + 0.02) st.push(at(x, zz, te, (0.07 + 0.2 * t) * k)); }
      const xj = b + (zb - zj) / m; while (st.length && st[st.length - 1].x > xj - 0.03) st.pop();
      if (s.stealth) { // stealth shoulders: one straight edge from the nose chine out to the glove tip, in line with the panel when it is swept, and a trailing edge cut forward to match the swept panel's
        const line = (x: number) => zs + (sh - x) * m, back = (x: number, le: number) => Math.min(te + Math.max(0, x - b) * 0.95, le - 0.95 * k); let z0 = zj, x0 = xj; for (let i = 0; i < 40; i++) { const zz = zj + i * 0.15, x = sh - (zz - zs) / m; if (x <= body.at(zz).w + 0.04) break; z0 = zz; x0 = x; }
        const out: WSta[] = [at(Math.max(0.12, x0 - 0.16), z0, te, 0.06 * k)]; for (const t of [0, 0.35, 0.7, 1]) { const x = lerp(x0, sh, t), le = line(x); out.push(at(x, le, back(x, le), (0.06 + 0.24 * t) * k)); } return { st: out, round: 0, ur: 0.995, camber: 0, cuts: [] };
      }
      st.unshift(at(Math.max(0.12, (st[0]?.x ?? xj) - 0.14), st[0]?.z ?? zj, te, 0.07 * k)); st.push(at(xj, zj, te, 0.31 * k), at(sh, zs, te + 0.35 * k, 0.28 * k)); return { st, round: 0.02, ur: 0.995, camber: 0, cuts: [] };
    }
      { const H = hinge(false, F.k), te = -4.5 * k, at = (x: number, t: number, th: number): WSta => { const le = H.edge.z + (H.edge.x - x) * H.m; return { x: b + x, y, z: z + le, ch: le - t, th: th * k }; }; return { st: [at(x0 - b, te, 0.3), at(0, te, 0.3), at(H.edge.x * 0.7, te + 0.2 * k, 0.31), at(H.edge.x, te + 0.4 * k, 0.26)], round: 0.02, ur: 0.995, camber: 0, cuts: [] }; }
  }
}

export function buildModular(spec: Modular, kit: Kit): Aircraft {
  const full = normalise(spec), boom = full.loc === 'boom', pair = boom && full.crew === 'two', s: Modular = boom ? { ...full, loc: full.engine === 'prop' ? 'nose' : 'tail1', crew: pair ? 'solo' : full.crew } : full; // a twin fuselage is one fuselage built once, then doubled
  const F = frame(s), lv = LIVERIES[s.livery] ?? LIVERIES.grey, { body, k, zc } = F;
  const nodes: Node[] = [], mk = (name: string, zone: Zone, ex: V3, pivot = V()) => { const n = new Node(name, zone, pivot, ex); nodes.push(n); return n; };
  const controls: Moving[] = [], gear: Moving[] = [], swing: Moving[] = [], nozzles: Moving[] = [], bay: Moving[] = [], flames: Node[] = [], props: Prop[] = [], smoke: V3[] = [];
  const swivel: Moving[] = [], lift: Moving[] = [], fold: Moving[] = [], hookM: Moving[] = [], probeM: Moving[] = []; let tip0: V3 | null = null;
  const naval = s.ops === 'carrier', vert = s.ops === 'vertical', bush = s.ops === 'rough' ? 1.3 : 1; // fat tyres for soft ground
  const aero = s.role === 'aerobatic', two = s.crew === 'two', tailJet = s.loc === 'tail1' || s.loc === 'tail2' || s.loc === 'stack', push = s.engine === 'prop' && (s.loc === 'tail1' || s.loc === 'pushpull');
  const noseIn = tailJet && s.intake === 'nose', R = rect, apart = s.loc === 'apart' && s.engine !== 'prop', /** middle of each engine duct when they are set apart */ ax = F.bw * 0.96 + F.re * 1.02, ay = F.wy - F.re - 0.14 * k, az = F.zT + 1.5 * k;

  // ------------------------------------------------------------ crew station first: it shapes the body
  const co: CockpitOpt = { zc, ...F.T.can, seats: two ? 2 : 1, style: s.stealth ? 'sleek' : s.canopy === 'framed' || (F.wb && !aero && s.canopy !== 'bubble') ? 'framed' : 'bubble', back: s.abreast ? F.T.can.back * 1.12 : two ? 2.5 : F.T.can.back, abreast: s.abreast, width: F.T.can.width * (s.abreast ? 1.8 : 1) };
  carveTub(body, co);
  const c1 = zc + co.front! + 0.1, c2 = zc - co.back! - 0.12, c3 = F.T.c3;
  const nFwd = mk('Nose section', 'body', V(0, 0, 1.7)), nCk = mk('Cockpit section', 'body', V(0, 0, 0.8)), nMid = mk('Centre section', 'body', V()), nAft = mk('Tail section', 'body', V(0, 0, -1.1));
  const front = F.zN - F.radome;
  const step = (a: number, b: number, d = 0.12) => range(a, b, Math.max(2, Math.ceil((a - b) / d)));
  const bulk = (n: Node, z: number, dir: 1 | -1) => {
    if (DETAIL.lite) return;
    const q = body.at(z), ring = range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(z, a, o); return o; }), cy = q.y + (q.t - q.b) / 2;
    n.s('primer', cap(ring.map((p) => V(p.x * 0.985, (p.y - cy) * 0.985 + cy, p.z)), V(0, 0, dir)));
    const r = Math.min(q.w, q.t) * 0.94;
    for (const rr of [0.95, 0.62]) n.s('primerD', revolve([[0.02, r * rr], [0.02, r * rr * 1.06], [-0.02, r * rr * 1.06], [-0.02, r * rr]], 30).translate(q.x, cy, z + dir * 0.02));
    for (let i = 0; i < 6; i++) n.s('primerD', box(r * 0.5, 0.035, 0.03, V(q.x + Math.cos(i * 1.0472) * r * 0.78, cy + Math.sin(i * 1.0472) * r * 0.78, z + dir * 0.02), [0, 0, i * 1.0472]));
    n.s('dark', cap(range(0, 1, 20).slice(0, 20).map((t) => V(q.x + Math.cos(t * 6.2832) * r * 0.36, cy + Math.sin(t * 6.2832) * r * 0.36, z + dir * 0.012)), V(0, 0, dir)));
  };
  const c1b = Math.min(c1, front - 0.2);
  if (F.ne) { // the engine module owns everything ahead of the firewall
    if (c1 < F.fw - 0.3) { nFwd.add('paint', ...body.skin(step(F.fw, c1))); bulk(nFwd, F.fw, 1); bulk(nFwd, c1, -1); bulk(nCk, c1, 1); nCk.add('paint', ...body.skin(step(c1, c2, 0.045), { na: 96 })); }
    else { nCk.add('paint', ...body.skin(step(F.fw, c2, 0.045), { na: 96 })); bulk(nCk, F.fw, 1); }
  } else {
    nFwd.add('paint', ...body.skin(step(front, c1b))); bulk(nFwd, c1b, -1); bulk(nCk, c1b, 1);
    nCk.add('paint', ...body.skin(step(c1b, c2, 0.045), { na: 96 }));
  }
  for (const [b, g] of nCk.items) if (b === 'paint') g.userData = { ...g.userData, tub: true };
  bulk(nCk, c2, -1);
  if (c2 > c3 + 0.3) { nMid.add('paint', ...body.skin(step(c2, c3))); bulk(nMid, c2, 1); bulk(nMid, c3, -1); }
  const cA = Math.min(c2, c3);
  /** Lift fan: how big, and where its middle is. Anything else on the spine moves back to make room. */
  const fan = vert ? (() => { const r = Math.min(0.46 * F.T.cs, body.at(c2 - 0.7).w * 0.6); return { r, z: c2 - 1.38 * r }; })() : null;
  nAft.add('paint', ...body.skin(step(cA, F.zT))); bulk(nAft, cA, 1);
  const hatch = mk('Canopy', 'special', V(0, 1.5, 0.6)), crew = nCk.child('Crew', V(), 'special', V(0, 0.0, 0));
  const cp = cockpit(body, co); hatch.place(cp.glass, M()); crew.place(cp.fixed, M());

  if (s.canopy === 'spine' && !(tailJet && s.intake === 'dorsal' && !noseIn)) { // the back of the canopy carries on as a ridge to the fin
    const z0 = zc - co.back! + 0.42 * k, z1 = F.zT + (F.wb ? 2.0 : 2.6) * k, h = co.height! * (F.wb ? 0.82 : 0.66), at = (t: number, w: number, hh: number): Sta => { const z = lerp(z0, z1, t); return { z, y: body.skinY(z, 0) - 0.05, w: w * k, t: Math.max(0.03, hh * h + 0.05), b: 0.12, n: 2.2 }; }, lf = new Loft([at(0, 0.2, 0.86), at(0.08, 0.33, 0.97), at(0.35, 0.32, 0.84), at(0.7, 0.25, 0.62), at(1, 0.14, 0.42)]); mk('Spine', 'body', V(0, 1.0, -0.6)).add('paint', ...lf.skin(range(z0, z1, 30), { na: 34 }));
  }

  // ------------------------------------------------------------ radar and nose
  if (!F.ne && !noseIn) {
    const nR = mk('Radome', 'radar', V(0, 0, 2.9)), zB = F.zN - F.radome, q = { ...body.at(zB) }, mat = s.radar === 0 ? null : s.stealth ? null : s.radar === 1 ? 'radomeL' : 'radome';
    const skin = body.skin([...range(0, 1, 18).map((t) => F.zN - F.radome * t ** 1.7)], { na: 48 });
    if (mat) nR.s(mat as any, ...skin); else nR.add('paint', ...skin);
    if (!s.stealth && !aero) nR.s('steel', bar(V(0, body.at(F.zN).y, F.zN - 0.04), V(0, body.at(F.zN).y, F.zN + (s.body < 3 ? 0.9 : 0.55)), 0.016, 8, 0.008));
    nFwd.s('primerD', cap(range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(zB, a, o); return o; }), V(0, 0, 1)));
    const ant = nFwd.child('Radar antenna', V(0, q.y, zB), 'radar'), r = Math.min(q.w, q.t) * 0.86;
    const at = (g: Geo, z: number, tilt = 0) => g.applyMatrix4(M(V(0, q.y, zB + z), [tilt, 0, 0]));
    if (DETAIL.lite) { /* behind the radome */ } else if (s.radar === 1) ant.s('dark', at(tube(0.1, 0.28, 0, 16), 0)).s('lgrey', at(grid((u, a, o) => o.set(Math.cos(a) * u * r * 0.8, Math.sin(a) * u * r * 0.8, u * u * 0.12), range(0.01, 1, 6), range(0, 6.2832, 24)), 0.3)).s('steel', at(tube(0.02, 0.52, 0.28, 8), 0));
    if (!DETAIL.lite && s.radar === 2) { ant.s('dark', at(tube(0.14, 0.34, 0, 16), 0), at(box(0.3, 0.1, 0.2), 0.2)).s('gold', at(tube(r * 0.92, 0.03, -0.02, 36), 0.4, 0.12)); for (let i = -4; i <= 4; i++) { const y = (i / 4.6) * r * 0.9, w = Math.sqrt(Math.max(0, (r * 0.86) ** 2 - y * y)) * 2; if (w > 0.1) ant.s('dark', at(box(w, 0.018, 0.012, V(0, y, 0.034)), 0.4, 0.12)); } }
    if (!DETAIL.lite && s.radar === 3) { ant.s('dark', at(box(r * 1.2, r * 1.1, 0.26), 0.14)).s('steel', at(tube(r * 0.98, 0.05, -0.05, 40), 0.36, 0.28)); for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y < 37) ant.s((x + y) % 2 ? 'copper' : 'gold', at(box(r * 0.115, r * 0.1, 0.02, V(x * r * 0.148, y * r * 0.148, 0.055)), 0.36, 0.28)); }
    if (s.radar === 3) { // infra-red search ball and cheek arrays
      const z = Math.min(zc + co.front! + 0.17, zB - 0.14), y = body.skinY(z, 0);
      void y; // the infra-red ball is its own option now (Sensors)
      for (const sd of [1, -1]) { const g = grid((u, v, o) => { body.p(zB - 0.22 - u * 0.5, sd > 0 ? 0.97 + (v - 0.5) * 0.06 : 0.53 + (v - 0.5) * 0.06, o); }, range(0, 1, 6), range(0, 1, 4), { off: 0.008, flip: false }); nFwd.s(s.stealth ? 'carbon' : 'grey', g); }
    }
  }

  // ------------------------------------------------------------ intakes
  const duct: Loft[] = [];
  const hot = s.engine === 'afterburner' || s.engine === 'vector' || s.engine === 'ramjet';
  if (tailJet || apart) {
    const way = apart ? 'apart' : s.intake, D = F.T.D, big = (s.engine === 'turbofan' ? 1.08 : 1) * (aero ? 0.86 : 1) * (push ? 0.6 : 1) * (0.25 + 0.75 * F.T.cs), zi = push ? F.T.zi - 1.6 * k : F.T.zi, along = (t: number) => lerp(zi, D[0], t), rake = s.stealth ? 0.75 : hot ? 0.5 : 0.08, q = { ...body.at(zi) };
    const mouth = (lf: Loft, z0: number, node: Node, shear: (o: V3) => number, zEnd: number, /** leans the whole duct to follow the side of the body */ lean: (o: V3) => void = () => {}) => {
      const s0 = { ...lf.at(z0) }, sh = (o: V3, z: number) => { lean(o); const t = clamp(1 - (z0 - z) / 1.1); o.z += shear(o) * t * t; };
      lf.mod = (o, z) => sh(o, z);
      node.add('paint', ...lf.skin([...range(z0, z0 - 1.2, 10), ...range(z0 - 1.2, zEnd, 14).slice(1)], { na: 48 }));
      const rim = (f: number, dz: number) => (a: number, o: V3) => { lf.raw(z0, a, o); o.x = s0.x + (o.x - s0.x) * f; o.y = s0.y + (o.y - s0.y) * f; lean(o); o.z += shear(o) + dz; };
      const A = rim(1, 0), B = rim(0.985, 0.03), C = rim(0.94, 0), as = range(0, 1, 48);
      node.add('paint', grid((u, a, o) => { const x = V(); if (u < 0.5) { B(a, o); A(a, x); o.lerp(x, u * 2); } else { A(a, o); } }, [0, 0.5], as), grid((u, a, o) => { const x = V(); C(a, o); B(a, x); o.lerp(x, u); }, [0, 1], as));
      node.fade('black', 'duct', z0 - 0.95, z0 + 0.25, grid((u, a, o) => { C(a, o); const c = V(s0.x, s0.y, 0); o.x = lerp(o.x, c.x + (o.x - c.x) * 0.9, u); o.y = lerp(o.y, c.y + (o.y - c.y) * 0.9, u); o.z = lerp(o.z, z0 - 1.3, u); }, range(0, 1, 5), as, { flip: true }));
      const r = Math.min(s0.w, s0.t, s0.b) * 0.86;
      node.s('hole', cap(as.slice(0, 48).map((a) => { const o = V(); C(a, o); o.z = z0 - 1.28; return o; }), V(0, 0, 1)));
      node.place(fanFace(r, 20, 'lgrey'), M(V(s0.x, s0.y + (s0.t - s0.b) / 2, z0 - 1.1)));
      duct.push(lf);
    };
    if (apart) for (const sd of [1, -1]) { // boxy raked mouths under the wing roots, each running straight back to its own engine, with a tunnel between
      const n = mk('Duct ' + (sd > 0 ? 'L' : 'R'), 'engine', V(sd * 0.8, -0.9, 0)), x = sd * ax, r = F.re + 0.015, zm = F.wz + 0.5 * k, sz = 0.92 + s.stage * 0.03, at = (z: number, w: number, t: number, nn: number, dy = 0): Sta => ({ z, x, y: ay + dy, w, t, n: nn });
      const lf = new Loft([at(zm, 0.44 * sz * k, 0.46 * sz * k, 5.5, -0.06), at(zm - 1.1 * k, 0.47 * sz * k, 0.48 * sz * k, 4.6, -0.05), at(lerp(zm, az, 0.55), r * 1.05, r * 1.03, 3), at(az + 0.7 * k, r * 1.05, r * 1.05, 2.2), at(az, r, r, 2)]); mouth(lf, zm, n, (o) => 0.62 * (o.y - ay), az); n.s('dark', cap(lf.ring(az, 40), V(0, 0, -1))); n.s('steel', box(0.5 * k, 0.03, 0.5, V(x, ay + 0.5 * sz * k, zm + 0.1)));
      const p = V(x, ay, az), nz = nozzle(s.engine as Exclude<Engine, 'prop'>, s.stage, F.re), h = n.child('nozzle', p.clone().add(V(0, 0, HINGE)), 'engine'); h.place(nz.pre, M(p)); n.place(nz.core, M(p)); n.place(core(F.re * 0.96, 3 * k, s.stage), M(V(x, ay, az + 0.35))); const fl = h.child('flame', p, 'engine'); fl.place(nz.flame, M(p)); flames.push(fl); if (s.engine === 'vector') nozzles.push({ node: h, axis: V(1, 0, 0), kind: 'nozzle', side: sd });
    }
    if (apart) { // the flat body over the tunnel joins the engines to the fuselage, its top level with the nacelles (F-14's 'pancake'), and a flat tail between the nozzles
      const r = F.re + 0.015, yc = ay + r * 0.5, W = ax + r * 0.92, flat = (z: number): Sta => ({ z, y: yc, w: W, t: r * 0.56, b: r * 0.5, n: 4.5 });
      nMid.add('paint', ...new Loft([{ z: F.wz - 0.6 * k, y: F.wy - 0.06, w: F.bw, t: 0.08, b: 0.1, n: 4 }, { z: F.wz - 1.9 * k, y: yc + r * 0.1, w: W * 0.97, t: r * 0.46, b: r * 0.4, n: 4.5 }, flat(F.wz - 2.6 * k), flat(az + 0.55 * k), { z: az + 0.05 * k, y: yc, w: W * 0.99, t: r * 0.55, b: r * 0.48, n: 4.5 }]).skin(range(F.wz - 0.6 * k, az + 0.05 * k, 26), { na: 48 }));
      nMid.add('paint', ...new Loft([{ z: az + 0.4 * k, y: yc + r * 0.1, w: ax - r * 1.02, t: 0.07, b: 0.07, n: 6 }, { z: az - 0.6 * k, y: yc + r * 0.05, w: (ax - r * 1.02) * 0.92, t: 0.05, b: 0.05, n: 6 }, { z: az - 1.1 * k, y: yc, w: (ax - r * 1.02) * 0.6, t: 0.03, b: 0.03, n: 6 }]).skin(range(az + 0.4 * k, az - 1.1 * k, 8), { na: 32 }));
    }
    if (way === 'cheek') for (const sd of [1, -1]) {
      const n = mk('Intake ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 1.0, 0, 0.3)), st = s.stealth, zE = D[0] - 1.1 * k, size = big * (s.stage * 0.04 + 0.92);
      // The duct is a swelling of the body, not a box beside it: its inner half is buried, its top tucks under the wing root, and it fades out towards the tail.
      const top = st ? F.wy - 0.02 : Math.min(F.wy + 0.04, 0.3 * F.T.cs), low = st ? q.y - q.b * 0.94 : Math.max(q.y - q.b * 0.88, top - 1.0 * size), yc = (top + low) / 2, h = (top - low) / 2, out = (st ? 0.56 : 0.47) * size, tilt = st ? 0.46 : 0.1, lean = (o: V3) => { o.x += sd * tilt * (o.y - top); };
      const at = (z: number, push: number, hk: number, bury = 0.3): Sta => { const bw = body.at(z).w, w = (push + bury) / 2; return { z, x: sd * (bw + push - w), y: lerp(yc, body.at(z).y - 0.05, 1 - hk), w, t: h * hk, b: h * hk, n: st ? 5 : 2.9 }; }, z1 = zi - 1.4 * k, z2 = lerp(z1, zE, 0.5);
      const lf = new Loft([at(zi, out, 1), at(zi - 0.6 * k, out * 1.04, 1.01), at(z1, out * 0.98, 1), at(z2, out * 0.5, 0.94), at(zE, -0.04, 0.8)]), x = q.w + out * 0.5;
      mouth(lf, zi, n, (o) => (st ? -0.62 * (o.x * sd - q.w + 0.1) + 0.5 * (o.y - top) : (hot ? 0.42 : 0.1) * (o.y - yc) * 1.1 - (hot ? 0.25 : 0.05) * (o.x * sd - x)), zE, lean);
      if (st) { // a bump on the body ahead of the lip turns the slow air aside, so there is no gap to bounce radar
        n.add('paint', ball(1, V(sd * (body.at(zi).w - 0.06 + tilt * (yc - top)), yc, zi - 0.36), V(0.17, h * 0.82, 0.6), 24));
      } else { const pl = q.w * 0.99; n.s('steel', box(0.02, h * 1.5, 0.46, V(sd * (pl + 0.035), yc, zi + 0.02))); n.s('dark', box(0.05, h * 1.4, 0.4, V(sd * pl, yc, zi - 0.03))); }
      if (s.engine === 'ramjet' || (s.engine === 'afterburner' && s.stage === 1)) n.s('dark', revolve([[zi + 0.62, 0.005], [zi - 0.1, out * 0.8], [zi - 0.9, out * 0.7]], 24, 0, 6.2832, 1).translate(sd * (q.w + 0.03), yc, 0));
n.add('decal', lf.decal(zi - 0.35, 0.5, -0.005, 0.25, sd, R('intake')));
    }
    /** A duct that is a swelling of the body's own skin: it follows the curves underneath, its edges melt into them and it fades out towards the tail.
     *  aC and aW say where round the body it sits and half how far it reaches, H how tall the mouth is, lead moves the lip fore and aft across its width. */
    const conform = (n: Node, aC: number, aW: number, z0: number, zE: number, H: number, lead: (v: number, h: number) => number, split = false) => {
      const st = s.stealth, P = V(), Q = V(), N = V(), raise = (z: number, a: number, h: number, o: V3) => { body.p(z, (a + 1) % 1, o); body.p(z, (a + 1.03) % 1, P); body.p(z, (a + 0.97) % 1, Q); N.set(P.y - Q.y, Q.x - P.x, 0).normalize(); o.addScaledVector(N, h); };
      const A = (v: number) => lerp(aC - aW, aC + aW, v), shape = (v: number, u: number) => { const e = lerp(st ? 0.2 : 0.16, 0.5, smooth(0, 0.8, u)); return smooth(0, e, v) * smooth(0, e, 1 - v); }, tall = (u: number) => H * (u < 0.16 ? 1 + 0.4 * u : 1.064 * (1 - smooth(0.16, 1, u) ** 0.9)), zm = (v: number) => z0 + lead(v, H * shape(v, 0));
      const inH = (v: number, back: number, f: number) => { const z = zm(v) - back, u = clamp((zm(v) - z) / (zm(v) - zE)); return Math.max(0, Math.min(H * shape(v, 0) * f, tall(u) * shape(v, u) - 0.02)); };
      const vs = range(0, 1, 30), us = range(0, 1, 30).map((t) => t ** 1.25);
      n.add('paint', grid((u, v, o) => raise(lerp(zm(v), zE, u), A(v), 0.005 + tall(u) * shape(v, u), o), us, vs));
      n.add('paint', grid((u, v, o) => { const h = H * shape(v, 0); raise(zm(v) + Math.sin(u * Math.PI) * 0.035 * Math.min(1, h * 8), A(v), 0.005 + h * lerp(0.9, 1, u), o); }, range(0, 1, 4), vs)); // rounded lip
      n.fade('black', 'duct', z0 - 1.1, z0 + 0.1, grid((u, v, o) => raise(zm(v) - u * 1.02, A(v), 0.005 + inH(v, u * 1.02, lerp(0.9, 0.84, u)), o), range(0, 1, 6), vs, { flip: true }), grid((u, v, o) => raise(zm(v) + 0.02 - u * 1.02, A(v), 0.008, o), range(0, 1, 5), range(0.06, 0.94, 22)));
      for (const flip of [true, false]) n.s('hole', grid((u, v, o) => raise(zm(v) - 0.98, A(v), 0.005 + inH(v, 0.98, 0.88) * u, o), [0, 1], vs, { flip }));
      if (st) n.add('paint', grid((u, v, o) => { const z = lerp(0.85, -0.5, u); raise(zm(0.5) + z, A(lerp(0.12, 0.88, v)), 0.003 + H * 0.42 * Math.exp(-((z - 0.02) ** 2) / 0.1) * Math.sin(v * Math.PI) ** 1.5, o); }, range(0, 1, 14), range(0, 1, 16))); // a bump ahead of the lip turns the slow air aside, with no gap to bounce radar
      else { const pl = (h: number, flip: boolean) => grid((u, v, o) => raise(lerp(zm(v) + 0.2, z0 - 0.7, u), A(lerp(0.1, 0.9, v)), h, o), range(0, 1, 4), range(0, 1, 18), { flip }); n.s('steel', pl(0.05, false), pl(0.04, true)); n.s('dark', pl(0.006, false)); }
      if (split) { const o = V(), q = V(); raise(zm(0.5) - 0.3, aC, H * 0.9, o); raise(zm(0.5) - 0.3, aC, 0, q); n.s('steel', box(0.03, Math.abs(o.y - q.y), 0.6, V(0, (o.y + q.y) / 2, o.z))); }
      { const a = aC + aW * 0.45, o = V(), q = V(), z = zm(0.7) - 0.45; raise(z, a, H, o); body.p(z, a, q); n.add('decal', grid((u, v, w) => raise(z + 0.13 - u * 0.26, a + (v - 0.5) * 0.045, H * 1.03 + 0.012, w), [0, 0.5, 1], [0, 0.5, 1], { uv: (u, v) => { const r = R('intake'); return [lerp(r[0], r[2], aC > 0.5 ? 1 - v : v), lerp(r[3], r[1], u)]; } })); void o; void q; }
      // what the rest of the plane needs to know: how far it stands off the body along the middle
      const up = aC < 0.5; if (Math.abs(aC - (up ? 0.25 : 0.75)) < 0.01) duct.push(new Loft(range(z0, zE, 7).map((z) => { const q2 = { ...body.at(z) }, h = Math.max(0.005, tall(clamp((z0 - z) / (z0 - zE)))); return { z, y: q2.y + (up ? q2.t : -q2.b), w: q2.w * 0.62, t: up ? h : 0.2, b: up ? 0.2 : h, n: 3 }; })));
    };
    if (way === 'chin') conform(mk('Chin intake', 'aero', V(0, -1.1, 0.3)), 0.75, s.stealth ? 0.165 : 0.15, zi + 0.3, D[0] - 1.0 * k, (s.stealth ? 0.34 : 0.4) * big * (0.92 + s.stage * 0.04), (v, h) => -rake * h * 1.2 - (s.stealth ? 0.9 * Math.abs(v - 0.5) : 0), !s.stealth);
    if (way === 'shoulder') for (const sd of [1, -1]) // a pair along the top of the body, either side of the spine, hidden from below
      conform(mk('Shoulder intake ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 0.7, 1.0, 0.2)), sd > 0 ? 0.146 : 0.354, 0.07, c2 + 0.1 * k, lerp(c2, F.zT, 0.82), (s.stealth ? 0.2 : 0.23) * big * (0.9 + s.stage * 0.05), (v, h) => -(s.stealth ? 0.7 : 0.3) * (sd > 0 ? 1 - v : v) - rake * h);
    if (way === 'dorsal') { const z0 = Math.min(c2 + 0.05, F.T.zi - 0.9 * k); conform(mk('Dorsal intake', 'aero', V(0, 1.2, 0.2)), 0.25, 0.115, z0, Math.min(F.zT + 0.9 * k, z0 - 1.8), (s.stealth ? 0.27 : 0.31) * big * (0.92 + s.stage * 0.04), (v, h) => -rake * h * 0.9 - (s.stealth ? 0.9 * Math.abs(v - 0.5) : 0)); }
    if (noseIn) { // open nose with the radar in the centre cone
      const n = mk('Nose intake', 'aero', V(0, 0, 3.0)), z0 = F.zN + 1.1 * k, q1 = { ...body.at(F.zN) }, r = q1.w * 0.8 * (0.94 + s.stage * 0.03), y = q1.y;
      const lf = new Loft([{ z: z0, y, w: r, t: r }, { z: z0 - 0.4, y, w: r * 1.1, t: r * 1.1 }, { z: F.zN, y, w: q1.w, t: q1.t }]);
      n.add('paint', ...lf.skin(range(z0, F.zN, 10)));
      n.s('chrome', revolve([[z0 - 0.25, r * 0.9], [z0 - 0.02, r * 0.93], [z0 + 0.025, r * 0.965], [z0, r * 1.0], [z0 - 0.07, r * 1.022]], 48, 0, 6.2832, 2).translate(0, y, 0));
      n.fade('black', 'duct', z0 - 1, z0, revolve([[z0 - 1.2, r * 0.9], [z0 - 0.2, r * 0.9]], 40).translate(0, y, 0));
      nFwd.s('hole', cap(range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(F.zN, a, o); return o; }), V(0, 0, 1)));
      if (!hot && s.radar < 2) { // early jets: a plain open mouth split down the middle, or a ranging radar in the top lip
        nFwd.s('steel', box(0.05, r * 1.72, 1.0, V(0, y, z0 - 0.72))); nFwd.s('lgrey', ball(1, V(0, y, z0 - 0.98), V(0.16, r * 0.42, 0.5), 20));
        if (s.radar) nFwd.s('radomeL', ...new Loft([{ z: z0 + 0.3, y: y + r * 0.82, w: 0.05, t: 0.05 }, { z: z0 + 0.12, y: y + r * 0.86, w: r * 0.4, t: 0.12, b: 0.1 }, { z: z0 - 0.35, y: y + r * 0.94, w: r * 0.56, t: 0.12, b: 0.1 }, { z: z0 - 0.9, y: y + r * 0.98, w: r * 0.3, t: 0.05, b: 0.1 }]).skin(range(z0 + 0.3, z0 - 0.9, 14), { na: 28 })); else nFwd.s('lampW', ball(0.09, V(0, y + r * 0.96, z0 - 0.02), V(1, 0.8, 0.5), 14));
      } else {
      const cn = nFwd.child('Radar cone', V(0, y, F.zN), 'radar', V(0, 0, 0.6)), cr = r * (0.42 + s.radar * 0.07), cl = 0.5 + s.radar * 0.17;
      cn.s(s.radar ? (s.radar > 1 ? 'radome' : 'radomeL') : 'dark', revolve([[z0 + cl * 0.7, 0.004], [z0 + cl * 0.3, cr * 0.55], [z0 - 0.15, cr], [z0 - 0.5, cr * 1.02]], 32, 0, 6.2832, 1).translate(0, y, 0)); cn.s('steel', tube(cr, z0 - 0.5, F.zN, 28, cr * 0.9).translate(0, y, 0)); }
    }
  }

  // ------------------------------------------------------------ engines
  const eng = mk('Engine', 'engine', V(0, 0, -3.9)), jk = s.engine as Exclude<Engine, 'prop'>;
  const addFlame = (p: Pre, parent: Node, pivot: V3, m: THREE.Matrix4) => { const f = parent.child('flame', pivot, 'engine'); f.place(p, m); flames.push(f); };
  if (F.ne) {
    eng.explode = V(0, 0, 2.6);
    const z0 = F.zN, fw = F.fw, yb = F.belly(fw + 0.75), st = s.stage, r = F.r0;
    const cow = mk('Cowling', 'engine', V(0, 0.95, 2.9)), low = eng;
    if (st === 2 && s.body < 3) { // radial: open ring cowl
      cow.add('paint', ...body.skin(step(z0, fw)));
      cow.add('paint', revolve([[z0 - 0.3, r * 0.82], [z0 + 0.0, r * 0.86], [z0 + 0.06, r * 0.93], [z0, r]], 44, 0, 6.2832, 2));
      cow.s('dark', revolve([[z0 - 1.1, r * 0.86], [z0 - 0.28, r * 0.82]], 40));
      low.s('steel', tube(0.2, z0 + 0.06, z0 - 0.5, 20, 0.28)); low.s('dark', tube(0.3, z0 - 0.45, fw + 0.1, 24));
      for (const row of [0, 1]) for (let i = 0; i < 7; i++) { const a = ((i + row / 2) / 7) * 6.2832, m = M(V(0, 0, z0 - 0.32 - row * 0.36), [0, 0, a]); low.s('dark', tube(0.11, 0.5, 0.2, 14).applyMatrix4(M(V(), [0, Math.PI / 2, 0])).applyMatrix4(m)); for (let j = 0; j < 5; j++) low.s('alu', tube(0.135, 0.012, -0.012, 14).applyMatrix4(M(V(0.24 + j * 0.055, 0, 0), [0, Math.PI / 2, 0])).applyMatrix4(m)); low.s('steel', bar(V(0.2, 0.06, 0.16), V(0.52, 0.06, 0.12), 0.013, 6).applyMatrix4(m), box(0.06, 0.12, 0.14, V(0.53, 0, 0.02)).applyMatrix4(m)); }
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832; cow.s('dark', box(0.012, 0.13, 0.22, V(Math.cos(a) * (body.at(fw + 0.14).w + 0.01), Math.sin(a) * (body.at(fw + 0.14).t + 0.03) - 0.03, fw + 0.14), [0, 0, a])); }
      for (const sd of [1, -1]) for (let i = 0; i < 3; i++) cow.s('burnt', bar(V(sd * 0.5, -0.32 - i * 0.09, fw + 0.3), V(sd * (0.63 - i * 0.05), -0.36 - i * 0.1, fw - 0.15), 0.045, 10));
      low.s('primerD', bar(V(0.28, 0.2, z0 - 0.9), V(0.4, 0.35, fw), 0.025, 6), bar(V(-0.28, 0.2, z0 - 0.9), V(-0.4, 0.35, fw), 0.025, 6), bar(V(0.28, -0.2, z0 - 0.9), V(0.4, -0.4, fw), 0.025, 6), bar(V(-0.28, -0.2, z0 - 0.9), V(-0.4, -0.4, fw), 0.025, 6));
    } else {
      cow.add('paint', ...body.skin(step(z0, fw)));
      cow.s('dark', cap(range(0, 1, 40).slice(0, 40).map((a) => { const o = V(); body.raw(z0, a, o); return o; }), V(0, 0, 1)));
      if (st === 1 && s.body < 3) { // vee twelve, stacks and chin radiator
        for (const sd of [1, -1]) { for (let i = 0; i < 6; i++) { const z = z0 - 0.45 - i * 0.2, x = body.at(z).w; cow.s('burnt', bar(V(sd * (x * 0.82), 0.16, z), V(sd * (x + 0.07), 0.12, z - 0.13), 0.036, 10)); cow.s('hole', tube(0.026, 0.002, -0.002, 8).applyMatrix4(M(V(sd * (x + 0.071), 0.12, z - 0.133), [0, sd * 0.5 + Math.PI, 0]))); } low.s('dark', box(0.17, 0.26, 1.3, V(sd * 0.15, 0.1, z0 - 0.98), [0, 0, -sd * 0.5])); low.s('red', box(0.13, 0.08, 1.2, V(sd * 0.19, 0.24, z0 - 0.98), [0, 0, -sd * 0.5])); }
        low.s('steel', box(0.32, 0.34, 1.5, V(0, -0.14, z0 - 0.95)), tube(0.16, z0 + 0.02, z0 - 0.25, 20));
        if ((s.scoop ?? 'chin') === 'chin' || s.loc !== 'nose') { const lf = new Loft([{ z: z0 - 0.5, y: yb - 0.04, w: 0.24, t: 0.15, n: 3 }, { z: z0 - 1.1, y: yb - 0.06, w: 0.28, t: 0.2, n: 3 }, { z: fw + 0.1, y: yb, w: 0.2, t: 0.12, n: 3 }]);
          cow.add('paint', ...lf.skin(range(z0 - 0.5, fw + 0.1, 8), { na: 32 })); cow.s('copper', cap(lf.ring(z0 - 0.52, 24).map((p) => V(p.x * 0.9, yb - 0.04 + (p.y - yb + 0.04) * 0.86, z0 - 0.49)), V(0, 0, 1))); }
        else { // only a little carburettor lip under the spinner: the radiator lives further back
          const lf = new Loft([{ z: z0 - 0.16, y: yb + 0.1, w: 0.13, t: 0.07, n: 2.6 }, { z: z0 - 0.9, y: yb + 0.02, w: 0.15, t: 0.1, n: 2.6 }, { z: fw + 0.2, y: yb + 0.06, w: 0.1, t: 0.06 }]); cow.add('paint', ...lf.skin(range(z0 - 0.16, fw + 0.2, 8), { na: 24 })); cow.s('hole', cap(lf.ring(z0 - 0.165, 20).map((p) => V(p.x * 0.8, yb + 0.1 + (p.y - yb - 0.1) * 0.75, z0 - 0.155)), V(0, 0, 1)));
        }
      } else { // turboprop: chin scoop and big side exhausts
        low.place(core(0.3, 1.9, 3), M(V(0, 0, fw + 0.1))); low.s('steel', tube(0.22, z0 + 0.02, z0 - 0.3, 24, 0.3));
        const zs = s.body === 3 ? z0 - 0.55 : z0 - 0.12, ys = s.body === 3 ? F.belly(zs) - 0.05 : -0.5, lf = new Loft([{ z: zs, y: ys, w: 0.2, t: 0.1, n: 2.6 }, { z: zs - 0.78, y: s.body === 3 ? F.belly(zs - 0.78) - 0.01 : Math.min(-0.5, yb + 0.04), w: 0.24, t: 0.16 }, { z: fw + 0.1, y: yb + 0.04, w: 0.16, t: 0.1 }]);
        cow.add('paint', ...lf.skin(range(zs, fw + 0.1, 8), { na: 32 })); cow.s('hole', cap(lf.ring(zs - 0.02, 24).map((p) => V(p.x * 0.88, ys + (p.y - ys) * 0.84, zs + 0.005)), V(0, 0, 1)));
        for (const sd of [1, -1]) { const x = body.at(fw + 0.65).w, ze = fw + 0.47; cow.s('hot', bar(V(sd * x * 0.7, -0.08, ze + 0.43), V(sd * (x + 0.14), -0.1, ze), 0.11, 18)); cow.s('hole', bar(V(sd * (x + 0.14), -0.1, ze - 0.001), V(sd * (x + 0.142), -0.1, ze - 0.006), 0.095, 18)); }
      }
    }
    const R0 = [1.36, 1.6, 1.5][st - 1] * (aero ? 0.86 : 1);
    if (s.body === 3) { const two3 = st === 3, o = { R: [1.35, 1.45, 1.42][st - 1] * (aero ? 0.88 : 1), blades: [5, 7, 5][st - 1], style: 'scimitar' as const, hubKey: 'lgrey' as const }; props.push(propeller(eng, V(0, 0, z0 + 0.12), { ...o, hub: r, len: two3 ? 0.2 : 0.62 })); if (two3) props.push(propeller(eng, V(0, 0, z0 + 0.4), { ...o, hub: r * 0.9, len: 0.6, dir: -1 })); }
    else if (st === 3) { props.push(propeller(eng, V(0, 0, z0 + 0.1), { R: R0, blades: 4, style: 'scimitar', hub: 0.36, len: 0.2, hubKey: 'alu' }), propeller(eng, V(0, 0, z0 + 0.38), { R: R0, blades: 4, style: 'scimitar', hub: 0.31, len: 0.62, dir: -1, hubKey: 'alu' })); }
    else props.push(propeller(eng, V(0, 0, z0 + (st === 2 ? 0.2 : 0.14)), { R: R0, blades: [2, 4][st - 1] + (st === 1 && !aero ? 1 : 0), style: st === 1 ? 'wood' : 'metal', hub: st === 2 ? 0.24 : 0.34, len: st === 2 ? 0.42 : 0.55, hubKey: st === 2 ? 'alu' : 'red' }));
  }
  const rear = F.ne && push ? mk('Rear engine', 'engine', V(0, 0, -2.6)) : eng;
  if (tailJet && !push) {
    const pitch2 = s.engine === 'vector', pitch2v = pitch2;
    F.ex.forEach(([x, y]) => {
      const at = V(x, y, F.zT), nz = nozzle(jk, s.stage, F.re), h = eng.child('nozzle', at.clone().add(V(0, 0, HINGE)), 'engine');
      h.place(nz.pre, M(at)); eng.place(nz.core, M(at)); addFlame(nz.flame, h, at, M(at));
      if (vert) swivel.push({ node: h, axis: V(1, 0, 0), kind: pitch2 ? 'vector' : 'nozzle', side: Math.sign(x) });
      if (pitch2) nozzles.push({ node: h, axis: V(1, 0, 0), kind: 'nozzle', side: Math.sign(x) });
      eng.place(core(F.re * 0.96, (F.wb ? 2.5 : 3.0) * k, s.stage), M(V(x, y, F.zT + 0.35)));
    });
    if (vert || s.stealth && s.loc === 'stack') nAft.s('black', cap(body.ring(F.zT + 0.01, 40), V(0, 0, -1)));
    else { // a short boat-tail closes the body down onto the nozzles, so no gap shows round them
      const e0 = F.ex[0], e1 = F.ex[F.ex.length - 1], r = F.re * 1.075, dx = e1[0] - e0[0], dy = e1[1] - e0[1], dd = dx * dx + dy * dy, L0 = 0.32, zE = F.zT - L0, as = range(0, 1, 96);
      /** a point on the edge round the nozzles: a circle for one engine, two joined by straight sides for a pair */ const hug = (v: number, o: V3) => { body.raw(F.zT, ((v % 1) + 1) % 1, o); const t = dd ? clamp(((o.x - e0[0]) * dx + (o.y - e0[1]) * dy) / dd) : 0, cx = e0[0] + dx * t, cy = e0[1] + dy * t, l = Math.hypot(o.x - cx, o.y - cy) || 1; o.x = cx + ((o.x - cx) / l) * r; o.y = cy + ((o.y - cy) / l) * r; };
      const Q = V(), flat = { uv: (_u: number, _v: number, p: V3): [number, number] => [p.z / 4, p.x / 4] }; nAft.add('paint', grid((u, v, o) => { body.raw(F.zT, v % 1, o); hug(v, Q); o.lerp(Q, lerp(u, smooth(0, 1, u), 0.5)); o.z = F.zT + 0.02 - u * (L0 + 0.02); }, range(0, 1, 8), as, flat)); nAft.s('burnt', cap(as.slice(0, 96).map((v) => { const o = V(); hug(v, o); o.z = zE + 0.004; return o; }), V(0, 0, -1)));
      const xm = Math.abs(e0[0]), side = s.loc === 'tail2';
      if (s.stealth) { // the skin runs on a little way over the nozzles and ends in teeth
        const N = side ? 14 : 10, reach = pitch2v ? 0.2 : 0.3, sleeve = (off: number) => (u: number, v: number, o: V3) => { hug(v, o); const gap = side ? smooth(xm * 0.75, xm * 1.05, Math.abs(o.x)) : 1, t = 1 - Math.abs((((v * N) % 1) + 1) % 1 * 2 - 1), m = 1 + (0.02 - 0.05 * u) * gap - off; o.x *= m; o.y *= m; o.z = zE + 0.01 - u * (0.08 + reach * t) * gap; };
        nAft.add('paint', grid(sleeve(0), range(0, 1, 4), range(0, 1, N * 8), flat)); nAft.s('dark', grid(sleeve(0.012), range(0, 1, 4), range(0, 1, N * 8), { flip: true }));
      }
      if (side) for (const sg of [1, -1]) { // between a pair the body closes down to an edge, filling the valley right up to each nozzle
        const L = F.re * 2.3, wedge = (off: number) => (u: number, v: number, o: V3) => { const h = r * (1 - u ** 1.7), q = r * (1 - 0.06 * u), w = xm - Math.sqrt(Math.max(0, q * q - h * h)); o.set(v * Math.max(0.02, w), e0[1] + sg * Math.max(0, h - off), zE + 0.006 - u * L); };
        nAft.add('paint', grid(wedge(0), range(0, 1, 14), range(-1, 1, 8), { ...flat, flip: sg < 0 }));
      }
    }
  } else if (push) {
    nAft.s('dark', cap(body.ring(F.zT, 40), V(0, 0, -1)));
    rear.place(core(F.wb ? 0.3 : 0.36, 1.7, s.stage), M(V(0, 0, F.zT + 0.5)));
    const R0 = [1.2, 1.28, 1.35][s.stage - 1] * (aero || F.wb ? 0.92 : 1), mkp = (z: number, b: number, d: 1 | -1, len: number, hub = 0.25) => props.push(propeller(rear, V(0, 0, z), { R: R0, blades: b + (s.body === 3 ? 2 : 0), style: s.stage === 1 && s.body < 3 ? 'metal' : 'scimitar', hub, len, dir: d, push: true, hubKey: 'alu' }));
    if (s.stage === 3) { mkp(F.zT - 0.12, 5, 1, 0.12); mkp(F.zT - 0.4, 5, -1, 0.5, 0.22); } else mkp(F.zT - 0.14, s.stage + 2, 1, 0.5);
    for (const sd of [1, -1]) { const x = body.at(F.zT + 1.3).w; nAft.s('hot', bar(V(sd * x * 0.7, 0.05, F.zT + 1.5), V(sd * (x + 0.12), 0.05, F.zT + 1.15), 0.085, 16)); nAft.s('hole', bar(V(sd * (x + 0.12), 0.05, F.zT + 1.149), V(sd * (x + 0.121), 0.05, F.zT + 1.145), 0.07, 14)); }
  }

  // ------------------------------------------------------------ wings
  const pf = planform(s, F), wings: Wing[] = [], wn: Node[] = [], /** outer panels */ wo: Node[] = [], foldU = naval && pf.cuts.length > 1 && s.wing !== 'swing' && s.wing !== 'biplane' && !s.smoke ? (pf.cuts[0].u1 + pf.cuts[1].u0) / 2 : 0;
  /** the wing part that carries something at this distance out */ const onWing = (sd: number, x: number) => (foldU && wings[0].u(x) > foldU ? wo : wn)[sd > 0 ? 0 : 1];
  let tips: V3[] = [];
  /** the swing panel's trailing edge with the wing swept right back, left side: where the tailplane should start */ let swTE: { x: number; z: number }[] = [], /** the same, spread */ spTE: { x: number; z: number }[] = [];
  const badge = lv.badge, num = lv.num + s.num;
  for (const sd of [1, -1] as const) {
    const w = new Wing(pf.st, sd, pf), n = mk(sd > 0 ? 'Left wing' : 'Right wing', 'aero', V(sd * 1.9, 0, 0));
    n.flex = sd;
    let o = n; // outer panel, hinged on carrier planes
    if (foldU) { const h = w.at(foldU, 0.4, true); o = n.child('Folding panel', h, 'aero'); fold.push({ node: o, axis: V(0, 0, 1), kind: 'fold', side: sd }); for (const c of [0.14, 0.3, 0.46, 0.62]) { const q = w.at(foldU, c, true); n.s('steel', bar(q.clone().add(V(0, -0.02, 0.07)), q.clone().add(V(0, -0.02, -0.07)), 0.035, 10)); } }
    controlWing(n, w, pf.cuts, controls, foldU ? { u: foldU, node: o } : undefined);
    wings.push(w); wn.push(n); wo.push(o);
    let tip = w;
    if (s.wing === 'swing') { // outer panel swivels on a pivot buried in the glove
      const b = F.bw, K = F.k, P = (x: number, z: number, ch: number, th: number): WSta => ({ x, y: F.wy, z: F.wz + z * K, ch: ch * K, th: th * K });
      const neo = s.body === 3, pv = V(sd * (b + (neo ? 0.95 : 0.72) * K), F.wy, F.wz - (neo ? 2.65 : 2.7) * K), o = n.child('Swing panel', pv, 'aero'), L = (x: number) => -1.5 - (x - 0.6) * Math.tan(SPREAD);
      const ow = neo && s.stealth ? new Wing([P(b + 0.6 * K, L(0.6), 2.45, 0.16), P(b + 2.75 * K, L(2.75), 1.8, 0.115), P(b + 5.35 * K, L(5.35), 0.95, 0.05)], sd, { round: 0, ur: 0.999, camber: 0.003 }) // stealth panel: no dog-tooth, a square-cut tip
        : neo ? new Wing([P(b + 0.6 * K, L(0.6), 2.45, 0.17), P(b + 2.7 * K, L(2.7), 1.85, 0.125), P(b + 2.75 * K, L(2.75) + 0.13, 1.96, 0.125), P(b + 5.05 * K, L(5.05) + 0.13, 1.12, 0.06), P(b + 5.6 * K, L(5.6) - 0.42, 0.34, 0.03)], sd, { round: 0.02, ur: 0.99, camber: 0.004 })
        : new Wing([P(b + 0.5 * K, -1.55, 2.35, 0.2), P(b + 5.0 * K, -2.75, 1.2, 0.085)], sd, { round: 0.3, ur: 0.97, camber: 0.004 });
      controlWing(o, ow, neo ? [{ u0: 0.2, u1: 0.56, c: 0.76, name: 'flap' }, { u0: 0.58, u1: 0.86, c: 0.74, name: 'aileron' }] : [{ u0: 0.2, u1: 0.62, c: 0.76, name: 'flap' }, { u0: 0.64, u1: 0.95, c: 0.76, name: 'aileron' }], controls);
      if (neo) for (const up of [true, false]) { const u = w.u(pv.x * sd), S = w.sec(u), y = w.at(u, clamp((S.z - pv.z) / S.ch), up).y; n.add('paint', ball(1, V(pv.x, y, pv.z - 0.1 * K), V(0.2 * K, 0.035 * K, 0.95 * K), 20)); } // the pivot hides under a low fairing
      else { const u = w.u(pv.x * sd), S = w.sec(u), hh = w.at(u, clamp((S.z - pv.z) / S.ch), true).y - F.wy + 0.012; n.s('steel', tube(0.26, hh, -hh, 28).applyMatrix4(M(pv, [Math.PI / 2, 0, 0]))); n.s('dark', tube(0.09, hh + 0.006, -hh - 0.006, 16).applyMatrix4(M(pv, [Math.PI / 2, 0, 0]))); }
      swing.push({ node: o, axis: V(0, 1, 0), kind: 'swing', side: sd });
      if (sd > 0) { const a = SWING, c = Math.cos(a), sn = Math.sin(a); swTE = [0.3, 0.5, 0.7, 0.85, 0.95, 1].map((u) => { const p = ow.at(u, 1, true), x = p.x - pv.x, z = p.z - pv.z; return { x: pv.x + x * c + z * sn, z: pv.z - x * sn + z * c }; }); spTE = [0, 0.15, 0.3, 0.5, 0.7, 1].map((u) => { const p = ow.at(u, 1, true); return { x: p.x, z: p.z }; }); }
      const dx = lerp(ow.x0, ow.x1, neo ? 0.5 : 0.62); for (const top of [true, false]) o.add('decal', ow.decal(dx, 0.4, 0.85 * K, 0.85 * K, top, 0.007, R(top && sd < 0 ? num : badge)));
      tip = ow; tips.push(ow.mid(1, 0.5));
    } else {
      const big = s.wing === 'delta' || s.wing === 'double' || s.wing === 'cropped' || blended(s), dx = lerp(w.x0, w.x1, foldU ? foldU * 0.6 : big ? 0.56 : 0.66), S = w.sec(w.u(dx)), dd = Math.min(S.ch * (big ? 0.42 : 0.56), (w.x1 - w.x0) * (foldU ? foldU * 0.62 : 0.3));
      for (const top of [true, false]) n.add('decal', w.decal(dx, big ? 0.46 : 0.4, dd, dd, top, 0.007, R(top && sd < 0 && s.wing !== 'biplane' ? num : badge)));
      { const q = w.sec(0.3); n.add('decal', w.decal(lerp(w.x0, w.x1, blended(s) ? 0.4 : 0.3), blended(s) ? 0.78 : 0.68, 0.13, 0.5, true, 0.007, R('nostep'))); void q; }
      tips.push(w.mid(1, 0.45));
    }
    // navigation lights, static wicks
    const tz = tip.mid(0.985, 0.12); (s.wing === 'swing' ? n.kids.find((q) => q.name === 'Swing panel')! : o).s(sd > 0 ? 'lampR' : 'lampG', ball(0.045, tz, V(0.8, 0.6, 1.5), 12));
    if (s.wing === 'biplane') {
      const up = new Wing([{ ...pf.st[0], x: 0, y: F.wy + 1.5, z: pf.st[0].z + 0.42 }, { ...pf.st[2], y: F.wy + 1.5 + 0.06, z: pf.st[0].z + 0.42 }], sd, pf), un = mk('Upper wing ' + sd, 'aero', V(sd * 0.9, 1.5, 0)); un.flex = sd;
      controlWing(un, up, pf.cuts, controls);
      un.add('decal', up.decal(up.x1 * 0.7, 0.4, 0.85 * F.k, 0.85 * F.k, true, 0.007, sd > 0 ? R(badge) : R(num)));
      const a = w.mid(0.72, 0.18), b = w.mid(0.72, 0.72), ua = up.at(up.u(a.x * sd), 0.2), ub = up.at(up.u(b.x * sd), 0.72);
      n.add('paint', strut(a, ua, 0.13, 0.035), strut(b, ub, 0.13, 0.035));
      const ca = V(sd * 0.3, body.skinY(F.wz - 0.2, 0.3), F.wz - 0.25), cb = V(sd * 0.3, body.skinY(F.wz - 1, 0.3), F.wz - 1.0);
      nCk.add('paint', strut(ca, up.at(up.u(0.48), 0.2), 0.12, 0.035), strut(cb, up.at(up.u(0.48), 0.75), 0.12, 0.035));
      const wi = (p: V3, q: V3) => n.s('steel', bar(p, q, 0.007, 5));
      wi(w.mid(0.08, 0.2), ua); wi(w.mid(0.08, 0.7), ub); wi(a, up.at(up.u(0.5), 0.2)); wi(b, up.at(up.u(0.5), 0.72));
    }
  }

  if (F.ne && s.loc === 'nose' && s.stage === 1 && s.body < 3 && (s.scoop === 'belly' || s.scoop === 'wings')) { // the radiator, away from the nose
    const box5 = (n: Node, x: number, y: (z: number) => number, z0: number, L: number, w: number, t: number) => { const lf = new Loft([{ z: z0, x, y: y(z0) - t * 0.55, w, t: t * 0.62, b: t * 0.62, n: 3.4 }, { z: z0 - L * 0.28, x, y: y(z0 - L * 0.28) - t * 0.45, w: w * 1.04, t: t * 0.7, b: t * 0.78, n: 3.4 }, { z: z0 - L * 0.75, x, y: y(z0 - L * 0.75) - t * 0.2, w: w * 0.98, t: t * 0.5, b: t * 0.62, n: 3 }, { z: z0 - L, x, y: y(z0 - L) + 0.02, w: w * 0.8, t: 0.05, b: 0.06, n: 3 }]); n.add('paint', ...lf.skin(range(z0, z0 - L, 18), { na: 36 })); const c = y(z0) - t * 0.55; n.s('hole', cap(lf.ring(z0 - 0.02, 28), V(0, 0, 1))); n.s('copper', cap(lf.ring(z0 - 0.1, 28).map((p) => V(x + (p.x - x) * 0.86, c + (p.y - c) * 0.82, z0 + 0.004)), V(0, 0, 1))); n.s('dark', ...[0.33, 0.66].map((q) => box(w * 1.7, 0.012, 0.02, V(x, c + t * 0.55 * (q * 2 - 1), z0 + 0.01)))); return lf; };
    if (s.scoop === 'belly') { const z0 = F.wz - 1.5 * F.T.kp, n = mk('Radiator', 'engine', V(0, -0.8, -0.3)); duct.push(box5(n, 0, (z) => F.belly(z) + 0.02, z0, 2.5 * F.T.kp / 0.79, 0.32, 0.31)); }
    else for (const sd of [1, -1]) { const w = wings[sd > 0 ? 0 : 1], x = F.bw + 0.72, S = w.sec(w.u(x)); box5(mk('Radiator ' + (sd > 0 ? 'L' : 'R'), 'engine', V(sd * 0.6, -0.7, 0)), sd * x, (z) => w.at(w.u(x), clamp((S.z - z) / S.ch, 0, 1), false).y + 0.03, S.z - S.ch * 0.36, S.ch * 0.66, 0.31, 0.17); }
  }

  // ------------------------------------------------------------ fins, stabilisers, canards, strakes
  const old = F.wb, K = F.T.kf, tz = old ? F.zT + (tailJet || push ? 1.6 : 1.95) : F.zT + (tailJet || push ? 2.75 : 2.5) * F.k, hasT = s.fins !== 'tailless' && s.fins !== 'none';
  const fr = old ? { round: 0.9, ur: 0.78 } : s.body === 2 ? { round: 0.45, ur: 0.92 } : { round: 0.15, ur: 0.97 };
  const fin = (x: number, y: number, z: number, cant: number, h: number, c0: number, c1: number, sweep: number, name: string, sd: number, down = 0.25) => {
    const w = new Wing([{ x: -down, y: 0, z: down > 0.3 ? -down * 0.5 : 0.1, ch: c0 * (down > 0.3 ? 0.72 : 1.05), th: 0.15 * K }, { x: 0, y: 0, z: 0, ch: c0, th: 0.14 * K }, { x: h, y: 0, z: -sweep, ch: c1, th: 0.06 * K }], 1, fr);
    const m = M(V(x, y, z), [0, 0, Math.PI / 2 - sd * cant]), n = mk(name, 'aero', V(sd * 0.7, 1.3, -0.9));
    const u = w.u(0), H = 0.7;
    n.add('paint', w.slab(0, u + 0.1, 0, 1).applyMatrix4(m), w.slab(u + 0.1, 0.9, 0, H).applyMatrix4(m), w.slab(0.9, 1, 0, 1).applyMatrix4(m));
    const a = w.mid(u + 0.1, H).applyMatrix4(m), b = w.mid(0.9, H).applyMatrix4(m), r = n.child('rudder', a);
    r.add('paint', w.slab(u + 0.105, 0.895, H + 0.008, 1).applyMatrix4(m));
    controls.push({ node: r, axis: b.sub(a).normalize(), kind: name === 'Ruddervator' ? 'ruddervator' : 'rudder', side: sd || 1 });
    const ds = Math.min(h * 0.4, w.sec(w.u(h * 0.52)).ch * 0.5);
    for (const f of [true, false]) n.add('decal', w.decal(h * 0.52, 0.36, ds, ds, f, 0.007, R((lv.fin ?? lv.num) + s.num), 'fin').applyMatrix4(m));
    if (s.jammer && !old) n.s('tan', ...[0.985].map((q) => ball(0.07, w.mid(q, 0.5).applyMatrix4(m), V(0.8, 0.8, 4.2), 14)));
    return { w, m, n };
  };
  const topAt = (z: number, x = 0) => body.skinY(z, x) - 0.03;
  /** one engine, or two stacked: the body is too slim to set two fins apart, so they get booms of their own */ const shelf = !old && !blended(s) && s.loc !== 'tail2' && !boom && (s.fins === 'twin' || s.fins === 'canted');
  let finTop: V3 | null = null, stab: { y: number; z: number; ch: number; th: number } | null = null;
  if (s.fins === 'single' || s.fins === 'ttail' || s.fins === 'tailless' || s.fins === 'cross') {
    const h = (s.fins === 'tailless' ? 2.5 : old ? 1.65 : 2.2) * K, c0 = (old ? 1.75 : s.fins === 'tailless' ? 3.2 : 2.7) * K, cross = s.fins === 'cross', q = fin(0, topAt(tz - c0 * 0.4), tz + (cross ? 0.35 * K : 0), 0, h * (cross ? 1.08 : 1), c0 * (cross ? 1.12 : 1), c0 * (old ? 0.5 : cross ? 0.44 : 0.36), old ? 0.6 * K : h * (cross ? 1.12 : 0.92), 'Fin', 0);
    finTop = q.w.mid(cross ? 0.6 : 0.97, cross ? 0.42 : 0.5).applyMatrix4(q.m);
    // dorsal fillet
    const f0 = topAt(tz + 1.1 * K), fl = new Wing([{ x: 0, y: 0, z: 1.3 * K, ch: 1.9 * K, th: 0.12 }, { x: h * 0.22, y: 0, z: -0.02, ch: 0.5 * K, th: 0.08 }], 1, { round: 0 });
    q.n.add('paint', fl.slab(0, 1, 0, 1, 6).applyMatrix4(M(V(0, Math.min(f0, topAt(tz)) , tz), [0, 0, Math.PI / 2])));
  } else if (boom && (s.fins === 'twin' || s.fins === 'canted')) { // two bodies, a fin on each
    const h = (old ? 1.55 : 2.2) * K, c0 = (old ? 1.65 : 2.6) * K; fin(0, topAt(tz - c0 * 0.4), tz, 0, h, c0, c0 * (old ? 0.5 : 0.38), old ? 0.5 * K : h * 0.85, 'Fin', 0);
  } else if (old && (s.fins === 'twin' || s.fins === 'canted')) { // on the ends of the tailplane, clear of the body
    const x = body.at(tz - 1.4 * K).w * 0.7 + 0.3 + 1.6 * K; for (const sd of [1, -1]) fin(sd * x, 0.12, tz - 0.3 * K, s.fins === 'canted' ? 0.2 : 0, 1.2 * K, 1.25 * K, 0.6 * K, 0.35 * K, 'Fin ' + (sd > 0 ? 'L' : 'R'), sd, 0.5 * K);
  } else if (s.fins === 'twin' || s.fins === 'canted') {
    const c = s.fins === 'canted' ? (s.stealth ? 0.5 : 0.36) : 0, h = 2.1 * K, c0 = 2.5 * K, bw = apart ? ax + F.re * 0.72 : body.at(tz - 1).w, x = shelf ? bw + 0.36 * K : Math.max(bw * (c ? 0.82 : 0.92), 0.5);
    for (const sd of [1, -1]) fin(sd * x, shelf ? 0.1 * K : topAt(tz - 1, x), tz + 0.25 * K, c, h, c0, c0 * (s.stealth ? 0.5 : 0.4), h * 0.8, 'Fin ' + (sd > 0 ? 'L' : 'R'), sd);
    if (shelf) for (const sd of [1, -1]) { // a flat boom beside the engine carries the fin and the tailplane
      const X = sd * (bw + 0.14 * K), y = 0.0, f = (z: number, w: number, t: number, q = X): Sta => ({ z, x: q, y, w: w * K, t: t * K, n: 2.8 }), lf = new Loft([f(tz + 2.9 * K, 0.06, 0.03, sd * bw * 0.9), f(tz + 1.7 * K, 0.3, 0.13), f(tz + 0.4 * K, 0.42, 0.16), f(tz - 1.9 * K, 0.42, 0.15), f(tz - 2.9 * K, 0.26, 0.05, sd * (bw + 0.24 * K))]); mk('Tail boom ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 0.9, 0.2, -0.9)).add('paint', ...lf.skin(range(tz + 2.9 * K, tz - 2.9 * K, 26), { na: 32 }));
    }
  } else if (s.fins === 'vtail') {
    const sharp = blended(s), h = (old ? 2.1 : sharp ? 2.85 : 2.6) * K, c0 = (old ? 1.5 : sharp ? 3.0 : 2.3) * K, vx = body.at(tz - 1).w * (sharp || s.loc === 'tail2' ? 0.93 : 0.8); // out on the shoulders
    for (const sd of [1, -1]) fin(sd * vx, topAt(tz - 1, vx), tz + (sharp ? 0.55 * K : 0), sharp ? 0.87 : 0.82, h, c0, c0 * (sharp ? 0.3 : 0.45), (old ? 0.35 : 0.8) * h, 'Ruddervator', sd).n.outer = sd; // on a twin fuselage each body keeps only its outer one
  }
  if (hasT && s.fins !== 'vtail') for (const sd of [1, -1] as const) {
    const high = (s.fins === 'ttail' || s.fins === 'cross') && finTop, x0 = high ? 0 : apart ? ax + F.re * 0.72 + 0.3 * K : shelf ? body.at(tz - 1).w + 0.3 * K : body.at(tz - 1.4 * K).w * 0.7, sp = (old ? 1.75 : 2.15) * K, c0 = (old ? 1.15 : 1.9) * K, sw0 = old ? 0.2 * K : 1.35 * K, y = high ? finTop!.y : s.loc === 'tail2' ? -0.02 : old ? 0.12 : -0.05, z0 = high ? finTop!.z + c0 * 0.45 : tz - (old ? 0.45 : 1.0) * K;
    // Behind a swing wing (F-111, F-14): a big all-moving tailplane. Its leading edge runs parallel to the wing's trailing edge at full sweep, just behind it, so swept they
    // read as one arrowhead; the root reaches forward under the glove to get there. The trailing edge is nearly straight across, a touch behind the nozzles, with square tips.
    let z = z0, sw = sw0, ch0 = c0, ch1 = c0 * (old ? 0.6 : 0.42), span = sp, z1: number | null = null;
    if (s.wing === 'swing' && !old && !high && swTE.length > 4 && (s.fins === 'single' || s.fins === 'twin' || s.fins === 'canted')) {
      const a = swTE[1], e = swTE[4], m = clamp((a.z - e.z) / (e.x - a.x), 1.0, 1.5), line = (x: number) => a.z - (x - a.x) * m, back = z0 - c0 - 0.15 * K; span = sp * 1.08;
      let le = line(x0) - 0.14 * K; for (const p of spTE) if (p.x > x0 - 0.2 && p.x < x0 + 0.3 + span + 0.4) le = Math.min(le, p.z - 0.2 * K + (p.x - x0) * m); // clear of the spread wing too
      z = clamp(le, back + c0 * 1.2, back + c0 * 2.3); ch0 = z - back; sw = (0.3 + span) * m; z1 = Math.min(back - 0.14 * (0.3 + span), z - sw - ch0 * 0.25); ch1 = z - sw - z1;
    }
    const w = new Wing([{ x: x0, y, z, ch: ch0, th: 0.12 * K }, { x: x0 + (high ? 0 : 0.3) + span, y, z: z - sw, ch: ch1, th: 0.05 * K }], sd, fr), n = mk('Stabiliser ' + (sd > 0 ? 'L' : 'R'), 'aero', V(sd * 1.5, high ? 1.6 : 0.1, -1.4), old ? V() : w.mid(0, 0.55));
    stab = { y, z, ch: ch0, th: 0.11 * K };
    if (old) controlWing(n, w, [{ u0: 0.2, u1: 0.94, c: 0.6, name: 'elevator' }], controls);
    else { n.add('paint', w.slab(0, 1, 0, 1)); controls.push({ node: n, axis: V(1, 0, 0), kind: 'stab', side: sd }); if (!high && !shelf && !apart) nAft.s('dark', tube(0.14, 0.03, -0.03, 18).applyMatrix4(M(V(sd * body.at(z - ch0 * 0.55).w * 0.995, y, z - ch0 * 0.55), [0, Math.PI / 2, 0]))); }
  }
  if (s.canards) for (const sd of [1, -1] as const) {
    // A jet's canards sit just ahead of the wing's leading edge (or its root extension) and a little above it, close-coupled. A long root extension or chine doesn't push them past the cockpit: there they sit on it, the way the Su-33's and J-20's do. Its trailing edge clears the wing's leading edge all the way out.
    const le = (x: number) => { const st = pf.st; let i = 0; while (i < st.length - 2 && st[i + 1].x < x) i++; const a = st[i], b = st[i + 1]; return lerp(a.z, b.z, clamp((x - a.x) / (b.x - a.x || 1))); };
    const lite = F.wb || F.ne, clear = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((f) => le(F.bw * 0.85 + 1.45 * K * f) + (0.3 + 1.35 + 0.2 * f) * K)), z = lite ? (F.wb ? 2.0 : 1.9) : Math.min(clear, F.zN - (s.radar >= 2 ? 3.0 : 2.5) * K, F.zc + 1.2 * K), q = body.at(z - 0.6 * K);
    const zs = [z - 0.15 * K, z - 0.7 * K, z - 1.2 * K], top = Math.min(...zs.map((zz) => body.skinY(zz, 0))), y = lite ? 0.18 : Math.min(clamp(F.wy + 0.4 * K, 0.3, q.y + q.t * 0.55), top - 0.14), side = (zz: number) => { const o = V(), p = V(); body.raw(zz, 0.25, p); if (p.y <= y) return 0.05; for (let i = 1; i <= 60; i++) { body.raw(zz, (1.25 - i / 120) % 1, o); if (o.y <= y) { const t = clamp((p.y - y) / Math.max(1e-4, p.y - o.y)); return Math.abs(lerp(p.x, o.x, t)); } p.copy(o); } return body.at(zz).w; }; // the skin's half-width at the canard's height, faceted or round
    const cheek = tailJet && s.intake === 'cheek', x0 = cheek && z < F.T.zi + 0.4 ? body.at(z).w + 0.5 * F.T.cs : Math.min(...zs.map(side)) - 0.03;
    const w = new Wing([{ x: x0, y, z, ch: 1.35 * K, th: 0.1 }, { x: x0 + 1.45 * K, y: y + 0.12, z: z - 1.05 * K, ch: 0.5 * K, th: 0.04 }], sd, { round: 0.2, ur: 0.95 }), n = mk('Canard ' + sd, 'aero', V(sd * 1.5, 0.3, 1.0), w.mid(0, 0.5)); n.outer = sd;
    n.add('paint', w.slab(0, 1, 0, 1)); controls.push({ node: n, axis: V(1, 0, 0), kind: 'canard', side: sd });
  }
  if (s.ventral) for (const sd of [1, -1]) {
    const z = tz - 0.3 * K, w = new Wing([{ x: -0.1, y: 0, z: 0, ch: 1.5 * K, th: 0.06 }, { x: 0.6 * K, y: 0, z: -0.6 * K, ch: 0.7 * K, th: 0.03 }], 1, { round: 0.1 }), x = body.at(z - 0.7).w * 0.6;
    mk('Ventral strake ' + sd, 'aero', V(sd * 0.5, -1.1, -0.9)).add('paint', w.slab(0, 1, 0, 1, 6).applyMatrix4(M(V(sd * x, body.skinY(z - 0.7, x, false) + 0.05, z), [0, 0, -Math.PI / 2 + sd * 0.4])));
  }

  // ------------------------------------------------------------ podded engines (wing or upper rear body)
  if (s.loc === 'wing' || s.loc === 'dorsal') {
    eng.explode = V(0, 0, 0);
    for (const sd of [1, -1] as const) {
      const w = wings[sd > 0 ? 0 : 1], xw = F.bw + (s.engine === 'turbofan' ? 1.35 : 1.5) * F.k, u = clamp(w.u(xw), 0, 0.9), S = w.sec(u), n = mk('Engine pod ' + (sd > 0 ? 'L' : 'R'), 'engine', V(sd * 1.9, s.loc === 'dorsal' ? 1.3 : -1.0, 1.4)); if (s.loc === 'wing') n.flex = sd;
      if (s.engine === 'prop') {
        const st = s.body === 3 ? 3 : s.stage, r = [0.34, 0.5, 0.36][st - 1], zf = S.z + 1.5 * F.k + 0.2, y = S.y, zb = S.z - S.ch * 0.95;
        const lf = new Loft([{ z: zf, x: sd * xw, y, w: r * 0.92, t: r * 0.92 }, { z: zf - 0.4, x: sd * xw, y, w: r * 1.06, t: r * 1.05, b: r * 1.15 }, { z: S.z - 0.5, x: sd * xw, y: y - 0.03, w: r * 0.98, t: r * 0.95, b: r * 1.2, n: 2.3 }, { z: zb, x: sd * xw, y: y - 0.02, w: 0.05, t: 0.05 }]);
        n.add('paint', ...lf.skin(range(zf, zb, 24), { na: 36 })); n.s('dark', cap(lf.ring(zf, 30), V(0, 0, 1)));
        for (const q of [1, -1]) for (let i = 0; i < (st === 3 ? 1 : 4); i++) n.s(st === 3 ? 'hot' : 'burnt', bar(V(sd * xw + q * r * 0.8, y + 0.05, zf - 0.5 - i * 0.2), V(sd * xw + q * (r * 1.1 + 0.1), y + 0.02, zf - 0.66 - i * 0.2 - (st === 3 ? 0.2 : 0)), st === 3 ? 0.1 : 0.035, 12));
        const R0 = [1.05, 1.15, 1.2][st - 1];
        props.push(propeller(n, V(sd * xw, y, zf + 0.1), { R: Math.min(R0, xw - F.bw * 0.4), blades: s.body === 3 ? [5, 6, 8][s.stage - 1] : [3, 4, 6][st - 1], style: st === 3 ? 'scimitar' : 'metal', hub: 0.24, len: 0.42, dir: sd, hubKey: s.body === 3 ? 'lgrey' : st === 2 ? 'alu' : 'red' }));
      } else {
        const p = pod(jk, s.stage), at = s.loc === 'wing' ? V(sd * xw, S.y - p.R - 0.22, S.z - p.len * 0.12) : V(sd * (body.at(F.T.D[0]).w + p.R + 0.28), body.at(F.T.D[0]).t + p.R * 0.45, F.T.D[0] + 0.3 * k);
        if (s.loc === 'wing' && s.engine !== 'turbofan') at.y = S.y - p.R - 0.14;
        n.place(p.pre, M(at)); addFlame(p.flame, n, at, M(at));
        if (s.loc === 'wing') n.add('paint', pylon(w.at(u, 0.35).add(V(0, 0.04, 0)), 0.5, Math.min(p.len * 0.6, S.ch * 0.8)));
        else { const q = new Wing([{ x: 0, y: 0, z: 0.9, ch: 1.9, th: 0.2 }, { x: 0.75, y: 0, z: 0.75, ch: 1.6, th: 0.16 }], 1, { round: 0 }), a = V(sd * body.at(F.T.D[0]).w * 0.55, body.at(F.T.D[0]).t * 0.45, at.z), ang = Math.atan2(at.y - p.R * 0.3 - a.y, (at.x - a.x) * sd); n.add('paint', q.slab(0, 1, 0, 1, 6).applyMatrix4(M(a, [0, 0, sd > 0 ? ang : Math.PI - ang]))); }
      }
    }
  }

  // ------------------------------------------------------------ specials
  if (s.crew === 'computer') {
    const n = mk('Flight computer', 'special', V(0, 1.9, -0.6)), z0 = c2 + 0.05, L = F.wb ? 1.2 : 1.7, y = (z: number) => body.skinY(z, 0);
    const lf = new Loft([{ z: z0, y: y(z0) - 0.03, w: 0.05, t: 0.03, n: 2.6 }, { z: z0 - 0.4, y: y(z0 - 0.4) - 0.02, w: 0.2, t: 0.17, b: 0.1, n: 2.8 }, { z: z0 - L * 0.7, y: y(z0 - L * 0.7) - 0.02, w: 0.2, t: 0.16, b: 0.1, n: 2.8 }, { z: z0 - L, y: y(z0 - L) - 0.04, w: 0.06, t: 0.04 }]);
    if (!vert) {
    n.add('paint', ...lf.skin(range(z0, z0 - L, 14), { na: 28 }));
    n.s('eye', box(0.16, 0.03, 0.02, V(0, y(z0 - 0.3) + 0.11, z0 - 0.19), [-0.6, 0, 0])); n.s('dark', box(0.22, 0.02, 0.5, V(0, y(z0 - 0.8) + 0.155, z0 - 0.85)));
    for (const x of [0.07, -0.07]) n.s('black', bar(V(x, y(z0 - L * 0.75) + 0.1, z0 - L * 0.72), V(x * 1.3, y(z0 - L * 0.8) + 0.42, z0 - L * 0.86), 0.008, 6));
    }
    const zb = F.wb ? (F.ne ? -0.9 : 0.9) : F.T.zG + 0.2 * k, yb = Math.min(F.belly(zb)), e = mk('Sensor turret', 'special', V(0, -1.0, 0.8)); // electro-optic ball
    e.s('dark', tube(0.16, 0.05, -0.05, 20).applyMatrix4(M(V(0, yb - 0.01, zb), [Math.PI / 2, 0, 0]))); e.s('grey', ball(0.165, V(0, yb - 0.11, zb))); e.s('lens', ball(0.085, V(0, yb - 0.15, zb + 0.095))); e.s('eye', ball(0.024, V(0.08, yb - 0.11, zb + 0.14), V(1, 1, 1), 10));
  }
  if (s.sensor && s.sensor !== 'none') { // a long-range camera under the chin (F-14), an infrared ball ahead of the windscreen (MiG-29), both in one chin pod (F-14D), or one faceted window on a stealth jet (F-35)
    const n = mk(s.sensor === 'camera' ? 'Long-range camera' : s.sensor === 'irst' ? 'Infrared search' : 'Camera and infrared', 'radar', V(0, -0.9, 1.4)), chin = s.stealth || s.sensor !== 'irst';
    if (chin) {
      const front = F.zN - (s.radar >= 2 ? 1.9 : 1.5) * k, z = Math.min(front, Math.max(F.T.zG + 0.9 * k, s.intake === 'chin' ? F.T.zi + 0.8 * k : -1e9)), y = F.belly(z), w = s.sensor === 'both' ? 0.24 * k : 0.13 * k;
      if (s.stealth) { // flat-sided fairing with one sapphire window, sloped back
        n.add('paint', ...new Loft([{ z: z + 0.5 * k, y: y + 0.03, w: 0.04, t: 0.02, b: 0.02, f: 1 }, { z: z + 0.15 * k, y: y - 0.02, w: w * 1.3, t: 0.05, b: 0.08, f: 1 }, { z: z - 0.35 * k, y: y - 0.01, w: w * 1.2, t: 0.05, b: 0.07, f: 1 }, { z: z - 0.75 * k, y: y + 0.03, w: 0.05, t: 0.02, b: 0.02, f: 1 }]).skin(range(z + 0.5 * k, z - 0.75 * k, 10), { na: 24 }));
        n.s('lens', box(w * 1.6, 0.012, 0.24 * k, V(0, y - 0.052, z + 0.32 * k), [-0.3, 0, 0]));
      } else {
        const r = s.sensor === 'both' ? 0.15 * k : 0.12 * k, yc = y - r * 0.75, z0 = z + 0.42 * k, z1 = z - 0.55 * k;
        n.add('paint', ...new Loft([{ z: z0, y: yc, w: w, t: r, b: r, n: s.sensor === 'both' ? 2.6 : 2.1 }, { z: z0 - 0.2 * k, y: yc, w: w, t: r, b: r, n: s.sensor === 'both' ? 2.6 : 2.1 }, { z: z1 + 0.25 * k, y: yc + r * 0.25, w: w * 0.9, t: r * 0.8, b: r * 0.6, n: 2.4 }, { z: z1, y: y - 0.02, w: 0.04, t: 0.02, b: 0.02 }]).skin(range(z0, z1, 10), { na: 28 }));
        const two = s.sensor === 'both', disc = (rr: number, x: number, dz: number, key: 'dark' | 'lens') => n.s(key, tube(rr, 0.012, 0, 20).applyMatrix4(M(V(x, yc, z0 + dz), [0, 0, 0])));
        if (two) { n.s('dark', box(w * 1.7, r * 1.55, 0.014, V(0, yc, z0 + 0.004))); for (const x of [w * 0.47, -w * 0.47]) disc(r * 0.58, x, 0.012, 'lens'); } else { disc(r * 0.92, 0, 0.004, 'dark'); disc(r * 0.6, 0, 0.012, 'lens'); }
      }
    } else { // the ball sits just ahead of the windscreen, off to the right
      const z = c1 + 0.14 * k, w = body.at(z).w, x = -Math.min(0.14 * k, w * 0.3), y = body.skinY(z, x), r = 0.1 * k;
      n.s('grey', ball(r, V(x, y + 0.015, z))); n.s('lens', ball(r * 0.75, V(x, y + 0.04, z + r * 0.4)));
    }
  }
  if (s.supercruise && !noseIn) { // chine fences and dump vents mark the long-legged body
    for (const sd of [1, -1]) { const g = grid((u, v, o) => body.p(F.zT + lerp(2.1, 1.5, u) * k, sd > 0 ? lerp(0.1, 0.2, v) : lerp(0.4, 0.3, v), o), range(0, 1, 4), range(0, 1, 8), { off: 0.006, flip: sd < 0 }); nAft.s('hot', g); }
  }

  // ------------------------------------------------------------ weapons
  const stores: StoreKey[] = [], rack: { key: StoreKey; node: Node; wing: boolean; out: boolean }[] = [], muzzles: V3[] = [], P = points(full), inside: Node[] = [], spots: NonNullable<Extras['spots']> = []; let lowest = 0;
  /** where one, two, three or four stores sit under a pylon */ const spread = (n: number): [number, number, number][] => (n === 1 ? [[0, 0, 0]] : n === 2 ? [[0.19, -0.05, 0], [-0.19, -0.05, 0]] : n === 3 ? [[0.23, -0.05, 0], [-0.23, -0.05, 0], [0, -0.2, 0]] : [[0.16, -0.05, 0.75], [-0.16, -0.05, 0.75], [0.16, -0.05, -0.75], [-0.16, -0.05, -0.75]]);
  const put1 = (host: Node, it: StoreKey, at: V3, ex: V3, wing: boolean, k = 1) => { const c = host.child('store', at, 'weapons', ex); c.place(store(it), M(at, [0, 0, 0], k)); rack.push({ key: it, node: c, wing, out: host.name !== 'Weapons bay' }); if (it === 'gunpod') muzzles.push(V(at.x, at.y - 0.23, at.z + 1.8)); };
  let under = { y: 0, z: 0 }; /** a load under a body, x from the middle of the plane */ const belly = (host: Node, x: number, [it, n]: Load, at = under) => { const { y, z } = at; host.add('paint', pylon(V(x, y + 0.06, z), 0.2, 1.2)); for (const [dx, dy, dz] of spread(n)) { put1(host, it, V(x + dx * 1.15, y - 0.14 + dy, z + 0.1 + dz), V(0, -1.3, 0), false); stores.push(it); } };
  if (!aero) {
    const gunN = mk('Guns', 'weapons', V(0, 0, 0)), zs = F.ne ? F.zN - 0.3 : front - 0.35;
    if (s.gun === 'mg') for (const sd of [1, -1]) {
      if (F.ne) { const z = F.fw + 0.25, x = 0.2, y = body.skinY(z, x); gunN.place(barrel(0.75, 0.022), M(V(sd * x, y + 0.02, z - 0.1))); muzzles.push(V(sd * x, y + 0.02, z + 0.65)); gunN.add('paint', ball(0.085, V(sd * x, y, z - 0.35), V(0.8, 0.7, 4))); }
      else { const y = -0.18, x = body.at(zs - 0.6).w; gunN.place(barrel(0.6, 0.022), M(V(sd * x * 0.97, y, zs - 0.6))); muzzles.push(V(sd * x * 0.97, y, zs)); gunN.s('dark', ball(0.06, V(sd * x * 0.97, y, zs - 0.6), V(0.7, 0.9, 4))); }
    }
    if (s.gun === 'cannon') {
      if (F.wb || F.ne || s.loc === 'wing') for (const sd of [1, -1]) { const w = wings[sd > 0 ? 0 : 1]; for (const d of [0, 0.26]) { const xw = F.bw + (s.loc === 'wing' ? 2.45 : 1.5) * K + d, n = onWing(sd, xw), a = w.mid(Math.min(0.9, w.u(xw)), 0.02); n.place(barrel(0.85, 0.028), M(a.clone().add(V(0, 0, -0.15)))); if (!d) muzzles.push(a.clone().add(V(0, 0, 0.7))); n.s('steel', tube(0.05, 0.12, -0.2, 12).applyMatrix4(M(a))); } }
      else for (const sd of [1, -1]) { const x = body.at(zs - 0.3).w * 0.62, y = body.skinY(zs - 0.3, x, false) - 0.0; gunN.place(barrel(0.75, 0.032), M(V(sd * x, y, zs - 0.45))); muzzles.push(V(sd * x, y, zs + 0.3)); gunN.add('paint', ball(0.1, V(sd * x, y + 0.02, zs - 0.75), V(0.8, 0.8, 5))); }
    }
    if (s.gun === 'rotary') {
      if (F.wb) { const x = F.bw + 0.42, a = wings[0].at(clamp(wings[0].u(x)), 0.35); gunN.place(store('gunpod'), M(V(a.x, a.y + 0.03, a.z))); muzzles.push(V(a.x, a.y - 0.2, a.z + 1.8)); }
      else { const z = Math.min(zc - 0.2, 3.4 * k), x = body.at(z).w, y = 0.3; const p = V(x * 0.8, y, z); gunN.place(gatling(0.7), M(p)); muzzles.push(p.clone().add(V(0, 0, 0.75))); gunN.add('paint', ...new Loft([{ z: z + 0.25, x: p.x, y, w: 0.13, t: 0.13 }, { z: z - 0.3, x: p.x, y, w: 0.15, t: 0.15 }, { z: z - 1.6, x: p.x * 0.8, y: y * 0.8, w: 0.04, t: 0.05 }]).skin(range(z + 0.25, z - 1.6, 10), { na: 22 })); gunN.s('hole', cap(range(0, 1, 20).slice(0, 20).map((t) => V(p.x + Math.cos(t * 6.2832) * 0.125, y + Math.sin(t * 6.2832) * 0.125, z + 0.24)), V(0, 0, 1))); gunN.s('burnt', grid((u, v, o) => body.p(z + 0.3 + u * 0.7, lerp(0.05, 0.085, v), o), range(0, 1, 6), range(0, 1, 5), { off: 0.005, flip: true })); }
    }
    // ---- hardpoints
    if (s.stealth) { // two large and two small bays share one set of doors in the belly
      const zA = 1.35 * k, zB = -2.6 * k, bw = 0.7, n = mk('Weapons bay', 'weapons', V(0, -1.0, 0)), yb = Math.min(...range(zA, zB, 8).map((z) => body.skinY(z, bw * 0.9, false))), zm = (zA + zB) / 2;
      const ins = n.child('bay inside', V(0, yb, zm), 'weapons'); inside.push(ins);
      ins.s('primer', box(bw * 2, 0.02, zA - zB, V(0, yb, zm))); for (let i = 0; i < 7; i++) ins.s('primerD', box(bw * 2, 0.05, 0.05, V(0, yb - 0.02, lerp(zA, zB, (i + 0.5) / 7)))); for (const x of [0, 0.43, -0.43]) ins.s('dark', box(0.045, 0.16, zA - zB, V(x, yb - 0.06, zm)));
      const tooth = (t: number) => 0.14 * (1 - Math.abs(((t * 2) % 1) * 2 - 1));
      for (const sd of [1, -1]) { const h = V(sd * bw, yb, zm), d = n.child('bay door', h, 'weapons'); d.add('paint', grid((u, v, o) => o.set(sd * lerp(bw, 0.0, v), yb - 0.012, lerp(zA + tooth(v * 0.5), zB - tooth(v * 0.5), u)), range(0, 1, 12), range(0, 1, 8), { uv: (_u, _v, p) => [p.z / 4, p.x / 4] })); bay.push({ node: d, axis: V(0, 0, 1), kind: 'bay', side: sd }); }
      for (const sd of [1, -1]) {
        const L = sd > 0, big = s.pts![L ? 'bigL' : 'bigR'], small = s.pts![L ? 'smallL' : 'smallR']; spots.push({ id: L ? 'bigL' : 'bigR', side: sd, at: V(sd * 0.21, yb - 0.1, zm) }, { id: L ? 'smallL' : 'smallR', side: sd, at: V(sd * 0.56, yb - 0.1, zm + 0.5) });
        if (big) for (let i = 0; i < big[1]; i++) { const c = big[1]; put1(n, big[0], V(sd * (c > 2 && i > 1 ? 0.3 : c > 2 ? 0.14 : 0.21), yb - 0.05, zm + (c === 1 ? 0 : i % 2 ? -1.0 : 0.95)), V(0, -0.8, 0), false, big[0] === 'iron' || big[0] === 'guided' ? 0.82 : 0.76); stores.push(big[0]); }
        if (small) { put1(n, small[0], V(sd * 0.56, yb - 0.04, zm + 0.5), V(sd * 0.3, -0.6, 0), false, 0.7); stores.push(small[0]); }
      }
    }
    const warb = F.wb || s.wing === 'biplane', rowX: Record<string, number> = s.wing === 'swing' ? { w1: 0.25, w2: 1.0 } : s.loc === 'wing' || s.loc === 'apart' ? { w2: warb ? 2.5 : 2.6, w3: 3.4 } : F.wb ? { w1: 1.35, w2: 2.5 } : s.wing === 'delta' || s.wing === 'double' ? { w1: 0.75, w2: 1.6, w3: 2.35 } : { w1: 0.8, w2: 1.75, w3: 2.75 }, lim = wings[0].x1 - (s.wing === 'swing' ? 0.1 : 0.4) * k;
    for (const p of P) {
      if (p.id.startsWith('chin') || p.id.startsWith('nac')) { // a pod station on the intake trunk, or a tank station under a set-apart engine
        const sd = p.id.endsWith('L') ? 1 : -1, l = s.pts![p.id], chin = p.id.startsWith('chin'), z = chin ? Math.min(zc - 0.3 * k, F.T.zi - 0.9 * k) : F.wz - 1.2 * k;
        let x = chin ? (s.intake === 'cheek' ? body.at(z).w + 0.25 * F.T.cs : body.at(z).w * 0.55) : ax, y = chin ? F.belly(z) : ay - F.re; for (const d of duct) { const q = d.at(z); if (Math.abs(Math.abs(q.x) - x) < 0.5) y = Math.min(y, q.y - q.b); }
        x *= sd; spots.push({ id: p.id, side: sd, at: V(x, y - 0.1, z) }); if (l) { belly(nMid, x, l, { y: y + 0.02, z }); lowest = Math.min(lowest, y - 0.6); } continue;
      }
      if (p.id === 'mid' && s.loc === 'apart') { // the front of the tunnel between set-apart engines
        const l = s.pts!.mid, z = under.z + 2.3 * k, y = Math.min(F.belly(z), ...duct.filter((d) => Math.abs(d.at(z).x) < 0.1).map((d) => d.at(z).y - d.at(z).b)); spots.push({ id: 'mid', side: 0, at: V(0, y - 0.1, z) });
        if (l) { belly(nMid, 0, l, { y, z }); lowest = Math.min(lowest, y - 0.13 - (l[0] === 'tank' ? 0.72 : 0.5) - (l[1] === 3 ? 0.2 : 0)); } continue;
      }
      if (!p.out || p.id === 'mid') continue; const l = s.pts![p.id], [it, n] = l ?? ['none' as StoreKey, 0], deep = it === 'tank' ? 0.72 : it === 'iron' || it === 'guided' || it === 'rockets' ? 0.55 : 0.42;
      if (p.id.startsWith('belly')) { // a twin fuselage hangs these once the body has been doubled
        const z = -0.55 * k - (F.T.back ?? 0) * 0.5, y = Math.min(F.belly(z), ...duct.filter((d) => Math.abs(d.at(z).x) < 0.1).map((d) => d.at(z).y - d.at(z).b)); under = { y, z }; if (l) lowest = Math.min(lowest, y - 0.13 - deep - (n === 3 ? 0.2 : 0)); if (p.id !== 'belly') continue;
        spots.push({ id: 'belly', side: 0, at: V(0, y - 0.1, z) }); if (l) belly(nMid, 0, l); continue;
      }
      const sd = p.id.endsWith('L') ? 1 : -1, w = wings[sd > 0 ? 0 : 1]; for (let i = 0; i < n; i++) stores.push(it);
      if (p.id.startsWith('tip')) { const t = w.mid(0.995, 0.4); spots.push({ id: p.id, side: sd, at: V(t.x + sd * 0.14, t.y + 0.05, t.z) }); if (!l) continue; const h = onWing(sd, w.x1); h.s('lgrey', box(0.05, 0.07, 1.9, V(t.x + sd * 0.02, t.y, t.z))); put1(h, it, V(t.x + sd * 0.14, t.y + 0.078, t.z + 0.1), V(sd * 0.7, 0, 0.3), true); lowest = Math.min(lowest, t.y - 0.4); continue; }
      const x = Math.min(F.bw + rowX[p.id.slice(0, 2)] * F.k * (warb ? 0.9 : 1), lim), u = clamp(w.u(x), 0, 0.97), S = w.sec(u), top = w.at(u, 0.42), d = warb ? 0.14 : 0.24, foot = V(top.x, top.y + 0.03 - d, top.z), zz = foot.z + 0.15; spots.push({ id: p.id, side: sd, at: V(foot.x, foot.y + (l ? 0 : d), zz) }); if (!l) continue; const h = onWing(sd, x);
      h.add('paint', pylon(top.clone().add(V(0, 0.03, 0)), d, Math.min(1.5, S.ch * 0.6))); h.s('lgrey', box(0.07, 0.04, 1.1, V(foot.x, foot.y, zz - 0.05))); if (n > 1) for (const z of n === 4 ? [0.95, 0.55, -0.55, -0.95] : [0.2, -0.35]) h.s('lgrey', box(n === 3 ? 0.44 : 0.36, 0.05, 0.14, V(foot.x, foot.y - 0.03, zz + z)));
      for (const [dx, dy, dz] of spread(n)) put1(h, it, V(foot.x + dx, foot.y - 0.02 + dy, zz + dz), V(0, -1.1, 0.2), true); lowest = Math.min(lowest, foot.y - deep - (n === 3 ? 0.2 : 0));
    }
    if (F.ne && s.radar > 0) { const p = wings[1], u = p.u(p.x1 * 0.72), a = p.mid(u, 0.0); onWing(-1, p.x1 * 0.72).place(store('radarpod'), M(V(a.x, a.y + 0.25, a.z - 0.1), [0, 0, 0], 0.8 + s.radar * 0.12)); stores.push('radarpod'); }
  }

  // ------------------------------------------------------------ defences
  if (s.armour) {
    const n = mk('Armour', 'defence', V(0, -0.5, 1.0)), z0 = zc + 0.85, z1 = zc - 0.95;
    for (const sd of [1, -1]) {
      const g = (u0: number, u1: number, v0: number, v1: number) => grid((u, v, o) => body.p(lerp(z0, z1, u), sd > 0 ? (lerp(0.1, -0.12, v) + 1) % 1 : lerp(0.4, 0.62, v), o), range(u0, u1, 6), range(v0, v1, 6), { off: 0.032, flip: sd > 0 });
      for (const [a, b] of [[0, 0.32], [0.34, 0.66], [0.68, 1]]) for (const [c, d] of [[0, 0.48], [0.52, 1]]) { n.s('olive', g(a, b, c, d)); const o = V(); for (const u of [a + 0.03, b - 0.03]) for (const v of [c + 0.05, d - 0.05]) { body.p(lerp(z0, z1, u), sd > 0 ? (lerp(0.1, -0.12, v) + 1) % 1 : lerp(0.4, 0.62, v), o); n.s('steel', ball(0.018, V(o.x + sd * 0.037, o.y, o.z), V(1, 1, 1), 8)); } }
    }
    if (F.ne) n.s('olive', grid((u, v, o) => body.p(F.fw + lerp(0.95, 0.15, u), lerp(0.62, 0.88, v), o), range(0, 1, 4), range(0, 1, 10), { off: 0.035 }));
    else { for (const sd of [1, -1]) n.s('olive', grid((u, v, o) => body.p(lerp(F.zT + 2.0, F.zT + 0.5, u), sd > 0 ? (lerp(0.06, -0.1, v) + 1) % 1 : lerp(0.44, 0.6, v), o), range(0, 1, 6), range(0, 1, 6), { off: 0.03, flip: sd > 0 })); }
  }
  if (s.flares) {
    const n = mk('Flare dispensers', 'defence', V(0, 0.6, -1.0)), z = F.wb ? -2.3 : F.zT + 1.9;
    for (const sd of [1, -1]) {
      const x = body.at(z).w * 0.62, y = body.skinY(z, x, false), a = sd * 0.75, m = M(V(sd * x * 1.02, y + 0.04, z), [0, 0, a]);
      n.s('dark', box(0.3, 0.1, 0.5).applyMatrix4(m)); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) n.s((i + j) % 5 ? 'alu' : 'red', box(0.052, 0.012, 0.052, V(-0.1 + i * 0.067, -0.052, -0.2 + j * 0.067)).applyMatrix4(m));
      if (!F.wb) { const x2 = body.at(z - 0.3).w * 0.55, y2 = body.skinY(z - 0.3, x2); const m2 = M(V(sd * x2, y2 + 0.015, z - 0.3), [0, 0, -sd * 0.5]); n.s('dark', box(0.24, 0.05, 0.42).applyMatrix4(m2)); for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) n.s('alu', box(0.05, 0.012, 0.05, V(-0.067 + i * 0.067, 0.028, -0.168 + j * 0.067)).applyMatrix4(m2)); }
    }
  }
  if (s.jammer) {
    const n = mk('Jammer blades', 'defence', V(0, 0.9, 0)), z = Math.min(F.wb ? -2.6 : -1.6 * k, fan ? fan.z - fan.r * 2.4 - 1 : 99);
    for (const [dz, up] of [[0, 1], [0.55, 1], [0.3, -1], [0.9, -1]] as const) { const zz = z + dz, y = body.skinY(zz, 0, up > 0); if (tailJet && s.intake === 'chin' && up < 0) continue; const w = new Wing([{ x: 0, y: 0, z: 0.12, ch: 0.26, th: 0.03 }, { x: 0.26, y: 0, z: 0.0, ch: 0.13, th: 0.015 }], 1, { round: 0.2 }); n.s(up > 0 ? 'lgrey' : 'black', w.slab(0, 1, 0, 1, 4).applyMatrix4(M(V(0, y - up * 0.02, zz), [0, 0, (up * Math.PI) / 2]))); }
  }
  if (s.turret) {
    const n = mk('Laser turret', 'defence', V(0, 1.6, -0.6)), z = Math.min(F.wb ? Math.min(-2.2, c2 - 0.4) : Math.min(c2 - 1.0, -0.4 * k), fan ? fan.z - fan.r * 2.5 : 99);
    const top = Math.max(body.skinY(z, 0), ...duct.map((d) => (z < d.z0 && z > d.z1 && Math.abs(d.at(z).x) < 0.1 ? d.at(z).y + d.at(z).t : -9)));
    n.s('dark', revolve([[0.1, 0.0], [0.1, 0.15], [-0.06, 0.2], [-0.06, 0]], 24).applyMatrix4(M(V(0, top + 0.05, z), [-Math.PI / 2, 0, 0]))); n.s('grey', ball(0.14, V(0, top + 0.2, z))); n.s('lens', ball(0.07, V(0, top + 0.24, z + 0.085))); n.s('lampR', ball(0.018, V(0.085, top + 0.24, z + 0.09), V(1, 1, 1), 8));
    for (const sd of [1, -1]) { const zz = F.wb ? F.zT + 1.8 : F.zT + 0.9, x = body.at(zz).w; n.s('lens', ball(0.06, V(sd * x * 0.98, 0.14, zz), V(0.7, 1, 1), 12)); n.s('dark', tube(0.075, 0.02, -0.02, 14).applyMatrix4(M(V(sd * x * 0.97, 0.14, zz), [0, Math.PI / 2, 0]))); }
  }

  // ------------------------------------------------------------ display kit
  if (s.smoke) for (const sd of [1, -1]) {
    const w = wings[sd > 0 ? 0 : 1];
    if (s.wing === 'swing' || blended(s)) { const z = F.zT + 0.4, y = -F.re * 0.9; const n = mk('Smoke pod', 'show', V(0, -0.8, -0.6)); n.place(store('smoke'), M(V(sd * 0.3, y, z + 0.4))); smoke.push(V(sd * 0.3, y - 0.1, z - 0.4)); continue; }
    const t = w.mid(0.992, 0.45), n = mk('Smoke pod', 'show', V(sd * 2.6, 0, 0)); n.flex = sd; n.place(store('smoke'), M(V(t.x + sd * 0.06, t.y + 0.09, t.z))); smoke.push(V(t.x + sd * 0.06, t.y, t.z - 0.75));
  }
  if (aero && !F.wb) for (const sd of [1, -1]) nMid.add('decal', body.decal(-0.1 * k, 2.4 * k, s.wing === 'straight' || s.intake === 'cheek' ? 0.14 : 0.1, 0.3 * k, sd, R('show')));

  // ------------------------------------------------------------ decals on the body
  {
    const zd = F.wb ? -2.3 : (F.ne ? F.fw - 0.1 : front - 0.45), size = F.wb ? 0.55 : 0.42, z2 = Math.min(-3.0 * k, cA - 0.1);
    const hostD = F.wb ? (zd < c2 && zd > c3 ? nMid : nAft) : c1b < zd - size && !(F.ne && c1 >= F.fw - 0.3) ? nFwd : nCk;
    for (const sd of [1, -1]) {
      hostD.add('decal', body.decal(zd, size, 0.03, size, sd, R(F.wb ? badge : num)));
      if (!F.wb && !aero) nAft.add('decal', body.decal(z2, 0.6, 0.0, 0.6, sd, R(badge)));
      nCk.add('decal', body.decal(zc + 0.1, 0.46, 0.07, 0.115, sd, R('rescue')), body.decal(zc - 0.5, 0.34, 0.02, 0.17, sd, R('stencil')));
    }
  }

  // ------------------------------------------------------------ undercarriage
  const dragger = F.ne && F.wb && !push, propR = props.length ? Math.max(...props.map((p) => (p.disc.items[0]?.[1] as any)?.parameters?.radius ?? 1.4)) : 0;
  const minB = Math.min(...range(F.zN - 0.5, F.zT, 24).map((z) => F.belly(z)), ...duct.map((d) => d.at(0.6).y - d.at(0.6).b));
  const low = Math.min(minB, lowest), bayOpen = s.stealth && stores.length ? 0.5 : 0;
  let contact: [V3, V3];
  const fixed = dragger && (aero || s.wing === 'biplane');
  const gn = (name: string, pivot: V3, axis: V3, p: Pre, sd = 1) => { const n = mk(name, 'body', V(0, -0.9, 0), pivot); n.place(p, M()); gear.push({ node: n, axis, kind: fixed ? 'fixed' : 'gear', side: sd }); };
  if (dragger) {
    const zM = (s.wing === 'straight' || s.wing === 'biplane' ? 1.15 : 0.9) * F.k + 0.1 - (F.T.back ?? 0), need = Math.max(1.32 - 0.12 * (propR < 1.3 ? 1 : 0), propR * 0.93 - 0.02, -low + 0.35 - 0.1), yA = -need + 0.02, x = s.wing === 'biplane' || fixed ? 0.95 : Math.min(1.35, wings[0].x1 * 0.4), topY = fixed ? F.belly(zM) + 0.12 : wings[0].at(clamp(wings[0].u(x)), 0.3).y;
    for (const sd of [1, -1]) gn('Main gear', V(sd * x, topY, zM), V(0, 0, -sd), leg({ top: V(sd * (fixed ? 0.26 : x), topY + 0.05, zM - 0.05), axle: V(sd * x, yA + 0.3 * bush, zM), r: 0.3 * bush, w: 0.17 * bush * bush, heavy: bush, spat: fixed, door: fixed ? 0 : (sd as 1 | -1) }), sd);
    const zW = F.zT + 0.95, yW = F.belly(zW); gn('Tail wheel', V(0, yW, zW), V(1, 0, 0), leg({ top: V(0, yW + 0.12, zW + 0.15), axle: V(0, yW - 0.2, zW - 0.05), r: 0.12, w: 0.08, door: 0, heavy: 0.6 }));
    contact = [V(0, yA, zM), V(0, yW - 0.32, zW - 0.05)];
  } else {
    const gy = Math.min(low - 0.4 - bayOpen, minB - 0.72, push ? -propR - 0.3 : 0, F.ne ? -propR - 0.22 : 0, s.loc === 'wing' && s.engine === 'prop' ? -1.5 : 0);
    const zM = F.T.zM, zNs = Math.min(s.body === 3 && !F.ne ? zc + 0.15 : 99, F.T.zG, F.ne ? F.fw - 0.25 : 99, front - 0.25), chin = duct.find((d) => Math.abs(d.at(0).x) < 0.1 && d.at(0).y < 0), yN = chin && zNs < chin.z0 ? chin.at(zNs).y - chin.at(zNs).b : F.belly(zNs), zNg = chin ? Math.min(zNs, chin.z0 - 0.7) : zNs;
    const yTopN = chin ? chin.at(zNg).y - chin.at(zNg).b : yN, xm = Math.max(F.bw * 0.9, (F.wb ? 1.2 : 1.15) * k), topM = Math.min(wings[0].at(clamp(wings[0].u(xm)), 0.6).y, -0.05);
    gn('Nose gear', V(0, yTopN, zNg), V(-1, 0, 0), leg({ top: V(0, yTopN + 0.15, zNg), axle: V(0, gy + 0.23 * bush, zNg - 0.08), r: 0.23 * bush, w: 0.13 * bush, twin: naval || (s.body === 3 && !aero), door: 1, light: true, steer: true, heavy: naval ? 1.15 : 0.85 * bush }));
    if (bush > 1) { const n = nodes[nodes.length - 1], r = 0.23 * bush; n.s('dark', grid((u, v, o) => { const a = lerp(0.15, 2.3, u); o.set((v - 0.5) * 0.62, gy + r + Math.sin(a) * r * 1.22, zNg - 0.08 - Math.cos(a) * r * 1.22); }, range(0, 1, 10), [0, 1]), grid((u, v, o) => { const a = lerp(0.15, 2.3, u); o.set((v - 0.5) * 0.62, gy + r + Math.sin(a) * r * 1.21, zNg - 0.08 - Math.cos(a) * r * 1.21); }, range(0, 1, 10), [0, 1], { flip: true })); } // mudguard keeps stones out of the intakes
    if (naval) { const n = nodes[nodes.length - 1]; n.s('lampW', bar(V(0, gy + 0.34, zNg + 0.02), V(0, gy + 0.16, zNg + 0.62), 0.03, 8)); n.s('red', bar(V(0, gy + 0.2, zNg + 0.5), V(0, gy + 0.15, zNg + 0.64), 0.04, 8)); } // launch bar
    for (const sd of [1, -1]) gn('Main gear', V(sd * xm, topM, zM), V(1, 0, 0), leg({ top: V(sd * xm, topM + 0.1, zM), axle: V(sd * (xm + 0.22), gy + 0.34 * bush, zM), r: 0.34 * bush, w: 0.21 * bush * bush, door: sd as 1 | -1, heavy: naval ? 1.5 : 1.15 * bush }), sd);
    contact = [V(0, gy, zNg), V(0, gy, zM)];
  }

  // ------------------------------------------------------------ carrier hook, lift fan, refuelling probe
  if (naval) {
    const z = F.zT + (F.wb ? 1.5 : 1.9) * k, y = F.belly(z) - 0.02, L = (F.wb ? 1.35 : 1.75) * k, n = mk('Arrestor hook', 'special', V(0, -0.8, -0.4), V(0, y, z));
    for (let i = 0; i < 6; i++) n.s(i % 2 ? 'dark' : 'white', bar(V(0, y, z - (i / 6) * L), V(0, y, z - ((i + 1) / 6) * L), 0.035 * k, 10));
    n.s('steel', box(0.16 * k, 0.07, 0.14, V(0, y - 0.03, z - L)), ball(0.06 * k, V(0, y, z))); hookM.push({ node: n, axis: V(1, 0, 0), kind: 'hook', side: 1 });
  }
  if (fan) {
    // The fan sits in a low fairing that grows out of the spine, so its ring and door are flat while the body under them curves.
    const { r, z: zf } = fan, n = mk('Lift fan', 'special', V(0, 1.4, 0)), za = zf - 1.15 * r, zb = zf + 1.15 * r, m = (body.skinY(zb, 0) - body.skinY(za, 0)) / (zb - za);
    const y0 = Math.max(...range(za, zb, 8).map((z) => body.skinY(z, 0) - m * (z - zf))) + 0.1, top = (z: number) => y0 + m * (z - zf), flat = (o: number) => M(V(0, y0 + o, zf), [-Math.PI / 2 - Math.atan(m), 0, 0]);
    const reach = (a: number) => { const c = Math.abs(Math.cos(a)), q = Math.sin(a), side = Math.min(1.8 * r, 0.97 * body.at(zf).w); return Math.min(lerp(side, q > 0 ? 1.36 * r : 2.4 * r, q * q), (0.97 * body.at(zf + q * r * (q > 0 ? 1.3 : 2)).w) / Math.max(c, 0.001)); };
    n.add('paint', grid((u, v, o) => {
      const a = v * Math.PI * 2, R1 = reach(a), d = lerp(1.03 * r, R1, u), x = Math.cos(a) * d, z = zf + Math.sin(a) * d; o.set(x, lerp(top(z), body.skinY(z, x) - 0.012, smooth(Math.min(1.14 * r, R1 * 0.86), R1, d)), z);
    }, range(0, 1, 14), range(0, 1, 64), { flip: true, uv: (_u, _v, q) => [q.z / 4, q.x / 4] }));
    n.s('steel', revolve([[-0.06, r * 0.96], [0.012, r * 0.975], [0.02, r * 1.0], [-0.004, r * 1.06]], 40, 0, 6.2832, 2).applyMatrix4(flat(0))); n.s('black', tube(r * 0.97, -0.057, -0.07, 30).applyMatrix4(flat(0))); n.place(fanFace(r * 0.94, 22, 'alu', 0.3), M(V(0, y0 - 0.055, zf), [-Math.PI / 2 - Math.atan(m), 0, 0], V(1, 1, 0.1)));
    // one round door on top, hinged at the back
    const hz = zf - r * 1.12, lid = n.child('Fan door', V(0, top(hz) + 0.03, hz), 'special'), R = r * 1.1, disc = (o: number, dome: number, up: boolean) => grid((u, v, q) => { const a = v * Math.PI * 2, z = zf + Math.sin(a) * R * u; q.set(Math.cos(a) * R * u, top(z) + o + dome * (1 - u * u), z); }, range(0, 1, 6), range(0, 1, 40), { flip: up, uv: (_u, _v, q) => [q.z / 4, q.x / 4] });
    lid.add('paint', disc(0.05, 0.025, true), grid((u, v, q) => { const a = v * Math.PI * 2, z = zf + Math.sin(a) * R; q.set(Math.cos(a) * R, top(z) + lerp(0.05, 0.004, u), z); }, [0, 1], range(0, 1, 40), { flip: false, uv: (_u, _v, q) => [q.z / 4, q.x / 4] }));
    lid.s('primer', disc(0.03, 0.02, false)); lid.s('steel', bar(V(-r * 0.32, top(hz) + 0.02, hz), V(r * 0.32, top(hz) + 0.02, hz), 0.022, 8));
    lift.push({ node: lid, axis: V(1, 0, 0), kind: 'lid', side: 1 });
    // louvres underneath, following whatever is lowest there: the body, or a chin intake
    const chin = duct.find((d) => Math.abs(d.at(zf).x) < 0.1 && d.at(zf).y < 0 && zf < d.z0 && zf > d.z1), low = chin ?? body, hw = Math.min(r * 0.8, low.at(zf).w * 0.72), yl = (z: number, x: number) => low.skinY(z, x, false);
    const under = (x0: number, x1: number, z0: number, z1: number, o0: number, o1: number, down = true) => grid((u, v, q) => { const x = lerp(x0, x1, v), z = lerp(z0, z1, u); q.set(x, yl(z, x) - lerp(o0, o1, u), z); }, range(0, 1, 6), range(0, 1, 10), { flip: !down, uv: (_u, _v, q) => [q.z / 4, q.x / 4] });
    n.s('black', under(-hw, hw, zf + r, zf - r, 0.006, 0.006)); for (let i = 0; i < 6; i++) { const z = zf + (i - 2.5) * r * 0.32; n.s('steel', under(-hw, hw, z + 0.035, z - 0.035, 0.008, 0.03), under(-hw, hw, z + 0.035, z - 0.035, 0.008, 0.03, false)); }
    for (const sd of [1, -1]) { const d = n.child('Fan louvre', V(sd * hw, yl(zf, hw) - 0.04, zf), 'special'), a = sd > 0 ? 0.006 : -hw, b = sd > 0 ? hw : -0.006; d.add('paint', under(a, b, zf + r * 1.04, zf - r * 1.04, 0.046, 0.046)); d.s('primer', under(a, b, zf + r * 1.04, zf - r * 1.04, 0.038, 0.038, false)); lift.push({ node: d, axis: V(0, 0, 1), kind: 'louvre', side: sd }); }
  }
  if (s.probe) {
    const z = F.ne ? zc + co.front! * 0.5 : Math.min(zc + co.front! + 0.15, front - 0.35), x = -body.at(z).w * 0.74, y = body.skinY(z, Math.abs(x)) + 0.02, L = (F.wb ? 1.5 : 1.9) * k, n = mk('Refuelling probe', 'special', V(-0.7, 0.6, 0.6), V(x, y, z - 0.25));
const away = s.engine !== 'prop' && s.body === 3; if (away) { // a flush door, with the arm folded up inside
      const at = (off: number, flip = false) => grid((u, v, o) => { const px = x + lerp(0.11, -0.11, v), pz = lerp(z + 0.12, z - 0.95, u); o.set(px, body.skinY(pz, Math.abs(px)) + off, pz); }, range(0, 1, 6), range(0, 1, 4), { flip });
      const edge = V(x - 0.11, body.skinY(z - 0.4, Math.abs(x - 0.11)), z - 0.4), d = mk('Probe door', 'special', V(-0.6, 0.7, 0.4), edge); nCk.s('hole', at(0.014)); d.add('paint', at(0.024)); d.s('dark', at(0.018, true)); probeM.push({ node: d, axis: V(0, 0, 1), kind: 'door', side: 1 });
    } else nCk.add('paint', ...new Loft([{ z: z + 0.1, x, y, w: 0.05, t: 0.05 }, { z: z - 0.15, x, y, w: 0.085, t: 0.085 }, { z: z - 0.9, x, y: body.skinY(z - 0.9, Math.abs(x)) - 0.03, w: 0.03, t: 0.03 }]).skin(range(z + 0.1, z - 0.9, 8), { na: 16 }));
    n.s('lgrey', bar(V(x, y, z - 0.3), V(x, y + 0.06, z + L * 0.82), 0.042, 12, 0.032)); n.s('steel', bar(V(x, y + 0.06, z + L * 0.82), V(x, y + 0.065, z + L * 0.94), 0.045, 12)); n.s('red', bar(V(x, y + 0.065, z + L * 0.94), V(x, y + 0.07, z + L), 0.036, 12, 0.02));
    tip0 = V(x, y + 0.07, z + L); probeM.push({ node: n, axis: V(0, 0, 1), kind: away ? 'away' : 'probe', side: 1 });
  }

  // ------------------------------------------------------------ twin fuselage: copy the body, join the pair with a centre wing and tailplane
  if (boom) {
    const X0 = Math.max(F.bw + (tailJet && s.intake === 'cheek' ? 1.55 : 1.05) * k, propR + 0.14), drop = nodes.filter((n) => n.name.startsWith('Stabiliser')), gone = new Set(drop.flatMap((n) => [n, ...n.kids]));
    const was = nodes.filter((n) => !gone.has(n)), twins = new Map<Node, Node>();
    nodes.length = 0;
    for (const n of was) {
      const side = n.flex || n.outer || (n.name === 'Main gear' ? Math.sign(n.pivot.x) : 0);
      if (!side && n === hatch && !pair) { n.shift(X0); nodes.push(n); continue; } // one pilot, one bubble: the other body is smooth on top
      if (!side) { const c = n.copy(twins); if (n === hatch) c.name = 'Far canopy'; if (n === nCk) { c.name = 'Far cockpit section'; if (!pair) { c.kids = c.kids.filter((q) => q.name !== 'Crew'); c.items = c.items.filter(([, g]) => !g.userData.tub); const tub = body.mod; body.mod = undefined; c.add('paint', ...body.skin(step(F.ne && c1 >= F.fw - 0.3 ? F.fw : F.ne ? c1 : c1b, c2, 0.08), { na: 60 })); body.mod = tub; } } c.shift(-X0); c.explode.x -= 0.9; nodes.push(c); n.explode.x += 0.9; }
      n.shift((side || 1) * X0); nodes.push(n);
    }
    for (const l of [controls, gear, swing, nozzles, bay, swivel, lift, hookM, probeM]) { for (let i = l.length; i--;) if (gone.has(l[i].node)) l.splice(i, 1); for (const e of [...l]) { const t = twins.get(e.node); if (t) l.push({ ...e, node: t }); } }
    for (const f of [...flames]) { const t = twins.get(f); if (t) flames.push(t); }
    for (const p of [...props]) { const t = twins.get(p.spin); if (t) props.push({ spin: t, blades: twins.get(p.blades)!, disc: twins.get(p.disc)!, dir: p.dir > 0 ? -1 : 1 }); }
    for (const r of [...rack]) { const t = twins.get(r.node); if (t) rack.push({ key: r.key, node: t, wing: r.wing, out: r.out }); }
    for (const m of [...muzzles]) { if (Math.abs(m.x) > F.bw + 0.2) m.x += Math.sign(m.x) * X0; else { muzzles.push(V(m.x - X0, m.y, m.z)); m.x += X0; } }
    smoke.forEach((p) => (p.x += Math.sign(p.x) * X0)); if (tip0) tip0.x += X0; for (const q of spots) q.at.x += q.side * X0; cp.fixed.eye.x += X0;
    const r = wings[0].sec(clamp(wings[0].u(F.bw))), cw = mk('Centre wing', 'aero', V(0, -0.5, 0)), end = X0 - F.bw * 0.3;
    for (const sd of [1, -1] as const) {
      const q = (x: number, dy = 0, dz = 0): WSta => ({ x, y: r.y + dy, z: r.z + dz, ch: r.ch, th: r.th });
      controlWing(cw, new Wing([q(0), q(end)], sd, { round: 0, camber: pf.camber }), [{ u0: 0.08, u1: 0.6, c: 0.8, name: 'flap' }], controls);
      if (s.wing === 'biplane') cw.add('paint', new Wing([q(0, 1.5, 0.42), q(X0 + 0.02, 1.5, 0.42)], sd, { round: 0, camber: pf.camber }).slab(0, 1, 0, 1));
      if (stab) { const t = stab as { y: number; z: number; ch: number; th: number }; controlWing(cw, new Wing([{ x: 0, ...t }, { x: X0 - 0.04, ...t }], sd, { round: 0 }), [{ u0: 0.06, u1: 0.8, c: 0.62, name: 'elevator' }], controls); }
    }
    if (!aero) for (const [id, sd] of [['bellyL', 1], ['bellyR', -1]] as const) { const l = full.pts![id]; spots.push({ id, side: sd, at: V(sd * X0, under.y - 0.1, under.z) }); if (l) belly(mk(sd > 0 ? 'Left body pylon' : 'Right body pylon', 'weapons', V(sd * 0.9, -0.6, 0)), sd * X0, l); }
    const mid = full.pts!.mid, z = r.z - r.ch * 0.42, y = r.y - r.th * 0.5; if (!aero) spots.push({ id: 'mid', side: 0, at: V(0, y - 0.1, z) }); if (mid) { cw.add('paint', pylon(V(0, y + 0.05, z), 0.24, Math.min(1.5, r.ch * 0.6))); for (const [dx, dy, dz] of spread(mid[1])) put1(cw, mid[0], V(dx * 1.15, y - 0.2 + dy, z + 0.1 + dz), V(0, -1.2, 0), false); for (let q = 0; q < mid[1]; q++) stores.push(mid[0]); }
  }

  // ------------------------------------------------------------ assemble
  const paint = kit.paint(lv, F.zN + (noseIn ? 1.1 * k : 0), F.zT, F.bw, s.livery === 'sunburst');
  return finishAircraft(nodes, paint, kit, s.stealth, { props, controls, gear, swing, nozzles, bay, flames, contact, fixedGear: fixed, smoke, dropped: 0, stores, wingKg: hanging({ rack }).wing, rack, muzzles, headroom: cp.fixed.room, swivel, lift, fold, hook: hookM, probe: probeM, eye: cp.fixed.eye, tip: tip0, spots, inside });
}

/** What is still on the pylons. wing: twice what the busier wing holds, kg. lean: how hard the load tips the plane to its left, kg m. */
export function hanging(ac: Pick<Aircraft, 'rack'>) { let L = 0, R = 0, lean = 0; for (const r of ac.rack) { if (r.node.g.userData.gone) continue; const kg = STORE_KG[r.key], x = r.node.pivot.x; lean += kg * x; if (r.wing) { if (x > 0) L += kg; else R += kg; } } return { wing: 2 * Math.max(L, R), lean: Math.abs(lean) < 1 ? 0 : lean }; }

/** Extent of the hard airframe, ignoring flames and prop discs. */
export function bounds(o: THREE.Object3D): THREE.Box3 {
  const b = new THREE.Box3(), q = new THREE.Box3(); o.updateWorldMatrix(true, true);
  o.traverse((m: any) => { if (m.isMesh && m.userData.bucket !== 'flame' && m.userData.bucket !== 'disc') { m.geometry.computeBoundingBox(); b.union(q.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } });
  return b;
}

export function finishAircraft(nodes: Node[], paint: THREE.MeshPhysicalMaterial, kit: Kit, gold: boolean, o: Omit<Aircraft, 'group' | 'body' | 'nodes' | 'paint' | 'size' | 'dispose'>): Aircraft {
  const body = new THREE.Group(), group = new THREE.Group();
  const mats = { paint, solid: kit.solidMat, glass: gold ? kit.glassGold : kit.glass, decal: kit.decalMat, flame: kit.flame, disc: kit.disc };
  for (const n of nodes) body.add(n.finish(mats));
  for (const n of nodes) if (n.name === 'Canopy' || n.name === 'Far canopy') n.g.traverse((m) => { if ((m as any).isMesh) m.castShadow = false; });
  group.add(body);
  const sz = bounds(body).getSize(V());
  return { ...o, group, body, nodes, paint, size: { len: sz.z, span: sz.x, height: sz.y }, dispose() { group.traverse((m: any) => m.geometry?.dispose()); paint.dispose(); } };
}
void smooth; void (0 as unknown as Sta);
