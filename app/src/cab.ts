// The view from the seat: panel, windscreen frame, sight glass and a live radar scope. Drawn over the world with its own close-up camera.
import * as THREE from 'three';
import type { Flight } from './flight';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const GREEN = '#8ff0a8', AMBER = '#ffb45c', RED = '#ff5a40';

export class Cab {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(60, 1, 0.05, 6);
  private root = new THREE.Group(); private sun = new THREE.DirectionalLight(0xfff0dc, 2.6); private dash = new THREE.Group(); private bow = new THREE.Group(); private scope: THREE.Mesh; private dials: THREE.Mesh; private sc: CanvasRenderingContext2D; private dc: CanvasRenderingContext2D; private t = 0; private sway = new THREE.Vector3(); private font = 28; private junk: { dispose(): void }[] = [];
  constructor(env: THREE.Texture, private tier: 1 | 2 | 3 | 4) {
    this.scene.environment = env; this.scene.environmentIntensity = 1; this.scene.add(this.root, this.sun, this.sun.target, new THREE.HemisphereLight(0xcfe0ee, 0x2a2a26, 0.5)); this.root.add(this.dash, this.bow);
    const mat = (c: number, r = 0.85, m = 0) => { const q = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide }); this.junk.push(q); return q; }, keep = <T extends THREE.BufferGeometry>(g: T) => { this.junk.push(g); return g; };
    const hoodC = [0, 0x3d4436, 0x3b3f42, 0x34383c, 0x4b4f52][tier], hood = mat(hoodC, 0.95), face = mat([0, 0x59604f, 0x565c61, 0x43484d, 0x6a6f72][tier], 0.8), frame = mat([0, 0x78856a, 0x8b959a, 0x6b7379, 0xb4babc][tier], 0.6, 0.1), metal = mat(0x8b9092, 0.4, 0.7);
    // hood: a curved shelf that falls away to the sides
    const g = keep(new THREE.PlaneGeometry(1, 1, 40, 8)), P = g.attributes.position, lip = (x: number) => -0.152 - 0.34 * Math.abs(x) ** 2.2 - (tier === 4 ? 0.02 : 0);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 1.5, v = P.getY(i) + 0.5; P.setXYZ(i, x * (1 - v * 0.25), lip(x) - v * 0.035 - v * v * 0.03, -0.5 - v * 0.5); } g.computeVertexNormals(); this.dash.add(new THREE.Mesh(g, hood));
    const rim = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const x = (i / 12 - 1) * 0.74; return new THREE.Vector3(x, lip(x) - 0.004, -0.5); })); this.dash.add(new THREE.Mesh(keep(new THREE.TubeGeometry(rim, 48, 0.011, 8)), hood));
    const pg = keep(new THREE.PlaneGeometry(1.5, 1, 30, 1)), Q = pg.attributes.position; for (let i = 0; i < Q.count; i++) Q.setXYZ(i, Q.getX(i), Q.getY(i) > 0 ? lip(Q.getX(i)) - 0.006 : -0.8, -0.515); const panel = new THREE.Mesh(pg, face); this.dash.add(panel);
    const tex = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true }); this.junk.push(t, m); return { c: c.getContext('2d')!, m }; };
    const A = tex(256), B = tex(256); this.sc = A.c; this.dc = B.c; const sq = keep(new THREE.PlaneGeometry(0.15, 0.15)); this.scope = new THREE.Mesh(sq, A.m); this.dials = new THREE.Mesh(sq, B.m);
    for (const s of [this.scope, this.dials]) { const bez = new THREE.Mesh(keep(tier < 3 && s === this.scope ? new THREE.TorusGeometry(0.073, 0.006, 8, 40) : new THREE.PlaneGeometry(0.168, 0.168)), tier < 3 && s === this.scope ? metal : hood); bez.position.z = tier < 3 && s === this.scope ? 0.001 : -0.002; s.add(bez); this.dash.add(s); }
    // frame round the windscreen
    const tube = (pts: number[][], r: number, m: THREE.Material = frame) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number])))); return new THREE.Mesh(keep(new THREE.TubeGeometry(c, 40, r, 8)), m); }, arch = (a: number, h: number, z: number, y0: number, r: number) => tube(Array.from({ length: 15 }, (_, i) => { const t = (i / 14) * Math.PI; return [Math.cos(t) * a, y0 + Math.sin(t) * h, z]; }), r);
    if (tier === 1) { this.bow.add(arch(0.36, 0.52, -0.62, -0.2, 0.011)); for (const s of [1, -1]) this.bow.add(tube([[s * 0.2, -0.17, -0.8], [s * 0.2, 0.06, -0.76], [s * 0.19, 0.27, -0.66]], 0.009)); this.bow.add(tube([[-0.19, 0.27, -0.66], [0, 0.285, -0.67], [0.19, 0.27, -0.66]], 0.009)); }
    if (tier === 2) this.bow.add(arch(0.37, 0.5, -0.7, -0.2, 0.013), tube([[0, -0.16, -0.95], [0, 0.1, -0.86], [0, 0.3, -0.7]], 0.006));
    if (tier === 3) this.bow.add(arch(0.4, 0.5, -0.6, -0.2, 0.01));
    if (tier === 4) { for (const s of [1, -1]) this.bow.add(tube([[s * 0.16, -0.2, -0.9], [s * 0.15, 0.3, -0.75]], 0.016), tube([[s * 0.5, -0.2, -0.75], [s * 0.46, 0.32, -0.62]], 0.018)); this.bow.add(tube([[-0.6, 0.31, -0.64], [0, 0.31, -0.76], [0.6, 0.31, -0.64]], 0.022)); }
    // sight glass
    if (tier < 4) { const gl = new THREE.MeshBasicMaterial({ color: tier === 1 ? 0xd8e6d8 : 0xbdf0cf, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }); this.junk.push(gl); const w = [0, 0.075, 0.15, 0.2][tier], h = [0, 0.085, 0.15, 0.17][tier], y = tier === 1 ? -0.015 : 0.0, pane = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), gl); pane.position.set(0, y, -0.56); pane.rotation.x = -0.3; this.dash.add(pane); for (const s of [1, -1]) { const b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.0035, h + 0.05, 0.007)), metal); b.position.set((s * w) / 2, y - 0.025, -0.565); b.rotation.x = -0.3; this.dash.add(b); } const base = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 0.55, 0.03, 0.06)), hood); base.position.set(0, -0.15, -0.58); this.dash.add(base); }
  }
  /** Size the picture for this screen: upright phones get the scope left of the fire buttons, wide ones in the middle. */
  fit(main: THREE.PerspectiveCamera, w: number, h: number) {
    const tall = w < h, c = this.cam; c.fov = tall ? 62 : 54; c.aspect = w / h; c.setViewOffset(w, h, main.view?.offsetX ?? 0, main.view?.offsetY ?? 0, w, h);
    const half = Math.tan((c.fov * Math.PI) / 360) * 0.5, wide = half * c.aspect; this.dash.position.y = tall ? 0.012 : 0.04; this.scope.position.set(tall ? -wide * 0.36 : 0, tall ? -0.245 : -0.232, -0.5); const k = tall ? clamp(wide / 0.2, 0.75, 1.15) : 0.92; this.scope.scale.setScalar(k); this.dials.scale.setScalar(k); this.dials.position.set(tall ? wide * 0.5 : -0.17, this.scope.position.y, -0.5); this.bow.scale.x = tall ? clamp(wide / 0.27, 0.62, 1) : 1;
    const px = ((0.15 * k) / (2 * half)) * h; this.font = Math.max(22, (13.5 * 256) / px);
  }
  /** How far down the screen the panel starts, 0 to 1. */ edge() { return (1 - new THREE.Vector3(0, -0.15 + this.dash.position.y, -0.5).project(this.cam).y) / 2; }
  update(dt: number, f: Flight) {
    const s = f.sim, inv = f.cam.quaternion.clone().invert(); this.sun.position.copy(f.sunDir).applyQuaternion(inv).multiplyScalar(3);
    const to = new THREE.Vector3(clamp(-s.rr * 0.006, -0.012, 0.012), clamp((s.n - 1) * -0.0035, -0.02, 0.012), 0); this.sway.lerp(to, 1 - Math.exp(-dt * 7)); this.root.position.copy(this.sway); if (s.shake > 0.05) { const q = f.time * 47; this.root.position.x += Math.sin(q) * s.shake * 0.0016; this.root.position.y += Math.sin(q * 1.37) * s.shake * 0.0022; }
    this.t -= dt; if (this.t > 0) return; this.t = 0.08; this.radar(f); this.gauges(f);
  }
  draw(r: THREE.WebGLRenderer) { const was = r.autoClear; r.autoClear = false; r.clearDepth(); r.render(this.scene, this.cam); r.autoClear = was; }

  private radar(f: Flight) {
    const c = this.sc, N = 256, A = f.aware, round = A.round, far = f.seen.filter((q) => q.d < A.range)[Math.min(3, f.seen.length - 1)]?.d ?? A.range, scale = [2, 4, 8, 12].map((v) => v * 1852).find((v) => v >= Math.min(A.range, far * 1.25)) ?? 12 * 1852, cx = N / 2, cy = round ? N / 2 : N - 34, R = round ? 112 : 196, s = f.sim, F = this.font, fnt = (z = F) => `600 ${z}px "Saira Variable",Saira,Arial,sans-serif`;
    c.clearRect(0, 0, N, N); c.save(); c.beginPath(); if (this.tier < 3) c.arc(N / 2, N / 2, 124, 0, 7); else c.roundRect(4, 4, N - 8, N - 8, 10); c.clip(); c.fillStyle = this.tier < 3 ? '#07170e' : '#050b0c'; c.fillRect(0, 0, N, N);
    c.strokeStyle = 'rgba(143,240,168,.32)'; c.fillStyle = GREEN; c.lineWidth = 2; c.font = fnt(); c.textAlign = 'center';
    const hdg = (((-s.heading * 180) / Math.PI) % 360 + 360) % 360;
    if (!A.radar) { // a compass until there's a radar to look at
      for (let d = 0; d < 360; d += 30) { const a = ((d - hdg) * Math.PI) / 180, x = Math.sin(a), y = -Math.cos(a), l = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d]; c.beginPath(); c.moveTo(128 + x * 112, 128 + y * 112); c.lineTo(128 + x * (l ? 96 : 102), 128 + y * (l ? 96 : 102)); c.stroke(); if (l) c.fillText(l, 128 + x * 74, 128 + y * 74 + F * 0.35); }
      c.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), 128, 128 + F * 0.35); this.home(c, f, 128, 128, 88); c.restore(); this.flag(this.scope); return;
    }
    for (const k of [0.5, 1]) { c.beginPath(); c.arc(cx, cy, R * k, round ? 0 : -Math.PI / 2 - A.cone, round ? 7 : -Math.PI / 2 + A.cone); c.stroke(); }
    if (round) { c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke(); } else for (const q of [-1, 1]) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(A.cone) * R * q, cy - Math.cos(A.cone) * R); c.stroke(); }
    if (!round) { const w = Math.sin(f.time * 2.2) * A.cone; c.strokeStyle = 'rgba(143,240,168,.5)'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(w) * R, cy - Math.cos(w) * R); c.stroke(); }
    const at = (p: THREE.Vector3) => { const dx = p.x - s.pos.x, dz = p.z - s.pos.z, d = Math.hypot(dx, dz), a = s.heading - Math.atan2(dx, dz); return { x: cx + Math.sin(a) * (d / scale) * R, y: cy - Math.cos(a) * (d / scale) * R, d, a: Math.atan2(Math.sin(a), Math.cos(a)) }; };
    for (const m of f.seen) { const q = at(m.t.pos); if (q.d > scale || (!round && Math.abs(q.a) > A.cone)) continue; const lock = f.lock.t === m.t, air = m.t.kind === 'air'; c.fillStyle = c.strokeStyle = lock ? RED : air ? AMBER : GREEN; c.lineWidth = 3; c.beginPath(); if (air) { if (m.rank < A.tracks) { const h = s.heading - Math.atan2(m.t.vel.x, m.t.vel.z); c.moveTo(q.x, q.y); c.lineTo(q.x + Math.sin(h) * 18, q.y - Math.cos(h) * 18); c.stroke(); } c.beginPath(); c.arc(q.x, q.y, 6, 0, 7); c.fill(); } else c.fillRect(q.x - 4, q.y - 4, 8, 8); if (lock) { c.beginPath(); c.arc(q.x, q.y, 14, 0, 7); c.stroke(); } }
    if (f.tanker) { const q = at(f.tanker.pos); if (q.d < scale) { c.strokeStyle = '#8fd8ff'; c.lineWidth = 3; c.strokeRect(q.x - 7, q.y - 7, 14, 14); } }
    if (round) this.home(c, f, cx, cy, R);
    c.fillStyle = GREEN; c.textAlign = 'left'; c.font = fnt(F * 0.95); c.fillText(`${scale / 1852}`, this.tier < 3 ? 34 : 14, this.tier < 3 ? 74 : F + 8); if (round) { c.beginPath(); c.moveTo(cx, cy - 9); c.lineTo(cx + 6, cy + 7); c.lineTo(cx - 6, cy + 7); c.fill(); }
    c.restore(); this.flag(this.scope);
  }
  private home(c: CanvasRenderingContext2D, f: Flight, cx: number, cy: number, R: number) { const h = f.home, s = f.sim, a = s.heading - Math.atan2(h.x - s.pos.x, h.z - s.pos.z); c.strokeStyle = '#8ff0c4'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx + Math.sin(a) * (R - 16), cy - Math.cos(a) * (R - 16)); c.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R); c.stroke(); }
  private gauges(f: Flight) {
    const c = this.dc, s = f.sim; c.clearRect(0, 0, 256, 256); c.fillStyle = '#0a0d0e'; c.beginPath(); c.roundRect(4, 4, 248, 248, 10); c.fill(); c.textAlign = 'center';
    const dial = (x: number, y: number, k: number, name: string, col: string) => { c.strokeStyle = 'rgba(245,241,228,.35)'; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 44, 2.4, 7.02); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(x, y, 44, 2.4, 2.4 + 4.62 * clamp(k)); c.stroke(); c.fillStyle = '#f5f1e4'; c.font = `600 ${Math.min(30, this.font)}px "Saira Variable",Saira,Arial,sans-serif`; c.fillText(name, x, y + 10); };
    dial(68, 70, s.speed / s.c.vLimit, 'Spd', s.speed > s.c.vLimit ? RED : '#f5f1e4'); dial(188, 70, s.n / s.gLimit, 'G', s.n > s.gLimit ? RED : '#f5f1e4'); dial(68, 188, s.hot / 1.1, 'Heat', s.hot > 1 ? RED : s.hot > 0.86 ? AMBER : '#f5f1e4'); dial(188, 188, s.fuel, 'Fuel', s.fuel < 0.15 ? RED : '#f5f1e4'); this.flag(this.dials);
  }
  private flag(m: THREE.Mesh) { (m.material as THREE.MeshBasicMaterial).map!.needsUpdate = true; }
  dispose() { this.junk.forEach((j) => j.dispose()); }
}
