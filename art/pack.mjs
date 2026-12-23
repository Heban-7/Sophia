// Turns carved figures into small files for the app: node art/pack.mjs folder-of-raw-files
import fs from "node:fs";
import path from "node:path";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const from = process.argv[2], to = path.resolve(import.meta.dirname, "../app/public/figures");
fs.mkdirSync(to, { recursive: true });
let total = 0;
for (const file of fs.readdirSync(from).filter((f) => f.endsWith(".raw"))) {
  const b = fs.readFileSync(path.join(from, file));
  const [nv, nf] = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 8));
  const read = (Type, n, at) => new Type(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + n * 4));
  const P = read(Float32Array, nv * 3, 8), N = read(Float32Array, nv * 3, 8 + nv * 12), A = read(Float32Array, nv, 8 + nv * 24);
  let index = read(Uint32Array, nf * 3, 8 + nv * 28);
  // Fewer corners where the stone is smooth. The fine shading is kept, because it was measured on the full carving.
  const shade = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) shade.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], A[i]], i * 4);
  const [small, error] = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, shade, 4, [0.22, 0.22, 0.22, 0.12], null, 32_000 * 3, 0.02, ["LockBorder"]);
  index = small;
  const [remap, count] = MeshoptEncoder.reorderMesh(index, true, true);
  // Everything stands on y = 0, is centred, and keeps its own height.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const span = Math.max(...hi.map((h, k) => h - lo[k]));
  const places = new Uint16Array(count * 4), faces = new Int8Array(count * 4);
  for (let i = 0; i < nv; i++) {
    const j = remap[i];
    if (j === 0xffffffff) continue;
    for (let k = 0; k < 3; k++) { places[j * 4 + k] = Math.round(((P[i * 3 + k] - lo[k]) / span) * 65535); faces[j * 4 + k] = Math.round(N[i * 3 + k] * 127); }
    faces[j * 4 + 3] = Math.round(A[i] * 127);
  }
  const parts = [MeshoptEncoder.encodeVertexBuffer(new Uint8Array(places.buffer), count, 8), MeshoptEncoder.encodeVertexBuffer(new Uint8Array(faces.buffer), count, 4), MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer, index.byteOffset, index.byteLength), index.length, 4)];
  const head = Buffer.from(JSON.stringify({ count, index: index.length, span, size: hi.map((h, k) => h - lo[k]), centre: [-(0 - lo[0]), -(0 - lo[2])], parts: parts.map((p) => p.length) }));
  const out = Buffer.concat([Buffer.from(new Uint32Array([head.length]).buffer), head, ...parts]);
  fs.writeFileSync(path.join(to, file.replace(".raw", ".bin")), out);
  total += out.length;
  console.log(file.replace(".raw", "").padEnd(12), `${nf} to ${index.length / 3} faces, ${count} corners, ${(out.length / 1000).toFixed(0)} KB, error ${error.toFixed(4)}`);
}
console.log(`${(total / 1e6).toFixed(2)} MB in all`);
