// Generates build/icon.png (512x512) without native image dependencies.
import fs from 'node:fs';
import zlib from 'node:zlib';

const S = 512;
const SS = 4;

function hex(c) {
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function roundedRectSdf(x, y, rx0, ry0, rx1, ry1, r) {
  const cx = (rx0 + rx1) / 2;
  const cy = (ry0 + ry1) / 2;
  const hx = (rx1 - rx0) / 2 - r;
  const hy = (ry1 - ry0) / 2 - r;
  const dx = Math.abs(x - cx) - hx;
  const dy = Math.abs(y - cy) - hy;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

const shield = [
  [32, 6.5],
  [53, 17.5],
  [53, 39.5],
  [32, 57],
  [11, 39.5],
  [11, 17.5],
];
const inner = [
  [32, 13.5],
  [47, 21.5],
  [47, 36],
  [32, 49],
  [17, 36],
  [17, 21.5],
];

function distSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function polyEdgeDist(px, py, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    d = Math.min(d, distSeg(px, py, a[0], a[1], b[0], b[1]));
  }
  return d;
}

function insidePoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

// Returns RGBA at a point in 64-unit coordinates.
function shade(u, v) {
  // Rounded background.
  if (roundedRectSdf(u, v, 1, 1, 63, 63, 11) > 0) return [0, 0, 0, 0];
  const bgT = (u + v) / 128;
  let r = 23 - 14 * bgT;
  let g = 25 - 15 * bgT;
  let b = 34 - 19 * bgT;

  // Subtle top-left highlight.
  const glow = Math.max(0, 1 - Math.hypot(u - 14, v - 10) / 34);
  r += 26 * glow;
  g += 20 * glow;
  b += 10 * glow;

  const gold = hex(0xe4b35a);
  const goldLight = hex(0xf6d48a);
  const goldDark = hex(0x9a6428);

  // Shield fill + border.
  const inShield = insidePoly(u, v, shield);
  const dShield = polyEdgeDist(u, v, shield);
  if (inShield) {
    const mix = (v - 8) / 46;
    const sr = goldDark[0] * (1 - mix) + hex(0x3b2c16)[0] * mix;
    const sg = goldDark[1] * (1 - mix) + hex(0x3b2c16)[1] * mix;
    const sb = goldDark[2] * (1 - mix) + hex(0x3b2c16)[2] * mix;
    const innerGlow = Math.max(0, 1 - dShield / 7);
    const f = 0.3 + 0.45 * innerGlow;
    r = r * (1 - f) + sr * f + 14 * innerGlow;
    g = g * (1 - f) + sg * f + 10 * innerGlow;
    b = b * (1 - f) + sb * f + 2 * innerGlow;
  }
  if (dShield < 1.45) {
    const t = Math.min(1, dShield / 1.45);
    const blend = 1 - t;
    const gr = gold[0] + (goldLight[0] - gold[0]) * ((30 - v) / 50);
    const gg = gold[1] + (goldLight[1] - gold[1]) * ((30 - v) / 50);
    const gb = gold[2] + (goldLight[2] - gold[2]) * ((30 - v) / 50);
    r = r * (1 - blend) + gr * blend;
    g = g * (1 - blend) + gg * blend;
    b = b * (1 - blend) + gb * blend;
  }
  // Inner shield line.
  const dInner = polyEdgeDist(u, v, inner);
  if (dInner < 0.36 && insidePoly(u, v, inner)) {
    const blend = 0.42 * (1 - dInner / 0.36);
    r = r * (1 - blend) + gold[0] * blend;
    g = g * (1 - blend) + gold[1] * blend;
    b = b * (1 - blend) + gold[2] * blend;
  }

  // Bars (rounded lines).
  const bars = [
    [23, 21.2, 42, 24.8],
    [23, 30.2, 37.5, 33.8],
    [23, 39.2, 42, 42.8],
  ];
  let barDist = Infinity;
  for (const [x0, y0, x1, y1] of bars) barDist = Math.min(barDist, roundedRectSdf(u, v, x0, y0, x1, y1, 1.75));
  if (barDist < 0.5) {
    const blend = barDist <= 0 ? 1 : 1 - barDist / 0.5;
    r = r * (1 - blend) + 0xe8 * blend;
    g = g * (1 - blend) + 0xba * blend;
    b = b * (1 - blend) + 0x66 * blend;
  }

  // Gem dot.
  const dDot = Math.hypot(u - 45.7, v - 31.7) - 2.65;
  if (dDot < 0.5) {
    const blend = dDot <= 0 ? 1 : 1 - dDot / 0.5;
    r = r * (1 - blend) + 0xf8 * blend;
    g = g * (1 - blend) + 0xde * blend;
    b = b * (1 - blend) + 0x96 * blend;
  }

  return [Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)), 255];
}

const rgba = Buffer.alloc(S * S * 4);
for (let py = 0; py < S; py++) {
  for (let px = 0; px < S; px++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const u = ((px + (sx + 0.5) / SS) / S) * 64;
        const v = ((py + (sy + 0.5) / SS) / S) * 64;
        const c = shade(u, v);
        r += c[0] * c[3];
        g += c[1] * c[3];
        b += c[2] * c[3];
        a += c[3];
      }
    }
    const idx = (py * S + px) * 4;
    if (a > 0) {
      rgba[idx] = Math.round(r / a);
      rgba[idx + 1] = Math.round(g / a);
      rgba[idx + 2] = Math.round(b / a);
      rgba[idx + 3] = Math.round(a / (SS * SS));
    }
  }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0);
ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc((S * 4 + 1) * S);
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0;
  rgba.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('build/icon.png', png);
console.log(`Wrote build/icon.png (${png.length} bytes)`);
