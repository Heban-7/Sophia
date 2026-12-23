import { formatRange, formatTime, fromDay } from "./dates.ts";
import type { Book, Occurrence } from "./types.ts";

export interface Reminder { id: number; at: Date; title: string; body: string }

/** What the phone should say before each planned session that is still to come. */
export function remindersFor(occurrences: Occurrence[], before: number, book: Pick<Book, "title" | "current_page"> | undefined, h24: boolean, now = new Date()): Reminder[] {
  return occurrences
    .filter((o) => o.state === "upcoming")
    .map((o, i) => {
      const at = fromDay(o.date);
      at.setHours(0, o.start_minute - before, 0, 0);
      return {
        id: i + 1, at, title: before ? `Reading at ${formatTime(o.start_minute, h24)}` : "Time to read",
        body: `${book ? `${book.title}${book.current_page ? `, from page ${book.current_page}` : ""}` : o.label || "Any book you like"}. ${formatRange(o.start_minute, o.minutes, h24)}.`,
      };
    })
    .filter((r) => r.at > now);
}
