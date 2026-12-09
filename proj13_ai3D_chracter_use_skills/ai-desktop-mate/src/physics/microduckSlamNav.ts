/**
 * microduckSlamNav.ts - Full TypeScript 2D LiDAR SLAM, Sim-to-Real Localization
 * (NoisyOdometry + 2D ICP + Loop Closure + AMCL), Costmap (Walls + Keep-Out),
 * A* + Chaikin Smoothing, Dynamic-Obstacle DWA, Frontier Exploration, Duck-Eye RGB-D
 * Raycaster, Push Recovery, and Natural-Language Mission Parser.
 *
 * Coordinate convention matches MuJoCo + Three.js Arena:
 * - xMj in [-SLAM_HALF_X, +SLAM_HALF_X] (Screen Back -> Front, Grid row 0..SLAM_ROWS-1)
 * - yMj in [-SLAM_HALF_Y, +SLAM_HALF_Y] (Screen Left -> Right, Grid col 0..SLAM_COLS-1)
 * - yawRad = 0 points along +xMj (Screen Front); +PI/2 points along +yMj (Screen Right)
 */

export const SLAM_HALF_X = 1.225;
export const SLAM_HALF_Y = 1.75;
export const SLAM_RES = 0.07;
export const SLAM_COLS = Math.round((SLAM_HALF_Y * 2) / SLAM_RES); // 50
export const SLAM_ROWS = Math.round((SLAM_HALF_X * 2) / SLAM_RES); // 35
export const SLAM_NUM_RAYS = 96;
export const SLAM_MAX_RANGE = 4.2;
export const SLAM_FOV_RAD = (76 * Math.PI) / 180;
export const SLAM_CAM_RANGE = 2.6;
export const SLAM_SCENT_RANGE = 0.36;
export const SLAM_HARD_RADIUS = 1.4; // ~9.8 cm lethal margin (duck radius 7.5 cm)
export const SLAM_INFLATE_RADIUS = 3.5; // ~24.5 cm soft repulsion gradient

export type SlamPresetId =
  | 'empty'
  | 'u_maze'
  | 'mini_office'
  | 'warehouse'
  | 'spiral_lab'
  | 'apartment'
  | 'random_maze';
export type SlamFoodKind = 'apple' | 'corn' | 'berry';
export type SlamControlMode = 'auto_forage' | 'explore_only' | 'goto_goal' | 'teleop';

export interface SlamPose2D {
  x: number;
  y: number;
  yaw: number;
}

export interface SlamFoodItem {
  id: number;
  xMj: number;
  yMj: number;
  kind: SlamFoodKind;
  discovered: boolean;
  eaten: boolean;
}

export interface SlamLidarRay {
  xEnd: number;
  yEnd: number;
  hit: boolean;
  dist: number;
}

export interface SlamPoint2D {
  xMj: number;
  yMj: number;
}

export interface SlamDynamicObstacle {
  active: boolean;
  xMj: number;
  yMj: number;
  vx: number;
  vy: number;
  radius: number;
  pA: SlamPoint2D;
  pB: SlamPoint2D;
  phase: number;
}

export interface SlamMissionStep {
  type: 'FORAGE_ALL' | 'EXPLORE_ALL' | 'GO_DOCK' | 'GOTO';
  label: string;
  target?: SlamPoint2D;
}

export interface SlamCameraDetection {
  label: string;
  color: string;
  distM: number;
  screenX: number; // 0..1 left to right
  boxW: number;
  boxH: number;
}

export interface SlamCameraFrame {
  cols: number;
  wallDists: Float32Array;
  wallIsKeepOut: Uint8Array;
  detections: SlamCameraDetection[];
}

export interface SlamSnapshot {
  cols: number;
  rows: number;
  halfX: number;
  halfY: number;
  res: number;
  preset: SlamPresetId;
  wallsVersion: number;
  trueWalls: Uint8Array;
  keepOutGrid: Uint8Array;
  slamGrid: Uint8Array;
  costmap: Float32Array;
  robotX: number;
  robotY: number;
  robotYaw: number;
  estPose: SlamPose2D;
  odomPose: SlamPose2D;
  trail: SlamPoint2D[];
  lidarRays: SlamLidarRay[];
  astarPath: SlamPoint2D[];
  dwaTraj: SlamPoint2D[];
  dwaCandidates: SlamPoint2D[][];
  amclParticles: SlamPose2D[];
  foods: SlamFoodItem[];
  dockPos: SlamPoint2D;
  dynamicObstacle: SlamDynamicObstacle;
  goalPos: SlamPoint2D | null;
  goalKind: 'food' | 'frontier' | 'dock' | 'waypoint' | 'none';
  controlMode: SlamControlMode;
  simToReal: boolean;
  carryToDock: boolean;
  dynamicObsEnabled: boolean;
  carryingFoodId: number | null;
  batteryPct: number;
  icpErrorCm: number;
  driftCm: number;
  loopClosures: number;
  pushRecoveryActive: boolean;
  cmdVx: number;
  cmdWz: number;
  statusLabel: string;
  discoveredPct: number;
  score: number;
  totalFoods: number;
  paused: boolean;
  missionQueue: SlamMissionStep[];
  eventLog: string[];
  cameraFrame: SlamCameraFrame;
}

export function wrapPi(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampFloat(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function randGauss(std: number): number {
  if (std <= 0) return 0;
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return std * Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function worldToGrid(xMj: number, yMj: number): { col: number; row: number } {
  const col = clampInt(Math.floor((yMj + SLAM_HALF_Y) / SLAM_RES), 0, SLAM_COLS - 1);
  const row = clampInt(Math.floor((xMj + SLAM_HALF_X) / SLAM_RES), 0, SLAM_ROWS - 1);
  return { col, row };
}

export function gridToWorld(col: number, row: number): SlamPoint2D {
  return {
    xMj: -SLAM_HALF_X + (row + 0.5) * SLAM_RES,
    yMj: -SLAM_HALF_Y + (col + 0.5) * SLAM_RES,
  };
}

/**
 * Smooths (vx, vy, yawRate) commands so the bipedal robot walks without jerky falls.
 */
export class CommandSmoother {
  private readonly alpha: number;
  private readonly maxDv: number;
  private readonly maxDw: number;
  public vx = 0;
  public vy = 0;
  public wz = 0;

  constructor(alpha = 0.35, maxDv = 0.06, maxDw = 0.28) {
    this.alpha = alpha;
    this.maxDv = maxDv;
    this.maxDw = maxDw;
  }

  public update(tvx: number, tvy: number, twz: number): { vx: number; vy: number; wz: number } {
    this.vx += clampFloat(this.alpha * (tvx - this.vx), -this.maxDv, this.maxDv);
    this.vy += clampFloat(this.alpha * (tvy - this.vy), -this.maxDv, this.maxDv);
    this.wz += clampFloat(this.alpha * (twz - this.wz), -this.maxDw, this.maxDw);
    return { vx: this.vx, vy: this.vy, wz: this.wz };
  }

  public reset(): void {
    this.vx = 0;
    this.vy = 0;
    this.wz = 0;
  }
}

/**
 * Reflexive push recovery: reads IMU roll/pitch & angular velocities and injects
 * lateral/forward stepping corrections to keep MicroDuck upright when bumped.
 */
export class PushRecoveryController {
  private readonly kpRoll: number;
  private readonly kdRoll: number;
  private readonly kpPitch: number;
  private readonly kdPitch: number;
  private readonly deadzoneRad: number;

  constructor(
    kpRoll = 1.4,
    kdRoll = 0.18,
    kpPitch = 1.2,
    kdPitch = 0.15,
    deadzoneDeg = 6.0
  ) {
    this.kpRoll = kpRoll;
    this.kdRoll = kdRoll;
    this.kpPitch = kpPitch;
    this.kdPitch = kdPitch;
    this.deadzoneRad = (deadzoneDeg * Math.PI) / 180;
  }

  public compute(
    rollRad: number,
    pitchRad: number,
    wx: number,
    wy: number
  ): { dvx: number; dvy: number; triggered: boolean } {
    let dvx = 0;
    let dvy = 0;
    let triggered = false;

    if (Math.abs(rollRad) > this.deadzoneRad || Math.abs(wx) > 1.2) {
      dvy = clampFloat(-this.kpRoll * rollRad - this.kdRoll * wx, -0.18, 0.18);
      triggered = true;
    }
    if (Math.abs(pitchRad) > this.deadzoneRad || Math.abs(wy) > 1.2) {
      dvx = clampFloat(this.kpPitch * pitchRad + this.kdPitch * wy, -0.22, 0.22);
      triggered = true;
    }

    return { dvx, dvy, triggered };
  }
}

/**
 * Active head gaze controller: looks toward nearest visible food, person/obstacle, or curve lookahead.
 */
export class ActiveGazeController {
  private readonly maxYaw: number;
  private readonly maxPitch: number;
  public curYaw = 0;
  public curPitch = 0;

  constructor(maxYaw = 0.52, maxPitch = 0.32) {
    this.maxYaw = maxYaw;
    this.maxPitch = maxPitch;
  }

  public update(
    rx: number,
    ry: number,
    ryaw: number,
    lookaheadPt: SlamPoint2D | null,
    foodPt: SlamPoint2D | null,
    statusTag: string,
    elapsed: number,
    dynObsPt?: SlamPoint2D | null
  ): { headYaw: number; headPitch: number; neckPitch: number } {
    let targetYaw = 0;
    let targetPitch = 0.06;

    if (statusTag === 'IDLE_DONE' || statusTag === 'DOCK_CHARGING') {
      targetYaw = 0.32 * Math.sin(1.8 * elapsed);
      targetPitch = -0.05;
    } else if (foodPt) {
      const dx = foodPt.xMj - rx;
      const dy = foodPt.yMj - ry;
      const rel = wrapPi(Math.atan2(dy, dx) - ryaw);
      targetYaw = clampFloat(rel * 0.85, -this.maxYaw, this.maxYaw);
      targetPitch = Math.hypot(dx, dy) < 0.45 ? 0.24 : 0.14;
    } else if (dynObsPt && Math.hypot(dynObsPt.xMj - rx, dynObsPt.yMj - ry) < 0.75) {
      const dx = dynObsPt.xMj - rx;
      const dy = dynObsPt.yMj - ry;
      const rel = wrapPi(Math.atan2(dy, dx) - ryaw);
      if (Math.abs(rel) < 1.2) {
        targetYaw = clampFloat(rel, -this.maxYaw, this.maxYaw);
        targetPitch = -0.12;
      }
    } else if (lookaheadPt) {
      const dx = lookaheadPt.xMj - rx;
      const dy = lookaheadPt.yMj - ry;
      const rel = wrapPi(Math.atan2(dy, dx) - ryaw);
      targetYaw = clampFloat(rel * 0.85, -this.maxYaw, this.maxYaw);
      targetPitch = 0.08;
    } else {
      targetYaw = 0.25 * Math.sin(1.4 * elapsed);
      targetPitch = 0.08;
    }

    this.curYaw = 0.75 * this.curYaw + 0.25 * targetYaw;
    this.curPitch = 0.75 * this.curPitch + 0.25 * clampFloat(targetPitch, -this.maxPitch, this.maxPitch);
    return {
      headYaw: this.curYaw,
      headPitch: this.curPitch,
      neckPitch: -0.04,
    };
  }

  public reset(): void {
    this.curYaw = 0;
    this.curPitch = 0;
  }
}

/**
 * Simulates Leg Odometry + IMU with slip and yaw drift for Sim-to-Real SLAM testing.
 */
export class NoisyOdometry {
  private prevGt: SlamPose2D;
  public odomPose: SlamPose2D;
  private readonly slipStd: number;
  private readonly yawBias: number;
  private readonly yawStd: number;

  constructor(
    initPose: SlamPose2D,
    slipStd = 0.055,
    yawBias = 0.012,
    yawStd = 0.014
  ) {
    this.prevGt = { ...initPose };
    this.odomPose = { ...initPose };
    this.slipStd = slipStd;
    this.yawBias = yawBias;
    this.yawStd = yawStd;
  }

  public reset(pose: SlamPose2D): void {
    this.prevGt = { ...pose };
    this.odomPose = { ...pose };
  }

  public syncGt(currGt: SlamPose2D): void {
    this.prevGt = { ...currGt };
  }

  public update(
    currGt: SlamPose2D,
    noisy: boolean
  ): { delta: { dxLoc: number; dyLoc: number; dyaw: number }; odomPose: SlamPose2D } {
    const dxW = currGt.x - this.prevGt.x;
    const dyW = currGt.y - this.prevGt.y;
    const c0 = Math.cos(this.prevGt.yaw);
    const s0 = Math.sin(this.prevGt.yaw);
    const dxLoc = c0 * dxW + s0 * dyW;
    const dyLoc = -s0 * dxW + c0 * dyW;
    const dyaw = wrapPi(currGt.yaw - this.prevGt.yaw);
    const stepDist = Math.hypot(dxLoc, dyLoc);

    let dxN = dxLoc;
    let dyN = dyLoc;
    let dyawN = dyaw;

    if (noisy && (stepDist > 0.002 || Math.abs(dyaw) > 0.002)) {
      dxN = dxLoc * (1.0 + randGauss(this.slipStd));
      dyN = dyLoc + randGauss(this.slipStd * stepDist * 0.5);
      dyawN = dyaw + this.yawBias * stepDist + randGauss(this.yawStd * (stepDist + 0.03));
    }

    const co = Math.cos(this.odomPose.yaw);
    const so = Math.sin(this.odomPose.yaw);
    this.odomPose = {
      x: this.odomPose.x + co * dxN - so * dyN,
      y: this.odomPose.y + so * dxN + co * dyN,
      yaw: wrapPi(this.odomPose.yaw + dyawN),
    };
    this.prevGt = { ...currGt };
    return {
      delta: { dxLoc: dxN, dyLoc: dyN, dyaw: dyawN },
      odomPose: { ...this.odomPose },
    };
  }
}

/**
 * 2D point-to-point ICP scan matcher using closed-form 2D Kabsch rotation.
 */
export function icpScanMatching2d(
  localPts: Array<[number, number]>,
  targetPts: Array<[number, number]>,
  predPose: SlamPose2D,
  opts?: { maxIter?: number; maxCorrDist?: number; gateXY?: number; gateYaw?: number }
): { pose: SlamPose2D; meanErr: number } {
  const maxIter = opts?.maxIter ?? 8;
  const maxCorrDist = opts?.maxCorrDist ?? 0.24;
  const gateXY = opts?.gateXY ?? 0.14;
  const gateYaw = opts?.gateYaw ?? 0.14;

  if (localPts.length < 12 || targetPts.length < 20) {
    return { pose: { ...predPose }, meanErr: 9.9 };
  }

  let x = predPose.x;
  let y = predPose.y;
  let yaw = predPose.yaw;
  let meanErr = 9.9;
  const maxCorrSq = maxCorrDist * maxCorrDist;

  for (let iter = 0; iter < maxIter; iter++) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);

    let sumPx = 0;
    let sumPy = 0;
    let sumQx = 0;
    let sumQy = 0;
    let count = 0;
    let errSum = 0;
    const pairs: Array<[number, number, number, number]> = [];

    for (let i = 0; i < localPts.length; i++) {
      const lx = localPts[i][0];
      const ly = localPts[i][1];
      const wx = x + c * lx - s * ly;
      const wy = y + s * lx + c * ly;

      let bestD2 = maxCorrSq;
      let bestQx = 0;
      let bestQy = 0;
      let found = false;

      for (let j = 0; j < targetPts.length; j++) {
        const tx = targetPts[j][0];
        const ty = targetPts[j][1];
        const d2 = (wx - tx) * (wx - tx) + (wy - ty) * (wy - ty);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestQx = tx;
          bestQy = ty;
          found = true;
        }
      }

      if (found) {
        pairs.push([wx, wy, bestQx, bestQy]);
        sumPx += wx;
        sumPy += wy;
        sumQx += bestQx;
        sumQy += bestQy;
        errSum += Math.sqrt(bestD2);
        count++;
      }
    }

    if (count < 10) break;
    meanErr = errSum / count;

    const pmx = sumPx / count;
    const pmy = sumPy / count;
    const qmx = sumQx / count;
    const qmy = sumQy / count;

    let num = 0;
    let den = 0;
    for (let i = 0; i < pairs.length; i++) {
      const px = pairs[i][0] - pmx;
      const py = pairs[i][1] - pmy;
      const qx = pairs[i][2] - qmx;
      const qy = pairs[i][3] - qmy;
      num += px * qy - py * qx;
      den += px * qx + py * qy;
    }

    const dyaw = Math.atan2(num, den);
    const cr = Math.cos(dyaw);
    const sr = Math.sin(dyaw);
    const tdx = qmx - (cr * pmx - sr * pmy);
    const tdy = qmy - (sr * pmx + cr * pmy);

    x += tdx;
    y += tdy;
    yaw = wrapPi(yaw + dyaw);
    if (Math.hypot(tdx, tdy) < 0.002 && Math.abs(dyaw) < 0.002) {
      break;
    }
  }

  const dxT = clampFloat(x - predPose.x, -gateXY, gateXY);
  const dyT = clampFloat(y - predPose.y, -gateXY, gateXY);
  const dyawT = clampFloat(wrapPi(yaw - predPose.yaw), -gateYaw, gateYaw);
  return {
    pose: {
      x: predPose.x + dxT,
      y: predPose.y + dyT,
      yaw: wrapPi(predPose.yaw + dyawT),
    },
    meanErr,
  };
}

/**
 * Keyframe-based Loop Closure manager correcting accumulated drift when revisiting areas.
 */
export class LoopClosureManager {
  private keyframes: Array<{ pose: SlamPose2D; worldPts: Array<[number, number]> }> = [];
  private readonly kfDist: number;
  private readonly searchRadius: number;
  private readonly minGap: number;
  public closureCount = 0;

  constructor(kfDist = 0.45, searchRadius = 0.75, minGap = 4) {
    this.kfDist = kfDist;
    this.searchRadius = searchRadius;
    this.minGap = minGap;
  }

  public reset(): void {
    this.keyframes = [];
    this.closureCount = 0;
  }

  public maybeAddAndClose(
    pose: SlamPose2D,
    localPts: Array<[number, number]>
  ): { pose: SlamPose2D; closed: boolean } {
    if (localPts.length < 16) {
      return { pose, closed: false };
    }

    let closed = false;
    let newPose = pose;
    if (this.keyframes.length > this.minGap) {
      const limit = this.keyframes.length - this.minGap;
      for (let i = 0; i < limit; i++) {
        const kf = this.keyframes[i];
        if (Math.hypot(pose.x - kf.pose.x, pose.y - kf.pose.y) < this.searchRadius) {
          const res = icpScanMatching2d(localPts, kf.worldPts, pose, {
            maxIter: 8,
            maxCorrDist: 0.30,
            gateXY: 0.22,
            gateYaw: 0.22,
          });
          if (res.meanErr < 0.065) {
            newPose = res.pose;
            this.closureCount++;
            closed = true;
            break;
          }
        }
      }
    }

    const lastKf = this.keyframes[this.keyframes.length - 1];
    if (
      !lastKf ||
      Math.hypot(newPose.x - lastKf.pose.x, newPose.y - lastKf.pose.y) >= this.kfDist
    ) {
      const c = Math.cos(newPose.yaw);
      const s = Math.sin(newPose.yaw);
      const worldPts: Array<[number, number]> = localPts.map(([lx, ly]) => [
        newPose.x + c * lx - s * ly,
        newPose.y + s * lx + c * ly,
      ]);
      this.keyframes.push({ pose: { ...newPose }, worldPts });
      if (this.keyframes.length > 48) {
        this.keyframes.shift();
      }
    }

    return { pose: newPose, closed };
  }
}

/**
 * Adaptive Monte Carlo Localization (Particle Filter) for kidnapped-robot relocalization.
 */
export class AMCLParticleFilter {
  public particles: SlamPose2D[] = [];
  private readonly nParticles: number;

  constructor(nParticles = 220) {
    this.nParticles = nParticles;
  }

  public relocalize(
    slamGrid: Uint8Array,
    localPts: Array<[number, number]>,
    nRounds = 3
  ): { bestPose: SlamPose2D | null; particles: SlamPose2D[] } {
    const freeCells: Array<{ col: number; row: number }> = [];
    const occupied = new Uint8Array(SLAM_COLS * SLAM_ROWS);
    const mapOccPts: Array<[number, number]> = [];
    for (let r = 0; r < SLAM_ROWS; r++) {
      for (let c = 0; c < SLAM_COLS; c++) {
        const idx = r * SLAM_COLS + c;
        if (slamGrid[idx] === 1) {
          freeCells.push({ col: c, row: r });
        } else if (slamGrid[idx] === 2) {
          occupied[idx] = 1;
          if ((r + c) % 2 === 0) {
            const wp = gridToWorld(c, r);
            mapOccPts.push([wp.xMj, wp.yMj]);
          }
        }
      }
    }

    if (freeCells.length < 15 || localPts.length < 10) {
      return { bestPose: null, particles: [] };
    }

    const distCells = new Float32Array(SLAM_COLS * SLAM_ROWS);
    computeEuclideanDistanceField(occupied, SLAM_COLS, SLAM_ROWS, distCells);

    const ptsSub: Array<[number, number]> = [];
    for (let i = 0; i < localPts.length; i += 3) {
      ptsSub.push(localPts[i]);
    }
    if (ptsSub.length < 6) {
      return { bestPose: null, particles: [] };
    }

    const scorePose = (p: SlamPose2D): number => {
      const rc = Math.floor((p.y + SLAM_HALF_Y) / SLAM_RES);
      const rr = Math.floor((p.x + SLAM_HALF_X) / SLAM_RES);
      if (rc < 0 || rc >= SLAM_COLS || rr < 0 || rr >= SLAM_ROWS) return 1e-8;
      if (slamGrid[rr * SLAM_COLS + rc] === 2) return 1e-8;
      const freeMult = slamGrid[rr * SLAM_COLS + rc] === 1 ? 1.0 : 0.15;

      const c = Math.cos(p.yaw);
      const s = Math.sin(p.yaw);
      let sqSum = 0;
      let okCount = 0;
      for (let j = 0; j < ptsSub.length; j++) {
        const wx = p.x + c * ptsSub[j][0] - s * ptsSub[j][1];
        const wy = p.y + s * ptsSub[j][0] + c * ptsSub[j][1];
        const col = Math.floor((wy + SLAM_HALF_Y) / SLAM_RES);
        const row = Math.floor((wx + SLAM_HALF_X) / SLAM_RES);
        if (col >= 0 && col < SLAM_COLS && row >= 0 && row < SLAM_ROWS) {
          const dM = distCells[row * SLAM_COLS + col] * SLAM_RES;
          sqSum += dM * dM;
          okCount++;
        }
      }
      if (okCount < 5) return 1e-7;
      return freeMult * Math.exp(-(sqSum / okCount) / 0.02);
    };

    // Global seed sweep over sampled free cells x 12 orientations for deterministic coverage
    const nYawBins = 12;
    const nSeedCells = Math.min(freeCells.length, 160);
    const seedCandidates: Array<{ pose: SlamPose2D; w: number }> = [];
    for (let ci = 0; ci < nSeedCells; ci++) {
      const cellIdx =
        nSeedCells >= freeCells.length
          ? ci
          : Math.floor((ci / nSeedCells) * freeCells.length + Math.random() * 2) % freeCells.length;
      const cell = freeCells[cellIdx];
      const wPos = gridToWorld(cell.col, cell.row);
      for (let yi = 0; yi < nYawBins; yi++) {
        const yaw = wrapPi(-Math.PI + (yi / nYawBins) * Math.PI * 2);
        const pose: SlamPose2D = { x: wPos.xMj, y: wPos.yMj, yaw };
        seedCandidates.push({ pose, w: scorePose(pose) });
      }
    }
    seedCandidates.sort((a, b) => b.w - a.w);

    let current: SlamPose2D[] = [];
    const eliteCount = Math.min(seedCandidates.length, Math.max(40, Math.floor(this.nParticles * 0.7)));
    for (let i = 0; i < this.nParticles; i++) {
      if (i < eliteCount) {
        const base = seedCandidates[i % Math.min(seedCandidates.length, 48)].pose;
        current.push({
          x: clampFloat(base.x + randGauss(0.03), -SLAM_HALF_X + 0.06, SLAM_HALF_X - 0.06),
          y: clampFloat(base.y + randGauss(0.03), -SLAM_HALF_Y + 0.06, SLAM_HALF_Y - 0.06),
          yaw: wrapPi(base.yaw + randGauss(0.14)),
        });
      } else {
        const cell = freeCells[Math.floor(Math.random() * freeCells.length)];
        const w = gridToWorld(cell.col, cell.row);
        current.push({
          x: w.xMj + randGauss(0.015),
          y: w.yMj + randGauss(0.015),
          yaw: (Math.random() * 2 - 1) * Math.PI,
        });
      }
    }

    const weights = new Float64Array(this.nParticles);
    let bestPose: SlamPose2D = { ...current[0] };

    for (let round = 0; round < nRounds; round++) {
      let wSum = 0;
      let bestW = -1;
      let bestIdx = 0;

      for (let i = 0; i < this.nParticles; i++) {
        const wVal = scorePose(current[i]);
        weights[i] = wVal;
        wSum += wVal;
        if (wVal > bestW) {
          bestW = wVal;
          bestIdx = i;
        }
      }

      bestPose = { ...current[bestIdx] };

      const noiseXY = 0.075 / (round + 1);
      const noiseYaw = 0.16 / (round + 1);
      const resampled: SlamPose2D[] = new Array(this.nParticles);
      for (let i = 0; i < this.nParticles; i++) {
        let target = Math.random() * wSum;
        let pick = 0;
        for (let k = 0; k < this.nParticles; k++) {
          target -= weights[k];
          if (target <= 0) {
            pick = k;
            break;
          }
        }
        const base = current[pick];
        resampled[i] = {
          x: clampFloat(base.x + randGauss(noiseXY), -SLAM_HALF_X + 0.06, SLAM_HALF_X - 0.06),
          y: clampFloat(base.y + randGauss(noiseXY), -SLAM_HALF_Y + 0.06, SLAM_HALF_Y - 0.06),
          yaw: wrapPi(base.yaw + randGauss(noiseYaw)),
        };
      }
      current = resampled;
    }

    if (mapOccPts.length >= 20) {
      const refined = icpScanMatching2d(localPts, mapOccPts, bestPose, {
        maxIter: 6,
        maxCorrDist: 0.25,
        gateXY: 0.16,
        gateYaw: 0.35,
      });
      if (refined.meanErr < 0.08) {
        bestPose = refined.pose;
      }
    }

    this.particles = current;
    return { bestPose, particles: current };
  }
}

/**
 * Exact 2D Euclidean Distance Transform (Felzenszwalb & Huttenlocher, O(W*H))
 * computing distance in cell units from any cell where `occupied[i] === 1`.
 */
function computeEuclideanDistanceField(
  occupied: Uint8Array,
  cols: number,
  rows: number,
  out: Float32Array
): void {
  const INF = 1e9;
  const maxDim = Math.max(cols, rows);
  const f = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);
  const temp = new Float32Array(cols * rows);

  const edt1d = (len: number, outArr: Float32Array, stride: number, offset: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = 0;
      while (true) {
        const vk = v[k];
        s = (f[q] + q * q - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
        if (s <= z[k]) {
          k--;
          if (k < 0) {
            k = 0;
            break;
          }
        } else {
          break;
        }
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      const d = q - v[k];
      outArr[offset + q * stride] = d * d + f[v[k]];
    }
  };

  for (let r = 0; r < rows; r++) {
    const base = r * cols;
    for (let c = 0; c < cols; c++) {
      f[c] = occupied[base + c] ? 0 : INF;
    }
    edt1d(cols, temp, 1, base);
  }

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      f[r] = temp[r * cols + c];
    }
    edt1d(rows, out, cols, c);
  }

  for (let i = 0; i < out.length; i++) {
    out[i] = Math.sqrt(Math.max(0, out[i]));
  }
}

interface HeapNode {
  f: number;
  idx: number;
}

class MinHeap {
  private data: HeapNode[] = [];

  public get size(): number {
    return this.data.length;
  }

  public push(f: number, idx: number): void {
    const d = this.data;
    d.push({ f, idx });
    let i = d.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (d[p].f <= d[i].f) break;
      const tmp = d[p];
      d[p] = d[i];
      d[i] = tmp;
      i = p;
    }
  }

  public pop(): HeapNode | undefined {
    const d = this.data;
    if (d.length === 0) return undefined;
    const top = d[0];
    const last = d.pop()!;
    if (d.length > 0) {
      d[0] = last;
      let i = 0;
      const n = d.length;
      while (true) {
        let best = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < n && d[l].f < d[best].f) best = l;
        if (r < n && d[r].f < d[best].f) best = r;
        if (best === i) break;
        const tmp = d[i];
        d[i] = d[best];
        d[best] = tmp;
        i = best;
      }
    }
    return top;
  }
}

const FOOD_KINDS: SlamFoodKind[] = ['apple', 'corn', 'berry'];

export function createDynamicObstacleForPreset(preset: SlamPresetId): SlamDynamicObstacle {
  if (preset === 'empty') {
    const pA = gridToWorld(18, 8);
    const pB = gridToWorld(32, 26);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.085,
      pA,
      pB,
      phase: 0,
    };
  }
  if (preset === 'u_maze') {
    const pA = gridToWorld(23, 21);
    const pB = gridToWorld(23, 30);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.085,
      pA,
      pB,
      phase: 0,
    };
  }
  if (preset === 'mini_office') {
    const pA = gridToWorld(18, 22);
    const pB = gridToWorld(31, 12);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.085,
      pA,
      pB,
      phase: 0,
    };
  }
  if (preset === 'warehouse') {
    const pA = gridToWorld(11, 17);
    const pB = gridToWorld(45, 17);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.09,
      pA,
      pB,
      phase: 0,
    };
  }
  if (preset === 'spiral_lab') {
    const pA = gridToWorld(17, 24);
    const pB = gridToWorld(32, 24);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.085,
      pA,
      pB,
      phase: 0,
    };
  }
  if (preset === 'apartment') {
    const pA = gridToWorld(13, 17);
    const pB = gridToWorld(43, 17);
    return {
      active: true,
      xMj: pA.xMj,
      yMj: pA.yMj,
      vx: 0,
      vy: 0,
      radius: 0.085,
      pA,
      pB,
      phase: 0,
    };
  }
  const pA = gridToWorld(14, 24);
  const pB = gridToWorld(35, 24);
  return {
    active: true,
    xMj: pA.xMj,
    yMj: pA.yMj,
    vx: 0,
    vy: 0,
    radius: 0.085,
    pA,
    pB,
    phase: 0,
  };
}

export function stepDynamicObstacle(obs: SlamDynamicObstacle, delta: number): void {
  if (!obs.active) {
    obs.vx = 0;
    obs.vy = 0;
    return;
  }
  const speed = 0.52;
  const prevX = obs.xMj;
  const prevY = obs.yMj;
  obs.phase += delta * speed;
  const t = 0.5 - 0.5 * Math.cos(obs.phase);
  obs.xMj = obs.pA.xMj + (obs.pB.xMj - obs.pA.xMj) * t;
  obs.yMj = obs.pA.yMj + (obs.pB.yMj - obs.pA.yMj) * t;
  const dtSafe = Math.max(0.005, delta);
  obs.vx = (obs.xMj - prevX) / dtSafe;
  obs.vy = (obs.yMj - prevY) / dtSafe;
}

export class MicroDuckSlamNav {
  public readonly cols = SLAM_COLS;
  public readonly rows = SLAM_ROWS;
  public readonly trueWalls = new Uint8Array(SLAM_COLS * SLAM_ROWS);
  public readonly keepOutGrid = new Uint8Array(SLAM_COLS * SLAM_ROWS);
  public readonly occLogOdds = new Float32Array(SLAM_COLS * SLAM_ROWS);
  public readonly slamGrid = new Uint8Array(SLAM_COLS * SLAM_ROWS); // 0 unknown, 1 free, 2 occ
  public readonly costmap = new Float32Array(SLAM_COLS * SLAM_ROWS);
  public readonly distField = new Float32Array(SLAM_COLS * SLAM_ROWS);

  private readonly lethalScratch = new Uint8Array(SLAM_COLS * SLAM_ROWS);
  private readonly wallSealScratch = new Uint8Array(SLAM_COLS * SLAM_ROWS);
  private readonly gScoreScratch = new Float32Array(SLAM_COLS * SLAM_ROWS);
  private readonly cameFromScratch = new Int32Array(SLAM_COLS * SLAM_ROWS);

  public preset: SlamPresetId = 'u_maze';
  public wallsVersion = 1;
  public keepOutVersion = 1;
  public foodsVersion = 1;
  public foods: SlamFoodItem[] = [];
  public dockPos: SlamPoint2D = gridToWorld(5, 5);
  public spawnPose: SlamPose2D = {
    x: -0.34,
    y: -0.66,
    yaw: Math.PI * 0.5,
  };
  private nextFoodId = 1;

  constructor(initialPreset: SlamPresetId = 'u_maze') {
    this.loadPreset(initialPreset);
  }

  private fillRectGrid(
    arr: Uint8Array,
    c0: number,
    r0: number,
    c1: number,
    r1: number,
    val = 1
  ): void {
    const ca = clampInt(Math.min(c0, c1), 0, this.cols - 1);
    const cb = clampInt(Math.max(c0, c1), 0, this.cols - 1);
    const ra = clampInt(Math.min(r0, r1), 0, this.rows - 1);
    const rb = clampInt(Math.max(r0, r1), 0, this.rows - 1);
    for (let r = ra; r <= rb; r++) {
      for (let c = ca; c <= cb; c++) {
        arr[r * this.cols + c] = val;
      }
    }
  }

  private addBorderWalls(): void {
    this.fillRectGrid(this.trueWalls, 0, 0, this.cols - 1, 0, 1);
    this.fillRectGrid(this.trueWalls, 0, this.rows - 1, this.cols - 1, this.rows - 1, 1);
    this.fillRectGrid(this.trueWalls, 0, 0, 0, this.rows - 1, 1);
    this.fillRectGrid(this.trueWalls, this.cols - 1, 0, this.cols - 1, this.rows - 1, 1);
  }

  public resetSlamMemory(): void {
    this.occLogOdds.fill(0);
    this.slamGrid.fill(0);
    this.costmap.fill(1);
    for (const f of this.foods) {
      if (!f.eaten) f.discovered = false;
    }
    this.foodsVersion++;
  }

  public loadPreset(preset: SlamPresetId): void {
    this.preset = preset;
    this.trueWalls.fill(0);
    this.keepOutGrid.fill(0);
    this.addBorderWalls();
    this.foods = [];
    this.nextFoodId = 1;

    if (preset === 'empty') {
      const sp = gridToWorld(7, 17);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: 0 };
      this.dockPos = gridToWorld(6, 6);
      this.addFoodAtCell(22, 10);
      this.addFoodAtCell(32, 24);
      this.addFoodAtCell(42, 16);
    } else if (preset === 'u_maze') {
      this.fillRectGrid(this.trueWalls, 16, 1, 16, 22, 1);
      this.fillRectGrid(this.trueWalls, 33, 12, 33, 33, 1);
      this.fillRectGrid(this.trueWalls, 25, 12, 32, 12, 1);
      this.fillRectGrid(this.keepOutGrid, 38, 4, 42, 7, 1);
      const sp = gridToWorld(8, 8);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: 0 };
      this.dockPos = gridToWorld(6, 4);
      this.addFoodAtCell(8, 28);
      this.addFoodAtCell(24, 7);
      this.addFoodAtCell(29, 20);
      this.addFoodAtCell(42, 27);
    } else if (preset === 'mini_office') {
      this.fillRectGrid(this.trueWalls, 12, 7, 17, 12, 1);
      this.fillRectGrid(this.trueWalls, 31, 21, 37, 26, 1);
      this.fillRectGrid(this.trueWalls, 23, 15, 26, 18, 1);
      this.fillRectGrid(this.trueWalls, 25, 1, 25, 7, 1);
      this.fillRectGrid(this.keepOutGrid, 38, 28, 43, 31, 1);
      this.fillRectGrid(this.keepOutGrid, 5, 15, 8, 18, 1);
      const sp = gridToWorld(6, 26);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: Math.PI * 0.45 };
      this.dockPos = gridToWorld(5, 5);
      this.addFoodAtCell(9, 10);
      this.addFoodAtCell(34, 8);
      this.addFoodAtCell(24, 28);
      this.addFoodAtCell(43, 21);
    } else if (preset === 'warehouse') {
      // 6 parallel storage racks with central cross-aisle (r=15..20) and loading bay (c=1..10)
      this.fillRectGrid(this.trueWalls, 14, 6, 15, 14, 1);
      this.fillRectGrid(this.trueWalls, 14, 21, 15, 28, 1);
      this.fillRectGrid(this.trueWalls, 26, 6, 27, 14, 1);
      this.fillRectGrid(this.trueWalls, 26, 21, 27, 28, 1);
      this.fillRectGrid(this.trueWalls, 38, 6, 39, 14, 1);
      this.fillRectGrid(this.trueWalls, 38, 21, 39, 28, 1);
      // Forklift Keep-Out zones in top & bottom aisles
      this.fillRectGrid(this.keepOutGrid, 20, 2, 22, 4, 1);
      this.fillRectGrid(this.keepOutGrid, 31, 30, 33, 32, 1);
      const sp = gridToWorld(6, 17);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: Math.PI * 0.5 };
      this.dockPos = gridToWorld(5, 5);
      this.addFoodAtCell(20, 10);
      this.addFoodAtCell(32, 10);
      this.addFoodAtCell(44, 10);
      this.addFoodAtCell(21, 25);
      this.addFoodAtCell(44, 26);
    } else if (preset === 'spiral_lab') {
      // Multi-turn spiral labyrinth into central core chamber
      this.fillRectGrid(this.trueWalls, 7, 7, 42, 7, 1);
      this.fillRectGrid(this.trueWalls, 42, 7, 42, 27, 1);
      this.fillRectGrid(this.trueWalls, 14, 27, 42, 27, 1);
      this.fillRectGrid(this.trueWalls, 14, 14, 14, 27, 1);
      this.fillRectGrid(this.trueWalls, 14, 14, 35, 14, 1);
      this.fillRectGrid(this.trueWalls, 35, 14, 35, 20, 1);
      // Keep-Out hazard inside central chamber (wide clearances around it)
      this.fillRectGrid(this.keepOutGrid, 20, 19, 22, 21, 1);
      const sp = gridToWorld(4, 4);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: Math.PI * 0.5 };
      this.dockPos = gridToWorld(4, 11);
      this.addFoodAtCell(45, 4);
      this.addFoodAtCell(45, 30);
      this.addFoodAtCell(10, 22);
      this.addFoodAtCell(28, 10);
      this.addFoodAtCell(28, 19);
    } else if (preset === 'apartment') {
      // 4-room apartment (Living, Kitchen, Bedroom, Study) + central hallway (r=15..20)
      this.fillRectGrid(this.trueWalls, 1, 14, 6, 14, 1);
      this.fillRectGrid(this.trueWalls, 14, 14, 30, 14, 1);
      this.fillRectGrid(this.trueWalls, 38, 14, 48, 14, 1);
      this.fillRectGrid(this.trueWalls, 24, 1, 24, 14, 1);

      this.fillRectGrid(this.trueWalls, 1, 21, 9, 21, 1);
      this.fillRectGrid(this.trueWalls, 17, 21, 33, 21, 1);
      this.fillRectGrid(this.trueWalls, 41, 21, 48, 21, 1);
      this.fillRectGrid(this.trueWalls, 25, 21, 25, 33, 1);

      // Furniture blocks inside rooms
      this.fillRectGrid(this.trueWalls, 14, 6, 17, 8, 1);
      this.fillRectGrid(this.trueWalls, 35, 6, 39, 8, 1);
      this.fillRectGrid(this.trueWalls, 4, 27, 7, 30, 1);

      // Keep-Out zones (wet kitchen floor + cable area)
      this.fillRectGrid(this.keepOutGrid, 43, 2, 46, 4, 1);
      this.fillRectGrid(this.keepOutGrid, 27, 29, 29, 31, 1);

      const sp = gridToWorld(9, 17);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: Math.PI * 0.5 };
      this.dockPos = gridToWorld(4, 18);
      this.addFoodAtCell(7, 5);
      this.addFoodAtCell(29, 5);
      this.addFoodAtCell(43, 10);
      this.addFoodAtCell(16, 29);
      this.addFoodAtCell(42, 29);
    } else {
      // Rich procedural maze with 3 staggered baffles + island + keep-out
      const b1Col = 12 + Math.floor(Math.random() * 4);
      const b1Len = 18 + Math.floor(Math.random() * 5);
      const b2Col = 24 + Math.floor(Math.random() * 4);
      const b2Start = 12 + Math.floor(Math.random() * 5);
      const b3Col = 36 + Math.floor(Math.random() * 3);
      const b3Len = 15 + Math.floor(Math.random() * 5);
      this.fillRectGrid(this.trueWalls, b1Col, 1, b1Col, b1Len, 1);
      this.fillRectGrid(this.trueWalls, b2Col, b2Start, b2Col, 33, 1);
      this.fillRectGrid(this.trueWalls, b3Col, 1, b3Col, b3Len, 1);
      if (Math.random() > 0.3) {
        const shelfLen = 4 + Math.floor(Math.random() * 4);
        this.fillRectGrid(this.trueWalls, b2Col - shelfLen, b2Start, b2Col, b2Start, 1);
      }
      const kc = 42 + Math.floor(Math.random() * 2);
      const kr = 27 + Math.floor(Math.random() * 3);
      this.fillRectGrid(this.keepOutGrid, kc, kr, kc + 2, kr + 2, 1);
      const sp = gridToWorld(6, 8);
      this.spawnPose = { x: sp.xMj, y: sp.yMj, yaw: 0 };
      this.dockPos = gridToWorld(5, 4);
      this.spawnRandomFoods(5, sp.xMj, sp.yMj);
    }

    this.wallsVersion++;
    this.keepOutVersion++;
    this.foodsVersion++;
    this.resetSlamMemory();
  }

  public setWallCell(col: number, row: number, isWall: boolean, brushRadius = 0): boolean {
    let anyChanged = false;
    const val = isWall ? 1 : 0;

    for (let dr = -brushRadius; dr <= brushRadius; dr++) {
      for (let dc = -brushRadius; dc <= brushRadius; dc++) {
        const c = col + dc;
        const r = row + dr;
        if (c <= 0 || c >= this.cols - 1 || r <= 0 || r >= this.rows - 1) continue;
        const idx = r * this.cols + c;
        if (this.trueWalls[idx] === val) continue;
        this.trueWalls[idx] = val;
        if (isWall && this.keepOutGrid[idx] === 1) {
          this.keepOutGrid[idx] = 0;
          this.keepOutVersion++;
        }
        anyChanged = true;

        for (let nr = -1; nr <= 1; nr++) {
          for (let nc = -1; nc <= 1; nc++) {
            const rr = r + nr;
            const cc = c + nc;
            if (rr >= 0 && rr < this.rows && cc >= 0 && cc < this.cols) {
              const i = rr * this.cols + cc;
              this.occLogOdds[i] = 0;
              this.slamGrid[i] = 0;
            }
          }
        }
      }
    }

    if (!anyChanged) return false;
    this.wallsVersion++;

    if (isWall) {
      const beforeLen = this.foods.length;
      this.foods = this.foods.filter((f) => {
        if (f.eaten) return true;
        const g = worldToGrid(f.xMj, f.yMj);
        return this.trueWalls[g.row * this.cols + g.col] === 0;
      });
      if (this.foods.length !== beforeLen) {
        this.foodsVersion++;
      }
    }
    return true;
  }

  public setKeepOutCell(col: number, row: number, active: boolean, brushRadius = 0): boolean {
    let anyChanged = false;
    const val = active ? 1 : 0;

    for (let dr = -brushRadius; dr <= brushRadius; dr++) {
      for (let dc = -brushRadius; dc <= brushRadius; dc++) {
        const c = col + dc;
        const r = row + dr;
        if (c <= 0 || c >= this.cols - 1 || r <= 0 || r >= this.rows - 1) continue;
        const idx = r * this.cols + c;
        if (active && this.trueWalls[idx] === 1) continue;
        if (this.keepOutGrid[idx] === val) continue;
        this.keepOutGrid[idx] = val;
        anyChanged = true;
      }
    }
    if (anyChanged) this.keepOutVersion++;
    return anyChanged;
  }

  public isCellClearForFood(col: number, row: number): boolean {
    const pad = Math.ceil(SLAM_HARD_RADIUS);
    if (col <= pad || col >= this.cols - 1 - pad || row <= pad || row >= this.rows - 1 - pad) {
      return false;
    }
    for (let dr = -pad; dr <= pad; dr++) {
      for (let dc = -pad; dc <= pad; dc++) {
        const idx = (row + dr) * this.cols + (col + dc);
        if (this.trueWalls[idx] === 1 || this.keepOutGrid[idx] === 1) {
          return false;
        }
      }
    }
    return true;
  }

  public addFoodAtCell(col: number, row: number, kind?: SlamFoodKind): SlamFoodItem | null {
    const cc = clampInt(col, 2, this.cols - 3);
    const rr = clampInt(row, 2, this.rows - 3);
    const idx = rr * this.cols + cc;
    if (this.trueWalls[idx] === 1 || this.keepOutGrid[idx] === 1) {
      return null;
    }
    const w = gridToWorld(cc, rr);
    return this.addFoodAt(w.xMj, w.yMj, kind);
  }

  public addFoodAt(xMj: number, yMj: number, kind?: SlamFoodKind): SlamFoodItem | null {
    const cx = clampFloat(xMj, -SLAM_HALF_X + SLAM_RES * 2, SLAM_HALF_X - SLAM_RES * 2);
    const cy = clampFloat(yMj, -SLAM_HALF_Y + SLAM_RES * 2, SLAM_HALF_Y - SLAM_RES * 2);
    const g = worldToGrid(cx, cy);
    const idx = g.row * this.cols + g.col;
    if (this.trueWalls[idx] === 1 || this.keepOutGrid[idx] === 1) {
      return null;
    }
    const chosenKind = kind ?? FOOD_KINDS[(this.nextFoodId - 1) % FOOD_KINDS.length];
    const item: SlamFoodItem = {
      id: this.nextFoodId++,
      xMj: cx,
      yMj: cy,
      kind: chosenKind,
      discovered: false,
      eaten: false,
    };
    this.foods.push(item);
    this.foodsVersion++;
    return item;
  }

  public spawnRandomFoods(count = 3, avoidX?: number, avoidY?: number): number {
    const candidates: Array<{ col: number; row: number }> = [];
    for (let r = 2; r < this.rows - 2; r++) {
      for (let c = 2; c < this.cols - 2; c++) {
        if (!this.isCellClearForFood(c, r)) continue;
        const w = gridToWorld(c, r);
        if (avoidX !== undefined && avoidY !== undefined) {
          if (Math.hypot(w.xMj - avoidX, w.yMj - avoidY) < 0.25) continue;
        }
        const tooClose = this.foods.some(
          (f) => !f.eaten && Math.hypot(f.xMj - w.xMj, f.yMj - w.yMj) < 0.22
        );
        if (!tooClose) candidates.push({ col: c, row: r });
      }
    }
    let added = 0;
    while (added < count && candidates.length > 0) {
      const pickIdx = Math.floor(Math.random() * candidates.length);
      const cell = candidates.splice(pickIdx, 1)[0];
      if (this.addFoodAtCell(cell.col, cell.row)) {
        added++;
      }
    }
    return added;
  }

  public markFoodEaten(foodId: number): boolean {
    const f = this.foods.find((it) => it.id === foodId);
    if (!f || f.eaten) return false;
    f.eaten = true;
    f.discovered = true;
    this.foodsVersion++;
    return true;
  }

  public findNearestClearWorldPos(xMj: number, yMj: number): SlamPoint2D | null {
    const start = worldToGrid(xMj, yMj);
    let best: SlamPoint2D | null = null;
    let bestD = Infinity;
    for (let r = 2; r < this.rows - 2; r++) {
      for (let c = 2; c < this.cols - 2; c++) {
        if (this.trueWalls[r * this.cols + c] === 1 || this.keepOutGrid[r * this.cols + c] === 1) {
          continue;
        }
        const d = Math.hypot(c - start.col, r - start.row);
        if (d < bestD) {
          bestD = d;
          best = gridToWorld(c, r);
        }
      }
    }
    return best;
  }

  /**
   * Simulates a 360-degree 2D LiDAR scan against `trueWalls` (with optional Sim-to-Real noise/dropout).
   */
  public scanLidar2d(rx: number, ry: number, ryaw: number, noisy = false): SlamLidarRay[] {
    const rays: SlamLidarRay[] = new Array(SLAM_NUM_RAYS);
    const stepSize = SLAM_RES * 0.45;
    const minD = 0.03;

    for (let i = 0; i < SLAM_NUM_RAYS; i++) {
      const ang = ryaw + (i * Math.PI * 2) / SLAM_NUM_RAYS;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let hit = false;
      let hitDist = SLAM_MAX_RANGE;

      for (let d = minD; d <= SLAM_MAX_RANGE; d += stepSize) {
        const px = rx + dx * d;
        const py = ry + dy * d;
        const col = Math.floor((py + SLAM_HALF_Y) / SLAM_RES);
        const row = Math.floor((px + SLAM_HALF_X) / SLAM_RES);
        if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
          hit = true;
          hitDist = d;
          break;
        }
        if (this.trueWalls[row * this.cols + col] === 1) {
          hit = true;
          hitDist = d;
          break;
        }
      }

      if (noisy && hit) {
        if (Math.random() < 0.03) {
          hit = false;
          hitDist = SLAM_MAX_RANGE;
        } else {
          hitDist = clampFloat(hitDist + randGauss(0.012), minD, SLAM_MAX_RANGE);
        }
      }

      rays[i] = {
        xEnd: rx + dx * hitDist,
        yEnd: ry + dy * hitDist,
        hit,
        dist: hitDist,
      };
    }

    return rays;
  }

  public extractLocalHitPoints(
    rx: number,
    ry: number,
    ryaw: number,
    rays: SlamLidarRay[]
  ): Array<[number, number]> {
    const c = Math.cos(ryaw);
    const s = Math.sin(ryaw);
    const out: Array<[number, number]> = [];
    for (let i = 0; i < rays.length; i++) {
      if (!rays[i].hit) continue;
      const dx = rays[i].xEnd - rx;
      const dy = rays[i].yEnd - ry;
      out.push([c * dx + s * dy, -s * dx + c * dy]);
    }
    return out;
  }

  public extractMapOccupiedPoints(maxPts = 280): Array<[number, number]> {
    const pts: Array<[number, number]> = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.slamGrid[r * this.cols + c] === 2) {
          const w = gridToWorld(c, r);
          pts.push([w.xMj, w.yMj]);
        }
      }
    }
    if (pts.length <= maxPts) return pts;
    const step = Math.ceil(pts.length / maxPts);
    const sub: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i += step) sub.push(pts[i]);
    return sub;
  }

  /**
   * Bresenham ray-casting Log-Odds update on `occLogOdds` and `slamGrid`.
   */
  public updateMapLogOdds(rx: number, ry: number, rays: SlamLidarRay[]): void {
    const start = worldToGrid(rx, ry);

    for (let i = 0; i < rays.length; i++) {
      const ray = rays[i];
      const end = worldToGrid(ray.xEnd, ray.yEnd);
      let c0 = start.col;
      let r0 = start.row;
      const c1 = end.col;
      const r1 = end.row;

      const dc = Math.abs(c1 - c0);
      const dr = Math.abs(r1 - r0);
      const sc = c0 < c1 ? 1 : -1;
      const sr = r0 < r1 ? 1 : -1;
      let err = dc - dr;

      while (true) {
        if (c0 === c1 && r0 === r1) {
          const idx = r0 * this.cols + c0;
          if (ray.hit) {
            const v = this.occLogOdds[idx] + 3.0;
            this.occLogOdds[idx] = v > 8.0 ? 8.0 : v;
          } else {
            const v = this.occLogOdds[idx] - 0.55;
            this.occLogOdds[idx] = v < -3.0 ? -3.0 : v;
          }
          break;
        }

        const idx = r0 * this.cols + c0;
        const v = this.occLogOdds[idx] - 0.55;
        this.occLogOdds[idx] = v < -3.0 ? -3.0 : v;

        const e2 = 2 * err;
        if (e2 > -dr) {
          err -= dr;
          c0 += sc;
        }
        if (e2 < dc) {
          err += dc;
          r0 += sr;
        }
      }
    }

    const selfIdx = start.row * this.cols + start.col;
    this.occLogOdds[selfIdx] = Math.min(this.occLogOdds[selfIdx], -1.2);

    for (let i = 0; i < this.occLogOdds.length; i++) {
      const l = this.occLogOdds[i];
      if (l < -0.2) this.slamGrid[i] = 1;
      else if (l > 1.2) this.slamGrid[i] = 2;
      else this.slamGrid[i] = 0;
    }
  }

  public hasLineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 1e-4) return true;
    const step = SLAM_RES * 0.45;
    const ux = (x1 - x0) / dist;
    const uy = (y1 - y0) / dist;
    for (let d = step; d < dist - step * 0.5; d += step) {
      const px = x0 + ux * d;
      const py = y0 + uy * d;
      const col = Math.floor((py + SLAM_HALF_Y) / SLAM_RES);
      const row = Math.floor((px + SLAM_HALF_X) / SLAM_RES);
      if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return false;
      if (this.trueWalls[row * this.cols + col] === 1) return false;
    }
    return true;
  }

  public detectFoodsInFov(rx: number, ry: number, ryaw: number): SlamFoodItem[] {
    const newlyFound: SlamFoodItem[] = [];
    const halfFov = SLAM_FOV_RAD * 0.5;

    for (const f of this.foods) {
      if (f.eaten || f.discovered) continue;
      const dx = f.xMj - rx;
      const dy = f.yMj - ry;
      const dist = Math.hypot(dx, dy);
      if (dist > SLAM_CAM_RANGE) continue;
      const relAng = Math.abs(wrapPi(Math.atan2(dy, dx) - ryaw));
      const inCam = relAng <= halfFov;
      const inScent = dist <= SLAM_SCENT_RANGE;
      if ((inCam || inScent) && this.hasLineOfSight(rx, ry, f.xMj, f.yMj)) {
        f.discovered = true;
        newlyFound.push(f);
      }
    }
    if (newlyFound.length > 0) {
      this.foodsVersion++;
    }
    return newlyFound;
  }

  /**
   * Builds inflated costmap (walls + keep-out zones as lethal obstacles).
   */
  public buildCostmap(startCol: number, startRow: number, goalCol?: number, goalRow?: number): void {
    const n = this.cols * this.rows;
    const lethal = this.lethalScratch;
    const wallSeal = this.wallSealScratch;

    for (let i = 0; i < n; i++) {
      lethal[i] = this.slamGrid[i] === 2 || this.keepOutGrid[i] === 1 ? 1 : 0;
    }

    wallSeal.fill(0);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (lethal[r * this.cols + c] === 0) continue;
        for (let dr = -1; dr <= 1; dr++) {
          const rr = r + dr;
          if (rr < 0 || rr >= this.rows) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const cc = c + dc;
            if (cc >= 0 && cc < this.cols) {
              wallSeal[rr * this.cols + cc] = 1;
            }
          }
        }
      }
    }

    computeEuclideanDistanceField(lethal, this.cols, this.rows, this.distField);

    for (let i = 0; i < n; i++) {
      const d = this.distField[i];
      if (d <= SLAM_HARD_RADIUS) {
        this.costmap[i] = 255.0;
      } else if (d <= SLAM_INFLATE_RADIUS) {
        this.costmap[i] = 1.0 + 40.0 * Math.exp(-0.55 * (d - SLAM_HARD_RADIUS));
      } else {
        this.costmap[i] = 1.0;
      }
      // Penalize unknown cells so A* routes around known walls instead of cutting blindly through unscanned walls
      if (this.slamGrid[i] === 0 && this.costmap[i] < 255.0) {
        this.costmap[i] += 6.0;
      }
    }

    for (let dr = -2; dr <= 2; dr++) {
      const rr = startRow + dr;
      if (rr < 0 || rr >= this.rows) continue;
      for (let dc = -2; dc <= 2; dc++) {
        const cc = startCol + dc;
        if (cc < 0 || cc >= this.cols) continue;
        const idx = rr * this.cols + cc;
        if (wallSeal[idx] === 0) {
          this.costmap[idx] = Math.min(this.costmap[idx], 120.0);
        }
      }
    }

    if (goalCol !== undefined && goalRow !== undefined) {
      const gi = clampInt(goalRow, 0, this.rows - 1) * this.cols + clampInt(goalCol, 0, this.cols - 1);
      if (wallSeal[gi] === 0) {
        this.costmap[gi] = 1.0;
      }
    }
  }

  public astarSoft(
    startCol: number,
    startRow: number,
    goalCol: number,
    goalRow: number
  ): Array<{ col: number; row: number }> {
    const startIdx = startRow * this.cols + startCol;
    const goalIdx = goalRow * this.cols + goalCol;
    if (startIdx === goalIdx) return [{ col: startCol, row: startRow }];

    const gScore = this.gScoreScratch;
    const cameFrom = this.cameFromScratch;
    gScore.fill(1e9);
    cameFrom.fill(-1);
    gScore[startIdx] = 0;

    const pq = new MinHeap();
    pq.push(Math.hypot(goalCol - startCol, goalRow - startRow), startIdx);

    const dirs: Array<[number, number, number]> = [
      [-1, 0, 1.0],
      [1, 0, 1.0],
      [0, -1, 1.0],
      [0, 1, 1.0],
      [-1, -1, 1.414],
      [1, -1, 1.414],
      [-1, 1, 1.414],
      [1, 1, 1.414],
    ];

    while (pq.size > 0) {
      const node = pq.pop()!;
      const curr = node.idx;
      if (curr === goalIdx) {
        const path: Array<{ col: number; row: number }> = [];
        let trace = curr;
        while (trace !== -1) {
          path.push({ col: trace % this.cols, row: Math.floor(trace / this.cols) });
          trace = cameFrom[trace];
        }
        path.reverse();
        return path;
      }

      const cx = curr % this.cols;
      const cy = Math.floor(curr / this.cols);
      const gCurr = gScore[curr];

      for (let k = 0; k < dirs.length; k++) {
        const [dc, dr, stepC] = dirs[k];
        const nx = cx + dc;
        const ny = cy + dr;
        if (nx < 0 || nx >= this.cols || ny < 0 || ny >= this.rows) continue;
        const nIdx = ny * this.cols + nx;
        const cc = this.costmap[nIdx];
        if (cc >= 255.0) continue;

        const ng = gCurr + stepC * cc;
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng;
          cameFrom[nIdx] = curr;
          pq.push(ng + Math.hypot(goalCol - nx, goalRow - ny), nIdx);
        }
      }
    }

    return [];
  }

  public smoothPathWorld(
    cells: Array<{ col: number; row: number }>,
    iterations = 2
  ): SlamPoint2D[] {
    if (cells.length === 0) return [];
    const worldPts = cells.map((c) => gridToWorld(c.col, c.row));
    if (worldPts.length < 3) return worldPts;

    let smoothed = worldPts;
    for (let it = 0; it < iterations; it++) {
      const nxt: SlamPoint2D[] = smoothed.map((p) => ({ xMj: p.xMj, yMj: p.yMj }));
      for (let i = 1; i < smoothed.length - 1; i++) {
        const cx = 0.25 * smoothed[i - 1].xMj + 0.5 * smoothed[i].xMj + 0.25 * smoothed[i + 1].xMj;
        const cy = 0.25 * smoothed[i - 1].yMj + 0.5 * smoothed[i].yMj + 0.25 * smoothed[i + 1].yMj;
        const cg = worldToGrid(cx, cy);
        if (this.costmap[cg.row * this.cols + cg.col] < 120.0) {
          nxt[i].xMj = cx;
          nxt[i].yMj = cy;
        }
      }
      smoothed = nxt;
    }
    return smoothed;
  }

  /**
   * Wavefront BFS Frontier Exploration: floods only through traversable known free cells
   * in the current costmap, picking the nearest geodesically-reachable frontier (never jumping across walls).
   */
  public findFrontierGoal(rx: number, ry: number): SlamPoint2D | null {
    const start = worldToGrid(rx, ry);
    const n = this.cols * this.rows;
    const dist = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;

    const startIdx = start.row * this.cols + start.col;
    dist[startIdx] = 0;
    queue[tail++] = startIdx;

    const dirs: Array<[number, number]> = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    let bestFar: SlamPoint2D | null = null;
    let bestNear: SlamPoint2D | null = null;

    while (head < tail) {
      const curr = queue[head++];
      const d = dist[curr];
      const cx = curr % this.cols;
      const cy = Math.floor(curr / this.cols);

      if (
        d >= 1 &&
        cx > 1 &&
        cx < this.cols - 2 &&
        cy > 1 &&
        cy < this.rows - 2 &&
        this.slamGrid[curr] === 1 &&
        this.costmap[curr] < 45.0
      ) {
        let unknownNeighbors = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (this.slamGrid[(cy + dr) * this.cols + (cx + dc)] === 0) {
              unknownNeighbors++;
            }
          }
        }
        if (unknownNeighbors > 0) {
          const w = gridToWorld(cx, cy);
          if (!bestNear) bestNear = w;
          if (d >= 4 && unknownNeighbors >= 2) {
            bestFar = w;
            break;
          }
          if (!bestFar && d >= 3) {
            bestFar = w;
          }
        }
      }

      for (let k = 0; k < 4; k++) {
        const nx = cx + dirs[k][0];
        const ny = cy + dirs[k][1];
        if (nx <= 0 || nx >= this.cols - 1 || ny <= 0 || ny >= this.rows - 1) continue;
        const nIdx = ny * this.cols + nx;
        if (dist[nIdx] !== -1) continue;
        if (this.costmap[nIdx] >= 255.0) continue;
        // Expand through known free space (or immediate neighborhood of start to escape walls)
        if (this.slamGrid[nIdx] !== 1 && d > 2) continue;
        dist[nIdx] = d + 1;
        queue[tail++] = nIdx;
      }
    }

    return bestFar || bestNear;
  }

  /**
   * Dynamic Window Approach (DWA) with dynamic obstacle velocity prediction & candidate fan export.
   */
  public planDwa(
    rx: number,
    ry: number,
    ryaw: number,
    smoothPath: SlamPoint2D[],
    maxVx = 0.24,
    maxWz = 1.05,
    dynObs?: SlamDynamicObstacle
  ): {
    vx: number;
    wz: number;
    lookahead: SlamPoint2D | null;
    traj: SlamPoint2D[];
    candidates: SlamPoint2D[][];
  } {
    if (smoothPath.length === 0) {
      return { vx: 0, wz: 0.55, lookahead: null, traj: [], candidates: [] };
    }

    let lookahead = smoothPath[smoothPath.length - 1];
    let accumArc = 0;
    for (let i = 1; i < smoothPath.length; i++) {
      accumArc += Math.hypot(
        smoothPath[i].xMj - smoothPath[i - 1].xMj,
        smoothPath[i].yMj - smoothPath[i - 1].yMj
      );
      if (accumArc >= 0.22) {
        lookahead = smoothPath[i];
        break;
      }
    }

    const desiredHeading = Math.atan2(lookahead.yMj - ry, lookahead.xMj - rx);
    const headingErrNow = wrapPi(desiredHeading - ryaw);

    if (Math.abs(headingErrNow) > 1.13) {
      const pivotTraj = [{ xMj: rx, yMj: ry }, lookahead];
      return {
        vx: 0.03,
        wz: clampFloat(headingErrNow * 1.1, -maxWz, maxWz),
        lookahead,
        traj: pivotTraj,
        candidates: [pivotTraj],
      };
    }

    const nSteps = 5;
    const dt = 0.18;
    const vSamples = [maxVx * 0.28, maxVx * 0.55, maxVx * 0.80, maxVx];
    const wSamples = [
      -maxWz,
      -maxWz * 0.66,
      -maxWz * 0.33,
      0.0,
      maxWz * 0.33,
      maxWz * 0.66,
      maxWz,
    ];

    let bestScore = -1e9;
    let bestVx = 0;
    let bestWz = clampFloat(headingErrNow * 1.1, -maxWz, maxWz);
    let bestTraj: SlamPoint2D[] = [];
    const candidates: SlamPoint2D[][] = [];
    const dynActive = Boolean(dynObs && dynObs.active);
    const dynSafeDist = dynObs ? dynObs.radius + 0.14 : 0.22;

    for (let vi = 0; vi < vSamples.length; vi++) {
      const v = vSamples[vi];
      for (let wi = 0; wi < wSamples.length; wi++) {
        const w = wSamples[wi];
        let tx = rx;
        let ty = ry;
        let tyaw = ryaw;
        let hitLethal = false;
        let maxObsCost = 0;
        let minDynDist = 9.9;
        const traj: SlamPoint2D[] = [{ xMj: tx, yMj: ty }];

        for (let k = 1; k <= nSteps; k++) {
          tyaw += w * dt;
          tx += v * Math.cos(tyaw) * dt;
          ty += v * Math.sin(tyaw) * dt;
          traj.push({ xMj: tx, yMj: ty });

          const col = Math.floor((ty + SLAM_HALF_Y) / SLAM_RES);
          const row = Math.floor((tx + SLAM_HALF_X) / SLAM_RES);
          if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
            hitLethal = true;
            break;
          }
          const cc = this.costmap[row * this.cols + col];
          if (cc >= 255.0) {
            hitLethal = true;
            break;
          }
          if (cc > maxObsCost) maxObsCost = cc;

          if (dynActive && dynObs) {
            const pxPred = dynObs.xMj + dynObs.vx * (k * dt);
            const pyPred = dynObs.yMj + dynObs.vy * (k * dt);
            const dDyn = Math.hypot(tx - pxPred, ty - pyPred);
            if (dDyn < minDynDist) minDynDist = dDyn;
          }
        }

        if (hitLethal || (dynActive && minDynDist < dynSafeDist)) {
          continue;
        }

        if (v > 0.01 && candidates.length < 15) {
          candidates.push(traj);
        }

        const distToTarget = Math.hypot(lookahead.xMj - tx, lookahead.yMj - ty);
        const endDesired = Math.atan2(lookahead.yMj - ty, lookahead.xMj - tx);
        const headErr = Math.abs(wrapPi(endDesired - tyaw));
        const dynBonus = dynActive ? Math.min(minDynDist, 0.7) * 1.6 : 0;
        const score =
          -3.2 * distToTarget - 0.9 * headErr - 0.008 * maxObsCost + 0.65 * v + dynBonus;

        if (score > bestScore) {
          bestScore = score;
          bestVx = v;
          bestWz = w;
          bestTraj = traj;
        }
      }
    }

    return { vx: bestVx, wz: bestWz, lookahead, traj: bestTraj, candidates };
  }

  public computeWallRepulsion(rx: number, ry: number, marginM = 0.20): { fx: number; fy: number } {
    const center = worldToGrid(rx, ry);
    let fx = 0;
    let fy = 0;
    for (let dr = -3; dr <= 3; dr++) {
      const rr = center.row + dr;
      if (rr < 0 || rr >= this.rows) continue;
      for (let dc = -3; dc <= 3; dc++) {
        const cc = center.col + dc;
        if (cc < 0 || cc >= this.cols) continue;
        const idx = rr * this.cols + cc;
        if (this.trueWalls[idx] !== 1 && this.keepOutGrid[idx] !== 1) continue;
        const w = gridToWorld(cc, rr);
        const dx = rx - w.xMj;
        const dy = ry - w.yMj;
        const dist = Math.hypot(dx, dy);
        if (dist > 1e-4 && dist < marginM) {
          const strength = (marginM - dist) / marginM;
          fx += (dx / dist) * strength;
          fy += (dy / dist) * strength;
        }
      }
    }
    return { fx, fy };
  }

  /**
   * Exact circle-vs-AABB wall collision detection against `trueWalls` cells.
   * Returns unit push-out normal `(nx, ny)` and penetration depth `pen` (meters).
   */
  public resolveWallCollision(
    rx: number,
    ry: number,
    radiusM = 0.075
  ): { hit: boolean; nx: number; ny: number; pen: number } {
    const center = worldToGrid(rx, ry);
    const halfCell = SLAM_RES * 0.5;
    let sumNx = 0;
    let sumNy = 0;
    let maxPen = 0;
    let hits = 0;

    for (let dr = -2; dr <= 2; dr++) {
      const rr = center.row + dr;
      if (rr < 0 || rr >= this.rows) continue;
      for (let dc = -2; dc <= 2; dc++) {
        const cc = center.col + dc;
        if (cc < 0 || cc >= this.cols) continue;
        if (this.trueWalls[rr * this.cols + cc] !== 1) continue;

        const w = gridToWorld(cc, rr);
        const cx = clampFloat(rx, w.xMj - halfCell, w.xMj + halfCell);
        const cy = clampFloat(ry, w.yMj - halfCell, w.yMj + halfCell);
        const dx = rx - cx;
        const dy = ry - cy;
        const dist = Math.hypot(dx, dy);

        if (dist < radiusM) {
          let nx = 0;
          let ny = 0;
          let pen = 0;
          if (dist > 1e-5) {
            nx = dx / dist;
            ny = dy / dist;
            pen = radiusM - dist;
          } else {
            // Center is inside the wall cell: push toward cell exterior
            const ox = rx - w.xMj;
            const oy = ry - w.yMj;
            const od = Math.hypot(ox, oy);
            if (od > 1e-5) {
              nx = ox / od;
              ny = oy / od;
            } else {
              nx = -Math.sign(rx) || 1;
              ny = 0;
            }
            pen = radiusM + halfCell * 0.5;
          }
          sumNx += nx * pen;
          sumNy += ny * pen;
          if (pen > maxPen) maxPen = pen;
          hits++;
        }
      }
    }

    if (hits === 0) {
      return { hit: false, nx: 0, ny: 0, pen: 0 };
    }
    const len = Math.hypot(sumNx, sumNy);
    if (len < 1e-6) {
      return { hit: true, nx: 1, ny: 0, pen: maxPen };
    }
    return {
      hit: true,
      nx: sumNx / len,
      ny: sumNy / len,
      pen: maxPen,
    };
  }

  public getClosestDiscoveredFood(rx: number, ry: number): SlamFoodItem | null {
    let best: SlamFoodItem | null = null;
    let bestD = Infinity;
    for (const f of this.foods) {
      if (f.eaten || !f.discovered) continue;
      const d = Math.hypot(f.xMj - rx, f.yMj - ry);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  public getDiscoveredPercent(): number {
    let walkable = 0;
    let known = 0;
    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        const idx = r * this.cols + c;
        if (this.trueWalls[idx] === 1) continue;
        walkable++;
        if (this.slamGrid[idx] !== 0) known++;
      }
    }
    if (walkable === 0) return 100;
    return Math.min(100, Math.round((known / walkable) * 100));
  }

  /**
   * Raycasts a 96-column 2.5D Duck-Eye RGB-D view & projects visible objects with occlusion checks.
   */
  public renderDuckEyeFrame(
    rx: number,
    ry: number,
    ryaw: number,
    headYawOffset = 0,
    dynObs?: SlamDynamicObstacle
  ): SlamCameraFrame {
    const cols = 96;
    const wallDists = new Float32Array(cols);
    const wallIsKeepOut = new Uint8Array(cols);
    const camYaw = wrapPi(ryaw + headYawOffset);
    const halfFov = SLAM_FOV_RAD * 0.5;
    const stepSize = SLAM_RES * 0.4;

    for (let i = 0; i < cols; i++) {
      const rel = halfFov - ((i + 0.5) / cols) * SLAM_FOV_RAD;
      const ang = camYaw + rel;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let dist = SLAM_MAX_RANGE;
      let isKo = 0;

      for (let d = 0.04; d <= SLAM_MAX_RANGE; d += stepSize) {
        const px = rx + dx * d;
        const py = ry + dy * d;
        const gc = Math.floor((py + SLAM_HALF_Y) / SLAM_RES);
        const gr = Math.floor((px + SLAM_HALF_X) / SLAM_RES);
        if (gc < 0 || gc >= this.cols || gr < 0 || gr >= this.rows) {
          dist = d;
          break;
        }
        const idx = gr * this.cols + gc;
        if (this.trueWalls[idx] === 1) {
          dist = d;
          break;
        }
        if (this.keepOutGrid[idx] === 1) {
          isKo = 1;
        }
      }
      wallDists[i] = dist * Math.cos(rel);
      wallIsKeepOut[i] = isKo;
    }

    const detections: SlamCameraDetection[] = [];
    const projectCandidate = (
      xMj: number,
      yMj: number,
      label: string,
      color: string,
      sizeScale = 1.0
    ) => {
      const dx = xMj - rx;
      const dy = yMj - ry;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.05 || dist > SLAM_CAM_RANGE + 0.35) return;
      const rel = wrapPi(Math.atan2(dy, dx) - camYaw);
      if (Math.abs(rel) > halfFov) return;
      const screenX = 0.5 - rel / SLAM_FOV_RAD;
      const colIdx = clampInt(Math.floor(screenX * cols), 0, cols - 1);
      if (dist * Math.cos(rel) > wallDists[colIdx] + 0.06) return;
      const boxH = clampFloat((0.28 * sizeScale) / Math.max(0.22, dist), 0.14, 0.72);
      const boxW = clampFloat(boxH * 0.45, 0.07, 0.36);
      detections.push({ label, color, distM: dist, screenX, boxW, boxH });
    };

    for (const f of this.foods) {
      if (f.eaten) continue;
      const color =
        f.kind === 'apple' ? '#f43f5e' : f.kind === 'corn' ? '#fbbf24' : '#a855f7';
      projectCandidate(f.xMj, f.yMj, f.kind, color, 0.9);
    }

    projectCandidate(this.dockPos.xMj, this.dockPos.yMj, 'dock', '#10b981', 1.15);

    if (dynObs && dynObs.active) {
      projectCandidate(dynObs.xMj, dynObs.yMj, 'person', '#f97316', 1.45);
    }

    detections.sort((a, b) => b.distM - a.distM);
    return { cols, wallDists, wallIsKeepOut, detections };
  }

  public exportMapJson(): string {
    return JSON.stringify({
      version: 2,
      preset: this.preset,
      cols: this.cols,
      rows: this.rows,
      trueWalls: Array.from(this.trueWalls),
      keepOutGrid: Array.from(this.keepOutGrid),
      dockPos: this.dockPos,
      spawnPose: this.spawnPose,
      foods: this.foods.filter((f) => !f.eaten).map((f) => ({
        xMj: f.xMj,
        yMj: f.yMj,
        kind: f.kind,
      })),
    });
  }

  public importMapJson(raw: string): boolean {
    try {
      const data = JSON.parse(raw) as {
        cols?: number;
        rows?: number;
        trueWalls?: number[];
        keepOutGrid?: number[];
        dockPos?: SlamPoint2D;
        spawnPose?: SlamPose2D;
        foods?: Array<{ xMj: number; yMj: number; kind?: SlamFoodKind }>;
      };
      if (
        !data ||
        data.cols !== this.cols ||
        data.rows !== this.rows ||
        !Array.isArray(data.trueWalls) ||
        data.trueWalls.length !== this.cols * this.rows
      ) {
        return false;
      }
      for (let i = 0; i < this.trueWalls.length; i++) {
        this.trueWalls[i] = data.trueWalls[i] ? 1 : 0;
        this.keepOutGrid[i] =
          Array.isArray(data.keepOutGrid) && data.keepOutGrid[i] ? 1 : 0;
      }
      this.addBorderWalls();
      if (data.dockPos && Number.isFinite(data.dockPos.xMj) && Number.isFinite(data.dockPos.yMj)) {
        this.dockPos = { xMj: data.dockPos.xMj, yMj: data.dockPos.yMj };
      }
      if (data.spawnPose && Number.isFinite(data.spawnPose.x) && Number.isFinite(data.spawnPose.y)) {
        this.spawnPose = {
          x: data.spawnPose.x,
          y: data.spawnPose.y,
          yaw: Number.isFinite(data.spawnPose.yaw) ? data.spawnPose.yaw : 0,
        };
      }
      this.foods = [];
      this.nextFoodId = 1;
      if (Array.isArray(data.foods)) {
        for (const f of data.foods) {
          this.addFoodAt(f.xMj, f.yMj, f.kind);
        }
      }
      this.wallsVersion++;
      this.keepOutVersion++;
      this.foodsVersion++;
      this.resetSlamMemory();
      return true;
    } catch {
      return false;
    }
  }
}

function stripVietnameseAccents(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/**
 * Parses Vietnamese natural-language SLAM instructions into ordered mission steps.
 */
export function parseSlamMissionCommand(
  text: string,
  nav: MicroDuckSlamNav
): {
  steps: SlamMissionStep[];
  immediateAction?:
    | 'push'
    | 'amcl'
    | 'add_food'
    | 'preset_empty'
    | 'preset_u_maze'
    | 'preset_mini_office'
    | 'preset_warehouse'
    | 'preset_spiral_lab'
    | 'preset_apartment'
    | 'preset_random_maze';
  summary: string;
} {
  const norm = stripVietnameseAccents(text.trim());
  if (!norm) {
    return { steps: [], summary: 'Nhập lệnh nhiệm vụ trước.' };
  }

  if (/day thu|push|xo day|va cham/.test(norm)) {
    return { steps: [], immediateAction: 'push', summary: 'Kích hoạt đẩy thử + phản xạ IMU.' };
  }
  if (/amcl|dinh vi lai|lac duong|nhac vit/.test(norm)) {
    return { steps: [], immediateAction: 'amcl', summary: 'Chạy AMCL Particle Filter định vị lại.' };
  }
  if (/(them|tha|sinh).*?(do an|thuc an)/.test(norm)) {
    return { steps: [], immediateAction: 'add_food', summary: 'Da tha them do an len ban do.' };
  }
  if (/phong trong/.test(norm)) {
    return { steps: [], immediateAction: 'preset_empty', summary: 'Chuyển sang bản đồ Phòng Trống.' };
  }
  if (/chu u|u maze/.test(norm)) {
    return { steps: [], immediateAction: 'preset_u_maze', summary: 'Chuyển sang bản đồ Mê Cung Chữ U.' };
  }
  if (/van phong|office/.test(norm)) {
    return { steps: [], immediateAction: 'preset_mini_office', summary: 'Chuyen sang ban do Mini Van Phong.' };
  }
  if (/kho hang|warehouse|nha kho/.test(norm)) {
    return { steps: [], immediateAction: 'preset_warehouse', summary: 'Chuyen sang ban do Kho Hang.' };
  }
  if (/xoan oc|spiral|me cung xoan/.test(norm)) {
    return { steps: [], immediateAction: 'preset_spiral_lab', summary: 'Chuyen sang ban do Me Cung Xoan Oc.' };
  }
  if (/can ho|apartment|nha o|4 phong/.test(norm)) {
    return { steps: [], immediateAction: 'preset_apartment', summary: 'Chuyen sang ban do Can Ho 4 Phong.' };
  }
  if (/random|ngau nhien/.test(norm)) {
    return { steps: [], immediateAction: 'preset_random_maze', summary: 'Tạo mê cung ngẫu nhiên mới.' };
  }

  const hits: Array<{ idx: number; step: SlamMissionStep }> = [];

  const exploreIdx = norm.search(/kham pha|quet ban do|quet map|explore/);
  if (exploreIdx !== -1) {
    hits.push({ idx: exploreIdx, step: { type: 'EXPLORE_ALL', label: 'Khám phá bản đồ' } });
  }

  const forageIdx = norm.search(/tim do an|an het|tim het|nhat do|forage|thuc an/);
  if (forageIdx !== -1) {
    hits.push({ idx: forageIdx, step: { type: 'FORAGE_ALL', label: 'Tìm & ăn hết đồ ăn' } });
  }

  const dockIdx = norm.search(/tram sac|ve sac|sac pin|dock|nghi ngoi/);
  if (dockIdx !== -1) {
    hits.push({
      idx: dockIdx,
      step: { type: 'GO_DOCK', label: 'Về trạm sạc', target: { ...nav.dockPos } },
    });
  }

  const centerIdx = norm.search(/giua phong|trung tam|center/);
  if (centerIdx !== -1) {
    const cPos = nav.findNearestClearWorldPos(0, 0) ?? { xMj: 0, yMj: 0 };
    hits.push({
      idx: centerIdx,
      step: { type: 'GOTO', label: 'Đi ra giữa phòng', target: cPos },
    });
  }

  hits.sort((a, b) => a.idx - b.idx);
  const steps = hits.map((h) => h.step);

  if (steps.length === 0) {
    steps.push({ type: 'FORAGE_ALL', label: 'Tìm & ăn hết đồ ăn' });
  }

  return {
    steps,
    summary: `Chuỗi nhiệm vụ (${steps.length}): ${steps.map((s) => s.label).join(' -> ')}`,
  };
}
