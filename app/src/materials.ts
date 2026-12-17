// Materials. Four per aircraft keeps draw calls low: painted skin, hard parts (vertex coloured), glass, decals.
import * as THREE from 'three';
import type { Geo } from './geo';

// ---------------------------------------------------------------- hard part palette: colour, roughness, metalness, glow
type Pal = [number, number, number, number?];
export const PAL = {
  steel: [0x8d9296, 0.38, 0.9], dark: [0x2b2e31, 0.55, 0.6], black: [0x0d0e10, 0.7, 0.1], hole: [0x020203, 0.95, 0],
  hot: [0x6d5a4a, 0.34, 1], burnt: [0x35302f, 0.5, 0.9], chrome: [0xdfe3e6, 0.12, 1], alu: [0xb9bdc0, 0.32, 0.95],
  tyre: [0x17181a, 0.9, 0], hub: [0xd5d6d2, 0.5, 0.2], strut: [0xdcdedd, 0.4, 0.3], white: [0xe8e8e4, 0.45, 0],
  grey: [0x8b9196, 0.55, 0], lgrey: [0xb4b9bd, 0.5, 0], olive: [0x4a5236, 0.65, 0], yellow: [0xe9b41a, 0.5, 0], red: [0xc02a1c, 0.5, 0],
  orange: [0xe8641b, 0.5, 0], blue: [0x1f4f8f, 0.5, 0], primer: [0x9aa548, 0.7, 0.05], primerD: [0x5d6630, 0.8, 0.05],
  radome: [0x5c6166, 0.6, 0], radomeL: [0xc3c6c4, 0.5, 0], tan: [0xb79f74, 0.6, 0], copper: [0xb0693a, 0.35, 0.9], gold: [0xd3a54a, 0.3, 0.9],
  suit: [0x55603f, 0.85, 0], helmet: [0xe9e9e6, 0.3, 0], visor: [0x14181d, 0.08, 0.6], seat: [0x24272a, 0.85, 0], tub: [0x3f5a58, 0.8, 0],
  lampR: [0xff2a18, 0.3, 0, 3], lampG: [0x18ff62, 0.3, 0, 3], lampW: [0xffffff, 0.3, 0, 3], screen: [0x2fe07a, 0.4, 0, 1.4], eye: [0x27d5ff, 0.2, 0, 2.4],
  ember: [0xff7a22, 0.6, 0, 0.0], lens: [0x1a1030, 0.05, 0.9], wood: [0x8a6034, 0.6, 0], crate: [0xb98d56, 0.8, 0], strap: [0x23466e, 0.8, 0], ceramic: [0xcfc9b8, 0.75, 0],
  gum: [0x4d5d3c, 0.95, 0], gum2: [0x66704a, 0.95, 0], sea: [0x2f5f66, 0.6, 0],
  duct: [0xb9bdbb, 0.6, 0], fan: [0x9ea4a8, 0.3, 0.95], floor: [0x565b5d, 0.8, 0.3], carbon: [0x1b1d20, 0.35, 0.2], rubber: [0x111214, 0.85, 0],
} satisfies Record<string, Pal>;
export type PalKey = keyof typeof PAL;

const col = new THREE.Color(), col2 = new THREE.Color();
/** Tag a hard part with a palette entry. An optional second entry blends along z from z0 to z1. */
export function solid(g: Geo, key: PalKey, key2?: PalKey, z0 = 0, z1 = 0): Geo {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n * 3), P = g.attributes.position;
  const a = PAL[key] as Pal, b = (key2 ? PAL[key2] : a) as Pal;
  for (let i = 0; i < n; i++) {
    const t = key2 ? Math.min(1, Math.max(0, (P.getZ(i) - z0) / (z1 - z0))) : 0;
    col.set(a[0]).lerp(col2.set(b[0]), t).toArray(c, i * 3);
    m[i * 3] = a[1] + (b[1] - a[1]) * t;
    m[i * 3 + 1] = a[2] + (b[2] - a[2]) * t;
    m[i * 3 + 2] = (a[3] ?? 0) + ((b[3] ?? 0) - (a[3] ?? 0)) * t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aMR', new THREE.BufferAttribute(m, 3));
  return g;
}

// ---------------------------------------------------------------- panel texture (4 m tile): R seams, G panel tint, B grime + rivets
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function panelTextures(size: number, aniso: number) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const A = mk(), g = A.getContext('2d', { willReadFrequently: true })!, H = mk(), h = H.getContext('2d', { willReadFrequently: true })!;
  const k = size / 4; // px per metre
  g.fillStyle = 'rgb(0,128,0)'; g.fillRect(0, 0, size, size);
  h.fillStyle = '#808080'; h.fillRect(0, 0, size, size);
  type R = [number, number, number, number];
  const out: R[] = [];
  const split = (x: number, y: number, w: number, d: number, lv: number) => {
    const long = w > d * 1.25;
    if (lv > 5 || (Math.max(w, d) < 0.85 && rnd() < 0.55) || Math.max(w, d) < 0.34) { out.push([x, y, w, d]); return; }
    const f = [0.5, 0.36, 0.64, 0.42][Math.floor(rnd() * 4)];
    if (long || (w > 0.4 && rnd() < 0.3 && d < w * 1.6)) { split(x, y, w * f, d, lv + 1); split(x + w * f, y, w * (1 - f), d, lv + 1); }
    else { split(x, y, w, d * f, lv + 1); split(x, y + d * f, w, d * (1 - f), lv + 1); }
  };
  for (const [x, w] of [[0, 1.4], [1.4, 1.1], [2.5, 1.5]]) split(x, 0, w, 4, 0);
  const lw = Math.max(1.4, 0.0075 * k);
  for (const [x, y, w, d] of out) {
    const t = 128 + Math.round((rnd() - 0.5) * 70);
    g.fillStyle = `rgb(0,${t},0)`; g.fillRect(x * k, y * k, w * k, d * k);
  }
  g.globalCompositeOperation = 'lighter';
  const rivet = (x: number, y: number) => {
    g.fillStyle = 'rgba(0,0,90,1)'; g.beginPath(); g.arc(x * k, y * k, 0.0052 * k, 0, 7); g.fill();
    h.fillStyle = '#6a6a6a'; h.beginPath(); h.arc(x * k, y * k, 0.0052 * k, 0, 7); h.fill();
  };
  for (const [x, y, w, d] of out) {
    g.strokeStyle = 'rgb(235,0,0)'; g.lineWidth = lw; g.strokeRect(x * k, y * k, w * k, d * k);
    h.strokeStyle = '#202020'; h.lineWidth = lw; h.strokeRect(x * k, y * k, w * k, d * k);
    const m = 0.028, s = 0.052;
    if (rnd() < 0.82) {
      for (let a = x + m; a < x + w - m * 0.5; a += s) { rivet(a, y + m); rivet(a, y + d - m); }
      for (let b = y + m + s; b < y + d - m; b += s) { rivet(x + m, b); rivet(x + w - m, b); }
    }
    if (rnd() < 0.3 && w > 0.3 && d > 0.3) { // access hatch
      const hw = 0.1 + rnd() * 0.12, hd = 0.08 + rnd() * 0.1, hx = x + w / 2 - hw / 2, hy = y + d / 2 - hd / 2;
      for (const [c, st] of [[g, 'rgb(190,0,0)'], [h, '#303030']] as const) {
        c.strokeStyle = st; c.lineWidth = lw * 0.8; c.beginPath(); c.roundRect(hx * k, hy * k, hw * k, hd * k, 0.025 * k); c.stroke();
      }
      for (const [a, b] of [[0.02, 0.02], [hw - 0.02, 0.02], [0.02, hd - 0.02], [hw - 0.02, hd - 0.02]]) rivet(hx + a, hy + b);
    }
  }
  // grime, streaked along the airflow (texture u = fore/aft)
  for (let i = 0; i < 900; i++) {
    const a = rnd() * 0.06;
    g.fillStyle = `rgba(0,0,${Math.round(120 + rnd() * 100)},${a})`;
    const x = rnd() * size, y = rnd() * size, w = (0.1 + rnd() * 0.7) * k, d = (0.004 + rnd() * 0.02) * k;
    g.fillRect(x, y, w, d); g.fillRect(x - size, y, w, d);
  }
  // height to normal
  const src = h.getImageData(0, 0, size, size).data, dst = h.createImageData(size, size), D = dst.data;
  for (let y = 0; y < size; y++) {
    const yu = ((y + size - 1) % size) * size, yd = ((y + 1) % size) * size, y0 = y * size;
    for (let x = 0; x < size; x++) {
      const dx = src[(y0 + ((x + size - 1) % size)) * 4] - src[(y0 + ((x + 1) % size)) * 4];
      const dy = src[(yd + x) * 4] - src[(yu + x) * 4];
      const i = (y0 + x) * 4;
      D[i] = 128 + dx * 0.55; D[i + 1] = 128 + dy * 0.55; D[i + 2] = 255; D[i + 3] = 255;
    }
  }
  h.putImageData(dst, 0, 0);
  return [A, H].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    return t;
  });
}

// ---------------------------------------------------------------- decals
export const ATLAS: Record<string, [number, number, number, number]> = {};
function decalAtlas() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cell = (name: string, x: number, y: number, w: number, h: number, f: () => void) => {
    ATLAS[name] = [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(); g.restore();
  };
  const badge = (ring: string, disc: string, mark: string) => () => {
    g.translate(128, 128);
    g.fillStyle = ring; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill();
    g.fillStyle = disc; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill();
    g.fillStyle = mark; g.beginPath(); g.moveTo(0, -78); g.lineTo(62, 62); g.lineTo(0, 30); g.lineTo(-62, 62); g.fill();
    g.fillStyle = disc; g.fillRect(-3, -30, 6, 62);
  };
  cell('badge', 0, 0, 256, 256, badge('#f4f1e8', '#1d4a86', '#f0662a'));
  cell('badgeLow', 256, 0, 256, 256, badge('rgba(40,46,52,.55)', 'rgba(150,158,166,.55)', 'rgba(40,46,52,.7)'));
  const font = (px: number, w = 700) => { g.font = `${w} ${px}px "Saira Stencil One","Saira","Arial Narrow",Arial,sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center'; };
  const text = (name: string, x: number, y: number, w: number, h: number, s: string, px: number, fill: string) =>
    cell(name, x, y, w, h, () => { font(px); g.fillStyle = fill; g.fillText(s, w / 2, h / 2 + px * 0.05, w - 8); });
  const nums = ['07', '12', '23', '38', '41', '55', '64', '76'];
  nums.forEach((n, i) => text('n' + i, 512 + (i % 4) * 128, Math.floor(i / 4) * 128, 128, 128, n, 104, '#ffffff'));
  nums.forEach((n, i) => text('d' + i, 512 + (i % 4) * 128, 256 + Math.floor(i / 4) * 128, 128, 128, n, 104, '#22272c'));
  cell('intake', 0, 256, 256, 128, () => {
    g.fillStyle = '#c22a1c'; g.beginPath(); g.moveTo(8, 8); g.lineTo(248, 8); g.lineTo(128, 122); g.fill();
    g.fillStyle = '#fff'; font(30); g.fillText('DANGER', 128, 34); font(22); g.fillText('INTAKE', 128, 62);
  });
  cell('rescue', 256, 256, 256, 64, () => {
    g.fillStyle = '#e8b21a'; g.beginPath(); g.moveTo(4, 10); g.lineTo(200, 10); g.lineTo(252, 32); g.lineTo(200, 54); g.lineTo(4, 54); g.fill();
    g.fillStyle = '#15181b'; font(34); g.fillText('RESCUE', 100, 34);
  });
  text('nostep', 256, 320, 256, 64, 'NO STEP', 44, '#c22a1c');
  cell('stencil', 0, 384, 256, 128, () => {
    g.fillStyle = 'rgba(25,28,31,.85)'; g.textAlign = 'left'; g.font = '600 17px Saira, Arial, sans-serif';
    ['POCKET PLANES WORKS', 'MOD FRAME TYPE 1', 'SERVICE: 28V DC', 'TYRE 210 PSI  OIL 6.5 L', 'HYD FLUID RED ONLY'].forEach((s, i) => g.fillText(s, 6, 22 + i * 23));
  });
  text('post', 0, 512, 1024, 128, 'POCKET POST', 112, '#ffffff');
  text('postD', 0, 640, 1024, 128, 'POCKET POST', 112, '#1c2b3a');
  text('show', 0, 768, 1024, 128, 'POCKET PLANES', 108, '#ffffff');
  cell('parcel', 0, 896, 128, 128, () => {
    g.fillStyle = '#fff'; g.fillRect(14, 30, 100, 76); g.fillStyle = '#f0662a'; g.fillRect(54, 30, 20, 76); g.fillRect(14, 58, 100, 14);
    g.beginPath(); g.ellipse(48, 20, 17, 9, 0.5, 0, 7); g.ellipse(80, 20, 17, 9, -0.5, 0, 7); g.fill();
  });
  cell('hazard', 128, 896, 256, 32, () => {
    g.fillStyle = '#e8b21a'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#15181b';
    for (let i = -1; i < 9; i++) { g.beginPath(); g.moveTo(i * 32, 32); g.lineTo(i * 32 + 16, 32); g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 32, 0); g.fill(); }
  });
  cell('wind', 128, 928, 896, 96, () => {
    g.fillStyle = '#10161c'; const n = 14;
    for (let i = 0; i < n; i++) { g.beginPath(); g.roundRect(i * 64 + 14, 14, 36, 68, 15); g.fill(); g.strokeStyle = 'rgba(160,170,178,.8)'; g.lineWidth = 3; g.stroke(); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}

// ---------------------------------------------------------------- paint schemes
export interface Livery { name: string; pat: number; c: [number, number, number, number]; rough: number; metal?: number; dirt: number; num: 'n' | 'd'; fin?: 'n' | 'd'; badge: 'badge' | 'badgeLow'; sw: string[] }
const L = (name: string, pat: number, c: [number, number, number, number], rough: number, dirt: number, num: 'n' | 'd' = 'd', badge: 'badge' | 'badgeLow' = 'badge', metal = 0): Livery =>
  ({ name, pat, c, rough, metal, dirt, num, badge, sw: c.map((x) => '#' + x.toString(16).padStart(6, '0')) });
export const LIVERIES: Record<string, Livery> = {
  grey: L('Two-tone grey', 0, [0x78838d, 0xa4aeb6, 0x59636c, 0x8b959d], 0.52, 0.75, 'd', 'badgeLow'),
  desert: L('Outback', 1, [0xb98a5a, 0x8a5233, 0x6d6a45, 0xc9c2b0], 0.62, 0.95),
  forest: L('Bushland', 1, [0x5c6647, 0x3c4832, 0x7d6a4b, 0xa7aaa2], 0.62, 0.9, 'n'),
  navy: L('Coral Sea', 0, [0x24415c, 0xb9c4c9, 0x18304a, 0x44657f], 0.5, 0.7, 'n'),
  splinter: L('Splinter', 2, [0x8f9aa3, 0x5f7486, 0x3d4d5c, 0xaab3ba], 0.5, 0.6, 'n', 'badgeLow'),
  metal: L('Bare metal', 5, [0xc9cdd0, 0xb7bcc0, 0xc4311f, 0xe9b41a], 0.3, 0.5, 'd', 'badge', 0.96),
  proto: L('Prototype', 8, [0xa9ac55, 0x8d969c, 0xb9bec1, 0x5a6b62], 0.6, 0.5),
  ram: L('Night coat', 6, [0x2c3137, 0x343a41, 0x454c54, 0x24282d], 0.48, 0.35, 'n', 'badgeLow', 0.25),
  pale: L('Pale coat', 6, [0x7f888f, 0x8b949b, 0x6b747b, 0x727b83], 0.46, 0.3, 'd', 'badgeLow', 0.2),
  sunburst: L('Sunburst', 3, [0xf1efe8, 0xd32f1f, 0x163a6b, 0xf3b41f], 0.2, 0.12, 'd'),
  lorikeet: L('Lorikeet', 4, [0x0f7f4f, 0xf2c318, 0xe4491c, 0x1c4fa3], 0.2, 0.12, 'n'),
  galah: L('Galah', 3, [0xd9d8d6, 0xe0607c, 0x6e747c, 0xf2a0b0], 0.22, 0.15, 'd'),
  post: L('Pocket Post', 7, [0xf0eee6, 0xe2541e, 0x17456e, 0xd5d8d8], 0.28, 0.4),
  bush: L('Bush run', 7, [0xe7b526, 0x1d2329, 0xb8342a, 0xd39f1a], 0.34, 0.8, 'd'),
  freight: L('Night freight', 7, [0x1f5f63, 0xf0eee6, 0xe2541e, 0x2b777b], 0.3, 0.45, 'n'),
  drab: L('Field drab', 1, [0x6b6a4a, 0x56573c, 0x7d7a58, 0x8e8e7c], 0.68, 0.95, 'd', 'badgeLow'),
};

for (const k of ['sunburst', 'metal', 'galah']) LIVERIES[k].fin = 'n'; // light numbers on a dark fin

const GLSL = /* glsl */ `
uniform sampler2D uPanel; uniform int uPat; uniform vec3 uC0,uC1,uC2,uC3; uniform float uDirt,uZN,uZT,uSpan,uHot;
varying vec3 vP; varying vec3 vNo; varying vec2 vPU;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.6+n3(p*2.1+3.)*.28+n3(p*4.3+7.)*.12;}
float st(float e,float x){float w=fwidth(x)*.8+1e-4;return smoothstep(e-w,e+w,x);}
float band(float a,float b,float x){return st(a,x)*(1.-st(b,x));}
vec3 livery(vec3 p,vec3 n,float tint){
 float ax=abs(p.x),L=uZN-uZT,s=(uZN-p.z)/L; vec3 c=uC0;
 float under=smoothstep(.12,-.12,n.y+.25*(n3(p*1.3)-.5)+.06);
 if(uPat==0){ c=mix(uC0,uC1,under); float f=fb(p*.55+4.); c=mix(c,uC2,(1.-under)*smoothstep(.50,.56,f)*.75);
 }else if(uPat==1){ float a=fb(p*.62+11.),b=fb(p*.58+31.); c=mix(uC0,uC1,st(.54,a)); c=mix(c,uC2,st(.565,b)); c=mix(c,uC3,st(.5,under));
 }else if(uPat==2){ vec2 q=vec2(p.z,p.x+p.y*.8); float k=0.;
  k+=step(0.,sin(dot(q,vec2(1.1,.55))+.6)); k+=step(0.,sin(dot(q,vec2(.62,-1.25))+2.1)); k+=step(0.,sin(dot(q,vec2(1.55,1.7))+4.2));
  c=k<.5?uC2:(k<1.5?uC0:(k<2.5?uC1:uC2)); c=mix(c,uC3,st(.5,under));
 }else if(uPat==3){ // show stripes, rays across the wings
    float ray=atan(p.x,p.z+3.2)*9.; float r=step(.5,fract(ray*.5));
  vec3 body=uC0; float q=s*1.02+ (p.y)*.16; body=mix(body,uC1,band(.30,.46,q)); body=mix(body,uC3,band(.46,.49,q)); body=mix(body,uC2,st(.49,q)*step(s,.99));
  body=mix(body,uC0,band(.60,.62,q));
  vec3 wing=mix(uC0,r>.5?uC1:uC0,1.); wing=n.y<0.?mix(uC0,uC2,r):wing;
  c=mix(body,wing,step(max(uSpan+.1,.74),ax)*(1.-step(.62,abs(n.x))));
 }else if(uPat==4){ float f=s*3.4+p.y*.5+sin(p.z*1.3+ax)*.12-ax*.16;
  c=uC3; c=mix(c,uC0,st(.75,f)); c=mix(c,uC1,st(1.5,f)); c=mix(c,uC2,st(1.95,f)); c=mix(c,uC3,st(2.7,f)); if(n.y<-.3) c=mix(uC1,uC2,st(1.7,f));
 }else if(uPat==5){ c=mix(uC0,uC1,step(.5,tint)); c*=.86+.28*tint; c=mix(c,uC2,1.-st(.085,s)); c=mix(c,uC2,st(.9,s+.12*p.y)*step(.35,p.y)); c=mix(c,uC3,band(.085,.1,s));
 }else if(uPat==6){ c=mix(uC0,uC1,tint); c=mix(c,uC3,under*.6);
 }else if(uPat==7){ // cargo house style: sweep line and coloured tail
  float line=p.y+.10*sin(s*3.1)+.9*smoothstep(.55,1.,s); c=uC0;
  float body=1.-step(uSpan,ax);
  c=mix(c,uC3,body*(1.-st(-.35,p.y)));
  c=mix(c,uC1,body*st(.80+.14*(-p.y),s)); c=mix(c,uC2,body*band(.755+.14*(-p.y),.785+.14*(-p.y),s));
  c=mix(c,uC1,st(.86,ax/uSpan*.14));
 }else{ c=tint<.36?uC1:(tint<.62?uC0:(tint<.72?uC2:uC0)); if(p.y>1.2) c=mix(c,uC3,.0); c*=.92+.16*tint; }
 return c;
}
`;

export class Kit {
  panel: THREE.Texture; normal: THREE.Texture; decals: THREE.Texture;
  solidMat: THREE.MeshStandardMaterial; decalMat: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial; glassGold: THREE.MeshPhysicalMaterial; disc: THREE.MeshBasicMaterial; flame: THREE.ShaderMaterial;
  time = { value: 0 }; power = { value: 0 };
  constructor(mobile: boolean, aniso: number) {
    [this.panel, this.normal] = panelTextures(mobile ? 1024 : 2048, aniso);
    this.decals = decalAtlas();
    this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.solidMat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMR; varying vec3 vMR; varying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMR=aMR; vQ=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMR; varying vec3 vQ;\nfloat hh(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}\nfloat nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gr=nn(vQ*vec3(9.,9.,4.)); diffuseColor.rgb*=.84+.26*gr;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vMR.x+(gr-.5)*.22,.04,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMR.y;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vMR.z;');
    };
    this.decalMat = new THREE.MeshStandardMaterial({ map: this.decals, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.5 });
    const gl = { transparent: true, depthWrite: false, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, side: THREE.DoubleSide };
    this.glass = new THREE.MeshPhysicalMaterial({ ...gl, color: 0xa8c4c6, opacity: 0.26 });
    this.glassGold = new THREE.MeshPhysicalMaterial({ ...gl, color: 0xb98a3a, opacity: 0.42, metalness: 0.55 });
    this.disc = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, map: propDisc(), opacity: 0 });
    this.flame = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: this.time, uP: this.power },
      vertexShader: 'varying vec2 vU; varying float vF; void main(){vU=uv; vec4 m=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vF=abs(dot(n,normalize(-m.xyz))); gl_Position=projectionMatrix*m;}',
      fragmentShader: `varying vec2 vU; varying float vF; uniform float uT,uP;
        void main(){ float s=vU.x; float d=.5+.5*cos(s*34.-uT*3.); float fl=.88+.12*sin(uT*47.+s*20.);
        vec3 c=mix(vec3(.55,.62,1.3),vec3(1.5,.55,.16),smoothstep(0.,.55,s)); c+=vec3(1.2,.9,.6)*pow(d,5.)*(1.-s)*1.2;
        float a=pow(1.-s,1.5)*pow(vF,1.6)*fl*uP; gl_FragColor=vec4(c*a*1.25,a); }`,
    });
  }
  /** Skin material for one aircraft. Pattern is evaluated in aircraft space, so it runs unbroken across every module. */
  paint(lv: Livery, zN: number, zT: number, bodyW: number, coat = false) {
    const c = lv.c.map((x) => new THREE.Color(x));
    const m = new THREE.MeshPhysicalMaterial({
      roughness: lv.rough, metalness: lv.metal ?? 0, normalMap: this.normal, normalScale: new THREE.Vector2(0.55, 0.55),
      clearcoat: lv.rough < 0.3 || coat ? 0.8 : 0, clearcoatRoughness: 0.12, side: THREE.DoubleSide,
    });
    const u = {
      uPanel: { value: this.panel }, uPat: { value: lv.pat }, uC0: { value: c[0] }, uC1: { value: c[1] }, uC2: { value: c[2] }, uC3: { value: c[3] },
      uDirt: { value: lv.dirt }, uZN: { value: zN }, uZT: { value: zT }, uSpan: { value: bodyW }, uHot: { value: 0 },
    };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPos; varying vec3 vP; varying vec3 vNo; varying vec2 vPU;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aPos; vNo=normal; vPU=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
        .replace('#include <map_fragment>', `vec3 pn=texture2D(uPanel,vPU).rgb; float grime=fb(vP*vec3(2.2,2.2,.7)); float low=uPat==6?1.:0.;
          vec3 lc=livery(vP,normalize(vNo),pn.g); lc*=mix(1.,.90+.2*pn.g,uPat==5||uPat==8?0.:.75);
          float seam=pn.r; lc=mix(lc,low>.5?uC2:lc*.34,seam*(low>.5?.9:.85));
          lc*=1.-pn.b*.42*(.35+uDirt*.65);
          lc=mix(lc,lc*vec3(.52,.49,.45),smoothstep(.52,.82,grime)*uDirt*.55);
          float soot=smoothstep(uZT+1.7,uZT-.2,vP.z)*uDirt; lc=mix(lc,vec3(.07,.065,.06),soot*.45*(.4+grime));
          diffuseColor.rgb=lc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+(grime-.45)*.35*uDirt+seam*.2+(pn.g-.5)*.18,.05,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-soot*.6);')
        .replace('#include <emissivemap_fragment>', 'float hz=smoothstep(uZT+2.1,uZT-.1,vP.z)*(1.-smoothstep(.55,.95,length(vP.xy)))*(1.-.5*seam)*(.7+.6*grime); totalEmissiveRadiance+=mix(vec3(.45,.02,.0),vec3(1.15,.26,.03),hz*uHot)*pow(hz,1.8)*uHot;');
    };
    m.customProgramCacheKey = () => 'pp-paint';
    Object.defineProperty(m.userData, 'u', { value: u, enumerable: false }); // hidden from clone(), which would serialise the textures
    return m;
  }
}

/** A spinning propeller is mostly air: a little smoke near the hub, next to nothing further out, and a fine line where the painted tips go round. */
function propDisc() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, d = g.createImageData(N, N), o = d.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), k = (y * N + x) * 4; if (r >= 1) continue;
    const haze = (0.3 - 0.2 * Math.min(1, r / 0.9)) * (1 + 0.4 * Math.sin(a * 3)), tip = 0.42 * Math.exp(-(((r - 0.955) / 0.018) ** 2)), t = tip / (tip + haze), edge = Math.min(1, (1 - r) / 0.03);
    o[k] = 40 + 195 * t; o[k + 1] = 44 + 136 * t; o[k + 2] = 48 - 10 * t; o[k + 3] = 255 * Math.min(1, haze * Math.min(1, Math.max(0, (0.97 - r) / 0.03)) + tip) * edge;
  }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
