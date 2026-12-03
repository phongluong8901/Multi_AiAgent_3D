import { invoke } from '@tauri-apps/api/core';
import { syncCognitiveMemoryWithCloud } from '../../backend/cloudHubClient';
import {
  PackCatalogSummary,
  PackExecResult,
  PackRouteResult,
  RouterKeyTestResult,
  RouterStatusPayload,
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
    defaultModel: 'gemini-3.5-flash',
    models: ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'],
    placeholder: 'AIzaSy... (1 hoặc nhiều key, ngăn cách dấu phẩy)',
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

export function sync9RouterFormForProvider(provRaw?: string) {
  const provSel = document.getElementById('select-9router-provider') as HTMLSelectElement | null;
  const prov = (provRaw || provSel?.value || 'gemini').toLowerCase();
  const preset = PROVIDER_PRESETS[prov] || PROVIDER_PRESETS.gemini;

  const keyInput = document.getElementById('input-9router-keys') as HTMLInputElement | null;
  const modelInput = document.getElementById('input-9router-model') as HTMLInputElement | null;
  const chipsEl = document.getElementById('studio-9router-model-chips');
  const accRow = document.getElementById('row-9router-account-id');
  const urlRow = document.getElementById('row-9router-base-url');

  if (keyInput) keyInput.placeholder = preset.placeholder;
  if (modelInput) modelInput.value = preset.defaultModel;
  if (accRow) accRow.style.display = preset.needsAccountId ? 'flex' : 'none';
  if (urlRow) urlRow.style.display = preset.needsBaseUrl ? 'flex' : 'none';

  if (chipsEl) {
    chipsEl.innerHTML = '';
    for (const mdl of preset.models) {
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
    return status;
  } catch (err) {
    if (box) box.textContent = `[9ROUTER ERR] ${String(err)}`;
    return null;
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

    const packSummary = Object.entries(cat.packs)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
    if (metaLog) {
      metaLog.textContent = `[READY] Tổng ${cat.total_tools} tools (${packSummary})\nPython: ${cat.python_exe || 'Chưa tìm thấy python.exe (chế độ đọc tĩnh)'}`;
    }
    renderPackEntriesList(cat.entries.slice(0, 60));
  } catch (err) {
    if (metaLog) metaLog.textContent = `[PACK ERR] ${String(err)}`;
    if (listEl) listEl.innerHTML = `<div class="dash-sub">Lỗi nạp kho Skill Pack: ${String(err)}</div>`;
  }
}

function renderPackEntriesList(
  items: Array<{
    tool_name: string;
    pack: string;
    module_name: string;
    description: string;
    score?: number;
  }>
) {
  const listEl = document.getElementById('tf-pack-skills-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  if (items.length === 0) {
    listEl.innerHTML = '<div class="dash-sub">Không tìm thấy tool phù hợp trong kho 6 pack.</div>';
    return;
  }

  for (const it of items) {
    const card = document.createElement('div');
    card.className = 'studio-subcard';
    card.style.marginBottom = '6px';

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.gap = '6px';

    const title = document.createElement('span');
    title.style.fontSize = '11px';
    title.style.fontWeight = '600';
    title.style.color = '#7dd3fc';
    title.textContent = it.tool_name;

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.style.fontSize = '9px';
    badge.textContent =
      typeof it.score === 'number' ? `[${it.pack} | BM25=${it.score}]` : `[${it.pack}]`;

    header.appendChild(title);
    header.appendChild(badge);

    const desc = document.createElement('div');
    desc.style.fontSize = '10.5px';
    desc.style.color = '#cbd5e1';
    desc.style.margin = '4px 0 6px';
    desc.textContent = it.description;

    const actRow = document.createElement('div');
    actRow.style.display = 'flex';
    actRow.style.gap = '6px';

    const argsInput = document.createElement('input');
    argsInput.type = 'text';
    argsInput.className = 'studio-input';
    argsInput.style.fontSize = '10px';
    argsInput.style.padding = '3px 7px';
    argsInput.placeholder = 'JSON args, vd: {} hoặc {"rows":"$mem_1"}';
    argsInput.value = '{}';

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
      try {
        const res = await invoke<PackExecResult>('pack_execute_skill', {
          toolName: it.tool_name,
          argsJson: argsInput.value.trim() || '{}',
          userQuery: null,
        });
        if (metaLog) {
          metaLog.textContent = res.ok
            ? `${res.summary_text}`
            : `[ERR] ${res.tool_name}: ${res.error}`;
        }
        const wmBadge = document.getElementById('tf-pack-wm-badge');
        if (wmBadge && res.mem_ref) {
          wmBadge.textContent = `[Latest: ${res.mem_ref}]`;
        }
      } catch (e) {
        if (metaLog) metaLog.textContent = `[EXEC ERR] ${String(e)}`;
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Chạy Thử';
      }
    });

    actRow.appendChild(argsInput);
    actRow.appendChild(runBtn);
    card.appendChild(header);
    card.appendChild(desc);
    card.appendChild(actRow);
    listEl.appendChild(card);
  }
}

export function initProj12BrainUi(onSpeak?: (msg: string) => void) {
  sync9RouterFormForProvider();

  document.getElementById('select-9router-provider')?.addEventListener('change', (ev) => {
    sync9RouterFormForProvider((ev.target as HTMLSelectElement).value);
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
