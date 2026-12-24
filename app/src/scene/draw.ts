import * as T from "three";

/** One canvas and one drawing context for every scene, because a phone has little room for more. It moves from page to page. */
let one: T.WebGLRenderer | null | undefined;
export function renderer(): T.WebGLRenderer | null {
  if (one === undefined) {
    try {
      one = new T.WebGLRenderer({ canvas: document.createElement("canvas"), alpha: true, antialias: true, powerPreference: "high-performance" });
      one.toneMapping = T.ACESFilmicToneMapping; one.toneMappingExposure = 1.05;
      one.setClearAlpha(0); one.autoClear = false;
      one.domElement.setAttribute("aria-hidden", "true");
      one.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
    } catch { one = null; }
  }
  return one;
}

/** Pictures are fetched once and shared by all scenes. One that did not come can be asked for again. */
const kept = new Map<string, Promise<unknown>>();
function once<V>(key: string, get: () => Promise<V>): Promise<V> {
  let p = kept.get(key) as Promise<V> | undefined;
  if (!p) { p = get(); kept.set(key, p); p.catch(() => kept.delete(key)); }
  return p;
}
const load = async (file: string) => { const t = await new T.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}${file}.webp`); t.colorSpace = T.NoColorSpace; return t; };
/** `fine` is for pictures that are shown smaller than they are, or at a slant. */
export const skyPicture = (name: string, fine = false): Promise<T.Texture> => once(`sky/${name}`, async () => {
  const t = await load(`sky/${name}`);
  if (fine) t.anisotropy = 8; else { t.generateMipmaps = false; t.minFilter = T.LinearFilter; }
  return t;
});
export interface Marble { map: T.Texture; relief: T.Texture; wide: number }
export const statue = (figure: string): Promise<Marble> => once(`hall/${figure}`, async () => {
  const [map, relief] = await Promise.all([load(`hall/${figure}`), load(`hall/${figure}-relief`)]);
  map.anisotropy = relief.anisotropy = 4; map.premultiplyAlpha = true; map.needsUpdate = true;
  const img = map.image as HTMLImageElement;
  return { map, relief, wide: img.width / img.height };
});
