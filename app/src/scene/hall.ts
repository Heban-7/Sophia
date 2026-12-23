import * as T from "three";
import { drawn, stone } from "./stone.ts";
import { ease, mix, type Frame, type Place, type Stop } from "./place.ts";

/*
 * A round hall after the Pantheon: one niche for each field, columns between them, and an open eye at the top.
 * You stand in the middle and turn.
 */
const BAY = 4.5, HEIGHT = 6.2, NICHE = 1.36, SPRING = 3.1, LEDGE = 0.55;
const PLINTH = 0.42, TALL = 3.28, WIDE = 2.62;

/** The reader's own statues. A lamp can be moved over them, because `art/images.mjs` worked out how the marble bulges. */
const MARBLE = {
  vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `precision highp float; varying vec2 u; uniform sampler2D map,relief; uniform vec3 lamp; uniform float lit,show;
void main(){ vec4 t=texture2D(map,u); if(t.a<.004) discard; vec3 c=pow(t.rgb/t.a,vec3(2.2)); vec3 n=normalize(texture2D(relief,u).xyz*2.-1.), L=normalize(lamp);
float d=dot(n,L), key=max(d,0.), edge=pow(1.-max(n.z,0.),1.6)*max(dot(n.xy,-L.xy),0.);
vec3 o=c*(mix(.60,.74,lit)+mix(.62,.88,lit)*key*key+.16*(.5+.5*d)); o+=c*vec3(.42,.52,1.)*edge*.55; o+=vec3(1.,.88,.70)*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),30.)*.07;
gl_FragColor=vec4(pow(min(o,1.),vec3(1./2.2))*t.a,t.a)*show; }`,
};
const SHADE = "precision highp float; varying vec2 u; uniform sampler2D map; uniform float show; void main(){ vec2 v=(u-.5)*1.34+.5; float a=texture2D(map,clamp(v,0.,1.),4.8).a*smoothstep(0.,.16,u.x)*smoothstep(1.,.84,u.x)*smoothstep(1.,.88,u.y)*smoothstep(.10,.14,u.y); gl_FragColor=vec4(0.,0.,0.,a*.62*show); }";
/** Small things in them that are alive: a flame, running sand, light on gold. Places are measured from the foot of the picture. */
const ALIVE: Record<string, [kind: number, x: number, y: number, size: number][]> = {
  apollo: [[0, 0.517, 0.893, 0.30]], philosopher: [[1, 0.858, 0.292, 0.12]], mercury: [[2, 0.655, 0.652, 0.20], [2, 0.725, 0.262, 0.24], [2, 0.60, 0.060, 0.22]], owl: [[2, 0.128, 0.955, 0.20]],
};
const LIFE = `precision highp float; varying vec2 u; uniform float time,kind,seed; void main(){ vec2 q=u*2.-1.; float r=length(q); vec3 c=vec3(0.);
if(kind<.5){ float f=.80+.12*sin(time*7.3)*sin(time*4.1)+.08*sin(time*12.7); c=vec3(1.,.62,.24)*exp(-r*r*3.2)*.62*f+vec3(1.,.86,.55)*exp(-dot(q*vec2(9.,4.6)-vec2(.25*sin(time*5.),.0),q*vec2(9.,4.6)))*.9*f; }
else if(kind<1.5){ float g=fract(sin(floor((q.y*.5+.5+time*.9)*46.)*91.7)*437.5); c=vec3(1.,.90,.72)*exp(-q.x*q.x*420.)*smoothstep(1.,.7,abs(q.y))*(.35+.5*g); }
else { float t=fract(time*.11+seed); float s=smoothstep(0.,.05,t)*smoothstep(.16,.06,t); float a=exp(-abs(q.x)*22.)*exp(-abs(q.y)*3.2)+exp(-abs(q.y)*22.)*exp(-abs(q.x)*3.2)+exp(-r*r*60.); c=vec3(1.,.93,.74)*a*s; }
gl_FragColor=vec4(c*smoothstep(1.,.75,r),0.); }`;
interface Statue { plate: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; shade: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; life: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[]; shown: number }

const lathe = (points: [number, number][], n = 28) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), n);

export class Hall implements Place {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  private ring = new T.Group();
  private stops: { stop: Stop; bay: T.Group; statue?: Statue; aura: T.Sprite; flames: T.Sprite[]; asked: boolean; seen: number }[] = [];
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
  private haze = drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "rgba(255,214,150,.85)"); r.addColorStop(0.45, "rgba(255,186,110,.34)"); r.addColorStop(1, "rgba(255,170,90,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  private square = new T.PlaneGeometry(1, 1);
  private bays = 0;
  private radius = 7;
  private day = false;
  private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
    this.scene.add(this.ring, this.beamed, this.air);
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
    const wall = mat(stone("pavonazzetto", 0.32), 0.42), white = mat(stone("carrara", 0.5), 0.5), dark = mat(stone("porphyry", 2.4), 0.5, { side: T.DoubleSide, color: 0x8d7c82 }), shaft = mat(stone("giallo", 1), 0.26);
    const spin = new T.Matrix4(), all = (g: T.BufferGeometry, m: T.Material, angle = 0, from = R) => {
      const mesh = new T.InstancedMesh(g, m, n);
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, spin.makeRotationY(-(i + angle) * step).multiply(new T.Matrix4().makeTranslation(0, 0, -from)));
      mesh.frustumCulled = false;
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
    floor.rotation.x = -Math.PI / 2; this.ring.add(floor);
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
    for (const s of this.stops) this.ring.remove(s.bay);
    const step = (Math.PI * 2) / this.bays, bronze = new T.MeshStandardMaterial({ color: 0x8a6538, roughness: 0.38, metalness: 0.75 }), green = new T.MeshStandardMaterial({ map: stone("verde", 0.7), roughness: 0.32 });
    const lamp = lathe([[0, 0], [0.075, 0], [0.06, 0.02], [0.105, 0.05], [0.12, 0.085], [0.10, 0.115], [0.035, 0.125], [0, 0.125]], 20); lamp.scale(1, 1, 1.25);
    this.stops = stops.map((stop, i) => {
      const bay = new T.Group(), front = -(this.radius - 0.62);
      bay.rotation.y = -i * step;
      // A low plinth with the number of the field, inlaid in gold
      const face = new T.MeshStandardMaterial({ roughness: 0.36, map: drawn(512, 104, (g) => {
        g.fillStyle = g.createPattern(stone("verde").image as HTMLCanvasElement, "repeat")!; g.fillRect(0, 0, 512, 104);
        g.strokeStyle = "#c99b4c"; g.lineWidth = 3; g.strokeRect(12, 12, 488, 80);
        g.font = "62px Marcellus, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f3cf86"; g.fillText(stop.numeral, 256, 56);
        const w = g.measureText(stop.numeral).width / 2 + 26; g.fillStyle = "#c99b4c"; for (const x of [-1, 1]) { g.save(); g.translate(256 + x * w, 53); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); }
      }) });
      const plinth = new T.Mesh(new T.BoxGeometry(2.06, PLINTH, 0.86), [green, green, green, green, face, green]);
      plinth.position.set(0, LEDGE + PLINTH / 2, front); bay.add(plinth);
      const aura = new T.Sprite(new T.SpriteMaterial({ map: this.haze, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      aura.position.set(0, LEDGE + PLINTH + 1.75, front - 0.35); aura.scale.set(3.5, 4.4, 1); aura.renderOrder = 1; bay.add(aura);
      const flames = stop.books.map((_, k) => {
        const x = (k % 2 ? 1 : -1) * (1.24 + Math.floor(k / 2) * 0.22), z = front + 0.30 - Math.floor(k / 2) * 0.06;
        const body = new T.Mesh(lamp, bronze); body.position.set(x, LEDGE, z); bay.add(body);
        const f = new T.Sprite(new T.SpriteMaterial({ map: this.flame, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        f.center.set(0.5, 0.18); f.position.set(x, LEDGE + 0.13, z + 0.05); f.renderOrder = 5; bay.add(f);
        return f;
      });
      this.ring.add(bay);
      return { stop, bay, aura, flames, asked: false, seen: stop.light };
    });
  }

  private dress(): void {
    const d = this.day;
    this.scene.background = null;
    this.air.color.set(d ? 0xf4efe9 : 0x7a6a92); this.air.groundColor.set(d ? 0xb99a86 : 0x5a3434); this.air.intensity = d ? 1.75 : 1.05;
    (this.beam.material.uniforms.tint.value as T.Color).set(d ? 0xffeccd : 0xffc988);
    this.sun.color.set(d ? 0xfff1dc : 0xffd6a0);
    this.eye.material.color.set(d ? 0xdcecff : 0x16245a);
  }

  private fetch(i: number): void {
    const s = this.stops[i];
    if (!s || s.asked || !s.stop.figure) return;
    s.asked = true;
    const load = (end: string) => new T.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}hall/${s.stop.figure}${end}.webp`);
    void Promise.all([load(""), load("-relief")]).then(([map, relief]) => {
      for (const t of [map, relief]) { t.colorSpace = T.NoColorSpace; t.anisotropy = 4; }
      map.premultiplyAlpha = true; map.needsUpdate = true;
      const img = map.image as HTMLImageElement, wide = img.width / img.height, h = Math.min(TALL, WIDE / wide), w = h * wide, z = -(this.radius - 0.62), foot = LEDGE + PLINTH - 0.02;
      const put = (m: T.ShaderMaterial, order: number, x: number, y: number, at: number, sx: number, sy: number) => { const q = new T.Mesh(this.square, m); q.position.set(x, y, at); q.scale.set(sx, sy, 1); q.renderOrder = order; s.bay.add(q); return q; };
      const clear = { transparent: true, depthWrite: false, vertexShader: MARBLE.vertexShader };
      const shade = put(new T.ShaderMaterial({ ...clear, fragmentShader: SHADE, uniforms: { map: { value: map }, show: { value: 0 } } }), 2, 0.2, foot + h / 2 - 0.04, z - 0.42, w * 1.34, h * 1.34);
      const plate = put(new T.ShaderMaterial({ ...clear, fragmentShader: MARBLE.fragmentShader, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { map: { value: map }, relief: { value: relief }, lamp: { value: new T.Vector3(-0.5, 0.7, 0.8) }, lit: { value: 0 }, show: { value: 0 } } }), 3, 0, foot + h / 2, z + 0.06, w, h);
      const life = (ALIVE[s.stop.figure] ?? []).map(([kind, x, y, size], k) => put(new T.ShaderMaterial({ ...clear, fragmentShader: LIFE, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { time: { value: 0 }, kind: { value: kind }, seed: { value: k * 0.37 } } }), 4, (x - 0.5) * w, foot + y * h, z + 0.08, kind === 1 ? size * 0.5 : size * 1.6, size * 1.6));
      s.statue = { plate, shade, life, shown: 0 };
      this.changed();
    }, () => { s.asked = false; });
  }

  frame(f: Frame): void {
    const n = this.stops.length, step = (Math.PI * 2) / this.bays;
    if (!n) return;
    const here = ((Math.round(f.at) % n) + n) % n;
    for (const i of f.near > 0.5 || f.room ? [here] : [here, (here + 1) % n, (here + n - 1) % n]) this.fetch(i);
    const yaw = -f.at * step, out = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), near = ease(f.near), up = ease(f.away);
    // The whole statue is always in view. Stepping closer, or into the reading room, only brings it a little nearer.
    // On a tall screen it steps back until the arms fit, and looks lower, so the statue stands in the upper half.
    const fits = (WIDE * 1.10) / (2 * Math.tan((17 * Math.PI) / 180) * this.camera.aspect), far = Math.max(mix(7.35, 6.85, near), fits), high = 2 * far * Math.tan((17 * Math.PI) / 180);
    const stand = this.radius - 0.6 - far, eye = mix(2.5, 4.62 - high / 2, f.room), aim = eye;
    this.camera.fov = 34;
    this.camera.position.copy(out).multiplyScalar(stand * (1 - up)); this.camera.position.y = eye + up * (HEIGHT + 4);
    this.camera.rotation.set(Math.atan2(aim - eye, 7) + up * 1.5, yaw, 0, "YXZ");

    this.beamed.rotation.y = yaw;
    // The light comes from where the sun would be. Drag across a statue and it follows your hand.
    const side = mix(-1, 1, f.hour) * 2.2 + Math.sin(f.spin) * 3.4, from = new T.Vector3(side, 8.6, -(this.radius - 5.2)), to = new T.Vector3(0, 2.35, -(this.radius - 0.5));
    this.sun.position.copy(from); this.sun.target.position.copy(to);
    const s = this.stops[here];
    for (const x of this.stops) x.seen += (x.stop.light - x.seen) * Math.min(1, f.dt * 1.8);
    const lit = f.room ? f.lit : s.seen, settled = 1 - Math.min(1, Math.abs(f.at - Math.round(f.at)) * 1.7), power = (f.room ? mix(0.48, 1, lit) : mix(0.66, 1, lit)) * (0.45 + 0.55 * settled);
    this.sun.intensity = (this.day && !f.room ? 4.6 : 6.6) * power;
    this.beam.material.uniforms.power.value = (this.day && !f.room ? 0.16 : 0.13) * power * (1 - up) * (1 - near * 0.4); this.beam.material.uniforms.time.value = this.dust.material.uniforms.time.value = f.t; this.dust.material.uniforms.size.value = f.pixels;
    const mid = from.clone().add(to).multiplyScalar(0.5), long = from.distanceTo(to) + 1;
    for (const o of [this.beam, this.dust]) { o.position.copy(mid); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), from.clone().sub(to).normalize()); o.scale.set(1, long, 1); }

    this.air.intensity = mix(this.day ? 1.75 : 1.05, mix(0.5, 0.8, f.lit), f.room);
    const lamp = new T.Vector3(side * 0.30 + 0.10 * Math.sin(f.t * 0.35), 0.78 + 0.05 * Math.sin(f.t * 0.27), 0.72);
    let fire = 0;
    this.stops.forEach((x, i) => {
      const away = Math.min(Math.abs(i - f.at), n - Math.abs(i - f.at)), l = i === here && f.room ? f.lit : x.seen;
      x.bay.visible = away < 1.6;
      if (!x.bay.visible) return;
      if (x.statue) {
        const p = x.statue;
        p.shown = Math.min(1, p.shown + f.dt * 3);
        const u = p.plate.material.uniforms;
        (u.lamp.value as T.Vector3).copy(lamp); u.lit.value = l; u.show.value = ease(p.shown);
        // In the reading room the marble starts in the dusk and ends in full light.
        if (f.room && i === here) u.lit.value = mix(-0.5, 1, l ** 0.7);
        p.shade.material.uniforms.show.value = ease(p.shown) * 0.9; p.shade.position.x = -lamp.x * 0.42;
        for (const q of p.life) { q.material.uniforms.time.value = f.t; q.visible = p.shown > 0.6; }
      }
      (x.aura.material as T.SpriteMaterial).opacity = (f.room ? mix(0.14, 0.55, l) : mix(0.18, 0.62, l)) * (this.day && !f.room ? 0.75 : 1);
      x.flames.forEach((flame, k) => {
        const b = x.stop.books[k], burn = b.read >= 1 ? 1 : b.open ? 0.42 + 0.3 * b.read : 0;
        flame.visible = burn > 0 && !(f.room > 0.5 && i !== here);
        const flicker = 1 + 0.10 * Math.sin(f.t * 9 + k * 2 + i) * Math.sin(f.t * 5.3 + i * 3);
        flame.scale.set(0.19 * burn ** 0.5 * (2 - flicker), 0.34 * burn ** 0.5 * flicker, 1);
        if (i === here) fire += burn * flicker;
      });
    });
    this.glow.position.set(0.5, 1.35, -(this.radius - 1.4));
    this.glow.intensity = f.room ? mix(1.4, 3.6, f.lit) : 0.5 + fire * 1.4;
  }
  resize(aspect: number): void { this.camera.aspect = aspect; }
}
