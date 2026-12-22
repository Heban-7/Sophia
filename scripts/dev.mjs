// Development: the server restarts on change and Vite serves the pages.
// It uses ./data in this folder, never the real library in your home folder.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, SOPHIA_DATA: process.env.SOPHIA_DATA ?? path.join(root, "data"), SOPHIA_PORT: process.env.SOPHIA_PORT ?? "4748" };
const run = (...args) => spawn(process.execPath, args, { cwd: root, env, stdio: "inherit" });

const children = [
  run("node_modules/tsx/dist/cli.mjs", "watch", "--clear-screen=false", "server/main.ts"),
  run("node_modules/vite/bin/vite.js"),
];
const stop = () => children.forEach((c) => c.kill());
for (const c of children) c.on("exit", (code) => { stop(); process.exitCode = code ?? 0; });
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
