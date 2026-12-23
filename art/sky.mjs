// Makes the sky for the app from two open data sets: node art/sky.mjs folder
// The folder holds stars.6.json and constellations.lines.json from d3-celestial (BSD-3-Clause, Olaf Frohn), and land-110m.json from world-atlas (Natural Earth, public domain).
import fs from "node:fs";
import path from "node:path";

const from = process.argv[2], to = path.resolve(import.meta.dirname, "../app/public/sky");
fs.mkdirSync(to, { recursive: true });
const read = (f) => JSON.parse(fs.readFileSync(path.join(from, f), "utf8"));
const rad = Math.PI / 180, tilt = 23.4393 * rad;
/** From right ascension and declination to a direction in which the zodiac lies level. Seen from inside, longitude runs to the left. */
function place([ra, dec]) {
  const [a, d] = [ra * rad, dec * rad], x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  const ey = y * Math.cos(tilt) + z * Math.sin(tilt), ez = -y * Math.sin(tilt) + z * Math.cos(tilt);
  return [-ey, ez, -x];
}
const short = (v) => v.map((n) => Math.round(n * 32767));
const stars = read("stars.6.json").features.filter((s) => s.properties.mag <= 5.7).sort((a, b) => a.properties.mag - b.properties.mag);
const zodiac = new Set(["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"]);
const segments = (own) => read("constellations.lines.json").features.filter((c) => zodiac.has(c.id) === own).flatMap((c) => c.geometry.coordinates.flatMap((l) => l.slice(1).flatMap((p, i) => [short(place(l[i])), short(place(p))])));
const [mine, rest] = [segments(true), segments(false)];
const out = Buffer.alloc(12 + stars.length * 8 + (mine.length + rest.length) * 6);
[stars.length, mine.length, rest.length].forEach((n, i) => out.writeUInt32LE(n, i * 4));
let at = 12;
for (const s of stars) {
  for (const n of short(place(s.geometry.coordinates))) at = out.writeInt16LE(n, at);
  at = out.writeUInt8(Math.max(0, Math.min(255, Math.round((s.properties.mag + 1.5) * 34))), at);
  at = out.writeUInt8(Math.max(0, Math.min(255, Math.round((Number(s.properties.bv || 0.6) + 0.4) * 100))), at);
}
for (const p of [...mine, ...rest]) for (const n of p) at = out.writeInt16LE(n, at);
fs.writeFileSync(path.join(to, "stars.bin"), out);

// Land and sea, one bit for each point of a 1024 by 512 map
const land = read("land-110m.json"), { scale, translate } = land.transform;
const arcs = land.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const ring = (r) => r.flatMap((i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]));
const rings = land.objects.land.geometries.flatMap((g) => (g.type === "Polygon" ? [g.arcs] : g.arcs)).flatMap((p) => p.map(ring));
const W = 1024, H = 512, bits = Buffer.alloc((W * H) / 8);
for (let y = 0; y < H; y++) {
  const lat = 90 - ((y + 0.5) / H) * 180, cuts = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; if (y1 > lat !== y2 > lat) cuts.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1)); }
  cuts.sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.max(0, Math.ceil(((cuts[i] + 180) / 360) * W)); x < Math.min(W, ((cuts[i + 1] + 180) / 360) * W); x++) bits[(y * W + x) >> 3] |= 1 << ((y * W + x) & 7);
}
fs.writeFileSync(path.join(import.meta.dirname, "land.bin"), bits);
console.log(stars.length, "stars", mine.length / 2, "zodiac lines", rest.length / 2, "other lines", (out.length / 1000).toFixed(0), "KB");
