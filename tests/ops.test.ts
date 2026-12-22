// Functional tests for page operations, metadata, encryption and the
// workflow engine — run with: npm run test:ops
// (Node 22+ strips TypeScript types natively, so this runs as-is.)
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  deletePages,
  duplicatePages,
  extractPages,
  insertBlankPages,
  insertPagesFrom,
  mergePdfs,
  readMetadata,
  replacePages,
  reversePages,
  rotatePages,
  writeMetadata,
} from '../src/lib/ops.ts';
import { isEncryptedPdf, protectPdf, unlockPdf } from '../src/lib/security.ts';
import { parsePageSpec, runWorkflow } from '../src/lib/workflow.ts';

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

/** Build a PDF whose pages have distinct widths, so order is assertable. */
async function makePdf(widths: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  widths.forEach((w, i) => {
    const page = doc.addPage([w, 400]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: 200, size: 14, font });
  });
  return doc.save();
}

async function widthsOf(bytes: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
  return doc.getPages().map((p) => Math.round(p.getSize().width));
}

const eq = (a: number[], b: number[]) => JSON.stringify(a) === JSON.stringify(b);

const main = await makePdf([300, 310, 320, 330, 340]); // 5 pages
const other = await makePdf([500, 510]); // 2 pages

console.log('\nPage operations');
check('merge combines page counts', eq(await widthsOf(await mergePdfs([main, other])), [300, 310, 320, 330, 340, 500, 510]));
check('extract keeps selected pages in order', eq(await widthsOf(await extractPages(main, [3, 0])), [300, 330]));
check('delete removes selected pages', eq(await widthsOf(await deletePages(main, [1, 3])), [300, 320, 340]));
check('duplicate after original', eq(await widthsOf(await duplicatePages(main, [1], 'after')), [300, 310, 310, 320, 330, 340]));
check('duplicate at end', eq(await widthsOf(await duplicatePages(main, [0, 4], 'end')), [300, 310, 320, 330, 340, 300, 340]));
check('reverse flips order', eq(await widthsOf(await reversePages(main)), [340, 330, 320, 310, 300]));
{
  const blanked = await insertBlankPages(main, 2, 2);
  const widths = await widthsOf(blanked);
  check('insert 2 blank pages at position 3 (neighbour size)', widths.length === 7 && widths[2] === 320 && widths[3] === 320, JSON.stringify(widths));
}
check('insert pages from another PDF', eq(await widthsOf(await insertPagesFrom(main, other, [1], 1)), [300, 510, 310, 320, 330, 340]));
check('replace page range with other PDF pages', eq(await widthsOf(await replacePages(main, other, [0, 1], 1, 2)), [300, 500, 510, 330, 340]));
{
  const rotated = await rotatePages(main, [0], 90);
  const doc = await PDFDocument.load(rotated.slice());
  check('rotate sets page rotation', doc.getPage(0).getRotation().angle === 90 && doc.getPage(1).getRotation().angle === 0);
}

console.log('\nMetadata');
{
  const written = await writeMetadata(main, {
    title: 'Kavach Test',
    author: 'Nitesh Babu',
    subject: 'Testing',
    keywords: 'pdf, kavach',
  });
  const read = await readMetadata(written);
  check('metadata title/author round-trip', read.title === 'Kavach Test' && read.author === 'Nitesh Babu');
  check('metadata subject/keywords round-trip', read.subject === 'Testing' && read.keywords.includes('kavach'));
  check('metadata page count + version read', read.pageCount === 5 && /^\d+\.\d+$/.test(read.pdfVersion));
}

console.log('\nProtect / unlock (real AES-256 encryption)');
{
  const protectedBytes = await protectPdf(main, 'open123');
  check('protected PDF reports encrypted', await isEncryptedPdf(protectedBytes));
  let threw = false;
  try {
    await PDFDocument.load(protectedBytes.slice());
  } catch {
    threw = true;
  }
  check('protected PDF cannot be opened without password', threw);
  let wrongThrew = false;
  try {
    await unlockPdf(protectedBytes, 'wrong-password');
  } catch {
    wrongThrew = true;
  }
  check('wrong password is rejected', wrongThrew);
  const unlocked = await unlockPdf(protectedBytes, 'open123');
  check('unlock with correct password removes encryption', !(await isEncryptedPdf(unlocked)));
  check('unlocked PDF keeps all pages in order', eq(await widthsOf(unlocked), [300, 310, 320, 330, 340]));
}

console.log('\nWorkflow engine');
check('page spec parsing', eq(parsePageSpec('1, 3-5, 9', 6), [0, 2, 3, 4]));
{
  // 3-step chain on real bytes: merge two PDFs -> reverse -> watermark.
  const outputs = await runWorkflow(
    {
      id: 'test-chain',
      name: 'Test chain',
      steps: [
        { kind: 'merge', params: {} },
        { kind: 'reverse', params: {} },
        { kind: 'watermark', params: { text: 'DRAFT' } },
      ],
    },
    [main, other],
  );
  check('workflow merge+reverse+watermark produces one PDF', outputs.length === 1);
  check(
    'workflow result page order is merged then reversed',
    eq(await widthsOf(outputs[0]), [510, 500, 340, 330, 320, 310, 300]),
  );
}
{
  // Protect step inside a workflow, password supplied at run time.
  const outputs = await runWorkflow(
    {
      id: 'test-protect',
      name: 'Test protect',
      steps: [
        { kind: 'metadata-clean', params: {} },
        { kind: 'protect', params: {} },
      ],
    },
    [main],
    { password: 'wf-pass' },
  );
  check('workflow protect step encrypts output', await isEncryptedPdf(outputs[0]));
  const meta = await readMetadata(await unlockPdf(outputs[0], 'wf-pass'));
  check('workflow metadata-clean cleared author', meta.author === '');
}
{
  let threw = false;
  try {
    await runWorkflow(
      { id: 'x', name: 'x', steps: [{ kind: 'protect', params: {} }] },
      [main],
    );
  } catch {
    threw = true;
  }
  check('protect step without password fails loudly', threw);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
