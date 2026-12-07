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
@media (max-width: 720px) {
  .dui-app { padding: 14px; }
  .dui-grid-2, .dui-grid-3, .dui-grid-4, .dui-hero-grid { grid-template-columns: minmax(0, 1fr); }
}

.dui-card { background: var(--dui-surface); border: 1px solid var(--dui-border); border-radius: var(--dui-radius-lg); padding: 16px; color: var(--dui-text); box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2); }
.dui-card-hover { transition: border-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease; }
.dui-card-hover:hover { border-color: color-mix(in srgb, var(--dui-accent) 45%, transparent); transform: translateY(-1px); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28); }
.dui-panel { background: var(--dui-elevated); border: 1px solid var(--dui-border); border-radius: var(--dui-radius); padding: 12px; color: var(--dui-text); }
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
.dui-chart-wrap { width: 100%; overflow: hidden; border-radius: var(--dui-radius); }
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

  function lineChart(points, opts) {
    var arr = Array.isArray(points) ? points : [];
    if (arr.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height > 80 ? o.height : 170;
    var w = 600;
    var padL = 28;
    var padR = 28;
    var padT = 26;
    var padB = 28;
    var color = o.color || 'var(--dui-accent)';
    var unit = o.unit ? String(o.unit) : '';
    var vals = arr.map(function(p){ var n = Number(p && p.value); return isFinite(n) ? n : 0; });
    var minV = Math.min.apply(null, vals);
    var maxV = Math.max.apply(null, vals);
    var span = maxV - minV;
    if (span === 0) { span = 1; minV -= 0.5; maxV += 0.5; }
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;
    var coords = arr.map(function(p, idx){
      var x = arr.length === 1 ? padL + plotW / 2 : padL + (idx / (arr.length - 1)) * plotW;
      var y = padT + (1 - (vals[idx] - minV) / span) * plotH;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), v: vals[idx], label: p && p.label != null ? String(p.label) : '' };
    });
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var gy = (padT + (g / 3) * plotH).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 3"/>';
    }
    var polyPts = coords.map(function(c){ return c.x + ',' + c.y; }).join(' ');
    var areaPts = padL + ',' + (padT + plotH) + ' ' + polyPts + ' ' + coords[coords.length - 1].x + ',' + (padT + plotH);
    var dots = coords.map(function(c, idx){
      var step = arr.length > 10 ? 2 : 1;
      var xLbl = idx % step === 0 || idx === arr.length - 1
        ? '<text x="' + c.x + '" y="' + (h - 8) + '" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="inherit">' + escapeHtml(c.label) + '</text>'
        : '';
      var vLbl = idx % step === 0 || idx === arr.length - 1
        ? '<text x="' + c.x + '" y="' + Math.max(12, c.y - 9).toFixed(1) + '" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600" font-family="inherit">' + escapeHtml(String(c.v) + unit) + '</text>'
        : '';
      return '<circle cx="' + c.x + '" cy="' + c.y + '" r="3.6" fill="' + escapeHtml(color) + '" stroke="#0b0f19" stroke-width="1.5"/>' + vLbl + xLbl;
    }).join('');
    var gradId = 'duiGrad_' + Math.random().toString(36).slice(2, 8);
    var safeColor = escapeHtml(color);
    return '<div class="dui-chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + safeColor + '" stop-opacity="0.32"/>' +
      '<stop offset="100%" stop-color="' + safeColor + '" stop-opacity="0.02"/>' +
      '</linearGradient></defs>' +
      grid +
      '<polygon points="' + areaPts + '" fill="url(#' + gradId + ')"/>' +
      '<polyline fill="none" stroke="' + safeColor + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="' + polyPts + '"/>' +
      dots +
      '</svg></div>';
  }

  function barChart(items, opts) {
    var arr = Array.isArray(items) ? items : [];
    if (arr.length === 0) return '<div class="dui-empty">Chưa có dữ liệu biểu đồ</div>';
    var o = opts || {};
    var h = typeof o.height === 'number' && o.height > 80 ? o.height : 170;
    var w = 600;
    var padL = 20;
    var padR = 20;
    var padT = 24;
    var padB = 28;
    var unit = o.unit ? String(o.unit) : '';
    var vals = arr.map(function(p){ var n = Number(p && p.value); return isFinite(n) && n > 0 ? n : 0; });
    var maxV = Math.max.apply(null, vals);
    if (maxV <= 0) maxV = 1;
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;
    var slotW = plotW / arr.length;
    var barW = Math.min(44, Math.max(12, slotW * 0.56));
    var bars = arr.map(function(p, idx){
      var v = vals[idx];
      var bh = Math.max(2, (v / maxV) * plotH);
      var cx = padL + idx * slotW + slotW / 2;
      var bx = cx - barW / 2;
      var by = padT + plotH - bh;
      var fill = p && p.color ? String(p.color) : 'var(--dui-accent)';
      var label = p && p.label != null ? String(p.label) : '';
      return '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="5" fill="' + escapeHtml(fill) + '"/>' +
        '<text x="' + cx.toFixed(1) + '" y="' + Math.max(12, by - 6).toFixed(1) + '" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600" font-family="inherit">' + escapeHtml(String(v) + unit) + '</text>' +
        '<text x="' + cx.toFixed(1) + '" y="' + (h - 8) + '" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="inherit">' + escapeHtml(label) + '</text>';
    }).join('');
    return '<div class="dui-chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '">' +
      '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(148,163,184,0.2)"/>' +
      bars +
      '</svg></div>';
  }

  function parseRgbLum(cssColor) {
    var m = String(cssColor || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    var a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (!isFinite(a) || a < 0.25) return null;
    return (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
  }

  function hydrateIconsAndContrast(root) {
    try {
      var scope = root || document.body;
      if (!scope) return;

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

export const DUCK_UI_PROMPT_BRIEF = `HỆ THỐNG DUCKUI ĐÃ NẠP SẴN TỰ ĐỘNG (DARK-FIRST THEME, 0 TOKEN):
- Nền mặc định tối sang trọng (--dui-bg:#0b0f19, --dui-surface:#111827, --dui-elevated:#172033, --dui-text:#f1f5f9). TUYỆT ĐỐI KHÔNG đặt background:white / #fff lên .dui-hero, .dui-card, .dui-panel (sẽ gây chữ trắng trên nền trắng!).
- KHÔNG viết lại CSS nền cho body/card/button/input/table/badge/toast/modal; <style> riêng chỉ chứa CSS bố cục đặc thù ngắn gọn.
- Nút trên header BẮT BUỘC đặt ngang trong <div class="dui-header-actions"> hoặc <div class="dui-row"> (KHÔNG xếp dọc trong .dui-stack).
- CÁCH DÙNG ICON CHUẨN:
  + Trong HTML tĩnh: dùng <i data-dui-icon="refresh" data-size="15"></i> (TUYỆT ĐỐI KHÔNG viết \${DuckUI.icon(...)} trong HTML tĩnh bên ngoài <script>!).
  + Trong template literal JS (\`...\`): dùng \${DuckUI.icon('sun', 16)} (size 15-16 cho nút, 28-40 cho hero).
- CSS classes: .dui-app, .dui-header, .dui-header-actions, .dui-title, .dui-subtitle, .dui-row, .dui-stack, .dui-spacer, .dui-search-bar, .dui-grid, .dui-grid-2/.dui-grid-3/.dui-grid-4, .dui-hero, .dui-hero-grid, .dui-hero-metric, .dui-stat-grid, .dui-stat-card, .dui-strip, .dui-day-card (.is-active), .dui-hour-card (.is-active), .dui-pill (.is-active), .dui-card, .dui-card-hover, .dui-panel, .dui-divider, .dui-btn (-primary/-ghost/-danger/-sm/-icon), .dui-field, .dui-label, .dui-input, .dui-select, .dui-textarea, .dui-checkbox, .dui-badge (-accent/-success/-warning/-danger), .dui-chip, .dui-table, .dui-stat (.dui-stat-label/.dui-stat-value), .dui-progress > .dui-progress-bar, .dui-empty, .dui-tabs > .dui-tab (.is-active), .dui-kbd, .dui-dropzone, .dui-drag-over, .dui-dragging, .dui-chart-wrap, .dui-muted, .dui-num, .dui-truncate, .dui-hidden.
- SDK window.DuckUI:
  DuckUI.escape(s), DuckUI.uid(prefix), DuckUI.toast(msg, type), await DuckUI.confirmBox(msg, opts), await DuckUI.promptBox(msg, opts), await DuckUI.openModal({title, bodyHtml, okText, cancelText}),
  DuckUI.lineChart(points /*[{label,value}]*/, {height, color, unit}), DuckUI.barChart(items /*[{label,value,color?}]*/, {height, unit}),
  DuckUI.icon('plus'|'trash'|'edit'|'check'|'x'|'search'|'download'|'upload'|'refresh'|'grip'|'calendar'|'clock'|'chart'|'settings'|'filter'|'star'|'arrow-right'|'more'|'sun'|'cloud'|'cloud-sun'|'cloud-rain'|'cloud-lightning'|'snowflake'|'rain'|'wind'|'droplet'|'thermometer'|'gauge'|'eye'|'compass'|'sunrise'|'sunset'|'map-pin'|'trending-up'|'trending-down'|'bolt'|'moon'|'globe'|'activity'|'sparkles'|'wallet'|'coins'|'copy'|'external-link'|'info'|'alert-triangle'|'database'|'cpu'|'hard-drive'|'bell'|'terminal'|'layers', size),
  DuckUI.formatDate(v), DuckUI.formatNumber(n), DuckUI.formatMoney(n, 'VND'), DuckUI.toCSV(rows), DuckUI.download(name, text, mime), DuckUI.debounce(fn, ms), DuckUI.setAccent(hex), DuckUI.autoRefresh(fn, sec).`;

export function buildDuckUiInjection(accentHex: string): string {
  const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test((accentHex || '').trim())
    ? accentHex.trim()
    : '#38bdf8';
  return `<style data-duck-ui="1" data-duck-ui-ver="2">\n${DUCK_UI_CSS}\n:root{--dui-accent:${safeAccent};}\n</style>\n<script data-duck-ui="1" data-duck-ui-ver="2">\n${DUCK_UI_SDK_JS}\n</script>`;
}
