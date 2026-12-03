import type { WordPackId } from './config/constants.js';

export type AvatarShape = 'circle' | 'rounded' | 'hex';

export interface AvatarConfig {
  bgColor: string;
  shape: AvatarShape;
  eyes: number;
  mouth: number;
  accessory: number;
}

export interface RoomSettings {
  rounds: number;
  drawTime: number;
  wordChoices: number;
  maxPlayers: number;
  wordPacks: WordPackId[];
  customWords: string[];
  customWordsOnly: boolean;
  powerUpsEnabled: boolean;
  allowSpectators: boolean;
  hintsEnabled: boolean;
}

export type RoomPhase = 'lobby' | 'word_select' | 'drawing' | 'turn_end' | 'game_end';

export interface PublicPlayer {
  id: string;
  nickname: string;
  avatar: AvatarConfig;
  score: number;
  isHost: boolean;
  isSpectator: boolean;
  connected: boolean;
  hasGuessed: boolean;
}

export interface PublicVoteKick {
  targetId: string;
  targetNickname: string;
  initiatedById: string;
  voterIds: string[];
  requiredVotes: number;
  expiresAt: number;
}

export interface PublicRoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: PublicPlayer[];
  spectators: PublicPlayer[];
  settings: RoomSettings;
  voteKick: PublicVoteKick | null;
  round: number;
  totalRounds: number;
}

export interface InternalPlayer extends PublicPlayer {
  socketId: string;
  sessionToken: string;
  ip: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

export interface InternalVoteKick extends PublicVoteKick {
  timer: ReturnType<typeof setTimeout> | null;
}

export interface InternalRoom {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: Map<string, InternalPlayer>;
  spectators: Map<string, InternalPlayer>;
  kickedIps: Set<string>;
  kickedSessionTokens: Set<string>;
  settings: RoomSettings;
  voteKick: InternalVoteKick | null;
  round: number;
  totalRounds: number;
  createdAt: number;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

export interface RoomJoinAck {
  ok: boolean;
  error?: string;
  playerId?: string;
  sessionToken?: string;
  isSpectator?: boolean;
  room?: PublicRoomState;
}

export interface ActionAck {
  ok: boolean;
  error?: string;
}
