// Two small mirrors in the top corners of the cockpit view, sharing one picture of what is behind.
import * as THREE from 'three';
import type { Flight } from './flight';

const FOV = 30, WIDE = 2.5, SHARE = 0.56; // degrees tall, width over height of the shared picture, and how much of it each mirror shows
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export interface Box { x: number; y: number; w: number; h: number }
export class Mirrors {
  private cam = new THREE.PerspectiveCamera(FOV, WIDE, 1.2, 42000); private rt = new THREE.WebGLRenderTarget(300, 120, { samples: 2, type: THREE.HalfFloatType }); private scene = new THREE.Scene(); private flat = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1); private glass: THREE.Mesh[] = []; private rims: THREE.Mesh[] = []; private n = 0; private junk: { dispose(): void }[] = []; private back = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.03, 0, 0));
  /** where they sit, css px */ boxes: Box[] = [];
  constructor() {
    const m = new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false }), rim = new THREE.MeshBasicMaterial({ color: 0x1b2022, toneMapped: false, depthTest: false }); this.junk.push(m, rim, this.rt);
    const round = (r: number) => { const s = new THREE.Shape(), k = r * 2; s.moveTo(-0.5 + r, -0.5); s.lineTo(0.5 - r, -0.5); s.quadraticCurveTo(0.5, -0.5, 0.5, -0.5 + k); s.lineTo(0.5, 0.5 - k); s.quadraticCurveTo(0.5, 0.5, 0.5 - r, 0.5); s.lineTo(-0.5 + r, 0.5); s.quadraticCurveTo(-0.5, 0.5, -0.5, 0.5 - k); s.lineTo(-0.5, -0.5 + k); s.quadraticCurveTo(-0.5, -0.5, -0.5 + r, -0.5); return new THREE.ShapeGeometry(s, 6); };
    for (const right of [false, true]) { // a mirror swaps left and right, so the picture runs backwards across each one
      const g = round(0.07), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = p.getX(i) + 0.5; uv.setXY(i, 1 - (right ? 1 - SHARE + a * SHARE : a * SHARE), 0.5 - p.getY(i)); } const r = round(0.08); this.junk.push(g, r);
      const a = new THREE.Mesh(r, rim), b = new THREE.Mesh(g, m); a.renderOrder = 1; b.renderOrder = 2; this.rims.push(a); this.glass.push(b); this.scene.add(a, b);
    }
    rim.side = m.side = THREE.DoubleSide;
  }
  private lay(w: number, h: number) { // tucked under the numbers on a tall screen, beside them on a wide one
    const tall = w < h, W = tall ? Math.min(104, w * 0.27) : Math.min(120, w * 0.15), H = W * 0.56, y = tall ? 134 : 10; this.boxes = [{ x: tall ? 8 : 134, y, w: W, h: H }, { x: tall ? w - 8 - W : w - 262 - W, y: tall ? 116 : y, w: W, h: H }];
    this.boxes[1].y = this.boxes[0].y; this.flat.right = w; this.flat.bottom = h; this.flat.updateProjectionMatrix();
    this.boxes.forEach((b, i) => { for (const [q, e] of [[this.rims[i], 3], [this.glass[i], 0]] as const) { q.position.set(b.x + b.w / 2, b.y + b.h / 2, 0); q.scale.set(b.w + e * 2, b.h + e * 2, 1); } });
  }
  draw(f: Flight, r: THREE.WebGLRenderer, scene: THREE.Scene, w: number, h: number, mobile: boolean) {
    this.lay(w, h); const a = f.ac.group.quaternion; this.cam.position.set(0, 0.9, -0.5).applyQuaternion(a).add(f.cam.position); this.cam.quaternion.copy(a).multiply(this.back); this.cam.updateMatrixWorld();
    const was = r.autoClear;
    if (this.n++ % (mobile ? 3 : 2) === 0) { const t = r.getRenderTarget(); r.setRenderTarget(this.rt); r.autoClear = true; r.clear(); r.render(scene, this.cam); r.setRenderTarget(t); }
    r.autoClear = false; r.clearDepth(); r.render(this.scene, this.flat); r.autoClear = was;
  }
  /** Where a point behind shows up in the glass, css px. Null when neither mirror has it. */
  find(p: THREE.Vector3): { x: number; y: number }[] {
    const q = p.clone().project(this.cam); if (q.z > 1 || q.z < -1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) return []; const u = 1 - (q.x + 1) / 2, v = (1 - q.y) / 2, out: { x: number; y: number }[] = [];
    this.boxes.forEach((b, i) => { const k = i ? (u - (1 - SHARE)) / SHARE : u / SHARE; if (k > 0.04 && k < 0.96) out.push({ x: b.x + k * b.w, y: b.y + clamp(v, 0.08, 0.92) * b.h }); }); return out;
  }
  dispose() { this.junk.forEach((j) => j.dispose()); }
}
