import { afterEach, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import { createAppServer, type AppServerInstance } from '../index.js';
import type { ActionAck, PublicTurnState, RoomJoinAck } from '../types.js';

describe('Socket.IO Game Loop Integration', () => {
  let server: AppServerInstance;
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets) {
      s.disconnect();
    }
    sockets.length = 0;
    await server?.close();
  });

  it('runs a turn over Socket.IO without leaking secret word to guessers, spectators, or reconnects', async () => {
    server = createAppServer(
      { reconnectGraceMs: 2_000 },
      undefined,
      { wordSelectDurationMs: 5_000, turnEndDurationMs: 2_000 },
    );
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
    expect(joined.ok).toBe(true);

    // Start game -> listen for per-role turn states
    const c1SelectP = new Promise<PublicTurnState>((r) => c1.once('game:turn_state', r));
    const c2SelectP = new Promise<PublicTurnState>((r) => c2.once('game:turn_state', r));
    const startAck = await new Promise<ActionAck>((r) => c1.emit('game:start', r));
    expect(startAck.ok).toBe(true);

    const [t1Select, t2Select] = await Promise.all([c1SelectP, c2SelectP]);
    expect(t1Select.phase).toBe('word_select');
    expect(t1Select.wordChoices).toHaveLength(3);
    expect(t2Select.wordChoices).toBeUndefined();
    expect(t2Select.word).toBeUndefined();

    // Drawer selects first word
    const secretWord = t1Select.wordChoices![0];
    const c1DrawP = new Promise<PublicTurnState>((r) => c1.once('game:turn_state', r));
    const c2DrawP = new Promise<PublicTurnState>((r) => c2.once('game:turn_state', r));
    c1.emit('game:select_word', { word: secretWord });

    const [t1Draw, t2Draw] = await Promise.all([c1DrawP, c2DrawP]);
    expect(t1Draw.word).toBe(secretWord);
    expect(t2Draw.word).toBeUndefined();
    expect(t2Draw.wordMask).toContain('_');

    // Late spectator joins mid-turn -> never receives secret word
    const c3 = createClient(url, { transports: ['websocket'] });
    sockets.push(c3);
    await new Promise<void>((r) => c3.on('connect', () => r()));
    const specJoin = await new Promise<RoomJoinAck>((resolve) => {
      c3.emit('room:join', { code, nickname: 'Spec', avatar: {} }, resolve);
    });
    expect(specJoin.ok).toBe(true);
    expect(specJoin.isSpectator).toBe(true);
    expect(specJoin.turnState?.phase).toBe('drawing');
    expect(specJoin.turnState?.word).toBeUndefined();
    expect(specJoin.turnState?.wordMask).toBe(t2Draw.wordMask);

    // Guesser reconnects via room:rejoin -> never receives secret word
    c2.disconnect();
    const c2Re = createClient(url, { transports: ['websocket'] });
    sockets.push(c2Re);
    await new Promise<void>((r) => c2Re.on('connect', () => r()));
    const rejoinAck = await new Promise<RoomJoinAck>((resolve) => {
      c2Re.emit('room:rejoin', { code, sessionToken: joined.sessionToken }, resolve);
    });
    expect(rejoinAck.ok).toBe(true);
    expect(rejoinAck.turnState?.word).toBeUndefined();
    expect(rejoinAck.turnState?.wordMask).toBe(t2Draw.wordMask);

    // Guesser solves word -> triggers turn_end and reveals word
    const c2TurnEndP = new Promise<PublicTurnState>((r) => c2Re.once('game:turn_state', r));
    const guessAck = await new Promise<{ ok: boolean; matched?: boolean }>((r) => {
      c2Re.emit('game:guess', { text: secretWord }, r);
    });
    expect(guessAck.ok).toBe(true);
    expect(guessAck.matched).toBe(true);

    const t2End = await c2TurnEndP;
    expect(t2End.phase).toBe('turn_end');
    expect(t2End.word).toBe(secretWord);
    expect(t2End.endReason).toBe('all_guessed');
  });
});
