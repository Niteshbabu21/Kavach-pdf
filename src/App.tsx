import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { CurrentToolContext, ShieldIcon } from './components/ui';
import { ActionIcon, GithubIcon, LinkedinIcon } from './components/icons';
import { Home } from './Home';
import { CATEGORIES, TOOL_COUNT, TOOLS, toolsInCategory } from './lib/registry';
import { APP_VERSION } from './lib/version';
import { AboutPage, NotFoundPage, PrivacyPage } from './pages';
import type { OpenTool, ToolId } from './lib/registry';
import { recordRecent, recordToolOpen } from './lib/storage';
import { MergeTool, SplitTool } from './tools/MergeSplit';
import { DeletePagesTool, ReorderTool, RotateTool } from './tools/PageOps';
import {
  CompressPdfTool,
  ExtractTextTool,
  ImagesToPdfTool,
  PdfToImagesTool,
} from './tools/Convert';
import { PageNumbersTool, WatermarkTool } from './tools/Stamp';
import { RedactTool } from './tools/Redact';
import { SignPdfTool } from './tools/SignPdf';
import {
  CompressImageTool,
  ConvertImageTool,
  CropImageTool,
  ResizeImageTool,
} from './tools/ImageTools';
import { PasswordTool, QrCodeTool, WordCounterTool } from './tools/Utilities';
import {
  DuplicateTool,
  ExtractPagesTool,
  InsertBlankTool,
  InsertPagesTool,
  ReplacePagesTool,
  ReverseTool,
} from './tools/PageOps2';
import { OfficeToPdfTool, PdfToWordTool } from './tools/Convert2';
import { MetadataTool, ProtectTool, UnlockTool } from './tools/Secure';
import { AnnotateTool } from './tools/Annotate';
import { RotateImageTool } from './tools/RotateImage';
import { WorkflowTool } from './tools/Workflow';
import { IntroOverlay } from './components/Intro';
import { ToolMenu } from './components/ToolMenu';

// Newer/heavier tools load on demand so the home page stays light.
const SummarizerTool = lazy(() =>
  import('./tools/AiTools').then((m) => ({ default: m.SummarizerTool })),
);
const TranslateTool = lazy(() =>
  import('./tools/AiTools').then((m) => ({ default: m.TranslateTool })),
);
const OcrTool = lazy(() =>
  import('./tools/AiTools').then((m) => ({ default: m.OcrTool })),
);
const PdfToMarkdownTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.PdfToMarkdownTool })),
);
const PdfToPptxTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.PdfToPptxTool })),
);
const PdfToExcelTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.PdfToExcelTool })),
);
const PptxToPdfTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.PptxToPdfTool })),
);
const XlsxToPdfTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.XlsxToPdfTool })),
);
const HtmlToPdfTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.HtmlToPdfTool })),
);
const RepairPdfTool = lazy(() =>
  import('./tools/ConvertExtra').then((m) => ({ default: m.RepairPdfTool })),
);
const ExifRemoverTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.ExifRemoverTool })),
);
const SvgConvertTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.SvgConvertTool })),
);
const CsvExcelTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.CsvExcelTool })),
);
const JsonFormatterTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.JsonFormatterTool })),
);
const Base64Tool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.Base64Tool })),
);
const HashTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.HashTool })),
);
const UuidTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.UuidTool })),
);
const UnitConverterTool = lazy(() =>
  import('./tools/ExtraTools').then((m) => ({ default: m.UnitConverterTool })),
);
import { ToastHost } from './components/Toast';
import { DragOverlay } from './components/DragOverlay';
import { showToast } from './components/Toast';

const NAV_LINKS = [
  { label: 'Tools', section: 'section-tools' },
  { label: 'AI tools', section: 'section-redaction' },
  { label: 'Workflow', section: 'section-workflow' },
  { label: 'Privacy', section: 'section-privacy' },
  { label: 'FAQ', section: 'section-faq' },
];

type PageId = 'about' | 'privacy' | 'not-found';

function parseHash(): { tool: ToolId | null; page: PageId | null } {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === '') return { tool: null, page: null };
  if (hash.startsWith('tool/')) {
    const id = hash.slice('tool/'.length) as ToolId;
    return TOOLS.some((t) => t.id === id)
      ? { tool: id, page: null }
      : { tool: null, page: 'not-found' };
  }
  if (hash === 'about' || hash === 'privacy') {
    return { tool: null, page: hash };
  }
  return { tool: null, page: 'not-found' };
}

export default function App() {
  const [tool, setTool] = useState<ToolId | null>(null);
  const [page, setPage] = useState<PageId | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState<string | undefined>(undefined);
  const [menuOpen, setMenuOpen] = useState(false);
  const toolRef = useRef<ToolId | null>(null);
  toolRef.current = tool;

  // Let the floating "Open a file" pill hide while the menu is open.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('kavach:menu', { detail: { open: menuOpen } }),
    );
  }, [menuOpen]);
  const homeScrollRef = useRef(0);
  const viewRef = useRef<'home' | 'other'>('home');

  // Hash routing: #/ (home), #/tool/<id>, #/about, #/privacy.
  // Works on any static host and makes every tool deep-linkable.
  useEffect(() => {
    const apply = () => {
      const next = parseHash();
      const goingHome = next.tool === null && next.page === null;
      if (viewRef.current === 'home' && !goingHome) {
        homeScrollRef.current = window.scrollY;
      }
      setTool(next.tool);
      setPage(next.page);
      if (goingHome) {
        requestAnimationFrame(() =>
          window.scrollTo({ top: homeScrollRef.current }),
        );
      } else {
        window.scrollTo({ top: 0 });
      }
      viewRef.current = goingHome ? 'home' : 'other';
      const toolDef = next.tool
        ? TOOLS.find((t) => t.id === next.tool)
        : undefined;
      document.title = toolDef
        ? `${toolDef.name} — Kavach PDF`
        : next.page === 'about'
          ? 'About — Kavach PDF'
          : next.page === 'privacy'
            ? 'Privacy — Kavach PDF'
              : next.page === 'not-found'
                ? 'Page not found — Kavach PDF'
                : 'Kavach PDF — PDF tools that never upload your files';
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

  // Remember recent file *names* (never contents) when a tool opens a file.
  useEffect(() => {
    const onFilesOpened = (e: Event) => {
      const names = (e as CustomEvent<{ names: string[] }>).detail?.names ?? [];
      const current = toolRef.current;
      if (!current) return;
      for (const name of names) recordRecent(name, current);
    };
    window.addEventListener('kavach:files-opened', onFilesOpened);
    return () => window.removeEventListener('kavach:files-opened', onFilesOpened);
  }, []);

  const open: OpenTool = (id, files, nextPreset) => {
    recordToolOpen(id);
    if (files) {
      for (const f of files) recordRecent(f.name, id);
    }
    setPendingFiles(files ?? []);
    setPreset(nextPreset);
    if (window.location.hash === `#/tool/${id}`) {
      setTool(id);
      setPage(null);
      window.scrollTo({ top: 0 });
    } else {
      window.location.hash = `#/tool/${id}`;
    }
  };

  const back = () => {
    setPendingFiles([]);
    setPreset(undefined);
    if (window.location.hash === '#/' || window.location.hash === '') {
      setTool(null);
      setPage(null);
    } else {
      window.location.hash = '#/';
    }
  };

  const goPage = (next: PageId) => {
    setPendingFiles([]);
    setPreset(undefined);
    window.location.hash = `#/${next}`;
  };

  const goHomeThen = (action: () => void) => {
    if (tool === null && page === null) {
      action();
      return;
    }
    back();
    requestAnimationFrame(() => {
      window.setTimeout(action, 60);
    });
  };

  const goSection = (sectionId: string) => {
    goHomeThen(() => {
      document
        .getElementById(sectionId)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const focusSearch = () => {
    goHomeThen(() => window.dispatchEvent(new Event('kavach:focus-search')));
  };

  const initialFile = pendingFiles[0] ?? null;

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="ambient-scene" aria-hidden>
        <div className="ambient-grid" />
        <div className="ambient-noise" />
      </div>
      <IntroOverlay />
      <ToastHost />
      <DragOverlay
        contextLabel={
          tool
            ? `Attach to ${TOOLS.find((t) => t.id === tool)?.name ?? 'this tool'}`
            : "We'll show the tools that fit your file."
        }
        onDropFiles={(files) => {
          const dispatch = () => {
            const detail = { files, handled: false };
            window.dispatchEvent(
              new CustomEvent('kavach:drop-files', { detail }),
            );
            if (!detail.handled) {
              showToast(
                tool
                  ? 'That tool already has a file — remove it first, then drop again.'
                  : 'Drop a PDF or an image to get started.',
              );
            }
          };
          if (page !== null) {
            // On About/Privacy: go home first, then attach.
            back();
            window.setTimeout(dispatch, 120);
          } else {
            dispatch();
          }
        }}
      />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-emerald-500 focus:px-4 focus:py-2 focus:font-bold focus:text-[#04150e]"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#05070d]/82 shadow-[0_18px_50px_rgba(0,0,0,.28)] backdrop-blur-xl">
        <div className="shell-width flex h-[72px] items-center justify-between gap-4">
          <button
            onClick={back}
            className="group flex shrink-0 items-center gap-3 text-left"
            aria-label="Kavach PDF home"
          >
            <span className="logo-tile h-11 w-11 rounded-[14px] transition duration-300 group-hover:-rotate-3 group-hover:scale-105">
              <ShieldIcon className="h-6 w-6" />
            </span>
            <span>
              <span className="font-display block text-[19px] font-[620] leading-none tracking-[-0.01em] text-neutral-50">
                Kavach <span className="text-emerald-300">PDF</span>
              </span>
              <span className="mt-1 hidden font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500 sm:block">
                PDF & document tools
              </span>
            </span>
            <span className="ml-1 hidden rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-neutral-400 md:inline">
              {TOOL_COUNT} tools
            </span>
          </button>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_LINKS.map((link) => (
              <button
                key={link.section}
                onClick={() => goSection(link.section)}
                className="nav-link"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              id="kavach-menu-button"
              onClick={() => setMenuOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              aria-controls="kavach-tool-menu"
              className="chip-premium inline-flex h-11 items-center gap-2 border-emerald-400/35 bg-emerald-400/[0.08] px-3.5 text-sm font-bold text-neutral-50 sm:px-4"
            >
              <ActionIcon name="menu" className="h-5 w-5 text-emerald-300" />
              <span>Menu</span>
              <span className="hidden font-mono text-[11px] font-bold tabular-nums text-neutral-400 xl:inline">
                {TOOL_COUNT}
              </span>
            </button>
            <button
              onClick={focusSearch}
              className="chip-premium hidden h-11 items-center gap-2.5 px-4 text-sm font-bold text-neutral-400 md:inline-flex"
              aria-label="Search tools"
            >
              <ActionIcon name="search" className="h-4 w-4" />
              <span>Search</span>
              <kbd className="rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[11px] font-bold text-neutral-500">
                /
              </kbd>
            </button>
            <button
              onClick={focusSearch}
              className="chip-premium grid h-11 w-11 place-items-center md:hidden"
              aria-label="Search tools"
            >
              <ActionIcon name="search" className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <ToolMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpen={open}
        currentTool={tool}
      />

      <CurrentToolContext.Provider value={tool}>
        <div id="main" key={tool ?? page ?? 'home'} className="kavach-view-in relative z-10 flex-1">
          {tool === null && page === null && <Home onOpen={open} />}
          {page === 'about' && <AboutPage onBack={back} />}
          {page === 'privacy' && <PrivacyPage onBack={back} />}
          {page === 'not-found' && (
            <NotFoundPage
              onBack={back}
              onOpenTools={() => goHomeThen(() => goSection('section-tools'))}
            />
          )}
          {tool === 'merge' && <MergeTool onBack={back} initialFiles={pendingFiles} />}
          {tool === 'split' && <SplitTool onBack={back} initialFile={initialFile} />}
          {tool === 'rotate' && <RotateTool onBack={back} initialFile={initialFile} />}
          {tool === 'delete' && <DeletePagesTool onBack={back} initialFile={initialFile} />}
          {tool === 'reorder' && <ReorderTool onBack={back} initialFile={initialFile} />}
          {tool === 'compress-pdf' && <CompressPdfTool onBack={back} initialFile={initialFile} />}
          {tool === 'pdf-to-images' && (
            <PdfToImagesTool onBack={back} initialFile={initialFile} initialFormat={preset} />
          )}
          {tool === 'images-to-pdf' && <ImagesToPdfTool onBack={back} initialFiles={pendingFiles} />}
          {tool === 'page-numbers' && <PageNumbersTool onBack={back} initialFile={initialFile} />}
          {tool === 'watermark' && <WatermarkTool onBack={back} initialFile={initialFile} />}
          {tool === 'extract-text' && <ExtractTextTool onBack={back} initialFile={initialFile} />}
          {tool === 'sign-pdf' && <SignPdfTool onBack={back} initialFile={initialFile} />}
          {tool === 'redact' && <RedactTool onBack={back} initialFile={initialFile} />}
          {tool === 'compress-image' && <CompressImageTool onBack={back} initialFiles={pendingFiles} />}
          {tool === 'resize-image' && <ResizeImageTool onBack={back} initialFiles={pendingFiles} />}
          {tool === 'convert-image' && (
            <ConvertImageTool onBack={back} initialFiles={pendingFiles} initialFormat={preset} />
          )}
          {tool === 'crop-image' && <CropImageTool onBack={back} initialFile={initialFile} />}
          {tool === 'qr-code' && <QrCodeTool onBack={back} preset={preset} />}
          {tool === 'password-generator' && <PasswordTool onBack={back} />}
          {tool === 'word-counter' && <WordCounterTool onBack={back} />}
          {tool === 'duplicate' && <DuplicateTool onBack={back} initialFile={initialFile} />}
          {tool === 'extract-pages' && <ExtractPagesTool onBack={back} initialFile={initialFile} />}
          {tool === 'insert-blank' && <InsertBlankTool onBack={back} initialFile={initialFile} />}
          {tool === 'insert-pages' && <InsertPagesTool onBack={back} initialFile={initialFile} />}
          {tool === 'replace-pages' && <ReplacePagesTool onBack={back} initialFile={initialFile} />}
          {tool === 'reverse' && <ReverseTool onBack={back} initialFile={initialFile} />}
          {tool === 'office-to-pdf' && <OfficeToPdfTool onBack={back} />}
          {tool === 'pdf-to-word' && <PdfToWordTool onBack={back} initialFile={initialFile} />}
          {tool === 'annotate' && <AnnotateTool onBack={back} initialFile={initialFile} />}
          {tool === 'metadata' && <MetadataTool onBack={back} initialFile={initialFile} />}
          {tool === 'protect-pdf' && <ProtectTool onBack={back} initialFile={initialFile} />}
          {tool === 'unlock-pdf' && <UnlockTool onBack={back} initialFile={initialFile} />}
          {tool === 'rotate-image' && <RotateImageTool onBack={back} initialFiles={pendingFiles} />}
          {tool === 'workflow' && <WorkflowTool onBack={back} initialFiles={pendingFiles} />}
          <Suspense
            fallback={
              <div className="shell-width py-24 text-center text-sm text-neutral-400">
                Loading tool…
              </div>
            }
          >
            {tool === 'summarizer' && <SummarizerTool onBack={back} />}
            {tool === 'translate' && <TranslateTool onBack={back} />}
            {tool === 'ocr' && <OcrTool onBack={back} initialFile={initialFile} />}
            {tool === 'pdf-to-markdown' && (
              <PdfToMarkdownTool onBack={back} initialFile={initialFile} />
            )}
            {tool === 'pdf-to-pptx' && (
              <PdfToPptxTool onBack={back} initialFile={initialFile} />
            )}
            {tool === 'pdf-to-excel' && (
              <PdfToExcelTool onBack={back} initialFile={initialFile} />
            )}
            {tool === 'pptx-to-pdf' && <PptxToPdfTool onBack={back} />}
            {tool === 'xlsx-to-pdf' && <XlsxToPdfTool onBack={back} />}
            {tool === 'html-to-pdf' && <HtmlToPdfTool onBack={back} />}
            {tool === 'repair-pdf' && (
              <RepairPdfTool onBack={back} initialFile={initialFile} />
            )}
            {tool === 'exif-remover' && <ExifRemoverTool onBack={back} />}
            {tool === 'svg-convert' && <SvgConvertTool onBack={back} />}
            {tool === 'csv-excel' && <CsvExcelTool onBack={back} />}
            {tool === 'json-formatter' && <JsonFormatterTool onBack={back} />}
            {tool === 'base64' && <Base64Tool onBack={back} />}
            {tool === 'hash-generator' && <HashTool onBack={back} />}
            {tool === 'uuid-generator' && <UuidTool onBack={back} />}
            {tool === 'unit-converter' && <UnitConverterTool onBack={back} />}
          </Suspense>
        </div>
      </CurrentToolContext.Provider>

      <footer className="relative z-10 border-t border-white/[0.08] bg-[#05070d]/88 backdrop-blur-xl">
        <div className="shell-width py-16 sm:py-20">
          <div className="grid gap-12 lg:grid-cols-[1.25fr_2.4fr]">
            <div>
              <button
                onClick={back}
                className="group flex items-center gap-3 text-left"
                aria-label="Kavach PDF home"
              >
                <span className="logo-tile h-12 w-12 rounded-2xl transition duration-300 group-hover:-rotate-3">
                  <ShieldIcon className="h-6 w-6" />
                </span>
                <span>
                  <span className="font-display block text-[22px] font-[620] tracking-[-0.01em] text-neutral-50">
                    Kavach <span className="text-emerald-300">PDF</span>
                  </span>
                  <span className="mt-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500">
                    PDF & document tools
                  </span>
                </span>
              </button>
              <p className="mt-6 max-w-sm leading-relaxed text-neutral-400">
                {TOOL_COUNT} tools for PDFs, images and everyday document jobs.
                Everything runs in this tab, on your device — there is no
                account to make and nothing to subscribe to.
              </p>
              <p className="mt-8 border-l-2 border-emerald-400/60 pl-4 text-[15px] leading-relaxed text-neutral-300">
                Your files stay on your device. Kavach does not upload or
                store them, and there is no server here to send them to.
              </p>

              <div className="mt-10">
                <h3 className="flex items-baseline gap-2 font-mono text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
                  <span className="text-emerald-400">@</span>
                  Contact
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-neutral-500">
                  Questions or feedback — reach me here:
                </p>
                <ul className="mt-2">
                  <li>
                    <a
                      href="mailto:palutlanitesh@gmail.com"
                      className="group flex items-center gap-3 py-2.5 text-sm font-medium text-neutral-400 transition hover:text-neutral-50"
                    >
                      <ActionIcon
                        name="mail"
                        className="h-[18px] w-[18px] shrink-0 text-neutral-500 transition group-hover:text-emerald-300"
                      />
                      <span className="min-w-0 break-all">
                        palutlanitesh@gmail.com
                      </span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://github.com/Niteshbabu21"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 py-2.5 text-sm font-medium text-neutral-400 transition hover:text-neutral-50"
                    >
                      <GithubIcon className="h-[18px] w-[18px] shrink-0 text-neutral-500 transition group-hover:text-emerald-300" />
                      <span>
                        GitHub{' '}
                        <span className="text-neutral-500">@Niteshbabu21</span>
                      </span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://github.com/Niteshbabu21/kavach-pdf/issues"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 py-2.5 text-sm font-medium text-neutral-400 transition hover:text-neutral-50"
                    >
                      <ActionIcon
                        name="message"
                        className="h-[18px] w-[18px] shrink-0 text-neutral-500 transition group-hover:text-emerald-300"
                      />
                      <span>Report a bug / feedback</span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://www.linkedin.com/in/nitesh-palutla-86a80330b"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 py-2.5 text-sm font-medium text-neutral-400 transition hover:text-neutral-50"
                    >
                      <LinkedinIcon className="h-[18px] w-[18px] shrink-0 text-neutral-500 transition group-hover:text-emerald-300" />
                      <span>
                        LinkedIn{' '}
                        <span className="text-neutral-500">Nitesh Babu</span>
                      </span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 xl:grid-cols-3">
              <nav aria-label="Product">
                <h3 className="flex items-baseline gap-2 font-mono text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
                  <span className="text-emerald-400">§</span>
                  Product
                </h3>
                <ul className="mt-3 space-y-1">
                  {(
                    [
                      ['About', () => goPage('about')],
                      ['Privacy', () => goPage('privacy')],
                      ['FAQ', () => goSection('section-faq')],
                      ['AI Redaction', () => open('redact')],
                    ] as [string, () => void][]
                  ).map(([label, action]) => (
                    <li key={label}>
                      <button
                        onClick={action}
                        className="block w-full py-1.5 text-left text-sm font-medium leading-snug text-neutral-400 transition hover:translate-x-0.5 hover:text-neutral-50"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
              {CATEGORIES.map((cat) => (
                <nav key={cat.id} aria-label={`${cat.title} index`}>
                  <h3 className="flex items-baseline gap-2 font-mono text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-500">
                    <span className="text-emerald-400">{cat.number}</span>
                    {cat.title}
                  </h3>
                  <ul className="mt-3 space-y-1">
                    {toolsInCategory(cat.id).map((t) => (
                      <li key={t.id}>
                        <button
                          onClick={() => open(t.id)}
                          className="block w-full py-1.5 text-left text-sm font-medium leading-snug text-neutral-400 transition hover:translate-x-0.5 hover:text-neutral-50"
                        >
                          {t.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>

          <div className="mt-14 flex flex-col gap-5 border-t border-white/[0.08] pt-7 text-sm text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © 2026 <span className="font-bold text-neutral-200">Nitesh Babu</span>
              {' · '}Kavach PDF{' '}
              <span className="font-mono text-xs">v{APP_VERSION}</span>
            </p>
            <div className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
              <button
                onClick={() => goSection('section-tools')}
                className="py-2 transition hover:text-neutral-50"
              >
                Tools
              </button>
              <button
                onClick={() => goPage('about')}
                className="py-2 transition hover:text-neutral-50"
              >
                About
              </button>
              <button
                onClick={() => goPage('privacy')}
                className="py-2 transition hover:text-neutral-50"
              >
                Privacy
              </button>
              <button
                onClick={() => goSection('section-faq')}
                className="py-2 transition hover:text-neutral-50"
              >
                FAQ
              </button>
              <span className="font-mono text-xs uppercase tracking-[0.14em]">
                {TOOL_COUNT} tools
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
