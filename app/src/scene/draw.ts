import * as T from "three";
import { bits } from "./bits.ts";

/** One canvas and one drawing context for every scene, because a phone has little room for more. It moves from page to page. */
let one: T.WebGLRenderer | null | undefined;
export function renderer(): T.WebGLRenderer | null {
  if (one === undefined) {
    try {
      one = new T.WebGLRenderer({ canvas: document.createElement("canvas"), alpha: true, antialias: true, powerPreference: "high-performance" });
      one.toneMapping = T.ACESFilmicToneMapping; one.toneMappingExposure = 1.05;
      one.setClearAlpha(0); one.autoClear = false;
      // Asking after errors makes the phone wait for the graphics chip. The tests ask, so the reader does not have to.
      one.debug.checkShaderErrors = navigator.webdriver;
      one.domElement.setAttribute("aria-hidden", "true");
      one.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
    } catch { one = null; }
  }
  return one;
}

/**
 * How much this phone can draw. One that cannot keep up gets fewer pixels. One that still cannot is weak: nothing moves
 * there by itself, because a phone that is busy drawing loses taps and words. That is remembered for a week.
 */
const WEAK = "sophia-weak-phone", WEEK = 7 * 86_400_000;
export const pace = {
  pixels: Math.min(2, devicePixelRatio || 1), weak: false, late: 0, early: 0, raised: 0,
  /** Told how long each picture took. `calm` is false while something new is being taken in. Says whether the size changed. */
  took(seconds: number, calm: boolean): boolean {
    if (this.weak) return false;
    // A single late picture says little, so it is soon forgotten. Several in a row say everything.
    if (seconds > 0.2) this.late += 13;
    else if (calm) this.late = seconds > 0.04 ? this.late + seconds / 0.04 : Math.max(0, this.late - 0.34);
    // The first seconds are the hardest. A phone that keeps up well after them gets its sharpness back, twice at most.
    this.early = seconds < 0.024 ? this.early + 1 : 0;
    if (this.early > 150 && this.raised < 2 && this.pixels < Math.min(2, devicePixelRatio || 1)) { this.pixels = Math.min(2, devicePixelRatio || 1, this.pixels + 0.5); this.raised++; this.early = this.late = 0; return true; }
    if (this.pixels > 0.75 && this.late > 24) { this.pixels = Math.max(0.75, this.pixels - 0.5); this.late = 0; return true; }
    if (this.late > 60) { this.weak = true; this.pixels = Math.min(1, devicePixelRatio || 1); try { localStorage.setItem(WEAK, String(Date.now())); } catch { /* Then it finds out again next time. */ } return true; }
    return false;
  },
};
try { if (Date.now() - Number(localStorage.getItem(WEAK)) < WEEK) { pace.weak = true; pace.pixels = Math.min(1, pace.pixels); } } catch { /* Not known. */ }

/** Prepares a scene for the graphics chip in the background, so that its first picture does not hold up the page. */
const prepared = new WeakSet<T.Scene>(), preparing = new WeakSet<T.Scene>();
export function prepare(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, wait: Promise<unknown>, then: () => void): boolean {
  if (prepared.has(scene)) return true;
  if (preparing.has(scene)) return false;
  preparing.add(scene);
  // What it needs first, but not for ever.
  void Promise.race([wait.catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]).then(() => r.compileAsync(scene, camera)).catch(() => {}).then(() => { prepared.add(scene); then(); });
  return false;
}

/** Pictures are fetched once and shared by all scenes. One that did not come can be asked for again. */
const kept = new Map<string, Promise<unknown>>();
function once<V>(key: string, get: () => Promise<V>): Promise<V> {
  let p = kept.get(key) as Promise<V> | undefined;
  if (!p) { p = get(); kept.set(key, p); p.catch(() => kept.delete(key)); }
  return p;
}
const load = async (file: string, premultiply = false) => { const t = new T.Texture(await bits(file, premultiply)); t.flipY = false; t.needsUpdate = true; t.colorSpace = T.NoColorSpace; return t; };
/** `fine` is for pictures that are shown smaller than they are, or at a slant. */
export const skyPicture = (name: string, fine = false): Promise<T.Texture> => once(`sky/${name}`, async () => {
  const t = await load(`sky/${name}`);
  if (fine) t.anisotropy = 8; else { t.generateMipmaps = false; t.minFilter = T.LinearFilter; }
  return t;
});
/** The bookcases of the tower: how they look, and how the spines bulge. */
export const bookcases = (): Promise<{ map: T.Texture; relief: T.Texture }> => once("hall/books", async () => {
  const [map, relief] = await Promise.all([load("hall/books"), load("hall/books-relief")]);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return { map, relief };
});
export interface Marble { map: T.Texture; relief: T.Texture; wide: number }
export const statue = (figure: string): Promise<Marble> => once(`hall/${figure}`, async () => {
  const [map, relief] = await Promise.all([load(`hall/${figure}`, true), load(`hall/${figure}-relief`)]);
  map.anisotropy = relief.anisotropy = 4;
  const img = map.image as ImageBitmap;
  return { map, relief, wide: img.width / img.height };
});
