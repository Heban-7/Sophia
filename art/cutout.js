// Runs in a browser page, which can read and write pictures.
window.prepare = async (src, kind, flame) => {
  const img = new Image(); img.src = src; await img.decode();
  const board = (w, h) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); return [c, c.getContext("2d", { willReadFrequently: true })]; };
  const give = async (c, q) => { const b = await new Promise((r) => c.toBlob(r, "image/webp", q)), u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const W = img.width, H = img.height, [c, g] = board(W, H); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, W, H), d = px.data, n = W * H, bright = new Uint8Array(n);
  for (let i = 0; i < n; i++) bright[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const corner = Math.max(...[0, W - 1, n - W, n - 1].map((i) => bright[i]));

  if (kind === "back") { const [s, t] = board(900, Math.round(900 * H / W)); t.imageSmoothingQuality = "high"; t.drawImage(c, 0, 0, s.width, s.height); return { about: { w: s.width, h: s.height, corner }, files: { "": await give(s, 0.74) } }; }
  if (kind !== "statue") {
    // Where the disc is: the widest bright run through its middle, both ways. Rings and rays are thinner than it.
    const [s, t] = board(1024, 1024); t.imageSmoothingQuality = "high"; t.drawImage(c, 0, 0, 1024, 1024);
    return { about: { corner }, files: { "": await give(s, 0.86) } };
  }

  // Everything black that touches the edge is background, and so is black seen through a gap.
  const out = new Uint8Array(n), stack = [], dark = 13;
  const push = (i) => { if (!out[i] && bright[i] <= dark) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push(n - W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  const flow = () => { while (stack.length) { const i = stack.pop(), x = i % W; if (x) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < n - W) push(i + W); } };
  flow();
  // A gap is a patch of pure black that is large enough. Shadows in the marble are smaller, or not quite black.
  const seen = new Uint8Array(n); let gaps = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s] || out[s] || bright[s] > 4) continue;
    const patch = [s]; seen[s] = 1;
    for (let k = 0; k < patch.length; k++) { const i = patch[k], x = i % W; for (const j of [x && i - 1, x < W - 1 && i + 1, i - W, i + W]) if (j > 0 && j < n && !seen[j] && !out[j] && bright[j] <= 4) { seen[j] = 1; patch.push(j); } }
    if (patch.length > 90) { gaps++; for (const i of patch) push(i); flow(); }
  }
  // A soft edge, one or two dots wide
  const blur = (a, r) => {
    const t = new Float32Array(n), o = new Float32Array(n), w = 2 * r + 1;
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { t[y * W + x] = s / w; s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s / w; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
    return o;
  };
  const smooth = (a, r) => blur(blur(blur(a, r), r), r);
  const solid = Float32Array.from(out, (v) => 1 - v), edge = blur(solid, 1);
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let i = 0; i < n; i++) {
    let a = Math.min(1, Math.max(0, (edge[i] - 0.36) / 0.5));
    // The glow round a flame is light and not marble, so it has no edge of its own.
    const [r, , b] = [d[i * 4], 0, d[i * 4 + 2]], x_ = (i % W) / W, y_ = i / W / H;
    if (flame && a > 0 && Math.hypot((x_ - flame[0]) * W, (y_ - flame[1]) * H) < flame[2] * W && bright[i] < 235 && (r - b) / (r + 1) > 0.52) { const k = Math.min(1, (bright[i] / 190) ** 1.3); for (let q = 0; q < 3; q++) d[i * 4 + q] = Math.min(255, d[i * 4 + q] / Math.max(0.12, k)); d[i * 4 + 3] = k * a * 255; continue; }
    if (a > 0.5) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    // Take the black out of the half-covered dots at the edge.
    if (a > 0 && a < 1) for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, d[i * 4 + k] / Math.max(0.55, a));
    d[i * 4 + 3] = a * 255;
  }
  g.putImageData(px, 0, 0);

  // How the marble bulges, guessed from its outline and from its light and shade, so that a lamp can move over it.
  const luma = new Float32Array(n); for (let i = 0; i < n; i++) luma[i] = solid[i] ? (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255 : 0;
  const round = [6, 18, 46].map((r) => smooth(solid, r)), folds = [2, 6, 14].map((r) => smooth(luma, r)), cover = [2, 6, 14].map((r) => smooth(solid, r));
  const high = new Float32Array(n);
  for (let i = 0; i < n; i++) { let h = round[0][i] * 7 + round[1][i] * 22 + round[2][i] * 50; [[3.4, 0], [9, 1], [16, 2]].forEach(([k, j]) => { h += k * folds[j][i] / Math.max(0.25, cover[j][i]); }); high[i] = h; }
  const pad = 14; x0 = Math.max(0, x0 - pad); x1 = Math.min(W - 1, x1 + pad); y0 = Math.max(0, y0 - pad); y1 = Math.min(H - 1, y1 + 2);
  const [bump, bg] = board(W, H), bp = bg.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dx = high[y * W + Math.min(W - 1, x + 2)] - high[y * W + Math.max(0, x - 2)], dy = high[Math.min(H - 1, y + 2) * W + x] - high[Math.max(0, y - 2) * W + x], l = Math.hypot(dx, dy, 1.6);
    bp.data[i * 4] = 128 - (dx / l) * 127; bp.data[i * 4 + 1] = 128 + (dy / l) * 127; bp.data[i * 4 + 2] = 255 * (1.6 / l); bp.data[i * 4 + 3] = 255;
  }
  bg.putImageData(bp, 0, 0);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(1, 1120 / h), size = [Math.round(w * k), Math.round(h * k)];
  const cut = (s, q, half) => { const [o, t] = board(...size.map((v) => Math.round(v / half))); t.imageSmoothingQuality = "high"; t.drawImage(s, x0, y0, w, h, 0, 0, o.width, o.height); return give(o, q); };
  return { about: { corner, gaps, w: size[0], h: size[1] }, files: { "": await cut(c, 0.86, 1), "-relief": await cut(bump, 0.8, 2) } };
};
