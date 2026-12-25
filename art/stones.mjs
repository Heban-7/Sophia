// The stones of the hall and the tower, computed once here instead of on every phone each time: node art/stones.mjs
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const to = path.resolve(import.meta.dirname, "../app/public/hall/stone");
fs.mkdirSync(to, { recursive: true });
const browser = await chromium.launch({ channel: "msedge" }), page = await browser.newPage();
const out = await page.evaluate(() => {
  const N = 256;
  /** Value noise on a ring of cells, so the edges meet. */
  function field(seed, cells) {
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const grid = Float32Array.from({ length: cells * cells }, rnd), o = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v), a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (v - j) ** 2 * (3 - 2 * (v - j));
      const g = (p, q) => grid[((j + q) % cells) * cells + ((i + p) % cells)];
      o[y * N + x] = (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b;
    }
    return o;
  }
  const layers = (seed, from, n) => { const o = new Float32Array(N * N); let w = 0; for (let k = 0; k < n; k++) { const f = field(seed + k * 17, from * 2 ** k), a = 0.55 ** k; w += a; for (let i = 0; i < o.length; i++) o[i] += f[i] * a; } for (let i = 0; i < o.length; i++) o[i] /= w; return o; };
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // Stones the Romans brought home from their empire
  const KINDS = {
    carrara: { base: "#eae6e0", other: "#dcd7d2", vein: "#a9a5a6", sharp: 26 }, porphyry: { base: "#5b2030", other: "#491826", vein: "#6d2a3b", sharp: 8, grains: "#d6a9a4" }, giallo: { base: "#cf9a4a", other: "#b87c32", vein: "#7d3f1e", sharp: 20 },
    verde: { base: "#24493d", other: "#16352c", vein: "#9dbba4", sharp: 15 }, pavonazzetto: { base: "#e2d9d3", other: "#d2c4c0", vein: "#6a3a52", sharp: 22 },
  };
  return Object.entries(KINDS).map(([kind, k]) => {
    const c = Object.assign(document.createElement("canvas"), { width: N, height: N }), g = c.getContext("2d"), seed = kind.length * 31 + kind.charCodeAt(0), warp = layers(seed, 3, 4), cloud = layers(seed + 5, 4, 3), fine = layers(seed + 9, 16, 2), img = g.createImageData(N, N), [a, b, v] = [rgb(k.base), rgb(k.other), rgb(k.vein)];
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = Math.floor(i / N), w = warp[(((y + Math.round(cloud[i] * 60)) % N) * N) + ((x + Math.round(cloud[i] * 40)) % N)], vein = Math.max(0, 1 - Math.abs(w - 0.5) * k.sharp) ** 1.6 * (0.35 + cloud[i] * 0.9), t = cloud[i] * 0.9 + (fine[i] - 0.5) * 0.35;
      for (let p = 0; p < 3; p++) img.data[i * 4 + p] = (a[p] + (b[p] - a[p]) * t) * (1 - vein) + v[p] * vein;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (k.grains) { let s = 77; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); g.fillStyle = k.grains; for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + rnd() * 0.5; const w = 0.7 + rnd() * 1.9; g.save(); g.translate(rnd() * N, rnd() * N); g.rotate(rnd() * 3); g.fillRect(-w, -w / 2.4, w * 2, w / 1.2); g.restore(); } }
    return [kind, c.toDataURL("image/webp", 0.9).split(",")[1]];
  });
});
for (const [kind, b64] of out) { fs.writeFileSync(path.join(to, `${kind}.webp`), Buffer.from(b64, "base64")); console.log(kind, Math.round(b64.length * 0.75 / 1000), "KB"); }
await browser.close();
