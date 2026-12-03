import { afterEach, describe, expect, it, vi } from 'vitest';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../config/constants.js';
import { CanvasHistory, validatePngSnapshot } from '../engine/CanvasHistory.js';
import { SlidingWindowRateLimiter } from '../socket/validation.js';

// Minimal valid 1x1 PNG buffer -> base64 data URL
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString('base64')}`;

describe('CanvasHistory', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('clamps coordinates to 800x600 and validates colors and brush sizes', () => {
    const history = new CanvasHistory();

    const badColor = history.startStroke({
      tool: 'brush',
      color: '#123456',
      size: 8,
      point: { x: 100, y: 100 },
    });
    expect(badColor.ok).toBe(false);

    const badSize = history.startStroke({
      tool: 'brush',
      color: '#000000',
      size: 99,
      point: { x: 100, y: 100 },
    });
    expect(badSize.ok).toBe(false);

    const started = history.startStroke({
      tool: 'brush',
      color: '#ef4444', // lowercase normalized
      size: 16,
      point: { x: -50, y: 900 },
    });
    expect(started.ok).toBe(true);
    if (started.ok) {
      expect(started.stroke.color).toBe('#EF4444');
      expect(started.stroke.points[0]).toEqual({ x: 0, y: CANVAS_HEIGHT });
    }

    const pts = history.appendStrokePoints({
      strokeId: started.ok ? started.stroke.id : '',
      points: [{ x: 1200, y: -12 }],
    });
    expect(pts.ok).toBe(true);
    if (pts.ok) {
      expect(pts.points[0]).toEqual({ x: CANVAS_WIDTH, y: 0 });
    }

    // Eraser forces #FFFFFF regardless of input color
    history.endStroke();
    const eraser = history.startStroke({
      tool: 'eraser',
      color: '#EF4444',
      size: 28,
      point: { x: 50, y: 50 },
    });
    expect(eraser.ok && eraser.stroke.color).toBe('#FFFFFF');
  });

  it('enforces max points per message, max points per stroke, and max ops per turn', () => {
    const history = new CanvasHistory({
      maxOpsPerTurn: 2,
      maxPointsPerMessage: 3,
      maxPointsPerStroke: 4,
    });

    const s1 = history.startStroke({
      tool: 'brush',
      color: '#000000',
      size: 4,
      point: { x: 10, y: 10 },
    });
    const strokeId = s1.ok ? s1.stroke.id : '';

    // 4 points > maxPointsPerMessage(3) rejected
    const tooManyMsg = history.appendStrokePoints({
      strokeId,
      points: [
        { x: 11, y: 11 },
        { x: 12, y: 12 },
        { x: 13, y: 13 },
        { x: 14, y: 14 },
      ],
    });
    expect(tooManyMsg.ok).toBe(false);

    // 3 points fit up to maxPointsPerStroke(4) (1 + 3 = 4)
    expect(
      history.appendStrokePoints({
        strokeId,
        points: [
          { x: 11, y: 11 },
          { x: 12, y: 12 },
          { x: 13, y: 13 },
        ],
      }).ok,
    ).toBe(true);

    // Exceeding maxPointsPerStroke(4) rejected
    expect(
      history.appendStrokePoints({
        strokeId,
        points: [{ x: 15, y: 15 }],
      }).ok,
    ).toBe(false);

    history.endStroke({ strokeId });

    // 2nd op: fill
    const f1 = history.applyFill({ color: '#3B82F6', x: 999, y: -5 });
    expect(f1.ok).toBe(true);
    if (f1.ok) {
      expect(f1.op.x).toBe(CANVAS_WIDTH - 1);
      expect(f1.op.y).toBe(0);
    }

    // 3rd op exceeds maxOpsPerTurn(2)
    expect(history.applyFill({ color: '#000000', x: 10, y: 10 }).ok).toBe(false);
  });

  it('handles undo accuracy, clear, and snapshot + trailing ops ordering', () => {
    const history = new CanvasHistory();

    // Op 1: stroke
    const s1 = history.startStroke({ tool: 'brush', color: '#000000', size: 8, point: { x: 10, y: 10 } });
    if (s1.ok) history.endStroke({ strokeId: s1.stroke.id });

    // Op 2: fill
    history.applyFill({ color: '#EF4444', x: 20, y: 20 });

    // Snapshot saved after 2 ops
    expect(history.setSnapshot(VALID_PNG_DATA_URL).ok).toBe(true);

    // Op 3: another stroke after snapshot
    const s2 = history.startStroke({ tool: 'brush', color: '#3B82F6', size: 4, point: { x: 50, y: 50 } });
    if (s2.ok) history.endStroke({ strokeId: s2.stroke.id });

    // Sync sends snapshot + ONLY op 3
    const sync1 = history.getSyncPayload();
    expect(sync1.snapshotDataUrl).toBe(VALID_PNG_DATA_URL);
    expect(sync1.ops).toHaveLength(1);
    expect(sync1.ops[0].kind).toBe('stroke');

    // Undo op 3 -> snapshot still valid at 2 ops, trailing ops now 0
    const undo1 = history.undo();
    expect(undo1.changed).toBe(true);
    expect(undo1.syncPayload.snapshotDataUrl).toBe(VALID_PNG_DATA_URL);
    expect(undo1.syncPayload.ops).toHaveLength(0);

    // Undo op 2 (before snapshotOpCount=2) -> snapshot invalidated, full op log (op 1) sent
    const undo2 = history.undo();
    expect(undo2.changed).toBe(true);
    expect(undo2.syncPayload.snapshotDataUrl).toBeNull();
    expect(undo2.syncPayload.ops).toHaveLength(1);

    // Clear resets everything
    const cleared = history.clear();
    expect(cleared.snapshotDataUrl).toBeNull();
    expect(cleared.ops).toHaveLength(0);
    expect(cleared.reason).toBe('clear');
  });

  it('validates PNG snapshots strictly (format, magic bytes, and size limit)', () => {
    expect(validatePngSnapshot(VALID_PNG_DATA_URL).ok).toBe(true);
    expect(validatePngSnapshot(123).ok).toBe(false);
    expect(validatePngSnapshot('data:image/jpeg;base64,/9j/4AAQ').ok).toBe(false);
    expect(validatePngSnapshot('data:image/png;base64,not!valid!base64!').ok).toBe(false);

    // Valid base64 but NOT PNG magic bytes
    const fakePng = `data:image/png;base64,${Buffer.from('hello world fake png').toString('base64')}`;
    expect(validatePngSnapshot(fakePng).ok).toBe(false);

    // Exceeds custom maxBytes limit
    expect(validatePngSnapshot(VALID_PNG_DATA_URL, 30).ok).toBe(false);
  });

  it('rate limits burst draw events using sliding window with fake timers', () => {
    vi.useFakeTimers();
    const limiter = new SlidingWindowRateLimiter(3, 1000);
    expect(limiter.consume('sock1')).toBe(true);
    expect(limiter.consume('sock1')).toBe(true);
    expect(limiter.consume('sock1')).toBe(true);
    expect(limiter.consume('sock1')).toBe(false);

    vi.advanceTimersByTime(1001);
    expect(limiter.consume('sock1')).toBe(true);
  });
});
