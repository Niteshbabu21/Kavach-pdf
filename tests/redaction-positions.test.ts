// Regression tests for the v5 redaction bug report: "not masking the
// required mobile number, just randomly masking something".
// Root causes covered here:
//  - numbers split into separate pdf.js text fragments were joined with
//    spaces and never matched;
//  - box positions assumed uniform character widths, so in proportional
//    fonts the mask shifted off the number onto neighbouring text;
//  - trunk-zero mobiles (09876543210) were not detected at all;
//  - rotated pages produced boxes outside the page.
// Each case generates a PDF with values at known positions, runs the
// real extraction -> detection -> box pipeline, and asserts the box
// covers the value's glyphs and does not cover innocent text.
// Also covers blur masking destroying pixel information.
// Run with: node tests/redaction-positions.test.ts
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { findDetections, verhoeffCheckDigit } from '../src/lib/detectors.ts';
import { buildPageText, spanToBox } from '../src/lib/textLayout.ts';
import { blurRegion, blackRegion } from '../src/lib/mask.ts';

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

const aadBase = '23456789012';
const aadhaar = aadBase + verhoeffCheckDigit(aadBase);
const aadhaarSpaced = `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8)}`;

interface Truth {
  type: string;
  value: string;
  x: number;
  width: number;
  baselineFromTop: number;
  size: number;
}

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

async function scan(bytes: Uint8Array) {
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const pageText = buildPageText(
    content.items
      .filter((it: { str?: string }) => 'str' in it)
      .map((it: never) => {
        const raw = it as {
          str: string;
          transform: number[];
          width: number;
          height: number;
          fontName: string;
          hasEOL: boolean;
        };
        return {
          str: raw.str,
          transform: raw.transform,
          width: raw.width,
          height: raw.height,
          fontName: raw.fontName,
          hasEOL: raw.hasEOL,
        };
      }),
    viewport,
    1,
  );
  const detections = findDetections(pageText.text).map((d) => ({
    ...d,
    box: spanToBox(pageText, d.index, d.end),
  }));
  return { pageText, detections, viewport };
}

function boxCoversTruth(
  box: { x: number; y: number; width: number; height: number } | null,
  truth: Truth,
): boolean {
  if (!box) return false;
  const glyphTop = truth.baselineFromTop - truth.size * 0.92;
  const glyphBottom = truth.baselineFromTop + truth.size * 0.28;
  return (
    box.x <= truth.x + 0.75 &&
    box.x + box.width >= truth.x + truth.width - 0.75 &&
    box.y <= glyphTop + 0.75 &&
    box.y + box.height >= glyphBottom - 0.75 &&
    // And not wildly oversized: at most ~35% wider than the value.
    box.width <= truth.width * 1.35 + 4
  );
}

// ---------------------------------------------------------------------------
console.log('\nMobile formats on ordinary lines');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const cases: [string, string][] = [
    ['Mobile: ', '9876543210'],
    ['Mobile: ', '+91 98765 43210'],
    ['Mobile: ', '+91-9876543210'],
    ['Mobile: ', '09876543210'],
    ['Phone: ', '98 7654 3210'],
  ];
  const truths: Truth[] = [];
  cases.forEach(([label, value], i) => {
    const y = 780 - i * 34;
    const size = 13;
    page.drawText(label + value, { x: 50, y, size, font });
    truths.push({
      type: 'mobile',
      value,
      x: 50 + font.widthOfTextAtSize(label, size),
      width: font.widthOfTextAtSize(value, size),
      baselineFromTop: 842 - y,
      size,
    });
  });
  // Innocent numbers that must not be masked.
  const innocentY = 780 - cases.length * 34;
  const innocentLabel = 'Order reference: ';
  const innocentValue = '123456789012';
  page.drawText(innocentLabel + innocentValue + ' invoice 987654', {
    x: 50,
    y: innocentY,
    size: 13,
    font,
  });
  const innocent = {
    x: 50 + font.widthOfTextAtSize(innocentLabel, 13),
    width: font.widthOfTextAtSize(innocentValue, 13),
    baselineFromTop: 842 - innocentY,
  };

  const { detections } = await scan(await doc.save());
  const mobiles = detections.filter((d) => d.type === 'mobile');
  check('all five mobile formats detected', mobiles.length === 5,
    JSON.stringify(detections.map((d) => `${d.type}:${d.value}`)));
  truths.forEach((truth, i) => {
    const det = mobiles.find((d) => d.value === truth.value);
    check(
      `box covers glyphs for ${truth.value}`,
      !!det && boxCoversTruth(det.box, truth),
      det ? JSON.stringify(det.box) + ' truth x=' + truth.x.toFixed(1) + ' w=' + truth.width.toFixed(1) : 'not detected',
    );
    void i;
  });
  const overlapsInnocent = detections.some((d) => {
    if (!d.box) return false;
    const overlapX =
      Math.min(d.box.x + d.box.width, innocent.x + innocent.width) -
      Math.max(d.box.x, innocent.x);
    const overlapY =
      Math.min(d.box.y + d.box.height, innocent.baselineFromTop + 4) -
      Math.max(d.box.y, innocent.baselineFromTop - 13);
    return overlapX > 4 && overlapY > 4;
  });
  check('no mask over the innocent order reference', !overlapsInnocent);
}

// ---------------------------------------------------------------------------
console.log('\nNumbers split into separate text fragments');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const size = 13;
  const drawParts = (parts: string[], y: number) => {
    let x = 50;
    for (const part of parts) {
      page.drawText(part, { x, y, size, font });
      x += font.widthOfTextAtSize(part, size);
    }
    return x;
  };
  // Label, prefix and groups as separate fragments with real spaces.
  const end1 = drawParts(['Mobile: ', '+91 ', '98765 ', '43210'], 780);
  // Digit groups with no spaces in the document at all.
  const start2 = 50 + font.widthOfTextAtSize('Phone ', size);
  const end2 = drawParts(['Phone ', '98', '765', '43', '210'], 740);
  // One fragment per digit.
  const start3 = 50 + font.widthOfTextAtSize('Call ', size);
  const end3 = drawParts(['Call ', ...'9876543210'.split('')], 700);

  const { pageText, detections } = await scan(await doc.save());
  const mobiles = detections.filter((d) => d.type === 'mobile');
  check('fragmented mobiles all detected', mobiles.length === 3,
    `text=${JSON.stringify(pageText.text)} found=${JSON.stringify(mobiles.map((m) => m.value))}`);
  const truths: Truth[] = [
    {
      type: 'mobile', value: '+91 98765 43210',
      x: 50 + font.widthOfTextAtSize('Mobile: ', size),
      width: end1 - (50 + font.widthOfTextAtSize('Mobile: ', size)),
      baselineFromTop: 842 - 780, size,
    },
    {
      type: 'mobile', value: '9876543210',
      x: start2, width: end2 - start2, baselineFromTop: 842 - 740, size,
    },
    {
      type: 'mobile', value: '9876543210',
      x: start3, width: end3 - start3, baselineFromTop: 842 - 700, size,
    },
  ];
  truths.forEach((truth, i) => {
    const det = mobiles[i];
    check(
      `fragmented case ${i + 1} box covers glyphs`,
      !!det && boxCoversTruth(det.box, truth),
      det ? JSON.stringify(det.box) : 'missing',
    );
  });
}

// ---------------------------------------------------------------------------
console.log('\nProportional-font labels (the shifted-box bug)');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const size = 13;
  const labels = ['IIIIIIIIII Mobile number is: ', 'WWWWWWWWWW Mobile: '];
  const truths: Truth[] = labels.map((label, i) => {
    const y = 780 - i * 40;
    page.drawText(label + '9876543210', { x: 50, y, size, font });
    return {
      type: 'mobile',
      value: '9876543210',
      x: 50 + font.widthOfTextAtSize(label, size),
      width: font.widthOfTextAtSize('9876543210', size),
      baselineFromTop: 842 - y,
      size,
    };
  });
  const { detections } = await scan(await doc.save());
  const mobiles = detections.filter((d) => d.type === 'mobile');
  check('both mobiles detected', mobiles.length === 2);
  truths.forEach((truth, i) => {
    check(
      `box aligned after ${i === 0 ? 'narrow-I' : 'wide-W'} label`,
      !!mobiles[i] && boxCoversTruth(mobiles[i].box, truth),
      mobiles[i] ? `box x=${mobiles[i].box?.x.toFixed(1)} truth x=${truth.x.toFixed(1)}` : 'missing',
    );
  });
}

// ---------------------------------------------------------------------------
console.log('\nMixed document, two columns');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const size = 12;
  const rows: [string, string, string, string][] = [
    ['Aadhaar: ', aadhaarSpaced, 'PAN: ', 'AAAPL1234C'],
    ['Mobile: ', '+91 98765 43210', 'Email: ', 'nitesh.babu@example.com'],
    ['IFSC: ', 'SBIN0123456', 'Card: ', '4111 1111 1111 1111'],
  ];
  const truths: Truth[] = [];
  const types = ['aadhaar', 'pan', 'mobile', 'email', 'ifsc', 'card'];
  rows.forEach(([l1, v1, l2, v2], i) => {
    const y = 780 - i * 36;
    page.drawText(l1 + v1, { x: 50, y, size, font });
    page.drawText(l2 + v2, { x: 330, y, size, font });
    truths.push(
      { type: types[i * 2], value: v1, x: 50 + font.widthOfTextAtSize(l1, size), width: font.widthOfTextAtSize(v1, size), baselineFromTop: 842 - y, size },
      { type: types[i * 2 + 1], value: v2, x: 330 + font.widthOfTextAtSize(l2, size), width: font.widthOfTextAtSize(v2, size), baselineFromTop: 842 - y, size },
    );
  });
  const { detections } = await scan(await doc.save());
  check('all six types found in two-column layout', detections.length === 6,
    JSON.stringify(detections.map((d) => `${d.type}:${d.value}`)));
  for (const truth of truths) {
    const det = detections.find((d) => d.type === truth.type);
    check(
      `${truth.type} box covers glyphs`,
      !!det && boxCoversTruth(det.box, truth),
      det ? `box x=${det.box?.x.toFixed(1)} truth x=${truth.x.toFixed(1)}` : 'missing',
    );
  }
}

// ---------------------------------------------------------------------------
console.log('\nRotated page');
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.setRotation({ type: 'degrees', angle: 90 });
  page.drawText('Mobile: 9876543210', { x: 50, y: 780, size: 13, font });
  const { detections, viewport } = await scan(await doc.save());
  const det = detections.find((d) => d.type === 'mobile');
  check('mobile detected on rotated page', !!det);
  check(
    'box lies inside the rotated page',
    !!det?.box &&
      det.box.x >= 0 &&
      det.box.y >= 0 &&
      det.box.x + det.box.width <= viewport.width + 1 &&
      det.box.y + det.box.height <= viewport.height + 1,
    det ? JSON.stringify(det.box) + ` viewport ${viewport.width}x${viewport.height}` : 'missing',
  );
}

// ---------------------------------------------------------------------------
console.log('\nBlur masking destroys the pixels');
{
  // Synthetic page image: white background, black digit-like bars.
  const width = 400;
  const height = 120;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const img = { data, width, height };
  for (let digit = 0; digit < 10; digit++) {
    const dx = 40 + digit * 32;
    for (let y = 35; y < 85; y++) {
      for (let x = dx; x < dx + 16; x++) {
        if (x % 8 < 5) {
          const i = (y * width + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  const region = { x: 32, y: 28, width: 336, height: 64 };
  const stats = () => {
    let min = 255;
    let sum = 0;
    let n = 0;
    for (let y = region.y; y < region.y + region.height; y++) {
      for (let x = region.x; x < region.x + region.width; x++) {
        const v = data[(y * width + x) * 4];
        min = Math.min(min, v);
        sum += v;
        n++;
      }
    }
    const mean = sum / n;
    let variance = 0;
    for (let y = region.y; y < region.y + region.height; y++) {
      for (let x = region.x; x < region.x + region.width; x++) {
        const v = data[(y * width + x) * 4];
        variance += (v - mean) ** 2;
      }
    }
    return { min, std: Math.sqrt(variance / n) };
  };
  const before = stats();
  blurRegion(img, region);
  const after = stats();
  check('blur removes near-black digit pixels', after.min > 90,
    `min before=${before.min} after=${after.min}`);
  check('blur collapses contrast (stddev down >75%)', after.std < before.std * 0.25,
    `std before=${before.std.toFixed(1)} after=${after.std.toFixed(1)}`);

  const img2 = {
    data: new Uint8ClampedArray(width * height * 4).fill(255),
    width,
    height,
  };
  blackRegion(img2, region);
  check('black style still available', img2.data[(60 * width + 100) * 4] === 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
