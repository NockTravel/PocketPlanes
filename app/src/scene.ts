// Surroundings: the hangar with its open door, and the sky for flight view.
import * as THREE from 'three';
import { V, M, bar, box, merge, range, revolve, tube, type Geo } from './geo';
import { solid, type Kit, type PalKey } from './materials';

const canvas = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
};
const R = (() => { let s = 99; return () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646; })();

export const SKY = /* glsl */ `varying vec3 vD; uniform vec3 uSun;
 vec3 sky(vec3 d){ float h=max(d.y,0.); vec3 c=mix(vec3(.80,.87,.90),vec3(.20,.44,.74),pow(h,.48)); float s=max(dot(d,uSun),0.); c+=vec3(1.,.86,.62)*(pow(s,420.)*5.+pow(s,18.)*.16); return c; }
 float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
 float f2(vec2 p){return n2(p)*.5+n2(p*2.1)*.27+n2(p*4.3)*.14+n2(p*8.7)*.09;}`;

export class World {
  hangar = new THREE.Group(); sky: THREE.Mesh; upper = new THREE.Group(); private part: Record<string, THREE.Group> = { front: new THREE.Group(), left: new THREE.Group(), right: new THREE.Group() }; sun = new THREE.DirectionalLight(0xfff0d8, 2.1); top = new THREE.DirectionalLight(0xe6eef4, 3.0); hemi = new THREE.HemisphereLight(0xcfe0ea, 0x6b6558, 0.12);
  envHangar: THREE.Texture;
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, kit: Kit, mobile: boolean) {
    const sunDir = V(0.42, 0.62, 0.66).normalize();
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: sunDir } },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: SKY + /* glsl */ `void main(){ vec3 d=normalize(vD); vec3 c=sky(d);
        if(d.y>.015){ vec2 q=d.xz/(d.y+.12)*1.5; float k=smoothstep(.52,.8,f2(q))*smoothstep(.015,.2,d.y); c=mix(c,vec3(.98,.98,.97),k*.75); }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    for (const [l, p, r, size, blur] of [[this.sun, sunDir.clone().multiplyScalar(40), 14, mobile ? 1536 : 2560, 1.8], [this.top, V(-2, 40, -3), 14, 1536, 5]] as const) {
      l.position.copy(p); l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera as THREE.OrthographicCamera; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 5; c.far = 80; l.shadow.bias = -0.0009; l.shadow.normalBias = 0.035; l.shadow.radius = blur; scene.add(l, l.target);
    }
    scene.add(this.hemi);
    this.build(kit);
    this.hangar.add(this.upper); scene.add(this.hangar);
    const pm = new THREE.PMREMGenerator(renderer);
    const room = new THREE.Scene(), add = (w: number, h: number, d: number, p: THREE.Vector3, c: number, e = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(e) })); m.position.copy(p); room.add(m); };
    add(40, 0.2, 40, V(0, -2, 0), 0x77746c, 0.5); add(40, 14, 0.2, V(0, 5, -20), 0x8f9a98, 0.5); add(0.2, 14, 40, V(-20, 5, 0), 0x8f9a98, 0.5); add(0.2, 14, 40, V(20, 5, 0), 0x8f9a98, 0.5); add(40, 0.2, 40, V(0, 12, 0), 0x4d5557, 0.5);
    add(34, 10, 0.2, V(0, 3, 20), 0xcfe4f0, 3.4); add(34, 3, 0.3, V(0, -0.8, 19.8), 0xd8cfba, 1.8);
    for (const x of [-9, 0, 9]) for (const z of [-12, -2, 8]) add(1.4, 0.15, 7, V(x, 11.5, z), 0xfff6e6, 11);
    add(0.1, 3, 24, V(-19.7, 8, 0), 0xdcecf4, 3); add(0.1, 3, 24, V(19.7, 8, 0), 0xdcecf4, 3);
    this.envHangar = pm.fromScene(room, 0.02, 0.1, 100).texture;
    pm.dispose();
    scene.environment = this.envHangar; scene.environmentIntensity = 0.72; scene.fog = new THREE.Fog(0xcddade, 90, 620);
  }

  /** Hides whatever part of the building stands between the camera and the plane. */
  cutaway(c: THREE.Vector3) { this.upper.visible = c.y < 9.5; this.part.front.visible = c.z < 14; this.part.left.visible = c.x < 19; this.part.right.visible = c.x > -19; }

  private build(kit: Kit) {
    const H = this.hangar, std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o), mesh = (g: Geo, m: THREE.Material, sh = false) => { const q = new THREE.Mesh(g, m); q.receiveShadow = sh; H.add(q); return q; };
    const W = 21, zB = -20, zF = 19, h = 7.5, arch = 5.2;
    // floor
    const px = 2048, k = px / 42, fl = canvas(px, px, (g) => {
      g.fillStyle = '#7d7f7c'; g.fillRect(0, 0, px, px);
      for (let i = 0; i < 5200; i++) { const v = R() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${R() * 0.035})`; const r = 4 + R() * 70; g.beginPath(); g.ellipse(R() * px, R() * px, r, r * (0.4 + R()), R() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(40,42,42,.55)'; g.lineWidth = 2.5; for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo((i * px) / 7, 0); g.lineTo((i * px) / 7, px); g.moveTo(0, (i * px) / 7); g.lineTo(px, (i * px) / 7); g.stroke(); }
      for (let i = 0; i < 26; i++) { const x = px / 2 + (R() - 0.5) * 900, y = px / 2 + (R() - 0.5) * 1100, r = 10 + R() * 44, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(20,18,15,.3)'); q.addColorStop(1, 'rgba(20,18,15,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.strokeStyle = 'rgba(228,178,40,.9)'; g.lineWidth = 0.16 * k; g.beginPath(); g.moveTo(px / 2, 0); g.lineTo(px / 2, px); g.stroke(); // lead-in line
      g.strokeStyle = 'rgba(236,234,226,.85)'; g.lineWidth = 0.1 * k; g.strokeRect(px / 2 - 14.5 * k, px / 2 - 13 * k, 29 * k, 27 * k);
      g.lineWidth = 0.14 * k; for (const y of [-6, -3, 0, 3, 6]) { g.beginPath(); g.moveTo(px / 2 - 0.7 * k, px / 2 + y * k); g.lineTo(px / 2 + 0.7 * k, px / 2 + y * k); g.stroke(); }
      for (const sx of [0, px - 0.7 * k]) for (let y = 0; y < px; y += k) { g.fillStyle = '#d9a92a'; g.fillRect(sx, y, 0.7 * k, k); g.fillStyle = '#24272a'; g.beginPath(); g.moveTo(sx, y + k); g.lineTo(sx, y + 0.5 * k); g.lineTo(sx + 0.7 * k, y); g.lineTo(sx + 0.7 * k, y + 0.5 * k); g.fill(); }
    });
    const rough = canvas(512, 512, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 1600; i++) { const v = 80 + R() * 120; g.fillStyle = `rgba(${v},${v},${v},.16)`; const r = 4 + R() * 40; g.beginPath(); g.ellipse(R() * 512, R() * 512, r, r * 0.6, R() * 3, 0, 7); g.fill(); } }, false); rough.repeat.set(2, 2);
    const f = new THREE.PlaneGeometry(42, 42).rotateX(-Math.PI / 2); mesh(f, std({ map: fl, roughnessMap: rough, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.4 }), true);
    // apron and country outside
    const ap = canvas(512, 512, (g) => { g.fillStyle = '#8f8f88'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { const v = R() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},.012)`; g.fillRect(R() * 512, R() * 512, 20 + R() * 60, 20 + R() * 60); } g.strokeStyle = 'rgba(60,60,56,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512); g.strokeRect(256, 0, 256, 512); }); ap.repeat.set(16, 12);
    mesh(new THREE.PlaneGeometry(190, 130).rotateX(-Math.PI / 2).translate(0, -0.02, 86), std({ map: ap, roughness: 0.95 }), true);
    const gr = canvas(512, 512, (g) => { g.fillStyle = '#7d7f4c'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 5200; i++) { g.fillStyle = ['rgba(96,108,52,.25)', 'rgba(160,142,88,.22)', 'rgba(70,84,42,.22)'][i % 3]; const r = 2 + R() * 16; g.beginPath(); g.ellipse(R() * 512, R() * 512, r, r * 0.5, 0, 0, 7); g.fill(); } }); gr.repeat.set(26, 26);
    mesh(new THREE.CircleGeometry(800, 48).rotateX(-Math.PI / 2).translate(0, -0.08, 0), std({ map: gr, roughness: 1 }));
    mesh(new THREE.PlaneGeometry(700, 26).rotateX(-Math.PI / 2).translate(0, -0.03, 185), std({ color: 0x4c4f50, roughness: 0.95 }));
    const dash: Geo[] = []; for (let i = -14; i <= 14; i++) dash.push(new THREE.PlaneGeometry(11, 0.6).rotateX(-Math.PI / 2).translate(i * 22, -0.01, 185)); mesh(merge(dash), std({ color: 0xe9e6da, roughness: 0.9 }));
    for (const [rad, hh, c, sd] of [[560, 34, 0x6f8468, 3], [700, 78, 0x7f95a0, 11]] as const) { const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; const n = 160; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, y = hh * (0.45 + 0.3 * Math.sin(a * 5 + sd) + 0.2 * Math.sin(a * 13 + sd * 2) + 0.08 * Math.sin(a * 37)); for (const yy of [-2, Math.max(3, y)]) { pos.push(Math.cos(a) * rad, yy, Math.sin(a) * rad); nor.push(0, 1, 0); uv.push(0, 0); } if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); }
    // shell
    const cor = canvas(256, 256, (g) => { for (let x = 0; x < 256; x++) { const s = 0.5 + 0.5 * Math.sin((x / 256) * 6.2832 * 8); const v = 172 + s * 46; g.fillStyle = `rgb(${v * 0.93},${v},${v * 0.98})`; g.fillRect(x, 0, 1, 256); } g.fillStyle = 'rgba(40,48,48,.3)'; g.fillRect(0, 250, 256, 4); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(90,70,50,.05)'; g.fillRect(R() * 256, R() * 120, 4 + R() * 12, 130); } });
    const wall = (w: number, d: number) => { const t = cor.clone(); t.repeat.set(w / 3, d / 3); t.needsUpdate = true; return std({ map: t, color: 0x9fb3ae, roughness: 0.75, metalness: 0.15 }); };
    const L = zF - zB, zc = (zF + zB) / 2;
    mesh(new THREE.PlaneGeometry(W * 2, h + arch).translate(0, (h + arch) / 2, zB), wall(W * 2, h + arch));
    for (const s of [1, -1]) mesh(new THREE.PlaneGeometry(L, h).rotateY((-s * Math.PI) / 2).translate(s * W, h / 2, zc), wall(L, h));
    const roof = new THREE.CylinderGeometry(1, 1, L, 36, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(W, arch, 1).translate(0, h, zc), rm = wall(60, L); rm.side = THREE.BackSide; rm.color.set(0x8d9b9a); rm.emissive.set(0x2a3332); mesh(roof, rm);
    // high windows
    const win: Geo[] = [], fr: [number, Geo][] = []; for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const z = zB + 3 + i * 4.7; win.push(new THREE.PlaneGeometry(3.6, 1.5).rotateY((-s * Math.PI) / 2).translate(s * (W - 0.03), 6.1, z)); for (const q of [-1.8, -0.6, 0.6, 1.8]) fr.push([s, box(0.08, 1.6, 0.08, V(s * (W - 0.06), 6.1, z + q))]); fr.push([s, box(0.08, 0.1, 3.7, V(s * (W - 0.06), 6.88, z))], [s, box(0.08, 0.1, 3.7, V(s * (W - 0.06), 5.32, z))]); }
    mesh(merge(win), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdcecf4).multiplyScalar(1.5) }));
    // hard parts: trusses, cranes, carts
    const S: Geo[] = [], U: Geo[] = [], s = (k2: PalKey, ...g: Geo[]) => g.forEach((x) => S.push(solid(x, k2))), hi = (k2: PalKey, ...g: Geo[]) => g.forEach((x) => U.push(solid(x, k2))), side: Record<string, Geo[]> = { front: [], left: [], right: [] }, on = (w: string, k2: PalKey, ...g: Geo[]) => g.forEach((x) => side[w].push(solid(x, k2)));
    for (const [q, g] of fr) on(q > 0 ? 'left' : 'right', 'dark', g);
    const ac = (t: number, o: number) => V(Math.cos(t) * (W - o), h + Math.sin(t) * (arch - o), 0);
    for (const z of [-19.6, -12, -4.2, 3.6, 11.4, 18.6]) { const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI, A = ac(a, 0.15), B = ac(b, 0.15), C = ac(a, 0.95), D = ac(b, 0.95); for (const p of [A, B, C, D]) p.z = z; hi('lgrey', bar(A, B, 0.07, 6), bar(C, D, 0.06, 6), bar(i % 2 ? A : C, i % 2 ? D : B, 0.04, 5)); } for (const q of [1, -1]) { const w = z > 15 ? 'front' : q > 0 ? 'left' : 'right'; on(w, 'lgrey', box(0.5, h, 0.28, V(q * (W - 0.3), h / 2, z))); on(w, 'yellow', box(0.52, 1.1, 0.3, V(q * (W - 0.3), 0.55, z))); } }
    const lamp: Geo[] = []; for (const x of [-9, 0, 9]) for (const z of [-15.8, -8, -0.3, 7.5, 15]) { const y = x ? h + arch * 0.76 - 0.9 : h + arch - 1.3; hi('dark', box(0.7, 0.14, 3.6, V(x, y + 0.1, z))); lamp.push(box(0.5, 0.05, 3.4, V(x, y, z))); }
    this.upper.add(new THREE.Mesh(merge(U), kit.solidMat), mesh(merge(lamp), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4e0).multiplyScalar(4) })));
    const cart = (x: number, z: number, r: number, c: PalKey) => { const g: [PalKey, Geo][] = [[c, box(1.3, 0.8, 0.6, V(0, 0.62, 0))], ['dark', box(1.34, 0.04, 0.64, V(0, 1.04, 0))]]; for (let i = 0; i < 4; i++) { g.push(['steel', box(1.1, 0.02, 0.03, V(0, 0.36 + i * 0.19, 0.31))], ['tyre', tube(0.11, 0.04, -0.04, 12).applyMatrix4(M(V(i % 2 ? 0.5 : -0.5, 0.11, i > 1 ? 0.24 : -0.24), [0, Math.PI / 2, 0]))]); } g.push(['strap', box(0.35, 0.14, 0.2, V(-0.3, 1.13, 0))], ['steel', tube(0.03, 0.3, -0.2, 8).translate(0.25, 1.09, 0)]); for (const [kk, q] of g) s(kk, q.applyMatrix4(M(V(x, 0, z), [0, r, 0]))); };
    cart(-15.8, -11, 1.2, 'red'); cart(16.4, -6.5, -1.4, 'blue'); cart(-17, 4, 1.6, 'orange');
    for (const [x, z, c] of [[17.6, 5, 'olive'], [18.4, 5.5, 'olive'], [17.9, 6.1, 'blue'], [-18.2, -14.6, 'orange'], [-17.4, -15.2, 'olive']] as const) s(c, revolve([[0.45, 0], [0.45, 0.28], [0.15, 0.28], [0.13, 0.3], [0.1, 0.28], [-0.1, 0.28], [-0.13, 0.3], [-0.15, 0.28], [-0.45, 0.28], [-0.45, 0]], 20).applyMatrix4(M(V(x, 0.45, z), [-Math.PI / 2, 0, 0])));
    for (const [x, y, z, w, d, e] of [[14, 0.6, -17.4, 1.8, 1.2, 1.4], [15.9, 0.5, -17.6, 1.4, 1, 1.3], [14.2, 1.65, -17.4, 1.2, 0.9, 1], [-12.5, 0.55, -17.8, 1.7, 1.1, 1.1], [-14.6, 0.75, -17.6, 1.6, 1.5, 1.4]]) { s('crate', box(w, d, e, V(x, y, z))); for (const q of [-0.46, 0, 0.46]) s('wood', box(0.1, d + 0.03, e + 0.03, V(x + q * w, y, z))); }
    // access steps
    for (let i = 0; i < 6; i++) s('yellow', box(1.1, 0.05, 0.3, V(17.2, 0.35 + i * 0.34, -12.2 - i * 0.28))); for (const q of [0.55, -0.55]) s('yellow', bar(V(17.2 + q, 0.1, -12), V(17.2 + q, 2.1, -13.7), 0.035, 8), bar(V(17.2 + q, 1.1, -12), V(17.2 + q, 3.0, -13.7), 0.025, 8), bar(V(17.2 + q, 0, -13.7), V(17.2 + q, 3.0, -13.7), 0.035, 8), bar(V(17.2 + q, 0, -12), V(17.2 + q, 1.1, -12), 0.025, 8));
    // door tracks and folded doors
    for (const q of [1, -1]) { on('front', 'dark', box(0.3, 8.6, 0.9, V(q * (W - 0.2), 4.3, zF + 0.2))); for (let i = 0; i < 3; i++) on('front', 'lgrey', box(2.6, 8.3, 0.12, V(q * (W - 1.4), 4.15, zF + 0.1 + i * 0.28))); }
    for (const w of Object.keys(side)) { this.part[w].add(new THREE.Mesh(merge(side[w]), kit.solidMat)); H.add(this.part[w]); }
    const hard = mesh(merge(S), kit.solidMat, true); hard.castShadow = false;
    // banner
    const bn = canvas(1024, 256, (g) => { g.fillStyle = '#17504c'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#efe9d8'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 228); g.fillStyle = '#efe9d8'; g.font = '400 118px "Saira Stencil One",Impact,"Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POCKET PLANES', 560, 136, 800); g.fillStyle = '#f0662a'; g.beginPath(); g.moveTo(100, 62); g.lineTo(150, 188); g.lineTo(100, 156); g.lineTo(50, 188); g.fill(); });
    mesh(new THREE.PlaneGeometry(13, 3.25).translate(0, 6.1, zB + 0.08), std({ map: bn, roughness: 0.9 }));
    void range;
  }
}
