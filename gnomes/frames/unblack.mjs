// Cut a picture out of a painted black background with a light fringe: clear the black from the
// edges, then clear light grey fringe pixels touching that, stopping at the black outline.
import sharp from 'sharp';
const [,, input, out] = process.argv;
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, bg = new Uint8Array(W * H);
const px = (p) => [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
const dark = (p) => Math.max(...px(p)) < 40;
const fringe = (p) => { const c = px(p); return Math.min(...c) > 90 && Math.max(...c) - Math.min(...c) < 30; };
const nbrs = (p) => { const x = p % W, r = []; if (x > 0) r.push(p - 1); if (x < W - 1) r.push(p + 1); if (p >= W) r.push(p - W); if (p < W * (H - 1)) r.push(p + W); return r; };
function flood(seeds, ok) { const q = [...seeds]; while (q.length) { const p = q.pop(); if (bg[p] || !ok(p)) continue; bg[p] = 1; for (const n of nbrs(p)) if (!bg[n]) q.push(n); } }
const edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
flood(edge, dark);
// fringe pixels reachable from the cleared black, then any black that sits only between fringe and background
{ const seeds = []; for (let p = 0; p < W * H; p++) if (bg[p]) for (const n of nbrs(p)) if (!bg[n]) seeds.push(n); flood(seeds, fringe); }
// drop specks: picture pieces smaller than 1% of the biggest become background
{ const lab = new Int32Array(W * H).fill(-1), sizes = [];
  for (let s = 0; s < W * H; s++) { if (bg[s] || lab[s] >= 0) continue; const id = sizes.length; let n = 0; const st = [s]; lab[s] = id;
    while (st.length) { const p = st.pop(); n++; for (const q of nbrs(p)) if (!bg[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } sizes.push(n); }
  const big = Math.max(...sizes); for (let p = 0; p < W * H; p++) if (lab[p] >= 0 && sizes[lab[p]] < big * 0.01) bg[p] = 1; }
// put the outline back: black pixels within K px of the picture (walking only through black)
const K = Math.round(W * 0.009); const dist = new Int16Array(W * H).fill(-1); let fr = [];
for (let p = 0; p < W * H; p++) if (!bg[p]) { dist[p] = 0; fr.push(p); }
for (let d = 1; d <= K; d++) { const nx = []; for (const p of fr) for (const n of nbrs(p)) if (dist[n] < 0 && bg[n] && dark(n)) { dist[n] = d; bg[n] = 0; nx.push(n); } fr = nx; }
// fill holes: background pieces that don't reach the edge go back to the picture
{ const out = new Uint8Array(W * H); const st = edge.filter((p) => bg[p]); for (const p of st) out[p] = 1;
  while (st.length) { const p = st.pop(); for (const q of nbrs(p)) if (bg[q] && !out[q]) { out[q] = 1; st.push(q); } }
  for (let p = 0; p < W * H; p++) if (bg[p] && !out[p]) bg[p] = 0; }
for (let p = 0; p < W * H; p++) if (bg[p]) data[p * 4 + 3] = 0;
await sharp(data, { raw: info }).png().toFile(out);
let n = 0; for (let p = 0; p < W * H; p++) n += bg[p]; console.log('cleared', (100 * n / (W * H)).toFixed(1) + '%');
