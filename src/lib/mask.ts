// Masking for redaction export. The default style is blur, done in a way
// that actually destroys the information: the region is first pixelated
// into a handful of large averaged blocks (the digit shapes are gone at
// this point — each block is one flat colour averaged over many glyphs),
// then box-blurred so it reads as a smooth blur rather than a mosaic.
// Because the export rasterises the page and drops the text layer, there
// is nothing underneath to recover: no text, and pixels that no longer
// contain the digits at any resolution.
//
// Pure functions on ImageData-shaped buffers so they are Node-testable.

export type MaskStyle = 'blur' | 'black';

export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function clampBox(img: PixelBuffer, box: PixelBox) {
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(img.width, Math.ceil(box.x + box.width));
  const y1 = Math.min(img.height, Math.ceil(box.y + box.height));
  return { x0, y0, x1, y1 };
}

/**
 * Irreversibly blur one region in place: strong pixelation (block size
 * derived from the region height so a line of text collapses to about
 * two rows of blocks) followed by repeated box blur.
 */
export function blurRegion(img: PixelBuffer, box: PixelBox): void {
  const { x0, y0, x1, y1 } = clampBox(img, box);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const { data, width } = img;

  // Block size: roughly half the region height, at least 10px, so digit
  // strokes (a few px wide at export scale) are averaged away entirely.
  const block = Math.max(10, Math.min(36, Math.round(h / 2.2)));

  // 1) Pixelate: replace each block with its average colour.
  for (let by = y0; by < y1; by += block) {
    for (let bx = x0; bx < x1; bx += block) {
      const ex = Math.min(x1, bx + block);
      const ey = Math.min(y1, by + block);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = by; y < ey; y++) {
        let i = (y * width + bx) * 4;
        for (let x = bx; x < ex; x++, i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n++;
        }
      }
      r /= n;
      g /= n;
      b /= n;
      for (let y = by; y < ey; y++) {
        let i = (y * width + bx) * 4;
        for (let x = bx; x < ex; x++, i += 4) {
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = 255;
        }
      }
    }
  }

  // 2) Box blur (separable, 3 passes ≈ gaussian) with radius ~block/2,
  //    sampled from a copy so edges blend into the surrounding page.
  const radius = Math.max(4, Math.round(block / 2));
  const src = new Uint8ClampedArray(data);
  const tmp = new Uint8ClampedArray(data);
  const blurPass = (
    from: Uint8ClampedArray,
    to: Uint8ClampedArray,
    horizontal: boolean,
  ) => {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = horizontal ? Math.min(img.width - 1, Math.max(0, x + k)) : x;
          const sy = horizontal ? y : Math.min(img.height - 1, Math.max(0, y + k));
          const i = (sy * width + sx) * 4;
          r += from[i];
          g += from[i + 1];
          b += from[i + 2];
          n++;
        }
        const o = (y * width + x) * 4;
        to[o] = r / n;
        to[o + 1] = g / n;
        to[o + 2] = b / n;
        to[o + 3] = 255;
      }
    }
  };
  for (let pass = 0; pass < 3; pass++) {
    blurPass(src, tmp, true);
    blurPass(tmp, src, false);
  }
  // Copy the blurred region back.
  for (let y = y0; y < y1; y++) {
    const rowStart = (y * width + x0) * 4;
    const rowEnd = (y * width + x1) * 4;
    data.set(src.subarray(rowStart, rowEnd), rowStart);
  }
}

/** Solid black fill, kept as an option for people who prefer bars. */
export function blackRegion(img: PixelBuffer, box: PixelBox): void {
  const { x0, y0, x1, y1 } = clampBox(img, box);
  const { data, width } = img;
  for (let y = y0; y < y1; y++) {
    let i = (y * width + x0) * 4;
    for (let x = x0; x < x1; x++, i += 4) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
}

/** Apply a mask style to every box on a rendered page canvas. */
export function maskCanvasRegions(
  canvas: HTMLCanvasElement,
  boxes: PixelBox[],
  style: MaskStyle,
): void {
  const ctx = canvas.getContext('2d')!;
  if (boxes.length === 0) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (const box of boxes) {
    if (style === 'blur') blurRegion(image, box);
    else blackRegion(image, box);
  }
  ctx.putImageData(image, 0, 0);
}
