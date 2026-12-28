/**
 * Lightweight lazy-loading bridge for core/weather3d.ts (47.5 KB).
 * Keeps 3D weather meshes/shaders out of the initial index-*.js startup chunk
 * until weather effects are actually active.
 */
import { appState } from './state';
import type { ResolvedWeatherSummary, WeatherParticlePayload } from './weather3d';

export type { ResolvedWeatherSummary, WeatherParticlePayload };

type Weather3dMod = typeof import('./weather3d');

let weatherMod: Weather3dMod | null = null;
let weatherLoadPromise: Promise<Weather3dMod> | null = null;

export function ensureWeather3dModule(): Promise<Weather3dMod> {
  if (weatherMod) return Promise.resolve(weatherMod);
  if (!weatherLoadPromise) {
    weatherLoadPromise = import('./weather3d').then((m) => {
      weatherMod = m;
      return m;
    });
  }
  return weatherLoadPromise;
}

export function describeTempTierVi(tempC: number): string {
  if (weatherMod) return weatherMod.describeTempTierVi(tempC);
  if (tempC < 10) return '< 10°C: Rét hại / Mưa Đá';
  if (tempC <= 16) return '10-16°C: Rét đậm / Mưa Tuyết';
  if (tempC <= 24) return '17-24°C: Mát mẻ / Mưa thường';
  if (tempC <= 32) return '25-32°C: Ấm áp / Mưa rào';
  return '>= 33°C: Nắng nóng gắt / Sóng nhiệt';
}

export function triggerWeatherRainbow3D(durationSec = 20) {
  appState.weatherRainbowTimer = Math.max(appState.weatherRainbowTimer, durationSec);
  if (weatherMod) {
    weatherMod.triggerWeatherRainbow3D(durationSec);
  }
}

export function getSnowBuryDurationMin(): number {
  if (weatherMod) return weatherMod.getSnowBuryDurationMin();
  try {
    const raw = Number(localStorage.getItem('mate_snow_bury_duration_min'));
    if (Number.isFinite(raw) && raw >= 1) {
      return Math.max(1, Math.min(360, Math.round(raw)));
    }
  } catch {
    // ignore storage errors
  }
  return 120;
}

export function setSnowBuryDurationMin(minutes: number) {
  const clamped = Math.max(1, Math.min(360, Math.round(minutes)));
  try {
    localStorage.setItem('mate_snow_bury_duration_min', String(clamped));
  } catch {
    // ignore storage errors
  }
  if (weatherMod) {
    weatherMod.setSnowBuryDurationMin(clamped);
    return;
  }
  void ensureWeather3dModule().then((m) => {
    m.setSnowBuryDurationMin(clamped);
  });
}

export function setSnowPileupProgressPct(percent: number | null) {
  if (weatherMod) {
    weatherMod.setSnowPileupProgressPct(percent);
    return;
  }
  void ensureWeather3dModule().then((m) => {
    m.setSnowPileupProgressPct(percent);
  });
}

export function getSnowmanMeltSchedule(): { startHour: number; endHour: number } {
  if (weatherMod) return weatherMod.getSnowmanMeltSchedule();
  let startHour = 8;
  let endHour = 24;
  try {
    const rawStart = Number(localStorage.getItem('mate_snowman_melt_start_hour'));
    if (Number.isFinite(rawStart)) {
      startHour = Math.max(0, Math.min(23, Math.round(rawStart)));
    }
    const rawEnd = Number(localStorage.getItem('mate_snowman_melt_end_hour'));
    if (Number.isFinite(rawEnd)) {
      endHour = Math.max(startHour + 1, Math.min(24, Math.round(rawEnd)));
    }
  } catch {
    // ignore storage errors
  }
  return { startHour, endHour };
}

export function setSnowmanMeltSchedule(
  startHour: number,
  endHour: number
): { startHour: number; endHour: number } {
  const safeStart = Math.max(0, Math.min(23, Math.round(startHour)));
  const safeEnd = Math.max(safeStart + 1, Math.min(24, Math.round(endHour)));
  try {
    localStorage.setItem('mate_snowman_melt_start_hour', String(safeStart));
    localStorage.setItem('mate_snowman_melt_end_hour', String(safeEnd));
  } catch {
    // ignore storage errors
  }
  if (weatherMod) {
    return weatherMod.setSnowmanMeltSchedule(safeStart, safeEnd);
  }
  void ensureWeather3dModule().then((m) => {
    m.setSnowmanMeltSchedule(safeStart, safeEnd);
  });
  return { startHour: safeStart, endHour: safeEnd };
}

export function getResolvedWeatherSummary(): ResolvedWeatherSummary {
  if (weatherMod) return weatherMod.getResolvedWeatherSummary();
  const tempC =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomTempC : appState.weatherTempC;
  const humidity =
    appState.weatherSourceMode === 'custom'
      ? appState.weatherCustomHumidityPct
      : appState.weatherHumidity;
  const windKmh =
    appState.weatherSourceMode === 'custom'
      ? appState.weatherCustomWindKmh
      : appState.weatherWindKmh;
  return {
    season: 'summer',
    timeOfDay: 'day',
    sky: 'clear',
    precip: 'none',
    tempC,
    humidity,
    windKmh,
    isHumidMist: false,
    isMonsoonWind: windKmh >= 20,
    isBlazingHot: tempC >= 33,
    isFreezing: tempC < 10,
    isCold: tempC <= 16,
    hasRainbow: appState.weatherRainbowTimer > 0,
    seasonLabelVi: 'Mùa Hạ',
    timeLabelVi: 'Ban ngày',
    skyLabelVi: 'Nắng đẹp',
    precipLabelVi: 'Không mưa',
    tempTierVi: describeTempTierVi(tempC),
  };
}

export function updateWeather3D(
  ...args: Parameters<Weather3dMod['updateWeather3D']>
) {
  if (weatherMod) {
    weatherMod.updateWeather3D(...args);
    return;
  }
  void ensureWeather3dModule();
}

export function disposeWeather3D() {
  if (weatherMod) {
    weatherMod.disposeWeather3D();
  }
}

export function getWeatherSkyHitboxRect(): { x: number; y: number; w: number; h: number } | null {
  return weatherMod ? weatherMod.getWeatherSkyHitboxRect() : null;
}

export function getWeatherSkyHitboxSig(): string {
  return weatherMod ? weatherMod.getWeatherSkyHitboxSig() : '';
}

export function hitTestWeatherSkyProp(
  clientX: number,
  clientY: number,
  isTouchLike = false
): { x: number; y: number } | null {
  return weatherMod ? weatherMod.hitTestWeatherSkyProp(clientX, clientY, isTouchLike) : null;
}

export function setWeatherSkyHovered(hovered: boolean): void {
  if (weatherMod) {
    weatherMod.setWeatherSkyHovered(hovered);
  }
}

export function triggerWeatherSkyClickPulse(): void {
  if (weatherMod) {
    weatherMod.triggerWeatherSkyClickPulse();
  }
}

export function getWeatherMascotHitboxRect(): { x: number; y: number; w: number; h: number } | null {
  return weatherMod ? weatherMod.getWeatherMascotHitboxRect() : null;
}

export function getWeatherMascotHitboxSig(): string {
  return weatherMod ? weatherMod.getWeatherMascotHitboxSig() : '';
}

export function hitTestWeatherMascotProp(
  clientX: number,
  clientY: number,
  isTouchLike = false
): { x: number; y: number } | null {
  return weatherMod ? weatherMod.hitTestWeatherMascotProp(clientX, clientY, isTouchLike) : null;
}

export function setWeatherMascotHovered(hovered: boolean): void {
  if (weatherMod) {
    weatherMod.setWeatherMascotHovered(hovered);
  }
}

export function triggerWeatherMascotClickPulse(): void {
  if (weatherMod) {
    weatherMod.triggerWeatherMascotClickPulse();
  }
}
