// Remove a painted-in checkerboard background: flood-fill from the edges over light, grey pixels.
import sharp from 'sharp';
const [,, input, out] = process.argv;
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, bg = new Uint8Array(W * H);
const isBg = (p) => { const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2]; return Math.min(r, g, b) > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 18; };
const q = [];
for (let x = 0; x < W; x++) q.push(x, (H - 1) * W + x);
for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
while (q.length) { const p = q.pop(); if (bg[p] || !isBg(p)) continue; bg[p] = 1; const x = p % W;
  if (x > 0) q.push(p - 1); if (x < W - 1) q.push(p + 1); if (p >= W) q.push(p - W); if (p < W * (H - 1)) q.push(p + W); }
// also clear enclosed checker holes (e.g. between arm and body): grey-light regions touching a cleared pixel's colour pattern
for (let p = 0; p < W * H; p++) if (bg[p]) data[p * 4 + 3] = 0;
// soften: a pixel next to background that is light grey gets half alpha
for (let p = 0; p < W * H; p++) { if (bg[p]) continue; const x = p % W; const nb = (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || bg[p - W] || bg[p + W]; if (nb && isBg(p)) data[p * 4 + 3] = 0; }
await sharp(data, { raw: info }).png().toFile(out);
let n = 0; for (let p = 0; p < W * H; p++) n += bg[p]; console.log('cleared', (100 * n / (W * H)).toFixed(1) + '%');
// keep only big opaque pieces (drop specks left from the checkerboard)
{
  const lab = new Int32Array(W * H).fill(-1), sizes = [];
  for (let s = 0; s < W * H; s++) {
    if (lab[s] >= 0 || data[s * 4 + 3] === 0) continue;
    const id = sizes.length; let n = 0; const st = [s]; lab[s] = id;
    while (st.length) { const p = st.pop(); n++; const x = p % W;
      for (const r of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (r >= 0 && r < W * H && lab[r] < 0 && data[r * 4 + 3] > 0) { lab[r] = id; st.push(r); } }
    sizes.push(n);
  }
  const big = Math.max(...sizes);
  for (let p = 0; p < W * H; p++) if (lab[p] >= 0 && sizes[lab[p]] < big * 0.02) data[p * 4 + 3] = 0;
  await sharp(data, { raw: info }).png().toFile(out);
  console.log('pieces', sizes.length, 'kept', sizes.filter((n) => n >= big * 0.02).length);
}
