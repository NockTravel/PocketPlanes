// Flight controls and head-up display. Left thumb: stick, centred wherever it lands. Right thumb: throttle that stays put, plus fire.
import { picker, tap } from './loadout';
import * as THREE from 'three';
import { Flight, type Site, type Start } from './flight';
import { ground } from './land';
import { drawPass } from './boat';
import { AIRS, HOURS, SAID, DARK, keepSky, wx } from './weather';
import { SHORTLY } from './damage';
import type { Job } from './missions';
import { LOW } from './missions';
import type { Viewer } from './viewer';
import { build } from './viewer';
import type { Spec } from './specs';
import { FT, KT, far, sound } from './units';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const R = 64, INK = '#f5f1e4', HOT = '#ff7d33', RED = '#ff4b33', SHADE = 'rgba(8,30,30,.62)';
const KEY = 'pocket-planes-fly', esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export class Cockpit {
  f: Flight; private g: CanvasRenderingContext2D; private W = 1; private H = 1; private dpr = 1; private stick: { id: number; x: number; y: number; px: number; py: number } | null = null; private keys = new Set<string>(); private off = new AbortController();
  private push = false; private full = false; /** where vertical planes last flew from */ private base: Site | '' = ''; private cut = 0; private nums: Record<string, string> = {}; private kr = 0; private kp = 0; private slow = 0; private pr: number; private pr0: number; private shown = ''; private thr = -1; /** told you once this flight that you were too fast to turn */ private toldFast = false; private heat = -1; private menu = true; private ended = 0; private frames = 0;
  constructor(private view: Viewer, spec: Spec, private name: string, mobile: boolean, private leave: (to?: 'room') => void, private job?: Job, from?: Site, stockId?: string) {
    this.pr = this.pr0 = view.renderer.getPixelRatio(); if (mobile) { this.pr = Math.min(this.pr, 1.5); view.renderer.setPixelRatio(this.pr); }
    this.f = new Flight(view.renderer, view.kit, (s) => build(s, view.kit), spec, mobile, job, from, stockId); this.f.paused = true; this.f.crewCall = () => this.crew();
    try { const v = localStorage.getItem(KEY) ?? ''; this.push = v.includes('push'); this.full = v.includes('full'); this.f.calm = v.includes('calm'); this.base = (/at-(pad|field|ship|road|dirt|farp)/.exec(v)?.[1] ?? '') as Site | ''; if (!job && this.base && this.f.places.some((b) => b.id === this.base && b.ok) && !(['pad', 'farp'].includes(this.base) && this.f.dash)) { this.f.site = this.base; this.f.start('takeoff'); this.f.paused = true; } } catch { /* default is fine */ }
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
    thr.addEventListener('pointermove', (e) => { if (t && this.rebase) { t.y = e.clientY; t.v = this.f.input.throttle; this.rebase = false; } if (t && e.pointerId === t.id) this.f.input.throttle = clamp(t.v + (t.y - e.clientY) / (thr.clientHeight - 40)); }, s);
    const tu = () => { t = null; }; thr.addEventListener('pointerup', tu, s); thr.addEventListener('pointercancel', tu, s);
    thr.addEventListener('keydown', (e) => { const d = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key]; if (d) { this.f.input.throttle = clamp(this.f.input.throttle + d); e.preventDefault(); e.stopPropagation(); } }, s);
    const gun = $('gun'), on = (v: boolean) => (e: Event) => { e.preventDefault(); this.f.gunOn = v; gun.classList.toggle('on', v); };
    gun.addEventListener('pointerdown', (e) => { try { gun.setPointerCapture(e.pointerId); } catch { /* scripted pointers */ } on(true)(e); }, s); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) gun.addEventListener(k, on(false), s);
    const brk = $('brake'), hold = (v: boolean) => (e: Event) => { e.preventDefault(); this.brk = v; brk.classList.toggle('on', v); };
    brk.addEventListener('pointerdown', (e) => { try { brk.setPointerCapture(e.pointerId); } catch { /* scripted pointers */ } hold(true)(e); }, s); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) brk.addEventListener(k, hold(false), s);
    $('drop').addEventListener('pointerdown', (e) => { e.preventDefault(); this.f.fire(); }, s);
    $('swap').addEventListener('click', () => this.f.swap(), s); { const m = $('mfd'); let hold = 0, held = false; m.addEventListener('pointerdown', () => { held = false; clearTimeout(hold); hold = window.setTimeout(() => { held = true; this.f.radarOff(); }, 550); }, s); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) m.addEventListener(ev, () => clearTimeout(hold), s); m.addEventListener('click', () => { if (held) { held = false; return; } this.f.mfdNext(); }, s); m.addEventListener('contextmenu', (e) => e.preventDefault(), s); } $('wing').addEventListener('pointerdown', (e) => { e.preventDefault(); this.f.friends.press(); }, s); $('warm').addEventListener('click', () => this.f.friends.swap(), s); $('next').addEventListener('click', () => this.f.pickTarget(), s);
    $('wheels').addEventListener('click', () => this.gear(), s);
    $('pause').addEventListener('click', () => this.card(true), s); $('eyes').addEventListener('click', () => this.look(), s); $('hover').addEventListener('click', () => { this.f.toggleHover(); this.rebase = true; }, s); $('act').addEventListener('click', () => this.act(), s);
    $('card').addEventListener('click', (e) => this.choose((e.target as HTMLElement).closest('button')), s);
    fly.addEventListener('touchstart', (e) => { if (!(e.target as HTMLElement).closest('button,#card')) e.preventDefault(); }, { ...s, passive: false }); // stops the page panning or selecting under the thumbs
    fly.addEventListener('contextmenu', (e) => e.preventDefault(), s);
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'p') { if (this.menu && !this.f.sim.end && !this.f.sortie?.result && this.frames) this.resume(); else this.card(true); return; }
      if (this.menu) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (['ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys.add(k);
      if (k === ' ' && !this.f.input.gearDown) this.f.gunOn = true; if (k === 'f' && !this.f.input.gearDown) this.f.fire(); if (k === 'q') this.f.swap(); if (k === 'e') this.f.pickTarget(); if (k === 'r') this.f.friends.press(); if (k === 'c') this.f.friends.swap(); if (k === 'g') this.gear(); if (k === 'v') this.look(); if (k === 'h') this.f.toggleHover(); if (k === 't') this.act(); if (k === 'o') this.f.radarOff(); if (k === 'm') this.f.mfdNext();
    }, s);
    addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; this.keys.delete(k); if (k === ' ') this.f.gunOn = false; }, s);
    addEventListener('blur', () => { this.keys.clear(); this.f.gunOn = false; }, s);
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.menu) this.card(true); }, s);
  }
  /** where the stores display is */ private spot = ''; private rebase = false; /** thumb on the brake */ private brk = false;
  private look() { this.f.look(!this.f.inside); $('eyes').textContent = this.f.inside ? 'Outside' : 'Cockpit'; $('fly').classList.toggle('inside', this.f.inside); }
  /** The one extra button: whatever makes sense right now. */
  private extra(): 'tanker' | 'dump' | 'finish' | '' { const f = this.f, s = f.sim; if (s.onGround || s.end) return ''; if (f.sortie?.phase === 'home') return 'finish'; if (f.input.dump || (f.tooHeavy > 0.05 && f.input.gearDown && s.fuel > 0.1 && !f.tanker)) return 'dump'; return f.canTank && !f.tanker && !f.input.gearDown && s.fuel < 0.85 && s.jet <= 0 && s.agl() > 60 ? 'tanker' : ''; }
  private act() { const f = this.f, j = this.extra(); if (j === 'finish') f.sortie!.finish(true); else if (j === 'tanker') f.callTanker(); else if (j === 'dump') { f.input.dump = !f.input.dump; if (f.input.dump) f.say('Dumping fuel', 3); } }
  private gear() { const f = this.f; if (f.sim.onGround) { f.say('Wheels stay down on the ground', 2); return; } f.input.gearDown = !f.input.gearDown; f.gunOn = false; }
  private drawStick() { const k = this.stick, b = $('stick'); b.hidden = !k; if (!k) return; const r = $('fly').getBoundingClientRect(); b.style.transform = `translate(${k.x - r.left - R}px,${k.y - r.top - R}px)`; (b.firstElementChild as HTMLElement).style.transform = `translate(${k.px - k.x}px,${k.py - k.y}px)`; }
  private read(dt: number) {
    const i = this.f.input, hov = this.f.sim.hovering, K = this.keys, has = (...k: string[]) => k.some((q) => K.has(q)), up = this.push ? -1 : 1;
    const x = +has('ArrowRight', 'd') - +has('ArrowLeft', 'a'), y = +has('ArrowDown') - +has('ArrowUp'), to = (a: number, b: number) => a + clamp(b - a, -dt * (b ? 2.1 : 6), dt * (b ? 2.1 : 6)); this.kr = to(this.kr, x); this.kp = to(this.kp, y);
    if (has('w')) i.throttle = clamp(i.throttle + dt * 0.55); if (has('s')) i.throttle = clamp(i.throttle - dt * 0.55); i.brake = this.brk || has('b') || (has(' ') && i.gearDown); if (i.brake && this.f.sim.onGround) this.rebase = true;
    i.easy = !this.full; if (this.stick) { const k = this.stick, sx = (k.px - k.x) / R, sy = (k.py - k.y) / R, dz = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.08) / 0.88); i.roll = dz(sx); i.pitch = dz(sy) * (hov ? 1 : up); i.free = dt > 0 && Math.hypot(sx, sy) < 0.07; }
    else { i.roll = this.kr; i.pitch = this.kp * (hov ? 1 : up); i.easy = !this.full; i.free = !x && !y && Math.abs(this.kr) < 0.02 && Math.abs(this.kp) < 0.02; }
  }

  // ---------------------------------------------------------------- start, pause and crash card
  private card(open: boolean) {
    if (!open && this.kit) { const k = this.kit; this.kit = null; this.f.refit(k); } // closing the ground crew's card always rearms
    this.menu = open; this.f.paused = open; this.f.gunOn = false; this.stick = null; this.brk = false; $('brake').classList.remove('on'); this.drawStick(); this.keys.clear(); $('card').hidden = !open; $('fly').classList.toggle('menu', open); if (!open) { this.f.say(this.f.note.text); return; }
    const end = this.f.sim.end, fresh = !this.frames, touch = matchMedia('(pointer:coarse)').matches;
    const how = touch ? 'Left thumb: touch anywhere for the stick. Right thumb: throttle and fire. With the wheels down, the fire button becomes the brake. The thin bar beside the throttle is engine heat.' : 'Arrows fly, W and S set the throttle, Space fires guns or brakes with the wheels down, F fires stores, Q swaps, E picks the next target, R calls or sends your wing, C changes their weapon, G moves the wheels, V looks from the cockpit, H hovers, T calls the tanker. Or drag anywhere for the stick.';
    if (this.f.sortie) { this.mission(fresh, how); return; }
    $('card').innerHTML = `<h2>${end ? end.title : fresh ? esc(this.name) : 'Paused'}</h2><p>${end ? end.text : how}</p>`
      + (!end && !fresh ? '<button class="go" data-a="resume">Keep flying</button>' : '')
      + (this.f.places.length > 1 ? this.seg('Fly from', 'site', this.f.places.map((b) => [b.id, b.name, b.ok ? '' : b.why]), this.f.site) : '') + (this.f.ops === 'vertical' ? this.seg('Take off', 'dash', [['up', 'Straight up'], ['run', 'Short run']], this.f.dash ? 'run' : 'up') : '')
      + (fresh || end ? this.seg('Time', 'hour', HOURS, this.f.when.hour) + this.seg('Weather', 'skies', AIRS, this.f.when.air) + (this.f.when.air !== 'clear' ? `<p class="why">${SAID[this.f.when.air]}</p>` : '') : '')
      + `<div class="from"><button data-a="takeoff" class="${end || fresh ? 'go' : ''}">Take off</button><button data-a="air">Start in the air</button><button data-a="approach">Practise landing</button></div>`
      + `<div class="opt"><button data-a="full-ctl" aria-pressed="${this.full}">${this.full ? 'Steering: full control' : 'Steering: smooth'}</button><button data-a="push" aria-pressed="${this.push}">${this.push ? 'Push up to climb' : 'Pull down to climb'}</button>${this.f.armed ? `<button data-a="calm" aria-pressed="${this.f.calm}">${this.f.calm ? 'Enemies: leave you alone' : 'Enemies: hunt you'}</button>` : ''}${this.f.armed && this.f.aware.set ? `<button data-a="radar" aria-pressed="${!this.f.silent}">${this.f.silent ? 'Radar: off, harder to notice' : 'Radar: on'}</button>` : ''}<button data-a="map">Map: ${this.f.war.found} of ${this.f.war.total} found</button>${document.fullscreenEnabled ? '<button data-a="full">Full screen</button>' : ''}<button data-a="leave">Back to hangar</button></div>`;
    $('card').querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }
  /** Stopped at a base in the middle of a mission: the crew rearm you, and you can change what you carry. */ private kit: Spec | null = null;
  private crew(fresh = true) {
    const f = this.f, M = f.sortie!; if (fresh) this.kit = f.spec; this.menu = true; f.paused = true; f.gunOn = false; this.stick = null; this.brk = false; this.keys.clear(); this.drawStick(); $('card').hidden = false; $('fly').classList.add('menu');
    $('card').innerHTML = `<h2>Ground crew</h2><p>${M.more ? `${M.good} of 16 stores down. ` : ''}Fuel, repairs and ammunition are taken care of. Keep the same load, or change it for the next part.</p>${picker(this.kit!, f.first, true, 'As before')}<div class="stick"><button class="go" data-a="refit">Rearm and refuel</button>${M.more && M.good >= 8 ? `<button data-a="done">Finish with ${M.good} of 16</button>` : ''}</div>`;
    if (fresh) $('card').querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }
  /** Before, during and after a mission. */
  private mission(fresh: boolean, how: string) {
    const M = this.f.sortie!, r = M.result, B = $('card'); if (r) { B.innerHTML = `<h2>${r.title}</h2><p class="md m${r.medal}"><i></i><i></i><i></i></p><p>${r.lines.map(esc).join(' ')}</p><div class="bill">${r.bill.length > 1 ? r.bill.map(([a, v]) => `<div><span>${esc(a)}</span><b>${v < 0 ? '&minus;' : ''}${Math.abs(v).toLocaleString('en-AU')}</b></div>`).join('') : ''}<div class="sum"><span>Credits</span><b>${r.pay < 0 ? '&minus;' : ''}${Math.abs(r.pay).toLocaleString('en-AU')}</b></div></div><button class="go" data-a="room">Missions</button><div class="from"><button data-a="again">Fly it again</button><button data-a="leave">Back to hangar</button></div>`; }
    else B.innerHTML = `<h2>${fresh ? M.m.name : 'Paused'}</h2><p>${esc(fresh ? [M.m.brief(), DARK[this.f.when.hour], this.f.when.air === 'clear' ? '' : SAID[this.f.when.air]].filter(Boolean).join(' ') : M.line || 'Head home and land, or finish now.')}</p>${fresh ? `<p class="why">${how}</p>` : ''}${fresh ? '' : '<button class="go" data-a="resume">Keep flying</button>'}<div class="from"><button data-a="takeoff" class="${fresh ? 'go' : ''}">${fresh ? 'Take off' : 'Start again'}</button><button data-a="air">Start in the air</button>${M.phase === 'home' ? '<button data-a="finish">Finish now</button>' : ''}</div><div class="opt"><button data-a="full-ctl" aria-pressed="${this.full}">${this.full ? 'Steering: full control' : 'Steering: smooth'}</button><button data-a="push" aria-pressed="${this.push}">${this.push ? 'Push up to climb' : 'Pull down to climb'}</button><button data-a="map">Map</button>${document.fullscreenEnabled ? '<button data-a="full">Full screen</button>' : ''}<button data-a="room">Give up</button></div>`;
    B.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }
  /** What has been found so far, and a way to start over with everything somewhere else. */
  private map() {
    const W = this.f.war, left = W.total - W.found; $('card').innerHTML = `<h2>${left ? `${W.found} of ${W.total} found` : 'All found'}</h2><canvas id="chart" aria-label="Map of what has been found"></canvas><p>${!W.found ? 'Somewhere past the river are four missile sites, a bunker and two depots, with a fleet far out to sea. Send a recon plane to take pictures, or go in blind.' : left ? 'What you find stays on the map for every plane. Red rings are how far their missiles reach. Flying low or behind hills keeps you out of them.' : 'Red rings are how far their missiles reach. Go in low, or take anti-radar missiles.'}</p><div class="from"><button class="go" data-a="back">Back</button>${this.job ? '' : '<button data-a="redo">Start the war again</button>'}</div>`;
    W.draw($<HTMLCanvasElement>('chart')); $('card').querySelector<HTMLElement>('.go')!.focus({ preventScroll: true });
  }
  private seg(title: string, a: string, o: [string, string, string?][], now: string) { return `<div class="seg${o.length > 3 ? ' many' : ''}" role="group" aria-label="${title}"><span>${title}</span>${o.map(([v, t, off]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === now}" ${off ? 'disabled' : ''}>${t}</button>`).join('')}</div>${o.filter((q) => q[2]).map((q) => `<p class="why">${q[1]}: ${q[2]!.charAt(0).toLowerCase()}${q[2]!.slice(1)}.</p>`).join('')}`; }
  private resume() { this.card(false); }
  private choose(b: HTMLElement | null) {
    if (b?.dataset.fit && this.kit) { const nw = tap(this.kit, this.f.first, b), d = b.dataset; if (nw) { this.kit = nw; this.crew(false); const q = $('card').querySelector<HTMLButtonElement>(`[data-fit="${d.fit}"]${d.d ? `[data-d="${d.d}"]` : ''}`); (q && !q.disabled ? q : $('card').querySelector<HTMLElement>('.go'))?.focus({ preventScroll: true }); } return; }
    const a = b?.dataset.a; if (!a) return;
    if (a === 'refit') { this.card(false); return; } if (a === 'done') { this.kit = null; this.card(false); this.f.sortie!.finish(true, '', true); return; }
    if (a === 'leave') this.leave(); else if (a === 'room') this.leave('room'); else if (a === 'finish') { this.card(false); this.f.sortie!.finish(true); } else if (a === 'again') { this.f.start('takeoff'); this.ended = 0; this.toldFast = false; this.frames = 0; this.card(true); this.buttons(); } else if (a === 'resume') this.resume(); else if (a === 'map') this.map(); else if (a === 'redo') { this.f.war.redo(); this.map(); } else if (a === 'back') this.card(true);
    else if (a === 'hour' || a === 'skies') { (wx.free as any)[a === 'hour' ? a : 'air'] = b!.dataset.v; keepSky(); this.f.weather(wx.free); this.card(true); $('card').querySelector<HTMLElement>(`[data-a=${a}][data-v=${b!.dataset.v}]`)!.focus({ preventScroll: true }); }
    else if (a === 'push' || a === 'full-ctl' || a === 'calm' || a === 'site' || a === 'dash') { if (a === 'push') this.push = !this.push; else if (a === 'calm') this.f.calm = !this.f.calm; else if (a === 'site' || a === 'dash') { if (a === 'site') { this.f.site = b!.dataset.v as Site; if (['pad', 'farp', 'farp2'].includes(this.f.site)) this.f.dash = false; else if (this.f.ops === 'vertical' && this.f.site === 'road') this.f.dash = true; } else { this.f.dash = b!.dataset.v === 'run'; if (this.f.dash && ['pad', 'farp', 'farp2'].includes(this.f.site)) this.f.site = this.f.site === 'farp' ? 'road' : 'field'; else if (!this.f.dash && this.f.site === 'road') this.f.site = 'farp'; } if (!this.frames || this.f.sim.end) { this.f.start('takeoff'); this.f.paused = true; } } else this.full = !this.full; try { localStorage.setItem(KEY, `${this.push ? 'push' : 'pull'} ${this.full ? 'full' : 'smooth'}${this.f.calm ? ' calm' : ''}${this.f.places.length > 1 ? ' at-' + this.f.site : this.base && ' at-' + this.base}`); } catch { /* fine */ } this.card(true); $('card').querySelector<HTMLElement>(`[data-a=${a}]${b!.dataset.v ? `[data-v=${b!.dataset.v}]` : ''}`)!.focus(); }
    else if (a === 'radar') { this.f.silent = !this.f.silent; this.card(true); $('card').querySelector<HTMLElement>('[data-a=radar]')?.focus(); }
    else if (a === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
    else { this.f.start(a as Start); this.ended = 0; this.toldFast = false; this.buttons(); this.card(false); }
  }
  /** Buttons only show when there is something for them to do. */
  private buttons() {
    const f = this.f, l = f.label(), wb = f.friends.button, sig = [wb?.big, wb?.text, wb?.off, f.friends.arm,f.hasGun, f.ammo > 0, l?.name, l?.left, f.war.found, f.types.length > 1, f.input.gearDown, f.sim.onGround, f.sim.onGround && f.sim.speed > 4, f.ac.fixedGear, f.input.hover, f.ops, this.extra(), f.input.dump, f.picker].join(); if (sig === this.shown) return; this.shown = sig;
    const land = f.input.gearDown; $('wing').hidden = !wb; if (wb) { $<HTMLButtonElement>('wing').disabled = wb.off; $('wing').innerHTML = (wb.big ? `<b>${wb.big}</b>` : '') + wb.text; } $('warm').hidden = !wb || !f.friends.here; $('warm').textContent = { air: 'Hunt air', ground: 'Hunt ground', both: 'Hunt both', hold: 'Stay close' }[f.friends.arm]; $('brake').hidden = !land; $('gun').hidden = !f.hasGun || land; $<HTMLButtonElement>('gun').disabled = f.ammo <= 0; $('drop').hidden = !l || land; if (l) $('drop').innerHTML = `<b>${l.name === 'Photo' ? `${f.war.found}/${f.war.total}` : l.left}</b>${l.name}`;
    $('swap').hidden = f.types.length < 2 || land; $('wheels').hidden = f.sim.onGround; $('wheels').textContent = `${f.ac.fixedGear ? 'Flaps' : 'Gear'} ${land ? 'up' : 'down'}`; $('thr').classList.toggle('ab', f.sim.c.burner); $('next').hidden = !f.picker; $('next').textContent = { pick: 'Pick target', next: 'Next target', cancel: 'Cancel drop', '': '' }[f.picker]; $('hover').hidden = f.ops !== 'vertical' || (f.sim.onGround && f.sim.speed > 4); $('hover').textContent = f.sim.onGround ? (f.input.hover ? 'Short run' : 'Straight up') : f.input.hover ? 'Fly' : 'Hover'; $('thr').classList.toggle('hov', f.input.hover); const j = this.extra(); $('act').hidden = !j; $('act').textContent = j === 'finish' ? 'Finish' : j === 'dump' ? (f.input.dump ? 'Stop dumping' : 'Dump fuel') : 'Call tanker';
  }

  // ---------------------------------------------------------------- frame
  frame(dt: number) {
    const f = this.f, el = this.view.renderer.domElement, w = el.clientWidth || 1, h = el.clientHeight || 1; this.frames += this.menu ? 0 : 1;
    if (!this.menu) { this.read(dt); f.update(dt); this.buttons(); if (f.sim.end || f.sortie?.result) { this.ended += dt; if (this.ended > (f.sim.end ? 1.6 : 0.7)) this.card(true); } }
    f.draw(w, h); this.hud(w, h); const B = f.panel, key = B ? [B.x, B.y, B.w, B.h, B.map.x, B.map.y, B.map.w, B.radar].map((v) => Math.round(+v)).join() : ''; if (key !== this.spot) { this.spot = key; $('mfd').hidden = !B?.radar; if (B) for (const k of ['x', 'y', 'w', 'h'] as const) { $('fly').style.setProperty('--b' + k, `${Math.round(B[k])}px`); $('fly').style.setProperty('--m' + k, `${Math.round(B.map[k])}px`); } }
    // keep it smooth: drop resolution a notch when frames run long
    this.slow = this.slow * 0.95 + (dt > 0.024 ? 0.05 : 0); if (!this.menu && this.slow > 0.85 && this.cut < 2 && this.frames > 90) { this.cut++; this.frames = 2; this.pr = Math.max(0.85, this.pr * 0.78); this.view.renderer.setPixelRatio(this.pr); this.slow = 0; }
  }
  private warn() {
    const s = this.f.sim, V = s.speed, low = s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y; if (s.end) return '';
    const mis = this.f.incoming; if (mis) return `${mis.heat ? 'Heat-seeker' : 'Radar missile'} ${far(mis.d)}. ${mis.heat ? 'Turn, throttle back' : 'Turn hard, get low'}`; if (s.hot > 1.12) return 'Engine on fire. Throttle back'; if (s.hot > 1) return 'Overheating. Throttle back'; if (s.heavy) return s.onGround ? 'Too heavy to go straight up. Tap Short run' : 'Not enough lift. Dump fuel or drop stores'; if (s.hovering) return s.fuel <= 0 ? 'Out of fuel' : s.fuel < 0.1 ? 'Fuel low' : ''; if (this.f.tanker?.link) return '';
    if (s.stress > 0.12) return s.n > s.gLimit ? 'Wings overloaded. Ease off' : 'Too fast for this airframe'; if (s.onGround) return '';
    if (s.dead > 0.3) return 'Deep stall. The tail is in dead air, add power'; if (s.stalled) return 'Stall. Nose down, add power'; if (low > 4 && low < 900 && s.vel.y < -14 && low / -s.vel.y < 3.6) return 'Pull up';
    if (s.gear > 0.5 && low < 130 && V < s.stall(0) * 1.9 && s.vel.y < -1 && !s.c.floats) return 'Wheels are up'; if (this.f.tooHeavy > 0.05 && s.gear < 0.5 && low < 400 && !this.f.input.dump) return `${this.f.tooHeavy.toFixed(1)} t too heavy to ${this.f.ops === 'vertical' ? 'set down' : 'land'}. ${s.fuel > 0.12 ? 'Dump fuel' : 'Drop stores'}${this.f.ops === 'vertical' ? ' or use the runway' : ''}`; if (s.fuel <= 0) return 'Out of fuel. Glide it in'; if (s.fuel < 0.15) return 'Fuel low'; return '';
  }
  private hud(w: number, h: number) {
    const c = this.g, cv = c.canvas, D = Math.min(devicePixelRatio, 2), f = this.f, s = f.sim;
    if (w !== this.W || h !== this.H || D !== this.dpr) { this.W = w; this.H = h; this.dpr = D; cv.width = w * D; cv.height = h * D; }
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, w, h);
    const note = $('flynote'), W = this.menu ? '' : this.warn(), text = W || (f.note.t > 0 && !this.menu ? f.note.text : ''); if (note.textContent !== text) { note.textContent = text; note.hidden = !text; } note.classList.toggle('bad', !!W && W !== 'Fuel low' && !W.includes('t too heavy to'));
    const thr = Math.round(f.input.throttle * 100); if (thr !== this.thr) { this.thr = thr; $('thr').style.setProperty('--t', String(thr / 100)); $('thr').setAttribute('aria-valuenow', String(thr)); }
    const heat = Math.round(clamp(s.hot / 1.2) * 50) / 50; if (heat !== this.heat) { this.heat = heat; const q = $('heat'); q.style.setProperty('--h', String(heat)); q.className = s.hot > 1 ? 'bad' : s.hot > 0.86 ? 'warn' : ''; }
    const set = (id: string, v: string, cls = '') => { const k = v + cls; if (this.nums[id] === k) return; this.nums[id] = k; const q = $(id); q.textContent = v; q.className = cls; };
    if (!this.menu || !this.frames) { const raw = s.onGround ? 0 : Math.max(0, (s.pos.y - s.h0 - ground(s.pos.x, s.pos.z).y) * FT), agl = raw < 200 ? Math.round(raw) : raw < 2000 ? Math.round(raw / 10) * 10 : Math.round(raw / 50) * 50, mach = s.speed / sound(s.pos.y); set('spd', String(Math.round(s.speed * KT)), s.speed > s.c.vLimit ? 'bad' : ''); $('alt').textContent = agl.toLocaleString('en-AU'); const cn = s.corner, best = f.duel && !s.onGround && !f.input.gearDown && (s.speed > cn * 1.25 || s.speed < cn * 0.7) ? `Best turn ${Math.round((cn * KT) / 10) * 10} kt` : ''; set('mach', best || (mach > 0.85 ? `Mach ${mach.toFixed(2)}` : ''), best ? 'hot' : ''); if (best && s.speed > cn * 1.25 && !this.toldFast) { this.toldFast = true; f.say(`Too fast to turn hard. Throttle back to about ${Math.round((cn * KT) / 10) * 10} kt`, 3.5); } const lines = [s.post > 0.25 ? 'Past the stall' : Math.abs(s.n) > 1.8 && !s.onGround ? `${s.n.toFixed(1)} g` : s.following && !s.onGround ? 'Following the ground' : '', f.canTank || f.ops !== 'runway' || f.armed || s.fuel < 0.3 ? `Fuel ${Math.round(s.fuel * 100)}%` : '']; set('gee', lines[0], s.n > s.gLimit ? 'bad' : ''); set('fuel', lines[1], s.fuel < 0.15 ? 'bad' : ''); set('wt', (f.ops === 'carrier' || f.ops === 'vertical') && (s.onGround || f.input.gearDown) ? `${(s.mass / 1000).toFixed(1)} t` : '', f.tooHeavy > 0 && !s.onGround ? 'bad' : ''); set('spotd', f.armed && !s.onGround && !f.input.gearDown ? (f.war.eyed > 0.25 ? 'On their missile radar' : f.hunters.length ? `Hunted by ${f.hunters.length}${f.guards.covers(s.pos) ? ', covered' : ''}` : f.guards.covers(s.pos) ? `Covered by the ${f.guards.near(s.pos) === 'ship' ? 'ship' : 'airfield'}` : f.spotted ? 'Spotted' : f.glimpse > 0.2 ? 'Nearly spotted' : f.hid ? 'Hidden by a hill' : f.low > 0.5 ? 'Unseen, flying low' : 'Unseen') + (f.gap > 0 ? ` (radar gap ${Math.ceil(f.gap)} s)` : '') + (f.silent ? ', radar off' : '') : '', f.hunters.length || f.war.eyed > 0.25 ? 'bad' : (f.spotted || f.glimpse > 0.2) && !f.guards.covers(s.pos) ? 'hot' : 'calm'); set('hull', f.hp < 100 ? `Damage ${Math.round(100 - f.hp)}%${f.dmg.faults.size ? `: ${[...f.dmg.faults].map((q) => SHORTLY[q]).join(', ')}` : ''}` : '', f.hp < 50 ? 'bad' : ''); const M = f.sortie, ceil = M?.m.ceiling && !M.alarmed && s.pos.z > LOW && raw > M.m.ceiling * FT; $('alt').className = ceil ? 'bad' : ''; set('hitn', M ? (this.menu ? '' : M.line) : f.hits ? `${f.hits} hit${f.hits > 1 ? 's' : ''}` : ''); }
    if (this.menu) return;
    const T = (t: string, x: number, y: number, size: number, col = INK, al: CanvasTextAlign = 'left', wt = 600) => { c.font = `${wt} ${size}px "Saira Variable",Saira,Arial,sans-serif`; c.textAlign = al; c.lineJoin = 'round'; c.strokeStyle = SHADE; c.lineWidth = 3.5; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
    const P = (draw: () => void, col = INK, lw = 2) => { c.beginPath(); draw(); c.strokeStyle = SHADE; c.lineWidth = lw + 2.5; c.stroke(); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
    if (s.end) return;
    const dist = far, air = !s.onGround, sill = f.floor * h, at = (p: THREE.Vector3) => f.project(p, w, h);
    if (f.ouch > 0) { const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.62); g.addColorStop(0, 'rgba(255,50,20,0)'); g.addColorStop(1, `rgba(255,50,20,${0.55 * clamp(f.ouch / 0.35)})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    if (f.war.flash > 0) { c.fillStyle = `rgba(255,255,255,${0.75 * f.war.flash})`; c.fillRect(0, 0, w, h); }
    if (f.incoming) { const q = f.incoming, a = at(q.pos); if (a && a.x > 20 && a.x < w - 20 && a.y > 60 && a.y < h - 20) P(() => { c.moveTo(a.x, a.y - 12); c.lineTo(a.x + 12, a.y + 9); c.lineTo(a.x - 12, a.y + 9); c.closePath(); }, RED, 3); else this.edge(q.pos, w, h, 'Missile', RED, P, T); }
    // mirrors: ring anyone who shows up behind
    if (f.inside && f.mirrors && !s.onGround) { for (const q of f.seen) if (q.t.kind === 'air' && q.d < 9000) for (const m of f.mirrors.find(q.t.pos)) { const z = clamp(2400 / q.d, 3.5, 12); c.beginPath(); c.arc(m.x, m.y, z, 0, 7); c.strokeStyle = q.t.job ? RED : HOT; c.lineWidth = q.t.job ? 2 : 1.4; c.stroke(); } if (f.incoming) for (const m of f.mirrors.find(f.incoming.pos)) { c.beginPath(); c.moveTo(m.x, m.y - 6); c.lineTo(m.x + 6, m.y + 5); c.lineTo(m.x - 6, m.y + 5); c.fillStyle = RED; c.fill(); } }
    // sight
    if (air && !f.input.gearDown && (f.hasGun || f.types.length)) { const a = at(f.aim()); if (a) { P(() => { c.arc(a.x, a.y, 15, 0, 7); c.moveTo(a.x - 25, a.y); c.lineTo(a.x - 15, a.y); c.moveTo(a.x + 15, a.y); c.lineTo(a.x + 25, a.y); }); c.fillStyle = INK; c.fillRect(a.x - 1.5, a.y - 1.5, 3, 3); } }
    // where it's really going: shown for landing
    if (air && !s.hovering && (f.input.gearDown || s.c.floats || f.inside)) { const a = at(s.pos.clone().addScaledVector(s.vel, 6)); if (a) P(() => { c.arc(a.x, a.y, 7, 0, 7); c.moveTo(a.x - 20, a.y); c.lineTo(a.x - 7, a.y); c.moveTo(a.x + 7, a.y); c.lineTo(a.x + 20, a.y); c.moveTo(a.x, a.y - 7); c.lineTo(a.x, a.y - 15); }, '#8ff0c4'); }
    // targets: the main one boxed, as many more as radar and crew can follow, the rest just ticked
    if (air && f.armed && !f.input.gearDown) {
      const tag = (t: { name: string; site?: string; deep?: boolean }) => (t.name === 'AWACS' || t.site || t.deep ? t.name + ' ' : ''), L = f.lock.t, near = L ?? f.chosen ?? f.seen[0]?.t ?? null, A = f.aware; const used: number[] = [], tags: [number, number][] = [], big = (t: { r: number }, d: number) => clamp((2600 / d) * t.r * 0.12, 11, 46); if (near) { const a = at(near.pos); if (a) tags.push([a.x, a.y + big(near, f.range(near)) * 1.42 + 20]); } let reds = 2, arrows = A.crew === 'solo' ? 0 : A.crew === 'computer' ? 1 : 2;
      for (const q of f.seen) {
        if (q.t === near) continue; const C = q.t.job ? RED : HOT, eye = q.t.name === 'AWACS', a = at(q.t.pos), on = a && a.x > 14 && a.x < w - 14 && a.y > 60 && a.y < Math.min(h - 14, sill), follow = q.rank < A.tracks || q.t.job || eye;
        if (on && follow) { P(() => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(a.x + i * 9, a.y + j * 4); c.lineTo(a.x + i * 9, a.y + j * 9); c.lineTo(a.x + i * 4, a.y + j * 9); } }, C, q.t.job ? 2.4 : 1.8); if ((q.t.kind === 'air' || q.rank < 3) && tags.every(([x, y]) => Math.abs(x - a.x) > 50 || Math.abs(y - a.y - 24) > 17)) { tags.push([a.x, a.y + 24]); T(tag(q.t) + dist(q.d), a.x, a.y + 24, 13, INK, 'center'); } }
        else if (on && q.d < 9000) P(() => { c.moveTo(a.x - 5, a.y - 14); c.lineTo(a.x, a.y - 9); c.lineTo(a.x + 5, a.y - 14); }, HOT, 1.8);
        else if (!on && q.t.job && reds > 0) { const g = q.t.pos.clone().applyMatrix4(f.cam.matrixWorldInverse), ang = Math.atan2(g.y, g.x); if (near && near.job && !used.length) { const n = near.pos.clone().applyMatrix4(f.cam.matrixWorldInverse); used.push(Math.atan2(n.y, n.x)); } if (used.every((u) => Math.abs(Math.atan2(Math.sin(u - ang), Math.cos(u - ang))) > 0.4)) { reds--; used.push(ang); this.edge(q.t.pos, w, h, dist(q.d), RED, P, T, 0.92); } }
        else if (!on && follow && !eye && !q.t.job && arrows > 0 && (q.t.kind === f.want || f.want === 'any')) { const g = q.t.pos.clone().applyMatrix4(f.cam.matrixWorldInverse), n = near ? near.pos.clone().applyMatrix4(f.cam.matrixWorldInverse) : null, ang = Math.atan2(g.y, g.x); if (n && !used.length) used.push(Math.atan2(n.y, n.x)); if (used.every((u) => Math.abs(Math.atan2(Math.sin(u - ang), Math.cos(u - ang))) > 0.6)) { used.push(ang); arrows--; this.edge(q.t.pos, w, h, dist(q.d), 'rgba(255,125,51,.75)', P, T, 0.82); } }
      }
      if (near) {
        const d = f.range(near), a = at(near.pos), lab = tag(near) + dist(d), m0 = 26;
        if (a && a.x > m0 && a.x < w - m0 && a.y > 70 && a.y < Math.min(h - m0, sill)) {
          const z = big(near, d), k = L ? f.lock.k : 0, done = L && k >= 1;
          P(() => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(a.x + i * z, a.y + j * z * 0.45); c.lineTo(a.x + i * z, a.y + j * z); c.lineTo(a.x + i * z * 0.45, a.y + j * z); } }, done || near.job ? RED : HOT, done ? 3 : 2);
          if (L) P(() => { c.arc(a.x, a.y, z * 1.42 + (1 - k) * 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(k, 0.04)); }, done ? RED : HOT, done ? 3 : 2);
          T(done ? `Locked ${lab}` : lab, a.x, a.y + z * 1.42 + 20, 15, done ? '#ffd9cf' : INK, 'center');
          if (f.hasGun && near.kind === 'air' && d < 1500) { const b = at(f.lead(near)); if (b) P(() => { c.arc(b.x, b.y, 5, 0, 7); }, '#8ff0c4', 2.5); }
        } else this.edge(near.pos, w, h, lab, near.job ? RED : HOT, P, T);
      }
    }
    const off = new Map<string, number>(); if (air && f.sortie) for (const q of f.sortie.marks.map((m) => ({ ...m, d: m.p.distanceTo(s.pos) })).sort((x, y) => x.d - y.d)) { const a = at(q.p), d = q.d; if (a && a.x > 26 && a.x < w - 26 && a.y > 70 && a.y < Math.min(h - 30, sill)) { P(() => { c.moveTo(a.x, a.y - 9); c.lineTo(a.x + 8, a.y); c.lineTo(a.x, a.y + 9); c.lineTo(a.x - 8, a.y); c.closePath(); }, q.col, 2.2); if (!f.seen.some((k) => k.t.pos.distanceTo(q.p) < 70)) T(`${q.text} ${dist(d)}`, a.x, a.y - 16, 14, INK, 'center'); } else if (d > 900 && !off.has(q.text)) { off.set(q.text, 1); this.edge(q.p, w, h, q.text, q.col, P, T, 1.12); } }
    if (air && f.sortie?.m.ceiling && f.sortie.alarm > 0.02 && !f.sortie.alarmed) { const k = f.sortie.alarm, x = w / 2 - 60, y = w < h ? (f.inside ? 152 : 100) : 60; c.fillStyle = SHADE; c.beginPath(); c.roundRect(x - 3, y - 3, 126, 14, 5); c.fill(); c.fillStyle = k > 0.6 ? RED : '#ffd257'; c.beginPath(); c.roundRect(x, y, 120 * k, 8, 3); c.fill(); T('Alarm', w / 2, y - 8, 14, INK, 'center'); }
    // friends, so you don't shoot at them
    if (air) for (const m of f.friends.list) { const a = at(m.pos), d = m.pos.distanceTo(s.pos); if (d > 90 && a && a.x > 10 && a.x < w - 10 && a.y > 60 && a.y < Math.min(h - 10, sill)) P(() => { c.moveTo(a.x - 7, a.y - 15); c.lineTo(a.x, a.y - 9); c.lineTo(a.x + 7, a.y - 15); }, '#8fd8ff', 2.4); }
    if (air && f.tanker && !f.tanker.leaving && !f.tanker.link) { const p = f.tanker.tip, d = p.distanceTo(s.pos), a = at(p); if (a && a.x > 30 && a.x < w - 30 && a.y > 70 && a.y < h - 30) { P(() => { c.arc(a.x, a.y, clamp(900 / d, 9, 40), 0, 7); }, '#8fd8ff', 2.5); T(`Tanker ${dist(d)}`, a.x, a.y - clamp(900 / d, 9, 40) - 8, 15, INK, 'center'); } else this.edge(p, w, h, 'Tanker', '#8fd8ff', P, T); }
    if (air && !s.hovering && f.panel?.glass) this.ladder(w, h, P, T);
    // a drop worked out by the crew: put your flight path on the line and the mark slides down it to the release
    if (f.run) {
      const { t, s: left, off, ok } = f.run, sp = Math.hypot(s.vel.x, s.vel.z), to = new THREE.Vector3(t.pos.x - s.pos.x, 0, t.pos.z - s.pos.z).normalize(), climb = Math.atan2(s.vel.y, sp), dir = (p: number) => at(to.clone().multiplyScalar(Math.cos(p) * 4000).setY(Math.sin(p) * 4000).add(s.pos)), A = dir(climb + 0.21), B = dir(climb - 0.1), me = at(s.pos.clone().addScaledVector(s.vel, 12)), col = ok ? '#8ff0c4' : '#ffd257', past = left < -0.3;
      if (me) P(() => { c.arc(me.x, me.y, 7, 0, 7); c.moveTo(me.x - 20, me.y); c.lineTo(me.x - 7, me.y); c.moveTo(me.x + 7, me.y); c.lineTo(me.x + 20, me.y); c.moveTo(me.x, me.y - 7); c.lineTo(me.x, me.y - 15); }, col);
      if (A && B && !past && to.dot(s.vel) > 0) { P(() => { c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); }, col, ok ? 3 : 2); const r = dir(climb + 0.2 * clamp(left / 12)); if (r) P(() => { const l = Math.hypot(A.x - B.x, A.y - B.y) || 1, nx = (A.y - B.y) / l, ny = -(A.x - B.x) / l; c.moveTo(r.x - nx * 16, r.y - ny * 16); c.lineTo(r.x + nx * 16, r.y + ny * 16); }, col, 4); }
      if (me) T(past || to.dot(s.vel) <= 0 ? 'Come round again' : left > 30 ? `Fly at the ${t.name.toLowerCase()}` : ok ? `Drop in ${Math.ceil(left)} s` : `Steer ${off > 0 ? 'right' : 'left'}`, me.x, me.y + 34, 17, INK, 'center');
    }
    // keep the laser on it until the bomb hits
    if (f.beam) { const { t, ok, s: left, why } = f.beam, a = at(t.pos), lab = ok ? `Lasing ${Math.ceil(left)} s` : `Laser lost: ${why}`, col = ok ? '#8ff0c4' : RED; if (a && a.x > 26 && a.x < w - 26 && a.y > 70 && a.y < Math.min(h - 26, sill)) { P(() => { c.moveTo(a.x, a.y - 17); c.lineTo(a.x + 17, a.y); c.lineTo(a.x, a.y + 17); c.lineTo(a.x - 17, a.y); c.closePath(); }, col, 2.5); T(lab, a.x, a.y - 26, 15, INK, 'center'); } else this.edge(t.pos, w, h, lab, col, P, T); }
    // bomb and rocket fall point
    const im = air && !f.input.gearDown && !f.run ? f.impact() : null; if (im) { const a = at(im), b = at(f.aim()); if (a && a.y < sill) { P(() => { if (b) { c.moveTo(b.x, b.y + 15); c.lineTo(a.x, a.y - 13); } c.moveTo(a.x + 13, a.y); c.arc(a.x, a.y, 13, 0, 7); c.moveTo(a.x - 5, a.y); c.lineTo(a.x + 5, a.y); c.moveTo(a.x, a.y - 5); c.lineTo(a.x, a.y + 5); }, '#ffd257'); } }
    if (f.boat.now && f.boat.now.d < 6500 && f.boat.now.d > 0) drawPass(c, f, f.boat.now, w, h, P, T);
    if (f.inside && f.dmg.cracks.length) { c.lineWidth = 1.2; for (const l of f.dmg.cracks) { c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h))); c.strokeStyle = 'rgba(245,250,255,.75)'; c.stroke(); c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x * w + 1, y * h + 1.2) : c.moveTo(x * w + 1, y * h + 1.2))); c.strokeStyle = 'rgba(10,20,25,.35)'; c.stroke(); } }
    if (air && f.dmg.faults.size && !f.input.gearDown) { const b = f.nearest(), a = at(b.p.clone().setY(b.p.y + 20)); if (b.d > 1500) { if (a && a.x > 30 && a.x < w - 30 && a.y > 70 && a.y < Math.min(h - 30, sill)) { P(() => { c.moveTo(a.x - 7, a.y - 22); c.lineTo(a.x, a.y - 13); c.lineTo(a.x + 7, a.y - 22); }, '#8ff0c4'); T(`${b.name} ${dist(b.d)}`, a.x, a.y - 29, 15, INK, 'center'); } else this.edge(b.p, w, h, b.name, '#8ff0c4', P, T, 1.08); } }
    // the way home
    if (air && !(f.boat.now && f.boat.now.d < 6500) && (f.input.gearDown || s.fuel < 0.15 || (f.spec.kind === 'delivery' && !f.sortie) || f.sortie?.phase === 'home')) { const home = f.home, d = home.distanceTo(s.pos), a = at(home), t = `${f.homeName} ${dist(d)}`, min = f.ops === 'vertical' ? 60 : 1300; if (d > min) { if (a && a.x > 30 && a.x < w - 30 && a.y > 70 && a.y < h - 30) { P(() => { c.moveTo(a.x - 7, a.y - 22); c.lineTo(a.x, a.y - 13); c.lineTo(a.x + 7, a.y - 22); }, '#8ff0c4'); T(t, a.x, a.y - 29, 15, INK, 'center'); } else if (d > Math.min(2500, min * 2)) this.edge(home, w, h, f.homeName, '#8ff0c4', P, T); } }
  }
  /** Climb bars and heading, for the cockpit view. */
  private ladder(w: number, h: number, P: (d: () => void, c?: string, l?: number) => void, T: (t: string, x: number, y: number, s: number, c?: string, a?: CanvasTextAlign) => void) {
    const f = this.f, s = f.sim, c = this.g, col = 'rgba(150,245,180,.85)', fw = s.vel.clone().setY(0).normalize(), bank = s.bank(), cs = Math.cos(bank), sn = Math.sin(bank), k = Math.min(w, 420);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const r = (d * Math.PI) / 180, p = fw.clone().multiplyScalar(Math.cos(r) * 3000).add(new THREE.Vector3(0, Math.sin(r) * 3000, 0)).add(s.pos), a = f.project(p, w, h); if (!a || a.y < 80 || a.y > h * 0.62 || Math.abs(a.x - w / 2) > k * 0.4) continue; const L = k * (d ? 0.1 : 0.2), g = k * 0.07; P(() => { for (const q of [-1, 1]) { const x0 = q * g, x1 = q * (g + L); c.moveTo(a.x + x0 * cs, a.y - x0 * sn); c.lineTo(a.x + x1 * cs, a.y - x1 * sn); } }, col, d ? 1.4 : 2); if (d) T(String(d), a.x + (g + L + 14) * cs, a.y - (g + L + 14) * sn + 5, 13, col, 'center'); }
    const hd = Math.round((((-s.heading * 180) / Math.PI) % 360 + 360) % 360); T(String(hd).padStart(3, '0'), w / 2, 66, 16, col, 'center');
  }
  private edge(p: THREE.Vector3, w: number, h: number, lab: string, col: string, P: (d: () => void, c?: string, l?: number) => void, T: (t: string, x: number, y: number, s: number, c?: string, a?: CanvasTextAlign) => void, k = 1) {
    const v = p.clone().applyMatrix4(this.f.cam.matrixWorldInverse), a = Math.atan2(-v.y, v.x), cx = w / 2, cy = h * (w < h ? (this.f.inside ? 0.4 : 0.31) : 0.4), rx = Math.min(w / 2 - 34, 250) * k, ry = Math.min(h * (w < h ? 0.14 : 0.24), 190) * k, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, c = this.g;
    P(() => { const q = (r: number, o: number) => [x + Math.cos(a + o) * r, y + Math.sin(a + o) * r] as const; c.moveTo(...q(10, 2.5)); c.lineTo(...q(10, 0)); c.lineTo(...q(10, -2.5)); }, col, 3); T(lab, x - Math.cos(a) * 16, y - Math.sin(a) * 18 + 5, 15, INK, Math.cos(a) > 0.4 ? 'right' : Math.cos(a) < -0.4 ? 'left' : 'center');
  }
  close() { this.off.abort(); this.view.takeover = null; this.view.renderer.setPixelRatio(this.pr0); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); this.f.dispose(); }
}
