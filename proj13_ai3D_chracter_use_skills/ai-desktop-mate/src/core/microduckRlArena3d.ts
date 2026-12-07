/**
 * microduckRlArena3d.ts - Interactive 3D Arena Diorama for Real MuJoCo MicroDuck
 *
 * Provides a shared tilted 3D coordinate space where the MuJoCo RL robot walks, turns,
 * chases and kicks a 3D physics soccer ball into a goal (`ball_kick`), or navigates to
 * 3D floor collectibles and physically crouches to pick them up (`ground_pick`).
 */
import * as THREE from 'three';
import { scene } from './scene';
import { appState, getDesktopFloorY } from './state';
import { spawnParticles, spawnShockwave } from './particles';
import { playSuccessChimeSound, playWhooshSound, playDuckQuackSound } from './soundFx';
import { MICRODUCK_METERS_TO_PX } from '../characters/microduck/microduckRealModel';
import {
  getActiveRlPolicy,
  getRlBallState,
  getRlGroundPickPhase,
  hideRlBall,
  isMicroDuckRlReady,
  preloadRlPolicy,
  resetMicroDuckRlAtPose,
  setRlArenaMode,
  setRlBallWorldPose,
  setRlCommand,
  setRlPolicy,
  setRlStepPlatformPose,
  type MicroDuckRlFrame,
} from '../physics/microduckRlEngine';
import { isWaterPoolActive, triggerStopSwimming } from './waterPool';
import { cancelWindowSwing } from '../physics/windowSwing';
import {
  getRealMicroDuckMouthTipWorldPos,
  setRealMicroDuckJawOverride,
} from '../characters/microduck/microduckRealModel';

export type RlArenaMode = 'ball_kick' | 'ground_pick' | 'step_up';

type BallKickPhase = 'APPROACH' | 'KICK' | 'WATCH_BALL';
type GroundPickStage = 'APPROACH' | 'PICK' | 'CARRY_TO_PAD' | 'DROP' | 'RECOVER';
type StepUpStage = 'APPROACH' | 'CLIMB' | 'CELEBRATE' | 'DESCEND';

export interface ArenaCollectibleItem {
  id: number;
  kind: 'cube' | 'battery' | 'core';
  xMj: number;
  yMj: number;
  carrying: boolean;
  collected: boolean;
  collectAnim: number;
  dropStartPos?: THREE.Vector3;
  group: THREE.Group;
  propGroup: THREE.Group;
  ringMesh: THREE.Mesh;
}

const tmpMouthWorld = new THREE.Vector3();
const tmpMouthLocal = new THREE.Vector3();

// Shared 3D perspective constants (must match avatarGroup tilt & depth scale)
export const ARENA_TILT_X = 0.44; // ~25.2 deg downward diorama view
export const ARENA_WORLD_SCALE = 0.84;

const ARENA_HALF_X = 0.42; // Depth in MuJoCo X (Three.js Z)
const ARENA_HALF_Y = 0.72; // Width in MuJoCo Y (Three.js X)
const ARENA_GOAL_Y = 0.65;
const ARENA_GOAL_HALF_W = 0.175;
const ARENA_GOAL_HEIGHT = 0.22;
const ARENA_GOAL_DEPTH = 0.14;

const BALL_RADIUS = 0.035;
const BALL_OFFSET_X = 0.09;
const BALL_OFFSET_ABS_Y = 0.042; // Verified symmetric left (+0.042) / right (-0.042) foot kick pockets

// Collection drop pad coordinates in MuJoCo meters
const DROP_PAD_X_MJ = -0.22;
const DROP_PAD_Y_MJ = -0.52;

// 25mm 3D Step-Up Platform coordinates (synced to mocap step_platform in scene_desktop.xml)
const STEP_CENTER_X_MJ = 0;
const STEP_CENTER_Y_MJ = 0.38;
const STEP_HALF_X_MJ = 0.34;
const STEP_HALF_Y_MJ = 0.32;
const STEP_HEIGHT_M = 0.025;
const STEP_FRONT_EDGE_Y_MJ = STEP_CENTER_Y_MJ - STEP_HALF_Y_MJ; // +0.06m

let arenaActive = false;
let arenaMode: RlArenaMode = 'ball_kick';
let autoRoamSession = false;

let arenaCenterX = 640;
let arenaCenterY = 600;

let ballKickPhase: BallKickPhase = 'APPROACH';
let groundPickStage: GroundPickStage = 'APPROACH';
let stepUpStage: StepUpStage = 'APPROACH';
let phaseTimer = 0;
let sessionElapsed = 0;
let roundsCompleted = 0;
let goalsScored = 0;
let itemsCollectedCount = 0;
let stepsClimbed = 0;
let goalScoredThisShot = false;
let goalFlashTimer = 0;
let currentItemPicked = false;
let activeItemIdx = 0;
let activeKickSide: 'left' | 'right' = 'right';

// Three.js scene objects
let arenaGroup: THREE.Group | null = null;
let soccerGroup: THREE.Group | null = null;
let pickGroup: THREE.Group | null = null;
let stepGroup: THREE.Group | null = null;
let goalPostMats: THREE.MeshStandardMaterial[] = [];
const floorPulseRings: THREE.Mesh[] = [];
const collectibles: ArenaCollectibleItem[] = [];

// Floating HUD pill disabled (user requested not to show the arena overlay bar)
const hudEl: HTMLElement | null = null;
let uiSpeakCallback: ((msg: string) => void) | null = null;

function arenaSpeak(msg: string) {
  if (uiSpeakCallback) {
    uiSpeakCallback(msg);
  }
}

export function registerRlArenaSpeakCallback(cb: (msg: string) => void) {
  uiSpeakCallback = cb;
}

export function isRlArena3dActive(): boolean {
  return arenaActive;
}

export function getRlArena3dMode(): RlArenaMode {
  return arenaMode;
}

export function getRlArenaPose3d(): {
  tiltX: number;
  worldScale: number;
  centerX: number;
  centerY: number;
} {
  return {
    tiltX: ARENA_TILT_X,
    worldScale: ARENA_WORLD_SCALE,
    centerX: arenaCenterX,
    centerY: arenaCenterY,
  };
}

export function getRlArenaHudElement(): HTMLElement | null {
  return hudEl;
}

function getEffectiveScalePxPerM(): number {
  return MICRODUCK_METERS_TO_PX * (appState.modelScale || 1.0) * ARENA_WORLD_SCALE;
}

function computeArenaCenter() {
  const s = getEffectiveScalePxPerM();
  const halfSpanX = (Math.max(ARENA_HALF_Y, ARENA_GOAL_Y + ARENA_GOAL_DEPTH) + 0.04) * s;
  const minCenterX = halfSpanX + 24;
  const maxCenterX = Math.max(minCenterX, appState.W - halfSpanX - 24);
  arenaCenterX = THREE.MathUtils.clamp(appState.posX, minCenterX, maxCenterX);

  const frontDropPx = ARENA_HALF_X * s * Math.sin(ARENA_TILT_X);
  const floorY = getDesktopFloorY();
  const maxCenterY = Math.max(240, floorY - frontDropPx - 14);
  arenaCenterY = THREE.MathUtils.clamp(floorY - frontDropPx - 18, 220, maxCenterY);
}

function projectMjToScreen(xMj: number, yMj: number, zMj = 0): { x: number; y: number } {
  const s = getEffectiveScalePxPerM();
  const wx = arenaCenterX + yMj * s;
  const wy =
    -arenaCenterY +
    zMj * s * Math.cos(ARENA_TILT_X) -
    xMj * s * Math.sin(ARENA_TILT_X);
  return { x: wx, y: -wy };
}

function wrapPi(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function computeArenaSteeringCmd(
  rx: number,
  ry: number,
  ryaw: number,
  tx: number,
  ty: number,
  targetYaw: number
): { vx: number; vy: number; wz: number; arrived: boolean; dist: number } {
  const dx = tx - rx;
  const dy = ty - ry;
  const dist = Math.hypot(dx, dy);
  const finalYawErr = wrapPi(targetYaw - ryaw);

  if (dist > 0.068) {
    const angleToTarget = Math.atan2(dy, dx);
    const yawErr = wrapPi(angleToTarget - ryaw);
    if (Math.abs(yawErr) > 0.65) {
      return {
        vx: 0.05,
        vy: 0,
        wz: THREE.MathUtils.clamp(yawErr * 1.4, -1.2, 1.2),
        arrived: false,
        dist,
      };
    }
    const forwardSpeed =
      THREE.MathUtils.clamp(dist * 0.95, 0.12, 0.24) * Math.max(0.28, Math.cos(yawErr));
    return {
      vx: forwardSpeed,
      vy: 0,
      wz: THREE.MathUtils.clamp(yawErr * 1.45, -1.1, 1.1),
      arrived: false,
      dist,
    };
  }

  const localFwd = Math.cos(ryaw) * dx + Math.sin(ryaw) * dy;
  const localLeft = -Math.sin(ryaw) * dx + Math.cos(ryaw) * dy;
  const vx = THREE.MathUtils.clamp(localFwd * 1.8, -0.1, 0.12);
  const vy = THREE.MathUtils.clamp(localLeft * 1.6, -0.08, 0.08);
  const wz = THREE.MathUtils.clamp(finalYawErr * 1.5, -1.1, 1.1);
  const arrived = dist < 0.062 && Math.abs(finalYawErr) < 0.26;
  return { vx, vy, wz, arrived, dist };
}

function buildSoccerSubgroup(parent: THREE.Group) {
  const sg = new THREE.Group();
  sg.name = 'rl_arena_soccer_layer';

  // Pure floating 3D Mini Soccer Goal on the +Y_mj (Three.js +X) side (no floor backdrop)
  const goalX = ARENA_GOAL_Y * MICRODUCK_METERS_TO_PX;
  const gw = ARENA_GOAL_HALF_W * MICRODUCK_METERS_TO_PX;
  const gh = ARENA_GOAL_HEIGHT * MICRODUCK_METERS_TO_PX;
  const gd = ARENA_GOAL_DEPTH * MICRODUCK_METERS_TO_PX;
  const postR = 6.5;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.35,
    emissive: 0x1e293b,
    emissiveIntensity: 0.25,
  });
  goalPostMats.push(postMat);

  const goalGroup = new THREE.Group();
  goalGroup.position.set(goalX, 0, 0);

  // Left & Right front uprights (along local Z_three = MuJoCo X)
  for (const sgn of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, gh, 14), postMat);
    post.position.set(0, gh * 0.5, sgn * gw);
    goalGroup.add(post);

    const backPost = new THREE.Mesh(
      new THREE.CylinderGeometry(postR * 0.72, postR * 0.72, gh * 0.92, 12),
      postMat
    );
    backPost.position.set(gd, gh * 0.46, sgn * gw);
    goalGroup.add(backPost);

    const sideBar = new THREE.Mesh(new THREE.CylinderGeometry(postR * 0.7, postR * 0.7, gd, 10), postMat);
    sideBar.rotation.z = Math.PI / 2;
    sideBar.position.set(gd * 0.5, gh * 0.94, sgn * gw);
    goalGroup.add(sideBar);

    const baseSide = new THREE.Mesh(new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, gd, 10), postMat);
    baseSide.rotation.z = Math.PI / 2;
    baseSide.position.set(gd * 0.5, postR * 0.65, sgn * gw);
    goalGroup.add(baseSide);
  }

  // Front crossbar & rear crossbar
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, gw * 2 + postR * 2, 14), postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(0, gh, 0);
  goalGroup.add(crossbar);

  const rearBar = new THREE.Mesh(
    new THREE.CylinderGeometry(postR * 0.72, postR * 0.72, gw * 2, 12),
    postMat
  );
  rearBar.rotation.x = Math.PI / 2;
  rearBar.position.set(gd, gh * 0.92, 0);
  goalGroup.add(rearBar);

  const rearBase = new THREE.Mesh(
    new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, gw * 2, 12),
    postMat
  );
  rearBase.rotation.x = Math.PI / 2;
  rearBase.position.set(gd, postR * 0.65, 0);
  goalGroup.add(rearBase);

  // Translucent cyan goal net
  const netMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    wireframe: true,
  });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gh * 0.9, 10, 6), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(gd, gh * 0.45, 0);
  goalGroup.add(backNet);

  for (const sgn of [-1, 1]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(gd, gh * 0.9, 5, 6), netMat);
    sideNet.position.set(gd * 0.5, gh * 0.45, sgn * gw);
    goalGroup.add(sideNet);
  }
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(gd, gw * 2, 5, 10), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(gd * 0.5, gh * 0.94, 0);
  goalGroup.add(topNet);

  sg.add(goalGroup);
  parent.add(sg);
  soccerGroup = sg;
}

function buildPickSubgroup(parent: THREE.Group) {
  const pg = new THREE.Group();
  pg.name = 'rl_arena_pick_layer';

  // Drop-off target ring on the left-back corner (transparent, no dark disc backdrop)
  const padX = DROP_PAD_Y_MJ * MICRODUCK_METERS_TO_PX;
  const padZ = DROP_PAD_X_MJ * MICRODUCK_METERS_TO_PX;
  const padRadius = 0.11 * MICRODUCK_METERS_TO_PX;

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(padRadius * 0.85, padRadius * 1.04, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(padX, 4.5, padZ);
  pg.add(padRing);
  floorPulseRings.push(padRing);

  parent.add(pg);
  pickGroup = pg;
}

function buildArenaStage() {
  disposeArenaStage();
  computeArenaCenter();

  goalPostMats = [];
  floorPulseRings.length = 0;

  const root = new THREE.Group();
  root.name = 'microduck_rl_arena_3d';
  root.position.set(arenaCenterX, -arenaCenterY, 0);
  root.rotation.x = ARENA_TILT_X;
  root.scale.setScalar((appState.modelScale || 1.0) * ARENA_WORLD_SCALE);

  buildSoccerSubgroup(root);
  buildPickSubgroup(root);
  buildStepSubgroup(root);

  scene.add(root);
  arenaGroup = root;
}

function buildStepSubgroup(parent: THREE.Group) {
  const sg = new THREE.Group();
  sg.name = 'rl_arena_step_layer';

  const sx = STEP_CENTER_Y_MJ * MICRODUCK_METERS_TO_PX;
  const sz = STEP_CENTER_X_MJ * MICRODUCK_METERS_TO_PX;
  const w = STEP_HALF_Y_MJ * 2 * MICRODUCK_METERS_TO_PX;
  const h = STEP_HEIGHT_M * MICRODUCK_METERS_TO_PX;
  const d = STEP_HALF_X_MJ * 2 * MICRODUCK_METERS_TO_PX;

  // Translucent holographic glass 25mm step platform block
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.35,
      metalness: 0.3,
      transparent: true,
      opacity: 0.28,
    })
  );
  block.position.set(sx, h * 0.5, sz);
  sg.add(block);

  // Top deck highlight plate
  const topPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 8, d - 8),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    })
  );
  topPlate.rotation.x = -Math.PI / 2;
  topPlate.position.set(sx, h + 1.2, sz);
  sg.add(topPlate);

  // Glowing front riser edge strip so 25mm height stands out clearly in 3D
  const riserEdge = new THREE.Mesh(
    new THREE.BoxGeometry(6, h + 2, d + 4),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
    })
  );
  riserEdge.position.set(STEP_FRONT_EDGE_Y_MJ * MICRODUCK_METERS_TO_PX, h * 0.5 + 0.5, sz);
  sg.add(riserEdge);

  // Side accent strips
  for (const sgn of [-1, 1]) {
    const sideEdge = new THREE.Mesh(
      new THREE.BoxGeometry(w, 4, 4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    sideEdge.position.set(sx, h + 1, sz + sgn * (d * 0.5 - 2));
    sg.add(sideEdge);
  }

  // Landing target beacon ring on top of the 25mm step
  const landingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.085 * MICRODUCK_METERS_TO_PX, 0.105 * MICRODUCK_METERS_TO_PX, 32),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    })
  );
  landingRing.rotation.x = -Math.PI / 2;
  landingRing.position.set((STEP_FRONT_EDGE_Y_MJ + 0.24) * MICRODUCK_METERS_TO_PX, h + 1.8, sz);
  sg.add(landingRing);
  floorPulseRings.push(landingRing);

  parent.add(sg);
  stepGroup = sg;
}

function clearCollectibles() {
  for (const item of collectibles) {
    if (arenaGroup) {
      arenaGroup.remove(item.group);
    }
    item.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
  collectibles.length = 0;
}

function buildCollectibleProp(kind: ArenaCollectibleItem['kind']): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'cube') {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(26, 26, 26),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.22,
        metalness: 0.55,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
      })
    );
    cube.position.y = 14;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(28, 28, 28),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, wireframe: true, transparent: true, opacity: 0.55 })
    );
    frame.position.y = 14;
    g.add(cube, frame);
  } else if (kind === 'battery') {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 11, 28, 16),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        roughness: 0.25,
        metalness: 0.5,
        emissive: 0x059669,
        emissiveIntensity: 0.45,
      })
    );
    cyl.position.y = 14;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 5, 5, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.7 })
    );
    cap.position.y = 30;
    g.add(cyl, cap);
  } else {
    const oct = new THREE.Mesh(
      new THREE.OctahedronGeometry(16, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.18,
        metalness: 0.72,
        emissive: 0xd97706,
        emissiveIntensity: 0.42,
      })
    );
    oct.position.y = 16;
    g.add(oct);
  }
  return g;
}

function spawnCollectiblesWave() {
  clearCollectibles();
  if (!arenaGroup) return;

  const presets: Array<{ xMj: number; yMj: number; kind: ArenaCollectibleItem['kind'] }> = [
    {
      xMj: -0.22 + (Math.random() - 0.5) * 0.12,
      yMj: -0.05 + (Math.random() - 0.5) * 0.16,
      kind: 'cube',
    },
    {
      xMj: 0.16 + (Math.random() - 0.5) * 0.12,
      yMj: 0.26 + (Math.random() - 0.5) * 0.16,
      kind: 'battery',
    },
    {
      xMj: -0.08 + (Math.random() - 0.5) * 0.12,
      yMj: 0.44 + (Math.random() - 0.5) * 0.1,
      kind: 'core',
    },
  ];

  presets.forEach((p, idx) => {
    const itemGroup = new THREE.Group();
    itemGroup.position.set(p.yMj * MICRODUCK_METERS_TO_PX, 0, p.xMj * MICRODUCK_METERS_TO_PX);

    const propGroup = buildCollectibleProp(p.kind);
    itemGroup.add(propGroup);

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(18, 25, 24),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 2.1;
    itemGroup.add(ringMesh);

    arenaGroup!.add(itemGroup);
    collectibles.push({
      id: idx + 1,
      kind: p.kind,
      xMj: p.xMj,
      yMj: p.yMj,
      carrying: false,
      collected: false,
      collectAnim: 0,
      group: itemGroup,
      propGroup,
      ringMesh,
    });
  });

  activeItemIdx = 0;
  currentItemPicked = false;
  itemsCollectedCount = 0;
}

function spawnFreshArenaBall() {
  const bx = (Math.random() - 0.5) * 0.34; // [-0.17, +0.17] m
  const by = 0.05 + Math.random() * 0.24; // [+0.05, +0.29] m
  activeKickSide = bx > 0.02 ? 'left' : bx < -0.02 ? 'right' : activeKickSide === 'right' ? 'left' : 'right';
  setRlBallWorldPose(bx, by, BALL_RADIUS, 0, 0, 0);
  goalScoredThisShot = false;
}

function disposeArenaStage() {
  clearCollectibles();
  if (arenaGroup) {
    scene.remove(arenaGroup);
    arenaGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
  arenaGroup = null;
  soccerGroup = null;
  pickGroup = null;
  stepGroup = null;
  goalPostMats = [];
  floorPulseRings.length = 0;
}

function ensureHudElement() {
  // Arena floating HUD bar intentionally disabled
}

function syncHudDisplay() {
  // Arena floating HUD bar intentionally disabled
}

function notifyHudChanged() {
  window.dispatchEvent(new CustomEvent('rl-arena-hud-changed'));
}

export function startRlArena3d(
  mode: RlArenaMode,
  options?: { autoRoam?: boolean }
): boolean {
  if (
    appState.builtinModelType !== 'microduck' ||
    !appState.microduckRlMode ||
    !isMicroDuckRlReady()
  ) {
    return false;
  }

  // Stop conflicting full-screen desktop stages
  if (isWaterPoolActive()) {
    triggerStopSwimming(false);
  }
  cancelWindowSwing();
  appState.activeWindowTask = null;
  appState.attachedWindowHwnd = null;
  appState.attachedLedgeOffsetY = 0;
  appState.velX = 0;
  appState.velY = 0;
  appState.setState('IDLE');

  const alreadyOpen = arenaActive && arenaGroup !== null;
  arenaMode = mode;
  autoRoamSession = options?.autoRoam ?? false;
  phaseTimer = 0;
  sessionElapsed = 0;
  roundsCompleted = 0;

  if (!alreadyOpen) {
    buildArenaStage();
    // Place robot cleanly on left side of arena facing +Y_mj (Screen RIGHT)
    setRlArenaMode(true);
    resetMicroDuckRlAtPose(0, -0.34, Math.PI * 0.5, false);
  } else {
    setRlArenaMode(true);
    computeArenaCenter();
    if (arenaGroup) {
      arenaGroup.position.set(arenaCenterX, -arenaCenterY, 0);
      arenaGroup.scale.setScalar((appState.modelScale || 1.0) * ARENA_WORLD_SCALE);
    }
  }

  if (soccerGroup) soccerGroup.visible = mode === 'ball_kick';
  if (pickGroup) pickGroup.visible = mode === 'ground_pick';
  if (stepGroup) stepGroup.visible = mode === 'step_up';

  setRlStepPlatformPose(
    mode === 'step_up',
    STEP_CENTER_X_MJ,
    STEP_CENTER_Y_MJ,
    STEP_HEIGHT_M * 0.5
  );

  if (mode === 'ball_kick') {
    clearCollectibles();
    goalsScored = alreadyOpen ? goalsScored : 0;
    spawnFreshArenaBall();
    ballKickPhase = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở sân bóng 3D MuJoCo! Vịt đang di chuyển 3D tới chọn góc sút vào khung thành!');
  } else if (mode === 'ground_pick') {
    hideRlBall();
    spawnCollectiblesWave();
    groundPickStage = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở sàn 3D gắp đồ! Vịt đang đi lại trên sàn để nhặt từng vật phẩm!');
  } else {
    hideRlBall();
    clearCollectibles();
    stepsClimbed = alreadyOpen ? stepsClimbed : 0;
    void preloadRlPolicy('step_up');
    resetMicroDuckRlAtPose(0, -0.32, Math.PI * 0.5, false);
    stepUpStage = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở bậc thềm 3D cao 25mm! Vịt đang tiến lại mép bậc để bước lên...');
  }

  arenaActive = true;
  appState.rlManualOverrideTimer = 600;
  appState.activeRlPolicy = getActiveRlPolicy();

  ensureHudElement();
  syncHudDisplay();
  notifyHudChanged();

  const floorScreen = projectMjToScreen(0, 0, 0.04);
  spawnShockwave(floorScreen.x, floorScreen.y, mode === 'ball_kick' ? 0x34d399 : 0x38bdf8);
  return true;
}

export function stopRlArena3d(announce = false) {
  if (!arenaActive && !arenaGroup) return;

  arenaActive = false;
  autoRoamSession = false;
  setRealMicroDuckJawOverride(null);
  setRlStepPlatformPose(false);
  setRlArenaMode(false);
  disposeArenaStage();

  appState.posZ = 0;
  appState.swimDepthScale = 1.0;
  appState.posY = getDesktopFloorY();
  appState.facingAngle = 0;
  appState.rlManualOverrideTimer = 0;
  appState.setState('IDLE');

  if (isMicroDuckRlReady()) {
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, bodyX: 0, bodyY: 0, bodyZ: 0, bodyRoll: 0, bodyPitch: 0, bodyYaw: 0 });
  }
  appState.activeRlPolicy = 'stand';
  notifyHudChanged();

  if (announce) {
    arenaSpeak('[RL-ARENA] Đã đóng không gian 3D, MicroDuck quay về mặt bàn Desktop.');
  }
}

function selectNextCollectible(rx: number, ry: number): ArenaCollectibleItem | null {
  let best: ArenaCollectibleItem | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < collectibles.length; i++) {
    const it = collectibles[i];
    if (it.collected) continue;
    const d = Math.hypot(it.xMj - rx, it.yMj - ry);
    if (d < bestDist) {
      bestDist = d;
      best = it;
      activeItemIdx = i;
    }
  }
  return best;
}

function updateCollectiblesVisuals(delta: number, elapsed: number) {
  const padX = DROP_PAD_Y_MJ * MICRODUCK_METERS_TO_PX;
  const padZ = DROP_PAD_X_MJ * MICRODUCK_METERS_TO_PX;

  for (let i = 0; i < collectibles.length; i++) {
    const it = collectibles[i];
    if (it.carrying && arenaGroup) {
      if (getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
        arenaGroup.updateWorldMatrix(true, false);
        tmpMouthLocal.copy(tmpMouthWorld);
        arenaGroup.worldToLocal(tmpMouthLocal);
        it.group.position.set(tmpMouthLocal.x, tmpMouthLocal.y - 11, tmpMouthLocal.z);
      }
      it.propGroup.rotation.y = elapsed * 1.4;
      it.propGroup.position.y = 0;
      it.propGroup.scale.setScalar(0.72);
      it.ringMesh.visible = false;
    } else if (!it.collected) {
      it.propGroup.rotation.y = elapsed * 2.1 + i * 1.3;
      it.propGroup.position.y = Math.sin(elapsed * 3.4 + i) * 4.5;
      const isTarget = i === activeItemIdx && arenaMode === 'ground_pick';
      const ringScale = isTarget ? 1.0 + Math.sin(elapsed * 7.0) * 0.16 : 0.88;
      it.ringMesh.scale.setScalar(ringScale);
      (it.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(isTarget ? 0xfbbf24 : 0x34d399);
      (it.ringMesh.material as THREE.MeshBasicMaterial).opacity = isTarget ? 0.9 : 0.45;
    } else if (it.collectAnim < 1) {
      it.collectAnim = Math.min(1, it.collectAnim + delta * 2.4);
      const t = it.collectAnim;
      const ease = 1 - Math.pow(1 - t, 3);
      const slotAngle = (i / Math.max(1, collectibles.length)) * Math.PI * 2;
      const destX = padX + Math.cos(slotAngle) * 18;
      const destZ = padZ + Math.sin(slotAngle) * 18;
      const sx = it.dropStartPos ? it.dropStartPos.x : it.yMj * MICRODUCK_METERS_TO_PX;
      const sy = it.dropStartPos ? it.dropStartPos.y : 20;
      const sz = it.dropStartPos ? it.dropStartPos.z : it.xMj * MICRODUCK_METERS_TO_PX;
      const curX = THREE.MathUtils.lerp(sx, destX, ease);
      const curZ = THREE.MathUtils.lerp(sz, destZ, ease);
      const curY = THREE.MathUtils.lerp(sy, 6, ease) + Math.sin(t * Math.PI) * 18;
      it.group.position.set(curX, curY, curZ);
      it.propGroup.scale.setScalar(THREE.MathUtils.lerp(0.72, 0.66, ease));
      it.ringMesh.visible = false;
    }
  }
}

export function updateRlArena3d(
  frame: MicroDuckRlFrame,
  delta: number,
  elapsed: number
) {
  if (!arenaActive || !arenaGroup) return;

  phaseTimer += delta;
  sessionElapsed += delta;
  appState.rlManualOverrideTimer = 600;

  // Keep arena centered smoothly if viewport resized
  arenaGroup.position.set(arenaCenterX, -arenaCenterY, 0);
  arenaGroup.scale.setScalar((appState.modelScale || 1.0) * ARENA_WORLD_SCALE);

  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const ryaw = frame.rootYawMj;
  const ball = getRlBallState();

  // Keep robot projected in exact 3D lockstep with arenaGroup
  const s = getEffectiveScalePxPerM();
  appState.posX = arenaCenterX + ry * s;
  appState.posY = arenaCenterY + rx * s * Math.sin(ARENA_TILT_X);
  appState.posZ = rx * s * Math.cos(ARENA_TILT_X);
  appState.swimDepthScale = ARENA_WORLD_SCALE;
  appState.facingAngle = 0;

  // Pulse floor pad rings & goal flash
  for (const r of floorPulseRings) {
    r.scale.setScalar(1 + Math.sin(elapsed * 4.5) * 0.08);
  }
  if (goalFlashTimer > 0) {
    goalFlashTimer = Math.max(0, goalFlashTimer - delta);
    const gPulse = Math.sin(goalFlashTimer * 22) * 0.5 + 0.5;
    for (const gm of goalPostMats) {
      gm.emissive.setHex(goalFlashTimer > 0.05 ? 0xfacc15 : 0x1e293b);
      gm.emissiveIntensity = goalFlashTimer > 0.05 ? 0.55 + gPulse * 0.45 : 0.25;
    }
  }

  if (arenaMode === 'ball_kick') {

    if (ballKickPhase === 'APPROACH') {
      // Aim through the ball toward the center of the 3D goal using the selected foot pocket
      const kickOffY = activeKickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
      const aimYaw = Math.atan2(ARENA_GOAL_Y - ball.y, 0 - ball.x);
      const desiredRx = THREE.MathUtils.clamp(
        ball.x - Math.cos(aimYaw) * BALL_OFFSET_X + Math.sin(aimYaw) * kickOffY,
        -ARENA_HALF_X + 0.08,
        ARENA_HALF_X - 0.08
      );
      const desiredRy = THREE.MathUtils.clamp(
        ball.y - Math.sin(aimYaw) * BALL_OFFSET_X - Math.cos(aimYaw) * kickOffY,
        -ARENA_HALF_Y + 0.08,
        ARENA_GOAL_Y - 0.12
      );

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx,
        vy: steer.vy,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(ball.y - ry, ball.x - rx) - ryaw) * 0.7, -0.45, 0.45),
        headPitch: 0.22,
        neckPitch: -0.05,
        bodyZ: 0,
        bodyPitch: 0,
        bodyRoll: 0,
      });

      if (steer.arrived || phaseTimer > 6.5) {
        // Ensure ball is in the exact chosen foot pocket so kick connects cleanly
        const pocketX = rx + Math.cos(ryaw) * BALL_OFFSET_X - Math.sin(ryaw) * kickOffY;
        const pocketY = ry + Math.sin(ryaw) * BALL_OFFSET_X + Math.cos(ryaw) * kickOffY;
        if (Math.hypot(ball.x - pocketX, ball.y - pocketY) > 0.045) {
          setRlBallWorldPose(pocketX, pocketY, BALL_RADIUS, 0, 0, 0);
        }
        ballKickPhase = 'KICK';
        phaseTimer = 0;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.18, headYaw: 0 });
        setRlPolicy(activeKickSide === 'left' ? 'ball_kick_left' : 'ball_kick', {
          preserveBallPos: true,
          autoReturnPolicy: null,
          durationSec: 0,
        });
        playWhooshSound(appState.posX);
      }
    } else if (ballKickPhase === 'KICK') {
      if (phaseTimer > 1.85) {
        ballKickPhase = 'WATCH_BALL';
        phaseTimer = 0;
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
      }
    } else if (ballKickPhase === 'WATCH_BALL') {
      // Bounce ball off arena walls & detect goal
      let bx = ball.x;
      let by = ball.y;
      let bvx = ball.vx;
      let bvy = ball.vy;
      let touchedWall = false;

      if (!goalScoredThisShot && by >= ARENA_GOAL_Y - 0.015 && Math.abs(bx) <= ARENA_GOAL_HALF_W) {
        goalScoredThisShot = true;
        goalsScored++;
        goalFlashTimer = 1.6;
        const goalScreen = projectMjToScreen(0, ARENA_GOAL_Y + 0.04, 0.1);
        spawnParticles(goalScreen.x, goalScreen.y, 18, 0xfacc15);
        spawnShockwave(goalScreen.x, goalScreen.y, 0x34d399);
        playSuccessChimeSound(goalScreen.x);
        appState.setExpression('happy', 3.0);
        appState.changeMood(8);
        arenaSpeak(`[RL-ARENA] VÀO!! Bàn thắng thứ ${goalsScored} trên sân 3D MuJoCo!`);
        syncHudDisplay();
      }

      if (goalScoredThisShot) {
        if (by > ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS) {
          by = ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS;
          bvy = -Math.abs(bvy) * 0.35;
          touchedWall = true;
        }
        if (Math.abs(bx) > ARENA_GOAL_HALF_W - BALL_RADIUS) {
          bx = Math.sign(bx) * (ARENA_GOAL_HALF_W - BALL_RADIUS);
          bvx = -bvx * 0.45;
          touchedWall = true;
        }
      } else {
        if (bx > ARENA_HALF_X - BALL_RADIUS) {
          bx = ARENA_HALF_X - BALL_RADIUS;
          bvx = -Math.abs(bvx) * 0.65;
          touchedWall = true;
        } else if (bx < -ARENA_HALF_X + BALL_RADIUS) {
          bx = -ARENA_HALF_X + BALL_RADIUS;
          bvx = Math.abs(bvx) * 0.65;
          touchedWall = true;
        }
        if (by < -ARENA_HALF_Y + BALL_RADIUS) {
          by = -ARENA_HALF_Y + BALL_RADIUS;
          bvy = Math.abs(bvy) * 0.65;
          touchedWall = true;
        } else if (by > ARENA_HALF_Y - BALL_RADIUS) {
          by = ARENA_HALF_Y - BALL_RADIUS;
          bvy = -Math.abs(bvy) * 0.65;
          touchedWall = true;
        }
      }
      if (touchedWall) {
        setRlBallWorldPose(bx, by, Math.max(BALL_RADIUS, ball.z), bvx, bvy, ball.vz * 0.8);
      }

      const waitLimit = goalScoredThisShot ? 1.55 : 2.35;
      if (phaseTimer > waitLimit) {
        roundsCompleted++;
        if (autoRoamSession && roundsCompleted >= 2) {
          stopRlArena3d(false);
          return;
        }
        spawnFreshArenaBall();
        ballKickPhase = 'APPROACH';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
    }
  } else if (arenaMode === 'ground_pick') {
    // Ground-Pick 3D Mode
    updateCollectiblesVisuals(delta, elapsed);

    const targetItem =
      collectibles[activeItemIdx] && !collectibles[activeItemIdx].collected
        ? collectibles[activeItemIdx]
        : selectNextCollectible(rx, ry);

    if (groundPickStage === 'APPROACH') {
      setRealMicroDuckJawOverride(null);
      if (!targetItem) {
        roundsCompleted++;
        if (autoRoamSession) {
          stopRlArena3d(false);
          return;
        }
        spawnCollectiblesWave();
        syncHudDisplay();
        phaseTimer = 0;
        return;
      }

      const aimYaw = Math.atan2(targetItem.yMj - ry, targetItem.xMj - rx);
      const standDist = 0.095;
      const desiredRx = THREE.MathUtils.clamp(
        targetItem.xMj - Math.cos(aimYaw) * standDist,
        -ARENA_HALF_X + 0.08,
        ARENA_HALF_X - 0.08
      );
      const desiredRy = THREE.MathUtils.clamp(
        targetItem.yMj - Math.sin(aimYaw) * standDist,
        -ARENA_HALF_Y + 0.08,
        ARENA_HALF_Y - 0.08
      );

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx,
        vy: steer.vy,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(aimYaw - ryaw) * 0.7, -0.45, 0.45),
        headPitch: 0.25,
        neckPitch: -0.05,
        bodyZ: 0,
        bodyPitch: 0,
        bodyRoll: 0,
      });

      if (steer.arrived || phaseTimer > 6.5) {
        groundPickStage = 'PICK';
        phaseTimer = 0;
        currentItemPicked = false;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.28, headYaw: 0 });
        setRlPolicy('ground_pick', { autoReturnPolicy: null, durationSec: 0 });
      }
    } else if (groundPickStage === 'PICK') {
      const pickPhase = getRlGroundPickPhase();
      if (!currentItemPicked) {
        // Pha cúi xuống: há mỏ dần sẵn sàng gắp vật phẩm
        const openProgress = THREE.MathUtils.clamp((pickPhase - 0.04) / 0.22, 0, 1);
        setRealMicroDuckJawOverride(THREE.MathUtils.lerp(0.08, 0.44, openProgress));
      } else {
        // Đã gắp trúng: ngậm chặt vật phẩm giữa hàm trên và hàm dưới
        setRealMicroDuckJawOverride(0.14);
      }

      if (!currentItemPicked && (pickPhase >= 0.28 || phaseTimer >= 1.15)) {
        currentItemPicked = true;
        if (targetItem && !targetItem.collected) {
          targetItem.carrying = true;
          const scr = projectMjToScreen(targetItem.xMj, targetItem.yMj, 0.05);
          spawnParticles(scr.x, scr.y, 10, 0x38bdf8);
          appState.setExpression('happy', 2.0);
        }
      }
      if (getActiveRlPolicy() === 'stand' || phaseTimer > 2.75) {
        if (targetItem && targetItem.carrying) {
          groundPickStage = 'CARRY_TO_PAD';
          phaseTimer = 0;
          setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
        } else {
          setRealMicroDuckJawOverride(null);
          groundPickStage = 'RECOVER';
          phaseTimer = 0;
          setRlPolicy('stand');
          setRlCommand({ vx: 0, vy: 0, wz: 0 });
        }
      }
    } else if (groundPickStage === 'CARRY_TO_PAD') {
      // Đứng dậy và đi mang vật phẩm ngậm trong mỏ về ô thu gom DROP_PAD
      setRealMicroDuckJawOverride(0.14);
      const aimPadYaw = Math.atan2(DROP_PAD_Y_MJ - ry, DROP_PAD_X_MJ - rx);
      const padStandDist = 0.085;
      const desiredPadX = THREE.MathUtils.clamp(
        DROP_PAD_X_MJ - Math.cos(aimPadYaw) * padStandDist,
        -ARENA_HALF_X + 0.08,
        ARENA_HALF_X - 0.08
      );
      const desiredPadY = THREE.MathUtils.clamp(
        DROP_PAD_Y_MJ - Math.sin(aimPadYaw) * padStandDist,
        -ARENA_HALF_Y + 0.08,
        ARENA_HALF_Y - 0.08
      );

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredPadX, desiredPadY, aimPadYaw);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx * 0.92,
        vy: steer.vy * 0.92,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(aimPadYaw - ryaw) * 0.6, -0.35, 0.35),
        headPitch: 0.14,
        neckPitch: -0.02,
        bodyZ: 0,
        bodyPitch: 0,
        bodyRoll: 0,
      });

      if (steer.arrived || phaseTimer > 7.5) {
        groundPickStage = 'DROP';
        phaseTimer = 0;
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.24, headYaw: 0 });
      }
    } else if (groundPickStage === 'DROP') {
      // Há mỏ thả vật phẩm xuống ô thu gom
      setRealMicroDuckJawOverride(phaseTimer < 0.45 ? 0.46 : 0.04);
      if (targetItem && targetItem.carrying && phaseTimer >= 0.2) {
        targetItem.carrying = false;
        targetItem.dropStartPos = targetItem.group.position.clone();
        targetItem.collected = true;
        targetItem.collectAnim = 0.01;
        itemsCollectedCount++;
        const padScr = projectMjToScreen(DROP_PAD_X_MJ, DROP_PAD_Y_MJ, 0.06);
        spawnParticles(padScr.x, padScr.y, 14, 0x34d399);
        playSuccessChimeSound(padScr.x);
        playDuckQuackSound(appState.posX);
        appState.setExpression('happy', 2.4);
        appState.changeMood(5);
        syncHudDisplay();
      }
      if (phaseTimer >= 0.65) {
        setRealMicroDuckJawOverride(null);
        groundPickStage = 'RECOVER';
        phaseTimer = 0;
      }
    } else if (groundPickStage === 'RECOVER') {
      setRealMicroDuckJawOverride(null);
      if (phaseTimer > 0.35) {
        const nextItem = selectNextCollectible(rx, ry);
        if (!nextItem) {
          const padScr = projectMjToScreen(DROP_PAD_X_MJ, DROP_PAD_Y_MJ, 0.06);
          spawnParticles(padScr.x, padScr.y, 18, 0xfbbf24);
          arenaSpeak('[RL-ARENA] Đã gắp bằng mỏ và mang đủ 3 vật phẩm về ô thu gom 3D!');
          roundsCompleted++;
          if (autoRoamSession) {
            stopRlArena3d(false);
            return;
          }
          spawnCollectiblesWave();
          syncHudDisplay();
        }
        groundPickStage = 'APPROACH';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
    }
  } else {
    // Step-Up 25mm 3D Mode
    if (stepUpStage === 'APPROACH') {
      const targetRy = STEP_FRONT_EDGE_Y_MJ - 0.12;
      const steer = computeArenaSteeringCmd(rx, ry, ryaw, 0, targetRy, Math.PI * 0.5);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx,
        vy: steer.vy,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.PI * 0.5 - ryaw) * 0.7, -0.4, 0.4),
        headPitch: 0.24,
        neckPitch: -0.04,
      });
      const distToEdge = STEP_FRONT_EDGE_Y_MJ - ry;
      const yawErr = Math.abs(wrapPi(Math.PI * 0.5 - ryaw));
      const alignedForStep =
        distToEdge >= 0.095 &&
        distToEdge <= 0.138 &&
        Math.abs(rx) < 0.055 &&
        yawErr < 0.16;
      if ((alignedForStep && phaseTimer > 0.35) || phaseTimer > 5.5) {
        if (!alignedForStep) {
          resetMicroDuckRlAtPose(0, targetRy, Math.PI * 0.5, false);
        }
        stepUpStage = 'CLIMB';
        phaseTimer = 0;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headYaw: 0, headPitch: 0, neckPitch: 0 });
        setRlPolicy('step_up', { autoReturnPolicy: null, durationSec: 0 });
      }
    } else if (stepUpStage === 'CLIMB') {
      const onStep = ry > STEP_FRONT_EDGE_Y_MJ + 0.12 && frame.rootZMj > 0.136 && frame.isStandingUpright;
      if ((onStep && phaseTimer > 0.55) || phaseTimer > 2.2) {
        stepUpStage = 'CELEBRATE';
        phaseTimer = 0;
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
        if (onStep || (ry > STEP_FRONT_EDGE_Y_MJ + 0.08 && frame.rootZMj > 0.132)) {
          stepsClimbed++;
          const scr = projectMjToScreen(rx, ry, STEP_HEIGHT_M + 0.08);
          spawnParticles(scr.x, scr.y, 16, 0xfbbf24);
          spawnShockwave(scr.x, scr.y, 0x38bdf8);
          playSuccessChimeSound(scr.x);
          appState.setExpression('happy', 3.0);
          appState.changeMood(6);
          arenaSpeak(`[RL-ARENA] MicroDuck đã bước lên bậc thềm 25mm thành công (lần ${stepsClimbed})!`);
          syncHudDisplay();
        } else {
          arenaSpeak('[RL-ARENA] Vịt chuẩn bị căn góc bước lại lên bậc 25mm...');
        }
      }
    } else if (stepUpStage === 'CELEBRATE') {
      if (phaseTimer > 0.35) {
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
      }
      if (phaseTimer > 2.1) {
        roundsCompleted++;
        if (autoRoamSession && roundsCompleted >= 2) {
          stopRlArena3d(false);
          return;
        }
        stepUpStage = 'DESCEND';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
    } else if (stepUpStage === 'DESCEND') {
      const steer = computeArenaSteeringCmd(rx, ry, ryaw, 0, -0.32, Math.PI * 0.5);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({ vx: steer.vx, vy: steer.vy, wz: steer.wz });
      if ((steer.dist < 0.1 && Math.abs(wrapPi(Math.PI * 0.5 - ryaw)) < 0.35) || phaseTimer > 5.5) {
        if (phaseTimer > 5.5 || !frame.isStandingUpright) {
          resetMicroDuckRlAtPose(0, -0.32, Math.PI * 0.5, false);
        }
        stepUpStage = 'APPROACH';
        phaseTimer = 0;
      }
    }
  }

  // Keep HUD aligned if needed and drain stamina mildly
  appState.activeRlPolicy = getActiveRlPolicy();
  appState.changeEnergy(-0.4 * delta);
  appState.changeHunger(-0.25 * delta);
  if (sessionElapsed > 0.25) {
    syncHudDisplay();
  }
}
