// Where a plane can fly from, and whether there is room at the weight it is now.
import { inTail, isJet } from './rules';
import { normalise } from './modular';
import { takeoffRun, type Craft } from './sim';
import { STRIPS } from './land';
import type { Spec } from './specs';
import { feet } from './units';
import { farpOpen, front, lineLeft } from './front';

/** field is the runway, farp the metal mat at the forward base. Only vertical planes use the pad and the mat. */
export type Site = 'field' | 'ship' | 'pad' | 'road' | 'dirt' | 'farp' | 'river' | 'farp2';
export interface Base { id: Site; name: string; /** metres needed and there, zero where it goes straight up or off a catapult */ need: number; have: number; ok: boolean; why: string }
export const SITE: Record<Site, string> = { field: 'Runway', ship: 'Ship', pad: 'Pad', road: 'Road', dirt: 'Dirt strip', farp: 'Forward base', river: 'River strip', farp2: 'River strip' };

/** Every place this plane is built for. ok is false when it is too heavy today. */
export function bases(spec: Spec, c: Craft): Base[] {
  const out: Base[] = [], add = (id: Site, k: 'field' | 'road' | 'dirt') => { const need = takeoffRun(c, k === 'dirt' ? 'dirt' : 'runway') * 1.1, have = STRIPS[k].z1 - STRIPS[k].z0, ok = need < have - 40; out.push({ id, name: SITE[id], need, have, ok, why: ok ? '' : need > 5000 ? 'Too heavy to take off there' : `Needs ${feet(need, 100)} ft and has ${feet(have, 100)}` }); };
  const there = (id: Site) => out.push({ id, name: SITE[id], need: 0, have: 0, ok: true, why: '' });
  if (spec.kind === 'delivery') { if (spec.gear === 'floats') return out; add('field', 'field'); if (spec.frame !== 'freighter') { add('road', 'road'); add('dirt', 'dirt'); } return out; }
  if (spec.kind === 'bomber') { add('field', 'field'); return out; }
  if (spec.kind === 'patrol') { if (c.ops === 'carrier') there('ship'); add('field', 'field'); if (spec.frame === 'deck') add('road', 'road'); return out; }
  const s = normalise(spec), dusty = isJet(s) && inTail(s) && s.intake === 'chin';
  if (s.ops === 'vertical') { there('pad'); out.push({ id: 'field', name: SITE.field, need: 0, have: 0, ok: true, why: '' }); there('ship'); there('road'); there('farp'); return out; }
  if (s.ops === 'carrier') there('ship'); add('field', 'field');
  if (s.ops !== 'runway' || (s.body === 1 && !isJet(s))) add('road', 'road');
  if (s.ops === 'rough' || (s.body === 1 && !isJet(s))) { if (dusty) out.push({ id: 'dirt', name: SITE.dirt, need: 0, have: STRIPS.dirt.z1 - STRIPS.dirt.z0, ok: false, why: 'A chin intake would suck up stones' }); else add('dirt', 'dirt'); }
  return out;
}

/** The same, with the war going on: some places are shut until the fighting moves on, and some only exist once somebody has built them. */
export function warBases(spec: Spec, c: Craft): Base[] {
  const out: Base[] = [], shut = (b: Base, why: string) => out.push({ ...b, ok: false, why });
  if (spec.kind === 'delivery' && spec.gear === 'floats') return [{ id: 'field', name: 'The bay', need: 0, have: 0, ok: true, why: '' }];
  for (const b of bases(spec, c)) {
    if (b.id === 'ship' && !front.sub) shut(b, 'A submarine keeps our ship away from the front'); else if ((b.id === 'dirt' || b.id === 'farp') && !farpOpen()) shut(b, `Under fire until ${lineLeft()} more on the front line ${lineLeft() > 1 ? 'are' : 'is'} destroyed`); else out.push(b);
    if ((b.id === 'dirt' || b.id === 'farp') && front.river) out.push({ ...b, id: b.id === 'dirt' ? 'river' : 'farp2', name: SITE.river });
  }
  return out;
}
