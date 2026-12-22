// Fleet presets, the upgrade catalogue and delivery performance. Combat and aerobatic performance lives in systems.ts.
import type { Modular } from './modular';
import { normaliseDelivery, type Delivery } from './delivery';
import type { Bomber } from './bomber';
import type { Patrol } from './patrol';

export type Spec = Modular | Delivery | Bomber | Patrol;
/** heavy covers cargo planes and bombers */
export type Klass = 'combat' | 'aerobatic' | 'heavy' | 'recon';
export interface Preset { id: string; klass: Klass; name: string; blurb: string; spec: Spec }

const base: Modular = {
  kind: 'modular', role: 'combat', livery: 'grey', num: 0, body: 1, engine: 'prop', stage: 1, loc: 'nose', intake: 'nose', wing: 'straight', fins: 'single', canards: false, ventral: false, seat: 'mid', sweep: 0.15,
  gun: 'none', missile: 'none', missiles: 2, bomb: 'none', bombs: 2, tanks: false, armour: false, flares: false, jammer: false, turret: false, radar: 0, crew: 'solo', stealth: false, supercruise: false, smoke: false, ops: 'runway', fuel: 1, probe: false,
};
const C = (id: string, name: string, blurb: string, o: Partial<Modular>): Preset => ({ id, klass: 'combat', name, blurb, spec: { ...base, ...o } });
const A = (id: string, name: string, blurb: string, o: Partial<Modular>): Preset => ({ id, klass: 'aerobatic', name, blurb, spec: { ...base, role: 'aerobatic', smoke: true, ...o } });
const D = (id: string, name: string, blurb: string, o: Partial<Delivery>): Preset => ({ id, klass: 'heavy', name, blurb, spec: { kind: 'delivery', frame: 'hopper', livery: 'post', num: 0, engine: 1, hold: 1, gear: 'wheels', doors: true, winglets: false, ...o } });

const R = (id: string, name: string, blurb: string, klass: Klass, o: Partial<Patrol>): Preset => ({ id, klass, name, blurb, spec: { kind: 'patrol', frame: 'deck', livery: 'grey', num: 0, engine: 1, role: 'cargo', kit: 2, ops: 'runway', probe: false, flares: true, jammer: false, fuel: 1, ...o } });
const B = (id: string, name: string, blurb: string, o: Partial<Bomber>): Preset => ({ id, klass: 'heavy', name, blurb, spec: { kind: 'bomber', frame: 'fortress', livery: 'drab', num: 0, engine: 1, bay: 2, load: 'iron', guns: 1, pod: false, flares: true, fuel: 1, ...o } });

export const FLEET: Preset[] = [
  C('larrikin', 'Larrikin', 'Starter warbird', { livery: 'forest', num: 0, gun: 'cannon', bomb: 'iron', bombs: 2 }),
  C('wagtail', 'Wagtail', 'Elliptical wings and a slim nose', { livery: 'forest', num: 1, stage: 1, wing: 'ellipse', seat: 'mid', scoop: 'wings', canopy: 'framed', gun: 'cannon', classic: true }),
  C('waler', 'Waler', 'Long-range escort with a belly scoop', { livery: 'metal', num: 7, stage: 1, wing: 'taper', seat: 'mid', scoop: 'belly', canopy: 'bubble', gun: 'mg', pts: { w1: ['tank', 1] } as never, classic: true }),
  C('magpie', 'Magpie', 'Radial bruiser with rockets', { livery: 'navy', num: 1, stage: 2, seat: 'mid', gun: 'cannon', bomb: 'rockets', bombs: 4, tanks: true, radar: 1 }),
  C('flyingfox', 'Flying Fox', 'Twin props on the wings', { livery: 'navy', num: 4, stage: 1, loc: 'wing', seat: 'fwd', crew: 'two', gun: 'mg', bomb: 'iron', bombs: 2 }),
  C('blackswan', 'Black Swan', 'Two fuselages, one wing', { livery: 'metal', num: 5, stage: 1, loc: 'boom', gun: 'mg', bomb: 'rockets', bombs: 4 }),
  C('bowerbird', 'Bowerbird', 'Warbird body, borrowed jet', { livery: 'proto', num: 3, engine: 'turbojet', loc: 'tail1', seat: 'fwd', gun: 'cannon' }),
  C('kookaburra', 'Kookaburra', 'Swept-wing dogfighter with a radar lip', { body: 2, livery: 'metal', num: 2, engine: 'turbojet', stage: 2, loc: 'tail1', intake: 'nose', wing: 'swept', seat: 'fwd', gun: 'cannon', radar: 1, classic: true, missile: 'heat', missiles: 2 }),
  C('quoll', 'Quoll', 'Stubby barrel of a jet, all gun and climb', { body: 2, livery: 'grey', num: 4, engine: 'turbojet', stage: 2, loc: 'tail1', intake: 'nose', wing: 'swept', fins: 'cross', seat: 'fwd', gun: 'cannon', radar: 0, pts: { w2: ['tank', 1] } as never, classic: true }),
  C('barramundi', 'Barramundi', 'Nose cone, thin delta and a tail', { body: 2, livery: 'metal', num: 3, engine: 'afterburner', stage: 2, loc: 'tail1', intake: 'nose', wing: 'delta', fins: 'single', ventral: true, canopy: 'spine', seat: 'fwd', gun: 'cannon', pts: { belly: ['tank', 1], w2: ['heat', 1] } as never, radar: 2, classic: true }),
  C('kite', 'Whistling Kite', 'Stacked engines, all climb', { body: 2, livery: 'grey', num: 1, engine: 'afterburner', stage: 1, loc: 'stack', intake: 'nose', wing: 'swept', seat: 'fwd', gun: 'cannon', missile: 'heat', missiles: 2, radar: 2 }),
  C('cassowary', 'Cassowary', 'Armoured ground attack', { body: 3, livery: 'drab', num: 3, engine: 'turbofan', stage: 2, loc: 'dorsal', wing: 'straight', fins: 'twin', seat: 'fwd', gun: 'rotary', bomb: 'guided', bombs: 6, missile: 'heat', missiles: 2, armour: true, flares: true, radar: 1, crew: 'computer', ops: 'rough' }),
  C('taipan', 'Taipan', 'Afterburning delta interceptor', { body: 3, livery: 'splinter', num: 4, engine: 'afterburner', stage: 1, loc: 'tail1', intake: 'cheek', wing: 'delta', fins: 'tailless', seat: 'fwd', gun: 'cannon', missile: 'radar', missiles: 4, radar: 2, flares: true }),
  C('plover', 'Plover', 'Off any straight bit of road', { body: 3, livery: 'forest', num: 6, engine: 'afterburner', stage: 2, loc: 'tail1', intake: 'cheek', wing: 'delta', fins: 'tailless', canards: true, seat: 'fwd', gun: 'cannon', bomb: 'rockets', bombs: 4, missile: 'heat', missiles: 2, radar: 2, flares: true, ops: 'rough', low: true, fuel: 0.75 }),
  C('bustard', 'Bustard', 'Two-seat striker that hugs the ground', { body: 3, livery: 'desert', num: 2, engine: 'afterburner', stage: 2, loc: 'tail2', intake: 'shoulder', wing: 'swing', fins: 'single', seat: 'fwd', gun: 'cannon', bomb: 'iron', bombs: 4, missile: 'heat', missiles: 2, tanks: true, jammer: true, flares: true, radar: 2, crew: 'two', ops: 'rough', low: true }),
  C('butcherbird', 'Butcherbird', 'Goes hunting for missile sites', { body: 3, livery: 'forest', num: 5, engine: 'afterburner', stage: 2, loc: 'tail2', intake: 'cheek', wing: 'swept', fins: 'single', ventral: false, seat: 'fwd', gun: 'rotary', pts: { belly: ['jammer', 1], w1: ['arm', 1], w2: ['arm', 1], w3: ['heat', 1] } as never, jammer: false, flares: true, radar: 2, crew: 'two', mates: 'wingman', probe: true, ops: 'runway' }),
  C('currawong', 'Currawong', 'Two-seat swing-wing hunter', { body: 3, livery: 'desert', num: 5, engine: 'afterburner', stage: 2, loc: 'tail2', intake: 'cheek', wing: 'swing', fins: 'twin', ventral: true, seat: 'fwd', sweep: 0.6, gun: 'rotary', missile: 'long', missiles: 6, radar: 2, crew: 'two', flares: true }),
  C('brumby', 'Brumby', 'Vectored-thrust all-rounder', { body: 3, livery: 'grey', num: 6, engine: 'vector', stage: 2, loc: 'tail1', intake: 'chin', wing: 'cropped', fins: 'single', canards: true, ventral: true, seat: 'fwd', gun: 'rotary', missile: 'heat', missiles: 4, bomb: 'guided', bombs: 2, tanks: true, radar: 3, flares: true, jammer: true, crew: 'computer' }),
  C('deathadder', 'Death Adder', 'Small, light and quick to turn', { body: 3, livery: 'grey', num: 2, engine: 'afterburner', stage: 2, loc: 'tail1', intake: 'chin', wing: 'strake', fins: 'single', ventral: true, seat: 'fwd', gun: 'rotary', missile: 'heat', missiles: 4, bomb: 'guided', bombs: 2, radar: 2, flares: true, crew: 'computer', classic: true }),
  C('goanna', 'Goanna', 'Interceptor built for rough fields', { body: 3, livery: 'forest', num: 1, engine: 'afterburner', stage: 2, loc: 'apart', wing: 'strake', fins: 'canted', seat: 'fwd', gun: 'cannon', missile: 'heat', missiles: 4, radar: 2, flares: true, ops: 'rough', crew: 'computer', classic: true }),
  C('perentie', 'Perentie', 'Big twin with vectored thrust', { body: 3, livery: 'splinter', num: 5, engine: 'vector', stage: 2, loc: 'apart', wing: 'strake', fins: 'twin', ventral: true, seat: 'fwd', gun: 'cannon', missile: 'radar', missiles: 6, radar: 3, flares: true, crew: 'computer', agile: true, classic: true }),
  C('nightjar', 'Nightjar', 'Stealth, diamond wing and V-tail', { body: 3, livery: 'ram', num: 7, engine: 'vector', stage: 3, loc: 'tail2', intake: 'cheek', wing: 'diamond', fins: 'vtail', seat: 'fwd', pts: { big: ['radar', 2], small: ['heat', 1] }, radar: 3, crew: 'computer', stealth: true, supercruise: true, flares: true }),
  C('frogmouth', 'Frogmouth', 'Sixth generation, no tail at all', { body: 3, livery: 'pale', num: 6, engine: 'vector', stage: 3, loc: 'tail2', intake: 'shoulder', wing: 'lambda', fins: 'none', seat: 'fwd', pts: { big: ['long', 2], small: ['heat', 1] }, radar: 3, crew: 'computer', stealth: true, supercruise: true, flares: true }),
  C('thylacine', 'Thylacine', 'Forward-swept ramjet prototype', { body: 3, livery: 'proto', num: 2, engine: 'ramjet', stage: 2, loc: 'tail1', intake: 'cheek', wing: 'forward', fins: 'single', canards: true, seat: 'fwd', gun: 'cannon', missile: 'long', missiles: 2, radar: 2, crew: 'computer', supercruise: true }),
  C('shearwater', 'Shearwater', 'Carrier warbird with folding wings', { livery: 'navy', num: 6, stage: 2, seat: 'mid', gun: 'cannon', bomb: 'rockets', bombs: 2, ops: 'carrier', probe: true, fuel: 0.75 }),
  C('seaeagle', 'Sea Eagle', 'Twin-engine carrier strike jet', { body: 3, livery: 'grey', num: 2, engine: 'afterburner', stage: 2, loc: 'tail2', intake: 'cheek', wing: 'cropped', fins: 'canted', seat: 'fwd', gun: 'rotary', missile: 'heat', missiles: 2, bomb: 'guided', bombs: 2, radar: 3, crew: 'two', flares: true, ops: 'carrier', probe: true, fuel: 0.5 }),
  C('nankeen', 'Nankeen', 'Hovers like a kestrel', { body: 3, livery: 'drab', num: 1, engine: 'vector', stage: 2, loc: 'tail1', intake: 'cheek', wing: 'cropped', fins: 'canted', seat: 'fwd', gun: 'cannon', missile: 'heat', missiles: 2, radar: 2, crew: 'computer', flares: true, ops: 'vertical', probe: true, fuel: 0.5 }),
  A('fantail', 'Fantail', 'Radial biplane', { livery: 'sunburst', num: 0, stage: 2, wing: 'biplane', seat: 'aft' }),
  A('swiftlet', 'Swiftlet', 'Light racer, pilot well aft', { livery: 'galah', num: 4, stage: 3, wing: 'straight', seat: 'aft' }),
  A('lorikeet', 'Lorikeet', 'Display-team jet', { body: 2, livery: 'lorikeet', num: 1, engine: 'turbojet', stage: 3, loc: 'tail1', intake: 'cheek', wing: 'swept', seat: 'fwd', crew: 'two' }),
  A('brolga', 'Brolga', 'Thrust-vectoring dancer', { body: 3, livery: 'sunburst', num: 3, engine: 'vector', stage: 1, loc: 'tail1', intake: 'chin', wing: 'delta', fins: 'tailless', canards: true, seat: 'fwd' }),
  B('bunyip', 'Bunyip', 'Four-engine fortress, slow and bristling', { frame: 'fortress', livery: 'drab', num: 2, guns: 2, flares: false }),
  B('dropbear', 'Drop Bear', 'Eight-jet heavy bomber', { frame: 'strato', livery: 'forest', num: 6, engine: 2, guns: 1 }),
  B('peregrine', 'Peregrine', 'Swing-wing bomber, twice the speed of sound', { frame: 'dart', livery: 'ram', num: 4, engine: 1, guns: 0, load: 'guided', pod: true }),
  B('boobook', 'Boobook', 'All flat facets, to slip past radar at night', { frame: 'facet', livery: 'ram', num: 1, engine: 1, guns: 0, load: 'guided', pod: true, mates: 'wingman' }),
  B('manta', 'Manta', 'A stealth bomber that is all wing', { frame: 'wing', livery: 'ram', num: 6, engine: 1, guns: 0, load: 'glide', mates: 'fleet' }),
  D('swamphen', 'Swamphen', 'Bush hopper on floats', { frame: 'hopper', livery: 'bush', num: 1, engine: 2, gear: 'floats', hold: 1 }),
  D('galah', 'Galah', 'Twin turboprop courier', { frame: 'courier', livery: 'post', num: 2, engine: 2, hold: 2 }),
  D('pelican', 'Pelican', 'Four-engine ramp hauler', { frame: 'hauler', livery: 'freight', num: 3, engine: 2, hold: 1 }),
  D('albatross', 'Albatross', 'Long-range jet freighter', { frame: 'freighter', livery: 'post', num: 5, engine: 2, hold: 1, winglets: true }),
  R('tern', 'Tern', 'Flies cargo out to the ship', 'heavy', { role: 'cargo', livery: 'grey', num: 3, ops: 'carrier', kit: 2 }),
  R('petrel', 'Petrel', 'Radar plane that flies off the ship', 'recon', { role: 'radar', livery: 'grey', num: 6, ops: 'carrier', probe: true, kit: 2 }),
  R('gannet', 'Gannet', 'Dives on submarines', 'recon', { role: 'sub', livery: 'navy', num: 1, ops: 'carrier', engine: 3, kit: 2 }),
  R('needletail', 'Needletail', 'Too fast to catch, and hard to see coming', 'recon', { frame: 'needle', role: 'camera', livery: 'ram', num: 7, engine: 1, kit: 2, jammer: true }),
  R('frigatebird', 'Frigatebird', 'Soars high with its cameras, for an hour', 'recon', { frame: 'soar', role: 'camera', livery: 'navy', num: 2, engine: 1, kit: 2, mates: 'none' }),
];

// ---------------------------------------------------------------- upgrade catalogue
export const ENGINES: { id: Modular['engine']; name: string; stages: [string, string, string] }[] = [
  { id: 'prop', name: 'Prop', stages: ['V12, exhaust stacks, chin radiator', 'Twin-row radial, four blades', 'Turboprop, contra-rotating'] },
  { id: 'turbofan', name: 'Turbofan', stages: ['Small fan, plain cowl', 'Bigger fan, deeper mixer', 'High bypass with chevrons'] },
  { id: 'turbojet', name: 'Turbojet', stages: ['Short pipe', 'Banded pipe, hotter core', 'Long pipe, full cooling rings'] },
  { id: 'afterburner', name: 'Afterburner', stages: ['12 petals, shock cones', '15 petals, wider throat', '18 petals with actuators'] },
  { id: 'vector', name: 'Vectoring', stages: ['Round nozzle in a swivel ring', 'Ball-joint round nozzle', 'Flat nozzle, closed sides'] },
  { id: 'ramjet', name: 'Ramjet', stages: ['Bell and plug', 'Wider bell, longer plug', 'Full hypersonic bell'] },
];
export const WINGS: [Modular['wing'], string][] = [['straight', 'Straight'], ['ellipse', 'Elliptical'], ['taper', 'Square-tipped'], ['biplane', 'Biplane'], ['swept', 'Swept'], ['delta', 'Delta'], ['double', 'Double delta'], ['cropped', 'Cropped delta'], ['strake', 'Straked'], ['forward', 'Forward-swept'], ['swing', 'Swing wing'], ['diamond', 'Diamond'], ['lambda', 'Lambda']];
export const FINS: [Modular['fins'], string][] = [['single', 'Single'], ['ttail', 'T-tail'], ['cross', 'Half-way tail'], ['twin', 'Twin'], ['canted', 'Canted twin'], ['vtail', 'V-tail'], ['tailless', 'Fin only'], ['none', 'Tailless']];
export const INTAKES: [Modular['intake'], string][] = [['nose', 'Nose'], ['chin', 'Chin'], ['cheek', 'Cheeks'], ['dorsal', 'Dorsal'], ['shoulder', 'Shoulders']];
export const INTAKE_NOTE: Record<Modular['intake'], string> = { nose: 'Light and simple, but short of air and easy to see on radar.', chin: 'One duct with a good supply in hard turns.', cheek: 'Two ducts: the most air and cooling. Heavier than one, and they take fuel space.', dorsal: 'One duct, hidden from below. Hard to see, but short of air, and worse in hard pulls.', shoulder: 'Two ducts on top: as hard to see as dorsal with far more air. Heavier, less fuel, and they lose some air in hard pulls.' };

export const BODIES: [Modular['body'], string, string][] = [[1, 'Warbird', 'Light and riveted. Cheap to push around, quick to overheat.'], [2, 'Jet age', 'Stressed skin. Carries more and copes with early jets.'], [3, 'Modern', 'Big, strong and heat-proof. Needed for stealth.']];

// ---------------------------------------------------------------- delivery performance
export interface DeliveryStats { speed: number; climb: number; range: number; empty: number; load: number; payload: number; run: number }

export function deliveryStats(a: Delivery): DeliveryStats {
  const s = normaliseDelivery(a), f = { hopper: 0, courier: 1, hauler: 2, freighter: 3 }[s.frame], e = s.engine - 1, h = s.hold - 1;
  const empty = [1.0, 4.2, 15.5, 31][f] * (1 + 0.05 * e + 0.06 * h) + (s.gear === 'floats' ? [0.25, 0.8, 0, 0][f] : s.gear === 'tundra' ? 0.05 * (f + 1) : 0);
  const payload = [0.55, 2.1, 11, 26][f] * (1 + 0.3 * h) * (1 + 0.1 * e), drag = { wheels: 1, tundra: 0.95, floats: 0.86, skis: 0.93 }[s.gear] * (1 - 0.035 * h);
  const speed = [230, 430, 560, 870][f] * (1 + (f === 3 ? 0.03 : 0.1) * e) * drag;
  return { speed, climb: [5, 9, 8.5, 12][f] * (1 + 0.22 * e) * (1 - 0.08 * h), range: [900, 2100, 4200, 6800][f] * (1 + 0.12 * e) * (s.winglets ? 1.07 : 1) * drag, empty, load: payload * 0.8, payload, run: [210, 560, 900, 1850][f] * (1 - 0.14 * e) * (1 + 0.1 * h) * { wheels: 1, tundra: 0.82, floats: 1.5, skis: 1.15 }[s.gear] };
}
