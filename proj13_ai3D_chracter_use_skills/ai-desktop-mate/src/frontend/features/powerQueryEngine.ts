export type ColumnKind = 'number' | 'date' | 'category' | 'text';
export type AggMode = 'sum' | 'avg' | 'count' | 'max' | 'min' | 'median' | 'distinct' | 'p90' | 'std';
export type TimeGranularity = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type PbiVisualType =
  | 'bar'
  | 'column'
  | 'area'
  | 'donut'
  | 'treemap'
  | 'trend'
  | 'waterfall'
  | 'gauge'
  | 'scatter'
  | 'matrix'
  | 'kpi'
  | 'pareto';
export type QuickFilterPreset =
  | 'none'
  | 'top10pct'
  | 'top20pct'
  | 'above_avg'
  | 'below_avg'
  | 'outliers_iqr'
  | 'clean_iqr'
  | 'positive'
  | 'non_empty';

export interface ColumnNumericStats {
  sum: number;
  avg: number;
  median: number;
  min: number;
  max: number;
  std: number;
  q1: number;
  q3: number;
  iqr: number;
  p80: number;
  p90: number;
  sorted: number[];
}

export interface QuickFilterConfig {
  searchText: string;
  preset: QuickFilterPreset;
  rangeCol: number;
  rangeMin: string;
  rangeMax: string;
  multiDimCol: number;
  multiValues: string[];
  multiExclude: boolean;
  fxExpr: string;
}

export interface ColumnSchema {
  index: number;
  name: string;
  kind: ColumnKind;
  isCalculated?: boolean;
  uniqueCount: number;
  sampleValues: string[];
}

export type PowerQueryStep =
  | { id: string; type: 'remove_duplicates'; enabled: boolean }
  | { id: string; type: 'trim_whitespace'; enabled: boolean }
  | {
      id: string;
      type: 'fill_missing';
      enabled: boolean;
      column: string;
      strategy: 'zero' | 'mean' | 'median' | 'na' | 'drop_row';
    }
  | {
      id: string;
      type: 'filter_rows';
      enabled: boolean;
      column: string;
      op: 'eq' | 'neq' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte' | 'not_empty';
      value: string;
    }
  | {
      id: string;
      type: 'calc_column';
      enabled: boolean;
      newName: string;
      formula: string;
    };

export interface TransformedDataset {
  columns: string[];
  rows: string[][];
  calculatedCols: Set<string>;
  stepStats: Array<{ stepId: string; rowsAfter: number; colsAfter: number; note: string }>;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  value: number;
  count: number;
  sma3?: number;
  isForecast?: boolean;
  lower?: number;
  upper?: number;
}

export interface TimeIntelligenceResult {
  points: TimeSeriesPoint[];
  forecastPoints: TimeSeriesPoint[];
  growthPct: number | null;
  growthLabel: string;
  r2: number | null;
  slope: number;
}

export interface PbiCopilotCommand {
  action: 'add_visual' | 'update_selected' | 'filter' | 'reset_filters' | 'calc_column' | 'forecast' | 'unknown';
  visualType?: PbiVisualType;
  metricCol?: string;
  dimCol?: string;
  xCol?: string;
  yCol?: string;
  agg?: AggMode;
  granularity?: TimeGranularity;
  forecastSteps?: number;
  topN?: number;
  filterCol?: string;
  filterVal?: string;
  quickPreset?: QuickFilterPreset;
  quickFx?: string;
  calcName?: string;
  calcFormula?: string;
  title?: string;
  explanation: string;
}

function percentileFromSorted(sorted: number[], pct: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * pct;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeAggregation(values: number[], rawLabels: string[], agg: AggMode): number {
  if (agg === 'distinct') {
    return new Set(rawLabels.map((s) => s.trim()).filter((s) => s !== '')).size;
  }
  if (agg === 'count') {
    return values.length > 0 ? values.length : rawLabels.length;
  }
  if (values.length === 0) return 0;
  if (agg === 'sum') return values.reduce((s, v) => s + v, 0);
  if (agg === 'avg') return values.reduce((s, v) => s + v, 0) / values.length;
  if (agg === 'max') return Math.max(...values);
  if (agg === 'min') return Math.min(...values);
  const sorted = values.slice().sort((a, b) => a - b);
  if (agg === 'median') return percentileFromSorted(sorted, 0.5);
  if (agg === 'p90') return percentileFromSorted(sorted, 0.9);
  // std (population standard deviation)
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function buildColumnStatsMap(columns: string[], rows: string[][]): Map<string, ColumnNumericStats> {
  const map = new Map<string, ColumnNumericStats>();
  for (let ci = 0; ci < columns.length; ci++) {
    const nums: number[] = [];
    for (const r of rows) {
      const n = parseNumberCell(r[ci]);
      if (n !== null) nums.push(n);
    }
    if (nums.length === 0) continue;
    const sorted = nums.slice().sort((a, b) => a - b);
    const sum = nums.reduce((s, v) => s + v, 0);
    const avg = sum / nums.length;
    const median = percentileFromSorted(sorted, 0.5);
    const q1 = percentileFromSorted(sorted, 0.25);
    const q3 = percentileFromSorted(sorted, 0.75);
    const iqr = q3 - q1;
    const p80 = percentileFromSorted(sorted, 0.8);
    const p90 = percentileFromSorted(sorted, 0.9);
    const variance = nums.reduce((s, v) => s + (v - avg) ** 2, 0) / nums.length;
    const std = Math.sqrt(variance);
    map.set(columns[ci].trim().toLowerCase(), {
      sum,
      avg,
      median,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      std,
      q1,
      q3,
      iqr,
      p80,
      p90,
      sorted,
    });
  }
  return map;
}

export function stripDiacritics(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function isDocumentExcerpt(fileType: string, columns: string[]) {
  return ['PDF','TEXT','IMAGE'].includes(fileType) || (fileType === 'DOCX' && columns[1] === 'Nội dung Word');
}

export function parseNumberCell(raw: string | undefined): number | null {
  // Đồng bộ với parse_cell_f64 trong bộ phân tích Rust, giữ nguyên đơn vị %.
  const text = String(raw ?? '').trim().replace(/^[$€₫]\s*/, '').replace(/(VND|USD|vnd|[%₫đ$€])$/, '').trim();
  const negative = /^\(.*\)$/.test(text);
  let s = (negative ? text.slice(1,-1) : text).replace(/[ \u00a0\u202f]/g,'');
  if (!s || (negative && /^[+-]/.test(s))) return null;
  const mantissa = s.replace(/^[+-]/,'').split(/[eE]/)[0];
  const comma = mantissa.lastIndexOf(','), dot = mantissa.lastIndexOf('.');
  const grouped = (str: string, sep: string) => {
    const [head, ...groups] = str.split(sep);
    return /^\d{1,3}$/.test(head) && head !== '0' && groups.every(t => /^\d{3}$/.test(t));
  };
  if (comma >= 0 && dot >= 0) {
    const sep = comma > dot ? '.' : ',';
    if (!grouped(mantissa.slice(0, Math.max(dot,comma)),sep)) return null;
    s = s.split(sep).join('').replace(',','.');
  } else if (comma >= 0) {
    s = grouped(mantissa, ',') ? s.replace(/,/g,'') : s.replace(',','.');
  } else if (dot !== mantissa.indexOf('.') && grouped(mantissa,'.')) {
    s = s.replace(/\./g,'');
  }
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

export function parseDateCell(raw: string | undefined): Date | null {
  const s = String(raw ?? '').trim();
  if (!s || /^\d+$/.test(s)) return null;

  // YYYY-MM-DD or YYYY/MM/DD (optional time part)
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
        return dt;
      }
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s].*)?$/);
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const y = Number(m[3]);
    let d = first;
    let mo = second;
    if (second > 12 && first <= 12) {
      mo = first;
      d = second;
    }
    if (y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
        return dt;
      }
    }
    return null;
  }

  // YYYY-MM or YYYY/MM
  m = s.match(/^(\d{4})[-/](\d{1,2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    if (y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12) {
      return new Date(Date.UTC(y, mo - 1, 1));
    }
  }

  return null;
}

export function detectDatasetSchema(
  columns: string[],
  rows: string[][],
  calculatedCols?: Set<string>
): ColumnSchema[] {
  const sampleSlice = rows.slice(0, 300);
  return columns.map((name, index) => {
    let nonEmpty = 0;
    let numHits = 0;
    let dateHits = 0;
    const uniq = new Set<string>();
    const samples: string[] = [];

    for (const r of sampleSlice) {
      const v = String(r[index] ?? '').trim();
      if (!v) continue;
      nonEmpty++;
      if (!uniq.has(v) && samples.length < 6) samples.push(v);
      uniq.add(v);
      if (parseNumberCell(v) !== null) numHits++;
      else if (parseDateCell(v) !== null) dateHits++;
    }

    let kind: ColumnKind = 'text';
    if (nonEmpty > 0) {
      if (numHits / nonEmpty >= 0.7) kind = 'number';
      else if (dateHits / nonEmpty >= 0.65) kind = 'date';
      else if (uniq.size >= 2 && uniq.size <= 45) kind = 'category';
      else if (uniq.size <= 1) kind = 'category';
    } else {
      kind = 'category';
    }

    return {
      index,
      name,
      kind,
      isCalculated: calculatedCols?.has(name) ?? false,
      uniqueCount: uniq.size,
      sampleValues: samples,
    };
  });
}

// ============================================================================
// SAFE RECURSIVE-DESCENT DAX-LITE FORMULA EVALUATOR (ZERO EVAL)
// ============================================================================
type Token =
  | { kind: 'num'; val: number }
  | { kind: 'ident'; val: string }
  | { kind: 'op'; val: string }
  | { kind: 'paren'; val: '(' | ')' }
  | { kind: 'comma' };

function tokenizeFormula(expr: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  const n = expr.length;
  while (i < n) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', val: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma' });
      i++;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
      tokens.push({ kind: 'op', val: two });
      i += 2;
      continue;
    }
    if ('+-*/><='.includes(ch)) {
      tokens.push({ kind: 'op', val: ch === '=' ? '==' : ch });
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < n && /[0-9.]/.test(expr[j])) j++;
      const num = Number(expr.slice(i, j));
      if (!Number.isFinite(num)) return null;
      tokens.push({ kind: 'num', val: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Z0-9_]/.test(expr[j])) j++;
      tokens.push({ kind: 'ident', val: expr.slice(i, j).toUpperCase() });
      i = j;
      continue;
    }
    return null;
  }
  return tokens;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function evaluateDaxFormula(
  formula: string,
  row: string[],
  columns: string[],
  statsMap?: Map<string, ColumnNumericStats>
): number | null {
  let expr = String(formula || '').trim();
  if (!expr) return null;

  // Map column names (longer first) to numeric row values
  const colPairs = columns
    .map((name, idx) => ({ name, idx }))
    .filter((c) => c.name.trim().length > 0)
    .sort((a, b) => b.name.length - a.name.length);

  // 0) Expand whole-column DAX functions BEFORE individual [Col] substitution
  const colFnRe =
    /(COL_SUM|COL_AVG|COL_MEDIAN|COL_MIN|COL_MAX|COL_STD|PCT_OF_TOTAL|ZSCORE|RANK_PCT)\(\s*(?:\[([^\]]+)\]|([a-zA-Z_][a-zA-Z0-9_]*))\s*\)/gi;
  expr = expr.replace(colFnRe, (_, rawFn: string, bracketCol?: string, plainCol?: string) => {
    const fn = rawFn.toUpperCase();
    const target = (bracketCol ?? plainCol ?? '').trim().toLowerCase();
    const match = colPairs.find((c) => c.name.trim().toLowerCase() === target);
    if (!match) return 'NaN';
    const st = statsMap?.get(target);
    const cellNum = parseNumberCell(row[match.idx]);

    if (fn === 'COL_SUM') return String(st?.sum ?? 0);
    if (fn === 'COL_AVG') return String(st?.avg ?? 0);
    if (fn === 'COL_MEDIAN') return String(st?.median ?? 0);
    if (fn === 'COL_MIN') return String(st?.min ?? 0);
    if (fn === 'COL_MAX') return String(st?.max ?? 0);
    if (fn === 'COL_STD') return String(st?.std ?? 0);
    if (fn === 'PCT_OF_TOTAL') {
      if (!st || st.sum === 0 || cellNum === null) return '0';
      return String((cellNum / st.sum) * 100);
    }
    if (fn === 'ZSCORE') {
      if (!st || st.std === 0 || cellNum === null) return '0';
      return String((cellNum - st.avg) / st.std);
    }
    if (fn === 'RANK_PCT') {
      if (!st || st.sorted.length === 0 || cellNum === null) return '0';
      let leCount = 0;
      for (const v of st.sorted) {
        if (v <= cellNum) leCount++;
        else break;
      }
      return String((leCount / st.sorted.length) * 100);
    }
    return '0';
  });

  if (expr.includes('NaN')) return null;

  // 1) Replace bracketed column references [Col Name]
  expr = expr.replace(/\[([^\]]+)\]/g, (_, inner: string) => {
    const target = inner.trim().toLowerCase();
    const match = colPairs.find((c) => c.name.trim().toLowerCase() === target);
    if (!match) return 'NaN';
    const num = parseNumberCell(row[match.idx]);
    return num === null ? '0' : String(num);
  });

  if (expr.includes('NaN')) return null;

  // 2) Replace unbracketed exact identifier column names (excluding reserved functions)
  const reserved = new Set([
    'ABS',
    'ROUND',
    'FLOOR',
    'CEIL',
    'SQRT',
    'POW',
    'LOG',
    'MOD',
    'SIGN',
    'CLAMP',
    'DIVIDE',
    'SAFE_DIV',
    'MIN',
    'MAX',
    'IF',
    'AND',
    'OR',
    'NOT',
    'BETWEEN',
    'COALESCE',
  ]);
  for (const c of colPairs) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c.name)) continue;
    if (reserved.has(c.name.toUpperCase())) continue;
    const re = new RegExp(`\\b${escapeRegExp(c.name)}\\b`, 'g');
    if (re.test(expr)) {
      const num = parseNumberCell(row[c.idx]);
      const valStr = num === null ? '0' : String(num);
      expr = expr.replace(re, valStr);
    }
  }

  const tokens = tokenizeFormula(expr);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseComparison = (): number | null => {
    let left = parseAddSub();
    if (left === null) return null;
    while (
      peek()?.kind === 'op' &&
      ['>', '>=', '<', '<=', '==', '!='].includes((peek() as { kind: 'op'; val: string }).val)
    ) {
      const op = (consume() as { kind: 'op'; val: string }).val;
      const right = parseAddSub();
      if (right === null) return null;
      if (op === '>') left = left > right ? 1 : 0;
      else if (op === '>=') left = left >= right ? 1 : 0;
      else if (op === '<') left = left < right ? 1 : 0;
      else if (op === '<=') left = left <= right ? 1 : 0;
      else if (op === '==') left = left === right ? 1 : 0;
      else if (op === '!=') left = left !== right ? 1 : 0;
    }
    return left;
  };

  const parseAddSub = (): number | null => {
    let left = parseMulDiv();
    if (left === null) return null;
    while (peek()?.kind === 'op' && (peek() as { kind: 'op'; val: string }).val.match(/^[+-]$/)) {
      const op = (consume() as { kind: 'op'; val: string }).val;
      const right = parseMulDiv();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number | null => {
    let left = parseUnary();
    if (left === null) return null;
    while (peek()?.kind === 'op' && (peek() as { kind: 'op'; val: string }).val.match(/^[*/]$/)) {
      const op = (consume() as { kind: 'op'; val: string }).val;
      const right = parseUnary();
      if (right === null) return null;
      if (op === '*') left = left * right;
      else {
        if (right === 0) return null;
        left = left / right;
      }
    }
    return left;
  };

  const parseUnary = (): number | null => {
    const t = peek();
    if (t?.kind === 'op' && (t.val === '-' || t.val === '+')) {
      consume();
      const inner = parseUnary();
      if (inner === null) return null;
      return t.val === '-' ? -inner : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const t = peek();
    if (!t) return null;
    if (t.kind === 'num') {
      consume();
      return t.val;
    }
    if (t.kind === 'paren' && t.val === '(') {
      consume();
      const val = parseComparison();
      const close = peek();
      if (close?.kind !== 'paren' || close.val !== ')') return null;
      consume();
      return val;
    }
    if (t.kind === 'ident') {
      const fn = t.val;
      consume();
      const open = peek();
      if (open?.kind !== 'paren' || open.val !== '(') return null;
      consume();
      const args: number[] = [];
      const firstArgTok = peek();
      if (!(firstArgTok?.kind === 'paren' && firstArgTok.val === ')')) {
        while (true) {
          const arg = parseComparison();
          if (arg === null) return null;
          args.push(arg);
          if (peek()?.kind === 'comma') {
            consume();
            continue;
          }
          break;
        }
      }
      const close = peek();
      if (close?.kind !== 'paren' || close.val !== ')') return null;
      consume();

      if (fn === 'ABS' && args.length === 1) return Math.abs(args[0]);
      if (fn === 'ROUND' && (args.length === 1 || args.length === 2)) {
        const d = args.length === 2 ? Math.max(0, Math.min(8, Math.round(args[1]))) : 0;
        const factor = Math.pow(10, d);
        return Math.round(args[0] * factor) / factor;
      }
      if (fn === 'FLOOR' && args.length === 1) return Math.floor(args[0]);
      if (fn === 'CEIL' && args.length === 1) return Math.ceil(args[0]);
      if (fn === 'SQRT' && args.length === 1) return args[0] < 0 ? null : Math.sqrt(args[0]);
      if (fn === 'POW' && args.length === 2) return Math.pow(args[0], args[1]);
      if (fn === 'LOG' && args.length === 1) return args[0] <= 0 ? null : Math.log(args[0]);
      if (fn === 'MOD' && args.length === 2) return args[1] === 0 ? null : args[0] % args[1];
      if (fn === 'SIGN' && args.length === 1) return Math.sign(args[0]);
      if (fn === 'CLAMP' && args.length === 3) {
        const lo = Math.min(args[1], args[2]);
        const hi = Math.max(args[1], args[2]);
        return Math.max(lo, Math.min(hi, args[0]));
      }
      if ((fn === 'DIVIDE' || fn === 'SAFE_DIV') && (args.length === 2 || args.length === 3)) {
        const fallback = args.length === 3 ? args[2] : 0;
        return args[1] === 0 ? fallback : args[0] / args[1];
      }
      if (fn === 'MIN' && args.length >= 1) return Math.min(...args);
      if (fn === 'MAX' && args.length >= 1) return Math.max(...args);
      if (fn === 'IF' && args.length === 3) return args[0] !== 0 ? args[1] : args[2];
      if (fn === 'AND' && args.length >= 1) return args.every((v) => v !== 0) ? 1 : 0;
      if (fn === 'OR' && args.length >= 1) return args.some((v) => v !== 0) ? 1 : 0;
      if (fn === 'NOT' && args.length === 1) return args[0] === 0 ? 1 : 0;
      if (fn === 'BETWEEN' && args.length === 3) {
        const lo = Math.min(args[1], args[2]);
        const hi = Math.max(args[1], args[2]);
        return args[0] >= lo && args[0] <= hi ? 1 : 0;
      }
      if (fn === 'COALESCE' && args.length >= 1) {
        const found = args.find((v) => v !== 0);
        return found !== undefined ? found : 0;
      }
      return null;
    }
    return null;
  };

  const result = parseComparison();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

// ============================================================================
// POWER QUERY MINI PIPELINE
// ============================================================================
export function applyPowerQueryPipeline(
  baseColumns: string[],
  baseRows: string[][],
  steps: PowerQueryStep[]
): TransformedDataset {
  let columns = baseColumns.slice();
  let rows = baseRows.map((r) => r.slice());
  const calculatedCols = new Set<string>();
  const stepStats: Array<{ stepId: string; rowsAfter: number; colsAfter: number; note: string }> = [];

  for (const step of steps) {
    if (!step.enabled) {
      stepStats.push({
        stepId: step.id,
        rowsAfter: rows.length,
        colsAfter: columns.length,
        note: 'Đang tạm tắt',
      });
      continue;
    }

    if (step.type === 'remove_duplicates') {
      const before = rows.length;
      const seen = new Set<string>();
      rows = rows.filter((r) => {
        const key = r.map((c) => String(c ?? '')).join('\u0001');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const removed = before - rows.length;
      stepStats.push({
        stepId: step.id,
        rowsAfter: rows.length,
        colsAfter: columns.length,
        note: removed > 0 ? `-${removed} dòng trùng` : 'Không có dòng trùng',
      });
    } else if (step.type === 'trim_whitespace') {
      let trimmedCells = 0;
      rows = rows.map((r) =>
        r.map((cell) => {
          const orig = String(cell ?? '');
          const next = orig.trim().replace(/\s{2,}/g, ' ');
          if (next !== orig) trimmedCells++;
          return next;
        })
      );
      stepStats.push({
        stepId: step.id,
        rowsAfter: rows.length,
        colsAfter: columns.length,
        note: trimmedCells > 0 ? `Chuẩn hóa ${trimmedCells} ô` : 'Dữ liệu đã gọn',
      });
    } else if (step.type === 'fill_missing') {
      const targetIndices =
        step.column === '__ALL__'
          ? columns.map((_, idx) => idx)
          : [columns.indexOf(step.column)].filter((i) => i >= 0);

      if (targetIndices.length === 0) {
        stepStats.push({
          stepId: step.id,
          rowsAfter: rows.length,
          colsAfter: columns.length,
          note: 'Không tìm thấy cột',
        });
        continue;
      }

      if (step.strategy === 'drop_row') {
        const before = rows.length;
        rows = rows.filter((r) => targetIndices.every((ci) => String(r[ci] ?? '').trim() !== ''));
        stepStats.push({
          stepId: step.id,
          rowsAfter: rows.length,
          colsAfter: columns.length,
          note: `Xóa ${before - rows.length} dòng thiếu`,
        });
      } else {
        const fillMap = new Map<number, string>();
        for (const ci of targetIndices) {
          if (step.strategy === 'zero') {
            fillMap.set(ci, '0');
          } else if (step.strategy === 'na') {
            fillMap.set(ci, 'N/A');
          } else {
            const nums = rows
              .map((r) => parseNumberCell(r[ci]))
              .filter((v): v is number => v !== null)
              .sort((a, b) => a - b);
            if (nums.length === 0) {
              fillMap.set(ci, '0');
            } else if (step.strategy === 'mean') {
              const avg = nums.reduce((s, v) => s + v, 0) / nums.length;
              fillMap.set(ci, String(Math.round(avg * 100) / 100));
            } else {
              const mid = Math.floor(nums.length / 2);
              const med = nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
              fillMap.set(ci, String(Math.round(med * 100) / 100));
            }
          }
        }
        let filled = 0;
        rows = rows.map((r) => {
          const copy = r.slice();
          for (const ci of targetIndices) {
            if (String(copy[ci] ?? '').trim() === '') {
              copy[ci] = fillMap.get(ci) ?? '0';
              filled++;
            }
          }
          return copy;
        });
        stepStats.push({
          stepId: step.id,
          rowsAfter: rows.length,
          colsAfter: columns.length,
          note: `Điền ${filled} ô thiếu (${step.strategy})`,
        });
      }
    } else if (step.type === 'filter_rows') {
      const ci = columns.indexOf(step.column);
      if (ci < 0) {
        stepStats.push({
          stepId: step.id,
          rowsAfter: rows.length,
          colsAfter: columns.length,
          note: 'Không tìm thấy cột',
        });
        continue;
      }
      const before = rows.length;
      const targetRaw = String(step.value ?? '').trim();
      const targetLow = stripDiacritics(targetRaw);
      const targetNum = parseNumberCell(targetRaw);

      rows = rows.filter((r) => {
        const cell = String(r[ci] ?? '').trim();
        if (step.op === 'not_empty') return cell !== '';
        if (step.op === 'eq') return stripDiacritics(cell) === targetLow;
        if (step.op === 'neq') return stripDiacritics(cell) !== targetLow;
        if (step.op === 'contains') return stripDiacritics(cell).includes(targetLow);
        const cellNum = parseNumberCell(cell);
        if (cellNum === null || targetNum === null) return false;
        if (step.op === 'gt') return cellNum > targetNum;
        if (step.op === 'gte') return cellNum >= targetNum;
        if (step.op === 'lt') return cellNum < targetNum;
        if (step.op === 'lte') return cellNum <= targetNum;
        return true;
      });
      stepStats.push({
        stepId: step.id,
        rowsAfter: rows.length,
        colsAfter: columns.length,
        note: `Giữ ${rows.length}/${before} dòng`,
      });
    } else if (step.type === 'calc_column') {
      const cleanName = step.newName.trim() || `Calc_${columns.length + 1}`;
      const existingIdx = columns.indexOf(cleanName);
      const statsMap = buildColumnStatsMap(columns, rows);
      let validCount = 0;
      const computedVals = rows.map((r) => {
        const v = evaluateDaxFormula(step.formula, r, columns, statsMap);
        if (v === null) return '';
        validCount++;
        const rounded = Math.round(v * 10000) / 10000;
        return String(rounded);
      });
      if (existingIdx >= 0) {
        rows = rows.map((r, ri) => {
          const copy = r.slice();
          copy[existingIdx] = computedVals[ri];
          return copy;
        });
      } else {
        columns = [...columns, cleanName];
        rows = rows.map((r, ri) => [...r, computedVals[ri]]);
      }
      calculatedCols.add(cleanName);
      stepStats.push({
        stepId: step.id,
        rowsAfter: rows.length,
        colsAfter: columns.length,
        note: `+Cột [${cleanName}] (${validCount} giá trị)`,
      });
    }
  }

  return { columns, rows, calculatedCols, stepStats };
}

// ============================================================================
// TIME-INTELLIGENCE & OLS FORECASTING
// ============================================================================
function getIsoWeekKey(d: Date): { key: string; label: string } {
  const temp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const w = String(weekNo).padStart(2, '0');
  const yr = temp.getUTCFullYear();
  return { key: `${yr}-W${w}`, label: `W${w}/${String(yr).slice(-2)}` };
}

function formatBucketKey(d: Date, gran: TimeGranularity): { key: string; label: string } {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  if (gran === 'day') return { key: `${y}-${m}-${day}`, label: `${day}/${m}` };
  if (gran === 'week') return getIsoWeekKey(d);
  if (gran === 'month') return { key: `${y}-${m}`, label: `${m}/${y}` };
  if (gran === 'quarter') {
    const q = Math.floor(d.getUTCMonth() / 3) + 1;
    return { key: `${y}-Q${q}`, label: `Q${q}/${y}` };
  }
  return { key: `${y}`, label: `${y}` };
}

function nextPeriodLabels(lastKey: string, gran: TimeGranularity, steps: number): Array<{ key: string; label: string }> {
  const out: Array<{ key: string; label: string }> = [];
  if (gran === 'year') {
    let y = Number(lastKey) || new Date().getUTCFullYear();
    for (let s = 1; s <= steps; s++) {
      y += 1;
      out.push({ key: `${y}`, label: `${y}*` });
    }
    return out;
  }
  if (gran === 'quarter') {
    const m = lastKey.match(/^(\d{4})-Q(\d)$/);
    let y = m ? Number(m[1]) : new Date().getUTCFullYear();
    let q = m ? Number(m[2]) : 1;
    for (let s = 1; s <= steps; s++) {
      q += 1;
      if (q > 4) {
        q = 1;
        y += 1;
      }
      out.push({ key: `${y}-Q${q}`, label: `Q${q}/${y}*` });
    }
    return out;
  }
  if (gran === 'month') {
    const m = lastKey.match(/^(\d{4})-(\d{2})$/);
    let y = m ? Number(m[1]) : new Date().getUTCFullYear();
    let mo = m ? Number(m[2]) : 1;
    for (let s = 1; s <= steps; s++) {
      mo += 1;
      if (mo > 12) {
        mo = 1;
        y += 1;
      }
      const mm = String(mo).padStart(2, '0');
      out.push({ key: `${y}-${mm}`, label: `${mm}/${y}*` });
    }
    return out;
  }
  if (gran === 'day') {
    const dt = parseDateCell(lastKey) || new Date();
    for (let s = 1; s <= steps; s++) {
      const next = new Date(dt.getTime() + s * 86400000);
      const b = formatBucketKey(next, 'day');
      out.push({ key: b.key, label: `${b.label}*` });
    }
    return out;
  }
  const match = lastKey.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return out;
  const first = new Date(Date.UTC(Number(match[1]), 0, 4));
  const monday = first.getTime() - ((first.getUTCDay() || 7) - 1) * 86400000;
  for (let i = 1; i <= steps; i++) {
    const period = getIsoWeekKey(new Date(monday + (Number(match[2])-1+i)*604800000));
    out.push({key:period.key,label:period.label+'*'});
  }
  return out;
}

export function computeTimeIntelligence(
  rows: string[][],
  dateColIdx: number,
  metricColIdx: number,
  agg: AggMode,
  granularity: TimeGranularity,
  dateFrom: string,
  dateTo: string,
  forecastSteps: number
): TimeIntelligenceResult {
  const fromDt = dateFrom ? parseDateCell(dateFrom) : null;
  const toDt = dateTo ? parseDateCell(dateTo) : null;

  interface Acc {
    label: string;
    vals: number[];
    raws: string[];
  }

  const buckets = new Map<string, Acc>();

  if (dateColIdx >= 0) {
    for (const r of rows) {
      const dt = parseDateCell(r[dateColIdx]);
      if (!dt) continue;
      if (fromDt && dt.getTime() < fromDt.getTime()) continue;
      if (toDt && dt.getTime() > toDt.getTime()) continue;

      const rawLabel = String(r[metricColIdx >= 0 ? metricColIdx : dateColIdx] ?? '').trim();
      const v = metricColIdx >= 0 ? parseNumberCell(r[metricColIdx]) : 1;
      if (metricColIdx >= 0 && v === null && agg !== 'count' && agg !== 'distinct') continue;
      const num = v ?? 1;

      const { key, label } = formatBucketKey(dt, granularity);
      let b = buckets.get(key);
      if (!b) {
        b = { label, vals: [], raws: [] };
        buckets.set(key, b);
      }
      b.vals.push(num);
      b.raws.push(rawLabel);
    }
  } else {
    // Sequence bucket fallback when dataset has no Date column
    const chunkCount = Math.min(24, Math.max(4, Math.ceil(rows.length / Math.max(1, Math.ceil(rows.length / 18)))));
    const step = Math.max(1, Math.ceil(rows.length / chunkCount));
    for (let i = 0; i < rows.length; i += step) {
      const slice = rows.slice(i, i + step);
      const bKey = String(Math.floor(i / step) + 1).padStart(3, '0');
      const acc: Acc = { label: `#${i + 1}`, vals: [], raws: [] };
      for (const r of slice) {
        const rawLabel = String(r[metricColIdx >= 0 ? metricColIdx : 0] ?? '').trim();
        const v = metricColIdx >= 0 ? parseNumberCell(r[metricColIdx]) : 1;
        if (metricColIdx >= 0 && v === null && agg !== 'count' && agg !== 'distinct') continue;
        acc.vals.push(v ?? 1);
        acc.raws.push(rawLabel);
      }
      if (acc.vals.length > 0) buckets.set(bKey, acc);
    }
  }

  const sortedKeys = [...buckets.keys()].sort((a, b) => a.localeCompare(b));
  const points: TimeSeriesPoint[] = sortedKeys.map((key) => {
    const b = buckets.get(key)!;
    return {
      key,
      label: b.label,
      value: computeAggregation(b.vals, b.raws, agg),
      count: b.vals.length,
    };
  });

  // Compute SMA-3
  for (let i = 0; i < points.length; i++) {
    const start = Math.max(0, i - 2);
    const win = points.slice(start, i + 1);
    points[i].sma3 = win.reduce((s, p) => s + p.value, 0) / win.length;
  }

  // Growth rate vs previous period
  const growthLabelMap: Record<TimeGranularity, string> = {
    day: 'DoD',
    week: 'WoW',
    month: 'MoM',
    quarter: 'QoQ',
    year: 'YoY',
  };
  let growthPct: number | null = null;
  // Thứ tự nhập tệp không chứng minh các nhóm là những kỳ liên tiếp.
  const adjacent = (i: number) => dateColIdx >= 0 && i > 0 &&
    nextPeriodLabels(points[i-1].key,granularity,1)[0]?.key === points[i].key;
  if (adjacent(points.length - 1)) {
    const prev = points[points.length - 2].value;
    const curr = points[points.length - 1].value;
    if (prev !== 0) {
      growthPct = ((curr - prev) / Math.abs(prev)) * 100;
    }
  }

  // OLS Linear Regression + 95% confidence band
  let r2: number | null = null;
  let slope = 0;
  const forecastPoints: TimeSeriesPoint[] = [];

  if (points.length >= 3 && points.every((_,i)=>i === 0 || adjacent(i))) {
    const n = points.length;
    const meanX = (n - 1) / 2;
    const meanY = points.reduce((s, p) => s + p.value, 0) / n;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < n; i++) {
      const dx = i - meanX;
      const dy = points[i].value - meanY;
      sxx += dx * dx;
      sxy += dx * dy;
      syy += dy * dy;
    }
    slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = meanY - slope * meanX;

    let sse = 0;
    for (let i = 0; i < n; i++) {
      const pred = intercept + slope * i;
      const err = points[i].value - pred;
      sse += err * err;
    }
    r2 = syy > 0 ? Math.max(0, Math.min(1, 1 - sse / syy)) : 1;

    if (forecastSteps > 0) {
      const dof = Math.max(1, n - 2);
      const se = Math.sqrt(sse / dof);
      const lastKey = points[points.length - 1].key;
      const futureMeta = nextPeriodLabels(lastKey, granularity, forecastSteps);

      for (let s = 1; s <= forecastSteps; s++) {
        const x = n - 1 + s;
        const pred = intercept + slope * x;
        const dx = x - meanX;
        const margin = 1.96 * se * Math.sqrt(1 + 1 / n + (sxx > 0 ? (dx * dx) / sxx : 0));
        forecastPoints.push({
          key: futureMeta[s - 1].key,
          label: futureMeta[s - 1].label,
          value: pred,
          count: 0,
          isForecast: true,
          lower: pred - margin,
          upper: pred + margin,
        });
      }
    }
  }

  return {
    points,
    forecastPoints,
    growthPct,
    growthLabel: dateColIdx >= 0 ? growthLabelMap[granularity] : 'Chưa có cột ngày',
    r2,
    slope,
  };
}

// ============================================================================
// QUICK FILTER ENGINE (PRESETS, MULTI-CHIP, RANGE, FX FORMULA)
// ============================================================================
export function createEmptyQuickFilter(multiDimCol = -1, rangeCol = -1): QuickFilterConfig {
  return {
    searchText: '',
    preset: 'none',
    rangeCol,
    rangeMin: '',
    rangeMax: '',
    multiDimCol,
    multiValues: [],
    multiExclude: false,
    fxExpr: '',
  };
}

export function applyQuickFilters(
  rows: string[][],
  columns: string[],
  primaryMetricCol: number,
  cfg: QuickFilterConfig,
  statsMap?: Map<string, ColumnNumericStats>
): { rows: string[][]; activeCount: number; fxError: string | null } {
  let out = rows;
  let activeCount = 0;
  let fxError: string | null = null;
  const stats = statsMap ?? buildColumnStatsMap(columns, rows);

  const q = stripDiacritics(cfg.searchText || '').trim();
  if (q) {
    activeCount++;
    out = out.filter((r) => r.some((cell) => stripDiacritics(String(cell ?? '')).includes(q)));
  }

  if (cfg.preset && cfg.preset !== 'none') {
    activeCount++;
    if (cfg.preset === 'non_empty') {
      out = out.filter((r) => r.every((cell) => String(cell ?? '').trim() !== ''));
    } else if (primaryMetricCol >= 0 && primaryMetricCol < columns.length) {
      const colKey = columns[primaryMetricCol].trim().toLowerCase();
      const st = stats.get(colKey);
      if (st) {
        const lowerFence = st.q1 - 1.5 * st.iqr;
        const upperFence = st.q3 + 1.5 * st.iqr;
        out = out.filter((r) => {
          const val = parseNumberCell(r[primaryMetricCol]);
          if (val === null) return false;
          switch (cfg.preset) {
            case 'top10pct':
              return val >= st.p90;
            case 'top20pct':
              return val >= st.p80;
            case 'above_avg':
              return val > st.avg;
            case 'below_avg':
              return val < st.avg;
            case 'outliers_iqr':
              return val < lowerFence || val > upperFence;
            case 'clean_iqr':
              return val >= lowerFence && val <= upperFence;
            case 'positive':
              return val > 0;
            default:
              return true;
          }
        });
      }
    }
  }

  if (cfg.rangeCol >= 0 && cfg.rangeCol < columns.length) {
    const minVal = cfg.rangeMin.trim() !== '' ? Number(cfg.rangeMin) : null;
    const maxVal = cfg.rangeMax.trim() !== '' ? Number(cfg.rangeMax) : null;
    const hasMin = minVal !== null && Number.isFinite(minVal);
    const hasMax = maxVal !== null && Number.isFinite(maxVal);
    if (hasMin || hasMax) {
      activeCount++;
      out = out.filter((r) => {
        const v = parseNumberCell(r[cfg.rangeCol]);
        if (v === null) return false;
        if (hasMin && v < (minVal as number)) return false;
        if (hasMax && v > (maxVal as number)) return false;
        return true;
      });
    }
  }

  if (cfg.multiDimCol >= 0 && cfg.multiDimCol < columns.length && cfg.multiValues.length > 0) {
    activeCount++;
    const selectedSet = new Set(cfg.multiValues);
    out = out.filter((r) => {
      const val = String(r[cfg.multiDimCol] ?? '').trim() || '(Trống)';
      const hit = selectedSet.has(val);
      return cfg.multiExclude ? !hit : hit;
    });
  }

  const fx = (cfg.fxExpr || '').trim();
  if (fx) {
    // Validate expression syntax/column references on synthetic probe row before filtering
    const probeRow = columns.map(() => '1');
    const probeVal = evaluateDaxFormula(fx, probeRow, columns, stats);
    if (probeVal === null) {
      fxError = 'Công thức fx chưa hợp lệ hoặc sai tên cột (vd: [Revenue] > COL_AVG([Revenue])).';
    } else {
      activeCount++;
      out = out.filter((r) => {
        const res = evaluateDaxFormula(fx, r, columns, stats);
        return res !== null && res !== 0;
      });
    }
  }

  return { rows: out, activeCount, fxError };
}

// ============================================================================
// NATURAL LANGUAGE -> LIVE VISUAL COPILOT PARSER
// ============================================================================
function matchColumnByText(normPrompt: string, candidates: ColumnSchema[]): ColumnSchema | undefined {
  let best: { col: ColumnSchema; score: number } | null = null;
  const promptTokens = new Set(normPrompt.split(/[^a-z0-9_]+/).filter((t) => t.length >= 2));

  for (const col of candidates) {
    const normName = stripDiacritics(col.name).replace(/_/g, ' ').trim();
    const normRaw = stripDiacritics(col.name).trim();
    let score = 0;
    if (normName && normPrompt.includes(normName)) {
      score += 100 + normName.length;
    } else if (normRaw && normPrompt.includes(normRaw)) {
      score += 95 + normRaw.length;
    } else {
      const colTokens = normName.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
      let hits = 0;
      for (const ct of colTokens) {
        if (promptTokens.has(ct)) hits++;
      }
      if (hits > 0) score += hits * 35;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { col, score };
    }
  }
  return best?.col;
}

export function parseNaturalLanguageVisualCommand(
  input: string,
  schema: ColumnSchema[],
  rows: string[][]
): PbiCopilotCommand {
  const raw = String(input || '').trim();
  if (!raw) {
    return { action: 'unknown', explanation: 'Chưa nhập câu lệnh cho Power BI Copilot.' };
  }

  // 1) Try JSON spec directly (from AI chat or pasted JSON)
  const jsonMatch = raw.match(/```json\s*([\s\S]*?)```/i) || raw.match(/(\{[\s\S]*\})/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]) as Partial<PbiCopilotCommand>;
      if (parsed && typeof parsed === 'object' && parsed.action) {
        return {
          action: parsed.action,
          visualType: parsed.visualType,
          metricCol: parsed.metricCol,
          dimCol: parsed.dimCol,
          xCol: parsed.xCol,
          yCol: parsed.yCol,
          agg: parsed.agg,
          granularity: parsed.granularity,
          forecastSteps: parsed.forecastSteps,
          topN: parsed.topN,
          filterCol: parsed.filterCol,
          filterVal: parsed.filterVal,
          quickPreset: parsed.quickPreset,
          quickFx: parsed.quickFx,
          calcName: parsed.calcName,
          calcFormula: parsed.calcFormula,
          title: parsed.title,
          explanation: parsed.explanation || 'Đã áp dụng JSON Spec từ AI Copilot.',
        };
      }
    } catch {
      // Fall through to natural language parser
    }
  }

  const norm = stripDiacritics(raw);

  // 2) Reset filters command
  if (/(xoa bo loc|bo tat ca loc|reset filter|clear filter|tat ca du lieu)/.test(norm)) {
    return {
      action: 'reset_filters',
      explanation: 'Đã xóa toàn bộ Slicer và Cross-Filter.',
    };
  }

  // 3) Calculated column command: "tao cot LoiNhuan = [DoanhThu] - [ChiPhi]"
  const calcMatch = raw.match(/(?:tạo\s+cột|tao\s+cot|cột\s+mới|cot\s+moi|calc)\s+([^\s=]+)\s*=\s*(.+)$/i);
  if (calcMatch) {
    return {
      action: 'calc_column',
      calcName: calcMatch[1].replace(/^\[|\]$/g, '').trim(),
      calcFormula: calcMatch[2].trim(),
      explanation: `Tạo cột tính toán [${calcMatch[1].trim()}] = ${calcMatch[2].trim()}`,
    };
  }

  // 4) Detect visual type
  let visualType: PbiVisualType | undefined;
  if (/(treemap|tree map|ban do cay|o vuong)/.test(norm)) visualType = 'treemap';
  else if (/(waterfall|thac nuoc|dong gop)/.test(norm)) visualType = 'waterfall';
  else if (/(gauge|dong ho|muc tieu|target)/.test(norm)) visualType = 'gauge';
  else if (/(area|bieu do mien|vung)/.test(norm)) visualType = 'area';
  else if (/(pareto|80\/20|tich luy)/.test(norm) && !/top\s*20\s*%/.test(norm)) visualType = 'pareto';
  else if (/(scatter|phan tan|tuong quan)/.test(norm)) visualType = 'scatter';
  else if (/(donut|tron|pie|ty trong|phan bo)/.test(norm)) visualType = 'donut';
  else if (/(trend|duong|line|xu huong|theo thoi gian|du bao|forecast)/.test(norm)) visualType = 'trend';
  else if (/(column|cot dung)/.test(norm)) visualType = 'column';
  else if (/(bar|cot ngang|xep hang|top\s*\d+)/.test(norm)) visualType = 'bar';
  else if (/(matrix|ma tran|leaderboard|bang xep hang)/.test(norm)) visualType = 'matrix';
  else if (/(kpi|the so|chi so chinh)/.test(norm)) visualType = 'kpi';

  // 5) Detect aggregation (including extended statistical/distinct aggregators)
  let agg: AggMode | undefined;
  if (/(trung vi|median)/.test(norm)) agg = 'median';
  else if (/(duy nhat|doc nhat|distinct|khac nhau)/.test(norm)) agg = 'distinct';
  else if (/(p90|phan vi 90)/.test(norm)) agg = 'p90';
  else if (/(do lech chuan|std|standard deviation)/.test(norm)) agg = 'std';
  else if (/(trung binh|binh quan|avg|average|mean)/.test(norm)) agg = 'avg';
  else if (/(dem|so luong|count)/.test(norm)) agg = 'count';
  else if (/(lon nhat|cao nhat|toi da|max)/.test(norm)) agg = 'max';
  else if (/(nho nhat|thap nhat|toi thieu|min)/.test(norm)) agg = 'min';
  else if (/(tong|sum|total)/.test(norm)) agg = 'sum';

  // 5b) Detect quick filter presets in natural language
  let quickPreset: QuickFilterPreset | undefined;
  if (/(top\s*10\s*%|10%\s*cao nhat)/.test(norm)) quickPreset = 'top10pct';
  else if (/(top\s*20\s*%|pareto)/.test(norm)) quickPreset = 'top20pct';
  else if (/(bo ngoai lai|loai ngoai lai|loc sach|clean iqr)/.test(norm)) quickPreset = 'clean_iqr';
  else if (/(ngoai lai|outlier|bat thuong)/.test(norm)) quickPreset = 'outliers_iqr';
  else if (/(tren trung binh|lon hon trung binh|>\s*avg|above avg)/.test(norm)) quickPreset = 'above_avg';
  else if (/(duoi trung binh|nho hon trung binh|<\s*avg|below avg)/.test(norm)) quickPreset = 'below_avg';
  else if (/(so duong|lon hon 0|>\s*0)/.test(norm)) quickPreset = 'positive';

  // 6) Detect granularity & forecast horizon
  let granularity: TimeGranularity | undefined;
  if (/(theo nam|hang nam|yearly|year)/.test(norm)) granularity = 'year';
  else if (/(theo quy|hang quy|quarterly|quarter)/.test(norm)) granularity = 'quarter';
  else if (/(theo thang|hang thang|monthly|month)/.test(norm)) granularity = 'month';
  else if (/(theo tuan|hang tuan|weekly|week)/.test(norm)) granularity = 'week';
  else if (/(theo ngay|hang ngay|daily|day)/.test(norm)) granularity = 'day';

  let forecastSteps: number | undefined;
  const fcMatch = norm.match(/(?:du bao|forecast)[^\d]{0,12}(\d{1,2})/);
  if (fcMatch) {
    forecastSteps = Math.max(1, Math.min(12, Number(fcMatch[1])));
  } else if (/(du bao|forecast)/.test(norm)) {
    forecastSteps = 3;
  }

  let topN: number | undefined;
  const topMatch = norm.match(/top\s*(\d{1,2})/);
  if (topMatch) {
    topN = Math.max(3, Math.min(25, Number(topMatch[1])));
  }

  // 7) Match numeric metric columns & categorical/date columns
  const numericCols = schema.filter((c) => c.kind === 'number');
  const dimCols = schema.filter((c) => c.kind !== 'number');

  const metricMatch = matchColumnByText(norm, numericCols);
  const dimMatch = matchColumnByText(norm, dimCols);

  let xCol: string | undefined;
  let yCol: string | undefined;
  if (visualType === 'scatter' && numericCols.length >= 2) {
    const matchedNums = numericCols
      .filter((c) => {
        const nc = stripDiacritics(c.name).replace(/_/g, ' ');
        return norm.includes(nc) || norm.includes(stripDiacritics(c.name));
      })
      .slice(0, 2);
    if (matchedNums.length >= 2) {
      xCol = matchedNums[0].name;
      yCol = matchedNums[1].name;
    } else if (matchedNums.length === 1) {
      yCol = matchedNums[0].name;
      xCol = numericCols.find((c) => c.name !== yCol)?.name;
    }
  }

  // 8) Match categorical filter value present in actual rows
  let filterCol: string | undefined;
  let filterVal: string | undefined;
  const catCols = schema.filter((c) => c.kind === 'category');
  for (const col of catCols) {
    const uniq = new Set<string>();
    for (const r of rows.slice(0, 400)) {
      const v = String(r[col.index] ?? '').trim();
      if (v && v.length >= 2) uniq.add(v);
    }
    const sortedVals = [...uniq].sort((a, b) => b.length - a.length);
    for (const v of sortedVals) {
      const nv = stripDiacritics(v);
      if (nv.length >= 2 && norm.includes(nv)) {
        filterCol = col.name;
        filterVal = v;
        break;
      }
    }
    if (filterVal) break;
  }

  // 9) Decide action
  const wantsAdd = /(them|tao|ve them|mo them|add|new chart|new visual)/.test(norm);
  const hasVisualChange = Boolean(visualType || metricMatch || dimMatch || agg || topN || xCol || yCol);

  if (wantsAdd && hasVisualChange) {
    return {
      action: 'add_visual',
      visualType: visualType || (xCol && yCol ? 'scatter' : 'bar'),
      metricCol: metricMatch?.name,
      dimCol: dimMatch?.name,
      xCol,
      yCol,
      agg,
      granularity,
      forecastSteps,
      topN,
      filterCol,
      filterVal,
      quickPreset,
      explanation: `Đã thêm biểu đồ ${visualType || 'bar'}${metricMatch ? ` (${metricMatch.name})` : ''}${dimMatch ? ` theo ${dimMatch.name}` : ''}.`,
    };
  }

  if (hasVisualChange) {
    return {
      action: 'update_selected',
      visualType,
      metricCol: metricMatch?.name,
      dimCol: dimMatch?.name,
      xCol,
      yCol,
      agg,
      granularity,
      forecastSteps,
      topN,
      filterCol,
      filterVal,
      quickPreset,
      explanation: `Đã cập nhật biểu đồ${visualType ? ` -> ${visualType}` : ''}${metricMatch ? ` | Chỉ số: ${metricMatch.name}` : ''}${dimMatch ? ` | Nhóm: ${dimMatch.name}` : ''}${agg ? ` | Phép tính: ${agg}` : ''}${forecastSteps ? ` | Dự báo +${forecastSteps} kỳ` : ''}.`,
    };
  }

  if (forecastSteps || granularity) {
    return {
      action: 'forecast',
      granularity,
      forecastSteps: forecastSteps ?? 3,
      quickPreset,
      explanation: `Đã bật Time-Intelligence${granularity ? ` (${granularity})` : ''}${forecastSteps ? ` + Dự báo ${forecastSteps} kỳ` : ''}.`,
    };
  }

  if ((filterCol && filterVal) || quickPreset) {
    return {
      action: 'filter',
      filterCol,
      filterVal,
      quickPreset,
      explanation: quickPreset
        ? `Đã bật bộ lọc nhanh: ${quickPreset}${filterVal ? ` + [${filterCol}]="${filterVal}"` : ''}.`
        : `Đã lọc [${filterCol}] = "${filterVal}".`,
    };
  }

  return {
    action: 'unknown',
    explanation: 'Chưa khớp được cột hoặc hành động cụ thể. Hãy thử "Vẽ cột doanh thu theo khu vực" hoặc bấm "Hỏi AI Sâu".',
  };
}
