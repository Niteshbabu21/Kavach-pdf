import type { PageText } from './textLayout';

/**
 * Structure-aware PDF → Markdown.
 * Lines come from the layout engine (already grouped and ordered).
 * Heading level is inferred from font height relative to the body size,
 * bullet/numbered lines become lists, and lines whose items sit in
 * consistent columns become table rows.
 */

interface Line {
  text: string;
  height: number;
  cells: string[];
  y: number;
}

function pageLines(page: PageText): Line[] {
  const lines: Line[] = [];
  for (const item of page.items) {
    const text = item.str.trim();
    if (!text) continue;
    const existing = lines.find(
      (l) => Math.abs(l.y - item.y) < Math.max(2, item.height * 0.45),
    );
    if (existing) {
      existing.cells.push(text);
      existing.height = Math.max(existing.height, item.height);
    } else {
      lines.push({ text: '', height: item.height, cells: [text], y: item.y });
    }
  }
  lines.sort((a, b) => a.y - b.y);
  for (const l of lines) l.text = l.cells.join(' ').replace(/\s+/g, ' ').trim();
  return lines;
}

export function pagesToMarkdown(pages: PageText[], title?: string): string {
  const allLines = pages.map(pageLines);
  const heights = allLines.flat().map((l) => l.height).sort((a, b) => a - b);
  const body = heights.length ? heights[Math.floor(heights.length / 2)] : 11;

  const out: string[] = [];
  if (title) out.push(`# ${title}`, '');

  allLines.forEach((lines, pageIndex) => {
    if (pageIndex > 0) out.push('', '---', '');
    let tableBuffer: string[][] = [];
    const flushTable = () => {
      if (tableBuffer.length >= 2) {
        const cols = Math.max(...tableBuffer.map((r) => r.length));
        const pad = (r: string[]) =>
          `| ${[...r, ...Array(cols - r.length).fill('')].join(' | ')} |`;
        out.push(pad(tableBuffer[0]));
        out.push(`| ${Array(cols).fill('---').join(' | ')} |`);
        for (const row of tableBuffer.slice(1)) out.push(pad(row));
        out.push('');
      } else {
        for (const row of tableBuffer) out.push(row.join(' '), '');
      }
      tableBuffer = [];
    };

    for (const line of lines) {
      const ratio = body > 0 ? line.height / body : 1;
      const bullet = line.text.match(/^[•·▪◦*-]\s+(.*)$/);
      const numbered = line.text.match(/^(\d{1,3})[.)]\s+(.*)$/);
      const isTableRow =
        line.cells.length >= 3 && ratio < 1.25 && !bullet && !numbered;

      if (isTableRow) {
        tableBuffer.push(line.cells.map((c) => c.replace(/\|/g, '\\|')));
        continue;
      }
      flushTable();

      if (ratio >= 1.7) out.push(`## ${line.text}`, '');
      else if (ratio >= 1.35) out.push(`### ${line.text}`, '');
      else if (ratio >= 1.15 && line.text.length < 90) out.push(`#### ${line.text}`, '');
      else if (bullet) out.push(`- ${bullet[1]}`);
      else if (numbered) out.push(`${numbered[1]}. ${numbered[2]}`);
      else out.push(line.text, '');
    }
    flushTable();
  });

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .concat('\n');
}
