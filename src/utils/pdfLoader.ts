import * as pdfjsLib from 'pdfjs-dist';
import type { PageItem, SourcePdf } from '../types/pdf';
import { createId, normalizeRotation } from './coordinates';

const baseUrl = import.meta.env.BASE_URL || '/';

// Strictly use locally bundled PDF.js worker, CMaps, and standard fonts (zero CDN)
pdfjsLib.GlobalWorkerOptions.workerSrc = `${baseUrl}pdfjs/pdf.worker.min.mjs`;

export async function loadPdfFromBytes(
  bytes: Uint8Array,
  name: string,
): Promise<{ source: SourcePdf; pages: PageItem[] }> {
  // Pass a copy to PDF.js because the worker transfers/detaches the underlying ArrayBuffer
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    cMapUrl: `${baseUrl}pdfjs/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${baseUrl}pdfjs/standard_fonts/`,
    useSystemFonts: false,
    isEvalSupported: false,
  });

  const pdfjsDoc = await loadingTask.promise;
  const sourceId = createId();

  const source: SourcePdf = {
    id: sourceId,
    name,
    bytes,
    pageCount: pdfjsDoc.numPages,
    pdfjsDoc,
  };

  const pages: PageItem[] = [];
  for (let i = 1; i <= pdfjsDoc.numPages; i++) {
    const page = await pdfjsDoc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const intrinsicRotation = normalizeRotation(page.rotate);
    pages.push({
      id: createId(),
      sourceId,
      sourcePageIndex: i - 1,
      sourceName: name,
      rotation: 0,
      intrinsicRotation,
      baseWidth: viewport.width,
      baseHeight: viewport.height,
      masks: [],
      strokes: [],
      texts: [],
      selectedForExtract: false,
    });
  }

  return { source, pages };
}

export async function loadPdfFile(
  file: File,
): Promise<{ source: SourcePdf; pages: PageItem[] }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return loadPdfFromBytes(bytes, file.name);
}
