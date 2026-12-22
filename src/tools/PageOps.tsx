import { useEffect, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PageThumb,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import type { LoadedPdf } from '../components/ui';
import { baseName, downloadBytes, formatBytes } from '../lib/files';

function useSinglePdf(initialFile?: File | null) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error } = useLoadedPdf(file);
  return { file, setFile, loaded, error };
}

function FileHeader({
  loaded,
  onReset,
}: {
  loaded: LoadedPdf | null;
  onReset: () => void;
}) {
  if (!loaded) return <p className="text-sm text-neutral-400">Reading PDF…</p>;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="font-medium text-neutral-50">{loaded.file.name}</span>
      <span className="text-neutral-400">
        {formatBytes(loaded.file.size)} · {loaded.pageCount} pages
      </span>
      <GhostButton onClick={onReset}>Choose another</GhostButton>
    </div>
  );
}

export function RotateTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [angle, setAngle] = useState<90 | 180 | 270>(90);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => setSelected(new Set()), [file]);

  const toggle = (i: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const apply = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const doc = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const targets =
        selected.size > 0 ? [...selected] : doc.getPageIndices();
      for (const i of targets) {
        const page = doc.getPage(i);
        page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      }
      downloadBytes(await doc.save(), `${baseName(loaded.file.name)}-rotated.pdf`);
      setDone(
        `Rotated ${targets.length} page(s) by ${angle}°. Download started.`,
      );
    } catch {
      setError('Could not rotate this PDF. It may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Rotate pages"
      description="Select pages to rotate, or leave everything unselected to rotate the whole document."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to rotate" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-2">
                  {([90, 180, 270] as const).map((a) => (
                    <button
                      key={a}
                      onClick={() => setAngle(a)}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                        angle === a
                          ? 'bg-emerald-500 text-white'
                          : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                      }`}
                    >
                      {a}°
                    </button>
                  ))}
                </div>
                <span className="text-sm text-neutral-400">
                  {selected.size === 0
                    ? 'No pages selected — all pages will rotate.'
                    : `${selected.size} page(s) selected.`}
                </span>
                {selected.size > 0 && (
                  <GhostButton onClick={() => setSelected(new Set())}>Clear selection</GhostButton>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: loaded.pageCount }, (_, i) => (
                  <PageThumb
                    key={i}
                    src={loaded.thumbnails[i]}
                    pageNumber={i + 1}
                    selected={selected.has(i)}
                    onClick={() => toggle(i)}
                  />
                ))}
              </div>
              <PrimaryButton icon="download" onClick={apply} disabled={busy}>
                {busy ? 'Rotating…' : 'Rotate & download'}
              </PrimaryButton>
              {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
            </>
          )}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

export function DeletePagesTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const [toDelete, setToDelete] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => setToDelete(new Set()), [file]);

  const toggle = (i: number) =>
    setToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const apply = async () => {
    if (!loaded) return;
    if (toDelete.size >= loaded.pageCount) {
      setError('You cannot delete every page — at least one must remain.');
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const src = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const keep = src.getPageIndices().filter((i) => !toDelete.has(i));
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, keep);
      pages.forEach((p) => out.addPage(p));
      downloadBytes(await out.save(), `${baseName(loaded.file.name)}-trimmed.pdf`);
      setDone(`Removed ${toDelete.size} page(s); ${keep.length} remain. Download started.`);
    } catch {
      setError('Could not process this PDF. It may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Delete pages"
      description="Tick the pages you want to remove, then download the trimmed document."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <p className="text-sm text-neutral-400">
                {toDelete.size === 0
                  ? 'Click pages to mark them for deletion.'
                  : `${toDelete.size} page(s) marked for deletion, ${loaded.pageCount - toDelete.size} will remain.`}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: loaded.pageCount }, (_, i) => (
                  <PageThumb
                    key={i}
                    src={loaded.thumbnails[i]}
                    pageNumber={i + 1}
                    selected={toDelete.has(i)}
                    onClick={() => toggle(i)}
                    badge={
                      toDelete.has(i) ? (
                        <span className="absolute right-2 top-2 rounded-full bg-red-400/100 px-2 py-0.5 text-[11px] font-bold text-white">
                          DELETE
                        </span>
                      ) : undefined
                    }
                  />
                ))}
              </div>
              <PrimaryButton icon="download" onClick={apply} disabled={busy || toDelete.size === 0}>
                {busy ? 'Working…' : `Delete ${toDelete.size} page(s) & download`}
              </PrimaryButton>
              {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
            </>
          )}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

export function ReorderTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const [order, setOrder] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (loaded) setOrder(Array.from({ length: loaded.pageCount }, (_, i) => i));
  }, [loaded?.pageCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...order];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrder(next);
  };

  const dropOn = (idx: number) => {
    if (dragIdx === null || dragIdx === idx) return;
    const next = [...order];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(idx, 0, moved);
    setOrder(next);
    setDragIdx(null);
  };

  const apply = async () => {
    if (!loaded) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const src = await PDFDocument.load(loaded.bytes.slice(), { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, order);
      pages.forEach((p) => out.addPage(p));
      downloadBytes(await out.save(), `${baseName(loaded.file.name)}-reordered.pdf`);
      setDone('Reordered PDF downloaded.');
    } catch {
      setError('Could not process this PDF. It may be protected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Reorder pages"
      description="Drag pages into their new order (or use the arrows), then download."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {order.map((pageIdx, idx) => (
                  <div
                    key={pageIdx}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => dropOn(idx)}
                    className={`relative rounded-xl border p-2 transition ${
                      dragIdx === idx
                        ? 'border-emerald-400 opacity-60'
                        : 'border-white/10 bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex flex-col items-center">
                      {loaded.thumbnails[pageIdx] ? (
                        <img
                          src={loaded.thumbnails[pageIdx]}
                          alt={`Page ${pageIdx + 1}`}
                          className="pointer-events-none h-36 w-auto rounded shadow"
                        />
                      ) : (
                        <div className="flex h-36 w-24 items-center justify-center rounded bg-white/[0.08] text-xs text-neutral-500">
                          Loading…
                        </div>
                      )}
                      <span className="mt-2 text-xs font-medium text-neutral-400">
                        Page {pageIdx + 1} → position {idx + 1}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-center gap-1">
                      <button onClick={() => move(idx, -1)} disabled={idx === 0} className="rounded-lg px-2.5 py-1 text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move earlier">←</button>
                      <button onClick={() => move(idx, 1)} disabled={idx === order.length - 1} className="rounded-lg px-2.5 py-1 text-neutral-200 transition hover:bg-white/[0.08] disabled:opacity-30" aria-label="Move later">→</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton icon="download" onClick={apply} disabled={busy}>
                  {busy ? 'Working…' : 'Download reordered PDF'}
                </PrimaryButton>
                <GhostButton
                  onClick={() =>
                    setOrder(Array.from({ length: loaded.pageCount }, (_, i) => i))
                  }
                >
                  Reset order
                </GhostButton>
              </div>
              {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
            </>
          )}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}
