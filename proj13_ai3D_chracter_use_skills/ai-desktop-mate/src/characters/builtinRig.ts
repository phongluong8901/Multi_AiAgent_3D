import * as THREE from 'three';
import { appState } from '../core/state';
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
  isRealMicroDuckMounted,
  MICRODUCK_METERS_TO_PX,
  updateRealMicroDuckVisuals,
} from './microduck/microduckRealModel';
import {
  getActiveRlPolicy,
  getSitTargetFlag,
  isMicroDuckRlReady,
  resetMicroDuckRl,
  setRlCommand,
  setRlPolicy,
  stepMicroDuckRl,
  type MicroDuckRlPolicyId,
} from '../physics/microduckRlEngine';
import { isWaterPoolActive } from '../core/waterPool';
import { isWindowSwingActive } from '../physics/windowSwing';
import { getAnimationRlOverlayCommand } from '../core/animationBinder';

const NON_GROUND_RL_STATES = new Set([
  'DRAGGING',
  'FALLING',
  'JUMPING',
  'CLIMBING',
  'SWIMMING',
  'PARACHUTING',
  'FLYING_ROCKET',
  'SWINGING_WINDOW',
  'SLEEP',
  'TIRED',
  'BUTT_PLANT',
  'FISHING',
]);

let wasNonGroundRl = false;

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

  if (policy === 'velocity') {
    appState.rlManualOverrideTimer = durationSec ?? 4.5;
    appState.setState('WALKING');
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.26, vy: 0, wz: 0 });
  } else if (policy === 'stand') {
    appState.rlManualOverrideTimer = 0;
    appState.setState('IDLE');
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
  } else if (policy === 'sitstand') {
    appState.setState('IDLE');
    setRlPolicy('sitstand');
    const sitting = getSitTargetFlag() === 1;
    appState.rlManualOverrideTimer = sitting ? 600 : 2.2;
  } else if (policy === 'roulade') {
    appState.rlManualOverrideTimer = durationSec ?? 2.4;
    appState.setState('IDLE');
    setRlPolicy('roulade', { autoReturnPolicy: 'stand', durationSec: 2.3 });
  } else if (policy === 'ball_kick') {
    appState.rlManualOverrideTimer = durationSec ?? 3.1;
    appState.setState('IDLE');
    setRlPolicy('ball_kick', { autoReturnPolicy: 'stand', durationSec: 3.0 });
  } else if (policy === 'ground_pick') {
    appState.rlManualOverrideTimer = durationSec ?? 2.9;
    appState.setState('IDLE');
    setRlPolicy('ground_pick', { autoReturnPolicy: 'stand', durationSec: 2.8 });
  } else if (policy === 'spin') {
    appState.rlManualOverrideTimer = durationSec ?? 2.5;
    appState.setState('IDLE');
    setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 2.4 });
  }

  appState.activeRlPolicy = getActiveRlPolicy();
  return true;
}

/** Chuyển đổi qua lại giữa Anime Idol và NVIDIA MicroDuck */
export function switchBuiltinCharacterType(type: 'idol' | 'microduck') {
  if (type === 'microduck') {
    createMicroDuckCharacter();
  } else {
    createDetailedAnimeCharacter();
  }
}

export function animateBuiltinCharacter(elapsed: number, delta: number) {
  if (!rigRoot || !rigHips || !rigTorso || !rigHead) return;

  const lerpRate = Math.min(1, 1 - Math.exp(-14 * delta));

  // 1. Tính toán hướng nhìn (Look-At)
  let lookYaw = 0;
  let lookPitch = 0;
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
    const dx = appState.globalCursorX - appState.posX;
    const dy = appState.globalCursorY - (appState.posY - 115 * appState.modelScale);
    lookYaw = THREE.MathUtils.clamp(dx / 340, -0.45, 0.45);
    lookPitch = THREE.MathUtils.clamp(dy / 340, -0.28, 0.28);
  }

  // 2. Hồi tiếp mượt góc xoay tổng khi thoát nhào lộn / xoay tròn (tránh giật cục 1 frame)
  if (appState.state !== 'BACKFLIP' && appState.state !== 'SPIN') {
    lerpRot(rigRoot, 'x', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
    lerpRot(rigRoot, 'y', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
    lerpRot(rigRoot, 'z', 0, Math.min(1, 1 - Math.exp(-16 * delta)));
  }

  // 3. Chạy diễn hoạt chuyên biệt cho từng nhân vật (không chồng chéo xương Idol lên MicroDuck)
  if (appState.builtinModelType === 'microduck') {
    if (appState.microduckRlMode && isRealMicroDuckMounted() && isMicroDuckRlReady()) {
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
          resetMicroDuckRl('stand');
        }

        if (appState.rlManualOverrideTimer > 0) {
          appState.rlManualOverrideTimer = Math.max(0, appState.rlManualOverrideTimer - delta);
        }

        if (appState.rlManualOverrideTimer <= 0) {
          if (
            appState.state === 'WALKING' ||
            appState.state === 'PUSHING' ||
            appState.state === 'PULLING'
          ) {
            setRlPolicy('velocity');
            setRlCommand({ vx: 0.25, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
          } else if (appState.state === 'SPIN') {
            setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 2.4 });
          } else if (appState.state === 'BACKFLIP') {
            setRlPolicy('roulade', { autoReturnPolicy: 'stand', durationSec: 2.3 });
          } else if (getActiveRlPolicy() !== 'stand') {
            setRlPolicy('stand');
            setRlCommand({ vx: 0, vy: 0, wz: 0, bodyZ: 0, bodyPitch: 0, bodyRoll: 0 });
          } else {
            setRlCommand({ vx: 0, vy: 0, wz: 0 });
          }
        }

        // Map cursor look-at, special states, and AnimationBinder 10D overlay to physical neck/head/body RL commands
        let cmdHeadYaw = lookYaw;
        let cmdHeadPitch = lookPitch;
        let cmdNeckPitch = -lookPitch * 0.35;
        let cmdHeadRoll = 0;
        let cmdBodyX = 0;
        let cmdBodyY = 0;
        let cmdBodyZ = 0;
        let cmdBodyRoll = 0;
        let cmdBodyPitch = 0;
        let cmdBodyYaw = 0;

        if (appState.state === 'RADAR' || appState.state === 'SCANNING') {
          cmdHeadYaw = Math.sin(elapsed * 5.2) * 0.45;
          cmdHeadPitch = Math.cos(elapsed * 3.0) * 0.22;
        } else if (appState.state === 'HEADPAT') {
          cmdBodyRoll = Math.sin(elapsed * 7.2) * 0.14;
          cmdHeadPitch = -0.15;
        } else if (appState.state === 'DANCING' || appState.rhythmIntensity > 0.25) {
          const beat = Math.sin(elapsed * 8.5);
          cmdBodyZ = beat * 0.018;
          cmdBodyRoll = Math.cos(elapsed * 4.25) * 0.2;
          cmdHeadPitch = beat * 0.18;
        }

        const animOverlay = getAnimationRlOverlayCommand();
        if (animOverlay.active) {
          cmdNeckPitch = animOverlay.neckPitch;
          cmdHeadPitch = animOverlay.headPitch;
          cmdHeadYaw = animOverlay.headYaw;
          cmdHeadRoll = animOverlay.headRoll;
          cmdBodyX = animOverlay.bodyX;
          cmdBodyY = animOverlay.bodyY;
          cmdBodyZ = THREE.MathUtils.clamp(cmdBodyZ + animOverlay.bodyZ, -0.028, 0.028);
          cmdBodyRoll = THREE.MathUtils.clamp(cmdBodyRoll + animOverlay.bodyRoll, -0.38, 0.38);
          cmdBodyPitch = animOverlay.bodyPitch;
          cmdBodyYaw = animOverlay.bodyYaw;
        }

        setRlCommand({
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

        const frame = stepMicroDuckRl(delta, false);
        if (frame) {
          appState.activeRlPolicy = frame.activePolicy;
          if (frame.activePolicy === 'velocity' && Math.abs(frame.dxForwardMeters) > 1e-6) {
            const stepPx = frame.dxForwardMeters * MICRODUCK_METERS_TO_PX * appState.modelScale;
            appState.posX += appState.walkDir * stepPx;
          }
          updateRealMicroDuckVisuals(frame, elapsed, delta);
        }
        return;
      }

      // Non-ground Desktop Mate state (dragging, falling, swimming, climbing, sleeping)
      if (!wasNonGroundRl) {
        wasNonGroundRl = true;
        resetMicroDuckRl(appState.state === 'SLEEP' ? 'sit' : 'stand');
      }
      const pausedFrame = stepMicroDuckRl(delta, true);
      if (pausedFrame) {
        updateRealMicroDuckVisuals(pausedFrame, elapsed, delta);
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

