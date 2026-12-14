import { IngestedFileAnalysis } from '../../core/types';
import {
  AggMode,
  applyPowerQueryPipeline,
  applyQuickFilters,
  buildColumnStatsMap,
  ColumnKind,
  ColumnSchema,
  computeAggregation,
  computeTimeIntelligence,
  createEmptyQuickFilter,
  detectDatasetSchema,
  parseNumberCell,
  parseNaturalLanguageVisualCommand,
  PbiCopilotCommand,
  PbiVisualType,
  PowerQueryStep,
  QuickFilterConfig,
  QuickFilterPreset,
  TimeGranularity,
} from './powerQueryEngine';

type CardColSpan = 4 | 6 | 8 | 12;
type KpiSlotKey = 'metric' | 'avg' | 'rows' | 'growth';
type ReportTemplateKey = 'executive' | 'pareto' | 'anomaly' | 'forecast';

interface VisualCardConfig {
  id: string;
  title: string;
  type: PbiVisualType;
  metricCol: number; // -1 = Row Count
  dimCol: number;
  xCol: number; // for scatter
  agg: AggMode;
  topN: number;
  colSpan: CardColSpan;
  span?: 'half' | 'full'; // legacy template compatibility
  forecastSteps: number; // for trend
}

interface StudioState {
  subView: 'report' | 'query';
  sidebarOpen: boolean;
  addMenuOpen: boolean;
  filterDrawerOpen: boolean;
  filterDrawerTab: 'quick' | 'time' | 'fx';
  moreMenuOpen: boolean;
  activeTemplate: ReportTemplateKey;
  pqSteps: PowerQueryStep[];
  dateCol: number;
  dateFrom: string;
  dateTo: string;
  granularity: TimeGranularity;
  globalForecastSteps: number;
  slicerCols: number[];
  slicers: Record<number, string>;
  crossFilter: { col: number; val: string } | null;
  quickFilter: QuickFilterConfig;
  kpiOrder: KpiSlotKey[];
  visuals: VisualCardConfig[];
  selectedVisualId: string;
  copilotText: string;
  copilotStatus: string;
  fieldSearchText: string;
}

interface GroupBucket {
  label: string;
  count: number;
  value: number;
}

type PointerDragKind =
  | { kind: 'card'; visualId: string; title: string }
  | { kind: 'kpi'; key: KpiSlotKey; label: string }
  | { kind: 'field'; colIndex: number; colName: string; colKind: ColumnKind }
  | { kind: 'resize'; visualId: string; startSpan: CardColSpan; gridWidth: number };

const PALETTE = [
  '#38bdf8',
  '#818cf8',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#fb923c',
  '#22d3ee',
  '#a78bfa',
  '#4ade80',
  '#f87171',
];

const VISUAL_TYPES: Array<{ type: PbiVisualType; label: string; short: string; svg: string }> = [
  {
    type: 'bar',
    label: 'Bar Ngang',
    short: 'BAR',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="15" y2="12"/><line x1="4" y1="18" x2="11" y2="18"/></svg>',
  },
  {
    type: 'column',
    label: 'Cột Đứng',
    short: 'COL',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="10" width="4" height="10"/><rect x="10" y="5" width="4" height="15"/><rect x="16" y="13" width="4" height="7"/></svg>',
  },
  {
    type: 'pareto',
    label: 'Pareto 80/20',
    short: '80/20',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="4" height="12"/><rect x="10" y="12" width="4" height="8"/><rect x="17" y="15" width="4" height="5"/><polyline points="5 6 12 4 19 3" stroke="#fbbf24"/></svg>',
  },
  {
    type: 'donut',
    label: 'Donut',
    short: 'DONUT',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  },
  {
    type: 'trend',
    label: 'Xu Hướng',
    short: 'TREND',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="16 7 21 7 21 12"/></svg>',
  },
  {
    type: 'scatter',
    label: 'Scatter',
    short: 'XY',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="20" x2="21" y2="20"/><line x1="3" y1="20" x2="3" y2="4"/><circle cx="9" cy="14" r="1.5" fill="currentColor"/><circle cx="14" cy="10" r="1.5" fill="currentColor"/><circle cx="18" cy="7" r="1.5" fill="currentColor"/></svg>',
  },
  {
    type: 'matrix',
    label: 'Matrix',
    short: 'TBL',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="10" y1="10" x2="10" y2="20"/></svg>',
  },
  {
    type: 'kpi',
    label: 'Focus KPI',
    short: 'KPI',
    svg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15v-2m4 2v-4m4 4V9"/></svg>',
  },
];

const AGG_LABELS: Record<AggMode, string> = {
  sum: 'Tổng',
  avg: 'Trung bình',
  count: 'Đếm',
  max: 'Lớn nhất',
  min: 'Nhỏ nhất',
  median: 'Trung vị',
  distinct: 'Đếm duy nhất',
  p90: 'Phân vị P90',
  std: 'Độ lệch chuẩn',
};

const ALL_AGG_MODES: AggMode[] = ['sum', 'avg', 'median', 'count', 'distinct', 'max', 'min', 'p90', 'std'];

const QF_PRESET_BTNS: Array<{ key: QuickFilterPreset; label: string; title: string }> = [
  { key: 'none', label: 'Tất cả', title: 'Bỏ lọc nhanh Preset' },
  { key: 'top10pct', label: 'Top 10%', title: 'Giữ các dòng >= phân vị P90' },
  { key: 'top20pct', label: 'Top 20%', title: 'Giữ các dòng >= phân vị P80 (Pareto)' },
  { key: 'above_avg', label: '> TB', title: 'Giá trị lớn hơn trung bình cột' },
  { key: 'below_avg', label: '< TB', title: 'Giá trị nhỏ hơn trung bình cột' },
  { key: 'outliers_iqr', label: 'Ngoại lai', title: 'Chỉ hiện ngoại lai theo IQR (1.5x)' },
  { key: 'clean_iqr', label: 'Bỏ ngoại lai', title: 'Loại bỏ ngoại lai theo IQR' },
  { key: 'positive', label: '> 0', title: 'Chỉ giữ giá trị dương (> 0)' },
];

const SPAN_CYCLE: CardColSpan[] = [4, 6, 8, 12];
const SPAN_LABELS: Record<CardColSpan, string> = {
  4: '1/3',
  6: '1/2',
  8: '2/3',
  12: 'Full',
};

const canvasListenerMap = new WeakMap<HTMLElement, AbortController>();
let idSeq = 1;

function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
}

function esc(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function normalizeColSpan(raw: unknown): CardColSpan {
  if (raw === 4 || raw === 6 || raw === 8 || raw === 12) return raw;
  if (raw === 'full') return 12;
  return 6;
}

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function aggregateByColumn(
  rows: string[][],
  dimCol: number,
  metricCol: number,
  agg: AggMode
): GroupBucket[] {
  const map = new Map<string, { vals: number[]; raws: string[] }>();
  for (const r of rows) {
    const rawKey = String(r[dimCol] ?? '').trim() || '(Trống)';
    const rawMetric = String(r[metricCol >= 0 ? metricCol : dimCol] ?? '').trim();
    const numVal = metricCol >= 0 ? parseNumberCell(r[metricCol]) : 1;
    if (metricCol >= 0 && numVal === null && agg !== 'distinct' && agg !== 'count') continue;
    const v = numVal ?? 1;
    let b = map.get(rawKey);
    if (!b) {
      b = { vals: [], raws: [] };
      map.set(rawKey, b);
    }
    b.vals.push(v);
    b.raws.push(rawMetric);
  }

  const out: GroupBucket[] = [];
  for (const [label, b] of map.entries()) {
    out.push({
      label,
      count: b.raws.length,
      value: computeAggregation(b.vals, b.raws, agg),
    });
  }
  out.sort((a, b) => b.value - a.value);
  return out;
}

function buildDonutSvg(items: GroupBucket[], activeVal: string | null, totalVal: number): string {
  const top = items.slice(0, 7);
  if (items.length > 7) {
    const restSum = items.slice(7).reduce((s, x) => s + Math.max(0, x.value), 0);
    if (restSum > 0) {
      top.push({ label: 'Khác', count: 0, value: restSum });
    }
  }
  const sumPositive = top.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  const cx = 84;
  const cy = 84;
  const r = 62;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const slices = top
    .map((item, idx) => {
      const share = Math.max(0, item.value) / sumPositive;
      const pctTxt = `${(share * 100).toFixed(1)}%`;
      const dash = share * circ;
      const color = PALETTE[idx % PALETTE.length];
      const isDimmed = activeVal !== null && activeVal !== item.label;
      const opacity = isDimmed ? 0.28 : 1;
      const clickable = item.label !== 'Khác' ? `data-pbi-cf-val="${esc(item.label)}"` : '';
      const tip = `${item.label}|${fmtNum(item.value)} (${pctTxt})|${item.count > 0 ? `${item.count} dòng • Bấm để lọc` : 'Nhóm gộp nhỏ'}`;
      const seg = `<circle class="pbi-donut-seg" ${clickable} data-pbi-tip="${esc(tip)}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="23" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" opacity="${opacity}" style="cursor:${clickable ? 'pointer' : 'default'};transition:opacity 0.16s;"></circle>`;
      offset += dash;
      return seg;
    })
    .join('');

  return `
    <svg class="pbi-donut-svg" viewBox="0 0 168 168" role="img" aria-label="Donut chart">
      <g transform="rotate(-90 ${cx} ${cy})">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="23"></circle>
        ${slices}
      </g>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="600">TỔNG</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="#f8fafc" font-size="13.5" font-weight="800">${esc(fmtNum(totalVal))}</text>
    </svg>
  `;
}

function buildColumnSvg(items: GroupBucket[], dimCol: number, activeFilter: { col: number; val: string } | null): string {
  if (!items.length) return `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc.</div>`;
  const w = 480;
  const h = 192;
  const padL = 42;
  const padR = 12;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const maxV = Math.max(...items.map((x) => Math.max(0, x.value)), 1);
  const totalPos = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  const barGap = 8;
  const barW = Math.max(14, Math.min(44, (innerW - barGap * (items.length - 1)) / items.length));
  const totalUsed = items.length * barW + (items.length - 1) * barGap;
  const startX = padL + Math.max(0, (innerW - totalUsed) / 2);

  const grid = [0, 0.5, 1]
    .map((f) => {
      const y = padT + innerH * (1 - f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" />
              <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="9">${esc(fmtNum(maxV * f))}</text>`;
    })
    .join('');

  const bars = items
    .map((b, i) => {
      const x = startX + i * (barW + barGap);
      const val = Math.max(0, b.value);
      const bh = Math.max(3, (val / maxV) * innerH);
      const y = padT + innerH - bh;
      const color = PALETTE[i % PALETTE.length];
      const isDim = activeFilter?.col === dimCol && activeFilter?.val !== b.label;
      const lbl = b.label.length > 9 ? `${b.label.slice(0, 8)}..` : b.label;
      const share = ((val / totalPos) * 100).toFixed(1);
      const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
      return `
        <g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${esc(b.label)}" data-pbi-tip="${esc(tip)}" style="cursor:pointer;opacity:${isDim ? 0.35 : 1};">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${color}" fill-opacity="0.9"></rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 4).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="8.5" font-weight="700">${esc(fmtNum(b.value))}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="8.5">${esc(lbl)}</text>
        </g>`;
    })
    .join('');

  return `<svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Column chart">${grid}${bars}</svg>`;
}

function buildParetoSvg(
  allBuckets: GroupBucket[],
  topCount: number,
  dimCol: number,
  activeFilter: { col: number; val: string } | null
): { svg: string; vitalFewCount: number; top2Pct: number } {
  const items = allBuckets.slice(0, topCount);
  if (!items.length) {
    return {
      svg: `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc để tính Pareto 80/20.</div>`,
      vitalFewCount: 0,
      top2Pct: 0,
    };
  }
  const totalPos = allBuckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
  const maxV = Math.max(...items.map((b) => Math.max(0, b.value)), 1);

  let running = 0;
  let vitalFewCount = 0;
  const enriched = items.map((b, idx) => {
    const val = Math.max(0, b.value);
    running += val;
    const cumPct = Math.min(100, (running / totalPos) * 100);
    if (cumPct <= 80 || idx === 0) vitalFewCount = idx + 1;
    return { ...b, sharePct: (val / totalPos) * 100, cumPct };
  });
  const top2Pct = enriched.slice(0, 2).reduce((s, x) => s + x.sharePct, 0);

  const w = 500;
  const h = 195;
  const padL = 42;
  const padR = 36;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const gap = 8;
  const barW = Math.max(14, Math.min(44, (innerW - gap * (enriched.length - 1)) / enriched.length));
  const totalUsed = enriched.length * barW + (enriched.length - 1) * gap;
  const startX = padL + Math.max(0, (innerW - totalUsed) / 2);

  const y80 = padT + innerH * (1 - 0.8);
  const grid = [0, 0.5, 1]
    .map((f) => {
      const y = padT + innerH * (1 - f);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3" />
              <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="8.5">${esc(fmtNum(maxV * f))}</text>
              <text x="${w - padR + 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="#fbbf24" font-size="8.5">${Math.round(f * 100)}%</text>`;
    })
    .join('');

  const barsAndPoints = enriched.map((b, i) => {
    const x = startX + i * (barW + gap);
    const val = Math.max(0, b.value);
    const bh = Math.max(3, (val / maxV) * innerH);
    const by = padT + innerH - bh;
    const cx = x + barW / 2;
    const cy = padT + innerH - (b.cumPct / 100) * innerH;
    const isDim = activeFilter?.col === dimCol && activeFilter?.val !== b.label;
    const lbl = b.label.length > 9 ? `${b.label.slice(0, 8)}..` : b.label;
    const isVital = b.cumPct <= 82 || i === 0;
    const tip = `${b.label}|${fmtNum(b.value)} (${b.sharePct.toFixed(1)}%)|Tích lũy ${b.cumPct.toFixed(1)}% • ${b.count} dòng`;
    return {
      cx,
      cy,
      svgBar: `<g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${esc(b.label)}" data-pbi-tip="${esc(tip)}" style="cursor:pointer;opacity:${isDim ? 0.35 : 1};">
        <rect x="${x.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${isVital ? '#38bdf8' : '#64748b'}" fill-opacity="0.88"></rect>
        <text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="8.5">${esc(lbl)}</text>
      </g>`,
      svgDot: `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="#fbbf24" stroke="#0f172a" stroke-width="1.3" data-pbi-tip="${esc(tip)}" style="cursor:pointer;" />`,
    };
  });

  const cumLine = barsAndPoints.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
  const svg = `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Pareto 80/20 chart">
      ${grid}
      <line x1="${padL}" y1="${y80.toFixed(1)}" x2="${w - padR}" y2="${y80.toFixed(1)}" stroke="#34d399" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.85" />
      <text x="${w - padR - 4}" y="${(y80 - 4).toFixed(1)}" text-anchor="end" fill="#34d399" font-size="8.5" font-weight="700">Ngưỡng 80%</text>
      ${barsAndPoints.map((p) => p.svgBar).join('')}
      <polyline points="${cumLine}" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linejoin="round" />
      ${barsAndPoints.map((p) => p.svgDot).join('')}
    </svg>
  `;
  return { svg, vitalFewCount, top2Pct };
}

function buildTrendForecastSvg(
  points: Array<{ label: string; value: number; sma3?: number }>,
  forecast: Array<{ label: string; value: number; lower?: number; upper?: number }>
): string {
  const all = [...points, ...forecast];
  if (!all.length) return `<div class="pbi-empty">Chưa đủ dữ liệu thời gian / chuỗi để vẽ xu hướng.</div>`;

  const w = 540;
  const h = 195;
  const padL = 46;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const vals: number[] = [];
  for (const p of points) {
    vals.push(p.value);
    if (p.sma3 !== undefined) vals.push(p.sma3);
  }
  for (const f of forecast) {
    vals.push(f.value);
    if (f.lower !== undefined) vals.push(f.lower);
    if (f.upper !== undefined) vals.push(f.upper);
  }
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || 1;

  const toX = (i: number) => (all.length === 1 ? padL + innerW / 2 : padL + (i / (all.length - 1)) * innerW);
  const toY = (v: number) => padT + innerH - ((v - minV) / span) * innerH;

  const gridLines = [0, 0.5, 1]
    .map((frac) => {
      const y = padT + innerH * (1 - frac);
      const val = minV + span * frac;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3" />
              <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="9">${esc(fmtNum(val))}</text>`;
    })
    .join('');

  const actualCoords = points.map((p, i) => ({ x: toX(i), y: toY(p.value), ...p }));
  const actualPoly = actualCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    actualCoords.length > 0
      ? `M ${actualCoords[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} L ${actualCoords
          .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
          .join(' L ')} L ${actualCoords[actualCoords.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`
      : '';

  const smaCoords = actualCoords.filter((c) => c.sma3 !== undefined);
  const smaPoly = smaCoords
    .map((c) => `${c.x.toFixed(1)},${toY(c.sma3 as number).toFixed(1)}`)
    .join(' ');

  let forecastSvg = '';
  if (forecast.length > 0 && actualCoords.length > 0) {
    const lastActual = actualCoords[actualCoords.length - 1];
    const fCoords = forecast.map((f, idx) => ({
      x: toX(points.length + idx),
      y: toY(f.value),
      yLow: toY(f.lower ?? f.value),
      yHigh: toY(f.upper ?? f.value),
      ...f,
    }));
    const bandTop = [lastActual, ...fCoords.map((c) => ({ x: c.x, y: c.yHigh }))];
    const bandBot = [...fCoords.map((c) => ({ x: c.x, y: c.yLow })).reverse(), lastActual];
    const bandPath = `M ${bandTop.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${bandBot
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' L ')} Z`;
    const fLine = [lastActual, ...fCoords].map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

    forecastSvg = `
      <path d="${bandPath}" fill="rgba(52, 211, 153, 0.16)" />
      <polyline points="${fLine}" fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="5 3" />
      ${fCoords
        .map((c) => {
          const tip = `Dự báo ${c.label}|${fmtNum(c.value)}|Khoảng 95%: ${fmtNum(c.lower ?? c.value)} .. ${fmtNum(c.upper ?? c.value)}`;
          return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.2" fill="#34d399" stroke="#0f172a" stroke-width="1.5" data-pbi-tip="${esc(tip)}" style="cursor:pointer;" />`;
        })
        .join('')}
    `;
  }

  const tickIndices =
    all.length <= 5
      ? all.map((_, i) => i)
      : [0, Math.floor((all.length - 1) * 0.33), Math.floor((all.length - 1) * 0.66), all.length - 1];
  const xLabels = tickIndices
    .map((idx) => {
      const lbl = all[idx].label;
      const short = lbl.length > 11 ? `${lbl.slice(0, 10)}..` : lbl;
      return `<text x="${toX(idx).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="${
        idx >= points.length ? '#34d399' : '#94a3b8'
      }" font-size="9">${esc(short)}</text>`;
    })
    .join('');

  return `
    <svg class="pbi-trend-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Trend & Forecast chart">
      <defs>
        <linearGradient id="pbiTrendArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      ${gridLines}
      ${areaPath ? `<path d="${areaPath}" fill="url(#pbiTrendArea)" />` : ''}
      ${smaPoly ? `<polyline points="${smaPoly}" fill="none" stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.85" />` : ''}
      <polyline points="${actualPoly}" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linejoin="round" />
      ${actualCoords
        .map((c) => {
          const tip = `Kỳ ${c.label}|${fmtNum(c.value)}|${c.sma3 !== undefined ? `SMA-3: ${fmtNum(c.sma3)}` : 'Giá trị thực tế'}`;
          return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.6" fill="#38bdf8" stroke="#0f172a" stroke-width="1.4" data-pbi-tip="${esc(tip)}" style="cursor:pointer;" />`;
        })
        .join('')}
      ${forecastSvg}
      ${xLabels}
    </svg>
  `;
}

function buildScatterSvg(
  rows: string[][],
  xCol: number,
  yCol: number,
  xName: string,
  yName: string
): { svg: string; pearson: number | null; count: number } {
  const pts: Array<{ x: number; y: number }> = [];
  for (const r of rows.slice(0, 350)) {
    const xv = parseNumberCell(r[xCol]);
    const yv = parseNumberCell(r[yCol]);
    if (xv !== null && yv !== null) pts.push({ x: xv, y: yv });
  }
  if (pts.length < 2) {
    return {
      svg: `<div class="pbi-empty">Cần ít nhất 2 dòng có cả 2 cột số (${esc(xName)} &amp; ${esc(yName)}).</div>`,
      pearson: null,
      count: pts.length,
    };
  }

  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const meanX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const meanY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of pts) {
    sxx += (p.x - meanX) ** 2;
    syy += (p.y - meanY) ** 2;
    sxy += (p.x - meanX) * (p.y - meanY);
  }
  const pearson = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;

  const w = 460;
  const h = 190;
  const padL = 46;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const toSvgX = (x: number) => padL + ((x - minX) / spanX) * innerW;
  const toSvgY = (y: number) => padT + innerH - ((y - minY) / spanY) * innerH;

  const y1 = intercept + slope * minX;
  const y2 = intercept + slope * maxX;

  const dots = pts
    .map((p, idx) => {
      const tip = `Điểm #${idx + 1}|${xName}: ${fmtNum(p.x)} • ${yName}: ${fmtNum(p.y)}|Đường xu hướng OLS`;
      return `<circle cx="${toSvgX(p.x).toFixed(1)}" cy="${toSvgY(p.y).toFixed(1)}" r="3.8" fill="#38bdf8" fill-opacity="0.78" stroke="#0f172a" stroke-width="0.9" data-pbi-tip="${esc(tip)}" style="cursor:pointer;" />`;
    })
    .join('');

  const svg = `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Scatter plot">
      <line x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}" stroke="rgba(148,163,184,0.3)" />
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}" stroke="rgba(148,163,184,0.3)" />
      <line x1="${toSvgX(minX).toFixed(1)}" y1="${toSvgY(y1).toFixed(1)}" x2="${toSvgX(maxX).toFixed(1)}" y2="${toSvgY(y2).toFixed(1)}" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="4 3" />
      ${dots}
      <text x="${padL - 5}" y="${padT + 8}" text-anchor="end" fill="#94a3b8" font-size="8.5">${esc(fmtNum(maxY))}</text>
      <text x="${padL - 5}" y="${padT + innerH}" text-anchor="end" fill="#94a3b8" font-size="8.5">${esc(fmtNum(minY))}</text>
      <text x="${padL}" y="${h - 8}" text-anchor="start" fill="#94a3b8" font-size="8.5">${esc(fmtNum(minX))}</text>
      <text x="${w - padR}" y="${h - 8}" text-anchor="end" fill="#94a3b8" font-size="8.5">${esc(fmtNum(maxX))}</text>
    </svg>
  `;
  return { svg, pearson, count: pts.length };
}

function renderTextPowerBiFallback(container: HTMLElement, analysis: IngestedFileAnalysis) {
  const raw = analysis.raw_excerpt || analysis.quick_overview || '';
  const paragraphs = raw
    .split(/\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'are', 'was', 'were',
    'cua', 'của', 'và', 'các', 'cho', 'trong', 'được', 'là', 'một', 'những', 'với', 'khi', 'từ', 'để', 'có', 'không', 'này',
  ]);
  const freq = new Map<string, number>();
  for (const tok of raw.toLowerCase().split(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]+/)) {
    if (tok.length < 3 || stopWords.has(tok) || /^\d+$/.test(tok)) continue;
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }
  const topWords: GroupBucket[] = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label, count]) => ({ label, count, value: count }));

  const totalWords = raw.split(/\s+/).filter(Boolean).length;
  const maxFreq = topWords[0]?.value || 1;
  const paraPoints = paragraphs.slice(0, 24).map((p, i) => ({
    label: `Đoạn ${i + 1}`,
    value: p.split(/\s+/).filter(Boolean).length,
  }));

  container.innerHTML = `
    <div class="pbi-ribbon">
      <div class="pbi-ribbon-title">POWER BI TEXT ANALYTICS MODE — Tự động phân tích tài liệu văn bản (${esc(analysis.file_type)})</div>
    </div>
    <div class="pbi-kpi-row">
      <div class="pbi-kpi"><div class="pbi-kpi-lbl">TỔNG SỐ TỪ</div><div class="pbi-kpi-val">${fmtNum(totalWords)}</div><div class="pbi-kpi-sub">Trích xuất từ tài liệu</div></div>
      <div class="pbi-kpi"><div class="pbi-kpi-lbl">SỐ ĐOẠN / DÒNG</div><div class="pbi-kpi-val">${fmtNum(paragraphs.length)}</div><div class="pbi-kpi-sub">Cấu trúc văn bản</div></div>
      <div class="pbi-kpi"><div class="pbi-kpi-lbl">TỪ KHÓA ĐỘC NHẤT</div><div class="pbi-kpi-val">${fmtNum(freq.size)}</div><div class="pbi-kpi-sub">Đã lọc stop-words</div></div>
      <div class="pbi-kpi"><div class="pbi-kpi-lbl">TỪ KHÓA TOP 1</div><div class="pbi-kpi-val" style="color:#38bdf8;">${esc(topWords[0]?.label || '--')}</div><div class="pbi-kpi-sub">${topWords[0]?.value ?? 0} lần xuất hiện</div></div>
    </div>
    <div class="pbi-grid">
      <div class="pbi-tile pbi-col-6">
        <div class="pbi-tile-head"><span>TẦN SUẤT TỪ KHÓA CHÍNH (TOP 10)</span><span class="pbi-tile-badge">TEXT BAR</span></div>
        <div class="pbi-bars">
          ${topWords
            .map(
              (w, idx) => `
              <div class="pbi-bar-row">
                <div class="pbi-bar-lbl" title="${esc(w.label)}">${esc(w.label)}</div>
                <div class="pbi-bar-track"><div class="pbi-bar-fill" style="width:${Math.max(4, (w.value / maxFreq) * 100).toFixed(1)}%;background:${PALETTE[idx % PALETTE.length]};"></div></div>
                <div class="pbi-bar-val">${w.value}</div>
              </div>`
            )
            .join('')}
        </div>
      </div>
      <div class="pbi-tile pbi-col-6">
        <div class="pbi-tile-head"><span>TỶ TRỌNG TỪ KHÓA</span><span class="pbi-tile-badge">DONUT</span></div>
        <div class="pbi-donut-layout">
          ${buildDonutSvg(topWords, null, topWords.reduce((s, x) => s + x.value, 0))}
          <div class="pbi-donut-leg">
            ${topWords
              .slice(0, 6)
              .map(
                (w, idx) =>
                  `<div class="pbi-leg-item"><span class="pbi-leg-dot" style="background:${PALETTE[idx % PALETTE.length]}"></span><span class="pbi-leg-name">${esc(w.label)}</span><span class="pbi-leg-val">${w.value}</span></div>`
              )
              .join('')}
          </div>
        </div>
      </div>
      <div class="pbi-tile pbi-col-12">
        <div class="pbi-tile-head"><span>ĐỘ DÀI TỪNG ĐOẠN VĂN BẢN (SỐ TỪ)</span><span class="pbi-tile-badge">TREND</span></div>
        ${buildTrendForecastSvg(paraPoints, [])}
      </div>
    </div>
  `;
}

export function renderPowerBiCanvas(container: HTMLElement, analysis: IngestedFileAnalysis) {
  const prevController = canvasListenerMap.get(container);
  if (prevController) prevController.abort();
  document.querySelectorAll('.pbi-drag-ghost, #pbi-floating-tooltip').forEach((el) => el.remove());
  document.body.classList.remove('pbi-is-dragging');

  const listenerController = new AbortController();
  canvasListenerMap.set(container, listenerController);

  const baseCols = analysis.columns || [];
  const baseRows = analysis.sample_rows || [];

  if (!baseCols.length || !baseRows.length) {
    renderTextPowerBiFallback(container, analysis);
    return;
  }

  const initSchema = detectDatasetSchema(baseCols, baseRows);
  const initNums = initSchema.filter((c) => c.kind === 'number');
  const initCats = initSchema.filter((c) => c.kind === 'category').sort((a, b) => a.uniqueCount - b.uniqueCount);
  const initDates = initSchema.filter((c) => c.kind === 'date');

  const firstMetric = initNums[0]?.index ?? -1;
  const dim1 = initCats[0]?.index ?? initSchema.find((c) => c.index !== firstMetric)?.index ?? 0;
  const initDateCol = initDates[0]?.index ?? -1;

  const buildTemplateVisuals = (
    tpl: ReportTemplateKey,
    schema: ColumnSchema[],
    cols: string[],
    dateColIdx: number
  ): VisualCardConfig[] => {
    const nums = schema.filter((c) => c.kind === 'number');
    const cats = schema.filter((c) => c.kind === 'category').sort((a, b) => a.uniqueCount - b.uniqueCount);
    const m1 = nums[0]?.index ?? -1;
    const m2 = nums[1]?.index ?? m1;
    const d1 = cats[0]?.index ?? schema.find((c) => c.index !== m1)?.index ?? 0;
    const d2 = cats[1]?.index ?? d1;
    const agg: AggMode = m1 >= 0 ? 'sum' : 'count';

    if (tpl === 'pareto') {
      return [
        {
          id: nextId('vis'),
          title: `Phân tích Pareto 80/20: ${cols[m1] || 'Giá trị'} theo ${cols[d1] || 'Nhóm'}`,
          type: 'pareto',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg,
          topN: 10,
          colSpan: 8,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Focus KPI: ${cols[m1] || 'Bản ghi'}`,
          type: 'kpi',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg,
          topN: 10,
          colSpan: 4,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Tỷ trọng theo ${cols[d2] || 'Phân loại'}`,
          type: 'donut',
          metricCol: m1,
          dimCol: d2,
          xCol: m2,
          agg,
          topN: 8,
          colSpan: 6,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Bảng xếp hạng chi tiết ${cols[d1] || ''}`,
          type: 'matrix',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg,
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        },
      ];
    }

    if (tpl === 'anomaly') {
      return [
        {
          id: nextId('vis'),
          title: `Tương quan & Điểm bất thường (${cols[m2] || 'X'} vs ${cols[m1] || 'Y'})`,
          type: 'scatter',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg,
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Độ lệch chuẩn theo ${cols[d1] || 'Nhóm'}`,
          type: 'column',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg: m1 >= 0 ? 'std' : 'count',
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Phân vị P90 theo ${cols[d2] || 'Nhóm'}`,
          type: 'bar',
          metricCol: m1,
          dimCol: d2,
          xCol: m2,
          agg: m1 >= 0 ? 'p90' : 'count',
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Bảng kiểm tra giá trị cực đại (${cols[d1] || ''})`,
          type: 'matrix',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg: m1 >= 0 ? 'max' : 'count',
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        },
      ];
    }

    if (tpl === 'forecast') {
      return [
        {
          id: nextId('vis'),
          title: dateColIdx >= 0 ? `Dự báo +6 kỳ theo ${cols[dateColIdx]}` : 'Xu hướng & Dự báo +6 kỳ',
          type: 'trend',
          metricCol: m1,
          dimCol: dateColIdx >= 0 ? dateColIdx : d1,
          xCol: m2,
          agg,
          topN: 10,
          colSpan: 12,
          forecastSteps: 6,
        },
        {
          id: nextId('vis'),
          title: `Động lực theo ${cols[d1] || 'Nhóm'}`,
          type: 'bar',
          metricCol: m1,
          dimCol: d1,
          xCol: m2,
          agg,
          topN: 8,
          colSpan: 6,
          forecastSteps: 0,
        },
        {
          id: nextId('vis'),
          title: `Trung bình kỳ vọng theo ${cols[d2] || 'Phân loại'}`,
          type: 'column',
          metricCol: m1,
          dimCol: d2,
          xCol: m2,
          agg: m1 >= 0 ? 'avg' : 'count',
          topN: 8,
          colSpan: 6,
          forecastSteps: 0,
        },
      ];
    }

    // Default Executive
    return [
      {
        id: nextId('vis'),
        title: `Xếp hạng theo ${cols[d1] || 'Nhóm'}`,
        type: 'bar',
        metricCol: m1,
        dimCol: d1,
        xCol: m2,
        agg,
        topN: 10,
        colSpan: 6,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Tỷ trọng theo ${cols[d2] || 'Phân loại'}`,
        type: 'donut',
        metricCol: m1,
        dimCol: d2,
        xCol: m2,
        agg,
        topN: 8,
        colSpan: 6,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: dateColIdx >= 0 ? `Xu hướng & Dự báo theo ${cols[dateColIdx]}` : 'Xu hướng chuỗi dữ liệu',
        type: 'trend',
        metricCol: m1,
        dimCol: dateColIdx >= 0 ? dateColIdx : d1,
        xCol: m2,
        agg,
        topN: 10,
        colSpan: 6,
        forecastSteps: 3,
      },
      {
        id: nextId('vis'),
        title: `Bảng Ma Trận ${cols[d1] || 'Chi tiết'}`,
        type: 'matrix',
        metricCol: m1,
        dimCol: d1,
        xCol: m2,
        agg,
        topN: 10,
        colSpan: 6,
        forecastSteps: 0,
      },
    ];
  };

  const defaultVisuals = buildTemplateVisuals('executive', initSchema, baseCols, initDateCol);
  const state: StudioState = {
    subView: 'report',
    sidebarOpen: false,
    addMenuOpen: false,
    filterDrawerOpen: false,
    filterDrawerTab: 'quick',
    moreMenuOpen: false,
    activeTemplate: 'executive',
    pqSteps: [],
    dateCol: initDateCol,
    dateFrom: '',
    dateTo: '',
    granularity: 'month',
    globalForecastSteps: 3,
    slicerCols: initCats.filter((c) => c.uniqueCount <= 30).slice(0, 3).map((c) => c.index),
    slicers: {},
    crossFilter: null,
    quickFilter: createEmptyQuickFilter(dim1, firstMetric),
    kpiOrder: ['metric', 'avg', 'rows', 'growth'],
    visuals: defaultVisuals,
    selectedVisualId: defaultVisuals[0].id,
    copilotText: '',
    copilotStatus: '',
    fieldSearchText: '',
  };

  // Memoize Power Query pipeline, schema detection, column stats, and value frequencies
  let cachedPqKey = '';
  let cachedTransformed = applyPowerQueryPipeline(baseCols, baseRows, state.pqSteps);
  let cachedSchema = detectDatasetSchema(cachedTransformed.columns, cachedTransformed.rows, cachedTransformed.calculatedCols);
  let cachedStatsMap = buildColumnStatsMap(cachedTransformed.columns, cachedTransformed.rows);
  let cachedColFreqs = new Map<number, Array<[string, number]>>();

  const getMemoizedDataset = () => {
    const key = JSON.stringify(state.pqSteps);
    if (key !== cachedPqKey) {
      cachedPqKey = key;
      cachedTransformed = applyPowerQueryPipeline(baseCols, baseRows, state.pqSteps);
      cachedSchema = detectDatasetSchema(
        cachedTransformed.columns,
        cachedTransformed.rows,
        cachedTransformed.calculatedCols
      );
      cachedStatsMap = buildColumnStatsMap(cachedTransformed.columns, cachedTransformed.rows);
      cachedColFreqs.clear();
    }
    return {
      transformed: cachedTransformed,
      schema: cachedSchema,
      statsMap: cachedStatsMap,
    };
  };

  const getColumnFrequencies = (colIdx: number, rows: string[][]): Array<[string, number]> => {
    const existing = cachedColFreqs.get(colIdx);
    if (existing) return existing;
    const freq = new Map<string, number>();
    for (const r of rows) {
      const val = String(r[colIdx] ?? '').trim() || '(Trống)';
      freq.set(val, (freq.get(val) || 0) + 1);
    }
    const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
    cachedColFreqs.set(colIdx, sorted);
    return sorted;
  };

  const applyCopilotCommand = (cmd: PbiCopilotCommand, schema: ColumnSchema[]) => {
    const findColIdx = (name?: string) => {
      if (!name) return -1;
      const target = name.trim().toLowerCase();
      return schema.findIndex((c) => c.name.trim().toLowerCase() === target);
    };

    if (cmd.action === 'reset_filters') {
      state.slicers = {};
      state.crossFilter = null;
      state.dateFrom = '';
      state.dateTo = '';
      state.quickFilter = createEmptyQuickFilter(state.quickFilter.multiDimCol, state.quickFilter.rangeCol);
      state.copilotStatus = cmd.explanation;
      return;
    }

    if (cmd.quickPreset) {
      state.quickFilter.preset = cmd.quickPreset;
      state.subView = 'report';
    }
    if (cmd.quickFx) {
      state.quickFilter.fxExpr = cmd.quickFx;
      state.subView = 'report';
    }

    if (cmd.action === 'calc_column' && cmd.calcName && cmd.calcFormula) {
      state.pqSteps.push({
        id: nextId('pq'),
        type: 'calc_column',
        enabled: true,
        newName: cmd.calcName,
        formula: cmd.calcFormula,
      });
      state.copilotStatus = cmd.explanation;
      return;
    }

    if (cmd.filterCol && cmd.filterVal) {
      const fIdx = findColIdx(cmd.filterCol);
      if (fIdx >= 0) {
        if (!state.slicerCols.includes(fIdx)) state.slicerCols.push(fIdx);
        state.slicers[fIdx] = cmd.filterVal;
      }
    }

    if (cmd.granularity) state.granularity = cmd.granularity;
    if (cmd.forecastSteps !== undefined) state.globalForecastSteps = cmd.forecastSteps;

    const nums = schema.filter((c) => c.kind === 'number');
    const dims = schema.filter((c) => c.kind !== 'number');
    const resolvedMetric = findColIdx(cmd.metricCol);
    const resolvedDim = findColIdx(cmd.dimCol);
    const resolvedX = findColIdx(cmd.xCol);
    const resolvedY = findColIdx(cmd.yCol);

    if (cmd.action === 'add_visual') {
      const vType: PbiVisualType = cmd.visualType || 'bar';
      const fallbackMetric = nums[0]?.index ?? -1;
      const mIdx =
        resolvedY >= 0
          ? resolvedY
          : resolvedMetric >= 0
          ? resolvedMetric
          : fallbackMetric;
      const dIdx =
        resolvedDim >= 0
          ? resolvedDim
          : vType === 'trend' && state.dateCol >= 0
          ? state.dateCol
          : dims[0]?.index ?? 0;
      const xIdx = resolvedX >= 0 ? resolvedX : nums[1]?.index ?? nums[0]?.index ?? 0;
      const agg = cmd.agg || (mIdx >= 0 ? 'sum' : 'count');
      const mLabel = mIdx >= 0 ? schema[mIdx]?.name : 'Bản ghi';
      const dLabel = schema[dIdx]?.name || 'Nhóm';
      const newVis: VisualCardConfig = {
        id: nextId('vis'),
        title: cmd.title || `${mLabel} theo ${dLabel}`,
        type: vType,
        metricCol: mIdx,
        dimCol: dIdx,
        xCol: xIdx,
        agg,
        topN: cmd.topN || 10,
        colSpan: vType === 'trend' || vType === 'pareto' || vType === 'matrix' ? 12 : 6,
        forecastSteps: cmd.forecastSteps ?? (vType === 'trend' ? state.globalForecastSteps : 0),
      };
      state.visuals.push(newVis);
      state.selectedVisualId = newVis.id;
      state.subView = 'report';
      state.copilotStatus = cmd.explanation;
      return;
    }

    if (cmd.action === 'update_selected') {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId) || state.visuals[0];
      if (sel) {
        if (cmd.visualType) sel.type = cmd.visualType;
        if (resolvedMetric >= 0) sel.metricCol = resolvedMetric;
        if (resolvedY >= 0) sel.metricCol = resolvedY;
        if (resolvedX >= 0) sel.xCol = resolvedX;
        if (resolvedDim >= 0) sel.dimCol = resolvedDim;
        if (cmd.agg) sel.agg = cmd.agg;
        if (cmd.topN) sel.topN = cmd.topN;
        if (cmd.forecastSteps !== undefined) sel.forecastSteps = cmd.forecastSteps;
        if (cmd.title) sel.title = cmd.title;
        state.selectedVisualId = sel.id;
      }
      state.subView = 'report';
      state.copilotStatus = cmd.explanation;
      return;
    }

    if (cmd.action === 'forecast') {
      const trendCard = state.visuals.find((v) => v.type === 'trend');
      if (trendCard) {
        trendCard.forecastSteps = cmd.forecastSteps ?? 3;
        state.selectedVisualId = trendCard.id;
      }
      state.subView = 'report';
      state.copilotStatus = cmd.explanation;
      return;
    }

    state.copilotStatus = cmd.explanation;
  };

  window.addEventListener(
    'duck-pbi-apply-spec',
    (ev) => {
      const detail = (ev as CustomEvent<{ spec?: string | PbiCopilotCommand }>).detail;
      if (!detail?.spec) return;
      const { transformed, schema } = getMemoizedDataset();
      const cmd =
        typeof detail.spec === 'string'
          ? parseNaturalLanguageVisualCommand(detail.spec, schema, transformed.rows)
          : detail.spec;
      applyCopilotCommand(cmd, schema);
      redraw();
    },
    { signal: listenerController.signal }
  );

  // ==================== POINTER DRAG & DROP + GLASS TOOLTIP (TAURI SAFE) ====================
  // Mount tooltip directly on document.body so parent modal transform: translate(-50%, -50%)
  // cannot hijack position: fixed coordinates.
  const floatingTipEl = document.createElement('div');
  floatingTipEl.id = 'pbi-floating-tooltip';
  floatingTipEl.className = 'pbi-float-tooltip';
  floatingTipEl.style.display = 'none';
  document.body.appendChild(floatingTipEl);

  listenerController.signal.addEventListener('abort', () => {
    floatingTipEl.remove();
    document.querySelectorAll('.pbi-drag-ghost').forEach((el) => el.remove());
    document.body.classList.remove('pbi-is-dragging');
  });

  const showGlassTooltip = (rawTip: string, clientX: number, clientY: number) => {
    if (!rawTip) return;
    const parts = rawTip.split('|');
    const title = parts[0] || '';
    const value = parts[1] || '';
    const sub = parts[2] || '';
    floatingTipEl.innerHTML =
      `<div class="pbi-tip-title">${esc(title)}</div>` +
      (value ? `<div class="pbi-tip-val">${esc(value)}</div>` : '') +
      (sub ? `<div class="pbi-tip-sub">${esc(sub)}</div>` : '');
    floatingTipEl.style.display = 'block';
    const rect = floatingTipEl.getBoundingClientRect();
    let left = clientX + 14;
    let top = clientY + 14;
    if (left + rect.width > window.innerWidth - 10) left = Math.max(8, clientX - rect.width - 12);
    if (top + rect.height > window.innerHeight - 10) top = Math.max(8, clientY - rect.height - 12);
    floatingTipEl.style.left = `${left}px`;
    floatingTipEl.style.top = `${top}px`;
  };

  const hideGlassTooltip = () => {
    floatingTipEl.style.display = 'none';
  };

  let suppressClickUntil = 0;
  container.addEventListener(
    'click',
    (ev) => {
      if (performance.now() < suppressClickUntil) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    { capture: true, signal: listenerController.signal }
  );

  let activePointerDrag: {
    payload: PointerDragKind;
    startX: number;
    startY: number;
    dragging: boolean;
    ghost: HTMLElement | null;
    lastDropTarget: HTMLElement | null;
    pendingSpan?: CardColSpan;
  } | null = null;

  const clearPointerDragVisuals = (dragToClean?: typeof activePointerDrag) => {
    dragToClean?.ghost?.remove();
    activePointerDrag?.ghost?.remove();
    document.querySelectorAll('.pbi-drag-ghost').forEach((el) => el.remove());
    document.body.classList.remove('pbi-is-dragging');
    dragToClean?.lastDropTarget?.classList.remove('pbi-drop-target');
    activePointerDrag?.lastDropTarget?.classList.remove('pbi-drop-target');
    container.querySelectorAll('.pbi-dragging').forEach((el) => el.classList.remove('pbi-dragging'));
    container.querySelectorAll('.pbi-drop-target').forEach((el) => el.classList.remove('pbi-drop-target'));
  };

  const createDragGhost = (label: string, badge: string, x: number, y: number): HTMLElement => {
    const g = document.createElement('div');
    g.className = 'pbi-drag-ghost';
    g.innerHTML = `<span class="pbi-drag-ghost-badge">${esc(badge)}</span><span>${esc(label)}</span>`;
    g.style.left = `${x + 12}px`;
    g.style.top = `${y + 12}px`;
    document.body.appendChild(g);
    return g;
  };

  container.addEventListener(
    'pointermove',
    (ev) => {
      if (activePointerDrag) return;
      const target = (ev.target as HTMLElement | null)?.closest('[data-pbi-tip]') as HTMLElement | null;
      if (target) {
        showGlassTooltip(target.getAttribute('data-pbi-tip') || '', ev.clientX, ev.clientY);
      } else {
        hideGlassTooltip();
      }
    },
    { signal: listenerController.signal }
  );

  container.addEventListener(
    'pointerleave',
    () => {
      hideGlassTooltip();
    },
    { signal: listenerController.signal }
  );

  const onWindowPointerMove = (ev: PointerEvent) => {
    const drag = activePointerDrag;
    if (!drag) return;

    const dx = ev.clientX - drag.startX;
    const dy = ev.clientY - drag.startY;
    if (!drag.dragging && Math.hypot(dx, dy) < 6) return;

    if (!drag.dragging) {
      drag.dragging = true;
      hideGlassTooltip();
      document.body.classList.add('pbi-is-dragging');
      window.getSelection()?.removeAllRanges();
      if (drag.payload.kind === 'card') {
        container.querySelector(`[data-pbi-card="${drag.payload.visualId}"]`)?.classList.add('pbi-dragging');
        drag.ghost = createDragGhost(drag.payload.title, 'CARD', ev.clientX, ev.clientY);
      } else if (drag.payload.kind === 'kpi') {
        container.querySelector(`[data-pbi-kpi="${drag.payload.key}"]`)?.classList.add('pbi-dragging');
        drag.ghost = createDragGhost(drag.payload.label, 'KPI', ev.clientX, ev.clientY);
      } else if (drag.payload.kind === 'field') {
        drag.ghost = createDragGhost(drag.payload.colName, drag.payload.colKind.toUpperCase(), ev.clientX, ev.clientY);
      } else if (drag.payload.kind === 'resize') {
        drag.ghost = createDragGhost(`Độ rộng: ${drag.payload.startSpan}/12 cột`, 'RESIZE', ev.clientX, ev.clientY);
      }
    }

    if (drag.ghost) {
      drag.ghost.style.left = `${ev.clientX + 12}px`;
      drag.ghost.style.top = `${ev.clientY + 12}px`;
    }

    if (drag.payload.kind === 'resize') {
      const colStepPx = Math.max(45, drag.payload.gridWidth / 12);
      const deltaCols = Math.round(dx / colStepPx);
      const rawSpan = drag.payload.startSpan + deltaCols;
      const snapped: CardColSpan =
        rawSpan <= 5 ? 4 : rawSpan <= 7 ? 6 : rawSpan <= 10 ? 8 : 12;
      drag.pendingSpan = snapped;
      if (drag.ghost) {
        drag.ghost.innerHTML = `<span class="pbi-drag-ghost-badge">RESIZE</span><span>Độ rộng: ${SPAN_LABELS[snapped]} (${snapped}/12 cột)</span>`;
      }
      return;
    }

    if (drag.lastDropTarget) {
      drag.lastDropTarget.classList.remove('pbi-drop-target');
      drag.lastDropTarget = null;
    }

    const hitEls = document.elementsFromPoint(ev.clientX, ev.clientY) as HTMLElement[];
    let candidate: HTMLElement | null = null;
    if (drag.payload.kind === 'card') {
      const srcId = drag.payload.visualId;
      candidate =
        hitEls.find((el) => {
          const cid = el.getAttribute?.('data-pbi-card');
          return cid && cid !== srcId && container.contains(el);
        }) || null;
    } else if (drag.payload.kind === 'kpi') {
      const srcKpi = drag.payload.key;
      candidate =
        hitEls.find((el) => {
          const k = el.getAttribute?.('data-pbi-kpi');
          return k && k !== srcKpi && container.contains(el);
        }) || null;
    } else if (drag.payload.kind === 'field') {
      candidate =
        hitEls.find(
          (el) =>
            container.contains(el) &&
            (el.hasAttribute('data-pbi-well') ||
              el.hasAttribute('data-pbi-card') ||
              el.id === 'pbi-slicer-dropzone')
        ) || null;
    }

    if (candidate) {
      candidate.classList.add('pbi-drop-target');
      drag.lastDropTarget = candidate;
    }
  };

  const onWindowPointerUp = () => {
    const drag = activePointerDrag;
    if (!drag) return;
    activePointerDrag = null;
    const dropTarget = drag.lastDropTarget;
    const wasDragging = drag.dragging;
    const pendingSpan = drag.pendingSpan;
    clearPointerDragVisuals(drag);

    if (!wasDragging) return;
    suppressClickUntil = performance.now() + 140;

    if (drag.payload.kind === 'resize' && pendingSpan) {
      const targetVisId = drag.payload.visualId;
      const vis = state.visuals.find((v) => v.id === targetVisId);
      if (vis && vis.colSpan !== pendingSpan) {
        vis.colSpan = pendingSpan;
        state.selectedVisualId = vis.id;
        state.copilotStatus = `Đã đổi độ rộng "${vis.title}" thành ${SPAN_LABELS[pendingSpan]} (${pendingSpan}/12 cột).`;
        redraw();
      }
      return;
    }

    if (!dropTarget) return;

    if (drag.payload.kind === 'card') {
      const targetId = dropTarget.getAttribute('data-pbi-card') || '';
      const srcVisId = drag.payload.visualId;
      const srcIdx = state.visuals.findIndex((v) => v.id === srcVisId);
      const dstIdx = state.visuals.findIndex((v) => v.id === targetId);
      if (srcIdx >= 0 && dstIdx >= 0 && srcIdx !== dstIdx) {
        const [moved] = state.visuals.splice(srcIdx, 1);
        state.visuals.splice(dstIdx, 0, moved);
        state.selectedVisualId = moved.id;
        state.copilotStatus = `Đã chuyển vị trí biểu đồ "${moved.title}".`;
        redraw();
      }
      return;
    }

    if (drag.payload.kind === 'kpi') {
      const targetKey = dropTarget.getAttribute('data-pbi-kpi') as KpiSlotKey | null;
      const srcKey = drag.payload.key;
      if (targetKey && targetKey !== srcKey) {
        const si = state.kpiOrder.indexOf(srcKey);
        const ti = state.kpiOrder.indexOf(targetKey);
        if (si >= 0 && ti >= 0) {
          const [moved] = state.kpiOrder.splice(si, 1);
          state.kpiOrder.splice(ti, 0, moved);
          redraw();
        }
      }
      return;
    }

    if (drag.payload.kind === 'field') {
      const { colIndex, colName, colKind } = drag.payload;
      if (dropTarget.id === 'pbi-slicer-dropzone') {
        if (!state.slicerCols.includes(colIndex)) {
          if (state.slicerCols.length >= 4) state.slicerCols.shift();
          state.slicerCols.push(colIndex);
        }
        state.copilotStatus = `Đã thêm Slicer [${colName}].`;
        redraw();
        return;
      }
      const wellRole = dropTarget.getAttribute('data-pbi-well');
      if (wellRole) {
        const vis = state.visuals.find((v) => v.id === state.selectedVisualId);
        if (vis) {
          if (wellRole === 'dim') vis.dimCol = colIndex;
          else if (wellRole === 'metric') {
            vis.metricCol = colIndex;
            if (vis.agg === 'count') vis.agg = 'sum';
          } else if (wellRole === 'x') vis.xCol = colIndex;
          state.copilotStatus = `Đã thả [${colName}] vào ${wellRole}.`;
          redraw();
        }
        return;
      }
      const cardId = dropTarget.getAttribute('data-pbi-card');
      if (cardId) {
        const vis = state.visuals.find((v) => v.id === cardId);
        if (vis) {
          if (colKind === 'number') {
            vis.metricCol = colIndex;
            if (vis.agg === 'count') vis.agg = 'sum';
          } else {
            vis.dimCol = colIndex;
          }
          state.selectedVisualId = vis.id;
          state.copilotStatus = `Đã gán [${colName}] vào "${vis.title}".`;
          redraw();
        }
      }
    }
  };

  window.addEventListener('pointermove', onWindowPointerMove, { signal: listenerController.signal });
  window.addEventListener('pointerup', onWindowPointerUp, { signal: listenerController.signal });
  window.addEventListener('pointercancel', onWindowPointerUp, { signal: listenerController.signal });
  window.addEventListener('blur', onWindowPointerUp, { signal: listenerController.signal });

  const redraw = () => {
    const { transformed, schema, statsMap } = getMemoizedDataset();
    const cols = transformed.columns;
    const allRows = transformed.rows;
    const numericCols = schema.filter((c) => c.kind === 'number');
    const dateCols = schema.filter((c) => c.kind === 'date');

    // Clamp column indices safely after Power Query drops/adds
    if (state.dateCol >= cols.length) state.dateCol = dateCols[0]?.index ?? -1;
    state.slicerCols = state.slicerCols.filter((ci) => ci >= 0 && ci < cols.length);
    if (state.quickFilter.multiDimCol >= cols.length) state.quickFilter.multiDimCol = cols.length > 0 ? 0 : -1;
    if (state.quickFilter.rangeCol >= cols.length) state.quickFilter.rangeCol = numericCols[0]?.index ?? -1;
    for (const v of state.visuals) {
      if (v.metricCol >= cols.length) v.metricCol = numericCols[0]?.index ?? -1;
      if (v.dimCol >= cols.length) v.dimCol = 0;
      if (v.xCol >= cols.length) v.xCol = numericCols[0]?.index ?? 0;
    }
    if (!state.visuals.some((v) => v.id === state.selectedVisualId) && state.visuals.length > 0) {
      state.selectedVisualId = state.visuals[0].id;
    }

    const selectedVis =
      state.visuals.find((v) => v.id === state.selectedVisualId) || state.visuals[0] || null;
    const primaryMetricCol = selectedVis ? selectedVis.metricCol : numericCols[0]?.index ?? -1;
    const primaryAgg = selectedVis ? selectedVis.agg : primaryMetricCol >= 0 ? 'sum' : 'count';
    const primaryMetricLabel = primaryMetricCol >= 0 ? cols[primaryMetricCol] : 'Số bản ghi';

    const slicerRows = allRows.filter((r) => {
      for (const [colKey, want] of Object.entries(state.slicers)) {
        if (!want) continue;
        const val = String(r[Number(colKey)] ?? '').trim() || '(Trống)';
        if (val !== want) return false;
      }
      if (state.crossFilter && state.crossFilter.col < cols.length) {
        const val = String(r[state.crossFilter.col] ?? '').trim() || '(Trống)';
        if (val !== state.crossFilter.val) return false;
      }
      return true;
    });

    const qfResult = applyQuickFilters(slicerRows, cols, primaryMetricCol, state.quickFilter, statsMap);
    const filteredRows = qfResult.rows;

    const summarizeRows = (rows: string[][]) => {
      const vals: number[] = [];
      const raws: string[] = [];
      let sum = 0;
      for (const r of rows) {
        const rawStr = String(r[primaryMetricCol >= 0 ? primaryMetricCol : 0] ?? '').trim();
        const v = primaryMetricCol >= 0 ? parseNumberCell(r[primaryMetricCol]) : 1;
        if (primaryMetricCol >= 0 && v === null && primaryAgg !== 'distinct' && primaryAgg !== 'count') continue;
        const num = v ?? 1;
        vals.push(num);
        raws.push(rawStr);
        sum += num;
      }
      return {
        val: computeAggregation(vals, raws, primaryAgg),
        avg: vals.length > 0 ? sum / vals.length : 0,
        count: vals.length,
      };
    };

    const totalAll = summarizeRows(allRows);
    const totalFiltered = summarizeRows(filteredRows);
    const sharePct =
      totalAll.val !== 0 ? Math.max(0, Math.min(100, (totalFiltered.val / totalAll.val) * 100)) : 100;
    const rowPct = allRows.length > 0 ? (filteredRows.length / allRows.length) * 100 : 100;

    const tiGlobal = computeTimeIntelligence(
      filteredRows,
      state.dateCol,
      primaryMetricCol,
      primaryAgg,
      state.granularity,
      state.dateFrom,
      state.dateTo,
      state.globalForecastSteps
    );

    const activeFilterPills: Array<{ label: string; kind: 'slicer' | 'cf' | 'date' | 'qf'; col?: number }> = [];
    for (const [colKey, val] of Object.entries(state.slicers)) {
      if (val) activeFilterPills.push({ label: `${cols[Number(colKey)]}: ${val}`, kind: 'slicer', col: Number(colKey) });
    }
    if (state.crossFilter) {
      activeFilterPills.push({
        label: `Cross-Filter ${cols[state.crossFilter.col]}: ${state.crossFilter.val}`,
        kind: 'cf',
      });
    }
    if (state.dateFrom || state.dateTo) {
      activeFilterPills.push({
        label: `Ngày: ${state.dateFrom || '...'} -> ${state.dateTo || '...'}`,
        kind: 'date',
      });
    }
    if (state.quickFilter.searchText.trim()) {
      activeFilterPills.push({ label: `Tìm: "${state.quickFilter.searchText.trim()}"`, kind: 'qf' });
    }
    if (state.quickFilter.preset !== 'none') {
      const pLbl = QF_PRESET_BTNS.find((p) => p.key === state.quickFilter.preset)?.label || state.quickFilter.preset;
      activeFilterPills.push({ label: `Preset: ${pLbl}`, kind: 'qf' });
    }
    if (state.quickFilter.rangeCol >= 0 && (state.quickFilter.rangeMin.trim() || state.quickFilter.rangeMax.trim())) {
      activeFilterPills.push({
        label: `${cols[state.quickFilter.rangeCol]}: [${state.quickFilter.rangeMin || '-inf'} .. ${state.quickFilter.rangeMax || '+inf'}]`,
        kind: 'qf',
      });
    }
    if (state.quickFilter.multiDimCol >= 0 && state.quickFilter.multiValues.length > 0) {
      activeFilterPills.push({
        label: `${state.quickFilter.multiExclude ? 'Loại trừ' : 'Chọn'} ${cols[state.quickFilter.multiDimCol]}: ${state.quickFilter.multiValues.join(', ')}`,
        kind: 'qf',
      });
    }
    if (state.quickFilter.fxExpr.trim() && !qfResult.fxError) {
      activeFilterPills.push({ label: `fx: ${state.quickFilter.fxExpr.trim()}`, kind: 'qf' });
    }

    const kpiCardMap: Record<KpiSlotKey, string> = {
      metric: `
        <div class="pbi-kpi" data-pbi-kpi="metric" title="Kéo thẻ KPI để đổi vị trí">
          <div class="pbi-kpi-lbl">${esc(AGG_LABELS[primaryAgg])} — ${esc(primaryMetricLabel)}</div>
          <div class="pbi-kpi-val">${esc(fmtNum(totalFiltered.val))}</div>
          <div class="pbi-kpi-bar"><div style="width:${sharePct.toFixed(1)}%;"></div></div>
          <div class="pbi-kpi-sub">${sharePct.toFixed(1)}% so với toàn tập (${esc(fmtNum(totalAll.val))})</div>
        </div>`,
      avg: `
        <div class="pbi-kpi" data-pbi-kpi="avg" title="Kéo thẻ KPI để đổi vị trí">
          <div class="pbi-kpi-lbl">TRUNG BÌNH / BẢN GHI</div>
          <div class="pbi-kpi-val" style="color:#38bdf8;">${esc(fmtNum(totalFiltered.avg))}</div>
          <div class="pbi-kpi-sub">${fmtNum(totalFiltered.count)} giá trị hợp lệ</div>
        </div>`,
      rows: `
        <div class="pbi-kpi" data-pbi-kpi="rows" title="Kéo thẻ KPI để đổi vị trí">
          <div class="pbi-kpi-lbl">BẢN GHI ĐANG LỌC</div>
          <div class="pbi-kpi-val" style="color:#34d399;">${fmtNum(filteredRows.length)} <span style="font-size:11px;color:#94a3b8;">/ ${fmtNum(allRows.length)}</span></div>
          <div class="pbi-kpi-sub">Chiếm ${rowPct.toFixed(1)}% dữ liệu hiện hành</div>
        </div>`,
      growth: `
        <div class="pbi-kpi" data-pbi-kpi="growth" title="Kéo thẻ KPI để đổi vị trí">
          <div class="pbi-kpi-lbl">TĂNG TRƯỞNG &amp; DỰ BÁO</div>
          <div class="pbi-kpi-val" style="color:${
            tiGlobal.growthPct === null
              ? '#fbbf24'
              : tiGlobal.growthPct >= 0
              ? '#34d399'
              : '#f87171'
          };">${
            tiGlobal.growthPct !== null
              ? `${tiGlobal.growthPct >= 0 ? '+' : ''}${tiGlobal.growthPct.toFixed(1)}%`
              : `${state.visuals.length} Chart`
          }</div>
          <div class="pbi-kpi-sub">${
            tiGlobal.growthPct !== null
              ? `${tiGlobal.growthLabel} | R2 = ${tiGlobal.r2 !== null ? tiGlobal.r2.toFixed(2) : '--'}`
              : 'Kéo tiêu đề card để sắp xếp'
          }</div>
        </div>`,
    };

    const renderVisualBody = (vis: VisualCardConfig): { bodyHtml: string; badge: string } => {
      const mLabel = vis.metricCol >= 0 ? cols[vis.metricCol] : 'Số dòng';
      const dLabel = cols[vis.dimCol] || 'Nhóm';

      if (vis.type === 'bar') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
        const top = buckets.slice(0, vis.topN);
        const maxVal = Math.max(...top.map((b) => Math.abs(b.value)), 1);
        const sumAll = buckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
        const html =
          top.length > 0
            ? `<div class="pbi-bars">${top
                .map((b, idx) => {
                  const pct = Math.max(3, (Math.abs(b.value) / maxVal) * 100);
                  const share = ((Math.max(0, b.value) / sumAll) * 100).toFixed(1);
                  const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                  const isDim = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val !== b.label;
                  const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
                  return `<div class="pbi-bar-row ${isAct ? 'active' : ''} ${isDim ? 'dimmed' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${esc(b.label)}" data-pbi-tip="${esc(tip)}">
                    <div class="pbi-bar-lbl">${esc(b.label)}</div>
                    <div class="pbi-bar-track"><div class="pbi-bar-fill" style="width:${pct.toFixed(1)}%;background:${PALETTE[idx % PALETTE.length]};"></div></div>
                    <div class="pbi-bar-val">${esc(fmtNum(b.value))}</div>
                  </div>`;
                })
                .join('')}</div>`
            : `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc.</div>`;
        return { bodyHtml: html, badge: `BAR TOP ${top.length}` };
      }

      if (vis.type === 'column') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg).slice(0, vis.topN);
        return {
          bodyHtml: buildColumnSvg(buckets, vis.dimCol, state.crossFilter),
          badge: `COL TOP ${buckets.length}`,
        };
      }

      if (vis.type === 'pareto') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
        const res = buildParetoSvg(buckets, vis.topN, vis.dimCol, state.crossFilter);
        const meta = `<div class="pbi-trend-meta">
          <span><i style="background:#38bdf8;"></i>Nhóm cốt lõi (<=80%): <b>${res.vitalFewCount}</b>/${buckets.length}</span>
          <span><i style="background:#fbbf24;"></i>Top 2 chiếm: <b>${res.top2Pct.toFixed(1)}%</b></span>
        </div>`;
        return { bodyHtml: `${meta}${res.svg}`, badge: 'PARETO 80/20' };
      }

      if (vis.type === 'donut') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
        const sumPos = buckets.reduce((s, b) => s + Math.max(0, b.value), 0);
        const activeVal = state.crossFilter?.col === vis.dimCol ? state.crossFilter.val : null;
        const html = `
          <div class="pbi-donut-layout">
            ${buildDonutSvg(buckets, activeVal, sumPos)}
            <div class="pbi-donut-leg">
              ${buckets
                .slice(0, 7)
                .map((b, idx) => {
                  const share = sumPos > 0 ? ((Math.max(0, b.value) / sumPos) * 100).toFixed(1) : '0.0';
                  const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                  const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
                  return `<div class="pbi-leg-item ${isAct ? 'active' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${esc(b.label)}" data-pbi-tip="${esc(tip)}">
                    <span class="pbi-leg-dot" style="background:${PALETTE[idx % PALETTE.length]}"></span>
                    <span class="pbi-leg-name">${esc(b.label)}</span>
                    <span class="pbi-leg-val">${share}%</span>
                  </div>`;
                })
                .join('')}
            </div>
          </div>`;
        return { bodyHtml: html, badge: 'DONUT' };
      }

      if (vis.type === 'trend') {
        const useDateCol =
          schema[vis.dimCol]?.kind === 'date' ? vis.dimCol : state.dateCol >= 0 ? state.dateCol : -1;
        const fcSteps = vis.forecastSteps > 0 ? vis.forecastSteps : state.globalForecastSteps;
        const ti = computeTimeIntelligence(
          filteredRows,
          useDateCol,
          vis.metricCol,
          vis.agg,
          state.granularity,
          state.dateFrom,
          state.dateTo,
          fcSteps
        );
        const gTxt =
          ti.growthPct !== null
            ? `<span style="color:${ti.growthPct >= 0 ? '#34d399' : '#f87171'};font-weight:700;">${ti.growthLabel}: ${ti.growthPct >= 0 ? '+' : ''}${ti.growthPct.toFixed(1)}%</span>`
            : '';
        const r2Txt = ti.r2 !== null ? `<span>R2: <b>${ti.r2.toFixed(2)}</b></span>` : '';
        const fcBadge =
          ti.forecastPoints.length > 0
            ? `<span style="color:#34d399;">Dự báo +${ti.forecastPoints.length} kỳ (95% CI)</span>`
            : '';
        const legendBar = `<div class="pbi-trend-meta">
          <span><i style="background:#38bdf8;"></i>Thực tế (${ti.points.length})</span>
          <span><i style="background:#fbbf24;"></i>SMA-3</span>
          ${fcBadge ? `<span><i style="background:#34d399;"></i>${fcBadge}</span>` : ''}
          ${gTxt} ${r2Txt}
        </div>`;
        return {
          bodyHtml: `${legendBar}${buildTrendForecastSvg(ti.points, ti.forecastPoints)}`,
          badge: fcSteps > 0 ? `TREND +${fcSteps}` : 'TREND',
        };
      }

      if (vis.type === 'scatter') {
        const xIdx = vis.xCol >= 0 ? vis.xCol : numericCols[1]?.index ?? 0;
        const yIdx = vis.metricCol >= 0 ? vis.metricCol : numericCols[0]?.index ?? 0;
        const res = buildScatterSvg(
          filteredRows,
          xIdx,
          yIdx,
          cols[xIdx] || 'X',
          cols[yIdx] || 'Y'
        );
        const rTxt =
          res.pearson !== null
            ? `<div class="pbi-trend-meta"><span>X: <b>${esc(cols[xIdx] || '')}</b></span><span>Y: <b>${esc(cols[yIdx] || '')}</b></span><span>Pearson r = <b style="color:${res.pearson >= 0 ? '#34d399' : '#f43f5e'};">${res.pearson.toFixed(3)}</b> (${res.count} điểm)</span></div>`
            : '';
        return { bodyHtml: `${rTxt}${res.svg}`, badge: 'SCATTER XY' };
      }

      if (vis.type === 'kpi') {
        const vals: number[] = [];
        const raws: string[] = [];
        let sum = 0;
        let max = -Infinity;
        let min = Infinity;
        for (const r of filteredRows) {
          const rawStr = String(r[vis.metricCol >= 0 ? vis.metricCol : vis.dimCol] ?? '').trim();
          const v = vis.metricCol >= 0 ? parseNumberCell(r[vis.metricCol]) : 1;
          if (vis.metricCol >= 0 && v === null && vis.agg !== 'distinct' && vis.agg !== 'count') continue;
          const n = v ?? 1;
          vals.push(n);
          raws.push(rawStr);
          sum += n;
          if (n > max) max = n;
          if (n < min) min = n;
        }
        const aggVal = computeAggregation(vals, raws, vis.agg);
        const cnt = vals.length;
        const html = `
          <div class="pbi-focus-kpi">
            <div class="pbi-focus-kpi-lbl">${esc(AGG_LABELS[vis.agg])} — ${esc(mLabel)}</div>
            <div class="pbi-focus-kpi-val">${esc(fmtNum(aggVal))}</div>
            <div class="pbi-focus-kpi-sub">TB: <b>${esc(fmtNum(cnt > 0 ? sum / cnt : 0))}</b> | Min: <b>${esc(fmtNum(min === Infinity ? 0 : min))}</b> | Max: <b>${esc(fmtNum(max === -Infinity ? 0 : max))}</b> | N = ${cnt}</div>
          </div>`;
        return { bodyHtml: html, badge: 'KPI CARD' };
      }

      // Matrix
      const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
      const top = buckets.slice(0, vis.topN);
      const maxVal = Math.max(...top.map((b) => Math.abs(b.value)), 1);
      const sumVal = buckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
      const html = `
        <div class="pbi-matrix-wrap">
          <table class="pbi-matrix">
            <thead>
              <tr>
                <th>${esc(dLabel)}</th>
                <th style="text-align:right;">Dòng</th>
                <th style="text-align:right;">${esc(AGG_LABELS[vis.agg])}</th>
                <th style="text-align:right;">Tỷ trọng</th>
              </tr>
            </thead>
            <tbody>
              ${top
                .map((b) => {
                  const share = (Math.max(0, b.value) / sumVal) * 100;
                  const barW = Math.max(4, (Math.abs(b.value) / maxVal) * 100);
                  const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                  const tip = `${b.label}|${fmtNum(b.value)} (${share.toFixed(1)}%)|${b.count} dòng • Bấm để Cross-Filter`;
                  return `<tr class="${isAct ? 'active' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${esc(b.label)}" data-pbi-tip="${esc(tip)}" style="cursor:pointer;">
                    <td>${esc(b.label)}</td>
                    <td style="text-align:right;color:#94a3b8;">${b.count}</td>
                    <td style="text-align:right;font-weight:700;position:relative;">
                      <span class="pbi-cell-bar" style="width:${barW.toFixed(1)}%;"></span>
                      <span style="position:relative;z-index:1;">${esc(fmtNum(b.value))}</span>
                    </td>
                    <td style="text-align:right;color:#7dd3fc;">${share.toFixed(1)}%</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
      return { bodyHtml: html, badge: `MATRIX ${top.length}` };
    };

    const barPresets: Array<{ key: QuickFilterPreset; label: string; title: string }> = [
      { key: 'none', label: 'Tất cả', title: 'Hiển thị toàn bộ' },
      { key: 'top10pct', label: 'Top 10%', title: 'Giữ >= phân vị P90' },
      { key: 'above_avg', label: '> TB', title: 'Lớn hơn trung bình cột' },
      { key: 'clean_iqr', label: 'Bỏ ngoại lai', title: 'Loại bỏ ngoại lai IQR' },
    ];
    const hasCustomPresetInDrawer =
      state.quickFilter.preset !== 'none' &&
      !barPresets.some((p) => p.key === state.quickFilter.preset);

    const drawerBodyHtml =
      state.filterDrawerTab === 'quick'
        ? `<div class="pbi-qf-row">
            <span class="pbi-drawer-lbl">Bộ lọc nhanh:</span>
            <div class="pbi-qf-presets">
              ${QF_PRESET_BTNS.map(
                (p) =>
                  `<button class="pbi-qf-btn ${state.quickFilter.preset === p.key ? 'active' : ''}" type="button" data-pbi-qf-preset="${p.key}" title="${esc(p.title)}">${esc(p.label)}</button>`
              ).join('')}
            </div>
          </div>
          <div class="pbi-qf-row">
            <select id="pbi-qf-multi-col" class="dash-select" style="max-width:140px;" title="Chọn cột lọc nhiều chip">
              ${cols
                .map(
                  (c, ci) =>
                    `<option value="${ci}" ${state.quickFilter.multiDimCol === ci ? 'selected' : ''}>Nhóm: ${esc(c)}</option>`
                )
                .join('')}
            </select>
            <button id="btn-pbi-qf-exclude" class="pbi-qf-btn ${state.quickFilter.multiExclude ? 'active' : ''}" type="button" title="Đảo lọc: loại trừ các chip đang chọn">${
              state.quickFilter.multiExclude ? 'Chế độ: Loại trừ' : 'Chế độ: Giữ lại'
            }</button>
            <div class="pbi-qf-chips">
              ${(() => {
                const mc = state.quickFilter.multiDimCol;
                if (mc < 0 || mc >= cols.length) return '';
                return getColumnFrequencies(mc, allRows)
                  .slice(0, 8)
                  .map(([val, cnt]) => {
                    const isSel = state.quickFilter.multiValues.includes(val);
                    const cls = isSel ? (state.quickFilter.multiExclude ? 'excluded' : 'active') : '';
                    return `<button class="pbi-qf-chip ${cls}" type="button" data-pbi-qf-chip="${esc(val)}" title="${esc(val)} (${cnt} dòng)">${esc(val)}</button>`;
                  })
                  .join('');
              })()}
            </div>
          </div>
          ${
            state.slicerCols.length > 0
              ? `<div class="pbi-qf-row">
                  <span class="pbi-drawer-lbl">Slicers đang gắn:</span>
                  ${state.slicerCols
                    .map(
                      (ci) =>
                        `<span class="pbi-pill" style="display:inline-flex;align-items:center;gap:5px;">${esc(cols[ci])}<button class="pbi-slicer-rm" type="button" data-pbi-rm-slicer="${ci}" title="Gỡ Slicer" style="width:16px;height:16px;font-size:11px;border:none;background:transparent;">&times;</button></span>`
                    )
                    .join('')}
                </div>`
              : ''
          }`
        : state.filterDrawerTab === 'time'
        ? `<div class="pbi-time-group">
            <span class="pbi-drawer-lbl">Cột ngày:</span>
            <select id="pbi-date-col-sel" class="dash-select" title="Cột thời gian">
              <option value="-1" ${state.dateCol === -1 ? 'selected' : ''}>Chuỗi tuần tự</option>
              ${dateCols
                .map(
                  (dc) =>
                    `<option value="${dc.index}" ${state.dateCol === dc.index ? 'selected' : ''}>${esc(dc.name)}</option>`
                )
                .join('')}
            </select>
            ${
              state.dateCol >= 0
                ? `<input id="pbi-date-from" class="dash-input" type="date" value="${esc(state.dateFrom)}" title="Từ ngày" />
                   <input id="pbi-date-to" class="dash-input" type="date" value="${esc(state.dateTo)}" title="Đến ngày" />
                   <div class="pbi-gran-group">
                     ${(['day', 'week', 'month', 'quarter', 'year'] as TimeGranularity[])
                       .map((g) => {
                         const lblMap: Record<TimeGranularity, string> = {
                           day: 'Ngày',
                           week: 'Tuần',
                           month: 'Tháng',
                           quarter: 'Quý',
                           year: 'Năm',
                         };
                         return `<button class="pbi-gran-btn ${state.granularity === g ? 'active' : ''}" type="button" data-pbi-gran="${g}">${lblMap[g]}</button>`;
                       })
                       .join('')}
                   </div>`
                : ''
            }
            <select id="pbi-forecast-sel" class="dash-select" title="Dự báo OLS">
              <option value="0" ${state.globalForecastSteps === 0 ? 'selected' : ''}>Dự báo: Tắt</option>
              <option value="3" ${state.globalForecastSteps === 3 ? 'selected' : ''}>Dự báo +3 kỳ</option>
              <option value="6" ${state.globalForecastSteps === 6 ? 'selected' : ''}>Dự báo +6 kỳ</option>
            </select>
          </div>`
        : `<div class="pbi-qf-row">
            <span class="pbi-drawer-lbl">Khoảng số:</span>
            <select id="pbi-qf-range-col" class="dash-select" style="max-width:135px;" title="Chọn cột số lọc Min-Max">
              <option value="-1" ${state.quickFilter.rangeCol < 0 ? 'selected' : ''}>Chọn cột số...</option>
              ${numericCols
                .map(
                  (nc) =>
                    `<option value="${nc.index}" ${state.quickFilter.rangeCol === nc.index ? 'selected' : ''}>${esc(nc.name)}</option>`
                )
                .join('')}
            </select>
            <input id="pbi-qf-min" class="dash-input" type="number" step="any" value="${esc(state.quickFilter.rangeMin)}" placeholder="Min" style="width:78px;" />
            <input id="pbi-qf-max" class="dash-input" type="number" step="any" value="${esc(state.quickFilter.rangeMax)}" placeholder="Max" style="width:78px;" />
            <button id="btn-pbi-qf-range" class="btn-tiny" type="button">Lọc số</button>
          </div>
          <div class="pbi-qf-row">
            <span class="pbi-slicer-tag">fx FILTER</span>
            <input id="pbi-qf-fx" class="dash-input" type="text" value="${esc(state.quickFilter.fxExpr)}" placeholder="vd: [Col] > COL_AVG([Col])" style="flex:1;min-width:170px;" />
            <button id="btn-pbi-qf-fx" class="btn-tiny accent" type="button">Áp dụng fx</button>
          </div>
          <div class="pbi-qf-row" style="gap:5px;">
            <span class="pbi-drawer-lbl">Mẫu nhanh:</span>
            ${(() => {
              const sampleCol = cols[primaryMetricCol >= 0 ? primaryMetricCol : numericCols[0]?.index ?? 0] || 'Value';
              return `
                <button class="pbi-fn-chip" type="button" data-pbi-qf-fx-sample="[${esc(sampleCol)}] > COL_AVG([${esc(sampleCol)}])">&gt; TB cột</button>
                <button class="pbi-fn-chip" type="button" data-pbi-qf-fx-sample="ABS(ZSCORE([${esc(sampleCol)}])) > 1.5">Ngoại lai |Z|&gt;1.5</button>
                <button class="pbi-fn-chip" type="button" data-pbi-qf-fx-sample="RANK_PCT([${esc(sampleCol)}]) >= 90">Top P90</button>
              `;
            })()}
            ${qfResult.fxError ? `<span class="pbi-qf-err">${esc(qfResult.fxError)}</span>` : ''}
          </div>`;

    const tplButtons: Array<{ key: ReportTemplateKey; label: string }> = [
      { key: 'executive', label: 'Executive' },
      { key: 'pareto', label: 'Pareto 80/20' },
      { key: 'anomaly', label: 'Bất thường' },
      { key: 'forecast', label: 'Dự báo' },
    ];

    const reportHtml = `
      <div class="pbi-workspace ${state.sidebarOpen ? '' : 'sidebar-hidden'}">
        <div class="pbi-main-col">
          <!-- THANH 2: TEMPLATES, SLICERS & QUICK PRESETS -->
          <div id="pbi-slicer-dropzone" class="pbi-quick-strip pbi-slicer-dropzone">
            <div class="pbi-quick-left">
              <div class="pbi-tpl-group" title="Chuyển nhanh mẫu báo cáo chuyên gia">
                ${tplButtons
                  .map(
                    (tb) =>
                      `<button class="pbi-tpl-btn ${state.activeTemplate === tb.key ? 'active' : ''}" type="button" data-pbi-tpl="${tb.key}">${tb.label}</button>`
                  )
                  .join('')}
              </div>
              ${state.slicerCols
                .slice(0, 2)
                .map((ci) => {
                  const vals = getColumnFrequencies(ci, allRows)
                    .map(([v]) => v)
                    .filter((v) => v !== '(Trống)')
                    .sort((a, b) => a.localeCompare(b));
                  const cur = state.slicers[ci] || '';
                  return `<select class="dash-select pbi-slicer-sel" data-pbi-slicer="${ci}" title="Lọc theo ${esc(cols[ci])}">
                    <option value="">${esc(cols[ci])}: Tất cả (${vals.length})</option>
                    ${vals
                      .slice(0, 80)
                      .map((v) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(v)}</option>`)
                      .join('')}
                  </select>`;
                })
                .join('')}
            </div>

            <div class="pbi-quick-mid">
              ${barPresets
                .map(
                  (p) =>
                    `<button class="pbi-qf-btn ${state.quickFilter.preset === p.key ? 'active' : ''}" type="button" data-pbi-qf-preset="${p.key}" title="${esc(p.title)}">${esc(p.label)}</button>`
                )
                .join('')}
              ${
                hasCustomPresetInDrawer
                  ? `<span class="pbi-pill">${esc(QF_PRESET_BTNS.find((x) => x.key === state.quickFilter.preset)?.label || state.quickFilter.preset)}</span>`
                  : ''
              }
            </div>

            <div class="pbi-quick-right">
              ${
                activeFilterPills.length > 0
                  ? `<button id="btn-pbi-reset" class="btn-tiny danger" type="button">Đặt lại (${activeFilterPills.length})</button>`
                  : ''
              }
            </div>
          </div>

          ${
            state.filterDrawerOpen
              ? `<div class="pbi-filter-drawer">
                  <div class="pbi-drawer-head">
                    <div class="pbi-drawer-tabs">
                      <button class="pbi-drawer-tab ${state.filterDrawerTab === 'quick' ? 'active' : ''}" type="button" data-pbi-dtab="quick">Lọc nhanh &amp; Nhóm</button>
                      <button class="pbi-drawer-tab ${state.filterDrawerTab === 'time' ? 'active' : ''}" type="button" data-pbi-dtab="time">Thời gian &amp; Dự báo</button>
                      <button class="pbi-drawer-tab ${state.filterDrawerTab === 'fx' ? 'active' : ''}" type="button" data-pbi-dtab="fx">Khoảng số &amp; fx</button>
                    </div>
                    <button id="btn-pbi-close-drawer" class="pbi-mini-icon" type="button" title="Đóng ngăn lọc">&times;</button>
                  </div>
                  <div class="pbi-drawer-body">${drawerBodyHtml}</div>
                </div>`
              : ''
          }

          ${
            activeFilterPills.length > 0
              ? `<div class="pbi-active-pills">${activeFilterPills
                  .map((p) => `<span class="pbi-pill">${esc(p.label)}</span>`)
                  .join('')}</div>`
              : ''
          }

          <!-- DRAGGABLE KPI CARDS ROW -->
          <div class="pbi-kpi-row">
            ${state.kpiOrder.map((k) => kpiCardMap[k]).join('')}
          </div>

          <!-- 12-COLUMN DRAGGABLE & RESIZABLE VISUALS GRID -->
          <div class="pbi-grid">
            ${state.visuals
              .map((vis) => {
                const { bodyHtml, badge } = renderVisualBody(vis);
                const isSel = vis.id === state.selectedVisualId;
                const colSpan = normalizeColSpan(vis.colSpan ?? vis.span);
                return `
                  <div class="pbi-tile pbi-col-${colSpan} ${isSel ? 'selected' : ''}" data-pbi-card="${vis.id}">
                    <div class="pbi-tile-head" title="Kéo tiêu đề để đổi vị trí • Kéo góc phải dưới để đổi cỡ">
                      <div class="pbi-tile-title-wrap">
                        <span class="pbi-drag-grip">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/></svg>
                        </span>
                        <span class="pbi-tile-title" title="${esc(vis.title)}">${esc(vis.title)}</span>
                      </div>
                      <div class="pbi-tile-actions">
                        <span class="pbi-tile-badge">${esc(badge)}</span>
                        <button class="pbi-mini-icon" type="button" data-pbi-edit="${vis.id}" title="Mở Sidebar tùy chỉnh card này">Sửa</button>
                        <button class="pbi-mini-icon" type="button" data-pbi-span="${vis.id}" title="Đổi cỡ 1/3 -> 1/2 -> 2/3 -> Full">${SPAN_LABELS[colSpan]}</button>
                        <button class="pbi-mini-icon" type="button" data-pbi-dup="${vis.id}" title="Nhân bản biểu đồ">+</button>
                        ${
                          state.visuals.length > 1
                            ? `<button class="pbi-mini-icon danger" type="button" data-pbi-del="${vis.id}" title="Xóa biểu đồ">&times;</button>`
                            : ''
                        }
                      </div>
                    </div>
                    <div class="pbi-tile-body">${bodyHtml}</div>
                    <div class="pbi-resize-handle" data-pbi-resize="${vis.id}" title="Kéo ngang để đổi độ rộng (4 / 6 / 8 / 12 cột)"></div>
                  </div>`;
              })
              .join('')}
          </div>
        </div>

        ${
          state.sidebarOpen
            ? `<aside class="pbi-sidebar">
                <div class="pbi-panel">
                  <div class="pbi-panel-head">
                    <span>VISUALIZATIONS</span>
                    <button id="btn-pbi-add-from-side" class="pbi-mini-icon" type="button" title="Tạo biểu đồ mới">+ Mới</button>
                  </div>
                  <div class="pbi-viz-grid">
                    ${VISUAL_TYPES.map(
                      (vt) =>
                        `<button class="pbi-viz-btn ${selectedVis?.type === vt.type ? 'active' : ''}" type="button" data-pbi-set-type="${vt.type}" title="Đổi thành ${vt.label}">
                          ${vt.svg}
                          <span>${vt.short}</span>
                        </button>`
                    ).join('')}
                  </div>
                </div>

                ${
                  selectedVis
                    ? `<div class="pbi-panel">
                        <div class="pbi-panel-head">
                          <span>CẤU HÌNH CARD ĐANG CHỌN</span>
                        </div>
                        <div class="pbi-inspector-fields">
                          <label class="pbi-field">
                            <span>Tiêu đề</span>
                            <input id="pbi-vis-title-inp" class="dash-input" type="text" value="${esc(selectedVis.title)}" />
                          </label>
                          <div class="pbi-well" data-pbi-well="dim">
                            <span class="pbi-well-lbl">Trục / Nhóm (Kéo cột vào đây)</span>
                            <select id="pbi-vis-dim-sel" class="dash-select">
                              ${cols
                                .map(
                                  (c, ci) =>
                                    `<option value="${ci}" ${selectedVis.dimCol === ci ? 'selected' : ''}>${esc(c)}</option>`
                                )
                                .join('')}
                            </select>
                          </div>
                          <div class="pbi-well" data-pbi-well="metric">
                            <span class="pbi-well-lbl">${
                              selectedVis.type === 'scatter' ? 'Trục Y (Số)' : 'Giá trị / Measure'
                            }</span>
                            <select id="pbi-vis-metric-sel" class="dash-select">
                              <option value="-1" ${selectedVis.metricCol === -1 ? 'selected' : ''}>* Đếm bản ghi</option>
                              ${numericCols
                                .map(
                                  (nc) =>
                                    `<option value="${nc.index}" ${selectedVis.metricCol === nc.index ? 'selected' : ''}>${esc(nc.name)}</option>`
                                )
                                .join('')}
                            </select>
                          </div>
                          ${
                            selectedVis.type === 'scatter'
                              ? `<div class="pbi-well" data-pbi-well="x">
                                  <span class="pbi-well-lbl">Trục X (Số)</span>
                                  <select id="pbi-vis-x-sel" class="dash-select">
                                    ${numericCols
                                      .map(
                                        (nc) =>
                                          `<option value="${nc.index}" ${selectedVis.xCol === nc.index ? 'selected' : ''}>${esc(nc.name)}</option>`
                                      )
                                      .join('')}
                                  </select>
                                </div>`
                              : ''
                          }
                          <div class="pbi-two-cols">
                            <label class="pbi-field">
                              <span>Phép tính</span>
                              <select id="pbi-vis-agg-sel" class="dash-select">
                                ${ALL_AGG_MODES.map(
                                  (a) =>
                                    `<option value="${a}" ${selectedVis.agg === a ? 'selected' : ''}>${AGG_LABELS[a]}</option>`
                                ).join('')}
                              </select>
                            </label>
                            <label class="pbi-field">
                              <span>Top N</span>
                              <select id="pbi-vis-topn-sel" class="dash-select">
                                ${[5, 8, 10, 15, 20]
                                  .map(
                                    (n) =>
                                      `<option value="${n}" ${selectedVis.topN === n ? 'selected' : ''}>Top ${n}</option>`
                                  )
                                  .join('')}
                              </select>
                            </label>
                          </div>
                        </div>
                      </div>`
                    : ''
                }

                <div class="pbi-panel">
                  <div class="pbi-panel-head">
                    <span>FIELDS (${schema.length})</span>
                    <span style="font-size:9.5px;color:#64748b;">Kéo thả</span>
                  </div>
                  <input id="pbi-field-search" class="dash-input" type="text" placeholder="Tìm cột..." value="${esc(state.fieldSearchText)}" />
                  <div id="pbi-fields-list" class="pbi-fields-list">
                    ${schema
                      .map((col) => {
                        const badgeTxt = col.isCalculated
                          ? 'fx'
                          : col.kind === 'number'
                          ? '#'
                          : col.kind === 'date'
                          ? 'Date'
                          : 'Abc';
                        const badgeCls = col.isCalculated
                          ? 'calc'
                          : col.kind === 'number'
                          ? 'num'
                          : col.kind === 'date'
                          ? 'date'
                          : 'cat';
                        const hidden =
                          state.fieldSearchText &&
                          !col.name.toLowerCase().includes(state.fieldSearchText.toLowerCase());
                        return `<div class="pbi-field-pill" data-pbi-field-idx="${col.index}" data-pbi-field-name="${esc(col.name)}" data-pbi-field-kind="${col.kind}" style="${hidden ? 'display:none;' : ''}" title="Kéo thả vào Card, Drop Well hoặc Slicers để gán cột">
                          <span class="pbi-type-badge ${badgeCls}">${badgeTxt}</span>
                          <span class="pbi-field-name">${esc(col.name)}</span>
                          <button class="pbi-field-assign" type="button" data-pbi-quick-assign="${col.index}" title="Gán nhanh vào Card đang chọn">+</button>
                        </div>`;
                      })
                      .join('')}
                  </div>
                </div>
              </aside>`
            : ''
        }
      </div>
    `;

    // Build Power Query Mini Sub-View
    const stepDescribe = (s: PowerQueryStep): string => {
      if (s.type === 'remove_duplicates') return 'Xóa dòng trùng lặp (Deduplicate)';
      if (s.type === 'trim_whitespace') return 'Cắt khoảng trắng thừa (Trim)';
      if (s.type === 'fill_missing') return `Điền ô thiếu [${s.column === '__ALL__' ? 'Tất cả cột' : s.column}] -> ${s.strategy}`;
      if (s.type === 'filter_rows') return `Lọc [${s.column}] ${s.op} "${s.value}"`;
      return `Cột tính toán [${s.newName}] = ${s.formula}`;
    };

    const queryHtml = `
      <div class="pbi-pq-layout">
        <div class="pbi-pq-left">
          <div class="pbi-pq-tools">
            <div class="pbi-pq-card">
              <div class="pbi-tile-head"><span>1. LÀM SẠCH NHANH (ONE-CLICK CLEAN)</span><span class="pbi-tile-badge">CLEAN</span></div>
              <div class="pbi-pq-row">
                <button id="btn-pq-dedup" class="btn-tiny" type="button">Xóa dòng trùng</button>
                <button id="btn-pq-trim" class="btn-tiny" type="button">Cắt khoảng trắng</button>
              </div>
              <div class="pbi-pq-row" style="margin-top:6px;">
                <select id="pq-fill-col" class="dash-select">
                  <option value="__ALL__">Tất cả cột</option>
                  ${cols.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
                </select>
                <select id="pq-fill-strategy" class="dash-select">
                  <option value="mean">Điền Trung bình (Mean)</option>
                  <option value="median">Điền Trung vị (Median)</option>
                  <option value="zero">Điền 0</option>
                  <option value="na">Điền N/A</option>
                  <option value="drop_row">Xóa dòng bị thiếu</option>
                </select>
                <button id="btn-pq-fill" class="btn-tiny accent" type="button">Áp dụng</button>
              </div>
            </div>

            <div class="pbi-pq-card">
              <div class="pbi-tile-head"><span>2. LỌC DỮ LIỆU THEO ĐIỀU KIỆN</span><span class="pbi-tile-badge">FILTER</span></div>
              <div class="pbi-pq-row">
                <select id="pq-flt-col" class="dash-select">
                  ${cols.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
                </select>
                <select id="pq-flt-op" class="dash-select">
                  <option value="contains">Chứa (contains)</option>
                  <option value="eq">Bằng (=)</option>
                  <option value="neq">Khác (!=)</option>
                  <option value="gt">Lớn hơn (&gt;)</option>
                  <option value="gte">&gt;=</option>
                  <option value="lt">Nhỏ hơn (&lt;)</option>
                  <option value="lte">&lt;=</option>
                  <option value="not_empty">Không rỗng</option>
                </select>
                <input id="pq-flt-val" class="dash-input" type="text" placeholder="Giá trị lọc..." style="flex:1;min-width:90px;" />
                <button id="btn-pq-filter" class="btn-tiny accent" type="button">+ Lọc</button>
              </div>
            </div>

            <div class="pbi-pq-card">
              <div class="pbi-tile-head"><span>3. TẠO CỘT TÍNH TOÁN (DAX-LITE FORMULA)</span><span class="pbi-tile-badge">fx</span></div>
              <div class="pbi-pq-row">
                <input id="pq-calc-name" class="dash-input" type="text" placeholder="Tên cột mới (vd: Loi_Nhuan)" style="width:165px;" />
                <input id="pq-calc-formula" class="dash-input" type="text" placeholder="vd: [DoanhThu] - [ChiPhi] hoặc ROUND([A]/[B]*100, 1)" style="flex:1;min-width:170px;" />
                <button id="btn-pq-calc" class="btn-tiny accent" type="button">+ Tạo cột</button>
              </div>
              <div class="pbi-formula-chips">
                <span style="font-size:10.5px;color:#94a3b8;">Chèn cột:</span>
                ${numericCols
                  .slice(0, 8)
                  .map(
                    (nc) =>
                      `<button class="pbi-formula-chip" type="button" data-pq-insert="[${esc(nc.name)}]">[${esc(nc.name)}]</button>`
                  )
                  .join('')}
              </div>
              <div class="pbi-fn-chips">
                <span style="font-size:10.5px;color:#94a3b8;">Hàm DAX:</span>
                ${(() => {
                  const a = numericCols[0]?.name || 'A';
                  const b = numericCols[1]?.name || a;
                  const fns: Array<{ label: string; tpl: string }> = [
                    { label: 'DIVIDE(a,b)', tpl: `DIVIDE([${a}], [${b}], 0)` },
                    { label: 'PCT_OF_TOTAL', tpl: `ROUND(PCT_OF_TOTAL([${a}]), 2)` },
                    { label: 'ZSCORE', tpl: `ROUND(ZSCORE([${a}]), 2)` },
                    { label: 'RANK_PCT', tpl: `ROUND(RANK_PCT([${a}]), 1)` },
                    { label: 'IF(>TB)', tpl: `IF([${a}] > COL_AVG([${a}]), 1, 0)` },
                    { label: 'ROUND(,2)', tpl: `ROUND([${a}], 2)` },
                    { label: 'BETWEEN', tpl: `BETWEEN([${a}], 0, 100)` },
                    { label: 'CLAMP', tpl: `CLAMP([${a}], 0, 100)` },
                  ];
                  return fns
                    .map(
                      (fn) =>
                        `<button class="pbi-fn-chip" type="button" data-pq-insert="${esc(fn.tpl)}">${esc(fn.label)}</button>`
                    )
                    .join('');
                })()}
              </div>
            </div>
          </div>

          <div class="pbi-pq-preview">
            <div class="pbi-tile-head" style="margin-bottom:6px;">
              <span>XEM TRƯỚC DỮ LIỆU SAU BIẾN ĐỔI (${allRows.length} dòng x ${cols.length} cột)</span>
              <span class="pbi-tile-badge">PREVIEW 20</span>
            </div>
            <div class="pbi-matrix-wrap" style="max-height:255px;">
              <table class="pbi-matrix">
                <thead>
                  <tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>
                </thead>
                <tbody>
                  ${allRows
                    .slice(0, 20)
                    .map(
                      (r) =>
                        `<tr>${cols.map((_, ci) => `<td>${esc(r[ci] ?? '')}</td>`).join('')}</tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="pbi-pq-steps">
          <div class="pbi-panel-head">
            <span>APPLIED STEPS (${state.pqSteps.length})</span>
            ${
              state.pqSteps.length > 0
                ? `<button id="btn-pq-clear-all" class="pbi-mini-icon danger" type="button">Đặt lại gốc</button>`
                : ''
            }
          </div>
          ${
            state.pqSteps.length > 0
              ? `<div class="pbi-steps-list">
                  ${state.pqSteps
                    .map((st, idx) => {
                      const stat = transformed.stepStats[idx];
                      return `<div class="pbi-pq-step-item ${st.enabled ? '' : 'disabled'}">
                        <label class="pbi-step-chk">
                          <input type="checkbox" data-pq-toggle="${st.id}" ${st.enabled ? 'checked' : ''} />
                          <span>${idx + 1}. ${esc(stepDescribe(st))}</span>
                        </label>
                        <div class="pbi-step-meta">
                          <span>${esc(stat?.note || '')} (${stat?.rowsAfter ?? allRows.length} dòng)</span>
                          <button class="pbi-mini-icon danger" type="button" data-pq-del="${st.id}" title="Xóa bước">&times;</button>
                        </div>
                      </div>`;
                    })
                    .join('')}
                </div>`
              : `<div class="pbi-empty">Chưa có bước biến đổi nào. Chọn công cụ bên trái để làm sạch hoặc thêm cột tính toán.</div>`
          }
        </div>
      </div>
    `;

    const omniboxInitVal = state.copilotText || state.quickFilter.searchText;

    container.innerHTML = `
      <!-- THANH 1: COMPACT COMMAND BAR + UNIFIED SMART OMNIBOX -->
      <div class="pbi-cmd-bar">
        <div class="pbi-subtabs">
          <button class="pbi-subtab-btn ${state.subView === 'report' ? 'active' : ''}" type="button" data-pbi-subview="report">Báo Cáo (${state.visuals.length})</button>
          <button class="pbi-subtab-btn ${state.subView === 'query' ? 'active' : ''}" type="button" data-pbi-subview="query">Power Query${state.pqSteps.length > 0 ? ` (${state.pqSteps.length})` : ''}</button>
        </div>

        <div class="pbi-omnibox">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="pbi-omnibox-input" class="pbi-omnibox-input" type="text" value="${esc(omniboxInitVal)}" placeholder="Tìm dữ liệu hoặc gõ lệnh (vd: Pareto 80/20, Donut theo Region, Dự báo 3 kỳ)..." />
          <button id="btn-pbi-omnibox-run" class="btn-tiny" type="button" style="height:24px;padding:0 9px;font-size:11px;">Chạy</button>
        </div>

        <div class="pbi-topbar-actions">
          <div style="position:relative;">
            <button id="btn-pbi-add-chart" class="btn-tiny accent" type="button">+ Biểu Đồ</button>
            ${
              state.addMenuOpen
                ? `<div class="pbi-add-popover">
                    ${VISUAL_TYPES.map(
                      (vt) =>
                        `<button class="pbi-add-opt" type="button" data-pbi-new-type="${vt.type}">${vt.svg}<span>${vt.label}</span></button>`
                    ).join('')}
                  </div>`
                : ''
            }
          </div>
          <button id="btn-pbi-toggle-filters" class="btn-tiny ${state.filterDrawerOpen ? 'accent' : ''}" type="button">Bộ Lọc${activeFilterPills.length > 0 ? ` (${activeFilterPills.length})` : ''}</button>
          <button id="btn-pbi-toggle-side" class="btn-tiny ${state.sidebarOpen ? 'accent' : ''}" type="button">Tùy Chỉnh</button>
          <div style="position:relative;">
            <button id="btn-pbi-more" class="btn-tiny" type="button" title="Thao tác mở rộng">Menu</button>
            ${
              state.moreMenuOpen
                ? `<div class="pbi-more-popover">
                    <button id="btn-pbi-export-clean" class="pbi-add-opt" type="button">Xuất CSV Sạch</button>
                    <button id="btn-pbi-save-tpl" class="pbi-add-opt" type="button">Lưu Layout (.json)</button>
                    <button id="btn-pbi-load-tpl" class="pbi-add-opt" type="button">Nạp Layout (.json)</button>
                    <button id="btn-pbi-copilot-ai" class="pbi-add-opt" type="button">Hỏi AI Sâu (Chat)</button>
                  </div>`
                : ''
            }
          </div>
          <input id="pbi-tpl-file-inp" type="file" accept=".json,.duckbi.json" style="display:none;" />
        </div>
      </div>

      ${
        state.copilotStatus
          ? `<div class="pbi-status-banner"><span>${esc(state.copilotStatus)}</span><button id="btn-pbi-clear-status" class="pbi-mini-icon" type="button">&times;</button></div>`
          : ''
      }

      ${state.subView === 'report' ? reportHtml : queryHtml}
    `;

    // ==================== EVENT BINDINGS ====================
    container.querySelectorAll('[data-pbi-subview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.subView = btn.getAttribute('data-pbi-subview') as 'report' | 'query';
        state.addMenuOpen = false;
        state.moreMenuOpen = false;
        redraw();
      });
    });

    container.querySelector('#btn-pbi-add-chart')?.addEventListener('click', () => {
      state.addMenuOpen = !state.addMenuOpen;
      state.moreMenuOpen = false;
      redraw();
    });

    container.querySelector('#btn-pbi-toggle-filters')?.addEventListener('click', () => {
      state.filterDrawerOpen = !state.filterDrawerOpen;
      state.subView = 'report';
      state.addMenuOpen = false;
      state.moreMenuOpen = false;
      redraw();
    });

    container.querySelector('#btn-pbi-close-drawer')?.addEventListener('click', () => {
      state.filterDrawerOpen = false;
      redraw();
    });

    container.querySelectorAll('[data-pbi-dtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterDrawerTab = btn.getAttribute('data-pbi-dtab') as 'quick' | 'time' | 'fx';
        redraw();
      });
    });

    container.querySelector('#btn-pbi-more')?.addEventListener('click', () => {
      state.moreMenuOpen = !state.moreMenuOpen;
      state.addMenuOpen = false;
      redraw();
    });

    container.querySelector('#btn-pbi-clear-status')?.addEventListener('click', () => {
      state.copilotStatus = '';
      redraw();
    });

    container.querySelector('#btn-pbi-add-from-side')?.addEventListener('click', () => {
      state.addMenuOpen = !state.addMenuOpen;
      state.moreMenuOpen = false;
      redraw();
    });

    // 1-Click Report Templates
    container.querySelectorAll('[data-pbi-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = (btn.getAttribute('data-pbi-tpl') || 'executive') as ReportTemplateKey;
        state.activeTemplate = tpl;
        state.visuals = buildTemplateVisuals(tpl, schema, cols, state.dateCol);
        state.selectedVisualId = state.visuals[0].id;
        state.copilotStatus = `Đã áp dụng mẫu báo cáo "${btn.textContent?.trim() || tpl}".`;
        redraw();
      });
    });

    const addNewVisual = (vType: PbiVisualType) => {
      const mIdx = numericCols[0]?.index ?? -1;
      const dIdx =
        vType === 'trend' && state.dateCol >= 0
          ? state.dateCol
          : schema.find((c) => c.kind !== 'number')?.index ?? 0;
      const xIdx = numericCols[1]?.index ?? numericCols[0]?.index ?? 0;
      const agg: AggMode = mIdx >= 0 ? 'sum' : 'count';
      const newVis: VisualCardConfig = {
        id: nextId('vis'),
        title: `${VISUAL_TYPES.find((v) => v.type === vType)?.label || vType}: ${mIdx >= 0 ? cols[mIdx] : 'Bản ghi'}`,
        type: vType,
        metricCol: mIdx,
        dimCol: dIdx,
        xCol: xIdx,
        agg,
        topN: 10,
        colSpan: vType === 'trend' || vType === 'pareto' || vType === 'matrix' ? 12 : 6,
        forecastSteps: vType === 'trend' ? 3 : 0,
      };
      state.visuals.push(newVis);
      state.selectedVisualId = newVis.id;
      state.subView = 'report';
      state.addMenuOpen = false;
      redraw();
    };

    container.querySelectorAll('[data-pbi-new-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        addNewVisual(btn.getAttribute('data-pbi-new-type') as PbiVisualType);
      });
    });

    container.querySelector('#btn-pbi-toggle-side')?.addEventListener('click', () => {
      state.sidebarOpen = !state.sidebarOpen;
      state.addMenuOpen = false;
      state.moreMenuOpen = false;
      redraw();
    });

    container.querySelector('#btn-pbi-export-clean')?.addEventListener('click', () => {
      state.moreMenuOpen = false;
      const csvEsc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [
        cols.map(csvEsc).join(','),
        ...filteredRows.map((r) => cols.map((_, ci) => csvEsc(r[ci] ?? '')).join(',')),
      ];
      const safeName = (analysis.file_name || 'dataset').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerFileDownload(`${safeName}_powerbi_clean.csv`, '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8');
      state.copilotStatus = `Đã xuất ${filteredRows.length} dòng sạch ra CSV.`;
      redraw();
    });

    container.querySelector('#btn-pbi-save-tpl')?.addEventListener('click', () => {
      state.moreMenuOpen = false;
      const payload = JSON.stringify(
        {
          version: 3,
          pqSteps: state.pqSteps,
          granularity: state.granularity,
          globalForecastSteps: state.globalForecastSteps,
          slicerCols: state.slicerCols,
          quickFilter: state.quickFilter,
          kpiOrder: state.kpiOrder,
          visuals: state.visuals,
        },
        null,
        2
      );
      const safeName = (analysis.file_name || 'layout').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerFileDownload(`${safeName}.duckbi.json`, payload, 'application/json;charset=utf-8');
      state.copilotStatus = 'Đã lưu Layout Dashboard (.duckbi.json).';
      redraw();
    });

    container.querySelector('#btn-pbi-load-tpl')?.addEventListener('click', () => {
      state.moreMenuOpen = false;
      (container.querySelector('#pbi-tpl-file-inp') as HTMLInputElement | null)?.click();
    });

    container.querySelector('#pbi-tpl-file-inp')?.addEventListener('change', (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      void file.text().then((txt) => {
        try {
          const tpl = JSON.parse(txt) as Partial<StudioState>;
          if (Array.isArray(tpl.pqSteps)) state.pqSteps = tpl.pqSteps;
          if (tpl.granularity) state.granularity = tpl.granularity;
          if (typeof tpl.globalForecastSteps === 'number') state.globalForecastSteps = tpl.globalForecastSteps;
          if (Array.isArray(tpl.slicerCols)) state.slicerCols = tpl.slicerCols;
          if (Array.isArray(tpl.kpiOrder) && tpl.kpiOrder.length === 4) state.kpiOrder = tpl.kpiOrder;
          if (tpl.quickFilter && typeof tpl.quickFilter === 'object') {
            state.quickFilter = { ...createEmptyQuickFilter(dim1, firstMetric), ...tpl.quickFilter };
          }
          if (Array.isArray(tpl.visuals) && tpl.visuals.length > 0) {
            state.visuals = tpl.visuals.map((v) => ({
              ...v,
              colSpan: normalizeColSpan(v.colSpan ?? v.span),
            }));
            state.selectedVisualId = state.visuals[0].id;
          }
          state.copilotStatus = `Đã nạp template "${file.name}".`;
        } catch {
          state.copilotStatus = 'File template .duckbi.json không hợp lệ.';
        }
        redraw();
      });
    });

    // Unified Smart Omnibox (Search OR Copilot command)
    const omniboxInp = container.querySelector('#pbi-omnibox-input') as HTMLInputElement | null;
    omniboxInp?.addEventListener('input', () => {
      state.copilotText = omniboxInp.value;
    });

    const runOmniboxText = (rawText: string) => {
      const text = rawText.trim();
      state.copilotText = text;
      if (!text) {
        state.quickFilter.searchText = '';
        state.copilotStatus = '';
        redraw();
        return;
      }
      const cmd = parseNaturalLanguageVisualCommand(text, schema, allRows);
      if (cmd.action !== 'unknown') {
        state.quickFilter.searchText = '';
        applyCopilotCommand(cmd, schema);
      } else {
        state.quickFilter.searchText = text;
        state.subView = 'report';
        state.copilotStatus = `Đang lọc nhanh theo từ khóa: "${text}"`;
      }
      redraw();
    };

    container.querySelector('#btn-pbi-omnibox-run')?.addEventListener('click', () => {
      runOmniboxText(omniboxInp?.value ?? state.copilotText);
    });

    omniboxInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        runOmniboxText(omniboxInp.value);
      }
    });

    container.querySelector('#btn-pbi-copilot-ai')?.addEventListener('click', () => {
      state.moreMenuOpen = false;
      const userReq = (omniboxInp?.value || state.copilotText || 'Đề xuất dashboard tổng hợp và dự báo xu hướng').trim();
      const schemaSummary = schema.map((c) => `${c.name}(${c.kind})`).join(', ');
      const prompt = `[POWER BI COPILOT — FILE "${analysis.file_name}"]\nSchema: ${schemaSummary}\nYêu cầu người dùng: ${userReq}\nHãy phân tích ngắn gọn VÀ trả kèm một block \`\`\`json với các trường hợp lệ {"action":"add_visual"|"update_selected"|"filter"|"calc_column"|"forecast","visualType":"bar"|"column"|"pareto"|"donut"|"trend"|"scatter"|"matrix"|"kpi","metricCol":"...","dimCol":"...","agg":"sum"|"avg"|"count"|"max"|"min","forecastSteps":3,"explanation":"..."} để áp dụng lên Power BI.`;
      window.dispatchEvent(new CustomEvent('duck-send-chat-prompt', { detail: { prompt } }));
      state.copilotStatus = 'Đã gửi yêu cầu sang Chat AI để phân tích sâu.';
      redraw();
    });

    // Time & Slicers Strip
    container.querySelector('#pbi-date-col-sel')?.addEventListener('change', (ev) => {
      state.dateCol = Number((ev.target as HTMLSelectElement).value);
      state.dateFrom = '';
      state.dateTo = '';
      redraw();
    });
    container.querySelector('#pbi-date-from')?.addEventListener('change', (ev) => {
      state.dateFrom = (ev.target as HTMLInputElement).value;
      redraw();
    });
    container.querySelector('#pbi-date-to')?.addEventListener('change', (ev) => {
      state.dateTo = (ev.target as HTMLInputElement).value;
      redraw();
    });
    container.querySelectorAll('[data-pbi-gran]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.granularity = btn.getAttribute('data-pbi-gran') as TimeGranularity;
        redraw();
      });
    });
    container.querySelector('#pbi-forecast-sel')?.addEventListener('change', (ev) => {
      state.globalForecastSteps = Number((ev.target as HTMLSelectElement).value);
      for (const v of state.visuals) {
        if (v.type === 'trend') v.forecastSteps = state.globalForecastSteps;
      }
      redraw();
    });

    container.querySelectorAll('.pbi-slicer-sel').forEach((sel) => {
      sel.addEventListener('change', (ev) => {
        const el = ev.target as HTMLSelectElement;
        state.slicers[Number(el.getAttribute('data-pbi-slicer'))] = el.value;
        redraw();
      });
    });
    container.querySelectorAll('[data-pbi-rm-slicer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.getAttribute('data-pbi-rm-slicer'));
        state.slicerCols = state.slicerCols.filter((x) => x !== ci);
        delete state.slicers[ci];
        redraw();
      });
    });
    container.querySelector('#btn-pbi-reset')?.addEventListener('click', () => {
      state.slicers = {};
      state.crossFilter = null;
      state.dateFrom = '';
      state.dateTo = '';
      state.copilotText = '';
      state.quickFilter = createEmptyQuickFilter(state.quickFilter.multiDimCol, state.quickFilter.rangeCol);
      redraw();
    });

    // Quick Filter Bar & Drawer Events
    container.querySelectorAll('[data-pbi-qf-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn.getAttribute('data-pbi-qf-preset') || 'none') as QuickFilterPreset;
        state.quickFilter.preset = state.quickFilter.preset === key && key !== 'none' ? 'none' : key;
        redraw();
      });
    });

    container.querySelector('#pbi-qf-multi-col')?.addEventListener('change', (ev) => {
      state.quickFilter.multiDimCol = Number((ev.target as HTMLSelectElement).value);
      state.quickFilter.multiValues = [];
      redraw();
    });

    container.querySelector('#btn-pbi-qf-exclude')?.addEventListener('click', () => {
      state.quickFilter.multiExclude = !state.quickFilter.multiExclude;
      redraw();
    });

    container.querySelectorAll('[data-pbi-qf-chip]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-pbi-qf-chip') || '';
        const idx = state.quickFilter.multiValues.indexOf(val);
        if (idx >= 0) state.quickFilter.multiValues.splice(idx, 1);
        else state.quickFilter.multiValues.push(val);
        redraw();
      });
    });

    container.querySelector('#pbi-qf-range-col')?.addEventListener('change', (ev) => {
      state.quickFilter.rangeCol = Number((ev.target as HTMLSelectElement).value);
      redraw();
    });
    const qfMinInp = container.querySelector('#pbi-qf-min') as HTMLInputElement | null;
    const qfMaxInp = container.querySelector('#pbi-qf-max') as HTMLInputElement | null;
    qfMinInp?.addEventListener('input', () => {
      state.quickFilter.rangeMin = qfMinInp.value;
    });
    qfMaxInp?.addEventListener('input', () => {
      state.quickFilter.rangeMax = qfMaxInp.value;
    });
    const applyQfRange = () => {
      state.quickFilter.rangeMin = qfMinInp?.value ?? '';
      state.quickFilter.rangeMax = qfMaxInp?.value ?? '';
      redraw();
    };
    container.querySelector('#btn-pbi-qf-range')?.addEventListener('click', applyQfRange);
    qfMinInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyQfRange();
      }
    });
    qfMaxInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyQfRange();
      }
    });

    const qfFxInp = container.querySelector('#pbi-qf-fx') as HTMLInputElement | null;
    qfFxInp?.addEventListener('input', () => {
      state.quickFilter.fxExpr = qfFxInp.value;
    });
    const applyQfFx = () => {
      state.quickFilter.fxExpr = qfFxInp?.value ?? '';
      redraw();
    };
    container.querySelector('#btn-pbi-qf-fx')?.addEventListener('click', applyQfFx);
    qfFxInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyQfFx();
      }
    });
    container.querySelectorAll('[data-pbi-qf-fx-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.quickFilter.fxExpr = btn.getAttribute('data-pbi-qf-fx-sample') || '';
        redraw();
      });
    });

    // Cross-filtering from bars, columns, pareto, donuts, matrix rows
    container.querySelectorAll('[data-pbi-cf-val]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const colAttr = el.getAttribute('data-pbi-cf-col');
        const val = el.getAttribute('data-pbi-cf-val') || '';
        const col = colAttr !== null ? Number(colAttr) : -1;
        if (col < 0 || !val) return;
        if (state.crossFilter?.col === col && state.crossFilter?.val === val) {
          state.crossFilter = null;
        } else {
          state.crossFilter = { col, val };
        }
        redraw();
      });
    });

    // Visual Card Selection & Actions
    container.querySelectorAll('[data-pbi-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-pbi-card') || '';
        if (id && id !== state.selectedVisualId) {
          state.selectedVisualId = id;
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-edit]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-edit') || '';
        if (id) state.selectedVisualId = id;
        state.sidebarOpen = true;
        redraw();
      });
    });

    container.querySelectorAll('[data-pbi-span]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-span');
        const vis = state.visuals.find((v) => v.id === id);
        if (vis) {
          const cur = normalizeColSpan(vis.colSpan ?? vis.span);
          const nextIdx = (SPAN_CYCLE.indexOf(cur) + 1) % SPAN_CYCLE.length;
          vis.colSpan = SPAN_CYCLE[nextIdx];
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-dup]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-dup');
        const vis = state.visuals.find((v) => v.id === id);
        if (vis) {
          const copy: VisualCardConfig = { ...vis, id: nextId('vis'), title: `${vis.title} (Bản sao)` };
          state.visuals.push(copy);
          state.selectedVisualId = copy.id;
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-del]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (state.visuals.length <= 1) return;
        const id = btn.getAttribute('data-pbi-del');
        state.visuals = state.visuals.filter((v) => v.id !== id);
        if (state.selectedVisualId === id && state.visuals.length > 0) {
          state.selectedVisualId = state.visuals[0].id;
        }
        redraw();
      });
    });

    // Inspector Sidebar Controls
    container.querySelectorAll('[data-pbi-set-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
        if (!sel) return;
        sel.type = btn.getAttribute('data-pbi-set-type') as PbiVisualType;
        if (sel.type === 'trend' && sel.forecastSteps === 0) {
          sel.forecastSteps = state.globalForecastSteps;
        }
        redraw();
      });
    });

    const titleInp = container.querySelector('#pbi-vis-title-inp') as HTMLInputElement | null;
    titleInp?.addEventListener('change', () => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel && titleInp.value.trim()) {
        sel.title = titleInp.value.trim();
        redraw();
      }
    });

    container.querySelector('#pbi-vis-dim-sel')?.addEventListener('change', (ev) => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel) {
        sel.dimCol = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });
    container.querySelector('#pbi-vis-metric-sel')?.addEventListener('change', (ev) => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel) {
        sel.metricCol = Number((ev.target as HTMLSelectElement).value);
        if (sel.metricCol === -1) sel.agg = 'count';
        redraw();
      }
    });
    container.querySelector('#pbi-vis-x-sel')?.addEventListener('change', (ev) => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel) {
        sel.xCol = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });
    container.querySelector('#pbi-vis-agg-sel')?.addEventListener('change', (ev) => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel) {
        sel.agg = (ev.target as HTMLSelectElement).value as AggMode;
        redraw();
      }
    });
    container.querySelector('#pbi-vis-topn-sel')?.addEventListener('change', (ev) => {
      const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
      if (sel) {
        sel.topN = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });

    const fieldSearchInp = container.querySelector('#pbi-field-search') as HTMLInputElement | null;
    fieldSearchInp?.addEventListener('input', () => {
      state.fieldSearchText = fieldSearchInp.value;
      const q = state.fieldSearchText.trim().toLowerCase();
      container.querySelectorAll('#pbi-fields-list .pbi-field-pill').forEach((el) => {
        const name = (el.getAttribute('data-pbi-field-name') || '').toLowerCase();
        (el as HTMLElement).style.display = !q || name.includes(q) ? 'flex' : 'none';
      });
    });

    container.querySelectorAll('[data-pbi-quick-assign]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const colIdx = Number(btn.getAttribute('data-pbi-quick-assign'));
        const sel = state.visuals.find((v) => v.id === state.selectedVisualId);
        const col = schema[colIdx];
        if (!sel || !col) return;
        if (col.kind === 'number') {
          sel.metricCol = colIdx;
          if (sel.agg === 'count') sel.agg = 'sum';
        } else {
          sel.dimCol = colIdx;
        }
        redraw();
      });
    });

    // ==================== POINTER DRAG INITIATION (TAURI WEBVIEW2 SAFE) ====================
    // A) Drag Card Header to Reorder
    container.querySelectorAll('.pbi-tile-head').forEach((head) => {
      head.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0) return;
        if ((pe.target as HTMLElement | null)?.closest('button, select, input, a')) return;
        const card = head.closest('[data-pbi-card]') as HTMLElement | null;
        const visualId = card?.getAttribute('data-pbi-card') || '';
        const vis = state.visuals.find((v) => v.id === visualId);
        if (!vis) return;
        pe.preventDefault();
        activePointerDrag = {
          payload: { kind: 'card', visualId, title: vis.title },
          startX: pe.clientX,
          startY: pe.clientY,
          dragging: false,
          ghost: null,
          lastDropTarget: null,
        };
      });
    });

    // B) Drag KPI Card to Reorder
    container.querySelectorAll('.pbi-kpi[data-pbi-kpi]').forEach((kpiEl) => {
      kpiEl.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0) return;
        const key = kpiEl.getAttribute('data-pbi-kpi') as KpiSlotKey | null;
        if (!key) return;
        pe.preventDefault();
        const label = kpiEl.querySelector('.pbi-kpi-lbl')?.textContent || key;
        activePointerDrag = {
          payload: { kind: 'kpi', key, label },
          startX: pe.clientX,
          startY: pe.clientY,
          dragging: false,
          ghost: null,
          lastDropTarget: null,
        };
      });
    });

    // C) Drag Resize Handle (4 / 6 / 8 / 12 cols)
    container.querySelectorAll('[data-pbi-resize]').forEach((handle) => {
      handle.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0) return;
        pe.preventDefault();
        pe.stopPropagation();
        const visualId = handle.getAttribute('data-pbi-resize') || '';
        const vis = state.visuals.find((v) => v.id === visualId);
        const gridEl = container.querySelector('.pbi-grid') as HTMLElement | null;
        if (!vis || !gridEl) return;
        activePointerDrag = {
          payload: {
            kind: 'resize',
            visualId,
            startSpan: normalizeColSpan(vis.colSpan ?? vis.span),
            gridWidth: gridEl.getBoundingClientRect().width || 800,
          },
          startX: pe.clientX,
          startY: pe.clientY,
          dragging: false,
          ghost: null,
          lastDropTarget: null,
        };
      });
    });

    // D) Drag Field Pill onto Card / Drop Well / Slicers
    container.querySelectorAll('.pbi-field-pill').forEach((pill) => {
      pill.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0) return;
        if ((pe.target as HTMLElement | null)?.closest('button')) return;
        pe.preventDefault();
        const colIndex = Number(pill.getAttribute('data-pbi-field-idx'));
        const colName = pill.getAttribute('data-pbi-field-name') || '';
        const colKind = (pill.getAttribute('data-pbi-field-kind') || 'category') as ColumnKind;
        activePointerDrag = {
          payload: { kind: 'field', colIndex, colName, colKind },
          startX: pe.clientX,
          startY: pe.clientY,
          dragging: false,
          ghost: null,
          lastDropTarget: null,
        };
      });
    });

    // ==================== POWER QUERY SUB-VIEW EVENTS ====================
    container.querySelector('#btn-pq-dedup')?.addEventListener('click', () => {
      state.pqSteps.push({ id: nextId('pq'), type: 'remove_duplicates', enabled: true });
      redraw();
    });
    container.querySelector('#btn-pq-trim')?.addEventListener('click', () => {
      state.pqSteps.push({ id: nextId('pq'), type: 'trim_whitespace', enabled: true });
      redraw();
    });
    container.querySelector('#btn-pq-fill')?.addEventListener('click', () => {
      const col = (container.querySelector('#pq-fill-col') as HTMLSelectElement | null)?.value || '__ALL__';
      const strategy =
        ((container.querySelector('#pq-fill-strategy') as HTMLSelectElement | null)?.value as
          | 'zero'
          | 'mean'
          | 'median'
          | 'na'
          | 'drop_row') || 'mean';
      state.pqSteps.push({ id: nextId('pq'), type: 'fill_missing', enabled: true, column: col, strategy });
      redraw();
    });
    container.querySelector('#btn-pq-filter')?.addEventListener('click', () => {
      const column = (container.querySelector('#pq-flt-col') as HTMLSelectElement | null)?.value || cols[0];
      const op =
        ((container.querySelector('#pq-flt-op') as HTMLSelectElement | null)?.value as
          | 'eq'
          | 'neq'
          | 'contains'
          | 'gt'
          | 'gte'
          | 'lt'
          | 'lte'
          | 'not_empty') || 'contains';
      const value = ((container.querySelector('#pq-flt-val') as HTMLInputElement | null)?.value || '').trim();
      if (op !== 'not_empty' && !value) return;
      state.pqSteps.push({ id: nextId('pq'), type: 'filter_rows', enabled: true, column, op, value });
      redraw();
    });

    const calcFormulaInp = container.querySelector('#pq-calc-formula') as HTMLInputElement | null;
    container.querySelectorAll('[data-pq-insert]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const token = chip.getAttribute('data-pq-insert') || '';
        if (calcFormulaInp) {
          calcFormulaInp.value = calcFormulaInp.value ? `${calcFormulaInp.value} ${token}` : token;
          calcFormulaInp.focus();
        }
      });
    });

    container.querySelector('#btn-pq-calc')?.addEventListener('click', () => {
      const newName = ((container.querySelector('#pq-calc-name') as HTMLInputElement | null)?.value || '').trim();
      const formula = (calcFormulaInp?.value || '').trim();
      if (!newName || !formula) return;
      state.pqSteps.push({ id: nextId('pq'), type: 'calc_column', enabled: true, newName, formula });
      redraw();
    });

    container.querySelectorAll('[data-pq-toggle]').forEach((chk) => {
      chk.addEventListener('change', (ev) => {
        const id = chk.getAttribute('data-pq-toggle');
        const step = state.pqSteps.find((s) => s.id === id);
        if (step) {
          step.enabled = (ev.target as HTMLInputElement).checked;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-pq-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-pq-del');
        state.pqSteps = state.pqSteps.filter((s) => s.id !== id);
        redraw();
      });
    });
    container.querySelector('#btn-pq-clear-all')?.addEventListener('click', () => {
      state.pqSteps = [];
      redraw();
    });
  };

  redraw();
}
