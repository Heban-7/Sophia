import { addDays, eachDay, minuteNow, startOfWeek, today, weekday, type Day } from "./dates.ts";
import type { ExtraSlot, Occurrence, Pause, Schedule, Session, Slot, SlotChange } from "./types.ts";

export interface PlanData {
  schedules: Schedule[]; changes: SlotChange[]; extras: ExtraSlot[]; pauses: Pause[]; sessions: Session[];
}
export interface Clock { day: Day; minute: number }
export const clockNow = (): Clock => ({ day: today(), minute: minuteNow() });

/** How far outside a planned block reading can start or end and still belong to it. */
const NEAR = 60;

/**
 * The schedule in force on a day. One with an end date wins over an open-ended
 * one, so "Exam month" sits on top of the usual week without editing it.
 */
export function scheduleOn(schedules: Schedule[], day: Day): Schedule | null {
  const live = schedules.filter((s) => s.starts_on <= day && (!s.ends_on || s.ends_on >= day));
  live.sort(
    (a, b) =>
      Number(Boolean(b.ends_on)) - Number(Boolean(a.ends_on)) ||
      b.starts_on.localeCompare(a.starts_on) ||
      b.created_at.localeCompare(a.created_at),
  );
  return live[0] ?? null;
}

export const isPaused = (pauses: Pause[], day: Day): boolean =>
  pauses.some((p) => p.from_date <= day && (!p.to_date || p.to_date >= day));

const slotLive = (s: Slot, day: Day) => (!s.valid_from || s.valid_from <= day) && (!s.valid_to || s.valid_to >= day);

/** Every planned block between two days, matched with the reading that happened. */
export function occurrences(data: PlanData, from: Day, to: Day, clock: Clock = clockNow()): Occurrence[] {
  const out: Occurrence[] = [];
  const changeFor = new Map(data.changes.map((c) => [`${c.slot_id}@${c.date}`, c]));

  // A session moved into this range may have been planned outside it.
  const days = new Set(eachDay(from, to));
  for (const c of data.changes) if (c.action === "move" && c.new_date && days.has(c.new_date)) days.add(c.date);

  for (const day of days) {
    const schedule = scheduleOn(data.schedules, day);
    for (const slot of schedule?.slots ?? []) {
      if (slot.weekday !== weekday(day) || !slotLive(slot, day)) continue;
      const key = `${slot.id}@${day}`;
      const change = changeFor.get(key);
      const moved = change?.action === "move";
      const date = (moved && change.new_date) || day;
      if (date < from || date > to) continue;
      out.push({
        key, slot_id: slot.id, extra_id: null, date, planned_date: day, label: slot.label, moved,
        start_minute: (moved ? change.new_start : null) ?? slot.start_minute,
        minutes: (moved ? change.new_minutes : null) ?? slot.minutes,
        state: change?.action === "skip" ? "skipped" : isPaused(data.pauses, date) ? "paused" : "upcoming",
        session_ids: [], read_minutes: 0,
      });
    }
  }
  for (const e of data.extras) {
    if (e.date < from || e.date > to) continue;
    out.push({
      key: `extra:${e.id}`, slot_id: null, extra_id: e.id, date: e.date, planned_date: e.date,
      start_minute: e.start_minute, minutes: e.minutes, label: e.label, moved: false,
      state: "upcoming", session_ids: [], read_minutes: 0,
    });
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.start_minute - b.start_minute);

  matchSessions(out, data.sessions);

  for (const o of out) {
    if (o.session_ids.length) o.state = "kept";
    else if (o.state === "upcoming") {
      const end = o.start_minute + o.minutes;
      if (o.date < clock.day || (o.date === clock.day && end <= clock.minute)) o.state = "passed";
      else if (o.date === clock.day && o.start_minute <= clock.minute) o.state = "now";
    }
  }
  return out;
}

/** Reading started from a planned block carries its key. Anything else is matched by time. */
function matchSessions(occ: Occurrence[], sessions: Session[]): void {
  const byKey = new Map(occ.map((o) => [o.key, o]));
  const add = (o: Occurrence, s: Session) => {
    o.session_ids.push(s.id);
    o.read_minutes += s.minutes;
  };
  const loose: Session[] = [];
  for (const s of sessions) {
    const o = s.planned_key ? byKey.get(s.planned_key) : undefined;
    if (o) add(o, s);
    else loose.push(s);
  }
  for (const s of loose) {
    const sameDay = occ.filter((o) => o.date === s.date);
    if (!sameDay.length) continue;
    if (s.start_minute === null) {
      const free = sameDay.find((o) => !o.session_ids.length);
      if (free) add(free, s);
      continue;
    }
    const start = s.start_minute;
    const near = sameDay
      .filter((o) => start < o.start_minute + o.minutes + NEAR && start + s.minutes > o.start_minute - NEAR)
      .sort((a, b) => Math.abs(a.start_minute - start) - Math.abs(b.start_minute - start));
    if (near[0]) add(near[0], s);
  }
}

export function nextOccurrence(data: PlanData, clock: Clock = clockNow(), horizon = 60): Occurrence | null {
  return (
    occurrences(data, clock.day, addDays(clock.day, horizon), clock).find(
      (o) => o.state === "now" || o.state === "upcoming",
    ) ?? null
  );
}

/** Weeks in a row with any reading. A fully paused week is stepped over, and this week never breaks it. */
export function weekRun(sessions: Session[], pauses: Pause[], weekStart: number, now: Day = today()): number {
  const read = new Set(sessions.map((s) => startOfWeek(s.date, weekStart)));
  const first = [...read].sort()[0];
  if (!first) return 0;
  const current = startOfWeek(now, weekStart);
  let run = 0;
  for (let w = current; w >= first; w = addDays(w, -7)) {
    if (read.has(w)) run++;
    else if (w === current || eachDay(w, addDays(w, 6)).every((d) => isPaused(pauses, d))) continue;
    else break;
  }
  return run;
}
