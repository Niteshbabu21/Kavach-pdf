import JSZip from 'jszip';

/**
 * Spreadsheet read/write without a spreadsheet library.
 *
 * Kavach used SheetJS (`xlsx`) until v6.1. Both of its high-severity
 * advisories (prototype pollution, ReDoS) have no patched version in the
 * npm registry, so `npm audit` flagged every install. An .xlsx file is a
 * zip of XML, and JSZip is already a dependency, so the three tools that
 * need spreadsheets (PDF to Excel, Excel to PDF, CSV ↔ Excel) now use
 * this module instead: no extra dependency, nothing to audit, and the
 * lazy chunk stays small.
 *
 * Reading handles what Excel/LibreOffice/Google Sheets actually write:
 * shared strings (including rich-text runs), inline strings, numbers,
 * booleans, formula cached values, sparse cells, multiple sheets, and
 * date/percent number formats. Writing produces a standard workbook with
 * shared strings, column widths, a bold header row and frozen panes.
 */

export interface SheetData {
  name: string;
  rows: string[][];
}

/* ---------------- XML helpers ---------------- */

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, '&');
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? unescapeXml(m[1]) : undefined;
}

/** "BC12" -> zero-based column index 54. */
function columnIndex(ref: string): number {
  const letters = ref.match(/^[A-Z]+/)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/* ---------------- Writing .xlsx ---------------- */

export async function writeXlsx(
  sheets: SheetData[],
  options: { numericCells?: boolean } = {},
): Promise<Uint8Array> {
  const zip = new JSZip();
  const cleanSheets = (sheets.length ? sheets : [{ name: 'Sheet1', rows: [] }]).map(
    (s, i) => ({
      name: (s.name || `Sheet${i + 1}`).slice(0, 31).replace(/[[\]:*?/\\]/g, ' '),
      rows: s.rows,
    }),
  );

  // Shared strings table.
  const sharedIndex = new Map<string, number>();
  const shared: string[] = [];
  let stringCellCount = 0;
  const isNumeric = (v: string) =>
    options.numericCells === true &&
    v.trim() !== '' &&
    /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim());
  for (const sheet of cleanSheets) {
    for (const row of sheet.rows) {
      for (const cell of row) {
        const value = String(cell ?? '');
        if (value === '' || isNumeric(value)) continue;
        stringCellCount++;
        if (!sharedIndex.has(value)) {
          sharedIndex.set(value, shared.length);
          shared.push(value);
        }
      }
    }
  }

  const sheetXml = (sheet: SheetData): string => {
    const cols = Math.max(1, ...sheet.rows.map((r) => r.length));
    const widths = Array.from({ length: cols }, (_, i) =>
      Math.min(
        42,
        Math.max(10, ...sheet.rows.map((r) => String(r[i] ?? '').length + 2)),
      ),
    );
    const rowsXml = sheet.rows
      .map((row, r) => {
        const cells = row
          .map((cell, c) => {
            const value = String(cell ?? '');
            if (value === '') return '';
            const ref = `${columnLetters(c)}${r + 1}`;
            const style = r === 0 ? ' s="1"' : '';
            if (isNumeric(value)) {
              return `<c r="${ref}"${style}><v>${Number(value.trim())}</v></c>`;
            }
            return `<c r="${ref}"${style} t="s"><v>${sharedIndex.get(value)}</v></c>`;
          })
          .join('');
        return `<row r="${r + 1}">${cells}</row>`;
      })
      .join('');
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetViews><sheetView workbookViewId="0">` +
      `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
      `</sheetView></sheetViews>` +
      `<cols>${widths
        .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
        .join('')}</cols>` +
      `<sheetData>${rowsXml}</sheetData></worksheet>`
    );
  };

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      cleanSheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('') +
      `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
      cleanSheets
        .map(
          (s, i) =>
            `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join('') +
      `</sheets></workbook>`,
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      cleanSheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${cleanSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      `<Relationship Id="rId${cleanSheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
  );
  zip.file(
    'xl/sharedStrings.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${stringCellCount}" uniqueCount="${shared.length}">` +
      shared
        .map(
          (s) =>
            `<si><t${/^\s|\s$/.test(s) ? ' xml:space="preserve"' : ''}>${escapeXml(s)}</t></si>`,
        )
        .join('') +
      `</sst>`,
  );
  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>` +
      `<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill>` +
      `<fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border/></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
      `</styleSheet>`,
  );
  cleanSheets.forEach((sheet, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet));
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/* ---------------- Reading .xlsx ---------------- */

const DATE_FORMAT_IDS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36,
  45, 46, 47, 50, 57,
]);
const PERCENT_FORMAT_IDS = new Set([9, 10]);

function excelSerialToText(serial: number): string {
  // Excel's 1900 date system, including its fictional 29 Feb 1900 (serial 60).
  const days = serial >= 61 ? serial - 1 : serial;
  const ms = Date.UTC(1899, 11, 31) + days * 86_400_000;
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const fraction = serial - Math.floor(serial);
  if (fraction > 0.00001) {
    return `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  return date;
}

function formatNumber(value: number, formatCode: string | undefined, formatId: number): string {
  if (DATE_FORMAT_IDS.has(formatId) || (formatCode && /[ymdhs]/i.test(formatCode.replace(/"[^"]*"/g, '')) && !/[#0]/.test(formatCode))) {
    return excelSerialToText(value);
  }
  if (PERCENT_FORMAT_IDS.has(formatId) || formatCode?.includes('%')) {
    const pct = Math.round(value * 10000) / 100;
    return `${pct}%`;
  }
  // Plain number, without float noise (0.30000000000000004 -> 0.3).
  return String(Math.round(value * 1e10) / 1e10);
}

export async function readXlsx(data: ArrayBuffer | Uint8Array): Promise<SheetData[]> {
  const zip = await JSZip.loadAsync(data);
  const readText = async (path: string): Promise<string | null> => {
    const file = zip.file(path);
    return file ? file.async('string') : null;
  };

  const workbookXml = await readText('xl/workbook.xml');
  if (!workbookXml) throw new Error('Not a valid .xlsx file (no workbook found).');
  const relsXml = (await readText('xl/_rels/workbook.xml.rels')) ?? '';
  const relTargets = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id');
    const target = attr(m[0], 'Target');
    if (id && target) {
      relTargets.set(
        id,
        target.startsWith('/')
          ? target.slice(1)
          : target.startsWith('xl/')
            ? target
            : `xl/${target.replace(/^\.\//, '')}`,
      );
    }
  }

  // Shared strings: each <si> may hold several rich-text <t> runs.
  const shared: string[] = [];
  const sharedXml = await readText('xl/sharedStrings.xml');
  if (sharedXml) {
    for (const si of sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const parts = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) =>
        unescapeXml(t[1]),
      );
      shared.push(parts.join(''));
    }
  }

  // Number formats from styles: cell style index -> format id/code.
  const styleFormats: { id: number; code?: string }[] = [];
  const stylesXml = await readText('xl/styles.xml');
  if (stylesXml) {
    const custom = new Map<number, string>();
    for (const m of stylesXml.matchAll(/<numFmt\b[^>]*>/g)) {
      const id = Number(attr(m[0], 'numFmtId'));
      const code = attr(m[0], 'formatCode');
      if (id && code) custom.set(id, code);
    }
    const cellXfs = stylesXml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '';
    for (const m of cellXfs.matchAll(/<xf\b[^>]*>/g)) {
      const id = Number(attr(m[0], 'numFmtId') ?? 0);
      styleFormats.push({ id, code: custom.get(id) });
    }
  }

  const sheets: SheetData[] = [];
  for (const m of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], 'name') ?? `Sheet${sheets.length + 1}`;
    const relId = attr(m[0], 'r:id');
    const path =
      (relId && relTargets.get(relId)) ||
      `xl/worksheets/sheet${sheets.length + 1}.xml`;
    const xml = await readText(path);
    if (!xml) continue;

    const rows: string[][] = [];
    for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
      const rowXml = rowMatch[1] ?? '';
      const cells: string[] = [];
      for (const cellMatch of rowXml.matchAll(
        /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g,
      )) {
        const attrs = cellMatch[1] ?? cellMatch[3] ?? '';
        const inner = cellMatch[2] ?? '';
        const ref = attr(attrs, 'r');
        const col = ref ? columnIndex(ref) : cells.length;
        const type = attr(attrs, 't');
        const styleIdx = Number(attr(attrs, 's') ?? -1);
        const rawValue = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let value = '';
        if (type === 's' && rawValue !== undefined) {
          value = shared[Number(rawValue)] ?? '';
        } else if (type === 'inlineStr') {
          value = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
            .map((t) => unescapeXml(t[1]))
            .join('');
        } else if (type === 'str' || type === 'e') {
          value = rawValue !== undefined ? unescapeXml(rawValue) : '';
        } else if (type === 'b') {
          value = rawValue === '1' ? 'TRUE' : 'FALSE';
        } else if (rawValue !== undefined && rawValue !== '') {
          const num = Number(rawValue);
          if (Number.isFinite(num)) {
            const fmt = styleFormats[styleIdx];
            value = formatNumber(num, fmt?.code, fmt?.id ?? 0);
          } else {
            value = unescapeXml(rawValue);
          }
        }
        while (cells.length < col) cells.push('');
        cells[col] = value;
      }
      rows.push(cells);
    }
    // Trim fully-empty trailing rows, as spreadsheet apps display them,
    // and pad every row to the sheet width so consumers see a rectangle.
    while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop();
    const width = Math.max(0, ...rows.map((r) => r.length));
    for (const row of rows) while (row.length < width) row.push('');
    sheets.push({ name, rows });
  }
  if (sheets.length === 0) throw new Error('No sheets found in that spreadsheet.');
  return sheets;
}

/* ---------------- CSV ---------------- */

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  // Delimiter detection from the first line (comma, semicolon or tab).
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const counts = [',', ';', '\t'].map(
    (d) => firstLine.split(d).length - 1,
  );
  const delimiter = [',', ';', '\t'][counts.indexOf(Math.max(...counts))] ?? ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop();
  return rows;
}

export function rowsToCsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell ?? '');
          return /[",\n\r]/.test(value)
            ? `"${value.replace(/"/g, '""')}"`
            : value;
        })
        .join(','),
    )
    .join('\n');
}
