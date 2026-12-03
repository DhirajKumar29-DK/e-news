'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Bold, Italic, Underline,
  List, ListOrdered, Quote, Link as LinkIcon, Unlink,
  Undo2, Redo2, RemoveFormatting,
  Maximize2, Minimize2, X, Heading2, Heading3, Pilcrow,
  Palette, Highlighter, ChevronDown, Check,
  Search, Globe, FileText, ExternalLink, Loader2, PieChart
} from 'lucide-react';
import { articleService, ArticleData } from '@/services/articleService';
import { TypingLanguage } from '@/utils/hindiTransliterate';
import { INITIAL_PHONETIC_STATE, PhoneticState } from '@/utils/phoneticHindi';
import {
  inferHindiTypingState,
  isHindiTypingActive,
  isHindiTypingKey,
  stepHindiTyping
} from '@/utils/hindiTypingMode';
import {
  TypingLanguageToggle,
  readStoredTypingLanguage
} from '@/components/common/TypingLanguageToggle';
import { InsertVisualModal } from '@/components/admin/InsertVisualModal';
import {
  ArticleVisualConfig,
  parseVisualConfigFromElement
} from '@/utils/articleVisualBuilder';

const COLOR_PALETTE = [
  { name: 'Dark Slate', value: '#0f172a' },
  { name: 'Jagran Red', value: '#dc2626' },
  { name: 'Ocean Blue', value: '#2563eb' },
  { name: 'Emerald Green', value: '#16a34a' },
  { name: 'Amber Orange', value: '#ea580c' },
  { name: 'Purple', value: '#9333ea' },
  { name: 'Rose Pink', value: '#e11d48' },
  { name: 'Muted Gray', value: '#64748b' }
];

const HIGHLIGHT_PALETTE = [
  { name: 'Classic Yellow', value: '#fef08a', isClear: false },
  { name: 'Neon Green', value: '#bbf7d0', isClear: false },
  { name: 'Sky Cyan', value: '#bae6fd', isClear: false },
  { name: 'Soft Pink', value: '#fbcfe8', isClear: false },
  { name: 'Warm Amber', value: '#fed7aa', isClear: false },
  { name: 'Lavender', value: '#e9d5ff', isClear: false },
  { name: 'Remove Highlight', value: 'transparent', isClear: true }
];

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  label?: string;
  placeholder?: string;
  typingLang?: TypingLanguage;
  onTypingLangChange?: (lang: TypingLanguage) => void;
}

export default function RichTextEditor({
  value,
  onChange,
  label = 'Story Content',
  placeholder = 'Write the complete news story here... Use H2/H3 for subheadings, bullet points for facts, quotes for statements.',
  typingLang: controlledTypingLang,
  onTypingLangChange
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const modalEditorRef = useRef<HTMLDivElement>(null);
  const isFirstLoad = useRef(true);
  const lastContentRef = useRef(value || '');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTweetModalOpen, setIsTweetModalOpen] = useState(false);
  const [isVisualModalOpen, setIsVisualModalOpen] = useState(false);
  const [editingVisualConfig, setEditingVisualConfig] = useState<ArticleVisualConfig | null>(null);
  const editingVisualElRef = useRef<HTMLElement | null>(null);
  const [tweetInput, setTweetInput] = useState('');
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isHighlightPickerOpen, setIsHighlightPickerOpen] = useState(false);
  const [currentColor, setCurrentColor] = useState('#0f172a');
  const [currentHighlight, setCurrentHighlight] = useState('#fef08a');
  const savedRangeRef = useRef<Range | null>(null);

  // Dual English / Hindi Phonetic Typing State
  const [internalTypingLang, setInternalTypingLang] = useState<TypingLanguage>('en');
  useEffect(() => {
    if (!controlledTypingLang) {
      setInternalTypingLang(readStoredTypingLanguage());
    }
  }, [controlledTypingLang]);
  const activeTypingLang = controlledTypingLang ?? internalTypingLang;
  const handleTypingLangChange = useCallback(
    (next: TypingLanguage) => {
      if (onTypingLangChange) {
        onTypingLangChange(next);
      } else {
        setInternalTypingLang(next);
      }
    },
    [onTypingLangChange]
  );

  const phoneticStateRef = useRef<PhoneticState>(INITIAL_PHONETIC_STATE);
  const lastEditorCaretRef = useRef<{ node: Text; offset: number } | null>(null);
  const backspacePendingRef = useRef(false);
  const unidentifiedKeyRef = useRef(false);

  const resetEditorPhoneticState = useCallback(() => {
    phoneticStateRef.current = INITIAL_PHONETIC_STATE;
    lastEditorCaretRef.current = null;
  }, []);

  useEffect(() => {
    resetEditorPhoneticState();
  }, [activeTypingLang, resetEditorPhoneticState]);

  // Link Modal States (SEO Linking Engine)
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkTab, setLinkTab] = useState<'internal' | 'external'>('internal');
  const [linkAnchorText, setLinkAnchorText] = useState('');
  const [internalSearch, setInternalSearch] = useState('');
  const [internalResults, setInternalResults] = useState<ArticleData[]>([]);
  const [isSearchingInternal, setIsSearchingInternal] = useState(false);
  const [selectedInternalArticle, setSelectedInternalArticle] = useState<ArticleData | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [isNofollow, setIsNofollow] = useState(false);
  const [openInNewTab, setOpenInNewTab] = useState(true);
  const [linkError, setLinkError] = useState('');

  // Active state trackers for buttons
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    ul: false,
    ol: false,
    h2: false,
    h3: false,
    p: false,
    blockquote: false
  });

  const updateActiveStates = useCallback(() => {
    if (typeof document === 'undefined') return;
    try {
      const bold = document.queryCommandState('bold');
      const italic = document.queryCommandState('italic');
      const underline = document.queryCommandState('underline');
      const ul = document.queryCommandState('insertUnorderedList');
      const ol = document.queryCommandState('insertOrderedList');

      const blockValue = (document.queryCommandValue('formatBlock') || '').toLowerCase();
      const h2 = blockValue === 'h2' || blockValue.includes('h2');
      const h3 = blockValue === 'h3' || blockValue.includes('h3');
      const p = blockValue === 'p' || blockValue.includes('p');
      const blockquote = blockValue === 'blockquote' || blockValue.includes('blockquote');

      setActiveFormats({
        bold,
        italic,
        underline,
        ul,
        ol,
        h2,
        h3,
        p,
        blockquote
      });
    } catch {
      // Ignore if document selection is empty
    }
  }, []);

  const getTarget = useCallback(() => (isFullscreen ? modalEditorRef.current : editorRef.current), [isFullscreen]);

  // Synchronize editor content when value is initialized or updated externally
  useEffect(() => {
    if (!editorRef.current) return;
    if (isFirstLoad.current) {
      if (value) {
        editorRef.current.innerHTML = value;
        lastContentRef.current = value;
        isFirstLoad.current = false;
      }
      return;
    }
    // Only update innerHTML if value changed externally and differs from what was typed/formatted
    if (value !== lastContentRef.current && document.activeElement !== editorRef.current) {
      editorRef.current.innerHTML = value || '';
      lastContentRef.current = value || '';
    }
  }, [value]);

  // Synchronize modal editor with current content when opening fullscreen
  useEffect(() => {
    if (isFullscreen && modalEditorRef.current) {
      modalEditorRef.current.innerHTML = editorRef.current ? editorRef.current.innerHTML : value;
    }
  }, [isFullscreen, value]);

  const handleInput = () => {
    const targetRef = isFullscreen ? modalEditorRef : editorRef;
    if (targetRef.current) {
      const html = targetRef.current.innerHTML;
      // If user clears everything, don't leave rogue <br>
      const cleanVal = html === '<p><br></p>' || html === '<br>' ? '' : html;
      lastContentRef.current = cleanVal;
      onChange(cleanVal);
      // Sync other editor
      if (isFullscreen && editorRef.current) {
        editorRef.current.innerHTML = cleanVal;
      } else if (!isFullscreen && modalEditorRef.current) {
        modalEditorRef.current.innerHTML = cleanVal;
      }
      updateActiveStates();
    }
  };

  const ensureCaretTextNode = (range: Range): { node: Text; offset: number } | null => {
    if (range.startContainer.nodeType === Node.TEXT_NODE) {
      return { node: range.startContainer as Text, offset: range.startOffset };
    }
    const container = range.startContainer;
    if (range.startOffset > 0) {
      const prevChild = container.childNodes[range.startOffset - 1];
      if (prevChild && prevChild.nodeType === Node.TEXT_NODE) {
        const t = prevChild as Text;
        return { node: t, offset: t.data.length };
      }
    }
    if (
      container.nodeName === 'P' &&
      container.childNodes.length === 1 &&
      container.firstChild?.nodeName === 'BR'
    ) {
      container.removeChild(container.firstChild);
    }
    const newNode = document.createTextNode('');
    range.insertNode(newNode);
    return { node: newNode, offset: 0 };
  };

  const applyPhoneticKeyToTextNode = (
    textNode: Text,
    caretOffset: number,
    key: string,
    sel: Selection,
    stripTrailingTypedChar: boolean = false
  ): boolean => {
    if (stripTrailingTypedChar && caretOffset >= 1) {
      textNode.deleteData(caretOffset - 1, 1);
      caretOffset -= 1;
    }

    const beforeText = textNode.data.slice(0, caretOffset);
    const isContinuous =
      lastEditorCaretRef.current &&
      lastEditorCaretRef.current.node === textNode &&
      lastEditorCaretRef.current.offset === caretOffset;
    const activeState = isContinuous
      ? phoneticStateRef.current
      : inferHindiTypingState(activeTypingLang, beforeText);

    const { nextBefore, nextState, handled } = stepHindiTyping(
      activeTypingLang,
      beforeText,
      key,
      activeState
    );
    if (!handled) return false;

    let prefixLen = 0;
    const minLen = Math.min(beforeText.length, nextBefore.length);
    while (prefixLen < minLen && beforeText[prefixLen] === nextBefore[prefixLen]) {
      prefixLen++;
    }
    textNode.replaceData(prefixLen, beforeText.length - prefixLen, nextBefore.slice(prefixLen));

    const nextOffset = nextBefore.length;
    const nextRange = document.createRange();
    nextRange.setStart(textNode, Math.min(nextOffset, textNode.data.length));
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    savedRangeRef.current = nextRange.cloneRange();
    phoneticStateRef.current = nextState;
    lastEditorCaretRef.current = { node: textNode, offset: nextOffset };
    return true;
  };

  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleOpenLinkModal();
        return;
      }

      if (
        !isHindiTypingActive(activeTypingLang) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.nativeEvent.isComposing
      ) {
        return;
      }

      if (e.key === 'Unidentified' || e.key === 'Process') {
        unidentifiedKeyRef.current = true;
        return;
      }

      if (e.key === 'Backspace') {
        backspacePendingRef.current = true;
        return;
      }

      if (!isHindiTypingKey(activeTypingLang, e.key)) {
        if (
          e.key.length === 1 ||
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter'].includes(e.key)
        ) {
          resetEditorPhoneticState();
        }
        return;
      }

      const target = getTarget();
      const sel = window.getSelection();
      if (!target || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!target.contains(range.startContainer)) return;

      e.preventDefault();
      if (!range.collapsed) {
        range.deleteContents();
        resetEditorPhoneticState();
      }

      const caretTarget = ensureCaretTextNode(range);
      if (!caretTarget) return;

      if (applyPhoneticKeyToTextNode(caretTarget.node, caretTarget.offset, e.key, sel)) {
        handleInput();
      }
    },
    [activeTypingLang, getTarget, resetEditorPhoneticState]
  );

  const handleEditorInput = () => {
    if (backspacePendingRef.current) {
      backspacePendingRef.current = false;
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (range.startContainer.nodeType === Node.TEXT_NODE) {
          const textNode = range.startContainer as Text;
          phoneticStateRef.current = inferHindiTypingState(
            activeTypingLang,
            textNode.data.slice(0, range.startOffset)
          );
          lastEditorCaretRef.current = { node: textNode, offset: range.startOffset };
        } else {
          resetEditorPhoneticState();
        }
      }
    } else if (unidentifiedKeyRef.current && isHindiTypingActive(activeTypingLang)) {
      unidentifiedKeyRef.current = false;
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset >= 1) {
          const textNode = range.startContainer as Text;
          const typedChar = textNode.data[range.startOffset - 1];
          if (isHindiTypingKey(activeTypingLang, typedChar)) {
            applyPhoneticKeyToTextNode(textNode, range.startOffset, typedChar, sel, true);
          }
        }
      }
    }
    handleInput();
  };

  const saveCurrentSelection = useCallback(() => {
    if (typeof window === 'undefined') return;
    const target = getTarget();
    if (!target) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      // Only save if selection is inside our active editor
      if (target.contains(range.commonAncestorContainer) || target.contains(sel.anchorNode)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  }, [getTarget]);

  const handleSelectionSave = () => {
    saveCurrentSelection();
    updateActiveStates();
  };

  const restoreSelection = useCallback(() => {
    if (!savedRangeRef.current || typeof window === 'undefined') return;
    try {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current.cloneRange());
      }
    } catch { }
  }, []);

  // Track selection changes across the document so bold/italic buttons work reliably
  useEffect(() => {
    const handleDocSelectionChange = () => {
      const target = getTarget();
      if (!target || typeof window === 'undefined') return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;

      const anchor = sel.anchorNode;
      if (anchor && target.contains(anchor)) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
        updateActiveStates();
      }
    };

    document.addEventListener('selectionchange', handleDocSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleDocSelectionChange);
    };
  }, [getTarget, updateActiveStates]);

  const handleFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (!target.innerHTML || target.innerHTML === '<br>' || target.innerHTML.trim() === '') {
      target.innerHTML = '<p><br></p>';
      const sel = window.getSelection();
      const range = document.createRange();
      if (target.firstChild) {
        range.setStart(target.firstChild, 0);
        range.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(range);
        savedRangeRef.current = range.cloneRange();
      }
    } else {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
        saveCurrentSelection();
      }
    }
    updateActiveStates();
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    resetEditorPhoneticState();
    const target = e.currentTarget;
    if (target.innerHTML === '<p><br></p>' || target.innerHTML === '<br>') {
      target.innerHTML = '';
      lastContentRef.current = '';
      onChange('');
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const htmlData = e.clipboardData.getData('text/html');
    const plainText = e.clipboardData.getData('text/plain');

    if (htmlData) {
      e.preventDefault();
      let clean = htmlData;
      // Strip comments, scripts, styles
      clean = clean.replace(/<!--[\s\S]*?-->/g, '');
      clean = clean.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
      clean = clean.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
      // Unwrap font tags (e.g. from Chrome Translate or legacy HTML)
      while (/<font\b[^>]*>/i.test(clean)) {
        clean = clean.replace(/<font\b[^>]*>([\s\S]*?)<\/font>/gi, '$1');
      }
      // Strip external inline font-family, font-size, line-height, and background colors
      clean = clean.replace(/style\s*=\s*(["'])([\s\S]*?)\1/gi, (match, quote, styleStr) => {
        const s = styleStr
          .replace(/(?:font-family|font-size|line-height)\s*:[^;]+;?/gi, '')
          .replace(/background(?:-color)?\s*:[^;]+;?/gi, '')
          .trim();
        return s ? `style=${quote}${s}${quote}` : '';
      });
      // Strip empty spans
      clean = clean.replace(/<span\s*>([\s\S]*?)<\/span>/gi, '$1');

      try {
        document.execCommand('insertHTML', false, clean);
      } catch {
        document.execCommand('insertText', false, plainText);
      }
      handleInput();
    }
  };

  const placeCaretAtEnd = (container: HTMLElement) => {
    const sel = window.getSelection();
    if (!sel) return;

    // Never collapse or displace active user selection
    if (!sel.isCollapsed && sel.toString().length > 0) {
      return;
    }

    container.focus({ preventScroll: true });

    if (!container.innerHTML || container.innerHTML.trim() === '' || container.innerHTML === '<br>') {
      container.innerHTML = '<p><br></p>';
    }

    // Find deepest child node (e.g. inside last paragraph)
    let lastEl: Node = container.lastElementChild || container;
    while (lastEl.lastChild && lastEl.lastChild.nodeType === Node.ELEMENT_NODE) {
      lastEl = lastEl.lastChild;
    }

    const range = document.createRange();
    if (lastEl.lastChild && lastEl.lastChild.nodeType === Node.TEXT_NODE) {
      const textNode = lastEl.lastChild;
      range.setStart(textNode, textNode.textContent?.length || 0);
      range.collapse(true);
    } else {
      range.selectNodeContents(lastEl);
      range.collapse(false);
    }

    sel.removeAllRanges();
    sel.addRange(range);
    savedRangeRef.current = range.cloneRange();
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const clickedEl = e.target as HTMLElement;
    const actionBtn = clickedEl.closest('[data-vartiq-action]') as HTMLElement | null;
    if (actionBtn) {
      e.preventDefault();
      e.stopPropagation();
      const card = actionBtn.closest('.vartiq-visual-card') as HTMLElement | null;
      const action = actionBtn.getAttribute('data-vartiq-action');
      if (card && action === 'remove') {
        card.remove();
        handleInput();
        return;
      }
      if (card && action === 'edit') {
        const parsed = parseVisualConfigFromElement(card);
        editingVisualElRef.current = card;
        setEditingVisualConfig(parsed);
        setIsVisualModalOpen(true);
        return;
      }
    }

    const target = e.currentTarget;
    const sel = window.getSelection();

    // If text is currently highlighted / selected, NEVER collapse or move caret!
    if (sel && !sel.isCollapsed && sel.toString().length > 0) {
      saveCurrentSelection();
      updateActiveStates();
      return;
    }

    if (e.target === target) {
      // Clicked on empty area of editor container
      placeCaretAtEnd(target);
    } else {
      // Clicked directly on a word, line, or paragraph -> keep the exact caret location
      saveCurrentSelection();
    }
    updateActiveStates();
  };

  const runWithSavedSelection = (actionFn: () => void) => {
    const target = getTarget();
    if (!target) return;

    // Restore saved selection and focus target safely
    restoreSelection();
    target.focus({ preventScroll: true });
    restoreSelection();

    try {
      actionFn();
    } catch (err) {
      console.warn('Editor command failed:', err);
    }

    saveCurrentSelection();
    handleInput();
    updateActiveStates();
  };

  const execCommand = (cmd: string, val: string | undefined = undefined) => {
    runWithSavedSelection(() => {
      document.execCommand(cmd, false, val);
    });
  };

  const handleApplyColor = (color: string) => {
    setCurrentColor(color);
    setIsColorPickerOpen(false);
    runWithSavedSelection(() => {
      document.execCommand('foreColor', false, color);
    });
  };

  const handleApplyHighlight = (color: string) => {
    setCurrentHighlight(color);
    setIsHighlightPickerOpen(false);
    runWithSavedSelection(() => {
      if (color === 'transparent') {
        try {
          document.execCommand('hiliteColor', false, 'transparent');
        } catch {
          document.execCommand('backColor', false, 'transparent');
        }
      } else {
        try {
          const ok = document.execCommand('hiliteColor', false, color);
          if (!ok) {
            document.execCommand('backColor', false, color);
          }
        } catch {
          document.execCommand('backColor', false, color);
        }
      }
    });
  };

  const formatBlock = (tag: 'p' | 'h2' | 'h3' | 'blockquote') => {
    runWithSavedSelection(() => {
      // Cross-browser formatBlock tag handling
      try {
        document.execCommand('formatBlock', false, `<${tag}>`);
      } catch {
        document.execCommand('formatBlock', false, tag);
      }
    });
  };

  // Debounced search for published internal articles
  useEffect(() => {
    if (!isLinkModalOpen || linkTab !== 'internal') return;
    const timer = setTimeout(() => {
      setIsSearchingInternal(true);
      articleService.getArticles({
        search: internalSearch.trim() || undefined,
        status: 'PUBLISHED',
        limit: 8,
        sortBy: 'publishedAt',
        sortOrder: 'desc'
      })
        .then(res => {
          if (res && res.articles) {
            setInternalResults(res.articles);
          }
        })
        .catch(() => { })
        .finally(() => setIsSearchingInternal(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [internalSearch, isLinkModalOpen, linkTab]);

  const handleOpenLinkModal = () => {
    const target = getTarget();
    if (!target) return;

    const selection = window.getSelection();
    let text = '';
    if (selection && selection.rangeCount > 0) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
      text = selection.toString().trim();
    } else {
      savedRangeRef.current = null;
    }

    setLinkAnchorText(text);
    setLinkTab('internal');
    setInternalSearch('');
    setInternalResults([]);
    setSelectedInternalArticle(null);
    setExternalUrl('');
    setIsNofollow(false);
    setOpenInNewTab(true);
    setLinkError('');
    setIsLinkModalOpen(true);

    setIsSearchingInternal(true);
    articleService.getArticles({ status: 'PUBLISHED', limit: 8, sortBy: 'publishedAt', sortOrder: 'desc' })
      .then(res => {
        if (res && res.articles) {
          setInternalResults(res.articles);
        }
      })
      .catch(() => { })
      .finally(() => setIsSearchingInternal(false));
  };

  const handleConfirmLink = () => {
    setLinkError('');
    let finalUrl = '';
    let isInternal = linkTab === 'internal';

    if (linkTab === 'internal') {
      if (!selectedInternalArticle) {
        setLinkError('Please select a published article from the search list.');
        return;
      }
      finalUrl = `/article/${selectedInternalArticle.slug || selectedInternalArticle.id}`;
    } else {
      const raw = externalUrl.trim();
      if (!raw) {
        setLinkError('Please enter a target web address.');
        return;
      }

      // Block dangerous pseudo-protocols
      if (/^(javascript|vbscript|data):/i.test(raw)) {
        setLinkError('Security restriction: javascript: and data: protocols are not allowed.');
        return;
      }

      try {
        const full = raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('mailto:') || raw.startsWith('tel:') ? raw : `https://${raw}`;
        const parsed = new URL(full);
        if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
          setLinkError('Only http, https, mailto, or tel protocols are supported.');
          return;
        }
        finalUrl = parsed.toString();
        isInternal = parsed.hostname === 'news.aiercm.in' || (typeof window !== 'undefined' && parsed.hostname === window.location.hostname);
      } catch {
        setLinkError('Invalid URL format. Please check the address and try again.');
        return;
      }
    }

    const displayText = linkAnchorText.trim() || (selectedInternalArticle?.title ? selectedInternalArticle.title : finalUrl);

    const target = getTarget();
    if (target) {
      target.focus();
      restoreSelection();
    }

    // Build target and rel attributes cleanly
    const targetAttr = (!isInternal && openInNewTab) ? ' target="_blank"' : '';
    const relParts: string[] = [];
    if (!isInternal && openInNewTab) {
      relParts.push('noopener', 'noreferrer');
    }
    if (!isInternal && isNofollow) {
      relParts.push('nofollow');
    }
    const relAttr = relParts.length > 0 ? ` rel="${relParts.join(' ')}"` : '';

    const linkHtml = `<a href="${finalUrl}"${targetAttr}${relAttr} class="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline font-medium">${displayText}</a>`;

    document.execCommand('insertHTML', false, linkHtml);
    handleInput();
    setIsLinkModalOpen(false);
  };

  const handleOpenTweetModal = () => {
    // Save exact selection range in editor before modal opens
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
    setTweetInput('');
    setIsTweetModalOpen(true);
  };

  const handleConfirmTweet = () => {
    if (!tweetInput.trim()) {
      setIsTweetModalOpen(false);
      return;
    }

    const raw = tweetInput.trim();
    let cleanUrl = '';

    // Handle full blockquote embed code if user copied it from X
    const hrefMatch = raw.match(/href=["'](https?:\/\/(?:twitter\.com|x\.com)\/[^"']+)["']/i);
    if (hrefMatch && hrefMatch[1]) {
      cleanUrl = hrefMatch[1];
    } else if (raw.includes('x.com/') || raw.includes('twitter.com/')) {
      cleanUrl = raw.startsWith('http') ? raw : `https://${raw}`;
    } else {
      alert('Please enter a valid X (Twitter) post link or embed code.');
      return;
    }

    // Clean query params and ensure twitter.com domain for widgets.js compatibility
    try {
      const parsed = new URL(cleanUrl);
      cleanUrl = `https://twitter.com${parsed.pathname}`;
    } catch {
      cleanUrl = cleanUrl.replace(/https?:\/\/x\.com\//i, 'https://twitter.com/');
    }

    const target = getTarget();
    if (target) {
      target.focus();
      const sel = window.getSelection();
      if (sel && savedRangeRef.current) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }

    const tweetHtml = `
      <div class="twitter-tweet-container" contenteditable="false" style="display:flex; justify-content:center; margin:1.5rem 0;">
        <blockquote class="twitter-tweet" data-dnt="true" style="margin:0 auto; max-width:550px;">
          <a href="${cleanUrl}">Loading X Post (${cleanUrl})...</a>
        </blockquote>
      </div>
      <p><br></p>
    `;

    document.execCommand('insertHTML', false, tweetHtml);
    handleInput();
    setIsTweetModalOpen(false);
    setTweetInput('');
  };

  const handleOpenVisualModal = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
    editingVisualElRef.current = null;
    setEditingVisualConfig(null);
    setIsVisualModalOpen(true);
  };

  const handleConfirmVisual = (html: string) => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const visualNode = wrapper.firstElementChild as HTMLElement | null;
    if (!visualNode) {
      setIsVisualModalOpen(false);
      return;
    }

    if (editingVisualElRef.current && editingVisualElRef.current.isConnected) {
      editingVisualElRef.current.replaceWith(visualNode);
      editingVisualElRef.current = null;
      setEditingVisualConfig(null);
      handleInput();
      setIsVisualModalOpen(false);
      return;
    }

    const target = getTarget();
    if (!target) {
      setIsVisualModalOpen(false);
      return;
    }

    target.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      try {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      } catch {}
    }

    const trailing = document.createElement('p');
    trailing.innerHTML = '<br>';

    let block: HTMLElement | null = null;
    if (sel && sel.rangeCount > 0) {
      let cur: Node | null = sel.getRangeAt(0).startContainer;
      while (cur && cur.parentNode !== target) {
        cur = cur.parentNode;
      }
      if (cur && cur.parentNode === target && cur.nodeType === Node.ELEMENT_NODE) {
        block = cur as HTMLElement;
      }
    }

    if (block) {
      if (
        block.tagName === 'P' &&
        (block.textContent || '').trim() === '' &&
        !block.querySelector('img, svg, table, blockquote')
      ) {
        block.replaceWith(visualNode, trailing);
      } else {
        block.after(visualNode, trailing);
      }
    } else {
      target.appendChild(visualNode);
      target.appendChild(trailing);
    }

    if (sel) {
      const nextRange = document.createRange();
      nextRange.setStart(trailing, 0);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
    }

    handleInput();
    setIsVisualModalOpen(false);
  };

  const handleUnlink = () => {
    execCommand('unlink');
  };

  const handleClearFormat = () => {
    execCommand('removeFormat');
  };

  const renderToolbar = () => (
    <>
    <div
      className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 border-b border-slate-200 select-none text-slate-700"
      onMouseDownCapture={(e) => {
        // Prevent clicking toolbar buttons from stealing focus/selection
        if ((e.target as HTMLElement).tagName !== 'INPUT') {
          e.preventDefault();
        }
      }}
      onMouseDown={(e) => {
        // Prevent clicking toolbar buttons from stealing focus/selection
        if ((e.target as HTMLElement).tagName !== 'INPUT') {
          e.preventDefault();
        }
      }}
    >
      {/* 1. Headings Group */}
      <div className="flex items-center space-x-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formatBlock('p')}
          className={`h-7 px-2 rounded flex items-center space-x-1 text-xs font-bold transition-colors cursor-pointer ${activeFormats.p ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Normal Paragraph"
        >
          <Pilcrow className="w-3 h-3" />
          <span className="hidden sm:inline text-[11px]">Normal</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formatBlock('h2')}
          className={`h-7 px-2 rounded flex items-center space-x-1 text-xs font-black transition-colors cursor-pointer ${activeFormats.h2 ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-800'
            }`}
          title="Subheading (H2)"
        >
          <Heading2 className="w-3.5 h-3.5" />
          <span className="text-[11px]">H2</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formatBlock('h3')}
          className={`h-7 px-2 rounded flex items-center space-x-1 text-xs font-black transition-colors cursor-pointer ${activeFormats.h3 ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-800'
            }`}
          title="Section Title (H3)"
        >
          <Heading3 className="w-3.5 h-3.5" />
          <span className="text-[11px]">H3</span>
        </button>
      </div>

      <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

      {/* 2. Inline Text Styles (Bold, Italic, Underline) */}
      <div className="flex items-center space-x-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('bold')}
          className={`h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer ${activeFormats.bold ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Bold (Ctrl+B)"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('italic')}
          className={`h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer ${activeFormats.italic ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Italic (Ctrl+I)"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('underline')}
          className={`h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer ${activeFormats.underline ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Underline (Ctrl+U)"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>

        {/* Text Color Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveCurrentSelection();
              setIsHighlightPickerOpen(false);
              setIsColorPickerOpen(prev => !prev);
            }}
            className={`h-7 px-1.5 rounded flex items-center space-x-1 transition-colors cursor-pointer ${
              isColorPickerOpen ? 'bg-slate-200 text-slate-900 ring-1 ring-red-400' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Text Color (Font Color)"
          >
            <div className="flex flex-col items-center">
              <span className="text-xs font-black leading-none font-serif">A</span>
              <span
                className="w-3.5 h-1 rounded-full mt-0.5"
                style={{ backgroundColor: currentColor }}
              />
            </div>
            <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
          </button>

          {isColorPickerOpen && (
            <div
              className="absolute left-0 top-full mt-1.5 p-2.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 w-52 space-y-2 animate-in fade-in zoom-in-95 duration-100"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Choose Text Color
                </span>
                <button
                  type="button"
                  onClick={() => setIsColorPickerOpen(false)}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleApplyColor(c.value)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 hover:scale-110 transition-transform cursor-pointer relative shadow-2xs"
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                  >
                    {currentColor === c.value && (
                      <Check className="w-3.5 h-3.5 text-white stroke-[3] drop-shadow-xs" />
                    )}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-1">
                <label className="text-[11px] font-bold text-slate-600 cursor-pointer">Custom Color:</label>
                <input
                  type="color"
                  value={currentColor}
                  onChange={(e) => handleApplyColor(e.target.value)}
                  className="w-7 h-7 rounded border-0 cursor-pointer p-0 bg-transparent"
                />
              </div>
            </div>
          )}
        </div>

        {/* Text Highlighter Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveCurrentSelection();
              setIsColorPickerOpen(false);
              setIsHighlightPickerOpen(prev => !prev);
            }}
            className={`h-7 px-1.5 rounded flex items-center space-x-1 transition-colors cursor-pointer ${
              isHighlightPickerOpen ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Highlight Text (Background Highlight)"
          >
            <div className="flex flex-col items-center">
              <Highlighter className="w-3.5 h-3.5 text-amber-600" />
              <span
                className="w-3.5 h-1 rounded-full mt-0.5 border border-black/15"
                style={{ backgroundColor: currentHighlight === 'transparent' ? '#fef08a' : currentHighlight }}
              />
            </div>
            <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
          </button>

          {isHighlightPickerOpen && (
            <div
              className="absolute left-0 top-full mt-1.5 p-2.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 w-56 space-y-2 animate-in fade-in zoom-in-95 duration-100"
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).tagName !== 'INPUT') {
                  e.preventDefault();
                }
                e.stopPropagation();
              }}
            >
              <div className="flex items-center justify-between px-1 border-b border-slate-100 pb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Highlight Color
                </span>
                <button
                  type="button"
                  onClick={() => setIsHighlightPickerOpen(false)}
                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {HIGHLIGHT_PALETTE.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleApplyHighlight(c.value)}
                    className={`h-8 rounded-lg flex items-center justify-center border transition-transform cursor-pointer relative shadow-2xs hover:scale-105 ${
                      c.isClear ? 'border-dashed border-red-300 bg-red-50 text-red-600 text-[10px] font-bold col-span-2 px-2' : 'border-slate-300'
                    }`}
                    style={c.isClear ? undefined : { backgroundColor: c.value }}
                    title={c.name}
                  >
                    {c.isClear ? (
                      <span>Remove</span>
                    ) : (
                      currentHighlight === c.value && (
                        <Check className="w-3.5 h-3.5 text-slate-800 stroke-[3]" />
                      )
                    )}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-1">
                <label className="text-[11px] font-bold text-slate-600 cursor-pointer">Custom Highlight:</label>
                <input
                  type="color"
                  value={currentHighlight === 'transparent' ? '#fef08a' : currentHighlight}
                  onChange={(e) => handleApplyHighlight(e.target.value)}
                  className="w-7 h-7 rounded border-0 cursor-pointer p-0 bg-transparent"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

      {/* 3. Lists */}
      <div className="flex items-center space-x-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('insertUnorderedList')}
          className={`h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer ${activeFormats.ul ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Bullet Points"
        >
          <List className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('insertOrderedList')}
          className={`h-7 w-7 rounded flex items-center justify-center transition-colors cursor-pointer ${activeFormats.ol ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Numbered List"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

      {/* 4. Quote, Link & 𝕏 Tweet */}
      <div className="flex items-center space-x-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => formatBlock('blockquote')}
          className={`h-7 px-2 rounded flex items-center space-x-1 text-xs font-bold transition-colors cursor-pointer ${activeFormats.blockquote ? 'bg-red-600 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
          title="Blockquote (Statement / Quote)"
        >
          <Quote className="w-3.5 h-3.5" />
          <span className="hidden lg:inline text-[11px]">Quote</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleOpenLinkModal}
          className="h-7 px-2 rounded flex items-center space-x-1 hover:bg-blue-50 text-blue-600 transition-colors cursor-pointer border border-blue-200/60"
          title="Insert Link (Internal Article / External Source - Ctrl+K)"
        >
          <LinkIcon className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden sm:inline text-[11px] font-bold">Link</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleOpenTweetModal}
          className="h-7 px-2 rounded flex items-center space-x-1 text-xs font-black bg-slate-900 hover:bg-black text-white transition-colors cursor-pointer"
          title="Embed X (Twitter) Post / Video at Current Cursor Position"
        >
          <span className="font-serif font-black text-xs leading-none">𝕏</span>
          <span className="text-[11px]">Tweet</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleOpenVisualModal}
          className="h-7 px-2 rounded flex items-center space-x-1 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 transition-colors cursor-pointer"
          title="Insert Pie Chart, Bar Chart, or Data Table at Cursor"
        >
          <PieChart className="w-3.5 h-3.5 text-amber-700" />
          <span className="text-[11px]">Chart / Table</span>
        </button>
      </div>

      <div className="h-5 w-[1px] bg-slate-200 mx-1 hidden sm:block" />

      {/* 6. Undo / Redo / Clear Formats */}
      <div className="flex items-center space-x-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('undo')}
          className="h-7 w-7 rounded flex items-center justify-center hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand('redo')}
          className="h-7 w-7 rounded flex items-center justify-center hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
          title="Redo (Ctrl+Y)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClearFormat}
          className="h-7 w-7 rounded flex items-center justify-center hover:bg-slate-100 text-slate-500 hover:text-amber-600 transition-colors cursor-pointer"
          title="Clear Formatting"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 7. Fullscreen button (Right Aligned) */}
      <div className="ml-auto flex items-center space-x-1.5">
        {!controlledTypingLang && (
          <TypingLanguageToggle
            compact
            value={activeTypingLang}
            onChange={handleTypingLangChange}
          />
        )}

        <button
          type="button"
          onClick={() => setIsFullscreen(!isFullscreen)}
          className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center space-x-1.5 text-xs font-bold transition-all cursor-pointer shadow-2xs"
          title={isFullscreen ? 'Exit Fullscreen' : 'Open Distraction-Free Fullscreen Editor'}
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Fullscreen</span>
            </>
          )}
        </button>
      </div>
    </div>
    </>
  );

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs focus-within:ring-2 focus-within:ring-red-500/20 focus-within:border-red-500 transition-all">
        {renderToolbar()}

        <div
          className="relative cursor-text"
          onClick={(e) => {
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed && sel.toString().length > 0) return;
            if (e.target === e.currentTarget && editorRef.current) {
              placeCaretAtEnd(editorRef.current);
            }
          }}
        >
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={handleEditorInput}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onPaste={handlePaste}
            onClick={handleEditorClick}
            onKeyUp={handleSelectionSave}
            onMouseUp={handleSelectionSave}
            onKeyDown={handleEditorKeyDown}
            data-placeholder={placeholder}
            style={{ caretColor: '#0f172a', userSelect: 'text', WebkitUserSelect: 'text' }}
            className="vartiq-editor-surface min-h-[220px] max-h-[460px] overflow-y-auto p-4 outline-none text-slate-800 text-sm leading-[1.75] cursor-text select-text caret-slate-900 selection:bg-red-100 selection:text-red-900
              empty:before:content-[attr(data-placeholder)] empty:before:absolute empty:before:top-4 empty:before:left-4 empty:before:text-slate-400 empty:before:pointer-events-none empty:before:select-none
              [&>h2]:text-xl [&>h2]:font-black [&>h2]:font-serif [&>h2]:leading-[1.45] [&>h2]:text-slate-900 [&>h2]:mt-4 [&>h2]:mb-2 [&>h2]:border-b [&>h2]:border-slate-100 [&>h2]:pb-1
              [&>h3]:text-base [&>h3]:font-bold [&>h3]:font-serif [&>h3]:leading-[1.45] [&>h3]:text-slate-900 [&>h3]:mt-3 [&>h3]:mb-1.5
              [&>p]:mb-3 [&>p]:leading-[1.75]
              [&>blockquote:not(.twitter-tweet)]:border-l-4 [&>blockquote:not(.twitter-tweet)]:border-red-600 [&>blockquote:not(.twitter-tweet)]:pl-4 [&>blockquote:not(.twitter-tweet)]:py-1 [&>blockquote:not(.twitter-tweet)]:italic [&>blockquote:not(.twitter-tweet)]:my-3 [&>blockquote:not(.twitter-tweet)]:text-slate-700 [&>blockquote:not(.twitter-tweet)]:bg-red-50/40 [&>blockquote:not(.twitter-tweet)]:rounded-r
              [&_.twitter-tweet-container]:my-4 [&_.twitter-tweet-container]:p-3.5 [&_.twitter-tweet-container]:bg-slate-900 [&_.twitter-tweet-container]:text-white [&_.twitter-tweet-container]:rounded-xl [&_.twitter-tweet-container]:text-xs [&_.twitter-tweet-container]:border [&_.twitter-tweet-container]:border-slate-800 [&_.twitter-tweet-container]:shadow-sm
              [&_.twitter-tweet]:border-0 [&_.twitter-tweet]:p-0 [&_.twitter-tweet]:m-0 [&_.twitter-tweet]:text-slate-300
              [&_.twitter-tweet_a]:text-sky-400 [&_.twitter-tweet_a]:underline
              [&_ul]:list-disc [&_ul]:ml-6 [&_ul]:my-2 [&_ul]:space-y-1.5 [&_ul]:pl-2
              [&_ol]:list-decimal [&_ol]:ml-6 [&_ol]:my-2 [&_ol]:space-y-1.5 [&_ol]:pl-2
              [&_li]:list-item [&_li]:leading-relaxed
              [&_a]:text-red-600 [&_a]:underline [&_a]:font-medium"
          />
        </div>
      </div>

      {/* Fullscreen Focus Mode Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-5xl h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                <h3 className="text-sm font-bold text-slate-900">{label} • Fullscreen Mode</h3>
              </div>
              <div className="flex items-center space-x-2">
                <TypingLanguageToggle
                  compact
                  value={activeTypingLang}
                  onChange={handleTypingLangChange}
                />
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                >
                  Done Editing
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Toolbar */}
            {renderToolbar()}

            {/* Modal Canvas */}
            <div
              className="flex-1 p-6 sm:p-10 overflow-y-auto bg-slate-100/60 cursor-text"
              onClick={(e) => {
                const sel = window.getSelection();
                if (sel && !sel.isCollapsed && sel.toString().length > 0) return;
                if (e.target === e.currentTarget && modalEditorRef.current) {
                  placeCaretAtEnd(modalEditorRef.current);
                }
              }}
            >
              <div
                className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-8 shadow-xs min-h-[500px] relative cursor-text"
                onClick={() => {
                  const sel = window.getSelection();
                  if (sel && !sel.isCollapsed && sel.toString().length > 0) return;
                  if (modalEditorRef.current && document.activeElement !== modalEditorRef.current) {
                    modalEditorRef.current.focus({ preventScroll: true });
                  }
                }}
              >
                <div
                  ref={modalEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={handleEditorInput}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                  onPaste={handlePaste}
                  onClick={handleEditorClick}
                  onKeyUp={handleSelectionSave}
                  onMouseUp={handleSelectionSave}
                  onKeyDown={handleEditorKeyDown}
                  data-placeholder={placeholder}
                  style={{ caretColor: '#0f172a', userSelect: 'text', WebkitUserSelect: 'text' }}
                  className="vartiq-editor-surface min-h-[460px] outline-none text-slate-800 text-base leading-[1.75] cursor-text select-text caret-slate-900 selection:bg-red-100 selection:text-red-900
                    empty:before:content-[attr(data-placeholder)] empty:before:absolute empty:before:top-8 empty:before:left-8 empty:before:text-slate-400 empty:before:pointer-events-none empty:before:select-none
                    [&>h2]:text-2xl [&>h2]:font-black [&>h2]:font-serif [&>h2]:leading-[1.45] [&>h2]:text-slate-900 [&>h2]:mt-6 [&>h2]:mb-3 [&>h2]:border-b [&>h2]:border-slate-100 [&>h2]:pb-1.5
                    [&>h3]:text-lg [&>h3]:font-bold [&>h3]:font-serif [&>h3]:leading-[1.45] [&>h3]:text-slate-900 [&>h3]:mt-4 [&>h3]:mb-2
                    [&>p]:mb-4 [&>p]:leading-[1.75]
                    [&>blockquote:not(.twitter-tweet)]:border-l-4 [&>blockquote:not(.twitter-tweet)]:border-red-600 [&>blockquote:not(.twitter-tweet)]:pl-4 [&>blockquote:not(.twitter-tweet)]:py-1.5 [&>blockquote:not(.twitter-tweet)]:italic [&>blockquote:not(.twitter-tweet)]:my-4 [&>blockquote:not(.twitter-tweet)]:text-slate-700 [&>blockquote:not(.twitter-tweet)]:bg-red-50/40 [&>blockquote:not(.twitter-tweet)]:rounded-r
                    [&_.twitter-tweet-container]:my-6 [&_.twitter-tweet-container]:p-4 [&_.twitter-tweet-container]:bg-slate-900 [&_.twitter-tweet-container]:text-white [&_.twitter-tweet-container]:rounded-xl [&_.twitter-tweet-container]:text-xs [&_.twitter-tweet-container]:border [&_.twitter-tweet-container]:border-slate-800 [&_.twitter-tweet-container]:shadow-sm
                    [&_.twitter-tweet]:border-0 [&_.twitter-tweet]:p-0 [&_.twitter-tweet]:m-0 [&_.twitter-tweet]:text-slate-300
                    [&_.twitter-tweet_a]:text-sky-400 [&_.twitter-tweet_a]:underline
                    [&_ul]:list-disc [&_ul]:ml-6 [&_ul]:my-3 [&_ul]:space-y-2 [&_ul]:pl-2
                    [&_ol]:list-decimal [&_ol]:ml-6 [&_ol]:my-3 [&_ol]:space-y-2 [&_ol]:pl-2
                    [&_li]:list-item [&_li]:leading-relaxed
                    [&_a]:text-red-600 [&_a]:underline [&_a]:font-medium"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 𝕏 Tweet Insertion Modal */}
      {isTweetModalOpen && (
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <span className="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center font-serif font-black text-sm">
                  𝕏
                </span>
                <div>
                  <h4 className="text-sm font-black text-slate-900">Embed X (Twitter) Post</h4>
                  <p className="text-[11px] text-slate-500">Inserts live tweet & video at your exact cursor spot</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTweetModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                X (Twitter) Post Link or Embed Code:
              </label>
              <textarea
                rows={3}
                autoFocus
                placeholder="Paste post URL e.g. https://x.com/username/status/1234567890 or full embed code"
                value={tweetInput}
                onChange={(e) => setTweetInput(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
              <p className="text-[10px] text-slate-400">
                Tip: X par Share &gt; Copy Link karke yahan paste kar dein.
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsTweetModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTweet}
                disabled={!tweetInput.trim()}
                className="px-5 py-2 rounded-xl bg-black hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition-colors disabled:opacity-40 flex items-center space-x-1.5 shadow-sm"
              >
                <span>Insert Tweet</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔗 Unified SEO Linking Modal (Internal Articles & External Sources) */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200/90 shadow-2xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80">
                  <LinkIcon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 tracking-tight">Insert Link</h4>
                  <p className="text-[11px] text-slate-500 font-medium">Link to internal news stories or external web sources</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Pill Tabs */}
            <div className="flex p-1 bg-slate-100/90 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => { setLinkTab('internal'); setLinkError(''); }}
                className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${linkTab === 'internal'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                  }`}
              >
                <FileText className={`w-3.5 h-3.5 ${linkTab === 'internal' ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>Internal Story</span>
              </button>
              <button
                type="button"
                onClick={() => { setLinkTab('external'); setLinkError(''); }}
                className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-lg flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${linkTab === 'external'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                  }`}
              >
                <Globe className={`w-3.5 h-3.5 ${linkTab === 'external' ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>External Web URL</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-3.5 overflow-y-auto flex-1 pr-1">
              {/* Display / Anchor Text Input */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                  Display Text (Anchor Text)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Read full coverage, Live updates..."
                  value={linkAnchorText}
                  onChange={(e) => setLinkAnchorText(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              {linkTab === 'internal' ? (
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                    Search Published News
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      autoFocus
                      placeholder="Type headline or topic (e.g. 5G, Budget, Election)..."
                      value={internalSearch}
                      onChange={(e) => setInternalSearch(e.target.value)}
                      className="w-full pl-8 pr-8 py-2 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                    />
                    {isSearchingInternal && (
                      <Loader2 className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-600" />
                    )}
                  </div>

                  {/* Results list */}
                  <div className="border border-slate-200/90 rounded-xl overflow-hidden max-h-48 overflow-y-auto divide-y divide-slate-100 bg-white">
                    {internalResults.length === 0 ? (
                      <div className="py-6 px-4 text-center text-xs text-slate-400 font-medium">
                        {isSearchingInternal ? 'Searching articles database...' : 'No published articles found.'}
                      </div>
                    ) : (
                      internalResults.map((art) => {
                        const isSelected = selectedInternalArticle?.id === art.id;
                        return (
                          <div
                            key={art.id}
                            onClick={() => {
                              setSelectedInternalArticle(art);
                              if (!linkAnchorText.trim()) {
                                setLinkAnchorText(art.title);
                              }
                            }}
                            className={`p-3 hover:bg-slate-50 cursor-pointer transition-colors flex items-start space-x-2.5 ${isSelected ? 'bg-blue-50/80 border-l-4 border-blue-600' : ''
                              }`}
                          >
                            <span className="shrink-0 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mt-0.5 border border-slate-200/60">
                              {art.category || 'NEWS'}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-900 leading-snug line-clamp-2">
                                {art.title}
                              </p>
                              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                                {art.publishedAt ? new Date(art.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                                {' • /article/'}{art.slug || art.id}
                              </p>
                            </div>
                            {isSelected && (
                              <Check className="w-4 h-4 text-blue-600 shrink-0 self-center" />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                      Target Web URL
                    </label>
                    <input
                      type="url"
                      autoFocus
                      placeholder="https://example.com/source-report"
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                    />
                  </div>

                  <div className="bg-slate-50/80 border border-slate-200/80 p-3 rounded-xl space-y-2.5">
                    <label className="flex items-start space-x-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={openInNewTab}
                        onChange={(e) => setOpenInNewTab(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                      />
                      <div>
                        <span className="font-semibold text-slate-800 block">Open in new tab</span>
                        <span className="text-[11px] text-slate-400 block font-normal">Opens link in a new browser window (target=&quot;_blank&quot;)</span>
                      </div>
                    </label>

                    <label className="flex items-start space-x-2.5 text-xs text-slate-700 cursor-pointer pt-2 border-t border-slate-200/60">
                      <input
                        type="checkbox"
                        checked={isNofollow}
                        onChange={(e) => setIsNofollow(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                      />
                      <div>
                        <span className="font-semibold text-slate-800 block">Mark as rel=&quot;nofollow&quot;</span>
                        <span className="text-[11px] text-slate-400 block font-normal">Recommended for external, sponsored, or reference citations</span>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {linkError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[11px] font-semibold">
                  {linkError}
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 font-semibold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLink}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-semibold text-xs cursor-pointer transition-all flex items-center space-x-1.5 shadow-sm shadow-blue-600/20"
              >
                <span>Insert Link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <InsertVisualModal
        isOpen={isVisualModalOpen}
        initialConfig={editingVisualConfig}
        isEditing={Boolean(editingVisualConfig)}
        typingLang={activeTypingLang}
        onTypingLangChange={handleTypingLangChange}
        onClose={() => {
          editingVisualElRef.current = null;
          setEditingVisualConfig(null);
          setIsVisualModalOpen(false);
        }}
        onConfirm={(html) => handleConfirmVisual(html)}
      />
    </>
  );
}
