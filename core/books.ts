import { today, type Day } from "../shared/dates.ts";
import type { Book, BookStatus, ItemType, Reading, Session } from "../shared/types.ts";
import { newId, now, type Row, type Store } from "./db.ts";

export class NotFound extends Error {}
export class Invalid extends Error {}

const BOOK_FIELDS = [
  "title", "subtitle", "author", "description", "genre", "isbn", "publisher", "year", "total_pages",
  "rating", "cover_id", "cover_color", "cover_motif", "link", "position",
] as const;

export interface BookInput {
  title?: string; subtitle?: string; author?: string; description?: string; genre?: string; isbn?: string;
  publisher?: string; year?: number | null; total_pages?: number | null; current_page?: number; status?: BookStatus;
  rating?: number | null; cover_id?: string | null; cover_color?: string | null; cover_motif?: string | null;
  link?: string; position?: number; started_on?: Day | null; finished_on?: Day | null;
  category_ids?: string[]; collection_ids?: string[]; topics?: string[];
}

/* Topics are plain names shared by books, notes and ideas. */
export function setTopics(store: Store, type: ItemType, id: string, names: string[]): void {
  store.run("DELETE FROM topic_items WHERE item_type = ? AND item_id = ?", type, id);
  for (const name of new Set(names.map((n) => n.trim()).filter(Boolean))) {
    store.run("INSERT OR IGNORE INTO topics (id, name) VALUES (?, ?)", newId(), name);
    const topic = store.get<{ id: string }>("SELECT id FROM topics WHERE name = ?", name)!;
    store.insert("topic_items", { topic_id: topic.id, item_type: type, item_id: id }, "INSERT OR IGNORE");
  }
  store.run("DELETE FROM topics WHERE id NOT IN (SELECT topic_id FROM topic_items)");
}

export function topicsFor(store: Store, type: ItemType): Map<string, string[]> {
  const rows = store.all<{ item_id: string; name: string }>(
    "SELECT i.item_id, t.name FROM topic_items i JOIN topics t ON t.id = i.topic_id WHERE i.item_type = ? ORDER BY t.name",
    type,
  );
  return group(rows, (r) => r.item_id, (r) => r.name);
}

export function group<T, V>(rows: T[], key: (r: T) => string, value: (r: T) => V): Map<string, V[]> {
  const map = new Map<string, V[]>();
  for (const r of rows) {
    const k = key(r);
    const list = map.get(k);
    if (list) list.push(value(r));
    else map.set(k, [value(r)]);
  }
  return map;
}

export function listBooks(store: Store, id?: string): Book[] {
  const where = id ? "WHERE b.id = ?" : "";
  const rows = store.all<Row & { id: string }>(
    `SELECT b.*, r.started_on, r.finished_on,
       (SELECT coalesce(sum(minutes), 0) FROM sessions s WHERE s.book_id = b.id) AS minutes_read,
       (SELECT count(*) FROM notes n WHERE n.book_id = b.id) AS note_count,
       (SELECT count(*) FROM ideas i WHERE i.book_id = b.id AND trim(i.text) <> '') AS idea_count
     FROM books b
     LEFT JOIN readings r ON r.id = (SELECT id FROM readings WHERE book_id = b.id ORDER BY created_at DESC, rowid DESC LIMIT 1)
     ${where} ORDER BY b.position, b.added_at`,
    ...(id ? [id] : []),
  );
  const cats = group(store.all<{ book_id: string; category_id: string }>("SELECT * FROM book_categories"), (r) => r.book_id, (r) => r.category_id);
  const cols = group(store.all<{ book_id: string; collection_id: string }>("SELECT * FROM book_collections"), (r) => r.book_id, (r) => r.collection_id);
  const topics = topicsFor(store, "book");
  return rows.map((r) => ({
    ...(r as unknown as Book),
    category_ids: cats.get(r.id) ?? [], collection_ids: cols.get(r.id) ?? [], topics: topics.get(r.id) ?? [],
  }));
}

export function getBook(store: Store, id: string): Book {
  const book = listBooks(store, id)[0];
  if (!book) throw new NotFound("That book is no longer in the library.");
  return book;
}

export const readingsOf = (store: Store, id: string): Reading[] =>
  store.all<Reading>("SELECT id, book_id, started_on, finished_on FROM readings WHERE book_id = ? ORDER BY created_at DESC, rowid DESC", id);

export function createBook(store: Store, input: BookInput): Book {
  if (!input.title?.trim()) throw new Invalid("A book needs a title.");
  return store.tx(() => {
    const id = newId();
    const last = store.get<{ p: number | null }>("SELECT max(position) AS p FROM books")!.p ?? -1;
    store.insert("books", { id, title: input.title!.trim(), position: last + 1, added_at: now(), updated_at: now() });
    return updateBook(store, id, { ...input, title: input.title!.trim() });
  });
}

export function updateBook(store: Store, id: string, input: BookInput): Book {
  return store.tx(() => {
    const before = getBook(store, id);
    if (input.title !== undefined && !input.title.trim()) throw new Invalid("A book needs a title.");
    const patch: Row = { updated_at: now() };
    for (const f of BOOK_FIELDS) if (input[f] !== undefined) patch[f] = input[f];
    store.update("books", id, patch);

    if (input.category_ids) {
      store.run("DELETE FROM book_categories WHERE book_id = ?", id);
      for (const c of new Set(input.category_ids)) store.insert("book_categories", { book_id: id, category_id: c });
    }
    if (input.collection_ids) {
      const keep = new Set(input.collection_ids);
      for (const c of before.collection_ids) {
        if (!keep.has(c)) store.run("DELETE FROM book_collections WHERE book_id = ? AND collection_id = ?", id, c);
      }
      for (const c of keep) {
        const n = store.get<{ n: number }>("SELECT count(*) AS n FROM book_collections WHERE collection_id = ?", c)!.n;
        store.insert("book_collections", { book_id: id, collection_id: c, position: n }, "INSERT OR IGNORE");
      }
    }
    if (input.topics) setTopics(store, "book", id, input.topics);

    if (input.status && input.status !== before.status) changeStatus(store, before, input);
    if (input.current_page !== undefined) moveBookmark(store, id, input.current_page, today(), null);
    if (input.started_on !== undefined || input.finished_on !== undefined) {
      const latest = readingsOf(store, id)[0];
      const dates: Row = {};
      if (input.started_on !== undefined) dates.started_on = input.started_on;
      if (input.finished_on !== undefined) dates.finished_on = input.finished_on;
      if (latest) store.update("readings", latest.id, dates);
      else if (input.started_on || input.finished_on) store.insert("readings", { id: newId(), book_id: id, created_at: now(), ...dates });
      settleDates(store, id, Boolean(input.started_on));
    }
    return getBook(store, id);
  });
}

/** A book cannot be finished before it is opened. A start you typed is an error to report; one Sophia filled in just moves. */
function settleDates(store: Store, id: string, typed: boolean): void {
  const r = readingsOf(store, id)[0];
  if (!r?.started_on || !r.finished_on || r.started_on <= r.finished_on) return;
  if (typed) throw new Invalid("The finish date is before the start date.");
  const first = store.get<{ d: Day | null }>("SELECT min(date) AS d FROM sessions WHERE book_id = ? AND date <= ?", id, r.finished_on)!.d;
  store.update("readings", r.id, { started_on: first });
}

function changeStatus(store: Store, before: Book, input: BookInput): void {
  const { id } = before;
  store.update("books", id, { status: input.status });
  const latest = readingsOf(store, id)[0];
  const open = latest && !latest.finished_on ? latest : null;
  if (input.status === "reading" && !open) {
    store.insert("readings", { id: newId(), book_id: id, started_on: today(), finished_on: null, created_at: now() });
    // A new time through the book starts at the first page. The old one stays in its history.
    if (before.status === "finished") store.update("books", id, { current_page: 0 });
  }
  if (input.status === "finished") {
    if (open) store.update("readings", open.id, { finished_on: today() });
    else store.insert("readings", { id: newId(), book_id: id, started_on: null, finished_on: today(), created_at: now() });
    const total = input.total_pages ?? before.total_pages;
    if (total) {
      // Pages only count as read here if the book was actually open. Adding an old favourite is not reading it today.
      if (before.status === "reading") moveBookmark(store, id, total, today(), null);
      else store.update("books", id, { current_page: total });
    }
  }
}

/** Every page change is logged, so pages read can be counted by day whether or not a session was timed. */
export function moveBookmark(store: Store, bookId: string, page: number, date: Day, sessionId: string | null): void {
  const b = store.get<{ current_page: number; total_pages: number | null }>("SELECT current_page, total_pages FROM books WHERE id = ?", bookId);
  if (!b) throw new NotFound("That book is no longer in the library.");
  const to = Math.max(0, b.total_pages ? Math.min(page, b.total_pages) : page);
  if (to === b.current_page) return;
  store.insert("progress_log", { id: newId(), book_id: bookId, session_id: sessionId, date, from_page: b.current_page, to_page: to, created_at: now() });
  store.update("books", bookId, { current_page: to, updated_at: now() });
}

export interface SessionInput {
  book_id?: string | null; date?: Day; start_minute?: number | null; minutes?: number;
  from_page?: number | null; to_page?: number | null; remark?: string; planned_key?: string | null;
}

export const listSessions = (store: Store, from?: Day, to?: Day): Session[] =>
  store.all<Session>("SELECT * FROM sessions WHERE date >= ? AND date <= ? ORDER BY date, start_minute", from ?? "0000", to ?? "9999");

export function createSession(store: Store, input: SessionInput): Session {
  return store.tx(() => {
    const id = newId();
    const date = input.date ?? today();
    if (!input.minutes || input.minutes < 1) throw new Invalid("A session needs at least one minute.");
    let from = input.from_page ?? null;
    if (input.book_id) {
      const book = getBook(store, input.book_id);
      from ??= book.current_page;
      if (book.status !== "reading" && book.status !== "finished") updateBook(store, book.id, { status: "reading" });
    }
    store.insert("sessions", {
      id, book_id: input.book_id ?? null, date, start_minute: input.start_minute ?? null, minutes: Math.round(input.minutes),
      from_page: from, to_page: input.to_page ?? null, remark: input.remark ?? "", planned_key: input.planned_key ?? null, created_at: now(),
    });
    // Writing down last week's reading means the book was opened last week, unless that was an earlier time through it.
    store.run(
      `UPDATE readings SET started_on = ? WHERE book_id = ? AND finished_on IS NULL AND started_on > ?
       AND NOT EXISTS (SELECT 1 FROM readings r WHERE r.book_id = readings.book_id AND r.finished_on >= ?)`,
      date, input.book_id ?? null, date, date,
    );
    logSessionPages(store, id);
    return store.get<Session>("SELECT * FROM sessions WHERE id = ?", id)!;
  });
}

function logSessionPages(store: Store, id: string): void {
  store.run("DELETE FROM progress_log WHERE session_id = ?", id);
  const s = store.get<Session>("SELECT * FROM sessions WHERE id = ?", id)!;
  if (!s.book_id || s.to_page === null) return;
  const from = s.from_page ?? 0;
  if (s.to_page !== from) {
    store.insert("progress_log", { id: newId(), book_id: s.book_id, session_id: id, date: s.date, from_page: from, to_page: s.to_page, created_at: now() });
  }
  // Only the latest reading moves the bookmark. Logging last week's session should not send it back.
  const later = store.get("SELECT 1 FROM progress_log WHERE book_id = ? AND date > ?", s.book_id, s.date);
  if (!later) {
    const total = store.get<{ total_pages: number | null }>("SELECT total_pages FROM books WHERE id = ?", s.book_id)!.total_pages;
    store.update("books", s.book_id, { current_page: total ? Math.min(s.to_page, total) : s.to_page, updated_at: now() });
  }
}

export function updateSession(store: Store, id: string, input: SessionInput): Session {
  return store.tx(() => {
    if (input.minutes !== undefined && input.minutes < 1) throw new Invalid("A session needs at least one minute.");
    if (!store.update("sessions", id, { ...input })) throw new NotFound("That session was already deleted.");
    logSessionPages(store, id);
    return store.get<Session>("SELECT * FROM sessions WHERE id = ?", id)!;
  });
}

export function deleteSession(store: Store, id: string): void {
  if (!store.run("DELETE FROM sessions WHERE id = ?", id)) throw new NotFound("That session was already deleted.");
}

const letters = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
const COVER_TYPES: [mime: string, test: (b: Uint8Array) => boolean][] = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8],
  ["image/png", (b) => letters(b, 0) === "\x89PNG"],
  ["image/webp", (b) => letters(b, 0) === "RIFF" && letters(b, 8) === "WEBP"],
];

export function setCover(store: Store, bookId: string, data: Uint8Array): Book {
  const type = COVER_TYPES.find(([, test]) => test(data));
  if (!type) throw new Invalid("That file is not a JPEG, PNG or WebP picture.");
  if (data.length > 8_000_000) throw new Invalid("That picture is too large. Choose one under 8 MB.");
  return store.tx(() => {
    const book = getBook(store, bookId);
    const id = newId();
    store.insert("covers", { id, mime: type[0], data });
    store.update("books", bookId, { cover_id: id, updated_at: now() });
    if (book.cover_id) store.run("DELETE FROM covers WHERE id = ?", book.cover_id);
    return getBook(store, bookId);
  });
}
