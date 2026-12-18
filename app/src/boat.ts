// Getting back aboard: the lens with the moving ball, the landing officer who talks you down, and a grade for every pass.
// Warbirds get a man with two paddles instead, and modern planes also get boxes in the sky to fly through.
import * as THREE from 'three';
import { SHIP } from './land';
import { normalise } from './modular';
import { normalisePatrol } from './patrol';
import type { Flight } from './flight';
import { far } from './units';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** The path down: a slope of 1 in 17 that ends between the second and third wires. */
export const SLOPE = 0.06, TOUCH = { x: SHIP.x + SHIP.strip, y: SHIP.y, get z() { return SHIP.z - 86; } };
export type Aid = 'paddles' | 'ball' | 'boxes';
export interface Pass { /** metres to the wires */ d: number; /** degrees above the path, and metres right of the line */ up: number; side: number; /** share of the right speed you are over or under, and that speed in m/s */ fast: number; speed: number; /** go round */ wave: boolean }

export class Boat {
  /** the approach being flown, or null */ now: Pass | null = null; private told = 0; private called = false; private waved = false; private n = 0; private sum = { up: 0, side: 0, fast: 0, bias: 0 }; /** how the last pass went */ last = '';
  constructor(private f: Flight) {}
  get aid(): Aid { const s = this.f.spec; if (s.kind === 'patrol') return normalisePatrol(s).engine > 1 ? 'boxes' : 'ball'; const m = s.kind === 'modular' ? normalise(s) : null; return !m || m.body === 3 ? 'boxes' : m.body === 1 ? 'paddles' : 'ball'; }
  get hint() { return { paddles: 'Watch the man with the paddles: arms high means you are high, arms low means low', ball: 'Keep the orange ball level with the green lights', boxes: 'Fly through the green boxes, then keep the ball level' }[this.aid]; }
  private voice() { return this.aid === 'paddles' ? 'Paddles: ' : 'Landing officer: '; }
  reset() { this.now = null; this.called = this.waved = false; this.n = 0; this.told = 0; this.sum = { up: 0, side: 0, fast: 0, bias: 0 }; }
  update(dt: number) {
    const f = this.f, s = f.sim; if (f.ops !== 'carrier' || f.site !== 'ship' || s.onGround || s.end || !f.input.gearDown) { if (this.now && !s.onGround) this.reset(); else this.now = null; return; }
    const d = TOUCH.z - s.pos.z, side = TOUCH.x - s.pos.x, rise = s.pos.y - s.h0 - TOUCH.y; // +x is to port, so right of the line is the other way
    if (d < -40 || d > 9500 || Math.abs(side) > 300 + d * 0.5 || Math.abs(s.heading) > 1) { if (this.now) this.reset(); return; }
    const up = ((Math.atan2(rise, Math.max(d, 25)) - Math.atan(SLOPE)) * 180) / Math.PI, speed = s.stall(1) * 1.24, fast = s.speed / speed - 1; this.now = { d, up: clamp(up, -9, 9), side, fast, speed, wave: this.waved };
    if (up > 4 && this.waved) { this.reset(); return; }
    if (d > 1500 || d < 0) return;
    const k = clamp(d / 500, 0.35, 1); this.n++; this.sum.up += Math.abs(up) * k; this.sum.bias += up * k; this.sum.side += Math.abs(side); this.sum.fast += Math.abs(fast);
    const say = (t: string, gap = 2.3) => { this.told = gap; f.say(this.voice() + t, 2.2); }; this.told -= dt;
    if (!this.called) { this.called = true; say(this.aid === 'paddles' ? "I have you. Follow my arms" : 'call the ball', 3); return; }
    if (!this.waved && d < 420 && d > 60 && (up < -1.15 || Math.abs(side) > 15 || fast > 0.3 || f.tooHeavy > 0.05)) { this.waved = true; say(`wave off, wave off! ${f.tooHeavy > 0.05 ? 'Too heavy' : up < -1.15 ? 'Too low' : fast > 0.3 ? 'Too fast' : 'Not lined up'}. Full throttle`, 5); return; }
    if (this.told > 0 || this.waved || d < 70) return;
    if (up < -0.75) say(d < 700 ? 'power, power!' : 'you are low. Add power'); else if (side > 9) say('come left'); else if (side < -9) say('come right'); else if (up > 0.8) say('you are high. Ease it down'); else if (fast < -0.07) say('you are slow. Add power'); else if (fast > 0.13) say('you are fast. Less power'); else if (up < -0.4) say('a little low'); else if (up > 0.45) say('a little high');
  }
  /** Marks the pass that just ended in the wires. */
  grade(wire: number) {
    const n = Math.max(1, this.n), up = this.sum.up / n, side = this.sum.side / n, fast = this.sum.fast / n, score = up / 0.5 + side / 6 + fast / 0.07, worst = Math.max(up / 0.5, side / 6, fast / 0.07);
    const mark = this.n < 20 ? 'Fair' : score < 1.25 && wire === 3 ? 'Perfect' : score < 1.9 ? 'Good' : score < 3.4 ? 'Fair' : 'Rough', why = mark === 'Perfect' || worst < 0.55 || this.n < 20 ? '' : worst === up / 0.5 ? (this.sum.bias > 0 ? '. A bit high on the way in' : '. A bit low on the way in') : worst === side / 6 ? '. Line up earlier next time' : '. Watch your speed';
    this.last = mark; this.reset(); return `Wire ${wire}. ${mark} pass${why}`;
  }
}

const GREEN = '#7dff9c', AMBER = '#ffb02e', RED = '#ff4b33', INK = '#f5f1e4';
type Path = (d: () => void, c?: string, l?: number) => void; type Text = (t: string, x: number, y: number, s: number, c?: string, a?: CanvasTextAlign) => void;
/** The same lights you would see beside the deck, big enough to read on a phone. */
export function drawPass(c: CanvasRenderingContext2D, f: Flight, p: Pass, w: number, h: number, P: Path, T: Text) {
  const aid = f.boat.aid, at = (v: THREE.Vector3) => f.project(v, w, h), tall = w < h, x = tall ? 46 : 52, y = tall ? (f.inside ? h * 0.425 : h * 0.37) : h * 0.58, blink = Math.sin(f.time * 14) > 0, v = clamp(p.up / 1.1, -1, 1);
  if (aid === 'boxes') { // a tunnel down the last two miles
    let n = 0; const s = f.sim; for (let d = Math.floor((p.d - 130) / 420) * 420; d >= 200 && n < 5; d -= 420, n++) { if (d > 4200) { d = Math.min(d, 4200 + 420); continue; } const r = 13 + d * 0.011, cy = TOUCH.y + s.h0 + d * SLOPE, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(new THREE.Vector3(TOUCH.x + i * r * 1.35, cy + j * r, TOUCH.z - d))); if (q.some((k) => !k)) continue; const C = q as { x: number; y: number }[]; c.globalAlpha = n === 0 ? 1 : 0.75 - n * 0.12; P(() => { C.forEach((k, i) => (i ? c.lineTo(k.x, k.y) : c.moveTo(k.x, k.y))); c.closePath(); }, '#8ff0c4', n === 0 ? 2.4 : 1.6); }
    c.globalAlpha = 1;
  }
  c.fillStyle = 'rgba(8,24,24,.62)'; c.beginPath(); c.roundRect(x - 38, y - 58, 76, 116, 10); c.fill();
  const dot = (a: number, b: number, r: number, col: string) => { c.beginPath(); c.arc(a, b, r, 0, 7); c.fillStyle = col; c.fill(); };
  if (aid === 'paddles') { // the batsman
    const t = f.time * 9, over = p.wave ? Math.sin(t) * 0.5 : 0, cut = !p.wave && p.d < 70, lean = clamp(p.side / 22, -1, 1) * 0.3, sh = y - 12; c.save(); c.translate(x, y); c.rotate(p.wave ? 0 : lean); c.translate(-x, -y); c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, sh); c.lineTo(x, y + 18); c.lineTo(x - 8, y + 42); c.moveTo(x, y + 18); c.lineTo(x + 8, y + 42); c.stroke(); dot(x, sh - 13, 7, INK);
    for (const q of [1, -1]) { const a = p.wave ? -1.1 + over * q : cut ? (q > 0 ? 0.9 : -0.35) : -v * 0.85, ex = x + q * Math.cos(a) * 20, ey = sh + Math.sin(a) * 20; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(x, sh); c.lineTo(ex, ey); c.stroke(); dot(ex + q * Math.cos(a) * 7, ey + Math.sin(a) * 7, 8, p.wave ? RED : '#ff7d33'); } c.restore(); c.lineCap = 'butt';
  } else { // the lens: green bars either side, and a ball that climbs when you are high and sinks when you are low
    for (const q of [1, -1]) for (const k of [16, 27]) dot(x + q * k, y, 4.6, p.wave ? 'rgba(125,255,156,.18)' : GREEN); for (let i = -2; i <= 2; i++) dot(x, y + i * 19, 7.5, i === 2 ? 'rgba(255,75,51,.2)' : 'rgba(255,176,46,.16)');
    if (p.wave) { for (const q of [1, -1]) for (const k of [-40, -22, 22, 40]) dot(x + q * 21, y + k, 6.5, blink ? RED : 'rgba(255,75,51,.2)'); } else { const by = y - v * 38, red = v < -0.8; c.shadowColor = red ? RED : AMBER; c.shadowBlur = 12; dot(x, by, 8.5, red ? (blink ? RED : '#8f2a1c') : AMBER); c.shadowBlur = 0; }
  }
  const word = p.wave ? 'Go round' : v > 0.4 ? 'High' : v < -0.4 ? 'Low' : 'On path'; T(word, x, y + 76, 15, p.wave || v < -0.8 ? '#ffb0a3' : INK, 'center');
  // speed: the three lights beside the sight. Arrow down when slow, ring when right, arrow up when fast
  const sx = x + 52, slow = p.fast < -0.045, quick = p.fast > 0.07, ok = !slow && !quick, off = 'rgba(245,241,228,.28)'; P(() => { c.moveTo(sx - 8, y - 26); c.lineTo(sx, y - 17); c.lineTo(sx + 8, y - 26); }, slow ? GREEN : off, 3.2); P(() => { c.arc(sx, y, 7, 0, 7); }, ok ? AMBER : off, 3.2); P(() => { c.moveTo(sx - 8, y + 26); c.lineTo(sx, y + 17); c.lineTo(sx + 8, y + 26); }, quick ? RED : off, 3.2); if (!ok) T(slow ? 'Slow' : 'Fast', sx + 14, y + (slow ? -17 : 27), 14, INK, 'left');
  // line-up: the mark is where the deck is
  const ly = y + 92, L = 30, m = clamp(-p.side / 30, -1, 1); P(() => { c.moveTo(x - L, ly); c.lineTo(x + L, ly); }, 'rgba(245,241,228,.5)', 1.6); P(() => { c.moveTo(x, ly - 5); c.lineTo(x, ly + 5); }, INK, 1.6); P(() => { c.moveTo(x + m * L, ly - 6); c.lineTo(x + m * L + 5, ly); c.lineTo(x + m * L, ly + 6); c.lineTo(x + m * L - 5, ly); c.closePath(); }, Math.abs(p.side) < 7 ? '#8ff0c4' : AMBER, 2.4); T(far(p.d), x, ly + 23, 14, INK, 'center');
}
