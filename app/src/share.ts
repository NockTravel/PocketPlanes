// A plane as a link. The link holds only what differs from the stock plane it was built on.
// Links come from anybody, so nothing is taken on trust: every value has to be one the hangar itself could have set.
import { FLEET, type Spec } from './specs';
import { LIVERIES } from './materials';

export const HOME = 'https://nocktravel.github.io/PocketPlanes/';
const yes = [true, false], n3 = [1, 2, 3], SLOT = /^(?:(?:big|small|belly|w1|w2|w3|tip)[LR]?|mid)$/;
const STORES = ['heat', 'radar', 'long', 'iron', 'guided', 'glide', 'rockets', 'tank', 'gunpod', 'jammer', 'pod', 'radarpod', 'smoke', 'arm', 'ship', 'torp', 'campod'];
const SHARED = { mates: ['none', 'wingman', 'ai', 'fleet'], flares: yes, probe: yes, jammer: yes, fuel: [0.25, 0.5, 0.75, 1] };
const ALLOWED: Record<Spec['kind'], Record<string, unknown[]>> = {
  modular: { ...SHARED, body: n3, engine: ['prop', 'turbofan', 'turbojet', 'afterburner', 'vector', 'ramjet'], stage: n3, loc: ['nose', 'tail1', 'tail2', 'apart', 'stack', 'wing', 'dorsal', 'boom', 'pushpull'], intake: ['nose', 'chin', 'cheek', 'dorsal', 'shoulder'],
    wing: ['straight', 'ellipse', 'taper', 'strake', 'biplane', 'swept', 'delta', 'double', 'cropped', 'forward', 'swing', 'diamond', 'lambda'], fins: ['single', 'ttail', 'cross', 'twin', 'canted', 'vtail', 'tailless', 'none'], canards: yes, ventral: yes, seat: ['fwd', 'mid', 'aft'],
    gun: ['none', 'mg', 'cannon', 'rotary'], missile: ['none', 'heat', 'radar', 'long'], bomb: ['none', 'iron', 'guided', 'glide', 'rockets'], tanks: yes, armour: yes, turret: yes, radar: [0, 1, 2, 3], ops: ['runway', 'carrier', 'vertical', 'rough'], crew: ['solo', 'two', 'computer'], abreast: yes, sensor: ['none', 'camera', 'irst', 'both'], link: yes, agile: yes, low: yes, scoop: ['chin', 'belly', 'wings'], canopy: ['framed', 'bubble', 'spine'], classic: yes, stealth: yes, supercruise: yes, smoke: yes },
  bomber: { ...SHARED, engine: n3, bay: n3, load: ['iron', 'guided', 'glide'], guns: [0, 1, 2], pod: yes },
  patrol: { ...SHARED, engine: n3, role: ['cargo', 'radar', 'sub', 'camera'], kit: n3, ops: ['runway', 'carrier'] },
  delivery: { engine: n3, hold: n3, gear: ['wheels', 'tundra', 'floats', 'skis'], doors: yes, winglets: yes },
};
/** May be left out altogether. */ const OPT = ['mates', 'scoop', 'canopy', 'classic', 'agile', 'low', 'abreast', 'sensor', 'link'];
/** The value if the hangar could have set it, otherwise nothing. */
function clean(kind: Spec['kind'], k: string, v: unknown): unknown {
  if (k === 'livery') return typeof v === 'string' && Object.prototype.hasOwnProperty.call(LIVERIES, v) ? v : undefined; if (k === 'num') return Number.isInteger(v) && (v as number) >= 0 && (v as number) < 100 ? v : undefined;
  if (kind === 'modular') { if (k === 'sweep') return typeof v === 'number' && v >= 0 && v <= 1 ? v : undefined; if (k === 'missiles' || k === 'bombs') return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 8 ? v : undefined;
    if (k === 'pts') { if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined; const out: Record<string, [string, number]> = {}; for (const [s, l] of Object.entries(v).slice(0, 24)) if (SLOT.test(s) && Array.isArray(l) && STORES.includes(l[0]) && Number.isInteger(l[1]) && l[1] > 0 && l[1] <= 8) out[s] = [l[0], l[1]]; return out; } }
  const L = Object.prototype.hasOwnProperty.call(ALLOWED[kind], k) ? ALLOWED[kind][k] : null; return L?.includes(v) ? v : undefined;
}
export function pack(base: string, name: string, spec: Spec): string {
  const was = FLEET.find((p) => p.id === base)!.spec as any, s: Record<string, unknown> = {}; for (const [k, v] of Object.entries(spec)) if (k !== 'kind' && k !== 'frame' && v !== undefined && JSON.stringify(v) !== JSON.stringify(was[k])) s[k] = v; for (const k of OPT) if (was[k] !== undefined && (spec as any)[k] === undefined) s[k] = null;
  const bytes = new TextEncoder().encode(JSON.stringify([base, name, s])); let t = ''; for (const b of bytes) t += String.fromCharCode(b); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unpack(code: string): { base: string; name: string; spec: Spec } | null {
  try {
    if (code.length > 4000) return null; const t = atob(code.replace(/-/g, '+').replace(/_/g, '/')), [base, name, s] = JSON.parse(new TextDecoder().decode(Uint8Array.from(t, (c) => c.charCodeAt(0)))), p = FLEET.find((q) => q.id === base); if (!p || typeof name !== 'string' || !s || typeof s !== 'object') return null;
    const spec: any = { ...p.spec }; for (const [k, v] of Object.entries(s)) { if (v === null) { if (OPT.includes(k)) delete spec[k]; continue; } const ok = clean(p.spec.kind, k, v); if (ok !== undefined) spec[k] = ok; } return { base, name: name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24) || `My ${p.name}`, spec };
  } catch { return null; }
}
