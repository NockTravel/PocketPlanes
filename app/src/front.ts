// The war as it stands: where everything is, what has been found, what has been destroyed, and who holds the sky.
// Kept between flights, so one plane can look, the next can strike, and a delivery after that gets through.
import * as THREE from 'three';
import { FARP, FARP2, RUN, SHIP, STRIPS, crossing, height, river, valley } from './land';

const KEY = 'pocket-planes-war', clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export interface Front {
  /** deals the places out */ seed: number; /** sites on the map */ found: string[]; /** sites destroyed */ gone: string[];
  /** their submarine is sunk, so our ship can come up the coast */ sub: boolean; /** how many fighters they can put up, 0 to 1 */ air: number; /** their radar plane is down for this many more missions */ blind: number;
  /** how many times the front has moved */ level: number; /** missions flown since they last rebuilt something */ days: number; /** the forward base has been stocked */ stocked: boolean; /** missions won since the front last moved */ done: string[]; /** a second strip by the river, and the channel north swept for the carrier */ river: boolean; channel: boolean; /** where our ship is asked to sit: 1 off the front, 2 far north */ station: 1 | 2;
}
const FRESH = (): Front => ({ seed: 1, found: [], gone: [], sub: false, air: 0.8, blind: 0, level: 0, days: 0, stocked: false, done: [], river: false, channel: false, station: 1 });
const load = (): Front => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? ''); if (s && Number.isFinite(s.seed) && Array.isArray(s.found)) return { ...FRESH(), ...s, gone: Array.isArray(s.gone) ? s.gone : [] }; } catch { /* first time, or no storage */ } return FRESH(); };
export const front: Front = load();
export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(front)); } catch { /* fine without it */ } };
export const restart = () => { Object.assign(front, FRESH(), { seed: (front.seed % 9973) + 1 + Math.floor(Math.random() * 40) }); keep(); };

/** Every site, its name on the map, and how far its missiles reach. */
export const SITES: { id: string; name: string; reach: number; sea?: boolean }[] = [
  { id: 'sam0', name: 'Missile site', reach: 7600 }, { id: 'sam1', name: 'Missile site', reach: 7600 }, { id: 'sam2', name: 'Missile site', reach: 4800 }, { id: 'sam3', name: 'Missile site', reach: 4800 },
  { id: 'bunker', name: 'Bunker', reach: 0 }, { id: 'depot0', name: 'Depot', reach: 0 }, { id: 'depot1', name: 'Depot', reach: 0 },
  { id: 'carrier', name: 'Carrier', reach: 4400, sea: true }, { id: 'ship0', name: 'Ship', reach: 5600, sea: true }, { id: 'ship1', name: 'Ship', reach: 5600, sea: true },
];
export const LAND = SITES.filter((s) => !s.sea).map((s) => s.id);
/** These hold the near bank. With all of them gone the forward base opens. */
export const LINE = ['sam2', 'sam3', 'depot0'];
export const dead = (id: string) => front.gone.includes(id);
export const farpOpen = () => LINE.every(dead);
export const lineLeft = () => LINE.filter((i) => !dead(i)).length;
export const samsLeft = () => SITES.filter((s) => s.reach && !s.sea && !dead(s.id)).length;
/** Puts our ship where it belongs: level with the runway when just flying about, otherwise back out of the submarine's way, off the front, or far north. */
export function sail(war: boolean) { SHIP.z = !war ? 0 : !front.sub ? -4500 : front.station === 2 && front.channel ? 15500 : 7500; }
/** What they fly. It goes by how many fronts you have won, never by what you fly, so a better plane is a real advantage. It stops getting harder at the last one. */
export interface Era { says: string; kinds: ('swept' | 'dart' | 'twin')[]; /** flat out, m/s */ top: number; hp: number; /** how hard they turn and how little they scare */ skill: number }
export const ERAS: Era[] = [
  { says: 'Old swept-wing jets with green pilots', kinds: ['swept'], top: 140, hp: 5, skill: 0.85 },
  { says: 'Swept-wing jets and a few deltas', kinds: ['swept', 'swept', 'dart'], top: 205, hp: 6, skill: 0.94 },
  { says: 'Fast deltas', kinds: ['dart'], top: 265, hp: 7, skill: 1.03 },
  { says: 'Deltas and the first big twins', kinds: ['dart', 'dart', 'twin'], top: 305, hp: 8, skill: 1.12 },
  { says: 'Big twins with their best pilots', kinds: ['twin'], top: 335, hp: 9, skill: 1.2 },
];
export const tier = () => Math.min(front.level, ERAS.length - 1);
export const era = () => ERAS[tier()];
/** For winning a whole front, so the next plane is in reach by the time theirs get better. */ export const prize = (level: number) => 500 + 250 * Math.min(level, 4);
/** Enemy fighters about today. */
export const fighters = () => Math.max(0, Math.round(front.air * (4 + tier() * 0.7) * (dead('carrier') ? 0.5 : 1)));
export const OPS = ['Operation Wattle', 'Operation Banksia', 'Operation Ironbark', 'Operation Mallee', 'Operation Stringybark', 'Operation Bottlebrush'];
export const opName = () => OPS[front.level % OPS.length];

export interface Layout { at: Record<string, THREE.Vector3>; turn: Record<string, number>; /** where the fleet patrols, and where the submarine circles */ fleet: THREE.Vector3; lair: THREE.Vector3; lairA: number; /** our people cut off past the river */ camp: THREE.Vector3 }
let last: { seed: number; l: Layout } | null = null;
/** Same seed, same places. */
export function layout(): Layout {
  if (last?.seed === front.seed) return last.l; let k = front.seed * 7919 + 17; const rnd = () => { k = (k * 48271) % 2147483647; return k / 2147483647; }; for (let i = 0; i < 5; i++) rnd(); const used: THREE.Vector3[] = [], at: Layout['at'] = {}, turn: Layout['turn'] = {};
  for (const id of LAND) { // the flattest, highest spot of a few that isn't in a river or on top of another site
    const s = SITES.find((q) => q.id === id)!; let best: THREE.Vector3 | null = null, top = -1e9;
    for (let n = 0, ok = 0; n < 90 && ok < 5; n++) { const x = -1300 + rnd() * 8800, z = (s.reach > 6000 ? 12300 : 9600) + rnd() * 5600, y = height(x, z), tilt = Math.max(...[[40, 0], [-40, 0], [0, 40], [0, -40]].map(([a, b]) => Math.abs(height(x + a, z + b) - y))); if (y < 12 || y > 460 || tilt > 9 || valley(x, z) < 420 || used.some((u) => Math.hypot(u.x - x, u.z - z) < 1500)) continue; ok++; const w = (s.reach ? y : -y) - tilt * 10; if (w > top) { top = w; best = new THREE.Vector3(x, y, z); } }
    best ??= new THREE.Vector3(1200 + used.length * 900, 0, 12000); best.y = Math.max(0, height(best.x, best.z)); at[id] = best; turn[id] = Math.PI + (rnd() - 0.5) * 0.8; used.push(best);
  }
  const fleet = new THREE.Vector3(-8800 - rnd() * 1800, 0, 22500 + rnd() * 2500), lair = new THREE.Vector3(SHIP.x + 900 + rnd() * 1600, 0, 4200 + rnd() * 2600), lairA = rnd() * 6;
  // the camp: flat ground this side of the nearest short-range missile site, well inside its reach
  const s = at.sam2.z < at.sam3.z ? at.sam2 : at.sam3; let camp = new THREE.Vector3(s.x, 0, s.z - 2600), low = 1e9; for (let n = 0; n < 60; n++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 2, r = 1700 + rnd() * 1600, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, y = height(x, z), tilt = Math.max(...[[60, 0], [-60, 0], [0, 60], [0, -60]].map(([i, j]) => Math.abs(height(x + i, z + j) - y))), c = tilt + (valley(x, z) < 300 ? 50 : 0) + (y < 10 || y > 420 ? 60 : 0); if (c < low) { low = c; camp = new THREE.Vector3(x, y, z); } } camp.y = Math.max(0, height(camp.x, camp.z));
  const l = { at, turn, fleet, lair, lairA, camp }; last = { seed: front.seed, l }; return l;
}

/** Their side between missions: fighters come back slowly, and now and then something gets rebuilt. Returns what to tell the pilot. */
export function pass(): string[] {
  const said: string[] = []; front.days++; front.blind = Math.max(0, front.blind - 1); front.air = clamp(front.air + 0.09, 0, 1);
  if (front.days >= 4) { front.days = 0; const land = front.gone.filter((i) => LAND.includes(i) && !(farpOpen() && LINE.includes(i))); if (land.length && land.length < LAND.length) { const id = land[0]; front.gone = front.gone.filter((i) => i !== id); said.push(`They have rebuilt a ${SITES.find((s) => s.id === id)!.name.toLowerCase()}.`); } }
  if (LAND.every(dead)) { front.level++; Object.assign(front, { seed: (front.seed % 9973) + 7, found: [], gone: [], sub: false, air: clamp(0.7 + front.level * 0.06), blind: 0, days: 0, stocked: false, done: [], river: false, channel: false, station: 1 }); said.push(`The front has moved. ${opName()} begins, with everything in a new place.`); }
  keep(); return said;
}

export interface Pin { p: THREE.Vector3; text: string; col?: string }
/** Everything known so far, north to the right. me is your plane, if you are up. */
export function chart(cv: HTMLCanvasElement, me: { pos: THREE.Vector3; heading: number } | null = null, pins: Pin[] = [], moved?: (id: string) => THREE.Vector3 | null) {
  const L = layout(), D = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 340, Z0 = -6200, Z1 = 28600, X0 = -11800, X1 = 8600, k = w / (Z1 - Z0), h = Math.round((X1 - X0) * k), c = cv.getContext('2d')!; cv.width = w * D; cv.height = h * D; cv.style.height = h + 'px'; c.setTransform(D, 0, 0, D, 0, 0);
  const N = 3, px = (z: number) => (z - Z0) * k, py = (x: number) => (X1 - x) * k, held = farpOpen() ? 16500 : 10800 - 500 * lineLeft(); for (let i = 0; i < w; i += N) for (let j = 0; j < h; j += N) { const z = Z0 + (i + N / 2) / k, x = X1 - (j + N / 2) / k, y = height(x, z), sh = clamp(0.5 + (height(x + 130, z - 130) - y) / 160), red = y >= 0 && z > held + 500 * Math.sin(x * 0.0011) ? 34 : 0; c.fillStyle = y < 0 ? '#2f7f8f' : `rgb(${Math.round(70 + y * 0.16 + sh * 60 + red)},${Math.round(98 + y * 0.1 + sh * 56 - red * 0.6)},${Math.round(60 + y * 0.12 + sh * 30 - red * 0.2)})`; c.fillRect(i, j, N + 0.8, N + 0.8); }
  const line = (P: [number, number][], col: string, lw: number, dash: number[] = []) => { c.beginPath(); c.setLineDash(dash); P.forEach(([x, z], i) => (i ? c.lineTo(px(z), py(x)) : c.moveTo(px(z), py(x)))); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.setLineDash([]); }, rg = (a: number, b: number, s: number) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
  line(rg(Z0, Z1, 400).map((z) => [river(z), z]), '#59b5c4', 1.6); line(rg(-2300, X1, 400).map((x) => [x, crossing(x)]), '#59b5c4', 1.6); line(rg(-2300, X1, 300).map((x) => [x, held + 500 * Math.sin(x * 0.0011)]), '#ff8a6b', 2, [5, 4]); line([[0, RUN - 900], [0, RUN + 900]], '#f5f1e4', 3); line([[FARP.x, STRIPS.dirt.z0], [FARP.x, STRIPS.dirt.z1]], '#e8c79a', 2.6);
  const boxes: [number, number, number][] = [], T = (t: string, x: number, y: number, col = '#f5f1e4', al: CanvasTextAlign = 'center') => { c.font = '600 13px "Saira Variable",Saira,Arial,sans-serif'; c.textAlign = al; const half = c.measureText(t).width / 2, mid = clamp(al === 'left' ? x + half : x, half + 4, w - half - 4); if (boxes.some(([a, b, q]) => Math.abs(a - mid) < q + half + 3 && Math.abs(b - y) < 14)) return; boxes.push([mid, y, half]); x = al === 'left' ? mid - half : mid; c.lineWidth = 3; c.strokeStyle = 'rgba(8,30,30,.75)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }, dot = (p: THREE.Vector3, col: string, r = 3.5) => { c.beginPath(); c.arc(px(p.z), py(p.x), r, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(8,30,30,.8)'; c.lineWidth = 1.5; c.stroke(); };
  const spot = (id: string) => moved?.(id) ?? (id === 'carrier' ? L.fleet : id === 'ship0' ? L.fleet.clone().add(new THREE.Vector3(620, 0, 380)) : id === 'ship1' ? L.fleet.clone().add(new THREE.Vector3(-640, 0, -420)) : L.at[id]), seen = SITES.filter((s) => front.found.includes(s.id) || dead(s.id));
  for (const s of seen) if (s.reach && !dead(s.id)) { const p = spot(s.id); c.beginPath(); c.arc(px(p.z), py(p.x), s.reach * k, 0, 7); c.fillStyle = 'rgba(255,75,51,.13)'; c.fill(); c.strokeStyle = 'rgba(255,110,80,.75)'; c.lineWidth = 1; c.stroke(); }
  for (const q of pins) { const x = px(q.p.z), y = py(q.p.x), col = q.col ?? '#ffd257'; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(8,30,30,.85)'; c.lineWidth = 1.5; c.stroke(); T(q.text, x, y - 11, col); }
  dot(new THREE.Vector3(SHIP.x, 0, SHIP.z), '#8fd8ff', 4); T('Our ship', px(SHIP.z) + 8, py(SHIP.x) + 4, '#f5f1e4', 'left'); T('Runway', px(RUN), py(0) - 8); if (front.river) { line([[FARP2.x, STRIPS.river.z0], [FARP2.x, STRIPS.river.z1]], '#e8c79a', 2.6); T('River strip', px(FARP2.z), py(FARP2.x) + 18); } T(farpOpen() ? 'Forward base' : 'Forward base, shut', px(FARP.z), py(FARP.x) + 18, farpOpen() ? '#f5f1e4' : 'rgba(245,241,228,.7)'); let boat = false;
  for (const s of seen) { const p = spot(s.id), off = dead(s.id); if (off) { const x = px(p.z), y = py(p.x); c.strokeStyle = '#1c2324'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - 4, y - 4); c.lineTo(x + 4, y + 4); c.moveTo(x + 4, y - 4); c.lineTo(x - 4, y + 4); c.stroke(); } else dot(p, s.reach ? '#ff4b33' : '#ffd257', s.id === 'carrier' ? 5 : 3.5); if (s.sea) { if (!boat) T('Their fleet', px(p.z), py(p.x) + 18); boat = true; } else if (!off) T(s.name === 'Missile site' ? 'Missiles' : s.name, px(p.z), py(p.x) - 8); }
  if (me) { c.save(); c.translate(px(me.pos.z), py(me.pos.x)); c.rotate(-me.heading); c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, 6); c.lineTo(-3, 0); c.lineTo(-6, -6); c.closePath(); c.fillStyle = '#ff7d33'; c.fill(); c.strokeStyle = '#0c302f'; c.lineWidth = 1.5; c.stroke(); c.restore(); }
}
