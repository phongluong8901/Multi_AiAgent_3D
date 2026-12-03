import { fireAnimationTrigger } from '../../core/animationBinder';
import { IngestedFileAnalysis } from '../../core/types';

export interface FileDashboardRenderDeps {
  cachedSummary?: string;
  closeOtherPopupModals: () => void;
  syncHitbox: (force: boolean) => void;
}

export function renderFileAnalyticsDashboard(
  analysis: IngestedFileAnalysis,
  deps: FileDashboardRenderDeps
) {
  const modal = document.getElementById('file-dashboard-modal');
  if (!modal) return;
  deps.closeOtherPopupModals();

  const titleEl = document.getElementById('fd-title');
  const metaEl = document.getElementById('fd-meta');
  const kpiGrid = document.getElementById('fd-kpi-grid');
  const aiSec = document.getElementById('fd-ai-summary-section');
  const aiBox = document.getElementById('fd-ai-summary-box');
  const chartSec = document.getElementById('fd-chart-section');
  const colTabsEl = document.getElementById('fd-col-tabs');
  const typeTabsEl = document.getElementById('fd-chart-type-tabs');
  const scatterControlsEl = document.getElementById('fd-scatter-controls');
  const insightsEl = document.getElementById('fd-expert-insights');
  const chartBars = document.getElementById('fd-chart-bars');
  const statsSec = document.getElementById('fd-stats-section');
  const statsGrid = document.getElementById('fd-stats-grid');
  const tableSec = document.getElementById('fd-table-section');
  const tableWrap = document.getElementById('fd-table-wrap');
  const excerptSec = document.getElementById('fd-excerpt-section');
  const excerptBox = document.getElementById('fd-excerpt-box');

  if (titleEl) titleEl.textContent = `[${analysis.file_type} DASHBOARD] ${analysis.file_name}`;
  if (metaEl) metaEl.textContent = analysis.quick_overview;

  if (aiSec && aiBox) {
    if (deps.cachedSummary) {
      aiSec.style.display = 'block';
      aiBox.textContent = deps.cachedSummary;
    } else {
      aiSec.style.display = 'none';
      aiBox.textContent = '';
    }
  }

  if (kpiGrid) {
    kpiGrid.innerHTML = '';
    const kpis = [
      { label: 'Định dạng', value: analysis.file_type },
      { label: 'Dung lượng', value: `${analysis.file_size_kb} KB` },
      { label: analysis.file_type === 'PDF' ? 'Số trang' : 'Số dòng', value: String(analysis.row_count) },
      { label: 'Số cột / Trường', value: String(analysis.col_count) },
    ];
    for (const k of kpis) {
      const box = document.createElement('div');
      box.className = 'fd-kpi-card';
      box.innerHTML = `<div class="fd-kpi-lbl">${k.label}</div><div class="fd-kpi-val">${k.value}</div>`;
      kpiGrid.appendChild(box);
    }
  }

  if (chartSec && chartBars && colTabsEl && typeTabsEl && scatterControlsEl && insightsEl) {
    void import('../components/dataChartEngine').then(({ renderDataExpertDashboardCharts }) => {
      renderDataExpertDashboardCharts(analysis, {
        chartSec,
        colTabsEl,
        typeTabsEl,
        scatterControlsEl,
        insightsEl,
        chartCanvasEl: chartBars,
      });
    });
  }

  if (statsSec && statsGrid) {
    if (analysis.numeric_stats.length > 0) {
      statsSec.style.display = 'block';
      statsGrid.innerHTML = '';
      for (const st of analysis.numeric_stats.slice(0, 6)) {
        const card = document.createElement('div');
        card.className = 'fd-stat-card';
        card.innerHTML = `<div class="fd-stat-col">${st.column}</div><div class="fd-stat-nums">Min: <b>${st.min}</b> | Avg: <b>${st.avg}</b> | Max: <b>${st.max}</b> | Sum: <b>${st.sum}</b></div>`;
        statsGrid.appendChild(card);
      }
    } else {
      statsSec.style.display = 'none';
    }
  }

  if (tableSec && tableWrap) {
    if (analysis.sample_rows.length > 0 && analysis.columns.length > 0) {
      tableSec.style.display = 'block';
      tableWrap.innerHTML = '';
      const tbl = document.createElement('table');
      tbl.className = 'fd-table';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const col of analysis.columns.slice(0, 8)) {
        const th = document.createElement('th');
        th.textContent = col;
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tbody = document.createElement('tbody');
      for (const r of analysis.sample_rows.slice(0, 12)) {
        const tr = document.createElement('tr');
        for (let ci = 0; ci < Math.min(8, analysis.columns.length); ci++) {
          const td = document.createElement('td');
          td.textContent = r[ci] ?? '';
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      tableWrap.appendChild(tbl);
    } else {
      tableSec.style.display = 'none';
    }
  }

  if (excerptSec && excerptBox) {
    if (analysis.raw_excerpt && analysis.file_type !== 'CSV') {
      excerptSec.style.display = 'block';
      excerptBox.textContent = analysis.raw_excerpt;
    } else {
      excerptSec.style.display = 'none';
    }
  }

  modal.style.display = 'flex';
  fireAnimationTrigger('event', 'panel:file-dashboard-modal', 'enter');
  deps.syncHitbox(true);
}
