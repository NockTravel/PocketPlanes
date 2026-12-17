// Fleet presets, upgrade catalogue and the weight / performance model.
import { normalise, type Modular } from './modular';
import { normaliseDelivery, type Delivery } from './delivery';
import { STORE_DRAG, STORE_KG, type StoreKey } from './parts';

export type Spec = Modular | Delivery;
export type Klass = 'combat' | 'aerobatic' | 'delivery';
export interface Preset { id: string; klass: Klass; name: string; blurb: string; spec: Spec }

const base: Modular = {
  kind: 'modular', role: 'combat', livery: 'grey', num: 0, engine: 'prop', stage: 1, loc: 'nose', intake: 'cheek', wing: 'straight', fins: 'single', canards: false, ventral: false, seat: 'mid', sweep: 0.15,
  gun: 'none', missile: 'none', missiles: 2, bomb: 'none', bombs: 2, tanks: false, armour: false, flares: false, jammer: false, turret: false, radar: 0, crew: 'solo', stealth: false, supercruise: false, smoke: false,
};
const C = (id: string, name: string, blurb: string, o: Partial<Modular>): Preset => ({ id, klass: 'combat', name, blurb, spec: { ...base, ...o } });
const A = (id: string, name: string, blurb: string, o: Partial<Modular>): Preset => ({ id, klass: 'aerobatic', name, blurb, spec: { ...base, role: 'aerobatic', smoke: true, ...o } });
const D = (id: string, name: string, blurb: string, o: Partial<Delivery>): Preset => ({ id, klass: 'delivery', name, blurb, spec: { kind: 'delivery', frame: 'hopper', livery: 'post', num: 0, engine: 1, hold: 1, gear: 'wheels', doors: true, winglets: false, ...o } });

export const FLEET: Preset[] = [
  C('larrikin', 'Larrikin', 'Starter prop fighter', { livery: 'forest', num: 0, gun: 'cannon', bomb: 'iron', bombs: 2 }),
  C('magpie', 'Magpie', 'Radial bruiser with rockets', { livery: 'navy', num: 1, stage: 2, seat: 'mid', gun: 'cannon', bomb: 'rockets', bombs: 4, tanks: true, radar: 1 }),
  C('kookaburra', 'Kookaburra', 'First jet, open nose intake', { livery: 'metal', num: 2, engine: 'turbojet', stage: 2, loc: 'tail1', intake: 'nose', wing: 'swept', seat: 'fwd', gun: 'cannon', radar: 1, missile: 'heat', missiles: 2 }),
  C('cassowary', 'Cassowary', 'Armoured ground attack', { livery: 'drab', num: 3, engine: 'turbofan', stage: 2, loc: 'dorsal', wing: 'straight', fins: 'twin', seat: 'fwd', gun: 'rotary', bomb: 'guided', bombs: 6, missile: 'heat', missiles: 2, armour: true, flares: true, radar: 1 }),
  C('taipan', 'Taipan', 'Afterburning delta interceptor', { livery: 'splinter', num: 4, engine: 'afterburner', stage: 1, loc: 'tail1', intake: 'cheek', wing: 'delta', fins: 'tailless', seat: 'fwd', gun: 'cannon', missile: 'radar', missiles: 4, radar: 2, flares: true }),
  C('currawong', 'Currawong', 'Two-seat swing-wing hunter', { livery: 'desert', num: 5, engine: 'afterburner', stage: 2, loc: 'tail2', intake: 'cheek', wing: 'swing', fins: 'twin', ventral: true, seat: 'fwd', gun: 'rotary', missile: 'long', missiles: 6, radar: 2, crew: 'two', flares: true }),
  C('brumby', 'Brumby', 'Vectored-thrust all-rounder', { livery: 'grey', num: 6, engine: 'vector', stage: 2, loc: 'tail1', intake: 'chin', wing: 'cropped', fins: 'single', canards: true, ventral: true, seat: 'fwd', gun: 'rotary', missile: 'heat', missiles: 4, bomb: 'guided', bombs: 2, tanks: true, radar: 3, flares: true, jammer: true }),
  C('nightjar', 'Nightjar', 'Stealth with an internal bay', { livery: 'ram', num: 7, engine: 'vector', stage: 3, loc: 'tail2', intake: 'cheek', wing: 'cropped', fins: 'canted', seat: 'fwd', missile: 'radar', missiles: 4, radar: 3, crew: 'computer', stealth: true, supercruise: true, flares: true }),
  C('thylacine', 'Thylacine', 'Forward-swept ramjet prototype', { livery: 'proto', num: 2, engine: 'ramjet', stage: 2, loc: 'tail1', intake: 'cheek', wing: 'forward', fins: 'single', canards: true, seat: 'fwd', gun: 'cannon', missile: 'long', missiles: 2, radar: 3, supercruise: true, turret: true }),
  A('fantail', 'Fantail', 'Radial biplane', { livery: 'sunburst', num: 0, stage: 2, wing: 'biplane', seat: 'aft' }),
  A('swiftlet', 'Swiftlet', 'Light racer, pilot well aft', { livery: 'galah', num: 4, stage: 3, wing: 'straight', seat: 'aft' }),
  A('lorikeet', 'Lorikeet', 'Display-team jet', { livery: 'lorikeet', num: 1, engine: 'turbojet', stage: 3, loc: 'tail1', intake: 'cheek', wing: 'swept', seat: 'fwd', crew: 'two' }),
  A('brolga', 'Brolga', 'Thrust-vectoring dancer', { livery: 'sunburst', num: 3, engine: 'vector', stage: 1, loc: 'tail1', intake: 'chin', wing: 'delta', fins: 'tailless', canards: true, seat: 'fwd' }),
  D('swamphen', 'Swamphen', 'Bush hopper on floats', { frame: 'hopper', livery: 'bush', num: 1, engine: 2, gear: 'floats', hold: 1 }),
  D('galah', 'Galah', 'Twin turboprop courier', { frame: 'courier', livery: 'post', num: 2, engine: 2, hold: 2 }),
  D('pelican', 'Pelican', 'Four-engine ramp hauler', { frame: 'hauler', livery: 'freight', num: 3, engine: 2, hold: 1 }),
  D('albatross', 'Albatross', 'Long-range jet freighter', { frame: 'freighter', livery: 'post', num: 5, engine: 2, hold: 1, winglets: true }),
];

// ---------------------------------------------------------------- upgrade catalogue
export const ENGINES: { id: Modular['engine']; name: string; stages: [string, string, string] }[] = [
  { id: 'prop', name: 'Prop', stages: ['V12, exhaust stacks, chin radiator', 'Twin-row radial, four blades', 'Turboprop, contra-rotating'] },
  { id: 'turbofan', name: 'Turbofan', stages: ['Small fan, plain cowl', 'Bigger fan, deeper mixer', 'High bypass with chevrons'] },
  { id: 'turbojet', name: 'Turbojet', stages: ['Short pipe', 'Banded pipe, hotter core', 'Long pipe, full cooling rings'] },
  { id: 'afterburner', name: 'Afterburner', stages: ['12 petals, shock cones', '15 petals, wider throat', '18 petals with actuators'] },
  { id: 'vector', name: 'Vectoring', stages: ['Three external paddles', 'Ball-joint round nozzle', 'Flat nozzle, sawtooth edge'] },
  { id: 'ramjet', name: 'Ramjet', stages: ['Bell and plug', 'Wider bell, longer plug', 'Full hypersonic bell'] },
];
export const WINGS: [Modular['wing'], string][] = [['straight', 'Straight'], ['biplane', 'Biplane'], ['swept', 'Swept'], ['delta', 'Delta'], ['cropped', 'Cropped delta'], ['forward', 'Forward-swept'], ['swing', 'Swing wing']];
export const FINS: [Modular['fins'], string][] = [['single', 'Single'], ['ttail', 'T-tail'], ['twin', 'Twin'], ['canted', 'Canted twin'], ['vtail', 'V-tail'], ['tailless', 'Tailless']];
export const LOCS: [Modular['loc'], string][] = [['nose', 'Nose'], ['tail1', 'Tail, single'], ['tail2', 'Tail, twin'], ['wing', 'On the wings'], ['dorsal', 'Upper pods']];
export const INTAKES: [Modular['intake'], string][] = [['nose', 'Nose'], ['chin', 'Chin'], ['cheek', 'Cheeks'], ['dorsal', 'Dorsal']];

// ---------------------------------------------------------------- performance
export interface Stats { speed: number; climb: number; turn: number; roll: number; seen: number; range: number; empty: number; load: number; payload: number; run: number; tw: number }
export const CLEAN: Partial<Modular> = { missile: 'none', bomb: 'none', tanks: false };

export function statsFor(a: Spec, stores: StoreKey[]): Stats {
  if (a.kind === 'delivery') {
    const s = normaliseDelivery(a), f = { hopper: 0, courier: 1, hauler: 2, freighter: 3 }[s.frame], e = s.engine - 1, h = s.hold - 1;
    const empty = [1.0, 4.2, 15.5, 31][f] * (1 + 0.05 * e + 0.06 * h) + (s.gear === 'floats' ? [0.25, 0.8, 0, 0][f] : s.gear === 'tundra' ? 0.05 * (f + 1) : 0);
    const payload = [0.55, 2.1, 11, 26][f] * (1 + 0.3 * h) * (1 + 0.1 * e), drag = { wheels: 1, tundra: 0.95, floats: 0.86, skis: 0.93 }[s.gear] * (1 - 0.035 * h);
    const speed = [230, 430, 560, 870][f] * (1 + 0.1 * e) * (f === 3 ? Math.min(1, 1 - 0.07 * e + 0.02 * e) : 1) * drag, load = payload * 0.8;
    return { speed, climb: [5, 9, 8.5, 12][f] * (1 + 0.22 * e) * (1 - 0.08 * h), turn: [24, 16, 11, 9][f], roll: [70, 45, 28, 24][f], seen: 90, range: [900, 2100, 4200, 6800][f] * (1 + 0.12 * e) * (s.winglets ? 1.07 : 1) * drag, empty, load, payload, run: [210, 560, 900, 1850][f] * (1 - 0.14 * e) * (1 + 0.1 * h) * ({ wheels: 1, tundra: 0.82, floats: 1.5, skis: 1.15 }[s.gear]), tw: 0 };
  }
  const s = normalise(a), g = s.stage - 1, aero = s.role === 'aerobatic', twin = s.loc === 'tail2' ? 1.8 : s.loc === 'wing' || s.loc === 'dorsal' ? 1.6 : 1;
  const T = { prop: [11, 16, 21], turbofan: [40, 50, 62], turbojet: [44, 53, 62], afterburner: [78, 96, 118], vector: [104, 122, 140], ramjet: [126, 148, 172] }[s.engine][g] * twin * (aero && s.engine !== 'prop' ? 0.72 : 1);
  const eng = { prop: [0.75, 1.0, 0.8], turbofan: [0.9, 1.05, 1.25], turbojet: [1.0, 1.1, 1.25], afterburner: [1.3, 1.5, 1.7], vector: [1.6, 1.8, 2.0], ramjet: [1.9, 2.1, 2.4] }[s.engine][g] * twin;
  const jet = s.engine !== 'prop', wingKg = { straight: 0.6, biplane: 0.75, swept: 0.9, delta: 1.1, cropped: 1.15, forward: 1.25, swing: 1.9 }[s.wing] * (jet ? 1 : 0.55);
  const empty = (jet ? 3.1 : 1.0) * (aero ? 0.62 : 1) + eng + wingKg * (aero ? 0.75 : 1) + (s.crew === 'two' ? 0.35 : s.crew === 'computer' ? 0.16 : 0) + (s.armour ? 0.85 : 0) + (s.flares ? 0.1 : 0) + (s.jammer ? 0.12 : 0) + (s.turret ? 0.12 : 0) + [0, 0.12, 0.34, 0.42][s.radar] + (s.stealth ? 0.7 : 0) + (s.supercruise ? 0.25 : 0) + { none: 0, mg: 0.08, cannon: 0.22, rotary: 0.3 }[s.gun] + (s.canards ? 0.1 : 0) + (s.ventral ? 0.05 : 0);
  const fuel = (jet ? 2.4 : 0.45) * (aero ? 0.6 : 1) * (s.loc === 'tail2' ? 1.35 : 1);
  const load = stores.reduce((n, k) => n + STORE_KG[k], 0) / 1000 + (s.smoke ? 0.09 : 0);
  const drag = s.stealth ? 0.4 * Math.sign(stores.length) : stores.reduce((n, k) => n + STORE_DRAG[k], 0);
  const m = empty + fuel + load, tw = T / (m * 9.81);
  const cap = { prop: [520, 640, 760], turbofan: [880, 940, 990], turbojet: [1020, 1130, 1260], afterburner: [1750, 2050, 2350], vector: [2000, 2200, 2350], ramjet: [2900, 3300, 3700] }[s.engine][g];
  const fast = cap > 1000, wv = { straight: fast ? 0.72 : 0.97, biplane: fast ? 0.5 : 0.74, swept: fast ? 0.95 : 1, delta: fast ? 1.04 : 0.98, cropped: 1, forward: 0.97, swing: 1.05 }[s.wing];
  const speed = cap * wv * (aero ? 0.86 : 1) * (s.intake === 'nose' && fast ? 0.9 : 1) * (s.loc === 'dorsal' || s.loc === 'wing' ? 0.92 : 1) * (s.supercruise ? 1.08 : 1) * (s.armour ? 0.96 : 1) * (1 - Math.min(0.42, drag * 0.0105)) * Math.min(1, 0.72 + tw * 0.36);
  const area = { straight: 22, biplane: 34, swept: 27, delta: 36, cropped: 36, forward: 29, swing: 33 }[s.wing] * (jet ? 1 : 0.8) * (aero ? 0.85 : 1), wl = (m * 1000) / area;
  const turn = Math.min(34, (jet ? 5200 : 4300) / wl * (0.72 + 0.4 * Math.min(1.3, tw)) * (s.canards ? 1.08 : 1) * (s.engine === 'vector' ? 1.2 : 1) * (s.fins === 'tailless' ? 0.94 : 1) * (aero ? 1.12 : 1));
  const roll = { straight: 150, biplane: 210, swept: 220, delta: 270, cropped: 280, forward: 310, swing: 190 }[s.wing] * (jet ? 1 : 0.8) * (aero ? 1.3 : 1) * (1 - Math.min(0.4, load * 0.055)) * (s.fins === 'canted' || s.fins === 'twin' ? 1.04 : 1) * (s.loc === 'wing' ? 0.82 : 1);
  const seen = s.stealth ? 8 + (s.fins === 'canted' || s.fins === 'vtail' || s.fins === 'tailless' ? 0 : 10) + (s.canards ? 6 : 0) + (s.intake === 'chin' ? 4 : 0) : Math.min(100, (jet ? 46 : 34) + stores.length * 3.2 + (s.loc === 'tail2' ? 8 : 0) + (s.radar > 1 ? 6 : 0) + (s.wing === 'biplane' ? 10 : 0) - (s.jammer ? 8 : 0));
  return { speed, climb: Math.max(6, (jet ? 265 : 62) * Math.max(0.1, tw - 0.12) * (jet ? 1 : 0.7)), turn, roll, seen, range: (jet ? 1500 : 1050) * (s.engine === 'turbofan' ? 1.7 : s.engine === 'ramjet' ? 0.8 : s.supercruise ? 1.3 : 1) * (s.tanks && stores.includes('tank') ? 1.45 : 1) * (1 - Math.min(0.35, drag * 0.008)), empty, load, payload: 0, run: 0, tw };
}
