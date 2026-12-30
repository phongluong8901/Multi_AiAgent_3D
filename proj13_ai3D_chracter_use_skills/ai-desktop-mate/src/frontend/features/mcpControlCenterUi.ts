import { toolNote } from './toolNotes';
/**
 * Lazy-loaded MCP Control Center, Tool Playground & LLM Telemetry Dashboard.
 * Strictly zero emojis; uses clean inline SVGs.
 */
import { toolSource } from '../../core/chatDiagnostics';
import { invoke } from '@tauri-apps/api/core';

import type { McpServerConfigEntry, PackCatalogSummary, PackExecResult, PackSkillEntry } from '../../core/types';

interface LlmTelemetrySnapshot {
  total_requests: number;
  total_successes: number;
  total_errors: number;
  cache_hits: number;
  cache_saved_tokens: number;
  cache_entries: number;
  est_input_tokens: number;
  est_output_tokens: number;
  avg_latency_ms: number;
  by_provider: Array<{
    provider: string;
    requests: number;
    successes: number;
    errors: number;
    est_input_tokens: number;
    est_output_tokens: number;
    avg_latency_ms: number;
  }>;
}

let modalEl: HTMLDivElement | null = null;
let cachedTools: PackSkillEntry[] = [];
let health: NonNullable<PackCatalogSummary['health_stats']> = {};
let catalogVersion = 0;
let indexedTools: string[] = [];

function searchText(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[_-]+/g, ' ');
}

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureModal(): HTMLDivElement {
  if (modalEl && document.body.contains(modalEl)) return modalEl;
  const el = document.createElement('div');
  el.id = 'mcp-control-center-modal';
  el.style.cssText = [
    'position:fixed',
    'top:7vh',
    'left:max(18px, calc(50vw - min(470px, 45vw)))',
    'width:min(940px, 90vw)',
    'height:min(660px, 84vh)',
    'z-index:10040',
    'display:none',
    'flex-direction:column',
    'background:linear-gradient(165deg, rgba(15,23,42,0.98) 0%, rgba(7,11,24,0.99) 100%)',
    'border:1px solid rgba(56,189,248,0.45)',
    'border-radius:14px',
    'box-shadow:0 28px 72px rgba(2,6,23,0.85)',
    'color:#f1f5f9',
    'font-family:system-ui,-apple-system,Segoe UI,sans-serif',
    'overflow:hidden',
    'pointer-events:auto',
  ].join(';');

  el.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:rgba(22,32,54,0.95);border-bottom:1px solid rgba(148,163,184,0.18);">
      <div style="display:flex;align-items:center;gap:8px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2">
          <rect x="2" y="3" width="20" height="7" rx="2"></rect>
          <rect x="2" y="14" width="20" height="7" rx="2"></rect>
          <line x1="6" y1="6.5" x2="6.01" y2="6.5"></line>
          <line x1="6" y1="17.5" x2="6.01" y2="17.5"></line>
        </svg>
        <strong style="font-size:13.5px;letter-spacing:0.2px;">MCP Control Center & LLM Telemetry</strong>
      </div>
      <div style="display:flex;align-items:center;gap:6px;">
        <button id="mcc-tab-servers" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.35);background:#0284c7;color:#fff;font-size:12px;font-weight:600;cursor:pointer;">MCP Servers</button>
        <button id="mcc-tab-playground" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(148,163,184,0.22);background:rgba(30,41,59,0.7);color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer;">Tool Playground</button>
        <button id="mcc-tab-telemetry" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(148,163,184,0.22);background:rgba(30,41,59,0.7);color:#cbd5e1;font-size:12px;font-weight:600;cursor:pointer;">LLM Telemetry</button>
        <button id="mcc-btn-close" type="button" title="Về hội thoại" aria-label="Về hội thoại" style="margin-left:6px;width:28px;height:28px;border-radius:7px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.75);color:#cbd5e1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <div id="mcc-pane-servers" style="flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div id="mcc-pool-summary" style="font-size:12px;color:#94a3b8;">Đang tải trạng thái Warm Pool...</div>
        <div style="display:flex;gap:6px;">
          <button id="mcc-btn-refresh-servers" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.35);background:rgba(14,165,233,0.16);color:#7dd3fc;font-size:12px;cursor:pointer;">Làm mới</button>
          <button id="mcc-btn-restart-pool" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(251,191,36,0.4);background:rgba(245,158,11,0.16);color:#fcd34d;font-size:12px;cursor:pointer;">Restart Warm Pool</button>
          <button id="mcc-btn-reload-cat" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(52,211,153,0.4);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:12px;cursor:pointer;">Reload Catalog</button>
        </div>
      </div>
      <div id="mcc-servers-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;"></div>
    </div>

    <div id="mcc-pane-playground" style="flex:1;overflow:auto;padding:14px;display:none;flex-direction:column;gap:10px;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <select id="mcc-source" class="studio-input" aria-label="Loại công cụ" style="width:120px"><option value="">Tất cả</option><option>MCP</option><option>Skill</option></select>
        <select id="mcc-sort" class="studio-input" aria-label="Sắp xếp" style="width:143px"><option value="normal">Theo danh mục</option><option value="slow">Chậm nhất</option><option value="error">Lỗi liên tiếp</option></select>
        <input id="mcc-pg-search" type="text" placeholder="Lọc tool MCP / Skill (vd: mcp_..., weather, finance)..." style="flex:1;min-width:220px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.28);background:rgba(15,23,42,0.85);color:#f1f5f9;font-size:12.5px;" />
        <select id="mcc-pg-select" style="flex:1.2;min-width:260px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.28);background:rgba(15,23,42,0.92);color:#f1f5f9;font-size:12.5px;"></select>
      </div>
      <span id="mcc-pg-count" style="font-size:11px;color:#7dd3fc" aria-live="polite"></span>
      <div id="mcc-pg-desc" style="font-size:12px;color:#94a3b8;min-height:18px;"></div>
      <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:10px;flex:1;min-height:280px;">
        <div style="display:flex;flex-direction:column;gap:6px;">
          <label style="font-size:12px;color:#cbd5e1;font-weight:600;">Arguments JSON</label>
          <textarea id="mcc-pg-args" style="flex:1;padding:10px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:#0b1120;color:#e2e8f0;font-family:Consolas,monospace;font-size:12px;resize:none;">{}</textarea>
          <div style="display:flex;gap:6px;">
            <button id="mcc-pg-run" type="button" style="padding:7px 14px;border-radius:8px;border:none;background:linear-gradient(135deg,#0284c7,#4f46e5);color:#fff;font-size:12.5px;font-weight:600;cursor:pointer;">Chạy Test Tool</button>
            <span id="mcc-pg-status" style="align-self:center;font-size:12px;color:#94a3b8;"></span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label style="font-size:12px;color:#cbd5e1;font-weight:600;">Kết quả Raw Output</label>
            <button id="mcc-pg-copy" type="button" style="padding:3px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.25);background:rgba(30,41,59,0.7);color:#cbd5e1;font-size:11px;cursor:pointer;">Sao chép</button>
          </div>
          <pre id="mcc-pg-output" style="flex:1;margin:0;padding:10px;border-radius:8px;border:1px solid rgba(148,163,184,0.22);background:#050a14;color:#a7f3d0;font-family:Consolas,monospace;font-size:11.5px;overflow:auto;white-space:pre-wrap;word-break:break-word;">Chọn một tool và bấm "Chạy Test Tool" để kiểm tra trực tiếp.</pre>
        </div>
      </div>
    </div>

    <div id="mcc-pane-telemetry" style="flex:1;overflow:auto;padding:14px;display:none;flex-direction:column;gap:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div style="font-size:12.5px;color:#94a3b8;">Thống kê Token ước tính, Độ trễ trung bình & Prompt Cache (9Router)</div>
        <div style="display:flex;gap:6px;">
          <button id="mcc-tel-refresh" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(56,189,248,0.35);background:rgba(14,165,233,0.16);color:#7dd3fc;font-size:12px;cursor:pointer;">Làm mới</button>
          <button id="mcc-tel-clear-cache" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid rgba(248,113,113,0.4);background:rgba(239,68,68,0.15);color:#fca5a5;font-size:12px;cursor:pointer;">Xóa Prompt Cache</button>
        </div>
      </div>
      <div id="mcc-tel-kpis" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;"></div>
      <div id="mcc-tel-providers" style="overflow:auto;border:1px solid rgba(148,163,184,0.2);border-radius:10px;"></div>
    </div>
  `;

  document.getElementById('dws-view-mcp')!.appendChild(el);
  modalEl = el;

  el.querySelector('#mcc-btn-close')?.addEventListener('click', () => {
    document.getElementById('dws-tab-btn-chat')?.click();
  });
  el.querySelector('#mcc-tab-servers')?.addEventListener('click', () => switchTab('servers'));
  el.querySelector('#mcc-tab-playground')?.addEventListener('click', () => switchTab('playground'));
  el.querySelector('#mcc-tab-telemetry')?.addEventListener('click', () => switchTab('telemetry'));
  el.querySelector('#mcc-btn-refresh-servers')?.addEventListener('click', () => void loadServersTab());
  el.querySelector('#mcc-btn-restart-pool')?.addEventListener('click', async () => {
    const sumEl = el.querySelector('#mcc-pool-summary');
    if (sumEl) sumEl.textContent = '[INFO] Đang khởi động lại Warm Worker Pool...';
    try {
      await invoke('pack_restart_mcp_pool');
      await loadServersTab();
    } catch (err) {
      if (sumEl) sumEl.textContent = `[ERROR] ${String(err)}`;
    }
  });
  el.querySelector('#mcc-btn-reload-cat')?.addEventListener('click', async () => {
    const sumEl = el.querySelector('#mcc-pool-summary');
    if (sumEl) sumEl.textContent = '[INFO] Đang quét lại danh mục Skills & MCP...';
    try {
      await invoke('pack_reload_catalog');
      cachedTools = [];
      await loadServersTab();
    } catch (err) {
      if (sumEl) sumEl.textContent = `[ERROR] ${String(err)}`;
    }
  });

  el.querySelector('#mcc-sort')?.addEventListener('change', renderPlaygroundOptions);
  el.querySelector('#mcc-source')?.addEventListener('change', renderPlaygroundOptions);
  el.querySelector('#mcc-pg-search')?.addEventListener('input', () => renderPlaygroundOptions());
  el.querySelector('#mcc-pg-select')?.addEventListener('change', () => updatePlaygroundDesc());
  el.querySelector('#mcc-pg-run')?.addEventListener('click', () => void runPlaygroundTool());
  el.querySelector('#mcc-pg-copy')?.addEventListener('click', () => {
    const txt = el.querySelector('#mcc-pg-output')?.textContent || '';
    void navigator.clipboard?.writeText(txt).catch(() => {});
  });

  el.querySelector('#mcc-tel-refresh')?.addEventListener('click', () => void loadTelemetryTab());
  el.querySelector('#mcc-tel-clear-cache')?.addEventListener('click', async () => {
    try {
      await invoke('router_clear_prompt_cache');
      await loadTelemetryTab();
    } catch {
      // ignore
    }
  });

  return el;
}

function switchTab(tab: 'servers' | 'playground' | 'telemetry') {
  const el = ensureModal();
  const tabs: Array<['servers' | 'playground' | 'telemetry', string, string]> = [
    ['servers', '#mcc-tab-servers', '#mcc-pane-servers'],
    ['playground', '#mcc-tab-playground', '#mcc-pane-playground'],
    ['telemetry', '#mcc-tab-telemetry', '#mcc-pane-telemetry'],
  ];
  for (const [id, btnSel, paneSel] of tabs) {
    const btn = el.querySelector(btnSel) as HTMLButtonElement | null;
    const pane = el.querySelector(paneSel) as HTMLElement | null;
    const on = id === tab;
    if (btn) {
      btn.style.background = on ? '#0284c7' : 'rgba(30,41,59,0.7)';
      btn.style.color = on ? '#ffffff' : '#cbd5e1';
      btn.style.borderColor = on ? 'rgba(56,189,248,0.5)' : 'rgba(148,163,184,0.22)';
    }
    if (pane) pane.style.display = on ? 'flex' : 'none';
  }
  if (tab === 'servers') void loadServersTab();
  if (tab === 'playground') void loadPlaygroundTab();
  if (tab === 'telemetry') void loadTelemetryTab();
}

async function loadServersTab() {
  const el = ensureModal();
  const sumEl = el.querySelector('#mcc-pool-summary');
  const listEl = el.querySelector('#mcc-servers-list');
  if (!listEl) return;
  try {
    const [servers, poolStatus] = await Promise.all([
      invoke<McpServerConfigEntry[]>('pack_get_mcp_servers'),
      invoke<Record<string, unknown>>('pack_get_mcp_pool_status').catch(() => ({} as Record<string, unknown>)),
    ]);
    const idleW = Number((poolStatus as Record<string, unknown>).workers_idle ?? 0);
    const activeW = Number((poolStatus as Record<string, unknown>).workers_active ?? 0);
    const enabledCount = servers.filter((s) => s.enabled).length;
    if (sumEl) {
      sumEl.textContent = `MCP Servers: ${enabledCount}/${servers.length} đang bật | Warm Workers: ${idleW} idle, ${activeW} active`;
    }
    if (servers.length === 0) {
      listEl.innerHTML = '<div style="color:#94a3b8;font-size:12.5px;">Chưa tìm thấy MCP server nào trong cấu hình.</div>';
      return;
    }
    listEl.innerHTML = servers
      .map(
        (s) => `
      <div style="padding:10px 12px;border-radius:10px;border:1px solid ${s.enabled ? 'rgba(56,189,248,0.32)' : 'rgba(148,163,184,0.16)'};background:rgba(15,23,42,0.75);display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:13px;color:#f8fafc;">${esc(s.name)}</strong>
          <button data-mcc-toggle="${esc(s.name)}" data-mcc-enabled="${s.enabled ? '1' : '0'}" type="button" style="padding:3px 9px;border-radius:999px;border:none;font-size:11px;font-weight:600;cursor:pointer;background:${s.enabled ? 'rgba(16,185,129,0.22)' : 'rgba(148,163,184,0.18)'};color:${s.enabled ? '#6ee7b7' : '#94a3b8'};">${s.enabled ? 'Đang bật' : 'Đã tắt'}</button>
        </div>
        <div style="font-size:11.5px;color:#94a3b8;word-break:break-all;">${s.tool_count.toLocaleString('vi-VN')} công cụ · ${esc(s.script)}</div>
      </div>`
      )
      .join('');

    listEl.querySelectorAll<HTMLButtonElement>('[data-mcc-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.mccToggle || '';
        const cur = btn.dataset.mccEnabled === '1';
        btn.disabled = true;
        try {
          await invoke('pack_update_mcp_server', { name, enabled: !cur });
          window.dispatchEvent(new Event('duck-catalog-changed'));
          await loadServersTab();
        } catch (error) {
          if (sumEl) sumEl.textContent = '[ERROR] ' + String(error);
          btn.disabled = false;
        }
      });
    });
  } catch (err) {
    if (sumEl) sumEl.textContent = `[ERROR] ${String(err)}`;
  }
}

async function loadPlaygroundTab() {
  const version = ++catalogVersion;
  const status = ensureModal().querySelector('#mcc-pg-status');
  if (status) status.textContent = 'Đang tải danh mục…';
  try {
    const catalog = await invoke<PackCatalogSummary>('pack_get_catalog');
    if (version !== catalogVersion) return;
    health = catalog.health_stats ?? {};
    cachedTools = catalog.entries;
    indexedTools = cachedTools.map(t => searchText([t.tool_name, t.pack, t.description, toolNote(t.tool_name, t.pack, t.params)].join(' ')));
    if (status) status.textContent = '';
  } catch (error) {
    if (version !== catalogVersion) return;
    cachedTools = [];
    indexedTools = [];
    if (status) status.textContent = '[ERROR] ' + String(error);
  }
  renderPlaygroundOptions();
}

function renderPlaygroundOptions() {
  const el = ensureModal();
  const q = ((el.querySelector('#mcc-pg-search') as HTMLInputElement | null)?.value || '').trim().toLowerCase();
  const sel = el.querySelector('#mcc-pg-select') as HTMLSelectElement | null;
  if (!sel) return;
  const words = searchText(q).split(/\s+/).filter(Boolean);
  const source = el.querySelector<HTMLSelectElement>('#mcc-source')?.value;
  const matches = cachedTools.filter((entry, index) =>
    (!source || source === toolSource(entry.tool_name, entry.pack)) &&
    words.every(w => indexedTools[index].includes(w)));
  const order = el.querySelector<HTMLSelectElement>('#mcc-sort')?.value;
  if (order === 'slow' || order === 'error') {
    const key = order === 'slow' ? 'avg_ms' : 'consecutive_failures';
    matches.sort((a,b) => (health[b.tool_name]?.[key] ?? 0) - (health[a.tool_name]?.[key] ?? 0));
  }
  const exact = matches.findIndex(t => t.tool_name.toLowerCase() === q);
  if (exact > 0) matches.unshift(...matches.splice(exact, 1));
  const filtered = matches.slice(0, 120);
  const count = el.querySelector('#mcc-pg-count');
  if (count) count.textContent = filtered.length < matches.length
    ? `Hiện ${filtered.length} / ${matches.length.toLocaleString('vi-VN')} kết quả · Gõ thêm để lọc`
    : `${matches.length} kết quả`;
  const selected = order === 'normal' ? sel.value : '';
  sel.innerHTML = filtered
    .map((t) => `<option value="${esc(t.tool_name)}">[${toolSource(t.tool_name, t.pack)}] ${esc(t.tool_name)}</option>`)
    .join('');
  if (filtered.some(item => item.tool_name.toLowerCase() === q)) {
    sel.value = filtered.find(item => item.tool_name.toLowerCase() === q)!.tool_name;
  } else if (filtered.some(item => item.tool_name === selected)) sel.value = selected;
  updatePlaygroundDesc();
}

function updatePlaygroundDesc() {
  const el = ensureModal();
  const sel = el.querySelector('#mcc-pg-select') as HTMLSelectElement | null;
  const descEl = el.querySelector('#mcc-pg-desc');
  if (!sel || !descEl) return;
  const found = cachedTools.find((t) => t.tool_name === sel.value);
  const args = found?.params.map(p => p.name + (p.required ? '*' : '') + ' (' + p.param_type + ')');
  const stats = found && health[found.tool_name];
  const history = stats?.runs
    ? `${stats.successes}/${stats.runs} thành công · TB ${Math.round(stats.avg_ms)} ms · ${stats.consecutive_failures} lỗi liên tiếp`
    : 'Chưa có dữ liệu thực thi';
  descEl.textContent = found
    ? `[${found.pack} · ${found.risk_level}] ${history} · ${found.description}\n${toolNote(found.tool_name, found.pack, found.params)}\n${args?.length ? ' · ' + args.join(', ') : ''}`
    : 'Không có công cụ phù hợp.';
}

async function runPlaygroundTool() {
  const el = ensureModal();
  const sel = el.querySelector('#mcc-pg-select') as HTMLSelectElement | null;
  const argsEl = el.querySelector('#mcc-pg-args') as HTMLTextAreaElement | null;
  const statusEl = el.querySelector('#mcc-pg-status');
  const outEl = el.querySelector('#mcc-pg-output');
  if (!sel || !argsEl || !outEl) return;
  const toolName = sel.value;
  if (!toolName) return;
  const entry = cachedTools.find(item => item.tool_name === toolName);
  if (!entry) return;
  const argsJson = argsEl.value.trim() || '{}';
  try {
    const args = JSON.parse(argsJson);
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Cần một đối tượng JSON.');
    const required = cachedTools.find(t => t.tool_name === toolName)?.params.filter(p => p.required) ?? [];
    const missing = required.filter(p => !Object.prototype.hasOwnProperty.call(args, p.name));
    if (missing.length) {
      if (statusEl) statusEl.textContent = 'Thiếu tham số bắt buộc: ' + missing.map(p => p.name).join(', ');
      return;
    }
  } catch (e) {
    if (statusEl) statusEl.textContent = `[ERROR] JSON không hợp lệ: ${String(e)}`;
    return;
  }
  if (entry.risk_level === 'high' && !window.confirm('Chạy công cụ rủi ro cao ' + toolName + ' với tham số đã nhập?')) return;
  const t0 = performance.now();
  const runButton = el.querySelector<HTMLButtonElement>('#mcc-pg-run');
  if (runButton?.disabled) return;
  if (runButton) runButton.disabled = true;
  outEl.textContent = '';
  if (statusEl) statusEl.textContent = '[RUNNING] Đang thực thi...';
  try {
    const res = await invoke<PackExecResult>('pack_execute_skill', { toolName, argsJson });
    const ms = Math.round(performance.now() - t0);
    if (statusEl) statusEl.textContent = `[${res.ok ? "OK" : "ERROR"}] ${toolName} · ${ms} ms`;
    outEl.textContent = typeof res === 'string' ? res : JSON.stringify(res, null, 2);
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    if (statusEl) statusEl.textContent = `[ERR] ${ms} ms`;
    outEl.textContent = String(err);
  } finally {
    if (runButton) runButton.disabled = false;
  }
}

async function loadTelemetryTab() {
  const el = ensureModal();
  const kpisEl = el.querySelector('#mcc-tel-kpis');
  const provEl = el.querySelector('#mcc-tel-providers');
  if (!kpisEl || !provEl) return;
  try {
    const tel = await invoke<LlmTelemetrySnapshot>('router_get_telemetry');
    const cards: Array<[string, string, string]> = [
      ['Tổng Requests', String(tel.total_requests), '#38bdf8'],
      ['Thành công / Lỗi', `${tel.total_successes} / ${tel.total_errors}`, '#34d399'],
      ['Độ trễ TB', `${tel.avg_latency_ms} ms`, '#fbbf24'],
      ['Prompt Cache Hits', `${tel.cache_hits} (${tel.cache_entries} mục)`, '#a78bfa'],
      ['Token Tiết kiệm', `${tel.cache_saved_tokens.toLocaleString()} tok`, '#6ee7b7'],
      ['Token In / Out', `${tel.est_input_tokens.toLocaleString()} / ${tel.est_output_tokens.toLocaleString()}`, '#f472b6'],
    ];
    kpisEl.innerHTML = cards
      .map(
        ([label, val, col]) => `
      <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.78);">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">${esc(label)}</div>
        <div style="font-size:15px;font-weight:700;color:${col};">${esc(val)}</div>
      </div>`
      )
      .join('');

    if (!tel.by_provider.length) {
      provEl.innerHTML = '<div style="padding:12px;font-size:12px;color:#94a3b8;">Chưa có dữ liệu gọi LLM trong phiên hiện tại.</div>';
      return;
    }
    provEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:rgba(30,41,59,0.85);color:#cbd5e1;text-align:left;">
            <th style="padding:8px 10px;">Provider</th>
            <th style="padding:8px 10px;">Req</th>
            <th style="padding:8px 10px;">OK / Err</th>
            <th style="padding:8px 10px;">Avg Latency</th>
            <th style="padding:8px 10px;">Est Tokens (In / Out)</th>
          </tr>
        </thead>
        <tbody>
          ${tel.by_provider
            .map(
              (p) => `
            <tr style="border-top:1px solid rgba(148,163,184,0.14);">
              <td style="padding:7px 10px;font-weight:600;color:#f8fafc;">${esc(p.provider)}</td>
              <td style="padding:7px 10px;">${p.requests}</td>
              <td style="padding:7px 10px;">${p.successes} / ${p.errors}</td>
              <td style="padding:7px 10px;">${p.avg_latency_ms} ms</td>
              <td style="padding:7px 10px;">${p.est_input_tokens.toLocaleString()} / ${p.est_output_tokens.toLocaleString()}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    kpisEl.innerHTML = `<div style="color:#fca5a5;font-size:12px;">[ERROR] ${esc(err)}</div>`;
  }
}

export function openMcpControlCenter(initialTab: 'servers' | 'playground' | 'telemetry' = 'servers', tool?: string) {
  const el = ensureModal();
  const search = el.querySelector<HTMLInputElement>('#mcc-pg-search');
  if (search && tool) {
    search.value = tool;
    const filter = el.querySelector<HTMLSelectElement>('#mcc-source');
    if (filter) filter.value = '';
  }
  el.style.display = 'flex';
  switchTab(initialTab);
}

export function closeMcpControlCenter() {
  if (isMcpControlCenterOpen()) document.getElementById('dws-tab-btn-chat')?.click();
}

export function isMcpControlCenterOpen(): boolean {
  return Boolean(modalEl?.getClientRects().length);
}
