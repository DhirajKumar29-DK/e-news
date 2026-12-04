/**
 * Generates clean, self-contained HTML + crisp inline SVG charts (Pie/Donut, Horizontal Bar,
 * Data Table, or Combined Chart + Table) for embedding anywhere inside news articles.
 */

export type ArticleVisualMode = 'pie' | 'bar' | 'table' | 'pie_table' | 'bar_table';

export interface ArticleVisualRow {
  id: string;
  label: string;
  value: string;
  color: string;
  extraCells?: string[];
}

export interface ArticleVisualConfig {
  mode: ArticleVisualMode;
  title: string;
  unit: string;
  valueColumnLabel: string;
  extraColumnLabels: string[];
  showPercentage: boolean;
  note: string;
  rows: ArticleVisualRow[];
}

export const VISUAL_COLOR_PRESETS = [
  { name: 'Green', hex: '#16a34a' },
  { name: 'Red', hex: '#dc2626' },
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Slate', hex: '#64748b' },
  { name: 'Purple', hex: '#7c3aed' },
  { name: 'Teal', hex: '#0891b2' },
  { name: 'Pink', hex: '#db2777' }
];

export function createDefaultVisualConfig(): ArticleVisualConfig {
  return {
    mode: 'pie_table',
    title: '',
    unit: '',
    valueColumnLabel: '',
    extraColumnLabels: [],
    showPercentage: true,
    note: '',
    rows: [
      { id: 'r1', label: '', value: '', color: '#16a34a', extraCells: [] },
      { id: 'r2', label: '', value: '', color: '#dc2626', extraCells: [] }
    ]
  };
}

export function escapeVisualHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHexColor(color?: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
    return color.trim();
  }
  return '#2563eb';
}

export function parseNumericValue(raw: string): number {
  const cleaned = String(raw ?? '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function formatDisplayNumber(num: number): string {
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? num.toLocaleString('en-IN') : num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

interface ComputedSlice {
  label: string;
  rawValue: string;
  numValue: number;
  percent: number;
  color: string;
  extraCells: string[];
}

function computeVisualSlices(config: ArticleVisualConfig): {
  slices: ComputedSlice[];
  total: number;
  maxVal: number;
} {
  const validRows = config.rows.filter(
    (r) => r.label.trim() !== '' || r.value.trim() !== ''
  );

  const rawNumbers = validRows.map((r) => parseNumericValue(r.value));
  const total = rawNumbers.reduce((acc, n) => acc + n, 0);
  const maxVal = rawNumbers.reduce((acc, n) => (n > acc ? n : acc), 0);

  const slices: ComputedSlice[] = validRows.map((row, idx) => {
    const numValue = rawNumbers[idx];
    const percent = total > 0 ? (numValue / total) * 100 : 0;
    return {
      label: row.label.trim() || `Item ${idx + 1}`,
      rawValue: row.value.trim() || '0',
      numValue,
      percent,
      color: sanitizeHexColor(row.color),
      extraCells: Array.isArray(row.extraCells) ? row.extraCells : []
    };
  });

  return { slices, total, maxVal };
}

function buildPieChartSvg(slices: ComputedSlice[], total: number, unit: string): string {
  const cx = 100;
  const cy = 100;
  const radius = 84;
  const positiveSlices = slices.filter((s) => s.numValue > 0);

  let graphic = '';
  if (positiveSlices.length === 0 || total <= 0) {
    graphic = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#e2e8f0" />`;
  } else if (positiveSlices.length === 1) {
    const only = positiveSlices[0];
    graphic = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${only.color}" />`;
  } else {
    let cumulativeDeg = -90;
    const paths: string[] = [];
    const labels: string[] = [];

    for (const slice of positiveSlices) {
      const sliceDeg = (slice.numValue / total) * 360;
      const startRad = (cumulativeDeg * Math.PI) / 180;
      const endRad = ((cumulativeDeg + sliceDeg) * Math.PI) / 180;
      const midRad = ((cumulativeDeg + sliceDeg / 2) * Math.PI) / 180;

      const x1 = cx + radius * Math.cos(startRad);
      const y1 = cy + radius * Math.sin(startRad);
      const x2 = cx + radius * Math.cos(endRad);
      const y2 = cy + radius * Math.sin(endRad);
      const largeArc = sliceDeg > 180 ? 1 : 0;

      paths.push(
        `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${slice.color}" stroke="#ffffff" stroke-width="2" />`
      );

      if (slice.percent >= 8) {
        const lx = cx + 62 * Math.cos(midRad);
        const ly = cy + 62 * Math.sin(midRad);
        labels.push(
          `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="10.5" font-weight="800">${slice.percent.toFixed(0)}%</text>`
        );
      }

      cumulativeDeg += sliceDeg;
    }

    graphic = paths.join('') + labels.join('');
  }

  const totalText = formatDisplayNumber(total);
  const safeUnit = escapeVisualHtml(unit.trim());

  return `
    <div class="vartiq-visual-pie-wrap">
      <svg viewBox="0 0 200 200" class="vartiq-visual-pie-svg" role="img" aria-label="Data Pie Chart">
        ${graphic}
        <circle cx="${cx}" cy="${cy}" r="42" class="vartiq-visual-donut-hole" />
        <text x="${cx}" y="${safeUnit ? cy - 7 : cy - 5}" text-anchor="middle" dominant-baseline="central" class="vartiq-visual-donut-label">TOTAL</text>
        <text x="${cx}" y="${safeUnit ? cy + 8 : cy + 10}" text-anchor="middle" dominant-baseline="central" class="vartiq-visual-donut-total">${escapeVisualHtml(totalText)}</text>
        ${safeUnit ? `<text x="${cx}" y="${cy + 21}" text-anchor="middle" dominant-baseline="central" class="vartiq-visual-donut-unit">${safeUnit}</text>` : ''}
      </svg>
    </div>
  `.trim();
}

function buildLegendHtml(slices: ComputedSlice[], showPercentage: boolean, unit: string): string {
  const safeUnit = unit.trim() ? ` ${escapeVisualHtml(unit.trim())}` : '';
  const items = slices
    .map((s) => {
      const pctText = showPercentage ? ` (${s.percent.toFixed(1)}%)` : '';
      return `
        <div class="vartiq-visual-legend-row">
          <div class="vartiq-visual-legend-left">
            <span class="vartiq-visual-dot" style="background-color:${s.color}"></span>
            <span class="vartiq-visual-legend-label">${escapeVisualHtml(s.label)}</span>
          </div>
          <div class="vartiq-visual-legend-val">${escapeVisualHtml(s.rawValue)}${safeUnit}${pctText}</div>
        </div>
      `.trim();
    })
    .join('');

  return `<div class="vartiq-visual-legend">${items}</div>`;
}

function buildBarChartHtml(
  slices: ComputedSlice[],
  maxVal: number,
  showPercentage: boolean,
  unit: string
): string {
  const safeUnit = unit.trim() ? ` ${escapeVisualHtml(unit.trim())}` : '';
  const bars = slices
    .map((s) => {
      const widthPct = maxVal > 0 ? Math.max(4, Math.round((s.numValue / maxVal) * 1000) / 10) : 0;
      const pctTag = showPercentage ? ` <span class="vartiq-visual-bar-pct">(${s.percent.toFixed(1)}%)</span>` : '';
      return `
        <div class="vartiq-visual-bar-item">
          <div class="vartiq-visual-bar-meta">
            <span class="vartiq-visual-bar-label">
              <span class="vartiq-visual-dot" style="background-color:${s.color}"></span>
              <span>${escapeVisualHtml(s.label)}</span>
            </span>
            <span class="vartiq-visual-bar-val">${escapeVisualHtml(s.rawValue)}${safeUnit}${pctTag}</span>
          </div>
          <div class="vartiq-visual-bar-track">
            <div class="vartiq-visual-bar-fill" style="width:${widthPct}%;background-color:${s.color}"></div>
          </div>
        </div>
      `.trim();
    })
    .join('');

  return `<div class="vartiq-visual-bars">${bars}</div>`;
}

function buildTableHtml(config: ArticleVisualConfig, slices: ComputedSlice[], total: number): string {
  const extraCols = (config.extraColumnLabels || []).map((c) => c.trim()).filter(Boolean);
  const valHeader = escapeVisualHtml(config.valueColumnLabel.trim() || (config.unit.trim() || 'Value'));

  const headers = [
    `<th>Category</th>`,
    `<th class="vartiq-visual-num">${valHeader}</th>`,
    ...(config.showPercentage ? [`<th class="vartiq-visual-num">Share %</th>`] : []),
    ...extraCols.map((h) => `<th>${escapeVisualHtml(h)}</th>`)
  ].join('');

  const rowsHtml = slices
    .map((s) => {
      const extraTds = extraCols
        .map((_, idx) => `<td>${escapeVisualHtml((s.extraCells[idx] || '—').trim() || '—')}</td>`)
        .join('');

      return `
        <tr>
          <td>
            <div class="vartiq-visual-cell-label">
              <span class="vartiq-visual-dot" style="background-color:${s.color}"></span>
              <span>${escapeVisualHtml(s.label)}</span>
            </div>
          </td>
          <td class="vartiq-visual-num">${escapeVisualHtml(s.rawValue)}</td>
          ${config.showPercentage ? `<td class="vartiq-visual-num">${s.percent.toFixed(1)}%</td>` : ''}
          ${extraTds}
        </tr>
      `.trim();
    })
    .join('');

  const showTotalRow = total > 0;
  const totalUnit = config.unit.trim() ? ` ${escapeVisualHtml(config.unit.trim())}` : '';
  const totalRow = showTotalRow
    ? `
      <tr class="vartiq-visual-total-row">
        <td><strong>Total</strong></td>
        <td class="vartiq-visual-num"><strong>${escapeVisualHtml(formatDisplayNumber(total))}${totalUnit}</strong></td>
        ${config.showPercentage ? `<td class="vartiq-visual-num"><strong>100%</strong></td>` : ''}
        ${extraCols.map(() => `<td></td>`).join('')}
      </tr>
    `.trim()
    : '';

  return `
    <div class="vartiq-visual-table-wrap">
      <table class="vartiq-visual-table">
        <thead><tr>${headers}</tr></thead>
        <tbody>${rowsHtml}${totalRow}</tbody>
      </table>
    </div>
  `.trim();
}

/**
 * Generates final HTML markup for an article chart/table card.
 * Intentionally avoids internal `<p>` tags so inline ad splitters stay clean.
 */
export function buildArticleVisualHtml(
  config: ArticleVisualConfig,
  options?: { includeEditorAttr?: boolean }
): string {
  const { slices, total, maxVal } = computeVisualSlices(config);
  if (slices.length === 0) return '';

  const mode = config.mode;
  const showPie = mode === 'pie' || mode === 'pie_table';
  const showBar = mode === 'bar' || mode === 'bar_table';
  const showTable = mode === 'table' || mode === 'pie_table' || mode === 'bar_table';

  const modeBadge =
    mode === 'pie'
      ? 'PIE CHART'
      : mode === 'bar'
        ? 'BAR CHART'
        : mode === 'table'
          ? 'DATA TABLE'
          : mode === 'pie_table'
            ? 'CHART & TABLE'
            : 'BAR & TABLE';

  const titleText = config.title.trim();
  const noteText = config.note.trim();

  const headerHtml = `
    <div class="vartiq-visual-header">
      <div class="vartiq-visual-header-left">
        <span class="vartiq-visual-badge">${modeBadge}</span>
        ${titleText ? `<div class="vartiq-visual-title">${escapeVisualHtml(titleText)}</div>` : ''}
      </div>
      ${options?.includeEditorAttr !== false ? `
        <div class="vartiq-visual-actions">
          <button type="button" data-vartiq-action="edit" class="vartiq-visual-edit" title="Edit Chart / Table">Edit</button>
          <button type="button" data-vartiq-action="remove" class="vartiq-visual-remove" title="Remove Chart / Table">Remove</button>
        </div>
      ` : ''}
    </div>
  `.trim();

  const hasExtraColumns = (config.extraColumnLabels || []).some((c) => c.trim().length > 0);
  let bodyHtml = '';
  if (showPie && showTable) {
    if (hasExtraColumns) {
      bodyHtml = `
        <div class="vartiq-visual-stack">
          <div class="vartiq-visual-chart-col">
            ${buildPieChartSvg(slices, total, config.unit)}
          </div>
          ${buildTableHtml(config, slices, total)}
        </div>
      `.trim();
    } else {
      bodyHtml = `
        <div class="vartiq-visual-split vartiq-visual-split--table">
          <div class="vartiq-visual-chart-col">
            ${buildPieChartSvg(slices, total, config.unit)}
          </div>
          <div class="vartiq-visual-table-col">
            ${buildTableHtml(config, slices, total)}
          </div>
        </div>
      `.trim();
    }
  } else if (showPie) {
    bodyHtml = `
      <div class="vartiq-visual-split">
        <div class="vartiq-visual-chart-col">
          ${buildPieChartSvg(slices, total, config.unit)}
        </div>
        <div class="vartiq-visual-table-col">
          ${buildLegendHtml(slices, config.showPercentage, config.unit)}
        </div>
      </div>
    `.trim();
  } else if (showBar && showTable) {
    bodyHtml = `
      <div class="vartiq-visual-stack">
        ${buildBarChartHtml(slices, maxVal, config.showPercentage, config.unit)}
        ${buildTableHtml(config, slices, total)}
      </div>
    `.trim();
  } else if (showBar) {
    bodyHtml = buildBarChartHtml(slices, maxVal, config.showPercentage, config.unit);
  } else {
    bodyHtml = buildTableHtml(config, slices, total);
  }

  const noteHtml = noteText
    ? `<div class="vartiq-visual-note">${escapeVisualHtml(noteText)}</div>`
    : '';

  const serializedConfig =
    options?.includeEditorAttr !== false
      ? ` data-visual-config="${escapeVisualHtml(JSON.stringify(config))}"`
      : '';

  return `<div class="vartiq-visual-card not-prose" data-vartiq-visual="true" contenteditable="false"${serializedConfig}>${headerHtml}<div class="vartiq-visual-body">${bodyHtml}</div>${noteHtml}</div>`;
}

export function parseVisualConfigFromElement(el: Element): ArticleVisualConfig | null {
  const raw = el.getAttribute('data-visual-config');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    return {
      mode: parsed.mode || 'pie_table',
      title: String(parsed.title || ''),
      unit: String(parsed.unit || ''),
      valueColumnLabel: String(parsed.valueColumnLabel ?? ''),
      extraColumnLabels: Array.isArray(parsed.extraColumnLabels)
        ? parsed.extraColumnLabels.map(String)
        : [],
      showPercentage: parsed.showPercentage !== false,
      note: String(parsed.note || ''),
      rows: parsed.rows.map((r: any, idx: number) => ({
        id: String(r.id || `r-${idx}`),
        label: String(r.label || ''),
        value: String(r.value || ''),
        color: sanitizeHexColor(r.color),
        extraCells: Array.isArray(r.extraCells) ? r.extraCells.map(String) : []
      }))
    };
  } catch {
    return null;
  }
}
