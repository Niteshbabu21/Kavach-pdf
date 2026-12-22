import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { PageText } from './textLayout';
import { parseCsv, readXlsx, rowsToCsv, writeXlsx } from './spreadsheet';
import type { SheetData } from './spreadsheet';

/**
 * Conversion helpers for the newer tools. Heavy libraries (pptxgenjs,
 * html2canvas) are loaded on demand so the home page stays light.
 * Spreadsheets use ./spreadsheet (JSZip-based, no extra dependency).
 * Everything runs in the browser; nothing is uploaded.
 */

/* ---------------- PDF → Excel rows ---------------- */

/** Group a page's text items into rows of cells by position. */
export function pageToRows(page: PageText): string[][] {
  const rows: { y: number; cells: { x: number; text: string }[] }[] = [];
  for (const item of page.items) {
    const text = item.str.trim();
    if (!text) continue;
    const row = rows.find(
      (r) => Math.abs(r.y - item.y) < Math.max(2, item.height * 0.45),
    );
    if (row) row.cells.push({ x: item.x, text });
    else rows.push({ y: item.y, cells: [{ x: item.x, text }] });
  }
  rows.sort((a, b) => a.y - b.y);
  return rows.map((r) =>
    r.cells
      .sort((a, b) => a.x - b.x)
      .map((c) => {
        const num = Number(c.text.replace(/,/g, ''));
        return c.text;
        void num;
      }),
  );
}

export async function rowsToXlsx(
  sheets: { name: string; rows: string[][] }[],
): Promise<Blob> {
  const out = await writeXlsx(sheets);
  return new Blob([out.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/* ---------------- Excel / CSV ---------------- */

export type { SheetData };

function isCsvFile(file: File): boolean {
  return (
    file.name.toLowerCase().endsWith('.csv') ||
    file.type === 'text/csv' ||
    file.type === 'text/plain'
  );
}

export async function readSpreadsheet(file: File): Promise<SheetData[]> {
  if (isCsvFile(file)) {
    return [
      {
        name: file.name.replace(/\.csv$/i, '') || 'Sheet1',
        rows: parseCsv(await file.text()),
      },
    ];
  }
  return readXlsx(await file.arrayBuffer());
}

export async function spreadsheetToCsv(file: File): Promise<string> {
  const sheets = await readSpreadsheet(file);
  return rowsToCsv(sheets[0]?.rows ?? []);
}

export async function csvToXlsx(file: File): Promise<Blob> {
  const rows = parseCsv(await file.text());
  const out = await writeXlsx(
    [{ name: file.name.replace(/\.csv$/i, '') || 'Sheet1', rows }],
    { numericCells: true },
  );
  return new Blob([out.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** Render sheets as formatted tables in a PDF (header row, pagination). */
export async function sheetsToPdf(sheets: SheetData[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 841.89; // A4 landscape
  const pageH = 595.28;
  const margin = 36;
  const usable = pageW - margin * 2;
  const rowH = 17;
  const fontSize = 8.5;

  const clean = (s: string) => s.replace(/[^\x20-\x7e]/g, '?');

  for (const sheet of sheets) {
    const rows = sheet.rows.filter((r) => r.some((c) => String(c).trim() !== ''));
    if (rows.length === 0) continue;
    const cols = Math.max(...rows.map((r) => r.length));
    const widths: number[] = [];
    for (let c = 0; c < cols; c++) {
      const longest = Math.max(
        6,
        ...rows.slice(0, 200).map((r) => String(r[c] ?? '').length),
      );
      widths.push(Math.min(220, Math.max(52, longest * 5.2)));
    }
    const scale = usable / widths.reduce((a, b) => a + b, 0);
    const colW = widths.map((w) => w * Math.min(1, scale));

    let page = doc.addPage([pageW, pageH]);
    let y = pageH - margin;
    const title = sheets.length > 1 ? sheet.name : '';
    if (title) {
      page.drawText(clean(title), { x: margin, y: y - 12, size: 13, font: bold });
      y -= 30;
    }
    const drawRow = (row: string[], header: boolean) => {
      let x = margin;
      if (header) {
        page.drawRectangle({
          x: margin,
          y: y - rowH,
          width: colW.reduce((a, b) => a + b, 0),
          height: rowH,
          color: rgb(0.06, 0.35, 0.25),
        });
      }
      row.forEach((cell, c) => {
        const f = header ? bold : font;
        let value = clean(String(cell ?? ''));
        while (value.length > 1 && f.widthOfTextAtSize(value, fontSize) > colW[c] - 8) {
          value = value.slice(0, -2);
        }
        page.drawText(value, {
          x: x + 4,
          y: y - rowH + 5,
          size: fontSize,
          font: f,
          color: header ? rgb(1, 1, 1) : rgb(0.1, 0.1, 0.1),
        });
        x += colW[c];
      });
      page.drawLine({
        start: { x: margin, y: y - rowH },
        end: { x: margin + colW.reduce((a, b) => a + b, 0), y: y - rowH },
        thickness: 0.4,
        color: rgb(0.82, 0.82, 0.82),
      });
      y -= rowH;
    };

    drawRow(rows[0], true);
    for (const row of rows.slice(1)) {
      if (y - rowH < margin) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - margin;
        drawRow(rows[0], true);
      }
      drawRow(row, false);
    }
  }
  if (doc.getPageCount() === 0) doc.addPage([pageW, pageH]);
  return doc.save();
}

/* ---------------- PowerPoint ---------------- */

export interface SlideData {
  texts: string[];
  images: { bytes: Uint8Array; type: 'jpg' | 'png' }[];
}

/** Parse a .pptx: slide text runs and embedded images, in slide order. */
export async function parsePptx(file: File): Promise<SlideData[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort(
      (a, b) =>
        Number(a.match(/slide(\d+)/)![1]) - Number(b.match(/slide(\d+)/)![1]),
    );
  const slides: SlideData[] = [];
  for (const name of slideNames) {
    const xml = await zip.file(name)!.async('string');
    const texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)]
      .map((m) =>
        m[1]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .trim(),
      )
      .filter(Boolean);
    const images: SlideData['images'] = [];
    const relsName = name.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
    const relsFile = zip.file(relsName);
    if (relsFile) {
      const rels = await relsFile.async('string');
      for (const m of rels.matchAll(/Target="([^"]*media\/[^"]+)"/g)) {
        const target = m[1].replace(/^\.\.\//, 'ppt/');
        const media = zip.file(target);
        if (!media) continue;
        const ext = target.split('.').pop()?.toLowerCase();
        if (ext === 'jpg' || ext === 'jpeg' || ext === 'png') {
          images.push({
            bytes: await media.async('uint8array'),
            type: ext === 'png' ? 'png' : 'jpg',
          });
        }
      }
    }
    slides.push({ texts, images });
  }
  return slides;
}

/** Render parsed slides to PDF pages. Layout is approximated. */
export async function slidesToPdf(slides: SlideData[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 960;
  const H = 540;
  const clean = (s: string) => s.replace(/[^\x20-\x7e]/g, '?');
  const wrap = (text: string, f: typeof font, size: number, max: number) => {
    const words = clean(text).split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > max && line) {
        lines.push(line);
        line = w;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  for (const slide of slides) {
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
    let y = H - 64;
    slide.texts.forEach((text, idx) => {
      const isTitle = idx === 0;
      const size = isTitle ? 30 : 17;
      const f = isTitle ? bold : font;
      for (const line of wrap(text, f, size, W - 128)) {
        if (y < 60) break;
        page.drawText(line, {
          x: 64,
          y,
          size,
          font: f,
          color: isTitle ? rgb(0.05, 0.3, 0.22) : rgb(0.15, 0.15, 0.15),
        });
        y -= size * 1.35;
      }
      y -= isTitle ? 14 : 6;
    });
    let imgX = 64;
    for (const img of slide.images.slice(0, 3)) {
      try {
        const embedded =
          img.type === 'png'
            ? await doc.embedPng(img.bytes)
            : await doc.embedJpg(img.bytes);
        const maxW = (W - 160) / Math.min(3, slide.images.length);
        const maxH = Math.max(60, y - 48);
        const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
        page.drawImage(embedded, {
          x: imgX,
          y: Math.max(40, y - embedded.height * scale),
          width: embedded.width * scale,
          height: embedded.height * scale,
        });
        imgX += embedded.width * scale + 16;
      } catch {
        /* skip unreadable image */
      }
    }
  }
  if (doc.getPageCount() === 0) doc.addPage([W, H]);
  return doc.save();
}

/* ---------------- PDF → PowerPoint ---------------- */

export async function pagesToPptx(
  pages: { imageDataUrl: string; width: number; height: number; text: string }[],
): Promise<Blob> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'kavach', width: 13.33, height: 7.5 });
  pptx.layout = 'kavach';
  for (const p of pages) {
    const slide = pptx.addSlide();
    const ratio = p.width / p.height;
    const slideRatio = 13.33 / 7.5;
    let w = 13.33;
    let h = 7.5;
    if (ratio > slideRatio) h = 13.33 / ratio;
    else w = 7.5 * ratio;
    slide.addImage({
      data: p.imageDataUrl,
      x: (13.33 - w) / 2,
      y: (7.5 - h) / 2,
      w,
      h,
    });
    if (p.text.trim()) slide.addNotes(p.text.trim());
  }
  return (await pptx.write({ outputType: 'blob' })) as Blob;
}
