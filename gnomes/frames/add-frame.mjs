// Add a new frame (e.g. from ChatGPT) to gnomes/frames/src, scaled so his red hat
// matches the reference frame's hat, with faint edge haze cleared.
import sharp from 'sharp';
const [,, input, ref, out, mode = 'hat'] = process.argv; // mode 'height': match the reference's overall height (walking frames)
async function hatBox(f) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
  for (let p = 0; p < info.width * info.height; p++) {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (a > 200 && r > 170 && g < 100 && b < 90) { const x = p % info.width, y = (p / info.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return { w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const [a, b] = [await hatBox(ref), await hatBox(input)];
const k = Math.sqrt((a.w * a.h) / (b.w * b.h)); // match hat area
const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 40 ? 0 : data[i] > 225 ? 255 : data[i];
const m = await sharp(data, { raw: info }).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
const rh = (await sharp(ref).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true })).info.height;
const kh = rh / m.info.height;
const kk = mode === 'height' ? kh : mode === 'mid' ? Math.sqrt(k * kh) : k; // 'mid': between hat match and height match (walking frames)
await sharp(m.data).resize(Math.round(m.info.width * kk)).png().toFile(out);
console.log({ refHat: a, newHat: b, scale: (mode === 'height' ? 'height' : k.toFixed(3)), out });
