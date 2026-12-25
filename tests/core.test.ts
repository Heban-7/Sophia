import { unzipSync, strFromU8 } from "fflate";
import type { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addDays, today, weekday } from "../shared/dates.ts";
import { BOOKS, FIELDS, WHOLE } from "../shared/foundation.ts";
import { fieldsOf, inNotebook, light, notebooksOf } from "../shared/journey.ts";
import type { Book, Bootstrap, Graph, Idea, LinkedItem, Note, Occurrence, Schedule, Stats, TrashItem } from "../shared/types.ts";
import { backupNow, dailyBackup, isLibrary, listBackups } from "../core/backup.ts";
import { openBytes, Store } from "../core/db.ts";
import { MIGRATIONS } from "../core/migrations.ts";
import { createRoutes } from "../core/routes.ts";
import { memoryHost } from "./host.ts";

let host: ReturnType<typeof memoryHost>;
let store: Store;
let app: Hono;

beforeEach(async () => {
  host = memoryHost();
  store = await Store.open(host);
  app = createRoutes(store);
});
afterEach(() => {
  store.close();
});

async function call<T = any>(method: string, url: string, data?: unknown): Promise<{ status: number; body: T }> {
  const res = await app.request(`http://localhost${url}`, {
    method, body: data === undefined ? undefined : JSON.stringify(data),
  });
  return { status: res.status, body: (await res.json()) as T };
}
const get = async <T>(url: string) => (await call<T>("GET", url)).body;
const post = async <T = any>(url: string, data: unknown = {}) => (await call<T>("POST", url, data)).body;
const patch = async <T = any>(url: string, data: unknown) => (await call<T>("PATCH", url, data)).body;
const firstBook = async () => (await get<Book[]>("/api/books"))[0];

describe("starter library", () => {
  it("starts with the ten fields, Book Zero, their books and the weekly schedule", async () => {
    const books = await get<Book[]>("/api/books");
    expect(books).toHaveLength(BOOKS.length);
    expect(books.slice(0, 3).map((b) => b.title)).toEqual(["The Scout Mindset", "The Brain", "Livewired"]);
    const boot = await get<Bootstrap>("/api/bootstrap");
    expect(boot.categories).toHaveLength(11);
    const plan = await get<{ schedules: Schedule[] }>("/api/plan");
    expect(plan.schedules[0].slots.map((s) => [s.weekday, s.start_minute, s.minutes])).toEqual([[1, 1050, 90], [3, 1050, 90], [5, 1050, 90], [6, 870, 150], [6, 1200, 120]]);
  });
  it("does not bring starter content back after it is deleted", async () => {
    for (const b of await get<Book[]>("/api/books")) await call("DELETE", `/api/books/${b.id}`);
    for (const c of (await get<Bootstrap>("/api/bootstrap")).categories) await call("DELETE", `/api/categories/${c.id}`);
    store.close();
    store = await Store.open(host);
    app = createRoutes(store);
    expect(await get("/api/books")).toEqual([]);
    expect((await get<Bootstrap>("/api/bootstrap")).categories).toEqual([]);
  });
});

describe("books and progress", () => {
  it("opens and closes a time through the book, and keeps the first when it is read again", async () => {
    const { id } = await firstBook();
    expect((await patch<Book>(`/api/books/${id}`, { status: "reading" })).started_on).toBe(today());
    expect(await patch<Book>(`/api/books/${id}`, { status: "finished" })).toMatchObject({ finished_on: today(), current_page: 288 });
    expect(await patch<Book>(`/api/books/${id}`, { status: "reading" })).toMatchObject({ current_page: 0, finished_on: null });
    expect((await get<any>(`/api/books/${id}`)).readings).toHaveLength(2);
    expect((await get<Stats>("/api/stats")).finished).toHaveLength(1);
  });
  it("does not count pages of a book that was finished before Sophia", async () => {
    const b = await post<Book>("/api/books", { title: "Old favourite", total_pages: 400, status: "finished", finished_on: "2019-05-01" });
    expect(b).toMatchObject({ current_page: 400, finished_on: "2019-05-01" });
    expect(await get<Stats>("/api/stats")).toMatchObject({ total_pages: 0, finished_this_year: 0 });
  });
  it("never shows a book finished before it was started", async () => {
    const { id } = await firstBook();
    const ago = (n: number) => addDays(today(), -n);
    await patch(`/api/books/${id}`, { status: "reading" });
    await post("/api/sessions", { book_id: id, minutes: 40, date: ago(9) });
    expect(await firstBook()).toMatchObject({ started_on: ago(9) });
    await post("/api/sessions", { book_id: id, minutes: 40, date: ago(3) });
    expect(await firstBook()).toMatchObject({ started_on: ago(9) });
    expect(await patch<Book>(`/api/books/${id}`, { status: "finished", finished_on: ago(5) })).toMatchObject({ started_on: ago(9), finished_on: ago(5) });
    expect(await patch<Book>(`/api/books/${id}`, { finished_on: ago(20) })).toMatchObject({ started_on: null, finished_on: ago(20) });
    expect((await call("PATCH", `/api/books/${id}`, { started_on: ago(2), finished_on: ago(4) })).status).toBe(400);
    expect(await firstBook()).toMatchObject({ started_on: null, finished_on: ago(20) });
  });
  it("moves the bookmark from a session, and an older session does not send it back", async () => {
    const { id } = await firstBook();
    await post("/api/sessions", { book_id: id, minutes: 40, to_page: 30 });
    expect(await firstBook()).toMatchObject({ status: "reading", current_page: 30, minutes_read: 40 });
    await post("/api/sessions", { book_id: id, date: addDays(today(), -3), minutes: 20, from_page: 0, to_page: 12 });
    expect((await firstBook()).current_page).toBe(30);
  });
  it("corrects pages when a session is edited", async () => {
    const { id } = await firstBook();
    const s = await post("/api/sessions", { book_id: id, minutes: 40, to_page: 300 });
    expect((await firstBook()).current_page).toBe(288);
    await patch(`/api/sessions/${s.id}`, { to_page: 30 });
    expect((await firstBook()).current_page).toBe(30);
    expect((await get<Stats>("/api/stats")).total_pages).toBe(30);
  });
  it("adds a pasted list once, creating the categories it names", async () => {
    const list = "# Brain & Neuroscience\nBehave by Robert Sapolsky\n# Poetry\nLeaves of Grass by Walt Whitman\nThe Brain by David Eagleman";
    expect(await post("/api/books/list", { list })).toEqual({ added: 2, skipped: 1, ids: [expect.any(String), expect.any(String)] });
    expect(await post("/api/books/list", { list })).toEqual({ added: 0, skipped: 3, ids: [] });
    const { categories } = await get<Bootstrap>("/api/bootstrap");
    expect(categories.filter((c) => c.name === "Brain & Neuroscience")).toHaveLength(1);
    expect(categories.at(-1)?.name).toBe("Poetry");
  });
  it("stores real pictures as covers and refuses anything else", async () => {
    const { id } = await firstBook();
    const put = (data: Buffer) => app.request(`http://localhost/api/books/${id}/cover`, { method: "PUT", body: new Uint8Array(data) });
    expect((await put(Buffer.from("<svg onload=alert(1)>"))).status).toBe(400);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const book = (await (await put(png)).json()) as Book;
    const res = await app.request(`http://localhost/api/covers/${book.cover_id}`);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await res.arrayBuffer()).equals(png)).toBe(true);
  });
});

describe("notes become knowledge", () => {
  const write = async (values: string[]) => {
    const book = await firstBook();
    const note = await post<Note>("/api/notes", { kind: "reading", book_id: book.id });
    const answers = note.answers.map((a) => (a.id === "ideas" ? { ...a, values } : a));
    await patch(`/api/notes/${note.id}`, { answers });
    return { book, note, answers };
  };
  const ideas = async () => (await get<Idea[]>("/api/ideas")).filter((i) => i.note_id);

  it("uses the preferred eight prompts", async () => {
    const note = await post<Note>("/api/notes", { kind: "reading" });
    expect(note.answers).toHaveLength(8);
    expect(note.answers.find((a) => a.id === "ideas")?.values).toHaveLength(3);
  });
  it("lifts answers into ideas and keeps both sides in step", async () => {
    const { note, book } = await write(["Motivated reasoning is a soldier", "", "Maps can be redrawn"]);
    const made = await ideas();
    expect(made.map((i) => i.text).sort()).toEqual(["Maps can be redrawn", "Motivated reasoning is a soldier"]);
    expect(made[0].book_id).toBe(book.id);
    const maps = made.find((i) => i.text.startsWith("Maps"))!;
    await patch(`/api/ideas/${maps.id}`, { text: "Maps must be redrawn" });
    const again = (await get<{ note: Note }>(`/api/notes/${note.id}`)).note;
    expect(again.answers.find((a) => a.id === "ideas")?.values[2]).toBe("Maps must be redrawn");
  });
  it("keeps connections while a line is being rewritten", async () => {
    const { note, answers } = await write(["First wording", "", ""]);
    const [idea] = await ideas();
    const question = (await get<Idea[]>("/api/ideas")).find((i) => i.kind === "question")!;
    await post("/api/links", { from_type: "idea", from_id: idea.id, to_type: "idea", to_id: question.id, relation: "answers", why: "because" });
    const retype = (v: string) => patch(`/api/notes/${note.id}`, { answers: answers.map((a) => (a.id === "ideas" ? { ...a, values: [v, "", ""] } : a)) });
    await retype("");
    expect(await ideas()).toHaveLength(0);
    await retype("Second wording");
    const { links } = await get<{ links: LinkedItem[] }>(`/api/ideas/${question.id}`);
    expect(links).toMatchObject([{ label: "Second wording", relation: "answers", direction: "in", why: "because" }]);
  });
  it("finds words inside answers, but not the prompts themselves", async () => {
    await write(["Intellectual honour", "", ""]);
    const hits = async (q: string) => (await get<{ type: string }[]>(`/api/search?q=${encodeURIComponent(q)}`)).map((h) => h.type).sort();
    expect(await hits("honou")).toEqual(["idea", "note"]);
    expect(await hits("remembering")).toEqual([]);
    expect(await hits('"; DROP TABLE books --')).toEqual([]);
  });
  it("refuses a duplicate or circular connection and maps the rest", async () => {
    const [a, b] = await get<Idea[]>("/api/ideas");
    const link = { from_type: "idea", from_id: a.id, to_type: "idea", to_id: b.id, relation: "relates" };
    expect((await call("POST", "/api/links", link)).status).toBe(201);
    expect((await call("POST", "/api/links", { ...link, from_id: b.id, to_id: a.id })).status).toBe(400);
    expect((await call("POST", "/api/links", { ...link, to_id: a.id })).status).toBe(400);
    const g = await get<Graph>("/api/graph");
    expect(g.edges).toHaveLength(1);
    expect(g.nodes.find((n) => n.id === a.id)?.degree).toBe(1);
  });
  it("leaves an old note alone when its template changes", async () => {
    const note = await post<Note>("/api/notes", { kind: "reading" });
    const template = (await get<Bootstrap>("/api/bootstrap")).templates.find((t) => t.purpose === "reading")!;
    await patch(`/api/templates/${template.id}`, { prompts: [{ id: "only", label: "Only this", hint: "", kind: "text", count: 1 }] });
    expect((await get<{ note: Note }>(`/api/notes/${note.id}`)).note.answers).toHaveLength(8);
    expect((await post<Note>("/api/notes", { kind: "reading" })).answers).toHaveLength(1);
  });
});

describe("trash", () => {
  it("deletes a book but keeps its notes, and puts everything back", async () => {
    const book = await firstBook();
    const note = await post<Note>("/api/notes", { kind: "free", book_id: book.id, body: "Keep me" });
    await post("/api/sessions", { book_id: book.id, minutes: 30, to_page: 20 });
    const [idea] = await get<Idea[]>("/api/ideas");
    await post("/api/links", { from_type: "book", from_id: book.id, to_type: "idea", to_id: idea.id, relation: "relates" });
    const item = (await call<TrashItem>("DELETE", `/api/books/${book.id}`)).body;
    expect((await get<{ note: Note }>(`/api/notes/${note.id}`)).note.book_id).toBeNull();
    expect((await get<{ links: LinkedItem[] }>(`/api/ideas/${idea.id}`)).links).toEqual([]);
    await post(`/api/trash/${item.id}/restore`);
    const back = await get<any>(`/api/books/${book.id}`);
    expect(back.book).toMatchObject({ title: book.title, category_ids: book.category_ids, collection_ids: book.collection_ids, minutes_read: 30 });
    expect([back.notes.length, back.links.length, back.sessions.length]).toEqual([1, 1, 1]);
  });
  it("keeps connected ideas when their note goes", async () => {
    const note = await post<Note>("/api/notes", { kind: "reading" });
    await patch(`/api/notes/${note.id}`, { answers: note.answers.map((a) => (a.id === "ideas" ? { ...a, values: ["linked", "loose", ""] } : a)) });
    const all = await get<Idea[]>("/api/ideas");
    const linked = all.find((i) => i.text === "linked")!;
    await post("/api/links", { from_type: "idea", from_id: linked.id, to_type: "idea", to_id: all.find((i) => i.kind === "question")!.id, relation: "answers" });
    const item = (await call<TrashItem>("DELETE", `/api/notes/${note.id}`)).body;
    const texts = async () => (await get<Idea[]>("/api/ideas")).filter((i) => ["linked", "loose"].includes(i.text)).map((i) => i.text).sort();
    expect(await texts()).toEqual(["linked"]);
    await post(`/api/trash/${item.id}/restore`);
    expect(await texts()).toEqual(["linked", "loose"]);
  });
  it("can restore a note after the book it belonged to was deleted", async () => {
    const book = await firstBook();
    const note = await post<Note>("/api/notes", { kind: "free", book_id: book.id, body: "Orphan" });
    const item = (await call<TrashItem>("DELETE", `/api/notes/${note.id}`)).body;
    await call("DELETE", `/api/books/${book.id}`);
    expect((await call("POST", `/api/trash/${item.id}/restore`)).status).toBe(200);
    expect((await get<{ note: Note }>(`/api/notes/${note.id}`)).note).toMatchObject({ body: "Orphan", book_id: null });
  });
});

describe("a notebook for each field", () => {
  const fields = async () => (await get<Bootstrap>("/api/bootstrap")).categories;
  const read = async (id: string) => (await get<{ note: Note }>(`/api/notes/${id}`)).note;
  it("follows the book of a page, until the page is put somewhere else", async () => {
    const [zero, brain, mind] = await fields(), books = await get<Book[]>("/api/books");
    const note = await post<Note>("/api/notes", { kind: "reading", book_id: books[1].id });
    expect(notebooksOf(note, books)).toEqual([brain.id]);
    await patch(`/api/notes/${note.id}`, { answers: note.answers.map((a) => (a.id === "sentence" ? { ...a, values: ["Look inside."] } : a)) });
    await patch(`/api/notes/${note.id}`, { category_id: mind.id });
    const [idea] = await get<Idea[]>("/api/ideas");
    expect([notebooksOf(await read(note.id), books), notebooksOf(idea, books)]).toEqual([[mind.id], [mind.id]]);
    // On the map its colour is that of the notebook it is in.
    expect((await get<Graph>("/api/graph")).nodes.find((n) => n.id === idea.id)?.category_ids).toEqual([mind.id]);
    const loose = await post<Note>("/api/notes", { kind: "free", body: "Anywhere" }), kept = await post<Idea>("/api/ideas", { text: "Mine", category_id: zero.id });
    expect([inNotebook(loose, "loose", books), inNotebook(loose, "all", books), inNotebook(loose, zero.id, books), inNotebook(kept, zero.id, books)]).toEqual([true, true, false, true]);
  });
  it("loses no page when a field is deleted, also not from the bin", async () => {
    const [zero, , mind] = await fields();
    const stays = await post<Note>("/api/notes", { kind: "free", body: "Stays", category_id: mind.id }), binned = await post<Note>("/api/notes", { kind: "free", body: "Binned", category_id: mind.id }), other = await post<Note>("/api/notes", { kind: "free", body: "Other", category_id: zero.id });
    const item = (await call<TrashItem>("DELETE", `/api/notes/${binned.id}`)).body, back = (await call<TrashItem>("DELETE", `/api/notes/${other.id}`)).body;
    await call("DELETE", `/api/categories/${mind.id}`);
    for (const i of [item, back]) expect((await call("POST", `/api/trash/${i.id}/restore`)).status).toBe(200);
    expect(await Promise.all([stays, binned, other].map(async (n) => { const x = await read(n.id); return [x.body, x.category_id]; }))).toEqual([["Stays", null], ["Binned", null], ["Other", zero.id]]);
  });
  it("is kept in a full copy, and has its own folder when written out", async () => {
    const [zero] = await fields();
    await post<Note>("/api/notes", { kind: "free", title: "On doubt", category_id: zero.id });
    const text = await (await app.request("http://localhost/api/export/json")).text();
    await call("DELETE", `/api/notes/${(await get<Note[]>("/api/notes"))[0].id}`);
    await app.request("http://localhost/api/import", { method: "POST", body: text });
    expect((await get<Note[]>("/api/notes")).map((n) => [n.title, n.category_id])).toEqual([["On doubt", zero.id]]);
    const files = unzipSync(new Uint8Array(await (await app.request("http://localhost/api/export/markdown")).arrayBuffer()));
    expect(Object.keys(files).find((f) => f.endsWith("On doubt.md"))).toMatch(/^Notes\/Book Zero\//);
  });
  it("comes to an older library without touching what was written in it", async () => {
    const old = openBytes(host.sqlite);
    old.exec(MIGRATIONS[0]); old.exec(MIGRATIONS[1]);
    old.exec(`PRAGMA user_version = 2;
      INSERT INTO settings VALUES ('seeded', '"2026-12-01"');
      INSERT INTO categories (id, name, description, color, motif, position, question) VALUES ('m', 'Mind', '', '#123456', 'arcs', 0, 'Why?');
      INSERT INTO books (id, title, added_at, updated_at) VALUES ('b', 'Mine', 'x', 'x');
      INSERT INTO book_categories VALUES ('b', 'm');
      INSERT INTO notes (id, kind, book_id, body, date, created_at, updated_at) VALUES ('n', 'free', 'b', 'Old words', '2026-12-02', 'x', 'x');
      INSERT INTO ideas (id, kind, text, book_id, created_at, updated_at) VALUES ('i', 'quote', 'An old line', 'b', 'x', 'x');`);
    const bytes = host.sqlite.capi.sqlite3_js_db_export(old.pointer!);
    old.close();
    expect((await app.request("http://localhost/api/import", { method: "POST", body: bytes as Uint8Array<ArrayBuffer> })).status).toBe(200);
    const books = await get<Book[]>("/api/books"), [note] = await get<Note[]>("/api/notes"), [idea] = await get<Idea[]>("/api/ideas");
    expect([note.body, idea.text, notebooksOf(note, books), notebooksOf(idea, books)]).toEqual(["Old words", "An old line", ["m"], ["m"]]);
  });
});

describe("plan", () => {
  it("changing the schedule leaves past weeks as they were planned", async () => {
    const past = addDays(today(), -21);
    store.run("UPDATE schedules SET starts_on = ?", addDays(today(), -60));
    const planned = async () => (await get<{ occurrences: Occurrence[] }>(`/api/plan?from=${past}&to=${addDays(past, 6)}`)).occurrences.map((o) => [o.date, o.start_minute]);
    const before = await planned();
    const schedule = (await get<{ schedules: Schedule[] }>("/api/plan")).schedules[0];
    await patch(`/api/slots/${schedule.slots[0].id}`, { start_minute: 420 });
    await call("DELETE", `/api/slots/${schedule.slots[1].id}`);
    expect(await planned()).toEqual(before);
    const live = (await get<{ schedules: Schedule[] }>("/api/plan")).schedules[0].slots.filter((s) => !s.valid_to);
    expect(live.map((s) => s.start_minute).sort((a, b) => a - b)).toEqual([420, 870, 1050, 1200]);
  });
  it("keeps a session done today when its slot is edited afterwards", async () => {
    store.run("UPDATE schedules SET starts_on = ?", addDays(today(), -60));
    store.run("DELETE FROM slots");
    const { id } = (await get<{ schedules: Schedule[] }>("/api/plan")).schedules[0];
    await post(`/api/schedules/${id}/slots`, { weekday: weekday(today()), start_minute: 600, minutes: 60 });
    store.run("UPDATE slots SET valid_from = NULL");
    const first = async () => (await get<{ occurrences: Occurrence[] }>(`/api/plan?from=${today()}&to=${today()}`)).occurrences[0];
    const o = await first();
    await post("/api/sessions", { minutes: 45, start_minute: 1300, planned_key: o.key });
    await patch(`/api/slots/${o.slot_id}`, { minutes: 90 });
    expect(await first()).toMatchObject({ state: "kept", minutes: 90, read_minutes: 45 });
  });
  it("skips one date and brings it back", async () => {
    const list = async () => (await get<{ occurrences: Occurrence[] }>(`/api/plan?from=${addDays(today(), 1)}&to=${addDays(today(), 7)}`)).occurrences;
    const { key } = (await list())[0];
    await post("/api/occurrences/change", { key, action: "skip" });
    expect((await list())[0].state).toBe("skipped");
    await post("/api/occurrences/change", { key, action: "restore" });
    expect((await list())[0].state).toBe("upcoming");
  });
  it("runs one timer at a time", async () => {
    const book = await firstBook();
    expect((await call("POST", "/api/timer", { book_id: book.id })).status).toBe(201);
    expect((await call("POST", "/api/timer", { book_id: book.id })).status).toBe(400);
    expect((await patch("/api/timer", { action: "pause" })).paused_at).toBeTypeOf("number");
    await call("DELETE", "/api/timer");
    expect((await get<Bootstrap>("/api/bootstrap")).timer).toBeNull();
  });
});

describe("looking after the data", () => {
  it("exports everything and reads it back into an empty library", async () => {
    const book = await firstBook();
    store.insert("covers", { id: "cover", mime: "image/png", data: Buffer.from([1, 2, 3, 255]) });
    await patch(`/api/books/${book.id}`, { topics: ["attention", "belief"] });
    store.update("books", book.id, { cover_id: "cover" });
    await post("/api/notes", { kind: "free", body: "ሰላም, wörld" });
    const json = await (await app.request("http://localhost/api/export/json")).text();
    const fresh = await Store.open(memoryHost(), { seed: false });
    try {
      const res = await createRoutes(fresh).request("http://localhost/api/import", { method: "POST", body: json });
      expect(res.status).toBe(200);
      const tables = (s: Store) => JSON.parse(JSON.stringify(["books", "notes", "ideas", "slots", "topics", "book_categories"].map((t) => s.all(`SELECT * FROM ${t} ORDER BY 1, 2`))));
      expect(tables(fresh)).toEqual(tables(store));
      expect([...fresh.get<{ data: Uint8Array }>("SELECT data FROM covers")!.data]).toEqual([1, 2, 3, 255]);
    } finally {
      fresh.close();
    }
  });
  it("changes nothing when an import is broken", async () => {
    const send = (body: string) => app.request("http://localhost/api/import", { method: "POST", body });
    expect((await send("not json")).status).toBe(400);
    const bad = { app: "sophia", version: 1, tables: { books: [{ id: "x", title: null }] } };
    expect((await send(JSON.stringify(bad))).status).toBe(400);
    expect(await get<Book[]>("/api/books")).toHaveLength(BOOKS.length);
  });
  it("restores a backup, and can undo that too", async () => {
    const name = await backupNow(store);
    await post("/api/books", { title: "Added later" });
    expect((await call("POST", `/api/backups/${name}/restore`)).status).toBe(200);
    expect(await get<Book[]>("/api/books")).toHaveLength(BOOKS.length);
    const undo = (await listBackups(store)).find((b) => b.name.includes("before-restore"))!;
    await post(`/api/backups/${undo.name}/restore`);
    expect(await get<Book[]>("/api/books")).toHaveLength(BOOKS.length + 1);
    expect((await call("POST", "/api/backups/..%2Fsophia.db/restore")).status).toBe(404);
  });
  it("keeps two weeks of daily backups and one for each older month", async () => {
    for (let i = 1; i <= 70; i++) host.files.set(`sophia-${addDays(today(), -i)}.db`, new Uint8Array(1));
    await dailyBackup(store);
    const names = (await listBackups(store)).map((b) => b.name).sort().reverse();
    expect(names.slice(0, 14)).toEqual(Array.from({ length: 14 }, (_, i) => `sophia-${addDays(today(), -i)}.db`));
    expect(names.length).toBeGreaterThanOrEqual(15);
    expect(names.length).toBeLessThanOrEqual(18);
    const copy = openBytes(host.sqlite, host.files.get(`sophia-${today()}.db`));
    expect(copy.selectValue("SELECT count(*) FROM books")).toBe(BOOKS.length);
    copy.close();
  });
  it("writes notes out as Markdown files", async () => {
    const book = await firstBook();
    const note = await post<Note>("/api/notes", { kind: "reading", book_id: book.id });
    await patch(`/api/notes/${note.id}`, { answers: note.answers.map((a) => (a.id === "sentence" ? { ...a, values: ["Be a scout."] } : a)) });
    const res = await app.request("http://localhost/api/export/markdown");
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(files)).toContain("Books/The Scout Mindset/The Scout Mindset.md");
    expect(strFromU8(files["Books/The Scout Mindset/The Scout Mindset.md"])).toContain("- Be a scout.");
    expect(Object.keys(files).some((f) => f.startsWith("Books/The Scout Mindset/Notes/"))).toBe(true);
  });
  it("writes sessions as CSV that a spreadsheet will not run", async () => {
    await post("/api/sessions", { minutes: 30, start_minute: 1050, remark: '=HYPERLINK("x")' });
    const text = await (await app.request("http://localhost/api/export/sessions")).text();
    expect(text).toContain(`17:30,30,,,,"'=HYPERLINK(""x"")"`);
  });
});

describe("the journey", () => {
  const boot = () => get<Bootstrap>("/api/bootstrap");
  const answer = (field: string, text: string) => call("PUT", `/api/journey/${field}/answer`, { text });
  it("asks one question in each field, and has a book for each", async () => {
    const fields = fieldsOf((await boot()).categories), books = await get<Book[]>("/api/books");
    expect(fields.map((f) => f.question)).toEqual(FIELDS.map((f) => f.question));
    for (const f of fields) expect(books.some((b) => b.category_ids.includes(f.id)), f.name).toBe(true);
  });
  it("lights a field by reading, and only fully by answering", async () => {
    const [, brain] = (await boot()).categories;
    const now = async () => light(brain, await get<Book[]>("/api/books"), (await boot()).answers);
    expect(await now()).toBe(0);
    const mine = (await get<Book[]>("/api/books")).filter((b) => b.category_ids.includes(brain.id));
    await patch(`/api/books/${mine[0].id}`, { status: "finished" });
    expect(await now()).toBeCloseTo(0.35);
    await patch(`/api/books/${mine[1].id}`, { status: "finished" });
    expect(await now()).toBeCloseTo(0.7);
    await answer(brain.id, "Electricity that tells itself a story.");
    expect(await now()).toBeCloseTo(1);
  });
  it("keeps every answer you gave on another day", async () => {
    const [field] = (await boot()).categories;
    await answer(field.id, "First try");
    await answer(field.id, "Second try");
    expect((await boot()).answers.map((a) => a.text)).toEqual(["Second try"]);
    store.run("UPDATE field_answers SET date = ?", addDays(today(), -400));
    await answer(field.id, "A year later");
    await answer(WHOLE, "Pay attention.");
    expect((await boot()).answers.filter((a) => a.field === field.id).map((a) => a.text)).toEqual(["A year later", "Second try"]);
    await answer(field.id, " ");
    expect((await boot()).answers.filter((a) => a.field === field.id).map((a) => a.text)).toEqual(["Second try"]);
    expect((await answer("nowhere", "x")).status).toBe(404);
    // They leave with you, even when the field is gone.
    await call("DELETE", `/api/categories/${field.id}`);
    const files = unzipSync(new Uint8Array(await (await app.request("http://localhost/api/export/markdown")).arrayBuffer()));
    expect(Object.entries(files).filter(([f]) => f.startsWith("Journey/")).map(([, b]) => strFromU8(b)).join()).toContain("Second try");
  });
  it("is laid into an older library without disturbing it", async () => {
    // A library as the first version of the app left it.
    const old = openBytes(host.sqlite);
    old.exec(MIGRATIONS[0]);
    old.exec(`PRAGMA user_version = 1;
      INSERT INTO settings VALUES ('seeded', '"2026-12-01"'), ('preferences', '{"reader_name":"Reader","home":[{"id":"current","on":true},{"id":"week","on":false}]}');
      INSERT INTO categories VALUES ('p', 'Poetry', 'Mine', '#123456', 'arcs', 0), ('n', 'Neuroscience', 'Old words', '#654321', 'waves', 1);
      INSERT INTO books (id, title, author, status, current_page, total_pages, added_at, updated_at) VALUES ('b', 'the brain', 'Eagleman', 'reading', 90, 259, 'x', 'x');
      INSERT INTO book_categories VALUES ('b', 'n');`);
    const bytes = host.sqlite.capi.sqlite3_js_db_export(old.pointer!);
    old.close();
    expect((await app.request("http://localhost/api/import", { method: "POST", body: bytes as Uint8Array<ArrayBuffer> })).status).toBe(200);
    let b = await boot();
    expect(fieldsOf(b.categories)).toEqual([]);
    expect(b.settings).toMatchObject({ reader_name: "Reader", world: "hall" });
    expect(b.settings.home.map((h) => [h.id, h.on]).filter(([id]) => id === "journey" || id === "week")).toEqual([["journey", true], ["week", false]]);
    // A part of the page that this version does not know is left out, and what you had chosen for the others stays.
    store.saveSetting("preferences", { ...b.settings, home: [{ id: "weather", on: true }, { id: "week", on: false }] });
    b = await boot();
    expect([b.settings.home.some((h) => (h.id as string) === "weather"), b.settings.home[0].id, b.settings.home.find((h) => h.id === "week")?.on]).toEqual([false, "journey", false]);

    expect(await post("/api/journey/foundation")).toEqual({ fields: 11, books: BOOKS.length - 1 });
    b = await boot();
    expect(b.categories.map((c) => c.name)).toEqual([...FIELDS.map((f) => f.name), "Poetry"]);
    expect(b.categories.find((c) => c.id === "n")).toMatchObject({ name: "Brain & Neuroscience", color: "#654321" });
    const books = await get<Book[]>("/api/books");
    expect(books.find((x) => x.id === "b")).toMatchObject({ title: "the brain", current_page: 90, category_ids: ["n"] });
    // A second time changes nothing, and neither does it touch a field you have made your own.
    await patch("/api/categories/n", { question: "What am I made of?" });
    expect(await post("/api/journey/foundation")).toEqual({ fields: 0, books: 0 });
    expect((await boot()).categories.find((c) => c.id === "n")?.question).toBe("What am I made of?");
  });
  it("survives a full copy and back", async () => {
    await answer(WHOLE, "Love, and look closely.");
    const text = await (await app.request("http://localhost/api/export/json")).text();
    await answer(WHOLE, "Something else");
    expect((await app.request("http://localhost/api/import", { method: "POST", body: text })).status).toBe(200);
    expect((await boot()).answers.map((a) => a.text)).toEqual(["Love, and look closely."]);
  });
});

describe("a library that moves between devices", () => {
  const send = (bytes: Uint8Array) => app.request("http://localhost/api/import", { method: "POST", body: bytes as Uint8Array<ArrayBuffer> });
  it("reads a backup file from another device, and can undo it", async () => {
    const other = await Store.open(memoryHost());
    await createRoutes(other).request("http://localhost/api/books", { method: "POST", body: JSON.stringify({ title: "From the other phone" }) });
    const copy = other.bytes();
    // The desktop version kept its file in a mode that writes to a second file beside it.
    copy[18] = copy[19] = 2;
    other.close();
    expect((await send(copy)).status).toBe(200);
    expect((await get<Book[]>("/api/books")).map((b) => b.title)).toContain("From the other phone");
    await post(`/api/backups/${(await listBackups(store)).find((b) => b.name.includes("before-import"))!.name}/restore`);
    expect(await get<Book[]>("/api/books")).toHaveLength(BOOKS.length);
  });
  it("changes nothing when the file is damaged or belongs to something else", async () => {
    const whole = store.bytes();
    const strange = openBytes(host.sqlite);
    strange.exec("CREATE TABLE recipes (id TEXT); PRAGMA user_version = 1");
    for (const bad of [whole.slice(0, 5000), whole.map((b, i) => (i > 8000 ? 7 : b)), host.sqlite.capi.sqlite3_js_db_export(strange.pointer!)]) {
      expect(isLibrary(host.sqlite, bad)).toBe(false);
      expect((await send(bad)).status).toBe(400);
    }
    strange.close();
    expect(await get<Book[]>("/api/books")).toHaveLength(BOOKS.length);
  });
  it("undoes only the inner part when one change inside another fails", () => {
    store.tx(() => {
      store.saveSetting("outer", 1);
      expect(() => store.tx(() => { store.saveSetting("inner", 1); throw new Error("no"); })).toThrow("no");
    });
    expect([store.setting("outer", 0), store.setting("inner", 0)]).toEqual([1, 0]);
  });
  it("keeps both of two settings that are changed at the same moment", async () => {
    await Promise.all([patch("/api/settings", { world: "sky" }), patch("/api/settings", { motion: false }), patch("/api/settings", { reader_name: "Reader" })]);
    expect((await get<Bootstrap>("/api/bootstrap")).settings).toMatchObject({ world: "sky", motion: false, reader_name: "Reader" });
  });
  it("explains bad input in words", async () => {
    expect((await call("POST", "/api/books", { title: "  " })).body.error).toBe("A book needs a title.");
    expect((await call("POST", "/api/pauses", { from_date: "2026-02-02", to_date: "2026-02-01" })).body.error).toBe("The pause ends before it starts.");
    expect((await call("PATCH", `/api/books/${(await firstBook()).id}`, { total_pages: -3 })).status).toBe(400);
  });
});
