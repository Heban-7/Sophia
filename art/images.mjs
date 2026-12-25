// Prepares the reader's own pictures for the phone: node art/images.mjs [name...]
// `images/statues` and `images/sky` hold the originals, on black. They stay on the computer; the app gets small copies.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, ".."), from = path.join(root, "images"), to = path.join(root, "app/public");
/** The number in front of a picture's name is its field. */
const STATUES = ["owl", "apollo", "janus", "philosopher", "caesar", "armillary", "veiled", "shepherd", "mercury", "pair", "torso"];
const SKY = ["uranus", "sun", "moon", "saturn", "earth", "jupiter", "neptune", "star", "mercury", "venus", "mars"];
const jobs = [];
for (const f of fs.readdirSync(path.join(from, "statues"))) if (/^\d+/.test(f)) jobs.push({ kind: "statue", name: STATUES[parseInt(f)], file: path.join(from, "statues", f) });
for (const f of fs.readdirSync(path.join(from, "sky"))) jobs.push(/^\d+/.test(f) ? { kind: "body", name: SKY[parseInt(f)], file: path.join(from, "sky", f) } : /zodiac/i.test(f) ? { kind: "wheel", name: "zodiac", file: path.join(from, "sky", f) } : { kind: "back", name: "nebula", file: path.join(from, "sky", f) });

// The bust of the maker, for their own page. It is never lit by a moving lamp, so it needs no relief and no small copy.
if (fs.existsSync(path.join(from, "maker.png"))) jobs.push({ kind: "statue", name: "maker", file: path.join(from, "maker.png"), alone: true });

const site = http.createServer((q, r) => { const j = jobs[Number(q.url.slice(2))]; if (!j) { r.setHeader("content-type", "text/html"); return r.end("<!doctype html>"); } r.setHeader("content-type", "image/png"); fs.createReadStream(j.file).pipe(r); });
await new Promise((ok) => site.listen(0, "127.0.0.1", ok));
const browser = await chromium.launch({ channel: "msedge" }), page = await browser.newPage();
page.on("console", (m) => console.log("  ", m.text()));
await page.goto(`http://127.0.0.1:${site.address().port}/`);
await page.addScriptTag({ path: path.join(import.meta.dirname, "cutout.js") });
const only = process.argv.slice(2), found = {};
for (const dir of ["hall", "sky"]) fs.mkdirSync(path.join(to, dir), { recursive: true });
for (const [i, j] of jobs.entries()) {
  if (only.length && !only.includes(j.name) && !only.includes(j.kind)) continue;
  const out = await page.evaluate((a) => window.prepare(...a), [`/i${i}`, j.kind, j.name === "apollo" ? [0.513, 0.148, 0.075] : null]);
  if (j.alone) delete out.files["-relief"];
  for (const [end, bytes] of Object.entries(out.files)) fs.writeFileSync(path.join(to, j.kind === "statue" ? "hall" : "sky", `${j.name}${end}.webp`), Buffer.from(bytes, "base64"));
  found[j.name] = out.about;
  console.log(j.name.padEnd(12), JSON.stringify(out.about), Object.entries(out.files).map(([e, b]) => `${e || "picture"} ${Math.round(b.length * 0.75 / 1000)} KB`).join(", "));
}
// Small copies for the covers of the notebooks
for (const j of jobs) if (!j.alone && (j.kind === "statue" || j.kind === "body")) {
  const at = path.join(to, j.kind === "statue" ? "hall" : "sky", j.name), full = fs.readFileSync(`${at}.webp`).toString("base64");
  const small = await page.evaluate(async (b64) => {
    const i = new Image(); i.src = `data:image/webp;base64,${b64}`; await i.decode();
    const c = document.createElement("canvas"); c.height = 320; c.width = Math.round((i.width / i.height) * 320); const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/webp", 0.8).split(",")[1];
  }, full);
  fs.writeFileSync(`${at}-small.webp`, Buffer.from(small, "base64"));
}
await browser.close(); site.close();
