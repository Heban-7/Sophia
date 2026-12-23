import sqlite3InitModule, { type Database } from "@sqlite.org/sqlite-wasm";
import { openBytes, type Files, type Host } from "../core/db.ts";

const sqlite = await sqlite3InitModule();

/** A phone's storage, held in memory. It outlives the library that is opened on it, like the real one. */
export function memoryHost(): Host & { files: Map<string, Uint8Array>; saved: () => Uint8Array | null } {
  const files = new Map<string, Uint8Array>();
  let file: Uint8Array | null = null;
  let db: Database | null = null;
  const backups: Files = {
    list: async () => [...files].map(([name, b], i) => ({ name, size: b.length, made_at: new Date(1e12 + i).toISOString() })),
    read: async (name) => files.get(name) ?? null,
    write: async (name, bytes) => void files.set(name, bytes),
    remove: async (name) => void files.delete(name),
  };
  return {
    sqlite, files, backups, saved: () => file,
    exists: () => file !== null,
    open() {
      db = openBytes(sqlite, file ?? undefined);
      const close = db.close.bind(db);
      const mine = db;
      db.close = () => { file = sqlite.capi.sqlite3_js_db_export(mine.pointer!); close(); };
      return db;
    },
    replace(bytes) { file = bytes; },
  };
}
