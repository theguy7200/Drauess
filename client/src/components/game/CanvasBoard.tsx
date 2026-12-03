import { useCallback, useEffect, useRef } from 'react';
import type { CanvasStreamHandlers } from '../../hooks/useSocket';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type ActiveCanvasTool,
  type CanvasPoint,
  type CanvasSyncPayload,
  type CanvasTool,
  type FillOp,
  type StrokeOp,
} from '../../types/game';
import {
  clearLogicalCanvas,
  drawStrokeSmooth,
  renderSyncPayload,
} from '../../utils/canvasRenderer';
import { scanlineFloodFill } from '../../utils/floodFill';

const MAX_SNAPSHOT_BYTES = 500 * 1024;
const BATCH_INTERVAL_MS = 33;
const MAX_POINTS_PER_BATCH = 64;

interface CanvasBoardProps {
  canDraw: boolean;
  tool: ActiveCanvasTool;
  color: string;
  size: number;
  initialSync: CanvasSyncPayload | null;
  registerCanvasHandlers: (handlers: CanvasStreamHandlers | null) => void;
  onStrokeStart: (payload: {
    id: string;
    tool: CanvasTool;
    color: string;
    size: number;
    point: CanvasPoint;
  }) => void;
  onStrokePoints: (strokeId: string, points: CanvasPoint[]) => void;
  onStrokeEnd: (strokeId: string) => void;
  onFill: (payload: { id: string; color: string; x: number; y: number }) => void;
  onSnapshot: (dataUrl: string) => void;
}

function createOffscreenCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CANVAS_WIDTH;
  c.height = CANVAS_HEIGHT;
  return c;
}

export function CanvasBoard({
  canDraw,
  tool,
  color,
  size,
  initialSync,
  registerCanvasHandlers,
  onStrokeStart,
  onStrokePoints,
  onStrokeEnd,
  onFill,
  onSnapshot,
}: CanvasBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Offscreen 800x600 logical canvases: canonical drawing + pre-stroke scratch bases
  const logicalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const localBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const remoteBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const renderGenRef = useRef(0);
  const snapshotTimerRef = useRef<number | null>(null);

  // Active local stroke state
  const localStrokeRef = useRef<{
    pointerId: number;
    id: string;
    color: string;
    size: number;
    points: CanvasPoint[];
    pendingBatch: CanvasPoint[];
    flushTimer: number | null;
  } | null>(null);

  // Active remote stroke state
  const remoteStrokeRef = useRef<StrokeOp | null>(null);

  const ensureOffscreen = useCallback(() => {
    if (!logicalCanvasRef.current) {
      const logical = createOffscreenCanvas();
      const ctx = logical.getContext('2d', { willReadFrequently: true });
      if (ctx) clearLogicalCanvas(ctx);
      logicalCanvasRef.current = logical;
    }
    if (!localBaseCanvasRef.current) {
      localBaseCanvasRef.current = createOffscreenCanvas();
    }
    if (!remoteBaseCanvasRef.current) {
      remoteBaseCanvasRef.current = createOffscreenCanvas();
    }
    return logicalCanvasRef.current;
  }, []);

  const blitToDisplay = useCallback(() => {
    const display = displayCanvasRef.current;
    const logical = ensureOffscreen();
    if (!display) return;
    const dCtx = display.getContext('2d');
    if (!dCtx) return;

    dCtx.save();
    dCtx.setTransform(1, 0, 0, 1, 0, 0);
    dCtx.clearRect(0, 0, display.width, display.height);
    dCtx.drawImage(logical, 0, 0, display.width, display.height);
    dCtx.restore();
  }, [ensureOffscreen]);

  const scheduleSnapshotUpload = useCallback(() => {
    if (!canDraw) return;
    if (snapshotTimerRef.current !== null) {
      window.clearTimeout(snapshotTimerRef.current);
    }
    snapshotTimerRef.current = window.setTimeout(() => {
      snapshotTimerRef.current = null;
      const logical = logicalCanvasRef.current;
      if (!logical) return;
      const dataUrl = logical.toDataURL('image/png');
      if (dataUrl.length <= MAX_SNAPSHOT_BYTES) {
        onSnapshot(dataUrl);
      }
    }, 180);
  }, [canDraw, onSnapshot]);

  // Keep display canvas sized with devicePixelRatio and ResizeObserver without distorting 800x600
  useEffect(() => {
    const container = containerRef.current;
    const display = displayCanvasRef.current;
    if (!container || !display) return;

    const updateDisplaySize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (display.width !== targetW || display.height !== targetH) {
        display.width = targetW;
        display.height = targetH;
      }
      blitToDisplay();
    };

    updateDisplaySize();
    const observer = new ResizeObserver(updateDisplaySize);
    observer.observe(container);
    window.addEventListener('resize', updateDisplaySize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateDisplaySize);
    };
  }, [blitToDisplay]);

  const applySync = useCallback(
    async (payload: CanvasSyncPayload) => {
      const logical = ensureOffscreen();
      const ctx = logical.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const gen = ++renderGenRef.current;
      remoteStrokeRef.current = null;

      await renderSyncPayload(ctx, payload, () => renderGenRef.current !== gen);
      if (renderGenRef.current !== gen) return;
      blitToDisplay();

      if (canDraw && payload.reason === 'undo' && !payload.snapshotDataUrl) {
        scheduleSnapshotUpload();
      }
    },
    [blitToDisplay, canDraw, ensureOffscreen, scheduleSnapshotUpload],
  );

  // Apply initial sync when joining/rejoining mid-turn
  useEffect(() => {
    if (initialSync) {
      void applySync(initialSync);
    } else {
      const logical = ensureOffscreen();
      const ctx = logical.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        clearLogicalCanvas(ctx);
        blitToDisplay();
      }
    }
  }, [initialSync, applySync, ensureOffscreen, blitToDisplay]);

  // Register live incoming remote canvas stream handlers
  useEffect(() => {
    registerCanvasHandlers({
      onStrokeStart: (stroke: StrokeOp) => {
        const logical = ensureOffscreen();
        const remoteBase = remoteBaseCanvasRef.current!;
        const rbCtx = remoteBase.getContext('2d');
        const lCtx = logical.getContext('2d', { willReadFrequently: true });
        if (!rbCtx || !lCtx) return;

        rbCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        rbCtx.drawImage(logical, 0, 0);

        remoteStrokeRef.current = {
          ...stroke,
          points: [...stroke.points],
        };
        drawStrokeSmooth(lCtx, stroke.color, stroke.size, stroke.points);
        blitToDisplay();
      },
      onStrokePoints: ({ strokeId, points }) => {
        const active = remoteStrokeRef.current;
        if (!active || active.id !== strokeId) return;
        const logical = ensureOffscreen();
        const remoteBase = remoteBaseCanvasRef.current!;
        const lCtx = logical.getContext('2d', { willReadFrequently: true });
        if (!lCtx) return;

        active.points.push(...points);
        lCtx.drawImage(remoteBase, 0, 0);
        drawStrokeSmooth(lCtx, active.color, active.size, active.points);
        blitToDisplay();
      },
      onStrokeEnd: ({ strokeId }) => {
        if (remoteStrokeRef.current?.id === strokeId) {
          remoteStrokeRef.current = null;
        }
      },
      onFill: (op: FillOp) => {
        const logical = ensureOffscreen();
        const lCtx = logical.getContext('2d', { willReadFrequently: true });
        if (!lCtx) return;
        scanlineFloodFill(lCtx, op.x, op.y, op.color);
        blitToDisplay();
      },
      onSync: (payload: CanvasSyncPayload) => {
        void applySync(payload);
      },
    });

    return () => registerCanvasHandlers(null);
  }, [applySync, blitToDisplay, ensureOffscreen, registerCanvasHandlers]);

  useEffect(() => {
    return () => {
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
      if (localStrokeRef.current?.flushTimer !== null && localStrokeRef.current?.flushTimer !== undefined) {
        window.clearInterval(localStrokeRef.current.flushTimer);
      }
    };
  }, []);

  const toLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): CanvasPoint => {
    const display = displayCanvasRef.current!;
    const rect = display.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * CANVAS_WIDTH;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * CANVAS_HEIGHT;
    return {
      x: Math.round(Math.max(0, Math.min(CANVAS_WIDTH, x)) * 10) / 10,
      y: Math.round(Math.max(0, Math.min(CANVAS_HEIGHT, y)) * 10) / 10,
    };
  };

  const flushLocalPoints = () => {
    const active = localStrokeRef.current;
    if (!active || active.pendingBatch.length === 0) return;
    while (active.pendingBatch.length > 0) {
      const chunk = active.pendingBatch.splice(0, MAX_POINTS_PER_BATCH);
      onStrokePoints(active.id, chunk);
    }
  };

  const finishLocalStroke = (pointerId?: number) => {
    const active = localStrokeRef.current;
    if (!active) return;
    if (pointerId !== undefined && active.pointerId !== pointerId) return;

    if (active.flushTimer !== null) {
      window.clearInterval(active.flushTimer);
    }
    flushLocalPoints();
    onStrokeEnd(active.id);
    localStrokeRef.current = null;
    scheduleSnapshotUpload();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    const display = displayCanvasRef.current;
    display?.setPointerCapture(e.pointerId);

    const pt = toLogicalPoint(e);
    const logical = ensureOffscreen();
    const lCtx = logical.getContext('2d', { willReadFrequently: true });
    if (!lCtx) return;

    if (tool === 'fill') {
      const fx = Math.max(0, Math.min(CANVAS_WIDTH - 1, Math.round(pt.x)));
      const fy = Math.max(0, Math.min(CANVAS_HEIGHT - 1, Math.round(pt.y)));
      const changed = scanlineFloodFill(lCtx, fx, fy, color);
      if (changed) {
        blitToDisplay();
        onFill({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          color,
          x: fx,
          y: fy,
        });
        scheduleSnapshotUpload();
      }
      return;
    }

    const strokeTool: CanvasTool = tool === 'eraser' ? 'eraser' : 'brush';
    const strokeColor = strokeTool === 'eraser' ? '#FFFFFF' : color;
    const strokeId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const localBase = localBaseCanvasRef.current!;
    const lbCtx = localBase.getContext('2d');
    if (lbCtx) {
      lbCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      lbCtx.drawImage(logical, 0, 0);
    }

    drawStrokeSmooth(lCtx, strokeColor, size, [pt]);
    blitToDisplay();

    onStrokeStart({
      id: strokeId,
      tool: strokeTool,
      color: strokeColor,
      size,
      point: pt,
    });

    const flushTimer = window.setInterval(flushLocalPoints, BATCH_INTERVAL_MS);
    localStrokeRef.current = {
      pointerId: e.pointerId,
      id: strokeId,
      color: strokeColor,
      size,
      points: [pt],
      pendingBatch: [],
      flushTimer,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const active = localStrokeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    const pt = toLogicalPoint(e);
    const last = active.points[active.points.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) return;

    active.points.push(pt);
    active.pendingBatch.push(pt);

    const logical = ensureOffscreen();
    const localBase = localBaseCanvasRef.current!;
    const lCtx = logical.getContext('2d', { willReadFrequently: true });
    if (!lCtx) return;

    lCtx.drawImage(localBase, 0, 0);
    drawStrokeSmooth(lCtx, active.color, active.size, active.points);
    blitToDisplay();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    try {
      displayCanvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture wasn't active
    }
    finishLocalStroke(e.pointerId);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-[4/3] overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-inner dark:border-slate-700"
    >
      <canvas
        ref={displayCanvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        className={`block h-full w-full select-none ${
          canDraw
            ? tool === 'fill'
              ? 'cursor-cell'
              : 'cursor-crosshair'
            : 'pointer-events-none'
        }`}
      />
    </div>
  );
}
