import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { renderPage } from '../lib/pdf';
import { baseName, downloadBytes, formatBytes } from '../lib/files';

const SIG_W = 640;
const SIG_H = 220;

const TYPE_STYLES: { label: string; font: (size: number) => string }[] = [
  {
    label: 'Script',
    font: (s) => `italic 600 ${s}px "Segoe Script", "Brush Script MT", "Apple Chancery", cursive`,
  },
  {
    label: 'Handwritten',
    font: (s) => `italic 500 ${s}px "Comic Sans MS", "Segoe Print", cursive`,
  },
  {
    label: 'Classic',
    font: (s) => `italic 600 ${s}px Georgia, "Times New Roman", serif`,
  },
];

function trimCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d')!;
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return source;
  const pad = 8;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext('2d')!.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

export function SignPdfTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [ink, setInk] = useState<'#171717' | '#1e40af'>('#171717');
  const [typedName, setTypedName] = useState('');
  const [typeStyle, setTypeStyle] = useState(0);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<{ w: number; h: number } | null>(null);
  // Signature centre as fractions of page width/height (origin top-left).
  const [pos, setPos] = useState({ x: 0.72, y: 0.85 });
  const [widthPct, setWidthPct] = useState(28);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const drawRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const draggingSig = useRef(false);

  // Render the chosen page at a readable size.
  useEffect(() => {
    let cancelled = false;
    if (!loaded) {
      setPreview(null);
      return;
    }
    (async () => {
      const pdfPage = await loaded.doc.getPage(page);
      const base = pdfPage.getViewport({ scale: 1 });
      if (cancelled) return;
      setPageSize({ w: base.width, h: base.height });
      const canvas = await renderPage(loaded.doc, page, 900 / base.width);
      if (!cancelled) setPreview(canvas.toDataURL('image/jpeg', 0.85));
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded, page]);

  useEffect(() => {
    if (loaded && page > loaded.pageCount) setPage(loaded.pageCount);
  }, [loaded, page]);

  const refreshSignature = () => {
    if (mode === 'draw') {
      const canvas = drawRef.current;
      if (!canvas || !hasDrawing) {
        setSignatureUrl(null);
        return;
      }
      setSignatureUrl(trimCanvas(canvas).toDataURL('image/png'));
    } else {
      if (!typedName.trim()) {
        setSignatureUrl(null);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = SIG_W;
      canvas.height = SIG_H;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let size = 92;
      ctx.font = TYPE_STYLES[typeStyle].font(size);
      while (ctx.measureText(typedName.trim()).width > SIG_W - 40 && size > 24) {
        size -= 4;
        ctx.font = TYPE_STYLES[typeStyle].font(size);
      }
      ctx.fillText(typedName.trim(), SIG_W / 2, SIG_H / 2);
      setSignatureUrl(trimCanvas(canvas).toDataURL('image/png'));
    }
  };

  useEffect(refreshSignature, [mode, typedName, typeStyle, ink, hasDrawing]);

  const canvasPoint = (e: React.PointerEvent) => {
    const canvas = drawRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startStroke = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drawing.current = true;
    lastPoint.current = canvasPoint(e);
  };

  const moveStroke = (e: React.PointerEvent) => {
    if (!drawing.current || !lastPoint.current) return;
    const canvas = drawRef.current!;
    const ctx = canvas.getContext('2d')!;
    const point = canvasPoint(e);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPoint.current = point;
    if (!hasDrawing) setHasDrawing(true);
  };

  const endStroke = () => {
    drawing.current = false;
    lastPoint.current = null;
    refreshSignature();
  };

  const clearDrawing = () => {
    const canvas = drawRef.current;
    if (canvas) canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawing(false);
    setSignatureUrl(null);
  };

  const placeFromEvent = (e: React.PointerEvent) => {
    const wrap = previewWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    setPos({
      x: Math.min(0.98, Math.max(0.02, (e.clientX - rect.left) / rect.width)),
      y: Math.min(0.98, Math.max(0.02, (e.clientY - rect.top) / rect.height)),
    });
  };

  const exportSigned = async () => {
    if (!loaded || !signatureUrl || !pageSize) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const doc = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const pngBytes = new Uint8Array(
        await (await fetch(signatureUrl)).arrayBuffer(),
      );
      const image = await doc.embedPng(pngBytes);
      const target = doc.getPage(page - 1);
      const { width, height } = target.getSize();
      const sigWidth = (widthPct / 100) * width;
      const sigHeight = sigWidth * (image.height / image.width);
      target.drawImage(image, {
        x: pos.x * width - sigWidth / 2,
        y: height - pos.y * height - sigHeight / 2,
        width: sigWidth,
        height: sigHeight,
      });
      downloadBytes(await doc.save(), `${baseName(loaded.file.name)}-signed.pdf`);
      setDone(`Signed copy downloaded — signature placed on page ${page}.`);
    } catch {
      setError('Could not sign this PDF. It may be protected.');
    } finally {
      setBusy(false);
    }
  };

  const sigAspect = (() => {
    if (!signatureUrl) return 0.3;
    // Aspect is derived again at export from the embedded image; for the
    // overlay a fixed draw-box ratio is close enough visually.
    return SIG_H / SIG_W;
  })();

  return (
    <ToolShell
      title="Sign PDF"
      description="Draw or type your signature, place it on the page, and download the signed copy. The signature is created and embedded entirely on your device."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to sign" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
            </span>
            <GhostButton onClick={() => { setFile(null); setDone(null); }}>Choose another</GhostButton>
          </div>

          {/* Signature creator */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-50">1 · Your signature</h2>
              <div className="flex gap-2">
                {(['draw', 'type'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      mode === m
                        ? 'bg-emerald-500 text-white'
                        : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-emerald-400/70'
                    }`}
                  >
                    {m === 'draw' ? 'Draw' : 'Type'}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'draw' ? (
              <div className="mt-4">
                <canvas
                  ref={drawRef}
                  width={SIG_W}
                  height={SIG_H}
                  onPointerDown={startStroke}
                  onPointerMove={moveStroke}
                  onPointerUp={endStroke}
                  onPointerLeave={endStroke}
                  className="h-40 w-full touch-none rounded-xl border border-dashed border-white/15 bg-white"
                  aria-label="Draw your signature here"
                />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <GhostButton onClick={clearDrawing} disabled={!hasDrawing}>Clear</GhostButton>
                  <span className="text-sm text-neutral-400">Ink</span>
                  {(['#171717', '#1e40af'] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setInk(c)}
                      aria-label={c === '#171717' ? 'Black ink' : 'Blue ink'}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        ink === c ? 'border-emerald-400' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  {!hasDrawing && (
                    <span className="text-sm text-neutral-500">Sign inside the box with mouse, finger or stylus.</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <input
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type your full name"
                  maxLength={48}
                  className="w-full max-w-md rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {TYPE_STYLES.map((style, i) => (
                    <button
                      key={style.label}
                      onClick={() => setTypeStyle(i)}
                      className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                        typeStyle === i
                          ? 'bg-emerald-500 text-white'
                          : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-emerald-400/70'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                  <span className="ml-2 text-sm text-neutral-400">Ink</span>
                  {(['#171717', '#1e40af'] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setInk(c)}
                      aria-label={c === '#171717' ? 'Black ink' : 'Blue ink'}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        ink === c ? 'border-emerald-400' : 'border-white/15'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-white/15 bg-white px-4">
                  {signatureUrl ? (
                    <img src={signatureUrl} alt="Your typed signature" className="max-h-24 w-auto" />
                  ) : (
                    <span className="text-sm text-neutral-500">Your signature will appear here.</span>
                  )}
                </div>
                <p className="text-xs text-neutral-500">
                  Typed signatures use fonts already on your device — nothing is downloaded.
                </p>
              </div>
            )}
          </div>

          {/* Placement */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-50">2 · Place it on the page</h2>
              {loaded && loaded.pageCount > 1 && (
                <div className="flex items-center gap-2 text-sm">
                  <button
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page <= 1}
                    className="rounded-full border border-white/15 px-3 py-1 transition hover:border-emerald-400/70 disabled:opacity-40"
                  >
                    ←
                  </button>
                  <span className="tabular-nums text-neutral-300">
                    Page {page} of {loaded.pageCount}
                  </span>
                  <button
                    onClick={() => setPage(Math.min(loaded.pageCount, page + 1))}
                    disabled={page >= loaded.pageCount}
                    className="rounded-full border border-white/15 px-3 py-1 transition hover:border-emerald-400/70 disabled:opacity-40"
                  >
                    →
                  </button>
                </div>
              )}
            </div>
            <p className="mt-2 text-sm text-neutral-400">
              Click on the page to place the signature, then drag it to fine-tune.
            </p>
            <div className="mt-4 flex justify-center">
              <div
                ref={previewWrapRef}
                className="relative inline-block max-w-full select-none"
                onPointerDown={(e) => {
                  if (!signatureUrl) return;
                  draggingSig.current = true;
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                  placeFromEvent(e);
                }}
                onPointerMove={(e) => {
                  if (draggingSig.current) placeFromEvent(e);
                }}
                onPointerUp={() => {
                  draggingSig.current = false;
                }}
              >
                {preview ? (
                  <img
                    src={preview}
                    alt={`Page ${page} preview`}
                    className="max-h-[560px] w-auto rounded-lg border border-white/10 shadow-sm"
                    draggable={false}
                  />
                ) : (
                  <div className="flex h-72 w-56 items-center justify-center rounded-lg bg-white/[0.08] text-sm text-neutral-500">
                    Rendering page…
                  </div>
                )}
                {signatureUrl && preview && (
                  <img
                    src={signatureUrl}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${pos.x * 100}%`,
                      top: `${pos.y * 100}%`,
                      width: `${widthPct}%`,
                      aspectRatio: `${1 / sigAspect}`,
                      objectFit: 'contain',
                    }}
                  />
                )}
              </div>
            </div>
            <label className="mt-4 flex items-center gap-3 text-sm text-neutral-200">
              Signature width
              <input
                type="range"
                min={10}
                max={60}
                step={1}
                value={widthPct}
                onChange={(e) => setWidthPct(Number(e.target.value))}
                className="w-44"
              />
              <span className="tabular-nums text-neutral-400">{widthPct}% of page</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <PrimaryButton icon="download" onClick={exportSigned} disabled={busy || !loaded || !signatureUrl}>
              {busy ? 'Signing…' : 'Download signed PDF'}
            </PrimaryButton>
            {!signatureUrl && (
              <span className="text-sm text-neutral-400">Create your signature above first.</span>
            )}
            {done && <span className="text-sm font-medium text-emerald-400">{done}</span>}
          </div>
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
