/**
 * A picture, unpacked beside the page rather than in the middle of drawing. Given out one for each frame, so that several
 * that arrive together do not make the phone stumble.
 */
let turn: Promise<unknown> = Promise.resolve();
async function unpack(file: string, premultiply: boolean): Promise<ImageBitmap> {
  const r = await fetch(`${import.meta.env.BASE_URL}${file}.webp`);
  if (!r.ok) throw new Error(`${file} is missing`);
  return createImageBitmap(await r.blob(), { imageOrientation: "flipY", premultiplyAlpha: premultiply ? "premultiply" : "none", colorSpaceConversion: "none" });
}
export async function bits(file: string, premultiply = false): Promise<ImageBitmap> {
  const b = await unpack(file, premultiply);
  await (turn = turn.then(() => new Promise((next) => requestAnimationFrame(next))));
  return b;
}

/* Stones the Romans brought home from their empire. Each tile repeats without a seam. `art/stones.mjs` made them. */
const KINDS = ["carrara", "porphyry", "giallo", "verde", "pavonazzetto"] as const;
export type Stone = (typeof KINDS)[number];
export const blocks = new Map<Stone, ImageBitmap>();
let digging: Promise<unknown> | undefined;
/** Fetches the stones. No hall and no tower can be built before they are here, so whoever loads a scene waits for this too. */
export const quarry = (): Promise<unknown> => (digging ??= Promise.all(KINDS.map(async (k) => void blocks.set(k, await unpack(`hall/stone/${k}`, false)))));
