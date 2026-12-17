// What each combination costs you: heat, wing load, balance, airflow, electricity, fuel and the speed the airframe can take.
// Numbers are game values, all in one place so they are easy to tune.
import { normalise, type Modular } from './modular';
import { STORE_DRAG, STORE_KG, type StoreKey } from './parts';
import { NAMES, heaviest, points, swap } from './points';
import { inTail, isJet, isTwin } from './rules';
import { craftFrom, launchMax, takeoffRun } from './sim';

export type Tab = 'engine' | 'aero' | 'weapons' | 'defence' | 'radar' | 'special' | 'show' | 'ops' | 'cargo' | 'gear' | 'paint';
export interface Fix { label: string; patch: Partial<Modular> }
export interface Warn { id: string; tab: Tab; bad: boolean; title: string; text: string; fixes: Fix[] }
export interface Report {
  speed: number; climb: number; turn: number; roll: number; /** how bright it looks to radar, 0 to 100, and how far off enemies notice it, km */ seen: number; spot: number; mass: number; load: number; tw: number;
  /** used share of each limit; above 1 is over it */ heat: number; wing: number; air: number; power: number;
  /** -1 nose-heavy to +1 tail-heavy */ balance: number; gLimit: number; gMax: number; engineSpeed: number; speedLimit: number; heatSeconds: number; fuelMinutes: number; /** kN, m2 */ thrust: number; area: number; burner: boolean; /** metres to lift off */ run: number; ops: Modular['ops']; /** t without fuel, t of fuel when full, share loaded, t burned a minute at full throttle */ dry: number; fuelCap: number; fuel: number; burnRate: number; /** load under the wings, t, and wing strength, for working out the g limit as weight changes */ hung: number; strength: number; /** heaviest it can be flung off the ship or lifted straight up, and set down again, t */ launchMax: number; landMax: number; warns: Warn[];
}
const by = <T,>(s: Modular, l: [T, T, T]) => l[s.body - 1];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const BODY = ['Warbird', 'Jet age', 'Modern'];

export function analyse(raw: Modular, stores: StoreKey[], wingKg: number, /** in the air: skip the take-off run, which takes a while to work out */ flying = false, /** stores still hanging outside; worked out from the loadout when left out */ ext?: number): Report {
  const s = normalise(raw), g = s.stage - 1, aero = s.role === 'aerobatic', jet = isJet(s), tail = inTail(s), two = isTwin(s), packed = s.loc === 'tail2' || s.loc === 'stack', boom = s.loc === 'boom', pods = s.loc === 'wing' || s.loc === 'dorsal', count = boom ? 1.95 : packed ? 1.8 : s.loc === 'pushpull' ? 1.75 : pods ? (jet ? 1.6 : 1.85) : 1;
  const hotEnd = s.engine === 'afterburner' || s.engine === 'vector' || s.engine === 'ramjet';

  // ---- thrust (kN) and weight (t)
  const size = jet ? by(s, [0.5, 0.75, 1]) : 1;
  const gross = { prop: [11, 16, 21], turbofan: [40, 50, 62], turbojet: [44, 53, 62], afterburner: [78, 96, 118], vector: [104, 122, 140], ramjet: [126, 148, 172] }[s.engine][g] * count * size * (aero && jet ? 0.8 : 1);
  const engine = { prop: [0.75, 1.0, 0.8], turbofan: [0.9, 1.05, 1.25], turbojet: [1.0, 1.1, 1.25], afterburner: [1.3, 1.5, 1.7], vector: [1.6, 1.8, 2.0], ramjet: [1.9, 2.1, 2.4] }[s.engine][g] * count * (jet ? by(s, [0.65, 0.82, 1]) : 1);
  const wingT = { straight: 0.6, biplane: 0.75, swept: 0.9, delta: 1.1, cropped: 1.15, forward: 1.25, swing: 1.9, diamond: 1.3, lambda: 1.45 }[s.wing] * by(s, [0.55, 0.82, 1]) * (aero ? 0.75 : 1) * (boom ? 1.25 : 1);
  const kit = (s.crew === 'two' ? 0.35 : s.crew === 'computer' ? 0.16 : 0) + (s.armour ? 0.85 : 0) + (s.flares ? 0.1 : 0) + (s.jammer ? 0.12 : 0) + (s.turret ? 0.12 : 0) + [0, 0.12, 0.34, 0.42][s.radar] + (s.stealth ? 0.7 : 0) + (s.supercruise ? 0.25 : 0) + { none: 0, mg: 0.08, cannon: 0.22, rotary: 0.3 }[s.gun] + (s.canards ? 0.1 : 0) + (s.ventral ? 0.05 : 0) + (s.probe ? 0.06 : 0) + by(s, [0.55, 0.8, 1]) * (s.ops === 'carrier' ? 0.35 : s.ops === 'vertical' ? 0.85 : 0);
  const fuelFull = by(s, [0.5, 1.4, 2.4]) * (aero ? 0.6 : 1) * (boom ? 1.9 : two ? 1.35 : 1) * (s.ops === 'vertical' ? 0.8 : 1), fuel = fuelFull * s.fuel, tanks = stores.filter((k) => k === 'tank').length;
  const load = stores.reduce((n, k) => n + STORE_KG[k], 0) / 1000 + (s.smoke && aero ? 0.09 : 0), mass = by(s, [1.1, 2.1, 3.1]) * (aero ? 0.65 : 1) * (boom ? 1.7 : two ? 1.1 : 1) + engine + wingT + kit + fuel + load - tanks * 0.75 * (1 - s.fuel);

  // ---- airflow
  const want = !jet || pods ? 0 : ({ turbofan: 1.08, turbojet: 0.8, afterburner: 1.0, vector: 1.0, ramjet: 1.15 } as Record<string, number>)[s.engine] + g * 0.04;
  const air = (want * (s.loc === 'stack' ? 1.12 : packed ? 1.35 : 1)) / ({ nose: 0.98, chin: 1.12, cheek: 1.45, dorsal: 0.98 }[s.intake] * by(s, [0.94, 1, 1.05]));
  const thrust = gross / Math.max(1, air), tw = thrust / (mass * 9.81);

  // ---- heat
  const made = { prop: [0.35, 0.5, 0.45], turbofan: [0.5, 0.55, 0.6], turbojet: [0.7, 0.78, 0.86], afterburner: [1.1, 1.2, 1.3], vector: [1.15, 1.25, 1.3], ramjet: [1.6, 1.8, 2.0] }[s.engine][g] * (s.loc === 'stack' ? 1.12 : packed ? 1.15 : pods ? 0.6 : 1) * (s.armour ? 1.06 : 1) * (aero && jet ? 0.9 : 1);
  const heat = made / (by(s, [0.8, 1.05, 1.4]) * (jet && tail ? { nose: 0.95, chin: 1.04, cheek: 1.08, dorsal: 0.92 }[s.intake] : 1) * (s.supercruise ? 1.12 : 1) * (s.stealth ? 0.92 : 1));
  const heatSeconds = heat > 1.02 ? Math.min(600, 18 / Math.pow(heat - 1, 1.1)) : Infinity;

  // ---- wings: strength, and the speed they can take
  const sweep = s.wing === 'swing' ? s.sweep : 0, strength = { straight: 3.2, biplane: 3.7, swept: 3.7, delta: 5.6, cropped: 5.6, forward: 3.4, swing: 4.3, diamond: 5.6, lambda: 5.2 }[s.wing] * by(s, [0.62, 0.85, 1.12]) * (aero ? 1.25 : 1) * (boom ? 1.5 : 1);
  const hung = wingKg / 1000 + (s.loc === 'wing' ? engine * 0.3 : 0), wing = (0.13 * mass + hung) / strength, gMax = by(s, [7, 8, 9]) + (aero ? 2 : 0), gLimit = Math.max(1.5, gMax * Math.min(1, 0.85 / wing));
  const wingV = s.wing === 'swing' ? lerp(1000, 2600, sweep) : { straight: 930, biplane: 560, swept: 1400, delta: 2700, cropped: 2600, forward: 1750, diamond: 2800, lambda: 2700 }[s.wing], bodyV = by(s, [980, 1800, 4000]), speedLimit = Math.min(wingV, bodyV);
  const cap = { prop: [520, 640, 760], turbofan: [880, 940, 990], turbojet: [1020, 1130, 1260], afterburner: [1750, 2050, 2350], vector: [2000, 2200, 2350], ramjet: [2900, 3300, 3700] }[s.engine][g], drag = s.stealth ? 0.4 * Math.sign(stores.length) : stores.reduce((n, k) => n + STORE_DRAG[k], 0);
  const engineSpeed = cap * by(s, [jet ? 0.84 : 1, 0.94, jet ? 1 : 0.86]) * (s.wing === 'biplane' ? 0.76 : s.wing === 'straight' && cap > 1100 ? 0.9 : 1) * (aero ? 0.9 : 1) * (pods ? (jet ? 0.92 : 1.02) : boom ? 1.04 : s.loc === 'pushpull' ? 1.14 : s.loc === 'stack' ? 1.04 : 1) * (s.supercruise ? 1.08 : 1) * (s.armour ? 0.96 : 1) * (1 - Math.min(0.42, drag * 0.0105)) * Math.min(1, 0.72 + tw * 0.36) / Math.max(1, Math.sqrt(air));
  const speed = Math.min(engineSpeed, speedLimit);

  // ---- balance
  const loc = { nose: -0.2, tail1: jet ? 0.32 : 0.26, tail2: 0.36, stack: 0.34, wing: s.body === 1 ? -0.16 : 0.18, dorsal: 0.25, boom: jet ? 0.32 : -0.2, pushpull: 0 }[s.loc];
  let b = by(s, [0.2, -0.3, -0.32]) + loc - (s.engine === 'prop' && (s.loc === 'nose' || boom || s.loc === 'pushpull') ? 0 : [0, 0.04, 0.12, 0.15][s.radar]) + { fwd: -0.08, mid: 0, aft: 0.1 }[s.seat] - (s.crew === 'two' ? 0.03 : 0) + { straight: 0, biplane: 0, swept: 0, delta: -0.05, cropped: 0, forward: 0.4, swing: 0.02 - sweep * 0.1, diamond: 0, lambda: 0.05 }[s.wing] + (s.canards ? 0.13 : 0) + (s.fins === 'tailless' ? 0.12 : s.fins === 'none' ? 0.34 : 0);
  if (b > 0 && s.crew === 'computer') b *= 0.45;
  const balance = Math.max(-1, Math.min(1, b)), off = Math.max(0, Math.abs(balance) - 0.25);

  // ---- electricity and fuel
  const supply = s.engine === 'prop' ? 1.3 * count : s.engine === 'ramjet' ? 1.8 * count : (3.6 + g * 0.35) * (two ? 1.2 : 1), need = [0, 0.4, 1.4, 2.5][s.radar] + (s.jammer ? 0.9 : 0) + (s.turret ? 0.7 : 0) + (s.crew === 'computer' ? 0.5 : 0), power = need / supply;
  const burn = { prop: 0.02, turbofan: 0.06, turbojet: 0.1, afterburner: 0.2, vector: 0.2, ramjet: 0.22 }[s.engine] * (s.supercruise ? 0.6 : 1), fuelMinutes = ((fuel + tanks * 0.75 * s.fuel) * 60) / (thrust * burn);

  // ---- handling
  const area = { straight: 22, biplane: 34, swept: 27, delta: 36, cropped: 36, forward: 29, swing: lerp(34, 26, sweep), diamond: 40, lambda: 46 }[s.wing] * by(s, [0.8, 0.9, 1]) * (aero ? 0.85 : 1);
  const turn = Math.min(34, (by(s, [4300, 4800, 5200]) / ((mass * 1000) / area)) * (0.72 + 0.4 * Math.min(1.3, tw)) * (s.canards ? 1.08 : 1) * (s.engine === 'vector' ? 1.2 : 1) * (s.fins === 'tailless' ? 0.94 : s.fins === 'none' ? 0.88 : 1) * (s.wing === 'forward' ? 1.12 : 1) * (aero ? 1.12 : 1) * Math.pow(gLimit / gMax, 0.6) * (1 - (balance < 0 ? 0.5 : 0.25) * off));
  const roll = { straight: 150, biplane: 210, swept: 220, delta: 270, cropped: 280, forward: 310, swing: lerp(160, 250, sweep), diamond: 235, lambda: 190 }[s.wing] * by(s, [0.8, 0.9, 1]) * (aero ? 1.3 : 1) * (1 - Math.min(0.4, load * 0.055)) * (s.fins === 'canted' || s.fins === 'twin' ? 1.04 : 1) * (s.loc === 'wing' ? 0.82 : boom ? 0.62 : 1);
  const slick = s.wing === 'lambda' ? 14 : s.wing === 'diamond' ? 11 : 0, outside = ext ?? points(s).reduce((n, p) => n + (p.out && s.pts?.[p.id] ? s.pts[p.id]![1] * p.n : 0), 0), seen = s.stealth
    ? Math.max(1, 14 - slick * 0.6 + ({ canted: 0, vtail: 0, tailless: 3, none: -4, single: 10, ttail: 12, twin: 10 } as Record<string, number>)[s.fins] + (s.canards ? 6 : 0) + (s.intake === 'chin' ? 4 : 0) + (s.wing === 'straight' || s.wing === 'forward' ? 8 : 0) + (outside ? 10 + outside * 5 : 0))
    : Math.min(100, by(s, [34, 42, 46]) + outside * 3.2 + (boom ? 16 : two ? 8 : 0) + (s.radar > 1 ? 6 : 0) + (s.wing === 'biplane' ? 10 : 0) - (s.jammer ? 8 : 0) - slick - (s.fins === 'none' ? 6 : 0));
  const climb = Math.max(2, 265 * Math.max(0.01, tw - 0.12) * (jet ? 1 : 0.5) * (speed < engineSpeed * 0.98 ? 0.9 : 1));

  // ---- warnings, worst first
  const strip = (wing = false, verb = 'Empty'): Fix | null => { const h = heaviest(s, wing); if (!h) return null; const [k, n] = h.l, less = n > 1; return { label: h.l[0] === 'tank' ? 'Drop the tanks' : less ? `Fewer ${h.p.name.toLowerCase().replace('under the', 'under')}` : `${verb} ${h.p.name.toLowerCase().replace(/^under/, 'space under')}`, patch: { pts: less ? { ...s.pts, [h.p.id]: [k, n - 1] } : Object.fromEntries(Object.entries(s.pts!).filter(([id]) => id !== h.p.id)) } }; };
  const W: Warn[] = [], next = s.body < 3 ? ({ label: `${BODY[s.body]} body`, patch: { body: (s.body + 1) as 2 | 3 } } as Fix) : null, fx = (...f: (Fix | null | false | undefined)[]) => f.filter(Boolean).slice(0, 3) as Fix[], mins = (x: number) => (x >= 90 ? `${Math.round(x / 60)} min` : `${Math.round(x / 5) * 5} s`);
  if (heat > 1.02) W.push({ id: 'heat', tab: 'engine', bad: heatSeconds < 100, title: `Overheats in ${mins(heatSeconds)}`, text: `At full throttle this engine makes ${Math.round((heat - 1) * 100)}% more heat than the ${BODY[s.body - 1]} body can shed. Ease off in time or it loses power, then catches fire.`, fixes: fx(next, s.intake !== 'cheek' && tail && { label: 'Cheek intakes', patch: { intake: 'cheek' } }, s.stage > 1 && { label: `Mk ${'I'.repeat(s.stage - 1)} engine`, patch: { stage: (s.stage - 1) as 1 | 2 } }) });
  if (wing > 0.85) W.push({ id: 'wing', tab: 'weapons', bad: wing > 1, title: wing > 1 ? 'Wings overloaded' : 'Wings near their limit', text: `Safe pull drops from ${gMax} g to ${gLimit.toFixed(1)} g. ${wing > 1 ? 'Pull harder than that and they fold.' : 'Drop some load before a hard turn.'}`, fixes: fx(strip(true), next, !['delta', 'cropped', 'diamond', 'lambda'].includes(s.wing) && { label: 'Delta wing', patch: { wing: 'delta' } }) });
  if (engineSpeed > speedLimit * 1.06) { const w = wingV <= bodyV; W.push({ id: 'shake', tab: 'aero', bad: engineSpeed > speedLimit * 1.5, title: `Shakes apart past ${Math.round(speedLimit / 10) * 10} km/h`, text: `The engine could reach ${Math.round(engineSpeed / 10) * 10} km/h, but the ${w ? (s.wing === 'swing' ? 'wings need sweeping back' : `${s.wing === 'forward' ? 'forward-swept' : s.wing} wings can't take it`) : `${BODY[s.body - 1]} body can't take it`}.`, fixes: fx(w ? (s.wing === 'swing' ? { label: 'Sweep back', patch: { sweep: 1 } } : { label: bodyV > 1500 ? 'Delta wing' : 'Swept wings', patch: { wing: bodyV > 1500 ? 'delta' : 'swept' } }) : next) }); }
  if (air > 1.03) W.push({ id: 'air', tab: 'aero', bad: air > 1.25, title: 'Engine is starved of air', text: `The ${s.intake} intake feeds ${Math.round(100 / air)}% of what the engine wants, so you lose the rest of the thrust and it can flame out in a hard pull.`, fixes: fx(s.intake !== 'cheek' && { label: 'Cheek intakes', patch: { intake: 'cheek' } }, packed && { label: 'One engine', patch: { loc: 'tail1' } }, next) });
  else if (tail && jet && s.intake === 'dorsal') W.push({ id: 'dorsal', tab: 'aero', bad: false, title: 'Intake blanks in hard pulls', text: 'The nose hides a dorsal intake when you pull hard, so thrust cuts out until you ease off.', fixes: fx({ label: 'Cheek intakes', patch: { intake: 'cheek' } }, { label: 'Chin intake', patch: { intake: 'chin' } }) });
  if (Math.abs(balance) > 0.25) W.push(balance > 0 ? { id: 'balance', tab: 'aero', bad: balance > 0.6, title: balance > 0.6 ? 'Badly tail-heavy' : 'Tail-heavy', text: 'Twitchy in pitch, and it swaps ends if you pull too hard at low speed.', fixes: fx(s.seat !== 'fwd' && { label: 'Seat forward', patch: { seat: 'fwd' } }, s.crew !== 'computer' && { label: 'Flight computer', patch: { crew: 'computer' } }, s.canards && { label: 'Remove canards', patch: { canards: false } }, next) } : { id: 'balance', tab: 'aero', bad: balance < -0.6, title: balance < -0.6 ? 'Badly nose-heavy' : 'Nose-heavy', text: 'Slow to lift its nose: longer take-offs and wider turns.', fixes: fx(!s.canards && { label: 'Add canards', patch: { canards: true } }, s.seat !== 'aft' && { label: 'Seat aft', patch: { seat: 'aft' } }, s.loc === 'nose' && { label: 'Pusher engine', patch: { loc: 'tail1' } }) });
  const out = { speed, climb, turn, roll, seen, spot: 20 * Math.pow(Math.min(100, seen) / 100, 0.75), mass, load, tw, heat, wing, air, power, balance, gLimit, gMax, engineSpeed, speedLimit, heatSeconds, fuelMinutes, thrust, area, burner: hotEnd && s.engine !== 'ramjet', ops: s.ops, dry: mass - fuel - tanks * 0.75 * s.fuel, fuelCap: fuelFull + tanks * 0.75, fuel: s.fuel, burnRate: (thrust * burn) / 60, hung, strength }, craft = craftFrom(out, !jet), run = flying ? 0 : takeoffRun(craft), long = s.ops === 'runway' && run > 1500, lim = launchMax(craft);
  if (lim && mass > lim.up) {
    const room = [0.75, 0.5, 0.25].find((f) => f < s.fuel && mass - (s.fuel - f) * (fuelFull + tanks * 0.75) <= lim.up), ship = s.ops === 'carrier';
    W.push({ id: 'launch', tab: 'ops', bad: true, title: ship ? 'Too heavy to launch' : 'Too heavy to lift off', text: `It weighs ${mass.toFixed(1)} t and ${ship ? 'the catapult can throw' : 'the engine can lift'} ${lim.up.toFixed(1)} t. ${room ? `Take off with ${Math.round(room * 100)}% fuel, then top up from the tanker.` : 'Take less fuel and fewer weapons, then top up from the tanker.'}`,
      fixes: fx(!!room && { label: `${Math.round(room * 100)}% fuel`, patch: { fuel: room } }, !room && s.fuel > 0.25 && { label: '25% fuel', patch: { fuel: 0.25 } }, strip(), s.armour && { label: 'Remove armour', patch: { armour: false } }, s.stage < 3 && !ship && { label: `Mk ${'I'.repeat(s.stage + 1)} engine`, patch: { stage: (s.stage + 1) as 2 | 3 } }) });
  }
  if (s.ops !== 'vertical' && (tw < (jet ? 0.22 : 0.2) || long)) W.push({ id: 'weak', tab: 'engine', bad: long || tw < 0.16, title: long ? 'Too heavy to take off' : tw < 0.16 ? 'Too heavy to climb' : 'Underpowered', text: long ? `It needs ${run < 5000 ? `${Math.round(run / 100) / 10} km of runway` : 'more runway than there is'}. The test field has 1.8 km.` : `${mass.toFixed(1)} t is a lot for this engine. Long take-off, slow climb, and it bleeds speed in every turn.`, fixes: fx(s.stage < 3 && { label: `Mk ${'I'.repeat(s.stage + 1)} engine`, patch: { stage: (s.stage + 1) as 2 | 3 } }, !two && { label: 'Second engine', patch: { loc: 'twin' as never } }, !jet && { label: 'Turbojet', patch: { engine: 'turbojet' } }, strip(), s.armour && { label: 'Remove armour', patch: { armour: false } }) });
  if (power > 1.03) W.push({ id: 'power', tab: 'radar', bad: power > 1.6, title: 'Not enough electricity', text: `${s.engine === 'ramjet' ? "A ramjet has no spinning shaft to drive a generator" : 'This engine drives a small generator'}, so radar and defences run at ${Math.round(100 / power)}%.`, fixes: fx(s.jammer && { label: 'Remove jammer', patch: { pts: swap(s.pts, 'jammer', null) } }, s.turret && { label: 'Remove turret', patch: { turret: false } }, s.radar > 1 && { label: 'Smaller radar', patch: { radar: (s.radar - 1) as 1 | 2 } }, !jet && { label: 'Turbojet', patch: { engine: 'turbojet' } }) });
  if (jet && fuelMinutes < 4.5) W.push({ id: 'fuel', tab: 'engine', bad: fuelMinutes < 2.5, title: `Dry in ${fuelMinutes < 2 ? 'under 2' : 'about ' + Math.round(fuelMinutes)} min`, text: `The ${BODY[s.body - 1]} body ${s.fuel < 1 ? 'is carrying' : 'only holds'} ${Math.round(fuel * 1000)} kg of fuel, and this engine drinks it at full throttle.${s.probe ? ' Meet the tanker early.' : ''}`, fixes: fx(!s.probe && { label: 'Refuelling probe', patch: { probe: true } }, s.fuel < 1 && s.ops === 'runway' && { label: 'Full fuel', patch: { fuel: 1 } }, !s.tanks && !aero && !s.stealth && { label: 'Drop tanks', patch: { tanks: true } }, next, hotEnd && !s.supercruise && s.body === 3 && { label: 'Supercruise', patch: { supercruise: true } }) });
  W.sort((a, c) => +c.bad - +a.bad);
  return { ...out, run, launchMax: lim?.up ?? 0, landMax: lim?.down ?? 0, warns: W };
}
