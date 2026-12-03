import crypto from 'node:crypto';
import {
  CANVAS_BRUSH_SIZES,
  CANVAS_COLOR_PALETTE,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MAX_DRAW_OPS_PER_TURN,
  MAX_POINTS_PER_MESSAGE,
  MAX_POINTS_PER_STROKE,
  MAX_SNAPSHOT_BYTES,
} from '../config/constants.js';
import type {
  CanvasOp,
  CanvasPoint,
  CanvasSyncPayload,
  CanvasTool,
  FillOp,
  StrokeOp,
} from '../types.js';

const PALETTE_SET = new Set<string>(CANVAS_COLOR_PALETTE.map((c) => c.toUpperCase()));
const BRUSH_SIZE_SET = new Set<number>(CANVAS_BRUSH_SIZES);
const PNG_DATA_URL_PREFIX = 'data:image/png;base64,';
const BASE64_BODY_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function clampCoord(val: unknown, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  const clamped = Math.max(0, Math.min(max, val));
  return Math.round(clamped * 10) / 10;
}

export function clampPoint(raw: unknown): CanvasPoint | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const x = clampCoord(obj.x, CANVAS_WIDTH);
  const y = clampCoord(obj.y, CANVAS_HEIGHT);
  if (x === null || y === null) return null;
  return { x, y };
}

export function validateColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().toUpperCase();
  return PALETTE_SET.has(norm) ? norm : null;
}

export function validateBrushSize(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return BRUSH_SIZE_SET.has(raw) ? raw : null;
}

export function validatePngSnapshot(
  raw: unknown,
  maxBytes = MAX_SNAPSHOT_BYTES,
): { ok: true; dataUrl: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Snapshot must be a string.' };
  }
  if (!raw.startsWith(PNG_DATA_URL_PREFIX)) {
    return { ok: false, error: 'Snapshot must be a data:image/png;base64 URL.' };
  }
  if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
    return { ok: false, error: 'Snapshot exceeds maximum allowed size.' };
  }

  const base64Body = raw.slice(PNG_DATA_URL_PREFIX.length);
  if (base64Body.length < 16 || !BASE64_BODY_RE.test(base64Body)) {
    return { ok: false, error: 'Snapshot contains invalid base64 data.' };
  }

  const decoded = Buffer.from(base64Body, 'base64');
  if (decoded.length < 8 || !decoded.subarray(0, 8).equals(PNG_MAGIC)) {
    return { ok: false, error: 'Snapshot payload is not a valid PNG image.' };
  }

  return { ok: true, dataUrl: raw };
}

export interface CanvasHistoryOptions {
  maxOpsPerTurn?: number;
  maxPointsPerMessage?: number;
  maxPointsPerStroke?: number;
  maxSnapshotBytes?: number;
}

export class CanvasHistory {
  private ops: CanvasOp[] = [];
  private activeStroke: StrokeOp | null = null;
  private snapshotDataUrl: string | null = null;
  private snapshotOpCount = 0;

  private readonly maxOpsPerTurn: number;
  private readonly maxPointsPerMessage: number;
  private readonly maxPointsPerStroke: number;
  private readonly maxSnapshotBytes: number;

  constructor(options: CanvasHistoryOptions = {}) {
    this.maxOpsPerTurn = options.maxOpsPerTurn ?? MAX_DRAW_OPS_PER_TURN;
    this.maxPointsPerMessage = options.maxPointsPerMessage ?? MAX_POINTS_PER_MESSAGE;
    this.maxPointsPerStroke = options.maxPointsPerStroke ?? MAX_POINTS_PER_STROKE;
    this.maxSnapshotBytes = options.maxSnapshotBytes ?? MAX_SNAPSHOT_BYTES;
  }

  reset(): void {
    this.ops = [];
    this.activeStroke = null;
    this.snapshotDataUrl = null;
    this.snapshotOpCount = 0;
  }

  getOpCount(): number {
    return this.ops.length;
  }

  getOps(): CanvasOp[] {
    return this.ops.map((op) =>
      op.kind === 'stroke' ? { ...op, points: op.points.map((p) => ({ ...p })) } : { ...op },
    );
  }

  startStroke(raw: unknown): { ok: true; stroke: StrokeOp } | { ok: false; error: string } {
    if (this.ops.length >= this.maxOpsPerTurn) {
      return { ok: false, error: 'Maximum drawing operations reached for this turn.' };
    }
    if (typeof raw !== 'object' || raw === null) {
      return { ok: false, error: 'Invalid stroke payload.' };
    }
    const obj = raw as Record<string, unknown>;
    const tool: CanvasTool | null =
      obj.tool === 'brush' || obj.tool === 'eraser' ? obj.tool : null;
    if (!tool) {
      return { ok: false, error: 'Invalid drawing tool.' };
    }

    const size = validateBrushSize(obj.size);
    if (size === null) {
      return { ok: false, error: 'Invalid brush size.' };
    }

    const color = tool === 'eraser' ? '#FFFFFF' : validateColor(obj.color);
    if (color === null) {
      return { ok: false, error: 'Invalid color.' };
    }

    const startPoint = clampPoint(obj.point);
    if (!startPoint) {
      return { ok: false, error: 'Invalid starting coordinate.' };
    }

    if (this.activeStroke) {
      this.commitActiveStroke();
      if (this.ops.length >= this.maxOpsPerTurn) {
        return { ok: false, error: 'Maximum drawing operations reached for this turn.' };
      }
    }

    const id =
      typeof obj.id === 'string' && obj.id.length > 0 && obj.id.length <= 64
        ? obj.id
        : crypto.randomUUID();

    const stroke: StrokeOp = {
      kind: 'stroke',
      id,
      tool,
      color,
      size,
      points: [startPoint],
    };
    this.activeStroke = stroke;

    return { ok: true, stroke: { ...stroke, points: [{ ...startPoint }] } };
  }

  appendStrokePoints(
    raw: unknown,
  ): { ok: true; strokeId: string; points: CanvasPoint[] } | { ok: false; error: string } {
    if (!this.activeStroke) {
      return { ok: false, error: 'No active stroke.' };
    }
    if (typeof raw !== 'object' || raw === null) {
      return { ok: false, error: 'Invalid points payload.' };
    }
    const obj = raw as Record<string, unknown>;
    if (typeof obj.strokeId !== 'string' || obj.strokeId !== this.activeStroke.id) {
      return { ok: false, error: 'Stroke ID mismatch.' };
    }
    if (!Array.isArray(obj.points) || obj.points.length === 0) {
      return { ok: false, error: 'Points array is empty.' };
    }
    if (obj.points.length > this.maxPointsPerMessage) {
      return { ok: false, error: 'Too many points in a single message.' };
    }

    const remainingCapacity = this.maxPointsPerStroke - this.activeStroke.points.length;
    if (remainingCapacity <= 0) {
      return { ok: false, error: 'Stroke point limit reached.' };
    }

    const sanitized: CanvasPoint[] = [];
    for (const item of obj.points) {
      if (sanitized.length >= remainingCapacity) break;
      const pt = clampPoint(item);
      if (!pt) {
        return { ok: false, error: 'Invalid point coordinate.' };
      }
      sanitized.push(pt);
    }

    this.activeStroke.points.push(...sanitized);
    return {
      ok: true,
      strokeId: this.activeStroke.id,
      points: sanitized.map((p) => ({ ...p })),
    };
  }

  endStroke(raw?: unknown): { ok: true; strokeId: string } | { ok: false; error: string } {
    if (!this.activeStroke) {
      return { ok: false, error: 'No active stroke to end.' };
    }
    if (typeof raw === 'object' && raw !== null) {
      const obj = raw as Record<string, unknown>;
      if (typeof obj.strokeId === 'string' && obj.strokeId !== this.activeStroke.id) {
        return { ok: false, error: 'Stroke ID mismatch.' };
      }
    }
    const id = this.activeStroke.id;
    this.commitActiveStroke();
    return { ok: true, strokeId: id };
  }

  applyFill(raw: unknown): { ok: true; op: FillOp } | { ok: false; error: string } {
    if (this.activeStroke) {
      this.commitActiveStroke();
    }
    if (this.ops.length >= this.maxOpsPerTurn) {
      return { ok: false, error: 'Maximum drawing operations reached for this turn.' };
    }
    if (typeof raw !== 'object' || raw === null) {
      return { ok: false, error: 'Invalid fill payload.' };
    }
    const obj = raw as Record<string, unknown>;
    const color = validateColor(obj.color);
    if (!color) {
      return { ok: false, error: 'Invalid fill color.' };
    }
    if (typeof obj.x !== 'number' || !Number.isFinite(obj.x)) {
      return { ok: false, error: 'Invalid fill x coordinate.' };
    }
    if (typeof obj.y !== 'number' || !Number.isFinite(obj.y)) {
      return { ok: false, error: 'Invalid fill y coordinate.' };
    }

    const x = Math.max(0, Math.min(CANVAS_WIDTH - 1, Math.round(obj.x)));
    const y = Math.max(0, Math.min(CANVAS_HEIGHT - 1, Math.round(obj.y)));
    const id =
      typeof obj.id === 'string' && obj.id.length > 0 && obj.id.length <= 64
        ? obj.id
        : crypto.randomUUID();

    const op: FillOp = { kind: 'fill', id, color, x, y };
    this.ops.push(op);
    return { ok: true, op: { ...op } };
  }

  undo(): { changed: boolean; syncPayload: CanvasSyncPayload } {
    let changed = false;
    if (this.activeStroke) {
      this.activeStroke = null;
      changed = true;
    } else if (this.ops.length > 0) {
      this.ops.pop();
      changed = true;
    }

    if (changed && this.ops.length < this.snapshotOpCount) {
      this.snapshotDataUrl = null;
      this.snapshotOpCount = 0;
    }

    return {
      changed,
      syncPayload: this.getSyncPayload('undo'),
    };
  }

  clear(): CanvasSyncPayload {
    this.reset();
    return this.getSyncPayload('clear');
  }

  setSnapshot(raw: unknown): { ok: true } | { ok: false; error: string } {
    const check = validatePngSnapshot(raw, this.maxSnapshotBytes);
    if (!check.ok) {
      return check;
    }
    this.snapshotDataUrl = check.dataUrl;
    this.snapshotOpCount = this.ops.length;
    return { ok: true };
  }

  getSyncPayload(reason: CanvasSyncPayload['reason'] = 'sync'): CanvasSyncPayload {
    const opsAfterSnapshot =
      this.snapshotDataUrl !== null
        ? this.ops.slice(this.snapshotOpCount)
        : this.ops;

    return {
      snapshotDataUrl: this.snapshotDataUrl,
      ops: opsAfterSnapshot.map((op) =>
        op.kind === 'stroke' ? { ...op, points: op.points.map((p) => ({ ...p })) } : { ...op },
      ),
      activeStroke: this.activeStroke
        ? {
            ...this.activeStroke,
            points: this.activeStroke.points.map((p) => ({ ...p })),
          }
        : null,
      reason,
    };
  }

  private commitActiveStroke(): void {
    if (!this.activeStroke) return;
    if (this.ops.length < this.maxOpsPerTurn) {
      this.ops.push(this.activeStroke);
    }
    this.activeStroke = null;
  }
}
