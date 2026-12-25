/* Generates PWA PNG icons (192 & 512) without dependencies.
   Run: node tools/generate-icons.mjs */
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'icons');

/* ---------- Minimal PNG encoder ---------- */
const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter: none
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------- Icon drawing ---------- */
function lerp(a, b, t) { return a + (b - a) * t; }

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const top = [10, 24, 48];     // #0a1830
  const bottom = [27, 68, 112]; // #1b4470
  const hill = [223, 233, 245]; // #dfe9f5
  const gold = [255, 210, 122]; // #ffd27a
  const white = [255, 255, 255];

  const cx = size / 2;
  const cy = size * 0.42;
  const starR = size * 0.21;
  const starPoints = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? starR : starR * 0.42;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    starPoints.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  function inStar(x, y) {
    // Ray-casting point-in-polygon.
    let inside = false;
    for (let i = 0, j = starPoints.length - 1; i < starPoints.length; j = i++) {
      const xi = starPoints[i][0], yi = starPoints[i][1];
      const xj = starPoints[j][0], yj = starPoints[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // Deterministic snow dots.
  let seed = 42;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const dots = [];
  for (let i = 0; i < 26; i++) {
    dots.push({ x: rand() * size, y: rand() * size * 0.8, r: size * (0.006 + rand() * 0.008) });
  }

  for (let y = 0; y < size; y++) {
    const t = y / size;
    const bg = [lerp(top[0], bottom[0], t), lerp(top[1], bottom[1], t), lerp(top[2], bottom[2], t)];
    const hillY = size * 0.78 + Math.sin((y / size) * Math.PI) * size * 0.03;
    for (let x = 0; x < size; x++) {
      let color = bg;
      if (y > hillY) color = hill;
      if (inStar(x, y)) color = gold;
      for (const d of dots) {
        const dx = x - d.x, dy = y - d.y;
        if (dx * dx + dy * dy < d.r * d.r) { color = white; break; }
      }
      const o = (y * size + x) * 4;
      rgba[o] = color[0]; rgba[o + 1] = color[1]; rgba[o + 2] = color[2]; rgba[o + 3] = 255;
    }
  }
  return rgba;
}

for (const size of [192, 512]) {
  const png = encodePNG(size, size, drawIcon(size));
  const file = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(file, png);
  console.log(`wrote ${file} (${png.length} bytes)`);
}
