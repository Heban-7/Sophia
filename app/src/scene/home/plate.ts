import * as T from "three";
import { statue } from "../draw.ts";

/**
 * One of the reader's statues, lit by a lamp that has a place in the room: the nearer it comes, the warmer the marble.
 * There is always enough daylight to see them all.
 */
const LIT = {
  vertexShader: "varying vec2 u; varying vec3 w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }",
  fragmentShader: `precision highp float; varying vec2 u; varying vec3 w; uniform sampler2D map,relief; uniform vec3 lamp,air,sky; uniform float power,base,show,haze,flip;
void main(){ vec4 t=texture2D(map,u); if(t.a<.004) discard; vec3 c=pow(t.rgb/t.a,vec3(2.2)); vec3 n=normalize(texture2D(relief,u).xyz*2.-1.); n.y*=flip;
vec3 d=lamp-w; float r=length(d); vec3 L=d/max(r,.001); float k=max(dot(n,L),0.), fall=power/(1.+r*r*1.15);
vec3 o=c*base*(.66+.44*max(dot(n,normalize(vec3(-.35,.75,.55))),0.)); o+=c*sky*pow(1.-max(n.z,0.),1.5)*max(n.y*.6+.4,0.)*.5;
o+=c*vec3(1.,.76,.47)*fall*(.20+1.55*k*k); o+=vec3(1.,.86,.62)*fall*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),22.)*.22;
o=mix(o,air,haze); gl_FragColor=vec4(pow(min(o,1.),vec3(1./2.2))*t.a,t.a)*show; }`,
};
const square = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);

export class Plate {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  /** Width for a height of 1. A guess until the picture is here. */
  wide = 0.66; ready = false; shown = 0;
  private asked = false; private figure: string; private changed: () => void;
  constructor(figure: string, order: number, changed: () => void) {
    this.figure = figure; this.changed = changed;
    this.mesh = new T.Mesh(square, new T.ShaderMaterial({ ...LIT, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: {
      map: { value: null }, relief: { value: null }, lamp: { value: new T.Vector3() }, air: { value: new T.Color() }, sky: { value: new T.Color(0.42, 0.5, 1) }, power: { value: 0 }, base: { value: 0.8 }, show: { value: 0 }, haze: { value: 0 }, flip: { value: 1 },
    } }));
    this.mesh.renderOrder = order; this.mesh.visible = false;
  }
  fetch(): void {
    if (this.asked || !this.figure) return;
    this.asked = true;
    void statue(this.figure).then((m) => { this.wide = m.wide; const u = this.mesh.material.uniforms; u.map.value = m.map; u.relief.value = m.relief; this.ready = true; this.changed(); }, () => { this.asked = false; });
  }
  /** Returns whether it is still fading in. */
  set(p: { dt: number; height: number; lamp: T.Vector3; power: number; base: number; haze?: number; air?: T.Color; show?: number }): boolean {
    if (!this.ready) return false;
    this.shown = Math.min(1, this.shown + p.dt * 2.2);
    const u = this.mesh.material.uniforms, show = this.shown * this.shown * (3 - 2 * this.shown) * (p.show ?? 1);
    (u.lamp.value as T.Vector3).copy(p.lamp); u.power.value = p.power; u.base.value = p.base; u.haze.value = p.haze ?? 0; if (p.air) (u.air.value as T.Color).copy(p.air); u.show.value = show;
    this.mesh.scale.set(p.height * this.wide, p.height, 1); this.mesh.visible = show > 0.003;
    return this.shown < 1;
  }
}
