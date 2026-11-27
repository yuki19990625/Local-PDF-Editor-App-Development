import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const iconsDir = path.join(publicDir, 'icons');

fs.mkdirSync(iconsDir, { recursive: true });

// Write crisp SVG favicon
const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="108" fill="url(#bg)"/>
  <path d="M144 96h156l68 68v252a24 24 0 0 1-24 24H144a24 24 0 0 1-24-24V120a24 24 0 0 1 24-24z" fill="#ffffff"/>
  <path d="M300 96v48a20 20 0 0 0 20 20h48z" fill="#cbd5e1"/>
  <rect x="156" y="212" width="176" height="22" rx="11" fill="#2563eb"/>
  <rect x="156" y="260" width="136" height="18" rx="9" fill="#94a3b8"/>
  <rect x="156" y="302" width="160" height="18" rx="9" fill="#94a3b8"/>
  <circle cx="356" cy="356" r="68" fill="#10b981"/>
  <path d="M328 356l19 19 39-41" fill="none" stroke="#ffffff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svgIcon, 'utf8');

// Pure-Node PNG encoder (zero external deps) for iPad/PWA PNG icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = size * 0.21;

  const setPixel = (x, y, red, green, blue, alpha = 255) => {
    const idx = y * (size * 4 + 1) + 1 + x * 4;
    raw[idx] = red;
    raw[idx + 1] = green;
    raw[idx + 2] = blue;
    raw[idx + 3] = alpha;
  };

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter none
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      // Gradient background (#0f172a -> #1d4ed8) with rounded corners
      let inRounded = true;
      const cx = x < r ? r : x > size - r ? size - r : x;
      const cy = y < r ? r : y > size - r ? size - r : y;
      if ((x < r || x > size - r) && (y < r || y > size - r)) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > r) inRounded = false;
      }

      if (!inRounded) {
        setPixel(x, y, 15, 23, 42, 0);
        continue;
      }

      const t = (nx + ny) * 0.5;
      let red = Math.round(15 + (29 - 15) * t);
      let green = Math.round(23 + (78 - 23) * t);
      let blue = Math.round(42 + (216 - 42) * t);

      // White document page silhouette
      const inDoc = nx >= 0.24 && nx <= 0.72 && ny >= 0.19 && ny <= 0.84;
      const inFold = nx > 0.58 && ny < 0.33 && nx - 0.58 + (0.33 - ny) > 0.14;
      if (inDoc && !inFold) {
        red = 255;
        green = 255;
        blue = 255;
        // Fold triangle highlight
        if (nx >= 0.58 && ny <= 0.33) {
          red = 203;
          green = 213;
          blue = 225;
        }
        // Accent lines inside page
        if (nx >= 0.31 && nx <= 0.65 && ny >= 0.41 && ny <= 0.46) {
          red = 37;
          green = 99;
          blue = 235;
        } else if (nx >= 0.31 && nx <= 0.58 && ny >= 0.51 && ny <= 0.55) {
          red = 148;
          green = 163;
          blue = 184;
        } else if (nx >= 0.31 && nx <= 0.62 && ny >= 0.6 && ny <= 0.64) {
          red = 148;
          green = 163;
          blue = 184;
        }
      }

      // Emerald privacy shield badge (bottom right)
      const distBadge = Math.hypot(nx - 0.7, ny - 0.7);
      if (distBadge <= 0.14) {
        red = 16;
        green = 185;
        blue = 129;
        // Crisp white checkmark
        const dx = nx - 0.7;
        const dy = ny - 0.7;
        const onLeg1 = dx >= -0.055 && dx <= -0.005 && Math.abs(dy - (dx + 0.04)) < 0.017;
        const onLeg2 = dx >= -0.015 && dx <= 0.065 && Math.abs(dy - (-dx + 0.025)) < 0.017;
        if (onLeg1 || onLeg2) {
          red = 255;
          green = 255;
          blue = 255;
        }
      }

      setPixel(x, y, red, green, blue, 255);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(iconsDir, 'apple-touch-icon.png'), renderIconPng(180));
fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), renderIconPng(192));
fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), renderIconPng(512));

console.log('[generate-icons] Generated SVG favicon and PNG PWA icons (180, 192, 512).');
