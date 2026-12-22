import { useEffect, useRef, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import {
  baseName,
  canvasToBlob,
  downloadBlob,
  downloadZip,
  formatBytes,
  loadImage,
} from '../lib/files';

interface ImageItem {
  file: File;
  preview: string;
  width: number;
  height: number;
}

function useImages(initialFiles?: File[]) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const add = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    const loaded: ImageItem[] = [];
    for (const file of images) {
      try {
        const img = await loadImage(file);
        loaded.push({
          file,
          preview: URL.createObjectURL(file),
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      } catch {
        // Skip unreadable files.
      }
    }
    setItems((prev) => [...prev, ...loaded]);
  };
  const seeded = useRef(false);
  useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && !seeded.current) {
      seeded.current = true;
      void add(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);
  return { items, setItems, add };
}

function ImageGrid({
  items,
  onRemove,
  results,
}: {
  items: ImageItem[];
  onRemove: (i: number) => void;
  results?: Record<number, string>;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {items.map((item, i) => (
        <div key={`${item.file.name}-${i}`} className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
          <img src={item.preview} alt={item.file.name} className="h-32 w-full rounded object-cover" />
          <p className="mt-2 truncate text-xs text-neutral-200">{item.file.name}</p>
          <p className="text-xs text-neutral-500">
            {item.width}×{item.height} · {formatBytes(item.file.size)}
          </p>
          {results?.[i] && <p className="text-xs font-medium text-emerald-400">{results[i]}</p>}
          <button
            onClick={() => onRemove(i)}
            className="mt-1 rounded-lg px-2 py-1 text-xs text-red-400 transition hover:bg-white/[0.08]"
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

async function processBatch(
  items: ImageItem[],
  transform: (img: HTMLImageElement, item: ImageItem) => { canvas: HTMLCanvasElement; type: string; quality?: number; ext: string },
): Promise<{ files: { name: string; blob: Blob }[]; notes: Record<number, string> }> {
  const files: { name: string; blob: Blob }[] = [];
  const notes: Record<number, string> = {};
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const img = await loadImage(item.file);
    const { canvas, type, quality, ext } = transform(img, item);
    const blob = await canvasToBlob(canvas, type, quality);
    files.push({ name: `${baseName(item.file.name)}.${ext}`, blob });
    const pct = Math.round((1 - blob.size / item.file.size) * 100);
    notes[i] =
      blob.size < item.file.size
        ? `→ ${formatBytes(blob.size)} (${pct}% smaller)`
        : `→ ${formatBytes(blob.size)}`;
  }
  return { files, notes };
}

async function deliver(files: { name: string; blob: Blob }[], zipName: string) {
  if (files.length === 1) downloadBlob(files[0].blob, files[0].name);
  else await downloadZip(files, zipName);
}

export function CompressImageTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const { items, setItems, add } = useImages(initialFiles);
  const [quality, setQuality] = useState(0.75);
  const [maxDim, setMaxDim] = useState(0); // 0 = keep original size
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [summary, setSummary] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      const { files, notes: n } = await processBatch(items, (img) => {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (maxDim > 0 && Math.max(w, h) > maxDim) {
          const s = maxDim / Math.max(w, h);
          w = Math.round(w * s);
          h = Math.round(h * s);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
        return { canvas, type: 'image/jpeg', quality, ext: 'jpg' };
      });
      await deliver(files, 'compressed-images.zip');
      setNotes(n);
      const before = items.reduce((s, i) => s + i.file.size, 0);
      const after = files.reduce((s, f) => s + f.blob.size, 0);
      setSummary(
        `${items.length} image(s): ${formatBytes(before)} → ${formatBytes(after)}` +
          (after < before ? ` (${Math.round((1 - after / before) * 100)}% smaller).` : '.'),
      );
    } catch {
      setError('Compression failed for one of the images.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Compress images"
      description="Reduce image file size with a quality slider. Output is JPG; add several images to process them in one batch."
      onBack={onBack}
    >
      <DropZone accept="image/*" multiple label="Drop images to compress" onFiles={add} />
      {items.length > 0 && (
        <div className="mt-6 space-y-5">
          <ImageGrid
            items={items}
            results={notes}
            onRemove={(i) => setItems(items.filter((_, j) => j !== i))}
          />
          <div className="flex flex-wrap gap-8">
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Quality
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-40"
              />
              <span className="w-12 text-neutral-400">{Math.round(quality * 100)}%</span>
            </label>
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Max dimension
              <select
                value={maxDim}
                onChange={(e) => setMaxDim(Number(e.target.value))}
                className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-neutral-50 outline-none focus:border-emerald-400"
              >
                <option value={0}>Original size</option>
                <option value={2560}>2560 px</option>
                <option value={1920}>1920 px</option>
                <option value={1280}>1280 px</option>
                <option value={800}>800 px</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <PrimaryButton onClick={run} disabled={busy}>
              {busy ? 'Compressing…' : `Compress ${items.length} image(s)`}
            </PrimaryButton>
            <GhostButton onClick={() => { setItems([]); setNotes({}); setSummary(null); }}>
              Clear all
            </GhostButton>
          </div>
          {summary && <p className="text-sm font-medium text-emerald-400">{summary}</p>}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

export function ResizeImageTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const { items, setItems, add } = useImages(initialFiles);
  const [mode, setMode] = useState<'percent' | 'pixels'>('percent');
  const [percent, setPercent] = useState(50);
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [keepAspect, setKeepAspect] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { files, notes: n } = await processBatch(items, (img, item) => {
        let w: number;
        let h: number;
        if (mode === 'percent') {
          w = Math.max(1, Math.round((img.naturalWidth * percent) / 100));
          h = Math.max(1, Math.round((img.naturalHeight * percent) / 100));
        } else if (keepAspect) {
          const s = Math.min(width / img.naturalWidth, height / img.naturalHeight);
          w = Math.max(1, Math.round(img.naturalWidth * s));
          h = Math.max(1, Math.round(img.naturalHeight * s));
        } else {
          w = width;
          h = height;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        const isPng = item.file.type === 'image/png';
        return {
          canvas,
          type: isPng ? 'image/png' : 'image/jpeg',
          quality: 0.92,
          ext: isPng ? 'png' : 'jpg',
        };
      });
      await deliver(files, 'resized-images.zip');
      setNotes(n);
    } catch {
      setError('Resize failed for one of the images.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Resize images"
      description="Scale images by percentage or to exact pixel dimensions. Batch supported."
      onBack={onBack}
    >
      <DropZone accept="image/*" multiple label="Drop images to resize" onFiles={add} />
      {items.length > 0 && (
        <div className="mt-6 space-y-5">
          <ImageGrid
            items={items}
            results={notes}
            onRemove={(i) => setItems(items.filter((_, j) => j !== i))}
          />
          <div className="flex gap-2">
            {(
              [
                ['percent', 'By percentage'],
                ['pixels', 'By pixels'],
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
          {mode === 'percent' ? (
            <label className="flex items-center gap-3 text-sm text-neutral-200">
              Scale
              <input
                type="range"
                min={5}
                max={200}
                step={5}
                value={percent}
                onChange={(e) => setPercent(Number(e.target.value))}
                className="w-48"
              />
              <span className="w-14 text-neutral-400">{percent}%</span>
            </label>
          ) : (
            <div className="flex flex-wrap items-end gap-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-neutral-200">Width (px)</span>
                <input
                  type="number"
                  min={1}
                  value={width}
                  onChange={(e) => setWidth(Math.max(1, Number(e.target.value) || 1))}
                  className="w-32 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-neutral-200">Height (px)</span>
                <input
                  type="number"
                  min={1}
                  value={height}
                  onChange={(e) => setHeight(Math.max(1, Number(e.target.value) || 1))}
                  className="w-32 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 pb-3 text-sm text-neutral-100">
                <input
                  type="checkbox"
                  checked={keepAspect}
                  onChange={(e) => setKeepAspect(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
                Keep aspect ratio (fit inside)
              </label>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <PrimaryButton onClick={run} disabled={busy}>
              {busy ? 'Resizing…' : `Resize ${items.length} image(s)`}
            </PrimaryButton>
            <GhostButton onClick={() => { setItems([]); setNotes({}); }}>Clear all</GhostButton>
          </div>
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

const FORMATS = [
  { label: 'JPG', type: 'image/jpeg', ext: 'jpg' },
  { label: 'PNG', type: 'image/png', ext: 'png' },
  { label: 'WebP', type: 'image/webp', ext: 'webp' },
] as const;

export function ConvertImageTool({ onBack, initialFiles, initialFormat }: { onBack: () => void; initialFiles?: File[]; initialFormat?: string }) {
  const { items, setItems, add } = useImages(initialFiles);
  const [format, setFormat] = useState<(typeof FORMATS)[number]>(FORMATS.find((f) => f.ext === initialFormat) ?? FORMATS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { files, notes: n } = await processBatch(items, (img) => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        if (format.type === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        return { canvas, type: format.type, quality: 0.92, ext: format.ext };
      });
      await deliver(files, `converted-${format.ext}.zip`);
      setNotes(n);
    } catch {
      setError('Conversion failed for one of the images.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Convert image format"
      description="Convert between JPG, PNG and WebP. Batch supported — several images download as a ZIP."
      onBack={onBack}
    >
      <DropZone accept="image/*" multiple label="Drop images to convert" onFiles={add} />
      {items.length > 0 && (
        <div className="mt-6 space-y-5">
          <ImageGrid
            items={items}
            results={notes}
            onRemove={(i) => setItems(items.filter((_, j) => j !== i))}
          />
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-200">Convert to</span>
            <div className="flex gap-2">
              {FORMATS.map((f) => (
                <button
                  key={f.ext}
                  onClick={() => setFormat(f)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    format.ext === f.ext
                      ? 'bg-emerald-500 text-white'
                      : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <PrimaryButton onClick={run} disabled={busy}>
              {busy ? 'Converting…' : `Convert ${items.length} image(s) to ${format.label}`}
            </PrimaryButton>
            <GhostButton onClick={() => { setItems([]); setNotes({}); }}>Clear all</GhostButton>
          </div>
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

export function CropImageTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [preview, setPreview] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [sel, setSel] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSel(null);
    setDone(null);
    if (!file) {
      setPreview(null);
      setNatural(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    loadImage(file).then((img) =>
      setNatural({ w: img.naturalWidth, h: img.naturalHeight }),
    );
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const fraction = (e: React.PointerEvent) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const cropRect =
    sel && natural
      ? {
          x: Math.round(Math.min(sel.x0, sel.x1) * natural.w),
          y: Math.round(Math.min(sel.y0, sel.y1) * natural.h),
          w: Math.round(Math.abs(sel.x1 - sel.x0) * natural.w),
          h: Math.round(Math.abs(sel.y1 - sel.y0) * natural.h),
        }
      : null;

  const run = async () => {
    if (!file || !cropRect || cropRect.w < 2 || cropRect.h < 2) return;
    setBusy(true);
    setError(null);
    try {
      const img = await loadImage(file);
      const canvas = document.createElement('canvas');
      canvas.width = cropRect.w;
      canvas.height = cropRect.h;
      canvas
        .getContext('2d')!
        .drawImage(img, cropRect.x, cropRect.y, cropRect.w, cropRect.h, 0, 0, cropRect.w, cropRect.h);
      const isPng = file.type === 'image/png';
      const blob = await canvasToBlob(canvas, isPng ? 'image/png' : 'image/jpeg', 0.95);
      downloadBlob(blob, `${baseName(file.name)}-cropped.${isPng ? 'png' : 'jpg'}`);
      setDone(`Cropped to ${cropRect.w}×${cropRect.h} px (${formatBytes(blob.size)}).`);
    } catch {
      setError('Crop failed. Try a different image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Crop image"
      description="Drag a rectangle over the part of the image you want to keep, then download the crop."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="image/*" label="Drop an image to crop" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {natural ? ` · ${natural.w}×${natural.h}` : ''}
            </span>
            <GhostButton onClick={() => setFile(null)}>Choose another</GhostButton>
          </div>
          {preview && (
            <div
              ref={boxRef}
              className="relative mx-auto w-fit max-w-full touch-none select-none overflow-hidden rounded-xl shadow-2xl"
              onPointerDown={(e) => {
                const f = fraction(e);
                setSel({ x0: f.x, y0: f.y, x1: f.x, y1: f.y });
              }}
              onPointerMove={(e) => {
                if (!sel) return;
                const f = fraction(e);
                setSel({ ...sel, x1: f.x, y1: f.y });
              }}
            >
              <img src={preview} alt="Crop preview" className="block max-h-[65vh] w-auto max-w-full" draggable={false} />
              {sel && (
                <div
                  className="pointer-events-none absolute border-2 border-emerald-400/40 bg-emerald-300/10"
                  style={{
                    left: `${Math.min(sel.x0, sel.x1) * 100}%`,
                    top: `${Math.min(sel.y0, sel.y1) * 100}%`,
                    width: `${Math.abs(sel.x1 - sel.x0) * 100}%`,
                    height: `${Math.abs(sel.y1 - sel.y0) * 100}%`,
                  }}
                />
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton icon="download" onClick={run} disabled={busy || !cropRect || cropRect.w < 2}>
              {busy ? 'Cropping…' : 'Crop & download'}
            </PrimaryButton>
            {cropRect && cropRect.w >= 2 && (
              <span className="text-sm text-neutral-400">
                Selection: {cropRect.w}×{cropRect.h} px
              </span>
            )}
            {!sel && <span className="text-sm text-neutral-500">Drag on the image to select.</span>}
          </div>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}
