import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionIcon, SearchIcon, ToolIcon } from './icons';
import { CATEGORIES, TOOL_COUNT, toolsInCategory } from '../lib/registry';
import type { OpenTool, ToolDef, ToolId } from '../lib/registry';

/**
 * Jump-to-tool mega menu: every tool, grouped by category, one click
 * away from anywhere in the app. Filter input narrows instantly;
 * arrow keys + Enter work from the filter; Esc and backdrop click
 * close; focus is trapped in the panel and returned to the header
 * Menu button on close.
 */
export function ToolMenu({
  open,
  onClose,
  onOpen,
  currentTool,
}: {
  open: boolean;
  onClose: () => void;
  onOpen: OpenTool;
  currentTool: ToolId | null;
}) {
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [closing, setClosing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORIES.map((cat) => {
      const tools = toolsInCategory(cat.id).filter(
        (t) =>
          q === '' ||
          `${t.name} ${t.blurb} ${t.keywords} ${cat.title}`
            .toLowerCase()
            .includes(q),
      );
      return { cat, tools };
    }).filter((g) => g.tools.length > 0);
  }, [query]);

  const flat = useMemo(() => grouped.flatMap((g) => g.tools), [grouped]);
  const highlightedId: ToolId | undefined = flat[highlight]?.id;

  const requestClose = () => {
    if (closing) return;
    setClosing(true);
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    closeTimer.current = window.setTimeout(
      () => {
        setClosing(false);
        onClose();
      },
      reduced ? 0 : 170,
    );
  };

  const jump = (tool: ToolDef) => {
    window.clearTimeout(closeTimer.current);
    setClosing(false);
    onClose();
    onOpen(tool.id);
  };

  // Reset + focus the filter each time the menu opens; lock body scroll.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setHighlight(0);
    setClosing(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      // Return focus to the header Menu button.
      document.getElementById('kavach-menu-button')?.focus();
    };
  }, [open]);

  useEffect(() => setHighlight(0), [query]);

  // Keep the highlighted row visible while arrowing through results.
  useEffect(() => {
    if (!highlightedId) return;
    panelRef.current
      ?.querySelector(`[data-menu-tool="${highlightedId}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [highlightedId]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      requestClose();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length === 0) return;
      setHighlight((h) =>
        e.key === 'ArrowDown'
          ? (h + 1) % flat.length
          : (h - 1 + flat.length) % flat.length,
      );
      return;
    }
    if (e.key === 'Enter' && document.activeElement === inputRef.current) {
      const target = flat[highlight] ?? flat[0];
      if (target) {
        e.preventDefault();
        jump(target);
      }
      return;
    }
    if (e.key === 'Tab') {
      // Simple focus trap inside the panel.
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = panel.querySelectorAll<HTMLElement>(
        'input, button:not([disabled])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[70] ${closing ? 'kavach-menu-closing' : ''}`}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        aria-label="Close tool menu"
        onClick={requestClose}
        className="kavach-dialog-backdrop absolute inset-0 h-full w-full cursor-default bg-[#02040a]/72 backdrop-blur-md"
      />
      <div className="pointer-events-none absolute inset-0 flex items-stretch justify-center sm:items-start sm:px-5 sm:pt-[88px]">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`All ${TOOL_COUNT} tools`}
          id="kavach-tool-menu"
          className="kavach-dialog-panel glass-panel pointer-events-auto flex h-full w-full flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[calc(100dvh-112px)] sm:max-w-6xl sm:rounded-[26px]"
        >
          {/* Menu header: title, filter, close */}
          <div className="relative z-[1] border-b border-white/[0.08] px-5 pb-5 pt-5 sm:px-7 sm:pt-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="micro-label">Jump to a tool</p>
                <h2 className="font-display mt-2.5 text-[1.7rem] font-[580] leading-none tracking-[-0.01em] text-neutral-50 sm:text-4xl">
                  All {TOOL_COUNT} tools
                </h2>
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close menu"
                className="chip-premium grid h-11 w-11 shrink-0 place-items-center"
              >
                <ActionIcon name="x" className="h-5 w-5" />
              </button>
            </div>
            <div className="relative mt-5">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center justify-center"
              >
                <SearchIcon className="h-5 w-5 shrink-0 text-neutral-500" />
              </span>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tools — try “redact”, “merge”, “jpg”…"
                aria-label="Filter tools in menu"
                className="block h-[52px] w-full rounded-full border border-white/[0.13] bg-white/[0.055] pl-12 pr-12 text-base font-medium text-neutral-50 outline-none transition placeholder:text-neutral-500 focus:border-emerald-400/70 focus:bg-white/[0.075] focus:shadow-[0_0_0_4px_rgba(52,211,153,.12)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-neutral-400 transition hover:text-neutral-50"
                >
                  <ActionIcon name="x" className="h-4.5 w-4.5" />
                </button>
              )}
            </div>
            <p aria-live="polite" className="mt-3 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              {query.trim()
                ? `${flat.length} ${flat.length === 1 ? 'tool' : 'tools'} match`
                : 'Nine categories · pick one and go'}
            </p>
          </div>

          {/* Category columns */}
          <div className="relative z-[1] min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7">
            {grouped.length === 0 ? (
              <p className="glass-card rounded-3xl px-6 py-8 text-neutral-400">
                Nothing matches “{query.trim()}”. Try a shorter word —
                “pdf”, “image”, “sign”, “qr”.
              </p>
            ) : (
              <div className="grid gap-x-8 gap-y-9 md:grid-cols-2 lg:grid-cols-3">
                {grouped.map(({ cat, tools }) => (
                  <section key={cat.id} aria-label={cat.title}>
                    <h3 className="flex items-baseline gap-2.5 border-b border-white/[0.08] pb-3 font-mono text-[11px] font-extrabold uppercase tracking-[0.16em] text-neutral-400">
                      <span className="text-emerald-400">{cat.number}</span>
                      {cat.title}
                      <span className="ml-auto tabular-nums text-neutral-600">
                        {tools.length}
                      </span>
                    </h3>
                    <ul className="mt-2">
                      {tools.map((tool) => {
                        const isCurrent = tool.id === currentTool;
                        const isHighlighted = tool.id === highlightedId;
                        return (
                          <li key={tool.id}>
                            <button
                              type="button"
                              data-menu-tool={tool.id}
                              onClick={() => jump(tool)}
                              onMouseEnter={() =>
                                setHighlight(flat.indexOf(tool))
                              }
                              aria-current={isCurrent ? 'page' : undefined}
                              className={`group flex min-h-[52px] w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition ${
                                isHighlighted
                                  ? 'bg-white/[0.07]'
                                  : 'hover:bg-white/[0.05]'
                              } ${isCurrent ? 'bg-emerald-400/[0.08]' : ''}`}
                            >
                              <span
                                className="tool-icon-tile h-10 w-10 shrink-0 rounded-xl"
                                data-category={tool.category}
                                aria-hidden
                              >
                                <ToolIcon id={tool.id} className="h-5 w-5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-bold leading-snug text-neutral-50">
                                  {tool.name}
                                  {isCurrent && (
                                    <span className="ml-2 align-middle font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-300">
                                      Open now
                                    </span>
                                  )}
                                </span>
                                <span className="block truncate text-[13px] leading-snug text-neutral-400">
                                  {tool.blurb}
                                </span>
                              </span>
                              <ActionIcon
                                name="arrow-right"
                                className={`h-4 w-4 shrink-0 transition ${
                                  isHighlighted
                                    ? 'translate-x-0.5 text-emerald-300 opacity-100'
                                    : 'text-neutral-600 opacity-0 group-hover:opacity-100'
                                }`}
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-[1] hidden items-center justify-between border-t border-white/[0.08] px-7 py-3.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-600 sm:flex">
            <span>↑↓ move · Enter open · Esc close</span>
            <span>Kavach PDF</span>
          </div>
        </div>
      </div>
    </div>
  );
}
