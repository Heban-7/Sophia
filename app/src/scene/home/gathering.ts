import * as T from "three";
import { drawn, stone } from "../stone.ts";
import { ease, mix, type Stop } from "../place.ts";
import type { Frame, Front } from "./front.ts";
import { Plate } from "./plate.ts";

/*
 * Everyone together on one flight of steps, as Raphael painted the philosophers of Athens. Book Zero stands in front.
 * The finger carries a lamp, and whoever it falls on asks their question.
 */
interface Spot { x: number; y: number; z: number; h: number }
const SPOTS: Spot[] = [
  { x: 0, y: 0, z: 0.42, h: 2.2 }, { x: -1.36, y: 0, z: 0, h: 1.98 }, { x: 1.36, y: 0, z: 0, h: 1.86 },
  { x: -1.68, y: 1.3, z: -1.1, h: 1.66 }, { x: -0.58, y: 1.3, z: -1.3, h: 1.8 }, { x: 0.58, y: 1.3, z: -1.3, h: 1.86 }, { x: 1.7, y: 1.3, z: -1.1, h: 1.56 },
  { x: -1.86, y: 2.56, z: -2.3, h: 1.74 }, { x: -0.72, y: 2.56, z: -2.5, h: 1.86 }, { x: 0.62, y: 2.56, z: -2.5, h: 1.8 }, { x: 1.9, y: 2.56, z: -2.3, h: 1.74 },
];
/** Fields the reader added stand as lights on the highest step, until they have a figure of their own. */
const spot = (i: number): Spot => SPOTS[i] ?? { x: ((i % 2 ? 1 : -1) * (1 + Math.floor((i - 11) / 2))) * 0.9, y: 3.9, z: -3, h: 1 };
const FOV = 42, HALF = Math.tan((FOV / 2) * (Math.PI / 180));

export class Gathering implements Front {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(FOV, 0.5, 0.1, 60);
  readonly swipe = 0; readonly spring: [number, number] = [26, 10];
  private who: { stop: Stop; plate: Plate; aura: T.Sprite; near: number }[] = [];
  private lamp = new T.Vector3(0, 1.5, 1.7); private light = new T.PointLight(0xffb35c, 20, 9, 1.5); private air = new T.HemisphereLight(0xffffff, 0xffffff, 1); private sun = new T.SpotLight(0xffefd2, 60, 0, 0.42, 0.9, 1);
  private flame: T.Sprite; private halo: T.Sprite; private beam: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private dust: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  private haze = drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,214,150,.85)"); r.addColorStop(0.45, "rgba(255,186,110,.34)"); r.addColorStop(1, "rgba(255,170,90,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  private day = false; private far = 10.8; private high = 8; private shift = 0; private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
    this.build();
    const glow = (map: T.Texture, order: number) => { const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending })); s.renderOrder = order; this.scene.add(s); return s; };
    this.halo = glow(this.haze, 40); this.halo.scale.setScalar(1.5);
    this.flame = glow(drawn(64, 96, (g) => { const r = g.createRadialGradient(32, 62, 2, 32, 54, 40); r.addColorStop(0, "rgba(255,246,214,1)"); r.addColorStop(0.22, "rgba(255,196,96,.95)"); r.addColorStop(0.55, "rgba(255,120,30,.32)"); r.addColorStop(1, "rgba(255,90,10,0)"); g.fillStyle = r; g.beginPath(); g.moveTo(32, 0); g.bezierCurveTo(40, 30, 62, 46, 54, 74); g.bezierCurveTo(48, 96, 16, 96, 10, 74); g.bezierCurveTo(2, 46, 24, 30, 32, 0); g.fill(); }), 41);
    this.beam = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 u; uniform float time,power; void main(){ float x=(u.x-.5)/(.16+.84*(1.-u.y)); float s=smoothstep(.5,.12,abs(x)); float r=.72+.28*sin(x*31.+time*.13)*sin(x*17.-time*.09); gl_FragColor=vec4(vec3(1.,.90,.70)*s*r*power*smoothstep(0.,.35,u.y)*(.3+.7*u.y),1.); }" }));
    this.beam.position.set(-0.2, 4.1, -1.8); this.beam.scale.set(6.4, 9.4, 1); this.beam.rotation.z = -0.10; this.beam.renderOrder = 30;
    const n = 70, p = new Float32Array(n * 3), q = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * 5, Math.random() * 7 - 0.6, Math.random() * 3 - 2], i * 3); q[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("q", new T.BufferAttribute(q, 1));
    this.dust = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 2 }, lamp: { value: this.lamp } },
      vertexShader: "attribute float q; uniform float time,size; uniform vec3 lamp; varying float o; void main(){ vec3 p=position; p.y=mod(p.y+.6-time*.03*(.4+q),7.)-.6; p.x+=.2*sin(time*.2+q*40.); float d=length(p-lamp); o=(.10+.8/(1.+d*d*1.6))*(.6+.4*sin(time*(.3+q)+q*50.)); vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=size*(1.+q*1.8)*8./-m.z; gl_Position=projectionMatrix*m; }",
      fragmentShader: "varying float o; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.82,.52)*max(o,0.)*smoothstep(.5,.1,d),1.); }" }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 39;
    this.scene.add(this.light, this.air, this.sun, this.sun.target, this.beam, this.dust);
    this.sun.position.set(-1.6, 11, 2.5); this.sun.target.position.set(0.2, 1, -1.2);
  }

  /** Steps, and an apse with columns behind them. */
  private build(): void {
    const mat = (map: T.Texture, roughness: number, more: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ map, roughness, ...more });
    const white = mat(stone("carrara", 0.6), 0.5), red = mat(stone("porphyry", 1.6), 0.42, { color: 0xb9a0a6 }), gold = mat(stone("giallo", 1), 0.28), green = mat(stone("verde", 1), 0.34), wall = mat(stone("pavonazzetto", 0.5), 0.5, { side: T.DoubleSide });
    const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); this.scene.add(o); return o; };
    const step = (top: number, front: number, tall: number, deep: number, riser: T.Material) => { add(new T.BoxGeometry(9, 0.09, deep), white, 0, top - 0.045, front - deep / 2 + 0.05); add(new T.BoxGeometry(8.9, tall - 0.09, deep), riser, 0, top - 0.09 - (tall - 0.09) / 2, front - deep / 2); };
    step(2.56, -1.86, 1.26, 3, red); step(1.3, -0.72, 1.3, 2, green);
    step(0, 0.86, 0.3, 2.4, white);
    for (let i = 1; i < 12; i++) step(-0.3 * i, 0.86 + 0.42 * i, 0.3, 0.7, i % 4 === 2 ? red : white);
    // The apse
    const R = 3.7, Z = -1.5, half = (g: T.BufferGeometry, m: T.Material, y: number) => add(g, m, 0, y, Z);
    half(new T.CylinderGeometry(R, R, 6.4, 40, 1, true, Math.PI / 2, Math.PI), wall, 3.3);
    half(new T.CylinderGeometry(R - 0.02, R - 0.02, 1.5, 40, 1, true, Math.PI / 2, Math.PI), mat(stone("porphyry", 1.6), 0.4, { side: T.DoubleSide, color: 0xa88f96 }), 2.9);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / 6), x = -Math.cos(a) * (R - 0.3), z = Z - Math.sin(a) * (R - 0.3);
      add(new T.CylinderGeometry(0.17, 0.205, 3, 24), gold, x, 4.6, z); add(new T.CylinderGeometry(0.30, 0.19, 0.34, 24), white, x, 6.26, z); add(new T.CylinderGeometry(0.24, 0.29, 0.2, 24), white, x, 3.1, z);
    }
    half(new T.CylinderGeometry(R - 0.42, R - 0.5, 0.42, 48, 1, true, Math.PI / 2, Math.PI), mat(stone("carrara", 0.6), 0.5, { side: T.DoubleSide }), 6.6);
    half(new T.CylinderGeometry(R - 0.5, R - 0.5, 0.3, 48, 1, true, Math.PI / 2, Math.PI), mat(stone("porphyry", 1.6), 0.4, { side: T.DoubleSide, color: 0xb9a0a6 }), 6.95);
    const shell = drawn(1024, 512, (g) => {
      g.fillStyle = "#c4b7ad"; g.fillRect(0, 0, 1024, 512);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 20; c++) for (let k = 0; k < 4; k++) { g.fillStyle = ["#e0d4ca", "#9a8b82", "#b3a498", "#c79a52"][k]; const i = 4 + k * (k === 3 ? 6.2 : 5); g.fillRect((c / 20) * 1024 + i, 160 + r * 70 + i + k, 1024 / 20 - i * 2, 62 - i * 2); }
    });
    half(new T.SphereGeometry(R - 0.45, 48, 20, Math.PI, Math.PI, 0, Math.PI / 2), mat(shell, 0.8, { side: T.DoubleSide }), 7.05);
  }

  set(stops: Stop[], day: boolean): void {
    this.day = day;
    if (this.who.length !== stops.length || this.who.some((w, i) => w.stop.figure !== stops[i].figure)) {
      for (const w of this.who) this.scene.remove(w.plate.mesh, w.aura);
      this.who = stops.map((stop, i) => {
        const p = spot(i), plate = new Plate(stop.figure, i < 3 ? 22 : i < 7 ? 16 : 10, this.changed), aura = new T.Sprite(new T.SpriteMaterial({ map: this.haze, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        if (i === 0) plate.mesh.renderOrder = 24;
        plate.mesh.position.set(p.x, p.y - 0.03, p.z); aura.position.set(p.x, p.y + p.h * 0.56, p.z - 0.1); aura.renderOrder = plate.mesh.renderOrder - 1;
        this.scene.add(plate.mesh, aura); plate.fetch();
        return { stop, plate, aura, near: 0 };
      });
    } else this.who.forEach((w, i) => { w.stop = stops[i]; });
    this.air.color.set(day ? 0xfaf3ea : 0x9a86a8); this.air.groundColor.set(day ? 0xc4a48e : 0x6a3f42); this.air.intensity = day ? 2.2 : 1.15; this.sun.intensity = day ? 110 : 50;
  }
  resize(w: number, h: number): void {
    const a = w / h;
    // As near as the front row allows, and never so near that the steps lose their head.
    this.far = Math.max(4.24 / 2 / (HALF * a), 7.2 / 2 / HALF); this.high = 2 * this.far * HALF; this.shift = 0.045 * this.high;
  }
  frame(f: Frame): boolean {
    if (!this.who.length) return false;
    // First you see only Book Zero. Then you step back, and there are all the others.
    const open = ease(Math.min(1, Math.max(0, (f.since - 0.5) / 2.9))), arrived = f.since > 4;
    const sway = 0.30 * Math.sin(f.t * 0.16) + f.x * 0.42 * f.on;
    this.camera.position.set(sway * open, mix(1.35, 2.2 + this.shift, open) + 0.05 * Math.sin(f.t * 0.23), mix(5.6, this.far, open) + 0.42);
    this.camera.lookAt(sway * 0.35 * open, mix(1.25, 2.2 + this.shift, open), 0);
    this.camera.updateMatrixWorld(); this.camera.updateProjectionMatrix();

    const p = spot(f.now), want = new T.Vector3(p.x + p.h * 0.16 * (p.x > 0 ? -1 : 1), p.y + p.h * 0.72, p.z + 0.95);
    if (f.on > 0.02) { // Just above the fingertip, where you can see it
      const ray = new T.Vector3(f.x, f.y, 0.5).unproject(this.camera).sub(this.camera.position).normalize(), z = mix(1.5, -1.2, Math.min(1, Math.max(0, (f.y + 0.35) / 0.8)));
      want.lerp(this.camera.position.clone().addScaledVector(ray, (z - this.camera.position.z) / ray.z).add(new T.Vector3(0, 0.34, 0)), Math.min(1, f.on * 1.6));
    }
    this.lamp.lerp(want, 1 - Math.exp(-f.dt * (f.on > 0.2 ? 14 : 2.1)));
    const burn = 1 + 0.07 * Math.sin(f.t * 9.1) * Math.sin(f.t * 5.3) + 0.03 * Math.sin(f.t * 17);
    this.light.position.copy(this.lamp); this.light.intensity = (this.day ? 5 : 8) * burn;
    this.flame.position.copy(this.lamp); this.flame.scale.set(0.17 * (2 - burn), 0.30 * burn, 1); this.halo.position.copy(this.lamp); this.halo.material.opacity = (this.day ? 0.2 : 0.3) * burn;
    this.beam.material.uniforms.time.value = f.t; this.beam.material.uniforms.power.value = (this.day ? 0.34 : 0.26) * open; this.dust.material.uniforms.time.value = f.t; this.dust.material.uniforms.size.value = f.pixels;

    let fading = false;
    const air = new T.Color(this.day ? 0xd9c8b8 : 0x3a2430);
    this.who.forEach((w, i) => {
      const at = spot(i), on = i === f.now ? 1 : 0;
      w.near += (on - w.near) * (1 - Math.exp(-f.dt * 3.4)); if (Math.abs(on - w.near) > 0.004) fading = true; else w.near = on;
      const back = -at.z / 2.5, k = ease(w.near), first = i === 0 ? 1 : ease(Math.min(1, Math.max(0, (f.since - 0.6 - i * 0.11) / 1.3)));
      w.plate.mesh.position.z = at.z + 0.16 * k;
      if (w.plate.set({ dt: f.dt, height: at.h * (1 + 0.045 * k), lamp: this.lamp, power: (this.day ? 0.62 : 0.9) * burn, base: (this.day ? 1.12 : 0.82) + 0.16 * k + 0.10 * w.stop.light, haze: Math.max(0, back) * 0.10 * (1 - k), air, show: first })) fading = true;
      const a = w.aura.material as T.SpriteMaterial, own = w.stop.figure ? 1 : 1.6; a.opacity = (0.10 + 0.55 * w.stop.light + 0.30 * k) * first * (this.day ? 0.6 : 0.9) * own; w.aura.scale.set(at.h * 1.25, at.h * 1.4, 1);
    });
    return fading || !arrived;
  }
  at(x: number, y: number): number {
    const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2(x, y), this.camera);
    let best = -1, order = -1;
    this.who.forEach((w, i) => {
      const p = spot(i), t = (p.z - ray.ray.origin.z) / ray.ray.direction.z, q = ray.ray.at(t, new T.Vector3()), wide = p.h * (w.stop.figure ? w.plate.wide : 0.6) * 0.46;
      if (Math.abs(q.x - p.x) < wide && q.y > p.y && q.y < p.y + p.h * 1.02 && w.plate.mesh.renderOrder > order) { best = i; order = w.plate.mesh.renderOrder; }
    });
    return best;
  }
}
