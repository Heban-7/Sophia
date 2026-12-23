import { addDays, fromDay, type Day } from "./dates.ts";

/* Two older ways of saying what day it is. */

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const PHASES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
const rad = Math.PI / 180;
const turn = (d: number) => ((d % 360) + 360) % 360;

export interface Moon { /** Degrees past new moon. */ angle: number; /** The part of the disc that is lit. */ lit: number; phase: string; sign: string }
/** Where the moon is, to within a degree or two: enough to name its phase and its sign. */
export function moon(at: Date): Moon {
  const d = at.getTime() / 86_400_000 - 10_957.5;
  const g = turn(357.529 + 0.98560028 * d) * rad;
  const sun = 280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  const m = turn(134.963 + 13.064993 * d) * rad, e = turn(297.85 + 12.190749 * d) * rad;
  const lon = 218.316 + 13.176396 * d + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * e - m) + 0.658 * Math.sin(2 * e) - 0.186 * Math.sin(g);
  const angle = turn(lon - sun);
  // The four named moments last about a day and a half. The stretches between them have names of their own.
  const quarter = Math.round(angle / 90), near = Math.abs(angle - quarter * 90) < 9;
  return { angle, lit: (1 - Math.cos(angle * rad)) / 2, phase: PHASES[near ? (quarter % 4) * 2 : Math.floor(angle / 90) * 2 + 1], sign: SIGNS[Math.floor(turn(lon) / 30)] };
}

const MONTHS = ["Ian", "Feb", "Mar", "Apr", "Mai", "Iun", "Iul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COUNT = ["", "", "", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX"];
/** The day as a Roman wrote it: counted back, both ends included, from the next Kalends, Nones or Ides. */
export function romanDay(day: Day): string {
  const d = fromDay(day);
  const long = [2, 4, 6, 9].includes(d.getMonth());
  const nones = long ? 7 : 5, ides = long ? 15 : 13, n = d.getDate();
  const [name, last, month] = n === 1 ? ["Kal.", 1, d.getMonth()] as const
    : n <= nones ? ["Non.", nones, d.getMonth()] as const
    : n <= ides ? ["Id.", ides, d.getMonth()] as const
    : ["Kal.", new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() + 1, fromDay(addDays(day, 20)).getMonth()] as const;
  const left = last - n;
  return left === 0 ? `${name} ${MONTHS[month]}.` : left === 1 ? `Prid. ${name} ${MONTHS[month]}.` : `a.d. ${COUNT[left + 1]} ${name} ${MONTHS[month]}.`;
}
