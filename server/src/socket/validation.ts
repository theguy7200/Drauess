import {
  AVATAR_BG_COLORS,
  AVATAR_SHAPES,
  SETTINGS_BOUNDS,
  WORD_PACK_IDS,
  type WordPackId,
} from '../config/constants.js';
import type { AvatarConfig, RoomSettings } from '../types.js';
import { sanitizeCustomWords } from '../utils/profanityFilter.js';

export function sanitizeAvatar(raw: unknown): AvatarConfig {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

  const bgColor =
    typeof obj.bgColor === 'string' &&
    (AVATAR_BG_COLORS as readonly string[]).includes(obj.bgColor)
      ? obj.bgColor
      : AVATAR_BG_COLORS[0];

  const shape =
    typeof obj.shape === 'string' && (AVATAR_SHAPES as readonly string[]).includes(obj.shape)
      ? (obj.shape as AvatarConfig['shape'])
      : 'circle';

  const clampIndex = (val: unknown, max: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
    return Math.max(0, Math.min(max, Math.floor(val)));
  };

  return {
    bgColor,
    shape,
    eyes: clampIndex(obj.eyes, 7),
    mouth: clampIndex(obj.mouth, 7),
    accessory: clampIndex(obj.accessory, 6),
  };
}

export function createDefaultSettings(): RoomSettings {
  return {
    rounds: SETTINGS_BOUNDS.rounds.default,
    drawTime: SETTINGS_BOUNDS.drawTime.default,
    wordChoices: SETTINGS_BOUNDS.wordChoices.default,
    maxPlayers: SETTINGS_BOUNDS.maxPlayers.default,
    wordPacks: ['classic'],
    customWords: [],
    customWordsOnly: false,
    powerUpsEnabled: true,
    allowSpectators: true,
    hintsEnabled: true,
  };
}

function clampSetting(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function mergeRoomSettings(current: RoomSettings, patch: unknown): RoomSettings {
  const obj = (typeof patch === 'object' && patch !== null ? patch : {}) as Record<
    string,
    unknown
  >;

  const rounds = clampSetting(
    obj.rounds,
    SETTINGS_BOUNDS.rounds.min,
    SETTINGS_BOUNDS.rounds.max,
    current.rounds,
  );
  const drawTime = clampSetting(
    obj.drawTime,
    SETTINGS_BOUNDS.drawTime.min,
    SETTINGS_BOUNDS.drawTime.max,
    current.drawTime,
  );
  const wordChoices = clampSetting(
    obj.wordChoices,
    SETTINGS_BOUNDS.wordChoices.min,
    SETTINGS_BOUNDS.wordChoices.max,
    current.wordChoices,
  );
  const maxPlayers = clampSetting(
    obj.maxPlayers,
    SETTINGS_BOUNDS.maxPlayers.min,
    SETTINGS_BOUNDS.maxPlayers.max,
    current.maxPlayers,
  );

  let wordPacks = current.wordPacks;
  if (Array.isArray(obj.wordPacks)) {
    const valid = obj.wordPacks.filter(
      (id): id is WordPackId =>
        typeof id === 'string' && (WORD_PACK_IDS as readonly string[]).includes(id),
    );
    const deduped = Array.from(new Set(valid));
    if (deduped.length > 0) {
      wordPacks = deduped;
    }
  }

  let customWords = current.customWords;
  if (Array.isArray(obj.customWords)) {
    customWords = sanitizeCustomWords(
      obj.customWords,
      SETTINGS_BOUNDS.maxCustomWords,
      SETTINGS_BOUNDS.maxCustomWordLength,
    );
  } else if (typeof obj.customWords === 'string') {
    customWords = sanitizeCustomWords(
      obj.customWords.split(/[\n,]+/),
      SETTINGS_BOUNDS.maxCustomWords,
      SETTINGS_BOUNDS.maxCustomWordLength,
    );
  }

  const customWordsOnly =
    typeof obj.customWordsOnly === 'boolean' ? obj.customWordsOnly : current.customWordsOnly;
  const effectiveCustomWordsOnly = customWordsOnly && customWords.length >= 3;

  return {
    rounds,
    drawTime,
    wordChoices,
    maxPlayers,
    wordPacks: wordPacks.length > 0 ? wordPacks : ['classic'],
    customWords,
    customWordsOnly: effectiveCustomWordsOnly,
    powerUpsEnabled:
      typeof obj.powerUpsEnabled === 'boolean' ? obj.powerUpsEnabled : current.powerUpsEnabled,
    allowSpectators:
      typeof obj.allowSpectators === 'boolean' ? obj.allowSpectators : current.allowSpectators,
    hintsEnabled: typeof obj.hintsEnabled === 'boolean' ? obj.hintsEnabled : current.hintsEnabled,
  };
}

export class SlidingWindowRateLimiter {
  private readonly timestamps = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(key: string, now = Date.now()): boolean {
    const cutoff = now - this.windowMs;
    const recent = (this.timestamps.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      this.timestamps.set(key, recent);
      return false;
    }
    recent.push(now);
    this.timestamps.set(key, recent);
    return true;
  }

  clear(): void {
    this.timestamps.clear();
  }
}
