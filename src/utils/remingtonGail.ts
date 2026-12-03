/**
 * Official SIL / Microsoft Remington GAIL (Mangal Unicode / KrutiDev-compatible layout) engine.
 * Maps traditional Hindi typewriter QWERTY keys directly to normalized Devanagari Unicode in real time.
 */

export interface RemingtonStepResult {
  nextBefore: string;
  handled: boolean;
}

// Consonants & Independent Vowels (full characters)
const FULL_CHAR_MAP: Record<string, string> = {
  v: 'अ',
  b: 'इ',
  m: 'उ',
  ')': 'ऋ',
  ',': 'ए',
  d: 'क',
  x: 'ग',
  p: 'च',
  N: 'छ',
  t: 'ज',
  '>': 'झ',
  V: 'ट',
  B: 'ठ',
  M: 'ड',
  '<': 'ढ',
  r: 'त',
  n: 'द',
  u: 'न',
  i: 'प',
  Q: 'फ',
  c: 'ब',
  e: 'म',
  ';': 'य',
  j: 'र',
  y: 'ल',
  G: 'ळ',
  o: 'व',
  l: 'स',
  g: 'ह'
};

// Half-form consonants (base consonant + Virama '्', completed with 'k' / 'A')
const HALF_CHAR_MAP: Record<string, string> = {
  D: 'क्',
  '[': 'ख्',
  X: 'ग्',
  '?': 'घ्',
  P: 'च्',
  T: 'ज्',
  '.': 'ण्',
  R: 'त्',
  F: 'थ्',
  '/': 'ध्',
  U: 'न्',
  I: 'प्',
  C: 'ब्',
  H: 'भ्',
  E: 'म्',
  Y: 'ल्',
  O: 'व्',
  "'": 'श्',
  '"': 'ष्',
  L: 'स्',
  '{': 'क्ष्'
};

// Vowel matras & diacritics
const DIA_MAP: Record<string, string> = {
  a: 'ं',
  '`': '़',
  A: 'ा',
  k: 'ा',
  f: 'ि',
  h: 'ी',
  q: 'ु',
  w: 'ू',
  '=': 'ृ',
  W: 'ॅ',
  s: 'े',
  S: 'ै',
  '+': '्',
  '-': ';'
};

// Punctuation & dedicated shifted conjuncts
const SPECIAL_KEY_MAP: Record<string, string> = {
  '!': '।',
  '@': '/',
  $: '*',
  '%': '-',
  '^': '‘',
  '&': '’',
  '\\': '(',
  '|': ')',
  ']': ',',
  '*': 'द्ध',
  '(': 'त्र',
  '~': 'द्य',
  z: '्र',
  Z: 'र्',
  '}': 'द्व',
  ':': 'रू',
  J: 'श्र',
  K: 'ज्ञ',
  _: '.'
};

const NUKTA_COMPOSITE_MAP: Record<string, string> = {
  न: 'ऩ',
  र: 'ऱ',
  ळ: 'ऴ',
  क: 'क़',
  ख: 'ख़',
  ग: 'ग़',
  ज: 'ज़',
  ड: 'ड़',
  ढ: 'ढ़',
  फ: 'फ़',
  य: 'य़'
};

const COLON_LOOKBEHIND_SET = new Set('1234567890;,()/*-‘’“”÷×!* ');

function isDevanagariBaseChar(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 0x0904 && code <= 0x0939;
}

function isDevanagariConsonant(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 0x0915 && code <= 0x0939) || (code >= 0x0958 && code <= 0x095f);
}

export function isRemingtonKey(key: string): boolean {
  return (
    key in FULL_CHAR_MAP ||
    key in HALF_CHAR_MAP ||
    key in DIA_MAP ||
    key in SPECIAL_KEY_MAP ||
    key === '#'
  );
}

export interface RemingtonCheatGroup {
  title: string;
  items: { keys: string; hindi: string }[];
}

export const REMINGTON_CHEAT_GROUPS: RemingtonCheatGroup[] = [
  {
    title: 'Home & Basic Keys',
    items: [
      { keys: 'a / s / S', hindi: 'ं / े / ै' },
      { keys: 'd / f / h', hindi: 'क / ि / ी' },
      { keys: 'g / j / k / l', hindi: 'ह / र / ा / स' },
      { keys: 'e / r / u / i', hindi: 'म / त / न / प' },
      { keys: 'c / o / y / ;', hindi: 'ब / व / ल / य' },
      { keys: 'x / p / t / n', hindi: 'ग / च / ज / द' }
    ]
  },
  {
    title: 'Swar, Shift & Special',
    items: [
      { keys: 'v / vk / vks', hindi: 'अ / आ / ओ' },
      { keys: 'b / m / ,', hindi: 'इ / उ / ए' },
      { keys: 'q / w / =', hindi: 'ु / ू / ृ' },
      { keys: '[+k / H+k / \'+k', hindi: 'ख / भ / श' },
      { keys: '{k / ( / K / J', hindi: 'क्ष / त्र / ज्ञ / श्र' },
      { keys: 'z / Z / ! / +', hindi: '्र / र् / । / ्' }
    ]
  }
];

/**
 * Applies a single QWERTY keystroke in Remington GAIL Unicode layout
 * purely from `beforeCaret` text (stateless & cursor/backspace friendly).
 */
export function stepRemingtonGail(
  beforeCaret: string,
  key: string
): RemingtonStepResult {
  if (!isRemingtonKey(key)) {
    return { nextBefore: beforeCaret, handled: false };
  }

  const last = beforeCaret.slice(-1);
  const secondLast = beforeCaret.length >= 2 ? beforeCaret.slice(-2, -1) : '';

  // 1. Completing half-consonant form (e.g. ख् '[' + 'k' -> 'ख', or legacy f+[+k -> 'खि')
  if ((key === 'k' || key === 'A') && last === '्' && isDevanagariBaseChar(secondLast)) {
    const thirdLast = beforeCaret.length >= 3 ? beforeCaret.slice(-3, -2) : '';
    const fourthLast = beforeCaret.length >= 4 ? beforeCaret.slice(-4, -3) : '';
    if (thirdLast === 'ि' && !isDevanagariConsonant(fourthLast)) {
      return { nextBefore: beforeCaret.slice(0, -3) + secondLast + 'ि', handled: true };
    }
    return { nextBefore: beforeCaret.slice(0, -1), handled: true };
  }

  // 1b. Handle ZWJ + Virama completion if present in pasted text
  if ((key === 'k' || key === 'A') && last === '\u200D' && secondLast === '्') {
    const base = beforeCaret.length >= 3 ? beforeCaret.slice(-3, -2) : '';
    if (isDevanagariBaseChar(base)) {
      return { nextBefore: beforeCaret.slice(0, -2), handled: true };
    }
  }

  // 2. Standalone Vowel composition rules (अ -> आ -> ओ / औ, इ+Z -> ई, उ+q -> ऊ, ए+s -> ऐ)
  if (last === 'अ' && (key === 'k' || key === 'A')) {
    return { nextBefore: beforeCaret.slice(0, -1) + 'आ', handled: true };
  }
  if (last === 'आ') {
    if (key === 'W') return { nextBefore: beforeCaret.slice(0, -1) + 'ऑ', handled: true };
    if (key === 's') return { nextBefore: beforeCaret.slice(0, -1) + 'ओ', handled: true };
    if (key === 'S') return { nextBefore: beforeCaret.slice(0, -1) + 'औ', handled: true };
  }
  if (last === 'इ' && key === 'Z') {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ई', handled: true };
  }
  if (last === 'उ' && key === 'q') {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ऊ', handled: true };
  }
  if (last === 'ए') {
    if (key === 'W') return { nextBefore: beforeCaret.slice(0, -1) + 'ऍ', handled: true };
    if (key === 's') return { nextBefore: beforeCaret.slice(0, -1) + 'ऐ', handled: true };
  }

  // 3. Matra combination rules ('ा' + s -> 'ो', 'ा' + S -> 'ौ', 'ा' + W -> 'ॉ', 'ॅ' + a/A -> 'ँ')
  if (last === 'ा') {
    if (key === 'W') return { nextBefore: beforeCaret.slice(0, -1) + 'ॉ', handled: true };
    if (key === 's') return { nextBefore: beforeCaret.slice(0, -1) + 'ो', handled: true };
    if (key === 'S') return { nextBefore: beforeCaret.slice(0, -1) + 'ौ', handled: true };
  }
  if (last === 'ॅ' && (key === 'a' || key === 'A')) {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ँ', handled: true };
  }
  if (last === 'ॉ' && key === 'a') {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ाँ', handled: true };
  }
  if (last === 'ं' && key === 'W') {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ँ', handled: true };
  }
  if (last === 'ृ' && key === '=') {
    return { nextBefore: beforeCaret.slice(0, -1) + 'ॄ', handled: true };
  }

  // 4. Nukta key (`) upgrades supported base consonant directly
  if (key === '`' && NUKTA_COMPOSITE_MAP[last]) {
    return {
      nextBefore: beforeCaret.slice(0, -1) + NUKTA_COMPOSITE_MAP[last],
      handled: true
    };
  }

  // 5. Danda (। + ! -> ॥) and smart typographical quotes
  if (last === '।' && key === '!') {
    return { nextBefore: beforeCaret.slice(0, -1) + '॥', handled: true };
  }
  if (last === '‘' && key === '^') {
    return { nextBefore: beforeCaret.slice(0, -1) + '“', handled: true };
  }
  if (last === '’' && key === '&') {
    return { nextBefore: beforeCaret.slice(0, -1) + '”', handled: true };
  }

  // 6. Shift+3 ('#') -> ':' after digits/punctuation, else Visarga ('ः')
  if (key === '#') {
    if (COLON_LOOKBEHIND_SET.has(last)) {
      return { nextBefore: beforeCaret + ':', handled: true };
    }
    return { nextBefore: beforeCaret + 'ः', handled: true };
  }

  // 7. Full character keys — also smoothly reorder if typist pressed 'ि' before consonant (KrutiDev habit)
  if (key in FULL_CHAR_MAP) {
    const ch = FULL_CHAR_MAP[key];
    if (last === 'ि' && !isDevanagariConsonant(secondLast) && isDevanagariConsonant(ch)) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + ch + 'ि',
        handled: true
      };
    }
    return { nextBefore: beforeCaret + ch, handled: true };
  }

  if (key in HALF_CHAR_MAP) {
    return { nextBefore: beforeCaret + HALF_CHAR_MAP[key], handled: true };
  }

  if (key in DIA_MAP) {
    return { nextBefore: beforeCaret + DIA_MAP[key], handled: true };
  }

  if (key in SPECIAL_KEY_MAP) {
    const sp = SPECIAL_KEY_MAP[key];
    if (last === 'ि' && !isDevanagariConsonant(secondLast) && isDevanagariConsonant(sp[0])) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + sp + 'ि',
        handled: true
      };
    }
    return { nextBefore: beforeCaret + sp, handled: true };
  }

  return { nextBefore: beforeCaret, handled: false };
}
