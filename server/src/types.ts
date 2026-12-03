import type { WordPackId } from './config/constants.js';
import type { CanvasHistory } from './engine/CanvasHistory.js';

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
export type ViewerRole = 'drawer' | 'guesser' | 'spectator';
export type TurnEndReason = 'time_up' | 'all_guessed' | 'drawer_left';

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
  drawerId: string | null;
  turnEndsAt: number | null;
}

export interface GuessRecord {
  playerId: string;
  nickname: string;
  points: number;
  timeMs: number;
}

export interface PublicTurnState {
  phase: Exclude<RoomPhase, 'lobby'>;
  round: number;
  totalRounds: number;
  drawerId: string | null;
  drawerNickname: string | null;
  endsAt: number | null;
  // Drawer-only in word_select
  wordChoices?: string[];
  // Drawer-only in drawing; everyone in turn_end
  word?: string;
  // Guesser/spectator/drawer word mask in drawing
  wordMask?: string;
  wordLengthCounts?: number[];
  // turn_end breakdown
  endReason?: TurnEndReason;
  scoreDeltas?: Record<string, number>;
  guessOrder?: GuessRecord[];
  // game_end standings
  finalStandings?: PublicPlayer[];
}

export interface GameHintPayload {
  wordMask: string;
  wordLengthCounts: number[];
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

export interface InternalTurn {
  drawerId: string;
  drawerNickname: string;
  wordChoices: string[];
  word: string | null;
  revealedIndices: Set<number>;
  startedAt: number | null;
  endsAt: number;
  guessOrder: GuessRecord[];
  scoreDeltas: Record<string, number>;
  endReason: TurnEndReason | null;
  phaseTimer: ReturnType<typeof setTimeout> | null;
  hintTimers: Array<ReturnType<typeof setTimeout>>;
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
  turnOrder: string[];
  turnIndex: number;
  wordDeck: string[];
  currentTurn: InternalTurn | null;
  canvasHistory: CanvasHistory;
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
  turnState?: PublicTurnState | null;
  canvasSync?: CanvasSyncPayload | null;
}

export interface ActionAck {
  ok: boolean;
  error?: string;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export type CanvasTool = 'brush' | 'eraser';

export interface StrokeOp {
  kind: 'stroke';
  id: string;
  tool: CanvasTool;
  color: string;
  size: number;
  points: CanvasPoint[];
}

export interface FillOp {
  kind: 'fill';
  id: string;
  color: string;
  x: number;
  y: number;
}

export type CanvasOp = StrokeOp | FillOp;

export interface CanvasSyncPayload {
  snapshotDataUrl: string | null;
  ops: CanvasOp[];
  activeStroke: StrokeOp | null;
  reason: 'sync' | 'undo' | 'clear';
}

