/**
 * Lightweight lazy-loading bridge for backend/telemetryRunner.ts (29.8 KB).
 * Keeps dashboard telemetry runners & weather/hardware formatters out of
 * the initial index-*.js startup bundle.
 */
import type { WeatherEffectMode } from '../core/types';

type TelemetryMod = typeof import('./telemetryRunner');
type TelemetryRunner = ReturnType<TelemetryMod['createTelemetryRunner']>;
type TelemetryDeps = Parameters<TelemetryMod['createTelemetryRunner']>[0];

let modCache: TelemetryMod | null = null;
let modPromise: Promise<TelemetryMod> | null = null;
let runnerCache: TelemetryRunner | null = null;
let savedDeps: TelemetryDeps | null = null;

export function ensureTelemetryRunnerModule(): Promise<TelemetryMod> {
  if (modCache) return Promise.resolve(modCache);
  if (!modPromise) {
    modPromise = import('./telemetryRunner').then((m) => {
      modCache = m;
      if (savedDeps && !runnerCache) {
        runnerCache = m.createTelemetryRunner(savedDeps);
      }
      return m;
    });
  }
  return modPromise;
}

async function getRunner(): Promise<TelemetryRunner> {
  if (runnerCache) return runnerCache;
  const m = await ensureTelemetryRunnerModule();
  if (!runnerCache && savedDeps) {
    runnerCache = m.createTelemetryRunner(savedDeps);
  }
  return runnerCache!;
}

export function mapCustomWeatherToEffectMode(
  sky: Parameters<TelemetryMod['mapCustomWeatherToEffectMode']>[0],
  tempC: number,
  time: Parameters<TelemetryMod['mapCustomWeatherToEffectMode']>[2]
): WeatherEffectMode {
  if (modCache) return modCache.mapCustomWeatherToEffectMode(sky, tempC, time);
  if (sky === 'rain' || sky === 'storm') return 'rain';
  if (tempC >= 33) return 'hot';
  if (tempC <= 16) return 'cold';
  if (time === 'night') return 'night';
  return 'clear';
}

export function formatBitcoinSummary(
  ...args: Parameters<TelemetryMod['formatBitcoinSummary']>
): string {
  return modCache ? modCache.formatBitcoinSummary(...args) : '';
}

export function resolveWeatherModeFromInfo(
  ...args: Parameters<TelemetryMod['resolveWeatherModeFromInfo']>
): WeatherEffectMode {
  return modCache ? modCache.resolveWeatherModeFromInfo(...args) : 'clear';
}

export function pushDashboardAlert(text: string) {
  if (modCache) {
    modCache.pushDashboardAlert(text);
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.pushDashboardAlert(text));
}

export function updateAppMetricsDashboard(
  ...args: Parameters<TelemetryMod['updateAppMetricsDashboard']>
) {
  if (modCache) {
    modCache.updateAppMetricsDashboard(...args);
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.updateAppMetricsDashboard(...args));
}

export function updateBitcoinDashboard(
  ...args: Parameters<TelemetryMod['updateBitcoinDashboard']>
) {
  if (modCache) {
    modCache.updateBitcoinDashboard(...args);
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.updateBitcoinDashboard(...args));
}

export function checkPostRainRainbowTransition() {
  if (modCache) {
    modCache.checkPostRainRainbowTransition();
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.checkPostRainRainbowTransition());
}

export function applyWeatherAccessory(mode: WeatherEffectMode) {
  if (modCache) {
    modCache.applyWeatherAccessory(mode);
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.applyWeatherAccessory(mode));
}

export function syncWeatherUiAndTriggerEvent(
  ...args: Parameters<TelemetryMod['syncWeatherUiAndTriggerEvent']>
) {
  if (modCache) {
    modCache.syncWeatherUiAndTriggerEvent(...args);
    return;
  }
  void ensureTelemetryRunnerModule().then((m) => m.syncWeatherUiAndTriggerEvent(...args));
}

export function createTelemetryRunner(deps: TelemetryDeps) {
  savedDeps = deps;
  if (modCache && !runnerCache) {
    runnerCache = modCache.createTelemetryRunner(deps);
  }
  return {
    setAutoCheckEnabled: (...args: Parameters<TelemetryRunner['setAutoCheckEnabled']>) => {
      if (runnerCache) runnerCache.setAutoCheckEnabled(...args);
      else void getRunner().then((r) => r.setAutoCheckEnabled(...args));
    },
    setCpuAlertPct: (...args: Parameters<TelemetryRunner['setCpuAlertPct']>) => {
      if (runnerCache) runnerCache.setCpuAlertPct(...args);
      else void getRunner().then((r) => r.setCpuAlertPct(...args));
    },
    setRamAlertGb: (...args: Parameters<TelemetryRunner['setRamAlertGb']>) => {
      if (runnerCache) runnerCache.setRamAlertGb(...args);
      else void getRunner().then((r) => r.setRamAlertGb(...args));
    },
    isHardwareOverThreshold: (...args: Parameters<TelemetryRunner['isHardwareOverThreshold']>) =>
      runnerCache ? runnerCache.isHardwareOverThreshold(...args) : { cpuHigh: false, ramHigh: false },
    checkHardwareAlertNow: (...args: Parameters<TelemetryRunner['checkHardwareAlertNow']>) =>
      runnerCache ? runnerCache.checkHardwareAlertNow(...args) : null,
    updateHardwareDashboard: (...args: Parameters<TelemetryRunner['updateHardwareDashboard']>) => {
      if (runnerCache) runnerCache.updateHardwareDashboard(...args);
      else void getRunner().then((r) => r.updateHardwareDashboard(...args));
    },
    updateLlmBadge: (...args: Parameters<TelemetryRunner['updateLlmBadge']>) => {
      if (runnerCache) runnerCache.updateLlmBadge(...args);
      else void getRunner().then((r) => r.updateLlmBadge(...args));
    },
    runCheckAppMetrics: async (...args: Parameters<TelemetryRunner['runCheckAppMetrics']>) => {
      const r = await getRunner();
      return r.runCheckAppMetrics(...args);
    },
    refreshLlmStatus: async (...args: Parameters<TelemetryRunner['refreshLlmStatus']>) => {
      const r = await getRunner();
      return r.refreshLlmStatus(...args);
    },
    runWeatherCheck: async (...args: Parameters<TelemetryRunner['runWeatherCheck']>) => {
      const r = await getRunner();
      return r.runWeatherCheck(...args);
    },
    runHardwareCheck: async (...args: Parameters<TelemetryRunner['runHardwareCheck']>) => {
      const r = await getRunner();
      return r.runHardwareCheck(...args);
    },
    runNetworkCheck: async (...args: Parameters<TelemetryRunner['runNetworkCheck']>) => {
      const r = await getRunner();
      return r.runNetworkCheck(...args);
    },
    runBitcoinCheck: async (...args: Parameters<TelemetryRunner['runBitcoinCheck']>) => {
      const r = await getRunner();
      return r.runBitcoinCheck(...args);
    },
    runGeminiVisionScreen: async (...args: Parameters<TelemetryRunner['runGeminiVisionScreen']>) => {
      const r = await getRunner();
      return r.runGeminiVisionScreen(...args);
    },
    runFullDashboardScan: async (...args: Parameters<TelemetryRunner['runFullDashboardScan']>) => {
      const r = await getRunner();
      return r.runFullDashboardScan(...args);
    },
  };
}
