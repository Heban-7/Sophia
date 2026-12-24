import type { ItemType, TrashItem } from "../shared/types.ts";
import { NotFound } from "./books.ts";
import { labelOf } from "./notes.ts";
import { newId, now, type Row, type Store } from "./db.ts";

/** Rows to put back, and the rows elsewhere that pointed at them. */
interface Payload { rows: [table: string, row: Row][]; reattach: [table: string, id: string, column: string, value: string][] }

export function moveToTrash(store: Store, type: ItemType, id: string): TrashItem {
  const info = labelOf(store, type, id);
  if (!info) throw new NotFound("That was already deleted.");
  return store.tx(() => {
    const p: Payload = { rows: [], reattach: [] };
    const keep = (table: string, where: string, ...args: unknown[]) => {
      for (const row of store.all(`SELECT * FROM ${table} WHERE ${where}`, ...args)) p.rows.push([table, row]);
    };
    const detach = (table: string, column: string) => {
      for (const r of store.all<{ id: string }>(`SELECT id FROM ${table} WHERE ${column} = ?`, id)) p.reattach.push([table, r.id, column, id]);
    };
    const connections = (t: ItemType, itemId: string) => {
      keep("links", "(from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?)", t, itemId, t, itemId);
      keep("topic_items", "item_type = ? AND item_id = ?", t, itemId);
      store.run("DELETE FROM links WHERE (from_type = ? AND from_id = ?) OR (to_type = ? AND to_id = ?)", t, itemId, t, itemId);
      store.run("DELETE FROM topic_items WHERE item_type = ? AND item_id = ?", t, itemId);
    };

    if (type === "book") {
      keep("books", "id = ?", id);
      for (const t of ["book_categories", "book_collections", "readings"]) keep(t, "book_id = ?", id);
      for (const t of ["sessions", "progress_log", "notes", "ideas"]) detach(t, "book_id");
      connections("book", id);
      store.run("DELETE FROM books WHERE id = ?", id);
    } else if (type === "idea") {
      keep("ideas", "id = ?", id);
      connections("idea", id);
      store.run("DELETE FROM ideas WHERE id = ?", id);
    } else {
      keep("notes", "id = ?", id);
      connections("note", id);
      // Ideas already connected to something have a life of their own. The rest go with the note.
      const loose = store.all<{ id: string }>(
        `SELECT id FROM ideas WHERE note_id = ? AND id NOT IN
           (SELECT from_id FROM links WHERE from_type = 'idea' UNION SELECT to_id FROM links WHERE to_type = 'idea')`,
        id,
      );
      for (const i of loose) {
        keep("ideas", "id = ?", i.id);
        connections("idea", i.id);
        store.run("DELETE FROM ideas WHERE id = ?", i.id);
      }
      detach("ideas", "note_id");
      store.run("DELETE FROM notes WHERE id = ?", id);
    }
    const item = { id: newId(), type, label: info.label || "Empty note", deleted_at: now() };
    store.insert("trash", { ...item, payload: p });
    return item;
  });
}

export const listTrash = (store: Store): TrashItem[] => store.all<TrashItem>("SELECT id, type, label, deleted_at FROM trash ORDER BY deleted_at DESC, rowid DESC");

export function restore(store: Store, id: string): void {
  const t = store.get<{ payload: string }>("SELECT payload FROM trash WHERE id = ?", id);
  if (!t) throw new NotFound("That was already restored or removed.");
  store.tx(() => {
    store.exec("PRAGMA defer_foreign_keys = ON");
    const p = JSON.parse(t.payload) as Payload;
    for (const [table, row] of p.rows) {
      const parents: Record<string, [column: string, parent: string]> = {
        book_categories: ["category_id", "categories"], book_collections: ["collection_id", "collections"],
        topic_items: ["topic_id", "topics"],
      };
      const need = parents[table];
      if (need && !store.get(`SELECT 1 FROM ${need[1]} WHERE id = ?`, row[need[0]])) continue;
      // The book, note or field it belonged to may itself have been deleted since.
      for (const [column, parent] of [["book_id", "books"], ["note_id", "notes"], ["category_id", "categories"]] as const) {
        const own = p.rows.some(([other, r]) => other === parent && r.id === row[column]);
        if ((table === "notes" || table === "ideas") && row[column] && !own && !store.get(`SELECT 1 FROM ${parent} WHERE id = ?`, row[column])) row[column] = null;
      }
      store.insert(table, row, "INSERT OR IGNORE");
    }
    for (const [table, rowId, column, value] of p.reattach) store.update(table, rowId, { [column]: value });
    store.run("DELETE FROM trash WHERE id = ?", id);
  });
}

export function emptyTrash(store: Store, id?: string): void {
  store.tx(() => {
    if (id) store.run("DELETE FROM trash WHERE id = ?", id);
    else store.run("DELETE FROM trash");
    store.run(`DELETE FROM covers WHERE id NOT IN (SELECT cover_id FROM books WHERE cover_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM trash WHERE instr(payload, covers.id) > 0)`);
  });
}
