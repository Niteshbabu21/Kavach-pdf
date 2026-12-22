import { useMemo, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  FileChip,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import { baseName, downloadBlob, formatBytes } from '../lib/files';
import { stripImageMetadata } from '../lib/exif';
import type { StripResult } from '../lib/exif';
import { csvToXlsx, spreadsheetToCsv } from '../lib/convertExtra';
import {
  UNIT_GROUPS,
  base64DecodeText,
  base64EncodeText,
  base64ToBytes,
  bytesToBase64,
  convertUnit,
  formatJson,
  generateUuid,
  hashBytes,
  jsonErrorPosition,
} from '../lib/textTools';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';
const labelClass = 'mb-1.5 block text-sm font-medium text-neutral-200';
const noteClass = 'text-sm leading-relaxed text-neutral-400';

function ChipRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            value === o.value
              ? 'bg-emerald-400 text-emerald-950'
              : 'bg-white/[0.06] text-neutral-300 hover:bg-white/[0.1]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- EXIF remover ---------------- */

export function ExifRemoverTool({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<
    { file: File; result: StripResult }[]
  >([]);
  const [error, setError] = useState<string | null>(null);

  const load = async (files: File[]) => {
    setError(null);
    const next: { file: File; result: StripResult }[] = [];
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = stripImageMetadata(bytes);
      if (result.format === 'unknown') {
        setError(
          `${file.name} is not a JPEG, PNG or WebP image, so its metadata cannot be stripped here.`,
        );
        continue;
      }
      next.push({ file, result });
    }
    setItems(next);
  };

  const downloadOne = (item: { file: File; result: StripResult }) => {
    const copy = new Uint8Array(item.result.bytes.byteLength);
    copy.set(item.result.bytes);
    downloadBlob(
      new Blob([copy.buffer], { type: item.file.type || 'image/jpeg' }),
      `${baseName(item.file.name)}-clean.${item.file.name.split('.').pop()}`,
    );
  };

  return (
    <ToolShell
      title="Remove photo metadata"
      description="Photos carry hidden data — where they were taken, on which phone, and when. See what is inside your photo, then strip it out before sharing. The image itself is not re-encoded, so quality is untouched."
      onBack={onBack}
    >
      <div className="space-y-5">
        <DropZone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          multiple
          onFiles={load}
          label="Drop photos"
          hint="JPEG, PNG or WebP. Several at once is fine."
        />
        <ErrorNote message={error} />
        {items.map((item, i) => (
          <div
            key={i}
            className="rounded-2xl border border-white/10 bg-white/[0.04] p-5"
          >
            <FileChip file={item.file} />
            {item.result.findings.length > 0 ? (
              <ul className="mt-4 space-y-2">
                {item.result.findings.map((f, j) => (
                  <li key={j} className="flex flex-wrap gap-x-3 text-sm">
                    <span className="font-bold text-amber-300">{f.label}</span>
                    <span className="text-neutral-400">{f.detail}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`mt-4 ${noteClass}`}>
                No metadata found in this file — it is already clean.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <PrimaryButton icon="download" onClick={() => downloadOne(item)}>
                Download cleaned photo
              </PrimaryButton>
              {item.result.removedBytes > 0 && (
                <span className="text-sm text-neutral-400">
                  Removes {formatBytes(item.result.removedBytes)} of metadata
                </span>
              )}
            </div>
          </div>
        ))}
        {items.length > 1 && (
          <GhostButton
            icon="download"
            onClick={() => items.forEach(downloadOne)}
          >
            Download all {items.length} cleaned photos
          </GhostButton>
        )}
      </div>
    </ToolShell>
  );
}

/* ---------------- SVG converter ---------------- */

export function SvgConvertTool({ onBack }: { onBack: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [svgText, setSvgText] = useState('');
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [size, setSize] = useState(1024);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const convert = async () => {
    if (!svgText) return;
    setBusy(true);
    setError(null);
    try {
      const blob = new Blob([svgText], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('That SVG could not be rendered.'));
        img.src = url;
      });
      const ratio =
        img.naturalWidth && img.naturalHeight
          ? img.naturalHeight / img.naturalWidth
          : 1;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = Math.max(1, Math.round(size * ratio));
      const ctx = canvas.getContext('2d')!;
      if (format === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const out = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, format === 'png' ? 'image/png' : 'image/jpeg', 0.92),
      );
      if (!out) throw new Error('Conversion failed.');
      downloadBlob(out, `${baseName(file?.name ?? 'image')}.${format}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="SVG converter"
      description="Turn an SVG logo or icon into a PNG or JPG at the size you need. External references inside the SVG are not loaded."
      onBack={onBack}
    >
      <div className="space-y-5">
        <DropZone
          accept=".svg,image/svg+xml"
          onFiles={async (files) => {
            setFile(files[0]);
            setSvgText(await files[0].text());
          }}
          label="Drop an SVG file"
          hint="Logos, icons, illustrations."
        />
        {file && <FileChip file={file} />}
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <span className={labelClass}>Format</span>
            <ChipRow
              options={[
                { value: 'png', label: 'PNG' },
                { value: 'jpg', label: 'JPG' },
              ]}
              value={format}
              onChange={setFormat}
            />
          </div>
          <label className="block">
            <span className={labelClass}>Width (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className={`${inputClass} w-36`}
            />
          </label>
        </div>
        <PrimaryButton icon="download" onClick={convert} disabled={!svgText || busy}>
          {busy ? 'Converting…' : `Download ${format.toUpperCase()}`}
        </PrimaryButton>
        <ErrorNote message={error} />
      </div>
    </ToolShell>
  );
}

/* ---------------- CSV ↔ Excel ---------------- */

export function CsvExcelTool({ onBack }: { onBack: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const isCsv = file?.name.toLowerCase().endsWith('.csv');

  const convert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      if (isCsv) {
        downloadBlob(await csvToXlsx(file), `${baseName(file.name)}.xlsx`);
        setDone('Converted to Excel. Download started.');
      } else {
        const csv = await spreadsheetToCsv(file);
        downloadBlob(
          new Blob([csv], { type: 'text/csv;charset=utf-8' }),
          `${baseName(file.name)}.csv`,
        );
        setDone('Converted the first sheet to CSV. Download started.');
      }
    } catch {
      setError('Could not read that file. Use a .csv or .xlsx spreadsheet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="CSV ↔ Excel"
      description="Convert a CSV file into an Excel workbook, or an Excel sheet into CSV. For workbooks with several sheets, the first sheet is used for CSV."
      onBack={onBack}
    >
      <div className="space-y-5">
        {!file ? (
          <DropZone
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onFiles={(files) => setFile(files[0])}
            label="Drop a CSV or Excel file"
            hint="The direction is picked from the file type."
          />
        ) : (
          <>
            <FileChip file={file} extra={isCsv ? 'CSV → Excel' : 'Excel → CSV'} />
            <div className="flex flex-wrap gap-3">
              <PrimaryButton icon="download" onClick={convert} disabled={busy}>
                {busy ? 'Converting…' : isCsv ? 'Download .xlsx' : 'Download .csv'}
              </PrimaryButton>
              <GhostButton icon="refresh" onClick={() => setFile(null)} disabled={busy}>
                Choose another file
              </GhostButton>
            </div>
          </>
        )}
        {done && <p className="text-sm font-medium text-emerald-300">{done}</p>}
        <ErrorNote message={error} />
      </div>
    </ToolShell>
  );
}

/* ---------------- JSON formatter ---------------- */

export function JsonFormatterTool({ onBack }: { onBack: () => void }) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'2' | '4' | 'minify'>('2');
  const [copied, setCopied] = useState(false);

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null };
    const problem = jsonErrorPosition(input);
    if (problem) return { output: '', error: problem };
    return {
      output: formatJson(input, mode === 'minify' ? 'minify' : Number(mode)),
      error: null,
    };
  }, [input, mode]);

  return (
    <ToolShell
      title="JSON formatter"
      description="Pretty-print, validate or minify JSON. Errors are reported with the parser's position message so you can find the broken line."
      onBack={onBack}
    >
      <div className="space-y-5">
        <div>
          <span className={labelClass}>Style</span>
          <ChipRow
            options={[
              { value: '2', label: '2 spaces' },
              { value: '4', label: '4 spaces' },
              { value: 'minify', label: 'Minify' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <label className="block">
            <span className={labelClass}>JSON</span>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={14}
              spellCheck={false}
              placeholder={'{"name":"Kavach","tools":52}'}
              className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
            />
          </label>
          <label className="block">
            <span className={labelClass}>
              Result{' '}
              {input.trim() && !error && (
                <span className="font-normal text-emerald-300">· valid JSON</span>
              )}
            </span>
            <textarea
              value={output}
              readOnly
              rows={14}
              spellCheck={false}
              className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
            />
          </label>
        </div>
        <ErrorNote message={error} />
        {output && (
          <div className="flex flex-wrap gap-3">
            <PrimaryButton
              icon="copy"
              onClick={async () => {
                await navigator.clipboard.writeText(output);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? 'Copied' : 'Copy result'}
            </PrimaryButton>
            <GhostButton
              icon="download"
              onClick={() =>
                downloadBlob(
                  new Blob([output], { type: 'application/json' }),
                  'formatted.json',
                )
              }
            >
              Download .json
            </GhostButton>
          </div>
        )}
      </div>
    </ToolShell>
  );
}

/* ---------------- Base64 ---------------- */

export function Base64Tool({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const output = useMemo(() => {
    if (!input) return '';
    try {
      return mode === 'encode' ? base64EncodeText(input) : base64DecodeText(input);
    } catch {
      return '';
    }
  }, [input, mode]);

  const fileToBase64 = async (files: File[]) => {
    const bytes = new Uint8Array(await files[0].arrayBuffer());
    setMode('encode');
    setInput('');
    downloadBlob(
      new Blob([bytesToBase64(bytes)], { type: 'text/plain' }),
      `${baseName(files[0].name)}.base64.txt`,
    );
  };

  const base64ToFile = () => {
    try {
      const bytes = base64ToBytes(input);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(new Blob([copy.buffer]), 'decoded-file.bin');
      setError(null);
    } catch {
      setError('That is not valid Base64.');
    }
  };

  return (
    <ToolShell
      title="Base64 encode / decode"
      description="Encode text or a file to Base64, and decode it back. Unicode text is handled correctly."
      onBack={onBack}
    >
      <div className="space-y-5">
        <ChipRow
          options={[
            { value: 'encode', label: 'Encode' },
            { value: 'decode', label: 'Decode' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <div className="grid gap-5 lg:grid-cols-2">
          <label className="block">
            <span className={labelClass}>
              {mode === 'encode' ? 'Text' : 'Base64'}
            </span>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={8}
              spellCheck={false}
              className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
            />
          </label>
          <label className="block">
            <span className={labelClass}>
              {mode === 'encode' ? 'Base64' : 'Text'}
            </span>
            <textarea
              value={output}
              readOnly
              rows={8}
              spellCheck={false}
              placeholder={
                input && !output ? 'That input could not be decoded.' : ''
              }
              className={`${inputClass} resize-y font-mono text-sm leading-relaxed`}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {output && (
            <PrimaryButton
              icon="copy"
              onClick={() => navigator.clipboard.writeText(output)}
            >
              Copy result
            </PrimaryButton>
          )}
          {mode === 'decode' && input && (
            <GhostButton icon="download" onClick={base64ToFile}>
              Decode to file
            </GhostButton>
          )}
        </div>
        <DropZone
          accept="*/*"
          onFiles={fileToBase64}
          label="Encode a file"
          hint="Any file — the Base64 text downloads as a .txt."
        />
        <ErrorNote message={error} />
      </div>
    </ToolShell>
  );
}

/* ---------------- Hash generator ---------------- */

type HashAlgo = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export function HashTool({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState('');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [source, setSource] = useState('');

  const compute = async (bytes: Uint8Array, label: string) => {
    const algos: HashAlgo[] = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
    const next: Record<string, string> = {};
    for (const algo of algos) next[algo] = await hashBytes(bytes, algo);
    setHashes(next);
    setSource(label);
  };

  return (
    <ToolShell
      title="Hash generator"
      description="SHA-1, SHA-256, SHA-384 and SHA-512 fingerprints for text or a file — useful for verifying a download matches the checksum a site published. Computed with your browser's WebCrypto."
      onBack={onBack}
    >
      <div className="space-y-5">
        <label className="block">
          <span className={labelClass}>Text</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            className={`${inputClass} resize-y leading-relaxed`}
          />
        </label>
        <PrimaryButton
          icon="play"
          onClick={() =>
            compute(new TextEncoder().encode(text), 'the text above')
          }
          disabled={!text}
        >
          Hash text
        </PrimaryButton>
        <DropZone
          accept="*/*"
          onFiles={async (files) =>
            compute(
              new Uint8Array(await files[0].arrayBuffer()),
              files[0].name,
            )
          }
          label="Hash a file"
          hint="The file is read on this device."
        />
        {Object.keys(hashes).length > 0 && (
          <div className="space-y-3">
            <p className={noteClass}>Hashes for {source}:</p>
            {Object.entries(hashes).map(([algo, value]) => (
              <div
                key={algo}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3"
              >
                <span className="w-20 font-mono text-sm font-bold text-emerald-300">
                  {algo}
                </span>
                <span className="min-w-0 flex-1 break-all font-mono text-sm text-neutral-100">
                  {value}
                </span>
                <GhostButton
                  icon="copy"
                  onClick={() => navigator.clipboard.writeText(value)}
                >
                  Copy
                </GhostButton>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
}

/* ---------------- UUID generator ---------------- */

export function UuidTool({ onBack }: { onBack: () => void }) {
  const [count, setCount] = useState(5);
  const [uuids, setUuids] = useState<string[]>(() =>
    Array.from({ length: 5 }, generateUuid),
  );
  const [copied, setCopied] = useState(false);

  return (
    <ToolShell
      title="UUID generator"
      description="Random version-4 UUIDs from your browser's secure random generator."
      onBack={onBack}
    >
      <div className="max-w-2xl space-y-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className={labelClass}>How many</span>
            <input
              type="number"
              min={1}
              max={500}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className={`${inputClass} w-32`}
            />
          </label>
          <PrimaryButton
            icon="refresh"
            onClick={() =>
              setUuids(
                Array.from(
                  { length: Math.min(500, Math.max(1, count || 1)) },
                  generateUuid,
                ),
              )
            }
          >
            Generate
          </PrimaryButton>
          <GhostButton
            icon="copy"
            onClick={async () => {
              await navigator.clipboard.writeText(uuids.join('\n'));
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? 'Copied' : 'Copy all'}
          </GhostButton>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <ul className="space-y-1.5 font-mono text-[15px] text-neutral-100">
            {uuids.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      </div>
    </ToolShell>
  );
}

/* ---------------- Unit converter ---------------- */

export function UnitConverterTool({ onBack }: { onBack: () => void }) {
  const [groupId, setGroupId] = useState('length');
  const group = UNIT_GROUPS.find((g) => g.id === groupId)!;
  const [from, setFrom] = useState('km');
  const [to, setTo] = useState('mi');
  const [value, setValue] = useState('10');

  const numeric = Number(value);
  const result =
    value.trim() !== '' && Number.isFinite(numeric)
      ? convertUnit(groupId, numeric, from, to)
      : null;

  const changeGroup = (id: string) => {
    setGroupId(id);
    const g = UNIT_GROUPS.find((x) => x.id === id)!;
    setFrom(g.units[0].id);
    setTo(g.units[1].id);
  };

  const format = (n: number) =>
    Math.abs(n) !== 0 && (Math.abs(n) < 0.0001 || Math.abs(n) >= 1e12)
      ? n.toExponential(6)
      : Number(n.toPrecision(10)).toLocaleString('en-IN', {
          maximumFractionDigits: 8,
        });

  return (
    <ToolShell
      title="Unit converter"
      description="Length, weight, temperature, data, speed and area — including acres and square feet for property sizes."
      onBack={onBack}
    >
      <div className="max-w-3xl space-y-6">
        <ChipRow
          options={UNIT_GROUPS.map((g) => ({ value: g.id, label: g.label }))}
          value={groupId}
          onChange={changeGroup}
        />
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
          <label className="block">
            <span className={labelClass}>From</span>
            <input
              type="number"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={inputClass}
            />
            <select
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`${inputClass} mt-2`}
            >
              {group.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn-glass px-4 py-2.5"
            aria-label="Swap units"
            onClick={() => {
              setFrom(to);
              setTo(from);
              if (result !== null) setValue(String(result));
            }}
          >
            ⇄
          </button>
          <label className="block">
            <span className={labelClass}>To</span>
            <input
              value={result !== null ? format(result) : ''}
              readOnly
              className={inputClass}
            />
            <select
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={`${inputClass} mt-2`}
            >
              {group.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {result !== null && (
          <p className={noteClass}>
            {value} {group.units.find((u) => u.id === from)?.label} ={' '}
            <span className="font-bold text-neutral-50">{format(result)}</span>{' '}
            {group.units.find((u) => u.id === to)?.label}
          </p>
        )}
      </div>
    </ToolShell>
  );
}
