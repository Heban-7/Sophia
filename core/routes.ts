import { Hono, type Context } from "hono";
import { z } from "zod";
import { addDays, today } from "../shared/dates.ts";
import { nextOccurrence, occurrences } from "../shared/planner.ts";
import { parseBookList } from "../shared/booklist.ts";
import { WHOLE, WHOLE_QUESTION } from "../shared/foundation.ts";
import { DEFAULT_SETTINGS, RATING_KEYS, RELATIONS, type Bootstrap, type Timer } from "../shared/types.ts";
import * as backup from "./backup.ts";
import * as books from "./books.ts";
import { newId, now, type Row, type Store } from "./db.ts";
import { fetchCover, lookupBooks } from "./lookup.ts";
import * as notes from "./notes.ts";
import * as plan from "./plan.ts";
import { layFoundation } from "./seed.ts";
import * as trash from "./trash.ts";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), "Not a date");
const minute = z.number().int().min(0).max(1439);
const length = z.number().int().min(5, "A session needs at least 5 minutes.").max(720, "A session can be 12 hours at most.");
const page = z.number().int().min(0).max(100_000);
const text = z.string().max(500_000);
const short = z.string().max(500);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const ids = z.array(z.string()).max(1000);
const topics = z.array(z.string().max(60)).max(40);
const kind = z.enum(["text", "idea", "question", "quote"]);
const itemType = z.enum(["book", "note", "idea"]);

const bookBody = z.object({
  title: short, subtitle: short, author: short, description: text, genre: short, isbn: short, publisher: short,
  year: z.number().int().min(-4000).max(2200).nullable(), total_pages: page.min(1).nullable(), current_page: page,
  status: z.enum(["want", "reading", "paused", "finished", "set_aside"]), rating: z.number().min(0.5).max(5).nullable(),
  cover_id: z.null(), cover_color: color.nullable(), cover_motif: short.nullable(), link: z.string().max(2000), position: z.number().int(),
  started_on: day.nullable(), finished_on: day.nullable(), category_ids: ids, collection_ids: ids, topics,
}).partial();
const sessionBody = z.object({
  book_id: z.string().nullable(), date: day, start_minute: minute.nullable(), minutes: z.number().int().min(1, "A session needs at least one minute.").max(1440),
  from_page: page.nullable(), to_page: page.nullable(), remark: text, planned_key: z.string().max(100).nullable(),
}).partial();
const answer = z.object({ id: short, label: short, hint: short, kind, values: z.array(text).max(20) });
const noteBody = z.object({
  kind: z.enum(["reading", "free", "review"]), book_id: z.string().nullable(), category_id: z.string().nullable(), template_id: z.string().nullable(), title: short, body: text,
  answers: z.array(answer).max(60), ratings: z.partialRecord(z.enum(RATING_KEYS), z.number().min(1).max(5)), from_page: page.nullable(), to_page: page.nullable(),
  pinned: z.boolean(), date: day, topics,
}).partial();
const ideaBody = z.object({
  kind: z.enum(["idea", "question", "quote"]), text, detail: text, book_id: z.string().nullable(), category_id: z.string().nullable(), page: page.nullable(),
  status: z.enum(["open", "exploring", "settled"]), topics,
}).partial();
const relation = z.enum(RELATIONS.map((r) => r.id) as [string, ...string[]]) as unknown as z.ZodType<(typeof RELATIONS)[number]["id"]>;
const linkBody = z.object({ from_type: itemType, from_id: z.string(), to_type: itemType, to_id: z.string(), relation, why: text.optional() });
const slotBody = z.object({ weekday: z.number().int().min(0).max(6), start_minute: minute, minutes: length, label: short.optional() });
const scheduleBody = z.object({ name: short, starts_on: day, ends_on: day.nullable().optional(), copy_from: z.string().nullable().optional() });
const goalBody = z.object({ metric: z.enum(["sessions", "minutes", "pages", "books"]), period: z.enum(["week", "month", "year"]), target: z.number().int().min(1).max(1_000_000) });
const prompts = z.array(z.object({ id: short, label: short, hint: short, kind, count: z.number().int().min(1).max(10) })).max(40);
const templateBody = z.object({ name: short, purpose: z.enum(["reading", "review", "other"]), prompts });
const shelfBody = z.object({ name: short.refine((s) => s.trim().length > 0, "It needs a name."), description: text, color, motif: short, question: short, connection: text, figure: short }).partial();
const settingsBody = z.object({
  reader_name: short, world: z.enum(["hall", "sky", "plain"]), mode: z.enum(["auto", "day", "night"]), day_theme: z.enum(["morning", "vellum", "plain"]), night_theme: z.enum(["lamplight", "bluehour", "ink"]),
  ribbon: z.enum(["madder", "indigo", "saffron", "moss", "heather"]), reading_face: z.enum(["alegreya", "literata", "atkinson"]), text_size: z.number().min(14).max(26),
  line_width: z.enum(["narrow", "medium", "wide"]), motion: z.boolean(), week_start: z.union([z.literal(0), z.literal(1)]), clock: z.enum(["12", "24"]),
  home: z.array(z.object({ id: z.enum(DEFAULT_SETTINGS.home.map((h) => h.id) as [string, ...string[]]), on: z.boolean() })),
  library_view: z.enum(["shelves", "covers", "list"]), library_group: z.enum(["category", "status", "author", "collection", "topic", "none"]),
  library_sort: z.enum(["plan", "title", "author", "added", "progress", "rating", "pages"]),
  reminders: z.object({ on: z.boolean(), before: z.number().int().min(0).max(120) }),
}).partial();

async function body<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await c.req.json().catch(() => ({})));
}

/** Everything the screens can ask for. It runs inside the app and never listens to the network. */
export function createRoutes(store: Store): Hono {
  const app = new Hono();

  app.onError((e, c) => {
    if (e instanceof z.ZodError) {
      const i = e.issues[0];
      return c.json({ error: i.message.startsWith("Invalid") || i.message.startsWith("Too") ? `Check the ${String(i.path.at(-1) ?? "form").replace(/_/g, " ")}.` : i.message }, 400);
    }
    if (e instanceof books.Invalid) return c.json({ error: e.message }, 400);
    if (e instanceof books.NotFound) return c.json({ error: e.message }, 404);
    if (/FOREIGN KEY/.test(e.message)) return c.json({ error: "Something this refers to was deleted. Reload the page and try again." }, 409);
    console.error(e);
    return c.json({ error: `Sophia hit a problem: ${e.message}` }, 500);
  });

  const api = new Hono();
  const ok = (c: Context) => c.json({ ok: true });
  const timer = (): Timer | null => store.setting<Timer | null>("timer", null);

  api.get("/bootstrap", (c) =>
    c.json({
      settings: plan.getSettings(store),
      categories: store.all("SELECT * FROM categories ORDER BY position, name"),
      collections: store.all("SELECT * FROM collections ORDER BY position, name"),
      topics: store.all<{ name: string }>("SELECT name FROM topics ORDER BY name").map((t) => t.name),
      templates: notes.listTemplates(store), timer: timer(),
      answers: store.all("SELECT * FROM field_answers ORDER BY date DESC"),
    } as unknown as Bootstrap),
  );
  api.patch("/settings", async (c) => {
    // First the change, then what it is added to. The other way round, two quick changes could undo each other.
    const change = await body(c, settingsBody);
    store.saveSetting("preferences", { ...plan.getSettings(store), ...change });
    return c.json(plan.getSettings(store));
  });

  /* Books */
  api.get("/books", (c) => c.json(books.listBooks(store)));
  api.post("/books", async (c) => c.json(books.createBook(store, await body(c, bookBody)), 201));
  api.post("/books/list", async (c) => {
    const { list, category_id } = await body(c, z.object({ list: text, category_id: z.string().nullable().optional() }));
    const have = new Set(books.listBooks(store).map((b) => b.title.trim().toLowerCase()));
    const cats = new Map(store.all<{ id: string; name: string }>("SELECT id, name FROM categories").map((x) => [x.name.toLowerCase(), x.id]));
    const added: string[] = [];
    let skipped = 0;
    store.tx(() => {
      for (const b of parseBookList(list)) {
        if (have.has(b.title.toLowerCase())) {
          skipped++;
          continue;
        }
        let cat = b.category ? cats.get(b.category.toLowerCase()) : (category_id ?? undefined);
        if (b.category && !cat) {
          cat = addShelf("categories", { name: b.category });
          cats.set(b.category.toLowerCase(), cat);
        }
        added.push(books.createBook(store, { title: b.title, author: b.author, year: b.year, category_ids: cat ? [cat] : [] }).id);
        have.add(b.title.toLowerCase());
      }
    });
    return c.json({ added: added.length, skipped, ids: added }, 201);
  });
  api.post("/books/order", async (c) => {
    const { ids: order } = await body(c, z.object({ ids }));
    store.tx(() => order.forEach((id, position) => store.update("books", id, { position })));
    return ok(c);
  });
  api.get("/books/:id", (c) => {
    const id = c.req.param("id");
    const all = store.all<{ id: string }>("SELECT id FROM notes WHERE book_id = ? ORDER BY date DESC, created_at DESC", id);
    return c.json({
      book: books.getBook(store, id), readings: books.readingsOf(store, id),
      sessions: store.all("SELECT * FROM sessions WHERE book_id = ? ORDER BY date DESC, start_minute DESC, created_at DESC", id),
      notes: all.map((n) => notes.getNote(store, n.id)), ideas: notes.listIdeas(store).filter((i) => i.book_id === id), links: notes.linksFor(store, "book", id),
    });
  });
  api.patch("/books/:id", async (c) => c.json(books.updateBook(store, c.req.param("id"), await body(c, bookBody))));
  api.delete("/books/:id", (c) => c.json(trash.moveToTrash(store, "book", c.req.param("id"))));
  api.put("/books/:id/cover", async (c) => c.json(books.setCover(store, c.req.param("id"), new Uint8Array(await c.req.arrayBuffer()))));
  api.post("/books/:id/cover-from-library", async (c) => {
    const { ref } = await body(c, z.object({ ref: z.number().int().positive() }));
    books.getBook(store, c.req.param("id"));
    return c.json(books.setCover(store, c.req.param("id"), await fetchCover(ref)));
  });
  api.get("/covers/:id", (c) => {
    const cover = store.get<{ mime: string; data: Uint8Array }>("SELECT mime, data FROM covers WHERE id = ?", c.req.param("id"));
    if (!cover) return c.json({ error: "No such cover." }, 404);
    return c.body(cover.data as Uint8Array<ArrayBuffer>, 200, { "Content-Type": cover.mime });
  });
  api.get("/lookup", async (c) => {
    const q = (c.req.query("q") ?? "").trim();
    return c.json(q.length < 2 ? [] : await lookupBooks(q));
  });

  /* Categories and collections */
  const COLORS = ["#2F7F78", "#2E4A86", "#A63A3A", "#C1962B", "#6E4A31", "#7D5A8C", "#5F7539", "#B5602F", "#3E6A8F", "#54606B"];
  const MOTIFS = ["arcs", "circles", "flutes", "waves", "stars", "strata", "window", "weave", "grid", "rays"];
  const addShelf = (table: "categories" | "collections", input: Row): string => {
    const id = newId();
    const { n, p } = store.get<{ n: number; p: number | null }>(`SELECT count(*) AS n, max(position) AS p FROM ${table}`)!;
    const look = table === "categories" ? { color: input.color ?? COLORS[n % COLORS.length], motif: input.motif ?? MOTIFS[n % MOTIFS.length], question: input.question ?? "", connection: input.connection ?? "", figure: input.figure ?? "" } : {};
    store.insert(table, { id, name: String(input.name).trim(), description: input.description ?? "", position: (p ?? -1) + 1, ...look });
    return id;
  };
  for (const table of ["categories", "collections"] as const) {
    const schema = table === "categories" ? shelfBody : shelfBody.omit({ color: true, motif: true, question: true, connection: true, figure: true });
    api.post(`/${table}`, async (c) => {
      const input = await body(c, schema as typeof shelfBody);
      if (!input.name) throw new books.Invalid("It needs a name.");
      return c.json(store.get(`SELECT * FROM ${table} WHERE id = ?`, addShelf(table, input)), 201);
    });
    api.post(`/${table}/order`, async (c) => {
      const { ids: order } = await body(c, z.object({ ids }));
      store.tx(() => order.forEach((id, position) => store.update(table, id, { position })));
      return ok(c);
    });
    api.patch(`/${table}/:id`, async (c) => {
      store.update(table, c.req.param("id"), { ...(await body(c, schema as typeof shelfBody)) });
      return ok(c);
    });
    api.delete(`/${table}/:id`, (c) => {
      store.run(`DELETE FROM ${table} WHERE id = ?`, c.req.param("id"));
      return ok(c);
    });
  }

  /* The journey */
  api.post("/journey/foundation", (c) => c.json(store.tx(() => layFoundation(store))));
  /** One answer for each day you change your mind. Writing again on the same day changes that day's answer. */
  api.put("/journey/:field/answer", async (c) => {
    const field = c.req.param("field");
    const { text: words } = await body(c, z.object({ text }));
    const question = field === WHOLE ? WHOLE_QUESTION : store.get<{ question: string }>("SELECT question FROM categories WHERE id = ?", field)?.question;
    if (question === undefined) throw new books.NotFound("That field is no longer part of the journey.");
    const at = now();
    const mine = store.get<{ id: string }>("SELECT id FROM field_answers WHERE field = ? AND date = ?", field, today());
    if (!words.trim()) store.run("DELETE FROM field_answers WHERE field = ? AND date = ?", field, today());
    else if (mine) store.update("field_answers", mine.id, { text: words, question, updated_at: at });
    else store.insert("field_answers", { id: newId(), field, question, text: words, date: today(), created_at: at, updated_at: at });
    return ok(c);
  });

  /* Reading */
  api.get("/sessions", (c) => c.json(books.listSessions(store, c.req.query("from"), c.req.query("to"))));
  api.post("/sessions", async (c) => c.json(books.createSession(store, await body(c, sessionBody)), 201));
  api.patch("/sessions/:id", async (c) => c.json(books.updateSession(store, c.req.param("id"), await body(c, sessionBody))));
  api.delete("/sessions/:id", (c) => {
    books.deleteSession(store, c.req.param("id"));
    return ok(c);
  });
  api.post("/timer", async (c) => {
    if (timer()) throw new books.Invalid("A reading session is already running. Finish it first.");
    const input = await body(c, z.object({ book_id: z.string().nullable(), planned_key: z.string().nullable().optional() }));
    const from_page = input.book_id ? books.getBook(store, input.book_id).current_page : null;
    store.saveSetting("timer", { book_id: input.book_id, planned_key: input.planned_key ?? null, started_at: Date.now(), paused_at: null, paused_ms: 0, from_page } satisfies Timer);
    return c.json(timer(), 201);
  });
  api.patch("/timer", async (c) => {
    const { action } = await body(c, z.object({ action: z.enum(["pause", "resume"]) }));
    const t = timer();
    if (!t) throw new books.NotFound("No reading session is running.");
    if (action === "pause" && !t.paused_at) t.paused_at = Date.now();
    if (action === "resume" && t.paused_at) {
      t.paused_ms += Date.now() - t.paused_at;
      t.paused_at = null;
    }
    store.saveSetting("timer", t);
    return c.json(t);
  });
  api.delete("/timer", (c) => {
    store.saveSetting("timer", null);
    return ok(c);
  });

  /* Plan */
  api.get("/plan", (c) => {
    const from = day.parse(c.req.query("from") ?? today());
    const to = day.parse(c.req.query("to") ?? addDays(from, 6));
    if (to < from || to > addDays(from, 400)) throw new books.Invalid("Choose a shorter range.");
    const data = plan.planData(store);
    const { sessions, ...rest } = data;
    return c.json({ ...rest, occurrences: occurrences(data, from, to), sessions: sessions.filter((s) => s.date >= from && s.date <= to), next: nextOccurrence(data) });
  });
  api.post("/schedules", async (c) => c.json({ id: plan.createSchedule(store, await body(c, scheduleBody)) }, 201));
  api.patch("/schedules/:id", async (c) => {
    plan.updateSchedule(store, c.req.param("id"), await body(c, scheduleBody.omit({ copy_from: true }).partial()));
    return ok(c);
  });
  api.delete("/schedules/:id", (c) => {
    plan.deleteSchedule(store, c.req.param("id"));
    return ok(c);
  });
  api.post("/schedules/:id/slots", async (c) => {
    plan.createSlot(store, c.req.param("id"), await body(c, slotBody));
    return ok(c);
  });
  api.patch("/slots/:id", async (c) => {
    plan.updateSlot(store, c.req.param("id"), await body(c, slotBody.partial()));
    return ok(c);
  });
  api.delete("/slots/:id", (c) => {
    plan.deleteSlot(store, c.req.param("id"));
    return ok(c);
  });
  api.post("/occurrences/change", async (c) => {
    const { key, ...change } = await body(c, z.object({ key: z.string(), action: z.enum(["skip", "move", "restore"]), new_date: day.optional(), new_start: minute.optional(), new_minutes: length.optional() }));
    plan.changeOccurrence(store, key, change);
    return ok(c);
  });
  const simple = <T>(path: string, table: string, schema: z.ZodType<T>, partial: z.ZodType<Partial<T>>, check?: (row: Partial<T>) => void) => {
    api.post(path, async (c) => {
      const row = await body(c, schema);
      check?.(row as Partial<T>);
      const id = newId();
      store.insert(table, { id, ...(row as Row) });
      return c.json({ id }, 201);
    });
    api.patch(`${path}/:id`, async (c) => {
      const patch = await body(c, partial);
      check?.({ ...store.get(`SELECT * FROM ${table} WHERE id = ?`, c.req.param("id")), ...patch } as Partial<T>);
      if (!store.update(table, c.req.param("id"), patch as Row)) throw new books.NotFound("That was already deleted.");
      return ok(c);
    });
    api.delete(`${path}/:id`, (c) => {
      store.run(`DELETE FROM ${table} WHERE id = ?`, c.req.param("id"));
      return ok(c);
    });
  };
  const extra = z.object({ date: day, start_minute: minute, minutes: length, label: short.optional() });
  const pause = z.object({ from_date: day, to_date: day.nullable(), reason: short.optional() });
  simple("/extras", "extra_slots", extra, extra.partial());
  simple("/pauses", "pauses", pause, pause.partial(), (p) => {
    if (p.to_date && p.from_date && p.to_date < p.from_date) throw new books.Invalid("The pause ends before it starts.");
  });
  simple("/goals", "goals", goalBody, goalBody.partial());
  simple("/templates", "templates", templateBody, templateBody.partial());
  api.get("/stats", (c) => c.json(plan.stats(store)));

  /* Notes, ideas, connections */
  api.get("/notes", (c) => c.json(notes.listNotes(store)));
  api.post("/notes", async (c) => c.json(notes.createNote(store, await body(c, noteBody)), 201));
  api.get("/notes/:id", (c) => c.json({ note: notes.getNote(store, c.req.param("id")), links: notes.linksFor(store, "note", c.req.param("id")) }));
  api.patch("/notes/:id", async (c) => c.json(notes.updateNote(store, c.req.param("id"), await body(c, noteBody))));
  api.delete("/notes/:id", (c) => c.json(trash.moveToTrash(store, "note", c.req.param("id"))));
  /** An untouched new note is dropped without filling the trash. */
  api.delete("/notes/:id/if-empty", (c) => {
    const n = notes.getNote(store, c.req.param("id"));
    const empty = !n.title.trim() && !n.body.trim() && n.answers.every((a) => a.values.every((v) => !v.trim())) && !Object.keys(n.ratings).length && !notes.linksFor(store, "note", n.id).length;
    if (empty) store.run("DELETE FROM notes WHERE id = ?", n.id);
    return c.json({ removed: empty });
  });
  api.get("/ideas", (c) => c.json(notes.listIdeas(store)));
  api.post("/ideas", async (c) => c.json(notes.createIdea(store, await body(c, ideaBody)), 201));
  api.get("/ideas/:id", (c) => c.json({ idea: notes.getIdea(store, c.req.param("id")), links: notes.linksFor(store, "idea", c.req.param("id")) }));
  api.patch("/ideas/:id", async (c) => c.json(notes.updateIdea(store, c.req.param("id"), await body(c, ideaBody))));
  api.delete("/ideas/:id", (c) => c.json(trash.moveToTrash(store, "idea", c.req.param("id"))));
  api.post("/links", async (c) => c.json(notes.createLink(store, await body(c, linkBody)), 201));
  api.patch("/links/:id", async (c) => {
    if (!store.update("links", c.req.param("id"), { ...(await body(c, linkBody.pick({ relation: true, why: true }).partial())) })) throw new books.NotFound("That connection was already removed.");
    return ok(c);
  });
  api.delete("/links/:id", (c) => {
    store.run("DELETE FROM links WHERE id = ?", c.req.param("id"));
    return ok(c);
  });
  api.get("/graph", (c) => c.json(notes.graph(store)));
  api.get("/search", (c) => c.json(notes.search(store, c.req.query("q") ?? "")));

  /* Data */
  api.get("/trash", (c) => c.json(trash.listTrash(store)));
  api.post("/trash/:id/restore", (c) => {
    trash.restore(store, c.req.param("id"));
    return ok(c);
  });
  api.delete("/trash", (c) => {
    trash.emptyTrash(store);
    return ok(c);
  });
  api.get("/backups", async (c) => c.json(await backup.listBackups(store)));
  api.post("/backups", async (c) => c.json({ name: await backup.backupNow(store, "by-hand") }, 201));
  api.post("/backups/:name/restore", async (c) => {
    await backup.restoreBackup(store, c.req.param("name"));
    return ok(c);
  });
  const download = (c: Context, name: string, type: string, data: string | Uint8Array) =>
    c.body(data as Uint8Array<ArrayBuffer>, 200, { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` });
  api.get("/export/json", (c) => download(c, `sophia-${today()}.json`, "application/json", backup.exportJson(store)));
  api.get("/export/markdown", (c) => download(c, `sophia-notes-${today()}.zip`, "application/zip", backup.exportMarkdown(store)));
  api.get("/export/sessions", (c) => download(c, `sophia-sessions-${today()}.csv`, "text/csv; charset=utf-8", backup.exportSessionsCsv(store)));
  /** The library itself, as the SQLite file that a backup is. */
  api.get("/export/library", (c) => download(c, `sophia-${today()}.db`, "application/vnd.sqlite3", store.bytes()));
  api.post("/import", async (c) => {
    await backup.importFile(store, new Uint8Array(await c.req.arrayBuffer()));
    return ok(c);
  });
  api.all("*", (c) => c.json({ error: "Not found." }, 404));

  app.route("/api", api);
  return app;
}
