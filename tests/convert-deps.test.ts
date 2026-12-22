// Round-trip tests for the spreadsheet/PowerPoint dependency changes in
// v6.1: SheetJS (xlsx) was removed because both of its high-severity
// advisories have no patched version on npm, so npm audit flagged every
// install. Spreadsheets now use src/lib/spreadsheet.ts (JSZip-based).
// image-size (via pptxgenjs) is pinned to the fixed 2.4.0 by overrides.
// Run with: node tests/convert-deps.test.ts
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { imageSize } from 'image-size';
import {
  parseCsv,
  readXlsx,
  rowsToCsv,
  writeXlsx,
} from '../src/lib/spreadsheet.ts';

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

/* Dependency guards: the vulnerable packages must stay gone/fixed. */
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
check('xlsx dependency removed', !('xlsx' in (pkg.dependencies ?? {})));
check(
  'image-size override pins fixed 2.x',
  String(pkg.overrides?.['image-size'] ?? '').includes('2.'),
  JSON.stringify(pkg.overrides),
);

/* XLSX write -> read round trip, multiple sheets, tricky strings. */
const sheets = [
  {
    name: 'Statement',
    rows: [
      ['Date', 'Description', 'Amount'],
      ['2026-12-01', 'Salary & bonus <December>', '1,25,000'],
      ['2026-12-02', 'UPI "groceries"', '-2,450'],
      ['2026-12-03', '  leading/trailing spaces  ', ''],
      ['2026-12-04', 'रुपये — unicode ₹', '500'],
    ],
  },
  { name: 'Second sheet', rows: [['A'], ['B']] },
];
const written = await writeXlsx(sheets);
check('writeXlsx produces a zip', written[0] === 0x50 && written[1] === 0x4b);
const readBack = await readXlsx(written);
check('two sheets read back', readBack.length === 2, `got ${readBack.length}`);
check('sheet names preserved', readBack[0].name === 'Statement' && readBack[1].name === 'Second sheet');
check(
  'cell values round-trip exactly',
  JSON.stringify(readBack[0].rows) === JSON.stringify(sheets[0].rows),
  JSON.stringify(readBack[0].rows),
);
check(
  'second sheet round-trips',
  JSON.stringify(readBack[1].rows) === JSON.stringify(sheets[1].rows),
);

/* Numeric cells (CSV -> Excel path) come back as numbers. */
const numeric = await readXlsx(
  await writeXlsx([{ name: 'N', rows: [['Item', 'Qty'], ['Pens', '42'], ['Price', '19.99']] }], {
    numericCells: true,
  }),
);
check('numeric cells preserved', numeric[0].rows[1][1] === '42' && numeric[0].rows[2][1] === '19.99',
  JSON.stringify(numeric[0].rows));

/* Reading a file shaped like real Excel output: shared strings with
   rich-text runs, inline strings, booleans, formula cached values,
   sparse cells, date and percent number formats. */
async function excelStyleFixture(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    'xl/sharedStrings.xml',
    `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="2"><si><t>Name</t></si><si><r><t>Rich </t></r><r><t>text &amp; more</t></r></si></sst>`,
  );
  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  );
  // Serial 46023 = 2026-01-01. Row 2 is sparse (no B cell).
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>` +
      `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Inline</t></is></c><c r="C1" t="b"><v>1</v></c></row>` +
      `<row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><f>SUM(1,2)</f><v>3</v></c></row>` +
      `<row r="3"><c r="A3" s="1"><v>46023</v></c><c r="B3" s="2"><v>0.125</v></c><c r="C3"><v>1234.5</v></c></row>` +
      `</sheetData></worksheet>`,
  );
  return zip.generateAsync({ type: 'uint8array' });
}
const fixture = await readXlsx(await excelStyleFixture());
check('Excel-style fixture: header row', JSON.stringify(fixture[0].rows[0]) === JSON.stringify(['Name', 'Inline', 'TRUE']), JSON.stringify(fixture[0].rows[0]));
check('Excel-style fixture: rich text + sparse + formula cache', JSON.stringify(fixture[0].rows[1]) === JSON.stringify(['Rich text & more', '', '3']), JSON.stringify(fixture[0].rows[1]));
check('Excel-style fixture: date + percent + number', JSON.stringify(fixture[0].rows[2]) === JSON.stringify(['2026-01-01', '12.5%', '1234.5']), JSON.stringify(fixture[0].rows[2]));

/* CSV round trip + delimiter detection. */
const csvRows = [
  ['Name', 'Note', 'Amount'],
  ['Asha', 'paid, in full', '100'],
  ['Ravi', 'said "done"\nthen left', '200'],
];
check('CSV round-trip', JSON.stringify(parseCsv(rowsToCsv(csvRows))) === JSON.stringify(csvRows));
check('semicolon CSV detected', JSON.stringify(parseCsv('a;b\n1;2')) === JSON.stringify([['a', 'b'], ['1', '2']]));
check('CSV -> XLSX -> rows', JSON.stringify((await readXlsx(await writeXlsx([{ name: 'C', rows: parseCsv('x,y\n1,2') }], { numericCells: true })))[0].rows) === JSON.stringify([['x', 'y'], ['1', '2']]));

/* PowerPoint generation with an image still works after the
   image-size override (PDF to PowerPoint path). */
// 1x1 transparent PNG.
const pngDataUrl =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
const pptx = new PptxGenJS();
pptx.defineLayout({ name: 'kavach', width: 13.33, height: 7.5 });
pptx.layout = 'kavach';
const slide = pptx.addSlide();
slide.addImage({ data: pngDataUrl, x: 1, y: 1, w: 4, h: 3 });
slide.addNotes('Page text');
const pptxOut = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
const pptxZip = await JSZip.loadAsync(pptxOut);
check('pptx generated with slide', !!pptxZip.file('ppt/slides/slide1.xml'));
check(
  'pptx embeds the image',
  Object.keys(pptxZip.files).some((n) => n.startsWith('ppt/media/')),
  Object.keys(pptxZip.files).join(','),
);

/* image-size fixed version parses a PNG header. */
const pngBytes = Buffer.from(pngDataUrl.split(',')[1], 'base64');
const dims = imageSize(pngBytes);
check('image-size reads PNG dimensions', dims.width === 1 && dims.height === 1, JSON.stringify(dims));

console.log(`\nconvert-deps: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
