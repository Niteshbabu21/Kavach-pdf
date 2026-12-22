import { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { baseName, downloadBytes, downloadZip, formatBytes } from '../lib/files';

export function MergeTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...files];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setFiles(next);
  };

  const merge = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const out = await PDFDocument.create();
      let totalPages = 0;
      for (const file of files) {
        const src = await PDFDocument.load(await file.arrayBuffer(), {
          ignoreEncryption: true,
        });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
        totalPages += pages.length;
      }
      const bytes = await out.save();
      downloadBytes(bytes, 'merged.pdf');
      setDone(`Merged ${files.length} files into ${totalPages} pages (${formatBytes(bytes.length)}).`);
    } catch {
      setError('One of the files could not be read. Check that every file is a valid, unprotected PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Merge PDFs"
      description="Combine several PDFs into one document. Reorder them first — the merged file follows the order shown."
      onBack={onBack}
    >
      <DropZone
        accept="application/pdf"
        multiple
        label="Drop PDF files to merge"
        onFiles={(f) => {
          setFiles((prev) => [...prev, ...f]);
          setDone(null);
        }}
      />
      {files.length > 0 && (
        <div className="mt-6 space-y-2">
          {files.map((file, i) => (
            <div
              key={`${file.name}-${i}`}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-xs font-semibold text-neutral-200">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-neutral-50">{file.name}</span>
              <span className="shrink-0 text-neutral-400">{formatBytes(file.size)}</span>
              <div className="flex shrink-0 gap-1">
                <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded-lg px-2 py-1 text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move up">↑</button>
                <button onClick={() => move(i, 1)} disabled={i === files.length - 1} className="rounded-lg px-2 py-1 text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move down">↓</button>
                <button
                  onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  className="rounded-lg px-2 py-1 text-red-400 transition hover:bg-white/[0.08]"
                  aria-label="Remove"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3 pt-3">
            <PrimaryButton onClick={merge} disabled={busy || files.length < 2}>
              {busy ? 'Merging…' : `Merge ${files.length} PDFs`}
            </PrimaryButton>
            <GhostButton onClick={() => setFiles([])}>Clear all</GhostButton>
            {files.length < 2 && <span className="text-sm text-neutral-500">Add at least two PDFs.</span>}
          </div>
        </div>
      )}
      {done && <p className="mt-4 text-sm font-medium text-emerald-400">{done}</p>}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

/** Parse "1-3, 5, 8-10" into sorted unique 0-based page indices. */
export function parseRanges(input: string, pageCount: number): number[] | null {
  const result = new Set<number>();
  for (const part of input.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    const single = trimmed.match(/^(\d+)$/);
    if (range) {
      const from = Number(range[1]);
      const to = Number(range[2]);
      if (from < 1 || to > pageCount || from > to) return null;
      for (let p = from; p <= to; p++) result.add(p - 1);
    } else if (single) {
      const p = Number(single[1]);
      if (p < 1 || p > pageCount) return null;
      result.add(p - 1);
    } else {
      return null;
    }
  }
  return result.size > 0 ? [...result].sort((a, b) => a - b) : null;
}

export function SplitTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [mode, setMode] = useState<'ranges' | 'every'>('ranges');
  const [ranges, setRanges] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const split = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const src = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const name = baseName(loaded.file.name);
      if (mode === 'ranges') {
        const indices = parseRanges(ranges, loaded.pageCount);
        if (!indices) {
          setError(`Enter valid page ranges between 1 and ${loaded.pageCount}, e.g. 1-3, 5, 8-10.`);
          return;
        }
        const out = await PDFDocument.create();
        const pages = await out.copyPages(src, indices);
        pages.forEach((p) => out.addPage(p));
        downloadBytes(await out.save(), `${name}-pages.pdf`);
        setDone(`Extracted ${indices.length} page(s) into a new PDF.`);
      } else {
        const files: { name: string; blob: Blob }[] = [];
        for (let i = 0; i < loaded.pageCount; i++) {
          const out = await PDFDocument.create();
          const [page] = await out.copyPages(src, [i]);
          out.addPage(page);
          const bytes = await out.save();
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          files.push({
            name: `${name}-page-${String(i + 1).padStart(3, '0')}.pdf`,
            blob: new Blob([copy.buffer], { type: 'application/pdf' }),
          });
        }
        await downloadZip(files, `${name}-split.zip`);
        setDone(`Split into ${loaded.pageCount} single-page PDFs (ZIP).`);
      }
    } catch {
      setError('Something went wrong while splitting. The file may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Split PDF"
      description="Extract selected page ranges into a new PDF, or split every page into its own file."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to split" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
            </span>
            <GhostButton onClick={() => { setFile(null); setDone(null); }}>Choose another</GhostButton>
          </div>

          <div className="flex gap-2">
            {(
              [
                ['ranges', 'Extract page ranges'],
                ['every', 'Every page as its own PDF'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setMode(value)}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  mode === value
                    ? 'bg-emerald-500 text-white'
                    : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'ranges' && (
            <label className="block max-w-md">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">
                Pages to extract {loaded && `(1–${loaded.pageCount})`}
              </span>
              <input
                value={ranges}
                onChange={(e) => setRanges(e.target.value)}
                placeholder="e.g. 1-3, 5, 8-10"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none transition placeholder:text-neutral-500 focus:border-emerald-400"
              />
            </label>
          )}

          <PrimaryButton onClick={split} disabled={busy || !loaded}>
            {busy ? 'Working…' : mode === 'ranges' ? 'Extract pages' : 'Split all pages (ZIP)'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
