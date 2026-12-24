/* What the skies are made of: where each picture has its disc, how it moves, and the golden dial. */
export interface Look {
  /** Where the disc is in the picture: middle from the left and from the foot, and radius. */
  disc: [number, number, number];
  /** How large it is shown. */
  size: number;
  /** 0 solid ground, 1 streaming clouds, 2 fire. */
  kind: 0 | 1 | 2;
  /** Which way its clouds run, in degrees. */
  tilt: number; pace: number;
  /** Colour of the glow round it. */
  glow: number; halo: number;
  /** Rings or rays outside the disc that belong to it. */
  rings?: boolean;
  /** A storm that turns in place: where, and how wide. */
  storm?: [number, number, number];
}
/** Measured from the pictures by `art/images.mjs`. */
export const LOOKS: Record<string, Look> = {
  owl: { disc: [0.4996, 0.5106, 0.3117], size: 1.18, kind: 1, tilt: -10, pace: 0.55, glow: 0x7fe6ec, halo: 0.5, rings: true },
  apollo: { disc: [0.4963, 0.4983, 0.3685], size: 1.2, kind: 2, tilt: 0, pace: 1, glow: 0xff9a2e, halo: 1.15 },
  janus: { disc: [0.4987, 0.5027, 0.3803], size: 1.26, kind: 0, tilt: 6, pace: 0.8, glow: 0xb9c8ee, halo: 0.42 },
  philosopher: { disc: [0.5, 0.5339, 0.2533], size: 0.96, kind: 1, tilt: 22, pace: 0.4, glow: 0xffd590, halo: 0.42, rings: true },
  caesar: { disc: [0.4979, 0.501, 0.3956], size: 1.28, kind: 0, tilt: 18, pace: 1, glow: 0x5fa8ff, halo: 0.75 },
  armillary: { disc: [0.4992, 0.5006, 0.4051], size: 1.3, kind: 1, tilt: 0, pace: 1, glow: 0xf3c79a, halo: 0.42, storm: [0.21, -0.36, 0.19] },
  veiled: { disc: [0.4991, 0.5016, 0.3899], size: 1.26, kind: 1, tilt: -3, pace: 0.9, glow: 0x4d8dff, halo: 0.75, storm: [0.33, 0.06, 0.17] },
  shepherd: { disc: [0.4978, 0.5018, 0.3337], size: 1.12, kind: 2, tilt: 0, pace: 0.7, glow: 0xffc766, halo: 1.2 },
  mercury: { disc: [0.4993, 0.5076, 0.3953], size: 1.22, kind: 0, tilt: -8, pace: 0.8, glow: 0xffb469, halo: 0.42 },
  pair: { disc: [0.5004, 0.5054, 0.4092], size: 1.27, kind: 1, tilt: 4, pace: 0.7, glow: 0xffc68a, halo: 0.6 },
  torso: { disc: [0.499, 0.5023, 0.4101], size: 1.26, kind: 0, tilt: 10, pace: 1, glow: 0xff7a48, halo: 0.6 },
};
/** A field that has no light of its own yet borrows the star, in blue. */
export const NEW: Look = { ...LOOKS.shepherd, size: 0.62, glow: 0x8fb4ff };
export const WHEEL: { disc: [number, number]; inner: number; outer: number } = { disc: [0.4969, 0.5099], inner: 0.2999, outer: 0.4518 };

export const NOISE = "float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); } float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }";
export const QUAD = "varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";

/** The zodiac wheel, cut out of its picture, with light that runs over the gold. */
export const RING = `precision highp float; varying vec2 q; uniform sampler2D map; uniform vec2 mid; uniform float inner,outer,time,show,turn; void main(){ float r=length(q); float w=fwidth(r); float m=smoothstep(inner/outer-w,inner/outer+w,r)*smoothstep(1.,1.-w*1.5,r); if(m<.003) discard;
float c=cos(turn),s=sin(turn); vec2 p=mat2(c,-s,s,c)*q; vec3 t=texture2D(map,mid+p*outer).rgb; float a=atan(q.y,q.x); float sweep=pow(max(cos(a-time*.17),0.),18.)+.6*pow(max(cos(a-time*.17+2.6),0.),30.); float l=max(t.r,t.g);
vec3 o=t*(.74+.10*sin(a*1.+.6))+t*l*sweep*1.25; float al=mix(.62,1.,smoothstep(.12,.5,l)); gl_FragColor=vec4(o*show*m,al*show*m*.94); }`;
