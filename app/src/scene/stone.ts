import * as T from "three";
import { blocks, type Stone } from "./bits.ts";

const made = new Map<string, T.Texture>();
export function stone(kind: Stone, repeat = 1): T.Texture & { image: ImageBitmap } {
  const key = `${kind}${repeat}`;
  let t = made.get(key);
  if (!t) {
    if (!blocks.has(kind)) throw new Error(`The stone ${kind} has not been fetched`);
    t = new T.Texture(blocks.get(kind)); t.flipY = false; t.needsUpdate = true;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    made.set(key, t);
  }
  return t as T.Texture & { image: ImageBitmap };
}

/** Something drawn once, for a floor, a dome or an inscription. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
