import * as T from "three";
import { carving } from "./figure.ts";
import { drawn, stone } from "./stone.ts";
import { ease, mix, type Frame, type Place, type Stop } from "./place.ts";

/*
 * A round hall after the Pantheon: one niche for each field, columns between them, and an open eye at the top.
 * You stand in the middle and turn.
 */
const BAY = 4.1, HEIGHT = 6, NICHE = 1.12, SPRING = 3.15, LEDGE = 0.55;
const PEDESTAL = 1.0, TALL = 2.05;

const lathe = (points: [number, number][], n = 28) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), n);

export class Hall implements Place {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  private ring = new T.Group();
  private stops: { stop: Stop; pivot: T.Group; stone: T.MeshStandardMaterial; flames: T.Sprite[]; asked: boolean; seen: number }[] = [];
  private beamed = new T.Group();
  private sun = new T.SpotLight(0xfff0d8, 0, 0, 0.30, 0.65, 0);
  private air = new T.HemisphereLight(0xffffff, 0xffffff, 1);
  private glow = new T.PointLight(0xffa04a, 0, 5, 1.6);
  private beam: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private dust: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  private eye: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private flame = drawn(64, 96, (g) => {
    const r = g.createRadialGradient(32, 62, 2, 32, 54, 40);
    r.addColorStop(0, "rgba(255,246,214,1)"); r.addColorStop(0.22, "rgba(255,196,96,.95)"); r.addColorStop(0.55, "rgba(255,120,30,.32)"); r.addColorStop(1, "rgba(255,90,10,0)");
    g.fillStyle = r; g.beginPath(); g.moveTo(32, 0); g.bezierCurveTo(40, 30, 62, 46, 54, 74); g.bezierCurveTo(48, 96, 16, 96, 10, 74); g.bezierCurveTo(2, 46, 24, 30, 32, 0); g.fill();
  });
  private bays = 0;
  private radius = 7;
  private day = false;
  private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
    this.scene.add(this.ring, this.beamed, this.air);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.camera.near = 2; this.sun.shadow.camera.far = 18;
    this.beamed.add(this.sun, this.sun.target, this.glow);
    this.beam = new T.Mesh(new T.CylinderGeometry(0.42, 1.35, 1, 36, 1, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color() }, power: { value: 0 }, time: { value: 0 } },
      vertexShader: "varying vec3 n; varying vec3 v; varying float h; varying float a; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); h=uv.y; a=uv.x; gl_Position=projectionMatrix*p; }",
      fragmentShader: "uniform vec3 tint; uniform float power,time; varying vec3 n,v; varying float h,a; void main(){ float e=pow(abs(dot(n,v)),1.8); float s=.82+.18*sin(a*37.7+time*.15)*sin(a*81.6-time*.1); gl_FragColor=vec4(tint*power*e*s*smoothstep(0.,.45,h)*(.35+.65*h),1.); }",
    }));
    const dust = new T.BufferGeometry(), n = 130, p = new Float32Array(n * 3), q = new Float32Array(n);
    for (let i = 0; i < n; i++) { const r = Math.sqrt(Math.random()), a = Math.random() * 6.283; p.set([Math.cos(a) * r, Math.random(), Math.sin(a) * r], i * 3); q[i] = Math.random(); }
    dust.setAttribute("position", new T.BufferAttribute(p, 3)); dust.setAttribute("q", new T.BufferAttribute(q, 1));
    this.dust = new T.Points(dust, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tint: this.beam.material.uniforms.tint, power: this.beam.material.uniforms.power, time: { value: 0 }, size: { value: 2 } },
      vertexShader: "attribute float q; uniform float time,size; varying float o; void main(){ vec3 p=position; p.y=fract(p.y-time*.006*(.4+q)+q); float r=mix(1.2,.42,p.y); p.x=p.x*r+.08*sin(time*.21+q*40.); p.z=p.z*r+.08*cos(time*.17+q*60.); p.y-=.5; o=smoothstep(0.,.15,p.y+.5)*smoothstep(1.,.8,p.y+.5)*(.4+.6*sin(time*(.3+q)+q*50.)); vec4 m=modelViewMatrix*vec4(p,1.); gl_PointSize=size*(1.+q*1.6)*6./-m.z; gl_Position=projectionMatrix*m; }",
      fragmentShader: "uniform vec3 tint; uniform float power; varying float o; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(tint*max(o,0.)*power*3.*smoothstep(.5,.1,d),1.); }",
    }));
    this.dust.frustumCulled = false;
    this.beamed.add(this.beam, this.dust);
    this.eye = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    this.eye.rotation.x = Math.PI / 2;
    this.scene.add(this.eye);
  }

  set(stops: Stop[], day: boolean): void {
    const bays = Math.max(8, stops.length);
    if (bays !== this.bays) this.build(bays);
    this.day = day;
    const same = this.stops.length === stops.length && this.stops.every((s, i) => s.stop.figure === stops[i].figure && s.stop.numeral === stops[i].numeral && s.stop.books.length === stops[i].books.length);
    if (same) this.stops.forEach((s, i) => { s.stop = stops[i]; });
    else this.furnish(stops);
    this.dress();
  }

  /** The building. */
  private build(n: number): void {
    this.bays = n;
    this.ring.clear();
    const R = (this.radius = BAY / 2 / Math.tan(Math.PI / n)), step = (Math.PI * 2) / n, corner = R / Math.cos(Math.PI / n);
    const mat = (map: T.Texture, roughness: number, more: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ map, roughness, ...more });
    const wall = mat(stone("pavonazzetto", 0.32), 0.42), white = mat(stone("carrara", 0.5), 0.5), dark = mat(stone("porphyry", 2.4), 0.36, { side: T.DoubleSide }), shaft = mat(stone("giallo", 1), 0.26);
    const spin = new T.Matrix4(), all = (g: T.BufferGeometry, m: T.Material, angle = 0, from = R) => {
      const mesh = new T.InstancedMesh(g, m, n);
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, spin.makeRotationY(-(i + angle) * step).multiply(new T.Matrix4().makeTranslation(0, 0, -from)));
      mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.ring.add(mesh);
      return mesh;
    };
    // A wall with an arched opening
    const face = new T.Shape([[-BAY / 2, 0], [BAY / 2, 0], [BAY / 2, HEIGHT], [-BAY / 2, HEIGHT]].map(([x, y]) => new T.Vector2(x, y)));
    const arch = (r: number) => { const p = new T.Path(); p.moveTo(-r, LEDGE); p.lineTo(-r, SPRING); p.absarc(0, SPRING, r, Math.PI, 0, true); p.lineTo(r, LEDGE); p.closePath(); return p; };
    face.holes.push(arch(NICHE));
    all(new T.ShapeGeometry(face, 24), wall);
    const trim = new T.Shape(); trim.setFromPoints(arch(NICHE + 0.17).getPoints(24)); trim.holes.push(arch(NICHE - 0.02));
    all(new T.ExtrudeGeometry(trim, { depth: 0.09, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 24 }), white);
    // The niche: half a drum, with a scallop shell for a roof
    const drum = new T.CylinderGeometry(NICHE, NICHE, SPRING - LEDGE, 28, 1, true, Math.PI / 2, Math.PI); drum.translate(0, (SPRING + LEDGE) / 2, 0);
    all(drum, dark);
    const shell = new T.BufferGeometry(), at: number[] = [], uv: number[] = [], ix: number[] = [], U = 60, V = 14;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
      const a = (i / U) * Math.PI, b = (j / V) * (Math.PI / 2), rib = 1 + 0.055 * (Math.abs(Math.cos(a * 6.5)) - 0.6) * Math.sin(b);
      at.push(-Math.cos(a) * Math.sin(b) * NICHE * rib, SPRING + Math.sin(a) * Math.sin(b) * NICHE * rib, -Math.cos(b) * NICHE);
      uv.push(i / U, j / V);
      if (i < U && j < V) { const k = i * (V + 1) + j; ix.push(k, k + 1, k + V + 1, k + 1, k + V + 2, k + V + 1); }
    }
    shell.setAttribute("position", new T.Float32BufferAttribute(at, 3)); shell.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); shell.setIndex(ix); shell.computeVertexNormals();
    all(shell, mat(stone("carrara", 0.5), 0.55, { side: T.DoubleSide }));
    const shelf = new T.BoxGeometry(NICHE * 2 + 0.5, 0.16, 0.42); shelf.translate(0, LEDGE - 0.08, 0.05);
    all(shelf, white);
    const sill = new T.CircleGeometry(NICHE, 28, 0, Math.PI); sill.rotateX(-Math.PI / 2); sill.translate(0, LEDGE, 0);
    all(sill, white);
    const base = new T.BoxGeometry(BAY, 0.34, 0.22); base.translate(0, 0.17, 0); all(base, dark);
    // Columns where two walls meet
    all(lathe([[0.30, 0.34], [0.36, 0.36], [0.36, 0.44], [0.31, 0.47], [0.33, 0.53], [0.27, 0.58], [0.255, 0.64]]), white, 0.5, corner - 0.34);
    all(lathe([[0.252, 0.62], [0.256, 1.9], [0.246, 3.0], [0.218, 4.36]], 32), shaft, 0.5, corner - 0.34);
    all(lathe([[0.22, 4.34], [0.25, 4.37], [0.22, 4.41], [0.24, 4.52], [0.29, 4.66], [0.24, 4.70], [0.27, 4.82], [0.37, 4.97], [0.38, 5.02]], 32), white, 0.5, corner - 0.34);
    const plate = new T.BoxGeometry(0.80, 0.09, 0.80); plate.translate(0, 5.06, 0); all(plate, white, 0.5, corner - 0.34);
    const plinth = new T.BoxGeometry(0.78, 0.34, 0.78); plinth.translate(0, 0.17, 0); all(plinth, white, 0.5, corner - 0.34);
    // The beam they carry, with its row of teeth
    const inner = R - 0.5, span = 2 * inner * Math.tan(Math.PI / n) + 0.02;
    const bar = (h: number, d: number, y: number, m: T.Material) => { const g = new T.BoxGeometry(span + d, h, 0.7 + d); g.translate(0, y, 0.05); all(g, m, 0, inner + 0.3); };
    bar(0.26, 0, 5.24, white); bar(0.34, -0.05, 5.54, dark); bar(0.14, 0.20, 5.80, white);
    const teeth = new T.BoxGeometry(0.11, 0.10, 0.12), many = new T.InstancedMesh(teeth, white, n * 20);
    for (let i = 0; i < n; i++) for (let k = 0; k < 20; k++) many.setMatrixAt(i * 20 + k, spin.makeRotationY(-i * step).multiply(new T.Matrix4().makeTranslation((k - 9.5) * (span / 20), 5.70, -(inner - 0.13))));
    many.frustumCulled = false; this.ring.add(many);
    // Floor: circles and squares, turn about
    const floor = new T.Mesh(new T.CircleGeometry(corner, 48), new T.MeshStandardMaterial({ roughness: 0.32, map: drawn(1024, 1024, (g) => {
      const tile = (k: Parameters<typeof stone>[0]) => g.createPattern(stone(k).image as HTMLCanvasElement, "repeat")!;
      g.fillStyle = tile("pavonazzetto"); g.fillRect(0, 0, 1024, 1024);
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
        const [px, py] = [x * 85.4 + 42.7, y * 85.4 + 42.7];
        g.fillStyle = tile((x + y) % 2 ? "porphyry" : "giallo"); g.fillRect(px - 36, py - 36, 72, 72);
        g.fillStyle = tile((x + y) % 2 ? "giallo" : "carrara"); g.beginPath();
        if ((x + y) % 2) g.arc(px, py, 27, 0, 7); else g.rect(px - 24, py - 24, 48, 48);
        g.fill();
      }
    }) }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.ring.add(floor);
    // The dome: five rows of coffers that shrink towards the eye
    const dome = new T.Mesh(new T.SphereGeometry(corner, 56, 24, 0, Math.PI * 2, 0.17, Math.PI / 2 - 0.17), new T.MeshStandardMaterial({ side: T.BackSide, roughness: 0.9, map: drawn(1024, 512, (g) => {
      g.fillStyle = "#b9aca4"; g.fillRect(0, 0, 1024, 512);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 28; c++) {
        const x = (c / 28) * 1024, y = 118 + r * 76;
        for (let k = 0; k < 4; k++) { g.fillStyle = ["#d8cbc2", "#8f8079", "#a7988f", "#6d5f5a"][k]; const i = 3 + k * 4; g.fillRect(x + i, y + i + k * 1.5, 1024 / 28 - i * 2, 66 - i * 2); }
      }
    }) }));
    dome.position.y = HEIGHT - 0.1; this.ring.add(dome);
    this.eye.position.y = HEIGHT - 0.1 + corner * Math.cos(0.17) - 0.02; this.eye.scale.setScalar(corner * Math.sin(0.17) * 1.03);
  }

  /** What stands in it. */
  private furnish(stops: Stop[]): void {
    for (const s of this.stops) { this.ring.remove(s.pivot.parent!); s.stone.dispose(); }
    const step = (Math.PI * 2) / this.bays, bronze = new T.MeshStandardMaterial({ color: 0x7a5a34, roughness: 0.38, metalness: 0.75 });
    const lamp = lathe([[0, 0], [0.075, 0], [0.06, 0.02], [0.105, 0.05], [0.12, 0.085], [0.10, 0.115], [0.035, 0.125], [0, 0.125]], 20); lamp.scale(1, 1, 1.25);
    const block = lathe([[0.44, 0], [0.44, 0.09], [0.40, 0.12], [0.36, 0.17], [0.355, PEDESTAL - 0.17], [0.39, PEDESTAL - 0.12], [0.43, PEDESTAL - 0.08], [0.43, PEDESTAL], [0, PEDESTAL]], 40);
    this.stops = stops.map((stop, i) => {
      const bay = new T.Group(), pivot = new T.Group();
      bay.rotation.y = -i * step;
      const stoneMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, vertexColors: true });
      pivot.position.set(0, LEDGE + PEDESTAL, -(this.radius - 0.22)); bay.add(pivot);
      const foot = new T.Mesh(block, new T.MeshStandardMaterial({ map: stone("verde", 0.8), roughness: 0.3 }));
      foot.position.set(0, LEDGE, -(this.radius - 0.22)); foot.castShadow = foot.receiveShadow = true; bay.add(foot);
      const plaque = new T.Mesh(new T.CylinderGeometry(0.364, 0.364, 0.44, 24, 1, true, Math.PI - 0.72, 1.44), new T.MeshStandardMaterial({ roughness: 0.5, map: drawn(256, 128, (g) => {
        g.fillStyle = g.createPattern(stone("carrara").image as HTMLCanvasElement, "repeat")!; g.fillRect(0, 0, 256, 128);
        g.font = `${stop.numeral.length > 4 ? 62 : 80}px Marcellus, serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = "rgba(255,255,255,.9)"; g.fillText(stop.numeral, 129, 71); g.fillStyle = "#5a2433"; g.fillText(stop.numeral, 128, 69);
      }) }));
      plaque.position.set(0, LEDGE + PEDESTAL * 0.5, -(this.radius - 0.22)); plaque.rotation.y = Math.PI; bay.add(plaque);
      const flames = stop.books.map((_, k) => {
        const n = stop.books.length, x = n === 1 ? 0.66 : (k % 2 ? 1 : -1) * (0.62 + Math.floor(k / 2) * 0.24), z = -(this.radius - 0.10 - Math.floor(k / 2) * 0.05);
        const body = new T.Mesh(lamp, bronze); body.position.set(x, LEDGE, z); body.castShadow = true; bay.add(body);
        const f = new T.Sprite(new T.SpriteMaterial({ map: this.flame, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        f.center.set(0.5, 0.18); f.position.set(x, LEDGE + 0.13, z + 0.05); bay.add(f);
        return f;
      });
      this.ring.add(bay);
      return { stop, pivot, stone: stoneMat, flames, asked: false, seen: stop.light };
    });
  }

  private dress(): void {
    const d = this.day;
    this.scene.background = null;
    this.air.color.set(d ? 0xf4efe9 : 0x54466e); this.air.groundColor.set(d ? 0xb99a86 : 0x3a1f22); this.air.intensity = d ? 1.75 : 0.74;
    (this.beam.material.uniforms.tint.value as T.Color).set(d ? 0xffeccd : 0xffc988);
    this.sun.color.set(d ? 0xfff1dc : 0xffd6a0);
    this.eye.material.color.set(d ? 0xdcecff : 0x16245a);
  }

  private fetch(i: number): void {
    const s = this.stops[i];
    if (!s || s.asked || !s.stop.figure) return;
    s.asked = true;
    void carving(s.stop.figure).then(({ geometry, height }) => {
      const m = new T.Mesh(geometry, s.stone);
      m.scale.setScalar(TALL / height); m.rotation.y = 0; m.castShadow = m.receiveShadow = true;
      s.pivot.add(m);
      this.changed();
    }, () => { s.asked = false; });
  }

  frame(f: Frame): void {
    const n = this.stops.length, step = (Math.PI * 2) / this.bays;
    if (!n) return;
    const here = ((Math.round(f.at) % n) + n) % n;
    for (const i of f.near > 0.5 ? [here] : [here, (here + 1) % n, (here + n - 1) % n]) this.fetch(i);
    const yaw = -f.at * step, out = new T.Vector3(Math.sin(yaw) * -1, 0, -Math.cos(yaw));
    // From the middle of the floor, to within reach of the stone.
    const near = ease(f.near), stand = mix(mix(-1.25, this.radius - 4.5, near), this.radius - 4.9, f.room);
    const eye = mix(mix(2.62, 2.66, near), 2.5, f.room), aim = mix(mix(2.62, 2.58, near), 1.95, f.room);
    this.camera.fov = mix(36, 34, near);
    const up = ease(f.away);
    this.camera.position.copy(out).multiplyScalar(stand * (1 - up)); this.camera.position.y = eye + up * (HEIGHT + 4);
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = yaw - 0 + f.lean[0] * 0.02;
    this.camera.rotation.x = Math.atan2(aim - eye, 6) + up * 1.5 + f.lean[1] * 0.012;

    this.beamed.rotation.y = yaw;
    // The light comes from where the sun would be, and follows your hand a little.
    const side = mix(-1, 1, f.hour) * 2.6 + f.lean[0] * 1.5, from = new T.Vector3(side, 8.4 + f.lean[1], -(this.radius - 5.2)), to = new T.Vector3(0, 2.35, -(this.radius - 0.3));
    this.sun.position.copy(from); this.sun.target.position.copy(to);
    const s = this.stops[here], lit = f.room ? mix(-0.14, 1, f.lit ** 0.8) : s.seen;
    s.seen += (s.stop.light - s.seen) * Math.min(1, f.dt * 1.8);
    const settled = 1 - Math.min(1, Math.abs(f.at - Math.round(f.at)) * 1.7), power = (0.16 + 0.84 * lit) * (0.35 + 0.65 * settled);
    this.sun.intensity = (this.day && !f.room ? 4.3 : 6.4) * power;
    this.beam.material.uniforms.power.value = (this.day && !f.room ? 0.20 : 0.17) * power * (1 - up) * (1 - near * 0.45); this.beam.material.uniforms.time.value = this.dust.material.uniforms.time.value = f.t; this.dust.material.uniforms.size.value = f.pixels;
    const mid = from.clone().add(to).multiplyScalar(0.5), long = from.distanceTo(to) + 1;
    for (const o of [this.beam, this.dust]) { o.position.copy(mid); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), from.clone().sub(to).normalize()); o.scale.set(1, long, 1); }

    this.air.intensity = mix(this.day ? 1.75 : 0.74, 0.05, f.room);
    let fire = 0;
    this.stops.forEach((x, i) => {
      const away = Math.min(Math.abs(i - f.at), n - Math.abs(i - f.at));
      const l = i === here && f.room ? mix(0.10, 1, f.lit) : x.seen;
      x.stone.color.setScalar(0.30 + 0.70 * l ** 0.8);
      x.pivot.rotation.y = (i === here ? f.spin : 0) + Math.max(-0.5, Math.min(0.5, (i - f.at) * 0.5)) * (away < 1 ? 1 : 0);
      x.flames.forEach((flame, k) => {
        const b = x.stop.books[k], burn = b.read >= 1 ? 1 : b.open ? 0.42 + 0.3 * b.read : 0;
        flame.visible = burn > 0 && !(f.room > 0.5 && i !== here);
        const flicker = 1 + 0.10 * Math.sin(f.t * 9 + k * 2 + i) * Math.sin(f.t * 5.3 + i * 3);
        flame.scale.set(0.17 * burn ** 0.5 * (2 - flicker), 0.30 * burn ** 0.5 * flicker, 1);
        if (i === here) fire += burn * flicker;
      });
    });
    this.glow.position.set(0.5, 1.35, -(this.radius - 1.1));
    this.glow.intensity = f.room ? mix(0.95, 3.4, f.lit ** 0.8) * (0.94 + 0.06 * Math.sin(f.t * 7) * Math.sin(f.t * 3.1)) : fire * 1.5;
    this.eye.material.color.set(this.day ? 0xdcecff : 0x16245a);
  }
  resize(aspect: number): void { this.camera.aspect = aspect; }
}
