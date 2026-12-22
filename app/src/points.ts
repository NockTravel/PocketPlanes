// Hardpoints: where things hang, how much each spot can carry, and what fits there. Every point is loaded on its own, so the two sides can differ.
import type { Modular } from './modular';
import { STORE_KG, type StoreKey } from './parts';

type Pair = 'big' | 'small' | 'belly' | 'w1' | 'w2' | 'w3' | 'tip' | 'chin' | 'nac';
/** L is the plane's own left. The bare name of a pair is shorthand for both sides, used by presets and older saves. */
export type Slot = Pair | `${Pair}${'L' | 'R'}` | 'mid';
export type Load = [store: StoreKey, count: number];
export interface Point { id: Slot; name: string; /** kg */ limit: number; /** hangs out in the open */ out: boolean; wing: boolean; /** plumbed for a drop tank */ tank?: boolean }
export const WEAPONS: StoreKey[] = ['heat', 'radar', 'long', 'iron', 'guided', 'arm', 'rockets', 'glide', 'ship', 'torp', 'gunpod'], EXTRAS: StoreKey[] = ['tank', 'jammer', 'pod', 'campod'];
export const NAMES: Partial<Record<StoreKey, string>> = { heat: 'Heat seeker', radar: 'Radar missile', long: 'Long-range missile', rockets: 'Rocket pod', iron: 'Iron bomb', guided: 'Laser bomb', glide: 'Glide bomb', arm: 'Anti-radar missile', ship: 'Anti-ship missile', torp: 'Torpedo', gunpod: 'Gun pod', tank: 'Drop tank', jammer: 'Jammer pod', pod: 'Targeting pod', campod: 'Camera pod' };
/** The same, short enough to head a row, and the hardpoints short enough to head a column. */
export const SHORT: Partial<Record<StoreKey, string>> = { heat: 'Heat seeker', radar: 'Radar', long: 'Long range', rockets: 'Rockets', iron: 'Iron bomb', guided: 'Laser bomb', glide: 'Glide bomb', arm: 'Anti-radar', ship: 'Anti-ship', torp: 'Torpedo', gunpod: 'Gun pod', tank: 'Drop tank', jammer: 'Jammer', pod: 'Aim pod', campod: 'Camera' };
const kind = (id: Slot) => id.replace(/[LR]$/, '');
/** The same spot on the other side, if there is one. */
export const twin = (id: Slot): Slot | null => (id.endsWith('L') ? ((id.slice(0, -1) + 'R') as Slot) : id.endsWith('R') ? ((id.slice(0, -1) + 'L') as Slot) : null);
/** One of these does the whole job, so a plane never carries two. */
export const ONE: StoreKey[] = ['jammer', 'pod', 'campod'];

const podded = (s: Modular) => s.loc === 'wing' || s.loc === 'apart';
/** two engines or more: a stronger structure that carries more */ const twinned = (s: Modular) => ['tail2', 'apart', 'stack', 'boom', 'wing', 'dorsal', 'pushpull'].includes(s.loc);
/** A jet with an intake trunk under or beside the cockpit has room for a pod station on it (F-16, F/A-18). */ export const chinOk = (s: Modular) => s.body > 1 && s.engine !== 'prop' && !s.stealth && s.loc !== 'boom' && ['chin', 'cheek', 'shoulder'].includes(s.intake);
const PODS: StoreKey[] = ['jammer', 'pod', 'campod'];
export function points(s: Modular): Point[] {
  if (s.role === 'aerobatic') return [];
  const b = s.engine === 'prop' ? Math.min(1, s.body - 1) : s.body - 1, /* prop planes are smaller, whatever the body */ up = (twinned(s) ? 1.1 : 1) * [0.92, 0.96, 1][s.stage - 1], /* a second engine and a later stage mean a stronger airframe: less than the body makes, but it shows */ out: Point[] = [], add = (id: Slot, name: string, limit: number, o = true, wing = false) => out.push({ id, name, limit: id.startsWith('small') || id.startsWith('tip') || id.startsWith('chin') ? limit : Math.round((limit * up) / 10) * 10, out: o, wing });
  const pair = (id: Pair, name: string, limit: number, o = true, wing = false) => { for (const [q, side] of [['L', 'left'], ['R', 'right']] as const) { const t = name.replace('*', side); add(`${id}${q}`, t[0].toUpperCase() + t.slice(1), limit, o, wing); } };
  if (s.stealth) { pair('big', '* large bay', 1000, false); pair('small', '* small bay', 130, false); }
  else if (s.loc === 'boom') { add('mid', 'Between the bodies', [1500, 2000, 2400][b]); pair('belly', '* body', [1000, 1200, 1600][b]); }
  else if (s.loc === 'apart') { add('belly', 'Back of the tunnel', [1000, 1100, 1600][b]); add('mid', 'Front of the tunnel', [800, 1100, 1400][b]); if (s.engine !== 'prop') pair('nac', 'Under the * engine', [500, 900, 1200][b]); } // engines set apart leave a tunnel between them with room for two in a row, like the F-14's Phoenix pallets
  else add('belly', 'Under the body', [1000, 1100, 1600][b]);
  const rows = [[250, 120], [900, 400, 200], [1500, 1000, 400]][b].slice(), names = rows.length === 2 ? ['inner', 'outer'] : ['inner', 'middle', 'outer'];
  if (s.wing === 'swing' && rows.length > 2) { rows.pop(); names.splice(1, 1); } // only the fixed part of a swing wing carries anything
  if (podded(s)) { rows.shift(); names.shift(); if (rows.length === 1) names[0] = 'outer'; }
  rows.forEach((kg, i) => pair(`w${i + 1 + (podded(s) ? 1 : 0)}` as Pair, `* ${names[i]} wing`, kg, true, true));
  if (s.body > 1 && !['delta', 'double', 'swing', 'diamond', 'lambda', 'biplane'].includes(s.wing)) pair('tip', '* wing tip', 170, true, true);
  if (chinOk(s)) pair('chin', '* intake station', 260);
  // drop tanks need plumbing: the belly, the engine stations, and only the innermost wing pylons. A swing wing with its engines set apart keeps them between and under the engines (F-14, MiG-29).
  const inner = out.filter((p) => p.wing && p.id.startsWith('w')).map((p) => p.id.slice(0, 2)).sort()[0];
  for (const p of out) p.tank = p.out && (['belly', 'mid'].includes(kind(p.id)) || p.id.startsWith('nac') || (p.wing && p.id.slice(0, 2) === inner && !(s.wing === 'swing' && s.loc === 'apart')));
  return out;
}
/** The most a plane can hang on itself, inside or out, kg. A big strike fighter takes about seven tonnes, a light jet one, a warbird under one. */
export function maxLoad(s: Modular): number { if (s.role === 'aerobatic') return 0; return (s.engine === 'prop' ? [900, 1500, 2100] : [1200, 4000, 7000])[s.body - 1] * [0.8, 0.9, 1][s.stage - 1] * (twinned(s) ? 1.2 : 1); }
/** What it carries now, kg. */ export const loadKg = (pts: Modular['pts']) => Object.values(pts ?? {}).reduce((n, l) => n + kgOn(l), 0);
/** Stores that need a strong point: the outermost of three rows is a light rail for missiles and pods only. */ const HEAVY: StoreKey[] = ['iron', 'guided', 'rockets', 'arm', 'ship', 'torp', 'gunpod', 'tank'];
/** How many of a store one point can hold. 0 means it doesn't fit. Three to a rack only on the strongest points, two on the middling ones, one elsewhere. */
export function fits(p: Point, k: StoreKey): number {
  const cap: Partial<Record<StoreKey, number>> = { heat: 2, radar: 2, long: 2, iron: 3, guided: 2, glide: 4, arm: 2, ship: 2, torp: 1, rockets: 3, gunpod: 1, tank: 1, jammer: 1, pod: 1, campod: 1 }; let n = Math.min(cap[k] ?? 0, Math.floor(p.limit / STORE_KG[k]));
  if (kind(p.id) === 'tip') return k === 'heat' || k === 'radar' ? Math.min(n, 1) : 0;
  if (kind(p.id) === 'chin') return PODS.includes(k) ? 1 : 0; // pods only, tucked under the intake
  if (kind(p.id) === 'nac') return k === 'tank' || PODS.includes(k) ? Math.min(n, 1) : 0;
  if (k === 'tank' && p.tank === false) return 0;
  if (PODS.includes(k) && kind(p.id) === 'w3') return 0; // pods want a proper pylon, not a missile rail
  if (kind(p.id) === 'small') return k === 'heat' || k === 'glide' ? Math.min(n, 1) : 0;
  if (kind(p.id) === 'big') return EXTRAS.includes(k) || k === 'gunpod' || k === 'rockets' || k === 'torp' ? 0 : k === 'glide' ? 4 : Math.min(n, 2);
  if (kind(p.id) === 'w3') { if (HEAVY.includes(k)) return 0; n = Math.min(n, 1); } else if (p.limit < 1100) n = Math.min(n, k === 'glide' ? 2 : k === 'heat' || k === 'radar' || k === 'long' ? 2 : 1); else if (p.limit < 1400) n = Math.min(n, k === 'glide' ? 3 : 2);
  if (k === 'torp' && !['belly', 'mid'].includes(kind(p.id))) return p.limit >= 900 ? 1 : 0; return n;
}
/** Keeps only what the plane really has room for. */
export function clip(s: Modular, pts: Modular['pts']): NonNullable<Modular['pts']> {
  const out: NonNullable<Modular['pts']> = {}, seen = new Set<StoreKey>(), most = maxLoad(s); let kg = 0;
  for (const p of points(s)) { const l = pts?.[p.id] ?? pts?.[kind(p.id) as Slot] ?? (p.id === 'belly' ? (pts?.bellyL ?? pts?.bellyR) : undefined); if (!l || seen.has(l[0]) || (seen.size && ONE.includes(l[0]) && !pts?.[p.id] && p.id.endsWith('L'))) continue; /* an old pair of pods becomes one, and two kinds go on opposite sides */ const n = Math.min(l[1], fits(p, l[0]), Math.floor((most - kg) / STORE_KG[l[0]])); if (n <= 0) continue; out[p.id] = [l[0], n]; kg += STORE_KG[l[0]] * n; if (ONE.includes(l[0])) seen.add(l[0]); }
  return out;
}
export const has = (pts: Modular['pts'], k: StoreKey) => Object.values(pts ?? {}).some((l) => l && l[0] === k);
/** Swaps or removes one kind of store wherever it hangs. */
export const swap = (pts: Modular['pts'], from: StoreKey, to: StoreKey | null): NonNullable<Modular['pts']> => Object.fromEntries(Object.entries(pts ?? {}).filter(([, l]) => l && (l[0] !== from || to)).map(([k, l]) => [k, l![0] === from ? [to!, l![1]] : l])) as NonNullable<Modular['pts']>;
export const kgOn = (l?: Load) => (l ? STORE_KG[l[0]] * l[1] : 0);
/** The heaviest thing that could come off, for "lighten it" buttons. A matching pair comes off together. */
export function heaviest(s: Modular, wing = false): { ids: Slot[]; name: string; l: Load } | null {
  let best: { ids: Slot[]; name: string; l: Load; kg: number } | null = null;
  for (const p of points(s)) {
    const l = s.pts?.[p.id]; if (!l || (wing && !p.wing)) continue; const t = twin(p.id), o = t && s.pts?.[t], both = !!o && o[0] === l[0] && o[1] === l[1], kg = kgOn(l) * (both ? 2 : 1); if (best && kg <= best.kg) continue;
    best = { ids: both ? [p.id, t!] : [p.id], l, kg, name: p.id === 'belly' ? 'belly' : p.id === 'mid' ? 'centre point' : both ? (kind(p.id) === 'belly' ? 'bodies' : p.name.replace(/^(Left|Right) /, '') + 's') : p.name.toLowerCase() };
  }
  return best;
}
/** A free spot for one more of these, light points first. */
export const spare = (s: Modular, k: StoreKey): Slot | undefined => { const at = (id: Slot) => ['w3', 'w2', 'belly', 'mid', 'w1'].indexOf(kind(id)); return points(s).filter((p) => !s.pts?.[p.id] && fits(p, k) > 0).sort((a, b) => at(a.id) - at(b.id))[0]?.id; };
/** How much more the left side carries than the right, kg. */
export const uneven = (s: Modular) => points(s).reduce((n, p) => n + (p.id.endsWith('L') ? 1 : p.id.endsWith('R') ? -1 : 0) * kgOn(s.pts?.[p.id]), 0);
/** Copies the heavier side across. */
export function even(s: Modular): NonNullable<Modular['pts']> { const from = uneven(s) >= 0 ? 'L' : 'R', out = { ...s.pts } as NonNullable<Modular['pts']>; for (const p of points(s)) { const t = twin(p.id); if (!t || !p.id.endsWith(from)) continue; const l = out[p.id]; if (l && !ONE.includes(l[0])) out[t] = l; else if (!l && !ONE.includes(out[t]?.[0] as StoreKey)) delete out[t]; } return out; }
/** Hangs a shopping list on the best spots: bombs inboard, missiles outboard, tanks in the middle. */
export function hang(s: Modular, want: [StoreKey, number][]): NonNullable<Modular['pts']> {
  const out: NonNullable<Modular['pts']> = {}, P = points(s).filter((p) => !s.stealth || !p.out), most = maxLoad(s); // a stealth plane keeps it all inside unless told otherwise
  for (const [k, total] of want) {
    let left = total; const free = P.filter((p) => !out[p.id] && fits(p, k) > 0), order = ONE.includes(k) ? ['belly', 'mid', 'w2', 'w1', 'w3'] : k === 'tank' ? ['mid', 'belly', 'w1', 'w2'] : ['heat', 'radar'].includes(k) ? ['small', 'tip', 'w3', 'w2', 'big', 'w1', 'belly', 'mid'] : k === 'long' ? ['big', 'w3', 'w2', 'w1', 'belly', 'mid'] : ['big', 'w1', 'w2', 'w3', 'mid', 'belly', 'small'];
    const spots = [...new Set(free.map((p) => kind(p.id)))].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((q) => free.filter((p) => kind(p.id) === q)); // pairs go on together
    for (const both of spots) {
      if (left <= 0) break; if (ONE.includes(k)) { out[both[0].id] = [k, 1]; break; }
      const room = Math.floor((most - loadKg(out)) / (STORE_KG[k] * both.length)), n = Math.min(fits(both[0], k), room, Math.max(1, s.stealth ? Math.ceil(left / both.length) : left > free.length ? Math.ceil(left / free.length) : 1)); if (n <= 0) continue; for (const p of both) out[p.id] = [k, n]; left -= n * both.length;
    }
  }
  return out;
}
