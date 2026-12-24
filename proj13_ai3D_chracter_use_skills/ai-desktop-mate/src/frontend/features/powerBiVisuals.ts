import { ColumnSchema, PbiVisualType, TimeSeriesPoint } from './powerQueryEngine';

export type PbiPaletteKey = 'classic' | 'gold' | 'cyber' | 'emerald' | 'contrast';

export interface PbiPalettePreset {
  key: PbiPaletteKey;
  label: string;
  colors: string[];
}

export const PBI_PALETTES: Record<PbiPaletteKey, PbiPalettePreset> = {
  classic: {
    key: 'classic',
    label: 'Power BI Classic',
    colors: ['#118DFF', '#12239E', '#E66C37', '#6B007B', '#E044A7', '#744EC2', '#D9B300', '#D64550', '#197278', '#1AAB40'],
  },
  gold: {
    key: 'gold',
    label: 'Executive Gold',
    colors: ['#D9A404', '#0F766E', '#1D4ED8', '#7C3AED', '#EA580C', '#059669', '#DB2777', '#475569', '#0284C7', '#B45309'],
  },
  cyber: {
    key: 'cyber',
    label: 'Cyber Studio',
    colors: ['#38BDF8', '#818CF8', '#34D399', '#FBBF24', '#F472B6', '#FB923C', '#22D3EE', '#A78BFA', '#4ADE80', '#F87171'],
  },
  emerald: {
    key: 'emerald',
    label: 'Emerald Finance',
    colors: ['#059669', '#0EA5E9', '#0D9488', '#6366F1', '#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#14B8A6', '#84CC16'],
  },
  contrast: {
    key: 'contrast',
    label: 'High Contrast',
    colors: ['#005A9E', '#D83B01', '#107C10', '#5C2D91', '#008272', '#B4009E', '#E3008C', '#7A7574', '#004B50', '#A4262C'],
  },
};

export interface GroupBucket {
  label: string;
  count: number;
  value: number;
}

export const VISUAL_TYPES: Array<{ type: PbiVisualType; label: string; short: string; svg: string }> = [
  {
    type: 'bar',
    label: 'Bar Ngang',
    short: 'Bar',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="15" y2="12"/><line x1="4" y1="18" x2="11" y2="18"/></svg>',
  },
  {
    type: 'column',
    label: 'Cột Đứng',
    short: 'Column',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="10" width="4" height="10"/><rect x="10" y="5" width="4" height="15"/><rect x="16" y="13" width="4" height="7"/></svg>',
  },
  {
    type: 'area',
    label: 'Biểu Đồ Miền',
    short: 'Area',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 19L8 12L13 15L21 6V19H3Z" fill="currentColor" fill-opacity="0.22"/></svg>',
  },
  {
    type: 'pareto',
    label: 'Pareto 80/20',
    short: 'Pareto',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="4" height="12"/><rect x="10" y="12" width="4" height="8"/><rect x="17" y="15" width="4" height="5"/><polyline points="5 6 12 4 19 3" stroke="#d9a404"/></svg>',
  },
  {
    type: 'donut',
    label: 'Donut Tỷ Trọng',
    short: 'Donut',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/></svg>',
  },
  {
    type: 'treemap',
    label: 'Treemap',
    short: 'Tree',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="10" height="16" rx="1"/><rect x="15" y="4" width="6" height="8" rx="1"/><rect x="15" y="14" width="6" height="6" rx="1"/></svg>',
  },
  {
    type: 'trend',
    label: 'Xu Hướng + Dự Báo',
    short: 'Trend',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="16 7 21 7 21 12"/></svg>',
  },
  {
    type: 'waterfall',
    label: 'Thác Nước',
    short: 'Water',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="13" width="3.5" height="7"/><rect x="8.5" y="9" width="3.5" height="4"/><rect x="14" y="6" width="3.5" height="5"/><rect x="19" y="5" width="2.5" height="15"/></svg>',
  },
  {
    type: 'gauge',
    label: 'Đồng Hồ Mục Tiêu',
    short: 'Gauge',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17a8 8 0 1 1 16 0"/><line x1="12" y1="17" x2="16.5" y2="11.5"/></svg>',
  },
  {
    type: 'scatter',
    label: 'Scatter XY',
    short: 'XY',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="20" x2="21" y2="20"/><line x1="3" y1="20" x2="3" y2="4"/><circle cx="9" cy="14" r="1.5" fill="currentColor"/><circle cx="14" cy="10" r="1.5" fill="currentColor"/><circle cx="18" cy="7" r="1.5" fill="currentColor"/></svg>',
  },
  {
    type: 'matrix',
    label: 'Matrix Bảng',
    short: 'Matrix',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="10" y1="10" x2="10" y2="20"/></svg>',
  },
  {
    type: 'kpi',
    label: 'Thẻ KPI',
    short: 'KPI',
    svg: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15v-2m4 2v-4m4 4V9"/></svg>',
  },
];

export function escHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function buildDonutSvg(
  items: GroupBucket[],
  dimCol: number,
  activeVal: string | null,
  totalVal: number,
  colors: string[]
): string {
  const top = items.slice(0, 7);
  if (items.length > 7) {
    const restSum = items.slice(7).reduce((s, x) => s + Math.max(0, x.value), 0);
    if (restSum > 0) top.push({ label: 'Khác', count: 0, value: restSum });
  }
  const sumPositive = top.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  const cx = 84;
  const cy = 84;
  const r = 60;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const slices = top
    .map((item, idx) => {
      const share = Math.max(0, item.value) / sumPositive;
      const pctTxt = `${(share * 100).toFixed(1)}%`;
      const dash = share * circ;
      const color = colors[idx % colors.length];
      const isDimmed = activeVal !== null && activeVal !== item.label;
      const opacity = isDimmed ? 0.28 : 1;
      const clickable = item.label !== 'Khác' ? `data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(item.label)}"` : '';
      const tip = `${item.label}|${fmtNum(item.value)} (${pctTxt})|${item.count > 0 ? `${item.count} dòng • Bấm để Cross-Filter` : 'Nhóm gộp nhỏ'}`;
      const seg = `<circle class="pbi-donut-seg" ${clickable} data-pbi-tip="${escHtml(tip)}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="24" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" opacity="${opacity}" style="cursor:${clickable ? 'pointer' : 'default'};transition:opacity 0.16s;"></circle>`;
      offset += dash;
      return seg;
    })
    .join('');

  return `
    <svg class="pbi-donut-svg" viewBox="0 0 168 168" role="img" aria-label="Donut chart">
      <g transform="rotate(-90 ${cx} ${cy})">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--pbi-svg-grid)" stroke-width="24"></circle>
        ${slices}
      </g>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="9.5" font-weight="600">TỔNG</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--pbi-svg-val)" font-size="13.5" font-weight="800">${escHtml(fmtNum(totalVal))}</text>
    </svg>
  `;
}

export function buildColumnSvg(
  items: GroupBucket[],
  dimCol: number,
  activeFilter: { col: number; val: string } | null,
  colors: string[],
  showLabels: boolean,
  showGrid: boolean,
  conditionalFmt = false
): string {
  if (!items.length) return `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc.</div>`;
  const w = 480;
  const h = 196;
  const padL = 44;
  const padR = 12;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const maxV = Math.max(...items.map((x) => Math.max(0, x.value)), 1);
  const rawMax = Math.max(...items.map((x) => x.value));
  const rawMin = Math.min(...items.map((x) => x.value));
  const totalPos = items.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
  const barGap = 8;
  const barW = Math.max(14, Math.min(44, (innerW - barGap * (items.length - 1)) / items.length));
  const totalUsed = items.length * barW + (items.length - 1) * barGap;
  const startX = padL + Math.max(0, (innerW - totalUsed) / 2);

  const grid = showGrid
    ? [0, 0.5, 1]
        .map((f) => {
          const y = padT + innerH * (1 - f);
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="9">${escHtml(fmtNum(maxV * f))}</text>`;
        })
        .join('')
    : '';

  const bars = items
    .map((b, i) => {
      const x = startX + i * (barW + barGap);
      const val = Math.max(0, b.value);
      const bh = Math.max(3, (val / maxV) * innerH);
      const y = padT + innerH - bh;
      let color = colors[i % colors.length];
      if (conditionalFmt && items.length > 1) {
        if (b.value === rawMax) color = '#d9a404';
        else if (b.value === rawMin) color = '#d13438';
        else color = colors[0] || '#118DFF';
      }
      const isDim = activeFilter?.col === dimCol && activeFilter?.val !== b.label;
      const lbl = b.label.length > 9 ? `${b.label.slice(0, 8)}..` : b.label;
      const share = ((val / totalPos) * 100).toFixed(1);
      const tip = `${b.label}|${fmtNum(b.value)} (${share}%)|${b.count} dòng • Bấm để Cross-Filter`;
      return `
        <g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(b.label)}" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;opacity:${isDim ? 0.32 : 1};">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${color}" fill-opacity="0.92"></rect>
          ${showLabels ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 4).toFixed(1)}" text-anchor="middle" fill="var(--pbi-svg-val)" font-size="8.5" font-weight="700">${escHtml(fmtNum(b.value))}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(lbl)}</text>
        </g>`;
    })
    .join('');

  return `<svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Column chart">${grid}${bars}</svg>`;
}

export function buildAreaChartSvg(
  items: GroupBucket[],
  dimCol: number,
  activeFilter: { col: number; val: string } | null,
  colors: string[],
  showLabels: boolean,
  showGrid: boolean,
  gradSeed = 'area'
): string {
  if (!items.length) return `<div class="pbi-empty">Không có dữ liệu khớp bộ lọc để vẽ Biểu đồ Miền.</div>`;
  const w = 500;
  const h = 196;
  const padL = 46;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const vals = items.map((b) => b.value);
  const minV = Math.min(0, ...vals);
  const maxV = Math.max(...vals, 1);
  const span = maxV - minV || 1;
  const mainColor = colors[0] || '#118DFF';
  const safeSeed = gradSeed.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `pbiAreaGrad_${safeSeed}_${Math.abs(dimCol)}`;

  const toX = (i: number) => (items.length === 1 ? padL + innerW / 2 : padL + (i / (items.length - 1)) * innerW);
  const toY = (v: number) => padT + innerH - ((v - minV) / span) * innerH;

  const grid = showGrid
    ? [0, 0.5, 1]
        .map((f) => {
          const y = padT + innerH * (1 - f);
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="9">${escHtml(fmtNum(minV + span * f))}</text>`;
        })
        .join('')
    : '';

  const coords = items.map((b, i) => ({ x: toX(i), y: toY(b.value), ...b }));
  const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const baseY = toY(Math.max(0, minV));
  const areaD = `M ${coords[0].x.toFixed(1)},${baseY.toFixed(1)} L ${coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)},${baseY.toFixed(1)} Z`;

  const stepLbl = Math.max(1, Math.ceil(coords.length / 7));
  const dots = coords
    .map((c, i) => {
      const isDim = activeFilter?.col === dimCol && activeFilter?.val !== c.label;
      const tip = `${c.label}|${fmtNum(c.value)}|${c.count} dòng • Bấm để Cross-Filter`;
      const lbl = c.label.length > 9 ? `${c.label.slice(0, 8)}..` : c.label;
      return `
        <g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(c.label)}" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;opacity:${isDim ? 0.35 : 1};">
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="${mainColor}" stroke="var(--pbi-surface)" stroke-width="1.6" />
          ${showLabels && (i % stepLbl === 0 || i === coords.length - 1) ? `<text x="${c.x.toFixed(1)}" y="${Math.max(12, c.y - 7).toFixed(1)}" text-anchor="middle" fill="var(--pbi-svg-val)" font-size="8.5" font-weight="700">${escHtml(fmtNum(c.value))}</text>` : ''}
          ${i % stepLbl === 0 || i === coords.length - 1 ? `<text x="${c.x.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(lbl)}</text>` : ''}
        </g>`;
    })
    .join('');

  return `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Area chart">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${mainColor}" stop-opacity="0.42" />
          <stop offset="100%" stop-color="${mainColor}" stop-opacity="0.04" />
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaD}" fill="url(#${gradId})" />
      <polyline points="${linePts}" fill="none" stroke="${mainColor}" stroke-width="2.4" stroke-linejoin="round" />
      ${dots}
    </svg>
  `;
}

export function buildTreemapSvg(
  items: GroupBucket[],
  dimCol: number,
  activeFilter: { col: number; val: string } | null,
  colors: string[]
): string {
  const positive = items.filter((b) => b.value > 0).slice(0, 12);
  if (!positive.length) return `<div class="pbi-empty">Cần giá trị dương để hiển thị Treemap.</div>`;
  const w = 500;
  const h = 200;
  const total = positive.reduce((s, b) => s + b.value, 0) || 1;

  // Binary slice-and-dice layout (balanced, deterministic, zero-overlap)
  interface RectNode {
    item: GroupBucket;
    idx: number;
    x: number;
    y: number;
    rw: number;
    rh: number;
  }
  const rects: RectNode[] = [];
  const layout = (slice: Array<{ item: GroupBucket; idx: number }>, x: number, y: number, rw: number, rh: number) => {
    if (slice.length === 0) return;
    if (slice.length === 1) {
      rects.push({ ...slice[0], x, y, rw, rh });
      return;
    }
    const subSum = slice.reduce((s, o) => s + o.item.value, 0) || 1;
    let acc = 0;
    let splitIdx = 1;
    for (let i = 0; i < slice.length - 1; i++) {
      acc += slice[i].item.value;
      splitIdx = i + 1;
      if (acc >= subSum * 0.48) break;
    }
    const left = slice.slice(0, splitIdx);
    const right = slice.slice(splitIdx);
    const ratio = left.reduce((s, o) => s + o.item.value, 0) / subSum;
    if (rw >= rh) {
      const lw = rw * ratio;
      layout(left, x, y, lw, rh);
      layout(right, x + lw, y, rw - lw, rh);
    } else {
      const lh = rh * ratio;
      layout(left, x, y, rw, lh);
      layout(right, x, y + lh, rw, rh - lh);
    }
  };
  layout(
    positive.map((item, idx) => ({ item, idx })),
    2,
    2,
    w - 4,
    h - 4
  );

  const tiles = rects
    .map((r) => {
      const color = colors[r.idx % colors.length];
      const share = ((r.item.value / total) * 100).toFixed(1);
      const isAct = activeFilter?.col === dimCol && activeFilter?.val === r.item.label;
      const isDim = activeFilter?.col === dimCol && activeFilter?.val !== r.item.label;
      const tip = `${r.item.label}|${fmtNum(r.item.value)} (${share}%)|${r.item.count} dòng • Bấm để Cross-Filter`;
      const showName = r.rw >= 52 && r.rh >= 28;
      const showVal = r.rw >= 56 && r.rh >= 44;
      const maxChars = Math.max(4, Math.floor((r.rw - 12) / 6.2));
      const shortName = r.item.label.length > maxChars ? `${r.item.label.slice(0, maxChars - 1)}..` : r.item.label;
      return `
        <g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(r.item.label)}" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;opacity:${isDim ? 0.3 : 1};">
          <rect x="${(r.x + 1.5).toFixed(1)}" y="${(r.y + 1.5).toFixed(1)}" width="${Math.max(4, r.rw - 3).toFixed(1)}" height="${Math.max(4, r.rh - 3).toFixed(1)}" rx="4" fill="${color}" stroke="${isAct ? '#f2c811' : 'var(--pbi-surface)'}" stroke-width="${isAct ? 2.5 : 1.5}" />
          ${showName ? `<text x="${(r.x + 8).toFixed(1)}" y="${(r.y + 18).toFixed(1)}" fill="#ffffff" font-size="10.5" font-weight="700" style="text-shadow:0 1px 2px rgba(0,0,0,0.45);">${escHtml(shortName)}</text>` : ''}
          ${showVal ? `<text x="${(r.x + 8).toFixed(1)}" y="${(r.y + 33).toFixed(1)}" fill="rgba(255,255,255,0.92)" font-size="9.5" font-weight="600">${escHtml(fmtNum(r.item.value))} (${share}%)</text>` : ''}
        </g>`;
    })
    .join('');

  return `<svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Treemap chart">${tiles}</svg>`;
}

export function buildGaugeSvg(
  currentVal: number,
  targetVal: number,
  metricLabel: string,
  colors: string[]
): string {
  const safeTarget = targetVal > 0 ? targetVal : Math.max(Math.abs(currentVal) * 1.15, 1);
  const pct = (currentVal / safeTarget) * 100;
  const mainColor = pct >= 100 ? '#107c10' : pct >= 70 ? colors[0] || '#118DFF' : '#e66c37';

  const w = 320;
  const h = 178;
  const cx = 160;
  const cy = 136;
  const r = 92;
  const arcLen = Math.PI * r;

  // Target marker at 85% of semicircle (scale max = 1.18x target so over-target progress is visible)
  const targetAngle = Math.PI * (1 - 0.85);
  const maxScale = safeTarget * 1.18;
  const fillScaleRatio = Math.max(0, Math.min(1, currentVal / maxScale));
  const filledArc = arcLen * fillScaleRatio;
  const tx1 = cx + Math.cos(targetAngle) * (r - 14);
  const ty1 = cy - Math.sin(targetAngle) * (r - 14);
  const tx2 = cx + Math.cos(targetAngle) * (r + 14);
  const ty2 = cy - Math.sin(targetAngle) * (r + 14);

  const delta = currentVal - safeTarget;
  const deltaTxt = `${delta >= 0 ? '+' : ''}${fmtNum(delta)} (${pct.toFixed(1)}% mục tiêu)`;
  const tip = `${metricLabel}|Hiện tại: ${fmtNum(currentVal)}|Mục tiêu: ${fmtNum(safeTarget)} (${pct.toFixed(1)}%)`;

  return `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Gauge chart" data-pbi-tip="${escHtml(tip)}">
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="var(--pbi-svg-grid)" stroke-width="20" stroke-linecap="butt" />
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${mainColor}" stroke-width="20" stroke-dasharray="${filledArc.toFixed(1)} ${(arcLen + 5).toFixed(1)}" stroke-linecap="butt" />
      <line x1="${tx1.toFixed(1)}" y1="${ty1.toFixed(1)}" x2="${tx2.toFixed(1)}" y2="${ty2.toFixed(1)}" stroke="#f2c811" stroke-width="3" />
      <text x="${cx}" y="${cy - 22}" text-anchor="middle" fill="var(--pbi-svg-val)" font-size="22" font-weight="800">${escHtml(fmtNum(currentVal))}</text>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${mainColor}" font-size="10.5" font-weight="700">${escHtml(deltaTxt)}</text>
      <text x="${cx - r}" y="${cy + 18}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="9">0</text>
      <text x="${cx + r}" y="${cy + 18}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="9">${escHtml(fmtNum(maxScale))}</text>
      <text x="${(tx2 + 4).toFixed(1)}" y="${(ty2 - 2).toFixed(1)}" text-anchor="start" fill="var(--pbi-amber)" font-size="9" font-weight="700">Target: ${escHtml(fmtNum(safeTarget))}</text>
      <text x="${cx}" y="${cy + 34}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="9.5">${escHtml(metricLabel)} • Hoàn thành ${pct.toFixed(1)}%</text>
    </svg>
  `;
}

export function buildWaterfallSvg(
  items: GroupBucket[],
  dimCol: number,
  activeFilter: { col: number; val: string } | null,
  colors: string[],
  showLabels: boolean,
  showGrid: boolean
): string {
  const top = items.slice(0, 7);
  if (!top.length) return `<div class="pbi-empty">Không có dữ liệu cho Biểu đồ Thác nước.</div>`;
  const totalVal = top.reduce((s, b) => s + b.value, 0);

  interface WfStep {
    label: string;
    start: number;
    end: number;
    delta: number;
    count: number;
    isTotal: boolean;
  }
  const steps: WfStep[] = [];
  let running = 0;
  for (const b of top) {
    steps.push({ label: b.label, start: running, end: running + b.value, delta: b.value, count: b.count, isTotal: false });
    running += b.value;
  }
  steps.push({ label: 'Tổng cộng', start: 0, end: totalVal, delta: totalVal, count: top.reduce((s, b) => s + b.count, 0), isTotal: true });

  const w = 500;
  const h = 200;
  const padL = 46;
  const padR = 12;
  const padT = 22;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const allVals = [0];
  for (const st of steps) {
    allVals.push(st.start, st.end);
  }
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals, 1);
  const span = maxV - minV || 1;
  const toY = (v: number) => padT + innerH - ((v - minV) / span) * innerH;

  const grid = showGrid
    ? [0, 0.5, 1]
        .map((f) => {
          const y = padT + innerH * (1 - f);
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="9">${escHtml(fmtNum(minV + span * f))}</text>`;
        })
        .join('')
    : '';

  const gap = 8;
  const barW = Math.max(16, Math.min(46, (innerW - gap * (steps.length - 1)) / steps.length));
  const usedW = steps.length * barW + (steps.length - 1) * gap;
  const startX = padL + Math.max(0, (innerW - usedW) / 2);

  const posCol = '#107c10';
  const negCol = '#d13438';
  const totCol = colors[0] || '#118DFF';

  const connectors: string[] = [];
  const bars = steps
    .map((st, i) => {
      const x = startX + i * (barW + gap);
      const yTop = toY(Math.max(st.start, st.end));
      const yBot = toY(Math.min(st.start, st.end));
      const bh = Math.max(3, yBot - yTop);
      const fill = st.isTotal ? totCol : st.delta >= 0 ? posCol : negCol;
      if (i < steps.length - 1) {
        const yConn = toY(st.end);
        connectors.push(
          `<line x1="${(x + barW).toFixed(1)}" y1="${yConn.toFixed(1)}" x2="${(x + barW + gap).toFixed(1)}" y2="${yConn.toFixed(1)}" stroke="var(--pbi-svg-axis)" stroke-dasharray="2 2" stroke-opacity="0.6" />`
        );
      }
      const isDim = !st.isTotal && activeFilter?.col === dimCol && activeFilter?.val !== st.label;
      const lbl = st.label.length > 9 ? `${st.label.slice(0, 8)}..` : st.label;
      const cfAttr = !st.isTotal ? `data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(st.label)}"` : '';
      const tip = `${st.label}|${st.isTotal ? fmtNum(st.delta) : `${st.delta >= 0 ? '+' : ''}${fmtNum(st.delta)}`}|Tích lũy: ${fmtNum(st.end)} • ${st.count} dòng`;
      return `
        <g ${cfAttr} data-pbi-tip="${escHtml(tip)}" style="cursor:${st.isTotal ? 'default' : 'pointer'};opacity:${isDim ? 0.32 : 1};">
          <rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${fill}" fill-opacity="0.9" />
          ${showLabels ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, yTop - 4).toFixed(1)}" text-anchor="middle" fill="var(--pbi-svg-val)" font-size="8.5" font-weight="700">${escHtml(st.isTotal ? fmtNum(st.delta) : `${st.delta >= 0 ? '+' : ''}${fmtNum(st.delta)}`)}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5" font-weight="${st.isTotal ? 700 : 500}">${escHtml(lbl)}</text>
        </g>`;
    })
    .join('');

  return `<svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Waterfall chart">${grid}${connectors.join('')}${bars}</svg>`;
}

export function buildParetoSvg(
  allBuckets: GroupBucket[],
  topCount: number,
  dimCol: number,
  activeFilter: { col: number; val: string } | null,
  colors: string[],
  showGrid: boolean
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
  const h = 196;
  const padL = 44;
  const padR = 36;
  const padT = 20;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const gap = 8;
  const barW = Math.max(14, Math.min(44, (innerW - gap * (enriched.length - 1)) / enriched.length));
  const totalUsed = enriched.length * barW + (enriched.length - 1) * gap;
  const startX = padL + Math.max(0, (innerW - totalUsed) / 2);
  const y80 = padT + innerH * 0.2;
  const vitalCol = colors[0] || '#118DFF';

  const grid = showGrid
    ? [0, 0.5, 1]
        .map((f) => {
          const y = padT + innerH * (1 - f);
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(fmtNum(maxV * f))}</text>
                  <text x="${w - padR + 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="var(--pbi-amber)" font-size="8.5">${Math.round(f * 100)}%</text>`;
        })
        .join('')
    : '';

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
      svgBar: `<g data-pbi-cf-col="${dimCol}" data-pbi-cf-val="${escHtml(b.label)}" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;opacity:${isDim ? 0.32 : 1};">
        <rect x="${x.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${isVital ? vitalCol : '#8a8886'}" fill-opacity="0.9"></rect>
        <text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(lbl)}</text>
      </g>`,
      svgDot: `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="#d9a404" stroke="var(--pbi-surface)" stroke-width="1.4" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;" />`,
    };
  });

  const cumLine = barsAndPoints.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
  const svg = `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Pareto 80/20 chart">
      ${grid}
      <line x1="${padL}" y1="${y80.toFixed(1)}" x2="${w - padR}" y2="${y80.toFixed(1)}" stroke="var(--pbi-green)" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.88" />
      <text x="${w - padR - 4}" y="${(y80 - 4).toFixed(1)}" text-anchor="end" fill="var(--pbi-green)" font-size="8.5" font-weight="700">Ngưỡng 80%</text>
      ${barsAndPoints.map((p) => p.svgBar).join('')}
      <polyline points="${cumLine}" fill="none" stroke="#d9a404" stroke-width="2.1" stroke-linejoin="round" />
      ${barsAndPoints.map((p) => p.svgDot).join('')}
    </svg>
  `;
  return { svg, vitalFewCount, top2Pct };
}

export function buildTrendForecastSvg(
  points: TimeSeriesPoint[],
  forecast: TimeSeriesPoint[],
  colors: string[],
  showGrid: boolean
): string {
  const all = [...points, ...forecast];
  if (!all.length) return `<div class="pbi-empty">Chưa đủ dữ liệu thời gian / chuỗi để vẽ xu hướng.</div>`;

  const w = 540;
  const h = 196;
  const padL = 48;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const mainColor = colors[0] || '#118DFF';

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

  const gridLines = showGrid
    ? [0, 0.5, 1]
        .map((frac) => {
          const y = padT + innerH * (1 - frac);
          const val = minV + span * frac;
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="9">${escHtml(fmtNum(val))}</text>`;
        })
        .join('')
    : '';

  const actualCoords = points.map((p, i) => ({ x: toX(i), y: toY(p.value), ...p }));
  const actualPoly = actualCoords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    actualCoords.length > 0
      ? `M ${actualCoords[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} L ${actualCoords
          .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
          .join(' L ')} L ${actualCoords[actualCoords.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`
      : '';

  const smaCoords = points
    .map((p, i) => (p.sma3 !== undefined ? `${toX(i).toFixed(1)},${toY(p.sma3).toFixed(1)}` : ''))
    .filter(Boolean)
    .join(' ');

  let fcBandPath = '';
  let fcLinePoly = '';
  const fcDots: string[] = [];
  if (forecast.length > 0 && actualCoords.length > 0) {
    const lastActual = actualCoords[actualCoords.length - 1];
    const fcCoords = forecast.map((f, idx) => {
      const i = points.length + idx;
      return {
        x: toX(i),
        y: toY(f.value),
        yLow: toY(f.lower ?? f.value),
        yHigh: toY(f.upper ?? f.value),
        ...f,
      };
    });
    fcLinePoly = `${lastActual.x.toFixed(1)},${lastActual.y.toFixed(1)} ${fcCoords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ')}`;
    const upperPts = [`${lastActual.x.toFixed(1)},${lastActual.y.toFixed(1)}`, ...fcCoords.map((c) => `${c.x.toFixed(1)},${c.yHigh.toFixed(1)}`)];
    const lowerPts = [...fcCoords.reverse().map((c) => `${c.x.toFixed(1)},${c.yLow.toFixed(1)}`), `${lastActual.x.toFixed(1)},${lastActual.y.toFixed(1)}`];
    fcBandPath = `M ${upperPts.join(' L ')} L ${lowerPts.join(' L ')} Z`;
    for (const c of fcCoords.reverse()) {
      const tip = `${c.label} (Dự báo)|${fmtNum(c.value)}|Khoảng 95% CI: ${fmtNum(c.lower ?? c.value)} .. ${fmtNum(c.upper ?? c.value)}`;
      fcDots.push(`<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.6" fill="#107c10" stroke="var(--pbi-surface)" stroke-width="1.3" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;" />`);
    }
  }

  const labelStep = Math.max(1, Math.ceil(all.length / 7));
  const xLabels = all
    .map((p, i) =>
      i % labelStep === 0 || i === all.length - 1
        ? `<text x="${toX(i).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(p.label.slice(0, 10))}</text>`
        : ''
    )
    .join('');

  const actualDots = actualCoords
    .map((c) => {
      const tip = `${c.label}|${fmtNum(c.value)}|${c.sma3 !== undefined ? `SMA-3: ${fmtNum(c.sma3)}` : 'Thực tế'}`;
      return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.2" fill="${mainColor}" stroke="var(--pbi-surface)" stroke-width="1.2" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;" />`;
    })
    .join('');

  return `
    <svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Trend and forecast chart">
      ${gridLines}
      ${areaPath ? `<path d="${areaPath}" fill="${mainColor}" fill-opacity="0.12" />` : ''}
      ${fcBandPath ? `<path d="${fcBandPath}" fill="#107c10" fill-opacity="0.16" />` : ''}
      ${smaCoords ? `<polyline points="${smaCoords}" fill="none" stroke="#d9a404" stroke-width="1.5" stroke-dasharray="4 3" />` : ''}
      ${actualPoly ? `<polyline points="${actualPoly}" fill="none" stroke="${mainColor}" stroke-width="2.3" stroke-linejoin="round" />` : ''}
      ${fcLinePoly ? `<polyline points="${fcLinePoly}" fill="none" stroke="#107c10" stroke-width="2.1" stroke-dasharray="5 3" />` : ''}
      ${actualDots}
      ${fcDots.join('')}
      ${xLabels}
    </svg>
  `;
}

export function buildScatterSvg(
  pts: Array<{ x: number; y: number; label: string }>,
  xLabel: string,
  yLabel: string,
  colors: string[],
  showGrid: boolean
): { svg: string; rVal: number | null } {
  if (pts.length < 2) {
    return { svg: `<div class="pbi-empty">Cần ít nhất 2 dòng có dữ liệu số ở cả 2 cột để vẽ Scatter.</div>`, rVal: null };
  }
  const n = pts.length;
  const meanX = pts.reduce((s, p) => s + p.x, 0) / n;
  const meanY = pts.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (const p of pts) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const rVal = dx2 > 0 && dy2 > 0 ? num / Math.sqrt(dx2 * dy2) : 0;
  const slope = dx2 > 0 ? num / dx2 : 0;
  const intercept = meanY - slope * meanX;

  const w = 480;
  const h = 196;
  const padL = 46;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const toX = (v: number) => padL + ((v - minX) / spanX) * innerW;
  const toY = (v: number) => padT + innerH - ((v - minY) / spanY) * innerH;

  const grid = showGrid
    ? [0, 0.5, 1]
        .map((f) => {
          const y = padT + innerH * (1 - f);
          const x = padL + innerW * f;
          return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--pbi-svg-grid)" stroke-dasharray="3 3" />
                  <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(fmtNum(minY + spanY * f))}</text>
                  <text x="${x.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="var(--pbi-svg-axis)" font-size="8.5">${escHtml(fmtNum(minX + spanX * f))}</text>`;
        })
        .join('')
    : '';

  const mainCol = colors[0] || '#118DFF';
  const dots = pts
    .slice(0, 240)
    .map((p) => {
      const tip = `${p.label}|${xLabel}: ${fmtNum(p.x)}|${yLabel}: ${fmtNum(p.y)}`;
      return `<circle cx="${toX(p.x).toFixed(1)}" cy="${toY(p.y).toFixed(1)}" r="3.4" fill="${mainCol}" fill-opacity="0.78" stroke="var(--pbi-surface)" stroke-width="0.9" data-pbi-tip="${escHtml(tip)}" style="cursor:pointer;" />`;
    })
    .join('');

  const regY1 = slope * minX + intercept;
  const regY2 = slope * maxX + intercept;
  const regLine = `<line x1="${toX(minX).toFixed(1)}" y1="${toY(regY1).toFixed(1)}" x2="${toX(maxX).toFixed(1)}" y2="${toY(regY2).toFixed(1)}" stroke="#e66c37" stroke-width="1.8" stroke-dasharray="5 3" />`;

  return {
    svg: `<svg class="pbi-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Scatter chart">${grid}${regLine}${dots}</svg>`,
    rVal,
  };
}

export function buildSmartNarrativeHtml(params: {
  fileName: string;
  filteredCount: number;
  totalCount: number;
  metricName: string;
  aggLabel: string;
  metricValue: number;
  sharePct: number;
  topBucket: GroupBucket | null;
  topBucketSharePct: number;
  dimName: string;
  growthPct: number | null;
  growthLabel: string;
  r2: number | null;
  activeFilterCount: number;
}): string {
  const parts: string[] = [];
  parts.push(
    `Đang phân tích <b>${fmtNum(params.filteredCount)}</b>/${fmtNum(params.totalCount)} bản ghi (${params.activeFilterCount > 0 ? `${params.activeFilterCount} bộ lọc đang bật` : 'toàn bộ phần đã nạp'}).`
  );
  parts.push(
    `Chỉ số <b>${escHtml(params.aggLabel)} ${escHtml(params.metricName)}</b> đạt <b>${escHtml(fmtNum(params.metricValue))}</b> (${params.sharePct.toFixed(1)}% so với phần đã nạp).`
  );
  if (params.topBucket) {
    parts.push(
      `Nhóm dẫn đầu theo <b>${escHtml(params.dimName)}</b> là <b>"${escHtml(params.topBucket.label)}"</b> với <b>${escHtml(fmtNum(params.topBucket.value))}</b> (${params.topBucketSharePct.toFixed(1)}% tỷ trọng).`
    );
  }
  if (params.growthPct !== null) {
    const dir = params.growthPct === 0 ? 'thay đổi' : params.growthPct > 0 ? 'tăng' : 'giảm';
    parts.push(
      `Xu hướng thời gian (${escHtml(params.growthLabel)}) <b>${dir} ${Math.abs(params.growthPct).toFixed(1)}%</b>${params.r2 !== null ? ` (độ khớp R2 = ${params.r2.toFixed(2)})` : ''}.`
    );
  }
  return parts.join(' ');
}

export function computePearsonMatrix(
  rows: string[][],
  numericCols: ColumnSchema[],
  parseNum: (v: string | undefined) => number | null
): { cols: ColumnSchema[]; matrix: number[][] } {
  const chosen = numericCols.slice(0, 8);
  const series = chosen.map((c) => rows.map((r) => parseNum(r[c.index])));
  const nCols = chosen.length;
  const mat: number[][] = Array.from({ length: nCols }, () => Array(nCols).fill(0));
  for (let i = 0; i < nCols; i++) {
    mat[i][i] = 1;
    for (let j = i + 1; j < nCols; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let k = 0; k < rows.length; k++) {
        const a = series[i][k];
        const b = series[j][k];
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      if (xs.length < 3) {
        mat[i][j] = 0;
        mat[j][i] = 0;
        continue;
      }
      const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
      const my = ys.reduce((s, v) => s + v, 0) / ys.length;
      let num = 0;
      let d1 = 0;
      let d2 = 0;
      for (let k = 0; k < xs.length; k++) {
        const dx = xs[k] - mx;
        const dy = ys[k] - my;
        num += dx * dy;
        d1 += dx * dx;
        d2 += dy * dy;
      }
      const r = d1 > 0 && d2 > 0 ? num / Math.sqrt(d1 * d2) : 0;
      mat[i][j] = r;
      mat[j][i] = r;
    }
  }
  return { cols: chosen, matrix: mat };
}

export function buildStandaloneHtmlReport(params: {
  title: string;
  pageName: string;
  narrativeHtml: string;
  kpiHtml: string;
  gridHtml: string;
  isDark: boolean;
}): string {
  const bg = params.isDark ? '#0b1120' : '#f3f2f1';
  const surf = params.isDark ? '#111827' : '#ffffff';
  const border = params.isDark ? 'rgba(148,163,184,0.25)' : '#d2d0ce';
  const text = params.isDark ? '#f1f5f9' : '#201f1e';
  const muted = params.isDark ? '#94a3b8' : '#605e5c';
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>Power BI Report — ${escHtml(params.title)}</title>
<style>
  :root {
    --pbi-surface: ${surf};
    --pbi-surface-2: ${params.isDark ? '#162033' : '#faf9f8'};
    --pbi-surface-3: ${params.isDark ? '#1e293b' : '#edebe9'};
    --pbi-border: ${border};
    --pbi-border-soft: ${border};
    --pbi-text: ${text};
    --pbi-text-2: ${muted};
    --pbi-muted: ${muted};
    --pbi-gold: #f2c811;
    --pbi-gold-deep: #b88b00;
    --pbi-accent: #118dff;
    --pbi-green: #107c10;
    --pbi-amber: #c87d00;
    --pbi-svg-grid: rgba(148,163,184,0.22);
    --pbi-svg-axis: ${muted};
    --pbi-svg-val: ${text};
  }
  body { margin: 0; padding: 20px; background: ${bg}; color: ${text}; font-family: 'Segoe UI', system-ui, sans-serif; font-size: 12px; }
  .rep-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #f2c811; padding-bottom: 10px; margin-bottom: 14px; }
  .pbi-narrative-banner { padding: 10px 14px; background: ${surf}; border: 1px solid ${border}; border-left: 4px solid #f2c811; border-radius: 6px; margin-bottom: 14px; }
  .pbi-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
  .pbi-kpi-card { background: ${surf}; border: 1px solid ${border}; border-top: 3px solid #118dff; border-radius: 6px; padding: 10px 12px; }
  .pbi-kpi-lbl { font-size: 10px; font-weight: 700; color: ${muted}; text-transform: uppercase; }
  .pbi-kpi-val { font-size: 20px; font-weight: 800; margin: 4px 0; }
  .pbi-kpi-sub { font-size: 10.5px; color: ${muted}; }
  .pbi-visual-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 12px; }
  .pbi-visual-card { background: ${surf}; border: 1px solid ${border}; border-radius: 6px; padding: 10px 12px; }
  .pbi-visual-card.span-4 { grid-column: span 4; }
  .pbi-visual-card.span-6 { grid-column: span 6; }
  .pbi-visual-card.span-8 { grid-column: span 8; }
  .pbi-visual-card.span-12 { grid-column: span 12; }
  .pbi-card-head { display: flex; justify-content: space-between; font-weight: 700; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 1px solid ${border}; }
  .pbi-card-tools, .pbi-resize-handle { display: none !important; }
  .pbi-chart-svg { width: 100%; height: auto; display: block; }
  .pbi-bars { display: flex; flex-direction: column; gap: 5px; }
  .pbi-bar-row { display: grid; grid-template-columns: 100px 1fr 58px; gap: 8px; align-items: center; }
  .pbi-bar-track { height: 12px; background: var(--pbi-surface-3); border-radius: 3px; overflow: hidden; }
  .pbi-bar-fill { height: 100%; }
  .pbi-donut-layout { display: flex; align-items: center; gap: 12px; }
  .pbi-donut-svg { width: 148px; height: 148px; }
  .pbi-leg-item { display: flex; align-items: center; gap: 6px; font-size: 11px; }
  .pbi-leg-dot { width: 9px; height: 9px; border-radius: 2px; }
  .pbi-matrix { width: 100%; border-collapse: collapse; font-size: 11px; }
  .pbi-matrix th, .pbi-matrix td { border-bottom: 1px solid ${border}; padding: 5px 7px; text-align: left; }
  @media print { body { background: #fff; color: #000; } }
</style>
</head>
<body>
  <div class="rep-head">
    <div>
      <div style="font-size:18px;font-weight:800;">Power BI Report: ${escHtml(params.title)}</div>
      <div style="color:${muted};font-size:11.5px;">Trang: ${escHtml(params.pageName)} • Xuất lúc ${new Date().toLocaleString('vi-VN')}</div>
    </div>
    <button onclick="window.print()" style="padding:6px 14px;background:#f2c811;border:1px solid #b88b00;border-radius:4px;font-weight:700;cursor:pointer;">In / Lưu PDF</button>
  </div>
  <div class="pbi-narrative-banner">${params.narrativeHtml}</div>
  <div class="pbi-kpi-grid">${params.kpiHtml}</div>
  <div class="pbi-visual-grid">${params.gridHtml}</div>
</body>
</html>`;
}
