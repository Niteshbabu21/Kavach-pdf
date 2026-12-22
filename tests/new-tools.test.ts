// Tests for the v6 additions: summarizer, markdown, repair, EXIF strip,
// hash/base64/JSON/unit helpers. Run with: node tests/new-tools.test.ts
import { summarize } from '../src/lib/summarize.ts';
import { pagesToMarkdown } from '../src/lib/markdown.ts';
import { stripImageMetadata } from '../src/lib/exif.ts';
import {
  base64DecodeText,
  base64EncodeText,
  convertUnit,
  formatJson,
  generateUuid,
  hashBytes,
  jsonErrorPosition,
} from '../src/lib/textTools.ts';
import { repairPdf } from '../src/lib/ops.ts';
import { PDFDocument, StandardFonts } from 'pdf-lib';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

/* Summarizer picks the central sentences, in document order */
const article = [
  'The city council approved the new metro line on Tuesday after a long debate.',
  'The metro line will connect the airport to the city centre in forty minutes.',
  'Local shopkeepers near the station welcomed the metro line decision warmly.',
  'A cat slept on the warm pavement outside the bakery all afternoon.',
  'Construction of the metro line begins next year and finishes in 2030.',
  'The metro line is expected to carry two hundred thousand passengers daily.',
  'Rain fell briefly over the harbour during the evening rush hour.',
].join(' ');
const summary = summarize(article, 'short');
check('summarizer returns sentences', summary.sentences.length >= 1);
check(
  'summarizer picks metro sentences, not filler',
  summary.sentences.every((s) => s.toLowerCase().includes('metro')),
  summary.sentences.join(' | '),
);
check('summarizer keywords include metro', summary.keywords.includes('metro'));
const detailed = summarize(article, 'detailed');
check(
  'detailed summary is longer than short',
  detailed.sentences.length > summary.sentences.length,
);

/* Markdown structure */
const item = (str: string, x: number, y: number, height: number) => ({
  str,
  x,
  y,
  width: str.length * height * 0.5,
  height,
});
const md = pagesToMarkdown(
  [
    {
      pageNumber: 1,
      width: 595,
      height: 842,
      text: '',
      items: [
        item('Quarterly Report', 40, 40, 24),
        item('Revenue grew this quarter across all regions.', 40, 90, 11),
        item('• First point', 40, 120, 11),
        item('• Second point', 40, 140, 11),
        item('Name', 40, 180, 11),
        item('City', 200, 180, 11),
        item('Score', 360, 180, 11),
        item('Asha', 40, 200, 11),
        item('Pune', 200, 200, 11),
        item('91', 360, 200, 11),
      ],
    },
  ] as never,
  'Report',
);
check('markdown has title', md.startsWith('# Report'));
check('markdown heading from font size', md.includes('## Quarterly Report'));
check('markdown bullet list', md.includes('- First point'));
check('markdown table header', md.includes('| Name | City | Score |'));
check('markdown table separator', md.includes('| --- | --- | --- |'));
check('markdown table row', md.includes('| Asha | Pune | 91 |'));

/* EXIF strip: JPEG with APP1 EXIF segment */
function jpegWithExif(): Uint8Array {
  const exifPayload = new TextEncoder().encode('Exif\0\0GPSLatitude data here');
  const app1Len = exifPayload.length + 2;
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...new TextEncoder().encode('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const app1 = [0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, ...exifPayload];
  const sos = [0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0, 0x11, 0x22, 0xff, 0xd9];
  return new Uint8Array([0xff, 0xd8, ...app0, ...app1, ...sos]);
}
const stripped = stripImageMetadata(jpegWithExif());
const strippedText = new TextDecoder('latin1').decode(stripped.bytes);
check('exif format detected', stripped.format === 'jpeg');
check('exif finding reported', stripped.findings.some((f) => f.label.includes('EXIF')));
check('exif GPS noted', stripped.findings[0]?.detail.includes('GPS'));
check('exif segment removed', !strippedText.includes('Exif'));
check('jpeg structure kept', stripped.bytes[0] === 0xff && stripped.bytes[1] === 0xd8);
check('jfif segment kept', strippedText.includes('JFIF'));
check('removed bytes counted', stripped.removedBytes > 0);

/* PNG text chunk strip */
function pngWithText(): Uint8Array {
  const chunk = (type: string, data: number[]) => {
    const len = data.length;
    return [
      (len >> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff,
      ...new TextEncoder().encode(type), ...data, 0, 0, 0, 0,
    ];
  };
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', new Array(13).fill(0)),
    ...chunk('tEXt', [...new TextEncoder().encode('Author\0Secret Name')]),
    ...chunk('IEND', []),
  ]);
}
const pngStripped = stripImageMetadata(pngWithText());
check('png text chunk removed', !new TextDecoder('latin1').decode(pngStripped.bytes).includes('Secret'));
check('png finding reported', pngStripped.findings.length === 1);

/* Hash known answers */
const abc = new TextEncoder().encode('abc');
check(
  'sha256("abc") known answer',
  (await hashBytes(abc, 'SHA-256')) ===
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
);
check(
  'sha1("abc") known answer',
  (await hashBytes(abc, 'SHA-1')) ===
    'a9993e364706816aba3e25717850c26c9cd0d89d',
);

/* Base64 round trip incl. Unicode */
const original = 'Kavach — ₹1,000 · नमस्ते';
check('base64 round trip', base64DecodeText(base64EncodeText(original)) === original);
check('base64 known value', base64EncodeText('hello') === 'aGVsbG8=');

/* JSON */
check('json format', formatJson('{"a":1}', 2) === '{\n  "a": 1\n}');
check('json minify', formatJson('{ "a" : 1 }', 'minify') === '{"a":1}');
check('json error reported', jsonErrorPosition('{oops') !== null);
check('json valid has no error', jsonErrorPosition('{"a":1}') === null);

/* Units */
check('km to miles', Math.abs(convertUnit('length', 10, 'km', 'mi') - 6.2137) < 0.001);
check('celsius to fahrenheit', convertUnit('temperature', 100, 'c', 'f') === 212);
check('kg to pounds', Math.abs(convertUnit('weight', 1, 'kg', 'lb') - 2.20462) < 0.001);
check('acre to sqft', Math.abs(convertUnit('area', 1, 'acre', 'sqm') - 4046.86) < 0.01);

/* UUID shape */
check(
  'uuid v4 shape',
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(generateUuid()),
);

/* Repair rebuilds page count, even with a mangled xref */
const doc = await PDFDocument.create();
const font = await doc.embedFont(StandardFonts.Helvetica);
for (let i = 0; i < 3; i++) {
  const page = doc.addPage([400, 400]);
  page.drawText(`Page ${i + 1}`, { x: 40, y: 340, size: 18, font });
}
const good = await doc.save();
const repaired = await repairPdf(good);
check('repair keeps all pages', repaired.recovered === 3 && repaired.total === 3);
const reloaded = await PDFDocument.load(repaired.bytes);
check('repaired pdf loads with 3 pages', reloaded.getPageCount() === 3);

// Corrupt the xref offsets: pdf-lib's tolerant load should still recover.
const mangled = good.slice();
const text = new TextDecoder('latin1').decode(mangled);
const xrefAt = text.indexOf('xref');
if (xrefAt > 0) {
  for (let i = xrefAt; i < Math.min(mangled.length, xrefAt + 120); i++) {
    if (mangled[i] >= 0x30 && mangled[i] <= 0x39) mangled[i] = 0x39;
  }
}
try {
  const recovered = await repairPdf(mangled);
  check('repair recovers pages despite mangled xref', recovered.recovered === 3,
    `recovered ${recovered.recovered}/${recovered.total}`);
} catch (err) {
  check('repair recovers pages despite mangled xref', false, String(err));
}

console.log(`\nNew-tools tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
