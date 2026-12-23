/** The picture in `public/sky` that stands for each figure. */
const FILES: Record<string, string> = { owl: "uranus", apollo: "sun", janus: "moon", philosopher: "saturn", caesar: "earth", armillary: "jupiter", veiled: "neptune", shepherd: "star", mercury: "mercury", pair: "venus", torso: "mars" };
export const bodyFile = (figure: string): string => FILES[figure] ?? "star";
