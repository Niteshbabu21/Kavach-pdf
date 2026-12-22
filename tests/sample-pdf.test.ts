// End-to-end logic test: build a sample PDF containing fake sensitive data,
// extract its text with pdf.js (the same engine the browser UI uses), and
// verify the detectors find all four values in the extracted text.
// Run with: node tests/sample-pdf.test.ts
import { writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { findDetections, maskValue, verhoeffCheckDigit } from '../src/lib/detectors.ts';

const base = '23456789012';
const aadhaar = base + verhoeffCheckDigit(base);
const spaced = `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8)}`;

const lines = [
  'Kavach PDF - sample document (all values below are fake)',
  '',
  `Aadhaar Number: ${spaced}`,
  'PAN: AAAPL1234C',
  'Mobile: +91 9876543210',
  'Email: nitesh.babu@example.com',
  'IFSC: SBIN0123456',
  'ATM Card: 4111 1111 1111 1111 (fake test card)',
  'Order reference: 123456789012 (not a real Aadhaar - bad checksum)',
];

const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
const page = doc.addPage([595, 842]);
lines.forEach((line, i) => {
  page.drawText(line, { x: 50, y: 780 - i * 28, size: 13, font, color: rgb(0, 0, 0) });
});
const pdfBytes = await doc.save();
writeFileSync(new URL('./sample-document.pdf', import.meta.url), pdfBytes);
console.log(`Sample PDF written (${pdfBytes.length} bytes), fake Aadhaar: ${spaced}`);

// Extract text exactly as the browser app does, via pdf.js.
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const loadingTask = pdfjs.getDocument({ data: pdfBytes });
const pdf = await loadingTask.promise;
let extracted = '';
for (let p = 1; p <= pdf.numPages; p++) {
  const pg = await pdf.getPage(p);
  const content = await pg.getTextContent();
  extracted += content.items.map((it: { str?: string }) => it.str ?? '').join(' ') + '\n';
}
console.log('\nExtracted text:\n' + extracted);

const detections = findDetections(extracted);
console.log('Detections:');
for (const d of detections) {
  console.log(`  ${d.type.padEnd(8)} ${maskValue(d.type, d.value)}`);
}

const expected = ['aadhaar', 'card', 'pan', 'mobile', 'email', 'ifsc'];
const found = new Set(detections.map((d) => d.type));
const missing = expected.filter((t) => !found.has(t as never));
const aadhaarCount = detections.filter((d) => d.type === 'aadhaar').length;

let ok = true;
if (missing.length > 0) {
  console.log(`\nFAIL: missing detections: ${missing.join(', ')}`);
  ok = false;
}
if (aadhaarCount !== 1) {
  console.log(`\nFAIL: expected exactly 1 Aadhaar detection (bad-checksum order ref must be rejected), got ${aadhaarCount}`);
  ok = false;
}
if (ok) console.log('\nPASS: all six sensitive types found in extracted PDF text; bad-checksum number rejected.');
process.exit(ok ? 0 : 1);
