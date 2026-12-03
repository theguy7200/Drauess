import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createAppServer, type AppServerInstance } from '../index.js';
import type { ActionAck, CanvasSyncPayload, PublicTurnState, RoomJoinAck } from '../types.js';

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

describe('Socket.IO Canvas Sync & Authority', () => {
  let server: AppServerInstance;
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    sockets.length = 0;
    await server?.close();
  });

  it('rejects non-drawer draw ops, syncs strokes/undo/clear, and sends PNG snapshot + trailing ops on rejoin', async () => {
    server = createAppServer({ reconnectGraceMs: 2_000 });
    await new Promise<void>((resolve, reject) => {
      server.httpServer.once('error', reject);
      server.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.httpServer.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const url = `http://127.0.0.1:${port}`;

    const c1 = createClient(url, { transports: ['websocket'] });
    const c2 = createClient(url, { transports: ['websocket'] });
    sockets.push(c1, c2);

    await Promise.all([
      new Promise<void>((r) => c1.on('connect', () => r())),
      new Promise<void>((r) => c2.on('connect', () => r())),
    ]);

    const created = await new Promise<RoomJoinAck>((resolve) => {
      c1.emit('room:create', { nickname: 'Drawer', avatar: {} }, resolve);
    });
    const code = created.room!.code;

    const joined = await new Promise<RoomJoinAck>((resolve) => {
      c2.emit('room:join', { code, nickname: 'Guesser', avatar: {} }, resolve);
    });

    const c1SelectP = new Promise<PublicTurnState>((r) => c1.once('game:turn_state', r));
    await new Promise<ActionAck>((r) => c1.emit('game:start', r));
    const selectState = await c1SelectP;

    // Cannot draw during word_select
    const earlyDraw = await new Promise<ActionAck>((r) => {
      c1.emit(
        'draw:stroke_start',
        { tool: 'brush', color: '#000000', size: 8, point: { x: 10, y: 10 } },
        r,
      );
    });
    expect(earlyDraw.ok).toBe(false);

    const c2DrawP = new Promise<PublicTurnState>((r) => c2.once('game:turn_state', r));
    c1.emit('game:select_word', { word: selectState.wordChoices![0] });
    await c2DrawP;

    // Non-drawer (c2) cannot draw or submit snapshots
    const cheatDraw = await new Promise<ActionAck>((r) => {
      c2.emit(
        'draw:stroke_start',
        { tool: 'brush', color: '#000000', size: 8, point: { x: 10, y: 10 } },
        r,
      );
    });
    expect(cheatDraw.ok).toBe(false);

    const cheatSnap = await new Promise<ActionAck>((r) => {
      c2.emit('canvas:snapshot', { dataUrl: VALID_PNG_DATA_URL }, r);
    });
    expect(cheatSnap.ok).toBe(false);

    // Drawer draws stroke 1 and saves snapshot
    const c2StrokeP = new Promise<{ id: string }>((r) => c2.once('draw:stroke_start', r));
    const s1Ack = await new Promise<ActionAck>((r) => {
      c1.emit(
        'draw:stroke_start',
        { id: 'stroke-1', tool: 'brush', color: '#000000', size: 8, point: { x: 20, y: 30 } },
        r,
      );
    });
    expect(s1Ack.ok).toBe(true);
    expect((await c2StrokeP).id).toBe('stroke-1');

    await new Promise<ActionAck>((r) => c1.emit('draw:stroke_end', { strokeId: 'stroke-1' }, r));

    const snapAck = await new Promise<ActionAck>((r) => {
      c1.emit('canvas:snapshot', { dataUrl: VALID_PNG_DATA_URL }, r);
    });
    expect(snapAck.ok).toBe(true);

    // Drawer applies fill AFTER snapshot
    await new Promise<ActionAck>((r) => {
      c1.emit('draw:fill', { color: '#EF4444', x: 100, y: 100 }, r);
    });

    // Guesser disconnects & rejoins -> receives snapshot + 1 trailing fill op
    c2.disconnect();
    const c2Re = createClient(url, { transports: ['websocket'] });
    sockets.push(c2Re);
    await new Promise<void>((r) => c2Re.on('connect', () => r()));

    const rejoinAck = await new Promise<RoomJoinAck>((resolve) => {
      c2Re.emit('room:rejoin', { code, sessionToken: joined.sessionToken }, resolve);
    });
    expect(rejoinAck.ok).toBe(true);
    expect(rejoinAck.canvasSync?.snapshotDataUrl).toBe(VALID_PNG_DATA_URL);
    expect(rejoinAck.canvasSync?.ops).toHaveLength(1);
    expect(rejoinAck.canvasSync?.ops[0].kind).toBe('fill');

    // Clear resets canvas across room
    const clearSyncP = new Promise<CanvasSyncPayload>((r) => c2Re.once('canvas:sync', r));
    await new Promise<ActionAck>((r) => c1.emit('canvas:clear', r));
    const cleared = await clearSyncP;
    expect(cleared.reason).toBe('clear');
    expect(cleared.snapshotDataUrl).toBeNull();
    expect(cleared.ops).toHaveLength(0);
  });
});
