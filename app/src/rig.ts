// Moves an aircraft's parts. Shared by the hangar and by flight.
import * as THREE from 'three';
import { lerp, smooth, SWING } from './geo';
import type { Kit } from './materials';
import type { Aircraft } from './modular';
import type { Node } from './parts';

export interface RigState { /** 0..1 each */ explode: number; gear: number; doors: number; power: number; sweep: number; droop: number; hot: number; /** afterburner plume 0..1 */ burn: number; /** control inputs -1..1 */ roll: number; pitch: number; yaw: number; flap: number; /** nozzles down */ jet: number; fold: number; hook: number; probe: number; /** airbrakes */ brake?: number; /** seen from the cockpit: the propeller is drawn fainter */ seat?: boolean }
const q = new THREE.Quaternion();

export function rig(ac: Aircraft, kit: Kit, s: RigState, t: number, dt: number) {
  const walk = (k: Node) => { const u = k.g.userData; if (u.gone) return; k.g.position.copy(u.base).addScaledVector(u.explode, s.explode * 1.05); k.kids.forEach(walk); if (k.flex) k.g.rotation.z = -k.flex * s.droop * 0.09; };
  ac.nodes.forEach(walk);
  // hinges run along +x (or up a fin), side 1 is the plane's left. Positive roll is right, positive pitch is nose up.
  const elevons = !ac.controls.some((c) => c.kind === 'elevator' || c.kind === 'stab' || c.kind === 'ruddervator');
  const slab = s.brake ?? 0, fins = ac.controls.filter((c) => c.kind === 'rudder').length > 1; // no separate airbrakes: ailerons go up together and twin rudders spread
  for (const c of ac.controls) {
    const a = { aileron: -s.roll * 0.3 * c.side + (elevons ? s.pitch * 0.2 : 0) + slab * 0.6, flap: -s.flap * 0.5, elevator: s.pitch * 0.26, stab: s.pitch * 0.2 - s.roll * 0.07 * c.side, canard: -s.pitch * 0.22, rudder: s.yaw * 0.24 + (fins ? slab * 0.42 * c.side : 0), ruddervator: s.pitch * 0.18 * c.side + s.yaw * 0.14 }[c.kind] ?? 0;
    c.node.g.quaternion.setFromAxisAngle(c.axis, a);
  }
  for (const c of ac.swing) c.node.g.quaternion.setFromAxisAngle(c.axis, c.side * s.sweep * SWING);
  for (const c of ac.nozzles) c.node.g.quaternion.setFromAxisAngle(c.axis, s.pitch * 0.24 - s.roll * 0.2 * c.side);
  for (const c of ac.swivel) c.node.g.quaternion.setFromAxisAngle(c.axis, -1.5 * s.jet + (c.kind === 'vector' ? (s.pitch * 0.24 - s.roll * 0.2 * c.side) * (1 - s.jet) : 0));
  const open = smooth(0, 0.35, s.jet); for (const c of ac.lift) c.node.g.quaternion.setFromAxisAngle(c.axis, c.kind === 'lid' ? -1.15 * open : c.side * 1.45 * open);
  for (const c of ac.fold) c.node.g.quaternion.setFromAxisAngle(c.axis, c.side * s.fold * 1.95);
  for (const c of ac.hook) c.node.g.quaternion.setFromAxisAngle(c.axis, lerp(0.02, -0.85, s.hook));
  for (const c of ac.probe) if (c.kind === 'door') c.node.g.quaternion.setFromAxisAngle(c.axis, c.side * 2 * smooth(0, 0.35, s.probe)); else if (c.kind === 'away') { const out = smooth(0.2, 1, s.probe); c.node.g.scale.z = lerp(0.12, 1, out); c.node.g.position.y -= (1 - out) * 0.14; c.node.g.visible = s.probe > 0.12; } else c.node.g.scale.z = lerp(0.16, 1, s.probe);
  if (ac.inside) for (const n of ac.inside) n.g.visible = s.doors > 0.02 || s.explode > 0.02;
  if (ac.bay.some((c) => c.kind === 'bay')) for (const r of ac.rack) if (!r.out && !r.node.g.userData.gone) r.node.g.visible = s.doors > 0.02 || s.explode > 0.02; // nobody sees them behind closed doors
  for (const c of ac.bay) c.node.g.quaternion.setFromAxisAngle(c.axis, c.kind === 'ramp' ? -0.56 * s.doors : c.kind === 'cargo' ? 1.85 * s.doors : c.side * 1.72 * s.doors);
  if (ac.dish) ac.dish.g.rotation.y = t * (s.power > 0.02 ? 1.1 : 0);
  const gt = smooth(0, 1, s.gear);
  for (const c of ac.gear) { if (c.kind === 'fixed') continue; c.node.g.quaternion.copy(q.setFromAxisAngle(c.axis, gt * 1.5)); c.node.g.visible = s.gear < 0.97; c.node.g.scale.setScalar(1 - 0.35 * gt); }
  const u = ac.paint.userData.u; if (u) u.uHot.value = s.hot;
  kit.power.value = s.burn; kit.time.value = t; kit.disc.opacity = smooth(0.35, 0.9, s.power) * (s.seat ? 0.3 : 0.8);
  for (const p of ac.props) { p.spin.g.rotation.z += dt * s.power * 34 * p.dir; p.blades.g.visible = s.power < (s.seat ? 0.54 : 0.72); p.disc.g.visible = s.power > 0.35; p.disc.g.rotation.z += dt * 2.2 * p.dir; }
  for (const f of ac.flames) f.g.visible = s.burn > 0.02;
}

/** How the aircraft sits on its wheels: nose-up angle, and the height of a point cz along the body above the ground. */
export function stance(ac: Aircraft, cz: number) {
  const [A, B] = ac.contact, th = Math.atan2(A.y - B.y, A.z - B.z), up = th > 1.6 ? th - Math.PI : th < -1.6 ? th + Math.PI : th;
  return { up, height: -(A.y * Math.cos(up) - (A.z - cz) * Math.sin(up)) };
}
export const ease = (a: number, b: number, r: number, dt: number) => (Math.abs(a - b) < 0.0015 ? b : lerp(a, b, 1 - Math.exp(-dt * r)));
