import * as T from "three";
import { bodyFile } from "../bodies.ts";
import { skyPicture } from "../draw.ts";
import { LOOKS, NEW, NOISE, QUAD } from "../heavens.ts";

/** The reader's Milky Way, far behind everything. */
export class Deep {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private shown = 0;
  constructor(changed: () => void) {
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { map: { value: null }, aspect: { value: 0.5 }, at: { value: new T.Vector2() }, time: { value: 0 }, show: { value: 0 }, dim: { value: 1 } },
      vertexShader: "varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: `precision highp float; varying vec2 q; uniform sampler2D map; uniform float aspect,time,show,dim; uniform vec2 at; ${NOISE} void main(){ vec2 k=vec2(min(1.,aspect/.5629),min(1.,.5629/aspect))*.84; vec2 u=vec2(.5,.56)+q*.5*k+at; u.y=clamp(u.y,.002,.998); vec3 c=texture2D(map,u).rgb; c*=1.+.12*(noise(u*3.+time*.03)-.5); gl_FragColor=vec4(c*show*dim+vec3(.012,.020,.055)*(1.-show),1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    void skyPicture("nebula").then((t) => { this.mesh.material.uniforms.map.value = t; this.shown = 0.001; changed(); }, () => {});
  }
  frame(t: number, dt: number, aspect: number, x: number, y: number, dim = 1): boolean {
    if (this.shown) this.shown = Math.min(1, this.shown + dt * 1.2);
    const u = this.mesh.material.uniforms; u.time.value = t; u.aspect.value = aspect; u.show.value = this.shown; u.dim.value = dim; (u.at.value as T.Vector2).set(x, y);
    return this.shown > 0 && this.shown < 1;
  }
}

/** One of the reader's planets, small: its picture, the glow round it, and a bright edge when it is its turn. */
export class Orb {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; shown = 0; private ready = false;
  constructor(figure: string, order: number, changed: () => void) {
    const look = LOOKS[figure] ?? NEW, span = 0.5 / look.disc[2];
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, vertexShader: QUAD,
      uniforms: { map: { value: null }, disc: { value: new T.Vector3(...look.disc) }, glow: { value: new T.Color(look.glow).convertLinearToSRGB() }, span: { value: Math.max(2.2, span) }, rings: { value: look.rings ? 1 : 0 }, show: { value: 0 }, near: { value: 0 }, lit: { value: 0 }, time: { value: 0 } },
      fragmentShader: "precision highp float; varying vec2 q; uniform sampler2D map; uniform vec3 disc,glow; uniform float span,rings,show,near,lit,time; void main(){ vec2 p=q*span; float r=length(p), w=fwidth(r)*1.2; vec2 u=disc.xy+p*disc.z; vec2 e=abs(u-.5)*2.; float edge=smoothstep(1.,.86,max(e.x,e.y)); vec3 o=texture2D(map,clamp(u,0.,1.)).rgb*edge; float al=1.-smoothstep(1.-w*2.,1.,r); if(rings>.5) al=max(al,smoothstep(.04,.24,max(o.r,max(o.g,o.b)))); float out_=1.-smoothstep(1.-w*2.,1.,r); o*=mix(.80,1.08,max(near,lit)); float g=exp(-max(r-1.,0.)*2.7)*(.20+.55*near*(.9+.1*sin(time*1.4))+.30*lit); o+=mix(glow,vec3(1.,.84,.55),.35)*g*(1.-out_)*smoothstep(1.,.45,length(q)); gl_FragColor=vec4(o*show,al*show); }" }));
    this.mesh.renderOrder = order; this.mesh.visible = false;
    void skyPicture(`${bodyFile(figure)}-small`, true).then((t) => { this.mesh.material.uniforms.map.value = t; this.ready = true; changed(); }, () => {});
  }
  /** `size` is the radius of the ball itself. */
  set(p: { dt: number; time: number; size: number; near: number; lit: number; show?: number }): boolean {
    if (!this.ready) return false;
    this.shown = Math.min(1, this.shown + p.dt * 1.8);
    const u = this.mesh.material.uniforms; u.show.value = this.shown * (p.show ?? 1); u.near.value = p.near; u.lit.value = p.lit; u.time.value = p.time;
    this.mesh.scale.setScalar(p.size * (u.span.value as number)); this.mesh.visible = u.show.value > 0.004;
    return this.shown < 1;
  }
}

/** A few near stars that drift. */
export function sparks(n = 90): T.Points<T.BufferGeometry, T.ShaderMaterial> {
  const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); s[i] = Math.random(); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("s", new T.BufferAttribute(s, 1));
  const o = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, at: { value: 0 }, size: { value: 1 } },
    vertexShader: "attribute float s; uniform float time,at,size; varying float o; void main(){ float d=.35+.65*position.z; vec2 p=vec2(fract(position.x-at*.16*d+time*.0022*d),fract(position.y+time*.003*d))*2.4-1.2; gl_Position=vec4(p,0.,1.); gl_PointSize=size*(2.+5.*s*s*d); o=(.2+.6*s*s)*(.62+.38*sin(time*(.35+s)+s*50.)); }",
    fragmentShader: "varying float o; void main(){ float r=length(gl_PointCoord*2.-1.); gl_FragColor=vec4(vec3(1.,.93,.80)*o*exp(-r*r*4.5)*smoothstep(1.,.6,r),1.); }" }));
  o.frustumCulled = false; o.renderOrder = -5;
  return o;
}
