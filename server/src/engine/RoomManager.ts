import crypto from 'node:crypto';
import {
  EMPTY_ROOM_TTL_MS,
  GLOBAL_MAX_ROOMS,
  MAX_SPECTATORS_PER_ROOM,
  RECONNECT_GRACE_MS,
  ROOM_CODE_CHARS,
  ROOM_CODE_LENGTH,
  ROOM_CREATE_RATE_LIMIT,
  VOTE_KICK_DURATION_MS,
} from '../config/constants.js';
import type {
  AvatarConfig,
  InternalPlayer,
  InternalRoom,
  PublicRoomState,
  RoomJoinAck,
} from '../types.js';
import { sanitizeNickname } from '../utils/profanityFilter.js';
import {
  createDefaultSettings,
  mergeRoomSettings,
  sanitizeAvatar,
  SlidingWindowRateLimiter,
} from '../socket/validation.js';
import { CanvasHistory } from './CanvasHistory.js';
import { buildPublicRoomState } from './publicView.js';

export interface RoomManagerOptions {
  globalMaxRooms?: number;
  maxSpectatorsPerRoom?: number;
  reconnectGraceMs?: number;
  emptyRoomTtlMs?: number;
  voteKickDurationMs?: number;
  createMaxPerWindow?: number;
  createWindowMs?: number;
  onRoomUpdated?: (room: PublicRoomState) => void;
  onRoomDestroyed?: (room: InternalRoom) => void;
  onMemberDisconnected?: (info: { roomCode: string; playerId: string }) => void;
  onPlayerRemoved?: (info: {
    roomCode: string;
    playerId: string;
    socketId: string;
    nickname: string;
    reason: 'left' | 'timeout' | 'kicked' | 'vote_kicked';
  }) => void;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private readonly createLimiter: SlidingWindowRateLimiter;

  private readonly globalMaxRooms: number;
  private readonly maxSpectatorsPerRoom: number;
  private readonly reconnectGraceMs: number;
  private readonly emptyRoomTtlMs: number;
  private readonly voteKickDurationMs: number;
  private onRoomUpdated?: (room: PublicRoomState) => void;
  private onRoomDestroyed?: (room: InternalRoom) => void;
  private onMemberDisconnected?: (info: { roomCode: string; playerId: string }) => void;
  private onPlayerRemoved?: RoomManagerOptions['onPlayerRemoved'];

  constructor(options: RoomManagerOptions = {}) {
    this.globalMaxRooms = options.globalMaxRooms ?? GLOBAL_MAX_ROOMS;
    this.maxSpectatorsPerRoom = options.maxSpectatorsPerRoom ?? MAX_SPECTATORS_PER_ROOM;
    this.reconnectGraceMs = options.reconnectGraceMs ?? RECONNECT_GRACE_MS;
    this.emptyRoomTtlMs = options.emptyRoomTtlMs ?? EMPTY_ROOM_TTL_MS;
    this.voteKickDurationMs = options.voteKickDurationMs ?? VOTE_KICK_DURATION_MS;
    this.createLimiter = new SlidingWindowRateLimiter(
      options.createMaxPerWindow ?? ROOM_CREATE_RATE_LIMIT.maxRequests,
      options.createWindowMs ?? ROOM_CREATE_RATE_LIMIT.windowMs,
    );
    this.onRoomUpdated = options.onRoomUpdated;
    this.onRoomDestroyed = options.onRoomDestroyed;
    this.onMemberDisconnected = options.onMemberDisconnected;
    this.onPlayerRemoved = options.onPlayerRemoved;
  }

  setHooks(hooks: {
    onRoomDestroyed?: (room: InternalRoom) => void;
    onMemberDisconnected?: (info: { roomCode: string; playerId: string }) => void;
    onPlayerRemoved?: RoomManagerOptions['onPlayerRemoved'];
  }): void {
    if (hooks.onRoomDestroyed) this.onRoomDestroyed = hooks.onRoomDestroyed;
    if (hooks.onMemberDisconnected) this.onMemberDisconnected = hooks.onMemberDisconnected;
    if (hooks.onPlayerRemoved) {
      const prev = this.onPlayerRemoved;
      const next = hooks.onPlayerRemoved;
      this.onPlayerRemoved = (info) => {
        prev?.(info);
        next(info);
      };
    }
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getInternalRoom(code: string): InternalRoom | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getSocketBinding(socketId: string): { roomCode: string; playerId: string } | undefined {
    return this.socketToRoom.get(socketId);
  }

  getPublicRoomState(code: string): PublicRoomState | null {
    const room = this.rooms.get(code.toUpperCase());
    return room ? buildPublicRoomState(room) : null;
  }

  createRoom(params: {
    socketId: string;
    ip: string;
    nickname: unknown;
    avatar: unknown;
    now?: number;
  }): RoomJoinAck {
    if (this.rooms.size >= this.globalMaxRooms) {
      return { ok: false, error: 'Server room capacity reached. Please try again later.' };
    }

    if (!this.createLimiter.consume(params.ip, params.now)) {
      return {
        ok: false,
        error: 'Too many rooms created recently from your connection. Please wait a minute.',
      };
    }

    const nickCheck = sanitizeNickname(params.nickname);
    if (!nickCheck.ok) {
      return { ok: false, error: nickCheck.error };
    }

    this.leaveRoom(params.socketId);

    const code = this.generateUniqueCode();
    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const avatar: AvatarConfig = sanitizeAvatar(params.avatar);

    const hostPlayer: InternalPlayer = {
      id: playerId,
      socketId: params.socketId,
      sessionToken,
      ip: params.ip,
      nickname: nickCheck.value,
      avatar,
      score: 0,
      isHost: true,
      isSpectator: false,
      connected: true,
      hasGuessed: false,
      disconnectTimer: null,
    };

    const settings = createDefaultSettings();
    const room: InternalRoom = {
      code,
      phase: 'lobby',
      hostId: playerId,
      players: new Map([[playerId, hostPlayer]]),
      spectators: new Map(),
      kickedIps: new Set(),
      kickedSessionTokens: new Set(),
      settings,
      voteKick: null,
      round: 0,
      totalRounds: settings.rounds,
      turnOrder: [],
      turnIndex: 0,
      wordDeck: [],
      currentTurn: null,
      canvasHistory: new CanvasHistory(),
      createdAt: Date.now(),
      cleanupTimer: null,
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(params.socketId, { roomCode: code, playerId });

    return {
      ok: true,
      playerId,
      sessionToken,
      isSpectator: false,
      room: buildPublicRoomState(room),
    };
  }

  joinRoom(params: {
    code: unknown;
    socketId: string;
    ip: string;
    nickname: unknown;
    avatar: unknown;
    asSpectator?: boolean;
  }): RoomJoinAck {
    if (typeof params.code !== 'string') {
      return { ok: false, error: 'Invalid room code.' };
    }
    const normalizedCode = params.code.trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: 'Room not found. Check the code and try again.' };
    }

    if (room.kickedIps.has(params.ip)) {
      return { ok: false, error: 'You were removed from this room.' };
    }

    const nickCheck = sanitizeNickname(params.nickname);
    if (!nickCheck.ok) {
      return { ok: false, error: nickCheck.error };
    }

    const wantSpectator = Boolean(params.asSpectator);
    const roomIsFull = room.players.size >= room.settings.maxPlayers;
    const gameInProgress = room.phase !== 'lobby';
    const joinAsSpectator = wantSpectator || roomIsFull || gameInProgress;

    if (joinAsSpectator) {
      if (!room.settings.allowSpectators) {
        if (wantSpectator) {
          return { ok: false, error: 'Spectator mode is disabled in this room.' };
        }
        return {
          ok: false,
          error: roomIsFull ? 'Room is full.' : 'Game is already in progress.',
        };
      }
      if (room.spectators.size >= this.maxSpectatorsPerRoom) {
        return { ok: false, error: 'Spectator capacity reached for this room.' };
      }
    }

    this.leaveRoom(params.socketId);
    this.cancelCleanupTimer(room);

    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');
    const uniqueNickname = this.disambiguateNickname(room, nickCheck.value);
    const avatar = sanitizeAvatar(params.avatar);

    const member: InternalPlayer = {
      id: playerId,
      socketId: params.socketId,
      sessionToken,
      ip: params.ip,
      nickname: uniqueNickname,
      avatar,
      score: 0,
      isHost: false,
      isSpectator: joinAsSpectator,
      connected: true,
      hasGuessed: false,
      disconnectTimer: null,
    };

    if (joinAsSpectator) {
      room.spectators.set(playerId, member);
    } else {
      room.players.set(playerId, member);
    }

    this.socketToRoom.set(params.socketId, { roomCode: room.code, playerId });

    return {
      ok: true,
      playerId,
      sessionToken,
      isSpectator: joinAsSpectator,
      room: buildPublicRoomState(room),
    };
  }

  rejoinRoom(params: {
    code: unknown;
    sessionToken: unknown;
    socketId: string;
    ip: string;
  }): RoomJoinAck {
    if (typeof params.code !== 'string' || typeof params.sessionToken !== 'string') {
      return { ok: false, error: 'Invalid session credentials.' };
    }
    const normalizedCode = params.code.trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: 'Room no longer exists.' };
    }
    if (room.kickedSessionTokens.has(params.sessionToken) || room.kickedIps.has(params.ip)) {
      return { ok: false, error: 'You were removed from this room.' };
    }

    const member = this.findMemberByToken(room, params.sessionToken);
    if (!member) {
      return { ok: false, error: 'Session expired. Please join the room again.' };
    }

    if (member.socketId && member.socketId !== params.socketId) {
      this.socketToRoom.delete(member.socketId);
    }
    if (member.disconnectTimer) {
      clearTimeout(member.disconnectTimer);
      member.disconnectTimer = null;
    }
    this.cancelCleanupTimer(room);

    member.socketId = params.socketId;
    member.ip = params.ip;
    member.connected = true;
    this.socketToRoom.set(params.socketId, { roomCode: room.code, playerId: member.id });

    return {
      ok: true,
      playerId: member.id,
      sessionToken: member.sessionToken,
      isSpectator: member.isSpectator,
      room: buildPublicRoomState(room),
    };
  }

  updateSettings(
    socketId: string,
    patch: unknown,
  ): { ok: true; room: PublicRoomState } | { ok: false; error: string } {
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== binding.playerId) {
      return { ok: false, error: 'Only the host can change room settings.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Settings can only be changed in the lobby.' };
    }

    const next = mergeRoomSettings(room.settings, patch);
    if (next.maxPlayers < room.players.size) {
      next.maxPlayers = room.players.size;
    }
    room.settings = next;
    room.totalRounds = next.rounds;

    return { ok: true, room: buildPublicRoomState(room) };
  }

  hostKickPlayer(
    socketId: string,
    targetId: unknown,
  ):
    | { ok: true; room: PublicRoomState; targetSocketId: string; targetNickname: string }
    | { ok: false; error: string } {
    if (typeof targetId !== 'string') {
      return { ok: false, error: 'Invalid target player.' };
    }
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== binding.playerId) {
      return { ok: false, error: 'Only the host can kick players.' };
    }
    if (targetId === binding.playerId) {
      return { ok: false, error: 'You cannot kick yourself.' };
    }

    const target = room.players.get(targetId) ?? room.spectators.get(targetId);
    if (!target) {
      return { ok: false, error: 'Player not found in this room.' };
    }

    const targetSocketId = target.socketId;
    const targetNickname = target.nickname;
    this.removeMember(room, targetId, 'kicked', true);

    return {
      ok: true,
      room: buildPublicRoomState(room),
      targetSocketId,
      targetNickname,
    };
  }

  castVoteKick(
    socketId: string,
    targetId: unknown,
  ):
    | {
        ok: true;
        room: PublicRoomState;
        kicked: boolean;
        targetSocketId?: string;
        targetNickname?: string;
      }
    | { ok: false; error: string } {
    if (typeof targetId !== 'string') {
      return { ok: false, error: 'Invalid target player.' };
    }
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(binding.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };

    const voter = room.players.get(binding.playerId);
    if (!voter || voter.isSpectator) {
      return { ok: false, error: 'Only active players can vote to kick.' };
    }
    if (targetId === voter.id) {
      return { ok: false, error: 'You cannot vote to kick yourself.' };
    }

    const target = room.players.get(targetId);
    if (!target) {
      return { ok: false, error: 'Target must be an active player in the room.' };
    }

    if (room.players.size < 3) {
      return { ok: false, error: 'Vote-kick requires at least 3 active players in the room.' };
    }

    if (room.voteKick && room.voteKick.targetId !== targetId) {
      return {
        ok: false,
        error: `A vote-kick is already in progress for ${room.voteKick.targetNickname}.`,
      };
    }

    const nonTargetCount = room.players.size - 1;
    const requiredVotes = Math.max(2, Math.floor(nonTargetCount / 2) + 1);

    if (!room.voteKick) {
      const expiresAt = Date.now() + this.voteKickDurationMs;
      const timer = setTimeout(() => {
        if (room.voteKick && room.voteKick.targetId === targetId) {
          room.voteKick = null;
          this.onRoomUpdated?.(buildPublicRoomState(room));
        }
      }, this.voteKickDurationMs);
      timer.unref?.();

      room.voteKick = {
        targetId,
        targetNickname: target.nickname,
        initiatedById: voter.id,
        voterIds: [voter.id],
        requiredVotes,
        expiresAt,
        timer,
      };
    } else {
      if (room.voteKick.voterIds.includes(voter.id)) {
        return { ok: false, error: 'You already voted to kick this player.' };
      }
      room.voteKick.voterIds.push(voter.id);
      room.voteKick.requiredVotes = requiredVotes;
    }

    if (room.voteKick.voterIds.length >= requiredVotes) {
      const targetSocketId = target.socketId;
      const targetNickname = target.nickname;
      this.clearVoteKick(room);
      this.removeMember(room, targetId, 'vote_kicked', true);
      return {
        ok: true,
        kicked: true,
        targetSocketId,
        targetNickname,
        room: buildPublicRoomState(room),
      };
    }

    return {
      ok: true,
      kicked: false,
      room: buildPublicRoomState(room),
    };
  }

  handleDisconnect(socketId: string): PublicRoomState | null {
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return null;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(binding.roomCode);
    if (!room) return null;

    const member = room.players.get(binding.playerId) ?? room.spectators.get(binding.playerId);
    if (!member) return null;

    member.connected = false;
    if (member.disconnectTimer) {
      clearTimeout(member.disconnectTimer);
    }

    member.disconnectTimer = setTimeout(() => {
      member.disconnectTimer = null;
      const stillInRoom = room.players.get(member.id) ?? room.spectators.get(member.id);
      if (stillInRoom && !stillInRoom.connected) {
        this.removeMember(room, member.id, 'timeout', false);
        if (this.rooms.has(room.code)) {
          this.onRoomUpdated?.(buildPublicRoomState(room));
        }
      }
    }, this.reconnectGraceMs);
    member.disconnectTimer.unref?.();

    this.onMemberDisconnected?.({ roomCode: room.code, playerId: member.id });
    this.scheduleCleanupIfEmpty(room);
    return buildPublicRoomState(room);
  }

  leaveRoom(socketId: string): { roomCode: string; room: PublicRoomState | null } | null {
    const binding = this.socketToRoom.get(socketId);
    if (!binding) return null;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(binding.roomCode);
    if (!room) return null;

    this.removeMember(room, binding.playerId, 'left', false);
    const exists = this.rooms.has(binding.roomCode);
    return {
      roomCode: binding.roomCode,
      room: exists ? buildPublicRoomState(room) : null,
    };
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.destroyRoomResources(room);
    }
    this.rooms.clear();
    this.socketToRoom.clear();
    this.createLimiter.clear();
  }

  private destroyRoomResources(room: InternalRoom): void {
    this.clearVoteKick(room);
    this.cancelCleanupTimer(room);
    for (const p of room.players.values()) {
      if (p.disconnectTimer) {
        clearTimeout(p.disconnectTimer);
        p.disconnectTimer = null;
      }
    }
    for (const s of room.spectators.values()) {
      if (s.disconnectTimer) {
        clearTimeout(s.disconnectTimer);
        s.disconnectTimer = null;
      }
    }
    this.onRoomDestroyed?.(room);
  }

  private removeMember(
    room: InternalRoom,
    memberId: string,
    reason: 'left' | 'timeout' | 'kicked' | 'vote_kicked',
    ban: boolean,
  ): void {
    const member = room.players.get(memberId) ?? room.spectators.get(memberId);
    if (!member) return;

    if (member.disconnectTimer) {
      clearTimeout(member.disconnectTimer);
      member.disconnectTimer = null;
    }

    if (member.socketId) {
      this.socketToRoom.delete(member.socketId);
    }

    if (ban) {
      room.kickedIps.add(member.ip);
      room.kickedSessionTokens.add(member.sessionToken);
    }

    room.players.delete(memberId);
    room.spectators.delete(memberId);

    if (room.voteKick) {
      if (room.voteKick.targetId === memberId) {
        this.clearVoteKick(room);
      } else {
        room.voteKick.voterIds = room.voteKick.voterIds.filter((id) => id !== memberId);
      }
    }

    if (room.hostId === memberId) {
      this.transferHost(room);
    }

    this.onPlayerRemoved?.({
      roomCode: room.code,
      playerId: member.id,
      socketId: member.socketId,
      nickname: member.nickname,
      reason,
    });

    if (room.players.size === 0 && room.spectators.size === 0) {
      this.destroyRoomResources(room);
      this.rooms.delete(room.code);
      return;
    }

    this.scheduleCleanupIfEmpty(room);
  }

  private transferHost(room: InternalRoom): void {
    const candidates = Array.from(room.players.values());
    const nextHost = candidates.find((p) => p.connected) ?? candidates[0];
    for (const p of room.players.values()) {
      p.isHost = false;
    }
    if (nextHost) {
      nextHost.isHost = true;
      room.hostId = nextHost.id;
    } else {
      room.hostId = '';
    }
  }

  private scheduleCleanupIfEmpty(room: InternalRoom): void {
    const hasConnected =
      Array.from(room.players.values()).some((p) => p.connected) ||
      Array.from(room.spectators.values()).some((s) => s.connected);

    if (hasConnected) {
      this.cancelCleanupTimer(room);
      return;
    }

    if (!room.cleanupTimer) {
      room.cleanupTimer = setTimeout(() => {
        room.cleanupTimer = null;
        this.destroyRoomResources(room);
        this.rooms.delete(room.code);
      }, this.emptyRoomTtlMs);
      room.cleanupTimer.unref?.();
    }
  }

  private cancelCleanupTimer(room: InternalRoom): void {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  private clearVoteKick(room: InternalRoom): void {
    if (room.voteKick?.timer) {
      clearTimeout(room.voteKick.timer);
    }
    room.voteKick = null;
  }

  private findMemberByToken(room: InternalRoom, token: string): InternalPlayer | undefined {
    for (const p of room.players.values()) {
      if (p.sessionToken === token) return p;
    }
    for (const s of room.spectators.values()) {
      if (s.sessionToken === token) return s;
    }
    return undefined;
  }

  private disambiguateNickname(room: InternalRoom, baseName: string): string {
    const existing = new Set<string>();
    for (const p of room.players.values()) existing.add(p.nickname.toLowerCase());
    for (const s of room.spectators.values()) existing.add(s.nickname.toLowerCase());

    if (!existing.has(baseName.toLowerCase())) {
      return baseName;
    }

    for (let i = 2; i < 100; i++) {
      const suffix = ` ${i}`;
      const candidate = `${baseName.slice(0, 16 - suffix.length).trim()}${suffix}`;
      if (!existing.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    return baseName;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const idx = crypto.randomInt(0, ROOM_CODE_CHARS.length);
        code += ROOM_CODE_CHARS[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code.');
  }
}
