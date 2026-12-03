import { buildWordPool, shuffleWords } from '../data/wordPacks.js';
import type {
  ActionAck,
  CanvasSyncPayload,
  GameHintPayload,
  InternalRoom,
  InternalTurn,
  PublicRoomState,
  PublicTurnState,
  TurnEndReason,
} from '../types.js';
import {
  buildPublicRoomState,
  buildPublicTurnState,
  buildWordMask,
  getViewerRoleForMember,
} from './publicView.js';
import type { RoomManager } from './RoomManager.js';

export interface GameEngineCallbacks {
  emitRoomState: (roomCode: string, state: PublicRoomState) => void;
  emitTurnStateToSocket: (socketId: string, state: PublicTurnState) => void;
  emitHintReveal: (roomCode: string, payload: GameHintPayload) => void;
  emitGuessCorrect: (
    roomCode: string,
    payload: { playerId: string; nickname: string; points: number; totalScore: number },
  ) => void;
  emitSystemNotice: (roomCode: string, text: string) => void;
  emitCanvasSync?: (roomCode: string, payload: CanvasSyncPayload) => void;
}

export interface GameEngineOptions {
  wordSelectDurationMs?: number;
  turnEndDurationMs?: number;
  drawerLeftTurnEndMs?: number;
}

export class GameEngine {
  private readonly wordSelectDurationMs: number;
  private readonly turnEndDurationMs: number;
  private readonly drawerLeftTurnEndMs: number;

  constructor(
    private readonly roomManager: RoomManager,
    private readonly callbacks: GameEngineCallbacks,
    options: GameEngineOptions = {},
  ) {
    this.wordSelectDurationMs = options.wordSelectDurationMs ?? 15_000;
    this.turnEndDurationMs = options.turnEndDurationMs ?? 5_000;
    this.drawerLeftTurnEndMs = options.drawerLeftTurnEndMs ?? 3_000;

    this.roomManager.setHooks({
      onRoomDestroyed: (room) => this.clearRoomTimers(room),
      onMemberDisconnected: ({ roomCode, playerId }) =>
        this.handleMemberDisconnected(roomCode, playerId),
      onPlayerRemoved: ({ roomCode, playerId }) =>
        this.handleMemberRemoved(roomCode, playerId),
    });
  }

  getTurnStateForMember(roomCode: string, memberId: string): PublicTurnState | null {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) return null;
    const role = getViewerRoleForMember(room, memberId);
    return buildPublicTurnState(room, role);
  }

  getCanvasSyncForRoom(roomCode: string): CanvasSyncPayload | null {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) return null;
    if (room.phase !== 'drawing' && room.phase !== 'turn_end') return null;
    return room.canvasHistory.getSyncPayload('sync');
  }

  authorizeDrawerCanvasOp(
    socketId: string,
  ): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const binding = this.roomManager.getSocketBinding(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.roomManager.getInternalRoom(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.phase !== 'drawing' || !room.currentTurn) {
      return { ok: false, error: 'Canvas can only be modified during the drawing phase.' };
    }
    if (room.currentTurn.drawerId !== binding.playerId) {
      return { ok: false, error: 'Only the current drawer can draw on the canvas.' };
    }
    return { ok: true, room };
  }

  startGame(socketId: string): ActionAck {
    const binding = this.roomManager.getSocketBinding(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.roomManager.getInternalRoom(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== binding.playerId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Game has already started.' };
    }

    const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
    if (connectedPlayers.length < 2) {
      return { ok: false, error: 'At least 2 connected players are required to start.' };
    }

    this.clearRoomTimers(room);
    for (const p of room.players.values()) {
      p.score = 0;
      p.hasGuessed = false;
    }

    room.round = 1;
    room.totalRounds = room.settings.rounds;
    room.turnOrder = Array.from(room.players.keys());
    room.turnIndex = 0;
    room.wordDeck = shuffleWords(
      buildWordPool(
        room.settings.wordPacks,
        room.settings.customWords,
        room.settings.customWordsOnly,
      ),
    );
    room.currentTurn = null;

    this.advanceToNextTurn(room);
    return { ok: true };
  }

  selectWord(socketId: string, rawWord: unknown): ActionAck {
    if (typeof rawWord !== 'string') return { ok: false, error: 'Invalid word.' };
    const binding = this.roomManager.getSocketBinding(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.roomManager.getInternalRoom(binding.roomCode);
    if (!room || room.phase !== 'word_select' || !room.currentTurn) {
      return { ok: false, error: 'Word selection is not active.' };
    }
    if (room.currentTurn.drawerId !== binding.playerId) {
      return { ok: false, error: 'Only the active drawer can select a word.' };
    }

    const chosen = room.currentTurn.wordChoices.find(
      (w) => w.toLowerCase() === rawWord.trim().toLowerCase(),
    );
    if (!chosen) {
      return { ok: false, error: 'Word must be one of the offered choices.' };
    }

    this.beginDrawingPhase(room, chosen);
    return { ok: true };
  }

  submitGuess(
    socketId: string,
    rawGuess: unknown,
  ): { ok: true; matched: boolean } | { ok: false; error: string } {
    if (typeof rawGuess !== 'string') return { ok: false, error: 'Invalid guess.' };
    const binding = this.roomManager.getSocketBinding(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.roomManager.getInternalRoom(binding.roomCode);
    if (!room || room.phase !== 'drawing' || !room.currentTurn?.word) {
      return { ok: false, error: 'Guessing is not active right now.' };
    }

    const player = room.players.get(binding.playerId);
    if (!player || player.isSpectator) {
      return { ok: false, error: 'Spectators cannot submit guesses.' };
    }
    if (player.id === room.currentTurn.drawerId) {
      return { ok: false, error: 'The drawer cannot guess their own word.' };
    }
    if (player.hasGuessed) {
      return { ok: false, error: 'You have already guessed the word.' };
    }

    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();

    if (normalize(rawGuess) !== normalize(room.currentTurn.word)) {
      return { ok: true, matched: false };
    }

    const now = Date.now();
    const totalMs = Math.max(1000, room.settings.drawTime * 1000);
    const remainingMs = Math.max(0, room.currentTurn.endsAt - now);
    const timeRatio = Math.min(1, remainingMs / totalMs);
    const firstGuessBonus = room.currentTurn.guessOrder.length === 0 ? 50 : 0;
    const points = 100 + Math.round(350 * timeRatio) + firstGuessBonus;
    const elapsedMs = Math.max(0, now - (room.currentTurn.startedAt ?? now));

    player.hasGuessed = true;
    player.score += points;
    room.currentTurn.scoreDeltas[player.id] =
      (room.currentTurn.scoreDeltas[player.id] ?? 0) + points;
    room.currentTurn.guessOrder.push({
      playerId: player.id,
      nickname: player.nickname,
      points,
      timeMs: elapsedMs,
    });

    this.callbacks.emitGuessCorrect(room.code, {
      playerId: player.id,
      nickname: player.nickname,
      points,
      totalScore: player.score,
    });
    this.callbacks.emitRoomState(room.code, buildPublicRoomState(room));

    if (this.haveAllEligibleGuessersSolved(room)) {
      this.endTurn(room, 'all_guessed');
    }

    return { ok: true, matched: true };
  }

  returnToLobby(socketId: string): ActionAck {
    const binding = this.roomManager.getSocketBinding(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.roomManager.getInternalRoom(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== binding.playerId) {
      return { ok: false, error: 'Only the host can return to the lobby.' };
    }
    if (room.phase !== 'game_end') {
      return { ok: false, error: 'Game is not finished yet.' };
    }

    this.clearRoomTimers(room);
    room.canvasHistory.reset();
    room.phase = 'lobby';
    room.round = 0;
    room.currentTurn = null;
    room.turnOrder = [];
    room.turnIndex = 0;
    for (const p of room.players.values()) {
      p.score = 0;
      p.hasGuessed = false;
    }

    this.callbacks.emitRoomState(room.code, buildPublicRoomState(room));
    return { ok: true };
  }

  clearRoomTimers(room: InternalRoom): void {
    const turn = room.currentTurn;
    if (!turn) return;
    if (turn.phaseTimer) {
      clearTimeout(turn.phaseTimer);
      turn.phaseTimer = null;
    }
    for (const t of turn.hintTimers) {
      clearTimeout(t);
    }
    turn.hintTimers = [];
  }

  private handleMemberDisconnected(roomCode: string, memberId: string): void {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) return;
    if (room.phase === 'lobby' || room.phase === 'game_end') return;

    if (
      (room.phase === 'word_select' || room.phase === 'drawing') &&
      room.currentTurn?.drawerId === memberId
    ) {
      this.callbacks.emitSystemNotice(
        room.code,
        `${room.currentTurn.drawerNickname} disconnected — skipping turn.`,
      );
      this.endTurn(room, 'drawer_left');
    }
  }

  private handleMemberRemoved(roomCode: string, memberId: string): void {
    const room = this.roomManager.getInternalRoom(roomCode);
    if (!room) return;
    if (room.phase === 'lobby' || room.phase === 'game_end') return;

    const connectedActive = Array.from(room.players.values()).filter((p) => p.connected);

    if (room.phase === 'word_select' || room.phase === 'drawing') {
      if (room.currentTurn?.drawerId === memberId) {
        this.callbacks.emitSystemNotice(
          room.code,
          `${room.currentTurn.drawerNickname} left — skipping turn.`,
        );
        this.endTurn(room, 'drawer_left');
        return;
      }

      if (connectedActive.length < 2) {
        this.finishGame(room);
        return;
      }

      if (room.phase === 'drawing' && this.haveAllEligibleGuessersSolved(room)) {
        this.endTurn(room, 'all_guessed');
      }
      return;
    }

    if (room.phase === 'turn_end' && connectedActive.length < 2) {
      this.finishGame(room);
    }
  }

  private advanceToNextTurn(room: InternalRoom): void {
    this.clearRoomTimers(room);

    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    if (connectedCount < 2) {
      this.finishGame(room);
      return;
    }

    let drawer = this.pickNextDrawer(room);
    if (!drawer) {
      room.round += 1;
      if (room.round > room.totalRounds) {
        this.finishGame(room);
        return;
      }
      room.turnOrder = Array.from(room.players.values())
        .filter((p) => p.connected)
        .map((p) => p.id);
      room.turnIndex = 0;
      drawer = this.pickNextDrawer(room);
    }

    if (!drawer) {
      this.finishGame(room);
      return;
    }

    for (const p of room.players.values()) {
      p.hasGuessed = false;
    }

    const wordChoices = this.drawWordChoices(room, room.settings.wordChoices);
    const endsAt = Date.now() + this.wordSelectDurationMs;

    const turn: InternalTurn = {
      drawerId: drawer.id,
      drawerNickname: drawer.nickname,
      wordChoices,
      word: null,
      revealedIndices: new Set(),
      startedAt: null,
      endsAt,
      guessOrder: [],
      scoreDeltas: {},
      endReason: null,
      phaseTimer: null,
      hintTimers: [],
    };

    room.phase = 'word_select';
    room.currentTurn = turn;
    const clearedSync = room.canvasHistory.clear();
    this.callbacks.emitCanvasSync?.(room.code, clearedSync);

    turn.phaseTimer = setTimeout(() => {
      if (room.phase === 'word_select' && room.currentTurn === turn) {
        const fallback =
          turn.wordChoices[Math.floor(Math.random() * turn.wordChoices.length)] ??
          turn.wordChoices[0];
        if (fallback) {
          this.beginDrawingPhase(room, fallback);
        }
      }
    }, this.wordSelectDurationMs);
    turn.phaseTimer.unref?.();

    this.broadcastRoomAndTurnStates(room);
  }

  private beginDrawingPhase(room: InternalRoom, chosenWord: string): void {
    const turn = room.currentTurn;
    if (!turn) return;

    this.clearRoomTimers(room);

    const drawDurationMs = room.settings.drawTime * 1000;
    const now = Date.now();
    turn.word = chosenWord;
    turn.startedAt = now;
    turn.endsAt = now + drawDurationMs;
    turn.revealedIndices.clear();
    room.phase = 'drawing';
    const clearedSync = room.canvasHistory.clear();
    this.callbacks.emitCanvasSync?.(room.code, clearedSync);

    turn.phaseTimer = setTimeout(() => {
      if (room.phase === 'drawing' && room.currentTurn === turn) {
        this.endTurn(room, 'time_up');
      }
    }, drawDurationMs);
    turn.phaseTimer.unref?.();

    if (room.settings.hintsEnabled) {
      this.scheduleHints(room, turn, chosenWord, drawDurationMs);
    }

    this.broadcastRoomAndTurnStates(room);
  }

  private scheduleHints(
    room: InternalRoom,
    turn: InternalTurn,
    word: string,
    drawDurationMs: number,
  ): void {
    const letterIndices: number[] = [];
    for (let i = 0; i < word.length; i++) {
      if (/[a-zA-Z0-9]/.test(word[i])) {
        letterIndices.push(i);
      }
    }

    const maxReveals =
      letterIndices.length >= 3 ? Math.min(Math.floor(letterIndices.length * 0.45), 4) : 0;
    if (maxReveals <= 0) return;

    const fractionSchedule =
      maxReveals === 1
        ? [0.5]
        : maxReveals === 2
          ? [0.45, 0.72]
          : maxReveals === 3
            ? [0.4, 0.62, 0.8]
            : [0.35, 0.55, 0.72, 0.86];

    for (let i = 0; i < maxReveals; i++) {
      const delayMs = Math.round(drawDurationMs * fractionSchedule[i]);
      const timer = setTimeout(() => {
        if (room.phase !== 'drawing' || room.currentTurn !== turn || !turn.word) return;
        const remaining = letterIndices.filter((idx) => !turn.revealedIndices.has(idx));
        if (remaining.length === 0) return;
        const pick = remaining[Math.floor(Math.random() * remaining.length)];
        turn.revealedIndices.add(pick);

        const payload = buildWordMask(turn.word, turn.revealedIndices);
        this.callbacks.emitHintReveal(room.code, payload);
      }, delayMs);
      timer.unref?.();
      turn.hintTimers.push(timer);
    }
  }

  private endTurn(room: InternalRoom, reason: TurnEndReason): void {
    const turn = room.currentTurn;
    if (!turn) return;

    this.clearRoomTimers(room);

    if (reason !== 'drawer_left' && !turn.word) {
      turn.word = turn.wordChoices[0] ?? '';
    }

    if (reason !== 'drawer_left' && turn.guessOrder.length > 0) {
      const drawer = room.players.get(turn.drawerId);
      if (drawer) {
        const eligibleCount = Math.max(
          1,
          Array.from(room.players.values()).filter((p) => p.id !== turn.drawerId && p.connected)
            .length,
        );
        const totalMs = Math.max(1000, room.settings.drawTime * 1000);
        const avgRemainingRatio =
          turn.guessOrder.reduce((acc, g) => acc + Math.max(0, 1 - g.timeMs / totalMs), 0) /
          turn.guessOrder.length;
        const drawerPoints = Math.round(
          150 * Math.min(1, turn.guessOrder.length / eligibleCount) + 150 * avgRemainingRatio,
        );
        drawer.score += drawerPoints;
        turn.scoreDeltas[drawer.id] = (turn.scoreDeltas[drawer.id] ?? 0) + drawerPoints;
      }
    }

    const delayMs =
      reason === 'drawer_left' ? this.drawerLeftTurnEndMs : this.turnEndDurationMs;
    turn.endReason = reason;
    turn.endsAt = Date.now() + delayMs;
    room.phase = 'turn_end';

    turn.phaseTimer = setTimeout(() => {
      if (room.phase === 'turn_end' && room.currentTurn === turn) {
        this.advanceToNextTurn(room);
      }
    }, delayMs);
    turn.phaseTimer.unref?.();

    this.broadcastRoomAndTurnStates(room);
  }

  private finishGame(room: InternalRoom): void {
    this.clearRoomTimers(room);
    room.canvasHistory.reset();
    room.phase = 'game_end';
    room.currentTurn = null;
    this.broadcastRoomAndTurnStates(room);
  }

  private broadcastRoomAndTurnStates(room: InternalRoom): void {
    this.callbacks.emitRoomState(room.code, buildPublicRoomState(room));

    for (const player of room.players.values()) {
      if (!player.connected || !player.socketId) continue;
      const role = getViewerRoleForMember(room, player.id);
      const turnState = buildPublicTurnState(room, role);
      if (turnState) {
        this.callbacks.emitTurnStateToSocket(player.socketId, turnState);
      }
    }

    for (const spectator of room.spectators.values()) {
      if (!spectator.connected || !spectator.socketId) continue;
      const turnState = buildPublicTurnState(room, 'spectator');
      if (turnState) {
        this.callbacks.emitTurnStateToSocket(spectator.socketId, turnState);
      }
    }
  }

  private pickNextDrawer(room: InternalRoom) {
    while (room.turnIndex < room.turnOrder.length) {
      const candidateId = room.turnOrder[room.turnIndex];
      room.turnIndex += 1;
      const candidate = room.players.get(candidateId);
      if (candidate && candidate.connected) {
        return candidate;
      }
    }
    return null;
  }

  private drawWordChoices(room: InternalRoom, count: number): string[] {
    if (room.wordDeck.length < count) {
      const fresh = shuffleWords(
        buildWordPool(
          room.settings.wordPacks,
          room.settings.customWords,
          room.settings.customWordsOnly,
        ),
      );
      room.wordDeck.push(...fresh);
    }
    return room.wordDeck.splice(0, count);
  }

  private haveAllEligibleGuessersSolved(room: InternalRoom): boolean {
    const drawerId = room.currentTurn?.drawerId;
    const eligible = Array.from(room.players.values()).filter(
      (p) => p.connected && p.id !== drawerId,
    );
    return eligible.length > 0 && eligible.every((p) => p.hasGuessed);
  }
}
