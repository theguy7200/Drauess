import { describe, expect, it } from 'vitest';
import {
  censorText,
  containsProfanity,
  sanitizeCustomWords,
  sanitizeNickname,
} from '../utils/profanityFilter.js';

describe('profanityFilter', () => {
  it('sanitizes valid nicknames and trims extra spaces/tags', () => {
    expect(sanitizeNickname('  <b>Alex</b>   Painter  ')).toEqual({
      ok: true,
      value: 'bAlex/b Painter',
    });
    expect(sanitizeNickname('   Maya_99   ')).toEqual({
      ok: true,
      value: 'Maya_99',
    });
  });

  it('rejects too short or profane nicknames including leetspeak', () => {
    expect(sanitizeNickname('A').ok).toBe(false);
    expect(sanitizeNickname('fuck').ok).toBe(false);
    expect(sanitizeNickname('sh1t').ok).toBe(false);
    expect(sanitizeNickname('chutiya').ok).toBe(false);
  });

  it('does not false-positive on safe words like classic or grass', () => {
    expect(containsProfanity('classic artist')).toBe(false);
    expect(containsProfanity('green grass')).toBe(false);
    expect(censorText('hello shit world')).toBe('hello *** world');
  });

  it('sanitizes, deduplicates, and filters custom words', () => {
    const words = sanitizeCustomWords([
      '  Samosa  ',
      'samosa',
      'chai latte!',
      'fuck',
      'x',
      'Cricket Bat',
      '  Vada-Pav ',
    ]);
    expect(words).toEqual(['Samosa', 'chai latte', 'Cricket Bat', 'Vada-Pav']);
  });
});
