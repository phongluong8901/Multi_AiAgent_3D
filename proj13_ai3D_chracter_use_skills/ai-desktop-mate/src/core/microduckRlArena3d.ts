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
  applyExternalImpulse,
  getActiveRlPolicy,
  getMicroDuckImuReading,
  getMicroDuckTrunkVelocity,
  getRlBallState,
  getRlGroundPickPhase,
  hideRlBall,
  isMicroDuckFallenOrStandingUp,
  isMicroDuckRlReady,
  nudgeMicroDuckPosition,
  preloadRlPolicy,
  resetMicroDuckRlAtPose,
  setRlArenaBounds,
  setRlArenaMode,
  setRlBallWorldPose,
  setRlCommand,
  setRlPolicy,
  setRlStepPlatformPose,
  type MicroDuckRlFrame,
} from '../physics/microduckRlEngine';
import {
  AMCLParticleFilter,
  ActiveGazeController,
  CommandSmoother,
  LoopClosureManager,
  MicroDuckSlamNav,
  NoisyOdometry,
  PushRecoveryController,
  SLAM_COLS,
  SLAM_HALF_X,
  SLAM_HALF_Y,
  SLAM_NUM_RAYS,
  SLAM_RES,
  SLAM_ROWS,
  SLAM_FOV_RAD,
  SLAM_CAM_RANGE,
  createDynamicObstacleForPreset,
  gridToWorld,
  icpScanMatching2d,
  parseSlamMissionCommand,
  stepDynamicObstacle,
  worldToGrid,
  type SlamCameraFrame,
  type SlamControlMode,
  type SlamDynamicObstacle,
  type SlamFoodItem,
  type SlamFoodKind,
  type SlamLidarRay,
  type SlamMissionStep,
  type SlamPoint2D,
  type SlamPose2D,
  type SlamPresetId,
  type SlamSnapshot,
} from '../physics/microduckSlamNav';
import { isWaterPoolActive, triggerStopSwimming } from './waterPool';
import { cancelWindowSwing } from '../physics/windowSwing';
import {
  getRealMicroDuckFootWorldPos,
  getRealMicroDuckMouthTipWorldPos,
  setRealMicroDuckJawOverride,
} from '../characters/microduck/microduckRealModel';

export type RlArenaMode =
  | 'ball_kick'
  | 'ground_pick'
  | 'step_up'
  | 'slam_foraging'
  | 'roller_rink';

type BallKickPhase = 'APPROACH' | 'KICK' | 'WATCH_BALL';
type GroundPickStage = 'APPROACH' | 'PICK' | 'CARRY_TO_PAD' | 'DROP' | 'RECOVER';
type StepUpStage = 'APPROACH' | 'SETTLE' | 'CLIMB' | 'CELEBRATE' | 'DESCEND';
type RollerRinkStage = 'SLALOM' | 'LIMBO_APPROACH' | 'LIMBO_CROUCH';
type SlamForagingStage =
  | 'EXPLORE_OR_SEEK'
  | 'APPROACH_FOOD'
  | 'PICK_EAT'
  | 'CARRY_TO_DOCK'
  | 'DROP_AT_DOCK'
  | 'GO_DOCK'
  | 'DOCK_CHARGING'
  | 'STUCK_RECOVER'
  | 'IDLE_DONE';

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
  shadowMesh: THREE.Mesh;
}

const tmpMouthWorld = new THREE.Vector3();
const tmpMouthLocal = new THREE.Vector3();
const tmpFootWorld = new THREE.Vector3();
const tmpFootLocal = new THREE.Vector3();

// Shared 3D perspective constants (must match avatarGroup tilt & depth scale)
export const ARENA_TILT_X = 0.44; // ~25.2 deg downward diorama view
export const ARENA_WORLD_SCALE = 0.84;
const SLAM_WORLD_SCALE = 0.38;
const ROLLER_RINK_HALF_X = 0.44;
const ROLLER_RINK_HALF_Y = 1.24; // ~2.48m long skating track across the desktop

function getActiveWorldScale(): number {
  if (arenaMode === 'slam_foraging') return SLAM_WORLD_SCALE;
  if (arenaMode === 'roller_rink') {
    const modelScale = appState.modelScale || 1.0;
    const availW = Math.max(480, appState.W - 72);
    const fitScale = availW / (ROLLER_RINK_HALF_Y * 2.12 * MICRODUCK_METERS_TO_PX * modelScale);
    return THREE.MathUtils.clamp(fitScale, 0.46, 0.78);
  }
  return ARENA_WORLD_SCALE;
}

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
let rollerRinkStage: RollerRinkStage = 'SLALOM';
let stepFallTimer = 0;
let stepLaneIdx = 0;
let stepSuccessFlashTimer = 0;
let stepDescendLanded = false;
const STEP_LANES_X_MJ: ReadonlyArray<number> = [0, -0.10, 0.10];
let rollerFallTimer = 0;
let rollerWaypointIdx = 0;
let rollerLapsCompleted = 0;
let rollerLimboClearedThisLap = false;
let rollerLimboFlashTimer = 0;
let rollerSparkCooldown = 0;
let phaseTimer = 0;
let sessionElapsed = 0;
let roundsCompleted = 0;
let goalsScored = 0;
let reboundShotsThisRound = 0;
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
let stepBeaconMats: THREE.MeshStandardMaterial[] = [];
let stepLandingRingMesh: THREE.Mesh | null = null;
let rollerRinkGroup: THREE.Group | null = null;
let goalBackNetMesh: THREE.Mesh | null = null;
let goalBackNetBaseX = 0;
let ballShadowMesh: THREE.Mesh | null = null;
let ballTrailLine: THREE.Line | null = null;
let ballTrailPositions: Float32Array | null = null;
const ballTrailPts: Array<{ x: number; y: number; z: number }> = [];
const BALL_TRAIL_MAX = 20;

let rollerLimboBarMat: THREE.MeshStandardMaterial | null = null;
let leftSkateTrailLine: THREE.Line | null = null;
let rightSkateTrailLine: THREE.Line | null = null;
let leftSkateTrailPositions: Float32Array | null = null;
let rightSkateTrailPositions: Float32Array | null = null;
const leftSkateTrailPts: Array<{ x: number; y: number; z: number }> = [];
const rightSkateTrailPts: Array<{ x: number; y: number; z: number }> = [];
const SKATE_TRAIL_MAX = 44;

// Long Roller / Ice Rink S-curve 6-cone slalom & Limbo Bar runway (MuJoCo meters)
const ROLLER_SLALOM_CONES: ReadonlyArray<{ xMj: number; yMj: number }> = [
  { xMj: -0.24, yMj: -0.84 },
  { xMj: 0.02, yMj: -0.50 },
  { xMj: -0.24, yMj: -0.16 },
  { xMj: 0.02, yMj: 0.18 },
  { xMj: -0.24, yMj: 0.52 },
  { xMj: 0.02, yMj: 0.84 },
];
const ROLLER_LIMBO_X_MJ = 0.24;
const ROLLER_LIMBO_Y_MJ = 0.0;
const ROLLER_LIMBO_HEIGHT_M = 0.155;
const ROLLER_SLALOM_WAYPOINTS: ReadonlyArray<{ xMj: number; yMj: number }> = [
  { xMj: -0.30, yMj: -0.96 },
  { xMj: -0.08, yMj: -0.68 },
  { xMj: -0.32, yMj: -0.34 },
  { xMj: -0.08, yMj: 0.0 },
  { xMj: -0.32, yMj: 0.34 },
  { xMj: -0.08, yMj: 0.68 },
  { xMj: -0.20, yMj: 1.02 },
  { xMj: 0.22, yMj: 1.02 },
  { xMj: ROLLER_LIMBO_X_MJ, yMj: 0.62 },
  { xMj: ROLLER_LIMBO_X_MJ, yMj: 0.34 },
];
let slamGroup: THREE.Group | null = null;
let slamWallsGroup: THREE.Group | null = null;
let slamKeepOutGroup: THREE.Group | null = null;
let slamDockGroup: THREE.Group | null = null;
let slamDynObsGroup: THREE.Group | null = null;
let slamFoodsGroup: THREE.Group | null = null;
let slamLidarLines: THREE.LineSegments | null = null;
let slamLidarPositions: Float32Array | null = null;
let slamPathLine: THREE.Line | null = null;
let slamPathPositions: Float32Array | null = null;
let slamFovLine: THREE.Line | null = null;
let slamFovPositions: Float32Array | null = null;

const SLAM_MAX_PATH_VERTS = 128;
const slamNav = new MicroDuckSlamNav('u_maze');
const slamCmdSmoother = new CommandSmoother(0.38, 0.06, 0.28);
const slamGazeCtrl = new ActiveGazeController(0.52, 0.32);
const slamPushCtrl = new PushRecoveryController();
const slamOdom = new NoisyOdometry(slamNav.spawnPose);
const slamLoopMgr = new LoopClosureManager();
const slamAmcl = new AMCLParticleFilter(220);

let slamStage: SlamForagingStage = 'EXPLORE_OR_SEEK';
let slamResumeStageAfterStuck: SlamForagingStage = 'EXPLORE_OR_SEEK';
let slamControlMode: SlamControlMode = 'auto_forage';
let slamPaused = false;
let slamSimToReal = false;
let slamCarryToDock = false;
let slamDynObsEnabled = true;
let slamScore = 0;
let slamBatteryPct = 100;
let slamTargetFoodId: number | null = null;
let slamCarryingFoodId: number | null = null;
let slamWallsSyncedVersion = -1;
let slamKeepOutSyncedVersion = -1;
let slamFoodsSyncedVersion = -1;
let slamScanAccumSec = 0;
let slamPlanAccumSec = 0;
let slamAmclDisplayTimer = 0;
let slamStuckTimer = 0;
let slamStuckRefPos: SlamPoint2D = { xMj: 0, yMj: 0 };
let slamIcpErrorCm = 0;
let slamDriftCm = 0;
let slamPushRecoveryActive = false;
let slamPushTestBoostTimer = 0;
let slamWallImpactCooldown = 0;
let slamDynImpactCooldown = 0;
let slamCustomGoal: SlamPoint2D | null = null;
let slamTeleopInput: { vx: number; vy: number; wz: number } = { vx: 0, vy: 0, wz: 0 };
let slamDynObs: SlamDynamicObstacle = createDynamicObstacleForPreset('u_maze');
let slamMissionQueue: SlamMissionStep[] = [];
let slamEventLog: string[] = [];
let slamTrail: SlamPoint2D[] = [];
let slamAmclParticles: SlamPose2D[] = [];
let slamLastLidarRays: SlamLidarRay[] = [];
let slamLastAstarPath: SlamPoint2D[] = [];
let slamLastDwaTraj: SlamPoint2D[] = [];
let slamLastDwaCandidates: SlamPoint2D[][] = [];
let slamLastGoalPos: SlamPoint2D | null = null;
let slamLastGoalKind: 'food' | 'frontier' | 'dock' | 'waypoint' | 'none' = 'none';
let slamLastCmd: { vx: number; vy: number; wz: number } = { vx: 0, vy: 0, wz: 0 };
let slamLastRobotPose: SlamPose2D = { x: 0, y: 0, yaw: 0 };
let slamEstPose: SlamPose2D = { x: 0, y: 0, yaw: 0 };
let slamOdomPose: SlamPose2D = { x: 0, y: 0, yaw: 0 };
let slamLastCameraFrame: SlamCameraFrame = {
  cols: 96,
  wallDists: new Float32Array(96).fill(2.5),
  wallIsKeepOut: new Uint8Array(96),
  detections: [],
};
let slamFoodVisuals: Array<{
  id: number;
  kind: SlamFoodKind;
  group: THREE.Group;
  propGroup: THREE.Group;
  ringMesh: THREE.Mesh;
}> = [];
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
    worldScale: getActiveWorldScale(),
    centerX: arenaCenterX,
    centerY: arenaCenterY,
  };
}

export function getRlArenaHudElement(): HTMLElement | null {
  return hudEl;
}

function getEffectiveScalePxPerM(): number {
  return MICRODUCK_METERS_TO_PX * (appState.modelScale || 1.0) * getActiveWorldScale();
}

function computeArenaCenter() {
  const s = getEffectiveScalePxPerM();
  const halfY =
    arenaMode === 'slam_foraging'
      ? SLAM_HALF_Y + 0.04
      : arenaMode === 'roller_rink'
        ? ROLLER_RINK_HALF_Y + 0.04
        : Math.max(ARENA_HALF_Y, ARENA_GOAL_Y + ARENA_GOAL_DEPTH) + 0.04;
  const halfX =
    arenaMode === 'slam_foraging'
      ? SLAM_HALF_X
      : arenaMode === 'roller_rink'
        ? ROLLER_RINK_HALF_X
        : ARENA_HALF_X;
  const halfSpanX = halfY * s;
  const minCenterX = halfSpanX + 24;
  const maxCenterX = Math.max(minCenterX, appState.W - halfSpanX - 24);
  arenaCenterX = THREE.MathUtils.clamp(appState.posX, minCenterX, maxCenterX);

  const frontDropPx = halfX * s * Math.sin(ARENA_TILT_X);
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
  goalBackNetMesh = backNet;
  goalBackNetBaseX = gd;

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

  // Dynamic ground contact shadow under the 3D soccer ball
  const shadowRadius = BALL_RADIUS * MICRODUCK_METERS_TO_PX * 1.15;
  ballShadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(shadowRadius, 22),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ballShadowMesh.rotation.x = -Math.PI / 2;
  ballShadowMesh.position.set(0, 1.8, 0);
  ballShadowMesh.visible = false;
  sg.add(ballShadowMesh);

  // Pre-allocated 3D ball motion trail line
  ballTrailPositions = new Float32Array(BALL_TRAIL_MAX * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(ballTrailPositions, 3));
  trailGeo.setDrawRange(0, 0);
  ballTrailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.78,
    })
  );
  sg.add(ballTrailLine);
  ballTrailPts.length = 0;

  parent.add(sg);
  soccerGroup = sg;
}

function clearBallTrail() {
  ballTrailPts.length = 0;
  if (ballTrailLine) {
    ballTrailLine.geometry.setDrawRange(0, 0);
  }
}

function clearSkateTrails() {
  leftSkateTrailPts.length = 0;
  rightSkateTrailPts.length = 0;
  if (leftSkateTrailLine) {
    leftSkateTrailLine.geometry.setDrawRange(0, 0);
  }
  if (rightSkateTrailLine) {
    rightSkateTrailLine.geometry.setDrawRange(0, 0);
  }
}

function buildRollerRinkSubgroup(parent: THREE.Group) {
  const rg = new THREE.Group();
  rg.name = 'rl_arena_roller_rink_layer';

  // Pure floating 3D slalom cones & Limbo Bar (no floor backdrop / rink plate)
  // 6 Orange-White Slalom Cones along the long S-curve
  const coneOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.32,
    metalness: 0.15,
    emissive: 0xea580c,
    emissiveIntensity: 0.25,
  });
  const coneWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.1,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.18,
  });
  const coneBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.35,
  });
  for (const c of ROLLER_SLALOM_CONES) {
    const cg = new THREE.Group();
    cg.position.set(c.yMj * MICRODUCK_METERS_TO_PX, 0, c.xMj * MICRODUCK_METERS_TO_PX);

    const base = new THREE.Mesh(new THREE.BoxGeometry(26, 4.5, 26), coneBaseMat);
    base.position.y = 2.25;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(10.5, 42, 16), coneOrangeMat);
    cone.position.y = 23.5;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 8.5, 16), coneWhiteMat);
    stripe.position.y = 24;
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(16, 18),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 1.2;
    cg.add(base, cone, stripe, shadow);
    rg.add(cg);
  }

  // Limbo Bar Archway on the return straight (duck crouches underneath!)
  const limboX = ROLLER_LIMBO_Y_MJ * MICRODUCK_METERS_TO_PX;
  const limboZ = ROLLER_LIMBO_X_MJ * MICRODUCK_METERS_TO_PX;
  const limboH = ROLLER_LIMBO_HEIGHT_M * MICRODUCK_METERS_TO_PX;
  const limboHalfSpanZ = 0.145 * MICRODUCK_METERS_TO_PX;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.55,
  });
  rollerLimboBarMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    roughness: 0.22,
    metalness: 0.35,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.58,
  });

  const limboGroup = new THREE.Group();
  limboGroup.position.set(limboX, 0, limboZ);

  for (const sgn of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, limboH + 14, 12), postMat);
    post.position.set(0, (limboH + 14) * 0.5, sgn * limboHalfSpanZ);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 4, 14), coneBaseMat);
    foot.position.set(0, 2, sgn * limboHalfSpanZ);
    limboGroup.add(post, foot);
  }

  // Horizontal glowing crossbar spanning across Z (width of the skating lane)
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.2, limboHalfSpanZ * 2 + 12, 14),
    rollerLimboBarMat
  );
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, limboH, 0);
  limboGroup.add(bar);

  // Floor target zone indicator beneath the limbo bar
  const limboRing = new THREE.Mesh(
    new THREE.RingGeometry(0.08 * MICRODUCK_METERS_TO_PX, 0.098 * MICRODUCK_METERS_TO_PX, 28),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    })
  );
  limboRing.rotation.x = -Math.PI / 2;
  limboRing.position.set(0, 2.2, 0);
  limboGroup.add(limboRing);
  floorPulseRings.push(limboRing);

  rg.add(limboGroup);

  // Dual glowing skate glide trails behind the left and right roller skates
  leftSkateTrailPositions = new Float32Array(SKATE_TRAIL_MAX * 3);
  const leftGeo = new THREE.BufferGeometry();
  leftGeo.setAttribute('position', new THREE.BufferAttribute(leftSkateTrailPositions, 3));
  leftGeo.setDrawRange(0, 0);
  leftSkateTrailLine = new THREE.Line(
    leftGeo,
    new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 })
  );
  rg.add(leftSkateTrailLine);

  rightSkateTrailPositions = new Float32Array(SKATE_TRAIL_MAX * 3);
  const rightGeo = new THREE.BufferGeometry();
  rightGeo.setAttribute('position', new THREE.BufferAttribute(rightSkateTrailPositions, 3));
  rightGeo.setDrawRange(0, 0);
  rightSkateTrailLine = new THREE.Line(
    rightGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
  );
  rg.add(rightSkateTrailLine);

  clearSkateTrails();
  parent.add(rg);
  rollerRinkGroup = rg;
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
  root.scale.setScalar((appState.modelScale || 1.0) * getActiveWorldScale());

  buildSoccerSubgroup(root);
  buildPickSubgroup(root);
  buildStepSubgroup(root);
  buildRollerRinkSubgroup(root);
  buildSlamSubgroup(root);

  scene.add(root);
  arenaGroup = root;
}

function disposeGroupChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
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
}

function buildSlamFoodMesh(kind: SlamFoodKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'apple') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(13, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.25,
        metalness: 0.25,
        emissive: 0xbe123c,
        emissiveIntensity: 0.45,
      })
    );
    body.position.y = 13;
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(8, 3, 5),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 })
    );
    leaf.position.set(3, 27, 0);
    leaf.rotation.z = 0.35;
    g.add(body, leaf);
  } else if (kind === 'corn') {
    const cob = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 10, 26, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        roughness: 0.28,
        metalness: 0.3,
        emissive: 0xd97706,
        emissiveIntensity: 0.42,
      })
    );
    cob.position.y = 15;
    const husk = new THREE.Mesh(
      new THREE.ConeGeometry(11, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 })
    );
    husk.position.y = 6;
    husk.rotation.x = Math.PI;
    g.add(cob, husk);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      roughness: 0.22,
      metalness: 0.45,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.48,
    });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(9.5, 12, 10), mat);
    b1.position.set(-5, 11, 0);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10), mat);
    b2.position.set(5, 11, 3);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(8.5, 12, 10), mat);
    b3.position.set(0, 19, -2);
    g.add(b1, b2, b3);
  }
  return g;
}

function rebuildSlamWalls3d() {
  if (!slamWallsGroup) return;
  disposeGroupChildren(slamWallsGroup);

  const wallH = 0.14 * MICRODUCK_METERS_TO_PX;
  const cellPx = SLAM_RES * MICRODUCK_METERS_TO_PX;
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.4,
    transparent: true,
    opacity: 0.82,
    emissive: 0x0284c7,
    emissiveIntensity: 0.18,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.52,
  });

  // Merge contiguous horizontal wall cells per row for minimal draw calls
  for (let r = 0; r < SLAM_ROWS; r++) {
    let c = 0;
    while (c < SLAM_COLS) {
      if (slamNav.trueWalls[r * SLAM_COLS + c] !== 1) {
        c++;
        continue;
      }
      const cStart = c;
      while (c < SLAM_COLS && slamNav.trueWalls[r * SLAM_COLS + c] === 1) {
        c++;
      }
      const runLen = c - cStart;
      const wPx = runLen * cellPx;
      const centerCol = (cStart + c - 1) * 0.5;
      const worldCenter = gridToWorld(centerCol, r);
      const xThree = worldCenter.yMj * MICRODUCK_METERS_TO_PX;
      const zThree = worldCenter.xMj * MICRODUCK_METERS_TO_PX;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(wPx, wallH, cellPx), wallMat);
      mesh.position.set(xThree, wallH * 0.5, zThree);
      slamWallsGroup.add(mesh);

      const rim = new THREE.Mesh(new THREE.BoxGeometry(wPx, 2.5, cellPx), rimMat);
      rim.position.set(xThree, wallH + 1.2, zThree);
      slamWallsGroup.add(rim);
    }
  }
  slamWallsSyncedVersion = slamNav.wallsVersion;
}

function rebuildSlamKeepOut3d() {
  if (!slamKeepOutGroup) return;
  disposeGroupChildren(slamKeepOutGroup);

  const cellPx = SLAM_RES * MICRODUCK_METERS_TO_PX;
  const koMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
  });

  for (let r = 0; r < SLAM_ROWS; r++) {
    let c = 0;
    while (c < SLAM_COLS) {
      if (slamNav.keepOutGrid[r * SLAM_COLS + c] !== 1) {
        c++;
        continue;
      }
      const cStart = c;
      while (c < SLAM_COLS && slamNav.keepOutGrid[r * SLAM_COLS + c] === 1) {
        c++;
      }
      const runLen = c - cStart;
      const wPx = runLen * cellPx;
      const centerCol = (cStart + c - 1) * 0.5;
      const worldCenter = gridToWorld(centerCol, r);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(wPx, cellPx), koMat);
      quad.rotation.x = -Math.PI / 2;
      quad.position.set(
        worldCenter.yMj * MICRODUCK_METERS_TO_PX,
        1.4,
        worldCenter.xMj * MICRODUCK_METERS_TO_PX
      );
      slamKeepOutGroup.add(quad);
    }
  }
  slamKeepOutSyncedVersion = slamNav.keepOutVersion;
}

function rebuildSlamDock3d() {
  if (!slamDockGroup) return;
  disposeGroupChildren(slamDockGroup);

  const dx = slamNav.dockPos.yMj * MICRODUCK_METERS_TO_PX;
  const dz = slamNav.dockPos.xMj * MICRODUCK_METERS_TO_PX;
  const padR = 0.095 * MICRODUCK_METERS_TO_PX;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(padR * 0.78, padR, 28),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(dx, 2.2, dz);
  slamDockGroup.add(ring);

  const base = new THREE.Mesh(
    new THREE.CircleGeometry(padR * 0.74, 24),
    new THREE.MeshBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    })
  );
  base.rotation.x = -Math.PI / 2;
  base.position.set(dx, 1.8, dz);
  slamDockGroup.add(base);

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  for (const sgn of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 42, 10), postMat);
    post.position.set(dx + sgn * padR * 0.7, 21, dz - padR * 0.55);
    slamDockGroup.add(post);
  }
}

function buildSlamDynObstacle3d(parent: THREE.Group) {
  const dg = new THREE.Group();
  dg.name = 'rl_arena_slam_dyn_obs';

  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 18, 86, 14),
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.28,
      metalness: 0.3,
      transparent: true,
      opacity: 0.78,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
    })
  );
  cyl.position.y = 43;
  dg.add(cyl);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(14, 14, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      roughness: 0.3,
      emissive: 0xf97316,
      emissiveIntensity: 0.35,
    })
  );
  head.position.y = 98;
  dg.add(head);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(24, 31, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 2.1;
  dg.add(ring);

  parent.add(dg);
  slamDynObsGroup = dg;
}

function rebuildSlamFoods3d() {
  if (!slamFoodsGroup) return;
  disposeGroupChildren(slamFoodsGroup);
  slamFoodVisuals = [];

  for (const food of slamNav.foods) {
    if (food.eaten) continue;
    const itemGroup = new THREE.Group();
    itemGroup.position.set(food.yMj * MICRODUCK_METERS_TO_PX, 0, food.xMj * MICRODUCK_METERS_TO_PX);

    const propGroup = buildSlamFoodMesh(food.kind);
    itemGroup.add(propGroup);

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(15, 22, 24),
      new THREE.MeshBasicMaterial({
        color: food.discovered ? 0x34d399 : 0x94a3b8,
        transparent: true,
        opacity: food.discovered ? 0.85 : 0.28,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 2.0;
    itemGroup.add(ringMesh);

    slamFoodsGroup.add(itemGroup);
    slamFoodVisuals.push({
      id: food.id,
      kind: food.kind,
      group: itemGroup,
      propGroup,
      ringMesh,
    });
  }
  slamFoodsSyncedVersion = slamNav.foodsVersion;
}

function buildSlamSubgroup(parent: THREE.Group) {
  const sg = new THREE.Group();
  sg.name = 'rl_arena_slam_layer';

  const wPx = SLAM_HALF_Y * 2 * MICRODUCK_METERS_TO_PX;
  const dPx = SLAM_HALF_X * 2 * MICRODUCK_METERS_TO_PX;

  // Translucent dark-glass floor plate + subtle grid so walls and path pop clearly
  const floorPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(wPx, dPx),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    })
  );
  floorPlate.rotation.x = -Math.PI / 2;
  floorPlate.position.y = 0.5;
  sg.add(floorPlate);

  const gridHelper = new THREE.GridHelper(Math.max(wPx, dPx), 16, 0x38bdf8, 0x1e293b);
  gridHelper.position.y = 0.8;
  gridHelper.scale.set(wPx / Math.max(wPx, dPx), 1, dPx / Math.max(wPx, dPx));
  const gMat = gridHelper.material;
  if (Array.isArray(gMat)) {
    gMat.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
    });
  } else {
    gMat.transparent = true;
    gMat.opacity = 0.28;
  }
  sg.add(gridHelper);

  slamWallsGroup = new THREE.Group();
  sg.add(slamWallsGroup);

  slamKeepOutGroup = new THREE.Group();
  sg.add(slamKeepOutGroup);

  slamDockGroup = new THREE.Group();
  sg.add(slamDockGroup);

  buildSlamDynObstacle3d(sg);

  slamFoodsGroup = new THREE.Group();
  sg.add(slamFoodsGroup);

  // Pre-allocated LiDAR rays LineSegments
  slamLidarPositions = new Float32Array(SLAM_NUM_RAYS * 6);
  const lidarGeo = new THREE.BufferGeometry();
  lidarGeo.setAttribute('position', new THREE.BufferAttribute(slamLidarPositions, 3));
  lidarGeo.setDrawRange(0, 0);
  slamLidarLines = new THREE.LineSegments(
    lidarGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
  );
  sg.add(slamLidarLines);

  // Pre-allocated Camera FOV cone on floor
  slamFovPositions = new Float32Array(3 * 3);
  const fovGeo = new THREE.BufferGeometry();
  fovGeo.setAttribute('position', new THREE.BufferAttribute(slamFovPositions, 3));
  fovGeo.setDrawRange(0, 0);
  slamFovLine = new THREE.Line(
    fovGeo,
    new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.55 })
  );
  sg.add(slamFovLine);

  // Pre-allocated Smoothed A* Path Line
  slamPathPositions = new Float32Array(SLAM_MAX_PATH_VERTS * 3);
  const pathGeo = new THREE.BufferGeometry();
  pathGeo.setAttribute('position', new THREE.BufferAttribute(slamPathPositions, 3));
  pathGeo.setDrawRange(0, 0);
  slamPathLine = new THREE.Line(
    pathGeo,
    new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.92 })
  );
  sg.add(slamPathLine);

  parent.add(sg);
  slamGroup = sg;
  slamWallsSyncedVersion = -1;
  slamKeepOutSyncedVersion = -1;
  slamFoodsSyncedVersion = -1;
}

function buildStepSubgroup(parent: THREE.Group) {
  const sg = new THREE.Group();
  sg.name = 'rl_arena_step_layer';
  stepBeaconMats = [];
  stepLandingRingMesh = null;

  const sx = STEP_CENTER_Y_MJ * MICRODUCK_METERS_TO_PX;
  const sz = STEP_CENTER_X_MJ * MICRODUCK_METERS_TO_PX;
  const w = STEP_HALF_Y_MJ * 2 * MICRODUCK_METERS_TO_PX;
  const h = STEP_HEIGHT_M * MICRODUCK_METERS_TO_PX;
  const d = STEP_HALF_X_MJ * 2 * MICRODUCK_METERS_TO_PX;
  const frontX = STEP_FRONT_EDGE_Y_MJ * MICRODUCK_METERS_TO_PX;

  // Translucent holographic glass 25mm step platform block
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.32,
      metalness: 0.35,
      transparent: true,
      opacity: 0.30,
    })
  );
  block.position.set(sx, h * 0.5, sz);
  sg.add(block);

  // Top deck highlight plate + crisp anti-slip grid lines
  const topPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 8, d - 8),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
    })
  );
  topPlate.rotation.x = -Math.PI / 2;
  topPlate.position.set(sx, h + 1.1, sz);
  sg.add(topPlate);

  const deckGridPts: number[] = [];
  const gxMin = sx - w * 0.46;
  const gxMax = sx + w * 0.46;
  const gzMin = sz - d * 0.46;
  const gzMax = sz + d * 0.46;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const xLine = THREE.MathUtils.lerp(gxMin, gxMax, t);
    const zLine = THREE.MathUtils.lerp(gzMin, gzMax, t);
    deckGridPts.push(xLine, h + 1.5, gzMin, xLine, h + 1.5, gzMax);
    deckGridPts.push(gxMin, h + 1.5, zLine, gxMax, h + 1.5, zLine);
  }
  const deckGridGeo = new THREE.BufferGeometry();
  deckGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckGridPts, 3));
  const deckGrid = new THREE.LineSegments(
    deckGridGeo,
    new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.34 })
  );
  sg.add(deckGrid);

  // Segmented amber/dark safety chevron riser strip along the 25mm vertical front lip
  const segCount = 9;
  const segDepth = d / segCount;
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.2,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.4,
  });
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, h + 1.8, segDepth - 1.5),
      i % 2 === 0 ? amberMat : slateMat
    );
    const zPos = sz - d * 0.5 + (i + 0.5) * segDepth;
    seg.position.set(frontX, h * 0.5 + 0.4, zPos);
    sg.add(seg);
  }

  // Side accent rails + 4 corner LED beacon posts
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.65,
  });
  for (const sgn of [-1, 1]) {
    const sideEdge = new THREE.Mesh(
      new THREE.BoxGeometry(w, 4, 4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
    );
    sideEdge.position.set(sx, h + 1, sz + sgn * (d * 0.5 - 2));
    sg.add(sideEdge);

    for (const xSgn of [-1, 1]) {
      const px = sx + xSgn * (w * 0.46);
      const pz = sz + sgn * (d * 0.46);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 22, 10), postMat);
      post.position.set(px, h + 11, pz);
      sg.add(post);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.25,
      });
      stepBeaconMats.push(beaconMat);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(5.2, 12, 10), beaconMat);
      cap.position.set(px, h + 23.5, pz);
      sg.add(cap);
    }
  }

  // 3D 25mm Laser Elevation Gauge next to front-left edge (0mm floor tick -> 25mm deck laser)
  const gaugeZ = sz - d * 0.5 - 22;
  const gaugeX = frontX - 6;
  const gaugePole = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, h + 28, 10), postMat);
  gaugePole.position.set(gaugeX, (h + 28) * 0.5, gaugeZ);
  sg.add(gaugePole);

  const floorTick = new THREE.Mesh(
    new THREE.BoxGeometry(16, 2.4, 2.4),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.85 })
  );
  floorTick.position.set(gaugeX + 8, 2.0, gaugeZ);
  sg.add(floorTick);

  const heightLaser = new THREE.Mesh(
    new THREE.BoxGeometry(20, 3.0, 3.0),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.92 })
  );
  heightLaser.position.set(gaugeX + 10, h + 0.5, gaugeZ);
  sg.add(heightLaser);

  // Start approach pad ring on the floor in front of the 25mm step
  const startRing = new THREE.Mesh(
    new THREE.RingGeometry(0.068 * MICRODUCK_METERS_TO_PX, 0.082 * MICRODUCK_METERS_TO_PX, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    })
  );
  startRing.rotation.x = -Math.PI / 2;
  startRing.position.set(-0.28 * MICRODUCK_METERS_TO_PX, 2.0, sz);
  sg.add(startRing);

  // Landing target beacon ring on top of the 25mm step (tracks active climb lane)
  const landingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.085 * MICRODUCK_METERS_TO_PX, 0.105 * MICRODUCK_METERS_TO_PX, 32),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    })
  );
  landingRing.rotation.x = -Math.PI / 2;
  landingRing.position.set((STEP_FRONT_EDGE_Y_MJ + 0.24) * MICRODUCK_METERS_TO_PX, h + 2.0, sz);
  sg.add(landingRing);
  floorPulseRings.push(landingRing);
  stepLandingRingMesh = landingRing;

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

  // 4 widely spaced grounded items across the 3D floor for realistic multi-step walking routes
  const presets: Array<{ xMj: number; yMj: number; kind: ArenaCollectibleItem['kind'] }> = [
    {
      xMj: 0.24 + (Math.random() - 0.5) * 0.08,
      yMj: -0.08 + (Math.random() - 0.5) * 0.12,
      kind: 'cube',
    },
    {
      xMj: -0.26 + (Math.random() - 0.5) * 0.08,
      yMj: 0.22 + (Math.random() - 0.5) * 0.12,
      kind: 'battery',
    },
    {
      xMj: 0.22 + (Math.random() - 0.5) * 0.08,
      yMj: 0.44 + (Math.random() - 0.5) * 0.1,
      kind: 'core',
    },
    {
      xMj: -0.10 + (Math.random() - 0.5) * 0.08,
      yMj: 0.48 + (Math.random() - 0.5) * 0.08,
      kind: 'cube',
    },
  ];

  presets.forEach((p, idx) => {
    const itemGroup = new THREE.Group();
    itemGroup.position.set(p.yMj * MICRODUCK_METERS_TO_PX, 0, p.xMj * MICRODUCK_METERS_TO_PX);

    const propGroup = buildCollectibleProp(p.kind);
    itemGroup.add(propGroup);

    const shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(15.5, 18),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 1.2;
    itemGroup.add(shadowMesh);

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
      shadowMesh,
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
  reboundShotsThisRound = 0;
  clearBallTrail();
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
  stepBeaconMats = [];
  stepLandingRingMesh = null;
  rollerRinkGroup = null;
  goalBackNetMesh = null;
  ballShadowMesh = null;
  ballTrailLine = null;
  ballTrailPositions = null;
  ballTrailPts.length = 0;
  rollerLimboBarMat = null;
  leftSkateTrailLine = null;
  rightSkateTrailLine = null;
  leftSkateTrailPositions = null;
  rightSkateTrailPositions = null;
  leftSkateTrailPts.length = 0;
  rightSkateTrailPts.length = 0;
  slamGroup = null;
  slamWallsGroup = null;
  slamKeepOutGroup = null;
  slamDockGroup = null;
  slamDynObsGroup = null;
  slamFoodsGroup = null;
  slamLidarLines = null;
  slamLidarPositions = null;
  slamPathLine = null;
  slamPathPositions = null;
  slamFovLine = null;
  slamFovPositions = null;
  slamFoodVisuals = [];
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
  options?: { autoRoam?: boolean; startAtLimbo?: boolean }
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
    if (mode !== 'slam_foraging') {
      resetMicroDuckRlAtPose(0, -0.34, Math.PI * 0.5, false);
    }
  } else {
    setRlArenaMode(true);
    computeArenaCenter();
    if (arenaGroup) {
      arenaGroup.position.set(arenaCenterX, -arenaCenterY, 0);
      arenaGroup.scale.setScalar((appState.modelScale || 1.0) * getActiveWorldScale());
    }
  }

  if (soccerGroup) soccerGroup.visible = mode === 'ball_kick';
  if (pickGroup) pickGroup.visible = mode === 'ground_pick';
  if (stepGroup) stepGroup.visible = mode === 'step_up';
  if (rollerRinkGroup) rollerRinkGroup.visible = mode === 'roller_rink';
  if (slamGroup) slamGroup.visible = mode === 'slam_foraging';

  setRlStepPlatformPose(
    mode === 'step_up',
    STEP_CENTER_X_MJ,
    STEP_CENTER_Y_MJ,
    STEP_HEIGHT_M * 0.5
  );

  if (mode === 'slam_foraging') {
    hideRlBall();
    clearCollectibles();
    setRlArenaBounds(SLAM_HALF_X - 0.08, SLAM_HALF_Y - 0.08);
    void preloadRlPolicy('ground_pick');
    void preloadRlPolicy('sitstand');
    slamPaused = false;
    slamScore = 0;
    slamBatteryPct = 100;
    slamTargetFoodId = null;
    slamCarryingFoodId = null;
    slamStage = 'EXPLORE_OR_SEEK';
    slamScanAccumSec = 0.2;
    slamPlanAccumSec = 0.2;
    slamAmclDisplayTimer = 0;
    slamStuckTimer = 0;
    slamPushTestBoostTimer = 0;
    slamPushRecoveryActive = false;
    slamCustomGoal = null;
    slamMissionQueue = [];
    slamEventLog = [];
    slamAmclParticles = [];
    slamNav.loadPreset(slamNav.preset);
    slamDynObs = createDynamicObstacleForPreset(slamNav.preset);
    slamDynObs.active = slamDynObsEnabled;
    slamCmdSmoother.reset();
    slamGazeCtrl.reset();
    slamOdom.reset(slamNav.spawnPose);
    slamLoopMgr.reset();
    resetMicroDuckRlAtPose(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      false
    );
    slamLastRobotPose = { ...slamNav.spawnPose };
    slamEstPose = { ...slamNav.spawnPose };
    slamOdomPose = { ...slamNav.spawnPose };
    slamStuckRefPos = { xMj: slamNav.spawnPose.x, yMj: slamNav.spawnPose.y };
    slamTrail = [{ xMj: slamNav.spawnPose.x, yMj: slamNav.spawnPose.y }];
    slamLastLidarRays = slamNav.scanLidar2d(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      slamSimToReal
    );
    slamNav.updateMapLogOdds(slamNav.spawnPose.x, slamNav.spawnPose.y, slamLastLidarRays);
    slamNav.detectFoodsInFov(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw
    );
    slamLastCameraFrame = slamNav.renderDuckEyeFrame(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      0,
      slamDynObsEnabled ? slamDynObs : undefined
    );
    slamLastAstarPath = [];
    slamLastDwaTraj = [];
    slamLastDwaCandidates = [];
    slamLastGoalPos = null;
    slamLastGoalKind = 'none';
    slamIcpErrorCm = 0;
    slamDriftCm = 0;
    rebuildSlamWalls3d();
    rebuildSlamKeepOut3d();
    rebuildSlamDock3d();
    rebuildSlamFoods3d();
    updateSlamDynObsVisual();
    updateSlamLidarAndPathVisuals(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw
    );
    pushSlamLog(`Khởi động SLAM (${slamNav.preset}) - Chế độ: ${slamControlMode}`);
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.08, vy: 0, wz: 0 });
    arenaSpeak('[SLAM] Đã bật MicroDuck SLAM & Navigation Studio! Vịt đang quét LiDAR khám phá mê cung...');
  } else if (mode === 'ball_kick') {
    setRlArenaBounds(0.34, 0.56);
    clearCollectibles();
    goalsScored = alreadyOpen ? goalsScored : 0;
    spawnFreshArenaBall();
    ballKickPhase = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở sân bóng 3D MuJoCo! Vịt đang di chuyển 3D tới chọn góc sút vào khung thành!');
  } else if (mode === 'ground_pick') {
    setRlArenaBounds(0.34, 0.56);
    hideRlBall();
    spawnCollectiblesWave();
    groundPickStage = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở sàn 3D gắp đồ! Vịt đang đi lại trên sàn để nhặt từng vật phẩm!');
  } else if (mode === 'roller_rink') {
    setRlArenaBounds(0.42, 1.18);
    hideRlBall();
    clearCollectibles();
    clearSkateTrails();
    void preloadRlPolicy('roller');
    void preloadRlPolicy('roller_crouch');
    rollerLapsCompleted = alreadyOpen ? rollerLapsCompleted : 0;
    rollerFallTimer = 0;
    rollerLimboClearedThisLap = false;
    rollerLimboFlashTimer = 0;
    rollerSparkCooldown = 0;
    if (options?.startAtLimbo) {
      rollerRinkStage = 'LIMBO_APPROACH';
      rollerWaypointIdx = ROLLER_SLALOM_WAYPOINTS.length - 1;
      resetMicroDuckRlAtPose(ROLLER_LIMBO_X_MJ, 0.62, -Math.PI * 0.5, false);
      arenaSpeak('[RL-ARENA] Mở sân trượt băng/Patin đường dài 3D! Vịt đang lấy đà cúi thấp luồn qua xà Limbo!');
    } else {
      rollerRinkStage = 'SLALOM';
      rollerWaypointIdx = 1;
      resetMicroDuckRlAtPose(-0.30, -0.96, Math.PI * 0.42, false);
      arenaSpeak('[RL-ARENA] Mở đường trượt băng/Patin 3D dài 2.5m! Vịt đang lướt chữ S qua 6 cọc tiêu và luồn xà Limbo!');
    }
    setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.44, vy: 0, wz: 0 });
  } else {
    setRlArenaBounds(0.34, 0.56);
    hideRlBall();
    clearCollectibles();
    stepsClimbed = alreadyOpen ? stepsClimbed : 0;
    stepLaneIdx = 0;
    stepSuccessFlashTimer = 0;
    stepDescendLanded = false;
    void preloadRlPolicy('step_up');
    resetMicroDuckRlAtPose(0, -0.32, Math.PI * 0.5, false);
    stepUpStage = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.14, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở bệ leo bậc thềm 3D cao 25mm (có thước laser & đèn dẫn đường)! Vịt đang tiến lại mép bậc...');
  }

  arenaActive = true;
  appState.rlManualOverrideTimer = 600;
  appState.activeRlPolicy = getActiveRlPolicy();

  ensureHudElement();
  syncHudDisplay();
  notifyHudChanged();
  if (mode === 'slam_foraging') {
    emitSlamTelemetry();
    window.dispatchEvent(new CustomEvent('duck-slam-state-changed', { detail: { active: true } }));
  }

  const floorScreen = projectMjToScreen(0, 0, 0.04);
  spawnShockwave(floorScreen.x, floorScreen.y, mode === 'ball_kick' ? 0x34d399 : 0x38bdf8);
  return true;
}

export function stopRlArena3d(announce = false) {
  if (!arenaActive && !arenaGroup) return;
  const prevMode = arenaMode;

  arenaActive = false;
  slamPaused = false;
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
  if (prevMode === 'slam_foraging') {
    window.dispatchEvent(new CustomEvent('duck-slam-state-changed', { detail: { active: false } }));
  }

  if (announce) {
    arenaSpeak(
      prevMode === 'slam_foraging'
        ? '[SLAM] Đã tắt chế độ huấn luyện SLAM, MicroDuck quay về mặt bàn Desktop.'
        : '[RL-ARENA] Đã đóng không gian 3D, MicroDuck quay về mặt bàn Desktop.'
    );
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
      // Steady firm grip in beak (no wild arcade spinning)
      it.propGroup.rotation.y = 0;
      it.propGroup.position.y = 0;
      it.propGroup.scale.setScalar(0.72);
      it.ringMesh.visible = false;
      it.shadowMesh.visible = false;
    } else if (!it.collected) {
      // Solidly grounded on the floor with contact shadow (no floating sine bobbing)
      it.propGroup.rotation.y = elapsed * 0.55 + i * 1.1;
      it.propGroup.position.y = 0;
      it.shadowMesh.visible = true;
      const isTarget = i === activeItemIdx && arenaMode === 'ground_pick';
      const ringScale = isTarget ? 1.0 + Math.sin(elapsed * 7.0) * 0.14 : 0.88;
      it.ringMesh.scale.setScalar(ringScale);
      (it.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(isTarget ? 0xfbbf24 : 0x34d399);
      (it.ringMesh.material as THREE.MeshBasicMaterial).opacity = isTarget ? 0.9 : 0.42;
    } else if (it.collectAnim < 1) {
      // Parabolic gravity free-fall from beak + 2 damped physical bounces onto the drop pad
      it.collectAnim = Math.min(1, it.collectAnim + delta * 1.45);
      const t = it.collectAnim;
      const slotAngle = (i / Math.max(1, collectibles.length)) * Math.PI * 2;
      const destX = padX + Math.cos(slotAngle) * 20;
      const destZ = padZ + Math.sin(slotAngle) * 20;
      const sx = it.dropStartPos ? it.dropStartPos.x : it.yMj * MICRODUCK_METERS_TO_PX;
      const sy = Math.max(12, it.dropStartPos ? it.dropStartPos.y : 26);
      const sz = it.dropStartPos ? it.dropStartPos.z : it.xMj * MICRODUCK_METERS_TO_PX;

      const horizT = Math.min(1, t / 0.85);
      const horizEase = 1 - Math.pow(1 - horizT, 2);
      const curX = THREE.MathUtils.lerp(sx, destX, horizEase);
      const curZ = THREE.MathUtils.lerp(sz, destZ, horizEase);

      let curY = 0;
      if (t < 0.55) {
        const u = t / 0.55;
        curY = sy * (1 - u * u);
      } else if (t < 0.82) {
        const u1 = (t - 0.55) / 0.27;
        curY = 4 * 15 * u1 * (1 - u1);
      } else {
        const u2 = (t - 0.82) / 0.18;
        curY = 4 * 5.0 * u2 * (1 - u2);
      }

      it.group.position.set(curX, curY, curZ);
      it.propGroup.position.y = 0;
      it.propGroup.scale.setScalar(THREE.MathUtils.lerp(0.72, 0.66, horizEase));
      it.ringMesh.visible = false;
      it.shadowMesh.visible = true;
      it.shadowMesh.position.y = -curY + 1.2;
      const shScale = THREE.MathUtils.clamp(1 - curY / 90, 0.45, 1.0);
      it.shadowMesh.scale.setScalar(shScale);
      (it.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.34 * shScale;
    }
  }
}

function updateBallVisualFx(ball: {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  visible: boolean;
}) {
  if (ballShadowMesh) {
    ballShadowMesh.visible = ball.visible;
    if (ball.visible) {
      const bxThree = ball.y * MICRODUCK_METERS_TO_PX;
      const bzThree = ball.x * MICRODUCK_METERS_TO_PX;
      const heightAboveFloor = Math.max(0, ball.z - BALL_RADIUS);
      const scale = THREE.MathUtils.clamp(1.0 - heightAboveFloor * 2.2, 0.42, 1.05);
      ballShadowMesh.position.set(bxThree, 1.8, bzThree);
      ballShadowMesh.scale.setScalar(scale);
      (ballShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * scale;
    }
  }

  if (ballTrailLine && ballTrailPositions) {
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (ball.visible && speed > 0.26) {
      const px = ball.y * MICRODUCK_METERS_TO_PX;
      const py = Math.max(6, ball.z * MICRODUCK_METERS_TO_PX);
      const pz = ball.x * MICRODUCK_METERS_TO_PX;
      const last = ballTrailPts[ballTrailPts.length - 1];
      if (!last || Math.hypot(px - last.x, py - last.y, pz - last.z) >= 5.5) {
        ballTrailPts.push({ x: px, y: py, z: pz });
        if (ballTrailPts.length > BALL_TRAIL_MAX) {
          ballTrailPts.shift();
        }
      }
    } else if (ballTrailPts.length > 0 && speed < 0.14) {
      ballTrailPts.shift();
    }

    const n = ballTrailPts.length;
    for (let i = 0; i < n; i++) {
      const p = ballTrailPts[i];
      ballTrailPositions[i * 3 + 0] = p.x;
      ballTrailPositions[i * 3 + 1] = p.y;
      ballTrailPositions[i * 3 + 2] = p.z;
    }
    const attr = ballTrailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    ballTrailLine.geometry.setDrawRange(0, n);
  }
}

function appendSkateTrailPoint(
  side: 'left' | 'right',
  pts: Array<{ x: number; y: number; z: number }>,
  line: THREE.Line | null,
  positions: Float32Array | null,
  speed: number
) {
  if (!arenaGroup || !line || !positions) return;
  if (speed > 0.08 && getRealMicroDuckFootWorldPos(side, tmpFootWorld)) {
    arenaGroup.updateWorldMatrix(true, false);
    tmpFootLocal.copy(tmpFootWorld);
    arenaGroup.worldToLocal(tmpFootLocal);
    const px = tmpFootLocal.x;
    const pz = tmpFootLocal.z;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(px - last.x, pz - last.z) >= 7.0) {
      pts.push({ x: px, y: 2.6, z: pz });
      if (pts.length > SKATE_TRAIL_MAX) {
        pts.shift();
      }
    }
  } else if (pts.length > 0 && speed <= 0.05) {
    pts.shift();
  }

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    positions[i * 3 + 0] = pts[i].x;
    positions[i * 3 + 1] = pts[i].y;
    positions[i * 3 + 2] = pts[i].z;
  }
  const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.needsUpdate = true;
  line.geometry.setDrawRange(0, n);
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
  arenaGroup.scale.setScalar((appState.modelScale || 1.0) * getActiveWorldScale());

  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const ryaw = frame.rootYawMj;
  const ball = getRlBallState();

  // Keep robot projected in exact 3D lockstep with arenaGroup
  const s = getEffectiveScalePxPerM();
  appState.posX = arenaCenterX + ry * s;
  appState.posY = arenaCenterY + rx * s * Math.sin(ARENA_TILT_X);
  appState.posZ = rx * s * Math.cos(ARENA_TILT_X);
  appState.swimDepthScale = getActiveWorldScale();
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
    if (goalBackNetMesh) {
      const ripple = goalFlashTimer > 0.05 ? Math.sin(goalFlashTimer * 28) * 11 * (goalFlashTimer / 1.85) : 0;
      goalBackNetMesh.position.x = goalBackNetBaseX + ripple;
    }
  } else if (goalBackNetMesh && goalBackNetMesh.position.x !== goalBackNetBaseX) {
    goalBackNetMesh.position.x = goalBackNetBaseX;
  }

  if (arenaMode === 'ball_kick') {
    updateBallVisualFx(ball);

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
        goalFlashTimer = 1.85;
        const goalScreen = projectMjToScreen(0, ARENA_GOAL_Y + 0.04, 0.1);
        spawnParticles(goalScreen.x, goalScreen.y, 22, 0xfacc15);
        spawnShockwave(goalScreen.x, goalScreen.y, 0x34d399);
        playSuccessChimeSound(goalScreen.x);
        appState.setExpression('happy', 3.2);
        appState.changeMood(8);
        setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 1.55 });
        arenaSpeak(`[RL-ARENA] VÀO!! Bàn thắng thứ ${goalsScored} trên sân 3D MuJoCo!`);
        syncHudDisplay();
      } else if (!goalScoredThisShot) {
        // Watch the rolling ball smoothly with head tracking
        const lookErr = wrapPi(Math.atan2(ball.y - ry, ball.x - rx) - ryaw);
        setRlCommand({
          vx: 0,
          vy: 0,
          wz: 0,
          headYaw: THREE.MathUtils.clamp(lookErr * 0.75, -0.55, 0.55),
          headPitch: 0.16,
          neckPitch: -0.02,
        });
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

      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const waitLimit = goalScoredThisShot ? 2.35 : 2.25;
      const readyForRebound = !goalScoredThisShot && phaseTimer > 1.35 && ballSpeed < 0.08;
      if (phaseTimer > waitLimit || readyForRebound) {
        const playableRebound =
          !goalScoredThisShot &&
          reboundShotsThisRound < 2 &&
          Math.abs(ball.x) < ARENA_HALF_X - 0.04 &&
          ball.y > -ARENA_HALF_Y + 0.05 &&
          ball.y < ARENA_GOAL_Y - 0.04;

        if (playableRebound) {
          reboundShotsThisRound++;
          activeKickSide =
            ball.x > 0.02
              ? 'left'
              : ball.x < -0.02
                ? 'right'
                : activeKickSide === 'right'
                  ? 'left'
                  : 'right';
          ballKickPhase = 'APPROACH';
          phaseTimer = 0;
          setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
        } else {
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
          arenaSpeak(`[RL-ARENA] Đã gắp bằng mỏ và mang đủ ${collectibles.length} vật phẩm về ô thu gom 3D!`);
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
  } else if (arenaMode === 'slam_foraging') {
    updateSlamForagingMode(frame, delta, elapsed);
  } else if (arenaMode === 'roller_rink') {
    // 3D Roller Rink Slalom & Limbo Mode
    const tv = getMicroDuckTrunkVelocity();
    const skateSpeed = Math.hypot(tv.vx, tv.vy);
    appendSkateTrailPoint('left', leftSkateTrailPts, leftSkateTrailLine, leftSkateTrailPositions, skateSpeed);
    appendSkateTrailPoint('right', rightSkateTrailPts, rightSkateTrailLine, rightSkateTrailPositions, skateSpeed);

    if (rollerSparkCooldown > 0) {
      rollerSparkCooldown = Math.max(0, rollerSparkCooldown - delta);
    }
    if (rollerLimboFlashTimer > 0) {
      rollerLimboFlashTimer = Math.max(0, rollerLimboFlashTimer - delta);
      if (rollerLimboBarMat) {
        const pulse = Math.sin(rollerLimboFlashTimer * 20) * 0.5 + 0.5;
        rollerLimboBarMat.color.setHex(rollerLimboFlashTimer > 0.05 ? 0xfacc15 : 0x22d3ee);
        rollerLimboBarMat.emissive.setHex(rollerLimboFlashTimer > 0.05 ? 0xf59e0b : 0x06b6d4);
        rollerLimboBarMat.emissiveIntensity = rollerLimboFlashTimer > 0.05 ? 0.6 + pulse * 0.4 : 0.58;
      }
    }

    // Upright safety guard if a sharp turn tips MicroDuck on its rollers
    if (!frame.isStandingUpright && rollerRinkStage !== 'LIMBO_CROUCH') {
      rollerFallTimer += delta;
      if (rollerFallTimer > 0.75) {
        rollerFallTimer = 0;
        const wp = ROLLER_SLALOM_WAYPOINTS[rollerWaypointIdx] || ROLLER_SLALOM_WAYPOINTS[0];
        resetMicroDuckRlAtPose(wp.xMj, wp.yMj, ryaw, false);
        clearSkateTrails();
        setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
      }
    } else {
      rollerFallTimer = 0;
    }

    if (rollerRinkStage === 'SLALOM') {
      const wp = ROLLER_SLALOM_WAYPOINTS[rollerWaypointIdx];
      const dx = wp.xMj - rx;
      const dy = wp.yMj - ry;
      const dist = Math.hypot(dx, dy);
      const angleToWp = Math.atan2(dy, dx);
      const yawErr = wrapPi(angleToWp - ryaw);
      const cmdWz = THREE.MathUtils.clamp(yawErr * 1.55, -1.15, 1.15);
      const cmdVx =
        Math.abs(yawErr) > 0.85
          ? 0.22
          : THREE.MathUtils.clamp(0.38 + dist * 0.45, 0.38, 0.58) * Math.max(0.45, Math.cos(yawErr));

      setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: cmdVx,
        vy: 0,
        wz: cmdWz,
        headYaw: THREE.MathUtils.clamp(yawErr * 0.75, -0.52, 0.52),
        headPitch: 0.1,
        neckPitch: -0.02,
      });

      if (Math.abs(cmdWz) > 0.72 && skateSpeed > 0.12 && rollerSparkCooldown <= 0) {
        rollerSparkCooldown = 0.2;
        const scr = projectMjToScreen(rx, ry, 0.02);
        spawnParticles(scr.x, scr.y, 4, 0x38bdf8);
      }

      if (dist < 0.15 || phaseTimer > 5.5) {
        phaseTimer = 0;
        if (rollerWaypointIdx < ROLLER_SLALOM_WAYPOINTS.length - 1) {
          rollerWaypointIdx++;
        } else {
          rollerRinkStage = 'LIMBO_APPROACH';
          rollerLimboClearedThisLap = false;
        }
      }
    } else if (rollerRinkStage === 'LIMBO_APPROACH') {
      // Align smoothly facing -Y_mj along the long runway toward the Limbo Bar archway
      const entryX = ROLLER_LIMBO_X_MJ;
      const entryY = ROLLER_LIMBO_Y_MJ + 0.32;
      const targetYaw = -Math.PI * 0.5;
      const dx = entryX - rx;
      const dy = entryY - ry;
      const dist = Math.hypot(dx, dy);
      const yawErr = wrapPi(targetYaw - ryaw);

      if (dist > 0.095) {
        const ang = Math.atan2(dy, dx);
        const err = wrapPi(ang - ryaw);
        setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({
          vx: Math.abs(err) > 0.75 ? 0.22 : THREE.MathUtils.clamp(0.36 + dist * 0.38, 0.36, 0.52),
          vy: 0,
          wz: THREE.MathUtils.clamp(err * 1.5, -1.1, 1.1),
          headYaw: THREE.MathUtils.clamp(err * 0.6, -0.45, 0.45),
          headPitch: 0.12,
        });
      } else {
        setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({
          vx: 0.26,
          vy: 0,
          wz: THREE.MathUtils.clamp(yawErr * 1.6, -1.1, 1.1),
          headYaw: 0,
          headPitch: 0.06,
        });
      }

      const aligned = dist < 0.12 && Math.abs(yawErr) < 0.32;
      if (aligned || phaseTimer > 4.5) {
        if (!aligned) {
          resetMicroDuckRlAtPose(entryX, entryY, targetYaw, false);
        }
        rollerRinkStage = 'LIMBO_CROUCH';
        phaseTimer = 0;
        rollerLimboClearedThisLap = false;
        setRlPolicy('roller_crouch', { autoReturnPolicy: 'stand', durationSec: 3.6 });
        applyExternalImpulse(Math.cos(targetYaw) * 0.30, Math.sin(targetYaw) * 0.30, 0);
        playWhooshSound(appState.posX);
      }
    } else if (rollerRinkStage === 'LIMBO_CROUCH') {
      if (skateSpeed > 0.1 && rollerSparkCooldown <= 0) {
        rollerSparkCooldown = 0.18;
        const scr = projectMjToScreen(rx, ry, 0.02);
        spawnParticles(scr.x, scr.y, 4, 0x22d3ee);
      }
      if (!rollerLimboClearedThisLap && ry <= ROLLER_LIMBO_Y_MJ + 0.02 && phaseTimer > 0.35) {
        rollerLimboClearedThisLap = true;
        rollerLapsCompleted++;
        rollerLimboFlashTimer = 1.6;
        const barScr = projectMjToScreen(ROLLER_LIMBO_X_MJ, ROLLER_LIMBO_Y_MJ, ROLLER_LIMBO_HEIGHT_M);
        spawnParticles(barScr.x, barScr.y, 18, 0xfacc15);
        spawnShockwave(barScr.x, barScr.y, 0x22d3ee);
        playSuccessChimeSound(barScr.x);
        appState.setExpression('happy', 2.8);
        appState.changeMood(7);
        arenaSpeak(`[RL-ARENA] Vịt cúi trượt Patin luồn qua xà Limbo thành công (vòng ${rollerLapsCompleted})!`);
      }

      if (getActiveRlPolicy() === 'stand' || phaseTimer > 3.55) {
        roundsCompleted++;
        if (autoRoamSession && roundsCompleted >= 2) {
          stopRlArena3d(false);
          return;
        }
        rollerRinkStage = 'SLALOM';
        rollerWaypointIdx = 0;
        phaseTimer = 0;
        setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({ vx: 0.28, vy: 0, wz: 0 });
      }
    }
  } else {
    // Step-Up 25mm 3D Mode (APPROACH -> SETTLE in stand -> CLIMB -> CELEBRATE -> DESCEND)
    const laneX = STEP_LANES_X_MJ[stepLaneIdx % STEP_LANES_X_MJ.length];
    const targetRy = STEP_FRONT_EDGE_Y_MJ - 0.105;

    // Sync landing target ring & corner LED beacons with active climb stage
    if (stepLandingRingMesh) {
      stepLandingRingMesh.position.z = THREE.MathUtils.lerp(
        stepLandingRingMesh.position.z,
        laneX * MICRODUCK_METERS_TO_PX,
        Math.min(1, delta * 6)
      );
    }
    if (stepSuccessFlashTimer > 0) {
      stepSuccessFlashTimer = Math.max(0, stepSuccessFlashTimer - delta);
    }
    for (const bm of stepBeaconMats) {
      if (stepSuccessFlashTimer > 0.05) {
        const pulse = Math.sin(stepSuccessFlashTimer * 22) * 0.5 + 0.5;
        bm.color.setHex(pulse > 0.5 ? 0xfacc15 : 0x34d399);
        bm.emissive.setHex(pulse > 0.5 ? 0xf59e0b : 0x10b981);
        bm.emissiveIntensity = 0.65 + pulse * 0.45;
      } else if (stepUpStage === 'CLIMB') {
        bm.color.setHex(0xfbbf24);
        bm.emissive.setHex(0xd97706);
        bm.emissiveIntensity = 0.72;
      } else if (stepUpStage === 'CELEBRATE') {
        bm.color.setHex(0x34d399);
        bm.emissive.setHex(0x059669);
        bm.emissiveIntensity = 0.78;
      } else if (stepUpStage === 'DESCEND') {
        bm.color.setHex(0x7dd3fc);
        bm.emissive.setHex(0x0284c7);
        bm.emissiveIntensity = 0.52;
      } else {
        bm.color.setHex(0x38bdf8);
        bm.emissive.setHex(0x0284c7);
        bm.emissiveIntensity = 0.6;
      }
    }

    if (stepUpStage === 'APPROACH') {
      stepFallTimer = 0;
      const steer = computeArenaSteeringCmd(rx, ry, ryaw, laneX, targetRy, Math.PI * 0.5);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: Math.max(-0.14, Math.min(0.20, steer.vx)),
        vy: Math.max(-0.08, Math.min(0.08, steer.vy)),
        wz: Math.max(-0.65, Math.min(0.65, steer.wz)),
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.PI * 0.5 - ryaw) * 0.65, -0.35, 0.35),
        headPitch: 0.24,
        neckPitch: -0.02,
      });
      const distToEdge = STEP_FRONT_EDGE_Y_MJ - ry;
      const yawErr = Math.abs(wrapPi(Math.PI * 0.5 - ryaw));
      const alignedForStep =
        distToEdge >= 0.088 &&
        distToEdge <= 0.138 &&
        Math.abs(rx - laneX) < 0.065 &&
        yawErr < 0.18 &&
        frame.isStandingUpright;
      if ((alignedForStep && phaseTimer > 0.35) || phaseTimer > 5.5 || !frame.isStandingUpright) {
        if (!alignedForStep) {
          resetMicroDuckRlAtPose(laneX, targetRy, Math.PI * 0.5, false);
        }
        // Dừng ổn định bằng stand.onnx và liếc xuống quan sát mép bậc 25mm trước khi bước lên
        stepUpStage = 'SETTLE';
        phaseTimer = 0;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headYaw: 0, headPitch: 0.34, neckPitch: 0.08 });
        setRlPolicy('stand');
      }
    } else if (stepUpStage === 'SETTLE') {
      setRlCommand({ vx: 0, vy: 0, wz: 0, headYaw: 0, headPitch: 0.34, neckPitch: 0.08 });
      if (!frame.isStandingUpright) {
        resetMicroDuckRlAtPose(laneX, targetRy, Math.PI * 0.5, false);
        setRlPolicy('stand');
      }
      if (phaseTimer > 0.48 && frame.isStandingUpright) {
        stepUpStage = 'CLIMB';
        phaseTimer = 0;
        stepFallTimer = 0;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headYaw: 0, headPitch: 0.08, neckPitch: 0 });
        setRlPolicy('step_up', { autoReturnPolicy: null, durationSec: 0 });
        playWhooshSound(appState.posX);
      }
    } else if (stepUpStage === 'CLIMB') {
      if (!frame.isStandingUpright) {
        stepFallTimer += delta;
        if (stepFallTimer > 0.6) {
          stepFallTimer = 0;
          resetMicroDuckRlAtPose(laneX, targetRy, Math.PI * 0.5, false);
          stepUpStage = 'SETTLE';
          phaseTimer = 0;
          setRlPolicy('stand');
          arenaSpeak('[RL-ARENA] Vịt hơi vấp mép bậc 25mm, đang đứng vững lại để bước lên tiếp...');
          return;
        }
      } else {
        stepFallTimer = 0;
      }

      const onStep =
        ry > STEP_FRONT_EDGE_Y_MJ + 0.105 &&
        frame.rootZMj > 0.134 &&
        frame.isStandingUpright;
      if ((onStep && phaseTimer > 0.65) || phaseTimer > 3.6) {
        stepUpStage = 'CELEBRATE';
        phaseTimer = 0;
        stepFallTimer = 0;
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
        if (onStep || (ry > STEP_FRONT_EDGE_Y_MJ + 0.08 && frame.rootZMj > 0.130 && frame.isStandingUpright)) {
          stepsClimbed++;
          stepSuccessFlashTimer = 1.85;
          const scr = projectMjToScreen(rx, ry, STEP_HEIGHT_M + 0.08);
          spawnParticles(scr.x, scr.y, 20, 0xfbbf24);
          spawnShockwave(scr.x, scr.y, 0x34d399);
          playSuccessChimeSound(scr.x);
          appState.setExpression('happy', 3.2);
          appState.changeMood(6);
          if (ry > STEP_FRONT_EDGE_Y_MJ + 0.125) {
            setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 1.35 });
          } else {
            setRlPolicy('stand');
          }
          arenaSpeak(`[RL-ARENA] MicroDuck đã bước lên bậc thềm 25mm thành công (lần ${stepsClimbed})!`);
          syncHudDisplay();
        } else {
          resetMicroDuckRlAtPose(laneX, targetRy, Math.PI * 0.5, false);
          stepUpStage = 'SETTLE';
          setRlPolicy('stand');
          arenaSpeak('[RL-ARENA] Đang căn lại tư thế đứng vững trước bậc 25mm...');
        }
      }
    } else if (stepUpStage === 'CELEBRATE') {
      if (phaseTimer > 1.45 && getActiveRlPolicy() !== 'stand') {
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: -0.05 });
      }
      if (phaseTimer > 2.2) {
        roundsCompleted++;
        if (autoRoamSession && roundsCompleted >= 2) {
          stopRlArena3d(false);
          return;
        }
        stepLaneIdx = (stepLaneIdx + 1) % STEP_LANES_X_MJ.length;
        stepDescendLanded = false;
        stepUpStage = 'DESCEND';
        phaseTimer = 0;
        stepFallTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
    } else if (stepUpStage === 'DESCEND') {
      const nextLaneX = STEP_LANES_X_MJ[stepLaneIdx % STEP_LANES_X_MJ.length];
      if (!frame.isStandingUpright) {
        stepFallTimer += delta;
        if (stepFallTimer > 0.55) {
          stepFallTimer = 0;
          resetMicroDuckRlAtPose(nextLaneX, -0.30, Math.PI * 0.5, false);
          stepUpStage = 'APPROACH';
          phaseTimer = 0;
          setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
          return;
        }
      } else {
        stepFallTimer = 0;
      }

      // Trigger subtle floor landing effect the moment MicroDuck steps down off the 25mm ledge
      if (!stepDescendLanded && ry < STEP_FRONT_EDGE_Y_MJ - 0.02 && frame.rootZMj < 0.128) {
        stepDescendLanded = true;
        const landScr = projectMjToScreen(rx, ry, 0.01);
        spawnParticles(landScr.x, landScr.y, 8, 0x38bdf8);
      }

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, nextLaneX, -0.30, Math.PI * 0.5);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: Math.max(-0.15, Math.min(0.18, steer.vx)),
        vy: Math.max(-0.08, Math.min(0.08, steer.vy)),
        wz: Math.max(-0.6, Math.min(0.6, steer.wz)),
        headPitch: ry > STEP_FRONT_EDGE_Y_MJ - 0.04 ? 0.28 : 0.12,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.PI * 0.5 - ryaw) * 0.5, -0.35, 0.35),
      });
      if ((steer.dist < 0.11 && Math.abs(wrapPi(Math.PI * 0.5 - ryaw)) < 0.35) || phaseTimer > 5.2) {
        if (phaseTimer > 5.2 || !frame.isStandingUpright) {
          resetMicroDuckRlAtPose(nextLaneX, -0.30, Math.PI * 0.5, false);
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

function pushSlamLog(msg: string) {
  const sec = Math.floor(sessionElapsed);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  slamEventLog.unshift(`[${mm}:${ss}] ${msg}`);
  if (slamEventLog.length > 8) {
    slamEventLog.length = 8;
  }
}

function getSlamStatusLabel(): string {
  if (slamPaused) return 'PAUSED';
  if (slamControlMode === 'teleop') return 'TELEOP';
  if (slamStage === 'STUCK_RECOVER') return 'UNSTICK';
  if (slamStage === 'DOCK_CHARGING') return 'CHARGING';
  if (slamStage === 'GO_DOCK') return 'GO_DOCK';
  if (slamStage === 'CARRY_TO_DOCK') return 'CARRY_DOCK';
  if (slamStage === 'DROP_AT_DOCK') return 'DROP_FOOD';
  if (slamStage === 'PICK_EAT') return 'PICKING_FOOD';
  if (slamStage === 'APPROACH_FOOD') return 'APPROACH_FOOD';
  if (slamStage === 'IDLE_DONE') return 'DONE';
  if (slamLastGoalKind === 'waypoint') return 'GOTO_GOAL';
  if (slamLastGoalKind === 'food') return 'SEEK_FOOD';
  if (slamLastGoalKind === 'frontier') return 'EXPLORING';
  return 'SCANNING';
}

function updateSlamDynObsVisual() {
  if (!slamDynObsGroup) return;
  slamDynObsGroup.visible = slamDynObsEnabled && slamDynObs.active;
  slamDynObsGroup.position.set(
    slamDynObs.yMj * MICRODUCK_METERS_TO_PX,
    0,
    slamDynObs.xMj * MICRODUCK_METERS_TO_PX
  );
}

function updateSlamLidarAndPathVisuals(rx: number, ry: number, ryaw: number) {
  if (slamLidarLines && slamLidarPositions) {
    const ryPx = 0.11 * MICRODUCK_METERS_TO_PX;
    const ox = ry * MICRODUCK_METERS_TO_PX;
    const oz = rx * MICRODUCK_METERS_TO_PX;
    const count = Math.min(SLAM_NUM_RAYS, slamLastLidarRays.length);
    for (let i = 0; i < count; i++) {
      const r = slamLastLidarRays[i];
      const base = i * 6;
      slamLidarPositions[base + 0] = ox;
      slamLidarPositions[base + 1] = ryPx;
      slamLidarPositions[base + 2] = oz;
      slamLidarPositions[base + 3] = r.yEnd * MICRODUCK_METERS_TO_PX;
      slamLidarPositions[base + 4] = ryPx;
      slamLidarPositions[base + 5] = r.xEnd * MICRODUCK_METERS_TO_PX;
    }
    const attr = slamLidarLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slamLidarLines.geometry.setDrawRange(0, count * 2);
  }

  if (slamFovLine && slamFovPositions) {
    const fovDist = Math.min(SLAM_CAM_RANGE, 0.95);
    const leftAng = ryaw + SLAM_FOV_RAD * 0.5;
    const rightAng = ryaw - SLAM_FOV_RAD * 0.5;
    const lx = rx + Math.cos(leftAng) * fovDist;
    const ly = ry + Math.sin(leftAng) * fovDist;
    const rx2 = rx + Math.cos(rightAng) * fovDist;
    const ry2 = ry + Math.sin(rightAng) * fovDist;
    slamFovPositions[0] = ly * MICRODUCK_METERS_TO_PX;
    slamFovPositions[1] = 3.0;
    slamFovPositions[2] = lx * MICRODUCK_METERS_TO_PX;
    slamFovPositions[3] = ry * MICRODUCK_METERS_TO_PX;
    slamFovPositions[4] = 3.0;
    slamFovPositions[5] = rx * MICRODUCK_METERS_TO_PX;
    slamFovPositions[6] = ry2 * MICRODUCK_METERS_TO_PX;
    slamFovPositions[7] = 3.0;
    slamFovPositions[8] = rx2 * MICRODUCK_METERS_TO_PX;
    const attr = slamFovLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slamFovLine.geometry.setDrawRange(0, 3);
  }

  if (slamPathLine && slamPathPositions) {
    const n = Math.min(SLAM_MAX_PATH_VERTS, slamLastAstarPath.length);
    for (let i = 0; i < n; i++) {
      const p = slamLastAstarPath[i];
      const base = i * 3;
      slamPathPositions[base + 0] = p.yMj * MICRODUCK_METERS_TO_PX;
      slamPathPositions[base + 1] = 3.5;
      slamPathPositions[base + 2] = p.xMj * MICRODUCK_METERS_TO_PX;
    }
    const attr = slamPathLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slamPathLine.geometry.setDrawRange(0, n);
  }
}

function updateSlamFoodsVisuals(elapsed: number) {
  const foodById = new Map<number, SlamFoodItem>();
  for (const f of slamNav.foods) {
    foodById.set(f.id, f);
  }
  for (let i = 0; i < slamFoodVisuals.length; i++) {
    const vis = slamFoodVisuals[i];
    const data = foodById.get(vis.id);
    if (!data || data.eaten) {
      vis.group.visible = false;
      continue;
    }
    vis.group.visible = true;
    if (slamCarryingFoodId === vis.id && arenaGroup && getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
      arenaGroup.updateWorldMatrix(true, false);
      tmpMouthLocal.copy(tmpMouthWorld);
      arenaGroup.worldToLocal(tmpMouthLocal);
      vis.group.position.set(tmpMouthLocal.x, tmpMouthLocal.y - 10, tmpMouthLocal.z);
      vis.propGroup.rotation.y = elapsed * 1.4;
      vis.propGroup.position.y = 0;
      vis.propGroup.scale.setScalar(0.75);
      vis.ringMesh.visible = false;
      continue;
    }

    vis.group.position.set(data.yMj * MICRODUCK_METERS_TO_PX, 0, data.xMj * MICRODUCK_METERS_TO_PX);
    vis.propGroup.scale.setScalar(1);
    vis.ringMesh.visible = true;
    vis.propGroup.rotation.y = elapsed * 2.0 + i * 1.1;
    vis.propGroup.position.y = Math.sin(elapsed * 3.2 + i) * 3.5;
    const isTarget = slamTargetFoodId === vis.id;
    const mat = vis.ringMesh.material as THREE.MeshBasicMaterial;
    if (isTarget) {
      mat.color.setHex(0xfbbf24);
      mat.opacity = 0.92;
      vis.ringMesh.scale.setScalar(1.0 + Math.sin(elapsed * 7.0) * 0.14);
    } else if (data.discovered) {
      mat.color.setHex(0x34d399);
      mat.opacity = 0.78;
      vis.ringMesh.scale.setScalar(0.95);
    } else {
      mat.color.setHex(0x94a3b8);
      mat.opacity = 0.25;
      vis.ringMesh.scale.setScalar(0.8);
    }
  }
}

function buildSlamSnapshot(): SlamSnapshot {
  return {
    cols: SLAM_COLS,
    rows: SLAM_ROWS,
    halfX: SLAM_HALF_X,
    halfY: SLAM_HALF_Y,
    res: SLAM_RES,
    preset: slamNav.preset,
    wallsVersion: slamNav.wallsVersion,
    trueWalls: slamNav.trueWalls,
    keepOutGrid: slamNav.keepOutGrid,
    slamGrid: slamNav.slamGrid,
    costmap: slamNav.costmap,
    robotX: slamLastRobotPose.x,
    robotY: slamLastRobotPose.y,
    robotYaw: slamLastRobotPose.yaw,
    estPose: slamEstPose,
    odomPose: slamOdomPose,
    trail: slamTrail,
    lidarRays: slamLastLidarRays,
    astarPath: slamLastAstarPath,
    dwaTraj: slamLastDwaTraj,
    dwaCandidates: slamLastDwaCandidates,
    amclParticles: slamAmclParticles,
    foods: slamNav.foods,
    dockPos: slamNav.dockPos,
    dynamicObstacle: { ...slamDynObs, active: slamDynObsEnabled && slamDynObs.active },
    goalPos: slamLastGoalPos,
    goalKind: slamLastGoalKind,
    controlMode: slamControlMode,
    simToReal: slamSimToReal,
    carryToDock: slamCarryToDock,
    dynamicObsEnabled: slamDynObsEnabled,
    carryingFoodId: slamCarryingFoodId,
    batteryPct: Math.round(slamBatteryPct),
    icpErrorCm: slamIcpErrorCm,
    driftCm: slamDriftCm,
    loopClosures: slamLoopMgr.closureCount,
    pushRecoveryActive: slamPushRecoveryActive,
    cmdVx: slamLastCmd.vx,
    cmdWz: slamLastCmd.wz,
    statusLabel: getSlamStatusLabel(),
    discoveredPct: slamNav.getDiscoveredPercent(),
    score: slamScore,
    totalFoods: slamNav.foods.length,
    paused: slamPaused,
    missionQueue: slamMissionQueue,
    eventLog: slamEventLog,
    cameraFrame: slamLastCameraFrame,
  };
}

function emitSlamTelemetry() {
  window.dispatchEvent(
    new CustomEvent('duck-slam-telemetry', { detail: buildSlamSnapshot() })
  );
}

function navigateSlamToward(
  rx: number,
  ry: number,
  ryaw: number,
  goalPt: SlamPoint2D,
  goalKind: 'food' | 'frontier' | 'dock' | 'waypoint',
  elapsed: number,
  foodLookPt: SlamPoint2D | null,
  statusTag: string
) {
  const startCell = worldToGrid(rx, ry);
  const goalCell = worldToGrid(goalPt.xMj, goalPt.yMj);
  slamNav.buildCostmap(startCell.col, startCell.row, goalCell.col, goalCell.row);
  let gridPath = slamNav.astarSoft(startCell.col, startCell.row, goalCell.col, goalCell.row);
  let activeGoalPt = goalPt;
  let activeGoalKind = goalKind;

  // Never fall back to a straight line through walls when A* cannot reach goalPt yet:
  // detour to the nearest Wavefront-BFS reachable frontier to uncover the doorway around the wall.
  if (gridPath.length === 0) {
    const frontierFallback = slamNav.findFrontierGoal(rx, ry);
    if (frontierFallback) {
      const fg = worldToGrid(frontierFallback.xMj, frontierFallback.yMj);
      slamNav.buildCostmap(startCell.col, startCell.row, fg.col, fg.row);
      const fPath = slamNav.astarSoft(startCell.col, startCell.row, fg.col, fg.row);
      if (fPath.length > 0) {
        gridPath = fPath;
        activeGoalPt = frontierFallback;
        activeGoalKind = 'frontier';
      }
    }
  }

  slamLastAstarPath = gridPath.length > 0 ? slamNav.smoothPathWorld(gridPath, 2) : [];
  slamLastGoalPos = activeGoalPt;
  slamLastGoalKind = activeGoalKind;

  const dynObsActive = slamDynObsEnabled && slamDynObs.active ? slamDynObs : undefined;
  const dwa = slamNav.planDwa(rx, ry, ryaw, slamLastAstarPath, 0.24, 1.05, dynObsActive);
  slamLastDwaTraj = dwa.traj;
  slamLastDwaCandidates = dwa.candidates;

  const rep = slamNav.computeWallRepulsion(rx, ry, 0.20);
  const c = Math.cos(ryaw);
  const sn = Math.sin(ryaw);
  const repFwd = c * rep.fx + sn * rep.fy;
  const repLat = -sn * rep.fx + c * rep.fy;

  let cmdVx = dwa.vx;
  let cmdVy = THREE.MathUtils.clamp(repLat * 0.45, -0.07, 0.07);
  let cmdWz = dwa.wz;
  if (repFwd < -0.05) {
    cmdVx = Math.min(cmdVx, 0.06);
    cmdWz = THREE.MathUtils.clamp(cmdWz + Math.sign(repLat || 1) * 0.45, -1.05, 1.05);
  }

  const smoothed = slamCmdSmoother.update(cmdVx, cmdVy, cmdWz);
  slamLastCmd = smoothed;
  updateSlamLidarAndPathVisuals(rx, ry, ryaw);

  const lookPt =
    slamLastAstarPath[Math.min(3, Math.max(0, slamLastAstarPath.length - 1))] || goalPt;
  const gaze = slamGazeCtrl.update(
    rx,
    ry,
    ryaw,
    lookPt,
    foodLookPt,
    statusTag,
    elapsed,
    dynObsActive ? { xMj: dynObsActive.xMj, yMj: dynObsActive.yMj } : null
  );
  setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
  return gaze;
}

function updateSlamForagingMode(frame: MicroDuckRlFrame, delta: number, elapsed: number) {
  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const ryaw = frame.rootYawMj;
  slamLastRobotPose = { x: rx, y: ry, yaw: ryaw };

  if (slamWallsSyncedVersion !== slamNav.wallsVersion) {
    rebuildSlamWalls3d();
  }
  if (slamKeepOutSyncedVersion !== slamNav.keepOutVersion) {
    rebuildSlamKeepOut3d();
  }
  if (slamFoodsSyncedVersion !== slamNav.foodsVersion) {
    rebuildSlamFoods3d();
  }
  updateSlamFoodsVisuals(elapsed);

  if (!slamPaused && slamDynObsEnabled) {
    stepDynamicObstacle(slamDynObs, delta);
  }
  updateSlamDynObsVisual();

  // IMU Push Recovery check every frame
  const imu = getMicroDuckImuReading();
  const pushRec = slamPushCtrl.compute(imu.roll, imu.pitch, imu.wx, imu.wy);
  if (slamPushTestBoostTimer > 0) {
    slamPushTestBoostTimer = Math.max(0, slamPushTestBoostTimer - delta);
  }
  if (slamWallImpactCooldown > 0) {
    slamWallImpactCooldown = Math.max(0, slamWallImpactCooldown - delta);
  }
  if (slamDynImpactCooldown > 0) {
    slamDynImpactCooldown = Math.max(0, slamDynImpactCooldown - delta);
  }

  // Real physical collision engine (walls & dynamic obstacle can knock MicroDuck over)
  if (!slamPaused) {
    const tv = getMicroDuckTrunkVelocity();
    const wallHit = slamNav.resolveWallCollision(rx, ry, 0.075);
    if (wallHit.hit) {
      nudgeMicroDuckPosition(
        wallHit.nx * (wallHit.pen + 0.004),
        wallHit.ny * (wallHit.pen + 0.004)
      );
      const vn = -(tv.vx * wallHit.nx + tv.vy * wallHit.ny);
      if (slamWallImpactCooldown <= 0 && (vn > 0.14 || wallHit.pen > 0.018)) {
        const kick = THREE.MathUtils.clamp(0.32 + vn * 1.15, 0.32, 0.85);
        const tumble = THREE.MathUtils.clamp(3.2 + vn * 6.5, 3.2, 8.5);
        applyExternalImpulse(
          wallHit.nx * kick,
          wallHit.ny * kick,
          0.12,
          -wallHit.ny * tumble,
          wallHit.nx * tumble,
          (Math.random() - 0.5) * 2.4
        );
        slamWallImpactCooldown = 0.75;
        slamPushTestBoostTimer = 0.8;
        const scr = projectMjToScreen(rx, ry, 0.08);
        spawnShockwave(scr.x, scr.y, 0xef4444);
        spawnParticles(scr.x, scr.y, 8, 0xf97316);
        playCuriousQuackSoundIfAny();
        pushSlamLog(`[VA CHAM] Dam tuong (v=${vn.toFixed(2)} m/s)!`);
      }
    }

    if (slamDynObsEnabled && slamDynObs.active) {
      const dxObs = rx - slamDynObs.xMj;
      const dyObs = ry - slamDynObs.yMj;
      const distObs = Math.hypot(dxObs, dyObs);
      const minSep = slamDynObs.radius + 0.085;
      if (distObs < minSep) {
        const nx = distObs > 1e-4 ? dxObs / distObs : 1;
        const ny = distObs > 1e-4 ? dyObs / distObs : 0;
        const pen = minSep - distObs;
        nudgeMicroDuckPosition(nx * (pen + 0.01), ny * (pen + 0.01));
        if (slamDynImpactCooldown <= 0) {
          applyExternalImpulse(
            nx * 0.72 + slamDynObs.vx * 0.8,
            ny * 0.72 + slamDynObs.vy * 0.8,
            0.16,
            -ny * 7.2,
            nx * 7.2,
            (Math.random() - 0.5) * 3.5
          );
          slamDynImpactCooldown = 1.2;
          slamPushTestBoostTimer = 1.1;
          const scr = projectMjToScreen(rx, ry, 0.09);
          spawnShockwave(scr.x, scr.y, 0xf97316);
          spawnParticles(scr.x, scr.y, 14, 0xef4444);
          playCuriousQuackSoundIfAny();
          pushSlamLog('[VA CHAM] Vat can dong huc nga vit!');
        }
      }
    }
  }

  slamPushRecoveryActive = pushRec.triggered || slamPushTestBoostTimer > 0 || isMicroDuckFallenOrStandingUp();

  // Odometry update
  const odomStep = slamOdom.update(slamLastRobotPose, slamSimToReal);
  slamOdomPose = odomStep.odomPose;

  if (slamAmclDisplayTimer > 0) {
    slamAmclDisplayTimer = Math.max(0, slamAmclDisplayTimer - delta);
    if (slamAmclDisplayTimer <= 0) {
      slamAmclParticles = [];
    }
  }

  slamScanAccumSec += delta;
  if (slamScanAccumSec >= 0.1) {
    slamScanAccumSec = 0;
    slamLastLidarRays = slamNav.scanLidar2d(rx, ry, ryaw, slamSimToReal);

    if (slamSimToReal) {
      const c0 = Math.cos(slamEstPose.yaw);
      const s0 = Math.sin(slamEstPose.yaw);
      const predPose: SlamPose2D = {
        x: slamEstPose.x + c0 * odomStep.delta.dxLoc - s0 * odomStep.delta.dyLoc,
        y: slamEstPose.y + s0 * odomStep.delta.dxLoc + c0 * odomStep.delta.dyLoc,
        yaw: wrapPi(slamEstPose.yaw + odomStep.delta.dyaw),
      };
      const localPts = slamNav.extractLocalHitPoints(rx, ry, ryaw, slamLastLidarRays);
      const mapPts = slamNav.extractMapOccupiedPoints(260);
      const icpRes = icpScanMatching2d(localPts, mapPts, predPose);
      let corrected = icpRes.meanErr < 0.25 ? icpRes.pose : predPose;
      const lcRes = slamLoopMgr.maybeAddAndClose(corrected, localPts);
      if (lcRes.closed) {
        corrected = lcRes.pose;
        pushSlamLog(`Loop Closure #${slamLoopMgr.closureCount} nắn sai số quỹ đạo!`);
      }
      slamEstPose = corrected;
      slamIcpErrorCm = icpRes.meanErr < 5 ? Math.round(icpRes.meanErr * 1000) / 10 : 0;
      slamDriftCm =
        Math.round(Math.hypot(slamEstPose.x - rx, slamEstPose.y - ry) * 1000) / 10;
    } else {
      slamEstPose = { x: rx, y: ry, yaw: ryaw };
      slamIcpErrorCm = 0;
      slamDriftCm = 0;
    }

    slamNav.updateMapLogOdds(slamEstPose.x, slamEstPose.y, slamLastLidarRays);
    const newlyFound = slamNav.detectFoodsInFov(rx, ry, ryaw);
    if (newlyFound.length > 0) {
      for (const nf of newlyFound) {
        const scr = projectMjToScreen(nf.xMj, nf.yMj, 0.05);
        spawnParticles(scr.x, scr.y, 10, 0x34d399);
        pushSlamLog(`Camera RGB-D phát hiện: ${nf.kind}`);
      }
      playCuriousQuackSoundIfAny();
    }

    slamLastCameraFrame = slamNav.renderDuckEyeFrame(
      rx,
      ry,
      ryaw,
      slamGazeCtrl.curYaw,
      slamDynObsEnabled && slamDynObs.active ? slamDynObs : undefined
    );

    const lastTrail = slamTrail[slamTrail.length - 1];
    if (!lastTrail || Math.hypot(rx - lastTrail.xMj, ry - lastTrail.yMj) >= 0.04) {
      slamTrail.push({ xMj: rx, yMj: ry });
      if (slamTrail.length > 160) slamTrail.shift();
    }

    updateSlamLidarAndPathVisuals(rx, ry, ryaw);
    emitSlamTelemetry();
  }

  if (slamPaused) {
    setRealMicroDuckJawOverride(null);
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0 });
    return;
  }

  // If knocked over, let MuJoCo fall & standup RL policy recover cleanly without overriding to velocity
  if (isMicroDuckFallenOrStandingUp()) {
    setRealMicroDuckJawOverride(null);
    slamLastCmd = { vx: 0, vy: 0, wz: 0 };
    return;
  }

  // Teleop manual driving mode (WASD / Arrow / D-Pad)
  if (slamControlMode === 'teleop') {
    setRealMicroDuckJawOverride(null);
    const smoothed = slamCmdSmoother.update(
      slamTeleopInput.vx,
      slamTeleopInput.vy,
      slamTeleopInput.wz
    );
    slamLastCmd = smoothed;
    slamLastAstarPath = [];
    slamLastDwaTraj = [];
    slamLastDwaCandidates = [];
    slamLastGoalPos = null;
    slamLastGoalKind = 'none';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: THREE.MathUtils.clamp(smoothed.vx + pushRec.dvx, -0.25, 0.35),
      vy: THREE.MathUtils.clamp(smoothed.vy + pushRec.dvy, -0.18, 0.18),
      wz: smoothed.wz,
      headYaw: THREE.MathUtils.clamp(smoothed.wz * 0.35, -0.45, 0.45),
      headPitch: 0.08,
      neckPitch: -0.04,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });
    if (Math.hypot(smoothed.vx, smoothed.wz) > 0.03) {
      slamBatteryPct = Math.max(0, slamBatteryPct - 0.9 * delta);
    }
    return;
  }

  // Drain battery slowly while navigating
  if (
    slamStage === 'EXPLORE_OR_SEEK' ||
    slamStage === 'APPROACH_FOOD' ||
    slamStage === 'CARRY_TO_DOCK' ||
    slamStage === 'GO_DOCK'
  ) {
    slamBatteryPct = Math.max(0, slamBatteryPct - 1.15 * delta);
  }

  // Auto-dock when low battery in auto_forage
  if (
    slamControlMode === 'auto_forage' &&
    slamBatteryPct <= 18 &&
    slamStage !== 'GO_DOCK' &&
    slamStage !== 'DOCK_CHARGING' &&
    slamStage !== 'PICK_EAT' &&
    slamStage !== 'CARRY_TO_DOCK' &&
    slamStage !== 'DROP_AT_DOCK' &&
    slamStage !== 'STUCK_RECOVER'
  ) {
    slamStage = 'GO_DOCK';
    phaseTimer = 0;
    slamPlanAccumSec = 0.25;
    pushSlamLog(`Pin yếu (${Math.round(slamBatteryPct)}%) -> tự động về trạm sạc`);
    arenaSpeak('[SLAM] Pin yếu, MicroDuck đang tự tìm đường về trạm sạc...');
  }

  // Stuck detection while traversing
  if (
    slamStage === 'EXPLORE_OR_SEEK' ||
    slamStage === 'GO_DOCK' ||
    slamStage === 'CARRY_TO_DOCK'
  ) {
    slamStuckTimer += delta;
    if (slamStuckTimer >= 2.6) {
      const moved = Math.hypot(rx - slamStuckRefPos.xMj, ry - slamStuckRefPos.yMj);
      slamStuckRefPos = { xMj: rx, yMj: ry };
      slamStuckTimer = 0;
      if (moved < 0.04) {
        slamResumeStageAfterStuck = slamStage;
        slamStage = 'STUCK_RECOVER';
        phaseTimer = 0;
        pushSlamLog('Phát hiện kẹt góc -> lùi thoát & lập lại A*');
      }
    }
  } else {
    slamStuckTimer = 0;
    slamStuckRefPos = { xMj: rx, yMj: ry };
  }

  if (slamStage === 'STUCK_RECOVER') {
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: -0.08,
      vy: 0,
      wz: 0.95,
      headYaw: 0,
      headPitch: 0.08,
      neckPitch: -0.04,
    });
    if (phaseTimer > 0.85) {
      slamStage = slamResumeStageAfterStuck;
      phaseTimer = 0;
      slamPlanAccumSec = 0.25;
      slamStuckRefPos = { xMj: rx, yMj: ry };
    }
    return;
  }

  // Resume automatically if user dropped new uneaten food while in IDLE_DONE
  const hasUneatenFood = slamNav.foods.some((f) => !f.eaten);
  if (slamStage === 'IDLE_DONE' && slamControlMode === 'auto_forage' && hasUneatenFood) {
    slamStage = 'EXPLORE_OR_SEEK';
    phaseTimer = 0;
    slamPlanAccumSec = 0.25;
  }

  if (slamStage === 'EXPLORE_OR_SEEK') {
    setRealMicroDuckJawOverride(null);

    // Check mission queue override if any
    const activeMission = slamMissionQueue[0] || null;
    if (activeMission && activeMission.type === 'GO_DOCK') {
      slamStage = 'GO_DOCK';
      phaseTimer = 0;
      slamPlanAccumSec = 0.25;
      return;
    }
    if (activeMission && activeMission.type === 'GOTO' && activeMission.target) {
      const distW = Math.hypot(activeMission.target.xMj - rx, activeMission.target.yMj - ry);
      if (distW < 0.14) {
        slamMissionQueue.shift();
        pushSlamLog(`Hoàn thành: ${activeMission.label}`);
        emitSlamTelemetry();
      } else {
        slamPlanAccumSec += delta;
        let gaze = slamGazeCtrl.update(rx, ry, ryaw, activeMission.target, null, 'EXPLORE_OR_SEEK', elapsed);
        if (slamPlanAccumSec >= 0.2) {
          slamPlanAccumSec = 0;
          gaze = navigateSlamToward(rx, ry, ryaw, activeMission.target, 'waypoint', elapsed, null, 'EXPLORE_OR_SEEK');
        }
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
        setRlCommand({
          vx: THREE.MathUtils.clamp(slamLastCmd.vx + pushRec.dvx, -0.25, 0.35),
          vy: THREE.MathUtils.clamp(slamLastCmd.vy + pushRec.dvy, -0.18, 0.18),
          wz: slamLastCmd.wz,
          headYaw: gaze.headYaw,
          headPitch: gaze.headPitch,
          neckPitch: gaze.neckPitch,
        });
        return;
      }
    }

    if (slamControlMode === 'goto_goal') {
      if (!slamCustomGoal) {
        slamLastAstarPath = [];
        slamLastDwaTraj = [];
        slamLastDwaCandidates = [];
        slamLastGoalPos = null;
        slamLastGoalKind = 'none';
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
        return;
      }
      if (Math.hypot(slamCustomGoal.xMj - rx, slamCustomGoal.yMj - ry) < 0.14) {
        pushSlamLog('Đã tới điểm đích Waypoint!');
        playSuccessChimeSound(appState.posX);
        slamCustomGoal = null;
        slamLastGoalPos = null;
        slamLastGoalKind = 'none';
        slamLastAstarPath = [];
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
        emitSlamTelemetry();
        return;
      }
      slamPlanAccumSec += delta;
      let gaze = slamGazeCtrl.update(rx, ry, ryaw, slamCustomGoal, null, 'EXPLORE_OR_SEEK', elapsed);
      if (slamPlanAccumSec >= 0.2) {
        slamPlanAccumSec = 0;
        gaze = navigateSlamToward(rx, ry, ryaw, slamCustomGoal, 'waypoint', elapsed, null, 'EXPLORE_OR_SEEK');
      }
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: THREE.MathUtils.clamp(slamLastCmd.vx + pushRec.dvx, -0.25, 0.35),
        vy: THREE.MathUtils.clamp(slamLastCmd.vy + pushRec.dvy, -0.18, 0.18),
        wz: slamLastCmd.wz,
        headYaw: gaze.headYaw,
        headPitch: gaze.headPitch,
        neckPitch: gaze.neckPitch,
      });
      return;
    }

    const seekFoodsAllowed =
      slamControlMode === 'auto_forage' && activeMission?.type !== 'EXPLORE_ALL';
    const targetFood = seekFoodsAllowed ? slamNav.getClosestDiscoveredFood(rx, ry) : null;
    slamTargetFoodId = targetFood ? targetFood.id : null;

    if (targetFood) {
      const distToFood = Math.hypot(targetFood.xMj - rx, targetFood.yMj - ry);
      if (distToFood < 0.22 && slamNav.hasLineOfSight(rx, ry, targetFood.xMj, targetFood.yMj)) {
        slamStage = 'APPROACH_FOOD';
        phaseTimer = 0;
        slamLastAstarPath = [{ xMj: rx, yMj: ry }, { xMj: targetFood.xMj, yMj: targetFood.yMj }];
        slamLastGoalPos = { xMj: targetFood.xMj, yMj: targetFood.yMj };
        slamLastGoalKind = 'food';
        return;
      }
    }

    slamPlanAccumSec += delta;
    let gaze = slamGazeCtrl.update(
      rx,
      ry,
      ryaw,
      slamLastGoalPos,
      targetFood ? { xMj: targetFood.xMj, yMj: targetFood.yMj } : null,
      'EXPLORE_OR_SEEK',
      elapsed
    );

    if (slamPlanAccumSec >= 0.2) {
      slamPlanAccumSec = 0;
      let goalPt: SlamPoint2D | null = null;
      let goalKind: 'food' | 'frontier' = 'frontier';
      if (targetFood) {
        goalPt = { xMj: targetFood.xMj, yMj: targetFood.yMj };
        goalKind = 'food';
      } else {
        const startCell = worldToGrid(rx, ry);
        slamNav.buildCostmap(startCell.col, startCell.row);
        const frontier = slamNav.findFrontierGoal(rx, ry);
        if (frontier) {
          goalPt = frontier;
          goalKind = 'frontier';
        }
      }

      if (!goalPt) {
        if (activeMission) {
          slamMissionQueue.shift();
          pushSlamLog(`Hoàn thành: ${activeMission.label}`);
          if (slamMissionQueue.length > 0) {
            emitSlamTelemetry();
            return;
          }
        }
        slamLastAstarPath = [];
        slamLastDwaTraj = [];
        slamLastDwaCandidates = [];
        slamLastGoalPos = null;
        slamLastGoalKind = 'none';
        slamStage = 'IDLE_DONE';
        phaseTimer = 0;
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0 });
        playSuccessChimeSound(appState.posX);
        appState.setExpression('happy', 2.8);
        pushSlamLog(`Hoàn tất (${slamNav.getDiscoveredPercent()}% map, ${slamScore} điểm)`);
        arenaSpeak(
          slamNav.foods.length > 0
            ? `[SLAM] Hoàn tất quét bản đồ (${slamNav.getDiscoveredPercent()}%)! Điểm: ${slamScore}/${slamNav.foods.length}.`
            : `[SLAM] Đã quét xong toàn bộ bản đồ (${slamNav.getDiscoveredPercent()}%).`
        );
        emitSlamTelemetry();
        return;
      }

      gaze = navigateSlamToward(
        rx,
        ry,
        ryaw,
        goalPt,
        goalKind,
        elapsed,
        targetFood ? { xMj: targetFood.xMj, yMj: targetFood.yMj } : null,
        'EXPLORE_OR_SEEK'
      );
    }

    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: THREE.MathUtils.clamp(slamLastCmd.vx + pushRec.dvx, -0.25, 0.35),
      vy: THREE.MathUtils.clamp(slamLastCmd.vy + pushRec.dvy, -0.18, 0.18),
      wz: slamLastCmd.wz,
      headYaw: gaze.headYaw,
      headPitch: gaze.headPitch,
      neckPitch: gaze.neckPitch,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });
  } else if (slamStage === 'APPROACH_FOOD') {
    setRealMicroDuckJawOverride(null);
    const targetFood = slamNav.foods.find((f) => f.id === slamTargetFoodId && !f.eaten) || null;
    if (!targetFood) {
      slamStage = 'EXPLORE_OR_SEEK';
      phaseTimer = 0;
      return;
    }

    const aimYaw = Math.atan2(targetFood.yMj - ry, targetFood.xMj - rx);
    const standDist = 0.095;
    const desiredRx = THREE.MathUtils.clamp(
      targetFood.xMj - Math.cos(aimYaw) * standDist,
      -SLAM_HALF_X + 0.08,
      SLAM_HALF_X - 0.08
    );
    const desiredRy = THREE.MathUtils.clamp(
      targetFood.yMj - Math.sin(aimYaw) * standDist,
      -SLAM_HALF_Y + 0.08,
      SLAM_HALF_Y - 0.08
    );

    const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw);
    const gaze = slamGazeCtrl.update(
      rx,
      ry,
      ryaw,
      null,
      { xMj: targetFood.xMj, yMj: targetFood.yMj },
      'APPROACH_FOOD',
      elapsed
    );
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: steer.vx + pushRec.dvx,
      vy: steer.vy + pushRec.dvy,
      wz: steer.wz,
      headYaw: gaze.headYaw,
      headPitch: 0.25,
      neckPitch: -0.05,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });

    if (steer.arrived || phaseTimer > 4.8) {
      slamStage = 'PICK_EAT';
      phaseTimer = 0;
      currentItemPicked = false;
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.28, headYaw: 0 });
      setRlPolicy('ground_pick', { autoReturnPolicy: null, durationSec: 0 });
    }
  } else if (slamStage === 'PICK_EAT') {
    const targetFood = slamNav.foods.find((f) => f.id === slamTargetFoodId) || null;
    const pickPhase = getRlGroundPickPhase();
    if (!currentItemPicked) {
      const openProgress = THREE.MathUtils.clamp((pickPhase - 0.04) / 0.22, 0, 1);
      setRealMicroDuckJawOverride(THREE.MathUtils.lerp(0.08, 0.44, openProgress));
    } else {
      setRealMicroDuckJawOverride(slamCarryToDock ? 0.14 : 0.08);
    }

    if (!currentItemPicked && (pickPhase >= 0.28 || phaseTimer >= 1.15)) {
      currentItemPicked = true;
      if (targetFood && !targetFood.eaten) {
        if (slamCarryToDock) {
          slamCarryingFoodId = targetFood.id;
          const scr = projectMjToScreen(targetFood.xMj, targetFood.yMj, 0.05);
          spawnParticles(scr.x, scr.y, 12, 0x38bdf8);
          playDuckQuackSound(appState.posX);
          pushSlamLog(`Gắp ${targetFood.kind} -> mang về trạm sạc`);
        } else {
          slamNav.markFoodEaten(targetFood.id);
          slamScore++;
          const scr = projectMjToScreen(targetFood.xMj, targetFood.yMj, 0.05);
          spawnParticles(scr.x, scr.y, 16, 0xfbbf24);
          playSuccessChimeSound(scr.x);
          playDuckQuackSound(appState.posX);
          appState.setExpression('happy', 2.4);
          appState.changeHunger(12);
          appState.changeMood(6);
          pushSlamLog(`Ăn ${targetFood.kind} (+1 điểm -> ${slamScore})`);
          arenaSpeak(`[SLAM] Đã tìm và ăn ${targetFood.kind}! Điểm: ${slamScore}`);
        }
        emitSlamTelemetry();
      }
    }

    if (getActiveRlPolicy() === 'stand' || phaseTimer > 2.65) {
      if (slamCarryToDock && slamCarryingFoodId !== null) {
        slamStage = 'CARRY_TO_DOCK';
        phaseTimer = 0;
        slamPlanAccumSec = 0.25;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      } else {
        setRealMicroDuckJawOverride(null);
        slamTargetFoodId = null;
        slamPlanAccumSec = 0.25;
        slamStage = slamNav.foods.some((f) => !f.eaten) ? 'EXPLORE_OR_SEEK' : 'IDLE_DONE';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
      emitSlamTelemetry();
    }
  } else if (slamStage === 'CARRY_TO_DOCK') {
    setRealMicroDuckJawOverride(0.14);
    const distDock = Math.hypot(slamNav.dockPos.xMj - rx, slamNav.dockPos.yMj - ry);
    if (distDock < 0.15) {
      slamStage = 'DROP_AT_DOCK';
      phaseTimer = 0;
      setRlPolicy('stand');
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.22 });
      return;
    }
    slamPlanAccumSec += delta;
    let gaze = slamGazeCtrl.update(rx, ry, ryaw, slamNav.dockPos, null, 'CARRY_TO_DOCK', elapsed);
    if (slamPlanAccumSec >= 0.2) {
      slamPlanAccumSec = 0;
      gaze = navigateSlamToward(rx, ry, ryaw, slamNav.dockPos, 'dock', elapsed, null, 'CARRY_TO_DOCK');
    }
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: THREE.MathUtils.clamp(slamLastCmd.vx * 0.92 + pushRec.dvx, -0.25, 0.35),
      vy: THREE.MathUtils.clamp(slamLastCmd.vy + pushRec.dvy, -0.18, 0.18),
      wz: slamLastCmd.wz,
      headYaw: gaze.headYaw,
      headPitch: gaze.headPitch,
      neckPitch: gaze.neckPitch,
    });
  } else if (slamStage === 'DROP_AT_DOCK') {
    setRealMicroDuckJawOverride(phaseTimer < 0.45 ? 0.46 : 0.04);
    if (slamCarryingFoodId !== null && phaseTimer >= 0.2) {
      const fId = slamCarryingFoodId;
      slamCarryingFoodId = null;
      slamNav.markFoodEaten(fId);
      slamScore += 2;
      const scr = projectMjToScreen(slamNav.dockPos.xMj, slamNav.dockPos.yMj, 0.05);
      spawnParticles(scr.x, scr.y, 18, 0x34d399);
      playSuccessChimeSound(scr.x);
      appState.setExpression('happy', 2.4);
      appState.changeHunger(14);
      appState.changeMood(8);
      pushSlamLog(`Thả đồ ăn về trạm (+2 điểm -> ${slamScore})`);
      arenaSpeak(`[SLAM] Đã mang đồ ăn về trạm! Điểm: ${slamScore}`);
      emitSlamTelemetry();
    }
    if (phaseTimer >= 0.68) {
      setRealMicroDuckJawOverride(null);
      slamTargetFoodId = null;
      slamPlanAccumSec = 0.25;
      slamStage = slamNav.foods.some((f) => !f.eaten) ? 'EXPLORE_OR_SEEK' : 'IDLE_DONE';
      phaseTimer = 0;
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    }
  } else if (slamStage === 'GO_DOCK') {
    setRealMicroDuckJawOverride(null);
    const distDock = Math.hypot(slamNav.dockPos.xMj - rx, slamNav.dockPos.yMj - ry);
    if (distDock < 0.14) {
      slamStage = 'DOCK_CHARGING';
      phaseTimer = 0;
      setRlCommand({ vx: 0, vy: 0, wz: 0 });
      setRlPolicy('sitstand', { sitFlag: 1, autoReturnPolicy: null, durationSec: 0 });
      pushSlamLog('Đã vào trạm sạc -> ngồi sạc pin');
      emitSlamTelemetry();
      return;
    }
    slamPlanAccumSec += delta;
    let gaze = slamGazeCtrl.update(rx, ry, ryaw, slamNav.dockPos, null, 'GO_DOCK', elapsed);
    if (slamPlanAccumSec >= 0.2) {
      slamPlanAccumSec = 0;
      gaze = navigateSlamToward(rx, ry, ryaw, slamNav.dockPos, 'dock', elapsed, null, 'GO_DOCK');
    }
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: THREE.MathUtils.clamp(slamLastCmd.vx + pushRec.dvx, -0.25, 0.35),
      vy: THREE.MathUtils.clamp(slamLastCmd.vy + pushRec.dvy, -0.18, 0.18),
      wz: slamLastCmd.wz,
      headYaw: gaze.headYaw,
      headPitch: gaze.headPitch,
      neckPitch: gaze.neckPitch,
    });
  } else if (slamStage === 'DOCK_CHARGING') {
    slamBatteryPct = Math.min(100, slamBatteryPct + 25 * delta);
    const gaze = slamGazeCtrl.update(rx, ry, ryaw, null, null, 'DOCK_CHARGING', elapsed);
    setRlCommand({ vx: 0, vy: 0, wz: 0, headYaw: gaze.headYaw, headPitch: gaze.headPitch });
    if (slamBatteryPct >= 99.5) {
      slamBatteryPct = 100;
      if (slamMissionQueue[0]?.type === 'GO_DOCK') {
        slamMissionQueue.shift();
      }
      setRlPolicy('sitstand', { sitFlag: 0, autoReturnPolicy: 'stand', durationSec: 1.6 });
      pushSlamLog('Sạc đầy 100% pin!');
      arenaSpeak('[SLAM] Đã sạc đầy 100% pin!');
      slamStage =
        slamMissionQueue.length > 0 || slamNav.foods.some((f) => !f.eaten)
          ? 'EXPLORE_OR_SEEK'
          : 'IDLE_DONE';
      phaseTimer = 0;
      emitSlamTelemetry();
    }
  } else {
    // IDLE_DONE
    setRealMicroDuckJawOverride(null);
    const gaze = slamGazeCtrl.update(rx, ry, ryaw, null, null, 'IDLE_DONE', elapsed);
    setRlPolicy('stand');
    setRlCommand({
      vx: pushRec.dvx,
      vy: pushRec.dvy,
      wz: 0,
      headYaw: gaze.headYaw,
      headPitch: gaze.headPitch,
    });
  }
}

function playCuriousQuackSoundIfAny() {
  playDuckQuackSound(appState.posX);
}

export function slamLoadPreset(preset: SlamPresetId) {
  slamNav.loadPreset(preset);
  slamDynObs = createDynamicObstacleForPreset(preset);
  slamDynObs.active = slamDynObsEnabled;
  slamScore = 0;
  slamBatteryPct = 100;
  slamTargetFoodId = null;
  slamCarryingFoodId = null;
  slamStage = 'EXPLORE_OR_SEEK';
  slamScanAccumSec = 0.2;
  slamPlanAccumSec = 0.2;
  slamStuckTimer = 0;
  slamAmclDisplayTimer = 0;
  slamCustomGoal = null;
  slamMissionQueue = [];
  slamAmclParticles = [];
  slamLastAstarPath = [];
  slamLastDwaTraj = [];
  slamLastDwaCandidates = [];
  slamLastGoalPos = null;
  slamLastGoalKind = 'none';
  slamIcpErrorCm = 0;
  slamDriftCm = 0;
  slamCmdSmoother.reset();
  slamGazeCtrl.reset();
  slamOdom.reset(slamNav.spawnPose);
  slamLoopMgr.reset();

  if (arenaActive && arenaMode === 'slam_foraging') {
    resetMicroDuckRlAtPose(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      false
    );
    slamLastRobotPose = { ...slamNav.spawnPose };
    slamEstPose = { ...slamNav.spawnPose };
    slamOdomPose = { ...slamNav.spawnPose };
    slamStuckRefPos = { xMj: slamNav.spawnPose.x, yMj: slamNav.spawnPose.y };
    slamTrail = [{ xMj: slamNav.spawnPose.x, yMj: slamNav.spawnPose.y }];
    slamLastLidarRays = slamNav.scanLidar2d(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      slamSimToReal
    );
    slamNav.updateMapLogOdds(slamNav.spawnPose.x, slamNav.spawnPose.y, slamLastLidarRays);
    slamNav.detectFoodsInFov(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw
    );
    slamLastCameraFrame = slamNav.renderDuckEyeFrame(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw,
      0,
      slamDynObsEnabled ? slamDynObs : undefined
    );
    rebuildSlamWalls3d();
    rebuildSlamKeepOut3d();
    rebuildSlamDock3d();
    rebuildSlamFoods3d();
    updateSlamDynObsVisual();
    updateSlamLidarAndPathVisuals(
      slamNav.spawnPose.x,
      slamNav.spawnPose.y,
      slamNav.spawnPose.yaw
    );
    pushSlamLog(`Nạp bản đồ preset: ${preset}`);
    setRlPolicy(slamPaused ? 'stand' : 'velocity', { autoReturnPolicy: null, durationSec: 0 });
    emitSlamTelemetry();
  }
}

export function slamSetPaused(paused: boolean) {
  slamPaused = paused;
  if (arenaActive && arenaMode === 'slam_foraging') {
    if (paused) {
      setRlPolicy('stand');
      setRlCommand({ vx: 0, vy: 0, wz: 0 });
      pushSlamLog('Tạm dừng mô phỏng SLAM');
    } else if (slamStage === 'EXPLORE_OR_SEEK' || slamStage === 'APPROACH_FOOD' || slamStage === 'GO_DOCK' || slamStage === 'CARRY_TO_DOCK') {
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      pushSlamLog('Tiếp tục mô phỏng SLAM');
    }
    emitSlamTelemetry();
  }
}

export function slamIsPaused(): boolean {
  return slamPaused;
}

export function slamEditWallAtCell(col: number, row: number, isWall: boolean, brushRadius = 0): boolean {
  if (isWall) {
    const rCell = worldToGrid(slamLastRobotPose.x, slamLastRobotPose.y);
    if (Math.abs(rCell.col - col) <= 1 + brushRadius && Math.abs(rCell.row - row) <= 1 + brushRadius) {
      return false;
    }
  }
  const changed = slamNav.setWallCell(col, row, isWall, brushRadius);
  if (changed && arenaActive && arenaMode === 'slam_foraging') {
    rebuildSlamWalls3d();
    if (slamKeepOutSyncedVersion !== slamNav.keepOutVersion) {
      rebuildSlamKeepOut3d();
    }
    if (slamFoodsSyncedVersion !== slamNav.foodsVersion) {
      rebuildSlamFoods3d();
    }
    slamPlanAccumSec = 0.25;
    slamScanAccumSec = 0.2;
    emitSlamTelemetry();
  }
  return changed;
}

export function slamEditKeepOutAtCell(col: number, row: number, active: boolean, brushRadius = 0): boolean {
  const changed = slamNav.setKeepOutCell(col, row, active, brushRadius);
  if (changed && arenaActive && arenaMode === 'slam_foraging') {
    rebuildSlamKeepOut3d();
    slamPlanAccumSec = 0.25;
    emitSlamTelemetry();
  }
  return changed;
}

export function slamSetControlMode(mode: SlamControlMode) {
  slamControlMode = mode;
  slamTeleopInput = { vx: 0, vy: 0, wz: 0 };
  if (mode === 'explore_only' || mode === 'auto_forage') {
    if (slamStage === 'IDLE_DONE') {
      slamStage = 'EXPLORE_OR_SEEK';
    }
  } else if (mode === 'goto_goal') {
    slamStage = 'EXPLORE_OR_SEEK';
  }
  slamPlanAccumSec = 0.25;
  pushSlamLog(`Chuyển chế độ: ${mode}`);
  emitSlamTelemetry();
}

export function slamSetWaypointAtCell(col: number, row: number): boolean {
  if (col <= 0 || col >= SLAM_COLS - 1 || row <= 0 || row >= SLAM_ROWS - 1) return false;
  if (slamNav.trueWalls[row * SLAM_COLS + col] === 1 || slamNav.keepOutGrid[row * SLAM_COLS + col] === 1) {
    return false;
  }
  slamCustomGoal = gridToWorld(col, row);
  slamControlMode = 'goto_goal';
  slamStage = 'EXPLORE_OR_SEEK';
  slamPlanAccumSec = 0.25;
  pushSlamLog(`Đặt Waypoint (${slamCustomGoal.xMj.toFixed(2)}, ${slamCustomGoal.yMj.toFixed(2)})`);
  emitSlamTelemetry();
  return true;
}

export function slamTriggerAmclRelocalize(): SlamPose2D | null {
  if (!arenaActive || arenaMode !== 'slam_foraging') return null;
  const rays = slamNav.scanLidar2d(
    slamLastRobotPose.x,
    slamLastRobotPose.y,
    slamLastRobotPose.yaw,
    slamSimToReal
  );
  const localPts = slamNav.extractLocalHitPoints(
    slamLastRobotPose.x,
    slamLastRobotPose.y,
    slamLastRobotPose.yaw,
    rays
  );
  const res = slamAmcl.relocalize(slamNav.slamGrid, localPts, 3);
  slamAmclParticles = res.particles;
  slamAmclDisplayTimer = 4.5;
  if (res.bestPose) {
    slamEstPose = res.bestPose;
    slamOdom.reset(res.bestPose);
    slamOdomPose = { ...res.bestPose };
    slamDriftCm =
      Math.round(
        Math.hypot(res.bestPose.x - slamLastRobotPose.x, res.bestPose.y - slamLastRobotPose.y) * 1000
      ) / 10;
    pushSlamLog(`AMCL định vị lại (lệch ${slamDriftCm} cm)`);
  } else {
    pushSlamLog('AMCL cần quét thêm bản đồ trước khi định vị');
  }
  emitSlamTelemetry();
  return res.bestPose;
}

export function slamKidnapAndRelocalizeAtCell(col: number, row: number): boolean {
  if (col <= 1 || col >= SLAM_COLS - 2 || row <= 1 || row >= SLAM_ROWS - 2) return false;
  if (slamNav.trueWalls[row * SLAM_COLS + col] === 1) return false;
  const target = gridToWorld(col, row);
  const newYaw = (Math.random() * 2 - 1) * Math.PI;
  resetMicroDuckRlAtPose(target.xMj, target.yMj, newYaw, false);
  slamLastRobotPose = { x: target.xMj, y: target.yMj, yaw: newYaw };
  slamOdom.syncGt(slamLastRobotPose);
  const scr = projectMjToScreen(target.xMj, target.yMj, 0.06);
  spawnShockwave(scr.x, scr.y, 0xfacc15);
  pushSlamLog('Nhấc & thả vịt sang vị trí mới -> chạy AMCL!');
  slamTriggerAmclRelocalize();
  return true;
}

export function slamSetSimToReal(enabled: boolean) {
  slamSimToReal = enabled;
  if (!enabled) {
    slamEstPose = { ...slamLastRobotPose };
    slamOdomPose = { ...slamLastRobotPose };
    slamOdom.reset(slamLastRobotPose);
    slamIcpErrorCm = 0;
    slamDriftCm = 0;
  } else {
    slamOdom.reset(slamEstPose);
  }
  pushSlamLog(`Sim-to-Real (Noisy Odom + ICP): ${enabled ? 'BẬT' : 'TẮT'}`);
  emitSlamTelemetry();
}

export function slamSetDynamicObstacleEnabled(enabled: boolean) {
  slamDynObsEnabled = enabled;
  slamDynObs.active = enabled;
  updateSlamDynObsVisual();
  pushSlamLog(`Vật cản động DWA: ${enabled ? 'BẬT' : 'TẮT'}`);
  emitSlamTelemetry();
}

export function slamSetCarryToDock(enabled: boolean) {
  slamCarryToDock = enabled;
  pushSlamLog(`Tha đồ ăn về trạm: ${enabled ? 'BẬT' : 'TẮT'}`);
  emitSlamTelemetry();
}

export function slamCommandGoDock() {
  if (!arenaActive || arenaMode !== 'slam_foraging') return;
  slamControlMode = 'auto_forage';
  slamStage = 'GO_DOCK';
  phaseTimer = 0;
  slamPlanAccumSec = 0.25;
  pushSlamLog('Lệnh thủ công: Về trạm sạc pin');
  emitSlamTelemetry();
}

export function slamTriggerPushTest() {
  if (!arenaActive || arenaMode !== 'slam_foraging') return;
  const sideSign = Math.random() < 0.5 ? -1 : 1;
  const rx = slamLastRobotPose.x;
  const ry = slamLastRobotPose.y;
  const ryaw = slamLastRobotPose.yaw;
  const nx = -Math.sin(ryaw) * sideSign;
  const ny = Math.cos(ryaw) * sideSign;
  applyExternalImpulse(
    nx * 0.68,
    ny * 0.68,
    0.14,
    -ny * 6.8,
    nx * 6.8,
    sideSign * 2.2
  );
  slamPushTestBoostTimer = 1.1;
  const scr = projectMjToScreen(rx, ry, 0.08);
  spawnShockwave(scr.x, scr.y, 0xf97316);
  spawnParticles(scr.x, scr.y, 12, 0xf97316);
  pushSlamLog('Day thu manh -> kich hoat phan xa IMU / Standup!');
  arenaSpeak('[SLAM] Day thu MicroDuck! Kiem tra phan xa giu thang bang va tu dung day.');
  emitSlamTelemetry();
}

export function slamSetTeleopInput(vx: number, vy: number, wz: number) {
  slamTeleopInput = { vx, vy, wz };
}

export function slamRunNlMission(text: string): string {
  const parsed = parseSlamMissionCommand(text, slamNav);
  if (parsed.immediateAction === 'push') {
    slamTriggerPushTest();
    return parsed.summary;
  }
  if (parsed.immediateAction === 'amcl') {
    slamTriggerAmclRelocalize();
    return parsed.summary;
  }
  if (parsed.immediateAction === 'add_food') {
    slamSpawnRandomFoods(3);
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_empty') {
    slamLoadPreset('empty');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_u_maze') {
    slamLoadPreset('u_maze');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_mini_office') {
    slamLoadPreset('mini_office');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_warehouse') {
    slamLoadPreset('warehouse');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_spiral_lab') {
    slamLoadPreset('spiral_lab');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_apartment') {
    slamLoadPreset('apartment');
    return parsed.summary;
  }
  if (parsed.immediateAction === 'preset_random_maze') {
    slamLoadPreset('random_maze');
    return parsed.summary;
  }

  slamMissionQueue = parsed.steps;
  slamControlMode = 'auto_forage';
  slamStage = 'EXPLORE_OR_SEEK';
  slamPaused = false;
  slamPlanAccumSec = 0.25;
  pushSlamLog(parsed.summary);
  arenaSpeak(`[SLAM] ${parsed.summary}`);
  emitSlamTelemetry();
  return parsed.summary;
}

export function slamExportMapJson(): string {
  return slamNav.exportMapJson();
}

export function slamImportMapJson(raw: string): boolean {
  const ok = slamNav.importMapJson(raw);
  if (!ok) return false;
  slamScore = 0;
  slamTargetFoodId = null;
  slamCarryingFoodId = null;
  slamStage = 'EXPLORE_OR_SEEK';
  slamLastAstarPath = [];
  slamLastDwaTraj = [];
  slamLastDwaCandidates = [];
  slamLastGoalPos = null;
  slamLastGoalKind = 'none';
  slamTrail = [{ xMj: slamNav.spawnPose.x, yMj: slamNav.spawnPose.y }];
  slamOdom.reset(slamNav.spawnPose);
  slamLoopMgr.reset();
  if (arenaActive && arenaMode === 'slam_foraging') {
    resetMicroDuckRlAtPose(slamNav.spawnPose.x, slamNav.spawnPose.y, slamNav.spawnPose.yaw, false);
    slamLastRobotPose = { ...slamNav.spawnPose };
    slamEstPose = { ...slamNav.spawnPose };
    slamOdomPose = { ...slamNav.spawnPose };
    rebuildSlamWalls3d();
    rebuildSlamKeepOut3d();
    rebuildSlamDock3d();
    rebuildSlamFoods3d();
    slamScanAccumSec = 0.2;
    slamPlanAccumSec = 0.25;
    pushSlamLog('Đã nạp bản đồ đã lưu!');
    emitSlamTelemetry();
  }
  return true;
}

export function slamSpawnFoodAtCell(col: number, row: number): SlamFoodItem | null {
  const item = slamNav.addFoodAtCell(col, row);
  if (item && arenaActive && arenaMode === 'slam_foraging') {
    rebuildSlamFoods3d();
    if (slamStage === 'IDLE_DONE') {
      slamStage = 'EXPLORE_OR_SEEK';
    }
    slamScanAccumSec = 0.2;
    slamPlanAccumSec = 0.25;
    emitSlamTelemetry();
  }
  return item;
}

export function slamSpawnRandomFoods(count = 3): number {
  const added = slamNav.spawnRandomFoods(count, slamLastRobotPose.x, slamLastRobotPose.y);
  if (added > 0 && arenaActive && arenaMode === 'slam_foraging') {
    rebuildSlamFoods3d();
    if (slamStage === 'IDLE_DONE') {
      slamStage = 'EXPLORE_OR_SEEK';
    }
    slamScanAccumSec = 0.2;
    slamPlanAccumSec = 0.25;
    emitSlamTelemetry();
  }
  return added;
}

export function slamResetMapAndScan() {
  slamNav.resetSlamMemory();
  slamLastAstarPath = [];
  slamLastDwaTraj = [];
  slamLastGoalPos = null;
  slamLastGoalKind = 'none';
  if (arenaActive && arenaMode === 'slam_foraging') {
    slamLastLidarRays = slamNav.scanLidar2d(
      slamLastRobotPose.x,
      slamLastRobotPose.y,
      slamLastRobotPose.yaw
    );
    slamNav.updateMapLogOdds(slamLastRobotPose.x, slamLastRobotPose.y, slamLastLidarRays);
    slamNav.detectFoodsInFov(
      slamLastRobotPose.x,
      slamLastRobotPose.y,
      slamLastRobotPose.yaw
    );
    rebuildSlamFoods3d();
    updateSlamLidarAndPathVisuals(
      slamLastRobotPose.x,
      slamLastRobotPose.y,
      slamLastRobotPose.yaw
    );
    if (slamStage === 'IDLE_DONE' && slamNav.foods.some((f) => !f.eaten)) {
      slamStage = 'EXPLORE_OR_SEEK';
    }
    slamPlanAccumSec = 0.25;
    emitSlamTelemetry();
  }
}

export function slamGetSnapshot(): SlamSnapshot | null {
  if (!arenaActive || arenaMode !== 'slam_foraging') return null;
  return buildSlamSnapshot();
}
