// 3D viewer: holds one aircraft, animates its moving parts, and draws only when something changes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { V, clamp, lerp, smooth } from './geo';
import { Kit } from './materials';
import { World } from './scene';
import { bounds, buildModular, type Aircraft } from './modular';
import { buildDelivery } from './delivery';
import type { Spec } from './specs';
import type { Node, Zone } from './parts';

export const build = (s: Spec, kit: Kit): Aircraft => (s.kind === 'delivery' ? buildDelivery(s, kit) : buildModular(s, kit));

export class Viewer {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, 0.1, 2000); ctl: OrbitControls; kit: Kit; world: World;
  ac: Aircraft | null = null; spec: Spec | null = null;
  /** set from the systems report: 0..1 wing droop, 0..1 tail glow at full throttle */
  strain = { droop: 0, hot: 0 };
  want = { explode: 0, engine: false, gearUp: false, doors: true, xray: false };
  private now = { explode: 0, power: 0, gear: 0, doors: 1, sweep: 0, droop: 0, hot: 0 };
  private wasE = 0; private t = 0; private last = 0; private dirty = 3; private hi = { zone: '' as Zone | '', t: 0 }; private hiMats: [THREE.MeshPhysicalMaterial, THREE.MeshStandardMaterial] | null = null;
  private shot: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; t: number } | null = null;
  private smoke: THREE.Points | null = null; private smokeU = { uT: { value: 0 }, uA: { value: 0 }, uS: { value: 1 } };
  onPick: (z: Zone) => void = () => {};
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
    Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.75, minDistance: 2.5, maxDistance: 34, maxPolarAngle: 1.535, enablePan: true, panSpeed: 0.6 });
    this.ctl.addEventListener('change', () => this.poke());
    this.ctl.addEventListener('start', () => (this.shot = null));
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
    this.renderer.setSize(w, d, true); this.cam.aspect = w / d; if (w > 700) this.cam.setViewOffset(w, d, -0.07 * w, 0, w, d); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); // leave room for the risk list this.poke(3);
  }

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
    if (reframe) this.frameUp(old ? 0.9 : 0);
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
  frameUp(dur = 0.9, zone: Zone | 'all' = 'all') {
    if (!this.ac) return;
    const { len, span, height } = this.ac.size, zoneView: Record<string, [number, number, number, number]> = { // azimuth, elevation, closeness, fore/aft focus
      all: [38, 8, 1, 0], engine: [this.ac.props.length && this.ac.flames.length === 0 ? 32 : 152, 12, 0.78, 0], aero: [46, 30, 1.0, 0], weapons: [40, -2, 0.86, 0], defence: [128, 16, 0.86, -0.04], radar: [28, 8, 0.62, 0.22], special: [52, 18, 0.66, 0.12], show: [140, 18, 0.95, 0], cargo: [72, 8, 0.85, 0], gear: [44, 2, 0.8, 0], body: [38, 11, 1, 0] };
    const [az, el, k0, fz] = zoneView[zone] ?? zoneView.all, k = k0 * (1 + 0.34 * this.now.explode), A = (az * Math.PI) / 180, E = (el * Math.PI) / 180, fov = (this.cam.fov * Math.PI) / 360;
    const proj = Math.abs(Math.sin(A)) * len + Math.abs(Math.cos(A)) * span, dist = Math.max((proj * 0.5) / Math.tan(fov) / this.cam.aspect, (height * 1.5 + len * Math.sin(Math.abs(E)) * 0.4) / 2 / Math.tan(fov)) * 0.9 * k + Math.min(len, span) * 0.17 * k;
    const ty = height * 0.42, tgt = V(0, ty, fz * len), pos = V(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)).multiplyScalar(dist).add(tgt);
    pos.y = Math.max(0.55, pos.y);
    if (dur <= 0 || this.reduced) { this.cam.position.copy(pos); this.ctl.target.copy(tgt); this.ctl.update(); this.poke(); return; }
    this.shot = { from: [this.cam.position.clone(), this.ctl.target.clone()], to: [pos, tgt], t: 0 };
  }
  /** Ghosts the skin so the engine, radar and tanks show through. */
  xray(on: boolean) { this.want.xray = on; this.skin(); this.poke(3); }
  private skin() { const m = this.ac?.paint, on = this.want.xray; if (!m || m.transparent === on) return; m.transparent = on; m.opacity = on ? 0.16 : 1; m.depthWrite = !on; m.needsUpdate = true; this.hiMats?.forEach((q) => q.dispose()); this.hiMats = null; }
  flash(zone: Zone) { this.hi = { zone, t: 1 }; this.poke(); }

  private pose(dt: number) {
    const ac = this.ac!; const n = this.now, w = this.want, T = this.t;
    const to = (a: number, b: number, r: number) => (Math.abs(a - b) < 0.0015 ? b : lerp(a, b, 1 - Math.exp(-dt * r)));
    const before = n.explode + n.gear * 10 + n.doors * 100 + n.sweep * 1000 + n.droop * 5e4, snap = dt === 0;
    if (!snap) { n.explode = to(n.explode, w.explode, 9); n.gear = to(n.gear, w.gearUp ? 1 : 0, 3.2); n.doors = to(n.doors, w.doors ? 1 : 0, 4); n.power = to(n.power, w.engine ? 1 : 0, 1.7); n.droop = to(n.droop, this.strain.droop, 5); n.hot = to(n.hot, w.engine ? this.strain.hot : 0, 0.55); if (this.spec?.kind === 'modular') n.sweep = to(n.sweep, this.spec.sweep, 5); }
    const e = n.explode, q = new THREE.Quaternion();
    if (e !== this.wasE) { const k = (1 + 0.34 * e) / (1 + 0.34 * this.wasE); this.cam.position.sub(this.ctl.target).multiplyScalar(k).add(this.ctl.target); this.wasE = e; } // step back as it comes apart
    const walk = (k: Node) => { const u = k.g.userData; k.g.position.copy(u.base).addScaledVector(u.explode, e * 1.05); k.kids.forEach(walk); if (k.flex) k.g.rotation.z = -k.flex * n.droop * 0.09; };
    ac.nodes.forEach(walk);
    // control check while the engine runs
    const chk = this.reduced ? 0 : n.power, sx = Math.sin(T * 1.3) * chk, sy = Math.sin(T * 0.9 + 1) * chk;
    for (const c of ac.controls) {
      const a = { aileron: sx * 0.3 * c.side, flap: 0, elevator: sy * 0.22, stab: sy * 0.16 + sx * 0.07 * c.side, canard: -sy * 0.2, rudder: sx * 0.24, ruddervator: sy * 0.18 + sx * 0.14 * c.side }[c.kind] ?? 0;
      c.node.g.quaternion.setFromAxisAngle(c.axis, a);
    }
    for (const c of ac.swing) c.node.g.quaternion.setFromAxisAngle(c.axis, c.side * n.sweep * 0.84);
    for (const c of ac.nozzles) c.node.g.quaternion.setFromAxisAngle(c.axis, sy * 0.24 + sx * 0.08 * c.side);
    for (const c of ac.bay) c.node.g.quaternion.setFromAxisAngle(c.axis, c.kind === 'ramp' ? -0.56 * n.doors : c.kind === 'cargo' ? 1.85 * n.doors : c.side * 1.72 * n.doors);
    const gt = smooth(0, 1, n.gear);
    for (const c of ac.gear) { if (c.kind === 'fixed') continue; c.node.g.quaternion.copy(q.setFromAxisAngle(c.axis, gt * 1.5)); c.node.g.visible = n.gear < 0.97; c.node.g.scale.setScalar(1 - 0.35 * gt); }
    // props and fire
    const u = ac.paint.userData.u; if (u) u.uHot.value = n.hot;
    this.kit.power.value = n.power; this.kit.time.value = T; this.kit.disc.opacity = smooth(0.35, 0.9, n.power) * 0.75;
    for (const p of ac.props) { p.spin.g.rotation.z += dt * n.power * 34 * p.dir; p.blades.g.visible = n.power < 0.72; p.disc.g.visible = n.power > 0.35; }
    for (const f of ac.flames) f.g.visible = n.power > 0.02;
    if (this.smoke) { this.smoke.visible = n.power > 0.02; this.smokeU.uT.value = T; this.smokeU.uA.value = n.power; this.smokeU.uS.value = (this.renderer.domElement.height / 2) / Math.tan((this.cam.fov * Math.PI) / 360); }
    // stance: sit on the wheels, or bank in flight
    const [A, B] = ac.contact, th = Math.atan2(A.y - B.y, A.z - B.z), up = th > 1.6 ? th - Math.PI : th < -1.6 ? th + Math.PI : th, cz = ac.body.userData.cz, lift = e * 1.1;
    ac.body.position.set(0, 0, -cz);
    ac.group.rotation.set(up, 0, 0); ac.group.position.set(0, -(A.y * Math.cos(up) - (A.z - cz) * Math.sin(up)) + lift, 0);
    const moved = before !== n.explode + n.gear * 10 + n.doors * 100 + n.sweep * 1000 + n.droop * 5e4;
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
    if (!this.ac) return;
    const moving = dt > 0 ? this.pose(dt) : false;
    if (this.shot) { const s = this.shot; s.t = Math.min(1, s.t + dt / 0.9); const k = smooth(0, 1, s.t); const a = new THREE.Spherical().setFromVector3(s.from[0].clone().sub(s.from[1])), b = new THREE.Spherical().setFromVector3(s.to[0].clone().sub(s.to[1])); if (b.theta - a.theta > Math.PI) b.theta -= Math.PI * 2; if (b.theta - a.theta < -Math.PI) b.theta += Math.PI * 2; this.ctl.target.lerpVectors(s.from[1], s.to[1], k); this.cam.position.setFromSpherical(new THREE.Spherical(lerp(a.radius, b.radius, k), lerp(a.phi, b.phi, k), lerp(a.theta, b.theta, k))).add(this.ctl.target); if (s.t >= 1) this.shot = null; this.poke(); }
    if (this.hi.t > 0) { this.hi.t -= dt * 1.5; this.highlight(); this.poke(); }
    this.ctl.update();
    if (moving) this.poke();
    this.world.cutaway(this.cam.position);
    if (this.dirty > 0) { this.dirty--; this.renderer.render(this.scene, this.cam); }
  }

  /** Draws a preset into a small 2D canvas using the main renderer. */
  snap(spec: Spec, out: HTMLCanvasElement) {
    const r = this.renderer, pr = r.getPixelRatio(), el = r.domElement, w = Math.min(out.width, el.width), h = Math.min(out.height, el.height), keep = { ac: this.ac, spec: this.spec, want: { ...this.want }, now: { ...this.now }, smoke: this.smoke, hi: this.hiMats };
    if (keep.ac) keep.ac.group.visible = false;
    const ac = build(spec, this.kit); this.ac = ac; this.spec = spec; this.smoke = null; this.scene.add(ac.group);
    Object.assign(this.want, { explode: 0, engine: false, gearUp: false, doors: spec.kind === 'modular' }); Object.assign(this.now, { explode: 0, power: 0, gear: 0, doors: 0, sweep: spec.kind === 'modular' ? spec.sweep : 0, droop: 0, hot: 0 });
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
