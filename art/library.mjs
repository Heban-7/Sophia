// Draws the bookcases of the tower on the home page: node art/library.mjs
// Four cases side by side, and a second picture that says how the spines bulge. Nothing here is a photograph.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const to = path.resolve(import.meta.dirname, "../app/public/hall");
const browser = await chromium.launch({ channel: "msedge" }), page = await browser.newPage();
const out = await page.evaluate(() => {
  const W = 512, H = 720, ROWS = 6, EDGE = 24, BOARD = 12, CASES = 4;
  let s = 20261224; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), pick = (l) => l[Math.floor(r() * l.length)];
  const shade = (hex, k) => `rgb(${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))).join()})`;
  // Old leather: mostly burgundy and brown, some forest green and navy, here and there honey-coloured vellum
  const LEATHER = ["#6e2119", "#7c2a1e", "#5b1a17", "#6b3a20", "#80492a", "#59311d", "#91602f", "#33452e", "#294036", "#28344a", "#43283f", "#6e2119", "#7a4526", "#a57f49"], LABEL = ["#2a120d", "#5a1512", "#1c2a22", "#1b2438"];
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
  const [map, g] = canvas(W * CASES, H), [relief, b] = canvas((W * CASES) / 2, H / 2); b.scale(0.5, 0.5);
  const wood = (x, y, w, h, along) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "#4d2b18"; g.fillRect(x, y, w, h); for (let i = 0; i < (along ? h : w) * 0.8; i++) { g.strokeStyle = r() > 0.5 ? `rgba(255,190,120,${0.03 + r() * 0.07})` : `rgba(12,4,0,${0.06 + r() * 0.16})`; g.lineWidth = 0.5 + r() * 1.4; g.beginPath(); if (along) { const q = y + r() * h; g.moveTo(x, q); g.bezierCurveTo(x + w / 3, q + (r() - 0.5) * 5, x + (w * 2) / 3, q + (r() - 0.5) * 5, x + w, q); } else { const q = x + r() * w; g.moveTo(q, y); g.bezierCurveTo(q + (r() - 0.5) * 6, y + h / 3, q + (r() - 0.5) * 6, y + (h * 2) / 3, q, y + h); } g.stroke(); } g.restore(); };
  for (let k = 0; k < CASES; k++) {
    const X = k * W, rh = (H - EDGE * 2) / ROWS;
    g.fillStyle = "#140a06"; g.fillRect(X, 0, W, H); b.fillStyle = "#000"; b.fillRect(X, 0, W, H);
    for (let j = 0; j < ROWS; j++) {
      const top = EDGE + j * rh, foot = top + rh - BOARD, tall = rh - BOARD, end = X + W - EDGE - 3;
      if (j === ROWS - 1 && k % 2) { // Rolls of papyrus, as in Alexandria
        const cells = 5, cw = (W - EDGE * 2) / cells;
        for (let i = 0; i < cells; i++) { const x0 = X + EDGE + i * cw, R = tall * 0.142; for (let q = 0; q < 2; q++) for (let n = 0; n < 3 - q; n++) { if (r() < 0.08) continue; const x = x0 + cw / 2 + (n - (2 - q) / 2) * R * 2.05, y = foot - R - q * R * 1.78, z = 0.78 + r() * 0.3, f = g.createRadialGradient(x - R * 0.3, y - R * 0.4, 1, x, y, R); f.addColorStop(0, shade("#ecd5a4", z)); f.addColorStop(0.7, shade("#c49f66", z)); f.addColorStop(1, shade("#5e3f20", z)); g.fillStyle = f; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.strokeStyle = "rgba(86,52,22,.75)"; g.lineWidth = 1.2; for (const e of [0.72, 0.46, 0.24]) { g.beginPath(); g.arc(x, y, R * e, 0.4, 6.1); g.stroke(); } if (r() < 0.25) { g.fillStyle = "#8a2a20"; g.fillRect(x - 2, y, 4, R * 1.2); }
          const u = b.createRadialGradient(x, y, 0, x, y, R); u.addColorStop(0, "#bbb"); u.addColorStop(0.8, "#999"); u.addColorStop(1, "#222"); b.fillStyle = u; b.beginPath(); b.arc(x, y, R, 0, 7); b.fill(); } if (i) { wood(x0 - 4, top, 8, tall, false); b.fillStyle = "#fff"; b.fillRect(x0 - 4, top, 8, tall); } }
      } else {
        let x = X + EDGE + 3, run = 0, c = LEATHER[0], wide = 14, high = 0.8, label = LABEL[0], bands = 4;
        while (x < end - 6) {
          // Books stand in sets, bound alike.
          if (run-- <= 0) { run = 2 + Math.floor(r() * r() * 11); c = pick(LEATHER); wide = 11 + r() * 15; high = 0.64 + r() * 0.24; label = pick(LABEL); bands = 3 + Math.floor(r() * 3); if (r() < 0.10) { x += 8 + r() * 14; continue; } }
          const w = Math.min(wide * (0.96 + r() * 0.08), end - x), h = tall * high * (0.985 + r() * 0.03), z = 0.88 + r() * 0.24; if (w < 7) break;
          const lean = run === 0 && r() < 0.35 ? 0.07 : 0; g.save(); g.translate(x, foot); g.rotate(lean);
          const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, shade(c, 0.30 * z)); f.addColorStop(0.22, shade(c, 0.95 * z)); f.addColorStop(0.42, shade(c, 1.28 * z)); f.addColorStop(0.62, shade(c, 0.98 * z)); f.addColorStop(1, shade(c, 0.26 * z)); g.fillStyle = f; g.fillRect(0, -h, w, h);
          const gold = g.createLinearGradient(0, 0, w, 0); gold.addColorStop(0, "rgba(110,72,24,.9)"); gold.addColorStop(0.42, "rgba(255,221,142,.98)"); gold.addColorStop(1, "rgba(100,64,20,.9)");
          // Raised bands with gold above and below, a label with its title, a small flower in some of the panels
          for (let i = 0; i <= bands; i++) { const y = -h * (0.05 + (0.9 * i) / bands); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, y + 1.6, w, 1.6); g.fillStyle = gold; g.fillRect(0.5, y - 1.2, w - 1, 1.3); if (w > 14) g.fillRect(0.5, y + 1.8, w - 1, 0.8); }
          if (w > 13) { const y0 = -h * (0.05 + 0.9 * ((bands - 1) / bands)) + 3.4 - (h * 0.9) / bands + 3, hh = (h * 0.9) / bands - 6; g.fillStyle = label; g.fillRect(1.5, y0, w - 3, hh); g.fillStyle = gold; const lines = Math.max(1, Math.floor(hh / 6)); for (let q = 0; q < Math.min(3, lines); q++) g.fillRect(3.5 + (q % 2) * 1.5, y0 + 3 + q * 4.4, w - 7 - (q % 2) * 3, 1.3); }
          if (w > 16) { g.fillStyle = "rgba(247,208,126,.8)"; for (let i = 0; i < bands - 2; i++) { const y = -h * (0.05 + (0.9 * (i + 0.5)) / bands); g.beginPath(); g.arc(w * 0.44, y, 1.7, 0, 7); g.fill(); g.fillRect(w * 0.44 - 3.4, y - 0.5, 6.8, 1); g.fillRect(w * 0.44 - 0.5, y - 3.4, 1, 6.8); } }
          g.restore();
          const u = b.createLinearGradient(x, 0, x + w, 0); u.addColorStop(0, "#1c1c1c"); u.addColorStop(0.3, "#a8a8a8"); u.addColorStop(0.7, "#a8a8a8"); u.addColorStop(1, "#1c1c1c"); b.fillStyle = u; b.fillRect(x, foot - h, w, h);
          x += w + 0.6 + lean * h * 0.9;
        }
      }
      // It is dark under each board, and the front edge of the board catches the light.
      const d = g.createLinearGradient(0, top, 0, top + tall * 0.7); d.addColorStop(0, "rgba(6,2,0,.92)"); d.addColorStop(0.4, "rgba(6,2,0,.40)"); d.addColorStop(1, "rgba(6,2,0,0)"); g.fillStyle = d; g.fillRect(X + EDGE, top, W - EDGE * 2, tall * 0.7);
      wood(X, foot, W, BOARD, true); g.fillStyle = "rgba(255,208,142,.40)"; g.fillRect(X, foot, W, 1.6); g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(X, foot + BOARD - 2.4, W, 2.4); b.fillStyle = "#fff"; b.fillRect(X, foot, W, BOARD);
    }
    for (const [x, y, w, h, a] of [[X, 0, EDGE, H, 0], [X + W - EDGE, 0, EDGE, H, 0], [X, 0, W, EDGE, 1], [X, H - EDGE, W, EDGE, 1]]) { wood(x, y, w, h, a); b.fillStyle = "#fff"; b.fillRect(x, y, w, h); }
    g.strokeStyle = "rgba(0,0,0,.65)"; g.lineWidth = 3; g.strokeRect(X + EDGE, EDGE, W - EDGE * 2, H - EDGE * 2); g.strokeStyle = "#c0903f"; g.lineWidth = 2.2; g.strokeRect(X + EDGE * 0.52, EDGE * 0.52, W - EDGE * 1.04, H - EDGE * 1.04);
  }
  return [map.toDataURL("image/webp", 0.84), relief.toDataURL("image/webp", 0.7)].map((x) => x.split(",")[1]);
});
for (const [i, name] of ["books", "books-relief"].entries()) { const bytes = Buffer.from(out[i], "base64"); fs.writeFileSync(path.join(to, `${name}.webp`), bytes); console.log(name, Math.round(bytes.length / 1000), "KB"); }
await browser.close();
