// How each tail flies. The numbers multiply or add to what the rest of the plane does.
import type { Modular } from './modular';

export interface Tail {
  /** how quickly the nose answers a pull */ pitch: number; /** how much the rudder helps the nose round as a turn begins */ yaw: number; /** grip close to the stall: above 1 it keeps turning when others give up */ grip: number;
  /** speed lost in a turn */ bleed: number; /** swings from side to side after a roll, 0 none */ sway: number; /** how soon that dies away */ calm: number; /** share of the usual flap lift */ flaps: number; /** past the stall the tail sits in dead air, and the nose won't come down */ deep: boolean;
  /** top speed and roll rate */ speed: number; roll: number;
}
const T = (o: Partial<Tail>): Tail => ({ pitch: 1, yaw: 1, grip: 1, bleed: 1, sway: 0.35, calm: 0.5, flaps: 1, deep: false, speed: 1, roll: 1, ...o });
export const TAILS: Record<Modular['fins'], Tail> = {
  single: T({}),
  ttail: T({ pitch: 1.3, speed: 1.03, deep: true, grip: 0.95, bleed: 0.95 }),
  cross: T({ pitch: 1.2, speed: 1.02, bleed: 0.85, grip: 0.93, sway: 0.5 }),
  twin: T({ yaw: 1.5, grip: 1.12, sway: 0.08, calm: 0.9, speed: 0.97, roll: 1.06 }),
  canted: T({ yaw: 1.3, pitch: 1.2, grip: 1.17, sway: 0.14, calm: 0.8, speed: 0.97, roll: 1.04, bleed: 1.05 }),
  vtail: T({ yaw: 0.6, pitch: 0.72, sway: 0.85, calm: 0.22, speed: 1.05, roll: 0.92, bleed: 0.9 }),
  tailless: T({ pitch: 0.68, yaw: 0.85, bleed: 1.7, sway: 0.45, flaps: 0.3, speed: 1.05, roll: 1.15, grip: 0.96 }),
  none: T({ pitch: 0.6, yaw: 0.15, bleed: 1.3, sway: 1, calm: 0.15, flaps: 0.2, speed: 1.08, roll: 0.82, grip: 0.9 }),
};
/** Strakes under the belly steady it, canards sharpen the nose, a computer calms whatever is left. */
export function tailOf(s: Modular): Tail {
  const t = { ...TAILS[s.fins] }; if (s.ventral) { t.yaw *= 1.1; t.sway *= 0.6; t.calm += 0.15; t.grip += 0.02; } if (s.canards) { t.pitch *= 1.15; t.grip += 0.03; } if (s.crew === 'computer') { t.sway *= 0.4; t.calm += 0.3; } return t;
}
export const TAIL_NOTE: Record<Modular['fins'], string> = {
  single: 'Honest and even. Wags its nose a little after a hard roll.',
  ttail: 'Up in clean air, so the nose answers quickly and it goes a touch faster. Stall it and the tail is in dead air: the nose is slow to come back down.',
  cross: 'Clear of the jet, so it stays sharp at high speed and holds its speed in a turn. Lets go a little sooner near the stall.',
  twin: 'Steady as a rail. Starts turns quickly, keeps hold when slow, and stops dead after a roll. A bit more drag.',
  canted: 'The best of them when slow and pulling hard, with less to see on radar than upright fins. A bit more drag.',
  vtail: 'Two surfaces do the work of three: faster and stealthier. But they share the job, so it is lazier to pull and sways after a roll.',
  tailless: 'Elevons do it all. Rolls fast and goes fast, but it bleeds speed in a turn, and with hardly any flaps it needs more runway.',
  none: 'Least drag and hardest to see. Slow to swing its nose round, sways without a computer, and needs a long runway.',
};
