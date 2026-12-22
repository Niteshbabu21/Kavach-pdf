import type { ReactNode } from 'react';
import type { ToolId } from '../lib/registry';

/** Simple hand-drawn line icons (24×24, currentColor) — no icon font, no CDN. */
const PATHS: Record<ToolId, ReactNode> = {
  redact: (
    <>
      <path d="M12 3l7 2.5v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10v-5L12 3z" />
      <path d="M8.5 12h7" />
    </>
  ),
  merge: (
    <>
      <rect x="3" y="3" width="12" height="12" rx="2" />
      <path d="M9 21h10a2 2 0 002-2V9" />
    </>
  ),
  split: (
    <>
      <rect x="3" y="4" width="8" height="16" rx="2" />
      <rect x="13" y="4" width="8" height="16" rx="2" />
    </>
  ),
  'compress-pdf': (
    <>
      <path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
    </>
  ),
  rotate: (
    <>
      <path d="M20 12a8 8 0 11-2.3-5.6" />
      <path d="M20 3v4h-4" />
    </>
  ),
  delete: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  reorder: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" strokeWidth="2.6" />
    </>
  ),
  'pdf-to-images': (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M3 17l5-4 4 3 3-2 6 4" />
    </>
  ),
  'images-to-pdf': (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5" />
      <circle cx="11" cy="13" r="1.4" />
      <path d="M8 19l3-3 2 2 2-1.5L17 19" />
    </>
  ),
  'page-numbers': (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5" />
      <path d="M10 17h4M12 14v6" />
    </>
  ),
  watermark: (
    <>
      <path d="M12 3c3 4 6 7.2 6 10.5A6 6 0 016 13.5C6 10.2 9 7 12 3z" />
    </>
  ),
  'extract-text': (
    <>
      <path d="M5 5h14M5 10h14M5 15h9" />
      <path d="M15 19l4-4M19 19l-4-4" opacity="0" />
      <path d="M14 21v-4h7" />
    </>
  ),
  'sign-pdf': (
    <>
      <path d="M4 20c3-1 4-6 6-9 1.2-1.8 2.5-1 2 1-.4 1.7-1 4 1 4 2.5 0 4-3 7-3" />
      <path d="M3 21h18" />
    </>
  ),
  'compress-image': (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M9 9l3 3-3 3M15 9l-3 3 3 3" />
    </>
  ),
  'resize-image': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9h5V4M20 15h-5v5" />
    </>
  ),
  'convert-image': (
    <>
      <path d="M4 8h13l-3-3M20 16H7l3 3" />
    </>
  ),
  'crop-image': (
    <>
      <path d="M6 2v14a2 2 0 002 2h14" />
      <path d="M18 22V8a2 2 0 00-2-2H2" />
    </>
  ),
  'qr-code': (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM21 14v.01M14 21v.01M18 18h3v3h-3z" />
    </>
  ),
  'password-generator': (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
      <circle cx="12" cy="15.5" r="1.4" />
    </>
  ),
  'word-counter': (
    <>
      <path d="M5 6V4h14v2M12 4v16M9 20h6" />
    </>
  ),
  workflow: (
    <>
      <circle cx="5" cy="6" r="2.5" />
      <circle cx="19" cy="6" r="2.5" />
      <circle cx="12" cy="18" r="2.5" />
      <path d="M7.5 6h9M6 8.5l4 7M18 8.5l-4 7" />
    </>
  ),
  duplicate: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
    </>
  ),
  'extract-pages': (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M12 12v6M9.5 15.5L12 18l2.5-2.5" />
    </>
  ),
  'insert-blank': (
    <>
      <rect x="6" y="3" width="12" height="18" rx="2" strokeDasharray="3 3" />
      <path d="M12 9v6M9 12h6" />
    </>
  ),
  'insert-pages': (
    <>
      <path d="M4 3h6v18H4zM14 3h6v18h-6z" opacity="0.45" />
      <path d="M12 8v8M8.5 12.5L12 16l3.5-3.5" />
    </>
  ),
  'replace-pages': (
    <>
      <path d="M4 7h13l-3-3M20 17H7l3 3" />
    </>
  ),
  reverse: (
    <>
      <path d="M7 4v13M4 14l3 3 3-3M17 20V7M14 10l3-3 3 3" />
    </>
  ),
  'office-to-pdf': (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M9.5 13l1.5 5 1.5-4 1.5 4 1.5-5" />
    </>
  ),
  'pdf-to-word': (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M9 12h6M9 16h6" />
    </>
  ),
  annotate: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
    </>
  ),
  metadata: (
    <>
      <path d="M4 5h16M4 12h16M4 19h10" />
      <circle cx="18" cy="19" r="2" />
    </>
  ),
  'protect-pdf': (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
      <path d="M12 14.5v2" />
    </>
  ),
  'unlock-pdf': (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 017.8-1.3" />
      <circle cx="12" cy="15.5" r="1.4" />
    </>
  ),
  'rotate-image': (
    <>
      <rect x="4" y="7" width="13" height="13" rx="2" />
      <path d="M17 7a5 5 0 00-5-4M12 1v4h4" transform="translate(2 1)" />
    </>
  ),

  summarizer: (<><path d="M5 4h14M5 9h14M5 14h8" /><path d="M16 17l1.2 3L20.5 21l-3.3 1L16 25" transform="translate(-1 -4)" /><path d="M15.5 15.5l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4z" /></>),
  translate: (<><path d="M4 5h9M8.5 3v2c0 4-2.5 7.5-5.5 9.5M5.5 8.5c1.8 3 4.8 5.3 8.5 6" /><path d="M12.5 21l4.5-10 4.5 10M14.2 17.5h5.6" /></>),
  ocr: (<><path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" /><path d="M7 9h10M7 13h7M4 12h16" /></>),
  'repair-pdf': (<><path d="M14.5 6.5a4 4 0 015.6-3.7l-3 3 1.4 2.8 3.4-.8a4 4 0 01-5.2 4.6L7 22.1a2 2 0 01-2.8-2.8l9.7-9.7a4 4 0 00.6-3.1z" transform="scale(.92) translate(1 1)" /></>),
  'pptx-to-pdf': (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v3M8 21h8M7 12l3.5-4 3 3L17 7.5" /></>),
  'xlsx-to-pdf': (<><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M4 15h16M10 3v18M16 3v18" /></>),
  'html-to-pdf': (<><path d="M8 6l-5 6 5 6M16 6l5 6-5 6" /></>),
  'pdf-to-pptx': (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v3M8 21h8" /><circle cx="16.5" cy="8.5" r="1.3" /></>),
  'pdf-to-excel': (<><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M4 15h16M12 3v18" /></>),
  'pdf-to-markdown': (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M6 15V9l3 3 3-3v6M16 9v6m0 0l-2-2m2 2l2-2" /></>),
  'exif-remover': (<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M3 17l5-4 4 3 3-2 6 4M5 3l14 18" /></>),
  'svg-convert': (<><path d="M12 3l8 5v8l-8 5-8-5V8l8-5z" /><circle cx="12" cy="12" r="2.5" /><path d="M12 3v6.5M20 8l-5.8 2.5M4 8l5.8 2.5" /></>),
  'csv-excel': (<><path d="M4 8h13l-3-3M20 16H7l3 3" /><path d="M7 12h.01M12 12h.01M17 12h.01" strokeWidth="2.6" /></>),
  'json-formatter': (<><path d="M9 4H7a2 2 0 00-2 2v4a2 2 0 01-2 2 2 2 0 012 2v4a2 2 0 002 2h2M15 4h2a2 2 0 012 2v4a2 2 0 002 2 2 2 0 00-2 2v4a2 2 0 01-2 2h-2" /></>),
  base64: (<><path d="M8 7l-4 5 4 5M16 7l4 5-4 5M13.5 4l-3 16" /></>),
  'hash-generator': (<><path d="M9 3L7 21M17 3l-2 18M4 8h17M3 16h17" /></>),
  'uuid-generator': (<><rect x="3" y="7" width="18" height="10" rx="2" /><path d="M7 11v2M11 11v2M15 11v2M18 12h.01" /></>),
  'unit-converter': (<><path d="M3 17L17 3l4 4L7 21H3v-4z" /><path d="M13 7l2 2M10 10l2 2M7 13l2 2" /></>),
};

export function ToolIcon({ id, className = 'h-5 w-5' }: { id: ToolId; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {PATHS[id]}
    </svg>
  );
}

export function StarIcon({ filled, className = 'h-4.5 w-4.5' }: { filled: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z" />
    </svg>
  );
}

export function SearchIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className={className}
      aria-hidden
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

/**
 * Shared UI action icons — one consistent set: 24×24, stroke 1.7,
 * rounded caps/joins, currentColor. Hand-drawn paths, no icon font/CDN,
 * no emoji. Legible at 18–24px on the dark theme.
 */
export type ActionIconName =
  | 'upload' | 'download' | 'trash' | 'check' | 'x' | 'plus' | 'minus'
  | 'arrow-left' | 'arrow-right' | 'arrow-up' | 'arrow-down'
  | 'lock' | 'unlock' | 'eye' | 'eye-off' | 'copy' | 'drag' | 'play'
  | 'shield' | 'search' | 'star' | 'file' | 'image' | 'refresh' | 'edit'
  | 'settings' | 'clock' | 'folder' | 'zap' | 'sparkles' | 'layers' | 'cpu'
  | 'menu';

const ACTION_PATHS: Record<ActionIconName, ReactNode> = {
  upload: (<><path d="M12 16V4m0 0l-4 4m4-4l4 4" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></>),
  download: (<><path d="M12 4v12m0 0l-4-4m4 4l4-4" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></>),
  trash: (<><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>),
  check: (<path d="M4.5 12.5l5 5L19.5 7" />),
  x: (<path d="M6 6l12 12M18 6L6 18" />),
  plus: (<path d="M12 5v14M5 12h14" />),
  minus: (<path d="M5 12h14" />),
  'arrow-left': (<path d="M20 12H5m0 0l6-6m-6 6l6 6" />),
  'arrow-right': (<path d="M4 12h15m0 0l-6-6m6 6l-6 6" />),
  'arrow-up': (<path d="M12 20V5m0 0l-6 6m6-6l6 6" />),
  'arrow-down': (<path d="M12 4v15m0 0l-6-6m6 6l6-6" />),
  lock: (<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /><circle cx="12" cy="15.5" r="1.3" /></>),
  unlock: (<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 017.8-1.3" /><circle cx="12" cy="15.5" r="1.3" /></>),
  eye: (<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>),
  'eye-off': (<><path d="M4 4l16 16" /><path d="M9.9 6.2A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17.6 17.6 0 01-3.3 3.7M6 8.2A16.9 16.9 0 002.5 12S6 18.5 12 18.5c1.5 0 2.9-.4 4.1-1" /></>),
  copy: (<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></>),
  drag: (<><path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" strokeWidth="2.6" /></>),
  play: (<path d="M7 4.5v15l13-7.5-13-7.5z" />),
  shield: (<><path d="M12 3l7 2.5v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10v-5L12 3z" /><path d="M9 11.5l2 2 4-4" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>),
  star: (<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z" />),
  file: (<><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></>),
  image: (<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M3 17l5-4 4 3 3-2 6 4" /></>),
  refresh: (<><path d="M20 12a8 8 0 11-2.3-5.6" /><path d="M20 3v4h-4" /></>),
  edit: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" /></>),
  settings: (<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  folder: (<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />),
  zap: (<path d="M13 2L4.5 13.5H11L9.5 22 19 10h-6.5L13 2z" />),
  sparkles: (<><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15zM5 16l.6 1.7L7.3 18.3l-1.7.6L5 20.6l-.6-1.7-1.7-.6 1.7-.6L5 16z" /></>),
  layers: (<><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5M3 17.5l9 5 9-5" opacity=".72" /></>),
  cpu: (<><rect x="7" y="7" width="10" height="10" rx="2" /><rect x="10.2" y="10.2" width="3.6" height="3.6" rx=".8" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></>),
  menu: (<><path d="M4 6.5h16M4 12h16M4 17.5h10" /></>),
};

export function ActionIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: ActionIconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {ACTION_PATHS[name]}
    </svg>
  );
}

export const ACTION_ICON_COUNT = Object.keys(ACTION_PATHS).length;
