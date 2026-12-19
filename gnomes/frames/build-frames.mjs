// Normalise gnome animation frames onto one shared canvas (bottom-centred) so
// frame 1 and frame 2 never shift. Missing frame 2s become frame 1 nudged up.
import sharp from 'sharp';
import fs from 'node:fs';
const [,, dir] = process.argv;               // .../gnomes/frames
const SRC = dir + '/src', W = 120, H = 152, PAD = 4, NUDGE = 10;
for (const o of ['base', 'pack', 'snow', 'beach']) for (const m of ['climb', 'hike']) {
  const f1 = `${SRC}/${o}-${m}1.png`, f2 = `${SRC}/${o}-${m}2.png`;
  const has2 = fs.existsSync(f2);
  const metas = await Promise.all([f1, has2 ? f2 : f1].map(async (f) => {
    const t = await sharp(f).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true }); return t; }));
  // one scale for the pair: fit the larger of the two
  const s = Math.min(...metas.map(({ info }) => Math.min((W - 2 * PAD) / info.width, (H - 2 * PAD - NUDGE) / info.height)));
  for (const [i, { data, info }] of metas.entries()) {
    const w = Math.round(info.width * s), h = Math.round(info.height * s);
    const img = await sharp(data).resize(w, h).png().toBuffer();
    // hike frames share the feet line; climb frames are centred, so in the tuck frame his feet come up toward his hands
    const shift = has2 && m === 'climb' ? Math.round((Math.max(...metas.map((x) => x.info.height)) * s - h) / 2) : 0;
    const up = (!has2 && i === 1 ? NUDGE : 0) + shift;
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: img, left: Math.round((W - w) / 2), top: H - PAD - h - up }])
      .png({ compressionLevel: 9 }).toFile(`${dir}/${o}-${m}${i + 1}.png`);
  }
  console.log(o, m, has2 ? 'real frame 2' : 'placeholder frame 2');
}
