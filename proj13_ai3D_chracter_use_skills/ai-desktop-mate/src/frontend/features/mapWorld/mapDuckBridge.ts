import * as THREE from 'three';
import { appState } from '../../../core/state';
import {
  createJumperCharacter,
  createOrionCharacter,
  isRealJumperMounted,
  isRealMicroDuckMounted,
  isRealOrionMounted,
  rigRoot,
  setMicroDuckRlMode,
  setMicroDuckRollersMode,
  triggerJumperAction,
  triggerRealMicroDuckSkill,
  triggerRealOrionSkill,
} from '../../../characters/characterRig';
import {
  isMicroDuckRlReady,
  preloadRlPolicy,
} from '../../../physics/microduckRlEngine';
import { initOrionIkEngine, isOrionIkReady } from '../../../physics/orionIkBridge';
import { initJumperRlEngine, isJumperRlReady } from '../../../physics/jumperRlBridge';
import { applyVrmScaleAndOffset, applyGlbScaleAndOffset } from '../../../characters/vrmManager';
import { showJetpack, spawnDriftSmoke, spawnParticles, spawnShockwave } from '../../../core/particles';
import { previewClip } from '../../../core/animationBinder';
import { playHeadbuttBonkSound, playSuccessChimeSound } from '../../../core/soundFx';
import {
  computeBearingDeg,
  haversineDistanceMeters,
  lerpAngleDeg,
  type DuckTravelStyle,
} from './mapData';
import type { MapBuildingCollider } from './mapBuildingCollider';
import {
  createEmptyArcadeSnapshot,
  createStartedArcadeState,
  stepArcadeGame,
  triggerArcadeShockwave,
  type ArcadeGameSnapshot,
} from './mapArcadeGame';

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

export type MapControlMode = 'camera' | 'steer';
export type MapRobotKind = 'microduck' | 'orion' | 'jumper';

export interface MapCheckpointGate {
  id: number;
  lng: number;
  lat: number;
  passed: boolean;
}

export interface MapRaceSnapshot {
  active: boolean;
  finished: boolean;
  checkpoints: MapCheckpointGate[];
  currentIdx: number;
  elapsedSec: number;
  bestSec: number | null;
  areaKey: string;
  nextDistM: number;
  nextBearingDeg: number;
  totalDistM: number;
  rank: 'S' | 'A' | 'B' | 'C' | null;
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
  controlMode: MapControlMode;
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
  wallCollisionEnabled: boolean;
  wallBlocked: boolean;
  onnxActive: boolean;
  activeRobot: MapRobotKind;
  rollersActive: boolean;
  race: MapRaceSnapshot;
  arcade: ArcadeGameSnapshot;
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
  boostActive: boolean;
  wallBlocked: boolean;
  onnxActive: boolean;
  activeRobot: MapRobotKind;
  travelStyle: DuckTravelStyle;
  scaleFactor: number;
  race: MapRaceSnapshot;
  arcade: ArcadeGameSnapshot;
}

export interface MapDuckPose3D {
  active: boolean;
  yawRad: number;
  pitchRad: number;
  rollRad: number;
  visibleInViewport: boolean;
}

const RACE_BEST_STORAGE_KEY = 'mate_map_race_best_v1';

function createEmptyRaceState(): MapRaceSnapshot {
  return {
    active: false,
    finished: false,
    checkpoints: [],
    currentIdx: 0,
    elapsedSec: 0,
    bestSec: null,
    areaKey: '',
    nextDistM: 0,
    nextBearingDeg: 0,
    totalDistM: 0,
    rank: null,
  };
}

function loadRaceBestSec(areaKey: string): number | null {
  try {
    const raw = localStorage.getItem(RACE_BEST_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = map[areaKey];
    return typeof val === 'number' && Number.isFinite(val) && val > 1 ? val : null;
  } catch {
    return null;
  }
}

function saveRaceBestSec(areaKey: string, sec: number) {
  try {
    const raw = localStorage.getItem(RACE_BEST_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[areaKey] = Number(sec.toFixed(2));
    localStorage.setItem(RACE_BEST_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const mapState: MapInfiltrationState = {
  active: false,
  windowId: null,
  bounds: null,
  zoom: 16.6,
  cameraBearing: 0,
  cameraPitch: 0,
  autoScaleByZoom: true,
  manualScale: 0.72,
  autoRoamInMap: false,
  chaseCamera: true,
  controlMode: 'camera',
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
  wallCollisionEnabled: true,
  wallBlocked: false,
  onnxActive: false,
  activeRobot: 'microduck',
  rollersActive: false,
  race: createEmptyRaceState(),
  arcade: createEmptyArcadeSnapshot(),
};

let savedDesktopScale = 1.0;
let roamWaitTimer = 0;
let roamNextDelay = 5.5;
let jetSmokeTimer = 0;
let steerBankInput = 0; // -1 trái, +1 phải khi lái WASD
let currentSpeedMps = 0;
let duckVelZ = 0;
let jumpWindupTimer = 0;
let jumpPendingVelZ = 0;
let wasAirborneInMap = false;
let gateBoostTimer = 0;
let manualFlightOffsetM = 0;
let wallBumpTimer = 0;
let wallStuckSec = 0;
let lastWallBonkMs = 0;
let raceNotifyAccumSec = 0;
let arcadeNotifyAccumSec = 0;
let currentProjectedVisible = true;
let activeProjector: MapCameraProjectionContext['project'] | null = null;
let buildingChecker: ((lng: number, lat: number) => boolean) | null = null;
let activeBuildingCollider: MapBuildingCollider | null = null;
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
    race: {
      ...mapState.race,
      checkpoints: mapState.race.checkpoints.map((c) => ({ ...c })),
    },
    arcade: {
      ...mapState.arcade,
      stars: mapState.arcade.stars.map((s) => ({ ...s })),
      powerups: mapState.arcade.powerups.map((p) => ({ ...p })),
      drones: mapState.arcade.drones.map((d) => ({ ...d })),
    },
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

function resolveActiveMapRobot(): MapRobotKind {
  if (appState.builtinModelType === 'orion') return 'orion';
  if (appState.builtinModelType === 'jumper') return 'jumper';
  return 'microduck';
}

function isActiveRobotPhysicsLive(): boolean {
  if (appState.currentVrm || appState.currentGlbScene) return false;
  if (appState.builtinModelType === 'orion') {
    return isRealOrionMounted() && isOrionIkReady();
  }
  if (appState.builtinModelType === 'jumper') {
    return isRealJumperMounted() && isJumperRlReady();
  }
  return (
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady()
  );
}

function isMicroDuckOnnxLive(): boolean {
  return isActiveRobotPhysicsLive();
}

export function setDuckMapControlMode(mode: MapControlMode) {
  mapState.controlMode = mode;
  notifyListeners();
  speak(
    mode === 'camera'
      ? '[MAP VIEW] Chế độ Theo Góc Nhìn: W/A/S/D đi đúng theo hướng màn hình hiện tại (kéo chuột xoay tự do).'
      : '[MAP VIEW] Chế độ Lái 3D: W/S tiến-lùi, A/D bẻ lái theo mũi nhân vật.'
  );
}

export function switchMapRobotCharacter(target: MapRobotKind) {
  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.builtinModelType = target;
  localStorage.setItem('mate_active_character_type', target);
  if (target === 'orion') {
    if (!isOrionIkReady()) {
      void initOrionIkEngine().then((ok) => {
        if (ok && appState.builtinModelType === 'orion') {
          createOrionCharacter();
          mapState.activeRobot = 'orion';
          mapState.onnxActive = isActiveRobotPhysicsLive();
          notifyListeners();
        }
      });
    } else {
      createOrionCharacter();
    }
    speak('[MAP ROBOT] Đã đưa Orion Robot Dog (4 chân IK) vào đường phố 3D!');
  } else if (target === 'jumper') {
    if (!isJumperRlReady()) {
      void initJumperRlEngine().then((ok) => {
        if (ok && appState.builtinModelType === 'jumper') {
          createJumperCharacter();
          mapState.activeRobot = 'jumper';
          mapState.onnxActive = isActiveRobotPhysicsLive();
          notifyListeners();
        }
      });
    } else {
      createJumperCharacter();
    }
    speak('[MAP ROBOT] Đã đưa Jumper Crab (6 chân ONNX 22-DoF) vào đường phố 3D!');
  } else {
    setMicroDuckRlMode(true);
    void preloadRlPolicy('velocity');
    void preloadRlPolicy('running');
    void preloadRlPolicy('stand');
    speak('[MAP ROBOT] Đã đưa MicroDuck MuJoCo ONNX vào đường phố 3D!');
  }
  mapState.activeRobot = target;
  mapState.rollersActive = target === 'microduck' && appState.microduckRollersMode;
  mapState.onnxActive = isActiveRobotPhysicsLive();
  window.dispatchEvent(new CustomEvent('duck-avatar-changed', { detail: { type: target } }));
  notifyListeners();
}

export function isMapArcadeTurboActive(): boolean {
  return gateBoostTimer > 0 || mapState.arcade.turboSec > 0;
}

export function startMapArcadeMode(mode: 'treasure' | 'escape', centerLng?: number, centerLat?: number) {
  stopMapCheckpointRace();
  const lng = centerLng ?? mapState.duckGeo?.lng ?? 105.8542;
  const lat = centerLat ?? mapState.duckGeo?.lat ?? 21.0285;
  const snapOpen = (sLng: number, sLat: number) => {
    if (activeBuildingCollider && mapState.wallCollisionEnabled) {
      const safe = activeBuildingCollider.findNearestOpenPoint(sLng, sLat, 3.0, 0);
      return { lng: safe.lng, lat: safe.lat };
    }
    return { lng: sLng, lat: sLat };
  };
  mapState.arcade = createStartedArcadeState(mode, lng, lat, snapOpen);
  arcadeNotifyAccumSec = 0;
  playSuccessChimeSound();
  speak(
    mode === 'treasure'
      ? '[ARCADE] Bắt đầu Săn Kho Báu Combo 60s! Nhặt sao liên tiếp để nhân x5 điểm + Hộp Nam Châm / Turbo!'
      : '[ARCADE] Bắt đầu Trốn Drone 3D! Lách tòa nhà, nhảy lên mái (Space) và bấm Q tung Sóng Xung Kích đẩy lùi Drone!'
  );
  notifyListeners();
}

export function stopMapArcadeMode() {
  if (mapState.arcade.mode === 'none') return;
  mapState.arcade = createEmptyArcadeSnapshot();
  notifyListeners();
}

export function triggerMapStreetSkill() {
  if (!mapState.active) return;

  // Khi đang chơi Arcade, phím Q tung thêm Sóng Xung Kích 3D đẩy lùi Drone & hút sao gần!
  if (mapState.arcade.active && mapState.duckGeo) {
    const res = triggerArcadeShockwave(mapState.arcade, mapState.duckGeo.lng, mapState.duckGeo.lat);
    spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
    if (res.stunnedDrones > 0 || res.grabbedStars > 0) {
      playSuccessChimeSound();
      const parts: string[] = [];
      if (res.stunnedDrones > 0) parts.push(`đẩy lùi ${res.stunnedDrones} Drone`);
      if (res.grabbedStars > 0) parts.push(`hút ${res.grabbedStars} sao`);
      mapState.arcade.statusBanner = `SÓNG XUNG KÍCH (Q): ${parts.join(' + ')}!`;
      notifyListeners();
    }
  }

  const robot = resolveActiveMapRobot();
  if (robot === 'orion') {
    if (!triggerRealOrionSkill('dance', 2.4)) {
      triggerRealOrionSkill('spin', 2.1);
    }
    speak('[MAP SKILL] Orion đang diễn điệu nhảy giữa phố!');
    return;
  }
  if (robot === 'jumper') {
    triggerJumperAction('dance_crab', 2.4);
    speak('[MAP SKILL] Jumper Crab đang nhảy điệu cua giữa ngã tư!');
    return;
  }
  // MicroDuck ONNX street stunt!
  if (!triggerRealMicroDuckSkill('backflip_circle', 2.1)) {
    previewClip('front_flip');
  }
  speak('[MAP SKILL] MicroDuck ONNX lộn ngược giữa phố!');
}

export async function toggleMapRollersBoost(): Promise<boolean> {
  if (!mapState.active) return false;
  if (resolveActiveMapRobot() !== 'microduck') {
    speak('[PATIN] Bánh xe Patin chỉ hỗ trợ cho MicroDuck ONNX.');
    return false;
  }
  const next = !appState.microduckRollersMode;
  const ok = await setMicroDuckRollersMode(next);
  mapState.rollersActive = appState.microduckRollersMode;
  notifyListeners();
  if (ok) {
    speak(
      next
        ? '[PATIN] Đã bật Bánh Xe Patin — tốc độ lướt phố tăng +45%!'
        : '[PATIN] Đã tắt Bánh Xe Patin — quay về chân phẳng.'
    );
  }
  return ok;
}

export function startMapCheckpointRace(
  gates: Array<{ lng: number; lat: number }>,
  areaKey: string,
  totalDistM: number
) {
  if (gates.length < 2) return;
  const checkpoints: MapCheckpointGate[] = gates.map((g, i) => ({
    id: i + 1,
    lng: g.lng,
    lat: g.lat,
    passed: false,
  }));
  const cur = mapState.duckGeo || gates[0];
  const nextDist = haversineDistanceMeters(cur.lng, cur.lat, checkpoints[0].lng, checkpoints[0].lat);
  const nextBearing = computeBearingDeg(cur.lng, cur.lat, checkpoints[0].lng, checkpoints[0].lat);
  mapState.arcade = createEmptyArcadeSnapshot();
  mapState.race = {
    active: true,
    finished: false,
    checkpoints,
    currentIdx: 0,
    elapsedSec: 0,
    bestSec: loadRaceBestSec(areaKey),
    areaKey,
    nextDistM: nextDist,
    nextBearingDeg: nextBearing,
    totalDistM,
    rank: null,
  };
  raceNotifyAccumSec = 0;
  playSuccessChimeSound();
  notifyListeners();
}

export function stopMapCheckpointRace() {
  if (!mapState.race.active && !mapState.race.finished) return;
  mapState.race = createEmptyRaceState();
  notifyListeners();
}

function updateCheckpointRaceProgress(lng: number, lat: number, dt: number) {
  const race = mapState.race;
  if (!race.active || race.finished) return;
  race.elapsedSec += dt;
  const target = race.checkpoints[race.currentIdx];
  if (!target) return;

  const dist = haversineDistanceMeters(lng, lat, target.lng, target.lat);
  race.nextDistM = dist;
  race.nextBearingDeg = computeBearingDeg(lng, lat, target.lng, target.lat);

  if (dist <= 22) {
    target.passed = true;
    race.currentIdx += 1;
    gateBoostTimer = 1.8; // Turbo Surge mỗi lần lao xuyên cổng!
    playSuccessChimeSound();
    const s = appState.modelScale || 0.72;
    spawnParticles(appState.posX, appState.posY - 36 * s, 20, 0x38bdf8);
    spawnShockwave(appState.posX, appState.posY, 0x34d399);

    if (race.currentIdx >= race.checkpoints.length) {
      race.finished = true;
      race.active = false;
      const finalSec = race.elapsedSec;
      const avgMps = race.totalDistM / Math.max(1, finalSec);
      race.rank = avgMps >= 22 ? 'S' : avgMps >= 15 ? 'A' : avgMps >= 10 ? 'B' : 'C';
      const isNewRecord = race.bestSec === null || finalSec < race.bestSec;
      if (isNewRecord) {
        race.bestSec = finalSec;
        saveRaceBestSec(race.areaKey, finalSec);
      }
      spawnParticles(appState.posX, appState.posY - 56 * s, 36, 0xfacc15);
      speak(
        `[CHECKPOINT RACE] Cán đích sau ${finalSec.toFixed(1)}s — Hạng ${race.rank}!${isNewRecord ? ' Kỷ lục cá nhân MỚI!' : ` (Kỷ lục: ${race.bestSec?.toFixed(1)}s)`}`
      );
      notifyListeners();
      return;
    } else {
      const nxt = race.checkpoints[race.currentIdx];
      race.nextDistM = haversineDistanceMeters(lng, lat, nxt.lng, nxt.lat);
      race.nextBearingDeg = computeBearingDeg(lng, lat, nxt.lng, nxt.lat);
      notifyListeners();
      return;
    }
  }

  raceNotifyAccumSec += dt;
  if (raceNotifyAccumSec >= 0.12) {
    raceNotifyAccumSec = 0;
    notifyListeners();
  }
}

function getDuckCollisionRadiusMeters(): number {
  const scaleFactor = mapState.autoScaleByZoom
    ? THREE.MathUtils.clamp(1.0 + (15.8 - mapState.zoom) * 0.12, 0.72, 2.0)
    : THREE.MathUtils.clamp(mapState.manualScale * 1.25, 0.5, 2.2);
  // Bán kính thân vịt khớp với kích thước hiển thị 3D trên bản đồ (~2.8m tại scale 1.0)
  return THREE.MathUtils.clamp(2.8 * scaleFactor, 2.0, 6.2);
}

export function registerMapBuildingCollisionChecker(
  fn: ((lng: number, lat: number) => boolean) | null
) {
  buildingChecker = fn;
}

export function registerMapBuildingCollider(collider: MapBuildingCollider | null) {
  activeBuildingCollider = collider;
  if (collider && mapState.active && mapState.duckGeo && mapState.wallCollisionEnabled) {
    const safe = collider.findNearestOpenPoint(
      mapState.duckGeo.lng,
      mapState.duckGeo.lat,
      getDuckCollisionRadiusMeters(),
      mapState.altitudeM
    );
    if (safe.moved) {
      mapState.duckGeo = { lng: safe.lng, lat: safe.lat };
      syncDuckScreenPositionFromGeo();
      notifyListeners();
    }
  }
}

export function setDuckMapWallCollision(enabled: boolean) {
  mapState.wallCollisionEnabled = enabled;
  if (!enabled) {
    mapState.wallBlocked = false;
    wallBumpTimer = 0;
    wallStuckSec = 0;
  } else if (activeBuildingCollider && mapState.duckGeo) {
    const safe = activeBuildingCollider.findNearestOpenPoint(
      mapState.duckGeo.lng,
      mapState.duckGeo.lat,
      getDuckCollisionRadiusMeters(),
      mapState.altitudeM
    );
    if (safe.moved) {
      mapState.duckGeo = { lng: safe.lng, lat: safe.lat };
      syncDuckScreenPositionFromGeo();
    }
  }
  notifyListeners();
}

export function activateMicroDuckOnnxForMap(): boolean {
  appState.currentVrm = null;
  appState.currentGlbScene = null;
  appState.builtinModelType = 'microduck';
  localStorage.setItem('mate_active_character_type', 'microduck');
  setMicroDuckRlMode(true);
  void preloadRlPolicy('velocity');
  void preloadRlPolicy('running');
  void preloadRlPolicy('stand');
  mapState.onnxActive = isMicroDuckOnnxLive();
  notifyListeners();
  speak('[MAP ONNX] Đã kích hoạt MicroDuck MuJoCo ONNX 3D chạy trực tiếp trong bản đồ (chống xuyên tường)!');
  return mapState.onnxActive;
}

export function isPointInsideMapBuilding(lng: number, lat: number): boolean {
  if (!mapState.wallCollisionEnabled) return false;
  if (activeBuildingCollider) {
    return activeBuildingCollider.testCollision(
      lng,
      lat,
      getDuckCollisionRadiusMeters(),
      mapState.altitudeM
    ).hit;
  }
  if (!buildingChecker) return false;
  if (mapState.altitudeM >= 14) return false;
  return buildingChecker(lng, lat);
}

/** Tính bước di chuyển có chống xuyên tường chuẩn hình học Circle-vs-Polygon + Vector Wall Sliding */
export function resolveMapGeoStepWithWallSlide(
  curLng: number,
  curLat: number,
  nextLng: number,
  nextLat: number
): { lng: number; lat: number; blocked: boolean; slid?: boolean } {
  if (!mapState.wallCollisionEnabled) {
    mapState.wallBlocked = false;
    return { lng: nextLng, lat: nextLat, blocked: false, slid: false };
  }

  if (activeBuildingCollider) {
    const res = activeBuildingCollider.resolveStep(
      curLng,
      curLat,
      nextLng,
      nextLat,
      getDuckCollisionRadiusMeters(),
      mapState.altitudeM
    );
    if (res.blocked) {
      wallBumpTimer = 0.45;
      if (!mapState.wallBlocked) {
        mapState.wallBlocked = true;
        notifyListeners();
      }
      const now = performance.now();
      if (now - lastWallBonkMs > 900) {
        lastWallBonkMs = now;
        appState.setExpression('surprised', 0.9);
        if (!appState.quietCompanionMode) {
          playHeadbuttBonkSound(appState.posX, false);
        }
      }
    } else if (res.slid) {
      wallBumpTimer = Math.max(wallBumpTimer, 0.14);
    }
    return { lng: res.lng, lat: res.lat, blocked: res.blocked, slid: res.slid };
  }

  if (!isPointInsideMapBuilding(nextLng, nextLat)) {
    return { lng: nextLng, lat: nextLat, blocked: false, slid: false };
  }
  if (!isPointInsideMapBuilding(nextLng, curLat)) {
    return { lng: nextLng, lat: curLat, blocked: false, slid: true };
  }
  if (!isPointInsideMapBuilding(curLng, nextLat)) {
    return { lng: curLng, lat: nextLat, blocked: false, slid: true };
  }
  wallBumpTimer = 0.45;
  if (!mapState.wallBlocked) {
    mapState.wallBlocked = true;
    notifyListeners();
  }
  return { lng: curLng, lat: curLat, blocked: true, slid: false };
}

export function triggerDuckMapJump() {
  if (!mapState.active) return;
  const isFly = mapState.travelStyle === 'ironman' || mapState.travelStyle === 'santa';
  if (isFly) {
    manualFlightOffsetM = Math.min(180, manualFlightOffsetM + 18);
    return;
  }
  if (jumpWindupTimer > 0) return;

  const curRoof =
    activeBuildingCollider && mapState.duckGeo
      ? activeBuildingCollider.getRoofAltitudeAt(mapState.duckGeo.lng, mapState.duckGeo.lat)
      : 0;
  const groundRef = mapState.altitudeM >= curRoof - 2.5 ? curRoof : 0;
  if (mapState.altitudeM <= groundRef + 1.2) {
    // Pha 1: Khuỵu gối lấy đà TRÊN MẶT ĐẤT trước khi bật lên để khớp 100% với policy ONNX!
    const robot = resolveActiveMapRobot();
    const highBoost = mapState.boostActive || isMapArcadeTurboActive();
    jumpPendingVelZ = highBoost ? 36 : 26;
    appState.setExpression('surprised', 0.9);
    if (robot === 'orion') {
      jumpWindupTimer = 0.12;
      triggerRealOrionSkill('hop', 1.15);
    } else if (robot === 'jumper') {
      jumpWindupTimer = 0.14;
      triggerJumperAction('jump', 1.25);
    } else {
      jumpWindupTimer = 0.2;
      if (!triggerRealMicroDuckSkill('high_jump', 1.25)) {
        previewClip('hop');
      }
    }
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
    ? THREE.MathUtils.clamp(1.0 + (15.8 - mapState.zoom) * 0.12, 0.72, 2.0)
    : THREE.MathUtils.clamp(mapState.manualScale * 1.25, 0.5, 2.3);
  const onnxLive = isMicroDuckOnnxLive();
  return {
    active: true,
    windowId: mapState.windowId,
    lng: mapState.duckGeo.lng,
    lat: mapState.duckGeo.lat,
    headingDeg: mapState.duckHeadingDeg,
    altitudeM: mapState.altitudeM,
    speedMps: currentSpeedMps,
    steerInput: steerBankInput,
    boostActive: mapState.boostActive || isMapArcadeTurboActive(),
    wallBlocked: mapState.wallBlocked || wallBumpTimer > 0.05,
    onnxActive: onnxLive,
    activeRobot: resolveActiveMapRobot(),
    travelStyle: mapState.travelStyle,
    scaleFactor,
    race: mapState.race,
    arcade: mapState.arcade,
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
  mapState.wallBlocked = false;
  wallBumpTimer = 0;
  wallStuckSec = 0;
  roamWaitTimer = 0;
  steerBankInput = 0;
  currentSpeedMps = 0;

  // Tự động kích hoạt MicroDuck ONNX thật + nạp sẵn policy đi/chạy khi vào bản đồ
  if (appState.builtinModelType === 'microduck' && !appState.currentVrm && !appState.currentGlbScene) {
    if (!appState.microduckRlMode) {
      setMicroDuckRlMode(true);
    }
    void preloadRlPolicy('velocity');
    void preloadRlPolicy('running');
    void preloadRlPolicy('stand');
  }
  mapState.activeRobot = resolveActiveMapRobot();
  mapState.rollersActive = mapState.activeRobot === 'microduck' && appState.microduckRollersMode;
  mapState.onnxActive = isMicroDuckOnnxLive();

  // Tránh spawn kẹt bên trong tường tòa nhà: đẩy mượt ra mặt phố gần nhất
  if (activeBuildingCollider && mapState.duckGeo && mapState.wallCollisionEnabled) {
    const safe = activeBuildingCollider.findNearestOpenPoint(
      mapState.duckGeo.lng,
      mapState.duckGeo.lat,
      getDuckCollisionRadiusMeters(),
      mapState.altitudeM
    );
    if (safe.moved) {
      mapState.duckGeo = { lng: safe.lng, lat: safe.lat };
    }
  }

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
  mapState.wallBlocked = false;
  mapState.onnxActive = false;
  mapState.race = createEmptyRaceState();
  mapState.arcade = createEmptyArcadeSnapshot();
  duckVelZ = 0;
  jumpWindupTimer = 0;
  jumpPendingVelZ = 0;
  wasAirborneInMap = false;
  gateBoostTimer = 0;
  manualFlightOffsetM = 0;
  wallBumpTimer = 0;
  wallStuckSec = 0;
  activeProjector = null;
  buildingChecker = null;
  activeBuildingCollider = null;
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

  const onnxNow = isMicroDuckOnnxLive();
  const robotNow = resolveActiveMapRobot();
  const rollersNow = robotNow === 'microduck' && appState.microduckRollersMode;
  if (
    onnxNow !== mapState.onnxActive ||
    robotNow !== mapState.activeRobot ||
    rollersNow !== mapState.rollersActive
  ) {
    mapState.onnxActive = onnxNow;
    mapState.activeRobot = robotNow;
    mapState.rollersActive = rollersNow;
    notifyListeners();
  }

  if (gateBoostTimer > 0) {
    gateBoostTimer = Math.max(0, gateBoostTimer - delta);
  }

  if (mapState.duckGeo && mapState.race.active) {
    updateCheckpointRaceProgress(mapState.duckGeo.lng, mapState.duckGeo.lat, delta);
  }

  if (mapState.duckGeo && mapState.arcade.active) {
    const snapOpen = (sLng: number, sLat: number) => {
      if (activeBuildingCollider && mapState.wallCollisionEnabled) {
        const safe = activeBuildingCollider.findNearestOpenPoint(sLng, sLat, 3.0, 0);
        return { lng: safe.lng, lat: safe.lat };
      }
      return { lng: sLng, lat: sLat };
    };
    const changed = stepArcadeGame(
      mapState.arcade,
      mapState.duckGeo.lng,
      mapState.duckGeo.lat,
      mapState.altitudeM,
      delta,
      {
        snapOpen,
        onStarCollected: (_pts, combo) => {
          playSuccessChimeSound();
          if (combo >= 3) {
            appState.setExpression('happy', 1.8);
          }
        },
        onPowerupCollected: () => {
          playSuccessChimeSound();
          spawnShockwave(appState.posX, appState.posY, 0xfacc15);
        },
        onWaveCleared: (w) => {
          playSuccessChimeSound();
          speak(`[ARCADE] Quét sạch đợt ${w - 1}! Bắt đầu Đợt ${w} (+400 điểm thưởng)!`);
        },
        onDroneHit: (heartsLeft) => {
          playHeadbuttBonkSound(appState.posX, true);
          appState.setExpression('surprised', 1.6);
          if (heartsLeft > 0) {
            speak(`[ARCADE] Bị Drone tuần tra tóm! Còn ${heartsLeft} tim — bấm Q tung Sóng Xung Kích!`);
          }
        },
        onGameFinished: (snap) => {
          playSuccessChimeSound();
          speak(`[ARCADE] ${snap.statusBanner}`);
        },
      }
    );
    arcadeNotifyAccumSec += delta;
    if (changed || arcadeNotifyAccumSec >= 0.14) {
      arcadeNotifyAccumSec = 0;
      notifyListeners();
    }
  }

  if (wallBumpTimer > 0) {
    wallBumpTimer = Math.max(0, wallBumpTimer - delta);
    if (wallBumpTimer <= 0 && mapState.wallBlocked) {
      mapState.wallBlocked = false;
      notifyListeners();
    }
  }

  // Pha 2 của nhảy 3 pha: đúng lúc kết thúc lấy đà khuỵu gối (0.12-0.20s), bật vọt lên mượt mà!
  if (jumpWindupTimer > 0) {
    jumpWindupTimer -= delta;
    if (jumpWindupTimer <= 0) {
      jumpWindupTimer = 0;
      duckVelZ = jumpPendingVelZ;
      jumpPendingVelZ = 0;
      wasAirborneInMap = true;
      spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
    }
  }

  // Mô phỏng trọng lực nhảy (Space), đậu lên mái nhà khi hạ độ cao & độ cao bay mượt trong không gian 3D
  let floorAltM = 0;
  if (activeBuildingCollider && mapState.duckGeo && mapState.wallCollisionEnabled && mapState.altitudeM >= 5) {
    const roofM = activeBuildingCollider.getRoofAltitudeAt(mapState.duckGeo.lng, mapState.duckGeo.lat);
    if (roofM > 4 && mapState.altitudeM >= roofM - 2.8) {
      floorAltM = roofM;
    }
  }
  const baseAlt =
    mapState.travelStyle === 'ironman'
      ? Math.max(floorAltM + 2, 14 + manualFlightOffsetM)
      : mapState.travelStyle === 'santa'
        ? Math.max(floorAltM + 2, 9 + manualFlightOffsetM)
        : floorAltM;
  if (mapState.altitudeM > baseAlt || duckVelZ > 0) {
    duckVelZ -= 46 * delta;
    mapState.altitudeM += duckVelZ * delta;
    if (mapState.altitudeM <= baseAlt) {
      mapState.altitudeM = baseAlt;
      duckVelZ = 0;
      if (wasAirborneInMap) {
        wasAirborneInMap = false;
        // Pha 3 tiếp đất: trả quyền mượt cho locomotion ONNX (không bị đứng hình tư thế nhảy)
        appState.rlManualOverrideTimer = Math.min(appState.rlManualOverrideTimer, 0.08);
        appState.orionManualOverrideTimer = Math.min(appState.orionManualOverrideTimer, 0.08);
        appState.jumperManualOverrideTimer = Math.min(appState.jumperManualOverrideTimer, 0.08);
      }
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
      const rawBearing = computeBearingDeg(
        mapState.duckGeo.lng,
        mapState.duckGeo.lat,
        mapState.targetGeo.lng,
        mapState.targetGeo.lat
      );
      // Local Pathfinding: tự lách vòng qua góc tòa nhà khi gặp tường!
      let targetBearing = rawBearing;
      if (activeBuildingCollider && mapState.wallCollisionEnabled && !isFly) {
        const smart = activeBuildingCollider.computeSmartSteerHeading(
          mapState.duckGeo.lng,
          mapState.duckGeo.lat,
          rawBearing,
          mapState.duckHeadingDeg,
          getDuckCollisionRadiusMeters(),
          mapState.altitudeM
        );
        targetBearing = smart.headingDeg;
      }
      mapState.duckHeadingDeg = lerpAngleDeg(
        mapState.duckHeadingDeg,
        targetBearing,
        Math.min(1, delta * 9)
      );
      const rollerMul =
        !isFly && mapState.activeRobot === 'microduck' && appState.microduckRollersMode ? 1.45 : 1.0;
      const stepM = speedMps * rollerMul * delta;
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

      if (slid.blocked) {
        wallStuckSec += delta;
        if (wallStuckSec >= 0.65) {
          wallStuckSec = 0;
          mapState.targetGeo = null;
          currentSpeedMps = 0;
          appState.setState('IDLE');
          notifyListeners();
        }
      } else {
        wallStuckSec = 0;
      }

      syncDuckScreenPositionFromGeo();
      geoBroadcastCb?.(
        mapState.duckGeo.lng,
        mapState.duckGeo.lat,
        mapState.duckHeadingDeg,
        currentSpeedMps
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
      let candLng = mapState.duckGeo.lng + (Math.sin(angle) * roamRadiusM) / (111320 * cosLat);
      let candLat = mapState.duckGeo.lat + (Math.cos(angle) * roamRadiusM) / 111320;
      if (activeBuildingCollider && mapState.wallCollisionEnabled) {
        const safe = activeBuildingCollider.findNearestOpenPoint(
          candLng,
          candLat,
          getDuckCollisionRadiusMeters(),
          0
        );
        candLng = safe.lng;
        candLat = safe.lat;
      }
      mapState.targetGeo = { lng: candLng, lat: candLat };
      appState.setState(isFly ? 'FLYING_ROCKET' : 'WALKING');
    }
  }

  return true;
}
