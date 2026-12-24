import * as T from "three";
import { skyPicture, statue } from "../draw.ts";
import { QUAD, RING, WHEEL } from "../heavens.ts";
import { ease, type Stop } from "../place.ts";
import { Deep, Orb, sparks } from "./deep.ts";
import type { Frame, Front } from "./front.ts";

/*
 * One human being, made of stars, inside the golden wheel. Every field is a pose of it: the same stars take the shape
 * of the scout, the thinker, the shepherd. What you have read turns them to gold, from the feet up.
 */
const N = 19_000, TALL = 2.42, MIDDLE = -0.10, RIM = 1.24;
const FOV = 36, HALF = Math.tan((FOV / 2) * (Math.PI / 180));

/** Reads a statue as stars: many where the marble is bright or has an edge, few where it is in shadow. */
function read(img: CanvasImageSource & { width: number; height: number }): Float32Array {
  const h = 220, w = Math.round((img.width / img.height) * h), c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h), solid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { solid[i] = d[i * 4 + 3] / 255; lum[i] = (Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255) * solid[i]; }
  // How round it is: the further from its edge, the nearer to you
  const soft = solid.slice(), pass = (step: number, count: number, lines: number, next: number) => { const R = 9, row = new Float32Array(count); for (let l = 0; l < lines; l++) { let sum = 0; const o = l * next; for (let i = -R; i < count; i++) { if (i + R < count) sum += soft[o + (i + R) * step]; if (i - R - 1 >= 0) sum -= soft[o + (i - R - 1) * step]; if (i >= 0) row[i] = sum / (2 * R + 1); } for (let i = 0; i < count; i++) soft[o + i * step] = row[i]; } };
  for (let k = 0; k < 2; k++) { pass(1, w, h, w); pass(w, h, w, 1); }
  const weight = new Float32Array(w * h); let all = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (solid[i] < 0.35) continue; const edge = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + w] - lum[i - w]); weight[i] = 0.03 + 1.3 * lum[i] ** 2.8 + 0.8 * Math.min(0.7, edge); all += weight[i]; }
  const out = new Float32Array(N * 4); let sum = 0, k = 0;
  for (let i = 0; i < w * h && k < N; i++) {
    sum += weight[i];
    while (k < N && sum >= ((k + 0.5) / N) * all) { const x = (i % w) + Math.random() - 0.5, y = Math.floor(i / w) + Math.random() - 0.5; out.set([((x / w - 0.5) * w * TALL) / h, (0.5 - y / h) * TALL, Math.max(0, soft[i] - 0.3) * 0.62 - 0.2 + lum[i] * 0.06, 0.28 + 0.72 * lum[i]], k * 4); k++; }
  }
  return out;
}
/** For a field without a figure: a ball of stars that has not become anyone yet. */
function nobody(): Float32Array { const out = new Float32Array(N * 4); for (let k = 0; k < N; k++) { const y = 1 - (2 * (k + 0.5)) / N, r = Math.sqrt(1 - y * y), a = k * 2.399963; out.set([Math.cos(a) * r * 0.72, y * 0.72, Math.sin(a) * r * 0.72, 0.3 + 0.5 * Math.random()], k * 4); } return out; }

const STARS = {
  vertexShader: `attribute vec4 b; attribute vec2 s; uniform float m,time,size,since,on,turn,litA,litB; uniform vec2 finger; varying vec3 c; varying float v;
void main(){ float k=clamp((m-s.x*.38)/.62,0.,1.); k=k*k*(3.-2.*k); vec3 p=mix(position.xyz,b.xyz,k); float br=mix(bright,b.w,k);
float fly=4.*k*(1.-k), an=s.y*6.2832+time*.35; p+=fly*vec3(cos(an)*(.16+.42*s.x),sin(an*1.7+s.x*9.)*.20,sin(an)*.55);
p+=.006*vec3(sin(time*.9+s.x*40.),cos(time*.7+s.y*50.),0.);
float ct=cos(turn), st=sin(turn); p=vec3(p.x*ct+p.z*st,p.y,p.z*ct-p.x*st);
// They come from the rim of the wheel when the page opens.
float g=clamp((since-.15-s.x*1.1)/1.7,0.,1.); g=1.-pow(1.-g,3.); float a0=s.y*6.2832+(1.-g)*1.6; p=mix(vec3(cos(a0)*(1.35+.5*s.x),sin(a0)*(1.35+.5*s.x)+${(-MIDDLE).toFixed(2)},.3),p,g);
// Under the finger they swirl aside.
vec2 d=p.xy-finger; float r=length(d)+.001, e=on*exp(-r*r*8.5); p.xy+=(d/r*.20+vec2(-d.y,d.x)/r*.20*sin(time*2.+s.x*3.))*e; p.z+=e*.4*(s.x-.2);
float lit=mix(litA,litB,k), h=(p.y+${(TALL / 2).toFixed(3)})/${TALL.toFixed(3)}; float gold=smoothstep(.05,-.05,h-lit*1.06+(s.y-.5)*.09)*step(.001,lit);
vec3 cold=mix(vec3(.50,.68,1.),vec3(.98,.95,.92),s.x*.85), warm=mix(vec3(1.,.62,.22),vec3(1.,.86,.52),s.x); c=mix(cold,warm,gold); float tw=.80+.20*sin(time*(1.2+s.x*2.4)+s.y*60.);
v=(.07+.86*pow(br,2.8))*tw*(1.+.35*gold)*(1.+e*1.2)*(.55+.45*g)*(1.+fly*.4); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=size*(1.1+1.35*br+3.2*pow(s.x,16.)+3.*pow(s.y,24.))*8.4/-q.z; }`,
  fragmentShader: "precision mediump float; varying vec3 c; varying float v; void main(){ float r=length(gl_PointCoord*2.-1.); if(r>1.) discard; float a=exp(-r*r*3.4); gl_FragColor=vec4((c+vec3(.16)*exp(-r*r*16.))*a*v,1.); }",
};

export class Human implements Front {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(FOV, 0.5, 0.1, 40);
  readonly swipe = 1.15; readonly spring: [number, number] = [9, 5.6];
  private stops: Stop[] = []; private shapes: (Float32Array | undefined)[] = []; private maps: (T.Texture | undefined)[] = []; private wides: number[] = []; private loading = 0;
  private stars: T.Points<T.BufferGeometry, T.ShaderMaterial>; private wheel: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private veils: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[]; private orbs: Orb[] = []; private deep: Deep; private near = sparks();
  private from = -1; private to = -1; private shown = 0; private shift = 0; private grain = 1; private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed; this.deep = new Deep(changed);
    const g = new T.BufferGeometry(), s = new Float32Array(N * 2); for (let i = 0; i < N * 2; i++) s[i] = Math.random();
    g.setAttribute("position", new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Float32Array(N * 4), 4), 3, 0));
    g.setAttribute("bright", new T.InterleavedBufferAttribute((g.getAttribute("position") as unknown as T.InterleavedBufferAttribute).data as T.InterleavedBuffer, 1, 3));
    g.setAttribute("b", new T.BufferAttribute(new Float32Array(N * 4), 4).setUsage(T.DynamicDrawUsage)); g.setAttribute("s", new T.BufferAttribute(s, 2));
    this.stars = new T.Points(g, new T.ShaderMaterial({ vertexShader: "attribute float bright; " + STARS.vertexShader, fragmentShader: STARS.fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { m: { value: 0 }, time: { value: 0 }, size: { value: 1 }, since: { value: 0 }, on: { value: 0 }, turn: { value: 0 }, litA: { value: 0 }, litB: { value: 0 }, finger: { value: new T.Vector2() } } }));
    this.stars.frustumCulled = false; this.stars.renderOrder = 10; this.stars.visible = false;
    this.wheel = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: QUAD, fragmentShader: RING, uniforms: { map: { value: null }, mid: { value: new T.Vector2(...WHEEL.disc) }, inner: { value: WHEEL.inner }, outer: { value: WHEEL.outer }, time: { value: 0 }, show: { value: 0 }, turn: { value: 0 } } }));
    this.wheel.renderOrder = 1;
    // Behind the stars it is a little darker, so the wheel does not shine through a body.
    this.veils = [0, 1].map(() => { const v = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: null }, show: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; uniform sampler2D map; uniform float show; void main(){ vec2 v=(u-.5)*1.12+.5; float a=texture2D(map,clamp(v,0.,1.),4.).a*smoothstep(0.,.08,u.x)*smoothstep(1.,.92,u.x)*smoothstep(0.,.05,u.y)*smoothstep(1.,.95,u.y); gl_FragColor=vec4(.012,.020,.065,a*show*.86); }" })); v.renderOrder = 6; this.scene.add(v); return v; });
    this.scene.add(this.deep.mesh, this.near, this.wheel, this.stars);
    void skyPicture("zodiac", true).then((t) => { this.wheel.material.uniforms.map.value = t; this.shown = 0.001; changed(); }, () => {});
  }

  set(stops: Stop[]): void {
    const same = this.stops.length === stops.length && this.stops.every((s, i) => s.figure === stops[i].figure);
    this.stops = stops;
    if (same) return;
    for (const o of this.orbs) this.scene.remove(o.mesh);
    this.orbs = stops.map((s) => { const o = new Orb(s.figure, 4, this.changed); this.scene.add(o.mesh); return o; });
    this.shapes = stops.map(() => undefined); this.maps = stops.map(() => undefined); this.wides = stops.map(() => 0.7); this.from = this.to = -1;
    // One figure after the other, with pauses, so that nothing stutters.
    const turn = ++this.loading, next = (i: number) => { if (turn !== this.loading || i >= stops.length) return; this.fetch(i).finally(() => setTimeout(() => next(i + 1), 160)); };
    next(0);
  }
  private asked = new Map<string, Promise<void>>();
  private fetch(i: number): Promise<void> {
    const figure = this.stops[i]?.figure;
    if (this.shapes[i]) return Promise.resolve();
    if (!figure) { this.shapes[i] = nobody(); return Promise.resolve(); }
    let p = this.asked.get(figure);
    if (!p) { p = statue(figure).then((m) => { const k = this.stops.findIndex((s) => s.figure === figure); if (k < 0) return; this.shapes[k] = read(m.map.image as HTMLImageElement); this.maps[k] = m.map; this.wides[k] = m.wide; this.changed(); }, () => {}).finally(() => this.asked.delete(figure)); this.asked.set(figure, p); }
    return p;
  }
  resize(w: number, h: number): void {
    const a = w / h, far = Math.max(1.27 / (HALF * a), 2.02 / HALF);
    this.camera.position.z = far; this.shift = far * HALF * 0.03; this.grain = Math.max(0.6, Math.min(1.5, (h * this.camera.zoom) / 780));
  }
  frame(f: Frame): boolean {
    const n = this.stops.length;
    if (!n) return false;
    const wrap = (i: number) => ((i % n) + n) % n, base = Math.floor(f.pos + 1e-4), a = wrap(base), b = wrap(base + 1);
    void this.fetch(a); if (f.pos - base > 0.01 || f.next > 0.5) void this.fetch(b);
    if (this.shown) this.shown = Math.min(1, this.shown + f.dt * 0.9);
    const show = ease(this.shown), A = this.shapes[a], B = this.shapes[b];
    if (A && this.from !== a) { const at = this.stars.geometry.getAttribute("position") as T.InterleavedBufferAttribute, buf = at.data as T.InterleavedBuffer; (buf.array as Float32Array).set(A); buf.needsUpdate = true; this.from = a; this.stars.visible = true; }
    if (B && this.to !== b) { const at = this.stars.geometry.getAttribute("b") as T.BufferAttribute; (at.array as Float32Array).set(B); at.needsUpdate = true; this.to = b; }
    this.camera.position.x = 0.05 * Math.sin(f.t * 0.21); this.camera.position.y = this.shift; this.camera.lookAt(0, this.shift, 0);
    const m = this.to === b && this.from === a ? Math.min(1, Math.max(0, f.pos - base)) : 0, half = (this.camera.position.z * HALF) / this.camera.zoom, aspect = this.camera.aspect;
    const u = this.stars.material.uniforms; u.m.value = m; u.time.value = f.t; u.size.value = f.pixels * this.grain * 0.94; u.since.value = f.since; u.on.value = f.on; u.turn.value = 0.24 * Math.sin(f.t * 0.31) + f.x * 0.22 * f.on; u.litA.value = this.stops[a].light; u.litB.value = this.stops[b].light;
    (u.finger.value as T.Vector2).set(f.x * half * aspect, f.y * half + this.shift - MIDDLE); this.stars.position.y = MIDDLE;
    [a, b].forEach((i, k) => { const v = this.veils[k], t = this.maps[i], part = k ? m : 1 - m; v.visible = Boolean(t) && part > 0.01; if (!t) return; v.material.uniforms.map.value = t; v.material.uniforms.show.value = ease(Math.max(0, part * 1.6 - 0.6)) * Math.min(1, Math.max(0, (f.since - 1.2) / 1.2)); v.scale.set(TALL * this.wides[i] * 1.12, TALL * 1.12, 1); v.position.set(0, MIDDLE, -0.1); });

    const step = (Math.PI * 2) / n, w = this.wheel.material.uniforms; w.time.value = f.t; w.show.value = show * 0.80; w.turn.value = -f.pos * step - f.t * 0.006;
    this.wheel.scale.setScalar(RIM * 1.2 * (0.94 + 0.06 * show)); this.wheel.position.y = MIDDLE + 0.06;
    // The planets ride on the wheel. The one whose turn it is stands at the top, like a star over the head.
    let fading = this.deep.frame(f.t, f.dt, aspect, Math.sin(f.pos * step) * 0.07, 0.02 * Math.cos(f.pos * step), 0.85) || (this.shown > 0 && this.shown < 1);
    this.orbs.forEach((o, i) => { let off = i - f.pos; off -= Math.round(off / n) * n; const k = ease(Math.max(0, 1 - Math.abs(off))), q = Math.PI / 2 - off * step; o.mesh.position.set(Math.cos(q) * RIM, Math.sin(q) * RIM + MIDDLE + 0.06, 0.02); if (o.set({ dt: f.dt, time: f.t, size: 0.062 + 0.068 * k, near: k, lit: this.stops[i].light, show })) fading = true; });
    const s = this.near.material.uniforms; s.time.value = f.t; s.at.value = f.pos; s.size.value = f.pixels;
    return fading || f.since < 3.4 || this.from !== a;
  }
  at(x: number, y: number): number {
    const p = new T.Vector3(); let best = -1, near = 0.16;
    this.orbs.forEach((o, i) => { p.copy(o.mesh.position).project(this.camera); const d = Math.hypot((p.x - x) * this.camera.aspect, p.y - y); if (d < near * this.camera.aspect) { near = d / this.camera.aspect; best = i; } });
    return best >= 0 ? best : Math.abs(x) < 0.75 && y > -0.5 && y < 0.55 ? Math.max(0, this.from) : -1;
  }
}
