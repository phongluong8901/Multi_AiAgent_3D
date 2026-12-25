/**
 * clackCompanion3d.ts - Privacy-Safe 3D Mechanical Keyboard & Character Swap Standoff
 *
 * Strictly ZERO keylogging (never reads, stores, or inspects which key/character was pressed):
 * 1. Keypress-Activated 3D Mechanical Keyboard (positioned cleanly BESIDE the duck so
 *    neither the character, web eggs, nor snow spirit obscure it):
 *    - 'auto' (default): Appears smoothly beside the duck ONLY when you press keys (via the
 *      anonymous total-press counter in hitbox.rs + anonymous in-window keydown pulse) and
 *      tucks away smoothly ~2.6s after you stop typing.
 *    - 'keyboard': Always visible beside the duck, reacting live whenever you press keys.
 *    - 'off': Disabled.
 * 2. Character / Skin Swap Headbutt Standoff (zero-allocation pooled clone + zero-jitter sync):
 *    - New character marches in -> 3.0s forehead-to-forehead headbutt standoff with bonk SFX
 *      & comic sparks -> decisive knockback chases the old character off-screen!
 */
import * as THREE from 'three';
import { scene } from './scene';
import { appState, getDesktopFloorY } from './state';
import { disposeObject3D } from './threeDispose';
import { spawnParticles, spawnShockwave } from './particles';
import {
  playDuckQuackSound,
  playHeadbuttBonkSound,
  playMechanicalKeyThockSound,
  playWhooshSound,
} from './soundFx';
import { createCloneMicroDuckMesh } from '../characters/microduck/microduckModel';
import { isWaterPoolActive } from './waterPool';
import { isRlArena3dActive } from './rlArenaBridge';
import { isFetchBallActive } from './fetchBall3d';
import { isP2pSessionActive } from './p2pArenaBridge';
import { isWindowSwingActive } from '../physics/windowSwing';
import { isDesktopIconTaskActive } from '../physics/desktopIconInteract';
import {
  getActiveRlPolicy,
  isMicroDuckFallenOrRecovering,
  isMicroDuckRlReady,
  setRlCommand,
  setRlPolicy,
} from '../physics/microduckRlEngine';
import { isRealMicroDuckMounted } from '../characters/microduck/microduckRealModel';

export type ClackDeskPreference = 'auto' | 'keyboard' | 'off';
export type ClackDeskActiveMode = 'none' | 'keyboard';

const STORAGE_DESK_PREF = 'mate_clack_desk_pref';
const STORAGE_THOCK_SFX = 'mate_clack_thock_sfx';
const STORAGE_SWAP_STANDOFF = 'mate_clack_swap_standoff';
const TYPING_VISIBLE_HOLD_SEC = 2.6;

let deskPreference: ClackDeskPreference = loadInitialDeskPref();
let thockSoundEnabled: boolean = localStorage.getItem(STORAGE_THOCK_SFX) !== 'false';
let swapStandoffEnabled: boolean = localStorage.getItem(STORAGE_SWAP_STANDOFF) !== 'false';

let activeDeskMode: ClackDeskActiveMode = 'none';
let deskVisibleAlpha = 0;
let currentDeskSide: 1 | -1 = 1;
let smoothedDeskOffsetX = 116;
let smoothedDeskYaw = -0.36;
let speakCb: ((msg: string) => void) | null = null;

// Privacy-safe anonymous keypress pulse tracking (NEVER stores keycodes or characters!)
let lastSeenGlobalKeyTotal = -1;
let localKeyPulseQueue = 0;
let lastLocalKeyPulseMs = 0;
let typingActiveHoldTimer = 0;
let typingHeadSide = 1;
let keyListenerBound = false;

interface KeycapEntry {
  group: THREE.Group;
  capMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshBasicMaterial;
  baseY: number;
  pressAmt: number;
  isSpace: boolean;
  localX: number;
}

interface MechanicalKeyboardRig {
  root: THREE.Group;
  tiltPivot: THREE.Group;
  knobMesh: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
  keycaps: KeycapEntry[];
  recoilY: number;
  recoilVel: number;
  knobSpinVel: number;
}

let keyboardRig: MechanicalKeyboardRig | null = null;

// Pooled outgoing duck for zero-allocation, zero-stutter skin swap standoff
interface PooledStandoffClone {
  group: THREE.Group;
  mesh: THREE.Group;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  shadow: THREE.Mesh;
  bodyMats: THREE.MeshStandardMaterial[];
  accentMats: THREE.MeshStandardMaterial[];
}

let pooledClone: PooledStandoffClone | null = null;

type StandoffPhase = 'WALK_IN' | 'STANDOFF' | 'CHASE_OUT';

interface StandoffSession {
  phase: StandoffPhase;
  phaseTimer: number;
  homeX: number;
  floorY: number;
  enterDir: 1 | -1;
  newX: number;
  oldX: number;
  oldVelX: number;
  oldStride: number;
  clashTimer: number;
  clashCount: number;
  knockoutTriggered: boolean;
  clone: PooledStandoffClone;
  label: string;
}

let standoff: StandoffSession | null = null;

function loadInitialDeskPref(): ClackDeskPreference {
  const raw = localStorage.getItem(STORAGE_DESK_PREF);
  if (raw === 'auto' || raw === 'keyboard' || raw === 'off') {
    return raw;
  }
  return 'auto';
}

function bindAnonymousKeyPulseListener() {
  if (keyListenerBound || typeof window === 'undefined') return;
  keyListenerBound = true;
  // Strictly anonymous presence pulse: never reads e.key, e.code, or any typed text.
  window.addEventListener(
    'keydown',
    (ev: KeyboardEvent) => {
      if (ev.repeat) return;
      localKeyPulseQueue = Math.min(6, localKeyPulseQueue + 1);
      lastLocalKeyPulseMs = performance.now();
    },
    { passive: true }
  );
}

bindAnonymousKeyPulseListener();

export function registerClackSpeakCallback(cb: (msg: string) => void) {
  speakCb = cb;
}

function speak(msg: string) {
  if (speakCb) speakCb(msg);
}

export function getClackDeskPreference(): ClackDeskPreference {
  return deskPreference;
}

export function setClackDeskPreference(pref: ClackDeskPreference, announce = false) {
  deskPreference = pref;
  localStorage.setItem(STORAGE_DESK_PREF, pref);

  if (pref === 'off') {
    typingActiveHoldTimer = 0;
    setActiveDeskModeInternal('none');
  } else if (pref === 'keyboard') {
    setActiveDeskModeInternal('keyboard');
  } else {
    // 'auto': stay hidden until actual keypress activity occurs
    if (typingActiveHoldTimer <= 0) {
      setActiveDeskModeInternal('none');
    }
  }

  window.dispatchEvent(
    new CustomEvent('duck-clack-state-changed', {
      detail: { pref, activeMode: activeDeskMode, thockSoundEnabled, swapStandoffEnabled },
    })
  );

  if (announce) {
    const labels: Record<ClackDeskPreference, string> = {
      auto: '[CLACK-DESK] Đã bật Phím Cơ 3D Tự Động: chỉ hiện bên cạnh vịt khi bạn gõ phím (không lưu nội dung phím).',
      keyboard: '[CLACK-DESK] Đã ghim Phím Cơ 3D bên cạnh vịt! Cứ ấn phím là bàn phím nảy 3D theo nhịp.',
      off: '[CLACK-DESK] Đã tắt bàn phím cơ 3D.',
    };
    speak(labels[pref]);
  }
}

export function getActiveClackDeskMode(): ClackDeskActiveMode {
  return activeDeskMode;
}

export function getClackThockSoundEnabled(): boolean {
  return thockSoundEnabled;
}

export function setClackThockSoundEnabled(enabled: boolean) {
  thockSoundEnabled = enabled;
  localStorage.setItem(STORAGE_THOCK_SFX, enabled ? 'true' : 'false');
  window.dispatchEvent(
    new CustomEvent('duck-clack-state-changed', {
      detail: { pref: deskPreference, activeMode: activeDeskMode, thockSoundEnabled, swapStandoffEnabled },
    })
  );
}

export function getClackSwapStandoffEnabled(): boolean {
  return swapStandoffEnabled;
}

export function setClackSwapStandoffEnabled(enabled: boolean) {
  swapStandoffEnabled = enabled;
  localStorage.setItem(STORAGE_SWAP_STANDOFF, enabled ? 'true' : 'false');
  window.dispatchEvent(
    new CustomEvent('duck-clack-state-changed', {
      detail: { pref: deskPreference, activeMode: activeDeskMode, thockSoundEnabled, swapStandoffEnabled },
    })
  );
}

export function isClackStandoffActive(): boolean {
  return standoff !== null;
}

export function hasClackVisuals(): boolean {
  return standoff !== null || (keyboardRig !== null && deskVisibleAlpha > 0.02);
}

export function getClackDeskScreenBounds(): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} | null {
  if (!keyboardRig || !keyboardRig.root.visible || deskVisibleAlpha <= 0.02) {
    return null;
  }
  const s = (appState.modelScale || 1.0) * (appState.swimDepthScale || 1.0);
  const cx = keyboardRig.root.position.x;
  const cy = -keyboardRig.root.position.y;
  const padX = 96 * s;
  const padTop = 76 * s;
  const padBot = 56 * s;
  return {
    minX: cx - padX,
    minY: cy - padTop,
    maxX: cx + padX,
    maxY: cy + padBot,
  };
}

// ============================================================================
// PART 1: HIGH-CRAFT VOLUMETRIC 3D MECHANICAL KEYBOARD (SIDE-MOUNTED)
// ============================================================================

function createSculptedKeycapGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  // Tapered 4-sided frustum rotated 45 deg around Y -> unmistakable sculpted PBT 3D keycap!
  const geo = new THREE.CylinderGeometry(0.54, 0.7071, 1.0, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.scale(w, h, d);
  geo.computeVertexNormals();
  return geo;
}

function buildMechanicalKeyboardRig(): MechanicalKeyboardRig {
  const root = new THREE.Group();
  root.name = 'clack_3d_mechanical_keyboard';

  // Soft 3D drop shadow ellipse directly under the floating mechanical keyboard
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(56, 28),
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.scale.set(1.12, 0.56, 1);
  shadowMesh.position.set(0, -18, -4);
  root.add(shadowMesh);

  // Volumetric 3/4 isometric pivot so thickness, side bevels, keycap height & cable pop in 3D
  const tiltPivot = new THREE.Group();
  tiltPivot.rotation.set(0.58, -0.36, 0.04);
  root.add(tiltPivot);

  // 1. Thick CNC Anodized Aluminum Wedge Case (Bottom + Diffuser + Chamfered Top Frame)
  const bottomCaseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.68,
  });
  const topFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.56,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.85,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.6,
    metalness: 0.35,
  });

  // Sloped underside wedge body (gives unmistakable mechanical keyboard side profile)
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(92, 8.5, 36), bottomCaseMat);
  lowerHull.position.set(0, -3.4, 0);
  tiltPivot.add(lowerHull);

  // Rear elevated wedge riser + gold brass accent weight bar visible along back edge
  const rearRiser = new THREE.Mesh(new THREE.BoxGeometry(91, 5.2, 16), bottomCaseMat);
  rearRiser.position.set(0, -1.0, -9.5);
  tiltPivot.add(rearRiser);

  const brassWeight = new THREE.Mesh(new THREE.BoxGeometry(46, 3.0, 2.2), brassMat);
  brassWeight.position.set(0, -1.8, -18.2);
  tiltPivot.add(brassWeight);

  // 360-degree frosted acrylic RGB underglow diffuser sandwiched between case halves
  const underglowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.84,
  });
  const underglowStrip = new THREE.Mesh(new THREE.BoxGeometry(93.8, 2.2, 37.6), underglowMat);
  underglowStrip.position.set(0, 0.6, 0);
  tiltPivot.add(underglowStrip);

  // Recessed dark switch plate
  const switchPlate = new THREE.Mesh(new THREE.BoxGeometry(86.4, 2.4, 30.8), plateMat);
  switchPlate.position.set(0, 2.6, 0.2);
  tiltPivot.add(switchPlate);

  // 4 raised CNC bezel walls around the recessed key well (creates real 3D cavity!)
  const bezelH = 6.2;
  const northBezel = new THREE.Mesh(new THREE.BoxGeometry(94, bezelH, 3.8), topFrameMat);
  northBezel.position.set(0, 4.0, -16.8);
  const southBezel = new THREE.Mesh(new THREE.BoxGeometry(94, bezelH - 1.2, 3.6), topFrameMat);
  southBezel.position.set(0, 3.4, 16.9);
  const westBezel = new THREE.Mesh(new THREE.BoxGeometry(3.8, bezelH, 37.2), topFrameMat);
  westBezel.position.set(-45.1, 3.8, 0);
  const eastBezel = new THREE.Mesh(new THREE.BoxGeometry(3.8, bezelH, 37.2), topFrameMat);
  eastBezel.position.set(45.1, 3.8, 0);
  tiltPivot.add(northBezel, southBezel, westBezel, eastBezel);

  // Tactile knurled metallic rotary volume knob on top-right corner
  const knobMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.4, 5.2, 16),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.28,
      metalness: 0.72,
    })
  );
  knobMesh.position.set(39.4, 7.6, -11.4);
  const knobIndicator = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.7, 2.4),
    new THREE.MeshBasicMaterial({ color: 0xfff7ed })
  );
  knobIndicator.position.set(0, 2.55, -0.9);
  knobMesh.add(knobIndicator);
  tiltPivot.add(knobMesh);

  // 2. Sculpted 3D PBT Keycaps with Individual Glowing Switch Stems
  const keycaps: KeycapEntry[] = [];
  const stdKeyGeo = createSculptedKeycapGeometry(5.8, 5.2, 5.6);
  const wideKeyGeo = createSculptedKeycapGeometry(9.2, 5.2, 5.6);
  const spaceKeyGeo = createSculptedKeycapGeometry(33.5, 5.2, 5.7);
  const stemGeo = new THREE.BoxGeometry(2.8, 2.4, 2.8);
  const legendGeo = new THREE.BoxGeometry(2.0, 0.35, 0.75);
  const legendMatDark = new THREE.MeshBasicMaterial({ color: 0x475569 });
  const legendMatLight = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  const addKeycap = (
    x: number,
    z: number,
    geo: THREE.BufferGeometry,
    colorHex: number,
    ledHex: number,
    isDarkCap: boolean,
    isSpace = false
  ) => {
    const group = new THREE.Group();
    const baseY = 6.2;
    group.position.set(x, baseY, z);

    const ledMat = new THREE.MeshBasicMaterial({
      color: ledHex,
      transparent: true,
      opacity: 0.32,
    });
    const stem = new THREE.Mesh(stemGeo, ledMat);
    stem.position.y = -2.2;
    group.add(stem);

    const capMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: ledHex,
      emissiveIntensity: 0.05,
      roughness: 0.42,
      metalness: 0.06,
    });
    const cap = new THREE.Mesh(geo, capMat);
    group.add(cap);

    if (!isSpace) {
      const legend = new THREE.Mesh(legendGeo, isDarkCap ? legendMatLight : legendMatDark);
      legend.position.set(-0.55, 2.68, -0.45);
      group.add(legend);
    }

    tiltPivot.add(group);
    keycaps.push({
      group,
      capMat,
      ledMat,
      baseY,
      pressAmt: 0,
      isSpace,
      localX: x,
    });
  };

  // Row 1 (Number / Esc row — leaves space on top-right for rotary knob)
  const r1Cols = 11;
  for (let c = 0; c < r1Cols; c++) {
    const x = -38.5 + c * 6.8;
    const isEsc = c === 0;
    addKeycap(
      x,
      -10.8,
      stdKeyGeo,
      isEsc ? 0xf97316 : 0xf8fafc,
      isEsc ? 0xfb923c : 0x38bdf8,
      isEsc
    );
  }

  // Row 2 (QWERTY row + Backspace/Mod)
  const r2Cols = 12;
  for (let c = 0; c < r2Cols; c++) {
    const x = -38.5 + c * 6.8;
    const isMod = c === 0 || c === r2Cols - 1;
    addKeycap(
      x,
      -4.1,
      stdKeyGeo,
      isMod ? 0x475569 : 0xf1f5f9,
      isMod ? 0x818cf8 : 0x38bdf8,
      isMod
    );
  }

  // Row 3 (ASDF row + Orange Enter)
  for (let c = 0; c < 10; c++) {
    const x = -37.2 + c * 6.8;
    const isMod = c === 0;
    addKeycap(
      x,
      2.6,
      stdKeyGeo,
      isMod ? 0x475569 : 0xf8fafc,
      isMod ? 0x818cf8 : 0x38bdf8,
      isMod
    );
  }
  addKeycap(33.8, 2.6, wideKeyGeo, 0xf97316, 0xfb923c, true);

  // Row 4 (Bottom modifiers + Wide Spacebar + Cyan Arrow Keys)
  addKeycap(-37.0, 9.6, wideKeyGeo, 0x334155, 0x818cf8, true);
  addKeycap(-26.8, 9.6, stdKeyGeo, 0x334155, 0x818cf8, true);
  addKeycap(-4.2, 9.6, spaceKeyGeo, 0xe2e8f0, 0x38bdf8, false, true);
  addKeycap(18.6, 9.6, stdKeyGeo, 0x334155, 0x818cf8, true);
  addKeycap(26.4, 9.6, stdKeyGeo, 0x0284c7, 0x38bdf8, true);
  addKeycap(33.4, 9.6, stdKeyGeo, 0x0284c7, 0x38bdf8, true);
  addKeycap(40.2, 9.6, stdKeyGeo, 0x0284c7, 0x38bdf8, true);

  // 3. Angled Warm Walnut / Charcoal Ergonomic Wrist Rest in Front
  const wristMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.52,
    metalness: 0.1,
  });
  const wristRest = new THREE.Mesh(new THREE.BoxGeometry(92, 4.6, 13.5), wristMat);
  wristRest.position.set(0, -1.6, 27.2);
  wristRest.rotation.x = 0.12;
  tiltPivot.add(wristRest);

  const wristHighlight = new THREE.Mesh(
    new THREE.BoxGeometry(88, 1.2, 11.2),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.45, metalness: 0.08 })
  );
  wristHighlight.position.set(0, 0.8, 26.8);
  wristHighlight.rotation.x = 0.12;
  tiltPivot.add(wristHighlight);

  // 4. Coiled Custom Braided USB-C Cable + Metallic GX16 Aviator Connector
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.55,
    metalness: 0.12,
  });
  const usbPlug = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 3.2, 6.0),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.6 })
  );
  usbPlug.position.set(-28, 1.2, -20.5);
  tiltPivot.add(usbPlug);

  const coilGroup = new THREE.Group();
  coilGroup.position.set(-10, 1.4, -24.5);
  const coilGeo = new THREE.TorusGeometry(2.6, 0.85, 8, 14);
  for (let i = 0; i < 11; i++) {
    const ring = new THREE.Mesh(coilGeo, cableMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = -14 + i * 2.15;
    coilGroup.add(ring);
  }
  const aviatorPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.1, 9.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 })
  );
  aviatorPlug.rotation.z = Math.PI / 2;
  aviatorPlug.position.set(14.5, 0, 0);
  coilGroup.add(aviatorPlug);

  const tailCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 16, 8),
    cableMat
  );
  tailCord.rotation.z = Math.PI / 2;
  tailCord.position.set(27, 0, 0);
  coilGroup.add(tailCord);
  tiltPivot.add(coilGroup);

  root.scale.setScalar(0.01);
  root.visible = false;
  scene.add(root);

  return {
    root,
    tiltPivot,
    knobMesh,
    underglowMat,
    keycaps,
    recoilY: 0,
    recoilVel: 0,
    knobSpinVel: 0,
  };
}

function ensureKeyboardRig(): MechanicalKeyboardRig {
  if (!keyboardRig) {
    keyboardRig = buildMechanicalKeyboardRig();
  }
  return keyboardRig;
}

function setActiveDeskModeInternal(nextMode: ClackDeskActiveMode) {
  if (nextMode === activeDeskMode) return;
  activeDeskMode = nextMode;

  if (nextMode === 'keyboard') {
    ensureKeyboardRig();
  }

  window.dispatchEvent(
    new CustomEvent('duck-clack-state-changed', {
      detail: { pref: deskPreference, activeMode: activeDeskMode, thockSoundEnabled, swapStandoffEnabled },
    })
  );
}

function triggerVisualKeyPresses(rig: MechanicalKeyboardRig, count: number) {
  const hits = Math.max(1, Math.min(4, count));
  const s = (appState.modelScale || 1.0) * (appState.swimDepthScale || 1.0);
  for (let h = 0; h < hits; h++) {
    const hitSpace = Math.random() < 0.15;
    let target: KeycapEntry | undefined;
    if (hitSpace) {
      target = rig.keycaps.find((k) => k.isSpace);
    } else {
      const nonSpace = rig.keycaps.filter((k) => !k.isSpace);
      target = nonSpace[Math.floor(Math.random() * nonSpace.length)];
    }
    if (!target) continue;

    target.pressAmt = 1.0;
    typingHeadSide = target.localX < 0 ? -1 : 1;

    if (h === 0) {
      rig.recoilVel -= 26;
      rig.knobSpinVel = Math.min(8, rig.knobSpinVel + 2.8);
      if (thockSoundEnabled && !appState.quietCompanionMode) {
        playMechanicalKeyThockSound(rig.root.position.x, target.isSpace);
      }
      if (deskVisibleAlpha > 0.55) {
        spawnParticles(
          rig.root.position.x + target.localX * 0.72 * s,
          -rig.root.position.y - 12 * s,
          2,
          target.isSpace ? 0xf97316 : 0x38bdf8
        );
      }
    }
  }
}

function canShowDeskPropNow(): boolean {
  if (standoff !== null) return false;
  if (
    appState.state !== 'IDLE' &&
    appState.state !== 'SITTING_WINDOW' &&
    appState.state !== 'DANCING'
  ) {
    return false;
  }
  if (
    isWaterPoolActive() ||
    isRlArena3dActive() ||
    isFetchBallActive() ||
    isP2pSessionActive() ||
    isWindowSwingActive() ||
    isDesktopIconTaskActive() ||
    appState.isMapInfiltrationActive ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut ||
    appState.activeWindowTask !== null ||
    appState.foodTarget !== null
  ) {
    return false;
  }
  return true;
}

function resolveClearDeskSide(s: number): 1 | -1 {
  const w = appState.W || window.innerWidth || 1920;
  const needed = 185 * s;
  const spaceRight = w - appState.posX;
  const spaceLeft = appState.posX;

  // Web eggs & Snow Spirit trail BEHIND walkDir (trailDir = -walkDir), so place keyboard on the
  // OPPOSITE side (front/open side) whenever screen space permits!
  const preferred: 1 | -1 = appState.walkDir >= 0 ? 1 : -1;
  if (preferred === 1 && spaceRight >= needed) return 1;
  if (preferred === -1 && spaceLeft >= needed) return -1;
  return spaceRight >= spaceLeft ? 1 : -1;
}

// ============================================================================
// PART 2: ZERO-STUTTER POOLED CHARACTER / SKIN SWAP 3-SECOND HEADBUTT STANDOFF
// ============================================================================

function getOrCreatePooledStandoffClone(): PooledStandoffClone {
  if (pooledClone) return pooledClone;

  const sentinelBody = '#e1e2e3';
  const sentinelAccent = '#f47216';
  const bodyRef = new THREE.Color(sentinelBody);
  const accentRef = new THREE.Color(sentinelAccent);

  const mesh = createCloneMicroDuckMesh(sentinelBody, sentinelAccent);
  const bodyMats: THREE.MeshStandardMaterial[] = [];
  const accentMats: THREE.MeshStandardMaterial[] = [];
  const seen = new Set<THREE.Material>();

  mesh.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      const dBody =
        Math.abs(m.color.r - bodyRef.r) +
        Math.abs(m.color.g - bodyRef.g) +
        Math.abs(m.color.b - bodyRef.b);
      const dAccent =
        Math.abs(m.color.r - accentRef.r) +
        Math.abs(m.color.g - accentRef.g) +
        Math.abs(m.color.b - accentRef.b);
      if (dBody < 0.08) {
        bodyMats.push(m);
      } else if (dAccent < 0.08) {
        accentMats.push(m);
      }
    }
  });

  const group = new THREE.Group();
  group.name = 'clack_outgoing_standoff_duck_pooled';
  group.add(mesh);
  group.visible = false;
  scene.add(group);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(26, 20),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.visible = false;
  scene.add(shadow);

  pooledClone = {
    group,
    mesh,
    legL: (mesh.getObjectByName('legL') as THREE.Group) || null,
    legR: (mesh.getObjectByName('legR') as THREE.Group) || null,
    shadow,
    bodyMats,
    accentMats,
  };
  return pooledClone;
}

function retintPooledClone(clone: PooledStandoffClone, bodyHex: string, accentHex: string) {
  for (let i = 0; i < clone.bodyMats.length; i++) {
    clone.bodyMats[i].color.set(bodyHex);
  }
  for (let i = 0; i < clone.accentMats.length; i++) {
    clone.accentMats[i].color.set(accentHex);
  }
}

export function cancelClackStandoff() {
  if (!standoff) return;
  standoff.clone.group.visible = false;
  standoff.clone.shadow.visible = false;
  if (standoff.clone.legL) standoff.clone.legL.rotation.x = 0;
  if (standoff.clone.legR) standoff.clone.legR.rotation.x = 0;
  standoff = null;
}

export function triggerCharacterSwapStandoff(options?: {
  oldBodyColor?: string;
  oldAccentColor?: string;
  label?: string;
  force?: boolean;
}): boolean {
  if (!options?.force && !swapStandoffEnabled) return false;
  if (
    appState.state === 'DRAGGING' ||
    isWaterPoolActive() ||
    isRlArena3dActive() ||
    isFetchBallActive() ||
    isP2pSessionActive() ||
    isWindowSwingActive() ||
    isDesktopIconTaskActive() ||
    appState.isMapInfiltrationActive ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut
  ) {
    return false;
  }

  cancelClackStandoff();

  const s = appState.modelScale || 1.0;
  const w = appState.W || window.innerWidth || 1920;
  const floorY = getDesktopFloorY(appState.H || window.innerHeight || 1080);
  const homeX = THREE.MathUtils.clamp(appState.posX, 160, Math.max(160, w - 160));

  const enterDir: 1 | -1 = homeX < 280 ? -1 : 1;
  const runwayPx = Math.min(310 * s, enterDir > 0 ? homeX - 50 : w - 50 - homeX);
  const startNewX = THREE.MathUtils.clamp(homeX - enterDir * Math.max(170, runwayPx), 44, w - 44);

  // Instant zero-allocation reuse of pooled standoff clone!
  const clone = getOrCreatePooledStandoffClone();
  retintPooledClone(clone, options?.oldBodyColor || '#cbd5e1', options?.oldAccentColor || '#38bdf8');
  clone.mesh.scale.setScalar(s);
  clone.group.position.set(homeX, -floorY, 6);
  clone.group.rotation.set(0, -enterDir * 1.18, 0);
  clone.group.visible = true;
  if (clone.legL) clone.legL.rotation.x = 0;
  if (clone.legR) clone.legR.rotation.x = 0;

  clone.shadow.scale.setScalar(s);
  clone.shadow.position.set(homeX, -(floorY - 2), 2);
  clone.shadow.visible = true;

  standoff = {
    phase: 'WALK_IN',
    phaseTimer: 0,
    homeX,
    floorY,
    enterDir,
    newX: startNewX,
    oldX: homeX,
    oldVelX: 0,
    oldStride: 0,
    clashTimer: 0.12,
    clashCount: 0,
    knockoutTriggered: false,
    clone,
    label: options?.label || 'nhân vật mới',
  };

  appState.velX = 0;
  appState.velY = 0;
  appState.posX = startNewX;
  appState.posY = floorY;
  appState.walkDir = enterDir;
  appState.facingAngle = enterDir * 1.18;
  appState.avatarGroup.position.set(startNewX, -floorY, appState.posZ || 0);
  appState.avatarGroup.rotation.y = appState.facingAngle;
  appState.setState('WALKING');
  appState.setExpression('happy', 1.2);
  appState.rlManualOverrideTimer = 5.4;

  if (
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady()
  ) {
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.28, vy: 0, wz: 0, headPitch: 0.08, headYaw: 0 });
  }

  playWhooshSound(startNewX);
  speak(`[CLACK-SWAP] ${standoff.label} đang tiến vào tranh chỗ với con cũ!`);
  return true;
}

function updateStandoff(dt: number, elapsed: number) {
  const st = standoff;
  if (!st) return;

  if (
    appState.state === 'DRAGGING' ||
    isWaterPoolActive() ||
    isRlArena3dActive() ||
    isP2pSessionActive() ||
    appState.isEdgePeekMode ||
    appState.isMigratedOut
  ) {
    cancelClackStandoff();
    return;
  }

  const s = appState.modelScale || 1.0;
  const w = appState.W || window.innerWidth || 1920;
  st.phaseTimer += dt;
  appState.rlManualOverrideTimer = Math.max(appState.rlManualOverrideTimer, 0.5);
  appState.posY += (st.floorY - appState.posY) * Math.min(1, dt * 16);

  const isRlDuck =
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady();

  const meetGap = 72 * s;
  const meetNewX = st.homeX - st.enterDir * meetGap;

  if (st.phase === 'WALK_IN') {
    const walkSpd = 350 * s;
    const dist = Math.abs(meetNewX - st.newX);
    const step = Math.min(dist, walkSpd * dt);
    st.newX += Math.sign(meetNewX - st.newX) * step;
    appState.posX = st.newX;
    appState.walkDir = st.enterDir;
    appState.facingAngle = st.enterDir * 1.18;
    appState.setState('WALKING');

    st.clone.group.rotation.y = -st.enterDir * 1.18;
    st.clone.group.position.set(st.oldX, -st.floorY, 6);
    st.clone.group.rotation.z = Math.sin(elapsed * 18) * 0.035;
    st.clone.shadow.position.set(st.oldX, -(st.floorY - 2), 2);

    if (dist <= 3 || st.phaseTimer >= 1.25) {
      st.phase = 'STANDOFF';
      st.phaseTimer = 0;
      st.clashTimer = 0.08;
      st.clashCount = 0;
      st.knockoutTriggered = false;
      appState.setState('IDLE');
      appState.setExpression('surprised', 3.4);
      if (isRlDuck) {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.24, bodyPitch: 0.22, headYaw: 0 });
      }
    }
  } else if (st.phase === 'STANDOFF') {
    const standoffDur = 3.0;
    const p = Math.min(1, st.phaseTimer / standoffDur);
    const tremor = Math.sin(elapsed * 42) * 1.8 * s;

    const clashPulse = Math.max(0, Math.sin(st.phaseTimer * 10.5));
    const finalWindup = p > 0.84 ? -((p - 0.84) / 0.16) * 18 * s : 0;

    appState.walkDir = st.enterDir;
    appState.facingAngle = st.enterDir * 1.24;
    appState.posX = meetNewX + st.enterDir * (clashPulse * 8.5 * s + finalWindup) + tremor * 0.45;
    appState.squashX = 1 + clashPulse * 0.055;
    appState.squashY = 1 - clashPulse * 0.035;

    st.clone.group.position.set(
      st.oldX - st.enterDir * (clashPulse * 7.5 * s) - tremor * 0.5,
      -st.floorY,
      6
    );
    st.clone.group.rotation.y = -st.enterDir * 1.24;
    st.clone.group.rotation.z = st.enterDir * (0.18 + clashPulse * 0.11);
    st.clone.shadow.position.set(st.clone.group.position.x, -(st.floorY - 2), 2);

    if (isRlDuck) {
      setRlPolicy('stand');
      setRlCommand({
        vx: 0,
        vy: 0,
        wz: 0,
        bodyPitch: 0.22 + clashPulse * 0.14,
        headPitch: 0.26 + clashPulse * 0.12,
        neckPitch: 0.12,
        headYaw: 0,
      });
    }

    st.clashTimer -= dt;
    if (st.clashTimer <= 0 && p < 0.85) {
      st.clashCount++;
      st.clashTimer = 0.56;
      const midX = (appState.posX + st.clone.group.position.x) * 0.5;
      const midY = st.floorY - 96 * s;
      playHeadbuttBonkSound(midX, false);
      spawnParticles(midX, midY, 8, st.clashCount % 2 === 0 ? 0xfacc15 : 0xf97316);
      if (st.clashCount === 1) {
        playDuckQuackSound(midX);
      }
    }

    if (st.phaseTimer >= standoffDur) {
      st.phase = 'CHASE_OUT';
      st.phaseTimer = 0;
      st.knockoutTriggered = true;
      st.oldVelX = st.enterDir * 440 * s;
      const midX = (appState.posX + st.clone.group.position.x) * 0.5;
      const midY = st.floorY - 92 * s;
      playHeadbuttBonkSound(midX, true);
      playDuckQuackSound(appState.posX);
      spawnShockwave(midX, midY, 0xfacc15);
      spawnParticles(midX, midY, 16, 0x38bdf8);
      appState.setExpression('happy', 3.0);
      appState.squashX = 1.16;
      appState.squashY = 0.89;
      if (isRlDuck) {
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({ vx: 0.22, vy: 0, wz: 0, bodyPitch: 0, headPitch: 0, neckPitch: 0 });
      }
    }
  } else if (st.phase === 'CHASE_OUT') {
    st.oldVelX = THREE.MathUtils.lerp(st.oldVelX, st.enterDir * 540 * s, Math.min(1, dt * 4.5));
    st.oldX += st.oldVelX * dt;
    st.oldStride += dt * 22;

    const hopY = Math.abs(Math.sin(st.oldStride)) * 11 * s;
    st.clone.group.position.set(st.oldX, -(st.floorY - hopY), 6);
    st.clone.group.rotation.y = st.enterDir * 1.32;
    st.clone.group.rotation.z = -st.enterDir * 0.16;
    if (st.clone.legL) st.clone.legL.rotation.x = Math.sin(st.oldStride) * 0.72;
    if (st.clone.legR) st.clone.legR.rotation.x = -Math.sin(st.oldStride) * 0.72;
    st.clone.shadow.position.set(st.oldX, -(st.floorY - 2), 2);

    if (Math.random() < 0.22) {
      spawnParticles(st.oldX - st.enterDir * 18 * s, st.floorY - 12, 2, 0xe2e8f0);
    }

    const dxHome = st.homeX - appState.posX;
    if (Math.abs(dxHome) > 4) {
      appState.posX += Math.sign(dxHome) * Math.min(Math.abs(dxHome), 185 * s * dt);
      appState.setState('WALKING');
    } else {
      appState.posX = st.homeX;
      appState.setState('IDLE');
      appState.facingAngle = THREE.MathUtils.lerp(appState.facingAngle, 0, Math.min(1, dt * 10));
      if (isRlDuck) {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, bodyPitch: 0, headPitch: 0, headYaw: 0 });
      }
    }

    const exited = st.enterDir > 0 ? st.oldX > w + 120 : st.oldX < -120;
    if (exited || st.phaseTimer >= 1.55) {
      appState.posX = st.homeX;
      appState.posY = st.floorY;
      appState.facingAngle = 0;
      appState.rlManualOverrideTimer = 0;
      appState.setState('IDLE');
      if (isRlDuck) {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, bodyPitch: 0, headPitch: 0, headYaw: 0, neckPitch: 0 });
      }
      appState.avatarGroup.position.set(appState.posX, -appState.posY, appState.posZ || 0);
      appState.avatarGroup.rotation.y = appState.facingAngle;
      cancelClackStandoff();
      return;
    }
  }

  // Lock avatarGroup transform in the exact same frame as clone (eliminates 1-frame phase jitter!)
  appState.avatarGroup.position.set(appState.posX, -appState.posY, appState.posZ || 0);
  appState.avatarGroup.rotation.y = appState.facingAngle;
}

// ============================================================================
// MAIN PER-FRAME UPDATE
// ============================================================================

const glowColorTmp = new THREE.Color();

export function updateClackCompanion3d(delta: number, elapsed: number) {
  const dt = Math.min(0.05, Math.max(0.001, delta));

  // 1. Update Character Swap Standoff if active
  if (standoff) {
    if (keyboardRig) keyboardRig.root.visible = false;
    updateStandoff(dt, elapsed);
    return;
  }

  // 2. Detect anonymous keypress activity (strictly count delta, ZERO keylogging)
  let newPresses = 0;
  const curGlobalKeys = appState.keyPressTotal || 0;
  if (lastSeenGlobalKeyTotal === -1) {
    lastSeenGlobalKeyTotal = curGlobalKeys;
  } else if (curGlobalKeys > lastSeenGlobalKeyTotal) {
    const globalDelta = Math.min(8, curGlobalKeys - lastSeenGlobalKeyTotal);
    lastSeenGlobalKeyTotal = curGlobalKeys;
    // Avoid double-counting if local keydown already triggered in the last 180ms
    if (performance.now() - lastLocalKeyPulseMs > 180) {
      newPresses += globalDelta;
    }
  } else if (curGlobalKeys < lastSeenGlobalKeyTotal) {
    lastSeenGlobalKeyTotal = curGlobalKeys;
  }

  if (localKeyPulseQueue > 0) {
    newPresses += localKeyPulseQueue;
    localKeyPulseQueue = 0;
  }

  if (newPresses > 0 && deskPreference !== 'off') {
    typingActiveHoldTimer = TYPING_VISIBLE_HOLD_SEC;
    if (activeDeskMode !== 'keyboard') {
      setActiveDeskModeInternal('keyboard');
    }
  } else if (typingActiveHoldTimer > 0) {
    typingActiveHoldTimer = Math.max(0, typingActiveHoldTimer - dt);
  }

  const shouldBeActive =
    deskPreference === 'keyboard' ||
    (deskPreference === 'auto' && typingActiveHoldTimer > 0);

  if (shouldBeActive && activeDeskMode !== 'keyboard') {
    setActiveDeskModeInternal('keyboard');
  } else if (!shouldBeActive && activeDeskMode !== 'none') {
    setActiveDeskModeInternal('none');
  }

  // 3. Render & animate side-mounted 3D Mechanical Keyboard
  if (!keyboardRig) return;

  const allowed = shouldBeActive && canShowDeskPropNow();
  const targetAlpha = allowed ? 1 : 0;
  const fadeSpeed = allowed ? 14 : 7.5;
  deskVisibleAlpha += (targetAlpha - deskVisibleAlpha) * Math.min(1, dt * fadeSpeed);

  if (deskVisibleAlpha <= 0.015) {
    keyboardRig.root.visible = false;
    return;
  }

  const s = (appState.modelScale || 1.0) * (appState.swimDepthScale || 1.0);
  currentDeskSide = resolveClearDeskSide(s);
  const targetOffsetX = currentDeskSide * 118 * s;
  const targetYaw = currentDeskSide * -0.36;

  smoothedDeskOffsetX += (targetOffsetX - smoothedDeskOffsetX) * Math.min(1, dt * 8);
  smoothedDeskYaw += (targetYaw - smoothedDeskYaw) * Math.min(1, dt * 8);

  // Subtle springy keyboard bounce when keys are struck
  const kSpring = 260;
  const cDamp = 18;
  keyboardRig.recoilVel += (-keyboardRig.recoilY * kSpring - keyboardRig.recoilVel * cDamp) * dt;
  keyboardRig.recoilY = THREE.MathUtils.clamp(keyboardRig.recoilY + keyboardRig.recoilVel * dt, -3.5, 2.0);

  const floatBob = Math.sin(elapsed * 2.6) * 2.2 * s;
  keyboardRig.root.visible = true;
  keyboardRig.root.position.set(
    appState.posX + smoothedDeskOffsetX,
    -appState.posY + 26 * s + floatBob + keyboardRig.recoilY * s,
    (appState.posZ || 0) + 32
  );
  keyboardRig.tiltPivot.rotation.set(
    0.58 + keyboardRig.recoilY * 0.014,
    smoothedDeskYaw,
    currentDeskSide * 0.04
  );

  // Crisp spring overshoot pop-in scale
  const popScale = deskVisibleAlpha < 0.99
    ? deskVisibleAlpha * (1 + Math.sin(deskVisibleAlpha * Math.PI) * 0.08)
    : 1.0;
  keyboardRig.root.scale.setScalar(Math.max(0.01, s * 0.94 * popScale));

  // Trigger real keycap depressions when user presses keys
  if (newPresses > 0) {
    triggerVisualKeyPresses(keyboardRig, newPresses);
  }

  // RGB underglow wave + rotary knob spin decay
  glowColorTmp.setHSL((elapsed * 0.075) % 1, 0.84, 0.58);
  keyboardRig.underglowMat.color.copy(glowColorTmp);
  if (keyboardRig.knobSpinVel > 0.01) {
    keyboardRig.knobMesh.rotation.y += keyboardRig.knobSpinVel * dt;
    keyboardRig.knobSpinVel *= Math.pow(0.86, dt * 60);
  }

  // Spring keycaps back up smoothly
  for (let i = 0; i < keyboardRig.keycaps.length; i++) {
    const k = keyboardRig.keycaps[i];
    if (k.pressAmt > 0.001) {
      k.pressAmt = Math.max(0, k.pressAmt - dt * 9.5);
      k.group.position.y = k.baseY - k.pressAmt * 3.1;
      k.capMat.emissiveIntensity = 0.05 + k.pressAmt * 0.9;
      k.ledMat.opacity = 0.32 + k.pressAmt * 0.68;
    } else {
      k.group.position.y = k.baseY;
      k.capMat.emissiveIntensity = 0.05;
      k.ledMat.opacity = 0.32;
    }
  }

  // Duck glances toward the side-mounted keyboard & nods rhythmically while you are actively typing!
  if (
    typingActiveHoldTimer > 0.25 &&
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady() &&
    appState.state === 'IDLE' &&
    appState.rlManualOverrideTimer <= 0 &&
    !isMicroDuckFallenOrRecovering() &&
    getActiveRlPolicy() === 'stand'
  ) {
    const bob = Math.sin(elapsed * 22) * 0.065;
    setRlCommand({
      headPitch: 0.22 + bob,
      neckPitch: 0.08 + bob * 0.5,
      headYaw: -currentDeskSide * 0.34 + typingHeadSide * 0.08,
      headRoll: currentDeskSide * 0.06,
    });
  }
}

export function disposeClackCompanion3d() {
  cancelClackStandoff();
  if (keyboardRig) {
    scene.remove(keyboardRig.root);
    disposeObject3D(keyboardRig.root);
    keyboardRig = null;
  }
  if (pooledClone) {
    scene.remove(pooledClone.group);
    disposeObject3D(pooledClone.group);
    scene.remove(pooledClone.shadow);
    disposeObject3D(pooledClone.shadow);
    pooledClone = null;
  }
}
