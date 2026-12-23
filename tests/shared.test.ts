import { describe, expect, it } from "vitest";
import { parseBookList } from "../shared/booklist.ts";
import { addDays, formatRange, relativeDay, startOfWeek } from "../shared/dates.ts";
import { nextOccurrence, occurrences, scheduleOn, weekRun, type PlanData } from "../shared/planner.ts";
import { remindersFor } from "../shared/reminders.ts";
import type { Occurrence, Schedule, Session, Slot } from "../shared/types.ts";

const slot = (id: string, weekday: number, start: number, minutes: number, extra: Partial<Slot> = {}): Slot => ({
  id, schedule_id: "s", weekday, start_minute: start, minutes, label: "", valid_from: null, valid_to: null, ...extra,
});
const usual: Schedule = {
  id: "s", name: "Usual", starts_on: "2026-01-01", ends_on: null, created_at: "1",
  slots: [slot("mon", 1, 1050, 90), slot("wed", 3, 1050, 90), slot("fri", 5, 1050, 90), slot("sat1", 6, 870, 150), slot("sat2", 6, 1200, 120)],
};
const session = (date: string, extra: Partial<Session> = {}): Session => ({
  id: `${date}-${extra.start_minute ?? "x"}`, book_id: null, date, start_minute: null, minutes: 30, from_page: null, to_page: null,
  remark: "", planned_key: null, created_at: "", ...extra,
});
const plan = (p: Partial<PlanData> = {}): PlanData => ({ schedules: [usual], changes: [], extras: [], pauses: [], sessions: [], ...p });
// Monday 7 to Sunday 13 December 2026, seen from Wednesday at noon.
const clock = { day: "2026-12-09", minute: 720 };
const week = (p: Partial<PlanData> = {}) => occurrences(plan(p), "2026-12-07", "2026-12-13", clock);
import { moon, romanDay } from "../shared/heavens.ts";
import { roman } from "../shared/journey.ts";

describe("dates", () => {
  it("finds the start of the week for either convention", () => {
    expect(startOfWeek("2026-12-13", 1)).toBe("2026-12-07");
    expect(startOfWeek("2026-12-13", 0)).toBe("2026-12-13");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("writes times the way people say them", () => {
    expect(formatRange(1050, 90)).toBe("5:30 to 7:00 PM");
    expect(formatRange(690, 60)).toBe("11:30 AM to 12:30 PM");
    expect(formatRange(1050, 90, true)).toBe("17:30 to 19:00");
    expect(relativeDay("2026-12-10", "2026-12-09")).toBe("Tomorrow");
  });
});

describe("planner", () => {
  it("lays out the weekly schedule and knows what has passed", () => {
    expect(week().map((o) => [o.date, o.state])).toEqual([
      ["2026-12-07", "passed"], ["2026-12-09", "upcoming"], ["2026-12-11", "upcoming"], ["2026-12-12", "upcoming"], ["2026-12-12", "upcoming"],
    ]);
  });
  it("counts any reading near the planned time as keeping the session", () => {
    const o = week({ sessions: [session("2026-12-07", { start_minute: 1140, minutes: 10 })] })[0];
    expect(o).toMatchObject({ state: "kept", read_minutes: 10 });
  });
  it("does not count reading at a different time of day", () => {
    expect(week({ sessions: [session("2026-12-07", { start_minute: 420 })] })[0].state).toBe("passed");
  });
  it("gives two Saturday sessions to two Saturday blocks", () => {
    const o = week({ sessions: [session("2026-12-12", { start_minute: 880 }), session("2026-12-12", { start_minute: 1210 })] });
    expect(o.slice(3).map((x) => x.session_ids.length)).toEqual([1, 1]);
  });
  it("skips, moves across weeks, and pauses", () => {
    const change = { id: "c", new_date: null, new_start: null, new_minutes: null };
    expect(week({ changes: [{ ...change, slot_id: "wed", date: "2026-12-09", action: "skip" }] })[1].state).toBe("skipped");
    const moved = week({ changes: [{ ...change, slot_id: "mon", date: "2026-12-14", action: "move", new_date: "2026-12-13", new_start: 600 }] });
    expect(moved.at(-1)).toMatchObject({ date: "2026-12-13", start_minute: 600, minutes: 90, moved: true, key: "mon@2026-12-14" });
    expect(week({ pauses: [{ id: "p", from_date: "2026-12-10", to_date: null, reason: "" }] }).slice(2).every((o) => o.state === "paused")).toBe(true);
  });
  it("lets a dated schedule sit on top of the usual one", () => {
    const exams: Schedule = { id: "e", name: "Exams", starts_on: "2026-12-07", ends_on: "2026-12-13", created_at: "2", slots: [slot("sun", 0, 600, 60)] };
    expect(week({ schedules: [usual, exams] }).map((o) => o.key)).toEqual(["sun@2026-12-13"]);
    expect(scheduleOn([usual, exams], "2026-12-14")?.id).toBe("s");
  });
  it("finds the next session", () => {
    expect(nextOccurrence(plan(), clock)?.date).toBe("2026-12-09");
    expect(nextOccurrence(plan(), { day: "2026-12-09", minute: 1060 })?.state).toBe("now");
    expect(nextOccurrence(plan({ schedules: [] }), clock)).toBeNull();
  });
  it("keeps a weekly run through pauses but not through an empty week", () => {
    const read = [session("2026-11-18"), session("2026-12-02")];
    const pause = [{ id: "p", from_date: "2026-11-23", to_date: "2026-11-29", reason: "" }];
    expect(weekRun(read, pause, 1, "2026-12-09")).toBe(2);
    expect(weekRun(read, [], 1, "2026-12-09")).toBe(1);
    expect(weekRun([], [], 1, "2026-12-09")).toBe(0);
  });
});

describe("pasted book lists", () => {
  it("reads headings, numbering, authors and years", () => {
    const list = `# Philosophy\n1. Meditations by Marcus Aurelius\n- The Republic - Plato (375)\n\nNeuroscience:\n* "Behave" — Robert Sapolsky\nIncognito\n**Faith**\n• Confessions by Augustine`;
    expect(parseBookList(list)).toEqual([
      { title: "Meditations", author: "Marcus Aurelius", year: null, category: "Philosophy" },
      { title: "The Republic", author: "Plato", year: 375, category: "Philosophy" },
      { title: "Behave", author: "Robert Sapolsky", year: null, category: "Neuroscience" },
      { title: "Incognito", author: "", year: null, category: "Neuroscience" },
      { title: "Confessions", author: "Augustine", year: null, category: "Faith" },
    ]);
  });
  it("keeps titles that only look like they have an author or number", () => {
    expect(parseBookList("Death by a thousand cuts\n1984 by George Orwell\nCatch-22 - Joseph Heller").map((b) => [b.title, b.author])).toEqual([
      ["Death by a thousand cuts", ""], ["1984", "George Orwell"], ["Catch-22", "Joseph Heller"],
    ]);
  });
  it("reads a list written with commas, but not a title that has one", () => {
    const read = (s: string) => parseBookList(s).map((b) => [b.title, b.author]);
    expect(read("Meditations, Marcus Aurelius\nConfessions, Augustine of Hippo\nGuns, Germs, and Steel, Jared Diamond\nThinking, Fast and Slow")).toEqual([
      ["Meditations", "Marcus Aurelius"], ["Confessions", "Augustine of Hippo"], ["Guns, Germs, and Steel", "Jared Diamond"], ["Thinking, Fast and Slow", ""],
    ]);
    expect(read("Thinking, Fast and Slow\nGuns, Germs, and Steel\nBehave")).toEqual([["Thinking, Fast and Slow", ""], ["Guns, Germs, and Steel", ""], ["Behave", ""]]);
    expect(read("Eats, Shoots\nMeditations by Marcus Aurelius")).toEqual([["Eats, Shoots", ""], ["Meditations", "Marcus Aurelius"]]);
  });
});

describe("reminders", () => {
  const planned = (date: string, start: number, extra: Partial<Occurrence> = {}): Occurrence => ({
    key: date, slot_id: "s", extra_id: null, date, planned_date: date, start_minute: start, minutes: 90, label: "", moved: false,
    state: "upcoming", session_ids: [], read_minutes: 0, ...extra,
  });
  const now = new Date(2026, 11, 23, 17, 0);
  const book = { title: "The Brain", current_page: 60 };

  it("speaks a little before each session that is still to come", () => {
    const [first, second] = remindersFor([planned("2026-12-23", 1050), planned("2026-12-25", 1050)], 10, book, false, now);
    expect(first.at).toEqual(new Date(2026, 11, 23, 17, 20));
    expect(first.title).toBe("Reading at 5:30 PM");
    expect(first.body).toContain("The Brain, from page 60");
    expect(second.at).toEqual(new Date(2026, 11, 25, 17, 20));
    expect(second.id).not.toBe(first.id);
  });
  it("stays quiet about skipped, paused and finished sessions, and moments already gone", () => {
    const quiet = (["now", "kept", "passed", "skipped", "paused"] as const).map((state) => planned("2026-12-24", 1050, { state }));
    expect(remindersFor([...quiet, planned("2026-12-23", 1025)], 30, book, false, now)).toEqual([]);
  });
  it("counts back past midnight, and names the session when there is no book", () => {
    const [r] = remindersFor([planned("2026-12-25", 20, { label: "Night reading" })], 60, undefined, true, now);
    expect(r.at).toEqual(new Date(2026, 11, 24, 23, 20));
    expect(r.body).toContain("Night reading");
    expect(remindersFor([planned("2026-12-25", 1050)], 0, undefined, true, now)[0]).toMatchObject({ title: "Time to read", at: new Date(2026, 11, 25, 17, 30) });
  });
});

describe("older calendars", () => {
  it("counts back to the Kalends, the Nones and the Ides, as Romans did", () => {
    const days = { "2026-01-01": "Kal. Ian.", "2026-02-14": "a.d. XVI Kal. Mar.", "2026-03-14": "Prid. Id. Mar.", "2026-03-15": "Id. Mar.", "2026-07-05": "a.d. III Non. Iul.", "2026-12-23": "a.d. X Kal. Ian.", "2026-12-31": "Prid. Kal. Ian." };
    expect(Object.fromEntries(Object.keys(days).map((d) => [d, romanDay(d)]))).toEqual(days);
  });
  it("knows where the moon was at eclipses", () => {
    // The sun over Texas on 8 April 2024, and the moon over the Pacific on 8 November 2022
    expect(moon(new Date("2024-04-08T18:21:00Z"))).toMatchObject({ phase: "New moon", sign: "Aries" });
    expect(moon(new Date("2022-11-08T11:02:00Z"))).toMatchObject({ phase: "Full moon", sign: "Taurus" });
    expect(moon(new Date("2024-04-08T18:21:00Z")).lit).toBeLessThan(0.002);
    expect(moon(new Date("2022-11-08T11:02:00Z")).lit).toBeGreaterThan(0.998);
  });
  it("numbers the fields, with nothing before the first", () => {
    expect([0, 1, 4, 9, 10, 14].map(roman)).toEqual(["N", "I", "IV", "IX", "X", "XIV"]);
  });
});
