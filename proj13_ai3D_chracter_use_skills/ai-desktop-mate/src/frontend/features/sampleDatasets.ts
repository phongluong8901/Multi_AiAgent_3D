import {
  ChartBarItem,
  ColumnChartSeries,
  CorrelationPair,
  IngestedFileAnalysis,
  NumericColStat,
} from '../../core/types';

export interface SampleDatasetOption {
  id: string;
  label: string;
  badge: string;
}

export const SAMPLE_DATASET_OPTIONS: SampleDatasetOption[] = [
  { id: 'ecommerce', label: 'Mẫu: E-Commerce & Lợi Nhuận (72 dòng)', badge: 'Bán lẻ' },
  { id: 'marketing', label: 'Mẫu: Marketing & ROI Chiến Dịch (60 dòng)', badge: 'Marketing' },
  { id: 'hr_ops', label: 'Mẫu: Nhân Sự & Hiệu Suất KPI (56 dòng)', badge: 'Nhân sự' },
];

function makePrng(seedInit: number) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
}

function computeDatasetAnalysis(
  fileName: string,
  fileType: string,
  columns: string[],
  rows: string[][],
  numericColIndices: number[],
  primaryCatIdx: number,
  primaryMetricIdx: number
): IngestedFileAnalysis {
  let missingCells = 0;
  const seenRow = new Set<string>();
  let duplicateRows = 0;

  for (const r of rows) {
    const key = r.join('\u0001');
    if (seenRow.has(key)) duplicateRows++;
    else seenRow.add(key);
    for (const c of r) {
      if (String(c ?? '').trim() === '') missingCells++;
    }
  }

  const totalCells = Math.max(1, rows.length * columns.length);
  const dqPenalty = ((missingCells + duplicateRows * 2) / totalCells) * 100;
  const dataQualityScore = Math.max(50, Math.min(100, round2(100 - dqPenalty)));

  const numericStats: NumericColStat[] = [];
  const parsedCols = new Map<number, Array<number | null>>();

  for (const ci of numericColIndices) {
    const colVals: Array<number | null> = [];
    const nums: number[] = [];
    let colMissing = 0;

    for (const r of rows) {
      const raw = String(r[ci] ?? '').trim();
      if (!raw) {
        colMissing++;
        colVals.push(null);
        continue;
      }
      const n = Number(raw.replace(/[,%$\s]/g, ''));
      if (Number.isFinite(n)) {
        nums.push(n);
        colVals.push(n);
      } else {
        colMissing++;
        colVals.push(null);
      }
    }
    parsedCols.set(ci, colVals);
    if (nums.length === 0) continue;

    const sorted = nums.slice().sort((a, b) => a - b);
    const sum = nums.reduce((s, v) => s + v, 0);
    const avg = sum / nums.length;
    const median = quantile(sorted, 0.5);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const loFence = q1 - 1.5 * iqr;
    const hiFence = q3 + 1.5 * iqr;
    const outlierCount = nums.filter((v) => v < loFence || v > hiFence).length;
    const variance = nums.reduce((s, v) => s + (v - avg) ** 2, 0) / nums.length;

    numericStats.push({
      column: columns[ci],
      count: nums.length,
      min: round2(sorted[0]),
      max: round2(sorted[sorted.length - 1]),
      avg: round2(avg),
      sum: round2(sum),
      median: round2(median),
      std_dev: round2(Math.sqrt(variance)),
      missing_count: colMissing,
      outlier_count: outlierCount,
    });
  }

  const correlationPairs: CorrelationPair[] = [];
  for (let i = 0; i < numericColIndices.length; i++) {
    for (let j = i + 1; j < numericColIndices.length; j++) {
      const ci = numericColIndices[i];
      const cj = numericColIndices[j];
      const a = parsedCols.get(ci) || [];
      const b = parsedCols.get(cj) || [];
      const xs: number[] = [];
      const ys: number[] = [];
      for (let k = 0; k < rows.length; k++) {
        if (a[k] !== null && b[k] !== null) {
          xs.push(a[k] as number);
          ys.push(b[k] as number);
        }
      }
      if (xs.length < 3) continue;
      const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
      const my = ys.reduce((s, v) => s + v, 0) / ys.length;
      let num = 0;
      let dx2 = 0;
      let dy2 = 0;
      for (let k = 0; k < xs.length; k++) {
        const dx = xs[k] - mx;
        const dy = ys[k] - my;
        num += dx * dy;
        dx2 += dx * dx;
        dy2 += dy * dy;
      }
      const den = Math.sqrt(dx2 * dy2);
      if (den > 1e-12) {
        correlationPairs.push({
          col_a: columns[ci],
          col_b: columns[cj],
          r: round2(num / den),
          n: xs.length,
        });
      }
    }
  }

  // Group-by primary category for default chart_series
  const catTotals = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[primaryCatIdx] ?? '').trim() || '(Trống)';
    const v = Number(String(r[primaryMetricIdx] ?? '').replace(/[,%$\s]/g, ''));
    if (!Number.isFinite(v)) continue;
    catTotals.set(k, (catTotals.get(k) || 0) + v);
  }
  const chartSeries: ChartBarItem[] = [...catTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([label, value]) => ({ label, value: round2(value) }));

  // Per-numeric-column series (aggregated by date or primary category for clean visualization)
  const columnCharts: ColumnChartSeries[] = numericColIndices.slice(0, 6).map((ci) => {
    const grp = new Map<string, number>();
    for (const r of rows) {
      const label = String(r[0] ?? '').slice(0, 7) || String(r[primaryCatIdx] ?? '');
      const v = Number(String(r[ci] ?? '').replace(/[,%$\s]/g, ''));
      if (!Number.isFinite(v)) continue;
      grp.set(label, (grp.get(label) || 0) + v);
    }
    const points = [...grp.entries()]
      .slice(0, 18)
      .map(([label, value]) => ({ label, value: round2(value) }));
    return {
      column_name: columns[ci],
      unit_or_kind: 'Giá trị',
      points,
    };
  });

  const csvPreview = [
    columns.join(','),
    ...rows.slice(0, 25).map((r) => r.join(',')),
  ].join('\n');

  return {
    file_name: fileName,
    file_path: `sample://${fileName}`,
    file_type: fileType,
    file_size_kb: Math.max(4, Math.round((csvPreview.length * (rows.length / 25)) / 1024)),
    row_count: rows.length,
    col_count: columns.length,
    columns,
    sample_rows: rows,
    numeric_stats: numericStats,
    chart_series: chartSeries,
    column_charts: columnCharts,
    raw_excerpt: csvPreview,
    quick_overview: `${rows.length} dòng x ${columns.length} cột | Dữ liệu mẫu chuẩn Data Analytics (${dataQualityScore}% sạch)`,
    data_quality_score: dataQualityScore,
    missing_cells: missingCells,
    duplicate_rows: duplicateRows,
    correlation_pairs: correlationPairs,
  };
}

function buildEcommerceSample(): IngestedFileAnalysis {
  const rand = makePrng(20261214);
  const columns = [
    'Ngay_Dat',
    'Khu_Vuc',
    'Kenh_Ban',
    'Danh_Muc',
    'Don_Hang',
    'Doanh_Thu',
    'Chi_Phi',
    'Loi_Nhuan',
    'Diem_Hai_Long',
  ];
  const regions = ['TP.HCM', 'Ha Noi', 'Da Nang', 'Can Tho', 'Hai Phong'];
  const regionWeights = [1.85, 1.45, 0.72, 0.45, 0.38]; // Pareto 80/20 pattern
  const channels = ['Shopee', 'Website', 'TikTok Shop', 'Cua Hang'];
  const categories = ['Dien Tu', 'Thoi Trang', 'Gia Dung', 'Phu Kien'];
  const catBase = [28, 17, 21, 12];

  const rows: string[][] = [];
  for (let i = 0; i < 72; i++) {
    const monthOffset = Math.floor(i / 6); // 12 months of 2026
    const day = 3 + ((i % 6) * 4) + Math.floor(rand() * 2);
    const mm = String(monthOffset + 1).padStart(2, '0');
    const dd = String(Math.min(28, day)).padStart(2, '0');
    const dateStr = `2026-${mm}-${dd}`;

    const regIdx = i % 10 < 4 ? 0 : i % 10 < 7 ? 1 : 2 + (i % 3);
    const chIdx = (i + Math.floor(rand() * 2)) % channels.length;
    const catIdx = i % categories.length;

    const growthFactor = 1 + monthOffset * 0.065;
    const orders = Math.max(8, Math.round((24 + rand() * 26) * regionWeights[regIdx] * growthFactor));
    const revBase = orders * catBase[catIdx] * (0.88 + rand() * 0.28);
    let revenue = Math.round(revBase);
    let cost = Math.round(revenue * (0.54 + rand() * 0.14));

    // Deliberate IQR outliers & anomalies for analyst detection
    if (i === 53) {
      revenue = 8450;
      cost = 3210;
    } else if (i === 67) {
      revenue = 7620;
      cost = 2980;
    }

    const profit = revenue - cost;
    const rating = i === 38 ? '' : (3.9 + rand() * 1.05).toFixed(2);
    rows.push([
      dateStr,
      regions[regIdx],
      channels[chIdx],
      categories[catIdx],
      String(orders),
      String(revenue),
      String(cost),
      String(profit),
      rating,
    ]);
  }
  // 1 deliberate duplicate row for Power Query Deduplicate showcase
  rows[30] = rows[29].slice();

  return computeDatasetAnalysis(
    'sample_ecommerce_2026.xlsx',
    'SAMPLE',
    columns,
    rows,
    [4, 5, 6, 7, 8],
    1,
    5
  );
}

function buildMarketingSample(): IngestedFileAnalysis {
  const rand = makePrng(998877);
  const columns = [
    'Ngay_Chay',
    'Kenh_QC',
    'Chien_Dich',
    'Luot_Hien_Thi',
    'Clicks',
    'Chuyen_Doi',
    'Ngan_Sach',
    'Doanh_Thu_QC',
    'ROI_Pct',
  ];
  const channels = ['Google Ads', 'Facebook Ads', 'TikTok Ads', 'Email Auto', 'YouTube'];
  const channelMult = [1.7, 1.4, 1.15, 0.65, 0.55];
  const campaigns = ['Tet_Sale', 'Brand_Boost', 'Flash_Deal', 'Retargeting'];

  const rows: string[][] = [];
  for (let i = 0; i < 60; i++) {
    const mo = Math.floor(i / 5) + 1;
    const day = 2 + (i % 5) * 5;
    const dateStr = `2026-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const cIdx = i % 7 < 3 ? 0 : i % 7 < 5 ? 1 : 2 + (i % 3);
    const campIdx = i % campaigns.length;
    const mult = channelMult[cIdx] * (1 + mo * 0.045);

    const impressions = Math.round((12000 + rand() * 18000) * mult);
    const clicks = Math.round(impressions * (0.024 + rand() * 0.028));
    const conv = Math.max(5, Math.round(clicks * (0.045 + rand() * 0.04)));
    let budget = Math.round((450 + rand() * 550) * mult);
    let rev = Math.round(conv * (48 + rand() * 24));
    if (i === 44) {
      rev = 19800;
      budget = 1450;
    }
    const roi = budget > 0 ? round2(((rev - budget) / budget) * 100) : 0;

    rows.push([
      dateStr,
      channels[cIdx],
      campaigns[campIdx],
      String(impressions),
      String(clicks),
      String(conv),
      String(budget),
      String(rev),
      String(roi),
    ]);
  }

  return computeDatasetAnalysis(
    'sample_marketing_roi_2026.csv',
    'SAMPLE',
    columns,
    rows,
    [3, 4, 5, 6, 7, 8],
    1,
    7
  );
}

function buildHrOpsSample(): IngestedFileAnalysis {
  const rand = makePrng(554433);
  const columns = [
    'Thang_Danh_Gia',
    'Phong_Ban',
    'Cap_Bac',
    'So_Du_An',
    'Gio_Lam_Viec',
    'Diem_KPI',
    'Luong_Co_Ban',
    'Thuong_Hieu_Suat',
  ];
  const depts = ['Ky Thuat', 'Kinh Doanh', 'San Pham', 'Marketing', 'Van Hanh'];
  const levels = ['Senior', 'Middle', 'Junior', 'Lead'];

  const rows: string[][] = [];
  for (let i = 0; i < 56; i++) {
    const mo = (i % 8) + 1;
    const dateStr = `2026-${String(mo).padStart(2, '0')}-15`;
    const dIdx = i % 8 < 3 ? 0 : i % 8 < 5 ? 1 : 2 + (i % 3);
    const lIdx = i % levels.length;

    const projects = Math.max(1, Math.round(2 + rand() * 6 + (lIdx === 3 ? 3 : 0)));
    const hours = Math.round(155 + rand() * 45);
    let kpi = round2(Math.min(100, 68 + projects * 2.8 + rand() * 14));
    const baseSalary = Math.round((16 + (3 - lIdx) * 6 + rand() * 5) * 100) / 100;
    let bonus = round2(baseSalary * (kpi >= 88 ? 0.35 : 0.14) * (0.85 + rand() * 0.3));
    if (i === 49) {
      kpi = 99.5;
      bonus = 24.8;
    }

    rows.push([
      dateStr,
      depts[dIdx],
      levels[lIdx],
      String(projects),
      String(hours),
      String(kpi),
      String(baseSalary),
      String(bonus),
    ]);
  }

  return computeDatasetAnalysis(
    'sample_hr_kpi_2026.csv',
    'SAMPLE',
    columns,
    rows,
    [3, 4, 5, 6, 7],
    1,
    5
  );
}

export function buildSampleFileAnalysis(sampleId: string): IngestedFileAnalysis {
  if (sampleId === 'marketing') return buildMarketingSample();
  if (sampleId === 'hr_ops') return buildHrOpsSample();
  return buildEcommerceSample();
}
