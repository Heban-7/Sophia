import { addDays, startOfMonth, startOfWeek, today, type Day } from "../shared/dates.ts";
import { occurrences, weekRun, isPaused, type PlanData } from "../shared/planner.ts";
import { DEFAULT_SETTINGS, type ExtraSlot, type Goal, type GoalProgress, type Pause, type Schedule, type Settings, type Slot, type SlotChange, type Stats } from "../shared/types.ts";
import { group, Invalid, listSessions, NotFound } from "./books.ts";
import { newId, now, type Store } from "./db.ts";

export function getSettings(store: Store): Settings {
  const s = { ...DEFAULT_SETTINGS, ...store.setting<Partial<Settings>>("preferences", {}) };
  // Parts of the Today page that came with a later version go to the top, where they will be noticed. Any that this version does not know are left out.
  s.home = s.home.filter((x) => DEFAULT_SETTINGS.home.some((h) => h.id === x.id));
  const missing = DEFAULT_SETTINGS.home.filter((h) => !s.home.some((x) => x.id === h.id));
  return missing.length ? { ...s, home: [...missing, ...s.home] } : s;
}

export function planData(store: Store): PlanData {
  const slots = group(store.all<Slot>("SELECT * FROM slots ORDER BY weekday, start_minute"), (s) => s.schedule_id, (s) => s);
  return {
    schedules: store.all<Schedule>("SELECT * FROM schedules ORDER BY starts_on DESC, created_at DESC").map((s) => ({ ...s, slots: slots.get(s.id) ?? [] })),
    changes: store.all<SlotChange>("SELECT * FROM slot_changes"),
    extras: store.all<ExtraSlot>("SELECT * FROM extra_slots"),
    pauses: store.all<Pause>("SELECT * FROM pauses ORDER BY from_date DESC"),
    sessions: listSessions(store),
  };
}

export function createSchedule(store: Store, input: { name: string; starts_on: Day; ends_on?: Day | null; copy_from?: string | null }): string {
  if (input.ends_on && input.ends_on < input.starts_on) throw new Invalid("The schedule ends before it starts.");
  return store.tx(() => {
    const id = newId();
    store.insert("schedules", { id, name: input.name.trim() || "New schedule", starts_on: input.starts_on, ends_on: input.ends_on ?? null, created_at: now() });
    if (input.copy_from) {
      for (const s of store.all<Slot>("SELECT * FROM slots WHERE schedule_id = ? AND valid_to IS NULL", input.copy_from)) {
        store.insert("slots", { ...s, id: newId(), schedule_id: id, valid_from: null });
      }
    }
    return id;
  });
}

export function updateSchedule(store: Store, id: string, input: { name?: string; starts_on?: Day; ends_on?: Day | null }): void {
  const s = store.get<Schedule>("SELECT * FROM schedules WHERE id = ?", id);
  if (!s) throw new NotFound("That schedule was already deleted.");
  const next = { ...s, ...input };
  if (next.ends_on && next.ends_on < next.starts_on) throw new Invalid("The schedule ends before it starts.");
  store.update("schedules", id, { ...input });
}

/** A schedule that has already run is ended rather than erased, so past weeks keep their plan. */
export function deleteSchedule(store: Store, id: string): void {
  const s = store.get<Schedule>("SELECT * FROM schedules WHERE id = ?", id);
  if (!s) throw new NotFound("That schedule was already deleted.");
  if (s.starts_on < today()) store.update("schedules", id, { ends_on: addDays(today(), -1) });
  else store.run("DELETE FROM schedules WHERE id = ?", id);
}

type SlotInput = { weekday: number; start_minute: number; minutes: number; label?: string };

export function createSlot(store: Store, scheduleId: string, s: SlotInput): void {
  const schedule = store.get<Schedule>("SELECT * FROM schedules WHERE id = ?", scheduleId);
  if (!schedule) throw new NotFound("That schedule was deleted.");
  store.insert("slots", {
    id: newId(), schedule_id: scheduleId, weekday: s.weekday, start_minute: s.start_minute, minutes: s.minutes,
    label: s.label ?? "", valid_from: schedule.starts_on < today() ? today() : null,
  });
}

/** Closes a slot yesterday when it has a past, or removes it when it does not. Returns true if it was closed. */
function retire(store: Store, slot: Slot): boolean {
  const since = slot.valid_from ?? store.get<Schedule>("SELECT * FROM schedules WHERE id = ?", slot.schedule_id)!.starts_on;
  if (since >= today()) return false;
  store.update("slots", slot.id, { valid_to: addDays(today(), -1) });
  return true;
}

export function updateSlot(store: Store, id: string, input: Partial<SlotInput>): void {
  store.tx(() => {
    const slot = store.get<Slot>("SELECT * FROM slots WHERE id = ?", id);
    if (!slot) throw new NotFound("That session was removed from the schedule.");
    if (!retire(store, slot)) return void store.update("slots", id, { ...input });
    const next = newId();
    store.insert("slots", { ...slot, ...input, id: next, valid_from: today(), valid_to: null });
    // Anything already arranged from today on follows the new version, unless it is now on another weekday.
    if (input.weekday === undefined || input.weekday === slot.weekday) {
      store.run("UPDATE slot_changes SET slot_id = ? WHERE slot_id = ? AND date >= ?", next, id, today());
      store.run("UPDATE sessions SET planned_key = ? || substr(planned_key, instr(planned_key, '@')) WHERE planned_key LIKE ? || '@%' AND date >= ?", next, id, today());
    }
  });
}

export function deleteSlot(store: Store, id: string): void {
  store.tx(() => {
    const slot = store.get<Slot>("SELECT * FROM slots WHERE id = ?", id);
    if (!slot) throw new NotFound("That session was already removed.");
    if (!retire(store, slot)) store.run("DELETE FROM slots WHERE id = ?", id);
  });
}

export function changeOccurrence(store: Store, key: string, c: { action: "skip" | "move" | "restore"; new_date?: Day; new_start?: number; new_minutes?: number }): void {
  const [slotId, date] = key.split("@");
  if (!date || !store.get("SELECT 1 FROM slots WHERE id = ?", slotId)) throw new NotFound("That session is no longer in the plan.");
  store.run("DELETE FROM slot_changes WHERE slot_id = ? AND date = ?", slotId, date);
  if (c.action === "restore") return;
  store.insert("slot_changes", {
    id: newId(), slot_id: slotId, date, action: c.action,
    new_date: c.new_date ?? null, new_start: c.new_start ?? null, new_minutes: c.new_minutes ?? null,
  });
}

const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);

export function stats(store: Store, weeksBack = 12): Stats {
  const settings = getSettings(store);
  const plan = planData(store);
  const { sessions, pauses } = plan;
  const day = today();
  const week = startOfWeek(day, settings.week_start);
  const month = startOfMonth(day);
  const year = `${day.slice(0, 4)}-01-01`;
  const log = store.all<{ date: Day; pages: number }>("SELECT date, to_page - from_page AS pages FROM progress_log");
  const finished = store.all<{ book_id: string; finished_on: Day }>("SELECT book_id, finished_on FROM readings WHERE finished_on IS NOT NULL ORDER BY finished_on");
  const first = addDays(week, -7 * (weeksBack - 1));
  const occ = occurrences(plan, first, addDays(week, 6));

  const weeks = Array.from({ length: weeksBack }, (_, i) => {
    const w = addDays(first, i * 7);
    const end = addDays(w, 6);
    const inWeek = <T extends { date: Day }>(r: T) => r.date >= w && r.date <= end;
    const planned = occ.filter((o) => inWeek(o) && o.state !== "skipped" && o.state !== "paused");
    return {
      week: w, planned: sum(planned, (o) => o.minutes), read: sum(sessions.filter(inWeek), (s) => s.minutes),
      pages: Math.max(0, sum(log.filter(inWeek), (l) => l.pages)), paused: isPaused(pauses, w) && isPaused(pauses, end),
    };
  });

  const recent = occ.filter((o) => o.date >= addDays(day, -28) && o.date <= day);
  const kept = recent.filter((o) => o.state === "kept").length;
  const due = kept + recent.filter((o) => o.state === "passed").length;

  const since = (from: Day) => ({
    sessions: sessions.filter((s) => s.date >= from).length,
    minutes: sum(sessions.filter((s) => s.date >= from), (s) => s.minutes),
    pages: Math.max(0, sum(log.filter((l) => l.date >= from), (l) => l.pages)),
    books: finished.filter((f) => f.finished_on >= from).length,
  });
  const totals = { week: since(week), month: since(month), year: since(year) };
  const timed = sessions.filter((s) => s.to_page !== null && s.from_page !== null && s.to_page > s.from_page);
  const timedPages = sum(timed, (s) => s.to_page! - s.from_page!);
  const goals = store.all<Goal>("SELECT * FROM goals ORDER BY position").map((g): GoalProgress => ({ ...g, value: totals[g.period][g.metric] }));

  return {
    weeks, week_run: weekRun(sessions, pauses, settings.week_start, day), kept, due,
    total_minutes: sum(sessions, (s) => s.minutes), total_pages: Math.max(0, sum(log, (l) => l.pages)),
    minutes_this_month: totals.month.minutes, pages_this_month: totals.month.pages,
    minutes_this_year: totals.year.minutes, pages_this_year: totals.year.pages,
    finished_this_year: totals.year.books, finished,
    minutes_per_page: timedPages >= 10 ? sum(timed, (s) => s.minutes) / timedPages : null,
    average_session: sessions.length ? sum(sessions, (s) => s.minutes) / sessions.length : null,
    goals,
  };
}

