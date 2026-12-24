import type { Database, Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { strToU8, zipSync } from "fflate";
import { formatDay, formatRange, formatMinutes, today } from "../shared/dates.ts";
import { RATING_KEYS, RATING_LABEL, RELATIONS, STATUS_LABEL, type BackupFile, type FieldAnswer, type ItemType, type Note } from "../shared/types.ts";
import { Invalid, listBooks, listSessions, NotFound, readingsOf } from "./books.ts";
import { openBytes, stamp, type Row, type Store } from "./db.ts";
import { notebooksOf } from "../shared/journey.ts";
import { linksFor, listIdeas, listNotes, noteTitle } from "./notes.ts";

const DAILY = /^sophia-(\d{4}-\d{2}-\d{2})\.db$/;
const NAMED = /^sophia-\d{4}-\d{2}-\d{2}(-[\w-]+)?\.db$/;

export async function backupNow(store: Store, reason = ""): Promise<string> {
  const name = reason ? `sophia-${stamp()}-${reason}.db` : `sophia-${today()}.db`;
  await store.host.backups.write(name, store.bytes());
  return name;
}

/** Once a day while Sophia is open. Keeps the last 14 days, one per month, and the 10 newest safety copies. */
export async function dailyBackup(store: Store): Promise<void> {
  const { backups } = store.host;
  const names = async () => (await backups.list()).map((f) => f.name).filter((f) => NAMED.test(f)).sort().reverse();
  if (!(await names()).includes(`sophia-${today()}.db`)) await backupNow(store);
  const files = await names();
  const daily = files.filter((f) => DAILY.test(f));
  const oldestOfMonth = new Map(daily.map((f) => [f.slice(7, 14), f]));
  const keep = new Set([...daily.slice(0, 14), ...oldestOfMonth.values(), ...files.filter((f) => !DAILY.test(f)).slice(0, 10)]);
  for (const f of files) if (!keep.has(f)) await backups.remove(f);
}

export async function listBackups(store: Store): Promise<BackupFile[]> {
  return (await store.host.backups.list()).filter((f) => NAMED.test(f.name)).sort((a, b) => b.made_at.localeCompare(a.made_at));
}

export async function restoreBackup(store: Store, name: string): Promise<void> {
  const bytes = NAMED.test(name) ? await store.host.backups.read(name) : null;
  if (!bytes) throw new NotFound("That backup is no longer there.");
  if (!isLibrary(store.host.sqlite, bytes)) throw new Invalid("That backup is damaged, so nothing was changed. Choose another one.");
  await backupNow(store, "before-restore");
  await store.replace(bytes);
}

/** Whether these bytes are a whole Sophia library, looked at in memory before they replace anything. */
export function isLibrary(sqlite: Sqlite3Static, bytes: Uint8Array): boolean {
  let db: Database | undefined;
  try {
    db = openBytes(sqlite, bytes);
    return db.selectValue("PRAGMA quick_check") === "ok" && Number(db.selectValue("PRAGMA user_version")) > 0 && Number(db.selectValue("SELECT count(*) FROM sqlite_master WHERE name IN ('books', 'notes', 'ideas', 'slots')")) === 4;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

const NOT_OURS = "That file is not a Sophia library. Choose one made by “Save a copy”, or a Sophia backup.";

/** Takes either kind of copy: the export that is text, or a backup, which is the library file itself. */
export async function importFile(store: Store, bytes: Uint8Array): Promise<void> {
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 15)) !== "SQLite format 3") return importJson(store, new TextDecoder().decode(bytes));
  if (!isLibrary(store.host.sqlite, bytes)) throw new Invalid(NOT_OURS);
  await backupNow(store, "before-import");
  await store.replace(bytes);
}

/* JSON: a complete copy that can be imported again. */

const TABLES = [
  "settings", "categories", "collections", "covers", "books", "book_categories", "book_collections", "readings", "sessions", "progress_log",
  "schedules", "slots", "slot_changes", "extra_slots", "pauses", "goals", "templates", "notes", "ideas", "links", "topics", "topic_items", "trash", "field_answers",
];

function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}

export function exportJson(store: Store): string {
  const tables: Record<string, Row[]> = {};
  for (const t of TABLES) {
    tables[t] = store.all(`SELECT * FROM ${t}`).map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Uint8Array ? { $base64: toBase64(v) } : v])),
    );
  }
  return JSON.stringify({ app: "sophia", version: store.version, exported_at: new Date().toISOString(), tables }, null, 1);
}

async function importJson(store: Store, text: string): Promise<void> {
  let file: { app?: string; version?: number; tables?: Record<string, Row[]> };
  try {
    file = JSON.parse(text);
  } catch {
    throw new Invalid(NOT_OURS);
  }
  if (file?.app !== "sophia" || !file.tables || !Array.isArray(file.tables.books)) {
    throw new Invalid(NOT_OURS);
  }
  if ((file.version ?? 0) > store.version) throw new Invalid("That export came from a newer version of Sophia. Update the app first.");
  await backupNow(store, "before-import");
  const { tables } = file;
  try {
    store.tx(() => {
      store.exec("PRAGMA defer_foreign_keys = ON");
      for (const t of [...TABLES].reverse()) store.run(`DELETE FROM ${t}`);
      for (const t of TABLES) {
        const known = new Set(store.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name));
        for (const row of tables[t] ?? []) {
          const clean = Object.entries(row).filter(([k]) => known.has(k)).map(([k, v]) => [
            k, v && typeof v === "object" && "$base64" in v ? Uint8Array.from(atob(String(v.$base64)), (c) => c.charCodeAt(0)) : v,
          ]);
          store.insert(t, Object.fromEntries(clean));
        }
      }
    });
  } catch (e) {
    throw new Invalid(`Nothing was changed: the export could not be read completely (${(e as Error).message}).`);
  }
}

/* Markdown: readable anywhere, one folder per book. */

const safe = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").replace(/[. ]+$/, "").trim().slice(0, 80) || "Untitled";
const yaml = (o: Record<string, unknown>) =>
  ["---", ...Object.entries(o).filter(([, v]) => v !== null && v !== "" && v !== undefined && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${k}: ${JSON.stringify(v)}`), "---", ""].join("\n");

export function exportMarkdown(store: Store): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const put = (dir: string, name: string, text: string) => {
    let p = `${dir}${safe(name)}.md`;
    for (let n = 2; files[p]; n++) p = `${dir}${safe(name)} (${n}).md`;
    files[p] = strToU8(text);
  };
  const books = listBooks(store);
  const notes = listNotes(store);
  const ideas = listIdeas(store);
  const sessions = listSessions(store);
  const cats = new Map(store.all<{ id: string; name: string }>("SELECT id, name FROM categories").map((c) => [c.id, c.name]));

  const connections = (type: ItemType, id: string) => {
    const l = linksFor(store, type, id);
    if (!l.length) return "";
    const lines = l.map((x) => {
      const r = RELATIONS.find((k) => k.id === x.relation) ?? RELATIONS[0];
      return `- ${x.direction === "out" ? r.out : r.in}: ${x.label.replace(/\n/g, " ")}${x.why ? ` (${x.why})` : ""}`;
    });
    return `\n## Connections\n\n${lines.join("\n")}\n`;
  };
  const noteText = (n: Note) => {
    const rated = RATING_KEYS.filter((k) => n.ratings[k]).map((k) => `- ${RATING_LABEL[k]}: ${n.ratings[k]}/5`);
    const answers = n.answers
      .map((a) => ({ ...a, values: a.values.filter((v) => v.trim()) }))
      .filter((a) => a.values.length)
      .map((a) => `## ${a.label}\n\n${a.kind === "text" ? a.values[0] : a.values.map((v, i) => (a.values.length > 1 ? `${i + 1}. ${v}` : v)).join("\n")}\n`);
    return [
      yaml({ date: n.date, kind: n.kind, book: books.find((b) => b.id === n.book_id)?.title, notebook: notebooksOf(n, books).map((c) => cats.get(c)), pages: n.from_page || n.to_page ? `${n.from_page ?? ""}-${n.to_page ?? ""}` : null, topics: n.topics }),
      `# ${noteTitle(store, n)}\n`, rated.length ? `${rated.join("\n")}\n` : "", ...answers, n.body ? `${n.body}\n` : "", connections("note", n.id),
    ].filter(Boolean).join("\n");
  };

  for (const b of books) {
    const dir = `Books/${safe(b.title)}/`;
    const mine = ideas.filter((i) => i.book_id === b.id);
    const list = (title: string, kind: string) => {
      const rows = mine.filter((i) => i.kind === kind);
      return rows.length ? `\n## ${title}\n\n${rows.map((i) => `- ${i.text.replace(/\n/g, " ")}${i.page ? ` (page ${i.page})` : ""}`).join("\n")}\n` : "";
    };
    const read = sessions.filter((s) => s.book_id === b.id);
    put(dir, b.title, [
      yaml({
        title: b.title, subtitle: b.subtitle, author: b.author, year: b.year, publisher: b.publisher, isbn: b.isbn, genre: b.genre, status: STATUS_LABEL[b.status],
        pages: b.total_pages, current_page: b.current_page, rating: b.rating, categories: b.category_ids.map((c) => cats.get(c)), topics: b.topics,
        read: readingsOf(store, b.id).map((r) => `${r.started_on ?? "?"} to ${r.finished_on ?? "now"}`),
      }),
      `# ${b.title}\n`, b.description ? `${b.description}\n` : "",
      list("Ideas", "idea"), list("Questions", "question"), list("Worth remembering", "quote"), connections("book", b.id),
      read.length ? `\n## Reading sessions\n\n${read.map((s) => `- ${s.date}${s.start_minute === null ? "" : `, ${formatRange(s.start_minute, s.minutes)}`}, ${formatMinutes(s.minutes)}${s.to_page ? `, to page ${s.to_page}` : ""}${s.remark ? `: ${s.remark}` : ""}`).join("\n")}\n` : "",
    ].filter(Boolean).join("\n"));
    for (const n of notes.filter((x) => x.book_id === b.id)) put(`${dir}Notes/`, `${n.date} ${noteTitle(store, n)}`, noteText(n));
  }
  for (const n of notes.filter((x) => !x.book_id)) put(n.category_id ? `Notes/${safe(cats.get(n.category_id) ?? "Notes")}/` : "Notes/", `${n.date} ${noteTitle(store, n)}`, noteText(n));
  for (const i of ideas.filter((x) => !x.book_id || x.kind === "question")) {
    put(i.kind === "question" ? "Questions/" : "Ideas/", i.text.split("\n")[0], [yaml({ kind: i.kind, status: i.kind === "question" ? i.status : null, notebook: notebooksOf(i, books).map((c) => cats.get(c)), topics: i.topics }), `# ${i.text}\n`, i.detail ? `${i.detail}\n` : "", connections("idea", i.id)].filter(Boolean).join("\n"));
  }
  // Every answer you have given, newest first, one page for each question. Those of a field you deleted are here too.
  const answers = store.all<FieldAnswer>("SELECT * FROM field_answers ORDER BY date DESC");
  for (const field of new Set(answers.map((a) => a.field))) {
    const mine = answers.filter((a) => a.field === field);
    put("Journey/", cats.get(field) ?? mine[0].question, `# ${mine[0].question}\n\n${mine.map((a) => `## ${formatDay(a.date, { year: true })}\n\n${a.text}\n`).join("\n")}`);
  }
  files["README.md"] = strToU8(`# Sophia\n\nMy reading notes, exported on ${formatDay(today(), { year: true })}.\n\n- Journey: my answers to the fundamental questions, and how they changed\n- Books: one folder each, with its notes and review\n- Notes: written without a book, in the notebook of their field\n- Questions: what I am investigating\n- Ideas: thoughts that did not come from a book\n`);
  return zipSync(files, { level: 6 });
}

export function exportSessionsCsv(store: Store): string {
  const titles = new Map(listBooks(store).map((b) => [b.id, b.title]));
  // A leading = + - @ would be run as a formula by a spreadsheet.
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    const plain = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(plain) ? `"${plain.replace(/"/g, '""')}"` : plain;
  };
  const rows = listSessions(store).map((s) => [
    s.date, s.start_minute === null ? "" : `${String(Math.floor(s.start_minute / 60)).padStart(2, "0")}:${String(s.start_minute % 60).padStart(2, "0")}`,
    s.minutes, s.book_id ? titles.get(s.book_id) : "", s.from_page, s.to_page, s.remark,
  ]);
  // The byte order mark lets Excel read accents and non-Latin scripts correctly.
  return `\ufeff${[["date", "start", "minutes", "book", "from_page", "to_page", "remark"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
