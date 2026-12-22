import { useState } from 'react';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { baseName, downloadBlob, downloadBytes, formatBytes } from '../lib/files';
import { docxToPdf, pdfToDocx } from '../lib/browserOps';

export function OfficeToPdfTool({ onBack }: { onBack: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const convert = async () => {
    if (!file) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const bytes = await docxToPdf(file);
      downloadBytes(bytes, `${baseName(file.name)}.pdf`);
      setDone('Converted to PDF. Download started.');
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : 'Could not convert that file. Make sure it is a .docx document.',
      );
    } finally { setBusy(false); }
  };

  return (
    <ToolShell
      title="Word to PDF"
      description="Convert a .docx document into a clean PDF, entirely in your browser. Honest note: this is a basic conversion — headings, paragraphs, lists and table text carry over, but exact layout, fonts and images are approximated. Excel and PowerPoint files are not supported."
      onBack={onBack}
    >
      {!file ? (
        <DropZone
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          label="Drop a .docx file"
          hint="Word documents (.docx). Converted here, on your device."
          onFiles={(f) => setFile(f[0])}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">{formatBytes(file.size)}</span>
            <GhostButton onClick={() => { setFile(null); setDone(null); }}>Choose another</GhostButton>
          </div>
          <PrimaryButton icon="download" onClick={convert} disabled={busy}>
            {busy ? 'Converting…' : 'Convert to PDF & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

export function PdfToWordTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const convert = async () => {
    if (!loaded) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const blob = await pdfToDocx(loaded.bytes);
      downloadBlob(blob, `${baseName(loaded.file.name)}.docx`);
      setDone('Converted to Word. Download started.');
    } catch {
      setError('Conversion failed. The file may be protected or scanned.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell
      title="PDF to Word"
      description="Turn a PDF into an editable .docx. Honest note: the words carry over page by page, but original layout, columns, images and tables are approximated — this is for editing text, not cloning design. Scanned PDFs have no text to extract."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}{loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
            </span>
            <GhostButton onClick={() => { setFile(null); setDone(null); }}>Choose another</GhostButton>
          </div>
          {loaded?.thumbnails[0] && (
            <img src={loaded.thumbnails[0]} alt="First page preview" className="h-48 w-auto rounded-lg shadow" />
          )}
          <PrimaryButton icon="download" onClick={convert} disabled={busy || !loaded}>
            {busy ? 'Converting…' : 'Convert to Word & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
