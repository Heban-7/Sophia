/** What stands for each field: a figure in the hall, a light in the sky, and why. */
export interface Figure {
  stone: { name: string; why: string };
  body: { name: string; why: string; /** What astrologers have it stand for, if anything. */ sign: string; glyph: string };
}
export const FIGURES: Record<string, Figure> = {
  owl: {
    stone: { name: "The scout", why: "The shield is set down. A soldier defends a place, but a scout wants to see what is really there." },
    body: { name: "Uranus", why: "Astronomers had noted it down as a star many times before William Herschel looked again, in 1781.", sign: "sudden insight", glyph: "uranus" },
  },
  apollo: {
    stone: { name: "The one who looks inside", why: "Someone has climbed up with a lamp, to see how a mind works." },
    body: { name: "The Sun", why: "You see everything else by its light, as you know everything else through your mind.", sign: "the self", glyph: "sun" },
  },
  janus: {
    stone: { name: "The rider and the elephant", why: "The rider points the way, but the elephant is far stronger. That is how Jonathan Haidt pictures reason and feeling." },
    body: { name: "The Moon", why: "It always turns the same side to us. Nobody saw the other one until 1959.", sign: "feeling", glyph: "moon" },
  },
  philosopher: {
    stone: { name: "The thinker", why: "The sand is running, and he has stopped to ask what the time is for." },
    body: { name: "Saturn", why: "One of its years is 29 of ours. Four thousand weeks is about two and a half of them.", sign: "time and limits", glyph: "saturn" },
  },
  caesar: {
    stone: { name: "Aeneas leaving Troy", why: "He carries his father and leads his son: the past on his shoulder, the future by the hand." },
    body: { name: "Earth", why: "Everyone in every history book lived here.", sign: "", glyph: "earth" },
  },
  armillary: {
    stone: { name: "The astronomer", why: "She does not guess. She measures." },
    body: { name: "Jupiter", why: "In 1610 Galileo saw four moons going round it. So not everything goes round the Earth.", sign: "growth and wisdom", glyph: "jupiter" },
  },
  veiled: {
    stone: { name: "The one who prays", why: "Her hands are open to something she cannot see." },
    body: { name: "Neptune", why: "Calculation said it must be there, and in 1846 it was. People believed in it before they saw it.", sign: "faith and dreams", glyph: "neptune" },
  },
  shepherd: {
    stone: { name: "The Good Shepherd", why: "He went to look for the one that was lost, and he carries it home." },
    body: { name: "The Star of Bethlehem", why: "The star the wise men followed to the child.", sign: "", glyph: "star" },
  },
  mercury: {
    stone: { name: "The merchant", why: "Gold in one pan and bread in the other. What is each of them worth?" },
    body: { name: "Mercury", why: "The fastest planet, named after the god of trade.", sign: "exchange", glyph: "mercury" },
  },
  pair: {
    stone: { name: "The helping hand", why: "Neither of them would get to the top alone." },
    body: { name: "Venus", why: "People long took the morning star and the evening star for two. They are one.", sign: "love", glyph: "venus" },
  },
  torso: {
    stone: { name: "The discus thrower", why: "For one throw, every part of the body has to work together." },
    body: { name: "Mars", why: "It is red with iron, and so is your blood.", sign: "strength", glyph: "mars" },
  },
};
export const FIGURE_NAMES = Object.keys(FIGURES);
/** For a field added later, until it gets a figure of its own. */
export const NEW_FIELD: Figure = {
  stone: { name: "An empty niche", why: "A place kept for something new." },
  body: { name: "A new star", why: "Nobody has named it yet.", sign: "", glyph: "star" },
};
export const figureOf = (name: string): Figure => FIGURES[name] ?? NEW_FIELD;

/** Drawn on a 24 by 24 grid, because phones show the typed signs as coloured stickers. */
export const GLYPHS: Record<string, string> = {
  sun: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM12 11.4a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2z",
  moon: "M15.5 4a8.2 8.2 0 1 0 0 16 9.6 9.6 0 0 1 0-16z",
  mercury: "M7.6 3a4.4 3.6 0 0 0 8.8 0M12 6.6a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8zM12 15.4V22M8.8 18.8h6.4",
  venus: "M12 3a5.2 5.2 0 1 1 0 10.4A5.2 5.2 0 0 1 12 3zM12 13.4V21.4M8.2 17.4h7.6",
  earth: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM4 12h16M12 4v16",
  mars: "M10 9.2a5.6 5.6 0 1 1 0 11.2 5.6 5.6 0 0 1 0-11.2zM14 11L20.4 4.2M15 3.8h5.6v5.6",
  jupiter: "M6 6.4c2.6-3.6 7-2.4 7 1.4 0 3.6-3.4 6.4-7.4 7.6H18.4M15.4 9.8V21",
  saturn: "M8.6 3v15M5.4 6.4h6.6M8.6 12.2c2-3.2 7.4-2.8 7.4 1.2 0 3.2-3.4 4-3 6.4.3 1.5 2 1.8 3.2.6",
  uranus: "M6 3v9M18 3v9M6 7.6h12M12 3v11.4M12 14.4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  neptune: "M5 5.4c0 5 2.6 8 7 8s7-3 7-8M3.4 7l1.6-2.6L6.8 7M17.2 7L19 4.4 20.6 7M12 3.4V21.4M10.2 6L12 3.4 13.8 6M8.8 17.6h6.4",
  star: "M12 2.6l1.5 7.9 7.9 1.5-7.9 1.5L12 21.4l-1.5-7.9L2.6 12l7.9-1.5z",
};
/** The twelve signs, in the order the sun visits them. */
export const ZODIAC: [string, string][] = [
  ["Aries", "M12 20.5V9.5c0-3.4-1.6-5.6-4-5.6-2 0-3.3 1.5-3.3 3.2 0 1.6 1 2.6 2.3 2.7M12 9.5c0-3.4 1.6-5.6 4-5.6 2 0 3.3 1.5 3.3 3.2 0 1.6-1 2.6-2.3 2.7"],
  ["Taurus", "M5.4 3.6c1 3.6 3.4 5.2 6.6 5.2s5.6-1.6 6.6-5.2M12 8.8a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6z"],
  ["Gemini", "M5 4c4.4 2 9.6 2 14 0M5 20c4.4-2 9.6-2 14 0M9 5.3v13.4M15 5.3v13.4"],
  ["Cancer", "M4 9.6C6.4 6 13 4.6 20 7M7 7.6a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2zM20 14.4c-2.4 3.6-9 5-16 2.6M17 11.2a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z"],
  ["Leo", "M7.4 11.4a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4zM9.4 12.4C8.2 9.6 7 8.4 8 6.2c1.4-3 7-3.2 8.2.2 1 3-2.2 6.8-2.2 10.4 0 2.6 2.4 3.6 4.4 1.8"],
  ["Virgo", "M4 5c1.6 0 2 1 2 2.4V17M6 8c.6-2 4-2.6 4 .4V17M10 8c.6-2 4-2.6 4 .4v8c0 2 1 3.4 3 4.2M14 10.6c1.6-2.4 5.4-1.6 5 1.6-.4 3-3.4 5-6.2 6.8"],
  ["Libra", "M4 19.4h16M4 15.4h5.4a5 5 0 1 1 5.2 0H20"],
  ["Scorpio", "M4 5c1.6 0 2 1 2 2.4V17M6 8c.6-2 4-2.6 4 .4V17M10 8c.6-2 4-2.6 4 .4v7.8c0 2.2 2 3 5 2.6M16.8 16.4l2.6 2.4-2.6 2.4"],
  ["Sagittarius", "M4.6 19.4L19 5M12.6 5H19v6.4M7 11l6 6"],
  ["Capricorn", "M4 5.6c2 0 2.8 1.4 2.8 3.6v6.4M6.8 9c.8-3 5.4-3.8 5.4.6v6.6c0 2.4-1.2 4-3.4 4.2M12.2 14.2c0-4 6.6-4.4 6.6 0 0 4.2-6.6 4.2-6.6 0z"],
  ["Aquarius", "M3.6 10.4l3.4-3 3 3 3.4-3 3 3 3.4-3M3.6 16.8l3.4-3 3 3 3.4-3 3 3 3.4-3"],
  ["Pisces", "M6 4c3.4 4.8 3.4 11.2 0 16M18 4c-3.4 4.8-3.4 11.2 0 16M4.6 12h14.8"],
];
export function Glyph({ path, size = 24 }: { path: string; size?: number }) {
  return <svg className="icon glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}
