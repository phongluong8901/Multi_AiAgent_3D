import { advanceFall, clamp, floorContact, HZ, launchVelocity, poweredAcceleration } from './desktopDynamics';
import {
  cancelAccessoryPhysicsMission,
  computeActivePhysicsSummary,
  computeAmbientScreenWindDrift,
  getAccessoryPhysicsTuning,
  getLiveAccessoryDynamics,
  refillAccessoryResources,
  setAccessoryFlightTarget,
  thrownLandingAid,
  startAccessoryPhysicsMission,
  stepAccessoryResourcesIdle,
  stepAirborneAccessoryDynamics,
  stepGroundAccessoryDynamics,
  triggerGroundComboBoost,
  type PhysicsFlightMissionId,
} from './accessoryPhysicsEngine';
import { invoke } from '@tauri-apps/api/core';
import { appState, getDesktopFloorY } from '../core/state';
import {
  fireAnimationTrigger,
  getClipById,
  isAnimationOverlayActive,
  previewClip,
  registerPhysicsMissionTrigger,
  registerSantaSleighRideTrigger,
} from '../core/animationBinder';
import { AUTO_BEHAVIOR_CATALOG, AutoBehaviorKey, FrameZone } from '../core/types';
import {
  createMicroDuckCharacter,
  triggerRealMicroDuckFallImpact,
  triggerRealMicroDuckSkill,
  triggerRealOrionFallImpact,
  triggerRealOrionSkill,
} from '../characters/characterRig';
import { isRealMicroDuckMounted } from '../characters/microduck/microduckRealModel';
import { isRealOrionMounted } from '../characters/orion/orionRealModel';
import { isRealJumperMounted } from '../characters/jumper/jumperRealModel';
import { isJumperRlReady } from './jumperRlBridge';
import {
  isMicroDuckFallenOrRecovering,
  isMicroDuckRlReady,
  setMicroDuckAmbientWind,
  type MicroDuckRlPolicyId,
} from './microduckRlEngine';
import { isPhysicsFlightClipPlaying } from './nativeFlightBridge';
import {
  isOrionFallenOrRecovering,
  isOrionIkReady,
  type OrionSkillId,
} from './orionIkBridge';
import {
  clearAccessorySlot3D,
  equipAccessory3D,
  getCostumeSignatureByAccessory,
  getCostumeSignatureByClipId,
  isCostumeAccessory,
} from '../characters/accessories3d';
import { clearCachedVrm } from '../characters/vrmManager';
import {
  clearFoodItem,
  clearLadder,
  getCurrentFoodLabel,
  setFoodBiteVisual,
  show3DRadar,
  showJetpack,
  showParachute,
  spawnFoodItem,
  spawnFrameHighlight,
  spawnParticles,
  spawnScanEffect,
  spawnShockwave,
  spawnDriftSmoke,
  spawnBlackHole,
  triggerRandomSpecial3DEffect,
} from '../core/particles';
import {
  checkProximityWindowPush,
  findTargetWindow,
  startPhysicalPush,
  startPhysicalResize,
  stepActiveWindowTask,
} from './windowInteract';
import {
  playLandSound,
  playJumpSound,
  playWhooshSound,
  playSuccessChimeSound,
  playDuckQuackSound,
} from '../core/soundFx';
import {
  registerWaterPoolSpeakCallback,
  triggerStartSwimming,
  triggerStopSwimming,
  isWaterPoolActive,
} from '../core/waterPool';
import {
  isRlArena3dActive,
  registerRlArenaSpeakCallback,
  startRlArena3d,
  stopRlArena3d,
} from '../core/rlArenaBridge';
import {
  isDesktopIconTaskActive,
  registerDesktopIconSpeakCallback,
  startDragDesktopIcon,
  stepDesktopIconDrag,
} from './desktopIconInteract';
import { stepDuckMapInfiltration } from '../frontend/features/mapWorld/mapDuckBridge';
import {
  clearTemporaryAccessoryTimer,
  isGooseModeActive,
  triggerManualBeatDance,
  triggerTerritoryDefenseMode,
} from '../core/rhythmAndGoose';
import { cancelFetchBall3D, isFetchBallActive } from '../core/fetchBall3d';
import { cancelClackStandoff, isClackStandoffActive } from '../core/clackCompanion3d';
import { isP2pSessionActive } from '../core/p2pArenaBridge';
import {
  cancelWindowSwing,
  isWindowSwingActive,
  stepWindowSwing,
  triggerHulkRageMode,
  triggerWindowPaperCrash,
  triggerWindowSwing,
} from './windowSwing';

export {
  triggerStartSwimming,
  triggerStopSwimming,
  isWaterPoolActive,
  triggerWindowSwing,
  triggerWindowPaperCrash,
  triggerHulkRageMode,
};

let uiSpeakCallback: ((msg: string) => void) | null = null;
let foodTimer = 0;
let frameZoneIdx = 0;
let ignoreWindowHwnd: number | null = null;
let ignoreWindowTimer = 0;
let fallPeakImpactVy = 0;
let fallLastVelX = 0;
let lastAutoBehaviorKey: AutoBehaviorKey | null = null;
const roamClipDeck: AutoBehaviorKey[] = [];
const roamActionDeck: AutoBehaviorKey[] = [];
const rlAutoSkillDeck: MicroDuckRlPolicyId[] = [];
const orionAutoSkillDeck: OrionSkillId[] = [];
let ambientClipTimer = 0;

function drawNextOrionAutoSkill(): OrionSkillId {
  if (orionAutoSkillDeck.length === 0) {
    orionAutoSkillDeck.push('trot', 'sit', 'wave', 'bow', 'dance', 'spin', 'hop', 'run');
    for (let i = orionAutoSkillDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = orionAutoSkillDeck[i];
      orionAutoSkillDeck[i] = orionAutoSkillDeck[j];
      orionAutoSkillDeck[j] = tmp;
    }
  }
  return orionAutoSkillDeck.pop() || 'trot';
}

function drawNextRlAutoSkill(): MicroDuckRlPolicyId {
  if (rlAutoSkillDeck.length === 0) {
    rlAutoSkillDeck.push(
      'velocity',
      'ball_kick',
      'step_up',
      'sideroll',
      'running',
      'roulade',
      'ground_pick',
      'backwards_scoot',
      'sitstand',
      'spin'
    );
    for (let i = rlAutoSkillDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = rlAutoSkillDeck[i];
      rlAutoSkillDeck[i] = rlAutoSkillDeck[j];
      rlAutoSkillDeck[j] = tmp;
    }
  }
  return rlAutoSkillDeck.pop() || 'velocity';
}

const WINDOW_UNSAFE_ROOT_CLIPS = new Set<AutoBehaviorKey>([
  'clip_front_flip',
  'clip_victory',
  'clip_celebrate_backhop',
  'clip_startled_hop',
  'clip_surprise',
  'clip_eureka_idea',
  'clip_super_saiyan_charge',
]);

function drawFromBehaviorDeck(
  deck: AutoBehaviorKey[],
  validKeys: AutoBehaviorKey[],
  excludeKey: AutoBehaviorKey | null
): AutoBehaviorKey | null {
  if (validKeys.length === 0) return null;
  const validSet = new Set(validKeys);
  const findIdx = (ignoreExclude: boolean) =>
    deck.findIndex(
      (k) => validSet.has(k) && (ignoreExclude || validKeys.length <= 1 || k !== excludeKey)
    );

  let idx = findIdx(false);
  if (idx < 0) {
    deck.length = 0;
    deck.push(...validKeys);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    idx = findIdx(false);
    if (idx < 0) idx = findIdx(true);
  }
  if (idx < 0) return validKeys[0];
  const [picked] = deck.splice(idx, 1);
  return picked;
}
let lastLandedWinHwnd: number | null = null;
let lastLandedTime = 0;

export function setIgnoreWindowCollision(hwnd: number, duration = 1.5) {
  ignoreWindowHwnd = hwnd;
  ignoreWindowTimer = duration;
}

interface SantaSleighRideState {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  dir: number;
  elapsed: number;
  duration: number;
  snowTimer: number;
}

let activeSantaSleighRide: SantaSleighRideState | null = null;

/**
 * Smart OS Window Physical Trajectory Launch (Jump -> Ignite Wings/Copter/Rockets -> Land on Target Window Ledge).
 * Completely replaces the legacy fake floating energy-steps.
 */
interface SmartWindowLaunchPlan {
  targetHwnd: number | null;
  targetTitle: string;
  targetX: number;
  targetY: number;
  forFood: boolean;
  phase: 'crouch' | 'jump_takeoff';
  timer: number;
  leavingHwnd: number | null;
}

let activeSmartLaunch: SmartWindowLaunchPlan | null = null;
let flyToWindowLastRect: { hwnd: number; x: number; y: number } | null = null;
let flyToWindowForFood = false;
let lastFoodSpawnSurface: 'window' | 'floor' | null = null;

interface ActiveFoodBiteSeq {
  elapsed: number;
  duration: number;
  biteStage: number; // 0 = lean & open beak, 1/2/3 = discrete chomp bites
  foodLabel: string;
}
let activeFoodBite: ActiveFoodBiteSeq | null = null;

/**
 * Quét tất cả cửa sổ Windows đang mở hợp lệ (không phóng to kín trần, nằm trong màn hình, đủ rộng để vịt đậu & đi bộ).
 * Sắp xếp từ cao xuống thấp theo cao độ mép trên (y nhỏ -> cao hơn).
 */
export function scanReachableOsWindows() {
  const floorY = getDesktopFloorY();
  return appState.openWindows
    .filter(
      (w) =>
        !w.is_maximized &&
        w.y >= 88 &&
        w.y < floorY - 68 &&
        w.width >= 150 &&
        w.width < appState.W - 35
    )
    .sort((a, b) => a.y - b.y);
}

/**
 * Tính tọa độ tiếp cận phía trên mép cửa sổ mục tiêu, tự né mép cửa sổ khác nếu bị che phía trên đầu.
 */
function computeSmartWindowApproach(
  win: { hwnd: number; x: number; y: number; width: number },
  preferredX: number | undefined,
  wallLeft: number,
  wallRight: number
): { tx: number; ty: number } {
  const edgePad = Math.min(54, Math.max(28, win.width * 0.22));
  const minWinX = Math.max(wallLeft + 18, win.x + edgePad);
  const maxWinX = Math.min(wallRight - 18, Math.max(minWinX, win.x + win.width - edgePad));
  let tx =
    preferredX !== undefined
      ? clamp(preferredX, minWinX, maxWinX)
      : clamp(win.x + win.width * 0.5, minWinX, maxWinX);
  const ty = Math.max(92, win.y - 48);

  // Kiểm tra xem có cửa sổ nào khác nằm chắn ngay phía trên giữa vị trí hiện tại và đích hay không
  const blocking = appState.openWindows.find(
    (other) =>
      other.hwnd !== win.hwnd &&
      !other.is_maximized &&
      other.y < appState.posY - 25 &&
      other.y + other.height > win.y + 10 &&
      appState.posX >= other.x - 16 &&
      appState.posX <= other.x + other.width + 16
  );
  if (blocking) {
    const leftClear = blocking.x - 36;
    const rightClear = blocking.x + blocking.width + 36;
    const pickLeft = Math.abs(appState.posX - leftClear) <= Math.abs(appState.posX - rightClear);
    const bypassX = pickLeft ? leftClear : rightClear;
    if (bypassX >= wallLeft + 16 && bypassX <= wallRight - 16) {
      tx = clamp((tx + bypassX) * 0.5, wallLeft + 24, wallRight - 24);
    }
  }
  return { tx, ty };
}

/**
 * Trang bị động cơ bay vật lý thực (ưu tiên phụ kiện đang đeo nếu còn nhiên liệu/pin;
 * nếu chưa đeo gì sẽ tự chọn Cánh Robot / Chong Chóng / Tên Lửa để cất cánh thật).
 */
function ensurePropulsionForSmartWindowFlight(): 'rockets' | 'copter' | 'wings' {
  const tuning = getAccessoryPhysicsTuning();
  const live = getLiveAccessoryDynamics();
  const unlimited = !tuning.finiteResources;
  let hasFuel = unlimited || live.fuelMassKg > 1e-4;
  let hasBat = unlimited || live.batteryWh > 1e-4;

  // Nếu đang ở mặt đất/mép cửa sổ mà cạn sạch cả xăng lẫn pin -> nạp nhanh lại để thực hiện bay lấy đồ ăn
  if (!hasFuel && !hasBat) {
    refillAccessoryResources();
    hasFuel = true;
    hasBat = true;
  }

  // 1. Tôn trọng phụ kiện bay người dùng đang đeo sẵn
  if ((appState.hasBootThrusters() || appState.hasBackJetpack()) && hasFuel) {
    if (appState.hasLandingUmbrella()) clearAccessorySlot3D('head', false, false);
    if (!appState.hasBootThrusters()) equipAccessory3D('boot_thrusters', false, false);
    return 'rockets';
  }
  if (appState.hasBambooCopter() && hasBat) {
    if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
    if (appState.hasBackJetpack() || appState.hasMiniWings()) clearAccessorySlot3D('back', false, false);
    return 'copter';
  }
  if (appState.hasMiniWings() && hasBat) {
    if (appState.hasLandingUmbrella() || appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
    if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
    return 'wings';
  }

  // 2. Nếu chưa đeo phụ kiện bay nào -> tự trang bị Cánh Robot (ưu tiên pin) hoặc Tên lửa (nếu còn xăng)
  if (hasFuel) {
    if (appState.hasLandingUmbrella() || appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
    equipAccessory3D('boot_thrusters', false, false);
    equipAccessory3D('back_jetpack', false, false);
    return 'rockets';
  }
  if (appState.hasLandingUmbrella() || appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
  if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
  equipAccessory3D('mini_wings', false, false);
  return 'wings';
}

/**
 * Khởi chạy chuỗi điều hướng bay vật lý tới mép trên của cửa sổ mục tiêu:
 * Nhún gối -> Nhảy bật đà thật -> Kích hoạt Cánh / Chong chóng / Tên lửa giữa không trung -> Hạ cánh êm lên mép cửa sổ!
 */
function beginSmartWindowFlight(
  targetWin: { hwnd: number; title: string; x: number; y: number; width: number },
  preferredX: number | undefined,
  forFood: boolean,
  announce = true
) {
  cancelWindowSwing();
  activeRocketFlight = null;
  appState.activeWindowTask = null;

  const wallLeft = 65;
  const wallRight = Math.max(wallLeft + 140, appState.W - 65);
  const { tx, ty } = computeSmartWindowApproach(targetWin, preferredX, wallLeft, wallRight);
  const leavingHwnd = appState.attachedWindowHwnd;

  appState.walkDir = tx >= appState.posX ? 1 : -1;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('IDLE');
  appState.setExpression('happy', 3.0);

  activeSmartLaunch = {
    targetHwnd: targetWin.hwnd,
    targetTitle: targetWin.title,
    targetX: tx,
    targetY: ty,
    forFood,
    phase: 'crouch',
    timer: 0.16,
    leavingHwnd,
  };

  spawnFrameHighlight(targetWin.x, targetWin.y, targetWin.width, 28);
  if (announce) {
    const label = forFood ? `lấy ${getCurrentFoodLabel()} trên` : 'đậu lên';
    speak(
      `[ĐIỀU HƯỚNG CỬA SỔ] Đã quét độ cao "${targetWin.title.slice(0, 22)}" (y=${Math.round(targetWin.y)}px) — chuẩn bị nhảy & bật động cơ bay lên ${label} mép cửa sổ!`
    );
  }
}

export function triggerSantaSleighRide(interactive = false) {
  if (activeSantaSleighRide || appState.isEdgePeekMode || appState.isMigratedOut || isP2pSessionActive()) {
    return;
  }
  cancelWindowSwing();
  clearLadder();
  showParachute(false);
  showJetpack(false);
  activeRocketFlight = null;
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;

  const startX = appState.posX;
  const startY = appState.posY;
  const dir = startX > appState.W * 0.5 ? -1 : 1;
  const margin = 95;
  const targetX = dir > 0 ? Math.max(margin, appState.W - margin) : margin;
  const targetY = getDesktopFloorY();

  appState.walkDir = dir;
  appState.facingAngle = dir * 0.48;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('FLYING_ROCKET');
  appState.setExpression('happy', 5.8);

  activeSantaSleighRide = {
    startX,
    startY,
    targetX,
    targetY,
    dir,
    elapsed: 0,
    duration: 5.8,
    snowTimer: 0,
  };

  if (interactive) {
    speak('Ho Ho Ho! Ông Già Noel cưỡi xe vịt phát quà ngang qua màn hình đây!');
  }
}

export function registerPhysicsSpeakCallback(cb: (msg: string) => void) {
  uiSpeakCallback = cb;
  registerWaterPoolSpeakCallback(cb);
  registerRlArenaSpeakCallback(cb);
  registerDesktopIconSpeakCallback(cb);
  registerSantaSleighRideTrigger(() => triggerSantaSleighRide(false));
  registerPhysicsMissionTrigger((missionId) => {
    if (missionId === 'desktop_flight') triggerDesktopFlight(false);
    else startPhysicsFlightMission(missionId as PhysicsFlightMissionId);
  });
}

function speak(msg: string) {
  if (uiSpeakCallback) {
    uiSpeakCallback(msg);
  }
}

export function triggerSpawnRandomFood(announce = true) {
  activeSmartLaunch = null;
  const minX = 95;
  const maxX = Math.max(minX + 60, appState.W - 95);
  const floorY = getDesktopFloorY();

  const reachableWindows = scanReachableOsWindows();
  // Cân bằng ngẫu nhiên giữa mặt sàn Taskbar (~45%), thả rơi tự do toàn màn hình (~25%) và nóc cửa sổ OS (~30%)
  const floorChance =
    reachableWindows.length === 0
      ? 1.0
      : lastFoodSpawnSurface === 'window'
        ? 0.58
        : lastFoodSpawnSurface === 'floor'
          ? 0.30
          : 0.45;
  const roll = Math.random();

  if (reachableWindows.length > 0 && roll >= floorChance) {
    // 50% trong nhánh này: thả rơi tự do từ trên trời ở tọa độ X hoàn toàn ngẫu nhiên -> rơi trúng cửa sổ nào đậu cửa sổ đó, hụt thì rơi xuống sàn!
    if (Math.random() < 0.48) {
      let dropX = minX + Math.random() * (maxX - minX);
      if (Math.abs(dropX - appState.posX) < 110) {
        dropX =
          appState.posX < (minX + maxX) * 0.5
            ? Math.min(maxX, appState.posX + 210)
            : Math.max(minX, appState.posX - 210);
      }
      const dropStartY = 84;
      const landingWin = firstLedge(dropX, dropStartY, dropX, floorY, 20)?.win ?? null;
      lastFoodSpawnSurface = landingWin ? 'window' : 'floor';
      const spawned = spawnFoodItem(dropX, dropStartY, {
        hwnd: null,
        winOffsetX: 0,
        winTitle: landingWin ? landingWin.title : 'Taskbar',
      });
      if (appState.foodTarget) {
        appState.foodTarget.velY = 2.2;
      }
      if (landingWin) {
        spawnFrameHighlight(landingWin.x, landingWin.y, landingWin.width, 28);
      }
      fireAnimationTrigger('event', 'food_spawn', 'enter');
      if (announce) {
        speak(
          landingWin
            ? `[THẢ ĐỒ ĂN] ${spawned.label} đang rơi xuống nóc "${landingWin.title.slice(0, 22)}" — chuẩn bị lập đường bay tới lấy!`
            : `[THẢ ĐỒ ĂN] ${spawned.label} đang rơi xuống mặt sàn Taskbar — tớ chạy ra đón ngay!`
        );
      }
      return;
    }

    // 50% còn lại: đặt trực tiếp lên mép trên một cửa sổ Windows ngẫu nhiên (ưu tiên cửa sổ vịt chưa đứng)
    const otherWindows = reachableWindows.filter((w) => w.hwnd !== appState.attachedWindowHwnd);
    const pool = otherWindows.length > 0 ? otherWindows : reachableWindows;
    const pickedWin = pool[Math.floor(Math.random() * pool.length)];

    const pad = Math.min(58, Math.max(32, pickedWin.width * 0.2));
    const innerMinX = Math.max(minX, pickedWin.x + pad);
    const innerMaxX = Math.min(maxX, Math.max(innerMinX + 12, pickedWin.x + pickedWin.width - pad));
    let foodX = innerMinX + Math.random() * Math.max(1, innerMaxX - innerMinX);

    if (pickedWin.hwnd === appState.attachedWindowHwnd && Math.abs(foodX - appState.posX) < 85) {
      foodX = appState.posX < pickedWin.x + pickedWin.width * 0.5 ? innerMaxX : innerMinX;
    }

    lastFoodSpawnSurface = 'window';
    const spawned = spawnFoodItem(foodX, pickedWin.y, {
      hwnd: pickedWin.hwnd,
      winOffsetX: foodX - pickedWin.x,
      winTitle: pickedWin.title,
    });
    spawnFrameHighlight(pickedWin.x, pickedWin.y, pickedWin.width, 28);
    fireAnimationTrigger('event', 'food_spawn', 'enter');
    if (announce) {
      speak(
        `[ĐỒ ĂN TRÊN CỬA SỔ] Phát hiện ${spawned.label} trên mép "${pickedWin.title.slice(0, 22)}" — đang lập đường bay vật lý tới lấy!`
      );
    }
    return;
  }

  // Nhánh mặt sàn Taskbar: chọn ngẫu nhiên vị trí X khắp màn hình (ưu tiên khoảng trống không bị cửa sổ che) và thả rơi nhẹ xuống sàn!
  let foodX = minX + Math.random() * (maxX - minX);
  for (let attempt = 0; attempt < 8; attempt++) {
    const candX = minX + Math.random() * (maxX - minX);
    const farEnough = Math.abs(candX - appState.posX) >= 140;
    const blockedByWin = reachableWindows.some((w) => candX >= w.x - 12 && candX <= w.x + w.width + 12);
    if (farEnough && !blockedByWin) {
      foodX = candX;
      break;
    }
    if (farEnough) foodX = candX;
  }
  if (Math.abs(foodX - appState.posX) < 130) {
    foodX =
      appState.posX < (minX + maxX) * 0.5
        ? Math.min(maxX, appState.posX + 220)
        : Math.max(minX, appState.posX - 220);
  }
  const hasCoveringWin = reachableWindows.some((w) => foodX >= w.x - 12 && foodX <= w.x + w.width + 12);
  // Nếu không bị cửa sổ nào che ở cột X đó -> thả rơi từ trên cao (~200px) theo trọng lực; nếu có cửa sổ ở trên -> rơi sát dưới sàn để không xuyên qua cửa sổ
  const startFloorDropY = hasCoveringWin ? Math.max(120, floorY - 42) : Math.max(120, floorY - 190);
  lastFoodSpawnSurface = 'floor';
  const spawned = spawnFoodItem(foodX, startFloorDropY, {
    hwnd: null,
    winOffsetX: 0,
    winTitle: 'Taskbar',
  });
  if (appState.foodTarget) {
    appState.foodTarget.velY = 2.0;
  }
  fireAnimationTrigger('event', 'food_spawn', 'enter');
  if (announce) {
    speak(
      `[ĐỒ ĂN TRÊN SÀN] Có ${spawned.label} rơi xuống mặt sàn Taskbar — tớ tới lấy ngay đây!`
    );
  }
}

function startFoodBiteSequence() {
  if (activeFoodBite || !appState.foodTarget) return;
  const foodLabel = getCurrentFoodLabel();
  const dx = appState.foodTarget.x - appState.posX;
  if (Math.abs(dx) > 2) {
    appState.walkDir = dx >= 0 ? 1 : -1;
  }
  activeSmartLaunch = null;
  flyToWindowForFood = false;
  clearLadder();
  showParachute(false);
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('EATING');
  appState.setExpression('happy', 3.6);
  activeFoodBite = {
    elapsed: 0,
    duration: 1.18,
    biteStage: 0,
    foodLabel,
  };
}

function finishFoodBiteSequence() {
  const foodLabel = activeFoodBite?.foodLabel || getCurrentFoodLabel();
  activeFoodBite = null;
  setFoodBiteVisual(null);
  clearFoodItem();
  clearLadder();
  showParachute(false);
  appState.velX = 0;
  appState.velY = 0;
  appState.changeHunger(38);
  appState.changeEnergy(32);
  appState.changeMood(10);
  const s = appState.modelScale || 1.0;
  spawnParticles(appState.posX + appState.walkDir * 16 * s, appState.posY - 82 * s, 14, 0xfbbf24);
  playSuccessChimeSound(appState.posX);
  fireAnimationTrigger('event', 'food_eat', 'enter');
  speak(`Măm măm! Ăn được ${foodLabel} ngon tuyệt cú mèo!`);
}

export async function triggerExploreInsideWindow() {
  const target = findTargetWindow();
  if (!target) {
    speak('Hãy click vào Chrome, VS Code hoặc Folder trước rồi tớ quét khung cho nhé!');
    return;
  }

  try {
    const rawZones = await invoke<FrameZone[]>('scan_window_frames', {
      hwnd: target.hwnd,
    });
    if (!rawZones || rawZones.length === 0) {
      speak('Không quét được khung bên trong cửa sổ này!');
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const raw = rawZones[frameZoneIdx % rawZones.length];
    frameZoneIdx = (frameZoneIdx + 1) % rawZones.length;

    const zone: FrameZone = {
      label: raw.label,
      x: raw.x / dpr,
      y: raw.y / dpr,
      width: raw.width / dpr,
      height: raw.height / dpr,
      ledge_offset_y: raw.ledge_offset_y / dpr,
    };

    appState.activeWindowTask = null;
    appState.attachedWindowHwnd = target.hwnd;
    appState.attachedWinTitle = target.title;
    appState.attachedZoneLabel = zone.label;
    appState.attachedLedgeOffsetY = zone.ledge_offset_y;
    appState.posX = zone.x + zone.width * 0.5;
    appState.posY = target.y + zone.ledge_offset_y;
    appState.attachedOffsetX = appState.posX - target.x;
    appState.velX = 0;
    appState.velY = 0;

    spawnFrameHighlight(zone.x, zone.y, zone.width, zone.height);
    spawnScanEffect(appState.posX, appState.posY);
    appState.setState('SCANNING');
    appState.setExpression('happy', 2.8);
    appState.changeEnergy(-3);
    speak(`Đã quét & nhảy vào [${zone.label}] của "${target.title.slice(0, 22)}"!`);
  } catch (err) {
    speak(`[LỖI QUÉT KHUNG] ${String(err)}`);
  }
}

export async function triggerInteractInsideWindow() {
  const target = findTargetWindow();
  if (!target) {
    speak('Chưa phát hiện cửa sổ nào đang active để tác động!');
    return;
  }

  const proc = (target.process_name ?? '').toLowerCase();
  const titleLower = target.title.toLowerCase();
  let action: 'vs_terminal' | 'next_tab' | 'refresh' | 'scroll_down' = 'scroll_down';

  if (proc === 'code.exe' || titleLower.includes('visual studio code')) {
    action = 'vs_terminal';
  } else if (
    proc === 'chrome.exe' ||
    proc === 'msedge.exe' ||
    titleLower.includes('chrome') ||
    titleLower.includes('edge')
  ) {
    action = 'next_tab';
  } else if (proc === 'explorer.exe') {
    action = 'refresh';
  }

  spawnFrameHighlight(target.x, target.y, target.width, target.height);
  spawnScanEffect(appState.posX, appState.posY);

  try {
    const res = await invoke<string>('trigger_app_hotkey', {
      hwnd: target.hwnd,
      action,
    });
    appState.setState('WAVING');
    appState.setExpression('happy', 2.5);
    speak(`[${target.title.slice(0, 18)}] ${res}!`);
  } catch (err) {
    speak(`[LỖI TÁC ĐỘNG] ${String(err)}`);
  }
}

export function triggerJumpToWindow() {
  appState.activeWindowTask = null;
  appState.changeEnergy(-6);
  appState.changeHunger(-3);
  const candidates = scanReachableOsWindows();

  if (candidates.length === 0) {
    appState.attachedWindowHwnd = null;
    appState.velX = (Math.random() - 0.5) * 10;
    appState.velY = -16;
    appState.setState('JUMPING');
    spawnParticles(appState.posX, appState.posY - 10, 6, 0x38bdf8);
    speak('Không thấy cửa sổ nào đang mở trong tầm bay, tớ nhảy thử tại chỗ đây!');
    return;
  }

  const otherWins = candidates.filter((w) => w.hwnd !== appState.attachedWindowHwnd);
  const activeWin = otherWins.find((w) => w.hwnd === appState.activeWindowHwnd);
  const targetWin =
    activeWin ??
    (otherWins.length > 0
      ? otherWins[Math.floor(Math.random() * otherWins.length)]
      : candidates[0]);

  const targetX = targetWin.x + Math.min(targetWin.width - 56, Math.max(56, targetWin.width * 0.5));
  const dy = targetWin.y - appState.posY;
  const dx = targetX - appState.posX;

  // Nếu cửa sổ mục tiêu gần và thấp (< 130px) -> nhảy parabol vật lý trực tiếp; cao/xa hơn -> bật điều hướng bay thông minh!
  if (dy >= -130 && dy <= 40 && Math.abs(dx) <= 210) {
    if (appState.attachedWindowHwnd !== null) {
      setIgnoreWindowCollision(appState.attachedWindowHwnd, 0.55);
    }
    appState.attachedWindowHwnd = null;
    const flightFrames = 36;
    const launch = launchVelocity(dx, dy, flightFrames / HZ, appState);
    appState.velX = clamp(launch.x, -22, 22);
    appState.velY = clamp(launch.y, -34, -8);
    appState.walkDir = dx >= 0 ? 1 : -1;
    appState.squashX = 0.86;
    appState.squashY = 1.18;
    appState.setState('JUMPING');
    spawnParticles(appState.posX, appState.posY - 10, 8, 0x818cf8);
    spawnShockwave(appState.posX, appState.posY, 0x818cf8);
    speak(`Bật nhảy thẳng lên mép "${targetWin.title.slice(0, 24)}"!`);
    return;
  }

  beginSmartWindowFlight(targetWin, targetX, false, true);
}

// Quét đoạn di chuyển để chọn mép đầu tiên, kể cả khi danh sách cửa sổ
// không xếp theo độ cao hoặc vịt đi qua nhiều mép trong cùng một khung hình.
function firstLedge(x0: number, y0: number, x1: number, y1: number, margin: number) {
  if (y1 <= y0) return null;
  let hit: { win: (typeof appState.openWindows)[number]; x: number } | null = null;
  for (const win of appState.openWindows) {
    if (win.is_maximized || win.y < 85 || (win.x <= 10 && win.width >= appState.W - 50)
        || (win.hwnd === ignoreWindowHwnd && ignoreWindowTimer > 0)
        || win.y < y0 || win.y > y1 || (hit && win.y >= hit.win.y)) continue;
    const x = x0 + (x1 - x0) * (win.y - y0) / (y1 - y0);
    if (x >= win.x + margin && x <= win.x + win.width - margin) hit = {win, x};
  }
  return hit;
}

interface RocketFlightTask {
  usesBoots: boolean;
  hwnd: number | null;
  targetTitle: string;
  startX: number;
  startY: number;
  apexX: number;
  apexY: number;
  progress: number;
  duration: number;
  lastWinX: number;
  lastWinY: number;
  /** Physical Newtonian flight controller fields (zero fake linear slide!) */
  phase: 'crouch' | 'boost' | 'hover' | 'descend' | 'land_absorb';
  phaseTime: number;
  vxPx: number;
  vyPx: number;
  landTargetHwnd: number | null;
  landTargetTitle: string;
  landY: number;
}

let activeRocketFlight: RocketFlightTask | null = null;

/**
 * Kích hoạt Tên Lửa Đẩy Lưng (`back_jetpack`): thay vì rơi thẳng xuống,
 * động cơ sau lưng đánh lửa đẩy lệch nhân vật bay ngang/chéo mạnh mẽ qua màn hình!
 */
export function igniteBackJetpackLateralBoost(preferredDir?: number, fromGroundTest = false) {
  cancelWindowSwing();
  activeRocketFlight = null;
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;

  const floorY = getDesktopFloorY();
  const wallLeft = 60;
  const wallRight = Math.max(wallLeft + 120, appState.W - 60);

  let dir: number;
  if (preferredDir !== undefined && Math.abs(preferredDir) > 0.1) {
    dir = preferredDir > 0 ? 1 : -1;
  } else if (Math.abs(appState.velX) > 1.2) {
    dir = appState.velX > 0 ? 1 : -1;
  } else if (appState.posX < wallLeft + 150) {
    dir = 1;
  } else if (appState.posX > wallRight - 150) {
    dir = -1;
  } else {
    dir = appState.walkDir >= 0 ? 1 : -1;
  }

  appState.walkDir = dir;
  // Nhún lấy đà tại chỗ, không dịch chuyển nhân vật lên cao trước khi phóng.
  if (fromGroundTest && floorY - appState.posY < 90) {
    appState.velY = -6 * Math.sqrt(appState.drivePower / appState.bodyMass);
  }
  appState.thrusterThrottle = 1.32;
  appState.thrusterFlightPhase = 'boost';
  appState.setState('PARACHUTING');
  appState.setExpression('happy', 2.8);
  appState.triggerSquash(1.18, 0.86);

  const sc = appState.modelScale || 1;
  spawnShockwave(appState.posX - dir * 18 * sc, appState.posY - 58 * sc, 0xf97316);
  spawnParticles(appState.posX - dir * 20 * sc, appState.posY - 58 * sc, 16, 0xf97316);
  spawnParticles(appState.posX - dir * 24 * sc, appState.posY - 58 * sc, 8, 0x38bdf8);
  playWhooshSound(appState.posX);
  speak(
    fromGroundTest
      ? '[TÊN LỬA LƯNG] Đánh lửa tên lửa sau lưng! Phóng đẩy lệch ngang vút qua màn hình!'
      : '[TÊN LỬA LƯNG] Tên lửa sau lưng đánh lửa! Bị đẩy bay lệch ngang chứ không rơi thẳng xuống đâu!'
  );
}

// Keep position, velocity and remaining resources during an emergency handoff.
function startRescueLanding(useWings: boolean) {
  if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
  if (appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
  if (appState.hasBackJetpack()) clearAccessorySlot3D('back', false, false);
  if (useWings) {
    if (appState.hasLandingUmbrella()) clearAccessorySlot3D('head', false, false);
    if (!appState.hasMiniWings()) equipAccessory3D('mini_wings', false, false);
  } else {
    if (appState.hasMiniWings()) clearAccessorySlot3D('back', false, false);
    if (!appState.hasLandingUmbrella()) equipAccessory3D('rain_umbrella', false, false);
  }
  if (Math.abs(appState.velX) > 0.1) appState.walkDir = Math.sign(appState.velX);
  startAccessoryPhysicsMission('rescue', appState.posX, getDesktopFloorY());
  appState.setState('PARACHUTING');
  appState.thrusterThrottle = 0;
  appState.drive.boots = appState.drive.pack = appState.drive.rpm = 0;
  appState.thrusterFlightPhase = 'idle';
}

// Keep the existing saved clip ID, but use only the force integrator for motion.
let timedFlight = false;
let flyToWindowTargetHwnd: number | null = null;

export function triggerWindowEdgeSlip(
  targetWin: { hwnd: number; title: string } | null,
  slipVx: number,
  reason: 'walk' | 'wind' | 'moved' | 'closed' | 'shaken',
  initialVy = 1.6
): void {
  if (targetWin) {
    setIgnoreWindowCollision(targetWin.hwnd, reason === 'moved' ? 0.45 : 1.45);
  }
  activeSmartLaunch = null;
  activeFoodBite = null;
  setFoodBiteVisual(null);
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;
  appState.velX = clamp(slipVx, -10, 10);
  appState.velY = Math.max(1.4, initialVy);
  // Arm physical mid-air recovery so MicroDuck automatically opens Mini Wings or 12-gore Parachute
  // using real battery/altitude physics instead of falling helplessly when a window is dragged/closed!
  appState.throwLandingPending = true;
  appState.setState('FALLING');
  appState.setExpression('surprised', 2.6);
  spawnParticles(appState.posX, appState.posY - 32, 10, 0xf87171);
  const titleShort = targetWin ? targetWin.title.slice(0, 18) : 'cửa sổ';
  if (reason === 'wind') {
    speak(`[TRƯỢT MÉP CỬA SỔ] Gió mạnh thổi trượt khỏi nóc "${titleShort}" — kích hoạt cánh / dù đáp êm!`);
  } else if (reason === 'walk') {
    speak(`[TRƯỢT MÉP CỬA SỔ] Bước hụt khỏi mép "${titleShort}" — tự động vẫy cánh / bung dù hạ cánh!`);
  } else if (reason === 'closed') {
    speak(`[CỬA SỔ ĐÓNG ĐỘT NGỘT] Mất bệ đỡ "${titleShort}" — tự phản xạ vẫy cánh / bung dù cứu hộ!`);
  } else if (reason === 'shaken') {
    speak(`[TRƯỢT QUÁN TÍNH] Cửa sổ "${titleShort}" bị giật mạnh làm trượt chân — bung cánh / dù giữ thăng bằng!`);
  } else {
    speak(`[HỤT CHÂN] Cửa sổ "${titleShort}" vừa tụt xuống — tự phản xạ bung cánh / dù hạ cánh an toàn!`);
  }
}

export function triggerWindowEdgeSlipTest(): void {
  cancelWindowSwing();
  activeRocketFlight = null;
  appState.activeWindowTask = null;
  const floorY = getDesktopFloorY();
  if (appState.attachedWindowHwnd !== null) {
    const win = appState.openWindows.find((w) => w.hwnd === appState.attachedWindowHwnd) ?? null;
    if (win) {
      const goRight = appState.posX >= win.x + win.width * 0.5;
      appState.walkDir = goRight ? 1 : -1;
      appState.posX = goRight ? win.x + win.width + 8 : win.x - 8;
      triggerWindowEdgeSlip(win, appState.walkDir * 3.4, 'walk');
      return;
    }
  }
  const win = appState.openWindows.find(
    (w) => !w.is_maximized && w.y >= 80 && w.y < floorY - 120 && w.width > 140
  );
  if (win) {
    const goRight = appState.posX <= win.x + win.width * 0.5;
    appState.walkDir = goRight ? 1 : -1;
    appState.posX = goRight ? win.x + win.width + 8 : win.x - 8;
    appState.posY = win.y;
    triggerWindowEdgeSlip(win, appState.walkDir * 3.4, 'walk');
    return;
  }
  // No elevated window open: launch to safe drop height and arm real wing/parachute recovery
  appState.posY = Math.max(110, floorY - 320);
  appState.velX = (appState.walkDir >= 0 ? 1 : -1) * 3.2;
  appState.velY = 2.0;
  appState.throwLandingPending = true;
  appState.setState('FALLING');
  appState.setExpression('surprised', 2.4);
  speak('[THỬ HỤT CHÂN] Đang rơi từ trên cao — tự động bung cánh vẫy hoặc mở dù 12 múi đáp êm!');
}

export function isDesktopFlightActive(): boolean {
  const mission = getLiveAccessoryDynamics().activeMission;
  return (
    appState.state === 'PARACHUTING' &&
    (mission === 'slow_random' ||
      mission === 'slow_copter' ||
      mission === 'fly_to_window' ||
      mission === 'free_roam_flight')
  );
}

export function landDesktopFlight(): void {
  if (!isDesktopFlightActive()) return;
  timedFlight = false;
  const live = getLiveAccessoryDynamics();
  startRescueLanding(live.activeMission === 'slow_random' &&
    (!getAccessoryPhysicsTuning().finiteResources || live.batteryWh > 1e-4));
}

export function triggerDesktopFlight(announce = true): boolean {
  if (isDesktopFlightActive()) return true;
  if (appState.state === 'DRAGGING' || appState.state === 'PARACHUTING') return false;
  const live = getLiveAccessoryDynamics();
  const unlimited = !getAccessoryPhysicsTuning().finiteResources;
  const fuel = unlimited || live.fuelMassKg > 1e-4;
  const battery = unlimited || live.batteryWh > 1e-4;
  if (!fuel && !battery) {
    if (announce) speak('Cần nạp pin hoặc nhiên liệu trước khi cất cánh.');
    return false;
  }
  if (isWaterPoolActive()) triggerStopSwimming(false);
  if (isRlArena3dActive()) stopRlArena3d(false);
  appState.foodTarget = null;
  const rotor = battery && (!fuel || appState.hasBambooCopter() ||
    (!appState.hasBootThrusters() && !appState.hasBackJetpack() && Math.random() < 0.5));
  startPhysicsFlightMission(rotor ? 'slow_copter' : 'slow_random');
  timedFlight = true;
  if (announce) speak(rotor ? 'Cất cánh bằng chong chóng.' : 'Cất cánh bằng bốn tên lửa.');
  return true;
}

// Launch with the current tank and battery. Only the refill control or ground recharge replenishes them.
export function startPhysicsFlightMission(mission: PhysicsFlightMissionId, explicitHwnd?: number) {
  timedFlight = false;
  flyToWindowTargetHwnd = null;
  const slow = mission === 'slow_random' || mission === 'slow_copter';
  const freeRoam = mission === 'free_roam_flight';
  const flyToWin = mission === 'fly_to_window';
  const rotor = mission === 'test_copter_pid' || mission === 'slow_copter';
  const live = getLiveAccessoryDynamics();
  if ((slow || freeRoam) && appState.state === 'PARACHUTING' && live.activeMission === mission) {
    const usingRotorNow = appState.hasBambooCopter() && !appState.hasBootThrusters() && !appState.hasBackJetpack();
    startRescueLanding(!usingRotorNow && (!getAccessoryPhysicsTuning().finiteResources || live.batteryWh > 1e-4));
    return;
  }
  if (mission === 'none') {
    cancelAccessoryPhysicsMission();
    return;
  }

  cancelWindowSwing();
  activeRocketFlight = null;
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;

  const floorY = getDesktopFloorY();
  const wallLeft = 90;
  const wallRight = Math.max(wallLeft + 180, appState.W - 90);
  const safeTargetX = Math.max(wallLeft + 40, Math.min(wallRight - 40, appState.posX));

  if (flyToWin || freeRoam) {
    const unlimited = !getAccessoryPhysicsTuning().finiteResources;
    const hasFuel = unlimited || live.fuelMassKg > 1e-4;
    const hasBat = unlimited || live.batteryWh > 1e-4;
    if (!hasFuel && !hasBat) {
      speak('[VẬT LÝ BAY] Hết cả xăng lẫn pin — hãy bấm Nạp Đầy trước khi cất cánh.');
      return;
    }
    const useRotor =
      hasBat &&
      (!hasFuel ||
        (appState.hasBambooCopter() && !appState.hasBootThrusters() && !appState.hasBackJetpack()));
    if (useRotor) {
      if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
      if (appState.hasBackJetpack() || appState.hasMiniWings()) clearAccessorySlot3D('back', false, false);
      if (!appState.hasBambooCopter()) equipAccessory3D('bamboo_copter', false, false);
    } else {
      if (appState.hasLandingUmbrella() || appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
      if (!appState.hasBootThrusters()) equipAccessory3D('boot_thrusters', false, false);
      if (!appState.hasBackJetpack()) equipAccessory3D('back_jetpack', false, false);
    }

    if (flyToWin) {
      const candidates = appState.openWindows.filter(
        (w) =>
          !w.is_maximized &&
          w.y >= 75 &&
          w.y < floorY - 70 &&
          w.width > 140 &&
          w.width < appState.W - 40
      );
      const picked =
        (explicitHwnd !== undefined
          ? candidates.find((w) => w.hwnd === explicitHwnd)
          : undefined) ||
        candidates.find((w) => w.hwnd === appState.activeWindowHwnd) ||
        candidates[0];

      if (picked) {
        flyToWindowTargetHwnd = picked.hwnd;
        const tx = Math.max(wallLeft + 24, Math.min(wallRight - 24, picked.x + picked.width * 0.5));
        const ty = Math.max(92, picked.y - 52);
        appState.walkDir = tx >= appState.posX ? 1 : -1;
        startAccessoryPhysicsMission('fly_to_window', tx, ty);
        if (appState.posY >= floorY - 1) appState.velX = appState.velY = 0;
        appState.setState('PARACHUTING');
        appState.setExpression('happy', 3.0);
        playWhooshSound(appState.posX);
        speak(
          useRotor
            ? `[BAY LÊN CỬA SỔ · RAPIER3D] Cất cánh bằng chong chóng hướng tới nóc "${picked.title.slice(0, 22)}"!`
            : `[BAY LÊN CỬA SỔ · RAPIER3D] Kích hoạt 4 tên lửa PID bay lên nóc "${picked.title.slice(0, 22)}"!`
        );
        return;
      }
      // Không có cửa sổ mở -> chuyển sang bay lượn tự do trên không
    }

    const roamX =
      appState.posX < (wallLeft + wallRight) * 0.5
        ? Math.min(wallRight - 40, appState.posX + 260)
        : Math.max(wallLeft + 40, appState.posX - 260);
    const roamY = Math.max(135, floorY * 0.36);
    appState.walkDir = roamX >= appState.posX ? 1 : -1;
    startAccessoryPhysicsMission('free_roam_flight', roamX, roamY);
    if (appState.posY >= floorY - 1) appState.velX = appState.velY = 0;
    appState.setState('PARACHUTING');
    appState.setExpression('happy', 3.2);
    playWhooshSound(appState.posX);
    speak(
      useRotor
        ? '[BAY LƯỢN TỰ DO · RAPIER3D] Cất cánh chong chóng bay tuần tra tự do — hết pin sẽ tự bung dù đáp cánh!'
        : '[BAY LƯỢN TỰ DO · RAPIER3D] Cất cánh 4 tên lửa bay lượn tự do — hết xăng sẽ tự vẫy cánh / bung dù hạ cánh!'
    );
    return;
  }

  if (slow || mission === 'test_4rockets_pid' || rotor) {
    if (rotor) {
      if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false, false);
      if (appState.hasBackJetpack() || appState.hasMiniWings()) clearAccessorySlot3D('back', false, false);
      if (!appState.hasBambooCopter()) equipAccessory3D('bamboo_copter', false, false);
    } else {
      if (appState.hasLandingUmbrella() || appState.hasBambooCopter()) clearAccessorySlot3D('head', false, false);
      if (!appState.hasBootThrusters()) equipAccessory3D('boot_thrusters', false, false);
      if (!appState.hasBackJetpack()) equipAccessory3D('back_jetpack', false, false);
    }
    const hoverY = slow ? Math.max(160, floorY - 220) : Math.max(155, floorY * (rotor ? 0.48 : 0.44));
    startAccessoryPhysicsMission(mission, safeTargetX, hoverY);
    if (appState.posY >= floorY - 1) appState.velX = appState.velY = 0;
    appState.setState('PARACHUTING');
    appState.setExpression('happy', 3);
    playWhooshSound(appState.posX);
    return;
  }

  if (mission === 'glide_parachute') {
    // Dù Cứu Hộ Hàng Không 12 Múi (R=58cm, Cd=1.45): phóng lên cao, rơi rồi bung phồng liên tục 0 -> 1!
    clearAccessorySlot3D('feet', true);
    clearAccessorySlot3D('back', true);
    equipAccessory3D('rain_umbrella', true);
    startAccessoryPhysicsMission('glide_parachute', safeTargetX, Math.max(120, floorY - 360));
    const dir = appState.posX < (wallLeft + wallRight) * 0.5 ? 1 : -1;
    appState.walkDir = dir;
    appState.velX = dir * 3.8;
    appState.velY = -19.0;
    appState.setState('PARACHUTING');
    appState.setExpression('happy', 3.0);
    playWhooshSound(appState.posX);
    speak('[THẢ DÙ 12 MÚI] Phóng lên cao, đạt đỉnh rơi rồi tự bung căng Dù Hàng Không 12 múi lượn đáp theo gió 4 hướng!');
    return;
  }

  if (mission === 'glide_wings') {
    // Cánh Robot BDX 2 Đốt (Airfoil Prandtl + 7.2Hz gập cổ tay nhịp nâng!)
    clearAccessorySlot3D('feet', true);
    if (appState.activeHeadAccessory === 'rain_umbrella') {
      clearAccessorySlot3D('head', true);
    }
    equipAccessory3D('mini_wings', true);
    startAccessoryPhysicsMission('glide_wings', safeTargetX, Math.max(130, floorY - 340));
    const dir = appState.posX < (wallLeft + wallRight) * 0.5 ? 1 : -1;
    appState.walkDir = dir;
    appState.velX = dir * 5.2;
    appState.velY = -17.5;
    appState.setState('PARACHUTING');
    appState.setExpression('happy', 3.0);
    playWhooshSound(appState.posX);
    speak('[LƯỢN ĐẬP CÁNH] Phóng lấy đà, xòe cánh 85° đập 7.2Hz sinh lực nâng Prandtl C_L(α) lượn êm xuống đất!');
    return;
  }

  if (mission === 'landing_retroburn') {
    // Hạ Cánh Đốt Hãm SpaceX-Style (Retro-Burn): tắt động cơ khi rơi tự do, tự tính h_stop = v²/(2a) đánh lửa đúng lúc!
    if (appState.activeHeadAccessory === 'rain_umbrella') {
      clearAccessorySlot3D('head', true);
    }
    equipAccessory3D('boot_thrusters', true);
    equipAccessory3D('back_jetpack', true);
    startAccessoryPhysicsMission('landing_retroburn', safeTargetX, floorY);
    appState.velX = (Math.random() - 0.5) * 2.2;
    appState.velY = -20.0;
    appState.setState('PARACHUTING');
    appState.setExpression('happy', 3.0);
    playWhooshSound(appState.posX);
    speak('[HẠ CÁNH RETRO-BURN] Phóng cao tắt máy rơi tự do — sẽ tự tính khoảng cách phanh h_stop và đánh lửa đốt hãm sát đất!');
  }
}

export function triggerAccessoryComboTest() {
  const summary = computeActivePhysicsSummary();
  if (summary.comboId === 'bare_onnx') {
    speak('Hiện chưa đeo phụ kiện vật lý — Vịt đang chạy 100% file ONNX gốc!');
    return;
  }

  // Tổ hợp trượt Patin (trượt phản lực, cất cánh đường băng Patin + Cánh, lướt Patin nhẹ bẫng...)
  if (summary.hasRollers) {
    cancelWindowSwing();
    activeRocketFlight = null;
    appState.activeWindowTask = null;
    const wallLeft = 65;
    const wallRight = Math.max(wallLeft + 140, appState.W - 65);
    appState.walkDir = appState.posX < (wallLeft + wallRight) * 0.5 ? 1 : -1;
    appState.setState('WALKING');
    triggerGroundComboBoost(3.4);
    appState.setExpression('happy', 3.0);
    spawnShockwave(appState.posX, appState.posY - 12, 0xf97316);
    playWhooshSound(appState.posX);
    speak(`[TỔ HỢP VẬT LÝ] ${summary.comboLabel} (${summary.totalMassKg.toFixed(2)} kg · ${summary.surfaceLabel})!`);
    return;
  }

  if (appState.canTakeOff()) {
    triggerClimbWindow();
    return;
  }

  // Chỉ Cánh Robot / Ô dù -> nhảy bật nhẹ tại chỗ để bung cánh lượn thử theo gió
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.velX = appState.walkDir * 3.4;
  appState.velY = -10.5 / Math.sqrt(Math.max(0.7, summary.massRatio));
  appState.setState('PARACHUTING');
  appState.setExpression('happy', 2.6);
  spawnShockwave(appState.posX, appState.posY - 40, 0xf97316);
  playWhooshSound(appState.posX);
  speak(`[TỔ HỢP VẬT LÝ] ${summary.comboLabel} · Gió ${summary.wind.dirLabelVi} (${summary.wind.windKmh.toFixed(0)} km/h)!`);
}

export function triggerClimbWindow(explicitHwnd?: number) {
  if (!appState.canTakeOff()) {
    speak('Cần chong chóng hoặc tên lửa để cất cánh. Dù và cánh chỉ giúp hạ xuống khi thả từ trên cao.');
    return;
  }
  if (getAccessoryPhysicsTuning().flightDynamics) {
    startPhysicsFlightMission('fly_to_window', explicitHwnd);
    return;
  }
  if (explicitHwnd === undefined) {
    startPhysicsFlightMission(appState.hasBambooCopter() ? 'slow_copter' : 'slow_random');
    return;
  }
  // Không tiêu hao năng lượng hoặc rời bệ nếu động cơ không thắng được trọng lực.
  if (poweredAcceleration(-1, appState).acceleration >= 0) {
    speak('Chưa đủ lực cất cánh. Hãy tăng công suất hoặc giảm khối lượng trong Vật lý & Tự động.');
    return;
  }
  cancelWindowSwing();
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;
  appState.changeEnergy(-6);

  const candidates = appState.openWindows.filter(
    (w) =>
      !w.is_maximized &&
      w.y >= 45 &&
      w.y < appState.H - 100 &&
      w.width > 160 &&
      w.width < appState.W - 40
  );

  let targetHwnd: number | null = null;
  let targetTitle = 'không trung';
  let apexX: number;
  let apexY: number;
  let lastWinX = 0;
  let lastWinY = 0;

  if (candidates.length > 0) {
    const activeWin = candidates.find((w) => w.hwnd === appState.activeWindowHwnd);
    const targetWin = explicitHwnd
      ? candidates.find((w) => w.hwnd === explicitHwnd) || candidates[0]
      : activeWin || candidates[0];

    targetHwnd = targetWin.hwnd;
    targetTitle = targetWin.title.slice(0, 22);
    const midWinX = targetWin.x + targetWin.width * 0.5;
    apexX = Math.max(80, Math.min(appState.W - 80, midWinX + (Math.random() - 0.5) * 40));
    apexY = Math.max(60, targetWin.y - 120);
    lastWinX = targetWin.x;
    lastWinY = targetWin.y;
  } else {
    // Không có cửa sổ nổi -> Chuyển sang chế độ Rocket Bay Tuần Tra & Nhảy Dù Tự Do
    const minX = 120;
    const maxX = Math.max(minX + 80, appState.W - 120);
    if (appState.posX < appState.W * 0.5) {
      const spanStart = Math.max(minX, appState.W * 0.52);
      apexX = spanStart + Math.random() * Math.max(40, maxX - spanStart);
    } else {
      const spanEnd = Math.min(maxX, appState.W * 0.48);
      apexX = minX + Math.random() * Math.max(40, spanEnd - minX);
    }
    apexY = 95 + Math.random() * 130;
  }

  activeRocketFlight = {
    usesBoots: appState.hasBootThrusters(),
    hwnd: targetHwnd,
    targetTitle,
    startX: appState.posX,
    startY: appState.posY,
    apexX,
    apexY,
    progress: 0,
    duration: 1.45,
    lastWinX,
    lastWinY,
    phase: 'crouch',
    phaseTime: 0,
    vxPx: 0,
    vyPx: 0,
    landTargetHwnd: null,
    landTargetTitle: '',
    landY: getDesktopFloorY(),
  };

  showParachute(false);
  showJetpack(!appState.hasBambooCopter());
  appState.thrusterFlightPhase = 'crouch';
  appState.thrusterThrottle = 0.25;
  appState.setState('FLYING_ROCKET');
  appState.setExpression('happy', 3.0);
  appState.walkDir = apexX >= appState.posX ? 1 : -1;

  spawnShockwave(appState.posX, appState.posY, appState.hasBootThrusters() ? 0x38bdf8 : 0xf97316);
  spawnParticles(appState.posX, appState.posY - 12, 10, appState.hasBootThrusters() ? 0x38bdf8 : 0xf97316);
  playWhooshSound(appState.posX);
  if (appState.hasBambooCopter() && !appState.hasBootThrusters() && !appState.hasBackJetpack()) {
    speak('[CHONG CHÓNG] Đang tăng tốc cánh quạt để cất cánh.');
  } else if (targetHwnd !== null) {
    speak(
      appState.hasBootThrusters()
        ? `[IRON MAN THRUSTERS] Kích hoạt tên lửa 2 bàn chân! Cất cánh phản lực lên nóc "${targetTitle}"!`
        : `[JETPACK] Kích hoạt động cơ phản lực rocket đôi! Phun lửa bay chéo vút lên nóc "${targetTitle}"!`
    );
  } else {
    const glide = appState.getAirGlideAccessory();
    speak(
      glide === 'back_jetpack'
        ? '[TÊN LỬA LƯNG] Đánh lửa tên lửa sau lưng phóng đẩy lệch ngang qua màn hình!'
        : glide === 'boot_thrusters'
          ? '[IRON MAN THRUSTERS] Đốt động cơ 2 bàn chân bay vút lên không trung & chuẩn bị đốt hãm hạ cánh!'
          : glide === 'both'
            ? '[JETPACK] Kích hoạt phản lực bay tuần tra & chuẩn bị vỗ cánh + quay chong chóng lượn xuống!'
            : glide === 'mini_wings'
              ? '[JETPACK] Kích hoạt phản lực bay tuần tra không trung & chuẩn bị bung cánh robot cam lượn xuống!'
              : glide === 'bamboo_copter'
                ? '[JETPACK] Kích hoạt phản lực bay tuần tra & chuẩn bị quay chong chóng tre hạ cánh!'
                : '[JETPACK] Kích hoạt phản lực bay tuần tra không trung!',
    );
  }
}

export function stepPhysicsAndRoam(delta: number) {
  appState.stateTimer += delta;
  if (ignoreWindowTimer > 0) {
    ignoreWindowTimer = Math.max(0, ignoreWindowTimer - delta);
    if (ignoreWindowTimer === 0) {
      ignoreWindowHwnd = null;
    }
  }
  if (appState.speechLipSyncTimer > 0) {
    appState.speechLipSyncTimer = Math.max(0, appState.speechLipSyncTimer - delta);
  }
  if (appState.expressionTimer > 0) {
    appState.expressionTimer = Math.max(0, appState.expressionTimer - delta);
    if (appState.expressionTimer === 0) {
      appState.expressionMood = 'neutral';
    }
  }

  const ceilingY = 75;
  const floorY = getDesktopFloorY();
  const wallLeft = 50;
  const wallRight = appState.W - 50;

  // Đồng bộ khối lượng tổng m(t) = dry + phụ kiện + nhiên liệu (từ physics_core_3d) vào trọng lực/quán tính
  const physSummary = computeActivePhysicsSummary(appState.attachedWindowHwnd !== null);
  appState.bodyMass = Math.max(0.65, physSummary.massRatio);

  // Hồi nhiên liệu (250g) & pin (4.5Wh) tự động khi đang nghỉ trên sàn hoặc cửa sổ
  if (
    appState.state !== 'PARACHUTING' &&
    appState.state !== 'FLYING_ROCKET' &&
    appState.state !== 'WALKING'
  ) {
    const isGroundedNow =
      appState.state === 'IDLE' ||
      appState.state === 'SITTING_WINDOW' ||
      appState.state === 'SLEEP' ||
      appState.state === 'TIRED';
    stepAccessoryResourcesIdle(delta, isGroundedNow);
    const ld = getLiveAccessoryDynamics();
    appState.drive.pack = ld.backJetThrottle * 1.2;
    appState.drive.boots = ld.bootJetThrottle * 1.2;
    appState.drive.wingLoad = ld.wingThrottle;
    appState.drive.rpm = ld.copterThrottle;
  }

  if (stepDesktopIconDrag(delta)) {
    return;
  }

  if (
    isGooseModeActive() ||
    appState.isMigratedOut ||
    (isP2pSessionActive() && appState.state !== 'DRAGGING')
  ) {
    cancelWindowSwing();
    return;
  }

  if (appState.state === 'DRAGGING') {
    cancelFetchBall3D();
    cancelClackStandoff();
    if (timedFlight) { timedFlight = false; cancelAccessoryPhysicsMission(); }
  } else if (isFetchBallActive() || isClackStandoffActive()) {
    cancelWindowSwing();
    return;
  }

  if (appState.state === 'DRAGGING') {
    fallPeakImpactVy = 0;
    fallLastVelX = 0;
    cancelWindowSwing();
  } else if (stepWindowSwing(delta)) {
    return;
  }

  if (appState.activeWindowTask !== null) {
    stepActiveWindowTask(delta);
    return;
  }

  if (appState.state === 'SWIMMING') {
    return;
  }

  if (stepDuckMapInfiltration(delta)) {
    return;
  }

  // Chế độ Nấp Mép Màn Hình (Screen Edge Peek / Focus Mode)
  if (appState.isEdgePeekMode && appState.state !== 'DRAGGING') {
    if (timedFlight) { timedFlight = false; cancelAccessoryPhysicsMission(); }
    cancelWindowSwing();
    showParachute(false);
    showJetpack(false);
    clearLadder();
    appState.attachedWindowHwnd = null;
    appState.walkDir = -1;
    const distCursor = Math.hypot(
      appState.globalCursorX - appState.posX,
      appState.globalCursorY - (appState.posY - 80 * appState.modelScale)
    );
    const targetX = distCursor < 110 ? Math.max(80, appState.W - 64) : Math.max(80, appState.W - 18);
    appState.posX += (targetX - appState.posX) * Math.min(1, delta * 9);
    appState.posY += (floorY - appState.posY) * Math.min(1, delta * 9);
    appState.velX = 0;
    appState.velY = 0;
    appState.setState('IDLE');
    return;
  }

  if (appState.state === 'DRAGGING') {
    fallPeakImpactVy = 0;
    fallLastVelX = 0;
    cancelWindowSwing();
    showParachute(false);
    showJetpack(false);
    clearLadder();
    activeRocketFlight = null;
    activeSantaSleighRide = null;
    if (isWaterPoolActive()) {
      triggerStopSwimming(false);
    }
    if (isRlArena3dActive()) {
      stopRlArena3d(false);
    }
  } else if (activeSantaSleighRide) {
    const s = activeSantaSleighRide;
    s.elapsed += delta;
    s.snowTimer += delta;
    const p = Math.min(1, s.elapsed / s.duration);
    const ease = 0.5 - 0.5 * Math.cos(p * Math.PI);
    const arcLift = Math.sin(p * Math.PI) * Math.min(220, appState.H * 0.28);
    appState.posX = s.startX + (s.targetX - s.startX) * ease;
    appState.posY = s.startY + (s.targetY - s.startY) * ease - arcLift;
    appState.walkDir = s.dir;
    appState.facingAngle = s.dir * 0.48;
    appState.velX = 0;
    appState.velY = 0;

    if (s.snowTimer >= 0.06) {
      s.snowTimer = 0;
      const tailX = appState.posX - s.dir * 45 * appState.modelScale;
      spawnParticles(tailX, appState.posY - 18, 2, 0xe0f2fe);
      spawnParticles(tailX, appState.posY - 28, 1, 0xfacc15);
    }

    if (p >= 1) {
      activeSantaSleighRide = null;
      appState.posX = s.targetX;
      appState.posY = s.targetY;
      appState.nextRoamDuration = appState.getAutoActionDelay();
      appState.setState('IDLE');
    }
    return;
  }

  if (isRlArena3dActive()) {
    return;
  }

  if (
    (appState.state === 'DANCING' ||
      appState.state === 'WAVING' ||
      appState.state === 'HEADPAT' ||
      appState.state === 'SCANNING' ||
      appState.state === 'ALERT') &&
    appState.stateTimer > 3.6
  ) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
  } else if (appState.state === 'EATING' && appState.stateTimer > 2.4) {
    if (appState.attachedWindowHwnd === null && appState.posY < floorY - 5) {
      const glide = appState.getAirGlideAccessory();
      if (glide !== null && appState.posY < floorY - 55) {
        if (glide === 'back_jetpack') {
          igniteBackJetpackLateralBoost();
          return;
        }
        appState.velY = 1.8;
        appState.velX = 0;
        appState.setState('PARACHUTING');
        speak(
          glide === 'boot_thrusters'
            ? 'Ăn no rồi, đốt hãm tên lửa chân đáp xuống nhẹ nhàng thôi!'
            : glide === 'bamboo_copter'
              ? 'Ăn no rồi, quay chong chóng tre bay nhẹ xuống thôi!'
              : 'Ăn no rồi, hạ nhẹ xuống thôi!'
        );
      } else {
        appState.velY = 0.8;
        appState.velX = 0;
        appState.setState('FALLING');
      }
    } else {
      appState.nextRoamDuration = appState.getAutoActionDelay();
      appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    }
  } else if (
    appState.state === 'BACKFLIP' &&
    appState.stateTimer > (isRealMicroDuckMounted() ? 2.45 : 1.55)
  ) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
  } else if (
    appState.state === 'SPIN' &&
    (isRealMicroDuckMounted()
      ? appState.stateTimer > 4.35 || (appState.stateTimer > 1.2 && appState.activeRlPolicy !== 'spin')
      : appState.stateTimer > 1.55)
  ) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
  } else if (appState.state === 'RADAR' && appState.stateTimer > 3.8) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
  } else if (appState.state === 'SLEEP' && appState.stateTimer > 15.0) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    fireAnimationTrigger('event', 'duck_wake', 'enter');
    speak('Oáp... MicroDuck thức dậy rồi!');
  } else if (
    appState.state === 'TIRED' &&
    ((appState.energy >= 65 && appState.stateTimer > 18) || appState.stateTimer > 32)
  ) {
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    fireAnimationTrigger('event', 'duck_wake', 'enter');
    speak('Đã nghỉ khỏe lại rồi, tiếp tục chiến đấu thôi!');
  }

  // Cập nhật các thanh hoạt động (Năng lượng & Độ no) theo trạng thái
  if (appState.state === 'WALKING' || appState.state === 'PUSHING' || appState.state === 'PULLING') {
    appState.changeEnergy(-1.8 * delta);
    appState.changeHunger(-0.6 * delta);
  } else if (appState.state === 'JUMPING' || appState.state === 'DANCING') {
    appState.changeEnergy(-3.8 * delta);
    appState.changeHunger(-1.2 * delta);
  } else if (appState.state === 'SLEEP') {
    appState.changeEnergy(3.5 * delta);
    appState.changeHunger(-0.15 * delta);
  } else if (appState.state === 'TIRED') {
    // Hồi phục chậm rãi để người dùng quan sát kỹ hoạt động thở dốc và cạn năng lượng
    appState.changeEnergy(1.2 * delta);
    appState.changeHunger(-0.15 * delta);
  } else if (appState.state === 'SITTING_WINDOW') {
    appState.changeEnergy(0.8 * delta);
    appState.changeHunger(-0.2 * delta);
  } else if (appState.state === 'IDLE') {
    appState.changeEnergy(0.25 * delta);
    appState.changeHunger(-0.2 * delta);
  }

  // Quá mệt khi đi bộ hoặc đứng yên -> chuyển sang TIRED
  if (appState.energy <= 20 && (appState.state === 'WALKING' || appState.state === 'IDLE')) {
    appState.setState('TIRED');
    appState.setExpression('sad', 5.0);
    speak('Phù... cạn pin rồi! Tớ hết sạch năng lượng, ngồi thở một lúc đã...');
    // KHÔNG tự động thả đồ ăn ở đây để người dùng ngắm nhân vật mệt mỏi
  }

  // Tự động rơi đồ ăn ngẫu nhiên trên màn hình:
  // Tần suất chậm để người dùng có thể quan sát trạng thái đói & cạn pin
  // Chỉ tự động thả khi đói kiệt sức (< 15% sau 360s) hoặc định kỳ chậm (> 840s / 14 phút)
  if (!appState.foodTarget) {
    foodTimer += delta;
    if ((appState.hunger < 15 && foodTimer > 360) || foodTimer > 840) {
      foodTimer = 0;
      triggerSpawnRandomFood(true);
    }
  }

  // Hiệu ứng hạt theo trạng thái đặc biệt
  if (appState.state === 'DANCING' && Math.random() < delta * 6) {
    const colors = [0xf472b6, 0x38bdf8, 0xfbbf24, 0x34d399];
    spawnParticles(
      appState.posX,
      appState.posY - 110,
      1,
      colors[Math.floor(Math.random() * colors.length)]
    );
  } else if (appState.state === 'SCANNING' && Math.random() < delta * 5) {
    spawnParticles(appState.posX, appState.posY - 105, 1, 0x38bdf8);
  } else if (appState.state === 'ALERT' && Math.random() < delta * 7) {
    spawnParticles(appState.posX, appState.posY - 115, 1, 0xf87171);
  } else if (appState.state === 'EATING' && Math.random() < delta * 6) {
    spawnParticles(appState.posX, appState.posY - 95, 1, 0xfbbf24);
  } else if (appState.state === 'TIRED' && Math.random() < delta * 3.2) {
    // Hạt mồ hôi / tia điện yếu khi kiệt pin
    spawnParticles(appState.posX + (Math.random() - 0.5) * 16, appState.posY - 105, 1, 0x60a5fa);
  }

  // Đồng bộ vật lý vị trí đồ ăn với cửa sổ OS thật:
  // - Kéo cửa sổ -> đồ ăn trượt theo mép cửa sổ
  // - Đóng/thu nhỏ/phóng to cửa sổ -> đồ ăn rơi thật theo trọng lực xuống cửa sổ bên dưới hoặc mặt sàn Taskbar!
  if (appState.foodTarget && !activeFoodBite) {
    const ft = appState.foodTarget;
    if (ft.hwnd != null) {
      const hostWin = appState.openWindows.find((w) => w.hwnd === ft.hwnd);
      const validHost =
        hostWin &&
        !hostWin.is_maximized &&
        hostWin.y >= 70 &&
        hostWin.width >= 120 &&
        hostWin.width < appState.W - 35;
      if (validHost && hostWin) {
        const pad = Math.min(48, Math.max(24, hostWin.width * 0.16));
        const off = clamp(ft.winOffsetX ?? hostWin.width * 0.5, pad, Math.max(pad, hostWin.width - pad));
        ft.winOffsetX = off;
        ft.x = clamp(hostWin.x + off, wallLeft + 18, wallRight - 18);
        ft.y = hostWin.y;
        ft.velY = 0;
      } else {
        ft.hwnd = null;
        ft.velY = Math.max(1.8, ft.velY ?? 0);
      }
    }
    if (ft.hwnd == null && ft.y < floorY) {
      const prevFoodY = ft.y;
      const nextVy = Math.min(22, (ft.velY ?? 0) + appState.gravity * HZ * delta * 0.85);
      ft.velY = nextVy;
      const nextFoodY = Math.min(floorY, prevFoodY + nextVy * HZ * delta);
      const foodLedge = firstLedge(ft.x, prevFoodY, ft.x, nextFoodY, 20);
      if (foodLedge) {
        ft.x = foodLedge.x;
        ft.y = foodLedge.win.y;
        ft.hwnd = foodLedge.win.hwnd;
        ft.winOffsetX = ft.x - foodLedge.win.x;
        ft.winTitle = foodLedge.win.title;
        ft.velY = 0;
      } else {
        ft.y = nextFoodY;
        if (ft.y >= floorY) {
          ft.y = floorY;
          ft.velY = 0;
        }
      }
    }
  }

  // Tiến trình ngoạm & nhai đồ ăn 3 nhịp chân thực ngay tại đầu mỏ (không biến mất từ xa!)
  if (activeFoodBite) {
    if (!appState.foodTarget || appState.state === 'DRAGGING') {
      activeFoodBite = null;
      setFoodBiteVisual(null);
    } else {
      activeFoodBite.elapsed += delta;
      const s = appState.modelScale || 1.0;
      const t = activeFoodBite.elapsed;
      const beakX = appState.posX + appState.walkDir * 22 * s;
      const beakY = appState.posY - 76 * s;
      const foodX = appState.foodTarget.x;
      const foodY = appState.foodTarget.y - 18 * s;

      if (t < 0.24) {
        // Nhịp 0: Cúi mỏ há rộng sát đồ ăn trước khi ngoạm
        const u = t / 0.24;
        setFoodBiteVisual({
          active: true,
          scale: 1.0,
          targetX: foodX + (beakX - foodX) * u * 0.35,
          targetY: foodY + (beakY - foodY) * u * 0.35,
          wobble: 0.25,
        });
      } else {
        // 3 nhịp ngoạm thật: đồ ăn kéo sát vào mỏ và nhỏ dần theo từng miếng cắn
        const nextStage = t < 0.56 ? 1 : t < 0.88 ? 2 : 3;
        if (nextStage > activeFoodBite.biteStage) {
          activeFoodBite.biteStage = nextStage;
          appState.squashX = 1.12;
          appState.squashY = 0.88;
          spawnParticles(beakX, beakY, 6, 0xfbbf24);
          if (nextStage === 1) {
            playDuckQuackSound(appState.posX);
          }
        }
        const scaleByBite = nextStage === 1 ? 0.74 : nextStage === 2 ? 0.42 : 0.14;
        setFoodBiteVisual({
          active: true,
          scale: scaleByBite,
          targetX: beakX,
          targetY: beakY,
          wobble: 1.0,
        });
      }

      if (t >= activeFoodBite.duration) {
        finishFoodBiteSequence();
      }
      return;
    }
  }

  // Chỉ bắt đầu ngoạm khi mỏ Vịt thực sự đã đứng sát đồ ăn trên cùng bề mặt (không ngoạm từ xa!)
  if (
    appState.foodTarget &&
    appState.state !== 'DRAGGING' &&
    appState.state !== 'EATING' &&
    appState.state !== 'PARACHUTING' &&
    appState.state !== 'FALLING'
  ) {
    const s = appState.modelScale || 1.0;
    const dx = appState.foodTarget.x - appState.posX;
    const dy = appState.foodTarget.y - appState.posY;
    if (Math.abs(dx) <= 28 * s && Math.abs(dy) <= 22 * s) {
      startFoodBiteSequence();
      return;
    }
  }

  // Hủy kế hoạch cất cánh điều hướng cửa sổ nếu đang kéo thả hoặc kiệt sức
  if (appState.state === 'DRAGGING' || appState.state === 'TIRED') {
    activeSmartLaunch = null;
  }

  // Thực thi Pha Khởi Hành Vật Lý Điều Hướng Cửa Sổ OS:
  // Nhún gối lấy đà (crouch) -> Nhảy bật thật (jump_takeoff) -> Kích hoạt Cánh / Chong chóng / Tên lửa giữa không trung!
  if (activeSmartLaunch && appState.state !== 'DRAGGING') {
    const plan = activeSmartLaunch;
    if (plan.forFood && !appState.foodTarget) {
      activeSmartLaunch = null;
    } else {
      const liveWin =
        plan.targetHwnd !== null
          ? appState.openWindows.find((w) => w.hwnd === plan.targetHwnd && !w.is_maximized)
          : null;
      if (plan.targetHwnd !== null && !liveWin) {
        // Cửa sổ mục tiêu vừa đóng ngay lúc chuẩn bị nhảy!
        activeSmartLaunch = null;
        if (appState.posY < floorY - 30) {
          triggerWindowEdgeSlip(null, appState.walkDir * 1.4, 'closed');
        } else {
          appState.setState('IDLE');
          speak('[ĐIỀU HƯỚNG CỬA SỔ] Cửa sổ mục tiêu vừa đóng trước lúc cất cánh — hủy đường bay!');
        }
        return;
      }

      if (liveWin) {
        const prefX = plan.forFood && appState.foodTarget ? appState.foodTarget.x : undefined;
        const ap = computeSmartWindowApproach(liveWin, prefX, wallLeft, wallRight);
        plan.targetX = ap.tx;
        plan.targetY = ap.ty;
      }

      plan.timer -= delta;
      if (plan.phase === 'crouch') {
        appState.velX = 0;
        appState.velY = 0;
        appState.walkDir = plan.targetX >= appState.posX ? 1 : -1;
        appState.squashX = 1.14;
        appState.squashY = 0.86;
        if (plan.timer <= 0) {
          // Pha 2: Bật nhảy vật lý thật rời sàn / mép cửa sổ cũ
          if (plan.leavingHwnd !== null) {
            setIgnoreWindowCollision(plan.leavingHwnd, 0.75);
          }
          appState.attachedWindowHwnd = null;
          appState.attachedLedgeOffsetY = 0;
          const dxLaunch = plan.targetX - appState.posX;
          appState.velX = clamp(dxLaunch * 0.015, -5.2, 5.2);
          appState.velY = -11.4;
          appState.squashX = 0.88;
          appState.squashY = 1.16;
          appState.setState('JUMPING');
          playJumpSound(appState.posX);
          spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
          plan.phase = 'jump_takeoff';
          plan.timer = 0.15;
        }
        return;
      }

      if (plan.phase === 'jump_takeoff') {
        // Bay tự do ngắn theo quỹ đạo nhảy trước khi đánh lửa tên lửa / bung cánh giữa không trung
        advanceFall(appState, appState, delta);
        appState.posX = clamp(appState.posX, wallLeft, wallRight);
        appState.posY = Math.max(ceilingY, Math.min(floorY, appState.posY));

        if (plan.timer <= 0) {
          const propMode = ensurePropulsionForSmartWindowFlight();
          flyToWindowTargetHwnd = plan.targetHwnd;
          flyToWindowForFood = plan.forFood;
          flyToWindowLastRect = liveWin
            ? { hwnd: liveWin.hwnd, x: liveWin.x, y: liveWin.y }
            : null;
          activeSmartLaunch = null;

          startAccessoryPhysicsMission('fly_to_window', plan.targetX, plan.targetY);
          appState.setState('PARACHUTING');
          appState.setExpression('happy', 3.2);
          playWhooshSound(appState.posX);
          const scL = appState.modelScale || 1;
          spawnParticles(
            appState.posX,
            appState.posY - 26 * scL,
            10,
            propMode === 'rockets' ? 0xf97316 : propMode === 'copter' ? 0xfde047 : 0x38bdf8
          );
          const propLabel =
            propMode === 'rockets'
              ? 'tên lửa phản lực PID'
              : propMode === 'copter'
                ? 'chong chóng tre'
                : 'cánh robot đập nâng';
          speak(
            `[BAY LÊN CỬA SỔ] Kích hoạt ${propLabel} bay tới mép "${plan.targetTitle.slice(0, 20)}"!`
          );
        }
        return;
      }
    }
  }

  // Điều hướng tự động tới đồ ăn bằng Vật lý Cửa sổ OS thật (KHÔNG còn bậc năng lượng ảo!)
  if (
    appState.foodTarget &&
    !activeSmartLaunch &&
    appState.state !== 'DRAGGING' &&
    appState.state !== 'FALLING' &&
    appState.state !== 'JUMPING' &&
    appState.state !== 'EATING' &&
    appState.state !== 'PARACHUTING' &&
    appState.state !== 'FLYING_ROCKET' &&
    appState.state !== 'TIRED'
  ) {
    const ft = appState.foodTarget;
    const dx = ft.x - appState.posX;
    const dy = ft.y - appState.posY;
    const sameSurface =
      (ft.hwnd != null && ft.hwnd === appState.attachedWindowHwnd) ||
      (ft.hwnd == null && appState.attachedWindowHwnd === null && Math.abs(dy) <= 32);

    if (sameSurface) {
      // Đang ở cùng mặt sàn Taskbar hoặc cùng mép cửa sổ với đồ ăn -> dùng chế độ WALKING (ONNX thật!) tiến thẳng tới ăn
      appState.walkDir = dx >= 0 ? 1 : -1;
      if (appState.state !== 'WALKING') {
        appState.setState('WALKING');
      }
      // Không return sớm -> để nhánh WALKING bên dưới chạy bước chân ONNX & kiểm tra trượt mép cửa sổ thật!
    } else if (dy > 38 && appState.attachedWindowHwnd !== null) {
      // Đồ ăn ở THẤP hơn (trên sàn hoặc cửa sổ thấp hơn) -> đi tới mép cửa sổ gần đồ ăn rồi nhảy xuống & bung cánh/dù đáp êm!
      const curAttachedHwnd = appState.attachedWindowHwnd;
      const curWin = appState.openWindows.find((w) => w.hwnd === curAttachedHwnd);
      if (curWin) {
        const edgeMargin = 14;
        const targetEdgeX = dx > 0 ? curWin.x + curWin.width - edgeMargin : curWin.x + edgeMargin;
        const distToEdge = Math.abs(appState.posX - targetEdgeX);
        if (distToEdge > 24) {
          appState.walkDir = targetEdgeX >= appState.posX ? 1 : -1;
          if (appState.state !== 'WALKING') appState.setState('WALKING');
        } else {
          // Tới mép cửa sổ -> rời mép & bật cánh / dù lượn xuống hướng về đồ ăn!
          setIgnoreWindowCollision(curAttachedHwnd, 1.5);
          appState.attachedWindowHwnd = null;
          appState.attachedLedgeOffsetY = 0;
          appState.walkDir = dx >= 0 ? 1 : -1;
          appState.velX = clamp(dx * 0.012, -4.5, 4.5);
          appState.velY = 2.0;
          appState.throwLandingPending = true;
          appState.setState('FALLING');
          speak('[HẠ CÁNH LẤY ĐỒ ĂN] Rời mép cửa sổ — bung cánh / dù lượn xuống lấy đồ ăn!');
          return;
        }
      } else {
        triggerWindowEdgeSlip(null, clamp(dx * 0.01, -3.5, 3.5), 'closed');
        return;
      }
    } else if (ft.hwnd != null) {
      // Đồ ăn đang nằm trên mép một cửa sổ OS khác (cao hơn hoặc ngang tầng khác) -> Quét & lập đường bay vật lý!
      const targetWin = appState.openWindows.find((w) => w.hwnd === ft.hwnd && !w.is_maximized);
      if (targetWin) {
        beginSmartWindowFlight(targetWin, ft.x, true, false);
        return;
      }
    } else if (dy < -32) {
      // Đồ ăn đang rơi dở trên không -> đứng nhìn & tiến theo trục ngang đón ở sàn
      appState.walkDir = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > 40 && appState.state !== 'WALKING') {
        appState.setState('WALKING');
      }
    }
  }

  checkProximityWindowPush();

  // Xử lý bay phản lực chuẩn vật lý Newton + điều khiển PD (Co gối lấy đà -> Gia tốc đẩy -> Lơ lửng TVC -> Đốt hãm tiếp đất!)
  if (activeRocketFlight !== null && appState.state !== 'DRAGGING') {
    const lostBoots = activeRocketFlight.usesBoots && !appState.hasBootThrusters();
    const insufficientLift = poweredAcceleration(-1, appState).acceleration >= 0;
    if (activeRocketFlight.phase !== 'land_absorb' && (!appState.canTakeOff() || lostBoots || insufficientLift)) {
      // Đổi phụ kiện hoặc tải trọng giữa chừng. Giữ đà và để phần còn lại hãm rơi.
      showJetpack(false);
      activeRocketFlight = null;
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'idle';
      if (appState.posY >= floorY && appState.velY >= 0) {
        appState.posY = floorY;
        appState.velX = appState.velY = 0;
        appState.setState('IDLE');
      } else {
        appState.setState(appState.getAirGlideAccessory() ? 'PARACHUTING' : 'FALLING');
      }
      return;
    }
    let targetLabel = activeRocketFlight.targetTitle;
    if (activeRocketFlight.hwnd !== null && activeRocketFlight.phase !== 'land_absorb') {
      const curWin = appState.openWindows.find((w) => w.hwnd === activeRocketFlight!.hwnd);
      if (!curWin) {
        showJetpack(false);
        activeRocketFlight = null;
        const glide = appState.getAirGlideAccessory();
        if (glide !== null) {
          if (glide === 'back_jetpack') {
            igniteBackJetpackLateralBoost();
            return;
          }
          appState.thrusterFlightPhase = 'hover';
          appState.setState('PARACHUTING');
          speak(
            glide === 'boot_thrusters'
              ? 'Cửa sổ mục tiêu đã đóng, đốt hãm tên lửa bên chân hạ cánh an toàn!'
              : glide === 'bamboo_copter'
                ? 'Cửa sổ mục tiêu đã đóng, quay chong chóng tre hạ cánh an toàn nhé!'
                : 'Cửa sổ mục tiêu đã đóng, hạ cánh an toàn nhé!'
          );
        } else {
          appState.thrusterThrottle = 0;
          appState.thrusterFlightPhase = 'idle';
          appState.setState('FALLING');
          speak('Ối! Cửa sổ mục tiêu đóng mất rồi — rơi tự do xuống đây!');
        }
        return;
      }

      const shiftX = Math.abs(curWin.x - activeRocketFlight.lastWinX);
      const shiftY = Math.abs(curWin.y - activeRocketFlight.lastWinY);
      if (shiftX > 25 || shiftY > 25) {
        showJetpack(false);
        const lastX = activeRocketFlight.lastWinX;
        setIgnoreWindowCollision(curWin.hwnd, 1.8);
        activeRocketFlight = null;
        appState.thrusterThrottle = 0;
        appState.thrusterFlightPhase = 'idle';
        appState.velX = Math.sign(curWin.x - lastX) * 5.0;
        appState.velY = 2.0;
        appState.setState('FALLING');
        appState.setExpression('surprised', 3.0);
        spawnParticles(appState.posX, appState.posY - 35, 14, 0xf87171);
        speak(`Úi! Cửa sổ "${curWin.title.slice(0, 18)}" bị di chuyển đột ngột làm nhiễu luồng phản lực!`);
        return;
      }
      activeRocketFlight.lastWinX = curWin.x;
      activeRocketFlight.lastWinY = curWin.y;
      targetLabel = curWin.title.slice(0, 20);
    }

    const dt = delta;
    const rf = activeRocketFlight;
    rf.phaseTime += dt;
    const isThruster = appState.hasBootThrusters();
    const sc = appState.modelScale || 1;
    const resistance = appState.airDrag / appState.bodyMass;
    const maxSteer = 900 * appState.drivePower / appState.bodyMass;

    // Giữ tỉ lệ khối cứng chuẩn robot ONNX (không bóp méo hoạt hình!)
    appState.squashX = 1.0;
    appState.squashY = 1.0;

    if (rf.phase === 'crouch') {
      // PHA 1: Co gối chuẩn bị trên mặt sàn & khởi động tua-bin phản lực (0.36s)
      appState.thrusterFlightPhase = 'crouch';
      const spool = Math.min(1, rf.phaseTime / 0.36);
      appState.thrusterThrottle = 0.22 + spool * 0.78;
      if (Math.random() < dt * 28) {
        const sideSign = Math.random() < 0.5 ? -1 : 1;
        spawnParticles(
          appState.posX + sideSign * (18 + spool * 14) * sc,
          appState.posY - 4 * sc,
          1,
          isThruster ? 0x38bdf8 : 0xf97316
        );
      }
      if (rf.phaseTime >= 0.36) {
        rf.phase = 'boost';
        rf.phaseTime = 0;
        rf.vyPx = -145; // Nhún bật chân nhẹ khi rời mặt đất
        rf.vxPx = 0;
        appState.thrusterFlightPhase = 'boost';
        appState.thrusterThrottle = 1.35;
        spawnShockwave(appState.posX, appState.posY, isThruster ? 0x38bdf8 : 0xf97316);
      }
      return;
    }

    if (rf.phase === 'boost') {
      // PHA 2: Gia tốc đẩy Newton + PD kiểm soát độ cao đỉnh (tăng tốc thật từ 0 rồi giảm tốc êm ở đỉnh!)
      appState.thrusterFlightPhase = 'boost';
      const errY = rf.apexY - appState.posY; // âm khi cần bay lên
      const errX = rf.apexX - appState.posX;
      const ayCmd = Math.max(-1380, Math.min(540, errY * 6.8 - rf.vyPx * 3.8));
      const axCmd = Math.max(-680, Math.min(680, errX * 3.8 - rf.vxPx * 2.8));

      const motor = poweredAcceleration(ayCmd, appState);
      rf.vyPx += (motor.acceleration - resistance * rf.vyPx) * dt;
      rf.vxPx += (clamp(axCmd, -maxSteer, maxSteer) - resistance * rf.vxPx) * dt;


      appState.posX = Math.max(wallLeft, Math.min(wallRight, appState.posX + rf.vxPx * dt));
      appState.posY = Math.max(48, Math.min(floorY, appState.posY + rf.vyPx * dt));
      appState.velX = rf.vxPx / HZ;
      appState.velY = rf.vyPx / HZ;
      if (Math.abs(rf.vxPx) > 12) appState.walkDir = rf.vxPx >= 0 ? 1 : -1;

      // Cường độ ngọn lửa tỷ lệ thuận lực đẩy F_thrust = m*(g - ay)!
      const thrustRatio = motor.throttle;
      appState.thrusterThrottle = thrustRatio;

      if (Math.random() < dt * (18 + thrustRatio * 14)) {
        const footSide = Math.random() < 0.5 ? -20 : 20;
        spawnParticles(
          appState.posX + footSide * sc,
          appState.posY - 3 * sc,
          1,
          isThruster ? (Math.random() < 0.65 ? 0x38bdf8 : 0xe0f2fe) : 0xf97316
        );
      }

      const reachedApex =
        (Math.abs(errY) < 24 && Math.abs(rf.vyPx) < 95) || rf.phaseTime >= 2.2;
      if (reachedApex) {
        rf.phase = 'hover';
        rf.phaseTime = 0;
        appState.thrusterFlightPhase = 'hover';
      }
      return;
    }

    if (rf.phase === 'hover') {
      // PHA 3: Lơ lửng thăng bằng PD trên đỉnh & căn chỉnh trục ngang (0.75s)
      appState.thrusterFlightPhase = 'hover';
      const hoverTargetY = rf.apexY + Math.sin(rf.phaseTime * 5.2) * 5;
      const ayHover = Math.max(-620, Math.min(540, (hoverTargetY - appState.posY) * 9.5 - rf.vyPx * 5.2));
      const axHover = Math.max(-460, Math.min(460, (rf.apexX - appState.posX) * 4.5 - rf.vxPx * 3.8));
      const motor = poweredAcceleration(ayHover, appState);
      rf.vyPx += (motor.acceleration - resistance * rf.vyPx) * dt;
      rf.vxPx += (clamp(axHover, -maxSteer, maxSteer) - resistance * rf.vxPx) * dt;
      appState.posX = Math.max(wallLeft, Math.min(wallRight, appState.posX + rf.vxPx * dt));
      appState.posY = Math.max(48, Math.min(floorY, appState.posY + rf.vyPx * dt));
      appState.velX = rf.vxPx / HZ;
      appState.velY = rf.vyPx / HZ;
      appState.thrusterThrottle = motor.throttle;

      if (Math.random() < dt * 20) {
        const footSide = Math.random() < 0.5 ? -20 : 20;
        spawnParticles(
          appState.posX + footSide * sc,
          appState.posY - 2 * sc,
          1,
          isThruster ? 0x38bdf8 : 0xf97316
        );
      }

      if (rf.phaseTime >= 0.72) {
        if (isThruster) {
          // Với Tên Lửa Chân Iron Man: chuyển sang pha đốt hãm hạ cánh Newton thực thụ!
          rf.phase = 'descend';
          rf.phaseTime = 0;
          speak(
            rf.hwnd !== null
              ? `[IRON MAN THRUSTERS] Cân bằng tên lửa 2 bên chân, đốt hãm đáp xuống "${targetLabel}"!`
              : '[IRON MAN THRUSTERS] Đang đốt hãm tên lửa 2 bên chân hạ cánh chuẩn vật lý!'
          );
        } else {
          // Có Cánh Robot / Chong Chóng Tre thì bay lượn hạ cánh, không có phụ kiện thì rơi tự do theo trọng lực!
          const hadWindowTarget = rf.hwnd !== null;
          const glideMode = appState.getAirGlideAccessory();
          showJetpack(false);
          activeRocketFlight = null;
          appState.thrusterThrottle = 0;
          appState.thrusterFlightPhase = 'idle';
          appState.velX = rf.vxPx / 60;
          if (glideMode !== null) {
            if (glideMode === 'back_jetpack') {
              igniteBackJetpackLateralBoost();
              return;
            }
            appState.setState('PARACHUTING');
            const shockColor = glideMode === 'bamboo_copter' ? 0xfde047 : 0xf97316;
            spawnShockwave(appState.posX, appState.posY, shockColor);
            if (glideMode === 'both') {
              speak(
                hadWindowTarget
                  ? `[BAY ĐÔI] Vừa quay chong chóng tre vừa vỗ cánh robot đáp xuống nóc "${targetLabel}"!`
                  : '[BAY ĐÔI] Vừa quay chong chóng tre vừa vỗ cánh robot lượn êm xuống đất!'
              );
            } else if (glideMode === 'mini_wings') {
              speak(
                hadWindowTarget
                  ? `[CÁNH ROBOT] Vỗ cánh robot cam lượn êm xuống nóc "${targetLabel}"!`
                  : '[CÁNH ROBOT] Vỗ cánh robot cam hạ cánh nhẹ nhàng!'
              );
            } else {
              speak(
                hadWindowTarget
                  ? `[CHONG CHÓNG TRE] Quay tít chong chóng tre đáp xuống nóc "${targetLabel}"!`
                  : '[CHONG CHÓNG TRE] Chong chóng tre quay vù vù hạ cánh êm ru!'
              );
            }
          } else {
            appState.setState('FALLING');
            speak(
              hadWindowTarget
                ? `Hết lực đẩy phản lực — tiếp đất tự do xuống nóc "${targetLabel}"!`
                : 'Hết lực đẩy và không đeo cánh/chong chóng — rơi tự do xuống đất đây!'
            );
          }
        }
      }
      return;
    }

    if (rf.phase === 'descend') {
      // PHA 4: Đốt hãm hạ cánh Iron Man / SpaceX (Retro-burn PD flare sát mặt đất!)
      appState.thrusterFlightPhase = 'hover';
      const prevX = appState.posX, prevY = appState.posY;
      const targetSurfaceY = firstLedge(prevX, prevY, prevX, floorY, 24)?.win.y ?? floorY;
      const altPx = Math.max(0, targetSurfaceY - appState.posY);
      // Tốc độ hạ cánh mục tiêu giảm dần khi độ cao < 160px (SpaceX hover-slam flare!)
      const desiredVy = Math.max(46, Math.min(230, altPx * 1.35 + 32));
      const ayDesc = Math.max(-920, Math.min(620, (desiredVy - rf.vyPx) * 6.5));
      const axDesc = Math.max(-420, Math.min(420, -rf.vxPx * 4.2));

      const motor = poweredAcceleration(ayDesc, appState);
      rf.vyPx += (motor.acceleration - resistance * rf.vyPx) * dt;
      rf.vxPx += (clamp(axDesc, -maxSteer, maxSteer) - resistance * rf.vxPx) * dt;
      appState.posX = Math.max(wallLeft, Math.min(wallRight, appState.posX + rf.vxPx * dt));
      appState.posY += rf.vyPx * dt;
      appState.velX = rf.vxPx / HZ;
      appState.velY = rf.vyPx / HZ;

      const flareBoost = altPx < 130 ? (1 - altPx / 130) * 0.35 : 0;
      appState.thrusterThrottle = motor.throttle;

      if (Math.random() < dt * (20 + flareBoost * 45)) {
        const footSide = Math.random() < 0.5 ? -20 : 20;
        spawnParticles(
          appState.posX + footSide * sc,
          appState.posY - 2 * sc,
          1,
          Math.random() < 0.65 ? 0x38bdf8 : 0xe0f2fe
        );
      }

      const contact = firstLedge(prevX, prevY, appState.posX, Math.min(appState.posY, floorY), 24);
      if (contact || appState.posY >= floorY) {
        const landingWin = contact?.win;
        const touchdownY = landingWin?.y ?? floorY;
        if (contact) appState.posX = contact.x;
        appState.posY = touchdownY;
        rf.vyPx = 0;
        rf.vxPx = 0;
        appState.velX = 0;
        appState.velY = 0;
        rf.phase = 'land_absorb';
        rf.phaseTime = 0;
        rf.landY = touchdownY;
        rf.landTargetHwnd = landingWin ? landingWin.hwnd : null;
        rf.landTargetTitle = landingWin ? landingWin.title : '';
        appState.thrusterThrottle = 0;
        appState.thrusterFlightPhase = 'land_absorb';
        spawnShockwave(appState.posX, touchdownY, 0x38bdf8);
        spawnParticles(appState.posX, touchdownY - 6, 12, 0x38bdf8);
      }
      return;
    }

    if (rf.phase === 'land_absorb') {
      // PHA 5: Nhún gối hấp thụ xung lực tiếp đất (0.28s) rồi trả mượt về ONNX RL!
      appState.posY = rf.landY;
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'land_absorb';
      if (rf.phaseTime >= 0.28) {
        const landedWin =
          rf.landTargetHwnd !== null
            ? appState.openWindows.find((w) => w.hwnd === rf.landTargetHwnd)
            : null;
        showJetpack(false);
        activeRocketFlight = null;
        appState.thrusterFlightPhase = 'idle';
        appState.thrusterThrottle = 0;
        if (rf.landTargetHwnd !== null && (!landedWin || Math.abs(landedWin.y - rf.landY) > 5 ||
            appState.posX < landedWin.x || appState.posX > landedWin.x + landedWin.width)) {
          appState.setState(appState.getAirGlideAccessory() ? 'PARACHUTING' : 'FALLING');
          return;
        }
        if (landedWin) {
          appState.posY = landedWin.y;
          appState.attachedWindowHwnd = landedWin.hwnd;
          appState.attachedOffsetX = appState.posX - landedWin.x;
          appState.attachedLedgeOffsetY = 0;
          appState.attachedWinTitle = landedWin.title;
          appState.setState('SITTING_WINDOW');
          speak(`[IRON MAN] Tiếp đất cân bằng hoàn hảo lên "${landedWin.title.slice(0, 22)}"!`);
        } else {
          appState.setState('IDLE');
          speak('[IRON MAN] Đốt hãm tên lửa 2 bên chân tiếp đất chuẩn vật lý!');
        }
      }
      return;
    }
    return;
  }

  if (appState.state === 'PARACHUTING') {
    if (isPhysicsFlightClipPlaying()) {
      return;
    }
    if (timedFlight && isDesktopFlightActive() && getLiveAccessoryDynamics().missionElapsedSec >= 10.5) {
      landDesktopFlight();
    }
    const prevY = appState.posY;
    const glideMode = appState.getAirGlideAccessory();
    if (glideMode === null) {
      // Đã bỏ hoàn toàn dù: nếu không còn phụ kiện bay/lượn trên người -> rơi tự do ngay!
      showParachute(false);
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'idle';
      appState.setState('FALLING');
      return;
    }
    const gear = {
      pack: appState.hasBackJetpack(), boots: appState.hasBootThrusters(),
      wings: appState.hasMiniWings(), rotor: appState.hasBambooCopter(), umbrella: appState.hasLandingUmbrella(),
    };
    // Động lực học 6-DOF từ physics_core_3d: Tsiolkovsky Fuel + LiPo Wh + Prandtl Airfoil + Coaxial Rotor + 4-Way Wind!
    const prevX = appState.posX;
    const ldPre = getLiveAccessoryDynamics();
    if (ldPre.activeMission === 'fly_to_window' && flyToWindowTargetHwnd !== null) {
      const targetWin = appState.openWindows.find((w) => w.hwnd === flyToWindowTargetHwnd);
      if (targetWin && !targetWin.is_maximized && targetWin.y >= 70) {
        const jumpDx =
          flyToWindowLastRect && flyToWindowLastRect.hwnd === targetWin.hwnd
            ? Math.abs(targetWin.x - flyToWindowLastRect.x)
            : 0;
        const jumpDy =
          flyToWindowLastRect && flyToWindowLastRect.hwnd === targetWin.hwnd
            ? Math.abs(targetWin.y - flyToWindowLastRect.y)
            : 0;
        flyToWindowLastRect = { hwnd: targetWin.hwnd, x: targetWin.x, y: targetWin.y };

        // Nếu người dùng giật mạnh cửa sổ đúng lúc vịt đang hãm hạ cánh sát mép -> bật phản xạ cứu hộ cánh/dù!
        if (ldPre.missionPhase === 'retroburn' && (jumpDx > 42 || jumpDy > 36)) {
          flyToWindowTargetHwnd = null;
          flyToWindowLastRect = null;
          flyToWindowForFood = false;
          const useWings = !getAccessoryPhysicsTuning().finiteResources || ldPre.batteryWh > 1e-4;
          speak(
            `[PHẢN XẠ CỨU HỘ] Cửa sổ "${targetWin.title.slice(0, 18)}" bị kéo đột ngột khi đang hạ cánh — bật ${useWings ? 'cánh vẫy' : 'dù'} cứu hộ!`
          );
          startRescueLanding(useWings);
          return;
        }

        const prefX =
          flyToWindowForFood && appState.foodTarget && appState.foodTarget.hwnd === targetWin.hwnd
            ? appState.foodTarget.x
            : undefined;
        const { tx, ty } = computeSmartWindowApproach(targetWin, prefX, wallLeft, wallRight);
        setAccessoryFlightTarget(tx, ty);
      } else {
        // Cửa sổ mục tiêu vừa bị đóng / thu nhỏ / phóng to giữa lúc vịt đang bay lên!
        flyToWindowTargetHwnd = null;
        flyToWindowLastRect = null;
        flyToWindowForFood = false;
        const useWings = !getAccessoryPhysicsTuning().finiteResources || ldPre.batteryWh > 1e-4;
        speak(
          `[PHẢN XẠ CỨU HỘ] Cửa sổ mục tiêu vừa đóng giữa chuyến bay — tự bật ${useWings ? 'vẫy cánh' : 'bung dù'} đáp cánh an toàn!`
        );
        startRescueLanding(useWings);
        return;
      }
    }
    const surface = firstLedge(prevX, prevY, prevX, floorY, 24)?.win.y ?? floorY;
    const altAboveSurface = Math.max(0, surface - appState.posY);
    const aRes = stepAirborneAccessoryDynamics(
      delta,
      appState.stateTimer,
      appState.velX,
      appState.velY,
      altAboveSurface,
      wallLeft,
      wallRight,
      floorY
    );

    const ld = getLiveAccessoryDynamics();
    if (aRes.landingAid) {
      startRescueLanding(aRes.landingAid === 'wings');
      return;
    }
    if (aRes.statusMessage) speak(aRes.statusMessage);
    const drive = appState.drive;
    drive.time += delta;
    drive.pack = ld.backJetThrottle * 1.25;
    drive.boots = ld.bootJetThrottle * 1.25;
    drive.rpm = ld.copterRpm / getAccessoryPhysicsTuning().copterMaxRpm;
    drive.wingLoad = ld.wingThrottle;
    drive.pitch = Math.max(0, aRes.pitchRad) * 1.45;
    drive.phase = ld.wingPhaseRad;

    appState.velX = aRes.vxPxPerFrame;
    appState.velY = aRes.vyPxPerFrame;
    appState.posX += appState.velX * HZ * delta;
    appState.posY += appState.velY * HZ * delta;
    appState.thrusterThrottle = Math.max(ld.backJetThrottle, ld.bootJetThrottle);
    appState.thrusterFlightPhase =
      ld.backJetThrottle > 0.65 || ld.bootJetThrottle > 0.8 ? 'boost' : 'hover';

    if (aRes.shouldExitToFreeFall) {
      showParachute(false);
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'idle';
      appState.setState('FALLING');
      return;
    }

    const sc = appState.modelScale || 1;
    if (appState.posY < ceilingY) {
      appState.posY = ceilingY;
      appState.velY = Math.max(0, appState.velY);
    }
    if (appState.posX < wallLeft || appState.posX > wallRight) {
      appState.walkDir = appState.posX < wallLeft ? 1 : -1;
      appState.posX = clamp(appState.posX, wallLeft, wallRight);
      appState.velX = appState.walkDir * Math.abs(appState.velX) * appState.bounceFactor;
      if (drive.pack > 0.25) spawnShockwave(appState.posX, appState.posY - 56 * sc, 0xf97316);
    }
    if (Math.random() < delta * drive.pack * 36) {
      spawnParticles(appState.posX - appState.walkDir * 24 * sc, appState.posY - 56 * sc, 1,
        Math.random() < 0.5 ? 0xf97316 : 0xfbbf24);
    }
    if (Math.random() < delta * drive.boots * 32) {
      spawnParticles(appState.posX + (Math.random() < 0.5 ? -14 : 14) * sc, appState.posY - 2 * sc, 1, 0x38bdf8);
    }
    if ((aRes.wingFlapActive || aRes.copterSpinActive) && Math.random() < delta * 8) {
      const rotor = aRes.copterSpinActive && (!aRes.wingFlapActive || Math.random() < 0.5);
      spawnParticles(appState.posX + (Math.random() - 0.5) * 52 * sc, appState.posY - (rotor ? 128 : 72) * sc, 1,
        rotor ? 0xfde047 : 0x7dd3fc);
    }
    const landing = firstLedge(prevX, prevY, appState.posX, Math.min(appState.posY, floorY), 24);
    if (landing) {
      const {win, x} = landing;
      const impact = Math.max(0, appState.velY);
      appState.posX = x;
      showParachute(false);
      if (ld.activeMission === 'rescue' && gear.umbrella) clearAccessorySlot3D('head', false, false);
      cancelAccessoryPhysicsMission();
      appState.posY = win.y;
      appState.velX = 0;
      appState.velY = 0;
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'idle';
      appState.attachedWindowHwnd = win.hwnd;
      appState.attachedOffsetX = appState.posX - win.x;
      appState.attachedLedgeOffsetY = 0;
      appState.attachedWinTitle = win.title;
      const compression = Math.min(0.22, impact * 0.025 * Math.sqrt(appState.bodyMass));
      appState.triggerSquash(1 + compression, 1 - compression);
      playLandSound(appState.posX);
      appState.setState('SITTING_WINDOW');
      if (impact > 8.5) {
        triggerRealMicroDuckFallImpact(impact, 0);
      }
      return;
    }
    if (appState.posY >= floorY) {
      // Trong pha cất cánh (takeoff) 1.5s đầu: sàn đỡ thân vịt trong lúc cánh quạt/tên lửa tăng vòng tua đạt T > Mg!
      if (ld.missionPhase === 'takeoff' && ld.missionElapsedSec < 1.5) {
        appState.posY = floorY;
        appState.velY = Math.min(0, appState.velY);
        return;
      }
      if (ld.missionPhase === 'takeoff' && ld.missionElapsedSec >= 1.5) {
        const sNow = computeActivePhysicsSummary(false);
        cancelAccessoryPhysicsMission();
        appState.posY = floorY;
        appState.velX = 0;
        appState.velY = 0;
        appState.thrusterThrottle = 0;
        appState.thrusterFlightPhase = 'idle';
        appState.setState('IDLE');
        speak(
          `Không đủ lực nâng để cất cánh (T/W = ${sNow.twRatio.toFixed(2)} < 1.0)! Hãy tăng Bán kính / RPM Chong Chóng hoặc giảm khối lượng.`
        );
        return;
      }
      showParachute(false);
      if (ld.activeMission === 'rescue' && gear.umbrella) clearAccessorySlot3D('head', false, false);
      cancelAccessoryPhysicsMission();
      appState.posY = floorY;
      appState.velX = 0;
      appState.thrusterThrottle = 0;
      appState.thrusterFlightPhase = 'idle';
      const impact = Math.max(0, appState.velY);
      appState.velY = 0;
      const compression = Math.min(0.22, impact * 0.026 * Math.sqrt(appState.bodyMass));
      appState.triggerSquash(1 + compression, 1 - compression);
      playLandSound(appState.posX);
      if (gear.boots && drive.boots > 0.15) {
        spawnParticles(appState.posX, floorY - 8, 8, 0x38bdf8);
      }
      appState.setState('IDLE');
      if (impact > 8.5) {
        triggerRealMicroDuckFallImpact(impact, 0);
        appState.setExpression('surprised', 2.0);
        speak(`Tiếp đất mạnh (${(impact * 0.19).toFixed(1)} m/s) — mất cân bằng, đang tự đứng dậy!`);
      }
    }
    return;
  }

  if (appState.state === 'FALLING' || appState.state === 'JUMPING') {
    const prevY = appState.posY;
    // Chuyển tiếp VẬT LÝ LIÊN TỤC khi đang rơi (KHÔNG bật hiệu ứng giả tạo, KHÔNG giữ vận tốc ảo, KHÔNG shockwave giả!):
    // - Dù 12 múi: chỉ bắt đầu bung phồng liên tục 0->1 khi đang rơi đủ nhanh (velY > 4.8) & còn đủ độ cao (> 85px)
    // - Cánh Robot: bắt đầu đón khí động học khi có vận tốc rơi (> 4.5) & độ cao > 75px
    // - Tên Lửa / Chong Chóng: chỉ tự kích hoạt đốt hãm Retro-Burn khi PID Cân Bằng đang BẬT và rơi đủ nhanh (> 5.2)!
    const autoGlide = appState.getAirGlideAccessory();
    const physTuning = getAccessoryPhysicsTuning();
    const altBelow = floorY - appState.posY;
    if (appState.state === 'FALLING' && appState.throwLandingPending) {
      const surface = firstLedge(appState.posX, appState.posY, appState.posX, floorY, 24)?.win.y ?? floorY;
      const clearance = surface - appState.posY;
      if (appState.velY > 2.4 && clearance > 60) {
        const aid = thrownLandingAid(appState.velY, clearance);
        if (aid) {
          appState.throwLandingPending = false;
          startRescueLanding(aid === 'wings');
          return;
        }
      }
    } else if (appState.state === 'FALLING' && autoGlide !== null && altBelow > 75) {
      const hasChute = appState.hasLandingUmbrella();
      const hasWing = appState.hasMiniWings();
      const hasPowered = appState.hasBootThrusters() || appState.hasBambooCopter() || appState.hasBackJetpack();

      const shouldEngageChute = hasChute && appState.velY > 4.8 && altBelow > 90;
      const shouldEngageWing = hasWing && appState.velY > 4.5 && altBelow > 75;
      const shouldEngagePidBrake = hasPowered && physTuning.pidBalanceEnabled && appState.velY > 5.2 && altBelow > 85;

      if (shouldEngageChute || shouldEngageWing || shouldEngagePidBrake) {
        if (shouldEngagePidBrake && !hasChute && !hasWing) {
          startAccessoryPhysicsMission('landing_retroburn', appState.posX, floorY);
        }
        // Giữ nguyên 100% (velX, velY) lúc chuyển pha -> động cơ spool dần từ 0 và dù phồng dần 0->1!
        appState.setState('PARACHUTING');
        return;
      }
    }
    if (appState.velY > fallPeakImpactVy) {
      fallPeakImpactVy = appState.velY;
      fallLastVelX = appState.velX;
    }
    // Đuôi hạt lấp lánh khi bay nhanh
    if (Math.hypot(appState.velX, appState.velY) > 10 && Math.random() < 0.45) {
      spawnParticles(appState.posX, appState.posY - 70, 1, 0xa78bfa);
    }
    velUpdate: {
      const prevX = appState.posX;
      const startVy = appState.velY;
      advanceFall(appState, appState, delta);
      // Gió 4 hướng thực sự đẩy lệch quỹ đạo rơi/nhảy theo tỷ lệ diện tích cản / khối lượng
      const airWind = computeAmbientScreenWindDrift(delta, true, false);
      appState.velX += airWind.dvxPxPerFrame;
      appState.velY += airWind.dvyPxPerFrame;

      if (appState.posX < wallLeft) {
        appState.posX = wallLeft;
        appState.velX = Math.abs(appState.velX) * appState.bounceFactor;
      } else if (appState.posX > wallRight) {
        appState.posX = wallRight;
        appState.velX = -Math.abs(appState.velX) * appState.bounceFactor;
      }

      if (appState.posY < ceilingY) {
        appState.posY = ceilingY;
        if (appState.velY < 0) appState.velY = 0;
      }

      const landing = firstLedge(prevX, prevY, appState.posX, Math.min(appState.posY, floorY), 6);
      if (landing) {
        const {win, x} = landing;
        appState.posX = x;
        const impactVy = Math.abs(appState.velY);
        const peakVy = Math.max(impactVy, fallPeakImpactVy);
        const hitVx = Math.abs(appState.velX) > Math.abs(fallLastVelX) ? appState.velX : fallLastVelX;
        fallPeakImpactVy = 0;
        fallLastVelX = 0;
        appState.posY = win.y;
        appState.velX = 0;
        appState.velY = 0;
        appState.attachedWindowHwnd = win.hwnd;
        appState.attachedOffsetX = appState.posX - win.x;
        appState.attachedLedgeOffsetY = 0;
        appState.attachedWinTitle = win.title;
        appState.attachedZoneLabel = '';
        appState.triggerSquash(
          Math.min(1.28, 1.12 + impactVy * 0.008),
          Math.max(0.76, 0.88 - impactVy * 0.007)
        );
        spawnShockwave(appState.posX, win.y, 0x38bdf8);
        playLandSound(appState.posX);
        appState.setState('SITTING_WINDOW');
        if (peakVy > 9.5) {
          if (
            triggerRealMicroDuckFallImpact(peakVy, hitVx) ||
            triggerRealOrionFallImpact(peakVy, hitVx)
          ) {
            appState.setExpression('surprised', 2.2);
          }
        }
        if (impactVy > 13) {
          fireAnimationTrigger('event', 'duck_land_heavy', 'enter');
        }
        if (lastLandedWinHwnd !== win.hwnd || performance.now() - lastLandedTime > 4000) {
          speak(`Đang ngồi nghỉ trên: ${appState.attachedWinTitle.slice(0, 26)}`);
          lastLandedWinHwnd = win.hwnd;
          lastLandedTime = performance.now();
        }
        break velUpdate;
      }

      if (appState.posY >= floorY) {
        const contact = floorContact(prevY, startVy, floorY, delta, appState);
        const impactVy = contact.impact;
        if (impactVy > fallPeakImpactVy) {
          fallPeakImpactVy = impactVy;
          fallLastVelX = appState.velX;
        }
        appState.posY = floorY;
        if (contact.rebound > 0) {
          appState.triggerSquash(
            Math.min(1.30, 1.14 + impactVy * 0.009),
            Math.max(0.74, 0.86 - impactVy * 0.008)
          );
          spawnShockwave(appState.posX, floorY, 0x38bdf8);
          playLandSound(appState.posX);
          appState.velY = -contact.rebound;
          const after = {posX:0,posY:floorY,velX:0,velY:appState.velY};
          advanceFall(after, appState, contact.remaining);
          appState.posY = Math.min(floorY, after.posY);
          appState.velY = after.velY;
          appState.velX *= 0.72;
        } else {
          if (impactVy > 3.0) {
            appState.triggerSquash(1.16, 0.86);
            spawnShockwave(appState.posX, floorY, 0x38bdf8);
            playLandSound(appState.posX);
          }
          const peakVy = Math.max(impactVy, fallPeakImpactVy);
          const hitVx = Math.abs(appState.velX) > Math.abs(fallLastVelX) ? appState.velX : fallLastVelX;
          fallPeakImpactVy = 0;
          fallLastVelX = 0;
          appState.velY = 0;
          appState.velX = 0;
          appState.setState('IDLE');
          if (peakVy > 7.5) {
            if (
              triggerRealMicroDuckFallImpact(peakVy, hitVx) ||
              triggerRealOrionFallImpact(peakVy, hitVx)
            ) {
              appState.setExpression('surprised', 2.2);
              speak('Ui da! Ngã đau quá, đợi mình tự đứng dậy đã...');
            }
          }
          if (impactVy > 11.5) {
            fireAnimationTrigger('event', 'duck_land_heavy', 'enter');
          }
        }
      }
    }
  } else if (appState.state === 'WALKING') {
    const isRealRlWalking =
      appState.builtinModelType === 'microduck' &&
      appState.microduckRlMode &&
      !appState.currentVrm &&
      !appState.currentGlbScene &&
      isRealMicroDuckMounted() &&
      isMicroDuckRlReady();

    const isRealOrionWalking =
      appState.builtinModelType === 'orion' &&
      !appState.currentVrm &&
      !appState.currentGlbScene &&
      isRealOrionMounted() &&
      isOrionIkReady();

    const isRealJumperWalking =
      appState.builtinModelType === 'jumper' &&
      !appState.currentVrm &&
      !appState.currentGlbScene &&
      isRealJumperMounted() &&
      isJumperRlReady();

    const onWinWalk = appState.attachedWindowHwnd !== null;
    const groundWind = computeAmbientScreenWindDrift(delta, false, onWinWalk);
    {
      const summary = computeActivePhysicsSummary(onWinWalk);
      const ldWind = getLiveAccessoryDynamics();
      const dirSign = appState.walkDir >= 0 ? 1 : -1;
      setMicroDuckAmbientWind({
        forceForwardN: ldWind.forceWindXN * dirSign,
        forceLateralN: 0,
        forceVerticalN: ldWind.forceWindZN * 0.35,
        surfaceMu: summary.surfaceMu,
        windTier: groundWind.windTier,
      });
    }
    if (!isRealRlWalking && !isRealOrionWalking && !isRealJumperWalking) {
      const isExhausted = appState.energy <= 25;
      const isMicroDuckFast =
        appState.builtinModelType === 'microduck' &&
        !appState.currentVrm &&
        !appState.currentGlbScene &&
        !isExhausted &&
        (appState.duckCrouchRoll || appState.foodTarget !== null || appState.stateTimer > 1.8);
      const speed = (isExhausted ? 0.75 : (isMicroDuckFast ? 4.3 : 1.65)) * groundWind.walkSpeedScale;
      appState.posX += appState.walkDir * speed;

      if (isMicroDuckFast && Math.random() < 0.38) {
        spawnDriftSmoke(appState.posX, appState.posY, -appState.walkDir);
      }
    }

    // Cộng hưởng Động lực học phụ kiện mặt đất (Patin ma sát taskbar vs cửa sổ + Tên Lửa Lưng + Cánh cất cánh đường băng!)
    const gRes = stepGroundAccessoryDynamics(
      delta,
      true,
      appState.attachedWindowHwnd !== null,
      wallLeft,
      wallRight
    );
    if (gRes.statusMessage) {
      speak(gRes.statusMessage);
    }
    const gDyn = getLiveAccessoryDynamics();
    appState.drive.pack = gDyn.backJetThrottle * 1.2;
    appState.drive.wingLoad = gDyn.wingThrottle;
    appState.drive.rpm = gDyn.copterThrottle;
    appState.drive.pitch = Math.max(0, gRes.pitchBiasRad) * 1.5;
    appState.drive.phase = (appState.drive.phase + delta * (12 + 16 * gDyn.wingThrottle)) % (2 * Math.PI);

    if (Math.abs(gRes.dxPx) > 0.01) {
      // Nếu đang chạy ONNX thật thì cộng thêm phần trượt quán tính/tên lửa ngoài bước chân roller.onnx!
      const boostBlend = isRealRlWalking ? 0.68 : 1.0;
      appState.posX += gRes.dxPx * boostBlend;
    }
    // Tầng 1-2: Trượt gió trên sàn trơn / Patin + hiệu ứng cản/đẩy ngược-xuôi chiều đi khi ONNX đang bước!
    if (Math.abs(groundWind.groundSlideDxPx) > 0.02) {
      appState.posX = Math.max(wallLeft, Math.min(wallRight, appState.posX + groundWind.groundSlideDxPx));
    } else if (isRealRlWalking && Math.abs(groundWind.walkSpeedScale - 1.0) > 0.04) {
      appState.posX = Math.max(
        wallLeft,
        Math.min(wallRight, appState.posX + appState.walkDir * (groundWind.walkSpeedScale - 1.0) * 1.45)
      );
    }
    const gSc = appState.modelScale || 1;
    if (gRes.exhaustActive && Math.random() < delta * 28) {
      spawnParticles(
        appState.posX - appState.walkDir * 22 * gSc,
        appState.posY - 54 * gSc,
        1,
        Math.random() < 0.55 ? 0xf97316 : 0xfbbf24
      );
    }
    if (gRes.driftSpark) {
      spawnShockwave(appState.posX, appState.posY - 12 * gSc, 0xf59e0b);
      spawnParticles(appState.posX, appState.posY - 8 * gSc, 10, 0xfbbf24);
      playWhooshSound(appState.posX);
    }
    if (gRes.shouldTakeoff) {
      // Đủ tốc độ trượt patin + lực nâng khí động học cánh/chong chóng > Trọng lượng Mg -> TÁCH BÁNH CẤT CÁNH THẬT!
      appState.attachedWindowHwnd = null;
      appState.attachedLedgeOffsetY = 0;
      appState.velX = gRes.vxPxPerFrame;
      appState.velY = gRes.takeoffVyPxPerFrame;
      appState.setState('PARACHUTING');
      appState.setExpression('happy', 3.0);
      spawnShockwave(appState.posX, appState.posY - 14 * gSc, 0x38bdf8);
      spawnParticles(appState.posX, appState.posY - 22 * gSc, 14, 0xf97316);
      playWhooshSound(appState.posX);
      speak('[CẤT CÁNH ĐƯỜNG BĂNG] Trượt patin đạt tốc độ tạo lực nâng L > Mg — tách bánh bay lên rồi!');
      return;
    }

    if (appState.attachedWindowHwnd !== null) {
      const targetWin = appState.openWindows.find(
        (w) => w.hwnd === appState.attachedWindowHwnd
      );
      if (targetWin) {
        const leftLedge = targetWin.x;
        const rightLedge = targetWin.x + targetWin.width;

        // Đi hết thanh ngang (ra khỏi phạm vi vật lý mép cửa sổ) -> trượt chân & tự vẫy cánh / bung dù đáp êm!
        if (appState.posX < leftLedge - 4 || appState.posX > rightLedge + 4) {
          triggerWindowEdgeSlip(targetWin, appState.walkDir * 3.2, 'walk');
        } else {
          const expectedY = targetWin.y + appState.attachedLedgeOffsetY;
          if (expectedY > appState.posY + 4) {
            // Cửa sổ bị kéo tụt xuống dưới -> hụt chân & tự bung cánh / dù đáp êm
            triggerWindowEdgeSlip(targetWin, appState.walkDir * 1.4, 'moved');
          } else {
            appState.attachedOffsetX = appState.posX - targetWin.x;
            appState.posY = expectedY;
          }
        }
      } else {
        triggerWindowEdgeSlip(null, appState.walkDir * 1.2, 'moved');
      }
    } else {
      if (appState.posX <= wallLeft) {
        appState.posX = wallLeft;
        appState.walkDir = 1;
      } else if (appState.posX >= wallRight) {
        appState.posX = wallRight;
        appState.walkDir = -1;
      }
    }

    if (appState.stateTimer > 4.5) {
      appState.duckCrouchRoll = false;
      appState.nextRoamDuration = appState.getAutoActionDelay();
      appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    }
  } else if (appState.state === 'IDLE' || appState.state === 'SITTING_WINDOW') {
    // Gió 3 tầng đã kiểm nghiệm từ physics_core_3d:
    // - Tầng 2: gió thắng ma sát sàn trơn / patin sẽ đẩy trượt thật
    // - Tầng 3: đang bung Dù/Cánh gặp gió giật bão có thể nhấc nhẹ khỏi sàn lướt theo gió!
    const onWinIdle = appState.attachedWindowHwnd !== null;
    const idleWind = computeAmbientScreenWindDrift(delta, false, onWinIdle);
    {
      const summary = computeActivePhysicsSummary(onWinIdle);
      const ldWind = getLiveAccessoryDynamics();
      const dirSign = appState.walkDir >= 0 ? 1 : -1;
      setMicroDuckAmbientWind({
        forceForwardN: ldWind.forceWindXN * dirSign,
        forceLateralN: 0,
        forceVerticalN: ldWind.forceWindZN * 0.35,
        surfaceMu: summary.surfaceMu,
        windTier: idleWind.windTier,
      });
    }
    if (idleWind.gustLiftOffVyPxPerFrame < -1.2 && appState.getAirGlideAccessory() !== null) {
      appState.attachedWindowHwnd = null;
      appState.attachedLedgeOffsetY = 0;
      appState.velY = idleWind.gustLiftOffVyPxPerFrame;
      appState.velX = Math.sign(getLiveAccessoryDynamics().forceWindXN || 1) * 2.8;
      appState.setState('PARACHUTING');
      appState.setExpression('surprised', 2.4);
      speak('[GIÓ BÃO TẦNG 3] Gió giật mạnh thổi bung dù/cánh nhấc bổng khỏi sàn rồi!');
      return;
    }
    if (Math.abs(idleWind.groundSlideDxPx) > 0.02) {
      if (appState.attachedWindowHwnd !== null) {
        const win = appState.openWindows.find((w) => w.hwnd === appState.attachedWindowHwnd);
        if (win) {
          const nextWinX = appState.posX + idleWind.groundSlideDxPx;
          if (nextWinX < win.x - 2 || nextWinX > win.x + win.width + 2) {
            appState.posX = nextWinX;
            const slideVx = Math.max(-5.5, Math.min(5.5, (idleWind.groundSlideDxPx / Math.max(0.008, delta)) / 60));
            appState.walkDir = slideVx >= 0 ? 1 : -1;
            triggerWindowEdgeSlip(win, slideVx, 'wind');
            return;
          }
          appState.posX = nextWinX;
          appState.attachedOffsetX = appState.posX - win.x;
        } else {
          triggerWindowEdgeSlip(null, 0, 'moved');
          return;
        }
      } else {
        appState.posX = Math.max(wallLeft, Math.min(wallRight, appState.posX + idleWind.groundSlideDxPx));
      }
    }

    if (!appState.autoRoamEnabled) {
      return;
    }
    // Khi đang mở khung Chat, đang bận, đang phát hoạt ảnh/hiệu ứng 3D hoặc đang PK: không chen ngang hành động tự động
    if (
      appState.isChatOpen ||
      appState.isChatting ||
      appState.isP2pArenaOpen ||
      isP2pSessionActive() ||
      isGooseModeActive() ||
      isDesktopIconTaskActive() ||
      isWaterPoolActive() ||
      isAnimationOverlayActive() ||
      isWindowSwingActive() ||
      isRlArena3dActive() ||
      (typeof document !== 'undefined' && document.activeElement?.id === 'bubble-input')
    ) {
      return;
    }

    if (appState.energy <= 20) {
      // Khi cạn pin, ưu tiên ngồi nghỉ dưỡng sức, không nhảy nhào lộn hay leo trèo cửa sổ
      appState.setState('TIRED');
      return;
    }

    const perchedOnWindow = appState.attachedWindowHwnd !== null;
    const enabledClipKeys: AutoBehaviorKey[] = [];
    for (const item of AUTO_BEHAVIOR_CATALOG) {
      if (item.group !== 'clip3d') continue;
      if (!appState.isAutoBehaviorEnabled(item.key)) continue;
      if (perchedOnWindow && WINDOW_UNSAFE_ROOT_CLIPS.has(item.key)) continue;
      enabledClipKeys.push(item.key);
    }

    const maybePickCostumeSignature = (): AutoBehaviorKey | null => {
      const sig = getCostumeSignatureByAccessory(appState.activeAccessory);
      if (!sig) return null;
      if (!enabledClipKeys.includes(sig.autoBehaviorKey)) return null;
      if (lastAutoBehaviorKey === sig.autoBehaviorKey) return null;
      // Ưu tiên tăng thêm ~8.5% xác suất (trong khoảng 5-10%) cho hoạt ảnh đặc trưng của trang phục đang mặc
      return Math.random() < 0.085 ? sig.autoBehaviorKey : null;
    };

    // Diễn xen kẽ 1 hoạt ảnh nhẹ trong lúc đứng/ngồi chờ giữa các chu kỳ auto-roam dài
    ambientClipTimer += delta;
    if (
      !appState.ecoMode &&
      appState.autoActionIntervalSec < 30 &&
      appState.nextRoamDuration >= 12 &&
      ambientClipTimer >= Math.max(10, appState.nextRoamDuration * 0.65) &&
      appState.stateTimer < appState.nextRoamDuration - 3.0 &&
      !isAnimationOverlayActive() &&
      enabledClipKeys.length > 0
    ) {
      ambientClipTimer = 0;
      const ambientPick =
        maybePickCostumeSignature() ||
        drawFromBehaviorDeck(roamClipDeck, enabledClipKeys, lastAutoBehaviorKey);
      if (ambientPick) {
        lastAutoBehaviorKey = ambientPick;
        triggerAutoBehaviorNow(ambientPick, false);
        return;
      }
    }

    if (appState.stateTimer >= appState.nextRoamDuration) {
      appState.stateTimer = 0;
      ambientClipTimer = 0;
      appState.nextRoamDuration = appState.getAutoActionDelay();

      // Khi đang dùng Orion MuJoCo 3-DOF IK: tự biểu diễn các dáng đi & động tác IK (trot, sit, wave, bow, dance, spin, hop)
      if (
        appState.builtinModelType === 'orion' &&
        !appState.currentVrm &&
        !appState.currentGlbScene &&
        isRealOrionMounted() &&
        isOrionIkReady() &&
        !isOrionFallenOrRecovering() &&
        appState.orionManualOverrideTimer <= 0 &&
        Math.random() < 0.72
      ) {
        const skill = drawNextOrionAutoSkill();
        if (skill === 'trot' || skill === 'run') {
          appState.walkDir =
            appState.posX > appState.W * 0.7
              ? -1
              : appState.posX < appState.W * 0.3
                ? 1
                : Math.random() < 0.5
                  ? -1
                  : 1;
          triggerRealOrionSkill(skill, skill === 'run' ? 3.2 : 4.5);
        } else if (skill === 'sit') {
          triggerRealOrionSkill('sit', 3.6);
        } else {
          triggerRealOrionSkill(skill);
        }
        return;
      }

      // Khi đang dùng Real MicroDuck RL: ưu tiên tự biểu diễn các skill ONNX (đi bộ, lăn lộn, đá bóng, nhặt đồ, ngồi/đứng, xoay)
      if (
        appState.builtinModelType === 'microduck' &&
        appState.microduckRlMode &&
        !appState.currentVrm &&
        !appState.currentGlbScene &&
        isRealMicroDuckMounted() &&
        isMicroDuckRlReady() &&
        !isMicroDuckFallenOrRecovering() &&
        appState.rlManualOverrideTimer <= 0 &&
        Math.random() < 0.72
      ) {
        const skill = drawNextRlAutoSkill();
        if (skill === 'velocity' || skill === 'running' || skill === 'backwards_scoot') {
          appState.walkDir =
            appState.posX > appState.W * 0.7
              ? -1
              : appState.posX < appState.W * 0.3
                ? 1
                : Math.random() < 0.5
                  ? -1
                  : 1;
          triggerRealMicroDuckSkill(skill, skill === 'backwards_scoot' ? 6.5 : skill === 'running' ? 3.0 : 4.5);
        } else if (skill === 'sitstand') {
          triggerRealMicroDuckSkill('sitstand');
          appState.rlManualOverrideTimer = 4.2;
          window.setTimeout(() => {
            if (isRealMicroDuckMounted() && appState.activeRlPolicy === 'sitstand') {
              triggerRealMicroDuckSkill('sitstand');
            }
          }, 3600);
        } else if (skill === 'ball_kick' || skill === 'ground_pick' || skill === 'step_up') {
          startRlArena3d(skill, { autoRoam: true });
        } else {
          triggerRealMicroDuckSkill(skill);
        }
        return;
      }

      const floatingWins = appState.openWindows.filter(
        (w) =>
          !w.is_maximized &&
          w.y >= 85 &&
          w.y < appState.H - 120 &&
          w.width > 200 &&
          w.width < appState.W - 60
      );

      const actionKeys: AutoBehaviorKey[] = [];
      for (const item of AUTO_BEHAVIOR_CATALOG) {
        if (item.group === 'clip3d') continue;
        if (!appState.isAutoBehaviorEnabled(item.key)) continue;
        if (item.key === 'accessory_hat' && isCostumeAccessory(appState.activeAccessory)) {
          continue;
        }
        if (
          (item.key === 'jump_window' || item.key === 'window_swing') &&
          (floatingWins.length === 0 || !appState.windowInteractEnabled)
        ) {
          continue;
        }
        if (
          item.key === 'window_push_resize' &&
          (floatingWins.length === 0 || !appState.windowInteractEnabled)
        ) {
          continue;
        }
        if (item.key === 'territory_defense' && isGooseModeActive()) {
          continue;
        }
        actionKeys.push(item.key);
      }

      if (enabledClipKeys.length === 0 && actionKeys.length === 0) {
        return;
      }

      const heroPriorityPick = maybePickCostumeSignature();
      const preferClip =
        enabledClipKeys.length > 0 && (actionKeys.length === 0 || Math.random() < 0.58);
      const chosen =
        heroPriorityPick ||
        (preferClip
          ? drawFromBehaviorDeck(roamClipDeck, enabledClipKeys, lastAutoBehaviorKey)
          : drawFromBehaviorDeck(roamActionDeck, actionKeys, lastAutoBehaviorKey));
      if (!chosen) return;
      lastAutoBehaviorKey = chosen;
      triggerAutoBehaviorNow(chosen, false);
    }
  }
}

export function triggerAutoBehaviorNow(key: AutoBehaviorKey, interactive = false) {
  const meta = AUTO_BEHAVIOR_CATALOG.find((x) => x.key === key);
  if (meta?.clipId) {
    const clip = getClipById(meta.clipId);
    const heroSig = getCostumeSignatureByClipId(meta.clipId);
    if (!previewClip(meta.clipId, { respectMaster: !interactive })) {
      return;
    }
    const expr = heroSig
      ? heroSig.expression
      : meta.clipId === 'dramatic_flop' ||
          meta.clipId === 'shy_sit' ||
          meta.clipId === 'sad' ||
          meta.clipId === 'facepalm' ||
          meta.clipId === 'head_shake'
        ? 'sad'
        : meta.clipId === 'startled_hop' ||
            meta.clipId === 'dizzy_spin' ||
            meta.clipId === 'surprise' ||
            meta.clipId === 'shiver' ||
            meta.clipId === 'sneeze'
          ? 'surprised'
          : 'happy';
    appState.setExpression(expr, (clip?.defaultDuration ?? 2.6) + 0.4);
    appState.changeMood(3);
    if (interactive && heroSig) {
      speak(heroSig.catchphrase);
    } else if (interactive && clip) {
      speak(`[HOẠT ẢNH 3D] ${clip.label}: ${clip.description}`);
    }
    return;
  }

  switch (key) {
    case 'walk_roam':
      appState.walkDir = Math.random() < 0.5 ? -1 : 1;
      appState.duckCrouchRoll = false;
      appState.setState('WALKING');
      if (interactive) speak('Đi dạo thư giãn quanh màn hình chút nào!');
      break;
    case 'wheel_roll':
      void triggerDuckWheelRoll();
      break;
    case 'wave':
      appState.setState('WAVING');
      appState.setExpression('happy', 3.0);
      if (interactive) speak('Xin chào chủ nhân! Tớ vẫn luôn ở đây nè!');
      break;
    case 'dance':
      appState.activeWindowTask = null;
      appState.attachedWindowHwnd = null;
      appState.setState('DANCING');
      appState.setExpression('happy', 3.4);
      spawnParticles(appState.posX, appState.posY - 100, 10, 0xf472b6);
      appState.changeMood(4);
      if (interactive) speak('Quẩy điệu nhảy Idol 3D nào!');
      break;
    case 'backflip':
      triggerBackflip();
      break;
    case 'spin':
      triggerSpin();
      break;
    case 'radar_scan':
      void triggerDuckRadarScan();
      break;
    case 'sleep':
      void triggerDuckSleepMode();
      break;
    case 'feed_food':
      triggerSpawnRandomFood(interactive);
      break;
    case 'accessory_hat':
      clearTemporaryAccessoryTimer();
      equipAccessory3D('random', interactive);
      break;
    case 'special_fx': {
      const fx = triggerRandomSpecial3DEffect(appState.posX, appState.posY);
      if (interactive) speak(`[FX 3D] Đã bung hiệu ứng: ${fx}`);
      break;
    }
    case 'rocket_parachute':
      if (appState.canTakeOff()) triggerClimbWindow();
      break;
    case 'black_hole':
      triggerBlackHoleTeleport();
      break;
    case 'jump_window':
      triggerJumpToWindow();
      break;
    case 'window_swing':
      triggerWindowSwing();
      break;
    case 'window_push_resize':
      if (Math.random() < 0.65) {
        startPhysicalPush(Math.random() < 0.5 ? -1 : 1, undefined, 6, true);
      } else {
        startPhysicalResize(Math.random() < 0.5 ? 'shrink' : 'expand', undefined, 5, true);
      }
      break;
    case 'swim_pool':
      triggerStartSwimming(interactive, 11);
      break;
    case 'air_swim':
      triggerDesktopFlight(interactive);
      break;
    case 'territory_defense':
      triggerTerritoryDefenseMode(interactive);
      break;
    case 'beat_dance':
      triggerManualBeatDance();
      break;
    case 'drag_desktop_icon':
      void startDragDesktopIcon();
      break;
  }
}

export function triggerBackflip() {
  appState.activeWindowTask = null;
  appState.velX = 0;
  appState.velY = 0;
  appState.squashX = 0.88;
  appState.squashY = 1.15;
  appState.setState('BACKFLIP');
  appState.setExpression('happy', 2.4);
  appState.changeEnergy(-4);
  appState.changeMood(6);
  spawnParticles(appState.posX, appState.posY - 80, 14, 0x76b900);
  spawnShockwave(appState.posX, appState.posY, 0x76b900);
  playWhooshSound(appState.posX);
  if (appState.builtinModelType === 'jumper' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Jumper Crab kích hoạt cú bật nhảy 22-DoF ONNX!');
  } else if (appState.builtinModelType === 'orion' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Orion kích hoạt cú bật nhảy 3-DOF IK!');
  } else if (appState.builtinModelType === 'microduck' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Quạc quạc! NVIDIA MicroDuck thực hiện cú lộn nhào 360 độ!');
  } else {
    speak('Xem cú lộn nhào Backflip cực đỉnh của tớ nè!');
  }
}

export function triggerSpin() {
  appState.activeWindowTask = null;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('SPIN');
  appState.setExpression('happy', 2.4);
  appState.changeEnergy(-3);
  appState.changeMood(5);
  spawnParticles(appState.posX, appState.posY - 70, 12, 0x38bdf8);
  playWhooshSound(appState.posX);
  if (appState.builtinModelType === 'jumper' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Jumper Crab đang xoay vòng 6 chân bằng policy ONNX!');
  } else if (appState.builtinModelType === 'orion' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Orion đang xoay vòng tại chỗ bằng 4 chân IK!');
  } else if (appState.builtinModelType === 'microduck' && !appState.currentVrm && !appState.currentGlbScene) {
    speak('Quạc! MicroDuck bật chế độ turbo xoay tít!');
  } else {
    speak('Ủa ôi, xoay vòng vòng chóng mặt quá đi thôi!');
  }
}

export async function triggerDuckWheelRoll() {
  if (
    appState.currentVrm !== null ||
    appState.currentGlbScene !== null ||
    appState.builtinModelType !== 'microduck'
  ) {
    await clearCachedVrm();
    createMicroDuckCharacter();
  }

  if (appState.state === 'WALKING' && appState.duckCrouchRoll) {
    appState.duckCrouchRoll = false;
    appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
    speak('MicroDuck thu bánh xe, đứng thẳng lại rồi!');
    return;
  }

  appState.activeWindowTask = null;
  appState.duckCrouchRoll = true;
  appState.walkDir = appState.posX > appState.W * 0.5 ? -1 : 1;
  appState.setState('WALKING');
  appState.setExpression('happy', 3.0);
  appState.changeMood(5);
  spawnParticles(appState.posX, appState.posY - 12, 12, 0xf97316);
  playWhooshSound(appState.posX);
  speak('Quạc! MicroDuck gập người hạ trọng tâm, bật bánh xe lướt siêu tốc!');
}

export async function triggerDuckRadarScan() {
  if (
    appState.currentVrm !== null ||
    appState.currentGlbScene !== null ||
    (appState.builtinModelType !== 'microduck' && appState.builtinModelType !== 'orion')
  ) {
    await clearCachedVrm();
    createMicroDuckCharacter();
  }

  appState.activeWindowTask = null;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('RADAR');
  appState.setExpression('surprised', 3.8);
  show3DRadar(true);
  playDuckQuackSound(appState.posX);
  speak('Tít tít! MicroDuck kích hoạt đĩa Radar Parabolic 3D quét môi trường xung quanh!');

  setTimeout(() => {
    if (appState.state === 'RADAR') {
      show3DRadar(false);
      appState.nextRoamDuration = appState.getAutoActionDelay();
      appState.setState(appState.attachedWindowHwnd !== null ? 'SITTING_WINDOW' : 'IDLE');
      speak('Đã quét xong radar! Toàn bộ vị trí cửa sổ và ứng dụng đã được ghi nhận.');
    }
  }, 3800);
}

export async function triggerDuckSleepMode() {
  if (
    appState.currentVrm !== null ||
    appState.currentGlbScene !== null ||
    (appState.builtinModelType !== 'microduck' && appState.builtinModelType !== 'orion')
  ) {
    await clearCachedVrm();
    createMicroDuckCharacter();
  }

  appState.activeWindowTask = null;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('SLEEP');
  appState.setExpression('neutral', 10.0);
  void invoke('cog_consolidate_sleep').catch(() => { });
  speak('Khò khò... MicroDuck gập cổ tắt đèn LED ngủ đông và tổng hợp trí nhớ dài hạn (Sleep Consolidation).');
}

export function triggerBlackHoleTeleport(targetX?: number, targetY?: number) {
  cancelWindowSwing();
  clearLadder();
  showParachute(false);
  showJetpack(false);
  activeRocketFlight = null;
  appState.activeWindowTask = null;

  const startX = appState.posX;
  const startY = appState.posY;

  let destX: number;
  let destY: number;

  if (targetX !== undefined && targetY !== undefined) {
    destX = Math.max(50, Math.min(appState.W - 50, targetX));
    destY = Math.max(75, Math.min(getDesktopFloorY(), targetY));
  } else {
    const floatingWins = appState.openWindows.filter(
      (w) =>
        !w.is_maximized &&
        w.y >= 85 &&
        w.y < appState.H - 120 &&
        w.width > 200 &&
        w.width < appState.W - 60
    );

    if (floatingWins.length > 0 && Math.random() < 0.35) {
      const win = floatingWins[Math.floor(Math.random() * floatingWins.length)];
      destX = win.x + 40 + Math.random() * Math.max(20, win.width - 80);
      destY = win.y;
    } else {
      const minX = 110;
      const maxX = Math.max(minX + 80, appState.W - 110);
      const minY = 150;
      const maxY = Math.max(minY + 60, appState.H - 55);
      const minDist = Math.min(380, appState.W * 0.32);

      destX = minX + Math.random() * (maxX - minX);
      destY = minY + Math.random() * (maxY - minY);
      for (let i = 0; i < 8; i++) {
        if (Math.hypot(destX - startX, destY - startY) >= minDist) {
          break;
        }
        destX = minX + Math.random() * (maxX - minX);
        destY = minY + Math.random() * (maxY - minY);
      }
    }
  }

  // 1. Tại vị trí xuất phát: Mở Hố đen HÚT VÀO (Suction)
  spawnBlackHole(startX, startY, 1.6, 'suction');
  speak('Hố đen không gian mở rộng! Con vịt đang bị hút xoáy vào chân trời sự kiện...');

  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;
  appState.velX = 0;
  appState.velY = 0;
  appState.squashX = 0.22;
  appState.squashY = 2.0;
  appState.setState('ALERT');
  appState.setExpression('surprised', 2.0);

  // 2. Sau 420ms (sau khi bị hút vào lỗ sâu):
  setTimeout(() => {
    // 3. Tại vị trí đích: Mở Hố trắng / Cổng ĐẨY RA (Ejection)
    spawnBlackHole(destX, destY, 2.2, 'ejection');

    appState.posX = destX;
    appState.posY = destY;
    // Bị đẩy văng ra ngoài với quỹ đạo vật lý
    appState.velX = (Math.random() - 0.5) * 14;
    appState.velY = -14;
    appState.squashX = 1.45;
    appState.squashY = 0.65;
    appState.nextRoamDuration = appState.getAutoActionDelay();
    appState.setState('JUMPING');
    appState.setExpression('happy', 3.0);
    speak('Bùm! Hố trắng đẩy văng ra tọa độ ngẫu nhiên mới trên màn hình!');

    // Tự động kiểm tra gắn vào cửa sổ nếu điểm đích rơi trên nóc cửa sổ nổi
    for (const win of appState.openWindows) {
      if (
        !win.is_maximized &&
        win.y >= 85 &&
        win.width < appState.W - 60 &&
        destX >= win.x + 10 &&
        destX <= win.x + win.width - 10 &&
        Math.abs(destY - win.y) <= 35
      ) {
        appState.attachedWindowHwnd = win.hwnd;
        appState.attachedOffsetX = destX - win.x;
        appState.attachedLedgeOffsetY = 0;
        appState.attachedWinTitle = win.title;
        appState.posY = win.y;
        appState.velX = 0;
        appState.velY = 0;
        appState.nextRoamDuration = appState.getAutoActionDelay();
        appState.setState('SITTING_WINDOW');
        break;
      }
    }
  }, 420);
}


