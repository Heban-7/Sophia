// Paints the planets and the Milky Way: node art/planets.mjs. Each map is drawn once here, so the phone only has to show it.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const to = path.resolve(import.meta.dirname, "../app/public/sky");
const NOISE = `
float hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
float pits(vec3 p,float k){ p*=k; vec3 i=floor(p); float h=0.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 c=i+vec3(x,y,z); vec3 o=vec3(hash(c),hash(c+7.7),hash(c+3.1)); float r=.18+.34*hash(c+1.9)*hash(c+5.5); float d=length(p-c-o)/r; if(hash(c+9.)>.35) h+=d<1.?(-.55+.75*d*d*d)*r*2.:.42*r*exp(-(d-1.)*5.); } return h; }
`;
const PLANET = `uniform int kind; uniform sampler2D land; 
vec3 c3(float r,float g,float b){ return vec3(r,g,b)/255.; }
void main(){ float lon=(uv_.x-.5)*6.2831853, lat=(uv_.y-.5)*3.14159265; vec3 p=vec3(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat)); vec3 c=vec3(.6); float h=.5;
if(kind==0){ float m=smoothstep(.46,.60,fbm(p*1.6+4.)); float k=pits(p,3.)+.6*pits(p+3.,7.)+.35*pits(p+9.,15.); h=.5+k*.42+.10*fbm(p*9.); c=mix(c3(196.,192.,184.),c3(112.,110.,112.),m*.85)*(.80+.5*fbm(p*6.))+k*.16; }
else if(kind==1){ float k=pits(p+1.,4.)+.7*pits(p+5.,9.)+.4*pits(p+2.,19.); h=.5+k*.42+.08*fbm(p*12.); c=mix(c3(150.,128.,108.),c3(206.,186.,160.),fbm(p*3.))+k*.15; }
else if(kind==2){ float n=fbm(p*vec3(1.6,5.,1.6)+fbm(p*3.)*1.6); c=mix(c3(214.,168.,98.),c3(255.,238.,200.),smoothstep(.28,.72,n)); h=.5; }
else if(kind==3){ vec2 q=uv_; float l=smoothstep(.35,.65,texture2D(land,vec2(q.x,1.-q.y)).r); float a=abs(p.y); float n=fbm(p*5.); vec3 g=mix(c3(62.,104.,58.),c3(176.,146.,92.),smoothstep(.42,.60,fbm(p*3.+2.)+.25*exp(-pow((a-.40)*6.,2.)))); g=mix(g,c3(120.,110.,86.),smoothstep(.55,.8,n)); g=mix(g,c3(238.,242.,246.),smoothstep(.80,.92,a+n*.10)); vec3 s=mix(c3(10.,34.,84.),c3(22.,74.,132.),fbm(p*2.)); c=mix(s,g,l); c=mix(c,c3(240.,244.,250.),smoothstep(.90,.96,a+n*.05)); float cl=smoothstep(.52,.74,fbm(p*vec3(3.2,5.4,3.2)+fbm(p*2.6)*2.2)); c=mix(c,vec3(.97),cl*.86); h=.46+l*.05*n+cl*.05; }
else if(kind==4){ float n=fbm(p*2.4+1.); c=mix(c3(150.,62.,34.),c3(222.,142.,92.),smoothstep(.25,.75,n)); c=mix(c,c3(84.,40.,34.),smoothstep(.50,.66,fbm(p*vec3(1.5,3.,1.5)+8.))*.75); float k=pits(p+4.,5.)+.5*pits(p,11.); h=.5+k*.26+.22*(n-.5); c+=k*.08; c=mix(c,c3(246.,240.,236.),smoothstep(.915,.945,abs(p.y)+.05*n)); }
else if(kind==5){ float w=fbm(p*vec3(3.,1.,3.)); float y=p.y+.045*(fbm(vec3(lon*2.6,p.y*16.,1.))-.5)+.02*w; float b=.5+.5*sin(y*21.+1.6*sin(y*7.)); c=mix(c3(232.,214.,184.),c3(168.,112.,74.),smoothstep(.35,.9,b)); c=mix(c,c3(246.,236.,220.),smoothstep(.62,.95,sin(y*13.+2.))); c=mix(c,c3(128.,92.,78.),smoothstep(.70,1.,abs(p.y))*.6); vec2 s=vec2((lon-.6)/.34,(lat+.38)/.15); float r=length(s+.10*vec2(fbm(p*9.),fbm(p*8.))); c=mix(c,c3(186.,78.,50.),smoothstep(1.05,.65,r)); c=mix(c,c3(240.,222.,196.),smoothstep(.12,.0,abs(r-1.14))*.6); c*=.92+.2*fbm(vec3(lon*7.,p.y*42.,3.)); }
else if(kind==6){ float y=p.y+.012*fbm(p*4.); float b=.5+.5*sin(y*26.+2.*sin(y*9.)); c=mix(c3(232.,206.,150.),c3(196.,158.,104.),b*.7); c=mix(c,c3(250.,236.,200.),smoothstep(.2,.0,abs(y))*.5); }
else if(kind==7){ c=mix(c3(150.,214.,222.),c3(206.,240.,240.),smoothstep(.1,.95,p.y+.1*fbm(p*3.))); c*=.96+.06*sin(p.y*18.); }
else if(kind==8){ float n=fbm(p*vec3(1.6,7.,1.6)+fbm(p*2.)*1.2); c=mix(c3(28.,58.,168.),c3(70.,126.,226.),smoothstep(.3,.7,n)); c=mix(c,vec3(.95),smoothstep(.66,.78,fbm(p*vec3(2.6,15.,2.6)+5.))*.75); vec2 s=vec2((lon+.5)/.26,(lat+.33)/.12); c=mix(c,c3(16.,34.,104.),smoothstep(1.1,.6,length(s))*.8); }
else { float g=fbm(p*11.)+.5*fbm(p*26.); c=mix(c3(255.,142.,36.),c3(255.,226.,138.),smoothstep(.45,.95,g)); c=mix(c,c3(150.,52.,10.),smoothstep(.66,.74,fbm(p*3.4+3.))*.8); }
gl_FragColor=vec4(c,h); }`;
const GALAXY = `void main(){ float lon=(uv_.x-.5)*6.2831853, lat=(uv_.y-.5)*3.14159265; vec3 p=vec3(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat));
    // The plane of our galaxy, and its middle, where they really are.
    vec3 pole=vec3(.0006,.4970,.8678), core=vec3(.9936,-.0959,.0555); float b=dot(p,pole)+.05*(fbm(p*3.)-.5); float w=exp(-b*b*26.), t=max(dot(p,core),0.); float cloud=fbm(p*4.+2.), rift=smoothstep(.50,.62,fbm(p*vec3(5.)+9.))*exp(-b*b*120.);
    vec3 c=mix(vec3(.010,.017,.058),vec3(.018,.036,.115),exp(-p.y*p.y*5.)); c+=w*(.25+.9*cloud)*mix(vec3(.050,.066,.150),vec3(.200,.160,.150),pow(t,3.))*(1.-.75*rift)*1.15; gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.); }`;
const KIND = { moon: 0, mercury: 1, venus: 2, earth: 3, mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8, sun: 9 };
const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("console", (m) => console.log(m.text()));
const land = [...fs.readFileSync(path.join(import.meta.dirname, "land.bin"))];
const only = process.argv.slice(2);
for (const [name, kind] of Object.entries({ ...KIND, galaxy: -1 })) {
  if (only.length && !only.includes(name)) continue;
  const out = await page.evaluate(async ({ NOISE, body, kind, land }) => {
    // Small tiles, because one long job makes a graphics driver give up.
    const W = 1024, H = 512, T = 64, c = Object.assign(document.createElement("canvas"), { width: T, height: T }), g = c.getContext("webgl", { preserveDrawingBuffer: true });
    const make = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) console.log(g.getShaderInfoLog(x)); return x; };
    const p = g.createProgram(); g.attachShader(p, make(g.VERTEX_SHADER, "attribute vec2 a; varying vec2 uv_; uniform vec4 tile; void main(){ uv_=tile.xy+(a*.5+.5)*tile.zw; gl_Position=vec4(a,0.,1.); }"));
    g.attachShader(p, make(g.FRAGMENT_SHADER, `precision highp float; varying vec2 uv_; ${NOISE} ${body}`)); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, "a"); g.vertexAttribPointer(g.getAttribLocation(p, "a"), 2, g.FLOAT, false, 0, 0);
    const map = new Uint8Array(W * H); for (let i = 0; i < map.length; i++) map[i] = (land[i >> 3] >> (i & 7)) & 1 ? 255 : 0;
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.LUMINANCE, W, H, 0, g.LUMINANCE, g.UNSIGNED_BYTE, map); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    if (kind >= 0) g.uniform1i(g.getUniformLocation(p, "kind"), kind);
    g.disable(g.BLEND);
    const color = Object.assign(document.createElement("canvas"), { width: W, height: H }), relief = Object.assign(document.createElement("canvas"), { width: W, height: H }), cc = color.getContext("2d"), rc = relief.getContext("2d");
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      g.uniform4f(g.getUniformLocation(p, "tile"), x / W, y / H, T / W, T / H); g.drawArrays(g.TRIANGLES, 0, 3);
      const px = new Uint8Array(T * T * 4); g.readPixels(0, 0, T, T, g.RGBA, g.UNSIGNED_BYTE, px);
      const a = new ImageData(T, T), b = new ImageData(T, T);
      for (let i = 0; i < T * T; i++) { const j = ((T - 1 - Math.floor(i / T)) * T + (i % T)) * 4; a.data.set([px[j], px[j + 1], px[j + 2], 255], i * 4); b.data.set([px[j + 3], px[j + 3], px[j + 3], 255], i * 4); }
      cc.putImageData(a, x, H - T - y); rc.putImageData(b, x, H - T - y);
      await new Promise((r) => setTimeout(r));
    }
    const give = async (c, q) => [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/webp", q))).arrayBuffer())];
    return { color: await give(color, kind < 0 ? 0.95 : 0.84), relief: [0, 1, 3, 4].includes(kind) ? await give(relief, 0.8) : null };
  }, { NOISE, body: kind < 0 ? GALAXY : PLANET, kind, land: kind === 3 ? land : [0] });
  fs.writeFileSync(path.join(to, `${name}.webp`), Buffer.from(out.color));
  if (out.relief) fs.writeFileSync(path.join(to, `${name}-relief.webp`), Buffer.from(out.relief));
  console.log(name, (out.color.length / 1000).toFixed(0), "KB", out.relief ? `${(out.relief.length / 1000).toFixed(0)} KB relief` : "");
}
await browser.close();
