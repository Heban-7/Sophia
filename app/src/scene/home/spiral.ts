import * as T from "three";
import { ease, mix, type Stop } from "../place.ts";
import { Deep, Orb, sparks } from "./deep.ts";
import type { Frame, Front } from "./front.ts";

/*
 * A galaxy of questions. The fields lie along one arm, from the middle outwards, and light runs from each to the next.
 * Past the last one the arm goes on into the dark: a starting point, not a boundary.
 */
const FOV = 50, STARS = 15_000, WIND = 3.05, CORE = 0.42, SPREAD = 1.95;
const turnAt = (r: number) => Math.log(r / CORE) * WIND;

export class Spiral implements Front {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(FOV, 0.5, 0.05, 60);
  readonly swipe = 2.1; readonly spring: [number, number] = [15, 7.4];
  private stops: Stop[] = []; private orbs: Orb[] = []; private galaxy = new T.Group(); private deep: Deep; private near = sparks(70); private changed: () => void;
  private dots: T.Points<T.BufferGeometry, T.ShaderMaterial>; private arm?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private count = 11;

  constructor(changed: () => void) {
    this.changed = changed; this.deep = new Deep(changed);
    const p = new Float32Array(STARS * 3), c = new Float32Array(STARS * 3), k = new Float32Array(STARS * 2), bell = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 1.0;
    for (let i = 0; i < STARS; i++) {
      const soft = i < 700, core = !soft && i % 6 === 0, r = core ? Math.abs(bell()) * 0.42 : 0.22 + 3.4 * Math.random() ** 1.55, arm = i % 2 ? Math.PI : 0;
      const a = core ? Math.random() * 7 : turnAt(Math.max(0.2, r)) + arm + bell() * (soft ? 0.34 : i % 5 === 0 ? 1.7 : 0.42), y = bell() * (core ? 0.16 * Math.max(0, 0.6 - r) : 0.035);
      p.set([Math.cos(a) * r, y, -Math.sin(a) * r], i * 3);
      const t = Math.min(1, r / 2.6), pink = Math.random() < 0.10 && r > 0.6; c.set(pink ? [1, 0.46, 0.62] : [mix(1, 0.50, t), mix(0.82, 0.68, t), mix(0.54, 1, t)], i * 3); k.set([Math.random(), soft ? 1 : 0], i * 2);
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("c", new T.BufferAttribute(c, 3)); g.setAttribute("k", new T.BufferAttribute(k, 2));
    this.dots = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 1 }, show: { value: 0 }, finger: { value: new T.Vector3(0, 0, 0) } },
      vertexShader: "attribute vec3 c; attribute vec2 k; uniform float time,size,show; uniform vec3 finger; varying vec3 o; void main(){ vec3 p=position; float r=length(p.xz); p.y+=.012*sin(time*.5+k.x*50.); vec4 w=modelMatrix*vec4(p,1.); vec2 d=w.xz-finger.xy; float e=finger.z*exp(-dot(d,d)*7.); w.y+=e*.30*(.3+k.x); w.xz+=vec2(-d.y,d.x)*e*.8; vec4 q=viewMatrix*w; gl_Position=projectionMatrix*q; float tw=.78+.22*sin(time*(.8+k.x*2.)+k.x*70.); float grow=clamp(show*1.8-r*.28,0.,1.); if(k.y>.5){ gl_PointSize=min(240.,size*150./-q.z); o=c*.085*grow; } else { gl_PointSize=max(size*1.05,size*(4.6+13.*pow(k.x,9.))/-q.z*1.35); o=c*(.62+1.1*k.x*k.x)*tw*grow*(1.+e*2.); } }",
      fragmentShader: "precision mediump float; varying vec3 o; void main(){ float r=length(gl_PointCoord*2.-1.); if(r>1.) discard; gl_FragColor=vec4(o*exp(-r*r*3.2)*(1.-r*r),1.); }" }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 1;
    const heart = new T.Mesh(new T.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 u; void main(){ float r=length(u); gl_FragColor=vec4(vec3(1.,.80,.50)*(exp(-r*r*46.)*1.1+exp(-r*5.2)*.52)*smoothstep(1.,.5,r),1.); }" })); heart.renderOrder = 2;
    this.galaxy.add(this.dots, heart);
    this.scene.add(this.deep.mesh, this.near, this.galaxy);
  }
  private place(s: number): { r: number; a: number } { const r = CORE + 0.10 + (s / Math.max(1, this.count - 1)) * SPREAD; return { r, a: turnAt(Math.max(0.12, r)) }; }

  set(stops: Stop[]): void {
    const same = this.stops.length === stops.length && this.stops.every((s, i) => s.figure === stops[i].figure);
    this.stops = stops;
    if (same) return;
    for (const o of this.orbs) this.scene.remove(o.mesh);
    this.count = stops.length;
    this.orbs = stops.map((s) => { const o = new Orb(s.figure, 10, this.changed); this.scene.add(o.mesh); return o; });
    // The way from one to the next, laid along the arm
    if (this.arm) { this.galaxy.remove(this.arm); this.arm.geometry.dispose(); }
    const at: number[] = [], v: number[] = [], ix: number[] = [], from = -0.9, to = stops.length + 3.4, M = 460;
    for (let i = 0; i <= M; i++) { const s = from + ((to - from) * i) / M, { r, a } = this.place(s); for (const e of [-1, 1]) { const q = r + e * 0.05; at.push(Math.cos(a) * q, 0.004, -Math.sin(a) * q); v.push(s, e); } if (i < M) { const j = i * 2; ix.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(at, 3)); g.setAttribute("v", new T.Float32BufferAttribute(v, 2)); g.setIndex(ix);
    this.arm = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { pos: { value: 0 }, run: { value: 0 }, time: { value: 0 }, last: { value: stops.length - 1 }, show: { value: 0 } }, vertexShader: "attribute vec2 v; varying vec2 u; void main(){ u=v; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "precision highp float; varying vec2 u; uniform float pos,run,time,last,show; void main(){ float s=u.x, e=abs(u.y); float w=fwidth(u.y); float line=smoothstep(w*1.5+.10,0.,e), soft=exp(-e*e*7.); float past=smoothstep(pos+.05,pos-.05,s); float d=s-run; float head=exp(-d*d*(d>0.?90.:7.)); float on=smoothstep(-.9,0.,s); float beyond=smoothstep(last+.1,last+.5,s); float dots=mix(1.,smoothstep(.45,.2,abs(fract(s*5.-time*.12)-.5)),beyond)*mix(1.,smoothstep(last+3.4,last+.6,s)*.8,beyond); vec3 c=vec3(1.,.82,.50)*line*(.26+.44*past)*dots+vec3(1.,.90,.68)*(line*1.3+soft*.55)*head+vec3(1.,.74,.40)*soft*past*.10; gl_FragColor=vec4(c*on*show,1.); }" }));
    this.arm.frustumCulled = false; this.arm.renderOrder = 5; this.galaxy.add(this.arm);
  }
  resize(): void { /* The camera decides from picture to picture. */ }

  frame(f: Frame): boolean {
    const n = this.stops.length;
    if (!n || !this.arm) return false;
    // Going round from the last to the first, you sink back into the middle.
    const round = Math.floor(f.pos / n + 1e-6), inside = f.pos - round * n, s = inside > n - 1 ? (n - 1) * (1 - ease(inside - (n - 1))) : inside, { r, a } = this.place(s);
    const enter = 1 - (1 - Math.min(1, f.since / 3.4)) ** 3, aspect = this.camera.aspect, wide = Math.min(1, 0.52 / Math.min(aspect, 1.1));
    // The whole galaxy turns, so that whoever speaks is in front. The further out, the more of it you see.
    const front = Math.PI * 1.5 + 0.16 * Math.sin(f.t * 0.13); this.galaxy.rotation.y = front - a + (1 - enter) * 2.4;
    const far = mix(9.5, mix(3.9, 6.4, s / Math.max(1, n - 1)) * mix(0.86, 1, wide), enter), up = mix(1.42, 0.92 + 0.05 * Math.sin(f.t * 0.17), enter) + f.y * 0.08 * f.on;
    const aim = new T.Vector3(f.x * 0.12 * f.on, 0, r * 0.36 * enter); this.camera.position.set(aim.x, Math.sin(up) * far, aim.z + Math.cos(up) * far); this.camera.lookAt(aim); this.camera.updateMatrixWorld(); this.camera.updateProjectionMatrix();
    this.galaxy.updateMatrixWorld();

    const d = this.dots.material.uniforms; d.time.value = f.t; d.size.value = f.pixels; d.show.value = Math.min(1, f.since / 2.2);
    if (f.on > 0) { const ray = new T.Vector3(f.x, f.y, 0.5).unproject(this.camera).sub(this.camera.position), k = -this.camera.position.y / Math.min(-0.05, ray.y); (d.finger.value as T.Vector3).set(this.camera.position.x + ray.x * k, this.camera.position.z + ray.z * k, f.on); } else (d.finger.value as T.Vector3).z = 0;
    const l = this.arm.material.uniforms; l.pos.value = s; l.time.value = f.t; l.show.value = Math.min(1, Math.max(0, (f.since - 1) / 1.6)); l.run.value = Math.round(s) + ease(Math.min(1, f.next * 1.05));
    let fading = this.deep.frame(f.t, f.dt, aspect, 0.03 * Math.sin(a), 0.02 * Math.cos(a), 0.46);
    const e = this.camera.position, q = new T.Vector3();
    this.orbs.forEach((o, i) => {
      const p = this.place(i), k = ease(Math.max(0, 1 - Math.abs(i - s) * 1.15)), come = ease(Math.min(1, Math.max(0, (f.since - 0.7 - i * 0.13) / 0.9)));
      q.set(Math.cos(p.a) * p.r, 0, -Math.sin(p.a) * p.r).applyMatrix4(this.galaxy.matrixWorld); const away = q.distanceTo(e), high = q.clone().project(this.camera).y, size = away * (0.021 + 0.050 * k) * Math.min(1.1, 0.75 + aspect * 0.5);
      o.mesh.position.set(q.x, q.y + size * 0.75 * k + 0.012 * Math.sin(f.t * 0.8 + i * 1.7), q.z); o.mesh.quaternion.copy(this.camera.quaternion); o.mesh.renderOrder = 10 + (k > 0.4 ? 5 : 0) + (q.z > 0 ? 1 : 0);
      if (o.set({ dt: f.dt, time: f.t, size: size * come, near: k, lit: this.stops[i].light, show: come * (1 - 0.85 * Math.min(1, Math.max(0, (high - 0.46) / 0.2))) })) fading = true;
    });
    const z = this.near.material.uniforms; z.time.value = f.t; z.at.value = f.pos * 0.6; z.size.value = f.pixels;
    return fading || f.since < 4.2;
  }
  at(x: number, y: number): number {
    const p = new T.Vector3(); let best = -1, near = 0.2;
    this.orbs.forEach((o, i) => { p.copy(o.mesh.position).project(this.camera); const d = Math.hypot(p.x - x, (p.y - y) / this.camera.aspect) - o.mesh.renderOrder * 0.004; if (d < near) { near = d; best = i; } });
    return best;
  }
}
