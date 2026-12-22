import Tesseract from 'tesseract.js';

/**
 * OCR with Tesseract, bundled locally: worker, core and the English
 * traineddata all ship inside dist (public/tesseract/) — no CDN, no
 * upload. The SIMD core is tried first, the plain core is the fallback.
 */

export interface OcrWord {
  text: string;
  confidence: number;
  /** Pixel box in the OCR'd image. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrPageResult {
  text: string;
  words: OcrWord[];
  confidence: number;
}

type Worker = Awaited<ReturnType<typeof Tesseract.createWorker>>;

let workerPromise: Promise<Worker> | null = null;
let progressHandler: ((status: string, progress: number) => void) | null = null;

export function setOcrProgressHandler(
  handler: ((status: string, progress: number) => void) | null,
): void {
  progressHandler = handler;
}

function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/?$/, '/')}${path}`;
}

async function createLocalWorker(): Promise<Worker> {
  const common = {
    workerPath: asset('tesseract/worker.min.js'),
    langPath: asset('tesseract/lang'),
    gzip: true,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      progressHandler?.(m.status, m.progress);
    },
  };
  try {
    return await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
      ...common,
      corePath: asset('tesseract/tesseract-core-simd-lstm.wasm.js'),
    });
  } catch {
    return Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
      ...common,
      corePath: asset('tesseract/tesseract-core-lstm.wasm.js'),
    });
  }
}

export function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createLocalWorker().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export async function ocrImage(
  image: HTMLCanvasElement | Blob,
): Promise<OcrPageResult> {
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(image as never, {}, { blocks: true });
  const words: OcrWord[] = [];
  const blocks = (data as { blocks?: unknown[] }).blocks ?? [];
  for (const block of blocks as {
    paragraphs?: { lines?: { words?: { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }[] }[] }[];
  }[]) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const w of line.words ?? []) {
          if (w.text.trim()) {
            words.push({
              text: w.text,
              confidence: w.confidence,
              x0: w.bbox.x0,
              y0: w.bbox.y0,
              x1: w.bbox.x1,
              y1: w.bbox.y1,
            });
          }
        }
      }
    }
  }
  return { text: data.text, words, confidence: data.confidence };
}
