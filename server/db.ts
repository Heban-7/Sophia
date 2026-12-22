import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { today } from "../shared/dates.ts";
import { MIGRATIONS } from "./migrations.ts";
import { seed } from "./seed.ts";

export type Row = Record<string, unknown>;

/** The open database. `db` is replaced when a backup is restored, so always read it through here. */
export class Store {
  db: Database.Database;
  readonly dir: string;
  readonly file: string;
  readonly backupDir: string;

  constructor(dir: string, opts: { seed?: boolean } = {}) {
    this.dir = dir;
    this.file = path.join(dir, "sophia.db");
    this.backupDir = path.join(dir, "backups");
    fs.mkdirSync(this.backupDir, { recursive: true });
    this.db = this.open();
    if (opts.seed !== false && !this.get("SELECT 1 FROM settings WHERE key = 'seeded'")) {
      this.tx(() => {
        seed(this);
        this.run("INSERT INTO settings (key, value) VALUES ('seeded', ?)", JSON.stringify(today()));
      });
    }
  }

  private open(): Database.Database {
    const db = new Database(this.file);
    db.pragma("journal_mode = WAL");
    db.pragma("synchronous = FULL");
    db.pragma("foreign_keys = ON");
    const version = db.pragma("user_version", { simple: true }) as number;
    if (version > MIGRATIONS.length) {
      db.close();
      throw new Error(
        `This library was last opened by a newer version of Sophia (data version ${version}, this app knows ${MIGRATIONS.length}). Update the app, then start it again.`,
      );
    }
    if (version > 0 && version < MIGRATIONS.length) {
      const copy = path.join(this.backupDir, `sophia-${stamp()}-before-update.db`);
      db.prepare("VACUUM INTO ?").run(copy);
    }
    for (let v = version; v < MIGRATIONS.length; v++) {
      db.transaction(() => {
        db.exec(MIGRATIONS[v]);
        db.pragma(`user_version = ${v + 1}`);
      })();
    }
    return db;
  }

  get version(): number {
    return this.db.pragma("user_version", { simple: true }) as number;
  }

  all<T = Row>(sql: string, ...args: unknown[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  get<T = Row>(sql: string, ...args: unknown[]): T | undefined {
    return this.db.prepare(sql).get(...args) as T | undefined;
  }
  run(sql: string, ...args: unknown[]): number {
    return this.db.prepare(sql).run(...args).changes;
  }
  tx<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  /** Column names come from code or are checked against the table, never from a request. */
  insert(table: string, row: Row, mode = "INSERT"): void {
    const cols = Object.keys(row);
    this.run(
      `${mode} INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      ...cols.map((c) => toSql(row[c])),
    );
  }
  update(table: string, id: string, patch: Row): number {
    const cols = Object.keys(patch).filter((c) => patch[c] !== undefined);
    if (!cols.length) return 0;
    return this.run(
      `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
      ...cols.map((c) => toSql(patch[c])),
      id,
    );
  }

  setting<T>(key: string, fallback: T): T {
    const row = this.get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
    return row ? (JSON.parse(row.value) as T) : fallback;
  }
  saveSetting(key: string, value: unknown): void {
    this.run(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      key,
      JSON.stringify(value),
    );
  }

  replaceFile(source: string): void {
    this.db.close();
    try {
      for (const ext of ["-wal", "-shm"]) fs.rmSync(this.file + ext, { force: true });
      fs.copyFileSync(source, this.file);
    } finally {
      this.db = this.open();
    }
  }
  close(): void {
    this.db.close();
  }
}

function toSql(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v !== null && typeof v === "object" && !Buffer.isBuffer(v)) return JSON.stringify(v);
  return v;
}

export const newId = (): string => randomUUID();
export const now = (): string => new Date().toISOString();
export function stamp(): string {
  const d = new Date();
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${today()}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(d.getMilliseconds(), 3)}`;
}
