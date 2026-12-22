import { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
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

type AnnotTool = 'pen' | 'highlight' | 'arrow' | 'text';

interface Annotation {
  page: number; // 1-based
  kind: AnnotTool;
  color: string; // hex
  thickness: number; // points at page scale
  /** Points as fractions of page width/height (0..1), y from top. */
  points: { x: number; y: number }[];
  text?: string;
}

const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#111111'];

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

interface Pt {
  x: number;
  y: number;
}

/**
 * Proper arrow geometry in page points (y down): a straight shaft and a
 * filled triangular head whose tip is exactly at the drag end point,
 * oriented along the drag direction and sized from the thickness.
 * The same geometry drives the live preview and the PDF export, so
 * what you see while dragging is what lands in the file.
 */
function arrowGeometry(a: Pt, b: Pt, thickness: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const headLength = Math.min(
    Math.max(15 + thickness * 3.4, 17),
    Math.max(10, length * 0.45),
  );
  const headHalfWidth = headLength * 0.44;
  const base = { x: b.x - ux * headLength, y: b.y - uy * headLength };
  const wing1 = { x: base.x - uy * headHalfWidth, y: base.y + ux * headHalfWidth };
  const wing2 = { x: base.x + uy * headHalfWidth, y: base.y - ux * headHalfWidth };
  // Shaft ends just inside the head so it never pokes through the tip.
  const shaftEnd = { x: base.x + ux * 2, y: base.y + uy * 2 };
  return { tip: b, base, wing1, wing2, shaftEnd };
}

export function AnnotateTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState({ width: 595, height: 842 });
  const [tool, setTool] = useState<AnnotTool>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [thickness, setThickness] = useState(2.5);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [textInput, setTextInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAnnotations([]); setPage(1); setDone(null);
  }, [file]);

  useEffect(() => {
    let cancelled = false;
    setPreview(null);
    if (!loaded) return;
    renderPage(loaded.doc, page, 1.8).then((canvas) => {
      if (!cancelled) setPreview(canvas.toDataURL('image/jpeg', 0.92));
    });
    loaded.doc.getPage(page).then((pdfPage) => {
      if (cancelled) return;
      const viewport = pdfPage.getViewport({ scale: 1 });
      setPageSize({ width: viewport.width, height: viewport.height });
    });
    return () => { cancelled = true; };
  }, [loaded, page]);

  const fraction = (e: React.PointerEvent) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onDown = (e: React.PointerEvent) => {
    if (!loaded) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const pt = fraction(e);
    if (tool === 'text') {
      if (!textInput.trim()) { setError('Type the text first, then click where it should go.'); return; }
      setError(null);
      setAnnotations((prev) => [...prev, {
        page, kind: 'text', color, thickness, points: [pt], text: textInput.trim(),
      }]);
      return;
    }
    setDraft({ page, kind: tool, color, thickness, points: [pt, pt] });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!draft) return;
    const pt = fraction(e);
    setDraft((d) => {
      if (!d) return d;
      if (d.kind === 'pen') return { ...d, points: [...d.points, pt] };
      return { ...d, points: [d.points[0], pt] };
    });
  };

  const onUp = () => {
    if (!draft) return;
    const [a, b] = [draft.points[0], draft.points[draft.points.length - 1]];
    const bigEnough =
      draft.kind === 'pen'
        ? draft.points.length > 2
        : Math.abs(b.x - a.x) > 0.005 || Math.abs(b.y - a.y) > 0.005;
    if (bigEnough) setAnnotations((prev) => [...prev, draft]);
    setDraft(null);
  };

  const exportPdf = async () => {
    if (!loaded || annotations.length === 0) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const doc = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      for (const ann of annotations) {
        const pdfPage = doc.getPage(ann.page - 1);
        const { width, height } = pdfPage.getSize();
        const c = hexToRgb(ann.color);
        const px = (p: { x: number; y: number }) => ({ x: p.x * width, y: height - p.y * height });
        if (ann.kind === 'pen') {
          for (let i = 1; i < ann.points.length; i++) {
            pdfPage.drawLine({
              start: px(ann.points[i - 1]),
              end: px(ann.points[i]),
              thickness: ann.thickness,
              color: c,
              opacity: 0.95,
            });
          }
        } else if (ann.kind === 'highlight') {
          const a = px(ann.points[0]);
          const b = px(ann.points[1]);
          pdfPage.drawRectangle({
            x: Math.min(a.x, b.x),
            y: Math.min(a.y, b.y),
            width: Math.abs(b.x - a.x),
            height: Math.abs(b.y - a.y),
            color: c,
            opacity: 0.35,
          });
        } else if (ann.kind === 'arrow') {
          // Same geometry as the preview, in page points with y down,
          // then flipped into PDF coordinates for drawing.
          const aDown = { x: ann.points[0].x * width, y: ann.points[0].y * height };
          const bDown = { x: ann.points[1].x * width, y: ann.points[1].y * height };
          const geo = arrowGeometry(aDown, bDown, ann.thickness);
          const flip = (pt: Pt) => ({ x: pt.x, y: height - pt.y });
          pdfPage.drawLine({
            start: flip(aDown),
            end: flip(geo.shaftEnd),
            thickness: ann.thickness,
            color: c,
          });
          const tip = flip(geo.tip);
          // drawSvgPath flips the y axis, so path y is tip.y - point.y.
          const rel = (pt: Pt) => {
            const f = flip(pt);
            return `${(f.x - tip.x).toFixed(2)},${(tip.y - f.y).toFixed(2)}`;
          };
          pdfPage.drawSvgPath(
            `M 0,0 L ${rel(geo.wing1)} L ${rel(geo.wing2)} Z`,
            { x: tip.x, y: tip.y, color: c, borderColor: c, borderWidth: 0.5 },
          );
        } else if (ann.kind === 'text' && ann.text) {
          const p = px(ann.points[0]);
          const safe = ann.text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
          pdfPage.drawText(safe, {
            x: p.x,
            y: p.y - 14,
            size: 14,
            font,
            color: c,
          });
        }
      }
      const bytes = await doc.save();
      downloadBytes(bytes, `${baseName(loaded.file.name)}-annotated.pdf`);
      setDone(`Burned ${annotations.length} annotation(s) into the PDF. Text stays selectable.`);
    } catch {
      setError('Could not export annotations. The file may be protected.');
    } finally { setBusy(false); }
  };

  const pageAnnotations = annotations.filter((a) => a.page === page);
  const renderAnn = (ann: Annotation, key: number) => {
    const pts = ann.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');
    if (ann.kind === 'pen') {
      return (
        <polyline key={key} points={pts} fill="none" stroke={ann.color}
          strokeWidth={ann.thickness / 6} strokeLinecap="round" strokeLinejoin="round"
          vectorEffect="non-scaling-stroke" style={{ strokeWidth: ann.thickness }} />
      );
    }
    if (ann.kind === 'highlight') {
      const [a, b] = ann.points;
      return (
        <rect key={key} x={Math.min(a.x, b.x) * 100} y={Math.min(a.y, b.y) * 100}
          width={Math.abs(b.x - a.x) * 100} height={Math.abs(b.y - a.y) * 100}
          fill={ann.color} opacity={0.35} />
      );
    }
    if (ann.kind === 'arrow') {
      const a = { x: ann.points[0].x * pageSize.width, y: ann.points[0].y * pageSize.height };
      const b = { x: ann.points[1].x * pageSize.width, y: ann.points[1].y * pageSize.height };
      const geo = arrowGeometry(a, b, ann.thickness);
      const pct = (pt: Pt) =>
        `${(pt.x / pageSize.width) * 100},${(pt.y / pageSize.height) * 100}`;
      return (
        <g key={key}>
          <line
            x1={(a.x / pageSize.width) * 100}
            y1={(a.y / pageSize.height) * 100}
            x2={(geo.shaftEnd.x / pageSize.width) * 100}
            y2={(geo.shaftEnd.y / pageSize.height) * 100}
            stroke={ann.color}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: ann.thickness }}
          />
          <polygon
            points={`${pct(geo.tip)} ${pct(geo.wing1)} ${pct(geo.wing2)}`}
            fill={ann.color}
            stroke={ann.color}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: 1 }}
          />
        </g>
      );
    }
    return (
      <text key={key} x={ann.points[0].x * 100} y={ann.points[0].y * 100 + 2}
        fill={ann.color} fontSize={3.2} fontWeight={700} fontFamily="sans-serif">
        {ann.text}
      </text>
    );
  };

  const chip = (active: boolean) =>
    `rounded-xl px-4 py-2 text-sm font-medium transition ${
      active ? 'bg-emerald-500 text-white' : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
    }`;

  return (
    <ToolShell
      title="Annotate PDF"
      description="Draw freehand, highlight, add arrows and text boxes on any page. Marks are written into the exported PDF as vector shapes, so the original text stays selectable."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to annotate" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">{formatBytes(file.size)}{loaded ? ` · ${loaded.pageCount} pages` : ''}</span>
            <GhostButton onClick={() => setFile(null)}>Choose another</GhostButton>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex gap-2">
              {([['pen', 'Pen'], ['highlight', 'Highlight'], ['arrow', 'Arrow'], ['text', 'Text']] as [AnnotTool, string][]).map(([value, label]) => (
                <button key={value} className={chip(tool === value)} onClick={() => setTool(value)}>{label}</button>
              ))}
            </div>
            <div className="flex items-center gap-1.5" aria-label="Colour">
              {COLORS.map((c) => (
                <button key={c} onClick={() => setColor(c)} aria-label={`Colour ${c}`}
                  className={`h-7 w-7 rounded-full border-2 transition ${color === c ? 'border-white scale-110' : 'border-white/20'}`}
                  style={{ backgroundColor: c }} />
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-neutral-300">
              Thickness
              <input type="range" min={1} max={8} step={0.5} value={thickness}
                onChange={(e) => setThickness(Number(e.target.value))} className="w-28" />
            </label>
            <GhostButton onClick={() => setAnnotations((prev) => prev.slice(0, -1))} disabled={annotations.length === 0}>
              Undo last
            </GhostButton>
            <span className="text-sm text-neutral-400">{annotations.length} annotation(s)</span>
          </div>

          {tool === 'text' && (
            <input value={textInput} onChange={(e) => setTextInput(e.target.value)}
              placeholder="Type the text, then click on the page to place it"
              className="w-full max-w-md rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400" />
          )}

          {loaded && (
            <div className="flex items-center gap-3 text-sm">
              <GhostButton onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>← Prev</GhostButton>
              <span className="text-neutral-300">Page {page} of {loaded.pageCount}</span>
              <GhostButton onClick={() => setPage((p) => Math.min(loaded.pageCount, p + 1))} disabled={page >= loaded.pageCount}>Next →</GhostButton>
            </div>
          )}

          <div ref={wrapRef} className="relative mx-auto w-full max-w-2xl select-none overflow-hidden rounded-xl border border-white/10 bg-white shadow"
            style={{ touchAction: 'none', cursor: 'crosshair' }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
            {preview ? (
              <img src={preview} alt={`Page ${page}`} className="block w-full" draggable={false} />
            ) : (
              <div className="flex aspect-[1/1.414] items-center justify-center text-sm text-neutral-500">Rendering page…</div>
            )}
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {pageAnnotations.map(renderAnn)}
              {draft && renderAnn(draft, -1)}
            </svg>
          </div>

          <PrimaryButton icon="download" onClick={exportPdf} disabled={busy || !loaded || annotations.length === 0}>
            {busy ? 'Exporting…' : 'Export annotated PDF'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
