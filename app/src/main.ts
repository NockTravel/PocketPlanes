// Page wiring: fleet strip, upgrade zones, performance readout.
import '@fontsource/saira-stencil-one/latin-400.css';
import './fonts.css';
import { LIVERIES } from './materials';
import { normalise, type Modular, hanging } from './modular';
import { normaliseDelivery, type Delivery } from './delivery';
import { EXTRAS, NAMES, ONE, SHORT, WEAPONS, fits, hang, kgOn, points, swap, twin, type Slot, loadKg, maxLoad } from './points';
import { icon } from './icons';
import { STORE_KG, type StoreKey } from './parts';
import { change, storeNeeds, inTail, isJet, isTwin, layouts, missing, twinLayout } from './rules';
import { analyse, type Report, type Tab } from './systems';
import { BODIES, ENGINES, FINS, FLEET, INTAKES, INTAKE_NOTE, WINGS, deliveryStats, type Klass, type Spec } from './specs';
import { Viewer } from './viewer';
import { Cockpit } from './cockpit';
import { Room } from './room';
import { bank, bill, buy, buyPlane, career, knows, owns, partFor, price, total } from './career';
import type { Job } from './missions';
import { front } from './front';
import { HOME, pack, unpack } from './share';
import { wx } from './weather';
import type { Site } from './bases';
import { Sim, craftFrom, craftFromBomber, craftFromDelivery, craftFromPatrol, launchMax, takeoffRun } from './sim';
import { bases } from './bases';
import { GUNS, STRING, ghostly, bombs, bomberStats, normaliseBomber, type Bomber } from './bomber';
import { TORPS, normalisePatrol, patrolStats } from './patrol';
import { ground, height } from './land';
import type { Zone } from './parts';
import { TAIL_NOTE } from './tails';
import { SEEK, heatWord, plume, smokeWord } from './exhaust';
import { FT, far, feet, sound } from './units';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'pocket-planes-2';
const TABS: Record<'combat' | 'aerobatic' | 'delivery' | 'bomber' | 'patrol', [Tab, string][]> = {
  combat: [['engine', 'Engine'], ['aero', 'Shape'], ['weapons', 'Weapons'], ['defence', 'Defences'], ['radar', 'Radar'], ['special', 'Special'], ['ops', 'Take-off'], ['paint', 'Paint']],
  aerobatic: [['engine', 'Engine'], ['aero', 'Shape'], ['ops', 'Take-off'], ['show', 'Display kit'], ['special', 'Crew'], ['paint', 'Paint']],
  bomber: [['engine', 'Engines'], ['cargo', 'Bombs'], ['defence', 'Guns'], ['special', 'Escort'], ['ops', 'Take-off'], ['paint', 'Paint']],
  patrol: [['engine', 'Engines'], ['cargo', 'Mission kit'], ['defence', 'Defences'], ['special', 'Escort'], ['ops', 'Take-off'], ['paint', 'Paint']],
  delivery: [['engine', 'Engine'], ['cargo', 'Hold'], ['gear', 'Undercarriage'], ['paint', 'Paint']],
};
/** A plane of your own: which stock one it started from, and what you call it. Its parts are kept in `state.specs`. */
interface Own { id: string; base: string; name: string }
const state = { id: 'larrikin', tab: 'engine' as Tab, specs: {} as Record<string, Spec>, mine: [] as Own[] };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ id: state.id, specs: Object.fromEntries(state.mine.map((m) => [m.id, state.specs[m.id]])), mine: state.mine })); } catch { /* fine without it */ } };
const tabsOf = (p: { klass: Klass; spec: Spec }) => TABS[p.spec.kind === 'modular' ? (p.klass as 'combat' | 'aerobatic') : p.spec.kind];
const own = (id = state.id) => state.mine.find((m) => m.id === id);
const entry = (id: string) => { const m = own(id), p = FLEET.find((q) => q.id === (m?.base ?? id))!; return m ? { ...p, id, name: m.name, blurb: `Built on the ${p.name}` } : p; };
const preset = () => entry(state.id);
const stock = (id: string) => { const p = FLEET.find((q) => q.id === (own(id)?.base ?? id))!; return maxed && !career.on ? top(p.spec) : p.spec; };
/** In a career you only fly what you have bought. Planes of your own count if you own the stock one they came from. */
const mineToFly = (id: string) => owns(own(id)?.base ?? id);
/** Puts a new plane of your own in the hangar, named after the one it came from. */
function adopt(base: string, spec: Spec, name = `My ${FLEET.find((p) => p.id === base)!.name}`) {
  let n = 1, k = name; while (state.mine.some((m) => m.name === k)) k = `${name} ${++n}`;
  let i = 1; while (state.mine.some((m) => m.id === 'own' + i)) i++; const m = { id: 'own' + i, base, name: k }; state.mine.unshift(m); state.specs[m.id] = spec; return m;
}
/** Testing switch: planes you haven't changed arrive fully upgraded. The engine, wings and paint that make each one itself stay put. */
let maxed = true; try { maxed = localStorage.getItem(KEY + '-max') !== 'no'; } catch { /* on by default */ }
function top(s: Spec): Spec {
  if (s.kind === 'delivery') return { ...s, engine: 3, hold: 3, winglets: true };
  if (s.kind === 'bomber') return { ...s, engine: s.frame === 'fortress' || s.frame === 'strato' ? 2 : 3, bay: 3, guns: GUNS[s.frame], flares: true }; // the two old ones keep the engines they are known for
  if (s.kind === 'patrol') return { ...s, engine: s.role === 'cargo' || s.role === 'radar' ? 2 : 3, kit: 3, probe: s.frame === 'deck', flares: true, jammer: true };
  if (s.role === 'aerobatic') return { ...s, stage: 3, probe: true };
  if (s.classic) return { ...s, flares: true, crew: s.crew === 'solo' && s.body > 1 ? 'computer' : s.crew };
  const m: Modular = { ...normalise(s), stage: 3, radar: s.engine === 'prop' ? 2 : 3, crew: s.crew === 'two' ? 'two' : 'computer', flares: true, turret: s.engine !== 'prop' && s.engine !== 'ramjet', probe: true, mates: s.mates }; if (m.engine === 'vector' && m.crew === 'computer') m.agile = true; return m;
}
try { // builds saved before max level existed are brought up to it once
  const now = localStorage.getItem(KEY), s = JSON.parse(now ?? localStorage.getItem('pocket-planes-1') ?? '{}');
  if (Array.isArray(s.mine)) for (const m of s.mine as Own[]) { const p = FLEET.find((q) => q.id === m.base), q = s.specs?.[m.id]; if (p && q?.kind === p.spec.kind) { state.mine.push({ id: String(m.id), base: m.base, name: String(m.name).slice(0, 24) }); state.specs[m.id] = { ...p.spec, ...q } as Spec; } }
  else for (const p of FLEET.slice().reverse()) if (s.specs?.[p.id]?.kind === p.spec.kind) { const q = { ...p.spec, ...s.specs[p.id] } as Spec, m = adopt(p.id, now || !maxed ? q : top(q)); if (s.id === p.id) s.id = m.id; } // changes used to be kept on the stock plane itself
  if (own(s.id) || FLEET.some((p) => p.id === s.id)) state.id = s.id;
} catch { /* storage may be blocked */ }
const spec = (): Spec => state.specs[state.id] ?? stock(state.id);

let view: Viewer;
const wait = (p: number, t?: string) => { $('wait').style.setProperty('--p', p + '%'); if (t) $('waitText').textContent = t; return new Promise((r) => setTimeout(r, 16)); };

// ---------------------------------------------------------------- option widgets
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const chips = (k: string, cur: unknown, list: [unknown, string, string?][]) => `<div class="ch">${list.map(([v, n, off]) => `<button data-k="${k}" data-v="${esc(JSON.stringify(v))}" aria-pressed="${v === cur}" ${off ? `disabled title="${esc(off)}"` : ''}>${n}</button>`).join('')}</div>`;
const flag = (s: any, list: [string, string][]) => `<div class="ch">${list.map(([k, n]) => { const l = !s[k] && lockText(s, k, true); return `<button data-k="${k}" data-v="${!s[k]}" aria-pressed="${!!s[k]}" ${l ? `class="lock" title="Needs ${esc(l)}"` : ''}>${n}</button>`; }).join('')}</div>`;
/** What an option still needs, in words. Empty when it fits now. */
const lockText = (s: any, k: string, v: unknown) => (s.kind === 'modular' ? missing(s, k as keyof Modular, v).map((n) => n.say).join(' and ') : '');
/** Chips for the modular plane: locked ones stay tappable and bring what they need. */
const pick1 = (s: Modular, k: keyof Modular, list: [unknown, string][]) => `<div class="ch">${list.map(([v, n]) => { const l = v !== s[k] && lockText(s, k, v); return `<button data-k="${k}" data-v="${esc(JSON.stringify(v))}" aria-pressed="${v === s[k]}" ${l ? `class="lock" title="Needs ${esc(l)}"` : ''}>${n}</button>`; }).join('')}</div>`;
const needs = (s: Modular, k: keyof Modular, list: [unknown, string][]) => list.map(([v, n]) => { const l = v !== s[k] && lockText(s, k, v); return l ? `${n} needs ${l}.` : ''; }).filter(Boolean).join(' ');
const grp = (t: string, b: string, note = '') => `<div class="grp"><h2>${t}</h2>${b}${note ? `<p>${note}</p>` : ''}</div>`;
const count = (k: string, v: number, min: number, max: number) => `<div class="step"><button data-k="${k}" data-v="${Math.max(min, v - 2)}" aria-label="Fewer">&minus;</button><output>${v}</output><button data-k="${k}" data-v="${Math.min(max, v + 2)}" aria-label="More">+</button></div>`;
const MK: [number, string][] = [[1, 'Mk I'], [2, 'Mk II'], [3, 'Mk III']];
const paints = (s: Spec) => grp('Paint', `<div class="paint">${Object.entries(LIVERIES).map(([k, l]) => `<button data-k="livery" data-v="&quot;${k}&quot;" aria-pressed="${s.livery === k}"><span class="sw">${l.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${l.name}</button>`).join('')}</div>`);

const LAYOUT: Record<string, string> = { tail1: 'Sits behind the pilot.', tail2: 'Set closer or wider apart to suit the body and wing.', apart: 'Each engine has its own duct under the wing root, with a tunnel between them that takes a big store. Wide and roomy. Its intakes come with it.', stack: 'One above the other: slim from the front, tall from the side, and hot.', wing: 'Runs cool and leaves the nose free, but rolls slower.', dorsal: 'High and clear of the dirt. Good for rough strips.', boom: 'Two bodies share a centre wing. Carries a lot, rolls slowly. One bubble for a pilot on their own. With a RIO there is one on each body.', pushpull: 'One pulls, one pushes. Two engines with the drag of one.' };
/** Where it can go today: how much room it needs against how much there is. */
const sites = (s: Spec) => { const c = s.kind === 'modular' ? report && craftFrom(report, normalise(s).engine === 'prop') : s.kind === 'bomber' ? craftFromBomber(s) : s.kind === 'patrol' ? craftFromPatrol(s) : craftFromDelivery(s), L = c ? bases(s, c) : []; return L.length > 1 ? grp('Where it can go', `<div class="sites">${L.map((b) => `<div class="${b.ok ? '' : 'no'}"><b>${b.name}</b>${b.need ? `<div class="t"><i style="width:${Math.min(100, (b.need / b.have) * 100)}%"></i></div><em>${b.need < 5000 ? feet(b.need) : 'over 16,000'} of ${feet(b.have, 100)} ft</em>` : `<span></span><em>${b.ok ? (b.id === 'ship' && s.kind === 'modular' && s.ops === 'carrier' ? 'catapult and wires' : b.id === 'road' ? 'short run' : 'ready') : b.why}</em>`}</div>`).join('')}</div>`) : ''; };
/** What the engine gives away: its smoke, and how far off a heat-seeker can lock on. */
const trail = (s: Spec) => { const p = plume(s), m = (n: string, v: number, w: string) => `<div class="s"><span>${n}</span><div class="t"><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></div><em>${w}</em></div>`; return grp('What gives it away', `<div class="sites">${m('Smoke', p.smoke, smokeWord(p))}${m('Heat', p.lit / 2.1, heatWord(p.lit))}</div>`, `${p.smoke > 0.28 ? `The trail shows you up from ${far(p.smoke * 7000)} away${p.clears ? ', but the afterburner burns most of it up' : ''}. ` : ''}Heat-seekers lock on from ${far(SEEK * Math.min(1.7, p.lit))}${p.lit > p.heat * 1.1 ? ` on afterburner, ${far(SEEK * p.heat)} without` : ''}. Throttling back helps shake them.`); };
function options(raw: Spec, tab: Tab): string {
  if (tab === 'paint') { const m = own(); return paints(raw) + (m ? grp('This plane', `<input id="nm" type="text" maxlength="24" value="${esc(m.name)}" aria-label="Name" autocomplete="off" spellcheck="false" enterkeyhint="done"><div class="ch"><button data-do="share">Send a link</button><button data-do="copy">Make a copy</button><button class="rs">Reset</button><button data-do="scrap">Delete</button></div>`, `Reset puts it back to a stock ${entry(m.base).name}.`) : grp('This plane', `<div class="ch"><button data-do="copy">Make it my own</button><button data-do="share">Send a link</button></div>`, 'Change anything on a stock plane and your version is saved under My planes. The stock one stays as it is.')); }
  if (raw.kind === 'delivery') {
    const s = normaliseDelivery(raw), big = s.frame === 'hauler' || s.frame === 'freighter';
    if (tab === 'engine') { const t = { hopper: ['Flat six, wooden prop', 'Tuned six, three blades', 'Turboprop, five blades'], courier: ['Three-blade turboprops', 'Four-blade turboprops', 'Six-blade scimitars'], hauler: ['Three-blade turboprops', 'Four-blade turboprops', 'Six-blade scimitars'], freighter: ['Small turbofans', 'Bigger fans', 'High bypass with chevrons'] }[s.frame]; return grp('Engine stage', chips('engine', s.engine, MK), t[s.engine - 1]) + grp('Wingtips', flag(s, [['winglets', 'Winglets']]), 'Adds range.') + trail(raw); }
    if (tab === 'cargo') return grp('Hold size', chips('hold', s.hold, [[1, 'Standard'], [2, big ? 'Upper hold' : 'Belly pod'], [3, 'Stretched, both']]), 'A bigger hold carries more but costs speed and runway.');
    return grp('Undercarriage', chips('gear', s.gear, [['wheels', 'Wheels'], ['tundra', 'Tundra tyres', s.frame === 'freighter' ? 'Too heavy for tundra tyres' : ''], ['floats', 'Floats', big ? 'Small planes only' : ''], ['skis', 'Skis', big ? 'Small planes only' : '']]), big ? 'Floats and skis only fit the two smaller planes.' : 'Tundra tyres take off shorter. Floats open water stops.') + sites(s);
  }
  if (raw.kind === 'patrol') {
    const s = normalisePatrol(raw), a = patrolStats(s), deck = s.frame === 'deck', c = craftFromPatrol(s), up = launchMax(c), t = a.empty + a.fuel + a.load;
    if (tab === 'engine') return grp('Engine stage', chips('engine', s.engine, MK), { deck: ['Two turboprops, four blades', 'Two turboprops, eight swept blades', 'Two quiet fans: faster, and nothing turning in front of the wing'], needle: ['Two huge afterburners behind spikes. Past Mach 3 up high', 'Ramjets take over as it gets faster. Past Mach 4', 'Scramjets. Mach 6, and nothing they have can catch it'], soar: ['One turbojet', 'Newer core, more thrust', 'Biggest engine, best climb'] }[s.frame][s.engine - 1]) + trail(raw);
    if (tab === 'cargo') return (deck ? grp('Fitted out for', chips('role', s.role, [['cargo', 'Cargo'], ['radar', 'Radar plane'], ['sub', 'Sub hunter']]), { cargo: 'Carries stores and mail out to the ship.', radar: 'The turning dish sees planes and ground targets all round, far past what a fighter can.', sub: 'Drop sonar buoys on the sea, listen for a submarine, then drop a torpedo on it.', camera: '' }[s.role]) : '')
      + grp(s.role === 'sub' ? 'Torpedoes and buoys' : s.role === 'radar' ? 'Dish' : s.role === 'camera' ? 'Cameras' : 'Hold', chips('kit', s.kit, s.role === 'sub' ? [[1, '2 torpedoes'], [2, '4'], [3, '6']] : s.role === 'cargo' ? [[1, 'Standard'], [2, 'Belly pannier'], [3, 'Long pannier']] : [[1, 'Small'], [2, 'Medium'], [3, 'Large']]), s.role === 'camera' ? `Takes pictures of ground targets up to ${far(a.see * 1000)} away. What you find stays on your map.` : s.role === 'radar' ? `Sees ${far(a.see * 1000)}.` : s.role === 'sub' ? 'More torpedoes also means more buoys.' : `${fmt(a.load, 1)} t of cargo.`);
    if (tab === 'defence') return grp('Defences', flag(s, [['flares', 'Flares and chaff'], ['jammer', 'Jammer']]), 'No guns here. Flares and chaff go by themselves when a missile gets close. A jammer makes you harder to see.');
    if (tab === 'special') return grp('Flies with you', chips('mates', s.mates, [['none', 'Nobody'], ['wingman', 'Escort fighter'], ['ai', 'AI wingmen'], ...(deck ? [['fleet', 'Fleet command'] as [string, string]] : [])]), s.mates === 'fleet' ? 'Two fighters and four drones you call in all at once. 90 seconds here, then 90 before they can come back.' : s.mates === 'ai' ? 'Three drones you call in. 75 seconds here, then 60 before they can come back.' : s.mates === 'wingman' ? 'One good fighter pilot beside you the whole flight.' : 'On your own. Quiet, and easy to miss.') + (deck ? grp('Air refuelling', flag(s, [['probe', 'Refuelling probe']]), 'Lets you call a tanker while flying.') : '');
    return (deck ? grp('Built for', chips('ops', s.ops, [['runway', 'Runway'], ['carrier', 'Carrier']]), s.ops === 'carrier' ? 'Adds a hook, a launch bar and folding wings.' : 'Lighter, with no hook or folding wings.') : '') + grp('Fuel at take-off', chips('fuel', s.fuel, [[0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [1, 'Full']]), up ? `${fmt(t, 1)} t. The catapult can throw ${fmt(up.up, 1)} t, and the wires can stop ${fmt(up.down, 1)} t.` : `Takes off in ${feet(takeoffRun(c))} ft.`) + sites(s);
  }
  if (raw.kind === 'bomber') {
    const s = normaliseBomber(raw), n = bombs(s), run = takeoffRun(craftFromBomber(s)), str = STRING[s.frame];
    if (tab === 'engine') return grp('Engine stage', chips('engine', s.engine, MK), { fortress: ['Four radials, three blades', 'Four turbocharged radials, four blades', 'Four turboprops, six swept blades'], strato: ['Four turbojets', 'Eight turbojets in pairs', 'Four big fans'], dart: ['Four afterburners, two to a side', 'Hotter core, wider throat', 'Most thrust, full petals'], facet: ['Two quiet turbofans behind grilles', 'Finer grilles, longer heat shelf', 'Finest grilles, most thrust'], wing: ['Four buried turbofans', 'Ceramic exhaust shelves', 'Wider shelves, most thrust'] }[s.frame][s.engine - 1]) + trail(raw);
    if (tab === 'cargo') return grp('Bomb bay', chips('bay', s.bay, [[1, `Short, ${bombs({ ...s, bay: 1 })}`], [2, `Long, ${bombs({ ...s, bay: 2 })}`], [3, `Full, ${bombs({ ...s, bay: 3 })}`]]), 'More bombs are heavier: a longer take-off and a slower climb until they are gone.')
      + grp('What it carries', chips('load', s.load, [['iron', 'Iron bombs'], ['guided', 'Laser bombs'], ['glide', 'Glide bombs']]), s.load === 'iron' ? `Dropped ${str} at a time in a line. Pick a target, fly down the line, and the bomb aimer lets them go.` : s.load === 'guided' ? 'One at a time. The aim pod has to keep the laser on the target until each one hits.' : 'One at a time, from further off. They find their own way, with a smaller bang.')
      + grp('Aiming', flag(s, [['pod', 'Aim pod']]), s.load === 'guided' ? 'Laser bombs need it. Taking it off swaps them for iron bombs.' : 'Only laser bombs use it.');
    if (tab === 'defence') return grp('Gun turrets', GUNS[s.frame] ? chips('guns', s.guns, s.frame === 'fortress' ? [[0, 'None'], [1, 'Top and tail'], [2, 'All round']] : [[0, 'None'], [1, 'Tail guns']]) : '', GUNS[s.frame] ? 'The gunners pick their own targets and shoot at anyone who comes close.' : ghostly(s) ? 'No guns on this one. It stays hidden instead: hard to spot until the bay doors open.' : 'No guns on this one. It outruns trouble instead.') + grp('Against missiles', flag(s, [['flares', 'Flares and chaff']]), 'They go by themselves when a missile gets close.');
    if (tab === 'special') return grp('Flies with you', chips('mates', s.mates, [['none', 'Nobody'], ['wingman', 'Escort fighter'], ['ai', 'AI wingmen'], ['fleet', 'Fleet command']]), s.mates === 'fleet' ? `Two ${ghostly(s) ? 'stealth fighters and four stealth' : 'fighters and four'} drones you call in all at once. They go after planes and ground targets together. 90 seconds here, then 90 before they can come back.` : s.mates === 'ai' ? 'Three drones you call in. 75 seconds here, then 60 before they can come back.' : s.mates === 'wingman' ? 'One good fighter pilot beside you the whole flight.' : 'On your own.');
    return grp('Fuel at take-off', chips('fuel', s.fuel, [[0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [1, 'Full']]), `Takes off in ${feet(run)} ft with ${n} bombs. Too big and heavy for roads, dirt or ships, so it needs the runway.`);
  }
  const s = normalise(raw), jet = s.engine !== 'prop', aero = s.role === 'aerobatic', inside = jet && inTail(s);
  if (tab === 'engine') {
    const e = ENGINES.find((q) => q.id === s.engine)!, kn = [14, 38, 46, 70, 84, 100];
    return grp('Engine', `<div class="lad">${ENGINES.map((q, i) => { const l = q.id !== s.engine && lockText(s, 'engine', q.id); return `<button data-k="engine" data-v="&quot;${q.id}&quot;" aria-pressed="${q.id === s.engine}" ${l ? `class="lock" title="Needs ${l}"` : ''}>${q.name}<span class="bar" style="--w:${kn[i]}"></span></button>`; }).join('')}</div>`, needs(s, 'engine', [['vector', 'Vectoring']]))
      + grp('Stage', chips('stage', s.stage, MK), !jet && s.body === 3 ? ['Turboprop, five swept blades', 'Bigger turboprop, seven swept blades', 'Contra-rotating turboprop'][s.stage - 1] : e.stages[s.stage - 1]) + grp('How many', `<div class="ch"><button data-k="twin" data-v="false" aria-pressed="${!isTwin(s)}">One</button><button data-k="twin" data-v="true" aria-pressed="${isTwin(s)}">Two</button></div>`, isTwin(s) ? 'More thrust and a spare if one is hit, but heavier, thirstier and easier to see.' : '')
      + grp('Layout', chips('loc', s.loc, layouts(s)), LAYOUT[s.loc] ?? '')
      + (s.engine === 'prop' && s.loc === 'nose' && s.body < 3 && s.stage === 1 ? grp('Radiator', chips('scoop', s.scoop ?? 'chin', [['chin', 'Under the nose'], ['belly', 'Under the belly'], ['wings', 'Under the wings']])) : '')
      + grp('Intake position', pick1(inside ? s : { ...s, intake: '' as never }, 'intake', INTAKES), inside ? INTAKE_NOTE[s.intake] : 'Intakes only matter with a jet inside the tail. Picking one fits that too.') + trail(raw);
  }
  if (tab === 'aero') return grp('Body', chips('body', s.body, BODIES.map(([v, n]) => [v, n])), BODIES[s.body - 1][2] + ' Every engine, wing and weapon fits every body.')
    + grp('Wings', chips('wing', s.wing, WINGS)) + (s.wing === 'swing' ? grp('Wing sweep', `<input id="sweep" type="range" min="0" max="1" step="0.01" value="${s.sweep}" aria-label="Wing sweep" style="width:100%">`, 'Forward turns tighter. Back goes faster. In flight they move by themselves: back as you speed up, forward when you pull hard. They spread for take-off and landing, so the deck limits are worked out spread.' + (s.stealth ? ' With stealth the shoulders get straight edges, but a swing wing still shows more than a fixed one, and far more spread than swept.' : '')) : '')
    + grp('Tail fins', pick1(s, 'fins', FINS) + `<div class="row">${flag(s, [['canards', 'Canards'], ['ventral', 'Belly strakes']])}</div>`, [TAIL_NOTE[s.fins], s.canards ? 'Canards sharpen the nose.' : '', s.ventral ? 'Belly strakes steady it.' : '', needs(s, 'fins', FINS)].filter(Boolean).join(' '))
    + grp('Canopy', chips('canopy', s.canopy ?? (s.body === 1 && !aero ? 'framed' : 'bubble'), [['bubble', 'Bubble'], ['framed', 'Framed'], ['spine', 'Raised spine']]), s.canopy === 'spine' ? 'A ridge runs from behind the seat to the fin. It looks fast and blocks the view behind.' : '')
    + grp('Pilot seat', chips('seat', s.seat, [['fwd', 'Forward'], ['mid', 'Middle'], ['aft', 'Aft']]), 'Moves the balance forward or back.');
  if (tab === 'weapons') {
    // the plane stands head-on above with its pylons numbered. Pick one there, then tap what to hang on it
    const P = points(s); if (!P.some((p) => p.id === sta)) sta = (P.find((p) => s.pts![p.id]) ?? P[0]).id;
    const p = P.find((q) => q.id === sta)!, l = s.pts![p.id], kg = kgOn(l), W = report?.warns ?? [], heavy = W.find((w) => w.bad && (w.id === 'launch' || w.id === 'wing')), tipped = report && W.some((w) => w.id === 'lean'), hung = P.some((q) => q.out && s.pts![q.id]), says = heavy ? (heavy.id === 'launch' ? 'too heavy' : 'overloaded') : s.stealth && hung ? 'easy to spot' : tipped ? (report!.lean > 0 ? 'left heavy' : 'right heavy') : 'total', two = s.crew !== 'solo';
    const tile = (k: StoreKey) => {
      const most = fits(p, k), n = l?.[0] === k ? l[1] : 0, lack = n || !most ? [] : storeNeeds(s, k);
      return `<button data-arm="${k}" aria-pressed="${n > 0}" aria-label="${NAMES[k]}${most ? `, ${n} of ${most}` : ', does not fit here'}" ${most ? '' : 'disabled'} class="${lack.length ? 'lock' : ''}" ${lack.length ? `title="Needs ${esc(lack[0].say)}"` : ''}>${icon(k, true)}<span>${SHORT[k]}</span><i>${range(most).map((i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</i></button>`;
    };
    const pack = (t: string, pts: Modular['pts']) => `<button data-k="pts" data-v="${esc(JSON.stringify(pts))}">${t}</button>`, G = ['none', 'mg', 'cannon', 'rotary'] as const, gun = { none: 'None', mg: 'Twin', cannon: 'Cannon', rotary: 'Rotary' };
    return `<div class="grp"><div class="inf"><div><b>${p.name}</b><span>${fmt(kg)} of ${fmt(p.limit)} kg</span><i style="--w:${Math.round((kg / p.limit) * 100)}%"></i></div><div class="${heavy ? 'bad' : says === 'total' ? '' : 'warn'}"><b>${fmt(loadKg(s.pts) / 1000, 1)} of ${fmt(maxLoad(s) / 1000, 1)} t</b><span>${says === 'total' ? 'carried' : says}</span></div></div>`
      + `<div class="arm">${WEAPONS.concat(EXTRAS).map(tile).join('')}<button data-arm="" aria-pressed="${!l}"><span>Empty</span></button></div>`
      + `<div class="fit"><button data-k="gun" data-v="&quot;${G[(G.indexOf(s.gun) + 1) % 4]}&quot;" aria-label="Guns: ${gun[s.gun]}. Tap to change"><small>Guns</small>${gun[s.gun]}</button><button data-mirror aria-pressed="${mirror}" aria-label="Mirror: load both sides the same">Mirror</button>${pack('Air to air', hang(s, s.body === 1 ? [['heat', 2], ['tank', 1]] : [['tank', 1], ['heat', 2], [s.radar ? 'radar' : 'heat', 4]]))}${pack('Ground', hang(s, s.body === 1 ? [['iron', 1], ['rockets', 4]] : s.stealth ? [['heat', 2], ['glide', 4]] : [['pod', 1], ['heat', 2], ['guided', 4], ['rockets', 2]]))}${s.body > 1 ? pack('Ships', hang(s, [['heat', 2], ['ship', 4]])) : pack('Ships', hang(s, [['torp', 2]]))}${pack('Clear', {})}</div>` + '</div>';
  }
  if (tab === 'defence') return grp('Defences', flag(s, [['armour', 'Armour plate'], ['flares', 'Flares and chaff'], ['turret', 'Laser turret']]), 'Armour is heavy and traps heat. The laser turret needs electricity. Jammer pods go on a hardpoint, under Weapons.');
  if (tab === 'radar') return grp('Radar', chips('radar', s.radar, [[0, 'None'], [1, 'Ranging dish'], [2, 'Flat plate'], [3, 'Electronic array']]), (s.loc === 'nose' ? 'With a prop in the nose, the radar rides in a wing pod.' : s.intake === 'nose' && (s.loc === 'tail1' || s.loc === 'tail2') ? 'With a nose intake, the radar sits in the centre cone.' : 'Better radar needs a bigger nose. Take the plane apart to see the antenna.') + ' It sets how far you can see targets: 4, 6 or 11 nm. Bigger radars need more electricity.') + (s.stage > 1 ? grp('Sensors', chips('sensor', s.sensor ?? 'none', [['none', 'None'], ['camera', 'Long-range camera'], ['irst', 'Infrared search'], ['both', 'Both']]) + chips('link', !!s.link, [[false, 'No datalink'], [true, 'Datalink']]), `The camera picks out planes and ground targets far ahead in a narrow cone, ${s.stage > 2 ? 11 : 8} nm, in daylight. Infrared search follows hot planes without the radar, ${s.stage > 2 ? 8 : 5} nm, night or day, and lets heat missiles lock further out. ${s.stealth ? 'On a stealth jet they share one faceted window under the nose. ' : ''}The datalink shows everything your radar plane sees. In flight, hold the radar screen to turn the radar off: you are noticed later, but you only see what the sensors and the datalink show.`) : '');
  if (tab === 'ops') {
    const os: [unknown, string][] = [['runway', 'Runway'], ['rough', 'Short strips'], ['carrier', 'Carrier'], ['vertical', 'Vertical']], r = report, up = r?.launchMax ?? 0, over = r ? r.mass / Math.max(up, 0.1) : 0;
    return grp('Built for', pick1(s, 'ops', os), [needs(s, 'ops', os), s.ops === 'carrier' ? 'Adds a hook, a launch bar, tougher wheels and folding wings. The catapult throws you off the bow and wires stop you. The strong wheels can take a road too.' : s.ops === 'vertical' ? 'Adds a lift fan and a nozzle that swings down. They are heavy and take up fuel space. Flies from a pad, the forward base or the ship, straight up or with a short run, and from roads.' : s.ops === 'rough' ? 'Adds fat tyres, stronger legs, a mudguard, bigger flaps and reverse thrust. Off the ground in less room, and it stops in less. Flies from roads and dirt strips as well as the runway.' : 'Plenty of room to take off heavy.' + (s.body === 1 && !jet ? ' Warbirds are happy on roads and dirt as they are.' : '')].filter(Boolean).join(' ')) + sites(s)
      + (up && r && (s.ops === 'carrier' || s.ops === 'vertical') ? `<div class="grp lim ${over > 1 && !(r.mass <= r.dashMax) ? 'bad' : over > 0.93 ? 'warn' : ''}"><h2>Launch weight</h2><div class="t"><i style="width:${Math.min(100, over * 80)}%"></i><s></s></div><p>${fmt(r.mass, 1)} t of ${fmt(up, 1)} t${s.ops === 'vertical' ? ` straight up, or ${fmt(r.dashMax, 1)} t with a short run` : ''}. ${s.ops === 'carrier' ? 'Landing' : 'Setting down'} needs ${fmt(r.landMax, 1)} t or less.</p></div>` : '')
      + grp('Fuel at take-off', chips('fuel', s.fuel, [[0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [1, 'Full']]), s.ops === 'runway' || s.ops === 'rough' ? 'Less fuel is lighter, but you run dry sooner.' : 'Leave light, then top up in the air, where the weight matters less.')
      + grp('Air refuelling', flag(s, [['probe', 'Refuelling probe']]), s.body === 3 && s.engine !== 'prop' ? 'Lets you call a tanker while flying. It folds away behind a door until you are near the hose.' : 'Lets you call a tanker while flying.');
  }
  if (tab === 'show') return grp('Display kit', flag(s, [['smoke', 'Smoke pods']]), 'Press Engine to see the smoke.');
  return grp('Second seat', chips('crew', s.crew, [['solo', 'Pilot only'], ['two', aero ? 'Passenger' : 'RIO / WSO'], ['computer', 'Flight computer']]) + (s.crew === 'two' && s.body > 1 && s.loc !== 'boom' ? chips('abreast', !!s.abreast, [[false, 'One behind the other'], [true, 'Side by side']]) : ''), s.crew === 'computer' ? 'Tames a tail-heavy or forward-swept plane, drops iron bombs for you and follows 4 targets at once.' : s.crew === 'two' ? (aero ? 'Along for the ride.' : 'Follows 6 targets at once, watches behind you, calls them out and drops iron bombs for you. Heavier than the computer.' + (s.abreast ? ' Side by side, like the F-111 and Su-34: a broad nose and one wide canopy. The two of you work together easily, but it is a little slower and heavier, rolls a touch slower, and your RIO sees less of what is behind.' : '')) : 'On your own you follow one target at a time and time your own bomb drops.')
    + (aero ? '' : grp('Flies with you', pick1(s, 'mates', [['none', 'Nobody'], ['wingman', 'Wingman'], ['ai', 'AI wingmen']]), [needs(s, 'mates', [['ai', 'AI wingmen']]), s.mates === 'ai' ? 'Three drones you call in with their own button. They miss more and stay 75 seconds, then need 60 before they come back. But they split up and hit three targets at once.' : s.mates === 'wingman' ? 'One good pilot in a plane like yours, beside you the whole flight. Rarely misses, but goes after one target at a time.' : 'On your own.'].filter(Boolean).join(' ')))
    + grp('Handling', flag(s, aero ? [['agile', 'Super-manoeuvring']] : [['agile', 'Super-manoeuvring'], ['low', 'Low-level kit']]), [needs(s, 'agile', [[true, 'Super-manoeuvring']]), aero ? '' : needs(s, 'low', [[true, 'The low-level kit']]), s.agile ? 'Below 380 kt, pull right back and the nose swings round on the nozzles, well ahead of where it is going. It costs a lot of speed.' : '', s.low ? 'Below 1,300 ft, let go of the stick and it hugs the ground by itself, about 100 ft up. Harder to spot there, but low flying drinks fuel, most of all on afterburner.' : ''].filter(Boolean).join(' '))
    + (aero ? '' : grp('Airframe', flag(s, [['stealth', 'Stealth'], ['supercruise', 'Supercruise']]), [needs(s, 'stealth', [[true, 'Stealth']]), needs(s, 'supercruise', [[true, 'Supercruise']])].filter(Boolean).join(' ') || 'Stealth moves weapons inside. Supercruise burns less fuel at speed.'));
}

const more = () => `<button id="more" aria-expanded="${$('stats').classList.contains('open')}">${$('stats').classList.contains('open') ? 'Less' : 'Stats'}</button>`;
const fmt = (n: number, d = 0) => n.toLocaleString('en-AU', { maximumFractionDigits: d, minimumFractionDigits: d });
let report: Report | null = null;
const row = (n: string, v: number, clean: number, max: number, u: string, d = 0) => `<div class="s"><span>${n}</span><div class="t"><u style="width:${Math.min(100, (Math.max(v, clean) / max) * 100)}%"></u><i style="width:${Math.min(100, (Math.min(v, clean) / max) * 100)}%"></i></div><em>${fmt(v, d)} ${u}</em></div>`;
const FPM = FT * 60;
/** Top speed in knots, with the Mach number once it's worth knowing. */
const fast = (v: number, clean: number, max: number) => { const m = v / 3.6 / sound(9000); return row('Top speed', v / 1.852, clean / 1.852, max / 1.852, m > 0.95 ? `kt, M ${m.toFixed(1)}` : 'kt'); };
function stats() {
  const s = spec(), ac = view.ac!;
  if (s.kind === 'delivery') {
    const a = deliveryStats(s); report = null; view.strain = { droop: 0, hot: 0 };
    $('stats').innerHTML = `<div class="w"><b>${fmt(a.payload, 1)} t cargo</b><span>${fmt(a.empty + a.load, 1)} t at take-off</span></div>${more()}` + fast(a.speed, a.speed, 1000) + row('Range', a.range / 1.852, a.range / 1.852, 4900, 'nm') + row('Climb', a.climb * FPM, a.climb * FPM, 20 * FPM, 'ft/min') + row('Take-off', a.run * FT, a.run * FT, 2200 * FT, 'ft');
    return;
  }
  if (s.kind === 'patrol') {
    const a = patrolStats(s), c = craftFromPatrol(s); report = null; view.strain = { droop: s.frame === 'soar' ? 0.6 : 0.1, hot: 0 };
    $('stats').innerHTML = `<div class="w"><b>${s.role === 'sub' ? `${TORPS[s.kit - 1]} torpedoes` : s.role === 'cargo' ? `${fmt(a.load, 1)} t cargo` : `Sees ${far(a.see * 1000)}`}</b><span>${fmt(a.empty + a.fuel + a.load, 1)} t at take-off</span></div>${more()}` + fast(a.speed, a.speed, 6500) + row('Climb', a.climb * FPM, a.climb * FPM, 250 * FPM, 'ft/min') + row('Fuel lasts', a.minutes, a.minutes, 60, 'min') + (c.ops === 'carrier' ? '' : row('Take-off', takeoffRun(c) * FT, 0 * FT, 1800 * FT, 'ft')) + row('Spotted from', a.spot / 1.852, a.spot / 1.852, 10.8, 'nm', 1);
    return;
  }
  if (s.kind === 'bomber') {
    const a = bomberStats(s), n = bombs(normaliseBomber(s)); report = null; view.strain = { droop: s.frame === 'strato' ? 0.5 : 0.1, hot: 0 };
    $('stats').innerHTML = `<div class="w"><b>${n} bombs</b><span>${fmt(a.empty + a.fuel + a.load, 1)} t at take-off</span></div>${more()}` + fast(a.speed, a.speed, 2400) + row('Climb', a.climb * FPM, a.climb * FPM, 80 * FPM, 'ft/min') + row('Bomb load', a.load, a.load, 8, 't', 1) + row('Take-off', takeoffRun(craftFromBomber(s)) * FT, 0 * FT, 1800 * FT, 'ft') + row('Spotted from', a.spot / 1.852, a.spot / 1.852, 10.8, 'nm', 1);
    return;
  }
  const a = (report = analyse(s, ac.stores, ac.wingKg, false, undefined, hanging(ac).lean)), c = analyse({ ...normalise(s), pts: {} } as Modular, ac.stores.filter((k) => k === 'radarpod'), 0), loaded = a.load > c.load + 0.01, aero = s.role === 'aerobatic';
  view.strain = { droop: Math.min(1, Math.max(0, (a.wing - 0.7) * 1.5)), hot: isJet(s) && inTail(s) ? Math.min(1, Math.max(0, (a.heat - 0.95) * 1.6)) : 0 }; view.poke();
  const lv = (x: number) => (x > 1.02 ? 'bad' : x > 0.85 ? 'warn' : 'ok'), g = (n: string, x: number, t: string) => `<div class="g ${lv(x)}"><span>${n}</span><em>${t}</em><div class="t"><i style="width:${Math.min(100, x * 80)}%"></i><s></s></div></div>`, off = Math.abs(a.balance);
  $('stats').innerHTML = `<div class="w"><b>${fmt(a.mass, 1)} t</b><span>${a.load > 0.05 ? fmt(a.load * 1000) + ' kg carried' : 'nothing carried'}</span></div>${more()}`
    + `<div class="gs">${g('Heat', a.heat, Math.round(a.heat * 100) + '%')}${g(small() ? 'Wings' : 'Wing load', a.wing, Math.round(a.wing * 100) + '%')}<div class="g ${off > 0.6 ? 'bad' : off > 0.25 ? 'warn' : 'ok'}"><span>Balance</span><em>${off <= 0.25 ? 'good' : a.balance > 0 ? 'tail' : 'nose'}</em><div class="t mid"><b style="left:${50 + a.balance * 48}%"></b></div></div></div>`
    + fast(a.speed, c.speed, 3800) + row('Climb', a.climb * FPM, c.climb * FPM, 360 * FPM, 'ft/min') + row('Turn', a.turn, c.turn, 34, '°/s', 1) + row('Roll', a.roll, c.roll, 400, '°/s') + (s.ops === 'runway' || s.ops === 'rough' ? `<div class="s"><span>Take-off</span><div class="t"><u style="width:${Math.min(100, a.run / 18)}%"></u><i style="width:${Math.min(100, Math.min(a.run, c.run) / 18)}%"></i></div><em>${a.run < 5000 ? feet(a.run) + ' ft' : 'too far'}</em></div>` : row('Launch', a.mass, a.mass, a.launchMax * 1.25, 't', 1))
    + (aero ? '' : row('Spotted from', a.spot / 1.852, Math.min(a.spot, c.spot) / 1.852, 10.8, 'nm', 1)) + (loaded ? '<small>Orange is what the load is costing you.</small>' : '');
}
/** the hardpoint being loaded */ let sta: Slot | '' = ''; /** load the other side to match */ let mirror = false; try { mirror = localStorage.getItem(KEY + '-mirror') === 'yes'; } catch { /* one side at a time */ }
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Hardpoints as they look from the front, left to right. Numbers run from the pilot's left wing, so they count down. */
const stations = () => (view.ac?.spots ?? []).slice().sort((a, b) => a.at.x - b.at.x);
const chosen = (id: Slot) => id === sta || (mirror && sta !== '' && twin(sta) === id);
function pylons() {
  const on = state.tab === 'weapons', box = $('sta'); $('app').classList.toggle('page', on); view.look(on ? (small() ? { top: 28, bottom: 84 } : { top: 70, bottom: 160 }) : null); if (!on) { box.innerHTML = ''; return; }
  const s = normalise(spec() as Modular), P = points(s), S = stations();
  box.innerHTML = S.map((q, i) => { const p = P.find((r) => r.id === q.id)!, l = s.pts![q.id], no = S.length - i; return `<button data-sta="${q.id}" aria-pressed="${chosen(q.id)}" aria-label="Pylon ${no}, ${p.name.toLowerCase()}: ${l ? `${l[1]} ${NAMES[l[0]]!.toLowerCase()}` : 'empty'}"><small>${no}</small><span class="n${l?.[1] ?? 0}">${l ? range(l[1]).map(() => icon(l[0])).join('') : ''}</span></button>`; }).join('');
  lines();
}
/** Thin lines from each number up to the pylon it stands for. */
function lines() {
  const g = $('pyl'), box = $('sta'); if (state.tab !== 'weapons' || !box.children.length || !box.offsetParent) { g.innerHTML = ''; return; }
  const o = $('stage').getBoundingClientRect(), S = stations(), at = view.spots(); let a = '', b = '';
  S.forEach((q, i) => { const r = box.children[i].getBoundingClientRect(), t = at.find((v) => v.id === q.id && v.side === q.side)!, x = (r.left + r.right) / 2 - o.left, y = r.top - o.top, on = chosen(q.id), d = `M${t.x.toFixed(1)} ${t.y.toFixed(1)}L${x.toFixed(1)} ${(y - 12).toFixed(1)}V${y.toFixed(1)}`, m = `<path d="${d}"/><circle cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="${on ? 4.5 : 2.5}"/>`; if (on) b += m; else a += m; });
  g.innerHTML = `<g>${a}</g><g class="on">${b}</g>`;
}
const small = () => matchMedia('(max-width:979px)').matches;
/** Phone only: the strip of view tools. Closes when something else needs the space. */
function tools(on: boolean) { $('stage').classList.toggle('tools', on); $('bView').setAttribute('aria-expanded', String(on)); }
let openRisk = '', risksOpen = false;
function risks() {
  const W = report?.warns ?? [], box = $('risks'), phone = small();
  if (W.length === 1) risksOpen = false;
  box.hidden = !W.length; if (!W.length) { openRisk = ''; risksOpen = false; box.innerHTML = ''; return; }
  if (!W.some((w) => w.id === openRisk)) openRisk = '';
  const n = W.filter((w) => w.bad).length;
  box.innerHTML = (phone && W.length > 1 ? `<button id="riskAll" class="${n ? 'bad' : 'warn'}" aria-expanded="${risksOpen}">${W.length} risks</button>` : '')
    + (phone && !risksOpen && W.length > 1 ? '' : W.map((w) => `<div class="rk ${w.bad ? 'bad' : 'warn'}"><button data-risk="${w.id}" aria-expanded="${w.id === openRisk}">${esc(w.title)}</button>${w.id === openRisk ? `<p>${esc(w.text)}</p><div class="ch">${w.fixes.map((f, i) => `<button data-fix="${w.id}:${i}">${esc(f.label)}</button>`).join('')}</div>` : ''}</div>`).join(''));
}

// ---------------------------------------------------------------- render
/** which plane and tab the doors were last set for */ let state0 = '';
function panel() {
  const p = preset(), tabs = tabsOf(p);
  if (!tabs.some(([t]) => t === state.tab)) state.tab = 'engine';
  $('zones').innerHTML = tabs.map(([t, n]) => `<button role="tab" id="tab-${t}" data-tab="${t}" aria-selected="${t === state.tab}">${n}</button>`).join('');
  view.want.probe = state.tab === 'special' || state.tab === 'ops';
  if (state0 !== state.id + state.tab) { state0 = state.id + state.tab; view.want.doors = spec().kind === 'delivery' || state.tab === 'weapons'; $('bDoors').setAttribute('aria-pressed', String(view.want.doors)); } // weapons bays stay shut until you are choosing what goes in them
  stats(); $('opts').innerHTML = options(spec(), state.tab); risks(); pylons();
  $('pname').textContent = p.name; $('pblurb').textContent = p.blurb;
  for (const n of document.querySelectorAll('.classes')) n.innerHTML = (['combat', 'aerobatic', 'heavy', 'recon'] as Klass[]).map((k) => `<button data-class="${k}" aria-pressed="${k === p.klass}">${{ combat: 'Combat', aerobatic: 'Aerobatic', heavy: 'Heavy', recon: 'Recon' }[k]}</button>`).join('');
  $('bFly').textContent = fare().text; $('wallet').hidden = !career.on; $('wallet').textContent = `${fmt(career.credits)} credits`;
  if (career.on) { const s = spec() as any, b = FLEET.find((q) => q.id === (own()?.base ?? state.id))!.spec as any, has0 = Object.values(normaliseAny(b).pts ?? {}).map((l: any) => l[0]); for (const q of $('opts').querySelectorAll<HTMLElement>('[data-k],[data-arm]')) { const k = q.dataset.arm ? `store:${q.dataset.arm}` : `${s.kind !== 'modular' && q.dataset.k === 'engine' ? 'stage' : q.dataset.k}:${(() => { try { return JSON.parse(q.dataset.v ?? '0'); } catch { return ''; } })()}`, t = partFor(k); q.classList.toggle('cost', !!t && !knows(t.id) && (q.dataset.arm ? !has0.includes(q.dataset.arm) : String(b[q.dataset.k!]) !== k.split(':')[1]) && q.getAttribute('aria-pressed') !== 'true'); } }
  const ac = view.ac!; $('bDoors').hidden = !ac.bay.length; $('bGear').hidden = ac.fixedGear; $('bFold').hidden = !ac.fold.length; $('bHover').hidden = !ac.swivel.length;
}
/** Deletes one of your own planes. Undo brings it back. */
function scrap(id: string) { const m = own(id); if (!m) return; mark(); state.mine = state.mine.filter((q) => q !== m); delete state.specs[m.id]; if (state.id === id) { state.id = m.base; load(true); } note([`${m.name} is deleted.`]); save(); fleet(false); }
let thumbJob = 0; const thumbs = new Map<string, HTMLCanvasElement>();
function fleet(scroll = true) {
  const kl = preset().klass, box = $('planes'), mine = state.mine.map((m) => entry(m.id)).filter((p) => p.klass === kl), list = [...mine, ...FLEET.filter((p) => p.klass === kl)]; box.textContent = '';
  const head = (t: string, x = '') => { const h = document.createElement('h3'); h.textContent = t; if (x) { const i = document.createElement('small'); i.textContent = x; h.append(i); } box.append(h); };
  for (const [i, p] of list.entries()) {
    if (!i) head('My planes', mine.length ? '' : 'Change any stock plane and your version is kept here.'); if (i === mine.length) head('Stock planes');
    const b = document.createElement('button'); b.dataset.id = p.id; b.setAttribute('aria-pressed', String(p.id === state.id)); const c = thumbs.get(p.id) ?? document.createElement('canvas'); if (!c.dataset.ok) { c.width = 320; c.height = 180; } thumbs.set(p.id, c); const s = document.createElement('span'); s.textContent = p.name; b.append(c, s); if (career.on && i >= mine.length) { const c0 = document.createElement('em'); c0.textContent = career.planes.includes(p.id) ? 'Yours' : fmt(price(p.id)); if (career.planes.includes(p.id)) c0.className = 'own1'; b.append(c0); } if (i < mine.length) { const d = document.createElement('div'), x = document.createElement('button'); d.className = 'own'; x.dataset.scrap = p.id; x.setAttribute('aria-label', `Delete ${p.name}`); x.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.500h12M8 5.500V3.500h4v2M5.500 5.500l.8 11h7.400l.8-11M8.500 8.500v5M11.500 8.500v5"/></svg>'; d.append(b, x); box.append(d); } else box.append(b);
  }
  if (scroll) box.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const job = ++thumbJob, next = () => { if (job !== thumbJob) return; const p = list.find((q) => !thumbs.get(q.id)!.dataset.ok); if (!p) return; if (!document.hidden && !cockpit) { const c = thumbs.get(p.id)!; view.snap(state.specs[p.id] ?? stock(p.id), c); c.dataset.ok = '1'; } setTimeout(next, 60); };
  setTimeout(next, scroll ? 350 : 1500);
}
/** Its picture in the fleet is out of date. */
function stale(id = state.id) { const c = thumbs.get(id); if (c) delete c.dataset.ok; if (!(window as any).__still && $('planes').offsetParent) fleet(false); }
function load(reframe: boolean) { view.show(spec(), reframe); panel(); }
function pick(id: string) { state.id = id; view.want.probe = false; openRisk = ''; risksOpen = false; note([]); state0 = ''; load(true); document.querySelectorAll<HTMLElement>('#planes button[data-id]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id))); save(); }
let undo: { id: string; specs: Record<string, Spec>; mine: Own[] } | null = null; const mark = () => { undo = { id: state.id, specs: { ...state.specs }, mine: state.mine.map((m) => ({ ...m })) }; };
/** Before any change: a stock plane stays as it is, and yours carries on as a copy. Says so the first time. */
function claim(): string[] { if (own() || state.specs[state.id]) return []; const was = preset().name, m = adopt(state.id, spec()); state.id = m.id; return [`This is now ${m.name}, under My planes. The stock ${was} hasn't changed.`]; }
/** Hands the plane you're looking at to somebody else, as a link. */
async function share() {
  const m = own(), name = preset().name, url = `${HOME}#plane=${pack(m?.base ?? state.id, m ? m.name : name, spec())}`; undo = null;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) try { await navigator.share({ title: name, text: `${name}, from Pocket Planes`, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); note([`Link to ${name} copied. Whoever opens it gets the plane in their hangar.`]); } catch { note(['Copy this link and send it.']); document.getElementById('lnk')?.remove(); const i = document.createElement('input'); i.id = 'lnk'; i.type = 'text'; i.readOnly = true; i.value = url; i.setAttribute('aria-label', 'Link to this plane'); $('noteText').after(i); i.focus(); i.select(); }
}
/** Opens a plane somebody sent. Returns what to say about it. */
function arrive(): string {
  const c = /[#&]plane=([\w-]+)/.exec(location.hash)?.[1]; if (!c) return ''; try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the link just stays in the address bar */ }
  const got = unpack(c); if (!got) return 'That link to a plane is damaged, so nothing was added.'; const s = got.spec.kind === 'modular' ? change(got.spec, { livery: got.spec.livery }).spec : got.spec, have = state.mine.find((m) => m.name === got.name && JSON.stringify(state.specs[m.id]) === JSON.stringify(s));
  const m = have ?? adopt(got.base, s, got.name); state.id = m.id; state.tab = 'engine'; return `${m.name} is ${have ? 'already ' : ''}in your hangar, under My planes.${!mineToFly(m.id) ? ' To fly it in a career, buy the stock plane it is built on.' : ''}`;
}
function note(lines: string[]) { $('note').hidden = !lines.length; $('noteText').textContent = lines.join(' '); $('undo').hidden = !undo; $('pay').hidden = true; document.getElementById('lnk')?.remove(); }
const normaliseAny = (s: Spec): any => (s.kind === 'modular' ? normalise(s) : s);
/** What the big button does: fly, or in a career first buy the plane or the parts this build uses. */
function fare(): { text: string; cost: number; go: () => boolean } {
  const base = own()?.base ?? state.id; if (!owns(base)) { const c = price(base); return { text: `Buy ${fmt(c)}`, cost: c, go: () => buyPlane(base) }; }
  const parts = bill(spec(), FLEET.find((q) => q.id === base)!.spec); if (parts.length) { const c = total(parts); return { text: `Unlock ${fmt(c)}`, cost: c, go: () => buy(parts) }; } return { text: 'Fly it', cost: 0, go: () => true };
}
/** In a career: what this change would cost, and a button to pay for it. True when it can't go on yet. */
let due: { patch: Record<string, unknown>; parts: ReturnType<typeof bill> } | null = null;
function charge(patch: Record<string, unknown>): boolean {
  const s = spec(), base = FLEET.find((q) => q.id === (own()?.base ?? state.id))!.spec; due = null; if (!mineToFly(state.id)) { note([`Buy the ${entry(own()?.base ?? state.id).name} first.`]); return true; }
  const next = s.kind === 'modular' ? change(s, patch as Partial<Modular>).spec : ({ ...s, ...patch } as Spec), have = new Set(bill(s, base).map((q) => q.id)), parts = bill(next, base).filter((q) => !have.has(q.id)); if (!parts.length) return false; const c = total(parts), names = parts.map((q) => (/^(Mk|AI) /.test(q.name) ? q.name : q.name.toLowerCase())), list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]; due = { patch, parts };
  note([`${list[0].toUpperCase()}${list.slice(1)}: ${fmt(c)} credits.${career.credits < c ? ` You have ${fmt(career.credits)}.` : ''}`]); $('pay').hidden = career.credits < c; $('undo').hidden = true; return true;
}
/** Applies one or more choices, letting the rules fit or remove whatever depends on them. */
function apply(patch: Record<string, unknown>) {
  const s = spec();
  if ('twin' in patch || patch.loc === 'twin') { const m = normalise(s as Modular), on = patch.twin !== false; if (on === isTwin(m)) return; patch = { loc: on ? twinLayout(m) : isJet(m) ? 'tail1' : 'nose' }; } if (career.on && charge(patch)) return; mark(); const own1 = claim();
  if (s.kind === 'modular') { const r = change(s, patch as Partial<Modular>); state.specs[state.id] = r.spec; load(false); note([...own1, ...r.notes]); }
  else if (s.kind === 'bomber') { const b = { ...s, ...patch } as Bomber, said: string[] = []; if (patch.load === 'guided' && !s.pod) { b.pod = true; said.push('Also fitted an aim pod, which laser bombs need.'); } if (patch.pod === false && s.load === 'guided') { b.load = 'iron'; said.push('Laser bombs need the aim pod, so iron bombs went on instead.'); } state.specs[state.id] = b; load(false); note([...own1, ...said]); }
  else { state.specs[state.id] = { ...s, ...patch } as Spec; load(false); note(own1); }
  save(); stale();
}
function set(k: string, v: unknown) { apply({ [k]: v }); const z = TABZ[state.tab]; if (z && k !== 'livery') view.flash(z); }
const TABZ: Partial<Record<Tab, Zone>> = { engine: 'engine', aero: 'aero', weapons: 'weapons', defence: 'defence', radar: 'radar', special: 'special', show: 'show', ops: 'special', cargo: 'cargo', gear: 'gear' };

/** A random but buildable set of upgrades. */
function shuffle(a: Spec): Spec {
  const r = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], yes = (p: number) => Math.random() < p, st = () => r([1, 2, 3] as const);
  if (a.kind === 'delivery') return { ...a, engine: st(), hold: st(), gear: r(a.frame === 'hopper' || a.frame === 'courier' ? ['wheels', 'tundra', 'floats', 'skis'] as const : a.frame === 'hauler' ? ['wheels', 'tundra'] as const : ['wheels'] as const), winglets: yes(0.5), livery: r(['post', 'bush', 'freight', 'metal', 'galah', 'navy']) };
  if (a.kind === 'patrol') return normalisePatrol({ ...a, engine: st(), kit: st(), role: r(['cargo', 'radar', 'sub'] as const), ops: yes(0.6) ? 'carrier' : 'runway', probe: yes(0.5), flares: yes(0.7), jammer: yes(0.4), fuel: r([0.5, 0.75, 1]), mates: r(['none', 'wingman', 'ai', 'fleet'] as const), livery: r(['grey', 'navy', 'metal', 'ram', 'pale', 'desert', 'forest']) });
  if (a.kind === 'bomber') return normaliseBomber({ ...a, engine: st(), bay: st(), load: r(['iron', 'iron', 'guided', 'glide'] as const), guns: r([0, 1, 2] as const), pod: yes(0.4), flares: yes(0.7), fuel: r([0.5, 0.75, 1]), mates: r(['none', 'wingman', 'ai', 'fleet'] as const), livery: r(['drab', 'forest', 'grey', 'desert', 'metal', 'navy', 'splinter', 'ram', 'pale']) } as Bomber);
  const jet = yes(0.7), combat = a.role === 'combat', stealth = combat && jet && yes(0.2);
  const out = normalise({ ...a, body: stealth ? 3 : st(), engine: jet ? r(ENGINES.slice(1)).id : 'prop', stage: st(), loc: jet ? (stealth ? r(['tail1', 'tail2', 'stack'] as const) : r(['tail1', 'tail1', 'tail2', 'apart', 'stack', 'wing', 'dorsal', 'boom'] as const)) : r(['nose', 'nose', 'tail1', 'wing', 'boom', 'pushpull'] as const), intake: stealth ? r(['cheek', 'dorsal', 'chin'] as const) : r(INTAKES)[0],
    wing: jet ? r(WINGS.filter((w) => w[0] !== 'biplane'))[0] : r(['straight', 'biplane', 'ellipse', 'taper', 'swept'] as const), fins: stealth ? r(['canted', 'vtail', 'none'] as const) : r(FINS)[0], canopy: r([undefined, 'bubble', 'framed', 'spine'] as const), scoop: r(['chin', 'belly', 'wings'] as const), classic: false, canards: !stealth && yes(0.35), ventral: yes(0.3), seat: r(['fwd', 'mid', 'aft'] as const), sweep: Math.random(),
    gun: r(['none', 'mg', 'cannon', 'rotary'] as const), pts: undefined, missile: r(['none', 'heat', 'radar', 'long'] as const), missiles: r([2, 4, 6]), bomb: r(['none', 'iron', 'guided', 'glide', 'rockets'] as const), bombs: r([2, 4]), tanks: yes(0.4), armour: yes(0.25), flares: yes(0.5), jammer: yes(0.3), turret: yes(0.25),
    radar: r([0, 1, 2, 3] as const), crew: r(['solo', 'solo', 'two', 'computer'] as const), abreast: yes(0.3), sensor: r(['none', 'none', 'camera', 'irst', 'both'] as const), link: yes(0.4), mates: undefined, stealth, supercruise: jet && yes(0.3), agile: yes(0.4), low: yes(0.3), smoke: !combat, ops: jet && yes(0.2) ? 'vertical' : yes(0.25) ? 'carrier' : yes(0.25) ? 'rough' : 'runway', fuel: r([0.5, 0.75, 1, 1]), probe: yes(0.4), livery: stealth ? r(['ram', 'pale'] as const) : r(Object.keys(LIVERIES).filter((k) => !['post', 'freight', 'ram', 'pale'].includes(k))) });
  if (combat) { const pts: Modular['pts'] = {}; for (const p of points(out)) { if (!yes(stealth && p.out ? 0.15 : 0.6)) continue; const k = r(WEAPONS.concat(EXTRAS).filter((q) => fits(p, q) > 0)); pts[p.id] = [k, 1 + Math.floor(Math.random() * fits(p, k))]; } return normalise({ ...out, pts }); }
  return out;
}

let cockpit: Cockpit | null = null; let room!: Room;
/** Everything that could fly a mission: your own builds, then the stock planes. A build with parts you haven't unlocked stays home. */
const rides = () => [...state.mine.map((m) => entry(m.id)), ...FLEET].map((p) => { const s = state.specs[p.id] ?? stock(p.id), base = FLEET.find((q) => q.id === (own(p.id)?.base ?? p.id))!.spec; return { id: p.id, base: own(p.id)?.base ?? p.id, name: p.name, spec: s, owned: mineToFly(p.id) && !bill(s, base).length }; });
const craftNow = () => { const s = spec(); return s.kind === 'modular' ? craftFrom(report!, normalise(s).engine === 'prop') : s.kind === 'bomber' ? craftFromBomber(s) : s.kind === 'patrol' ? craftFromPatrol(s) : craftFromDelivery(s); };
async function fly(mobile: boolean, job?: Job, from?: Site, kit?: Spec) {
  if (cockpit) return; const w = $('wait'); w.hidden = false; w.style.transition = 'none'; w.style.opacity = '1'; w.style.pointerEvents = 'auto'; await wait(30, `Rolling out ${preset().name}`);
  const done = () => { w.style.transition = ''; w.style.opacity = '0'; w.style.pointerEvents = 'none'; setTimeout(() => (w.hidden = true), 450); };
  $('app').classList.add('flying'); $('app').classList.remove('picking'); $('fly').hidden = false; await wait(45);
  try {
    cockpit = new Cockpit(view, kit ?? spec(), preset().name, mobile, (to) => { cockpit?.close(); cockpit = null; $('fly').hidden = true; $('app').classList.remove('flying'); view.renderer.shadowMap.needsUpdate = true; view.poke(6); if (to) room.open(); else { $('bFly').focus(); panel(); } }, job, from, own()?.base ?? state.id);
    await wait(70); await cockpit.ready(); await wait(100); done();
  } catch (e) { console.error(e); cockpit?.close(); cockpit = null; $('fly').hidden = true; $('app').classList.remove('flying'); done(); note(['The flight test could not start on this device.']); }
}

async function boot() {
  await wait(12);
  await Promise.race([Promise.all(['400 40px "Saira Stencil One"', '600 20px "Saira Variable"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  await wait(28, 'Painting panels');
  const mobile = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;
  try { view = new Viewer($('stage'), mobile); } catch { $('waitText').textContent = 'This browser could not start 3D graphics (WebGL).'; return; }
  await wait(70, 'Bolting on the wings');
  view.onPick = (z) => { const t = (z === 'body' ? (spec().kind === 'modular' ? 'aero' : 'paint') : z) as Tab; if (tabsOf(preset()).some(([q]) => q === t)) { state.tab = t; panel(); } if (z !== 'body') view.flash(z); };
  const still = (window as any).__still; // tests drive frames by hand
  const sent = arrive(); load(true); if (sent) { note([sent]); save(); } if (!still) fleet();
  window.addEventListener('hashchange', () => { const t = cockpit ? '' : arrive(); if (t) { undo = null; load(true); note([t]); save(); fleet(); } });
  await wait(100);
  if (!still) view.start();
  const w = $('wait'); w.style.opacity = '0'; w.style.pointerEvents = 'none'; setTimeout(() => (w.hidden = true), 450);

  $('zones').onclick = (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as Tab; if (!t) return; if (small()) { $('app').classList.toggle('slim', t === state.tab && !$('app').classList.contains('slim')); $('stats').classList.remove('open'); } state.tab = t; panel(); $(`tab-${t}`).focus(); $('opts').scrollTop = 0; const z = TABZ[t]; view.frameUp(0.9, z ?? 'all'); if (z) view.flash(z); };
  view.onDraw = lines;
  $('sta').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sta]'); if (!b) return; const i = [...$('sta').children].indexOf(b); sta = b.dataset.sta as Slot; panel(); ($('sta').children[i] as HTMLElement)?.focus({ preventScroll: true }); view.poke(); };
  $('opts').onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.dataset.do === 'copy') { const m = own(), from = preset().name; mark(); const n = adopt(m?.base ?? state.id, spec(), m ? m.name.replace(/ \d+$/, '') : undefined); state.id = n.id; load(false); note([`${n.name} is a copy of ${from}. Changes go on this one.`]); save(); fleet(); return; }
    if (b.dataset.do === 'share') { void share(); return; }
    if (b.dataset.do === 'scrap') { scrap(state.id); return; }
    if (b.dataset.mirror !== undefined) { mirror = !mirror; try { localStorage.setItem(KEY + '-mirror', mirror ? 'yes' : 'no'); } catch { /* fine */ } panel(); view.poke(); document.querySelector<HTMLElement>('[data-mirror]')?.focus({ preventScroll: true }); return; }
    if (b.dataset.arm !== undefined && sta) { // none, one, two, three, and round again
      const k = b.dataset.arm as StoreKey | '', m = normalise(spec() as Modular), had = m.pts![sta], p = points(m).find((q) => q.id === sta)!, n = k && had?.[0] === k ? (had[1] + 1) % (fits(p, k) + 1) : 1, top = $('opts').scrollTop; let pts: NonNullable<Modular['pts']> = { ...m.pts };
      const put = (id: Slot) => { if (k && n) pts[id] = [k, n]; else delete pts[id]; }, t = twin(sta); if (k && n && ONE.includes(k)) pts = swap(pts, k, null); // only ever one jammer or aim pod, so it moves
      put(sta); if (mirror && t && !(k && ONE.includes(k))) put(t); { const most = maxLoad(m); while (k && loadKg(pts) > most && (pts[sta]?.[1] ?? 0) > 0) { const c = pts[sta]![1] - 1; for (const id of mirror && t ? [sta, t] : [sta]) { if (c > 0) pts[id] = [k, c]; else delete pts[id]; } } if (k && n && !pts[sta]) { note([`That's all it can carry: ${fmt(most / 1000, 1)} t. Take something else off first.`]); return; } } set('pts', pts); $('opts').scrollTop = top; document.querySelector<HTMLElement>(`[data-arm="${k}"]`)?.focus({ preventScroll: true }); return;
    }
    if (b.dataset.k) { const { k, v } = b.dataset, top = [$('opts').scrollTop, 0]; set(k!, JSON.parse(v!)); $('opts').scrollTop = top[0]; document.querySelector<HTMLElement>(`#opts [data-k="${k}"][aria-pressed=true]`)?.focus({ preventScroll: true }); }
  };
  $('opts').oninput = (e) => { const t = e.target as HTMLInputElement; if (t.id === 'nm') { const m = own(), v = t.value.trim().slice(0, 24); if (m && v) { m.name = v; $('pname').textContent = v; document.querySelector(`#planes [data-id="${m.id}"] span`)?.replaceChildren(v); save(); } } if (t.id === 'sweep') { const said = (mark(), claim()); if (said.length) { $('pname').textContent = preset().name; note(said); stale(); } const s = { ...spec(), sweep: +t.value } as Modular; state.specs[state.id] = s; view.spec = s; view.poke(); stats(); risks(); save(); } };
  $('stats').onclick = (e) => { if ((e.target as HTMLElement).id !== 'more') return; $('stats').classList.toggle('open'); stats(); $('more').focus({ preventScroll: true }); };
  $('risks').onclick = (e) => {
    const t = (e.target as HTMLElement).closest('button'); if (!t) return;
    tools(false); if (t.id === 'riskAll') { note([]); risksOpen = !risksOpen; risks(); return; }
    if (t.dataset.risk && small()) note([]);
    if (t.dataset.risk) { openRisk = openRisk === t.dataset.risk ? '' : t.dataset.risk; risks(); document.querySelector<HTMLElement>(`[data-risk="${t.dataset.risk}"]`)?.focus(); return; }
    if (t.dataset.fix) { const [id, i] = t.dataset.fix.split(':'), f = report?.warns.find((w) => w.id === id)?.fixes[+i]; if (f) apply(f.patch); }
  };
  $('undo').onclick = () => { if (!undo) return; const at = state.id; Object.assign(state, undo); undo = null; stale(at); load(false); note([]); save(); stale(); if (!(window as any).__still) fleet(); };
  $('opts').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).id === 'nm') (e.target as HTMLElement).blur(); });
  for (const n of document.querySelectorAll<HTMLElement>('.classes')) n.onclick = (e) => { const k = (e.target as HTMLElement).dataset.class; if (!k || k === preset().klass) return; state.id = FLEET.find((p) => p.klass === k)!.id; state.tab = 'engine'; pick(state.id); fleet(); };
  const drawer = (on: boolean) => { $('app').classList.toggle('picking', on); $('plate').setAttribute('aria-expanded', String(on)); tools(false); if (on) fleet(); };
  $('plate').onclick = () => { if (small()) drawer(!$('app').classList.contains('picking')); };
  $('planes').onclick = (e) => { const gone = (e.target as HTMLElement).closest<HTMLElement>('[data-scrap]')?.dataset.scrap; if (gone) { scrap(gone); return; } const id = (e.target as HTMLElement).closest('button')?.dataset.id; if (id) { undo = null; pick(id); drawer(false); } };
  $('bView').onclick = () => { const on = !$('stage').classList.contains('tools'); if (on) { note([]); openRisk = ''; risksOpen = false; risks(); } tools(on); };
  $('bFly').onclick = () => { const f = fare(); if (!f.cost) { fly(mobile); return; } const name = preset().name; if (f.go()) { panel(); fleet(false); undo = null; note([f.text.startsWith('Buy') ? `${name} is yours.` : 'Unlocked. They fit every plane you own.']); } else note([`That costs ${fmt(f.cost)} credits and you have ${fmt(career.credits)}. Missions pay credits.`]); };
  const changed = () => { thumbs.forEach((c) => delete c.dataset.ok); undo = null; load(false); if (!(window as any).__still) fleet(false); };
  room = new Room({ rides, now: () => state.id, pick: (id) => { if (id !== state.id) pick(id); else panel(); }, craft: craftNow, fly: (j, b, k) => fly(mobile, j, b, k), changed });
  $('bWar').onclick = () => { tools(false); room.open(); };
  // the first screen: the campaign, single missions, or the sandbox. Menu brings it back.
  const mode = () => { try { return localStorage.getItem(KEY + '-mode') ?? ''; } catch { return ''; } };
  const menu = (on: boolean) => { $('menu').hidden = !on; if (!on) return; const lv = front.level, went = career.flown > 0; $('mWar').textContent = went && career.on ? `Carry on: ${fmt(career.credits)} credits, ${career.planes.length} plane${career.planes.length === 1 ? '' : 's'}, and the front has moved ${lv} time${lv === 1 ? '' : 's'}.` : 'Earn credits, buy planes and parts, and push the front back. The war remembers what you did.'; for (const b of $('menu').querySelectorAll<HTMLElement>('[data-m]')) b.setAttribute('aria-current', String(b.dataset.m === mode())); $('menu').querySelector<HTMLElement>(`[data-m="${mode() || 'war'}"]`)?.focus({ preventScroll: true }); };
  $('menu').onclick = (e) => { const m = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m; if (!m) return; const was = career.on; career.on = m === 'war'; bank(); try { localStorage.setItem(KEY + '-mode', m); } catch { /* fine */ } menu(false); if (was !== career.on) changed(); if (m !== 'free') room.open(); };
  $('bMenu').onclick = () => { tools(false); menu(true); };
  if (!still && !sent && !(window as any).__nomenu) menu(true);
  $('pay').onclick = () => { if (!due || !buy(due.parts)) return; const p = due.patch; due = null; apply(p); };
  $<HTMLInputElement>('explode').oninput = (e) => { view.want.explode = +(e.target as HTMLInputElement).value; view.poke(); };
  const tog = (id: string, k: 'engine' | 'gearUp' | 'doors' | 'fold' | 'hover') => { $(id).setAttribute('aria-pressed', String(view.want[k])); $(id).onclick = () => { view.want[k] = !view.want[k]; $(id).setAttribute('aria-pressed', String(view.want[k])); view.poke(); }; };
  const showMax = () => $('bMax').setAttribute('aria-pressed', String(maxed)); showMax();
  $('bMax').onclick = () => { mark(); const m = own(); maxed = !maxed; try { localStorage.setItem(KEY + '-max', maxed ? 'yes' : 'no'); } catch { /* fine */ } if (m && maxed) state.specs[m.id] = top(spec()); showMax(); thumbs.forEach((c) => delete c.dataset.ok); if (career.on) career.on = false; load(false); if (!m) undo = null; note([m ? (maxed ? `${m.name} and the stock planes are fully upgraded.` : `The stock planes are back to how they start out. ${m.name} keeps its upgrades.`) : maxed ? 'The stock planes are fully upgraded.' : 'The stock planes are back to how they start out.']); fleet(); save(); };
  tog('bEngine', 'engine'); tog('bGear', 'gearUp'); tog('bDoors', 'doors'); tog('bFold', 'fold'); tog('bHover', 'hover');
  $('bXray').onclick = () => { view.xray(!view.want.xray); $('bXray').setAttribute('aria-pressed', String(view.want.xray)); };
  $('app').addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.rs')) return; const m = own(); if (!m) { undo = null; note([`${preset().name} is a stock plane, so there is nothing to reset.`]); return; } mark(); state.specs[m.id] = stock(m.id); load(true); note([`${m.name} is back to a stock ${entry(m.base).name}.`]); save(); stale(); });
  $('bShuffle').onclick = () => { if (career.on) { note(['Random builds are off in a career. Switch to everything unlocked under Missions, Record.']); return; } mark(); const said = claim(); state.specs[state.id] = shuffle(spec()); load(true); note(['Random build fitted.', ...said]); save(); stale(); };
}
(window as any).__pp = { get view() { return view; }, state, pick, set, load, shuffle, pack, unpack, analyse, normalise, change, FLEET, fly, get cockpit() { return cockpit; }, get room() { return room; }, career, front, wx, report: () => report, hang, maxLoad, points, fits, Sim, craftFrom, craftFromDelivery, bases, top };
(window as any).__land = { ground, height };
boot();
export type { Delivery };
