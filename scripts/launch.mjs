// Opens Sophia: builds it if the code has changed, starts it in the background, and shows it in its own window.
//   npm run sophia    open it
//   npm run stop      stop it
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.SOPHIA_PORT ?? 4747);
const url = `http://localhost:${port}`;
const page = path.join(root, "dist", "index.html");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Null when nothing answers on the port. */
const health = () => fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) }).then((r) => r.json().catch(() => ({})), () => null);
const newest = (dir) => Math.max(...fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => fs.statSync(path.join(f.parentPath, f.name)).mtimeMs));

async function stop(running) {
  process.kill(running.pid);
  for (let i = 0; i < 50 && (await health()); i++) await wait(100);
}

/** Its own window in Edge or Chrome where there is one, and an ordinary tab otherwise. */
function show() {
  if (process.env.SOPHIA_NO_WINDOW) return;
  const start = (command, args) => { const p = spawn(command, args, { detached: true, stdio: "ignore" }); p.on("error", () => {}); p.unref(); };
  if (process.platform === "win32") {
    const app = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
      .flatMap((d) => [path.join(d, "Microsoft/Edge/Application/msedge.exe"), path.join(d, "Google/Chrome/Application/chrome.exe")]).find((f) => fs.existsSync(f));
    if (app) start(app, [`--app=${url}`]);
    else start("explorer.exe", [url]);
  } else start(process.platform === "darwin" ? "open" : "xdg-open", [url]);
}

async function open() {
  if (!fs.existsSync(path.join(root, "node_modules"))) throw new Error("Sophia is not installed yet. Run: npm install");
  if (!fs.existsSync(page) || fs.statSync(page).mtimeMs < Math.max(newest(path.join(root, "web")), newest(path.join(root, "shared")), newest(path.join(root, "server")))) {
    console.log("Preparing Sophia. This happens after an update and takes a few seconds.");
    const built = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--logLevel", "error"], { cwd: root, stdio: "inherit" });
    if (built.status !== 0) throw new Error("Sophia could not be built. The message above says why.");
  }
  const running = await health();
  if (running && running.app !== "sophia") throw new Error(`Another program is using port ${port}. Set SOPHIA_PORT to a free one.`);
  if (running && running.build === String(fs.statSync(page).mtimeMs)) return show();
  if (running) await stop(running);

  const dir = path.resolve(process.env.SOPHIA_DATA ?? path.join(os.homedir(), "Sophia"));
  fs.mkdirSync(dir, { recursive: true });
  const log = path.join(dir, "sophia.log");
  const out = fs.openSync(log, "w");
  spawn(process.execPath, ["--import", "tsx", "server/main.ts"], { cwd: root, detached: true, windowsHide: true, stdio: ["ignore", out, out] }).unref();
  for (let i = 0; i < 100; i++) {
    await wait(100);
    if (await health()) { console.log(`Sophia is open at ${url}\nYour library is kept in ${dir}`); return show(); }
  }
  throw new Error(`Sophia did not start. ${fs.readFileSync(log, "utf8").trim() || `See ${log}`}`);
}

try {
  if (process.argv[2] === "stop") {
    const running = await health();
    if (running?.app === "sophia") await stop(running);
    console.log(running?.app === "sophia" ? "Sophia has stopped." : "Sophia was not running.");
  } else await open();
} catch (e) {
  console.error(e.message);
  // Started from the shortcut there is no terminal to read, so say it in a window.
  if (process.argv[2] === "--shortcut") {
    spawnSync("powershell.exe", ["-NoProfile", "-Command", "Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show($env:SOPHIA_MESSAGE, 'Sophia')"], { env: { ...process.env, SOPHIA_MESSAGE: e.message }, windowsHide: true });
  }
  process.exitCode = 1;
}
