import type {
  InternalPlayer,
  InternalRoom,
  PublicPlayer,
  PublicRoomState,
  PublicTurnState,
  PublicVoteKick,
  ViewerRole,
} from '../types.js';

export function toPublicPlayer(p: InternalPlayer): PublicPlayer {
  return {
    id: p.id,
    nickname: p.nickname,
    avatar: { ...p.avatar },
    score: p.score,
    isHost: p.isHost,
    isSpectator: p.isSpectator,
    connected: p.connected,
    hasGuessed: p.hasGuessed,
  };
}

export function buildWordMask(word: string, revealedIndices: ReadonlySet<number>): {
  wordMask: string;
  wordLengthCounts: number[];
} {
  const chars = Array.from(word);
  const maskedChars = chars.map((ch, idx) => {
    if (ch === ' ' || ch === '-' || ch === "'") return ch;
    return revealedIndices.has(idx) ? ch : '_';
  });

  const wordLengthCounts = word
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment.replace(/[^a-zA-Z0-9]/g, '').length);

  return {
    wordMask: maskedChars.join(''),
    wordLengthCounts,
  };
}

/**
 * Explicit public-view builder for room state.
 * Never includes secret words, wordChoices, wordDeck, sessionTokens, or kicked IPs.
 */
export function buildPublicRoomState(room: InternalRoom): PublicRoomState {
  const voteKick: PublicVoteKick | null = room.voteKick
    ? {
        targetId: room.voteKick.targetId,
        targetNickname: room.voteKick.targetNickname,
        initiatedById: room.voteKick.initiatedById,
        voterIds: [...room.voteKick.voterIds],
        requiredVotes: room.voteKick.requiredVotes,
        expiresAt: room.voteKick.expiresAt,
      }
    : null;

  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    players: Array.from(room.players.values()).map(toPublicPlayer),
    spectators: Array.from(room.spectators.values()).map(toPublicPlayer),
    settings: {
      ...room.settings,
      wordPacks: [...room.settings.wordPacks],
      customWords: [...room.settings.customWords],
    },
    voteKick,
    round: room.round,
    totalRounds: room.totalRounds,
    drawerId: room.currentTurn?.drawerId ?? null,
    turnEndsAt: room.currentTurn?.endsAt ?? null,
  };
}

/**
 * Explicit per-role public-view builder for turn state.
 * Strictly isolates `wordChoices` (drawer in word_select) and `word` (drawer in drawing).
 * Guessers and spectators never receive secret word fields prior to `turn_end`.
 */
export function buildPublicTurnState(
  room: InternalRoom,
  role: ViewerRole,
): PublicTurnState | null {
  if (room.phase === 'lobby') {
    return null;
  }

  if (room.phase === 'game_end') {
    const finalStandings = Array.from(room.players.values())
      .map(toPublicPlayer)
      .sort((a, b) => b.score - a.score);

    return {
      phase: 'game_end',
      round: room.round,
      totalRounds: room.totalRounds,
      drawerId: null,
      drawerNickname: null,
      endsAt: null,
      finalStandings,
    };
  }

  const turn = room.currentTurn;
  if (!turn) return null;

  if (room.phase === 'word_select') {
    const base: PublicTurnState = {
      phase: 'word_select',
      round: room.round,
      totalRounds: room.totalRounds,
      drawerId: turn.drawerId,
      drawerNickname: turn.drawerNickname,
      endsAt: turn.endsAt,
    };
    if (role === 'drawer') {
      base.wordChoices = [...turn.wordChoices];
    }
    return base;
  }

  if (room.phase === 'drawing' && turn.word) {
    const { wordMask, wordLengthCounts } = buildWordMask(turn.word, turn.revealedIndices);
    const base: PublicTurnState = {
      phase: 'drawing',
      round: room.round,
      totalRounds: room.totalRounds,
      drawerId: turn.drawerId,
      drawerNickname: turn.drawerNickname,
      endsAt: turn.endsAt,
      wordMask,
      wordLengthCounts,
    };
    if (role === 'drawer') {
      base.word = turn.word;
    }
    return base;
  }

  if (room.phase === 'turn_end') {
    return {
      phase: 'turn_end',
      round: room.round,
      totalRounds: room.totalRounds,
      drawerId: turn.drawerId,
      drawerNickname: turn.drawerNickname,
      endsAt: turn.endsAt,
      word: turn.word ?? '',
      endReason: turn.endReason ?? 'time_up',
      scoreDeltas: { ...turn.scoreDeltas },
      guessOrder: turn.guessOrder.map((g) => ({ ...g })),
    };
  }

  return null;
}

export function getViewerRoleForMember(room: InternalRoom, memberId: string): ViewerRole {
  if (room.spectators.has(memberId)) return 'spectator';
  if (room.currentTurn?.drawerId === memberId) return 'drawer';
  return 'guesser';
}
