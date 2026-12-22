import { useRef, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  FileChip,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import { baseName, downloadBlob, downloadBytes } from '../lib/files';
import { extractPageText, loadPdf, renderPage } from '../lib/pdf';
import { pagesToMarkdown } from '../lib/markdown';
import {
  pageToRows,
  pagesToPptx,
  parsePptx,
  readSpreadsheet,
  rowsToXlsx,
  sheetsToPdf,
  slidesToPdf,
} from '../lib/convertExtra';
import { repairPdf } from '../lib/ops';
import { PDFDocument } from 'pdf-lib';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';
const noteClass = 'text-sm leading-relaxed text-neutral-400';

function useFileTool() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = async (fn: (file: File) => Promise<string>, fallback: string) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone(await fn(file));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  return { file, setFile, busy, error, done, run };
}

function FileStep({
  tool,
  accept,
  label,
  hint,
  actionLabel,
  onAction,
}: {
  tool: ReturnType<typeof useFileTool>;
  accept: string;
  label: string;
  hint: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="space-y-5">
      {!tool.file ? (
        <DropZone
          accept={accept}
          onFiles={(files) => tool.setFile(files[0])}
          label={label}
          hint={hint}
        />
      ) : (
        <>
          <FileChip file={tool.file} />
          <div className="flex flex-wrap gap-3">
            <PrimaryButton icon="download" onClick={onAction} disabled={tool.busy}>
              {tool.busy ? 'Working…' : actionLabel}
            </PrimaryButton>
            <GhostButton
              icon="refresh"
              onClick={() => tool.setFile(null)}
              disabled={tool.busy}
            >
              Choose another file
            </GhostButton>
          </div>
        </>
      )}
      {tool.done && <p className="text-sm font-medium text-emerald-300">{tool.done}</p>}
      <ErrorNote message={tool.error} />
    </div>
  );
}

/* ---------------- PDF → Markdown ---------------- */

export function PdfToMarkdownTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const tool = useFileTool();
  if (initialFile && !tool.file) tool.setFile(initialFile);
  const [preview, setPreview] = useState('');
  return (
    <ToolShell
      title="PDF to Markdown"
      description="Turn a PDF into clean Markdown for notes, Obsidian or Notion. Headings are detected from font size, lists stay lists, and column layouts become tables. Scanned PDFs need OCR first."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".pdf,application/pdf"
        label="Drop a PDF"
        hint="Articles, reports and chapters convert best."
        actionLabel="Convert to Markdown"
        onAction={() =>
          tool.run(async (file) => {
            const { doc } = await loadPdf(file);
            const pages = [];
            for (let p = 1; p <= doc.numPages; p++) {
              pages.push(await extractPageText(doc, p));
            }
            const md = pagesToMarkdown(pages, baseName(file.name));
            setPreview(md);
            downloadBlob(
              new Blob([md], { type: 'text/markdown;charset=utf-8' }),
              `${baseName(file.name)}.md`,
            );
            return `Converted ${doc.numPages} pages. Download started.`;
          }, 'Could not read that PDF.')
        }
      />
      {preview && (
        <textarea
          value={preview}
          readOnly
          rows={16}
          className={`${inputClass} mt-6 resize-y font-mono text-sm leading-relaxed`}
        />
      )}
    </ToolShell>
  );
}

/* ---------------- PDF → PowerPoint ---------------- */

export function PdfToPptxTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const tool = useFileTool();
  if (initialFile && !tool.file) tool.setFile(initialFile);
  return (
    <ToolShell
      title="PDF to PowerPoint"
      description="One slide per page, with the page rendered exactly as it looks and the extracted text placed in the speaker notes. Honest note: slides are page images, not editable text boxes — that is what keeps the layout intact."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".pdf,application/pdf"
        label="Drop a PDF"
        hint="Each page becomes one 16:9 slide."
        actionLabel="Convert to PowerPoint"
        onAction={() =>
          tool.run(async (file) => {
            const { doc } = await loadPdf(file);
            const pages = [];
            for (let p = 1; p <= doc.numPages; p++) {
              const canvas = await renderPage(doc, p, 1.8);
              const text = (await extractPageText(doc, p)).text;
              pages.push({
                imageDataUrl: canvas.toDataURL('image/jpeg', 0.88),
                width: canvas.width,
                height: canvas.height,
                text,
              });
            }
            const blob = await pagesToPptx(pages);
            downloadBlob(blob, `${baseName(file.name)}.pptx`);
            return `Converted ${doc.numPages} pages to slides. Download started.`;
          }, 'Could not read that PDF.')
        }
      />
    </ToolShell>
  );
}

/* ---------------- PDF → Excel ---------------- */

export function PdfToExcelTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const tool = useFileTool();
  if (initialFile && !tool.file) tool.setFile(initialFile);
  return (
    <ToolShell
      title="PDF to Excel"
      description="Pull tables and text rows out of a PDF into a spreadsheet, one sheet per page. Works best on statements and simple ruled tables; complex merged-cell layouts will need tidying in Excel."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".pdf,application/pdf"
        label="Drop a PDF"
        hint="Bank statements, marksheets, price lists."
        actionLabel="Convert to Excel"
        onAction={() =>
          tool.run(async (file) => {
            const { doc } = await loadPdf(file);
            const sheets = [];
            for (let p = 1; p <= doc.numPages; p++) {
              const page = await extractPageText(doc, p);
              sheets.push({ name: `Page ${p}`, rows: pageToRows(page) });
            }
            const blob = await rowsToXlsx(sheets);
            downloadBlob(blob, `${baseName(file.name)}.xlsx`);
            const rows = sheets.reduce((a, s) => a + s.rows.length, 0);
            return `Extracted ${rows} rows across ${doc.numPages} sheets. Download started.`;
          }, 'Could not read that PDF.')
        }
      />
    </ToolShell>
  );
}

/* ---------------- PowerPoint → PDF ---------------- */

export function PptxToPdfTool({ onBack }: { onBack: () => void }) {
  const tool = useFileTool();
  return (
    <ToolShell
      title="PowerPoint to PDF"
      description="Convert a .pptx presentation into a PDF, one page per slide, with slide text and images carried over. Honest note: layout is approximated — exact positions, fonts and animations do not survive, but the content does."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        label="Drop a PowerPoint file"
        hint=".pptx only — older .ppt files are not supported."
        actionLabel="Convert to PDF"
        onAction={() =>
          tool.run(async (file) => {
            const slides = await parsePptx(file);
            if (slides.length === 0) {
              throw new Error('No slides found in that file. Is it a .pptx?');
            }
            const bytes = await slidesToPdf(slides);
            downloadBytes(bytes, `${baseName(file.name)}.pdf`);
            return `Converted ${slides.length} slides. Download started.`;
          }, 'Could not read that presentation.')
        }
      />
    </ToolShell>
  );
}

/* ---------------- Excel → PDF ---------------- */

export function XlsxToPdfTool({ onBack }: { onBack: () => void }) {
  const tool = useFileTool();
  return (
    <ToolShell
      title="Excel to PDF"
      description="Render a spreadsheet as formatted tables in a PDF — header row styled, columns sized to content, long sheets paginated with the header repeated. Works with .xlsx and .csv."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        label="Drop a spreadsheet"
        hint=".xlsx or .csv, any number of sheets."
        actionLabel="Convert to PDF"
        onAction={() =>
          tool.run(async (file) => {
            const sheets = await readSpreadsheet(file);
            const bytes = await sheetsToPdf(sheets);
            downloadBytes(bytes, `${baseName(file.name)}.pdf`);
            return `Converted ${sheets.length} sheet${sheets.length === 1 ? '' : 's'}. Download started.`;
          }, 'Could not read that spreadsheet.')
        }
      />
    </ToolShell>
  );
}

/* ---------------- HTML → PDF ---------------- */

export function HtmlToPdfTool({ onBack }: { onBack: () => void }) {
  const [html, setHtml] = useState(
    '<h1>Invoice</h1>\n<p>Thank you for your business.</p>\n<table border="1" cellpadding="8">\n  <tr><th>Item</th><th>Amount</th></tr>\n  <tr><td>Design work</td><td>₹12,000</td></tr>\n</table>',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const convert = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const frame = frameRef.current;
      if (!frame) throw new Error('Preview frame missing.');
      // Sandbox: scripts disabled, and a CSP that blocks every external
      // resource so nothing in the markup can phone home.
      const csp =
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:\">";
      const docHtml = `<!doctype html><html><head><meta charset="utf-8">${csp}<style>body{font-family:Arial,sans-serif;color:#111;margin:32px;line-height:1.5}table{border-collapse:collapse}</style></head><body>${html}</body></html>`;
      await new Promise<void>((resolve) => {
        frame.onload = () => resolve();
        frame.srcdoc = docHtml;
      });
      await new Promise((r) => setTimeout(r, 350));
      const body = frame.contentDocument?.body;
      if (!body) throw new Error('Could not render that HTML.');
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(body, {
        backgroundColor: '#ffffff',
        scale: 2,
        logging: false,
      });
      const doc = await PDFDocument.create();
      const pageW = 595.28;
      const pageH = 841.89;
      const imgW = pageW - 72;
      const scale = imgW / canvas.width;
      const sliceH = Math.floor((pageH - 72) / scale);
      let y = 0;
      let pages = 0;
      while (y < canvas.height) {
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = Math.min(sliceH, canvas.height - y);
        slice
          .getContext('2d')!
          .drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
        const jpg = await new Promise<Blob | null>((res) =>
          slice.toBlob(res, 'image/jpeg', 0.9),
        );
        const img = await doc.embedJpg(await jpg!.arrayBuffer());
        const page = doc.addPage([pageW, pageH]);
        page.drawImage(img, {
          x: 36,
          y: pageH - 36 - slice.height * scale,
          width: imgW,
          height: slice.height * scale,
        });
        y += sliceH;
        pages++;
      }
      downloadBytes(await doc.save(), 'document.pdf');
      setDone(`Rendered into ${pages} page${pages === 1 ? '' : 's'}. Download started.`);
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : 'Could not render that HTML.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="HTML to PDF"
      description="Paste HTML or drop an .html file and get a PDF. The markup renders in a locked-down frame: scripts are disabled and external images, fonts and stylesheets are blocked, so nothing in the page can load from the network."
      onBack={onBack}
    >
      <div className="space-y-5">
        <DropZone
          accept=".html,.htm,text/html"
          onFiles={async (files) => setHtml(await files[0].text())}
          label="Drop an HTML file"
          hint="Or paste markup below."
        />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-neutral-200">
            HTML
          </span>
          <textarea
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            rows={12}
            spellCheck={false}
            className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
          />
        </label>
        <PrimaryButton icon="download" onClick={convert} disabled={busy || !html.trim()}>
          {busy ? 'Rendering…' : 'Convert to PDF'}
        </PrimaryButton>
        {done && <p className="text-sm font-medium text-emerald-300">{done}</p>}
        <ErrorNote message={error} />
        <p className={noteClass}>
          Inline styles work. Linked stylesheets, web fonts and remote images
          are blocked on purpose — embed images as data URLs if you need them.
        </p>
        <iframe
          ref={frameRef}
          title="HTML render frame"
          sandbox="allow-same-origin"
          className="pointer-events-none absolute -left-[9999px] top-0 h-[1200px] w-[820px] bg-white"
        />
      </div>
    </ToolShell>
  );
}

/* ---------------- Repair PDF ---------------- */

export function RepairPdfTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const tool = useFileTool();
  if (initialFile && !tool.file) tool.setFile(initialFile);
  const [report, setReport] = useState<string[]>([]);
  return (
    <ToolShell
      title="Repair PDF"
      description="Rebuild a damaged PDF: every recoverable page is copied into a fresh document with a clean structure. This fixes broken cross-reference tables and corrupt headers. It cannot invent content that is physically missing from the file."
      onBack={onBack}
    >
      <FileStep
        tool={tool}
        accept=".pdf,application/pdf"
        label="Drop the damaged PDF"
        hint="Files that refuse to open, or open with errors."
        actionLabel="Repair PDF"
        onAction={() =>
          tool.run(async (file) => {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const result = await repairPdf(bytes);
            setReport(result.notes);
            downloadBytes(result.bytes, `${baseName(file.name)}-repaired.pdf`);
            return `Recovered ${result.recovered} of ${result.total} pages. Download started.`;
          }, 'That file is too damaged to recover any pages from.')
        }
      />
      {report.length > 0 && (
        <ul className="mt-5 space-y-1.5">
          {report.map((line, i) => (
            <li key={i} className={noteClass}>
              {line}
            </li>
          ))}
        </ul>
      )}
    </ToolShell>
  );
}
