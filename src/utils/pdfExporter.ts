import {
  LineCapStyle,
  LineJoinStyle,
  PDFDocument,
  PDFName,
  PDFNumber,
  degrees,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingColor,
  stroke as strokeOp,
} from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import type {
  MaskAnnotation,
  PageItem,
  SourcePdf,
  Stroke,
  TextAnnotation,
} from '../types/pdf';
import {
  canonicalToPdfRaw,
  getDisplayDimensions,
  normalizeRotation,
} from './coordinates';
import { safeFontkit } from './safeFontkit';
import {
  drawMaskAnnotationOnCanvas,
  drawStrokeOnCanvas,
  drawTextAnnotationOnCanvas,
} from './strokeRender';

const baseUrl = import.meta.env.BASE_URL || '/';

let cachedJpFontBytes: Uint8Array | null = null;

async function getJapaneseFontBytes(): Promise<Uint8Array> {
  if (cachedJpFontBytes) return cachedJpFontBytes;
  const response = await fetch(`${baseUrl}fonts/JPFont-Regular.ttf`);
  if (!response.ok) {
    throw new Error(`日本語フォントの読み込みに失敗しました (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  cachedJpFontBytes = new Uint8Array(buffer);
  return cachedJpFontBytes;
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0, 0, 0);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

function drawMasksOnPdfPage(
  pdfPage: PDFPage,
  pageItem: PageItem,
  masks: MaskAnnotation[],
): void {
  if (masks.length === 0) return;

  const box = pdfPage.getCropBox() ?? pdfPage.getMediaBox();
  const intrinsicRot = normalizeRotation(pageItem.intrinsicRotation);

  for (const mask of masks) {
    const p1 = canonicalToPdfRaw(mask.nx, mask.ny, intrinsicRot, box);
    const p2 = canonicalToPdfRaw(mask.nx + mask.nw, mask.ny + mask.nh, intrinsicRot, box);
    const x = Math.min(p1.x, p2.x);
    const y = Math.min(p1.y, p2.y);
    const width = Math.abs(p2.x - p1.x);
    const height = Math.abs(p2.y - p1.y);
    if (width <= 0 || height <= 0) continue;

    pdfPage.drawRectangle({
      x,
      y,
      width,
      height,
      color: hexToRgb(mask.color || '#ffffff'),
    });
  }
}

function drawVectorStrokesOnPdfPage(
  outDoc: PDFDocument,
  pdfPage: PDFPage,
  pageItem: PageItem,
  strokes: Stroke[],
): void {
  if (strokes.length === 0) return;

  const box = pdfPage.getCropBox() ?? pdfPage.getMediaBox();
  const intrinsicRot = normalizeRotation(pageItem.intrinsicRotation);

  const gsCache = new Map<string, string>();
  let gsCounter = 0;

  const getExtGStateName = (opacity: number, isHighlighter: boolean): string => {
    const key = `${opacity.toFixed(2)}-${isHighlighter ? 'mul' : 'norm'}`;
    const existing = gsCache.get(key);
    if (existing) return existing;

    const gsName = `LocalPdfGS${++gsCounter}`;
    const gsDict = outDoc.context.obj({
      Type: 'ExtGState',
      CA: PDFNumber.of(opacity),
      ca: PDFNumber.of(opacity),
      BM: PDFName.of(isHighlighter ? 'Multiply' : 'Normal'),
    });
    const gsRef = outDoc.context.register(gsDict);
    pdfPage.node.setExtGState(PDFName.of(gsName), gsRef);
    gsCache.set(key, gsName);
    return gsName;
  };

  const ordered = [
    ...strokes.filter((s) => s.tool === 'highlighter'),
    ...strokes.filter((s) => s.tool === 'pen'),
  ];

  for (const s of ordered) {
    if (s.points.length === 0) continue;

    const isHighlighter = s.tool === 'highlighter';
    const gsName = getExtGStateName(s.opacity, isHighlighter);
    const pdfPts = s.points.map((pt) =>
      canonicalToPdfRaw(pt.nx, pt.ny, intrinsicRot, box),
    );

    const ops = [
      pushGraphicsState(),
      setGraphicsState(gsName),
      setLineCap(LineCapStyle.Round),
      setLineJoin(LineJoinStyle.Round),
      setLineWidth(Math.max(0.5, s.width)),
      setStrokingColor(hexToRgb(s.color)),
      moveTo(pdfPts[0].x, pdfPts[0].y),
    ];

    if (pdfPts.length === 1) {
      ops.push(lineTo(pdfPts[0].x + 0.05, pdfPts[0].y));
    } else {
      for (let i = 1; i < pdfPts.length; i++) {
        ops.push(lineTo(pdfPts[i].x, pdfPts[i].y));
      }
    }

    ops.push(strokeOp(), popGraphicsState());
    pdfPage.pushOperators(...ops);
  }
}

function drawTextAnnotationsOnPdfPage(
  pdfPage: PDFPage,
  pageItem: PageItem,
  texts: TextAnnotation[],
  jpFont: PDFFont,
): void {
  if (texts.length === 0) return;

  const box = pdfPage.getCropBox() ?? pdfPage.getMediaBox();
  const intrinsicRot = normalizeRotation(pageItem.intrinsicRotation);

  for (const ann of texts) {
    if (!ann.text.trim()) continue;
    const lines = ann.text.split('\n');
    const lineHeight = ann.fontSize * 1.35;
    // Match CSS line-height: 1.35 half-leading (0.175em) + JPFont ascent ratio (1802/2048 ≈ 0.88em)
    const ascentOffset = ann.fontSize * 1.055;
    const color = hexToRgb(ann.color);

    // Draw opaque background box behind text when overwriting original PDF text
    if (ann.backgroundColor && ann.backgroundColor !== 'transparent') {
      const maxLineWidthPt = lines.reduce(
        (max, line) => Math.max(max, line ? jpFont.widthOfTextAtSize(line, ann.fontSize) : 0),
        ann.fontSize * 0.5,
      );
      const padXPt = Math.max(1.5, ann.fontSize * 0.12);
      const padYPt = Math.max(1, ann.fontSize * 0.08);
      const leftNx = (ann.nx * pageItem.baseWidth - padXPt) / pageItem.baseWidth;
      const topNy = (ann.ny * pageItem.baseHeight - padYPt) / pageItem.baseHeight;
      const rightNx =
        (ann.nx * pageItem.baseWidth + maxLineWidthPt + padXPt) / pageItem.baseWidth;
      const bottomNy =
        (ann.ny * pageItem.baseHeight + lines.length * lineHeight + padYPt) /
        pageItem.baseHeight;

      const p1 = canonicalToPdfRaw(leftNx, topNy, intrinsicRot, box);
      const p2 = canonicalToPdfRaw(rightNx, bottomNy, intrinsicRot, box);
      pdfPage.drawRectangle({
        x: Math.min(p1.x, p2.x),
        y: Math.min(p1.y, p2.y),
        width: Math.abs(p2.x - p1.x),
        height: Math.abs(p2.y - p1.y),
        color: hexToRgb(ann.backgroundColor),
      });
    }

    lines.forEach((line, lineIdx) => {
      if (!line) return;
      const canonicalYpt = ann.ny * pageItem.baseHeight + ascentOffset + lineIdx * lineHeight;
      const lineNy = canonicalYpt / pageItem.baseHeight;
      const { x, y } = canonicalToPdfRaw(ann.nx, lineNy, intrinsicRot, box);

      pdfPage.drawText(line, {
        x,
        y,
        size: ann.fontSize,
        font: jpFont,
        color,
        rotate: degrees(intrinsicRot),
      });
    });
  }
}

export async function exportPdfLossless(
  pages: PageItem[],
  sources: Record<string, SourcePdf>,
): Promise<Uint8Array> {
  if (pages.length === 0) {
    throw new Error('書き出すページがありません。');
  }

  const outDoc = await PDFDocument.create();
  const hasAnyText = pages.some((p) => p.texts.some((t) => t.text.trim().length > 0));
  let jpFont: PDFFont | null = null;

  if (hasAnyText) {
    outDoc.registerFontkit(safeFontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
    const fontBytes = await getJapaneseFontBytes();
    jpFont = await outDoc.embedFont(fontBytes, { subset: true });
  }

  const loadedSources = new Map<string, PDFDocument>();

  for (const pageItem of pages) {
    const src = sources[pageItem.sourceId];
    if (!src) {
      throw new Error(`ソースPDF (${pageItem.sourceName}) が見つかりません。`);
    }

    let srcDoc = loadedSources.get(src.id);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(src.bytes, { ignoreEncryption: true });
      loadedSources.set(src.id, srcDoc);
    }

    const [copiedPage] = await outDoc.copyPages(srcDoc, [pageItem.sourcePageIndex]);
    outDoc.addPage(copiedPage);

    drawMasksOnPdfPage(copiedPage, pageItem, pageItem.masks);
    drawVectorStrokesOnPdfPage(outDoc, copiedPage, pageItem, pageItem.strokes);
    if (jpFont && pageItem.texts.length > 0) {
      drawTextAnnotationsOnPdfPage(copiedPage, pageItem, pageItem.texts, jpFont);
    }

    const finalRotation = normalizeRotation(pageItem.intrinsicRotation + pageItem.rotation);
    copiedPage.setRotation(degrees(finalRotation));
  }

  return outDoc.save();
}

export interface CompressionOptions {
  /** Target rasterization DPI (e.g. 72, 110, 150, 200) */
  dpi: number;
  /** JPEG quality between 0.3 and 0.95 */
  jpegQuality: number;
  onProgress?: (current: number, total: number) => void;
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('JPEG圧縮変換に失敗しました。'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      quality,
    );
  });
}

/**
 * Exports pages as compressed rasterized JPEG pages inside a clean PDF container.
 * Flattens PDF content + highlighter (multiply) + pen strokes + Japanese text.
 */
export async function exportPdfCompressed(
  pages: PageItem[],
  sources: Record<string, SourcePdf>,
  options: CompressionOptions,
): Promise<Uint8Array> {
  if (pages.length === 0) {
    throw new Error('書き出すページがありません。');
  }

  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const outDoc = await PDFDocument.create();
  const scale = Math.max(0.5, Math.min(3.5, options.dpi / 72));
  const quality = Math.max(0.3, Math.min(0.95, options.jpegQuality));

  for (let i = 0; i < pages.length; i++) {
    const pageItem = pages[i];
    options.onProgress?.(i + 1, pages.length);

    const src = sources[pageItem.sourceId];
    if (!src) {
      throw new Error(`ソースPDF (${pageItem.sourceName}) が見つかりません。`);
    }

    const pdfPage = await src.pdfjsDoc.getPage(pageItem.sourcePageIndex + 1);
    const totalRot = normalizeRotation(pageItem.intrinsicRotation + pageItem.rotation);
    const viewport = pdfPage.getViewport({ scale, rotation: totalRot });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvasコンテキストの取得に失敗しました。');

    // White background for JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    // 0. Whiteout masks (above original PDF, below highlighters/pen/text)
    for (const mask of pageItem.masks) {
      drawMaskAnnotationOnCanvas(ctx, mask, canvas.width, canvas.height, pageItem.rotation);
    }

    // 1. Highlighters with multiply compositing on separate canvas
    const highlighters = pageItem.strokes.filter((s) => s.tool === 'highlighter');
    if (highlighters.length > 0) {
      const hlCanvas = document.createElement('canvas');
      hlCanvas.width = canvas.width;
      hlCanvas.height = canvas.height;
      const hlCtx = hlCanvas.getContext('2d');
      if (hlCtx) {
        for (const s of highlighters) {
          drawStrokeOnCanvas(hlCtx, s, canvas.width, canvas.height, scale, pageItem.rotation);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(hlCanvas, 0, 0);
        ctx.restore();
      }
      hlCanvas.width = 0;
      hlCanvas.height = 0;
    }

    // 2. Opaque pen strokes
    const penStrokes = pageItem.strokes.filter((s) => s.tool === 'pen');
    for (const s of penStrokes) {
      drawStrokeOnCanvas(ctx, s, canvas.width, canvas.height, scale, pageItem.rotation);
    }

    // 3. Japanese text annotations
    for (const ann of pageItem.texts) {
      drawTextAnnotationOnCanvas(ctx, ann, canvas.width, canvas.height, scale, pageItem.rotation);
    }

    const jpgBytes = await canvasToJpegBytes(canvas, quality);

    // Release canvas backing store immediately for iPad Safari memory hygiene
    canvas.width = 0;
    canvas.height = 0;

    const jpgImage = await outDoc.embedJpg(jpgBytes);
    const { width: ptW, height: ptH } = getDisplayDimensions(
      pageItem.baseWidth,
      pageItem.baseHeight,
      pageItem.rotation,
    );
    const outPage = outDoc.addPage([ptW, ptH]);
    outPage.drawImage(jpgImage, {
      x: 0,
      y: 0,
      width: ptW,
      height: ptH,
    });
  }

  return outDoc.save();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateSourceBytes(
  pages: PageItem[],
  sources: Record<string, SourcePdf>,
): number {
  const usedSourceIds = new Set(pages.map((p) => p.sourceId));
  let total = 0;
  for (const id of usedSourceIds) {
    const src = sources[id];
    if (src) total += src.bytes.byteLength;
  }
  return total;
}

export function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const safeBytes = new Uint8Array(bytes);
  const blob = new Blob([safeBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 5000);
}
