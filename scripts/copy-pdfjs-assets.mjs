import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pdfjsRoot = path.join(rootDir, 'node_modules', 'pdfjs-dist');
const publicPdfjs = path.join(rootDir, 'public', 'pdfjs');

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

if (!fs.existsSync(pdfjsRoot)) {
  console.warn('[copy-pdfjs-assets] pdfjs-dist not installed yet, skipping.');
  process.exit(0);
}

fs.mkdirSync(publicPdfjs, { recursive: true });

// 1. Copy local PDF.js worker
const workerSrc = path.join(pdfjsRoot, 'build', 'pdf.worker.min.mjs');
const workerDst = path.join(publicPdfjs, 'pdf.worker.min.mjs');
if (fs.existsSync(workerSrc)) {
  fs.copyFileSync(workerSrc, workerDst);
} else {
  throw new Error(`PDF.js worker not found at ${workerSrc}`);
}

// 2. Copy cmaps (for Japanese / CJK PDFs without CDN)
const cmapsSrc = path.join(pdfjsRoot, 'cmaps');
const cmapsDst = path.join(publicPdfjs, 'cmaps');
if (fs.existsSync(cmapsSrc)) {
  copyDirRecursive(cmapsSrc, cmapsDst);
}

// 3. Copy standard_fonts (for standard PDF fonts without CDN)
const stdFontsSrc = path.join(pdfjsRoot, 'standard_fonts');
const stdFontsDst = path.join(publicPdfjs, 'standard_fonts');
if (fs.existsSync(stdFontsSrc)) {
  copyDirRecursive(stdFontsSrc, stdFontsDst);
}

console.log('[copy-pdfjs-assets] Local PDF.js worker, cmaps, and standard_fonts ready.');
