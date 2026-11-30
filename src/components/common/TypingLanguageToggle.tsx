'use client';

import React, { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { TypingLanguage, TYPING_LANG_STORAGE_KEY } from '@/utils/hindiTransliterate';

interface TypingLanguageToggleProps {
  value: TypingLanguage;
  onChange: (lang: TypingLanguage) => void;
  compact?: boolean;
  className?: string;
}

export function readStoredTypingLanguage(): TypingLanguage {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(TYPING_LANG_STORAGE_KEY);
  return stored === 'hi' ? 'hi' : 'en';
}

export function saveTypingLanguage(lang: TypingLanguage) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TYPING_LANG_STORAGE_KEY, lang);
  }
}

/**
 * Global/Toolbar toggle switching between English and Phonetic Hindi typing (Ctrl+M).
 */
export const TypingLanguageToggle: React.FC<TypingLanguageToggleProps> = ({
  value,
  onChange,
  compact = false,
  className = ''
}) => {
  const handleSelect = (next: TypingLanguage) => {
    saveTypingLanguage(next);
    onChange(next);
  };

  // Global Ctrl+M shortcut while working inside the form
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const next: TypingLanguage = value === 'en' ? 'hi' : 'en';
        saveTypingLanguage(next);
        onChange(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [value, onChange]);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1 select-none ${className}`}
      title="Switch typing language (Shortcut: Ctrl + M)"
    >
      {!compact && (
        <span className="hidden md:inline-flex items-center gap-1 pl-2 pr-1 text-[10px] font-black uppercase tracking-wider text-slate-500">
          <Keyboard className="w-3.5 h-3.5 text-slate-500" />
          <span>Type:</span>
        </span>
      )}

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => handleSelect('en')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
          value === 'en'
            ? 'bg-slate-900 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
        }`}
      >
        EN {compact ? '' : 'English'}
      </button>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => handleSelect('hi')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
          value === 'hi'
            ? 'bg-red-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-red-700 hover:bg-white/70'
        }`}
      >
        <span className="text-xs leading-none">अ</span>
        <span>{compact ? 'हिन्दी' : 'हिन्दी'}</span>
      </button>
    </div>
  );
};
