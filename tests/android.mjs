// Uses the real app on an Android emulator or phone: install, touch, Back, reminders, restarts and the safe copy.
// It needs adb, and the test version from android/app/build/outputs/apk/debug. SHOTS=folder keeps pictures.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const APP = "io.github.heban7.sophia.test";
const APK = path.resolve(import.meta.dirname, "../android/app/build/outputs/apk/debug/app-debug.apk");
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1 << 26, timeout: 120_000 }).trim();
const sh = (command) => adb("shell", command);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = (key) => sh(`input keyevent ${key}`);
const picture = (name) => { if (shots) fs.writeFileSync(path.join(shots, `${name}.png`), execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 26 })); };
async function until(what, check, ms = 20_000) {
  for (const end = Date.now() + ms; ;) {
    const got = await check();
    if (got) return got;
    if (Date.now() > end) throw new Error(`Waited in vain for ${what}`);
    await wait(250);
  }
}

/** Runs a line of script in the app's page, over the debugging door that only the test version has open. */
let page;
async function js(expression) {
  const { result, exceptionDetails } = await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description ?? exceptionDetails.text}\n  in ${expression}`);
  return result.value;
}
async function connect() {
  const pid = await until("the app to start", () => { try { return sh(`pidof ${APP}`); } catch { return ""; } });
  await until("the page", () => sh("cat /proc/net/unix").includes(`webview_devtools_remote_${pid}`));
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
  const target = await until("a page to talk to", async () => (await fetch("http://127.0.0.1:9333/json/list").then((r) => r.json()).catch(() => [])).find((t) => t.type === "page"));
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = () => no(new Error("The page did not answer")); });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m.result);
    if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  page = (method, params) => new Promise((ok) => { waiting.set(++id, ok); socket.send(JSON.stringify({ id, method, params })); });
  await page("Runtime.enable", {});
  await until("the first heading", () => js("Boolean(document.querySelector('h1, [role=timer]'))"), 40_000);
}
const problems = [];
const open = async () => { sh(`am start -W -n ${APP}/io.github.heban7.sophia.MainActivity`); await connect(); };
const stop = () => sh(`am force-stop ${APP}`);
const inFront = () => /ResumedActivity.*/.exec(sh("dumpsys activity activities"))?.[0] ?? "";

/** The thing a reader would call by this name, on the sheet that is open or else on the page. */
const named = (name) => `(() => {
  const place = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
  return [...place.querySelectorAll("button, a, input, textarea, select, h1, h2")].find((e) => e.getClientRects().length
    && (e.getAttribute("aria-label") ?? e.closest("label")?.innerText ?? e.innerText).trim().startsWith(${JSON.stringify(name)}));
})()`;
const see = (name) => until(`“${name}”`, () => js(`Boolean(${named(name)})`));
/** A real finger on the glass, not a click made by script. */
async function touch(name) {
  await see(name);
  await js(`${named(name)}.scrollIntoView({ block: "center" })`);
  await wait(500);
  const [x, y] = await js(`(() => { const r = ${named(name)}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map((n) => Math.round(n * devicePixelRatio)); })()`);
  sh(`input tap ${x} ${y}`);
  await wait(400);
}

const steps = {
  async "opens, and stays clear of the status bar and the gesture bar"() {
    await open();
    await see("Good ");
    const it = await js(`(() => { const css = getComputedStyle(document.documentElement); return {
      web: Number(/Chrome\\/(\\d+)/.exec(navigator.userAgent)[1]), top: parseFloat(css.getPropertyValue("--safe-area-inset-top")), bottom: parseFloat(css.getPropertyValue("--safe-area-inset-bottom")),
      heading: document.querySelector("h1").getBoundingClientRect().top, bar: innerHeight - document.querySelector("nav.places a").getBoundingClientRect().bottom,
      wide: document.documentElement.scrollWidth > innerWidth, fonts: document.fonts.check("20px 'Alegreya Variable'") }; })()`);
    console.log("  ", JSON.stringify(it));
    assert.ok(it.top > 0 && it.heading >= it.top, "the heading is under the status bar");
    assert.ok(it.bar >= it.bottom, "the places are under the gesture bar");
    assert.ok(!it.wide, "the page is wider than the phone");
    picture("today");
  },
  async "goes back the way Android does"() {
    await touch("Library");
    await see("Library");
    picture("library");
    await touch("The Scout Mindset");
    await see("Start reading");
    press("BACK");
    await until("the library", () => js("location.pathname === '/library'"));
    await touch("Add books");
    await until("the sheet", () => js("Boolean(document.querySelector('dialog[open]'))"));
    press("BACK");
    await until("the sheet to close", () => js("!document.querySelector('dialog[open]')"));
    assert.equal(await js("location.pathname"), "/library");
    press("BACK");
    await until("Today", () => js("location.pathname === '/'"));
    press("BACK");
    await until("the phone's own screen", () => !inFront().includes(APP));
    await open();
  },
  async "keeps a thought, with the keyboard clear of what is being written"() {
    sh("settings put secure show_ime_with_hard_keyboard 1");
    await touch("Read, write or add");
    await touch("Keep a thought");
    await until("the sheet", () => js("document.querySelector('dialog[open] h2')?.innerText === 'Keep a thought'"));
    await js("document.querySelector('dialog[open] textarea').id = 'writing'");
    const [x, y] = await js("(() => { const r = document.querySelector('#writing').getBoundingClientRect(); return [r.x + 40, r.y + 20].map((n) => Math.round(n * devicePixelRatio)); })()");
    sh(`input tap ${x} ${y}`);
    await until("the keyboard", () => sh("dumpsys input_method").includes("mInputShown=true"));
    await wait(1200);
    sh("input text Kept%son%sthe%sphone");
    await until("the words", () => js("document.querySelector('#writing').value === 'Kept on the phone'"));
    const { bottom, seen } = await js("({ bottom: document.querySelector('#writing').getBoundingClientRect().bottom, seen: Math.min(innerHeight, visualViewport.height) })");
    picture("keyboard");
    assert.ok(bottom <= seen + 1, `the writing ends at ${bottom}, but only ${seen} can be seen`);
    await js("document.querySelector('dialog[open] button[type=submit], dialog[open] .btn.main').click()");
    await until("the sheet to close", () => js("!document.querySelector('dialog[open]')"));
  },
  async "reminds before a session"() {
    sh(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
    await touch("Settings");
    await touch("Reminders");
    await touch("Remind me");
    await until("the reminders to be set", () => sh("dumpsys alarm").split("\n").filter((l) => /RTC_WAKEUP/.test(l) && l.includes(APP)).length >= 5);
    picture("reminders");
    assert.ok(!sh(`dumpsys package ${APP}`).includes("SCHEDULE_EXACT_ALARM"), "the app asks for more than it needs");
    press("BACK");
    press("BACK");
    await until("Today", () => js("location.pathname === '/'"));
  },
  async "keeps the time running when Android closes the app"() {
    await touch("Open this book");
    await until("the reading room", () => js("Boolean(document.querySelector('[role=timer]'))"));
    await wait(600);
    picture("reading-room");
    press("HOME");
    await until("the safe copy", () => sh(`run-as ${APP} ls files`).includes("library-copy.db"));
    await wait(1000);
    stop();
    await open();
    await see("Back to the reading room");
  },
  async "leaves a copy where the reader can reach it"() {
    const files = sh("ls /sdcard/Documents/Sophia");
    assert.match(files, /^sophia-\d{4}-\d{2}-\d{2}\.db$/m);
    const head = sh(`run-as ${APP} head -c 15 files/library-copy.db`);
    assert.equal(head, "SQLite format 3");
  },
  async "brings the library back from the safe copy when the web storage is gone"() {
    press("HOME");
    await wait(1500);
    stop();
    sh(`run-as ${APP} rm -r app_webview`);
    await open();
    await see("Back to the reading room");
    await touch("Notebook");
    await touch("Ideas");
    await until("the thought", () => js("document.body.innerText.includes('Kept on the phone')"));
    picture("ideas");
  },
  async "hands a copy of the library to other apps"() {
    await touch("Today");
    await touch("Settings");
    await touch("Your data");
    await touch("Save a copy");
    await until("Android's share sheet", () => /Chooser|Resolver|intentresolver/i.test(inFront()));
    await wait(800);
    picture("share");
    press("BACK");
    await until("Sophia", () => inFront().includes(APP));
  },
  async "follows the phone into the night"() {
    const light = await js("getComputedStyle(document.body).backgroundColor");
    sh("cmd uimode night yes");
    await until("the night room", async () => (await js("getComputedStyle(document.body).backgroundColor")) !== light);
    await wait(500);
    picture("night");
    sh("cmd uimode night no");
  },
};

// GitHub shows lines like these beside the result, so a failure can be read without opening the whole log.
const mark = (kind, text) => { if (process.env.GITHUB_ACTIONS) console.log(`::${kind} title=Android::${String(text).replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A")}`); };
let step = "installs";
try {
  try { adb("uninstall", APP); } catch { /* It was not there. */ }
  adb("install", APK);
  for (const [name, run] of Object.entries(steps)) {
    step = name;
    const from = Date.now();
    await run();
    console.log(`ok      ${name}  ${((Date.now() - from) / 1000).toFixed(1)} s`);
  }
  step = "runs without errors";
  assert.deepEqual(problems, []);
  mark("notice", `All ${Object.keys(steps).length} steps passed on Android ${sh("getprop ro.build.version.release")}`);
  process.exit(0);
} catch (e) {
  try { picture("failed"); } catch { /* The phone itself may be gone. */ }
  const at = page ? await Promise.race([js("location.pathname + ' | ' + document.body.innerText.slice(0, 300)").catch(() => ""), wait(3000)]) : "";
  const text = `FAILED  ${step}\n${e.message}\npage: ${at ?? ""}\nin front: ${inFront()}\nproblems: ${problems.join("\n")}`;
  console.log(text);
  mark("error", text);
  process.exit(1);
}
