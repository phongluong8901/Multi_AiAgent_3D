import * as THREE from 'three';
import {
  SnowSpirit,
  computeSnowmanMeltProgress,
  getSnowmanMeltSchedule,
  setSnowmanMeltSchedule,
} from './snowSpirit';

export { computeSnowmanMeltProgress, getSnowmanMeltSchedule, setSnowmanMeltSchedule };
import { camera, getRenderViewport, scene } from './scene';
import { appState } from './state';
import { sampleScreenWeatherWind } from '../physics/accessoryPhysicsEngine';
import {
  WeatherPrecipitationKind,
  WeatherSeason,
  WeatherSeasonSetting,
  WeatherSkyCondition,
  WeatherTimeOfDay,
  WeatherTimeSetting,
} from './types';

export interface WeatherParticlePayload {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  colorHex: number;
  opacity: number;
  scale: number;
  maxLife: number;
}

export type WeatherParticleEmitter = (payload: WeatherParticlePayload) => void;
export type WeatherRippleEmitter = (x: number, y: number, colorHex: number, scale?: number) => void;

export interface ResolvedWeatherSummary {
  season: WeatherSeason;
  timeOfDay: WeatherTimeOfDay;
  sky: WeatherSkyCondition;
  precip: WeatherPrecipitationKind;
  tempC: number;
  humidity: number;
  windKmh: number;
  isHumidMist: boolean;
  isMonsoonWind: boolean;
  isBlazingHot: boolean;
  isFreezing: boolean;
  isCold: boolean;
  hasRainbow: boolean;
  seasonLabelVi: string;
  timeLabelVi: string;
  skyLabelVi: string;
  precipLabelVi: string;
  tempTierVi: string;
}

export const SEASON_LABELS_VI: Record<WeatherSeason, string> = {
  spring: 'Mùa Xuân (Hoa Đào/Mai)',
  summer: 'Mùa Hạ (Nắng Vàng & Phượng)',
  autumn: 'Mùa Thu (Lá Rơi & Đèn Lồng)',
  winter: 'Mùa Đông (Băng Tuyết)',
};

export const TIME_LABELS_VI: Record<WeatherTimeOfDay, string> = {
  dawn: 'Bình minh',
  day: 'Ban ngày',
  sunset: 'Hoàng hôn',
  night: 'Ban đêm',
};

export const SKY_LABELS_VI: Record<WeatherSkyCondition, string> = {
  clear: 'Quang đãng',
  cloudy: 'Nhiều mây',
  rain: 'Mưa',
  storm: 'Giông Sét',
  wind: 'Gió Mùa',
  humid_mist: 'Nồm Ẩm',
};

export const PRECIP_LABELS_VI: Record<WeatherPrecipitationKind, string> = {
  none: 'Không mưa',
  rain: 'Mưa rào nhiệt đới',
  drizzle: 'Mưa thường / Mưa phùn',
  snow: 'Mưa tuyết / Tuyết rơi',
  hail: 'Mưa đá lạnh giá',
};

export function resolveVietnamSeason(
  override: WeatherSeasonSetting = appState.weatherSeasonOverride,
  date: Date = new Date()
): WeatherSeason {
  if (override !== 'auto') return override;
  const m = date.getMonth() + 1;
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

export function resolveTimeOfDay(
  override: WeatherTimeSetting = appState.weatherTimeOverride,
  weatherMode = appState.weatherMode,
  date: Date = new Date()
): WeatherTimeOfDay {
  if (override !== 'auto') return override;
  if (weatherMode === 'night') return 'night';
  const h = date.getHours();
  if (h >= 5 && h <= 8) return 'dawn';
  if (h >= 9 && h <= 16) return 'day';
  if (h >= 17 && h <= 18) return 'sunset';
  return 'night';
}

export function resolveSkyCondition(): WeatherSkyCondition {
  if (appState.weatherSourceMode === 'custom') {
    return appState.weatherCustomSky || 'clear';
  }
  const mode = appState.weatherMode || 'clear';
  const desc = (appState.weatherDesc || '').toLowerCase();
  const tempC = appState.weatherTempC;
  const humidity = appState.weatherHumidity;
  const windKmh = appState.weatherWindKmh;

  const hasStormWords = /dông|giông|sấm|sét|bão|thunder|storm|squall/i.test(desc);
  if (hasStormWords || (mode === 'rain' && tempC >= 33)) return 'storm';
  if (mode === 'rain' || /mưa|mua\b|rain|drizzle|shower/i.test(desc)) return 'rain';
  if (mode === 'wind' || windKmh >= 24 || /gió mạnh|gió lớn|gale|windy/i.test(desc)) return 'wind';
  if ((humidity >= 88 && tempC >= 18 && tempC <= 26) || /nồm|sương mù|fog|mist/i.test(desc)) {
    return 'humid_mist';
  }
  if (/nhiều mây|u ám|âm u|overcast|cloudy/i.test(desc)) return 'cloudy';
  return 'clear';
}

export function resolvePrecipitationKind(
  sky: WeatherSkyCondition,
  tempC: number
): WeatherPrecipitationKind {
  if (sky === 'rain' || sky === 'storm') {
    if (tempC < 10) return 'hail';
    if (tempC <= 16) return 'snow';
    if (tempC <= 24) return 'drizzle';
    return 'rain';
  }
  if (appState.weatherSourceMode !== 'custom' && appState.weatherMode === 'cold') {
    return tempC < 10 ? 'hail' : 'snow';
  }
  if (appState.weatherSourceMode === 'custom' && appState.weatherCustomMode === 'cold' && tempC <= 16) {
    return tempC < 10 ? 'hail' : 'snow';
  }
  return 'none';
}

export function describeTempTierVi(tempC: number): string {
  if (tempC < 10) return '< 10°C: Rét hại / Mưa Đá';
  if (tempC <= 16) return '10-16°C: Rét đậm / Mưa Tuyết';
  if (tempC <= 24) return '17-24°C: Mát mẻ / Mưa thường';
  if (tempC <= 32) return '25-32°C: Ấm áp / Mưa rào';
  return '>= 33°C: Nắng nóng gắt / Sóng nhiệt';
}

export function getResolvedWeatherSummary(): ResolvedWeatherSummary {
  const season = resolveVietnamSeason();
  const timeOfDay = resolveTimeOfDay();
  const sky = resolveSkyCondition();
  const tempC = appState.weatherSourceMode === 'custom' ? appState.weatherCustomTempC : appState.weatherTempC;
  const humidity =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomHumidityPct : appState.weatherHumidity;
  const windKmh =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomWindKmh : appState.weatherWindKmh;
  const precip = resolvePrecipitationKind(sky, tempC);
  const isHumidMist = sky === 'humid_mist' || (humidity >= 88 && tempC >= 18 && tempC <= 26);
  const isMonsoonWind = sky === 'wind' || sky === 'storm' || windKmh >= 20;
  const isBlazingHot =
    tempC >= 33 || (appState.weatherSourceMode !== 'custom' && appState.weatherMode === 'hot');
  const isFreezing = tempC < 10;
  const isCold =
    tempC <= 16 || (appState.weatherSourceMode !== 'custom' && appState.weatherMode === 'cold');
  const hasRainbow = appState.weatherRainbowTimer > 0 && timeOfDay !== 'night';

  return {
    season,
    timeOfDay,
    sky,
    precip,
    tempC,
    humidity,
    windKmh,
    isHumidMist,
    isMonsoonWind,
    isBlazingHot,
    isFreezing,
    isCold,
    hasRainbow,
    seasonLabelVi: SEASON_LABELS_VI[season],
    timeLabelVi: TIME_LABELS_VI[timeOfDay],
    skyLabelVi: SKY_LABELS_VI[sky],
    precipLabelVi: PRECIP_LABELS_VI[precip],
    tempTierVi: describeTempTierVi(tempC),
  };
}

export function triggerWeatherRainbow3D(durationSec = 20) {
  appState.weatherRainbowTimer = Math.max(appState.weatherRainbowTimer, durationSec);
}

interface SnowPileupRefs {
  root: THREE.Group;
  baseRing: THREE.Group;
  midBanks: THREE.Group;
  topBuryDome: THREE.Group;
}

interface WeatherSceneRefs {
  skyAnchor: THREE.Group;
  groundCarpet: THREE.Group;
  mascotAnchor: THREE.Group;
  rainbowGroup: THREE.Group;
  rainbowMats: THREE.MeshBasicMaterial[];
  snowPileup: SnowPileupRefs;
  cloud: THREE.Object3D | null;
  sunRays: THREE.Object3D | null;
  lightning: THREE.Object3D | null;
  snowman: THREE.Object3D | null;
  vortex: THREE.Object3D | null;
  stars: THREE.Object3D | null;
  precipDrops: THREE.Object3D | null;
  butterflies: THREE.Object3D | null;
  fireflies: THREE.Object3D | null;
  lanterns: THREE.Object3D | null;
  heatHaze: THREE.Object3D | null;
  humidClouds: THREE.Object3D | null;
}

const SNOW_BURY_DURATION_STORAGE_KEY = 'mate_snow_bury_duration_min';
const DEFAULT_SNOW_BURY_DURATION_MIN = 120; // 2 giờ mặc định

function loadInitialSnowBuryDurationMin(): number {
  try {
    const raw = Number(localStorage.getItem(SNOW_BURY_DURATION_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 1) {
      return Math.max(1, Math.min(360, Math.round(raw)));
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SNOW_BURY_DURATION_MIN;
}

let weatherPropGroup: THREE.Group | null = null;
let weatherRefs: WeatherSceneRefs | null = null;
let builtWeatherSignature = '';
let weatherFollowX = 0;
let weatherFollowY = 0;
let weatherVelX = 0;
let weatherVelY = 0;
let weatherFollowInit = false;
let skyClickableObjects: THREE.Object3D[] = [];
let skyLocalBounds: { minX: number; maxX: number; minY: number; maxY: number } = {
  minX: -28,
  maxX: 28,
  minY: -18,
  maxY: 22,
};
let weatherSkyHitRect: {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
} | null = null;
let weatherSkyHovered = false;
let weatherSkyHoverScale = 1.0;
let weatherSkyPulseTimer = 0;
let mascotClickableObjects: THREE.Object3D[] = [];
let mascotLocalBounds: { minX: number; maxX: number; minY: number; maxY: number } = {
  minX: -22,
  maxX: 22,
  minY: -4,
  maxY: 46,
};
let weatherMascotHitRect: {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
} | null = null;
let weatherMascotHovered = false;
let weatherMascotHoverScale = 1.0;
let weatherMascotPulseTimer = 0;
let weatherMascotAlarmRinging = false;
if (typeof window !== 'undefined') {
  window.addEventListener('calendar-alarm-state-changed', (ev) => {
    const detail = (ev as CustomEvent<{ ringingCount?: number }>).detail;
    weatherMascotAlarmRinging = Boolean(detail && (detail.ringingCount || 0) > 0);
  });
}
const skyRaycaster = new THREE.Raycaster();
const skyMouseNdc = new THREE.Vector2();
let mascotFollowX = 0;
let mascotFollowY = 0;
let mascotVelX = 0;
let mascotVelY = 0;
let mascotFollowInit = false;
let breathMistCooldown = 0;
let snowBuryDurationMin = loadInitialSnowBuryDurationMin();
let snowAccumSec = 0;
let lastSnowWallMs = 0;
let snowBrushPuffCooldown = 0;
let snowManualPreviewHold = false;
let snowPreviewGraceUntilMs = 0;
let lastSnowUiEmitMs = 0;
let lastSnowUiEmitKey = '';

function emitSnowProgressEvent(force = false, isSnowingNow = true) {
  if (typeof window === 'undefined') return;
  const totalSec = Math.max(60, snowBuryDurationMin * 60);
  const pct = Math.round(THREE.MathUtils.clamp((snowAccumSec / totalSec) * 100, 0, 100));
  const elapsedMin = Math.round((snowAccumSec / 60) * 10) / 10;
  const key = `${pct}|${elapsedMin}|${snowBuryDurationMin}|${isSnowingNow ? 1 : 0}`;
  const now = performance.now();
  if (!force && (key === lastSnowUiEmitKey || now - lastSnowUiEmitMs < 400)) return;
  lastSnowUiEmitMs = now;
  lastSnowUiEmitKey = key;
  window.dispatchEvent(
    new CustomEvent('weather-snow-pileup-progress', {
      detail: {
        percent: pct,
        elapsedMin,
        durationMin: snowBuryDurationMin,
        isSnowing: isSnowingNow,
      },
    })
  );
}

export function getSnowBuryDurationMin(): number {
  return snowBuryDurationMin;
}

export function setSnowBuryDurationMin(minutes: number) {
  const prevTotalSec = Math.max(60, snowBuryDurationMin * 60);
  const prevRatio = THREE.MathUtils.clamp(snowAccumSec / prevTotalSec, 0, 1);
  const clamped = Math.max(1, Math.min(360, Math.round(minutes)));
  snowBuryDurationMin = clamped;
  snowAccumSec = prevRatio * clamped * 60;
  try {
    localStorage.setItem(SNOW_BURY_DURATION_STORAGE_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
  emitSnowProgressEvent(true);
}

export function setSnowPileupProgressPct(percent: number | null) {
  if (percent === null || percent <= 0) {
    snowManualPreviewHold = false;
    snowAccumSec = 0;
    emitSnowProgressEvent(true);
    return;
  }
  const clampedPct = Math.max(0, Math.min(100, percent));
  const totalSec = Math.max(60, snowBuryDurationMin * 60);
  snowAccumSec = (clampedPct / 100) * totalSec;
  snowManualPreviewHold = true;
  snowPreviewGraceUntilMs = performance.now() + 1500;
  emitSnowProgressEvent(true);
}

export function getSnowPileupSnapshot(): {
  percent: number;
  elapsedMin: number;
  durationMin: number;
} {
  const totalSec = Math.max(60, snowBuryDurationMin * 60);
  return {
    percent: Math.round(THREE.MathUtils.clamp((snowAccumSec / totalSec) * 100, 0, 100)),
    elapsedMin: Math.round((snowAccumSec / 60) * 10) / 10,
    durationMin: snowBuryDurationMin,
  };
}

export function disposeWeather3D() {
  weatherFollowInit = false;
  mascotFollowInit = false;
  skyClickableObjects = [];
  weatherSkyHitRect = null;
  weatherSkyHovered = false;
  weatherSkyHoverScale = 1.0;
  weatherSkyPulseTimer = 0;
  mascotClickableObjects = [];
  weatherMascotHitRect = null;
  weatherMascotHovered = false;
  weatherMascotHoverScale = 1.0;
  weatherMascotPulseTimer = 0;
  if (!weatherPropGroup) return;
  scene.remove(weatherPropGroup);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  weatherPropGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => materials.add(m));
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  disposeWindStreamField3D();
  weatherPropGroup = null;
  weatherRefs = null;
  builtWeatherSignature = '';
}

function buildCloudCluster(colorHex: number, scale = 1.0, opacity = 0.94): THREE.Group {
  const cloud = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.78,
    metalness: 0.05,
    transparent: true,
    opacity,
  });
  const puffs: Array<[number, number, number, number]> = [
    [-16, 0, 0, 12],
    [-4, 7, 2, 15],
    [10, 5, 0, 13.5],
    [22, -1, 1, 11],
    [2, -3, -2, 12],
  ];
  for (const [px, py, pz, r] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(px, py, pz);
    cloud.add(m);
  }
  cloud.scale.setScalar(scale);
  return cloud;
}

function buildSunByTime3D(
  s: number,
  timeOfDay: WeatherTimeOfDay,
  intenseHot: boolean
): THREE.Group {
  const sunGroup = new THREE.Group();
  sunGroup.name = 'sunGroup';
  const isDawn = timeOfDay === 'dawn';
  const isSunset = timeOfDay === 'sunset';

  const coreColor = isDawn ? 0xfda4af : isSunset ? 0xf97316 : intenseHot ? 0xfbbf24 : 0xfde047;
  const emissiveColor = isDawn ? 0xfb923c : isSunset ? 0xef4444 : 0xf59e0b;
  const rayColor = isDawn ? 0xfdba74 : isSunset ? 0xfb7185 : 0xfacc15;
  const ringColor = isDawn ? 0xfecdd3 : isSunset ? 0xfdba74 : 0xfef08a;

  const scaleFactor = intenseHot ? 1.2 : isDawn || isSunset ? 0.96 : 1.0;
  const coreRadius = 12.5 * scaleFactor * s;

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(coreRadius, 18, 16),
    new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: emissiveColor,
      emissiveIntensity: intenseHot ? 0.95 : 0.65,
      roughness: 0.28,
    })
  );
  sunGroup.add(core);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(coreRadius + 2.5 * s, coreRadius + (intenseHot ? 8 : 5.5) * s, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: intenseHot ? 0.62 : 0.42,
    })
  );
  sunGroup.add(glowRing);

  const rays = new THREE.Group();
  rays.name = 'sunRays';
  const rayCount = intenseHot ? 10 : 8;
  const rayGeo = new THREE.ConeGeometry(2.1 * s, (intenseHot ? 9.2 : 6.8) * s, 6);
  const rayMat = new THREE.MeshBasicMaterial({ color: rayColor });
  const rayDist = coreRadius + 7.8 * s;
  for (let i = 0; i < rayCount; i++) {
    const ang = (i / rayCount) * Math.PI * 2;
    const r = new THREE.Mesh(rayGeo, rayMat);
    r.position.set(Math.cos(ang) * rayDist, Math.sin(ang) * rayDist, 0);
    r.rotation.z = ang - Math.PI / 2;
    rays.add(r);
  }
  sunGroup.add(rays);
  return sunGroup;
}

function buildMoon3D(s: number, withStars: boolean): THREE.Group {
  const moonWrap = new THREE.Group();
  moonWrap.name = 'moonGroup';

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(12.2 * s, 18, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.42,
    })
  );
  moonWrap.add(moon);

  const crescentShadow = new THREE.Mesh(
    new THREE.SphereGeometry(10.3 * s, 16, 14),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.74,
    })
  );
  crescentShadow.position.set(5.2 * s, 3.2 * s, 5.5 * s);
  moonWrap.add(crescentShadow);

  const moonHalo = new THREE.Mesh(
    new THREE.RingGeometry(14.8 * s, 18.8 * s, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
    })
  );
  moonWrap.add(moonHalo);

  if (withStars) {
    const stars = new THREE.Group();
    stars.name = 'nightStars';
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const starPts: Array<[number, number, number]> = [
      [-26, 14, -2],
      [-14, 24, -2],
      [22, 18, -2],
      [28, -4, -2],
      [6, 28, -3],
    ];
    for (const [sx, sy, sz] of starPts) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(2.8 * s, 0), starMat);
      st.position.set(sx * s, sy * s, sz);
      stars.add(st);
    }
    moonWrap.add(stars);
  }
  return moonWrap;
}

function buildUnderCloudPrecip3D(
  s: number,
  precip: WeatherPrecipitationKind,
  slantX: number
): THREE.Group {
  const drops = new THREE.Group();
  drops.name = 'precipDrops';
  drops.userData.kind = precip;

  if (precip === 'hail') {
    const hailGeo = new THREE.OctahedronGeometry(2.8 * s, 0);
    const hailMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    for (let i = 0; i < 5; i++) {
      const h = new THREE.Mesh(hailGeo, hailMat);
      const ox = (i - 2) * 10 * s;
      h.position.set(ox, -14 * s - (i % 2) * 6 * s, 2);
      h.userData.phase = i * 0.9;
      h.userData.baseX = ox;
      drops.add(h);
    }
    return drops;
  }

  if (precip === 'snow') {
    const snowGeo = new THREE.CylinderGeometry(2.6 * s, 2.6 * s, 0.9 * s, 6);
    const snowMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 5; i++) {
      const fl = new THREE.Mesh(snowGeo, snowMat);
      fl.rotation.x = Math.PI / 2;
      const ox = (i - 2) * 10.5 * s;
      fl.position.set(ox, -14 * s - (i % 2) * 6 * s, 2);
      fl.userData.phase = i * 1.1;
      fl.userData.baseX = ox;
      drops.add(fl);
    }
    return drops;
  }

  const isHeavy = precip === 'rain';
  const mat = new THREE.MeshBasicMaterial({
    color: isHeavy ? 0x38bdf8 : 0x7dd3fc,
    transparent: true,
    opacity: 0.86,
  });
  const count = isHeavy ? 5 : 3;
  const geo = new THREE.CylinderGeometry(0.85 * s, 1.2 * s, (isHeavy ? 8 : 6) * s, 5);
  for (let i = 0; i < count; i++) {
    const d = new THREE.Mesh(geo, mat);
    const ox = (i - (count - 1) / 2) * 10 * s;
    d.position.set(ox, -15 * s - (i % 2) * 6 * s, 2);
    d.rotation.z = -0.15 - slantX * 0.12;
    d.userData.phase = i * 1.15;
    d.userData.baseX = ox;
    drops.add(d);
  }
  return drops;
}

function buildSeasonalMascot3D(summary: ResolvedWeatherSummary, s: number): THREE.Group {
  const anchor = new THREE.Group();
  anchor.name = 'mascotAnchor';
  const { season, isCold, precip } = summary;
  const isWinterPad = season === 'winter' || isCold || precip === 'snow' || precip === 'hail';

  // Soft 3D circular shadow ring right under the mascot
  const shadowRing = new THREE.Mesh(
    new THREE.CircleGeometry(14 * s, 20),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    })
  );
  shadowRing.rotation.x = -Math.PI / 2 + 0.52;
  shadowRing.position.y = 1 * s;
  anchor.add(shadowRing);

  if (isWinterPad) {
    anchor.add(new SnowSpirit(s * 0.82));
    return anchor;
  }

  const mascot = new THREE.Group();
  mascot.name = 'snowman';
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  if (season === 'spring') {
    // 3D Cute Golden Blossom Chick
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.55 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.75 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(12.5 * s, 16, 14), bodyMat);
    body.position.y = 12.5 * s;
    const head = new THREE.Mesh(new THREE.SphereGeometry(9.2 * s, 16, 14), bodyMat);
    head.position.y = 26 * s;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(2.6 * s, 5.5 * s, 8), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 25.5 * s, 9.5 * s);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(1.3 * s, 8, 8), darkMat);
    eyeL.position.set(-3.4 * s, 28 * s, 8.2 * s);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(1.3 * s, 8, 8), darkMat);
    eyeR.position.set(3.4 * s, 28 * s, 8.2 * s);
    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(1.7 * s, 8, 8), blushMat);
    cheekL.position.set(-5.8 * s, 25.2 * s, 7.2 * s);
    const cheekR = new THREE.Mesh(new THREE.SphereGeometry(1.7 * s, 8, 8), blushMat);
    cheekR.position.set(5.8 * s, 25.2 * s, 7.2 * s);
    const flowerHat = buildBlossomCluster3D(0xf472b6, s * 0.95);
    flowerHat.position.set(0, 35 * s, 0);
    mascot.add(body, head, beak, eyeL, eyeR, cheekL, cheekR, flowerHat);
  } else if (season === 'summer') {
    // 3D Cute Coral Beach Crab
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.38 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfecdd3, roughness: 0.6 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(13 * s, 16, 12), shellMat);
    shell.scale.set(1.22, 0.72, 0.92);
    shell.position.y = 11 * s;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(9.5 * s, 12, 10), bellyMat);
    belly.scale.set(1.1, 0.55, 0.7);
    belly.position.set(0, 9.5 * s, 5.5 * s);
    const stalkGeo = new THREE.CylinderGeometry(1.1 * s, 1.3 * s, 6.5 * s, 8);
    const stalkL = new THREE.Mesh(stalkGeo, shellMat);
    stalkL.position.set(-4.5 * s, 20.5 * s, 4 * s);
    const stalkR = new THREE.Mesh(stalkGeo, shellMat);
    stalkR.position.set(4.5 * s, 20.5 * s, 4 * s);
    const eyeBallMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eL = new THREE.Mesh(new THREE.SphereGeometry(2.6 * s, 10, 10), eyeBallMat);
    eL.position.set(-4.5 * s, 24 * s, 4.5 * s);
    const eR = new THREE.Mesh(new THREE.SphereGeometry(2.6 * s, 10, 10), eyeBallMat);
    eR.position.set(4.5 * s, 24 * s, 4.5 * s);
    const pL = new THREE.Mesh(new THREE.SphereGeometry(1.25 * s, 8, 8), darkMat);
    pL.position.set(-4.5 * s, 24.2 * s, 6.6 * s);
    const pR = new THREE.Mesh(new THREE.SphereGeometry(1.25 * s, 8, 8), darkMat);
    pR.position.set(4.5 * s, 24.2 * s, 6.6 * s);
    const clawL = new THREE.Mesh(new THREE.SphereGeometry(4.5 * s, 10, 10), shellMat);
    clawL.position.set(-15.5 * s, 15 * s, 6 * s);
    const clawR = new THREE.Mesh(new THREE.SphereGeometry(4.5 * s, 10, 10), shellMat);
    clawR.position.set(15.5 * s, 15 * s, 6 * s);
    mascot.add(shell, belly, stalkL, stalkR, eL, eR, pL, pR, clawL, clawR);
  } else {
    // 3D Cute Autumn Moon Rabbit
    const furMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 });
    const earInnerMat = new THREE.MeshBasicMaterial({ color: 0xfda4af });
    const moonOrbMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(11.5 * s, 14, 12), furMat);
    body.position.y = 11.5 * s;
    const head = new THREE.Mesh(new THREE.SphereGeometry(9 * s, 14, 12), furMat);
    head.position.y = 25 * s;
    const earGeo = new THREE.CapsuleGeometry(2.3 * s, 9 * s, 4, 8);
    const earL = new THREE.Mesh(earGeo, furMat);
    earL.position.set(-3.8 * s, 36 * s, 0);
    earL.rotation.z = 0.16;
    const earR = new THREE.Mesh(earGeo, furMat);
    earR.position.set(3.8 * s, 36 * s, 0);
    earR.rotation.z = -0.16;
    const inL = new THREE.Mesh(new THREE.CapsuleGeometry(1.1 * s, 6 * s, 4, 6), earInnerMat);
    inL.position.set(-3.8 * s, 36 * s, 1.4 * s);
    inL.rotation.z = 0.16;
    const inR = new THREE.Mesh(new THREE.CapsuleGeometry(1.1 * s, 6 * s, 4, 6), earInnerMat);
    inR.position.set(3.8 * s, 36 * s, 1.4 * s);
    inR.rotation.z = -0.16;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(1.25 * s, 8, 8), darkMat);
    eyeL.position.set(-3.2 * s, 26.5 * s, 8.2 * s);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(1.25 * s, 8, 8), darkMat);
    eyeR.position.set(3.2 * s, 26.5 * s, 8.2 * s);
    const moonOrb = new THREE.Mesh(new THREE.SphereGeometry(4 * s, 12, 12), moonOrbMat);
    moonOrb.position.set(0, 14 * s, 11 * s);
    mascot.add(body, head, earL, earR, inL, inR, eyeL, eyeR, moonOrb);
  }

  anchor.add(mascot);
  return anchor;
}

function buildBlossomCluster3D(petalHex: number, s: number): THREE.Group {
  const flower = new THREE.Group();
  const petalGeo = new THREE.CircleGeometry(3.2 * s, 7);
  const petalMat = new THREE.MeshBasicMaterial({ color: petalHex, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const p = new THREE.Mesh(petalGeo, petalMat);
    p.rotation.x = -Math.PI / 2 + 0.22;
    p.position.set(Math.cos(ang) * 2.8 * s, 0.8 * s, Math.sin(ang) * 2.8 * s);
    flower.add(p);
  }
  const center = new THREE.Mesh(
    new THREE.SphereGeometry(1.5 * s, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  center.position.y = 1.2 * s;
  flower.add(center);
  return flower;
}

function buildButterfly3D(wingHex: number, s: number): THREE.Group {
  const bf = new THREE.Group();
  const wingGeo = new THREE.PlaneGeometry(5.5 * s, 4.2 * s);
  const wingMat = new THREE.MeshBasicMaterial({
    color: wingHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.name = 'wingL';
  leftWing.position.set(-2.6 * s, 0, 0);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.name = 'wingR';
  rightWing.position.set(2.6 * s, 0, 0);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6 * s, 0.6 * s, 5 * s, 6),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  body.rotation.x = Math.PI / 2;
  bf.add(leftWing, rightWing, body);
  return bf;
}

function buildRainbow3D(s: number): { rainbowGroup: THREE.Group; rainbowMats: THREE.MeshBasicMaterial[] } {
  const rainbowGroup = new THREE.Group();
  rainbowGroup.name = 'rainbowGroup';
  rainbowGroup.position.set(0, 26 * s, -24);
  rainbowGroup.visible = false;

  const colors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x06b6d4, 0x3b82f6, 0x8b5cf6];
  const rainbowMats: THREE.MeshBasicMaterial[] = [];

  for (let i = 0; i < colors.length; i++) {
    const radius = (72 - i * 3.1) * s;
    const geo = new THREE.TorusGeometry(radius, 2.2 * s, 8, 28, Math.PI);
    const mat = new THREE.MeshBasicMaterial({
      color: colors[i],
      transparent: true,
      opacity: 0.72,
    });
    const arc = new THREE.Mesh(geo, mat);
    rainbowMats.push(mat);
    rainbowGroup.add(arc);
  }
  return { rainbowGroup, rainbowMats };
}

function buildSnowPileup3D(s: number): SnowPileupRefs {
  const root = new THREE.Group();
  root.name = 'snowPileupRoot';
  root.visible = false;

  const snowTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.22,
    roughness: 0.84,
    metalness: 0.02,
  });
  const snowMidMat = new THREE.MeshStandardMaterial({
    color: 0xf0f9ff,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.14,
    roughness: 0.9,
    metalness: 0.02,
  });
  const snowShadeMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.08,
    roughness: 0.94,
    metalness: 0.01,
  });

  // Tầng 1: Vành tuyết bồi quanh chân vịt (lộ sớm khi tuyết bắt đầu rơi)
  const baseRing = new THREE.Group();
  baseRing.name = 'snowBaseRing';
  const baseLobes: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [0, 5, 22, 34, 0.42, 0.72, snowTopMat],
    [-30, 5, 18, 25, 0.46, 0.76, snowMidMat],
    [30, 5, 18, 25, 0.46, 0.76, snowMidMat],
    [-46, 3, 6, 19, 0.4, 0.78, snowShadeMat],
    [46, 3, 6, 19, 0.4, 0.78, snowShadeMat],
    [-22, 6, -24, 24, 0.48, 0.8, snowShadeMat],
    [22, 6, -24, 24, 0.48, 0.8, snowShadeMat],
    [0, 6, -28, 28, 0.5, 0.82, snowMidMat],
  ];
  for (const [x, y, z, r, sy, sz, mat] of baseLobes) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * s, 14, 10), mat);
    m.position.set(x * s, y * s, z * s);
    m.scale.set(1.18, sy, sz);
    baseRing.add(m);
  }

  // Tầng 2: Đống tuyết dày dâng cao bao quanh thân & hai bên cánh vịt
  const midBanks = new THREE.Group();
  midBanks.name = 'snowMidBanks';
  const midLobes: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [0, 26, 26, 36, 0.78, 0.72, snowTopMat],
    [-28, 24, 20, 29, 0.84, 0.78, snowMidMat],
    [28, 24, 20, 29, 0.84, 0.78, snowMidMat],
    [-40, 18, 8, 23, 0.72, 0.82, snowShadeMat],
    [40, 18, 8, 23, 0.72, 0.82, snowShadeMat],
    [0, 28, -22, 34, 0.82, 0.78, snowMidMat],
  ];
  for (const [x, y, z, r, sy, sz, mat] of midLobes) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * s, 14, 12), mat);
    m.position.set(x * s, y * s, z * s);
    m.scale.set(1.12, sy, sz);
    midBanks.add(m);
  }

  // Tầng 3: Mái vòm tuyết cao dần che phủ toàn thân và đầu vịt sau 2 giờ
  const topBuryDome = new THREE.Group();
  topBuryDome.name = 'snowTopBuryDome';
  const topLobes: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [0, 56, 28, 42, 0.96, 0.78, snowTopMat],
    [-26, 48, 22, 31, 0.92, 0.8, snowMidMat],
    [26, 48, 22, 31, 0.92, 0.8, snowMidMat],
    [0, 86, 24, 34, 0.88, 0.82, snowTopMat],
    [-16, 76, 18, 24, 0.82, 0.78, snowMidMat],
    [16, 76, 18, 24, 0.82, 0.78, snowMidMat],
    [0, 108, 20, 24, 0.72, 0.8, snowTopMat],
  ];
  for (const [x, y, z, r, sy, sz, mat] of topLobes) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * s, 14, 12), mat);
    m.position.set(x * s, y * s, z * s);
    m.scale.set(1.08, sy, sz);
    topBuryDome.add(m);
  }

  root.add(baseRing, midBanks, topBuryDome);
  return { root, baseRing, midBanks, topBuryDome };
}

function isSnowAccumulationWeather(summary: ResolvedWeatherSummary): boolean {
  return (
    summary.season === 'winter' ||
    summary.isCold ||
    summary.precip === 'snow' ||
    summary.precip === 'hail'
  );
}

function buildGroundCarpet3D(summary: ResolvedWeatherSummary, s: number): THREE.Group {
  // Ground background pad/ring removed per user preference: the 3D trailing mascot + floating ambient particles indicate the season cleanly.
  const carpet = new THREE.Group();
  carpet.name = 'groundCarpet';
  carpet.position.set(0, 0, -6);

  const { season, timeOfDay, isBlazingHot, isHumidMist } = summary;

  if (season === 'spring') {
    const butterflies = new THREE.Group();
    butterflies.name = 'butterflies';
    const b1 = buildButterfly3D(0xf472b6, s);
    b1.userData = { radius: 52 * s, speed: 1.45, phase: 0, baseY: 46 * s };
    const b2 = buildButterfly3D(0xfbbf24, s);
    b2.userData = { radius: 46 * s, speed: -1.25, phase: 2.8, baseY: 62 * s };
    butterflies.add(b1, b2);
    carpet.add(butterflies);
  } else if (season === 'summer') {
    if (isBlazingHot) {
      const heatHaze = new THREE.Group();
      heatHaze.name = 'heatHaze';
      const hazeMat = new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
      });
      for (let i = 0; i < 4; i++) {
        const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(6 * s, 28 * s), hazeMat);
        ribbon.position.set((-28 + i * 18) * s, 18 * s, 10);
        ribbon.userData.phase = i * 1.3;
        heatHaze.add(ribbon);
      }
      carpet.add(heatHaze);
    }

    if (timeOfDay === 'night') {
      const fireflies = new THREE.Group();
      fireflies.name = 'fireflies';
      const ffMat = new THREE.MeshBasicMaterial({ color: 0xbef264 });
      const ffGeo = new THREE.SphereGeometry(2.1 * s, 8, 8);
      for (let i = 0; i < 6; i++) {
        const ff = new THREE.Mesh(ffGeo, ffMat);
        ff.userData = { radius: (38 + (i % 3) * 11) * s, speed: 0.9 + i * 0.16, phase: i * 1.05, baseY: (28 + (i % 3) * 18) * s };
        fireflies.add(ff);
      }
      carpet.add(fireflies);
    }
  } else if (season === 'autumn') {
    if (timeOfDay === 'night') {
      const lanterns = new THREE.Group();
      lanterns.name = 'lanterns';
      const lanternBodyGeo = new THREE.SphereGeometry(5.2 * s, 10, 10);
      const lanternCapGeo = new THREE.CylinderGeometry(3.2 * s, 3.2 * s, 1.2 * s, 10);
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.85,
      });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      for (let i = 0; i < 3; i++) {
        const lan = new THREE.Group();
        const body = new THREE.Mesh(lanternBodyGeo, lanternMat);
        const cap = new THREE.Mesh(lanternCapGeo, goldMat);
        cap.position.y = 4.6 * s;
        lan.add(body, cap);
        lan.userData = { radius: 52 * s, phase: i * 2.1, baseY: (58 + i * 14) * s };
        lanterns.add(lan);
      }
      carpet.add(lanterns);
    }
  }

  if (isHumidMist) {
    const humidClouds = new THREE.Group();
    humidClouds.name = 'humidClouds';
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.32,
    });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(11 * s, 10, 8), mistMat);
      puff.scale.set(1.4, 0.55, 1.0);
      puff.position.set(Math.cos(ang) * 34 * s, 7 * s, Math.sin(ang) * 26 * s);
      puff.userData.baseX = puff.position.x;
      puff.userData.phase = i * 1.2;
      humidClouds.add(puff);
    }
    carpet.add(humidClouds);
  }

  return carpet;
}

function buildSkyAnchor3D(summary: ResolvedWeatherSummary, s: number): THREE.Group {
  const skyAnchor = new THREE.Group();
  skyAnchor.name = 'skyAnchor';
  const { timeOfDay, sky, precip, isBlazingHot, isMonsoonWind, windKmh } = summary;
  const isNight = timeOfDay === 'night';
  const slantFactor = isMonsoonWind ? 1.4 : windKmh >= 12 ? 0.5 : 0.0;

  if (sky === 'rain' || sky === 'storm') {
    const isStorm = sky === 'storm';
    if (isNight) {
      const dimMoon = buildMoon3D(0.72 * s, false);
      dimMoon.position.set(18 * s, 10 * s, -6);
      skyAnchor.add(dimMoon);
    }
    const cloudColor = isStorm ? 0x334155 : isNight ? 0x475569 : 0x64748b;
    const mainCloud = buildCloudCluster(cloudColor, (isStorm ? 0.96 : 0.88) * s);
    mainCloud.position.set(0, 0, -2);
    mainCloud.userData.baseY = 0;
    mainCloud.name = 'cloudFloat';
    skyAnchor.add(mainCloud);

    if (precip !== 'none') {
      const drops = buildUnderCloudPrecip3D(s, precip, slantFactor);
      skyAnchor.add(drops);
    }

    if (isStorm) {
      const boltMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const lightning = new THREE.Group();
      lightning.name = 'lightning';
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.2 * s, 13 * s, 2.5 * s), boltMat);
      b1.rotation.z = -0.35;
      b1.position.set(-2 * s, -12 * s, 1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.4 * s, 12 * s, 2.5 * s), boltMat);
      b2.rotation.z = 0.45;
      b2.position.set(-4.5 * s, -22 * s, 1);
      lightning.add(b1, b2);
      skyAnchor.add(lightning);
    }
    return skyAnchor;
  }

  if (sky === 'wind') {
    const windCloud = buildCloudCluster(isNight ? 0x64748b : 0xe2e8f0, 0.78 * s);
    windCloud.position.set(0, 6 * s, -2);
    windCloud.userData.baseY = 6 * s;
    windCloud.name = 'cloudFloat';
    skyAnchor.add(windCloud);

    const vortex = new THREE.Group();
    vortex.name = 'windVortex';
    vortex.position.set(-16 * s, -22 * s, -2);
    const windMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.78,
    });
    for (let i = 0; i < 5; i++) {
      const radius = (4.5 + i * 2.4) * s;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.3 * s, 8, 20), windMat);
      ring.rotation.x = Math.PI / 2 + 0.14;
      ring.position.set(Math.sin(i * 1.1) * 3.5 * s, (i - 2) * 7 * s, 0);
      vortex.add(ring);
    }
    skyAnchor.add(vortex);
    return skyAnchor;
  }

  if (sky === 'humid_mist') {
    const mistCloud = buildCloudCluster(isNight ? 0x475569 : 0xcbd5e1, 0.85 * s, 0.75);
    mistCloud.position.set(-4 * s, 0, 0);
    mistCloud.userData.baseY = 0;
    mistCloud.name = 'cloudFloat';
    skyAnchor.add(mistCloud);
    return skyAnchor;
  }

  if (sky === 'cloudy') {
    if (isNight) {
      const moon = buildMoon3D(0.84 * s, true);
      moon.position.set(15 * s, 8 * s, -5);
      skyAnchor.add(moon);
    } else {
      const sun = buildSunByTime3D(0.76 * s, timeOfDay, false);
      sun.position.set(16 * s, 9 * s, -6);
      skyAnchor.add(sun);
    }
    const backCloud = buildCloudCluster(isNight ? 0x334155 : 0x94a3b8, 0.72 * s);
    backCloud.position.set(12 * s, 5 * s, -4);
    skyAnchor.add(backCloud);
    const frontCloud = buildCloudCluster(isNight ? 0x475569 : 0xcbd5e1, 0.86 * s);
    frontCloud.position.set(-6 * s, -3 * s, 0);
    frontCloud.userData.baseY = -3 * s;
    frontCloud.name = 'cloudFloat';
    skyAnchor.add(frontCloud);
    return skyAnchor;
  }

  // sky === 'clear'
  if (isNight) {
    const moon = buildMoon3D(s, true);
    skyAnchor.add(moon);
  } else {
    const sun = buildSunByTime3D(isBlazingHot ? 1.05 * s : 0.9 * s, timeOfDay, isBlazingHot);
    if (!isBlazingHot && timeOfDay === 'day') {
      sun.position.set(14 * s, 7 * s, -5);
      const puff = buildCloudCluster(0xf8fafc, 0.72 * s, 0.88);
      puff.position.set(-10 * s, -5 * s, 0);
      puff.userData.baseY = -5 * s;
      puff.name = 'cloudFloat';
      skyAnchor.add(puff);
    } else if (timeOfDay === 'sunset' || timeOfDay === 'dawn') {
      sun.position.set(13 * s, 5 * s, -5);
      const warmCloud = buildCloudCluster(timeOfDay === 'sunset' ? 0xfed7aa : 0xfce7f3, 0.68 * s, 0.84);
      warmCloud.position.set(-11 * s, -6 * s, 0);
      warmCloud.userData.baseY = -6 * s;
      warmCloud.name = 'cloudFloat';
      skyAnchor.add(warmCloud);
    }
    skyAnchor.add(sun);
  }
  return skyAnchor;
}

function ensureWeatherSceneProps(summary: ResolvedWeatherSummary) {
  const showSnowman =
    summary.season === 'winter' || summary.isCold || summary.precip === 'snow' || summary.precip === 'hail';
  const signature = [
    summary.season,
    summary.timeOfDay,
    summary.sky,
    summary.precip,
    summary.isBlazingHot ? 'blaze' : 'norm',
    showSnowman ? 'sm' : 'nosm',
    summary.isHumidMist ? 'mist' : 'dry',
    summary.isMonsoonWind ? 'gust' : 'calm',
  ].join('_');

  if (builtWeatherSignature === signature && weatherPropGroup) return;
  disposeWeather3D();
  builtWeatherSignature = signature;

  const group = new THREE.Group();
  const s = 1.0;

  const skyAnchor = buildSkyAnchor3D(summary, s);
  const groundCarpet = buildGroundCarpet3D(summary, s);
  const mascotAnchor = buildSeasonalMascot3D(summary, s);
  const { rainbowGroup, rainbowMats } = buildRainbow3D(s);
  const snowPileup = buildSnowPileup3D(s);

  group.add(rainbowGroup, groundCarpet, mascotAnchor, snowPileup.root, skyAnchor);

  const initScale = appState.modelScale || 1.0;
  group.scale.setScalar(initScale);
  group.position.set(appState.posX, -appState.posY, 18 * initScale);
  scene.add(group);
  weatherPropGroup = group;

  weatherRefs = {
    skyAnchor,
    groundCarpet,
    mascotAnchor,
    rainbowGroup,
    rainbowMats,
    snowPileup,
    cloud: skyAnchor.getObjectByName('cloudFloat') ?? null,
    sunRays: skyAnchor.getObjectByName('sunRays') ?? null,
    lightning: skyAnchor.getObjectByName('lightning') ?? null,
    snowman: mascotAnchor.getObjectByName('snowman') ?? null,
    vortex: skyAnchor.getObjectByName('windVortex') ?? null,
    stars: skyAnchor.getObjectByName('nightStars') ?? null,
    precipDrops: skyAnchor.getObjectByName('precipDrops') ?? null,
    butterflies: groundCarpet.getObjectByName('butterflies') ?? null,
    fireflies: groundCarpet.getObjectByName('fireflies') ?? null,
    lanterns: groundCarpet.getObjectByName('lanterns') ?? null,
    heatHaze: groundCarpet.getObjectByName('heatHaze') ?? null,
    humidClouds: groundCarpet.getObjectByName('humidClouds') ?? null,
  };

  // Collect clickable cloud / sun / moon meshes (excluding falling raindrops, lightning & wind vortex)
  const ignoredSkyNames = new Set(['precipDrops', 'lightning', 'windVortex', 'nightStars']);
  skyClickableObjects = skyAnchor.children.filter((child) => !ignoredSkyNames.has(child.name));
  skyAnchor.updateMatrixWorld(true);
  const localBox = new THREE.Box3();
  const childBox = new THREE.Box3();
  for (const obj of skyClickableObjects) {
    childBox.setFromObject(obj);
    if (!childBox.isEmpty()) {
      localBox.union(childBox);
    }
  }
  if (!localBox.isEmpty()) {
    // Convert from world (where group is at posX, -posY, scale initScale) back to unscaled local space of skyAnchor
    const invS = 1 / Math.max(0.25, initScale);
    const lxMin = (localBox.min.x - appState.posX) * invS;
    const lxMax = (localBox.max.x - appState.posX) * invS;
    const lyMin = (localBox.min.y + appState.posY) * invS;
    const lyMax = (localBox.max.y + appState.posY) * invS;
    skyLocalBounds = {
      minX: THREE.MathUtils.clamp(lxMin, -54, -12),
      maxX: THREE.MathUtils.clamp(lxMax, 12, 54),
      minY: THREE.MathUtils.clamp(lyMin, -36, -8),
      maxY: THREE.MathUtils.clamp(lyMax, 10, 44),
    };
  } else {
    skyLocalBounds = { minX: -28, maxX: 28, minY: -18, maxY: 22 };
  }

  // Compute clickable bounds for the 3D Spirit / Seasonal Mascot (opens Reminder Dashboard on click!)
  mascotClickableObjects = mascotAnchor.children.slice();
  mascotAnchor.updateMatrixWorld(true);
  const mBox = new THREE.Box3();
  const mChildBox = new THREE.Box3();
  for (const obj of mascotClickableObjects) {
    mChildBox.setFromObject(obj);
    if (!mChildBox.isEmpty()) mBox.union(mChildBox);
  }
  if (!mBox.isEmpty()) {
    const invS = 1 / Math.max(0.25, initScale);
    const mxMin = (mBox.min.x - appState.posX) * invS;
    const mxMax = (mBox.max.x - appState.posX) * invS;
    const myMin = (mBox.min.y + appState.posY) * invS;
    const myMax = (mBox.max.y + appState.posY) * invS;
    mascotLocalBounds = {
      minX: THREE.MathUtils.clamp(mxMin, -38, -10),
      maxX: THREE.MathUtils.clamp(mxMax, 10, 38),
      minY: THREE.MathUtils.clamp(myMin, -12, 4),
      maxY: THREE.MathUtils.clamp(myMax, 24, 64),
    };
  } else {
    mascotLocalBounds = { minX: -22, maxX: 22, minY: -4, maxY: 46 };
  }
}

function animateWeatherMeshes(
  summary: ResolvedWeatherSummary,
  delta: number,
  s: number,
  tNow: number,
  emitParticle: WeatherParticleEmitter
) {
  if (!weatherPropGroup || !weatherRefs) return;
  weatherPropGroup.scale.setScalar(s);
  weatherPropGroup.position.set(appState.posX, -appState.posY, 18 * s);

  const dt = Math.min(0.05, Math.max(0.001, delta));
  const trailDir = appState.walkDir >= 0 ? -1 : 1;
  // Cloud floats comfortably above the character's head
  const targetX = appState.posX + trailDir * 52 * s;
  const targetY = appState.posY - 210 * s;

  if (!weatherFollowInit) {
    weatherFollowX = targetX;
    weatherFollowY = targetY;
    weatherVelX = 0;
    weatherVelY = 0;
    weatherFollowInit = true;
  } else {
    const stiffness = 26;
    const damping = 7.2;
    const ax = (targetX - weatherFollowX) * stiffness - weatherVelX * damping;
    const ay = (targetY - weatherFollowY) * stiffness - weatherVelY * damping;
    weatherVelX += ax * dt;
    weatherVelY += ay * dt;
    weatherFollowX += weatherVelX * dt;
    weatherFollowY += weatherVelY * dt;
  }

  // 3D Companion Mascot trails slower behind the character at ground level
  const mascotTargetX = appState.posX + trailDir * 68 * s;
  const mascotTargetY = appState.posY + 4 * s;
  if (!mascotFollowInit) {
    mascotFollowX = mascotTargetX;
    mascotFollowY = mascotTargetY;
    mascotVelX = 0;
    mascotVelY = 0;
    mascotFollowInit = true;
  } else {
    const mStiff = 7.5;
    const mDamp = 4.9;
    const max = (mascotTargetX - mascotFollowX) * mStiff - mascotVelX * mDamp;
    const may = (mascotTargetY - mascotFollowY) * mStiff - mascotVelY * mDamp;
    mascotVelX += max * dt;
    mascotVelY += may * dt;
    mascotFollowX += mascotVelX * dt;
    mascotFollowY += mascotVelY * dt;
  }

  const {
    skyAnchor,
    groundCarpet,
    mascotAnchor,
    rainbowGroup,
    rainbowMats,
    snowPileup,
    cloud,
    sunRays,
    lightning,
    snowman,
    vortex,
    stars,
    precipDrops,
    butterflies,
    fireflies,
    lanterns,
    heatHaze,
    humidClouds,
  } = weatherRefs;

  // Áp dụng các cờ Ẩn / Hiện từ tab Tuyết & Hiệu Ứng (Nhân Vật)
  const showWeather = appState.showWeatherProps;
  const showSpirit = appState.showWeatherSpirit;
  const showParticles = appState.showWeatherParticles;
  skyAnchor.visible = showWeather;
  groundCarpet.visible = showWeather;
  mascotAnchor.visible = showSpirit;
  if (!showWeather) {
    rainbowGroup.visible = false;
    snowPileup.root.visible = false;
    if (vortex) vortex.visible = false;
    if (stars) stars.visible = false;
    if (heatHaze) heatHaze.visible = false;
    if (humidClouds) humidClouds.visible = false;
    if (butterflies) butterflies.visible = false;
    if (fireflies) fireflies.visible = false;
    if (lanterns) lanterns.visible = false;
  } else {
    if (vortex) vortex.visible = true;
    if (stars) stars.visible = true;
    if (heatHaze) heatHaze.visible = true;
    if (humidClouds) humidClouds.visible = true;
    if (butterflies) butterflies.visible = true;
    if (fireflies) fireflies.visible = true;
    if (lanterns) lanterns.visible = true;
  }
  if (precipDrops) {
    precipDrops.visible = showWeather && showParticles;
  }

  const bobY = Math.sin(tNow * 2.4) * 5.0;
  skyAnchor.position.set(
    (weatherFollowX - appState.posX) / Math.max(0.25, s),
    (appState.posY - weatherFollowY) / Math.max(0.25, s) + bobY,
    0
  );
  skyAnchor.rotation.z = THREE.MathUtils.clamp(-weatherVelX * 0.00055, -0.22, 0.22);

  // Subtle hover & click spring feedback on the 3D cloud/sun/moon prop
  if (weatherSkyHovered && weatherSkyHitRect) {
    const gx = appState.globalCursorX;
    const gy = appState.globalCursorY;
    if (
      gx < weatherSkyHitRect.x - 14 ||
      gx > weatherSkyHitRect.x + weatherSkyHitRect.w + 14 ||
      gy < weatherSkyHitRect.y - 14 ||
      gy > weatherSkyHitRect.y + weatherSkyHitRect.h + 14
    ) {
      weatherSkyHovered = false;
    }
  }
  if (weatherSkyPulseTimer > 0) {
    weatherSkyPulseTimer = Math.max(0, weatherSkyPulseTimer - dt);
  }
  const pulseBoost =
    weatherSkyPulseTimer > 0 ? Math.sin((weatherSkyPulseTimer / 0.28) * Math.PI) * 0.16 : 0;
  const targetSkyScale = (weatherSkyHovered ? 1.09 : 1.0) + pulseBoost;
  weatherSkyHoverScale += (targetSkyScale - weatherSkyHoverScale) * Math.min(1, dt * 14);
  skyAnchor.scale.setScalar(weatherSkyHoverScale);

  // Update screen-space hitbox rect for Rust click-through + pointer hit-testing
  if (skyClickableObjects.length > 0 && weatherPropGroup.visible && skyAnchor.visible) {
    const anchorScreenX = weatherFollowX;
    const anchorScreenY = weatherFollowY - bobY * s;
    const pad = 7 * s;
    const vw = appState.W || window.innerWidth || 1920;
    const vh = appState.H || window.innerHeight || 1080;
    const x1 = Math.max(0, Math.round(anchorScreenX + skyLocalBounds.minX * s - pad));
    const x2 = Math.min(vw, Math.round(anchorScreenX + skyLocalBounds.maxX * s + pad));
    const y1 = Math.max(0, Math.round(anchorScreenY - skyLocalBounds.maxY * s - pad));
    const y2 = Math.min(vh, Math.round(anchorScreenY - skyLocalBounds.minY * s + pad));
    const rw = x2 - x1;
    const rh = y2 - y1;
    if (rw >= 12 && rh >= 12) {
      weatherSkyHitRect = {
        x: x1,
        y: y1,
        w: rw,
        h: rh,
        cx: x1 + rw * 0.5,
        cy: y1 + rh * 0.5,
        rx: rw * 0.5,
        ry: rh * 0.5,
      };
    } else {
      weatherSkyHitRect = null;
    }
  } else {
    weatherSkyHitRect = null;
  }

  // Position & animate 3D trailing mascot (hops excitedly when a calendar reminder alarm is ringing!)
  const mascotSpeed = Math.abs(mascotVelX);
  const alarmHop = weatherMascotAlarmRinging ? Math.abs(Math.sin(tNow * 10.5)) * 10.5 : 0;
  const mascotHop = Math.max(
    alarmHop,
    Math.abs(Math.sin(tNow * 8.5)) * Math.min(7.5, mascotSpeed * 0.038)
  );
  mascotAnchor.position.set(
    (mascotFollowX - appState.posX) / Math.max(0.25, s),
    (appState.posY - mascotFollowY) / Math.max(0.25, s) + mascotHop,
    -6
  );
  mascotAnchor.rotation.z = THREE.MathUtils.clamp(-mascotVelX * 0.0009, -0.18, 0.18);
  const targetYaw = trailDir < 0 ? 0.35 : -0.35;
  mascotAnchor.rotation.y += (targetYaw - mascotAnchor.rotation.y) * Math.min(1, dt * 4.5);

  if (weatherMascotHovered && weatherMascotHitRect) {
    const gx = appState.globalCursorX;
    const gy = appState.globalCursorY;
    if (
      gx < weatherMascotHitRect.x - 14 ||
      gx > weatherMascotHitRect.x + weatherMascotHitRect.w + 14 ||
      gy < weatherMascotHitRect.y - 14 ||
      gy > weatherMascotHitRect.y + weatherMascotHitRect.h + 14
    ) {
      weatherMascotHovered = false;
    }
  }
  if (weatherMascotPulseTimer > 0) {
    weatherMascotPulseTimer = Math.max(0, weatherMascotPulseTimer - dt);
  }
  const mPulseBoost =
    weatherMascotPulseTimer > 0 ? Math.sin((weatherMascotPulseTimer / 0.28) * Math.PI) * 0.18 : 0;
  const mAlarmPulse = weatherMascotAlarmRinging ? Math.sin(tNow * 9.0) * 0.06 : 0;
  const targetMascotScale = (weatherMascotHovered ? 1.11 : 1.0) + mPulseBoost + mAlarmPulse;
  weatherMascotHoverScale += (targetMascotScale - weatherMascotHoverScale) * Math.min(1, dt * 14);
  mascotAnchor.scale.setScalar(weatherMascotHoverScale);

  if (mascotClickableObjects.length > 0 && weatherPropGroup.visible && mascotAnchor.visible) {
    const mScreenX = mascotFollowX;
    const mScreenY = mascotFollowY - mascotHop * s;
    const pad = 7 * s;
    const vw = appState.W || window.innerWidth || 1920;
    const vh = appState.H || window.innerHeight || 1080;
    const x1 = Math.max(0, Math.round(mScreenX + mascotLocalBounds.minX * s - pad));
    const x2 = Math.min(vw, Math.round(mScreenX + mascotLocalBounds.maxX * s + pad));
    const y1 = Math.max(0, Math.round(mScreenY - mascotLocalBounds.maxY * s - pad));
    const y2 = Math.min(vh, Math.round(mScreenY - mascotLocalBounds.minY * s + pad));
    const rw = x2 - x1;
    const rh = y2 - y1;
    if (rw >= 12 && rh >= 12) {
      weatherMascotHitRect = {
        x: x1,
        y: y1,
        w: rw,
        h: rh,
        cx: x1 + rw * 0.5,
        cy: y1 + rh * 0.5,
        rx: rw * 0.5,
        ry: rh * 0.5,
      };
    } else {
      weatherMascotHitRect = null;
    }
  } else {
    weatherMascotHitRect = null;
  }

  // Hide grounded carpet when duck is flying/falling/climbing in mid-air
  const isAirborne =
    appState.state === 'FALLING' ||
    appState.state === 'FLYING_ROCKET' ||
    appState.state === 'PARACHUTING' ||
    appState.state === 'CLIMBING';
  groundCarpet.visible = !isAirborne;

  // Tích tụ tuyết dày dần theo thời gian thực quanh chân vịt (mặc định 120 phút, setup được trong Cài đặt)
  const nowWallMs = performance.now();
  const realDtSec =
    lastSnowWallMs > 0
      ? Math.min(30, Math.max(0, (nowWallMs - lastSnowWallMs) / 1000))
      : dt;
  lastSnowWallMs = nowWallMs;

  const totalBurySec = Math.max(60, snowBuryDurationMin * 60);
  const isSnowing = isSnowAccumulationWeather(summary);
  const dxCursor = appState.globalCursorX - appState.posX;
  const dyCursor = appState.globalCursorY - (appState.posY - 72 * s);
  const inDuckBounds = Math.abs(dxCursor) <= 72 * s && Math.abs(dyCursor) <= 92 * s;
  let isCursorBlockedByPanel = false;
  if (inDuckBounds && typeof document !== 'undefined') {
    const topEl = document.elementFromPoint(appState.globalCursorX, appState.globalCursorY);
    if (topEl && topEl.closest('.glass-panel')) {
      isCursorBlockedByPanel = true;
    }
  }
  const isCursorOnDuck =
    inDuckBounds && !isCursorBlockedByPanel && nowWallMs >= snowPreviewGraceUntilMs;
  const isClearedByMotion =
    appState.state === 'DRAGGING' || appState.state === 'SWIMMING';

  if (snowBrushPuffCooldown > 0) {
    snowBrushPuffCooldown = Math.max(0, snowBrushPuffCooldown - dt);
  }

  if (isCursorOnDuck || isClearedByMotion) {
    if (snowAccumSec > 0) {
      const prevSec = snowAccumSec;
      const clearRate = Math.max(120, totalBurySec * 1.85);
      snowAccumSec = Math.max(0, snowAccumSec - dt * clearRate);
      if (snowBrushPuffCooldown <= 0 && prevSec > totalBurySec * 0.5) {
        snowBrushPuffCooldown = 0.065;
        const burstRatio = THREE.MathUtils.clamp((prevSec / totalBurySec - 0.5) / 0.5, 0.15, 1);
        const burstCount = 3 + Math.round(burstRatio * 5);
        for (let i = 0; i < burstCount; i++) {
          emitParticle({
            x: appState.posX + (Math.random() - 0.5) * 76 * s,
            y: appState.posY - (8 + Math.random() * (40 + burstRatio * 85)) * s,
            z: 32,
            vx: (Math.random() - 0.5) * 4.4,
            vy: 1.4 + Math.random() * 2.4,
            colorHex: Math.random() < 0.65 ? 0xffffff : 0xe0f2fe,
            opacity: 0.92,
            scale: 0.72 + Math.random() * 0.45,
            maxLife: 0.65 + Math.random() * 0.35,
          });
        }
      }
      if (snowAccumSec <= 0) {
        snowManualPreviewHold = false;
      }
      emitSnowProgressEvent(snowAccumSec <= 0, isSnowing);
    }
  } else if (isSnowing) {
    // Luôn tiếp tục dày lên theo thời gian thực khi đang mùa Đông / trời lạnh / tuyết rơi
    snowManualPreviewHold = false;
    snowAccumSec = Math.min(totalBurySec, snowAccumSec + realDtSec);
    emitSnowProgressEvent(false, true);
  } else if (!snowManualPreviewHold && snowAccumSec > 0) {
    snowAccumSec = Math.max(0, snowAccumSec - realDtSec * Math.max(6, totalBurySec * 0.025));
    emitSnowProgressEvent(snowAccumSec <= 0, false);
  } else {
    emitSnowProgressEvent(false, false);
  }

  // Chia theo tỉ lệ 4-1-1-1-1 (tổng 8 phần):
  // - 4 phần đầu (0% -> 50%): chỉ có tuyết rơi, chưa đọng nền tuyết dưới chân
  // - Phần 5 (50% -> 62.5%): bắt đầu hình thành nền tuyết mỏng quanh chân vịt
  // - Phần 6 (62.5% -> 75%): tuyết bồi dày lên ngang chân & bụng
  // - Phần 7 (75% -> 87.5%): tuyết dâng cao ngang thân, cánh & cổ
  // - Phần 8 (87.5% -> 100%): mái vòm tuyết phủ kín toàn thân & đầu vịt
  const rawSnowProgress = THREE.MathUtils.clamp(snowAccumSec / totalBurySec, 0, 1);
  const stage1 = THREE.MathUtils.clamp((rawSnowProgress - 0.5) / 0.125, 0, 1);
  const stage2 = THREE.MathUtils.clamp((rawSnowProgress - 0.625) / 0.125, 0, 1);
  const stage3 = THREE.MathUtils.clamp((rawSnowProgress - 0.75) / 0.125, 0, 1);
  const stage4 = THREE.MathUtils.clamp((rawSnowProgress - 0.875) / 0.125, 0, 1);

  const showSnowPile =
    showWeather &&
    !isAirborne &&
    appState.state !== 'SWIMMING' &&
    rawSnowProgress > 0.5;
  snowPileup.root.visible = showSnowPile;
  if (showSnowPile) {
    // Tầng 1 (Phần 5 -> 7): Nền tuyết quanh chân xuất hiện từ mốc 50%
    const baseScaleXZ = 0.45 + stage1 * 0.47 + stage2 * 0.23 + stage3 * 0.09;
    const baseScaleY = 0.12 + stage1 * 0.6 + stage2 * 0.43 + stage3 * 0.4;
    snowPileup.baseRing.visible = true;
    snowPileup.baseRing.scale.set(baseScaleXZ, baseScaleY, baseScaleXZ);

    // Tầng 2 (Phần 6 -> 7): Đống tuyết dâng ngang bụng & thân từ mốc 62.5%
    const midProgress = stage2 * 0.55 + stage3 * 0.45;
    snowPileup.midBanks.visible = midProgress > 0.005;
    if (snowPileup.midBanks.visible) {
      const midXZ = 0.48 + midProgress * 0.68;
      const midY = 0.14 + midProgress * 1.24;
      snowPileup.midBanks.scale.set(midXZ, midY, midXZ);
      snowPileup.midBanks.position.y = -10 + midProgress * 16;
    }

    // Tầng 3 (Phần 7 -> 8): Mái vòm tuyết dâng cao che cổ & phủ kín đầu từ mốc 75% -> 100%
    const topProgress = stage3 * 0.42 + stage4 * 0.58;
    snowPileup.topBuryDome.visible = topProgress > 0.005;
    if (snowPileup.topBuryDome.visible) {
      const topXZ = 0.42 + topProgress * 0.76;
      const topY = 0.12 + topProgress * 1.18;
      snowPileup.topBuryDome.scale.set(topXZ, topY, topXZ);
      snowPileup.topBuryDome.position.y = -24 + topProgress * 32;
    }
  }

  // 7-color Rainbow after rain
  const rainbowVisible = showWeather && appState.weatherRainbowTimer > 0 && summary.timeOfDay !== 'night';
  rainbowGroup.visible = rainbowVisible;
  if (rainbowVisible) {
    const elapsed = Math.max(0, 20 - appState.weatherRainbowTimer);
    const fadeIn = Math.min(1, elapsed / 1.2);
    const fadeOut = Math.min(1, appState.weatherRainbowTimer / 3.0);
    const op = 0.72 * fadeIn * fadeOut;
    rainbowMats.forEach((m) => {
      m.opacity = op;
    });
  }

  if (cloud) {
    cloud.position.y = (cloud.userData.baseY ?? 0) + Math.sin(tNow * 2.2) * 2.4;
  }
  if (sunRays) {
    sunRays.rotation.z += delta * (summary.isBlazingHot ? 2.1 : 1.35);
  }
  if (lightning) {
    lightning.visible = Math.sin(tNow * 14) > 0.74;
  }
  if (precipDrops) {
    const kind = precipDrops.userData.kind as WeatherPrecipitationKind;
    const speed = kind === 'hail' ? 7.2 : kind === 'snow' ? 1.8 : 4.6;
    const curW = sampleScreenWeatherWind(0.5);
    const windSkew = Math.max(-10, Math.min(10, curW.windVxMps * 4.2));
    precipDrops.children.forEach((drop) => {
      const ph = (tNow * speed + (drop.userData.phase || 0)) % 1;
      const baseX = drop.userData.baseX ?? 0;
      drop.position.y = -11 - ph * 18;
      drop.position.x = baseX + ph * windSkew;
      if (kind === 'snow') {
        drop.rotation.y += delta * 2.5;
      } else if (kind === 'hail') {
        drop.rotation.x += delta * 8;
        drop.rotation.z += delta * 6;
      } else {
        drop.scale.y = 0.7 + (1 - ph) * 0.5;
      }
    });
  }
  if (snowman instanceof SnowSpirit) {
    snowman.updateTime(Date.now(),tNow);
  } else if (snowman) {
    // Đổi nhịp theo giờ tại máy, kể cả sau khi ngủ đông hoặc đổi múi giờ.
    const minute = Math.floor(Date.now() / 60000);
    if (snowman.userData.minute !== minute) {
      const clock = new Date();
      const progress = (clock.getHours() * 60 + clock.getMinutes()) / 1440;
      snowman.userData.minute = minute;
      snowman.userData.tempo = 1.8 - 0.6 * Math.cos(progress * Math.PI * 2);
    }
    snowman.rotation.z = Math.sin(tNow * snowman.userData.tempo) * 0.05;
  }
  if (vortex) {
    vortex.rotation.y += delta * 8.5;
    vortex.children.forEach((ring, idx) => {
      ring.position.x = Math.sin(tNow * 6 + idx * 0.9) * 5;
    });
  }
  if (stars) {
    stars.children.forEach((st, idx) => {
      st.rotation.y += delta * (1.8 + idx * 0.5);
      st.scale.setScalar(0.85 + Math.sin(tNow * 4 + idx) * 0.25);
    });
  }
  if (butterflies) {
    butterflies.children.forEach((bf) => {
      const { radius, speed, phase, baseY } = bf.userData;
      const ang = tNow * speed + phase;
      bf.position.set(Math.cos(ang) * radius, baseY + Math.sin(tNow * 3.2 + phase) * 8, Math.sin(ang) * radius * 0.55);
      bf.rotation.y = -ang;
      const flap = Math.sin(tNow * 18 + phase) * 0.65;
      const wingL = bf.getObjectByName('wingL');
      const wingR = bf.getObjectByName('wingR');
      if (wingL) wingL.rotation.y = flap;
      if (wingR) wingR.rotation.y = -flap;
    });
  }
  if (fireflies) {
    fireflies.children.forEach((ff) => {
      const { radius, speed, phase, baseY } = ff.userData;
      const ang = tNow * speed + phase;
      ff.position.set(Math.cos(ang) * radius, baseY + Math.sin(tNow * 2.6 + phase) * 9, Math.sin(ang) * radius * 0.6);
      ff.scale.setScalar(0.75 + Math.sin(tNow * 6 + phase) * 0.35);
    });
  }
  if (lanterns) {
    lanterns.children.forEach((lan) => {
      const { radius, phase, baseY } = lan.userData;
      const ang = tNow * 0.45 + phase;
      lan.position.set(Math.cos(ang) * radius, baseY + Math.sin(tNow * 1.8 + phase) * 7, Math.sin(ang) * radius * 0.5);
      lan.rotation.z = Math.sin(tNow * 1.5 + phase) * 0.08;
    });
  }
  if (heatHaze) {
    heatHaze.children.forEach((rib) => {
      const ph = rib.userData.phase || 0;
      rib.position.y = 14 + ((tNow * 12 + ph * 6) % 26);
      rib.rotation.z = Math.sin(tNow * 5 + ph) * 0.14;
    });
  }
  if (humidClouds) {
    humidClouds.children.forEach((puff) => {
      const ph = puff.userData.phase || 0;
      puff.position.x = (puff.userData.baseX ?? 0) + Math.sin(tNow * 0.85 + ph) * 8;
    });
  }
}

function emitWeatherParticlesAndReactions(
  summary: ResolvedWeatherSummary,
  delta: number,
  s: number,
  tNow: number,
  emitParticle: WeatherParticleEmitter,
  emitRipple: WeatherRippleEmitter
) {
  if (!appState.showWeatherParticles) {
    return;
  }
  const anchorX = weatherFollowInit ? weatherFollowX : appState.posX;
  const anchorY = weatherFollowInit ? weatherFollowY : appState.posY - 168 * s;
  const { precip, season, timeOfDay, isHumidMist, isBlazingHot, tempC } = summary;
  // 4-Direction Weather Wind from physics_core_3d (North->Down, East->Left, South->Up, West->Right)
  const screenWind = sampleScreenWeatherWind(0.5);
  const windVx = screenWind.windVxMps * 2.1;
  // Particle system uses +vy = UP, while screenWind.windVyMps uses +Y = DOWN
  const windVyParticle = -screenWind.windVyMps * 1.65;
  // Dịch điểm sinh hạt về phía đón gió để hạt rơi/bay quét chuẩn ngang qua vịt thay vì rơi lệch!
  const upwindShiftX = -windVx * 9.5 * s;
  const upwindShiftY = windVyParticle * 5.0 * s;

  // 1. Precipitation Particles (Hail / Snow / Rain / Drizzle) — đồng bộ 100% với vector gió 4 hướng!
  if (precip !== 'none') {
    const rate = precip === 'rain' ? 22 : precip === 'hail' ? 18 : precip === 'drizzle' ? 14 : 9;
    if (Math.random() < delta * rate) {
      const px = anchorX + upwindShiftX + (Math.random() - 0.5) * 68 * s;
      const py = anchorY + 12 * s + upwindShiftY;

      if (precip === 'hail') {
        emitParticle({
          x: px,
          y: py,
          z: 22,
          vx: windVx * 0.75,
          vy: -9.5 + windVyParticle * 0.45,
          colorHex: Math.random() < 0.5 ? 0xe0f2fe : 0x7dd3fc,
          opacity: 0.94,
          scale: 0.92,
          maxLife: 0.42,
        });
        if (Math.random() < 0.28) {
          emitRipple(appState.posX + (Math.random() - 0.5) * 56 * s, appState.posY - 3 * s, 0xe0f2fe, 0.7);
        }
      } else if (precip === 'snow') {
        emitParticle({
          x: px,
          y: py,
          z: 22,
          vx: windVx * 0.9 + Math.sin(tNow * 3.5 + px) * 0.45,
          vy: -1.9 - Math.random() * 0.6 + windVyParticle * 0.75,
          colorHex: Math.random() < 0.6 ? 0xf8fafc : 0xe0f2fe,
          opacity: 0.9,
          scale: 0.82,
          maxLife: 1.5,
        });
      } else {
        const heavy = precip === 'rain';
        emitParticle({
          x: px,
          y: py,
          z: 22,
          vx: windVx * 0.95,
          vy: (heavy ? -7.2 : -5.6) + windVyParticle * 0.6,
          colorHex: heavy ? 0x38bdf8 : 0x7dd3fc,
          opacity: heavy ? 0.88 : 0.74,
          scale: heavy ? 0.62 : 0.48,
          maxLife: 0.52,
        });
        if (Math.random() < (heavy ? 0.24 : 0.12)) {
          emitRipple(appState.posX + (Math.random() - 0.5) * 58 * s, appState.posY - 2 * s, 0x38bdf8, 0.65);
        }
      }
    }
  }

  // 3. Northern Humid Mist ("Nồm ẩm") low motes
  if (isHumidMist && Math.random() < delta * 6.5) {
    emitParticle({
      x: appState.posX + upwindShiftX * 0.5 + (Math.random() - 0.5) * 86 * s,
      y: appState.posY - (8 + Math.random() * 44) * s,
      z: 18,
      vx: windVx * 0.45 + (Math.random() - 0.5) * 0.35,
      vy: 0.35 + Math.random() * 0.35 + windVyParticle * 0.35,
      colorHex: 0xcbd5e1,
      opacity: 0.52,
      scale: 0.85,
      maxLife: 1.35,
    });
  }

  // 4. Seasonal Ambient Particles (đồng bộ hoàn toàn cùng hướng gió 4 hướng!)
  const ambientProb = isBlazingHot ? delta * 8.5 : delta * 4.8;
  if (Math.random() < ambientProb) {
    if (season === 'spring') {
      emitParticle({
        x: appState.posX + upwindShiftX + (Math.random() - 0.5) * 110 * s,
        y: appState.posY - (125 + Math.random() * 45) * s + upwindShiftY,
        z: 24,
        vx: windVx * 0.9 + (Math.random() - 0.5) * 0.5,
        vy: -1.1 - Math.random() * 0.5 + windVyParticle * 0.75,
        colorHex: Math.random() < 0.6 ? 0xf9a8d4 : 0xfde047,
        opacity: 0.88,
        scale: 0.66,
        maxLife: 1.45,
      });
    } else if (season === 'summer') {
      if (timeOfDay === 'night') {
        emitParticle({
          x: appState.posX + (Math.random() - 0.5) * 105 * s,
          y: appState.posY - (25 + Math.random() * 110) * s,
          z: 24,
          vx: windVx * 0.35 + (Math.random() - 0.5) * 0.6,
          vy: 0.4 + Math.random() * 0.5 + windVyParticle * 0.25,
          colorHex: 0xbef264,
          opacity: 0.92,
          scale: 0.58,
          maxLife: 1.25,
        });
      } else if (isBlazingHot) {
        emitParticle({
          x: appState.posX + (Math.random() - 0.5) * 72 * s,
          y: appState.posY - (12 + Math.random() * 68) * s,
          z: 22,
          vx: windVx * 0.4 + (Math.random() - 0.5) * 0.5,
          vy: 1.5 + Math.random() * 1.2 + windVyParticle * 0.35,
          colorHex: Math.random() < 0.5 ? 0xf97316 : 0xfacc15,
          opacity: 0.78,
          scale: 0.56,
          maxLife: 0.75,
        });
      }
    } else if (season === 'autumn') {
      const leafCols = [0xef4444, 0xf97316, 0xfacc15];
      emitParticle({
        x: appState.posX + upwindShiftX + (Math.random() - 0.5) * 115 * s,
        y: appState.posY - (125 + Math.random() * 45) * s + upwindShiftY,
        z: 24,
        vx: windVx * 0.95 + Math.sin(tNow * 3) * 0.5,
        vy: -1.4 - Math.random() * 0.5 + windVyParticle * 0.75,
        colorHex: leafCols[Math.floor(Math.random() * leafCols.length)],
        opacity: 0.9,
        scale: 0.74,
        maxLife: 1.45,
      });
    } else if (season === 'winter') {
      emitParticle({
        x: appState.posX + upwindShiftX + (Math.random() - 0.5) * 95 * s,
        y: appState.posY - (35 + Math.random() * 115) * s + upwindShiftY,
        z: 22,
        vx: windVx * 0.85,
        vy: -0.9 - Math.random() * 0.45 + windVyParticle * 0.75,
        colorHex: 0xbae6fd,
        opacity: 0.82,
        scale: 0.58,
        maxLife: 1.2,
      });
    }
  }

  // Sweat bead when blazing hot & idle
  if (isBlazingHot && appState.state === 'IDLE' && Math.random() < delta * 1.2) {
    emitParticle({
      x: appState.posX + (appState.walkDir >= 0 ? 18 : -18) * s,
      y: appState.posY - 122 * s,
      z: 28,
      vx: (appState.walkDir >= 0 ? 0.5 : -0.5),
      vy: -2.2,
      colorHex: 0x38bdf8,
      opacity: 0.9,
      scale: 0.52,
      maxLife: 0.48,
    });
  }

  // 5. Cold White Breath Mist from Duck Beak (<= 15°C)
  breathMistCooldown -= delta;
  if (tempC <= 15 && breathMistCooldown <= 0 && appState.state !== 'SLEEP') {
    breathMistCooldown = 2.1;
    const dir = appState.walkDir >= 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      emitParticle({
        x: appState.posX + dir * (22 + i * 4) * s,
        y: appState.posY - (104 + i * 2) * s,
        z: 28,
        vx: dir * (1.2 + i * 0.25),
        vy: 0.65 + i * 0.15,
        colorHex: 0xf1f5f9,
        opacity: 0.62,
        scale: 0.68 + i * 0.12,
        maxLife: 0.72,
      });
    }
  }
}

export function getWeatherSkyHitboxRect(): { x: number; y: number; w: number; h: number } | null {
  if (!weatherSkyHitRect || !weatherPropGroup || !weatherPropGroup.visible) return null;
  return {
    x: weatherSkyHitRect.x,
    y: weatherSkyHitRect.y,
    w: weatherSkyHitRect.w,
    h: weatherSkyHitRect.h,
  };
}

export function getWeatherSkyHitboxSig(): string {
  if (!weatherSkyHitRect || !weatherPropGroup || !weatherPropGroup.visible) return '';
  return `${Math.round(weatherSkyHitRect.x / 6)},${Math.round(weatherSkyHitRect.y / 6)},${Math.round(weatherSkyHitRect.w / 6)},${Math.round(weatherSkyHitRect.h / 6)}`;
}

export function setWeatherSkyHovered(hovered: boolean): void {
  weatherSkyHovered = hovered;
}

export function triggerWeatherSkyClickPulse(): void {
  weatherSkyPulseTimer = 0.28;
}

export function hitTestWeatherSkyProp(
  clientX: number,
  clientY: number,
  isTouchLike = false
): { x: number; y: number } | null {
  if (
    !weatherPropGroup ||
    !weatherPropGroup.visible ||
    !weatherRefs ||
    !weatherRefs.skyAnchor.visible ||
    !weatherSkyHitRect ||
    skyClickableObjects.length === 0
  ) {
    return null;
  }

  const extra = isTouchLike ? 14 : 4;
  if (
    clientX < weatherSkyHitRect.x - extra ||
    clientX > weatherSkyHitRect.x + weatherSkyHitRect.w + extra ||
    clientY < weatherSkyHitRect.y - extra ||
    clientY > weatherSkyHitRect.y + weatherSkyHitRect.h + extra
  ) {
    return null;
  }

  const vp = getRenderViewport();
  if (
    vp.width > 0 &&
    vp.height > 0 &&
    clientX >= vp.left &&
    clientX <= vp.left + vp.width &&
    clientY >= vp.top &&
    clientY <= vp.top + vp.height
  ) {
    skyMouseNdc.x = ((clientX - vp.left) / vp.width) * 2 - 1;
    skyMouseNdc.y = -((clientY - vp.top) / vp.height) * 2 + 1;
    skyRaycaster.setFromCamera(skyMouseNdc, camera);
    const hits = skyRaycaster.intersectObjects(skyClickableObjects, true);
    if (hits.length > 0) {
      return { x: weatherSkyHitRect.cx, y: weatherSkyHitRect.cy };
    }
  }

  // Soft ellipse fallback so clicking gaps between sun rays or near cloud edges opens cleanly
  const rx = Math.max(12, weatherSkyHitRect.rx + (isTouchLike ? 12 : 0));
  const ry = Math.max(12, weatherSkyHitRect.ry + (isTouchLike ? 12 : 0));
  const nx = (clientX - weatherSkyHitRect.cx) / rx;
  const ny = (clientY - weatherSkyHitRect.cy) / ry;
  if (nx * nx + ny * ny <= 1.0) {
    return { x: weatherSkyHitRect.cx, y: weatherSkyHitRect.cy };
  }
  return null;
}

export function getWeatherMascotHitboxRect(): { x: number; y: number; w: number; h: number } | null {
  if (!weatherMascotHitRect || !weatherPropGroup || !weatherPropGroup.visible) return null;
  return {
    x: weatherMascotHitRect.x,
    y: weatherMascotHitRect.y,
    w: weatherMascotHitRect.w,
    h: weatherMascotHitRect.h,
  };
}

export function getWeatherMascotHitboxSig(): string {
  if (!weatherMascotHitRect || !weatherPropGroup || !weatherPropGroup.visible) return '';
  return `${Math.round(weatherMascotHitRect.x / 6)},${Math.round(weatherMascotHitRect.y / 6)},${Math.round(weatherMascotHitRect.w / 6)},${Math.round(weatherMascotHitRect.h / 6)}`;
}

export function setWeatherMascotHovered(hovered: boolean): void {
  weatherMascotHovered = hovered;
}

export function triggerWeatherMascotClickPulse(): void {
  weatherMascotPulseTimer = 0.28;
}

export function hitTestWeatherMascotProp(
  clientX: number,
  clientY: number,
  isTouchLike = false
): { x: number; y: number } | null {
  if (
    !weatherPropGroup ||
    !weatherPropGroup.visible ||
    !weatherRefs ||
    !weatherRefs.mascotAnchor.visible ||
    !weatherMascotHitRect ||
    mascotClickableObjects.length === 0
  ) {
    return null;
  }

  const extra = isTouchLike ? 14 : 4;
  if (
    clientX < weatherMascotHitRect.x - extra ||
    clientX > weatherMascotHitRect.x + weatherMascotHitRect.w + extra ||
    clientY < weatherMascotHitRect.y - extra ||
    clientY > weatherMascotHitRect.y + weatherMascotHitRect.h + extra
  ) {
    return null;
  }

  const vp = getRenderViewport();
  if (
    vp.width > 0 &&
    vp.height > 0 &&
    clientX >= vp.left &&
    clientX <= vp.left + vp.width &&
    clientY >= vp.top &&
    clientY <= vp.top + vp.height
  ) {
    skyMouseNdc.x = ((clientX - vp.left) / vp.width) * 2 - 1;
    skyMouseNdc.y = -((clientY - vp.top) / vp.height) * 2 + 1;
    skyRaycaster.setFromCamera(skyMouseNdc, camera);
    const hits = skyRaycaster.intersectObjects(mascotClickableObjects, true);
    if (hits.length > 0) {
      return { x: weatherMascotHitRect.cx, y: weatherMascotHitRect.cy };
    }
  }

  const rx = Math.max(12, weatherMascotHitRect.rx + (isTouchLike ? 12 : 0));
  const ry = Math.max(12, weatherMascotHitRect.ry + (isTouchLike ? 12 : 0));
  const nx = (clientX - weatherMascotHitRect.cx) / rx;
  const ny = (clientY - weatherMascotHitRect.cy) / ry;
  if (nx * nx + ny * ny <= 1.0) {
    return { x: weatherMascotHitRect.cx, y: weatherMascotHitRect.cy };
  }
  return null;
}

// ============================================================================
// 6 Clean 3D Airflow Streamlines Around the Duck (minimal, crisp wind indicator)
// ============================================================================
const WIND_STREAM_COUNT = 6;
const WIND_STREAM_SEGS = 5; // 5 smooth curved segments + 2 tiny arrowhead wings per streamline

interface WindStreamLane {
  progress: number;
  lateral: number; // fixed symmetric lanes so lines never overlap or look cluttered
  depthZ: number;
  speedMul: number;
  phase: number;
}

const WIND_LANE_LAYOUT: ReadonlyArray<{ lat: number; z: number; initP: number; spd: number }> = [
  { lat: -0.88, z: 0.35, initP: -0.95, spd: 1.0 },
  { lat: -0.52, z: -0.45, initP: -0.25, spd: 0.94 },
  { lat: -0.18, z: 0.72, initP: 0.42, spd: 1.06 },
  { lat: 0.18, z: -0.68, initP: -0.58, spd: 0.96 },
  { lat: 0.52, z: 0.48, initP: 0.12, spd: 1.04 },
  { lat: 0.88, z: -0.32, initP: 0.76, spd: 0.98 },
];

let windStreamLines: THREE.LineSegments | null = null;
let windStreamLanes: WindStreamLane[] = [];

function disposeWindStreamField3D() {
  if (!windStreamLines) return;
  scene.remove(windStreamLines);
  windStreamLines.geometry.dispose();
  (windStreamLines.material as THREE.Material).dispose();
  windStreamLines = null;
  windStreamLanes = [];
}

function ensureWindStreamField3D() {
  if (windStreamLines) return;
  // Each streamline: WIND_STREAM_SEGS body segments + 2 arrowhead segments = 7 segments = 14 vertices
  const segsPerLine = WIND_STREAM_SEGS + 2;
  const totalVerts = WIND_STREAM_COUNT * segsPerLine * 2;
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  windStreamLines = new THREE.LineSegments(geo, mat);
  windStreamLines.frustumCulled = false;
  windStreamLines.renderOrder = 22;
  scene.add(windStreamLines);

  windStreamLanes = WIND_LANE_LAYOUT.map((cfg, idx) => ({
    progress: cfg.initP,
    lateral: cfg.lat,
    depthZ: cfg.z,
    speedMul: cfg.spd,
    phase: idx * 1.05,
  }));
}

function updateWindStreamField3D(delta: number, s: number, tNow: number) {
  if (!appState.showWindStreams) {
    if (windStreamLines) windStreamLines.visible = false;
    return;
  }
  const w = sampleScreenWeatherWind(0.5);
  const speed = w.speedMps;

  if (speed < 0.08) {
    if (windStreamLines) windStreamLines.visible = false;
    return;
  }

  ensureWindStreamField3D();
  if (!windStreamLines) return;
  windStreamLines.visible = true;

  // Pure 3D compass vector (no cross-axis skew so 45° NE -> SW, 135° SE -> NW, etc. keep exact horizontal-oblique angle!):
  const rawVx = w.windVxMps;
  const rawVy = -w.windVyMps; // Three.js +Y = UP, screen +Y = DOWN
  const rawVz = w.windVzMps;
  const mag = Math.max(0.05, Math.hypot(rawVx, rawVy, rawVz));
  const ux = rawVx / mag;
  const uy = rawVy / mag;
  const uz = rawVz / mag;

  // Orthonormal 3D basis (u, p1, p2) around the slanted 3D wind axis so 6 lanes wrap cleanly around the 3D duck
  const p1Len = Math.max(0.001, Math.hypot(-uy, ux));
  const p1x = -uy / p1Len;
  const p1y = ux / p1Len;
  const p1z = 0;
  // Cross product p2 = u x p1 (perpendicular depth lane)
  const p2x = uy * p1z - uz * p1y;
  const p2y = uz * p1x - ux * p1z;
  const p2z = ux * p1y - uy * p1x;

  const centerX = appState.posX;
  const centerY = -appState.posY + 66 * s;
  const centerZ = 18 * s;
  const fieldHalfLen = (118 + Math.min(54, speed * 18)) * s;
  const fieldHalfLat = 76 * s;
  const fieldHalfDepth = 52 * s;
  const duckRadius = 42 * s;
  const streakLen = (36 + Math.min(56, speed * 18)) * s;
  const arrowSize = (5.5 + Math.min(3.5, speed * 1.1)) * s;

  // Clean strength color: sky blue (nhẹ) -> cyan (vừa) -> warm amber (mạnh)
  const spNorm = Math.min(1, speed / 3.2);
  const rHead = spNorm < 0.55 ? 0.34 : 0.34 + ((spNorm - 0.55) / 0.45) * 0.64;
  const gHead = spNorm < 0.55 ? 0.8 + (spNorm / 0.55) * 0.14 : 0.94 - ((spNorm - 0.55) / 0.45) * 0.22;
  const bHead = spNorm < 0.55 ? 0.98 : 0.98 - ((spNorm - 0.55) / 0.45) * 0.72;

  const mat = windStreamLines.material as THREE.LineBasicMaterial;
  mat.opacity = Math.min(0.86, 0.34 + spNorm * 0.52);

  const posAttr = windStreamLines.geometry.getAttribute('position') as THREE.BufferAttribute;
  const colAttr = windStreamLines.geometry.getAttribute('color') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;
  const colArr = colAttr.array as Float32Array;

  const advanceRate = (0.45 + Math.min(1.85, speed * 0.58)) * delta;

  const evalPoint = (lane: WindStreamLane, along: number, out: [number, number, number]): number => {
    const baseLat = lane.lateral * fieldHalfLat;
    const baseD = lane.depthZ * fieldHalfDepth;
    let dx = ux * along + p1x * baseLat + p2x * baseD;
    let dy = uy * along + p1y * baseLat + p2y * baseD;
    let dz = uz * along + p1z * baseLat + p2z * baseD;

    // Uốn nhẹ qua thân vịt 3D (bluff-body potential deflection) + gợn sóng êm
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < (duckRadius * 2.5) * (duckRadius * 2.5) && distSq > 4) {
      const dist = Math.sqrt(distSq);
      const deflect = Math.pow(duckRadius / Math.max(duckRadius * 0.95, dist), 2.2) * 0.48;
      const latSign = baseLat >= 0 ? 1 : -1;
      dx += p1x * latSign * duckRadius * deflect;
      dy += p1y * latSign * duckRadius * deflect;
      dz += p2z * (baseD >= 0 ? 1 : -1) * duckRadius * deflect * 0.45;
    }
    const wave = Math.sin(along * 0.045 - tNow * (4.2 + speed * 2.2) + lane.phase) * 4.2 * s;
    dx += p1x * wave;
    dy += p1y * wave;

    out[0] = centerX + dx;
    out[1] = centerY + dy;
    out[2] = centerZ + dz;
    // Depth brightness: dòng ở phía trước vịt (+Z) sáng rõ hơn, dòng đi sau lưng vịt (-Z) dịu lại tạo chiều sâu 3D thật!
    return Math.max(0.45, Math.min(1.0, 0.76 + (dz / (110 * s)) * 0.28));
  };

  let vIdx = 0;
  const pA: [number, number, number] = [0, 0, 0];
  const pB: [number, number, number] = [0, 0, 0];
  const headPt: [number, number, number] = [0, 0, 0];
  let headDepthBright = 1.0;

  for (let i = 0; i < WIND_STREAM_COUNT; i++) {
    const lane = windStreamLanes[i];
    lane.progress += advanceRate * lane.speedMul;
    if (lane.progress > 1.15) lane.progress -= 2.3;

    const headAlong = lane.progress * fieldHalfLen;
    const edgeFade = Math.max(0, 1.0 - Math.pow(Math.abs(lane.progress) / 1.12, 2.2));

    for (let seg = 0; seg < WIND_STREAM_SEGS; seg++) {
      const t0 = seg / WIND_STREAM_SEGS;
      const t1 = (seg + 1) / WIND_STREAM_SEGS;
      const d0 = evalPoint(lane, headAlong - t0 * streakLen, pA);
      const d1 = evalPoint(lane, headAlong - t1 * streakLen, pB);
      if (seg === 0) {
        headPt[0] = pA[0];
        headPt[1] = pA[1];
        headPt[2] = pA[2];
        headDepthBright = d0;
      }

      const fade0 = (1.0 - t0 * 0.88) * edgeFade * d0;
      const fade1 = (1.0 - t1 * 0.88) * edgeFade * d1;

      posArr[vIdx * 3] = pA[0];
      posArr[vIdx * 3 + 1] = pA[1];
      posArr[vIdx * 3 + 2] = pA[2];
      colArr[vIdx * 3] = rHead * fade0;
      colArr[vIdx * 3 + 1] = gHead * fade0;
      colArr[vIdx * 3 + 2] = bHead * fade0;
      vIdx++;

      posArr[vIdx * 3] = pB[0];
      posArr[vIdx * 3 + 1] = pB[1];
      posArr[vIdx * 3 + 2] = pB[2];
      colArr[vIdx * 3] = rHead * fade1;
      colArr[vIdx * 3 + 1] = gHead * fade1;
      colArr[vIdx * 3 + 2] = bHead * fade1;
      vIdx++;
    }

    // Mũi tên 3D sắc nét ở đầu mỗi dòng khí hướng đúng theo vector xiên 3D (ux, uy, uz)!
    const xyMag = Math.max(0.15, Math.hypot(ux, uy));
    const ux2 = ux / xyMag;
    const uy2 = uy / xyMag;
    for (const side of [-1, 1]) {
      const tipBackX = headPt[0] - ux2 * arrowSize + p1x * side * arrowSize * 0.56;
      const tipBackY = headPt[1] - uy2 * arrowSize + p1y * side * arrowSize * 0.56;
      const tipBackZ = headPt[2] - uz * arrowSize * 0.5;

      posArr[vIdx * 3] = headPt[0];
      posArr[vIdx * 3 + 1] = headPt[1];
      posArr[vIdx * 3 + 2] = headPt[2];
      colArr[vIdx * 3] = rHead * edgeFade * headDepthBright;
      colArr[vIdx * 3 + 1] = gHead * edgeFade * headDepthBright;
      colArr[vIdx * 3 + 2] = bHead * edgeFade * headDepthBright;
      vIdx++;

      posArr[vIdx * 3] = tipBackX;
      posArr[vIdx * 3 + 1] = tipBackY;
      posArr[vIdx * 3 + 2] = tipBackZ;
      colArr[vIdx * 3] = rHead * edgeFade * headDepthBright * 0.65;
      colArr[vIdx * 3 + 1] = gHead * edgeFade * headDepthBright * 0.65;
      colArr[vIdx * 3 + 2] = bHead * edgeFade * headDepthBright * 0.65;
      vIdx++;
    }
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
}

export function updateWeather3D(
  delta: number,
  s: number,
  emitParticle: WeatherParticleEmitter,
  emitRipple: WeatherRippleEmitter
) {
  if (appState.weatherRainbowTimer > 0) {
    appState.weatherRainbowTimer = Math.max(0, appState.weatherRainbowTimer - delta);
  }
  const summary = getResolvedWeatherSummary();
  ensureWeatherSceneProps(summary);

  const tNow = performance.now() * 0.001;
  animateWeatherMeshes(summary, delta, s, tNow, emitParticle);
  emitWeatherParticlesAndReactions(summary, delta, s, tNow, emitParticle, emitRipple);
  updateWindStreamField3D(delta, s, tNow);
}
