'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Keyboard, X } from 'lucide-react';
import {
  LAST_HINDI_MODE_STORAGE_KEY,
  TYPING_LANG_STORAGE_KEY,
  TypingLanguage
} from '@/utils/hindiTransliterate';
import { PHONETIC_CHEAT_GROUPS } from '@/utils/phoneticHindi';
import { REMINGTON_CHEAT_GROUPS } from '@/utils/remingtonGail';

interface TypingLanguageToggleProps {
  value: TypingLanguage;
  onChange: (lang: TypingLanguage) => void;
  compact?: boolean;
  className?: string;
}

export function readStoredTypingLanguage(): TypingLanguage {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(TYPING_LANG_STORAGE_KEY);
  if (stored === 'remington') return 'remington';
  if (stored === 'phonetic' || stored === 'hi') return 'phonetic';
  return 'en';
}

export function saveTypingLanguage(lang: TypingLanguage) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TYPING_LANG_STORAGE_KEY, lang);
  if (lang === 'phonetic' || lang === 'remington') {
    window.localStorage.setItem(LAST_HINDI_MODE_STORAGE_KEY, lang);
  }
}

function getPreferredHindiMode(): 'phonetic' | 'remington' {
  if (typeof window === 'undefined') return 'phonetic';
  return window.localStorage.getItem(LAST_HINDI_MODE_STORAGE_KEY) === 'remington'
    ? 'remington'
    : 'phonetic';
}

/**
 * 3-mode typing selector: English | Phonetic Hindi | Remington GAIL (Mangal Unicode),
 * with Ctrl+M quick toggle and context-aware `? Keys` layout reference card.
 */
export const TypingLanguageToggle: React.FC<TypingLanguageToggleProps> = ({
  value,
  onChange,
  compact = false,
  className = ''
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isHindiMode = value === 'phonetic' || value === 'remington';

  const handleSelect = (next: TypingLanguage) => {
    saveTypingLanguage(next);
    onChange(next);
    if (next === 'en') setShowGuide(false);
  };

  // Global Ctrl+M toggles between English and the user's preferred Hindi mode (Phonetic or Remington)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const next: TypingLanguage = value === 'en' ? getPreferredHindiMode() : 'en';
        saveTypingLanguage(next);
        onChange(next);
        if (next === 'en') setShowGuide(false);
      } else if (e.key === 'Escape' && showGuide) {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [value, onChange, showGuide]);

  useEffect(() => {
    if (!showGuide) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowGuide(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showGuide]);

  const activeGroups = value === 'remington' ? REMINGTON_CHEAT_GROUPS : PHONETIC_CHEAT_GROUPS;

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <div
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 select-none"
        title="Switch typing mode: English / Phonetic / Remington GAIL (Ctrl + M)"
      >
        {!compact && (
          <span className="hidden lg:inline-flex items-center gap-1 pl-2 pr-1 text-[10px] font-black uppercase tracking-wider text-slate-500">
            <Keyboard className="w-3.5 h-3.5 text-slate-500" />
            <span>Type:</span>
          </span>
        )}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelect('en')}
          className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
            value === 'en'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
          }`}
        >
          {compact ? 'EN' : 'EN English'}
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelect('phonetic')}
          className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
            value === 'phonetic'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-red-700 hover:bg-white/70'
          }`}
          title="Hinglish sound-based Hindi typing (k -> क, m -> म)"
        >
          <span className="text-xs leading-none">अ</span>
          <span>Phonetic</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => handleSelect('remington')}
          className={`px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer flex items-center gap-1 ${
            value === 'remington'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-amber-700 hover:bg-white/70'
          }`}
          title="Mangal Remington GAIL / KrutiDev typewriter layout (d -> क, k -> ा)"
        >
          <span className="text-xs leading-none">अ</span>
          <span>Remington</span>
        </button>

        {isHindiMode && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowGuide((prev) => !prev)}
            className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-0.5 ${
              showGuide
                ? 'bg-red-100 text-red-700'
                : 'text-slate-500 hover:text-red-700 hover:bg-white/80'
            }`}
            title="Show Keyboard Key Guide"
            aria-label="Show Keyboard Key Guide"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {!compact && <span className="hidden sm:inline text-[10px]">Keys</span>}
          </button>
        )}
      </div>

      {showGuide && isHindiMode && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute right-0 top-full mt-2 z-[95] w-80 sm:w-[430px] bg-white border border-slate-200 rounded-2xl shadow-2xl p-3.5 text-left animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2.5">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                {value === 'remington'
                  ? 'Remington GAIL (Mangal Unicode) Keys'
                  : 'Instant Phonetic Hindi Keys'}
              </h4>
              <p className="text-[10px] text-slate-500">
                {value === 'remington'
                  ? 'Traditional newspaper / KrutiDev QWERTY layout • Toggle: Ctrl+M'
                  : 'Type karte hi turant Hindi banegi • Toggle: Ctrl+M'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              title="Close guide"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div
                  className={`text-[10px] font-black uppercase tracking-wider ${
                    value === 'remington' ? 'text-amber-700' : 'text-red-600'
                  }`}
                >
                  {group.title}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-2 py-1 rounded-lg border border-slate-100"
                    >
                      <code className="font-mono font-bold text-slate-700 shrink-0">{item.keys}</code>
                      <span className="font-bold text-slate-900 text-right">{item.hindi}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
