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
import { playJumpSound, playSuccessChimeSound, playWhooshSound, playDuckQuackSound } from './soundFx';
import { MICRODUCK_METERS_TO_PX } from '../characters/microduck/microduckRealModel';
import {
  applyExternalImpulse,
  getActiveRlPolicy,
  getMicroDuckImuReading,
  getMicroDuckTrunkVelocity,
  getRlBallState,
  getRlGroundPickPhase,
  getRlRivalFrame,
  hideRlBall,
  isMicroDuckFallenOrStandingUp,
  isMicroDuckRlReady,
  isRlPolicyLoaded,
  nudgeMicroDuckPosition,
  nudgeRlRivalPosition,
  preloadRlPolicy,
  resetMicroDuckRlAtPose,
  resetRlRivalAtPose,
  setRlArenaBounds,
  setRlArenaMode,
  setRlBallWorldPose,
  setRlCommand,
  setRlPolicy,
  setRlRivalActive,
  setRlRivalCommand,
  setRlRivalPolicy,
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
  createRealMicroDuckRivalVisuals,
  getRealMicroDuckFootWorldPos,
  getRealMicroDuckMouthTipWorldPos,
  setRealMicroDuckJawOverride,
  updateRealMicroDuckRivalVisuals,
  type RealMicroDuckRivalVisuals,
} from '../characters/microduck/microduckRealModel';

export type RlArenaMode =
  | 'ball_kick'
  | 'ball_duel'
  | 'ball_fetch'
  | 'ground_pick'
  | 'step_up'
  | 'slam_foraging'
  | 'roller_rink';

type BallKickPhase = 'APPROACH' | 'PLANT_AIM' | 'KICK' | 'WATCH_BALL';
type BallFetchStage = 'DROP_BOUNCE' | 'APPROACH' | 'PICK' | 'RETURN_HOME' | 'VANISH_DONE';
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
  if (arenaMode === 'ball_fetch') return 1.0;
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
const BALL_OFFSET_X = 0.088;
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
let ballFetchStage: BallFetchStage = 'DROP_BOUNCE';
let fetchHomeXMj = 0;
let fetchHomeYMj = 0;
let fetchMinXMj = -0.36;
let fetchMaxXMj = 0.04;
let fetchMinYMj = -0.58;
let fetchMaxYMj = 0.58;
let fetchPrevBallVz = 0;
let fetchBounceCount = 0;
let fetchCarryingBall = false;
let fetchVanishSparkled = false;
const FETCH_BALL_RADIUS_PX = 8.2; // ~16.4px diameter (half size): cute ping-pong ball that fits cleanly in MicroDuck's beak!
const FETCH_BALL_BEAK_SCALE = 0.95;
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
let kickContactBoosted = false;
let kickPrevBallSpd = 0;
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
let ballDuelGroup: THREE.Group | null = null;
let ballSharedGroup: THREE.Group | null = null;
let pickGroup: THREE.Group | null = null;
let stepGroup: THREE.Group | null = null;
let stepBeaconMats: THREE.MeshStandardMaterial[] = [];
let stepLandingRingMesh: THREE.Mesh | null = null;
let rollerRinkGroup: THREE.Group | null = null;
let goalBackNetMesh: THREE.Mesh | null = null;
let goalBackNetBaseX = 0;
let duelRightNetMesh: THREE.Mesh | null = null;
let duelRightNetBaseX = 0;
let duelLeftNetMesh: THREE.Mesh | null = null;
let duelLeftNetBaseX = 0;
let duelRightPostMats: THREE.MeshStandardMaterial[] = [];
let duelLeftPostMats: THREE.MeshStandardMaterial[] = [];
let duelRightGoalFlash = 0;
let duelLeftGoalFlash = 0;
let duelScore1 = 0;
let duelScore2 = 0;
let duelMatchState: 'PLAYING' | 'GOAL_CELEBRATE' = 'PLAYING';
let duelGoalScorer: 1 | 2 | 0 = 0;
let duelStateTimer = 0;
let duelScoreboardCanvas: HTMLCanvasElement | null = null;
let duelScoreboardTex: THREE.CanvasTexture | null = null;
let duelDuck1RingMesh: THREE.Mesh | null = null;

interface RivalDuckPlayer {
  phase: 'APPROACH' | 'PLANT_AIM' | 'KICK';
  phaseTimer: number;
  kickSide: 'left' | 'right';
  kickContactBoosted: boolean;
  kickPrevBallSpd: number;
  visuals: RealMicroDuckRivalVisuals | null;
  ringMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  twinSignature: string;
}

let rivalDuck: RivalDuckPlayer | null = null;
let arenaSoccerBallMesh: THREE.Group | null = null;
let arenaFetchBallMesh: THREE.Group | null = null;
let arenaFetchTargetRing: THREE.Mesh | null = null;
let ballShadowMesh: THREE.Mesh | null = null;
let ballTrailLine: THREE.Line | null = null;
let ballTrailPositions: Float32Array | null = null;
const ballTrailPts: Array<{ x: number; y: number; z: number }> = [];
const BALL_TRAIL_MAX = 20;

interface RollerConeBody {
  homeXMj: number;
  homeYMj: number;
  xMj: number;
  yMj: number;
  zMj: number;
  vx: number;
  vy: number;
  vz: number;
  tiltAngle: number;
  tiltVel: number;
  fallDirThreeY: number;
  settled: boolean;
  knocked: boolean;
  hitCooldown: number;
  rootGroup: THREE.Group;
  fallDirPivot: THREE.Group;
  tiltPivot: THREE.Group;
  shadowMesh: THREE.Mesh;
}

interface RollerLimboBarBody {
  xMj: number;
  yMj: number;
  zMj: number;
  vx: number;
  vy: number;
  vz: number;
  pitch: number;
  yaw: number;
  vPitch: number;
  vYaw: number;
  knocked: boolean;
  mesh: THREE.Mesh;
}

let rollerConeBodies: RollerConeBody[] = [];
let rollerLimboBarBody: RollerLimboBarBody | null = null;
let rollerPostHitCooldown = 0;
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
  { xMj: -0.22, yMj: -0.78 },
  { xMj: -0.02, yMj: -0.46 },
  { xMj: -0.22, yMj: -0.14 },
  { xMj: -0.02, yMj: 0.18 },
  { xMj: -0.22, yMj: 0.50 },
  { xMj: -0.02, yMj: 0.80 },
];
const ROLLER_LIMBO_X_MJ = 0.24;
const ROLLER_LIMBO_Y_MJ = 0.0;
const ROLLER_LIMBO_HALF_SPAN_X = 0.145;
const ROLLER_LIMBO_HEIGHT_M = 0.155;
const ROLLER_SLALOM_WAYPOINTS: ReadonlyArray<{ xMj: number; yMj: number }> = [
  { xMj: -0.35, yMj: -0.96 },
  { xMj: -0.35, yMj: -0.76 },
  { xMj: 0.11, yMj: -0.46 },
  { xMj: -0.35, yMj: -0.14 },
  { xMj: 0.11, yMj: 0.18 },
  { xMj: -0.35, yMj: 0.50 },
  { xMj: 0.11, yMj: 0.80 },
  { xMj: 0.22, yMj: 1.04 },
  { xMj: ROLLER_LIMBO_X_MJ, yMj: 0.64 },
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
  if (arenaMode === 'ball_fetch') {
    // Keep 3D fetch floor anchored directly on the desktop taskbar right where the duck stands (zero jump/teleport!)
    const padX = Math.min(appState.W * 0.34, 0.38 * s + 24);
    arenaCenterX = THREE.MathUtils.clamp(appState.posX, padX, Math.max(padX, appState.W - padX));
    arenaCenterY = getDesktopFloorY();
    return;
  }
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
  targetYaw: number,
  opts?: { posTol?: number; yawTol?: number }
): { vx: number; vy: number; wz: number; arrived: boolean; dist: number; yawErr: number } {
  const posTol = opts?.posTol ?? 0.056;
  const yawTol = opts?.yawTol ?? 0.24;
  const dx = tx - rx;
  const dy = ty - ry;
  const dist = Math.hypot(dx, dy);
  const finalYawErr = wrapPi(targetYaw - ryaw);

  if (dist > Math.max(0.068, posTol + 0.022)) {
    const angleToTarget = Math.atan2(dy, dx);
    const yawErr = wrapPi(angleToTarget - ryaw);
    if (Math.abs(yawErr) > 0.62) {
      const turnRate = Math.max(0.68, Math.min(1.25, Math.abs(yawErr) * 1.45));
      return {
        vx: 0.04,
        vy: 0,
        wz: Math.sign(yawErr) * turnRate,
        arrived: false,
        dist,
        yawErr: finalYawErr,
      };
    }
    const rawFwd =
      THREE.MathUtils.clamp(dist * 1.15, 0.16, 0.32) * Math.max(0.42, Math.cos(yawErr));
    const forwardSpeed = Math.max(0.13, rawFwd);
    return {
      vx: forwardSpeed,
      vy: 0,
      wz: THREE.MathUtils.clamp(yawErr * 1.45, -1.15, 1.15),
      arrived: false,
      dist,
      yawErr: finalYawErr,
    };
  }

  const arrived = dist < posTol && Math.abs(finalYawErr) < yawTol;
  if (arrived) {
    return { vx: 0, vy: 0, wz: 0, arrived: true, dist, yawErr: finalYawErr };
  }

  // Fine-alignment zone: enforce minimum actuation above velstand.onnx stand deadzone
  const localFwd = Math.cos(ryaw) * dx + Math.sin(ryaw) * dy;
  const localLeft = -Math.sin(ryaw) * dx + Math.cos(ryaw) * dy;
  let vx = THREE.MathUtils.clamp(localFwd * 2.4, -0.14, 0.16);
  let vy = THREE.MathUtils.clamp(localLeft * 2.2, -0.12, 0.12);
  let wz = THREE.MathUtils.clamp(finalYawErr * 1.9, -1.2, 1.2);

  if (Math.abs(localFwd) > posTol * 0.38 && Math.abs(vx) < 0.11) {
    vx = Math.sign(localFwd) * 0.11;
  }
  if (Math.abs(localLeft) > posTol * 0.38 && Math.abs(vy) < 0.085) {
    vy = Math.sign(localLeft) * 0.085;
  }
  if (Math.abs(finalYawErr) > yawTol * 0.72 && Math.abs(wz) < 0.52) {
    wz = Math.sign(finalYawErr) * 0.52;
  }
  if (Math.abs(vx) < 0.09 && Math.abs(vy) < 0.07 && Math.abs(wz) < 0.45) {
    if (dist >= posTol) {
      if (Math.abs(localFwd) >= Math.abs(localLeft)) {
        vx = (localFwd >= 0 ? 1 : -1) * 0.115;
      } else {
        vy = (localLeft >= 0 ? 1 : -1) * 0.09;
      }
    } else {
      wz = (finalYawErr >= 0 ? 1 : -1) * 0.56;
    }
  }

  return { vx, vy, wz, arrived: false, dist, yawErr: finalYawErr };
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
  parent.add(sg);
  soccerGroup = sg;

  // Shared world-fixed soccer ball, contact shadow & motion trail (used by both ball_kick & ball_duel)
  const bsg = new THREE.Group();
  bsg.name = 'rl_arena_ball_shared_layer';
  const ballGroup = new THREE.Group();
  const radiusPx = BALL_RADIUS * MICRODUCK_METERS_TO_PX;
  const ballSphere = new THREE.Mesh(
    new THREE.SphereGeometry(radiusPx, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.36,
      metalness: 0.06,
    })
  );
  ballGroup.add(ballSphere);
  const patchMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.40,
    metalness: 0.08,
  });
  const stripe1 = new THREE.Mesh(
    new THREE.TorusGeometry(radiusPx * 0.96, radiusPx * 0.12, 8, 24),
    patchMat
  );
  ballGroup.add(stripe1);
  const stripe2 = stripe1.clone();
  stripe2.rotation.y = Math.PI / 2;
  ballGroup.add(stripe2);
  ballGroup.visible = false;
  bsg.add(ballGroup);
  arenaSoccerBallMesh = ballGroup;

  // Dedicated vibrant 3D Fetch Ball (high contrast against both Light & Dark wallpapers, sized for beak grip!)
  const fetchBallGroup = new THREE.Group();
  fetchBallGroup.name = 'rl_arena_fetch_ball_3d';
  const fSphere = new THREE.Mesh(
    new THREE.SphereGeometry(FETCH_BALL_RADIUS_PX, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0xa3e635, // Vivid tennis volt green
      emissive: 0x4d7c0f,
      emissiveIntensity: 0.28,
      roughness: 0.30,
      metalness: 0.08,
    })
  );
  fetchBallGroup.add(fSphere);
  const fStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316, // Bright orange bands
    emissive: 0xc2410c,
    emissiveIntensity: 0.22,
    roughness: 0.34,
    metalness: 0.08,
  });
  const fBand1 = new THREE.Mesh(
    new THREE.TorusGeometry(FETCH_BALL_RADIUS_PX * 0.96, FETCH_BALL_RADIUS_PX * 0.14, 8, 24),
    fStripeMat
  );
  const fBand2 = fBand1.clone();
  fBand2.rotation.y = Math.PI / 2;
  fetchBallGroup.add(fBand1, fBand2);
  const fDotMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.12,
  });
  for (const dir of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(FETCH_BALL_RADIUS_PX * 0.19, 10, 8), fDotMat);
    dot.position.set(
      dir[0] * FETCH_BALL_RADIUS_PX * 0.88,
      dir[1] * FETCH_BALL_RADIUS_PX * 0.88,
      dir[2] * FETCH_BALL_RADIUS_PX * 0.88
    );
    fetchBallGroup.add(dot);
  }
  fetchBallGroup.traverse((obj) => {
    obj.frustumCulled = false;
    obj.renderOrder = 35;
  });
  fetchBallGroup.visible = false;
  bsg.add(fetchBallGroup);
  arenaFetchBallMesh = fetchBallGroup;

  arenaFetchTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(FETCH_BALL_RADIUS_PX * 1.15, FETCH_BALL_RADIUS_PX * 1.48, 28),
    new THREE.MeshBasicMaterial({
      color: 0x84cc16,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  arenaFetchTargetRing.rotation.x = -Math.PI / 2;
  arenaFetchTargetRing.position.set(0, 2.2, 0);
  arenaFetchTargetRing.frustumCulled = false;
  arenaFetchTargetRing.renderOrder = 30;
  arenaFetchTargetRing.visible = false;
  bsg.add(arenaFetchTargetRing);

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
  bsg.add(ballShadowMesh);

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
  bsg.add(ballTrailLine);
  ballTrailPts.length = 0;

  parent.add(bsg);
  ballSharedGroup = bsg;
}

function redrawDuelScoreboard(statusText?: string) {
  if (!duelScoreboardCanvas || !duelScoreboardTex) return;
  const ctx = duelScoreboardCanvas.getContext('2d');
  if (!ctx) return;
  const w = duelScoreboardCanvas.width;
  const h = duelScoreboardCanvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 18, 10, h - 36);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(w - 24, 18, 10, h - 36);

  ctx.textBaseline = 'middle';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.textAlign = 'left';
  ctx.fillText('VIT 1 (XANH)', 34, 48);
  ctx.fillStyle = '#fdba74';
  ctx.textAlign = 'right';
  ctx.fillText('VIT 2 (CAM)', w - 34, 48);

  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(`${duelScore1}  -  ${duelScore2}`, w * 0.5, 62);

  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle =
    duelMatchState === 'GOAL_CELEBRATE'
      ? '#facc15'
      : 'rgba(203, 213, 225, 0.9)';
  ctx.fillText(statusText || 'TRAN DAU 1v1 MUJOCO 3D', w * 0.5, h - 30);

  duelScoreboardTex.needsUpdate = true;
}

function buildMiniGoalMesh(
  dirSign: 1 | -1,
  accentHex: number,
  netHex: number
): {
  group: THREE.Group;
  postMat: THREE.MeshStandardMaterial;
  backNet: THREE.Mesh;
  backNetBaseX: number;
} {
  const goalX = dirSign * ARENA_GOAL_Y * MICRODUCK_METERS_TO_PX;
  const gw = ARENA_GOAL_HALF_W * MICRODUCK_METERS_TO_PX;
  const gh = ARENA_GOAL_HEIGHT * MICRODUCK_METERS_TO_PX;
  const gd = dirSign * ARENA_GOAL_DEPTH * MICRODUCK_METERS_TO_PX;
  const postR = 6.2;

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.35,
    emissive: accentHex,
    emissiveIntensity: 0.22,
  });

  const g = new THREE.Group();
  g.position.set(goalX, 0, 0);

  for (const sgn of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, gh, 14), postMat);
    post.position.set(0, gh * 0.5, sgn * gw);
    g.add(post);

    const backPost = new THREE.Mesh(
      new THREE.CylinderGeometry(postR * 0.72, postR * 0.72, gh * 0.92, 12),
      postMat
    );
    backPost.position.set(gd, gh * 0.46, sgn * gw);
    g.add(backPost);

    const sideBar = new THREE.Mesh(
      new THREE.CylinderGeometry(postR * 0.7, postR * 0.7, Math.abs(gd), 10),
      postMat
    );
    sideBar.rotation.z = Math.PI / 2;
    sideBar.position.set(gd * 0.5, gh * 0.94, sgn * gw);
    g.add(sideBar);

    const baseSide = new THREE.Mesh(
      new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, Math.abs(gd), 10),
      postMat
    );
    baseSide.rotation.z = Math.PI / 2;
    baseSide.position.set(gd * 0.5, postR * 0.65, sgn * gw);
    g.add(baseSide);
  }

  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(postR, postR, gw * 2 + postR * 2, 14),
    postMat
  );
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(0, gh, 0);
  g.add(crossbar);

  const rearBar = new THREE.Mesh(
    new THREE.CylinderGeometry(postR * 0.72, postR * 0.72, gw * 2, 12),
    postMat
  );
  rearBar.rotation.x = Math.PI / 2;
  rearBar.position.set(gd, gh * 0.92, 0);
  g.add(rearBar);

  const rearBase = new THREE.Mesh(
    new THREE.CylinderGeometry(postR * 0.65, postR * 0.65, gw * 2, 12),
    postMat
  );
  rearBase.rotation.x = Math.PI / 2;
  rearBase.position.set(gd, postR * 0.65, 0);
  g.add(rearBase);

  const netMat = new THREE.MeshBasicMaterial({
    color: netHex,
    transparent: true,
    opacity: 0.26,
    wireframe: true,
  });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gh * 0.9, 10, 6), netMat);
  backNet.rotation.y = Math.PI / 2;
  backNet.position.set(gd, gh * 0.45, 0);
  g.add(backNet);

  for (const sgn of [-1, 1]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(gd), gh * 0.9, 5, 6), netMat);
    sideNet.position.set(gd * 0.5, gh * 0.45, sgn * gw);
    g.add(sideNet);
  }
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(gd), gw * 2, 5, 10), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(gd * 0.5, gh * 0.94, 0);
  g.add(topNet);

  return { group: g, postMat, backNet, backNetBaseX: gd };
}

function buildBallDuelSubgroup(parent: THREE.Group) {
  const dg = new THREE.Group();
  dg.name = 'rl_arena_ball_duel_layer';
  duelRightPostMats = [];
  duelLeftPostMats = [];

  const rightGoal = buildMiniGoalMesh(1, 0xf97316, 0xfb923c);
  duelRightPostMats.push(rightGoal.postMat);
  duelRightNetMesh = rightGoal.backNet;
  duelRightNetBaseX = rightGoal.backNetBaseX;
  dg.add(rightGoal.group);

  const leftGoal = buildMiniGoalMesh(-1, 0x38bdf8, 0x38bdf8);
  duelLeftPostMats.push(leftGoal.postMat);
  duelLeftNetMesh = leftGoal.backNet;
  duelLeftNetBaseX = leftGoal.backNetBaseX;
  dg.add(leftGoal.group);

  const lineMat = new THREE.LineBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.42,
  });
  const halfX = ARENA_HALF_X * MICRODUCK_METERS_TO_PX;
  const goalY = ARENA_GOAL_Y * MICRODUCK_METERS_TO_PX;
  const midPts = [new THREE.Vector3(0, 2.2, -halfX), new THREE.Vector3(0, 2.2, halfX)];
  dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(midPts), lineMat));

  const borderPts = [
    new THREE.Vector3(-goalY, 2.0, -halfX),
    new THREE.Vector3(goalY, 2.0, -halfX),
    new THREE.Vector3(goalY, 2.0, halfX),
    new THREE.Vector3(-goalY, 2.0, halfX),
    new THREE.Vector3(-goalY, 2.0, -halfX),
  ];
  dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(borderPts), lineMat));

  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.115 * MICRODUCK_METERS_TO_PX, 0.125 * MICRODUCK_METERS_TO_PX, 36),
    new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.set(0, 2.1, 0);
  dg.add(centerRing);

  duelDuck1RingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.056 * MICRODUCK_METERS_TO_PX, 0.068 * MICRODUCK_METERS_TO_PX, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );
  duelDuck1RingMesh.rotation.x = -Math.PI / 2;
  duelDuck1RingMesh.position.set(0, 2.0, 0);
  dg.add(duelDuck1RingMesh);

  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 148;
  duelScoreboardCanvas = sbCanvas;
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  duelScoreboardTex = sbTex;
  redrawDuelScoreboard();

  const sbMat = new THREE.MeshBasicMaterial({
    map: sbTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sbPlane = new THREE.Mesh(new THREE.PlaneGeometry(250, 72), sbMat);
  sbPlane.position.set(0, 205, -halfX * 0.72);
  sbPlane.rotation.x = -ARENA_TILT_X * 0.82;
  dg.add(sbPlane);

  const rivalRing = new THREE.Mesh(
    new THREE.RingGeometry(0.056 * MICRODUCK_METERS_TO_PX, 0.068 * MICRODUCK_METERS_TO_PX, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    })
  );
  rivalRing.rotation.x = -Math.PI / 2;
  rivalRing.position.set(0.34 * MICRODUCK_METERS_TO_PX, 2.0, 0);
  dg.add(rivalRing);

  const rivalShadow = new THREE.Mesh(
    new THREE.CircleGeometry(30, 20),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rivalShadow.rotation.x = -Math.PI / 2;
  rivalShadow.position.set(0.34 * MICRODUCK_METERS_TO_PX, 1.5, 0);
  dg.add(rivalShadow);

  rivalDuck = {
    phase: 'APPROACH',
    phaseTimer: 0,
    kickSide: 'right',
    kickContactBoosted: false,
    kickPrevBallSpd: 0,
    visuals: null,
    ringMesh: rivalRing,
    shadowMesh: rivalShadow,
    twinSignature: '',
  };

  dg.visible = false;
  parent.add(dg);
  ballDuelGroup = dg;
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
  rollerConeBodies = [];
  rollerLimboBarBody = null;
  rollerPostHitCooldown = 0;

  // Pure floating 3D slalom cones & Limbo Bar (with real rigid-body collision & knock-over physics!)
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
    const rootGroup = new THREE.Group();
    rootGroup.position.set(c.yMj * MICRODUCK_METERS_TO_PX, 0, c.xMj * MICRODUCK_METERS_TO_PX);

    // Nested directional & tilt pivots prevent Euler gimbal-lock helicopter spinning when fallen
    const fallDirPivot = new THREE.Group();
    const tiltPivot = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(26, 4.5, 26), coneBaseMat);
    base.position.y = 2.25;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(10.5, 42, 16), coneOrangeMat);
    cone.position.y = 23.5;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 8.5, 16), coneWhiteMat);
    stripe.position.y = 24;
    tiltPivot.add(base, cone, stripe);
    fallDirPivot.add(tiltPivot);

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

    rootGroup.add(fallDirPivot, shadow);
    rg.add(rootGroup);

    rollerConeBodies.push({
      homeXMj: c.xMj,
      homeYMj: c.yMj,
      xMj: c.xMj,
      yMj: c.yMj,
      zMj: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      tiltAngle: 0,
      tiltVel: 0,
      fallDirThreeY: 0,
      settled: false,
      knocked: false,
      hitCooldown: 0,
      rootGroup,
      fallDirPivot,
      tiltPivot,
      shadowMesh: shadow,
    });
  }

  // Limbo Bar Archway on the return straight (solid steel posts + detachable physical crossbar!)
  const limboX = ROLLER_LIMBO_Y_MJ * MICRODUCK_METERS_TO_PX;
  const limboZ = ROLLER_LIMBO_X_MJ * MICRODUCK_METERS_TO_PX;
  const limboH = ROLLER_LIMBO_HEIGHT_M * MICRODUCK_METERS_TO_PX;
  const limboHalfSpanZ = ROLLER_LIMBO_HALF_SPAN_X * MICRODUCK_METERS_TO_PX;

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

  // Horizontal glowing crossbar (world-positioned inside rg so it can physically fall & tumble if hit!)
  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.2, limboHalfSpanZ * 2 + 12, 14),
    rollerLimboBarMat
  );
  bar.rotation.x = Math.PI / 2;
  bar.position.set(limboX, limboH, limboZ);
  rg.add(bar);
  rollerLimboBarBody = {
    xMj: ROLLER_LIMBO_X_MJ,
    yMj: ROLLER_LIMBO_Y_MJ,
    zMj: ROLLER_LIMBO_HEIGHT_M,
    vx: 0,
    vy: 0,
    vz: 0,
    pitch: 0,
    yaw: 0,
    vPitch: 0,
    vYaw: 0,
    knocked: false,
    mesh: bar,
  };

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
  buildBallDuelSubgroup(root);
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

function spawnFreshArenaBall(robotX = 0, robotY = -0.34) {
  // If the duck finished the previous round far forward near the goal, reset cleanly to the penalty run-up mark
  let rxCur = robotX;
  let ryCur = robotY;
  if (ryCur > 0.02 || Math.abs(rxCur) > 0.26) {
    resetMicroDuckRlAtPose(0, -0.34, Math.PI * 0.5, false);
    rxCur = 0;
    ryCur = -0.34;
  }

  // Spawn ball 0.30m-0.42m ahead of the duck: far enough for a crisp multi-step run-up, close enough for lively pacing
  let bestBx = 0;
  let bestBy = THREE.MathUtils.clamp(ryCur + 0.35, -0.02, 0.24);
  let bestScore = -1;

  for (let attempt = 0; attempt < 24; attempt++) {
    const bx = (Math.random() - 0.5) * 0.28; // [-0.14, +0.14] m
    const minBy = Math.max(-0.04, ryCur + 0.28);
    const maxBy = Math.min(0.24, ryCur + 0.41);
    const by = minBy + Math.random() * Math.max(0.06, maxBy - minBy);
    const distRobot = Math.hypot(bx - rxCur, by - ryCur);
    const inSweetBand = distRobot >= 0.30 && distRobot <= 0.42;
    const score = inSweetBand ? 20 - Math.abs(distRobot - 0.35) * 10 : 10 - Math.abs(distRobot - 0.35) * 10;
    if (score > bestScore) {
      bestScore = score;
      bestBx = bx;
      bestBy = by;
    }
    if (inSweetBand && by - ryCur >= 0.26) {
      break;
    }
  }

  activeKickSide =
    bestBx > 0.02
      ? 'left'
      : bestBx < -0.02
        ? 'right'
        : activeKickSide === 'right'
          ? 'left'
          : 'right';
  setRlBallWorldPose(bestBx, bestBy, BALL_RADIUS, 0, 0, 0);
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
  ballDuelGroup = null;
  ballSharedGroup = null;
  duelRightNetMesh = null;
  duelLeftNetMesh = null;
  duelRightPostMats = [];
  duelLeftPostMats = [];
  duelScoreboardCanvas = null;
  if (duelScoreboardTex) {
    duelScoreboardTex.dispose();
    duelScoreboardTex = null;
  }
  duelDuck1RingMesh = null;
  rivalDuck = null;
  pickGroup = null;
  stepGroup = null;
  stepBeaconMats = [];
  stepLandingRingMesh = null;
  rollerRinkGroup = null;
  rollerConeBodies = [];
  rollerLimboBarBody = null;
  rollerPostHitCooldown = 0;
  goalBackNetMesh = null;
  arenaSoccerBallMesh = null;
  arenaFetchBallMesh = null;
  arenaFetchTargetRing = null;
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

  const origPosX = appState.posX;
  const prevMode = arenaMode;
  const alreadyOpen = arenaActive && arenaGroup !== null && (mode !== 'ball_fetch' || arenaFetchBallMesh !== null);
  arenaMode = mode;
  autoRoamSession = options?.autoRoam ?? false;
  phaseTimer = 0;
  sessionElapsed = 0;
  roundsCompleted = 0;

  if (!alreadyOpen) {
    buildArenaStage();
    // Place robot cleanly on left side of arena facing +Y_mj (Screen RIGHT)
    setRlArenaMode(true);
    if (mode !== 'slam_foraging' && mode !== 'ball_fetch') {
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
  if (ballDuelGroup) ballDuelGroup.visible = mode === 'ball_duel';
  if (ballSharedGroup) {
    ballSharedGroup.visible = mode === 'ball_kick' || mode === 'ball_duel' || mode === 'ball_fetch';
  }
  if (arenaSoccerBallMesh) {
    arenaSoccerBallMesh.scale.setScalar(1);
    if (mode === 'ball_fetch') arenaSoccerBallMesh.visible = false;
  }
  if (arenaFetchBallMesh) {
    arenaFetchBallMesh.scale.setScalar(1);
    arenaFetchBallMesh.visible = mode === 'ball_fetch';
  }
  if (arenaFetchTargetRing) {
    arenaFetchTargetRing.visible = mode === 'ball_fetch';
  }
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
  setRlRivalActive(mode === 'ball_duel');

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
  } else if (mode === 'ball_fetch') {
    setRlArenaBounds(0.42, 0.68);
    clearCollectibles();
    clearBallTrail();
    void preloadRlPolicy('ground_pick');
    setRealMicroDuckJawOverride(null);

    const sPx = getEffectiveScalePxPerM();
    const startYMj = THREE.MathUtils.clamp((origPosX - arenaCenterX) / sPx, -0.40, 0.40);
    const startXMj = 0;

    if (!alreadyOpen || prevMode !== 'ball_fetch') {
      resetMicroDuckRlAtPose(startXMj, startYMj, 0, false);
    }

    fetchHomeXMj = startXMj;
    fetchHomeYMj = startYMj;
    fetchMinXMj = -0.34;
    fetchMaxXMj = 0.04;

    // Never drop the ball behind an open Right Action Panel!
    let safeMaxScreenX = appState.W - 84;
    const rightPanelEl =
      typeof document !== 'undefined' ? document.getElementById('right-action-panel') : null;
    if (rightPanelEl) {
      const rect = rightPanelEl.getBoundingClientRect();
      if (rect.width > 40 && rect.left < appState.W - 20 && rect.left > 280) {
        safeMaxScreenX = Math.min(safeMaxScreenX, rect.left - 36);
      }
    }
    fetchMinYMj = Math.max(-0.62, (84 - arenaCenterX) / sPx);
    fetchMaxYMj = Math.min(0.62, (safeMaxScreenX - arenaCenterX) / sPx);
    if (fetchMaxYMj < fetchMinYMj + 0.24) {
      fetchMinYMj = Math.max(-0.64, startYMj - 0.42);
      fetchMaxYMj = Math.min(0.64, startYMj + 0.12);
    }

    fetchCarryingBall = false;
    fetchVanishSparkled = false;
    fetchBounceCount = 0;
    fetchPrevBallVz = 0;
    ballFetchStage = 'DROP_BOUNCE';

    // Drop the ball from above into the visible 3D space AROUND the duck's current spot
    const spaceRight = fetchMaxYMj - startYMj;
    const spaceLeft = startYMj - fetchMinYMj;
    let dropX = -0.14;
    let dropY = startYMj + (spaceRight >= spaceLeft ? 0.24 : -0.24);
    for (let attempt = 0; attempt < 24; attempt++) {
      const sideBias =
        spaceRight < 0.20 ? -1 : spaceLeft < 0.20 ? 1 : Math.random() < 0.5 ? 1 : -1;
      const candY = startYMj + sideBias * (0.18 + Math.random() * 0.26);
      const candX = -0.04 - Math.random() * 0.26;
      if (
        candY >= fetchMinYMj + 0.05 &&
        candY <= fetchMaxYMj - 0.05 &&
        Math.hypot(candX - startXMj, candY - startYMj) >= 0.20
      ) {
        dropX = candX;
        dropY = candY;
        break;
      }
    }
    dropX = THREE.MathUtils.clamp(dropX, fetchMinXMj + 0.04, fetchMaxXMj - 0.02);
    dropY = THREE.MathUtils.clamp(dropY, fetchMinYMj + 0.05, fetchMaxYMj - 0.05);
    const dropZ = 0.42 + Math.random() * 0.14;

    // Realistic 3D toss velocity so the ball bounces on the 3D floor and rolls around the duck
    const outAng =
      Math.atan2(dropY - startYMj, dropX - startXMj) +
      (Math.random() < 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.65);
    const tossSpd = 0.36 + Math.random() * 0.28;
    let vx0 = Math.cos(outAng) * tossSpd;
    let vy0 = Math.sin(outAng) * tossSpd;
    if (dropX > fetchMaxXMj - 0.08 && vx0 > 0) vx0 = -Math.abs(vx0) * 0.7;
    if (dropX < fetchMinXMj + 0.08 && vx0 < 0) vx0 = Math.abs(vx0) * 0.7;
    if (dropY > fetchMaxYMj - 0.12 && vy0 > 0) vy0 = -Math.abs(vy0) * 0.7;
    if (dropY < fetchMinYMj + 0.12 && vy0 < 0) vy0 = Math.abs(vy0) * 0.7;
    const vz0 = 0.06 + Math.random() * 0.14;

    setRlBallWorldPose(dropX, dropY, dropZ, vx0, vy0, vz0);
    if (arenaFetchBallMesh) {
      arenaFetchBallMesh.visible = true;
      arenaFetchBallMesh.scale.setScalar(1);
      arenaFetchBallMesh.position.set(
        dropY * MICRODUCK_METERS_TO_PX,
        dropZ * MICRODUCK_METERS_TO_PX,
        dropX * MICRODUCK_METERS_TO_PX
      );
    }
    if (arenaFetchTargetRing) {
      arenaFetchTargetRing.visible = true;
      arenaFetchTargetRing.position.set(
        dropY * MICRODUCK_METERS_TO_PX,
        2.2,
        dropX * MICRODUCK_METERS_TO_PX
      );
    }
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: -0.24, headYaw: 0 });
    appState.setExpression('surprised', 1.8);
    const dropScr = projectMjToScreen(dropX, dropY, dropZ);
    console.log(
      `[BALL-FETCH] Spawned 3D ball at mj=(${dropX.toFixed(2)}, ${dropY.toFixed(2)}, ${dropZ.toFixed(2)}) ` +
        `center=(${arenaCenterX.toFixed(0)}, ${arenaCenterY.toFixed(0)}) screen=(${dropScr.x.toFixed(0)}, ${dropScr.y.toFixed(0)}) ` +
        `mesh=${Boolean(arenaFetchBallMesh)}`
    );
    playWhooshSound(dropScr.x);
    spawnParticles(dropScr.x, dropScr.y, 8, 0xf97316);
    arenaSpeak('[THẢ BÓNG 3D] Thả bóng rơi vào không gian 3D quanh vịt! Vịt sẽ chạy ra ngoạm về chỗ!');
  } else if (mode === 'ball_duel') {
    setRlArenaBounds(0.36, 0.60);
    clearCollectibles();
    void preloadRlPolicy('ball_kick');
    void preloadRlPolicy('ball_kick_left');
    if (!alreadyOpen) {
      duelScore1 = 0;
      duelScore2 = 0;
    }
    duelRightGoalFlash = 0;
    duelLeftGoalFlash = 0;
    resetDuelKickoff('GIAO BONG 1v1 — BAT DAU!');
    arenaSpeak('[BÓNG ĐÁ 1v1] Bắt đầu trận đấu 2 vịt MuJoCo 3D! Vịt 1 (Xanh) đấu Vịt 2 (Cam) — cả 2 đều chạy vật lý ONNX thật!');
  } else if (mode === 'ball_kick') {
    setRlArenaBounds(0.34, 0.56);
    clearCollectibles();
    void preloadRlPolicy('ball_kick');
    void preloadRlPolicy('ball_kick_left');
    goalsScored = alreadyOpen ? goalsScored : 0;
    resetMicroDuckRlAtPose(0, -0.36, Math.PI * 0.5, false);
    spawnFreshArenaBall(0, -0.36);
    ballKickPhase = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.16, vy: 0, wz: 0 });
    arenaSpeak('[RL-ARENA] Mở sân bóng 3D MuJoCo! Vịt đang chạy đà chọn góc sút vào khung thành!');
  } else if (mode === 'ground_pick') {
    setRlArenaBounds(0.34, 0.56);
    hideRlBall();
    void preloadRlPolicy('ground_pick');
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
    resetRollerRinkProps();
    if (options?.startAtLimbo) {
      rollerRinkStage = 'LIMBO_APPROACH';
      rollerWaypointIdx = ROLLER_SLALOM_WAYPOINTS.length - 1;
      resetMicroDuckRlAtPose(ROLLER_LIMBO_X_MJ, 0.62, -Math.PI * 0.5, false);
      arenaSpeak('[RL-ARENA] Mở sân trượt băng/Patin đường dài 3D! Vịt đang lấy đà cúi thấp luồn qua xà Limbo!');
    } else {
      rollerRinkStage = 'SLALOM';
      rollerWaypointIdx = 1;
      resetMicroDuckRlAtPose(-0.35, -0.96, Math.PI * 0.48, false);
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
    resetMicroDuckRlAtPose(0, -0.18, Math.PI * 0.5, false);
    stepUpStage = 'APPROACH';
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: 0.28, vy: 0, wz: 0 });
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

  if (mode !== 'ball_fetch') {
    const floorScreen = projectMjToScreen(0, 0, 0.04);
    spawnShockwave(floorScreen.x, floorScreen.y, mode === 'ball_kick' ? 0x34d399 : 0x38bdf8);
  }
  return true;
}

export function stopRlArena3d(announce = false) {
  if (!arenaActive && !arenaGroup) return;
  const prevMode = arenaMode;

  arenaActive = false;
  slamPaused = false;
  autoRoamSession = false;
  setRealMicroDuckJawOverride(null);
  setRlRivalActive(false);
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
        const lerpAlpha = Math.min(1, delta * 22);
        it.group.position.x = THREE.MathUtils.lerp(it.group.position.x, tmpMouthLocal.x, lerpAlpha);
        it.group.position.y = THREE.MathUtils.lerp(it.group.position.y, tmpMouthLocal.y - 10, lerpAlpha);
        it.group.position.z = THREE.MathUtils.lerp(it.group.position.z, tmpMouthLocal.z, lerpAlpha);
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

function resetDuelKickoff(bannerText?: string) {
  duelMatchState = 'PLAYING';
  duelGoalScorer = 0;
  duelStateTimer = 0;
  ballKickPhase = 'APPROACH';
  phaseTimer = 0;
  goalScoredThisShot = false;
  kickContactBoosted = false;
  kickPrevBallSpd = 0;
  clearBallTrail();

  resetMicroDuckRlAtPose(0, -0.34, Math.PI * 0.5, false);
  const initBx = (Math.random() - 0.5) * 0.08;
  setRlBallWorldPose(initBx, 0, BALL_RADIUS, 0, 0, 0);
  setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
  setRlCommand({ vx: 0.18, vy: 0, wz: 0 });

  setRlRivalActive(true);
  resetRlRivalAtPose((Math.random() - 0.5) * 0.06, 0.34, -Math.PI * 0.5);
  setRlRivalPolicy('velocity');
  setRlRivalCommand({ vx: 0.18, vy: 0, wz: 0, headPitch: 0.22, headYaw: 0, neckPitch: -0.05 });

  if (rivalDuck) {
    rivalDuck.phase = 'APPROACH';
    rivalDuck.phaseTimer = 0;
    rivalDuck.kickContactBoosted = false;
    rivalDuck.kickPrevBallSpd = 0;
  }
  redrawDuelScoreboard(bannerText || `TI SO ${duelScore1} - ${duelScore2} | TRAN DAU 1v1`);
}

function ensureRealRivalVisuals() {
  if (!rivalDuck || !ballDuelGroup) return;
  const sig = `${appState.duckBodyColor || ''}|${appState.duckAccentColor || ''}|${appState.microduckRollersMode ? 1 : 0}`;
  if (rivalDuck.visuals && rivalDuck.twinSignature === sig) return;

  const visuals = createRealMicroDuckRivalVisuals();
  if (!visuals) return;

  if (rivalDuck.visuals) {
    ballDuelGroup.remove(rivalDuck.visuals.root);
    rivalDuck.visuals.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }

  visuals.root.position.set(0, 0, 0);
  visuals.root.rotation.set(0, 0, 0);
  ballDuelGroup.add(visuals.root);
  rivalDuck.visuals = visuals;
  rivalDuck.twinSignature = sig;
}

function updateBallFetchMode(
  frame: MicroDuckRlFrame,
  ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number; visible: boolean },
  delta: number
) {
  const dt = Math.min(0.033, Math.max(0.001, delta));
  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const ryaw = frame.rootYawMj;

  if (arenaGroup) {
    arenaGroup.visible = true;
  }
  if (ballSharedGroup) {
    ballSharedGroup.visible = true;
  }
  if (arenaSoccerBallMesh) {
    arenaSoccerBallMesh.visible = false;
  }

  // Self-heal if MuJoCo ball was unexpectedly parked below floor during active drop/approach
  if (!fetchCarryingBall && (ball.z < -0.5 || !ball.visible)) {
    const safeY = THREE.MathUtils.clamp(fetchHomeYMj + (fetchHomeYMj > 0 ? -0.24 : 0.24), fetchMinYMj + 0.05, fetchMaxYMj - 0.05);
    setRlBallWorldPose(-0.14, safeY, 0.36, 0, 0, 0);
    return;
  }

  // Keep dedicated vibrant 3D fetch ball synced from live MuJoCo physics (bouncing/rolling) or real 3D beak tip (carried)
  if (!fetchCarryingBall) {
    const bxThree = ball.y * MICRODUCK_METERS_TO_PX;
    const bzThree = ball.x * MICRODUCK_METERS_TO_PX;
    const rawYPx = ball.z * MICRODUCK_METERS_TO_PX;
    const floorDropOffsetPx = BALL_RADIUS * MICRODUCK_METERS_TO_PX - FETCH_BALL_RADIUS_PX;
    const ballCenterYPx = Math.max(FETCH_BALL_RADIUS_PX, rawYPx - floorDropOffsetPx);

    if (arenaFetchBallMesh) {
      arenaFetchBallMesh.visible = true;
      arenaFetchBallMesh.scale.setScalar(1);
      arenaFetchBallMesh.position.set(bxThree, ballCenterYPx, bzThree);
      if (frame && frame.ballBodyId >= 0) {
        const q = frame.ballBodyId * 4;
        const qw = frame.bodyXquat[q + 0];
        const qx = frame.bodyXquat[q + 1];
        const qy = frame.bodyXquat[q + 2];
        const qz = frame.bodyXquat[q + 3];
        if (qw * qw + qx * qx + qy * qy + qz * qz > 0.01) {
          arenaFetchBallMesh.quaternion.set(qy, qz, qx, qw);
        }
      }
    }
    if (arenaFetchTargetRing) {
      arenaFetchTargetRing.visible = true;
      arenaFetchTargetRing.position.set(bxThree, 2.2, bzThree);
      const pulse = 1 + Math.sin(sessionElapsed * 7.5) * 0.12;
      arenaFetchTargetRing.scale.setScalar(pulse);
    }
    if (ballShadowMesh) {
      ballShadowMesh.visible = true;
      const heightAboveFloor = Math.max(0, ball.z - BALL_RADIUS);
      const shScale = THREE.MathUtils.clamp(1.0 - heightAboveFloor * 2.0, 0.42, 1.0) * 0.44;
      ballShadowMesh.position.set(bxThree, 1.8, bzThree);
      ballShadowMesh.scale.setScalar(shScale);
      (ballShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.44 * shScale;
    }

    // Motion trail while falling / bouncing / rolling
    if (ballTrailLine && ballTrailPositions) {
      const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
      if (speed > 0.24) {
        const last = ballTrailPts[ballTrailPts.length - 1];
        if (!last || Math.hypot(bxThree - last.x, ballCenterYPx - last.y, bzThree - last.z) >= 5.5) {
          ballTrailPts.push({ x: bxThree, y: Math.max(8, ballCenterYPx), z: bzThree });
          if (ballTrailPts.length > BALL_TRAIL_MAX) ballTrailPts.shift();
        }
      } else if (ballTrailPts.length > 0 && speed < 0.14) {
        ballTrailPts.shift();
      }
      const n = ballTrailPts.length;
      for (let i = 0; i < n; i++) {
        ballTrailPositions[i * 3 + 0] = ballTrailPts[i].x;
        ballTrailPositions[i * 3 + 1] = ballTrailPts[i].y;
        ballTrailPositions[i * 3 + 2] = ballTrailPts[i].z;
      }
      const attr = ballTrailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
      ballTrailLine.geometry.setDrawRange(0, n);
    }

    // Real 3D floor elastic bounce restitution + 3D arena boundary wall bounce
    let bx = ball.x;
    let by = ball.y;
    let bz = ball.z;
    let bvx = ball.vx;
    let bvy = ball.vy;
    let bvz = ball.vz;
    let modified = false;

    if (bz <= BALL_RADIUS + 0.006 && fetchPrevBallVz < -0.38) {
      const reboundVz = -fetchPrevBallVz * 0.64;
      if (reboundVz > 0.24) {
        bz = BALL_RADIUS + 0.003;
        bvz = reboundVz;
        bvx *= 0.88;
        bvy *= 0.88;
        modified = true;
        fetchBounceCount++;
        if (fetchBounceCount <= 4) {
          const hitScr = projectMjToScreen(bx, by, BALL_RADIUS);
          playJumpSound(hitScr.x);
          spawnParticles(hitScr.x, hitScr.y, 5, 0x84cc16);
        }
      }
    }

    if (bx > fetchMaxXMj) {
      bx = fetchMaxXMj;
      bvx = -Math.abs(bvx) * 0.68;
      modified = true;
    } else if (bx < fetchMinXMj) {
      bx = fetchMinXMj;
      bvx = Math.abs(bvx) * 0.68;
      modified = true;
    }
    if (by > fetchMaxYMj) {
      by = fetchMaxYMj;
      bvy = -Math.abs(bvy) * 0.68;
      modified = true;
    } else if (by < fetchMinYMj) {
      by = fetchMinYMj;
      bvy = Math.abs(bvy) * 0.68;
      modified = true;
    }

    if (modified) {
      setRlBallWorldPose(bx, by, bz, bvx, bvy, bvz, true);
      fetchPrevBallVz = bvz;
    } else {
      fetchPrevBallVz = ball.vz;
    }
  } else if (arenaFetchBallMesh && arenaGroup) {
    arenaFetchBallMesh.visible = true;
    if (arenaFetchTargetRing) arenaFetchTargetRing.visible = false;
    clearBallTrail();
    if (getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
      arenaGroup.updateWorldMatrix(true, false);
      tmpMouthLocal.copy(tmpMouthWorld);
      arenaGroup.worldToLocal(tmpMouthLocal);
      // Snug grip right inside the front beak tips (8.5px ahead along beak axis for half-size fetch ball)
      const beakFwdXThree = Math.sin(ryaw) * 8.5;
      const beakFwdZThree = Math.cos(ryaw) * 8.5;
      const lerpAlpha = Math.min(1, dt * 26);
      if (ballFetchStage === 'VANISH_DONE') {
        arenaFetchBallMesh.position.y += dt * 36;
      } else {
        arenaFetchBallMesh.scale.setScalar(
          THREE.MathUtils.lerp(arenaFetchBallMesh.scale.x, FETCH_BALL_BEAK_SCALE, Math.min(1, dt * 16))
        );
        arenaFetchBallMesh.position.x = THREE.MathUtils.lerp(
          arenaFetchBallMesh.position.x,
          tmpMouthLocal.x + beakFwdXThree,
          lerpAlpha
        );
        arenaFetchBallMesh.position.y = THREE.MathUtils.lerp(
          arenaFetchBallMesh.position.y,
          tmpMouthLocal.y - 3.5,
          lerpAlpha
        );
        arenaFetchBallMesh.position.z = THREE.MathUtils.lerp(
          arenaFetchBallMesh.position.z,
          tmpMouthLocal.z + beakFwdZThree,
          lerpAlpha
        );
      }
    }
    if (ballShadowMesh) {
      ballShadowMesh.visible = ballFetchStage !== 'VANISH_DONE';
      ballShadowMesh.position.set(
        arenaFetchBallMesh.position.x,
        1.8,
        arenaFetchBallMesh.position.z
      );
      const hNorm = THREE.MathUtils.clamp(1.0 - arenaFetchBallMesh.position.y / 140, 0.35, 0.85);
      ballShadowMesh.scale.setScalar(hNorm * 0.40);
      (ballShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.30 * hNorm;
    }
  }

  // Wait if MicroDuck fell and is running real standup.onnx recovery
  if (isMicroDuckFallenOrStandingUp()) {
    return;
  }

  if (ballFetchStage === 'DROP_BOUNCE') {
    const lookYaw = wrapPi(Math.atan2(ball.y - ry, ball.x - rx) - ryaw);
    const lookPitch = THREE.MathUtils.clamp(0.24 - ball.z * 1.15, -0.45, 0.32);
    setRlPolicy('stand');
    setRlCommand({
      vx: 0,
      vy: 0,
      wz: 0,
      headYaw: THREE.MathUtils.clamp(lookYaw * 0.75, -0.55, 0.55),
      headPitch: lookPitch,
      neckPitch: -0.04,
    });

    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    const settledEnough =
      (fetchBounceCount >= 1 && ball.z <= BALL_RADIUS + 0.025 && ballSpeed < 0.36 && phaseTimer >= 0.85) ||
      (ball.z <= BALL_RADIUS + 0.025 && ballSpeed < 0.14 && phaseTimer >= 0.75) ||
      phaseTimer >= 2.25;

    if (settledEnough) {
      ballFetchStage = 'APPROACH';
      phaseTimer = 0;
      appState.setExpression('happy', 4.0);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    }
  } else if (ballFetchStage === 'APPROACH') {
    setRealMicroDuckJawOverride(null);
    const aimYaw = Math.atan2(ball.y - ry, ball.x - rx);
    const standDist = 0.074;
    const desiredRx = THREE.MathUtils.clamp(
      ball.x - Math.cos(aimYaw) * standDist,
      fetchMinXMj,
      fetchMaxXMj + 0.04
    );
    const desiredRy = THREE.MathUtils.clamp(
      ball.y - Math.sin(aimYaw) * standDist,
      fetchMinYMj,
      fetchMaxYMj
    );

    const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw, {
      posTol: 0.044,
      yawTol: 0.22,
    });
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: steer.vx,
      vy: steer.vy,
      wz: steer.wz,
      headYaw: THREE.MathUtils.clamp(wrapPi(aimYaw - ryaw) * 0.7, -0.45, 0.45),
      headPitch: 0.28,
      neckPitch: -0.04,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });

    const ballDist = Math.hypot(ball.x - rx, ball.y - ry);
    const yawErr = Math.abs(wrapPi(aimYaw - ryaw));
    const readyToBite =
      (steer.arrived && ballDist <= 0.115) ||
      (ballDist >= 0.040 && ballDist <= 0.108 && yawErr < 0.24) ||
      (phaseTimer > 8.5 && ballDist <= 0.16);

    if (readyToBite) {
      // Stop tiny residual ball roll right before real ONNX crouch-pick
      setRlBallWorldPose(ball.x, ball.y, BALL_RADIUS, 0, 0, 0);
      ballFetchStage = 'PICK';
      phaseTimer = 0;
      fetchCarryingBall = false;
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.30, headYaw: 0 });
      setRlPolicy('ground_pick', { autoReturnPolicy: null, durationSec: 0 });
    }
  } else if (ballFetchStage === 'PICK') {
    const pickPhase = getRlGroundPickPhase();
    if (!fetchCarryingBall) {
      const openProgress = THREE.MathUtils.clamp((pickPhase - 0.04) / 0.22, 0, 1);
      setRealMicroDuckJawOverride(THREE.MathUtils.lerp(0.08, 0.42, openProgress));
    } else {
      setRealMicroDuckJawOverride(0.16);
    }

    let beakNearBall = false;
    if (arenaFetchBallMesh && arenaGroup && getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
      arenaGroup.updateWorldMatrix(true, false);
      tmpMouthLocal.copy(tmpMouthWorld);
      arenaGroup.worldToLocal(tmpMouthLocal);
      if (tmpMouthLocal.distanceTo(arenaFetchBallMesh.position) <= 68) {
        beakNearBall = true;
      }
    }

    if (
      !fetchCarryingBall &&
      ((pickPhase >= 0.26 && beakNearBall) || pickPhase >= 0.36 || phaseTimer >= 1.35)
    ) {
      fetchCarryingBall = true;
      hideRlBall();
      const scr = projectMjToScreen(ball.x, ball.y, 0.05);
      spawnParticles(scr.x, scr.y, 12, 0xf97316);
      playDuckQuackSound(scr.x);
      appState.setExpression('happy', 3.0);
    }

    if (getActiveRlPolicy() === 'stand' || phaseTimer > 2.75) {
      if (fetchCarryingBall) {
        ballFetchStage = 'RETURN_HOME';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      } else {
        // Retry if ball rolled away during crouch
        setRealMicroDuckJawOverride(null);
        ballFetchStage = 'APPROACH';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      }
    }
  } else if (ballFetchStage === 'RETURN_HOME') {
    setRealMicroDuckJawOverride(0.16);
    const steer = computeArenaSteeringCmd(rx, ry, ryaw, fetchHomeXMj, fetchHomeYMj, 0, {
      posTol: 0.055,
      yawTol: 0.28,
    });
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: steer.vx * 0.94,
      vy: steer.vy * 0.94,
      wz: steer.wz,
      headYaw: THREE.MathUtils.clamp(wrapPi(0 - ryaw) * 0.5, -0.35, 0.35),
      headPitch: 0.14,
      neckPitch: -0.02,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });

    if (steer.arrived || phaseTimer > 8.5) {
      ballFetchStage = 'VANISH_DONE';
      phaseTimer = 0;
      fetchVanishSparkled = false;
      setRlPolicy('stand');
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.12, headYaw: 0 });
    }
  } else if (ballFetchStage === 'VANISH_DONE') {
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.12, headYaw: 0 });
    setRealMicroDuckJawOverride(phaseTimer < 0.42 ? 0.42 : 0.04);

    if (!fetchVanishSparkled) {
      fetchVanishSparkled = true;
      const scr = projectMjToScreen(rx, ry, 0.10);
      spawnParticles(scr.x, scr.y, 18, 0xfacc15);
      spawnShockwave(scr.x, scr.y, 0x38bdf8);
      playSuccessChimeSound(scr.x);
      appState.setExpression('happy', 2.8);
      appState.changeMood(6);
      arenaSpeak('[THẢ BÓNG 3D] Đã ngoạm bóng mang về chỗ xong rồi nhé!');
    }

    const fadeT = THREE.MathUtils.clamp(phaseTimer / 0.48, 0, 1);
    if (arenaFetchBallMesh) {
      arenaFetchBallMesh.scale.setScalar(Math.max(0.001, FETCH_BALL_BEAK_SCALE * (1 - fadeT)));
      arenaFetchBallMesh.rotation.y += dt * 7.5;
    }

    if (phaseTimer >= 0.65) {
      fetchCarryingBall = false;
      if (arenaFetchBallMesh) {
        arenaFetchBallMesh.scale.setScalar(1);
        arenaFetchBallMesh.visible = false;
      }
      if (arenaFetchTargetRing) {
        arenaFetchTargetRing.visible = false;
      }
      setRealMicroDuckJawOverride(null);
      stopRlArena3d(false);
    }
  }
}

function updateBallDuelMode(
  frame: MicroDuckRlFrame,
  ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number; visible: boolean },
  delta: number,
  elapsed: number
) {
  ensureRealRivalVisuals();
  const dt = Math.min(0.033, Math.max(0.001, delta));
  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const ryaw = frame.rootYawMj;
  duelStateTimer += dt;

  updateBallVisualFx(ball, frame);

  // Sync Blue team ring under Duck #1
  if (duelDuck1RingMesh) {
    duelDuck1RingMesh.position.set(ry * MICRODUCK_METERS_TO_PX, 2.0, rx * MICRODUCK_METERS_TO_PX);
    duelDuck1RingMesh.scale.setScalar(1 + Math.sin(elapsed * 5.0) * 0.07);
  }

  // Sync Duck #2 exact 70-STL MuJoCo visuals, team ring, and floor shadow every frame
  const rf = getRlRivalFrame();
  if (rf && rivalDuck) {
    if (rivalDuck.visuals) {
      updateRealMicroDuckRivalVisuals(rivalDuck.visuals, rf);
    }
    rivalDuck.ringMesh.position.set(
      rf.rootYMj * MICRODUCK_METERS_TO_PX,
      2.0,
      rf.rootXMj * MICRODUCK_METERS_TO_PX
    );
    rivalDuck.ringMesh.scale.setScalar(1 + Math.sin(elapsed * 5.0 + 1.5) * 0.07);
    rivalDuck.shadowMesh.position.set(
      rf.rootYMj * MICRODUCK_METERS_TO_PX,
      1.5,
      rf.rootXMj * MICRODUCK_METERS_TO_PX
    );
  }

  // Goal net ripple & post glow FX for both goals
  if (duelRightGoalFlash > 0) {
    duelRightGoalFlash = Math.max(0, duelRightGoalFlash - dt);
    const p = Math.sin(duelRightGoalFlash * 22) * 0.5 + 0.5;
    for (const m of duelRightPostMats) {
      m.emissive.setHex(duelRightGoalFlash > 0.05 ? 0xfacc15 : 0xf97316);
      m.emissiveIntensity = duelRightGoalFlash > 0.05 ? 0.55 + p * 0.45 : 0.22;
    }
    if (duelRightNetMesh) {
      duelRightNetMesh.position.x =
        duelRightNetBaseX +
        (duelRightGoalFlash > 0.05 ? Math.sin(duelRightGoalFlash * 28) * 11 * (duelRightGoalFlash / 1.85) : 0);
    }
  } else if (duelRightNetMesh && duelRightNetMesh.position.x !== duelRightNetBaseX) {
    duelRightNetMesh.position.x = duelRightNetBaseX;
  }

  if (duelLeftGoalFlash > 0) {
    duelLeftGoalFlash = Math.max(0, duelLeftGoalFlash - dt);
    const p = Math.sin(duelLeftGoalFlash * 22) * 0.5 + 0.5;
    for (const m of duelLeftPostMats) {
      m.emissive.setHex(duelLeftGoalFlash > 0.05 ? 0xfacc15 : 0x38bdf8);
      m.emissiveIntensity = duelLeftGoalFlash > 0.05 ? 0.55 + p * 0.45 : 0.22;
    }
    if (duelLeftNetMesh) {
      duelLeftNetMesh.position.x =
        duelLeftNetBaseX -
        (duelLeftGoalFlash > 0.05 ? Math.sin(duelLeftGoalFlash * 28) * 11 * (duelLeftGoalFlash / 1.85) : 0);
    }
  } else if (duelLeftNetMesh && duelLeftNetMesh.position.x !== duelLeftNetBaseX) {
    duelLeftNetMesh.position.x = duelLeftNetBaseX;
  }

  if (duelMatchState === 'GOAL_CELEBRATE') {
    // Real MuJoCo + ONNX celebration spin for Duck #2 (if Duck #2 scored) or stand
    if (rf && !rf.isFallen) {
      if (duelGoalScorer === 2) {
        setRlRivalPolicy('velocity');
        setRlRivalCommand({ vx: 0, vy: 0, wz: 1.45, headPitch: -0.15, headYaw: 0, neckPitch: 0 });
      } else {
        setRlRivalPolicy('stand');
        setRlRivalCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.28, headYaw: 0, neckPitch: 0 });
      }
    }

    // Keep ball inside goal net
    let bx = ball.x;
    let by = ball.y;
    let bvx = ball.vx;
    let bvy = ball.vy;
    let hitNet = false;
    if (duelGoalScorer === 1) {
      if (by > ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS) {
        by = ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS;
        bvy = -Math.abs(bvy) * 0.3;
        hitNet = true;
      }
    } else if (duelGoalScorer === 2) {
      if (by < -(ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS)) {
        by = -(ARENA_GOAL_Y + ARENA_GOAL_DEPTH - BALL_RADIUS);
        bvy = Math.abs(bvy) * 0.3;
        hitNet = true;
      }
    }
    if (Math.abs(bx) > ARENA_GOAL_HALF_W - BALL_RADIUS) {
      bx = Math.sign(bx) * (ARENA_GOAL_HALF_W - BALL_RADIUS);
      bvx = -bvx * 0.4;
      hitNet = true;
    }
    if (hitNet) {
      setRlBallWorldPose(bx, by, Math.max(BALL_RADIUS, ball.z), bvx, bvy, ball.vz * 0.7);
    }

    if (duelStateTimer >= 2.55) {
      roundsCompleted++;
      resetDuelKickoff();
    }
    return;
  }

  // --- LIVE 1v1 MATCH: GOAL DETECTION & SIDELINE PHYSICS ---
  if (ball.y >= ARENA_GOAL_Y - 0.015 && Math.abs(ball.x) <= ARENA_GOAL_HALF_W) {
    duelScore1++;
    duelMatchState = 'GOAL_CELEBRATE';
    duelGoalScorer = 1;
    duelStateTimer = 0;
    duelRightGoalFlash = 1.95;
    const gScr = projectMjToScreen(0, ARENA_GOAL_Y + 0.04, 0.1);
    spawnParticles(gScr.x, gScr.y, 26, 0x38bdf8);
    spawnShockwave(gScr.x, gScr.y, 0xfacc15);
    playSuccessChimeSound(gScr.x);
    playDuckQuackSound(appState.posX);
    appState.setExpression('happy', 3.0);
    appState.changeMood(8);
    setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: 1.8 });
    redrawDuelScoreboard(`VAO!! VIT 1 GHI BAN (${duelScore1} - ${duelScore2})`);
    arenaSpeak(`[BÓNG ĐÁ 1v1] VÀO!! Vịt 1 (Xanh) ghi bàn! Tỉ số: ${duelScore1} - ${duelScore2}`);
    return;
  }

  if (ball.y <= -(ARENA_GOAL_Y - 0.015) && Math.abs(ball.x) <= ARENA_GOAL_HALF_W) {
    duelScore2++;
    duelMatchState = 'GOAL_CELEBRATE';
    duelGoalScorer = 2;
    duelStateTimer = 0;
    duelLeftGoalFlash = 1.95;
    const gScr = projectMjToScreen(0, -(ARENA_GOAL_Y + 0.04), 0.1);
    spawnParticles(gScr.x, gScr.y, 26, 0xf97316);
    spawnShockwave(gScr.x, gScr.y, 0xef4444);
    playSuccessChimeSound(gScr.x);
    appState.setExpression('surprised', 2.4);
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.25 });
    redrawDuelScoreboard(`VAO!! VIT 2 GHI BAN (${duelScore1} - ${duelScore2})`);
    arenaSpeak(`[BÓNG ĐÁ 1v1] VÀO!! Vịt 2 (Đỏ) sút tung lưới! Tỉ số: ${duelScore1} - ${duelScore2}`);
    return;
  }

  // Bounce ball off sidelines & backline walls outside goal mouth
  {
    let bx = ball.x;
    let by = ball.y;
    let bvx = ball.vx;
    let bvy = ball.vy;
    let bounced = false;
    if (bx > ARENA_HALF_X - BALL_RADIUS) {
      bx = ARENA_HALF_X - BALL_RADIUS;
      bvx = -Math.abs(bvx) * 0.72;
      bounced = true;
    } else if (bx < -ARENA_HALF_X + BALL_RADIUS) {
      bx = -ARENA_HALF_X + BALL_RADIUS;
      bvx = Math.abs(bvx) * 0.72;
      bounced = true;
    }
    if (Math.abs(bx) > ARENA_GOAL_HALF_W - BALL_RADIUS * 0.5) {
      if (by > ARENA_GOAL_Y - BALL_RADIUS) {
        by = ARENA_GOAL_Y - BALL_RADIUS;
        bvy = -Math.abs(bvy) * 0.72;
        bounced = true;
      } else if (by < -(ARENA_GOAL_Y - BALL_RADIUS)) {
        by = -(ARENA_GOAL_Y - BALL_RADIUS);
        bvy = Math.abs(bvy) * 0.72;
        bounced = true;
      }
    }
    if (bounced) {
      setRlBallWorldPose(bx, by, Math.max(BALL_RADIUS, ball.z), bvx, bvy, ball.vz * 0.8);
    }
  }

  // --- DUCK #1 (REAL MUJOCO ONNX — TEAM XANH, ATTACKING RIGHT GOAL +Y_mj) ---
  if (ballKickPhase === 'APPROACH') {
    const aimYaw = Math.atan2(ARENA_GOAL_Y - ball.y, 0 - ball.x);
    const bdx = ball.x - rx;
    const bdy = ball.y - ry;
    const ballDistNow = Math.hypot(bdx, bdy);
    const localBallFwd = Math.cos(ryaw) * bdx + Math.sin(ryaw) * bdy;
    const localBallLeft = -Math.sin(ryaw) * bdx + Math.cos(ryaw) * bdy;

    if (ballDistNow <= 0.16 && localBallFwd > 0.02) {
      const leftErr = Math.abs(localBallLeft - BALL_OFFSET_ABS_Y);
      const rightErr = Math.abs(localBallLeft + BALL_OFFSET_ABS_Y);
      if (leftErr + 0.022 < rightErr) activeKickSide = 'left';
      else if (rightErr + 0.022 < leftErr) activeKickSide = 'right';
    }

    const kickOffY = activeKickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
    const desiredRx = THREE.MathUtils.clamp(
      ball.x - Math.cos(aimYaw) * BALL_OFFSET_X + Math.sin(aimYaw) * kickOffY,
      -ARENA_HALF_X + 0.08,
      ARENA_HALF_X - 0.08
    );
    const desiredRy = THREE.MathUtils.clamp(
      ball.y - Math.sin(aimYaw) * BALL_OFFSET_X - Math.cos(aimYaw) * kickOffY,
      -ARENA_GOAL_Y + 0.10,
      ARENA_GOAL_Y - 0.10
    );

    // Circle around ball if Duck #1 is on the right (+Y) side of the ball so it attacks Right Goal cleanly
    let navX = desiredRx;
    let navY = desiredRy;
    let navYaw = aimYaw;
    const robotAheadOfBall = (rx - ball.x) * Math.cos(aimYaw) + (ry - ball.y) * Math.sin(aimYaw);
    let detour = false;
    if (robotAheadOfBall > -0.02 && ballDistNow < 0.28) {
      detour = true;
      const sideSign = rx >= ball.x ? 1 : -1;
      navX = THREE.MathUtils.clamp(ball.x + sideSign * 0.16, -ARENA_HALF_X + 0.07, ARENA_HALF_X - 0.07);
      navY = THREE.MathUtils.clamp(ball.y - 0.13, -ARENA_GOAL_Y + 0.10, ARENA_GOAL_Y - 0.10);
      navYaw = Math.atan2(navY - ry, navX - rx);
    }

    const steer = computeArenaSteeringCmd(rx, ry, ryaw, navX, navY, navYaw, {
      posTol: 0.044,
      yawTol: 0.24,
    });
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({
      vx: steer.vx,
      vy: steer.vy,
      wz: steer.wz,
      headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(bdy, bdx) - ryaw) * 0.7, -0.45, 0.45),
      headPitch: 0.22,
      neckPitch: -0.05,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });

    const aimYawErrNow = Math.abs(wrapPi(aimYaw - ryaw));
    const inFootPocket =
      !detour &&
      localBallFwd >= 0.054 &&
      localBallFwd <= 0.128 &&
      Math.abs(localBallLeft - kickOffY) <= 0.042 &&
      aimYawErrNow <= 0.28;

    if (inFootPocket || (!detour && steer.arrived && ballDistNow <= 0.135)) {
      ballKickPhase = 'PLANT_AIM';
      phaseTimer = 0;
      const kickPol = activeKickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
      void preloadRlPolicy(kickPol);
      setRlPolicy('stand');
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.26, headYaw: 0 });
    }
  } else if (ballKickPhase === 'PLANT_AIM') {
    const kickPolicy = activeKickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
    void preloadRlPolicy(kickPolicy);
    const kickOffY = activeKickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
    const bdx = ball.x - rx;
    const bdy = ball.y - ry;
    const localBallFwd = Math.cos(ryaw) * bdx + Math.sin(ryaw) * bdy;
    const localBallLeft = -Math.sin(ryaw) * bdx + Math.cos(ryaw) * bdy;
    setRlPolicy('stand');
    setRlCommand({
      vx: 0,
      vy: 0,
      wz: 0,
      headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(bdy, bdx) - ryaw) * 0.7, -0.35, 0.35),
      headPitch: 0.28,
    });
    const inReach =
      localBallFwd >= 0.046 &&
      localBallFwd <= 0.138 &&
      Math.abs(localBallLeft - kickOffY) <= 0.058;
    if (!inReach) {
      ballKickPhase = 'APPROACH';
      phaseTimer = 0;
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    } else if ((phaseTimer >= 0.22 && isRlPolicyLoaded(kickPolicy)) || phaseTimer >= 1.2) {
      ballKickPhase = 'KICK';
      phaseTimer = 0;
      kickContactBoosted = false;
      kickPrevBallSpd = Math.hypot(ball.vx, ball.vy);
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.18, headYaw: 0 });
      setRlPolicy(kickPolicy, { preserveBallPos: true, autoReturnPolicy: null, durationSec: 0 });
      playWhooshSound(appState.posX);
    }
  } else if (ballKickPhase === 'KICK') {
    const curBallSpd = Math.hypot(ball.vx, ball.vy);
    const ballDistKick = Math.hypot(ball.x - rx, ball.y - ry);
    const impactDelta = curBallSpd - kickPrevBallSpd;
    if (
      !kickContactBoosted &&
      phaseTimer >= 0.22 &&
      ballDistKick <= 0.15 &&
      impactDelta >= 0.045 &&
      curBallSpd >= 0.08
    ) {
      kickContactBoosted = true;
      const shotScr = projectMjToScreen(ball.x, ball.y, BALL_RADIUS + 0.02);
      spawnParticles(shotScr.x, shotScr.y, 12, 0x38bdf8);
      spawnShockwave(shotScr.x, shotScr.y, 0xfacc15);
      if (curBallSpd < 0.76) {
        const rawDir = Math.atan2(ball.vy, ball.vx);
        const targetSpd = THREE.MathUtils.clamp(curBallSpd * 3.8, 0.64, 0.94);
        setRlBallWorldPose(
          ball.x,
          ball.y,
          Math.max(BALL_RADIUS, ball.z),
          Math.cos(rawDir) * targetSpd,
          Math.sin(rawDir) * targetSpd,
          Math.max(ball.vz, 0.11)
        );
      }
    }
    kickPrevBallSpd = curBallSpd;
    if (phaseTimer > 1.35) {
      ballKickPhase = 'APPROACH';
      phaseTimer = 0;
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    }
  }

  // --- DUCK #2 (2ND REAL MUJOCO + ONNX RL MICRODUCK — TEAM CAM, ATTACKING LEFT GOAL -Y_mj) ---
  if (rivalDuck && rf) {
    const rd = rivalDuck;
    rd.phaseTimer += dt;
    const r2x = rf.rootXMj;
    const r2y = rf.rootYMj;
    const r2yaw = rf.rootYawMj;

    // Soft duck-vs-duck physical separation so the two real MuJoCo robots never interpenetrate
    const ddX = r2x - rx;
    const ddY = r2y - ry;
    const ddDist = Math.hypot(ddX, ddY);
    const minDuckSep = 0.145;
    if (ddDist < minDuckSep && ddDist > 1e-4) {
      const nx = ddX / ddDist;
      const ny = ddY / ddDist;
      const overlap = minDuckSep - ddDist;
      nudgeRlRivalPosition(nx * overlap * 0.5, ny * overlap * 0.5);
      nudgeMicroDuckPosition(-nx * overlap * 0.5, -ny * overlap * 0.5);
    }

    // If Duck #2 tumbled and is executing real standup.onnx recovery, let it get back up naturally!
    if (rf.isFallen) {
      rd.phase = 'APPROACH';
      rd.phaseTimer = 0;
      return;
    }

    const aimLeftYaw = Math.atan2(-ARENA_GOAL_Y - ball.y, 0 - ball.x);
    const bdx2 = ball.x - r2x;
    const bdy2 = ball.y - r2y;
    const ballDist2 = Math.hypot(bdx2, bdy2);
    const localBallFwd2 = Math.cos(r2yaw) * bdx2 + Math.sin(r2yaw) * bdy2;
    const localBallLeft2 = -Math.sin(r2yaw) * bdx2 + Math.cos(r2yaw) * bdy2;

    if (rd.phase === 'APPROACH') {
      if (ballDist2 <= 0.16 && localBallFwd2 > 0.02) {
        const leftErr = Math.abs(localBallLeft2 - BALL_OFFSET_ABS_Y);
        const rightErr = Math.abs(localBallLeft2 + BALL_OFFSET_ABS_Y);
        if (leftErr + 0.022 < rightErr) rd.kickSide = 'left';
        else if (rightErr + 0.022 < leftErr) rd.kickSide = 'right';
      }

      const shotComingRight = ball.vy > 0.30 && ball.y > 0.0;
      const kickOffY = rd.kickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
      let navX: number;
      let navY: number;
      let navYaw: number;
      let detour = false;

      if (shotComingRight) {
        // Real MuJoCo goalkeeper intercept toward Right Goal line
        const timeToLine = Math.max(0.05, (0.48 - ball.y) / Math.max(0.25, ball.vy));
        navX = THREE.MathUtils.clamp(ball.x + ball.vx * timeToLine, -ARENA_GOAL_HALF_W, ARENA_GOAL_HALF_W);
        navY = 0.48;
        navYaw = -Math.PI * 0.5;
        detour = true;
      } else {
        const desiredR2x = THREE.MathUtils.clamp(
          ball.x - Math.cos(aimLeftYaw) * BALL_OFFSET_X + Math.sin(aimLeftYaw) * kickOffY,
          -ARENA_HALF_X + 0.08,
          ARENA_HALF_X - 0.08
        );
        const desiredR2y = THREE.MathUtils.clamp(
          ball.y - Math.sin(aimLeftYaw) * BALL_OFFSET_X - Math.cos(aimLeftYaw) * kickOffY,
          -ARENA_GOAL_Y + 0.10,
          ARENA_GOAL_Y - 0.10
        );

        navX = desiredR2x;
        navY = desiredR2y;
        navYaw = aimLeftYaw;

        // Circle around ball if Duck #2 is on the left (-Y) side of the ball so it attacks Left Goal cleanly
        const rivalAheadOfBall =
          (r2x - ball.x) * Math.cos(aimLeftYaw) + (r2y - ball.y) * Math.sin(aimLeftYaw);
        if (rivalAheadOfBall > -0.02 && ballDist2 < 0.28) {
          detour = true;
          const sideSign = r2x >= ball.x ? 1 : -1;
          navX = THREE.MathUtils.clamp(ball.x + sideSign * 0.16, -ARENA_HALF_X + 0.07, ARENA_HALF_X - 0.07);
          navY = THREE.MathUtils.clamp(ball.y + 0.13, -ARENA_GOAL_Y + 0.10, ARENA_GOAL_Y - 0.10);
          navYaw = Math.atan2(navY - r2y, navX - r2x);
        }
      }

      const steer2 = computeArenaSteeringCmd(r2x, r2y, r2yaw, navX, navY, navYaw, {
        posTol: 0.044,
        yawTol: 0.24,
      });
      setRlRivalPolicy('velocity');
      setRlRivalCommand({
        vx: steer2.vx,
        vy: steer2.vy,
        wz: steer2.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(bdy2, bdx2) - r2yaw) * 0.7, -0.45, 0.45),
        headPitch: 0.22,
        neckPitch: -0.05,
      });

      const aimYawErr2 = Math.abs(wrapPi(aimLeftYaw - r2yaw));
      const inFootPocket2 =
        !detour &&
        localBallFwd2 >= 0.054 &&
        localBallFwd2 <= 0.128 &&
        Math.abs(localBallLeft2 - kickOffY) <= 0.042 &&
        aimYawErr2 <= 0.28;

      if (inFootPocket2 || (!detour && steer2.arrived && ballDist2 <= 0.135)) {
        rd.phase = 'PLANT_AIM';
        rd.phaseTimer = 0;
        const kickPol = rd.kickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
        void preloadRlPolicy(kickPol);
        setRlRivalPolicy('stand');
        setRlRivalCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.26, headYaw: 0, neckPitch: 0 });
      }
    } else if (rd.phase === 'PLANT_AIM') {
      const kickPolicy2 = rd.kickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
      void preloadRlPolicy(kickPolicy2);
      const kickOffY = rd.kickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
      setRlRivalPolicy('stand');
      setRlRivalCommand({
        vx: 0,
        vy: 0,
        wz: 0,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(bdy2, bdx2) - r2yaw) * 0.7, -0.35, 0.35),
        headPitch: 0.28,
        neckPitch: 0,
      });
      const inReach2 =
        localBallFwd2 >= 0.046 &&
        localBallFwd2 <= 0.138 &&
        Math.abs(localBallLeft2 - kickOffY) <= 0.058;
      if (!inReach2) {
        rd.phase = 'APPROACH';
        rd.phaseTimer = 0;
        setRlRivalPolicy('velocity');
      } else if ((rd.phaseTimer >= 0.22 && isRlPolicyLoaded(kickPolicy2)) || rd.phaseTimer >= 1.2) {
        rd.phase = 'KICK';
        rd.phaseTimer = 0;
        rd.kickContactBoosted = false;
        rd.kickPrevBallSpd = Math.hypot(ball.vx, ball.vy);
        setRlRivalCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.18, headYaw: 0, neckPitch: 0 });
        setRlRivalPolicy(kickPolicy2, 1.38);
        playWhooshSound(projectMjToScreen(r2x, r2y, 0.05).x);
      }
    } else if (rd.phase === 'KICK') {
      const curBallSpd = Math.hypot(ball.vx, ball.vy);
      const impactDelta = curBallSpd - rd.kickPrevBallSpd;
      if (
        !rd.kickContactBoosted &&
        rd.phaseTimer >= 0.22 &&
        ballDist2 <= 0.15 &&
        impactDelta >= 0.045 &&
        curBallSpd >= 0.08
      ) {
        rd.kickContactBoosted = true;
        const shotScr = projectMjToScreen(ball.x, ball.y, BALL_RADIUS + 0.02);
        spawnParticles(shotScr.x, shotScr.y, 12, 0xf97316);
        spawnShockwave(shotScr.x, shotScr.y, 0xef4444);
        if (curBallSpd < 0.76) {
          const rawDir = Math.atan2(ball.vy, ball.vx);
          const targetSpd = THREE.MathUtils.clamp(curBallSpd * 3.8, 0.64, 0.94);
          setRlBallWorldPose(
            ball.x,
            ball.y,
            Math.max(BALL_RADIUS, ball.z),
            Math.cos(rawDir) * targetSpd,
            Math.sin(rawDir) * targetSpd,
            Math.max(ball.vz, 0.11)
          );
        }
      }
      rd.kickPrevBallSpd = curBallSpd;
      if (rd.phaseTimer > 1.35) {
        rd.phase = 'APPROACH';
        rd.phaseTimer = 0;
        setRlRivalPolicy('velocity');
      }
    }
  }
}

function resetRollerRinkProps() {
  rollerPostHitCooldown = 0;
  for (const c of rollerConeBodies) {
    c.xMj = c.homeXMj;
    c.yMj = c.homeYMj;
    c.zMj = 0;
    c.vx = 0;
    c.vy = 0;
    c.vz = 0;
    c.tiltAngle = 0;
    c.tiltVel = 0;
    c.fallDirThreeY = 0;
    c.settled = false;
    c.knocked = false;
    c.hitCooldown = 0;
    c.rootGroup.position.set(c.yMj * MICRODUCK_METERS_TO_PX, 0, c.xMj * MICRODUCK_METERS_TO_PX);
    c.fallDirPivot.position.set(0, 0, 0);
    c.fallDirPivot.rotation.set(0, 0, 0);
    c.tiltPivot.position.set(0, 0, 0);
    c.tiltPivot.rotation.set(0, 0, 0);
    c.shadowMesh.scale.setScalar(1);
    (c.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.34;
  }
  if (rollerLimboBarBody) {
    rollerLimboBarBody.xMj = ROLLER_LIMBO_X_MJ;
    rollerLimboBarBody.yMj = ROLLER_LIMBO_Y_MJ;
    rollerLimboBarBody.zMj = ROLLER_LIMBO_HEIGHT_M;
    rollerLimboBarBody.vx = 0;
    rollerLimboBarBody.vy = 0;
    rollerLimboBarBody.vz = 0;
    rollerLimboBarBody.pitch = 0;
    rollerLimboBarBody.yaw = 0;
    rollerLimboBarBody.vPitch = 0;
    rollerLimboBarBody.vYaw = 0;
    rollerLimboBarBody.knocked = false;
    rollerLimboBarBody.mesh.position.set(
      ROLLER_LIMBO_Y_MJ * MICRODUCK_METERS_TO_PX,
      ROLLER_LIMBO_HEIGHT_M * MICRODUCK_METERS_TO_PX,
      ROLLER_LIMBO_X_MJ * MICRODUCK_METERS_TO_PX
    );
    rollerLimboBarBody.mesh.rotation.set(Math.PI / 2, 0, 0);
  }
}

function stepRollerRinkPhysics(frame: MicroDuckRlFrame, delta: number) {
  const dt = Math.min(0.033, Math.max(0.001, delta));
  const rx = frame.rootXMj;
  const ry = frame.rootYMj;
  const tv = getMicroDuckTrunkVelocity();
  const skateSpeed = Math.hypot(tv.vx, tv.vy);
  const DUCK_R = 0.068;

  if (rollerPostHitCooldown > 0) {
    rollerPostHitCooldown = Math.max(0, rollerPostHitCooldown - dt);
  }

  // 1. Immovable solid steel Limbo side posts: resolve overlap + clean planar rebound (no wild trunk spin!)
  const POST_R = 0.025;
  const postMinDist = DUCK_R + POST_R;
  for (const sgn of [-1, 1]) {
    const px = ROLLER_LIMBO_X_MJ + sgn * ROLLER_LIMBO_HALF_SPAN_X;
    const py = ROLLER_LIMBO_Y_MJ;
    const dx = rx - px;
    const dy = ry - py;
    const d = Math.hypot(dx, dy);
    if (d < postMinDist) {
      const nx = d > 1e-4 ? dx / d : sgn;
      const ny = d > 1e-4 ? dy / d : 1;
      const overlap = postMinDist - d + 0.006;
      nudgeMicroDuckPosition(nx * overlap, ny * overlap);
      if (rollerPostHitCooldown <= 0) {
        rollerPostHitCooldown = 0.32;
        const vn = tv.vx * nx + tv.vy * ny;
        const bounce = Math.max(0.22, -vn * 1.3 + 0.14);
        applyExternalImpulse(tv.vx + nx * bounce, tv.vy + ny * bounce, 0.0);
        const scr = projectMjToScreen(px, py, 0.08);
        spawnParticles(scr.x, scr.y, 10, 0xfbbf24);
        spawnShockwave(scr.x, scr.y, 0xf97316);
        playWhooshSound(scr.x);
        appState.setExpression('surprised', 1.2);
      }
    }
  }

  // 2. Detachable Limbo crossbar: check real MuJoCo head top height when passing under the archway
  if (rollerLimboBarBody && !rollerLimboBarBody.knocked) {
    const headZ =
      frame.headBodyId >= 0 ? frame.bodyXpos[frame.headBodyId * 3 + 2] + 0.042 : frame.rootZMj + 0.08;
    const inBarCorridor =
      Math.abs(ry - ROLLER_LIMBO_Y_MJ) < 0.044 &&
      Math.abs(rx - ROLLER_LIMBO_X_MJ) < ROLLER_LIMBO_HALF_SPAN_X + 0.015;
    if (inBarCorridor && headZ > ROLLER_LIMBO_HEIGHT_M - 0.008) {
      rollerLimboBarBody.knocked = true;
      const dirY = tv.vy <= 0 ? -1 : 1;
      rollerLimboBarBody.vx = tv.vx * 0.7 + (rx - ROLLER_LIMBO_X_MJ) * 1.8;
      rollerLimboBarBody.vy = dirY * Math.max(0.45, Math.abs(tv.vy) * 1.35);
      rollerLimboBarBody.vz = 0.42;
      rollerLimboBarBody.vPitch = dirY * 4.8;
      rollerLimboBarBody.vYaw = (rx - ROLLER_LIMBO_X_MJ) * 6.5;
      applyExternalImpulse(tv.vx * 0.35, -dirY * 0.22, 0.0);
      const scr = projectMjToScreen(rx, ROLLER_LIMBO_Y_MJ, ROLLER_LIMBO_HEIGHT_M);
      spawnParticles(scr.x, scr.y, 14, 0xf97316);
      spawnShockwave(scr.x, scr.y, 0xef4444);
      playWhooshSound(scr.x);
      appState.setExpression('surprised', 1.8);
      arenaSpeak('[RL-ARENA] Vịt không cúi đủ thấp, va trúng làm rơi xà Limbo!');
    }
  }

  if (rollerLimboBarBody && rollerLimboBarBody.knocked) {
    const b = rollerLimboBarBody;
    b.vz -= 9.81 * dt;
    b.xMj += b.vx * dt;
    b.yMj += b.vy * dt;
    b.zMj += b.vz * dt;
    b.pitch += b.vPitch * dt;
    b.yaw += b.vYaw * dt;
    if (b.zMj <= 0.012) {
      b.zMj = 0.012;
      if (Math.abs(b.vz) > 0.14) {
        b.vz = -b.vz * 0.36;
      } else {
        b.vz = 0;
      }
      const damp = Math.exp(-5.5 * dt);
      b.vx *= damp;
      b.vy *= damp;
      b.vPitch *= damp;
      b.vYaw *= damp;
      if (Math.abs(b.vPitch) < 0.15) b.vPitch = 0;
      if (Math.abs(b.vYaw) < 0.15) b.vYaw = 0;
    }
    b.mesh.position.set(
      b.yMj * MICRODUCK_METERS_TO_PX,
      b.zMj * MICRODUCK_METERS_TO_PX,
      b.xMj * MICRODUCK_METERS_TO_PX
    );
    b.mesh.rotation.set(Math.PI / 2 + b.pitch, b.yaw, 0);
  }

  // 3. Physical Slalom Cones: clean single-axis tip-over + floor slide (ZERO helicopter spinning or duck spin-out!)
  const CONE_R = 0.040;
  const coneMinDist = DUCK_R + CONE_R;
  for (const c of rollerConeBodies) {
    if (c.hitCooldown > 0) c.hitCooldown = Math.max(0, c.hitCooldown - dt);

    const dx = c.xMj - rx;
    const dy = c.yMj - ry;
    const d = Math.hypot(dx, dy);
    if (d < coneMinDist && c.zMj < 0.11 && c.hitCooldown <= 0) {
      const nx = d > 1e-4 ? dx / d : 1;
      const ny = d > 1e-4 ? dy / d : 0;
      c.hitCooldown = 0.65;

      if (!c.knocked) {
        c.knocked = true;
        c.settled = false;
        c.fallDirThreeY = Math.atan2(-nx, ny);
        const impactSpd = Math.max(0.38, skateSpeed * 1.25);
        c.vx = nx * impactSpd + tv.vx * 0.5;
        c.vy = ny * impactSpd + tv.vy * 0.5;
        c.vz = 0.28 + skateSpeed * 0.32;
        c.tiltVel = 6.2 + skateSpeed * 3.5;

        // Subtle linear drag on duck (NO angular wz spin & NO vertical hop that breaks skating balance!)
        applyExternalImpulse(tv.vx * 0.82 - nx * 0.08, tv.vy * 0.82 - ny * 0.08, 0.0);
        const scr = projectMjToScreen(c.xMj, c.yMj, 0.04);
        spawnParticles(scr.x, scr.y, 8, 0xf97316);
        playWhooshSound(scr.x);
      } else {
        c.vx += nx * 0.30 + tv.vx * 0.35;
        c.vy += ny * 0.30 + tv.vy * 0.35;
      }
    }

    if (c.knocked) {
      c.vz -= 9.81 * dt;
      c.xMj += c.vx * dt;
      c.yMj += c.vy * dt;
      c.zMj += c.vz * dt;

      if (!c.settled) {
        c.tiltAngle += c.tiltVel * dt;
        c.tiltVel += 9.5 * dt;
        if (c.tiltAngle >= Math.PI * 0.48) {
          c.tiltAngle = Math.PI * 0.48;
          if (Math.abs(c.tiltVel) > 2.2) {
            c.tiltVel = -c.tiltVel * 0.24;
          } else {
            c.tiltVel = 0;
            c.settled = true;
          }
        }
      }

      if (c.zMj <= 0) {
        c.zMj = 0;
        if (Math.abs(c.vz) > 0.16) {
          c.vz = -c.vz * 0.32;
        } else {
          c.vz = 0;
        }
        const damp = Math.exp(-4.8 * dt);
        c.vx *= damp;
        c.vy *= damp;
        if (Math.hypot(c.vx, c.vy) < 0.015) {
          c.vx = 0;
          c.vy = 0;
        }
      }

      if (Math.abs(c.xMj) > ROLLER_RINK_HALF_X + 0.16) {
        c.xMj = Math.sign(c.xMj) * (ROLLER_RINK_HALF_X + 0.16);
        c.vx = -c.vx * 0.35;
      }
      if (Math.abs(c.yMj) > ROLLER_RINK_HALF_Y + 0.12) {
        c.yMj = Math.sign(c.yMj) * (ROLLER_RINK_HALF_Y + 0.12);
        c.vy = -c.vy * 0.35;
      }

      c.rootGroup.position.set(c.yMj * MICRODUCK_METERS_TO_PX, 0, c.xMj * MICRODUCK_METERS_TO_PX);
      const liftY = c.zMj * MICRODUCK_METERS_TO_PX + Math.sin(c.tiltAngle) * 11;
      c.fallDirPivot.position.set(0, liftY, 0);
      c.fallDirPivot.rotation.set(0, c.fallDirThreeY, 0);
      c.tiltPivot.rotation.set(0, 0, -c.tiltAngle);

      const shScale = THREE.MathUtils.clamp(1 - c.zMj * 2.5, 0.45, 1.15);
      c.shadowMesh.scale.setScalar(shScale);
      (c.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.34 * shScale;
    }
  }
}

function updateBallVisualFx(
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    visible: boolean;
  },
  frame?: MicroDuckRlFrame
) {
  if (arenaSoccerBallMesh) {
    arenaSoccerBallMesh.visible = ball.visible;
    if (ball.visible) {
      arenaSoccerBallMesh.position.set(
        ball.y * MICRODUCK_METERS_TO_PX,
        ball.z * MICRODUCK_METERS_TO_PX,
        ball.x * MICRODUCK_METERS_TO_PX
      );
      if (frame && frame.ballBodyId >= 0) {
        const q = frame.ballBodyId * 4;
        arenaSoccerBallMesh.quaternion.set(
          frame.bodyXquat[q + 2],
          frame.bodyXquat[q + 3],
          frame.bodyXquat[q + 1],
          frame.bodyXquat[q + 0]
        );
      }
    }
  }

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
  (window as unknown as Record<string, unknown>).__rlArenaTelemetry = {
    mode: arenaMode,
    phase:
      arenaMode === 'ball_kick'
        ? ballKickPhase
        : arenaMode === 'ground_pick'
          ? groundPickStage
          : arenaMode === 'slam_foraging'
            ? slamStage
            : arenaMode,
    rx: Number(rx.toFixed(3)),
    ry: Number(ry.toFixed(3)),
    ryaw: Number(ryaw.toFixed(3)),
    bx: Number(ball.x.toFixed(3)),
    by: Number(ball.y.toFixed(3)),
    bSpeed: Number(Math.hypot(ball.vx, ball.vy).toFixed(3)),
    distToBall: Number(Math.hypot(ball.x - rx, ball.y - ry).toFixed(3)),
    policy: frame.activePolicy,
    phaseTimer: Number(phaseTimer.toFixed(2)),
    goalsScored,
    duelScore1,
    duelScore2,
    itemsCollectedCount,
    conesKnocked: rollerConeBodies.filter((c) => c.knocked).length,
    limboBarKnocked: Boolean(rollerLimboBarBody?.knocked),
  };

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

  if (arenaMode === 'ball_duel') {
    updateBallDuelMode(frame, ball, delta, elapsed);
  } else if (arenaMode === 'ball_fetch') {
    updateBallFetchMode(frame, ball, delta);
  } else if (arenaMode === 'ball_kick') {
    updateBallVisualFx(ball, frame);

    if (ballKickPhase === 'APPROACH') {
      // Aim through the ball toward the center of the 3D goal using the selected foot pocket
      const aimYaw = Math.atan2(ARENA_GOAL_Y - ball.y, 0 - ball.x);
      const bdx = ball.x - rx;
      const bdy = ball.y - ry;
      const ballDistNow = Math.hypot(bdx, bdy);
      const localBallFwd = Math.cos(ryaw) * bdx + Math.sin(ryaw) * bdy;
      const localBallLeft = -Math.sin(ryaw) * bdx + Math.cos(ryaw) * bdy;

      // Pick whichever foot is naturally aligned once close behind the ball
      if (ballDistNow <= 0.16 && localBallFwd > 0.02) {
        const leftErr = Math.abs(localBallLeft - BALL_OFFSET_ABS_Y);
        const rightErr = Math.abs(localBallLeft + BALL_OFFSET_ABS_Y);
        if (leftErr + 0.022 < rightErr) activeKickSide = 'left';
        else if (rightErr + 0.022 < leftErr) activeKickSide = 'right';
      }

      const kickOffY = activeKickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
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

      // Only detour around the ball when genuinely on the wrong (goal) side of the ball
      let navTargetX = desiredRx;
      let navTargetY = desiredRy;
      let navTargetYaw = aimYaw;
      const segDx = desiredRx - rx;
      const segDy = desiredRy - ry;
      const segLenSq = segDx * segDx + segDy * segDy;
      const robotAheadOfBall =
        (rx - ball.x) * Math.cos(aimYaw) + (ry - ball.y) * Math.sin(aimYaw);
      let detourAroundBall = false;
      if (robotAheadOfBall > -0.025 && segLenSq > 0.015) {
        const projT = THREE.MathUtils.clamp(
          ((ball.x - rx) * segDx + (ball.y - ry) * segDy) / segLenSq,
          0,
          1
        );
        const closestX = rx + segDx * projT;
        const closestY = ry + segDy * projT;
        const clearance = Math.hypot(ball.x - closestX, ball.y - closestY);
        if (projT > 0.12 && projT < 0.90 && clearance < 0.088) {
          detourAroundBall = true;
          const sideSign = rx >= ball.x ? 1 : -1;
          navTargetX = THREE.MathUtils.clamp(
            ball.x - Math.cos(aimYaw) * 0.14 + sideSign * 0.16,
            -ARENA_HALF_X + 0.07,
            ARENA_HALF_X - 0.07
          );
          navTargetY = THREE.MathUtils.clamp(
            ball.y - Math.sin(aimYaw) * 0.14,
            -ARENA_HALF_Y + 0.08,
            ARENA_GOAL_Y - 0.12
          );
          navTargetYaw = Math.atan2(navTargetY - ry, navTargetX - rx);
        }
      }

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, navTargetX, navTargetY, navTargetYaw, {
        posTol: 0.042,
        yawTol: 0.22,
      });
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx,
        vy: steer.vy,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.atan2(bdy, bdx) - ryaw) * 0.7, -0.45, 0.45),
        headPitch: 0.22,
        neckPitch: -0.05,
        bodyZ: 0,
        bodyPitch: 0,
        bodyRoll: 0,
      });

      const aimYawErrNow = Math.abs(wrapPi(aimYaw - ryaw));
      const lookYawErrNow = Math.abs(wrapPi(Math.atan2(bdy, bdx) - ryaw));
      // Strict physical foot-pocket check: duck MUST genuinely walk all the way to the stationary ball (zero ball teleport/pull!)
      const inTrueFootPocket =
        localBallFwd >= 0.056 &&
        localBallFwd <= 0.124 &&
        Math.abs(localBallLeft - kickOffY) <= 0.038 &&
        aimYawErrNow <= 0.25;
      const linedUpForKick =
        !detourAroundBall &&
        ((steer.arrived && localBallFwd >= 0.052 && localBallFwd <= 0.130 && Math.abs(localBallLeft - kickOffY) <= 0.044) ||
          inTrueFootPocket ||
          (phaseTimer > 7.5 &&
            localBallFwd >= 0.048 &&
            localBallFwd <= 0.134 &&
            Math.abs(localBallLeft - kickOffY) <= 0.052 &&
            lookYawErrNow <= 0.34));

      if (linedUpForKick) {
        ballKickPhase = 'PLANT_AIM';
        phaseTimer = 0;
        const kickPol = activeKickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
        void preloadRlPolicy(kickPol);
        setRlPolicy('stand');
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.26, headYaw: 0 });
      } else if (phaseTimer > 11.5) {
        spawnFreshArenaBall(rx, ry);
        phaseTimer = 0;
      }
    } else if (ballKickPhase === 'PLANT_AIM') {
      // Pure physical plant-and-aim: NEVER move or drag the ball! Only let the duck settle its feet.
      const kickPolicy = activeKickSide === 'left' ? 'ball_kick_left' : 'ball_kick';
      void preloadRlPolicy(kickPolicy);
      const kickOffY = activeKickSide === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
      const bdx = ball.x - rx;
      const bdy = ball.y - ry;
      const localBallFwd = Math.cos(ryaw) * bdx + Math.sin(ryaw) * bdy;
      const localBallLeft = -Math.sin(ryaw) * bdx + Math.cos(ryaw) * bdy;
      const lookErr = wrapPi(Math.atan2(bdy, bdx) - ryaw);

      setRlPolicy('stand');
      setRlCommand({
        vx: 0,
        vy: 0,
        wz: 0,
        headYaw: THREE.MathUtils.clamp(lookErr * 0.7, -0.35, 0.35),
        headPitch: 0.28,
        neckPitch: 0.04,
      });

      const ballInFootReach =
        localBallFwd >= 0.046 &&
        localBallFwd <= 0.138 &&
        Math.abs(localBallLeft - kickOffY) <= 0.056;

      // If duck drifted or ball rolled outside real foot strike reach, walk back into position
      if (!ballInFootReach) {
        ballKickPhase = 'APPROACH';
        phaseTimer = 0;
        setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      } else {
        const policyReady = isRlPolicyLoaded(kickPolicy);
        if ((phaseTimer >= 0.26 && policyReady) || phaseTimer >= 1.45) {
          ballKickPhase = 'KICK';
          phaseTimer = 0;
          kickContactBoosted = false;
          kickPrevBallSpd = Math.hypot(ball.vx, ball.vy);
          setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.18, headYaw: 0 });
          setRlPolicy(kickPolicy, {
            preserveBallPos: true,
            autoReturnPolicy: null,
            durationSec: 0,
          });
          playWhooshSound(appState.posX);
        }
      }
    } else if (ballKickPhase === 'KICK') {
      // Trigger elastic floorball restitution ONLY on a genuine new MuJoCo foot-to-ball velocity impulse right at the foot
      const curBallSpd = Math.hypot(ball.vx, ball.vy);
      const ballDistKick = Math.hypot(ball.x - rx, ball.y - ry);
      const impactDelta = curBallSpd - kickPrevBallSpd;
      if (
        !kickContactBoosted &&
        phaseTimer >= 0.25 &&
        ballDistKick <= 0.145 &&
        impactDelta >= 0.05 &&
        curBallSpd >= 0.08
      ) {
        kickContactBoosted = true;
        const shotScr = projectMjToScreen(ball.x, ball.y, BALL_RADIUS + 0.02);
        spawnParticles(shotScr.x, shotScr.y, 10, 0xfacc15);
        spawnShockwave(shotScr.x, shotScr.y, 0x38bdf8);
        if (curBallSpd < 0.72) {
          const rawDir = Math.atan2(ball.vy, ball.vx);
          const targetSpd = THREE.MathUtils.clamp(curBallSpd * 3.6, 0.58, 0.88);
          setRlBallWorldPose(
            ball.x,
            ball.y,
            Math.max(BALL_RADIUS, ball.z),
            Math.cos(rawDir) * targetSpd,
            Math.sin(rawDir) * targetSpd,
            Math.max(ball.vz, 0.10)
          );
        }
      }
      kickPrevBallSpd = curBallSpd;
      if (phaseTimer > 1.75) {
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
          spawnFreshArenaBall(rx, ry);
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
      // Stand right at true beak-dip distance (6.8cm ahead) so the beak physically reaches the item!
      const standDist = 0.068;
      const desiredRx = THREE.MathUtils.clamp(
        targetItem.xMj - Math.cos(aimYaw) * standDist,
        -ARENA_HALF_X + 0.06,
        ARENA_HALF_X - 0.06
      );
      const desiredRy = THREE.MathUtils.clamp(
        targetItem.yMj - Math.sin(aimYaw) * standDist,
        -ARENA_HALF_Y + 0.06,
        ARENA_HALF_Y - 0.06
      );

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw, {
        posTol: 0.044,
        yawTol: 0.20,
      });
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: steer.vx,
        vy: steer.vy,
        wz: steer.wz,
        headYaw: THREE.MathUtils.clamp(wrapPi(aimYaw - ryaw) * 0.7, -0.45, 0.45),
        headPitch: 0.28,
        neckPitch: -0.04,
        bodyZ: 0,
        bodyPitch: 0,
        bodyRoll: 0,
      });

      const actualItemDist = Math.hypot(targetItem.xMj - rx, targetItem.yMj - ry);
      const actualYawErr = Math.abs(wrapPi(aimYaw - ryaw));
      const readyToBite =
        (steer.arrived && actualItemDist <= 0.105) ||
        (actualItemDist >= 0.040 && actualItemDist <= 0.102 && actualYawErr < 0.22);

      if (readyToBite) {
        groundPickStage = 'PICK';
        phaseTimer = 0;
        currentItemPicked = false;
        setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.30, headYaw: 0 });
        setRlPolicy('ground_pick', { autoReturnPolicy: null, durationSec: 0 });
      } else if (phaseTimer > 9.0) {
        // Re-select closest reachable item instead of telekinetically grabbing from far away
        phaseTimer = 0;
        selectNextCollectible(rx, ry);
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

      // Verify actual 3D beak tip proximity to the item before snapping into beak
      let beakNearItem = false;
      if (targetItem && arenaGroup && getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
        arenaGroup.updateWorldMatrix(true, false);
        tmpMouthLocal.copy(tmpMouthWorld);
        arenaGroup.worldToLocal(tmpMouthLocal);
        const itemDistPx = tmpMouthLocal.distanceTo(targetItem.group.position);
        if (itemDistPx <= 62) {
          beakNearItem = true;
        }
      }

      if (!currentItemPicked && ((pickPhase >= 0.26 && beakNearItem) || pickPhase >= 0.36 || phaseTimer >= 1.35)) {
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
    // 3D Roller Rink Slalom & Limbo Mode with real solid-post, cone & limbo-bar collision physics
    stepRollerRinkPhysics(frame, delta);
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

    // Upright safety guard if a sharp turn or obstacle impact tips MicroDuck on its rollers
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
      const prevWp =
        ROLLER_SLALOM_WAYPOINTS[Math.max(0, rollerWaypointIdx - 1)] || ROLLER_SLALOM_WAYPOINTS[0];
      let steerX = wp.xMj - rx;
      let steerY = wp.yMj - ry;
      const dist = Math.hypot(steerX, steerY);
      if (dist > 1e-4) {
        steerX /= dist;
        steerY /= dist;
      }

      // Gentle avoidance only for upright cones / steel posts ahead of the duck (never fights waypoint turn!)
      const fwdX = Math.cos(ryaw);
      const fwdY = Math.sin(ryaw);
      for (const c of rollerConeBodies) {
        if (c.knocked) continue;
        const toConeX = c.xMj - rx;
        const toConeY = c.yMj - ry;
        const od = Math.hypot(toConeX, toConeY);
        const aheadDot = toConeX * fwdX + toConeY * fwdY;
        if (od > 1e-4 && od < 0.21 && aheadDot > -0.02) {
          const w = ((0.21 - od) / 0.21) * 0.65;
          steerX -= (toConeX / od) * w;
          steerY -= (toConeY / od) * w;
        }
      }
      for (const sgn of [-1, 1]) {
        const px = ROLLER_LIMBO_X_MJ + sgn * ROLLER_LIMBO_HALF_SPAN_X;
        const toPostX = px - rx;
        const toPostY = ROLLER_LIMBO_Y_MJ - ry;
        const od = Math.hypot(toPostX, toPostY);
        if (od > 1e-4 && od < 0.20) {
          const w = ((0.20 - od) / 0.20) * 1.1;
          steerX -= (toPostX / od) * w;
          steerY -= (toPostY / od) * w;
        }
      }

      const angleToWp = Math.atan2(steerY, steerX);
      const yawErr = wrapPi(angleToWp - ryaw);
      // Smooth wide-arc roller steering (never spins in tight circles!)
      const cmdWz = THREE.MathUtils.clamp(yawErr * 1.25, -0.85, 0.85);
      const cmdVx =
        Math.abs(yawErr) > 1.05
          ? 0.26
          : THREE.MathUtils.clamp(0.40 + dist * 0.42, 0.40, 0.56) * Math.max(0.55, Math.cos(yawErr));

      setRlPolicy('roller', { autoReturnPolicy: null, durationSec: 0 });
      setRlCommand({
        vx: cmdVx,
        vy: 0,
        wz: cmdWz,
        headYaw: THREE.MathUtils.clamp(yawErr * 0.65, -0.45, 0.45),
        headPitch: 0.1,
        neckPitch: -0.02,
      });

      if (Math.abs(cmdWz) > 0.62 && skateSpeed > 0.14 && rollerSparkCooldown <= 0) {
        rollerSparkCooldown = 0.22;
        const scr = projectMjToScreen(rx, ry, 0.02);
        spawnParticles(scr.x, scr.y, 4, 0x38bdf8);
      }

      // Advance cleanly if reached OR if duck already skated past waypoint along segment (prevents looping back in circles!)
      const segDx = wp.xMj - prevWp.xMj;
      const segDy = wp.yMj - prevWp.yMj;
      const segLen = Math.hypot(segDx, segDy);
      const passedAlongTrack =
        segLen > 0.05 &&
        ((rx - wp.xMj) * (segDx / segLen) + (ry - wp.yMj) * (segDy / segLen)) > 0.03 &&
        dist < 0.44;

      if (dist < 0.22 || passedAlongTrack || phaseTimer > 4.2) {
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
      if (
        !rollerLimboClearedThisLap &&
        !rollerLimboBarBody?.knocked &&
        ry <= ROLLER_LIMBO_Y_MJ - 0.04 &&
        Math.abs(rx - ROLLER_LIMBO_X_MJ) < ROLLER_LIMBO_HALF_SPAN_X &&
        phaseTimer > 0.35
      ) {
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
        resetRollerRinkProps();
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
    const targetRy = STEP_FRONT_EDGE_Y_MJ - 0.085;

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
      const approachVx = steer.vx > 0.02 ? Math.max(0.28, Math.min(0.34, steer.vx)) : Math.max(-0.14, steer.vx);
      setRlCommand({
        vx: approachVx,
        vy: Math.max(-0.08, Math.min(0.08, steer.vy)),
        wz: Math.max(-0.65, Math.min(0.65, steer.wz)),
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.PI * 0.5 - ryaw) * 0.65, -0.35, 0.35),
        headPitch: 0.14,
        neckPitch: 0,
      });
      const distToEdge = STEP_FRONT_EDGE_Y_MJ - ry;
      const yawErr = Math.abs(wrapPi(Math.PI * 0.5 - ryaw));
      const alignedForStep =
        distToEdge >= 0.015 &&
        distToEdge <= 0.125 &&
        Math.abs(rx - laneX) < 0.085 &&
        yawErr < 0.28 &&
        frame.isStandingUpright;
      if ((alignedForStep && phaseTimer > 0.20) || phaseTimer > 3.2 || !frame.isStandingUpright) {
        if (!alignedForStep || distToEdge < 0.055) {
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
      if (phaseTimer > 0.32 && frame.isStandingUpright) {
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
        if (stepFallTimer > 0.65) {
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
        ry > STEP_FRONT_EDGE_Y_MJ + 0.09 &&
        frame.rootZMj > 0.133 &&
        frame.isStandingUpright;
      if ((onStep && phaseTimer > 0.45) || phaseTimer > 4.5) {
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

      const steer = computeArenaSteeringCmd(rx, ry, ryaw, nextLaneX, -0.20, Math.PI * 0.5);
      setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
      const descendVx = steer.vx > 0.02 ? Math.max(0.26, Math.min(0.32, steer.vx)) : Math.max(-0.15, steer.vx);
      setRlCommand({
        vx: descendVx,
        vy: Math.max(-0.08, Math.min(0.08, steer.vy)),
        wz: Math.max(-0.6, Math.min(0.6, steer.wz)),
        headPitch: ry > STEP_FRONT_EDGE_Y_MJ - 0.04 ? 0.22 : 0.10,
        headYaw: THREE.MathUtils.clamp(wrapPi(Math.PI * 0.5 - ryaw) * 0.5, -0.35, 0.35),
      });
      if ((steer.dist < 0.11 && Math.abs(wrapPi(Math.PI * 0.5 - ryaw)) < 0.35) || phaseTimer > 4.2) {
        if (phaseTimer > 4.2 || !frame.isStandingUpright) {
          resetMicroDuckRlAtPose(nextLaneX, -0.20, Math.PI * 0.5, false);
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

function updateSlamFoodsVisuals(elapsed: number, delta: number) {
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
      const lerpAlpha = Math.min(1, delta * 22);
      vis.group.position.x = THREE.MathUtils.lerp(vis.group.position.x, tmpMouthLocal.x, lerpAlpha);
      vis.group.position.y = THREE.MathUtils.lerp(vis.group.position.y, tmpMouthLocal.y - 9, lerpAlpha);
      vis.group.position.z = THREE.MathUtils.lerp(vis.group.position.z, tmpMouthLocal.z, lerpAlpha);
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
  updateSlamFoodsVisuals(elapsed, delta);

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
    // Stand tightly at 6.8cm ahead so the beak physically reaches the food during ground_pick!
    const standDist = 0.068;
    const desiredRx = THREE.MathUtils.clamp(
      targetFood.xMj - Math.cos(aimYaw) * standDist,
      -SLAM_HALF_X + 0.06,
      SLAM_HALF_X - 0.06
    );
    const desiredRy = THREE.MathUtils.clamp(
      targetFood.yMj - Math.sin(aimYaw) * standDist,
      -SLAM_HALF_Y + 0.06,
      SLAM_HALF_Y - 0.06
    );

    const steer = computeArenaSteeringCmd(rx, ry, ryaw, desiredRx, desiredRy, aimYaw, {
      posTol: 0.044,
      yawTol: 0.20,
    });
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
      headPitch: 0.28,
      neckPitch: -0.04,
      bodyZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
    });

    const actualFoodDist = Math.hypot(targetFood.xMj - rx, targetFood.yMj - ry);
    const actualFoodYawErr = Math.abs(wrapPi(aimYaw - ryaw));
    const closeEnoughToBite =
      (steer.arrived && actualFoodDist <= 0.105) ||
      (actualFoodDist >= 0.040 && actualFoodDist <= 0.102 && actualFoodYawErr < 0.22);

    if (closeEnoughToBite) {
      slamStage = 'PICK_EAT';
      phaseTimer = 0;
      currentItemPicked = false;
      setRlCommand({ vx: 0, vy: 0, wz: 0, headPitch: 0.30, headYaw: 0 });
      setRlPolicy('ground_pick', { autoReturnPolicy: null, durationSec: 0 });
    } else if (phaseTimer > 6.5) {
      // If obstructed on approach, return to A* path planning instead of biting thin air from far away
      slamStage = 'EXPLORE_OR_SEEK';
      phaseTimer = 0;
      slamPlanAccumSec = 0.25;
    }
  } else if (slamStage === 'PICK_EAT') {
    const targetFood = slamNav.foods.find((f) => f.id === slamTargetFoodId) || null;
    const pickPhase = getRlGroundPickPhase();
    if (!currentItemPicked) {
      const openProgress = THREE.MathUtils.clamp((pickPhase - 0.04) / 0.22, 0, 1);
      setRealMicroDuckJawOverride(THREE.MathUtils.lerp(0.08, 0.44, openProgress));
    } else {
      // Chomp jaw rhythm while chewing eaten food
      const chewJaw = slamCarryToDock ? 0.14 : 0.08 + Math.abs(Math.sin(elapsed * 18)) * 0.22;
      setRealMicroDuckJawOverride(chewJaw);
    }

    let mouthNearFood = false;
    const foodVis = slamFoodVisuals.find((v) => v.id === slamTargetFoodId);
    if (foodVis && arenaGroup && getRealMicroDuckMouthTipWorldPos(tmpMouthWorld)) {
      arenaGroup.updateWorldMatrix(true, false);
      tmpMouthLocal.copy(tmpMouthWorld);
      arenaGroup.worldToLocal(tmpMouthLocal);
      if (tmpMouthLocal.distanceTo(foodVis.group.position) <= 62) {
        mouthNearFood = true;
      }
    }

    if (!currentItemPicked && ((pickPhase >= 0.26 && mouthNearFood) || pickPhase >= 0.36 || phaseTimer >= 1.35)) {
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
