import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameEngine } from '../engine/GameEngine.js';
import { RoomManager } from '../engine/RoomManager.js';
import type { PublicRoomState, PublicTurnState } from '../types.js';

describe('GameEngine (fake timers & state machine)', () => {
  let roomManager: RoomManager;
  let engine: GameEngine;
  let roomStates: PublicRoomState[];
  let socketTurnStates: Map<string, PublicTurnState>;
  let hints: Array<{ wordMask: string; wordLengthCounts: number[] }>;
  let guesses: Array<{ playerId: string; nickname: string; points: number }>;

  beforeEach(() => {
    vi.useFakeTimers();
    roomStates = [];
    socketTurnStates = new Map();
    hints = [];
    guesses = [];

    roomManager = new RoomManager({
      reconnectGraceMs: 5_000,
      emptyRoomTtlMs: 5_000,
    });
    engine = new GameEngine(
      roomManager,
      {
        emitRoomState: (_code, state) => roomStates.push(state),
        emitTurnStateToSocket: (socketId, state) => socketTurnStates.set(socketId, state),
        emitHintReveal: (_code, payload) => hints.push(payload),
        emitGuessCorrect: (_code, payload) => guesses.push(payload),
        emitSystemNotice: () => {},
      },
      {
        wordSelectDurationMs: 10_000,
        turnEndDurationMs: 4_000,
        drawerLeftTurnEndMs: 2_000,
      },
    );
  });

  afterEach(() => {
    roomManager.dispose();
    vi.useRealTimers();
  });

  function setupThreePlayerRoom() {
    const p1 = roomManager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'Alice', avatar: {} });
    const code = p1.room!.code;
    roomManager.updateSettings('s1', {
      rounds: 2,
      drawTime: 60,
      wordChoices: 3,
      customWords: ['elephant', 'ice cream', 'samosa'],
      customWordsOnly: true,
    });
    const p2 = roomManager.joinRoom({ code, socketId: 's2', ip: '1.1.1.2', nickname: 'Bob', avatar: {} });
    const p3 = roomManager.joinRoom({ code, socketId: 's3', ip: '1.1.1.3', nickname: 'Carol', avatar: {} });
    const spec = roomManager.joinRoom({
      code,
      socketId: 's4',
      ip: '1.1.1.4',
      nickname: 'Watcher',
      avatar: {},
      asSpectator: true,
    });
    return { code, p1, p2, p3, spec };
  }

  it('strictly isolates secret words & choices per role during word_select and drawing', () => {
    const { code, p1, p2, spec } = setupThreePlayerRoom();

    const startRes = engine.startGame('s1');
    expect(startRes.ok).toBe(true);

    // Drawer s1 gets wordChoices; guessers s2/s3 and spectator s4 do NOT
    const drawerSelectView = socketTurnStates.get('s1')!;
    const guesserSelectView = socketTurnStates.get('s2')!;
    const specSelectView = socketTurnStates.get('s4')!;

    expect(drawerSelectView.phase).toBe('word_select');
    expect(drawerSelectView.wordChoices).toHaveLength(3);
    expect(guesserSelectView.wordChoices).toBeUndefined();
    expect(guesserSelectView.word).toBeUndefined();
    expect(specSelectView.wordChoices).toBeUndefined();
    expect(specSelectView.word).toBeUndefined();

    // Public room state also never contains secret words
    const latestRoom = roomStates[roomStates.length - 1];
    expect((latestRoom as unknown as Record<string, unknown>).currentTurn).toBeUndefined();
    expect((latestRoom as unknown as Record<string, unknown>).wordDeck).toBeUndefined();

    // Guesser cannot select a word
    expect(engine.selectWord('s2', drawerSelectView.wordChoices![0]).ok).toBe(false);

    // Drawer picks a word -> transitions to drawing
    const chosen = drawerSelectView.wordChoices![0];
    expect(engine.selectWord('s1', chosen).ok).toBe(true);

    const drawerDrawView = socketTurnStates.get('s1')!;
    const guesserDrawView = socketTurnStates.get('s2')!;
    const specDrawView = socketTurnStates.get('s4')!;

    expect(drawerDrawView.phase).toBe('drawing');
    expect(drawerDrawView.word).toBe(chosen);
    expect(guesserDrawView.word).toBeUndefined();
    expect(guesserDrawView.wordMask).toBeDefined();
    expect(specDrawView.word).toBeUndefined();
    expect(specDrawView.wordMask).toBe(guesserDrawView.wordMask);

    // On reconnect / getTurnStateForMember, guesser & spectator views still never leak word
    expect(engine.getTurnStateForMember(code, p2.playerId!)?.word).toBeUndefined();
    expect(engine.getTurnStateForMember(code, spec.playerId!)?.word).toBeUndefined();
    expect(engine.getTurnStateForMember(code, p1.playerId!)?.word).toBe(chosen);
  });

  it('auto-selects a word on word_select timeout and schedules capped progressive hints', () => {
    setupThreePlayerRoom();
    engine.startGame('s1');

    // Advance past 10s word_select timeout
    vi.advanceTimersByTime(10_000);
    const drawView = socketTurnStates.get('s2')!;
    expect(drawView.phase).toBe('drawing');
    expect(drawView.endsAt).toBe(Date.now() + 60_000);

    // Advance through 60s drawing phase -> hints fire before time_up
    vi.advanceTimersByTime(59_000);
    expect(hints.length).toBeGreaterThanOrEqual(2);
    for (const h of hints) {
      // Never reveals all letters
      expect(h.wordMask).toContain('_');
    }

    // Last second triggers time_up -> turn_end reveals word
    vi.advanceTimersByTime(1_000);
    const turnEndView = socketTurnStates.get('s2')!;
    expect(turnEndView.phase).toBe('turn_end');
    expect(turnEndView.endReason).toBe('time_up');
    expect(turnEndView.word).toBeTruthy();
  });

  it('awards time-decay + first-guess + drawer points and ends turn early when all guessers solve', () => {
    const { code, p1, p2, p3 } = setupThreePlayerRoom();
    engine.startGame('s1');

    const chosen = socketTurnStates.get('s1')!.wordChoices![0];
    engine.selectWord('s1', chosen);

    // Spectators and drawer cannot guess
    expect(engine.submitGuess('s4', chosen).ok).toBe(false);
    expect(engine.submitGuess('s1', chosen).ok).toBe(false);

    // Wrong guess does not score
    const wrong = engine.submitGuess('s2', 'wrongword');
    expect(wrong).toEqual({ ok: true, matched: false });

    // s2 guesses after 10s
    vi.advanceTimersByTime(10_000);
    const g1 = engine.submitGuess('s2', chosen);
    expect(g1).toEqual({ ok: true, matched: true });
    expect(guesses).toHaveLength(1);
    const s2Points = guesses[0].points;
    expect(s2Points).toBeGreaterThan(350); // includes +50 first guess bonus

    // Duplicate guess rejected
    expect(engine.submitGuess('s2', chosen).ok).toBe(false);

    // s3 guesses after 30s -> triggers all_guessed early turn_end
    vi.advanceTimersByTime(20_000);
    const g2 = engine.submitGuess('s3', chosen);
    expect(g2).toEqual({ ok: true, matched: true });

    const turnEndView = socketTurnStates.get('s1')!;
    expect(turnEndView.phase).toBe('turn_end');
    expect(turnEndView.endReason).toBe('all_guessed');
    expect(turnEndView.scoreDeltas?.[p1.playerId!]).toBeGreaterThan(0);
    expect(turnEndView.scoreDeltas?.[p2.playerId!]).toBe(s2Points);
    expect(turnEndView.scoreDeltas?.[p3.playerId!]).toBeLessThan(s2Points);

    const roomState = roomManager.getPublicRoomState(code)!;
    expect(roomState.players.find((p) => p.id === p1.playerId)?.score).toBe(
      turnEndView.scoreDeltas?.[p1.playerId!],
    );
  });

  it('skips turn cleanly when drawer disconnects during word_select or drawing without stuck timers', () => {
    setupThreePlayerRoom();
    engine.startGame('s1');

    // Drawer s1 disconnects during word_select
    roomManager.handleDisconnect('s1');
    const viewAfterDisconnect = socketTurnStates.get('s2')!;
    expect(viewAfterDisconnect.phase).toBe('turn_end');
    expect(viewAfterDisconnect.endReason).toBe('drawer_left');

    // After short drawerLeftTurnEndMs (2s), next drawer (s2) begins word_select cleanly
    vi.advanceTimersByTime(2_000);
    const nextTurnView = socketTurnStates.get('s2')!;
    expect(nextTurnView.phase).toBe('word_select');
    expect(nextTurnView.drawerNickname).toBe('Bob');

    // Bob selects a word, then leaves mid-drawing
    const bobWord = nextTurnView.wordChoices![0];
    engine.selectWord('s2', bobWord);
    expect(socketTurnStates.get('s3')!.phase).toBe('drawing');

    roomManager.leaveRoom('s2');
    // Only s3 left connected? Wait: s1 disconnected (grace 5s), s2 left -> only 1 connected player (s3)
    // GameEngine detects <2 connected active players -> skips/ends cleanly to game_end!
    vi.advanceTimersByTime(2_000);
    expect(socketTurnStates.get('s3')!.phase).toBe('game_end');
  });

  it('completes all rounds to game_end, supports returnToLobby, and clears all timers on destroy', () => {
    const { code } = setupThreePlayerRoom();
    roomManager.updateSettings('s1', { rounds: 2 });
    engine.startGame('s1');

    // Play 2 rounds * 3 players = 6 turns by advancing through word_select + drawing + turn_end
    for (let turn = 0; turn < 6; turn++) {
      const currentRoom = roomManager.getPublicRoomState(code)!;
      const drawerSocket =
        currentRoom.drawerId === currentRoom.players[0].id
          ? 's1'
          : currentRoom.drawerId === currentRoom.players[1].id
            ? 's2'
            : 's3';
      const choices = socketTurnStates.get(drawerSocket)!.wordChoices!;
      engine.selectWord(drawerSocket, choices[0]);

      // Complete drawing + turn_end
      vi.advanceTimersByTime(60_000);
      vi.advanceTimersByTime(4_000);
    }

    const endView = socketTurnStates.get('s1')!;
    expect(endView.phase).toBe('game_end');
    expect(endView.finalStandings).toHaveLength(3);

    // Host returns everyone to lobby
    expect(engine.returnToLobby('s2').ok).toBe(false);
    expect(engine.returnToLobby('s1').ok).toBe(true);
    expect(roomManager.getPublicRoomState(code)!.phase).toBe('lobby');

    // Start another game and destroy room mid-turn -> zero timers remain
    engine.startGame('s1');
    engine.selectWord('s1', socketTurnStates.get('s1')!.wordChoices![0]);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    roomManager.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
