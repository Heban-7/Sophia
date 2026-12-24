import * as T from "three";
import { skyPicture } from "../draw.ts";
import { drawn, stone } from "../stone.ts";
import { ease, mix, type Stop } from "../place.ts";
import type { Frame, Front } from "./front.ts";
import { Plate } from "./plate.ts";

/*
 * A long hall. The page is the way through it: as you scroll you pass everyone, one after the other, and come out
 * into the open. By day that is the morning, and by night it is the sky, with everything that is still to be read.
 */
const FOV = 50, GAP = 2.9, SIDE = 1.02, HIGH = 2.5, FOOT = 0.34, BACK = 6.1, WIDE = 2.35, SPRINGING = 4.5;
/** Where a field stands. Book Zero is in the middle of the way, and you walk through it: from then on the scout is you. */
const spot = (i: number) => ({ x: i === 0 ? 0 : i % 2 ? -SIDE : SIDE, z: i === 0 ? 0 : -3.4 - (i - 1) * GAP });

interface One { stop: Stop; plate: Plate; twin: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; aura: T.Sprite; near: number }

export class Walk implements Front {
  readonly scene = new T.Scene(); readonly camera = new T.PerspectiveCamera(FOV, 0.5, 0.1, 90);
  readonly swipe = 0; readonly spring: [number, number] = [26, 10];
  private who: One[] = []; private hall = new T.Group(); private built = 0; private day = false; private end = -40;
  private lamp = new T.Vector3(0, 2, 3); private light = new T.PointLight(0xffb870, 14, 11, 1.4); private air = new T.HemisphereLight(0xffffff, 0xffffff, 1.4);
  private out: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private beams: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []; private dust: T.Points<T.BufferGeometry, T.ShaderMaterial>; private bloom: T.Sprite;
  private look = new T.Vector3(0, 1.5, 0); private first = true; private changed: () => void;
  private haze = drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,232,190,1)"); r.addColorStop(0.35, "rgba(255,206,140,.42)"); r.addColorStop(1, "rgba(255,180,100,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });

  constructor(changed: () => void) {
    this.changed = changed;
    this.out = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthWrite: false, fog: false, uniforms: { map: { value: null }, day: { value: 0 }, time: { value: 0 }, near: { value: 0 }, has: { value: 0 } },
      vertexShader: "varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      // The open: sunlight, or the Milky Way with a last glow on the horizon
      fragmentShader: "precision highp float; varying vec2 q; uniform sampler2D map; uniform float day,time,near,has; void main(){ vec2 p=q*vec2(1.,1.6)-vec2(0.,.05); float r=length(p); float a=atan(p.y,p.x); float rays=.86+.14*sin(a*14.+time*.11)*sin(a*23.-time*.07); vec3 sun=mix(vec3(1.,.93,.79),vec3(1.,.985,.95),exp(-r*r*2.2))*mix(.94,1.05,exp(-r*2.)*rays); vec3 s=texture2D(map,vec2(.5,.62)+q*vec2(.30,.30)).rgb*1.35*has; float glow=exp(-r*mix(1.7,5.5,near))*mix(1.25,.30,near)*rays; vec3 night=vec3(.020,.032,.095)+s+vec3(1.,.74,.40)*glow; gl_FragColor=vec4(mix(night,sun,day),1.); }" }));
    this.bloom = new T.Sprite(new T.SpriteMaterial({ map: this.haze, transparent: true, depthWrite: false, depthTest: false, fog: false, blending: T.AdditiveBlending })); this.bloom.renderOrder = 5;
    const n = 150, p = new Float32Array(n * 3), q = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * 4.4, Math.random() * 4.4, Math.random()], i * 3); q[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("q", new T.BufferAttribute(q, 1));
    // Dust that is always round you, wherever you are on the way
    this.dust = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 2 }, at: { value: 0 }, power: { value: 1 } },
      vertexShader: "attribute float q; uniform float time,size,at; varying float o; void main(){ vec3 p=position; p.y=mod(p.y-time*.028*(.4+q),4.4); p.x+=.16*sin(time*.22+q*40.); float z=mod(p.z*14.-at+time*.02*q,14.); p.z=at-z; o=smoothstep(0.,1.2,z)*smoothstep(14.,8.,z)*(.55+.45*sin(time*(.3+q)+q*50.)); vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=size*(1.+q*1.8)*5./max(.4,-m.z); gl_Position=projectionMatrix*m; }",
      fragmentShader: "varying float o; uniform float power; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.86,.62)*max(o,0.)*power*smoothstep(.5,.1,d),1.); }" }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 45;
    this.scene.add(this.hall, this.light, this.air, this.out, this.dust, this.bloom);
    void skyPicture("nebula").then((t) => { this.out.material.uniforms.map.value = t; this.out.material.uniforms.has.value = 1; changed(); }, () => {});
  }

  private build(n: number): void {
    this.built = n; this.hall.clear(); this.beams = [];
    const last = spot(n - 1).z; this.end = last - 7.2;
    const from = 7, long = from - this.end, mid = (from + this.end) / 2;
    const mat = (map: T.Texture, roughness: number, more: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ map, roughness, ...more });
    const tile = (k: Parameters<typeof stone>[0], x: number, y: number) => { const t = stone(k).clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(x, y); t.needsUpdate = true; return t; };
    const white = mat(stone("carrara", 0.6), 0.45), gold = mat(stone("giallo", 1), 0.24), red = mat(stone("porphyry", 1.6), 0.4, { color: 0xb9a0a6 }), both = T.DoubleSide;
    const above = new T.Group(), add = (g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); above.add(o); return o; };
    // Columns on both sides, one pair for each field
    const places: [number, number][] = []; for (let z = 2.6; z > this.end + 1.2; z -= GAP) places.push([-WIDE, z], [WIDE, z]);
    const row = (g: T.BufferGeometry, m: T.Material, y: number) => { const o = new T.InstancedMesh(g, m, places.length), t = new T.Matrix4(); places.forEach(([x, z], i) => o.setMatrixAt(i, t.makeTranslation(x, y, z))); o.frustumCulled = false; above.add(o); };
    row(new T.CylinderGeometry(0.21, 0.25, 3.2, 28), gold, 2.1); row(new T.CylinderGeometry(0.29, 0.34, 0.2, 28), white, 0.42); row(new T.BoxGeometry(0.72, 0.34, 0.72), red, 0.17); row(new T.CylinderGeometry(0.38, 0.22, 0.4, 28), white, 3.88); row(new T.BoxGeometry(0.78, 0.1, 0.78), white, 4.12);
    for (const s of [-1, 1]) { add(new T.BoxGeometry(0.62, 0.3, long), white, s * WIDE, 4.32, mid); add(new T.BoxGeometry(0.72, 0.1, long), red, s * WIDE, 4.5, mid); add(new T.BoxGeometry(1.7, 0.08, long), white, s * (WIDE + 0.72), 4.6, mid); add(new T.PlaneGeometry(long, 4.6).rotateY(s * -Math.PI / 2), mat(tile("pavonazzetto", long / 5, 1), 0.5, { side: both }), s * (WIDE + 1.15), 2.3, mid); }
    // A barrel vault with gilded coffers
    const vault = drawn(512, 256, (g) => { g.fillStyle = "#cdbfb4"; g.fillRect(0, 0, 512, 256); for (let x = 0; x < 6; x++) for (let y = 0; y < 2; y++) for (let k = 0; k < 4; k++) { g.fillStyle = ["#e6dace", "#8b7a72", "#a8988d", "#cf9f50"][k]; const i = 5 + k * (k === 3 ? 9 : 6); g.fillRect((x * 512) / 6 + i, y * 128 + i, 512 / 6 - i * 2, 128 - i * 2); } });
    vault.wrapS = vault.wrapT = T.RepeatWrapping; vault.repeat.set(1, long / 3);
    add(new T.CylinderGeometry(WIDE + 0.3, WIDE + 0.3, long, 36, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), mat(vault, 0.8, { side: both }), 0, SPRINGING, mid);
    // The door at the end is an arch as wide as the hall.
    const face = new T.Shape(); face.moveTo(-6, 0); face.lineTo(6, 0); face.lineTo(6, 9); face.lineTo(-6, 9); face.closePath(); const arch = new T.Path(); arch.moveTo(-1.5, 0); arch.lineTo(-1.5, 3.3); arch.absarc(0, 3.3, 1.5, Math.PI, 0, true); arch.lineTo(1.5, 0); arch.closePath(); face.holes.push(arch);
    add(new T.ShapeGeometry(face, 30), mat(stone("pavonazzetto", 0.4), 0.5, { side: both }), 0, 0, this.end + 0.6);
    this.out.position.set(0, 2.6, this.end - 5); this.out.scale.set(7.5, 7.5, 1); this.out.renderOrder = -2;
    this.hall.add(above);
    // The floor is polished: everything stands on its own reflection.
    const below = above.clone(); below.scale.y = -1; below.traverse((o) => { const m = o as T.Mesh; if (m.isMesh) m.material = Object.assign((m.material as T.Material).clone(), { side: both }); }); this.hall.add(below);
    const tiles = drawn(512, 512, (g) => { const pat = (k: Parameters<typeof stone>[0]) => g.createPattern(stone(k).image as HTMLCanvasElement, "repeat")!; g.fillStyle = pat("carrara"); g.fillRect(0, 0, 512, 512); g.fillStyle = pat("porphyry"); g.fillRect(18, 18, 476, 476); g.fillStyle = pat("pavonazzetto"); g.fillRect(38, 38, 436, 436); g.fillStyle = pat("giallo"); g.beginPath(); g.arc(256, 256, 178, 0, 7); g.fill(); g.fillStyle = pat("carrara"); g.beginPath(); g.arc(256, 256, 160, 0, 7); g.fill(); g.fillStyle = pat("verde"); g.beginPath(); g.arc(256, 256, 104, 0, 7); g.fill(); });
    tiles.wrapS = tiles.wrapT = T.RepeatWrapping; tiles.repeat.set(3, long / 2.33);
    const floor = new T.Mesh(new T.PlaneGeometry(7, long).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tiles, roughness: 0.3, transparent: true, opacity: 0.74, depthWrite: false })); floor.position.set(0, 0, mid); floor.renderOrder = 3; this.hall.add(floor);
    // Light falls in between the columns.
    for (let i = 0; i < Math.min(9, n); i++) { const b = new T.Mesh(new T.PlaneGeometry(1.5, 6.4), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: both, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: 0.2 }, seed: { value: i } }, vertexShader: "varying vec2 u; varying float d; void main(){ u=uv; vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; gl_Position=projectionMatrix*m; }", fragmentShader: "varying vec2 u; varying float d; uniform float time,power,seed; void main(){ float x=u.x*2.-1.; float s=exp(-x*x*3.6)*(.75+.25*sin(x*21.+time*.13+seed)); gl_FragColor=vec4(vec3(1.,.86,.62)*s*power*smoothstep(0.,.3,u.y)*smoothstep(1.,.75,u.y)*smoothstep(.8,3.5,d)*smoothstep(26.,12.,d),1.); }" })); const s = i % 2 ? 1 : -1; b.position.set(s * 1.0, 2.5, -1.9 - i * GAP); b.rotation.z = s * -0.62; b.renderOrder = 30; this.hall.add(b); this.beams.push(b); }
  }

  set(stops: Stop[], day: boolean): void {
    this.day = day;
    if (this.built !== stops.length) this.build(stops.length);
    if (this.who.length !== stops.length || this.who.some((w, i) => w.stop.figure !== stops[i].figure)) {
      for (const w of this.who) this.scene.remove(w.plate.mesh, w.twin, w.aura);
      this.who = stops.map((stop, i): One => {
        const p = spot(i), order = 10 + (stops.length - i), plate = new Plate(stop.figure, order, this.changed), twin = new T.Mesh(plate.mesh.geometry, plate.mesh.material.clone());
        twin.renderOrder = 2; twin.visible = false; plate.mesh.position.set(p.x, FOOT, p.z); twin.position.set(p.x, -FOOT, p.z);
        const aura = new T.Sprite(new T.SpriteMaterial({ map: this.haze, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); aura.position.set(p.x, FOOT + HIGH * 0.55, p.z - 0.2); aura.scale.set(3, 3.5, 1); aura.renderOrder = order - 0.5;
        this.scene.add(plate.mesh, twin, aura);
        return { stop, plate, twin, aura, near: 0 };
      });
      // A low plinth under each
      const plinth = new T.InstancedMesh(new T.BoxGeometry(1.5, FOOT, 0.6), new T.MeshStandardMaterial({ map: stone("verde", 0.8), roughness: 0.3 }), stops.length), m = new T.Matrix4(); stops.forEach((_, i) => { const p = spot(i); plinth.setMatrixAt(i, m.makeTranslation(p.x, FOOT / 2, p.z)); }); plinth.frustumCulled = false; plinth.name = "plinth";
      this.hall.getObjectByName("plinth")?.removeFromParent(); this.hall.add(plinth);
    } else this.who.forEach((w, i) => { w.stop = stops[i]; });
    const far = new T.Color(day ? 0xe9d5b6 : 0x5a3238); this.scene.fog = new T.Fog(far, 7, day ? 30 : 34);
    this.air.color.set(day ? 0xfff6ea : 0xb59ab4); this.air.groundColor.set(day ? 0xd8bda0 : 0x7a4a48); this.air.intensity = day ? 1.75 : 1.35;
    this.out.material.uniforms.day.value = day ? 1 : 0; (this.bloom.material as T.SpriteMaterial).color.set(day ? 0xfff4de : 0xffc27a);
    this.first = true;
  }
  resize(): void { /* The hall is as wide as it is, and the camera sees what it sees. */ }

  frame(f: Frame): boolean {
    const n = this.who.length;
    if (!n) return false;
    // Where you are: 0 at the entrance, then one for each field, and out at the end.
    const u = f.walk * (n + 1.2), z = (k: number) => (k < 0 ? 9 : k < n ? spot(k).z + (k === 0 ? 5.9 : BACK) : k === n ? spot(n - 1).z + 1.6 : this.end - 3.4);
    const v = u + 0.1, k = Math.floor(v) - 1, t = v - Math.floor(v), at = mix(z(k), z(Math.min(n + 1, k + 1)), k + 1 >= n ? ease(t) * 0.5 + t * 0.5 : mix(t, ease(t), 0.7));
    const here = Math.max(0, Math.min(n - 1, Math.round(u - 0.9))), out = ease(Math.min(1, Math.max(0, u - n + 0.1))), p = spot(here);
    const start = u < 0.4 ? 0 : 1, go = start * (1 - out), idle = Math.sin(f.t * 0.24);
    // You turn your head to whoever you pass, a little.
    const aim = new T.Vector3(p.x * 0.80 * go + f.x * 0.35 * f.on, mix(1.18, 2.5, out), Math.min(p.z, at - 4)); if (out > 0) aim.set(aim.x, aim.y, this.end - 6);
    const quick = this.first ? 1 : 1 - Math.exp(-f.dt * 3.2); this.first = false; this.look.x += (aim.x - this.look.x) * quick; this.look.y += (aim.y - this.look.y) * quick; this.look.z = aim.z;
    this.camera.position.set(-p.x * 0.24 * go + 0.03 * idle, 1.58 + 0.018 * Math.sin(at * 3.1) + 0.012 * idle + out * 0.5, at);
    this.camera.lookAt(this.look.x, this.look.y, this.look.z);

    const burn = 1 + 0.05 * Math.sin(f.t * 8.3) * Math.sin(f.t * 5.1);
    // The lamp goes ahead of you, to the one you are looking at, and to where your finger is.
    const to = new T.Vector3(p.x * 0.35 + f.x * 1.1 * f.on, 2.3 + f.y * 0.9 * f.on, Math.max(p.z, at - 7) + 1.35); this.lamp.lerp(to, 1 - Math.exp(-f.dt * 4)); if (this.lamp.z - to.z > 9 || to.z - this.lamp.z > 9) this.lamp.copy(to);
    this.light.position.copy(this.lamp); this.light.intensity = (this.day ? 3.5 : 14) * burn * (1 - out);
    for (const b of this.beams) { b.material.uniforms.time.value = f.t; b.material.uniforms.power.value = this.day ? 0.16 : 0.22; }
    const d = this.dust.material.uniforms; d.time.value = f.t; d.at.value = at; d.size.value = f.pixels; d.power.value = this.day ? 0.6 : 0.85;
    this.out.material.uniforms.time.value = f.t; this.out.material.uniforms.near.value = out;
    const far = at - this.end; this.bloom.position.set(0, 2.5, this.end + 0.9); this.bloom.scale.setScalar(mix(7, 4.4, Math.min(1, far / 30))); (this.bloom.material as T.SpriteMaterial).opacity = (this.day ? 0.22 : 0.42) * (1 - out * (this.day ? 0.2 : 0.95));

    let fading = false; const air = (this.scene.fog as T.Fog).color, fog = this.scene.fog as T.Fog;
    this.who.forEach((w, i) => {
      const q = spot(i), away = at - q.z, on = i === here && start ? 1 : 0;
      if (away > -1 && away < 24) w.plate.fetch();
      w.near += (on - w.near) * (1 - Math.exp(-f.dt * 3.2)); if (Math.abs(on - w.near) > 0.004) fading = true; else w.near = on;
      const show = ease(Math.min(1, Math.max(0, (away - (i ? 0.7 : 3.4)) / (i ? 1 : 1.7)))) * (away < 26 ? 1 : 0), haze = Math.min(1, Math.max(0, (away - fog.near) / (fog.far - fog.near))) * 0.85;
      if (w.plate.set({ dt: f.dt, height: HIGH, lamp: this.lamp, power: (this.day ? 0.42 : 1.1) * burn, base: (this.day ? 0.86 : 0.80) + 0.12 * w.near + 0.08 * w.stop.light, haze, air, show })) fading = true;
      // Its reflection
      const a = w.plate.mesh.material.uniforms, b = w.twin.material.uniforms; for (const key of ["map", "relief", "power", "base", "haze", "show"]) b[key].value = a[key].value; (b.lamp.value as T.Vector3).copy(this.lamp).setY(-this.lamp.y); (b.air.value as T.Color).copy(air); b.flip.value = -1; w.twin.visible = w.plate.mesh.visible; w.twin.scale.set(w.plate.mesh.scale.x, -w.plate.mesh.scale.y, 1);
      (w.aura.material as T.SpriteMaterial).opacity = (0.08 + 0.34 * w.stop.light + 0.20 * w.near + (w.stop.figure ? 0 : 0.5)) * show * (1 - haze); w.aura.visible = show > 0.01;
    });
    return fading;
  }
  at(x: number, y: number): number {
    const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2(x, y), this.camera);
    let best = -1, near = 99;
    this.who.forEach((w, i) => { const p = spot(i), away = this.camera.position.z - p.z; if (away < 1.6 || away > 13) return; const q = ray.ray.at((p.z - ray.ray.origin.z) / ray.ray.direction.z, new T.Vector3()); if (Math.abs(q.x - p.x) < HIGH * w.plate.wide * 0.5 && q.y > 0 && q.y < FOOT + HIGH && away < near) { best = i; near = away; } });
    return best;
  }
}
