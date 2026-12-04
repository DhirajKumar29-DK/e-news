'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3, PieChart, Table2, Layers, Plus, Trash2, X, Check, ChevronDown
} from 'lucide-react';
import { TypingLanguage } from '@/utils/hindiTransliterate';
import { TypingLanguageToggle } from '@/components/common/TypingLanguageToggle';
import { TranslatableInput, TranslatableTextarea } from '@/components/common/TranslatableField';
import {
  ArticleVisualConfig,
  ArticleVisualMode,
  ArticleVisualRow,
  VISUAL_COLOR_PRESETS,
  buildArticleVisualHtml,
  createDefaultVisualConfig
} from '@/utils/articleVisualBuilder';

interface InsertVisualModalProps {
  isOpen: boolean;
  initialConfig?: ArticleVisualConfig | null;
  isEditing?: boolean;
  typingLang: TypingLanguage;
  onTypingLangChange: (lang: TypingLanguage) => void;
  onClose: () => void;
  onConfirm: (html: string, config: ArticleVisualConfig) => void;
}

const MODE_OPTIONS: {
  id: ArticleVisualMode;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'pie', label: 'Pie Chart', desc: 'Color circle graph', icon: PieChart },
  { id: 'bar', label: 'Bar Chart', desc: 'Horizontal colored bars', icon: BarChart3 },
  { id: 'table', label: 'Table', desc: 'Structured data rows', icon: Table2 },
  { id: 'pie_table', label: 'Pie + Table', desc: 'Chart with data table', icon: Layers },
  { id: 'bar_table', label: 'Bar + Table', desc: 'Bars with data table', icon: Layers }
];

export const InsertVisualModal: React.FC<InsertVisualModalProps> = ({
  isOpen,
  initialConfig,
  isEditing = false,
  typingLang,
  onTypingLangChange,
  onClose,
  onConfirm
}) => {
  const [config, setConfig] = useState<ArticleVisualConfig>(createDefaultVisualConfig);
  const [errorMsg, setErrorMsg] = useState('');
  const [showColumnOptions, setShowColumnOptions] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (initialConfig) {
      setConfig(JSON.parse(JSON.stringify(initialConfig)));
      setShowColumnOptions(
        Boolean(initialConfig.valueColumnLabel?.trim()) ||
          (initialConfig.extraColumnLabels?.length ?? 0) > 0
      );
    } else {
      setConfig(createDefaultVisualConfig());
      setShowColumnOptions(false);
    }
  }, [isOpen, initialConfig]);

  const includesTable =
    config.mode === 'table' || config.mode === 'pie_table' || config.mode === 'bar_table';

  const previewHtml = useMemo(
    () => buildArticleVisualHtml(config, { includeEditorAttr: false }),
    [config]
  );

  if (!isOpen) return null;

  const updateRow = (idx: number, patch: Partial<ArticleVisualRow>) => {
    setConfig((prev) => {
      const nextRows = [...prev.rows];
      nextRows[idx] = { ...nextRows[idx], ...patch };
      return { ...prev, rows: nextRows };
    });
  };

  const updateExtraCell = (rowIdx: number, colIdx: number, val: string) => {
    setConfig((prev) => {
      const nextRows = [...prev.rows];
      const existing = [...(nextRows[rowIdx].extraCells || [])];
      existing[colIdx] = val;
      nextRows[rowIdx] = { ...nextRows[rowIdx], extraCells: existing };
      return { ...prev, rows: nextRows };
    });
  };

  const handleAddRow = () => {
    setConfig((prev) => {
      const color = VISUAL_COLOR_PRESETS[prev.rows.length % VISUAL_COLOR_PRESETS.length].hex;
      const newRow: ArticleVisualRow = {
        id: `row-${Date.now()}-${prev.rows.length}`,
        label: '',
        value: '',
        color,
        extraCells: prev.extraColumnLabels.map(() => '')
      };
      return { ...prev, rows: [...prev.rows, newRow] };
    });
  };

  const handleRemoveRow = (idx: number) => {
    if (config.rows.length <= 1) return;
    setConfig((prev) => ({
      ...prev,
      rows: prev.rows.filter((_, i) => i !== idx)
    }));
  };

  const handleAddExtraColumn = () => {
    if (config.extraColumnLabels.length >= 3) return;
    setConfig((prev) => ({
      ...prev,
      extraColumnLabels: [...prev.extraColumnLabels, `Column ${prev.extraColumnLabels.length + 3}`],
      rows: prev.rows.map((r) => ({
        ...r,
        extraCells: [...(r.extraCells || []), '']
      }))
    }));
  };

  const handleRemoveExtraColumn = (colIdx: number) => {
    setConfig((prev) => ({
      ...prev,
      extraColumnLabels: prev.extraColumnLabels.filter((_, i) => i !== colIdx),
      rows: prev.rows.map((r) => ({
        ...r,
        extraCells: (r.extraCells || []).filter((_, i) => i !== colIdx)
      }))
    }));
  };

  const handleUpdateExtraColHeader = (colIdx: number, name: string) => {
    setConfig((prev) => {
      const nextCols = [...prev.extraColumnLabels];
      nextCols[colIdx] = name;
      return { ...prev, extraColumnLabels: nextCols };
    });
  };

  const handleSubmit = () => {
    const hasValidRow = config.rows.some(
      (r) => r.label.trim().length > 0 && r.value.trim().length > 0
    );
    if (!hasValidRow) {
      setErrorMsg('Please enter at least one row with a Label and Value.');
      return;
    }

    const html = buildArticleVisualHtml(config, { includeEditorAttr: true });
    if (!html) {
      setErrorMsg('Could not generate chart/table. Check your row entries.');
      return;
    }
    onConfirm(html, config);
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-xs">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {isEditing ? 'Update Article Chart / Table' : 'Insert Chart or Data Table'}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Create a Pie Chart, Bar Chart, Table, or Combined Infographic anywhere in your story
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <TypingLanguageToggle
              compact
              value={typingLang}
              onChange={onTypingLangChange}
            />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT: Builder Controls */}
            <div className="lg:col-span-6 space-y-4">
              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {errorMsg}
                </div>
              )}

              {/* 1. Style Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600">
                  1. Select Visual Style
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = config.mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, mode: opt.id }))}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                          active
                            ? 'bg-red-600 text-white border-red-600 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-red-600'}`} />
                        <span className="text-[11px] font-extrabold leading-tight">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Title, Unit & Options */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6 space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Heading / Title (Optional)
                  </label>
                  <TranslatableInput
                    type="text"
                    typingLang={typingLang}
                    value={config.title}
                    onValueChange={(val) => setConfig((prev) => ({ ...prev, title: val }))}
                    placeholder="e.g. Election Result / Bill Votes / Budget"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Unit (Optional)
                  </label>
                  <TranslatableInput
                    type="text"
                    typingLang={typingLang}
                    value={config.unit}
                    onValueChange={(val) => setConfig((prev) => ({ ...prev, unit: val }))}
                    placeholder="e.g. Seats / Votes / Cr"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                  />
                </div>

                <div className="sm:col-span-3 flex items-end pb-1">
                  <label className="flex items-center space-x-2 px-3 py-2 w-full rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.showPercentage}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, showPercentage: e.target.checked }))
                      }
                      className="rounded text-red-600 focus:ring-red-500"
                    />
                    <span className="text-[11px] font-bold text-slate-700">Show % Share</span>
                  </label>
                </div>
              </div>

              {/* 3. Data Rows */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    2. Data Rows (Name, Number &amp; Color)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-black text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Row</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {config.rows.map((row, rIdx) => (
                    <div
                      key={row.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
                        {/* Label */}
                        <div className="flex-1 min-w-[140px]">
                          <label className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
                            Name / Category
                          </label>
                          <TranslatableInput
                            type="text"
                            typingLang={typingLang}
                            value={row.label}
                            onValueChange={(val) => updateRow(rIdx, { label: val })}
                            placeholder={`Row ${rIdx + 1} name (e.g. Party / Item)`}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-red-500"
                          />
                        </div>

                        {/* Numeric Count */}
                        <div className="w-28 sm:w-32 shrink-0">
                          <label className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">
                            Number (Count)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.value}
                            onChange={(e) => updateRow(rIdx, { value: e.target.value })}
                            placeholder="e.g. 125"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-red-500"
                          />
                        </div>

                        {/* Color Swatches + Native Color Picker */}
                        <div className="shrink-0">
                          <label className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                            Color
                          </label>
                          <div className="flex items-center space-x-1 pb-0.5">
                            {VISUAL_COLOR_PRESETS.slice(0, 5).map((swatch) => (
                              <button
                                key={swatch.hex}
                                type="button"
                                onClick={() => updateRow(rIdx, { color: swatch.hex })}
                                className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                                  row.color.toLowerCase() === swatch.hex.toLowerCase()
                                    ? 'border-slate-900 scale-110'
                                    : 'border-white shadow-xs hover:scale-105'
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                                title={swatch.name}
                              />
                            ))}
                            <input
                              type="color"
                              value={row.color}
                              onChange={(e) => updateRow(rIdx, { color: e.target.value })}
                              className="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-transparent"
                              title="Custom Color"
                            />
                          </div>
                        </div>

                        {/* Remove Row */}
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(rIdx)}
                          disabled={config.rows.length <= 1}
                          className="p-1.5 mb-0.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer shrink-0"
                          title="Remove Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Optional Extra Cells for Table */}
                      {includesTable && config.extraColumnLabels.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70">
                          {config.extraColumnLabels.map((colLabel, cIdx) => (
                            <TranslatableInput
                              key={cIdx}
                              type="text"
                              typingLang={typingLang}
                              value={row.extraCells?.[cIdx] || ''}
                              onValueChange={(val) => updateExtraCell(rIdx, cIdx, val)}
                              placeholder={`Enter ${colLabel || `Column ${cIdx + 3}`}`}
                              className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-700"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Collapsible Table Column Customization */}
              {includesTable && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowColumnOptions((prev) => !prev)}
                    className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-bold text-slate-600 hover:bg-slate-100/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center space-x-1.5">
                      <Table2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Customize Table Columns (Optional)</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        showColumnOptions ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showColumnOptions && (
                    <div className="p-3 pt-2 border-t border-slate-200/70 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-slate-500 font-medium">
                          Sirf Table ke upar dikhne wali heading badlein ya extra column jodein
                        </span>
                        {config.extraColumnLabels.length < 3 && (
                          <button
                            type="button"
                            onClick={handleAddExtraColumn}
                            className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                          >
                            <Plus className="w-3 h-3 text-red-600" />
                            <span>Add Extra Column</span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                            Number Column Heading (Table Header Only)
                          </label>
                          <TranslatableInput
                            type="text"
                            typingLang={typingLang}
                            value={config.valueColumnLabel}
                            onValueChange={(val) =>
                              setConfig((prev) => ({ ...prev, valueColumnLabel: val }))
                            }
                            placeholder="e.g. Seats / Votes / Count"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                          />
                        </div>
                        {config.extraColumnLabels.map((colName, cIdx) => (
                          <div key={cIdx} className="flex items-end space-x-1">
                            <div className="flex-1">
                              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                Extra Column {cIdx + 1} Heading
                              </label>
                              <TranslatableInput
                                type="text"
                                typingLang={typingLang}
                                value={colName}
                                onValueChange={(val) => handleUpdateExtraColHeader(cIdx, val)}
                                placeholder="e.g. Alliance / Change / Notes"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveExtraColumn(cIdx)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Remove column"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. Optional 1-2 Line Summary */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
                  3. Short Explanation Note (1–2 Lines, Optional)
                </label>
                <TranslatableTextarea
                  rows={2}
                  typingLang={typingLang}
                  value={config.note}
                  onValueChange={(val) => setConfig((prev) => ({ ...prev, note: val }))}
                  placeholder="e.g. 1–2 lines explaining key takeaway of this chart or table for readers (optional)..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 resize-none"
                />
              </div>
            </div>

            {/* RIGHT: Live Preview */}
            <div className="lg:col-span-6 flex flex-col space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                  Live Reader Preview
                </span>
                <span className="text-[10px] text-slate-400 font-semibold">
                  Auto calculates % &amp; totals
                </span>
              </div>

              <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-100/80 p-3 sm:p-4 overflow-y-auto flex items-start justify-center">
                {previewHtml ? (
                  <div
                    className="w-full"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-14 px-4 space-y-2">
                    <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 shadow-2xs">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-bold text-slate-600">
                      Blank Chart / Table Ready
                    </p>
                    <p className="text-[11px] text-slate-400 max-w-xs">
                      Enter your row labels and numbers on the left to see the live preview here.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end space-x-2.5 px-5 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black flex items-center space-x-1.5 shadow-sm cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isEditing ? 'Update in Article' : 'Insert into Article'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
