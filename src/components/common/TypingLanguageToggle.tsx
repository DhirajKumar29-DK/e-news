'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Keyboard, X } from 'lucide-react';
import { TypingLanguage, TYPING_LANG_STORAGE_KEY } from '@/utils/hindiTransliterate';
import { PHONETIC_CHEAT_GROUPS } from '@/utils/phoneticHindi';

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
 * Global/Toolbar toggle switching between English and Instant Phonetic Hindi typing (Ctrl+M),
 * with a quick `?` Phonetic Key Guide popover when Hindi mode is active.
 */
export const TypingLanguageToggle: React.FC<TypingLanguageToggleProps> = ({
  value,
  onChange,
  compact = false,
  className = ''
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleSelect = (next: TypingLanguage) => {
    saveTypingLanguage(next);
    onChange(next);
    if (next === 'en') setShowGuide(false);
  };

  // Global Ctrl+M shortcut while working inside the form
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const next: TypingLanguage = value === 'en' ? 'hi' : 'en';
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

  // Close key guide popover on outside click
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

  return (
    <div ref={containerRef} className={`relative inline-flex items-center ${className}`}>
      <div
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 select-none"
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
          <span>हिन्दी</span>
        </button>

        {value === 'hi' && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowGuide((prev) => !prev)}
            className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-0.5 ${
              showGuide
                ? 'bg-red-100 text-red-700'
                : 'text-slate-500 hover:text-red-700 hover:bg-white/80'
            }`}
            title="Hindi Phonetic Key Guide (?)"
            aria-label="Toggle Hindi Phonetic Key Guide"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {!compact && <span className="hidden sm:inline text-[10px]">Keys</span>}
          </button>
        )}
      </div>

      {showGuide && value === 'hi' && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute right-0 top-full mt-2 z-[95] w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3.5 text-left animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2.5">
            <div>
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Instant Phonetic Hindi Keys
              </h4>
              <p className="text-[10px] text-slate-500">
                Type karte hi turant Hindi banegi • Switch: Ctrl+M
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
            {PHONETIC_CHEAT_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-red-600">
                  {group.title}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 px-2 py-1 rounded-lg border border-slate-100"
                    >
                      <code className="font-mono font-bold text-slate-700">{item.keys}</code>
                      <span className="font-bold text-slate-900">{item.hindi}</span>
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
