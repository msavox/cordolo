// Monochrome icons, "Two tones, balanced": what the panel's shader needs to
// know about one icon, measured once from its PNG.
//
// An app icon has no monochrome drawing of its own (as Android's themed icons
// have), so the drawing is told from the icon's ground by lightness. The
// ground is read from the icon's border:
//   solid ground        every pixel counts by how far its lightness is from
//                       the ground's ({solid: true, g, top}: the ground's
//                       lightness and the distance that counts as full)
//   transparent ground  every pixel counts by its opacity, shaded by its
//                       lightness between lo and hi where the drawing has
//                       more than one tone ({solid: false, lo, hi, flat})
// null where the file cannot be read here (a JPEG, an interlaced or palette
// PNG with fewer than 8 bits): the panel then falls back to plain two tones.
'use strict';
const zlib = require('zlib');

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
// The larger icons are measured at every second or third pixel.
const MAX_SIDE = 160;

// {width, height, pixel(x, y) -> [r, g, b, a] in 0..255}, or null.
function decode(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.slice(0, 8).equals(SIGNATURE)) return null;
  let pos = 8, header = null, palette = null, alphas = null;
  const data = [];
  while (pos + 12 <= buf.length) {
    const length = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8);
    const body = buf.slice(pos + 8, pos + 8 + length);
    if (body.length !== length) return null;
    pos += 12 + length;
    if (type === 'IHDR') {
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') alphas = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
  }
  if (!header || !data.length || header.interlace !== 0 || !(header.colour in CHANNELS)) return null;
  if (header.depth !== 8 && header.depth !== 16) return null;
  if (header.colour === 3 && (!palette || header.depth !== 8)) return null;
  const width = header.width, height = header.height;
  if (!width || !height || width > 4096 || height > 4096) return null;
  const bytes = header.depth / 8, channels = CHANNELS[header.colour], bpp = channels * bytes, stride = width * bpp;
  let raw;
  try { raw = zlib.inflateSync(Buffer.concat(data)); } catch (e) { return null; }
  if (raw.length < (stride + 1) * height) return null;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[to + i - bpp] : 0, b = y ? out[to + i - stride] : 0, c = y && i >= bpp ? out[to + i - stride - bpp] : 0;
      let value = raw[from + i];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) return null;
      out[to + i] = value & 255;
    }
  }
  // The first byte of a 16-bit sample is its high one.
  const at = (x, y, channel) => out[y * stride + x * bpp + channel * bytes];
  const pixel = (x, y) => {
    if (header.colour === 6) return [at(x, y, 0), at(x, y, 1), at(x, y, 2), at(x, y, 3)];
    if (header.colour === 2) return [at(x, y, 0), at(x, y, 1), at(x, y, 2), 255];
    if (header.colour === 4) { const v = at(x, y, 0); return [v, v, v, at(x, y, 1)]; }
    if (header.colour === 0) { const v = at(x, y, 0); return [v, v, v, 255]; }
    const i = at(x, y, 0);
    return [palette[3 * i] || 0, palette[3 * i + 1] || 0, palette[3 * i + 2] || 0, alphas && i < alphas.length ? alphas[i] : 255];
  };
  return { width, height, pixel };
}

// The value below which the share q of the counted lightnesses lies (256 bins).
function percentile(bins, total, q) {
  if (!total) return 0;
  let seen = 0;
  const wanted = Math.min(total - 1, Math.floor(total * q));
  for (let i = 0; i < 256; i++) { seen += bins[i]; if (seen > wanted) return i / 255; }
  return 1;
}
const round = (v) => Math.round(v * 1000) / 1000;

function measure(buf) {
  const image = decode(buf);
  if (!image) return null;
  // The square in the middle: the panel crops an icon to its tile.
  const side = Math.min(image.width, image.height), step = Math.max(1, Math.ceil(side / MAX_SIDE));
  const x0 = (image.width - side) >> 1, y0 = (image.height - side) >> 1, n = Math.floor(side / step);
  if (n < 8) return null;
  const light = new Float32Array(n * n), opacity = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = image.pixel(x0 + x * step, y0 + y * step);
    light[y * n + x] = (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255;
    opacity[y * n + x] = p[3] / 255;
  }
  const margin = Math.max(1, Math.round(n * 0.06));
  let groundOpacity = 0, groundLight = 0, count = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (y >= margin && y < n - margin && x >= margin && x < n - margin) continue;
    const i = y * n + x;
    groundOpacity += opacity[i]; groundLight += opacity[i] * light[i]; count++;
  }
  const bins = new Uint32Array(256);
  if (groundOpacity / count > 0.5) {
    const g = groundLight / groundOpacity;
    for (let i = 0; i < n * n; i++) bins[Math.round(Math.abs(light[i] - g) * 255)]++;
    return { solid: true, g: round(g), top: round(Math.max(0.08, percentile(bins, n * n, 0.98))) };
  }
  let inside = 0;
  for (let i = 0; i < n * n; i++) if (opacity[i] > 0.5) { bins[Math.round(light[i] * 255)]++; inside++; }
  const lo = percentile(bins, inside, 0.02), hi = percentile(bins, inside, 0.98);
  return { solid: false, lo: round(lo), hi: round(hi), flat: hi - lo < 0.15 };
}

module.exports = { decode, measure };
