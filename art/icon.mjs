// The icon, "The Lamp in the Mind", for the home screen, for icons in one colour and for the opening: node art/icon.mjs
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, ".."), res = path.join(root, "android/app/src/main/res");
const statue = `data:image/webp;base64,${fs.readFileSync(path.join(root, "app/public/hall/apollo.webp")).toString("base64")}`;

// Everything is drawn on a square of 512. Android shows that much of an icon and keeps half as much again around it, so that it can cut any shape and move the layers.
const WHOLE = "-128 -128 768 768", SEEN = "0 0 512 512";
const defs = `<defs>
  <radialGradient id="wine" gradientUnits="userSpaceOnUse" cx="256" cy="184" r="410"><stop offset="0" stop-color="#8e2b45"/><stop offset=".55" stop-color="#5a162a"/><stop offset="1" stop-color="#2a0813"/></radialGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="#fff6d6"/><stop offset=".25" stop-color="#ffd777" stop-opacity=".85"/><stop offset="1" stop-color="#ffb63d" stop-opacity="0"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe6ae"/><stop offset=".45" stop-color="#e2b04f"/><stop offset="1" stop-color="#a86d22"/></linearGradient>
  <linearGradient id="foot" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="512"><stop offset=".72" stop-color="#2a0813" stop-opacity="0"/><stop offset="1" stop-color="#2a0813" stop-opacity=".9"/></linearGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".5"/></filter>
  <filter id="wide"><feMorphology operator="dilate" radius="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter>
  <clipPath id="coin"><circle cx="256" cy="256" r="206"/></clipPath>
</defs>`;
const everywhere = `x="-128" y="-128" width="768" height="768"`;
const behind = `<rect ${everywhere} fill="url(#wine)"/><circle cx="262" cy="120" r="250" fill="url(#glow)" opacity=".34"/>`;
const ring = `<circle cx="256" cy="256" r="206" fill="none" stroke="url(#gold)" stroke-width="9"/><circle cx="256" cy="256" r="193" fill="none" stroke="#f0c971" stroke-width="2" opacity=".6"/>`;
const mind = `<g filter="url(#soft)"><image href="${statue}" x="42" y="62" width="418" height="570"/></g><circle cx="254" cy="124" r="78" fill="url(#glow)" opacity=".8"/><circle cx="254" cy="122" r="17" fill="url(#glow)"/>`;
const svg = (view, inside) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" style="display:block;width:100vw;height:100vh">${defs}${inside}</svg>`;

/**
 * For icons in one colour, which a phone draws light on dark or dark on light. Light and shade would turn into a negative there,
 * so this is a woodcut: a solid shape, with a line where the marble has a crease.
 */
async function woodcut(page) {
  return page.evaluate(async (src) => {
    const i = Object.assign(new Image(), { src }); await i.decode();
    const w = 836, h = 1140, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d");
    const read = (blur) => { g.clearRect(0, 0, w, h); g.filter = blur ? `blur(${blur}px)` : "none"; g.drawImage(i, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
    const shape = read(0), near = read(2.2), far = read(15), out = g.createImageData(w, h), light = (d, k) => (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) / 255;
    for (let k = 0; k < out.data.length; k += 4) {
      const crease = Math.min(1, Math.max(0, (light(far, k) - light(near, k) - 0.045) / 0.045));
      out.data[k] = out.data[k + 1] = out.data[k + 2] = 255; out.data[k + 3] = shape[k + 3] * (1 - crease);
    }
    g.filter = "none"; g.putImageData(out, 0, 0);
    return c.toDataURL("image/png");
  }, statue);
}

const browser = await chromium.launch({ channel: "msedge" }), pack = await browser.newPage();
const cut = await woodcut(pack), place = `x="42" y="62" width="418" height="570"`;
const all = [
  ["ic_launcher_background", 432, svg(WHOLE, behind + ring), "drawable-xxxhdpi"],
  ["ic_launcher_foreground", 432, svg(WHOLE, `${mind}<mask id="there"><image href="${statue}" x="42" y="62" width="418" height="570" style="filter:brightness(0) invert(1)"/></mask><rect ${everywhere} fill="url(#foot)" mask="url(#there)"/>`), "drawable-xxxhdpi"],
  ["ic_launcher_monochrome", 432, svg(WHOLE, `<mask id="free"><rect ${everywhere} fill="#fff"/><image href="${statue}" ${place} filter="url(#wide)"/><path d="M70 512L130 330H230V512z" fill="#000"/></mask><circle cx="256" cy="256" r="206" fill="none" stroke="#fff" stroke-width="12" mask="url(#free)"/><image href="${cut}" ${place}/><path d="M254 88c15 17 17 29 10 40a13 13 0 0 1-20 0c-7-11-5-23 10-40z" fill="#fff"/>`), "drawable-xxxhdpi"],
  // The opening: a coin with a golden edge, on the colour of the room. Android shows the middle two thirds of this one.
  ["ic_splash", 864, svg("-69 -69 650 650", `<g clip-path="url(#coin)">${behind}${mind}<rect ${everywhere} fill="url(#foot)"/></g>${ring}`), "drawable-xxhdpi"],
  ["icon-512", 512, svg(SEEN, `<clipPath id="tile"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#tile)">${behind}${ring}${mind}<rect ${everywhere} fill="url(#foot)"/></g>`)],
  ["icon-192", 192, svg(SEEN, `<clipPath id="tile"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#tile)">${behind}${ring}${mind}<rect ${everywhere} fill="url(#foot)"/></g>`)],
];

for (const [name, size, picture, folder] of all) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:none">${picture}`);
  await page.waitForTimeout(250);
  const png = (await page.screenshot({ omitBackground: true })).toString("base64");
  const webp = await pack.evaluate(async ([b64, n]) => { const i = Object.assign(new Image(), { src: `data:image/png;base64,${b64}` }); await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: n, height: n }); c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/webp", 0.92).split(",")[1]; }, [png, size]);
  const to = folder ? path.join(res, folder) : path.join(root, "app/public");
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(path.join(to, `${name}.webp`), Buffer.from(webp, "base64"));
  console.log(name, Math.round((webp.length * 0.75) / 1000), "KB");
  await page.close();
}
await browser.close();
