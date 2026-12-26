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
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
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

// Pixel-perfect 3D snapshot of the ACTUAL outgoing character (MicroDuck RL, Orion, Jumper, Idol, VRM + costumes!)
interface OutgoingCharacterSnapshot {
  group: THREE.Group;
  inner: THREE.Group;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  shadow: THREE.Mesh;
  halfWidth: number;
  height: number;
  capturedAtMs: number;
}

interface ImpactStarburstFx {
  root: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  spikes: THREE.Group;
  spikeMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  isBig: boolean;
}

let pendingOutgoingSnapshot: OutgoingCharacterSnapshot | null = null;
let impactFx: ImpactStarburstFx | null = null;

type StandoffPhase = 'WALK_IN' | 'STANDOFF' | 'CHASE_OUT';

interface StandoffSession {
  phase: StandoffPhase;
  phaseTimer: number;
  homeX: number;
  floorY: number;
  enterDir: 1 | -1;
  startNewX: number;
  meetGap: number;
  impactY: number;
  newX: number;
  oldX: number;
  oldVelX: number;
  oldStride: number;
  oldYaw: number;
  oldStartleDone: boolean;
  clashTriggered: [boolean, boolean, boolean];
  victoryBounceDone: boolean;
  snapshot: OutgoingCharacterSnapshot;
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
  const s = (appState.modelScale || 1.0) * (appState.swimDepthScale || 1.0);

  // CRITICAL: During character swap standoff, include BOTH incoming and outgoing characters
  // so renderSceneOptimized NEVER clips either character off-screen!
  if (standoff) {
    const padX = Math.max(150 * s, (standoff.snapshot.halfWidth + 85) * s);
    const padTop = Math.max(240 * s, (standoff.snapshot.height + 90) * s);
    const padBot = 64 * s;
    const leftX = Math.min(appState.posX, standoff.oldX, standoff.snapshot.group.position.x);
    const rightX = Math.max(appState.posX, standoff.oldX, standoff.snapshot.group.position.x);
    return {
      minX: leftX - padX,
      minY: standoff.floorY - padTop,
      maxX: rightX + padX,
      maxY: standoff.floorY + padBot,
    };
  }

  if (!keyboardRig || !keyboardRig.root.visible || deskVisibleAlpha <= 0.02) {
    return null;
  }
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
// PART 2: PIXEL-PERFECT REAL CHARACTER SNAPSHOT & 3-SECOND HEADBUTT STANDOFF
// ============================================================================

function disposeSnapshotResources(snap: OutgoingCharacterSnapshot) {
  scene.remove(snap.group);
  scene.remove(snap.shadow);
  // Dispose ONLY our cloned geometries & materials (preserve shared textures owned by live models!)
  snap.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      try {
        obj.geometry?.dispose();
      } catch {
        // ignore
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        try {
          m?.dispose();
        } catch {
          // ignore
        }
      }
    }
  });
  try {
    snap.shadow.geometry.dispose();
    (snap.shadow.material as THREE.Material).dispose();
  } catch {
    // ignore
  }
}

function clearPendingOutgoingSnapshot() {
  if (!pendingOutgoingSnapshot) return;
  disposeSnapshotResources(pendingOutgoingSnapshot);
  pendingOutgoingSnapshot = null;
}

function measureLocalCharacterMetrics(rootObj: THREE.Object3D): {
  halfWidth: number;
  height: number;
} {
  try {
    rootObj.updateMatrixWorld(true);
    const box = new THREE.Box3();
    rootObj.traverse((obj) => {
      if (obj === appState.hitBoxMesh || !obj.visible) return;
      if (obj instanceof THREE.Mesh && obj.geometry) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (mat && 'opacity' in mat && (mat as THREE.Material).opacity <= 0.02) return;
        box.expandByObject(obj);
      }
    });
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      box.getSize(size);
      const s = appState.modelScale || 1.0;
      const halfW = THREE.MathUtils.clamp(Math.max(size.x, size.z) * 0.45, 28 * s, 96 * s);
      const height = THREE.MathUtils.clamp(size.y, 72 * s, 215 * s);
      return { halfWidth: halfW, height };
    }
  } catch {
    // fallback below
  }
  const s = appState.modelScale || 1.0;
  return { halfWidth: 40 * s, height: 122 * s };
}

function buildSnapshotFromCurrentAvatar(
  fallbackBodyColor?: string,
  fallbackAccentColor?: string
): OutgoingCharacterSnapshot {
  const outer = new THREE.Group();
  outer.name = 'clack_outgoing_character_snapshot';

  const inner = new THREE.Group();
  outer.add(inner);

  appState.avatarGroup.updateMatrixWorld(true);
  let clonedAnyMesh = false;

  for (const child of appState.avatarGroup.children) {
    if (!child || !child.visible || child === appState.hitBoxMesh) continue;
    let hasSkinned = false;
    child.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) hasSkinned = true;
    });

    let cloned: THREE.Object3D;
    try {
      cloned = hasSkinned ? SkeletonUtils.clone(child) : child.clone(true);
    } catch {
      cloned = child.clone(true);
    }

    // Deep-clone geometries and materials so clearAvatarGroup() or in-place color swaps
    // NEVER mutate or dispose the outgoing character's appearance!
    cloned.traverse((obj) => {
      if (obj === appState.hitBoxMesh) {
        obj.visible = false;
        return;
      }
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) {
          obj.geometry = obj.geometry.clone();
        }
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => (m ? m.clone() : m));
        } else if (obj.material) {
          obj.material = obj.material.clone();
        }
        clonedAnyMesh = true;
      }
    });

    inner.add(cloned);
  }

  // Only fall back to procedural duck if avatarGroup was literally empty
  if (!clonedAnyMesh) {
    const s = appState.modelScale || 1.0;
    const fallbackMesh = createCloneMicroDuckMesh(
      fallbackBodyColor || appState.duckBodyColor || '#f4f4f6',
      fallbackAccentColor || appState.duckAccentColor || '#f97316'
    );
    fallbackMesh.scale.setScalar(s);
    inner.add(fallbackMesh);
  }

  // Measure real dimensions in neutral facing orientation
  outer.position.set(0, 0, 0);
  outer.rotation.set(0, 0, 0);
  outer.scale.set(1, 1, 1);
  const metrics = measureLocalCharacterMetrics(inner);

  const shadowRadius = THREE.MathUtils.clamp(metrics.halfWidth * 0.72, 22, 54);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 24),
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

  outer.visible = false;
  scene.add(outer);
  scene.add(shadow);

  return {
    group: outer,
    inner,
    legL: inner.getObjectByName('legL') || inner.getObjectByName('left_hip_pitch') || null,
    legR: inner.getObjectByName('legR') || inner.getObjectByName('right_hip_pitch') || null,
    shadow,
    halfWidth: metrics.halfWidth,
    height: metrics.height,
    capturedAtMs: performance.now(),
  };
}

/**
 * Call RIGHT BEFORE changing skin color, costume, or switching characters so the standoff
 * renders a 100% faithful clone of the ACTUAL previous character (MicroDuck RL, Orion, Jumper, Idol, VRM, etc.)!
 */
export function captureOutgoingCharacterSnapshot(): void {
  if (!swapStandoffEnabled) return;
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
    return;
  }
  clearPendingOutgoingSnapshot();
  pendingOutgoingSnapshot = buildSnapshotFromCurrentAvatar();
}

function ensureImpactStarburstFx(): ImpactStarburstFx {
  if (impactFx) return impactFx;

  const root = new THREE.Group();
  root.name = 'clack_standoff_impact_fx';

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(8, 13.5, 24), ringMat);
  root.add(ring);

  const spikes = new THREE.Group();
  const spikeMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const spikeGeo = new THREE.ConeGeometry(2.6, 16, 4);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const sMesh = new THREE.Mesh(spikeGeo, spikeMat);
    sMesh.position.set(Math.cos(ang) * 18, Math.sin(ang) * 18, 0);
    sMesh.rotation.z = ang - Math.PI / 2;
    spikes.add(sMesh);
  }
  root.add(spikes);

  root.visible = false;
  scene.add(root);

  impactFx = {
    root,
    ring,
    ringMat,
    spikes,
    spikeMat,
    life: 0,
    maxLife: 0.34,
    isBig: false,
  };
  return impactFx;
}

function triggerImpactStarburst(worldX: number, worldY: number, isBig: boolean) {
  const fx = ensureImpactStarburstFx();
  fx.root.position.set(worldX, -worldY, 44);
  fx.root.rotation.z = Math.random() * Math.PI;
  fx.life = isBig ? 0.44 : 0.3;
  fx.maxLife = fx.life;
  fx.isBig = isBig;
  fx.ringMat.color.setHex(isBig ? 0x38bdf8 : 0xfacc15);
  fx.spikeMat.color.setHex(isBig ? 0xfacc15 : 0xf97316);
  fx.root.visible = true;
}

function updateImpactStarburst(dt: number) {
  if (!impactFx || impactFx.life <= 0) return;
  impactFx.life = Math.max(0, impactFx.life - dt);
  const t = 1 - impactFx.life / Math.max(0.01, impactFx.maxLife);
  const s = (appState.modelScale || 1.0) * (impactFx.isBig ? 1.55 : 1.0);
  const ease = 1 - Math.pow(1 - t, 3);
  impactFx.root.scale.setScalar((0.35 + ease * 1.45) * s);
  impactFx.spikes.rotation.z += dt * (impactFx.isBig ? 3.5 : 2.2);
  const alpha = Math.max(0, 1 - t * t);
  impactFx.ringMat.opacity = alpha * 0.92;
  impactFx.spikeMat.opacity = alpha * 0.95;
  if (impactFx.life <= 0) {
    impactFx.root.visible = false;
  }
}

export function cancelClackStandoff() {
  if (impactFx) {
    impactFx.life = 0;
    impactFx.root.visible = false;
  }
  if (!standoff) return;
  disposeSnapshotResources(standoff.snapshot);
  appState.avatarGroup.rotation.z = 0;
  standoff = null;
}

export function triggerCharacterSwapStandoff(options?: {
  oldBodyColor?: string;
  oldAccentColor?: string;
  label?: string;
  force?: boolean;
}): boolean {
  if (!options?.force && !swapStandoffEnabled) {
    clearPendingOutgoingSnapshot();
    return false;
  }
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
    clearPendingOutgoingSnapshot();
    return false;
  }

  cancelClackStandoff();

  // Consume exact pre-captured outgoing character snapshot (or capture fallback if caller didn't pre-capture)
  let snapshot: OutgoingCharacterSnapshot;
  if (pendingOutgoingSnapshot && performance.now() - pendingOutgoingSnapshot.capturedAtMs < 6000) {
    snapshot = pendingOutgoingSnapshot;
    pendingOutgoingSnapshot = null;
  } else {
    clearPendingOutgoingSnapshot();
    snapshot = buildSnapshotFromCurrentAvatar(options?.oldBodyColor, options?.oldAccentColor);
  }

  const s = appState.modelScale || 1.0;
  const w = appState.W || window.innerWidth || 1920;
  const floorY = getDesktopFloorY(appState.H || window.innerHeight || 1080);
  const homeX = THREE.MathUtils.clamp(appState.posX, 180, Math.max(180, w - 180));

  // Measure the NEW character's actual bounding box so they meet EXACT forehead-to-forehead!
  const newMetrics = measureLocalCharacterMetrics(appState.avatarGroup);
  const meetGap = Math.max(54 * s, (snapshot.halfWidth + newMetrics.halfWidth) * 0.88);
  const impactY = floorY - Math.min(snapshot.height, newMetrics.height) * 0.72;

  // Enter from whichever side has more open runway on screen
  const enterDir: 1 | -1 = homeX >= w * 0.42 ? 1 : -1;
  const runwayPx = Math.min(360 * s, enterDir > 0 ? homeX - 48 : w - 48 - homeX);
  const startNewX = THREE.MathUtils.clamp(homeX - enterDir * Math.max(195 * s, runwayPx), 42, w - 42);

  // Position the REAL old character right where it was standing, initially facing forward!
  snapshot.group.position.set(homeX, -floorY, 6);
  snapshot.group.rotation.set(0, 0, 0);
  snapshot.group.scale.set(1, 1, 1);
  snapshot.group.visible = true;

  snapshot.shadow.position.set(homeX, -(floorY - 2), 2);
  snapshot.shadow.visible = true;

  standoff = {
    phase: 'WALK_IN',
    phaseTimer: 0,
    homeX,
    floorY,
    enterDir,
    startNewX,
    meetGap,
    impactY,
    newX: startNewX,
    oldX: homeX,
    oldVelX: 0,
    oldStride: 0,
    oldYaw: 0,
    oldStartleDone: false,
    clashTriggered: [false, false, false],
    victoryBounceDone: false,
    snapshot,
    label: options?.label || 'nhân vật mới',
  };

  appState.velX = 0;
  appState.velY = 0;
  appState.posX = startNewX;
  appState.posY = floorY;
  appState.walkDir = enterDir;
  appState.facingAngle = enterDir * 1.32;
  appState.avatarGroup.position.set(startNewX, -floorY, appState.posZ || 0);
  appState.avatarGroup.rotation.y = appState.facingAngle;
  appState.avatarGroup.rotation.z = 0;
  appState.setState('WALKING');
  appState.setExpression('happy', 1.2);
  appState.rlManualOverrideTimer = 5.6;

  if (
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady()
  ) {
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.34, vy: 0, wz: 0, headPitch: 0.06, headYaw: 0 });
  }

  playWhooshSound(startNewX);
  speak(`[SWAP] ${standoff.label} đang tiến vào đấu mặt 3 giây với bản cũ!`);
  return true;
}

function updateStandoff(dt: number, elapsed: number) {
  updateImpactStarburst(dt);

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
  appState.posY += (st.floorY - appState.posY) * Math.min(1, dt * 18);

  const isRlDuck =
    appState.builtinModelType === 'microduck' &&
    appState.microduckRlMode &&
    isRealMicroDuckMounted() &&
    isMicroDuckRlReady();

  const meetNewX = st.homeX - st.enterDir * st.meetGap;
  let newRollZ = 0;
  let newHopY = 0;

  if (st.phase === 'WALK_IN') {
    const enterDur = 0.85;
    const t = Math.min(1, st.phaseTimer / enterDur);
    // Smooth cubic ease-out march from screen edge into nose-to-nose distance
    const easeOut = 1 - Math.pow(1 - t, 3);
    st.newX = THREE.MathUtils.lerp(st.startNewX, meetNewX, easeOut);
    newHopY = Math.abs(Math.sin(t * Math.PI * 5.0)) * 7.5 * s * (1 - t * 0.5);
    newRollZ = -st.enterDir * (0.07 + Math.sin(t * Math.PI * 5.0) * 0.04);

    appState.posX = st.newX;
    appState.walkDir = st.enterDir;
    appState.facingAngle = st.enterDir * 1.32;
    appState.setState('WALKING');

    if (Math.random() < 0.16 && t < 0.85) {
      spawnParticles(st.newX - st.enterDir * 14 * s, st.floorY - 6, 1, 0xe2e8f0);
    }

    // Old character notices newcomer at t=0.20s -> surprised hop & whips around to face them!
    let oldHopY = 0;
    if (st.phaseTimer >= 0.16) {
      if (!st.oldStartleDone) {
        st.oldStartleDone = true;
        spawnParticles(st.oldX, st.impactY - 22 * s, 5, 0xfacc15);
      }
      const hopT = Math.min(1, (st.phaseTimer - 0.16) / 0.34);
      oldHopY = Math.sin(hopT * Math.PI) * 19 * s;
      const targetOldYaw = -st.enterDir * 1.32;
      st.oldYaw = THREE.MathUtils.lerp(st.oldYaw, targetOldYaw, Math.min(1, dt * 15));
    }

    st.snapshot.group.position.set(st.oldX, -(st.floorY - oldHopY), 6);
    st.snapshot.group.rotation.set(0, st.oldYaw, Math.sin(elapsed * 16) * 0.025);
    st.snapshot.group.scale.set(1, 1, 1);
    st.snapshot.shadow.position.set(st.oldX, -(st.floorY - 2), 2);

    if (t >= 1) {
      st.phase = 'STANDOFF';
      st.phaseTimer = 0;
      st.oldYaw = -st.enterDir * 1.34;
      appState.setState('IDLE');
      appState.setExpression('surprised', 3.4);
      if (isRlDuck) {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.22, bodyPitch: 0.18, headYaw: 0 });
      }
    }
  } else if (st.phase === 'STANDOFF') {
    const standoffDur = 3.0;
    const t = st.phaseTimer;

    // 3 timed punchy headbutt clashes at 0.38s, 1.22s, 2.04s + big final charge at 2.48s..3.0s
    const clashTimes = [0.38, 1.22, 2.04];
    let lungeAmt = 0; // negative = pull back windup, positive = lunge forward into headbutt!
    let oldRecoil = 0;

    for (let c = 0; c < clashTimes.length; c++) {
      const ct = clashTimes[c];
      const rel = t - ct;
      if (rel >= -0.24 && rel < 0) {
        // Clear anticipation pull-back
        const u = (rel + 0.24) / 0.24;
        lungeAmt = -Math.sin(u * Math.PI) * 13 * s;
      } else if (rel >= 0 && rel < 0.22) {
        // Snappy headbutt lunge + recoil
        const u = rel / 0.22;
        lungeAmt = Math.sin(u * Math.PI) * 16 * s;
        oldRecoil = Math.sin(u * Math.PI) * 9 * s;
        if (!st.clashTriggered[c]) {
          st.clashTriggered[c] = true;
          const midX = (meetNewX + st.oldX) * 0.5;
          playHeadbuttBonkSound(midX, false);
          triggerImpactStarburst(midX, st.impactY, false);
          spawnParticles(midX, st.impactY, 9, c % 2 === 0 ? 0xfacc15 : 0xf97316);
          appState.squashX = 1.13;
          appState.squashY = 0.89;
          if (c === 0) playDuckQuackSound(midX);
        }
      }
    }

    // Dramatic final charge windup (2.48s -> 3.0s)
    const isFinalWindup = t >= 2.48;
    let finalChargePull = 0;
    let oldTremble = 0;
    if (isFinalWindup) {
      const wu = Math.min(1, (t - 2.48) / 0.52);
      finalChargePull = -Math.pow(wu, 1.4) * 24 * s;
      oldTremble = Math.sin(elapsed * 58) * (2.6 * wu) * s;
      if (Math.random() < 0.35) {
        spawnParticles(meetNewX + st.enterDir * finalChargePull, st.impactY, 1, 0xfacc15);
      }
    }

    const microQuiver = Math.sin(elapsed * 34) * 1.1 * s;
    const newShift = lungeAmt + finalChargePull;
    const oldShift = -lungeAmt * 0.82 + oldRecoil;

    appState.walkDir = st.enterDir;
    appState.facingAngle = st.enterDir * 1.36;
    appState.posX = meetNewX + st.enterDir * newShift + microQuiver * 0.4;
    newRollZ = -st.enterDir * (0.08 + (newShift / Math.max(1, 22 * s)) * 0.16);
    newHopY = Math.max(0, lungeAmt * 0.28);

    const oldScaleX = oldRecoil > 2 ? 1.1 : 1.0;
    const oldScaleY = oldRecoil > 2 ? 0.91 : 1.0;
    st.snapshot.group.position.set(
      st.oldX + st.enterDir * oldShift + oldTremble - microQuiver * 0.4,
      -(st.floorY - Math.max(0, oldRecoil * 0.35)),
      6
    );
    st.snapshot.group.rotation.set(
      0,
      -st.enterDir * 1.36,
      st.enterDir * (0.09 + (Math.max(0, lungeAmt) / Math.max(1, 20 * s)) * 0.14)
    );
    st.snapshot.group.scale.set(oldScaleX, oldScaleY, oldScaleX);
    st.snapshot.shadow.position.set(st.snapshot.group.position.x, -(st.floorY - 2), 2);

    if (isRlDuck) {
      setRlPolicy('stand');
      const pitchBoost = Math.max(-0.18, Math.min(0.28, (newShift / Math.max(1, 24 * s)) * 0.24));
      setRlCommand({
        vx: 0,
        vy: 0,
        wz: 0,
        bodyPitch: 0.16 + pitchBoost,
        headPitch: 0.22 + pitchBoost * 1.1,
        neckPitch: 0.1,
        headYaw: 0,
      });
    }

    if (t >= standoffDur) {
      st.phase = 'CHASE_OUT';
      st.phaseTimer = 0;
      st.oldVelX = st.enterDir * 460 * s;
      const midX = (meetNewX + st.oldX) * 0.5;
      playHeadbuttBonkSound(midX, true);
      playDuckQuackSound(appState.posX);
      triggerImpactStarburst(midX, st.impactY, true);
      spawnShockwave(midX, st.impactY, 0xfacc15);
      spawnParticles(midX, st.impactY, 18, 0x38bdf8);
      appState.setExpression('happy', 3.0);
      appState.squashX = 1.18;
      appState.squashY = 0.86;
      if (isRlDuck) {
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({ vx: 0.26, vy: 0, wz: 0, bodyPitch: 0, headPitch: 0, neckPitch: 0 });
      }
    }
  } else if (st.phase === 'CHASE_OUT') {
    const t = st.phaseTimer;
    // Initial comedic knockback arc (0..0.28s), then panic spin & frantic sprint off-screen!
    st.oldVelX = THREE.MathUtils.lerp(st.oldVelX, st.enterDir * 640 * s, Math.min(1, dt * 4.2));
    st.oldX += st.oldVelX * dt;
    st.oldStride += dt * 26;

    const knockArc = t < 0.28 ? Math.sin((t / 0.28) * Math.PI) * 28 * s : 0;
    const sprintHop = t >= 0.28 ? Math.abs(Math.sin(st.oldStride)) * 12 * s : 0;
    const targetFleeYaw = st.enterDir * 1.44;
    st.oldYaw = THREE.MathUtils.lerp(st.oldYaw, targetFleeYaw, Math.min(1, dt * 16));
    const panicTilt = t < 0.28
      ? -st.enterDir * 0.24
      : -st.enterDir * (0.14 + Math.sin(st.oldStride) * 0.1);

    st.snapshot.group.position.set(st.oldX, -(st.floorY - knockArc - sprintHop), 6);
    st.snapshot.group.rotation.set(0, st.oldYaw, panicTilt);
    st.snapshot.group.scale.set(1, 1, 1);
    if (st.snapshot.legL) st.snapshot.legL.rotation.x = Math.sin(st.oldStride) * 0.68;
    if (st.snapshot.legR) st.snapshot.legR.rotation.x = -Math.sin(st.oldStride) * 0.68;
    st.snapshot.shadow.position.set(st.oldX, -(st.floorY - 2), 2);

    if (Math.random() < 0.28) {
      spawnParticles(st.oldX - st.enterDir * 18 * s, st.floorY - 10, 2, 0xe2e8f0);
    }

    // New character struts cleanly into homeX, does a happy victory bounce, and faces front!
    const dxHome = st.homeX - appState.posX;
    if (Math.abs(dxHome) > 4) {
      appState.posX += Math.sign(dxHome) * Math.min(Math.abs(dxHome), 210 * s * dt);
      newHopY = Math.abs(Math.sin(t * 16)) * 6 * s;
      appState.setState('WALKING');
    } else {
      appState.posX = st.homeX;
      appState.setState('IDLE');
      appState.facingAngle = THREE.MathUtils.lerp(appState.facingAngle, 0, Math.min(1, dt * 10));
      if (!st.victoryBounceDone) {
        st.victoryBounceDone = true;
        appState.squashX = 0.88;
        appState.squashY = 1.14;
      }
      if (isRlDuck) {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, bodyPitch: 0, headPitch: 0, headYaw: 0 });
      }
    }

    const exited = st.enterDir > 0 ? st.oldX > w + 160 : st.oldX < -160;
    if (exited || t >= 1.55) {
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
      appState.avatarGroup.rotation.z = 0;
      cancelClackStandoff();
      return;
    }
  }

  // Lock avatarGroup transform in the exact same frame as outgoing snapshot (zero 1-frame phase jitter!)
  appState.avatarGroup.position.set(appState.posX, -(appState.posY - newHopY), appState.posZ || 0);
  appState.avatarGroup.rotation.y = appState.facingAngle;
  appState.avatarGroup.rotation.z = newRollZ;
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
  clearPendingOutgoingSnapshot();
  if (keyboardRig) {
    scene.remove(keyboardRig.root);
    disposeObject3D(keyboardRig.root);
    keyboardRig = null;
  }
  if (impactFx) {
    scene.remove(impactFx.root);
    disposeObject3D(impactFx.root);
    impactFx = null;
  }
}
