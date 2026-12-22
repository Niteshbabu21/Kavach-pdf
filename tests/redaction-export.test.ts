// Verifies the true-redaction approach used by the export: a page containing
// sensitive text is replaced by an image-only page (in the browser the image
// is the rasterised page with black boxes burned in; here a placeholder
// image stands in for that raster). After export, pdf.js must extract NO
// sensitive text from the redacted page, while untouched pages keep theirs.
// Run with: node tests/redaction-export.test.ts
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { findDetections, verhoeffCheckDigit } from '../src/lib/detectors.ts';

const base = '23456789012';
const aadhaar = base + verhoeffCheckDigit(base);
const spaced = `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8)}`;

// Source: page 1 sensitive, page 2 ordinary.
const src = await PDFDocument.create();
const font = await src.embedFont(StandardFonts.Helvetica);
const p1 = src.addPage([595, 842]);
p1.drawText(`Aadhaar Number: ${spaced}`, { x: 50, y: 780, size: 14, font });
p1.drawText('PAN: AAAPL1234C', { x: 50, y: 750, size: 14, font });
const p2 = src.addPage([595, 842]);
p2.drawText('This page has nothing sensitive.', { x: 50, y: 780, size: 14, font });
const srcBytes = await src.save();

// Export exactly as the UI does: redacted page -> image page, clean page copied.
const srcDoc = await PDFDocument.load(srcBytes.slice());
const out = await PDFDocument.create();
// 1x1 white PNG placeholder for the rasterised+blacked-out page image.
const pngB64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const img = await out.embedPng(Buffer.from(pngB64, 'base64'));
const redactedPage = out.addPage([595, 842]);
redactedPage.drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
const [copied] = await out.copyPages(srcDoc, [1]);
out.addPage(copied);
const outBytes = await out.save();

// Extract text from the exported file with pdf.js.
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const pdf = await pdfjs.getDocument({ data: outBytes.slice() }).promise;
const pageTexts: string[] = [];
for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const content = await page.getTextContent();
  pageTexts.push(content.items.map((it: { str?: string }) => it.str ?? '').join(' '));
}

console.log('Page 1 extracted text:', JSON.stringify(pageTexts[0]));
console.log('Page 2 extracted text:', JSON.stringify(pageTexts[1]));

const detectionsAfter = findDetections(pageTexts.join('\n'));
let ok = true;
if (detectionsAfter.length !== 0) {
  console.log(`FAIL: ${detectionsAfter.length} sensitive item(s) still extractable after redaction`);
  ok = false;
}
if (pageTexts[0].includes(spaced) || pageTexts[0].includes('AAAPL1234C')) {
  console.log('FAIL: sensitive strings still present in page 1 text layer');
  ok = false;
}
if (!pageTexts[1].includes('nothing sensitive')) {
  console.log('FAIL: untouched page lost its text');
  ok = false;
}
if (ok) {
  console.log('\nPASS: redacted page has no extractable sensitive text; untouched page copied intact.');
}
process.exit(ok ? 0 : 1);
