#!/usr/bin/env node
/**
 * Draws the app icon (the same picture as src/app/icon.svg: a turmeric mic on deep green) into PNGs for the
 * web manifest, using only Node built-ins (zlib for the PNG encoding). No image libraries.
 *   node scripts/make-icons.mjs  ->  public/icons/icon-192.png, icon-512.png, maskable-512.png
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const GREEN = [0x1d, 0x5a, 0x3a];
const TURMERIC = [0xe5, 0xa0, 0x0d];
const CREAM = [0xfb, 0xf5, 0xe6];

// signed distances in the 64x64 icon space (negative = inside)
const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdSegment = (x, y, ax, ay, bx, by) => {
  const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - dx * h, py - dy * h);
};
// the lower half-circle arc "M18 31 a14 14 0 0 0 28 0" (centre 32,31, radius 14), stroke 4
const sdArc = (x, y) => {
  if (y >= 31) return Math.abs(Math.hypot(x - 32, y - 31) - 14);
  return Math.min(Math.hypot(x - 18, y - 31), Math.hypot(x - 46, y - 31));
};

/** Colour at icon-space point (x, y); `bleed` fills the whole square (maskable icons). */
function shade(x, y, bleed) {
  const bg = bleed ? -1 : sdRoundRect(x, y, 32, 32, 32, 32, 14);
  if (bg > 0) return null;
  if (sdRoundRect(x, y, 32, 24.5, 7, 12.5, 7) <= 0) return TURMERIC;
  if (sdArc(x, y) <= 2) return CREAM;
  if (sdSegment(x, y, 32, 45, 32, 53) <= 2 || sdSegment(x, y, 24, 53, 40, 53) <= 2) return CREAM;
  return GREEN;
}

function render(size, { bleed = false, inset = 0 } = {}) {
  const SS = 4; // 4x4 supersampling for smooth edges
  const px = Buffer.alloc(size * size * 4);
  const scale = (64 + 2 * inset) / size;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (i + (sx + 0.5) / SS) * scale - inset;
          const y = (j + (sy + 0.5) / SS) * scale - inset;
          const c = x < 0 || y < 0 || x > 64 || y > 64 ? (bleed ? GREEN : null) : shade(x, y, bleed);
          if (!c) continue;
          r += c[0]; g += c[1]; b += c[2]; a += 1;
        }
      }
      const o = (j * size + i) * 4;
      const n = SS * SS;
      if (a) {
        px[o] = Math.round(r / a);
        px[o + 1] = Math.round(g / a);
        px[o + 2] = Math.round(b / a);
      }
      px[o + 3] = Math.round((a / n) * 255);
    }
  }
  return png(size, size, px);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon-192.png'), render(192));
fs.writeFileSync(path.join(out, 'icon-512.png'), render(512));
// maskable: full-bleed green, the picture inside the 80% safe zone
fs.writeFileSync(path.join(out, 'maskable-512.png'), render(512, { bleed: true, inset: 8 }));
console.log('icons written to', out);
