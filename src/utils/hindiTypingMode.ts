import { TypingLanguage } from '@/utils/hindiTransliterate';
import {
  INITIAL_PHONETIC_STATE,
  PHONETIC_PRINTABLE_KEY_RE,
  PhoneticState,
  inferPhoneticStateFromText,
  stepPhoneticHindi
} from '@/utils/phoneticHindi';
import { isRemingtonKey, stepRemingtonGail } from '@/utils/remingtonGail';

export interface HindiTypingStepResult {
  nextBefore: string;
  nextState: PhoneticState;
  handled: boolean;
}

export function isHindiTypingActive(lang: TypingLanguage): boolean {
  return lang === 'phonetic' || lang === 'remington';
}

export function isHindiTypingKey(lang: TypingLanguage, key: string): boolean {
  if (lang === 'phonetic') return PHONETIC_PRINTABLE_KEY_RE.test(key);
  if (lang === 'remington') return isRemingtonKey(key);
  return false;
}

export function inferHindiTypingState(lang: TypingLanguage, beforeCaret: string): PhoneticState {
  if (lang === 'phonetic') {
    return inferPhoneticStateFromText(beforeCaret);
  }
  return INITIAL_PHONETIC_STATE;
}

/**
 * Unified real-time Hindi Unicode keystroke dispatcher supporting both Phonetic and Remington GAIL layouts.
 */
export function stepHindiTyping(
  lang: TypingLanguage,
  beforeCaret: string,
  key: string,
  phoneticState: PhoneticState
): HindiTypingStepResult {
  if (lang === 'phonetic') {
    const res = stepPhoneticHindi(beforeCaret, key, phoneticState);
    return { nextBefore: res.nextBefore, nextState: res.nextState, handled: res.handled };
  }
  if (lang === 'remington') {
    const res = stepRemingtonGail(beforeCaret, key);
    return { nextBefore: res.nextBefore, nextState: INITIAL_PHONETIC_STATE, handled: res.handled };
  }
  return { nextBefore: beforeCaret, nextState: phoneticState, handled: false };
}
