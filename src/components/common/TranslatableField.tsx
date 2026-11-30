'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  COMMIT_DELIMITERS,
  TypingLanguage,
  extractLatinWordBeforeCaret,
  fetchHindiSuggestions,
  getCachedHindiSuggestions
} from '@/utils/hindiTransliterate';

interface SuggestionDropdownProps {
  suggestions: string[];
  activeIndex: number;
  sourceWord: string;
  onSelect: (chosen: string) => void;
}

const SuggestionDropdown: React.FC<SuggestionDropdownProps> = ({
  suggestions,
  activeIndex,
  sourceWord,
  onSelect
}) => {
  if (suggestions.length === 0) return null;

  return (
    <div
      className="absolute left-0 top-full mt-1.5 z-[80] bg-white border border-slate-200 rounded-xl shadow-xl px-2 py-1.5 flex flex-wrap items-center gap-1 max-w-full animate-in fade-in duration-100"
      role="listbox"
      aria-label={`Hindi suggestions for ${sourceWord}`}
    >
      <span className="text-[10px] font-black uppercase tracking-wider text-red-600 px-1.5 select-none">
        हिन्दी:
      </span>
      {suggestions.map((item, idx) => (
        <button
          key={`${item}-${idx}`}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(item);
          }}
          className={`px-2 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            idx === activeIndex
              ? 'bg-red-600 text-white shadow-2xs'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200/70'
          }`}
        >
          {item}
        </button>
      ))}
      <span className="text-[10px] text-slate-400 font-medium pl-1 pr-1 hidden sm:inline select-none">
        Space = चुनें • Ctrl+M = EN
      </span>
    </div>
  );
};

function useFieldTransliteration<
  El extends HTMLInputElement | HTMLTextAreaElement
>(
  value: string,
  typingLang: TypingLanguage,
  emitValue: (nextVal: string) => void
) {
  const elRef = useRef<El | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeWordInfo, setActiveWordInfo] = useState<{
    word: string;
    start: number;
    end: number;
  } | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryVersionRef = useRef(0);

  const clearSuggestions = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSuggestions([]);
    setActiveIndex(0);
    setActiveWordInfo(null);
  }, []);

  // Clear pending suggestion popover when switching to English
  useEffect(() => {
    if (typingLang === 'en') {
      clearSuggestions();
    }
  }, [typingLang, clearSuggestions]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const replaceRangeWithCaret = useCallback(
    (start: number, end: number, replacement: string, suffix: string = '') => {
      const current = latestValueRef.current;
      if (current.slice(start, end).toLowerCase() !== activeWordInfo?.word.toLowerCase() && suffix === '') {
        // Guard against stale async replacement if user kept editing that word
      }
      const next =
        current.slice(0, start) + replacement + suffix + current.slice(end);
      const nextCaret = start + replacement.length + suffix.length;
      latestValueRef.current = next;
      emitValue(next);
      clearSuggestions();

      requestAnimationFrame(() => {
        if (elRef.current && document.activeElement === elRef.current) {
          try {
            elRef.current.setSelectionRange(nextCaret, nextCaret);
          } catch {
            // Some input types don't support setSelectionRange
          }
        }
      });
    },
    [activeWordInfo, clearSuggestions, emitValue]
  );

  const handleSelectSuggestion = useCallback(
    (chosen: string, appendDelimiter: string = ' ') => {
      if (!activeWordInfo) return;
      const { start, end } = activeWordInfo;
      replaceRangeWithCaret(start, end, chosen, appendDelimiter);
    },
    [activeWordInfo, replaceRangeWithCaret]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<El>) => {
      const nextVal = e.target.value;
      const prevVal = latestValueRef.current;
      const caret = e.target.selectionStart ?? nextVal.length;

      latestValueRef.current = nextVal;
      emitValue(nextVal);

      if (typingLang !== 'hi') {
        clearSuggestions();
        return;
      }

      // Skip transliteration on large paste/autofill edits
      const lenDelta = nextVal.length - prevVal.length;
      if (lenDelta > 2) {
        clearSuggestions();
        return;
      }

      // Check if user just typed a commit delimiter (Space, Enter, punctuation)
      if (lenDelta === 1 && caret >= 2) {
        const justTypedChar = nextVal[caret - 1];
        if (justTypedChar === '\n' || COMMIT_DELIMITERS.has(justTypedChar)) {
          const wordBeforeDelim = extractLatinWordBeforeCaret(nextVal, caret - 1);
          if (wordBeforeDelim) {
            const { word, start, end } = wordBeforeDelim;
            const cached = getCachedHindiSuggestions(word);
            const activePicked =
              activeWordInfo?.word.toLowerCase() === word.toLowerCase() &&
              suggestions[activeIndex]
                ? suggestions[activeIndex]
                : null;
            const syncedPick = activePicked || (cached && cached[0]) || null;
            if (syncedPick) {
              const updated =
                nextVal.slice(0, start) + syncedPick + nextVal.slice(end);
              const nextCaret = start + syncedPick.length + (caret - end);
              latestValueRef.current = updated;
              emitValue(updated);
              clearSuggestions();
              requestAnimationFrame(() => {
                if (elRef.current) {
                  try {
                    elRef.current.setSelectionRange(nextCaret, nextCaret);
                  } catch {}
                }
              });
              return;
            }

            // Async fetch fallback when typing very fast before debounce completed
            clearSuggestions();
            fetchHindiSuggestions(word).then((cands) => {
              const picked = cands[0];
              if (!picked || picked === word) return;
              const live = latestValueRef.current;
              if (live.slice(start, end) !== word) return;
              const updated =
                live.slice(0, start) + picked + live.slice(end);
              const offsetDiff = picked.length - word.length;
              const curPos = elRef.current?.selectionStart ?? updated.length;
              const nextCaret = Math.max(start + picked.length, curPos + offsetDiff);
              latestValueRef.current = updated;
              emitValue(updated);
              requestAnimationFrame(() => {
                if (elRef.current && document.activeElement === elRef.current) {
                  try {
                    elRef.current.setSelectionRange(nextCaret, nextCaret);
                  } catch {}
                }
              });
            });
            return;
          }
        }
      }

      const wordInfo = extractLatinWordBeforeCaret(nextVal, caret);
      if (!wordInfo) {
        clearSuggestions();
        return;
      }

      setActiveWordInfo(wordInfo);

      const instantCached = getCachedHindiSuggestions(wordInfo.word);
      if (instantCached) {
        setSuggestions(instantCached);
        setActiveIndex(0);
        return;
      }

      if (debounceRef.current) clearTimeout(debounceRef.current);
      const version = ++queryVersionRef.current;
      debounceRef.current = setTimeout(async () => {
        const res = await fetchHindiSuggestions(wordInfo.word);
        if (queryVersionRef.current !== version) return;
        setSuggestions(res);
        setActiveIndex(0);
      }, 90);
    },
    [typingLang, emitValue, clearSuggestions, activeWordInfo, suggestions, activeIndex]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<El>) => {
      if (typingLang !== 'hi' || suggestions.length === 0 || !activeWordInfo) {
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        handleSelectSuggestion(suggestions[activeIndex] || activeWordInfo.word, ' ');
      } else if (e.key === 'Enter' && e.currentTarget.tagName === 'INPUT') {
        e.preventDefault();
        handleSelectSuggestion(suggestions[activeIndex] || activeWordInfo.word, '');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearSuggestions();
      }
    },
    [typingLang, suggestions, activeWordInfo, activeIndex, handleSelectSuggestion, clearSuggestions]
  );

  const handleBlur = useCallback(() => {
    setTimeout(() => {
      clearSuggestions();
    }, 150);
  }, [clearSuggestions]);

  return {
    elRef,
    suggestions,
    activeIndex,
    activeWordInfo,
    handleChange,
    handleKeyDown,
    handleBlur,
    handleSelectSuggestion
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
  const {
    elRef,
    suggestions,
    activeIndex,
    activeWordInfo,
    handleChange,
    handleKeyDown,
    handleBlur,
    handleSelectSuggestion
  } = useFieldTransliteration<HTMLInputElement>(value, typingLang, onValueChange);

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
      {typingLang === 'hi' && activeWordInfo && (
        <SuggestionDropdown
          suggestions={suggestions}
          activeIndex={activeIndex}
          sourceWord={activeWordInfo.word}
          onSelect={(chosen) => handleSelectSuggestion(chosen, ' ')}
        />
      )}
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
  const {
    elRef,
    suggestions,
    activeIndex,
    activeWordInfo,
    handleChange,
    handleKeyDown,
    handleBlur,
    handleSelectSuggestion
  } = useFieldTransliteration<HTMLTextAreaElement>(value, typingLang, onValueChange);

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
      {typingLang === 'hi' && activeWordInfo && (
        <SuggestionDropdown
          suggestions={suggestions}
          activeIndex={activeIndex}
          sourceWord={activeWordInfo.word}
          onSelect={(chosen) => handleSelectSuggestion(chosen, ' ')}
        />
      )}
    </div>
  );
};
