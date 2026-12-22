import { invoke } from '@tauri-apps/api/core';
import { syncCognitiveMemoryWithCloud } from '../../backend/cloudHubClient';
import {
  McpServerConfigEntry,
  PackCatalogSummary,
  PackExecResult,
  PackRouteResult,
  PackSkillEntry,
  RouterKeyTestResult,
  RouterStatusPayload,
  SkillHealthStats,
  SleepConsolidationResult,
} from '../../core/types';

let cachedPackCatalog: PackCatalogSummary | null = null;

interface ProviderPresetMeta {
  defaultModel: string;
  models: string[];
  placeholder: string;
  needsAccountId?: boolean;
  needsBaseUrl?: boolean;
}

const PROVIDER_PRESETS: Record<string, ProviderPresetMeta> = {
  gemini: {
    defaultModel: 'gemini-3.5-flash-lite',
    models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-2.5-pro'],
    placeholder: 'AIzaSy... hoặc AQ.Ab8... (1 hoặc nhiều key, ngăn cách dấu phẩy)',
  },
  groq: {
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant'],
    placeholder: 'gsk_... (Groq API Key)',
  },
  cloudflare: {
    defaultModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    models: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-3-12b-it'],
    placeholder: 'Cloudflare Workers AI Token...',
    needsAccountId: true,
  },
  openai: {
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    placeholder: 'sk-... (OpenAI API Key)',
  },
  openrouter: {
    defaultModel: 'google/gemini-2.5-flash',
    models: ['google/gemini-2.5-flash', 'anthropic/claude-3.5-sonnet', 'deepseek/deepseek-chat'],
    placeholder: 'sk-or-v1-... (OpenRouter API Key)',
  },
  deepseek: {
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    placeholder: 'sk-... (DeepSeek API Key)',
  },
  custom: {
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'qwen2.5-72b-instruct'],
    placeholder: 'API Key cho endpoint OpenAI-compatible...',
    needsBaseUrl: true,
  },
};

function renderTestResultBanner(el: HTMLElement | null, res: RouterKeyTestResult) {
  if (!el) return;
  el.style.display = 'block';
  if (res.ok) {
    el.style.borderColor = 'rgba(52, 211, 153, 0.55)';
    el.style.background = 'rgba(6, 78, 59, 0.35)';
    el.style.color = '#6ee7b7';
    el.textContent = `[PASS] ${res.provider.toUpperCase()} (${res.model}) thông kết nối trong ${res.latency_ms}ms | Reply: "${res.reply_preview}"`;
  } else {
    el.style.borderColor = 'rgba(248, 113, 113, 0.55)';
    el.style.background = 'rgba(127, 29, 29, 0.35)';
    el.style.color = '#fca5a5';
    el.textContent = `[FAIL] ${res.provider.toUpperCase()} (${res.model}) (${res.latency_ms}ms): ${res.error}`;
  }
}

interface RouterProviderModelsResult {
  ok: boolean;
  provider: string;
  models: string[];
  source: string;
  error: string;
}

const LIVE_MODELS_CACHE_PREFIX = 'mate_9router_live_models_v1_';
const autoFetchedProvidersThisSession = new Set<string>();

function loadCachedLiveModels(prov: string): string[] {
  try {
    const raw = localStorage.getItem(`${LIVE_MODELS_CACHE_PREFIX}${prov}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function saveCachedLiveModels(prov: string, models: string[]) {
  try {
    localStorage.setItem(`${LIVE_MODELS_CACHE_PREFIX}${prov}`, JSON.stringify(models.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

function render9RouterModelChoices(prov: string, models: string[], updateInputIfDefault = false) {
  const modelInput = document.getElementById('input-9router-model') as HTMLInputElement | null;
  const chipsEl = document.getElementById('studio-9router-model-chips');
  const datalistEl = document.getElementById('datalist-9router-models');
  const preset = PROVIDER_PRESETS[prov] || PROVIDER_PRESETS.gemini;
  const merged = Array.from(new Set([...models, ...preset.models]));

  if (updateInputIfDefault && modelInput && merged.length > 0 && !modelInput.value.trim()) {
    modelInput.value = merged[0];
  }

  if (datalistEl) {
    datalistEl.innerHTML = '';
    for (const mdl of merged) {
      const opt = document.createElement('option');
      opt.value = mdl;
      datalistEl.appendChild(opt);
    }
  }

  if (chipsEl) {
    chipsEl.innerHTML = '';
    for (const mdl of merged.slice(0, 12)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chat-chip';
      chip.textContent = mdl;
      chip.addEventListener('click', () => {
        if (modelInput) modelInput.value = mdl;
      });
      chipsEl.appendChild(chip);
    }
  }
}

export async function fetchLive9RouterModels(provRaw?: string, silent = false): Promise<string[]> {
  const provSel = document.getElementById('select-9router-provider') as HTMLSelectElement | null;
  const prov = (provRaw || provSel?.value || 'gemini').toLowerCase();
  const keyRaw =
    (document.getElementById('input-9router-keys') as HTMLInputElement | null)?.value.trim() || '';
  const firstKey = keyRaw.split(/[,;\n\r]+/).map((s) => s.trim()).find(Boolean) || null;
  const baseUrl =
    (document.getElementById('input-9router-base-url') as HTMLInputElement | null)?.value.trim() ||
    null;
  const fetchBtn = document.getElementById('btn-9router-fetch-models') as HTMLButtonElement | null;
  const testBanner = document.getElementById('studio-9router-test-result');

  if (!silent && fetchBtn) {
    fetchBtn.disabled = true;
    fetchBtn.textContent = 'Đang quét...';
  }
  try {
    const res = await invoke<RouterProviderModelsResult>('router_fetch_provider_models', {
      provider: prov,
      apiKey: firstKey,
      baseUrl,
    });
    if (res.ok && res.models.length > 0) {
      saveCachedLiveModels(prov, res.models);
      const currentProv = (provSel?.value || 'gemini').toLowerCase();
      if (currentProv === prov) {
        render9RouterModelChoices(prov, res.models, false);
      }
      if (!silent && testBanner) {
        testBanner.style.display = 'block';
        testBanner.style.borderColor = 'rgba(56, 189, 248, 0.5)';
        testBanner.style.background = 'rgba(12, 74, 110, 0.32)';
        testBanner.style.color = '#7dd3fc';
        testBanner.textContent = `[LIVE MODELS] Đã tải ${res.models.length} model mới nhất từ ${prov.toUpperCase()} API (bấm chip hoặc gõ vào ô model để tìm toàn bộ).`;
      }
      return res.models;
    }
    if (!silent && testBanner) {
      testBanner.style.display = 'block';
      testBanner.style.borderColor = 'rgba(251, 191, 36, 0.5)';
      testBanner.style.background = 'rgba(120, 53, 15, 0.3)';
      testBanner.style.color = '#fde68a';
      testBanner.textContent = `[MODELS] ${res.error || 'Không tải được danh sách live, đang dùng gợi ý mặc định.'}`;
    }
  } catch (err) {
    if (!silent && testBanner) {
      testBanner.style.display = 'block';
      testBanner.style.borderColor = 'rgba(248, 113, 113, 0.5)';
      testBanner.style.color = '#fca5a5';
      testBanner.textContent = `[MODELS ERR] ${String(err)}`;
    }
  } finally {
    if (!silent && fetchBtn) {
      fetchBtn.disabled = false;
      fetchBtn.textContent = 'Quét Model';
    }
  }
  return [];
}

export function sync9RouterFormForProvider(provRaw?: string) {
  const provSel = document.getElementById('select-9router-provider') as HTMLSelectElement | null;
  const prov = (provRaw || provSel?.value || 'gemini').toLowerCase();
  const preset = PROVIDER_PRESETS[prov] || PROVIDER_PRESETS.gemini;

  const keyInput = document.getElementById('input-9router-keys') as HTMLInputElement | null;
  const modelInput = document.getElementById('input-9router-model') as HTMLInputElement | null;
  const accRow = document.getElementById('row-9router-account-id');
  const urlRow = document.getElementById('row-9router-base-url');

  const cachedLive = loadCachedLiveModels(prov);
  if (keyInput) keyInput.placeholder = preset.placeholder;
  if (modelInput) modelInput.value = cachedLive[0] || preset.defaultModel;
  if (accRow) accRow.style.display = preset.needsAccountId ? 'flex' : 'none';
  if (urlRow) urlRow.style.display = preset.needsBaseUrl ? 'flex' : 'none';

  render9RouterModelChoices(prov, cachedLive, false);
}

export async function refresh9RouterStudioUi(): Promise<RouterStatusPayload | null> {
  const badge = document.getElementById('studio-9router-badge');
  const box = document.getElementById('studio-9router-endpoints');
  const chips = document.getElementById('studio-9router-vault-keys');
  const stratSelect = document.getElementById('select-9router-strategy') as HTMLSelectElement | null;
  const testBanner = document.getElementById('studio-9router-test-result');

  try {
    const status = await invoke<RouterStatusPayload>('router_get_status');
    if (stratSelect && (status.strategy === 'priority' || status.strategy === 'round_robin')) {
      stratSelect.value = status.strategy;
    }
    if (badge) {
      badge.textContent = `[9ROUTER: ${status.healthy_endpoints}/${status.total_endpoints} ONLINE | ${status.strategy.toUpperCase()}]`;
      badge.style.color = status.healthy_endpoints > 0 ? '#6ee7b7' : '#fca5a5';
    }
    if (box) {
      if (status.endpoints.length === 0) {
        box.textContent =
          '[9ROUTER] Chưa có API Key nào trong .env hoặc DPAPI Vault. Hãy chọn Provider và thêm API Key ở trên.';
      } else {
        box.textContent = status.endpoints
          .map((ep) => {
            const st =
              ep.status === 'healthy'
                ? 'OK'
                : ep.status === 'cooldown'
                  ? `COOLDOWN ${ep.cooldown_remaining_sec}s`
                  : 'DISABLED';
            const lat = ep.ewma_latency_ms > 0 ? ` | EWMA ${ep.ewma_latency_ms}ms` : '';
            const stat = ep.requests > 0 ? ` | ok=${ep.successes}/${ep.requests}` : '';
            return `[${st}] ${ep.endpoint_id} (prio=${ep.priority}${lat}${stat})${ep.last_error ? ` -> ${ep.last_error}` : ''}`;
          })
          .join('\n');
      }
    }
    if (chips) {
      chips.innerHTML = '';
      for (const vk of status.vault_keys) {
        const row = document.createElement('div');
        row.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 7px;border-radius:7px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.22);font-size:10.5px;';

        const info = document.createElement('span');
        info.style.cssText = 'color:#e2e8f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const mdlTag = vk.model ? ` | ${vk.model}` : '';
        info.textContent = `[${vk.provider.toUpperCase()}] ${vk.label} (${vk.masked_key}${mdlTag})`;
        info.title = vk.base_url ? `URL: ${vk.base_url}` : vk.account_id ? `Account: ${vk.account_id}` : vk.label;

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:4px;align-items:center;flex-shrink:0;';

        const statusTag = document.createElement('span');
        statusTag.style.cssText = 'font-size:9.5px;color:#94a3b8;';

        const testBtn = document.createElement('button');
        testBtn.type = 'button';
        testBtn.className = 'action-btn';
        testBtn.style.cssText = 'padding:2px 7px;font-size:10px;border-color:rgba(52,211,153,0.42);color:#6ee7b7;';
        testBtn.textContent = 'Test';
        testBtn.addEventListener('click', async () => {
          testBtn.disabled = true;
          testBtn.textContent = '...';
          statusTag.textContent = 'Đang ping...';
          statusTag.style.color = '#93c5fd';
          try {
            const res = await invoke<RouterKeyTestResult>('router_test_api_key', {
              keyId: vk.id,
              provider: null,
              apiKey: null,
              model: null,
              accountId: null,
              baseUrl: null,
            });
            renderTestResultBanner(testBanner, res);
            if (res.ok) {
              statusTag.textContent = `OK ${res.latency_ms}ms`;
              statusTag.style.color = '#6ee7b7';
            } else {
              statusTag.textContent = 'ERR';
              statusTag.style.color = '#fca5a5';
            }
          } catch (e) {
            statusTag.textContent = 'ERR';
            statusTag.style.color = '#fca5a5';
            if (testBanner) {
              testBanner.style.display = 'block';
              testBanner.style.color = '#fca5a5';
              testBanner.textContent = `[FAIL] ${String(e)}`;
            }
          } finally {
            testBtn.disabled = false;
            testBtn.textContent = 'Test';
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'action-btn';
        delBtn.style.cssText = 'padding:2px 7px;font-size:10px;border-color:rgba(248,113,113,0.4);color:#fca5a5;';
        delBtn.textContent = 'Xóa';
        delBtn.addEventListener('click', async () => {
          await invoke('router_delete_api_key', { keyId: vk.id }).catch(() => { });
          await refresh9RouterStudioUi();
        });

        actions.append(statusTag, testBtn, delBtn);
        row.append(info, actions);
        chips.appendChild(row);
      }
    }
    window.dispatchEvent(
      new CustomEvent('duck-9router-updated', { detail: { healthy: status.healthy_endpoints } })
    );
    const activeProv =
      (document.getElementById('select-9router-provider') as HTMLSelectElement | null)?.value ||
      'gemini';
    if (
      status.vault_keys.some((k) => k.provider.toLowerCase() === activeProv.toLowerCase()) &&
      !autoFetchedProvidersThisSession.has(activeProv.toLowerCase())
    ) {
      autoFetchedProvidersThisSession.add(activeProv.toLowerCase());
      void fetchLive9RouterModels(activeProv, true);
    }
    return status;
  } catch (err) {
    if (box) box.textContent = `[9ROUTER ERR] ${String(err)}`;
    return null;
  }
}

function renderProfileBarState(activeProfile: string) {
  const norm = (activeProfile || 'all').toLowerCase();
  document
    .querySelectorAll<HTMLButtonElement>('#tf-pack-profile-bar button[data-pack-profile]')
    .forEach((btn) => {
      const prof = (btn.dataset.packProfile || 'all').toLowerCase();
      btn.className = prof === norm ? 'studio-btn-primary' : 'action-btn';
    });
}

export async function refreshMcpServersUi(): Promise<void> {
  const grid = document.getElementById('tf-mcp-servers-grid');
  const poolEl = document.getElementById('tf-mcp-pool-summary');
  if (!grid) return;

  try {
    const [servers, pool] = await Promise.all([
      invoke<McpServerConfigEntry[]>('pack_get_mcp_servers'),
      invoke<{
        workers_idle: number;
        workers_active: number;
        idle_ttl_sec: number;
        servers?: Record<string, { warm?: boolean; idle_sec?: number }>;
      }>('pack_get_mcp_pool_status').catch(() => ({
        workers_idle: 0,
        workers_active: 0,
        idle_ttl_sec: 300,
        servers: {} as Record<string, { warm?: boolean; idle_sec?: number }>,
      })),
    ]);

    const warmMap: Record<string, { warm?: boolean; idle_sec?: number }> = pool?.servers || {};
    const warmCount = Object.values(warmMap).filter((s) => s?.warm).length;
    if (poolEl) {
      poolEl.textContent = `[POOL: warm=${warmCount} | py=${pool.workers_idle}idle/${pool.workers_active}run | TTL=${pool.idle_ttl_sec}s]`;
      poolEl.style.color = warmCount > 0 ? '#6ee7b7' : '#94a3b8';
    }

    grid.innerHTML = '';
    for (const srv of servers) {
      const card = document.createElement('div');
      card.style.cssText =
        'padding:7px 8px;border-radius:7px;background:rgba(9,14,28,0.85);border:1px solid rgba(148,163,184,0.2);display:flex;flex-direction:column;gap:5px;';

      const top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';

      const left = document.createElement('label');
      left.style.cssText = 'display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-size:11px;font-weight:700;color:#e2e8f0;';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = Boolean(srv.enabled);
      const nameSpan = document.createElement('span');
      nameSpan.textContent = srv.name;
      left.append(chk, nameSpan);

      const badges = document.createElement('div');
      badges.style.cssText = 'display:inline-flex;align-items:center;gap:4px;';
      const cnt = document.createElement('span');
      cnt.className = 'badge';
      cnt.style.cssText = 'font-size:9px;padding:1px 5px;';
      cnt.textContent = `${srv.tool_count} tools`;
      const warmInfo = warmMap[srv.name];
      const stBadge = document.createElement('span');
      stBadge.className = 'badge';
      stBadge.style.cssText = warmInfo?.warm
        ? 'font-size:9px;padding:1px 5px;background:rgba(16,185,129,0.2);color:#6ee7b7;'
        : 'font-size:9px;padding:1px 5px;color:#94a3b8;';
      stBadge.textContent = warmInfo?.warm ? `[WARM ${warmInfo.idle_sec ?? 0}s]` : '[COLD]';
      badges.append(cnt, stBadge);
      top.append(left, badges);

      const bot = document.createElement('div');
      bot.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';
      const grp = document.createElement('span');
      grp.style.cssText = 'font-size:9.5px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      grp.textContent = srv.default_group || srv.script;

      const tierSel = document.createElement('select');
      tierSel.className = 'studio-input';
      tierSel.style.cssText = 'width:auto;padding:2px 5px;font-size:9.5px;background:#0b1120;color:#f8fafc;';
      tierSel.innerHTML =
        '<option value="mcp_preferred">mcp_preferred</option><option value="local_preferred">local_preferred</option>';
      tierSel.value = srv.priority_tier === 'local_preferred' ? 'local_preferred' : 'mcp_preferred';

      const applyUpdate = async (patch: { enabled?: boolean; priorityTier?: string }) => {
        chk.disabled = true;
        tierSel.disabled = true;
        const metaLog = document.getElementById('tf-pack-meta-log');
        if (metaLog) metaLog.textContent = `[MCP CONFIG] Đang cập nhật ${srv.name} và nạp lại danh mục...`;
        try {
          await invoke<McpServerConfigEntry[]>('pack_update_mcp_server', {
            name: srv.name,
            enabled: patch.enabled ?? null,
            priorityTier: patch.priorityTier ?? null,
          });
          await refreshProj11PacksUi(false);
        } catch (err) {
          if (metaLog) metaLog.textContent = `[MCP CONFIG ERR] ${String(err)}`;
        } finally {
          chk.disabled = false;
          tierSel.disabled = false;
        }
      };

      chk.addEventListener('change', () => {
        void applyUpdate({ enabled: chk.checked });
      });
      tierSel.addEventListener('change', () => {
        void applyUpdate({ priorityTier: tierSel.value });
      });

      bot.append(grp, tierSel);
      card.append(top, bot);
      grid.appendChild(card);
    }
  } catch (err) {
    grid.innerHTML = `<div class="dash-sub" style="font-size:10.5px;">[MCP ERR] ${String(err)}</div>`;
  }
}

export async function refreshProj11PacksUi(forceReload = false): Promise<void> {
  const countBadge = document.getElementById('tf-packs-count');
  const wmBadge = document.getElementById('tf-pack-wm-badge');
  const metaLog = document.getElementById('tf-pack-meta-log');
  const listEl = document.getElementById('tf-pack-skills-list');

  try {
    const cat = await invoke<PackCatalogSummary>(
      forceReload ? 'pack_reload_catalog' : 'pack_get_catalog'
    );
    cachedPackCatalog = cat;
    if (countBadge) countBadge.textContent = String(cat.total_tools);
    if (wmBadge) wmBadge.textContent = `[$mem: ${cat.working_memory_keys.length}]`;
    renderProfileBarState(cat.active_profile || 'all');

    const packSummary = Object.entries(cat.packs)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
    if (metaLog) {
      metaLog.textContent = `[READY] Tổng ${cat.total_tools} tools | Profile=${cat.active_profile || 'all'} (${packSummary})\nPython: ${cat.python_exe || 'Chưa tìm thấy python.exe (chế độ đọc tĩnh)'}`;
    }
    renderPackEntriesList(cat.entries.slice(0, 60));
    void refreshMcpServersUi();
  } catch (err) {
    if (metaLog) metaLog.textContent = `[PACK ERR] ${String(err)}`;
    if (listEl) listEl.innerHTML = `<div class="dash-sub">Lỗi nạp kho Skill Pack: ${String(err)}</div>`;
  }
}

type RenderableSkillItem = {
  tool_name: string;
  pack: string;
  module_name: string;
  description: string;
  risk_level?: string;
  score?: number;
  params?: PackSkillEntry['params'];
  avg_ms?: number;
  consecutive_failures?: number;
};

function createTelemetryBadgesEl(
  riskLevel: string,
  health: SkillHealthStats | undefined,
  fallbackAvgMs?: number,
  fallbackFail?: number
): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;';

  const avgMs = health && health.runs > 0 ? Math.round(health.avg_ms) : Math.round(fallbackAvgMs || 0);
  const runs = health?.runs || 0;
  const consecFail = health ? health.consecutive_failures : (fallbackFail || 0);

  if (runs > 0 || avgMs > 0) {
    const latBadge = document.createElement('span');
    latBadge.className = 'badge';
    const col = avgMs < 500 ? '#34d399' : avgMs < 2000 ? '#fbbf24' : '#f87171';
    const bg = avgMs < 500 ? 'rgba(16,185,129,0.16)' : avgMs < 2000 ? 'rgba(245,158,11,0.16)' : 'rgba(239,68,68,0.18)';
    latBadge.style.cssText = `font-size:9px;padding:1px 5px;color:${col};background:${bg};`;
    latBadge.textContent = runs > 0 ? `${avgMs}ms (${runs}x)` : `${avgMs}ms`;
    wrap.appendChild(latBadge);
  }
  if (consecFail > 0) {
    const errBadge = document.createElement('span');
    errBadge.className = 'badge';
    errBadge.style.cssText = 'font-size:9px;padding:1px 5px;background:rgba(239,68,68,0.22);color:#fca5a5;';
    errBadge.textContent = `[ERR x${consecFail}]`;
    wrap.appendChild(errBadge);
  }
  const rk = (riskLevel || 'low').toUpperCase();
  const rBadge = document.createElement('span');
  rBadge.className = 'badge';
  rBadge.style.cssText =
    rk === 'HIGH'
      ? 'font-size:9px;padding:1px 5px;background:rgba(239,68,68,0.2);color:#fca5a5;'
      : rk === 'MEDIUM'
        ? 'font-size:9px;padding:1px 5px;background:rgba(245,158,11,0.18);color:#fde68a;'
        : 'font-size:9px;padding:1px 5px;background:rgba(16,185,129,0.14);color:#6ee7b7;';
  rBadge.textContent = rk;
  wrap.appendChild(rBadge);
  return wrap;
}

function renderPackEntriesList(items: RenderableSkillItem[]) {
  const listEl = document.getElementById('tf-pack-skills-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  if (items.length === 0) {
    listEl.innerHTML = '<div class="dash-sub">Không tìm thấy tool phù hợp trong kho 6 pack.</div>';
    return;
  }

  const catalogByTool = new Map<string, PackSkillEntry>();
  for (const e of cachedPackCatalog?.entries || []) {
    catalogByTool.set(e.tool_name, e);
  }

  for (const it of items) {
    const full = catalogByTool.get(it.tool_name);
    const params = (it.params && it.params.length > 0 ? it.params : full?.params) || [];
    const risk = it.risk_level || full?.risk_level || 'low';
    const health = cachedPackCatalog?.health_stats?.[it.tool_name];

    const card = document.createElement('div');
    card.className = 'studio-subcard';
    card.style.marginBottom = '6px';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.gap = '6px';
    header.style.flexWrap = 'wrap';

    const title = document.createElement('span');
    title.style.fontSize = '11px';
    title.style.fontWeight = '600';
    title.style.color = '#7dd3fc';
    title.textContent = it.tool_name;

    const rightBadges = document.createElement('div');
    rightBadges.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;';
    let telemetrySlot = createTelemetryBadgesEl(risk, health, it.avg_ms, it.consecutive_failures);
    const packBadge = document.createElement('span');
    packBadge.className = 'badge';
    packBadge.style.fontSize = '9px';
    packBadge.textContent =
      typeof it.score === 'number' ? `[${it.pack} | BM25=${it.score}]` : `[${it.pack}]`;
    rightBadges.append(telemetrySlot, packBadge);

    header.appendChild(title);
    header.appendChild(rightBadges);

    const desc = document.createElement('div');
    desc.style.fontSize = '10.5px';
    desc.style.color = '#cbd5e1';
    desc.style.margin = '4px 0 6px';
    desc.textContent = it.description;

    const actRow = document.createElement('div');
    actRow.style.display = 'flex';
    actRow.style.gap = '6px';
    actRow.style.alignItems = 'center';

    const argsInput = document.createElement('input');
    argsInput.type = 'text';
    argsInput.className = 'studio-input';
    argsInput.style.fontSize = '10px';
    argsInput.style.padding = '3px 7px';
    argsInput.placeholder = 'JSON args, vd: {} hoặc {"rows":"$mem_1"}';
    argsInput.value = '{}';

    const formPanel = document.createElement('div');
    formPanel.style.cssText =
      'display:none;margin-top:6px;padding:8px;border-radius:7px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.28);flex-direction:column;gap:6px;';

    const resultPre = document.createElement('pre');
    resultPre.style.cssText =
      'display:none;margin:6px 0 0;padding:7px 9px;border-radius:7px;background:#060b16;border:1px solid rgba(148,163,184,0.24);color:#e2e8f0;font-family:ui-monospace,Consolas,monospace;font-size:10px;max-height:190px;overflow:auto;white-space:pre-wrap;word-break:break-word;';

    const syncFormToJson = () => {
      const obj: Record<string, unknown> = {};
      formPanel.querySelectorAll<HTMLElement>('[data-param-name]').forEach((ctrl) => {
        const key = ctrl.dataset.paramName || '';
        const ptype = (ctrl.dataset.paramType || 'string').toLowerCase();
        if (!key) return;
        if (ctrl instanceof HTMLInputElement && ctrl.type === 'checkbox') {
          obj[key] = ctrl.checked;
        } else if (ctrl instanceof HTMLInputElement || ctrl instanceof HTMLSelectElement) {
          const valStr = ctrl.value;
          if (valStr === '' && ctrl.dataset.paramRequired !== '1') return;
          if (ptype.includes('int') || ptype.includes('num') || ptype.includes('float')) {
            const num = Number(valStr);
            if (!Number.isNaN(num) && valStr.trim() !== '') obj[key] = num;
          } else if (ptype.includes('obj') || ptype.includes('arr') || valStr.trim().startsWith('{') || valStr.trim().startsWith('[')) {
            try {
              obj[key] = JSON.parse(valStr);
            } catch {
              obj[key] = valStr;
            }
          } else {
            obj[key] = valStr;
          }
        }
      });
      argsInput.value = JSON.stringify(obj);
    };

    const formBtn = document.createElement('button');
    formBtn.type = 'button';
    formBtn.className = 'action-btn';
    formBtn.style.cssText = 'padding:3px 8px;font-size:10px;flex-shrink:0;';
    formBtn.textContent = params.length > 0 ? `Form (${params.length})` : 'Form';
    formBtn.addEventListener('click', () => {
      const opening = formPanel.style.display === 'none';
      formPanel.style.display = opening ? 'flex' : 'none';
      if (opening && formPanel.childElementCount === 0) {
        if (params.length === 0) {
          const emptyNote = document.createElement('div');
          emptyNote.style.cssText = 'font-size:10px;color:#94a3b8;';
          emptyNote.textContent = 'Tool này không yêu cầu tham số bắt buộc — bấm Chạy Thử để kiểm tra ngay.';
          formPanel.appendChild(emptyNote);
        } else {
          for (const p of params) {
            const row = document.createElement('div');
            row.style.cssText = 'display:grid;grid-template-columns:135px 1fr;gap:6px;align-items:center;';
            const lbl = document.createElement('label');
            lbl.style.cssText = 'font-size:10px;color:#cbd5e1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
            lbl.textContent = `${p.name}${p.required ? ' *' : ''} (${p.param_type})`;
            lbl.title = p.description || p.name;

            let ctrl: HTMLInputElement | HTMLSelectElement;
            if (p.enum_values && p.enum_values.length > 0) {
              const sel = document.createElement('select');
              sel.className = 'studio-input';
              sel.style.cssText = 'font-size:10px;padding:3px 6px;background:#0b1120;color:#f8fafc;';
              if (!p.required) {
                const emptyOpt = document.createElement('option');
                emptyOpt.value = '';
                emptyOpt.textContent = '-- (mặc định) --';
                sel.appendChild(emptyOpt);
              }
              for (const ev of p.enum_values) {
                const opt = document.createElement('option');
                opt.value = ev;
                opt.textContent = ev;
                sel.appendChild(opt);
              }
              ctrl = sel;
            } else if (p.param_type.toLowerCase().includes('bool')) {
              const chk = document.createElement('input');
              chk.type = 'checkbox';
              chk.style.width = '15px';
              chk.style.height = '15px';
              ctrl = chk;
            } else {
              const inp = document.createElement('input');
              inp.type =
                p.param_type.toLowerCase().includes('int') ||
                  p.param_type.toLowerCase().includes('num') ||
                  p.param_type.toLowerCase().includes('float')
                  ? 'number'
                  : 'text';
              inp.className = 'studio-input';
              inp.style.cssText = 'font-size:10px;padding:3px 7px;';
              inp.placeholder = p.description || p.param_type;
              ctrl = inp;
            }
            ctrl.dataset.paramName = p.name;
            ctrl.dataset.paramType = p.param_type;
            ctrl.dataset.paramRequired = p.required ? '1' : '0';
            ctrl.addEventListener('input', syncFormToJson);
            ctrl.addEventListener('change', syncFormToJson);
            row.append(lbl, ctrl);
            formPanel.appendChild(row);
          }
        }
      }
    });

    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'action-btn';
    runBtn.style.padding = '3px 9px';
    runBtn.style.fontSize = '10px';
    runBtn.style.flexShrink = '0';
    runBtn.textContent = 'Chạy Thử';
    runBtn.addEventListener('click', async () => {
      runBtn.disabled = true;
      runBtn.textContent = 'Đang chạy...';
      const metaLog = document.getElementById('tf-pack-meta-log');
      const t0 = performance.now();
      try {
        const res = await invoke<PackExecResult>('pack_execute_skill', {
          toolName: it.tool_name,
          argsJson: argsInput.value.trim() || '{}',
          userQuery: null,
        });
        const clientMs = Math.round(performance.now() - t0);
        const shownMs = res.duration_ms > 0 ? res.duration_ms : clientMs;
        if (metaLog) {
          metaLog.textContent = res.ok
            ? `${res.summary_text}`
            : `[ERR] ${res.tool_name}: ${res.error}`;
        }
        const wmBadge = document.getElementById('tf-pack-wm-badge');
        if (wmBadge && res.mem_ref) {
          wmBadge.textContent = `[Latest: ${res.mem_ref}]`;
        }
        resultPre.style.display = 'block';
        resultPre.style.borderColor = res.ok
          ? 'rgba(52, 211, 153, 0.45)'
          : 'rgba(248, 113, 113, 0.5)';
        resultPre.textContent = res.ok
          ? `[OK | ${shownMs}ms${res.mem_ref ? ` | ${res.mem_ref}` : ''}]\n${res.data_json || res.summary_text}`
          : `[ERROR | ${shownMs}ms]\n${res.error || res.summary_text}`;

        // Update cached health badge inline
        if (cachedPackCatalog) {
          cachedPackCatalog.health_stats = cachedPackCatalog.health_stats || {};
          const prev = cachedPackCatalog.health_stats[it.tool_name] || {
            runs: 0,
            successes: 0,
            failures: 0,
            avg_ms: 0,
            consecutive_failures: 0,
          };
          const nextRuns = prev.runs + 1;
          const alpha = nextRuns <= 1 ? 1 : 0.35;
          const nextHealth: SkillHealthStats = {
            runs: nextRuns,
            successes: prev.successes + (res.ok ? 1 : 0),
            failures: prev.failures + (res.ok ? 0 : 1),
            avg_ms: prev.avg_ms * (1 - alpha) + shownMs * alpha,
            consecutive_failures: res.ok ? 0 : prev.consecutive_failures + 1,
          };
          cachedPackCatalog.health_stats[it.tool_name] = nextHealth;
          const nextSlot = createTelemetryBadgesEl(risk, nextHealth);
          telemetrySlot.replaceWith(nextSlot);
          telemetrySlot = nextSlot;
        }
      } catch (e) {
        if (metaLog) metaLog.textContent = `[EXEC ERR] ${String(e)}`;
        resultPre.style.display = 'block';
        resultPre.style.borderColor = 'rgba(248, 113, 113, 0.5)';
        resultPre.textContent = `[EXEC ERR]\n${String(e)}`;
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Chạy Thử';
      }
    });

    actRow.appendChild(argsInput);
    actRow.appendChild(formBtn);
    actRow.appendChild(runBtn);
    card.appendChild(header);
    card.appendChild(desc);
    card.appendChild(actRow);
    card.appendChild(formPanel);
    card.appendChild(resultPre);
    listEl.appendChild(card);
  }
}

export function initProj12BrainUi(onSpeak?: (msg: string) => void) {
  sync9RouterFormForProvider();

  document.getElementById('select-9router-provider')?.addEventListener('change', (ev) => {
    const prov = (ev.target as HTMLSelectElement).value;
    sync9RouterFormForProvider(prov);
    if (!autoFetchedProvidersThisSession.has(prov.toLowerCase())) {
      autoFetchedProvidersThisSession.add(prov.toLowerCase());
      void fetchLive9RouterModels(prov, true);
    }
  });

  document.getElementById('btn-9router-fetch-models')?.addEventListener('click', () => {
    void fetchLive9RouterModels(undefined, false);
  });

  document.getElementById('input-9router-keys')?.addEventListener('change', () => {
    const val =
      (document.getElementById('input-9router-keys') as HTMLInputElement | null)?.value.trim() ||
      '';
    if (val.length >= 12) {
      void fetchLive9RouterModels(undefined, true);
    }
  });

  document.getElementById('btn-toggle-9router-key')?.addEventListener('click', (ev) => {
    const inp = document.getElementById('input-9router-keys') as HTMLInputElement | null;
    const btn = ev.currentTarget as HTMLButtonElement;
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Ẩn' : 'Hiện';
  });

  document.getElementById('btn-9router-test-draft')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const prov =
      (document.getElementById('select-9router-provider') as HTMLSelectElement | null)?.value ||
      'gemini';
    const raw =
      (document.getElementById('input-9router-keys') as HTMLInputElement | null)?.value.trim() ||
      '';
    const firstKey = raw.split(/[,;\n\r]+/).map((s) => s.trim()).find(Boolean) || '';
    const model =
      (document.getElementById('input-9router-model') as HTMLInputElement | null)?.value.trim() ||
      null;
    const accInput = document.getElementById('input-9router-account-id') as HTMLInputElement | null;
    const accountId = accInput?.value.trim() || null;
    const baseUrl =
      (document.getElementById('input-9router-base-url') as HTMLInputElement | null)?.value.trim() ||
      null;
    const testBanner = document.getElementById('studio-9router-test-result');

    if (!firstKey) {
      if (testBanner) {
        testBanner.style.display = 'block';
        testBanner.style.borderColor = 'rgba(251, 191, 36, 0.5)';
        testBanner.style.color = '#fde68a';
        testBanner.textContent = '[WARN] Vui lòng dán API Key cần kiểm tra vào ô trên trước khi bấm Test Thông.';
      }
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Đang Test Thông...';
    if (testBanner) {
      testBanner.style.display = 'block';
      testBanner.style.borderColor = 'rgba(56, 189, 248, 0.45)';
      testBanner.style.color = '#93c5fd';
      testBanner.textContent = `[PING] Đang gọi thử ${prov.toUpperCase()} (${model || 'mặc định'})...`;
    }
    try {
      const res = await invoke<RouterKeyTestResult>('router_test_api_key', {
        keyId: null,
        provider: prov,
        apiKey: firstKey,
        model,
        accountId,
        baseUrl,
      });
      if (accInput && res.resolved_account_id && !accInput.value.trim()) {
        accInput.value = res.resolved_account_id;
      }
      renderTestResultBanner(testBanner, res);
      if (res.ok) {
        onSpeak?.(`[TEST API PASS] ${res.provider.toUpperCase()} thông kết nối (${res.latency_ms}ms)!`);
      }
    } catch (err) {
      if (testBanner) {
        testBanner.style.display = 'block';
        testBanner.style.color = '#fca5a5';
        testBanner.textContent = `[FAIL] ${String(err)}`;
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Test Thông Key';
    }
  });

  document.getElementById('btn-9router-add-key')?.addEventListener('click', async () => {
    const prov =
      (document.getElementById('select-9router-provider') as HTMLSelectElement | null)?.value ||
      'gemini';
    const input = document.getElementById('input-9router-keys') as HTMLInputElement | null;
    const raw = input?.value.trim() || '';
    const model =
      (document.getElementById('input-9router-model') as HTMLInputElement | null)?.value.trim() ||
      null;
    const label =
      (document.getElementById('input-9router-label') as HTMLInputElement | null)?.value.trim() ||
      null;
    const accountId =
      (document.getElementById('input-9router-account-id') as HTMLInputElement | null)?.value.trim() ||
      null;
    const baseUrl =
      (document.getElementById('input-9router-base-url') as HTMLInputElement | null)?.value.trim() ||
      null;
    if (!raw) return;
    try {
      await invoke('router_add_api_keys', {
        provider: prov,
        rawKeys: raw,
        label,
        accountId,
        model,
        baseUrl,
      });
      if (input) input.value = '';
      await refresh9RouterStudioUi();
      onSpeak?.(`[9ROUTER DPAPI] Đã mã hóa và nạp thêm API Key (${prov.toUpperCase()}) vào Pool xoay vòng.`);
    } catch (err) {
      const box = document.getElementById('studio-9router-endpoints');
      if (box) box.textContent = `[VAULT ERR] ${String(err)}`;
    }
  });

  document.getElementById('select-9router-strategy')?.addEventListener('change', async (ev) => {
    const val = (ev.target as HTMLSelectElement).value;
    await invoke('router_set_strategy', { strategy: val }).catch(() => { });
    await refresh9RouterStudioUi();
  });

  document.getElementById('btn-9router-reload')?.addEventListener('click', async () => {
    await invoke('router_reload_pool').catch(() => { });
    await refresh9RouterStudioUi();
  });

  document.getElementById('btn-cog-sleep-now')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      const res = await invoke<SleepConsolidationResult>('cog_consolidate_sleep');
      const msg = `[COGNITIVE MEMORY] Đã tổng hợp ${res.consolidated_events} sự kiện -> ${res.playbooks_count} Playbooks, ${res.active_facts} Facts, ${res.active_rules} Habit Rules (dọn ${res.pruned_old_logs} log cũ).`;
      const box = document.getElementById('studio-9router-endpoints');
      if (box) box.textContent = msg;
      onSpeak?.(msg);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btn-tf-pack-reload')?.addEventListener('click', () => {
    void refreshProj11PacksUi(true);
  });

  document.getElementById('btn-tf-mcp-pool-check')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    void refreshMcpServersUi();
  });

  document.getElementById('btn-tf-mcp-reload')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    void refreshProj11PacksUi(true);
  });

  document
    .querySelectorAll<HTMLButtonElement>('#tf-pack-profile-bar button[data-pack-profile]')
    .forEach((btn) => {
      btn.addEventListener('click', () => {
        const prof = btn.dataset.packProfile || 'all';
        void invoke<string>('pack_set_profile', { profile: prof })
          .then((applied) => {
            renderProfileBarState(applied);
            if (cachedPackCatalog) cachedPackCatalog.active_profile = applied;
            const metaLog = document.getElementById('tf-pack-meta-log');
            if (metaLog) {
              metaLog.textContent = `[PROFILE] Đã bật hồ sơ ưu tiên "${applied}" cho BM25 Router (giảm nhiễu và tiết kiệm token).`;
            }
            const qInp = document.getElementById('tf-pack-route-input') as HTMLInputElement | null;
            if (qInp?.value.trim()) {
              document.getElementById('btn-tf-pack-route-test')?.click();
            }
          })
          .catch(() => { });
      });
    });

  document.getElementById('btn-tf-pack-smoke-safe')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const metaLog = document.getElementById('tf-pack-meta-log');
    btn.disabled = true;
    const prevTxt = btn.textContent || 'Smoke Test Live';
    btn.textContent = 'Đang Test...';
    if (metaLog) metaLog.textContent = '[SMOKE TEST] Đang kiểm thử nhanh các skill dữ liệu live an toàn...';

    try {
      if (!cachedPackCatalog) {
        cachedPackCatalog = await invoke<PackCatalogSummary>('pack_get_catalog');
      }
      const entries = cachedPackCatalog?.entries || [];
      const pickTool = (modName: string, methodNames: string[]) => {
        for (const m of methodNames) {
          const hit = entries.find(
            (e) =>
              e.module_name === modName &&
              (e.tool_name.endsWith(`.${m}`) || e.tool_name.endsWith(`__${m}`) || e.tool_name === m)
          );
          if (hit) return { toolName: hit.tool_name, method: m };
        }
        const byMod = entries.find((e) => e.module_name === modName);
        return byMod ? { toolName: byMod.tool_name, method: '' } : null;
      };

      const probes = [
        {
          label: 'Weather (Open-Meteo)',
          hit: pickTool('skill_open_meteo_weather_client', ['get_forecast', 'get_current_weather']),
          argsFor: (m: string) =>
            m === 'get_forecast'
              ? JSON.stringify({ city: 'Hanoi', days: 3 })
              : JSON.stringify({ city: 'Hanoi' }),
        },
        {
          label: 'Forex (USD->VND)',
          hit: pickTool('skill_frankfurter_forex_client', ['get_exchange_rate']),
          argsFor: () => JSON.stringify({ from_currency: 'USD', to_currency: 'VND' }),
        },
        {
          label: 'Crypto (BTCUSDT)',
          hit: pickTool('skill_binance_crypto_client', ['get_crypto_price', 'get_market_overview']),
          argsFor: (m: string) =>
            m === 'get_market_overview'
              ? JSON.stringify({ limit: 3 })
              : JSON.stringify({ symbol: 'BTCUSDT' }),
        },
        {
          label: 'RSS Feed',
          hit: pickTool('skill_rss_feed_reader', ['get_latest_articles']),
          argsFor: () => JSON.stringify({ limit: 2 }),
        },
      ].filter((p) => p.hit !== null);

      if (probes.length === 0) {
        if (metaLog) metaLog.textContent = '[SMOKE TEST] Không tìm thấy skill live an toàn nào trong catalog.';
        return;
      }

      const tAll0 = performance.now();
      const results = await Promise.all(
        probes.map(async (p) => {
          const toolName = p.hit!.toolName;
          const argsJson = p.argsFor(p.hit!.method);
          const t0 = performance.now();
          try {
            const res = await invoke<PackExecResult>('pack_execute_skill', {
              toolName,
              argsJson,
              userQuery: null,
            });
            const ms = Math.round(performance.now() - t0);
            const snippet = (res.summary_text || res.error || '')
              .replace(/\s+/g, ' ')
              .slice(0, 110);
            return {
              label: p.label,
              toolName,
              ok: res.ok,
              ms,
              detail: snippet || (res.ok ? 'OK' : 'Unknown error'),
            };
          } catch (err) {
            return {
              label: p.label,
              toolName,
              ok: false,
              ms: Math.round(performance.now() - t0),
              detail: String(err).slice(0, 110),
            };
          }
        })
      );

      const passCount = results.filter((r) => r.ok).length;
      const totalMs = Math.round(performance.now() - tAll0);
      const lines = [
        `[SMOKE TEST] PASS ${passCount}/${results.length} (${totalMs} ms)`,
        ...results.map(
          (r) =>
            `${r.ok ? '[OK]' : '[FAIL]'} ${r.label} (${r.toolName}) - ${r.ms}ms | ${r.detail}`
        ),
      ];
      if (metaLog) metaLog.textContent = lines.join('\n');
      onSpeak?.(`[SMOKE TEST] Kiểm thử Live Skills xong: đạt ${passCount}/${results.length} (${totalMs}ms).`);
    } catch (err) {
      if (metaLog) metaLog.textContent = `[SMOKE TEST ERR] ${String(err)}`;
    } finally {
      btn.disabled = false;
      btn.textContent = prevTxt;
    }
  });

  const runPackRouteSearch = async () => {
    const q =
      (document.getElementById('tf-pack-route-input') as HTMLInputElement | null)?.value.trim() ||
      '';
    const metaLog = document.getElementById('tf-pack-meta-log');
    if (!q) {
      if (cachedPackCatalog) renderPackEntriesList(cachedPackCatalog.entries.slice(0, 60));
      return;
    }
    try {
      const routed = await invoke<PackRouteResult>('pack_route_skills', { query: q, topK: 10 });
      if (metaLog) {
        metaLog.textContent = `[BM25 SUB-GOALS: ${routed.sub_goals.join(' -> ')}] Chọn Top-${routed.routed.length}/${routed.total_indexed} tools:`;
      }
      if (routed.routed.length > 0) {
        renderPackEntriesList(routed.routed);
      } else if (cachedPackCatalog) {
        const kw = q.toLowerCase();
        const filtered = cachedPackCatalog.entries.filter(
          (e) =>
            e.tool_name.toLowerCase().includes(kw) ||
            e.pack.toLowerCase().includes(kw) ||
            e.description.toLowerCase().includes(kw)
        );
        renderPackEntriesList(filtered.slice(0, 50));
      }
    } catch (err) {
      if (metaLog) metaLog.textContent = `[BM25 ERR] ${String(err)}`;
    }
  };

  document.getElementById('btn-tf-pack-route-test')?.addEventListener('click', () => {
    void runPackRouteSearch();
  });
  document.getElementById('tf-pack-route-input')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') void runPackRouteSearch();
  });

  document.getElementById('btn-tf-sync-cog-memory')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const logEl = document.getElementById('tf-cloud-status-log');
    btn.disabled = true;
    if (logEl) logEl.textContent = '[MEMORY SYNC] Đang đồng bộ 2 chiều Cognitive Memory với MongoDB...';
    try {
      const res = await syncCognitiveMemoryWithCloud();
      const msg = `[MEMORY SYNC OK] Đã hợp nhất ${res.merged_local} mục (Facts=${res.total_facts}, Rules=${res.total_rules}, Playbooks=${res.total_playbooks}).`;
      if (logEl) logEl.textContent = msg;
      onSpeak?.(msg);
    } catch (err) {
      if (logEl) logEl.textContent = `[MEMORY SYNC ERR] ${String(err)}`;
    } finally {
      btn.disabled = false;
    }
  });

  void refresh9RouterStudioUi();
}
