// Browser-only operations (pdf.js rendering / text extraction, canvas).
// Kept separate from lib/ops.ts so the pure operations stay Node-testable.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { extractPageText, renderPage } from './pdf';
import type { PdfDoc } from './pdf';
import { findDetections } from './detectors';
import { spanToBox } from './pdf';
import { canvasToBlob } from './files';
import { maskCanvasRegions } from './mask';
import type { MaskStyle } from './mask';

async function openWithPdfJs(bytes: Uint8Array): Promise<PdfDoc> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url'))
    .default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs.getDocument({ data: bytes.slice() }).promise;
}

/** Raster-compress: re-encode pages as JPEG images (text becomes image). */
export async function compressPdfBytes(
  bytes: Uint8Array,
  scale = 1.5,
  quality = 0.7,
): Promise<Uint8Array> {
  const doc = await openWithPdfJs(bytes);
  const out = await PDFDocument.create();
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const canvas = await renderPage(doc, p, scale);
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    const img = await out.embedJpg(await blob.arrayBuffer());
    const newPage = out.addPage([viewport.width, viewport.height]);
    newPage.drawImage(img, {
      x: 0,
      y: 0,
      width: viewport.width,
      height: viewport.height,
    });
  }
  return out.save();
}

export interface RedactResult {
  bytes: Uint8Array;
  found: number;
  pagesRedacted: number;
}

/**
 * Automatic true redaction of every detected sensitive value (Aadhaar,
 * card, PAN, mobile, email, IFSC). Pages with detections are rasterised
 * and the masked regions destroyed in the pixels (blur by default);
 * clean pages are copied unchanged.
 */
export async function redactPdfBytes(
  bytes: Uint8Array,
  style: MaskStyle = 'blur',
): Promise<RedactResult> {
  const doc = await openWithPdfJs(bytes);
  const src = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const RENDER_SCALE = 2.5;
  let found = 0;
  let pagesRedacted = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const pageText = await extractPageText(doc, p);
    const boxes = findDetections(pageText.text)
      .map((d) => spanToBox(pageText, d.index, d.end))
      .filter((b): b is NonNullable<typeof b> => b !== null);
    found += boxes.length;
    if (boxes.length === 0) {
      const [copied] = await out.copyPages(src, [p - 1]);
      out.addPage(copied);
    } else {
      pagesRedacted++;
      const canvas = await renderPage(doc, p, RENDER_SCALE);
      maskCanvasRegions(
        canvas,
        boxes.map((box) => ({
          x: box.x * RENDER_SCALE,
          y: box.y * RENDER_SCALE,
          width: box.width * RENDER_SCALE,
          height: box.height * RENDER_SCALE,
        })),
        style,
      );
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
      const img = await out.embedJpg(await blob.arrayBuffer());
      const page = out.addPage([pageText.width, pageText.height]);
      page.drawImage(img, {
        x: 0,
        y: 0,
        width: pageText.width,
        height: pageText.height,
      });
    }
  }
  return { bytes: await out.save(), found, pagesRedacted };
}

// ---------------------------------------------------------------------------
// Office (DOCX) -> PDF  — basic conversion, layout approximated
// ---------------------------------------------------------------------------

interface TextBlock {
  text: string;
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'li';
}

function htmlToBlocks(html: string): TextBlock[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const blocks: TextBlock[] = [];
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
        blocks.push({ text: child.textContent ?? '', kind: tag });
      } else if (tag === 'p') {
        blocks.push({ text: child.textContent ?? '', kind: 'p' });
      } else if (tag === 'li') {
        blocks.push({ text: child.textContent ?? '', kind: 'li' });
      } else if (tag === 'tr') {
        const cells = Array.from(child.children).map(
          (c) => c.textContent?.trim() ?? '',
        );
        blocks.push({ text: cells.join('  |  '), kind: 'p' });
      } else {
        walk(child);
      }
    }
  };
  walk(parsed.body);
  return blocks.filter((b) => b.text.trim().length > 0);
}

/** Keep only characters the standard PDF fonts can encode (WinAnsi-ish). */
function sanitise(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/**
 * Convert a .docx file to a simple, clean PDF. This is a basic conversion:
 * headings, paragraphs, lists and table text are preserved; exact layout,
 * fonts, images and complex formatting are approximated or dropped.
 */
export async function docxToPdf(file: File): Promise<Uint8Array> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer });
  const blocks = htmlToBlocks(html);
  if (blocks.length === 0) {
    throw new Error('No readable text found in that document.');
  }

  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const PAGE_W = 595.28; // A4
  const PAGE_H = 841.89;
  const MARGIN = 56;
  const maxWidth = PAGE_W - MARGIN * 2;
  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const styles: Record<TextBlock['kind'], { size: number; font: typeof regular; gap: number; indent: number }> = {
    h1: { size: 20, font: bold, gap: 14, indent: 0 },
    h2: { size: 16, font: bold, gap: 12, indent: 0 },
    h3: { size: 13, font: bold, gap: 10, indent: 0 },
    p: { size: 11, font: regular, gap: 8, indent: 0 },
    li: { size: 11, font: regular, gap: 4, indent: 18 },
  };

  for (const block of blocks) {
    const style = styles[block.kind];
    const prefix = block.kind === 'li' ? '- ' : '';
    const words = sanitise(prefix + block.text.trim()).split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const trial = line ? `${line} ${word}` : word;
      if (style.font.widthOfTextAtSize(trial, style.size) > maxWidth - style.indent && line) {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
    }
    if (line) lines.push(line);

    for (const textLine of lines) {
      const lineHeight = style.size * 1.45;
      if (y - lineHeight < MARGIN) {
        page = doc.addPage([PAGE_W, PAGE_H]);
        y = PAGE_H - MARGIN;
      }
      y -= lineHeight;
      page.drawText(textLine, {
        x: MARGIN + style.indent,
        y,
        size: style.size,
        font: style.font,
        color: rgb(0.08, 0.08, 0.08),
      });
    }
    y -= style.gap;
  }

  return doc.save();
}

// ---------------------------------------------------------------------------
// PDF -> Word (.docx) — editable text, layout approximated
// ---------------------------------------------------------------------------

/**
 * Convert a PDF to an editable .docx: text is extracted page by page and
 * rebuilt as paragraphs. Original layout, columns, images and tables are
 * approximated — this is for editing the words, not cloning the design.
 */
export async function pdfToDocx(bytes: Uint8Array): Promise<Blob> {
  const doc = await openWithPdfJs(bytes);
  const { Document, Packer, Paragraph, TextRun, PageBreak } = await import('docx');

  const children: InstanceType<typeof Paragraph>[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pageText = await extractPageText(doc, p);
    // Group text runs into lines by their vertical position.
    const lines = new Map<number, { x: number; str: string }[]>();
    for (const item of pageText.items) {
      const key = Math.round(item.y / 4) * 4;
      const list = lines.get(key) ?? [];
      list.push({ x: item.x, str: item.str });
      lines.set(key, list);
    }
    const sorted = [...lines.entries()].sort((a, b) => a[0] - b[0]);
    if (sorted.length === 0) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: `[Page ${p}: no extractable text — scanned image?]`, italics: true })],
        }),
      );
    }
    for (const [, runs] of sorted) {
      const text = runs
        .sort((a, b) => a.x - b.x)
        .map((r) => r.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) {
        children.push(new Paragraph({ children: [new TextRun(text)], spacing: { after: 120 } }));
      }
    }
    if (p < doc.numPages) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }

  const document = new Document({ sections: [{ children }] });
  return Packer.toBlob(document);
}
