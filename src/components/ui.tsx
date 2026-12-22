import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { loadPdf, renderThumbnail } from '../lib/pdf';
import type { PdfDoc } from '../lib/pdf';
import { formatBytes } from '../lib/files';
import { TOOLS } from '../lib/registry';
import type { CategoryId, ToolId } from '../lib/registry';
import { ActionIcon, ToolIcon } from './icons';
import type { ActionIconName } from './icons';

/** App supplies the active tool so every workspace gets its real icon/category. */
export const CurrentToolContext = createContext<ToolId | null>(null);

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

export function ShieldIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className={className}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3l7 2.5v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10v-5L12 3z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 11.5l2 2 4-4" />
    </svg>
  );
}

export function ToolShell({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description: string;
  onBack: () => void;
  children: ReactNode;
}) {
  const currentToolId = useContext(CurrentToolContext);
  const tool =
    TOOLS.find((item) => item.id === currentToolId) ??
    TOOLS.find((item) => item.name.toLowerCase() === title.toLowerCase());

  return (
    <main className="shell-width relative z-10 pb-24 pt-8 sm:pt-12">
      <button
        onClick={onBack}
        className="chip-premium group px-4 py-2.5 text-sm font-bold"
      >
        <ActionIcon
          name="arrow-left"
          className="h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1"
        />
        All tools
      </button>

      <header className="mt-9 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex max-w-4xl items-start gap-5 sm:gap-6">
          {tool ? (
            <span
              className="tool-icon-tile h-16 w-16 shrink-0 rounded-[20px] sm:h-[76px] sm:w-[76px] sm:rounded-[24px]"
              data-category={tool.category}
              aria-hidden
            >
              <ToolIcon id={tool.id} className="h-8 w-8 sm:h-9 sm:w-9" />
            </span>
          ) : (
            <span className="logo-tile h-16 w-16 shrink-0 rounded-[20px] sm:h-[76px] sm:w-[76px] sm:rounded-[24px]">
              <ShieldIcon className="h-8 w-8" />
            </span>
          )}
          <div className="min-w-0 pt-1">
            <p className="micro-label">
              {tool ? CATEGORY_LABEL[tool.category] : 'Kavach PDF'}
            </p>
            <h1 className="font-display mt-3 text-[2.7rem] font-[580] leading-[1.02] tracking-[-0.014em] text-neutral-50 sm:text-6xl">
              {title}
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-neutral-400 sm:text-lg">
              {description}
            </p>
          </div>
        </div>

        <div className="glass-card flex shrink-0 items-center gap-3 rounded-2xl px-4 py-3.5 lg:mb-1">
          <span className="logo-tile h-10 w-10 rounded-xl">
            <ShieldIcon className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-extrabold text-neutral-50">
              Runs on this device
            </span>
            <span className="block text-xs font-medium text-neutral-400">
              Your file is not sent anywhere.
            </span>
          </span>
        </div>
      </header>

      <section className="tool-workspace mt-10 p-4 sm:p-7 lg:p-9">
        <div className="relative z-[1]">{children}</div>
      </section>
    </main>
  );
}

/* Window-wide drops (drag-anywhere overlay) are claimed by the first
   mounted DropZone — the tool's primary upload area. */
let dropZoneClaimants = 0;

function fileMatchesAccept(file: File, accept: string): boolean {
  const tokens = accept.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith('.')) return name.endsWith(token);
    if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}

function describeAccept(accept: string): string {
  const exts = accept
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t.startsWith('.'))
    .map((t) => t.slice(1).toUpperCase());
  if (exts.length) return exts.join(', ');
  if (accept.includes('image/')) return 'images';
  if (accept.includes('pdf')) return 'PDF';
  return 'a different file type';
}

export function DropZone({
  accept,
  multiple = false,
  onFiles,
  label,
  hint,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  label: string;
  hint?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;

  const handle = useCallback(
    (list: FileList | File[] | null) => {
      if (!list || list.length === 0) return;
      const incoming = Array.from(list);
      const matching = incoming.filter((f) => fileMatchesAccept(f, accept));
      if (matching.length === 0) {
        window.dispatchEvent(
          new CustomEvent('kavach:toast', {
            detail: {
              message: `That file doesn't fit here — this tool accepts ${describeAccept(accept)}.`,
            },
          }),
        );
        return;
      }
      if (matching.length < incoming.length) {
        window.dispatchEvent(
          new CustomEvent('kavach:toast', {
            detail: {
              message: `Skipped ${incoming.length - matching.length} file(s) of the wrong type.`,
            },
          }),
        );
      }
      const files = multiple ? matching : matching.slice(0, 1);
      window.dispatchEvent(
        new CustomEvent('kavach:files-opened', {
          detail: { names: files.map((f) => f.name) },
        }),
      );
      onFilesRef.current(files);
    },
    [accept, multiple],
  );

  // Claim window-wide drops if this is the primary upload area.
  useEffect(() => {
    dropZoneClaimants += 1;
    const isPrimary = dropZoneClaimants === 1;
    const onWindowDrop = (e: Event) => {
      if (!isPrimary) return;
      const detail = (
        e as CustomEvent<{ files: File[]; handled: boolean }>
      ).detail;
      if (!detail || detail.handled) return;
      detail.handled = true;
      handle(detail.files);
    };
    window.addEventListener('kavach:drop-files', onWindowDrop);
    return () => {
      dropZoneClaimants -= 1;
      window.removeEventListener('kavach:drop-files', onWindowDrop);
    };
  }, [handle]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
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
        handle(e.dataTransfer.files);
      }}
      data-dragging={dragging}
      className={`universal-drop kavach-dropzone flex cursor-pointer flex-col items-center justify-center px-6 py-14 text-center sm:py-16 ${
        dragging ? 'kavach-dropzone-dragging' : ''
      }`}
    >
      <span className="drop-icon-tile h-[76px] w-[76px]">
        <ActionIcon name="upload" className="h-9 w-9" />
      </span>
      <p className="mt-6 text-2xl font-extrabold tracking-tight text-neutral-50">
        {label}
      </p>
      <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-neutral-400">
        {hint ?? 'Drag & drop here, or click to browse your device'}
      </p>
      <span className="btn-primary btn-small mt-7 pointer-events-none">
        Choose {multiple ? 'files' : 'a file'}
        <ActionIcon name="arrow-right" className="h-4 w-4" />
      </span>
      <p className="mt-5 text-xs font-medium text-neutral-500">
        The file opens in this tab. It is not uploaded.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function PrimaryButton({
  onClick,
  disabled,
  children,
  icon,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  icon?: ActionIconName;
}) {
  return (
    <button onClick={onClick} disabled={disabled} className="btn-primary">
      {icon && <ActionIcon name={icon} className="h-[18px] w-[18px]" />}
      {children}
    </button>
  );
}

export function GhostButton({
  onClick,
  disabled,
  children,
  icon,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  icon?: ActionIconName;
}) {
  return (
    <button onClick={onClick} disabled={disabled} className="btn-glass">
      {icon && <ActionIcon name={icon} className="h-[18px] w-[18px]" />}
      {children}
    </button>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mt-5 flex items-start gap-3 rounded-2xl border border-red-400/35 bg-red-500/10 px-5 py-4 text-sm leading-relaxed text-red-200 shadow-[0_18px_44px_rgba(239,68,68,.12)]"
    >
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-red-400/20 text-red-200">
        <ActionIcon name="x" className="h-3.5 w-3.5" />
      </span>
      <span>{message}</span>
    </div>
  );
}

export function FileChip({ file, extra }: { file: File; extra?: string }) {
  const isImage = file.type.startsWith('image/');
  return (
    <div className="glass-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3.5 text-sm">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.06] text-teal-300">
        <ActionIcon name={isImage ? 'image' : 'file'} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block max-w-full truncate font-bold text-neutral-50">
          {file.name}
        </span>
        <span className="block text-xs font-medium text-neutral-400">
          {formatBytes(file.size)}
          {extra ? ` · ${extra}` : ''}
        </span>
      </span>
      <span className="ml-auto hidden font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-500 sm:block">
        in this tab
      </span>
    </div>
  );
}

export interface LoadedPdf {
  file: File;
  bytes: Uint8Array;
  doc: PdfDoc;
  pageCount: number;
  thumbnails: string[];
}

/** Load a PDF file and render page thumbnails progressively. */
export function useLoadedPdf(file: File | null) {
  const [loaded, setLoaded] = useState<LoadedPdf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    setError(null);
    if (!file) return;
    setLoading(true);
    (async () => {
      try {
        const { doc, bytes } = await loadPdf(file);
        const pageCount = doc.numPages;
        if (cancelled) return;
        setLoaded({ file, bytes, doc, pageCount, thumbnails: [] });
        const thumbs: string[] = [];
        for (let p = 1; p <= pageCount; p++) {
          thumbs.push(await renderThumbnail(doc, p));
          if (cancelled) return;
          setLoaded({ file, bytes, doc, pageCount, thumbnails: [...thumbs] });
        }
      } catch {
        if (!cancelled) {
          setError(
            'Could not read that PDF. It may be corrupted or password-protected.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file]);

  return { loaded, error, loading };
}

export function PageThumb({
  src,
  pageNumber,
  selected,
  onClick,
  badge,
}: {
  src?: string;
  pageNumber: number;
  selected?: boolean;
  onClick?: () => void;
  badge?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={onClick ? !!selected : undefined}
      className={`kavach-thumb group relative flex flex-col items-center rounded-[20px] border p-2.5 ${
        selected
          ? 'kavach-thumb-selected border-teal-300/70 bg-teal-400/10'
          : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.06]'
      } ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {src ? (
        <img
          src={src}
          alt={`Page ${pageNumber}`}
          className="h-40 w-auto rounded-xl bg-white object-contain"
        />
      ) : (
        <div className="flex h-40 w-28 items-center justify-center rounded-xl bg-white/[0.07] text-xs font-semibold text-neutral-500">
          Loading…
        </div>
      )}
      <span
        className={`mt-2.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] ${
          selected
            ? 'bg-teal-400/15 text-teal-200'
            : 'bg-white/[0.05] text-neutral-400'
        }`}
      >
        Page {pageNumber}
      </span>
      {badge ??
        (selected ? (
          <span className="kavach-badge-pop absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-[#04150e] ring-2 ring-[#0a0f1e]">
            <ActionIcon name="check" className="h-4 w-4" />
          </span>
        ) : null)}
    </button>
  );
}
