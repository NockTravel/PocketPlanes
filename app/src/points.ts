// Hardpoints: where things hang, how much each spot can carry, and what fits there. Pairs are always loaded the same both sides.
import type { Modular } from './modular';
import { STORE_KG, type StoreKey } from './parts';

/** Bays are loaded one by one. 'big' and 'small' are shorthand for both sides, used by presets and older saves. */
export type Slot = 'bigL' | 'bigR' | 'smallL' | 'smallR' | 'big' | 'small' | 'mid' | 'belly' | 'w1' | 'w2' | 'w3' | 'tip';
export type Load = [store: StoreKey, count: number];
export interface Point { id: Slot; name: string; /** 1, or 2 for a pair */ n: 1 | 2; /** kg each */ limit: number; /** hangs out in the open */ out: boolean; wing: boolean }
export const WEAPONS: StoreKey[] = ['heat', 'radar', 'long', 'iron', 'guided', 'rockets', 'glide', 'gunpod'], EXTRAS: StoreKey[] = ['tank', 'jammer', 'pod'];
export const NAMES: Partial<Record<StoreKey, string>> = { heat: 'Heat seeker', radar: 'Radar missile', long: 'Long-range missile', rockets: 'Rocket pod', iron: 'Iron bomb', guided: 'Laser bomb', glide: 'Glide bomb', gunpod: 'Gun pod', tank: 'Drop tank', jammer: 'Jammer pod', pod: 'Targeting pod' };
/** The same, short enough to head a row, and the hardpoints short enough to head a column. */
export const SHORT: Partial<Record<StoreKey, string>> = { heat: 'Heat seeker', radar: 'Radar', long: 'Long range', rockets: 'Rockets', iron: 'Iron bomb', guided: 'Laser bomb', glide: 'Glide bomb', gunpod: 'Gun pod', tank: 'Drop tank', jammer: 'Jammer', pod: 'Aim pod' };
const kind = (id: Slot) => id.replace(/[LR]$/, '');

const podded = (s: Modular) => s.loc === 'wing';
export function points(s: Modular): Point[] {
  if (s.role === 'aerobatic') return [];
  const b = s.body - 1, out: Point[] = [], add = (id: Slot, name: string, n: 1 | 2, limit: number, o = true, wing = false) => out.push({ id, name, n, limit, out: o, wing });
  if (s.stealth) { for (const [q, side] of [['L', 'Left'], ['R', 'Right']] as const) { add(`big${q}`, `${side} large bay`, 1, 1000, false); add(`small${q}`, `${side} small bay`, 1, 130, false); } }
  else if (s.loc === 'boom') { add('mid', 'Between the bodies', 1, [1500, 2000, 2400][b]); add('belly', 'Under each body', 2, [1000, 1200, 1600][b]); }
  else add('belly', 'Under the body', 1, [1000, 1100, 1600][b]);
  const rows = [[250, 120], [900, 400, 200], [1500, 1000, 400]][b].slice(), names = rows.length === 2 ? ['Inner wings', 'Outer wings'] : ['Inner wings', 'Middle wings', 'Outer wings'];
  if (s.wing === 'swing' && rows.length > 2) { rows.pop(); names.splice(1, 1); } // only the fixed part of a swing wing carries anything
  if (podded(s)) { rows.shift(); names.shift(); if (rows.length === 1) names[0] = 'Outer wings'; }
  rows.forEach((kg, i) => add(`w${i + 1 + (podded(s) ? 1 : 0)}` as Slot, names[i], 2, kg, true, true));
  if (s.body > 1 && !['delta', 'swing', 'diamond', 'lambda', 'biplane'].includes(s.wing)) add('tip', 'Wing tips', 2, 170, true, true);
  return out;
}
/** How many of a store one point can hold. 0 means it doesn't fit. */
export function fits(p: Point, k: StoreKey): number {
  const cap: Partial<Record<StoreKey, number>> = { heat: 2, radar: 2, long: 2, iron: 3, guided: 2, glide: 4, rockets: 3, gunpod: 1, tank: 1, jammer: 1, pod: 1 }; let n = Math.min(cap[k] ?? 0, Math.floor(p.limit / STORE_KG[k]));
  if (p.id === 'tip') return k === 'heat' || k === 'radar' ? Math.min(n, 1) : 0;
  if (kind(p.id) === 'small') return k === 'heat' || k === 'glide' ? Math.min(n, 1) : 0;
  if (kind(p.id) === 'big') return EXTRAS.includes(k) || k === 'gunpod' || k === 'rockets' ? 0 : k === 'glide' ? 4 : Math.min(n, 2);
  if (p.id === 'belly' && s0(p)) n = Math.min(n, 2); return n;
}
const s0 = (p: Point) => p.n === 1 && p.limit <= 1000;
/** Keeps only what the plane really has room for. */
export function clip(s: Modular, pts: Modular['pts']): NonNullable<Modular['pts']> {
  const out: NonNullable<Modular['pts']> = {}; for (const p of points(s)) { const l = pts?.[p.id] ?? (p.out ? undefined : pts?.[kind(p.id) as Slot]); if (!l) continue; const n = Math.min(l[1], fits(p, l[0])); if (n > 0) out[p.id] = [l[0], n]; } return out;
}
export const has = (pts: Modular['pts'], k: StoreKey) => Object.values(pts ?? {}).some((l) => l && l[0] === k);
/** Swaps or removes one kind of store wherever it hangs. */
export const swap = (pts: Modular['pts'], from: StoreKey, to: StoreKey | null): NonNullable<Modular['pts']> => Object.fromEntries(Object.entries(pts ?? {}).filter(([, l]) => l && (l[0] !== from || to)).map(([k, l]) => [k, l![0] === from ? [to!, l![1]] : l])) as NonNullable<Modular['pts']>;
export const kgOn = (p: Point, l?: Load) => (l ? STORE_KG[l[0]] * l[1] : 0);
/** The heaviest thing that could come off, for "lighten it" buttons. */
export function heaviest(s: Modular, wing = false): { p: Point; l: Load } | null { let best: { p: Point; l: Load } | null = null; for (const p of points(s)) { const l = s.pts?.[p.id]; if (l && (!wing || p.wing) && (!best || kgOn(p, l) * p.n > kgOn(best.p, best.l) * best.p.n)) best = { p, l }; } return best; }
/** Hangs a shopping list on the best spots: bombs inboard, missiles outboard, tanks in the middle. */
export function hang(s: Modular, want: [StoreKey, number][]): NonNullable<Modular['pts']> {
  const out: NonNullable<Modular['pts']> = {}, P = points(s).filter((p) => !s.stealth || !p.out); // a stealth plane keeps it all inside unless told otherwise
  for (const [k, total] of want) {
    let left = total; const free = P.filter((p) => !out[p.id] && fits(p, k) > 0), order = k === 'tank' ? ['mid', 'belly', 'w1', 'w2'] : ['heat', 'radar'].includes(k) ? ['small', 'tip', 'w3', 'w2', 'big', 'w1', 'belly', 'mid'] : k === 'long' ? ['big', 'w3', 'w2', 'w1', 'belly', 'mid'] : ['big', 'w1', 'w2', 'w3', 'mid', 'belly', 'small'];
    free.sort((a, b) => order.indexOf(kind(a.id)) - order.indexOf(kind(b.id))); const room = free.reduce((n, p) => n + p.n, 0);
    for (const p of free) { if (left <= 0) break; const n = Math.min(fits(p, k), Math.max(1, s.stealth ? Math.ceil(left / free.filter((q) => kind(q.id) === kind(p.id) && !out[q.id]).length) : left > room ? Math.ceil(left / room) : 1)); out[p.id] = [k, n]; left -= n * p.n; }
  }
  return out;
}
