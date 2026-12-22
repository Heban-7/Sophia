import fs from "node:fs";
import path from "node:path";
import { strToU8, zipSync } from "fflate";
import { formatDay, formatRange, formatMinutes, today } from "../shared/dates.ts";
import { RATING_KEYS, RATING_LABEL, RELATIONS, STATUS_LABEL, type BackupFile, type ItemType, type Note } from "../shared/types.ts";
import { Invalid, listBooks, listSessions, NotFound, readingsOf } from "./books.ts";
import { stamp, type Row, type Store } from "./db.ts";
import { linksFor, listIdeas, listNotes, noteTitle } from "./notes.ts";

const DAILY = /^sophia-(\d{4}-\d{2}-\d{2})\.db$/;
const NAMED = /^sophia-\d{4}-\d{2}-\d{2}(-[\w-]+)?\.db$/;

export function backupNow(store: Store, reason = ""): string {
  const name = reason ? `sophia-${stamp()}-${reason}.db` : `sophia-${today()}.db`;
  const target = path.join(store.backupDir, name);
  const partial = `${target}.partial`;
  fs.rmSync(partial, { force: true });
  store.run("VACUUM INTO ?", partial);
  fs.renameSync(partial, target);
  return name;
}

/** Once a day while Sophia is open. Keeps the last 14 days, one per month, and the 10 newest safety copies. */
export function dailyBackup(store: Store): void {
  if (!fs.existsSync(path.join(store.backupDir, `sophia-${today()}.db`))) backupNow(store);
  const files = fs.readdirSync(store.backupDir).filter((f) => NAMED.test(f)).sort().reverse();
  const daily = files.filter((f) => DAILY.test(f));
  const oldestOfMonth = new Map(daily.map((f) => [f.slice(7, 14), f]));
  const keep = new Set([...daily.slice(0, 14), ...oldestOfMonth.values(), ...files.filter((f) => !DAILY.test(f)).slice(0, 10)]);
  for (const f of files) if (!keep.has(f)) fs.rmSync(path.join(store.backupDir, f));
}

export function listBackups(store: Store): BackupFile[] {
  return fs
    .readdirSync(store.backupDir)
    .filter((f) => NAMED.test(f))
    .map((name) => {
      const s = fs.statSync(path.join(store.backupDir, name));
      return { name, size: s.size, made_at: s.mtime.toISOString() };
    })
    .sort((a, b) => b.made_at.localeCompare(a.made_at));
}

export function restoreBackup(store: Store, name: string): void {
  const file = path.join(store.backupDir, name);
  if (!NAMED.test(name) || !fs.existsSync(file)) throw new NotFound("That backup is no longer in the backups folder.");
  backupNow(store, "before-restore");
  store.replaceFile(file);
}

/* JSON: a complete copy that can be imported again. */

const TABLES = [
  "settings", "categories", "collections", "covers", "books", "book_categories", "book_collections", "readings", "sessions", "progress_log",
  "schedules", "slots", "slot_changes", "extra_slots", "pauses", "goals", "templates", "notes", "ideas", "links", "topics", "topic_items", "trash",
];

export function exportJson(store: Store): string {
  const tables: Record<string, Row[]> = {};
  for (const t of TABLES) {
    tables[t] = store.all(`SELECT * FROM ${t}`).map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Buffer.isBuffer(v) ? { $base64: v.toString("base64") } : v])),
    );
  }
  return JSON.stringify({ app: "sophia", version: store.version, exported_at: new Date().toISOString(), tables }, null, 1);
}

export function importJson(store: Store, text: string): void {
  let file: { app?: string; version?: number; tables?: Record<string, Row[]> };
  try {
    file = JSON.parse(text);
  } catch {
    throw new Invalid("That file is not a Sophia export. Choose the .json file made by “Export everything”.");
  }
  if (file?.app !== "sophia" || !file.tables || !Array.isArray(file.tables.books)) {
    throw new Invalid("That file is not a Sophia export. Choose the .json file made by “Export everything”.");
  }
  if ((file.version ?? 0) > store.version) throw new Invalid("That export came from a newer version of Sophia. Update the app first.");
  backupNow(store, "before-import");
  const { tables } = file;
  try {
    store.tx(() => {
      store.db.pragma("defer_foreign_keys = ON");
      for (const t of [...TABLES].reverse()) store.run(`DELETE FROM ${t}`);
      for (const t of TABLES) {
        const known = new Set(store.all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name));
        for (const row of tables[t] ?? []) {
          const clean = Object.entries(row).filter(([k]) => known.has(k)).map(([k, v]) => [
            k, v && typeof v === "object" && "$base64" in v ? Buffer.from(String(v.$base64), "base64") : v,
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
      yaml({ date: n.date, kind: n.kind, book: books.find((b) => b.id === n.book_id)?.title, pages: n.from_page || n.to_page ? `${n.from_page ?? ""}-${n.to_page ?? ""}` : null, topics: n.topics }),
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
  for (const n of notes.filter((x) => !x.book_id)) put("Notes/", `${n.date} ${noteTitle(store, n)}`, noteText(n));
  for (const i of ideas.filter((x) => !x.book_id || x.kind === "question")) {
    put(i.kind === "question" ? "Questions/" : "Ideas/", i.text.split("\n")[0], [yaml({ kind: i.kind, status: i.kind === "question" ? i.status : null, topics: i.topics }), `# ${i.text}\n`, i.detail ? `${i.detail}\n` : "", connections("idea", i.id)].filter(Boolean).join("\n"));
  }
  files["README.md"] = strToU8(`# Sophia\n\nMy reading notes, exported on ${formatDay(today(), { year: true })}.\n\n- Books: one folder each, with its notes and review\n- Notes: written without a book\n- Questions: what I am investigating\n- Ideas: thoughts that did not come from a book\n`);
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
