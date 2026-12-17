// Page wiring: fleet strip, upgrade zones, performance readout.
import '@fontsource/saira-stencil-one/latin-400.css';
import './fonts.css';
import { LIVERIES } from './materials';
import { normalise, type Modular } from './modular';
import { normaliseDelivery, type Delivery } from './delivery';
import { CLEAN, ENGINES, FINS, FLEET, INTAKES, LOCS, WINGS, statsFor, type Klass, type Spec } from './specs';
import { Viewer } from './viewer';
import type { Zone } from './parts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'pocket-planes-1';
type Tab = 'engine' | 'aero' | 'weapons' | 'defence' | 'radar' | 'special' | 'show' | 'cargo' | 'gear' | 'paint';
const TABS: Record<Klass, [Tab, string][]> = {
  combat: [['engine', 'Engine'], ['aero', 'Shape'], ['weapons', 'Weapons'], ['defence', 'Defences'], ['radar', 'Radar'], ['special', 'Special'], ['paint', 'Paint']],
  aerobatic: [['engine', 'Engine'], ['aero', 'Shape'], ['show', 'Display kit'], ['special', 'Crew'], ['paint', 'Paint']],
  delivery: [['engine', 'Engine'], ['cargo', 'Hold'], ['gear', 'Undercarriage'], ['paint', 'Paint']],
};
const state = { id: 'brumby', tab: 'engine' as Tab, specs: {} as Record<string, Spec> };
try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const p of FLEET) if (s.specs?.[p.id]?.kind === p.spec.kind) state.specs[p.id] = { ...p.spec, ...s.specs[p.id] } as Spec; if (FLEET.some((p) => p.id === s.id)) state.id = s.id; } catch { /* storage may be blocked */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ id: state.id, specs: state.specs })); } catch { /* fine without it */ } };
const preset = () => FLEET.find((p) => p.id === state.id)!;
const spec = (): Spec => state.specs[state.id] ?? preset().spec;

let view: Viewer;
const wait = (p: number, t?: string) => { $('wait').style.setProperty('--p', p + '%'); if (t) $('waitText').textContent = t; return new Promise((r) => setTimeout(r, 16)); };

// ---------------------------------------------------------------- option widgets
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const chips = (k: string, cur: unknown, list: [unknown, string, string?][]) => `<div class="ch">${list.map(([v, n, off]) => `<button data-k="${k}" data-v="${esc(JSON.stringify(v))}" aria-pressed="${v === cur}" ${off ? `disabled title="${esc(off)}"` : ''}>${n}</button>`).join('')}</div>`;
const flag = (s: any, list: [string, string][]) => `<div class="ch">${list.map(([k, n]) => `<button data-k="${k}" data-v="${!s[k]}" aria-pressed="${!!s[k]}">${n}</button>`).join('')}</div>`;
const grp = (t: string, b: string, note = '') => `<div class="grp"><h2>${t}</h2>${b}${note ? `<p>${note}</p>` : ''}</div>`;
const count = (k: string, v: number, min: number, max: number) => `<div class="step"><button data-k="${k}" data-v="${Math.max(min, v - 2)}" aria-label="Fewer">&minus;</button><output>${v}</output><button data-k="${k}" data-v="${Math.min(max, v + 2)}" aria-label="More">+</button></div>`;
const MK: [number, string][] = [[1, 'Mk I'], [2, 'Mk II'], [3, 'Mk III']];
const paints = (s: Spec) => grp('Paint', `<div class="paint">${Object.entries(LIVERIES).map(([k, l]) => `<button data-k="livery" data-v="&quot;${k}&quot;" aria-pressed="${s.livery === k}"><span class="sw">${l.sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${l.name}</button>`).join('')}</div>`);

function options(raw: Spec, tab: Tab): string {
  if (tab === 'paint') return paints(raw) + grp('Start again', `<div class="ch"><button id="reset">Reset ${preset().name}</button></div>`);
  if (raw.kind === 'delivery') {
    const s = normaliseDelivery(raw), big = s.frame === 'hauler' || s.frame === 'freighter';
    if (tab === 'engine') { const t = { hopper: ['Flat six, wooden prop', 'Tuned six, three blades', 'Turboprop, five blades'], courier: ['Three-blade turboprops', 'Four-blade turboprops', 'Six-blade scimitars'], hauler: ['Three-blade turboprops', 'Four-blade turboprops', 'Six-blade scimitars'], freighter: ['Small turbofans', 'Bigger fans', 'High bypass with chevrons'] }[s.frame]; return grp('Engine stage', chips('engine', s.engine, MK), t[s.engine - 1]) + grp('Wingtips', flag(s, [['winglets', 'Winglets']]), 'Adds range.'); }
    if (tab === 'cargo') return grp('Hold size', chips('hold', s.hold, [[1, 'Standard'], [2, big ? 'Upper hold' : 'Belly pod'], [3, 'Stretched, both']]), 'A bigger hold carries more but costs speed and runway.');
    return grp('Undercarriage', chips('gear', s.gear, [['wheels', 'Wheels'], ['tundra', 'Tundra tyres', s.frame === 'freighter' ? 'Too heavy for tundra tyres' : ''], ['floats', 'Floats', big ? 'Small planes only' : ''], ['skis', 'Skis', big ? 'Small planes only' : '']]), big ? 'Floats and skis only fit the two smaller planes.' : 'Tundra tyres take off shorter. Floats open water stops.');
  }
  const s = normalise(raw), jet = s.engine !== 'prop', aero = s.role === 'aerobatic';
  if (tab === 'engine') { const e = ENGINES.find((q) => q.id === s.engine)!, kn = [14, 38, 46, 70, 84, 100]; return grp('Engine', `<div class="lad">${ENGINES.map((q, i) => `<button data-k="engine" data-v="&quot;${q.id}&quot;" aria-pressed="${q.id === s.engine}">${q.name}<span class="bar" style="--w:${kn[i]}"></span></button>`).join('')}</div>`) + grp('Stage', chips('stage', s.stage, MK), e.stages[s.stage - 1]); }
  if (tab === 'aero') {
    const inside = s.loc === 'tail1' || s.loc === 'tail2';
    return grp('Wings', chips('wing', s.wing, WINGS)) + (s.wing === 'swing' ? grp('Wing sweep', `<input id="sweep" type="range" min="0" max="1" step="0.01" value="${s.sweep}" aria-label="Wing sweep" style="width:100%">`) : '')
      + grp('Tail fins', chips('fins', s.fins, FINS) + `<div class="row">${flag(s, [['canards', 'Canards'], ['ventral', 'Belly strakes']])}</div>`)
      + grp('Pilot seat', chips('seat', s.seat, [['fwd', 'Forward'], ['mid', 'Middle'], ['aft', 'Aft']]))
      + grp('Engine position', chips('loc', s.loc, LOCS.map(([v, n]) => [v, n, (v === 'nose' && jet) ? 'Props only' : (!jet && (v === 'tail2' || v === 'dorsal')) ? 'Jets only' : ''])))
      + grp('Intake position', chips('intake', s.intake, INTAKES.map(([v, n]) => [v, n, !inside || !jet ? 'Needs a jet inside the tail' : ''])), inside && jet ? '' : 'Intakes move when a jet sits inside the tail.');
  }
  if (tab === 'weapons') {
    const ac = view.ac!, full = ac.dropped > 0, where = s.stealth ? 'in the internal bay' : 'on hardpoints';
    return grp('Guns', chips('gun', s.gun, [['none', 'None'], ['mg', 'Twin machine guns'], ['cannon', 'Cannons'], ['rotary', 'Rotary cannon']]))
      + grp('Missiles', chips('missile', s.missile, [['none', 'None'], ['heat', 'Heat seeker'], ['radar', 'Radar guided'], ['long', 'Long range']]) + (s.missile === 'none' ? '' : `<div class="row">${count('missiles', s.missiles, 2, 12)}</div>`))
      + grp('Bombs', chips('bomb', s.bomb, [['none', 'None'], ['iron', 'Iron'], ['guided', 'Laser guided'], ['glide', 'Glide'], ['rockets', 'Rocket pods']]) + (s.bomb === 'none' ? '' : `<div class="row">${count('bombs', s.bombs, 2, 12)}</div>`))
      + grp('Fuel', flag(s, [['tanks', 'Drop tanks']]), `${ac.hard.used} of ${ac.hard.max} stations used ${where}.${full ? ` No room for ${ac.dropped} more.` : ''}`);
  }
  if (tab === 'defence') return grp('Defences', flag(s, [['armour', 'Armour plate'], ['flares', 'Flares and chaff'], ['jammer', 'Radar jammer'], ['turret', 'Laser turret']]), 'Armour is the heavy one. The jammer takes a station.');
  if (tab === 'radar') return grp('Radar', chips('radar', s.radar, [[0, 'None'], [1, 'Ranging dish'], [2, 'Flat plate'], [3, 'Electronic array']]), s.loc === 'nose' ? 'With a prop in the nose, the radar rides in a wing pod.' : s.intake === 'nose' && (s.loc === 'tail1' || s.loc === 'tail2') ? 'With a nose intake, the radar sits in the centre cone.' : 'Better radar needs a bigger nose. Take the plane apart to see the antenna.');
  if (tab === 'show') return grp('Display kit', flag(s, [['smoke', 'Smoke pods']]), 'Press Engine to see the smoke.');
  return grp('Second seat', chips('crew', s.crew, [['solo', 'Pilot only'], ['two', aero ? 'Passenger' : 'RIO / WSO'], ['computer', 'Flight computer']]), s.crew === 'computer' ? 'Lighter than a second person: a spine computer and a sensor ball.' : s.crew === 'two' ? 'A longer canopy and a second cockpit.' : '')
    + (aero ? '' : grp('Airframe', flag(s, [['stealth', 'Stealth'], ['supercruise', 'Supercruise']]), jet ? 'Stealth facets the body, coats the glass and moves weapons inside. Supercruise stretches and pinches the body.' : 'Both need a jet engine.'));
}

const more = () => `<button id="more" aria-expanded="${$('stats').classList.contains('open')}">${$('stats').classList.contains('open') ? 'Less' : 'Stats'}</button>`;
const fmt = (n: number, d = 0) => n.toLocaleString('en-AU', { maximumFractionDigits: d, minimumFractionDigits: d });
function stats() {
  const s = spec(), ac = view.ac!, a = statsFor(s, ac.stores), row = (n: string, v: number, clean: number, max: number, u: string, d = 0) => `<div class="s"><span>${n}</span><div class="t"><u style="width:${Math.min(100, (Math.max(v, clean) / max) * 100)}%"></u><i style="width:${Math.min(100, (Math.min(v, clean) / max) * 100)}%"></i></div><em>${fmt(v, d)} ${u}</em></div>`;
  if (s.kind === 'delivery') {
    $('stats').innerHTML = `<div class="w"><b>${fmt(a.payload, 1)} t cargo</b><span>${fmt(a.empty + a.load, 1)} t at take-off</span>${more()}</div>` + row('Top speed', a.speed, a.speed, 1000, 'km/h') + row('Range', a.range, a.range, 9000, 'km') + row('Climb', a.climb, a.climb, 20, 'm/s', 1) + row('Take-off', a.run, a.run, 2200, 'm');
    return;
  }
  const c = statsFor({ ...s, ...CLEAN } as Modular, ac.stores.filter((k) => k === 'radarpod' || k === 'jammer')), loaded = a.load > c.load + 0.01, aero = s.role === 'aerobatic';
  $('stats').innerHTML = `<div class="w"><b>${fmt(a.empty + a.load + (s.engine === 'prop' ? 0.45 : 2.4) * (aero ? 0.6 : 1), 1)} t</b><span>${a.load > 0.05 ? fmt(a.load * 1000) + ' kg carried' : 'nothing carried'}</span>${more()}</div>`
    + row('Top speed', a.speed, c.speed, 3800, 'km/h') + row('Climb', a.climb, c.climb, 360, 'm/s') + row('Turn', a.turn, c.turn, 34, '°/s', 1) + row('Roll', a.roll, c.roll, 400, '°/s')
    + (aero ? '' : row('Radar return', a.seen, Math.min(a.seen, c.seen), 100, '%')) + (loaded ? '<small>Orange is what the load is costing you.</small>' : '');
}

// ---------------------------------------------------------------- render
function panel() {
  const p = preset(), tabs = TABS[p.klass];
  if (!tabs.some(([t]) => t === state.tab)) state.tab = 'engine';
  $('zones').innerHTML = tabs.map(([t, n]) => `<button role="tab" id="tab-${t}" data-tab="${t}" aria-selected="${t === state.tab}">${n}</button>`).join('');
  $('opts').innerHTML = options(spec(), state.tab);
  stats();
  $('pname').textContent = p.name; $('pblurb').textContent = p.blurb;
  $('classes').innerHTML = (['combat', 'aerobatic', 'delivery'] as Klass[]).map((k) => `<button data-class="${k}" aria-pressed="${k === p.klass}">${{ combat: 'Combat', aerobatic: 'Aerobatic', delivery: 'Delivery' }[k]}</button>`).join('');
  const ac = view.ac!; $('bDoors').hidden = !ac.bay.length; $('bGear').hidden = ac.fixedGear;
}
let thumbJob = 0; const thumbs = new Map<string, HTMLCanvasElement>();
function fleet() {
  const kl = preset().klass, box = $('fleet'), list = FLEET.filter((p) => p.klass === kl); box.textContent = '';
  for (const p of list) { const b = document.createElement('button'); b.dataset.id = p.id; b.setAttribute('aria-pressed', String(p.id === state.id)); const c = thumbs.get(p.id) ?? document.createElement('canvas'); if (!c.dataset.ok) { c.width = 320; c.height = 180; } thumbs.set(p.id, c); const s = document.createElement('span'); s.textContent = p.name; b.append(c, s); box.append(b); }
  box.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const job = ++thumbJob, next = () => { if (job !== thumbJob) return; const p = list.find((q) => !thumbs.get(q.id)!.dataset.ok); if (!p) return; if (!document.hidden) { const c = thumbs.get(p.id)!; view.snap(p.spec, c); c.dataset.ok = '1'; } setTimeout(next, 60); };
  setTimeout(next, 350);
}
function load(reframe: boolean) { view.show(spec(), reframe); panel(); }
function pick(id: string) { state.id = id; view.want.doors = true; $('bDoors').setAttribute('aria-pressed', 'true'); load(true); document.querySelectorAll<HTMLElement>('#fleet button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id))); save(); }
function set(k: string, v: unknown) {
  const s = { ...spec(), [k]: v } as any;
  if (s.kind === 'modular') { // choices that only make sense together
    if (k === 'engine') { const was = (spec() as Modular).engine; if (v === 'prop') s.loc = 'nose'; else if (was === 'prop') { s.loc = 'tail1'; if (s.wing === 'straight' || s.wing === 'biplane') s.wing = 'swept'; } }
    if (k === 'stealth' && v) { if (s.engine === 'prop') return; Object.assign(s, { livery: 'ram', canards: false }); if (s.fins === 'single' || s.fins === 'twin' || s.fins === 'ttail') s.fins = 'canted'; if (s.intake === 'nose') s.intake = 'cheek'; if (s.loc === 'wing' || s.loc === 'dorsal') s.loc = 'tail2'; }
    if (k === 'supercruise' && s.engine === 'prop') return;
  }
  state.specs[state.id] = s; load(false); save();
  const z = TABZ[state.tab]; if (z && k !== 'livery') view.flash(z);
}
const TABZ: Partial<Record<Tab, Zone>> = { engine: 'engine', aero: 'aero', weapons: 'weapons', defence: 'defence', radar: 'radar', special: 'special', show: 'show', cargo: 'cargo', gear: 'gear' };

/** A random but buildable set of upgrades. */
function shuffle(a: Spec): Spec {
  const r = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], yes = (p: number) => Math.random() < p, st = () => r([1, 2, 3] as const);
  if (a.kind === 'delivery') return { ...a, engine: st(), hold: st(), gear: r(a.frame === 'hopper' || a.frame === 'courier' ? ['wheels', 'tundra', 'floats', 'skis'] as const : a.frame === 'hauler' ? ['wheels', 'tundra'] as const : ['wheels'] as const), winglets: yes(0.5), livery: r(['post', 'bush', 'freight', 'metal', 'galah', 'navy']) };
  const jet = yes(0.7), combat = a.role === 'combat', stealth = combat && jet && yes(0.2);
  return { ...a, engine: jet ? r(ENGINES.slice(1)).id : 'prop', stage: st(), loc: jet ? (stealth ? r(['tail1', 'tail2'] as const) : r(['tail1', 'tail2', 'tail1', 'tail2', 'wing', 'dorsal'] as const)) : r(['nose', 'nose', 'nose', 'tail1', 'wing'] as const), intake: stealth ? r(['cheek', 'dorsal', 'chin'] as const) : r(INTAKES)[0],
    wing: jet ? r(WINGS.filter((w) => w[0] !== 'biplane'))[0] : r(['straight', 'biplane', 'straight', 'swept'] as const), fins: stealth ? r(['canted', 'vtail'] as const) : r(FINS)[0], canards: !stealth && yes(0.35), ventral: yes(0.3), seat: r(['fwd', 'mid', 'aft'] as const), sweep: Math.random(),
    gun: r(['none', 'mg', 'cannon', 'rotary'] as const), missile: r(['none', 'heat', 'radar', 'long'] as const), missiles: r([2, 4, 6]), bomb: r(['none', 'iron', 'guided', 'glide', 'rockets'] as const), bombs: r([2, 4]), tanks: yes(0.4), armour: yes(0.25), flares: yes(0.5), jammer: yes(0.3), turret: yes(0.25),
    radar: r([0, 1, 2, 3] as const), crew: r(['solo', 'solo', 'two', 'computer'] as const), stealth, supercruise: jet && yes(0.3), smoke: !combat, livery: stealth ? 'ram' : r(Object.keys(LIVERIES).filter((k) => !['post', 'freight', 'ram'].includes(k))) };
}

async function boot() {
  await wait(12);
  await Promise.race([Promise.all(['400 40px "Saira Stencil One"', '600 20px "Saira Variable"'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  await wait(28, 'Painting panels');
  const mobile = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;
  try { view = new Viewer($('stage'), mobile); } catch { $('waitText').textContent = 'This browser could not start 3D graphics (WebGL).'; return; }
  await wait(70, 'Bolting on the wings');
  view.onPick = (z) => { const t = (z === 'body' ? (preset().klass === 'delivery' ? 'paint' : 'aero') : z) as Tab; if (TABS[preset().klass].some(([q]) => q === t)) { state.tab = t; panel(); } if (z !== 'body') view.flash(z); };
  const still = (window as any).__still; // tests drive frames by hand
  load(true); if (!still) fleet();
  await wait(100);
  if (!still) view.start();
  const w = $('wait'); w.style.opacity = '0'; w.style.pointerEvents = 'none'; setTimeout(() => (w.hidden = true), 450);

  $('zones').onclick = (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as Tab; if (!t) return; state.tab = t; panel(); $(`tab-${t}`).focus(); $('opts').scrollTop = 0; $('scroll').scrollTop = 0; const z = TABZ[t]; view.frameUp(0.9, z ?? 'all'); if (z) view.flash(z); };
  $('opts').onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.id === 'reset') { delete state.specs[state.id]; load(true); save(); return; }
    if (b.dataset.k) { const { k, v } = b.dataset, top = [$('opts').scrollTop, $('scroll').scrollTop]; set(k!, JSON.parse(v!)); $('opts').scrollTop = top[0]; $('scroll').scrollTop = top[1]; document.querySelector<HTMLElement>(`#opts [data-k="${k}"][aria-pressed=true]`)?.focus({ preventScroll: true }); }
  };
  $('opts').oninput = (e) => { const t = e.target as HTMLInputElement; if (t.id === 'sweep') { const s = { ...spec(), sweep: +t.value } as Modular; state.specs[state.id] = s; view.spec = s; view.poke(); save(); } };
  $('stats').onclick = (e) => { if ((e.target as HTMLElement).id !== 'more') return; $('stats').classList.toggle('open'); stats(); $('more').focus({ preventScroll: true }); };
  $('classes').onclick = (e) => { const k = (e.target as HTMLElement).dataset.class; if (!k || k === preset().klass) return; state.id = FLEET.find((p) => p.klass === k)!.id; state.tab = 'engine'; pick(state.id); fleet(); };
  $('fleet').onclick = (e) => { const id = (e.target as HTMLElement).closest('button')?.dataset.id; if (id) pick(id); };
  $<HTMLInputElement>('explode').oninput = (e) => { view.want.explode = +(e.target as HTMLInputElement).value; view.poke(); };
  const tog = (id: string, k: 'engine' | 'gearUp' | 'doors') => { $(id).setAttribute('aria-pressed', String(view.want[k])); $(id).onclick = () => { view.want[k] = !view.want[k]; $(id).setAttribute('aria-pressed', String(view.want[k])); view.poke(); }; };
  tog('bEngine', 'engine'); tog('bGear', 'gearUp'); tog('bDoors', 'doors');
  $('bXray').onclick = () => { view.xray(!view.want.xray); $('bXray').setAttribute('aria-pressed', String(view.want.xray)); };
  $('bShuffle').onclick = () => { state.specs[state.id] = shuffle(spec()); load(true); save(); };
}
(window as any).__pp = { get view() { return view; }, state, pick, set, load, shuffle, FLEET };
boot();
export type { Delivery };
