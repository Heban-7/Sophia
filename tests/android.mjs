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

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 1 << 26, timeout: 60_000 }).trim();
const sh = (command) => adb("shell", command);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const press = (key) => sh(`input keyevent ${key}`);
/** The Back button, pressed at the pace of a hand. */
const back = async () => { await wait(700); press("BACK"); await wait(300); };
const picture = (name) => { if (shots) fs.writeFileSync(path.join(shots, `${name}.png`), execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 26, timeout: 60_000 })); };
/** The colours in one row of the glass, left of the gesture handle, as the phone itself shows them. */
function colours(y) {
  const raw = execFileSync("adb", ["exec-out", "screencap"], { maxBuffer: 1 << 26, timeout: 60_000 }), w = raw.readUInt32LE(0), h = raw.readUInt32LE(4), head = raw.length - w * h * 4;
  return new Set(Array.from({ length: Math.round(w * 0.25) }, (_, x) => raw.readUInt32LE(head + ((y < 0 ? h + y : y) * w + Math.round(w * 0.04) + x) * 4)));
}
async function until(what, check, ms = 20_000) {
  for (const end = Date.now() + ms; ;) {
    let why = "";
    const got = await Promise.resolve().then(check).catch((e) => { why = `: ${e.message}`; });
    if (got) return got;
    if (Date.now() > end) throw new Error(`Waited in vain for ${what}${why}`);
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
/** Every page the app has alive, also one that nobody can see. */
const alive = async () => (await fetch("http://127.0.0.1:9333/json/list", { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => [])).filter((t) => t.type === "page");
/** Opens the debugging door of the app as it runs now. */
async function door() {
  const pid = await until("the app to start", () => { try { return sh(`pidof ${APP}`); } catch { return ""; } });
  await until("the page", () => sh("cat /proc/net/unix").includes(`webview_devtools_remote_${pid}`));
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
}
async function connect() {
  await door();
  const target = await until("a page to talk to", async () => (await alive())[0]);
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = () => no(new Error("The page did not answer")); setTimeout(() => no(new Error("The page took too long to answer")), 15_000); });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m.result);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "warning") warnings.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    // Capacitor tells the page about the bars a moment too early, and then again when the page is there.
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error" && !/Error injecting safe area/.test(m.params.args[0]?.value)) problems.push(m.params.args.map((a) => a.value ?? (a.preview ? JSON.stringify(a.preview.properties.map((p) => p.value)) : a.description)).join(" "));
  };
  page = (method, params) => new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error("The page stopped answering")), 10_000);
    waiting.set(++id, (r) => { clearTimeout(late); ok(r); });
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id, method, params }));
  });
  await page("Runtime.enable", {});
  await js("document.addEventListener('backbutton', () => { window.backs = (window.backs ?? 0) + 1; })");
  await until("the library to open", () => js("Boolean(document.querySelector('main[data-open], [role=timer]'))"), 60_000);
}
const problems = [], warnings = [];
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
  await tapOn(named(name));
  await wait(400);
}
/** A phone that is hard at work can drop a touch. Then a person taps again, and so does this, but it says so. */
async function touchUntil(name, what, check) {
  for (let taps = 1; ; taps++) {
    await touch(name);
    try { await until(what, check, taps < 3 ? 8_000 : 20_000); if (taps > 1) console.log(`        “${name}” needed ${taps} taps`); return; } catch (e) { if (taps === 3) throw e; }
  }
}
/** Opens a page by its name. */
const openPage = (name, path) => touchUntil(name, name, () => js(`location.pathname.startsWith(${JSON.stringify(path)})`));
async function tapOn(element) {
  const place = () => js(`(() => { const r = ${element}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map((n) => Math.round(n * devicePixelRatio)); })()`);
  // A sheet or the keyboard may still be moving. A finger waits for that, and so does this.
  let at = await place(), before;
  await until("things to stop moving", async () => { before = at; await wait(300); at = await place(); return String(at) === String(before); });
  sh(`input tap ${at[0]} ${at[1] + pageTop}`);
}
/**
 * Where the page starts on the glass. A newer web engine draws under the status bar and is told how tall it is.
 * An older one is told nothing, and Capacitor moves the whole page below the bar instead.
 */
let pageTop = 0;
function bars() {
  const all = sh("dumpsys window displays");
  const edges = (kind, frame) => [...all.matchAll(new RegExp(`type=${kind}[^\\n]*?frame=${frame}`, "g"))].map((m) => Number(m[1]));
  return { status: Math.max(...edges("statusBars", "\\[0,0\\]\\[\\d+,(\\d+)\\]")), gesture: Math.min(...edges("navigationBars", "\\[0,(\\d+)\\]").filter((y) => y > 200)) };
}

const steps = {
  async "opens, and stays clear of the status bar and the gesture bar"() {
    await open();
    await see("What does it mean");
    let it;
    // A phone that has just started may still be finding out how tall its own bars are.
    await until("the page to sit between the bars", async () => {
      it = { ...bars(), ...await js(`(() => {
        const css = getComputedStyle(document.documentElement), px = (n) => Math.round(n * devicePixelRatio);
        return {
          web: Number(/Chrome\\/(\\d+)/.exec(navigator.userAgent)[1]), inset: px(parseFloat(css.getPropertyValue("--safe-area-inset-top")) || 0), height: px(innerHeight),
          heading: px(document.querySelector(".front-bar p, h1").getBoundingClientRect().top), places: px(document.querySelector("nav.places a").getBoundingClientRect().bottom), wide: document.documentElement.scrollWidth > innerWidth,
        };
      })()`) };
      // The page ends where the gesture bar begins. That is more certain than the height of the status bar, which a phone may still be changing.
      pageTop = it.inset ? 0 : it.gesture - it.height;
      // What Android tells the page counts, even while it is still resizing its own bar.
      it.status = Math.max(it.status, it.inset);
      const heading = pageTop + it.heading;
      const wrong = heading < it.status ? "the heading is under the status bar" : heading > it.status + 90 ? "something is above the page"
        : pageTop + it.places > it.gesture + 3 ? "the places are under the gesture bar" : it.wide ? "the page is wider than the phone" : it.status < 60 ? "no status bar was found" : "";
      if (wrong) throw new Error(`${wrong} ${JSON.stringify(it)}`);
      return true;
    });
    console.log("  ", JSON.stringify({ ...it, pageTop }));
    picture("today");
    // Behind the gesture bar there is only the menu's own colour, however far the page is scrolled.
    assert.equal(colours(-12).size, 1, "the home page shows behind the gesture bar");
    await openPage("Today", "/today");
    await see("Good ");
    for (const y of [0, 170, 390]) {
      await js(`scrollTo(0, ${y})`);
      await wait(700);
      assert.equal(colours(-12).size, 1, `the page shows behind the gesture bar when it is scrolled by ${y}`);
    }
    await back();
    await until("home", () => js("location.pathname === '/'"));
  },
  async "opens with the home page, which moves by itself"() {
    await until("the tower", () => js("Boolean(document.querySelector('.front.hall canvas[data-drawn]'))"), 60_000);
    const part = () => js("[...document.querySelectorAll('.front-steps button')].findIndex((b) => b.ariaCurrent)");
    await until("the next part of the story", async () => (await part()) > 0, 60_000);
    await wait(1500);
    picture("home-hall");
    const under = await js("document.querySelector('.front .btn').getBoundingClientRect().bottom - document.querySelector('nav.places').getBoundingClientRect().top");
    assert.ok(under <= 0, `the button of the home page is ${Math.round(under)} px under the menu`);
    await touchUntil("Look up at the night sky", "the spiral", () => js("Boolean(document.querySelector('.front.sky canvas[data-drawn]'))"));
    await until("the first part again", async () => (await part()) === 0);
    await until("the next part of the story", async () => (await part()) > 0, 60_000);
    await wait(1500);
    picture("home-sky");
    await touchUntil("Go down to the library hall", "the hall again", () => js("document.documentElement.dataset.world === 'hall'"));
    assert.deepEqual(problems, []);
  },
  async "draws the hall, and the sky above it"() {
    await touchUntil("Begin the journey", "the fields", () => js("location.pathname === '/today'"));
    await until("the hall", () => js("Boolean(document.querySelector('.scene canvas[data-drawn]'))"), 60_000);
    await wait(2500);
    picture("hall");
    await touch("Next field");
    await see("What is happening inside me?");
    await touchUntil("Look up at the night sky", "the sky", () => js("document.documentElement.dataset.theme === 'sky'"));
    await wait(5000);
    picture("sky");
    await touchUntil("Go down to the library hall", "the hall again", () => js("document.documentElement.dataset.world === 'hall'"));
    await wait(1500);
    assert.deepEqual(problems, []);
    await back();
    await until("home", () => js("location.pathname === '/'"));
  },
  async "goes back the way Android does"() {
    await openPage("Library", "/library");
    await see("Library");
    picture("library");
    await openPage("The Scout Mindset", "/library/");
    await see("Start reading");
    await back();
    await until("the library", () => js("location.pathname === '/library'"));
    await touch("Read, write or add");
    await until("the sheet", () => js("Boolean(document.querySelector('dialog[open]'))"));
    await back();
    await until("the sheet to close", () => js("!document.querySelector('dialog[open]')"));
    assert.equal(await js("location.pathname"), "/library");
    await back();
    await until("home", () => js("location.pathname === '/'"));
    await back();
    await until("the phone's own screen", () => !inFront().includes(APP));
    // The icon among the other apps, and the picture the phone shows while the app starts from nothing.
    if (shots) {
      sh(`am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:${APP}`);
      await wait(7000);
      picture("about-the-app");
      press("HOME");
      await wait(800);
      const [w, h] = /(\d+)x(\d+)/.exec(sh("wm size")).slice(1).map(Number);
      sh(`input swipe ${w >> 1} ${Math.round(h * 0.55)} ${w >> 1} ${Math.round(h * 0.05)} 350`);
      await wait(2500);
      picture("apps");
      press("HOME");
      await wait(1000);
      stop();
      sh(`am start -n ${APP}/io.github.heban7.sophia.MainActivity`);
      for (const n of [1, 2, 3, 4, 5, 6]) picture(`opening-${n}`);
    }
    await open();
  },
  async "keeps a new book in a new category when the app is closed"() {
    await openPage("Library", "/library");
    const books = () => js("document.querySelectorAll('.bays a').length");
    await until("the shelves", async () => (await books()) > 10);
    const before = await books();
    await touchUntil("Add books", "the form", () => js("Boolean(document.querySelector('dialog[open]'))"));
    await touchUntil("By hand", "the form for a book", () => js("Boolean(document.querySelector('dialog[open] .ticks'))"));
    // What a finger does is tested elsewhere. Here the words are put in as the keyboard would, and the buttons are pressed.
    const write = (field, words) => js(`(() => { const e = ${named(field)}; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(words)}); e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await write("Title", "The Story of Art");
    await touchUntil("New category", "the field for its name", () => js(`Boolean(${named("Name of the new category")})`));
    // The keyboard comes up for it and moves everything. Whoever touches before that touches something else.
    await until("the keyboard", () => sh("dumpsys input_method").includes("mInputShown=true"), 12_000).catch(() => {});
    await wait(1200);
    await write("Name of the new category", "Art and Music");
    await touchUntil("Create", "the new category to be chosen", () => js("[...document.querySelectorAll('dialog .ticks label')].some((l) => l.innerText.trim() === 'Art and Music' && l.querySelector('input').checked)"));
    // The field for its name brought the keyboard up, and is gone now. The keyboard goes with it, but takes a moment.
    await until("the keyboard to go", () => !sh("dumpsys input_method").includes("mInputShown=true"));
    await wait(600);
    await touch("Add book");
    const there = () => js(`(() => { const e = document.querySelector("section[aria-label='Art and Music'] a"), r = e?.getBoundingClientRect(); return Boolean(r && e.innerText.includes("The Story of Art") && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.top < innerHeight); })()`);
    await until("the book on its shelf", there);
    await wait(500);
    picture("new-book");
    // Closed by force a moment later, as when all apps are swept away.
    stop();
    await open();
    await openPage("Library", "/library");
    await until("one more book than before", async () => (await books()) === before + 1);
    assert.ok(await js("Boolean(document.querySelector(\"section[aria-label='Art and Music'] a\"))"), "the new category lost its book");
    assert.deepEqual(problems, []);
    await back();
    await until("home", () => js("location.pathname === '/'"));
  },
  async "keeps a thought, with the keyboard clear of what is being written"() {
    sh("settings put secure show_ime_with_hard_keyboard 1");
    const full = await js("innerHeight");
    await touchUntil("Read, write or add", "what to do", () => js("Boolean(document.querySelector('dialog[open]'))"));
    await touch("Keep a thought");
    await until("the sheet", () => js("document.querySelector('dialog[open] h2')?.innerText === 'Keep a thought'"));
    await js("document.querySelector('dialog[open] textarea').id = 'writing'");
    // The keyboard comes by itself and pushes the sheet up. A finger waits until it knows where to press.
    await until("the keyboard to push the page up", () => js(`innerHeight < ${full} - 120`), 15_000).catch(() => {});
    await tapOn("document.querySelector('#writing')");
    await until("the keyboard", () => sh("dumpsys input_method").includes("mInputShown=true"));
    await wait(1200);
    assert.equal(await js("document.querySelector('#writing').value"), "", "something was typed before the words");
    sh("input text Kept%son%sthe%sphone");
    await until("the words", async () => {
      const there = await js("document.querySelector('#writing').value");
      if (there !== "Kept on the phone") throw new Error(`there is “${there}”, and the focus is on ${await js("document.activeElement?.outerHTML.slice(0, 80)")}`);
      return true;
    }, 60_000);
    const { bottom, seen } = await js("({ bottom: document.querySelector('#writing').getBoundingClientRect().bottom, seen: Math.min(innerHeight, visualViewport.height) })");
    picture("keyboard");
    assert.ok(bottom <= seen + 1, `the writing ends at ${bottom}, but only ${seen} can be seen`);
    await back();
    await until("the keyboard to go", () => !sh("dumpsys input_method").includes("mInputShown=true"));
    assert.equal(await js("document.querySelector('dialog[open] textarea')?.value"), "Kept on the phone", "Back took the words away with the keyboard");
    await touch("Keep it");
    await until("the sheet to close", () => js("!document.querySelector('dialog[open]')"));
  },
  async "reminds before a session"() {
    sh(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
    await openPage("Today", "/today");
    await openPage("Settings", "/settings");
    await openPage("Reminders", "/settings/reminders");
    await touch("Remind me");
    await until("the reminders to be set", () => sh("dumpsys alarm").split("\n").filter((l) => /RTC_WAKEUP/.test(l) && l.includes(APP)).length >= 5);
    picture("reminders");
    assert.ok(!sh(`dumpsys package ${APP}`).includes("SCHEDULE_EXACT_ALARM"), "the app asks for more than it needs");
    await back();
    await back();
    await until("Today", () => js("location.pathname === '/today'"));
  },
  async "keeps the time running when Android closes the app"() {
    await touch("Open this book");
    await until("the reading room", () => js("Boolean(document.querySelector('[role=timer]'))"));
    // Always a dark room, with the figure of the book's field in it.
    await until("the lights to go down", () => js("document.documentElement.dataset.theme === 'hall-night' && Boolean(document.querySelector('.room .scene canvas[data-drawn]'))"), 60_000);
    await wait(2500);
    picture("reading-room");
    const made = () => { try { return sh(`run-as ${APP} stat -c %y files/library-copy.db`); } catch { return ""; } };
    const before = made();
    press("HOME");
    await until("a new safe copy", () => made() && made() !== before, 40_000);
    stop();
    await open();
    await openPage("Today", "/today");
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
    await openPage("Today", "/today");
    await see("Back to the reading room");
    await openPage("Notebook", "/notebook");
    // One for each field, and one for the category that was made above.
    await until("the notebooks", () => js("document.querySelectorAll('.notebooks li').length === 12"));
    await wait(1500);
    picture("notebooks");
    await openPage("Ideas and quotes", "/ideas");
    await until("the thought", () => js("document.body.innerText.includes('Kept on the phone')"));
    picture("ideas");
  },
  async "hands a copy of the library to other apps"() {
    await openPage("Today", "/today");
    await openPage("Settings", "/settings");
    await openPage("Your data", "/settings/data");
    await touch("Save a copy");
    await until("Android's share sheet", () => /Chooser|Resolver|intentresolver/i.test(inFront()));
    await wait(800);
    picture("share");
    await back();
    await until("Sophia", () => inFront().includes(APP));
    // The test version writes down that the sheet was closed without sharing. The reader is told nothing, as it should be.
    await until("the end of sharing", () => problems.some((p) => p.includes("Share canceled")));
    problems.splice(problems.findIndex((p) => p.includes("Share canceled")), 1);
    assert.ok(!await js("Boolean(document.querySelector('.toast.problem, .toast[role=alert]'))"), "closing the share sheet looks like a failure");
  },
  /** Android may build the window again as the app starts. A page that was never shown must not live on, because it may hold the library. */
  async "opens at once when Android builds its window twice"() {
    const again = {
      "before it was shown": `am start -n ${APP}/io.github.heban7.sophia.TwiceActivity`,
      "just after it was shown": `am start -W -n ${APP}/io.github.heban7.sophia.MainActivity > /dev/null; settings put system font_scale 1.15`,
    };
    for (const [when, start] of Object.entries(again)) {
      stop();
      await wait(700);
      sh(start);
      const from = Date.now();
      await door();
      // The first page may be on its way out. What counts is what stays.
      let ids = "", since = Date.now();
      await until("the pages to stop changing", async () => { const now = (await alive()).map((t) => t.id).sort().join(" "); if (now !== ids) { ids = now; since = Date.now(); } return ids && Date.now() - since > 2500; });
      const pages = ids.split(" ").length;
      if (pages === 1) await connect();
      console.log(`        ${when}: ${pages} page${pages === 1 ? "" : "s"} alive${pages === 1 ? `, open after ${((Date.now() - from - 2500) / 1000).toFixed(0)} s at most` : ""}`);
      assert.equal(pages, 1, `a page that nobody can see lives on, built again ${when}`);
    }
    sh("settings put system font_scale 1.0");
    await wait(2500);
    await open();
  },
  /** The phone is taken off the network first: what counts is where Android is sent, not what is there. It only tells the site, and hides the rest. */
  async "opens the ways to reach the maker outside the app"() {
    await touchUntil("by Liul J.", "the maker", () => js("location.pathname === '/maker'"));
    await wait(2000);
    picture("maker");
    // Not every emulator has a mail app.
    const mail = !/No activity/i.test(sh("cmd package resolve-activity --brief -a android.intent.action.VIEW -d mailto:someone@example.org"));
    console.log(`        a mail app is ${mail ? "" : "not "}there`);
    sh("cmd connectivity airplane-mode enable");
    try {
      for (const [name, text] of [...(mail ? [["Email", "mailto:"]] : []), ["Telegram", "https://t.me/"], ["LinkedIn", "https://www.linkedin.com/"]]) {
        sh("logcat -c");
        await touch(name);
        await until(`${name} to open somewhere else`, () => !inFront().includes(APP));
        await wait(1200);
        assert.ok(sh("logcat -d -s ActivityTaskManager:I").split("\n").some((l) => l.includes("android.intent.action.VIEW") && l.includes(`dat=${text}`)), `Android was not asked to open ${text}`);
        sh(`am start -W -n ${APP}/io.github.heban7.sophia.MainActivity`);
        await until("Sophia in front again", () => inFront().includes(APP));
        assert.equal(await js("location.pathname"), "/maker", "the page of the maker is still there");
      }
    } finally { sh("cmd connectivity airplane-mode disable"); }
    await back();
    await until("home", () => js("location.pathname === '/'"));
  },
  /** What the page does then is tested in the browser. The phones here are too slow to move anything by themselves. */
  async "hears when the phone is hot, and when it has cooled down"() {
    const warm = () => js("document.documentElement.dataset.warm");
    await until("the phone to say how warm it is", async () => (await warm()) === "no");
    sh("cmd thermalservice override-status 3");
    await until("the page to hear that it is hot", async () => (await warm()) === "yes");
    sh("cmd thermalservice override-status 0");
    await until("the page to hear that it has cooled down", async () => (await warm()) === "no");
    sh("cmd thermalservice reset");
  },
  /** The coin of the opening lies over the page until the page has been painted. The page has to say so, or the coin would always stay for its whole limit. */
  async "shows the first page as soon as it is there"() {
    const times = [];
    for (let i = 0; i < 3; i++) {
      stop();
      await wait(1200);
      sh("logcat -c");
      sh(`am start -W -n ${APP}/io.github.heban7.sophia.MainActivity`);
      const after = (what) => until(what, () => Number(new RegExp(`${what} after (\\d+) ms`).exec(sh("logcat -d -s Sophia:I"))?.[1]));
      times.push(`${await after("The page had a picture")} and ${await after("The coin went")}`);
    }
    console.log(`        a picture and no coin after ${times.join(", ")} ms`);
    await connect();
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

const attempt = (f) => { try { return f(); } catch (e) { return `(${e.message.slice(0, 200)})`; } };
let step = "installs";
setTimeout(() => { console.log(`FAILED  ${step}\nThe whole test took more than twelve minutes`); process.exit(1); }, 720_000);
try {
  try { adb("uninstall", APP); } catch { /* It was not there. */ }
  adb("install", APK);
  // The emulator's own apps can be slow to start, and their messages would cover Sophia.
  sh("settings put global hide_error_dialogs 1");
  // Emulators for testing come with animations switched off. Most phones have them on.
  sh("settings put global animator_duration_scale 1");
  // A phone that was switched on a moment ago is still busy with itself.
  const load = () => Number(sh("cat /proc/loadavg").split(" ")[0]);
  await until("the phone to settle", () => load() < 6, 90_000).catch(() => {});
  console.log(`        the phone's load is ${load()}`);
  for (const [name, run] of Object.entries(steps)) {
    step = name;
    const from = Date.now();
    console.log(`        ${name}`);
    await run();
    console.log(`ok      ${name}  ${((Date.now() - from) / 1000).toFixed(1)} s`);
  }
  step = "runs without errors";
  assert.deepEqual(problems, []);
  console.log(`All ${Object.keys(steps).length} steps passed on Android ${sh("getprop ro.build.version.release")}`);
  process.exit(0);
} catch (e) {
  try { picture("failed"); } catch { /* The phone itself may be gone. */ }
  const at = page ? await Promise.race([js("location.pathname + ' | Back arrived ' + (window.backs ?? 0) + ' times | ' + (document.querySelector('dialog[open]') ? 'on a sheet: ' + document.querySelector('dialog[open]').innerText.slice(0, 200) + ' | ' : '') + document.body.innerText.slice(0, 300)").catch(() => ""), wait(3000)]) : "";
  const text = `FAILED  ${step}\n${e.message}\npage: ${at ?? ""}\nin front: ${attempt(inFront)}\nproblems: ${problems.join("\n")}\nwarnings: ${warnings.join("\n")}`;
  console.log(text);
  process.exit(1);
}
