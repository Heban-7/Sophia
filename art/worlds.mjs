// The still pictures of the home page: the first moment of each world, taken from the built app itself.
// (`home-spiral.webp` is the sky with all its lights, for phones that cannot draw the moving one.)
// After `npx vite build`: node art/worlds.mjs
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const site = http.createServer((req, res) => { const f = path.join(root, "www", decodeURIComponent(new URL(req.url, "http://x").pathname)), file = path.extname(f) && fs.existsSync(f) ? f : path.join(root, "www/index.html"); res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }); fs.createReadStream(file).pipe(res); });
await new Promise((ok) => site.listen(0, "127.0.0.1", ok));
const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist"] });
for (const [world, name] of [["hall", "home-tower"], ["sky", "home-sky"]]) {
  const page = await (await browser.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true })).newPage();
  await page.addInitScript((world) => localStorage.setItem("sophia-look", JSON.stringify({ world })), world);
  await page.goto(`http://127.0.0.1:${site.address().port}/today`);
  await page.locator("main[data-open]").waitFor();
  if (world === "sky") { await page.goto(`http://127.0.0.1:${site.address().port}/`); await page.getByRole("button", { name: "Look up at the night sky" }).click(); await page.waitForFunction(() => document.documentElement.dataset.world === "sky"); }
  await page.goto(`http://127.0.0.1:${site.address().port}/`);
  // Only the picture: no words, no menu, no shade over it.
  await page.addStyleTag({ content: ".front > :not(.front-view), .front-view > img, .places, .front-view::after, #first { display: none !important } .front-view canvas { transition: none !important }" });
  await page.locator(".front canvas[data-drawn]").waitFor();
  const png = await page.locator(".front-view").screenshot({ type: "png" });
  const blank = await browser.newPage();
  const webp = await blank.evaluate(async (b64) => { const b = Object.assign(new Image(), { src: `data:image/png;base64,${b64}` }); await b.decode(); const c = Object.assign(document.createElement("canvas"), { width: b.naturalWidth, height: b.naturalHeight }); c.getContext("2d").drawImage(b, 0, 0); return c.toDataURL("image/webp", 0.74).split(",")[1]; }, png.toString("base64"));
  fs.writeFileSync(path.join(root, "app/public/worlds", `${name}.webp`), Buffer.from(webp, "base64"));
  console.log(name, Math.round(webp.length * 0.75 / 1000), "KB");
}
await browser.close(); site.close();
