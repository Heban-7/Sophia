// Uses Sophia in a real browser, the way a reader would. Run it with: npm run test:browser
// Every journey gets its own server and an empty folder, so they run side by side and never touch your library.
// Names after the command run only those journeys. SHOTS=folder keeps a picture of every page checked.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const axe = fs.readFileSync(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8");
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

async function openBrowser() {
  for (const channel of ["msedge", "chrome"]) {
    const b = await chromium.launch({ channel }).catch(() => null);
    if (b) return b;
  }
  throw new Error("These tests need Microsoft Edge or Google Chrome.");
}

function serve(dir, port) {
  return spawn(process.execPath, ["--import", "tsx", "server/main.ts"], { cwd: root, env: { ...process.env, SOPHIA_DATA: dir, SOPHIA_PORT: String(port) }, stdio: ["ignore", "ignore", "inherit"] });
}
async function up(base) {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("The server did not start.");
}
const stop = (p) => new Promise((done) => { p.once("exit", done); p.kill(); });

const journeys = {
  async library({ page, go, api, dialog, toast }) {
    await go("/library");
    await page.getByRole("button", { name: "Add books" }).first().click();
    await dialog.getByRole("button", { name: "By hand" }).click();
    await dialog.getByLabel("Title").fill("Meditations");
    await dialog.getByLabel("Author").fill("Marcus Aurelius");
    await dialog.getByLabel("Pages").fill("254");
    await dialog.getByLabel("Philosophy").check();
    await dialog.getByRole("button", { name: "Add book", exact: true }).click();
    await page.getByRole("heading", { level: 1, name: "Meditations" }).waitFor();
    assert.equal(await dialog.count(), 0);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await dialog.getByLabel("Subtitle").fill("Notes to himself");
    await dialog.getByRole("button", { name: "Indigo" }).click();
    await dialog.getByLabel("Add a topic").fill("stoicism, attention");
    await dialog.getByLabel("Add a topic").press("Enter");
    await dialog.getByRole("button", { name: "4 of 5" }).click();
    await dialog.getByLabel("Started on").fill(day(-3));
    await dialog.getByLabel("Finished on").fill(day(-9));
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await dialog.getByRole("alert").filter({ hasText: "before the start date" }).waitFor();
    await dialog.getByLabel("Started on").fill("");
    await dialog.getByLabel("Finished on").fill("");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await dialog.waitFor({ state: "detached" });
    await page.getByText("Notes to himself").waitFor();
    await page.getByText("stoicism").waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Edit", "focus goes back to the button that opened the dialog");

    await page.getByRole("button", { name: /Not started/ }).click();
    await page.getByLabel("Page", { exact: true }).fill("90");
    await page.getByLabel("Page", { exact: true }).press("Enter");
    await page.getByRole("button", { name: /^Page 90 of 254/ }).waitFor();
    await page.getByLabel("Status").selectOption({ label: "Finished" });
    await page.getByRole("button", { name: "Write a review" }).waitFor();
    assert.deepEqual((await api("/books")).filter((b) => b.title === "Meditations").map((b) => [b.status, b.rating, b.topics.length, b.cover_color]), [["finished", 4, 2, "#2E4A86"]]);

    await page.getByRole("button", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Delete book" }).click();
    await page.getByRole("heading", { level: 1, name: "Library" }).waitFor();
    await page.getByRole("button", { name: "Undo" }).click();
    await toast("Restored");
    await page.getByRole("link", { name: /^Meditations by Marcus Aurelius/ }).waitFor();

    await page.getByRole("button", { name: "Add books" }).first().click();
    await dialog.getByRole("button", { name: "Paste a list" }).click();
    await dialog.getByLabel("One book per line").fill("# Economics\nThe Worldly Philosophers by Robert Heilbroner\n- Capital - Karl Marx\n\n# Philosophy\nMeditations by Marcus Aurelius\nThe Republic by Plato");
    await dialog.getByText("3 new books").waitFor();
    await dialog.getByRole("button", { name: "Add 3 books" }).click();
    await toast("Added 3 books");
    await page.getByRole("heading", { name: "Economics" }).waitFor();

    await page.getByPlaceholder("Title, author, topic").fill("plato");
    await page.getByRole("link", { name: /^The Republic/ }).waitFor();
    assert.equal(await page.locator(".spine").count(), 1);
    await page.getByPlaceholder("Title, author, topic").fill("");
    for (const view of ["Covers", "List", "Shelves"]) {
      await page.getByRole("group", { name: "View" }).getByRole("button", { name: view }).click();
      await page.locator(`button[aria-pressed="true"]`, { hasText: view }).waitFor();
      await page.getByRole("link", { name: /The Republic/ }).first().waitFor();
    }
    // Your own order: with the arrows, by dragging a spine, and by naming the next book.
    const order = async () => (await api("/books")).sort((a, b) => a.position - b.position).map((b) => b.title);
    await page.getByLabel("Group by").selectOption({ label: "No grouping" });
    await page.getByRole("group", { name: "View" }).getByRole("button", { name: "List" }).click();
    await page.getByRole("button", { name: "Move The Republic up" }).click();
    await page.waitForFunction(() => [...document.querySelectorAll("tbody a")].at(-2)?.textContent.trim() === "The Republic");
    await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Shelves" }).click();
    await page.locator(".spine", { hasText: "Capital" }).first().dragTo(page.locator(".spine").first(), { targetPosition: { x: 4, y: 90 } });
    await page.waitForFunction(() => document.querySelector(".spine")?.textContent.includes("Capital"));
    await page.waitForTimeout(200);
    assert.deepEqual([(await order())[0], (await order()).at(-1)], ["Capital", "The Republic"]);
    await page.locator(".spine", { hasText: "The Republic" }).first().click();
    await page.getByRole("button", { name: "Read this next" }).click();
    await toast("It is first in line now");
    assert.equal((await order())[0], "The Republic");
    await go("/library");
    await page.getByLabel("Group by").selectOption({ label: "By author" });
    await page.getByRole("heading", { name: "Plato" }).waitFor();
  },

  async reading({ page, go, api, dialog, server }) {
    await go("/");
    await page.getByRole("button", { name: "Open this book" }).click();
    await page.getByRole("timer").waitFor();
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByText("Paused.").waitFor();
    await page.reload();
    await page.getByText("Paused.").waitFor();
    await page.getByRole("button", { name: "Resume" }).click();
    await page.getByRole("button", { name: "Keep a thought" }).click();
    await page.getByPlaceholder("In your own words").fill("Wanting to be right is not wanting to know");
    await page.getByRole("button", { name: "Keep it" }).click();
    await page.getByText("Idea kept").waitFor();
    await page.getByRole("link", { name: "Leave the room" }).click();
    await page.locator(".running").click();
    await page.getByRole("button", { name: "Finish reading" }).click();
    await dialog.getByLabel("Now on page").fill("31");
    await dialog.getByLabel("Minutes").fill("45");
    await dialog.getByRole("button", { name: "Save and write a note" }).click();

    await page.getByRole("textbox", { name: "Title" }).waitFor();
    assert.equal(await page.getByLabel("To page").inputValue(), "31");
    await page.getByRole("textbox", { name: "What did I read?" }).fill("Why the scout and the soldier see different maps.");
    await page.getByRole("textbox", { name: "Three important ideas, 1" }).fill("Reasoning is usually defence");
    await page.getByRole("textbox", { name: "One question I want to investigate" }).fill("Can defence be unlearned?");
    await page.getByRole("textbox", { name: "One sentence worth remembering" }).fill("Draw the map in pencil.");
    await page.getByText("Saved", { exact: true }).waitFor();
    const lifted = (await api("/ideas")).map((i) => i.text);
    for (const t of ["Reasoning is usually defence", "Can defence be unlearned?", "Draw the map in pencil."]) assert.ok(lifted.includes(t), `“${t}” is kept as an idea`);

    // Sophia stops, the reader keeps typing, and then closes the page. The words wait in the browser.
    await server.stop();
    await page.getByRole("textbox", { name: "Why does it matter?" }).fill("Because I argue more than I look.");
    await page.getByText("Not saved yet").waitFor();
    const at = page.url();
    await page.goto("about:blank");
    await server.start();
    await page.goto(at);
    await page.getByRole("textbox", { name: "Why does it matter?" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: "Why does it matter?" }).inputValue(), "Because I argue more than I look.");
    await page.getByText("Saved", { exact: true }).waitFor();
    const [note] = await api("/notes");
    assert.ok(JSON.stringify(note.answers).includes("Because I argue more than I look."));

    const book = (await api("/books"))[0];
    assert.deepEqual([book.status, book.current_page, book.minutes_read], ["reading", 31, 45]);
    assert.equal((await api("/bootstrap")).timer, null);

    // A note nobody wrote in leaves nothing behind.
    await go("/notebook");
    await page.getByRole("button", { name: "Write freely" }).click();
    await page.getByRole("textbox", { name: "Note" }).waitFor();
    await page.getByRole("link", { name: "Notebook" }).first().click();
    await page.getByRole("heading", { level: 1, name: "Notebook" }).waitFor();
    await page.waitForTimeout(400);
    assert.equal((await api("/notes")).length, 1);

    // Finishing the last page finishes the book, and a review follows.
    await go(`/library/${book.id}`);
    await page.getByRole("button", { name: "Log reading" }).click();
    await dialog.getByLabel("Now on page").fill("296");
    await dialog.getByLabel("Minutes").fill("200");
    await dialog.getByLabel("I finished this book").check();
    await dialog.getByRole("button", { name: "Save session" }).click();
    await page.getByRole("button", { name: "Write a review" }).click();
    await page.getByRole("group", { name: "Insight" }).getByRole("button", { name: "5 of 5" }).click();
    await page.getByRole("textbox", { name: "What is the fundamental message of this book?" }).fill("See first, argue later.");
    await page.getByText("Saved", { exact: true }).waitFor();
    await go(`/library/${book.id}`);
    await page.getByText("See first, argue later.").waitFor();
    await page.getByRole("group", { name: "Insight: 5 of 5" }).waitFor();
  },

  async plan({ page, go, api, dialog, toast }) {
    await go("/plan");
    await page.getByRole("button", { name: "Later" }).click();
    await page.getByRole("heading", { name: "Next week" }).waitFor();
    const blocks = page.locator(".block");
    await blocks.nth(4).waitFor();
    assert.equal(await blocks.count(), 5, "the starting week has five sessions");
    await blocks.first().click();
    await dialog.getByRole("button", { name: "Skip this one" }).click();
    await toast("Skipped");
    await page.locator(".block.skipped").click();
    await dialog.getByRole("button", { name: "Put it back" }).click();
    await toast("Back to the usual time");
    await blocks.nth(1).click();
    await dialog.getByRole("button", { name: "Move or resize" }).click();
    await dialog.getByLabel("Starts at").fill("07:00");
    await dialog.getByLabel("Minutes").fill("30");
    await dialog.getByRole("button", { name: "Save this change" }).click();
    await page.getByRole("button", { name: /^Planned 7:00 to 7:30 AM/ }).waitFor();

    await page.getByRole("button", { name: "Add a one-off" }).click();
    await dialog.getByRole("button", { name: "Add session" }).click();
    await page.getByRole("button", { name: /^Planned 7:00 to 8:00 PM/ }).waitFor();

    await page.getByRole("button", { name: "Add a session" }).first().click();
    await dialog.getByRole("button", { name: "Tuesday" }).click();
    await dialog.getByRole("button", { name: "Thursday" }).click();
    await dialog.getByLabel("Starts at").fill("06:00");
    await dialog.getByLabel("Minutes").fill("25");
    await dialog.getByRole("button", { name: "Add 2 sessions" }).click();
    await page.getByRole("button", { name: "Edit Tuesday 6:00 AM" }).click();
    await dialog.getByLabel("Minutes").fill("40");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("6:00 to 6:40 AM").first().waitFor();
    await page.getByRole("button", { name: "Edit Thursday 6:00 AM" }).click();
    await dialog.getByRole("button", { name: "Remove" }).click();
    await toast("Removed from the schedule");

    await page.getByRole("button", { name: "New schedule" }).click();
    await dialog.getByLabel("Name").fill("Exam month");
    await dialog.getByLabel("From", { exact: true }).fill(day(20));
    await dialog.getByLabel("Until").fill(day(50));
    await dialog.getByRole("button", { name: "Add schedule" }).click();
    await page.getByRole("heading", { name: "Exam month" }).waitFor();

    await page.getByRole("button", { name: "New goal" }).click();
    await dialog.getByLabel("How many").fill("6");
    await dialog.getByRole("button", { name: "Save goal" }).click();
    await page.getByText("6 h a week").or(page.getByText("6 hours a week")).first().waitFor();

    await page.getByRole("button", { name: "Pause for a while" }).click();
    await dialog.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByText("Reading is paused until").waitFor();
    await page.getByRole("button", { name: "End the pause today" }).click();
    await toast("Reading resumed");

    await page.getByRole("button", { name: "Log reading" }).click();
    await dialog.getByLabel("Date").fill(day(-8));
    await dialog.getByLabel("Minutes").fill("50");
    await dialog.getByRole("button", { name: "Save session" }).click();
    await toast("Saved: 50 minutes");
    assert.equal((await api("/sessions")).length, 1);
    await page.getByRole("link", { name: "Progress" }).click();
    await page.getByRole("button", { name: "Show as a table" }).click();
    await page.getByRole("table").waitFor();
  },

  async ideas({ page, go, api, dialog, toast }) {
    await go("/ideas");
    await page.getByRole("button", { name: "Ask a question" }).click();
    await dialog.getByPlaceholder("What do you want to find out?").fill("Is attention a kind of love?");
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await page.getByRole("link", { name: "Is attention a kind of love?" }).click();
    await page.getByRole("button", { name: "Exploring" }).click();
    await page.getByRole("button", { name: "Add to this question" }).click();
    await dialog.getByPlaceholder("Find a book, idea, question or note").fill("Stillness");
    await dialog.getByRole("button", { name: /Stillness Is the Key/ }).click();
    await dialog.getByLabel("Why?").fill("Holiday treats attention as care.");
    await dialog.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByText("Holiday treats attention as care.").waitFor();
    await page.getByRole("button", { name: "Add to this question" }).click();
    await dialog.getByPlaceholder("Find a book, idea, question or note").fill("Love also lets go");
    await dialog.getByRole("button", { name: /New idea/ }).click();
    await dialog.getByLabel("How they connect").selectOption({ value: "challenges" });
    await dialog.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("heading", { name: "Disagrees" }).waitFor();
    await page.getByRole("button", { name: "Edit connection to Stillness Is the Key" }).click();
    await dialog.getByRole("button", { name: "Remove connection" }).click();
    await toast("Connection removed");
    await page.getByLabel("What I think so far").fill("Close to it.");
    await page.getByText("Saved", { exact: true }).waitFor();

    await go("/ideas?view=map");
    await page.getByRole("button", { name: "Idea: Love also lets go" }).focus();
    await page.keyboard.press("Enter");
    await page.locator(".map-side").getByRole("button", { name: "Is attention a kind of love?" }).click();
    await page.locator(".map-side .words-line", { hasText: "Is attention a kind of love?" }).waitFor();
    assert.ok((await api("/graph")).edges.length >= 1);

    await page.keyboard.press("Control+k");
    await dialog.getByRole("combobox").fill("lets go");
    await dialog.getByRole("option", { name: /Love also lets go/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.getByRole("textbox", { name: "Idea" }).waitFor();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await toast("Restored");
  },

  async settings({ page, go, api, dialog, toast, dir }) {
    await go("/settings");
    await page.getByLabel("Your name").fill("Reader");
    await page.getByLabel("Your name").press("Tab");
    await page.getByRole("button", { name: "Always night" }).click();
    await page.getByRole("button", { name: "Blue hour" }).click();
    await page.locator('html[data-theme="bluehour"]').waitFor();
    await page.getByRole("button", { name: "Literata" }).click();
    await page.getByRole("button", { name: "Indigo" }).click();
    await page.locator('html[data-face="literata"][data-ribbon="indigo"]').waitFor();
    await go("/settings/home");
    await page.getByRole("checkbox", { name: "My shelf" }).uncheck();
    await page.getByRole("button", { name: "Move Recent notes up" }).click();
    await go("/");
    await page.getByText(/^Good .*, Reader/).waitFor();
    assert.equal(await page.locator(".shelf").count(), 0);

    await go("/settings/shelves");
    await page.getByRole("button", { name: "New category" }).click();
    await dialog.getByLabel("Name").fill("Poetry");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Edit Poetry" }).click();
    await dialog.getByLabel("Name").fill("Poems");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Move Poems up" }).click();
    await page.getByRole("button", { name: "Edit Poems" }).click();
    await dialog.getByRole("button", { name: "Delete category" }).click();
    await toast("Poems deleted");
    assert.equal((await api("/bootstrap")).categories.length, 10);

    await go("/settings/prompts");
    await page.getByLabel("Question", { exact: true }).first().fill("What happened in these pages?");
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await toast("Questions saved");
    await go("/notebook");
    await page.getByRole("button", { name: "New reading note" }).click();
    await page.getByRole("textbox", { name: "What happened in these pages?" }).fill("Something kept.");
    await page.getByText("Saved", { exact: true }).waitFor();

    await go("/settings/data");
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export everything" }).click()]);
    const saved = path.join(dir, "export.json");
    await file.saveAs(saved);
    await page.getByRole("button", { name: "Back up now" }).click();
    await toast("Backed up");
    const before = await api("/books");
    await fetch(`${page.url().split("/settings")[0]}/api/books/${before[0].id}`, { method: "DELETE" });
    assert.equal((await api("/books")).length, before.length - 1);
    await page.locator('input[type="file"]').setInputFiles(saved);
    await dialog.getByRole("button", { name: "Import and replace" }).click();
    await toast("Your library was imported");
    assert.equal((await api("/books")).length, before.length);
    assert.equal((await api("/notes")).length, 1);
    await page.getByRole("button", { name: /^Restore backup from/ }).last().click();
    await dialog.getByRole("button", { name: "Restore backup" }).click();
    await toast("Backup restored");
  },
};

async function pagesOf(api) {
  const [book] = await api("/books");
  const [question] = (await api("/ideas")).filter((i) => i.kind === "question");
  const send = (url, data) => api(url, "POST", data);
  await send("/sessions", { book_id: book.id, minutes: 70, from_page: 0, to_page: 60, date: day(-1), start_minute: 1050 });
  await send("/sessions", { book_id: book.id, minutes: 50, from_page: 60, to_page: 101, date: day(-6), start_minute: 1060 });
  const note = await send("/notes", { kind: "reading", book_id: book.id });
  await api(`/notes/${note.id}`, "PATCH", { answers: note.answers.map((a) => ({ ...a, values: a.values.map((_, i) => (i ? "" : `An answer to ${a.label.toLowerCase()}`)) })), topics: ["seeing"] });
  await send("/links", { from_type: "book", from_id: book.id, to_type: "idea", to_id: question.id, relation: "answers", why: "It is the first chapter." });
  await send("/timer", { book_id: book.id });
  await api("/settings", "PATCH", { mode: "day", motion: false });
  return { home: "/", library: "/library", book: `/library/${book.id}`, plan: "/plan", notebook: "/notebook", note: `/notebook/${note.id}`, ideas: "/ideas", everything: "/ideas?view=all", map: "/ideas?view=map", question: `/ideas/${question.id}`, progress: "/progress", look: "/settings", layout: "/settings/home", shelves: "/settings/shelves", prompts: "/settings/prompts", data: "/settings/data", room: "/read" };
}
/** Opens every page at one width, three at a time, and reports what `check` finds, once for each problem. */
async function eachPage({ api, context, base }, width, check) {
  const found = new Map();
  const queue = Object.entries(await pagesOf(api));
  await Promise.all([1, 2, 3].map(async () => {
    while (queue.length) {
      const [name, url] = queue.shift();
      const page = await context.newPage();
      await page.setViewportSize({ width, height: 860 });
      await page.goto(base + url);
      await page.locator("h1").first().waitFor({ state: "attached" });
      await page.waitForLoadState("networkidle");
      await page.evaluate(axe);
      await check(page, name, (what) => found.set(what, [...(found.get(what) ?? []), name]));
      await page.close();
    }
  }));
  if (found.size) throw new Error(`${found.size} findings\n${[...found].map(([what, where]) => `  ${what}\n    on ${[...new Set(where)].join(", ")}`).join("\n")}`);
}
const problems = async (page, options) => {
  const { violations } = await page.evaluate((o) => window.axe.run(document, { ...o, resultTypes: ["violations"] }), options);
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.replace(/ (?:href|style|transform|d|title)="[^"]*"/g, "").slice(0, 110)} ${v.id === "color-contrast" ? n.any[0]?.message.replace(/ \(.*/, "") : ""}`));
};
// The layout is the same in every room, so its structure is checked once, at two widths, and the colours in all six rooms.
for (const [size, width] of [["desk", 1280], ["phone", 390]]) {
  journeys[`pages-${size}`] = (world) => eachPage(world, width, async (page, name, add) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) add(`${over}px wider than the window`);
    // Names on the map are shortened to fit, so they cannot match the full name word for word.
    for (const p of await problems(page, { rules: { "color-contrast": { enabled: false }, "label-content-name-mismatch": { enabled: name !== "map" } } })) add(p);
    if (shots) await page.screenshot({ path: path.join(shots, `${size}-${name}.png`), fullPage: true });
  });
}
const ROOMS = ["morning", "vellum", "plain", "lamplight", "bluehour", "ink"];
for (const rooms of [ROOMS.slice(0, 3), ROOMS.slice(3)]) {
  journeys[`colours-${rooms[0]}`] = (world) => eachPage(world, 1280, async (page, name, add) => {
    for (const room of rooms) {
      if (name === "room" && ROOMS.indexOf(room) < 3) continue; // Always a night room.
      await page.evaluate((r) => document.querySelectorAll(":root, .room").forEach((e) => (e.dataset.theme = r)), room);
      for (const p of await problems(page, { runOnly: ["color-contrast"] })) add(`${room}, ${p}`);
      if (shots) await page.screenshot({ path: path.join(shots, `${room}-${name}.png`), fullPage: true });
    }
  });
}

const wanted = process.argv.slice(2);
const names = Object.keys(journeys).filter((n) => !wanted.length || wanted.some((w) => n.startsWith(w)));
const browser = await openBrowser();
let failed = 0;
const run = async (name, port) => {
  const began = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sophia-browser-"));
  const base = `http://127.0.0.1:${port}`;
  let child = serve(dir, port);
  let down = false;
  const server = { stop: () => { down = true; return stop(child); }, start: async () => { child = serve(dir, port); await up(base); down = false; } };
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
  context.setDefaultTimeout(6000);
  const errors = [];
  context.on("page", (p) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error" && !down && !/400 \(Bad Request\)|ERR_CONNECTION/.test(m.text())) errors.push(m.text()); });
  });
  const page = await context.newPage();
  try {
    await up(base);
    const api = async (url, method = "GET", data) => (await fetch(`${base}/api${url}`, { method, headers: { "Content-Type": "application/json" }, body: data && JSON.stringify(data) })).json();
    await journeys[name]({ page, context, base, dir, server, api, go: (u) => page.goto(base + u), dialog: page.getByRole("dialog"), toast: (t) => page.locator(".toast", { hasText: t }).first().waitFor() });
    assert.deepEqual(errors, [], "no errors in the console");
    console.log(`ok      ${name}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
  } catch (e) {
    failed++;
    console.log(`FAILED  ${name}\n${e.message}\n${/browser\.mjs:\d+/.exec(e.stack ?? "")?.[0] ?? ""}${errors.length ? `\nconsole: ${errors.join("\n")}` : ""}\n`);
    if (shots) await page.screenshot({ path: path.join(shots, `failed-${name}.png`) }).catch(() => {});
  } finally {
    await context.close();
    await stop(child);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const queue = names.map((n, i) => [n, 4810 + i]);
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await run(...queue.shift()); }));
console.log(failed ? `${failed} of ${names.length} journeys failed` : `All ${names.length} journeys passed`);
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
process.exit(failed ? 1 : 0);
