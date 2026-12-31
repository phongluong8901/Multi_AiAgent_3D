import * as THREE from 'three';
import { appState } from '../core/state';
import { isClackStandoffActive } from '../core/clackCompanion3d';
import {
  rigRoot,
  rigHips,
  rigTorso,
  rigHead,
  lerpRot,
} from './rigState';
import { createDetailedAnimeCharacter } from './animeIdol/animeModel';
import { animateAnimeIdol } from './animeIdol/animeAnimation';
import { createMicroDuckCharacter } from './microduck/microduckModel';
import { animateMicroDuck } from './microduck/microduckAnimation';
import {
  ORION_METERS_TO_PX,
  createOrionCharacter,
  isRealOrionMounted,
  updateRealOrionVisuals,
} from './orion/orionRealModel';
import {
  getActiveOrionSkill,
  isOrionFallenOrRecovering,
  isOrionIkReady,
  resetOrionIk,
  setOrionCommand,
  setOrionSkill,
  stepOrionIk,
  triggerOrionFallenState,
  type OrionFallPose,
  type OrionSkillId,
} from '../physics/orionIkBridge';
import {
  JUMPER_METERS_TO_PX,
  createJumperCharacter,
  isRealJumperMounted,
  syncRealJumperFromRlFrame,
} from './jumper/jumperRealModel';
import {
  getActiveJumperSkill,
  isJumperRlReady,
  resetJumperRl,
  setJumperCommand,
  stepJumperRl,
  triggerJumperSkill,
  type JumperSkillId,
} from '../physics/jumperRlBridge';
import {
  MICRODUCK_METERS_TO_PX,
  createRealMicroDuckCharacter,
  isRealMicroDuckMounted,
  updateRealMicroDuckVisuals,
} from './microduck/microduckRealModel';
import { getFlightPoseInput, getLiveAccessoryDynamics } from '../physics/accessoryPhysicsEngine';
import {
  isPhysicsFlightClipPlaying,
  sampleNativeFlightPoseFrame,
  stepPhysicsFlightClipFrame,
  stopNativeFlightCore,
} from '../physics/nativeFlightBridge';
import {
  getActiveRlPolicy,
  getRlBeakThrowJawRad,
  getRlHardwareMode,
  getRlRootYaw,
  getSitTargetFlag,
  hasActiveMicroDuckAmbientWind,
  isMicroDuckFallenOrRecovering,
  isMicroDuckRlReady,
  isRlPolicyLoaded,
  preloadRlPolicy,
  resetMicroDuckRl,
  setRlCommand,
  setRlFreeYawLookAt,
  setRlHardwareMode,
  setRlPolicy,
  endFlightResponse,
  stepMicroDuckBackJetpackPose,
  stepMicroDuckPhysicsCoreFlightPose,
  stepMicroDuckRl,
  stepMicroDuckThrusterFlightPose,
  triggerMicroDuckFallenState,
  type MicroDuckFallPose,
  type MicroDuckRlPolicyId,
} from '../physics/microduckRlEngine';
import { isWaterPoolActive } from '../core/waterPool';
import {
  isRlArena3dActive,
  startRlArena3d,
  stopRlArena3d,
  updateRlArena3d,
} from '../core/rlArenaBridge';
import { isWindowSwingActive } from '../physics/windowSwing';
import { getAnimationRlOverlayCommand } from '../core/animationBinder';
import { getMapDuckLayerSnapshot } from '../frontend/features/mapWorld/mapDuckBridge';

// Only true airborne / off-ground states pause ground MuJoCo RL physics.
// Seated & ground states (SITTING_WINDOW, SLEEP, TIRED, FISHING, BUTT_PLANT) run live in MuJoCo!
const NON_GROUND_RL_STATES = new Set([
  'DRAGGING',
  'FALLING',
  'JUMPING',
  'CLIMBING',
  'SWIMMING',
  'PARACHUTING',
  'FLYING_ROCKET',
  'SWINGING_WINDOW',
]);

const SEATED_RL_STATES = new Set([
  'SITTING_WINDOW',
  'SLEEP',
  'TIRED',
  'FISHING',
]);

let wasNonGroundRl = false;
let prevDesktopStateForRl: string = 'IDLE';
let rlIdleFreezeAccumSec = 0;
let hardwareSwitchInFlight = false;
let wasNonGroundOrion = false;
let prevDesktopStateForOrion: string = 'IDLE';
let wasNonGroundJumper = false;

// Distance-tiered 3-stage gaze tracking state:
// Zone 1 (Near): Head + Neck only | Zone 2 (Mid): + ONNX Pelvis/Trunk twist | Zone 3 (Far): + ONNX Foot-Stepping Yaw Turn (wz)
const rlGazeState = {
  headYaw: 0,
  headPitch: 0,
  headRoll: 0,
  neckPitch: 0,
  bodyYaw: 0,
  bodyPitch: 0,
  bodyRoll: 0,
  bodyY: 0,
  bodyZ: 0,
  lastCursorX: -9999,
  lastCursorY: -9999,
  cursorQuietSec: 0,
  turningBodyOnnx: false,
  desiredBodyRootYaw: 0,
  lastCmdWz: 0,
};

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-4, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function isRealMicroDuckGazeTurning(): boolean {
  return rlGazeState.turningBodyOnnx || Math.abs(rlGazeState.lastCmdWz) > 0.04;
}

/**
 * Called by desktop physics when MicroDuck lands hard from a fall/throw or walks off a window ledge.
 * Knocks MicroDuck into a physical fallen pose in MuJoCo, holds briefly, then runs standup.onnx.
 */
export function triggerRealMicroDuckFallImpact(impactVy: number, velX = 0): boolean {
  if (
    appState.builtinModelType !== 'microduck' ||
    !appState.microduckRlMode ||
    !isRealMicroDuckMounted() ||
    !isMicroDuckRlReady() ||
    isRlArena3dActive()
  ) {
    return false;
  }

  let pose: MicroDuckFallPose;
  if (Math.abs(velX) > 4.2) {
    pose = velX > 0 ? 'side_right' : 'side_left';
  } else if (impactVy > 13.5) {
    pose = Math.random() < 0.5 ? 'face_down' : 'on_back';
  } else {
    pose = appState.walkDir > 0 ? 'face_down' : 'on_back';
  }

  const flopSec = THREE.MathUtils.clamp(0.55 + (impactVy - 7.5) * 0.035, 0.55, 0.95);
  triggerMicroDuckFallenState(pose, flopSec, true);
  appState.rlManualOverrideTimer = flopSec + 2.8;
  appState.activeRlPolicy = getActiveRlPolicy();
  return true;
}

export async function setMicroDuckRollersMode(enabled: boolean): Promise<boolean> {
  if (hardwareSwitchInFlight) return false;
  if (appState.builtinModelType !== 'microduck' || !appState.microduckRlMode) {
    return false;
  }
  if (enabled && isRlArena3dActive()) {
    stopRlArena3d(false);
  }
  hardwareSwitchInFlight = true;
  try {
    const ok = await setRlHardwareMode(enabled ? 'rollers' : 'standard');
    if (!ok) return false;
    appState.microduckRollersMode = enabled;
    createRealMicroDuckCharacter();
    appState.rlManualOverrideTimer = 0;
    appState.setState('IDLE');
    appState.activeRlPolicy = getActiveRlPolicy();
    window.dispatchEvent(new CustomEvent('microduck-rollers-changed'));
    return true;
  } finally {
    hardwareSwitchInFlight = false;
  }
}

export function triggerRealMicroDuckBallDuel(): boolean {
  if (
    appState.builtinModelType !== 'microduck' ||
    !appState.microduckRlMode ||
    !isMicroDuckRlReady()
  ) {
    return false;
  }
  // Keep roller skates equipped during 1v1 soccer (magnetic skate brakes engage automatically for kicks!)
  return startRlArena3d('ball_duel', { autoRoam: false });
}

export function triggerRealMicroDuckSkill(
  policy: MicroDuckRlPolicyId,
  durationSec?: number
): boolean {
  if (
    appState.builtinModelType !== 'microduck' ||
    !appState.microduckRlMode ||
    !isMicroDuckRlReady()
  ) {
    return false;
  }

  if (
    policy === 'ball_kick' ||
    policy === 'ball_kick_left' ||
    policy === 'ground_pick' ||
    policy === 'step_up'
  ) {
    const arenaTarget =
      policy === 'ground_pick'
        ? 'ground_pick'
        : policy === 'step_up'
          ? 'step_up'
          : 'ball_kick';
    return startRlArena3d(arenaTarget, { autoRoam: false });
  }
  if (policy === 'roller' || policy === 'roller_crouch') {
    const startRollerArena = () => {
      startRlArena3d('roller_rink', {
        autoRoam: false,
        startAtLimbo: policy === 'roller_crouch',
      });
    };
    if (getRlHardwareMode() !== 'rollers') {
      void setMicroDuckRollersMode(true)
        .then((ok) => {
          if (ok) startRollerArena();
        })
        .catch((err) => {
          console.error('[RL-PHYSICS] Failed switching to rollers mode:', err);
        });
    } else {
      startRollerArena();
    }
    return true;
  }

  if (isRlArena3dActive()) {
    stopRlArena3d(false);
  }

  if (policy === 'velocity') {
    appState.rlManualOverrideTimer = durationSec ?? 4.5;
    appState.setState('WALKING');
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: appState.microduckRollersMode ? 0.52 : 0.26, vy: 0, wz: 0 });
  } else if (policy === 'running') {
    const dur = durationSec ?? (appState.microduckRollersMode ? 3.5 : 3.0);
    const launchSprint = () => {
      appState.rlManualOverrideTimer = dur;
      appState.setState('WALKING');
      setRlPolicy('running', {
        autoReturnPolicy: 'stand',
        durationSec: durationSec ?? (appState.microduckRollersMode ? 3.4 : 3.2),
      });
      setRlCommand({ vx: appState.microduckRollersMode ? 0.76 : 0.50, vy: 0, wz: 0 });
    };
    if (!appState.microduckRollersMode && !isRlPolicyLoaded('running')) {
      void preloadRlPolicy('running').then((ok) => {
        if (ok) launchSprint();
      });
    } else {
      launchSprint();
    }
  } else if (policy === 'stand') {
    appState.rlManualOverrideTimer = 0;
    appState.setState('IDLE');
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
  } else if (policy === 'sitstand') {
    appState.setState('IDLE');
    const alreadySitting = getActiveRlPolicy() === 'sitstand' && getSitTargetFlag() === 1;
    if (alreadySitting) {
      setRlPolicy('sitstand', { sitFlag: 0 });
      appState.rlManualOverrideTimer = 4.2;
    } else {
      const sitHoldSec = durationSec ? Math.max(2.0, durationSec - 2.2) : 3.0;
      setRlPolicy('sitstand', { sitFlag: 1, autoStandAfterSec: sitHoldSec });
      appState.rlManualOverrideTimer = sitHoldSec + 4.2;
    }
  } else if (policy === 'roulade') {
    appState.rlManualOverrideTimer = durationSec ?? 2.3;
    appState.setState('IDLE');
    setRlPolicy('roulade', { autoReturnPolicy: 'stand', durationSec: 2.2 });
  } else if (policy === 'sideroll') {
    appState.rlManualOverrideTimer = durationSec ?? 1.7;
    appState.setState('IDLE');
    setRlPolicy('sideroll', { autoReturnPolicy: 'stand', durationSec: 1.5 });
  } else if (policy === 'backflip_circle') {
    appState.rlManualOverrideTimer = durationSec ?? 3.2;
    appState.setState('IDLE');
    setRlPolicy('backflip_circle', { autoReturnPolicy: 'stand', durationSec: 2.65 });
  } else if (policy === 'high_jump') {
    appState.rlManualOverrideTimer = durationSec ?? 2.8;
    appState.setState('IDLE');
    setRlPolicy('high_jump', { autoReturnPolicy: 'stand', durationSec: 2.4 });
  } else if (policy === 'long_jump') {
    appState.rlManualOverrideTimer = durationSec ?? 2.4;
    appState.setState('IDLE');
    setRlPolicy('long_jump', { autoReturnPolicy: 'stand', durationSec: 2.0 });
  } else if (policy === 'moonwalk' || policy === 'strut' || policy === 'pecking_around' || policy === 'deep_crouch' || policy === 'beak_throw') {
    const durMap: Record<string, number> = {
      moonwalk: 5.6,
      strut: 10.5,
      pecking_around: 11.1,
      deep_crouch: 5.5,
      beak_throw: 2.4,
    };
    const dSec = durationSec ?? durMap[policy] ?? 6.0;
    appState.rlManualOverrideTimer = dSec + 0.4;
    appState.setState('IDLE');
    setRlPolicy(policy, { autoReturnPolicy: 'stand', durationSec: dSec });
  } else if (policy === 'backwards_scoot') {
    appState.rlManualOverrideTimer = durationSec ?? 6.5;
    appState.setState('IDLE');
    setRlPolicy('backwards_scoot');
    setRlCommand({ vx: -0.07, vy: 0, wz: 0 });
  } else if (policy === 'standup') {
    appState.rlManualOverrideTimer = durationSec ?? 3.8;
    appState.setState('IDLE');
    if (!isMicroDuckFallenOrRecovering()) {
      const poses: MicroDuckFallPose[] = ['face_down', 'on_back', 'side_left', 'side_right'];
      const chosen = poses[Math.floor(Math.random() * poses.length)];
      triggerMicroDuckFallenState(chosen, 0.55, true);
    } else {
      setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.0 });
    }
  } else if (policy === 'headstand') {
    appState.rlManualOverrideTimer = durationSec ?? 28;
    appState.setState('IDLE');
    setRlPolicy('headstand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
  } else if (policy === 'spin') {
    const spinDur = durationSec ?? 4.2;
    appState.rlManualOverrideTimer = spinDur;
    appState.setState('IDLE');
    setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: spinDur });
  }

  appState.activeRlPolicy = getActiveRlPolicy();
  return true;
}

/**
 * Called by desktop physics when Orion lands hard from a fall/throw or walks off a ledge.
 */
export function triggerRealOrionFallImpact(impactVy: number, velX = 0): boolean {
  if (
    appState.builtinModelType !== 'orion' ||
    !isRealOrionMounted() ||
    !isOrionIkReady()
  ) {
    return false;
  }

  let pose: OrionFallPose;
  if (Math.abs(velX) > 4.2) {
    pose = velX > 0 ? 'side_right' : 'side_left';
  } else if (impactVy > 13.5) {
    pose = 'flipped';
  } else {
    pose = appState.walkDir > 0 ? 'side_right' : 'side_left';
  }

  const flopSec = THREE.MathUtils.clamp(0.55 + (impactVy - 7.5) * 0.035, 0.55, 0.95);
  triggerOrionFallenState(pose, flopSec, true);
  appState.orionManualOverrideTimer = flopSec + 2.8;
  appState.activeOrionSkill = getActiveOrionSkill();
  return true;
}

export function triggerRealOrionSkill(
  skill: OrionSkillId,
  durationSec?: number
): boolean {
  if (appState.builtinModelType !== 'orion' || !isOrionIkReady()) {
    return false;
  }

  if (skill === 'trot') {
    appState.orionManualOverrideTimer = durationSec ?? 4.5;
    appState.setState('WALKING');
    setOrionSkill('trot');
    setOrionCommand({ vx: 0.45, vy: 0, wz: 0 });
  } else if (skill === 'run') {
    appState.orionManualOverrideTimer = durationSec ?? 3.4;
    appState.setState('WALKING');
    setOrionSkill('run', { autoReturnSkill: 'stand', durationSec: durationSec ?? 3.2 });
    setOrionCommand({ vx: 0.9, vy: 0, wz: 0 });
  } else if (skill === 'stand') {
    appState.orionManualOverrideTimer = 0;
    appState.setState('IDLE');
    setOrionSkill('stand');
    setOrionCommand({ vx: 0, vy: 0, wz: 0, bodyX: 0, bodyY: 0, bodyZ: 0, bodyRoll: 0, bodyPitch: 0, bodyYaw: 0 });
  } else if (skill === 'sit') {
    appState.orionManualOverrideTimer = durationSec ?? 600;
    appState.setState('IDLE');
    setOrionSkill('sit');
  } else if (skill === 'sleep') {
    appState.orionManualOverrideTimer = durationSec ?? 600;
    appState.setState('SLEEP');
    setOrionSkill('sleep');
  } else if (skill === 'wave') {
    appState.orionManualOverrideTimer = durationSec ?? 3.2;
    appState.setState('IDLE');
    setOrionSkill('wave', { autoReturnSkill: 'stand', durationSec: durationSec ?? 3.0 });
  } else if (skill === 'bow') {
    appState.orionManualOverrideTimer = durationSec ?? 3.0;
    appState.setState('IDLE');
    setOrionSkill('bow', { autoReturnSkill: 'stand', durationSec: durationSec ?? 2.8 });
  } else if (skill === 'dance') {
    appState.orionManualOverrideTimer = durationSec ?? 4.2;
    appState.setState('DANCING');
    setOrionSkill('dance', { autoReturnSkill: 'stand', durationSec: durationSec ?? 4.0 });
  } else if (skill === 'spin') {
    appState.orionManualOverrideTimer = durationSec ?? 2.8;
    appState.setState('IDLE');
    setOrionSkill('spin', { autoReturnSkill: 'stand', durationSec: durationSec ?? 2.6 });
  } else if (skill === 'hop') {
    appState.orionManualOverrideTimer = durationSec ?? 2.4;
    appState.setState('IDLE');
    setOrionSkill('hop', { autoReturnSkill: 'stand', durationSec: durationSec ?? 2.3 });
  } else if (skill === 'recover') {
    appState.orionManualOverrideTimer = durationSec ?? 3.6;
    appState.setState('IDLE');
    if (!isOrionFallenOrRecovering()) {
      const poses: OrionFallPose[] = ['side_left', 'side_right', 'flipped'];
      const chosen = poses[Math.floor(Math.random() * poses.length)];
      triggerOrionFallenState(chosen, 0.55, true);
    } else {
      setOrionSkill('recover', { autoReturnSkill: 'stand', durationSec: 2.8 });
    }
  }

  appState.activeOrionSkill = getActiveOrionSkill();
  return true;
}

/** Kích hoạt nhanh 1 trong 12 ONNX skills cho Jumper Crab 22-DoF */
export function triggerJumperAction(
  skill: JumperSkillId | 'reset',
  durationSec?: number
): boolean {
  if (appState.builtinModelType !== 'jumper' || !isJumperRlReady()) {
    return false;
  }

  if (skill === 'reset') {
    appState.jumperManualOverrideTimer = 0;
    resetJumperRl();
    appState.activeJumperSkill = 'locomotion';
    appState.setState('IDLE');
    return true;
  }

  if (skill === 'locomotion') {
    appState.jumperManualOverrideTimer = durationSec ?? 4.5;
    appState.setState('WALKING');
    triggerJumperSkill('locomotion');
    setJumperCommand({ vx: 0.48, vy: 0, wz: 0 });
  } else {
    appState.jumperManualOverrideTimer = durationSec ?? (skill.startsWith('dance_') ? 7.5 : 4.2);
    appState.setState(skill.startsWith('dance_') ? 'DANCING' : 'IDLE');
    setJumperCommand({ vx: 0, vy: 0, wz: 0 });
    triggerJumperSkill(skill);
  }

  appState.activeJumperSkill = getActiveJumperSkill();
  return true;
}

/** Chuyển đổi qua lại giữa Anime Idol, NVIDIA MicroDuck, Orion Quadruped và Jumper Crab */
export function switchBuiltinCharacterType(type: 'idol' | 'microduck' | 'orion' | 'jumper') {
  if (type === 'jumper') {
    createJumperCharacter();
  } else if (type === 'orion') {
    createOrionCharacter();
  } else if (type === 'microduck') {
    createMicroDuckCharacter();
  } else {
    createDetailedAnimeCharacter();
  }
}

export function animateBuiltinCharacter(elapsed: number, delta: number) {
  if (!rigRoot || !rigHips || !rigTorso || !rigHead) return;

  const lerpRate = Math.min(1, 1 - Math.exp(-14 * delta));

  // 1. Tính toán hướng nhìn (Look-At) & khoảng cách theo góc phối cảnh 3D thực (atan2)
  let lookYaw = 0;
  let lookPitch = 0;
  let gazeActiveForCursor = false;
  let gazeWorldYaw = 0;
  let gazeLocalYaw = 0;
  let gazeLocalPitch = 0;
  let gazeCursorDistPx = 0;
  if (appState.state === 'SCANNING') {
    lookYaw = Math.sin(elapsed * 6) * 0.45;
    lookPitch = -0.05;
  } else if (
    appState.lookAtEnabled &&
    appState.state !== 'DRAGGING' &&
    appState.state !== 'DANCING' &&
    appState.state !== 'PUSHING' &&
    appState.state !== 'PULLING'
  ) {
    const headScreenY = appState.posY - 122 * appState.modelScale;
    const dx = appState.globalCursorX - appState.posX;
    const dy = appState.globalCursorY - headScreenY;
    gazeCursorDistPx = Math.hypot(dx, dy);
    const virtualDepthPx = Math.max(205, 305 * appState.modelScale);
    gazeWorldYaw = Math.atan2(dx, virtualDepthPx);
    const worldPitch = Math.atan2(dy, Math.hypot(dx, virtualDepthPx));
    gazeLocalYaw = THREE.MathUtils.clamp(gazeWorldYaw - (appState.facingAngle || 0), -1.28, 1.28);
    gazeLocalPitch = THREE.MathUtils.clamp(worldPitch, -0.78, 0.78);
    lookYaw = THREE.MathUtils.clamp(gazeLocalYaw * 0.65, -0.58, 0.58);
    lookPitch = THREE.MathUtils.clamp(gazeLocalPitch * 0.65, -0.38, 0.38);
    gazeActiveForCursor = true;
  }

  // 2. Hồi tiếp mượt góc xoay tổng khi thoát nhào lộn / xoay tròn (tránh giật cục 1 frame)
  if (appState.state !== 'BACKFLIP' && appState.state !== 'SPIN') {
    lerpRot(rigRoot, 'x', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
    lerpRot(rigRoot, 'y', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
    lerpRot(rigRoot, 'z', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
  }

  // 3. Chạy diễn hoạt chuyên biệt cho từng nhân vật (không chồng chéo xương giữa Idol / MicroDuck / Orion / Jumper)
  if (appState.builtinModelType === 'jumper') {
    if (isRealJumperMounted() && isJumperRlReady()) {
      // LIVE Jumper Crab 22-DoF ONNX right inside Map World!
      if (appState.isMapInfiltrationActive) {
        if (wasNonGroundJumper) {
          wasNonGroundJumper = false;
          resetJumperRl();
        }
        if (appState.jumperManualOverrideTimer > 0) {
          appState.jumperManualOverrideTimer = Math.max(0, appState.jumperManualOverrideTimer - delta);
        }
        const mapSnap = getMapDuckLayerSnapshot();
        const absMapSpeed = Math.abs(mapSnap?.speedMps ?? 0);
        const steerIn = mapSnap?.steerInput ?? 0;
        const wallBlocked = Boolean(mapSnap?.wallBlocked);
        if (appState.jumperManualOverrideTimer <= 0) {
          const curSkill = getActiveJumperSkill();
          if (curSkill !== 'locomotion') triggerJumperSkill('locomotion');
          if (wallBlocked && absMapSpeed < 0.8) {
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (absMapSpeed > 0.45) {
            const forwardSign = (mapSnap?.speedMps ?? 0) >= 0 ? 1 : -1;
            const vxMag = THREE.MathUtils.clamp(
              0.38 + absMapSpeed / (mapSnap?.boostActive ? 36 : 48),
              0.4,
              0.82
            );
            setJumperCommand({
              vx: forwardSign > 0 ? vxMag : -0.32,
              vy: 0,
              wz: THREE.MathUtils.clamp(-steerIn * 1.35, -1.5, 1.5),
            });
          } else {
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          }
        }
        const mapJumperFrame = stepJumperRl(delta);
        if (mapJumperFrame) {
          appState.activeJumperSkill = mapJumperFrame.activeMode;
          syncRealJumperFromRlFrame(mapJumperFrame, elapsed);
        }
        return;
      }

      const groundJumperEligible =
        !NON_GROUND_RL_STATES.has(appState.state) &&
        !appState.isMapInfiltrationActive &&
        !appState.isEdgePeekMode &&
        !appState.isMigratedOut &&
        !isWaterPoolActive() &&
        !isWindowSwingActive();

      if (groundJumperEligible) {
        if (wasNonGroundJumper) {
          wasNonGroundJumper = false;
          resetJumperRl();
        }

        if (appState.jumperManualOverrideTimer > 0) {
          appState.jumperManualOverrideTimer = Math.max(0, appState.jumperManualOverrideTimer - delta);
        }

        if (appState.jumperManualOverrideTimer <= 0) {
          const curSkill = getActiveJumperSkill();
          if (
            appState.state === 'WALKING' ||
            appState.state === 'PUSHING' ||
            appState.state === 'PULLING'
          ) {
            if (curSkill !== 'locomotion') triggerJumperSkill('locomotion');
            const brisk = appState.foodTarget !== null;
            setJumperCommand({ vx: brisk ? 0.65 : 0.42, vy: 0, wz: 0 });
          } else if (appState.state === 'SPIN') {
            if (curSkill !== 'locomotion') triggerJumperSkill('locomotion');
            setJumperCommand({ vx: 0, vy: 0, wz: 2.2 });
          } else if (appState.state === 'BACKFLIP') {
            if (curSkill !== 'jump') triggerJumperSkill('jump');
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'DANCING') {
            if (!curSkill.startsWith('dance_')) triggerJumperSkill('dance_crab');
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'HEADPAT') {
            if (curSkill !== 'gesture_hello') triggerJumperSkill('gesture_hello');
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'EATING') {
            if (curSkill !== 'gesture_bow') triggerJumperSkill('gesture_bow');
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          } else {
            setJumperCommand({ vx: 0, vy: 0, wz: 0 });
          }
        }

        const frame = stepJumperRl(delta);
        if (frame) {
          appState.activeJumperSkill = frame.activeMode;
          if (
            frame.activeMode === 'locomotion' &&
            (appState.state === 'WALKING' || appState.state === 'PUSHING' || appState.state === 'PULLING') &&
            Math.abs(frame.dxForwardMeters) > 1e-6
          ) {
            const stepPx = frame.dxForwardMeters * JUMPER_METERS_TO_PX * appState.modelScale;
            appState.posX += appState.walkDir * stepPx;
            const margin = 95;
            if (appState.posX <= margin) {
              appState.posX = margin;
              appState.walkDir = 1;
            } else if (appState.posX >= appState.W - margin) {
              appState.posX = appState.W - margin;
              appState.walkDir = -1;
            }
          }
          syncRealJumperFromRlFrame(frame, elapsed);
        }
        return;
      }

      if (!wasNonGroundJumper) {
        wasNonGroundJumper = true;
      }
      setJumperCommand({ vx: 0, vy: 0, wz: 0 });
      const airFrame = stepJumperRl(delta);
      if (airFrame) {
        syncRealJumperFromRlFrame(airFrame, elapsed);
      }
      return;
    }
    return;
  }

  if (appState.builtinModelType === 'orion') {
    if (isRealOrionMounted() && isOrionIkReady()) {
      // LIVE Orion Robot Dog 3-DOF IK right inside Map World!
      if (appState.isMapInfiltrationActive) {
        if (wasNonGroundOrion) {
          wasNonGroundOrion = false;
          if (!isOrionFallenOrRecovering()) {
            resetOrionIk('stand');
          }
        }
        prevDesktopStateForOrion = appState.state;
        if (appState.orionManualOverrideTimer > 0) {
          appState.orionManualOverrideTimer = Math.max(0, appState.orionManualOverrideTimer - delta);
        }
        const mapSnap = getMapDuckLayerSnapshot();
        const absMapSpeed = Math.abs(mapSnap?.speedMps ?? 0);
        const steerIn = mapSnap?.steerInput ?? 0;
        const wallBlocked = Boolean(mapSnap?.wallBlocked);
        if (appState.orionManualOverrideTimer <= 0 && !isOrionFallenOrRecovering()) {
          const curSkill = getActiveOrionSkill();
          if (wallBlocked && absMapSpeed < 0.8) {
            if (curSkill !== 'stand') setOrionSkill('stand');
            setOrionCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyPitch: -0.1,
              bodyYaw: Math.sin(elapsed * 8) * 0.14,
              bodyRoll: 0,
              bodyZ: 0,
            });
          } else if (absMapSpeed > 0.45) {
            const wantRun = Boolean(mapSnap?.boostActive) || absMapSpeed >= 24;
            const targetGait = wantRun ? 'run' : 'trot';
            if (curSkill !== targetGait) setOrionSkill(targetGait);
            const forwardSign = (mapSnap?.speedMps ?? 0) >= 0 ? 1 : -1;
            const vxMag = wantRun ? 0.92 : THREE.MathUtils.clamp(0.42 + absMapSpeed / 50, 0.45, 0.82);
            setOrionCommand({
              vx: forwardSign > 0 ? vxMag : -0.35,
              vy: 0,
              wz: THREE.MathUtils.clamp(-steerIn * 1.1, -1.2, 1.2),
              bodyZ: 0,
              bodyPitch: wantRun ? 0.06 : 0,
              bodyRoll: THREE.MathUtils.clamp(-steerIn * 0.14, -0.2, 0.2),
              bodyYaw: THREE.MathUtils.clamp(-steerIn * 0.28, -0.32, 0.32),
            });
          } else {
            if (curSkill !== 'stand') setOrionSkill('stand');
            setOrionCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyX: 0,
              bodyY: 0,
              bodyZ: 0,
              bodyPitch: Math.cos(elapsed * 0.7) * 0.05,
              bodyRoll: 0,
              bodyYaw: Math.sin(elapsed * 0.85) * 0.2,
            });
          }
        }
        const mapOrionFrame = stepOrionIk(delta, false, 0);
        if (mapOrionFrame) {
          appState.activeOrionSkill = mapOrionFrame.activeSkill;
          updateRealOrionVisuals(mapOrionFrame, elapsed, delta);
        }
        return;
      }

      const groundOrionEligible =
        !NON_GROUND_RL_STATES.has(appState.state) &&
        !appState.isMapInfiltrationActive &&
        !appState.isEdgePeekMode &&
        !appState.isMigratedOut &&
        !isWaterPoolActive() &&
        !isWindowSwingActive();

      if (groundOrionEligible) {
        if (wasNonGroundOrion) {
          wasNonGroundOrion = false;
          if (!isOrionFallenOrRecovering()) {
            resetOrionIk('stand');
          }
        }

        if (appState.state === 'BUTT_PLANT' && prevDesktopStateForOrion !== 'BUTT_PLANT') {
          triggerOrionFallenState('side_left', 0.75, true);
          appState.orionManualOverrideTimer = 3.4;
        }
        prevDesktopStateForOrion = appState.state;

        if (appState.orionManualOverrideTimer > 0) {
          appState.orionManualOverrideTimer = Math.max(0, appState.orionManualOverrideTimer - delta);
        }

        if (appState.orionManualOverrideTimer <= 0 && !isOrionFallenOrRecovering()) {
          const curSkill = getActiveOrionSkill();
          if (
            appState.state === 'WALKING' ||
            appState.state === 'PUSHING' ||
            appState.state === 'PULLING'
          ) {
            const brisk = appState.foodTarget !== null;
            const targetGait = brisk ? 'run' : 'trot';
            if (curSkill !== targetGait) {
              setOrionSkill(targetGait);
            }
            setOrionCommand({
              vx: brisk ? 0.85 : 0.45,
              vy: 0,
              wz: 0,
              bodyZ: 0,
              bodyPitch: 0,
              bodyRoll: 0,
              bodyYaw: 0,
            });
          } else if (
            appState.state === 'SITTING_WINDOW' ||
            appState.state === 'FISHING'
          ) {
            if (curSkill !== 'sit') setOrionSkill('sit');
            setOrionCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'SLEEP' || appState.state === 'TIRED') {
            if (curSkill !== 'sleep') setOrionSkill('sleep');
            setOrionCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'DANCING') {
            if (curSkill !== 'dance') setOrionSkill('dance');
          } else if (appState.state === 'SPIN') {
            if (curSkill !== 'spin') setOrionSkill('spin', { autoReturnSkill: 'stand', durationSec: 2.6 });
          } else if (appState.state === 'BACKFLIP') {
            if (curSkill !== 'hop') setOrionSkill('hop', { autoReturnSkill: 'stand', durationSec: 2.3 });
          } else if (appState.state === 'HEADPAT' || appState.state === 'EATING') {
            if (curSkill !== 'bow') setOrionSkill('bow');
          } else if (curSkill !== 'stand') {
            setOrionSkill('stand');
            setOrionCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyX: 0,
              bodyY: 0,
              bodyZ: 0,
              bodyRoll: 0,
              bodyPitch: 0,
              bodyYaw: 0,
            });
          } else {
            setOrionCommand({ vx: 0, vy: 0, wz: 0 });
          }
        }

        let cmdBodyX = 0;
        let cmdBodyY = 0;
        let cmdBodyZ = 0;
        let cmdBodyRoll = 0;
        let cmdBodyPitch = lookPitch * 0.4;
        let cmdBodyYaw = lookYaw * 0.45;

        if (appState.state === 'RADAR' || appState.state === 'SCANNING') {
          cmdBodyYaw = Math.sin(elapsed * 5.2) * 0.32;
          cmdBodyPitch = Math.cos(elapsed * 3.0) * 0.14;
        } else if (appState.state === 'HEADPAT') {
          cmdBodyRoll = Math.sin(elapsed * 7.2) * 0.12;
          cmdBodyPitch = 0.08;
        } else if (appState.state === 'DANCING' || appState.rhythmIntensity > 0.25) {
          const beat = Math.sin(elapsed * 8.5);
          cmdBodyZ = beat * 0.015;
          cmdBodyRoll = Math.cos(elapsed * 4.25) * 0.16;
          cmdBodyPitch = beat * 0.12;
        } else if (appState.state === 'FISHING') {
          cmdBodyYaw = appState.walkDir * 0.15;
          cmdBodyPitch = 0.14 + Math.sin(elapsed * 1.6) * 0.04;
        }

        setOrionCommand({
          bodyX: cmdBodyX,
          bodyY: cmdBodyY,
          bodyZ: cmdBodyZ,
          bodyRoll: cmdBodyRoll,
          bodyPitch: cmdBodyPitch,
          bodyYaw: cmdBodyYaw,
        });

        const frame = stepOrionIk(delta, false, appState.dragSway);
        if (frame) {
          appState.activeOrionSkill = frame.activeSkill;
          if (
            !isClackStandoffActive() &&
            (frame.activeSkill === 'trot' || frame.activeSkill === 'run') &&
            Math.abs(frame.dxForwardMeters) > 1e-6
          ) {
            const stepPx = frame.dxForwardMeters * ORION_METERS_TO_PX * appState.modelScale;
            appState.posX += appState.walkDir * stepPx;
            const margin = 95;
            if (appState.posX <= margin) {
              appState.posX = margin;
              appState.walkDir = 1;
            } else if (appState.posX >= appState.W - margin) {
              appState.posX = appState.W - margin;
              appState.walkDir = -1;
            }
          }
          updateRealOrionVisuals(frame, elapsed, delta);
        }
        return;
      }

      if (!wasNonGroundOrion) {
        wasNonGroundOrion = true;
        if (!isOrionFallenOrRecovering()) {
          resetOrionIk('stand');
        }
      }
      prevDesktopStateForOrion = appState.state;
      const airborneFrame = stepOrionIk(delta, true, appState.dragSway);
      if (airborneFrame) {
        updateRealOrionVisuals(airborneFrame, elapsed, delta);
      }
      return;
    }
    return;
  }

  if (appState.builtinModelType === 'microduck') {
    if (appState.microduckRlMode && isRealMicroDuckMounted() && isMicroDuckRlReady()) {
      // LIVE MuJoCo + ONNX physics right inside Map World (2D/3D/FPV)!
      if (appState.isMapInfiltrationActive) {
        setRlFreeYawLookAt(false);
        rlGazeState.turningBodyOnnx = false;
        rlGazeState.lastCmdWz = 0;
        if (isRlArena3dActive()) {
          stopRlArena3d(false);
        }
        if (wasNonGroundRl) {
          wasNonGroundRl = false;
          if (!isMicroDuckFallenOrRecovering()) {
            resetMicroDuckRl('stand');
          }
        }
        prevDesktopStateForRl = appState.state;

        if (appState.rlManualOverrideTimer > 0) {
          appState.rlManualOverrideTimer = Math.max(0, appState.rlManualOverrideTimer - delta);
        }

        const mapSnap = getMapDuckLayerSnapshot();
        const isFlyInMap =
          mapSnap?.travelStyle === 'ironman' || mapSnap?.travelStyle === 'santa';
        const absMapSpeed = Math.abs(mapSnap?.speedMps ?? 0);
        const steerIn = mapSnap?.steerInput ?? 0;
        const wallBlocked = Boolean(mapSnap?.wallBlocked);

        if (appState.rlManualOverrideTimer <= 0 && !isMicroDuckFallenOrRecovering()) {
          const curPol = getActiveRlPolicy();
          if (isFlyInMap) {
            if (curPol !== 'stand') setRlPolicy('stand');
            setRlCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyPitch: absMapSpeed > 1 ? 0.24 : 0.08,
              bodyRoll: THREE.MathUtils.clamp(-steerIn * 0.28, -0.35, 0.35),
              headYaw: THREE.MathUtils.clamp(-steerIn * 0.35, -0.4, 0.4),
              headPitch: -0.18,
              neckPitch: 0.1,
            });
          } else if (wallBlocked && absMapSpeed < 0.8) {
            if (curPol !== 'stand') setRlPolicy('stand');
            setRlCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyPitch: -0.1,
              bodyRoll: 0,
              headPitch: -0.22,
              headYaw: Math.sin(elapsed * 9) * 0.16,
              neckPitch: 0.05,
            });
          } else if (absMapSpeed > 0.45) {
            const wantSprint =
              Boolean(mapSnap?.boostActive) || absMapSpeed >= 18;
            if (appState.microduckRollersMode) {
              // Đang đeo bánh xe Patin: chạy đúng policy 'roller' ONNX thật!
              if (curPol !== 'roller') {
                setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
              }
              const forwardSign = (mapSnap?.speedMps ?? 0) >= 0 ? 1 : -1;
              const vxMag = THREE.MathUtils.clamp(0.4 + absMapSpeed / 38, 0.42, 0.78);
              setRlCommand({
                vx: forwardSign > 0 ? vxMag : -0.24,
                vy: 0,
                wz: THREE.MathUtils.clamp(-steerIn * 0.95, -1.0, 1.0),
                headYaw: THREE.MathUtils.clamp(-steerIn * 0.45, -0.45, 0.45),
                headPitch: -0.05,
                neckPitch: 0.04,
                bodyPitch: 0.06,
                bodyRoll: THREE.MathUtils.clamp(-steerIn * 0.16, -0.22, 0.22),
              });
            } else if (wantSprint && isRlPolicyLoaded('running')) {
              if (curPol !== 'running') {
                setRlPolicy('running', { autoReturnPolicy: null, durationSec: 0 });
              }
              setRlCommand({
                vx: THREE.MathUtils.clamp(0.38 + absMapSpeed / 55, 0.42, 0.56),
                vy: 0,
                wz: THREE.MathUtils.clamp(-steerIn * 0.9, -0.95, 0.95),
                headYaw: THREE.MathUtils.clamp(-steerIn * 0.45, -0.45, 0.45),
                headPitch: -0.06,
                neckPitch: 0.04,
                bodyPitch: 0.06,
                bodyRoll: 0,
              });
            } else {
              if (wantSprint && !isRlPolicyLoaded('running')) {
                void preloadRlPolicy('running');
              }
              if (curPol !== 'velocity') {
                setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
              }
              const forwardSign = (mapSnap?.speedMps ?? 0) >= 0 ? 1 : -1;
              // Tỷ lệ vx khớp trực tiếp với bước chân thực tế trên đường phố (12-15 m/s) -> không bị trượt chân!
              const vxMag = THREE.MathUtils.clamp(0.18 + absMapSpeed / 30, 0.22, 0.46);
              setRlCommand({
                vx: forwardSign > 0 ? vxMag : -0.2,
                vy: 0,
                wz: THREE.MathUtils.clamp(-steerIn * 0.9, -0.95, 0.95),
                headYaw: THREE.MathUtils.clamp(-steerIn * 0.45, -0.45, 0.45),
                headPitch: 0.02,
                neckPitch: 0,
                bodyPitch: 0,
                bodyRoll: 0,
              });
            }
          } else {
            if (curPol !== 'stand') setRlPolicy('stand');
            setRlCommand({
              vx: 0,
              vy: 0,
              wz: 0,
              bodyX: 0,
              bodyY: 0,
              bodyZ: 0,
              bodyPitch: 0,
              bodyRoll: 0,
              bodyYaw: 0,
              headYaw: Math.sin(elapsed * 0.9) * 0.24,
              headPitch: Math.cos(elapsed * 0.65) * 0.08,
              neckPitch: 0,
            });
          }
        }

        const mapRlFrame = stepMicroDuckRl(delta, false);
        if (mapRlFrame) {
          appState.activeRlPolicy = mapRlFrame.activePolicy;
          const rlOv = getAnimationRlOverlayCommand();
          const beakThrowJaw = getRlBeakThrowJawRad();
          updateRealMicroDuckVisuals(
            mapRlFrame,
            elapsed,
            delta,
            beakThrowJaw !== null ? beakThrowJaw : rlOv.active ? rlOv.beakOpen : 0
          );
        }
        return;
      }

      const groundRlEligible =
        !NON_GROUND_RL_STATES.has(appState.state) &&
        !appState.isMapInfiltrationActive &&
        !appState.isEdgePeekMode &&
        !appState.isMigratedOut &&
        !isWaterPoolActive() &&
        !isWindowSwingActive();

      if (groundRlEligible) {
        if (wasNonGroundRl) {
          wasNonGroundRl = false;
          if (!isMicroDuckFallenOrRecovering()) {
            resetMicroDuckRl('stand');
          }
        }

        if (isRlArena3dActive()) {
          const arenaFrame = stepMicroDuckRl(delta, false);
          if (arenaFrame) {
            updateRlArena3d(arenaFrame, delta, elapsed);
            // Lock avatarGroup position immediately to the same frame as arenaGroup (zero 1-frame phase lag)
            appState.avatarGroup.position.set(appState.posX, -appState.posY, appState.posZ || 0);
            const rlOv = getAnimationRlOverlayCommand();
            updateRealMicroDuckVisuals(arenaFrame, elapsed, delta, rlOv.active ? rlOv.beakOpen : 0, true);
          }
          prevDesktopStateForRl = appState.state;
          return;
        }

        if (appState.state === 'BUTT_PLANT' && prevDesktopStateForRl !== 'BUTT_PLANT') {
          triggerMicroDuckFallenState('on_back', 0.85, true);
          appState.rlManualOverrideTimer = 3.6;
        }
        prevDesktopStateForRl = appState.state;

        if (appState.rlManualOverrideTimer > 0) {
          appState.rlManualOverrideTimer = Math.max(0, appState.rlManualOverrideTimer - delta);
        }
        if (getActiveRlPolicy() === 'headstand') {
          appState.rlManualOverrideTimer = Math.max(appState.rlManualOverrideTimer, 1.5);
        }

        if (appState.rlManualOverrideTimer <= 0 && !isMicroDuckFallenOrRecovering()) {
          const curPol = getActiveRlPolicy();
          if (
            appState.state === 'WALKING' ||
            appState.state === 'PUSHING' ||
            appState.state === 'PULLING'
          ) {
            const brisk = appState.foodTarget !== null || appState.duckCrouchRoll;
            setRlPolicy('velocity');
            setRlCommand({
              vx: appState.microduckRollersMode ? (brisk ? 0.58 : 0.48) : (brisk ? 0.32 : 0.25),
              vy: 0,
              wz: 0,
              bodyZ: 0,
              bodyPitch: 0,
              bodyRoll: 0,
            });
          } else if (SEATED_RL_STATES.has(appState.state)) {
            if (curPol !== 'sitstand' || getSitTargetFlag() !== 1) {
              setRlPolicy('sitstand', { sitFlag: 1, autoReturnPolicy: null, durationSec: 0 });
            }
            setRlCommand({ vx: 0, vy: 0, wz: 0 });
          } else if (appState.state === 'SPIN') {
            if (curPol !== 'spin' && appState.stateTimer < 0.4) {
              setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 4.2 });
            }
          } else if (appState.state === 'BACKFLIP') {
            if (curPol !== 'roulade' && appState.stateTimer < 0.4) {
              setRlPolicy('roulade', { autoReturnPolicy: 'stand', durationSec: 2.3 });
            }
          } else if (curPol === 'sitstand' && getSitTargetFlag() === 1) {
            // Smoothly stand up from seated pose when transitioning back to IDLE/active desktop states
            setRlPolicy('sitstand', { sitFlag: 0 });
            setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
          } else if (curPol !== 'stand' && !(curPol === 'sitstand' && getSitTargetFlag() === 0)) {
            setRlPolicy('stand');
            setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
          } else {
            setRlCommand({ vx: 0, vy: 0, wz: 0 });
          }
        }

        // 3-Zone Distance-Tiered ONNX Gaze & Physical Body Turning:
        // - Zone 1 (Gần <= ~200px): Chỉ quay đầu & cổ (chân và thân đứng vững)
        // - Zone 2 (Trung bình ~200..460px): Đầu + Cổ + Xoắn/Nghiêng thân ONNX (bodyYaw/Pitch/Roll) trên 2 chân đứng yên
        // - Zone 3 (Xa > ~460px hoặc lệch góc lớn): Bật ONNX bước chân quay người thật (velstand.onnx obs[50] = wz)
        const curMovedPx = Math.hypot(
          appState.globalCursorX - rlGazeState.lastCursorX,
          appState.globalCursorY - rlGazeState.lastCursorY
        );
        if (curMovedPx >= 1.5) {
          rlGazeState.lastCursorX = appState.globalCursorX;
          rlGazeState.lastCursorY = appState.globalCursorY;
          rlGazeState.cursorQuietSec = 0;
        } else {
          rlGazeState.cursorQuietSec = Math.min(30, rlGazeState.cursorQuietSec + delta);
        }

        const animOverlay = getAnimationRlOverlayCommand();
        const activePolNow = getActiveRlPolicy();
        const isIdleStandLookEligible =
          gazeActiveForCursor &&
          !animOverlay.active &&
          activePolNow === 'stand' &&
          appState.rlManualOverrideTimer <= 0 &&
          !isMicroDuckFallenOrRecovering() &&
          (appState.state === 'IDLE' || appState.state === 'ALERT' || appState.state === 'WAVING');
        const canTwistBodyOnnx = isIdleStandLookEligible && !appState.microduckRollersMode;
        const canStepTurnOnnx = isIdleStandLookEligible;
        const isMovingGait =
          appState.state === 'WALKING' ||
          appState.state === 'PUSHING' ||
          appState.state === 'PULLING' ||
          activePolNow === 'velocity' ||
          activePolNow === 'running' ||
          activePolNow === 'roller';

        setRlFreeYawLookAt(canStepTurnOnnx);

        const curRootYaw = getRlRootYaw();
        const scalePx = appState.modelScale || 1;
        const nearMaxPx = 205 * scalePx;
        const midMaxPx = 460 * scalePx;

        // Smooth distance factors across the 3 zones
        const midFactor = smoothstep01(nearMaxPx * 0.72, nearMaxPx * 1.38, gazeCursorDistPx);
        const farFactor = smoothstep01(midMaxPx * 0.84, midMaxPx * 1.24, gazeCursorDistPx);
        const rawWorldRelYaw = THREE.MathUtils.clamp(
          gazeWorldYaw - (appState.facingAngle || 0),
          -1.32,
          1.32
        );
        const residualToBodyYaw = rawWorldRelYaw - curRootYaw;

        let cmdWz = 0;
        if (canStepTurnOnnx) {
          // Determine target physical rootYaw for ONNX foot-stepping turn
          if (rlGazeState.cursorQuietSec > 10.5) {
            // Chuột đứng yên lâu -> nhẹ nhàng bước xoay về hướng chính diện
            rlGazeState.desiredBodyRootYaw = 0;
          } else if (farFactor > 0.15 || Math.abs(residualToBodyYaw) > 0.62) {
            // Zone 3 (Xa) hoặc góc lệch vượt cổ -> ONNX bước chân xoay cả người theo chuột (tối đa ±60° để vẫn rõ mặt)
            const turnWeight = Math.max(farFactor, Math.abs(residualToBodyYaw) > 0.62 ? 0.68 : 0);
            rlGazeState.desiredBodyRootYaw = THREE.MathUtils.clamp(
              rawWorldRelYaw * (0.68 + 0.14 * turnWeight),
              -1.02,
              1.02
            );
          } else if (gazeCursorDistPx < nearMaxPx * 0.92 && Math.abs(curRootYaw) > 0.28) {
            // Chuột đưa lại gần trước mặt khi thân đang xoay lệch -> tự xoay nhẹ về hướng trước mặt
            rlGazeState.desiredBodyRootYaw = THREE.MathUtils.clamp(rawWorldRelYaw * 0.32, -0.35, 0.35);
          } else if (!rlGazeState.turningBodyOnnx) {
            // Zone 1 / Zone 2 ổn định -> giữ nguyên vị trí 2 chân, không bước nhấp nháy
            rlGazeState.desiredBodyRootYaw = curRootYaw;
          }

          const yawErr = rlGazeState.desiredBodyRootYaw - curRootYaw;
          const enterThresh = 0.20;
          const exitThresh = 0.07;
          if (!rlGazeState.turningBodyOnnx && Math.abs(yawErr) > enterThresh) {
            rlGazeState.turningBodyOnnx = true;
          } else if (rlGazeState.turningBodyOnnx && Math.abs(yawErr) < exitThresh) {
            rlGazeState.turningBodyOnnx = false;
          }

          if (rlGazeState.turningBodyOnnx) {
            const rawWz = THREE.MathUtils.clamp(yawErr * 2.15, -1.22, 1.22);
            const minEffectiveWz = appState.microduckRollersMode ? 0.36 : 0.46;
            cmdWz = Math.abs(rawWz) < minEffectiveWz ? Math.sign(yawErr) * minEffectiveWz : rawWz;
          }
        } else {
          rlGazeState.turningBodyOnnx = false;
          rlGazeState.desiredBodyRootYaw = 0;
        }
        rlGazeState.lastCmdWz = cmdWz;

        let tgtHeadYaw = 0;
        let tgtHeadPitch = 0;
        let tgtHeadRoll = 0;
        let tgtNeckPitch = 0;
        let tgtBodyYaw = 0;
        let tgtBodyPitch = 0;
        let tgtBodyRoll = 0;
        let tgtBodyY = 0;
        let tgtBodyZ = 0;

        if (gazeActiveForCursor) {
          // Góc nhìn còn lại tính theo hướng thân MuJoCo thực tế (curRootYaw)
          const effYaw = THREE.MathUtils.clamp(rawWorldRelYaw - curRootYaw, -1.18, 1.18);
          const absEffYaw = Math.abs(effYaw);
          const signEffYaw = effYaw >= 0 ? 1 : -1;
          const microBreathPitch = Math.sin(elapsed * 2.15) * 0.014;
          const microCuriousRoll = Math.sin(elapsed * 1.45) * 0.016;

          if (rlGazeState.turningBodyOnnx) {
            // Zone 3 đang bước chân ONNX quay người: khóa đầu & cổ bám chặt con trỏ trong lúc chân xoay thân theo!
            tgtHeadYaw = THREE.MathUtils.clamp(effYaw * 0.92, -0.66, 0.66);
            tgtNeckPitch = THREE.MathUtils.clamp(-gazeLocalPitch * 0.42, -0.38, 0.38);
            tgtHeadPitch = THREE.MathUtils.clamp(gazeLocalPitch * 0.64 + microBreathPitch, -0.40, 0.40);
            tgtHeadRoll = THREE.MathUtils.clamp(effYaw * 0.16, -0.20, 0.20);
          } else if (canTwistBodyOnnx) {
            // Zone 1 (midFactor ~ 0): chỉ quay đầu + cổ; Zone 2 (midFactor -> 1): thêm xoắn/nghiêng thân ONNX
            const yawExcess = Math.max(0, absEffYaw - 0.05) * signEffYaw;
            tgtBodyYaw = THREE.MathUtils.clamp(yawExcess * 0.52 * midFactor, -0.50, 0.50);
            // Đầu gánh toàn bộ góc còn lại để (curRootYaw + bodyYaw + headYaw) luôn chĩa thẳng vào chuột
            tgtHeadYaw = THREE.MathUtils.clamp(effYaw - tgtBodyYaw * 0.72, -0.66, 0.66);
            // Cổ vươn/cúi mượt theo chiều dọc và độ lệch ngang
            tgtNeckPitch = THREE.MathUtils.clamp(
              -gazeLocalPitch * (0.44 + 0.12 * midFactor) - absEffYaw * 0.09 * midFactor,
              -0.44,
              0.44
            );
            tgtHeadPitch = THREE.MathUtils.clamp(
              gazeLocalPitch * 0.70 + microBreathPitch,
              -0.44,
              0.44
            );
            // Nghiêng đầu tò mò tự nhiên
            tgtHeadRoll = THREE.MathUtils.clamp(
              effYaw * 0.22 - gazeLocalPitch * 0.08 * signEffYaw + microCuriousRoll,
              -0.25,
              0.25
            );
            // Xoắn/đổ trọng tâm thân ONNX tỉ lệ mượt theo độ xa (midFactor)
            tgtBodyPitch = THREE.MathUtils.clamp(
              (gazeLocalPitch * 0.24 + absEffYaw * 0.05) * midFactor,
              -0.18,
              0.20
            );
            tgtBodyRoll = THREE.MathUtils.clamp(effYaw * 0.15 * midFactor, -0.15, 0.15);
            tgtBodyY = THREE.MathUtils.clamp(effYaw * 0.016 * midFactor, -0.015, 0.015);
            tgtBodyZ = THREE.MathUtils.clamp(
              (-absEffYaw * 0.008 - Math.max(0, gazeLocalPitch) * 0.014 + Math.max(0, -gazeLocalPitch) * 0.012) *
                midFactor,
              -0.018,
              0.014
            );
          } else if (isMovingGait) {
            // Đang đi bộ/trượt patin: liếc đầu & cổ nhẹ không làm mất thăng bằng bước chân
            tgtHeadYaw = THREE.MathUtils.clamp(effYaw * 0.52, -0.46, 0.46);
            tgtHeadPitch = THREE.MathUtils.clamp(gazeLocalPitch * 0.52, -0.30, 0.30);
            tgtNeckPitch = THREE.MathUtils.clamp(-gazeLocalPitch * 0.34, -0.28, 0.28);
            tgtHeadRoll = THREE.MathUtils.clamp(effYaw * 0.12, -0.14, 0.14);
          } else {
            // Đang ngồi hoặc đứng trên bánh patin: đầu + cổ xoay linh hoạt theo góc dư
            tgtHeadYaw = THREE.MathUtils.clamp(effYaw * 0.78, -0.62, 0.62);
            tgtHeadPitch = THREE.MathUtils.clamp(gazeLocalPitch * 0.64 + microBreathPitch, -0.40, 0.40);
            tgtNeckPitch = THREE.MathUtils.clamp(-gazeLocalPitch * 0.42 - absEffYaw * 0.07, -0.36, 0.36);
            tgtHeadRoll = THREE.MathUtils.clamp(effYaw * 0.18 + microCuriousRoll, -0.22, 0.22);
          }
        }

        // Staggered exponential smoothing: Head fastest (14/s) -> Neck medium (8.8/s) -> Body weighty (5.4/s)
        const kHead = Math.min(1, 1 - Math.exp(-14.0 * delta));
        const kNeck = Math.min(1, 1 - Math.exp(-8.8 * delta));
        const kBody = Math.min(1, 1 - Math.exp(-5.4 * delta));

        rlGazeState.headYaw += (tgtHeadYaw - rlGazeState.headYaw) * kHead;
        rlGazeState.headPitch += (tgtHeadPitch - rlGazeState.headPitch) * kHead;
        rlGazeState.headRoll += (tgtHeadRoll - rlGazeState.headRoll) * kHead;
        rlGazeState.neckPitch += (tgtNeckPitch - rlGazeState.neckPitch) * kNeck;
        rlGazeState.bodyYaw += (tgtBodyYaw - rlGazeState.bodyYaw) * kBody;
        rlGazeState.bodyPitch += (tgtBodyPitch - rlGazeState.bodyPitch) * kBody;
        rlGazeState.bodyRoll += (tgtBodyRoll - rlGazeState.bodyRoll) * kBody;
        rlGazeState.bodyY += (tgtBodyY - rlGazeState.bodyY) * kBody;
        rlGazeState.bodyZ += (tgtBodyZ - rlGazeState.bodyZ) * kBody;

        // Map smoothed 3-stage gaze, desktop states, and AnimationBinder 10D overlay to physical RL commands
        let cmdHeadYaw = rlGazeState.headYaw;
        let cmdHeadPitch = rlGazeState.headPitch;
        let cmdNeckPitch = rlGazeState.neckPitch;
        let cmdHeadRoll = rlGazeState.headRoll;
        let cmdBodyX = 0;
        let cmdBodyY = rlGazeState.bodyY;
        let cmdBodyZ = rlGazeState.bodyZ;
        let cmdBodyRoll = rlGazeState.bodyRoll;
        let cmdBodyPitch = rlGazeState.bodyPitch;
        let cmdBodyYaw = rlGazeState.bodyYaw;

        if (appState.state === 'SLEEP') {
          cmdHeadYaw = 0;
          cmdHeadPitch = 0.42 + Math.sin(elapsed * 1.4) * 0.03;
          cmdNeckPitch = 0.30;
          cmdHeadRoll = 0.14;
          cmdBodyYaw = 0;
          cmdBodyPitch = 0;
          cmdBodyRoll = 0;
          cmdBodyY = 0;
          cmdBodyZ = 0;
        } else if (appState.state === 'TIRED') {
          cmdHeadYaw = rlGazeState.headYaw * 0.35;
          cmdHeadPitch = 0.28 + Math.sin(elapsed * 2.2) * 0.04;
          cmdNeckPitch = 0.18;
          cmdHeadRoll = Math.sin(elapsed * 1.1) * 0.08;
          cmdBodyYaw = 0;
          cmdBodyPitch = 0;
          cmdBodyRoll = 0;
          cmdBodyY = 0;
          cmdBodyZ = 0;
        } else if (appState.state === 'FISHING') {
          cmdHeadYaw = appState.walkDir * 0.18;
          cmdHeadPitch = 0.22 + Math.sin(elapsed * 1.6) * 0.05;
          cmdNeckPitch = 0.08;
          cmdBodyYaw = 0;
          cmdBodyPitch = 0;
          cmdBodyRoll = 0;
          cmdBodyY = 0;
          cmdBodyZ = 0;
        } else if (appState.state === 'EATING') {
          const peck = Math.abs(Math.sin(elapsed * 7.5));
          cmdHeadPitch = 0.22 + peck * 0.22;
          cmdNeckPitch = 0.12 + peck * 0.14;
          cmdBodyPitch = 0.16 * peck;
          cmdBodyZ = -0.015 * peck;
          cmdBodyYaw = 0;
          cmdBodyRoll = 0;
          cmdBodyY = 0;
        } else if (appState.state === 'RADAR' || appState.state === 'SCANNING') {
          cmdHeadYaw = Math.sin(elapsed * 5.2) * 0.52;
          cmdHeadPitch = Math.cos(elapsed * 3.0) * 0.22;
          cmdNeckPitch = -cmdHeadPitch * 0.35;
          cmdBodyYaw = Math.sin(elapsed * 2.6) * 0.26;
        } else if (appState.state === 'HEADPAT') {
          cmdBodyRoll = Math.sin(elapsed * 7.2) * 0.14;
          cmdHeadPitch = -0.15;
          cmdNeckPitch = 0.10;
        } else if (appState.state === 'DANCING' || appState.rhythmIntensity > 0.25) {
          const beat = Math.sin(elapsed * 8.5);
          cmdBodyZ = beat * 0.018;
          cmdBodyRoll = Math.cos(elapsed * 4.25) * 0.2;
          cmdHeadPitch = beat * 0.18;
          cmdBodyYaw = 0;
        }

        if (activePolNow === 'spin') {
          cmdNeckPitch = 0;
          cmdHeadPitch = 0;
          cmdHeadYaw = 0.22;
          cmdHeadRoll = 0;
          cmdBodyX = 0;
          cmdBodyY = 0;
          cmdBodyZ = 0;
          cmdBodyRoll = 0;
          cmdBodyPitch = 0;
          cmdBodyYaw = 0;
          cmdWz = 0;
        } else if (animOverlay.active) {
          cmdNeckPitch = animOverlay.neckPitch;
          cmdHeadPitch = animOverlay.headPitch;
          cmdHeadYaw = animOverlay.headYaw;
          cmdHeadRoll = animOverlay.headRoll;
          cmdBodyX = animOverlay.bodyX;
          cmdBodyY = animOverlay.bodyY;
          cmdBodyZ = THREE.MathUtils.clamp(cmdBodyZ + animOverlay.bodyZ, -0.034, 0.034);
          cmdBodyRoll = THREE.MathUtils.clamp(cmdBodyRoll + animOverlay.bodyRoll, -0.44, 0.44);
          cmdBodyPitch = animOverlay.bodyPitch;
          cmdBodyYaw = animOverlay.bodyYaw;
          cmdWz = 0;
        } else {
          // Cộng hưởng mô-men động lực học phụ kiện & gió 4 hướng vào ONNX khi đang đứng/trượt trên sàn
          const liveDyn = getLiveAccessoryDynamics();
          if (Math.abs(liveDyn.pitchRad) > 0.015 && (appState.microduckRollersMode || appState.hasBackJetpack())) {
            cmdBodyPitch = THREE.MathUtils.clamp(cmdBodyPitch + liveDyn.pitchRad * 0.72, -0.42, 0.44);
            cmdNeckPitch = THREE.MathUtils.clamp(cmdNeckPitch - liveDyn.pitchRad * 0.42, -0.42, 0.42);
            cmdHeadPitch = THREE.MathUtils.clamp(cmdHeadPitch - liveDyn.pitchRad * 0.35, -0.4, 0.4);
          }
          if (Math.abs(liveDyn.windLeanRad) > 0.012) {
            const windRoll = liveDyn.windLeanRad * (appState.walkDir >= 0 ? 1 : -1);
            cmdBodyRoll = THREE.MathUtils.clamp(cmdBodyRoll + windRoll * 0.85, -0.44, 0.44);
            cmdHeadRoll = THREE.MathUtils.clamp(cmdHeadRoll + windRoll * 0.52, -0.38, 0.38);
            cmdNeckPitch = THREE.MathUtils.clamp(cmdNeckPitch + Math.abs(liveDyn.windLeanRad) * 0.45, -0.42, 0.42);
          }
          // Tầng 3: Khi gió vượt ngưỡng chống gió (`windTipThresholdMps`), tự hạ trọng tâm (crouch) giữ thăng bằng!
          if (liveDyn.windCrouchBiasM < -0.002) {
            cmdBodyZ = THREE.MathUtils.clamp(cmdBodyZ + liveDyn.windCrouchBiasM, -0.036, 0.03);
            cmdBodyPitch = THREE.MathUtils.clamp(cmdBodyPitch + Math.abs(liveDyn.windCrouchBiasM) * 7.5, -0.42, 0.44);
          }
        }

        setRlCommand({
          ...(activePolNow === 'stand' ? { wz: cmdWz } : {}),
          neckPitch: cmdNeckPitch,
          headPitch: cmdHeadPitch,
          headYaw: cmdHeadYaw,
          headRoll: cmdHeadRoll,
          bodyX: cmdBodyX,
          bodyY: cmdBodyY,
          bodyZ: cmdBodyZ,
          bodyRoll: cmdBodyRoll,
          bodyPitch: cmdBodyPitch,
          bodyYaw: cmdBodyYaw,
        });

        const gazeSettled =
          !rlGazeState.turningBodyOnnx &&
          Math.abs(cmdWz) < 0.02 &&
          rlGazeState.cursorQuietSec >= 2.2 &&
          Math.abs(tgtHeadYaw - rlGazeState.headYaw) < 0.015 &&
          Math.abs(tgtBodyYaw - rlGazeState.bodyYaw) < 0.015 &&
          Math.abs(tgtHeadPitch - rlGazeState.headPitch) < 0.015;
        const canFreezeRlIdle =
          (appState.state === 'IDLE' || appState.state === 'SLEEP' || appState.state === 'TIRED') &&
          !animOverlay.active &&
          appState.rlManualOverrideTimer <= 0 &&
          !isMicroDuckFallenOrRecovering() &&
          !hasActiveMicroDuckAmbientWind() &&
          getActiveRlPolicy() === 'stand' &&
          appState.rhythmIntensity <= 0.1 &&
          gazeSettled &&
          Math.abs(curRootYaw) < 0.08 &&
          Math.abs(cmdHeadYaw) < 0.08 &&
          Math.abs(cmdBodyYaw) < 0.05 &&
          Math.abs(cmdHeadPitch) < 0.08;
        if (canFreezeRlIdle) {
          rlIdleFreezeAccumSec = Math.min(10, rlIdleFreezeAccumSec + delta);
        } else {
          rlIdleFreezeAccumSec = 0;
        }
        const pauseIdleRl = rlIdleFreezeAccumSec >= 1.8;

        endFlightResponse();
        stopNativeFlightCore();
        const frame = stepMicroDuckRl(delta, pauseIdleRl);
        if (frame) {
          appState.activeRlPolicy = frame.activePolicy;
          if (
            !isClackStandoffActive() &&
            (frame.activePolicy === 'velocity' ||
              frame.activePolicy === 'running' ||
              frame.activePolicy === 'backwards_scoot' ||
              frame.activePolicy === 'moonwalk' ||
              frame.activePolicy === 'strut' ||
              frame.activePolicy === 'pecking_around' ||
              frame.activePolicy === 'deep_crouch' ||
              frame.activePolicy === 'long_jump' ||
              frame.activePolicy === 'roller' ||
              frame.activePolicy === 'roller_crouch') &&
            Math.abs(frame.dxForwardMeters) > 1e-6
          ) {
            const stepPx = frame.dxForwardMeters * MICRODUCK_METERS_TO_PX * appState.modelScale;
            appState.posX += appState.walkDir * stepPx;
            const margin = 80;
            if (appState.posX <= margin) {
              appState.posX = margin;
              if (frame.activePolicy === 'running') appState.walkDir = 1;
            } else if (appState.posX >= appState.W - margin) {
              appState.posX = appState.W - margin;
              if (frame.activePolicy === 'running') appState.walkDir = -1;
            }
          } else if (frame.activePolicy === 'sideroll' && Math.abs(frame.dyLateralMeters) > 1e-6) {
            const latPx = frame.dyLateralMeters * MICRODUCK_METERS_TO_PX * appState.modelScale;
            appState.posX = THREE.MathUtils.clamp(appState.posX + latPx * 0.65, 80, Math.max(80, appState.W - 80));
          }
          const rlOv = getAnimationRlOverlayCommand();
          const beakThrowJaw = getRlBeakThrowJawRad();
          updateRealMicroDuckVisuals(
            frame,
            elapsed,
            delta,
            beakThrowJaw !== null ? beakThrowJaw : rlOv.active ? rlOv.beakOpen : 0
          );
        }
        return;
      }

      // Non-ground Desktop Mate state (dragging, falling, swimming, climbing, sleeping)
      setRlFreeYawLookAt(false);
      rlGazeState.turningBodyOnnx = false;
      rlGazeState.lastCmdWz = 0;
      if (isRlArena3dActive()) {
        stopRlArena3d(false);
      }
      if (!wasNonGroundRl) {
        wasNonGroundRl = true;
        if (!isMicroDuckFallenOrRecovering()) {
          resetMicroDuckRl('stand');
        }
      }
      prevDesktopStateForRl = appState.state;
      if (isPhysicsFlightClipPlaying()) {
        const clipFrame = stepPhysicsFlightClipFrame(delta);
        if (clipFrame) {
          const rlOv = getAnimationRlOverlayCommand();
          updateRealMicroDuckVisuals(clipFrame, elapsed, delta, rlOv.active ? rlOv.beakOpen : 0);
          return;
        }
      }

      const usePhysicsCoreAirPose =
        (appState.state === 'PARACHUTING' || appState.state === 'FLYING_ROCKET') &&
        (appState.hasBootThrusters() ||
          appState.hasBackJetpack() ||
          appState.hasBambooCopter() ||
          appState.hasMiniWings() ||
          appState.hasLandingUmbrella());

      if (!usePhysicsCoreAirPose) {
        endFlightResponse();
        stopNativeFlightCore();
      }
      const pausedFrame =
        usePhysicsCoreAirPose
            ? (sampleNativeFlightPoseFrame(delta) ??
                stepMicroDuckPhysicsCoreFlightPose(getFlightPoseInput(elapsed, delta)))
            : appState.hasBackJetpack() &&
                (appState.state === 'FLYING_ROCKET' || appState.state === 'JUMPING')
              ? stepMicroDuckBackJetpackPose(elapsed, appState.thrusterThrottle, delta)
              : appState.hasBootThrusters() &&
                  !appState.throwLandingPending &&
                  (appState.state === 'FLYING_ROCKET' ||
                    appState.state === 'JUMPING' ||
                    appState.state === 'FALLING')
                ? stepMicroDuckThrusterFlightPose(
                    elapsed,
                    appState.thrusterFlightPhase !== 'idle'
                      ? appState.thrusterFlightPhase
                      : appState.state === 'FLYING_ROCKET' || appState.state === 'JUMPING'
                        ? 'boost'
                        : 'hover',
                    appState.velX * 60,
                    appState.walkDir,
                    delta
                  )
                : stepMicroDuckRl(delta, true);
      if (pausedFrame) {
        const rlOv = getAnimationRlOverlayCommand();
        updateRealMicroDuckVisuals(pausedFrame, elapsed, delta, rlOv.active ? rlOv.beakOpen : 0);
      }
      return;
    }

    if (appState.state === 'BACKFLIP') {
      const spinAngle = -elapsed * 11.5;
      rigRoot.rotation.x = spinAngle;
    } else if (appState.state === 'SPIN') {
      rigRoot.rotation.y = elapsed * 14.0;
    }
    animateMicroDuck(elapsed, delta, lerpRate);
  } else {
    animateAnimeIdol(elapsed, delta, lerpRate);
  }

  // 4. Áp dụng góc nhìn và hướng đầu
  if (appState.state === 'RADAR') {
    lookYaw = Math.sin(elapsed * 5.5) * 0.72;
    lookPitch = Math.cos(elapsed * 3.2) * 0.28;
  } else if (appState.state === 'SLEEP') {
    lookYaw = 0;
    lookPitch = 0.45;
  } else if (appState.state === 'DRAGGING' && appState.builtinModelType === 'microduck') {
    lookYaw = Math.sin(elapsed * 7.5) * 0.22;
    lookPitch = -0.14;
  }

  if (appState.state !== 'HEADPAT') {
    const idleTiltZ =
      appState.builtinModelType === 'microduck' && appState.state === 'IDLE'
        ? Math.sin(elapsed * 1.35) * 0.035
        : 0;
    lerpRot(rigHead, 'z', idleTiltZ, lerpRate);
  } else if (appState.builtinModelType === 'microduck') {
    lerpRot(rigHead, 'z', Math.sin(elapsed * 7.2) * 0.16, lerpRate);
  }
  lerpRot(rigHead, 'y', lookYaw, lerpRate);
  if (appState.state !== 'EATING' && appState.state !== 'TIRED') {
    lerpRot(rigHead, 'x', lookPitch, lerpRate);
  }
}

