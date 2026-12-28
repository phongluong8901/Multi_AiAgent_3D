import * as THREE from 'three';
import { listen } from '@tauri-apps/api/event';
import { setHeartbeatHibernated } from './core/heartbeat';
import { appState } from './core/state';
import { initScene, renderSceneOptimized, updateGroundAura } from './core/scene';
import { hasWideParticlesOrEffects, updateParticles } from './core/particles';
import { hasActiveActionProps3D, updateActionProps3D } from './core/props3d';
import { isWaterPoolActive, updateWaterPool } from './core/waterPool';
import { getRlArenaPose3d, isRlArena3dActive } from './core/rlArenaBridge';
import {
  hasRhythmGooseVisuals,
  registerRhythmGooseSpeakCallback,
  updateRhythmAndGoose,
} from './core/rhythmAndGoose';
import {
  hasFetchBallVisuals,
  registerFetchBallSpeakCallback,
  updateFetchBall3D,
} from './core/fetchBall3d';
import {
  getClackDeskScreenBounds,
  hasClackVisuals,
  isClackStandoffActive,
  registerClackSpeakCallback,
  updateClackCompanion3d,
} from './core/clackCompanion3d';
import { updateP2pArena, isP2pSessionActive } from './core/p2pArenaBridge';
import {
  createMicroDuckCharacter,
  createDetailedAnimeCharacter,
  createOrionCharacter,
  createJumperCharacter,
  animateBuiltinCharacter,
  isRealMicroDuckMounted,
  isRealMicroDuckGazeTurning,
  isRealOrionMounted,
  isRealJumperMounted,
  registerAccessorySpeakCallback,
  updateAccessoryAnimation,
} from './characters/characterRig';
import {
  registerSpeakCallback,
  loadCachedVrm,
  loadVrmFromBlobUrl,
  animateVrmCharacter,
  animateGlbCharacter,
} from './characters/vrmManager';
import { registerPhysicsSpeakCallback, stepPhysicsAndRoam } from './physics/physics';
import { getMapDuckPose3D } from './frontend/features/mapWorld/mapDuckBridge';
import { registerWindowSpeakCallback } from './physics/windowInteract';
import { isWindowSwingActive, registerWindowSwingSpeakCallback } from './physics/windowSwing';
import { isDesktopIconTaskActive } from './physics/desktopIconInteract';
import {
  initUi,
  isCompanionOrbSettling,
  isWebEggSettling,
  getWebEggScreenBounds,
  isTypewriterActive,
  speakMessage,
  triggerDance,
  updateTypewriter,
  updateUiPosition,
  syncHitboxToRust,
} from './frontend/ui';
import { initInput } from './frontend/input';
import { initAssistant, registerAssistantCallbacks } from './backend/assistant';
import { initAnimationBinder, isAnimationOverlayActive, onAnimationFired, trackCharacterStateTransition, applyAnimationOverlayFrame, beginAnimationOverlayFrame, playClip } from './core/animationBinder';
import { initSnowIconRenderer } from './core/snowIconRenderer';
import { initProactiveContextCompanion, registerContextCompanionSpeakCallback } from './core/contextCompanion';
import { initUiMotion } from './frontend/uiMotion';
import { sampleActiveVoiceLipSync } from './frontend/features/voiceTts';

const container = document.getElementById('canvas-container') as HTMLElement;
initScene(container);

const activeType = localStorage.getItem('mate_active_character_type') || 'microduck';
if (activeType === 'idol') {
  createDetailedAnimeCharacter();
} else if (activeType === 'orion') {
  createOrionCharacter();
} else if (activeType === 'jumper') {
  createJumperCharacter();
} else if (activeType === 'custom_vrm') {
  createMicroDuckCharacter(); // Hiển thị MicroDuck trước để không bao giờ bị rỗng màn hình
  loadCachedVrm()
    .then((cached) => {
      if (cached) {
        const blobUrl = URL.createObjectURL(new Blob([cached.buffer]));
        loadVrmFromBlobUrl(blobUrl, cached.name);
      }
    })
    .catch(() => {
      createMicroDuckCharacter();
    });
} else {
  // Mặc định luôn khởi tạo NVIDIA MicroDuck
  createMicroDuckCharacter();
}

try {
  initUi();
initSnowIconRenderer();
} catch (err) {
  console.error('[INIT ERROR] initUi failed:', err);
}

try {
  initInput();
} catch (err) {
  console.error('[INIT ERROR] initInput failed:', err);
}

registerSpeakCallback(speakMessage);
registerPhysicsSpeakCallback(speakMessage);
registerWindowSpeakCallback(speakMessage);
registerWindowSwingSpeakCallback(speakMessage);
registerAccessorySpeakCallback(speakMessage);
registerRhythmGooseSpeakCallback(speakMessage);
registerFetchBallSpeakCallback(speakMessage);
registerClackSpeakCallback(speakMessage);
registerContextCompanionSpeakCallback(speakMessage);
registerAssistantCallbacks(speakMessage, triggerDance);

try {
  initAssistant();
} catch (err) {
  console.error('[INIT ERROR] initAssistant failed:', err);
}

try {
  initAnimationBinder();
  initProactiveContextCompanion();
  window.addEventListener('duck-play-clip-request', (ev: Event) => {
    const detail = (ev as CustomEvent<{ clip?: string }>).detail;
    if (detail?.clip) {
      playClip(detail.clip);
    }
  });
  initUiMotion();
  window.setTimeout(() => {
    void import('./frontend/components/animationManagerModal').then((m) =>
      m.initAnimationManagerUi()
    );
  }, 650);
} catch (err) {
  console.error('[INIT ERROR] initAnimationBinder failed:', err);
}

document.body.classList.toggle('eco-mode', appState.ecoMode);

const ACTIVE_MOTION_STATES = new Set([
  'DRAGGING',
  'FALLING',
  'JUMPING',
  'WALKING',
  'DANCING',
  'BACKFLIP',
  'SPIN',
  'SWIMMING',
  'AIR_SWIMMING',
  'SWINGING_WINDOW',
  'CLIMBING',
  'PARACHUTING',
  'FLYING_ROCKET',
  'PUSHING',
  'PULLING',
  'BUTT_PLANT',
  'WAVING',
  'HEADPAT',
  'RADAR',
  'EATING',
  'SCANNING',
  'ALERT',
]);

let lastFrameMs = performance.now();
let prevRafMs = lastFrameMs;
let rafIntervalMs = 16.67;
let nextRenderDueMs = lastFrameMs;
let simElapsedSec = 0;
let idleStillSec = 0;
let lastWakeCursorX = appState.globalCursorX;
let lastWakeCursorY = appState.globalCursorY;
let lastRenderedPosX = appState.posX;
let lastRenderedPosY = appState.posY;
let lastRenderedFacing = appState.facingAngle;
let lastHitboxSyncMs = 0;
let rafId: number | null = null;
let idleTimerId: number | null = null;
let wasThrottledIdle = false;
let lastDeepIdleClass = false;
let is3dPausedByTray = false;

void listen('desktop-mate://tray-toggle-3d-pause', () => {
  is3dPausedByTray = !is3dPausedByTray;
  if (!is3dPausedByTray) {
    wakeRenderLoopNow();
  }
});

function scheduleNextFrame(delayMs: number) {
  if (rafId !== null || idleTimerId !== null) return;
  if (delayMs > 0) {
    idleTimerId = window.setTimeout(() => {
      idleTimerId = null;
      rafId = requestAnimationFrame(animate);
    }, delayMs);
  } else {
    rafId = requestAnimationFrame(animate);
  }
}

function wakeRenderLoopNow() {
  idleStillSec = 0;
  wasThrottledIdle = false;
  if (idleTimerId !== null) {
    window.clearTimeout(idleTimerId);
    idleTimerId = null;
    if (rafId === null) {
      rafId = requestAnimationFrame(animate);
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) wakeRenderLoopNow();
});
window.addEventListener('pointerdown', wakeRenderLoopNow, { passive: true });
window.addEventListener('duck-wake-loop', wakeRenderLoopNow);
window.addEventListener(
  'pointermove',
  (e) => {
    if (
      appState.lookAtEnabled ||
      Math.hypot(
        e.clientX - appState.posX,
        e.clientY - (appState.posY - 85 * appState.modelScale)
      ) < 280
    ) {
      wakeRenderLoopNow();
    }
  },
  { passive: true }
);
onAnimationFired((_b, clip) => {
  if (!clip.ambientLowFps) wakeRenderLoopNow();
});

function animate() {
  rafId = null;
  const now = performance.now();
  const rawDt = now - prevRafMs;
  prevRafMs = now;
  if (!wasThrottledIdle && rawDt >= 3 && rawDt <= 22) {
    rafIntervalMs = rafIntervalMs * 0.9 + rawDt * 0.1;
  }

  const shouldHibernate =
    document.hidden || is3dPausedByTray || appState.isExternalFullscreenActive;
  if (shouldHibernate) {
    setHeartbeatHibernated(true);
    if (!lastDeepIdleClass) {
      lastDeepIdleClass = true;
      document.body.classList.add('is-idle-sleep');
    }
    lastFrameMs = now;
    nextRenderDueMs = now;
    idleStillSec = 0;
    wasThrottledIdle = true;
    scheduleNextFrame(appState.isExternalFullscreenActive ? 1000 : is3dPausedByTray ? 600 : 350);
    return;
  }
  setHeartbeatHibernated(false);

  const cursorMoved =
    Math.abs(appState.globalCursorX - lastWakeCursorX) > 2 ||
    Math.abs(appState.globalCursorY - lastWakeCursorY) > 2;
  if (cursorMoved) {
    lastWakeCursorX = appState.globalCursorX;
    lastWakeCursorY = appState.globalCursorY;
  }
  const cursorDistToDuck = Math.hypot(
    appState.globalCursorX - appState.posX,
    appState.globalCursorY - (appState.posY - 85 * appState.modelScale)
  );
  const cursorWake =
    cursorMoved && (appState.lookAtEnabled || cursorDistToDuck < 280);

  const isFastInteractiveMotion =
    appState.state === 'DRAGGING' ||
    appState.state === 'FALLING' ||
    appState.state === 'JUMPING';

  const isFullScreenMotion =
    isFastInteractiveMotion ||
    isWaterPoolActive() ||
    isRlArena3dActive() ||
    isWindowSwingActive() ||
    hasRhythmGooseVisuals() ||
    hasFetchBallVisuals() ||
    isClackStandoffActive() ||
    isP2pSessionActive() ||
    isDesktopIconTaskActive() ||
    appState.activeWindowTask !== null ||
    appState.state === 'FLYING_ROCKET' ||
    appState.state === 'PARACHUTING' ||
    appState.state === 'CLIMBING' ||
    appState.state === 'SWIMMING' ||
    appState.state === 'AIR_SWIMMING' ||
    appState.state === 'SWINGING_WINDOW';

  const needsFullScreen = isFullScreenMotion || hasWideParticlesOrEffects();

  const isSettling =
    Math.abs(appState.posX - lastRenderedPosX) > 0.25 ||
    Math.abs(appState.posY - lastRenderedPosY) > 0.25 ||
    Math.abs(appState.facingAngle - lastRenderedFacing) > 0.008 ||
    Math.abs(appState.squashX - 1.0) > 0.004 ||
    Math.abs(appState.squashY - 1.0) > 0.004 ||
    Math.abs(appState.squashVelX) > 0.02 ||
    Math.abs(appState.squashVelY) > 0.02 ||
    isCompanionOrbSettling() ||
    isWebEggSettling();

  const isActiveMotion =
    ACTIVE_MOTION_STATES.has(appState.state) ||
    isFullScreenMotion ||
    appState.rlManualOverrideTimer > 0 ||
    appState.orionManualOverrideTimer > 0 ||
    (isRealMicroDuckMounted() && (appState.activeRlPolicy !== 'stand' || isRealMicroDuckGazeTurning())) ||
    (isRealOrionMounted() && appState.activeOrionSkill !== 'stand') ||
    appState.rhythmIntensity > 0.12 ||
    hasActiveActionProps3D() ||
    hasClackVisuals() ||
    cursorWake ||
    isSettling ||
    appState.isFileDragHovering ||
    appState.expressionTimer > 0 ||
    appState.speechLipSyncTimer > 0 ||
    appState.isRealAudioLipSync ||
    appState.isSystemMusicPlaying ||
    isAnimationOverlayActive() ||
    isTypewriterActive();

  if (isActiveMotion) {
    idleStillSec = 0;
  } else {
    idleStillSec = Math.min(30, idleStillSec + Math.min(0.05, Math.max(0.001, rawDt / 1000)));
  }

  const deepIdle = !isActiveMotion && idleStillSec >= 5.0;
  if (deepIdle !== lastDeepIdleClass) {
    lastDeepIdleClass = deepIdle;
    document.body.classList.toggle('is-idle-sleep', deepIdle);
  }
  const shouldThrottleIdle = !isActiveMotion && (appState.ecoMode || idleStillSec >= 2.0);
  const deepIdleMs = appState.ecoMode ? 125 : 100;
  const lightIdleMs = appState.ecoMode ? 66 : 50;
  const activeCapMs = isFastInteractiveMotion
    ? 0
    : needsFullScreen
      ? (appState.ecoMode ? 33 : 27)
      : (appState.ecoMode ? 33 : 0);
  if (deepIdle) {
    if (now - lastFrameMs < deepIdleMs) {
      wasThrottledIdle = true;
      scheduleNextFrame(deepIdleMs);
      return;
    }
  } else if (shouldThrottleIdle) {
    if (now - lastFrameMs < lightIdleMs) {
      wasThrottledIdle = true;
      scheduleNextFrame(lightIdleMs);
      return;
    }
  } else if (activeCapMs > 0) {
    if (now - lastFrameMs < activeCapMs) {
      wasThrottledIdle = false;
      scheduleNextFrame(Math.max(4, activeCapMs - (now - lastFrameMs)));
      return;
    }
  } else if (rafIntervalMs < 12.8) {
    if (now < nextRenderDueMs - 1.5) {
      wasThrottledIdle = false;
      scheduleNextFrame(0);
      return;
    }
    nextRenderDueMs = Math.max(now, nextRenderDueMs + 1000 / 60);
  }

  const delta = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
  lastFrameMs = now;
  simElapsedSec += delta;
  const elapsed = simElapsedSec;

  beginAnimationOverlayFrame();
  stepPhysicsAndRoam(delta);
  updateP2pArena(delta, elapsed);
  trackCharacterStateTransition();

  const mapPose = getMapDuckPose3D();
  if (mapPose.active) {
    appState.avatarGroup.visible = mapPose.visibleInViewport;
    let dYaw = mapPose.yawRad - appState.facingAngle;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    appState.facingAngle += dYaw * Math.min(1, delta * 12);
    while (appState.facingAngle > Math.PI) appState.facingAngle -= Math.PI * 2;
    while (appState.facingAngle < -Math.PI) appState.facingAngle += Math.PI * 2;
    appState.avatarGroup.rotation.x = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.x,
      mapPose.pitchRad,
      Math.min(1, delta * 10)
    );
  } else if (isRlArena3dActive()) {
    appState.avatarGroup.visible = true;
    appState.facingAngle = 0;
    appState.avatarGroup.rotation.x = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.x,
      getRlArenaPose3d().tiltX,
      Math.min(1, delta * 12)
    );
  } else if (isClackStandoffActive()) {
    // Standoff controller owns facingAngle and avatarGroup transform for zero-jitter sync
    appState.avatarGroup.visible = true;
    appState.avatarGroup.rotation.x = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.x,
      0,
      Math.min(1, delta * 12)
    );
  } else {
    appState.avatarGroup.visible = true;
    appState.avatarGroup.rotation.x = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.x,
      0,
      Math.min(1, delta * 10)
    );
    let targetFacing = 0;
    const isRealRl =
      appState.builtinModelType === 'microduck' &&
      !appState.currentVrm &&
      !appState.currentGlbScene &&
      isRealMicroDuckMounted();
    const isRealJumper =
      appState.builtinModelType === 'jumper' &&
      !appState.currentVrm &&
      !appState.currentGlbScene &&
      isRealJumperMounted();
    if (appState.state === 'PUSHING' || appState.state === 'PULLING') {
      targetFacing = appState.walkDir * 1.15;
    } else if (
      appState.state === 'WALKING' ||
      appState.state === 'JUMPING' ||
      appState.state === 'AIR_SWIMMING' ||
      (appState.state === 'PARACHUTING' && appState.hasBackJetpack()) ||
      (isRealRl &&
        (appState.activeRlPolicy === 'running' ||
          appState.activeRlPolicy === 'backwards_scoot' ||
          appState.activeRlPolicy === 'moonwalk' ||
          appState.activeRlPolicy === 'deep_crouch' ||
          appState.activeRlPolicy === 'backflip_circle' ||
          appState.activeRlPolicy === 'long_jump'))
    ) {
      targetFacing = appState.walkDir * (isRealRl || isRealJumper ? Math.PI * 0.44 : 0.78);
    } else if (
      isRealRl &&
      (appState.activeRlPolicy === 'ball_kick' ||
        appState.activeRlPolicy === 'ball_kick_left' ||
        appState.activeRlPolicy === 'roulade' ||
        appState.activeRlPolicy === 'headstand' ||
        appState.activeRlPolicy === 'high_jump' ||
        appState.activeRlPolicy === 'beak_throw' ||
        appState.activeRlPolicy === 'strut' ||
        appState.activeRlPolicy === 'pecking_around')
    ) {
      targetFacing = appState.walkDir * 0.42;
    } else if (appState.lookAtEnabled && appState.state !== 'DRAGGING') {
      const dxCursor = appState.globalCursorX - appState.posX;
      const dyCursor = appState.globalCursorY - (appState.posY - 120 * appState.modelScale);
      const distCursor = Math.hypot(dxCursor, dyCursor);
      const s = appState.modelScale || 1;
      if (isRealRl && (appState.activeRlPolicy === 'stand' || appState.activeRlPolicy === 'spin')) {
        // Real MuJoCo velstand.onnx / roller.onnx physically steps & twists rootYaw + bodyYaw + neck + head (zero fake turntable slide!)
        targetFacing = 0;
      } else {
        // Non-ONNX characters: distance-tiered turn (Near: head only -> Mid: gentle body turn -> Far: full body turn)
        const nearEnd = 190 * s;
        const farEnd = 520 * s;
        const turnFactor = THREE.MathUtils.clamp((distCursor - nearEnd) / Math.max(1, farEnd - nearEnd), 0, 1);
        targetFacing = THREE.MathUtils.clamp((dxCursor / 760) * (0.18 + 0.82 * turnFactor), -0.48, 0.48);
      }
    }

    const facingRate =
      isRealRl && appState.activeRlPolicy === 'stand' ? 5.5 : 8.5;
    appState.facingAngle = THREE.MathUtils.lerp(
      appState.facingAngle,
      targetFacing,
      Math.min(1, delta * facingRate)
    );
  }

  const activeTempC =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomTempC : appState.weatherTempC;
  const coldShiverX =
    !isRlArena3dActive() && activeTempC < 10 && appState.state === 'IDLE'
      ? Math.sin(performance.now() * 0.048) * 1.15
      : 0;
  appState.avatarGroup.position.set(appState.posX + coldShiverX, -appState.posY, appState.posZ || 0);
  appState.avatarGroup.rotation.y = appState.facingAngle;

  // Lò xo đàn hồi (Spring Squash & Stretch) cho các cú bật nhảy, chọc vui & tiếp đất
  const springDt = Math.min(0.025, delta);
  const kSpring = 210;
  const cDamp = 17.5;
  appState.squashVelX += ((1.0 - appState.squashX) * kSpring - appState.squashVelX * cDamp) * springDt;
  appState.squashVelY += ((1.0 - appState.squashY) * kSpring - appState.squashVelY * cDamp) * springDt;
  appState.squashX = THREE.MathUtils.clamp(appState.squashX + appState.squashVelX * springDt, 0.68, 1.38);
  appState.squashY = THREE.MathUtils.clamp(appState.squashY + appState.squashVelY * springDt, 0.68, 1.38);
  if (Math.abs(appState.squashX - 1.0) < 0.0015 && Math.abs(appState.squashVelX) < 0.015) {
    appState.squashX = 1.0;
    appState.squashVelX = 0;
  }
  if (Math.abs(appState.squashY - 1.0) < 0.0015 && Math.abs(appState.squashVelY) < 0.015) {
    appState.squashY = 1.0;
    appState.squashVelY = 0;
  }
  const depthScale = appState.swimDepthScale || 1.0;
  appState.avatarGroup.scale.set(
    appState.squashX * depthScale,
    appState.squashY * depthScale,
    appState.squashX * depthScale
  );
  updateGroundAura(elapsed, delta);

  if (mapPose.active) {
    appState.avatarGroup.rotation.z = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.z,
      mapPose.rollRad,
      Math.min(1, delta * 10)
    );
  } else if (appState.state === 'DRAGGING') {
    appState.avatarGroup.rotation.z = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.z,
      appState.dragSway + Math.sin(elapsed * 12) * 0.08,
      Math.min(1, delta * 14)
    );
    appState.dragSway *= Math.pow(0.92, delta * 60);
  } else if (
    appState.state === 'SWINGING_WINDOW' ||
    appState.state === 'BUTT_PLANT' ||
    Math.abs(appState.swingTiltAngle) > 0.002
  ) {
    appState.avatarGroup.rotation.z = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.z,
      appState.swingTiltAngle,
      Math.min(1, delta * 15)
    );
  } else {
    appState.avatarGroup.rotation.z = THREE.MathUtils.lerp(
      appState.avatarGroup.rotation.z,
      0,
      Math.min(1, delta * 10)
    );
  }

  sampleActiveVoiceLipSync(delta);

  if (appState.currentVrm) {
    animateVrmCharacter(appState.currentVrm, elapsed, delta);
  } else if (appState.currentGlbScene) {
    animateGlbCharacter(appState.currentGlbScene, elapsed, delta);
  } else {
    animateBuiltinCharacter(elapsed, delta);
  }

  updateAccessoryAnimation(elapsed, delta);
  updateRhythmAndGoose(delta, elapsed);
  updateFetchBall3D(delta, elapsed);
  updateClackCompanion3d(delta, elapsed);
  updateParticles(delta);
  updateActionProps3D(delta, elapsed);
  updateWaterPool(delta, elapsed);
  updateTypewriter(delta);
  updateUiPosition(true, delta);
  applyAnimationOverlayFrame(delta);

  if (appState.state !== 'DRAGGING') {
    const hitboxIntervalMs = isFastInteractiveMotion ? 120 : shouldThrottleIdle ? 180 : 85;
    const movedSinceSync =
      !isFastInteractiveMotion &&
      (Math.abs(appState.posX - lastRenderedPosX) > 6.0 ||
        Math.abs(appState.posY - lastRenderedPosY) > 6.0);
    const needHitboxSync = movedSinceSync || now - lastHitboxSyncMs >= hitboxIntervalMs;
    if (needHitboxSync) {
      syncHitboxToRust();
      lastHitboxSyncMs = now;
    }
  }
  lastRenderedPosX = appState.posX;
  lastRenderedPosY = appState.posY;
  lastRenderedFacing = appState.facingAngle;
  const eggBounds = getWebEggScreenBounds();
  const deskBounds = getClackDeskScreenBounds();
  let extraRenderBounds = eggBounds;
  if (eggBounds && deskBounds) {
    extraRenderBounds = {
      minX: Math.min(eggBounds.minX, deskBounds.minX),
      minY: Math.min(eggBounds.minY, deskBounds.minY),
      maxX: Math.max(eggBounds.maxX, deskBounds.maxX),
      maxY: Math.max(eggBounds.maxY, deskBounds.maxY),
    };
  } else if (deskBounds) {
    extraRenderBounds = deskBounds;
  }
  renderSceneOptimized(needsFullScreen, delta, extraRenderBounds);
  wasThrottledIdle = shouldThrottleIdle;
  scheduleNextFrame(deepIdle ? deepIdleMs : shouldThrottleIdle ? lightIdleMs : activeCapMs);
}

scheduleNextFrame(0);
