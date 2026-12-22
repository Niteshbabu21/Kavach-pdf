import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ActionIcon, SearchIcon, StarIcon, ToolIcon } from './components/icons';
import type { ActionIconName } from './components/icons';
import { Reveal } from './components/Intro';
import { FloatingOpen } from './components/FloatingOpen';
import { ShieldIcon } from './components/ui';
import { formatBytes } from './lib/files';
import {
  CATEGORIES,
  COMMON_TASKS,
  MOST_USED_SEED,
  QUICK_ACTIONS,
  TOOL_COUNT,
  TOOLS,
  toolById,
  toolsInCategory,
} from './lib/registry';
import type { CategoryId, OpenTool, ToolDef, ToolId } from './lib/registry';
import {
  clearRecents,
  loadFavourites,
  loadRecents,
  loadUsage,
  saveFavourites,
} from './lib/storage';
import type { RecentFile } from './lib/storage';

const CATEGORY_LABEL: Record<CategoryId, string> = {
  ai: 'AI Tools',
  organise: 'Organise PDF',
  'convert-to': 'Convert to PDF',
  'convert-from': 'Convert from PDF',
  edit: 'Edit & Annotate',
  secure: 'Secure',
  images: 'Image Tools',
  automation: 'Automation',
  utilities: 'Utilities',
};

const CATEGORY_SHORT: Record<CategoryId, string> = {
  ai: 'AI Tools',
  organise: 'Organise',
  'convert-to': 'To PDF',
  'convert-from': 'From PDF',
  edit: 'Edit',
  secure: 'Secure',
  images: 'Images',
  automation: 'Automation',
  utilities: 'Utilities',
};

type FilterId = 'all' | CategoryId;

function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    let started = false;
    const animate = () => {
      if (started) return;
      started = true;
      const start = performance.now();
      const duration = 1150;
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 4);
        setDisplay(Math.round(value * eased));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    if (typeof IntersectionObserver === 'undefined') {
      animate();
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          animate();
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'left',
}: {
  eyebrow: string;
  title: string;
  description: string;
  align?: 'left' | 'center';
}) {
  return (
    <div
      className={
        align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'
      }
    >
      <p className={`micro-label ${align === 'center' ? 'justify-center' : ''}`}>
        {eyebrow}
      </p>
      <h2 className="section-title mt-4">{title}</h2>
      <p className="section-copy mt-4">{description}</p>
    </div>
  );
}

interface CardProps {
  tool: ToolDef;
  onOpen: OpenTool;
  favourite: boolean;
  onToggleFavourite: (id: ToolId) => void;
  rank?: number;
  index?: number;
  compact?: boolean;
}

function ToolCard({
  tool,
  onOpen,
  favourite,
  onToggleFavourite,
  rank,
  index = 0,
  compact = false,
}: CardProps) {
  return (
    <article
      className="tool-card kavach-card-in group relative"
      style={{ animationDelay: `${Math.min(index, 11) * 45}ms` }}
    >
      <button
        onClick={() => onOpen(tool.id)}
        className={`relative z-[1] flex h-full w-full flex-col text-left ${
          compact ? 'p-5' : 'p-6'
        }`}
        aria-label={`Open ${tool.name}`}
      >
        <span className="flex items-start justify-between gap-4">
          <span
            className={`tool-icon-tile rounded-2xl ${
              compact ? 'h-12 w-12' : 'h-14 w-14'
            }`}
            data-category={tool.category}
            aria-hidden
          >
            <ToolIcon id={tool.id} className={compact ? 'h-6 w-6' : 'h-7 w-7'} />
          </span>
          <span className="flex items-center gap-2">
            {rank !== undefined && (
              <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-neutral-400">
                #{String(rank).padStart(2, '0')}
              </span>
            )}
            <span className="category-pill px-2.5 py-1">
              {CATEGORY_SHORT[tool.category]}
            </span>
          </span>
        </span>

        <span
          className={`mt-5 block font-extrabold tracking-tight text-neutral-50 ${
            compact ? 'text-[17px]' : 'text-lg'
          }`}
        >
          {tool.name}
        </span>
        <span className="mt-2 block min-h-11 text-sm leading-relaxed text-neutral-400">
          {tool.blurb}.
        </span>

        <span className="mt-5 flex items-center gap-2 text-sm font-extrabold text-teal-300">
          Open tool
          <ActionIcon name="arrow-right" className="tool-card-arrow h-4 w-4" />
        </span>
      </button>

      <button
        onClick={() => onToggleFavourite(tool.id)}
        aria-label={
          favourite
            ? `Remove ${tool.name} from your tools`
            : `Pin ${tool.name} to your tools`
        }
        aria-pressed={favourite}
        className={`absolute bottom-5 right-5 z-[2] grid h-10 w-10 place-items-center rounded-full border backdrop-blur transition ${
          favourite
            ? 'border-amber-300/50 bg-amber-400/15 text-amber-300 shadow-[0_12px_28px_rgba(245,158,11,.22)]'
            : 'border-white/10 bg-black/20 text-neutral-500 hover:border-amber-300/40 hover:text-amber-300'
        }`}
      >
        <StarIcon filled={favourite} className="h-[18px] w-[18px]" />
      </button>
    </article>
  );
}

function HeroVisual({ onOpen }: { onOpen: OpenTool }) {
  const sidebarTools: ToolId[] = [
    'redact',
    'workflow',
    'merge',
    'sign-pdf',
    'protect-pdf',
    'compress-pdf',
  ];
  return (
    <div className="hero-visual-wrap relative mx-auto w-full max-w-[620px]">
      <div className="hero-window gradient-border relative">
        <div className="relative z-[1] flex items-center gap-3 border-b border-white/[0.08] bg-white/[0.045] px-4 py-3 sm:px-5 sm:py-4">
          <span className="flex gap-2" aria-hidden>
            <i className="h-2.5 w-2.5 rounded-full sm:h-3 sm:w-3 bg-rose-400 shadow-[0_0_16px_rgba(251,113,133,.55)]" />
            <i className="h-2.5 w-2.5 rounded-full sm:h-3 sm:w-3 bg-amber-300 shadow-[0_0_16px_rgba(252,211,77,.45)]" />
            <i className="h-2.5 w-2.5 rounded-full sm:h-3 sm:w-3 bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,.55)]" />
          </span>
          <span className="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-white/[0.08] bg-black/25 px-4 py-1.5 text-xs font-bold text-neutral-400">
            <ActionIcon name="lock" className="h-3.5 w-3.5 text-teal-300" />
            <span className="truncate">aadhaar-copy.pdf</span>
          </span>
          <span className="hidden font-mono text-[11px] font-bold text-neutral-500 sm:block">
            page 1 of 1
          </span>
        </div>

        <div className="relative z-[1] grid grid-cols-[60px_minmax(0,1fr)] sm:min-h-[430px] sm:grid-cols-[168px_1fr]">
          <aside className="border-r border-white/[0.08] bg-black/20 p-2 sm:p-4">
            <div className="flex items-center justify-center gap-2.5 py-1 sm:justify-start sm:px-1">
              <span className="logo-tile h-8 w-8 rounded-xl sm:h-9 sm:w-9">
                <ShieldIcon className="h-5 w-5" />
              </span>
              <span className="hidden text-sm font-extrabold tracking-tight text-white sm:block">
                Kavach
              </span>
            </div>
            <p className="mt-5 text-center text-[9px] font-extrabold uppercase tracking-[0.14em] text-neutral-500 sm:mt-6 sm:px-2 sm:text-left sm:text-[10px] sm:tracking-[0.18em]">
              Tools
            </p>
            <div className="mt-2 space-y-1.5">
              {sidebarTools.map((id, index) => {
                const tool = toolById(id);
                const active = id === 'redact';
                return (
                  <button
                    key={id}
                    aria-label={tool.name}
                    onClick={() => onOpen(id)}
                    className={`flex w-full items-center justify-center gap-2.5 rounded-xl px-0 py-2 text-left text-[13px] font-bold transition hover:bg-white/[0.07] hover:text-white sm:justify-start sm:px-2.5 sm:py-2.5 ${
                      active
                        ? 'bg-emerald-400/[0.12] text-emerald-200 ring-1 ring-emerald-300/25'
                        : 'text-neutral-400'
                    }`}
                    style={{ animationDelay: `${index * 60}ms` }}
                  >
                    <span
                      className="tool-icon-tile h-7 w-7 shrink-0 rounded-lg"
                      data-category={tool.category}
                      aria-hidden
                    >
                      <ToolIcon id={id} className="h-4 w-4" />
                    </span>
                    <span className="hidden truncate sm:block">
                      {id === 'redact'
                        ? 'AI Redaction'
                        : id === 'workflow'
                          ? 'Workflow'
                          : tool.name.replace(' PDFs', '').replace(' PDF', '')}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-7 hidden rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.08] p-3.5 sm:block">
              <ShieldIcon className="h-5 w-5 text-emerald-300" />
              <p className="mt-2 text-xs font-extrabold leading-snug text-emerald-100">
                Before you share
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/70">
                Blur the numbers first. Then send the copy.
              </p>
            </div>
          </aside>

          <div className="relative min-w-0 overflow-hidden p-3.5 sm:p-6">
            <div className="relative flex items-start justify-between gap-2.5 sm:flex-wrap sm:gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-teal-300 sm:text-[11px] sm:tracking-[0.18em]">
                  AI Redaction
                </p>
                <h3 className="mt-1.5 text-[1.05rem] font-extrabold leading-snug tracking-tight text-white sm:text-2xl sm:leading-normal">
                  Four details found.
                </h3>
              </div>
              <span className="detection-chip shrink-0 px-2.5 py-1.5 text-[11px] font-extrabold sm:px-3">
                <ActionIcon name="check" className="h-3.5 w-3.5" /> Checked
              </span>
            </div>

            <div className="relative mx-auto mt-5 w-full max-w-[360px] rounded-[22px] border border-white/15 bg-gradient-to-b from-[#f8fafc] to-[#dbe4f0] p-4 text-slate-800 shadow-[0_30px_70px_rgba(0,0,0,.46)] transition-transform duration-500 hover:rotate-0 sm:mt-6 sm:rotate-[-1deg] sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-500 sm:tracking-[0.18em]">
                    Identity document
                  </p>
                  <p className="mt-1 text-[15px] font-extrabold tracking-tight text-slate-900 sm:text-base">
                    Identity details
                  </p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-emerald-300 sm:h-11 sm:w-11 sm:rounded-2xl">
                  <ShieldIcon className="h-6 w-6" />
                </span>
              </div>

              <div className="mt-5 space-y-3.5 text-xs font-semibold text-slate-600 sm:text-[13px]">
                <p className="flex items-center gap-2">
                  <span className="w-14 shrink-0 sm:w-16">Aadhaar</span>
                  <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>2345 6789</span>
                  <span className="shrink-0 font-extrabold text-slate-800">0124</span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-14 shrink-0 sm:w-16">PAN</span>
                  <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>ABCDE1234F</span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-14 shrink-0 sm:w-16">Card</span>
                  <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>4111 1111 1111</span>
                  <span className="shrink-0 font-extrabold text-slate-800">1111</span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-14 shrink-0 sm:w-16">Mobile</span>
                  <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>98765 43210</span>
                </p>
              </div>

              <div className="mt-6 space-y-2.5" aria-hidden>
                <div className="doc-line w-full" />
                <div className="doc-line w-10/12" />
                <div className="doc-line w-7/12" />
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/70 pt-4">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-500 sm:text-[11px] sm:tracking-[0.14em]">
                  Ready to download
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white">
                  <ActionIcon name="download" className="h-3.5 w-3.5" /> Download
                </span>
              </div>
            </div>

            <div className="relative mt-5 flex flex-wrap gap-2 sm:mt-6">
              {['Aadhaar blurred', 'PAN blurred', 'Card ends 1111'].map(
                (label) => (
                  <span
                    key={label}
                    className="detection-chip px-2.5 py-1.5 text-[10px] font-extrabold sm:px-3 sm:text-[11px]"
                  >
                    <ActionIcon name="shield" className="h-3.5 w-3.5" />
                    {label}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

function UniversalDrop({ onOpen }: { onOpen: OpenTool }) {
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const openPicker = () => inputRef.current?.click();
    window.addEventListener('kavach:open-file', openPicker);
    return () => window.removeEventListener('kavach:open-file', openPicker);
  }, []);

  // Window-wide drops (drag-anywhere overlay) land here on the home page.
  useEffect(() => {
    const onWindowDrop = (e: Event) => {
      const detail = (
        e as CustomEvent<{ files: File[]; handled: boolean }>
      ).detail;
      if (!detail || detail.handled) return;
      detail.handled = true;
      acceptFiles(detail.files);
      document
        .getElementById('universal-drop')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener('kavach:drop-files', onWindowDrop);
    return () => window.removeEventListener('kavach:drop-files', onWindowDrop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;
    const pdfs = incoming.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    const images = incoming.filter((f) => f.type.startsWith('image/'));
    if (pdfs.length === incoming.length) {
      setFiles(pdfs);
      setNote(null);
    } else if (images.length === incoming.length) {
      setFiles(images);
      setNote(null);
    } else {
      setFiles([]);
      setNote('Drop PDFs or images — one kind at a time works best.');
      return;
    }
    // Files picked from the hero CTA or the floating button land here;
    // bring the tool choices into view if the drop zone is off-screen.
    const section = document.getElementById('universal-drop');
    if (section) {
      const rect = section.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        section.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const isPdf =
    files.length > 0 &&
    (files[0].type === 'application/pdf' ||
      files[0].name.toLowerCase().endsWith('.pdf'));
  const single = files.length === 1;
  const choices: ToolId[] = isPdf
    ? single
      ? [
          'redact',
          'workflow',
          'sign-pdf',
          'annotate',
          'merge',
          'split',
          'compress-pdf',
          'protect-pdf',
          'unlock-pdf',
          'pdf-to-word',
          'pdf-to-images',
          'extract-text',
          'rotate',
          'delete',
          'duplicate',
          'extract-pages',
          'insert-blank',
          'insert-pages',
          'replace-pages',
          'reverse',
          'reorder',
          'page-numbers',
          'watermark',
          'metadata',
          'summarizer',
          'ocr',
          'pdf-to-markdown',
          'pdf-to-excel',
          'pdf-to-pptx',
          'repair-pdf',
        ]
      : ['merge', 'workflow']
    : single
      ? [
          'compress-image',
          'resize-image',
          'convert-image',
          'crop-image',
          'rotate-image',
          'images-to-pdf',
          'exif-remover',
          'ocr',
        ]
      : [
          'compress-image',
          'resize-image',
          'convert-image',
          'rotate-image',
          'images-to-pdf',
        ];

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label="Drop a PDF or image, or choose a file"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
          acceptFiles(Array.from(e.dataTransfer.files));
        }}
        data-dragging={dragging}
        className="universal-drop kavach-dropzone flex cursor-pointer flex-col items-center justify-center px-6 py-14 text-center sm:py-16"
      >
        <span className="drop-icon-tile h-20 w-20">
          <ActionIcon name="upload" className="h-10 w-10" />
        </span>
        <p className="font-display mt-7 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-neutral-50 sm:text-[2.6rem]">
          {dragging ? 'Drop to attach' : 'Drop anything.'}
        </p>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-neutral-400">
          {dragging
            ? 'Release and pick what to do with it.'
            : 'Drop a PDF or an image and pick what to do with it. The file is opened by this tab and nowhere else.'}
        </p>
        <span className="btn-primary pointer-events-none mt-8">
          Choose a file
          <ActionIcon name="arrow-right" className="h-[18px] w-[18px]" />
        </span>
        <span className="mt-6 flex flex-wrap justify-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-neutral-500">
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">PDF</span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">JPG</span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">PNG</span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">WebP</span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">DOCX</span>
          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5">XLSX</span>
        </span>
        <span className="mt-5 text-xs font-medium text-neutral-500">
          No upload limit — very large files (over ~100 MB) depend on your
          device's memory and may be slow.
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            acceptFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>

      {note && (
        <p className="mt-4 text-center text-sm font-semibold text-amber-300">
          {note}
        </p>
      )}

      {files.length > 0 && (
        <div className="glass-panel kavach-card-in mt-5 rounded-[24px] p-5 sm:p-6">
          <div className="relative z-[1] flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <span
                className="tool-icon-tile h-12 w-12 rounded-2xl"
                data-category={isPdf ? 'organise' : 'images'}
                aria-hidden
              >
                <ActionIcon name={isPdf ? 'file' : 'image'} className="h-6 w-6" />
              </span>
              <p className="min-w-0">
                <span className="block truncate font-extrabold text-neutral-50">
                  {single ? files[0].name : `${files.length} files ready`}
                </span>
                <span className="mt-0.5 block text-sm text-neutral-400">
                  {formatBytes(files.reduce((sum, f) => sum + f.size, 0))} ·{' '}
                  {isPdf ? 'PDF' : 'Image'}
                  {files.length > 1 ? 's' : ''} · in this tab only
                </span>
              </p>
            </div>
            <button
              onClick={() => setFiles([])}
              className="chip-premium px-4 py-2 text-sm font-bold"
            >
              <ActionIcon name="x" className="h-4 w-4" /> Clear
            </button>
          </div>
          <p className="relative z-[1] mt-6 text-sm font-extrabold uppercase tracking-[0.14em] text-neutral-500">
            What would you like to do?
          </p>
          <div className="relative z-[1] mt-3 flex flex-wrap gap-2">
            {choices.map((id) => {
              const tool = toolById(id);
              return (
                <button
                  key={id}
                  onClick={() => onOpen(id, files)}
                  className={
                    id === 'redact'
                      ? 'btn-primary btn-small'
                      : 'chip-premium px-4 py-2.5 text-sm font-bold'
                  }
                >
                  <ToolIcon id={id} className="h-4 w-4" />
                  {tool.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const FAQS: { q: string; a: string }[] = [
  {
    q: 'Is Kavach PDF free?',
    a: 'Yes. Every tool is free, with no account, no watermark on your files and no subscription. There is no paid plan.',
  },
  {
    q: 'Are my files uploaded anywhere?',
    a: 'No. Kavach PDF is a static web page with no server behind it. Files are read by your browser tab and processed on your device; results are saved straight back to it. Once the page has loaded, the tools keep working with the internet disconnected.',
  },
  {
    q: 'What does AI Redaction detect?',
    a: 'Aadhaar numbers (validated with the Verhoeff checksum, so random 12-digit numbers are ignored), ATM/debit/credit card numbers (Luhn-validated, with the network labelled — Visa, Mastercard, RuPay, Amex), PAN, Indian mobile numbers, email addresses and IFSC codes. You review everything found before exporting, and you can also drag your own redaction boxes. Masked pages are rebuilt as images with the details blurred into the pixels themselves, so the hidden text cannot be copied back out. A solid black style is available if you prefer it.',
  },
  {
    q: 'Does redaction work on scanned PDFs?',
    a: 'Yes. If a PDF has no text layer, AI Redaction offers to read it with the built-in OCR engine first, then looks for sensitive details in what it read. You can also drag your own boxes over anything it misses.',
  },
  {
    q: 'Is a signature made here legally binding?',
    a: 'Kavach places a picture of your signature on the page, like signing a printout and scanning it. That is fine for everyday forms and letters, but it is not a cryptographic digital signature (like Aadhaar eSign or a DSC), which some official documents require.',
  },
  {
    q: 'What does Kavach remember about me?',
    a: 'Only in this browser: which tools you pinned, how often you open each tool, the names of files you recently opened (names only, never contents), and any workflows you saved (step settings only, never passwords). Nothing is sent anywhere, and you can clear the recent list any time.',
  },
  {
    q: 'What are workflows?',
    a: 'A workflow chains steps — for example redact, clean metadata, then compress — and runs them on dropped PDFs in one click. Use a preset like Share safely or Assignment submit, or build your own in the Workflow builder. Workflows are stored only in this browser, and passwords for protect steps are asked when you run them, never saved.',
  },
  {
    q: 'Is the PDF password protection real?',
    a: 'Yes — Protect PDF applies real AES-256 encryption in your browser, and Unlock removes it only when you enter the correct password. Kavach cannot crack or recover a forgotten password.',
  },
  {
    q: 'Why not just use a big online PDF site?',
    a: 'Typical online tools upload your file to their servers to process it. For a marksheet that may be fine; for an Aadhaar card, bank statement or contract, it means handing a sensitive document to a third party. Kavach PDF never receives your file in the first place.',
  },
];

function timeAgo(at: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function BentoShowcase({ onOpen }: { onOpen: OpenTool }) {
  const workflowSteps = ['Redact', 'Clean metadata', 'Compress', 'Download'];
  return (
    <section className="section-pad" aria-label="Featured capabilities">
      <Reveal>
        <SectionHeader
          eyebrow="Start here"
          title="The four jobs people open first."
          description="Redaction for documents you are about to share, workflows for jobs you repeat, password protection, and annotation. The rest of the tools are below."
        />
      </Reveal>

      <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Reveal className="lg:col-span-7">
          <article
            id="section-redaction"
            className="bento-card scroll-mt-32 p-7 sm:p-9"
            style={
              {
                '--bento-glow': 'rgba(16,185,129,.20)',
                '--bento-orb': 'rgba(16,185,129,.24)',
                '--bento-shadow': 'rgba(16,185,129,.16)',
              } as CSSProperties
            }
          >
            <div className="relative z-[1] grid gap-8 md:grid-cols-[1fr_.92fr] md:items-center">
              <div>
                <span
                  className="tool-icon-tile h-16 w-16 rounded-[20px]"
                  data-category="ai"
                  aria-hidden
                >
                  <ToolIcon id="redact" className="h-8 w-8" />
                </span>
                <p className="micro-label mt-7">AI Redaction</p>
                <h3 className="font-display mt-3 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-white sm:text-[2.6rem]">
                  Blur the numbers
                  <span className="gradient-text block">before you share.</span>
                </h3>
                <p className="mt-4 leading-relaxed text-neutral-400">
                  Aadhaar, ATM/debit/credit cards, PAN, mobile, email and IFSC.
                  Checksums are verified so random numbers are left alone, you
                  review every find, and the export has the details blurred
                  into the page itself.
                </p>
                <button
                  onClick={() => onOpen('redact')}
                  className="btn-primary mt-7"
                >
                  Scan a document
                  <ActionIcon name="arrow-right" className="h-[18px] w-[18px]" />
                </button>
              </div>

              <div className="rounded-[24px] border border-white/12 bg-black/28 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,.08)] backdrop-blur">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
                    Detection report
                  </span>
                  <span className="detection-chip px-2.5 py-1 text-[10px] font-extrabold">
                    6 types
                  </span>
                </div>
                <div className="mt-5 space-y-4 text-sm font-semibold text-neutral-300">
                  <p className="flex items-center gap-2.5">
                    <span className="w-16 text-neutral-500">Aadhaar</span>
                    <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>2345 6789</span>
                    <span className="text-white">0124</span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <span className="w-16 text-neutral-500">PAN</span>
                    <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>ABCDE1234F</span>
                    <span className="text-emerald-300">blurred</span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <span className="w-16 text-neutral-500">Card</span>
                    <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>4111 1111 1111</span>
                    <span className="text-white">1111</span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <span className="w-16 text-neutral-500">Mobile</span>
                    <span className="blurred-value max-sm:min-w-0 max-sm:flex-1 max-sm:overflow-hidden max-sm:whitespace-nowrap" aria-hidden>98765 43210</span>
                  </p>
                </div>
                <div className="mt-6 grid grid-cols-3 gap-2 text-center">
                  {[
                    ['Verhoeff', 'Aadhaar'],
                    ['Luhn', 'Cards'],
                    ['Blurred', 'Export'],
                  ].map(([value, label]) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-white/[0.08] bg-white/[0.045] px-2 py-3"
                    >
                      <p className="text-sm font-extrabold text-white">{value}</p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-500">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </Reveal>

        <Reveal className="lg:col-span-5" delay={90}>
          <article
            id="section-workflow"
            className="bento-card h-full scroll-mt-32 p-7 sm:p-9"
            style={
              {
                '--bento-glow': 'rgba(34,211,238,.18)',
                '--bento-orb': 'rgba(34,211,238,.22)',
                '--bento-shadow': 'rgba(34,211,238,.14)',
              } as CSSProperties
            }
          >
            <div className="relative z-[1]">
              <span
                className="tool-icon-tile h-16 w-16 rounded-[20px]"
                data-category="automation"
                aria-hidden
              >
                <ToolIcon id="workflow" className="h-8 w-8" />
              </span>
              <p className="micro-label mt-7">Automation</p>
              <h3 className="font-display mt-3 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-white">
                Set it up once.
                <span className="block text-emerald-300">Reuse it every time.</span>
              </h3>
              <p className="mt-4 leading-relaxed text-neutral-400">
                Chain redaction, metadata cleaning, compression, protection and
                more into reusable workflows.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-2">
                {workflowSteps.map((step, index) => (
                  <span key={step} className="contents">
                    <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-[13px] font-extrabold text-neutral-200">
                      {step}
                    </span>
                    {index < workflowSteps.length - 1 && (
                      <ActionIcon
                        name="arrow-right"
                        className="h-4 w-4 text-emerald-300/70"
                      />
                    )}
                  </span>
                ))}
              </div>
              <button
                onClick={() => onOpen('workflow')}
                className="btn-glass mt-8"
              >
                <ActionIcon name="play" className="h-[18px] w-[18px] text-emerald-300" />
                Open Workflow builder
              </button>
            </div>
          </article>
        </Reveal>

        <Reveal className="lg:col-span-5">
          <article
            className="bento-card h-full p-7 sm:p-9"
            style={
              {
                '--bento-glow': 'rgba(139,92,246,.18)',
                '--bento-orb': 'rgba(139,92,246,.24)',
                '--bento-shadow': 'rgba(139,92,246,.15)',
              } as CSSProperties
            }
          >
            <div className="relative z-[1]">
              <div className="flex items-start justify-between gap-5">
                <span
                  className="tool-icon-tile h-16 w-16 rounded-[20px]"
                  data-category="secure"
                  aria-hidden
                >
                  <ActionIcon name="lock" className="h-8 w-8" />
                </span>
                <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.13em] text-neutral-300">
                  AES-256
                </span>
              </div>
              <p className="micro-label mt-7">Security</p>
              <h3 className="font-display mt-3 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-white">
                A real password, not a padlock picture.
              </h3>
              <p className="mt-4 leading-relaxed text-neutral-400">
                Protect applies AES-256 encryption to the file itself. Unlock
                opens it again when you enter the password. Both happen here,
                in the tab.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => onOpen('protect-pdf')}
                  className="btn-primary btn-small"
                >
                  <ActionIcon name="lock" className="h-4 w-4" /> Protect PDF
                </button>
                <button
                  onClick={() => onOpen('unlock-pdf')}
                  className="btn-glass btn-small"
                >
                  <ActionIcon name="unlock" className="h-4 w-4" /> Unlock
                </button>
              </div>
            </div>
          </article>
        </Reveal>

        <Reveal className="lg:col-span-7" delay={90}>
          <article
            className="bento-card h-full p-7 sm:p-9"
            style={
              {
                '--bento-glow': 'rgba(251,113,133,.15)',
                '--bento-orb': 'rgba(251,113,133,.20)',
                '--bento-shadow': 'rgba(244,63,94,.13)',
              } as CSSProperties
            }
          >
            <div className="relative z-[1] grid gap-8 md:grid-cols-[1fr_.9fr] md:items-center">
              <div>
                <span
                  className="tool-icon-tile h-16 w-16 rounded-[20px]"
                  data-category="edit"
                  aria-hidden
                >
                  <ToolIcon id="annotate" className="h-8 w-8" />
                </span>
                <p className="micro-label mt-7">Annotate</p>
                <h3 className="font-display mt-3 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-white">
                  Pen, highlighter, arrows, notes.
                </h3>
                <p className="mt-4 leading-relaxed text-neutral-400">
                  Marks are written into the PDF as vector shapes, so they stay
                  sharp at any zoom and the original text remains selectable.
                </p>
                <button
                  onClick={() => onOpen('annotate')}
                  className="btn-glass mt-7"
                >
                  <ActionIcon name="edit" className="h-[18px] w-[18px] text-rose-300" />
                  Annotate a PDF
                </button>
              </div>
              <div
                aria-hidden
                className="relative min-h-56 overflow-hidden rounded-[24px] border border-white/12 bg-gradient-to-b from-[#f8fafc] to-[#dbe4f0] p-6 shadow-[0_28px_64px_rgba(0,0,0,.38)]"
              >
                <div className="space-y-3">
                  <div className="doc-line w-11/12" />
                  <div className="relative h-8">
                    <div className="doc-line absolute left-0 top-3 w-8/12" />
                    <div className="absolute left-8 top-0 h-8 w-40 -rotate-1 rounded-md bg-amber-300/65 mix-blend-multiply" />
                  </div>
                  <div className="doc-line w-full" />
                  <div className="doc-line w-9/12" />
                  <div className="doc-line w-7/12" />
                </div>
                <svg
                  viewBox="0 0 260 110"
                  className="absolute bottom-3 left-3 h-28 w-[86%] overflow-visible"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d="M8 82 C54 18, 92 104, 132 42 S214 18, 244 58"
                    stroke="#e11d48"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M228 42l17 15-21 5"
                    stroke="#e11d48"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="absolute bottom-5 right-5 rotate-[-4deg] rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white shadow-xl">
                  Review this
                </span>
              </div>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * The glass envelope: Kavach's signature visual. A frosted envelope with
 * the document visible-but-blurred inside and the shield as its seal —
 * sealed means private. Divs/SVG/CSS only, no images.
 */
function GlassEnvelope() {
  return (
    <div className="glass-envelope" role="img" aria-label="A sealed glass envelope holding a document with its sensitive details blurred">
      <div className="glass-envelope-back" aria-hidden />
      <div className="glass-envelope-doc" aria-hidden>
        <p className="glass-envelope-doc-title">Bank statement</p>
        <p className="glass-envelope-row">
          <span>Account</span>
          <span className="blurred-value">5010 0234 8891</span>
        </p>
        <p className="glass-envelope-row">
          <span>Mobile</span>
          <span className="blurred-value">98765 43210</span>
        </p>
        <p className="glass-envelope-row">
          <span>PAN</span>
          <span className="blurred-value">ABCDE1234F</span>
        </p>
        <div className="doc-line mt-4 w-full" />
        <div className="doc-line mt-2.5 w-9/12" />
      </div>
      <div className="glass-envelope-flap" aria-hidden />
      <div className="glass-envelope-body" aria-hidden>
        <span className="glass-envelope-sheen" />
      </div>
      <span className="glass-envelope-seal" aria-hidden>
        <ShieldIcon className="h-7 w-7" />
      </span>
      <p className="glass-envelope-caption" aria-hidden>
        Sealed in this tab. Opened by no one.
      </p>
    </div>
  );
}

export function Home({ onOpen }: { onOpen: OpenTool }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterId>('all');
  const [favourites, setFavourites] = useState<string[]>(() => loadFavourites());
  const [usage] = useState<Record<string, number>>(() => loadUsage());
  const [recents, setRecents] = useState<RecentFile[]>(() => loadRecents());
  const searchRef = useRef<HTMLInputElement>(null);
  const toolsSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    const focusSearch = () => {
      searchRef.current?.focus();
      searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('kavach:focus-search', focusSearch);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('kavach:focus-search', focusSearch);
    };
  }, []);

  const toggleFavourite = (id: ToolId) => {
    setFavourites((prev) => {
      const next = prev.includes(id)
        ? prev.filter((f) => f !== id)
        : [...prev, id];
      saveFavourites(next);
      return next;
    });
  };

  const searching = query.trim().length > 0;
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOLS;
    const terms = q.split(/\s+/);
    return TOOLS.filter((tool) => {
      const haystack =
        `${tool.name} ${tool.blurb} ${tool.keywords} ${CATEGORY_LABEL[tool.category]}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [query]);

  const filteredTools = useMemo(
    () =>
      searchResults.filter(
        (tool) => filter === 'all' || tool.category === filter,
      ),
    [filter, searchResults],
  );

  const hasUsage = Object.keys(usage).length > 0;
  const mostUsed = useMemo(() => {
    const seedRank = new Map(MOST_USED_SEED.map((id, i) => [id, i]));
    return [...TOOLS]
      .sort((a, b) => {
        const byCount = (usage[b.id] ?? 0) - (usage[a.id] ?? 0);
        if (byCount !== 0) return byCount;
        return (seedRank.get(a.id) ?? 99) - (seedRank.get(b.id) ?? 99);
      })
      .slice(0, 6);
  }, [usage]);

  const favouriteTools = favourites
    .map((id) => TOOLS.find((t) => t.id === id))
    .filter((t): t is ToolDef => !!t);

  const scrollTo = (id: string) => {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openFilePicker = () => {
    // Open the picker straight away; once a file is chosen the drop
    // zone scrolls its tool choices into view (see acceptFiles).
    window.dispatchEvent(new Event('kavach:open-file'));
  };

  const cardProps = { onOpen, onToggleFavourite: toggleFavourite };
  const filters: { id: FilterId; label: string; count: number }[] = [
    { id: 'all', label: 'All tools', count: TOOL_COUNT },
    ...CATEGORIES.map((cat) => ({
      id: cat.id as FilterId,
      label: CATEGORY_SHORT[cat.id],
      count: toolsInCategory(cat.id).length,
    })),
  ];

  return (
    <main className="relative z-10">
      {/* Hero */}
      <section className="shell-width pb-12 pt-6 sm:pt-8 lg:pb-16 lg:pt-10">
        <div className="grid items-start gap-10 lg:grid-cols-[1.02fr_.98fr] lg:gap-14">
          <div>
            <p
              className="kavach-hero-in micro-label"
              style={{ animationDelay: '.04s' }}
            >
              {TOOL_COUNT} tools
            </p>

            <h1
              className="kavach-hero-in font-display mt-5 max-w-[600px] text-[2.3rem] font-[560] leading-[1.08] tracking-[-0.014em] text-neutral-50 sm:text-5xl lg:text-[3.35rem]"
              style={{ animationDelay: '.14s' }}
            >
              PDF tools that
              <span className="gradient-text block">never upload your files.</span>
            </h1>

            <p
              className="kavach-hero-in mt-5 max-w-[560px] text-base leading-relaxed text-neutral-400 sm:text-[1.05rem]"
              style={{ animationDelay: '.26s' }}
            >
              Merge, convert, sign, protect and redact —{' '}
              <span className="font-semibold text-neutral-200">
                Aadhaar, PAN and card numbers
              </span>{' '}
              found and blurred for good. Nothing uploaded, no account.
            </p>

            <div
              className="kavach-hero-in mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-3.5"
              style={{ animationDelay: '.38s' }}
            >
              <button
                onClick={openFilePicker}
                className="btn-primary w-full sm:w-auto"
              >
                <ActionIcon name="upload" className="h-[18px] w-[18px]" />
                Open a file
              </button>
              <button
                onClick={() => onOpen('redact')}
                className="btn-glass w-full sm:w-auto"
              >
                <ShieldIcon className="h-[18px] w-[18px] text-emerald-300" />
                Try AI Redaction
              </button>
            </div>

            <div
              className="kavach-hero-in mt-7 flex flex-col gap-2.5 text-sm font-semibold text-neutral-300 sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-3"
              style={{ animationDelay: '.5s' }}
            >
              <span className="inline-flex items-center gap-2">
                <ShieldIcon className="h-4.5 w-4.5 text-emerald-300" />
                Aadhaar & card checksums verified
              </span>
              <span className="inline-flex items-center gap-2">
                <ActionIcon name="lock" className="h-4.5 w-4.5 text-emerald-300" />
                AES-256 protection
              </span>
              <span className="inline-flex items-center gap-2">
                <ActionIcon name="zap" className="h-4.5 w-4.5 text-emerald-300" />
                OCR and summaries run on-device
              </span>
            </div>

            <dl
              className="kavach-hero-in mt-8 grid max-w-[640px] grid-cols-2 border-y border-white/[0.09] sm:grid-cols-4"
              style={{ animationDelay: '.62s' }}
            >
              {[
                { value: TOOL_COUNT, suffix: '', label: 'working tools' },
                { value: 6, suffix: '', label: 'data types masked' },
                { value: 9, suffix: '', label: 'categories' },
                { value: 12, suffix: '', label: 'workflow steps' },
              ].map((stat, index) => (
                <div
                  key={stat.label}
                  className={`px-4 py-5 first:pl-0 ${
                    index > 0 ? 'border-l border-white/[0.08]' : ''
                  } ${index >= 2 ? 'max-sm:border-t max-sm:border-white/[0.08]' : ''} ${
                    index === 2 ? 'max-sm:border-l-0 max-sm:pl-0' : ''
                  }`}
                >
                  <dd className="font-mono text-[1.7rem] font-bold leading-none tracking-tight text-white">
                    <CountUp value={stat.value} suffix={stat.suffix} />
                  </dd>
                  <dt className="mt-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                    {stat.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="kavach-hero-in" style={{ animationDelay: '.34s' }}>
            <HeroVisual onOpen={onOpen} />
          </div>
        </div>

        {/* Search */}
        <div
          className="kavach-hero-in relative mx-auto mt-12 max-w-3xl lg:mt-14"
          style={{ animationDelay: '.72s' }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 flex w-14 items-center justify-center"
          >
            <SearchIcon className="h-5 w-5 shrink-0 text-neutral-500" />
          </span>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults.length > 0) {
                onOpen(searchResults[0].id);
              }
              if (e.key === 'Escape') setQuery('');
            }}
            placeholder={`Search ${TOOL_COUNT} tools — try “redact”, “sign”, “jpg”…`}
            aria-label="Search tools"
            className="block h-14 w-full rounded-full border border-white/[0.13] bg-white/[0.055] pl-14 pr-16 text-base font-medium text-neutral-50 shadow-[0_24px_64px_rgba(0,0,0,.34),inset_0_1px_0_rgba(255,255,255,.08)] outline-none backdrop-blur transition placeholder:text-neutral-500 focus:border-emerald-400/70 focus:bg-white/[0.075] focus:shadow-[0_0_0_4px_rgba(52,211,153,.12),0_24px_64px_rgba(0,0,0,.34)] sm:h-16"
          />
          <span className="pointer-events-none absolute inset-y-0 right-0 hidden w-14 items-center justify-center sm:flex">
            <kbd className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-xs font-bold leading-none text-neutral-500">
              /
            </kbd>
          </span>
        </div>

        {searching && (
          <section className="kavach-card-in mt-10" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="micro-label">Search results</p>
                <h2 className="font-display mt-3 text-[2.1rem] font-[580] leading-tight tracking-[-0.01em] text-white">
                  {searchResults.length === 0
                    ? `Nothing matches “${query.trim()}”`
                    : `${searchResults.length} ${searchResults.length === 1 ? 'tool' : 'tools'} for “${query.trim()}”`}
                </h2>
              </div>
              <button
                onClick={() => setQuery('')}
                className="chip-premium px-4 py-2 text-sm font-bold"
              >
                <ActionIcon name="x" className="h-4 w-4" /> Clear search
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="glass-card mt-6 rounded-3xl px-6 py-8 text-neutral-400">
                Try a shorter word — “pdf”, “image”, “sign”, “qr” — or browse
                the full list below.
              </p>
            ) : (
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {searchResults.slice(0, 9).map((tool, index) => (
                  <ToolCard
                    key={tool.id}
                    tool={tool}
                    index={index}
                    compact
                    favourite={favourites.includes(tool.id)}
                    {...cardProps}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </section>

      {/* Universal drop */}
      <section id="universal-drop" className="shell-width scroll-mt-28 pb-8">
        <Reveal>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
            <SectionHeader
              eyebrow="Start with a file"
              title="Start with the file you have."
              description="Drop a PDF or an image and Kavach shows the jobs that make sense for it. The file is opened by this tab and nowhere else."
            />
            <p className="hidden max-w-xs text-right text-sm leading-relaxed text-neutral-500 lg:block">
              No account, no subscription, and no file-size limit waiting at
              the end.
            </p>
          </div>
          <UniversalDrop onOpen={onOpen} />
        </Reveal>

        <div className="mt-9">
          <p className="micro-label">Quick actions</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {QUICK_ACTIONS.map((id) => {
              const tool = toolById(id);
              return (
                <button
                  key={id}
                  onClick={() => onOpen(id)}
                  className="chip-premium px-4 py-2.5 text-sm font-bold"
                >
                  <span
                    className="tool-icon-tile h-7 w-7 rounded-lg"
                    data-category={tool.category}
                    aria-hidden
                  >
                    <ToolIcon id={id} className="h-4 w-4" />
                  </span>
                  {tool.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Personal studio */}
      <section className="shell-width section-pad !pb-4">
        <Reveal>
          <SectionHeader
            eyebrow="Your tools"
            title="The tools you actually use."
            description="Pin the tools you use most. Pins and recent file names are kept in this browser only, and you can clear them whenever you like."
          />
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Reveal className="lg:col-span-7">
            <div className="glass-panel h-full rounded-[26px] p-6 sm:p-8">
              <div className="relative z-[1] flex items-start justify-between gap-4">
                <div>
                  <p className="micro-label">Your tools</p>
                  <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
                    Pinned for quick access
                  </h3>
                </div>
                <span className="rounded-full border border-white/10 bg-black/25 px-3 py-1.5 font-mono text-xs font-bold text-neutral-400">
                  {favouriteTools.length} pinned
                </span>
              </div>
              {favouriteTools.length === 0 ? (
                <div className="relative z-[1] mt-7 rounded-3xl border border-dashed border-white/[0.14] bg-black/20 px-6 py-10 text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] text-amber-300">
                    <StarIcon filled={false} className="h-7 w-7" />
                  </span>
                  <p className="mt-4 font-bold text-neutral-200">
                    Nothing pinned yet.
                  </p>
                  <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-500">
                    Tap the star on any tool below and it will live here,
                    stored only in this browser.
                  </p>
                </div>
              ) : (
                <div className="relative z-[1] mt-7 grid gap-4 sm:grid-cols-2">
                  {favouriteTools.map((tool, index) => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      index={index}
                      compact
                      favourite
                      {...cardProps}
                    />
                  ))}
                </div>
              )}
            </div>
          </Reveal>

          <Reveal className="lg:col-span-5" delay={90}>
            <div className="glass-panel h-full rounded-[26px] p-6 sm:p-8">
              <div className="relative z-[1]">
                <p className="micro-label">Most used</p>
                <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
                  {hasUsage ? 'Ranked by your opens' : 'Good places to start'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-500">
                  {hasUsage
                    ? 'Counted on this device only.'
                    : 'This list adapts as you use Kavach.'}
                </p>
                <div className="mt-6 divide-y divide-white/[0.08]">
                  {mostUsed.map((tool, index) => (
                    <div key={tool.id} className="group flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                      <span className="w-8 shrink-0 font-mono text-sm font-bold tabular-nums text-neutral-600">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <button
                        onClick={() => onOpen(tool.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className="tool-icon-tile h-10 w-10 rounded-xl"
                          data-category={tool.category}
                          aria-hidden
                        >
                          <ToolIcon id={tool.id} className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold text-neutral-50">
                            {tool.name}
                          </span>
                          <span className="block truncate text-[13px] text-neutral-500">
                            {tool.blurb}
                          </span>
                        </span>
                        <ActionIcon
                          name="arrow-right"
                          className="h-4 w-4 shrink-0 text-neutral-600 transition group-hover:translate-x-1 group-hover:text-emerald-300"
                        />
                      </button>
                      <button
                        onClick={() => toggleFavourite(tool.id)}
                        aria-label={
                          favourites.includes(tool.id)
                            ? `Remove ${tool.name} from your tools`
                            : `Pin ${tool.name} to your tools`
                        }
                        aria-pressed={favourites.includes(tool.id)}
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition ${
                          favourites.includes(tool.id)
                            ? 'border-amber-300/45 bg-amber-400/12 text-amber-300'
                            : 'border-white/[0.09] bg-black/20 text-neutral-500 hover:text-amber-300'
                        }`}
                      >
                        <StarIcon
                          filled={favourites.includes(tool.id)}
                          className="h-4 w-4"
                        />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        {recents.length > 0 && (
          <Reveal>
            <div className="glass-panel mt-5 rounded-[26px] p-6 sm:p-8">
              <div className="relative z-[1] flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="micro-label">Recent files</p>
                  <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
                    Pick up where you left off
                  </h3>
                  <p className="mt-2 text-sm text-neutral-500">
                    Only file names are kept, in this browser. Contents are not stored.
                  </p>
                </div>
                <button
                  onClick={() => {
                    clearRecents();
                    setRecents([]);
                  }}
                  className="chip-premium px-4 py-2 text-sm font-bold"
                >
                  <ActionIcon name="trash" className="h-4 w-4" /> Clear history
                </button>
              </div>
              <ul className="relative z-[1] mt-6 divide-y divide-white/[0.08] border-y border-white/[0.08]">
                {recents.map((recent, i) => {
                  const tool = TOOLS.find((t) => t.id === recent.tool);
                  return (
                    <li
                      key={`${recent.name}-${recent.at}-${i}`}
                      className="flex items-center gap-4 py-4"
                    >
                      <span
                        className="tool-icon-tile h-11 w-11 rounded-xl"
                        data-category={tool?.category ?? 'organise'}
                        aria-hidden
                      >
                        {tool ? (
                          <ToolIcon id={tool.id} className="h-5 w-5" />
                        ) : (
                          <ActionIcon name="file" className="h-5 w-5" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-neutral-50">
                          {recent.name}
                        </span>
                        <span className="mt-0.5 block text-[13px] text-neutral-500">
                          {tool ? tool.name : recent.tool} · {timeAgo(recent.at)}
                        </span>
                      </span>
                      {tool && (
                        <button
                          onClick={() => onOpen(tool.id)}
                          className="btn-glass btn-small shrink-0"
                        >
                          Open tool
                          <ActionIcon name="arrow-right" className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        )}
      </section>

      <div className="shell-width">
        <BentoShowcase onOpen={onOpen} />
      </div>

      {/* All tools */}
      <section id="section-tools" className="shell-width section-pad scroll-mt-24 !pt-8">
        <span id="section-automation" className="block scroll-mt-28" />
        <span id="section-pdf" className="block scroll-mt-28" />
        <span id="section-images" className="block scroll-mt-28" />
        <span id="section-utilities" className="block scroll-mt-28" />
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeader
              eyebrow="All tools"
              title={`${TOOL_COUNT} tools, sorted by the job.`}
              description="AI tools, page operations, conversion both ways, editing, security, images, automation and utilities. Filter by category or search by the job you have in mind."
            />
            <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-neutral-500">
              Showing{' '}
              <span className="text-emerald-300">{filteredTools.length}</span>
              {' / '}
              {TOOL_COUNT}
            </p>
          </div>
        </Reveal>

        <div className="glass-panel mt-10 rounded-[26px] p-3 sm:p-4">
          <div className="relative z-[1] flex flex-col gap-3 xl:flex-row xl:items-center">
            <div
              className="flex gap-1.5 overflow-x-auto rounded-full border border-white/[0.08] bg-black/25 p-1.5"
              role="tablist"
              aria-label="Filter tools by category"
            >
              {filters.map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={filter === item.id}
                  data-active={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className="filter-tab shrink-0 px-4 py-2.5 text-sm"
                >
                  {item.label}
                  <span
                    className={`ml-2 font-mono text-[11px] tabular-nums ${
                      filter === item.id ? 'text-emerald-950/70' : 'text-neutral-500'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative min-w-0 flex-1 xl:max-w-md xl:ml-auto">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center"
              >
                <SearchIcon className="h-[18px] w-[18px] shrink-0 text-neutral-500" />
              </span>
              <input
                ref={toolsSearchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredTools.length > 0) {
                    onOpen(filteredTools[0].id);
                  }
                  if (e.key === 'Escape') setQuery('');
                }}
                placeholder="Filter by name or job…"
                aria-label="Filter tools"
                className="block h-12 w-full rounded-full border border-white/[0.11] bg-black/25 pl-11 pr-11 text-sm font-medium text-neutral-50 outline-none transition placeholder:text-neutral-500 focus:border-emerald-400/65 focus:shadow-[0_0_0_4px_rgba(52,211,153,.11)]"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  aria-label="Clear tool filter"
                  className="absolute inset-y-0 right-1.5 my-auto grid h-8 w-8 place-items-center rounded-full text-neutral-500 transition hover:bg-white/[0.07] hover:text-white"
                >
                  <ActionIcon name="x" className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredTools.length === 0 ? (
          <div className="glass-card mt-6 rounded-[26px] px-6 py-14 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-[20px] border border-white/10 bg-white/[0.05] text-neutral-400">
              <SearchIcon className="h-8 w-8" />
            </span>
            <h3 className="mt-5 text-2xl font-extrabold tracking-tight text-white">
              No tool matches that yet.
            </h3>
            <p className="mx-auto mt-2 max-w-md text-neutral-400">
              Try “merge”, “sign”, “mask”, “jpg” or clear the category filter.
            </p>
            <button
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
              className="btn-primary mt-7"
            >
              Show all {TOOL_COUNT} tools
            </button>
          </div>
        ) : filter === 'all' && !searching ? (
          <div className="mt-4">
            {CATEGORIES.map((cat) => {
              const tools = toolsInCategory(cat.id);
              return (
                <section
                  key={cat.id}
                  aria-label={cat.title}
                  className="border-t border-white/[0.07] py-10 first:border-t-0 first:pt-4"
                >
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      {cat.number}
                    </span>
                    <h3 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                      {cat.title}
                    </h3>
                    <span className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">
                      {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
                    </span>
                    <p className="w-full text-sm leading-relaxed text-neutral-500 sm:w-auto sm:flex-1 sm:text-right">
                      {cat.description}
                    </p>
                  </div>
                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {tools.map((tool, index) => (
                      <ToolCard
                        key={tool.id}
                        tool={tool}
                        index={index}
                        favourite={favourites.includes(tool.id)}
                        {...cardProps}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div
            key={`${filter}-${query.trim().toLowerCase()}`}
            className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filteredTools.map((tool, index) => (
              <ToolCard
                key={tool.id}
                tool={tool}
                index={index}
                favourite={favourites.includes(tool.id)}
                {...cardProps}
              />
            ))}
          </div>
        )}

        <Reveal>
          <div className="mt-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="micro-label">Common tasks</p>
                <h3 className="font-display mt-3 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-white">
                  Straight to the job.
                </h3>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-neutral-500">
                Shortcuts open the right tool with the format or mode already
                selected.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {COMMON_TASKS.map((task) => {
                const tool = toolById(task.tool);
                return (
                  <button
                    key={task.label}
                    onClick={() => onOpen(task.tool, undefined, task.preset)}
                    className="chip-premium px-4 py-2.5 text-sm font-bold"
                  >
                    <span
                      className="tool-icon-tile h-7 w-7 rounded-lg"
                      data-category={tool.category}
                      aria-hidden
                    >
                      <ToolIcon id={task.tool} className="h-4 w-4" />
                    </span>
                    {task.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Reveal>
      </section>

      {/* How it works */}
      <section className="shell-width section-pad !pt-4">
        <Reveal>
          <SectionHeader
            eyebrow="How it works"
            title="Open, work, download."
            description="There is no server doing this work for you. Your browser reads the file, does the job, and saves the result back to your device."
            align="center"
          />
        </Reveal>
        <div className="relative mt-14 grid gap-5 md:grid-cols-3">
          <div
            aria-hidden
            className="absolute left-[16%] right-[16%] top-10 hidden h-px bg-white/[0.09] md:block"
          />
          {[
            {
              step: '01',
              icon: 'upload' as ActionIconName,
              title: 'Drop your file',
              body: 'Pick a tool or drop a PDF or image on the home screen. The file is read by your browser tab — that is as far as it travels.',
            },
            {
              step: '02',
              icon: 'cpu' as ActionIconName,
              title: 'It is processed here',
              body: 'Merging, compressing, signing, encrypting, OCR and redacting all run on your device, in this tab.',
            },
            {
              step: '03',
              icon: 'download' as ActionIconName,
              title: 'Download the result',
              body: 'The finished file is saved straight back to your device. Close the tab and nothing of yours remains anywhere.',
            },
          ].map((item, index) => (
            <Reveal key={item.step} delay={index * 90}>
              <article className="glass-card group relative h-full overflow-hidden rounded-[26px] p-7 transition duration-300 hover:border-emerald-400/35">
                <div className="flex items-start justify-between gap-4">
                  <span className="logo-tile h-14 w-14 rounded-[18px]">
                    <ActionIcon name={item.icon} className="h-7 w-7" />
                  </span>
                  <span className="font-mono text-sm font-extrabold tracking-[0.18em] text-emerald-300/80">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-7 text-2xl font-extrabold tracking-tight text-white">
                  {item.title}
                </h3>
                <p className="mt-3 leading-relaxed text-neutral-400">
                  {item.body}
                </p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Privacy + comparison */}
      <section
        id="section-privacy"
        className="shell-width section-pad scroll-mt-24 !pt-4"
      >
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_.95fr]">
          <Reveal>
            <SectionHeader
              eyebrow="Privacy"
              title="Your files stay on your device."
              description="Kavach is a page, not a service. There is no backend waiting for your documents, no analytics watching them, and no cloud AI reading them. That is a fact about how it is built, not a promise in a policy."
            />
            <p className="mt-6 max-w-xl leading-relaxed text-neutral-400">
              Think of it as a sealed envelope: the document goes in, the work
              happens inside, and what comes back out is yours. Nothing is
              posted anywhere in between.
            </p>
          </Reveal>
          <Reveal delay={110}>
            <GlassEnvelope />
          </Reveal>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: 'shield' as ActionIconName,
              title: 'Nothing is uploaded',
              body: 'Files are read by this tab and processed with browser APIs. There is no server to send them to.',
            },
            {
              icon: 'eye-off' as ActionIconName,
              title: 'No account to make',
              body: 'Nothing to sign in to, no tracking cookies, no analytics, and no subscription wall.',
            },
            {
              icon: 'cpu' as ActionIconName,
              title: 'AI runs here, not in a cloud',
              body: 'Redaction, OCR and summaries run on your device. Translation uses Chrome’s built-in on-device translator where available. Nothing is sent to an AI service.',
            },
            {
              icon: 'zap' as ActionIconName,
              title: 'Works without internet',
              body: 'Once the page has loaded, every tool keeps working without a connection.',
            },
            {
              icon: 'clock' as ActionIconName,
              title: 'Very little is remembered',
              body: 'Pins, open-counts and recent file names live in this browser’s local storage. File contents are never stored.',
            },
            {
              icon: 'lock' as ActionIconName,
              title: 'Masking that actually removes',
              body: 'Masked pages are rebuilt as images with the details blurred into the pixels, so hidden text cannot be copied back out.',
            },
          ].map((item, index) => (
            <Reveal key={item.title} delay={(index % 3) * 80}>
              <article className="glass-card group h-full rounded-[24px] p-6 transition duration-300 hover:border-emerald-400/35 sm:p-7">
                <span className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300 transition duration-300 group-hover:scale-105">
                  <ActionIcon name={item.icon} className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-xl font-extrabold tracking-tight text-white">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-neutral-400">
                  {item.body}
                </p>
              </article>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <div className="comparison-table glass-panel mt-8">
            <div className="relative z-[1] grid grid-cols-[1.15fr_1fr_1fr] items-center gap-3 border-b border-white/[0.09] bg-white/[0.035] px-5 py-5 sm:gap-6 sm:px-7">
              <span className="font-mono text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
                Side by side
              </span>
              <span className="flex items-center justify-center gap-2 text-center font-extrabold text-white">
                <span className="logo-tile hidden h-8 w-8 rounded-lg sm:grid">
                  <ShieldIcon className="h-4.5 w-4.5" />
                </span>
                Kavach PDF
              </span>
              <span className="text-center font-bold text-neutral-400">
                Typical online tools
              </span>
            </div>
            {[
              ['Where your file goes', 'Stays on your device', 'Uploaded to a server'],
              ['Account or sign-up', 'None', 'Often required'],
              ['Subscription prompts', 'None — no paid plan', 'Free tier limits, then pay'],
              ['Aadhaar / card redaction', 'Automatic, checksum-checked', 'Manual, if offered at all'],
              ['Workflows & automation', 'Chain steps, one click', 'One tool at a time'],
              ['Works offline', 'Yes, once loaded', 'No'],
            ].map(([label, kavach, typical]) => (
              <div
                key={label}
                className="comparison-row relative z-[1] grid grid-cols-[1.15fr_1fr_1fr] items-center gap-3 border-b border-white/[0.06] px-5 py-4 last:border-b-0 sm:gap-6 sm:px-7"
              >
                <span className="font-bold text-neutral-100">{label}</span>
                <span className="flex items-center justify-center gap-2 text-center text-sm font-semibold text-emerald-200">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <ActionIcon name="check" className="h-3.5 w-3.5" />
                  </span>
                  {kavach}
                </span>
                <span className="flex items-center justify-center gap-2 text-center text-sm text-neutral-500">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.05] text-neutral-500">
                    <ActionIcon name="x" className="h-3.5 w-3.5" />
                  </span>
                  {typical}
                </span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section
        id="section-faq"
        className="shell-width scroll-mt-24 pb-28 pt-4"
      >
        <Reveal>
          <SectionHeader
            eyebrow="Questions"
            title="Straight answers, including the limits."
            description="Including the limits. Where a tool cannot do something well, it says so here and on its own page."
            align="center"
          />
        </Reveal>
        <div className="mx-auto mt-12 max-w-4xl space-y-3">
          {FAQS.map((faq, index) => (
            <Reveal key={faq.q} delay={Math.min(index, 4) * 55}>
              <details className="faq-item group">
                <summary className="flex cursor-pointer items-center justify-between gap-5 px-6 py-5 font-extrabold tracking-tight text-neutral-50 sm:px-7">
                  <span className="flex items-baseline gap-4">
                    <span className="hidden font-mono text-xs font-bold text-emerald-400/80 sm:inline">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {faq.q}
                  </span>
                  <span className="faq-chevron grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-neutral-300">
                    <ActionIcon name="plus" className="h-4 w-4" />
                  </span>
                </summary>
                <p className="px-6 pb-6 text-[15px] leading-relaxed text-neutral-400 sm:px-7 sm:pl-[4.7rem]">
                  {faq.a}
                </p>
              </details>
            </Reveal>
          ))}
        </div>

      </section>
      <FloatingOpen />
    </main>
  );
}
