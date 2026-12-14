/**
 * Pre-built Zero-Token DuckUI CSS Design System + window.DuckUI Runtime SDK.
 * Injected automatically into generated Live Web Apps so models focus on domain logic
 * while keeping UI crisp, fast, and consistent.
 */

export const DUCK_UI_CSS = `
:root {
  --dui-bg: #0b0f19;
  --dui-surface: #111827;
  --dui-elevated: #172033;
  --dui-border: rgba(148, 163, 184, 0.16);
  --dui-text: #f1f5f9;
  --dui-muted: #94a3b8;
  --dui-accent: #38bdf8;
  --dui-success: #10b981;
  --dui-warning: #f59e0b;
  --dui-danger: #ef4444;
  --dui-radius: 10px;
  --dui-radius-lg: 14px;
  --dui-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  --dui-font: Inter, 'Segoe UI', system-ui, -apple-system, sans-serif;
}

:where(*, *::before, *::after) { box-sizing: border-box; }
:where(body) {
  margin: 0;
  background: var(--dui-bg);
  color: var(--dui-text);
  font-family: var(--dui-font);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
:where(::-webkit-scrollbar) { width: 8px; height: 8px; }
:where(::-webkit-scrollbar-track) { background: transparent; }
:where(::-webkit-scrollbar-thumb) { background: rgba(148, 163, 184, 0.25); border-radius: 999px; }
:where(::-webkit-scrollbar-thumb:hover) { background: rgba(148, 163, 184, 0.42); }

.dui-app { min-height: 100vh; padding: 20px 24px; max-width: 1280px; margin: 0 auto; }
.dui-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 18px; flex-wrap: wrap; }
.dui-header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dui-title { font-size: 20px; font-weight: 700; letter-spacing: -0.015em; margin: 0; color: var(--dui-text); display: inline-flex; align-items: center; gap: 8px; }
.dui-subtitle { font-size: 13px; color: var(--dui-muted); margin: 2px 0 0; }
.dui-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dui-stack { display: flex; flex-direction: column; gap: 12px; }
.dui-spacer { flex: 1 1 auto; }
.dui-search-bar { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }
.dui-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
.dui-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.dui-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.dui-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.dui-grid > *, .dui-grid-2 > *, .dui-grid-3 > *, .dui-grid-4 > *, .dui-hero-grid > * { min-width: 0; }
@media (max-width: 720px) {
  .dui-app { padding: 14px; }
  .dui-grid-2, .dui-grid-3, .dui-grid-4, .dui-hero-grid { grid-template-columns: minmax(0, 1fr); }
}

.dui-card { background: var(--dui-surface); border: 1px solid var(--dui-border); border-radius: var(--dui-radius-lg); padding: 16px; color: var(--dui-text); box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2); min-width: 0; overflow: hidden; }
.dui-card-hover { transition: border-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease; }
.dui-card-hover:hover { border-color: color-mix(in srgb, var(--dui-accent) 45%, transparent); transform: translateY(-1px); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28); }
.dui-panel { background: var(--dui-elevated); border: 1px solid var(--dui-border); border-radius: var(--dui-radius); padding: 12px; color: var(--dui-text); min-width: 0; }
.dui-divider { border: 0; border-top: 1px solid var(--dui-border); margin: 12px 0; }

.dui-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 34px; padding: 0 13px; border-radius: var(--dui-radius);
  border: 1px solid var(--dui-border); background: var(--dui-elevated); color: var(--dui-text);
  font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap;
  transition: filter 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}
.dui-btn svg { width: 15px; height: 15px; flex-shrink: 0; }
.dui-btn:hover:not(:disabled) { filter: brightness(1.12); }
.dui-btn:focus-visible { outline: 2px solid var(--dui-accent); outline-offset: 2px; }
.dui-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dui-btn-primary { background: var(--dui-accent); border-color: transparent; color: #0b0f19; }
.dui-btn-ghost { background: transparent; border-color: transparent; color: var(--dui-muted); }
.dui-btn-ghost:hover:not(:disabled) { background: rgba(148, 163, 184, 0.12); color: var(--dui-text); filter: none; }
.dui-btn-danger { background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.35); color: #fca5a5; }
.dui-btn-sm { height: 28px; padding: 0 10px; font-size: 12px; border-radius: 8px; }
.dui-btn-icon { width: 34px; height: 34px; padding: 0; }
.dui-btn-sm.dui-btn-icon { width: 28px; height: 28px; }

.dui-field { display: flex; flex-direction: column; gap: 6px; }
.dui-label { font-size: 12px; font-weight: 600; color: var(--dui-muted); }
.dui-input, .dui-select, .dui-textarea {
  width: 100%; height: 36px; padding: 8px 12px; background: #0f1626;
  border: 1px solid var(--dui-border); border-radius: var(--dui-radius);
  color: var(--dui-text); font-family: inherit; font-size: 13px; outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.dui-textarea { height: auto; min-height: 90px; resize: vertical; }
.dui-input:focus, .dui-select:focus, .dui-textarea:focus {
  border-color: var(--dui-accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dui-accent) 25%, transparent);
}
.dui-checkbox { accent-color: var(--dui-accent); width: 16px; height: 16px; cursor: pointer; }

.dui-badge {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
  background: var(--dui-elevated); border: 1px solid var(--dui-border); color: var(--dui-text);
}
.dui-badge-accent { background: color-mix(in srgb, var(--dui-accent) 16%, transparent); border-color: color-mix(in srgb, var(--dui-accent) 35%, transparent); color: var(--dui-accent); }
.dui-badge-success { background: rgba(16, 185, 129, 0.15); border-color: rgba(16, 185, 129, 0.35); color: #34d399; }
.dui-badge-warning { background: rgba(245, 158, 11, 0.15); border-color: rgba(245, 158, 11, 0.35); color: #fbbf24; }
.dui-badge-danger { background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.35); color: #f87171; }
.dui-chip {
  display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 500;
  padding: 4px 10px; border-radius: 999px; background: var(--dui-elevated);
  border: 1px solid var(--dui-border); color: var(--dui-text); cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.dui-chip:hover { border-color: var(--dui-accent); }

.dui-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dui-table th {
  position: sticky; top: 0; background: var(--dui-surface); text-align: left;
  padding: 10px 12px; font-size: 12px; font-weight: 600; color: var(--dui-muted);
  text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid var(--dui-border);
}
.dui-table td { padding: 10px 12px; border-bottom: 1px solid var(--dui-border); vertical-align: middle; }
.dui-table tbody tr:hover { background: rgba(148, 163, 184, 0.06); }

.dui-stat { display: flex; flex-direction: column; gap: 4px; }
.dui-stat-label { font-size: 12px; font-weight: 600; color: var(--dui-muted); }
.dui-stat-value { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--dui-text); }

.dui-progress { height: 8px; border-radius: 999px; background: var(--dui-elevated); overflow: hidden; }
.dui-progress-bar { height: 100%; background: var(--dui-accent); border-radius: 999px; transition: width 0.25s ease; }

.dui-empty { text-align: center; color: var(--dui-muted); border: 1px dashed var(--dui-border); border-radius: var(--dui-radius-lg); padding: 28px 16px; font-size: 13px; }

.dui-tabs { display: inline-flex; align-items: center; gap: 4px; background: var(--dui-elevated); border: 1px solid var(--dui-border); padding: 3px; border-radius: var(--dui-radius); }
.dui-tab { background: transparent; border: 0; color: var(--dui-muted); font-family: inherit; font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 8px; cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease; }
.dui-tab:hover { color: var(--dui-text); }
.dui-tab.is-active { background: var(--dui-surface); color: var(--dui-text); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.28); }

.dui-kbd { display: inline-flex; align-items: center; padding: 1px 6px; font-size: 11px; font-weight: 600; color: var(--dui-muted); background: var(--dui-elevated); border: 1px solid var(--dui-border); border-radius: 6px; font-family: ui-monospace, monospace; }

.dui-dropzone { min-height: 120px; border-radius: var(--dui-radius); transition: background-color 0.15s ease, outline-color 0.15s ease; }
.dui-drag-over { outline: 2px dashed var(--dui-accent); outline-offset: -2px; background: color-mix(in srgb, var(--dui-accent) 8%, transparent); }
.dui-dragging { opacity: 0.45; }

.dui-muted { color: var(--dui-muted); }
.dui-num { font-variant-numeric: tabular-nums; }
.dui-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dui-hidden { display: none !important; }

@keyframes duiToastIn {
  from { opacity: 0; transform: translateY(10px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.dui-toast-host { position: fixed; bottom: 18px; right: 18px; z-index: 99999; display: flex; flex-direction: column; gap: 8px; pointer-events: none; max-width: min(360px, 90vw); }
.dui-toast {
  pointer-events: auto; background: var(--dui-elevated); color: var(--dui-text);
  border: 1px solid var(--dui-border); border-left: 3px solid var(--dui-accent);
  padding: 10px 14px; border-radius: var(--dui-radius); box-shadow: var(--dui-shadow);
  font-size: 13px; font-weight: 500; animation: duiToastIn 0.18s ease-out;
}
.dui-toast-info { border-left-color: var(--dui-accent); }
.dui-toast-success { border-left-color: var(--dui-success); }
.dui-toast-warning { border-left-color: var(--dui-warning); }
.dui-toast-danger { border-left-color: var(--dui-danger); }

.dui-modal-backdrop {
  position: fixed; inset: 0; background: rgba(2, 6, 23, 0.65); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; z-index: 99998; padding: 16px;
}
.dui-modal {
  background: var(--dui-surface); border: 1px solid var(--dui-border);
  border-radius: var(--dui-radius-lg); box-shadow: var(--dui-shadow);
  width: min(460px, 92vw); padding: 18px; color: var(--dui-text);
}
.dui-modal-title { font-size: 16px; font-weight: 700; margin: 0; color: var(--dui-text); }
.dui-modal-body { margin: 10px 0 16px; font-size: 13.5px; color: var(--dui-text); }
.dui-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

.dui-hero {
  background: radial-gradient(circle at top right, color-mix(in srgb, var(--dui-accent) 22%, transparent), transparent 58%), linear-gradient(145deg, #131c31 0%, var(--dui-surface) 100%);
  border: 1px solid color-mix(in srgb, var(--dui-accent) 32%, var(--dui-border));
  border-radius: var(--dui-radius-lg);
  padding: 20px 22px;
  color: var(--dui-text);
  box-shadow: 0 12px 32px rgba(2, 6, 23, 0.42);
}
.dui-hero-grid {
  display: grid;
  grid-template-columns: minmax(220px, 1.05fr) minmax(240px, 1fr);
  gap: 20px;
  align-items: center;
}
.dui-stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dui-stat-card {
  background: rgba(11, 15, 25, 0.52);
  border: 1px solid var(--dui-border);
  border-radius: var(--dui-radius);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dui-hero-metric {
  font-size: 44px;
  font-weight: 800;
  line-height: 1.04;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--dui-text);
}
.dui-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 6px;
  scroll-snap-type: x proximity;
}
.dui-day-card, .dui-hour-card {
  flex: 0 0 auto;
  min-width: 96px;
  padding: 12px 10px;
  border-radius: var(--dui-radius);
  background: var(--dui-surface);
  border: 1px solid var(--dui-border);
  text-align: center;
  cursor: pointer;
  scroll-snap-align: start;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
}
.dui-day-card:hover, .dui-hour-card:hover {
  border-color: color-mix(in srgb, var(--dui-accent) 45%, transparent);
  transform: translateY(-1px);
}
.dui-day-card.is-active, .dui-hour-card.is-active {
  border-color: var(--dui-accent);
  background: color-mix(in srgb, var(--dui-accent) 12%, var(--dui-surface));
}
.dui-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--dui-border);
  background: var(--dui-elevated);
  color: var(--dui-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.dui-pill:hover { color: var(--dui-text); border-color: color-mix(in srgb, var(--dui-accent) 40%, transparent); }
.dui-pill.is-active { background: var(--dui-accent); color: #0b0f19; border-color: transparent; }
.dui-chart-wrap { position: relative; width: 100%; min-width: 0; overflow: visible; border-radius: var(--dui-radius); }
.dui-chart-svg { display: block; width: 100%; max-width: 100%; overflow: visible; user-select: none; }
.dui-chart-hit { cursor: crosshair; }
.dui-chart-bar { transition: opacity 0.14s ease, filter 0.14s ease; cursor: pointer; }
.dui-chart-bar:hover, .dui-chart-bar.is-hover { filter: brightness(1.18); }
.dui-chart-tooltip {
  position: absolute; z-index: 20; pointer-events: none; opacity: 0; transform: translate(-50%, -100%);
  background: rgba(9, 13, 24, 0.96); border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 8px; padding: 5px 9px; font-size: 11.5px; line-height: 1.35;
  color: #f8fafc; box-shadow: 0 8px 20px rgba(2, 6, 23, 0.55); white-space: nowrap;
  transition: opacity 0.12s ease;
}
.dui-chart-tooltip.is-visible { opacity: 1; }
.dui-chart-tooltip-lbl { color: #94a3b8; font-size: 10.5px; margin-bottom: 1px; }
.dui-chart-tooltip-val { font-weight: 700; font-variant-numeric: tabular-nums; color: #f8fafc; }
.dui-donut-wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 16px; width: 100%; min-width: 0; }
.dui-donut-legend { flex: 1 1 180px; min-width: 0; display: flex; flex-direction: column; gap: 6px; max-height: 190px; overflow-y: auto; padding-right: 4px; }
.dui-donut-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 6px; border-radius: 6px; cursor: pointer; transition: background-color 0.14s ease; }
.dui-donut-row:hover, .dui-donut-row.is-active { background: rgba(148, 163, 184, 0.12); }
.dui-chart-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 6px; font-size: 11.5px; color: var(--dui-muted); }
.dui-chart-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.dui-chart-legend-dot { width: 8px; height: 8px; border-radius: 999px; flex-shrink: 0; }
.dui-chart-tooltip-val { font-weight: 700; font-variant-numeric: tabular-nums; color: #f8fafc; white-space: pre-line; }
.dui-heatmap-grid { display: grid; gap: 3px; width: 100%; }
.dui-heatmap-cell { aspect-ratio: 1; border-radius: 4px; transition: transform 0.12s ease, filter 0.12s ease; cursor: pointer; }
.dui-heatmap-cell:hover { transform: scale(1.14); filter: brightness(1.2); }
.dui-table-wrap { width: 100%; min-width: 0; overflow-x: auto; border-radius: var(--dui-radius); }
`;

export const DUCK_UI_SDK_JS = `
(function(){
  if (window.DuckUI) return;

  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    rain: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    wind: '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>',
    droplet: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
    thermometer: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    'trending-down': '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'cloud-sun': '<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
    'cloud-rain': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    'cloud-lightning': '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>',
    snowflake: '<line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
    gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    sunrise: '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
    sunset: '<path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m16 6-4 4-4-4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
    wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    'hard-drive': '<line x1="22" y1="12" x2="2" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" y1="16" x2="6.01" y2="16"/><line x1="10" y1="16" x2="10.01" y2="16"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'
  };

  var ICON_ALIASES = {
    server: 'cpu',
    monitor: 'activity',
    hdd: 'hard-drive',
    disk: 'hard-drive',
    drive: 'hard-drive',
    memory: 'cpu',
    chip: 'cpu',
    wifi: 'globe',
    network: 'globe',
    play: 'arrow-right',
    pause: 'clock',
    'bell-ring': 'bell',
    'file-text': 'info',
    code: 'terminal',
    link: 'external-link',
    'alert-circle': 'alert-triangle',
    zap: 'bolt'
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    var p = prefix ? String(prefix) + '_' : 'id_';
    return p + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getToastHost() {
    var host = document.querySelector('.dui-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.className = 'dui-toast-host';
      (document.body || document.documentElement).appendChild(host);
    }
    return host;
  }

  function toast(message, type, ms) {
    var kind = type === 'success' || type === 'warning' || type === 'danger' ? type : 'info';
    var dur = typeof ms === 'number' && ms > 0 ? ms : 2600;
    var host = getToastHost();
    var item = document.createElement('div');
    item.className = 'dui-toast dui-toast-' + kind;
    item.textContent = String(message == null ? '' : message);
    host.appendChild(item);
    setTimeout(function(){
      if (item.parentNode) item.parentNode.removeChild(item);
    }, dur);
  }

  function createDialog(title, okText, cancelText, danger, setupBody, onOkVal) {
    return new Promise(function(resolve){
      var backdrop = document.createElement('div');
      backdrop.className = 'dui-modal-backdrop';
      var modal = document.createElement('div');
      modal.className = 'dui-modal';
      var h = document.createElement('h3');
      h.className = 'dui-modal-title';
      h.textContent = title || 'Thông báo';
      var body = document.createElement('div');
      body.className = 'dui-modal-body';
      setupBody(body);

      var actions = document.createElement('div');
      actions.className = 'dui-modal-actions';
      var btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.className = 'dui-btn';
      btnCancel.textContent = cancelText || 'Hủy';
      var btnOk = document.createElement('button');
      btnOk.type = 'button';
      btnOk.className = 'dui-btn ' + (danger ? 'dui-btn-danger' : 'dui-btn-primary');
      btnOk.textContent = okText || 'Xác nhận';
      actions.appendChild(btnCancel);
      actions.appendChild(btnOk);
      modal.appendChild(h);
      modal.appendChild(body);
      modal.appendChild(actions);
      backdrop.appendChild(modal);
      (document.body || document.documentElement).appendChild(backdrop);

      var settled = false;
      function cleanup(val) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        resolve(val);
      }
      function onKey(ev) {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          cleanup(onOkVal(false, body));
        } else if (ev.key === 'Enter' && (!ev.target || ev.target.tagName !== 'TEXTAREA')) {
          ev.preventDefault();
          cleanup(onOkVal(true, body));
        }
      }
      document.addEventListener('keydown', onKey);
      backdrop.addEventListener('click', function(ev){
        if (ev.target === backdrop) cleanup(onOkVal(false, body));
      });
      btnCancel.addEventListener('click', function(){ cleanup(onOkVal(false, body)); });
      btnOk.addEventListener('click', function(){ cleanup(onOkVal(true, body)); });
    });
  }

  function confirmBox(message, opts) {
    var o = opts || {};
    return createDialog(
      o.title || 'Xác nhận thao tác',
      o.okText || 'Xác nhận',
      o.cancelText || 'Hủy',
      Boolean(o.danger),
      function(body){
        var p = document.createElement('p');
        p.style.margin = '0';
        p.textContent = String(message == null ? '' : message);
        body.appendChild(p);
      },
      function(ok){ return Boolean(ok); }
    );
  }

  function promptBox(message, opts) {
    var o = opts || {};
    var inp = null;
    return createDialog(
      o.title || 'Nhập thông tin',
      o.okText || 'Xác nhận',
      o.cancelText || 'Hủy',
      false,
      function(body){
        if (message) {
          var lbl = document.createElement('label');
          lbl.className = 'dui-label';
          lbl.style.display = 'block';
          lbl.style.marginBottom = '8px';
          lbl.textContent = String(message);
          body.appendChild(lbl);
        }
        inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'dui-input';
        inp.placeholder = o.placeholder || '';
        inp.value = o.value != null ? String(o.value) : '';
        body.appendChild(inp);
        setTimeout(function(){ if (inp) inp.focus(); }, 20);
      },
      function(ok){ return ok && inp ? inp.value : null; }
    );
  }

  function openModal(opts) {
    var o = opts || {};
    return createDialog(
      o.title || 'Chi tiết',
      o.okText || 'Lưu',
      o.cancelText || 'Hủy',
      Boolean(o.danger),
      function(body){
        body.innerHTML = o.bodyHtml || '';
        setTimeout(function(){
          var first = body.querySelector('input, select, textarea');
          if (first && typeof first.focus === 'function') first.focus();
        }, 20);
      },
      function(ok, body){ return ok ? body : null; }
    );
  }

  function icon(name, size) {
    var key = String(name || '').toLowerCase();
    var path = ICONS[key] || ICONS[ICON_ALIASES[key]];
    if (!path) return '';
    var s = typeof size === 'number' && size > 0 ? size : 16;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  function formatDate(v) {
    try {
      var d = v instanceof Date ? v : new Date(v);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return String(v || '');
    }
  }

  function formatNumber(n) {
    var num = Number(n);
    if (!isFinite(num)) return '0';
    return num.toLocaleString('vi-VN');
  }

  function formatMoney(n, currency) {
    var cur = currency || 'VND';
    var num = Number(n);
    if (!isFinite(num)) num = 0;
    try {
      return num.toLocaleString('vi-VN') + ' ' + cur;
    } catch (_) {
      return String(num) + ' ' + cur;
    }
  }

  function toCSV(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return '';
    var keys = Object.keys(rows[0] || {});
    function cell(val) {
      var s = val == null ? '' : String(val);
      if (/[,"\\n\\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var lines = [keys.map(cell).join(',')];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      lines.push(keys.map(function(k){ return cell(r[k]); }).join(','));
    }
    return lines.join('\\n');
  }

  function download(filename, text, mime) {
    var blob = new Blob([String(text == null ? '' : text)], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'export.txt';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(function(){
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function debounce(fn, ms) {
    var timer = null;
    var wait = typeof ms === 'number' ? ms : 200;
    return function() {
      var ctx = this;
      var args = arguments;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function(){ fn.apply(ctx, args); }, wait);
    };
  }

  function setAccent(hex) {
    if (/^#[0-9a-fA-F]{3,8}$/.test(String(hex || ''))) {
      document.documentElement.style.setProperty('--dui-accent', hex);
    }
  }

  function autoRefresh(fn, intervalSec) {
    if (typeof fn !== 'function') return { stop: function(){} };
    var ms = Math.max(15, Number(intervalSec) || 60) * 1000;
    var stopped = false;
    var id = setInterval(function() {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      try { fn(); } catch (_) {}
    }, ms);
    return {
      stop: function() {
        stopped = true;
        clearInterval(id);
      }
    };
  }

  function formatCompact(n) {
    var num = Number(n);
    if (!isFinite(num)) return '0';
    var abs = Math.abs(num);
    if (abs >= 1000000000) return (num / 1000000000).toFixed(abs >= 10000000000 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (abs >= 1000000) return (num / 1000000).toFixed(abs >= 10000000 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (abs >= 10000) return (num / 1000).toFixed(abs >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k';
    if (abs >= 100 || Number.isInteger(num)) return Math.round(num * 10) / 10 + '';
    return num.toFixed(1).replace(/\.0$/, '');
  }

  function truncateChartLabel(s, maxLen) {
    var str = String(s == null ? '' : s);
    return str.length > maxLen ? str.slice(0, Math.max(2, maxLen - 1)) + '..' : str;
  }

  function encodeChartSpec(spec) {
    try {
      return escapeHtml(JSON.stringify(spec));
    } catch (_) {
      return '';
    }
  }

  function buildSmoothPath(coords) {
    if (!coords || coords.length === 0) return '';
    if (coords.length === 1) return 'M ' + coords[0].x + ' ' + coords[0].y;
    if (coords.length === 2) return 'M ' + coords[0].x + ' ' + coords[0].y + ' L ' + coords[1].x + ' ' + coords[1].y;
    var d = 'M ' + coords[0].x + ' ' + coords[0].y;
    for (var i = 0; i < coords.length - 1; i++) {
      var p0 = coords[Math.max(0, i - 1)];
      var p1 = coords[i];
      var p2 = coords[i + 1];
      var p3 = coords[Math.min(coords.length - 1, i + 2)];
      var cp1x = p1.x + (p2.x - p0.x) / 6;
      var cp1y = p1.y + (p2.y - p0.y) / 6;
      var cp2x = p2.x - (p3.x - p1.x) / 6;
      var cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C ' + cp1x.toFixed(1) + ' ' + cp1y.toFixed(1) + ', ' + cp2x.toFixed(1) + ' ' + cp2y.toFixed(1) + ', ' + p2.x + ' ' + p2.y;
    }
    return d;
  }

  function renderLineSvgInner(w, points, opts) {
    var arr = Array.isArray(points) ? points : [];
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height >= 90 ? Math.round(o.height) : 190;
    var width = Math.max(220, Math.round(Number(w) || 540));
    var color = o.color || 'var(--dui-accent)';
    var unit = o.unit ? String(o.unit) : '';
    var smooth = o.smooth !== false;
    var vals = arr.map(function(p){ var n = Number(p && p.value); return isFinite(n) ? n : 0; });
    var rawMin = Math.min.apply(null, vals);
    var rawMax = Math.max.apply(null, vals);
    var rawSpan = rawMax - rawMin;
    var padSpan = rawSpan === 0 ? Math.max(1, Math.abs(rawMax) * 0.1 || 1) : rawSpan * 0.12;
    var minV = o.zeroBased && rawMin >= 0 ? 0 : rawMin - padSpan;
    var maxV = rawMax + padSpan;
    var span = Math.max(1e-6, maxV - minV);

    var sampleTicks = [maxV, (minV + maxV) / 2, minV].map(function(t){ return formatCompact(t) + unit; });
    var maxTickLen = Math.max(sampleTicks[0].length, sampleTicks[1].length, sampleTicks[2].length);
    var padL = Math.min(68, Math.max(38, maxTickLen * 6.8 + 10));
    var padR = 16;
    var padT = 18;
    var padB = 28;
    var plotW = Math.max(80, width - padL - padR);
    var plotH = Math.max(40, h - padT - padB);

    var coords = arr.map(function(p, idx){
      var x = arr.length === 1 ? padL + plotW / 2 : padL + (idx / (arr.length - 1)) * plotW;
      var y = padT + (1 - (vals[idx] - minV) / span) * plotH;
      return {
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
        v: vals[idx],
        label: p && p.label != null ? String(p.label) : ('#' + (idx + 1))
      };
    });

    var grid = '';
    var ticks = 3;
    for (var g = 0; g <= ticks; g++) {
      var frac = g / ticks;
      var gy = (padT + frac * plotH).toFixed(1);
      var tv = maxV - frac * span;
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>';
      grid += '<text x="' + (padL - 7) + '" y="' + (Number(gy) + 3.5).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="10.5" font-family="inherit">' + escapeHtml(formatCompact(tv) + unit) + '</text>';
    }

    var linePath = smooth
      ? buildSmoothPath(coords)
      : coords.map(function(c, idx){ return (idx === 0 ? 'M ' : 'L ') + c.x + ' ' + c.y; }).join(' ');
    var bottomY = (padT + plotH).toFixed(1);
    var areaPath = linePath + ' L ' + coords[coords.length - 1].x + ' ' + bottomY + ' L ' + coords[0].x + ' ' + bottomY + ' Z';

    var maxLabels = Math.max(2, Math.floor(plotW / 64));
    var step = Math.max(1, Math.ceil(arr.length / maxLabels));
    var maxIdx = vals.indexOf(rawMax);
    var minIdx = vals.indexOf(rawMin);
    var lastIdx = arr.length - 1;
    var xLabels = '';
    var dots = '';
    var hitCols = '';
    var hitW = arr.length === 1 ? plotW : plotW / arr.length;

    for (var i = 0; i < coords.length; i++) {
      var c = coords[i];
      var showX = i === 0 || i === lastIdx || (i % step === 0 && (lastIdx - i) >= Math.ceil(step * 0.6));
      if (showX && c.label) {
        var anchor = i === 0 && arr.length > 2 ? 'start' : (i === lastIdx && arr.length > 2 ? 'end' : 'middle');
        xLabels += '<text x="' + c.x + '" y="' + (h - 7) + '" text-anchor="' + anchor + '" fill="#94a3b8" font-size="10.5" font-family="inherit">' + escapeHtml(truncateChartLabel(c.label, 10)) + '</text>';
      }
      var isKeyPt = i === maxIdx || i === minIdx || i === lastIdx;
      var showDot = arr.length <= 24 || isKeyPt;
      if (showDot) {
        dots += '<circle class="dui-chart-pt" data-idx="' + i + '" cx="' + c.x + '" cy="' + c.y + '" r="' + (isKeyPt ? '3.5' : '2.6') + '" fill="' + escapeHtml(color) + '" stroke="#0b0f19" stroke-width="1.5"/>';
      }
      var hx = (arr.length === 1 ? padL : Math.max(padL, c.x - hitW / 2)).toFixed(1);
      var hw = (arr.length === 1 ? plotW : Math.min(width - padR - Number(hx), hitW)).toFixed(1);
      hitCols += '<rect class="dui-chart-hit" data-idx="' + i + '" data-x="' + c.x + '" data-y="' + c.y + '" data-label="' + escapeHtml(c.label) + '" data-value="' + escapeHtml(formatNumber(c.v) + unit) + '" x="' + hx + '" y="' + padT + '" width="' + hw + '" height="' + plotH + '" fill="transparent"/>';
    }

    // Highlight latest value pill neatly if space allows
    var latest = coords[lastIdx];
    var latestBadge = '';
    if (latest) {
      var badgeY = Math.max(12, latest.y - 9).toFixed(1);
      latestBadge = '<text x="' + (latest.x - 2).toFixed(1) + '" y="' + badgeY + '" text-anchor="end" fill="#f1f5f9" font-size="10.5" font-weight="700" font-family="inherit">' + escapeHtml(formatCompact(latest.v) + unit) + '</text>';
    }

    var gradId = 'duiGrad_' + Math.random().toString(36).slice(2, 8);
    var safeColor = escapeHtml(color);
    return '<svg class="dui-chart-svg" viewBox="0 0 ' + width + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + safeColor + '" stop-opacity="0.30"/>' +
      '<stop offset="100%" stop-color="' + safeColor + '" stop-opacity="0.01"/>' +
      '</linearGradient></defs>' +
      grid +
      '<path d="' + areaPath + '" fill="url(#' + gradId + ')"/>' +
      '<path d="' + linePath + '" fill="none" stroke="' + safeColor + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<line class="dui-chart-crosshair" x1="0" y1="' + padT + '" x2="0" y2="' + bottomY + '" stroke="rgba(248,250,252,0.28)" stroke-dasharray="3 3" style="opacity:0;pointer-events:none;"/>' +
      '<circle class="dui-chart-hover-dot" cx="0" cy="0" r="5" fill="' + safeColor + '" stroke="#f8fafc" stroke-width="2" style="opacity:0;pointer-events:none;"/>' +
      dots +
      latestBadge +
      xLabels +
      hitCols +
      '</svg>' +
      '<div class="dui-chart-tooltip"><div class="dui-chart-tooltip-lbl"></div><div class="dui-chart-tooltip-val"></div></div>';
  }

  function renderBarSvgInner(w, items, opts) {
    var arr = Array.isArray(items) ? items : [];
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height >= 90 ? Math.round(o.height) : 190;
    var width = Math.max(220, Math.round(Number(w) || 540));
    var unit = o.unit ? String(o.unit) : '';
    var vals = arr.map(function(p){ var n = Number(p && p.value); return isFinite(n) && n > 0 ? n : 0; });
    var maxV = Math.max.apply(null, vals);
    if (maxV <= 0) maxV = 1;

    var tickMaxStr = formatCompact(maxV) + unit;
    var padL = Math.min(68, Math.max(34, tickMaxStr.length * 6.8 + 10));
    var padR = 14;
    var padT = 22;
    var padB = 28;
    var plotW = Math.max(80, width - padL - padR);
    var plotH = Math.max(40, h - padT - padB);
    var slotW = plotW / arr.length;
    var barW = Math.min(46, Math.max(8, slotW * 0.58));
    var showBarValues = slotW >= 42;
    var maxLabels = Math.max(2, Math.floor(plotW / 54));
    var lblStep = Math.max(1, Math.ceil(arr.length / maxLabels));
    var maxLblChars = Math.max(4, Math.floor((slotW * lblStep) / 6.5));

    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var frac = g / 3;
      var gy = (padT + frac * plotH).toFixed(1);
      var tv = maxV * (1 - frac);
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>';
      grid += '<text x="' + (padL - 7) + '" y="' + (Number(gy) + 3.5).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="10.5" font-family="inherit">' + escapeHtml(formatCompact(tv) + unit) + '</text>';
    }

    var defs = '';
    var bars = '';
    var baseUid = 'duiBar_' + Math.random().toString(36).slice(2, 7) + '_';
    for (var idx = 0; idx < arr.length; idx++) {
      var p = arr[idx];
      var v = vals[idx];
      var bh = v > 0 ? Math.max(3, (v / maxV) * plotH) : 0;
      var cx = padL + idx * slotW + slotW / 2;
      var bx = cx - barW / 2;
      var by = padT + plotH - bh;
      var fill = p && p.color ? String(p.color) : 'var(--dui-accent)';
      var label = p && p.label != null ? String(p.label) : ('#' + (idx + 1));
      var gId = baseUid + idx;
      var safeFill = escapeHtml(fill);
      defs += '<linearGradient id="' + gId + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + safeFill + '" stop-opacity="0.95"/><stop offset="100%" stop-color="' + safeFill + '" stop-opacity="0.48"/></linearGradient>';
      var rx = Math.min(5, barW / 2);
      bars += '<rect class="dui-chart-bar" data-idx="' + idx + '" data-x="' + cx.toFixed(1) + '" data-y="' + by.toFixed(1) + '" data-label="' + escapeHtml(label) + '" data-value="' + escapeHtml(formatNumber(v) + unit) + '" x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + rx.toFixed(1) + '" fill="url(#' + gId + ')"/>';
      if (showBarValues && v > 0) {
        bars += '<text x="' + cx.toFixed(1) + '" y="' + Math.max(12, by - 5).toFixed(1) + '" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-weight="600" font-family="inherit">' + escapeHtml(formatCompact(v) + unit) + '</text>';
      }
      if (idx % lblStep === 0 || idx === arr.length - 1) {
        bars += '<text x="' + cx.toFixed(1) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="inherit">' + escapeHtml(truncateChartLabel(label, maxLblChars)) + '</text>';
      }
    }

    return '<svg class="dui-chart-svg" viewBox="0 0 ' + width + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs>' + defs + '</defs>' +
      grid +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(148,163,184,0.22)"/>' +
      bars +
      '</svg>' +
      '<div class="dui-chart-tooltip"><div class="dui-chart-tooltip-lbl"></div><div class="dui-chart-tooltip-val"></div></div>';
  }

  function bindChartWrapInteractions(wrap) {
    if (!wrap || wrap.__duiBound) return;
    wrap.__duiBound = true;
    wrap.addEventListener('mousemove', function(ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest('.dui-chart-hit, .dui-chart-bar') : null;
      var tip = wrap.querySelector('.dui-chart-tooltip');
      var svg = wrap.querySelector('svg.dui-chart-svg');
      if (!target || !tip || !svg) {
        if (tip) tip.classList.remove('is-visible');
        var ch0 = wrap.querySelector('.dui-chart-crosshair');
        var hd0 = wrap.querySelector('.dui-chart-hover-dot');
        if (ch0) ch0.style.opacity = '0';
        if (hd0) hd0.style.opacity = '0';
        return;
      }
      var lbl = target.getAttribute('data-label') || '';
      var val = target.getAttribute('data-value') || '';
      var lblEl = tip.querySelector('.dui-chart-tooltip-lbl');
      var valEl = tip.querySelector('.dui-chart-tooltip-val');
      if (lblEl) lblEl.textContent = lbl;
      if (valEl) valEl.textContent = val;

      var xAttr = Number(target.getAttribute('data-x') || 0);
      var yAttr = Number(target.getAttribute('data-y') || 0);
      var vb = svg.viewBox && svg.viewBox.baseVal;
      var vbW = vb && vb.width ? vb.width : (wrap.clientWidth || 540);
      var vbH = vb && vb.height ? vb.height : (wrap.clientHeight || 190);
      var pctX = Math.max(10, Math.min(90, (xAttr / vbW) * 100));
      var pxY = Math.max(24, (yAttr / vbH) * svg.clientHeight - 8);
      tip.style.left = pctX.toFixed(1) + '%';
      tip.style.top = pxY.toFixed(0) + 'px';
      tip.classList.add('is-visible');

      var ch = wrap.querySelector('.dui-chart-crosshair');
      var hd = wrap.querySelector('.dui-chart-hover-dot');
      if (ch) {
        ch.setAttribute('x1', String(xAttr));
        ch.setAttribute('x2', String(xAttr));
        ch.style.opacity = '1';
      }
      if (hd) {
        hd.setAttribute('cx', String(xAttr));
        hd.setAttribute('cy', String(yAttr));
        hd.style.opacity = '1';
      }
    });
    wrap.addEventListener('mouseleave', function() {
      var tip = wrap.querySelector('.dui-chart-tooltip');
      if (tip) tip.classList.remove('is-visible');
      var ch = wrap.querySelector('.dui-chart-crosshair');
      var hd = wrap.querySelector('.dui-chart-hover-dot');
      if (ch) ch.style.opacity = '0';
      if (hd) hd.style.opacity = '0';
    });
  }

  function bindDonutInteractions(wrap) {
    if (!wrap || wrap.__duiDonutBound) return;
    wrap.__duiDonutBound = true;
    var mainEl = wrap.querySelector('.dui-donut-center-val');
    var subEl = wrap.querySelector('.dui-donut-center-sub');
    if (!mainEl || !subEl) return;
    var defMain = mainEl.getAttribute('data-default') || mainEl.textContent || '';
    var defSub = subEl.getAttribute('data-default') || subEl.textContent || '';

    function setActive(idx) {
      var rows = wrap.querySelectorAll('.dui-donut-row');
      var arcs = wrap.querySelectorAll('.dui-donut-arc');
      for (var i = 0; i < rows.length; i++) {
        rows[i].classList.toggle('is-active', idx !== null && i === idx);
      }
      for (var j = 0; j < arcs.length; j++) {
        var arc = arcs[j];
        var isMatch = idx !== null && j === idx;
        arc.setAttribute('stroke-width', isMatch ? '21' : '17');
        arc.style.opacity = (idx !== null && !isMatch) ? '0.45' : '1';
      }
      if (idx === null) {
        mainEl.textContent = defMain;
        subEl.textContent = defSub;
        return;
      }
      var activeArc = arcs[idx];
      if (activeArc) {
        mainEl.textContent = activeArc.getAttribute('data-pct') || defMain;
        subEl.textContent = truncateChartLabel(activeArc.getAttribute('data-label') || defSub, 14);
      }
    }

    wrap.addEventListener('mouseover', function(ev) {
      var el = ev.target && ev.target.closest ? ev.target.closest('.dui-donut-arc, .dui-donut-row') : null;
      if (!el) return;
      var idx = parseInt(el.getAttribute('data-idx') || '-1', 10);
      if (idx >= 0) setActive(idx);
    });
    wrap.addEventListener('mouseleave', function() {
      setActive(null);
    });
  }

  var CHART_PALETTE = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#f43f5e', '#22d3ee', '#eab308', '#6366f1'];

  function normalizeMultiSeriesInput(input) {
    if (!input) return null;
    if (!Array.isArray(input) && typeof input === 'object' && Array.isArray(input.series) && input.series.length > 0) {
      var labels = Array.isArray(input.labels) ? input.labels.map(String) : [];
      var seriesList = input.series.map(function(s, idx) {
        var vals = Array.isArray(s && s.values) ? s.values : (Array.isArray(s && s.data) ? s.data.map(function(d){ return typeof d === 'object' ? d.value : d; }) : []);
        if (labels.length === 0 && Array.isArray(s && s.data)) {
          labels = s.data.map(function(d, di){ return (d && typeof d === 'object' && d.label != null) ? String(d.label) : ('#' + (di + 1)); });
        }
        return {
          name: s && s.name ? String(s.name) : ('Series ' + (idx + 1)),
          color: s && s.color ? String(s.color) : CHART_PALETTE[idx % CHART_PALETTE.length],
          values: vals.map(function(v){ var n = Number(v); return isFinite(n) ? n : 0; })
        };
      });
      var maxLen = labels.length;
      for (var m = 0; m < seriesList.length; m++) {
        if (seriesList[m].values.length > maxLen) maxLen = seriesList[m].values.length;
      }
      if (maxLen === 0) return null;
      while (labels.length < maxLen) labels.push('#' + (labels.length + 1));
      return { labels: labels, series: seriesList };
    }
    if (Array.isArray(input) && input.length > 0 && input[0] && Array.isArray(input[0].data)) {
      var lbls = input[0].data.map(function(d, idx){ return d && d.label != null ? String(d.label) : ('#' + (idx + 1)); });
      var sers = input.map(function(s, idx){
        return {
          name: s && s.name ? String(s.name) : ('Series ' + (idx + 1)),
          color: s && s.color ? String(s.color) : CHART_PALETTE[idx % CHART_PALETTE.length],
          values: (Array.isArray(s.data) ? s.data : []).map(function(d){ var n = Number(d && d.value); return isFinite(n) ? n : 0; })
        };
      });
      return lbls.length > 0 ? { labels: lbls, series: sers } : null;
    }
    return null;
  }

  function renderMultiLineSvgInner(w, multi, opts) {
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height >= 90 ? Math.round(o.height) : 210;
    var width = Math.max(220, Math.round(Number(w) || 540));
    var unit = o.unit ? String(o.unit) : '';
    var smooth = o.smooth !== false;
    var labels = multi.labels || [];
    var series = multi.series || [];
    if (labels.length === 0 || series.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';

    var allVals = [];
    for (var sIdx = 0; sIdx < series.length; sIdx++) {
      for (var vi = 0; vi < labels.length; vi++) {
        var v = Number(series[sIdx].values[vi]);
        allVals.push(isFinite(v) ? v : 0);
      }
    }
    var rawMin = Math.min.apply(null, allVals);
    var rawMax = Math.max.apply(null, allVals);
    var rawSpan = rawMax - rawMin;
    var padSpan = rawSpan === 0 ? Math.max(1, Math.abs(rawMax) * 0.1 || 1) : rawSpan * 0.12;
    var minV = o.zeroBased && rawMin >= 0 ? 0 : rawMin - padSpan;
    var maxV = rawMax + padSpan;
    var span = Math.max(1e-6, maxV - minV);

    var sampleTicks = [maxV, (minV + maxV) / 2, minV].map(function(t){ return formatCompact(t) + unit; });
    var maxTickLen = Math.max(sampleTicks[0].length, sampleTicks[1].length, sampleTicks[2].length);
    var padL = Math.min(68, Math.max(38, maxTickLen * 6.8 + 10));
    var padR = 16;
    var padT = 16;
    var padB = 28;
    var plotW = Math.max(80, width - padL - padR);
    var plotH = Math.max(40, h - padT - padB);
    var bottomY = (padT + plotH).toFixed(1);

    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var frac = g / 3;
      var gy = (padT + frac * plotH).toFixed(1);
      var tv = maxV - frac * span;
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>';
      grid += '<text x="' + (padL - 7) + '" y="' + (Number(gy) + 3.5).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="10.5" font-family="inherit">' + escapeHtml(formatCompact(tv) + unit) + '</text>';
    }

    var defs = '';
    var pathsHtml = '';
    var dotsHtml = '';
    var legendHtml = '<div class="dui-chart-legend">';
    var allSeriesCoords = [];
    for (var si = 0; si < series.length; si++) {
      var ser = series[si];
      var scol = escapeHtml(ser.color || CHART_PALETTE[si % CHART_PALETTE.length]);
      legendHtml += '<span class="dui-chart-legend-item"><span class="dui-chart-legend-dot" style="background:' + scol + ';"></span><span>' + escapeHtml(ser.name) + '</span></span>';
      var coords = [];
      for (var ci = 0; ci < labels.length; ci++) {
        var val = Number(ser.values[ci]);
        if (!isFinite(val)) val = 0;
        var x = labels.length === 1 ? padL + plotW / 2 : padL + (ci / (labels.length - 1)) * plotW;
        var y = padT + (1 - (val - minV) / span) * plotH;
        coords.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), v: val });
      }
      allSeriesCoords.push(coords);
      var lp = smooth
        ? buildSmoothPath(coords)
        : coords.map(function(c, idx){ return (idx === 0 ? 'M ' : 'L ') + c.x + ' ' + c.y; }).join(' ');
      if (si === 0) {
        var gid = 'duiMGrad_' + Math.random().toString(36).slice(2, 7);
        defs += '<linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + scol + '" stop-opacity="0.20"/><stop offset="100%" stop-color="' + scol + '" stop-opacity="0.01"/></linearGradient>';
        pathsHtml += '<path d="' + lp + ' L ' + coords[coords.length - 1].x + ' ' + bottomY + ' L ' + coords[0].x + ' ' + bottomY + ' Z" fill="url(#' + gid + ')"/>';
      }
      pathsHtml += '<path d="' + lp + '" fill="none" stroke="' + scol + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
      if (labels.length <= 20) {
        for (var di = 0; di < coords.length; di++) {
          dotsHtml += '<circle cx="' + coords[di].x + '" cy="' + coords[di].y + '" r="2.7" fill="' + scol + '" stroke="#0b0f19" stroke-width="1.3"/>';
        }
      }
    }
    legendHtml += '</div>';

    var maxLabels = Math.max(2, Math.floor(plotW / 64));
    var step = Math.max(1, Math.ceil(labels.length / maxLabels));
    var lastIdx = labels.length - 1;
    var xLabels = '';
    var hitCols = '';
    var hitW = labels.length === 1 ? plotW : plotW / labels.length;

    for (var xi = 0; xi < labels.length; xi++) {
      var xPos = allSeriesCoords[0][xi].x;
      var yRef = allSeriesCoords[0][xi].y;
      var showX = xi === 0 || xi === lastIdx || (xi % step === 0 && (lastIdx - xi) >= Math.ceil(step * 0.6));
      if (showX && labels[xi]) {
        var anchor = xi === 0 && labels.length > 2 ? 'start' : (xi === lastIdx && labels.length > 2 ? 'end' : 'middle');
        xLabels += '<text x="' + xPos + '" y="' + (h - 7) + '" text-anchor="' + anchor + '" fill="#94a3b8" font-size="10.5" font-family="inherit">' + escapeHtml(truncateChartLabel(labels[xi], 10)) + '</text>';
      }
      var tipLines = [];
      for (var sj = 0; sj < series.length; sj++) {
        var sv = allSeriesCoords[sj][xi].v;
        tipLines.push(series[sj].name + ': ' + formatNumber(sv) + unit);
      }
      var hx = (labels.length === 1 ? padL : Math.max(padL, xPos - hitW / 2)).toFixed(1);
      var hw = (labels.length === 1 ? plotW : Math.min(width - padR - Number(hx), hitW)).toFixed(1);
      hitCols += '<rect class="dui-chart-hit" data-idx="' + xi + '" data-x="' + xPos + '" data-y="' + yRef + '" data-label="' + escapeHtml(labels[xi]) + '" data-value="' + escapeHtml(tipLines.join('\\n')) + '" x="' + hx + '" y="' + padT + '" width="' + hw + '" height="' + plotH + '" fill="transparent"/>';
    }

    return legendHtml +
      '<svg class="dui-chart-svg" viewBox="0 0 ' + width + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs>' + defs + '</defs>' +
      grid +
      pathsHtml +
      '<line class="dui-chart-crosshair" x1="0" y1="' + padT + '" x2="0" y2="' + bottomY + '" stroke="rgba(248,250,252,0.28)" stroke-dasharray="3 3" style="opacity:0;pointer-events:none;"/>' +
      '<circle class="dui-chart-hover-dot" cx="0" cy="0" r="4.5" fill="#f8fafc" stroke="#0b0f19" stroke-width="1.8" style="opacity:0;pointer-events:none;"/>' +
      dotsHtml +
      xLabels +
      hitCols +
      '</svg>' +
      '<div class="dui-chart-tooltip"><div class="dui-chart-tooltip-lbl"></div><div class="dui-chart-tooltip-val"></div></div>';
  }

  function renderMultiBarSvgInner(w, multi, opts) {
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height >= 90 ? Math.round(o.height) : 210;
    var width = Math.max(220, Math.round(Number(w) || 540));
    var unit = o.unit ? String(o.unit) : '';
    var stacked = Boolean(o.stacked);
    var labels = multi.labels || [];
    var series = multi.series || [];
    if (labels.length === 0 || series.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';

    var maxV = 0;
    for (var i = 0; i < labels.length; i++) {
      var colSum = 0;
      for (var s = 0; s < series.length; s++) {
        var val = Math.max(0, Number(series[s].values[i]) || 0);
        if (stacked) colSum += val;
        else if (val > maxV) maxV = val;
      }
      if (stacked && colSum > maxV) maxV = colSum;
    }
    if (maxV <= 0) maxV = 1;

    var tickMaxStr = formatCompact(maxV) + unit;
    var padL = Math.min(68, Math.max(36, tickMaxStr.length * 6.8 + 10));
    var padR = 14;
    var padT = 16;
    var padB = 28;
    var plotW = Math.max(80, width - padL - padR);
    var plotH = Math.max(40, h - padT - padB);
    var slotW = plotW / labels.length;

    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var frac = g / 3;
      var gy = (padT + frac * plotH).toFixed(1);
      var tv = maxV * (1 - frac);
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 3"/>';
      grid += '<text x="' + (padL - 7) + '" y="' + (Number(gy) + 3.5).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="10.5" font-family="inherit">' + escapeHtml(formatCompact(tv) + unit) + '</text>';
    }

    var legendHtml = '<div class="dui-chart-legend">';
    for (var ls = 0; ls < series.length; ls++) {
      var lcol = escapeHtml(series[ls].color || CHART_PALETTE[ls % CHART_PALETTE.length]);
      legendHtml += '<span class="dui-chart-legend-item"><span class="dui-chart-legend-dot" style="background:' + lcol + ';"></span><span>' + escapeHtml(series[ls].name) + '</span></span>';
    }
    legendHtml += '</div>';

    var bars = '';
    var maxLabels = Math.max(2, Math.floor(plotW / 56));
    var lblStep = Math.max(1, Math.ceil(labels.length / maxLabels));
    var maxLblChars = Math.max(4, Math.floor((slotW * lblStep) / 6.5));

    for (var li = 0; li < labels.length; li++) {
      var groupCx = padL + li * slotW + slotW / 2;
      if (stacked) {
        var barW = Math.min(44, Math.max(10, slotW * 0.56));
        var bx = groupCx - barW / 2;
        var curTop = padT + plotH;
        for (var si = 0; si < series.length; si++) {
          var v = Math.max(0, Number(series[si].values[li]) || 0);
          var bh = v > 0 ? Math.max(2, (v / maxV) * plotH) : 0;
          curTop -= bh;
          var scol = escapeHtml(series[si].color || CHART_PALETTE[si % CHART_PALETTE.length]);
          bars += '<rect class="dui-chart-bar" data-x="' + groupCx.toFixed(1) + '" data-y="' + curTop.toFixed(1) + '" data-label="' + escapeHtml(labels[li] + ' • ' + series[si].name) + '" data-value="' + escapeHtml(formatNumber(v) + unit) + '" x="' + bx.toFixed(1) + '" y="' + curTop.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + scol + '"/>';
        }
      } else {
        var groupW = Math.min(slotW * 0.78, series.length * 24);
        var subW = Math.max(5, (groupW - (series.length - 1) * 3) / series.length);
        var startX = groupCx - groupW / 2;
        for (var sj = 0; sj < series.length; sj++) {
          var vv = Math.max(0, Number(series[sj].values[li]) || 0);
          var bh2 = vv > 0 ? Math.max(2, (vv / maxV) * plotH) : 0;
          var bx2 = startX + sj * (subW + 3);
          var by2 = padT + plotH - bh2;
          var scol2 = escapeHtml(series[sj].color || CHART_PALETTE[sj % CHART_PALETTE.length]);
          bars += '<rect class="dui-chart-bar" data-x="' + (bx2 + subW / 2).toFixed(1) + '" data-y="' + by2.toFixed(1) + '" data-label="' + escapeHtml(labels[li] + ' • ' + series[sj].name) + '" data-value="' + escapeHtml(formatNumber(vv) + unit) + '" x="' + bx2.toFixed(1) + '" y="' + by2.toFixed(1) + '" width="' + subW.toFixed(1) + '" height="' + bh2.toFixed(1) + '" rx="3" fill="' + scol2 + '"/>';
        }
      }
      if (li % lblStep === 0 || li === labels.length - 1) {
        bars += '<text x="' + groupCx.toFixed(1) + '" y="' + (h - 7) + '" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-family="inherit">' + escapeHtml(truncateChartLabel(labels[li], maxLblChars)) + '</text>';
      }
    }

    return legendHtml +
      '<svg class="dui-chart-svg" viewBox="0 0 ' + width + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="xMidYMid meet">' +
      grid +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(148,163,184,0.22)"/>' +
      bars +
      '</svg>' +
      '<div class="dui-chart-tooltip"><div class="dui-chart-tooltip-lbl"></div><div class="dui-chart-tooltip-val"></div></div>';
  }

  function renderHorizontalBarHtml(items, opts) {
    var o = opts || {};
    var unit = o.unit ? String(o.unit) : '';
    var vals = items.map(function(p){ var n = Number(p && p.value); return isFinite(n) && n > 0 ? n : 0; });
    var maxV = Math.max.apply(null, vals);
    if (maxV <= 0) maxV = 1;
    var rows = items.map(function(p, idx){
      var v = vals[idx];
      var pct = Math.max(2, Math.round((v / maxV) * 100));
      var col = escapeHtml(p && p.color ? String(p.color) : CHART_PALETTE[idx % CHART_PALETTE.length]);
      var lbl = escapeHtml(p && p.label != null ? String(p.label) : ('#' + (idx + 1)));
      return '<div style="display:flex;flex-direction:column;gap:4px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">' +
        '<span class="dui-truncate" style="color:var(--dui-text);font-weight:500;">' + lbl + '</span>' +
        '<span class="dui-num" style="color:var(--dui-muted);font-weight:600;white-space:nowrap;">' + escapeHtml(formatNumber(v) + unit) + '</span>' +
        '</div>' +
        '<div class="dui-progress" style="height:8px;"><div class="dui-progress-bar" style="width:' + pct + '%;background:' + col + ';"></div></div>' +
        '</div>';
    }).join('');
    return '<div class="dui-stack" style="gap:9px;">' + rows + '</div>';
  }

  function lineChart(points, opts) {
    var o = opts || {};
    var multi = normalizeMultiSeriesInput(points);
    if (multi) {
      var mSpec = encodeChartSpec({ type: 'multi_line', multi: multi, opts: o });
      return '<div class="dui-chart-wrap" data-dui-chart="' + mSpec + '">' + renderMultiLineSvgInner(540, multi, o) + '</div>';
    }
    var arr = Array.isArray(points) ? points : [];
    if (arr.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';
    var cleanPts = arr.map(function(p, idx){
      return {
        label: p && p.label != null ? String(p.label) : ('#' + (idx + 1)),
        value: Number(p && p.value)
      };
    });
    var specAttr = encodeChartSpec({ type: 'line', points: cleanPts, opts: o });
    return '<div class="dui-chart-wrap" data-dui-chart="' + specAttr + '">' + renderLineSvgInner(540, cleanPts, o) + '</div>';
  }

  function barChart(items, opts) {
    var o = opts || {};
    var multi = normalizeMultiSeriesInput(items);
    if (multi) {
      var mSpec = encodeChartSpec({ type: 'multi_bar', multi: multi, opts: o });
      return '<div class="dui-chart-wrap" data-dui-chart="' + mSpec + '">' + renderMultiBarSvgInner(540, multi, o) + '</div>';
    }
    var arr = Array.isArray(items) ? items : [];
    if (arr.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';
    var cleanItems = arr.map(function(p, idx){
      return {
        label: p && p.label != null ? String(p.label) : ('#' + (idx + 1)),
        value: Number(p && p.value),
        color: p && p.color ? String(p.color) : ''
      };
    });
    if (o.horizontal) {
      return renderHorizontalBarHtml(cleanItems, o);
    }
    var specAttr = encodeChartSpec({ type: 'bar', items: cleanItems, opts: o });
    return '<div class="dui-chart-wrap" data-dui-chart="' + specAttr + '">' + renderBarSvgInner(540, cleanItems, o) + '</div>';
  }

  function gaugeChart(value, opts) {
    var o = opts || {};
    var min = typeof o.min === 'number' ? o.min : 0;
    var max = typeof o.max === 'number' && o.max > min ? o.max : 100;
    var num = Number(value);
    if (!isFinite(num)) num = min;
    var frac = Math.max(0, Math.min(1, (num - min) / (max - min)));
    var size = typeof o.size === 'number' && o.size >= 110 ? o.size : 170;
    var unit = o.unit ? String(o.unit) : '%';
    var label = o.label ? String(o.label) : '';
    var col = o.color
      ? String(o.color)
      : (frac >= 0.8 ? '#ef4444' : (frac >= 0.55 ? '#f59e0b' : '#10b981'));
    var r = 52;
    var halfC = Math.PI * r;
    var filled = frac * halfC;
    var valText = formatCompact(num) + unit;
    return '<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;">' +
      '<svg width="' + size + '" height="' + Math.round(size * 0.62) + '" viewBox="0 0 140 88">' +
      '<path d="M 18 72 A 52 52 0 0 1 122 72" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="12" stroke-linecap="round"/>' +
      '<path d="M 18 72 A 52 52 0 0 1 122 72" fill="none" stroke="' + escapeHtml(col) + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + filled.toFixed(1) + ' ' + (halfC + 2).toFixed(1) + '"/>' +
      '<text x="70" y="62" text-anchor="middle" fill="#f8fafc" font-size="20" font-weight="800" font-family="inherit">' + escapeHtml(valText) + '</text>' +
      (label ? '<text x="70" y="79" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-weight="600" font-family="inherit">' + escapeHtml(truncateChartLabel(label, 18)) + '</text>' : '') +
      '</svg>' +
      '</div>';
  }

  function radarChart(axes, opts) {
    var arr = Array.isArray(axes) ? axes : [];
    if (arr.length < 3) return '<div class="dui-empty">Biểu đồ Radar cần ít nhất 3 trục</div>';
    var o = opts || {};
    var size = typeof o.size === 'number' && o.size >= 140 ? o.size : 210;
    var color = escapeHtml(o.color ? String(o.color) : '#38bdf8');
    var maxDefault = typeof o.max === 'number' && o.max > 0 ? o.max : 100;
    var cx = 110;
    var cy = 110;
    var radius = 72;
    var n = arr.length;
    var rings = '';
    for (var lv = 1; lv <= 4; lv++) {
      var rr = (radius * lv) / 4;
      var rPts = [];
      for (var i = 0; i < n; i++) {
        var ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
        rPts.push((cx + Math.cos(ang) * rr).toFixed(1) + ',' + (cy + Math.sin(ang) * rr).toFixed(1));
      }
      rings += '<polygon points="' + rPts.join(' ') + '" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1"/>';
    }
    var spokes = '';
    var dataPts = [];
    var lbls = '';
    for (var j = 0; j < n; j++) {
      var ax = arr[j] || {};
      var aMax = typeof ax.max === 'number' && ax.max > 0 ? ax.max : maxDefault;
      var val = Math.max(0, Math.min(aMax, Number(ax.value) || 0));
      var ang2 = -Math.PI / 2 + (j / n) * Math.PI * 2;
      var ex = cx + Math.cos(ang2) * radius;
      var ey = cy + Math.sin(ang2) * radius;
      spokes += '<line x1="' + cx + '" y1="' + cy + '" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '" stroke="rgba(148,163,184,0.16)" stroke-width="1"/>';
      var pr = (val / aMax) * radius;
      dataPts.push((cx + Math.cos(ang2) * pr).toFixed(1) + ',' + (cy + Math.sin(ang2) * pr).toFixed(1));
      var lx = cx + Math.cos(ang2) * (radius + 18);
      var ly = cy + Math.sin(ang2) * (radius + 16);
      lbls += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 3.5).toFixed(1) + '" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-weight="600" font-family="inherit">' + escapeHtml(truncateChartLabel(ax.label || ('#' + (j + 1)), 11)) + '</text>';
    }
    return '<div style="display:flex;justify-content:center;width:100%;">' +
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 220 220" style="max-width:100%;">' +
      rings + spokes +
      '<polygon points="' + dataPts.join(' ') + '" fill="' + color + '" fill-opacity="0.26" stroke="' + color + '" stroke-width="2"/>' +
      lbls +
      '</svg></div>';
  }

  function heatmapChart(cells, opts) {
    var arr = Array.isArray(cells) ? cells : [];
    if (arr.length === 0) return '<div class="dui-empty">Chưa có dữ liệu heatmap</div>';
    var o = opts || {};
    var cols = typeof o.cols === 'number' && o.cols >= 2 ? Math.min(28, Math.round(o.cols)) : 7;
    var unit = o.unit ? String(o.unit) : '';
    var baseColor = o.color ? String(o.color) : '#10b981';
    var vals = arr.map(function(c){ var v = typeof c === 'object' ? Number(c && c.value) : Number(c); return isFinite(v) && v > 0 ? v : 0; });
    var maxV = Math.max.apply(null, vals);
    if (maxV <= 0) maxV = 1;
    var html = arr.map(function(c, idx){
      var v = vals[idx];
      var lbl = (c && typeof c === 'object' && c.label != null) ? String(c.label) : ('#' + (idx + 1));
      var ratio = v / maxV;
      var alpha = v <= 0 ? 0.08 : (0.22 + ratio * 0.78);
      var bg = v <= 0 ? 'rgba(148,163,184,0.10)' : ('color-mix(in srgb, ' + escapeHtml(baseColor) + ' ' + Math.round(alpha * 100) + '%, #0f172a)');
      return '<div class="dui-heatmap-cell" title="' + escapeHtml(lbl + ': ' + formatNumber(v) + unit) + '" style="background:' + bg + ';"></div>';
    }).join('');
    return '<div class="dui-heatmap-grid" style="grid-template-columns:repeat(' + cols + ', minmax(0, 1fr));">' + html + '</div>';
  }

  function donutChart(items, opts) {
    var arr = Array.isArray(items) ? items : [];
    var o = opts || {};
    var size = typeof o.size === 'number' && o.size >= 100 ? o.size : 148;
    var palette = ['#38bdf8', '#10b981', '#f59e0b', '#a855f7', '#f43f5e', '#22d3ee', '#eab308', '#6366f1'];
    var total = 0;
    var clean = [];
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i] || {};
      var val = Number(it.value);
      if (!isFinite(val) || val <= 0) continue;
      total += val;
      clean.push({
        label: it.label != null ? String(it.label) : ('Mục ' + (i + 1)),
        value: val,
        color: it.color ? String(it.color) : palette[clean.length % palette.length]
      });
    }
    if (clean.length === 0 || total <= 0) {
      return '<div class="dui-empty">Chưa có dữ liệu biểu đồ tròn</div>';
    }
    var r = 46;
    var c = 2 * Math.PI * r;
    var offset = 0;
    var arcs = '';
    var legend = '';
    for (var j = 0; j < clean.length; j++) {
      var seg = clean[j];
      var frac = seg.value / total;
      var len = frac * c;
      var pct = Math.round(frac * 100);
      arcs += '<circle class="dui-donut-arc" data-idx="' + j + '" data-label="' + escapeHtml(seg.label) + '" data-pct="' + pct + '%" cx="64" cy="64" r="' + r + '" fill="none" stroke="' + escapeHtml(seg.color) + '" stroke-width="17" stroke-dasharray="' + len.toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 64 64)" style="cursor:pointer;transition:stroke-width 0.14s ease,opacity 0.14s ease;"/>';
      offset += len;
      legend += '<div class="dui-donut-row" data-idx="' + j + '">' +
        '<span style="display:inline-flex;align-items:center;gap:6px;min-width:0;"><span style="width:9px;height:9px;border-radius:999px;background:' + escapeHtml(seg.color) + ';flex-shrink:0;"></span><span class="dui-truncate">' + escapeHtml(seg.label) + '</span></span>' +
        '<span class="dui-num" style="color:var(--dui-muted);white-space:nowrap;">' + escapeHtml(formatCompact(seg.value)) + ' (' + pct + '%)</span>' +
        '</div>';
    }
    var centerLbl = o.centerLabel ? String(o.centerLabel) : formatCompact(total);
    var centerSub = o.centerSub ? String(o.centerSub) : 'Tổng';
    var lblFont = centerLbl.length > 7 ? 11 : (centerLbl.length > 5 ? 12.5 : 14);
    return '<div class="dui-donut-wrap">' +
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 128 128" style="flex-shrink:0;">' +
      '<circle cx="64" cy="64" r="' + r + '" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="17"/>' +
      arcs +
      '<text class="dui-donut-center-val" data-default="' + escapeHtml(centerLbl) + '" x="64" y="61" text-anchor="middle" fill="#f1f5f9" font-size="' + lblFont + '" font-weight="700" font-family="inherit">' + escapeHtml(centerLbl) + '</text>' +
      '<text class="dui-donut-center-sub" data-default="' + escapeHtml(centerSub) + '" x="64" y="76" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-family="inherit">' + escapeHtml(truncateChartLabel(centerSub, 14)) + '</text>' +
      '</svg>' +
      '<div class="dui-donut-legend">' + legend + '</div>' +
      '</div>';
  }

  function sparkline(values, opts) {
    var raw = Array.isArray(values) ? values : [];
    var nums = [];
    for (var i = 0; i < raw.length; i++) {
      var n = Number(raw[i]);
      if (isFinite(n)) nums.push(n);
    }
    if (nums.length < 2) return '<span class="dui-muted">--</span>';
    var o = opts || {};
    var w = typeof o.width === 'number' && o.width > 20 ? o.width : 120;
    var h = typeof o.height === 'number' && o.height > 12 ? o.height : 32;
    var color = o.color ? String(o.color) : 'var(--dui-accent)';
    var minV = Math.min.apply(null, nums);
    var maxV = Math.max.apply(null, nums);
    var span = maxV - minV;
    if (span === 0) span = 1;
    var pts = [];
    for (var j = 0; j < nums.length; j++) {
      var x = 2 + (j / (nums.length - 1)) * (w - 4);
      var y = 3 + (1 - (nums[j] - minV) / span) * (h - 6);
      pts.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) });
    }
    var polyPts = pts.map(function(p){ return p.x + ',' + p.y; }).join(' ');
    var areaPts = '2,' + h + ' ' + polyPts + ' ' + pts[pts.length - 1].x + ',' + h;
    var last = pts[pts.length - 1];
    var gid = 'duiSpk_' + Math.random().toString(36).slice(2, 7);
    var safeCol = escapeHtml(color);
    var wAttr = o.responsive ? '100%' : String(w);
    return '<svg width="' + wAttr + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" style="display:inline-block;vertical-align:middle;max-width:100%;">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + safeCol + '" stop-opacity="0.28"/><stop offset="100%" stop-color="' + safeCol + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="' + areaPts + '" fill="url(#' + gid + ')"/>' +
      '<polyline fill="none" stroke="' + safeCol + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + polyPts + '" vector-effect="non-scaling-stroke"/>' +
      '<circle cx="' + last.x + '" cy="' + last.y + '" r="2.5" fill="' + safeCol + '"/>' +
      '</svg>';
  }

  function dataTable(columns, rows, opts) {
    var cols = Array.isArray(columns) ? columns : [];
    var data = Array.isArray(rows) ? rows : [];
    var o = opts || {};
    if (data.length === 0) {
      return '<div class="dui-empty">' + escapeHtml(o.emptyText || 'Chưa có dữ liệu bảng') + '</div>';
    }
    var limit = typeof o.maxRows === 'number' && o.maxRows > 0 ? o.maxRows : 100;
    var sliced = data.slice(0, limit);
    var normCols = cols.map(function(c, idx) {
      if (typeof c === 'string') return { key: c, label: c, align: 'left' };
      return {
        key: c && c.key != null ? String(c.key) : String(idx),
        label: c && c.label != null ? String(c.label) : (c && c.key != null ? String(c.key) : ('Col ' + (idx + 1))),
        align: c && c.align ? String(c.align) : 'left',
        num: Boolean(c && c.num)
      };
    });
    if (normCols.length === 0 && isPlainObj(sliced[0])) {
      var keys = Object.keys(sliced[0]);
      normCols = keys.map(function(k) { return { key: k, label: k, align: 'left', num: false }; });
    }
    var ths = normCols.map(function(col) {
      return '<th style="text-align:' + escapeHtml(col.align || 'left') + ';">' + escapeHtml(col.label) + '</th>';
    }).join('');
    var trs = sliced.map(function(r) {
      var tds = normCols.map(function(col, ci) {
        var raw = Array.isArray(r) ? r[ci] : (r && typeof r === 'object' ? r[col.key] : '');
        var valStr = (raw === undefined || raw === null || raw === '') ? '--' : String(raw);
        var cls = col.num ? ' class="dui-num"' : '';
        return '<td' + cls + ' style="text-align:' + escapeHtml(col.align || 'left') + ';">' + escapeHtml(valStr) + '</td>';
      }).join('');
      return '<tr>' + tds + '</tr>';
    }).join('');
    return '<div class="dui-table-wrap"><table class="dui-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
  }

  function parseRgbLum(cssColor) {
    var m = String(cssColor || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    var a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (!isFinite(a) || a < 0.25) return null;
    return (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
  }

  var chartResizeObserver = null;
  function reflowResponsiveChart(wrap) {
    try {
      if (!wrap) return;
      var raw = wrap.getAttribute('data-dui-chart');
      if (!raw) return;
      var cw = Math.round(wrap.clientWidth || (wrap.parentElement && wrap.parentElement.clientWidth) || 0);
      if (cw < 160) return;
      if (Number(wrap.dataset.duiLastWidth || 0) === cw) return;
      var spec = JSON.parse(raw);
      if (!spec || typeof spec !== 'object') return;
      wrap.dataset.duiLastWidth = String(cw);
      if (spec.type === 'line') {
        wrap.innerHTML = renderLineSvgInner(cw, spec.points || [], spec.opts || {});
      } else if (spec.type === 'multi_line') {
        wrap.innerHTML = renderMultiLineSvgInner(cw, spec.multi || { labels: [], series: [] }, spec.opts || {});
      } else if (spec.type === 'bar') {
        wrap.innerHTML = renderBarSvgInner(cw, spec.items || [], spec.opts || {});
      } else if (spec.type === 'multi_bar') {
        wrap.innerHTML = renderMultiBarSvgInner(cw, spec.multi || { labels: [], series: [] }, spec.opts || {});
      }
      bindChartWrapInteractions(wrap);
    } catch (_) {}
  }

  function hydrateIconsAndContrast(root) {
    try {
      var scope = root || document.body;
      if (!scope) return;

      // 0. Adaptive SVG Charts (ResizeObserver + Hover Crosshair/Tooltip + Donut Hover)
      var chartWraps = scope.querySelectorAll ? scope.querySelectorAll('.dui-chart-wrap[data-dui-chart]') : [];
      if (typeof ResizeObserver === 'function' && !chartResizeObserver && chartWraps.length > 0) {
        chartResizeObserver = new ResizeObserver(function(entries) {
          for (var e = 0; e < entries.length; e++) {
            reflowResponsiveChart(entries[e].target);
          }
        });
      }
      for (var cwIdx = 0; cwIdx < chartWraps.length; cwIdx++) {
        var cwEl = chartWraps[cwIdx];
        bindChartWrapInteractions(cwEl);
        reflowResponsiveChart(cwEl);
        if (chartResizeObserver && !cwEl.__duiObserved) {
          cwEl.__duiObserved = true;
          chartResizeObserver.observe(cwEl);
        }
      }
      var donutWraps = scope.querySelectorAll ? scope.querySelectorAll('.dui-donut-wrap') : [];
      for (var dwIdx = 0; dwIdx < donutWraps.length; dwIdx++) {
        bindDonutInteractions(donutWraps[dwIdx]);
      }

      // 1. Hydrate declarative <i data-dui-icon="refresh" data-size="16"></i>
      var iconEls = scope.querySelectorAll ? scope.querySelectorAll('[data-dui-icon]') : [];
      for (var i = 0; i < iconEls.length; i++) {
        var el = iconEls[i];
        var nm = el.getAttribute('data-dui-icon');
        if (!nm) continue;
        var sz = parseInt(el.getAttribute('data-size') || '16', 10) || 16;
        el.innerHTML = icon(nm, sz);
        el.removeAttribute('data-dui-icon');
      }

      // 2. Self-heal stray literal "\${DuckUI.icon('name', 24)}" written in static HTML
      if (typeof document.createTreeWalker === 'function') {
        var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
        var toReplace = [];
        var node;
        while ((node = walker.nextNode())) {
          if (node.nodeValue && node.nodeValue.indexOf('DuckUI.icon(') !== -1) {
            var pTag = node.parentNode && node.parentNode.nodeName;
            if (pTag !== 'SCRIPT' && pTag !== 'STYLE' && pTag !== 'TEXTAREA') {
              toReplace.push(node);
            }
          }
        }
        var exprRe = /\\$\\{\\s*(?:window\\.)?DuckUI\\.icon\\(\\s*['"]([a-z0-9-]+)['"]\\s*(?:,\\s*(\\d+))?\\s*\\)\\s*\\}/gi;
        for (var k = 0; k < toReplace.length; k++) {
          var tNode = toReplace[k];
          var rawTxt = tNode.nodeValue || '';
          exprRe.lastIndex = 0;
          var match = exprRe.exec(rawTxt);
          if (!match) continue;
          var parts = [];
          var lastIdx = 0;
          exprRe.lastIndex = 0;
          var m;
          while ((m = exprRe.exec(rawTxt)) !== null) {
            if (m.index > lastIdx) {
              parts.push(escapeHtml(rawTxt.slice(lastIdx, m.index)));
            }
            parts.push(icon(String(m[1]).toLowerCase(), m[2] ? parseInt(m[2], 10) : 16));
            lastIdx = exprRe.lastIndex;
          }
          if (lastIdx < rawTxt.length) {
            parts.push(escapeHtml(rawTxt.slice(lastIdx)));
          }
          var span = document.createElement('span');
          span.style.display = 'inline-flex';
          span.style.alignItems = 'center';
          span.style.gap = '6px';
          span.innerHTML = parts.join('');
          if (tNode.parentNode) tNode.parentNode.replaceChild(span, tNode);
        }
      }

      // 3. Runtime Contrast Guard: prevent white-on-white unreadable cards/heroes
      var cards = scope.querySelectorAll ? scope.querySelectorAll('.dui-hero, .dui-card, .dui-panel') : [];
      for (var c = 0; c < cards.length; c++) {
        var box = cards[c];
        var cs = window.getComputedStyle(box);
        var bgLum = parseRgbLum(cs.backgroundColor);
        var fgLum = parseRgbLum(cs.color);
        if (bgLum !== null && bgLum > 0.72 && (fgLum === null || fgLum > 0.58)) {
          if (box.classList.contains('dui-hero')) {
            box.style.background = 'radial-gradient(circle at top right, color-mix(in srgb, var(--dui-accent) 22%, transparent), transparent 58%), linear-gradient(145deg, #131c31 0%, #111827 100%)';
          } else {
            box.style.background = 'var(--dui-surface)';
          }
          box.style.color = 'var(--dui-text)';
        }
      }

      // 4. Header button tower guard: keep button-only .dui-stack inside .dui-header horizontal
      var headerStacks = scope.querySelectorAll ? scope.querySelectorAll('.dui-header > .dui-stack') : [];
      for (var h = 0; h < headerStacks.length; h++) {
        var st = headerStacks[h];
        var kids = st.children;
        if (!kids || kids.length < 2) continue;
        var allBtns = true;
        for (var j = 0; j < kids.length; j++) {
          var kd = kids[j];
          var tag = kd.tagName;
          if (tag !== 'BUTTON' && !(tag === 'A' && kd.classList.contains('dui-btn'))) {
            allBtns = false;
            break;
          }
        }
        if (allBtns) {
          st.style.flexDirection = 'row';
          st.style.flexWrap = 'wrap';
          st.style.alignItems = 'center';
          st.style.gap = '8px';
        }
      }
    } catch (_) {}
  }

  if (typeof document !== 'undefined') {
    var scheduled = false;
    function scheduleHydrate() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function() {
        scheduled = false;
        hydrateIconsAndContrast(document.body);
      }, 24);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scheduleHydrate);
    } else {
      scheduleHydrate();
    }
    if (typeof MutationObserver === 'function') {
      var obs = new MutationObserver(scheduleHydrate);
      var startObs = function() {
        if (document.body) obs.observe(document.body, { childList: true, subtree: true });
      };
      if (document.body) startObs();
      else document.addEventListener('DOMContentLoaded', startObs);
    }
  }

  function interactiveTable(container, opts) {
    var root = typeof container === 'string' ? document.querySelector(container) : container;
    if (!root) return null;
    var o = opts || {};
    var rawCols = Array.isArray(o.columns) ? o.columns : [];
    var cols = rawCols.map(function(c) {
      if (typeof c === 'string') return { key: c, label: c, num: false };
      return { key: String(c.key || ''), label: String(c.label || c.key || ''), num: Boolean(c.num), align: c.align || (c.num ? 'right' : 'left') };
    });
    var state = {
      rows: Array.isArray(o.rows) ? o.rows.slice() : [],
      query: '',
      sortKey: o.sortKey || '',
      sortDir: o.sortDir === 'desc' ? 'desc' : 'asc',
      page: 1,
      pageSize: typeof o.pageSize === 'number' && o.pageSize > 0 ? o.pageSize : 15,
      exportName: o.exportName || 'data.csv',
      emptyText: o.emptyText || 'Chưa có dữ liệu'
    };

    function filtered() {
      var q = state.query.trim().toLowerCase();
      var list = state.rows;
      if (q) {
        list = list.filter(function(r) {
          for (var i = 0; i < cols.length; i++) {
            var v = r && r[cols[i].key] != null ? String(r[cols[i].key]).toLowerCase() : '';
            if (v.indexOf(q) !== -1) return true;
          }
          return false;
        });
      }
      if (state.sortKey) {
        var sk = state.sortKey;
        var mult = state.sortDir === 'desc' ? -1 : 1;
        list = list.slice().sort(function(a, b) {
          var av = a && a[sk] != null ? a[sk] : '';
          var bv = b && b[sk] != null ? b[sk] : '';
          var an = Number(av);
          var bn = Number(bv);
          if (isFinite(an) && isFinite(bn) && String(av).trim() !== '' && String(bv).trim() !== '') {
            return (an - bn) * mult;
          }
          return String(av).localeCompare(String(bv)) * mult;
        });
      }
      return list;
    }

    function render() {
      var list = filtered();
      var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
      if (state.page > totalPages) state.page = totalPages;
      var start = (state.page - 1) * state.pageSize;
      var slice = list.slice(start, start + state.pageSize);
      var ths = cols.map(function(c) {
        var arrow = state.sortKey === c.key ? (state.sortDir === 'asc' ? ' ^' : ' v') : '';
        return '<th data-sort="' + escapeHtml(c.key) + '" style="cursor:pointer;user-select:none;text-align:' + escapeHtml(c.align) + ';">' + escapeHtml(c.label + arrow) + '</th>';
      }).join('');
      var trs = slice.length === 0
        ? '<tr><td colspan="' + Math.max(1, cols.length) + '" class="dui-muted" style="text-align:center;padding:18px;">' + escapeHtml(state.emptyText) + '</td></tr>'
        : slice.map(function(r) {
            return '<tr>' + cols.map(function(c) {
              var val = r && r[c.key] != null ? String(r[c.key]) : '';
              return '<td class="' + (c.num ? 'dui-num' : '') + '" style="text-align:' + escapeHtml(c.align) + ';">' + escapeHtml(val) + '</td>';
            }).join('') + '</tr>';
          }).join('');
      root.innerHTML = '<div class="dui-stack" style="gap:10px;">' +
        '<div class="dui-row" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<input class="dui-input dui-itbl-q" style="max-width:260px;" placeholder="Tìm kiếm nhanh..." value="' + escapeHtml(state.query) + '" />' +
          '<div class="dui-row">' +
            '<span class="dui-muted" style="font-size:12px;">' + list.length + ' dòng</span>' +
            '<button type="button" class="dui-btn dui-btn-sm dui-itbl-csv">Xuất CSV</button>' +
          '</div>' +
        '</div>' +
        '<div style="overflow-x:auto;"><table class="dui-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table></div>' +
        (totalPages > 1
          ? '<div class="dui-row" style="justify-content:flex-end;">' +
              '<button type="button" class="dui-btn dui-btn-sm dui-itbl-prev"' + (state.page <= 1 ? ' disabled' : '') + '>Trước</button>' +
              '<span class="dui-muted" style="font-size:12px;">Trang ' + state.page + '/' + totalPages + '</span>' +
              '<button type="button" class="dui-btn dui-btn-sm dui-itbl-next"' + (state.page >= totalPages ? ' disabled' : '') + '>Sau</button>' +
            '</div>'
          : '') +
      '</div>';

      var qEl = root.querySelector('.dui-itbl-q');
      if (qEl) {
        qEl.addEventListener('input', function() {
          state.query = qEl.value || '';
          state.page = 1;
          render();
          var nextQ = root.querySelector('.dui-itbl-q');
          if (nextQ) { nextQ.focus(); nextQ.setSelectionRange(nextQ.value.length, nextQ.value.length); }
        });
      }
      var csvBtn = root.querySelector('.dui-itbl-csv');
      if (csvBtn) {
        csvBtn.addEventListener('click', function() {
          download(state.exportName, toCSV(filtered()), 'text/csv;charset=utf-8');
        });
      }
      var prevBtn = root.querySelector('.dui-itbl-prev');
      if (prevBtn) prevBtn.addEventListener('click', function() { if (state.page > 1) { state.page--; render(); } });
      var nextBtn = root.querySelector('.dui-itbl-next');
      if (nextBtn) nextBtn.addEventListener('click', function() { if (state.page < totalPages) { state.page++; render(); } });
      var thList = root.querySelectorAll('th[data-sort]');
      for (var ti = 0; ti < thList.length; ti++) {
        thList[ti].addEventListener('click', function() {
          var k = this.getAttribute('data-sort') || '';
          if (state.sortKey === k) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
          else { state.sortKey = k; state.sortDir = 'asc'; }
          render();
        });
      }
    }

    render();
    return {
      setRows: function(nextRows) { state.rows = Array.isArray(nextRows) ? nextRows.slice() : []; state.page = 1; render(); },
      getFiltered: filtered
    };
  }

  function tabs(container, opts) {
    var root = typeof container === 'string' ? document.querySelector(container) : container;
    if (!root) return null;
    var o = opts || {};
    var items = Array.isArray(o.tabs) ? o.tabs : [];
    if (items.length === 0) return null;
    var activeId = o.active || items[0].id;

    function render() {
      var bar = items.map(function(t) {
        var cls = 'dui-tab' + (t.id === activeId ? ' is-active' : '');
        return '<button type="button" class="' + cls + '" data-tab="' + escapeHtml(t.id) + '">' + escapeHtml(t.label || t.id) + '</button>';
      }).join('');
      var panels = items.map(function(t) {
        var hidden = t.id === activeId ? '' : ' dui-hidden';
        return '<div class="dui-tab-panel' + hidden + '" data-tab-panel="' + escapeHtml(t.id) + '">' + (t.html || '') + '</div>';
      }).join('');
      root.innerHTML = '<div class="dui-tabs">' + bar + '</div><div class="dui-tab-panels" style="margin-top:12px;">' + panels + '</div>';
      var btns = root.querySelectorAll('.dui-tab[data-tab]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function() {
          activeId = this.getAttribute('data-tab') || activeId;
          render();
          if (typeof o.onChange === 'function') {
            try { o.onChange(activeId); } catch (_) {}
          }
        });
      }
    }

    render();
    return {
      select: function(id) { activeId = id; render(); },
      getActive: function() { return activeId; }
    };
  }

  function statStrip(container, items) {
    var arr = Array.isArray(items) ? items : [];
    var html = '<div class="dui-stat-grid">' + arr.map(function(it) {
      var tone = it.tone === 'success' ? 'var(--dui-success)' : (it.tone === 'danger' ? 'var(--dui-danger)' : (it.tone === 'warning' ? 'var(--dui-warning)' : 'var(--dui-text)'));
      return '<div class="dui-stat-card">' +
        '<div class="dui-stat-label">' + escapeHtml(it.label || '') + '</div>' +
        '<div class="dui-stat-value dui-num" style="color:' + tone + ';">' + escapeHtml(it.value != null ? String(it.value) : '--') + '</div>' +
        (it.sub ? '<div class="dui-muted" style="font-size:11.5px;margin-top:4px;">' + escapeHtml(it.sub) + '</div>' : '') +
      '</div>';
    }).join('') + '</div>';
    if (container) {
      var root = typeof container === 'string' ? document.querySelector(container) : container;
      if (root) root.innerHTML = html;
    }
    return html;
  }

  window.DuckUI = {
    escape: escapeHtml,
    uid: uid,
    toast: toast,
    confirmBox: confirmBox,
    promptBox: promptBox,
    openModal: openModal,
    icon: icon,
    hydrate: hydrateIconsAndContrast,
    lineChart: lineChart,
    barChart: barChart,
    donutChart: donutChart,
    gaugeChart: gaugeChart,
    radarChart: radarChart,
    heatmapChart: heatmapChart,
    sparkline: sparkline,
    dataTable: dataTable,
    interactiveTable: interactiveTable,
    tabs: tabs,
    statStrip: statStrip,
    formatDate: formatDate,
    formatNumber: formatNumber,
    formatMoney: formatMoney,
    toCSV: toCSV,
    download: download,
    debounce: debounce,
    setAccent: setAccent,
    autoRefresh: autoRefresh
  };
})();
`;

export const DUCK_UI_PROMPT_BRIEF = `HỆ THỐNG DUCKUI v6 ĐÃ NẠP SẴN TỰ ĐỘNG (DARK-FIRST THEME, 0 TOKEN):
- Nền mặc định tối sang trọng (--dui-bg:#0b0f19, --dui-surface:#111827, --dui-elevated:#172033, --dui-text:#f1f5f9). TUYỆT ĐỐI KHÔNG đặt background:white / #fff lên .dui-hero, .dui-card, .dui-panel (sẽ gây chữ trắng trên nền trắng!).
- KHÔNG viết lại CSS nền cho body/card/button/input/table/badge/toast/modal; <style> riêng chỉ chứa CSS bố cục đặc thù ngắn gọn.
- Nút trên header BẮT BUỘC đặt ngang trong <div class="dui-header-actions"> hoặc <div class="dui-row"> (KHÔNG xếp dọc trong .dui-stack).
- CÁCH DÙNG ICON CHUẨN:
  + Trong HTML tĩnh: dùng <i data-dui-icon="refresh" data-size="15"></i> (TUYỆT ĐỐI KHÔNG viết \${DuckUI.icon(...)} trong HTML tĩnh bên ngoài <script>!).
  + Trong template literal JS (\`...\`): dùng \${DuckUI.icon('sun', 16)} (size 15-16 cho nút, 28-40 cho hero).
- CSS classes: .dui-app, .dui-header, .dui-header-actions, .dui-title, .dui-subtitle, .dui-row, .dui-stack, .dui-spacer, .dui-search-bar, .dui-grid, .dui-grid-2/.dui-grid-3/.dui-grid-4, .dui-hero, .dui-hero-grid, .dui-hero-metric, .dui-stat-grid, .dui-stat-card, .dui-strip, .dui-day-card (.is-active), .dui-hour-card (.is-active), .dui-pill (.is-active), .dui-card, .dui-card-hover, .dui-panel, .dui-divider, .dui-btn (-primary/-ghost/-danger/-sm/-icon), .dui-field, .dui-label, .dui-input, .dui-select, .dui-textarea, .dui-checkbox, .dui-badge (-accent/-success/-warning/-danger), .dui-chip, .dui-table, .dui-stat (.dui-stat-label/.dui-stat-value), .dui-progress > .dui-progress-bar, .dui-empty, .dui-tabs > .dui-tab (.is-active), .dui-kbd, .dui-dropzone, .dui-drag-over, .dui-dragging, .dui-chart-wrap, .dui-muted, .dui-num, .dui-truncate, .dui-hidden.
- SDK window.DuckUI (v6):
  DuckUI.escape(s), DuckUI.uid(prefix), DuckUI.toast(msg, type), await DuckUI.confirmBox(msg, opts), await DuckUI.promptBox(msg, opts), await DuckUI.openModal({title, bodyHtml, okText, cancelText}),
  DuckUI.lineChart(points /*[{label,value}] hoặc đa chuỗi {labels, series:[{name,color?,values}]}*/, {height, color, unit, smooth}), DuckUI.barChart(items /*[{label,value,color?}] hoặc đa chuỗi {labels, series}*/, {height, unit, stacked, horizontal}), DuckUI.donutChart(items /*[{label,value,color?}]*/, {size, centerLabel, centerSub}), DuckUI.gaugeChart(value, {min, max, label, unit, color, size}), DuckUI.radarChart(axes /*[{label,value,max?}]*/, {size, color, max}), DuckUI.heatmapChart(cells /*[{label,value}]*/, {cols, color, unit}), DuckUI.sparkline(values /*number[]*/, {width, height, color, responsive}),
  DuckUI.dataTable(columns, rows, {maxRows, emptyText}), DuckUI.interactiveTable(containerElOrSelector, {columns, rows, pageSize, exportName}) /* bảng lọc/sắp xếp/phân trang/CSV tự động */, DuckUI.tabs(containerElOrSelector, {tabs:[{id,label,html}], active, onChange}), DuckUI.statStrip(containerElOrSelector, [{label,value,sub?,tone?}]),
  DuckUI.icon('plus'|'trash'|'edit'|'check'|'x'|'search'|'download'|'upload'|'refresh'|'grip'|'calendar'|'clock'|'chart'|'settings'|'filter'|'star'|'arrow-right'|'more'|'sun'|'cloud'|'cloud-sun'|'cloud-rain'|'cloud-lightning'|'snowflake'|'rain'|'wind'|'droplet'|'thermometer'|'gauge'|'eye'|'compass'|'sunrise'|'sunset'|'map-pin'|'trending-up'|'trending-down'|'bolt'|'moon'|'globe'|'activity'|'sparkles'|'wallet'|'coins'|'copy'|'external-link'|'info'|'alert-triangle'|'database'|'cpu'|'hard-drive'|'bell'|'terminal'|'layers', size),
  DuckUI.formatDate(v), DuckUI.formatNumber(n), DuckUI.formatMoney(n, 'VND'), DuckUI.toCSV(rows), DuckUI.download(name, text, mime), DuckUI.debounce(fn, ms), DuckUI.setAccent(hex), DuckUI.autoRefresh(fn, sec).
- RUNTIME BRIDGE NÂNG CAO (KHÔNG CẦN CDN):
  + Chọn file thật trên máy: const picked = await DuckTools.pickFiles({ title, filter, multiple }) -> { ok, paths, files: [{ path, name, ext, size }] }.
  + Tác vụ chạy nền dài + tiến trình SSE: const j = await DuckAppJobs.startMcp(server, tool, args) hoặc startSkill(toolName, args); DuckAppJobs.watch(j.job.id, { onProgress, onDone, onError }).
  + Cầu nối 2 chiều Nhân vật 3D: DuckCharacter.react('celebrate'|'success'|'error'|'warn'|'working'|'jump'|'somersault'|'dance'|'random', msg?) để Vịt 3D phản ứng ngẫu nhiên hợp ngữ cảnh; DuckCharacter.playClip('circle_somersault'|'super_high_jump'); DuckCharacter.onEvent(ev => ...) để nhận sự kiện từ Vịt 3D.
  + Thư viện Offline nội bộ (không cần mạng): <script src="/api/apps/vendor/duck-csv.js"></script>, <script src="/api/apps/vendor/duck-md.js"></script>, <script src="/api/apps/vendor/duck-utils.js"></script>.`;

export function buildDuckUiInjection(accentHex: string): string {
  const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test((accentHex || '').trim())
    ? accentHex.trim()
    : '#38bdf8';
  return `<style data-duck-ui="1" data-duck-ui-ver="6">\n${DUCK_UI_CSS}\n:root{--dui-accent:${safeAccent};}\n</style>\n<script data-duck-ui="1" data-duck-ui-ver="6">\n${DUCK_UI_SDK_JS}\n</script>`;
}
