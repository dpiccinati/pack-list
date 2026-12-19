// Replace a mood picture with a redrawn one: same canvas, same height box, bottom-aligned, centred on the old content.
import sharp from 'sharp';
const [,, input, old, out] = process.argv;
const o = await sharp(old).metadata();
const t = await sharp(old).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
const ox = -t.info.trimOffsetLeft, oy = -t.info.trimOffsetTop, bw = t.info.width, bh = t.info.height;
let c = await sharp(input).trim({ threshold: 1 }).resize({ height: bh }).png().toBuffer({ resolveWithObject: true });
if (c.info.width > o.width) c = await sharp(c.data).resize({ width: o.width }).png().toBuffer({ resolveWithObject: true });
const left = Math.max(0, Math.min(o.width - c.info.width, ox + Math.round((bw - c.info.width) / 2)));
const top = oy + bh - c.info.height;
await sharp({ create: { width: o.width, height: o.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: c.data, left, top }]).webp({ quality: 90, alphaQuality: 100 }).toFile(out);
console.log(out.split('/').pop(), o.width + 'x' + o.height, 'box', bw + 'x' + bh, 'new', c.info.width + 'x' + c.info.height);
