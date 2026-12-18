// 3D viewer: holds one aircraft, animates its moving parts, and draws only when something changes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { V, clamp, lerp, smooth } from './geo';
import { Kit } from './materials';
import { World } from './scene';
import { bounds, buildModular, type Aircraft } from './modular';
import { buildDelivery } from './delivery';
import { buildPatrol } from './patrol';
import { buildBomber } from './bomber';
import type { Spec } from './specs';
import { ease, rig, stance } from './rig';
import type { Zone } from './parts';

export const build = (s: Spec, kit: Kit): Aircraft => (s.kind === 'patrol' ? buildPatrol(s, kit) : s.kind === 'bomber' ? buildBomber(s, kit) : s.kind === 'delivery' ? buildDelivery(s, kit) : buildModular(s, kit));

type Lens = [fov: number, x: number, y: number];

export class Viewer {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, 0.1, 2000); ctl: OrbitControls; kit: Kit; world: World;
  ac: Aircraft | null = null; spec: Spec | null = null;
  /** set from the systems report: 0..1 wing droop, 0..1 tail glow at full throttle */
  strain = { droop: 0, hot: 0 };
  want = { explode: 0, engine: false, gearUp: false, doors: true, xray: false, fold: false, hover: false, probe: false };
  private now = { explode: 0, power: 0, gear: 0, doors: 1, sweep: 0, droop: 0, hot: 0, fold: 0, jet: 0, hook: 0, probe: 0 };
  /** the person has turned the view themselves, so leave it alone */ private moved = false; private wasE = 0; private t = 0; private last = 0; private dirty = 3; private hi = { zone: '' as Zone | '', t: 0 }; private hiMats: [THREE.MeshPhysicalMaterial, THREE.MeshStandardMaterial] | null = null;
  private shot: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; lens: [Lens, Lens]; t: number } | null = null;
  /** field of view, and how far the picture is shifted, px */ private lens: Lens = [28, 0, 0]; private size = [1, 1]; private zone: Zone | 'all' | 'front' = 'all';
  /** Loadout page: look at the plane head-on, between these margins in px */ front: { top: number; bottom: number } | null = null;
  /** after each picture */ onDraw: () => void = () => {};
  private smoke: THREE.Points | null = null; private smokeU = { uT: { value: 0 }, uA: { value: 0 }, uS: { value: 1 } };
  onPick: (z: Zone) => void = () => {};
  /** Set while flying: takes over drawing from the hangar. */ takeover: ((dt: number) => void) | null = null;
  reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

  constructor(host: HTMLElement, public mobile: boolean) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    r.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
    host.prepend(r.domElement);
    this.kit = new Kit(mobile, Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.world = new World(this.scene, r, this.kit, mobile);
    this.ctl = new OrbitControls(this.cam, r.domElement);
    Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.75, minDistance: 2.5, maxDistance: 60, maxPolarAngle: 1.535, enablePan: true, panSpeed: 0.6 });
    this.ctl.addEventListener('change', () => this.poke());
    this.ctl.addEventListener('start', () => { this.shot = null; this.moved = true; });
    const ray = new THREE.Raycaster(); let dn = [0, 0];
    r.domElement.addEventListener('pointerdown', (e) => (dn = [e.clientX, e.clientY]));
    r.domElement.addEventListener('pointerup', (e) => {
      if (!this.ac || this.want.xray || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 6) return;
      const b = r.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam);
      const h = ray.intersectObject(this.ac.group, true).find((q) => q.object.visible && ['paint', 'solid', 'glass'].includes(q.object.userData.bucket));
      if (h) this.onPick(h.object.userData.zone);
    });
    new ResizeObserver(() => this.resize(host)).observe(host);
    this.resize(host);
  }
  poke(n = 2) { this.dirty = Math.max(this.dirty, n); }
  start() { const f = (t: number) => { requestAnimationFrame(f); this.frame(t); }; requestAnimationFrame(f); }
  private resize(h: HTMLElement) {
    const w = h.clientWidth, d = h.clientHeight; if (!w || !d) return;
    this.renderer.setSize(w, d, true); this.size = [w, d]; this.optics();
    if (this.ac && !this.moved && !this.takeover) this.frameUp(this.shot ? 0.9 : 0, this.zone); this.poke(3);
  }

  private optics() { const [w, d] = this.size, [fov, x, y] = this.lens; this.cam.fov = fov; this.cam.aspect = w / d; this.cam.setViewOffset(w, d, x, y, w, d); this.cam.updateProjectionMatrix(); }
  /** Swings to the head-on loadout view, or back. */
  look(front: Viewer['front']) { const was = !!this.front; this.front = front; if (!!front === was) return; this.moved = false; this.frameUp(0.9); }
  /** Where each hardpoint is in the picture, px. */
  spots() { const [w, d] = this.size, v = V(); return (this.ac?.spots ?? []).map((q) => { v.copy(q.at).applyMatrix4(this.ac!.body.matrixWorld).project(this.cam); return { id: q.id, side: q.side, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * d }; }); }

  show(spec: Spec, reframe: boolean) {
    const old = this.ac;
    const ac = build(spec, this.kit);
    if (old) { this.scene.remove(old.group); old.dispose(); }
    this.hiMats?.forEach((m) => m.dispose()); this.hiMats = null; this.smoke = null;
    this.ac = ac; this.spec = spec; this.scene.add(ac.group);
    const bb = bounds(ac.body); ac.body.userData.cz = (bb.min.z + bb.max.z) / 2;
    if (spec.kind === 'modular') this.now.sweep = spec.sweep;
    if (ac.smoke.length) this.makeSmoke(ac);
    this.skin(); this.pose(0);
    if (reframe) { this.moved = false; this.frameUp(old ? 0.9 : 0); }
    else if (old && Math.abs(ac.size.len / old.size.len - 1) > 0.04) this.cam.position.sub(this.ctl.target).multiplyScalar(ac.size.len / old.size.len).add(this.ctl.target); // a longer body needs a step back
    this.renderer.shadowMap.needsUpdate = true; this.poke(4);
    return ac;
  }
  private makeSmoke(ac: Aircraft) {
    const n = 220, pos: number[] = [], sd: number[] = [], col: number[] = [], cs = [[1, 0.42, 0.14], [0.2, 0.5, 0.95]];
    ac.smoke.forEach((p, i) => { for (let k = 0; k < n; k++) { pos.push(p.x, p.y, p.z); sd.push(k / n, Math.random(), Math.random()); col.push(...cs[i % 2]); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 3)); g.setAttribute('cc', new THREE.Float32BufferAttribute(col, 3));
    this.smoke = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.smokeU, vertexShader: 'attribute vec3 sd,cc; uniform float uT,uS; varying float vA; varying vec3 vC; void main(){ float a=fract(sd.x+uT*.3); vA=1.-a; vC=mix(cc,vec3(1.),.25+.2*sd.y); vec3 p=position+vec3((sd.y-.5)*a*.9,(sd.z-.5)*a*.9,-.2-a*9.); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uS*(.3+a*1.5)/-m.z; }', fragmentShader: 'uniform float uA; varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC,smoothstep(1.,.1,d)*.34*vA*uA);\n#include <colorspace_fragment>\n}' }));
    this.smoke.frustumCulled = false; this.smoke.renderOrder = 5; ac.body.add(this.smoke);
  }

  /** Camera presets per zone. Angles are measured from the nose, positive to the plane's left. */
  frameUp(dur = 0.9, zone: Zone | 'all' | 'front' = 'all') {
    if (!this.ac) return; if (this.front) zone = 'front'; else if (zone === 'front') zone = 'all'; this.zone = zone; const [w, d] = this.size;
    if (zone === 'front') { // a long lens keeps the far pylons from looking smaller
      const { span, height } = this.ac.size, { top, bottom } = this.front!, room = Math.max(60, d - top - bottom), scale = Math.min((w - 26) / span, room / (height + 0.3)), fov = 16, dist = d / scale / 2 / Math.tan((fov * Math.PI) / 360), ty = height / 2, e = 0.035;
      return this.goto(dur, V(0, ty + Math.sin(e) * dist, Math.cos(e) * dist), V(0, ty, 0), [fov, 0, d / 2 - top - room / 2]);
    }
    const base = 28;
    const { len, span, height } = this.ac.size, zoneView: Record<string, [number, number, number, number]> = { // azimuth, elevation, closeness, fore/aft focus
      all: [38, 8, 1, 0], engine: [this.ac.props.length && this.ac.flames.length === 0 ? 32 : 152, 12, 0.78, 0], aero: [46, 30, 1.0, 0], weapons: [40, -2, 0.86, 0], defence: [128, 16, 0.86, -0.04], radar: [28, 8, 0.62, 0.22], special: [52, 18, 0.66, 0.12], show: [140, 18, 0.95, 0], cargo: [72, 8, 0.85, 0], gear: [44, 2, 0.8, 0], body: [38, 11, 1, 0] };
    const [az, el, k0, fz] = zoneView[zone] ?? zoneView.all, k = k0 * (1 + 0.34 * this.now.explode), A = (az * Math.PI) / 180, E = (el * Math.PI) / 180, fov = (base * Math.PI) / 360;
    const proj = Math.abs(Math.sin(A)) * len + Math.abs(Math.cos(A)) * span, dist = Math.max((proj * 0.5) / Math.tan(fov) / this.cam.aspect, (height * 1.5 + len * Math.sin(Math.abs(E)) * 0.4) / 2 / Math.tan(fov)) * 0.9 * k + Math.min(len, span) * 0.17 * k;
    const ty = height * 0.42, tgt = V(0, ty, fz * len), pos = V(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)).multiplyScalar(dist).add(tgt);
    pos.y = Math.max(0.55, pos.y);
    this.goto(dur, pos, tgt, [base, w > 700 ? -0.07 * w : 0, 0]); // a wide picture leaves room for the risk list
  }
  private goto(dur: number, pos: THREE.Vector3, tgt: THREE.Vector3, lens: Lens) {
    if (dur <= 0 || this.reduced) { this.shot = null; this.lens = lens; this.optics(); this.cam.position.copy(pos); this.ctl.target.copy(tgt); this.ctl.update(); this.poke(); return; }
    this.shot = { from: [this.cam.position.clone(), this.ctl.target.clone()], to: [pos, tgt], lens: [[...this.lens], lens], t: 0 };
  }
  /** Ghosts the skin so the engine, radar and tanks show through. */
  xray(on: boolean) { this.want.xray = on; this.skin(); this.poke(3); }
  private skin() { const m = this.ac?.paint, on = this.want.xray; if (!m || m.transparent === on) return; m.transparent = on; m.opacity = on ? 0.16 : 1; m.depthWrite = !on; m.needsUpdate = true; this.hiMats?.forEach((q) => q.dispose()); this.hiMats = null; }
  flash(zone: Zone) { this.hi = { zone, t: 1 }; this.poke(); }

  private pose(dt: number) {
    const ac = this.ac!; const n = this.now, w = this.want, T = this.t;
    const to = (a: number, b: number, r: number) => ease(a, b, r, dt);
    const before = n.explode + n.gear * 10 + n.doors * 100 + n.sweep * 1000 + n.droop * 5e4 + n.fold * 7e5 + n.jet * 9e6 + n.hook * 1e8 + n.probe * 7e8, snap = dt === 0;
    if (!snap) { n.explode = to(n.explode, w.explode, 9); n.gear = to(n.gear, w.gearUp ? 1 : 0, 3.2); n.doors = to(n.doors, w.doors ? 1 : 0, 4); n.power = to(n.power, w.engine ? 1 : 0, 1.7); n.droop = to(n.droop, this.strain.droop, 5); n.fold = to(n.fold, w.fold && ac.fold.length ? 1 : 0, 2.2); n.jet = to(n.jet, w.hover && ac.swivel.length ? 1 : 0, 2.2); n.probe = to(n.probe, w.probe ? 1 : 0, 2.4); n.hook = to(n.hook, w.hover || w.fold ? 1 : 0, 3); n.hot = to(n.hot, w.engine ? this.strain.hot : 0, 0.55); if (this.spec?.kind === 'modular') n.sweep += clamp((this.spec.sweep - n.sweep) * 2.2, -0.3, 0.3) * dt; if (this.spec?.kind === 'modular' && Math.abs(this.spec.sweep - n.sweep) < 0.002) n.sweep = this.spec.sweep; }
    const e = n.explode;
    if (e !== this.wasE) { const k = (1 + 0.34 * e) / (1 + 0.34 * this.wasE); this.cam.position.sub(this.ctl.target).multiplyScalar(k).add(this.ctl.target); this.wasE = e; } // step back as it comes apart
    const chk = this.reduced ? 0 : n.power, roll = Math.sin(T * 1.3) * chk, pitch = -Math.sin(T * 0.9 + 1) * chk; // control check while the engine runs
    rig(ac, this.kit, { ...n, burn: n.power, roll, pitch, yaw: roll, flap: 0, jet: n.jet, fold: n.fold, hook: n.hook, probe: n.probe }, T, dt);
    if (this.smoke) { this.smoke.visible = n.power > 0.02; this.smokeU.uT.value = T; this.smokeU.uA.value = n.power; this.smokeU.uS.value = (this.renderer.domElement.height / 2) / Math.tan((this.cam.fov * Math.PI) / 360); }
    // stance: sit on the wheels, or bank in flight
    const cz = ac.body.userData.cz, st = stance(ac, cz);
    ac.body.position.set(0, 0, -cz);
    ac.group.rotation.set(st.up, 0, 0); ac.group.position.set(0, st.height + e * 1.1, 0);
    const moved = before !== n.explode + n.gear * 10 + n.doors * 100 + n.sweep * 1000 + n.droop * 5e4 + n.fold * 7e5 + n.jet * 9e6 + n.hook * 1e8 + n.probe * 7e8;
    if (snap || moved || (n.power > 0.02 && n.power < 0.98)) this.renderer.shadowMap.needsUpdate = true;
    return moved || n.power > 0.003 || n.hot > 0.003;
  }
  private highlight() {
    const ac = this.ac!, z = this.hi.zone, g = this.hi.t > 0 ? Math.sin(clamp(this.hi.t) * Math.PI) * 0.36 : 0;
    if (!this.hiMats) { const p = (ac.paint.clone() as THREE.MeshPhysicalMaterial); p.onBeforeCompile = ac.paint.onBeforeCompile; p.customProgramCacheKey = ac.paint.customProgramCacheKey; const s = this.kit.solidMat.clone(); s.onBeforeCompile = this.kit.solidMat.onBeforeCompile; p.emissive.set(0xff6a1e); s.emissive.set(0xff6a1e); this.hiMats = [p, s]; }
    this.hiMats.forEach((m) => (m.emissiveIntensity = g));
    ac.body.traverse((o: any) => { if (!o.isMesh) return; const b = o.userData.bucket; if (b !== 'paint' && b !== 'solid') return; const on = g > 0.002 && o.userData.zone === z; o.material = b === 'paint' ? (on ? this.hiMats![0] : ac.paint) : on ? this.hiMats![1] : this.kit.solidMat; });
  }
  frame(t: number) {
    const dt = Math.min(0.05, (t - this.last) / 1000 || 0); this.last = t; this.t += dt;
    if (this.takeover) { this.takeover(dt); return; }
    if (!this.ac) return;
    const moving = dt > 0 ? this.pose(dt) : false;
    if (this.shot) { const s = this.shot; s.t = Math.min(1, s.t + dt / 0.9); const k = smooth(0, 1, s.t); const a = new THREE.Spherical().setFromVector3(s.from[0].clone().sub(s.from[1])), b = new THREE.Spherical().setFromVector3(s.to[0].clone().sub(s.to[1])); if (b.theta - a.theta > Math.PI) b.theta -= Math.PI * 2; if (b.theta - a.theta < -Math.PI) b.theta += Math.PI * 2; this.ctl.target.lerpVectors(s.from[1], s.to[1], k); this.cam.position.setFromSpherical(new THREE.Spherical(lerp(a.radius, b.radius, k), lerp(a.phi, b.phi, k), lerp(a.theta, b.theta, k))).add(this.ctl.target); this.lens = s.lens[0].map((q, i) => (i ? lerp(q, s.lens[1][i], k) : (360 / Math.PI) * Math.atan(1 / lerp(1 / Math.tan((q * Math.PI) / 360), 1 / Math.tan((s.lens[1][0] * Math.PI) / 360), k)))) as Lens; this.optics(); if (s.t >= 1) this.shot = null; this.poke(); }
    if (this.hi.t > 0) { this.hi.t -= dt * 1.5; this.highlight(); this.poke(); }
    this.ctl.update();
    if (moving) this.poke();
    this.world.cutaway(this.cam.position);
    if (this.dirty > 0) { this.dirty--; this.renderer.render(this.scene, this.cam); this.onDraw(); }
  }

  /** Draws a preset into a small 2D canvas using the main renderer. */
  snap(spec: Spec, out: HTMLCanvasElement) {
    const r = this.renderer, pr = r.getPixelRatio(), el = r.domElement, w = Math.min(out.width, el.width), h = Math.min(out.height, el.height), keep = { ac: this.ac, spec: this.spec, want: { ...this.want }, now: { ...this.now }, smoke: this.smoke, hi: this.hiMats };
    if (keep.ac) keep.ac.group.visible = false;
    const ac = build(spec, this.kit); this.ac = ac; this.spec = spec; this.smoke = null; this.scene.add(ac.group);
    Object.assign(this.want, { explode: 0, engine: false, gearUp: false, doors: spec.kind === 'modular', fold: false, hover: false }); Object.assign(this.now, { explode: 0, power: 0, gear: 0, doors: 0, sweep: spec.kind === 'modular' ? spec.sweep : 0, droop: 0, hot: 0, fold: 0, jet: 0, hook: 0, probe: 0 });
    const bb = bounds(ac.body); ac.body.userData.cz = (bb.min.z + bb.max.z) / 2;
    this.pose(0);
    const hang = this.world.hangar.visible, sky = this.world.sky.visible, bg = this.scene.background, env = this.scene.environment, fog = this.scene.fog;
    this.world.hangar.visible = this.world.sky.visible = false; this.scene.background = new THREE.Color(0x2a6b66); this.scene.environment = this.world.envHangar; this.scene.fog = null;
    const cam = new THREE.PerspectiveCamera(22, w / h, 0.1, 200), R = Math.max(ac.size.len, ac.size.span * 0.92), d = R * 1.72; cam.position.set(Math.sin(0.72) * d, d * 0.3, Math.cos(0.72) * d); cam.lookAt(0, ac.size.height * 0.42, 0);
    r.shadowMap.needsUpdate = true; r.setScissorTest(true); r.setViewport(0, 0, w / pr, h / pr); r.setScissor(0, 0, w / pr, h / pr); r.render(this.scene, cam);
    out.getContext('2d')!.drawImage(el, 0, el.height - h, w, h, 0, 0, out.width, out.height);
    r.setScissorTest(false); r.setViewport(0, 0, el.width / pr, el.height / pr);
    this.scene.remove(ac.group); ac.dispose(); this.world.hangar.visible = hang; this.world.sky.visible = sky; this.scene.background = bg; this.scene.environment = env; this.scene.fog = fog;
    this.ac = keep.ac; this.spec = keep.spec; this.smoke = keep.smoke; this.want = keep.want; this.now = keep.now; this.hiMats = keep.hi; if (keep.ac) keep.ac.group.visible = true;
    r.shadowMap.needsUpdate = true; r.render(this.scene, this.cam); this.poke(3);
  }
}
