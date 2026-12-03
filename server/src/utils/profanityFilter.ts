const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F<>]/g;
const MULTI_SPACE_RE = /\s+/g;

const ENGLISH_PROFANE_TOKENS = [
  'fuck',
  'fucker',
  'fucking',
  'motherfucker',
  'shit',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'asshole',
  'bastard',
  'dick',
  'cock',
  'pussy',
  'cunt',
  'whore',
  'slut',
  'faggot',
  'fag',
  'nigger',
  'nigga',
  'retard',
  'retarded',
];

// Roman-script Hindi / Hinglish profanity blocklist (token-level after leetspeak normalization)
const HINGLISH_PROFANE_TOKENS = [
  'chutiya',
  'chutiye',
  'chutiyapa',
  'chu',
  'madarchod',
  'mc',
  'behenchod',
  'bhenchod',
  'bc',
  'bkl',
  'bhosdike',
  'bhosdi',
  'bhosda',
  'gaand',
  'gandu',
  'gaandu',
  'gandmara',
  'harami',
  'haramkhor',
  'haramzada',
  'kamina',
  'kamine',
  'kutta',
  'kutti',
  'kuttiya',
  'randi',
  'raand',
  'lauda',
  'loda',
  'lavda',
  'lawda',
  'lund',
  'chut',
  'choot',
  'jhatu',
  'jhaatu',
  'tatte',
  'suar',
  'chakka',
  'saala',
  'saale',
  'ullu',
  'bakchod',
  'bakchodi',
  'pataka',
  'tharki',
];

const PROFANE_TOKENS = new Set([...ENGLISH_PROFANE_TOKENS, ...HINGLISH_PROFANE_TOKENS]);
const LONG_PROFANE_SUBSTRINGS = [...PROFANE_TOKENS].filter((w) => w.length >= 6);

function normalizeLeetspeak(token: string): string {
  return token
    .toLowerCase()
    .replace(/@/g, 'a')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4]/g, 'a')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

function isProfaneToken(token: string): boolean {
  const trimmed = token.toLowerCase().replace(/^[0-9_.-]+|[0-9_.-]+$/g, '');
  const candidates = [
    normalizeLeetspeak(token),
    normalizeLeetspeak(trimmed),
    token.toLowerCase().replace(/[^a-z]/g, ''),
  ];
  for (const cand of candidates) {
    if (!cand) continue;
    if (PROFANE_TOKENS.has(cand)) return true;
    for (const longWord of LONG_PROFANE_SUBSTRINGS) {
      if (cand.includes(longWord)) return true;
    }
  }
  return false;
}

export function stripUnsafeChars(input: string): string {
  return input
    .normalize('NFKC')
    .replace(CONTROL_CHARS_RE, '')
    .replace(MULTI_SPACE_RE, ' ')
    .trim();
}

export function containsProfanity(input: string): boolean {
  const cleaned = stripUnsafeChars(input);
  if (!cleaned) return false;
  const tokens = cleaned.split(/\s+/);
  return tokens.some((token) => isProfaneToken(token));
}

export function censorText(input: string): string {
  const cleaned = stripUnsafeChars(input);
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((token) => (isProfaneToken(token) ? '***' : token))
    .join(' ');
}

export function sanitizeNickname(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Nickname must be a text string.' };
  }
  const cleaned = stripUnsafeChars(raw).slice(0, 16).trim();
  if (cleaned.length < 2) {
    return { ok: false, error: 'Nickname must be at least 2 characters.' };
  }
  if (containsProfanity(cleaned)) {
    return { ok: false, error: 'Please choose an appropriate nickname.' };
  }
  return { ok: true, value: cleaned };
}

export function sanitizeCustomWords(rawWords: unknown, maxWords = 150, maxLen = 32): string[] {
  if (!Array.isArray(rawWords)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of rawWords) {
    if (typeof item !== 'string') continue;
    const cleaned = stripUnsafeChars(item)
      .replace(/[^a-zA-Z0-9\s'-]/g, '')
      .replace(MULTI_SPACE_RE, ' ')
      .trim();

    if (cleaned.length < 2 || cleaned.length > maxLen) continue;
    if (containsProfanity(cleaned)) continue;

    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);

    if (result.length >= maxWords) break;
  }

  return result;
}
