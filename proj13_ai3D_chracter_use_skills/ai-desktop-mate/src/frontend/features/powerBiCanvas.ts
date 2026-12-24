import { isDocumentExcerpt } from './powerQueryEngine';
import '../styles/powerbi-studio.css';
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
  parseDateCell,
  parseNaturalLanguageVisualCommand,
  parseNumberCell,
  PbiCopilotCommand,
  PbiVisualType,
  PowerQueryStep,
  QuickFilterConfig,
  QuickFilterPreset,
  TimeGranularity,
} from './powerQueryEngine';
import {
  buildAreaChartSvg,
  buildColumnSvg,
  buildDonutSvg,
  buildGaugeSvg,
  buildParetoSvg,
  buildScatterSvg,
  buildSmartNarrativeHtml,
  buildStandaloneHtmlReport,
  buildTreemapSvg,
  buildTrendForecastSvg,
  buildWaterfallSvg,
  computePearsonMatrix,
  escHtml,
  fmtNum,
  GroupBucket,
  PBI_PALETTES,
  PbiPaletteKey,
  VISUAL_TYPES,
} from './powerBiVisuals';

type CardColSpan = 4 | 6 | 8 | 12;
type KpiSlotKey = 'metric' | 'avg' | 'rows' | 'growth';
type ReportTemplateKey = 'executive' | 'pareto' | 'anomaly' | 'forecast';
type ViewRailMode = 'report' | 'data' | 'model' | 'query';
type RibbonTabKey = 'home' | 'insert' | 'modeling' | 'view';
type VisualSortMode = 'desc' | 'asc' | 'alpha';

interface VisualCardConfig {
  id: string;
  title: string;
  type: PbiVisualType;
  metricCol: number; // -1 = Row Count
  dimCol: number;
  xCol: number;
  agg: AggMode;
  topN: number;
  colSpan: CardColSpan;
  span?: 'half' | 'full';
  forecastSteps: number;
  gaugeTarget?: number; // optional custom target for Gauge
  sortMode?: VisualSortMode;
}

type KpiAccentKey = 'gold' | 'blue' | 'green' | 'amber';

interface KpiCardOverride {
  title: string;
  metricCol: number; // -1 = Row Count
  agg: AggMode;
  target?: number;
  accent?: KpiAccentKey;
  showSparkline?: boolean;
}

interface ReportPageConfig {
  id: string;
  name: string;
  visuals: VisualCardConfig[];
}

interface StudioState {
  viewMode: ViewRailMode;
  ribbonTab: RibbonTabKey;
  themeMode: 'light' | 'dark';
  paletteKey: PbiPaletteKey;
  showDataLabels: boolean;
  showGridlines: boolean;
  showNarrative: boolean;
  conditionalFmt: boolean;
  zoomPct: 85 | 100 | 115;
  paneFiltersOpen: boolean;
  paneVisualsOpen: boolean;
  paneDataOpen: boolean;
  visPaneSubTab: 'build' | 'format';
  focusVisualId: string | null;
  openMenuVisualId: string | null;
  editingVisualId: string | null;
  editingKpiKey: KpiSlotKey | null;
  kpiOverrides: Partial<Record<KpiSlotKey, KpiCardOverride>>;
  renamingPageId: string | null;
  tableModeVisualIds: Set<string>;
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
  pages: ReportPageConfig[];
  activePageId: string;
  selectedVisualId: string;
  copilotText: string;
  copilotStatus: string;
  fieldSearchText: string;
  dataViewSearch: string;
  dataViewSortCol: number;
  dataViewSortAsc: boolean;
}

type PointerDragKind =
  | { kind: 'card'; visualId: string; title: string }
  | { kind: 'kpi'; key: KpiSlotKey; label: string }
  | { kind: 'field'; colIndex: number; colName: string; colKind: ColumnKind }
  | { kind: 'resize'; visualId: string; startSpan: CardColSpan; gridWidth: number };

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
const SPAN_LABELS: Record<CardColSpan, string> = { 4: '1/3', 6: '1/2', 8: '2/3', 12: 'Full' };
const THEME_STORAGE_KEY = 'duck_pbi_theme_mode';
const PALETTE_STORAGE_KEY = 'duck_pbi_palette_key';

const canvasListenerMap = new WeakMap<HTMLElement, AbortController>();
let idSeq = 1;

function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${idSeq}`;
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
  agg: AggMode,
  sortMode: VisualSortMode = 'desc'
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
  if (sortMode === 'asc') out.sort((a, b) => a.value - b.value);
  else if (sortMode === 'alpha') out.sort((a, b) => a.label.localeCompare(b.label));
  else out.sort((a, b) => b.value - a.value);
  return out;
}

function stepDescribe(s: PowerQueryStep): string {
  if (s.type === 'remove_duplicates') return 'Xóa dòng trùng lặp';
  if (s.type === 'trim_whitespace') return 'Chuẩn hóa khoảng trắng';
  if (s.type === 'fill_missing') return `Xử lý trống [${s.column}] (${s.strategy})`;
  if (s.type === 'filter_rows') return `Lọc [${s.column}] ${s.op} "${s.value}"`;
  return `Cột DAX [${s.newName}] = ${s.formula}`;
}

function buildTemplateVisuals(
  template: ReportTemplateKey,
  schema: ColumnSchema[],
  cols: string[],
  dateCol: number
): VisualCardConfig[] {
  const numericCols = schema.filter((c) => c.kind === 'number');
  const catCols = schema.filter((c) => c.kind === 'category');
  const firstMetric = numericCols[0]?.index ?? -1;
  const secondMetric = numericCols[1]?.index ?? firstMetric;
  const dim1 = catCols[0]?.index ?? schema.find((c) => c.kind !== 'number')?.index ?? 0;
  const dim2 = catCols[1]?.index ?? dim1;
  const agg0: AggMode = firstMetric >= 0 ? 'sum' : 'count';
  const mLabel = firstMetric >= 0 ? cols[firstMetric] : 'Số dòng';
  const d1Label = cols[dim1] || 'Nhóm';
  const d2Label = cols[dim2] || d1Label;

  if (template === 'pareto') {
    return [
      {
        id: nextId('vis'),
        title: `Phân tích Pareto 80/20: ${mLabel} theo ${d1Label}`,
        type: 'pareto',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 10,
        colSpan: 8,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Bản đồ Treemap tỷ trọng (${d1Label})`,
        type: 'treemap',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 10,
        colSpan: 4,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Thác nước đóng góp theo ${d2Label}`,
        type: 'waterfall',
        metricCol: firstMetric,
        dimCol: dim2,
        xCol: secondMetric,
        agg: agg0,
        topN: 7,
        colSpan: 6,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Ma trận chi tiết (${d1Label})`,
        type: 'matrix',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 12,
        colSpan: 6,
        forecastSteps: 0,
      },
    ];
  }

  if (template === 'anomaly') {
    return [
      {
        id: nextId('vis'),
        title:
          numericCols.length >= 2
            ? `Phân tán & Tương quan: ${cols[secondMetric]} vs ${mLabel}`
            : `Phân bổ nhóm: ${mLabel} theo ${d1Label}`,
        type: numericCols.length >= 2 ? 'scatter' : 'column',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 10,
        colSpan: 8,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Đồng hồ Mục tiêu KPI: ${mLabel}`,
        type: 'gauge',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 8,
        colSpan: 4,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Độ lệch chuẩn (STD) theo ${d1Label}`,
        type: 'column',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: firstMetric >= 0 ? 'std' : 'count',
        topN: 10,
        colSpan: 6,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Phân vị P90 theo ${d2Label}`,
        type: 'bar',
        metricCol: firstMetric,
        dimCol: dim2,
        xCol: secondMetric,
        agg: firstMetric >= 0 ? 'p90' : 'count',
        topN: 10,
        colSpan: 6,
        forecastSteps: 0,
      },
    ];
  }

  if (template === 'forecast') {
    return [
      {
        id: nextId('vis'),
        title: `Xu hướng & Dự báo (+3 kỳ 95% CI): ${mLabel}`,
        type: 'trend',
        metricCol: firstMetric,
        dimCol: dateCol >= 0 ? dateCol : dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 12,
        colSpan: 8,
        forecastSteps: 3,
      },
      {
        id: nextId('vis'),
        title: `Đồng hồ Mục tiêu: ${mLabel}`,
        type: 'gauge',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 8,
        colSpan: 4,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Biểu đồ Miền theo ${d1Label}`,
        type: 'area',
        metricCol: firstMetric,
        dimCol: dim1,
        xCol: secondMetric,
        agg: agg0,
        topN: 10,
        colSpan: 6,
        forecastSteps: 0,
      },
      {
        id: nextId('vis'),
        title: `Thác nước đóng góp (${d2Label})`,
        type: 'waterfall',
        metricCol: firstMetric,
        dimCol: dim2,
        xCol: secondMetric,
        agg: agg0,
        topN: 7,
        colSpan: 6,
        forecastSteps: 0,
      },
    ];
  }

  // Default: Executive Power BI Desktop Page
  return [
    {
      id: nextId('vis'),
      title: `Top ${d1Label} theo ${mLabel}`,
      type: 'column',
      metricCol: firstMetric,
      dimCol: dim1,
      xCol: secondMetric,
      agg: agg0,
      topN: 8,
      colSpan: 6,
      forecastSteps: 0,
    },
    {
      id: nextId('vis'),
      title: `Cơ cấu tỷ trọng (${d2Label})`,
      type: 'donut',
      metricCol: firstMetric,
      dimCol: dim2,
      xCol: secondMetric,
      agg: agg0,
      topN: 7,
      colSpan: 6,
      forecastSteps: 0,
    },
    {
      id: nextId('vis'),
      title:
        dateCol >= 0
          ? `Xu hướng thời gian & Dự báo: ${mLabel}`
          : `Biểu đồ Miền phân bổ: ${mLabel} theo ${d1Label}`,
      type: dateCol >= 0 ? 'trend' : 'area',
      metricCol: firstMetric,
      dimCol: dateCol >= 0 ? dateCol : dim1,
      xCol: secondMetric,
      agg: agg0,
      topN: 10,
      colSpan: 8,
      forecastSteps: dateCol >= 0 ? 3 : 0,
    },
    {
      id: nextId('vis'),
      title: `Đồng hồ Mục tiêu: ${mLabel}`,
      type: 'gauge',
      metricCol: firstMetric,
      dimCol: dim1,
      xCol: secondMetric,
      agg: agg0,
      topN: 8,
      colSpan: 4,
      forecastSteps: 0,
    },
  ];
}

export function renderPowerBiCanvas(
  container: HTMLElement,
  analysis: IngestedFileAnalysis
): void {
  canvasListenerMap.get(container)?.abort();
  const abortCtrl = new AbortController();
  canvasListenerMap.set(container, abortCtrl);

  const excerpt = isDocumentExcerpt(analysis.file_type, analysis.columns || []);
  const rawCols = excerpt ? [...analysis.columns, 'Số từ', 'Số ký tự'] : analysis.columns || [];
  const rawRows = excerpt ? (analysis.sample_rows || []).map(row => {
    const text = row[1] || '';
    return [...row, String(text.split(/\s+/).filter(Boolean).length), String(text.length)];
  }) : analysis.sample_rows || [];
  if (!rawCols.length || !rawRows.length) {
    container.innerHTML = `<div class="pbi-empty">File này không chứa dữ liệu dạng bảng (CSV/Excel/JSON) để mở Power BI Desktop Studio.</div>`;
    return;
  }

  const initSchema = detectDatasetSchema(rawCols, rawRows);
  const initNums = initSchema.filter((c) => c.kind === 'number');
  const initCats = initSchema.filter((c) => c.kind === 'category');
  const initDate = initSchema.find((c) => c.kind === 'date')?.index ?? -1;
  const firstMetric = initNums[0]?.index ?? -1;
  const dim1 = initCats[0]?.index ?? initSchema.find((c) => c.kind !== 'number')?.index ?? 0;

  const savedTheme = (() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  })();
  const savedPalette = (() => {
    try {
      const k = window.localStorage.getItem(PALETTE_STORAGE_KEY) as PbiPaletteKey | null;
      return k && PBI_PALETTES[k] ? k : 'classic';
    } catch {
      return 'classic';
    }
  })();

  const page1: ReportPageConfig = {
    id: nextId('page'),
    name: 'Tổng Quan',
    visuals: buildTemplateVisuals('executive', initSchema, rawCols, initDate),
  };
  const page2: ReportPageConfig = {
    id: nextId('page'),
    name: 'Pareto & Cơ Cấu',
    visuals: buildTemplateVisuals('pareto', initSchema, rawCols, initDate),
  };
  const page3: ReportPageConfig = {
    id: nextId('page'),
    name: 'Dự Báo & Bất Thường',
    visuals: buildTemplateVisuals('forecast', initSchema, rawCols, initDate),
  };

  const state: StudioState = {
    viewMode: 'report',
    ribbonTab: 'home',
    themeMode: savedTheme,
    paletteKey: savedPalette,
    showDataLabels: true,
    showGridlines: true,
    showNarrative: true,
    conditionalFmt: false,
    zoomPct: 100,
    paneFiltersOpen: false,
    paneVisualsOpen: true,
    paneDataOpen: typeof window !== 'undefined' ? window.innerWidth >= 1320 : true,
    visPaneSubTab: 'build',
    focusVisualId: null,
    openMenuVisualId: null,
    editingVisualId: null,
    editingKpiKey: null,
    kpiOverrides: {},
    renamingPageId: null,
    tableModeVisualIds: new Set<string>(),
    activeTemplate: 'executive',
    pqSteps: [],
    dateCol: initDate,
    dateFrom: '',
    dateTo: '',
    granularity: 'month',
    globalForecastSteps: 3,
    slicerCols: initCats.slice(0, 2).map((c) => c.index),
    slicers: {},
    crossFilter: null,
    quickFilter: createEmptyQuickFilter(dim1, firstMetric),
    kpiOrder: ['metric', 'avg', 'rows', 'growth'],
    pages: [page1, page2, page3],
    activePageId: page1.id,
    selectedVisualId: page1.visuals[0].id,
    copilotText: '',
    copilotStatus: '',
    fieldSearchText: '',
    dataViewSearch: '',
    dataViewSortCol: -1,
    dataViewSortAsc: true,
  };

  const getActivePage = (): ReportPageConfig => {
    return state.pages.find((p) => p.id === state.activePageId) || state.pages[0];
  };

  // Undo / Redo History Stack (30 snapshots)
  const MAX_HISTORY = 30;
  const undoStack: string[] = [];
  const redoStack: string[] = [];
  const captureSnapshot = (): string =>
    JSON.stringify({
      pages: state.pages,
      activePageId: state.activePageId,
      selectedVisualId: state.selectedVisualId,
      kpiOrder: state.kpiOrder,
      kpiOverrides: state.kpiOverrides,
      pqSteps: state.pqSteps,
      slicerCols: state.slicerCols,
    });
  const restoreSnapshot = (snapJson: string) => {
    try {
      const snap = JSON.parse(snapJson) as {
        pages: ReportPageConfig[];
        activePageId: string;
        selectedVisualId: string;
        kpiOrder: KpiSlotKey[];
        kpiOverrides?: Partial<Record<KpiSlotKey, KpiCardOverride>>;
        pqSteps: PowerQueryStep[];
        slicerCols: number[];
      };
      if (Array.isArray(snap.pages) && snap.pages.length > 0) state.pages = snap.pages;
      if (snap.activePageId) state.activePageId = snap.activePageId;
      if (snap.selectedVisualId) state.selectedVisualId = snap.selectedVisualId;
      if (Array.isArray(snap.kpiOrder) && snap.kpiOrder.length === 4) state.kpiOrder = snap.kpiOrder;
      if (snap.kpiOverrides && typeof snap.kpiOverrides === 'object') state.kpiOverrides = snap.kpiOverrides;
      if (Array.isArray(snap.pqSteps)) state.pqSteps = snap.pqSteps;
      if (Array.isArray(snap.slicerCols)) state.slicerCols = snap.slicerCols;
      state.focusVisualId = null;
      state.renamingPageId = null;
    } catch {
      // ignore
    }
  };
  const pushHistory = () => {
    undoStack.push(captureSnapshot());
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  };
  const doUndo = () => {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(captureSnapshot());
    restoreSnapshot(prev);
    state.copilotStatus = 'Đã hoàn tác (Undo).';
    redraw();
  };
  const doRedo = () => {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(captureSnapshot());
    restoreSnapshot(next);
    state.copilotStatus = 'Đã làm lại (Redo).';
    redraw();
  };

  // Floating tooltip singleton
  let tipEl = document.getElementById('pbi-float-tooltip');
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.id = 'pbi-float-tooltip';
    tipEl.className = 'pbi-float-tip';
    document.body.appendChild(tipEl);
  }
  const hideTip = () => {
    if (tipEl) tipEl.style.display = 'none';
  };
  container.addEventListener(
    'mousemove',
    (ev) => {
      const target = (ev.target as HTMLElement | null)?.closest('[data-pbi-tip]') as HTMLElement | null;
      if (!target || !tipEl) {
        hideTip();
        return;
      }
      const rawTip = target.getAttribute('data-pbi-tip') || '';
      if (!rawTip) {
        hideTip();
        return;
      }
      const parts = rawTip.split('|');
      tipEl.innerHTML =
        `<div style="font-weight:700;color:#f2c811;margin-bottom:2px;">${escHtml(parts[0] || '')}</div>` +
        (parts[1] ? `<div style="font-weight:700;color:#ffffff;">${escHtml(parts[1])}</div>` : '') +
        (parts[2] ? `<div style="color:#cbd5e1;font-size:10px;margin-top:2px;">${escHtml(parts[2])}</div>` : '');
      tipEl.style.display = 'block';
      const x = Math.min(window.innerWidth - 255, ev.clientX + 14);
      const y = Math.min(window.innerHeight - 95, ev.clientY + 14);
      tipEl.style.left = `${Math.max(8, x)}px`;
      tipEl.style.top = `${Math.max(8, y)}px`;
    },
    { signal: abortCtrl.signal }
  );
  container.addEventListener('mouseleave', hideTip, { signal: abortCtrl.signal });

  // Pointer-based Drag & Drop (WebView2 safe) with Live Drop-Zone Shadow Area
  let suppressClickUntil = 0;
  let activeDrag: {
    payload: PointerDragKind;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    srcEl: HTMLElement | null;
    srcWidth: number;
    srcHeight: number;
    dragging: boolean;
    ghost: HTMLElement | null;
    placeholder: HTMLElement | null;
    lastDropTarget: HTMLElement | null;
    targetInsertIdx: number;
    resizePendingSpan: CardColSpan | null;
  } | null = null;

  const clearDragVisuals = (dragRef = activeDrag) => {
    if (!dragRef) return;
    if (dragRef.ghost) dragRef.ghost.remove();
    if (dragRef.placeholder) dragRef.placeholder.remove();
    if (dragRef.srcEl) {
      dragRef.srcEl.classList.remove('pbi-is-dragging-src', 'pbi-resizing-active');
    }
    if (dragRef.lastDropTarget) dragRef.lastDropTarget.classList.remove('pbi-drop-over');
    container.querySelector('.pbi-win-shell')?.classList.remove('pbi-field-dragging');
    document.body.style.cursor = '';
  };

  const cancelActiveDrag = () => {
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;
    if (drag.payload.kind === 'resize' && drag.srcEl) {
      drag.srcEl.classList.remove('span-4', 'span-6', 'span-8', 'span-12');
      drag.srcEl.classList.add(`span-${drag.payload.startSpan}`);
    }
    clearDragVisuals(drag);
  };

  const computeGridDropIndex = (
    gridEl: HTMLElement,
    itemSelector: string,
    clientX: number,
    clientY: number
  ): number => {
    const siblings = Array.from(gridEl.querySelectorAll(itemSelector)).filter(
      (el) => !el.classList.contains('pbi-is-dragging-src')
    ) as HTMLElement[];
    if (siblings.length === 0) return 0;

    // 1) Exact hit on a sibling card -> before or after based on horizontal/vertical midpoint
    for (let i = 0; i < siblings.length; i++) {
      const r = siblings[i].getBoundingClientRect();
      if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 8 && clientY <= r.bottom + 8) {
        const midX = r.left + r.width / 2;
        return clientX > midX ? i + 1 : i;
      }
    }

    // 2) Outside exact card bounds (e.g. grid gap or empty row tail) -> nearest card by vertical band then X
    let bestIdx = siblings.length;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < siblings.length; i++) {
      const r = siblings[i].getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const inSameRow = clientY >= r.top - 14 && clientY <= r.bottom + 14;
      const score = inSameRow ? Math.abs(clientX - cx) : Math.hypot(clientX - cx, (clientY - cy) * 2.2) + 500;
      if (score < bestScore) {
        bestScore = score;
        if (inSameRow) {
          bestIdx = clientX > cx ? i + 1 : i;
        } else {
          bestIdx = clientY > cy ? i + 1 : i;
        }
      }
    }
    return Math.max(0, Math.min(siblings.length, bestIdx));
  };

  const placePlaceholderInGrid = (
    gridEl: HTMLElement,
    placeholder: HTMLElement,
    itemSelector: string,
    insertIdx: number
  ) => {
    const siblings = Array.from(gridEl.querySelectorAll(itemSelector)).filter(
      (el) => !el.classList.contains('pbi-is-dragging-src')
    );
    const refNode = siblings[insertIdx] || null;
    if (refNode) {
      if (placeholder.nextElementSibling !== refNode) {
        gridEl.insertBefore(placeholder, refNode);
      }
    } else if (gridEl.lastElementChild !== placeholder) {
      gridEl.appendChild(placeholder);
    }
  };

  const applyFieldToCard = (vis: VisualCardConfig, colIndex: number, colKind: ColumnKind, explicitWell?: string) => {
    if (explicitWell === 'dim') {
      vis.dimCol = colIndex;
    } else if (explicitWell === 'metric') {
      vis.metricCol = colIndex;
      if (colKind === 'number' && vis.agg === 'count') vis.agg = 'sum';
    } else if (explicitWell === 'x') {
      vis.xCol = colIndex;
    } else if (colKind === 'number') {
      vis.metricCol = colIndex;
      if (vis.agg === 'count') vis.agg = 'sum';
    } else {
      vis.dimCol = colIndex;
    }
  };

  window.addEventListener(
    'pointermove',
    (ev) => {
      if (!activeDrag) return;
      const dx = ev.clientX - activeDrag.startX;
      const dy = ev.clientY - activeDrag.startY;
      if (!activeDrag.dragging && Math.hypot(dx, dy) < 5) return;

      if (!activeDrag.dragging) {
        activeDrag.dragging = true;
        hideTip();
        const themeClasses = state.themeMode === 'dark' ? ['pbi-theme-scope', 'pbi-theme-dark'] : ['pbi-theme-scope'];
        if (activeDrag.payload.kind === 'resize') {
          document.body.style.cursor = 'ew-resize';
          activeDrag.srcEl?.classList.add('pbi-resizing-active');
          const pill = document.createElement('div');
          pill.className = 'pbi-resize-pill';
          pill.textContent = `Độ rộng: ${activeDrag.payload.startSpan}/12 (${SPAN_LABELS[activeDrag.payload.startSpan]})`;
          document.body.appendChild(pill);
          activeDrag.ghost = pill;
        } else if (activeDrag.payload.kind === 'card' && activeDrag.srcEl) {
          const curPage = getActivePage();
          const vis = curPage.visuals.find((v) => v.id === (activeDrag?.payload as { visualId: string }).visualId);
          const span = vis ? normalizeColSpan(vis.colSpan ?? vis.span) : 6;
          const gridEl = activeDrag.srcEl.closest('.pbi-visual-grid') as HTMLElement | null;

          // Mount floating preview on document.body (immune to modal transform) with theme scope vars
          const ghost = activeDrag.srcEl.cloneNode(true) as HTMLElement;
          ghost.classList.remove('selected', 'pbi-drop-over');
          ghost.classList.add('pbi-floating-card-ghost', ...themeClasses);
          ghost.style.width = `${Math.round(activeDrag.srcWidth)}px`;
          ghost.style.height = `${Math.round(activeDrag.srcHeight)}px`;
          ghost.style.left = `${ev.clientX - activeDrag.offsetX}px`;
          ghost.style.top = `${ev.clientY - activeDrag.offsetY}px`;
          document.body.appendChild(ghost);
          activeDrag.ghost = ghost;

          // Build glowing drop-zone shadow placeholder underneath with exact grid footprint
          const ph = document.createElement('div');
          ph.className = `pbi-drop-placeholder span-${span}`;
          ph.style.minHeight = `${Math.max(150, Math.round(activeDrag.srcHeight))}px`;
          ph.innerHTML = `
            <div class="pbi-drop-ph-badge">Khu vực thả (${span}/12 cột • ${SPAN_LABELS[span]})</div>
            <div class="pbi-drop-ph-sub">Thả chuột để đặt "${escHtml(activeDrag.payload.title)}" vào đây</div>
          `;
          activeDrag.placeholder = ph;

          if (gridEl) {
            gridEl.insertBefore(ph, activeDrag.srcEl);
            activeDrag.srcEl.classList.add('pbi-is-dragging-src');
            activeDrag.targetInsertIdx = curPage.visuals.findIndex((v) => v.id === vis?.id);
          }
          document.body.style.cursor = 'grabbing';
        } else if (activeDrag.payload.kind === 'kpi' && activeDrag.srcEl) {
          const gridEl = activeDrag.srcEl.closest('.pbi-kpi-grid') as HTMLElement | null;
          const ghost = activeDrag.srcEl.cloneNode(true) as HTMLElement;
          ghost.classList.add('pbi-floating-card-ghost', ...themeClasses);
          ghost.style.width = `${Math.round(activeDrag.srcWidth)}px`;
          ghost.style.height = `${Math.round(activeDrag.srcHeight)}px`;
          ghost.style.left = `${ev.clientX - activeDrag.offsetX}px`;
          ghost.style.top = `${ev.clientY - activeDrag.offsetY}px`;
          document.body.appendChild(ghost);
          activeDrag.ghost = ghost;

          const ph = document.createElement('div');
          ph.className = 'pbi-kpi-placeholder';
          ph.style.minHeight = `${Math.max(76, Math.round(activeDrag.srcHeight))}px`;
          ph.textContent = 'Thả thẻ KPI vào đây';
          activeDrag.placeholder = ph;

          if (gridEl) {
            gridEl.insertBefore(ph, activeDrag.srcEl);
            activeDrag.srcEl.classList.add('pbi-is-dragging-src');
            activeDrag.targetInsertIdx = state.kpiOrder.indexOf(activeDrag.payload.key);
          }
          document.body.style.cursor = 'grabbing';
        } else {
          // Field drag
          container.querySelector('.pbi-win-shell')?.classList.add('pbi-field-dragging');
          const ghost = document.createElement('div');
          ghost.className = 'pbi-drag-ghost';
          ghost.textContent = `Cột: ${activeDrag.payload.kind === 'field' ? activeDrag.payload.colName : ''}`;
          document.body.appendChild(ghost);
          activeDrag.ghost = ghost;
          document.body.style.cursor = 'grabbing';
        }
      }

      // Smooth edge auto-scroll inside canvas stage while dragging
      const scrollStage = container.querySelector('.pbi-stage-scroll') as HTMLElement | null;
      if (scrollStage && (activeDrag.payload.kind === 'card' || activeDrag.payload.kind === 'field')) {
        const sr = scrollStage.getBoundingClientRect();
        if (ev.clientY < sr.top + 44) scrollStage.scrollTop -= 12;
        else if (ev.clientY > sr.bottom - 44) scrollStage.scrollTop += 12;
      }

      if (activeDrag.payload.kind === 'resize') {
        const resizePayload = activeDrag.payload;
        const zoomFactor = state.zoomPct / 100;
        const scaledDx = dx / zoomFactor;
        const deltaCols = Math.round((scaledDx / Math.max(300, resizePayload.gridWidth)) * 12);
        const rawSpan = resizePayload.startSpan + deltaCols;
        const snapped: CardColSpan = rawSpan <= 5 ? 4 : rawSpan <= 7 ? 6 : rawSpan <= 10 ? 8 : 12;
        activeDrag.resizePendingSpan = snapped;
        if (activeDrag.srcEl) {
          activeDrag.srcEl.classList.remove('span-4', 'span-6', 'span-8', 'span-12');
          activeDrag.srcEl.classList.add(`span-${snapped}`);
        }
        if (activeDrag.ghost) {
          activeDrag.ghost.textContent = `Độ rộng: ${snapped}/12 (${SPAN_LABELS[snapped]})`;
          activeDrag.ghost.style.left = `${Math.min(window.innerWidth - 150, ev.clientX + 14)}px`;
          activeDrag.ghost.style.top = `${Math.max(8, ev.clientY - 26)}px`;
        }
        return;
      }

      if (activeDrag.payload.kind === 'card' && activeDrag.placeholder) {
        if (activeDrag.ghost) {
          activeDrag.ghost.style.left = `${ev.clientX - activeDrag.offsetX}px`;
          activeDrag.ghost.style.top = `${ev.clientY - activeDrag.offsetY}px`;
        }
        const gridEl = container.querySelector('.pbi-visual-grid') as HTMLElement | null;
        if (gridEl) {
          const nextIdx = computeGridDropIndex(gridEl, '[data-pbi-card]', ev.clientX, ev.clientY);
          if (nextIdx !== activeDrag.targetInsertIdx) {
            activeDrag.targetInsertIdx = nextIdx;
            placePlaceholderInGrid(gridEl, activeDrag.placeholder, '[data-pbi-card]', nextIdx);
          }
        }
        return;
      }

      if (activeDrag.payload.kind === 'kpi' && activeDrag.placeholder) {
        if (activeDrag.ghost) {
          activeDrag.ghost.style.left = `${ev.clientX - activeDrag.offsetX}px`;
          activeDrag.ghost.style.top = `${ev.clientY - activeDrag.offsetY}px`;
        }
        const gridEl = container.querySelector('.pbi-kpi-grid') as HTMLElement | null;
        if (gridEl) {
          const nextIdx = computeGridDropIndex(gridEl, '[data-pbi-kpi]', ev.clientX, ev.clientY);
          if (nextIdx !== activeDrag.targetInsertIdx) {
            activeDrag.targetInsertIdx = nextIdx;
            placePlaceholderInGrid(gridEl, activeDrag.placeholder, '[data-pbi-kpi]', nextIdx);
          }
        }
        return;
      }

      // Field drag tracking
      if (activeDrag.ghost) {
        activeDrag.ghost.style.left = `${ev.clientX + 12}px`;
        activeDrag.ghost.style.top = `${ev.clientY + 12}px`;
      }
      const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const target = under?.closest('[data-pbi-drop-well], [data-pbi-card], [data-pbi-kpi], [data-pbi-slicer-drop]') as HTMLElement | null;
      if (activeDrag.lastDropTarget !== target) {
        activeDrag.lastDropTarget?.classList.remove('pbi-drop-over');
        target?.classList.add('pbi-drop-over');
        activeDrag.lastDropTarget = target;
      }
    },
    { signal: abortCtrl.signal }
  );

  window.addEventListener(
    'pointerup',
    () => {
      if (!activeDrag) return;
      const drag = activeDrag;
      activeDrag = null;
      clearDragVisuals(drag);
      if (!drag.dragging) {
        // Unified selection on clean click (KPI Card or Chart Card -> open right Visualizations pane!)
        if (drag.payload.kind === 'kpi') {
          state.editingKpiKey = drag.payload.key;
          state.editingVisualId = null;
          state.openMenuVisualId = null;
          state.paneVisualsOpen = true;
          redraw();
        } else if (drag.payload.kind === 'card') {
          const clickedId = drag.payload.visualId;
          const changed =
            state.editingKpiKey !== null ||
            clickedId !== state.selectedVisualId ||
            !state.paneVisualsOpen;
          state.editingKpiKey = null;
          state.selectedVisualId = clickedId;
          state.paneVisualsOpen = true;
          if (changed) redraw();
        }
        return;
      }
      suppressClickUntil = Date.now() + 260;

      const curPage = getActivePage();

      if (drag.payload.kind === 'resize') {
        const vis = curPage.visuals.find((v) => v.id === (drag.payload as { visualId: string }).visualId);
        if (vis && drag.resizePendingSpan && vis.colSpan !== drag.resizePendingSpan) {
          pushHistory();
          vis.colSpan = drag.resizePendingSpan;
          redraw();
        }
        return;
      }

      if (drag.payload.kind === 'card') {
        const srcId = drag.payload.visualId;
        const fromIdx = curPage.visuals.findIndex((v) => v.id === srcId);
        if (fromIdx >= 0 && drag.targetInsertIdx >= 0) {
          const clampedIdx = Math.max(0, Math.min(curPage.visuals.length - 1, drag.targetInsertIdx));
          if (clampedIdx !== fromIdx) {
            pushHistory();
            const [moved] = curPage.visuals.splice(fromIdx, 1);
            curPage.visuals.splice(clampedIdx, 0, moved);
            state.selectedVisualId = moved.id;
            redraw();
          }
        }
        return;
      }

      if (drag.payload.kind === 'kpi') {
        const fromIdx = state.kpiOrder.indexOf(drag.payload.key);
        if (fromIdx >= 0 && drag.targetInsertIdx >= 0) {
          const clampedIdx = Math.max(0, Math.min(state.kpiOrder.length - 1, drag.targetInsertIdx));
          if (clampedIdx !== fromIdx) {
            pushHistory();
            const [moved] = state.kpiOrder.splice(fromIdx, 1);
            state.kpiOrder.splice(clampedIdx, 0, moved);
            redraw();
          }
        }
        return;
      }

      if (drag.payload.kind === 'field' && drag.lastDropTarget) {
        const target = drag.lastDropTarget;
        const well = target.getAttribute('data-pbi-drop-well');
        const cardId = target.getAttribute('data-pbi-card');
        const kpiDropKey = target.getAttribute('data-pbi-kpi') as KpiSlotKey | null;
        const isSlicerDrop = target.hasAttribute('data-pbi-slicer-drop');
        if (isSlicerDrop) {
          if (!state.slicerCols.includes(drag.payload.colIndex)) {
            pushHistory();
            state.slicerCols.push(drag.payload.colIndex);
            state.copilotStatus = `Đã thêm Slicer cho cột [${drag.payload.colName}].`;
            redraw();
          }
        } else if (well === 'kpi-metric' && state.editingKpiKey) {
          pushHistory();
          const kKey = state.editingKpiKey;
          const prevOv = state.kpiOverrides[kKey];
          const nextAgg: AggMode = drag.payload.colKind === 'number' ? (prevOv?.agg && prevOv.agg !== 'count' ? prevOv.agg : 'sum') : 'count';
          state.kpiOverrides[kKey] = {
            ...(prevOv || { title: '', metricCol: drag.payload.colIndex, agg: nextAgg }),
            metricCol: drag.payload.colIndex,
            agg: nextAgg,
            title: `${AGG_LABELS[nextAgg]} • ${drag.payload.colName}`,
          };
          redraw();
        } else if (kpiDropKey) {
          pushHistory();
          const prevOv = state.kpiOverrides[kpiDropKey];
          const nextAgg: AggMode = drag.payload.colKind === 'number' ? (prevOv?.agg && prevOv.agg !== 'count' ? prevOv.agg : 'sum') : 'count';
          state.kpiOverrides[kpiDropKey] = {
            ...(prevOv || { title: '', metricCol: drag.payload.colIndex, agg: nextAgg }),
            metricCol: drag.payload.colIndex,
            agg: nextAgg,
            title: `${AGG_LABELS[nextAgg]} • ${drag.payload.colName}`,
          };
          state.editingKpiKey = kpiDropKey;
          state.paneVisualsOpen = true;
          redraw();
        } else if (well) {
          const sel = curPage.visuals.find((v) => v.id === state.selectedVisualId);
          if (sel) {
            pushHistory();
            applyFieldToCard(sel, drag.payload.colIndex, drag.payload.colKind, well);
            redraw();
          }
        } else if (cardId) {
          const vis = curPage.visuals.find((v) => v.id === cardId);
          if (vis) {
            pushHistory();
            applyFieldToCard(vis, drag.payload.colIndex, drag.payload.colKind);
            state.selectedVisualId = vis.id;
            state.editingKpiKey = null;
            redraw();
          }
        }
      }
    },
    { signal: abortCtrl.signal }
  );

  window.addEventListener('pointercancel', cancelActiveDrag, { signal: abortCtrl.signal });
  window.addEventListener('blur', cancelActiveDrag, { signal: abortCtrl.signal });
  window.addEventListener(
    'keydown',
    (ev) => {
      const pbiPane = document.getElementById('fd-pane-powerbi');
      const modal = document.getElementById('file-dashboard-modal');
      const isPbiVisible = Boolean(
        modal && modal.style.display !== 'none' && pbiPane && pbiPane.style.display !== 'none'
      );
      if (!isPbiVisible) return;

      if (ev.key === 'Escape') {
        if (activeDrag) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          cancelActiveDrag();
          return;
        }
        if (state.renamingPageId) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          state.renamingPageId = null;
          redraw();
          return;
        }
        if (state.openMenuVisualId || state.editingVisualId || state.editingKpiKey) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          state.openMenuVisualId = null;
          state.editingVisualId = null;
          state.editingKpiKey = null;
          redraw();
          return;
        }
        if (state.focusVisualId) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          state.focusVisualId = null;
          redraw();
          return;
        }
      }

      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
        const k = ev.key.toLowerCase();
        if (k === 'z' && !ev.shiftKey) {
          ev.preventDefault();
          doUndo();
        } else if (k === 'y' || (k === 'z' && ev.shiftKey)) {
          ev.preventDefault();
          doRedo();
        }
      }
    },
    { capture: true, signal: abortCtrl.signal }
  );

  // Copilot Command Executor
  const applyCopilotCommand = (cmd: PbiCopilotCommand, schema: ColumnSchema[]) => {
    const curPage = getActivePage();
    const findColIdx = (name?: string): number => {
      if (!name) return -1;
      const low = name.toLowerCase();
      return schema.findIndex((c) => c.name.toLowerCase() === low || c.name.toLowerCase().includes(low));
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

    if (cmd.action === 'calc_column' && cmd.calcName && cmd.calcFormula) {
      state.pqSteps.push({
        id: nextId('pq'),
        type: 'calc_column',
        enabled: true,
        newName: cmd.calcName,
        formula: cmd.calcFormula,
      });
      state.copilotStatus = `Đã tạo cột DAX [${cmd.calcName}] = ${cmd.calcFormula}`;
      return;
    }

    if (cmd.granularity) state.granularity = cmd.granularity;
    if (typeof cmd.forecastSteps === 'number') state.globalForecastSteps = cmd.forecastSteps;
    if (cmd.quickPreset) state.quickFilter.preset = cmd.quickPreset;
    if (cmd.quickFx) state.quickFilter.fxExpr = cmd.quickFx;

    if (cmd.filterCol && cmd.filterVal) {
      const fIdx = findColIdx(cmd.filterCol);
      if (fIdx >= 0) {
        if (!state.slicerCols.includes(fIdx)) state.slicerCols.push(fIdx);
        state.slicers[fIdx] = cmd.filterVal;
      }
    }

    if (cmd.action === 'add_visual') {
      const mIdx = findColIdx(cmd.metricCol);
      const dIdx = findColIdx(cmd.dimCol);
      const xIdx = findColIdx(cmd.xCol);
      const vType = cmd.visualType || 'column';
      const fallbackM = schema.find((c) => c.kind === 'number')?.index ?? -1;
      const fallbackD = schema.find((c) => c.kind !== 'number')?.index ?? 0;
      const newVis: VisualCardConfig = {
        id: nextId('vis'),
        title: cmd.title || `${VISUAL_TYPES.find((v) => v.type === vType)?.label || vType}`,
        type: vType,
        metricCol: mIdx >= 0 ? mIdx : fallbackM,
        dimCol: dIdx >= 0 ? dIdx : vType === 'trend' && state.dateCol >= 0 ? state.dateCol : fallbackD,
        xCol: xIdx >= 0 ? xIdx : fallbackM,
        agg: cmd.agg || (fallbackM >= 0 ? 'sum' : 'count'),
        topN: cmd.topN || 10,
        colSpan: vType === 'trend' || vType === 'pareto' || vType === 'matrix' ? 12 : 6,
        forecastSteps: cmd.forecastSteps ?? (vType === 'trend' ? state.globalForecastSteps : 0),
      };
      curPage.visuals.push(newVis);
      state.selectedVisualId = newVis.id;
      state.viewMode = 'report';
    } else if (cmd.action === 'update_selected') {
      const sel = curPage.visuals.find((v) => v.id === state.selectedVisualId) || curPage.visuals[0];
      if (sel) {
        if (cmd.visualType) sel.type = cmd.visualType;
        const mIdx = findColIdx(cmd.metricCol);
        const dIdx = findColIdx(cmd.dimCol);
        const xIdx = findColIdx(cmd.xCol);
        if (mIdx >= 0) sel.metricCol = mIdx;
        if (dIdx >= 0) sel.dimCol = dIdx;
        if (xIdx >= 0) sel.xCol = xIdx;
        if (cmd.agg) sel.agg = cmd.agg;
        if (cmd.topN) sel.topN = cmd.topN;
        if (cmd.forecastSteps !== undefined) sel.forecastSteps = cmd.forecastSteps;
        if (cmd.title) sel.title = cmd.title;
      }
      state.viewMode = 'report';
    } else if (cmd.action === 'forecast') {
      const trendVis = curPage.visuals.find((v) => v.type === 'trend');
      if (trendVis && cmd.forecastSteps !== undefined) {
        trendVis.forecastSteps = cmd.forecastSteps;
      }
      state.viewMode = 'report';
    }
    state.copilotStatus = cmd.explanation || 'Đã áp dụng lệnh Power BI Copilot.';
  };

  window.addEventListener(
    'duck-pbi-apply-copilot',
    (ev) => {
      const cmd = (ev as CustomEvent<PbiCopilotCommand>).detail;
      if (!cmd) return;
      const tr = applyPowerQueryPipeline(rawCols, rawRows, state.pqSteps);
      const sch = detectDatasetSchema(tr.columns, tr.rows, tr.calculatedCols);
      applyCopilotCommand(cmd, sch);
      redraw();
    },
    { signal: abortCtrl.signal }
  );

  // ==================== MAIN REDRAW ====================
  const redraw = () => {
    const prevStageScroll = (container.querySelector('.pbi-stage-scroll') as HTMLElement | null)?.scrollTop ?? 0;
    const transformed = applyPowerQueryPipeline(rawCols, rawRows, state.pqSteps);
    const cols = transformed.columns;
    const allRows = transformed.rows;
    const schema = detectDatasetSchema(cols, allRows, transformed.calculatedCols);
    const numericCols = schema.filter((c) => c.kind === 'number');
    const dateCols = schema.filter((c) => c.kind === 'date');
    const catCols = schema.filter((c) => c.kind === 'category' || c.kind === 'text');
    const colStatsMap = buildColumnStatsMap(cols, allRows);
    const activeColors = PBI_PALETTES[state.paletteKey].colors;

    const curPage = getActivePage();
    if (!curPage.visuals.some((v) => v.id === state.selectedVisualId) && curPage.visuals.length > 0) {
      state.selectedVisualId = curPage.visuals[0].id;
    }
    const selectedVis = curPage.visuals.find((v) => v.id === state.selectedVisualId) || curPage.visuals[0];
    const primaryMetricCol = selectedVis && selectedVis.metricCol >= 0 ? selectedVis.metricCol : numericCols[0]?.index ?? -1;
    const primaryAgg: AggMode = selectedVis ? selectedVis.agg : primaryMetricCol >= 0 ? 'sum' : 'count';
    const primaryMetricLabel = primaryMetricCol >= 0 ? cols[primaryMetricCol] : 'Bản ghi';

    // Apply Slicers + Cross-Filter + Global Date Range (applies to ALL visuals & tables!) + Quick Filters
    const fromDayMs = state.dateFrom ? Date.parse(`${state.dateFrom}T00:00:00Z`) : null;
    const toDayMs = state.dateTo ? Date.parse(`${state.dateTo}T23:59:59.999Z`) : null;
    let baseFiltered = allRows.filter((r) => {
      for (const [colKey, val] of Object.entries(state.slicers)) {
        if (!val) continue;
        const cell = String(r[Number(colKey)] ?? '').trim() || '(Trống)';
        if (cell !== val) return false;
      }
      if (state.crossFilter) {
        const cell = String(r[state.crossFilter.col] ?? '').trim() || '(Trống)';
        if (cell !== state.crossFilter.val) return false;
      }
      if (state.dateCol >= 0 && (fromDayMs !== null || toDayMs !== null)) {
        const d = parseDateCell(r[state.dateCol]);
        if (!d) return false;
        const t = d.getTime();
        if (fromDayMs !== null && Number.isFinite(fromDayMs) && t < fromDayMs) return false;
        if (toDayMs !== null && Number.isFinite(toDayMs) && t > toDayMs) return false;
      }
      return true;
    });

    const qfResult = applyQuickFilters(baseFiltered, cols, primaryMetricCol, state.quickFilter, colStatsMap);
    const filteredRows = qfResult.rows;

    const summarizeRows = (rows: string[][]) => {
      if (primaryMetricCol < 0) return { val: rows.length, avg: 1, count: rows.length };
      const vals: number[] = [];
      const raws: string[] = [];
      let sum = 0;
      for (const r of rows) {
        const rawStr = String(r[primaryMetricCol] ?? '').trim();
        const num = parseNumberCell(rawStr);
        if (num === null) continue;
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

    // Active Filter Pills (each individually removable!)
    const activeFilterPills: Array<{ label: string; rmKind: string; rmKey?: string }> = [];
    for (const [colKey, val] of Object.entries(state.slicers)) {
      if (val) activeFilterPills.push({ label: `${cols[Number(colKey)]}: ${val}`, rmKind: 'slicer', rmKey: colKey });
    }
    if (state.crossFilter) {
      activeFilterPills.push({ label: `Cross: ${cols[state.crossFilter.col]} = ${state.crossFilter.val}`, rmKind: 'cf' });
    }
    if (state.dateFrom || state.dateTo) {
      activeFilterPills.push({ label: `Ngày: ${state.dateFrom || '...'} -> ${state.dateTo || '...'}`, rmKind: 'date' });
    }
    if (state.quickFilter.searchText.trim()) {
      activeFilterPills.push({ label: `Tìm: "${state.quickFilter.searchText.trim()}"`, rmKind: 'search' });
    }
    if (state.quickFilter.preset !== 'none') {
      const pLbl = QF_PRESET_BTNS.find((p) => p.key === state.quickFilter.preset)?.label || state.quickFilter.preset;
      activeFilterPills.push({ label: `Preset: ${pLbl}`, rmKind: 'preset' });
    }
    if (state.quickFilter.rangeCol >= 0 && (state.quickFilter.rangeMin.trim() || state.quickFilter.rangeMax.trim())) {
      activeFilterPills.push({
        label: `${cols[state.quickFilter.rangeCol]}: [${state.quickFilter.rangeMin || '-inf'}..${state.quickFilter.rangeMax || '+inf'}]`,
        rmKind: 'range',
      });
    }
    if (state.quickFilter.multiDimCol >= 0 && state.quickFilter.multiValues.length > 0) {
      activeFilterPills.push({
        label: `${state.quickFilter.multiExclude ? 'Loại' : 'Chọn'} ${cols[state.quickFilter.multiDimCol]} (${state.quickFilter.multiValues.length})`,
        rmKind: 'multi',
      });
    }
    if (state.quickFilter.fxExpr.trim() && !qfResult.fxError) {
      activeFilterPills.push({ label: `fx: ${state.quickFilter.fxExpr.trim()}`, rmKind: 'fx' });
    }

    // Smart Narrative Computation
    const narrativeDimCol = selectedVis ? selectedVis.dimCol : dim1;
    const narrativeBuckets = aggregateByColumn(filteredRows, narrativeDimCol, primaryMetricCol, primaryAgg);
    const narTotalPos = narrativeBuckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
    const topNarBucket = narrativeBuckets[0] || null;
    const narrativeHtml = buildSmartNarrativeHtml({
      fileName: analysis.file_name,
      filteredCount: filteredRows.length,
      totalCount: allRows.length,
      metricName: primaryMetricLabel,
      aggLabel: AGG_LABELS[primaryAgg],
      metricValue: totalFiltered.val,
      sharePct,
      topBucket: topNarBucket,
      topBucketSharePct: topNarBucket ? (Math.max(0, topNarBucket.value) / narTotalPos) * 100 : 0,
      dimName: cols[narrativeDimCol] || 'Nhóm',
      growthPct: tiGlobal.growthPct,
      growthLabel: tiGlobal.growthLabel,
      r2: tiGlobal.r2,
      activeFilterCount: activeFilterPills.length,
    });

    // Helper: crisp inline sparkline SVG for KPI cards
    const buildSparklineSvg = (nums: number[], strokeCol: string): string => {
      if (nums.length < 2) return '';
      const sample = nums.slice(-14);
      const minV = Math.min(...sample);
      const maxV = Math.max(...sample);
      const spanV = maxV - minV || 1;
      const pts = sample
        .map((v, i) => {
          const x = (i / (sample.length - 1)) * 62 + 2;
          const y = 21 - ((v - minV) / spanV) * 17;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
      return `<svg class="pbi-kpi-spark" viewBox="0 0 66 24" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${strokeCol}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
    };
    const sparkSeries =
      tiGlobal.points.length >= 2
        ? tiGlobal.points.map((p) => p.value)
        : narrativeBuckets.slice(0, 10).map((b) => b.value);

    // Executive KPI Cards (Individually Editable on Click + Delta Pill & Mini Sparkline)
    const growthDeltaClass =
      tiGlobal.growthPct === null ? 'neu' : tiGlobal.growthPct >= 0 ? 'pos' : 'neg';
    const growthDeltaText =
      tiGlobal.growthPct !== null
        ? `${tiGlobal.growthPct >= 0 ? '+' : ''}${tiGlobal.growthPct.toFixed(1)}%`
        : 'Chưa đủ dữ liệu';

    const computeMetricForKpi = (rows: string[][], colIdx: number, agg: AggMode): number => {
      if (colIdx < 0) return rows.length;
      const vals: number[] = [];
      const raws: string[] = [];
      for (const r of rows) {
        const rawStr = String(r[colIdx] ?? '').trim();
        const n = parseNumberCell(rawStr);
        if (n === null && agg !== 'distinct' && agg !== 'count') continue;
        if (n !== null) vals.push(n);
        raws.push(rawStr);
      }
      return computeAggregation(vals, raws, agg);
    };

    const KPI_DEFAULT_META: Record<KpiSlotKey, { title: string; col: number; agg: AggMode; accent: KpiAccentKey }> = {
      metric: { title: `${AGG_LABELS[primaryAgg]} • ${primaryMetricLabel}`, col: primaryMetricCol, agg: primaryAgg, accent: 'gold' },
      avg: { title: `Trung bình • ${primaryMetricLabel}`, col: primaryMetricCol, agg: 'avg', accent: 'blue' },
      rows: { title: 'Bản ghi đang lọc', col: -1, agg: 'count', accent: 'green' },
      growth: { title: 'Tăng trưởng & Dự báo', col: primaryMetricCol, agg: primaryAgg, accent: 'amber' },
    };

    const accentToClass = (a: KpiAccentKey): string =>
      a === 'gold' ? 'pbi-kpi-gold' : a === 'green' ? 'pbi-kpi-green' : a === 'amber' ? 'pbi-kpi-amber' : '';

    const renderCustomOrDefaultKpi = (
      key: KpiSlotKey,
      defAccent: KpiAccentKey,
      valColor: string,
      sparkColor: string,
      defTitle: string,
      defValHtml: string,
      defPillCls: string,
      defPillText: string,
      defBarPct: number | null,
      defSubHtml: string
    ): string => {
      const ov = state.kpiOverrides[key];
      const isSelected = state.editingKpiKey === key;
      const accentCls = accentToClass(ov?.accent ?? defAccent);
      const showSpark = ov?.showSparkline !== false;
      let lbl = defTitle;
      let valHtml = defValHtml;
      let pillCls = defPillCls;
      let pillText = defPillText;
      let barPct = defBarPct;
      let subHtml = defSubHtml;

      if (ov) {
        const curVal = computeMetricForKpi(filteredRows, ov.metricCol, ov.agg);
        const fullVal = computeMetricForKpi(allRows, ov.metricCol, ov.agg);
        const colLbl = ov.metricCol >= 0 ? cols[ov.metricCol] || 'Cột' : 'Bản ghi';
        lbl = ov.title || `${AGG_LABELS[ov.agg]} • ${colLbl}`;
        valHtml = escHtml(fmtNum(curVal));
        if (ov.target && ov.target > 0) {
          const pctT = (curVal / ov.target) * 100;
          pillCls = pctT >= 100 ? 'pos' : pctT >= 70 ? 'neu' : 'neg';
          pillText = `${pctT.toFixed(0)}% mục tiêu`;
          barPct = Math.max(0, Math.min(100, pctT));
          subHtml = `Mục tiêu: ${escHtml(fmtNum(ov.target))} • ${escHtml(AGG_LABELS[ov.agg])} ${escHtml(colLbl)}`;
        } else {
          const sh = fullVal !== 0 ? Math.max(0, Math.min(100, (curVal / fullVal) * 100)) : 100;
          pillCls = sh >= 50 ? 'pos' : 'neu';
          pillText = `${sh.toFixed(0)}%`;
          barPct = sh;
          subHtml = `${escHtml(AGG_LABELS[ov.agg])} ${escHtml(colLbl)} (Tổng: ${escHtml(fmtNum(fullVal))})`;
        }
      }

      return `
        <div class="pbi-kpi-card ${accentCls} ${isSelected ? 'selected' : ''}" data-pbi-kpi="${key}" title="Bấm để chọn & chỉnh sửa ở khung Visualizations bên phải • Kéo để đổi vị trí">
          <div class="pbi-kpi-top">
            <div class="pbi-kpi-lbl">${escHtml(lbl)}</div>
            <span class="pbi-kpi-delta-pill ${pillCls}">${escHtml(pillText)}</span>
          </div>
          <div class="pbi-kpi-mid">
            <div class="pbi-kpi-val" style="color:${valColor};">${valHtml}</div>
            ${showSpark ? buildSparklineSvg(sparkSeries, sparkColor) : ''}
          </div>
          ${barPct !== null ? `<div class="pbi-kpi-bar"><div style="width:${barPct.toFixed(1)}%;"></div></div>` : ''}
          <div class="pbi-kpi-sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${subHtml}</div>
        </div>`;
    };

    const kpiCardMap: Record<KpiSlotKey, string> = {
      metric: renderCustomOrDefaultKpi(
        'metric',
        'gold',
        'var(--pbi-text)',
        '#d9a404',
        `${AGG_LABELS[primaryAgg]} • ${primaryMetricLabel}`,
        escHtml(fmtNum(totalFiltered.val)),
        sharePct >= 50 ? 'pos' : 'neu',
        `${sharePct.toFixed(0)}%`,
        sharePct,
        `Đã nạp · ${escHtml(fmtNum(totalAll.val))}`
      ),
      avg: renderCustomOrDefaultKpi(
        'avg',
        'blue',
        'var(--pbi-accent)',
        activeColors[0] || '#118DFF',
        `Trung bình • ${primaryMetricLabel}`,
        escHtml(fmtNum(totalFiltered.avg)),
        'neu',
        `${fmtNum(totalFiltered.count)} mẫu`,
        null,
        `Cột: ${escHtml(primaryMetricLabel)}`
      ),
      rows: renderCustomOrDefaultKpi(
        'rows',
        'green',
        'var(--pbi-green)',
        '#107c10',
        'Bản ghi đang lọc',
        fmtNum(filteredRows.length),
        'pos',
        `${rowPct.toFixed(0)}%`,
        rowPct,
        `Tổng ${fmtNum(allRows.length)} dòng`
      ),
      growth: renderCustomOrDefaultKpi(
        'growth',
        'amber',
        tiGlobal.growthPct === null
          ? 'var(--pbi-amber)'
          : tiGlobal.growthPct >= 0
          ? 'var(--pbi-green)'
          : 'var(--pbi-red)',
        tiGlobal.growthPct !== null && tiGlobal.growthPct < 0 ? '#d13438' : '#107c10',
        'Tăng trưởng & Dự báo',
        tiGlobal.growthPct !== null
          ? `${tiGlobal.growthPct >= 0 ? '+' : ''}${tiGlobal.growthPct.toFixed(1)}%`
          : '—',
        growthDeltaClass,
        growthDeltaText,
        null,
        tiGlobal.growthPct !== null
          ? `${escHtml(tiGlobal.growthLabel)} • R2=${tiGlobal.r2 !== null ? tiGlobal.r2.toFixed(2) : '--'}`
          : state.dateCol < 0 ? 'Chọn cột ngày' : 'Cần hai kỳ liên tiếp và kỳ gốc khác 0'
      ),
    };
    const kpiStripHtml = state.kpiOrder.map((k) => kpiCardMap[k]).join('');

    // Render Visual Card Body (including Show-as-Table, SortMode & Conditional Formatting!)
    const renderVisualBody = (vis: VisualCardConfig): { bodyHtml: string; badge: string } => {
      const mLabel = vis.metricCol >= 0 ? cols[vis.metricCol] : 'Số dòng';
      const dLabel = cols[vis.dimCol] || 'Nhóm';
      const sortMode: VisualSortMode = vis.sortMode || 'desc';

      if (state.tableModeVisualIds.has(vis.id)) {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode);
        const totalV = buckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
        return {
          badge: 'BẢNG DỮ LIỆU',
          bodyHtml: `
            <div class="pbi-matrix-wrap">
              <table class="pbi-matrix">
                <thead>
                  <tr><th>#</th><th>${escHtml(dLabel)}</th><th>${escHtml(AGG_LABELS[vis.agg])} (${escHtml(mLabel)})</th><th>Tỷ trọng</th><th>Số dòng</th></tr>
                </thead>
                <tbody>
                  ${buckets
                    .slice(0, 30)
                    .map((b, i) => {
                      const sh = ((Math.max(0, b.value) / totalV) * 100).toFixed(1);
                      const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                      return `<tr class="${isAct ? 'active' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${escHtml(b.label)}" style="cursor:pointer;">
                        <td>${i + 1}</td><td><b>${escHtml(b.label)}</b></td><td>${escHtml(fmtNum(b.value))}</td><td>${sh}%</td><td>${b.count}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`,
        };
      }

      if (vis.type === 'bar') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode);
        const top = buckets.slice(0, vis.topN);
        const maxVal = Math.max(...top.map((b) => Math.abs(b.value)), 1);
        const rawMax = top.length > 0 ? Math.max(...top.map((b) => b.value)) : 0;
        const rawMin = top.length > 0 ? Math.min(...top.map((b) => b.value)) : 0;
        const sumAll = buckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
        const html =
          top.length > 0
            ? `<div class="pbi-bars">${top
                .map((b, idx) => {
                  const pct = Math.max(3, (Math.abs(b.value) / maxVal) * 100);
                  const share = ((Math.max(0, b.value) / sumAll) * 100).toFixed(1);
                  const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                  const isDim = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val !== b.label;
                  let fillCol = activeColors[idx % activeColors.length];
                  let cfTag = '';
                  if (state.conditionalFmt && top.length > 1) {
                    if (b.value === rawMax) {
                      fillCol = '#d9a404';
                      cfTag = '<span class="pbi-cf-tag top">TOP</span>';
                    } else if (b.value === rawMin) {
                      fillCol = '#d13438';
                      cfTag = '<span class="pbi-cf-tag low">MIN</span>';
                    } else {
                      fillCol = activeColors[0] || '#118DFF';
                    }
                  }
                  const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
                  return `<div class="pbi-bar-row ${isAct ? 'active' : ''} ${isDim ? 'dimmed' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${escHtml(b.label)}" data-pbi-tip="${escHtml(tip)}">
                    <div class="pbi-bar-lbl">${escHtml(b.label)}${cfTag}</div>
                    <div class="pbi-bar-track"><div class="pbi-bar-fill" style="width:${pct.toFixed(1)}%;background:${fillCol};"></div></div>
                    <div class="pbi-bar-val">${escHtml(fmtNum(b.value))}</div>
                  </div>`;
                })
                .join('')}</div>`
            : `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc.</div>`;
        return { bodyHtml: html, badge: `BAR TOP ${top.length}` };
      }

      if (vis.type === 'column') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode).slice(0, vis.topN);
        return {
          bodyHtml: buildColumnSvg(
            buckets,
            vis.dimCol,
            state.crossFilter,
            activeColors,
            state.showDataLabels,
            state.showGridlines,
            state.conditionalFmt
          ),
          badge: `COL TOP ${buckets.length}`,
        };
      }

      if (vis.type === 'area') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode).slice(0, vis.topN);
        return {
          bodyHtml: buildAreaChartSvg(
            buckets,
            vis.dimCol,
            state.crossFilter,
            activeColors,
            state.showDataLabels,
            state.showGridlines,
            vis.id
          ),
          badge: `AREA (${buckets.length})`,
        };
      }

      if (vis.type === 'treemap') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode).slice(0, Math.max(vis.topN, 12));
        return {
          bodyHtml: buildTreemapSvg(buckets, vis.dimCol, state.crossFilter, activeColors),
          badge: 'TREEMAP',
        };
      }

      if (vis.type === 'waterfall') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode);
        return {
          bodyHtml: buildWaterfallSvg(buckets, vis.dimCol, state.crossFilter, activeColors, state.showDataLabels, state.showGridlines),
          badge: 'WATERFALL',
        };
      }

      if (vis.type === 'gauge') {
        const vals: number[] = [];
        const raws: string[] = [];
        const allVals: number[] = [];
        const allRaws: string[] = [];
        for (const r of filteredRows) {
          const n = vis.metricCol >= 0 ? parseNumberCell(r[vis.metricCol]) : 1;
          if (n !== null) {
            vals.push(n);
            raws.push(String(r[vis.metricCol >= 0 ? vis.metricCol : 0] ?? ''));
          }
        }
        for (const r of allRows) {
          const n = vis.metricCol >= 0 ? parseNumberCell(r[vis.metricCol]) : 1;
          if (n !== null) {
            allVals.push(n);
            allRaws.push(String(r[vis.metricCol >= 0 ? vis.metricCol : 0] ?? ''));
          }
        }
        const curVal = computeAggregation(vals, raws, vis.agg);
        const fullVal = computeAggregation(allVals, allRaws, vis.agg);
        const target =
          vis.gaugeTarget && vis.gaugeTarget > 0
            ? vis.gaugeTarget
            : activeFilterPills.length > 0 && fullVal > curVal
            ? fullVal
            : Math.max(curVal * 1.15, 1);
        return {
          bodyHtml: buildGaugeSvg(curVal, target, `${AGG_LABELS[vis.agg]} ${mLabel}`, activeColors),
          badge: 'GAUGE KPI',
        };
      }

      if (vis.type === 'pareto') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
        const res = buildParetoSvg(buckets, vis.topN, vis.dimCol, state.crossFilter, activeColors, state.showGridlines);
        const meta = `<div class="pbi-trend-meta">
          <span><i style="background:${activeColors[0]};"></i>Nhóm cốt lõi (&lt;=80%): <b>${res.vitalFewCount}</b>/${buckets.length}</span>
          <span><i style="background:#d9a404;"></i>Top 2 chiếm: <b>${res.top2Pct.toFixed(1)}%</b></span>
        </div>`;
        return { bodyHtml: `${meta}${res.svg}`, badge: 'PARETO 80/20' };
      }

      if (vis.type === 'donut') {
        const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg);
        const sumPos = buckets.reduce((s, b) => s + Math.max(0, b.value), 0);
        const activeVal = state.crossFilter?.col === vis.dimCol ? state.crossFilter.val : null;
        const html = `
          <div class="pbi-donut-layout">
            ${buildDonutSvg(buckets, vis.dimCol, activeVal, sumPos, activeColors)}
            <div class="pbi-donut-leg">
              ${buckets
                .slice(0, 7)
                .map((b, idx) => {
                  const share = sumPos > 0 ? ((Math.max(0, b.value) / sumPos) * 100).toFixed(1) : '0.0';
                  const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                  const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
                  return `<div class="pbi-leg-item ${isAct ? 'active' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${escHtml(b.label)}" data-pbi-tip="${escHtml(tip)}">
                    <span class="pbi-leg-dot" style="background:${activeColors[idx % activeColors.length]}"></span>
                    <span class="pbi-leg-name">${escHtml(b.label)}</span>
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
            ? `<span style="color:${ti.growthPct >= 0 ? 'var(--pbi-green)' : 'var(--pbi-red)'};font-weight:700;">${escHtml(ti.growthLabel)}: ${ti.growthPct >= 0 ? '+' : ''}${ti.growthPct.toFixed(1)}%</span>`
            : '';
        const r2Txt = ti.r2 !== null ? `<span>R2: <b>${ti.r2.toFixed(2)}</b></span>` : '';
        const fcBadge =
          ti.forecastPoints.length > 0 ? `<span style="color:var(--pbi-green);">Dự báo +${ti.forecastPoints.length} kỳ (95% CI)</span>` : '';
        const legendBar = `<div class="pbi-trend-meta">
          <span><i style="background:${activeColors[0]};"></i>Thực tế (${ti.points.length})</span>
          <span><i style="background:#d9a404;"></i>SMA-3</span>
          ${fcBadge ? `<span><i style="background:var(--pbi-green);"></i>${fcBadge}</span>` : ''}
          ${gTxt} ${r2Txt}
        </div>`;
        return {
          bodyHtml: `${legendBar}${buildTrendForecastSvg(ti.points, ti.forecastPoints, activeColors, state.showGridlines)}`,
          badge: fcSteps > 0 ? `TREND +${fcSteps}` : 'TREND',
        };
      }

      if (vis.type === 'scatter') {
        const pts: Array<{ x: number; y: number; label: string }> = [];
        for (const r of filteredRows) {
          const xv = parseNumberCell(r[vis.xCol]);
          const yv = parseNumberCell(r[vis.metricCol]);
          if (xv === null || yv === null) continue;
          pts.push({ x: xv, y: yv, label: String(r[vis.dimCol] ?? 'Điểm') });
        }
        const xLbl = cols[vis.xCol] || 'X';
        const res = buildScatterSvg(pts, xLbl, mLabel, activeColors, state.showGridlines);
        const rBadge =
          res.rVal !== null
            ? `<div class="pbi-trend-meta"><span>Trục X: <b>${escHtml(xLbl)}</b></span><span>Trục Y: <b>${escHtml(mLabel)}</b></span><span>Pearson r = <b style="color:${Math.abs(res.rVal) >= 0.5 ? 'var(--pbi-green)' : 'var(--pbi-amber)'};">${res.rVal.toFixed(2)}</b></span></div>`
            : '';
        return { bodyHtml: `${rBadge}${res.svg}`, badge: 'SCATTER XY' };
      }

      if (vis.type === 'kpi') {
        const vals: number[] = [];
        const raws: string[] = [];
        for (const r of filteredRows) {
          const n = vis.metricCol >= 0 ? parseNumberCell(r[vis.metricCol]) : 1;
          if (n !== null) {
            vals.push(n);
            raws.push(String(r[vis.metricCol >= 0 ? vis.metricCol : 0] ?? ''));
          }
        }
        const v = computeAggregation(vals, raws, vis.agg);
        const mean = vals.length > 0 ? vals.reduce((s, x) => s + x, 0) / vals.length : 0;
        const max = vals.length > 0 ? Math.max(...vals) : 0;
        const min = vals.length > 0 ? Math.min(...vals) : 0;
        const fillPct = max > min ? Math.max(8, Math.min(100, ((mean - min) / (max - min)) * 100)) : 65;
        return {
          badge: fmtNum(v),
          bodyHtml: `
            <div style="display:flex;flex-direction:column;justify-content:center;padding:12px 6px 4px;gap:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="font-size:32px;font-weight:900;color:var(--pbi-accent);line-height:1.1;font-variant-numeric:tabular-nums;">${escHtml(fmtNum(v))}</div>
                ${buildSparklineSvg(vals.slice(-18), activeColors[0] || '#118DFF')}
              </div>
              <div class="pbi-kpi-bar" style="height:6px;"><div style="width:${fillPct.toFixed(1)}%;"></div></div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding-top:6px;border-top:1px solid var(--pbi-border-soft);font-size:11px;color:var(--pbi-text-2);">
                <div><div style="font-size:9.5px;color:var(--pbi-muted);text-transform:uppercase;">Min</div><b>${escHtml(fmtNum(min))}</b></div>
                <div><div style="font-size:9.5px;color:var(--pbi-muted);text-transform:uppercase;">Avg</div><b>${escHtml(fmtNum(mean))}</b></div>
                <div><div style="font-size:9.5px;color:var(--pbi-muted);text-transform:uppercase;">Max</div><b>${escHtml(fmtNum(max))}</b></div>
              </div>
            </div>`,
        };
      }

      // Default: Matrix Leaderboard
      const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, sortMode).slice(0, Math.max(vis.topN, 12));
      const totalV = buckets.reduce((s, b) => s + Math.max(0, b.value), 0) || 1;
      const matMax = buckets.length > 0 ? Math.max(...buckets.map((b) => b.value)) : 0;
      const matMin = buckets.length > 0 ? Math.min(...buckets.map((b) => b.value)) : 0;
      return {
        badge: `MATRIX (${buckets.length})`,
        bodyHtml: `
          <div class="pbi-matrix-wrap">
            <table class="pbi-matrix">
              <thead>
                <tr><th>#</th><th>${escHtml(dLabel)}</th><th>${escHtml(AGG_LABELS[vis.agg])} (${escHtml(mLabel)})</th><th>Tỷ trọng</th><th>Dòng</th></tr>
              </thead>
              <tbody>
                ${buckets
                  .map((b, idx) => {
                    const sh = ((Math.max(0, b.value) / totalV) * 100).toFixed(1);
                    const isAct = state.crossFilter?.col === vis.dimCol && state.crossFilter?.val === b.label;
                    const cfTag =
                      state.conditionalFmt && buckets.length > 1
                        ? b.value === matMax
                          ? '<span class="pbi-cf-tag top">TOP</span>'
                          : b.value === matMin
                          ? '<span class="pbi-cf-tag low">MIN</span>'
                          : ''
                        : '';
                    return `<tr class="${isAct ? 'active' : ''}" data-pbi-cf-col="${vis.dimCol}" data-pbi-cf-val="${escHtml(b.label)}" style="cursor:pointer;">
                      <td>${idx + 1}</td><td><b>${escHtml(b.label)}</b>${cfTag}</td><td>${escHtml(fmtNum(b.value))}</td><td>${sh}%</td><td>${b.count}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>`,
      };
    };

    const renderVisualCardHtml = (vis: VisualCardConfig, forceFull = false): string => {
      const { bodyHtml, badge } = renderVisualBody(vis);
      const isSel = state.editingKpiKey === null && vis.id === state.selectedVisualId;
      const isTbl = state.tableModeVisualIds.has(vis.id);
      const isMenuOpen = state.openMenuVisualId === vis.id;
      const span = forceFull ? 12 : normalizeColSpan(vis.colSpan ?? vis.span);
      const sortMode: VisualSortMode = vis.sortMode || 'desc';
      const mLabel = vis.metricCol >= 0 ? cols[vis.metricCol] : 'Bản ghi';
      const dLabel = cols[vis.dimCol] || 'Nhóm';
      const subText =
        vis.type === 'scatter'
          ? `${cols[vis.xCol] || 'X'} vs ${mLabel}`
          : vis.type === 'kpi' || vis.type === 'gauge'
          ? `${AGG_LABELS[vis.agg]} • ${mLabel}`
          : `${AGG_LABELS[vis.agg]} ${mLabel} theo ${dLabel}`;

      const menuPopoverHtml = isMenuOpen
        ? `
          <div class="pbi-card-menu" data-pbi-card-menu-box="${vis.id}">
            <div class="pbi-card-menu-sec">
              <div class="pbi-card-menu-lbl">Sắp xếp dữ liệu</div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;">
                <button class="pbi-chip-btn ${sortMode === 'desc' ? 'active' : ''}" type="button" data-pbi-menu-sort="${vis.id}" data-val="desc">Giảm ↓</button>
                <button class="pbi-chip-btn ${sortMode === 'asc' ? 'active' : ''}" type="button" data-pbi-menu-sort="${vis.id}" data-val="asc">Tăng ↑</button>
                <button class="pbi-chip-btn ${sortMode === 'alpha' ? 'active' : ''}" type="button" data-pbi-menu-sort="${vis.id}" data-val="alpha">A-Z</button>
              </div>
            </div>
            ${
              !forceFull
                ? `<div class="pbi-card-menu-sec">
                    <div class="pbi-card-menu-lbl">Độ rộng trên lưới (12 cột)</div>
                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                      ${SPAN_CYCLE.map(
                        (sp) =>
                          `<button class="pbi-chip-btn ${span === sp ? 'active' : ''}" type="button" data-pbi-menu-span="${vis.id}" data-val="${sp}">${SPAN_LABELS[sp]}</button>`
                      ).join('')}
                    </div>
                  </div>`
                : ''
            }
            <div class="pbi-card-menu-div"></div>
            <button class="pbi-card-menu-item" type="button" data-pbi-export-vis="${vis.id}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Xuất riêng SVG / CSV</span>
            </button>
            <button class="pbi-card-menu-item" type="button" data-pbi-dup="${vis.id}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span>Nhân bản biểu đồ</span>
            </button>
            ${
              curPage.visuals.length > 1 && !forceFull
                ? `<button class="pbi-card-menu-item danger" type="button" data-pbi-del="${vis.id}">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                    <span>Xóa biểu đồ</span>
                  </button>`
                : ''
            }
          </div>
        `
        : '';

      return `
        <div class="pbi-visual-card span-${span} ${isSel ? 'selected' : ''} ${isMenuOpen ? 'menu-open' : ''}" data-pbi-card="${vis.id}">
          <div class="pbi-card-head" title="Bấm để chọn & chỉnh sửa ở khung Visualizations • Kéo tiêu đề để di chuyển">
            <div style="display:flex;align-items:flex-start;gap:6px;min-width:0;flex:1;">
              <span class="pbi-drag-grip" style="margin-top:3px;" aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor"><circle cx="5" cy="3.5" r="1.3"/><circle cx="11" cy="3.5" r="1.3"/><circle cx="5" cy="8" r="1.3"/><circle cx="11" cy="8" r="1.3"/><circle cx="5" cy="12.5" r="1.3"/><circle cx="11" cy="12.5" r="1.3"/></svg>
              </span>
              <div class="pbi-card-title-wrap">
                <div class="pbi-card-title">${escHtml(vis.title)}</div>
                <div class="pbi-card-sub">${escHtml(subText)}</div>
              </div>
            </div>
            <div class="pbi-card-right">
              <span class="pbi-card-kicker">${escHtml(badge)}</span>
              <div class="pbi-card-tools">
                <button class="pbi-icon-act ${isTbl ? 'active' : ''}" type="button" data-pbi-show-tbl="${vis.id}" title="Xem dạng bảng dữ liệu (Show as a Table)">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                </button>
                <button class="pbi-icon-act ${state.focusVisualId === vis.id ? 'active' : ''}" type="button" data-pbi-focus="${vis.id}" title="${state.focusVisualId === vis.id ? 'Thu nhỏ về báo cáo' : 'Phóng to Focus Mode'}">
                  ${
                    state.focusVisualId === vis.id
                      ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
                      : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
                  }
                </button>
                <button class="pbi-icon-act ${isMenuOpen ? 'active' : ''}" type="button" data-pbi-card-menu="${vis.id}" title="Tùy chọn biểu đồ (Sắp xếp, Độ rộng, Xuất, Nhân bản, Xóa)">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
                </button>
              </div>
            </div>
          </div>
          ${menuPopoverHtml}
          <div style="flex:1;min-height:0;">${bodyHtml}</div>
          ${!forceFull ? `<div class="pbi-resize-handle" data-pbi-resize="${vis.id}" title="Kéo cạnh phải để đổi kích thước cột"></div>` : ''}
        </div>`;
    };

    // ==================== RIBBON BODY PER TAB (STREAMLINED, ZERO DUPLICATION) ====================
    let ribbonBodyHtml = '';
    if (state.ribbonTab === 'home') {
      ribbonBodyHtml = `
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn ${state.activeTemplate === 'executive' ? 'active' : ''}" type="button" data-pbi-tpl="executive">Điều Hành</button>
          <button class="pbi-rib-btn ${state.activeTemplate === 'pareto' ? 'active' : ''}" type="button" data-pbi-tpl="pareto">Pareto 80/20</button>
          <button class="pbi-rib-btn ${state.activeTemplate === 'anomaly' ? 'active' : ''}" type="button" data-pbi-tpl="anomaly">Ngoại Lai</button>
          <button class="pbi-rib-btn ${state.activeTemplate === 'forecast' ? 'active' : ''}" type="button" data-pbi-tpl="forecast">Dự Báo</button>
        </div>
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn primary" type="button" data-pbi-new-type="column">+ Cột</button>
          <button class="pbi-rib-btn" type="button" data-pbi-new-type="treemap">+ Treemap</button>
          <button class="pbi-rib-btn" type="button" data-pbi-new-type="waterfall">+ Thác Nước</button>
          <button class="pbi-rib-btn" type="button" data-pbi-new-type="gauge">+ Gauge</button>
        </div>
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn ${state.showNarrative ? 'active' : ''}" type="button" id="btn-pbi-toggle-narrative">Smart Narrative</button>
          ${activeFilterPills.length > 0 ? `<button class="pbi-rib-btn danger" type="button" id="btn-pbi-reset-all">Xóa Lọc (${activeFilterPills.length})</button>` : ''}
        </div>
      `;
    } else if (state.ribbonTab === 'insert') {
      ribbonBodyHtml = `
        <div class="pbi-rib-group" style="border-right:none;">
          ${VISUAL_TYPES.map(
            (vt) =>
              `<button class="pbi-rib-btn" type="button" data-pbi-new-type="${vt.type}" title="Thêm mới ${escHtml(vt.label)}">${vt.svg}<span>${escHtml(vt.short)}</span></button>`
          ).join('')}
        </div>
      `;
    } else if (state.ribbonTab === 'modeling') {
      ribbonBodyHtml = `
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn" type="button" data-pbi-qm="pct_total">+ % Tổng</button>
          <button class="pbi-rib-btn" type="button" data-pbi-qm="zscore">+ Z-Score</button>
          <button class="pbi-rib-btn" type="button" data-pbi-qm="rank_pct">+ Hạng %</button>
          <button class="pbi-rib-btn" type="button" data-pbi-qm="above_avg">+ Vượt TB</button>
        </div>
        <div class="pbi-rib-group">
          ${(['day', 'week', 'month', 'quarter', 'year'] as TimeGranularity[])
            .map(
              (g) =>
                `<button class="pbi-rib-btn ${state.granularity === g ? 'active' : ''}" type="button" data-pbi-gran="${g}">${
                  g === 'day' ? 'Ngày' : g === 'week' ? 'Tuần' : g === 'month' ? 'Tháng' : g === 'quarter' ? 'Quý' : 'Năm'
                }</button>`
            )
            .join('')}
        </div>
        <div class="pbi-rib-group">
          <label style="font-size:10.5px;color:var(--pbi-muted);font-weight:600;">Dự báo:</label>
          <select id="pbi-rib-forecast-sel" class="pbi-win-select">
            <option value="0" ${state.globalForecastSteps === 0 ? 'selected' : ''}>Tắt</option>
            <option value="3" ${state.globalForecastSteps === 3 ? 'selected' : ''}>+3 kỳ</option>
            <option value="6" ${state.globalForecastSteps === 6 ? 'selected' : ''}>+6 kỳ</option>
            <option value="12" ${state.globalForecastSteps === 12 ? 'selected' : ''}>+12 kỳ</option>
          </select>
        </div>
      `;
    } else {
      ribbonBodyHtml = `
        <div class="pbi-rib-group">
          ${(Object.keys(PBI_PALETTES) as PbiPaletteKey[])
            .map((pk) => {
              const pal = PBI_PALETTES[pk];
              return `<button class="pbi-theme-swatch-btn ${state.paletteKey === pk ? 'active' : ''}" type="button" data-pbi-palette="${pk}">
                <span class="pbi-swatch-dots">${pal.colors.slice(0, 4).map((c) => `<i style="background:${c};"></i>`).join('')}</span>
                <span>${escHtml(pal.label)}</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn ${state.conditionalFmt ? 'active' : ''}" type="button" id="btn-pbi-toggle-cf">Định Dạng Top/Min</button>
        </div>
        <div class="pbi-rib-group">
          <button class="pbi-rib-btn primary" type="button" id="btn-pbi-export-html">Xuất HTML / PDF</button>
          <button class="pbi-rib-btn" type="button" id="btn-pbi-export-clean">Xuất CSV</button>
          <button class="pbi-rib-btn" type="button" id="btn-pbi-save-tpl">Lưu Layout</button>
          <button class="pbi-rib-btn" type="button" id="btn-pbi-load-tpl">Nạp Layout</button>
        </div>
      `;
    }

    // ==================== CENTER STAGE CONTENT PER VIEW RAIL ====================
    let centerStageHtml = '';
    let renderedGridHtmlForExport = '';

    if (state.viewMode === 'report') {
      const focusVis = state.focusVisualId ? curPage.visuals.find((v) => v.id === state.focusVisualId) || null : null;
      const slicerChipsHtml = state.slicerCols
        .map((ci) => {
          const uniq = [...new Set(allRows.map((r) => String(r[ci] ?? '').trim() || '(Trống)'))].sort().slice(0, 60);
          const cur = state.slicers[ci] || '';
          return `
            <div class="pbi-slicer-chip">
              <label>${escHtml(cols[ci] || `Cột ${ci}`)}:</label>
              <select class="pbi-win-select pbi-slicer-sel" data-pbi-slicer="${ci}">
                <option value="">Tất cả (${uniq.length})</option>
                ${uniq.map((u) => `<option value="${escHtml(u)}" ${cur === u ? 'selected' : ''}>${escHtml(u)}</option>`).join('')}
              </select>
              <button class="pbi-icon-act danger" type="button" data-pbi-rm-slicer="${ci}" title="Gỡ Slicer">&times;</button>
            </div>`;
        })
        .join('');

      renderedGridHtmlForExport = curPage.visuals.map((v) => renderVisualCardHtml(v, false)).join('');

      const zoomStyle =
        state.zoomPct === 100
          ? 'transform:none;width:100%;'
          : `transform:scale(${state.zoomPct / 100});width:${(10000 / state.zoomPct).toFixed(2)}%;`;

      centerStageHtml = `
        <div class="pbi-stage-scroll">
          <div class="pbi-report-canvas-inner" style="${zoomStyle}">
            ${
              focusVis
                ? `
                  <div class="pbi-focus-bar">
                    <div style="display:flex;align-items:center;gap:8px;">
                      <button id="btn-pbi-exit-focus" class="pbi-rib-btn primary" type="button">&larr; Quay Lại Báo Cáo</button>
                      <span style="font-weight:700;font-size:12.5px;">Focus Mode: ${escHtml(focusVis.title)}</span>
                    </div>
                    <span style="font-size:11px;color:var(--pbi-muted);">Bấm vào bất kỳ nhóm nào để Cross-Filter toàn tập</span>
                  </div>
                  <div class="pbi-visual-grid">${renderVisualCardHtml(focusVis, true)}</div>
                `
                : `
                  ${
                    state.showNarrative
                      ? `
                        <div class="pbi-narrative-banner">
                          <div>
                            <div class="pbi-narrative-title">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                              <span>SMART NARRATIVE (TÓM TẮT ĐIỀU HÀNH ĐỘNG)</span>
                            </div>
                            <div class="pbi-narrative-text">${narrativeHtml}</div>
                          </div>
                          <button id="btn-pbi-hide-narrative" class="pbi-icon-act" type="button" title="Ẩn Smart Narrative">&times;</button>
                        </div>
                      `
                      : ''
                  }

                  <div class="pbi-slicer-strip" data-pbi-slicer-drop="1" title="Kéo bất kỳ cột nào từ khung Dữ liệu thả vào đây để thêm Slicer">
                    <span style="font-size:10px;font-weight:700;color:var(--pbi-muted);text-transform:uppercase;">Slicers:</span>
                    ${slicerChipsHtml || `<span style="font-size:11px;color:var(--pbi-muted);">Kéo cột vào đây để tạo Slicer</span>`}
                    ${activeFilterPills
                      .map(
                        (p) =>
                          `<span class="pbi-filter-pill"><span>${escHtml(p.label)}</span><button class="pbi-pill-rm" type="button" data-pbi-rm-pill="${escHtml(p.rmKind)}" data-pbi-rm-key="${escHtml(p.rmKey || '')}" title="Gỡ bộ lọc này">&times;</button></span>`
                      )
                      .join('')}
                    ${
                      activeFilterPills.length > 0
                        ? `<button id="btn-pbi-reset-inline" class="pbi-rib-btn danger" type="button" style="margin-left:auto;padding:2px 7px;">Xóa Lọc</button>`
                        : ''
                    }
                  </div>

                  <div class="pbi-kpi-grid">${kpiStripHtml}</div>

                  <div class="pbi-visual-grid">${renderedGridHtmlForExport}</div>
                `
            }
          </div>
        </div>
      `;
    } else if (state.viewMode === 'data') {
      // POWER BI TABLE / DATA VIEW
      const q = state.dataViewSearch.trim().toLowerCase();
      let viewRows = q
        ? filteredRows.filter((r) => r.some((cell) => String(cell ?? '').toLowerCase().includes(q)))
        : filteredRows.slice();
      if (state.dataViewSortCol >= 0) {
        const sc = state.dataViewSortCol;
        const mult = state.dataViewSortAsc ? 1 : -1;
        viewRows = viewRows.slice().sort((a, b) => {
          const an = parseNumberCell(a[sc]);
          const bn = parseNumberCell(b[sc]);
          if (an !== null && bn !== null) return (an - bn) * mult;
          return String(a[sc] ?? '').localeCompare(String(b[sc] ?? '')) * mult;
        });
      }
      centerStageHtml = `
        <div class="pbi-stage-scroll" style="display:flex;flex-direction:column;gap:10px;">
          <div class="pbi-pq-box" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-weight:700;font-size:12.5px;">Table View: ${escHtml(analysis.file_name)}</span>
              <span class="pbi-card-badge">${fmtNum(viewRows.length)} dòng x ${cols.length} cột</span>
              ${state.pqSteps.length > 0 ? `<span class="pbi-card-badge" style="background:rgba(242,200,17,0.25);">Đã áp dụng ${state.pqSteps.length} bước Power Query</span>` : ''}
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <input id="pbi-dv-search" class="pbi-win-input" type="text" value="${escHtml(state.dataViewSearch)}" placeholder="Tìm nhanh trong bảng..." style="width:210px;" />
              <button id="btn-pbi-dv-csv" class="pbi-rib-btn primary" type="button">Xuất CSV</button>
            </div>
          </div>
          <div class="pbi-matrix-wrap" style="max-height:none;flex:1;background:var(--pbi-surface);">
            <table class="pbi-matrix">
              <thead>
                <tr>
                  <th style="width:42px;">#</th>
                  ${schema
                    .map((c) => {
                      const arrow = state.dataViewSortCol === c.index ? (state.dataViewSortAsc ? ' ^' : ' v') : '';
                      const ico = c.isCalculated ? 'fx' : c.kind === 'number' ? 'Σ' : c.kind === 'date' ? 'D' : 'Abc';
                      return `<th data-pbi-dv-sort="${c.index}" style="cursor:pointer;" title="Bấm để sắp xếp cột ${escHtml(c.name)}">
                        <span class="pbi-field-ico ${c.isCalculated ? 'fx' : c.kind === 'number' ? 'num' : c.kind === 'date' ? 'date' : 'cat'}" style="margin-right:4px;">${ico}</span>${escHtml(c.name)}${arrow}
                      </th>`;
                    })
                    .join('')}
                </tr>
              </thead>
              <tbody>
                ${viewRows
                  .slice(0, 150)
                  .map(
                    (r, idx) =>
                      `<tr><td style="color:var(--pbi-muted);">${idx + 1}</td>${cols
                        .map((_, ci) => `<td>${escHtml(r[ci] ?? '')}</td>`)
                        .join('')}</tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          ${viewRows.length > 150 ? `<div style="font-size:10.5px;color:var(--pbi-muted);text-align:right;">Đang hiển thị 150 / ${fmtNum(viewRows.length)} dòng đầu tiên (dùng ô tìm kiếm để lọc sâu hơn).</div>` : ''}
        </div>
      `;
    } else if (state.viewMode === 'model') {
      // POWER BI MODEL / SCHEMA & CORRELATION VIEW
      const pearson = computePearsonMatrix(filteredRows, numericCols, parseNumberCell);
      centerStageHtml = `
        <div class="pbi-stage-scroll">
          <div class="pbi-model-grid">
            <div class="pbi-erd-card">
              <div class="pbi-erd-head">
                <span>${escHtml(analysis.file_name)}</span>
                <span class="pbi-card-badge">${fmtNum(allRows.length)} dòng</span>
              </div>
              <div>
                ${schema
                  .map((c) => {
                    let nonEmpty = 0;
                    for (const r of allRows) {
                      if (String(r[c.index] ?? '').trim() !== '') nonEmpty += 1;
                    }
                    const fillPct = allRows.length > 0 ? Math.round((nonEmpty / allRows.length) * 100) : 100;
                    const ico = c.isCalculated ? 'fx' : c.kind === 'number' ? 'Σ' : c.kind === 'date' ? 'D' : 'Abc';
                    const cls = c.isCalculated ? 'fx' : c.kind === 'number' ? 'num' : c.kind === 'date' ? 'date' : 'cat';
                    return `<div class="pbi-erd-col-row">
                      <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                        <span class="pbi-field-ico ${cls}">${ico}</span>
                        <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(c.name)}</span>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;font-size:10px;color:var(--pbi-muted);">
                        <span>${c.uniqueCount} duy nhất</span>
                        <span style="color:${fillPct >= 95 ? 'var(--pbi-green)' : 'var(--pbi-amber)'};font-weight:700;">${fillPct}%</span>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:12px;">
              <div class="pbi-pq-box">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <span style="font-weight:700;font-size:12px;">MA TRẬN TƯƠNG QUAN PEARSON (BẤM Ô ĐỂ VẼ SCATTER XY)</span>
                  <span class="pbi-card-badge">${pearson.cols.length} cột số</span>
                </div>
                ${
                  pearson.cols.length >= 2
                    ? `<div style="overflow-x:auto;">
                        <table class="pbi-corr-matrix-tbl">
                          <thead>
                            <tr><th>Cột</th>${pearson.cols.map((c) => `<th>${escHtml(c.name.slice(0, 12))}</th>`).join('')}</tr>
                          </thead>
                          <tbody>
                            ${pearson.cols
                              .map(
                                (rowCol, i) => `<tr>
                                  <th style="text-align:left;">${escHtml(rowCol.name.slice(0, 14))}</th>
                                  ${pearson.matrix[i]
                                    .map((rVal, j) => {
                                      const abs = Math.abs(rVal);
                                      const bg =
                                        i === j
                                          ? 'var(--pbi-surface-3)'
                                          : rVal >= 0
                                          ? `rgba(16, 124, 16, ${(abs * 0.45).toFixed(2)})`
                                          : `rgba(209, 52, 56, ${(abs * 0.45).toFixed(2)})`;
                                      const clickAttrs =
                                        i !== j
                                          ? `class="pbi-corr-click" data-pbi-corr-x="${pearson.cols[j].index}" data-pbi-corr-y="${rowCol.index}"`
                                          : '';
                                      return `<td ${clickAttrs} style="background:${bg};font-weight:${abs >= 0.5 && i !== j ? 800 : 500};" title="${escHtml(rowCol.name)} vs ${escHtml(pearson.cols[j].name)}: r = ${rVal.toFixed(3)}${i !== j ? ' — Bấm để tạo biểu đồ Scatter XY' : ''}">${rVal.toFixed(2)}</td>`;
                                    })
                                    .join('')}
                                </tr>`
                              )
                              .join('')}
                          </tbody>
                        </table>
                      </div>`
                    : `<div class="pbi-empty">Cần ít nhất 2 cột số để dựng ma trận tương quan.</div>`
                }
              </div>

              <div class="pbi-pq-box">
                <div style="font-weight:700;font-size:12px;margin-bottom:6px;">HỒ SƠ THỐNG KÊ NHANH CÁC CỘT SỐ</div>
                <div class="pbi-matrix-wrap">
                  <table class="pbi-matrix">
                    <thead><tr><th>Cột</th><th>Tổng</th><th>Trung bình</th><th>Trung vị</th><th>Min</th><th>Max</th><th>P90</th></tr></thead>
                    <tbody>
                      ${numericCols
                        .map((nc) => {
                          const st = colStatsMap.get(nc.name);
                          if (!st) return '';
                          return `<tr>
                            <td><b>${escHtml(nc.name)}</b></td>
                            <td>${escHtml(fmtNum(st.sum))}</td>
                            <td>${escHtml(fmtNum(st.avg))}</td>
                            <td>${escHtml(fmtNum(st.median))}</td>
                            <td>${escHtml(fmtNum(st.min))}</td>
                            <td>${escHtml(fmtNum(st.max))}</td>
                            <td>${escHtml(fmtNum(st.p90))}</td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      // POWER QUERY & DAX EDITOR SUB-VIEW
      const a = numericCols[0]?.name || 'A';
      const b = numericCols[1]?.name || a;
      const daxFns = [
        { label: 'DIVIDE(a,b)', tpl: `DIVIDE([${a}], [${b}], 0)` },
        { label: 'PCT_OF_TOTAL', tpl: `ROUND(PCT_OF_TOTAL([${a}]), 2)` },
        { label: 'ZSCORE', tpl: `ROUND(ZSCORE([${a}]), 2)` },
        { label: 'RANK_PCT', tpl: `ROUND(RANK_PCT([${a}]), 1)` },
        { label: 'IF(>TB)', tpl: `IF([${a}] > COL_AVG([${a}]), 1, 0)` },
        { label: 'ROUND(,2)', tpl: `ROUND([${a}], 2)` },
      ];

      centerStageHtml = `
        <div class="pbi-stage-scroll">
          <div class="pbi-pq-layout">
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div class="pbi-pq-box">
                <div style="font-weight:700;font-size:11.5px;">1. LÀM SẠCH &amp; CHUẨN HÓA DỮ LIỆU (POWER QUERY)</div>
                <div class="pbi-pq-row">
                  <button id="btn-pq-dedup" class="pbi-rib-btn accent-outline" type="button">+ Xóa Dòng Trùng</button>
                  <button id="btn-pq-trim" class="pbi-rib-btn accent-outline" type="button">+ Chuẩn Hóa Khoảng Trắng</button>
                  <select id="pq-fill-col" class="pbi-win-select">
                    <option value="__ALL__">Tất cả cột</option>
                    ${cols.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
                  </select>
                  <select id="pq-fill-strategy" class="pbi-win-select">
                    <option value="mean">Điền Trung Bình</option>
                    <option value="median">Điền Trung Vị</option>
                    <option value="zero">Điền 0</option>
                    <option value="na">Điền N/A</option>
                    <option value="drop_row">Xóa Dòng Thiếu</option>
                  </select>
                  <button id="btn-pq-fill" class="pbi-rib-btn primary" type="button">+ Xử Lý Ô Trống</button>
                </div>
              </div>

              <div class="pbi-pq-box">
                <div style="font-weight:700;font-size:11.5px;">2. LỌC DÒNG THEO ĐIỀU KIỆN</div>
                <div class="pbi-pq-row">
                  <select id="pq-flt-col" class="pbi-win-select">
                    ${cols.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('')}
                  </select>
                  <select id="pq-flt-op" class="pbi-win-select">
                    <option value="contains">Chứa (contains)</option>
                    <option value="eq">Bằng (=)</option>
                    <option value="neq">Khác (!=)</option>
                    <option value="gt">&gt;</option>
                    <option value="gte">&gt;=</option>
                    <option value="lt">&lt;</option>
                    <option value="lte">&lt;=</option>
                    <option value="not_empty">Không rỗng</option>
                  </select>
                  <input id="pq-flt-val" class="pbi-win-input" type="text" placeholder="Giá trị lọc..." style="flex:1;min-width:100px;" />
                  <button id="btn-pq-filter" class="pbi-rib-btn primary" type="button">+ Thêm Bước Lọc</button>
                </div>
              </div>

              <div class="pbi-pq-box">
                <div style="font-weight:700;font-size:11.5px;">3. TẠO CỘT TÍNH TOÁN (DAX-LITE FORMULA ENGINE)</div>
                <div class="pbi-pq-row">
                  <input id="pq-calc-name" class="pbi-win-input" type="text" placeholder="Tên cột mới (vd: Bien_Loi_Nhuan)" style="width:170px;" />
                  <input id="pq-calc-formula" class="pbi-win-input" type="text" placeholder="vd: [${a}] - [${b}] hoặc ROUND(PCT_OF_TOTAL([${a}]), 2)" style="flex:1;min-width:180px;" />
                  <button id="btn-pq-calc" class="pbi-rib-btn primary" type="button">+ Tạo Cột DAX</button>
                </div>
                <div class="pbi-pq-row">
                  <span style="font-size:10px;color:var(--pbi-muted);font-weight:700;">Cột:</span>
                  ${numericCols.slice(0, 7).map((nc) => `<button class="pbi-chip-btn" type="button" data-pq-insert="[${escHtml(nc.name)}]">[${escHtml(nc.name)}]</button>`).join('')}
                </div>
                <div class="pbi-pq-row">
                  <span style="font-size:10px;color:var(--pbi-muted);font-weight:700;">Hàm DAX:</span>
                  ${daxFns.map((fn) => `<button class="pbi-chip-btn" type="button" data-pq-insert="${escHtml(fn.tpl)}">${escHtml(fn.label)}</button>`).join('')}
                </div>
              </div>

              <div class="pbi-pq-box">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <span style="font-weight:700;font-size:11.5px;">XEM TRƯỚC SAU BIẾN ĐỔI (${fmtNum(allRows.length)} dòng x ${cols.length} cột)</span>
                  <span class="pbi-card-badge">PREVIEW 20</span>
                </div>
                <div class="pbi-matrix-wrap">
                  <table class="pbi-matrix">
                    <thead><tr>${cols.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr></thead>
                    <tbody>
                      ${allRows.slice(0, 20).map((r) => `<tr>${cols.map((_, ci) => `<td>${escHtml(r[ci] ?? '')}</td>`).join('')}</tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div class="pbi-pq-box" style="display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--pbi-border-soft);padding-bottom:6px;">
                <span style="font-weight:700;font-size:11.5px;">APPLIED STEPS (${state.pqSteps.length})</span>
                ${state.pqSteps.length > 0 ? `<button id="btn-pq-clear-all" class="pbi-rib-btn danger" type="button" style="padding:2px 6px;">Đặt lại gốc</button>` : ''}
              </div>
              ${
                state.pqSteps.length > 0
                  ? state.pqSteps
                      .map((st, idx) => {
                        const stat = transformed.stepStats[idx];
                        return `<div style="padding:6px 8px;border:1px solid var(--pbi-border-soft);border-radius:5px;background:var(--pbi-surface-2);opacity:${st.enabled ? 1 : 0.5};">
                          <label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;cursor:pointer;">
                            <input type="checkbox" data-pq-toggle="${st.id}" ${st.enabled ? 'checked' : ''} />
                            <span>${idx + 1}. ${escHtml(stepDescribe(st))}</span>
                          </label>
                          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:10px;color:var(--pbi-muted);">
                            <span>${escHtml(stat?.note || '')} (${stat?.rowsAfter ?? allRows.length} dòng)</span>
                            <button class="pbi-icon-act danger" type="button" data-pq-del="${st.id}" title="Xóa bước">&times;</button>
                          </div>
                        </div>`;
                      })
                      .join('')
                  : `<div class="pbi-empty">Chưa có bước biến đổi nào. Dùng công cụ bên trái để làm sạch hoặc thêm cột DAX.</div>`
              }
            </div>
          </div>
        </div>
      `;
    }

    // ==================== RIGHT 3 COLLAPSIBLE DOCKED PANES (REPORT VIEW) ====================
    const multiCol = state.quickFilter.multiDimCol >= 0 ? state.quickFilter.multiDimCol : dim1;
    const multiUnique = [...new Set(allRows.map((r) => String(r[multiCol] ?? '').trim() || '(Trống)'))].sort().slice(0, 24);

    const rightDockHtml =
      state.viewMode === 'report'
        ? `
      <aside class="pbi-right-dock">
        <!-- PANE 1: FILTERS -->
        <div class="pbi-dock-pane ${state.paneFiltersOpen ? '' : 'collapsed'}" data-pbi-pane-wrap="filters">
          ${
            state.paneFiltersOpen
              ? `
                <div class="pbi-pane-head">
                  <span>Bộ Lọc${activeFilterPills.length > 0 ? ` (${activeFilterPills.length})` : ''}</span>
                  <button class="pbi-icon-act" type="button" data-pbi-toggle-pane="filters" title="Thu gọn khung Bộ lọc">&raquo;</button>
                </div>
                <div class="pbi-pane-body">
                  <div>
                    <div class="pbi-well-lbl" style="margin-bottom:4px;">Lọc Nhanh Thống Kê</div>
                    <div style="display:flex;flex-wrap:wrap;gap:4px;">
                      ${QF_PRESET_BTNS.map(
                        (p) =>
                          `<button class="pbi-chip-btn ${state.quickFilter.preset === p.key ? 'active' : ''}" type="button" data-pbi-qf-preset="${p.key}" title="${escHtml(p.title)}">${escHtml(p.label)}</button>`
                      ).join('')}
                    </div>
                  </div>

                  <div class="pbi-well-box">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <span class="pbi-well-lbl">Chọn Nhiều Nhóm</span>
                      <button id="btn-pbi-qf-exclude" class="pbi-chip-btn ${state.quickFilter.multiExclude ? 'active' : ''}" type="button">${state.quickFilter.multiExclude ? 'Loại trừ' : 'Bao gồm'}</button>
                    </div>
                    <select id="pbi-qf-multi-col" class="pbi-win-select">
                      ${catCols.map((c) => `<option value="${c.index}" ${multiCol === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                    </select>
                    <div style="display:flex;flex-wrap:wrap;gap:3px;max-height:110px;overflow-y:auto;">
                      ${multiUnique
                        .map((val) => {
                          const isSel = state.quickFilter.multiValues.includes(val);
                          return `<button class="pbi-chip-btn ${isSel ? 'active' : ''}" type="button" data-pbi-qf-chip="${escHtml(val)}">${escHtml(val.slice(0, 18))}</button>`;
                        })
                        .join('')}
                    </div>
                  </div>

                  <div class="pbi-well-box">
                    <span class="pbi-well-lbl">Khoảng Số (Range)</span>
                    <select id="pbi-qf-range-col" class="pbi-win-select">
                      ${numericCols.map((c) => `<option value="${c.index}" ${state.quickFilter.rangeCol === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                    </select>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                      <input id="pbi-qf-min" class="pbi-win-input" type="text" placeholder="Min" value="${escHtml(state.quickFilter.rangeMin)}" />
                      <input id="pbi-qf-max" class="pbi-win-input" type="text" placeholder="Max" value="${escHtml(state.quickFilter.rangeMax)}" />
                    </div>
                    <button id="btn-pbi-qf-range" class="pbi-rib-btn primary" type="button" style="justify-content:center;">Áp Dụng Khoảng</button>
                  </div>

                  ${
                    dateCols.length > 0
                      ? `<div class="pbi-well-box">
                          <span class="pbi-well-lbl">Khoảng Ngày</span>
                          <select id="pbi-date-col-sel" class="pbi-win-select">
                            ${dateCols.map((dc) => `<option value="${dc.index}" ${state.dateCol === dc.index ? 'selected' : ''}>${escHtml(dc.name)}</option>`).join('')}
                          </select>
                          <input id="pbi-date-from" class="pbi-win-input" type="date" value="${escHtml(state.dateFrom)}" />
                          <input id="pbi-date-to" class="pbi-win-input" type="date" value="${escHtml(state.dateTo)}" />
                        </div>`
                      : ''
                  }

                  <div class="pbi-well-box">
                    <span class="pbi-well-lbl">Công Thức Lọc (fx)</span>
                    <input id="pbi-qf-fx" class="pbi-win-input" type="text" placeholder="vd: [${numericCols[0]?.name || 'A'}] > 100" value="${escHtml(state.quickFilter.fxExpr)}" />
                    ${qfResult.fxError ? `<div style="font-size:10px;color:var(--pbi-red);">${escHtml(qfResult.fxError)}</div>` : ''}
                    <button id="btn-pbi-qf-fx" class="pbi-rib-btn accent-outline" type="button" style="justify-content:center;">Chạy Biểu Thức fx</button>
                  </div>
                </div>
              `
              : `<div class="pbi-pane-collapsed-label" data-pbi-toggle-pane="filters" title="Mở khung Bộ lọc"><span>Bộ Lọc${activeFilterPills.length > 0 ? ` (${activeFilterPills.length})` : ''}</span></div>`
          }
        </div>

        <!-- PANE 2: VISUALIZATIONS (UNIFIED BUILD + FORMAT FOR BOTH CHARTS & KPI CARDS) -->
        <div class="pbi-dock-pane ${state.paneVisualsOpen ? '' : 'collapsed'}" data-pbi-pane-wrap="visuals">
          ${
            state.paneVisualsOpen
              ? (() => {
                  const selKpiKey = state.editingKpiKey;
                  const selKpiDef = selKpiKey ? KPI_DEFAULT_META[selKpiKey] : null;
                  const selKpiOv = selKpiKey ? state.kpiOverrides[selKpiKey] : undefined;
                  const paneTitle = selKpiKey ? 'Visualizations • Thẻ KPI' : 'Visualizations';
                  const buildTabLbl = selKpiKey ? 'Dựng KPI' : 'Dựng Visual';
                  return `
                <div class="pbi-pane-head">
                  <span>${paneTitle}</span>
                  <button class="pbi-icon-act" type="button" data-pbi-toggle-pane="visuals" title="Thu gọn khung Visualizations">&raquo;</button>
                </div>
                <div class="pbi-pane-subtabs">
                  <button class="pbi-pane-subtab ${state.visPaneSubTab === 'build' ? 'active' : ''}" type="button" data-pbi-vsub="build">${buildTabLbl}</button>
                  <button class="pbi-pane-subtab ${state.visPaneSubTab === 'format' ? 'active' : ''}" type="button" data-pbi-vsub="format">Định Dạng</button>
                </div>
                <div class="pbi-pane-body">
                  ${
                    selKpiKey && selKpiDef
                      ? state.visPaneSubTab === 'build'
                        ? `
                          <div style="font-size:10.5px;color:var(--pbi-muted);padding:4px 6px;border-radius:4px;background:var(--pbi-surface-2);border:1px solid var(--pbi-border-soft);">
                            Đang chỉnh sửa <b>Thẻ KPI</b> — kéo cột từ khung Data hoặc chọn bên dưới.
                          </div>

                          <div class="pbi-well-box" data-pbi-drop-well="kpi-metric">
                            <span class="pbi-well-lbl">Giá Trị (Values)</span>
                            <select class="pbi-win-select" data-kpi-ed-col="${selKpiKey}">
                              <option value="-1" ${(selKpiOv?.metricCol ?? selKpiDef.col) === -1 ? 'selected' : ''}>[Đếm số bản ghi]</option>
                              ${schema.map((c) => `<option value="${c.index}" ${(selKpiOv?.metricCol ?? selKpiDef.col) === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                            </select>
                          </div>

                          <div class="pbi-well-box">
                            <span class="pbi-well-lbl">Phép Tính (Aggregation)</span>
                            <select class="pbi-win-select" data-kpi-ed-agg="${selKpiKey}">
                              ${ALL_AGG_MODES.map((m) => `<option value="${m}" ${(selKpiOv?.agg ?? selKpiDef.agg) === m ? 'selected' : ''}>${escHtml(AGG_LABELS[m])}</option>`).join('')}
                            </select>
                          </div>

                          <div class="pbi-well-box">
                            <span class="pbi-well-lbl">Mục Tiêu (Target)</span>
                            <input class="pbi-win-input" type="number" step="any" placeholder="Tùy chọn (vd: 100000)" data-kpi-ed-target="${selKpiKey}" value="${selKpiOv?.target ?? ''}" />
                          </div>

                          ${
                            selKpiOv
                              ? `<button class="pbi-rib-btn danger" type="button" data-kpi-ed-reset="${selKpiKey}" style="justify-content:center;">Đặt lại KPI mặc định</button>`
                              : ''
                          }
                        `
                        : `
                          <div class="pbi-well-box">
                            <span class="pbi-well-lbl">Tiêu Đề Thẻ KPI</span>
                            <input class="pbi-win-input" type="text" data-kpi-ed-title="${selKpiKey}" value="${escHtml(selKpiOv?.title ?? selKpiDef.title)}" />
                          </div>

                          <div class="pbi-well-box">
                            <span class="pbi-well-lbl">Màu Viền Nhấn (Accent)</span>
                            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                              ${(['gold', 'blue', 'green', 'amber'] as KpiAccentKey[])
                                .map((ak) => {
                                  const isAct = (selKpiOv?.accent ?? selKpiDef.accent) === ak;
                                  const lbl = ak === 'gold' ? 'Vàng' : ak === 'blue' ? 'Xanh' : ak === 'green' ? 'Lục' : 'Cam';
                                  return `<button class="pbi-chip-btn ${isAct ? 'active' : ''}" type="button" data-kpi-ed-accent="${selKpiKey}" data-val="${ak}">${lbl}</button>`;
                                })
                                .join('')}
                            </div>
                          </div>

                          <div class="pbi-well-box">
                            <span class="pbi-well-lbl">Hiển Thị Thẻ KPI</span>
                            <label style="display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;">
                              <input type="checkbox" data-kpi-ed-spark="${selKpiKey}" ${selKpiOv?.showSparkline !== false ? 'checked' : ''} />
                              <span>Hiển thị đường Sparkline</span>
                            </label>
                          </div>
                        `
                      : state.visPaneSubTab === 'build'
                      ? `
                        <div class="pbi-vis-gallery">
                          ${VISUAL_TYPES.map(
                            (vt) =>
                              `<button class="pbi-vis-tile ${selectedVis?.type === vt.type ? 'active' : ''}" type="button" data-pbi-set-type="${vt.type}" title="${escHtml(vt.label)}">${vt.svg}<span>${escHtml(vt.short)}</span></button>`
                          ).join('')}
                        </div>

                        ${
                          selectedVis
                            ? `
                              <div class="pbi-well-box" data-pbi-drop-well="dim">
                                <span class="pbi-well-lbl">Trục / Nhóm (Axis / Legend)</span>
                                <select id="pbi-vis-dim-sel" class="pbi-win-select">
                                  ${schema.map((c) => `<option value="${c.index}" ${selectedVis.dimCol === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                                </select>
                              </div>

                              <div class="pbi-well-box" data-pbi-drop-well="metric">
                                <span class="pbi-well-lbl">Giá Trị (Values)</span>
                                <select id="pbi-vis-metric-sel" class="pbi-win-select">
                                  <option value="-1" ${selectedVis.metricCol === -1 ? 'selected' : ''}>[Đếm số bản ghi]</option>
                                  ${schema.map((c) => `<option value="${c.index}" ${selectedVis.metricCol === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                                </select>
                              </div>

                              ${
                                selectedVis.type === 'scatter'
                                  ? `<div class="pbi-well-box" data-pbi-drop-well="x">
                                      <span class="pbi-well-lbl">Trục X (Scatter)</span>
                                      <select id="pbi-vis-x-sel" class="pbi-win-select">
                                        ${numericCols.map((c) => `<option value="${c.index}" ${selectedVis.xCol === c.index ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('')}
                                      </select>
                                    </div>`
                                  : ''
                              }

                              <div style="display:grid;grid-template-columns:1fr 78px;gap:6px;">
                                <div>
                                  <div class="pbi-well-lbl" style="margin-bottom:3px;">Phép Tính</div>
                                  <select id="pbi-vis-agg-sel" class="pbi-win-select" style="width:100%;">
                                    ${ALL_AGG_MODES.map((m) => `<option value="${m}" ${selectedVis.agg === m ? 'selected' : ''}>${escHtml(AGG_LABELS[m])}</option>`).join('')}
                                  </select>
                                </div>
                                <div>
                                  <div class="pbi-well-lbl" style="margin-bottom:3px;">Top N</div>
                                  <select id="pbi-vis-topn-sel" class="pbi-win-select" style="width:100%;">
                                    ${[5, 7, 8, 10, 12, 15, 20].map((n) => `<option value="${n}" ${selectedVis.topN === n ? 'selected' : ''}>Top ${n}</option>`).join('')}
                                  </select>
                                </div>
                              </div>
                            `
                            : ''
                        }
                      `
                      : `
                        ${
                          selectedVis
                            ? `
                              <div class="pbi-well-box">
                                <span class="pbi-well-lbl">Tiêu Đề Biểu Đồ</span>
                                <input id="pbi-vis-title-inp" class="pbi-win-input" type="text" value="${escHtml(selectedVis.title)}" />
                              </div>

                              <div class="pbi-well-box">
                                <span class="pbi-well-lbl">Độ Rộng Card (12 Cột)</span>
                                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                                  ${SPAN_CYCLE.map(
                                    (sp) =>
                                      `<button class="pbi-chip-btn ${normalizeColSpan(selectedVis.colSpan) === sp ? 'active' : ''}" type="button" data-pbi-set-span="${sp}">${SPAN_LABELS[sp]}</button>`
                                  ).join('')}
                                </div>
                              </div>

                              ${
                                selectedVis.type === 'gauge'
                                  ? `<div class="pbi-well-box">
                                      <span class="pbi-well-lbl">Mục Tiêu Gauge (Target)</span>
                                      <input id="pbi-vis-target-inp" class="pbi-win-input" type="number" step="any" placeholder="Tự động 115%" value="${selectedVis.gaugeTarget ?? ''}" />
                                    </div>`
                                  : ''
                              }

                              <div class="pbi-well-box">
                                <span class="pbi-well-lbl">Sắp Xếp Dữ Liệu</span>
                                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;">
                                  <button class="pbi-chip-btn ${(selectedVis.sortMode || 'desc') === 'desc' ? 'active' : ''}" type="button" data-pbi-set-sort="desc">Giảm ↓</button>
                                  <button class="pbi-chip-btn ${selectedVis.sortMode === 'asc' ? 'active' : ''}" type="button" data-pbi-set-sort="asc">Tăng ↑</button>
                                  <button class="pbi-chip-btn ${selectedVis.sortMode === 'alpha' ? 'active' : ''}" type="button" data-pbi-set-sort="alpha">A-Z</button>
                                </div>
                              </div>

                              <div class="pbi-well-box">
                                <span class="pbi-well-lbl">Tùy Chọn Hiển Thị</span>
                                <label style="display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;">
                                  <input id="chk-pbi-labels" type="checkbox" ${state.showDataLabels ? 'checked' : ''} />
                                  <span>Hiển thị nhãn số (Data Labels)</span>
                                </label>
                                <label style="display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;">
                                  <input id="chk-pbi-grid" type="checkbox" ${state.showGridlines ? 'checked' : ''} />
                                  <span>Hiển thị đường lưới (Gridlines)</span>
                                </label>
                                <label style="display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;">
                                  <input id="chk-pbi-cf" type="checkbox" ${state.conditionalFmt ? 'checked' : ''} />
                                  <span>Định dạng có điều kiện (Top/Min)</span>
                                </label>
                              </div>

                              <div class="pbi-well-box">
                                <span class="pbi-well-lbl">Bảng Màu Báo Cáo</span>
                                <div style="display:flex;flex-direction:column;gap:4px;">
                                  ${(Object.keys(PBI_PALETTES) as PbiPaletteKey[])
                                    .map((pk) => {
                                      const pal = PBI_PALETTES[pk];
                                      return `<button class="pbi-theme-swatch-btn ${state.paletteKey === pk ? 'active' : ''}" type="button" data-pbi-palette="${pk}">
                                        <span class="pbi-swatch-dots">${pal.colors.slice(0, 5).map((c) => `<i style="background:${c};"></i>`).join('')}</span>
                                        <span>${escHtml(pal.label)}</span>
                                      </button>`;
                                    })
                                    .join('')}
                                </div>
                              </div>
                            `
                            : ''
                        }
                      `
                  }
                </div>
              `;
                })()
              : `<div class="pbi-pane-collapsed-label" data-pbi-toggle-pane="visuals" title="Mở khung Visualizations"><span>Visualizations</span></div>`
          }
        </div>

        <!-- PANE 3: DATA / FIELDS -->
        <div class="pbi-dock-pane ${state.paneDataOpen ? '' : 'collapsed'}" data-pbi-pane-wrap="data">
          ${
            state.paneDataOpen
              ? `
                <div class="pbi-pane-head">
                  <span>Data (${cols.length})</span>
                  <button class="pbi-icon-act" type="button" data-pbi-toggle-pane="data" title="Thu gọn khung Data">&raquo;</button>
                </div>
                <div class="pbi-pane-body">
                  <input id="pbi-field-search" class="pbi-win-input" type="text" placeholder="Tìm trường dữ liệu..." value="${escHtml(state.fieldSearchText)}" />
                  <div style="font-size:10px;font-weight:700;color:var(--pbi-muted);text-transform:uppercase;">Kéo cột thả vào Visual / Well</div>
                  <div id="pbi-fields-list" style="display:flex;flex-direction:column;gap:2px;">
                    ${schema
                      .map((c) => {
                        const qField = state.fieldSearchText.trim().toLowerCase();
                        const hiddenStyle = qField && !c.name.toLowerCase().includes(qField) ? 'display:none;' : '';
                        const ico = c.isCalculated ? 'fx' : c.kind === 'number' ? 'Σ' : c.kind === 'date' ? 'D' : 'Abc';
                        const cls = c.isCalculated ? 'fx' : c.kind === 'number' ? 'num' : c.kind === 'date' ? 'date' : 'cat';
                        return `<div class="pbi-field-row" style="${hiddenStyle}" data-pbi-field-idx="${c.index}" data-pbi-field-name="${escHtml(c.name)}" data-pbi-field-kind="${c.kind}">
                          <span class="pbi-field-ico ${cls}">${ico}</span>
                          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(c.name)}</span>
                          <button class="pbi-icon-act" type="button" data-pbi-quick-assign="${c.index}" title="Gán nhanh vào biểu đồ đang chọn">+</button>
                        </div>`;
                      })
                      .join('')}
                  </div>
                </div>
              `
              : `<div class="pbi-pane-collapsed-label" data-pbi-toggle-pane="data" title="Mở khung Data"><span>Data (${cols.length})</span></div>`
          }
        </div>
      </aside>
    `
        : '';

    const omniboxVal = state.copilotText || state.quickFilter.searchText;

    // ==================== FULL WINDOWS POWER BI SHELL ====================
    container.innerHTML = `
      <div class="pbi-win-shell ${state.themeMode === 'dark' ? 'pbi-theme-dark' : ''}">
        ${excerpt ? '<div class="duck-data-scope">Thống kê từ và ký tự trên từng đoạn đã trích xuất.</div>' : analysis.row_count > rawRows.length ? '<div class="duck-data-scope sample">Báo cáo trên mẫu ' + rawRows.length.toLocaleString('vi-VN') + ' trong ' + analysis.row_count.toLocaleString('vi-VN') + ' dòng đầu vào.</div>' : ''}
        <!-- TOP RIBBON HEADER + Q&A COPILOT OMNIBOX -->
        <div class="pbi-ribbon-head">
          <div class="pbi-brand-pill">
            <span class="pbi-brand-icon">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="12" width="4" height="9" rx="1"/><rect x="10" y="7" width="4" height="14" rx="1"/><rect x="16" y="3" width="4" height="18" rx="1"/></svg>
            </span>
            <span>Power BI · ${filteredRows.length.toLocaleString('vi-VN')} / ${allRows.length.toLocaleString('vi-VN')} dòng</span>
          </div>

          <div class="pbi-undo-group">
            <button id="btn-pbi-undo" class="pbi-undo-btn" type="button" ${undoStack.length === 0 ? 'disabled' : ''} title="Hoàn tác (Ctrl+Z)">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
            </button>
            <button id="btn-pbi-redo" class="pbi-undo-btn" type="button" ${redoStack.length === 0 ? 'disabled' : ''} title="Làm lại (Ctrl+Y)">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/></svg>
            </button>
            <button id="btn-pbi-toggle-theme" class="pbi-undo-btn" type="button" title="${state.themeMode === 'light' ? 'Chuyển sang Dark Studio' : 'Chuyển sang Light Power BI Windows'}">
              ${
                state.themeMode === 'light'
                  ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
                  : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
              }
            </button>
          </div>

          <div class="pbi-ribbon-tabs">
            <button class="pbi-ribbon-tab ${state.ribbonTab === 'home' ? 'active' : ''}" type="button" data-pbi-rtab="home">Trang Chủ</button>
            <button class="pbi-ribbon-tab ${state.ribbonTab === 'insert' ? 'active' : ''}" type="button" data-pbi-rtab="insert">Chèn</button>
            <button class="pbi-ribbon-tab ${state.ribbonTab === 'modeling' ? 'active' : ''}" type="button" data-pbi-rtab="modeling">Mô Hình &amp; DAX</button>
            <button class="pbi-ribbon-tab ${state.ribbonTab === 'view' ? 'active' : ''}" type="button" data-pbi-rtab="view">Giao Diện &amp; Xuất</button>
          </div>

          <div class="pbi-qa-box">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--pbi-muted)" stroke-width="2.1"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="pbi-omnibox-input" class="pbi-qa-input" type="text" value="${escHtml(omniboxVal)}" placeholder="Hỏi Q&A / Copilot (vd: Vẽ Treemap, Waterfall, Gauge, Pareto 80/20, Top 10%)..." />
            <button id="btn-pbi-omnibox-run" class="pbi-rib-btn primary" type="button" style="padding:2px 8px;">Chạy</button>
            <button id="btn-pbi-copilot-ai" class="pbi-rib-btn accent-outline" type="button" style="padding:2px 7px;" title="Gửi yêu cầu phân tích sâu sang Chat AI">AI Sâu</button>
          </div>
          <input id="pbi-tpl-file-inp" type="file" accept=".json,.duckbi.json" style="display:none;" />
        </div>

        <!-- FLUENT RIBBON BODY -->
        <div class="pbi-ribbon-body">${ribbonBodyHtml}</div>

        ${
          state.copilotStatus
            ? `<div class="pbi-status-strip"><span>${escHtml(state.copilotStatus)}</span><button id="btn-pbi-clear-status" class="pbi-icon-act" type="button">&times;</button></div>`
            : ''
        }

        <!-- WORKSPACE BODY: LEFT 4-ICON RAIL + CENTER STAGE + RIGHT 3 PANES -->
        <div class="pbi-workspace-body">
          <nav class="pbi-left-rail" aria-label="Power BI View Rail">
            <button class="pbi-rail-btn ${state.viewMode === 'report' ? 'active' : ''}" type="button" data-pbi-rail="report" title="Report View (Báo cáo tương tác)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="12" width="5" height="9"/><rect x="10" y="7" width="5" height="14"/><rect x="17" y="3" width="4" height="18"/></svg>
              <span>Report</span>
            </button>
            <button class="pbi-rail-btn ${state.viewMode === 'data' ? 'active' : ''}" type="button" data-pbi-rail="data" title="Table View (Xem bảng dữ liệu)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
              <span>Table</span>
            </button>
            <button class="pbi-rail-btn ${state.viewMode === 'model' ? 'active' : ''}" type="button" data-pbi-rail="model" title="Model View (Sơ đồ Schema &amp; Tương quan)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="8" height="7" rx="1"/><rect x="14" y="14" width="8" height="7" rx="1"/><path d="M10 6.5h4v11h0"/></svg>
              <span>Model</span>
            </button>
            <button class="pbi-rail-btn ${state.viewMode === 'query' ? 'active' : ''}" type="button" data-pbi-rail="query" title="Power Query &amp; DAX Editor">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
              <span>Query</span>
              ${state.pqSteps.length > 0 ? `<span class="pbi-rail-badge">${state.pqSteps.length}</span>` : ''}
            </button>
          </nav>

          <div class="pbi-stage-wrap">${centerStageHtml}</div>

          ${rightDockHtml}
        </div>

        <!-- BOTTOM MULTI-PAGE TABS & STATUS BAR -->
        <div class="pbi-bottom-bar">
          <div class="pbi-page-tabs">
            ${state.pages
              .map((pg) => {
                const isAct = pg.id === state.activePageId;
                const isRenaming = state.renamingPageId === pg.id;
                return `
                  <button class="pbi-page-tab ${isAct ? 'active' : ''}" type="button" data-pbi-page="${pg.id}" title="Bấm để chuyển trang • Double-click để đổi tên">
                    ${
                      isRenaming
                        ? `<input id="pbi-page-rename-inp" class="pbi-page-rename-inp" type="text" value="${escHtml(pg.name)}" />`
                        : `<span>${escHtml(pg.name)}</span>`
                    }
                    ${isAct && !isRenaming ? `<span data-pbi-dup-page="${pg.id}" title="Nhân bản trang này" style="opacity:0.65;font-size:10px;margin-left:3px;">[Sao]</span>` : ''}
                    ${state.pages.length > 1 && !isRenaming ? `<span data-pbi-del-page="${pg.id}" title="Xóa trang" style="opacity:0.65;font-weight:800;margin-left:3px;">&times;</span>` : ''}
                  </button>`;
              })
              .join('')}
            <button id="btn-pbi-add-page" class="pbi-page-add-btn" type="button" title="Thêm trang báo cáo mới">+</button>
          </div>

          <div class="pbi-status-right">
            <span>${fmtNum(filteredRows.length)} / ${fmtNum(allRows.length)} dòng</span>
            <span>|</span>
            <span>${cols.length} cột</span>
            <span>|</span>
            <div style="display:inline-flex;gap:3px;">
              ${([85, 100, 115] as const)
                .map((z) => `<button class="pbi-zoom-btn ${state.zoomPct === z ? 'active' : ''}" type="button" data-pbi-zoom="${z}">${z}%</button>`)
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    // Restore scroll position so dragging / clicking cards never jumps back to top
    if (prevStageScroll > 0) {
      const nextStageScroll = container.querySelector('.pbi-stage-scroll') as HTMLElement | null;
      if (nextStageScroll) nextStageScroll.scrollTop = prevStageScroll;
    }

    // ==================== EVENT BINDINGS ====================
    container.querySelector('#btn-pbi-undo')?.addEventListener('click', doUndo);
    container.querySelector('#btn-pbi-redo')?.addEventListener('click', doRedo);

    container.querySelectorAll('[data-pbi-rtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ribbonTab = btn.getAttribute('data-pbi-rtab') as RibbonTabKey;
        redraw();
      });
    });

    container.querySelectorAll('[data-pbi-rail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.getAttribute('data-pbi-rail') as ViewRailMode;
        state.focusVisualId = null;
        redraw();
      });
    });

    container.querySelector('#btn-pbi-ribbon-pq')?.addEventListener('click', () => {
      state.viewMode = 'query';
      redraw();
    });
    container.querySelector('#btn-pbi-open-model-view')?.addEventListener('click', () => {
      state.viewMode = 'model';
      redraw();
    });

    container.querySelector('#btn-pbi-toggle-theme')?.addEventListener('click', () => {
      state.themeMode = state.themeMode === 'light' ? 'dark' : 'light';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, state.themeMode);
      } catch {
        // ignore
      }
      redraw();
    });

    container.querySelectorAll('[data-pbi-palette]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-pbi-palette') as PbiPaletteKey;
        if (PBI_PALETTES[k]) {
          state.paletteKey = k;
          try {
            window.localStorage.setItem(PALETTE_STORAGE_KEY, k);
          } catch {
            // ignore
          }
          redraw();
        }
      });
    });

    container.querySelector('#btn-pbi-toggle-labels')?.addEventListener('click', () => {
      state.showDataLabels = !state.showDataLabels;
      redraw();
    });
    container.querySelector('#btn-pbi-toggle-grid')?.addEventListener('click', () => {
      state.showGridlines = !state.showGridlines;
      redraw();
    });
    container.querySelector('#btn-pbi-toggle-cf')?.addEventListener('click', () => {
      state.conditionalFmt = !state.conditionalFmt;
      redraw();
    });
    container.querySelector('#btn-pbi-toggle-narrative')?.addEventListener('click', () => {
      state.showNarrative = !state.showNarrative;
      redraw();
    });
    container.querySelector('#btn-pbi-hide-narrative')?.addEventListener('click', () => {
      state.showNarrative = false;
      redraw();
    });
    container.querySelector('#btn-pbi-clear-status')?.addEventListener('click', () => {
      state.copilotStatus = '';
      redraw();
    });

    // Quick Measures 1-Click (with deduplication!)
    container.querySelectorAll('[data-pbi-qm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.getAttribute('data-pbi-qm');
        const colName = numericCols[0]?.name;
        if (!colName) {
          state.copilotStatus = 'Cần ít nhất 1 cột số để tạo DAX Quick Measure.';
          redraw();
          return;
        }
        let newName = '';
        let formula = '';
        if (kind === 'pct_total') {
          newName = `${colName}_PctTotal`;
          formula = `ROUND(PCT_OF_TOTAL([${colName}]), 2)`;
        } else if (kind === 'zscore') {
          newName = `${colName}_ZScore`;
          formula = `ROUND(ZSCORE([${colName}]), 2)`;
        } else if (kind === 'rank_pct') {
          newName = `${colName}_RankPct`;
          formula = `ROUND(RANK_PCT([${colName}]), 1)`;
        } else if (kind === 'above_avg') {
          newName = `${colName}_VuotTB`;
          formula = `IF([${colName}] > COL_AVG([${colName}]), 1, 0)`;
        }
        if (newName && formula) {
          const exists = cols.some((c) => c.toLowerCase() === newName.toLowerCase());
          if (exists) {
            state.copilotStatus = `Cột DAX [${newName}] đã tồn tại trong tập dữ liệu.`;
            redraw();
            return;
          }
          pushHistory();
          state.pqSteps.push({ id: nextId('pq'), type: 'calc_column', enabled: true, newName, formula });
          state.copilotStatus = `Đã tạo DAX Quick Measure [${newName}] = ${formula}.`;
          redraw();
        }
      });
    });

    // Templates
    container.querySelectorAll('[data-pbi-tpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        const tpl = (btn.getAttribute('data-pbi-tpl') || 'executive') as ReportTemplateKey;
        state.activeTemplate = tpl;
        curPage.visuals = buildTemplateVisuals(tpl, schema, cols, state.dateCol);
        state.selectedVisualId = curPage.visuals[0].id;
        state.viewMode = 'report';
        state.focusVisualId = null;
        state.copilotStatus = `Đã áp dụng mẫu báo cáo "${btn.textContent?.trim() || tpl}" lên trang "${curPage.name}".`;
        redraw();
      });
    });

    // Add New Visual
    const addNewVisual = (vType: PbiVisualType) => {
      pushHistory();
      const mIdx = numericCols[0]?.index ?? -1;
      const dIdx =
        vType === 'trend' && state.dateCol >= 0
          ? state.dateCol
          : schema.find((c) => c.kind !== 'number')?.index ?? 0;
      const xIdx = numericCols[1]?.index ?? numericCols[0]?.index ?? 0;
      const newVis: VisualCardConfig = {
        id: nextId('vis'),
        title: `${VISUAL_TYPES.find((v) => v.type === vType)?.label || vType}: ${mIdx >= 0 ? cols[mIdx] : 'Bản ghi'}`,
        type: vType,
        metricCol: mIdx,
        dimCol: dIdx,
        xCol: xIdx,
        agg: mIdx >= 0 ? 'sum' : 'count',
        topN: 10,
        colSpan: vType === 'trend' || vType === 'pareto' || vType === 'matrix' ? 12 : 6,
        forecastSteps: vType === 'trend' ? state.globalForecastSteps : 0,
      };
      curPage.visuals.push(newVis);
      state.selectedVisualId = newVis.id;
      state.viewMode = 'report';
      state.focusVisualId = null;
      redraw();
    };
    container.querySelectorAll('[data-pbi-new-type]').forEach((btn) => {
      btn.addEventListener('click', () => addNewVisual(btn.getAttribute('data-pbi-new-type') as PbiVisualType));
    });

    // Reset All Filters
    const doResetAll = () => {
      state.slicers = {};
      state.crossFilter = null;
      state.dateFrom = '';
      state.dateTo = '';
      state.copilotText = '';
      state.quickFilter = createEmptyQuickFilter(state.quickFilter.multiDimCol, state.quickFilter.rangeCol);
      redraw();
    };
    container.querySelector('#btn-pbi-reset-all')?.addEventListener('click', doResetAll);
    container.querySelector('#btn-pbi-reset-inline')?.addEventListener('click', doResetAll);

    // Export HTML Report / Clean CSV / Save & Load Layout
    container.querySelector('#btn-pbi-export-html')?.addEventListener('click', () => {
      const htmlReport = buildStandaloneHtmlReport({
        title: analysis.file_name,
        pageName: curPage.name,
        narrativeHtml,
        kpiHtml: kpiStripHtml,
        gridHtml: renderedGridHtmlForExport || curPage.visuals.map((v) => renderVisualCardHtml(v, false)).join(''),
        isDark: state.themeMode === 'dark',
      });
      const safeName = (analysis.file_name || 'report').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerFileDownload(`${safeName}_PowerBI_Report.html`, htmlReport, 'text/html;charset=utf-8');
      state.copilotStatus = `Đã xuất Báo cáo Power BI độc lập (${safeName}_PowerBI_Report.html) — mở trên trình duyệt để xem hoặc In PDF.`;
      redraw();
    });

    const exportCleanCsv = () => {
      const csvEsc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [
        cols.map(csvEsc).join(','),
        ...filteredRows.map((r) => cols.map((_, ci) => csvEsc(r[ci] ?? '')).join(',')),
      ];
      const safeName = (analysis.file_name || 'dataset').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerFileDownload(`${safeName}_powerbi_clean.csv`, '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8');
      state.copilotStatus = `Đã xuất ${fmtNum(filteredRows.length)} dòng sạch ra CSV.`;
      redraw();
    };
    container.querySelector('#btn-pbi-export-clean')?.addEventListener('click', exportCleanCsv);
    container.querySelector('#btn-pbi-dv-csv')?.addEventListener('click', exportCleanCsv);

    container.querySelector('#btn-pbi-save-tpl')?.addEventListener('click', () => {
      const payload = JSON.stringify(
        {
          version: 4,
          paletteKey: state.paletteKey,
          pqSteps: state.pqSteps,
          granularity: state.granularity,
          globalForecastSteps: state.globalForecastSteps,
          slicerCols: state.slicerCols,
          quickFilter: state.quickFilter,
          kpiOrder: state.kpiOrder,
          pages: state.pages,
        },
        null,
        2
      );
      const safeName = (analysis.file_name || 'layout').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerFileDownload(`${safeName}.duckbi.json`, payload, 'application/json;charset=utf-8');
      state.copilotStatus = 'Đã lưu Layout Power BI (.duckbi.json).';
      redraw();
    });

    container.querySelector('#btn-pbi-load-tpl')?.addEventListener('click', () => {
      (container.querySelector('#pbi-tpl-file-inp') as HTMLInputElement | null)?.click();
    });
    container.querySelector('#pbi-tpl-file-inp')?.addEventListener('change', (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) return;
      void file.text().then((txt) => {
        try {
          const tpl = JSON.parse(txt) as Partial<StudioState> & { visuals?: VisualCardConfig[] };
          if (Array.isArray(tpl.pqSteps)) state.pqSteps = tpl.pqSteps;
          if (tpl.paletteKey && PBI_PALETTES[tpl.paletteKey]) state.paletteKey = tpl.paletteKey;
          if (tpl.granularity) state.granularity = tpl.granularity;
          if (typeof tpl.globalForecastSteps === 'number') state.globalForecastSteps = tpl.globalForecastSteps;
          if (Array.isArray(tpl.slicerCols)) state.slicerCols = tpl.slicerCols;
          if (Array.isArray(tpl.kpiOrder) && tpl.kpiOrder.length === 4) state.kpiOrder = tpl.kpiOrder;
          if (Array.isArray(tpl.pages) && tpl.pages.length > 0) {
            state.pages = tpl.pages;
            state.activePageId = state.pages[0].id;
            state.selectedVisualId = state.pages[0].visuals[0]?.id || '';
          } else if (Array.isArray(tpl.visuals) && tpl.visuals.length > 0) {
            curPage.visuals = tpl.visuals.map((v) => ({ ...v, colSpan: normalizeColSpan(v.colSpan ?? v.span) }));
            state.selectedVisualId = curPage.visuals[0].id;
          }
          state.copilotStatus = `Đã nạp Layout "${file.name}".`;
        } catch {
          state.copilotStatus = 'File layout .duckbi.json không hợp lệ.';
        }
        redraw();
      });
    });

    // Q&A / Copilot Omnibox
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
        state.viewMode = 'report';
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
      const userReq = (omniboxInp?.value || state.copilotText || 'Đề xuất dashboard tổng hợp và dự báo xu hướng').trim();
      const schemaSummary = schema.map((c) => `${c.name}(${c.kind})`).join(', ');
      const prompt = `[POWER BI COPILOT — FILE "${analysis.file_name}"]\nSchema: ${schemaSummary}\nYêu cầu người dùng: ${userReq}\nHãy phân tích ngắn gọn VÀ trả kèm một block \`\`\`json với {"action":"add_visual"|"update_selected"|"filter"|"calc_column"|"forecast","visualType":"bar"|"column"|"area"|"pareto"|"donut"|"treemap"|"trend"|"waterfall"|"gauge"|"scatter"|"matrix"|"kpi","metricCol":"...","dimCol":"...","agg":"sum"|"avg"|"count"|"max"|"min","forecastSteps":3,"explanation":"..."} để áp dụng lên Power BI.`;
      window.dispatchEvent(new CustomEvent('duck-send-chat-prompt', { detail: { prompt } }));
      state.copilotStatus = 'Đã gửi yêu cầu sang Chat AI để phân tích sâu.';
      redraw();
    });

    // Multi-Page Tabs (Switch, Double-Click Inline Rename, Duplicate, Delete) & Zoom
    const renameInp = container.querySelector('#pbi-page-rename-inp') as HTMLInputElement | null;
    if (renameInp && state.renamingPageId) {
      renameInp.focus();
      renameInp.select();
      const commitRename = () => {
        const pg = state.pages.find((p) => p.id === state.renamingPageId);
        const val = renameInp.value.trim();
        if (pg && val && val !== pg.name) {
          pushHistory();
          pg.name = val.slice(0, 32);
        }
        state.renamingPageId = null;
        redraw();
      };
      renameInp.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          ev.preventDefault();
          commitRename();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          state.renamingPageId = null;
          redraw();
        }
      });
      renameInp.addEventListener('blur', commitRename);
      renameInp.addEventListener('click', (ev) => ev.stopPropagation());
    }

    container.querySelectorAll('[data-pbi-page]').forEach((btn) => {
      btn.addEventListener('dblclick', (ev) => {
        ev.stopPropagation();
        const pid = btn.getAttribute('data-pbi-page');
        if (pid) {
          state.activePageId = pid;
          state.renamingPageId = pid;
          redraw();
        }
      });
      btn.addEventListener('click', (ev) => {
        const dupTarget = (ev.target as HTMLElement | null)?.closest('[data-pbi-dup-page]');
        if (dupTarget) {
          ev.stopPropagation();
          const dupId = dupTarget.getAttribute('data-pbi-dup-page');
          const srcPage = state.pages.find((p) => p.id === dupId);
          if (srcPage) {
            pushHistory();
            const copyPage: ReportPageConfig = {
              id: nextId('page'),
              name: `${srcPage.name} (Sao)`,
              visuals: srcPage.visuals.map((v) => ({ ...v, id: nextId('vis') })),
            };
            state.pages.push(copyPage);
            state.activePageId = copyPage.id;
            state.selectedVisualId = copyPage.visuals[0]?.id || '';
            state.focusVisualId = null;
            redraw();
          }
          return;
        }
        const delTarget = (ev.target as HTMLElement | null)?.closest('[data-pbi-del-page]');
        if (delTarget) {
          ev.stopPropagation();
          const delId = delTarget.getAttribute('data-pbi-del-page');
          if (state.pages.length > 1 && delId) {
            pushHistory();
            state.pages = state.pages.filter((p) => p.id !== delId);
            if (state.activePageId === delId) {
              state.activePageId = state.pages[0].id;
              state.selectedVisualId = state.pages[0].visuals[0]?.id || '';
            }
            state.focusVisualId = null;
            redraw();
          }
          return;
        }
        const pid = btn.getAttribute('data-pbi-page');
        if (pid && pid !== state.renamingPageId) {
          state.activePageId = pid;
          state.renamingPageId = null;
          state.viewMode = 'report';
          state.focusVisualId = null;
          redraw();
        }
      });
    });

    container.querySelector('#btn-pbi-add-page')?.addEventListener('click', () => {
      pushHistory();
      const num = state.pages.length + 1;
      const newPage: ReportPageConfig = {
        id: nextId('page'),
        name: `Trang ${num}`,
        visuals: buildTemplateVisuals('executive', schema, cols, state.dateCol).slice(0, 2),
      };
      state.pages.push(newPage);
      state.activePageId = newPage.id;
      state.selectedVisualId = newPage.visuals[0].id;
      state.viewMode = 'report';
      state.focusVisualId = null;
      redraw();
    });

    // Individual Active Filter Pill Removal
    container.querySelectorAll('[data-pbi-rm-pill]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const kind = btn.getAttribute('data-pbi-rm-pill');
        const key = btn.getAttribute('data-pbi-rm-key') || '';
        if (kind === 'slicer' && key) delete state.slicers[Number(key)];
        else if (kind === 'cf') state.crossFilter = null;
        else if (kind === 'date') {
          state.dateFrom = '';
          state.dateTo = '';
        } else if (kind === 'search') {
          state.quickFilter.searchText = '';
          state.copilotText = '';
        } else if (kind === 'preset') {
          state.quickFilter.preset = 'none';
        } else if (kind === 'range') {
          state.quickFilter.rangeMin = '';
          state.quickFilter.rangeMax = '';
        } else if (kind === 'multi') {
          state.quickFilter.multiValues = [];
        } else if (kind === 'fx') {
          state.quickFilter.fxExpr = '';
        }
        redraw();
      });
    });

    // Model View: Click Pearson Correlation Cell -> Spawn Scatter XY on Report Canvas
    container.querySelectorAll('[data-pbi-corr-x][data-pbi-corr-y]').forEach((td) => {
      td.addEventListener('click', () => {
        const xIdx = Number(td.getAttribute('data-pbi-corr-x'));
        const yIdx = Number(td.getAttribute('data-pbi-corr-y'));
        if (!Number.isFinite(xIdx) || !Number.isFinite(yIdx) || xIdx === yIdx) return;
        pushHistory();
        const scatterVis: VisualCardConfig = {
          id: nextId('vis'),
          title: `Tương quan Scatter: ${cols[xIdx]} vs ${cols[yIdx]}`,
          type: 'scatter',
          metricCol: yIdx,
          xCol: xIdx,
          dimCol: catCols[0]?.index ?? 0,
          agg: 'sum',
          topN: 10,
          colSpan: 6,
          forecastSteps: 0,
        };
        curPage.visuals.push(scatterVis);
        state.selectedVisualId = scatterVis.id;
        state.viewMode = 'report';
        state.focusVisualId = null;
        state.copilotStatus = `Đã tạo biểu đồ Scatter XY cho cặp [${cols[xIdx]}] vs [${cols[yIdx]}].`;
        redraw();
      });
    });

    container.querySelectorAll('[data-pbi-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.zoomPct = Number(btn.getAttribute('data-pbi-zoom')) as 85 | 100 | 115;
        redraw();
      });
    });

    // Right Collapsible Panes
    container.querySelectorAll('[data-pbi-toggle-pane]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-pbi-toggle-pane');
        if (p === 'filters') state.paneFiltersOpen = !state.paneFiltersOpen;
        if (p === 'visuals') state.paneVisualsOpen = !state.paneVisualsOpen;
        if (p === 'data') state.paneDataOpen = !state.paneDataOpen;
        redraw();
      });
    });

    container.querySelectorAll('[data-pbi-vsub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.visPaneSubTab = btn.getAttribute('data-pbi-vsub') as 'build' | 'format';
        redraw();
      });
    });

    // Slicers, Time Intelligence & Filters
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
    container.querySelectorAll('[data-pbi-gran]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.granularity = btn.getAttribute('data-pbi-gran') as TimeGranularity;
        redraw();
      });
    });
    container.querySelector('#pbi-rib-forecast-sel')?.addEventListener('change', (ev) => {
      state.globalForecastSteps = Number((ev.target as HTMLSelectElement).value);
      for (const v of curPage.visuals) {
        if (v.type === 'trend') v.forecastSteps = state.globalForecastSteps;
      }
      redraw();
    });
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
    const qfMin = container.querySelector('#pbi-qf-min') as HTMLInputElement | null;
    const qfMax = container.querySelector('#pbi-qf-max') as HTMLInputElement | null;
    qfMin?.addEventListener('input', () => {
      state.quickFilter.rangeMin = qfMin.value;
    });
    qfMax?.addEventListener('input', () => {
      state.quickFilter.rangeMax = qfMax.value;
    });
    const applyRangeNow = () => {
      state.quickFilter.rangeMin = qfMin?.value ?? '';
      state.quickFilter.rangeMax = qfMax?.value ?? '';
      redraw();
    };
    container.querySelector('#btn-pbi-qf-range')?.addEventListener('click', applyRangeNow);
    qfMin?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyRangeNow();
      }
    });
    qfMax?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyRangeNow();
      }
    });

    const qfFx = container.querySelector('#pbi-qf-fx') as HTMLInputElement | null;
    qfFx?.addEventListener('input', () => {
      state.quickFilter.fxExpr = qfFx.value;
    });
    const applyFxNow = () => {
      state.quickFilter.fxExpr = qfFx?.value ?? '';
      redraw();
    };
    container.querySelector('#btn-pbi-qf-fx')?.addEventListener('click', applyFxNow);
    qfFx?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        applyFxNow();
      }
    });

    // Cross-Filtering (guarded against post-drag synthetic click)
    container.querySelectorAll('[data-pbi-cf-val]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        if (Date.now() < suppressClickUntil) return;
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

    // Card Selection & ··· Popover Menu (KPI & Visual editing unified in right Visualizations pane)
    if (state.openMenuVisualId) {
      container.querySelector('.pbi-win-shell')?.addEventListener('click', (ev) => {
        const el = ev.target as HTMLElement | null;
        if (!el?.closest('[data-pbi-card-menu]') && !el?.closest('[data-pbi-card-menu-box]')) {
          state.openMenuVisualId = null;
          redraw();
        }
      });
    }

    // Unified KPI Card Controls in Right Visualizations Pane
    const ensureKpiOverride = (key: KpiSlotKey): KpiCardOverride => {
      if (!state.kpiOverrides[key]) {
        const def = KPI_DEFAULT_META[key];
        state.kpiOverrides[key] = {
          title: def.title,
          metricCol: def.col,
          agg: def.agg,
          accent: def.accent,
          showSparkline: true,
        };
      }
      return state.kpiOverrides[key]!;
    };
    container.querySelectorAll('[data-kpi-ed-title]').forEach((inp) => {
      inp.addEventListener('change', (ev) => {
        const key = inp.getAttribute('data-kpi-ed-title') as KpiSlotKey;
        const val = ((ev.target as HTMLInputElement).value || '').trim();
        if (key && val) {
          pushHistory();
          ensureKpiOverride(key).title = val;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-kpi-ed-col]').forEach((sel) => {
      sel.addEventListener('change', (ev) => {
        const key = sel.getAttribute('data-kpi-ed-col') as KpiSlotKey;
        if (!key) return;
        pushHistory();
        const ov = ensureKpiOverride(key);
        const colIdx = Number((ev.target as HTMLSelectElement).value);
        ov.metricCol = colIdx;
        if (colIdx === -1) ov.agg = 'count';
        else if (ov.agg === 'count') ov.agg = 'sum';
        ov.title = `${AGG_LABELS[ov.agg]} • ${colIdx >= 0 ? cols[colIdx] : 'Bản ghi'}`;
        redraw();
      });
    });
    container.querySelectorAll('[data-kpi-ed-agg]').forEach((sel) => {
      sel.addEventListener('change', (ev) => {
        const key = sel.getAttribute('data-kpi-ed-agg') as KpiSlotKey;
        if (!key) return;
        pushHistory();
        const ov = ensureKpiOverride(key);
        ov.agg = (ev.target as HTMLSelectElement).value as AggMode;
        ov.title = `${AGG_LABELS[ov.agg]} • ${ov.metricCol >= 0 ? cols[ov.metricCol] : 'Bản ghi'}`;
        redraw();
      });
    });
    container.querySelectorAll('[data-kpi-ed-target]').forEach((inp) => {
      inp.addEventListener('change', (ev) => {
        const key = inp.getAttribute('data-kpi-ed-target') as KpiSlotKey;
        if (!key) return;
        pushHistory();
        const ov = ensureKpiOverride(key);
        const n = Number((ev.target as HTMLInputElement).value);
        ov.target = Number.isFinite(n) && n > 0 ? n : undefined;
        redraw();
      });
    });
    container.querySelectorAll('[data-kpi-ed-accent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-kpi-ed-accent') as KpiSlotKey;
        const val = btn.getAttribute('data-val') as KpiAccentKey;
        if (key && val) {
          pushHistory();
          ensureKpiOverride(key).accent = val;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-kpi-ed-spark]').forEach((chk) => {
      chk.addEventListener('change', (ev) => {
        const key = chk.getAttribute('data-kpi-ed-spark') as KpiSlotKey;
        if (key) {
          pushHistory();
          ensureKpiOverride(key).showSparkline = (ev.target as HTMLInputElement).checked;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-kpi-ed-reset]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const key = btn.getAttribute('data-kpi-ed-reset') as KpiSlotKey;
        if (key) {
          pushHistory();
          delete state.kpiOverrides[key];
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-card-menu]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-card-menu') || '';
        state.openMenuVisualId = state.openMenuVisualId === id ? null : id;
        state.editingKpiKey = null;
        if (id) state.selectedVisualId = id;
        redraw();
      });
    });

    container.querySelectorAll('[data-pbi-menu-sort]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-menu-sort');
        const val = btn.getAttribute('data-val') as VisualSortMode;
        const vis = curPage.visuals.find((v) => v.id === id);
        if (vis && val) {
          pushHistory();
          vis.sortMode = val;
          state.openMenuVisualId = null;
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-menu-span]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-menu-span');
        const val = Number(btn.getAttribute('data-val')) as CardColSpan;
        const vis = curPage.visuals.find((v) => v.id === id);
        if (vis && (val === 4 || val === 6 || val === 8 || val === 12)) {
          pushHistory();
          vis.colSpan = val;
          state.openMenuVisualId = null;
          redraw();
        }
      });
    });

    container.querySelectorAll('[data-pbi-export-vis]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.openMenuVisualId = null;
        const id = btn.getAttribute('data-pbi-export-vis') || '';
        const vis = curPage.visuals.find((v) => v.id === id);
        const cardEl = btn.closest('[data-pbi-card]') as HTMLElement | null;
        if (!vis || !cardEl) return;
        const safeTitle = (vis.title || 'visual').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
        const svgEl = cardEl.querySelector('svg.pbi-chart-svg, svg.pbi-donut-svg') as SVGSVGElement | null;
        if (svgEl && !state.tableModeVisualIds.has(vis.id)) {
          const cloneSvg = svgEl.cloneNode(true) as SVGSVGElement;
          cloneSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          const bgFill = state.themeMode === 'dark' ? '#111827' : '#ffffff';
          const textCol = state.themeMode === 'dark' ? '#e2e8f0' : '#201f1e';
          const axisCol = state.themeMode === 'dark' ? '#94a3b8' : '#605e5c';
          const rawSvg = cloneSvg.outerHTML
            .replace(/var\(--pbi-svg-val\)/g, textCol)
            .replace(/var\(--pbi-svg-axis\)/g, axisCol)
            .replace(/var\(--pbi-svg-grid\)/g, 'rgba(148,163,184,0.25)')
            .replace(/var\(--pbi-surface\)/g, bgFill)
            .replace(/var\(--pbi-green\)/g, '#107c10')
            .replace(/var\(--pbi-amber\)/g, '#c87d00');
          triggerFileDownload(`${safeTitle}.svg`, rawSvg, 'image/svg+xml;charset=utf-8');
          state.copilotStatus = `Đã xuất biểu đồ "${vis.title}" sang định dạng SVG.`;
        } else {
          const buckets = aggregateByColumn(filteredRows, vis.dimCol, vis.metricCol, vis.agg, vis.sortMode || 'desc');
          const mLbl = vis.metricCol >= 0 ? cols[vis.metricCol] : 'Count';
          const dLbl = cols[vis.dimCol] || 'Group';
          const csvEsc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = [
            [dLbl, `${AGG_LABELS[vis.agg]}_${mLbl}`, 'RowCount'].map(csvEsc).join(','),
            ...buckets.map((b) => [b.label, b.value, b.count].map(csvEsc).join(',')),
          ];
          triggerFileDownload(`${safeTitle}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8');
          state.copilotStatus = `Đã xuất bảng tổng hợp của "${vis.title}" (${buckets.length} nhóm) sang CSV.`;
        }
        redraw();
      });
    });
    container.querySelectorAll('[data-pbi-card]').forEach((card) => {
      card.addEventListener('click', () => {
        if (Date.now() < suppressClickUntil) return;
        const id = card.getAttribute('data-pbi-card') || '';
        const needsRedraw =
          (id && id !== state.selectedVisualId) ||
          !state.paneVisualsOpen ||
          state.editingKpiKey !== null;
        if (id) state.selectedVisualId = id;
        state.paneVisualsOpen = true;
        state.editingKpiKey = null;
        if (needsRedraw) redraw();
      });
    });
    container.querySelectorAll('[data-pbi-focus]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-focus') || '';
        state.focusVisualId = state.focusVisualId === id ? null : id;
        if (id) state.selectedVisualId = id;
        redraw();
      });
    });
    container.querySelector('#btn-pbi-exit-focus')?.addEventListener('click', () => {
      state.focusVisualId = null;
      redraw();
    });
    container.querySelectorAll('[data-pbi-show-tbl]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-show-tbl') || '';
        if (!id) return;
        if (state.tableModeVisualIds.has(id)) state.tableModeVisualIds.delete(id);
        else state.tableModeVisualIds.add(id);
        redraw();
      });
    });
    container.querySelectorAll('[data-pbi-span]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-span');
        const vis = curPage.visuals.find((v) => v.id === id);
        if (vis) {
          pushHistory();
          const cur = normalizeColSpan(vis.colSpan ?? vis.span);
          vis.colSpan = SPAN_CYCLE[(SPAN_CYCLE.indexOf(cur) + 1) % SPAN_CYCLE.length];
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-pbi-dup]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-pbi-dup');
        const vis = curPage.visuals.find((v) => v.id === id);
        if (vis) {
          pushHistory();
          const copy: VisualCardConfig = { ...vis, id: nextId('vis'), title: `${vis.title} (Bản sao)` };
          curPage.visuals.push(copy);
          state.selectedVisualId = copy.id;
          state.openMenuVisualId = null;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-pbi-del]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (curPage.visuals.length <= 1) return;
        pushHistory();
        const id = btn.getAttribute('data-pbi-del');
        curPage.visuals = curPage.visuals.filter((v) => v.id !== id);
        if (state.selectedVisualId === id && curPage.visuals.length > 0) {
          state.selectedVisualId = curPage.visuals[0].id;
        }
        state.openMenuVisualId = null;
        redraw();
      });
    });

    // Visualizations Pane Controls
    container.querySelectorAll('[data-pbi-set-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!selectedVis) return;
        pushHistory();
        selectedVis.type = btn.getAttribute('data-pbi-set-type') as PbiVisualType;
        if (selectedVis.type === 'trend' && selectedVis.forecastSteps === 0) {
          selectedVis.forecastSteps = state.globalForecastSteps;
        }
        redraw();
      });
    });
    container.querySelector('#pbi-vis-dim-sel')?.addEventListener('change', (ev) => {
      if (selectedVis) {
        selectedVis.dimCol = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });
    container.querySelector('#pbi-vis-metric-sel')?.addEventListener('change', (ev) => {
      if (selectedVis) {
        selectedVis.metricCol = Number((ev.target as HTMLSelectElement).value);
        if (selectedVis.metricCol === -1) selectedVis.agg = 'count';
        redraw();
      }
    });
    container.querySelector('#pbi-vis-x-sel')?.addEventListener('change', (ev) => {
      if (selectedVis) {
        selectedVis.xCol = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });
    container.querySelector('#pbi-vis-agg-sel')?.addEventListener('change', (ev) => {
      if (selectedVis) {
        selectedVis.agg = (ev.target as HTMLSelectElement).value as AggMode;
        redraw();
      }
    });
    container.querySelector('#pbi-vis-topn-sel')?.addEventListener('change', (ev) => {
      if (selectedVis) {
        selectedVis.topN = Number((ev.target as HTMLSelectElement).value);
        redraw();
      }
    });
    const titleInp = container.querySelector('#pbi-vis-title-inp') as HTMLInputElement | null;
    titleInp?.addEventListener('change', () => {
      if (selectedVis && titleInp.value.trim()) {
        selectedVis.title = titleInp.value.trim();
        redraw();
      }
    });
    container.querySelectorAll('[data-pbi-set-span]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (selectedVis) {
          selectedVis.colSpan = Number(btn.getAttribute('data-pbi-set-span')) as CardColSpan;
          redraw();
        }
      });
    });
    const targetInp = container.querySelector('#pbi-vis-target-inp') as HTMLInputElement | null;
    targetInp?.addEventListener('change', () => {
      if (selectedVis) {
        const val = Number(targetInp.value);
        selectedVis.gaugeTarget = Number.isFinite(val) && val > 0 ? val : undefined;
        redraw();
      }
    });
    container.querySelectorAll('[data-pbi-set-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (selectedVis) {
          pushHistory();
          selectedVis.sortMode = btn.getAttribute('data-pbi-set-sort') as VisualSortMode;
          redraw();
        }
      });
    });
    container.querySelector('#chk-pbi-labels')?.addEventListener('change', (ev) => {
      state.showDataLabels = (ev.target as HTMLInputElement).checked;
      redraw();
    });
    container.querySelector('#chk-pbi-grid')?.addEventListener('change', (ev) => {
      state.showGridlines = (ev.target as HTMLInputElement).checked;
      redraw();
    });
    container.querySelector('#chk-pbi-cf')?.addEventListener('change', (ev) => {
      state.conditionalFmt = (ev.target as HTMLInputElement).checked;
      redraw();
    });

    // Data Fields Search & Quick Assign
    const fieldSearchInp = container.querySelector('#pbi-field-search') as HTMLInputElement | null;
    fieldSearchInp?.addEventListener('input', () => {
      state.fieldSearchText = fieldSearchInp.value;
      const q = state.fieldSearchText.trim().toLowerCase();
      container.querySelectorAll('#pbi-fields-list .pbi-field-row').forEach((el) => {
        const name = (el.getAttribute('data-pbi-field-name') || '').toLowerCase();
        (el as HTMLElement).style.display = !q || name.includes(q) ? 'flex' : 'none';
      });
    });
    container.querySelectorAll('[data-pbi-quick-assign]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const colIdx = Number(btn.getAttribute('data-pbi-quick-assign'));
        const col = schema[colIdx];
        if (!col) return;
        if (state.editingKpiKey) {
          pushHistory();
          const ov = ensureKpiOverride(state.editingKpiKey);
          ov.metricCol = colIdx;
          ov.agg = col.kind === 'number' ? (ov.agg === 'count' ? 'sum' : ov.agg) : 'count';
          ov.title = `${AGG_LABELS[ov.agg]} • ${col.name}`;
          redraw();
          return;
        }
        if (!selectedVis) return;
        pushHistory();
        applyFieldToCard(selectedVis, colIdx, col.kind);
        redraw();
      });
    });

    // Data View Search & Sort
    const dvSearchInp = container.querySelector('#pbi-dv-search') as HTMLInputElement | null;
    dvSearchInp?.addEventListener('input', () => {
      state.dataViewSearch = dvSearchInp.value;
      redraw();
      const refocus = container.querySelector('#pbi-dv-search') as HTMLInputElement | null;
      if (refocus) {
        refocus.focus();
        refocus.setSelectionRange(refocus.value.length, refocus.value.length);
      }
    });
    container.querySelectorAll('[data-pbi-dv-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const ci = Number(th.getAttribute('data-pbi-dv-sort'));
        if (state.dataViewSortCol === ci) state.dataViewSortAsc = !state.dataViewSortAsc;
        else {
          state.dataViewSortCol = ci;
          state.dataViewSortAsc = true;
        }
        redraw();
      });
    });

    // Pointer Drag Bindings (Cards, KPIs, Resize, Fields)
    container.querySelectorAll('.pbi-card-head').forEach((head) => {
      head.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0 || (pe.target as HTMLElement | null)?.closest('button, select, input, [data-pbi-edit-vis]')) return;
        if (state.focusVisualId) return;
        const card = head.closest('[data-pbi-card]') as HTMLElement | null;
        const visualId = card?.getAttribute('data-pbi-card') || '';
        const vis = curPage.visuals.find((v) => v.id === visualId);
        if (!vis || !card) return;
        pe.preventDefault();
        pe.stopPropagation();
        const rect = card.getBoundingClientRect();
        activeDrag = {
          payload: { kind: 'card', visualId, title: vis.title },
          startX: pe.clientX,
          startY: pe.clientY,
          offsetX: pe.clientX - rect.left,
          offsetY: pe.clientY - rect.top,
          srcEl: card,
          srcWidth: rect.width,
          srcHeight: rect.height,
          dragging: false,
          ghost: null,
          placeholder: null,
          lastDropTarget: null,
          targetInsertIdx: -1,
          resizePendingSpan: null,
        };
      });
    });
    container.querySelectorAll('[data-pbi-kpi]').forEach((kpiEl) => {
      kpiEl.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0 || (pe.target as HTMLElement | null)?.closest('[data-pbi-kpi-editor], button, select, input')) return;
        const key = kpiEl.getAttribute('data-pbi-kpi') as KpiSlotKey | null;
        if (!key) return;
        pe.preventDefault();
        pe.stopPropagation();
        const el = kpiEl as HTMLElement;
        const rect = el.getBoundingClientRect();
        activeDrag = {
          payload: { kind: 'kpi', key, label: el.querySelector('.pbi-kpi-lbl')?.textContent || key },
          startX: pe.clientX,
          startY: pe.clientY,
          offsetX: pe.clientX - rect.left,
          offsetY: pe.clientY - rect.top,
          srcEl: el,
          srcWidth: rect.width,
          srcHeight: rect.height,
          dragging: false,
          ghost: null,
          placeholder: null,
          lastDropTarget: null,
          targetInsertIdx: -1,
          resizePendingSpan: null,
        };
      });
    });
    container.querySelectorAll('[data-pbi-resize]').forEach((handle) => {
      handle.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0) return;
        pe.preventDefault();
        pe.stopPropagation();
        const visualId = handle.getAttribute('data-pbi-resize') || '';
        const card = handle.closest('[data-pbi-card]') as HTMLElement | null;
        const vis = curPage.visuals.find((v) => v.id === visualId);
        const gridEl = container.querySelector('.pbi-visual-grid') as HTMLElement | null;
        if (!vis || !gridEl || !card) return;
        const startSpan = normalizeColSpan(vis.colSpan ?? vis.span);
        activeDrag = {
          payload: {
            kind: 'resize',
            visualId,
            startSpan,
            gridWidth: gridEl.getBoundingClientRect().width || 800,
          },
          startX: pe.clientX,
          startY: pe.clientY,
          offsetX: 0,
          offsetY: 0,
          srcEl: card,
          srcWidth: card.getBoundingClientRect().width,
          srcHeight: card.getBoundingClientRect().height,
          dragging: false,
          ghost: null,
          placeholder: null,
          lastDropTarget: null,
          targetInsertIdx: -1,
          resizePendingSpan: startSpan,
        };
      });
    });
    container.querySelectorAll('.pbi-field-row').forEach((pill) => {
      pill.addEventListener('pointerdown', (ev) => {
        const pe = ev as PointerEvent;
        if (pe.button !== 0 || (pe.target as HTMLElement | null)?.closest('button')) return;
        pe.preventDefault();
        pe.stopPropagation();
        activeDrag = {
          payload: {
            kind: 'field',
            colIndex: Number(pill.getAttribute('data-pbi-field-idx')),
            colName: pill.getAttribute('data-pbi-field-name') || '',
            colKind: (pill.getAttribute('data-pbi-field-kind') || 'category') as ColumnKind,
          },
          startX: pe.clientX,
          startY: pe.clientY,
          offsetX: 0,
          offsetY: 0,
          srcEl: pill as HTMLElement,
          srcWidth: 0,
          srcHeight: 0,
          dragging: false,
          ghost: null,
          placeholder: null,
          lastDropTarget: null,
          targetInsertIdx: -1,
          resizePendingSpan: null,
        };
      });
    });

    // Power Query Sub-View Bindings
    container.querySelector('#btn-pq-dedup')?.addEventListener('click', () => {
      pushHistory();
      state.pqSteps.push({ id: nextId('pq'), type: 'remove_duplicates', enabled: true });
      redraw();
    });
    container.querySelector('#btn-pq-trim')?.addEventListener('click', () => {
      pushHistory();
      state.pqSteps.push({ id: nextId('pq'), type: 'trim_whitespace', enabled: true });
      redraw();
    });
    container.querySelector('#btn-pq-fill')?.addEventListener('click', () => {
      pushHistory();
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
      pushHistory();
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
      if (cols.some((c) => c.toLowerCase() === newName.toLowerCase())) {
        state.copilotStatus = `Cột [${newName}] đã tồn tại — hãy đặt tên khác.`;
        redraw();
        return;
      }
      pushHistory();
      state.pqSteps.push({ id: nextId('pq'), type: 'calc_column', enabled: true, newName, formula });
      redraw();
    });
    container.querySelectorAll('[data-pq-toggle]').forEach((chk) => {
      chk.addEventListener('change', (ev) => {
        const id = chk.getAttribute('data-pq-toggle');
        const step = state.pqSteps.find((s) => s.id === id);
        if (step) {
          pushHistory();
          step.enabled = (ev.target as HTMLInputElement).checked;
          redraw();
        }
      });
    });
    container.querySelectorAll('[data-pq-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pushHistory();
        const id = btn.getAttribute('data-pq-del');
        state.pqSteps = state.pqSteps.filter((s) => s.id !== id);
        redraw();
      });
    });
    container.querySelector('#btn-pq-clear-all')?.addEventListener('click', () => {
      pushHistory();
      state.pqSteps = [];
      redraw();
    });
  };

  redraw();
}
