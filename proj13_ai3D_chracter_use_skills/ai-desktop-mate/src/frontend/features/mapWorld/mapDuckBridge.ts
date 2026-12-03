import * as THREE from 'three';
import { appState } from '../../../core/state';
import { rigRoot } from '../../../characters/characterRig';
import { applyVrmScaleAndOffset, applyGlbScaleAndOffset } from '../../../characters/vrmManager';
import { showJetpack, spawnDriftSmoke, spawnParticles, spawnShockwave } from '../../../core/particles';
import { previewClip } from '../../../core/animationBinder';
import { playSuccessChimeSound } from '../../../core/soundFx';
import {
  computeBearingDeg,
  haversineDistanceMeters,
  lerpAngleDeg,
  type DuckTravelStyle,
} from './mapData';

export type MapWindowKind = 'map2d' | 'map3d' | 'globe' | 'fpv';

export interface MapScreenBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MapCameraProjectionContext {
  bounds: MapScreenBounds;
  zoom: number;
  bearing: number;
  pitch: number;
  project: (lng: number, lat: number) => { x: number; y: number } | null;
}

export interface MapInfiltrationState {
  active: boolean;
  windowId: MapWindowKind | null;
  bounds: MapScreenBounds | null;
  zoom: number;
  cameraBearing: number;
  cameraPitch: number;
  autoScaleByZoom: boolean;
  manualScale: number;
  autoRoamInMap: boolean;
  chaseCamera: boolean;
  flyWithRocket: boolean;
  travelStyle: DuckTravelStyle;
  routeFollowing: boolean;
  wasdDriving: boolean;
  duckGeo: { lng: number; lat: number } | null;
  duckHeadingDeg: number;
  targetGeo: { lng: number; lat: number } | null;
  altitudeM: number;
  speedMps: number;
  boostActive: boolean;
}

export interface MapDuckLayerSnapshot {
  active: boolean;
  windowId: MapWindowKind | null;
  lng: number;
  lat: number;
  headingDeg: number;
  altitudeM: number;
  speedMps: number;
  steerInput: number;
  travelStyle: DuckTravelStyle;
  scaleFactor: number;
}

export interface MapDuckPose3D {
  active: boolean;
  yawRad: number;
  pitchRad: number;
  rollRad: number;
  visibleInViewport: boolean;
}

const mapState: MapInfiltrationState = {
  active: false,
  windowId: null,
  bounds: null,
  zoom: 15.8,
  cameraBearing: 0,
  cameraPitch: 0,
  autoScaleByZoom: true,
  manualScale: 0.72,
  autoRoamInMap: false,
  chaseCamera: true,
  flyWithRocket: false,
  travelStyle: 'walk',
  routeFollowing: false,
  wasdDriving: false,
  duckGeo: null,
  duckHeadingDeg: 0,
  targetGeo: null,
  altitudeM: 0,
  speedMps: 0,
  boostActive: false,
};

let savedDesktopScale = 1.0;
let roamWaitTimer = 0;
let roamNextDelay = 5.5;
let jetSmokeTimer = 0;
let steerBankInput = 0; // -1 trái, +1 phải khi lái WASD
let currentSpeedMps = 0;
let duckVelZ = 0;
let manualFlightOffsetM = 0;
let currentProjectedVisible = true;
let activeProjector: MapCameraProjectionContext['project'] | null = null;
let buildingChecker: ((lng: number, lat: number) => boolean) | null = null;
let speakCb: ((msg: string) => void) | null = null;
let geoBroadcastCb: ((lng: number, lat: number, headingDeg: number, speedMps: number) => void) | null =
  null;
const listeners = new Set<(state: Readonly<MapInfiltrationState>) => void>();

function applyCanvasClipToMapBounds(bounds: MapScreenBounds | null, active: boolean) {
  const canvasEl = document.getElementById('canvas-container');
  if (!canvasEl) return;
  // Chi clip overlay khi dung Globe 3D; tren Map 2D / 3D nhan vat da nam truc tiep trong WebGL MapLibre
  if (!active || !bounds || mapState.windowId !== 'globe') {
    canvasEl.style.clipPath = '';
    return;
  }
  const vw = Math.max(320, window.innerWidth || 1920);
  const vh = Math.max(240, window.innerHeight || 1080);
  const top = Math.max(0, Math.round(bounds.top));
  const left = Math.max(0, Math.round(bounds.left));
  const right = Math.max(0, Math.round(vw - (bounds.left + bounds.width)));
  const bottom = Math.max(0, Math.round(vh - (bounds.top + bounds.height)));
  canvasEl.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round 0px 0px 14px 14px)`;
}

function notifyListeners() {
  const snap: Readonly<MapInfiltrationState> = {
    ...mapState,
    bounds: mapState.bounds ? { ...mapState.bounds } : null,
    duckGeo: mapState.duckGeo ? { ...mapState.duckGeo } : null,
    targetGeo: mapState.targetGeo ? { ...mapState.targetGeo } : null,
  };
  listeners.forEach((fn) => fn(snap));
}

function speak(msg: string) {
  if (speakCb) speakCb(msg);
}

export function registerMapDuckSpeakCallback(cb: (msg: string) => void) {
  speakCb = cb;
}

export function registerMapDuckGeoSyncCallback(
  cb: ((lng: number, lat: number, headingDeg: number, speedMps: number) => void) | null
) {
  geoBroadcastCb = cb;
}

export function registerMapBuildingCollisionChecker(
  fn: ((lng: number, lat: number) => boolean) | null
) {
  buildingChecker = fn;
}

export function isPointInsideMapBuilding(lng: number, lat: number): boolean {
  if (!buildingChecker) return false;
  // Khi đang bay cao hoặc nhảy qua mái nhà (> 10m), không bị tường chặn
  if (mapState.altitudeM >= 10) return false;
  return buildingChecker(lng, lat);
}

/** Tính bước di chuyển có trượt mượt dọc tường tòa nhà 3D (Wall Sliding như game) */
export function resolveMapGeoStepWithWallSlide(
  curLng: number,
  curLat: number,
  nextLng: number,
  nextLat: number
): { lng: number; lat: number; blocked: boolean } {
  if (!isPointInsideMapBuilding(nextLng, nextLat)) {
    return { lng: nextLng, lat: nextLat, blocked: false };
  }
  // Thử trượt riêng theo trục Đông-Tây hoặc Bắc-Nam
  if (!isPointInsideMapBuilding(nextLng, curLat)) {
    return { lng: nextLng, lat: curLat, blocked: false };
  }
  if (!isPointInsideMapBuilding(curLng, nextLat)) {
    return { lng: curLng, lat: nextLat, blocked: false };
  }
  return { lng: curLng, lat: curLat, blocked: true };
}

export function triggerDuckMapJump() {
  if (!mapState.active) return;
  const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
  if (isFly) {
    manualFlightOffsetM = Math.min(180, manualFlightOffsetM + 18);
    return;
  }
  if (mapState.altitudeM <= 1.2) {
    duckVelZ = 22;
    appState.setExpression('surprised', 0.9);
    previewClip('hop');
  }
}

export function adjustDuckFlightAltitude(climbDir: -1 | 0 | 1, delta: number) {
  if (!mapState.active) return;
  const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
  if (!isFly) return;
  if (climbDir !== 0) {
    manualFlightOffsetM = THREE.MathUtils.clamp(
      manualFlightOffsetM + climbDir * 48 * delta,
      -10,
      190
    );
  }
}

export function getMapDuckLayerSnapshot(): MapDuckLayerSnapshot | null {
  if (!mapState.active || !mapState.duckGeo) return null;
  const scaleFactor = mapState.autoScaleByZoom
    ? THREE.MathUtils.clamp(1.0 + (15.8 - mapState.zoom) * 0.14, 0.72, 2.2)
    : THREE.MathUtils.clamp(mapState.manualScale * 1.35, 0.5, 2.6);
  return {
    active: true,
    windowId: mapState.windowId,
    lng: mapState.duckGeo.lng,
    lat: mapState.duckGeo.lat,
    headingDeg: mapState.duckHeadingDeg,
    altitudeM: mapState.altitudeM,
    speedMps: currentSpeedMps,
    steerInput: steerBankInput,
    travelStyle: mapState.travelStyle,
    scaleFactor,
  };
}

export function onMapInfiltrationChange(
  fn: (state: Readonly<MapInfiltrationState>) => void
): () => void {
  listeners.add(fn);
  fn({
    ...mapState,
    bounds: mapState.bounds ? { ...mapState.bounds } : null,
    duckGeo: mapState.duckGeo ? { ...mapState.duckGeo } : null,
    targetGeo: mapState.targetGeo ? { ...mapState.targetGeo } : null,
  });
  return () => listeners.delete(fn);
}

export function getMapInfiltrationState(): Readonly<MapInfiltrationState> {
  return mapState;
}

/** Tính tư thế 3D thực (yaw 360°, pitch nghiêng tới, roll nghiêng cua) đồng bộ với góc máy MapLibre */
export function getMapDuckPose3D(): MapDuckPose3D {
  if (!mapState.active) {
    return { active: false, yawRad: 0, pitchRad: 0, rollRad: 0, visibleInViewport: true };
  }
  // Trong Three.js, rotation.y = 0 hướng về camera (+Z = Nam trên màn hình),
  // rotation.y = PI hướng vào trong màn hình (-Z = Bắc/tiến thẳng trên bản đồ).
  const relDeg = (((mapState.duckHeadingDeg - mapState.cameraBearing) % 360) + 360) % 360;
  let yawRad = Math.PI - (relDeg * Math.PI) / 180;
  while (yawRad > Math.PI) yawRad -= Math.PI * 2;
  while (yawRad < -Math.PI) yawRad += Math.PI * 2;

  const isMoving =
    mapState.wasdDriving ||
    mapState.routeFollowing ||
    mapState.targetGeo !== null ||
    Math.abs(currentSpeedMps) > 0.5;
  const isFlying = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
  const pitchRad = isMoving ? (isFlying ? 0.24 : 0.1) : 0.0;
  const rollRad = THREE.MathUtils.clamp(-steerBankInput * (isFlying ? 0.34 : 0.16), -0.38, 0.38);

  return {
    active: true,
    yawRad,
    pitchRad,
    rollRad,
    // Khi o Map 2D / Map 3D, Duck duoc render truc tiep ben trong WebGL của MapLibre (CustomLayer)
    // de an sau toa nha that; chi dung overlay tren Globe 3D hoac khi dang fallback.
    visibleInViewport: currentProjectedVisible && mapState.windowId === 'globe',
  };
}

export function computeDesiredDuckScaleForMap(): number {
  if (!mapState.autoScaleByZoom) {
    return THREE.MathUtils.clamp(mapState.manualScale, 0.26, 2.0);
  }
  if (mapState.windowId === 'globe') {
    return THREE.MathUtils.clamp(0.36 + (mapState.zoom - 1.5) * 0.06, 0.32, 1.35);
  }
  // Tỷ lệ khớp mượt với các tòa nhà 3D ở zoom 13..19
  const base = 0.28 + (mapState.zoom - 11.5) * 0.072;
  const pitchBoost = mapState.cameraPitch > 30 ? 1.08 : 0.96;
  return THREE.MathUtils.clamp(base * pitchBoost, 0.3, 1.45);
}

function applyScaleToActiveModel(nextScale: number) {
  appState.modelScale = nextScale;
  if (rigRoot && !appState.currentVrm && !appState.currentGlbScene) {
    rigRoot.scale.setScalar(nextScale);
  }
  if (appState.currentVrm) {
    applyVrmScaleAndOffset(appState.currentVrm);
  }
  if (appState.currentGlbScene) {
    applyGlbScaleAndOffset(appState.currentGlbScene);
  }
}

function syncDuckScreenPositionFromGeo(): boolean {
  if (!mapState.active || !mapState.bounds || !mapState.duckGeo) return false;
  const b = mapState.bounds;
  if (activeProjector) {
    try {
      const pt = activeProjector(mapState.duckGeo.lng, mapState.duckGeo.lat);
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        const sx = b.left + pt.x;
        const sy = b.top + pt.y;
        const margin = 90;
        currentProjectedVisible =
          pt.x >= -margin && pt.x <= b.width + margin && pt.y >= -margin && pt.y <= b.height + margin;
        appState.posX = sx;
        appState.posY = sy;
        return true;
      }
    } catch {
      // ignore during map style reload
    }
  }
  appState.posX = b.left + b.width * 0.5;
  appState.posY = b.top + b.height * 0.56;
  currentProjectedVisible = true;
  return false;
}

export function enterMapInfiltration(
  windowId: MapWindowKind,
  bounds: MapScreenBounds,
  zoom: number,
  initialLngLat?: { lng: number; lat: number },
  cameraMeta?: { bearing?: number; pitch?: number; project?: MapCameraProjectionContext['project'] }
) {
  if (!mapState.active) {
    savedDesktopScale = appState.modelScale || 1.0;
  }
  mapState.active = true;
  mapState.windowId = windowId;
  mapState.bounds = { ...bounds };
  mapState.zoom = zoom;
  mapState.cameraBearing = cameraMeta?.bearing ?? 0;
  mapState.cameraPitch = cameraMeta?.pitch ?? 0;
  activeProjector = cameraMeta?.project ?? null;
  mapState.targetGeo = null;
  mapState.duckGeo = initialLngLat ? { ...initialLngLat } : mapState.duckGeo;
  mapState.duckHeadingDeg = cameraMeta?.bearing ?? mapState.duckHeadingDeg;
  roamWaitTimer = 0;
  steerBankInput = 0;
  currentSpeedMps = 0;

  appState.attachedWindowHwnd = null;
  appState.activeWindowTask = null;
  appState.duckCrouchRoll = false;
  appState.velX = 0;
  appState.velY = 0;

  appState.isMapInfiltrationActive = true;
  document.body.classList.add('duck-map-infiltration');
  applyCanvasClipToMapBounds(bounds, true);

  syncDuckScreenPositionFromGeo();
  applyScaleToActiveModel(computeDesiredDuckScaleForMap());

  showJetpack(windowId === 'globe' && mapState.travelStyle === 'ironman');
  appState.setState('IDLE');
  appState.setExpression('happy', 3.2);
  spawnParticles(appState.posX, appState.posY - 40 * appState.modelScale, 16, 0x38bdf8);
  spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
  previewClip('hop');

  const labels: Record<MapWindowKind, string> = {
    map2d: 'Bản Đồ 2D',
    map3d: 'Bản Đồ 3D Buildings',
    globe: 'Quả Địa Cầu 3D',
    fpv: 'Góc Nhìn Thứ Nhất (FPV)',
  };
  const controlHint =
    windowId === 'map3d'
      ? 'W/S: Tiến-Lùi, A/D: Rẽ trái-phải (Shift tăng tốc), hoặc click lên phố!'
      : 'WASD / Mũi tên để di chuyển hoặc click lên bản đồ!';
  speak(`[MAP MODE] MicroDuck đã nhập vào ${labels[windowId]}! ${controlHint}`);
  notifyListeners();
}

export function exitMapInfiltration(announce = true) {
  if (!mapState.active) return;
  mapState.active = false;
  mapState.windowId = null;
  mapState.targetGeo = null;
  mapState.routeFollowing = false;
  mapState.wasdDriving = false;
  mapState.altitudeM = 0;
  mapState.speedMps = 0;
  mapState.boostActive = false;
  duckVelZ = 0;
  manualFlightOffsetM = 0;
  activeProjector = null;
  buildingChecker = null;
  steerBankInput = 0;
  currentSpeedMps = 0;
  currentProjectedVisible = true;
  appState.isMapInfiltrationActive = false;
  document.body.classList.remove('duck-map-infiltration');
  applyCanvasClipToMapBounds(null, false);

  showJetpack(false);
  appState.avatarGroup.visible = true;
  appState.avatarGroup.rotation.x = 0;
  applyScaleToActiveModel(savedDesktopScale || 1.0);
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('FALLING');
  appState.setExpression('happy', 2.4);
  spawnParticles(appState.posX, appState.posY - 70 * appState.modelScale, 12, 0xfbbf24);

  if (announce) {
    speak('[MAP MODE] MicroDuck đã thoát khỏi bản đồ và trở lại màn hình chính!');
  }
  notifyListeners();
}

export function updateMapWindowProjection(windowId: MapWindowKind, ctx: MapCameraProjectionContext) {
  if (!mapState.active || mapState.windowId !== windowId) return;
  mapState.bounds = { ...ctx.bounds };
  mapState.zoom = ctx.zoom;
  mapState.cameraBearing = ctx.bearing;
  mapState.cameraPitch = ctx.pitch;
  activeProjector = ctx.project;
  applyCanvasClipToMapBounds(ctx.bounds, true);
  if (appState.state !== 'DRAGGING') {
    syncDuckScreenPositionFromGeo();
  }
}

export function commandDuckMoveInMap(
  windowId: MapWindowKind,
  lng: number,
  lat: number,
  useRocket?: boolean
) {
  if (!mapState.active || mapState.windowId !== windowId || !mapState.bounds) return;
  if (!mapState.duckGeo) {
    mapState.duckGeo = { lng, lat };
  }
  mapState.targetGeo = { lng, lat };
  mapState.duckHeadingDeg = computeBearingDeg(mapState.duckGeo.lng, mapState.duckGeo.lat, lng, lat);
  if (typeof useRocket === 'boolean') {
    mapState.flyWithRocket = useRocket;
    mapState.travelStyle = useRocket ? 'ironman' : 'walk';
  }
  roamWaitTimer = 0;
  const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
  showJetpack(windowId === 'globe' && mapState.travelStyle === 'ironman');
  appState.setState(isFly ? 'FLYING_ROCKET' : 'WALKING');
  appState.setExpression('happy', 2.2);
  if (activeProjector) {
    try {
      const pt = activeProjector(lng, lat);
      if (pt) {
        spawnParticles(
          mapState.bounds.left + pt.x,
          mapState.bounds.top + pt.y,
          10,
          isFly ? 0xf97316 : 0x34d399
        );
      }
    } catch {
      // ignore
    }
  }
  notifyListeners();
}

export function setDuckMapScale(scale: number) {
  mapState.autoScaleByZoom = false;
  mapState.manualScale = THREE.MathUtils.clamp(scale, 0.26, 2.0);
  if (mapState.active) {
    applyScaleToActiveModel(mapState.manualScale);
  }
  notifyListeners();
}

export function setDuckMapAutoScale(enabled: boolean) {
  mapState.autoScaleByZoom = enabled;
  if (mapState.active) {
    applyScaleToActiveModel(computeDesiredDuckScaleForMap());
  }
  notifyListeners();
}

export function setDuckMapAutoRoam(enabled: boolean) {
  mapState.autoRoamInMap = enabled;
  roamWaitTimer = 0;
  notifyListeners();
}

export function setDuckMapChaseCamera(enabled: boolean) {
  mapState.chaseCamera = enabled;
  notifyListeners();
}

export function setDuckMapTravelStyle(style: DuckTravelStyle) {
  mapState.travelStyle = style;
  mapState.flyWithRocket = style === 'ironman' || style === 'santa';
  if (style === 'walk') {
    manualFlightOffsetM = 0;
  }
  if (mapState.active) {
    showJetpack(mapState.windowId === 'globe' && style === 'ironman');
    if (style === 'santa') {
      previewClip('hero_santa_sleigh');
    } else if (style === 'ironman') {
      previewClip('hero_ironman_snap');
    }
    if (mapState.routeFollowing || mapState.wasdDriving || mapState.targetGeo) {
      appState.setState(style === 'walk' ? 'WALKING' : 'FLYING_ROCKET');
    }
  }
  notifyListeners();
}

export function setDuckMapRouteMotion(
  active: boolean,
  lng?: number,
  lat?: number,
  headingDeg?: number,
  speedMps = 0
) {
  if (!mapState.active) return;
  mapState.routeFollowing = active;
  if (active) {
    mapState.targetGeo = null;
    if (typeof lng === 'number' && typeof lat === 'number') {
      mapState.duckGeo = { lng, lat };
    }
    if (typeof headingDeg === 'number') {
      mapState.duckHeadingDeg = ((headingDeg % 360) + 360) % 360;
    }
    currentSpeedMps = speedMps;
    steerBankInput = 0;
    syncDuckScreenPositionFromGeo();
    const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
    showJetpack(mapState.windowId === 'globe' && mapState.travelStyle === 'ironman');
    appState.setState(isFly ? 'FLYING_ROCKET' : 'WALKING');
  } else {
    currentSpeedMps = 0;
    steerBankInput = 0;
    showJetpack(false);
    appState.setState('IDLE');
  }
  notifyListeners();
}

export function setDuckMapWasdMotion(
  active: boolean,
  lng?: number,
  lat?: number,
  headingDeg?: number,
  speedMps = 0,
  steerInput = 0,
  boost = false
) {
  if (!mapState.active) return;
  mapState.wasdDriving = active;
  mapState.boostActive = active && boost;
  steerBankInput = steerInput;
  currentSpeedMps = speedMps;
  mapState.speedMps = speedMps;
  if (typeof lng === 'number' && typeof lat === 'number') {
    mapState.duckGeo = { lng, lat };
  }
  if (typeof headingDeg === 'number') {
    mapState.duckHeadingDeg = ((headingDeg % 360) + 360) % 360;
  }
  if (active) {
    mapState.targetGeo = null;
    syncDuckScreenPositionFromGeo();
    const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
    showJetpack(mapState.windowId === 'globe' && mapState.travelStyle === 'ironman');
    appState.setState(Math.abs(speedMps) > 0.6 ? (isFly ? 'FLYING_ROCKET' : 'WALKING') : 'IDLE');
  } else if (!mapState.routeFollowing && !mapState.targetGeo) {
    steerBankInput = 0;
    currentSpeedMps = 0;
    mapState.speedMps = 0;
    mapState.boostActive = false;
    showJetpack(false);
    appState.setState('IDLE');
  }
}

export function triggerDuckMapTreasureCollectFx(collectedCount: number, totalCount: number) {
  const s = appState.modelScale || 0.72;
  spawnParticles(appState.posX, appState.posY - 38 * s, 18, 0xfacc15);
  spawnShockwave(appState.posX, appState.posY, 0xfbbf24);
  playSuccessChimeSound();
  appState.setExpression('happy', 3.0);
  if (collectedCount >= totalCount) {
    spawnParticles(appState.posX, appState.posY - 56 * s, 28, 0x34d399);
    previewClip('hop');
    speak(`[MINI-GAME] Xuất sắc! Vịt đã nhặt đủ ${collectedCount}/${totalCount} ngôi sao kho báu trên phố!`);
  } else {
    speak(`[MINI-GAME] Đã nhặt kho báu (${collectedCount}/${totalCount})!`);
  }
}

/** Cập nhật chuyển động Vịt trong không gian địa lý thực của bản đồ */
export function stepDuckMapInfiltration(delta: number): boolean {
  if (!mapState.active || !mapState.bounds) return false;
  if (appState.state === 'DRAGGING') return false;

  const targetScale = computeDesiredDuckScaleForMap();
  if (Math.abs(appState.modelScale - targetScale) > 0.003) {
    const lerped = appState.modelScale + (targetScale - appState.modelScale) * Math.min(1, delta * 8);
    applyScaleToActiveModel(lerped);
  }

  // Mô phỏng trọng lực nhảy (Space) & độ cao bay mượt trong không gian 3D
  const baseAlt =
    mapState.travelStyle === 'ironman'
      ? Math.max(2, 14 + manualFlightOffsetM)
      : mapState.travelStyle === 'santa'
        ? Math.max(2, 9 + manualFlightOffsetM)
        : 0;
  if (mapState.altitudeM > baseAlt || duckVelZ > 0) {
    duckVelZ -= 42 * delta;
    mapState.altitudeM += duckVelZ * delta;
    if (mapState.altitudeM <= baseAlt) {
      mapState.altitudeM = baseAlt;
      duckVelZ = 0;
    }
  } else {
    mapState.altitudeM += (baseAlt - mapState.altitudeM) * Math.min(1, delta * 6);
  }
  mapState.speedMps = currentSpeedMps;

  // Luôn khóa vị trí hiển thị của Vịt đúng với map.project([duckGeo.lng, duckGeo.lat])
  syncDuckScreenPositionFromGeo();

  const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';

  if (mapState.routeFollowing || mapState.wasdDriving) {
    if (isFly && Math.abs(currentSpeedMps) > 1.0 && mapState.windowId === 'globe') {
      jetSmokeTimer += delta;
      if (jetSmokeTimer > 0.085) {
        jetSmokeTimer = 0;
        spawnDriftSmoke(appState.posX, appState.posY - 10 * appState.modelScale, -appState.walkDir);
      }
    }
    return true;
  }

  // Di chuyển tự nhiên theo tọa độ địa lý (khi click lên đường phố hoặc bật Tự dạo)
  if (mapState.targetGeo && mapState.duckGeo) {
    const distM = haversineDistanceMeters(
      mapState.duckGeo.lng,
      mapState.duckGeo.lat,
      mapState.targetGeo.lng,
      mapState.targetGeo.lat
    );
    const zoomScale = Math.max(0.6, Math.min(14, Math.pow(2, 15.8 - mapState.zoom)));
    const speedMps = (isFly ? 42 : 16) * zoomScale;

    if (distM <= Math.max(3.5, speedMps * delta)) {
      mapState.duckGeo = { ...mapState.targetGeo };
      mapState.targetGeo = null;
      currentSpeedMps = 0;
      steerBankInput = 0;
      syncDuckScreenPositionFromGeo();
      geoBroadcastCb?.(mapState.duckGeo.lng, mapState.duckGeo.lat, mapState.duckHeadingDeg, 0);
      showJetpack(false);
      appState.setState('IDLE');
      notifyListeners();
    } else {
      const targetBearing = computeBearingDeg(
        mapState.duckGeo.lng,
        mapState.duckGeo.lat,
        mapState.targetGeo.lng,
        mapState.targetGeo.lat
      );
      mapState.duckHeadingDeg = lerpAngleDeg(
        mapState.duckHeadingDeg,
        targetBearing,
        Math.min(1, delta * 9)
      );
      const stepM = speedMps * delta;
      const rad = (mapState.duckHeadingDeg * Math.PI) / 180;
      const cosLat = Math.max(0.2, Math.cos((mapState.duckGeo.lat * Math.PI) / 180));
      const candLat = Math.max(
        -84,
        Math.min(84, mapState.duckGeo.lat + (Math.cos(rad) * stepM) / 111320)
      );
      const candLng =
        ((mapState.duckGeo.lng + (Math.sin(rad) * stepM) / (111320 * cosLat) + 180) % 360) - 180;
      const slid = resolveMapGeoStepWithWallSlide(
        mapState.duckGeo.lng,
        mapState.duckGeo.lat,
        candLng,
        candLat
      );
      mapState.duckGeo.lat = slid.lat;
      mapState.duckGeo.lng = slid.lng;
      currentSpeedMps = slid.blocked ? 0 : speedMps;

      syncDuckScreenPositionFromGeo();
      geoBroadcastCb?.(
        mapState.duckGeo.lng,
        mapState.duckGeo.lat,
        mapState.duckHeadingDeg,
        speedMps
      );

      if (isFly) {
        showJetpack(mapState.windowId === 'globe' && mapState.travelStyle === 'ironman');
        appState.setState('FLYING_ROCKET');
        if (mapState.windowId === 'globe') {
          jetSmokeTimer += delta;
          if (jetSmokeTimer > 0.09) {
            jetSmokeTimer = 0;
            spawnDriftSmoke(appState.posX, appState.posY - 10 * appState.modelScale, -appState.walkDir);
          }
        }
      } else {
        showJetpack(false);
        appState.setState('WALKING');
      }
    }
  } else if (mapState.autoRoamInMap && mapState.duckGeo) {
    roamWaitTimer += delta;
    if (roamWaitTimer >= roamNextDelay) {
      roamWaitTimer = 0;
      roamNextDelay = 4.2 + Math.random() * 4.5;
      const angle = Math.random() * Math.PI * 2;
      const roamRadiusM = 55 + Math.random() * 95;
      const cosLat = Math.max(0.2, Math.cos((mapState.duckGeo.lat * Math.PI) / 180));
      mapState.targetGeo = {
        lng: mapState.duckGeo.lng + (Math.sin(angle) * roamRadiusM) / (111320 * cosLat),
        lat: mapState.duckGeo.lat + (Math.cos(angle) * roamRadiusM) / 111320,
      };
      appState.setState(isFly ? 'FLYING_ROCKET' : 'WALKING');
    }
  }

  return true;
}
