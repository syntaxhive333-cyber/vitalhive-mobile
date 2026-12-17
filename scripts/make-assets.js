'use strict';
// Generates VitalHive icon/splash PNGs with zero dependencies (pure node zlib).
// Mark: hexagon hive outline + lime ECG pulse on a teal gradient tile.
// Runs locally (npm run assets) and on EAS (eas-build-pre-install) so the
// GitHub repo only needs text files.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CRC_TABLE = (() => {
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
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const ex = x1 + t * dx - px, ey = y1 + t * dy - py;
  return Math.sqrt(ex * ex + ey * ey);
}
function distToPolyline(px, py, pts, closed) {
  let d = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    d = Math.min(d, distToSegment(px, py, a[0], a[1], b[0], b[1]));
  }
  return d;
}
const smooth = (edge, x) => Math.max(0, Math.min(1, (edge - x) / 2 + 0.5));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

const TEAL = [11, 107, 92], EMERALD = [16, 185, 129], LIME = [163, 230, 53], WHITE = [255, 255, 255];

function render(size, mode) {
  // mode: 'icon' gradient+mark, 'foreground' transparent+mark, 'background'
  // gradient only, 'mono' white mark transparent, 'splash' transparent+mark
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2;
  const markScale = mode === 'foreground' || mode === 'mono' ? 0.62 : 0.86;
  const hexR = size * 0.34 * markScale / 0.86;
  const hex = hexPoints(cx, cy, hexR);
  const ecgW = hexR * 1.15;
  const ecg = [
    [cx - ecgW, cy], [cx - ecgW * 0.45, cy], [cx - ecgW * 0.22, cy - hexR * 0.42],
    [cx + ecgW * 0.05, cy + hexR * 0.38], [cx + ecgW * 0.28, cy - hexR * 0.14],
    [cx + ecgW * 0.45, cy], [cx + ecgW, cy],
  ];
  const hexStroke = size * 0.028, ecgStroke = size * 0.034;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let col = [0, 0, 0], alpha = 0;
      if (mode === 'icon' || mode === 'background') {
        const t = (x + y) / (2 * size);
        col = mix(TEAL, EMERALD, t);
        // soft gloss highlight top-left
        const gloss = Math.max(0, 1 - Math.sqrt((x - size * 0.25) ** 2 + (y - size * 0.15) ** 2) / (size * 0.75));
        col = mix(col, WHITE, gloss * 0.18);
        alpha = 255;
      }
      if (mode !== 'background') {
        const dHex = distToPolyline(x, y, hex, true);
        const hexA = smooth(hexStroke / 2 + 1, dHex);
        if (hexA > 0) {
          const hexCol = mode === 'mono' ? WHITE : mix(WHITE, EMERALD, 0.15);
          const a = hexA * (mode === 'icon' ? 0.92 : 1);
          col = mix(col, hexCol, a);
          alpha = Math.max(alpha, a * 255);
        }
        const dEcg = distToPolyline(x, y, ecg, false);
        const ecgA = smooth(ecgStroke / 2 + 1, dEcg);
        if (ecgA > 0) {
          const ecgCol = mode === 'mono' ? WHITE : LIME;
          col = mix(col, ecgCol, ecgA);
          alpha = Math.max(alpha, ecgA * 255);
        }
        // pulse dot at the peak
        const dDot = Math.sqrt((x - ecg[2][0]) ** 2 + (y - ecg[2][1]) ** 2);
        const dotA = smooth(size * 0.026, dDot);
        if (dotA > 0 && mode !== 'mono') {
          col = mix(col, WHITE, dotA);
          alpha = Math.max(alpha, dotA * 255);
        }
      }
      rgba[i] = Math.round(col[0]); rgba[i + 1] = Math.round(col[1]);
      rgba[i + 2] = Math.round(col[2]); rgba[i + 3] = Math.round(alpha);
    }
  }
  return encodePng(size, size, rgba);
}

const outDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(outDir, { recursive: true });
const jobs = [
  ['icon.png', 1024, 'icon'],
  ['android-icon-foreground.png', 1024, 'foreground'],
  ['android-icon-background.png', 1024, 'background'],
  ['android-icon-monochrome.png', 1024, 'mono'],
  ['splash-icon.png', 1024, 'splash'],
  ['favicon.png', 196, 'icon'],
];
for (const [name, size, mode] of jobs) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, render(size, mode));
  console.log('wrote', name, fs.statSync(file).size, 'bytes');
}
