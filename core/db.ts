import type { Database, Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { today } from "../shared/dates.ts";
import type { BackupFile } from "../shared/types.ts";
import { MIGRATIONS } from "./migrations.ts";
import { seed } from "./seed.ts";

export type Row = Record<string, unknown>;

/** Where the library is kept. On the phone that is the app's private storage; in the tests it is memory. */
export interface Host {
  sqlite: Sqlite3Static;
  exists(): boolean;
  open(): Database;
  /** Puts these bytes in place of the library file, which is closed at the time. */
  replace(bytes: Uint8Array): void | Promise<void>;
  backups: Files;
}
export interface Files {
  list(): Promise<BackupFile[]>;
  read(name: string): Promise<Uint8Array | null>;
  write(name: string, bytes: Uint8Array): Promise<void>;
  remove(name: string): Promise<void>;
}

type Statement = ReturnType<Database["prepare"]>;

/** The open library. The connection is replaced when a backup is restored, so always go through here. */
export class Store {
  private db!: Database;
  private statements = new Map<string, Statement>();
  private depth = 0;
  readonly host: Host;

  private constructor(host: Host) {
    this.host = host;
  }

  static async open(host: Host, opts: { seed?: boolean } = {}): Promise<Store> {
    const store = new Store(host);
    await store.connect();
    if (opts.seed !== false && !store.get("SELECT 1 FROM settings WHERE key = 'seeded'")) {
      store.tx(() => {
        seed(store);
        store.run("INSERT INTO settings (key, value) VALUES ('seeded', ?)", JSON.stringify(today()));
      });
    }
    return store;
  }

  private async connect(): Promise<void> {
    this.db = this.host.open();
    this.db.exec("PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;");
    const { version } = this;
    if (version > MIGRATIONS.length) {
      this.close();
      throw new Error("This library was last opened by a newer version of Sophia. Update the app, then open it again.");
    }
    if (version > 0 && version < MIGRATIONS.length) await this.host.backups.write(`sophia-${stamp()}-before-update.db`, this.bytes());
    for (let v = version; v < MIGRATIONS.length; v++) {
      this.tx(() => {
        this.db.exec(MIGRATIONS[v]);
        this.db.exec(`PRAGMA user_version = ${v + 1}`);
      });
    }
  }

  get version(): number {
    return Number(this.db.selectValue("PRAGMA user_version"));
  }

  /** Statements are kept ready, which matters on a phone: the same few run all the time. */
  private with<T>(sql: string, args: unknown[], use: (s: Statement) => T): T {
    let s = this.statements.get(sql);
    if (!s) this.statements.set(sql, (s = this.db.prepare(sql)));
    try {
      if (args.length) s.bind(args.map(toSql) as unknown as Parameters<Statement["bind"]>[0]);
      return use(s);
    } finally {
      s.reset(true);
    }
  }
  all<T = Row>(sql: string, ...args: unknown[]): T[] {
    return this.with(sql, args, (s) => {
      const rows: T[] = [];
      while (s.step()) rows.push(s.get({}) as T);
      return rows;
    });
  }
  get<T = Row>(sql: string, ...args: unknown[]): T | undefined {
    return this.with(sql, args, (s) => (s.step() ? (s.get({}) as T) : undefined));
  }
  run(sql: string, ...args: unknown[]): number {
    return this.with(sql, args, (s) => {
      s.step();
      return Number(this.db.changes());
    });
  }
  exec(sql: string): void {
    this.db.exec(sql);
  }
  /** All or nothing. One inside another joins it, and only its own part is undone if it fails. */
  tx<T>(fn: () => T): T {
    const name = `level${this.depth}`;
    this.db.exec(this.depth ? `SAVEPOINT ${name}` : "BEGIN IMMEDIATE");
    this.depth++;
    try {
      const out = fn();
      this.depth--;
      this.db.exec(this.depth ? `RELEASE ${name}` : "COMMIT");
      return out;
    } catch (e) {
      // A failed COMMIT has already stepped out of this level.
      const level = Number(name.slice(5));
      this.depth = level;
      try {
        this.db.exec(level ? `ROLLBACK TO ${name}; RELEASE ${name}` : "ROLLBACK");
      } catch { /* SQLite undoes everything by itself when the phone is out of space. */ }
      throw e;
    }
  }

  /** Column names come from code or are checked against the table, never from a request. */
  insert(table: string, row: Row, mode = "INSERT"): void {
    const cols = Object.keys(row);
    this.run(`${mode} INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, ...cols.map((c) => row[c]));
  }
  update(table: string, id: string, patch: Row): number {
    const cols = Object.keys(patch).filter((c) => patch[c] !== undefined);
    if (!cols.length) return 0;
    return this.run(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, ...cols.map((c) => patch[c]), id);
  }

  setting<T>(key: string, fallback: T): T {
    const row = this.get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
    return row ? (JSON.parse(row.value) as T) : fallback;
  }
  saveSetting(key: string, value: unknown): void {
    this.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
  }

  /** The whole library as one SQLite file. */
  bytes(): Uint8Array {
    return this.host.sqlite.capi.sqlite3_js_db_export(this.db.pointer!);
  }
  async replace(bytes: Uint8Array): Promise<void> {
    const before = this.bytes();
    this.close();
    try {
      await this.host.replace(bytes);
      await this.connect();
    } catch (e) {
      if (this.db.isOpen()) this.close();
      await this.host.replace(before);
      await this.connect();
      throw e;
    }
  }
  close(): void {
    for (const s of this.statements.values()) s.finalize();
    this.statements.clear();
    this.db.close();
  }
}

/** Opens a library held in memory. Used by the tests, and to check a file before it replaces anything. */
export function openBytes(sqlite: Sqlite3Static, bytes?: Uint8Array): Database {
  const db = new sqlite.oo1.DB(":memory:");
  if (!bytes) return db;
  const { capi, wasm } = sqlite;
  const copy = bytes.slice();
  // Bytes 18 and 19 ask for a side file that a library in memory cannot have.
  if (copy.length > 19) copy[18] = copy[19] = 1;
  const p = wasm.allocFromTypedArray(copy);
  const flags = capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE;
  db.checkRc(capi.sqlite3_deserialize(db.pointer!, "main", p, copy.length, copy.length, flags));
  return db;
}

function toSql(v: unknown): unknown {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v !== null && typeof v === "object" && !(v instanceof Uint8Array)) return JSON.stringify(v);
  return v;
}

export const newId = (): string => crypto.randomUUID();
export const now = (): string => new Date().toISOString();
export function stamp(): string {
  const d = new Date();
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${today()}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${p(d.getMilliseconds(), 3)}`;
}
