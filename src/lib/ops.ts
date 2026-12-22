// Pure PDF operations on raw bytes (pdf-lib). No DOM, no pdf.js —
// so these run identically in the browser and in Node tests, and the
// workflow engine can chain them on real file bytes.
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

async function load(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
}

async function buildFrom(
  src: PDFDocument,
  indices: number[],
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  for (const page of pages) out.addPage(page);
  return out.save();
}

/** Merge several PDFs into one, in the given order. */
export async function mergePdfs(list: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const bytes of list) {
    const src = await load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const page of pages) out.addPage(page);
  }
  return out.save();
}

/** New PDF containing only the selected 0-based pages, in document order. */
export async function extractPages(
  bytes: Uint8Array,
  selected: number[],
): Promise<Uint8Array> {
  const src = await load(bytes);
  const indices = [...selected].sort((a, b) => a - b);
  return buildFrom(src, indices);
}

/** Remove the selected 0-based pages. */
export async function deletePages(
  bytes: Uint8Array,
  selected: number[],
): Promise<Uint8Array> {
  const src = await load(bytes);
  const drop = new Set(selected);
  const keep = src.getPageIndices().filter((i) => !drop.has(i));
  if (keep.length === 0) throw new Error('That would delete every page.');
  return buildFrom(src, keep);
}

/**
 * Duplicate the selected pages. mode 'after' inserts each copy directly
 * after its original; mode 'end' appends all copies at the end.
 */
export async function duplicatePages(
  bytes: Uint8Array,
  selected: number[],
  mode: 'after' | 'end',
): Promise<Uint8Array> {
  const src = await load(bytes);
  const sel = new Set(selected);
  const order: number[] = [];
  for (const i of src.getPageIndices()) {
    order.push(i);
    if (mode === 'after' && sel.has(i)) order.push(i);
  }
  if (mode === 'end') {
    for (const i of [...sel].sort((a, b) => a - b)) order.push(i);
  }
  return buildFrom(src, order);
}

/** Reverse the page order of the whole document. */
export async function reversePages(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await load(bytes);
  return buildFrom(src, src.getPageIndices().reverse());
}

/**
 * Insert blank pages. `at` is the 0-based index the first blank page will
 * occupy (0 = before page 1, pageCount = at the end). Blank size matches
 * the neighbouring page.
 */
export async function insertBlankPages(
  bytes: Uint8Array,
  at: number,
  count: number,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const total = doc.getPageCount();
  const pos = Math.min(Math.max(at, 0), total);
  const neighbour = doc.getPage(Math.min(pos, total - 1));
  const { width, height } = neighbour.getSize();
  for (let i = 0; i < count; i++) {
    doc.insertPage(pos + i, [width, height]);
  }
  return doc.save();
}

/**
 * Insert pages from another PDF. `sourcePages` are 0-based indices into
 * the source document; `at` is the 0-based insertion index in the target.
 */
export async function insertPagesFrom(
  bytes: Uint8Array,
  sourceBytes: Uint8Array,
  sourcePages: number[],
  at: number,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const source = await load(sourceBytes);
  const copied = await doc.copyPages(
    source,
    [...sourcePages].sort((a, b) => a - b),
  );
  const pos = Math.min(Math.max(at, 0), doc.getPageCount());
  copied.forEach((page, i) => doc.insertPage(pos + i, page));
  return doc.save();
}

/**
 * Replace a page range in the target with pages from another PDF.
 * `from`/`to` are inclusive 0-based indices in the target.
 */
export async function replacePages(
  bytes: Uint8Array,
  sourceBytes: Uint8Array,
  sourcePages: number[],
  from: number,
  to: number,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const source = await load(sourceBytes);
  const total = doc.getPageCount();
  const start = Math.min(Math.max(from, 0), total - 1);
  const end = Math.min(Math.max(to, start), total - 1);
  const copied = await doc.copyPages(
    source,
    [...sourcePages].sort((a, b) => a - b),
  );
  // Insert replacements first, then remove the originals (shifted right).
  copied.forEach((page, i) => doc.insertPage(start + i, page));
  for (let i = end; i >= start; i--) {
    doc.removePage(i + copied.length);
  }
  return doc.save();
}

/** Rotate selected pages (or all when selection is empty) by `angle`. */
export async function rotatePages(
  bytes: Uint8Array,
  selected: number[],
  angle: 90 | 180 | 270,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const targets = selected.length > 0 ? selected : doc.getPageIndices();
  for (const i of targets) {
    const page = doc.getPage(i);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  return doc.save();
}

export interface WatermarkOptions {
  text: string;
  opacity?: number; // 0..1
  angle?: number; // degrees
  size?: number;
}

export async function addWatermark(
  bytes: Uint8Array,
  options: WatermarkOptions,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = options.text || 'CONFIDENTIAL';
  const size = options.size ?? 54;
  const opacity = options.opacity ?? 0.16;
  const angle = options.angle ?? 38;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: width / 2 - textWidth / 2,
      y: height / 2,
      size,
      font,
      color: rgb(0.55, 0.55, 0.55),
      opacity,
      rotate: degrees(angle),
    });
  }
  return doc.save();
}

export interface PageNumberOptions {
  position?: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
  format?: 'plain' | 'ofTotal';
  startAt?: number;
}

export async function addPageNumbers(
  bytes: Uint8Array,
  options: PageNumberOptions = {},
): Promise<Uint8Array> {
  const doc = await load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const startAt = options.startAt ?? 1;
  const position = options.position ?? 'bottom-center';
  doc.getPages().forEach((page, i) => {
    const { width, height } = page.getSize();
    const label =
      options.format === 'ofTotal'
        ? `${startAt + i} of ${startAt + total - 1}`
        : String(startAt + i);
    const size = 11;
    const textWidth = font.widthOfTextAtSize(label, size);
    const margin = 36;
    let x = (width - textWidth) / 2;
    if (position.endsWith('right')) x = width - margin - textWidth;
    if (position.endsWith('left')) x = margin;
    const y = position.startsWith('top') ? height - margin : margin - 6;
    page.drawText(label, { x, y, size, font, color: rgb(0.35, 0.35, 0.35) });
  });
  return doc.save();
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
  fileSize: number;
  pdfVersion: string;
}

export async function readMetadata(bytes: Uint8Array): Promise<PdfMetadata> {
  const doc = await load(bytes);
  const header = new TextDecoder().decode(bytes.slice(0, 16));
  const versionMatch = header.match(/%PDF-(\d+\.\d+)/);
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    pageCount: doc.getPageCount(),
    fileSize: bytes.length,
    pdfVersion: versionMatch ? versionMatch[1] : 'unknown',
  };
}

export async function writeMetadata(
  bytes: Uint8Array,
  meta: Partial<Pick<PdfMetadata, 'title' | 'author' | 'subject' | 'keywords' | 'creator' | 'producer'>>,
): Promise<Uint8Array> {
  const doc = await load(bytes);
  if (meta.title !== undefined) doc.setTitle(meta.title);
  if (meta.author !== undefined) doc.setAuthor(meta.author);
  if (meta.subject !== undefined) doc.setSubject(meta.subject);
  if (meta.keywords !== undefined) {
    doc.setKeywords(meta.keywords.split(',').map((k) => k.trim()).filter(Boolean));
  }
  if (meta.creator !== undefined) doc.setCreator(meta.creator);
  if (meta.producer !== undefined) doc.setProducer(meta.producer);
  doc.setModificationDate(new Date());
  return doc.save();
}

/** Strip identifying metadata (used by the "Share safely" workflow). */
export async function cleanMetadata(bytes: Uint8Array): Promise<Uint8Array> {
  return writeMetadata(bytes, {
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: 'Kavach PDF',
    producer: 'Kavach PDF',
  });
}

export interface RepairResult {
  bytes: Uint8Array;
  recovered: number;
  total: number;
  notes: string[];
}

/**
 * Repair a damaged PDF by rebuilding it: load tolerantly, copy every
 * recoverable page into a fresh document with a clean cross-reference
 * table. Fixes broken xref/structure; cannot invent missing content.
 */
export async function repairPdf(bytes: Uint8Array): Promise<RepairResult> {
  const notes: string[] = [];
  const src = await PDFDocument.load(bytes.slice(), {
    ignoreEncryption: true,
    updateMetadata: false,
    throwOnInvalidObject: false,
  });
  const total = src.getPageCount();
  const out = await PDFDocument.create();
  let recovered = 0;
  for (let i = 0; i < total; i++) {
    try {
      const [page] = await out.copyPages(src, [i]);
      out.addPage(page);
      recovered++;
    } catch {
      notes.push(`Page ${i + 1} could not be recovered and was skipped.`);
    }
  }
  if (recovered === 0) {
    throw new Error('No pages could be recovered from this file.');
  }
  const title = src.getTitle();
  if (title) out.setTitle(title);
  notes.push('Document structure and cross-reference table rebuilt from scratch.');
  return { bytes: await out.save(), recovered, total, notes };
}
