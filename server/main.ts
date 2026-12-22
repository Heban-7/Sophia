import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { dailyBackup } from "./backup.ts";
import { Store } from "./db.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.resolve(process.env.SOPHIA_DATA ?? path.join(os.homedir(), "Sophia"));
const port = Number(process.env.SOPHIA_PORT ?? 4747);
const dist = path.join(root, "dist");

const store = new Store(dir);
const keepSafe = () => {
  try {
    dailyBackup(store);
  } catch (e) {
    console.error("The daily backup failed:", (e as Error).message);
  }
};
keepSafe();
setInterval(keepSafe, 60 * 60 * 1000).unref();

const page = path.join(dist, "index.html");
const app = createApp(store, { build: fs.existsSync(page) ? String(fs.statSync(page).mtimeMs) : "" });
if (fs.existsSync(dist)) {
  const relative = path.relative(process.cwd(), dist) || ".";
  app.use("/assets/*", async (c, next) => {
    await next();
    if (c.res.status === 200) c.header("Cache-Control", "public, max-age=31536000, immutable");
  });
  app.use("*", serveStatic({ root: relative }));
  app.get("*", (c) => c.html(fs.readFileSync(page, "utf8")));
}

const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Sophia is open at http://localhost:${port}`);
  console.log(`Your library is kept in ${dir}`);
});
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} is already in use. Sophia may already be running at http://localhost:${port}` : e.message);
  process.exit(1);
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    store.close();
    process.exit(0);
  });
}
