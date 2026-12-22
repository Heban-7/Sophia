/**
 * Dates are plain "YYYY-MM-DD" strings in local time and times are minutes after
 * midnight. That keeps a 5:30 PM session at 5:30 PM wherever the reader is.
 */
export type Day = string;

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

export function toDay(d: Date): Day {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Noon avoids daylight-saving edges when adding days. */
export function fromDay(day: Day): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export const today = (): Day => toDay(new Date());

export function minuteNow(d = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function addDays(day: Day, n: number): Day {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export const weekday = (day: Day): number => fromDay(day).getDay();

export function daysBetween(a: Day, b: Day): number {
  return Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);
}

/** First day of the week that holds `day`. weekStart: 0 = Sunday, 1 = Monday. */
export function startOfWeek(day: Day, weekStart = 1): Day {
  return addDays(day, -((weekday(day) - weekStart + 7) % 7));
}

export function eachDay(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const startOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`;

export function formatTime(minute: number, h24 = false): string {
  const m = ((minute % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = pad(m % 60);
  if (h24) return `${pad(h)}:${mm}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}

/** "5:30 to 7:00 PM": the first AM/PM is dropped when both sides share it. */
export function formatRange(start: number, minutes: number, h24 = false): string {
  const a = formatTime(start, h24);
  const b = formatTime(start + minutes, h24);
  const same = !h24 && a.slice(-2) === b.slice(-2);
  return `${same ? a.slice(0, -3) : a} to ${b}`;
}

export function formatMinutes(total: number): string {
  const t = Math.round(total);
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatDay(day: Day, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = fromDay(day);
  const base = `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
  return `${opts.weekday ? `${DAY_NAMES[d.getDay()]}, ` : ""}${base}${opts.year ? ` ${d.getFullYear()}` : ""}`;
}

/** "Today", "Tomorrow", "Friday", then a full date further out. */
export function relativeDay(day: Day, now: Day = today()): string {
  const n = daysBetween(now, day);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n > 1 && n < 7) return DAY_NAMES[weekday(day)];
  if (n < 0 && n > -7) return `Last ${DAY_NAMES[weekday(day)]}`;
  return formatDay(day, { year: day.slice(0, 4) !== now.slice(0, 4) });
}
