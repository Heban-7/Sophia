import { today, type Day } from "../shared/dates.ts";
import type { Answer, Graph, Idea, IdeaKind, ItemType, Link, LinkedItem, Note, NoteKind, Prompt, QuestionStatus, RelationId, SearchHit, Template } from "../shared/types.ts";
import { Invalid, NotFound, setTopics, topicsFor } from "./books.ts";
import { newId, now, type Row, type Store } from "./db.ts";

export const listTemplates = (store: Store): Template[] =>
  store.all<Row>("SELECT * FROM templates ORDER BY position, name").map((t) => ({ ...t, prompts: JSON.parse(t.prompts as string) }) as unknown as Template);

const blankAnswers = (prompts: Prompt[]): Answer[] =>
  prompts.map((p) => ({ id: p.id, label: p.label, hint: p.hint, kind: p.kind, values: Array(p.kind === "text" ? 1 : p.count).fill("") }));

function toNote(r: Row, topics: string[]): Note {
  return { ...r, answers: JSON.parse(r.answers as string), ratings: JSON.parse(r.ratings as string), pinned: Boolean(r.pinned), topics } as unknown as Note;
}

export function listNotes(store: Store): Note[] {
  const topics = topicsFor(store, "note");
  return store.all<Row & { id: string }>("SELECT * FROM notes ORDER BY pinned DESC, date DESC, created_at DESC").map((r) => toNote(r, topics.get(r.id) ?? []));
}

export function getNote(store: Store, id: string): Note {
  const r = store.get("SELECT * FROM notes WHERE id = ?", id);
  if (!r) throw new NotFound("That note was deleted.");
  return toNote(r, topicsFor(store, "note").get(id) ?? []);
}

export interface NoteInput {
  kind?: NoteKind; book_id?: string | null; category_id?: string | null; template_id?: string | null; title?: string; body?: string; answers?: Answer[];
  ratings?: Note["ratings"]; from_page?: number | null; to_page?: number | null; pinned?: boolean; date?: Day; topics?: string[];
}

export function createNote(store: Store, input: NoteInput): Note {
  return store.tx(() => {
    const id = newId();
    const kind = input.kind ?? "free";
    const template = kind === "free" ? undefined : listTemplates(store).find((t) => (input.template_id ? t.id === input.template_id : t.purpose === kind));
    store.insert("notes", {
      id, kind, book_id: input.book_id ?? null, category_id: input.category_id ?? null, template_id: template?.id ?? null, title: input.title ?? "", body: input.body ?? "",
      answers: input.answers ?? blankAnswers(template?.prompts ?? []), ratings: input.ratings ?? {}, from_page: input.from_page ?? null,
      to_page: input.to_page ?? null, pinned: input.pinned ?? false, date: input.date ?? today(), created_at: now(), updated_at: now(),
    });
    if (input.topics) setTopics(store, "note", id, input.topics);
    liftIdeas(store, id);
    return getNote(store, id);
  });
}

export function updateNote(store: Store, id: string, input: NoteInput): Note {
  return store.tx(() => {
    getNote(store, id);
    const { topics, ...fields } = input;
    store.update("notes", id, { ...fields, updated_at: now() });
    if (topics) setTopics(store, "note", id, topics);
    if (input.answers || input.book_id !== undefined || input.category_id !== undefined) liftIdeas(store, id);
    return getNote(store, id);
  });
}

/**
 * Answers marked as ideas, questions or quotes also live as ideas of their own.
 * A cleared answer keeps its row with empty text: it is hidden everywhere, but if
 * the reader is only rewriting the line, its connections are still there afterwards.
 */
function liftIdeas(store: Store, noteId: string): void {
  const note = getNote(store, noteId);
  for (const a of note.answers) {
    if (a.kind === "text") continue;
    a.values.forEach((value, i) => {
      const slot = `${a.id}:${i}`;
      const text = value.trim();
      const old = store.get<{ id: string; text: string; book_id: string | null; category_id: string | null }>("SELECT id, text, book_id, category_id FROM ideas WHERE note_id = ? AND slot = ?", noteId, slot);
      if (old) {
        if (old.text !== text || old.book_id !== note.book_id || old.category_id !== note.category_id) store.update("ideas", old.id, { text, kind: a.kind, book_id: note.book_id, category_id: note.category_id, updated_at: now() });
      } else if (text) {
        store.insert("ideas", { id: newId(), kind: a.kind, text, book_id: note.book_id, category_id: note.category_id, note_id: noteId, slot, page: note.to_page, created_at: now(), updated_at: now() });
      }
    });
  }
}

const IDEA_SELECT = `SELECT i.*, (SELECT count(*) FROM links l
  WHERE (l.from_type = 'idea' AND l.from_id = i.id) OR (l.to_type = 'idea' AND l.to_id = i.id)) AS link_count FROM ideas i`;

export function listIdeas(store: Store): Idea[] {
  const topics = topicsFor(store, "idea");
  return store.all<Idea>(`${IDEA_SELECT} WHERE trim(i.text) <> '' ORDER BY i.created_at DESC, i.rowid DESC`).map((i) => ({ ...i, topics: topics.get(i.id) ?? [] }));
}

export function getIdea(store: Store, id: string): Idea {
  const i = store.get<Idea>(`${IDEA_SELECT} WHERE i.id = ?`, id);
  if (!i) throw new NotFound("That idea was deleted.");
  return { ...i, topics: topicsFor(store, "idea").get(id) ?? [] };
}

export interface IdeaInput {
  kind?: IdeaKind; text?: string; detail?: string; book_id?: string | null; category_id?: string | null; page?: number | null; status?: QuestionStatus; topics?: string[];
}

export function createIdea(store: Store, input: IdeaInput): Idea {
  if (!input.text?.trim()) throw new Invalid("Write the idea first.");
  return store.tx(() => {
    const id = newId();
    const { topics, ...fields } = input;
    store.insert("ideas", { kind: "idea", ...fields, text: input.text!.trim(), id, created_at: now(), updated_at: now() });
    if (topics) setTopics(store, "idea", id, topics);
    return getIdea(store, id);
  });
}

export function updateIdea(store: Store, id: string, input: IdeaInput): Idea {
  return store.tx(() => {
    const before = getIdea(store, id);
    if (input.text !== undefined && !input.text.trim()) throw new Invalid("An idea cannot be empty. Delete it instead.");
    const { topics, ...fields } = input;
    store.update("ideas", id, { ...fields, updated_at: now() });
    if (topics) setTopics(store, "idea", id, topics);
    // Keep the note it came from saying the same thing.
    if (input.text !== undefined && before.note_id && before.slot) {
      const note = getNote(store, before.note_id);
      const cut = before.slot.lastIndexOf(":");
      const answer = note.answers.find((a) => a.id === before.slot!.slice(0, cut));
      if (answer) {
        answer.values[Number(before.slot.slice(cut + 1))] = input.text;
        store.update("notes", note.id, { answers: note.answers, updated_at: now() });
      }
    }
    return getIdea(store, id);
  });
}

/* Links */

export function labelOf(store: Store, type: ItemType, id: string): { label: string; kind: string; book_id: string | null } | null {
  if (type === "book") {
    const b = store.get<{ title: string }>("SELECT title FROM books WHERE id = ?", id);
    return b ? { label: b.title, kind: "book", book_id: id } : null;
  }
  if (type === "idea") {
    const i = store.get<{ text: string; kind: string; book_id: string | null }>("SELECT text, kind, book_id FROM ideas WHERE id = ?", id);
    return i ? { label: i.text, kind: i.kind, book_id: i.book_id } : null;
  }
  const n = store.get("SELECT * FROM notes WHERE id = ?", id);
  if (!n) return null;
  const note = toNote(n, []);
  return { label: noteTitle(store, note), kind: note.kind, book_id: note.book_id };
}

/** Notes rarely get a title, so fall back to what they are about. */
export function noteTitle(store: Store, note: Note): string {
  if (note.title.trim()) return note.title.trim();
  const first = [note.body, ...note.answers.flatMap((a) => a.values)].map((t) => t.trim()).find(Boolean);
  const book = note.book_id ? store.get<{ title: string }>("SELECT title FROM books WHERE id = ?", note.book_id)?.title : null;
  if (book && note.kind === "review") return `Review of ${book}`;
  if (first) return first.replace(/[#*_>`]/g, "").split("\n")[0].slice(0, 90);
  return book ? `Note on ${book}` : "Untitled note";
}

export function linksFor(store: Store, type: ItemType, id: string): LinkedItem[] {
  const rows = store.all<Link>(
    "SELECT * FROM links WHERE (from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?) ORDER BY created_at DESC",
    type, id, type, id,
  );
  return rows.flatMap((l) => {
    const out = l.from_type === type && l.from_id === id;
    const [t, other] = out ? [l.to_type, l.to_id] : [l.from_type, l.from_id];
    const info = labelOf(store, t, other);
    return info && info.label ? [{ link_id: l.id, relation: l.relation, direction: out ? "out" : "in", why: l.why, type: t, id: other, ...info } as LinkedItem] : [];
  });
}

export function createLink(store: Store, l: { from_type: ItemType; from_id: string; to_type: ItemType; to_id: string; relation: RelationId; why?: string }): Link {
  if (l.from_type === l.to_type && l.from_id === l.to_id) throw new Invalid("Something cannot be connected to itself.");
  if (!labelOf(store, l.from_type, l.from_id) || !labelOf(store, l.to_type, l.to_id)) throw new NotFound("One side of that connection was deleted.");
  const twin = store.get<Link>(
    "SELECT * FROM links WHERE (from_type = ? AND from_id = ? AND to_type = ? AND to_id = ?) OR (from_type = ? AND from_id = ? AND to_type = ? AND to_id = ?)",
    l.from_type, l.from_id, l.to_type, l.to_id, l.to_type, l.to_id, l.from_type, l.from_id,
  );
  if (twin) throw new Invalid("These two are already connected.");
  const row: Link = { id: newId(), ...l, why: l.why ?? "", created_at: now() };
  store.insert("links", { ...row });
  return row;
}

/** Books, ideas and notes that take part in a connection, plus the thread from each idea to its book. */
export function graph(store: Store): Graph {
  const links = store.all<Link>("SELECT * FROM links");
  const ideas = listIdeas(store);
  const cats = new Map(store.all<{ book_id: string; ids: string }>("SELECT book_id, group_concat(category_id) AS ids FROM book_categories GROUP BY book_id").map((r) => [r.book_id, r.ids.split(",")]));
  const own = new Map(store.all<{ id: string; field: string }>("SELECT id, category_id AS field FROM ideas WHERE category_id IS NOT NULL UNION ALL SELECT id, category_id FROM notes WHERE category_id IS NOT NULL").map((r) => [r.id, r.field]));
  const nodes = new Map<string, Graph["nodes"][number]>();
  const edges: Graph["edges"] = [];
  const add = (type: ItemType, id: string): string | null => {
    const key = `${type}:${id}`;
    if (nodes.has(key)) return key;
    const info = labelOf(store, type, id);
    if (!info?.label) return null;
    nodes.set(key, { key, type, id, degree: 0, category_ids: own.has(id) ? [own.get(id)!] : info.book_id ? (cats.get(info.book_id) ?? []) : [], ...info });
    return key;
  };
  const join = (a: string | null, b: string | null, relation: Graph["edges"][number]["relation"], why: string) => {
    if (!a || !b) return;
    edges.push({ source: a, target: b, relation, why });
    nodes.get(a)!.degree++;
    nodes.get(b)!.degree++;
  };
  for (const i of ideas) {
    const key = add("idea", i.id);
    if (i.book_id) join(key, add("book", i.book_id), "from", "");
  }
  for (const l of links) join(add(l.from_type, l.from_id), add(l.to_type, l.to_id), l.relation, l.why);
  return { nodes: [...nodes.values()], edges };
}

export function search(store: Store, query: string, limit = 24): SearchHit[] {
  const words = query.match(/[\p{L}\p{N}\p{M}]+/gu);
  if (!words) return [];
  const match = words.map((w) => `"${w}"*`).join(" ");
  const rows = store.all<{ type: ItemType; id: string; snippet: string }>(
    `SELECT type, id, snippet(search, 3, '', '', '…', 14) AS snippet FROM search WHERE search MATCH ? ORDER BY bm25(search, 0, 0, 6, 1) LIMIT ?`,
    match, limit,
  );
  return rows.flatMap((r) => {
    const info = labelOf(store, r.type, r.id);
    return info?.label ? [{ ...r, ...info }] : [];
  });
}
