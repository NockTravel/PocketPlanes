// The briefing room: the war map, missions to fly, the tech tree and your record. Sits over the hangar.
import { normalise } from './modular';
import { picker, summary, tap } from './loadout';
import { DARK, HOURS, SAID, forecast, keepSky, wx, type Hour } from './weather';
import { BRANCHES, TREE, launchFee, buy, career, bank, chain, knows, price, ready, tech, total, type Branch, partFor } from './career';
import { chart, farpOpen, fighters, front, keep, lineLeft, opName, restart, sail, samsLeft, type Pin, ERAS, era, tier } from './front';
import { MISSIONS, can, missionOf, nextUp, type Job, type Mission } from './missions';
import { warBases, type Site } from './bases';
import { FARP, FARP2, RUN, SHIP, STRIPS } from './land';
import { FLEET, type Spec } from './specs';
import type { Craft } from './sim';
import { NM } from './units';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), n = (v: number) => v.toLocaleString('en-AU');
export interface Ride { id: string; /** the stock plane it is, or is built on */ base: string; name: string; spec: Spec; owned: boolean }
interface Hooks { rides: () => Ride[]; now: () => string; pick: (id: string) => void; craft: () => Craft; fly: (job: Job, from: Site, /** what to carry this time, if not what it is built with */ kit?: Spec) => void; /** something was bought or switched */ changed: () => void }
type Tab = 'jobs' | 'tech' | 'me';
const WHERE: Record<Site, () => { x: number; z: number }> = { field: () => ({ x: 0, z: RUN }), pad: () => ({ x: 0, z: RUN }), ship: () => SHIP, road: () => ({ x: STRIPS.road.x, z: -1400 }), dirt: () => FARP, farp: () => FARP, river: () => FARP2, farp2: () => FARP2 };
/** A part's name inside a sentence. */ const low = (s: string) => (/^(Mk|AI) /.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** One to three bars for how well it was flown. */
const medal = (m = 0) => `<span class="md m${m}" role="img" aria-label="${['Not flown yet', 'Done', 'Well flown', 'Perfect'][m]}"><i></i><i></i><i></i></span>`;

export class Room {
  private tab: Tab = 'jobs'; private job: Job | null = null; private from: Site | '' = ''; private branch: Branch = 'frame'; private node = ''; private sure = '';
  constructor(private h: Hooks) { $('room').addEventListener('click', (e) => this.tap((e.target as HTMLElement).closest('button'))); addEventListener('resize', () => { if (!$('room').hidden) this.wires(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('room').hidden) { if (this.job) { this.job = null; this.draw(); } else this.close(); } }); }
  open(job: Job | null = null, tab: Tab = 'jobs') { sail(true); this.job = job; this.tab = tab; $('room').hidden = false; $('app').classList.add('roomy'); this.draw(); $('room').querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); }
  close() { $('room').hidden = true; $('app').classList.remove('roomy'); this.job = null; $('bWar').focus(); }
  get shown() { return !$('room').hidden; }

  private draw(keepScroll = false) {
    const box = $('room'), was = box.querySelector('.body')?.scrollTop ?? 0, m = this.job && missionOf(this.job);
    box.innerHTML = `<div class="in"><header><button data-r="${m ? 'list' : 'close'}">${m ? 'Back' : 'Hangar'}</button><h2>${m ? m.name : opName()}</h2>${career.on ? `<b class="cr">${n(career.credits)}<small>credits</small></b>` : '<span></span>'}</header>${m ? '' : `<nav role="tablist">${([['jobs', 'Missions'], ['tech', 'Tech tree'], ['me', 'Record']] as [Tab, string][]).map(([t, w]) => `<button role="tab" data-tab="${t}" aria-selected="${t === this.tab}">${w}</button>`).join('')}</nav>`}<div class="body">${m ? this.brief(m) : this.tab === 'jobs' ? this.list() : this.tab === 'tech' ? this.tree() : this.me()}</div></div>`;
    const cv = box.querySelector<HTMLCanvasElement>('canvas'); if (cv) chart(cv, null, m ? m.pins() : this.next ? missionOf(this.next).pins() : []); if (keepScroll) box.querySelector('.body')!.scrollTop = was; this.wires();
  }

  // ---------------------------------------------------------------- missions
  private get next() { return nextUp(front.done); }
  private state() { const f = fighters(), s = samsLeft(), L = lineLeft(), p = [farpOpen() ? 'The front line is clear and the forward base is open.' : `${L} more to destroy on the front line before the forward base opens.`, `${s ? `${s} missile site${s > 1 ? 's' : ''}` : 'No missile sites'} left${f ? `, and they can put up ${f} fighter${f > 1 ? 's' : ''}` : ', and hardly any fighters'}.`, front.sub ? 'Our carrier is off the front.' : 'A submarine is keeping our carrier away.']; return p.join(' '); }
  /** Somebody in your hangar who can fly it. */
  private riders(m: Mission) { return this.h.rides().filter((r) => r.owned && can(r.spec, m.need)); }
  private list() {
    const row = (m: Mission) => { const lock = m.lock(), done = front.done.includes(m.id), who = this.riders(m), poor = !lock && !who.length && career.on, buyIt = m.suits.map((id) => ({ id, c: price(id) })).filter((q) => !career.planes.includes(q.id)).sort((a, b) => a.c - b.c)[0], why = lock || (poor ? `You need ${m.wants}.${buyIt ? ` The ${FLEET.find((p) => p.id === buyIt.id)!.name} costs ${n(buyIt.c)}.` : ''}` : ''); return `<button class="job${lock ? ' off' : ''}${this.next === m.id ? ' nx' : ''}" data-job="${m.id}" ${lock ? 'disabled' : ''}><b>${m.name}</b><span>${m.kind}, ${n(Math.round((m.pay * (1 + front.level * 0.15) * (done ? 0.6 : 1)) / 5) * 5)} credits${done ? ', done' : ''}</span>${medal(career.medals[m.id])}${why ? `<em>${esc(why)}</em>` : this.next === m.id ? '<em class="go">Next up</em>' : ''}</button>`; };
    return `<canvas aria-label="War map"></canvas><p class="st">${this.state()}</p>${career.on ? `<p class="st">They fly ${era().says.toLowerCase()}.${tier() < ERAS.length - 1 ? ' That only changes when you win this front.' : ''}</p>` : ''}${career.on ? '' : '<div class="tip"><p>Everything is unlocked right now. Switch to career and you start with one plane, then earn the rest.</p><button data-r="on">Start a career</button></div>'}<div class="jobs">${MISSIONS.filter((m) => !m.side).map(row).join('')}</div><h3>Optional</h3><p class="st">Not needed to win, but they give you somewhere closer to fly from.</p><div class="jobs">${MISSIONS.filter((m) => m.side).map(row).join('')}</div>`;
  }
  /** What to carry this flight, and for which plane. */ private kit: Spec | null = null; private kitFor = '';
  private brief(m: Mission) {
    const all = this.riders(m), now = this.h.now(), me = all.find((r) => r.id === now), short = m.suits.map((id) => FLEET.find((p) => p.id === id)!).filter((p) => !this.h.rides().find((r) => r.id === p.id)?.owned);
    const planes = `<h3>Plane</h3>${all.length ? `<div class="ch">${[...all].sort((a, b) => +(b.id === now) - +(a.id === now) || (m.suits.indexOf(a.id) + 99) % 99 - ((m.suits.indexOf(b.id) + 99) % 99)).slice(0, 14).map((r) => `<button data-ride="${r.id}" aria-pressed="${r.id === now}">${esc(r.name)}</button>`).join('')}</div>${me ? '' : '<p>Pick one that can do the job.</p>'}` : `<p>Nothing in your hangar can do this yet. It needs ${m.wants}.</p>`}${short.length && career.on ? `<p>${short.slice(0, 3).map((p) => `${p.name}, ${n(price(p.id))}`).join('. ')}.</p><button data-r="shop" data-v="${short[0].id}">See the ${short[0].name}</button>` : m.need === 'camera' && !all.some((r) => r.spec.kind === 'modular') ? '<p>Any fighter can do it too: hang a camera pod under Weapons.</p>' : ''}`;
    const kit = me && this.kitFor === me.id && this.kit ? this.kit : me?.spec, arms = me && kit && (kit.kind === 'modular' || kit.kind === 'bomber') ? `<h3>Weapons</h3><p>${esc(summary(kit))}. Only for this flight${me.spec.kind === 'modular' && FLEET.some((p) => p.id === me.id) ? ': the stock plane stays as it is' : ''}.</p>${picker(kit, me.spec)}${can(kit, m.need) ? '' : `<p class="warn">This load can't do the job. It needs ${m.wants}.</p>`}${m.probe && !(kit.kind === 'modular' && normalise(kit).probe) ? `<p class="warn">${kit.kind === 'bomber' ? "Bombers can't refuel in the air, and 15% fuel won't get one there and back. Take a fighter with a probe." : career.on && partFor('probe:true') && !knows(partFor('probe:true')!.id) && !(me.spec.kind === 'modular' && me.spec.probe) ? 'It needs a refuelling probe to meet the tanker. Unlock one in the tech tree, under Field kit.' : 'It needs a refuelling probe to meet the tanker. Tap Refuelling probe above.'}</p>` : ''}` : '';
    let go = ''; if (me) {
      const B = warBases(me.spec, this.h.craft()).map((b) => (m.shut?.includes(b.id) && b.ok ? { ...b, ok: false, why: 'Cratered in last night\'s raid' } : b)), ok = B.filter((b) => b.ok); if (!ok.some((b) => b.id === this.from)) this.from = (ok.find((b) => b.id === 'ship') && (m.dry || m.id === 'defend' || m.id === 'sweep') ? 'ship' : ok[0]?.id) ?? ''; const goal = m.pins()[0]?.p, dist = (id: Site, z?: number) => { const w = WHERE[id](); return goal ? `${(Math.hypot(w.x - goal.x, (z ?? w.z) - goal.z) / NM).toFixed(1)} nm` : ''; };
      const chips = B.flatMap((b) => (b.id === 'ship' && b.ok && front.channel && !m.shut ? [[b, 1], [b, 2]] : [[b, 0]]) as [typeof b, number][]).map(([b, st]) => `<button data-from="${b.id}" data-st="${st}" aria-pressed="${b.id === this.from && (!st || st === front.station)}" ${b.ok ? '' : 'disabled'}>${st === 2 ? 'Ship, far north' : b.name}<small>${dist(b.id, st === 2 ? 15500 : st === 1 ? 7500 : undefined)}</small></button>`).join('');
      const sky = forecast(m.id, front.seed + front.days + front.done.length * 5 + career.flown * 3), air = (wx.job.air = m.id === 'scout' && sky === 'rain' ? 'cloud' : sky); /* nobody sends cameras up on a day they'd see nothing */ go = `<h3>When</h3><div class="ch">${HOURS.map(([h, t]) => `<button data-hour="${h}" aria-pressed="${h === wx.job.hour}">${t}</button>`).join('')}</div><p>${SAID[air]} ${DARK[wx.job.hour]}</p><h3>Fly from</h3><div class="ch">${chips}</div>${B.filter((b) => !b.ok).map((b) => `<p>${b.name}: ${esc(b.why.charAt(0).toLowerCase() + b.why.slice(1))}.</p>`).join('')}${m.dry ? `<p class="warn">No tanker today, and ${Math.round((m.fuel ?? 1) * 100)}% fuel. Start close.</p>` : ''}${career.on ? `<p>${launchFee(me.base) ? `Launching costs ${n(launchFee(me.base))}.` : 'Launching is free.'} You also pay for the weapons you fire and any repairs. Guns are free.</p>` : ''}<button class="fly" data-r="fly" ${this.from ? '' : 'disabled'}>Fly it</button>`;
    }
    return `<p class="big">${esc(m.brief())}</p><canvas aria-label="Where it is"></canvas><p class="st">Win it: ${m.wins.charAt(0).toLowerCase()}${m.wins.slice(1)}. ${medal(career.medals[m.id])}</p>${planes}${arms}${go}`;
  }

  // ---------------------------------------------------------------- tech tree
  private tree() {
    const L = TREE.filter((q) => q.b === this.branch), rows = Math.max(...L.map((q) => q.row)) + 1; if (!L.some((q) => q.id === this.node)) this.node = (L.find((q) => !knows(q.id)) ?? L[0]).id; const q = tech(this.node), need = chain(q), cost = total(need), own = knows(q.id), others = q.needs.map(tech).filter((k) => !knows(k.id));
    const cell = (k: (typeof TREE)[0]) => `<button class="nd ${knows(k.id) ? 'own' : ready(k) ? 'rdy' : 'shut'}" data-node="${k.id}" aria-pressed="${k.id === this.node}"><b>${k.name}</b><small>${knows(k.id) ? 'Yours' : n(k.cost)}</small></button>`;
    return `<div class="ch br">${BRANCHES.map(([b, w]) => `<button data-branch="${b}" aria-pressed="${b === this.branch}">${w}</button>`).join('')}</div>
      <div class="tr"><svg aria-hidden="true"></svg>${Array.from({ length: rows }, (_, r) => `<div class="rw">${L.filter((k) => k.row === r).map(cell).join('')}</div>`).join('')}</div>
      <div class="pick"><b>${q.name}</b><p>${q.text}${q.needs.length ? ` Comes after ${q.needs.map((k) => low(tech(k).name)).join(' and ')}.` : ''}</p>${!career.on ? '<p>Career is off, so every part is already unlocked.</p>' : own ? '<p>Yours. Fits any plane you own.</p>' : `<button class="fly" data-r="buy" ${career.credits < cost ? 'disabled' : ''}>${others.length ? `Unlock all ${need.length} for ${n(cost)}` : `Unlock for ${n(cost)}`}</button>${career.credits < cost ? `<p>${n(cost - career.credits)} credits short${others.length && ready(need[0]) ? `. Start with ${low(need[0].name)}, ${n(need[0].cost)}` : ''}.</p>` : ''}`}</div>`;
  }
  /** Lines from each part to the ones that need it. */
  private wires() {
    const svg = $('room').querySelector<SVGSVGElement>('.tr svg'); if (!svg) return; const o = svg.parentElement!.getBoundingClientRect(), at = (id: string) => svg.parentElement!.querySelector(`[data-node="${id}"]`)?.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${o.width} ${o.height}`);
    svg.innerHTML = TREE.filter((q) => q.b === this.branch).flatMap((q) => q.needs.map((k) => { const a = at(k), b = at(q.id); if (!a || !b) return ''; const x0 = a.left + a.width / 2 - o.left, y0 = a.bottom - o.top, x1 = b.left + b.width / 2 - o.left, y1 = b.top - o.top, m = Math.max(y0 + 8, y1 - 12); return `<path class="${knows(k) ? 'on' : ''}" d="M${x0} ${y0}V${m}H${x1}V${y1}"/>`; })).join('');
  }

  // ---------------------------------------------------------------- record
  private me() {
    const got = MISSIONS.filter((m) => career.medals[m.id] === 3).length, row = (a: string, b: string | number) => `<div><span>${a}</span><b>${b}</b></div>`;
    return `<h3>How you play</h3><div class="ch"><button data-r="off" aria-pressed="${!career.on}">Everything unlocked</button><button data-r="on" aria-pressed="${career.on}">Career</button></div><p>${career.on ? 'Missions pay credits. Credits buy planes, and parts from the tech tree.' : 'Every plane and part is free to use. Missions still count towards your record, and credits add up for later.'}</p>
      <h3>So far</h3><div class="rec">${row('Credits', n(career.credits))}${row('Missions flown', n(career.flown))}${row('Perfect missions', `${got} of ${MISSIONS.length}`)}${row('Shot down', n(career.kills))}${row('Landings on the ship', `${n(career.traps)}, ${n(career.perfect)} perfect`)}${row('Times the front has moved', front.level)}</div>
      <h3>Aces beaten</h3><p>${career.aces.length ? career.aces.map((a) => a[0].toUpperCase() + a.slice(1)).join(', ') : 'None yet. They fly black jets with yellow tips, and they turn up once you have made a name for yourself.'}</p>
      <h3>Start over</h3><div class="ch"><button data-r="war">${this.sure === 'war' ? 'Tap again to restart the war' : 'Restart the war'}</button><button data-r="wipe">${this.sure === 'wipe' ? 'Tap again to wipe it' : 'Wipe my career'}</button></div><p>Restarting the war puts every enemy back, somewhere new. Wiping your career takes back credits, planes and parts.</p>`;
  }

  private tap(b: HTMLElement | null) {
    if (!b) return; const d = b.dataset; if (d.r !== this.sure) this.sure = '';
    if (d.fit) { const me = this.h.rides().find((r) => r.id === this.h.now()); if (me) { const nw = tap(this.kitFor === me.id && this.kit ? this.kit : me.spec, me.spec, b); if (nw) { this.kit = nw; this.kitFor = me.id; this.draw(true); const q = $('room').querySelector<HTMLElement>(`[data-fit="${d.fit}"]${d.d ? `[data-d="${d.d}"]` : d.v ? `[data-v="${d.v}"]` : ''}`); (q && !(q as HTMLButtonElement).disabled ? q : $('room').querySelector<HTMLElement>('.fitw button:not([disabled])'))?.focus({ preventScroll: true }); } } return; }
    if (d.tab) { this.tab = d.tab as Tab; this.draw(); } else if (d.job) { this.job = d.job as Job; this.from = ''; const m = missionOf(this.job), all = this.riders(m); if (all.length && !all.some((r) => r.id === this.h.now())) { const best = m.suits.map((id) => all.find((r) => r.id === id)).find(Boolean) ?? all[0]; this.h.pick(best.id); } this.draw(); } else if (d.ride) { this.h.pick(d.ride); this.draw(true); } else if (d.hour) { wx.job.hour = d.hour as Hour; keepSky(); this.draw(true); } else if (d.from) { this.from = d.from as Site; if (+d.st! > 0) { front.station = +d.st! as 1 | 2; keep(); sail(true); } this.draw(true); } else if (d.branch) { this.branch = d.branch as Branch; this.node = ''; this.draw(); } else if (d.node) { this.node = d.node; this.draw(true); }
    else switch (d.r) {
      case 'close': this.close(); return; case 'list': this.job = null; this.draw(); break; case 'fly': if (this.from) { if (missionOf(this.job!).shut && front.station === 2) { front.station = 1; keep(); sail(true); } const j = this.job!, f = this.from, k = this.kitFor === this.h.now() ? this.kit ?? undefined : undefined; $('room').hidden = true; $('app').classList.remove('roomy'); this.h.fly(j, f, k); } return;
      case 'on': case 'off': career.on = d.r === 'on'; bank(); this.h.changed(); this.draw(); break; case 'buy': if (buy(chain(tech(this.node)))) { this.h.changed(); this.draw(true); } break; case 'shop': this.close(); this.h.pick(d.v!); break;
      case 'war': if (this.sure === 'war') { this.sure = ''; restart(); sail(true); } else this.sure = 'war'; this.draw(true); break; case 'wipe': if (this.sure === 'wipe') { this.sure = ''; Object.assign(career, { credits: 300, planes: ['larrikin'], parts: [], medals: {}, flown: 0, kills: 0, aces: [], traps: 0, perfect: 0 }); bank(); this.h.changed(); } else this.sure = 'wipe'; this.draw(true); break;
    }
  }
}
export type { Pin };
