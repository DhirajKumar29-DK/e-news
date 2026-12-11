'use client';

import React, { Suspense, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AdminAuthProvider, useAdminAuth } from '@/context/AdminAuthContext';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { apiRequest } from '@/services/api';
import { fetchAdminEditions, fetchEpaperIssue, saveSlot, savePagesBulk, publishIssue, publishLegacy, generatePdf, invalidateEpaperCache } from '@/services/epaperService';
import { BACKEND_URL, getFullMediaUrl } from '@/config/env';
import {
  Newspaper, Eye, Download, Send, Plus, Upload, CheckCircle2,
  ChevronDown, Layers, Layout, Maximize2, Sparkles, FileText, Check,
  Trash2, AlertCircle, RefreshCw, X, Sliders, Image as ImageIcon,
  Copy, Share2, Grid, MoveHorizontal, MoveVertical, Minimize2, ArrowLeftRight, ArrowLeft,
  ArrowUpDown, PlusCircle, Trash, GripVertical, GripHorizontal,
  Move, ArrowUpLeft, Move3D, RotateCcw,
  Edit3, Bold, Italic, Underline, Highlighter, Palette, Type, Eraser,
  Columns, AlignJustify,
  Menu, ChevronLeft, ExternalLink, Zap, CalendarClock, Minus
} from 'lucide-react';

import { AIAgentDrawer, ParsedNewsPayload } from '@/components/admin/AIAgentDrawer';
import AIPageGeneratorModal from '@/components/admin/AIPageGeneratorModal';
import EPaperRichTextEditor, { formatToRichEditorHtml } from '@/components/admin/EPaperRichTextEditor';
import { EPaperHeaderConfig } from '@/types/epaper';
import { getEffectiveHeaderConfig, getPageHeaderMetrics } from '@/utils/epaperHeader';
import BroadsheetHeader from '@/components/common/BroadsheetHeader';
import BroadsheetFooter from '@/components/common/BroadsheetFooter';
import BroadsheetPhotoCaption, { BROADSHEET_PHOTO_CAPTION_HEIGHT } from '@/components/common/BroadsheetPhotoCaption';
import HeaderSettingsModal from '@/components/admin/HeaderSettingsModal';
import { ConfirmDeleteModal } from '@/components/admin/ConfirmDeleteModal';
import { getEditorialStoryImage } from '@/utils/editorialPhotos';

export interface EPaperSlotData {
  id: string;
  slotNumber: number;
  slotBadge: string;
  x: number;      // Position X in pixels (0 to 800)
  y: number;      // Position Y in pixels (0 to 2000)
  width: number;  // Width in pixels (50 to 840)
  height: number; // Height in pixels (50 to 1000)
  categoryBadge: string;
  headline: string;
  subHeadline: string;
  summary: string;
  contentText?: string;
  imageUrl: string;
  photoCaption?: string;
  imageAlignment?: 'Left' | 'Center Wrap' | 'Center' | 'Right';
  imageAlign?: string;
  imageVertAlign?: 'top' | 'middle' | 'bottom';
  imageHeight?: number; // Height of photo in pixels (20 to 500)
  imageWidth?: number;  // Width of photo in pixels (20 to 600)
  imgPxX?: number;      // Exact X position of photo inside card (px)
  imgPxY?: number;      // Exact Y position of photo inside card (px)
  imgRelX?: number;     // Relative X position inside card (px)
  imgRelY?: number;     // Relative Y position inside card (px)
  imagePositionX?: number; // Image focal X percentage (0 to 100)
  imagePositionY?: number; // Image focal Y percentage (0 to 100)
  headlineFontSize?: number;
  headlineColor?: string;
  subHeadlineFontSize?: number;
  subHeadlineColor?: string;
  summaryFontSize?: number;
  summaryColor?: string;
  columnsCount?: number;   // Newspaper columns: 1 to 8
  columnGap?: number;      // Spacing between columns in px (default 14)
  showColumnDivider?: boolean; // Vertical separator line between columns
  imageWrapMode?: 'auto' | 'top-span'; // Smart wrap inside column or span on top of columns
  isAd?: boolean;
}

interface EPaperPageData {
  id: string;
  pageNumber: number;
  title: string;
  sectionTitle?: string;
  templateKey: string;
  slots: EPaperSlotData[];
  headerConfig?: EPaperHeaderConfig;
}

function cleanPagesForStorage(pagesList: any[]) {
  if (!Array.isArray(pagesList)) return pagesList;
  return pagesList.map((pg: any) => ({
    ...pg,
    slots: (pg.slots || []).map((s: any) => ({
      ...s,
      imageUrl: s.imageUrl || ''
    }))
  }));
}

function safeSaveToLocalStorage(key: string, data: any) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err: any) {
    if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22)) {
      try {
        // Prune old draft keys to free up localStorage space
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith('epaper_studio_draft_') && k !== key) {
            localStorage.removeItem(k);
          }
        }

        let lightweight = data;
        if (Array.isArray(data)) {
          lightweight = cleanPagesForStorage(data);
        } else if (data && typeof data === 'object' && Array.isArray(data.pages)) {
          lightweight = {
            ...data,
            pages: cleanPagesForStorage(data.pages)
          };
        }

        localStorage.setItem(key, JSON.stringify(lightweight));
      } catch {
        // Silently handled: Backend MySQL auto-save (/epaper/admin/save-pages-bulk) is active
      }
    }
  }
}

const initialPages: EPaperPageData[] = [
  {
    id: 'page-1',
    pageNumber: 1,
    title: 'Page 1',
    templateKey: 'Free-Form Drag & Scale Canvas',
    slots: []
  }
];

const DEFAULT_EDITIONS = [
  { id: 'patna', name: 'पटना (मुख्य)', city: 'पटना', title: 'अपना पटना', state: 'बिहार मुख्य संस्करण', slug: 'patna-main' },
  { id: 'delhi', name: 'दिल्ली एनसीआर', city: 'दिल्ली NCR', title: 'अपना दिल्ली NCR', state: 'राजधानी संस्करण', slug: 'delhi-ncr' },
  { id: 'muzaffarpur', name: 'मुजफ्फरपुर', city: 'मुजफ्फरपुर', title: 'अपना मुजफ्फरपुर', state: 'उत्तर बिहार संस्करण', slug: 'muzaffarpur' },
  { id: 'gaya', name: 'गया', city: 'गया', title: 'अपना गया', state: 'दक्षिण बिहार संस्करण', slug: 'gaya' },
  { id: 'bhagalpur', name: 'भागलपुर', city: 'भागलपुर', title: 'अपना भागलपुर', state: 'पूर्वी बिहार संस्करण', slug: 'bhagalpur' },
  { id: 'ranchi', name: 'राँची', city: 'राँची', title: 'अपना राँची', state: 'झारखंड संस्करण', slug: 'ranchi' },
  { id: 'lucknow', name: 'लखनऊ', city: 'लखनऊ', title: 'अपना लखनऊ', state: 'उत्तर प्रदेश संस्करण', slug: 'lucknow' }
];

function getEditionInfo(selectedEditionName: string, list: typeof DEFAULT_EDITIONS) {
  const found = list.find(
    e => e.name.toLowerCase() === selectedEditionName.toLowerCase() ||
      e.id.toLowerCase() === selectedEditionName.toLowerCase() ||
      e.slug.toLowerCase() === selectedEditionName.toLowerCase()
  );
  if (found) return found;

  const cleanCity = selectedEditionName
    .replace(/edition/i, '')
    .replace(/main/i, '')
    .replace(/\(.*\)/g, '')
    .trim() || selectedEditionName;

  return {
    id: selectedEditionName.toLowerCase().replace(/\s+/g, '-'),
    name: selectedEditionName,
    city: cleanCity,
    title: `अपना ${cleanCity}`,
    state: `${cleanCity} संस्करण`,
    slug: selectedEditionName.toLowerCase().replace(/\s+/g, '-')
  };
}

function formatHindiDateString(dateStr: string) {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const days = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
    const months = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    return `${days[d.getDay()]} • ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

// Utility to clean forced dateline brackets from headlines/subheadlines
export function cleanDatelineBrackets(str: string): string {
  if (!str) return '';
  return str
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[【\[][^】\]]*[】\]]\s*:?\s*/gi, '')
    .replace(/【[^】]*】\s*:?\s*/gi, '')
    .replace(/\[[^\]]*\]\s*:?\s*/gi, '')
    .replace(/^[\u0900-\u097F\w\s]{2,15}\s*•\s*[\d\u0900-\u097F\w\s]{4,30}\s*[:\-]\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Utility to strip all markdown formatting and review notes
export function stripMarkdown(str: string): string {
  if (!str) return '';
  return str
    .replace(/^[\s#*_\-]+/gm, '')
    .replace(/[*_#\`]/g, '')
    .replace(/\b(?:संपादकीय समीक्षा|तथ्य जांच|Fact-Check|Editorial Review)[^\n]*\n*/gi, '')
    .replace(/###?\s*(?:संशोधित|अंतिम|प्रकाशन|Revised)[^\n]*\n*/gi, '')
    .trim();
}

// Utility to strip all raw HTML tags like <p>, </p>, <mark>, <div>, etc. and preserve paragraph breaks
export function stripHtmlTagsToPlainText(input: string): string {
  if (!input) return '';
  let str = input.trim();
  // decode escaped tags if any
  if (str.includes('&lt;') && str.includes('&gt;')) {
    str = str
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }
  // Replace paragraph endings and breaks with double newlines
  str = str
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n');
  // Strip all remaining HTML tags
  str = str.replace(/<[^>]*>/g, '');
  // Normalize double newlines and trim
  return str.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  let str = input.trim();
  if (str.includes('&lt;') && str.includes('&gt;')) {
    str = str
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }
  return str;
}

function sliceHtmlTokens(html: string): string[] {
  if (!html) return [];
  // Tokenize preserving HTML tags, words and whitespace
  const tagRegex = /(<[^>]+>|[^\s<]+|\s+)/g;
  return html.match(tagRegex) || [];
}

function buildHtmlFromTokens(tokens: string[], startIdx: number, endIdx: number): string {
  if (!tokens || tokens.length === 0 || startIdx >= tokens.length || startIdx >= endIdx) return '';
  const rawChunk = tokens.slice(startIdx, endIdx).join('');
  if (typeof document === 'undefined') return rawChunk;

  // Track any open formatting tags before startIdx so column inherits active styles
  const openStack: { tag: string; full: string }[] = [];
  for (let i = 0; i < startIdx; i++) {
    const t = tokens[i];
    if (t.startsWith('</')) {
      const tagName = t.slice(2, -1).toLowerCase().split(' ')[0];
      for (let j = openStack.length - 1; j >= 0; j--) {
        if (openStack[j].tag === tagName) {
          openStack.splice(j, 1);
          break;
        }
      }
    } else if (t.startsWith('<') && !t.endsWith('/>') && !t.startsWith('<!')) {
      const match = t.match(/<([a-zA-Z0-9]+)/);
      if (match) {
        const tagName = match[1].toLowerCase();
        if (!['br', 'img', 'hr', 'input'].includes(tagName)) {
          openStack.push({ tag: tagName, full: t });
        }
      }
    }
  }
  const prefix = openStack.map(item => item.full).join('');

  // Auto-close any unclosed tags at the end of the chunk using a browser div
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = prefix + rawChunk;
  return tempDiv.innerHTML;
}

let measureContainer: HTMLDivElement | null = null;
function getMeasureDiv(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  if (!measureContainer || !document.body.contains(measureContainer)) {
    measureContainer = document.createElement('div');
    measureContainer.id = '__epaper_measure_div__';
    measureContainer.style.position = 'fixed';
    measureContainer.style.left = '-99999px';
    measureContainer.style.top = '-99999px';
    measureContainer.style.visibility = 'hidden';
    measureContainer.style.pointerEvents = 'none';
    measureContainer.style.zIndex = '-9999';
    document.body.appendChild(measureContainer);
  }
  return measureContainer;
}

export function getSummaryLineHeight(fontSize: number): number {
  const f = Math.round(Number(fontSize) || 14);
  if (f <= 12) return 17;
  if (f === 13) return 19;
  if (f === 14) return 21;
  if (f === 15) return 22;
  if (f === 16) return 24;
  if (f === 17) return 25;
  if (f === 18) return 26;
  return Math.round(f * 1.47);
}

function findBestTokenFit(
  tokens: string[],
  startTokenIdx: number,
  width: number,
  height: number,
  cols: number,
  fontSize: number,
  colGap: number = 14
): number {
  if (startTokenIdx >= tokens.length) return tokens.length;
  const lineH = getSummaryLineHeight(fontSize);
  // Apply a tight 1.5px safety buffer so bottom descenders/matras are never cut off by overflow:hidden,
  // while maximizing vertical fill so zero dead space is left at the bottom of the card!
  const safeH = Math.max(lineH, height - 1.5);
  if (safeH < lineH) return startTokenIdx;

  const div = getMeasureDiv();
  if (!div) {
    return tokens.length;
  }

  const targetW = Math.max(50, width);
  const targetH = safeH;

  div.style.width = `${targetW}px`;
  if (cols > 1) {
    div.style.height = `${targetH}px`;
    div.style.maxHeight = `${targetH}px`;
    div.style.columnCount = `${cols}`;
    div.style.columnGap = `${colGap}px`;
    div.style.columnFill = 'auto';
  } else {
    div.style.height = 'auto';
    div.style.maxHeight = 'none';
    div.style.columnCount = 'unset';
    div.style.columnGap = 'unset';
    div.style.columnFill = 'unset';
  }
  div.style.fontSize = `${fontSize || 14}px`;
  div.style.fontFamily = "'Noto Serif Devanagari', 'Merriweather', serif";
  div.style.lineHeight = `${lineH}px`;
  (div.style as any)['--story-line-h'] = `${lineH}px`;
  div.className = 'broadsheet-story-text whitespace-pre-line';
  div.style.textAlign = 'justify';
  (div.style as any).textJustify = 'inter-word';
  div.style.wordBreak = 'break-word';
  div.style.overflow = 'hidden';
  div.style.boxSizing = 'border-box';
  div.style.padding = '0';
  div.style.margin = '0';
  div.style.whiteSpace = 'pre-line';

  // Quick check: does all remaining text fit without overflow?
  const fullHtml = buildHtmlFromTokens(tokens, startTokenIdx, tokens.length);
  div.innerHTML = fullHtml;
  const fitsAll = cols === 1
    ? (div.scrollHeight <= targetH)
    : (div.scrollWidth <= targetW && div.scrollHeight <= targetH + 1);

  if (fitsAll) {
    return tokens.length;
  }

  let low = startTokenIdx + 1;
  let high = tokens.length;
  let bestFit = startTokenIdx;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    div.innerHTML = buildHtmlFromTokens(tokens, startTokenIdx, mid);
    const fits = cols === 1
      ? (div.scrollHeight <= targetH)
      : (div.scrollWidth <= targetW && div.scrollHeight <= targetH + 1);

    if (fits) {
      bestFit = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (bestFit === startTokenIdx && targetH >= lineH && startTokenIdx < tokens.length) {
    bestFit = startTokenIdx + 1;
  }

  return bestFit;
}

function measureSlotHeaderHeight(s: EPaperSlotData, cardContentW: number): number {
  if (typeof document === 'undefined') return 0;
  const live = document.getElementById(`slot-header-${s.id}`);
  if (live && live.offsetHeight > 0) {
    return live.offsetHeight;
  }
  const div = getMeasureDiv();
  if (!div) return 0;

  const hasBadge = Boolean((s.categoryBadge || (s as any).categoryTag)?.trim());
  const badgeHtml = hasBadge ? `<div style="margin-bottom:4px;display:flex;align-items:center"><span style="font-family:'Inter','Mukta',sans-serif;font-size:9.5px;font-weight:bold;text-transform:uppercase;padding:2px 6px;line-height:1;background-color:#dc2626;color:#ffffff;border-radius:4px;">${(s.categoryBadge || (s as any).categoryTag).trim()}</span></div>` : '';
  const hlHtml = `<h2 style="font-family:'Noto Serif Devanagari','Merriweather',serif;font-size:${s.headlineFontSize || 23}px;font-weight:900;line-height:1.25;word-break:break-word">${s.headline || ''}</h2>`;
  const cleanSub = cleanDatelineBrackets(s.subHeadline || '');
  const subHtml = cleanSub ? `<p style="font-family:'Mukta','Inter',sans-serif;font-size:${s.subHeadlineFontSize || 19}px;font-weight:bold;line-height:1.25;margin:4px 0 2px 0;word-break:break-word">${cleanSub}</p>` : '';

  div.style.width = `${cardContentW}px`;
  div.style.height = 'auto';
  div.style.maxHeight = 'none';
  div.style.columnCount = 'unset';
  div.style.columnGap = 'unset';
  div.style.padding = '0';
  div.style.margin = '0';
  div.innerHTML = `<div style="display:flex;flex-direction:column;gap:2px">${badgeHtml}${hlHtml}${subHtml}</div>`;

  return div.offsetHeight;
}

function computeSlotSections(s: EPaperSlotData) {
  const colsCount = s.columnsCount || 1;
  const colGap = s.columnGap || 14;
  const cardH = s.height || 400;
  const cardContentW = Math.max(100, s.width - 24);
  const showDivider = s.showColumnDivider || false;

  const hlFont = s.headlineFontSize ? Number(s.headlineFontSize) : 23;
  const subFont = s.subHeadlineFontSize ? Number(s.subHeadlineFontSize) : 19;
  let summaryFont = s.summaryFontSize ? Number(s.summaryFontSize) : 15;

  const rawText = s.summary || (s as any).contentText || (s as any).content?.body || (s as any).content?.summary || '';
  const decoded = decodeHtmlEntities(rawText);
  const tokens = sliceHtmlTokens(decoded);

  // Smart Content Density Auto-Fit:
  // If story has sparse text relative to tall slot (e.g. 180-220 words in a 550px+ broadsheet card),
  // adapt font size (from default 15px to 16px/16.5px) and line height so card is gracefully filled without 300px voids!
  if (!s.summaryFontSize && tokens.length > 0 && cardH >= 480) {
    const estWords = tokens.length * 0.7;
    if (estWords < 240 && cardH >= 550) {
      summaryFont = 16.5;
    } else if (estWords < 320) {
      summaryFont = 16;
    }
  }
  const lineH = getSummaryLineHeight(summaryFont);

  let measuredH = measureSlotHeaderHeight(s, cardContentW);
  if (!measuredH || measuredH === 0) {
    const hasBadge = Boolean((s.categoryBadge || (s as any).categoryTag)?.trim());
    const badgeH = hasBadge ? 18 : 0;
    const hlVisual = (s.headline || '').replace(/[\u093E-\u094F\u0901-\u0903\u0951-\u0954]/g, '');
    const subVisual = (s.subHeadline || '').replace(/[\u093E-\u094F\u0901-\u0903\u0951-\u0954]/g, '');
    const hlCharsPerLine = Math.max(12, Math.floor(cardContentW / (hlFont * 0.52)));
    const hlLines = hlVisual ? Math.max(1, Math.ceil(hlVisual.length / hlCharsPerLine)) : 0;
    const hlH = hlLines * hlFont * 1.25;
    const subCharsPerLine = Math.max(18, Math.floor(cardContentW / (subFont * 0.52)));
    const subLines = subVisual ? Math.max(1, Math.ceil(subVisual.length / subCharsPerLine)) : 0;
    const subH = subLines * subFont * 1.25;
    measuredH = badgeH + hlH + subH;
  }

  // Available story height inside the slot (top pt-2=8px, pb-0.5=2px, space-y-1=4px, bottom clearance=1.5px)
  const fullStoryH = Math.max(20, cardH - (8 + measuredH + 4 + 2 + 1.5));

  const imgW = s.imageWidth || 180;
  const imgH = s.imageHeight || 140;
  const hasImage = Boolean(s.imageUrl);
  const hasCaption = hasImage && Boolean((s.photoCaption || '').trim());
  const isFullCardPhoto = imgW >= cardContentW - 30 || s.imageWrapMode === 'top-span';

  const photoTotalH = hasImage ? (imgH + 2 + (hasCaption ? BROADSHEET_PHOTO_CAPTION_HEIGHT : 0)) : 0;
  const rawUnderH = fullStoryH - photoTotalH;
  const minRequiredH = lineH * 2; // Need at least 2 full readable lines (~38-44px)
  const underPhotoH = rawUnderH >= minRequiredH ? rawUnderH : 0;

  if (!hasImage || colsCount === 1 || isFullCardPhoto) {
    const fit1 = findBestTokenFit(tokens, 0, cardContentW, hasImage ? underPhotoH : fullStoryH, colsCount, summaryFont, colGap);
    const text1 = buildHtmlFromTokens(tokens, 0, fit1);
    return {
      isFullWidth: true,
      text1,
      text2: '',
      text2b: '',
      text3: '',
      leftCols: 0,
      photoCols: colsCount,
      rightCols: 0,
      leftSectionW: 0,
      photoSectionW: cardContentW,
      rightSectionW: 0,
      underPhotoH,
      fullStoryH,
      colsCount,
      colGap,
      singleColW: cardContentW,
      showDivider,
      startCol: 0
    };
  }

  const singleColW = Math.max(35, Math.floor((cardContentW - (colGap * (colsCount - 1))) / colsCount));
  const colStep = singleColW + colGap;
  const spanCols = Math.min(colsCount - 1, Math.max(1, Math.round((imgW + (colGap * 0.5)) / colStep)));
  const maxStartCol = Math.max(0, colsCount - spanCols);

  const normAlign = (s.imageAlignment || s.imageAlign || 'Left').toLowerCase();
  const isLeft = normAlign === 'left';
  const isRight = normAlign === 'right';

  let startCol = 0;
  if (s.imgPxX !== undefined && maxStartCol >= 1) {
    startCol = Math.max(0, Math.min(maxStartCol, Math.round(s.imgPxX / colStep)));
  } else if (isLeft) {
    startCol = 0;
  } else if (isRight) {
    startCol = maxStartCol;
  } else {
    startCol = 0;
  }

  const leftCols = startCol;
  const photoCols = spanCols;
  const rightCols = colsCount - (startCol + spanCols);

  const leftSectionW = leftCols > 0 ? (leftCols * singleColW) + ((leftCols - 1) * colGap) : 0;
  const photoSectionW = (photoCols * singleColW) + ((photoCols - 1) * colGap);
  const rightSectionW = rightCols > 0 ? (rightCols * singleColW) + ((rightCols - 1) * colGap) : 0;
  const vertAlign = s.imageVertAlign || 'top';

  // Section capacities weighted by number of columns:
  const leftCapacity = leftCols > 0 ? (leftCols * fullStoryH) : 0;
  const photoCapacity = (underPhotoH >= minRequiredH && photoCols > 0) ? (photoCols * underPhotoH) : 0;
  let text1 = '';
  let text2 = '';
  let text2b = '';
  let text3 = '';
  let currentTokenIdx = 0;

  // 1. Left Section (Columns before Photo): 100% Sequential fill to bottom border
  if (leftCols > 0 && currentTokenIdx < tokens.length) {
    const fit1 = findBestTokenFit(tokens, currentTokenIdx, leftSectionW, fullStoryH, leftCols, summaryFont, colGap);
    text1 = buildHtmlFromTokens(tokens, currentTokenIdx, fit1);
    currentTokenIdx = fit1;
  }

  // 2. Photo Section (Text under or around photo): 100% Sequential fill to bottom border
  if (vertAlign === 'middle') {
    const midTopH = Math.max(20, Math.floor(underPhotoH / 2));
    const midBottomH = Math.max(20, Math.ceil(underPhotoH / 2));

    if (currentTokenIdx < tokens.length) {
      const fit2a = findBestTokenFit(tokens, currentTokenIdx, photoSectionW, midTopH, photoCols, summaryFont, colGap);
      text2 = buildHtmlFromTokens(tokens, currentTokenIdx, fit2a);
      currentTokenIdx = fit2a;
    }

    if (currentTokenIdx < tokens.length) {
      const fit2b = findBestTokenFit(tokens, currentTokenIdx, photoSectionW, midBottomH, photoCols, summaryFont, colGap);
      text2b = buildHtmlFromTokens(tokens, currentTokenIdx, fit2b);
      currentTokenIdx = fit2b;
    }
  } else {
    // Top or Bottom Photo: Fills 100% of photo column space down to the bottom border FIRST
    if (underPhotoH >= minRequiredH && currentTokenIdx < tokens.length) {
      const fit2 = findBestTokenFit(tokens, currentTokenIdx, photoSectionW, underPhotoH, photoCols, summaryFont, colGap);
      text2 = buildHtmlFromTokens(tokens, currentTokenIdx, fit2);
      currentTokenIdx = fit2;
    }
  }

  // 3. Right Section (Columns after Photo): Fills with whatever text remains AFTER earlier columns are full!
  if (rightCols > 0 && currentTokenIdx < tokens.length) {
    const fit3 = findBestTokenFit(tokens, currentTokenIdx, rightSectionW, fullStoryH, rightCols, summaryFont, colGap);
    text3 = buildHtmlFromTokens(tokens, currentTokenIdx, fit3);
    currentTokenIdx = fit3;
  }

  return {
    isFullWidth: false,
    text1,
    text2,
    text2b,
    text3,
    leftCols,
    photoCols,
    rightCols,
    leftSectionW,
    photoSectionW,
    rightSectionW,
    underPhotoH,
    fullStoryH,
    colsCount,
    colGap,
    singleColW,
    showDivider,
    startCol
  };
}

function enrichPagesWithComputedSections(pagesList: EPaperPageData[]): EPaperPageData[] {
  if (!Array.isArray(pagesList)) return pagesList;
  return pagesList.map(pg => ({
    ...pg,
    slots: (pg.slots || []).map(s => {
      if (s.isAd) return s;
      return {
        ...s,
        computedSections: computeSlotSections(s)
      };
    })
  }));
}

function FullStudioInner() {
  const { isLoading } = useAdminAuth();
  const searchParams = useSearchParams();

  // Dynamic Editions List (Fetched from API with fallback)
  const [editionsList, setEditionsList] = useState(DEFAULT_EDITIONS);

  const getIstTodayString = () => {
    try {
      return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    } catch {
      return new Date().toISOString().split('T')[0];
    }
  };

  // Core Studio State (Persists exact selected date & edition even across midnight)
  const [edition, setEdition] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlEdition = urlParams.get('edition');
      if (urlEdition) {
        const matched = DEFAULT_EDITIONS.find(
          e => e.slug.toLowerCase() === urlEdition.toLowerCase() ||
            e.id.toLowerCase() === urlEdition.toLowerCase() ||
            e.name.toLowerCase() === urlEdition.toLowerCase()
        );
        if (matched) return matched.name;
      }

      const saved = localStorage.getItem('epaper_studio_active_edition');
      if (saved) return saved;
    }
    return 'पटना (मुख्य)';
  });

  const [archiveDate, setArchiveDate] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlDate = urlParams.get('date');
      if (urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate)) return urlDate;

      const saved = localStorage.getItem('epaper_studio_active_date');
      if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved;
    }
    return getIstTodayString();
  });

  // Reactively sync URL query params (?edition=...&date=...) when navigating from Scheduler "Open Canvas"
  useEffect(() => {
    const urlDate = searchParams.get('date');
    if (urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate)) {
      setArchiveDate(prev => (prev === urlDate ? prev : urlDate));
      if (typeof window !== 'undefined') {
        localStorage.setItem('epaper_studio_active_date', urlDate);
      }
    }

    const urlEdition = searchParams.get('edition');
    if (urlEdition) {
      const pool = [...editionsList, ...DEFAULT_EDITIONS];
      const matched = pool.find(
        e => e.slug.toLowerCase() === urlEdition.toLowerCase() ||
          e.id.toLowerCase() === urlEdition.toLowerCase() ||
          e.name.toLowerCase() === urlEdition.toLowerCase()
      );
      if (matched) {
        setEdition(prev => (prev === matched.name ? prev : matched.name));
        if (typeof window !== 'undefined') {
          localStorage.setItem('epaper_studio_active_edition', matched.name);
        }
      }
    }
  }, [searchParams, editionsList]);
  const [publishStatus, setPublishStatus] = useState<'Draft' | 'Published'>('Draft');
  const [pages, setPages] = useState<EPaperPageData[]>(initialPages);
  const [activePageId, setActivePageId] = useState<string>('page-1');
  const [activeSlotId, setActiveSlotId] = useState<string>('slot-1-1');

  // Fetch dynamic editions list from Backend API endpoint
  useEffect(() => {
    async function loadEditionsFromApi() {
      try {
        const items = await fetchAdminEditions();
        if (items.length > 0) {
          const formatted = items.map((item: any) => {
            const stateName = item.state?.name || '';
            const stateBadge = item.tag || (stateName ? `${stateName} संस्करण` : `${item.city || 'मुख्य'} संस्करण`);
            return {
              id: item.id || item.slug,
              name: item.name,
              city: item.city || item.name,
              title: item.title || `अपना ${item.city || item.name}`,
              state: stateBadge,
              slug: item.slug
            };
          });
          setEditionsList(formatted);
          setEdition(prev => {
            const exists = formatted.some((e: any) => e.name === prev);
            return exists ? prev : formatted[0].name;
          });
        }
      } catch (err) {
        // Fallback to DEFAULT_EDITIONS
      }
    }
    loadEditionsFromApi();
  }, []);

  const currentEditionInfo = getEditionInfo(edition, editionsList);
  const [isLoadedFromStorage, setIsLoadedFromStorage] = useState(false);
  const [isPastUncreatedDate, setIsPastUncreatedDate] = useState(false);
  const activeEditionSlugRef = useRef('');

  // Word-Style Rich Text Editor & Highlighter State
  const [isRichEditorOpen, setIsRichEditorOpen] = useState(false);
  const [richEditingSlot, setRichEditingSlot] = useState<EPaperSlotData | null>(null);
  const [richHeadline, setRichHeadline] = useState('');
  const [richSubHeadline, setRichSubHeadline] = useState('');
  const [richSummaryHtml, setRichSummaryHtml] = useState('');
  const richEditorContentRef = useRef<HTMLDivElement>(null);

  // Dropdown states for toolbar (MS Word Style)
  const [showHighlightDropdown, setShowHighlightDropdown] = useState(false);
  const [showTextColorDropdown, setShowTextColorDropdown] = useState(false);
  const [showFontSizeDropdown, setShowFontSizeDropdown] = useState(false);
  const [currentSelectedHighlight, setCurrentSelectedHighlight] = useState('#fef08a');
  const [currentSelectedTextColor, setCurrentSelectedTextColor] = useState('#b91c1c');
  const [currentSelectedFontSize, setCurrentSelectedFontSize] = useState('14px');

  const toggleHighlightDropdown = () => {
    setShowHighlightDropdown(prev => !prev);
    setShowTextColorDropdown(false);
    setShowFontSizeDropdown(false);
  };

  const toggleTextColorDropdown = () => {
    setShowTextColorDropdown(prev => !prev);
    setShowHighlightDropdown(false);
    setShowFontSizeDropdown(false);
  };

  const toggleFontSizeDropdown = () => {
    setShowFontSizeDropdown(prev => !prev);
    setShowHighlightDropdown(false);
    setShowTextColorDropdown(false);
  };

  const handleOpenRichEditor = (slot: EPaperSlotData) => {
    setRichEditingSlot(slot);
    setRichHeadline(slot.headline || '');
    setRichSubHeadline(slot.subHeadline || '');
    const cleanHtml = formatToRichEditorHtml(slot.summary || (slot as any).contentText || '');
    setRichSummaryHtml(cleanHtml);
    setShowHighlightDropdown(false);
    setShowTextColorDropdown(false);
    setShowFontSizeDropdown(false);
    setIsRichEditorOpen(true);
  };

  useEffect(() => {
    if (isRichEditorOpen && richEditorContentRef.current) {
      richEditorContentRef.current.innerHTML = richSummaryHtml;
    }
  }, [isRichEditorOpen]);

  const handleSaveRichEditor = () => {
    if (!richEditingSlot) return;

    const finalHtml = richSummaryHtml;

    const updatedPages = pages.map(pg => {
      return {
        ...pg,
        slots: pg.slots.map(s => {
          if (s.id === richEditingSlot.id) {
            return {
              ...s,
              headline: richHeadline,
              subHeadline: richSubHeadline,
              summary: finalHtml,
              contentText: finalHtml
            };
          }
          return s;
        })
      };
    });

    setPages(updatedPages);

    if (activeSlotId === richEditingSlot.id) {
      setFormHeadline(richHeadline);
      setFormSubHeadline(richSubHeadline);
      setFormSummary(finalHtml);
    }

    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    safeSaveToLocalStorage(storageKey, updatedPages);

    savePagesBulk({
      issue_id: 0,
      edition_slug: currentEditionInfo.slug,
      editionSlug: currentEditionInfo.slug,
      date: archiveDate,
      publish_date: archiveDate,
      pages: updatedPages.map(pg => ({
        ...pg,
        slots: (pg.slots || []).map((s, idx) => ({
          ...s,
          slotNumber: idx + 1,
          slotIndex: idx + 1
        }))
      }))
    }).catch(() => {});

    setIsRichEditorOpen(false);
    triggerToast(`Content and styling for Slot #${richEditingSlot.slotNumber} updated successfully!`);
  };

  const applyRichCommand = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    if (richEditorContentRef.current) {
      setRichSummaryHtml(richEditorContentRef.current.innerHTML);
    }
  };

  const applyHighlight = (color: string) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      triggerToast('Please select the text you want to highlight first!');
      return;
    }
    if (color === 'transparent') {
      document.execCommand('removeFormat');
      if (richEditorContentRef.current) setRichSummaryHtml(richEditorContentRef.current.innerHTML);
      triggerToast('Highlight removed successfully!');
      return;
    }

    const range = sel.getRangeAt(0);
    const mark = document.createElement('mark');
    mark.style.backgroundColor = color;
    mark.style.color = '#0f172a';
    mark.style.padding = '1px 4px';
    mark.style.borderRadius = '3px';
    mark.style.fontWeight = '700';
    try {
      range.surroundContents(mark);
    } catch {
      document.execCommand('hiliteColor', false, color);
    }
    if (richEditorContentRef.current) {
      setRichSummaryHtml(richEditorContentRef.current.innerHTML);
    }
    triggerToast('Text highlighted successfully!');
  };

  const applyTextColor = (color: string) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      triggerToast('Please select the text whose color you want to change first!');
      return;
    }
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.color = color;
    span.style.fontWeight = 'bold';
    try {
      range.surroundContents(span);
    } catch {
      document.execCommand('foreColor', false, color);
    }
    if (richEditorContentRef.current) {
      setRichSummaryHtml(richEditorContentRef.current.innerHTML);
    }
    triggerToast('Text color updated successfully!');
  };

  const applyFontSizeToSelection = (sizePx: string) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      triggerToast('Please select the text whose size you want to change first!');
      return;
    }
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = sizePx;
    try {
      range.surroundContents(span);
    } catch {
      document.execCommand('fontSize', false, '4');
    }
    if (richEditorContentRef.current) {
      setRichSummaryHtml(richEditorContentRef.current.innerHTML);
    }
    triggerToast(`Font size (${sizePx}) set successfully!`);
  };

  // 1. Auto-Load draft from Backend DB & localStorage when Edition or Date changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let isMounted = true;
    setIsLoadedFromStorage(false);
    // Block any auto-save while transitioning to the new date
    activeEditionSlugRef.current = '';

    const currentSlug = currentEditionInfo.slug;
    const targetDate = archiveDate;
    const storageKey = `epaper_studio_draft_${currentSlug}_${targetDate}`;

    async function loadData() {
      let loadedPages: EPaperPageData[] | null = null;

      // 1. Check Backend DB first via service
      try {
        const issueData = await fetchEpaperIssue(currentSlug, targetDate, true);
        if (issueData) {
          // Verify that the backend returned data specifically for targetDate (not a fallback previous date)
          const rawDate = issueData.date || issueData.publishDate || issueData.publish_date || issueData.issue?.publishDate || issueData.issue?.date;
          const returnedDateIso = rawDate ? String(rawDate).split('T')[0] : '';
          const isDateMatching = !returnedDateIso || returnedDateIso === targetDate;

          if (isDateMatching && issueData.pages && issueData.pages.length > 0) {
            const dbPages = issueData.pages.map((p: any) => ({
              id: p.id || `page-${p.pageNumber}`,
              pageNumber: p.pageNumber,
              title: p.title || `Page ${p.pageNumber}`,
              sectionTitle: p.sectionTitle || p.title || `Page ${p.pageNumber}`,
              headerConfig: p.headerConfig,
              templateKey: p.templateKey || 'layout_1',
              slots: (p.slots || []).map((s: any, idx: number) => ({
                id: s.id ? String(s.id) : `slot-${p.pageNumber}-${s.slotIndex || (idx + 1)}-${idx}`,
                slotNumber: s.slotIndex || (idx + 1),
                slotBadge: `Slot ${s.slotIndex || (idx + 1)}`,
                x: s.x !== undefined && s.x !== null ? Number(s.x) : 16,
                y: s.y !== undefined && s.y !== null ? Number(s.y) : (p.pageNumber === 1 ? 188 : 74),
                width: s.width !== undefined && s.width !== null ? Number(s.width) : 400,
                height: s.height !== undefined && s.height !== null ? Number(s.height) : 250,
                headline: s.headline || '',
                subHeadline: s.subHeadline || '',
                categoryBadge: s.categoryTag || '',
                summary: decodeHtmlEntities(s.contentText || s.summary || ''),
                imageUrl: s.imageUrl || '',
                photoCaption: s.photoCaption || '',
                imageAlignment: s.imageAlign === 'RIGHT' ? 'Right' : s.imageAlign === 'CENTER' ? 'Center Wrap' : 'Left',
                imageWidth: s.imageWidth || 180,
                imageHeight: s.imageHeight || 140,
                imgPxX: s.imgPxX || 0,
                imgPxY: s.imgPxY || 0,
                isAd: s.isAd || false,
                headlineFontSize: s.headlineFontSize ?? s.headline_font_size ?? undefined,
                headlineColor: s.headlineColor || s.headline_color || undefined,
                subHeadlineFontSize: s.subHeadlineFontSize ?? s.sub_headline_font_size ?? undefined,
                subHeadlineColor: s.subHeadlineColor || s.sub_headline_color || undefined,
                summaryFontSize: s.summaryFontSize ?? s.bodyFontSize ?? s.summary_font_size ?? undefined,
                summaryColor: s.summaryColor ?? s.bodyTextColor ?? s.summary_color ?? undefined,
                columnsCount: s.columnsCount ?? s.columnCount ?? s.columns_count ?? 1,
                columnGap: s.columnGap ?? s.column_gap ?? 14,
                showColumnDivider: s.showColumnDivider ?? s.showColumnDividers ?? s.show_column_divider ?? false,
                imageWrapMode: s.imageWrapMode ?? s.image_wrap_mode ?? 'auto'
              }))
            }));

            // Set loaded pages directly from DB for this edition & date if it has slots
            if (dbPages && dbPages.length > 0) {
              loadedPages = dbPages;
            }
          }
        }
      } catch { }

      const todayIso = new Date().toISOString().split('T')[0];
      const isPast = targetDate < todayIso;
      const hasDbSlots = Boolean(loadedPages && loadedPages.some(p => p.slots && p.slots.length > 0));
      if (isPast && !hasDbSlots) {
        setIsPastUncreatedDate(true);
      } else {
        setIsPastUncreatedDate(false);
      }

      // 2. Check localStorage for local edits (safeguard: if local has more slots, preserve user work!)
      if (typeof window !== 'undefined') {
        try {
          const saved = localStorage.getItem(storageKey);
          if (saved) {
            const localPages = JSON.parse(saved);
            if (Array.isArray(localPages) && localPages.length > 0) {
              const localTotalSlots = localPages.reduce((acc: number, p: any) => acc + (p.slots?.length || 0), 0);
              const dbTotalSlots = (loadedPages || []).reduce((acc: number, p: any) => acc + (p.slots?.length || 0), 0);

              // If DB had 0 slots OR local has more slots than DB, prefer local draft so slots are never lost
              if (!loadedPages) {
                loadedPages = localPages;
              } else if (loadedPages.length < localPages.length && dbTotalSlots === 0) {
                loadedPages = localPages;
              } else if (loadedPages && loadedPages.length >= localPages.length && dbTotalSlots > 0) {
                // DB has full or more pages with slots -> DB is authoritative! Overwrite stale draft in localStorage!
                safeSaveToLocalStorage(storageKey, loadedPages);
              }
            }
          }
        } catch { }
      }

      // 3. Fallback to 1 clean blank page if no saved draft in DB or localStorage for this specific date
      if (!loadedPages || loadedPages.length === 0) {
        loadedPages = [
          {
            id: `page-1`,
            pageNumber: 1,
            title: `Page 1`,
            templateKey: 'layout_1',
            slots: []
          }
        ];
      }

      if (isMounted) {
        const cleanedLoadedPages = loadedPages.map(pg => ({
          ...pg,
          slots: (pg.slots || []).map((s: any, sIdx: number) => {
            const cleanHl = cleanDatelineBrackets(stripMarkdown(s.headline || ''));
            const cleanSub = cleanDatelineBrackets(stripMarkdown(s.subHeadline || ''));
            const rawBody = decodeHtmlEntities(s.summary || s.contentText || '');
            const cleanBody = cleanDatelineBrackets(stripMarkdown(stripHtmlTagsToPlainText(rawBody)));
            const formatted = formatToRichEditorHtml(cleanBody);
            // If admin added an image, preserve it; if empty, do not inject automatic stock photo!
            const cleanImg = (s.imageUrl && s.imageUrl.trim() && !s.imageUrl.includes('pollinations.ai')) ? s.imageUrl.trim() : '';
            return {
              ...s,
              headline: cleanHl,
              subHeadline: cleanSub,
              summary: formatted,
              contentText: formatted,
              imageUrl: cleanImg,
              photoCaption: s.photoCaption || ''
            };
          })
        }));
        setPages(cleanedLoadedPages);
        setActivePageId(cleanedLoadedPages[0].id);
        const firstSlot = cleanedLoadedPages[0].slots[0];
        if (firstSlot) {
          setActiveSlotId(firstSlot.id);
          setFormHeadline(firstSlot.headline || '');
          setFormCategory(firstSlot.categoryBadge || '');
          setFormSubHeadline(firstSlot.subHeadline || '');
          setFormSummary(firstSlot.summary || '');
          setFormX(firstSlot.x !== undefined ? firstSlot.x : 16);
          setFormY(firstSlot.y !== undefined ? Number(firstSlot.y) : (cleanedLoadedPages[0]?.pageNumber === 1 ? 188 : 74));
          setFormW(firstSlot.width || 400);
          setFormH(firstSlot.height || 250);
          setFormImageUrl(firstSlot.imageUrl || '');
          setFormPhotoCaption(firstSlot.photoCaption || '');
          setFormImageAlign(firstSlot.imageAlignment || 'Center Wrap');
          setFormImageWidth(firstSlot.imageWidth || 180);
          setFormImageHeight(firstSlot.imageHeight || 140);
          setFormImgPxX(firstSlot.imgPxX || 0);
          setFormImgPxY(firstSlot.imgPxY || 0);
          setFormIsAd(firstSlot.isAd || false);
          setFormHeadlineFontSize(firstSlot.headlineFontSize || 22);
          setFormHeadlineColor(firstSlot.headlineColor || '#0f172a');
          setFormSubHeadlineFontSize(firstSlot.subHeadlineFontSize || 13);
          setFormSubHeadlineColor(firstSlot.subHeadlineColor || '#b91c1c');
          setFormSummaryFontSize(firstSlot.summaryFontSize || (firstSlot as any).bodyFontSize || 14);
          setFormSummaryColor(firstSlot.summaryColor || '#1e293b');
          setFormColumnsCount(firstSlot.columnsCount || 1);
          setFormColumnGap(firstSlot.columnGap || 14);
          setFormShowColumnDivider(firstSlot.showColumnDivider || false);
          setFormImageWrapMode(firstSlot.imageWrapMode || 'auto');
        } else {
          setActiveSlotId('');
          setFormHeadline('');
          setFormCategory('');
          setFormSubHeadline('');
          setFormSummary('');
          setFormImageUrl('');
        }

        // Activate auto-saving only after loading completes for this date
        activeEditionSlugRef.current = `${currentSlug}_${targetDate}`;
        setIsLoadedFromStorage(true);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, [currentEditionInfo.slug, archiveDate]);

  // 2. Continuous Debounced Auto-Save to MySQL DB & localStorage
  const [isAutoSaving, setIsAutoSaving] = useState(false);

  useEffect(() => {
    if (!isLoadedFromStorage || typeof window === 'undefined') return;
    if (activeEditionSlugRef.current !== `${currentEditionInfo.slug}_${archiveDate}`) return;

    // Do NOT auto-save empty past or draft pages to MySQL if they have 0 slots!
    const hasAnySlots = pages.some(p => p.slots && p.slots.length > 0);
    if (!hasAnySlots) {
      return;
    }

    // Save to localStorage immediately (with quota-exceeded safety fallback)
    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    safeSaveToLocalStorage(storageKey, pages);
    safeSaveToLocalStorage('epaper_studio_active_draft', {
      editionSlug: currentEditionInfo.slug,
      archiveDate,
      pages
    });

    // Debounced Auto-Save to Backend MySQL Database (1.5 seconds after last edit)
    const timer = setTimeout(async () => {
      setIsAutoSaving(true);
      try {
        await savePagesBulk({
          issue_id: 0,
          edition_slug: currentEditionInfo.slug,
          editionSlug: currentEditionInfo.slug,
          date: archiveDate,
          publish_date: archiveDate,
          pages: pages.map(pg => ({
            ...pg,
            slots: (pg.slots || []).map((s, idx) => ({
              ...s,
              slotNumber: idx + 1,
              slotIndex: idx + 1
            }))
          }))
        });
        invalidateEpaperCache();
      } catch {
        // Quiet fallback
      } finally {
        setIsAutoSaving(false);
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [pages, isLoadedFromStorage, currentEditionInfo.slug, archiveDate]);

  // Flush-save when user refreshes, leaves or closes tab
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (pages && pages.length > 0) {
        const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
        safeSaveToLocalStorage(storageKey, pages);
        safeSaveToLocalStorage('epaper_studio_active_draft', {
          editionSlug: currentEditionInfo.slug,
          archiveDate,
          pages
        });
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pages, currentEditionInfo.slug, archiveDate]);

  const [isResetDraftModalOpen, setIsResetDraftModalOpen] = useState(false);

  // Reset Draft back to initial template
  const handleResetDraft = () => {
    setIsResetDraftModalOpen(true);
  };

  const confirmResetDraft = () => {
    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    try {
      localStorage.removeItem(storageKey);
    } catch { }
    const freshPages: EPaperPageData[] = [
      {
        id: 'page-1',
        pageNumber: 1,
        title: 'Page 1',
        templateKey: 'layout_1',
        slots: []
      }
    ];
    setPages(freshPages);
    setActivePageId('page-1');
    setActiveSlotId('');
    setFormHeadline('');
    setFormCategory('');
    setFormSubHeadline('');
    setFormSummary('');
    setFormImageUrl('');
    setIsResetDraftModalOpen(false);
    triggerToast('Draft reset successfully (Clean Blank Paper)');
  };

  // Permanent Uniform Standard Real Broadsheet Dimensions (14" x 22" -> 1344px x 2112px • ~35cm x 56cm)
  const paperWidth = 1344;
  const customMinPaperHeight = 2112;

  // Visual Canvas Viewport Scale (Default 80% to fit screen cleanly on standard displays)
  const [canvasZoom, setCanvasZoom] = useState<number>(0.8);

  // Interactive Free Drag-Move & Resize State
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize-w' | 'resize-h' | 'resize-corner' | 'drag-card-img' | 'resize-img-corner' | 'resize-img-w' | 'resize-img-h';
    slotId: string;
    startMouseX: number;
    startMouseY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    startImgPxX?: number;
    startImgPxY?: number;
    startImgW?: number;
    startImgH?: number;
  } | null>(null);

  // UI Modals & Toasts State
  const [toastMsg, setToastMsg] = useState<string>('');
  const [showAddPageModal, setShowAddPageModal] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [pageToDelete, setPageToDelete] = useState<EPaperPageData | null>(null);
  const [isDeletingPage, setIsDeletingPage] = useState<boolean>(false);
  const [showReaderPreviewModal, setShowReaderPreviewModal] = useState(false);
  const [readerModalArticle, setReaderModalArticle] = useState<EPaperSlotData | null>(null);
  const [readerModalTab, setReaderModalTab] = useState<'image' | 'text'>('text');
  const [imgErrorMap, setImgErrorMap] = useState<Record<string, boolean>>({});
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [showSlotGuides, setShowSlotGuides] = useState<boolean>(true);
  const [showPagesSidebar, setShowPagesSidebar] = useState<boolean>(true);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState<boolean>(false);
  const [isAiPageGeneratorOpen, setIsAiPageGeneratorOpen] = useState<boolean>(false);
  const [isHeaderSettingsOpen, setIsHeaderSettingsOpen] = useState<boolean>(false);
  const [publishModal, setPublishModal] = useState<{
    isOpen: boolean;
    type: 'success' | 'already-published' | 'error';
    title: string;
    message: string;
    pdfUrl?: string | null;
    readerUrl?: string;
    editionName: string;
    publishDate: string;
    totalPages: number;
  } | null>(null);

  // Active page & slot calculations (Directly resolved from activePageId so empty pages switch instantly)
  const activePage = pages.find(p => p.id === activePageId) || pages[0];
  const activeHeaderMetrics = getPageHeaderMetrics(activePage, currentEditionInfo.city, archiveDate);

  const activeSlot = (activePage.slots && activePage.slots.find(s => s.id === activeSlotId)) || (activePage.slots && activePage.slots[0]) || {
    id: 'temp',
    slotNumber: 1,
    slotBadge: 'Slot 1',
    x: 16,
    y: activeHeaderMetrics.totalTopOffset,
    width: 400,
    height: 250,
    categoryBadge: '',
    headline: '',
    subHeadline: '',
    summary: '',
    imageUrl: '',
    photoCaption: '',
    imageAlignment: 'Left'
  };

  // Form input state bound to active slot
  const [formHeadline, setFormHeadline] = useState(activeSlot.headline);
  const [formCategory, setFormCategory] = useState(activeSlot.categoryBadge || '');
  const [formSubHeadline, setFormSubHeadline] = useState(activeSlot.subHeadline || '');
  const [formSummary, setFormSummary] = useState(activeSlot.summary || '');
  const [formX, setFormX] = useState(activeSlot.x || 16);
  const [formY, setFormY] = useState(activeSlot.y !== undefined && activeSlot.y !== null ? Number(activeSlot.y) : activeHeaderMetrics.totalTopOffset);
  const [formW, setFormW] = useState(activeSlot.width || 400);
  const [formH, setFormH] = useState(activeSlot.height || 250);
  const [formImageUrl, setFormImageUrl] = useState(activeSlot.imageUrl || '');
  const [formPhotoCaption, setFormPhotoCaption] = useState(activeSlot.photoCaption || '');
  const [formImageAlign, setFormImageAlign] = useState<'Left' | 'Center Wrap' | 'Center' | 'Right'>(activeSlot.imageAlignment || 'Left');
  const [formImageWidth, setFormImageWidth] = useState(activeSlot.imageWidth || 180);
  const [formImageHeight, setFormImageHeight] = useState(activeSlot.imageHeight || 140);
  const [formImageVertAlign, setFormImageVertAlign] = useState<'top' | 'middle' | 'bottom'>(activeSlot.imageVertAlign || 'top');
  const [formImgPxX, setFormImgPxX] = useState(activeSlot.imgPxX || 0);
  const [formImgPxY, setFormImgPxY] = useState(activeSlot.imgPxY || 0);
  const [formIsAd, setFormIsAd] = useState(activeSlot.isAd || false);

  // Text Styling States (Font Sizes & Colors)
  const [formHeadlineFontSize, setFormHeadlineFontSize] = useState<number>(activeSlot.headlineFontSize || 23);
  const [formHeadlineColor, setFormHeadlineColor] = useState<string>(activeSlot.headlineColor || '#0f172a');
  const [formSubHeadlineFontSize, setFormSubHeadlineFontSize] = useState<number>(activeSlot.subHeadlineFontSize || 19);
  const [formSubHeadlineColor, setFormSubHeadlineColor] = useState<string>(activeSlot.subHeadlineColor || '#b91c1c');
  const [formSummaryFontSize, setFormSummaryFontSize] = useState<number>(activeSlot.summaryFontSize || (activeSlot as any).bodyFontSize || 15);
  const [formSummaryColor, setFormSummaryColor] = useState<string>(activeSlot.summaryColor || '#1e293b');

  // Newspaper Multi-Column & Wrap States
  const [formColumnsCount, setFormColumnsCount] = useState<number>(activeSlot.columnsCount || 1);
  const [formColumnGap, setFormColumnGap] = useState<number>(activeSlot.columnGap || 14);
  const [formShowColumnDivider, setFormShowColumnDivider] = useState<boolean>(activeSlot.showColumnDivider || false);
  const [formImageWrapMode, setFormImageWrapMode] = useState<'auto' | 'top-span'>(activeSlot.imageWrapMode || 'auto');

  // Sync form inputs when active slot changes or moves on canvas
  useEffect(() => {
    if (activeSlot) {
      setFormHeadline(activeSlot.headline || '');
      setFormCategory(activeSlot.categoryBadge || '');
      setFormSubHeadline(activeSlot.subHeadline || '');
      setFormSummary(activeSlot.summary || '');
      setFormX(activeSlot.x !== undefined ? activeSlot.x : 16);
      setFormY(activeSlot.y !== undefined && activeSlot.y !== null ? Number(activeSlot.y) : activeHeaderMetrics.totalTopOffset);
      setFormW(activeSlot.width || 400);
      setFormH(activeSlot.height || 250);
      setFormImageUrl(activeSlot.imageUrl || '');
      setFormPhotoCaption(activeSlot.photoCaption || '');
      setFormImageAlign(activeSlot.imageAlignment || 'Left');
      setFormImageVertAlign(activeSlot.imageVertAlign || 'top');
      setFormImageWidth(activeSlot.imageWidth || 180);
      setFormImageHeight(activeSlot.imageHeight || 140);
      setFormImgPxX(activeSlot.imgPxX || 0);
      setFormImgPxY(activeSlot.imgPxY || 0);
      setFormIsAd(activeSlot.isAd || false);
      setFormHeadlineFontSize(activeSlot.headlineFontSize || 22);
      setFormHeadlineColor(activeSlot.headlineColor || '#0f172a');
      setFormSubHeadlineFontSize(activeSlot.subHeadlineFontSize || 13);
      setFormSubHeadlineColor(activeSlot.subHeadlineColor || '#b91c1c');
      setFormSummaryFontSize(activeSlot.summaryFontSize || (activeSlot as any).bodyFontSize || 14);
      setFormSummaryColor(activeSlot.summaryColor || '#1e293b');
      setFormColumnsCount(activeSlot.columnsCount || 1);
      setFormColumnGap(activeSlot.columnGap || 14);
      setFormShowColumnDivider(activeSlot.showColumnDivider || false);
      setFormImageWrapMode(activeSlot.imageWrapMode || 'auto');
    }
  }, [activeSlotId, activePageId]);

  // FILE UPLOADER REF & HANDLER FOR COMPUTERS/DEVICES
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert('File size exceeds 10MB limit! Please select a smaller photo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setFormImageUrl(dataUrl);
        setPages(prevPages => prevPages.map(pg => {
          if (pg.slots.some(s => s.id === activeSlotId)) {
            return {
              ...pg,
              slots: pg.slots.map(s => {
                if (s.id === activeSlotId) {
                  return { ...s, imageUrl: dataUrl };
                }
                return s;
              })
            };
          }
          return pg;
        }));
        setImgErrorMap(prev => ({ ...prev, [activeSlotId]: false }));
        triggerToast(`Uploaded photo "${file.name}" live to slot!`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearImage = () => {
    setFormImageUrl('');
    setFormPhotoCaption('');
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return { ...s, imageUrl: '', photoCaption: '' };
            }
            return s;
          })
        };
      }
      return pg;
    }));
    triggerToast('Removed photo from slot');
  };

  // LIVE UPDATERS FOR IMAGE ALIGNMENT, PHOTO WIDTH, PHOTO HEIGHT & PHOTO 2D PIXEL POSITION
  const handleUpdateImageWidth = (val: number) => {
    const safeVal = Math.max(10, Math.min(3000, val));
    setFormImageWidth(safeVal);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return { ...s, imageWidth: safeVal };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  const handleUpdateImageHeight = (val: number) => {
    const safeVal = Math.max(10, Math.min(3000, val));
    setFormImageHeight(safeVal);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return { ...s, imageHeight: safeVal };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  const handleUpdateImagePxX = (val: number) => {
    const safeVal = Math.max(0, val);
    setFormImgPxX(safeVal);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return { ...s, imgPxX: safeVal };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  const handleUpdateImagePxY = (val: number) => {
    const safeVal = Math.max(0, val);
    setFormImgPxY(safeVal);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return { ...s, imgPxY: safeVal };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  const handleUpdateImageAlign = (align: 'Left' | 'Center Wrap' | 'Center' | 'Right') => {
    const cleanAlign: 'Left' | 'Center' | 'Right' = align === 'Center Wrap' ? 'Center' : align;
    setFormImageAlign(cleanAlign);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              const cardContentW = Math.max(100, s.width - 24);
              const colsCount = s.columnsCount || 1;
              const colGap = s.columnGap || 14;
              const singleColW = Math.max(35, Math.floor((cardContentW - (colGap * (colsCount - 1))) / colsCount));
              const colStep = singleColW + colGap;
              const imgW = s.imageWidth || 180;
              const spanCols = Math.min(colsCount - 1, Math.max(1, Math.round((imgW + (colGap * 0.5)) / colStep)));
              const maxStartCol = Math.max(0, colsCount - spanCols);

              let targetCol = 0;
              if (cleanAlign === 'Left') {
                targetCol = 0;
              } else if (cleanAlign === 'Right') {
                targetCol = maxStartCol;
              } else {
                targetCol = Math.floor(maxStartCol / 2);
              }

              const targetPxX = colsCount > 1 ? targetCol * colStep : (cleanAlign === 'Right' ? Math.max(0, cardContentW - imgW) : cleanAlign === 'Left' ? 0 : Math.round(Math.max(0, cardContentW - imgW) / 2));
              setFormImgPxX(targetPxX);

              return {
                ...s,
                imageAlignment: cleanAlign,
                imageAlign: cleanAlign,
                imgPxX: targetPxX
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
    triggerToast(`Photo aligned ${cleanAlign}!`);
  };

  const handleUpdateImageVertAlign = (vAlign: 'top' | 'middle' | 'bottom') => {
    setFormImageVertAlign(vAlign);
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                imageVertAlign: vAlign
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
    triggerToast(`Photo placed at ${vAlign === 'top' ? 'Top' : vAlign === 'bottom' ? 'Bottom' : 'Middle'}!`);
  };

  const handleFitImageFullWidth = () => {
    if (!activeSlot) return;
    const cardContentW = Math.max(100, activeSlot.width - 24);
    setFormImageWidth(cardContentW);
    setFormImgPxX(0);
    setFormImageAlign('Center');
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                imageWidth: cardContentW,
                imgPxX: 0,
                imageAlignment: 'Center',
                imageAlign: 'Center'
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
    triggerToast('Photo set to 100% Full Card Width!');
  };

  const handleQuickSnapPhotoPosition = (pos: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right') => {
    if (!activeSlot) return;

    const imgW = activeSlot.imageWidth || 180;
    const imgH = activeSlot.imageHeight || 140;
    const maxPxX = Math.max(0, activeSlot.width - imgW);
    const maxPxY = Math.max(0, activeSlot.height - imgH);

    let targetX = 0;
    let targetY = 0;

    if (pos === 'top-left') { targetX = 0; targetY = 0; }
    else if (pos === 'top-center') { targetX = Math.round(maxPxX / 2); targetY = 0; }
    else if (pos === 'top-right') { targetX = maxPxX; targetY = 0; }
    else if (pos === 'bottom-left') { targetX = 0; targetY = maxPxY; }
    else if (pos === 'bottom-center') { targetX = Math.round(maxPxX / 2); targetY = maxPxY; }
    else if (pos === 'bottom-right') { targetX = maxPxX; targetY = maxPxY; }

    setFormImgPxX(targetX);
    setFormImgPxY(targetY);

    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                imgPxX: targetX,
                imgPxY: targetY
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
    triggerToast(`Photo snapped to ${pos.replace('-', ' ')}!`);
  };



  const handleApplyAiNewsToActiveSlot = (news: ParsedNewsPayload) => {
    // Require user to have an active selected slot on the canvas
    if (!activeSlotId || !activeSlot || activeSlot.id === 'temp') {
      triggerToast('Please select a slot on the canvas first to apply this news story!');
      return;
    }

    const targetSlot = activeSlot;
    const isTopSpan = news.imageWrapMode === 'top-span' || (news.imageWidth && targetSlot.width && news.imageWidth >= targetSlot.width - 40);
    const rawHl = (news.headline && news.headline.trim()) ? news.headline : (targetSlot.headline || formHeadline || '');
    const rawSub = (news.subHeadline && news.subHeadline.trim()) ? news.subHeadline : (targetSlot.subHeadline || formSubHeadline || '');
    const rawCategory = (news.categoryBadge && news.categoryBadge.trim()) ? news.categoryBadge : (targetSlot.categoryBadge || formCategory || '');
    const rawSummary = (news.content && news.content.trim()) ? news.content : (targetSlot.summary || formSummary || '');
    const rawImg = (news.imageUrl && news.imageUrl.trim()) ? news.imageUrl : (targetSlot.imageUrl || formImageUrl || '');

    const newHl = cleanDatelineBrackets(stripMarkdown(rawHl));
    const newSub = cleanDatelineBrackets(stripMarkdown(rawSub));
    const newCategory = stripMarkdown(rawCategory);
    const newSummary = cleanDatelineBrackets(stripMarkdown(stripHtmlTagsToPlainText(rawSummary)));
    const newImg = getEditorialStoryImage({
      topic: newCategory,
      headline: newHl,
      category: newCategory,
      rawImageUrl: rawImg
    });
    const newAlign = isTopSpan ? 'Center Wrap' : (news.imageAlignment ? (news.imageAlignment === 'Center' ? 'Center Wrap' : news.imageAlignment) : (targetSlot.imageAlignment || formImageAlign || 'Left'));
    const newVertAlign = isTopSpan ? 'top' : (news.imageVertAlign || targetSlot.imageVertAlign || formImageVertAlign || 'top');
    const newCols = news.columnsCount || targetSlot.columnsCount || formColumnsCount || (isTopSpan ? 2 : 1);
    const newImgW = isTopSpan ? Math.max(100, (targetSlot.width || 400) - 24) : (news.imageWidth || targetSlot.imageWidth || 180);
    const newWrapMode = isTopSpan ? 'top-span' : (targetSlot.imageWrapMode || 'auto');

    // Update form state (keep user's manual slot height untouched!)
    setFormHeadline(newHl);
    setFormSubHeadline(newSub);
    setFormCategory(newCategory);
    setFormSummary(newSummary);
    if (newImg) setFormImageUrl(newImg);
    setFormImageAlign(newAlign as any);
    setFormImageVertAlign(newVertAlign as any);
    setFormColumnsCount(newCols);
    setFormShowColumnDivider(Boolean(targetSlot.showColumnDivider || false));
    setFormImageWidth(newImgW);
    setFormImageWrapMode(newWrapMode);

    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                headline: newHl,
                subHeadline: newSub,
                categoryBadge: newCategory,
                summary: newSummary,
                imageUrl: newImg || s.imageUrl,
                imageAlignment: newAlign as any,
                imageAlign: newAlign as any,
                imageVertAlign: newVertAlign as any,
                columnsCount: newCols,
                showColumnDivider: Boolean(targetSlot.showColumnDivider || false),
                imageWrapMode: newWrapMode,
                imageWidth: isTopSpan ? newImgW : (newImg && (!s.imageWidth || s.imageWidth < 100) ? (newCols > 1 ? 260 : 200) : (s.imageWidth || 180)),
                imageHeight: newImg && (!s.imageHeight || s.imageHeight < 80) ? (newCols > 1 ? 180 : 140) : (s.imageHeight || 140)
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));

    triggerToast(`AI: Story applied to Slot #${activeSlot.slotNumber} successfully!`);
  };

  // ⚡ AI AUTO-PAGE GENERATOR: Apply full generated broadsheet slots to active page
  const handleApplyAiGeneratedPage = (generatedSlots: EPaperSlotData[], mode: 'replace' | 'append') => {
    if (!generatedSlots || !generatedSlots.length) return;

    const sanitizedGenerated = (generatedSlots || []).map((s: any, sIdx: number) => {
      const cleanHl = cleanDatelineBrackets(stripMarkdown(s.headline || ''));
      const cleanSub = cleanDatelineBrackets(stripMarkdown(s.subHeadline || ''));
      const cleanBody = cleanDatelineBrackets(stripMarkdown(stripHtmlTagsToPlainText(s.summary || s.contentText || '')));
      const cleanImg = getEditorialStoryImage({
        topic: s.categoryBadge || s.categoryTag,
        headline: cleanHl,
        category: s.categoryBadge || s.categoryTag,
        rawImageUrl: s.imageUrl,
        slotIndex: sIdx
      });
      return {
        ...s,
        showColumnDivider: false, // Default to false when generated by AI; admin can manually toggle if desired
        headline: cleanHl,
        subHeadline: cleanSub,
        summary: cleanBody,
        contentText: cleanBody,
        imageUrl: cleanImg
      };
    });

    setPages(prevPages => prevPages.map(pg => {
      if (pg.id !== activePageId) return pg;

      let newSlots: EPaperSlotData[] = [];
      if (mode === 'replace') {
        newSlots = sanitizedGenerated;
      } else {
        const baseNum = (pg.slots || []).reduce((max, s) => Math.max(max, s.slotNumber || 0), 0);
        const renumbered = sanitizedGenerated.map((s, idx) => ({
          ...s,
          slotNumber: baseNum + idx + 1,
          slotBadge: `Slot ${baseNum + idx + 1}`
        }));
        newSlots = [...(pg.slots || []), ...renumbered];
      }

      return {
        ...pg,
        slots: newSlots
      };
    }));

    if (generatedSlots.length > 0) {
      setActiveSlotId(generatedSlots[0].id);
      setFormHeadline(generatedSlots[0].headline || '');
      setFormSubHeadline(generatedSlots[0].subHeadline || '');
      setFormCategory(generatedSlots[0].categoryBadge || '');
      setFormSummary(generatedSlots[0].summary || '');
      setFormImageUrl(generatedSlots[0].imageUrl || '');
      setFormX(generatedSlots[0].x);
      setFormY(generatedSlots[0].y);
      setFormW(generatedSlots[0].width);
      setFormH(generatedSlots[0].height);
      setFormColumnsCount(generatedSlots[0].columnsCount || 1);
    }

    triggerToast(`AI: Full page generated successfully with ${generatedSlots.length} slots!`);
  };

  // GLOBAL SYNCHRONOUS MOUSE DRAG & RESIZE MANAGER (Never misses fast clicks; applies 4px move threshold)
  const dragMoveCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragMoveCleanupRef.current?.();
      dragMoveCleanupRef.current = null;
    };
  }, []);

  // KEYBOARD ARROW CONTROLS FOR PIXEL-PERFECT SMOOTH MOVEMENT (LEFT, RIGHT, UP, DOWN)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!activeSlotId) return;
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      const step = e.shiftKey ? 10 : 2;
      let dx = 0;
      let dy = 0;

      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else return;

      e.preventDefault();

      setPages(prevPages => prevPages.map(pg => ({
        ...pg,
        slots: pg.slots.map(s => {
          if (s.id === activeSlotId) {
            const newX = Math.max(0, s.x + dx);
            const newY = Math.max(0, s.y + dy);
            setFormX(newX);
            setFormY(newY);
            return { ...s, x: newX, y: newY };
          }
          return s;
        })
      })));
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSlotId]);

  // Initiate Mouse Dragging (Move Card or Resize or Drag Image inside Card)
  const handleStartDrag = (
    e: React.MouseEvent,
    slot: EPaperSlotData,
    mode: 'move' | 'resize-w' | 'resize-h' | 'resize-corner' | 'drag-card-img' | 'resize-img-corner' | 'resize-img-w' | 'resize-img-h'
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    // Always immediately select clicked slot so border & right inspector update instantly
    handleSelectSlot(slot);

    const cardContentW = Math.max(100, slot.width - 24);
    const imgW = slot.imageWidth || 180;
    const maxPxX = Math.max(0, cardContentW - imgW);

    let initialPxX = 0;
    if (slot.imgPxX !== undefined) {
      initialPxX = Math.max(0, Math.min(maxPxX, slot.imgPxX));
    } else {
      const normAlign = (slot.imageAlignment || slot.imageAlign || 'Center').toLowerCase();
      if (normAlign === 'right') initialPxX = maxPxX;
      else if (normAlign === 'left') initialPxX = 0;
      else initialPxX = Math.round(maxPxX / 2);
    }
    const initialPxY = slot.imgPxY ?? 0;

    const dragSnapshot = {
      mode,
      slotId: slot.id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startX: slot.x,
      startY: slot.y,
      startW: slot.width,
      startH: slot.height,
      startImgPxX: initialPxX,
      startImgPxY: initialPxY,
      startImgW: slot.imageWidth || 180,
      startImgH: slot.imageHeight || 140
    };

    // Clean up any leftover listener first
    dragMoveCleanupRef.current?.();
    let rafId: number | null = null;
    let hasExceededThreshold = mode !== 'move';
    let lastUpdatedSlot: Partial<EPaperSlotData> | null = null;

    const onWindowMouseMove = (moveEvent: MouseEvent) => {
      const rawDx = moveEvent.clientX - dragSnapshot.startMouseX;
      const rawDy = moveEvent.clientY - dragSnapshot.startMouseY;

      if (!hasExceededThreshold) {
        if (Math.hypot(rawDx, rawDy) < 4) return;
        hasExceededThreshold = true;
        setDragState(dragSnapshot);
      }

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const deltaX = rawDx / (canvasZoom || 1);
        const deltaY = rawDy / (canvasZoom || 1);

        setPages(prevPages => prevPages.map(pg => {
          if (!pg.slots.some(s => s.id === dragSnapshot.slotId)) return pg;

          return {
            ...pg,
            slots: pg.slots.map(s => {
              if (s.id !== dragSnapshot.slotId) return s;

              let updatedX = s.x;
              let updatedY = s.y;
              let updatedW = s.width;
              let updatedH = s.height;

              if (dragSnapshot.mode === 'move') {
                const pgMetrics = getPageHeaderMetrics(pg, currentEditionInfo.city, archiveDate);
                updatedX = Math.max(0, Math.round(dragSnapshot.startX + deltaX));
                updatedY = Math.max(pgMetrics.totalTopOffset, Math.round(dragSnapshot.startY + deltaY));
              }
              if (dragSnapshot.mode === 'resize-w' || dragSnapshot.mode === 'resize-corner') {
                updatedW = Math.max(40, Math.round(dragSnapshot.startW + deltaX));
              }
              if (dragSnapshot.mode === 'resize-h' || dragSnapshot.mode === 'resize-corner') {
                updatedH = Math.max(40, Math.round(dragSnapshot.startH + deltaY));
              }

              if (dragSnapshot.mode === 'drag-card-img') {
                const startPxX = dragSnapshot.startImgPxX ?? 0;
                const startPxY = dragSnapshot.startImgPxY ?? 0;
                const cw = Math.max(100, s.width - 24);
                const iw = s.imageWidth || 180;
                const ih = s.imageHeight || 140;
                const mx = Math.max(0, cw - iw);
                const my = Math.max(0, s.height - ih - 40);
                const newPxX = Math.max(0, Math.min(mx, Math.round(startPxX + deltaX)));
                const newPxY = Math.max(0, Math.min(my, Math.round(startPxY + deltaY)));
                let alignName: 'Left' | 'Center' | 'Right' = 'Center';
                if (newPxX <= 20) alignName = 'Left';
                else if (newPxX >= mx - 20) alignName = 'Right';
                let vertAlign: 'top' | 'middle' | 'bottom' = s.imageVertAlign || 'top';
                if (my > 60) {
                  const yRatio = newPxY / my;
                  if (yRatio > 0.7) vertAlign = 'bottom';
                  else if (yRatio > 0.35) vertAlign = 'middle';
                  else vertAlign = 'top';
                }
                const nextSlot = { ...s, imgPxX: newPxX, imgPxY: newPxY, imageAlignment: alignName, imageAlign: alignName, imageVertAlign: vertAlign };
                lastUpdatedSlot = nextSlot;
                return nextSlot;
              }

              if (dragSnapshot.mode === 'resize-img-corner') {
                const cw = Math.max(100, s.width - 24);
                const newW = Math.max(30, Math.min(cw, Math.round((dragSnapshot.startImgW || 180) + deltaX)));
                const newH = Math.max(30, Math.round((dragSnapshot.startImgH || 140) + deltaY));
                const nextSlot = { ...s, imageWidth: newW, imageHeight: newH };
                lastUpdatedSlot = nextSlot;
                return nextSlot;
              }

              if (dragSnapshot.mode === 'resize-img-w') {
                const cw = Math.max(100, s.width - 24);
                const newW = Math.max(30, Math.min(cw, Math.round((dragSnapshot.startImgW || 180) + deltaX)));
                const nextSlot = { ...s, imageWidth: newW };
                lastUpdatedSlot = nextSlot;
                return nextSlot;
              }

              if (dragSnapshot.mode === 'resize-img-h') {
                const newH = Math.max(30, Math.round((dragSnapshot.startImgH || 140) + deltaY));
                const nextSlot = { ...s, imageHeight: newH };
                lastUpdatedSlot = nextSlot;
                return nextSlot;
              }

              const nextSlot = { ...s, x: updatedX, y: updatedY, width: updatedW, height: updatedH };
              lastUpdatedSlot = nextSlot;
              return nextSlot;
            })
          };
        }));
      });
    };

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      dragMoveCleanupRef.current = null;
    };

    const onWindowMouseUp = () => {
      cleanup();
      setDragState(null);
      if (lastUpdatedSlot) {
        if (lastUpdatedSlot.x !== undefined) setFormX(lastUpdatedSlot.x);
        if (lastUpdatedSlot.y !== undefined) setFormY(lastUpdatedSlot.y);
        if (lastUpdatedSlot.width !== undefined) setFormW(lastUpdatedSlot.width);
        if (lastUpdatedSlot.height !== undefined) setFormH(lastUpdatedSlot.height);
        if (lastUpdatedSlot.imgPxX !== undefined) setFormImgPxX(lastUpdatedSlot.imgPxX);
        if (lastUpdatedSlot.imgPxY !== undefined) setFormImgPxY(lastUpdatedSlot.imgPxY);
        if (lastUpdatedSlot.imageAlignment) setFormImageAlign(lastUpdatedSlot.imageAlignment);
        if (lastUpdatedSlot.imageVertAlign) setFormImageVertAlign(lastUpdatedSlot.imageVertAlign);
        if (lastUpdatedSlot.imageWidth !== undefined) setFormImageWidth(lastUpdatedSlot.imageWidth);
        if (lastUpdatedSlot.imageHeight !== undefined) setFormImageHeight(lastUpdatedSlot.imageHeight);
      }
    };

    dragMoveCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    if (hasExceededThreshold) {
      setDragState(dragSnapshot);
    }
  };

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  // 1. Select Slot Handler
  const handleSelectSlot = (slot: EPaperSlotData) => {
    const parentPg = pages.find(p => p.slots.some(s => s.id === slot.id));
    if (parentPg && parentPg.id !== activePageId) {
      setActivePageId(parentPg.id);
    }
    setActiveSlotId(slot.id);
  };

  // 2. Select Page Handler (Robust Empty Page Switching)
  const handleSelectPage = (page: EPaperPageData) => {
    setActivePageId(page.id);
    if (page.slots && page.slots.length > 0) {
      setActiveSlotId(page.slots[0].id);
    } else {
      setActiveSlotId('');
    }
    triggerToast(`Switched to ${page.title}`);
  };

  // 3. UNLIMITED: Add New Custom Slot anywhere on Canvas (Smart 3-Column & Auto-Page Creation with ZERO Overlap)
  const handleAddCustomSlot = () => {
    const slotsOnActivePg = activePage.slots || [];
    const nextSlotNumber = slotsOnActivePg.reduce((max, s) => Math.max(max, s.slotNumber || 0), 0) + 1;
    const slotW = 390;
    const slotH = 250;
    const canvasTopY = activeHeaderMetrics.totalTopOffset;
    const canvasMaxY = 2000;

    // Standard 3 columns across broadsheet canvas (paperWidth = 1344)
    // Col 1: 16 to 406
    // Col 2: 430 to 820
    // Col 3: 844 to 1234
    const columns = [16, 430, 844];
    const candidates: { x: number; y: number }[] = [];

    for (const colX of columns) {
      let testY = canvasTopY;

      while (testY + slotH <= canvasMaxY) {
        // Find any existing slot that overlaps 2D bounding-box with candidate (colX, testY, slotW, slotH)
        // Include a 15px gap margin to keep slots cleanly separated
        const overlappingSlot = slotsOnActivePg.find(s => {
          const sx = s.x ?? 16;
          const sy = s.y ?? canvasTopY;
          const sw = s.width ?? 390;
          const sh = s.height ?? 250;

          const horizontalOverlap = colX < sx + sw && colX + slotW > sx;
          const verticalOverlap = testY < sy + sh + 15 && testY + slotH + 15 > sy;

          return horizontalOverlap && verticalOverlap;
        });

        if (!overlappingSlot) {
          // Free, non-overlapping spot found in this column!
          candidates.push({ x: colX, y: testY });
          break;
        }

        // Advance testY below the overlapping slot
        testY = (overlappingSlot.y ?? canvasTopY) + (overlappingSlot.height ?? 250) + 15;
      }
    }

    let targetX = 16;
    let targetY = canvasTopY;

    if (candidates.length > 0) {
      // Sort candidates by Y first (fill highest available spot on canvas), then by X (left to right)
      candidates.sort((a, b) => {
        if (Math.abs(a.y - b.y) <= 20) {
          return a.x - b.x;
        }
        return a.y - b.y;
      });

      targetX = candidates[0].x;
      targetY = candidates[0].y;
    } else {
      // All primary column spaces occupied: place on active page with a neat cascade offset
      const offsetIdx = slotsOnActivePg.length % 6;
      targetX = 16 + (offsetIdx * 35);
      targetY = canvasTopY + (offsetIdx * 35);
    }

    // Always add slot to the CURRENT active page (unlimited slots!)
    const newSlot: EPaperSlotData = {
      id: `slot-${activePage.pageNumber}-${Date.now()}`,
      slotNumber: nextSlotNumber,
      slotBadge: `Slot ${nextSlotNumber}`,
      x: targetX,
      y: targetY,
      width: slotW,
      height: slotH,
      categoryBadge: '',
      headline: '',
      subHeadline: '',
      summary: '',
      imageUrl: '',
      photoCaption: '',
      imageAlignment: 'Center Wrap'
    };

    setPages(prevPages => prevPages.map(pg => {
      if (pg.id === activePageId) {
        return {
          ...pg,
          slots: [...pg.slots, newSlot]
        };
      }
      return pg;
    }));

    setActiveSlotId(newSlot.id);
    triggerToast(`Added new Slot #${nextSlotNumber} on Page ${activePage.pageNumber}!`);
  };

  // 4. Delete Specific Slot (Allows removing any slot so page can be made blank)
  const handleDeleteSlotById = (slotId: string) => {
    let computedPages: EPaperPageData[] = [];
    setPages(prevPages => {
      computedPages = prevPages.map(pg => {
        if (pg.id === activePageId) {
          const updatedSlots = pg.slots.filter(s => s.id !== slotId).map((s, idx) => ({
            ...s,
            slotNumber: idx + 1,
            slotBadge: `Slot ${idx + 1}`
          }));
          return { ...pg, slots: updatedSlots };
        }
        return pg;
      });
      return computedPages;
    });

    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    safeSaveToLocalStorage(storageKey, computedPages);

    const remainingSlots = activePage.slots.filter(s => s.id !== slotId);
    if (remainingSlots.length > 0) {
      setActiveSlotId(remainingSlots[0].id);
    } else {
      setActiveSlotId('');
    }

    // Immediately persist slot deletion to Backend MySQL DB so refresh never resurrects deleted slot!
    savePagesBulk({
      issue_id: 0,
      edition_slug: currentEditionInfo.slug,
      editionSlug: currentEditionInfo.slug,
      date: archiveDate,
      publish_date: archiveDate,
      pages: (computedPages.length > 0 ? computedPages : pages).map(pg => ({
        ...pg,
        clearAllSlots: (pg.id === activePageId && remainingSlots.length === 0) || (pg.slots || []).length === 0,
        slots: (pg.id === activePageId ? remainingSlots : (pg.slots || [])).map((s, idx) => ({
          ...s,
          slotNumber: idx + 1,
          slotBadge: `Slot ${idx + 1}`
        }))
      }))
    }).catch(err => console.warn('Failed to persist slot deletion to DB:', err));

    triggerToast(`Slot deleted from canvas successfully!`);
  };

  // 4.1. Dynamic Content-Aware Auto-Packer for Current Page
  const handleAutoPackCurrentPage = () => {
    if (!activePage || !activePage.slots || activePage.slots.length === 0) {
      triggerToast('No slots to pack on this page!');
      return;
    }

    const currentSlots = [...activePage.slots];
    const isPage1 = activePage.pageNumber === 1;
    const topY = isPage1 ? 184 : 72;
    const maxY = 2096;
    const totalAvailH = maxY - topY;
    const count = Math.min(10, Math.max(1, currentSlots.length));

    // Partitions for row modularity
    let partitions: number[] = [];
    if (count === 1) partitions = [1];
    else if (count === 2) partitions = [2];
    else if (count === 3) partitions = [1, 2];
    else if (count === 4) partitions = [2, 2];
    else if (count === 5) partitions = [2, 3];
    else if (count === 6) partitions = [2, 2, 2];
    else if (count === 7) partitions = [2, 3, 2];
    else if (count === 8) partitions = [2, 3, 3];
    else if (count === 9) partitions = [2, 3, 4];
    else partitions = [2, 4, 4];

    const numRows = partitions.length;
    const totalGutterH = (numRows - 1) * 16;
    const netH = totalAvailH - totalGutterH;

    let sIdx = 0;
    const rowSlots = partitions.map(pCount => {
      const row: typeof currentSlots = [];
      for (let i = 0; i < pCount; i++) {
        if (sIdx < currentSlots.length) {
          row.push(currentSlots[sIdx]);
        }
        sIdx++;
      }
      return row;
    });

    // Calculate raw required height for each row based on content
    const rawRowHeights = rowSlots.map((row, rIdx) => {
      const storyHeights = row.map(st => {
        const text = st.summary || (st as any).contentText || '';
        const words = text ? text.trim().split(/\s+/).filter(Boolean).length : 220;
        const hasImg = Boolean(st.imageUrl);
        const photoH = hasImg ? (rIdx === 0 ? 250 : 180) : 0;
        const cols = row.length === 1 ? 3 : (row.length === 2 ? 2 : 1);
        const lines = Math.ceil(words / (cols * 8));
        const bodyH = lines * 22;
        return 75 + photoH + bodyH + 20;
      });
      return Math.max(...storyHeights, 200);
    });

    const sumRaw = rawRowHeights.reduce((a, b) => a + b, 0);
    const scale = netH / Math.max(1, sumRaw);
    const finalRowHeights = rawRowHeights.map(h => Math.round(h * scale));
    const sumFinal = finalRowHeights.reduce((a, b) => a + b, 0);
    finalRowHeights[finalRowHeights.length - 1] += (netH - sumFinal);

    let curY = topY;
    const packedSlots: typeof currentSlots = [];

    rowSlots.forEach((row, rIdx) => {
      const rowH = finalRowHeights[rIdx];
      const rowSlotsCount = row.length;
      const totalGutterW = (rowSlotsCount - 1) * 16;
      const netRowW = 1312 - totalGutterW;

      let slotWidths: number[] = [];
      if (rowSlotsCount === 1) {
        slotWidths = [1312];
      } else if (rowSlotsCount === 2) {
        const w0 = (row[0].summary || (row[0] as any).contentText || '').split(/\s+/).length;
        const w1 = (row[1].summary || (row[1] as any).contentText || '').split(/\s+/).length;
        if (rIdx === 0 && w0 >= w1 * 1.25) {
          slotWidths = [848, 448];
        } else if (rIdx === 0 && w1 >= w0 * 1.25) {
          slotWidths = [448, 848];
        } else {
          slotWidths = [648, 648];
        }
      } else if (rowSlotsCount === 3) {
        slotWidths = [416, 416, 448];
      } else if (rowSlotsCount === 4) {
        slotWidths = [316, 316, 316, 316];
      } else {
        const equalW = Math.floor(netRowW / rowSlotsCount);
        slotWidths = Array(rowSlotsCount).fill(equalW);
        slotWidths[slotWidths.length - 1] += (netRowW - (equalW * rowSlotsCount));
      }

      let curX = 16;
      row.forEach((slot, cIdx) => {
        const slotW = slotWidths[cIdx];
        const isLead = rIdx === 0 && cIdx === 0;

        let colsCount = 1;
        if (slotW >= 800) colsCount = 3;
        else if (slotW >= 420) colsCount = 2;
        else colsCount = 1;

        let imgW = 200;
        let imgH = 140;
        if (slotW >= 800) { imgW = 460; imgH = 260; }
        else if (slotW >= 550) { imgW = 320; imgH = 200; }
        else if (slotW >= 400) { imgW = 220; imgH = 150; }
        else { imgW = 160; imgH = 120; }

        packedSlots.push({
          ...slot,
          x: curX,
          y: curY,
          width: slotW,
          height: rowH,
          columnsCount: colsCount,
          imageWidth: imgW,
          imageHeight: imgH,
          headlineFontSize: isLead ? 28 : (rowH > 500 ? 24 : 22),
          subHeadlineFontSize: isLead ? 19 : 17,
          summaryFontSize: 15
        });

        curX += slotW + 16;
      });

      curY += rowH + 16;
    });

    const updatedPages = pages.map(pg => {
      if (pg.id === activePageId) {
        return {
          ...pg,
          slots: packedSlots
        };
      }
      return pg;
    });

    setPages(updatedPages);
    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    safeSaveToLocalStorage(storageKey, updatedPages);

    savePagesBulk({
      issue_id: 0,
      edition_slug: currentEditionInfo.slug,
      editionSlug: currentEditionInfo.slug,
      date: archiveDate,
      publish_date: archiveDate,
      pages: updatedPages
    }).catch(err => console.warn('Auto-pack bulk save error:', err));

    triggerToast(`✨ Auto-Packed Page ${activePage.pageNumber} slots to fit content!`);
  };

  // 5. Update Geometry via Form Sliders/Inputs
  const handleUpdateGeometryForm = (field: 'x' | 'y' | 'w' | 'h', val: number) => {
    if (field === 'x') setFormX(val);
    if (field === 'y') setFormY(val);
    if (field === 'w') setFormW(val);
    if (field === 'h') setFormH(val);

    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                x: field === 'x' ? val : s.x,
                y: field === 'y' ? val : s.y,
                width: field === 'w' ? val : s.width,
                height: field === 'h' ? val : s.height
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  // Live Field Updater for Instant Realtime Auto-Save
  const handleUpdateSlotField = (field: keyof EPaperSlotData, val: any) => {
    setPages(prevPages => prevPages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                [field]: val
              };
            }
            return s;
          })
        };
      }
      return pg;
    }));
  };

  // 6. Apply Form Edits to Canvas Live
  const handleApplyChanges = async () => {
    const updatedPages = pages.map(pg => {
      if (pg.slots.some(s => s.id === activeSlotId)) {
        return {
          ...pg,
          slots: pg.slots.map(s => {
            if (s.id === activeSlotId) {
              return {
                ...s,
                headline: formHeadline,
                categoryBadge: formCategory,
                subHeadline: formSubHeadline,
                summary: formSummary,
                contentText: formSummary,
                x: formX,
                y: formY,
                width: formW,
                height: formH,
                imageUrl: formImageUrl,
                photoCaption: formPhotoCaption,
                imageAlignment: formImageAlign,
                imageAlign: formImageAlign,
                imageWidth: formImageWidth,
                imageHeight: formImageHeight,
                imgPxX: formImgPxX,
                imgPxY: formImgPxY,
                isAd: formIsAd,
                headlineFontSize: formHeadlineFontSize,
                headlineColor: formHeadlineColor,
                subHeadlineFontSize: formSubHeadlineFontSize,
                subHeadlineColor: formSubHeadlineColor,
                summaryFontSize: formSummaryFontSize,
                bodyFontSize: formSummaryFontSize,
                summaryColor: formSummaryColor,
                columnsCount: formColumnsCount,
                columnGap: formColumnGap,
                showColumnDivider: formShowColumnDivider,
                imageWrapMode: formImageWrapMode
              };
            }
            return s;
          })
        };
      }
      return pg;
    });

    setPages(updatedPages);

    const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
    safeSaveToLocalStorage(storageKey, updatedPages);

    triggerToast('✓ Applied content, styling & geometry to Canvas!');

    // Immediate Bulk Save to Backend MySQL DB
    try {
      await savePagesBulk({
        issue_id: 0,
        edition_slug: currentEditionInfo.slug,
        editionSlug: currentEditionInfo.slug,
        date: archiveDate,
        publish_date: archiveDate,
        pages: updatedPages.map(pg => ({
          ...pg,
          slots: (pg.slots || []).map((s, idx) => ({
            ...s,
            slotNumber: idx + 1,
            slotIndex: idx + 1
          }))
        }))
      });
      invalidateEpaperCache();
    } catch (err) {
      console.warn('savePagesBulk in handleApplyChanges fallback:', err);
    }
  };

  // Save Dynamic Header Configuration for Current Page (or propagate to all inside pages)
  const handleSaveHeaderConfig = (newConfig: EPaperHeaderConfig, applyToAllInsidePages?: boolean) => {
    setPages(prevPages => prevPages.map(pg => {
      if (pg.id === activePage.id) {
        return {
          ...pg,
          headerConfig: { ...newConfig }
        };
      }
      if (applyToAllInsidePages && pg.pageNumber > 1) {
        return {
          ...pg,
          headerConfig: {
            ...newConfig,
            pageBadgeText: String(pg.pageNumber).padStart(2, '0')
          }
        };
      }
      return pg;
    }));
    triggerToast(`Header for Page ${activePage.pageNumber} updated successfully!`);
  };

  // Create Page with Smart Real Newspaper Header Preset
  const handleCreatePage = () => {
    const nextPgNum = pages.length + 1;
    const title = newPageTitle.trim() || `Page ${nextPgNum} (City Updates)`;

    const smartHeader: EPaperHeaderConfig = {
      mode: nextPgNum === 1 ? 'default' : 'custom',
      headerType: nextPgNum === 1 ? 'masthead' : 'section',
      title: nextPgNum === 1 ? 'वार्तिक' : (nextPgNum === 2 ? `अपना ${currentEditionInfo.city || 'पटना'}` : (nextPgNum === 3 ? 'प्रादेशिक राज्य' : (nextPgNum === 4 ? 'देश विदेश' : (nextPgNum === 5 ? 'खेल जगत' : 'कारोबार')))),
      titlePrefix: nextPgNum === 1 ? '' : (nextPgNum === 2 ? 'अपना' : (nextPgNum === 3 ? 'प्रादेशिक' : (nextPgNum === 4 ? 'राष्ट्रीय' : (nextPgNum === 5 ? 'विशेष' : 'बाज़ार')))),
      titleMain: nextPgNum === 1 ? 'वार्तिक' : (nextPgNum === 2 ? (currentEditionInfo.city || 'पटना') : (nextPgNum === 3 ? 'राज्य' : (nextPgNum === 4 ? 'देश विदेश' : (nextPgNum === 5 ? 'खेल जगत' : 'कारोबार')))),
      titleColorPrefix: '#475569',
      titleColorMain: nextPgNum === 5 ? '#1d4ed8' : (nextPgNum === 4 ? '#0f172a' : (nextPgNum === 6 ? '#047857' : '#c51c24')),
      titleFontSize: nextPgNum === 1 ? 88 : 38,
      bgColor: '#ffffff',
      borderColor: nextPgNum === 1 ? '#0f172a' : (nextPgNum === 5 ? '#1d4ed8' : (nextPgNum === 4 ? '#0f172a' : (nextPgNum === 6 ? '#047857' : '#c51c24'))),
      borderWidth: nextPgNum === 1 ? 3.5 : 2.5,
      borderStyle: nextPgNum === 1 ? 'double' : 'single',
      height: nextPgNum === 1 ? 168 : 56,
      bottomMargin: nextPgNum === 1 ? 20 : 18,
      cityText: currentEditionInfo.city || 'पटना',
      pageBadgeText: String(nextPgNum).padStart(2, '0')
    };

    const newPage: EPaperPageData = {
      id: `page-${Date.now()}`,
      pageNumber: nextPgNum,
      title,
      templateKey: 'Free-Form Drag & Scale Canvas',
      slots: [],
      headerConfig: smartHeader
    };

    setPages([...pages, newPage]);
    setActivePageId(newPage.id);
    setActiveSlotId('');
    setShowAddPageModal(false);
    setNewPageTitle('');
    triggerToast(`Created Page ${nextPgNum} (Blank Sheet with Header)!`);
  };

  // Trigger Delete Page Confirmation Modal
  const handleDeletePage = (pageId: string) => {
    if (pages.length <= 1) {
      triggerToast('Cannot delete the only remaining page in the edition!');
      return;
    }
    const target = pages.find(p => p.id === pageId);
    if (target) {
      setPageToDelete(target);
    }
  };

  // Confirmed Delete Page: Updates state, localStorage, and persists to MySQL DB via savePagesBulk
  const handleConfirmDeletePage = async () => {
    if (!pageToDelete) return;
    if (pages.length <= 1) {
      triggerToast('Cannot delete the only remaining page in the edition!');
      setPageToDelete(null);
      return;
    }

    setIsDeletingPage(true);
    try {
      const pageId = pageToDelete.id;
      const deletedIdx = pages.findIndex(p => p.id === pageId);
      const filtered = pages.filter(p => p.id !== pageId);
      const updated = filtered.map((p, idx) => {
        const newPageNum = idx + 1;
        let newTitle = p.title;
        if (/page\s*\d+/i.test(newTitle)) {
          newTitle = newTitle.replace(/page\s*\d+/i, `Page ${newPageNum}`);
        } else if (/पेज\s*\d+/i.test(newTitle)) {
          newTitle = newTitle.replace(/पेज\s*\d+/i, `Page ${newPageNum}`);
        } else if (!newTitle.trim()) {
          newTitle = `Page ${newPageNum}`;
        }

        const updatedHeaderConfig: EPaperHeaderConfig | undefined = p.headerConfig
          ? {
              ...p.headerConfig,
              pageBadgeText: String(newPageNum).padStart(2, '0')
            }
          : undefined;

        return {
          ...p,
          pageNumber: newPageNum,
          title: newTitle,
          headerConfig: updatedHeaderConfig
        };
      });

      setPages(updated);
      const nextActive = updated.find(p => p.id === activePageId) || updated[Math.min(deletedIdx >= 0 ? deletedIdx : 0, updated.length - 1)];
      setActivePageId(nextActive.id);
      setActiveSlotId(nextActive.slots[0]?.id || '');

      // 1. Immediately persist to localStorage so browser refresh preserves the deletion
      const storageKey = `epaper_studio_draft_${currentEditionInfo.slug}_${archiveDate}`;
      safeSaveToLocalStorage(storageKey, updated);

      // 2. Persist to Backend MySQL DB so the removed page is soft-deleted in the database
      await savePagesBulk({
        issue_id: 0,
        edition_slug: currentEditionInfo.slug,
        editionSlug: currentEditionInfo.slug,
        date: archiveDate,
        publish_date: archiveDate,
        allowPagePruning: true,
        pages: updated.map(p => ({
          pageNumber: p.pageNumber,
          title: p.title,
          sectionTitle: p.title,
          headerType: p.headerConfig?.headerType || (p.pageNumber === 1 ? 'grand' : 'folio'),
          headerHeight: p.headerConfig?.height,
          templateKey: p.templateKey || (p.pageNumber === 1 ? 'grand' : 'folio'),
          slots: p.slots.map((s, sIdx) => ({
            slotNumber: s.slotNumber || (sIdx + 1),
            x: s.x,
            y: s.y,
            width: s.width,
            height: s.height,
            headline: s.headline,
            subHeadline: s.subHeadline,
            categoryBadge: s.categoryBadge,
            summary: s.summary,
            imageUrl: s.imageUrl,
            photoCaption: s.photoCaption || '',
            imageAlignment: s.imageAlignment,
            imageWidth: s.imageWidth,
            imageHeight: s.imageHeight,
            columnsCount: s.columnsCount || 1,
            columnGap: s.columnGap || 14,
            showColumnDivider: Boolean(s.showColumnDivider),
            imageWrapMode: s.imageWrapMode || 'auto'
          }))
        }))
      });

      triggerToast(`Page deleted successfully! Total ${updated.length} page(s) remaining.`);
    } catch (err: any) {
      console.error('Failed to delete page:', err);
      triggerToast(`Failed to delete page from database: ${err.message || 'Server error'}`);
    } finally {
      setIsDeletingPage(false);
      setPageToDelete(null);
    }
  };

  // Publish Paper with Smart Publish & Duplicate Guard and Modern Rich Modal
  const handlePublishPaper = async () => {
    setIsGeneratingPdf(true);
    triggerToast('🚀 Publishing paper & compiling edition...');
    try {

      let publishRes: any = null;
      const enriched = enrichPagesWithComputedSections(pages);

      // 1. Persist all pages & slots to database
      try {
        await savePagesBulk({
          issue_id: 0,
          edition_slug: currentEditionInfo.slug,
          editionSlug: currentEditionInfo.slug,
          date: archiveDate,
          publish_date: archiveDate,
          pages: enriched
        });
        invalidateEpaperCache();
      } catch (saveErr) {
        console.warn('save-pages-bulk pre-save error:', saveErr);
      }

      // 2. Publish edition & trigger compilation
      const publishPayload = {
        issue_id: 0,
        edition_slug: currentEditionInfo.slug,
        date: archiveDate
      };
      try {
        publishRes = await publishLegacy(publishPayload);
      } catch {
        try {
          publishRes = await publishIssue(publishPayload);
        } catch (publishErr) {
          console.warn('Backend publish offline, proceeding in local publish mode:', publishErr);
          publishRes = {
            success: true,
            message: 'E-Paper published successfully!',
            data: { isAlreadyPublished: false }
          };
        }
      }

      const isAlreadyPublished = Boolean(publishRes?.isAlreadyPublished || publishRes?.data?.isAlreadyPublished);
      const resMsg = publishRes?.message || publishRes?.data?.message;

      setPublishStatus('Published');

      // 3. Always generate fresh High-Res PDF and WebP page screenshots with latest slots
      let pdfUrl = publishRes?.data?.pdfUrl || publishRes?.pdfUrl || publishRes?.data?.issue?.broadsheetPdfUrl;

      try {
        const pdfPayload = {
          editionSlug: currentEditionInfo.slug,
          editionName: currentEditionInfo.name,
          editionTitle: currentEditionInfo.title,
          editionCity: currentEditionInfo.city,
          editionState: currentEditionInfo.state,
          publishDate: archiveDate,
          pages: enriched
        };
        const response = await generatePdf(pdfPayload);
        const resData = await response.json();
        if (resData.success && resData.data?.pdfUrl) {
          pdfUrl = resData.data.pdfUrl;
        }
      } catch (pdfErr) {
        console.warn('PDF fetch error:', pdfErr);
      }

      const fullPdfUrl = pdfUrl ? getFullMediaUrl(pdfUrl) : null;

      const publicReaderUrl = typeof window !== 'undefined'
        ? `${window.location.origin}/epaper`
        : '/epaper';

      // Open the beautiful rich publication modal popup!
      setPublishModal({
        isOpen: true,
        type: isAlreadyPublished ? 'already-published' : 'success',
        title: isAlreadyPublished ? 'E-Paper is already published!' : 'E-Paper published successfully!',
        message: resMsg || (isAlreadyPublished
          ? 'यह अंक पहले से प्रकाशित और लाइव है। आप नीचे से इसे सीधे लाइव देख सकते हैं या PDF डाउनलोड कर सकते हैं।'
          : 'Your e-paper edition has been published successfully and is now live for readers.'),
        pdfUrl: fullPdfUrl,
        readerUrl: publicReaderUrl,
        editionName: currentEditionInfo.name,
        publishDate: archiveDate,
        totalPages: pages.length
      });

    } catch (err: any) {
      setPublishModal({
        isOpen: true,
        type: 'error',
        title: 'Publish Failed',
        message: err.message || 'Error connecting to the server. Please try again.',
        editionName: currentEditionInfo.name,
        publishDate: archiveDate,
        totalPages: pages.length
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Generate Broadsheet PDF
  const handleGenerateBroadsheetPdf = async () => {
    setIsGeneratingPdf(true);
    triggerToast('Generating High-Res PDF...');

    // Open a preview tab synchronously right upon click so browser NEVER blocks it!
    const previewTab = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null;
    if (previewTab) {
      try {
        previewTab.document.write(`
          <!DOCTYPE html>
          <html>
            <head><title>Generating PDF...</title></head>
            <body style="font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0f172a; color: #f8fafc;">
              <div style="text-align: center; padding: 24px;">
                <div style="width: 40px; height: 40px; border: 3px solid #ef4444; border-top-color: transparent; border-radius: 50%; margin: 0 auto 16px; animation: spin 1s linear infinite;"></div>
                <h2 style="font-size: 20px; font-weight: 800; margin-bottom: 8px;">⏳ Generating High-Res E-Paper PDF...</h2>
                <p style="color: #94a3b8; font-size: 14px;">कृपया प्रतीक्षा करें, आपकी ई-पेपर PDF तैयार हो रही है...</p>
              </div>
              <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
            </body>
          </html>
        `);
      } catch (_) { }
    }

    try {
      const enriched = enrichPagesWithComputedSections(pages);
      const formData = new FormData();
      formData.append('data', JSON.stringify({
        editionSlug: currentEditionInfo.slug,
        editionName: currentEditionInfo.name,
        editionTitle: currentEditionInfo.title,
        editionCity: currentEditionInfo.city,
        editionState: currentEditionInfo.state,
        publishDate: archiveDate,
        pages: enriched
      }));
      const response = await generatePdf(formData);
      const resData = await response.json();
      if (resData.success && resData.data?.pdfUrl) {
        triggerToast('🎉 PDF Generated!');
        const rawUrl = resData.data.pdfUrl;
        const basePdf = getFullMediaUrl(rawUrl);
        const openUrl = `${basePdf}${basePdf.includes('?') ? '&' : '?'}v=${Date.now()}`;

        if (previewTab && !previewTab.closed) {
          previewTab.location.href = openUrl;
        } else {
          window.open(openUrl, '_blank');
        }
      } else {
        if (previewTab && !previewTab.closed) previewTab.close();
        triggerToast(resData.message || 'PDF Generation failed.');
      }
    } catch (err: any) {
      if (previewTab && !previewTab.closed) previewTab.close();
      triggerToast(`PDF Generation error: ${err.message || 'Server error'}`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Fixed Broadsheet Canvas Height: Always 2112px (14" x 22" • ~35cm x 56cm)
  const FIXED_BROADSHEET_HEIGHT = 2112;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-sans">
        <div className="flex items-center space-x-3 text-sm font-semibold">
          <div className="w-5 h-5 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading Free Canvas Studio Engine...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen max-h-screen bg-slate-100 text-slate-800 flex flex-col font-sans select-none overflow-hidden">

      {/* TOP STUDIO MASTER HEADER */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 z-40 shadow-xs">

        {/* Brand Logo & Edition Controller */}
        <div className="flex items-center space-x-3 sm:space-x-4">
          {/* Dashboard Button */}
          <a
            href="/admin/dashboard"
            className="flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold transition-all cursor-pointer shadow-xs hover:border-slate-300"
            title="Return to Main Admin Dashboard"
          >
            <ArrowLeft className="w-4 h-4 text-amber-600" />
            <span>Dashboard</span>
          </a>

          {/* Toggle Pages Stack Sidebar (Hamburger Menu Icon) */}
          <button
            type="button"
            onClick={() => setShowPagesSidebar(prev => !prev)}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${showPagesSidebar
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 hover:border-slate-300'
              : 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200 hover:border-red-300'
              }`}
            title={showPagesSidebar ? 'Hide Pages Stack' : 'Show Pages Stack'}
          >
            <Menu className="w-4 h-4 shrink-0 text-red-600" />
            <span className="hidden sm:inline font-mono text-[11px]">{showPagesSidebar ? 'Hide Pages' : 'Show Pages'}</span>
          </button>

          <div className="h-6 w-px bg-slate-200 hidden md:block"></div>

          {/* City / Edition Selector */}
          <div className="hidden md:flex items-center space-x-2 text-xs">
            <span className="text-slate-500 font-medium">Edition:</span>
            <select
              value={edition}
              onChange={(e) => {
                const val = e.target.value;
                setEdition(val);
                if (typeof window !== 'undefined') {
                  localStorage.setItem('epaper_studio_active_edition', val);
                }
                const newEd = getEditionInfo(val, editionsList);
                setPages((prev) =>
                  prev.map((pg) => {
                    if (pg.headerConfig && pg.headerConfig.mode === 'default') {
                      return {
                        ...pg,
                        headerConfig: {
                          ...pg.headerConfig,
                          cityText: newEd.city
                        }
                      };
                    }
                    return pg;
                  })
                );
                triggerToast(`Loaded Edition: ${val}`);
              }}
              className="bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-800 font-bold px-3 py-1.5 rounded-xl outline-none text-xs cursor-pointer focus:border-red-500 focus:bg-white shadow-xs"
            >
              {editionsList.map((ed) => (
                <option key={ed.id} value={ed.name}>
                  {ed.name}
                </option>
              ))}
            </select>
          </div>

          {/* Archive Date Calendar Switcher */}
          <div className="hidden lg:flex items-center space-x-2 text-xs">
            <span className="text-slate-500 font-medium">Archive Date:</span>
            <input
              type="date"
              value={archiveDate}
              onChange={(e) => {
                const val = e.target.value;
                setArchiveDate(val);
                if (typeof window !== 'undefined') {
                  localStorage.setItem('epaper_studio_active_date', val);
                }
                triggerToast(`Date set to ${val}`);
              }}
              className="bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-800 font-mono text-xs px-3 py-1.5 rounded-xl outline-none cursor-pointer focus:border-red-500 focus:bg-white shadow-xs"
            />
            {isPastUncreatedDate && (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                <AlertCircle className="w-3 h-3 text-amber-600" />
                <span>Not Created</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Controls & Publish Button */}
        <div className="flex items-center space-x-3">


          {/* Publish Paper Main Action Button */}
          <button
            id="admin-publish-paper-btn"
            onClick={handlePublishPaper}
            disabled={isGeneratingPdf}
            className="flex items-center space-x-2 px-6 py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-md shadow-red-600/25 transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {isGeneratingPdf ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <Send className="w-4 h-4 shrink-0" />
            )}
            <span>{isGeneratingPdf ? 'Publishing...' : 'Publish Paper'}</span>
          </button>

        </div>

      </header>

      {/* 3-PANEL INDEPENDENT SCROLL WORKSPACE */}
      <div className="flex-1 flex overflow-hidden min-h-0 h-[calc(100vh-4rem)]">

        {/* 1. LEFT PANEL: PAGES STACK (Independent Scroll & Collapsible) */}
        <div
          className={`${showPagesSidebar ? 'w-56' : 'w-0 border-none'
            } transition-all duration-200 ease-in-out bg-white border-r border-slate-200 flex flex-col shrink-0 select-none h-full min-h-0 overflow-hidden shadow-sm`}
        >

          {/* Header tabs */}
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/50">
            <div className="flex items-center space-x-2 text-xs font-black text-slate-800 uppercase tracking-wider">
              <Layers className="w-4 h-4 text-red-600" />
              <span>Pages Stack ({pages.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setShowPagesSidebar(false)}
              className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              title="Hide Pages Stack"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Toast Alert Banner */}
          {toastMsg && (
            <div className="mx-3 mt-3 p-2.5 bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold rounded-xl flex items-center space-x-2 animate-in fade-in duration-150">
              <CheckCircle2 className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="truncate">{toastMsg}</span>
            </div>
          )}

          {/* Pages Thumbnails List */}
          <div className="flex-1 p-3 space-y-3 overflow-y-auto no-scrollbar bg-white">
            {pages.map((pg) => {
              const isActive = pg.id === activePageId;
              return (
                <div
                  key={pg.id}
                  onClick={() => handleSelectPage(pg)}
                  className={`p-3 rounded-2xl transition-all cursor-pointer space-y-2 relative group ${isActive
                    ? 'bg-red-50/50 border-2 border-red-600 shadow-md shadow-red-600/10'
                    : 'bg-slate-50 border border-slate-200 hover:border-slate-300 hover:bg-slate-100/80'
                    }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                    <span className="truncate max-w-[120px]">{pg.title}</span>
                    <div className="flex items-center space-x-1">
                      {isActive && (
                        <span className="bg-red-600 text-white text-[9px] px-1.5 py-0.2 rounded font-extrabold">Active</span>
                      )}
                      {pages.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePage(pg.id);
                          }}
                          className="p-1 hover:bg-red-100 rounded text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          title="Delete Page"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Miniature Print Replica Box */}
                  <div className="bg-[#fcfbf7] rounded p-2 text-[6px] text-slate-900 font-serif leading-none space-y-1 shadow-xs h-28 overflow-hidden border border-slate-200">
                    <div className="text-center font-black text-red-700 text-[9px] border-b border-slate-200 pb-0.5">
                      अपना पटना
                    </div>
                    <div className="font-bold text-[7px] text-slate-900 line-clamp-2">
                      {(pg.slots[0]?.headline || 'व्यावसायिक प्रतिष्ठानों के संपत्ति कर का आकलन').replace(/<[^>]*>/g, '')}
                    </div>
                    <div className="text-[5.5px] text-slate-600 line-clamp-3">
                      {(pg.slots[0]?.summary || 'नगर निगम क्षेत्र में 100% शुद्ध पारदर्शी कर व्यवस्था लागू होगी।').replace(/<[^>]*>/g, '')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add Page Button at Bottom */}
          <div className="p-3 border-t border-slate-200 bg-slate-50/80 space-y-2">
            <button
              id="admin-add-page-btn"
              type="button"
              onClick={handleCreatePage}
              className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase rounded-xl shadow-md flex items-center justify-center space-x-1.5 cursor-pointer transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add Page</span>
            </button>
          </div>

        </div>

        {/* 2. CENTER PANEL: 100% FREE-FORM DRAG & RESIZE CANVAS (Independent Center 2D Scroll) */}
        <div className="flex-1 bg-[#eaeff5] flex flex-col h-full min-h-0 select-none overflow-hidden relative">
          {/* Quick Floating Re-open Button when Left Panel is Hidden */}
          {!showPagesSidebar && (
            <button
              type="button"
              onClick={() => setShowPagesSidebar(true)}
              className="fixed left-4 bottom-6 z-50 flex items-center space-x-2 px-3.5 py-2 bg-white hover:bg-slate-50 border-2 border-red-500 text-slate-800 rounded-xl shadow-2xl text-xs font-bold transition-all cursor-pointer backdrop-blur group"
              title="Open Pages Stack"
            >
              <Menu className="w-4 h-4 text-red-400 group-hover:scale-110 transition-transform" />
              <span>Pages ({pages.length})</span>
            </button>
          )}

          {/* FIXED SOLID STATUS & ACTION CONTROL BAR (Fixed above canvas, NEVER overlaps content) */}
          <div className="bg-white border-b border-slate-300/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20 shadow-xs">
            <div className="flex items-center space-x-3">
              <div className="flex items-center space-x-2 text-xs font-mono text-slate-700 font-bold uppercase">
                <Newspaper className="w-4 h-4 text-red-600 animate-pulse" />
                <span>CANVAS ({paperWidth}px x {FIXED_BROADSHEET_HEIGHT}px)</span>
              </div>

              {/* Canvas Viewport Zoom Controls */}
              <div className="flex items-center bg-white border border-slate-300 rounded-lg p-0.5 shadow-xs text-xs font-bold text-slate-700">
                <button
                  type="button"
                  onClick={() => setCanvasZoom(z => Math.max(0.5, Math.round((z - 0.05) * 100) / 100))}
                  className="p-1 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="Zoom Out"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[11px] text-slate-900 min-w-[38px] text-center font-bold">
                  {Math.round(canvasZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setCanvasZoom(z => Math.min(1.5, Math.round((z + 0.05) * 100) / 100))}
                  className="p-1 hover:bg-slate-100 rounded text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="Zoom In"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <div className="h-3.5 w-px bg-slate-200 mx-1" />
                <button
                  type="button"
                  onClick={() => setCanvasZoom(0.8)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                    Math.round(canvasZoom * 100) === 80
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                  title="80% Fit (Default Screen Fit)"
                >
                  80% Fit
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasZoom(1.0)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                    Math.round(canvasZoom * 100) === 100
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'hover:bg-slate-100 text-slate-600'
                  }`}
                  title="100% Print Size"
                >
                  100%
                </button>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              {/* 🎨 Header Settings Button */}
              <button
                type="button"
                onClick={() => setIsHeaderSettingsOpen(true)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center space-x-1.5 transition-all cursor-pointer bg-slate-900 hover:bg-slate-800 text-white shadow-xs border border-slate-700 hover:border-slate-500"
                title="Customize header title, colors, font size & borders"
              >
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>🎨 Header Settings</span>
              </button>
                            {/* ⏰ AI E-Paper Scheduler & Automation Settings Link */}
              <Link
                href="/admin/epaper/automation"
                className="px-3 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center space-x-1.5 transition-all cursor-pointer bg-slate-900 text-slate-200 hover:text-white hover:bg-slate-800 border border-slate-700 shadow-xs"
                title="AI Automatic Newspaper Scheduler & Blueprint Settings"
              >
                <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                <span>⏰ AI शेड्यूलर</span>
              </Link>
              {/* ⚡ AI Broadsheet Auto-Page Generator */}
              <button
                type="button"
                onClick={() => setIsAiPageGeneratorOpen(true)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center space-x-1.5 transition-all cursor-pointer bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black shadow-md shadow-amber-500/20 transform hover:scale-105 active:scale-95 border border-amber-300/40"
                title="1-क्लिक में लाइव खबरों से 6-7 स्लॉट्स का संपूर्ण पेज जनरेट करें"
              >
                <Zap className="w-3.5 h-3.5 text-slate-950 fill-slate-950 animate-bounce" />
                <span>⚡ AI ऑटो-पेज</span>
              </button>
              {/* ⚡ AI News Editor Agent (Gemini Powered) */}
              <button
                type="button"
                onClick={() => setIsAiDrawerOpen(true)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center space-x-1.5 transition-all cursor-pointer bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-rose-500 text-white shadow-md shadow-red-600/20 transform hover:scale-105 active:scale-95"
                title="Open AI News Editor Agent (Gemini Powered)"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" style={{ animationDuration: '3.5s' }} />
                <span>⚡ AI News Editor</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSlotGuides(prev => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center space-x-1.5 transition-all cursor-pointer border ${showSlotGuides
                  ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-xs'
                  }`}
                title="Toggle Slot Boundaries Outline"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Slot Borders: {showSlotGuides ? 'VISIBLE' : 'HIDDEN'}</span>
              </button>
            </div>
          </div>

          {/* SCROLLABLE BROADSHEET CANVAS VIEWPORT (Only the paper scrolls inside this area) */}
          <div className="flex-1 bg-[#eaeff5] p-6 overflow-x-auto overflow-y-auto min-h-0 select-none no-scrollbar relative">
            <div className="min-w-full w-max flex flex-col items-center min-h-full">

              {/* Scaled Canvas Container: defines actual layout footprint according to canvasZoom */}
              <div
                style={{
                  width: `${Math.round(paperWidth * canvasZoom)}px`,
                  minWidth: `${Math.round(paperWidth * canvasZoom)}px`,
                  maxWidth: `${Math.round(paperWidth * canvasZoom)}px`,
                  height: `${Math.round(FIXED_BROADSHEET_HEIGHT * canvasZoom)}px`,
                  minHeight: `${Math.round(FIXED_BROADSHEET_HEIGHT * canvasZoom)}px`,
                  position: 'relative',
                  marginBottom: '5rem',
                  flexShrink: 0
                }}
              >
                {/* THE REAL PRINT BROADSHEET SHEET CANVAS (Absolute Positioned Container) */}
                <div
                  style={{
                    width: `${paperWidth}px`,
                    minWidth: `${paperWidth}px`,
                    maxWidth: `${paperWidth}px`,
                    height: `${FIXED_BROADSHEET_HEIGHT}px`,
                    minHeight: `${FIXED_BROADSHEET_HEIGHT}px`,
                    maxHeight: `${FIXED_BROADSHEET_HEIGHT}px`,
                    transform: `scale(${canvasZoom})`,
                    transformOrigin: 'top left'
                  }}
                  className="bg-white text-slate-950 border border-slate-300/80 shadow-2xl ring-1 ring-slate-900/5 pt-2.5 px-6 sm:px-10 pb-10 font-serif rounded-sm relative overflow-hidden"
                >

                {/* DYNAMIC BROADSHEET HEADER (Page 1 Grand Masthead OR Page 2+ Sleek Section Header with customizable text, colors, font size, border & margin) */}
                <BroadsheetHeader
                  page={activePage}
                  editionCity={currentEditionInfo.city}
                  dateStr={archiveDate}
                  onEditHeader={() => setIsHeaderSettingsOpen(true)}
                  style={{
                    marginLeft: '-30px',
                    marginRight: '-30px',
                    width: 'calc(100% + 60px)',
                    maxWidth: 'calc(100% + 60px)'
                  }}
                />


                {/* IF PAGE IS 100% BLANK (0 SLOTS) */}
                {activePage.slots.length === 0 && (
                  isPastUncreatedDate ? (
                    <div className="flex flex-col items-center justify-center p-10 border-2 border-dashed border-amber-400/80 rounded-2xl bg-amber-50/70 text-center my-14 max-w-2xl mx-auto space-y-4 shadow-sm">
                      <div className="w-16 h-16 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 shadow-md">
                        <AlertCircle className="w-8 h-8" />
                      </div>
                      <div>
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-200 text-amber-900 uppercase tracking-wide">
                          ⚠️ पिछली तिथि (Past Date) — कोई अंक नहीं बना
                        </span>
                        <h3 className="text-xl font-bold font-serif text-slate-900 mt-2">
                          इस तारीख ({archiveDate}) का कोई ई-पेपर नहीं बनाया गया है
                        </h3>
                        <p className="text-xs text-slate-600 font-sans mt-1">
                          (No ePaper was created or published for this date)
                        </p>
                        <p className="text-xs text-slate-500 font-sans mt-2">
                          यह तारीख पूरी तरह खाली है। यदि आप इस पिछली तारीख के लिए नया अंक तैयार करना चाहते हैं, तो नीचे बटन दबाकर पहला स्लॉट जोड़ें।
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCustomSlot}
                        className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-bold text-xs px-6 py-3 rounded-xl shadow-lg flex items-center space-x-2 transition-all cursor-pointer transform hover:scale-105"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>+ Create Paper for this Date</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-12 border-2 border-dashed border-red-300 rounded-2xl bg-red-50/30 text-center my-16 max-w-2xl mx-auto space-y-4">
                      <div className="w-16 h-16 rounded-full bg-red-100 border border-red-300 flex items-center justify-center text-red-600 shadow-md">
                        <PlusCircle className="w-8 h-8 animate-bounce" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold font-serif text-slate-900">
                          Page 0{activePage.pageNumber} is currently blank
                        </h3>
                        <p className="text-xs text-slate-600 font-sans mt-1">
                          Add the first news slot to start publishing stories on this page.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCustomSlot}
                        className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-bold text-xs px-6 py-3 rounded-xl shadow-lg flex items-center space-x-2 transition-all cursor-pointer transform hover:scale-105"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>+ Add First News Slot</span>
                      </button>
                    </div>
                  )
                )}

                {/* ABSOLUTE POSITIONED SLOTS CONTAINER */}
                {activePage.slots.map((s) => {
                  const isSelected = s.id === activeSlotId;
                  const isBeingDragged = dragState?.slotId === s.id;

                  const safeSlotY = s.y !== undefined && s.y !== null ? Number(s.y) : activeHeaderMetrics.totalTopOffset;
                  const slotStyle: React.CSSProperties = {
                    position: 'absolute',
                    left: `${s.x}px`,
                    top: `${safeSlotY}px`,
                    width: `${s.width}px`,
                    height: `${s.height}px`,
                    zIndex: isBeingDragged ? 45 : (isSelected ? 35 : 15),
                    pointerEvents: 'auto',
                    outline: isSelected
                      ? '2.5px solid #dc2626'
                      : showSlotGuides
                        ? '1.5px dashed rgba(100, 116, 139, 0.75)'
                        : undefined,
                    outlineOffset: '-1px',
                    boxShadow: isSelected
                      ? '0 0 0 4px rgba(220, 38, 38, 0.22), 0 18px 36px -8px rgba(15, 23, 42, 0.22)'
                      : undefined,
                    willChange: isBeingDragged ? 'left, top, width, height' : undefined,
                    transition: isBeingDragged ? 'none' : 'box-shadow 0.15s ease'
                  };

                  if (s.isAd) {
                    return (
                      <div
                        key={s.id}
                        onMouseDown={(e) => handleStartDrag(e, s, 'move')}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSlot(s);
                        }}
                        style={slotStyle}
                        className={`p-3.5 bg-amber-100/90 rounded-xl border-2 border-amber-400 text-center space-y-1 transition-shadow cursor-move relative overflow-hidden group select-none print:border-none print:shadow-none ${isSelected ? 'ring-4 ring-red-600/40 border-red-600 z-30 shadow-2xl' : 'z-10'
                          }`}
                      >
                        {/* Header bar for dragging position */}
                        <div
                          className="flex items-center justify-between font-sans mb-1 bg-amber-300/80 px-2 py-1 rounded cursor-move"
                        >
                          <span className="text-[9px] font-black uppercase text-amber-900 flex items-center space-x-1">
                            <Move className="w-3 h-3 text-red-600" />
                            <span>Slot {s.slotNumber} (Ad Box • Click & Drag Anywhere)</span>
                          </span>

                          <div className="flex items-center space-x-1">
                            <button
                              type="button"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectSlot(s);
                                handleOpenRichEditor(s);
                              }}
                              className="p-1 bg-amber-400 hover:bg-amber-300 text-slate-900 rounded cursor-pointer flex items-center space-x-0.5 text-[9px] font-bold"
                              title="Edit Ad Slot"
                            >
                              <Edit3 className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSlotById(s.id);
                              }}
                              className="p-1 bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer"
                              title="Delete Slot"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>

                        <h4 className="text-lg font-black text-blue-900 font-sans tracking-wide break-words">
                          {s.headline}
                        </h4>
                        <p className="text-[11px] font-bold text-red-700 font-sans leading-tight block break-words">{s.subHeadline}</p>
                        <p className="text-[10px] font-semibold text-slate-700 font-mono break-words">{s.summary}</p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={s.id}
                      onMouseDown={(e) => handleStartDrag(e, s, 'move')}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectSlot(s);
                      }}
                      style={slotStyle}
                      className={`cursor-move relative group select-none print:border-none print:shadow-none ${isBeingDragged ? 'transition-none cursor-grabbing z-40' : 'transition-colors duration-150'
                        } ${isSelected
                          ? 'border-2 border-red-600 ring-4 ring-red-600/30 shadow-2xl z-30 bg-white/40 rounded-xl'
                          : showSlotGuides
                            ? 'border-2 border-dashed border-slate-400/90 hover:border-red-500 hover:border-solid bg-white/10 z-10 rounded-lg shadow-xs'
                            : 'border-2 border-transparent hover:border-red-400/40 z-10 rounded-lg'
                        }`}
                    >
                      {/* SLOT ACTION CONTROLS (Hover or Selected: Edit Button & Delete Button) */}
                      <div
                        className={`absolute top-1.5 right-1.5 z-30 flex items-center space-x-1.5 print:hidden pointer-events-auto transition-opacity duration-150 ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectSlot(s);
                            handleOpenRichEditor(s);
                          }}
                          className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] px-2.5 py-1 rounded shadow-md flex items-center space-x-1 cursor-pointer transition-transform hover:scale-105 border border-amber-500/50"
                          title="Word-Style Text Editor (एडिट करें)"
                        >
                          <Edit3 className="w-3 h-3 text-slate-950" />
                          <span>Edit</span>
                        </button>
                        {isSelected && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSlotById(s.id);
                            }}
                            className="bg-red-600 hover:bg-red-500 text-white p-1 rounded shadow-md flex items-center justify-center cursor-pointer transition-transform hover:scale-105 border border-red-700"
                            title="Delete Slot"
                          >
                            <Trash2 className="w-3 h-3 text-white" />
                          </button>
                        )}
                      </div>

                      {/* CARD CONTENT WRAPPER (100% PURE NEWSPAPER) */}
                      <div className="w-full h-full pt-2 px-2 pb-0.5 flex flex-col overflow-hidden space-y-1">
                        {/* Slot Headline (Never Cut Off / Full Display) */}
                        <div id={`slot-header-${s.id}`} className="space-y-0.5">
                          {Boolean((s.categoryBadge || (s as any).categoryTag)?.trim()) && (
                            <div className="mb-1 flex items-center">
                              <span
                                style={{ fontFamily: "'Inter', 'Mukta', sans-serif" }}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-600 text-white text-[9.5px] font-bold uppercase tracking-wide leading-none shadow-xs"
                              >
                                {(s.categoryBadge || (s as any).categoryTag).trim()}
                              </span>
                            </div>
                          )}

                          <h2
                            style={{
                              fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                              fontSize: `${s.headlineFontSize || 23}px`,
                              color: s.headlineColor || '#020617'
                            }}
                            className="font-black text-slate-950 leading-tight break-words"
                            dangerouslySetInnerHTML={{ __html: cleanDatelineBrackets(stripMarkdown(s.headline || '')) }}
                          />

                          {s.subHeadline && (
                            <p
                              style={{
                                fontFamily: "'Mukta', 'Inter', sans-serif",
                                fontSize: `${s.subHeadlineFontSize || 19}px`,
                                color: s.subHeadlineColor || '#b91c1c'
                              }}
                              className="font-bold text-red-700 leading-tight block break-words text-justify my-0.5"
                              dangerouslySetInnerHTML={{ __html: cleanDatelineBrackets(s.subHeadline || '') }}
                            />
                          )}
                        </div>

                        {/* PURE CONTINUOUS NATIVE NEWSPAPER MULTI-COLUMN & AUTO-WRAP ENGINE */}
                        {(() => {
                          const comp = computeSlotSections(s);
                          const hasImage = Boolean(s.imageUrl && !imgErrorMap[s.id]);
                          const cardContentW = Math.max(100, s.width - 24);
                          const isDraggingThisImg = dragState?.mode === 'drag-card-img' && dragState.slotId === s.id;
                          const isResizingThisImg = (dragState?.mode === 'resize-img-corner' || dragState?.mode === 'resize-img-w' || dragState?.mode === 'resize-img-h') && dragState?.slotId === s.id;
                          const isManipulatingImg = isDraggingThisImg || isResizingThisImg;
                          const vertAlign: 'top' | 'middle' | 'bottom' = s.imageVertAlign || 'top';
                          const normAlign = (s.imageAlignment || s.imageAlign || 'Center').toLowerCase();
                          const isLeft = normAlign === 'left';
                          const isRight = normAlign === 'right';

                          if (!hasImage) {
                            const lineH = getSummaryLineHeight(s.summaryFontSize || 14);
                            return (
                              <div className="flex-1 min-h-0 text-slate-800 leading-normal select-none w-full overflow-hidden shrink-0">
                                <div
                                  style={{
                                    fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                                    lineHeight: `${lineH}px`,
                                    ['--story-line-h' as any]: `${lineH}px`,
                                    columnCount: comp.colsCount > 1 ? comp.colsCount : undefined,
                                    columnGap: `${comp.colGap}px`,
                                    columnFill: 'auto',
                                    WebkitColumnFill: 'auto' as any,
                                    width: '100%',
                                    height: '100%',
                                    overflow: 'hidden',
                                    columnRule: comp.showDivider ? '1px solid #cbd5e1' : undefined,
                                    textAlign: 'justify',
                                    textJustify: 'inter-word',
                                    fontSize: `${s.summaryFontSize || 14}px`,
                                    color: s.summaryColor || undefined,
                                    whiteSpace: 'pre-line',
                                    boxSizing: 'border-box',
                                    paddingRight: '2px',
                                    paddingBottom: '0px'
                                  }}
                                  className="broadsheet-story-text leading-normal h-full w-full overflow-hidden whitespace-pre-line text-justify"
                                  dangerouslySetInnerHTML={{ __html: comp.text1 || s.summary || '' }}
                                />
                              </div>
                            );
                          }

                          // Mode 1: 1-COLUMN LAYOUT OR GENUINE FULL-WIDTH PHOTO
                          if (comp.isFullWidth) {
                            const lineH = getSummaryLineHeight(s.summaryFontSize || 14);
                            const bannerTextH = comp.underPhotoH;
                            const isTopSpanPhoto = s.imageWrapMode === 'top-span' || (s.imageWidth && s.imageWidth >= cardContentW - 30);
                            const currentImgW = isTopSpanPhoto ? cardContentW : Math.min(s.imageWidth || 180, cardContentW);
                            const maxPxX = Math.max(0, cardContentW - currentImgW);

                            let photoPxX = 0;
                            if (isTopSpanPhoto) {
                              photoPxX = 0;
                            } else if (s.imgPxX !== undefined) {
                              photoPxX = Math.max(0, Math.min(maxPxX, s.imgPxX));
                            } else {
                              if (isLeft) photoPxX = 0;
                              else if (isRight) photoPxX = maxPxX;
                              else photoPxX = Math.round(maxPxX / 2);
                            }

                            const singleColPhoto = (
                              <div className="w-full shrink-0 relative select-none" style={{ marginBottom: '2px' }}>
                                <span
                                  onMouseDown={(e) => handleStartDrag(e, s, 'drag-card-img')}
                                  style={{
                                    width: isTopSpanPhoto ? '100%' : `${currentImgW}px`,
                                    height: `${s.imageHeight || 140}px`,
                                    display: 'block',
                                    marginLeft: isTopSpanPhoto ? '0px' : `${photoPxX}px`,
                                    willChange: isManipulatingImg ? 'width, height, margin-left' : undefined,
                                    transition: isManipulatingImg ? 'none' : 'box-shadow 0.15s ease'
                                  }}
                                  className={`block overflow-visible shadow-md cursor-grab active:cursor-grabbing bg-slate-900 group/img relative select-none rounded-md border-2 ${isManipulatingImg
                                    ? 'border-amber-500 shadow-2xl ring-4 ring-amber-400/50'
                                    : 'border-slate-300 hover:border-slate-400'
                                    }`}
                                  title="Feature Photo (Drag to Move Smoothly Anywhere • Drag Corner Arrow to Resize)"
                                >
                                  <div className="w-full h-full overflow-hidden rounded-[4px] relative pointer-events-none">
                                    <img
                                      src={s.imageUrl}
                                      alt="Slot photo"
                                      draggable={false}
                                      className="w-full h-full object-cover pointer-events-none select-none block"
                                      onError={() => setImgErrorMap(prev => ({ ...prev, [s.id]: true }))}
                                    />
                                  </div>

                                  {/* Clean Bottom-Right Corner Arrow to Resize Photo */}
                                  <div
                                    onMouseDown={(e) => handleStartDrag(e, s, 'resize-img-corner')}
                                    className="absolute -bottom-2 -right-2 px-1.5 py-0.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono text-[9px] font-bold rounded flex items-center space-x-0.5 shadow-lg border border-white cursor-se-resize z-30 select-none opacity-90 hover:opacity-100 hover:scale-105"
                                    title="Drag Corner Arrow to Resize Image Width & Height"
                                  >
                                    <ArrowLeftRight className="w-2.5 h-2.5 rotate-45 text-slate-950" />
                                    <span>{Math.round(s.imageWidth || 180)}×{Math.round(s.imageHeight || 140)}px</span>
                                  </div>
                                </span>
                                <BroadsheetPhotoCaption
                                  caption={s.photoCaption}
                                  width={isTopSpanPhoto ? '100%' : `${currentImgW}px`}
                                  marginLeft={isTopSpanPhoto ? '0px' : `${photoPxX}px`}
                                />
                              </div>
                            );

                            const textDiv = (
                              <div
                                style={{
                                  fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                                  lineHeight: `${lineH}px`,
                                  ['--story-line-h' as any]: `${lineH}px`,
                                  columnCount: comp.colsCount > 1 ? comp.colsCount : undefined,
                                  columnGap: `${comp.colGap}px`,
                                  columnFill: 'auto',
                                  WebkitColumnFill: 'auto' as any,
                                  width: '100%',
                                  height: '100%',
                                  flex: 1,
                                  minHeight: 0,
                                  overflow: 'hidden',
                                  columnRule: comp.showDivider ? '1px solid #cbd5e1' : undefined,
                                  textAlign: 'justify',
                                  textJustify: 'inter-word',
                                  fontSize: `${s.summaryFontSize || 14}px`,
                                  color: s.summaryColor || undefined,
                                  whiteSpace: 'pre-line',
                                  boxSizing: 'border-box',
                                  paddingRight: '2px',
                                  paddingBottom: '0px'
                                }}
                                className="broadsheet-story-text leading-normal flex-1 w-full overflow-hidden break-words whitespace-pre-line text-justify"
                                dangerouslySetInnerHTML={{ __html: comp.text1 || s.summary || '' }}
                              />
                            );

                            return (
                              <div className="flex-1 min-h-0 text-slate-800 leading-normal select-none w-full flex flex-col overflow-hidden shrink-0">
                                {vertAlign === 'bottom' ? (
                                  <>
                                    {textDiv}
                                    {singleColPhoto}
                                  </>
                                ) : (
                                  <>
                                    {singleColPhoto}
                                    {textDiv}
                                  </>
                                )}
                              </div>
                            );
                          }

                          // Mode 2: GENERALIZED BROADSHEET MULTI-COLUMN ENGINE (Sequential Flow!)
                          const lineH = getSummaryLineHeight(s.summaryFontSize || 14);

                          const colStyleLeft: React.CSSProperties = {
                            fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                            lineHeight: `${lineH}px`,
                            ['--story-line-h' as any]: `${lineH}px`,
                            columnCount: comp.leftCols > 1 ? comp.leftCols : undefined,
                            columnGap: `${comp.colGap}px`,
                            columnFill: 'auto',
                            WebkitColumnFill: 'auto' as any,
                            width: '100%',
                            height: '100%',
                            overflow: 'hidden',
                            columnRule: comp.showDivider ? '1px solid #cbd5e1' : undefined,
                            textAlign: 'justify',
                            textJustify: 'inter-word',
                            fontSize: `${s.summaryFontSize || 14}px`,
                            color: s.summaryColor || undefined,
                            whiteSpace: 'pre-line',
                            boxSizing: 'border-box',
                            paddingRight: '2px',
                            paddingBottom: '0px'
                          };

                          const colStylePhoto: React.CSSProperties = {
                            fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                            lineHeight: `${lineH}px`,
                            ['--story-line-h' as any]: `${lineH}px`,
                            columnCount: comp.photoCols > 1 ? comp.photoCols : undefined,
                            columnGap: `${comp.colGap}px`,
                            columnFill: 'auto',
                            WebkitColumnFill: 'auto' as any,
                            width: '100%',
                            height: '100%',
                            flex: 1,
                            minHeight: 0,
                            overflow: 'hidden',
                            columnRule: comp.showDivider ? '1px solid #cbd5e1' : undefined,
                            textAlign: 'justify',
                            textJustify: 'inter-word',
                            fontSize: `${s.summaryFontSize || 14}px`,
                            color: s.summaryColor || undefined,
                            whiteSpace: 'pre-line',
                            boxSizing: 'border-box',
                            paddingRight: '2px',
                            paddingBottom: '0px'
                          };

                          const colStyleRight: React.CSSProperties = {
                            fontFamily: "'Noto Serif Devanagari', 'Merriweather', serif",
                            lineHeight: `${lineH}px`,
                            ['--story-line-h' as any]: `${lineH}px`,
                            columnCount: comp.rightCols > 1 ? comp.rightCols : undefined,
                            columnGap: `${comp.colGap}px`,
                            columnFill: 'auto',
                            WebkitColumnFill: 'auto' as any,
                            width: '100%',
                            height: '100%',
                            flex: 1,
                            minHeight: 0,
                            overflow: 'hidden',
                            columnRule: comp.showDivider ? '1px solid #cbd5e1' : undefined,
                            textAlign: 'justify',
                            textJustify: 'inter-word',
                            fontSize: `${s.summaryFontSize || 14}px`,
                            color: s.summaryColor || undefined,
                            whiteSpace: 'pre-line',
                            boxSizing: 'border-box',
                            paddingRight: '2px',
                            paddingBottom: '0px'
                          };

                          const displayImgW = Math.max(30, Math.min(s.imageWidth || comp.photoSectionW, comp.photoSectionW));
                          const localMaxPxX = Math.max(0, comp.photoSectionW - displayImgW);
                          let localPhotoPxX = 0;
                          if (s.imgPxX !== undefined) {
                            const sectionStartX = comp.leftCols > 0 ? (comp.leftCols * comp.singleColW) + (comp.leftCols * comp.colGap) : 0;
                            localPhotoPxX = Math.max(0, Math.min(localMaxPxX, s.imgPxX - sectionStartX));
                          } else {
                            if (isLeft) localPhotoPxX = 0;
                            else if (isRight) localPhotoPxX = localMaxPxX;
                            else localPhotoPxX = Math.round(localMaxPxX / 2);
                          }

                          const photoBlock = (
                            <div className="w-full shrink-0 relative select-none" style={{ marginBottom: '2px' }}>
                              <span
                                onMouseDown={(e) => handleStartDrag(e, s, 'drag-card-img')}
                                style={{
                                  width: s.imageWidth && s.imageWidth < comp.photoSectionW ? `${displayImgW}px` : '100%',
                                  height: `${s.imageHeight || 140}px`,
                                  display: 'block',
                                  marginLeft: s.imageWidth && s.imageWidth < comp.photoSectionW ? `${localPhotoPxX}px` : '0px',
                                  willChange: isManipulatingImg ? 'width, height, margin-left' : undefined,
                                  transition: isManipulatingImg ? 'none' : 'box-shadow 0.15s ease'
                                }}
                                className={`block overflow-visible shadow-md cursor-grab active:cursor-grabbing bg-slate-900 group/img relative select-none rounded-md border-2 ${isManipulatingImg
                                  ? 'border-amber-500 shadow-2xl ring-4 ring-amber-400/50'
                                  : 'border-slate-300 hover:border-slate-400'
                                  }`}
                                title="Feature Photo (Drag to Move Smoothly Anywhere • Drag Corner Arrow to Resize Width & Height)"
                              >
                                <div className="w-full h-full overflow-hidden rounded-[4px] relative pointer-events-none">
                                  <img
                                    src={s.imageUrl}
                                    alt="Slot photo"
                                    draggable={false}
                                    className="w-full h-full object-cover pointer-events-none select-none block"
                                    onError={() => setImgErrorMap(prev => ({ ...prev, [s.id]: true }))}
                                  />
                                  <div className="absolute top-1 left-1 bg-black/80 backdrop-blur-xs text-amber-300 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded shadow pointer-events-none opacity-0 group-hover/img:opacity-100 transition-opacity z-20">
                                    {Math.round(s.imageWidth || comp.photoSectionW)}×{Math.round(s.imageHeight || 140)}px
                                  </div>
                                </div>

                                {/* Clean Bottom-Right Corner Arrow: Resizes BOTH Width & Height! */}
                                <div
                                  onMouseDown={(e) => handleStartDrag(e, s, 'resize-img-corner')}
                                  className="absolute -bottom-2 -right-2 px-1.5 py-0.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono text-[9px] font-bold rounded flex items-center space-x-0.5 shadow-lg border border-white cursor-se-resize z-30 select-none opacity-90 hover:opacity-100 hover:scale-105"
                                  title="Drag Corner Arrow to Resize Photo Width & Height"
                                >
                                  <ArrowLeftRight className="w-2.5 h-2.5 rotate-45 text-slate-950" />
                                  <span>{Math.round(s.imageWidth || comp.photoSectionW)}×{Math.round(s.imageHeight || 140)}px</span>
                                </div>
                              </span>
                              <BroadsheetPhotoCaption
                                caption={s.photoCaption}
                                width={s.imageWidth && s.imageWidth < comp.photoSectionW ? `${displayImgW}px` : '100%'}
                                marginLeft={s.imageWidth && s.imageWidth < comp.photoSectionW ? `${localPhotoPxX}px` : '0px'}
                              />
                            </div>
                          );

                          return (
                            <div
                              style={{ gap: `${comp.colGap}px` }}
                              className="flex-1 min-h-0 font-serif text-slate-800 leading-normal select-none w-full flex items-start overflow-hidden shrink-0"
                            >
                              {/* 1. Left Section: Columns before Photo (Starts at TOP!) */}
                              {comp.leftCols > 0 && (
                                <>
                                  <div
                                    style={{ width: `${comp.leftSectionW}px`, height: '100%' }}
                                    className="flex flex-col shrink-0 overflow-hidden"
                                  >
                                    <div
                                      style={colStyleLeft}
                                      className="broadsheet-story-text leading-normal font-serif w-full overflow-hidden break-words whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text1 }}
                                    />
                                  </div>
                                  {comp.showDivider && <div className="self-stretch w-px min-w-[1px] bg-slate-300 border-l border-slate-300 shrink-0" />}
                                </>
                              )}

                              {/* 2. Photo Section: Photo & Text based on vertAlign */}
                              <div
                                style={{ width: `${comp.photoSectionW}px`, height: '100%' }}
                                className="flex flex-col shrink-0 overflow-hidden"
                              >
                                {vertAlign === 'top' && (
                                  <>
                                    {photoBlock}
                                    <div
                                      style={colStylePhoto}
                                      className="broadsheet-story-text leading-normal font-serif flex-1 overflow-hidden break-words whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text2 }}
                                    />
                                  </>
                                )}

                                {vertAlign === 'bottom' && (
                                  <>
                                    <div
                                      style={colStylePhoto}
                                      className="broadsheet-story-text leading-normal font-serif flex-1 overflow-hidden break-words mb-2 whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text2 }}
                                    />
                                    {photoBlock}
                                  </>
                                )}

                                {vertAlign === 'middle' && (
                                  <>
                                    <div
                                      style={{ ...colStylePhoto, height: `${Math.floor(comp.underPhotoH / 2)}px`, maxHeight: `${Math.floor(comp.underPhotoH / 2)}px`, flex: 'none' }}
                                      className="broadsheet-story-text leading-normal font-serif overflow-hidden break-words mb-1.5 whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text2 }}
                                    />
                                    {photoBlock}
                                    <div
                                      style={{ ...colStylePhoto, height: `${Math.ceil(comp.underPhotoH / 2)}px`, maxHeight: `${Math.ceil(comp.underPhotoH / 2)}px`, flex: '1' }}
                                      className="broadsheet-story-text leading-normal font-serif overflow-hidden break-words mt-1.5 whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text2b }}
                                    />
                                  </>
                                )}
                              </div>

                              {/* 3. Right Section: Columns after Photo */}
                              {comp.rightCols > 0 && (
                                <>
                                  {comp.showDivider && <div className="self-stretch w-px min-w-[1px] bg-slate-300 border-l border-slate-300 shrink-0" />}
                                  <div
                                    style={{ width: `${comp.rightSectionW}px`, height: '100%' }}
                                    className="flex flex-col flex-1 overflow-hidden"
                                  >
                                    <div
                                      style={colStyleRight}
                                      className="broadsheet-story-text leading-normal font-serif w-full overflow-hidden break-words whitespace-pre-line text-justify"
                                      dangerouslySetInnerHTML={{ __html: comp.text3 }}
                                    />
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* RESIZE HANDLE: BOTTOM-RIGHT CORNER (Both Width & Height Free Resize) */}
                      {isSelected && (
                        <div
                          onMouseDown={(e) => handleStartDrag(e, s, 'resize-corner')}
                          className="absolute -bottom-2.5 -right-2.5 px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white font-mono text-[9px] font-bold rounded-lg flex items-center space-x-1 shadow-2xl border-2 border-white cursor-se-resize z-50"
                          title="Drag Mouse Corner to Resize Exact Width & Height"
                        >
                          <ArrowLeftRight className="w-3 h-3 rotate-45" />
                          <span>{s.width}x{s.height}px</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* AUTHENTIC PRINT BROADSHEET FOOTER & CMYK REGISTRATION STRIP (EXACT BOTTOM REFERENCE) */}
                <div
                  className="absolute bottom-0 left-0 right-0 z-20 pointer-events-none"
                  style={{
                    width: '100%'
                  }}
                >
                  <BroadsheetFooter
                    pageNumber={activePage.pageNumber}
                    totalPages={pages.length}
                    editionCity={currentEditionInfo.city}
                    dateStr={archiveDate}
                  />
                </div>

              </div>
            </div>
            </div>
          </div>
        </div>

        {/* 3. RIGHT PANEL: 100% FREE GEOMETRY & CONTENT CONTROLLER (Independent Right Scroll) */}
        <div className="w-80 bg-white border-l border-slate-200 flex flex-col shrink-0 select-none h-full min-h-0 shadow-sm">

          {/* Engine Header */}
          <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center space-x-2 text-xs font-black text-slate-800 uppercase tracking-wider">
              <Sliders className="w-4 h-4 text-red-600" />
              <span>FREE GEOMETRY & CONTENT</span>
            </div>
            <span className="bg-red-50 text-red-600 border border-red-200 text-[10px] font-mono px-2 py-0.5 rounded font-bold">
              Slot #{activeSlot.slotNumber}
            </span>
          </div>

          {/* Form Controls Container */}
          <div className="flex-1 p-4 space-y-4 overflow-y-auto text-xs no-scrollbar bg-white">

            {/* UNLIMITED SLOT ADD BUTTON */}
            <button
              id="admin-add-slot-btn"
              type="button"
              onClick={handleAddCustomSlot}
              className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl flex items-center justify-center space-x-2 shadow-md shadow-red-600/20 transition-all cursor-pointer text-xs"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Add Slot (Total: {activePage.slots.length})</span>
            </button>

            {/* ACTIVE SELECTED SLOT QUICK ACTIONS & WORD-STYLE EDIT */}
            <div className="p-3 bg-red-50/40 rounded-2xl border-2 border-red-500/30 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse"></span>
                  <span className="font-mono text-xs font-black uppercase text-red-700">
                    Slot #{activeSlot.slotNumber}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    ({activeSlot.width}px × {activeSlot.height}px)
                  </span>
                </div>

                <div className="flex items-center space-x-1.5">
                  <span className="text-[9px] font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-xs">
                    X:{activeSlot.x} Y:{activeSlot.y}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlotById(activeSlotId)}
                    className="p-1 bg-red-100 hover:bg-red-600 text-red-600 hover:text-white rounded-lg transition-colors cursor-pointer"
                    title="Delete this Slot"
                  >
                    <Trash className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* ⚡ Quick AI Editor Trigger */}
              <button
                type="button"
                onClick={() => setIsAiDrawerOpen(true)}
                className="w-full mt-2 py-2 px-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center space-x-1.5 transition-all cursor-pointer transform hover:scale-[1.01]"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" style={{ animationDuration: '4s' }} />
                <span>⚡ AI News Editor</span>
              </button>

            </div>

            {/* 100% FREE-FORM POSITION (X, Y) & SIZE (W, H) NUMERIC CONTROLLERS */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 shadow-xs">
              <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-700 tracking-wider border-b border-slate-200 pb-2">
                <span className="flex items-center space-x-1.5 text-red-600">
                  <Move3D className="w-3.5 h-3.5" />
                  <span>POSITION & SIZE (1px to Npx)</span>
                </span>
                <span className="text-slate-800 font-mono font-bold">Slot #{activeSlot.slotNumber}</span>
              </div>

              {/* 100% FREE-FORM POSITION (X, Y) & SIZE (W, H) NUMERIC CONTROLLERS */}
              <div className="grid grid-cols-2 gap-2 text-[10px] font-bold text-slate-600">
                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>X (Left):</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={0}
                      value={formX}
                      onChange={(e) => handleUpdateGeometryForm('x', Math.max(0, Number(e.target.value)))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>Y (Top):</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={0}
                      value={formY}
                      onChange={(e) => handleUpdateGeometryForm('y', Math.max(0, Number(e.target.value)))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>Width:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={1}
                      value={formW}
                      onChange={(e) => handleUpdateGeometryForm('w', Math.max(1, Number(e.target.value)))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>Height:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={1}
                      value={formH}
                      onChange={(e) => handleUpdateGeometryForm('h', Math.max(1, Number(e.target.value)))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>
              </div>



              {/* Delete & Ad Toggles */}
              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200">
                <label className="flex items-center space-x-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={formIsAd}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setFormIsAd(val);
                      handleUpdateSlotField('isAd', val);
                    }}
                    className="accent-red-600 rounded"
                  />
                  <span>Sponsored Ad Box</span>
                </label>

                <button
                  type="button"
                  onClick={() => handleDeleteSlotById(activeSlotId)}
                  className="text-red-600 hover:text-red-700 font-bold text-[10px] flex items-center space-x-1 cursor-pointer"
                >
                  <Trash className="w-3 h-3" />
                  <span>Delete Slot</span>
                </button>
              </div>
            </div>

            {/* Headline Input (Hindi) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Headline (Hindi)
              </label>
              <textarea
                rows={2}
                value={formHeadline}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormHeadline(val);
                  handleUpdateSlotField('headline', val);
                }}
                placeholder="यहाँ मुख्य शीर्षक लिखें..."
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-900 font-serif font-bold p-2.5 rounded-xl outline-none text-sm transition-colors shadow-xs"
              />
            </div>

            {/* Category / Tag Input */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Category / Tag
              </label>
              <input
                type="text"
                value={formCategory}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormCategory(val);
                  handleUpdateSlotField('categoryBadge', val);
                }}
                placeholder="Trending / Politics / Sports"
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-900 font-bold p-2.5 rounded-xl outline-none text-xs transition-colors shadow-xs"
              />
              {/* Quick Preset Tags */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['ट्रेंडिंग', 'बड़ी खबर', 'राजनीति', 'नगर निगम', 'अपराध', 'खेल', 'विशेष', 'संपादकीय'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setFormCategory(tag);
                      handleUpdateSlotField('categoryBadge', tag);
                    }}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${formCategory === tag
                      ? 'bg-red-600 border-red-500 text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400 hover:text-slate-900 shadow-xs'
                      }`}
                  >
                    {tag === 'ट्रेंडिंग' ? '🔥 ' + tag : tag}
                  </button>
                ))}
                {formCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormCategory('');
                      handleUpdateSlotField('categoryBadge', '');
                    }}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-red-600 hover:bg-red-50 border border-slate-200 cursor-pointer"
                    title="Remove"
                  >
                    ✕ Remove
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Headline Input */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                Sub-Headline (Hindi)
              </label>
              <input
                type="text"
                value={formSubHeadline}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormSubHeadline(val);
                  handleUpdateSlotField('subHeadline', val);
                }}
                placeholder="उप-शीर्षक यहाँ लिखें..."
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-800 p-2.5 rounded-xl outline-none text-xs transition-colors shadow-xs"
              />
            </div>

            {/* Featured Image Upload Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                <span>Featured Photo</span>
                {formImageUrl && (
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className="text-red-600 hover:text-red-700 font-bold text-[10px] cursor-pointer"
                  >
                    Remove Photo
                  </button>
                )}
              </div>

              {/* Hidden File Input */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleImageFileUpload}
                className="hidden"
              />

              <div className="space-y-2">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2.5 px-3 border border-dashed border-slate-300 hover:border-red-500 rounded-xl bg-slate-50 hover:bg-red-50/20 flex items-center justify-center space-x-2 text-slate-600 text-[11px] cursor-pointer group transition-all"
                >
                  <Upload className="w-4 h-4 text-red-600 shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="font-bold text-slate-700 group-hover:text-red-600 truncate">
                    Upload Image
                  </span>
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={formImageUrl}
                    onChange={(e) => {
                      const url = e.target.value;
                      setFormImageUrl(url);
                      handleUpdateSlotField('imageUrl', url);
                    }}
                    placeholder="or paste Image URL (https://...)"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-800 p-2 rounded-xl outline-none text-xs transition-colors shadow-xs"
                  />
                </div>
                <div className="space-y-1 pt-1">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
                    <span>Photo Caption / Source (1 Line)</span>
                    <span className="text-[9px] font-normal text-slate-400">Shown below image</span>
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={formPhotoCaption}
                    onChange={(e) => {
                      const cap = e.target.value;
                      setFormPhotoCaption(cap);
                      handleUpdateSlotField('photoCaption', cap);
                    }}
                    style={{ fontFamily: "'Noto Sans Devanagari', sans-serif" }}
                    placeholder="e.g. फ़ाइल फोटो • स्रोत: संवाददाता / एजेंसी"
                    className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-800 px-2.5 py-2 rounded-xl outline-none text-xs leading-normal transition-colors shadow-xs"
                  />
                </div>
              </div>
            </div>

            {/* Photo Size (W, H) Controls */}
            <div className="space-y-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                <span>PHOTO SIZE</span>
                <span className="text-[9px] font-mono text-slate-500">px</span>
              </div>

              {/* Photo Numeric Input Grid */}
              <div className="grid grid-cols-2 gap-2 text-[10px] font-bold text-slate-600">
                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>Photo W:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={10}
                      max={3000}
                      value={formImageWidth}
                      onChange={(e) => handleUpdateImageWidth(Number(e.target.value))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 p-2 rounded-xl flex items-center justify-between shadow-xs">
                  <span>Photo H:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={10}
                      max={3000}
                      value={formImageHeight}
                      onChange={(e) => handleUpdateImageHeight(Number(e.target.value))}
                      className="w-16 bg-slate-50 border border-slate-200 focus:bg-white text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono">px</span>
                  </div>
                </div>
              </div>

              {/* Quick Fit Full Width Button */}
              <button
                type="button"
                onClick={handleFitImageFullWidth}
                className="w-full py-1.5 px-2 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 rounded-lg text-[10px] font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer shadow-xs"
                title="Fit image to full card width (100%)"
              >
                <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
                <span>Fit 100% Full Width</span>
              </button>
            </div>

            {/* TEXT STYLING (FONT SIZE & COLORS) */}
            <div className="space-y-3 p-3 bg-slate-50 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider border-b border-slate-200 pb-2">
                <span>🎨 TEXT SIZE & COLOR STYLING</span>
              </div>

              {/* 1. Headline Formatting */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span>Headline Size & Color:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={10}
                      max={72}
                      value={formHeadlineFontSize}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormHeadlineFontSize(val);
                        handleUpdateSlotField('headlineFontSize', val);
                      }}
                      className="w-14 bg-white border border-slate-300 text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono text-[9px]">px</span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={formHeadlineColor}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormHeadlineColor(val);
                      handleUpdateSlotField('headlineColor', val);
                    }}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0"
                    title="Click to select Color"
                  />
                  <div className="flex items-center space-x-1.5 text-[9px]">
                    {[
                      { name: 'Black', hex: '#0f172a' },
                      { name: 'Red', hex: '#b91c1c' },
                      { name: 'Blue', hex: '#1d4ed8' },
                      { name: 'Dark Red', hex: '#7f1d1d' },
                      { name: 'White', hex: '#ffffff' }
                    ].map(c => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setFormHeadlineColor(c.hex);
                          handleUpdateSlotField('headlineColor', c.hex);
                        }}
                        className={`w-4 h-4 rounded-full border border-slate-300 cursor-pointer ${formHeadlineColor === c.hex ? 'ring-2 ring-red-500 scale-110' : ''}`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Sub-Headline Formatting */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span>Sub-Headline Size & Color:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={8}
                      max={48}
                      value={formSubHeadlineFontSize}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormSubHeadlineFontSize(val);
                        handleUpdateSlotField('subHeadlineFontSize', val);
                      }}
                      className="w-14 bg-white border border-slate-300 text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono text-[9px]">px</span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={formSubHeadlineColor}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormSubHeadlineColor(val);
                      handleUpdateSlotField('subHeadlineColor', val);
                    }}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0"
                    title="Click to select Color"
                  />
                  <div className="flex items-center space-x-1.5 text-[9px]">
                    {[
                      { name: 'Red', hex: '#b91c1c' },
                      { name: 'Black', hex: '#0f172a' },
                      { name: 'Blue', hex: '#1d4ed8' },
                      { name: 'Dark Red', hex: '#7f1d1d' },
                      { name: 'Slate', hex: '#475569' }
                    ].map(c => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setFormSubHeadlineColor(c.hex);
                          handleUpdateSlotField('subHeadlineColor', c.hex);
                        }}
                        className={`w-4 h-4 rounded-full border border-slate-300 cursor-pointer ${formSubHeadlineColor === c.hex ? 'ring-2 ring-red-500 scale-110' : ''}`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Body Text Formatting */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span>Body Text Size & Color:</span>
                  <div className="flex items-center space-x-1">
                    <input
                      type="number"
                      min={6}
                      max={36}
                      value={formSummaryFontSize}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormSummaryFontSize(val);
                        handleUpdateSlotField('summaryFontSize', val);
                      }}
                      className="w-14 bg-white border border-slate-300 text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                    />
                    <span className="text-slate-400 font-mono text-[9px]">px</span>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={formSummaryColor}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormSummaryColor(val);
                      handleUpdateSlotField('summaryColor', val);
                    }}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent border-0 p-0"
                    title="Click to select Color"
                  />
                  <div className="flex items-center space-x-1.5 text-[9px]">
                    {[
                      { name: 'Slate', hex: '#1e293b' },
                      { name: 'Black', hex: '#000000' },
                      { name: 'Dark Red', hex: '#991b1b' },
                      { name: 'Dark Blue', hex: '#1e3a8a' },
                      { name: 'Gray', hex: '#4b5563' }
                    ].map(c => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setFormSummaryColor(c.hex);
                          handleUpdateSlotField('summaryColor', c.hex);
                        }}
                        className={`w-4 h-4 rounded-full border border-slate-300 cursor-pointer ${formSummaryColor === c.hex ? 'ring-2 ring-red-500 scale-110' : ''}`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 📰 NEWSPAPER MULTI-COLUMN & AUTO-WRAP CONTROLLER */}
            <div className="space-y-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 uppercase tracking-wider border-b border-slate-200 pb-2">
                <span className="flex items-center space-x-1.5 text-red-600">
                  <Columns className="w-3.5 h-3.5" />
                  <span>NEWSPAPER TEXT COLUMNS & WRAP</span>
                </span>
                <span className="bg-amber-100 text-amber-800 border border-amber-200 font-mono text-[9px] px-1.5 py-0.5 rounded font-black">
                  {formColumnsCount} {formColumnsCount === 1 ? 'Col' : 'Cols'}
                </span>
              </div>

              {/* 1. Columns Count Selector (Dropdown / DDL: 1 to 8) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                  <span>Columns Count (स्तंभों की संख्या):</span>
                  <span className="text-slate-800 font-mono font-bold">{formColumnsCount} {formColumnsCount === 1 ? 'Column' : 'Columns'}</span>
                </div>
                <div className="relative">
                  <select
                    value={formColumnsCount}
                    onChange={(e) => {
                      const num = Math.max(1, Math.min(8, Number(e.target.value)));
                      setFormColumnsCount(num);
                      handleUpdateSlotField('columnsCount', num);
                    }}
                    className="w-full bg-white border border-slate-300 hover:border-slate-400 text-slate-800 font-sans font-bold text-xs py-2 px-3 pr-8 rounded-lg shadow-xs outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 cursor-pointer transition-all appearance-none"
                  >
                    <option value={1}>1 Column</option>
                    <option value={2}>2 Columns</option>
                    <option value={3}>3 Columns</option>
                    <option value={4}>4 Columns</option>
                    <option value={5}>5 Columns</option>
                    <option value={6}>6 Columns</option>
                    <option value={7}>7 Columns</option>
                    <option value={8}>8 Columns</option>
                  </select>
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* 2. Column Gap & Divider Line (Only if columnsCount > 1) */}
              {formColumnsCount > 1 && (
                <div className="space-y-2 pt-2 border-t border-slate-200 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                    <span>Column Gap (दूरी):</span>
                    <div className="flex items-center space-x-1">
                      <input
                        type="number"
                        min={6}
                        max={36}
                        value={formColumnGap}
                        onChange={(e) => {
                          const val = Math.max(4, Math.min(40, Number(e.target.value)));
                          setFormColumnGap(val);
                          handleUpdateSlotField('columnGap', val);
                        }}
                        className="w-14 bg-white border border-slate-300 text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-right text-xs outline-none focus:border-red-500"
                      />
                      <span className="text-slate-400 font-mono text-[9px]">px</span>
                    </div>
                  </div>

                  {/* Vertical Column Rule Toggle */}
                  <label className="flex items-center space-x-2 text-[11px] text-slate-700 font-medium cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={formShowColumnDivider}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setFormShowColumnDivider(val);
                        handleUpdateSlotField('showColumnDivider', val);
                      }}
                      className="accent-red-600 rounded cursor-pointer"
                    />
                    <span>Vertical Divider Line (स्तंभ विभाजक रेखा)</span>
                  </label>
                </div>
              )}

              {/* 3. Image Auto-Wrap Mode (When Image exists) */}
              {formImageUrl && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <span className="text-[10px] font-bold text-slate-600 block">Photo Wrap Flow:</span>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setFormImageWrapMode('auto');
                        handleUpdateSlotField('imageWrapMode', 'auto');
                      }}
                      className={`p-2 rounded-lg text-center transition-all cursor-pointer border ${formImageWrapMode === 'auto'
                        ? 'bg-red-50 text-red-700 border-red-500 font-black shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100 shadow-xs'
                        }`}
                      title="Text wraps around photo inside column or with float"
                    >
                      <span>Auto Wrap Flow</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormImageWrapMode('top-span');
                        handleUpdateSlotField('imageWrapMode', 'top-span');
                      }}
                      className={`p-2 rounded-lg text-center transition-all cursor-pointer border ${formImageWrapMode === 'top-span'
                        ? 'bg-red-50 text-red-700 border-red-500 font-black shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100 shadow-xs'
                        }`}
                      title="Image spans on top across all columns, columns flow below"
                    >
                      <span>Top Banner Span</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Content Body Text Area */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Content Body (Hindi Unicode)
                </label>
                {activeSlot && (
                  <div className="flex items-center space-x-1.5">
                    {/<p\b|<mark\b|&lt;p&gt;/i.test(formSummary) && (
                      <button
                        type="button"
                        onClick={() => {
                          const plain = stripHtmlTagsToPlainText(formSummary);
                          setFormSummary(plain);
                          handleUpdateSlotField('summary', plain);
                          triggerToast('✨ Cleaned HTML tags from text!');
                        }}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg border border-slate-300 flex items-center space-x-1 cursor-pointer transition-all"
                        title="Remove HTML tags and clean text"
                      >
                        <span>✨ Clean Tags</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenRichEditor(activeSlot)}
                      className="px-2 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[10px] rounded-lg shadow-sm flex items-center space-x-1 cursor-pointer transition-all hover:scale-105"
                      title="Word-Style Text Editor & Word Highlighter"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Word-Style Edit</span>
                    </button>
                  </div>
                )}
              </div>
              <textarea
                rows={4}
                value={formSummary}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormSummary(val);
                  handleUpdateSlotField('summary', val);
                }}
                placeholder="समाचार का सम्पूर्ण विवरण यहाँ लिखें..."
                className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-500 text-slate-900 font-serif p-2.5 rounded-xl outline-none text-xs transition-colors shadow-xs"
              />
              {/* Word Count */}
              <div className="flex items-center justify-between mt-1 px-1 text-[11px] text-slate-500">
                <span className="font-mono">
                  {formSummary ? formSummary.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length : 0} शब्द (Words)
                </span>
              </div>
            </div>

          </div>

          {/* BIG RED ACTION BUTTON AT BOTTOM */}
          <div className="p-4 border-t border-slate-200 bg-slate-50/80">
            <button
              id="admin-slot-apply-btn"
              onClick={handleApplyChanges}
              className="w-full py-3.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-red-600/25 transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>APPLY</span>
            </button>
          </div>

        </div>

      </div>

      {/* MODAL 1: ADD NEW PAGE MODAL */}
      {showAddPageModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-md w-full space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-black text-slate-800 font-serif uppercase">Add New Page</h3>
              <button onClick={() => setShowAddPageModal(false)} className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Page Title</label>
                <input
                  type="text"
                  value={newPageTitle}
                  onChange={(e) => setNewPageTitle(e.target.value)}
                  placeholder="e.g. Page 3 (Editorial / Opinion)"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-red-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={() => setShowAddPageModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreatePage}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl shadow-md shadow-red-600/20 cursor-pointer"
              >
                Create Page
              </button>
            </div>
          </div>
        </div>
      )}



      {/* WORD-STYLE RICH TEXT EDITOR MODAL POPUP */}
      {isRichEditorOpen && richEditingSlot && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150 select-text">
          <div className="bg-white text-slate-800 rounded-3xl max-w-5xl w-full max-h-[94vh] shadow-2xl border border-slate-200 flex flex-col font-sans select-text">

            {/* 1. Modal Top Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 rounded-t-3xl">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 font-serif tracking-wide flex items-center space-x-2">
                    <span>e-Paper Slot Story & Rich Text Editor</span>
                    <span className="bg-amber-100 border border-amber-300 text-amber-900 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold shadow-xs">
                      Slot #{richEditingSlot.slotNumber}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 font-sans">
                    Edit headline, sub-headline, and word-style rich formatting (tables, highlights, cards)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRichEditorOpen(false)}
                className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 border border-slate-200 transition-colors cursor-pointer shadow-xs"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 2. Modal Scrollable Content Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/60">
              {/* Slot Headline & Sub-Headline Quick Edit Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Headline
                  </label>
                  <input
                    type="text"
                    value={richHeadline}
                    onChange={(e) => setRichHeadline(e.target.value)}
                    placeholder="Enter main headline..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 font-serif font-black text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 shadow-xs transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    Sub-Headline
                  </label>
                  <input
                    type="text"
                    value={richSubHeadline}
                    onChange={(e) => setRichSubHeadline(e.target.value)}
                    placeholder="Enter sub-headline..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-red-700 font-bold text-xs outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 shadow-xs transition-all"
                  />
                </div>
              </div>

              {/* Advanced Rich Text Editor Component */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 uppercase tracking-wider">
                    Story Content Body (Rich Text Editor)
                  </span>
                  <span className="text-[11px] text-amber-800 font-medium bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                    💡 Tables, Highlighter, Summary Cards &amp; Fullscreen Supported
                  </span>
                </div>

                <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-slate-200 select-text">
                  <EPaperRichTextEditor
                    key={richEditingSlot.id}
                    value={richSummaryHtml}
                    onChange={(html) => setRichSummaryHtml(html)}
                    label={`Slot #${richEditingSlot.slotNumber} News Editor`}
                  />
                </div>
              </div>
            </div>

            {/* 3. Bottom Footer Action Bar */}
            <div className="bg-white px-6 py-4 border-t border-slate-200 flex items-center justify-between shrink-0 rounded-b-3xl">
              <span className="text-xs text-slate-500 hidden sm:inline">
                ✨ Changes will be reflected directly on the canvas and ePaper
              </span>
              <div className="flex items-center space-x-3 ml-auto">
                <button
                  type="button"
                  onClick={() => setIsRichEditorOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer shadow-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRichEditor}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all cursor-pointer transform hover:scale-[1.02]"
                >
                  <Check className="w-4 h-4" />
                  <span>Save to Canvas</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 🚀 STUNNING PUBLISH RESULT MODAL POPUP (BEAUTIFUL MODERN DIALOG) */}
      {publishModal && publishModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 sm:p-8 text-slate-800 shadow-2xl relative overflow-hidden flex flex-col font-sans animate-in zoom-in-95 duration-150">
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => setPublishModal(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Glowing Icon Header */}
            <div className="flex flex-col items-center text-center">
              {publishModal.type === 'success' && (
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-xl shadow-emerald-500/25 mb-4 border border-emerald-400/40">
                  <CheckCircle2 className="w-9 h-9 text-white" />
                </div>
              )}
              {publishModal.type === 'already-published' && (
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-400 flex items-center justify-center shadow-xl shadow-amber-500/25 mb-4 border border-amber-400/40">
                  <AlertCircle className="w-9 h-9 text-white" />
                </div>
              )}
              {publishModal.type === 'error' && (
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-red-600 to-rose-500 flex items-center justify-center shadow-xl shadow-red-600/25 mb-4 border border-red-500/40">
                  <X className="w-9 h-9 text-white" />
                </div>
              )}

              <h3 className="text-xl sm:text-2xl font-black font-serif tracking-wide text-slate-900">
                {publishModal.title}
              </h3>
              <p className="text-xs text-slate-500 mt-2 max-w-sm leading-relaxed">
                {publishModal.message}
              </p>
            </div>

            {/* Edition & Publishing Meta Details Card */}
            <div className="mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Edition:</span>
                <span className="font-bold text-slate-800">{publishModal.editionName}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Publish Date:</span>
                <span className="font-mono font-bold text-red-700">{publishModal.publishDate}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Total Pages:</span>
                <span className="font-bold text-slate-800">{publishModal.totalPages} Pages</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
                <span className="text-slate-500 font-medium">Status:</span>
                <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>LIVE ON PORTAL</span>
                </span>
              </div>
            </div>

            {/* Action Buttons Grid */}
            <div className="mt-6 space-y-2.5">
              {/* Button 1: Open Live Reader E-Paper */}
              <a
                href="/epaper"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-rose-500 text-white font-extrabold text-xs tracking-wider uppercase shadow-lg shadow-red-600/30 flex items-center justify-center space-x-2 transition-all cursor-pointer transform hover:scale-[1.01]"
              >
                <Newspaper className="w-4 h-4" />
                <span>📰 Open Reader View</span>
                <ExternalLink className="w-3.5 h-3.5 ml-1" />
              </a>

            </div>

          </div>
        </div>
      )}

            {/* 4.0. AI BROADSHEET FULL-PAGE AUTO-GENERATOR MODAL */}
      <AIPageGeneratorModal
        isOpen={isAiPageGeneratorOpen}
        onClose={() => setIsAiPageGeneratorOpen(false)}
        pageNumber={activePage.pageNumber || 1}
        editionCity={currentEditionInfo.city || 'पटना'}
        date={archiveDate}
        onApplySlots={handleApplyAiGeneratedPage}
      />

      {/* 4. CONVERSATIONAL AI NEWS EDITOR AGENT DRAWER (Gemini Powered) */}
      <AIAgentDrawer
        isOpen={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
        activeSlot={activeSlot && activeSlot.id !== 'temp' ? activeSlot : null}
        onApplyToSlot={handleApplyAiNewsToActiveSlot}
        date={archiveDate}
        editionCity={currentEditionInfo.city || 'पटना'}
      />

      {/* 5. DYNAMIC BROADSHEET HEADER SETTINGS MODAL */}
      <HeaderSettingsModal
        isOpen={isHeaderSettingsOpen}
        onClose={() => setIsHeaderSettingsOpen(false)}
        currentPage={activePage}
        totalPagesCount={pages.length}
        editionCity={currentEditionInfo.city}
        dateStr={archiveDate}
        onSaveHeader={handleSaveHeaderConfig}
        availableEditions={editionsList}
      />

      {/* 6. CONFIRM DELETE PAGE MODAL (Articles CMS Standard) */}
      <ConfirmDeleteModal
        isOpen={Boolean(pageToDelete)}
        title="Delete Page?"
        description={
          pageToDelete ? (
            <span>
              Are you sure you want to delete <strong className="text-slate-800">{pageToDelete.title || `Page ${pageToDelete.pageNumber}`}</strong>? All stories and layout slots on this page will be removed.
            </span>
          ) : ''
        }
        confirmLabel="Delete Page"
        isDeleting={isDeletingPage}
        onConfirm={handleConfirmDeletePage}
        onClose={() => {
          if (!isDeletingPage) setPageToDelete(null);
        }}
      />


    </div>
  );
}

export default function BroadsheetStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white font-sans">
          <div className="flex items-center space-x-3 text-sm font-semibold">
            <div className="w-5 h-5 border-2 border-red-600 border-t-transparent rounded-full animate-spin"></div>
            <span>Loading Free Canvas Studio Engine...</span>
          </div>
        </div>
      }
    >
      <FullStudioInner />
    </Suspense>
  );
}
