import type { Server, Socket } from 'socket.io';
import type { GameEngine } from '../engine/GameEngine.js';
import type { ActionAck } from '../types.js';
import type { SlidingWindowRateLimiter } from './validation.js';

export function registerCanvasHandlers(
  io: Server,
  socket: Socket,
  gameEngine: GameEngine,
  drawLimiter: SlidingWindowRateLimiter,
): void {
  const authorize = () => {
    if (!drawLimiter.consume(socket.id)) {
      return { ok: false as const, error: 'Drawing rate limit exceeded.' };
    }
    return gameEngine.authorizeDrawerCanvasOp(socket.id);
  };

  socket.on('draw:stroke_start', (payload: unknown, ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const res = auth.room.canvasHistory.startStroke(payload);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    socket.to(auth.room.code).emit('draw:stroke_start', res.stroke);
    ack?.({ ok: true });
  });

  socket.on('draw:stroke_points', (payload: unknown, ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const res = auth.room.canvasHistory.appendStrokePoints(payload);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    socket.to(auth.room.code).emit('draw:stroke_points', {
      strokeId: res.strokeId,
      points: res.points,
    });
    ack?.({ ok: true });
  });

  socket.on('draw:stroke_end', (payload: unknown, ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const res = auth.room.canvasHistory.endStroke(payload);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    socket.to(auth.room.code).emit('draw:stroke_end', { strokeId: res.strokeId });
    ack?.({ ok: true });
  });

  socket.on('draw:fill', (payload: unknown, ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const res = auth.room.canvasHistory.applyFill(payload);
    if (!res.ok) {
      ack?.({ ok: false, error: res.error });
      return;
    }
    socket.to(auth.room.code).emit('draw:fill', res.op);
    ack?.({ ok: true });
  });

  socket.on('canvas:undo', (ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const res = auth.room.canvasHistory.undo();
    if (res.changed) {
      io.to(auth.room.code).emit('canvas:sync', res.syncPayload);
    }
    ack?.({ ok: true });
  });

  socket.on('canvas:clear', (ack?: (res: ActionAck) => void) => {
    const auth = authorize();
    if (!auth.ok) {
      ack?.({ ok: false, error: auth.error });
      return;
    }
    const syncPayload = auth.room.canvasHistory.clear();
    io.to(auth.room.code).emit('canvas:sync', syncPayload);
    ack?.({ ok: true });
  });

  socket.on(
    'canvas:snapshot',
    (payload: { dataUrl?: unknown } = {}, ack?: (res: ActionAck) => void) => {
      const auth = authorize();
      if (!auth.ok) {
        ack?.({ ok: false, error: auth.error });
        return;
      }
      const res = auth.room.canvasHistory.setSnapshot(payload?.dataUrl);
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
    },
  );
}
