/**
 * Telemetry, Hardware/Network/Bitcoin/AppMetrics/Weather Runners & Gemini Vision Screen.
 * Extracted from assistant.ts to keep modules cohesive, fast to compile, and easy to maintain.
 */

import { invoke } from '@tauri-apps/api/core';
import { appState } from '../core/state';
import { fireAnimationTrigger } from '../core/animationBinder';
import { spawnAlertEffect, spawnParticles, spawnScanEffect } from '../core/particles';
import { playAlertBeep } from '../core/soundFx';
import { isP2pSessionActive } from '../core/p2pArenaBridge';
import {
  AppProcessMetrics,
  BitcoinInfo,
  HardwareInfo,
  NetworkInfo,
  RouterStatusPayload,
  WeatherEffectMode,
  WeatherInfo,
  WeatherSkyCondition,
  WeatherTimeSetting,
} from '../core/types';
import { getResolvedWeatherSummary, triggerWeatherRainbow3D } from '../core/weather3dBridge';
import {
  AccessoryType,
  equipAccessory3D,
  isCostumeAccessory,
} from '../characters/accessories3d';
import {
  hideSuggestionButtons,
  showResourceAlert,
  showSuggestionButtons,
  showTelemetrySection,
} from '../frontend/ui';
import type { ResourceReading } from '../frontend/components/speechBubble';

export interface TelemetryRunnerDeps {
  speak: (msg: string) => void;
  pushChatHistory: (role: 'user' | 'assistant', content: string) => void;
  scheduleScanIdleReset: (delayMs?: number) => void;
  runWithToolAnim: <T>(
    toolKey: string,
    fn: () => Promise<T>,
    isOk?: (res: T) => boolean
  ) => Promise<T>;
  invokeCachedTelemetry: <T>(
    cacheKey: string,
    command: string,
    bypassCache?: boolean
  ) => Promise<T>;
  getCpuAlertPct: () => number;
  setCpuAlertPctVal: (val: number) => void;
  getRamAlertGb: () => number;
  setRamAlertGbVal: (val: number) => void;
  setAutoCheckEnabledVal: (enabled: boolean) => void;
  getLastHwAlertAt: () => number;
  setLastHwAlertAt: (ts: number) => void;
  setLastBtcPrice: (price: number) => void;
  getGeminiApiKey: () => string;
  getGeminiModel: () => string;
  getOllamaModel: () => string;
  setOllamaModelVal: (model: string) => void;
  getLlmRouteMode: () => string;
  getRouterHealthyCount: () => number;
  setRouterHealthyCount: (n: number) => void;
  getLastRouterEndpointLabel: () => string;
  setIsOllamaOnline: (online: boolean) => void;
  getDanceCb: () => (() => void) | null;
  updateWeatherDashboard: (w: WeatherInfo) => void;
  updateStudioWeatherPreviewUi: () => void;
  syncLiveWeather3D: (mode?: WeatherEffectMode | 'auto', interactive?: boolean) => Promise<string>;
  runMemoryCheck: (interactive?: boolean) => Promise<unknown>;
  refreshEnglishVocabHistoryUi: () => Promise<unknown>;
}

const WEATHER_ACCESSORY_SET = new Set<AccessoryType>([
  'sun_hat_glasses',
  'rain_umbrella',
  'winter_beanie',
  'bamboo_copter',
  'halo',
]);

export function mapCustomWeatherToEffectMode(
  sky: WeatherSkyCondition,
  tempC: number,
  timeOverride: WeatherTimeSetting
): WeatherEffectMode {
  if (sky === 'rain' || sky === 'storm') {
    return tempC <= 16 ? 'cold' : 'rain';
  }
  if (sky === 'wind') return 'wind';
  if (timeOverride === 'night') return 'night';
  if (tempC <= 16) return 'cold';
  if (tempC >= 33) return 'hot';
  return 'clear';
}

export function formatUptimeText(secs: number): string {
  const m = Math.floor(secs / 60);
  const h = Math.floor(m / 60);
  const remM = m % 60;
  const remS = secs % 60;
  if (h > 0) return `${h} giờ ${remM} phút`;
  if (remM > 0) return `${remM} phút ${remS} giây`;
  return `${secs} giây`;
}

export function formatHardwareSummary(hw: HardwareInfo): string {
  const cpuShort = hw.cpu_name.replace(/\(R\)|\(TM\)|CPU|Processor/gi, '').trim().slice(0, 28);
  const gpuShort = hw.gpu_name.replace(/NVIDIA|AMD|Intel\(R\)/gi, '').trim().slice(0, 24);
  return `CPU: ${cpuShort} (${hw.cpu_load_pct.toFixed(0)}%) | RAM: ${hw.ram_used_gb.toFixed(1)}/${hw.ram_total_gb.toFixed(1)} GB (${hw.ram_used_pct.toFixed(0)}%) | GPU: ${gpuShort}`;
}

export function formatNetworkSummary(net: NetworkInfo): string {
  const inetText = net.internet_ok ? `Internet OK (Ping ${net.latency_ms}ms)` : 'Mất kết nối Internet';
  const ipText = net.local_ip ? ` | IP: ${net.local_ip}` : '';
  const wifiText = net.wifi_ssid ? ` (${net.wifi_ssid})` : '';
  const connText = net.conn_summary ? ` | ${net.conn_summary}` : '';
  const llmText = net.ollama_ok ? ` | Ollama OK` : ' | Ollama chưa chạy';
  return `${inetText}${ipText}${wifiText}${connText}${llmText}`;
}

export function formatBitcoinSummary(btc: BitcoinInfo): string {
  const sign = btc.change_24h_pct >= 0 ? '+' : '';
  const priceFmt = btc.price_usd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `Bitcoin: $${priceFmt} (${sign}${btc.change_24h_pct.toFixed(2)}% / 24h)`;
}

export function resolveWeatherModeFromInfo(w: WeatherInfo): WeatherEffectMode {
  const desc = (w.description || '').toLowerCase();
  const code = typeof w.weather_code === 'number' ? w.weather_code : -1;
  const hour = new Date().getHours();

  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99) ||
    /mưa|mua\b|dông|dong\b|giông|giong\b|sấm|sét|bão|rain|drizzle|thunder|storm|shower|downpour/.test(
      desc
    )
  ) {
    return 'rain';
  }
  if (
    (code >= 71 && code <= 77) ||
    code === 85 ||
    code === 86 ||
    /tuyết|tuyet|snow|sleet|băng|bang|rét|ret|lạnh|lanh|sương giá/.test(desc) ||
    w.temp_c <= 17
  ) {
    return 'cold';
  }
  if (w.wind_kmh >= 24 || /gió mạnh|gio manh|gió lớn|windy|gale|gust/.test(desc)) {
    return 'wind';
  }
  if (w.is_day === false || hour >= 19 || hour < 5) {
    return 'night';
  }
  if (
    w.temp_c >= 31 ||
    w.feels_like_c >= 34 ||
    /nắng gắt|nang gat|oi bức|nóng|nong|hot|sunny/.test(desc)
  ) {
    return 'hot';
  }
  return 'clear';
}

export function pushDashboardAlert(text: string) {
  const container = document.getElementById('dash-alerts');
  if (!container) return;
  const timeStr = new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const item = document.createElement('div');
  item.className = 'alert-item';
  item.textContent = `[${timeStr}] ${text}`;
  container.prepend(item);
  while (container.children.length > 8) {
    container.removeChild(container.lastChild!);
  }
}

export function updateAppMetricsDashboard(m: AppProcessMetrics) {
  const pidEl = document.getElementById('dash-app-pid');
  const ramEl = document.getElementById('dash-app-ram');
  const ramSubEl = document.getElementById('dash-app-ram-sub');
  const ramBar = document.getElementById('dash-app-ram-bar');
  const cpuEl = document.getElementById('dash-app-cpu');
  const cpuSubEl = document.getElementById('dash-app-cpu-sub');
  const cpuBar = document.getElementById('dash-app-cpu-bar');
  const uptimeEl = document.getElementById('dash-app-uptime');
  const statusBadge = document.getElementById('dash-app-status-badge');

  if (pidEl) pidEl.textContent = `PID: ${m.pid}`;
  if (ramEl) ramEl.textContent = `${m.app_ram_mb.toFixed(1)} MB`;
  if (ramSubEl) {
    ramSubEl.textContent = `Đỉnh: ${m.app_peak_ram_mb.toFixed(1)} MB | Ảo: ${m.app_virtual_mem_mb.toFixed(1)} MB`;
  }
  if (ramBar) {
    const ramPct = Math.min(100, Math.max(5, (m.app_ram_mb / 450) * 100));
    ramBar.style.width = `${ramPct}%`;
  }
  if (cpuEl) cpuEl.textContent = `${m.app_cpu_pct.toFixed(1)}%`;
  if (cpuSubEl) {
    cpuSubEl.textContent = `Trên ${m.system_cpu_cores} CPU Cores | ${m.app_handles} Handles`;
  }
  if (cpuBar) {
    const cpuPct = Math.min(100, Math.max(4, m.app_cpu_pct * 6));
    cpuBar.style.width = `${cpuPct}%`;
  }
  if (uptimeEl) {
    const mns = Math.floor(m.uptime_seconds / 60);
    const hrs = Math.floor(mns / 60);
    const remM = mns % 60;
    const secs = m.uptime_seconds % 60;
    uptimeEl.textContent = hrs > 0 ? `${hrs}h ${remM}p` : `${remM}p ${secs}s`;
  }
  if (statusBadge) {
    if (m.app_ram_mb < 220 && m.app_cpu_pct < 5) {
      statusBadge.textContent = '[RẤT TỐI ƯU]';
      statusBadge.style.color = '#34d399';
    } else if (m.app_ram_mb < 450 && m.app_cpu_pct < 15) {
      statusBadge.textContent = '[BÌNH THƯỜNG]';
      statusBadge.style.color = '#38bdf8';
    } else {
      statusBadge.textContent = '[ĐANG TẢI]';
      statusBadge.style.color = '#fbbf24';
    }
  }
}

export function updateNetworkDashboard(net: NetworkInfo) {
  const pingEl = document.getElementById('dash-net-ping');
  const detailEl = document.getElementById('dash-net-detail');
  if (pingEl) {
    pingEl.textContent = net.internet_ok ? `${net.latency_ms} ms` : 'OFFLINE';
    pingEl.style.color = net.internet_ok ? '#34d399' : '#f87171';
  }
  if (detailEl) {
    const inet = net.internet_ok ? 'Internet OK' : 'Mất mạng';
    const ipPart = net.local_ip ? ` | IP: ${net.local_ip}` : '';
    const wifiPart = net.wifi_ssid ? ` (${net.wifi_ssid})` : '';
    const connPart = net.conn_summary ? ` | ${net.conn_summary}` : '';
    const llm = net.ollama_ok ? ` | Ollama OK` : ' | Ollama Offline';
    detailEl.textContent = `${inet}${ipPart}${wifiPart}${connPart}${llm}`;
  }
}

export function updateBitcoinDashboard(btc: BitcoinInfo) {
  const priceEl = document.getElementById('dash-btc-price');
  const changeEl = document.getElementById('dash-btc-change');
  const srcEl = document.getElementById('dash-btc-src');

  const sign = btc.change_24h_pct >= 0 ? '+' : '';
  const priceFmt = btc.price_usd.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (priceEl) priceEl.textContent = `$${priceFmt}`;
  if (srcEl) srcEl.textContent = btc.source;
  if (changeEl) {
    changeEl.textContent = `${sign}${btc.change_24h_pct.toFixed(2)}%`;
    changeEl.classList.remove('up', 'down');
    changeEl.classList.add(btc.change_24h_pct >= 0 ? 'up' : 'down');
  }
}

export function checkPostRainRainbowTransition() {
  const summary = getResolvedWeatherSummary();
  const hasPrecip = summary.precip !== 'none';
  if (appState.weatherLastHadPrecip && !hasPrecip && summary.timeOfDay !== 'night') {
    triggerWeatherRainbow3D(20);
  }
  appState.weatherLastHadPrecip = hasPrecip;
}

export function applyWeatherAccessory(mode: WeatherEffectMode) {
  if (isCostumeAccessory(appState.activeAccessory)) {
    return;
  }
  const desired: AccessoryType =
    mode === 'hot'
      ? 'sun_hat_glasses'
      : mode === 'rain'
        ? 'rain_umbrella'
        : mode === 'cold'
          ? 'winter_beanie'
          : mode === 'wind'
            ? 'bamboo_copter'
            : mode === 'night'
              ? 'halo'
              : 'none';

  if (desired === 'none') {
    if (WEATHER_ACCESSORY_SET.has(appState.activeAccessory)) {
      equipAccessory3D('none', false);
    }
    return;
  }
  if (appState.activeAccessory !== desired) {
    equipAccessory3D(desired, false);
  }
}

export function syncWeatherUiAndTriggerEvent(
  mode: WeatherEffectMode,
  dropdownMode: WeatherEffectMode | 'auto',
  fireEvent: boolean
) {
  const sel = document.getElementById('select-weather-fx') as HTMLSelectElement | null;
  if (sel) {
    sel.value = dropdownMode;
  }
  if (fireEvent) {
    fireAnimationTrigger('event', `weather:${mode}`, 'enter');
  }
}

export function createTelemetryRunner(deps: TelemetryRunnerDeps) {
  function setAutoCheckEnabled(enabled: boolean) {
    deps.setAutoCheckEnabledVal(enabled);
    localStorage.setItem('mate_autocheck', String(enabled));
  }

  function isHardwareOverThreshold(hw: HardwareInfo): { cpuHigh: boolean; ramHigh: boolean } {
    return {
      cpuHigh: hw.cpu_load_pct >= deps.getCpuAlertPct(),
      ramHigh: hw.ram_used_gb >= deps.getRamAlertGb(),
    };
  }

  function updateHardwareDashboard(hw: HardwareInfo) {
    const cpuNameEl = document.getElementById('dash-cpu-name');
    const cpuPctEl = document.getElementById('dash-cpu-pct');
    const cpuBarEl = document.getElementById('dash-cpu-bar');
    const ramValEl = document.getElementById('dash-ram-val');
    const ramBarEl = document.getElementById('dash-ram-bar');
    const gpuNameEl = document.getElementById('dash-gpu-name');
    const diskValEl = document.getElementById('dash-disk-val');

    const cpuShort = hw.cpu_name.replace(/\(R\)|\(TM\)|CPU|Processor/gi, '').trim();
    const gpuShort = hw.gpu_name.replace(/NVIDIA|AMD|Intel\(R\)/gi, '').trim();

    if (cpuNameEl) cpuNameEl.textContent = cpuShort;
    if (cpuPctEl) cpuPctEl.textContent = `${hw.cpu_load_pct.toFixed(0)}%`;
    if (cpuBarEl) {
      cpuBarEl.style.width = `${Math.min(100, hw.cpu_load_pct)}%`;
      cpuBarEl.classList.toggle('warn', hw.cpu_load_pct >= deps.getCpuAlertPct());
    }

    if (ramValEl) {
      ramValEl.textContent = `${hw.ram_used_gb.toFixed(1)} / ${hw.ram_total_gb.toFixed(1)} GB (${hw.ram_used_pct.toFixed(0)}%)`;
    }
    if (ramBarEl) {
      ramBarEl.style.width = `${Math.min(100, hw.ram_used_pct)}%`;
      ramBarEl.classList.toggle('warn', hw.ram_used_gb >= deps.getRamAlertGb());
    }

    if (gpuNameEl) gpuNameEl.textContent = gpuShort;
    if (diskValEl) {
      diskValEl.textContent = `${hw.disk_free_gb.toFixed(0)} / ${hw.disk_total_gb.toFixed(0)} GB trống`;
    }

    const batEl = document.getElementById('dash-bat-val');
    if (batEl) {
      if (hw.battery_pct !== undefined && hw.battery_pct >= 0) {
        batEl.textContent = `${hw.battery_pct}%${hw.battery_charging ? ' (Đang sạc)' : ''}`;
      } else {
        batEl.textContent = 'Máy bàn (AC)';
      }
    }

    const procsEl = document.getElementById('dash-top-procs');
    if (procsEl && hw.top_processes) {
      procsEl.textContent = `Top RAM: ${hw.top_processes}`;
    }
  }

  function offerDashboardDetail(section: Parameters<typeof showTelemetrySection>[0]) {
    showSuggestionButtons(
      () => {
        showTelemetrySection(section);
        hideSuggestionButtons();
      },
      () => {
        hideSuggestionButtons();
      },
      'Chi tiết',
      'Đóng'
    );
  }

  function triggerHardwareAlertUi(hw: HardwareInfo) {
    const cpuLimit = deps.getCpuAlertPct();
    const ramLimit = deps.getRamAlertGb();
    const readings: ResourceReading[] = [];
    if (hw.cpu_load_pct >= cpuLimit) {
      readings.push({ name: 'CPU', value: `${hw.cpu_load_pct.toFixed(0)}%`, limit: `${cpuLimit}%` });
    }
    if (hw.ram_used_gb >= ramLimit) {
      readings.push({ name: 'RAM', value: `${hw.ram_used_gb.toFixed(1)} GB`, limit: `${ramLimit} GB` });
    }
    if (readings.length === 0) return;

    const alertText = readings.map(({ name, value, limit }) => `${name} ${value} (ngưỡng ${limit})`).join(', ');
    const bubbleEl = document.getElementById('speech-bubble');
    if (bubbleEl && !appState.isBubbleVisible) {
      bubbleEl.style.display = 'flex';
      appState.isBubbleVisible = true;
      document.getElementById('dock-btn-chat')?.classList.add('active');
    }

    appState.velY = -7;
    appState.setState('ALERT');
    appState.setExpression('surprised', 4.0);
    spawnAlertEffect(appState.posX, appState.posY);
    fireAnimationTrigger('event', 'hw_high_alert', 'enter');
    playAlertBeep(appState.posX);
    pushDashboardAlert(`CẢNH BÁO: ${alertText}`);
    showResourceAlert(readings, `Cảnh báo tài nguyên. ${alertText}. Bấm Chi tiết để mở bảng theo dõi.`);
  }

  async function checkHardwareAlertNow() {
    if (isP2pSessionActive()) return;
    try {
      const hw = await invoke<HardwareInfo>('check_hardware');
      updateHardwareDashboard(hw);
      const { cpuHigh, ramHigh } = isHardwareOverThreshold(hw);
      const now = Date.now();
      if ((cpuHigh || ramHigh) && now - deps.getLastHwAlertAt() >= 60_000) {
        deps.setLastHwAlertAt(now);
        triggerHardwareAlertUi(hw);
      }
    } catch {
      // Bỏ qua lỗi nền
    }
  }

  function setCpuAlertPct(pct: number, saveDb = true) {
    const clamped = Math.max(10, Math.min(100, Math.round(pct)));
    deps.setCpuAlertPctVal(clamped);
    deps.setLastHwAlertAt(0);
    localStorage.setItem('mate_alert_cpu_pct', String(clamped));
    const inputEl = document.getElementById('input-alert-cpu') as HTMLInputElement | null;
    if (inputEl) inputEl.value = String(clamped);
    if (saveDb) {
      void invoke('memory_save_profile', {
        key: 'Ngưỡng CPU',
        value: `${clamped}%`,
      }).catch(() => {});
      void checkHardwareAlertNow();
    }
  }

  function setRamAlertGb(gb: number, saveDb = true) {
    const clamped = Math.max(1, Math.min(128, Math.round(gb * 10) / 10));
    deps.setRamAlertGbVal(clamped);
    deps.setLastHwAlertAt(0);
    localStorage.setItem('mate_alert_ram_gb', String(clamped));
    const inputEl = document.getElementById('input-alert-ram') as HTMLInputElement | null;
    if (inputEl) inputEl.value = String(clamped);
    if (saveDb) {
      void invoke('memory_save_profile', {
        key: 'Ngưỡng RAM',
        value: `${clamped} GB`,
      }).catch(() => {});
      void checkHardwareAlertNow();
    }
  }

  async function runCheckAppMetrics(interactive = true): Promise<string> {
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
      }
      try {
        const m = await deps.invokeCachedTelemetry<AppProcessMetrics>(
          'app_metrics',
          'get_app_process_metrics',
          interactive
        );
        updateAppMetricsDashboard(m);
        const upStr = formatUptimeText(m.uptime_seconds);
        const summary = `[HIỆU NĂNG APP DUCK AI MANAGER] PID: ${m.pid} | CPU: ${m.app_cpu_pct}% (trên ${m.system_cpu_cores} nhân) | RAM: ${m.app_ram_mb} MB (Đỉnh: ${m.app_peak_ram_mb} MB, Bộ nhớ ảo: ${m.app_virtual_mem_mb} MB) | ${m.app_handles} Handles | Thời gian chạy: ${upStr}`;
        if (interactive) {
          deps.speak(
            `App Duck AI Manager đang chạy nhẹ: CPU ${m.app_cpu_pct}% trên ${m.system_cpu_cores} nhân, RAM ${m.app_ram_mb} MB. Bấm "Chi tiết" để xem bảng hiệu năng.`
          );
          offerDashboardDetail('app_metrics');
        }
        return summary;
      } catch (err) {
        const msg = `[LỖI ĐO HIỆU NĂNG APP] ${String(err)}`;
        if (interactive) deps.speak(msg);
        return msg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('telemetry', exec, (s) => !s.startsWith('[LỖI'))
      : exec();
  }

  function updateLlmBadge(online: boolean, activeEngine?: 'Gemini' | 'Local') {
    deps.setIsOllamaOnline(online);
    const badge = document.getElementById('llm-badge');
    if (!badge) return;

    const routerHealthyCount = deps.getRouterHealthyCount();
    const hasGemini = deps.getGeminiApiKey().trim().length > 0 || routerHealthyCount > 0;
    const routerTag = deps.getLastRouterEndpointLabel() || `9Router(${routerHealthyCount || 1})`;
    const routerDisplay = /9router/i.test(routerTag) ? `[${routerTag}]` : `[9ROUTER: ${routerTag}]`;
    const routeMode = deps.getLlmRouteMode();
    if (activeEngine === 'Local' && online) {
      badge.textContent = '[Dự phòng: ' + deps.getOllamaModel() + ']';
      badge.style.color = '#fcd34d';
      badge.style.borderColor = 'rgba(245, 158, 11, 0.45)';
      badge.style.background = 'rgba(245, 158, 11, 0.12)';
    } else if (activeEngine === 'Gemini' && hasGemini) {
      badge.textContent = routerDisplay;
      badge.style.color = '#93c5fd';
      badge.style.borderColor = 'rgba(59, 130, 246, 0.45)';
      badge.style.background = 'rgba(59, 130, 246, 0.16)';
    } else if (hasGemini && online && routeMode === 'auto') {
      badge.textContent = `[AUTO: 9Router(${routerHealthyCount || 1}) → Ollama dự phòng]`;
      badge.style.color = '#a7f3d0';
      badge.style.borderColor = 'rgba(52, 211, 153, 0.45)';
      badge.style.background = 'rgba(52, 211, 153, 0.16)';
    } else if (hasGemini && routeMode !== 'local') {
      badge.textContent = routerDisplay;
      badge.style.color = '#93c5fd';
      badge.style.borderColor = 'rgba(59, 130, 246, 0.45)';
      badge.style.background = 'rgba(59, 130, 246, 0.16)';
    } else if (online) {
      badge.textContent = `[LOCAL: ${deps.getOllamaModel()}]`;
      badge.style.color = '#86efac';
      badge.style.borderColor = 'rgba(34, 197, 94, 0.4)';
      badge.style.background = 'rgba(34, 197, 94, 0.16)';
    } else {
      badge.textContent = '[LLM: OFFLINE]';
      badge.style.color = '#fca5a5';
      badge.style.borderColor = 'rgba(239, 68, 68, 0.4)';
      badge.style.background = 'rgba(239, 68, 68, 0.16)';
    }
  }

  async function refreshLlmStatus(): Promise<NetworkInfo | null> {
    try {
      const rStat = await invoke<RouterStatusPayload>('router_get_status').catch(() => null);
      if (rStat) {
        deps.setRouterHealthyCount(rStat.healthy_endpoints);
      }
      const net = await invoke<NetworkInfo>('check_network');
      let isOnline = net.ollama_ok;
      if (!isOnline) {
        try {
          const models = await invoke<string[]>('list_ollama_models');
          if (models && models.length > 0) {
            isOnline = true;
            net.ollama_ok = true;
            if (!models.includes(deps.getOllamaModel())) {
              const matched = models.find((m) => m.toLowerCase().includes('qwen')) || models[0];
              if (matched) {
                deps.setOllamaModelVal(matched);
                localStorage.setItem('mate_ollama_model', matched);
                const inputEl = document.getElementById(
                  'input-ollama-model'
                ) as HTMLInputElement | null;
                if (inputEl) inputEl.value = matched;
              }
            }
          }
        } catch {
          // ignore
        }
      }
      updateLlmBadge(isOnline);
      updateNetworkDashboard(net);
      return net;
    } catch {
      updateLlmBadge(false);
      return null;
    }
  }

  async function runWeatherCheck(city?: string, interactive = true): Promise<string> {
    if (!city && appState.weatherSourceMode === 'custom') {
      return await deps.syncLiveWeather3D('auto', interactive);
    }
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
      }
      try {
        const prevMode = appState.weatherMode;
        const w = await invoke<WeatherInfo>('check_weather', { city: city || null });
        deps.updateWeatherDashboard(w);
        const nextMode = resolveWeatherModeFromInfo(w);
        appState.weatherMode = nextMode;
        applyWeatherAccessory(nextMode);
        checkPostRainRainbowTransition();
        deps.updateStudioWeatherPreviewUi();
        syncWeatherUiAndTriggerEvent(nextMode, 'auto', interactive || nextMode !== prevMode);
        const summary = `Thời tiết ${w.location}: ${w.temp_c}°C (cảm giác ${w.feels_like_c}°C), ${w.description}, độ ẩm ${w.humidity_pct}%, gió ${w.wind_kmh} km/h (${nextMode})`;
        if (interactive) {
          pushDashboardAlert(summary);
          appState.setExpression('happy', 3.0);
          deps.speak(summary);
        }
        return summary;
      } catch (err) {
        const msg = `Lỗi thời tiết: ${String(err)}`;
        if (interactive) deps.speak(msg);
        return msg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('weather_3d', exec, (s) => !s.startsWith('Lỗi'))
      : exec();
  }

  async function runHardwareCheck(interactive = true): Promise<string> {
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
      }
      try {
        const hw = await deps.invokeCachedTelemetry<HardwareInfo>('hw', 'check_hardware', interactive);
        updateHardwareDashboard(hw);
        const summary = formatHardwareSummary(hw);
        const { cpuHigh, ramHigh } = isHardwareOverThreshold(hw);
        if (cpuHigh || ramHigh) {
          pushDashboardAlert(
            `CẢNH BÁO TÀI NGUYÊN: CPU ${hw.cpu_load_pct.toFixed(0)}% (>${deps.getCpuAlertPct()}%), RAM ${hw.ram_used_gb.toFixed(1)} GB (>${deps.getRamAlertGb()} GB)`
          );
          if (interactive) {
            appState.setState('ALERT');
            appState.setExpression('surprised', 3.5);
            spawnAlertEffect(appState.posX, appState.posY);
            deps.speak(`${summary} — Máy đang vượt ngưỡng cảnh báo! Bấm "Chi tiết" để mở Dashboard.`);
            offerDashboardDetail('hw');
          }
        } else if (interactive) {
          deps.speak(`${summary} — Bấm "Chi tiết" để mở Dashboard phần cứng.`);
          offerDashboardDetail('hw');
        }
        return summary;
      } catch (err) {
        const msg = `Lỗi phần cứng: ${String(err)}`;
        if (interactive) {
          pushDashboardAlert(msg);
          deps.speak(msg);
          offerDashboardDetail('alert');
        }
        return msg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('telemetry', exec, (s) => !s.startsWith('Lỗi'))
      : exec();
  }

  async function runNetworkCheck(interactive = true): Promise<string> {
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
      }
      try {
        const net = await deps.invokeCachedTelemetry<NetworkInfo>('net', 'check_network', interactive);
        updateLlmBadge(net.ollama_ok);
        updateNetworkDashboard(net);
        const summary = formatNetworkSummary(net);
        if (!net.internet_ok) {
          pushDashboardAlert('CẢNH BÁO: Mất kết nối Internet!');
          if (interactive) {
            appState.setState('ALERT');
            spawnAlertEffect(appState.posX, appState.posY);
          }
        }
        if (interactive) {
          deps.speak(
            `Đã kiểm tra mạng (${net.internet_ok ? `Ping ${net.latency_ms}ms` : 'Mất mạng'}). Bấm "Chi tiết" để xem bảng mạng.`
          );
          offerDashboardDetail('net');
        }
        return summary;
      } catch (err) {
        const msg = `Lỗi mạng: ${String(err)}`;
        if (interactive) deps.speak(msg);
        return msg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('telemetry', exec, (s) => !s.startsWith('Lỗi'))
      : exec();
  }

  async function runBitcoinCheck(interactive = true): Promise<string> {
    const exec = async () => {
      if (interactive) {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
      }
      try {
        const btc = await deps.invokeCachedTelemetry<BitcoinInfo>('btc', 'check_bitcoin', interactive);
        deps.setLastBtcPrice(btc.price_usd);
        updateBitcoinDashboard(btc);
        const summary = formatBitcoinSummary(btc);
        if (interactive) {
          const danceCb = deps.getDanceCb();
          if (btc.change_24h_pct >= 2.0 && danceCb) {
            danceCb();
          } else {
            spawnParticles(appState.posX, appState.posY - 100, 8, 0xfbbf24);
          }
          deps.speak(`${summary} — Bấm "Chi tiết" để xem biểu đồ Dashboard.`);
          offerDashboardDetail('btc');
        }
        return summary;
      } catch (err) {
        const msg = `Lỗi lấy giá BTC: ${String(err)}`;
        if (interactive) {
          pushDashboardAlert(msg);
          deps.speak(msg);
          offerDashboardDetail('alert');
        }
        return msg;
      } finally {
        if (interactive) deps.scheduleScanIdleReset();
      }
    };
    return interactive
      ? deps.runWithToolAnim('telemetry', exec, (s) => !s.startsWith('Lỗi'))
      : exec();
  }

  async function runGeminiVisionScreen(query?: string) {
    const apiKey = deps.getGeminiApiKey();
    if (!apiKey.trim()) {
      deps.speak('Bạn chưa nhập Gemini API Key trong Studio 3D để dùng tính năng Gemini Vision!');
      return;
    }
    await deps.runWithToolAnim(
      'vision',
      async () => {
        appState.setState('SCANNING');
        spawnScanEffect(appState.posX, appState.posY);
        deps.speak('Đang chụp màn hình và gửi cho Gemini Vision phân tích...');

        try {
          const base64Img = await invoke<string>('capture_and_encode_screenshot');
          const promptText =
            query && query.trim().length > 0
              ? `Bạn là trợ lý Duck AI Manager. Hãy nhìn vào ảnh chụp màn hình desktop của người dùng và trả lời câu hỏi: "${query}". Trả lời ngắn gọn, trực tiếp, xúc tích bằng tiếng Việt trong 2-3 câu.`
              : 'Bạn là trợ lý Duck AI Manager. Hãy nhìn vào ảnh chụp màn hình desktop hiện tại của người dùng và tóm tắt ngắn gọn: Người dùng đang mở ứng dụng/công việc gì? Có lỗi code, thông báo hay nội dung gì đáng chú ý không? Trả lời xúc tích trong 2-3 câu tiếng Việt.';

          const analysis = await invoke<string>('ask_gemini_vision', {
            apiKey,
            model: deps.getGeminiModel() || 'gemini-3.6-flash',
            prompt: promptText,
            imageBase64: base64Img,
          });

          appState.setState('WAVING');
          appState.setExpression('happy', 3.5);
          deps.speak(`[GEMINI VISION] ${analysis}`);
          deps.pushChatHistory('assistant', `[Gemini Vision] ${analysis}`);
          return true;
        } catch (err) {
          const msg = `Lỗi Gemini Vision: ${String(err)}`;
          appState.setState('ALERT');
          deps.speak(msg);
          return false;
        } finally {
          deps.scheduleScanIdleReset(600);
        }
      },
      (ok) => ok
    );
  }

  async function runFullDashboardScan(interactive = false) {
    if (interactive) {
      appState.setState('SCANNING');
      spawnScanEffect(appState.posX, appState.posY);
      deps.speak('[ĐANG QUÉT] Đang cập nhật toàn bộ Dashboard bên trái...');
    }
    await Promise.all([
      runCheckAppMetrics(false),
      runHardwareCheck(false),
      runNetworkCheck(false),
      runBitcoinCheck(false),
      deps.runMemoryCheck(false),
      deps.syncLiveWeather3D('auto', false),
      deps.refreshEnglishVocabHistoryUi(),
    ]);
    if (interactive) {
      showTelemetrySection('all');
      pushDashboardAlert('Đã quét lại toàn bộ thông số hệ thống.');
      deps.speak(
        'Đã cập nhật xong phần cứng, mạng, BTC, thời tiết, trí nhớ & English trên Dashboard!'
      );
    }
  }

  return {
    setAutoCheckEnabled,
    setCpuAlertPct,
    setRamAlertGb,
    isHardwareOverThreshold,
    triggerHardwareAlertUi,
    checkHardwareAlertNow,
    updateHardwareDashboard,
    runCheckAppMetrics,
    updateLlmBadge,
    refreshLlmStatus,
    runWeatherCheck,
    runHardwareCheck,
    runNetworkCheck,
    runBitcoinCheck,
    runGeminiVisionScreen,
    runFullDashboardScan,
  };
}
