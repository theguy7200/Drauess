export const SERVER_PORT = Number(process.env.PORT) || 3001;

export const GLOBAL_MAX_ROOMS = Number(process.env.GLOBAL_MAX_ROOMS) || 100;
export const MAX_SPECTATORS_PER_ROOM = 12;
export const RECONNECT_GRACE_MS = 10_000;
export const EMPTY_ROOM_TTL_MS = 60_000;
export const VOTE_KICK_DURATION_MS = 30_000;

export const ROOM_CREATE_RATE_LIMIT = {
  maxRequests: Number(process.env.ROOM_CREATE_MAX_PER_MIN) || 5,
  windowMs: 60_000,
};

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Canvas constants (Phase 3)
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
export const MAX_POINTS_PER_MESSAGE = 64;
export const MAX_POINTS_PER_STROKE = 2000;
export const MAX_DRAW_OPS_PER_TURN = 200;
export const MAX_SNAPSHOT_BYTES = 500 * 1024; // 500 KB

export const DRAW_EVENT_RATE_LIMIT = {
  maxRequests: 90,
  windowMs: 1_000,
};

export const WORD_PACK_IDS = [
  'classic',
  'animals',
  'food',
  'movies',
  'tech',
  'gaming',
  'countries',
  'hinglish',
] as const;

export type WordPackId = (typeof WORD_PACK_IDS)[number];

export const WORD_PACK_META: Record<WordPackId, { label: string; description: string }> = {
  classic: { label: 'Classic', description: 'Everyday objects, actions & skribbl staples' },
  animals: { label: 'Animals', description: 'Creatures wild, cute & aquatic' },
  food: { label: 'Food & Drink', description: 'Dishes, snacks & desserts' },
  movies: { label: 'Movies & Shows', description: 'Cinema tropes, genres & icons' },
  tech: { label: 'Tech & Science', description: 'Gadgets, code & space' },
  gaming: { label: 'Video Games', description: 'Consoles, quests & boss fights' },
  countries: { label: 'Countries & Places', description: 'Nations, cities & landmarks' },
  hinglish: { label: 'Hinglish & Desi', description: 'Bollywood, cricket, street food & desi life' },
};

export const SETTINGS_BOUNDS = {
  rounds: { min: 2, max: 10, default: 3 },
  drawTime: { min: 30, max: 120, default: 80 },
  wordChoices: { min: 2, max: 5, default: 3 },
  maxPlayers: { min: 2, max: 12, default: 8 },
  maxCustomWords: 150,
  maxCustomWordLength: 32,
} as const;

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
