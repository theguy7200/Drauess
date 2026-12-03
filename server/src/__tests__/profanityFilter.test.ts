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

  it('rejects too short or English profane nicknames including leetspeak', () => {
    expect(sanitizeNickname('A').ok).toBe(false);
    expect(sanitizeNickname('fuck').ok).toBe(false);
    expect(sanitizeNickname('sh1t').ok).toBe(false);
  });

  it('blocks Hinglish (Roman-script Hindi) profanity in nicknames, chat, and custom words', () => {
    expect(sanitizeNickname('Chutiya123').ok).toBe(false);
    expect(sanitizeNickname('g@ndu').ok).toBe(false);
    expect(containsProfanity('behenchod')).toBe(true);
    expect(containsProfanity('bh0sdike')).toBe(true);
    expect(containsProfanity('bakchodi')).toBe(true);
    expect(censorText('arre harami bhai')).toBe('arre *** bhai');
    expect(censorText('kya bkl hai')).toBe('kya *** hai');

    const words = sanitizeCustomWords(['Samosa', 'madarchod', 'Masala Chai', 'lauda']);
    expect(words).toEqual(['Samosa', 'Masala Chai']);
  });

  it('does not false-positive on safe English or Hinglish words', () => {
    expect(containsProfanity('classic artist')).toBe(false);
    expect(containsProfanity('green grass')).toBe(false);
    expect(containsProfanity('masala chai samosa lassi')).toBe(false);
    expect(containsProfanity('bollywood cricket dosa')).toBe(false);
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
