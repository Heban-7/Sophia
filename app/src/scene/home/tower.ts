import * as T from "three";
import { bookcases, skyPicture } from "../draw.ts";
import { NOISE } from "../heavens.ts";
import { ease, mix, type Stop } from "../place.ts";
import { drawn, stone } from "../stone.ts";
import type { Frame, Front } from "./front.ts";
import { Plate } from "./plate.ts";

/*
 * A round tower whose wall is all books. The way winds up along it, with a landing for every field, and ends under the
 * open eye of the dome: by day the morning sky, by night the stars and everything that is still to be read.
 */
const BAYS = 16, STEP = Math.PI / 4, RISE = 0.62, WALL = 6.5, RAIL = 3.45, STAND = 5.45, HIGH = 2.1, FOOT = 0.32, TIER = 3.55, STEPS = 8, EYE = 0.36;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** The height of the way: level at a landing, and eight steps to the next one. The rail goes up without steps. */
const level = (s: number) => { const k = Math.floor(s), q = clamp((s - k - 0.27) / 0.46); return Math.max(0, RISE * (k + Math.ceil(q * STEPS - 1e-6) / STEPS)); };
const slope = (s: number) => { const k = Math.floor(s); return Math.max(0, RISE * (k + ease(clamp((s - k - 0.22) / 0.56)))); };
/** A point of the way: so many fields along, so far from the middle, so high. */
const on = (s: number, r: number, y: number): [number, number, number] => [Math.sin(s * STEP) * r, y, -Math.cos(s * STEP) * r];
const put = (x: number, y: number, z: number, turn = 0) => new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);

const grain = (w: number, h: number, base: string, more?: (g: CanvasRenderingContext2D) => void) => drawn(w, h, (g) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 0.8; i++) { g.strokeStyle = Math.random() > 0.5 ? `rgba(255,190,120,${0.02 + Math.random() * 0.05})` : `rgba(10,3,0,${0.04 + Math.random() * 0.13})`; g.lineWidth = 0.5 + Math.random() * 1.6; const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.7, x + 3, h); g.stroke(); }
  more?.(g);
});
/** A sunken panel with a thin gold line in it. */
const panel = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => { g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, y, w, h); g.lineWidth = 2.5; g.strokeStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y); g.lineTo(x + w, y); g.stroke(); g.strokeStyle = "rgba(255,205,140,.28)"; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.stroke(); g.strokeStyle = "#b98a3c"; g.lineWidth = 1.6; g.strokeRect(x + 5, y + 5, w - 10, h - 10); };
/** The carpet of the way: crimson, with a gold border and a star flower on every landing. */
const weave = () => drawn(256, 512, (g) => {
  g.fillStyle = "#6a1423"; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() > 0.5 ? "rgba(255,120,110,.05)" : "rgba(20,0,4,.10)"; g.fillRect(Math.random() * 256, Math.random() * 512, 1.5, 3); }
  g.strokeStyle = "#cf9f4d"; for (const [x, w] of [[15, 5], [241, 5], [41, 2], [215, 2]]) { g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  g.fillStyle = "#cf9f4d"; for (let y = 0; y < 16; y++) for (const x of [28, 228]) { g.save(); g.translate(x, y * 32 + 16); g.rotate(Math.PI / 4); g.fillRect(-4.5, -4.5, 9, 9); g.restore(); }
  for (let y = 0; y < 2; y++) { g.save(); g.translate(128, y * 256 + 128); g.strokeStyle = "rgba(212,162,80,.8)"; g.lineWidth = 2; for (const q of [62, 44, 20]) { g.beginPath(); for (let a = 0; a <= 64; a++) { const e = (a / 64) * Math.PI * 2, r = q * (1 + 0.18 * Math.cos(e * 8)); g.lineTo(Math.cos(e) * r, Math.sin(e) * r * 1.4); } g.stroke(); } g.restore(); }
});

/** Every lamp on the wall in one stroke: a small flame, and the glow round it. */
const LAMPS = {
  vertexShader: "attribute vec4 at; uniform float time,size; varying vec2 q; varying float b; void main(){ q=position.xy; b=1.+.10*sin(time*9.+at.w*3.)*sin(time*5.7+at.w); vec4 m=viewMatrix*vec4(at.xyz,1.); m.xy+=position.xy*size; m.z+=.12; gl_Position=projectionMatrix*m; }",
  fragmentShader: "varying vec2 q; varying float b; uniform float power; void main(){ float r=length(q); vec2 f=(q-vec2(0.,.02))*vec2(15.,7.5); f.x*=1.+max(f.y,-.4)*.55; float core=exp(-dot(f,f)*1.6); vec3 c=vec3(1.,.62,.26)*(exp(-r*r*7.)*.34+exp(-r*r*46.)*.5)*b+vec3(1.,.90,.62)*core*1.5; gl_FragColor=vec4(c*power*smoothstep(1.,.6,r),1.); }",
};
interface One { stop: Stop; plate: Plate; aura: T.Sprite; x: number; y: number; z: number; near: number }

export class Tower implements Front {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(57, 0.5, 0.1, 90);
  private who: One[] = []; private hall = new T.Group(); private built = 0; private day = false;
  private air = new T.HemisphereLight(0xffffff, 0xffffff, 1); private lamp = new T.PointLight(0xffb566, 20, 12, 1.3); private sun = new T.PointLight(0xfff0d0, 100, 60, 1.25);
  private shelves = new T.MeshStandardMaterial({ roughness: 0.62, bumpScale: 4, visible: false }); private glow = { value: 1 };
  private lamps?: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>; private shaft?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private motes?: T.Points<T.BufferGeometry, T.ShaderMaterial>; private out: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private haze = drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,226,176,1)"); r.addColorStop(0.18, "rgba(255,206,140,.55)"); r.addColorStop(0.5, "rgba(255,180,100,.16)"); r.addColorStop(1, "rgba(255,170,90,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
    this.out = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthWrite: false, fog: false, side: T.DoubleSide, uniforms: { map: { value: null }, day: { value: 0 }, time: { value: 0 }, has: { value: 0 } }, vertexShader: "varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `precision highp float; varying vec2 q; uniform sampler2D map; uniform float day,time,has; ${NOISE} void main(){ vec2 h=q*4.4+vec2(time*.03,time*.012); float cl=noise(h)*.55+noise(h*2.1+7.)*.28+noise(h*4.3+3.)*.17; vec3 s=mix(vec3(.46,.63,.82),vec3(.70,.80,.90),length(q)); s=mix(s,vec3(1.,.97,.91),smoothstep(.46,.74,cl)*.92); s+=vec3(1.,.86,.60)*exp(-length(q-vec2(.16,.10))*4.2)*.5; vec3 n=vec3(.016,.028,.085)+texture2D(map,vec2(.5,.62)+q*vec2(.42,.42)).rgb*1.5*has; gl_FragColor=vec4(mix(n,s,day),1.); }` }));
    this.out.rotation.x = Math.PI / 2; this.out.renderOrder = -5;
    // The lamps stand at the edges of every bookcase, two thirds up, and light the books on both sides of them.
    this.shelves.onBeforeCompile = (s) => {
      s.uniforms.glow = this.glow;
      s.fragmentShader = "uniform float glow;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "vec2 at=vec2(fract(vMapUv.x*4.),vMapUv.y); vec2 l=vec2(min(at.x,1.-at.x)*2.55,(at.y-.66)*3.55); float g=exp(-dot(l,l)*1.35)*1.15+exp(-dot(l,l)*.34)*.42; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*g*glow;");
    };
    this.scene.add(this.hall, this.air, this.lamp, this.sun, this.out);
    void bookcases().then(({ map, relief }) => { this.shelves.map = map; this.shelves.bumpMap = relief; this.shelves.visible = this.shelves.needsUpdate = true; changed(); }, () => {});
    void skyPicture("nebula").then((t) => { this.out.material.uniforms.map.value = t; this.out.material.uniforms.has.value = 1; changed(); }, () => {});
  }

  private build(n: number): void {
    this.built = n; this.hall.clear();
    const tiers = Math.ceil((RISE * (n - 1) + 6.6) / TIER), H = tiers * TIER, both = T.DoubleSide, turn = (Math.PI * 2) / BAYS, wide = 2 * WALL * Math.tan(turn / 2);
    const std = (map: T.Texture | null, roughness: number, more: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ map, roughness, ...more });
    const oak = std(grain(128, 256, "#57321c"), 0.5), walnut = std(grain(256, 256, "#3f2213"), 0.42), gold = new T.MeshStandardMaterial({ color: 0xc99a4a, roughness: 0.32, metalness: 0.7, emissive: 0x3a2408 });
    const add = (g: T.BufferGeometry, m: T.Material, y = 0) => { const o = new T.Mesh(g, m); o.position.y = y; this.hall.add(o); return o; };
    const many = (g: T.BufferGeometry, m: T.Material, at: T.Matrix4[]) => { const o = new T.InstancedMesh(g, m, at.length); at.forEach((x, i) => o.setMatrixAt(i, x)); o.frustumCulled = false; this.hall.add(o); };

    // The wall: bookcases all round, one storey above the other. The picture holds four of them side by side.
    for (let v = 0; v < 4; v++) {
      const g = new T.PlaneGeometry(wide, TIER), uv = g.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setX(i, (v + 0.004 + uv.getX(i) * 0.992) / 4);
      const at: T.Matrix4[] = []; for (let i = 0; i < BAYS; i++) for (let j = 0; j < tiers; j++) if ((i * 3 + j * 2 + (i >> 2)) % 4 === v) { const a = i * turn; at.push(put(Math.sin(a) * WALL, (j + 0.5) * TIER, -Math.cos(a) * WALL, -a)); }
      if (at.length) many(g, this.shelves, at);
    }
    // Posts between them, with a brass lamp on each, storey by storey. So every statue stands between two lamps.
    const post: T.Matrix4[] = [], cap: T.Matrix4[] = [], arm: T.Matrix4[] = [], lit: number[] = [];
    for (let i = 0; i < BAYS; i++) { const a = (i + 0.5) * turn, r = WALL / Math.cos(turn / 2) - 0.12; post.push(put(Math.sin(a) * r, H / 2, -Math.cos(a) * r, -a)); for (let j = 0; j < tiers; j++) { const y = (j + 0.66) * TIER; cap.push(put(Math.sin(a) * (r - 0.04), (j + 1) * TIER - 0.16, -Math.cos(a) * (r - 0.04), -a)); arm.push(put(Math.sin(a) * (r - 0.30), y - 0.13, -Math.cos(a) * (r - 0.30), -a)); lit.push(Math.sin(a) * (r - 0.30), y + 0.07, -Math.cos(a) * (r - 0.30), i * 1.7 + j * 2.9); } }
    many(new T.BoxGeometry(0.30, H, 0.30), oak, post); many(new T.BoxGeometry(0.035, H, 0.32), gold, post); many(new T.BoxGeometry(0.44, 0.16, 0.42), oak, cap);
    many(new T.LatheGeometry([[0, -0.16], [0.02, -0.15], [0.028, -0.05], [0.075, 0.02], [0.085, 0.05], [0.05, 0.05]].map(([x, y]) => new T.Vector2(x, y)), 14), gold, arm);
    for (let j = 1; j <= tiers; j++) for (const [y, h, d, m] of [[0, 0.17, 0.10, oak], [0.10, 0.03, 0.14, gold], [-0.10, 0.03, 0.12, gold]] as const) { const o = m.clone(); o.side = both; add(new T.CylinderGeometry(WALL - d, WALL - d, h, 64, 1, true), o, j * TIER + y); }
    const lampG = new T.InstancedBufferGeometry(); lampG.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); lampG.setIndex([0, 1, 2, 1, 3, 2]); lampG.setAttribute("at", new T.InstancedBufferAttribute(new Float32Array(lit), 4)); lampG.instanceCount = lit.length / 4;
    this.lamps = new T.Mesh(lampG, new T.ShaderMaterial({ ...LAMPS, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 1.05 }, power: { value: 1 } } })); this.lamps.frustumCulled = false; this.lamps.renderOrder = 34; this.hall.add(this.lamps);

    // The way: steps of dark wood, carpet over them, brass rods that hold it, and panels underneath
    const from = -1.1, to = n + 0.3, M = 40, N = Math.round((to - from) * M), ribbon = () => ({ p: [] as number[], u: [] as number[], x: [] as number[] }), tread = ribbon(), under = ribbon(), rug = ribbon(), rods: T.Matrix4[] = [];
    const quad = (o: ReturnType<typeof ribbon>, a: [number, number, number][], u: number[]) => { const b = o.p.length / 3; for (const q of a) o.p.push(...q); o.u.push(...u); o.x.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
    const solid = (o: ReturnType<typeof ribbon>, m: T.Material) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(o.p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(o.u, 2)); g.setIndex(o.x); g.computeVertexNormals(); return add(g, m); };
    for (let i = 0; i < N; i++) {
      const s = from + ((to - from) * i) / N, e = from + ((to - from) * (i + 1)) / N, y = level(s + 1e-4), y2 = level(e + 1e-4), l = s * 1.7, l2 = e * 1.7, low = Math.max(0, slope(s) - 0.30), low2 = Math.max(0, slope(e) - 0.30);
      if (y <= 0 && s < 0.2) { quad(rug, [on(s, RAIL + 0.24, 0.02), on(s, RAIL + 1.50, 0.02), on(e, RAIL + 0.24, 0.02), on(e, RAIL + 1.50, 0.02)], [0, l, 1, l, 0, l2, 1, l2]); continue; }
      quad(tread, [on(s, RAIL, y), on(s, WALL, y), on(e, RAIL, y), on(e, WALL, y)], [0, l, 1.2, l, 0, l2, 1.2, l2]);
      quad(tread, [on(s, RAIL, low), on(s, RAIL, y), on(e, RAIL, low2), on(e, RAIL, y)], [0, l, 0.2, l, 0, l2, 0.2, l2]);
      quad(under, [on(s, RAIL, low), on(s, WALL, low), on(e, RAIL, low2), on(e, WALL, low2)], [s * 5, 0, s * 5, 1, e * 5, 0, e * 5, 1]);
      quad(rug, [on(s, RAIL + 0.24, y + 0.018), on(s, RAIL + 1.50, y + 0.018), on(e, RAIL + 0.24, y + 0.018), on(e, RAIL + 1.50, y + 0.018)], [0, l, 1, l, 0, l2, 1, l2]);
      if (y2 > y) { quad(tread, [on(e, RAIL, y), on(e, WALL, y), on(e, RAIL, y2), on(e, WALL, y2)], [0, 0, 1.2, 0, 0, 0.08, 1.2, 0.08]); const q = e - 0.004; quad(rug, [on(q, RAIL + 0.24, y), on(q, RAIL + 1.50, y), on(q, RAIL + 0.24, y2 + 0.018), on(q, RAIL + 1.50, y2 + 0.018)], [0, l2 - 0.03, 1, l2 - 0.03, 0, l2, 1, l2]); const [x, , z] = on(q - 0.012, RAIL + 0.87, 0); rods.push(put(x, y + 0.035, z, -q * STEP)); }
    }
    solid(tread, std(walnut.map, 0.42, { side: both })); const boards = grain(128, 256, "#4a2917", (g) => panel(g, 12, 12, 104, 232)); boards.wrapS = T.RepeatWrapping; solid(under, std(boards, 0.6, { side: both }));
    const cloth = weave(); cloth.wrapT = T.RepeatWrapping; cloth.anisotropy = 8; solid(rug, std(cloth, 0.95, { side: both }));
    walnut.map!.wrapS = walnut.map!.wrapT = T.RepeatWrapping; many(new T.CylinderGeometry(0.014, 0.014, 1.36, 6).rotateZ(Math.PI / 2), gold, rods);
    // The rail
    const line = (up: number, r = RAIL + 0.07) => { const p: T.Vector3[] = []; for (let s = 0.28; s <= to; s += 0.1) p.push(new T.Vector3(...on(s, r, slope(s) + up))); return new T.CatmullRomCurve3(p); };
    add(new T.TubeGeometry(line(0.86), n * 20, 0.046, 8), oak); add(new T.TubeGeometry(line(0.915), n * 20, 0.016, 5), gold); add(new T.TubeGeometry(line(-0.03, RAIL), n * 20, 0.028, 5), gold); add(new T.TubeGeometry(line(-0.29, RAIL), n * 20, 0.02, 5), gold);
    const bars: T.Matrix4[] = []; for (let s = 0.28; s < to; s += 0.058) bars.push(put(...on(s, RAIL + 0.07, slope(s) + 0.42))); many(new T.CylinderGeometry(0.016, 0.026, 0.86, 6), gold, bars);

    // The floor of the long library, laid in a circle, with a round carpet in the middle
    const floor = drawn(1024, 1024, (g) => { const pat = (k: Parameters<typeof stone>[0]) => g.createPattern(stone(k).image as HTMLCanvasElement, "repeat")!; for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { g.fillStyle = pat((x + y) % 2 ? "carrara" : "verde"); g.fillRect(x * 73.2, y * 73.2, 73.2, 73.2); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1.5; g.strokeRect(x * 73.2, y * 73.2, 73.2, 73.2); } g.fillStyle = "rgba(60,34,16,.26)"; g.fillRect(0, 0, 1024, 1024);
      const ring = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(512, 512, r, 0, 7); g.fill(); }; ring(222, "#b98a3c"); ring(216, "#4a0f1a"); ring(196, "#cf9f4d"); ring(192, "#6a1423"); g.strokeStyle = "rgba(212,162,80,.85)"; g.lineWidth = 3; for (const q of [158, 120, 62]) { g.beginPath(); for (let a = 0; a <= 160; a++) { const e = (a / 160) * Math.PI * 2, r = q * (1 + 0.14 * Math.cos(e * 11)); g.lineTo(512 + Math.cos(e) * r, 512 + Math.sin(e) * r); } g.stroke(); } });
    add(new T.CircleGeometry(WALL + 0.1, 64).rotateX(-Math.PI / 2), std(floor, 0.3));
    // The dome, and its eye
    const coffers = grain(512, 256, "#5e3820", (g) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 16; i++) panel(g, i * 32 + 3, r * 64 + 5, 26, 54); });
    add(new T.SphereGeometry(WALL + 0.05, 48, 16, 0, Math.PI * 2, EYE, Math.PI / 2 - EYE), std(coffers, 0.7, { side: T.BackSide }), H); add(new T.TorusGeometry(WALL * Math.sin(EYE), 0.11, 8, 48).rotateX(Math.PI / 2), gold, H + WALL * Math.cos(EYE));
    this.out.position.y = H + WALL + 5; this.out.scale.setScalar(8); this.sun.position.set(0, H + 3, 0);
    // Light from above, with dust in it
    this.shaft = new T.Mesh(new T.CylinderGeometry(WALL * Math.sin(EYE) * 0.94, 3, H + WALL, 40, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: both, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: 0.2 } }, vertexShader: "varying vec3 n,v; varying vec2 u; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); u=uv; gl_Position=projectionMatrix*p; }", fragmentShader: "uniform float time,power; varying vec3 n,v; varying vec2 u; void main(){ float e=pow(abs(dot(n,v)),1.8); float s=.74+.26*sin(u.x*62.8+time*.12)*sin(u.x*131.9-time*.08); gl_FragColor=vec4(vec3(1.,.88,.64)*power*e*s*smoothstep(0.,.25,u.y)*(.35+.65*u.y),1.); }" })); this.shaft.position.y = (H + WALL) / 2; this.shaft.renderOrder = 41; this.hall.add(this.shaft);
    const c = 200, mp = new Float32Array(c * 3), mq = new Float32Array(c); for (let i = 0; i < c; i++) { const r = Math.sqrt(Math.random()) * 3.3, a = Math.random() * 7; mp.set([Math.cos(a) * r, Math.random() * H, Math.sin(a) * r], i * 3); mq[i] = Math.random(); }
    const mg = new T.BufferGeometry(); mg.setAttribute("position", new T.BufferAttribute(mp, 3)); mg.setAttribute("q", new T.BufferAttribute(mq, 1)); this.motes = new T.Points(mg, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 2 }, tall: { value: H } }, vertexShader: "attribute float q; uniform float time,size,tall; varying float o; void main(){ vec3 p=position; p.y=mod(p.y-time*.05*(.4+q),tall); p.x+=.2*sin(time*.2+q*40.); o=.5+.5*sin(time*(.3+q)+q*50.); vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=size*(1.+q*2.)*6./max(.6,-m.z); gl_Position=projectionMatrix*m; }", fragmentShader: "varying float o; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.88,.64)*o*.7*smoothstep(.5,.1,d),1.); }" })); this.motes.frustumCulled = false; this.motes.renderOrder = 43; this.hall.add(this.motes);
  }

  set(stops: Stop[], day: boolean): void {
    this.day = day; const n = stops.length;
    if (this.built !== n || this.who.some((w, i) => w.stop.figure !== stops[i].figure || w.stop.numeral !== stops[i].numeral)) {
      this.build(n); for (const w of this.who) this.scene.remove(w.plate.mesh, w.aura);
      const green = new T.MeshStandardMaterial({ map: stone("verde", 0.8), roughness: 0.3 }), gold = new T.MeshStandardMaterial({ color: 0xc99a4a, roughness: 0.32, metalness: 0.7, emissive: 0x3a2408 });
      const dark = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.8, map: drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 10, 64, 64, 64); r.addColorStop(0, "rgba(0,0,0,.85)"); r.addColorStop(0.55, "rgba(0,0,0,.42)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }) });
      this.who = stops.map((stop, i): One => {
        const [x, y, z] = on(i, STAND, RISE * i), a = i * STEP, plate = new Plate(stop.figure, 20, this.changed), aura = new T.Sprite(new T.SpriteMaterial({ map: this.haze, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
        plate.mesh.position.set(x, y + FOOT, z); aura.position.set(x * 1.05, y + FOOT + 1.2, z * 1.05); aura.scale.set(3, 3.6, 1); aura.renderOrder = 19;
        const add = (g: T.BufferGeometry, m: T.Material, up: number) => { const o = new T.Mesh(g, m); o.position.set(x, y + up, z); this.hall.add(o); return o; };
        add(new T.CylinderGeometry(0.55, 0.61, FOOT, 36), green, FOOT / 2); add(new T.CylinderGeometry(0.575, 0.575, 0.028, 36), gold, FOOT - 0.04); add(new T.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), dark, 0.026);
        const sign = add(new T.PlaneGeometry(0.32, 0.17), new T.MeshStandardMaterial({ roughness: 0.4, emissive: 0x2a1a08, map: drawn(160, 86, (g) => { g.fillStyle = "#c99a4a"; g.fillRect(0, 0, 160, 86); g.fillStyle = "#3a2410"; g.fillRect(5, 5, 150, 76); g.font = "50px Marcellus, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f6d28a"; g.fillText(stop.numeral, 80, 46); }) }), FOOT / 2); sign.position.x -= Math.sin(a) * 0.625; sign.position.z += Math.cos(a) * 0.625; sign.rotation.y = -a;
        this.scene.add(plate.mesh, aura);
        return { stop, plate, aura, x, y, z, near: 0 };
      });
    } else this.who.forEach((w, i) => { w.stop = stops[i]; });
    this.scene.fog = new T.Fog(day ? 0xa97a49 : 0x25110a, 9, day ? 46 : 34);
    this.air.color.set(day ? 0xffe6c4 : 0xc79a72); this.air.groundColor.set(day ? 0x946440 : 0x4a2816); this.air.intensity = day ? 1.35 : 0.72; this.sun.color.set(day ? 0xfff0d0 : 0xb8c6ff); this.sun.intensity = day ? 95 : 26; this.glow.value = day ? 1.0 : 1.7;
    this.out.material.uniforms.day.value = day ? 1 : 0;
  }
  resize(): void { /* It is as round as it is, and the camera sees what it sees. */ }

  frame(f: Frame): boolean {
    const n = this.who.length;
    if (!n || !this.lamps || !this.shaft || !this.motes) return false;
    // You go up in the middle of the tower and face whoever stands on the landing. It begins with a wider view, and ends looking up.
    const s = clamp(f.at, 0, n - 1), k = Math.floor(s), q = k + mix(s - k, ease(s - k), 0.6), start = ease(clamp(-f.at / 0.9)), out = ease(clamp((f.at - (n - 1)) / 1.02)), a = q * STEP, y = slope(q);
    const eye = new T.Vector3(-Math.sin(a) * 2, y + 1.92, Math.cos(a) * 2), aim = new T.Vector3(Math.sin(a) * STAND, y + 1.12, -Math.cos(a) * STAND), c = 0.39;
    eye.lerp(new T.Vector3(-Math.sin(c) * 2.95, 3.2, Math.cos(c) * 2.95), start); aim.lerp(new T.Vector3(Math.sin(c) * 5, 2.0, -Math.cos(c) * 5), start);
    eye.lerp(new T.Vector3(-Math.sin(a) * 2.7, y + 1.7, Math.cos(a) * 2.7), out); aim.lerp(new T.Vector3(Math.sin(a) * 1.5, y + 8.6, -Math.cos(a) * 1.5), out);
    this.camera.position.copy(eye); this.camera.position.x += 0.04 * Math.sin(f.t * 0.23); this.camera.fov = mix(mix(57, 74, start), 66, out); this.camera.lookAt(aim); this.camera.updateMatrixWorld();

    const burn = 1 + 0.05 * Math.sin(f.t * 8.3) * Math.sin(f.t * 5.1), here = this.who[Math.round(s)];
    this.lamp.position.set(here.x * 0.72, here.y + 2.9, here.z * 0.72); this.lamp.intensity = (this.day ? 8 : 13) * burn;
    const l = this.lamps.material.uniforms, h = this.shaft.material.uniforms, m = this.motes.material.uniforms; l.time.value = h.time.value = m.time.value = this.out.material.uniforms.time.value = f.t; l.power.value = this.day ? 0.85 : 1.1; h.power.value = (this.day ? 0.20 : 0.12) * (1 - out * 0.75); m.size.value = f.pixels;

    let fading = false; const fog = this.scene.fog as T.Fog, up = new T.Vector3();
    this.who.forEach((w, i) => {
      const near = clamp(1 - Math.abs(i - f.at)), away = this.camera.position.distanceTo(up.set(w.x, w.y + 1, w.z));
      if (Math.abs(i - f.at) < 2.2 || i < 2 || (start > 0 && i > 6)) w.plate.fetch();
      const haze = clamp((away - fog.near) / (fog.far - fog.near)) * 0.8, base = (this.day ? 0.82 : 0.60) + 0.08 * w.stop.light;
      if (w.plate.set({ dt: f.dt, height: HIGH, yaw: Math.atan2(this.camera.position.x - w.x, this.camera.position.z - w.z), lamp: up.set(w.x * 0.74, w.y + 3, w.z * 0.74), power: (this.day ? 0.8 : 1.45) * burn, base, haze, air: fog.color, show: ease(clamp((away - 1.5) / 1.5)) })) fading = true;
      (w.aura.material as T.SpriteMaterial).opacity = ((this.day ? 0.12 : 0.2) + 0.1 * near + 0.14 * w.stop.light + (w.stop.figure ? 0 : 0.4)) * (1 - haze);
    });
    return fading;
  }
}
