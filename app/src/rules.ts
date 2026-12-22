// The few upgrades that physically need another one. Everything else mixes freely and is handled by drawbacks in systems.ts.
import { NAMES, clip, fits, has, points, swap, twin, spare } from './points';
import type { StoreKey } from './parts';
import { normalise } from './modular';
import type { Modular } from './modular';

export interface Need { /** completes "needs ..." */ say: string; /** completes "also fitted ..." */ got: string; ok: (s: Modular) => boolean; fit: (s: Modular) => Partial<Modular> }
export interface Lock { key: keyof Modular; value: unknown; name: string; needs: Need[]; /** what to fall back to when a need goes away */ drop: (s: Modular) => Partial<Modular> }

export const isJet = (s: Modular) => s.engine !== 'prop';
/** Engine buried in the rear fuselage (or in both, for a twin-fuselage jet). */
export const inTail = (s: Modular) => s.loc === 'tail1' || s.loc === 'tail2' || s.loc === 'stack' || (s.loc === 'boom' && isJet(s));
export const isTwin = (s: Modular) => s.loc !== 'nose' && s.loc !== 'tail1';
/** Where a second engine goes by default: it follows the body and the engine, the way it did through the decades. */
export const twinLayout = (s: Modular): Modular['loc'] => (!isJet(s) ? 'wing' : s.engine === 'vector' || s.stealth || s.body > 1 ? 'tail2' : 'wing');
/** Layouts worth offering for this engine type and count. */
export const layouts = (s: Modular): [Modular['loc'], string][] => isTwin(s)
  ? isJet(s) ? [['tail2', 'Side by side'], ['apart', 'Set apart'], ['stack', 'Stacked'], ['wing', 'Under the wings'], ['dorsal', 'Upper pods'], ['boom', 'Twin fuselage']] : [['wing', 'On the wings'], ['boom', 'Twin fuselage'], ['pushpull', 'Push and pull']]
  : isJet(s) ? [['tail1', 'In the tail']] : [['nose', 'Nose'], ['tail1', 'Tail pusher']];
const prop: Need = { say: 'a prop engine', got: 'a prop engine', ok: (s) => !isJet(s), fit: () => ({ engine: 'prop' }) };
const jet: Need = { say: 'a jet engine', got: 'a turbojet', ok: isJet, fit: () => ({ engine: 'turbojet' }) };
const tail: Need = { say: 'the engine in the tail', got: 'the engine in the tail', ok: inTail, fit: () => ({ loc: 'tail1' }) };
const inside: Need = { say: 'a jet inside the tail', got: 'a jet inside the tail', ok: (s) => isJet(s) && inTail(s), fit: (s) => ({ loc: inTail(s) ? s.loc : 'tail1', ...(isJet(s) ? {} : { engine: 'turbojet' as const }) }) };
const modern: Need = { say: 'the Modern body', got: 'the Modern body', ok: (s) => s.body === 3, fit: () => ({ body: 3 }) };
const strong: Need = { say: 'an afterburner or better', got: 'an afterburner', ok: (s) => ['afterburner', 'vector', 'ramjet'].includes(s.engine), fit: (s) => ({ engine: 'afterburner', loc: s.loc === 'nose' ? 'tail1' : s.loc === 'pushpull' ? 'wing' : s.loc }) };
const one: Need = { say: 'a single fuselage', got: 'a single fuselage', ok: (s) => s.loc !== 'boom', fit: () => ({ loc: 'tail2' }) };
const slick: Need = { say: 'swept or delta-type wings', got: 'swept wings', ok: (s) => !['straight', 'biplane', 'ellipse', 'taper'].includes(s.wing), fit: () => ({ wing: 'swept' }) };
const deltaish: Need = { say: 'a delta or cropped delta wing', got: 'a delta wing', ok: (s) => ['delta', 'double', 'cropped', 'diamond', 'lambda'].includes(s.wing), fit: () => ({ wing: 'delta' }) };
const blend: Need = { say: 'a diamond or lambda wing', got: 'a lambda wing', ok: (s) => s.wing === 'diamond' || s.wing === 'lambda', fit: () => ({ wing: 'lambda' }) };
const brain: Need = { say: 'a flight computer', got: 'a flight computer', ok: (s) => s.crew === 'computer', fit: () => ({ crew: 'computer' }) };
const lifter: Need = { say: 'an engine that runs at a standstill', got: 'a turbofan', ok: (s) => isJet(s) && s.engine !== 'ramjet', fit: () => ({ engine: 'turbofan' }) };
const flatPack: Need = { say: 'one engine or two side by side', got: 'a single engine', ok: (s) => s.loc === 'tail1' || s.loc === 'tail2', fit: () => ({ loc: 'tail1' }) };
const clearTop: Need = { say: 'an intake that leaves room for the lift fan', got: 'cheek intakes', ok: (s) => s.intake !== 'dorsal' && s.intake !== 'shoulder', fit: () => ({ intake: 'cheek' }) };
const seatFwd: Need = { say: 'the pilot up front, with the lift fan behind', got: 'a forward seat', ok: (s) => s.seat === 'fwd', fit: () => ({ seat: 'fwd' }) };
const nozzly: Need = { say: 'a vectoring engine', got: 'a vectoring engine', ok: (s) => s.engine === 'vector', fit: (s) => ({ engine: 'vector', loc: inTail(s) ? s.loc : 'tail1' }) };
const tailed: Need = { say: 'a tail', got: 'a V-tail', ok: (s) => s.fins !== 'none', fit: () => ({ fins: 'vtail' }) };
const boss: Need = { say: 'a second seat or flight computer to direct them', got: 'a flight computer', ok: (s) => s.crew !== 'solo', fit: () => ({ crew: 'computer' }) };
const dish: Need = { say: 'a radar', got: 'a ranging radar', ok: (s) => s.radar >= 1, fit: () => ({ radar: 1 }) };
const plate: Need = { say: 'a flat-plate radar or better', got: 'a flat-plate radar', ok: (s) => s.radar >= 2, fit: () => ({ radar: 2 }) };
const guide: Need = { say: 'an aim pod to point the laser', got: 'an aim pod', ok: (s) => has(s.pts, 'pod'), fit: (s) => { const p = spare(s, 'pod'); return p ? { pts: { ...s.pts, [p]: ['pod', 1] } } : {}; } };

const ears: Need = { say: 'a second seat or flight computer to work the receiver', got: 'a second seat', ok: (s) => s.crew !== 'solo', fit: () => ({ crew: 'two' }) };
export const LOCKS: Lock[] = [
  { key: 'loc', value: 'nose', name: 'Nose engine', needs: [prop], drop: () => ({ loc: 'tail1' }) },
  { key: 'loc', value: 'pushpull', name: 'Push-pull engines', needs: [prop], drop: () => ({ loc: 'wing' }) },
  { key: 'loc', value: 'tail2', name: 'Side-by-side engines', needs: [jet], drop: () => ({ loc: 'wing' }) },
  { key: 'loc', value: 'apart', name: 'Engines set apart', needs: [jet], drop: () => ({ loc: 'wing' }) },
  { key: 'loc', value: 'stack', name: 'Stacked engines', needs: [jet], drop: () => ({ loc: 'wing' }) },
  { key: 'loc', value: 'dorsal', name: 'Upper engine pods', needs: [jet], drop: () => ({ loc: 'wing' }) },
  { key: 'engine', value: 'vector', name: 'Vectoring', needs: [tail], drop: () => ({ engine: 'afterburner' }) },
  { key: 'stealth', value: true, name: 'Stealth', needs: [modern, inside, one], drop: () => ({ stealth: false }) },
  { key: 'supercruise', value: true, name: 'Supercruise', needs: [strong, slick], drop: () => ({ supercruise: false }) },
  { key: 'agile', value: true, name: 'Super-manoeuvring', needs: [nozzly, brain], drop: () => ({ agile: false }) },
  { key: 'low', value: true, name: 'The low-level kit', needs: [dish], drop: () => ({ low: false }) },
  { key: 'fins', value: 'tailless', name: 'The fin-only tail', needs: [deltaish], drop: () => ({ fins: 'single' }) },
  { key: 'fins', value: 'none', name: 'The tailless layout', needs: [blend, brain], drop: (s) => ({ fins: s.wing === 'diamond' || s.wing === 'lambda' ? 'vtail' : 'single' }) },
  { key: 'ventral', value: true, name: 'Belly strakes', needs: [tailed], drop: () => ({ ventral: false }) },
  { key: 'mates', value: 'ai', name: 'AI wingmen', needs: [boss], drop: () => ({ mates: 'wingman' }) },
  { key: 'ops', value: 'vertical', name: 'Vertical take-off', needs: [lifter, inside, flatPack, seatFwd, clearTop], drop: () => ({ ops: 'runway' }) },
];

/** What some stores need before they can go on, and what hangs there instead when they lose it. */
const STORES: { key: StoreKey; name: string; needs: Need[]; alt: (s: Modular) => StoreKey }[] = [
  { key: 'radar', name: 'Radar missiles', needs: [dish], alt: () => 'heat' }, { key: 'long', name: 'Long-range missiles', needs: [plate], alt: (s) => (s.radar ? 'radar' : 'heat') }, { key: 'guided', name: 'Laser bombs', needs: [guide], alt: () => 'iron' }, { key: 'arm', name: 'Anti-radar missiles', needs: [ears], alt: () => 'iron' }, { key: 'ship', name: 'Anti-ship missiles', needs: [dish], alt: () => 'iron' },
];
export const storeNeeds = (s: Modular, k: StoreKey): Need[] => STORES.find((q) => q.key === k)?.needs.filter((n) => !n.ok(s)) ?? [];
/** What an option still needs before it can go on this plane. Empty means it fits now. */
export function missing(s: Modular, key: keyof Modular, value: unknown): Need[] {
  const l = LOCKS.find((q) => q.key === key && q.value === value), t = { ...s, [key]: value } as Modular;
  if (key === 'intake') return inside.ok(s) ? [] : [inside];
  return l ? l.needs.filter((n) => !n.ok(t)) : [];
}

/** Makes one change, fits whatever the new part needs, and takes off anything left without its own needs. */
export function change(s: Modular, patch: Partial<Modular>): { spec: Modular; notes: string[] } {
  if (!s.pts) s = { ...s, pts: normalise(s).pts };
  if ('tanks' in patch || 'jammer' in patch) { const { tanks, jammer, ...rest } = patch; let pts = rest.pts ?? s.pts!; for (const [k, on] of [['tank', tanks], ['jammer', jammer]] as [StoreKey, boolean | undefined][]) if (on !== undefined) { pts = swap(pts, k, null); if (on) { const p = points(s).filter((q) => fits(q, k) > 0).sort((a, b) => +!!pts[a.id] - +!!pts[b.id])[0]; const o = p && k === 'tank' ? twin(p.id) : null; if (p) pts = { ...pts, [p.id]: [k, 1], ...(o ? { [o]: [k, 1] } : {}) }; } } patch = { ...rest, pts }; }
  let t = { ...s, ...patch } as Modular;
  const notes: string[] = [], asked = LOCKS.filter((l) => l.key in patch && patch[l.key] === l.value);
  if (patch.engine && !('loc' in patch) && isJet(t) !== isJet(s)) { // props and jets live in different places
    const to = isTwin(s) ? (layouts(t).some(([l]) => l === s.loc) ? s.loc : twinLayout(t)) : isJet(t) ? 'tail1' : 'nose';
    if (to !== s.loc) { t.loc = to; notes.push(isTwin(s) ? (to === 'wing' ? 'Both engines moved to the wings.' : 'Both engines moved to the tail.') : isJet(t) ? 'The jet sits in the tail.' : 'The prop sits in the nose.'); }
  }
  if ('intake' in patch && !inside.ok(t)) { t = { ...t, ...inside.fit(t) }; notes.push(`Also fitted ${inside.got} for the intake to feed.`); }
  if (patch.ops && patch.ops !== 'runway' && patch.ops !== 'rough' && !t.probe) { t = { ...t, probe: true }; notes.push('Also fitted a refuelling probe, so you can launch light and top up.'); }
  const keep = new Set<string>();
  for (const l of asked) for (const n of l.needs) if (!n.ok(t)) { t = { ...t, ...n.fit(t) }; notes.push(`Also fitted ${n.got}, which ${l.name.toLowerCase()} ${/s$/.test(l.name) ? 'need' : 'needs'}.`); keep.add(l.name); }
  if (patch.pts) for (const q of STORES) if (has(t.pts, q.key) && !has(s.pts, q.key)) for (const n of q.needs) if (!n.ok(t)) { t = { ...t, ...n.fit(t) }; notes.push(`Also fitted ${n.got}, which ${q.name.toLowerCase()} need.`); }
  for (let i = 0; i < 4; i++) for (const l of LOCKS) {
    if (t[l.key] !== l.value) continue;
    const bad = l.needs.find((n) => !n.ok(t));
    if (!bad) continue;
    t = { ...t, ...l.drop(t) };
    if (l.key !== 'loc') notes.push(`${l.name} came off: ${/s$/.test(l.name) ? 'they need' : 'it needs'} ${bad.say}.`);
  }
  for (const q of STORES) { const bad = has(clip(t, t.pts), q.key) && q.needs.find((n) => !n.ok(t)); if (bad) { const alt = q.alt(t); t = { ...t, pts: swap(t.pts, q.key, alt) }; notes.push(`${q.name} need ${bad.say}, so ${NAMES[alt]!.toLowerCase()}s went on instead.`); } }
  return { spec: t, notes };
}
/** Silent version, for specs that arrive from storage or the network. */
export const settle = (s: Modular): Modular => { let t = s; for (let i = 0; i < 4; i++) for (const l of LOCKS) if (t[l.key] === l.value && l.needs.some((n) => !n.ok(t))) t = { ...t, ...l.drop(t) }; if (has(t.pts, 'guided') && !guide.ok(t)) t = { ...t, ...guide.fit(t) }; for (const q of STORES) if (has(t.pts, q.key) && q.needs.some((n) => !n.ok(t))) t = { ...t, pts: swap(t.pts, q.key, q.alt(t)) }; return t; };
