/**
 * Instant Real-Time Devanagari Phonetic Typing Engine (Zero-Latency, Offline).
 * Converts each Latin keystroke immediately into Hindi at the caret without waiting for Space.
 */

export type PhoneticMode = 'idle' | 'consonant' | 'char_a' | 'matra' | 'vowel';

export interface PhoneticState {
  mode: PhoneticMode;
  lastConsKey?: string;
  prevConsKey?: string;
  consCharLen?: number;
  lastMatraKey?: string;
  lastVowelKey?: string;
  hasExplicitHalant?: boolean;
  hadSingleM?: boolean;
}

export const INITIAL_PHONETIC_STATE: PhoneticState = {
  mode: 'idle'
};

export interface PhoneticStepResult {
  nextBefore: string;
  nextState: PhoneticState;
  handled: boolean;
}

const CONSONANT_MAP: Record<string, string> = {
  k: 'क',
  K: 'क',
  kh: 'ख',
  Kh: 'ख',
  q: 'क़',
  Q: 'क़',
  g: 'ग',
  G: 'ग',
  gh: 'घ',
  Gh: 'घ',
  c: 'च',
  C: 'छ',
  ch: 'च',
  Ch: 'च',
  chh: 'छ',
  Chh: 'छ',
  j: 'ज',
  J: 'ज',
  jh: 'झ',
  Jh: 'झ',
  z: 'ज़',
  Z: 'ज़',
  T: 'ट',
  Th: 'ठ',
  D: 'ड',
  Dh: 'ढ',
  N: 'ण',
  t: 'त',
  th: 'थ',
  d: 'द',
  dh: 'ध',
  n: 'न',
  p: 'प',
  P: 'प',
  ph: 'फ',
  Ph: 'फ',
  f: 'फ',
  F: 'फ़',
  b: 'ब',
  B: 'ब',
  bh: 'भ',
  Bh: 'भ',
  m: 'म',
  y: 'य',
  Y: 'य',
  r: 'र',
  l: 'ल',
  L: 'ल',
  v: 'व',
  V: 'व',
  w: 'व',
  W: 'व',
  sh: 'श',
  shh: 'ष',
  Sh: 'श',
  S: 'ष',
  s: 'स',
  h: 'ह',
  ksh: 'क्ष',
  x: 'क्ष',
  X: 'क्ष',
  Gy: 'ज्ञ'
};

// Base consonant lookup by Devanagari char (used for click/backspace state recovery)
const DEV_TO_CONS_KEY: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ट: 'T',
  ठ: 'Th',
  ड: 'D',
  ढ: 'Dh',
  ण: 'N',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  व: 'v',
  श: 'sh',
  ष: 'Sh',
  स: 's',
  ह: 'h'
};

const DIGRAPH_NEXT: Record<string, Record<string, string>> = {
  k: { h: 'kh' },
  K: { h: 'Kh' },
  g: { h: 'gh' },
  G: { h: 'Gh', y: 'Gy' },
  c: { h: 'ch' },
  ch: { h: 'chh' },
  Ch: { h: 'Chh' },
  j: { h: 'jh' },
  J: { h: 'Jh' },
  T: { h: 'Th' },
  D: { h: 'Dh' },
  t: { h: 'th' },
  d: { h: 'dh' },
  p: { h: 'ph' },
  P: { h: 'Ph' },
  b: { h: 'bh' },
  B: { h: 'Bh' },
  s: { h: 'sh' },
  sh: { h: 'shh' },
  S: { h: 'Sh' }
};

const STANDALONE_VOWEL_START: Record<string, { char: string; key: string }> = {
  a: { char: 'अ', key: 'a' },
  A: { char: 'आ', key: 'aa' },
  i: { char: 'इ', key: 'i' },
  I: { char: 'ई', key: 'I' },
  u: { char: 'उ', key: 'u' },
  U: { char: 'ऊ', key: 'U' },
  R: { char: 'ऋ', key: 'R' },
  e: { char: 'ए', key: 'e' },
  E: { char: 'ए', key: 'e' },
  o: { char: 'ओ', key: 'o' },
  O: { char: 'ओ', key: 'o' }
};

const STANDALONE_VOWEL_UPGRADE: Record<string, Record<string, { char: string; key: string }>> = {
  a: {
    a: { char: 'आ', key: 'aa' },
    i: { char: 'ऐ', key: 'ai' },
    u: { char: 'औ', key: 'au' }
  },
  i: {
    i: { char: 'ई', key: 'ii' }
  },
  e: {
    e: { char: 'ई', key: 'ee' }
  },
  u: {
    u: { char: 'ऊ', key: 'uu' }
  },
  o: {
    o: { char: 'ऊ', key: 'oo' }
  }
};

const MATRA_FROM_CONSONANT: Record<string, { matra: string; key: string }> = {
  A: { matra: 'ा', key: 'aa' },
  i: { matra: 'ि', key: 'i' },
  I: { matra: 'ी', key: 'I' },
  u: { matra: 'ु', key: 'u' },
  U: { matra: 'ू', key: 'U' },
  R: { matra: 'ृ', key: 'R' },
  e: { matra: 'े', key: 'e' },
  E: { matra: 'े', key: 'e' },
  o: { matra: 'ो', key: 'o' },
  O: { matra: 'ो', key: 'o' }
};

const MATRA_UPGRADE: Record<string, Record<string, { matra: string; key: string }>> = {
  i: { i: { matra: 'ी', key: 'ii' } },
  e: { e: { matra: 'ी', key: 'ee' } },
  u: { u: { matra: 'ू', key: 'uu' } },
  o: { o: { matra: 'ू', key: 'oo' } }
};

const CHAR_A_FOLLOWUP: Record<string, { kind: 'matra' | 'vowel'; char: string; key: string }> = {
  a: { kind: 'matra', char: 'ा', key: 'aa' },
  A: { kind: 'matra', char: 'ा', key: 'aa' },
  i: { kind: 'matra', char: 'ै', key: 'ai' },
  u: { kind: 'matra', char: 'ौ', key: 'au' },
  I: { kind: 'vowel', char: 'ई', key: 'I' },
  U: { kind: 'vowel', char: 'ऊ', key: 'U' },
  e: { kind: 'vowel', char: 'ए', key: 'e' },
  E: { kind: 'vowel', char: 'ए', key: 'e' },
  o: { kind: 'vowel', char: 'ओ', key: 'o' },
  O: { kind: 'vowel', char: 'ओ', key: 'o' },
  R: { kind: 'vowel', char: 'ऋ', key: 'R' }
};

const DEV_MATRA_TO_KEY: Record<string, string> = {
  'ा': 'aa',
  'ि': 'i',
  'ी': 'ii',
  'ु': 'u',
  'ू': 'uu',
  'ृ': 'R',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au'
};

const DEV_VOWEL_TO_KEY: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'ii',
  उ: 'u',
  ऊ: 'uu',
  ऋ: 'R',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au'
};

export const PHONETIC_PRINTABLE_KEY_RE = /^[a-zA-Z|~^]$/;

export interface PhoneticCheatItem {
  keys: string;
  hindi: string;
}

export const PHONETIC_CHEAT_GROUPS: { title: string; items: PhoneticCheatItem[] }[] = [
  {
    title: 'Swar & Matra',
    items: [
      { keys: 'a / aa / A', hindi: 'अ / आ (ा)' },
      { keys: 'i / ee / I', hindi: 'इ (ि) / ई (ी)' },
      { keys: 'u / oo / U', hindi: 'उ (ु) / ऊ (ू)' },
      { keys: 'e / ai', hindi: 'ए (े) / ऐ (ै)' },
      { keys: 'o / au', hindi: 'ओ (ो) / औ (ौ)' },
      { keys: 'M / MM / H', hindi: 'ं / ँ / ः' }
    ]
  },
  {
    title: 'Vyanjan & Special',
    items: [
      { keys: 't / th / d / dh / n', hindi: 'त / थ / द / ध / न' },
      { keys: 'T / Th / D / Dh / N', hindi: 'ट / ठ / ड / ढ / ण' },
      { keys: 's / sh / S (shh)', hindi: 'स / श / ष' },
      { keys: 'ksh / tr / Gy', hindi: 'क्ष / त्र / ज्ञ' },
      { keys: '|  (or ||)', hindi: '।  (या ॥)' },
      { keys: '~  (Halant)', hindi: 'आधा अक्षर (्)' }
    ]
  }
];

/**
 * Reconstructs a clean phonetic context purely from the Devanagari chars preceding the caret
 * (helpful after Backspace, clicks, or moving the cursor into existing Hindi text).
 */
export function inferPhoneticStateFromText(beforeCaret: string): PhoneticState {
  if (!beforeCaret) return INITIAL_PHONETIC_STATE;
  const last = beforeCaret[beforeCaret.length - 1];

  if (last === '्') {
    const prev = beforeCaret[beforeCaret.length - 2];
    const consKey = prev ? DEV_TO_CONS_KEY[prev] : undefined;
    return {
      mode: 'consonant',
      lastConsKey: consKey,
      consCharLen: prev ? 1 : 0,
      hasExplicitHalant: true
    };
  }

  if (last === 'ं') {
    return { mode: 'idle', hadSingleM: true };
  }

  if (last === '़' && beforeCaret.length >= 2) {
    const base = beforeCaret[beforeCaret.length - 2];
    const nuktaKey = base === 'क' ? 'q' : base === 'ज' ? 'z' : base === 'फ' ? 'F' : undefined;
    return {
      mode: 'consonant',
      lastConsKey: nuktaKey || DEV_TO_CONS_KEY[base],
      consCharLen: 2
    };
  }

  if (DEV_TO_CONS_KEY[last]) {
    return {
      mode: 'consonant',
      lastConsKey: DEV_TO_CONS_KEY[last],
      consCharLen: 1
    };
  }

  if (DEV_MATRA_TO_KEY[last]) {
    return {
      mode: 'matra',
      lastMatraKey: DEV_MATRA_TO_KEY[last]
    };
  }

  if (DEV_VOWEL_TO_KEY[last]) {
    return {
      mode: 'vowel',
      lastVowelKey: DEV_VOWEL_TO_KEY[last]
    };
  }

  return INITIAL_PHONETIC_STATE;
}

/**
 * Processes one printable keystroke during Instant Phonetic Hindi mode.
 */
export function stepPhoneticHindi(
  beforeCaret: string,
  key: string,
  currentState: PhoneticState
): PhoneticStepResult {
  if (!PHONETIC_PRINTABLE_KEY_RE.test(key)) {
    return { nextBefore: beforeCaret, nextState: currentState, handled: false };
  }

  // 1. Purna Viram '|' (double '|' -> '॥')
  if (key === '|') {
    if (beforeCaret.endsWith('।')) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + '॥',
        nextState: INITIAL_PHONETIC_STATE,
        handled: true
      };
    }
    return {
      nextBefore: beforeCaret + '।',
      nextState: INITIAL_PHONETIC_STATE,
      handled: true
    };
  }

  // 2. Explicit Halant '~' or '^' (for manual half-letter override)
  if (key === '~' || key === '^') {
    if (currentState.mode === 'consonant' && !currentState.hasExplicitHalant) {
      return {
        nextBefore: beforeCaret + '्',
        nextState: { ...currentState, hasExplicitHalant: true },
        handled: true
      };
    }
    return {
      nextBefore: beforeCaret + '्',
      nextState: { mode: 'consonant', hasExplicitHalant: true, consCharLen: 0 },
      handled: true
    };
  }

  // 3. Anusvara ('M') and Chandrabindu ('MM')
  if (key === 'M') {
    if (currentState.hadSingleM && beforeCaret.endsWith('ं')) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + 'ँ',
        nextState: { mode: 'idle', hadSingleM: false },
        handled: true
      };
    }
    if (currentState.mode === 'consonant' && currentState.hasExplicitHalant && beforeCaret.endsWith('्')) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + 'ं',
        nextState: { mode: 'idle', hadSingleM: true },
        handled: true
      };
    }
    return {
      nextBefore: beforeCaret + 'ं',
      nextState: { mode: 'idle', hadSingleM: true },
      handled: true
    };
  }

  // 4. Visarga ('H') vs normal consonant 'h'
  if (key === 'H') {
    if (currentState.mode === 'consonant' && currentState.hasExplicitHalant && beforeCaret.endsWith('्')) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + 'ः',
        nextState: INITIAL_PHONETIC_STATE,
        handled: true
      };
    }
    return {
      nextBefore: beforeCaret + 'ः',
      nextState: INITIAL_PHONETIC_STATE,
      handled: true
    };
  }

  // 5. Vowel keys
  const isVowelKey = key in STANDALONE_VOWEL_START;
  if (isVowelKey) {
    // 5a. Previous unit was a consonant awaiting its vowel/matra
    if (currentState.mode === 'consonant') {
      const baseText =
        currentState.hasExplicitHalant && beforeCaret.endsWith('्')
          ? beforeCaret.slice(0, -1)
          : beforeCaret;

      if (key === 'a') {
        return {
          nextBefore: baseText,
          nextState: { mode: 'char_a' },
          handled: true
        };
      }

      const matraInfo = MATRA_FROM_CONSONANT[key];
      if (matraInfo) {
        return {
          nextBefore: baseText + matraInfo.matra,
          nextState: { mode: 'matra', lastMatraKey: matraInfo.key },
          handled: true
        };
      }
    }

    // 5b. Previous consonant absorbed single 'a' (`ka` -> `k` + `a`)
    if (currentState.mode === 'char_a') {
      const followup = CHAR_A_FOLLOWUP[key];
      if (followup) {
        return {
          nextBefore: beforeCaret + followup.char,
          nextState:
            followup.kind === 'matra'
              ? { mode: 'matra', lastMatraKey: followup.key }
              : { mode: 'vowel', lastVowelKey: followup.key },
          handled: true
        };
      }
    }

    // 5c. Previous unit was a matra -> check multi-key upgrade (i+i, e+e, u+u, o+o), else standalone vowel
    if (currentState.mode === 'matra' && currentState.lastMatraKey) {
      const upgrade = MATRA_UPGRADE[currentState.lastMatraKey]?.[key];
      if (upgrade) {
        return {
          nextBefore: beforeCaret.slice(0, -1) + upgrade.matra,
          nextState: { mode: 'matra', lastMatraKey: upgrade.key },
          handled: true
        };
      }
    }

    // 5d. Previous unit was a standalone vowel -> check multi-key upgrade (a+a, a+i, a+u, e+e, i+i, u+u, o+o)
    if (currentState.mode === 'vowel' && currentState.lastVowelKey) {
      const upgrade = STANDALONE_VOWEL_UPGRADE[currentState.lastVowelKey]?.[key];
      if (upgrade) {
        return {
          nextBefore: beforeCaret.slice(0, -1) + upgrade.char,
          nextState: { mode: 'vowel', lastVowelKey: upgrade.key },
          handled: true
        };
      }
    }

    // 5e. Fresh standalone vowel
    const standalone = STANDALONE_VOWEL_START[key];
    return {
      nextBefore: beforeCaret + standalone.char,
      nextState: { mode: 'vowel', lastVowelKey: standalone.key },
      handled: true
    };
  }

  // 6. Consonant keys
  if (currentState.mode === 'consonant' && !currentState.hasExplicitHalant) {
    // 6a. Special conjunct upgrade: k + s + h -> क्ष (\u0915\u094D\u0937)
    if (
      key === 'h' &&
      currentState.lastConsKey === 's' &&
      currentState.prevConsKey === 'k' &&
      beforeCaret.endsWith('क्स')
    ) {
      return {
        nextBefore: beforeCaret.slice(0, -3) + 'क्ष',
        nextState: {
          mode: 'consonant',
          lastConsKey: 'ksh',
          consCharLen: 3
        },
        handled: true
      };
    }

    // 6b. Special conjunct upgrade: G + y -> ज्ञ (\u091C\u094D\u091E)
    if (key === 'y' && currentState.lastConsKey === 'G' && beforeCaret.endsWith('ग')) {
      return {
        nextBefore: beforeCaret.slice(0, -1) + 'ज्ञ',
        nextState: {
          mode: 'consonant',
          lastConsKey: 'Gy',
          consCharLen: 3
        },
        handled: true
      };
    }

    // 6c. Standard digraph merge (k+h=ख, d+h=ध, ch+h=छ, s+h=श, etc.)
    const nextDigraphKey =
      currentState.lastConsKey ? DIGRAPH_NEXT[currentState.lastConsKey]?.[key] : undefined;
    if (nextDigraphKey && CONSONANT_MAP[nextDigraphKey]) {
      const prevLen = currentState.consCharLen || 1;
      const replacement = CONSONANT_MAP[nextDigraphKey];
      return {
        nextBefore: beforeCaret.slice(0, -prevLen) + replacement,
        nextState: {
          mode: 'consonant',
          lastConsKey: nextDigraphKey,
          prevConsKey: currentState.prevConsKey,
          consCharLen: replacement.length
        },
        handled: true
      };
    }

    // 6d. Consonant cluster joiner (no vowel typed between consonants -> auto halant join: e.g. p+r = प्र, k+y = क्य)
    const consChar = CONSONANT_MAP[key];
    if (consChar) {
      return {
        nextBefore: beforeCaret + '्' + consChar,
        nextState: {
          mode: 'consonant',
          lastConsKey: key,
          prevConsKey: currentState.lastConsKey,
          consCharLen: consChar.length
        },
        handled: true
      };
    }
  }

  // Explicit halant already present (`~`): attach next consonant cleanly without extra '्'
  if (currentState.mode === 'consonant' && currentState.hasExplicitHalant) {
    const consChar = CONSONANT_MAP[key];
    if (consChar) {
      return {
        nextBefore: beforeCaret + consChar,
        nextState: {
          mode: 'consonant',
          lastConsKey: key,
          consCharLen: consChar.length
        },
        handled: true
      };
    }
  }

  // Fresh consonant after space, vowel, matra, char_a, or punctuation
  const consChar = CONSONANT_MAP[key];
  if (consChar) {
    return {
      nextBefore: beforeCaret + consChar,
      nextState: {
        mode: 'consonant',
        lastConsKey: key,
        consCharLen: consChar.length
      },
      handled: true
    };
  }

  return { nextBefore: beforeCaret, nextState: currentState, handled: false };
}
