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
import { extractPageText, renderPage } from '../lib/pdf';
import {
  baseName,
  canvasToBlob,
  downloadBlob,
  downloadBytes,
  downloadZip,
  formatBytes,
  loadImage,
} from '../lib/files';

const QUALITY_PRESETS = [
  { label: 'High quality', scale: 2, quality: 0.85, hint: 'Best for printing' },
  { label: 'Balanced', scale: 1.5, quality: 0.7, hint: 'Good for sharing' },
  { label: 'Smallest', scale: 1, quality: 0.5, hint: 'Best for email / uploads' },
] as const;

export function CompressPdfTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [preset, setPreset] = useState(1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ before: number; after: number } | null>(null);

  const compress = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const { scale, quality } = QUALITY_PRESETS[preset];
      const out = await PDFDocument.create();
      for (let p = 1; p <= loaded.pageCount; p++) {
        setProgress(`Compressing page ${p} of ${loaded.pageCount}…`);
        const page = await loaded.doc.getPage(p);
        const viewport = page.getViewport({ scale: 1 });
        const canvas = await renderPage(loaded.doc, p, scale);
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        const img = await out.embedJpg(await blob.arrayBuffer());
        const newPage = out.addPage([viewport.width, viewport.height]);
        newPage.drawImage(img, {
          x: 0,
          y: 0,
          width: viewport.width,
          height: viewport.height,
        });
      }
      const bytes = await out.save();
      downloadBytes(bytes, `${baseName(loaded.file.name)}-compressed.pdf`);
      setResult({ before: loaded.file.size, after: bytes.length });
    } catch {
      setError('Compression failed. The file may be protected.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <ToolShell
      title="Compress PDF"
      description="Shrink a PDF by re-encoding its pages as optimised images. Note: text becomes part of the image, so it is no longer selectable — use this for scanned or image-heavy files."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to compress" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
            </span>
            <GhostButton onClick={() => { setFile(null); setResult(null); }}>Choose another</GhostButton>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUALITY_PRESETS.map((p, i) => (
              <button
                key={p.label}
                onClick={() => setPreset(i)}
                className={`rounded-xl px-4 py-2.5 text-left transition ${
                  preset === i
                    ? 'bg-emerald-500 text-white'
                    : 'border border-white/15 bg-white/[0.04] text-neutral-100 hover:border-white/30'
                }`}
              >
                <span className="block text-sm font-semibold">{p.label}</span>
                <span className={`block text-xs ${preset === i ? 'text-neutral-400' : 'text-neutral-500'}`}>
                  {p.hint}
                </span>
              </button>
            ))}
          </div>
          <PrimaryButton icon="download" onClick={compress} disabled={busy || !loaded}>
            {busy ? progress || 'Compressing…' : 'Compress & download'}
          </PrimaryButton>
          {result && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
              {formatBytes(result.before)} → <strong>{formatBytes(result.after)}</strong>
              {result.after < result.before
                ? ` (${Math.round((1 - result.after / result.before) * 100)}% smaller)`
                : ' — this file was already well optimised, so it did not shrink. Try a stronger setting.'}
            </div>
          )}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

export function PdfToImagesTool({ onBack, initialFile, initialFormat }: { onBack: () => void; initialFile?: File | null; initialFormat?: string }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>(initialFormat === 'image/png' ? 'image/png' : 'image/jpeg');
  const [scale, setScale] = useState(2);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const convert = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const ext = format === 'image/jpeg' ? 'jpg' : 'png';
      const name = baseName(loaded.file.name);
      const files: { name: string; blob: Blob }[] = [];
      for (let p = 1; p <= loaded.pageCount; p++) {
        setProgress(`Rendering page ${p} of ${loaded.pageCount}…`);
        const canvas = await renderPage(loaded.doc, p, scale);
        const blob = await canvasToBlob(canvas, format, 0.92);
        files.push({
          name: `${name}-page-${String(p).padStart(3, '0')}.${ext}`,
          blob,
        });
      }
      if (files.length === 1) downloadBlob(files[0].blob, files[0].name);
      else await downloadZip(files, `${name}-images.zip`);
      setDone(`Converted ${files.length} page(s) to ${ext.toUpperCase()}.`);
    } catch {
      setError('Conversion failed. The file may be protected.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <ToolShell
      title="PDF to images"
      description="Render every page as a JPG or PNG image. Multiple pages download as a ZIP."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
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
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex gap-2">
              {(
                [
                  ['image/jpeg', 'JPG'],
                  ['image/png', 'PNG'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setFormat(value)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    format === value
                      ? 'bg-emerald-500 text-white'
                      : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Resolution
              <input
                type="range"
                min={1}
                max={4}
                step={0.5}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-36"
              />
              <span className="w-16 text-neutral-400">{Math.round(scale * 72)} DPI</span>
            </label>
          </div>
          {loaded && loaded.thumbnails[0] && (
            <img src={loaded.thumbnails[0]} alt="First page preview" className="h-48 w-auto rounded-lg shadow" />
          )}
          <PrimaryButton icon="download" onClick={convert} disabled={busy || !loaded}>
            {busy ? progress || 'Converting…' : 'Convert & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

const PAGE_SIZES = [
  { label: 'Fit image', value: 'fit' },
  { label: 'A4', value: 'a4' },
  { label: 'Letter', value: 'letter' },
] as const;

export function ImagesToPdfTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [previews, setPreviews] = useState<string[]>(() => (initialFiles ?? []).map((f) => URL.createObjectURL(f)));
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]['value']>('a4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const addFiles = (incoming: File[]) => {
    const images = incoming.filter((f) => f.type.startsWith('image/'));
    setFiles((prev) => [...prev, ...images]);
    setPreviews((prev) => [...prev, ...images.map((f) => URL.createObjectURL(f))]);
    setDone(null);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= files.length) return;
    const nf = [...files];
    const np = [...previews];
    [nf[idx], nf[target]] = [nf[target], nf[idx]];
    [np[idx], np[target]] = [np[target], np[idx]];
    setFiles(nf);
    setPreviews(np);
  };

  const build = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const doc = await PDFDocument.create();
      for (const file of files) {
        const img = await loadImage(file);
        // Re-encode through canvas so PNG/WebP/JPG all embed uniformly as JPEG.
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
        const embedded = await doc.embedJpg(await blob.arrayBuffer());

        if (pageSize === 'fit') {
          const page = doc.addPage([img.naturalWidth, img.naturalHeight]);
          page.drawImage(embedded, {
            x: 0,
            y: 0,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        } else {
          const [pw, ph] = pageSize === 'a4' ? [595.28, 841.89] : [612, 792];
          const landscape = img.naturalWidth > img.naturalHeight;
          const [w, h] = landscape ? [ph, pw] : [pw, ph];
          const page = doc.addPage([w, h]);
          const margin = 36;
          const scale = Math.min(
            (w - margin * 2) / img.naturalWidth,
            (h - margin * 2) / img.naturalHeight,
          );
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          page.drawImage(embedded, {
            x: (w - dw) / 2,
            y: (h - dh) / 2,
            width: dw,
            height: dh,
          });
        }
      }
      const bytes = await doc.save();
      downloadBytes(bytes, 'images.pdf');
      setDone(`Created a ${files.length}-page PDF (${formatBytes(bytes.length)}).`);
    } catch {
      setError('One of the images could not be read. JPG, PNG and WebP are supported.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Images to PDF"
      description="Turn photos or scans into a single PDF, one image per page, in the order shown."
      onBack={onBack}
    >
      <DropZone
        accept="image/*"
        multiple
        label="Drop images"
        hint="JPG, PNG or WebP — drag & drop, or click to browse"
        onFiles={addFiles}
      />
      {files.length > 0 && (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {files.map((file, i) => (
              <div key={`${file.name}-${i}`} className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                <img src={previews[i]} alt={file.name} className="h-32 w-full rounded object-cover" />
                <p className="mt-2 truncate text-xs text-neutral-400">{i + 1}. {file.name}</p>
                <div className="mt-1 flex gap-1">
                  <button onClick={() => move(i, -1)} disabled={i === 0} className="rounded-lg px-2 py-1 text-sm text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move earlier">←</button>
                  <button onClick={() => move(i, 1)} disabled={i === files.length - 1} className="rounded-lg px-2 py-1 text-sm text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move later">→</button>
                  <button
                    onClick={() => {
                      setFiles(files.filter((_, j) => j !== i));
                      setPreviews(previews.filter((_, j) => j !== i));
                    }}
                    className="ml-auto rounded-lg px-2 py-1 text-sm text-red-400 transition hover:bg-white/[0.08]"
                    aria-label="Remove"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-neutral-200">Page size</span>
            <div className="flex gap-2">
              {PAGE_SIZES.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setPageSize(p.value)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    pageSize === p.value
                      ? 'bg-emerald-500 text-white'
                      : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <PrimaryButton onClick={build} disabled={busy}>
              {busy ? 'Building…' : `Create PDF (${files.length} page${files.length > 1 ? 's' : ''})`}
            </PrimaryButton>
            <GhostButton onClick={() => { setFiles([]); setPreviews([]); }}>Clear all</GhostButton>
          </div>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

export function ExtractTextTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [pages, setPages] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const extract = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    try {
      const out: string[] = [];
      for (let p = 1; p <= loaded.pageCount; p++) {
        const page = await extractPageText(loaded.doc, p);
        out.push(page.text.trim());
      }
      setPages(out);
      if (out.every((t) => t.length === 0)) {
        setError('No embedded text found. This looks like a scanned PDF — text extraction needs OCR, which this tool does not do.');
      }
    } catch {
      setError('Text extraction failed. The file may be protected.');
    } finally {
      setBusy(false);
    }
  };

  const fullText = pages
    ? pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n')
    : '';

  return (
    <ToolShell
      title="Extract text"
      description="Pull the embedded text out of a PDF, page by page. Works on digital PDFs; scanned pages have no embedded text to extract."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
            </span>
            <GhostButton onClick={() => { setFile(null); setPages(null); }}>Choose another</GhostButton>
          </div>
          {!pages && (
            <PrimaryButton onClick={extract} disabled={busy || !loaded}>
              {busy ? 'Extracting…' : 'Extract text'}
            </PrimaryButton>
          )}
          {pages && (
            <>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton
                  onClick={async () => {
                    await navigator.clipboard.writeText(fullText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? 'Copied ✓' : 'Copy all text'}
                </PrimaryButton>
                <GhostButton
                  onClick={() =>
                    downloadBlob(
                      new Blob([fullText], { type: 'text/plain;charset=utf-8' }),
                      `${baseName(file.name)}.txt`,
                    )
                  }
                >
                  Download .txt
                </GhostButton>
              </div>
              <div className="space-y-4">
                {pages.map((text, i) => (
                  <div key={i} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      Page {i + 1}
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-100">
                      {text || <span className="italic text-neutral-500">(no text on this page)</span>}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
