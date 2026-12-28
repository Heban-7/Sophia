// Uses the built app at the size of a phone, the way a reader would. Run it with: npm run test:browser
// Every journey starts with an empty library of its own, so they run side by side.
// Names after the command run only those journeys. SHOTS=folder keeps a picture of every page checked.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const axe = fs.readFileSync(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8");
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Hands out the built files the way the phone does: anything that is not a file is the app itself. */
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json" };
const site = http.createServer((req, res) => {
  const wanted = path.join(root, "www", decodeURIComponent(new URL(req.url, "http://x").pathname));
  const file = path.extname(wanted) && fs.existsSync(wanted) ? wanted : path.join(root, "www/index.html");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => site.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${site.address().port}`;

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-US", acceptDownloads: true };
async function either(open) {
  for (const channel of ["msedge", "chrome"]) {
    const it = await open(channel).catch(() => null);
    if (it) return it;
  }
  throw new Error("These tests need Microsoft Edge or Google Chrome.");
}
/** A phone that keeps its things in a folder, so it can be switched off and on again. */
const DRAW = ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]; // The hall and the sky are drawn even on a machine without a graphics chip.
const openPhone = (dir) => either((channel) => chromium.launchPersistentContext(dir, { channel, args: DRAW, ...PHONE }));

/**
 * Waits until every part of a browser that was ended by force is really gone. A phone ends an app and its storage together.
 * On a computer the parts die one after another, and a new browser that starts too early finds the storage of the old one locked.
 */
async function gone(dir) {
  const name = path.basename(dir);
  const left = () => {
    try {
      return process.platform === "win32"
        ? execFileSync("powershell", ["-NoProfile", "-Command", `@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' or Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${name}*' }).Count`]).toString().trim() !== "0"
        : execFileSync("ps", ["-eo", "args"]).toString().split("\n").some((l) => l.includes(name) && !l.startsWith("ps "));
    } catch { return false; }
  };
  for (let i = 0; i < 60 && left(); i++) await new Promise((r) => setTimeout(r, 500));
}

/** Asks the library directly, in the thread where it runs, so a journey can check what was really kept. */
async function ask(page, method, url, data) {
  // The words of the home page are there before the library is. The page says when it is open.
  await page.locator("main[data-open], [role=timer]").first().waitFor({ state: "attached" });
  return page.workers()[0].evaluate(async ({ method, url, body }) => {
    if (!self.asked) {
      self.asked = new Map();
      const send = self.postMessage.bind(self);
      self.postMessage = (m, t) => (self.asked.has(m.id) ? self.asked.get(m.id)(m) : send(m, t));
    }
    const id = `test${Math.random()}`;
    const answer = await new Promise((done) => { self.asked.set(id, done); self.onmessage({ data: { id, method, url, body } }); });
    self.asked.delete(id);
    return JSON.parse(new TextDecoder().decode(answer.body) || "null");
  }, { method, url, body: data && JSON.stringify(data) });
}

/** Taps a box or a switch, then waits to see it change, as a person would. */
async function tick(box, on) {
  await box.click();
  for (let i = 0; (await box.isChecked()) !== on; i++) { assert.ok(i < 40, "the tick never showed"); await box.page().waitForTimeout(50); }
}

const journeys = {
  async library({ page, go, api, sheet, toast, place }) {
    await go("/library");
    await page.getByRole("button", { name: "Add books" }).first().click();
    await sheet.getByRole("button", { name: "By hand" }).click();
    await sheet.getByLabel("Title").fill("Meditations");
    await sheet.getByLabel("Author").fill("Marcus Aurelius");
    await sheet.getByLabel("Pages").fill("254");
    await sheet.getByLabel("Philosophy & Meaning").check();
    await sheet.getByRole("button", { name: "Add book", exact: true }).click();
    // It stands on the shelf of its category, in view, and says so.
    await toast("Meditations is now in Philosophy & Meaning");
    assert.equal(await sheet.count(), 0);
    const onShelf = async (title, shelf) => {
      const book = page.locator(`section[aria-label="${shelf}"] a`, { hasText: title });
      await page.waitForFunction((e) => { const r = e.getBoundingClientRect(); return e.isConnected && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.top < innerHeight - 150; }, await book.elementHandle());
      return book;
    };
    await (await onShelf("Meditations", "Philosophy & Meaning")).click();
    await page.getByRole("heading", { level: 1, name: "Meditations" }).waitFor();

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await sheet.getByLabel("Subtitle").fill("Notes to himself");
    await sheet.getByRole("button", { name: "Indigo" }).click();
    await sheet.getByLabel("Add a topic").fill("stoicism, attention");
    await sheet.getByLabel("Add a topic").press("Enter");
    await sheet.getByRole("button", { name: "4 of 5" }).click();
    await sheet.getByLabel("Started on").fill(day(-3));
    await sheet.getByLabel("Finished on").fill(day(-9));
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await sheet.getByRole("alert").filter({ hasText: "before the start date" }).waitFor();
    await sheet.getByLabel("Started on").fill("");
    await sheet.getByLabel("Finished on").fill("");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await sheet.waitFor({ state: "detached" });
    await page.getByText("Notes to himself").waitFor();
    await page.getByText("stoicism").waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.ariaLabel), "Edit", "focus goes back to the button that opened the sheet");

    // A photo of the cover, far larger than it needs to be.
    const photo = await page.evaluate(async () => {
      const c = Object.assign(document.createElement("canvas"), { width: 3000, height: 4000 });
      const g = c.getContext("2d");
      for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7} 60% 50%)`; g.fillRect(Math.random() * 3000, Math.random() * 4000, 700, 500); }
      return c.toDataURL("image/png").split(",")[1];
    });
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await sheet.locator('input[type="file"]').setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
    await sheet.locator(".cover img").waitFor();
    await sheet.getByRole("button", { name: "Close" }).click();
    await sheet.waitFor({ state: "detached" });
    await page.waitForFunction(() => { const i = document.querySelector(".book-cover img"); return i?.complete && i.naturalWidth === 640; });

    await page.getByRole("button", { name: /Not started/ }).click();
    await page.getByLabel("Page", { exact: true }).fill("90");
    await page.getByLabel("Page", { exact: true }).press("Enter");
    await page.getByRole("button", { name: /^Page 90 of 254/ }).waitFor();
    await page.getByLabel("Status").selectOption({ label: "Finished" });
    await page.getByRole("button", { name: "Write a review" }).waitFor();
    assert.deepEqual((await api("/books")).filter((b) => b.title === "Meditations").map((b) => [b.status, b.rating, b.topics.length, b.cover_color]), [["finished", 4, 2, "#2E4A86"]]);

    await page.getByRole("button", { name: "More" }).click();
    await sheet.getByRole("button", { name: "Delete book" }).click();
    await page.getByRole("dialog", { name: "Delete Meditations?" }).getByRole("button", { name: "Delete book" }).click();
    await page.getByRole("heading", { level: 1, name: "Library" }).waitFor();
    await page.getByRole("button", { name: "Undo" }).click();
    await toast("Restored");
    await page.getByRole("link", { name: /^Meditations by Marcus Aurelius/ }).waitFor();

    await page.getByRole("button", { name: "Add books" }).first().click();
    await sheet.getByRole("button", { name: "Paste a list" }).click();
    await sheet.getByLabel("One book per line").fill("# Economics\nThe Worldly Philosophers by Robert Heilbroner\n- Capital - Karl Marx\n\n# Philosophy\nMeditations by Marcus Aurelius\nThe Republic by Plato");
    await sheet.getByText("3 new books").waitFor();
    await sheet.getByRole("button", { name: "Add 3 books" }).click();
    await toast("Added 3 books");
    await onShelf("The Worldly Philosophers", "Economics");
    await page.getByRole("heading", { name: "Economics", exact: true }).waitFor();

    await page.getByPlaceholder("Title, author, topic").fill("plato");
    await page.getByRole("link", { name: /^The Republic/ }).waitFor();
    assert.equal(await page.locator(".spine").count(), 1);
    await page.getByPlaceholder("Title, author, topic").fill("");
    await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Finished" }).click();
    await page.waitForFunction(() => document.querySelectorAll(".spine").length === 1);
    await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "All" }).click();

    // Your own order: with the arrows, and by naming the next book.
    const order = async () => (await api("/books")).sort((a, b) => a.position - b.position).map((b) => b.title);
    await page.getByRole("button", { name: "Arrange the library" }).click();
    for (const view of ["Covers", "Shelves", "List"]) {
      await sheet.getByRole("button", { name: view }).click();
      await sheet.locator('button[aria-pressed="true"]', { hasText: view }).waitFor();
      await page.locator("main a", { hasText: "The Republic" }).first().waitFor();
    }
    await sheet.getByLabel("Group by").selectOption({ label: "No grouping" });
    await sheet.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Move The Republic up" }).click();
    await page.waitForFunction(() => [...document.querySelectorAll(".rows strong")].at(-2)?.textContent === "The Republic");
    assert.equal((await order()).at(-2), "The Republic");
    await page.getByRole("link", { name: /^The Republic/ }).click();
    await page.getByRole("button", { name: "Read this next" }).click();
    await toast("It is first in line now");
    assert.equal((await order())[0], "The Republic");
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("heading", { level: 1, name: "Library" }).waitFor();
    await place("Plan");
    await page.getByRole("heading", { level: 1, name: "Plan" }).waitFor();
  },

  /** A book that has been added can always be found, whatever way it came and whether or not it has a category. */
  async adding({ page, go, api, sheet, toast }) {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.route("https://openlibrary.org/**", (r) => r.fulfill({ json: { docs: [{ title: "Behave", author_name: ["Robert M. Sapolsky"], first_publish_year: 2017, number_of_pages_median: 790 }] } }));
    const add = () => page.getByRole("button", { name: "Add books" }).first().click();
    const names = async () => (await api("/books")).map((b) => b.title);
    for (const world of ["hall", "sky"]) {
      await go("/library");
      await api("/settings", "PATCH", { world });
      await go("/library");
      const extra = world === "sky" ? " again" : "";
      if (world === "hall") {
        // Choosing a result is not adding it yet, and whoever closes the form then is told so.
        await add();
        await sheet.getByRole("searchbox").fill("behave sapolsky");
        await sheet.locator("form").getByRole("button", { name: "Search" }).click();
        await sheet.getByRole("button", { name: /^Behave/ }).click();
        await sheet.getByText("Almost done").waitFor();
        await sheet.getByRole("button", { name: "Close" }).click();
        await sheet.getByRole("heading", { name: "Behave is not in your library yet" }).waitFor();
        assert.ok(!(await names()).includes("Behave"));
        await sheet.getByRole("button", { name: "Go back to it" }).click();
        await sheet.getByLabel("Brain & Neuroscience").check();
        await sheet.getByRole("button", { name: "Add book", exact: true }).click();
        await toast("Behave is now in Brain & Neuroscience");
      }

      // Without a category it stands at the very top, where it can be given one.
      await add();
      await sheet.getByRole("button", { name: "By hand" }).click();
      await sheet.getByLabel("Title").fill(`The Republic${extra}`);
      await sheet.getByRole("button", { name: "Add book", exact: true }).click();
      await toast("It has no category yet");
      assert.equal(await page.locator(".bays section").first().getAttribute("aria-label"), "No category yet");
      await page.getByRole("button", { name: "Choose a category" }).click();
      await sheet.getByLabel(`The Republic${extra}`).selectOption({ label: "Philosophy & Meaning" });
      await sheet.getByText("Every book has its place.").waitFor();
      await sheet.getByRole("button", { name: "Done" }).click();
      await page.locator('section[aria-label="Philosophy & Meaning"] a', { hasText: `The Republic${extra}` }).waitFor();
      assert.equal(await page.locator('section[aria-label="No category yet"]').count(), 0);

      // A category can be made where it is needed.
      await add();
      await sheet.getByRole("button", { name: "By hand" }).click();
      await sheet.getByLabel("Title").fill(`The Story of Art${extra}`);
      await sheet.getByRole("button", { name: "New category" }).click();
      await sheet.getByLabel("Name of the new category").fill(`Art & Music${extra}`);
      await sheet.getByRole("button", { name: "Create" }).click();
      await sheet.getByRole("checkbox", { name: `Art & Music${extra}`, exact: true, checked: true }).waitFor({ state: "attached" });
      await sheet.getByRole("button", { name: "Add book", exact: true }).click();
      await toast(`is now in Art & Music${extra}`);

      // However many there are, none of them stands beside the screen.
      await add();
      await sheet.getByRole("button", { name: "Paste a list" }).click();
      await sheet.getByLabel("One book per line").fill(`# Brain & Neuroscience\n${Array.from({ length: 9 }, (_, i) => `Book ${i + 1} from the ${world}`).join("\n")}`);
      await sheet.getByRole("button", { name: "Add 9 books" }).click();
      await page.locator("main a", { hasText: `Book 9 from the ${world}` }).waitFor();
      assert.deepEqual(await page.locator(".bays a").evaluateAll((all) => all.filter((a) => { const r = a.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1; }).map((a) => a.textContent)), []);
      assert.equal(await page.locator(".bays a").count(), (await names()).length, "every book is on a shelf");
    }
    // They are still there when the app is opened again.
    const all = await names();
    await go("/library");
    await page.waitForFunction((n) => document.querySelectorAll(".bays a").length === n, all.length);
    await page.getByRole("button", { name: "New category" }).click();
    await sheet.getByLabel("Name").fill("Poetry");
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await page.locator(".waiting", { hasText: "Poetry" }).waitFor();
  },

  async reading({ page, go, api, sheet, saving }) {
    await go("/today");
    await page.getByRole("button", { name: "Open this book" }).click();
    await page.getByRole("timer").waitFor();
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByText("Paused.").waitFor();
    await page.reload();
    await page.getByText("Paused.").waitFor();
    await page.getByRole("button", { name: "Resume" }).click();
    await page.getByRole("button", { name: "Keep a thought" }).click();
    await sheet.getByPlaceholder("In your own words").fill("Wanting to be right is not wanting to know");
    await sheet.getByRole("button", { name: "Keep it" }).click();
    await page.getByText("Idea kept").waitFor();
    // After a minute without a touch the room goes dark and nothing is drawn. A touch brings the light back.
    await page.addInitScript(() => { const wait = window.setTimeout; window.setTimeout = (f, ms, ...a) => wait(f, ms === 60_000 && !window.slowly ? 1500 : ms, ...a); });
    await page.reload();
    const dark = page.getByRole("button", { name: /Bring back the light/ });
    await dark.waitFor();
    assert.equal(await page.locator(".room canvas").count(), 0, "the scene is still there in the dark");
    assert.deepEqual(await dark.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), [0, 0, 390, 844]);
    await dark.click();
    await dark.waitFor({ state: "detached" });
    await page.locator(".room .scene canvas[data-drawn]").waitFor();
    // Not while something is being written.
    await page.getByRole("button", { name: "Keep a thought" }).click();
    await page.waitForTimeout(2200);
    assert.equal(await dark.count(), 0, "it went dark over a sheet");
    // From here on a minute is a minute again.
    await page.evaluate(() => { window.slowly = true; });
    await sheet.getByRole("button", { name: "Close" }).click();
    // While the time runs, the lamp is the clock and the way back.
    await page.getByRole("button", { name: "Leave the room and keep the time running" }).click();
    await page.getByRole("link", { name: /Back to the reading room/ }).click();
    await page.getByRole("button", { name: "Finish reading" }).click();
    await sheet.getByLabel("Now on page").fill("31");
    await sheet.getByLabel("Minutes").fill("45");
    await sheet.getByRole("button", { name: "Save and write a note" }).click();

    await page.getByRole("textbox", { name: "Title" }).waitFor();
    assert.equal(await page.getByLabel("To page").inputValue(), "31");
    await page.getByRole("textbox", { name: "What did I read?" }).fill("Why the scout and the soldier see different maps.");
    await page.getByRole("textbox", { name: "Three important ideas, 1" }).fill("Reasoning is usually defence");
    await page.getByRole("textbox", { name: "One question I want to investigate" }).fill("Can defence be unlearned?");
    await page.getByRole("textbox", { name: "One sentence worth remembering" }).fill("Draw the map in pencil.");
    await page.getByText("Saved", { exact: true }).waitFor();
    const lifted = (await api("/ideas")).map((i) => i.text);
    for (const t of ["Reasoning is usually defence", "Can defence be unlearned?", "Draw the map in pencil."]) assert.ok(lifted.includes(t), `“${t}” is kept as an idea`);

    // The library stops taking changes, the reader keeps typing, and then the app is closed. The words are not lost.
    await saving(false);
    await page.getByRole("textbox", { name: "Why does it matter?" }).fill("Because I argue more than I look.");
    await page.getByText("Not saved yet").waitFor();
    await page.reload();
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
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("heading", { level: 1, name: "Notebook" }).waitFor();
    await page.waitForTimeout(400);
    assert.equal((await api("/notes")).length, 1);

    // Finishing the last page finishes the book, and a review follows.
    await go(`/library/${book.id}`);
    await page.getByRole("button", { name: "Log reading" }).click();
    await sheet.getByLabel("Now on page").fill("288");
    await sheet.getByLabel("Minutes").fill("200");
    await sheet.getByLabel("I finished this book").check();
    await sheet.getByRole("button", { name: "Save session" }).click();
    await page.getByRole("button", { name: "Write a review" }).click();
    await page.getByRole("group", { name: "Insight" }).getByRole("button", { name: "5 of 5" }).click();
    await page.getByRole("textbox", { name: "What is the fundamental message of this book?" }).fill("See first, argue later.");
    await page.getByText("Saved", { exact: true }).waitFor();
    await go(`/library/${book.id}`);
    await page.getByText("See first, argue later.").waitFor();
    await page.getByRole("group", { name: "Insight: 5 of 5" }).waitFor();
  },

  async plan({ page, go, api, sheet, toast }) {
    await go("/plan");
    await page.getByRole("button", { name: "Later week" }).click();
    await page.getByRole("heading", { name: "Next week" }).waitFor();
    const blocks = page.locator(".block");
    await blocks.nth(4).waitFor();
    assert.equal(await blocks.count(), 5, "the starting week has five sessions");
    await blocks.first().click();
    await sheet.getByRole("button", { name: "Skip this one" }).click();
    await toast("Skipped");
    await page.locator(".block.skipped").click();
    await sheet.getByRole("button", { name: "Put it back" }).click();
    await toast("Back to the usual time");
    await blocks.nth(1).click();
    await sheet.getByRole("button", { name: "Move or resize" }).click();
    await sheet.getByLabel("Starts at").fill("07:00");
    await sheet.getByLabel("Minutes").fill("30");
    await sheet.getByRole("button", { name: "Save this change" }).click();
    await page.getByRole("button", { name: /^Planned 7:00 to 7:30 AM/ }).waitFor();

    await page.getByRole("button", { name: "Add a one-off" }).click();
    await sheet.getByRole("button", { name: "Add session" }).click();
    await page.getByRole("button", { name: /^Planned 7:00 to 8:00 PM/ }).waitFor();

    await page.getByRole("button", { name: "Add a session" }).first().click();
    await sheet.getByRole("button", { name: "Tuesday" }).click();
    await sheet.getByRole("button", { name: "Thursday" }).click();
    await sheet.getByLabel("Starts at").fill("06:00");
    await sheet.getByLabel("Minutes").fill("25");
    await sheet.getByRole("button", { name: "Add 2 sessions" }).click();
    await page.getByRole("button", { name: "Edit Tuesday 6:00 AM" }).click();
    await sheet.getByLabel("Minutes").fill("40");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("6:00 to 6:40 AM").first().waitFor();
    await page.getByRole("button", { name: "Edit Thursday 6:00 AM" }).click();
    await sheet.getByRole("button", { name: "Remove" }).click();
    await toast("Removed from the schedule");

    await page.getByRole("button", { name: "New schedule" }).click();
    await sheet.getByLabel("Name").fill("Exam month");
    await sheet.getByLabel("From", { exact: true }).fill(day(20));
    await sheet.getByLabel("Until").fill(day(50));
    await sheet.getByRole("button", { name: "Add schedule" }).click();
    await page.getByRole("heading", { name: "Exam month" }).waitFor();

    await page.getByRole("button", { name: "New goal" }).click();
    await sheet.getByLabel("How many").fill("6");
    await sheet.getByRole("button", { name: "Save goal" }).click();
    await page.getByText("6 h a week").or(page.getByText("6 hours a week")).first().waitFor();

    await page.getByRole("button", { name: "Pause for a while" }).click();
    await sheet.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByText("Reading is paused until").waitFor();
    await page.getByRole("button", { name: "End the pause" }).click();
    await toast("Reading resumed");

    // The lamp opens from anywhere.
    await page.getByRole("button", { name: "Read, write or add" }).click();
    await sheet.getByRole("button", { name: "Log reading I did earlier" }).click();
    await sheet.getByLabel("Date").fill(day(-8));
    await sheet.getByLabel("Minutes").fill("50");
    await sheet.getByRole("button", { name: "Save session" }).click();
    await toast("Saved: 50 minutes");
    assert.equal((await api("/sessions")).length, 1);
    await page.getByRole("link", { name: "Progress" }).click();
    await page.getByRole("button", { name: "Show as a table" }).click();
    await page.getByRole("table").waitFor();
  },

  async ideas({ page, go, api, sheet, toast }) {
    await go("/ideas");
    await page.getByRole("button", { name: "Ask a question" }).click();
    await sheet.getByPlaceholder("What do you want to find out?").fill("Is attention a kind of love?");
    await sheet.getByRole("button", { name: "Keep it" }).click();
    await page.getByRole("link", { name: "Is attention a kind of love?" }).click();
    await page.getByRole("button", { name: "Exploring" }).click();
    await page.getByRole("button", { name: "Add to this question" }).click();
    await sheet.getByPlaceholder("Find a book, idea, question or note").fill("Weeks");
    await sheet.getByRole("button", { name: /Four Thousand Weeks/ }).click();
    await sheet.getByLabel("Why?").fill("Burkeman treats attention as care.");
    await sheet.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByText("Burkeman treats attention as care.").waitFor();
    await page.getByRole("button", { name: "Add to this question" }).click();
    await sheet.getByPlaceholder("Find a book, idea, question or note").fill("Love also lets go");
    await sheet.getByRole("button", { name: /New idea/ }).click();
    await sheet.getByLabel("How they connect").selectOption({ value: "challenges" });
    await sheet.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("heading", { name: "Disagrees" }).waitFor();
    await page.getByRole("button", { name: "Edit connection to Four Thousand Weeks" }).click();
    await sheet.getByRole("button", { name: "Remove connection" }).click();
    await toast("Connection removed");
    await page.getByLabel("What I think so far").fill("Close to it.");
    await page.getByText("Saved", { exact: true }).waitFor();

    // The map, with one finger and with two.
    await go("/ideas?view=map");
    const map = page.locator('.map svg[role="group"]');
    await page.getByRole("button", { name: "Idea: Love also lets go" }).tap();
    await page.locator(".map-side").getByRole("button", { name: "Is attention a kind of love?" }).click();
    await page.locator(".map-side .words-line", { hasText: "Is attention a kind of love?" }).waitFor();
    const wide = async () => Number((await map.getAttribute("viewBox")).split(" ")[2]);
    await page.evaluate(() => scrollTo(0, 0));
    const [before, box] = [await wide(), await map.boundingBox()];
    const touch = await page.context().newCDPSession(page);
    const y = Math.round(box.y + 40);
    const at = (a, b) => [{ x: a, y, id: 1 }, { x: b, y, id: 2 }];
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(170, 220) });
    for (const d of [20, 45, 70, 100]) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(170 - d, 220 + d) });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.ok((await wide()) < before * 0.6, "two fingers moving apart bring the map closer");
    assert.ok((await api("/graph")).edges.length >= 1);

    await page.getByRole("button", { name: "Search" }).click();
    await page.waitForFunction(() => document.activeElement?.matches('dialog input[type="search"]'));
    await sheet.getByRole("searchbox").fill("lets go");
    await sheet.getByRole("button", { name: /Love also lets go/ }).click();
    await page.getByRole("textbox", { name: "Idea" }).waitFor();
    await page.getByRole("button", { name: "More" }).click();
    await sheet.getByRole("button", { name: "Delete idea" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await toast("Restored");

    // A sheet can be pulled down. A small pull lets it come back.
    await page.getByRole("button", { name: "Search" }).click();
    await page.waitForTimeout(400);
    const grip = await page.locator(".grip h2").boundingBox();
    const pull = async (by) => {
      const from = { x: grip.x + 20, y: grip.y + 10, id: 1 };
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
      for (let i = 1; i <= 5; i++) { await page.waitForTimeout(30); await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...from, y: from.y + (by * i) / 5 }] }); }
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await pull(24);
    await page.waitForTimeout(300);
    assert.equal(await sheet.count(), 1, "a small pull does not close it");
    await pull(220);
    await sheet.waitFor({ state: "detached" });
  },

  async settings({ page, go, api, sheet, toast, dir }) {
    await go("/today");
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("link", { name: /^Appearance/ }).click();
    await page.getByLabel("Your name").fill("Reader");
    await page.getByLabel("Your name").press("Tab");
    await page.getByRole("button", { name: /^The night sky/ }).click();
    await page.locator('html[data-theme="sky"]').waitFor();
    await page.getByRole("button", { name: /^Simple/ }).click();
    await page.getByRole("button", { name: "Always night" }).click();
    await page.getByRole("button", { name: "Blue hour" }).click();
    await page.locator('html[data-theme="bluehour"]').waitFor();
    await page.getByRole("button", { name: "Literata" }).click();
    await page.getByRole("button", { name: "Indigo" }).click();
    await page.locator('html[data-face="literata"][data-ribbon="indigo"]').waitFor();
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("link", { name: /^Reminders/ }).click();
    await tick(page.getByRole("switch", { name: /^Remind me/ }), true);
    await page.getByLabel(/^When/).selectOption({ label: "15 minutes before" });
    assert.ok(await page.getByRole("switch", { name: /^Remind me/ }).isChecked());
    await page.waitForTimeout(200);
    assert.deepEqual((await api("/bootstrap")).settings.reminders, { on: true, before: 15 });
    await go("/settings/today");
    await tick(page.getByRole("checkbox", { name: "My shelf" }), false);
    await page.getByRole("button", { name: "Move Recent notes up" }).click();
    // The library answers in turn, so by now it has kept what came before. Loading a page at once would stop it halfway.
    assert.equal((await api("/bootstrap")).settings.home.find((h) => h.id === "shelf").on, false);
    await go("/today");
    await page.getByRole("heading", { name: /^Good .*, Reader/ }).waitFor();
    assert.equal(await page.locator(".shelf").count(), 0);

    await go("/settings/shelves");
    await page.getByRole("button", { name: "New category" }).click();
    await sheet.getByLabel("Name").fill("Poetry");
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Edit Poetry" }).click();
    await sheet.getByLabel("Name").fill("Poems");
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Move Poems up" }).click();
    await page.getByRole("button", { name: "Edit Poems" }).click();
    await sheet.getByRole("button", { name: "Delete category" }).click();
    await toast("Poems deleted");
    assert.equal((await api("/bootstrap")).categories.length, 11);

    await go("/settings/prompts");
    await page.getByLabel("Question", { exact: true }).first().fill("What happened in these pages?");
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await toast("Questions saved");
    await go("/notebook");
    await page.getByRole("button", { name: "New reading note" }).click();
    await page.getByRole("textbox", { name: "What happened in these pages?" }).fill("Something kept.");
    await page.getByText("Saved", { exact: true }).waitFor();

    // Both kinds of copy can be read back in.
    await go("/settings/data");
    const take = async (button) => {
      const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
      const saved = path.join(dir, file.suggestedFilename());
      await file.saveAs(saved);
      return saved;
    };
    const copies = [await take("Save a copy"), await take("Export everything")];
    assert.deepEqual(copies.map((c) => path.extname(c)), [".db", ".json"]);
    assert.match(fs.readFileSync(await take("Export sessions"), "utf8"), /minutes/i);
    assert.ok(fs.statSync(await take("Export notes")).size > 200);
    await page.getByRole("button", { name: "Back up now" }).click();
    await toast("Backed up");
    const before = await api("/books");
    for (const copy of copies) {
      await api(`/books/${(await api("/books"))[0].id}`, "DELETE");
      assert.equal((await api("/books")).length, before.length - 1);
      await page.locator('input[type="file"]').setInputFiles(copy);
      await sheet.getByRole("button", { name: "Import and replace" }).click();
      await toast("Your library was imported");
      await page.waitForFunction(() => !document.querySelector(".toast"));
      assert.equal((await api("/books")).length, before.length, path.basename(copy));
    }
    assert.equal((await api("/notes")).length, 1);
    await page.locator('input[type="file"]').setInputFiles({ name: "holiday.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a library") });
    await sheet.getByRole("button", { name: "Import and replace" }).click();
    await toast("not a Sophia library");
    assert.equal((await api("/books")).length, before.length, "a wrong file changes nothing");
    await page.getByRole("button", { name: /^Restore backup from/ }).last().click();
    await sheet.getByRole("button", { name: "Restore backup" }).click();
    await toast("Backup restored");
  },

  /** The home page says what this is, moves by itself, and one button leads in to the fields as they were. */
  async home({ page, go, api, place }) {
    // Every moment of the start: while the scene is not all there, the dark ground and its soft light are behind it, and it only ever comes up.
    await page.addInitScript(() => {
      window.start = [];
      const look = () => {
        const view = document.querySelector(".front-view"), canvas = view?.querySelector("canvas");
        if (view && start.length < 400) start.push([canvas ? Number(getComputedStyle(canvas).opacity) : 0, getComputedStyle(view, "::before").display, getComputedStyle(view).backgroundColor]);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await go("/");
    await page.getByRole("heading", { level: 1, name: "What does it mean to be human?" }).waitFor();
    await page.locator(".front.hall canvas[data-drawn]").waitFor();
    // It rises out of a soft light. There is never a still picture that has to be exchanged for the moving one.
    assert.equal(await page.locator(".front-view img").count(), 0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".front canvas")).opacity === "1");
    const start = await page.evaluate(() => window.start);
    assert.ok(start.length > 10);
    for (const [i, [opacity, glow, ground]] of start.entries()) {
      const before = start[Math.max(0, i - 1)][0];
      assert.ok(opacity >= before - 0.001, `the scene goes away again: ${before}, then ${opacity}`);
      assert.deepEqual([glow, ground], ["block", "rgb(26, 13, 18)"], `the light behind the scene is gone while it is at ${opacity}`);
    }
    // However fast the glass is, it gets no more pictures than slow movement needs.
    const drawing = () => page.evaluate(() => new Promise((done) => {
      let drawn = 0, turns = 0;
      const canvas = document.querySelector(".front canvas"), gl = canvas.getContext("webgl2"), clear = gl.clear.bind(gl), from = performance.now();
      gl.clear = (m) => { drawn++; clear(m); };
      const look = () => { turns++; if (performance.now() - from < 2000) requestAnimationFrame(look); else { gl.clear = clear; done({ drawn, turns }); } };
      look();
    }));
    const many = await drawing();
    assert.ok(many.drawn <= 150, `${many.drawn} pictures in two seconds, on a glass that turned ${many.turns} times`);
    // While the phone says that it is hot, nothing moves. It goes on when the phone has cooled down.
    const hot = (yes) => page.evaluate((y) => { document.documentElement.dataset.warm = y; }, yes);
    await hot("yes");
    await page.waitForTimeout(1500);
    const few = await drawing();
    assert.ok(few.drawn < many.drawn / 4, `it goes on moving on a hot phone: ${few.drawn} pictures in two seconds, before it was ${many.drawn}`);
    await hot("no");
    await page.getByRole("button", { name: "Part 1 of 5" }).click();
    const says = (t, timeout) => page.locator(".front-says", { hasText: t }).waitFor({ timeout });
    await says("The Human Foundation is a reading journey");
    // Nobody touches it, and it goes on to the next part.
    await says("It starts with Book Zero", 45_000);
    await page.getByRole("button", { name: "Part 5 of 5" }).click();
    await says("The goal: understand more deeply");
    const fits = () => page.waitForFunction(() => document.documentElement.scrollHeight === innerHeight && document.querySelector(".front .btn").getBoundingClientRect().bottom <= document.querySelector("nav.places").getBoundingClientRect().top);
    await fits();
    // Some phones put their bars in place only after the page has begun.
    await page.setViewportSize({ width: 390, height: 790 });
    await fits();
    await page.setViewportSize({ width: 390, height: 844 });
    await fits();
    await page.getByRole("button", { name: "Look up at the night sky" }).click();
    await page.locator(".front.sky canvas[data-drawn]").waitFor();
    await says("The Human Foundation is a reading journey");
    await page.getByRole("button", { name: "Go down to the library hall" }).click();
    await page.locator(".front.hall").waitFor();

    // The signature leads to the one who made it, and Back leads home again. So does the last row of the settings.
    assert.equal(await page.locator(".front-by").innerText(), "by Liul J.");
    await page.getByRole("link", { name: "by Liul J." }).click();
    await page.getByRole("heading", { level: 1, name: "Liul J. Teshome" }).waitFor();
    await page.waitForFunction(() => document.querySelector(".bust img").naturalWidth > 500);
    await page.getByText("Curious Explorer").waitFor();
    assert.deepEqual(await page.locator(".maker .menu a").evaluateAll((all) => all.map((a) => [a.querySelector("span .soft").textContent, a.href])), [
      ["liuljima1896@gmail.com", "mailto:liuljima1896@gmail.com"], ["@Engineer_Liul_J", "https://t.me/Engineer_Liul_J"], ["in/liul-j-teshome", "https://www.linkedin.com/in/liul-j-teshome"],
    ]);
    // What the reading plan is for, how it is built and how to walk it: closed at first, and opened with a touch.
    const text = page.getByText("being human, living with others");
    assert.equal(await text.isVisible(), false);
    for (const [name, words] of [["The Purpose", "being human, living with others"], ["The Structure", "ten views of one question"], ["The Spirit", "Curiosity matters more than finishing books"]]) {
      await page.locator(".idea summary", { hasText: name }).click();
      await page.getByText(words).waitFor();
    }
    await page.locator(".idea summary", { hasText: "The Purpose" }).click();
    await text.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Back" }).click();
    await page.locator(".front").waitFor();
    await page.getByRole("link", { name: "Settings" }).click();
    await page.getByRole("link", { name: /^The Maker/ }).click();
    await page.getByRole("heading", { level: 1, name: "Liul J. Teshome" }).waitFor();

    // Where the phone has animations switched off it goes on picture by picture.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await go("/");
    await says("It starts with Book Zero", 45_000);
    await page.emulateMedia({ reducedMotion: null });
    await go("/");

    // In to the fields, which begin with Book Zero and turn only when you turn them.
    await page.getByRole("link", { name: "Begin the journey" }).click();
    const zero = page.getByRole("heading", { level: 2, name: "Am I looking for the truth, or defending what I already believe?" });
    await zero.waitFor();
    await page.locator(".scene.journey canvas[data-drawn]").waitFor();
    await page.waitForTimeout(7000);
    assert.ok(await zero.isVisible(), "the fields stay where they are until they are touched");
    await page.getByRole("link", { name: "Home page" }).click();
    await page.locator(".front").waitFor();
    // Once there is something to go on with, the button says so. The menu works from here too.
    await api(`/books/${(await api("/books"))[0].id}`, "PATCH", { status: "reading" });
    await go("/");
    await page.getByRole("link", { name: "Continue the journey" }).waitFor();
    await place("Library");
    await page.getByRole("heading", { level: 1, name: "Library" }).waitFor();

    // Android keeps the app open in the background. After a while, coming back is opening it again. After a moment it is not.
    const away = (minutes) => page.evaluate((m) => {
      const real = Date.now, see = (hidden) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden }); document.dispatchEvent(new Event("visibilitychange")); };
      see(true); Date.now = () => real() + m * 60_000; see(false); Date.now = real; delete document.hidden;
    }, minutes);
    await away(3);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => location.pathname), "/library");
    await away(40);
    await page.locator(".front").waitFor();
  },

  /** A notebook for each field: what is written there stays there, until you move it. */
  async notebooks({ page, go, api, sheet }) {
    await go("/notebook");
    await page.getByRole("heading", { level: 1, name: "Notebook" }).waitFor();
    assert.equal(await page.locator(".notebooks li").count(), 11);
    await page.getByRole("link", { name: /^Psychology & Human Nature/ }).click();
    await page.getByRole("heading", { level: 1, name: "Psychology & Human Nature" }).waitFor();
    await page.getByRole("button", { name: "Write freely" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill("The rider explains");
    await page.getByRole("textbox", { name: "Note" }).fill("After the elephant has chosen.");
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("heading", { level: 1, name: "Psychology & Human Nature" }).waitFor();
    await page.getByRole("link", { name: /The rider explains/ }).waitFor();
    await page.getByRole("link", { name: "Questions", exact: true }).click();
    await page.getByRole("button", { name: "Ask a question" }).click();
    await sheet.getByPlaceholder("What do you want to find out?").fill("Who is the rider?");
    await sheet.getByRole("button", { name: "Keep it" }).click();
    await page.getByRole("link", { name: /Who is the rider/ }).waitFor();
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("link", { name: /^Psychology & Human Nature.*1 page, 1 thought/ }).waitFor();

    // A reading note takes the book you are reading in that field with it.
    const books = await api("/books"), { categories } = await api("/bootstrap"), happy = books.find((b) => b.title === "The Happiness Hypothesis");
    await api(`/books/${happy.id}`, "PATCH", { status: "reading" });
    await go(`/notebook/in/${categories[2].id}`);
    await page.getByRole("button", { name: "New reading note" }).click();
    await page.getByRole("textbox", { name: "What did I read?" }).fill("The divided self.");
    await page.getByText("Saved", { exact: true }).waitFor();
    const note = (await api("/notes")).find((n) => n.kind === "reading");
    assert.deepEqual([note.book_id, note.category_id], [happy.id, categories[2].id]);
    // Moved to another notebook, it is no longer in this one.
    await page.getByLabel("Notebook").selectOption({ label: "Philosophy & Meaning" });
    await page.waitForTimeout(1200);
    await go(`/journey/${categories[3].id}`);
    await page.getByRole("link", { name: /The divided self/ }).waitFor();
    await go(`/notebook/in/${categories[2].id}`);
    await page.getByRole("link", { name: /The rider explains/ }).waitFor();
    assert.equal(await page.getByRole("link", { name: /The divided self/ }).count(), 0);
  },

  /** The ten fields: turning among them, answering, travelling to the sky, and reading there. */
  async journey({ page, go, api, sheet }) {
    await go("/today");
    const question = (q) => page.getByRole("heading", { level: 2, name: q }).waitFor();
    await question("Am I looking for the truth, or defending what I already believe?");
    await page.locator(".scene canvas[data-drawn]").waitFor();
    await page.getByRole("button", { name: "Next field" }).click();
    await question("What is happening inside me?");
    // A finger across the hall turns it. One that moves up scrolls the page instead.
    const touch = await page.context().newCDPSession(page), box = await page.locator(".scene").boundingBox();
    const swipe = async (dx, dy) => {
      const from = { x: box.x + box.width / 2 - dx / 2, y: box.y + box.height / 2, id: 1 };
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
      for (let i = 1; i <= 6; i++) { await page.waitForTimeout(25); await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...from, x: from.x + (dx * i) / 6, y: from.y + (dy * i) / 6 }] }); }
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(-210, 6);
    await question("Why do I think, feel, and behave this way?");
    await swipe(0, -160);
    await page.waitForFunction(() => scrollY > 60);
    await question("Why do I think, feel, and behave this way?");
    await page.evaluate(() => scrollTo(0, 0));

    // Up to the sky. It is remembered.
    await page.getByRole("button", { name: "Look up at the night sky" }).click();
    await page.locator('html[data-world="sky"][data-theme="sky"]').waitFor();
    await page.reload();
    // A planet that has arrived glides. It must never go back and forth from one picture to the next, which looks like shaking.
    await page.locator(".scene canvas[data-drawn]").waitFor();
    await page.waitForTimeout(2500);
    const heights = await page.evaluate(() => new Promise((done) => {
      const canvas = document.querySelector(".scene canvas"), gl = canvas.getContext("webgl2"), clear = gl.clear.bind(gl), w = 120, h = Math.round((120 * canvas.height) / canvas.width), found = [];
      const small = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
      // Right after each picture has been drawn: the height at which its light has its middle.
      const look = () => {
        small.drawImage(canvas, 0, 0, w, h);
        const x = small.getImageData(0, 0, w, h).data; let light = 0, high = 0;
        for (let k = 0; k < x.length; k += 4) { const v = Math.max(0, x[k] + x[k + 1] + x[k + 2] - 120); light += v; high += v * Math.floor(k / 4 / w); }
        found.push((high / light) * (canvas.clientHeight / h));
      };
      gl.clear = (m) => { clear(m); queueMicrotask(look); };
      setTimeout(() => { gl.clear = clear; done(found); }, 2500);
    }));
    const steps = heights.slice(1).map((y, k) => y - heights[k]), back = steps.filter((d, k) => k && Math.sign(d) !== Math.sign(steps[k - 1]) && Math.min(Math.abs(d), Math.abs(steps[k - 1])) > 0.03).length;
    // On a machine that is too slow nothing moves by itself, and there are no pictures to compare.
    assert.ok(back <= 2, `the planet shakes: it turned back ${back} times in ${heights.length} pictures`);
    await page.locator('html[data-world="sky"]').waitFor();
    await page.getByRole("button", { name: "Go down to the library hall" }).click();
    await page.locator('html[data-world="hall"]').waitFor();

    await page.getByRole("link", { name: /^All 11 fields/ }).click();
    await page.getByRole("heading", { level: 1, name: "The Human Foundation" }).waitFor();
    await page.getByRole("link", { name: /How should I live/ }).click();
    await page.getByRole("heading", { level: 1, name: "How should I live?" }).waitFor();
    await page.getByRole("textbox", { name: /^My answer/ }).fill("Slowly, and on purpose.");
    await page.getByText("Saved", { exact: true }).waitFor();
    await page.getByText("0 of 2 books read, answered in your own words").waitFor();
    const { answers, categories } = await api("/bootstrap");
    assert.deepEqual(answers.map((a) => [a.field, a.text]), [[categories[3].id, "Slowly, and on purpose."]]);
    await page.getByRole("link", { name: /^Next, Human History/ }).click();
    await page.getByRole("heading", { level: 1, name: "Where did we come from?" }).waitFor();
    assert.equal(await page.getByRole("textbox", { name: /^My answer/ }).inputValue(), "", "each field has an answer of its own");

    // A session in the room of that field
    await page.getByRole("button", { name: "Read A Little History of the World" }).click();
    await page.getByRole("timer").waitFor();
    await page.getByText(/the more light falls on Aeneas leaving Troy/).waitFor();
    await page.locator(".room .scene canvas[data-drawn]").waitFor();
    await page.getByRole("button", { name: "Finish reading" }).click();
    await sheet.getByLabel("Now on page").fill("40");
    await sheet.getByLabel("Minutes").fill("30");
    await sheet.getByRole("button", { name: "Save session" }).click();
    await page.getByRole("heading", { level: 1, name: "A Little History of the World" }).waitFor();

    // A field of your own
    await go("/settings/shelves");
    await page.getByRole("button", { name: "New category" }).click();
    await sheet.getByLabel("Name").fill("Art");
    await sheet.getByLabel("Its question").fill("Why do we make things that are of no use?");
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Edit Art" }).waitFor();
    await go(`/journey/${(await api("/bootstrap")).categories.at(-1).id}`);
    await page.getByRole("heading", { level: 1, name: "Why do we make things that are of no use?" }).waitFor();
    await page.getByText("A place kept for something new.").waitFor();
    await page.locator(".scene canvas[data-drawn]").waitFor();
  },

  /** A phone that cannot draw the hall shows the words, and everything still works. */
  async "without-pictures"({ page, go }) {
    await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); }; });
    page.removeAllListeners("console"); // The drawing library says loudly that it cannot draw.
    await go("/");
    await page.waitForFunction(() => document.querySelector(".front.none .front-view img")?.naturalWidth > 100);
    await page.getByRole("link", { name: "Begin the journey" }).click();
    await page.waitForFunction(() => document.querySelector(".scene.none img")?.naturalWidth > 100);
    await page.getByRole("button", { name: "Next field" }).click();
    await page.getByRole("link", { name: "What is happening inside me?", exact: true }).click();
    await page.getByRole("heading", { level: 1, name: "What is happening inside me?" }).waitFor();
    await page.getByRole("button", { name: "Read The Brain" }).click();
    await page.getByRole("timer").waitFor();
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByText("Paused.").waitFor();
  },

  /** What matters most: it is all still there when the app comes back, however it went away. */
  async keeping({ page, go, dir, context, sheet, hear }) {
    await go("/library");
    await page.getByRole("button", { name: "Add books" }).first().click();
    await sheet.getByRole("button", { name: "By hand" }).click();
    await sheet.getByLabel("Title").fill("The Book of Disquiet");
    await sheet.getByRole("button", { name: "Add book", exact: true }).click();
    await page.locator('section[aria-label="No category yet"] a', { hasText: "The Book of Disquiet" }).waitFor();
    // Asks for the same library twice.
    const second = await context.newPage();
    await second.goto(`${base}/today`);
    await second.getByText("Still opening your library").waitFor();
    // It opens by itself when the first one goes, and the other way round.
    await page.goto(`${base}/icon-192.webp`);
    await second.getByRole("heading", { level: 1, name: /^Good / }).waitFor();
    await second.close();
    await go("/library");
    await page.getByRole("link", { name: /^The Book of Disquiet/ }).first().click();
    await page.getByRole("button", { name: "Start reading" }).click();
    await page.getByRole("timer").waitFor();
    // Not closed politely: the whole browser is ended at once, as a phone does when it runs short of memory.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Browser.crash").catch(() => {});
    await context.close().catch(() => {});
    await gone(dir);

    const again = await openPhone(path.join(dir, "profile"));
    // After a crash the browser may first have to put its own storage in order.
    again.setDefaultTimeout(45_000);
    try {
      // The browser may bring back the pages that were open.
      const [p, ...others] = again.pages();
      const tidy = (o) => void o.close().catch(() => {});
      others.forEach(tidy);
      hear(p);
      again.on("page", tidy);
      await p.goto(`${base}/today`);
      await p.getByRole("link", { name: /Back to the reading room/ }).waitFor();
      await p.getByRole("heading", { level: 2, name: "The Book of Disquiet" }).waitFor();
      assert.equal((await ask(p, "GET", "/books")).length, 17);
      const { settings } = await ask(p, "GET", "/bootstrap");
      assert.equal(settings.ribbon, "madder");
      // The day's backup lets the first pages go first.
      for (let i = 0; (await ask(p, "GET", "/backups")).length !== 1; i++) { assert.ok(i < 60, "no backup was made"); await p.waitForTimeout(250); }
      for (let i = 0; i < 4; i++) { await p.evaluate(() => location.reload()).catch(() => {}); await p.waitForTimeout(120 + i * 90); }
      await p.getByRole("heading", { level: 2, name: "The Book of Disquiet" }).waitFor();

      // Something else holds one of the library's files just as Sophia opens. Sophia must wait or say so, and never tidy the library away.
      await p.goto(`${base}/icon-192.webp`);
      await p.evaluate(() => new Promise((held) => {
        const code = `(async () => {
          const pool = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("library")).getDirectoryHandle(".opaque");
          for await (const [, file] of pool) { self.mine = await file.createSyncAccessHandle(); break; }
          postMessage("held");
        })()`;
        window.holder = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
        window.holder.onmessage = held;
      }));
      again.off("page", tidy);
      const late = await again.newPage();
      await late.goto(`${base}/today`);
      await late.getByText("Still opening your library").waitFor();
      await p.evaluate(() => window.holder.terminate());
      await late.getByRole("heading", { level: 2, name: "The Book of Disquiet" }).waitFor();
      assert.equal((await ask(late, "GET", "/books")).length, 17);
    } catch (e) {
      if (shots) for (const [i, p] of again.pages().entries()) await p.screenshot({ path: path.join(shots, `failed-keeping-${i}.png`) }).catch(() => {});
      throw e;
    } finally {
      // A browser that has stopped answering must not keep the result back.
      await Promise.race([again.close().catch(() => {}), new Promise((r) => setTimeout(r, 10_000))]);
    }
  },
};

async function pagesOf(api, world) {
  const [book] = await api("/books");
  const { categories } = await api("/bootstrap");
  const [question] = (await api("/ideas")).filter((i) => i.kind === "question");
  const send = (url, data) => api(url, "POST", data);
  await send("/sessions", { book_id: book.id, minutes: 70, from_page: 0, to_page: 60, date: day(-1), start_minute: 1050 });
  await send("/sessions", { book_id: book.id, minutes: 50, from_page: 60, to_page: 101, date: day(-6), start_minute: 1060 });
  const note = await send("/notes", { kind: "reading", book_id: book.id });
  await api(`/notes/${note.id}`, "PATCH", { answers: note.answers.map((a) => ({ ...a, values: a.values.map((_, i) => (i ? "" : `An answer to ${a.label.toLowerCase()}`)) })), topics: ["seeing"] });
  await send("/links", { from_type: "book", from_id: book.id, to_type: "idea", to_id: question.id, relation: "answers", why: "It is the first chapter." });
  await send("/timer", { book_id: book.id });
  await api(`/journey/${categories[0].id}/answer`, "PUT", { text: "I would rather know." });
  await api("/settings", "PATCH", { world, mode: "day", motion: false });
  return {
    home: "/", maker: "/maker", today: "/today", journey: "/journey", shelfmark: `/notebook/in/${categories[0].id}`, field: `/journey/${categories[0].id}`, library: "/library", book: `/library/${book.id}`, plan: "/plan", notebook: "/notebook", note: `/notebook/${note.id}`, questions: "/ideas", ideas: "/ideas?view=all", map: "/ideas?view=map",
    question: `/ideas/${question.id}`, progress: "/progress", settings: "/settings", look: "/settings/look", reminders: "/settings/reminders", layout: "/settings/today", shelves: "/settings/shelves", prompts: "/settings/prompts", data: "/settings/data",
    list: "/library?list", covers: "/library?covers", search: "/today?search", lamp: "/today?lamp", arrange: "/library?arrange", edit: `/library/${book.id}?edit`, add: "/library?add", session: `/library/${book.id}?log`, room: "/read", finish: "/read?finish",
  };
}
/** What to press to reach a page that has no address of its own. */
const OPEN = {
  search: (p) => p.getByRole("button", { name: "Search" }).click(), arrange: (p) => p.getByRole("button", { name: "Arrange the library" }).click(), edit: (p) => p.getByRole("button", { name: "Edit", exact: true }).click(),
  add: async (p) => { await p.getByRole("button", { name: "Add books" }).first().click(); await p.getByRole("dialog").getByRole("button", { name: "By hand" }).click(); }, session: (p) => p.getByRole("button", { name: "Log reading" }).click(), finish: (p) => p.getByRole("button", { name: "Finish reading" }).click(),
};
/** Opens every page in turn and reports what `check` finds, once for each problem. */
async function eachPage({ api, page, go }, check, world = "hall") {
  const found = new Map();
  await go("/plan");
  const pages = await pagesOf(api, world);
  for (const [name, url] of Object.entries(pages)) {
    if (name === "list" || name === "covers") await api("/settings", "PATCH", { library_view: name });
    if (name === "search") await api("/settings", "PATCH", { library_view: "shelves" });
    if (name === "lamp") { await api("/timer", "DELETE"); }
    if (name === "arrange") await api("/timer", "POST", { book_id: pages.book.split("/").at(-1) });
    await go(url);
    await page.locator("main[data-open] h1, [role=timer]").first().waitFor({ state: "attached" });
    if (name === "lamp") await page.getByRole("button", { name: "Read, write or add" }).click();
    await OPEN[name]?.(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(120);
    // The checker cannot see the light behind the words of the home page. It would take the dark ground far behind them for it, until the scene is there.
    if (await page.locator(".front").count()) await page.locator(".front-view :is(canvas, img)").first().waitFor({ state: "attached" });
    // Words that are still fading in are not what a reader reads.
    await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* One that never ends. */ } }));
    await page.evaluate(axe);
    await check(page, name, (what) => found.set(what, [...(found.get(what) ?? []), name]));
  }
  if (found.size) throw new Error(`${found.size} findings\n${[...found].map(([what, where]) => `  ${what}\n    on ${[...new Set(where)].join(", ")}`).join("\n")}`);
}
const problems = async (page, options) => {
  const { violations } = await page.evaluate((o) => window.axe.run(document.querySelector("dialog[open]") ?? document, { ...o, resultTypes: ["violations"] }), options);
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.replace(/ (?:href|style|transform|d|title)="[^"]*"/g, "").slice(0, 110)} ${v.id === "color-contrast" ? n.any[0]?.message.replace(/ \(.*/, "") : ""}`));
};
/** Things to press that are too small for a finger. Links inside a sentence are read rather than aimed at, so they do not count. */
const small = (page) => page.evaluate(() => [...document.querySelectorAll("button, select, input, summary, a")].flatMap((e) => {
  const scope = document.querySelector("dialog[open]");
  if (scope && !scope.contains(e)) return [];
  const box = (e.matches('input[type="file"], .ticks input, .check input, .switch input') ? e.closest("label") ?? e : e).getBoundingClientRect();
  if (!box.width || (e.tagName === "A" && getComputedStyle(e).display === "inline")) return [];
  return Math.min(box.width, box.height) < 38 ? [`${Math.round(box.width)} by ${Math.round(box.height)}: ${e.outerHTML.replace(/ style="[^"]*"/, "").slice(0, 90)}`] : [];
}));
/** Gives the page a status bar and a gesture bar, as a phone does, and finds what they would hide. */
const hidden = async (page) => {
  await page.evaluate(() => { for (const [side, room] of [["top", 48], ["bottom", 24]]) document.documentElement.style.setProperty(`--safe-area-inset-${side}`, `${room}px`); });
  await page.waitForTimeout(60);
  const found = await page.evaluate(() => {
    const scope = document.querySelector("dialog[open]") ?? document;
    scrollTo(0, 0);
    return [...scope.querySelectorAll("h1, h2, button, a, input, [role=timer]")].flatMap((e) => {
      const { top, bottom, width } = e.getBoundingClientRect();
      if (!width || e.closest(".visually-hidden") || e.matches(".visually-hidden")) return [];
      const what = `${e.tagName.toLowerCase()} “${(e.getAttribute("aria-label") ?? e.innerText).trim().slice(0, 40)}”`;
      return bottom > 0 && top < 48 ? [`under the status bar: ${what}`] : e.closest("nav.places") && bottom > innerHeight - 24 ? [`under the gesture bar: ${what}`] : [];
    });
  });
  await page.evaluate(() => document.documentElement.removeAttribute("style"));
  return found;
};
// Structure is checked at each size in the hall, and once more in the sky, where books are moons. Colours are checked in both worlds and in all six simple rooms.
for (const [size, width, height, world_] of [["phone", 390, 844], ["small", 344, 640], ["tablet", 820, 1180], ["sky", 360, 740, "sky"]]) {
  journeys[`pages-${size}`] = async (world) => {
    await world.page.setViewportSize({ width, height });
    await eachPage(world, async (page, name, add) => {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) add(`${over}px wider than the screen`);
      if (size !== "tablet") {
        // Names on the map are shortened to fit, so they cannot match the full name word for word.
        for (const p of await problems(page, { rules: { "color-contrast": { enabled: false }, "target-size": { enabled: name !== "map" }, "label-content-name-mismatch": { enabled: name !== "map" } } })) add(p);
        for (const s of await small(page)) add(`too small to press, ${s}`);
        if (size === "phone") for (const h of await hidden(page)) add(h);
      }
      if (shots) {
        await page.screenshot({ path: path.join(shots, `${size}-${name}.png`) });
        if (size === "phone" && !OPEN[name] && name !== "lamp" && name !== "room") {
          const all = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.setViewportSize({ width, height: Math.max(height, all) });
          await page.screenshot({ path: path.join(shots, `long-${name}.png`) });
          await page.setViewportSize({ width, height });
        }
      }
    }, world_);
  };
}
const NIGHT = ["lamplight", "bluehour", "ink", "hall-night", "sky"];
for (const [world_, ...rooms] of [["plain", "morning", "vellum"], ["plain", "plain", "lamplight"], ["plain", "bluehour", "ink"], ["hall", "hall-day", "hall-night"], ["sky", "sky"]]) {
  journeys[`colours-${rooms[0]}`] = (world) => eachPage(world, async (page, name, add) => {
    for (const room of rooms) {
      if ((name === "room" || name === "finish") && !NIGHT.includes(room)) continue; // Always a night room.
      await page.evaluate((r) => { document.documentElement.dataset.theme = r; }, room);
      for (const p of await problems(page, { runOnly: ["color-contrast"] })) add(`${room}, ${p}`);
      if (shots) await page.screenshot({ path: path.join(shots, `${room}-${name}.png`) });
    }
  }, world_);
}

const wanted = process.argv.slice(2);
const names = Object.keys(journeys).filter((n) => !wanted.length || wanted.some((w) => n.startsWith(w)));
let failed = 0;
const browser = await either((channel) => chromium.launch({ channel, args: DRAW }));
const run = async (name) => {
  const began = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sophia-browser-"));
  const context = name === "keeping" ? await openPhone(path.join(dir, "profile")) : await browser.newContext(PHONE);
  // Generous, because these check what happens and not how fast. A busy computer can be ten times slower.
  context.setDefaultTimeout(15_000);
  const errors = [], said = [];
  /** What the library says while it opens. It is only shown when a journey fails. */
  const hear = (p) => p.on("console", (m) => { if (/^Opening waits|did not open|^Asked again/.test(m.text())) said.push(`${((Date.now() - began) / 1000).toFixed(1)} s: ${m.text()}`); });
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    hear(p);
  };
  const page = context.pages()[0] ?? await context.newPage();
  watch(page);
  try {
    const api = (url, method = "GET", data) => ask(page, method, url, data);
    /** Makes the library refuse changes until the page is opened again, as a full phone would. */
    const saving = () => page.workers()[0].evaluate(() => {
      const real = self.onmessage;
      self.onmessage = (e) => (e.data.method === "PATCH" ? self.postMessage({ id: e.data.id, status: 500, type: "application/json", name: "", body: new TextEncoder().encode('{"error":"The phone is full."}').buffer }) : real(e));
    });
    const place = (n) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: n }).click();
    await journeys[name]({ page, context, dir, api, saving, place, hear, go: (u) => page.goto(base + u), sheet: page.getByRole("dialog"), toast: (t) => page.locator(".toast", { hasText: t }).first().waitFor() });
    assert.deepEqual(errors, [], "no errors in the console");
    console.log(`ok      ${name}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
  } catch (e) {
    failed++;
    const seen = await Promise.race([page.locator("body").innerText().catch(() => ""), new Promise((r) => setTimeout(r, 2000, ""))]);
    const text = `FAILED  ${name}\n${e.message}\n${/browser\.mjs:\d+/.exec(e.stack ?? "")?.[0] ?? ""}\non screen: ${seen.replace(/\s+/g, " ").slice(0, 160)}${errors.length ? `\nconsole: ${errors.join("\n")}` : ""}${said.length ? `\nthe library: ${said.join("\n")}` : ""}\n`;
    console.log(text);
    // GitHub shows a line like this beside the result.
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Journey ${name}::${text.replaceAll("%", "%25").replaceAll("\n", "%0A")}`);
    if (shots) await page.screenshot({ path: path.join(shots, `failed-${name}.png`) }).catch(() => {});
  } finally {
    await context.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  }
};
const queue = [...names];
const late = setTimeout(() => { console.log("Stopped after eight minutes"); process.exit(1); }, 480_000);
await Promise.all(Array.from({ length: Math.min(4, Math.max(2, os.availableParallelism() >> 1)) }, async () => { while (queue.length) await run(queue.shift()); }));
console.log(failed ? `${failed} of ${names.length} journeys failed` : `All ${names.length} journeys passed`);
clearTimeout(late);
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 2000))]);
process.exit(failed ? 1 : 0);
