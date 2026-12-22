// Automation workflows: chain PDF steps and run them in one click.
// Steps execute sequentially on the real file bytes. Workflows (names +
// step settings only, never file contents or passwords) are saved in
// localStorage. Browser-only steps (redact, compress) are dynamically
// imported so this module stays loadable in Node for engine tests.
import {
  addPageNumbers,
  addWatermark,
  cleanMetadata,
  deletePages,
  extractPages,
  mergePdfs,
  reversePages,
  rotatePages,
  writeMetadata,
} from './ops.ts';

export type StepKind =
  | 'merge'
  | 'rotate'
  | 'delete-pages'
  | 'extract-pages'
  | 'reverse'
  | 'watermark'
  | 'page-numbers'
  | 'compress'
  | 'redact'
  | 'metadata-clean'
  | 'metadata-set'
  | 'protect';

export interface WorkflowStep {
  kind: StepKind;
  /** Step settings. Passwords are NEVER stored here — asked at run time. */
  params: Record<string, string>;
}

export interface Workflow {
  id: string;
  name: string;
  steps: WorkflowStep[];
  preset?: boolean;
}

export const STEP_DEFS: {
  kind: StepKind;
  label: string;
  description: string;
  params: { key: string; label: string; placeholder: string; defaultValue: string }[];
}[] = [
  { kind: 'merge', label: 'Merge PDFs', description: 'Combine all dropped PDFs into one', params: [] },
  {
    kind: 'rotate', label: 'Rotate pages', description: 'Rotate every page',
    params: [{ key: 'angle', label: 'Angle (90 / 180 / 270)', placeholder: '90', defaultValue: '90' }],
  },
  {
    kind: 'delete-pages', label: 'Delete pages', description: 'Remove pages, e.g. 1, 3-5',
    params: [{ key: 'pages', label: 'Pages to delete (1-based)', placeholder: '1, 3-5', defaultValue: '' }],
  },
  {
    kind: 'extract-pages', label: 'Extract pages', description: 'Keep only these pages, e.g. 1-3, 5',
    params: [{ key: 'pages', label: 'Pages to keep (1-based)', placeholder: '1-3, 5', defaultValue: '' }],
  },
  { kind: 'reverse', label: 'Reverse page order', description: 'Last page becomes first', params: [] },
  {
    kind: 'watermark', label: 'Add watermark', description: 'Diagonal text on every page',
    params: [{ key: 'text', label: 'Watermark text', placeholder: 'CONFIDENTIAL', defaultValue: 'CONFIDENTIAL' }],
  },
  { kind: 'page-numbers', label: 'Add page numbers', description: 'Bottom centre, 1, 2, 3…', params: [] },
  { kind: 'compress', label: 'Compress', description: 'Re-encode pages smaller (text becomes image)', params: [] },
  { kind: 'redact', label: 'Redact sensitive info', description: 'Hide Aadhaar, card, PAN, mobile, email, IFSC', params: [] },
  { kind: 'metadata-clean', label: 'Clean metadata', description: 'Strip title/author and identifying info', params: [] },
  {
    kind: 'metadata-set', label: 'Set metadata', description: 'Set title and author',
    params: [
      { key: 'title', label: 'Title', placeholder: 'My document', defaultValue: '' },
      { key: 'author', label: 'Author', placeholder: 'Your name', defaultValue: '' },
    ],
  },
  { kind: 'protect', label: 'Protect with password', description: 'AES-256 encryption; password asked when you run it', params: [] },
];

export function stepLabel(kind: StepKind): string {
  return STEP_DEFS.find((s) => s.kind === kind)?.label ?? kind;
}

export const PRESET_WORKFLOWS: Workflow[] = [
  {
    id: 'preset-share-safely',
    name: 'Share safely',
    preset: true,
    steps: [
      { kind: 'redact', params: {} },
      { kind: 'metadata-clean', params: {} },
      { kind: 'compress', params: {} },
    ],
  },
  {
    id: 'preset-assignment',
    name: 'Assignment submit',
    preset: true,
    steps: [
      { kind: 'merge', params: {} },
      { kind: 'page-numbers', params: {} },
      { kind: 'compress', params: {} },
    ],
  },
  {
    id: 'preset-lock-and-send',
    name: 'Lock & send',
    preset: true,
    steps: [
      { kind: 'metadata-clean', params: {} },
      { kind: 'protect', params: {} },
    ],
  },
];

/** Parse "1, 3-5, 8" (1-based) into sorted 0-based indices. */
export function parsePageSpec(spec: string, pageCount: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      for (let p = Math.min(a, b); p <= Math.max(a, b); p++) {
        if (p >= 1 && p <= pageCount) out.add(p - 1);
      }
    } else if (/^\d+$/.test(trimmed)) {
      const p = Number(trimmed);
      if (p >= 1 && p <= pageCount) out.add(p - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

async function pageCountOf(bytes: Uint8Array): Promise<number> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
  return doc.getPageCount();
}

export interface RunOptions {
  /** Password for protect steps, asked at run time, never saved. */
  password?: string;
  onProgress?: (stepIndex: number, label: string) => void;
}

/**
 * Run a workflow. Input is one or more PDFs. Steps before a merge step
 * apply to each file; merge collapses them into one; later steps apply
 * to the merged document. Returns one PDF, or several if never merged.
 */
export async function runWorkflow(
  workflow: Workflow,
  inputs: Uint8Array[],
  options: RunOptions = {},
): Promise<Uint8Array[]> {
  if (inputs.length === 0) throw new Error('Drop at least one PDF first.');
  let docs: Uint8Array[] = inputs.map((b) => b.slice());

  const applyToEach = async (fn: (bytes: Uint8Array) => Promise<Uint8Array>) => {
    const next: Uint8Array[] = [];
    for (const doc of docs) next.push(await fn(doc));
    docs = next;
  };

  for (let i = 0; i < workflow.steps.length; i++) {
    const step = workflow.steps[i];
    options.onProgress?.(i, stepLabel(step.kind));
    switch (step.kind) {
      case 'merge':
        if (docs.length > 1) docs = [await mergePdfs(docs)];
        break;
      case 'rotate': {
        const angle = [90, 180, 270].includes(Number(step.params.angle))
          ? (Number(step.params.angle) as 90 | 180 | 270)
          : 90;
        await applyToEach((b) => rotatePages(b, [], angle));
        break;
      }
      case 'delete-pages':
        await applyToEach(async (b) => {
          const pages = parsePageSpec(step.params.pages ?? '', await pageCountOf(b));
          if (pages.length === 0) throw new Error('Delete step: no valid pages given.');
          return deletePages(b, pages);
        });
        break;
      case 'extract-pages':
        await applyToEach(async (b) => {
          const pages = parsePageSpec(step.params.pages ?? '', await pageCountOf(b));
          if (pages.length === 0) throw new Error('Extract step: no valid pages given.');
          return extractPages(b, pages);
        });
        break;
      case 'reverse':
        await applyToEach((b) => reversePages(b));
        break;
      case 'watermark':
        await applyToEach((b) =>
          addWatermark(b, { text: step.params.text || 'CONFIDENTIAL' }),
        );
        break;
      case 'page-numbers':
        await applyToEach((b) => addPageNumbers(b));
        break;
      case 'metadata-clean':
        await applyToEach((b) => cleanMetadata(b));
        break;
      case 'metadata-set':
        await applyToEach((b) =>
          writeMetadata(b, {
            title: step.params.title ?? '',
            author: step.params.author ?? '',
          }),
        );
        break;
      case 'compress': {
        const { compressPdfBytes } = await import('./browserOps.ts');
        await applyToEach((b) => compressPdfBytes(b));
        break;
      }
      case 'redact': {
        const { redactPdfBytes } = await import('./browserOps.ts');
        await applyToEach(async (b) => (await redactPdfBytes(b)).bytes);
        break;
      }
      case 'protect': {
        if (!options.password) {
          throw new Error('This workflow protects the PDF — enter a password to run it.');
        }
        const { protectPdf } = await import('./security.ts');
        const password = options.password;
        await applyToEach((b) => protectPdf(b, password));
        break;
      }
    }
  }
  return docs;
}

// ---------------------------------------------------------------------------
// Persistence (names + step settings only — never files or passwords)
// ---------------------------------------------------------------------------

const WORKFLOWS_KEY = 'kavach:workflows';

export function loadWorkflows(): Workflow[] {
  try {
    const raw = localStorage.getItem(WORKFLOWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Workflow[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (w) => w && typeof w.name === 'string' && Array.isArray(w.steps),
    );
  } catch {
    return [];
  }
}

export function saveWorkflows(workflows: Workflow[]): void {
  try {
    localStorage.setItem(
      WORKFLOWS_KEY,
      JSON.stringify(workflows.filter((w) => !w.preset)),
    );
  } catch {
    // Storage blocked — workflows simply won't persist.
  }
}
