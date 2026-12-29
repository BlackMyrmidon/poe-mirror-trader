// Resizes build/icon-source.png to 512x512 build/icon.png and public/icon.png
// using only Node's zlib (no native image dependencies).
import fs from 'node:fs';
import zlib from 'node:zlib';

const SRC = 'build/icon-source.png';
const OUT_SIZE = 512;
const bpp = 4;

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a PNG file');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    offset += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') break;
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace})`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= bpp ? out[y * stride + x - bpp] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const upLeft = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let recon = value;
      if (filter === 1) recon = (value + left) & 0xff;
      else if (filter === 2) recon = (value + up) & 0xff;
      else if (filter === 3) recon = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        recon = (value + predictor) & 0xff;
      }
      out[y * stride + x] = recon;
    }
  }
  return { width, height, rgba: out };
}

function resizeBilinear(src, sw, sh, dw, dh) {
  const out = Buffer.alloc(dw * dh * bpp);
  const sxScale = sw / dw;
  const syScale = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = (y + 0.5) * syScale - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(fy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const wy = Math.max(0, Math.min(1, fy - y0));
    for (let x = 0; x < dw; x++) {
      const fx = (x + 0.5) * sxScale - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(fx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const wx = Math.max(0, Math.min(1, fx - x0));
      const i00 = (y0 * sw + x0) * bpp;
      const i10 = (y0 * sw + x1) * bpp;
      const i01 = (y1 * sw + x0) * bpp;
      const i11 = (y1 * sw + x1) * bpp;
      const o = (y * dw + x) * bpp;
      for (let c = 0; c < 4; c++) {
        const top = src.rgba[i00 + c] * (1 - wx) + src.rgba[i10 + c] * wx;
        const bottom = src.rgba[i01 + c] * (1 - wx) + src.rgba[i11 + c] * wx;
        out[o + c] = Math.round(top * (1 - wy) + bottom * wy);
      }
    }
  }
  return out;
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
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (!fs.existsSync(SRC)) throw new Error(`Missing icon source: ${SRC}`);
const source = decodePng(fs.readFileSync(SRC));
const resized = resizeBilinear(source, source.width, source.height, OUT_SIZE, OUT_SIZE);
const png = encodePng(OUT_SIZE, OUT_SIZE, resized);
fs.mkdirSync('build', { recursive: true });
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('build/icon.png', png);
fs.writeFileSync('public/icon.png', png);
console.log(`Wrote build/icon.png and public/icon.png (${OUT_SIZE}x${OUT_SIZE}, ${png.length} bytes)`);
