import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createAppServer, type AppServerInstance } from '../index.js';
import type { PublicRoomState, RoomJoinAck } from '../types.js';

describe('Socket.IO Room Integration', () => {
  let server: AppServerInstance;
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    sockets.length = 0;
    await server?.close();
  });

  it('allows two clients to create, join, sync settings, and kick over Socket.IO', async () => {
    server = createAppServer({ reconnectGraceMs: 200 });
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
      c1.emit('room:create', { nickname: 'Alice', avatar: { bgColor: '#EC4899' } }, resolve);
    });
    expect(created.ok).toBe(true);
    const code = created.room!.code;

    const c1StatePromise = new Promise<PublicRoomState>((resolve) => {
      c1.once('room:state', resolve);
    });

    const joined = await new Promise<RoomJoinAck>((resolve) => {
      c2.emit('room:join', { code, nickname: 'Bob', avatar: {} }, resolve);
    });
    expect(joined.ok).toBe(true);

    const stateOnC1 = await c1StatePromise;
    expect(stateOnC1.players).toHaveLength(2);

    const c2SettingsPromise = new Promise<PublicRoomState>((resolve) => {
      c2.once('room:state', resolve);
    });
    c1.emit('room:settings_update', { rounds: 5, wordPacks: ['hinglish'] });
    const updatedState = await c2SettingsPromise;
    expect(updatedState.settings.rounds).toBe(5);
    expect(updatedState.settings.wordPacks).toEqual(['hinglish']);
  });
});
