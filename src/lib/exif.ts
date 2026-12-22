/**
 * Photo metadata inspection + stripping, byte-level (no re-encode, so
 * image quality is untouched):
 *  - JPEG: drop APP1 (EXIF/XMP), APP13 (Photoshop/IPTC) and COM segments.
 *  - PNG: drop eXIf, tEXt, iTXt, zTXt, tIME chunks.
 *  - WebP: drop EXIF and XMP chunks, fix the RIFF size.
 */

export interface MetadataFinding {
  label: string;
  detail: string;
}

export interface StripResult {
  bytes: Uint8Array;
  format: 'jpeg' | 'png' | 'webp' | 'unknown';
  findings: MetadataFinding[];
  removedBytes: number;
}

const text = (b: Uint8Array, start: number, len: number) =>
  new TextDecoder('latin1').decode(b.subarray(start, start + len));

function inspectJpeg(b: Uint8Array): { findings: MetadataFinding[]; out: Uint8Array } {
  const findings: MetadataFinding[] = [];
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) break;
    const marker = b[i + 1];
    if (marker === 0xda) {
      // Start of scan: image data follows verbatim.
      keep.push(b.subarray(i));
      i = b.length;
      break;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    const seg = b.subarray(i, i + 2 + len);
    const payload = text(b, i + 4, Math.min(32, len - 2));
    const drop =
      marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (marker === 0xe1 && payload.startsWith('Exif')) {
      const hasGps = text(b, i, Math.min(seg.length, 4096)).includes('GPS');
      findings.push({
        label: 'EXIF camera data',
        detail: hasGps
          ? 'Camera settings and GPS location tags'
          : 'Camera make/model, settings and timestamps',
      });
    } else if (marker === 0xe1 && payload.includes('xmp')) {
      findings.push({ label: 'XMP data', detail: 'Editing history and descriptions' });
    } else if (marker === 0xed) {
      findings.push({ label: 'Photoshop/IPTC data', detail: 'Captions, credits and edit info' });
    } else if (marker === 0xfe) {
      findings.push({ label: 'Comment', detail: payload.trim().slice(0, 60) || 'Embedded comment' });
    }
    if (!drop) keep.push(seg);
    i += 2 + len;
  }
  if (i < b.length) keep.push(b.subarray(i));
  const total = keep.reduce((a, k) => a + k.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const k of keep) {
    out.set(k, pos);
    pos += k.length;
  }
  return { findings, out };
}

function inspectPng(b: Uint8Array): { findings: MetadataFinding[]; out: Uint8Array } {
  const findings: MetadataFinding[] = [];
  const dropTypes = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = new DataView(b.buffer, b.byteOffset + i).getUint32(0);
    const type = text(b, i + 4, 4);
    const chunk = b.subarray(i, i + 12 + len);
    if (dropTypes.has(type)) {
      findings.push({
        label:
          type === 'eXIf'
            ? 'EXIF camera data'
            : type === 'tIME'
              ? 'Modification time'
              : 'Text metadata',
        detail:
          type === 'eXIf'
            ? 'Camera settings, possibly location'
            : text(b, i + 8, Math.min(48, len)).replace(/[^\x20-\x7e]/g, ' ').trim() ||
              'Embedded text fields',
      });
    } else {
      keep.push(chunk);
    }
    i += 12 + len;
    if (type === 'IEND') break;
  }
  const total = keep.reduce((a, k) => a + k.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const k of keep) {
    out.set(k, pos);
    pos += k.length;
  }
  return { findings, out };
}

function inspectWebp(b: Uint8Array): { findings: MetadataFinding[]; out: Uint8Array } {
  const findings: MetadataFinding[] = [];
  const keep: Uint8Array[] = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const type = text(b, i, 4);
    const len = new DataView(b.buffer, b.byteOffset + i + 4).getUint32(0, true);
    const padded = len + (len % 2);
    const chunk = b.subarray(i, i + 8 + padded);
    if (type === 'EXIF' || type === 'XMP ') {
      findings.push({
        label: type === 'EXIF' ? 'EXIF camera data' : 'XMP data',
        detail: type === 'EXIF' ? 'Camera settings, possibly GPS location' : 'Editing history',
      });
    } else {
      keep.push(chunk);
    }
    i += 8 + padded;
  }
  const body = keep.reduce((a, k) => a + k.length, 0);
  const out = new Uint8Array(12 + body);
  out.set(b.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, 4 + body, true);
  let pos = 12;
  for (const k of keep) {
    out.set(k, pos);
    pos += k.length;
  }
  return { findings, out };
}

export function stripImageMetadata(bytes: Uint8Array): StripResult {
  let format: StripResult['format'] = 'unknown';
  let result: { findings: MetadataFinding[]; out: Uint8Array } | null = null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'jpeg';
    result = inspectJpeg(bytes);
  } else if (bytes[0] === 0x89 && text(bytes, 1, 3) === 'PNG') {
    format = 'png';
    result = inspectPng(bytes);
  } else if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 4) === 'WEBP') {
    format = 'webp';
    result = inspectWebp(bytes);
  }
  if (!result) {
    return { bytes, format, findings: [], removedBytes: 0 };
  }
  return {
    bytes: result.out,
    format,
    findings: result.findings,
    removedBytes: bytes.length - result.out.length,
  };
}
