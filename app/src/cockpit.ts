// Flight controls and head-up display. Left thumb: stick, centred wherever it lands. Right thumb: throttle that stays put, plus fire.
import * as THREE from 'three';
import { Flight, type Start } from './flight';
import { ground } from './land';
import type { Viewer } from './viewer';
import { build } from './viewer';
import type { Spec } from './specs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const R = 64, INK = '#f5f1e4', HOT = '#ff7d33', RED = '#ff4b33', SHADE = 'rgba(8,30,30,.62)';
const KEY = 'pocket-planes-fly';

export class Cockpit {
  f: Flight; private g: CanvasRenderingContext2D; private W = 1; private H = 1; private dpr = 1; private stick: { id: number; x: number; y: number; px: number; py: number } | null = null; private keys = new Set<string>(); private off = new AbortController();
  private push = false; private kr = 0; private kp = 0; private slow = 0; private pr: number; private pr0: number; private shown = ''; private thr = -1; private heat = -1; private menu = true; private ended = 0; private frames = 0;
  constructor(private view: Viewer, spec: Spec, private name: string, mobile: boolean, private leave: () => void) {
    this.pr = this.pr0 = view.renderer.getPixelRatio(); if (mobile) { this.pr = Math.min(this.pr, 1.5); view.renderer.setPixelRatio(this.pr); }
    this.f = new Flight(view.renderer, view.kit, (s) => build(s, view.kit), spec, mobile); this.f.paused = true;
    try { this.push = localStorage.getItem(KEY) === 'push'; } catch { /* default is fine */ }
    this.g = $<HTMLCanvasElement>('hud').getContext('2d')!; this.wire(); this.card(true); this.buttons();
  }
  async ready() { const r = this.view.renderer; await Promise.race([r.compileAsync(this.f.scene, this.f.cam), new Promise((q) => setTimeout(q, 5000))]).catch(() => {}); this.view.takeover = (dt) => this.frame(dt); }

  // ---------------------------------------------------------------- input
  private wire() {
    const s = { signal: this.off.signal }, fly = $('fly'), thr = $('thr');
    fly.addEventListener('pointerdown', (e) => {
      if (this.menu || (e.target as HTMLElement).closest('button,#thr,#card') || this.stick) return; e.preventDefault();
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY }; try { fly.setPointerCapture(e.pointerId); } catch { /* scripted pointers */ } this.drawStick();
    }, s);
    fly.addEventListener('pointermove', (e) => { const k = this.stick; if (!k || e.pointerId !== k.id) return; k.px = e.clientX; k.py = e.clientY; const dx = k.px - k.x, dy = k.py - k.y, d = Math.hypot(dx, dy); if (d > R) { k.x += dx * (1 - R / d); k.y += dy * (1 - R / d); } this.drawStick(); }, s);
    const up = (e: PointerEvent) => { if (this.stick?.id === e.pointerId) { this.stick = null; this.drawStick(); } };
    fly.addEventListener('pointerup', up, s); fly.addEventListener('pointercancel', up, s);
    // throttle: slide from wherever it is, so the thumb never makes it jump
    let t: { id: number; y: number; v: number } | null = null;
    thr.addEventListener('pointerdown', (e) => { e.preventDefault(); t = { id: e.pointerId, y: e.clientY, v: this.f.input.throttle }; try { thr.setPointerCapture(e.pointerId); } catch { /* scripted pointers */ } }, s);
    thr.addEventListener('pointermove', (e) => { if (t && e.pointerId === t.id) this.f.input.throttle = clamp(t.v + (t.y - e.clientY) / (thr.clientHeight - 48)); }, s);
    const tu = () => { t = null; }; thr.addEventListener('pointerup', tu, s); thr.addEventListener('pointercancel', tu, s);
    thr.addEventListener('keydown', (e) => { const d = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key]; if (d) { this.f.input.throttle = clamp(this.f.input.throttle + d); e.preventDefault(); e.stopPropagation(); } }, s);
    const gun = $('gun'), on = (v: boolean) => (e: Event) => { e.preventDefault(); this.f.gunOn = v; gun.classList.toggle('on', v); };
    gun.addEventListener('pointerdown', (e) => { try { gun.setPointerCapture(e.pointerId); } catch { /* scripted pointers */ } on(true)(e); }, s); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) gun.addEventListener(k, on(false), s);
    $('drop').addEventListener('pointerdown', (e) => { e.preventDefault(); this.f.fire(); }, s);
    $('swap').addEventListener('click', () => this.f.swap(), s);
    $('wheels').addEventListener('click', () => this.gear(), s);
    $('pause').addEventListener('click', () => this.card(true), s);
    $('card').addEventListener('click', (e) => this.choose((e.target as HTMLElement).closest('button')), s);
    fly.addEventListener('touchstart', (e) => { if (!(e.target as HTMLElement).closest('button,#card')) e.preventDefault(); }, { ...s, passive: false }); // stops the page panning or selecting under the thumbs
    fly.addEventListener('contextmenu', (e) => e.preventDefault(), s);
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'p') { if (this.menu && !this.f.sim.end && this.frames) this.resume(); else this.card(true); return; }
      if (this.menu) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (['ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys.add(k);
      if (k === ' ') this.f.gunOn = true; if (k === 'f') this.f.fire(); if (k === 'q') this.f.swap(); if (k === 'g') this.gear();
    }, s);
    addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; this.keys.delete(k); if (k === ' ') this.f.gunOn = false; }, s);
    addEventListener('blur', () => { this.keys.clear(); this.f.gunOn = false; }, s);
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.menu) this.card(true); }, s);
  }
  private gear() { const f = this.f; if (f.sim.onGround) { f.say('Wheels stay down on the ground', 2); return; } if (f.ac.fixedGear) return; f.input.gearDown = !f.input.gearDown; }
  private drawStick() { const k = this.stick, b = $('stick'); b.hidden = !k; if (!k) return; const r = $('fly').getBoundingClientRect(); b.style.transform = `translate(${k.x - r.left - R}px,${k.y - r.top - R}px)`; (b.firstElementChild as HTMLElement).style.transform = `translate(${k.px - k.x}px,${k.py - k.y}px)`; }
  private read(dt: number) {
    const i = this.f.input, K = this.keys, has = (...k: string[]) => k.some((q) => K.has(q)), up = this.push ? -1 : 1;
    const x = +has('ArrowRight', 'd') - +has('ArrowLeft', 'a'), y = +has('ArrowDown') - +has('ArrowUp'), to = (a: number, b: number) => a + clamp(b - a, -dt * (b ? 2.1 : 6), dt * (b ? 2.1 : 6)); this.kr = to(this.kr, x); this.kp = to(this.kp, y);
    if (has('w')) i.throttle = clamp(i.throttle + dt * 0.55); if (has('s')) i.throttle = clamp(i.throttle - dt * 0.55); i.brake = has('b');
    if (this.stick) { const k = this.stick, sx = (k.px - k.x) / R, sy = (k.py - k.y) / R, dz = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.08) / 0.88); i.roll = dz(sx); i.pitch = dz(sy) * up; i.free = false; }
    else { i.roll = this.kr; i.pitch = this.kp * up; i.free = !x && !y && Math.abs(this.kr) < 0.02 && Math.abs(this.kp) < 0.02; }
  }

  // ---------------------------------------------------------------- start, pause and crash card
  private card(open: boolean) {
    this.menu = open; this.f.paused = open; this.f.gunOn = false; this.stick = null; this.drawStick(); this.keys.clear(); $('card').hidden = !open; $('fly').classList.toggle('menu', open); if (!open) { this.f.say(this.f.note.text); return; }
    const end = this.f.sim.end, fresh = !this.frames, touch = matchMedia('(pointer:coarse)').matches;
    const how = touch ? 'Left thumb: touch anywhere for the stick. Right thumb: throttle and fire. The thin bar beside the throttle is engine heat.' : 'Arrows fly, W and S set the throttle, Space fires guns, F fires stores, Q swaps, G moves the wheels. Or drag anywhere for the stick. The thin bar beside the throttle is engine heat.';
    $('card').innerHTML = `<h2>${end ? end.title : fresh ? this.name : 'Paused'}</h2><p>${end ? end.text : how}</p>`
      + (!end && !fresh ? '<button class="go" data-a="resume">Keep flying</button>' : '')
      + `<div class="from"><button data-a="takeoff" class="${end || fresh ? 'go' : ''}">Take off</button><button data-a="air">Start in the air</button><button data-a="approach">Practise landing</button></div>`
      + `<div class="opt"><button data-a="push" aria-pressed="${this.push}">${this.push ? 'Push up to climb' : 'Pull down to climb'}</button>${document.fullscreenEnabled ? '<button data-a="full">Full screen</button>' : ''}<button data-a="leave">Back to hangar</button></div>`;
    $('card').querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }
  private resume() { this.card(false); }
  private choose(b: HTMLElement | null) {
    const a = b?.dataset.a; if (!a) return;
    if (a === 'leave') this.leave(); else if (a === 'resume') this.resume();
    else if (a === 'push') { this.push = !this.push; try { localStorage.setItem(KEY, this.push ? 'push' : 'pull'); } catch { /* fine */ } this.card(true); $('card').querySelector<HTMLElement>('[data-a=push]')!.focus(); }
    else if (a === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
    else { this.f.start(a as Start); this.ended = 0; this.buttons(); this.card(false); }
  }
  /** Buttons only show when there is something for them to do. */
  private buttons() {
    const f = this.f, l = f.label(), sig = [f.hasGun, f.ammo > 0, l?.name, l?.left, f.types.length > 1, f.input.gearDown, f.ac.fixedGear].join(); if (sig === this.shown) return; this.shown = sig;
    $('gun').hidden = !f.hasGun; $<HTMLButtonElement>('gun').disabled = f.ammo <= 0; $('drop').hidden = !l; if (l) $('drop').innerHTML = `<b>${l.left}</b>${l.name}`;
    $('swap').hidden = f.types.length < 2; $('wheels').hidden = f.ac.fixedGear; $('wheels').textContent = f.input.gearDown ? 'Gear up' : 'Gear down'; $('thr').classList.toggle('ab', f.sim.c.burner);
  }

  // ---------------------------------------------------------------- frame
  frame(dt: number) {
    const f = this.f, el = this.view.renderer.domElement, w = el.clientWidth || 1, h = el.clientHeight || 1; this.frames += this.menu ? 0 : 1;
    if (!this.menu) { this.read(dt); f.update(dt); this.buttons(); if (f.sim.end) { this.ended += dt; if (this.ended > 1.6) this.card(true); } }
    f.draw(w, h); this.hud(w, h);
    // keep it smooth: drop resolution a notch when frames run long
    this.slow = this.slow * 0.95 + (dt > 0.024 ? 0.05 : 0); if (!this.menu && this.slow > 0.8 && this.pr > 0.9 && this.frames > 60) { this.pr = Math.max(0.85, this.pr * 0.85); this.view.renderer.setPixelRatio(this.pr); this.slow = 0; }
  }
  private warn() {
    const s = this.f.sim, V = s.speed, low = s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y; if (s.end) return '';
    if (s.hot > 1.12) return 'Engine on fire. Throttle back'; if (s.hot > 1) return 'Overheating. Throttle back';
    if (s.stress > 0.12) return s.n > s.c.gLimit ? 'Wings overloaded. Ease off' : 'Too fast for this airframe'; if (s.onGround) return '';
    if (s.stalled) return 'Stall. Nose down, add power'; if (low > 4 && low < 900 && s.vel.y < -14 && low / -s.vel.y < 3.6) return 'Pull up';
    if (s.gear > 0.5 && low < 130 && V < s.stall(0) * 1.9 && s.vel.y < -1 && !s.c.floats) return 'Wheels are up'; if (s.fuel <= 0) return 'Out of fuel. Glide it in'; if (s.fuel < 0.15) return 'Fuel low'; return '';
  }
  private hud(w: number, h: number) {
    const c = this.g, cv = c.canvas, D = Math.min(devicePixelRatio, 2), f = this.f, s = f.sim;
    if (w !== this.W || h !== this.H || D !== this.dpr) { this.W = w; this.H = h; this.dpr = D; cv.width = w * D; cv.height = h * D; }
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, w, h);
    const note = $('flynote'), W = this.menu ? '' : this.warn(), text = W || (f.note.t > 0 && !this.menu ? f.note.text : ''); if (note.textContent !== text) { note.textContent = text; note.hidden = !text; } note.classList.toggle('bad', !!W && W !== 'Fuel low');
    const thr = Math.round(f.input.throttle * 100); if (thr !== this.thr) { this.thr = thr; $('thr').style.setProperty('--t', String(thr / 100)); $('thr').setAttribute('aria-valuenow', String(thr)); }
    const heat = Math.round(clamp(s.hot / 1.2) * 50) / 50; if (heat !== this.heat) { this.heat = heat; const q = $('heat'); q.style.setProperty('--h', String(heat)); q.className = s.hot > 1 ? 'bad' : s.hot > 0.86 ? 'warn' : ''; }
    if (this.menu) return;
    const T = (t: string, x: number, y: number, size: number, col = INK, al: CanvasTextAlign = 'left', wt = 600) => { c.font = `${wt} ${size}px "Saira Variable",Saira,Arial,sans-serif`; c.textAlign = al; c.lineJoin = 'round'; c.strokeStyle = SHADE; c.lineWidth = 3.5; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
    const P = (draw: () => void, col = INK, lw = 2) => { c.beginPath(); draw(); c.strokeStyle = SHADE; c.lineWidth = lw + 2.5; c.stroke(); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
    // speed on the left, height on the right
    const over = s.speed > s.c.vLimit, kmh = String(Math.round(s.kmh)); T(kmh, 16, 42, 32, over ? RED : INK, 'left', 700); c.font = '700 32px "Saira Variable",Saira,Arial,sans-serif'; const kw = c.measureText(kmh).width; T('km/h', 21 + kw, 42, 15);
    const alt = String(Math.max(0, Math.round((s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y) / (s.onGround ? 1e6 : 1)))); T('m', w - 72, 42, 15, INK, 'right'); T(alt, w - 90, 42, 32, INK, 'right', 700);
    if (Math.abs(s.n) > 1.8) T(`${s.n.toFixed(1)} g`, 16, 66, 18, s.n > s.c.gLimit ? RED : INK);
    if (f.hits) T(`${f.hits} hit${f.hits > 1 ? 's' : ''}`, w - 72, 66, 18, INK, 'right'); if (s.end) return;
    const air = !s.onGround, wants = f.want, at = (p: THREE.Vector3) => f.project(p, w, h);
    // sight
    if (air && !f.input.gearDown && (f.hasGun || f.types.length)) { const a = at(f.aim()); if (a) { P(() => { c.arc(a.x, a.y, 15, 0, 7); c.moveTo(a.x - 25, a.y); c.lineTo(a.x - 15, a.y); c.moveTo(a.x + 15, a.y); c.lineTo(a.x + 25, a.y); }); c.fillStyle = INK; c.fillRect(a.x - 1.5, a.y - 1.5, 3, 3); } }
    // where it's really going: shown for landing
    if (air && (f.input.gearDown || s.c.floats)) { const a = at(s.pos.clone().addScaledVector(s.vel, 6)); if (a) P(() => { c.arc(a.x, a.y, 7, 0, 7); c.moveTo(a.x - 20, a.y); c.lineTo(a.x - 7, a.y); c.moveTo(a.x + 7, a.y); c.lineTo(a.x + 20, a.y); c.moveTo(a.x, a.y - 7); c.lineTo(a.x, a.y - 15); }, '#8ff0c4'); }
    // targets: one boxed, the rest just ticked
    if (air && f.armed && !f.input.gearDown) {
      const L = f.lock.t; let near = L, nd = 1e9; const m = f.marks; if (!near) for (const q of m) if ((wants === 'any' || q.t.kind === wants) && q.d < 15000) { const k = q.d * (1.9 - 0.9 * q.t.pos.clone().sub(s.pos).normalize().dot(s.vel) / Math.max(s.speed, 1)); if (k < nd) { nd = k; near = q.t; } }
      for (const q of m) { if (q.d > 9000 || q.t === near) continue; const a = at(q.t.pos); if (a && a.x > 0 && a.x < w && a.y > 0 && a.y < h) P(() => { c.moveTo(a.x - 5, a.y - 14); c.lineTo(a.x, a.y - 9); c.lineTo(a.x + 5, a.y - 14); }, HOT, 1.8); }
      if (near) {
        const d = f.range(near), a = at(near.pos), lab = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`, m0 = 26;
        if (a && a.x > m0 && a.x < w - m0 && a.y > 70 && a.y < h - m0) {
          const z = clamp(2600 / d * near.r * 0.12, 11, 46), k = L ? f.lock.k : 0, done = L && k >= 1;
          P(() => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(a.x + i * z, a.y + j * z * 0.45); c.lineTo(a.x + i * z, a.y + j * z); c.lineTo(a.x + i * z * 0.45, a.y + j * z); } }, done ? RED : HOT, done ? 3 : 2);
          if (L) P(() => { c.arc(a.x, a.y, z * 1.42 + (1 - k) * 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(k, 0.04)); }, done ? RED : HOT, done ? 3 : 2);
          T(done ? `Locked ${lab}` : lab, a.x, a.y + z * 1.42 + 20, 15, done ? '#ffd9cf' : INK, 'center');
          if (f.hasGun && near.kind === 'air' && d < 1500) { const b = at(f.lead(near)); if (b) P(() => { c.arc(b.x, b.y, 5, 0, 7); }, '#8ff0c4', 2.5); }
        } else this.edge(near.pos, w, h, lab, HOT, P, T);
      }
    }
    // bomb and rocket fall point
    const im = air && !f.input.gearDown ? f.impact() : null; if (im) { const a = at(im), b = at(f.aim()); if (a) { P(() => { if (b) { c.moveTo(b.x, b.y + 15); c.lineTo(a.x, a.y - 13); } c.moveTo(a.x + 13, a.y); c.arc(a.x, a.y, 13, 0, 7); c.moveTo(a.x - 5, a.y); c.lineTo(a.x + 5, a.y); c.moveTo(a.x, a.y - 5); c.lineTo(a.x, a.y + 5); }, '#ffd257'); } }
    // the way home
    if (air && (f.input.gearDown || s.fuel < 0.15 || f.spec.kind === 'delivery')) { const home = new THREE.Vector3(s.c.floats ? -5200 : 0, s.c.floats ? 2 : 14, s.vel.z >= 0 ? -600 : 600), d = home.distanceTo(s.pos), a = at(home), lab = s.c.floats ? 'Bay' : 'Runway', t = `${lab} ${(d / 1000).toFixed(1)} km`; if (d > 1300) { if (a && a.x > 30 && a.x < w - 30 && a.y > 70 && a.y < h - 30) { P(() => { c.moveTo(a.x - 7, a.y - 22); c.lineTo(a.x, a.y - 13); c.lineTo(a.x + 7, a.y - 22); }, '#8ff0c4'); T(t, a.x, a.y - 29, 15, INK, 'center'); } else if (d > 2500) this.edge(home, w, h, lab, '#8ff0c4', P, T); } }
  }
  private edge(p: THREE.Vector3, w: number, h: number, lab: string, col: string, P: (d: () => void, c?: string, l?: number) => void, T: (t: string, x: number, y: number, s: number, c?: string, a?: CanvasTextAlign) => void) {
    const v = p.clone().applyMatrix4(this.f.cam.matrixWorldInverse), a = Math.atan2(-v.y, v.x), cx = w / 2, cy = h * (w < h ? 0.31 : 0.4), rx = Math.min(w / 2 - 34, 250), ry = Math.min(h * (w < h ? 0.14 : 0.24), 190), x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, c = this.g;
    P(() => { const q = (r: number, o: number) => [x + Math.cos(a + o) * r, y + Math.sin(a + o) * r] as const; c.moveTo(...q(10, 2.5)); c.lineTo(...q(10, 0)); c.lineTo(...q(10, -2.5)); }, col, 3); T(lab, x - Math.cos(a) * 16, y - Math.sin(a) * 18 + 5, 15, INK, Math.cos(a) > 0.4 ? 'right' : Math.cos(a) < -0.4 ? 'left' : 'center');
  }
  close() { this.off.abort(); this.view.takeover = null; this.view.renderer.setPixelRatio(this.pr0); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.f.dispose(); }
}
