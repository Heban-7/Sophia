import * as T from "three";
import { bodyFile } from "./bodies.ts";
import { skyPicture } from "./draw.ts";
import { LOOKS, NEW, NOISE, QUAD, RING, WHEEL, type Look } from "./heavens.ts";
import { ease, mix, type Frame, type Place, type Stop } from "./place.ts";

/*
 * The night sky, made from the reader's own pictures. Each field is a planet inside a great golden zodiac, which turns
 * like a dial as you swipe. The pictures are still, so the life in them is drawn: clouds stream, the sun breathes, the
 * moon rocks as it really does. The field's books are small moons with trails of light.
 */
const BODY = `precision highp float; varying vec2 q; uniform sampler2D map; uniform vec3 disc,glow,storm,tint; uniform float time,kind,tilt,pace,halo,lit,show,rings,spin,span; ${NOISE}
vec3 at(vec2 p){ return texture2D(map,disc.xy+p*disc.z).rgb; }
void main(){ vec2 p=q*span; float r=length(p); float c=cos(tilt),s=sin(tilt); mat2 to=mat2(c,-s,s,c), back=mat2(c,s,-s,c);
float w=fwidth(r)*1.2; float in_=1.-smoothstep(1.-w*2.,1.,r); vec3 o; vec2 a=to*p; float z=sqrt(max(0.,1.-min(r,1.)*min(r,1.)));
if(kind<.5){ // Solid ground: the whole ball rocks slowly, and follows the finger
  float t=(.075*sin(time*.21*pace)+clamp(spin,-1.,1.)*.30)*smoothstep(1.,.86,r); vec3 b=vec3(a.x*cos(t)+z*sin(t),a.y,z*cos(t)-a.x*sin(t)); vec2 m=b.xy/max(1.,length(b.xy)*1.004); o=r<1.?at(back*m):at(p); }
else if(kind<1.5){ // Clouds: two copies stream along, and each fades out before it has gone too far
  float band=sin(a.y*9.+1.3)*.55+sin(a.y*21.)*.25+.62; vec2 v=vec2(band,.10*sin(a.x*5.+a.y*7.))*z*.115;
  vec2 d=a-storm.xy; float k=storm.z>0.?exp(-dot(d*vec2(1.,1.5),d*vec2(1.,1.5))/(storm.z*storm.z)):0.; v=mix(v,vec2(-d.y*1.4,d.x*.8)*.55,k); v*=smoothstep(1.,.80,r); v.x*=1.; float push=clamp(spin,-1.,1.)*.10*z*smoothstep(1.,.8,r);
  float t=time*.052*pace, f1=fract(t), f2=fract(t+.5), n=.35*noise(a*3.1); f1=fract(t+n); f2=fract(t+n+.5); vec2 p1=a-v*(f1-.5)*2.-vec2(push,0.), p2=a-v*(f2-.5)*2.-vec2(push,0.);
  o=mix(at(back*p1),at(back*p2),abs(f1-.5)*2.); }
else { // Fire: it boils, and what leaps out of it sways
  float t=time*.11*pace; vec2 n1=vec2(noise(p*3.2+t),noise(p*3.2+31.-t))-.5, n2=vec2(noise(p*6.6-t*1.4+7.),noise(p*6.6+t*1.3+19.))-.5; vec2 v=(n1*.085+n2*.034)*mix(1.,.55,smoothstep(.9,1.3,r)); vec2 m=p*(1.-.012*sin(time*.7+noise(p*2.)*6.)*smoothstep(.95,1.5,r))+v*smoothstep(.0,.25,r); m=mix(m,p,smoothstep(1.18,1.34,r)*.6);
  o=at(m)*(1.+.10*sin(time*.53)+.12*(noise(p*2.4+t*1.7)-.5)); }
o=mix(o,vec3(dot(o,vec3(.3,.5,.2)))*tint*1.5,step(.001,tint.r));
// A field that is not read yet is a little dimmer on one side. It is never dark.
float shade=1.-(1.-lit)*.40*smoothstep(-.35,.95,dot(p,vec2(.86,-.42)))*step(kind,1.5); o*=mix(1.,shade,in_)*(kind>1.5?mix(.82,1.08,lit):mix(.96,1.06,lit));
float out_=1.-in_, lum=max(o.r,max(o.g,o.b)), al=in_; if(rings>.5){ al=max(al,smoothstep(.035,.20,lum)); o*=1.+out_*.35*pow(noise(vec2(atan(p.y,p.x)*9.-time*.25,r*13.)),3.); }
vec2 e=abs(q); float edge=smoothstep(1.,.90,max(e.x,e.y)); o*=mix(edge,1.,in_); al*=mix(edge,1.,in_);
float g=exp(-max(r-1.,0.)*3.1)*.30+exp(-max(r-1.,0.)*11.)*.34; o+=glow*g*halo*mix(.62,1.1,lit)*out_*(.93+.07*sin(time*.6))*smoothstep(1.,.5,length(q));
gl_FragColor=vec4(o*show,al*show); }`;

/** A trail of light that runs behind a moon along its path. Half is drawn behind the planet and half in front. */
const TRAIL = `precision highp float; varying vec2 q; uniform float angle,far,front,show,on; uniform vec3 color; void main(){ if((q.y<0.)!=(front>.5)) discard; float r=length(q)*1.12; float d=abs(r-1.), w=fwidth(r); float a=mod(angle-atan(q.y,q.x),6.2831853); float t=exp(-a*1.05); float line=smoothstep(w*1.6,0.,d)*(.13+.95*t)+exp(-d*d*900.)*t*.35*on; gl_FragColor=vec4(mix(vec3(.93,.80,.56),color,t*.55)*line*show,0.); }`;
const MOON = `precision highp float; varying vec2 q; uniform vec3 color; uniform float read,open,time,show; ${NOISE} void main(){ vec2 p=q*3.2; float r=length(p); float w=fwidth(r); float m=1.-smoothstep(1.-w*2.,1.,r); float z=sqrt(max(0.,1.-r*r)); vec3 n=vec3(p,z), L=normalize(vec3(-.55,.6,.62)); float d=max(dot(n,L),0.);
vec3 c=mix(color,vec3(1.),.22)*(.80+.35*noise(p*2.6+time*.12)); vec3 o=c*(.34+1.05*d)+vec3(1.)*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),36.)*.38; o+=color*pow(1.-z,2.6)*.7; o*=mix(.72,1.06,read);
float g=exp(-max(r-1.,0.)*2.3)*(.16+.60*read+.34*open*(.72+.28*sin(time*1.6))); float halo=open*smoothstep(w*2.2,0.,abs(r-1.62-.10*sin(time*1.6)))*.55; vec3 e=mix(color,vec3(1.,.88,.64),.62)*(g+halo)*(1.-m)*smoothstep(3.2,2.,r);
gl_FragColor=vec4((o*m+e)*show,m*show); }`;

interface Moon { ball: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; trails: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[]; far: number; start: number; pace: number }
interface Body { stop: Stop; look: Look; group: T.Group; ball: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; moons: Moon[]; asked: boolean; ready: boolean; shown: number; seen: number }

const DEEP = 7.4;
const over = { transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: QUAD } as const;

export class Sky implements Place {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(36, 1, 0.1, 60);
  private bodies: Body[] = [];
  private square = new T.PlaneGeometry(2, 2);
  private back: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private wheel: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private sparks: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  private before = 0; private speed = 0; private woke = 0;
  private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
    this.back = new T.Mesh(this.square, new T.ShaderMaterial({ depthWrite: false, depthTest: false, transparent: true, uniforms: { map: { value: null }, aspect: { value: 1 }, at: { value: new T.Vector2() }, time: { value: 0 }, show: { value: 0 }, tint: { value: new T.Color(0, 0, 0) } },
      vertexShader: "varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
      // The Milky Way, larger than the window, so that it can glide behind the planets. Its clouds glow a little brighter here and there.
      fragmentShader: `precision highp float; varying vec2 q; uniform sampler2D map; uniform float aspect,time,show; uniform vec2 at; uniform vec3 tint; ${NOISE} void main(){ vec2 k=vec2(min(1.,aspect/.5629),min(1.,.5629/aspect)); k*=.80; vec2 u=vec2(.5,.62)+q*.5*vec2(k.x,min(k.y*1.,.72))+at; u.y=clamp(u.y,.002,.998); vec3 c=texture2D(map,u).rgb; float l=max(c.r,max(c.g,c.b)); c*=1.+.10*(noise(u*3.+time*.03)-.5); c+=tint*(.05+.20*l)*smoothstep(1.3,.1,length(q)); gl_FragColor=vec4(c*show,1.); }` }));
    this.back.frustumCulled = false; this.back.renderOrder = 0;
    this.wheel = new T.Mesh(this.square, new T.ShaderMaterial({ ...over, fragmentShader: RING, uniforms: { map: { value: null }, mid: { value: new T.Vector2(...(WHEEL.disc as [number, number])) }, inner: { value: WHEEL.inner }, outer: { value: WHEEL.outer }, time: { value: 0 }, show: { value: 0 }, turn: { value: 0 } } }));
    this.wheel.renderOrder = 2;
    const n = 80, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); s[i] = Math.random(); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("s", new T.BufferAttribute(s, 1));
    // Dust close by: it slips past faster than the stars, and draws out into streaks when you swipe.
    this.sparks = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, at: { value: 0 }, fast: { value: 0 }, size: { value: 1 }, show: { value: 1 } },
      vertexShader: "attribute float s; uniform float time,at,fast,size,show; varying float o,k; void main(){ float d=.35+.65*position.z; vec2 p=vec2(fract(position.x-at*.33*d+time*.0022*d),fract(position.y+time*.0030*d+.05*sin(time*.05+s*30.)))*2.4-1.2; gl_Position=vec4(p,0.,1.); k=clamp(abs(fast)*1.6*d,0.,1.); gl_PointSize=size*(2.2+5.2*s*s*d)*(1.+k*5.); o=show*(.22+.60*s*s)*(.62+.38*sin(time*(.35+s)+s*50.)); }",
      fragmentShader: "varying float o,k; void main(){ vec2 q=gl_PointCoord*2.-1.; q.y*=1.+k*9.; float r=length(q); gl_FragColor=vec4(vec3(1.,.93,.80)*o*exp(-r*r*4.5)*smoothstep(1.,.6,length(gl_PointCoord*2.-1.)),1.); }" }));
    this.sparks.frustumCulled = false; this.sparks.renderOrder = 1;
    this.scene.add(this.back, this.wheel, this.sparks);
    void Promise.all([skyPicture("nebula"), skyPicture("zodiac", true)]).then(([a, b]) => { this.back.material.uniforms.map.value = a; this.wheel.material.uniforms.map.value = b; this.woke = 0.001; this.changed(); }, () => {});
  }

  set(stops: Stop[]): void {
    const same = this.bodies.length === stops.length && this.bodies.every((b, i) => b.stop.figure === stops[i].figure && b.stop.books.length === stops[i].books.length);
    if (same) { this.bodies.forEach((b, i) => { b.stop = stops[i]; }); return; }
    for (const b of this.bodies) this.scene.remove(b.group);
    this.bodies = stops.map((stop, i) => this.body(stop, i));
  }
  private body(stop: Stop, i: number): Body {
    const look = LOOKS[stop.figure] ?? NEW, group = new T.Group(), reach = 0.5 / look.disc[2];
    const ball = new T.Mesh(this.square, new T.ShaderMaterial({ ...over, fragmentShader: BODY, uniforms: {
      map: { value: null }, disc: { value: new T.Vector3(...look.disc) }, glow: { value: new T.Color(look.glow).convertLinearToSRGB() }, storm: { value: new T.Vector3(...(look.storm ?? [0, 0, 0])) }, tint: { value: look === NEW ? new T.Vector3(0.62, 0.78, 1) : new T.Vector3() },
      time: { value: 0 }, kind: { value: look.kind }, tilt: { value: (look.tilt * Math.PI) / 180 }, pace: { value: look.pace }, halo: { value: look.halo }, lit: { value: 0 }, show: { value: 0 }, rings: { value: look.rings ? 1 : 0 }, spin: { value: 0 }, span: { value: reach * 0.985 },
    } }));
    ball.scale.setScalar(look.size * reach * 0.985); ball.renderOrder = 5; group.add(ball);
    const count = stop.books.length;
    const moons = stop.books.map((book, k): Moon => {
      const far = look.size * 1.22 + 0.18 + k * Math.min(0.2, 0.5 / Math.max(1, count)), color = new T.Color(book.color).convertLinearToSRGB();
      const trails = [0, 1].map((front) => {
        const t = new T.Mesh(this.square, new T.ShaderMaterial({ ...over, side: T.DoubleSide, fragmentShader: TRAIL, uniforms: { angle: { value: 0 }, far: { value: far }, front: { value: front }, show: { value: 0 }, on: { value: 0 }, color: { value: color } } }));
        t.scale.setScalar(far * 1.12); t.rotation.set(-1.19 - k * 0.03, 0.20 - k * 0.12, 0, "ZYX"); t.rotation.z = 0.16 - k * 0.1; t.renderOrder = front ? 7 : 3; group.add(t);
        return t;
      });
      const b = new T.Mesh(this.square, new T.ShaderMaterial({ ...over, fragmentShader: MOON, uniforms: { color: { value: color }, read: { value: 0 }, open: { value: 0 }, time: { value: 0 }, show: { value: 0 } } }));
      b.scale.setScalar(Math.min(0.135, 0.078 + book.pages / 9000) * 3.2); group.add(b);
      return { ball: b, trails, far, start: 0.5 + k * ((Math.PI * 2) / Math.max(1, count)) + i * 1.3, pace: 0.16 / (1 + k * 0.22) };
    });
    group.visible = false; this.scene.add(group);
    return { stop, look, group, ball, moons, asked: false, ready: false, shown: 0, seen: stop.light };
  }

  frame(f: Frame): boolean {
    const n = this.bodies.length;
    if (!n) return false;
    const near = ease(f.near), up = ease(f.away), here = ((Math.round(f.at) % n) + n) % n;
    if (this.woke) this.woke = Math.min(1, this.woke + f.dt * 1.5);
    const show = ease(Math.min(1, this.woke));
    this.speed += ((f.at - this.before) / Math.max(f.dt, 0.004) - this.speed) * Math.min(1, f.dt * 9); if (Math.abs(f.at - this.before) > 2) this.speed = 0; this.before = f.at;

    // On a tall screen it steps back until the planet fits, and the planet stands in the upper half.
    const half = Math.tan((18 * Math.PI) / 180), deep = Math.max(DEEP * mix(1, 0.95, near), 1.46 / (half * this.camera.aspect));
    this.camera.position.set(0, f.room * -0.30 * deep * half, deep);
    this.camera.rotation.set(0, 0, 0);

    // The far sky moves in a slow circle, so it comes round again with the fields.
    const a = (f.at / n) * Math.PI * 2, b = this.back.material.uniforms, look = this.bodies[here].look;
    (b.at.value as T.Vector2).set(Math.sin(a) * 0.085 + 0.006 * Math.sin(f.t * 0.05), -Math.cos(a) * 0.045 - up * 0.10);
    b.time.value = f.t; b.show.value = show;
    const glow = new T.Color(look.glow); (b.tint.value as T.Color).lerp(glow, Math.min(1, f.dt * 2.2));

    // The dial: one swipe is one step of the wheel. It leans a little as it turns, and is always slowly on its way.
    const w = this.wheel, u = w.material.uniforms;
    u.turn.value = -f.at * ((Math.PI * 2) / n) - f.t * 0.012 - f.spin * 0.25 + up * 1.6; u.time.value = f.t; u.show.value = show * mix(1, 0.75, f.room) * (1 - up * 0.6);
    const big = mix(mix(2.38, 2.42, near), 2.5, f.room) * (1 + up * 0.55);
    w.scale.setScalar(big); w.position.set(0, -0.02, -0.5);
    w.rotation.set(-0.20 + 0.035 * Math.sin(f.t * 0.21), 0.05 * Math.sin(f.t * 0.17) + Math.max(-0.22, Math.min(0.22, this.speed * 0.09)), 0);

    const s = this.sparks.material.uniforms;
    s.time.value = f.t; s.at.value = f.at; s.fast.value = this.speed * 0.55; s.size.value = f.pixels; s.show.value = show;

    this.bodies.forEach((x, i) => {
      let off = i - f.at; off -= Math.round(off / n) * n;
      const far = Math.abs(off), k = 1 - ease(Math.min(1, Math.max(0, (far - 0.5) / 0.62)));
      x.group.visible = k > 0.002;
      if (far < (f.near > 0.5 || f.room ? 0.6 : 1.6)) this.fetch(x);
      if (!x.group.visible) return;
      if (x.ready) x.shown = Math.min(1, x.shown + f.dt * 2);
      x.seen += (x.stop.light - x.seen) * Math.min(1, f.dt * 1.8);
      // They rise and set along a great arc, and come out of the distance.
      const t = off * 0.74, own = ease(x.shown) * k;
      x.group.position.set(Math.sin(t) * 5.0, (Math.cos(t) - 1) * 1.9 + 0.022 * Math.sin(f.t * 0.45 + i) - up * 3.6, -far * 2.3 - up * 1.5);
      x.group.scale.setScalar((0.86 + 0.14 * ease(x.shown)) * (1 - 0.16 * Math.min(1, far)) * (1 - up * 0.35));
      const v = x.ball.material.uniforms, lit = f.room && i === here ? f.lit : x.seen;
      v.time.value = f.t + i * 13; v.lit.value = lit; v.show.value = own * (f.room && i === here ? mix(0.72, 1.06, f.lit) : 1); v.spin.value = i === here ? f.spin : 0;
      x.ball.rotation.z = off * -0.22;
      x.moons.forEach((m, j) => {
        const book = x.stop.books[j], q = m.start + f.t * m.pace + (i === here ? f.spin * 0.5 : 0), p = new T.Vector3(Math.cos(q) * m.far, Math.sin(q) * m.far, 0).applyEuler(m.trails[0].rotation), front = Math.sin(q) < 0;
        const open = book.open ? 1 : 0, read = book.read, alive = own * (f.room ? 0.85 : 1);
        m.ball.position.copy(p); m.ball.renderOrder = front ? 8 : 4;
        const z = m.ball.material.uniforms; z.time.value = f.t; z.read.value = read; z.open.value = open; z.show.value = alive;
        for (const tr of m.trails) { const y = tr.material.uniforms; y.angle.value = Math.atan2(Math.sin(q), Math.cos(q)); y.show.value = alive * 0.8; y.on.value = Math.max(read, open * 0.6); }
      });
    });
    return (this.woke > 0 && this.woke < 1) || this.bodies.some((x) => x.group.visible && x.ready && x.shown < 1);
  }
  private fetch(x: Body): void {
    if (x.asked) return;
    x.asked = true;
    void skyPicture(bodyFile(x.stop.figure)).then((t) => { x.ball.material.uniforms.map.value = t; x.ready = true; this.changed(); }, () => { x.asked = false; });
  }
  resize(aspect: number): void { this.camera.aspect = aspect; this.back.material.uniforms.aspect.value = aspect; }
}
