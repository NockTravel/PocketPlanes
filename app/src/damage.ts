// What a hit does: holes you can see, and things that stop working. Enough left to limp home on, if you fly it gently.
import * as THREE from 'three';
import { V } from './geo';
import { TAILS } from './tails';
import type { Aircraft } from './modular';
import type { Craft } from './sim';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export type Fault = 'engine' | 'engine2' | 'wingL' | 'wingR' | 'tail' | 'tank' | 'radar';
/** Torn metal, painted once: four small holes and two big ones. */
function sheet() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 128; const x = c.getContext('2d')!; let s = 11; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 3; i++) { const cx = 64 + i * 128, big = i === 2, g = x.createRadialGradient(cx, 64, 4, cx, 64, 62); g.addColorStop(0, 'rgba(10,9,8,.95)'); g.addColorStop(big ? 0.45 : 0.3, 'rgba(22,18,15,.75)'); g.addColorStop(1, 'rgba(30,25,20,0)'); x.fillStyle = g; x.fillRect(cx - 64, 0, 128, 128); const n = big ? 13 : 8, R = big ? 30 : 15; x.beginPath(); for (let k = 0; k <= n; k++) { const a = (k / n) * 6.283, q = R * (k % 2 ? 0.62 : 1.15) * (0.85 + r() * 0.3); x.lineTo(cx + Math.cos(a) * q, 64 + Math.sin(a) * q); } x.closePath(); x.fillStyle = '#b9bec0'; x.fill(); x.beginPath(); for (let k = 0; k <= n; k++) { const a = (k / n) * 6.283 + 0.1, q = R * 0.72 * (k % 2 ? 0.7 : 1) * (0.85 + r() * 0.3); x.lineTo(cx + Math.cos(a) * q, 64 + Math.sin(a) * q); } x.closePath(); x.fillStyle = '#050505'; x.fill(); x.strokeStyle = 'rgba(15,12,10,.6)'; x.lineWidth = 2; for (let k = 0; k < (big ? 9 : 4); k++) { const a = r() * 6.283; x.beginPath(); x.moveTo(cx + Math.cos(a) * R * 1.1, 64 + Math.sin(a) * R * 1.1); x.lineTo(cx + Math.cos(a) * R * (1.6 + r()), 64 + Math.sin(a) * R * (1.6 + r())); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Damage {
  faults = new Set<Fault>(); /** cracks across the windscreen, as lines from 0 to 1 */ cracks: [number, number][][] = []; private holes: THREE.Mesh[] = []; private tex: THREE.Texture | null = null; private mat: THREE.Material | null = null; private geo: THREE.BufferGeometry[] = []; private ray = new THREE.Raycaster(); private mark = 28; private due = 0;
  /** Fresh off the line again. */
  clear() { for (const h of this.holes) h.removeFromParent(); this.holes = []; this.faults.clear(); this.cracks = []; this.mark = 28; this.due = 0; }
  /** Something got through. lost is the total so far, 0 to 100. Returns what broke, if anything. */
  hit(ac: Aircraft, d: number, lost: number, twin: boolean, radar: boolean): Fault | null {
    this.due = Math.min(8, this.due + (d > 8 ? 5 : 1)); if (d > 8) this.due = Math.max(this.due, 5); if (this.cracks.length < 4 && Math.random() < (d > 8 ? 0.6 : 0.12)) this.crack(); void ac; let out: Fault | null = null;
    while (lost >= this.mark && this.mark < 95) { this.mark += 18; const L = (['engine', 'engine', 'wingL', 'wingR', 'tail', 'tank', 'radar'] as Fault[]).filter((f) => !this.faults.has(f) && (f !== 'radar' || radar) && !(f === 'wingL' && this.faults.has('wingR')) && !(f === 'wingR' && this.faults.has('wingL'))); if (this.faults.has('engine') && twin && this.mark > 85) L.push('engine2'); const f = L[Math.floor(Math.random() * L.length)]; if (f) { this.faults.add(f); out = f; } } return out;
  }
  private crack() { const x = 0.15 + Math.random() * 0.7, y = 0.16 + Math.random() * 0.34; for (let k = 0; k < 5 + Math.random() * 4; k++) { let a = Math.random() * 6.283, p: [number, number] = [x, y]; const l: [number, number][] = [p]; for (let i = 0; i < 3 + Math.random() * 3; i++) { a += (Math.random() - 0.5) * 0.9; p = [p[0] + Math.cos(a) * 0.035, p[1] + Math.sin(a) * 0.022]; l.push(p); } this.cracks.push(l); } }
  /** Puts waiting holes on the plane, one a frame. */
  update(ac: Aircraft) {
    if (this.due <= 0 || this.holes.length > 34) return; this.due--; this.tex ??= sheet(); this.mat ??= new THREE.MeshStandardMaterial({ map: this.tex, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    if (!this.geo.length) for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setX(k, (u.getX(k) + i) / 3); this.geo.push(g); }
    const L = ac.size.len, W = ac.size.span, m = ac.body.matrixWorld, side = Math.random() < 0.5 ? 1 : -1, wing = Math.random() < 0.55, to = V(wing ? side * (0.12 + Math.random() * 0.3) * W : 0, 0, (Math.random() - 0.55) * L * (wing ? 0.25 : 0.7)).applyMatrix4(m), from = V((Math.random() - 0.5) * 6, 7 + Math.random() * 5, -L * 0.4 - Math.random() * 4).applyMatrix4(new THREE.Matrix4().extractRotation(m)).add(to);
    this.ray.set(from, to.clone().sub(from).normalize()); const hit = this.ray.intersectObject(ac.body, true).find((h) => { const b = h.object.userData.bucket; return h.face && h.object.visible && !['flame', 'disc', 'glass', 'decal'].includes(b) && !this.holes.includes(h.object as THREE.Mesh); }); if (!hit) return;
    const big = this.due > 3 || Math.random() < 0.2, o = new THREE.Mesh(this.geo[big ? 2 : Math.random() < 0.5 ? 0 : 1], this.mat), p = hit.object.parent ?? ac.body, n = hit.face!.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize(), at = hit.point.clone().addScaledVector(n, 0.012), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n);
    p.updateWorldMatrix(true, false); o.position.copy(p.worldToLocal(at)); o.quaternion.copy(p.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.random() * 6)); o.scale.setScalar((big ? 1.1 : 0.42) * (0.8 + Math.random() * 0.5) * clamp(L / 13, 0.8, 1.8)); o.renderOrder = 2; p.add(o); this.holes.push(o);
  }
  /** What is left to fly with. */
  apply(c: Craft, twin: boolean): Craft {
    const F = this.faults; if (!F.size) return c; const out = { ...c }, k = F.has('engine2') ? 0.16 : F.has('engine') ? (twin ? 0.56 : 0.6) : 1; out.thrust *= k; out.vMax *= Math.sqrt(k); if (F.has('engine') && twin) out.lean += 0.25;
    if (F.has('wingL') || F.has('wingR')) { out.lean = clamp(out.lean + (F.has('wingL') ? 0.55 : -0.55), -1, 1); out.roll *= 0.72; out.gMax *= 0.78; } if (F.has('tail')) { const t = c.tail ?? TAILS.single; out.tail = { ...t, pitch: t.pitch * 0.62, yaw: t.yaw * 0.5, sway: t.sway + 0.6, calm: 0.16 }; } return out;
  }
  dispose() { this.clear(); this.tex?.dispose(); this.mat?.dispose(); this.geo.forEach((g) => g.dispose()); }
}
export const SAYS: Record<Fault, string> = { engine: 'Engine hit, losing power', engine2: 'Second engine failing', wingL: 'Left wing is torn. Turn gently', wingR: 'Right wing is torn. Turn gently', tail: 'Tail is shot up. It will wander', tank: 'Losing fuel', radar: 'Radar is out' };
/** Short words for the corner of the screen. */ export const SHORTLY: Record<Fault, string> = { engine: 'engine', engine2: 'both engines', wingL: 'left wing', wingR: 'right wing', tail: 'tail', tank: 'fuel leak', radar: 'radar' };
