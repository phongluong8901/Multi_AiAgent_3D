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
.dui-title { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; margin: 0; color: var(--dui-text); }
.dui-subtitle { font-size: 13px; color: var(--dui-muted); margin: 2px 0 0; }
.dui-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dui-stack { display: flex; flex-direction: column; gap: 12px; }
.dui-spacer { flex: 1 1 auto; }
.dui-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
.dui-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.dui-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.dui-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 720px) {
  .dui-app { padding: 14px; }
  .dui-grid-2, .dui-grid-3, .dui-grid-4 { grid-template-columns: minmax(0, 1fr); }
}

.dui-card { background: var(--dui-surface); border: 1px solid var(--dui-border); border-radius: var(--dui-radius-lg); padding: 16px; }
.dui-card-hover { transition: border-color 0.16s ease, transform 0.16s ease; }
.dui-card-hover:hover { border-color: color-mix(in srgb, var(--dui-accent) 42%, transparent); transform: translateY(-1px); }
.dui-panel { background: var(--dui-elevated); border: 1px solid var(--dui-border); border-radius: var(--dui-radius); padding: 12px; }
.dui-divider { border: 0; border-top: 1px solid var(--dui-border); margin: 12px 0; }

.dui-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  height: 34px; padding: 0 14px; border-radius: var(--dui-radius);
  border: 1px solid var(--dui-border); background: var(--dui-elevated); color: var(--dui-text);
  font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  transition: filter 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}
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
  background: radial-gradient(circle at top right, color-mix(in srgb, var(--dui-accent) 18%, transparent), transparent 55%), var(--dui-surface);
  border: 1px solid color-mix(in srgb, var(--dui-accent) 28%, var(--dui-border));
  border-radius: var(--dui-radius-lg);
  padding: 20px;
}
.dui-hero-metric {
  font-size: 40px;
  font-weight: 800;
  line-height: 1.05;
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
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'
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
    var path = ICONS[name];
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
    return '<div class="dui-chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '" preserveAspectRatio="none">' +
      grid +
      '<polygon points="' + areaPts + '" fill="' + escapeHtml(color) + '" fill-opacity="0.14"/>' +
      '<polyline fill="none" stroke="' + escapeHtml(color) + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="' + polyPts + '"/>' +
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

  window.DuckUI = {
    escape: escapeHtml,
    uid: uid,
    toast: toast,
    confirmBox: confirmBox,
    promptBox: promptBox,
    openModal: openModal,
    icon: icon,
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

export const DUCK_UI_PROMPT_BRIEF = `HỆ THỐNG DUCKUI ĐÃ NẠP SẴN TỰ ĐỘNG (0 TOKEN):
- KHÔNG viết lại CSS nền cho body/card/button/input/table/badge/toast/modal; <style> riêng chỉ chứa CSS bố cục đặc thù ngắn gọn.
- CSS classes: .dui-app, .dui-header, .dui-title, .dui-subtitle, .dui-row, .dui-stack, .dui-spacer, .dui-grid, .dui-grid-2/.dui-grid-3/.dui-grid-4, .dui-hero, .dui-hero-metric, .dui-strip, .dui-day-card (.is-active), .dui-hour-card (.is-active), .dui-pill (.is-active), .dui-card, .dui-card-hover, .dui-panel, .dui-divider, .dui-btn (-primary/-ghost/-danger/-sm/-icon), .dui-field, .dui-label, .dui-input, .dui-select, .dui-textarea, .dui-checkbox, .dui-badge (-accent/-success/-warning/-danger), .dui-chip, .dui-table, .dui-stat (.dui-stat-label/.dui-stat-value), .dui-progress > .dui-progress-bar, .dui-empty, .dui-tabs > .dui-tab (.is-active), .dui-kbd, .dui-dropzone, .dui-drag-over, .dui-dragging, .dui-chart-wrap, .dui-muted, .dui-num, .dui-truncate, .dui-hidden.
- SDK window.DuckUI:
  DuckUI.escape(s), DuckUI.uid(prefix), DuckUI.toast(msg, type), await DuckUI.confirmBox(msg, opts), await DuckUI.promptBox(msg, opts), await DuckUI.openModal({title, bodyHtml, okText, cancelText}),
  DuckUI.lineChart(points /*[{label,value}]*/, {height, color, unit}), DuckUI.barChart(items /*[{label,value,color?}]*/, {height, unit}),
  DuckUI.icon('plus'|'trash'|'edit'|'check'|'x'|'search'|'download'|'upload'|'refresh'|'grip'|'calendar'|'clock'|'chart'|'settings'|'filter'|'star'|'arrow-right'|'more'|'sun'|'cloud'|'rain'|'wind'|'droplet'|'thermometer'|'map-pin'|'trending-up'|'bolt'|'moon', size),
  DuckUI.formatDate(v), DuckUI.formatNumber(n), DuckUI.formatMoney(n, 'VND'), DuckUI.toCSV(rows), DuckUI.download(name, text, mime), DuckUI.debounce(fn, ms), DuckUI.setAccent(hex), DuckUI.autoRefresh(fn, sec).`;

export function buildDuckUiInjection(accentHex: string): string {
  const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test((accentHex || '').trim())
    ? accentHex.trim()
    : '#38bdf8';
  return `<style data-duck-ui="1">\n${DUCK_UI_CSS}\n:root{--dui-accent:${safeAccent};}\n</style>\n<script data-duck-ui="1">\n${DUCK_UI_SDK_JS}\n</script>`;
}
