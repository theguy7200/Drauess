export const WORD_PACK_OPTIONS = [
  { id: 'classic', label: 'Classic', desc: 'Everyday staples' },
  { id: 'animals', label: 'Animals', desc: 'Wild & cute' },
  { id: 'food', label: 'Food & Drink', desc: 'Dishes & snacks' },
  { id: 'movies', label: 'Movies & Shows', desc: 'Cinema & TV' },
  { id: 'tech', label: 'Tech & Science', desc: 'Gadgets & space' },
  { id: 'gaming', label: 'Video Games', desc: 'Quests & consoles' },
  { id: 'countries', label: 'Countries', desc: 'Places & landmarks' },
  { id: 'hinglish', label: 'Hinglish & Desi', desc: 'Bollywood, cricket & food' },
] as const;

export type WordPackId = (typeof WORD_PACK_OPTIONS)[number]['id'];

export const AVATAR_BG_COLORS = [
  '#6366F1',
  '#EC4899',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#8B5CF6',
  '#EF4444',
  '#F97316',
  '#14B8A6',
  '#3B82F6',
] as const;

export const AVATAR_SHAPES = ['circle', 'rounded', 'hex'] as const;
export type AvatarShape = (typeof AVATAR_SHAPES)[number];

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
  wordChoices?: string[];
  word?: string;
  wordMask?: string;
  wordLengthCounts?: number[];
  endReason?: TurnEndReason;
  scoreDeltas?: Record<string, number>;
  guessOrder?: GuessRecord[];
  finalStandings?: PublicPlayer[];
}

export interface GameHintPayload {
  wordMask: string;
  wordLengthCounts: number[];
}

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

export const CANVAS_COLOR_PALETTE = [
  '#000000', '#475569', '#94A3B8', '#FFFFFF',
  '#EF4444', '#F97316', '#F59E0B', '#EAB308',
  '#84CC16', '#22C55E', '#10B981', '#14B8A6',
  '#06B6D4', '#0EA5E9', '#3B82F6', '#6366F1',
  '#8B5CF6', '#A855F7', '#D946EF', '#EC4899',
  '#F43F5E', '#78350F', '#B45309', '#FDBA74',
] as const;

export const CANVAS_BRUSH_SIZES = [4, 8, 16, 28, 44] as const;

export interface CanvasPoint {
  x: number;
  y: number;
}

export type CanvasTool = 'brush' | 'eraser';
export type ActiveCanvasTool = CanvasTool | 'fill';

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

export interface FeedItem {
  id: string;
  kind: 'guess' | 'system' | 'miss';
  text: string;
}
