import * as T from "three";
import { MeshoptDecoder } from "meshoptimizer/decoder";

/** The carved figures, made by the scripts in `art`. Each is read once and kept. */
export interface Carving { geometry: T.BufferGeometry; height: number }
const kept = new Map<string, Promise<Carving>>();

export function carving(name: string): Promise<Carving> {
  let one = kept.get(name);
  if (!one) {
    one = read(name);
    kept.set(name, one);
    one.catch(() => kept.delete(name));
  }
  return one;
}

async function read(name: string): Promise<Carving> {
  const [file] = await Promise.all([fetch(`${import.meta.env.BASE_URL}figures/${name}.bin`).then((r) => { if (!r.ok) throw new Error(`No figure ${name}`); return r.arrayBuffer(); }), MeshoptDecoder.ready]);
  const size = new Uint32Array(file, 0, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as { count: number; index: number; span: number; size: number[]; centre: number[]; parts: number[] };
  let at = 4 + size;
  const part = (n: number) => { const p = new Uint8Array(file, at, head.parts[n]); at += head.parts[n]; return p; };
  const places = new Uint8Array(head.count * 8), faces = new Uint8Array(head.count * 4), index = new Uint8Array(head.index * 4);
  MeshoptDecoder.decodeVertexBuffer(places, head.count, 8, part(0));
  MeshoptDecoder.decodeVertexBuffer(faces, head.count, 4, part(1));
  MeshoptDecoder.decodeIndexBuffer(index, head.index, 4, part(2));

  const raw = new Uint16Array(places.buffer), turned = new Int8Array(faces.buffer);
  const position = new Float32Array(head.count * 3), color = new Uint8Array(head.count * 3), normal = new Int8Array(head.count * 4);
  for (let i = 0; i < head.count; i++) {
    for (let k = 0; k < 3; k++) { position[i * 3 + k] = (raw[i * 4 + k] / 65535) * head.span; normal[i * 4 + k] = turned[i * 4 + k]; }
    position[i * 3] += head.centre[0]; position[i * 3 + 2] += head.centre[1];
    // Deep folds hold a little warmth, as marble does.
    const open = turned[i * 4 + 3] / 127;
    color[i * 3] = 255 * (0.30 + 0.70 * open); color[i * 3 + 1] = 255 * (0.23 + 0.77 * open); color[i * 3 + 2] = 255 * (0.20 + 0.80 * open);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new T.BufferAttribute(normal, 4, true));
  geometry.setAttribute("color", new T.BufferAttribute(color, 3, true));
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer), 1));
  geometry.computeBoundingSphere();
  return { geometry, height: head.size[1] };
}
