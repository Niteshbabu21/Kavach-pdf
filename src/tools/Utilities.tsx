import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ErrorNote, GhostButton, PrimaryButton, ToolShell } from '../components/ui';
import { ActionIcon } from '../components/icons';
import { downloadBlob } from '../lib/files';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';
const labelClass = 'mb-1.5 block text-sm font-medium text-neutral-200';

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
              ? 'bg-emerald-500 text-white'
              : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-emerald-400/70'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ QR */

type QrMode = 'text' | 'wifi';
type EcLevel = 'L' | 'M' | 'Q' | 'H';

function escapeWifi(value: string): string {
  return value.replace(/([\\;,":])/g, '\\$1');
}

export function QrCodeTool({
  onBack,
  preset,
}: {
  onBack: () => void;
  preset?: string;
}) {
  const [mode, setMode] = useState<QrMode>(preset === 'wifi' ? 'wifi' : 'text');
  const [text, setText] = useState('');
  const [ssid, setSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [encryption, setEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [hidden, setHidden] = useState(false);
  const [size, setSize] = useState(512);
  const [ecLevel, setEcLevel] = useState<EcLevel>('M');
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const payload = useMemo(() => {
    if (mode === 'text') return text.trim();
    if (!ssid.trim()) return '';
    const parts = [`WIFI:T:${encryption};S:${escapeWifi(ssid.trim())};`];
    if (encryption !== 'nopass') parts.push(`P:${escapeWifi(wifiPassword)};`);
    if (hidden) parts.push('H:true;');
    parts.push(';');
    return parts.join('');
  }, [mode, text, ssid, wifiPassword, encryption, hidden]);

  useEffect(() => {
    let cancelled = false;
    if (!payload) {
      setPreview(null);
      setError(null);
      return;
    }
    QRCode.toDataURL(payload, { width: 512, margin: 2, errorCorrectionLevel: ecLevel })
      .then((url) => {
        if (!cancelled) {
          setPreview(url);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null);
          setError('That content is too long for a QR code at this error-correction level. Shorten it or choose a lower level.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [payload, ecLevel]);

  const downloadPng = async () => {
    try {
      const url = await QRCode.toDataURL(payload, {
        width: size,
        margin: 2,
        errorCorrectionLevel: ecLevel,
      });
      downloadBlob(await (await fetch(url)).blob(), 'kavach-qr.png');
    } catch {
      setError('Could not generate the PNG. Try a lower error-correction level.');
    }
  };

  const downloadSvg = async () => {
    try {
      const svg = await QRCode.toString(payload, {
        type: 'svg',
        width: size,
        margin: 2,
        errorCorrectionLevel: ecLevel,
      });
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'kavach-qr.svg');
    } catch {
      setError('Could not generate the SVG. Try a lower error-correction level.');
    }
  };

  return (
    <ToolShell
      title="QR Code Generator"
      description="Turn a link, text or your Wi-Fi details into a QR code. Generated on your device — your Wi-Fi password is never sent anywhere."
      onBack={onBack}
    >
      <div className="grid gap-8 md:grid-cols-[1fr_auto]">
        <div className="space-y-5">
          <ChipRow
            options={[
              { value: 'text', label: 'Link or text' },
              { value: 'wifi', label: 'Wi-Fi' },
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'text' ? (
            <label className="block">
              <span className={labelClass}>Link or text</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="https://example.com"
                className={inputClass}
              />
            </label>
          ) : (
            <div className="space-y-4">
              <label className="block">
                <span className={labelClass}>Network name (SSID)</span>
                <input value={ssid} onChange={(e) => setSsid(e.target.value)} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Password</span>
                <input
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  disabled={encryption === 'nopass'}
                  className={`${inputClass} disabled:opacity-40`}
                />
              </label>
              <div>
                <span className={labelClass}>Security</span>
                <ChipRow
                  options={[
                    { value: 'WPA', label: 'WPA / WPA2' },
                    { value: 'WEP', label: 'WEP' },
                    { value: 'nopass', label: 'Open network' },
                  ]}
                  value={encryption}
                  onChange={setEncryption}
                />
              </div>
              <label className="flex items-center gap-2.5 text-sm text-neutral-200">
                <input
                  type="checkbox"
                  checked={hidden}
                  onChange={(e) => setHidden(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
                Hidden network
              </label>
            </div>
          )}

          <div className="flex flex-wrap gap-x-10 gap-y-5">
            <div>
              <span className={labelClass}>Download size</span>
              <ChipRow
                options={[
                  { value: '256', label: '256 px' },
                  { value: '512', label: '512 px' },
                  { value: '1024', label: '1024 px' },
                ]}
                value={String(size)}
                onChange={(v) => setSize(Number(v))}
              />
            </div>
            <div>
              <span className={labelClass}>Error correction</span>
              <ChipRow
                options={[
                  { value: 'L', label: 'L · 7%' },
                  { value: 'M', label: 'M · 15%' },
                  { value: 'Q', label: 'Q · 25%' },
                  { value: 'H', label: 'H · 30%' },
                ]}
                value={ecLevel}
                onChange={setEcLevel}
              />
            </div>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-neutral-500">
            Higher error correction keeps the code scannable if part of it is
            damaged or covered, but holds less text.
          </p>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="flex h-64 w-64 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            {preview ? (
              <img src={preview} alt="QR code preview" className="h-full w-full" />
            ) : (
              <p className="px-4 text-center text-sm text-neutral-500">
                {mode === 'wifi' ? 'Enter your network name to see the code.' : 'Type a link or text to see the code.'}
              </p>
            )}
          </div>
          <div className="flex gap-3">
            <PrimaryButton icon="download" onClick={downloadPng} disabled={!preview}>Download PNG</PrimaryButton>
            <GhostButton onClick={downloadSvg} disabled={!preview}>SVG</GhostButton>
          </div>
        </div>
      </div>
      <ErrorNote message={error} />
    </ToolShell>
  );
}

/* ------------------------------------------------------------ Password */

const CLASSES = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{}<>?/',
} as const;
type ClassId = keyof typeof CLASSES;
const AMBIGUOUS = /[Il1O0]/g;

function secureIndex(max: number): number {
  const limit = Math.floor(256 / max) * max;
  const buf = new Uint8Array(1);
  let value = limit;
  while (value >= limit) {
    crypto.getRandomValues(buf);
    value = buf[0];
  }
  return value % max;
}

function generatePassword(length: number, pools: string[]): string {
  const all = pools.join('');
  const chars: string[] = pools.map((pool) => pool[secureIndex(pool.length)]);
  while (chars.length < length) chars.push(all[secureIndex(all.length)]);
  // Fisher–Yates shuffle with secure randomness.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.slice(0, length).join('');
}

export function PasswordTool({ onBack }: { onBack: () => void }) {
  const [length, setLength] = useState(16);
  const [enabled, setEnabled] = useState<Record<ClassId, boolean>>({
    upper: true,
    lower: true,
    digits: true,
    symbols: true,
  });
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const pools = useMemo(
    () =>
      (Object.keys(CLASSES) as ClassId[])
        .filter((id) => enabled[id])
        .map((id) => (excludeAmbiguous ? CLASSES[id].replace(AMBIGUOUS, '') : CLASSES[id]))
        .filter((pool) => pool.length > 0),
    [enabled, excludeAmbiguous],
  );
  const poolSize = pools.reduce((sum, p) => sum + p.length, 0);
  const entropy = poolSize > 1 ? Math.round(length * Math.log2(poolSize)) : 0;
  const strength =
    entropy < 40 ? { label: 'Weak', bars: 1 }
    : entropy < 65 ? { label: 'Fair', bars: 2 }
    : entropy < 95 ? { label: 'Strong', bars: 3 }
    : { label: 'Very strong', bars: 4 };

  const regenerate = () => {
    setCopied(false);
    setPassword(pools.length ? generatePassword(Math.max(length, pools.length), pools) : '');
  };

  useEffect(regenerate, [length, pools]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const toggle = (id: ClassId) => {
    const next = { ...enabled, [id]: !enabled[id] };
    if (Object.values(next).some(Boolean)) setEnabled(next);
  };

  return (
    <ToolShell
      title="Password Generator"
      description="Strong random passwords generated with your browser's cryptographic random source. Nothing is stored or sent anywhere — copy it into your password manager."
      onBack={onBack}
    >
      <div className="max-w-2xl space-y-6">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p className="break-all font-mono text-lg leading-relaxed text-neutral-50" aria-live="polite">
            {password || '—'}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex gap-1.5" aria-hidden>
              {[1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  className={`h-1.5 w-10 rounded-full ${
                    bar <= strength.bars ? 'bg-emerald-500' : 'bg-white/[0.12]'
                  }`}
                />
              ))}
            </div>
            <span className="text-sm font-medium text-neutral-200">
              {strength.label} · about {entropy} bits of entropy
            </span>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <PrimaryButton onClick={copy} disabled={!password}>
              {copied ? (<><ActionIcon name="check" className="h-4 w-4" /> Copied</>) : (<><ActionIcon name="copy" className="h-4 w-4" /> Copy password</>)}
            </PrimaryButton>
            <GhostButton onClick={regenerate}>Generate another</GhostButton>
          </div>
        </div>

        <label className="flex items-center gap-4 text-sm text-neutral-200">
          <span className="w-32 font-medium">Length</span>
          <input
            type="range"
            min={8}
            max={64}
            step={1}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            className="w-56"
          />
          <span className="tabular-nums text-neutral-400">{length} characters</span>
        </label>

        <div className="space-y-3">
          {(
            [
              ['upper', 'Uppercase letters (A–Z)'],
              ['lower', 'Lowercase letters (a–z)'],
              ['digits', 'Digits (0–9)'],
              ['symbols', 'Symbols (!@#$…)'],
            ] as [ClassId, string][]
          ).map(([id, label]) => (
            <label key={id} className="flex items-center gap-2.5 text-sm text-neutral-200">
              <input
                type="checkbox"
                checked={enabled[id]}
                onChange={() => toggle(id)}
                className="h-4 w-4 accent-emerald-400"
              />
              {label}
            </label>
          ))}
          <label className="flex items-center gap-2.5 text-sm text-neutral-200">
            <input
              type="checkbox"
              checked={excludeAmbiguous}
              onChange={(e) => setExcludeAmbiguous(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
            Exclude look-alike characters (I, l, 1, O, 0)
          </label>
        </div>
        <p className="text-xs leading-relaxed text-neutral-500">
          At least one character from each selected group is always included.
          For most accounts, 16 characters with all groups on is plenty.
        </p>
      </div>
    </ToolShell>
  );
}

/* ---------------------------------------------------------- Word count */

const STOPWORDS = new Set(
  'the a an and or but if then else of at by for with about into through after over between out against during without before under around among is are was were be been being have has had do does did will would shall should can could may might must i you he she it we they this that these those as to in on not no yes so too very just'.split(' '),
);

export function WordCounterTool({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState('');

  const stats = useMemo(() => {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const sentences = trimmed
      ? trimmed.split(/[.!?…]+/).map((s) => s.trim()).filter(Boolean).length
      : 0;
    const paragraphs = trimmed
      ? trimmed.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).length
      : 0;
    const freq = new Map<string, number>();
    for (const raw of words) {
      const word = raw.toLowerCase().replace(/[^a-z0-9'-]/g, '');
      if (word.length < 3 || STOPWORDS.has(word)) continue;
      freq.set(word, (freq.get(word) ?? 0) + 1);
    }
    const keywords = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word, count]) => ({
        word,
        count,
        density: words.length ? (count / words.length) * 100 : 0,
      }));
    return {
      words: words.length,
      characters: text.length,
      charactersNoSpaces: text.replace(/\s/g, '').length,
      sentences,
      paragraphs,
      readingMinutes: words.length / 200,
      speakingMinutes: words.length / 130,
      avgWordLength: words.length
        ? words.reduce((sum, w) => sum + w.length, 0) / words.length
        : 0,
      keywords,
    };
  }, [text]);

  const formatTime = (minutes: number) => {
    if (minutes < 1) return `${Math.max(0, Math.round(minutes * 60))} sec`;
    return `${minutes.toFixed(1)} min`;
  };

  const cards: [string, string][] = [
    ['Words', stats.words.toLocaleString()],
    ['Characters', stats.characters.toLocaleString()],
    ['Without spaces', stats.charactersNoSpaces.toLocaleString()],
    ['Sentences', stats.sentences.toLocaleString()],
    ['Paragraphs', stats.paragraphs.toLocaleString()],
    ['Reading time', formatTime(stats.readingMinutes)],
    ['Speaking time', formatTime(stats.speakingMinutes)],
    ['Avg. word length', stats.avgWordLength ? stats.avgWordLength.toFixed(1) : '—'],
  ];

  return (
    <ToolShell
      title="Word Counter"
      description="Paste or type text to count words, characters and reading time, and see your most-used keywords. Counting happens as you type, on your device."
      onBack={onBack}
    >
      <div className="space-y-6">
        <div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder="Paste your essay, article or caption here…"
            className={`${inputClass} leading-relaxed`}
            aria-label="Text to count"
          />
          <div className="mt-3 flex gap-3">
            <GhostButton
              onClick={async () => {
                try {
                  setText(await navigator.clipboard.readText());
                } catch {
                  // Clipboard read needs permission; typing/pasting still works.
                }
              }}
            >
              Paste from clipboard
            </GhostButton>
            <GhostButton onClick={() => setText('')} disabled={!text}>
              Clear
            </GhostButton>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/[0.12] sm:grid-cols-4">
          {cards.map(([label, value]) => (
            <div key={label} className="bg-white/[0.04] px-4 py-4">
              <p className="text-2xl font-semibold tabular-nums tracking-tight text-neutral-50">
                {value}
              </p>
              <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-neutral-500">
                {label}
              </p>
            </div>
          ))}
        </div>

        {stats.keywords.length > 0 && (
          <div className="max-w-xl">
            <h2 className="text-sm font-semibold text-neutral-50">Most-used keywords</h2>
            <p className="mt-1 text-xs text-neutral-500">
              Common words like “the” and “and” are excluded.
            </p>
            <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
              {stats.keywords.map(({ word, count, density }) => (
                <li key={word} className="flex items-baseline justify-between py-2 text-sm">
                  <span className="font-medium text-neutral-50">{word}</span>
                  <span className="tabular-nums text-neutral-400">
                    {count}× · {density.toFixed(1)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ToolShell>
  );
}
