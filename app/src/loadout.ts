// What to carry on one flight. Works on any plane, a stock one too, without making a copy of it: the briefing and the ground crew both use it.
import { normalise, type Modular } from './modular';
import { NAMES, SHORT, fits, hang, loadKg, maxLoad, points } from './points';
import type { StoreKey } from './parts';
import { storeNeeds } from './rules';
import { career, knows, partFor } from './career';
import { icon } from './icons';
import type { Spec } from './specs';

export type Want = [StoreKey, number][];
/** Pods first, then tanks, then the heavy things inboard, and missiles last on whatever rails are left. */
const ORDER: StoreKey[] = ['jammer', 'pod', 'campod', 'tank', 'torp', 'ship', 'arm', 'guided', 'iron', 'glide', 'rockets', 'gunpod', 'long', 'radar', 'heat'];
const t1 = (kg: number) => (kg / 1000).toLocaleString('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** What a plane carries, counted by kind. */
export function wantOf(s: Modular): Want { const m = new Map<StoreKey, number>(); for (const l of Object.values(s.pts ?? {})) if (l) m.set(l[0], (m.get(l[0]) ?? 0) + l[1]); return ORDER.filter((k) => m.has(k)).map((k) => [k, m.get(k)!]); }
const many = (pts: Modular['pts'], k: StoreKey) => Object.values(pts ?? {}).reduce((n, l) => n + (l && l[0] === k ? l[1] : 0), 0);
/** Free to use: career off, nothing to unlock, unlocked already, or the plane came with it. */
const free = (key: string, came: boolean) => { const t = partFor(key); return !career.on || !t || knows(t.id) || came; };
/** Stores this plane could carry now. */
export function choices(s: Modular, base: Spec): StoreKey[] { const came = base.kind === 'modular' ? wantOf(normalise(base)).map((q) => q[0]) : []; return ORDER.filter((k) => points(s).some((p) => fits(p, k) > 0) && !storeNeeds(s, k).length && free(`store:${k}`, came.includes(k))); }
/** One more, or one fewer, of a store. Null when it won't go: no room, too heavy, or it would push something else off. */
export function step(s0: Spec, k: StoreKey, d: 1 | -1): Spec | null {
  if (s0.kind !== 'modular') return null; const s = normalise(s0), want = wantOf(s), now = many(s.pts, k), list = want.some((q) => q[0] === k) ? want.map((q) => [...q] as [StoreKey, number]) : [...want, [k, 0] as [StoreKey, number]], me = list.find((q) => q[0] === k)!;
  for (let n = now + d; n >= 0 && Math.abs(n - now) <= 6; n += d) { me[1] = n; const pts = hang(s, list.filter((q) => q[1] > 0)), got = many(pts, k); if (d > 0 ? got <= now : got >= now) continue; if (want.some(([q, c]) => q !== k && many(pts, q) < c)) return null; return { ...s0, pts }; }
  return null;
}
/** The picker. Taps come back through tap(). */
export function picker(s0: Spec, base: Spec, probeOk = true, same = 'As built'): string {
  if (s0.kind === 'bomber') { const b = base.kind === 'bomber' ? base.load : 'iron', L: [string, string, string][] = [['iron', 'Iron bombs', ''], ['guided', 'Laser bombs', s0.pod ? '' : 'needs an aim pod'], ['glide', 'Glide bombs', '']]; return `<div class="fitw"><div class="ch">${L.filter(([v]) => free(`load:${v}`, v === b)).map(([v, t, off]) => `<button data-fit="load" data-v="${v}" aria-pressed="${s0.load === v}" ${off ? 'disabled' : ''}>${t}</button>`).join('')}</div>${L.filter((q) => q[2]).map((q) => `<p>${q[1]} need an aim pod, which this one doesn't have.</p>`).join('')}</div>`; }
  if (s0.kind !== 'modular') return ''; const s = normalise(s0), most = maxLoad(s), kg = loadKg(s.pts), L = choices(s, base), probe = probeOk && free('probe:true', base.kind === 'modular' && !!base.probe);
  const hid: StoreKey[] = []; const rows = L.map((k) => { const c = many(s.pts, k), up = !!step(s0, k, 1); if (!c && !up) { hid.push(k); return ''; } return `<div class="fr"><span class="ic">${icon(k, true)}</span><span class="nm">${SHORT[k]}</span><button data-fit="${k}" data-d="-1" aria-label="One fewer ${SHORT[k]!.toLowerCase()}" ${c ? '' : 'disabled'}>&minus;</button><b>${c}</b><button data-fit="${k}" data-d="1" aria-label="One more ${SHORT[k]!.toLowerCase()}" ${up ? '' : 'disabled'}>+</button></div>`; }).join('');
  return `<div class="fitw"><p class="fsum"><b>${t1(kg)} of ${t1(most)} t</b> carried<i style="--w:${Math.round((kg / Math.max(1, most)) * 100)}%"></i></p><div class="frs">${rows}</div>${hid.length ? `<p>${most - kg < 90 ? 'That is all it can lift' : 'No free hardpoint'} for ${list(hid)}. Take something off to make room.</p>` : ''}<div class="ch"><button data-fit="base">${same}</button><button data-fit="none">Empty</button>${probe ? `<button data-fit="probe" aria-pressed="${!!s.probe}">Refuelling probe</button>` : ''}</div></div>`;
}
const plural = (k: StoreKey) => { const n = (NAMES[k] ?? k).toLowerCase(); return k === 'torp' ? 'torpedoes' : n + 's'; };
const list = (L: StoreKey[]) => { const w = L.slice(0, 3).map(plural); if (L.length > 3) w.push('more'); return w.length > 1 ? `${w.slice(0, -1).join(', ')} or ${w[w.length - 1]}` : w[0]; };
/** What a tap in the picker changes it to. Null if nothing changed. */
export function tap(s0: Spec, base: Spec, b: HTMLElement): Spec | null {
  const k = b.dataset.fit; if (!k || (b as HTMLButtonElement).disabled) return null;
  if (k === 'base') return { ...base }; if (k === 'none') return s0.kind === 'modular' ? { ...s0, pts: {} } : null; if (k === 'probe') return s0.kind === 'modular' ? { ...s0, probe: !s0.probe } : null; if (k === 'load') return s0.kind === 'bomber' ? { ...s0, load: b.dataset.v as 'iron' } : null;
  return step(s0, k as StoreKey, b.dataset.d === '-1' ? -1 : 1);
}
/** A short line saying what it carries. */
export function summary(s0: Spec): string { if (s0.kind === 'bomber') return { iron: 'Iron bombs', guided: 'Laser bombs', glide: 'Glide bombs' }[s0.load]; if (s0.kind !== 'modular') return ''; const w = wantOf(normalise(s0)); return w.length ? w.map(([k, n]) => `${n} ${n > 1 ? plural(k) : (NAMES[k] ?? k).toLowerCase()}`).join(', ') : 'Nothing but guns'; }
