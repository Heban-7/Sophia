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
export type FromWorker = Answer | { event: "ready" } | { event: "missing" } | { event: "failed"; reason: "old" | "busy" | "other"; message: string };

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

/** One window at a time. After a reload, the page before this one may need a moment to let go. */
const myTurn = (): Promise<boolean> => new Promise((mine) => {
  // The turn lasts until this thread ends.
  navigator.locks.request("sophia-library", { signal: AbortSignal.timeout(3000) }, () => { mine(true); return new Promise(() => {}); }).catch(() => mine(false));
});

async function start(): Promise<void> {
  if (!("createSyncAccessHandle" in ((self as unknown as typeof globalThis).FileSystemFileHandle?.prototype ?? {}))) {
    return say({ event: "failed", reason: "old", message: "" });
  }
  const sqlite = await sqlite3InitModule();
  if (!(await myTurn())) return say({ event: "failed", reason: "busy", message: "" });
  let pool: SAHPoolUtil | undefined;
  for (let tries = 0; !pool; tries++) {
    try {
      // Without `preserveOnInitFailure`, files that cannot be opened at this moment are deleted, and the library with them.
      const options = { directory: "library", initialCapacity: 6, forceReinitIfPreviouslyFailed: true, preserveOnInitFailure: true };
      pool = await sqlite.installOpfsSAHPoolVfs(options);
    } catch (e) {
      const busy = (e as Error).name === "NoModificationAllowedError";
      if (busy && tries < 8) await new Promise((r) => setTimeout(r, 250));
      else return say({ event: "failed", reason: busy ? "busy" : "other", message: (e as Error).message });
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
    const copy = await new Promise<Uint8Array | null>((done) => { rescued = done; say({ event: "missing" }); });
    if (copy && isLibrary(sqlite, copy)) await host.replace(copy);
  }
  const store = await Store.open(host);
  app = createRoutes(store);
  const keepSafe = () => dailyBackup(store).catch((e: Error) => console.error("The daily backup failed:", e.message));
  await keepSafe();
  setInterval(keepSafe, 60 * 60 * 1000);
  say({ event: "ready" });
}

start().catch((e: Error) => say({ event: "failed", reason: "other", message: e.message }));
