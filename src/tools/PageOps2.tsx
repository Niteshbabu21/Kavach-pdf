import { useEffect, useState } from 'react';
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
import { ActionIcon } from '../components/icons';
import {
  duplicatePages,
  extractPages,
  insertBlankPages,
  insertPagesFrom,
  replacePages,
  reversePages,
} from '../lib/ops';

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

function SelectGrid({
  loaded,
  selected,
  onToggle,
}: {
  loaded: LoadedPdf;
  selected: Set<number>;
  onToggle: (i: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {Array.from({ length: loaded.pageCount }, (_, i) => (
        <PageThumb
          key={i}
          src={loaded.thumbnails[i]}
          pageNumber={i + 1}
          selected={selected.has(i)}
          onClick={() => onToggle(i)}
          badge={
            selected.has(i) ? (
              <span className="kavach-badge-pop absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                <ActionIcon name="check" className="h-3 w-3" />
              </span>
            ) : undefined
          }
        />
      ))}
    </div>
  );
}

function useSelection(file: File | null) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  useEffect(() => setSelected(new Set()), [file]);
  const toggle = (i: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  return { selected, setSelected, toggle };
}

const inputCls =
  'rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';
const chipCls = (active: boolean) =>
  `rounded-xl px-4 py-2 text-sm font-medium transition ${
    active
      ? 'bg-emerald-500 text-white'
      : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
  }`;

// ---------------------------------------------------------------------------

export function DuplicateTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const { selected, toggle } = useSelection(file);
  const [mode, setMode] = useState<'after' | 'end'>('after');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded || selected.size === 0) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const bytes = await duplicatePages(loaded.bytes, [...selected], mode);
      downloadBytes(bytes, `${baseName(loaded.file.name)}-duplicated.pdf`);
      setDone(`Duplicated ${selected.size} page(s). New document has ${loaded.pageCount + selected.size} pages.`);
    } catch {
      setError('Could not duplicate pages. The file may be protected.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell title="Duplicate pages" description="Select pages to copy. Copies go right after each original, or all together at the end." onBack={onBack}>
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-2">
                  <button className={chipCls(mode === 'after')} onClick={() => setMode('after')}>After each original</button>
                  <button className={chipCls(mode === 'end')} onClick={() => setMode('end')}>At the end</button>
                </div>
                <span className="text-sm text-neutral-400">{selected.size} page(s) selected</span>
              </div>
              <SelectGrid loaded={loaded} selected={selected} onToggle={toggle} />
              <PrimaryButton icon="download" onClick={apply} disabled={busy || selected.size === 0}>
                {busy ? 'Working…' : 'Duplicate & download'}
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

export function ExtractPagesTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const { selected, toggle } = useSelection(file);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded || selected.size === 0) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const bytes = await extractPages(loaded.bytes, [...selected]);
      downloadBytes(bytes, `${baseName(loaded.file.name)}-extracted.pdf`);
      setDone(`Extracted ${selected.size} page(s) into a new PDF.`);
    } catch {
      setError('Could not extract pages. The file may be protected.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell title="Extract pages" description="Pick the pages you want to keep — they become a new PDF in document order." onBack={onBack}>
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <p className="text-sm text-neutral-400">{selected.size} of {loaded.pageCount} pages selected</p>
              <SelectGrid loaded={loaded} selected={selected} onToggle={toggle} />
              <PrimaryButton icon="download" onClick={apply} disabled={busy || selected.size === 0}>
                {busy ? 'Working…' : 'Extract & download'}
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

export function InsertBlankTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const [position, setPosition] = useState<'start' | 'after' | 'end'>('after');
  const [afterPage, setAfterPage] = useState(1);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const at =
        position === 'start' ? 0 :
        position === 'end' ? loaded.pageCount :
        Math.min(Math.max(afterPage, 1), loaded.pageCount);
      const bytes = await insertBlankPages(loaded.bytes, at, Math.max(1, count));
      downloadBytes(bytes, `${baseName(loaded.file.name)}-with-blank-pages.pdf`);
      setDone(`Inserted ${Math.max(1, count)} blank page(s). New document has ${loaded.pageCount + Math.max(1, count)} pages.`);
    } catch {
      setError('Could not insert blank pages. The file may be protected.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell title="Insert blank pages" description="Add empty pages at the start, after a chosen page, or at the end. Blank pages match the size of their neighbours." onBack={onBack}>
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <div className="flex flex-wrap items-end gap-5">
                <div className="flex gap-2">
                  <button className={chipCls(position === 'start')} onClick={() => setPosition('start')}>At start</button>
                  <button className={chipCls(position === 'after')} onClick={() => setPosition('after')}>After page…</button>
                  <button className={chipCls(position === 'end')} onClick={() => setPosition('end')}>At end</button>
                </div>
                {position === 'after' && (
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-neutral-200">After page</span>
                    <input type="number" min={1} max={loaded.pageCount} value={afterPage}
                      onChange={(e) => setAfterPage(Number(e.target.value) || 1)} className={`w-24 ${inputCls}`} />
                  </label>
                )}
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-neutral-200">How many</span>
                  <input type="number" min={1} max={50} value={count}
                    onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className={`w-24 ${inputCls}`} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: loaded.pageCount }, (_, i) => (
                  <PageThumb key={i} src={loaded.thumbnails[i]} pageNumber={i + 1} />
                ))}
              </div>
              <PrimaryButton icon="download" onClick={apply} disabled={busy}>
                {busy ? 'Working…' : 'Insert & download'}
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

export function ReverseTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const { file, setFile, loaded, error: loadError } = useSinglePdf(initialFile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const bytes = await reversePages(loaded.bytes);
      downloadBytes(bytes, `${baseName(loaded.file.name)}-reversed.pdf`);
      setDone(`Reversed all ${loaded.pageCount} pages. Download started.`);
    } catch {
      setError('Could not reverse this PDF. The file may be protected.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell title="Reverse page order" description="Flip the whole document — the last page becomes the first. Handy for scans that came out backwards." onBack={onBack}>
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <FileHeader loaded={loaded} onReset={() => { setFile(null); setDone(null); }} />
          {loaded && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: loaded.pageCount }, (_, i) => (
                  <PageThumb key={i} src={loaded.thumbnails[i]} pageNumber={i + 1} />
                ))}
              </div>
              <PrimaryButton icon="download" onClick={apply} disabled={busy}>
                {busy ? 'Working…' : `Reverse ${loaded.pageCount} pages & download`}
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

// ---------------------------------------------------------------------------
// Two-document tools: insert from / replace with another PDF
// ---------------------------------------------------------------------------

function TwoDocTool({
  mode,
  onBack,
  initialFile,
}: {
  mode: 'insert' | 'replace';
  onBack: () => void;
  initialFile?: File | null;
}) {
  const target = useSinglePdf(initialFile);
  const source = useSinglePdf(null);
  const { selected, toggle } = useSelection(source.file);
  const [atPage, setAtPage] = useState(1); // insert: after this page (0 = start)
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!target.loaded || !source.loaded || selected.size === 0) return;
    setBusy(true); setError(null); setDone(null);
    try {
      let bytes: Uint8Array;
      if (mode === 'insert') {
        const at = Math.min(Math.max(atPage, 0), target.loaded.pageCount);
        bytes = await insertPagesFrom(target.loaded.bytes, source.loaded.bytes, [...selected], at);
        setDone(`Inserted ${selected.size} page(s) from ${source.loaded.file.name}.`);
      } else {
        const from = Math.min(Math.max(fromPage, 1), target.loaded.pageCount) - 1;
        const to = Math.min(Math.max(toPage, fromPage), target.loaded.pageCount) - 1;
        bytes = await replacePages(target.loaded.bytes, source.loaded.bytes, [...selected], from, to);
        setDone(`Replaced pages ${from + 1}–${to + 1} with ${selected.size} page(s) from ${source.loaded.file.name}.`);
      }
      downloadBytes(bytes, `${baseName(target.loaded.file.name)}-${mode === 'insert' ? 'inserted' : 'replaced'}.pdf`);
    } catch {
      setError('Could not process these PDFs. One of them may be protected.');
    } finally { setBusy(false); }
  };

  const title = mode === 'insert' ? 'Insert pages from another PDF' : 'Replace pages';
  const description =
    mode === 'insert'
      ? 'Choose your main PDF, then a second PDF, pick pages from it, and insert them where you want.'
      : 'Swap a page range in your main PDF for pages from a second PDF.';

  return (
    <ToolShell title={title} description={description} onBack={onBack}>
      <div className="space-y-6">
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">1 · Main PDF</h2>
          {!target.file ? (
            <DropZone accept="application/pdf" label="Drop the main PDF" onFiles={(f) => target.setFile(f[0])} />
          ) : (
            <FileHeader loaded={target.loaded} onReset={() => target.setFile(null)} />
          )}
        </section>
        {target.loaded && (
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">2 · Second PDF</h2>
            {!source.file ? (
              <DropZone accept="application/pdf" label="Drop the second PDF" onFiles={(f) => source.setFile(f[0])} />
            ) : (
              <div className="space-y-4">
                <FileHeader loaded={source.loaded} onReset={() => source.setFile(null)} />
                {source.loaded && (
                  <>
                    <p className="text-sm text-neutral-400">
                      Pick pages from the second PDF — {selected.size} selected
                    </p>
                    <SelectGrid loaded={source.loaded} selected={selected} onToggle={toggle} />
                  </>
                )}
              </div>
            )}
          </section>
        )}
        {target.loaded && source.loaded && (
          <section className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
              3 · {mode === 'insert' ? 'Where to insert' : 'Pages to replace'}
            </h2>
            {mode === 'insert' ? (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-neutral-200">
                  Insert after page (0 = at the very start, max {target.loaded.pageCount})
                </span>
                <input type="number" min={0} max={target.loaded.pageCount} value={atPage}
                  onChange={(e) => setAtPage(Number(e.target.value) || 0)} className={`w-28 ${inputCls}`} />
              </label>
            ) : (
              <div className="flex flex-wrap gap-5">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-neutral-200">Replace from page</span>
                  <input type="number" min={1} max={target.loaded.pageCount} value={fromPage}
                    onChange={(e) => setFromPage(Number(e.target.value) || 1)} className={`w-28 ${inputCls}`} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-neutral-200">To page</span>
                  <input type="number" min={1} max={target.loaded.pageCount} value={toPage}
                    onChange={(e) => setToPage(Number(e.target.value) || 1)} className={`w-28 ${inputCls}`} />
                </label>
              </div>
            )}
            <PrimaryButton icon="download" onClick={apply} disabled={busy || selected.size === 0}>
              {busy ? 'Working…' : mode === 'insert' ? 'Insert & download' : 'Replace & download'}
            </PrimaryButton>
            {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
          </section>
        )}
      </div>
      <ErrorNote message={error ?? target.error ?? source.error} />
    </ToolShell>
  );
}

export function InsertPagesTool(props: { onBack: () => void; initialFile?: File | null }) {
  return <TwoDocTool mode="insert" {...props} />;
}

export function ReplacePagesTool(props: { onBack: () => void; initialFile?: File | null }) {
  return <TwoDocTool mode="replace" {...props} />;
}
