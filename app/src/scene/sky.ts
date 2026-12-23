import * as T from "three";
import { ZODIAC } from "../figures.tsx";
import { ease, mix, type Frame, type Place, type Stop } from "./place.ts";
import { drawn } from "./stone.ts";

/*
 * The night sky, level with the zodiac, with one light for each field. The stars are the real ones. A planet is new
 * when its field is untouched and full when you have read it and answered it. Its moons are the field's books.
 */
const NOISE = `
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
/** Painted by `art/planets.mjs`. */
const BODY: Record<string, string> = { janus: "moon", mercury: "mercury", pair: "venus", caesar: "earth", torso: "mars", armillary: "jupiter", philosopher: "saturn", owl: "uranus", veiled: "neptune", apollo: "sun" };
const KINDS = ["moon", "mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune", "sun"];

const GLOBE = {
  vertexShader: "varying vec3 o,n,v; void main(){ o=normalize(position); n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }",
  fragmentShader: `precision highp float; varying vec3 o,n,v; uniform sampler2D map,rough; uniform vec3 sun,air; uniform float turn,relief,own; uniform mat3 basis;
vec2 at(vec3 p){ return vec2(fract((atan(p.x,p.z)+turn)/6.2831853+.5),asin(clamp(p.y,-1.,1.))/3.14159265+.5); }
float high(vec3 p){ return texture2D(rough,at(normalize(p))).r; }
void main(){ vec3 p=normalize(o); vec3 s=texture2D(map,at(p)).rgb; vec3 N=normalize(n); vec3 e=normalize(cross(vec3(0.,1.,.001),p)), u=cross(p,e); float d=.006; vec3 bump=N; if(relief>0.) bump=normalize(N-basis*(e*(high(p+e*d)-high(p-e*d))+u*(high(p+u*d)-high(p-u*d)))*relief*1.6);
float w=dot(bump,sun), g=dot(N,sun); float day=smoothstep(-.06,.62,w)*smoothstep(-.16,.10,g); float f=1.-max(dot(N,v),0.);
vec3 c=pow(s,vec3(2.2)); vec3 lit=c*(day*1.45+.012); lit+=air*pow(f,2.6)*(.10+1.5*smoothstep(-.35,.6,g)); lit+=vec3(.62,.70,1.)*smoothstep(.80,1.,f)*.10; lit=mix(lit,c*1.9*(1.-.45*f*f),own);
gl_FragColor=vec4(lit,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
};
const flat = (fragmentShader: string, uniforms: Record<string, T.IUniform>, blending: T.Blending = T.AdditiveBlending) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending, uniforms, fragmentShader: `precision highp float; varying vec2 q; ${fragmentShader}`,
  // Always turned to face you
  vertexShader: "varying vec2 q; void main(){ q=uv*2.-1.; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); m.xy+=position.xy*s; gl_Position=projectionMatrix*m; }",
});

interface Body {
  stop: Stop; group: T.Group; globe?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; ring?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  corona?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; shade?: T.Mesh; star?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  moons: { globe: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; halo: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; orbit: T.Group; far: number; start: number }[];
  painted: boolean; seen: number;
}

export class Sky implements Place {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(38, 1, 0.1, 200);
  private bodies: Body[] = [];
  private changed: () => void;
  private stars: T.Points<T.BufferGeometry, T.ShaderMaterial>; private dome = new T.Group(); private far = 7.6;
  private maps = new Map<string, T.Texture>();
  private round = new T.SphereGeometry(1, 72, 48); private small = new T.SphereGeometry(1, 28, 18); private board = new T.PlaneGeometry(2, 2);

  constructor(changed: () => void) {
    this.changed = changed;
    this.stars = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, size: { value: 1 } },
      vertexShader: "attribute vec2 look; uniform float time,size; varying vec3 c; varying float s; void main(){ float m=look.x*7.5-1.5, b=look.y*2.55-.4; float f=pow(2.512,-m*.62); c=mix(mix(vec3(.62,.74,1.),vec3(1.,.97,.92),smoothstep(-.2,.6,b)),vec3(1.,.66,.42),smoothstep(.7,1.8,b)); float w=.86+.14*sin(time*(1.1+fract(look.x*91.)*2.)+position.x*90.); s=clamp(4.2*pow(f,.44)+2.1,2.6,13.); c*=min(1.8,.50+f*2.8)*w; vec4 p=modelViewMatrix*vec4(position*90.,1.); gl_PointSize=s*size; gl_Position=projectionMatrix*p; }",
      fragmentShader: "varying vec3 c; varying float s; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=length(q); float k=exp(-d*d*5.)+(s>4.?.35*exp(-abs(q.x)*14.)*exp(-abs(q.y)*2.6)+.35*exp(-abs(q.y)*14.)*exp(-abs(q.x)*2.6):0.); gl_FragColor=vec4(c*k*smoothstep(1.,.75,d),1.); }",
    }));
    this.stars.frustumCulled = false;
    const back = new T.Mesh(new T.SphereGeometry(120, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: { map: { value: this.picture("galaxy") } },
      vertexShader: "varying vec3 o; void main(){ o=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec3 o; uniform sampler2D map; void main(){ vec3 p=normalize(o); gl_FragColor=vec4(pow(texture2D(map,vec2(atan(p.x,p.z)/6.2831853+.5,asin(p.y)/3.14159265+.5)).rgb,vec3(2.2))*.30,1.);\n#include <colorspace_fragment>\n}",
    }));
    this.dome.add(back, this.stars);
    this.scene.add(this.dome);
    void this.load();
    this.dial();
  }
  private picture(name: string): T.Texture {
    let t = this.maps.get(name);
    if (!t) {
      t = new T.TextureLoader().load(`${import.meta.env.BASE_URL}sky/${name}.webp`, () => this.changed());
      t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping;
      this.maps.set(name, t);
    }
    return t;
  }

  private async load(): Promise<void> {
    const sky = await fetch(`${import.meta.env.BASE_URL}sky/stars.bin`).then((r) => r.arrayBuffer());
    const [n, own, rest] = new Uint32Array(sky, 0, 3), at = new Float32Array(n * 3), look = new Float32Array(n * 2), raw = new DataView(sky);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) at[i * 3 + k] = raw.getInt16(12 + i * 8 + k * 2, true) / 32767; look[i * 2] = raw.getUint8(18 + i * 8) / 255; look[i * 2 + 1] = raw.getUint8(19 + i * 8) / 255; }
    this.stars.geometry.setAttribute("position", new T.BufferAttribute(at, 3)); this.stars.geometry.setAttribute("look", new T.BufferAttribute(look, 2));
    const lines = (from: number, count: number, color: number, opacity: number) => {
      const p = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) p[i] = (raw.getInt16(12 + n * 8 + from * 6 + i * 2, true) / 32767) * 88;
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3));
      this.dome.add(new T.LineSegments(g, new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })));
    };
    lines(0, own, 0xd9b777, 0.55); lines(own, rest, 0x7f95d8, 0.16);
    this.changed();
  }

  /** The great ring of the zodiac, cut like the scale of an astrolabe. */
  private dial(): void {
    const at: number[] = [], add = (a: number, r1: number, y1: number, r2: number, y2: number, b = a) => at.push(-Math.sin(a) * r1, y1, -Math.cos(a) * r1, -Math.sin(b) * r2, y2, -Math.cos(b) * r2);
    const R = 9.4, Y = -2.05, d = Math.PI / 180;
    for (let i = 0; i < 360; i++) {
      add(i * d, R, Y, R, Y, (i + 1) * d); add(i * d, R - 1.35, Y - 0.08, R - 1.35, Y - 0.08, (i + 1) * d);
      add(i * d, R, Y, R - (i % 30 === 0 ? 1.35 : i % 10 === 0 ? 0.42 : i % 5 === 0 ? 0.28 : 0.15), Y - (i % 30 === 0 ? 0.08 : 0.02));
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
    this.scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xd9b777, transparent: true, opacity: 0.62, depthWrite: false })));
    ZODIAC.forEach(([, path], i) => {
      const a = (i * 30 + 15) * d, m = new T.Mesh(new T.PlaneGeometry(0.82, 0.82), new T.MeshBasicMaterial({ map: this.sign(path), transparent: true, depthWrite: false, color: 0xe9cf98 }));
      m.position.set(-Math.sin(a) * (R - 0.74), Y - 0.05, -Math.cos(a) * (R - 0.74)); m.rotation.set(0, a, 0); m.rotateX(-0.95);
      this.scene.add(m);
    });
  }
  private sign(path: string): T.CanvasTexture {
    return drawn(128, 128, (g) => { g.scale(128 / 24, 128 / 24); g.strokeStyle = "#fff"; g.lineWidth = 1.25; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(path)); });
  }

  set(stops: Stop[]): void {
    const same = this.bodies.length === stops.length && this.bodies.every((b, i) => b.stop.figure === stops[i].figure && b.stop.books.length === stops[i].books.length);
    if (same) { this.bodies.forEach((b, i) => { b.stop = stops[i]; }); return; }
    for (const b of this.bodies) this.scene.remove(b.group);
    this.bodies = stops.map((stop, i) => this.body(stop, i, Math.max(8, stops.length)));
  }
  private globe(map: T.Texture | null, air: number, relief: number, geometry: T.BufferGeometry): T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
    return new T.Mesh(geometry, new T.ShaderMaterial({ ...GLOBE, uniforms: { map: { value: map }, rough: { value: null }, sun: { value: new T.Vector3(0, 0, 1) }, air: { value: new T.Color(air) }, turn: { value: 0 }, relief: { value: relief }, own: { value: 0 }, basis: { value: new T.Matrix3() } } }));
  }
  private body(stop: Stop, i: number, n: number): Body {
    const group = new T.Group(), a = (i / n) * Math.PI * 2;
    group.position.set(Math.sin(a) * this.far, 0, -Math.cos(a) * this.far); group.rotation.y = -a;
    this.scene.add(group);
    const b: Body = { stop, group, moons: [], painted: false, seen: stop.light }, kind = KINDS.indexOf(BODY[stop.figure]);
    if (kind < 0) {
      b.star = new T.Mesh(this.board, flat("uniform float lit,time; void main(){ float r=length(q); vec2 a=abs(q); vec2 e=abs(mat2(.7071,-.7071,.7071,.7071)*q); float l=.30+.70*lit; float core=.020/(r*r+.006); float ray=.0065/(a.x+.004)*exp(-a.y*mix(7.,2.3,lit))+.0055/(a.y+.004)*exp(-a.x*mix(8.5,3.2,lit)); float two=(.0028/(e.x+.004)*exp(-e.y*6.)+.0028/(e.y+.004)*exp(-e.x*6.)); float s=.95+.05*sin(time*1.7); vec3 c=mix(vec3(1.,.82,.52),vec3(1.,.97,.90),exp(-r*5.)); gl_FragColor=vec4(c*(core+ray+two)*l*s*smoothstep(1.,.55,r),1.); }", { lit: { value: 0 }, time: { value: 0 } }));
      b.star.scale.setScalar(2.5); group.add(b.star);
    } else {
      const air = [0x8f98b8, 0x9a8a78, 0xffe0a4, 0x7fb4ff, 0xff9a68, 0xe8c49a, 0xf0d49a, 0xa8f0f4, 0x7aa4ff, 0xffb050][kind];
      b.globe = this.globe(null, air, kind === 0 || kind === 1 ? 2.4 : kind === 4 ? 1.7 : kind === 3 ? 0.5 : 0, this.round);
      const size = kind === 6 ? 0.82 : kind === 5 ? 1.22 : kind === 9 ? 1.02 : 1.08;
      b.globe.scale.setScalar(size); b.globe.rotation.z = [0.03, 0, 0.05, 0.41, 0.44, 0.05, 0, 1.45, 0.49, 0.12][kind]; b.globe.visible = false;
      group.add(b.globe);
      if (kind === 6) {
        b.ring = new T.Mesh(new T.RingGeometry(1.03, 1.98, 120, 1), new T.ShaderMaterial({
          side: T.DoubleSide, transparent: true, uniforms: { sun: { value: new T.Vector3() }, lit: { value: 0 } },
          vertexShader: "varying vec3 o; void main(){ o=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
          fragmentShader: `varying vec3 o; uniform float lit; ${NOISE} void main(){ float r=length(o.xy); float t=(r-1.03)/.95; float b=.55+.45*noise(vec3(t*46.,1.,1.))*(.7+.3*noise(vec3(t*170.,3.,1.))); float gap=smoothstep(.0,.012,abs(t-.63)-.022); float a=b*gap*smoothstep(0.,.08,t)*smoothstep(1.,.95,t)*mix(.45,1.,smoothstep(.12,.34,t)); vec3 c=mix(vec3(.55,.40,.24),vec3(.96,.84,.62),b); gl_FragColor=vec4(c*(.10+.95*lit),a*(.35+.62*lit));\n#include <colorspace_fragment>\n}`,
        }));
        b.ring.rotation.set(-1.22, 0.30, 0, "YXZ"); group.add(b.ring);
      }
      if (kind === 9) {
        b.corona = new T.Mesh(this.board, flat(`${NOISE} uniform float lit,time; void main(){ float r=length(q)*3.1; float a=atan(q.y,q.x); vec2 u=q/max(length(q),.001); float s=.55+.9*pow(noise(vec3(u*3.2,time*.03)),1.5)+.5*pow(noise(vec3(u*9.,2.+time*.02)),2.); float k=exp(-(r-1.)*mix(2.0,2.7,lit))*step(.97,r)*s; float g=exp(-(r-1.)*1.15)*.20; gl_FragColor=vec4(mix(vec3(.86,.90,1.),vec3(1.,.72,.36),lit*.85)*(k*.95+g*step(.97,r))*smoothstep(1.,.6,length(q)),1.); }`, { lit: { value: 0 }, time: { value: 0 } }));
        b.corona.scale.setScalar(1.02 * 3.1); b.corona.renderOrder = 1; group.add(b.corona);
        b.shade = new T.Mesh(this.round, new T.MeshBasicMaterial({ color: 0x04071a })); b.shade.scale.setScalar(1.035); group.add(b.shade);
      }
    }
    const inner = kind === 6 ? 2.15 : 1.62;
    stop.books.forEach((book, k) => {
      const far = inner + k * Math.min(0.36, 1.1 / Math.max(1, stop.books.length - 1)), orbit = new T.Group();
      const tint = drawn(8, 4, (g) => { g.fillStyle = book.color; g.fillRect(0, 0, 8, 4); g.fillStyle = "rgba(255,255,255,.34)"; g.fillRect(0, 0, 8, 4); });
      tint.colorSpace = T.NoColorSpace;
      const m = this.globe(tint, 0xc9d4ff, 0, this.small); m.scale.setScalar(Math.min(0.165, 0.085 + book.pages / 6500));
      const halo = new T.Mesh(this.board, flat("uniform float on; uniform vec3 c; void main(){ float r=length(q); gl_FragColor=vec4(c*on*(.9*exp(-r*r*9.)+.10/(abs(r-.62)*18.+.25)*step(on,.75))*smoothstep(1.,.7,r),1.); }", { on: { value: 0 }, c: { value: new T.Color(0xffe2ae) } }));
      halo.scale.setScalar(m.scale.x * 3.6);
      const line = new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, j) => new T.Vector3(Math.cos((j / 128) * 6.2832) * far, 0, Math.sin((j / 128) * 6.2832) * far))), new T.LineBasicMaterial({ color: 0xd9b777, transparent: true, opacity: 0.42, depthWrite: false }));
      orbit.rotation.set(0.30 + k * 0.05, 0, -0.20 + k * 0.07);
      orbit.add(line, m, halo); group.add(orbit);
      b.moons.push({ globe: m, halo, orbit, far, start: 0.9 + k * 2.3 + i });
    });
    return b;
  }
  private dress(b: Body): void {
    if (b.painted || !b.globe) return;
    b.painted = true;
    const name = BODY[b.stop.figure], u = b.globe.material.uniforms;
    u.map.value = this.picture(name);
    if (u.relief.value > 0) u.rough.value = this.picture(`${name}-relief`);
    b.globe.visible = true;
  }

  frame(f: Frame): void {
    const n = this.bodies.length, slots = Math.max(8, n), step = (Math.PI * 2) / slots;
    if (!n) return;
    const here = ((Math.round(f.at) % n) + n) % n, a = f.at * step, near = ease(f.near), up = ease(f.away);
    const stand = mix(mix(0, 2.6, near), 1.4, f.room);
    this.camera.position.set(Math.sin(a) * stand, mix(0.42, 0.30, near) - up * 5, -Math.cos(a) * stand);
    this.camera.rotation.set(-0.075 - near * 0.01 + (f.room ? -0.13 : 0) + up * 1.35 + f.lean[1] * 0.02, -a + f.lean[0] * 0.05, 0, "YXZ");
    this.camera.updateMatrixWorld();
    this.dome.position.copy(this.camera.position);
    this.dome.rotation.y = f.room * f.lit * 0.5;
    this.stars.material.uniforms.time.value = f.t; this.stars.material.uniforms.size.value = f.pixels;
    this.bodies.forEach((b, i) => {
      const away = Math.min(Math.abs(i - f.at), n - Math.abs(i - f.at));
      b.group.visible = away < (f.near > 0.5 || f.room ? 0.9 : 1.9);
      if (!b.group.visible) return;
      this.dress(b);
      b.seen += (b.stop.light - b.seen) * Math.min(1, f.dt * 1.8);
      const lit = f.room && i === here ? f.lit : b.seen;
      // New to full. The light comes from the right while it grows, as it does for the moon in the north.
      const phase = Math.PI * (1 - mix(0.045, 0.94, lit)), sun = new T.Vector3(Math.sin(phase), 0.10, Math.cos(phase)).normalize();
      if (b.globe) {
        const u = b.globe.material.uniforms;
        (u.sun.value as T.Vector3).copy(sun); u.turn.value = f.t * 0.035 + (i === here ? f.spin : 0) * 0.8 + i;
        u.basis.value.getNormalMatrix(new T.Matrix4().multiplyMatrices(this.camera.matrixWorldInverse, b.globe.matrixWorld));
        if (b.corona) {
          u.own.value = 1; b.corona.material.uniforms.lit.value = lit; b.corona.material.uniforms.time.value = f.t;
          b.shade!.position.set(-2.75 * lit ** 0.9 - 0.02, 0.55 * lit, 1.15); b.shade!.scale.setScalar(0.905); b.shade!.visible = lit < 0.985;
        }
      }
      if (b.ring) b.ring.material.uniforms.lit.value = lit;
      if (b.star) { b.star.material.uniforms.lit.value = lit; b.star.material.uniforms.time.value = f.t; }
      b.moons.forEach((m, k) => {
        const book = b.stop.books[k], t = m.start + f.t * 0.10 / (1 + k * 0.4) + (i === here ? f.spin : 0) * 0.6;
        m.globe.position.set(Math.cos(t) * m.far, 0, Math.sin(t) * m.far); m.halo.position.copy(m.globe.position);
        const p = Math.PI * (1 - mix(0.05, 0.95, book.read));
        (m.globe.material.uniforms.sun.value as T.Vector3).set(Math.sin(p), 0.1, Math.cos(p)).normalize();
        m.halo.material.uniforms.on.value = book.read >= 1 ? 1 : book.open ? 0.45 + 0.2 * Math.sin(f.t * 2.2) : 0;
        m.orbit.visible = !(f.room && f.lit < 0.02);
      });
    });
  }
  resize(aspect: number): void { this.camera.aspect = aspect; }
}
