// Pure text-layout logic for redaction: turns pdf.js text items into a
// joined page text plus a glyph-accurate map back to boxes on the page.
//
// Two bugs this exists to fix (found by testing v5 on real documents):
//  1. Joining every pdf.js item with a space breaks numbers that the PDF
//     stores as separate fragments ("98" "765" "43" "210" became
//     "98 765 43 210", which no detector matches). Items are now grouped
//     into lines and joined by the actual gap between them: fragments
//     that touch join with no space, real word gaps get one space.
//  2. Mapping a detection back to a box by assuming every character is
//     the same width shifts the box off the number in proportional
//     fonts, so the mask landed on neighbouring text and left digits
//     visible. Character positions now use real font metrics
//     (Helvetica/Arial and Times AFM widths; digits are tabular in
//     nearly every text font), normalised to each item's true width.
// Page rotation is handled by converting item transforms through the
// viewport transform, so boxes land on the rendered page at any rotation.

export interface RawTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
  hasEOL?: boolean;
}

export interface ViewportLike {
  width: number;
  height: number;
  transform: number[];
}

export interface TextItemBox {
  str: string;
  /** Axis-aligned box in PDF points, origin at top-left of the page. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Character span of this item inside the joined page text. */
  start: number;
  end: number;
  /** Baseline origin in viewport coordinates. */
  originX: number;
  originY: number;
  /** Unit vector along the text direction. */
  dirX: number;
  dirY: number;
  /** Unit vector pointing from baseline to cap height. */
  upX: number;
  upY: number;
  /** Run length in points (along dir). */
  runWidth: number;
  /** Font size in points. */
  fontHeight: number;
  /** Cumulative character-width fractions, length str.length + 1. */
  charFractions: number[];
}

export interface PageText {
  pageNumber: number;
  width: number;
  height: number;
  text: string;
  items: TextItemBox[];
}

// Helvetica/Arial AFM widths for ASCII 32..126 (units per 1000 em).
const HELVETICA_WIDTHS =
  '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584'
    .split(',')
    .map(Number);
// Times AFM widths for ASCII 32..126.
const TIMES_WIDTHS =
  '250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541'
    .split(',')
    .map(Number);

function charWeight(ch: string, fontName: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (/courier|mono/i.test(fontName)) return 600;
  if (code >= 32 && code <= 126) {
    return /times|serif|georgia|garamond|book/i.test(fontName)
      ? TIMES_WIDTHS[code - 32]
      : HELVETICA_WIDTHS[code - 32];
  }
  if (/\d/.test(ch)) return 556;
  if (/\s/.test(ch)) return 278;
  if (code >= 0x1100) return 1000; // CJK and other wide scripts
  if (/[A-Z]/.test(ch)) return 667;
  return 500;
}

function charFractions(str: string, fontName: string): number[] {
  // Index by UTF-16 code unit so fractions line up with regex offsets.
  const weights = Array.from({ length: str.length }, (_, i) =>
    charWeight(str[i], fontName),
  );
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const fractions = [0];
  let acc = 0;
  for (const w of weights) {
    acc += w;
    fractions.push(acc / total);
  }
  return fractions;
}

/** Multiply two PDF transform matrices [a,b,c,d,e,f]: returns m1 ∘ m2. */
function multiply(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

interface PlacedItem extends Omit<TextItemBox, 'start' | 'end'> {
  hasEOL: boolean;
}

function placeItem(raw: RawTextItem, viewport: ViewportLike): PlacedItem {
  const t = multiply(viewport.transform, raw.transform);
  const dirLen = Math.hypot(t[0], t[1]) || 1;
  const upLen = Math.hypot(t[2], t[3]) || 1;
  const dirX = t[0] / dirLen;
  const dirY = t[1] / dirLen;
  const upX = t[2] / upLen;
  const upY = t[3] / upLen;
  const fontHeight = raw.height || upLen || 10;
  const runWidth = raw.width || 0;
  const originX = t[4];
  const originY = t[5];

  // Axis-aligned box around the run (ascent 0.92em, descent 0.28em).
  const corners = [0, 1].flatMap((u) =>
    [-0.28, 0.92].map((v) => ({
      x: originX + dirX * u * runWidth + upX * v * fontHeight,
      y: originY + dirY * u * runWidth + upY * v * fontHeight,
    })),
  );
  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxY = Math.max(...corners.map((c) => c.y));

  return {
    str: raw.str,
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    originX,
    originY,
    dirX,
    dirY,
    upX,
    upY,
    runWidth,
    fontHeight,
    charFractions: charFractions(raw.str, raw.fontName ?? ''),
    hasEOL: !!raw.hasEOL,
  };
}

/**
 * Build the joined page text and item map from raw pdf.js text items.
 * Items are grouped into lines (same direction, same baseline), lines
 * ordered top-to-bottom, items left-to-right along the text direction.
 * Fragments that touch are joined with no space; a real word gap gets
 * exactly one space; lines are separated by a newline.
 */
export function buildPageText(
  rawItems: RawTextItem[],
  viewport: ViewportLike,
  pageNumber: number,
): PageText {
  const placed = rawItems
    .filter((raw) => raw.str.length > 0 && raw.str.trim().length > 0)
    .map((raw) => placeItem(raw, viewport));

  // Group into lines.
  const lines: PlacedItem[][] = [];
  for (const item of placed) {
    const perp = item.originX * item.upX + item.originY * item.upY;
    const line = lines.find((candidate) => {
      const first = candidate[0];
      const sameDirection =
        first.dirX * item.dirX + first.dirY * item.dirY > 0.98;
      const firstPerp = first.originX * first.upX + first.originY * first.upY;
      const tolerance = Math.max(2, Math.min(first.fontHeight, item.fontHeight) * 0.55);
      return sameDirection && Math.abs(perp - firstPerp) <= tolerance;
    });
    if (line) line.push(item);
    else lines.push([item]);
  }

  for (const line of lines) {
    line.sort(
      (a, b) =>
        a.originX * a.dirX + a.originY * a.dirY -
        (b.originX * b.dirX + b.originY * b.dirY),
    );
  }
  lines.sort((a, b) => {
    const ay = Math.min(...a.map((i) => i.y));
    const by = Math.min(...b.map((i) => i.y));
    if (Math.abs(ay - by) > 2) return ay - by;
    return Math.min(...a.map((i) => i.x)) - Math.min(...b.map((i) => i.x));
  });

  const items: TextItemBox[] = [];
  let text = '';
  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) text += '\n';
    line.forEach((item, itemIndex) => {
      if (itemIndex > 0) {
        const prev = line[itemIndex - 1];
        const prevEnd =
          prev.originX * prev.dirX + prev.originY * prev.dirY + prev.runWidth;
        const nextStart = item.originX * item.dirX + item.originY * item.dirY;
        const gap = nextStart - prevEnd;
        const wordGap = Math.max(prev.fontHeight, item.fontHeight) * 0.14;
        const alreadySpaced = /\s$/.test(prev.str) || /^\s/.test(item.str);
        if (!alreadySpaced && (gap > wordGap || gap < -wordGap * 2)) {
          text += ' ';
        }
      }
      const { hasEOL: _hasEOL, ...rest } = item;
      const start = text.length;
      text += item.str;
      items.push({ ...rest, start, end: text.length });
    });
  });

  return {
    pageNumber,
    width: viewport.width,
    height: viewport.height,
    text,
    items,
  };
}

/**
 * Map a character span in the joined page text to a bounding box that
 * tightly covers the actual glyphs, using per-character font metrics
 * for the partial first/last runs.
 */
export function spanToBox(
  page: PageText,
  start: number,
  end: number,
): { x: number; y: number; width: number; height: number } | null {
  const touched = page.items.filter((it) => it.start < end && start < it.end);
  if (touched.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const it of touched) {
    const localStart = Math.max(0, start - it.start);
    const localEnd = Math.min(it.str.length, end - it.start);
    const t0 = it.charFractions[localStart] ?? 0;
    const t1 = it.charFractions[localEnd] ?? 1;
    for (const u of [t0, t1]) {
      for (const v of [-0.28, 0.92]) {
        const x =
          it.originX + it.dirX * u * it.runWidth + it.upX * v * it.fontHeight;
        const y =
          it.originY + it.dirY * u * it.runWidth + it.upY * v * it.fontHeight;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }

  const pad = 1.5;
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  return {
    x,
    y,
    width: Math.min(page.width, maxX + pad) - x,
    height: Math.min(page.height, maxY + pad) - y,
  };
}
