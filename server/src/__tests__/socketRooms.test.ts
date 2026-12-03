import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createAppServer, type AppServerInstance } from '../index.js';
import type { PublicRoomState, RoomJoinAck } from '../types.js';

describe('Socket.IO Room Integration & Proxy Rate Limiting', () => {
  let server: AppServerInstance;
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    sockets.length = 0;
    await server?.close();
  });

  async function startServer(
    roomOptions?: Parameters<typeof createAppServer>[0],
    httpRateLimitOptions?: Parameters<typeof createAppServer>[1],
  ): Promise<string> {
    server = createAppServer(roomOptions, httpRateLimitOptions);
    await new Promise<void>((resolve, reject) => {
      server.httpServer.once('error', reject);
      server.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.httpServer.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    return `http://127.0.0.1:${port}`;
  }

  it('allows two clients to create, join, and sync settings over Socket.IO', async () => {
    const url = await startServer({ reconnectGraceMs: 200 });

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

  it('uses trust proxy and x-forwarded-for for Express and Socket.IO rate limiting', async () => {
    const url = await startServer(
      { createMaxPerWindow: 1, createWindowMs: 60_000 },
      { maxRequests: 2, windowMs: 60_000 },
    );

    expect(server.app.get('trust proxy')).toBe(1);

    // Socket.IO rate limit keyed by x-forwarded-for
    const c1 = createClient(url, {
      transports: ['polling', 'websocket'],
      extraHeaders: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
    });
    const c2 = createClient(url, {
      transports: ['polling', 'websocket'],
      extraHeaders: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
    });
    const c3 = createClient(url, {
      transports: ['polling', 'websocket'],
      extraHeaders: { 'x-forwarded-for': '203.0.113.20, 10.0.0.1' },
    });
    sockets.push(c1, c2, c3);

    await Promise.all([
      new Promise<void>((r) => c1.on('connect', () => r())),
      new Promise<void>((r) => c2.on('connect', () => r())),
      new Promise<void>((r) => c3.on('connect', () => r())),
    ]);

    const res1 = await new Promise<RoomJoinAck>((resolve) => {
      c1.emit('room:create', { nickname: 'ProxyOne', avatar: {} }, resolve);
    });
    const res2 = await new Promise<RoomJoinAck>((resolve) => {
      c2.emit('room:create', { nickname: 'ProxyTwo', avatar: {} }, resolve);
    });
    const res3 = await new Promise<RoomJoinAck>((resolve) => {
      c3.emit('room:create', { nickname: 'ProxyThree', avatar: {} }, resolve);
    });

    expect(res1.ok).toBe(true);
    expect(res2.ok).toBe(false);
    expect(res2.error).toContain('Too many rooms');
    expect(res3.ok).toBe(true);

    // Express API rate limit keyed by forwarded req.ip
    const roomCode = res1.room!.code;
    const f1 = await fetch(`${url}/api/rooms/${roomCode}`, {
      headers: { 'x-forwarded-for': '198.51.100.5' },
    });
    const f2 = await fetch(`${url}/api/rooms/${roomCode}`, {
      headers: { 'x-forwarded-for': '198.51.100.5' },
    });
    const f3 = await fetch(`${url}/api/rooms/${roomCode}`, {
      headers: { 'x-forwarded-for': '198.51.100.5' },
    });
    const fOtherIp = await fetch(`${url}/api/rooms/${roomCode}`, {
      headers: { 'x-forwarded-for': '198.51.100.99' },
    });

    expect(f1.status).toBe(200);
    expect(f2.status).toBe(200);
    expect(f3.status).toBe(429);
    expect(fOtherIp.status).toBe(200);
  });
});
