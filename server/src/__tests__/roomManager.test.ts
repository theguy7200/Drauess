import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomManager } from '../engine/RoomManager.js';

describe('RoomManager', () => {
  let manager: RoomManager;

  afterEach(() => {
    manager?.dispose();
    vi.useRealTimers();
  });

  it('creates a room with valid 6-char code and host player', () => {
    manager = new RoomManager();
    const res = manager.createRoom({
      socketId: 's1',
      ip: '10.0.0.1',
      nickname: 'HostPlayer',
      avatar: { bgColor: '#6366F1', shape: 'circle', eyes: 1, mouth: 2, accessory: 0 },
    });

    expect(res.ok).toBe(true);
    expect(res.room?.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(res.room?.players).toHaveLength(1);
    expect(res.room?.players[0].isHost).toBe(true);
    expect(res.sessionToken).toBeTruthy();
  });

  it('enforces per-IP room creation rate limits and global room cap', () => {
    manager = new RoomManager({
      globalMaxRooms: 4,
      createMaxPerWindow: 2,
      createWindowMs: 60_000,
    });

    const r1 = manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'One', avatar: {}, now: 1000 });
    const r2 = manager.createRoom({ socketId: 's2', ip: '1.1.1.1', nickname: 'Two', avatar: {}, now: 2000 });
    const r3 = manager.createRoom({ socketId: 's3', ip: '1.1.1.1', nickname: 'Three', avatar: {}, now: 3000 });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    expect(r3.error).toContain('Too many rooms');

    // Different IPs can still create up to globalMaxRooms (4)
    const r4 = manager.createRoom({ socketId: 's4', ip: '2.2.2.2', nickname: 'Four', avatar: {}, now: 3000 });
    const r5 = manager.createRoom({ socketId: 's5', ip: '3.3.3.3', nickname: 'Five', avatar: {}, now: 3000 });
    const r6 = manager.createRoom({ socketId: 's6', ip: '4.4.4.4', nickname: 'Six', avatar: {}, now: 3000 });
    expect(r4.ok).toBe(true);
    expect(r5.ok).toBe(true);
    expect(r6.ok).toBe(false);
    expect(r6.error).toContain('capacity');
  });

  it('joins a full room as spectator when spectators are allowed, or rejects when disabled', () => {
    manager = new RoomManager();
    const created = manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'Host', avatar: {} });
    const code = created.room!.code;

    manager.updateSettings('s1', { maxPlayers: 2, allowSpectators: true });
    const p2 = manager.joinRoom({ code, socketId: 's2', ip: '1.1.1.2', nickname: 'P2', avatar: {} });
    expect(p2.ok).toBe(true);
    expect(p2.isSpectator).toBe(false);

    // 3rd player auto-joins as spectator
    const spec = manager.joinRoom({ code, socketId: 's3', ip: '1.1.1.3', nickname: 'Viewer', avatar: {} });
    expect(spec.ok).toBe(true);
    expect(spec.isSpectator).toBe(true);
    expect(spec.room?.players).toHaveLength(2);
    expect(spec.room?.spectators).toHaveLength(1);

    // Disable spectators and try joining another viewer
    manager.updateSettings('s1', { allowSpectators: false });
    const rejected = manager.joinRoom({ code, socketId: 's4', ip: '1.1.1.4', nickname: 'Late', avatar: {} });
    expect(rejected.ok).toBe(false);
  });

  it('supports reconnect via sessionToken and host transfer on permanent leave', () => {
    vi.useFakeTimers();
    manager = new RoomManager({ reconnectGraceMs: 5000 });

    const created = manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'Host', avatar: {} });
    const code = created.room!.code;
    const p2 = manager.joinRoom({ code, socketId: 's2', ip: '1.1.1.2', nickname: 'Guest', avatar: {} });

    // Host disconnects and reconnects before grace period
    manager.handleDisconnect('s1');
    const rejoined = manager.rejoinRoom({
      code,
      sessionToken: created.sessionToken!,
      socketId: 's1_new',
      ip: '1.1.1.1',
    });
    expect(rejoined.ok).toBe(true);
    expect(rejoined.room?.hostId).toBe(created.playerId);

    // Host permanently leaves -> Guest becomes host
    manager.leaveRoom('s1_new');
    const state = manager.getPublicRoomState(code);
    expect(state?.hostId).toBe(p2.playerId);
    expect(state?.players[0].isHost).toBe(true);
  });

  it('supports host kick and blocks kicked player IP from rejoining', () => {
    manager = new RoomManager();
    const created = manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'Host', avatar: {} });
    const code = created.room!.code;
    const p2 = manager.joinRoom({ code, socketId: 's2', ip: '9.9.9.9', nickname: 'Troll', avatar: {} });

    const nonHostKick = manager.hostKickPlayer('s2', created.playerId);
    expect(nonHostKick.ok).toBe(false);

    const hostKick = manager.hostKickPlayer('s1', p2.playerId);
    expect(hostKick.ok).toBe(true);
    expect(hostKick.ok && hostKick.room.players).toHaveLength(1);

    const rejoinAttempt = manager.joinRoom({ code, socketId: 's3', ip: '9.9.9.9', nickname: 'Troll2', avatar: {} });
    expect(rejoinAttempt.ok).toBe(false);
  });

  it('requires majority of non-target active players for vote-kick', () => {
    manager = new RoomManager();
    const created = manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'P1', avatar: {} });
    const code = created.room!.code;
    const p2 = manager.joinRoom({ code, socketId: 's2', ip: '1.1.1.2', nickname: 'P2', avatar: {} });
    const p3 = manager.joinRoom({ code, socketId: 's3', ip: '1.1.1.3', nickname: 'P3', avatar: {} });
    const spec = manager.joinRoom({
      code,
      socketId: 's4',
      ip: '1.1.1.4',
      nickname: 'Spec',
      avatar: {},
      asSpectator: true,
    });
    expect(spec.isSpectator).toBe(true);

    // Spectators cannot vote
    const specVote = manager.castVoteKick('s4', p3.playerId);
    expect(specVote.ok).toBe(false);

    // With 3 players, non-target = 2, majority = 2 votes needed
    const v1 = manager.castVoteKick('s1', p3.playerId);
    expect(v1.ok).toBe(true);
    expect(v1.ok && v1.kicked).toBe(false);
    expect(v1.ok && v1.room.voteKick?.requiredVotes).toBe(2);

    // Duplicate vote from s1 rejected
    const dup = manager.castVoteKick('s1', p3.playerId);
    expect(dup.ok).toBe(false);

    // Second vote from s2 completes majority and removes p3
    const v2 = manager.castVoteKick('s2', p3.playerId);
    expect(v2.ok).toBe(true);
    expect(v2.ok && v2.kicked).toBe(true);
    expect(v2.ok && v2.room.players.map((p) => p.id)).toEqual([created.playerId, p2.playerId]);
  });

  it('validates and clamps settings including Hinglish pack & sanitized custom words', () => {
    manager = new RoomManager();
    manager.createRoom({ socketId: 's1', ip: '1.1.1.1', nickname: 'Host', avatar: {} });

    const updated = manager.updateSettings('s1', {
      rounds: 99,
      drawTime: 10,
      wordPacks: ['hinglish', 'classic', 'invalid_pack'],
      customWords: ['Chai', 'fuck', 'Samosa', 'chai'],
      customWordsOnly: true,
    });

    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.room.settings.rounds).toBe(10);
      expect(updated.room.settings.drawTime).toBe(30);
      expect(updated.room.settings.wordPacks).toEqual(['hinglish', 'classic']);
      expect(updated.room.settings.customWords).toEqual(['Chai', 'Samosa']);
      // Less than 3 valid custom words keeps customWordsOnly false
      expect(updated.room.settings.customWordsOnly).toBe(false);
    }
  });
});
