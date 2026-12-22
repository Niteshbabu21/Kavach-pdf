import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { buildPageText } from './textLayout';
import type { PageText, RawTextItem } from './textLayout';

export type { PageText, TextItemBox } from './textLayout';
export { spanToBox } from './textLayout';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfDoc = pdfjs.PDFDocumentProxy;

export async function loadPdf(file: File): Promise<{ doc: PdfDoc; bytes: Uint8Array }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // pdf.js transfers/detaches the buffer it is given, so hand it a copy and
  // keep the original bytes for pdf-lib.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  return { doc, bytes };
}

/** Render one page (1-based) to a canvas at the given scale. */
export async function renderPage(
  doc: PdfDoc,
  pageNumber: number,
  scale: number,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

export async function renderThumbnail(
  doc: PdfDoc,
  pageNumber: number,
  targetWidth = 220,
): Promise<string> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = targetWidth / base.width;
  const canvas = await renderPage(doc, pageNumber, scale);
  return canvas.toDataURL('image/jpeg', 0.8);
}

/**
 * Extract a page's text with glyph-accurate positions, so detections in
 * the joined text map back to tight boxes over the actual characters.
 * Line grouping, fragment joining and box maths live in textLayout.ts.
 */
export async function extractPageText(doc: PdfDoc, pageNumber: number): Promise<PageText> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const rawItems: RawTextItem[] = [];
  for (const raw of content.items) {
    if (!('str' in raw)) continue;
    rawItems.push({
      str: raw.str,
      transform: raw.transform,
      width: raw.width,
      height: raw.height,
      fontName: raw.fontName,
      hasEOL: raw.hasEOL,
    });
  }
  return buildPageText(rawItems, viewport, pageNumber);
}
