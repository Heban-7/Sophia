/// <reference lib="webworker" />
import sqlite3InitModule, { type SAHPoolUtil } from "@sqlite.org/sqlite-wasm";
import type { Hono } from "hono";
import { dailyBackup, isLibrary } from "./backup.ts";
import { Store, type Files, type Host } from "./db.ts";
import { createRoutes } from "./routes.ts";

/*
 * The library runs here, beside the screen rather than on it, so a long search or an export never makes a page stutter.
 * The screen sends requests and gets answers. Nothing here listens to the network.
 */
export interface Ask { id: number; method: string; url: string; body?: string | Uint8Array }
export interface Answer { id: number; status: number; type: string; name: string; body: ArrayBuffer }
/** What opening is waiting for. Until "library" nothing of the reader's has been touched, so starting over is always safe. */
export type Step = "engine" | "turn" | "files" | "rescue" | "library";
export type FromWorker = Answer | { event: "step"; step: Step } | { event: "ready" } | { event: "missing" } | { event: "failed"; reason: "old" | "other"; message: string };

declare const self: DedicatedWorkerGlobalScope;
const LIBRARY = "/sophia.db";
const say = (m: FromWorker, transfer: Transferable[] = []) => self.postMessage(m, transfer);

let app: Hono;
let rescued: (copy: Uint8Array | null) => void;

self.onmessage = async ({ data }: MessageEvent<Ask | { rescue: Uint8Array | null }>) => {
  if ("rescue" in data) return rescued(data.rescue);
  const { id, method, url, body } = data;
  const res = await app.request(`http://sophia/api${url}`, { method, body: body as BodyInit | undefined });
  const bytes = await res.arrayBuffer();
  const name = /filename="(.+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "";
  say({ id, status: res.status, type: res.headers.get("content-type") ?? "", name, body: bytes }, [bytes]);
};

/** Backups are plain files in a folder of their own, apart from the library. */
async function folder(name: string): Promise<Files> {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
  const open = (file: string) => dir.getFileHandle(file).then((h) => h.getFile(), () => null);
  return {
    async list() {
      const out = [];
      for await (const [file, handle] of dir as unknown as AsyncIterable<[string, FileSystemFileHandle]>) {
        const f = await handle.getFile();
        out.push({ name: file, size: f.size, made_at: new Date(f.lastModified).toISOString() });
      }
      return out;
    },
    read: async (file) => { const f = await open(file); return f && new Uint8Array(await f.arrayBuffer()); },
    async write(file, bytes) {
      const access = await (await dir.getFileHandle(file, { create: true })).createSyncAccessHandle();
      try {
        access.truncate(0);
        access.write(bytes, { at: 0 });
        access.flush();
      } finally {
        access.close();
      }
    },
    remove: (file) => dir.removeEntry(file).catch(() => {}),
  };
}

/** One window at a time. The turn comes when the one before has let go, however long that takes, and lasts until this thread ends. */
const myTurn = (): Promise<void> => new Promise((mine, no) => {
  navigator.locks.request("sophia-library", () => { mine(); return new Promise(() => {}); }).catch(no);
});

async function start(): Promise<void> {
  if (!("createSyncAccessHandle" in ((self as unknown as typeof globalThis).FileSystemFileHandle?.prototype ?? {}))) {
    return say({ event: "failed", reason: "old", message: "" });
  }
  const at = (step: Step) => say({ event: "step", step });
  at("engine");
  const sqlite = await sqlite3InitModule();
  at("turn");
  await myTurn();
  at("files");
  let pool: SAHPoolUtil | undefined;
  while (!pool) {
    try {
      // Without `preserveOnInitFailure`, files that cannot be opened at this moment are deleted, and the library with them.
      const options = { directory: "library", initialCapacity: 6, forceReinitIfPreviouslyFailed: true, preserveOnInitFailure: true };
      pool = await sqlite.installOpfsSAHPoolVfs(options);
    } catch (e) {
      // Something still has a file open, such as the page before this one. It is only a matter of time.
      if ((e as Error).name !== "NoModificationAllowedError") throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  const files = pool;
  const host: Host = {
    sqlite,
    exists: () => files.getFileNames().includes(LIBRARY),
    open: () => new files.OpfsSAHPoolDb(LIBRARY),
    replace: async (bytes) => void (await files.importDb(LIBRARY, bytes)),
    backups: await folder("backups"),
  };
  // An empty phone may still have a safe copy outside this storage, so ask before starting a new library.
  if (!host.exists()) {
    at("rescue");
    const copy = await new Promise<Uint8Array | null>((done) => { rescued = done; say({ event: "missing" }); });
    if (copy && isLibrary(sqlite, copy)) await host.replace(copy);
  }
  at("library");
  const store = await Store.open(host);
  app = createRoutes(store);
  const keepSafe = () => dailyBackup(store).catch((e: Error) => console.error("The daily backup failed:", e.message));
  say({ event: "ready" });
  // The day's backup would hold up the first pages, which ask for their things right now.
  setTimeout(keepSafe, 7000);
  setInterval(keepSafe, 60 * 60 * 1000);
}

start().catch((e: Error) => say({ event: "failed", reason: "other", message: e.message }));
