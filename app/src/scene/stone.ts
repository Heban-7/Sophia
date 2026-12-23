import * as T from "three";

/* Stones the Romans brought home from their empire, made from noise. Each tile repeats without a seam. */

const N = 256;
function field(seed: number, cells: number): Float32Array {
  // Value noise on a ring of cells, so the edges meet.
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const grid = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v);
    const a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (v - j) ** 2 * (3 - 2 * (v - j));
    const g = (p: number, q: number) => grid[((j + q) % cells) * cells + ((i + p) % cells)];
    out[y * N + x] = (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b;
  }
  return out;
}
const layers = (seed: number, from: number, n: number) => {
  const out = new Float32Array(N * N);
  let w = 0;
  for (let k = 0; k < n; k++) { const f = field(seed + k * 17, from * 2 ** k), a = 0.55 ** k; w += a; for (let i = 0; i < out.length; i++) out[i] += f[i] * a; }
  for (let i = 0; i < out.length; i++) out[i] /= w;
  return out;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export type Stone = "carrara" | "porphyry" | "giallo" | "verde" | "pavonazzetto";
const KINDS: Record<Stone, { base: string; other: string; vein: string; sharp: number; grains?: string }> = {
  carrara: { base: "#eae6e0", other: "#dcd7d2", vein: "#a9a5a6", sharp: 26 },
  porphyry: { base: "#5b2030", other: "#491826", vein: "#6d2a3b", sharp: 8, grains: "#d6a9a4" },
  giallo: { base: "#cf9a4a", other: "#b87c32", vein: "#7d3f1e", sharp: 20 },
  verde: { base: "#24493d", other: "#16352c", vein: "#9dbba4", sharp: 15 },
  pavonazzetto: { base: "#e2d9d3", other: "#d2c4c0", vein: "#6a3a52", sharp: 22 },
};
const made = new Map<string, T.CanvasTexture>();
export function stone(kind: Stone, repeat = 1): T.CanvasTexture {
  const key = `${kind}${repeat}`;
  const known = made.get(key);
  if (known) return known;
  const k = KINDS[kind], c = Object.assign(document.createElement("canvas"), { width: N, height: N }), g = c.getContext("2d")!;
  const seed = kind.length * 31 + kind.charCodeAt(0), warp = layers(seed, 3, 4), cloud = layers(seed + 5, 4, 3), fine = layers(seed + 9, 16, 2);
  const img = g.createImageData(N, N), [a, b, v] = [rgb(k.base), rgb(k.other), rgb(k.vein)];
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = Math.floor(i / N);
    const w = warp[(((y + Math.round(cloud[i] * 60)) % N) * N) + ((x + Math.round(cloud[i] * 40)) % N)];
    const vein = Math.max(0, 1 - Math.abs(w - 0.5) * k.sharp) ** 1.6 * (0.35 + cloud[i] * 0.9), t = cloud[i] * 0.9 + (fine[i] - 0.5) * 0.35;
    for (let p = 0; p < 3; p++) img.data[i * 4 + p] = (a[p] + (b[p] - a[p]) * t) * (1 - vein) + v[p] * vein;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (k.grains) {
    let s = 77;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = k.grains;
    for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + rnd() * 0.5; const w = 0.7 + rnd() * 1.9; g.save(); g.translate(rnd() * N, rnd() * N); g.rotate(rnd() * 3); g.fillRect(-w, -w / 2.4, w * 2, w / 1.2); g.restore(); }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(repeat, repeat); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  made.set(key, tex);
  return tex;
}

/** Something drawn once, for a floor, a dome or an inscription. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
