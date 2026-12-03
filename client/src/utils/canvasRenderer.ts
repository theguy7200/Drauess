import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type CanvasOp,
  type CanvasPoint,
  type CanvasSyncPayload,
} from '../types/game';
import { scanlineFloodFill } from './floodFill';

export function clearLogicalCanvas(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.restore();
}

export function drawStrokeSmooth(
  ctx: CanvasRenderingContext2D,
  color: string,
  size: number,
  points: readonly CanvasPoint[],
): void {
  if (points.length === 0) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  ctx.stroke();
  ctx.restore();
}

export function applyCanvasOp(ctx: CanvasRenderingContext2D, op: CanvasOp): void {
  if (op.kind === 'stroke') {
    drawStrokeSmooth(ctx, op.color, op.size, op.points);
  } else if (op.kind === 'fill') {
    scanlineFloodFill(ctx, op.x, op.y, op.color);
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load snapshot image'));
    img.src = dataUrl;
  });
}

export async function renderSyncPayload(
  ctx: CanvasRenderingContext2D,
  payload: CanvasSyncPayload,
  isStale: () => boolean,
): Promise<void> {
  let snapshotImg: HTMLImageElement | null = null;
  if (payload.snapshotDataUrl) {
    try {
      snapshotImg = await loadImage(payload.snapshotDataUrl);
    } catch {
      snapshotImg = null;
    }
  }

  if (isStale()) return;

  clearLogicalCanvas(ctx);
  if (snapshotImg) {
    ctx.drawImage(snapshotImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }
  for (const op of payload.ops) {
    applyCanvasOp(ctx, op);
  }
  if (payload.activeStroke) {
    drawStrokeSmooth(
      ctx,
      payload.activeStroke.color,
      payload.activeStroke.size,
      payload.activeStroke.points,
    );
  }
}
