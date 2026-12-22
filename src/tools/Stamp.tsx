import { useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { baseName, downloadBytes, formatBytes } from '../lib/files';

type Position = 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';

const POSITIONS: { value: Position; label: string }[] = [
  { value: 'bottom-center', label: 'Bottom centre' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'top-center', label: 'Top centre' },
  { value: 'top-right', label: 'Top right' },
];

export function PageNumbersTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [position, setPosition] = useState<Position>('bottom-center');
  const [format, setFormat] = useState<'plain' | 'ofTotal'>('plain');
  const [startAt, setStartAt] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const doc = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const total = doc.getPageCount();
      doc.getPages().forEach((page, i) => {
        const { width, height } = page.getSize();
        const label =
          format === 'plain'
            ? String(startAt + i)
            : `${startAt + i} of ${startAt + total - 1}`;
        const size = 11;
        const textWidth = font.widthOfTextAtSize(label, size);
        const margin = 36;
        let x = (width - textWidth) / 2;
        if (position.endsWith('right')) x = width - margin - textWidth;
        if (position.endsWith('left')) x = margin;
        const y = position.startsWith('top') ? height - margin : margin - 6;
        page.drawText(label, { x, y, size, font, color: rgb(0.25, 0.25, 0.25) });
      });
      downloadBytes(await doc.save(), `${baseName(loaded.file.name)}-numbered.pdf`);
      setDone(`Page numbers added to ${total} pages. Download started.`);
    } catch {
      setError('Could not process this PDF. It may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Add page numbers"
      description="Stamp page numbers on every page, in the position and format you choose."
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
          <div className="flex flex-wrap gap-6">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">Position</span>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as Position)}
                className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
              >
                {POSITIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">Format</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'plain' | 'ofTotal')}
                className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
              >
                <option value="plain">1, 2, 3…</option>
                <option value="ofTotal">1 of 10</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">Start at</span>
              <input
                type="number"
                min={0}
                value={startAt}
                onChange={(e) => setStartAt(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
              />
            </label>
          </div>
          {loaded?.thumbnails[0] && (
            <img src={loaded.thumbnails[0]} alt="First page preview" className="h-48 w-auto rounded-lg shadow" />
          )}
          <PrimaryButton icon="download" onClick={apply} disabled={busy || !loaded}>
            {busy ? 'Working…' : 'Add numbers & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

export function WatermarkTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.18);
  const [angle, setAngle] = useState(45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded || !text.trim()) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const doc = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        // Scale the text so it spans most of the page width.
        const targetWidth = width * 0.8;
        const unitWidth = font.widthOfTextAtSize(text, 100);
        const size = Math.min(120, (targetWidth / unitWidth) * 100);
        const textWidth = font.widthOfTextAtSize(text, size);
        page.drawText(text, {
          x: width / 2 - textWidth / 2,
          y: height / 2 - size / 3,
          size,
          font,
          color: rgb(0.45, 0.45, 0.45),
          opacity,
          rotate: degrees(angle),
        });
      }
      downloadBytes(await doc.save(), `${baseName(loaded.file.name)}-watermarked.pdf`);
      setDone(`Watermark added to ${doc.getPageCount()} pages. Download started.`);
    } catch {
      setError('Could not process this PDF. It may be protected. Note: watermark text must use Latin characters.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Add watermark"
      description="Stamp diagonal watermark text across every page — CONFIDENTIAL, DRAFT, your name, anything."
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
          <label className="block max-w-md">
            <span className="mb-1.5 block text-sm font-medium text-neutral-200">Watermark text</span>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={40}
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
            />
          </label>
          <div className="flex flex-wrap gap-8">
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Opacity
              <input
                type="range"
                min={0.05}
                max={0.6}
                step={0.01}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-36"
              />
              <span className="w-12 text-neutral-400">{Math.round(opacity * 100)}%</span>
            </label>
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Angle
              <input
                type="range"
                min={-60}
                max={60}
                step={5}
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="w-36"
              />
              <span className="w-12 text-neutral-400">{angle}°</span>
            </label>
          </div>
          <PrimaryButton icon="download" onClick={apply} disabled={busy || !loaded || !text.trim()}>
            {busy ? 'Working…' : 'Add watermark & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
