'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { TypingLanguage } from '@/utils/hindiTransliterate';
import { INITIAL_PHONETIC_STATE, PhoneticState } from '@/utils/phoneticHindi';
import {
  inferHindiTypingState,
  isHindiTypingActive,
  isHindiTypingKey,
  stepHindiTyping
} from '@/utils/hindiTypingMode';

/**
 * Shared real-time Hindi Unicode hook for `<input>` and `<textarea>` fields.
 * Converts keystrokes immediately at the caret using Phonetic or Remington GAIL layout.
 */
function useHindiFieldTyping<
  El extends HTMLInputElement | HTMLTextAreaElement
>(
  value: string,
  typingLang: TypingLanguage,
  emitValue: (nextVal: string) => void
) {
  const elRef = useRef<El | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const phoneticStateRef = useRef<PhoneticState>(INITIAL_PHONETIC_STATE);
  const lastCaretRef = useRef<number>(-1);
  const backspacePendingRef = useRef(false);

  useEffect(() => {
    phoneticStateRef.current = INITIAL_PHONETIC_STATE;
    lastCaretRef.current = -1;
  }, [typingLang]);

  const scheduleCaretRestore = useCallback((pos: number) => {
    requestAnimationFrame(() => {
      const el = elRef.current;
      if (!el || document.activeElement !== el) return;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Ignore input types that do not support setSelectionRange
      }
    });
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<El>) => {
      if (
        !isHindiTypingActive(typingLang) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.nativeEvent.isComposing
      ) {
        return;
      }

      if (e.key === 'Backspace') {
        backspacePendingRef.current = true;
        return;
      }

      if (!isHindiTypingKey(typingLang, e.key)) {
        if (e.key.length === 1 || ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) {
          phoneticStateRef.current = INITIAL_PHONETIC_STATE;
          lastCaretRef.current = -1;
        }
        return;
      }

      e.preventDefault();
      const el = e.currentTarget;
      const currentVal = latestValueRef.current;
      const selStart = el.selectionStart ?? currentVal.length;
      const selEnd = el.selectionEnd ?? currentVal.length;
      const before = currentVal.slice(0, selStart);
      const after = currentVal.slice(selEnd);

      const activeState =
        selStart !== selEnd || selStart !== lastCaretRef.current
          ? inferHindiTypingState(typingLang, before)
          : phoneticStateRef.current;

      const { nextBefore, nextState, handled } = stepHindiTyping(
        typingLang,
        before,
        e.key,
        activeState
      );
      if (!handled) return;

      const nextVal = nextBefore + after;
      const nextCaret = nextBefore.length;

      latestValueRef.current = nextVal;
      phoneticStateRef.current = nextState;
      lastCaretRef.current = nextCaret;
      emitValue(nextVal);
      scheduleCaretRestore(nextCaret);
    },
    [typingLang, emitValue, scheduleCaretRestore]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<El>) => {
      const nextVal = e.target.value;
      const prevVal = latestValueRef.current;
      const caret = e.target.selectionStart ?? nextVal.length;

      if (backspacePendingRef.current) {
        backspacePendingRef.current = false;
        latestValueRef.current = nextVal;
        phoneticStateRef.current = inferHindiTypingState(typingLang, nextVal.slice(0, caret));
        lastCaretRef.current = caret;
        emitValue(nextVal);
        return;
      }

      // Mobile virtual keyboard fallback (keydown sends 'Unidentified' on Android)
      const lenDelta = nextVal.length - prevVal.length;
      if (isHindiTypingActive(typingLang) && lenDelta === 1 && caret >= 1) {
        const typedChar = nextVal[caret - 1];
        if (isHindiTypingKey(typingLang, typedChar)) {
          const before = nextVal.slice(0, caret - 1);
          const after = nextVal.slice(caret);
          const activeState =
            caret - 1 !== lastCaretRef.current
              ? inferHindiTypingState(typingLang, before)
              : phoneticStateRef.current;

          const { nextBefore, nextState, handled } = stepHindiTyping(
            typingLang,
            before,
            typedChar,
            activeState
          );
          if (handled) {
            const fixedVal = nextBefore + after;
            const nextCaret = nextBefore.length;
            latestValueRef.current = fixedVal;
            phoneticStateRef.current = nextState;
            lastCaretRef.current = nextCaret;
            emitValue(fixedVal);
            scheduleCaretRestore(nextCaret);
            return;
          }
        }
      }

      latestValueRef.current = nextVal;
      phoneticStateRef.current = INITIAL_PHONETIC_STATE;
      lastCaretRef.current = -1;
      emitValue(nextVal);
    },
    [typingLang, emitValue, scheduleCaretRestore]
  );

  const handleBlur = useCallback(() => {
    phoneticStateRef.current = INITIAL_PHONETIC_STATE;
    lastCaretRef.current = -1;
    backspacePendingRef.current = false;
  }, []);

  return {
    elRef,
    handleKeyDown,
    handleChange,
    handleBlur
  };
}

interface BaseTranslatableProps {
  value: string;
  onValueChange: (val: string) => void;
  typingLang: TypingLanguage;
  wrapperClassName?: string;
}

export type TranslatableInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
> &
  BaseTranslatableProps;

export const TranslatableInput: React.FC<TranslatableInputProps> = ({
  value,
  onValueChange,
  typingLang,
  wrapperClassName = '',
  onKeyDown,
  onBlur,
  ...rest
}) => {
  const { elRef, handleKeyDown, handleChange, handleBlur } =
    useHindiFieldTyping<HTMLInputElement>(value, typingLang, onValueChange);

  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      <input
        {...rest}
        ref={elRef}
        value={value}
        onChange={handleChange}
        onKeyDown={(e) => {
          handleKeyDown(e);
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          handleBlur();
          onBlur?.(e);
        }}
      />
    </div>
  );
};

export type TranslatableTextareaProps = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
> &
  BaseTranslatableProps;

export const TranslatableTextarea: React.FC<TranslatableTextareaProps> = ({
  value,
  onValueChange,
  typingLang,
  wrapperClassName = '',
  onKeyDown,
  onBlur,
  ...rest
}) => {
  const { elRef, handleKeyDown, handleChange, handleBlur } =
    useHindiFieldTyping<HTMLTextAreaElement>(value, typingLang, onValueChange);

  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      <textarea
        {...rest}
        ref={elRef}
        value={value}
        onChange={handleChange}
        onKeyDown={(e) => {
          handleKeyDown(e);
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          handleBlur();
          onBlur?.(e);
        }}
      />
    </div>
  );
};
