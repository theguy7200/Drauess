function parseHexColor(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [
    Number.isNaN(r) ? 0 : r,
    Number.isNaN(g) ? 0 : g,
    Number.isNaN(b) ? 0 : b,
    255,
  ];
}

/**
 * Deterministic scanline flood fill on a fixed 800x600 ImageData buffer.
 * Uses a visited mask + original target color comparison so results match across all clients.
 */
export function scanlineFloodFill(
  ctx: CanvasRenderingContext2D,
  rawX: number,
  rawY: number,
  fillHex: string,
  tolerance = 32,
): boolean {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const startX = Math.max(0, Math.min(width - 1, Math.round(rawX)));
  const startY = Math.max(0, Math.min(height - 1, Math.round(rawY)));

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const startOffset = (startY * width + startX) * 4;

  const tr = data[startOffset];
  const tg = data[startOffset + 1];
  const tb = data[startOffset + 2];
  const ta = data[startOffset + 3];

  const [fr, fg, fb, fa] = parseHexColor(fillHex);

  if (tr === fr && tg === fg && tb === fb && ta === fa) {
    return false;
  }

  const visited = new Uint8Array(width * height);

  const matchesTarget = (pixelIdx: number): boolean => {
    if (visited[pixelIdx]) return false;
    const o = pixelIdx * 4;
    return (
      Math.abs(data[o] - tr) <= tolerance &&
      Math.abs(data[o + 1] - tg) <= tolerance &&
      Math.abs(data[o + 2] - tb) <= tolerance &&
      Math.abs(data[o + 3] - ta) <= tolerance
    );
  };

  const paintPixel = (pixelIdx: number) => {
    visited[pixelIdx] = 1;
    const o = pixelIdx * 4;
    data[o] = fr;
    data[o + 1] = fg;
    data[o + 2] = fb;
    data[o + 3] = fa;
  };

  const stack: number[] = [startX, startY];

  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;

    let left = x;
    const rowOffset = y * width;
    if (!matchesTarget(rowOffset + left)) continue;

    while (left > 0 && matchesTarget(rowOffset + left - 1)) {
      left--;
    }

    let right = x;
    while (right < width - 1 && matchesTarget(rowOffset + right + 1)) {
      right++;
    }

    let spanAbove = false;
    let spanBelow = false;

    for (let cx = left; cx <= right; cx++) {
      paintPixel(rowOffset + cx);

      if (y > 0) {
        const aboveMatches = matchesTarget((y - 1) * width + cx);
        if (!spanAbove && aboveMatches) {
          stack.push(cx, y - 1);
          spanAbove = true;
        } else if (spanAbove && !aboveMatches) {
          spanAbove = false;
        }
      }

      if (y < height - 1) {
        const belowMatches = matchesTarget((y + 1) * width + cx);
        if (!spanBelow && belowMatches) {
          stack.push(cx, y + 1);
          spanBelow = true;
        } else if (spanBelow && !belowMatches) {
          spanBelow = false;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return true;
}
