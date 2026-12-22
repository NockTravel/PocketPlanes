// Your record: credits, the planes and parts you own, medals, and the aces you have beaten.
import { FLEET, type Spec } from './specs';
import type { Modular } from './modular';
import type { StoreKey } from './parts';

const KEY = 'pocket-planes-career';
export interface Career { /** off: everything is unlocked */ on: boolean; credits: number; planes: string[]; /** parts bought, as key:value */ parts: string[]; /** best medal for each mission, 1 to 3 */ medals: Record<string, number>; flown: number; kills: number; aces: string[]; /** landings on the ship, and how many were perfect */ traps: number; perfect: number }
const FRESH = (): Career => ({ on: false, credits: 300, planes: ['larrikin'], parts: [], medals: {}, flown: 0, kills: 0, aces: [], traps: 0, perfect: 0 });
export const career: Career = (() => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? ''); if (s && Array.isArray(s.planes) && Number.isFinite(s.credits)) return { ...FRESH(), ...s }; } catch { /* first time, or no storage */ } return FRESH(); })();
export const bank = () => { try { localStorage.setItem(KEY, JSON.stringify(career)); } catch { /* fine without it */ } };

// ---------------------------------------------------------------- planes
const SET: Record<string, number> = { larrikin: 0, swamphen: 250, galah: 900, pelican: 2000, albatross: 3600, bunyip: 1600, dropbear: 3800, peregrine: 5200, boobook: 5600, manta: 8000, tern: 1500, petrel: 2600, gannet: 2200, needletail: 6000, frigatebird: 2800 };
const ENGINE: Record<string, number> = { prop: 0, turbofan: 300, turbojet: 250, afterburner: 700, vector: 1500, ramjet: 1300 };
export function price(id: string): number {
  if (id in SET) return SET[id]; const p = FLEET.find((q) => q.id === id), s = p?.spec as Modular | undefined; if (!s || s.kind !== 'modular') return 0;
  const v = 150 + [0, 450, 1100][s.body - 1] + ENGINE[s.engine] * (0.7 + 0.3 * s.stage) + (s.engine === 'prop' ? s.stage * 70 : 0) + (s.stealth ? 1700 : 0) + (['tail2', 'apart', 'stack', 'boom', 'wing', 'pushpull'].includes(s.loc) ? 250 : 0) + (s.crew === 'two' ? 200 : s.crew === 'computer' ? 250 : 0) + s.radar * 110 + (s.ops === 'vertical' ? 500 : s.ops === 'carrier' ? 200 : s.ops === 'rough' ? 100 : 0) + (['swing', 'lambda', 'diamond', 'forward'].includes(s.wing) ? 250 : 0) + (s.role === 'aerobatic' ? -100 : 0);
  return Math.max(100, Math.round(v / 50) * 50);
}
// ---------------------------------------------------------------- running costs, in a career only. Guns are free, and so is launching the Larrikin
const five = (v: number) => Math.round(v / 5) * 5;
/** Fuel, crew and a push back. */ export const launchFee = (id: string) => (career.on ? five(price(id) * 0.013) : 0);
/** What one of each costs to fire. */ export const ROUND: Partial<Record<StoreKey, number>> = { heat: 10, radar: 20, long: 35, iron: 5, guided: 20, glide: 30, rockets: 5, arm: 30, ship: 45, torp: 15, tank: 5, buoy: 5, crate: 0 };
/** Patching it up. hurt is 0 to 100. A plane that doesn't come back costs a share of a new one. The dearest planes are capped, so one bad day never eats a week's pay. */ export const repairFee = (id: string, hurt: number, lost: boolean) => (career.on ? five(Math.min(4000, Math.max(250, price(id))) * (lost ? 0.12 : (hurt / 100) * 0.07)) : 0);
export const owns = (id: string) => !career.on || career.planes.includes(id);

// ---------------------------------------------------------------- the tech tree. Bought once, a part fits any plane you own
export type Branch = 'frame' | 'engine' | 'arms' | 'brain' | 'field';
export const BRANCHES: [Branch, string][] = [['frame', 'Airframe'], ['engine', 'Engines'], ['arms', 'Weapons'], ['brain', 'Avionics'], ['field', 'Field kit']];
/** row: how far down the branch. gives: key:value of every part it unlocks. */
export interface Tech { id: string; b: Branch; row: number; name: string; cost: number; needs: string[]; gives: string[]; text: string }
const t = (b: Branch, row: number, id: string, name: string, cost: number, needs: string, gives: string, text: string): Tech => ({ id, b, row, name, cost, needs: needs ? needs.split(' ') : [], gives: gives.split(' '), text });
export const TREE: Tech[] = [
  t('frame', 0, 'fastwing', 'Fine wings', 100, '', 'wing:taper wing:ellipse', 'Tapered and elliptical wings for warbirds. Faster than straight ones.'), t('frame', 0, 'swept', 'Swept wings', 150, '', 'wing:swept', 'Safe to much higher speeds.'),
  t('frame', 1, 'jetage', 'Jet age body', 500, 'turbojet swept', 'body:2', 'Sheds more heat, holds more fuel and takes more speed.'), t('frame', 1, 'delta', 'Delta wings', 300, 'swept', 'wing:delta wing:double wing:cropped', 'Strong, and good past twice the speed of sound.'),
  t('frame', 2, 'canards', 'Canards and strakes', 400, 'delta', 'canards:true wing:strake wing:forward', 'Straked and forward-swept wings, and small wings by the nose. Tighter turns.'), t('frame', 2, 'swing', 'Swing wings', 500, 'jetage', 'wing:swing', 'Spread for take-off, folded back for speed.'), t('frame', 2, 'modern', 'Modern body', 1400, 'jetage delta', 'body:3', 'Runs the hottest engines and carries the most.'),
  t('frame', 3, 'blended', 'Diamond and lambda wings', 800, 'modern', 'wing:diamond wing:lambda', 'Low drag, and half-way to stealth.'), t('frame', 4, 'stealth', 'Stealth', 2200, 'blended turbofan', 'stealth:true', 'Weapons inside, teeth round the doors, and seen from a fraction of the distance.'),
  t('engine', 0, 'mk2', 'Mk II engines', 250, '', 'stage:2', 'More thrust from every engine.'), t('engine', 0, 'turbojet', 'Turbojets', 250, '', 'engine:turbojet', 'Your first jet. Quick and smoky.'),
  t('engine', 1, 'intakes', 'New intakes', 250, 'turbojet', 'intake:cheek intake:dorsal intake:shoulder', 'Cheek, dorsal and shoulder intakes.'), t('engine', 1, 'turbofan', 'Turbofans', 350, 'turbojet', 'engine:turbofan', 'Cooler, cleaner and easier on fuel.'), t('engine', 1, 'burner', 'Afterburners', 800, 'turbojet mk2', 'engine:afterburner', 'A lot more thrust when you need it. Hot and thirsty.'),
  t('engine', 2, 'mk3', 'Mk III engines', 700, 'mk2 turbojet', 'stage:3', 'The best version of every engine.'), t('engine', 2, 'cruise', 'Supercruise', 700, 'burner delta', 'supercruise:true', 'Past the speed of sound on half the fuel.'),
  t('engine', 3, 'vector', 'Vectoring nozzles', 1700, 'burner mk3', 'engine:vector', 'Steers the thrust. Tighter turns, and quicker rolls with two.'), t('engine', 3, 'ramjet', 'Ramjets', 1500, 'burner mk3', 'engine:ramjet', 'The fastest there is, and very hot.'), t('engine', 4, 'agile', 'Super-manoeuvring', 800, 'vector computer', 'agile:true', 'Pull right back when slow and the nose swings round on the nozzles.'),
  t('arms', 0, 'rockets', 'Rockets', 60, '', 'store:rockets', 'Cheap and good against soft targets.'), t('arms', 0, 'heat', 'Heat seekers', 100, '', 'store:heat', 'Best from behind a hot target.'), t('arms', 0, 'cannon', 'Cannon', 100, '', 'gun:cannon store:gunpod', 'Slower than machine guns but hits harder.'), t('arms', 0, 'torp', 'Torpedoes', 250, '', 'store:torp', 'Drop it low and slow in front of a ship.'),
  t('arms', 1, 'rotary', 'Rotary gun', 350, 'cannon', 'gun:rotary', 'Thirty-four rounds a second.'), t('arms', 1, 'radarm', 'Radar missiles', 350, 'heat ranging', 'store:radar', 'Reach much further than heat seekers.'), t('arms', 1, 'laser', 'Aim pod and laser bombs', 700, 'rockets seat2', 'store:guided store:pod load:guided pod:true', 'Keep the laser on the target and it hits.'),
  t('arms', 2, 'long', 'Long-range missiles', 800, 'radarm plate', 'store:long', 'Fires from past eight nautical miles.'), t('arms', 2, 'arm', 'Anti-radar missiles', 500, 'radarm seat2', 'store:arm', 'Homes on anything with its radar switched on.'), t('arms', 2, 'antiship', 'Anti-ship missiles', 700, 'radarm torp', 'store:ship', 'Skims the waves. Send several.'), t('arms', 3, 'glide', 'Glide bombs', 800, 'laser computer', 'store:glide load:glide', 'Drop and leave. They find their own way.'),
  t('brain', 0, 'ranging', 'Ranging radar', 120, '', 'radar:1', 'Sees four nautical miles.'), t('brain', 0, 'seat2', 'Second seat', 200, '', 'crew:two', 'A back-seater who watches behind you and drops your bombs.'), t('brain', 1, 'abreast', 'Side-by-side cockpit', 250, 'seat2', 'abreast:true', 'Pilot and RIO shoulder to shoulder under one wide canopy, like the F-111 and Su-34.'), t('brain', 0, 'camera', 'Camera pod', 150, '', 'store:campod', 'Makes any fighter a recon plane, down low.'), t('brain', 0, 'wingman', 'Wingman', 400, '', 'mates:wingman', 'One good pilot beside you the whole flight.'),
  t('brain', 1, 'plate', 'Flat-plate radar', 400, 'ranging', 'radar:2', 'Sees six nautical miles.'), t('brain', 1, 'jammer', 'Jammer', 300, 'ranging', 'store:jammer jammer:true', 'They notice you later.'), t('brain', 1, 'computer', 'Flight computer', 450, 'seat2', 'crew:computer', 'Tames twitchy planes, drops bombs and follows four targets.'),
  t('brain', 2, 'array', 'Electronic radar', 1000, 'plate computer', 'radar:3', 'Sees eleven nautical miles, all round.'), t('brain', 2, 'ai', 'AI wingmen', 900, 'computer', 'mates:ai', 'Three drones you call in.'), t('brain', 2, 'turret', 'Laser turret', 800, 'computer plate', 'turret:true', 'Burns down a missile now and then.'), t('brain', 3, 'fleet', 'Fleet command', 1400, 'ai wingman', 'mates:fleet', 'Two fighters and four drones at once, for big planes.'), t('brain', 3, 'dish', 'Radar dish', 1200, 'array', 'role:radar', 'Turns the carrier twin into a radar plane.'),
  t('field', 0, 'flares', 'Flares', 120, '', 'flares:true', 'Throw off heat seekers by themselves.'), t('field', 0, 'armour', 'Armour plate', 150, '', 'armour:true', 'Halves the damage. Heavy.'), t('field', 0, 'rough', 'Short-strip gear', 200, '', 'ops:rough', 'Fly from roads and dirt.'), t('field', 0, 'holds', 'Bigger holds', 250, '', 'hold:2 kit:2 bay:2 winglets:true gear:tundra gear:floats gear:skis', 'More room in cargo planes and bombers, and gear for rough places.'),
  t('field', 1, 'hook', 'Carrier gear', 400, 'rough', 'ops:carrier', 'A hook, a launch bar and folding wings.'), t('field', 1, 'probe', 'Refuelling probe', 200, 'flares', 'probe:true', 'Call a tanker in the air.'), t('field', 1, 'guns', 'Gun turrets', 350, 'armour', 'guns:1 guns:2', 'Gunners for the bombers.'), t('field', 1, 'holds3', 'Biggest holds', 700, 'holds', 'hold:3 kit:3 bay:3', 'The most cargo, bombs, torpedoes or camera.'),
  t('field', 2, 'low', 'Low-level kit', 400, 'rough plate', 'low:true', 'Hugs the ground when you let go of the stick.'), t('field', 2, 'jump', 'Vertical take-off', 900, 'hook turbofan', 'ops:vertical', 'Straight up, straight down.'), t('field', 2, 'subkit', 'Sub hunting kit', 900, 'hook torp', 'role:sub', 'Buoys, a tail boom and torpedoes for the carrier twin.'),
];
const GIVES = new Map(TREE.flatMap((q) => q.gives.map((g) => [g, q] as const)));
/** The part that unlocks a choice, if any. */ export const partFor = (k: string) => GIVES.get(k);
export const tech = (id: string) => TREE.find((q) => q.id === id)!;
export const knows = (id: string) => career.parts.includes(id);
export const ready = (q: Tech) => q.needs.every(knows);
/** This one and everything it needs first, cheapest order. */
export function chain(q: Tech): Tech[] { const out: Tech[] = []; const add = (k: Tech) => { if (knows(k.id) || out.includes(k)) return; k.needs.forEach((n) => add(tech(n))); out.push(k); }; add(q); return out; }
/** What this build uses that you don't have yet and the stock plane doesn't already come with. */
export function bill(next: Spec, base: Spec): Tech[] {
  if (!career.on) return []; const a = next as any, b = base as any, want = new Set<Tech>();
  for (const k of ['body', 'engine', 'stage', 'wing', 'radar', 'crew', 'mates', 'ops', 'gun', 'intake', 'canards', 'armour', 'flares', 'turret', 'stealth', 'supercruise', 'agile', 'low', 'probe', 'abreast', 'jammer', 'pod', 'hold', 'bay', 'guns', 'kit', 'load', 'gear', 'winglets', 'role']) { const v = a[k]; if (v === undefined || v === b[k] || v === false || (typeof v === 'number' && typeof b[k] === 'number' && v < b[k])) continue; const q = GIVES.get(`${next.kind !== 'modular' && k === 'engine' ? 'stage' : k}:${v}`); if (q && !knows(q.id)) want.add(q); }
  if (next.kind === 'modular') { const kinds = (s: any) => new Set(Object.values(s.pts ?? {}).map((l: any) => l?.[0] as StoreKey)), old = kinds(b), came = [b.missile, b.bomb, b.tanks && 'tank', b.jammer && 'jammer']; for (const k of kinds(a)) { const q = GIVES.get('store:' + k); if (q && !old.has(k) && !came.includes(k) && !(k === 'pod' && b.bomb === 'guided') && !knows(q.id)) want.add(q); } }
  return [...new Set([...want].flatMap(chain))];
}
export const total = (b: Tech[]) => b.reduce((n, q) => n + q.cost, 0);
export function buy(b: Tech[]) { const c = total(b); if (career.credits < c) return false; career.credits -= c; for (const q of b) if (!knows(q.id)) career.parts.push(q.id); bank(); return true; }
export function buyPlane(id: string) { const c = price(id); if (career.credits < c || career.planes.includes(id)) return false; career.credits -= c; career.planes.push(id); bank(); return true; }
