import { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ShieldIcon,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { extractPageText, renderPage, spanToBox } from '../lib/pdf';
import type { PageText } from '../lib/pdf';
import {
  DETECTION_LABELS,
  findDetections,
  maskValue,
} from '../lib/detectors';
import type { Detection, DetectionType } from '../lib/detectors';
import { baseName, canvasToBlob, downloadBytes, formatBytes } from '../lib/files';
import { maskCanvasRegions } from '../lib/mask';
import type { MaskStyle } from '../lib/mask';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FoundItem {
  page: number; // 1-based
  detection: Detection;
  box: Box;
}

const ALL_TYPES: DetectionType[] = ['aadhaar', 'card', 'pan', 'mobile', 'email', 'ifsc'];

export function RedactTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [pageTexts, setPageTexts] = useState<PageText[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [enabled, setEnabled] = useState<Set<DetectionType>>(new Set(ALL_TYPES));
  const [manualBoxes, setManualBoxes] = useState<Record<number, Box[]>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [preview, setPreview] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [maskStyle, setMaskStyle] = useState<MaskStyle>('blur');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [ocrFound, setOcrFound] = useState<FoundItem[]>([]);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrNote, setOcrNote] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  // Scan every page for sensitive data as soon as the PDF loads.
  useEffect(() => {
    let cancelled = false;
    setPageTexts(null);
    setOcrFound([]);
    setOcrNote(null);
    setManualBoxes({});
    setCurrentPage(1);
    setResult(null);
    if (!loaded) return;
    setScanning(true);
    (async () => {
      try {
        const texts: PageText[] = [];
        for (let p = 1; p <= loaded.pageCount; p++) {
          texts.push(await extractPageText(loaded.doc, p));
        }
        if (!cancelled) setPageTexts(texts);
      } catch {
        if (!cancelled) setError('Could not extract text from this PDF.');
      } finally {
        if (!cancelled) setScanning(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loaded?.file]); // eslint-disable-line react-hooks/exhaustive-deps

  const found: FoundItem[] = useMemo(() => {
    const items: FoundItem[] = [];
    if (pageTexts) {
      for (const page of pageTexts) {
        for (const detection of findDetections(page.text)) {
          const box = spanToBox(page, detection.index, detection.end);
          if (box) items.push({ page: page.pageNumber, detection, box });
        }
      }
    }
    return [...items, ...ocrFound];
  }, [pageTexts, ocrFound]);

  /**
   * Scanned PDFs have no text layer, so read the pages with the bundled
   * OCR engine and run the same detectors over what it reads. Boxes come
   * from the OCR word positions.
   */
  const scanWithOcr = async () => {
    if (!loaded) return;
    setOcrBusy(true);
    setError(null);
    setOcrNote('Loading the OCR engine (bundled with Kavach)…');
    try {
      const { ocrImage, setOcrProgressHandler } = await import('../lib/ocr');
      setOcrProgressHandler((status, progress) => {
        if (status === 'recognizing text') {
          setOcrNote(`Reading text… ${Math.round(progress * 100)}%`);
        }
      });
      const SCALE = 2.2;
      const items: FoundItem[] = [];
      for (let p = 1; p <= loaded.pageCount; p++) {
        setOcrNote(`Reading page ${p} of ${loaded.pageCount}…`);
        const canvas = await renderPage(loaded.doc, p, SCALE);
        const ocr = await ocrImage(canvas);
        // Join words with single spaces, remembering each word's span.
        let text = '';
        const spans: { start: number; end: number; word: (typeof ocr.words)[number] }[] = [];
        for (const word of ocr.words) {
          if (text) text += ' ';
          const start = text.length;
          text += word.text;
          spans.push({ start, end: text.length, word });
        }
        for (const detection of findDetections(text)) {
          const hit = spans.filter(
            (sp) => sp.end > detection.index && sp.start < detection.end,
          );
          if (hit.length === 0) continue;
          const pad = 3;
          const x0 = Math.min(...hit.map((h) => h.word.x0)) / SCALE - pad;
          const y0 = Math.min(...hit.map((h) => h.word.y0)) / SCALE - pad;
          const x1 = Math.max(...hit.map((h) => h.word.x1)) / SCALE + pad;
          const y1 = Math.max(...hit.map((h) => h.word.y1)) / SCALE + pad;
          items.push({
            page: p,
            detection,
            box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
          });
        }
      }
      setOcrProgressHandler(null);
      setOcrFound(items);
      setOcrNote(
        items.length > 0
          ? `OCR found ${items.length} sensitive item${items.length === 1 ? '' : 's'}. Check the boxes in the preview — OCR can misread digits, so add manual boxes over anything it missed.`
          : 'OCR read the pages but found no sensitive details. Check the preview and add manual boxes over anything it missed.',
      );
    } catch {
      setOcrNote(null);
      setError('OCR failed on this file. You can still redact manually below.');
    } finally {
      setOcrBusy(false);
    }
  };

  const byType = useMemo(() => {
    const map = new Map<DetectionType, FoundItem[]>();
    for (const item of found) {
      const list = map.get(item.detection.type) ?? [];
      list.push(item);
      map.set(item.detection.type, list);
    }
    return map;
  }, [found]);

  const hasAnyText = pageTexts?.some((p) => p.text.trim().length > 0) ?? false;
  const manualCount = Object.values(manualBoxes).reduce((n, b) => n + b.length, 0);
  const activeAuto = found.filter((f) => enabled.has(f.detection.type));
  const totalRedactions = activeAuto.length + manualCount;

  // Render the current page preview.
  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    if (!loaded) return;
    renderPage(loaded.doc, currentPage, 1.6).then((canvas) => {
      if (!cancelled) setPreview(canvas.toDataURL('image/jpeg', 0.9));
    });
    return () => {
      cancelled = true;
    };
  }, [loaded, currentPage]);

  const currentPageText = pageTexts?.find((p) => p.pageNumber === currentPage);
  const pageBoxes: { box: Box; kind: 'auto' | 'manual'; active: boolean }[] = [
    ...found
      .filter((f) => f.page === currentPage)
      .map((f) => ({
        box: f.box,
        kind: 'auto' as const,
        active: enabled.has(f.detection.type),
      })),
    ...(manualBoxes[currentPage] ?? []).map((box) => ({
      box,
      kind: 'manual' as const,
      active: true,
    })),
  ];

  const pointerFraction = (e: React.PointerEvent) => {
    const rect = previewRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const finishDrag = () => {
    if (!drag || !currentPageText) return;
    const x0 = Math.min(drag.x0, drag.x1);
    const y0 = Math.min(drag.y0, drag.y1);
    const w = Math.abs(drag.x1 - drag.x0);
    const h = Math.abs(drag.y1 - drag.y0);
    setDrag(null);
    if (w < 0.01 || h < 0.008) return; // ignore clicks / tiny drags
    const box: Box = {
      x: x0 * currentPageText.width,
      y: y0 * currentPageText.height,
      width: w * currentPageText.width,
      height: h * currentPageText.height,
    };
    setManualBoxes((prev) => ({
      ...prev,
      [currentPage]: [...(prev[currentPage] ?? []), box],
    }));
  };

  const exportRedacted = async () => {
    if (!loaded || !pageTexts) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const boxesByPage = new Map<number, Box[]>();
      for (const item of activeAuto) {
        const list = boxesByPage.get(item.page) ?? [];
        list.push(item.box);
        boxesByPage.set(item.page, list);
      }
      for (const [page, boxes] of Object.entries(manualBoxes)) {
        const list = boxesByPage.get(Number(page)) ?? [];
        list.push(...boxes);
        boxesByPage.set(Number(page), list);
      }

      const src = await PDFDocument.load(loaded.bytes.slice(), {
        ignoreEncryption: true,
      });
      const out = await PDFDocument.create();
      const RENDER_SCALE = 2.5;

      for (let p = 1; p <= loaded.pageCount; p++) {
        const boxes = boxesByPage.get(p);
        if (!boxes || boxes.length === 0) {
          // Untouched page: copy as-is, text stays selectable.
          const [copied] = await out.copyPages(src, [p - 1]);
          out.addPage(copied);
        } else {
          // True redaction: rasterise the page, destroy the masked
          // regions in the pixels themselves (strong pixelation + blur,
          // or solid black if chosen), rebuild the page from the image.
          // The original text is not present in the output file at all.
          const pageText = pageTexts[p - 1];
          const canvas = await renderPage(loaded.doc, p, RENDER_SCALE);
          maskCanvasRegions(
            canvas,
            boxes.map((box) => ({
              x: box.x * RENDER_SCALE,
              y: box.y * RENDER_SCALE,
              width: box.width * RENDER_SCALE,
              height: box.height * RENDER_SCALE,
            })),
            maskStyle,
          );
          const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
          const img = await out.embedJpg(await blob.arrayBuffer());
          const page = out.addPage([pageText.width, pageText.height]);
          page.drawImage(img, {
            x: 0,
            y: 0,
            width: pageText.width,
            height: pageText.height,
          });
        }
      }

      const bytes = await out.save();
      downloadBytes(bytes, `${baseName(loaded.file.name)}-redacted.pdf`);
      setResult(
        `Redacted ${totalRedactions} item(s) across ${boxesByPage.size} page(s). ` +
          `File size ${formatBytes(loaded.file.size)} → ${formatBytes(bytes.length)}. ` +
          'Redacted pages are images now, so the hidden text cannot be copied or extracted.',
      );
    } catch {
      setError('Redaction failed. The file may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="AI Redaction for Indian documents"
      description="Finds Aadhaar, card, PAN, mobile, email and IFSC details in a document and blurs them out before you share it. Aadhaar and card numbers are checksum-checked, so random digit strings are left alone. Masked pages are rebuilt as images, so the hidden text cannot be copied back out."
      onBack={onBack}
    >
      {!file ? (
        <DropZone
          accept="application/pdf"
          label="Drop a PDF to scan for sensitive data"
          hint="Aadhaar card, bank statement, card photo, offer letter. The file stays on this device."
          onFiles={(f) => setFile(f[0])}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">
              {formatBytes(file.size)}
              {loaded ? ` · ${loaded.pageCount} pages` : ' · reading…'}
              {scanning ? ' · scanning…' : ''}
            </span>
            <GhostButton onClick={() => setFile(null)}>Choose another</GhostButton>
          </div>

          {pageTexts && !hasAnyText && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              <p>
                No embedded text found — this looks like a scanned PDF. Kavach
                can read it with its built-in OCR engine and then look for
                sensitive details, or you can drag boxes over anything
                sensitive in the preview below.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <PrimaryButton onClick={scanWithOcr} disabled={ocrBusy}>
                  {ocrBusy ? 'Reading with OCR…' : 'Read it with OCR and scan'}
                </PrimaryButton>
                {ocrNote && <span className="text-amber-100">{ocrNote}</span>}
              </div>
            </div>
          )}
          {pageTexts && hasAnyText && ocrNote && (
            <p className="text-sm text-neutral-400">{ocrNote}</p>
          )}

          {pageTexts && (hasAnyText || ocrFound.length > 0) && (
            <section className="rounded-3xl border border-white/[0.11] bg-black/25 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                    Detection report
                  </p>
                  <h3 className="mt-2 flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-neutral-50">
                    <ShieldIcon className="h-6 w-6 text-emerald-400" />
                    {found.length === 0
                      ? 'No sensitive data detected'
                      : `${found.length} sensitive item${found.length === 1 ? '' : 's'} found`}
                  </h3>
                </div>
                {found.length > 0 && (
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1.5 font-mono text-xs font-bold tabular-nums text-emerald-200">
                    {totalRedactions} selected
                  </span>
                )}
              </div>
              {found.length > 0 && (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {ALL_TYPES.filter((t) => byType.has(t)).map((type) => {
                    const items = byType.get(type)!;
                    const on = enabled.has(type);
                    return (
                      <label
                        key={type}
                        className={`block cursor-pointer rounded-2xl border p-4 transition ${
                          on
                            ? 'border-emerald-400/40 bg-emerald-400/[0.07]'
                            : 'border-white/[0.09] bg-white/[0.03] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2.5 text-sm font-extrabold text-neutral-50">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() =>
                                setEnabled((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(type)) next.delete(type);
                                  else next.add(type);
                                  return next;
                                })
                              }
                              className="h-4 w-4 accent-emerald-400"
                            />
                            {DETECTION_LABELS[type]}
                          </span>
                          <span className="font-mono text-lg font-bold tabular-nums text-emerald-300">
                            {items.length}
                          </span>
                        </span>
                        <span
                          className={`mt-3 block break-words font-mono text-xs leading-relaxed ${
                            on ? 'text-neutral-400' : 'text-neutral-500 line-through'
                          }`}
                        >
                          {items
                            .map(
                              (i) =>
                                `${maskValue(type, i.detection.value)} · p${i.page}`,
                            )
                            .join('   ')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              <p className="mt-4 text-xs leading-relaxed text-neutral-500">
                Aadhaar numbers are validated with the Verhoeff checksum and
                cards with Luhn, so random digit strings (order IDs,
                references) are not flagged. Untick a type to leave it visible.
              </p>
            </section>
          )}

          {loaded && currentPageText && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <GhostButton
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                >
                  ← Previous
                </GhostButton>
                <span className="text-neutral-200">
                  Page {currentPage} of {loaded.pageCount}
                </span>
                <GhostButton
                  onClick={() =>
                    setCurrentPage((p) => Math.min(loaded.pageCount, p + 1))
                  }
                  disabled={currentPage >= loaded.pageCount}
                >
                  Next →
                </GhostButton>
                <span className="text-neutral-500">
                  Drag on the page to add a manual redaction box.
                </span>
                {(manualBoxes[currentPage]?.length ?? 0) > 0 && (
                  <GhostButton
                    onClick={() =>
                      setManualBoxes((prev) => ({ ...prev, [currentPage]: [] }))
                    }
                  >
                    Clear manual boxes on this page
                  </GhostButton>
                )}
              </div>

              <div
                ref={previewRef}
                className="relative mx-auto w-full max-w-2xl touch-none select-none overflow-hidden rounded-xl shadow-2xl"
                onPointerDown={(e) => {
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                  const f = pointerFraction(e);
                  setDrag({ x0: f.x, y0: f.y, x1: f.x, y1: f.y });
                }}
                onPointerMove={(e) => {
                  if (!drag) return;
                  const f = pointerFraction(e);
                  setDrag({ ...drag, x1: f.x, y1: f.y });
                }}
                onPointerUp={finishDrag}
              >
                {preview ? (
                  <img src={preview} alt={`Page ${currentPage}`} className="block w-full" draggable={false} />
                ) : (
                  <div className="flex aspect-[1/1.414] items-center justify-center bg-white/[0.04] text-sm text-neutral-500">
                    Rendering page…
                  </div>
                )}
                {pageBoxes.map(({ box, kind, active }, i) => (
                  <div
                    key={i}
                    className={`pointer-events-none absolute rounded-[3px] ${
                      active
                        ? maskStyle === 'blur'
                          ? 'shadow-[0_0_0_1px_rgba(52,211,153,.65)]'
                          : 'bg-black shadow-[0_0_0_1px_rgba(52,211,153,.65)]'
                        : 'bg-red-500/25 outline outline-2 outline-red-500'
                    }`}
                    style={{
                      left: `${(box.x / currentPageText.width) * 100}%`,
                      top: `${(box.y / currentPageText.height) * 100}%`,
                      width: `${(box.width / currentPageText.width) * 100}%`,
                      height: `${(box.height / currentPageText.height) * 100}%`,
                      ...(active && maskStyle === 'blur'
                        ? {
                            backdropFilter: 'blur(14px) saturate(0.65)',
                            WebkitBackdropFilter: 'blur(14px) saturate(0.65)',
                            background: 'rgba(255,255,255,0.10)',
                          }
                        : {}),
                    }}
                    title={kind === 'manual' ? 'Manual redaction' : 'Detected — will be masked'}
                  />
                ))}
                {drag && (
                  <div
                    className="pointer-events-none absolute rounded-[3px] outline outline-1 outline-emerald-500"
                    style={{
                      left: `${Math.min(drag.x0, drag.x1) * 100}%`,
                      top: `${Math.min(drag.y0, drag.y1) * 100}%`,
                      width: `${Math.abs(drag.x1 - drag.x0) * 100}%`,
                      height: `${Math.abs(drag.y1 - drag.y0) * 100}%`,
                      ...(maskStyle === 'blur'
                        ? {
                            backdropFilter: 'blur(14px) saturate(0.65)',
                            WebkitBackdropFilter: 'blur(14px) saturate(0.65)',
                            background: 'rgba(255,255,255,0.10)',
                          }
                        : { background: 'rgba(0,0,0,0.85)' }),
                    }}
                  />
                )}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-neutral-300">Mask style</span>
              <div className="flex rounded-full border border-white/[0.11] bg-black/25 p-1" role="group" aria-label="Mask style">
                {(['blur', 'black'] as MaskStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={maskStyle === style}
                    onClick={() => setMaskStyle(style)}
                    className={`rounded-full px-4 py-1.5 text-sm font-bold capitalize transition ${
                      maskStyle === style
                        ? 'bg-emerald-500 text-[#04150e]'
                        : 'text-neutral-400 hover:text-neutral-50'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
              <span className="text-xs text-neutral-500">
                Blur destroys the pixels underneath; it is not a frosted overlay.
              </span>
            </div>
            <PrimaryButton icon="download"
              onClick={exportRedacted}
              disabled={busy || !loaded || !pageTexts || totalRedactions === 0}
            >
              {busy
                ? 'Redacting…'
                : `Download redacted PDF (${totalRedactions} item${totalRedactions === 1 ? '' : 's'})`}
            </PrimaryButton>
            <p className="max-w-2xl text-xs leading-relaxed text-neutral-500">
              Pages with redactions are converted to images and the masked
              regions are destroyed in the pixels — that is what makes it
              permanent. It can increase file size, and text on those pages
              will no longer be selectable. Other pages are copied unchanged.
            </p>
            {result && (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">
                {result}
              </div>
            )}
          </div>
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
