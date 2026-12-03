import { API_BASE_URL } from '@/config/env';

export type TypingLanguage = 'en' | 'phonetic' | 'remington';

export const TYPING_LANG_STORAGE_KEY = 'vartiq_typing_lang';
export const LAST_HINDI_MODE_STORAGE_KEY = 'vartiq_last_hindi_mode';

const MAX_CLIENT_CACHE = 2000;
const clientCache = new Map<string, string[]>();
const inFlightRequests = new Map<string, Promise<string[]>>();

function storeCache(key: string, suggestions: string[]) {
  if (clientCache.size >= MAX_CLIENT_CACHE) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  clientCache.set(key, suggestions);
}

export function getCachedHindiSuggestions(word: string): string[] | null {
  const clean = word.trim();
  if (!clean) return null;
  return clientCache.get(`${clean.toLowerCase()}::5`) || null;
}

/**
 * Fetch Hindi phonetic transliteration suggestions for a Latin word via backend proxy.
 * Results are cached in memory and deduplicated in-flight for crisp typing performance.
 */
export async function fetchHindiSuggestions(
  word: string,
  num: number = 5
): Promise<string[]> {
  const clean = word.trim();
  if (!clean || !/[a-zA-Z]/.test(clean)) return clean ? [clean] : [];

  const cacheKey = `${clean.toLowerCase()}::${num}`;
  const cached = clientCache.get(cacheKey);
  if (cached) return cached;

  const existingPromise = inFlightRequests.get(cacheKey);
  if (existingPromise) return existingPromise;

  const requestPromise = (async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/tools/transliterate?q=${encodeURIComponent(clean)}&num=${num}`,
        { method: 'GET', cache: 'force-cache' }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const raw: string[] = Array.isArray(json?.data?.suggestions)
        ? json.data.suggestions
        : [];
      const suggestions = Array.from(
        new Set([...raw.filter(Boolean), clean])
      );
      if (raw.length > 0 && !json?.data?.fallback) {
        storeCache(cacheKey, suggestions);
      }
      return suggestions;
    } catch {
      return [clean];
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

export interface WordAtCaret {
  word: string;
  start: number;
  end: number;
}

/**
 * Extracts the Latin word immediately preceding (or ending at) the caret index.
 */
export function extractLatinWordBeforeCaret(
  text: string,
  caret: number
): WordAtCaret | null {
  if (!text || caret <= 0) return null;
  const before = text.slice(0, caret);
  const match = before.match(/([a-zA-Z]+)$/);
  if (!match) return null;
  const word = match[1];
  const start = caret - word.length;
  // Do not transliterate inside URLs or email-like tokens
  if (start > 0 && /[:/.@_]/.test(text[start - 1])) {
    return null;
  }
  return { word, start, end: caret };
}

export const COMMIT_DELIMITERS = new Set([
  ' ',
  ',',
  '.',
  '!',
  '?',
  ';',
  ':',
  ')',
  ']',
  '"',
  "'",
  '-',
  '/'
]);
