// What comes out of the back: how much an engine smokes, and how bright it looks to a heat-seeking missile.
import { normalise } from './modular';
import { normaliseBomber } from './bomber';
import { normalisePatrol } from './patrol';
import type { Spec } from './specs';

export interface Plume {
  /** 0 clean to 1 a black trail, at full power without the afterburner */ smoke: number; /** the afterburner burns most of it up */ clears: boolean;
  /** heat at full power, and with the afterburner lit. 1 is an ordinary jet */ heat: number; lit: number;
  /** old piston engines give off thin blue-grey, not black */ oily: boolean;
}
/** How far off a heat-seeker can lock on to an ordinary jet, m. */ export const SEEK = 3000;
const ENGINE: Record<string, { smoke: number[]; heat: number[]; lit?: number[] }> = {
  prop: { smoke: [0.22, 0.28, 0.1], heat: [0.4, 0.45, 0.4] }, turbofan: { smoke: [0.3, 0.14, 0], heat: [0.65, 0.65, 0.6] }, turbojet: { smoke: [1, 0.7, 0.35], heat: [0.9, 0.95, 1] },
  afterburner: { smoke: [0.9, 0.5, 0.2], heat: [1, 1, 1], lit: [1.6, 1.65, 1.7] }, vector: { smoke: [0.3, 0.12, 0], heat: [0.85, 0.85, 0.85], lit: [1.5, 1.5, 1.5] }, ramjet: { smoke: [0.12, 0.08, 0.05], heat: [1.8, 1.9, 2] },
};
export function plume(a: Spec): Plume {
  const at = (l: number[], e: number) => l[Math.min(2, Math.max(0, e - 1))], make = (smoke: number, heat: number, lit = heat, oily = false): Plume => ({ smoke, heat, lit, clears: lit > heat, oily });
  if (a.kind === 'delivery') return make(a.frame === 'hopper' ? 0.2 : 0.12, 0.5, 0.5, a.frame === 'hopper');
  if (a.kind === 'bomber') { const s = normaliseBomber(a), e = s.engine; return { fortress: make(at([0.45, 0.35, 0.15], e), 0.7, 0.7, true), strato: make(at([1, 0.85, 0.2], e), 1.3), dart: make(at([0.5, 0.3, 0.12], e), 1.2, 1.9), facet: make(0, 0.35), wing: make(0, 0.45) }[s.frame]; }
  if (a.kind === 'patrol') { const s = normalisePatrol(a), e = s.engine; return { deck: make(at([0.2, 0.12, 0], e), 0.55), needle: make(0.15, 1.3, 2.1), soar: make(at([0.6, 0.35, 0.1], e), 0.7) }[s.frame]; }
  const s = normalise(a), q = ENGINE[s.engine], two = ['tail2', 'stack', 'apart', 'wing', 'dorsal', 'boom', 'pushpull'].includes(s.loc), k = (two ? 1.12 : 1) * (s.loc === 'dorsal' ? 0.62 : 1) * (s.stealth ? 0.6 : 1), heat = at(q.heat, s.stage) * k;
  return make(at(q.smoke, s.stage) * (s.stealth ? 0.5 : 1), heat, q.lit ? at(q.lit, s.stage) * k * (s.supercruise ? 0.9 : 1) : heat, s.engine === 'prop' && s.body < 3);
}
/** What it looks like right now, at this throttle. */
export function burning(p: Plume, power: number, burner: boolean) {
  const lit = burner ? Math.min(1, Math.max(0, (power - 0.82) / 0.08)) : 0, dry = Math.min(1, power / (burner ? 0.85 : 1));
  return { heat: (0.3 + 0.7 * dry) * p.heat * (1 - lit) + p.lit * lit, smoke: p.smoke * Math.min(1, Math.max(0, (dry - 0.3) / 0.5)) * (1 - (p.clears ? 0.85 : 0) * lit) };
}
export const smokeWord = (p: Plume) => (p.smoke > 0.6 ? 'Heavy' : p.smoke > 0.28 ? 'Some' : p.smoke > 0.06 ? 'Light' : 'None');
export const heatWord = (h: number) => (h > 1.55 ? 'Very hot' : h > 1.05 ? 'Hot' : h > 0.7 ? 'Warm' : 'Cool');
