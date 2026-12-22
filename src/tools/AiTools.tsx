import { useMemo, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  FileChip,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import { baseName, downloadBlob, downloadBytes } from '../lib/files';
import { extractPageText, loadPdf, renderPage } from '../lib/pdf';
import { summarize } from '../lib/summarize';
import type { SummaryLength } from '../lib/summarize';
import { ocrImage, setOcrProgressHandler } from '../lib/ocr';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const inputClass =
  'w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';
const labelClass = 'mb-1.5 block text-sm font-medium text-neutral-200';
const noteClass = 'text-sm leading-relaxed text-neutral-400';

async function textFromFile(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const { doc } = await loadPdf(file);
    const parts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      parts.push((await extractPageText(doc, p)).text);
    }
    return parts.join('\n\n');
  }
  return file.text();
}

/* ---------------- AI Summarizer ---------------- */

export function SummarizerTool({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState('');
  const [length, setLength] = useState<SummaryLength>('medium');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () => (text.trim().split(/\s+/).length >= 40 ? summarize(text, length) : null),
    [text, length],
  );

  const load = async (files: File[]) => {
    setBusy(true);
    setError(null);
    try {
      const extracted = await textFromFile(files[0]);
      if (extracted.trim().length < 80) {
        setError(
          'Very little text could be read from that file. If it is a scanned PDF, run OCR PDF first, then paste the text here.',
        );
      }
      setText(extracted);
    } catch {
      setError('Could not read that file. Try a PDF or a plain .txt file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="AI Summarizer"
      description="Pulls the key sentences out of a long document. This is extractive summarisation — it picks the document's own most important sentences using TF-IDF scoring, on this device. Nothing is sent to an AI service, and no new text is invented."
      onBack={onBack}
    >
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <DropZone
            accept=".pdf,.txt,application/pdf,text/plain"
            onFiles={load}
            label="Drop a PDF or text file"
            hint="Or paste the text below. Scanned PDFs need OCR first."
          />
          <label className="block">
            <span className={labelClass}>Text to summarize</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={12}
              placeholder="Paste an article, report or chapter here…"
              className={`${inputClass} resize-y leading-relaxed`}
            />
          </label>
          <div>
            <span className={labelClass}>Summary length</span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['short', 'Short'],
                  ['medium', 'Medium'],
                  ['detailed', 'Detailed'],
                ] as [SummaryLength, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setLength(value)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    length === value
                      ? 'bg-emerald-400 text-emerald-950'
                      : 'bg-white/[0.06] text-neutral-300 hover:bg-white/[0.1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {busy && <p className={noteClass}>Reading the file…</p>}
          <ErrorNote message={error} />
        </div>

        <div className="space-y-5">
          {result && result.sentences.length > 0 ? (
            <>
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <p className="micro-label">Key sentences</p>
                <ul className="mt-4 space-y-3">
                  {result.sentences.map((s, i) => (
                    <li key={i} className="flex gap-3 leading-relaxed text-neutral-100">
                      <span className="font-mono text-sm text-emerald-300">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 border-t border-white/10 pt-4 text-xs text-neutral-500">
                  {result.sentences.length} of {result.sourceSentences} sentences ·{' '}
                  {result.sourceWords.toLocaleString()} words in the source
                </p>
              </div>
              {result.keywords.length > 0 && (
                <div>
                  <p className={labelClass}>Keywords</p>
                  <div className="flex flex-wrap gap-2">
                    {result.keywords.map((k) => (
                      <span
                        key={k}
                        className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-sm text-neutral-200"
                      >
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <PrimaryButton
                  icon="copy"
                  onClick={async () => {
                    await navigator.clipboard.writeText(result.sentences.join(' '));
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? 'Copied' : 'Copy summary'}
                </PrimaryButton>
                <GhostButton
                  icon="download"
                  onClick={() =>
                    downloadBlob(
                      new Blob(
                        [
                          result.sentences.join('\n\n') +
                            `\n\nKeywords: ${result.keywords.join(', ')}\n`,
                        ],
                        { type: 'text/plain' },
                      ),
                      'summary.txt',
                    )
                  }
                >
                  Download .txt
                </GhostButton>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/15 p-6">
              <p className={noteClass}>
                Add at least a few paragraphs and the key sentences will appear
                here. Works best on articles, reports and chapters — not on
                tables or forms.
              </p>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
}

/* ---------------- Translate ---------------- */

const LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'te', label: 'Telugu' },
  { code: 'ta', label: 'Tamil' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'ur', label: 'Urdu' },
  { code: 'bn', label: 'Bengali' },
  { code: 'mr', label: 'Marathi' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ar', label: 'Arabic' },
  { code: 'ja', label: 'Japanese' },
];

interface TranslatorInstance {
  translate: (text: string) => Promise<string>;
}
interface TranslatorApi {
  availability?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<string>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: EventTarget) => void;
  }) => Promise<TranslatorInstance>;
}

function translatorApi(): TranslatorApi | null {
  const w = window as unknown as {
    Translator?: TranslatorApi;
    translation?: { createTranslator: TranslatorApi['create'] };
  };
  if (w.Translator) return w.Translator;
  if (w.translation?.createTranslator) {
    return { create: (opts) => w.translation!.createTranslator(opts) };
  }
  return null;
}

export function TranslateTool({ onBack }: { onBack: () => void }) {
  const [source, setSource] = useState('en');
  const [target, setTarget] = useState('hi');
  const [text, setText] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const supported = typeof window !== 'undefined' && translatorApi() !== null;

  const run = async () => {
    const api = translatorApi();
    if (!api || !text.trim()) return;
    setBusy(true);
    setError(null);
    setOutput('');
    try {
      if (api.availability) {
        const availability = await api.availability({
          sourceLanguage: source,
          targetLanguage: target,
        });
        if (availability === 'unavailable') {
          setError(
            'That language pair is not available in this browser yet. Try another pair.',
          );
          return;
        }
        if (availability !== 'available') {
          setStatus('Downloading the language pack for on-device translation…');
        }
      }
      const translator = await api.create({
        sourceLanguage: source,
        targetLanguage: target,
      });
      setStatus('Translating on this device…');
      // Translate in chunks so long documents do not hit API limits.
      const chunks = text.match(/[\s\S]{1,1800}(?=\s|$)|[\s\S]{1,1800}/g) ?? [text];
      const parts: string[] = [];
      for (const chunk of chunks) {
        parts.push(await translator.translate(chunk));
      }
      setOutput(parts.join(' '));
      setStatus(null);
    } catch {
      setError(
        'Translation failed. The language pack may still be downloading — wait a moment and try again.',
      );
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell
      title="Translate"
      description="Translate text or a PDF using your browser's built-in on-device translator. The text stays on this device — Kavach does not send it to Google Translate or any other service."
      onBack={onBack}
    >
      {!supported ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] p-6">
          <p className="font-bold text-neutral-50">
            This browser cannot translate on-device.
          </p>
          <p className={`mt-2 ${noteClass}`}>
            Kavach uses Chrome's built-in Translator API so your text is never
            sent to a translation service. Open this page in a recent version of
            Google Chrome on desktop and the translator will work here. We would
            rather show you this message than quietly upload your text somewhere
            else.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-4">
            <label className="block">
              <span className={labelClass}>From</span>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className={inputClass}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn-glass mb-0.5 px-4 py-2.5"
              onClick={() => {
                setSource(target);
                setTarget(source);
                setText(output || text);
                setOutput('');
              }}
              aria-label="Swap languages"
            >
              ⇄ Swap
            </button>
            <label className="block">
              <span className={labelClass}>To</span>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className={inputClass}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <DropZone
            accept=".pdf,.txt,application/pdf,text/plain"
            onFiles={async (files) => {
              try {
                setText(await textFromFile(files[0]));
              } catch {
                setError('Could not read that file.');
              }
            }}
            label="Drop a PDF or text file"
            hint="Its text will be loaded below for translation."
          />

          <div className="grid gap-5 lg:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Text</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={10}
                placeholder="Type or paste text…"
                className={`${inputClass} resize-y leading-relaxed`}
              />
            </label>
            <label className="block">
              <span className={labelClass}>Translation</span>
              <textarea
                value={output}
                readOnly
                rows={10}
                placeholder="The translation will appear here."
                className={`${inputClass} resize-y leading-relaxed`}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton icon="play" onClick={run} disabled={busy || !text.trim()}>
              {busy ? 'Translating…' : 'Translate'}
            </PrimaryButton>
            {output && (
              <GhostButton
                icon="download"
                onClick={() =>
                  downloadBlob(
                    new Blob([output], { type: 'text/plain;charset=utf-8' }),
                    `translation-${target}.txt`,
                  )
                }
              >
                Download .txt
              </GhostButton>
            )}
            {status && <p className={noteClass}>{status}</p>}
          </div>
          <ErrorNote message={error} />
          <p className="text-xs leading-relaxed text-neutral-500">
            First use of a language pair downloads a small language pack into
            Chrome. After that it works offline. Translation quality is Chrome's
            on-device model — good for understanding documents, not a substitute
            for a human translator on legal text.
          </p>
        </div>
      )}
    </ToolShell>
  );
}

/* ---------------- OCR ---------------- */

export function OcrTool({
  onBack,
  initialFile,
}: {
  onBack: () => void;
  initialFile?: File | null;
}) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    text: string;
    confidence: number;
    pages: number;
  } | null>(null);

  const run = async (makeSearchable: boolean) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setOcrProgressHandler((status, p) => {
      if (status === 'recognizing text') {
        setProgress(`Reading text… ${Math.round(p * 100)}%`);
      } else if (p < 1) {
        setProgress('Loading the OCR engine (bundled with Kavach)…');
      }
    });
    try {
      const isPdf = file.name.toLowerCase().endsWith('.pdf');
      const texts: string[] = [];
      let confidenceTotal = 0;
      let pageCount = 0;

      if (isPdf) {
        const { doc } = await loadPdf(file);
        pageCount = doc.numPages;
        const outDoc = makeSearchable ? await PDFDocument.create() : null;
        const font = outDoc
          ? await outDoc.embedFont(StandardFonts.Helvetica)
          : null;
        for (let p = 1; p <= doc.numPages; p++) {
          setProgress(`Page ${p} of ${doc.numPages}…`);
          const canvas = await renderPage(doc, p, 2.2);
          const ocr = await ocrImage(canvas);
          texts.push(ocr.text.trim());
          confidenceTotal += ocr.confidence;
          if (outDoc && font) {
            const page = await doc.getPage(p);
            const viewport = page.getViewport({ scale: 1 });
            const jpg = await new Promise<Blob | null>((res) =>
              canvas.toBlob(res, 'image/jpeg', 0.85),
            );
            const img = await outDoc.embedJpg(await jpg!.arrayBuffer());
            const outPage = outDoc.addPage([viewport.width, viewport.height]);
            outPage.drawImage(img, {
              x: 0,
              y: 0,
              width: viewport.width,
              height: viewport.height,
            });
            const sx = viewport.width / canvas.width;
            const sy = viewport.height / canvas.height;
            for (const w of ocr.words) {
              const size = Math.max(4, (w.y1 - w.y0) * sy * 0.85);
              try {
                outPage.drawText(w.text.replace(/[^\x20-\x7e]/g, ''), {
                  x: w.x0 * sx,
                  y: viewport.height - w.y1 * sy,
                  size,
                  font,
                  opacity: 0,
                });
              } catch {
                /* skip unencodable word */
              }
            }
          }
        }
        if (outDoc) {
          downloadBytes(
            await outDoc.save(),
            `${baseName(file.name)}-searchable.pdf`,
          );
        }
      } else {
        pageCount = 1;
        const ocr = await ocrImage(file);
        texts.push(ocr.text.trim());
        confidenceTotal = ocr.confidence;
      }

      setResult({
        text: texts.join('\n\n'),
        confidence: pageCount ? confidenceTotal / pageCount : 0,
        pages: pageCount,
      });
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? `OCR failed: ${e.message}`
          : 'OCR failed on that file. Try a clearer scan.',
      );
    } finally {
      setOcrProgressHandler(null);
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <ToolShell
      title="OCR PDF"
      description="Read text out of scanned PDFs and photos, then save it as text or as a searchable PDF. The OCR engine (Tesseract) is bundled inside Kavach itself — your scan is not sent to an OCR service. English text works best."
      onBack={onBack}
    >
      <div className="space-y-5">
        {!file ? (
          <DropZone
            accept=".pdf,image/*,application/pdf"
            onFiles={(files) => setFile(files[0])}
            label="Drop a scanned PDF or image"
            hint="Scanned documents, photos of pages, screenshots with text."
          />
        ) : (
          <>
            <FileChip file={file} />
            <div className="flex flex-wrap gap-3">
              <PrimaryButton icon="play" onClick={() => run(false)} disabled={busy}>
                {busy ? 'Reading…' : 'Extract text'}
              </PrimaryButton>
              {file.name.toLowerCase().endsWith('.pdf') && (
                <GhostButton icon="download" onClick={() => run(true)} disabled={busy}>
                  Make searchable PDF
                </GhostButton>
              )}
              <GhostButton
                icon="refresh"
                onClick={() => {
                  setFile(null);
                  setResult(null);
                }}
                disabled={busy}
              >
                Choose another file
              </GhostButton>
            </div>
          </>
        )}
        {progress && <p className={noteClass}>{progress}</p>}
        <ErrorNote message={error} />
        {result && (
          <div className="space-y-4">
            <p className={noteClass}>
              Read {result.pages} page{result.pages === 1 ? '' : 's'} · average
              confidence {Math.round(result.confidence)}%. Check names and
              numbers before relying on it — OCR misreads poor scans.
            </p>
            <textarea
              value={result.text}
              readOnly
              rows={14}
              className={`${inputClass} resize-y leading-relaxed`}
            />
            <div className="flex flex-wrap gap-3">
              <PrimaryButton
                icon="download"
                onClick={() =>
                  downloadBlob(
                    new Blob([result.text], { type: 'text/plain;charset=utf-8' }),
                    `${baseName(file?.name ?? 'ocr')}.txt`,
                  )
                }
              >
                Download .txt
              </PrimaryButton>
              <GhostButton
                icon="copy"
                onClick={() => navigator.clipboard.writeText(result.text)}
              >
                Copy text
              </GhostButton>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
}
