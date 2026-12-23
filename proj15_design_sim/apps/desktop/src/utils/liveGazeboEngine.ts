/**
 * Real-Time Client Gazebo Harmonic + RViz2 + Nav2 Simulation Engine.
 * Runs smoothly in real time with zero server round-trip lag:
 *   - 180-beam LiDAR 2D raycasting (walls, racks, crates, dynamic actors)
 *   - Log-Odds Occupancy Grid + Inflated Costmap2D (RGBA texture ready for WebGL)
 *   - Real A* Global Path Planner with line-of-sight smoothing
 *   - Real Dynamic Window Approach (DWA) Local Planner emitting candidate rollouts
 *   - RealSense D435i 3D Depth Raycaster (heatmap + 3D world XYZ PointCloud2)
 *   - Differential-drive kinematics with noisy odometry & SLAM drift correction
 */

export type ObstacleKind = "rack" | "crate" | "wall" | "pillar" | "dock";

export interface WorldObstacle {
  id: string;
  label: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  heightM: number;
}

export interface DynamicActor {
  id: string;
  label: string;
  kind: "person" | "agv";
  x0: number;
  y0: number;
  x: number;
  y: number;
  yaw: number;
  radiusM: number;
  speedMps: number;
  axis: "x" | "y";
  spanM: number;
  phase: number;
}

export interface DwaRollout {
  v: number;
  w: number;
  pts: [number, number][];
  score: number;
  collides: boolean;
  best: boolean;
}

export interface GazeboWorldPreset {
  id: string;
  name: string;
  widthM: number;
  heightM: number;
  startPose: [number, number, number];
  defaultGoal: [number, number];
  obstacles: WorldObstacle[];
  actors: Omit<DynamicActor, "x" | "y" | "yaw">[];
}

export const GAZEBO_WORLDS: GazeboWorldPreset[] = [
  {
    id: "warehouse_logistics",
    name: "Kho hàng Logistics (12m x 10m)",
    widthM: 12,
    heightM: 10,
    startPose: [1.4, 1.5, 0.0],
    defaultGoal: [10.2, 8.2],
    obstacles: [
      { id: "rack_a", label: "Kệ Pallet A", kind: "rack", x: 2.8, y: 1.8, w: 1.1, h: 3.6, heightM: 2.4 },
      { id: "rack_b", label: "Kệ Pallet B", kind: "rack", x: 5.8, y: 4.5, w: 1.1, h: 3.6, heightM: 2.4 },
      { id: "rack_c", label: "Kệ Pallet C", kind: "rack", x: 8.6, y: 1.6, w: 1.1, h: 3.2, heightM: 2.4 },
      { id: "crate_1", label: "Kiện hàng 1", kind: "crate", x: 4.4, y: 7.4, w: 0.9, h: 0.9, heightM: 0.95 },
      { id: "crate_2", label: "Kiện hàng 2", kind: "crate", x: 1.8, y: 6.2, w: 0.85, h: 0.85, heightM: 0.85 },
      { id: "crate_3", label: "Kiện hàng 3", kind: "crate", x: 8.5, y: 6.6, w: 0.95, h: 0.95, heightM: 1.0 },
      { id: "pillar_1", label: "Cột thép 1", kind: "pillar", x: 5.9, y: 1.5, w: 0.5, h: 0.5, heightM: 3.0 },
      { id: "dock_1", label: "Trạm sạc AMR", kind: "dock", x: 0.35, y: 0.8, w: 0.65, h: 1.4, heightM: 0.6 },
    ],
    actors: [
      { id: "act_person_1", label: "Công nhân kho", kind: "person", x0: 5.0, y0: 3.4, radiusM: 0.28, speedMps: 0.75, axis: "x", spanM: 2.1, phase: 0.0 },
      { id: "act_agv_1", label: "Xe nâng AGV", kind: "agv", x0: 7.6, y0: 6.0, radiusM: 0.38, speedMps: 0.55, axis: "y", spanM: 2.4, phase: 1.4 },
    ],
  },
  {
    id: "office_corridor",
    name: "Hành lang Văn phòng (10m x 7m)",
    widthM: 10,
    heightM: 7,
    startPose: [1.1, 1.2, 0.0],
    defaultGoal: [8.6, 5.4],
    obstacles: [
      { id: "wall_1", label: "Vách phòng 1", kind: "wall", x: 3.2, y: 0.0, w: 0.2, h: 2.6, heightM: 2.0 },
      { id: "wall_2", label: "Vách phòng 2", kind: "wall", x: 3.2, y: 4.1, w: 0.2, h: 2.9, heightM: 2.0 },
      { id: "wall_3", label: "Vách ngang", kind: "wall", x: 6.0, y: 2.9, w: 4.0, h: 0.2, heightM: 2.0 },
      { id: "crate_1", label: "Bàn làm việc A", kind: "crate", x: 1.2, y: 4.8, w: 1.2, h: 0.75, heightM: 0.8 },
      { id: "crate_2", label: "Bàn làm việc B", kind: "crate", x: 7.0, y: 0.9, w: 1.4, h: 0.8, heightM: 0.8 },
      { id: "pillar_1", label: "Cột bê tông", kind: "pillar", x: 4.8, y: 1.7, w: 0.48, h: 0.48, heightM: 2.6 },
      { id: "dock_1", label: "Trạm sạc", kind: "dock", x: 0.3, y: 0.6, w: 0.6, h: 1.1, heightM: 0.55 },
    ],
    actors: [
      { id: "act_person_1", label: "Nhân viên đi qua", kind: "person", x0: 4.8, y0: 4.6, radiusM: 0.27, speedMps: 0.68, axis: "y", spanM: 1.6, phase: 0.2 },
    ],
  },
  {
    id: "obstacle_proving_ground",
    name: "Bãi thử nghiệm Vật cản (8m x 8m)",
    widthM: 8,
    heightM: 8,
    startPose: [1.0, 1.0, 0.4],
    defaultGoal: [6.8, 6.8],
    obstacles: [
      { id: "p1", label: "Trụ A", kind: "pillar", x: 2.2, y: 2.2, w: 0.55, h: 0.55, heightM: 1.8 },
      { id: "p2", label: "Trụ B", kind: "pillar", x: 5.0, y: 2.0, w: 0.55, h: 0.55, heightM: 1.8 },
      { id: "p3", label: "Trụ C", kind: "pillar", x: 3.6, y: 3.8, w: 0.65, h: 0.65, heightM: 1.8 },
      { id: "p4", label: "Trụ D", kind: "pillar", x: 2.0, y: 5.4, w: 0.6, h: 0.6, heightM: 1.8 },
      { id: "p5", label: "Trụ E", kind: "pillar", x: 5.3, y: 5.2, w: 0.6, h: 0.6, heightM: 1.8 },
      { id: "dock_1", label: "Dock", kind: "dock", x: 0.3, y: 0.5, w: 0.55, h: 1.0, heightM: 0.55 },
    ],
    actors: [
      { id: "act_p1", label: "Người cắt ngang 1", kind: "person", x0: 4.0, y0: 2.7, radiusM: 0.26, speedMps: 0.8, axis: "x", spanM: 2.0, phase: 0.0 },
      { id: "act_p2", label: "AGV tuần tra", kind: "agv", x0: 5.8, y0: 4.2, radiusM: 0.34, speedMps: 0.6, axis: "y", spanM: 2.2, phase: 1.9 },
    ],
  },
];

export interface LiveSimConfig {
  maxSpeedMps: number;
  maxRangeM: number;
  lidarNoiseStd: number;
  odomSlip: number;
  enableDwa: boolean;
  showCostmapInTexture: boolean;
}

export type Nav2BtState =
  | "IDLE"
  | "PLANNING"
  | "FOLLOWING"
  | "AVOIDING"
  | "RECOVERY_BACKUP"
  | "RECOVERY_SPIN"
  | "GOAL_REACHED";

export interface FleetRobot {
  id: string;
  label: string;
  color: string;
  pose: [number, number, number];
  vel: [number, number];
  goal: [number, number];
  trail: [number, number][];
}

export interface WorldSnapshot {
  presetId: string;
  obstacles: unknown[];
  actors: unknown[];
  goal: [number, number] | null;
  waypoints?: [number, number][];
  loopPatrol?: boolean;
  fleetCount?: number;
}

export interface LiveSimState {
  presetId: string;
  widthM: number;
  heightM: number;
  resM: number;
  gridW: number;
  gridH: number;
  obstacles: WorldObstacle[];
  actors: DynamicActor[];
  truePose: [number, number, number];
  odomPose: [number, number, number];
  slamPose: [number, number, number];
  vel: [number, number]; // [v, w]
  goal: [number, number] | null;
  waypoints: [number, number][];
  activeWaypointIdx: number;
  loopPatrol: boolean;
  btState: Nav2BtState;
  stuckTimerS: number;
  recoveryTimerS: number;
  lastProgressPose: [number, number];
  fleetCount: number;
  fleet: FleetRobot[];
  globalPath: [number, number][];
  dwaRollouts: DwaRollout[];
  numRays: number;
  scanAngles: Float32Array;
  scanRanges: Float32Array;
  scanPoints3D: Float32Array; // numRays * 3 world XYZ
  depthCols: number;
  depthRows: number;
  depthMatrix: Float32Array;
  depthPoints3D: Float32Array; // cols*rows*3 world XYZ
  depthColors3D: Float32Array; // cols*rows*3 RGB
  minDepthM: number;
  logOdds: Float32Array;
  costmap: Uint8Array; // 0..254
  mapRgba: Uint8Array; // gridW*gridH*4 for THREE.DataTexture
  mapTextureVersion: number;
  trueTrail: [number, number][];
  odomTrail: [number, number][];
  slamTrail: [number, number][];
  simTimeS: number;
  goalReached: boolean;
  dwaEvasions: number;
  minClearanceM: number;
  coveragePct: number;
  ateOdomM: number;
  ateSlamM: number;
}

function wrapAngle(a: number): number {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function buildStaticCostmap(
  widthM: number,
  heightM: number,
  resM: number,
  gridW: number,
  gridH: number,
  obstacles: WorldObstacle[]
): Uint8Array {
  const cm = new Uint8Array(gridW * gridH);
  const inscribedR = 0.28;
  const inflationR = 0.65;
  for (let r = 0; r < gridH; r++) {
    const wy = (r + 0.5) * resM;
    for (let c = 0; c < gridW; c++) {
      const wx = (c + 0.5) * resM;
      let minDist = Math.min(wx, widthM - wx, wy, heightM - wy);
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        const dx = Math.max(o.x - wx, 0, wx - (o.x + o.w));
        const dy = Math.max(o.y - wy, 0, wy - (o.y + o.h));
        const d = Math.hypot(dx, dy);
        if (d < minDist) minDist = d;
      }
      const idx = r * gridW + c;
      if (minDist <= 0.02) cm[idx] = 254;
      else if (minDist <= inscribedR) cm[idx] = 253;
      else if (minDist <= inflationR) {
        const t = 1 - (minDist - inscribedR) / (inflationR - inscribedR);
        cm[idx] = Math.min(252, Math.max(1, Math.round(t * t * 220)));
      }
    }
  }
  return cm;
}

export function createLiveGazeboState(presetId: string): LiveSimState {
  const preset = GAZEBO_WORLDS.find((p) => p.id === presetId) ?? GAZEBO_WORLDS[0];
  const resM = 0.1;
  const gridW = Math.round(preset.widthM / resM);
  const gridH = Math.round(preset.heightM / resM);
  const numRays = 180;
  const scanAngles = new Float32Array(numRays);
  for (let i = 0; i < numRays; i++) {
    scanAngles[i] = (i / numRays) * Math.PI * 2;
  }
  const depthCols = 32;
  const depthRows = 12;

  const actors: DynamicActor[] = preset.actors.map((a) => ({
    ...a,
    x: a.x0,
    y: a.y0,
    yaw: a.axis === "x" ? 0 : Math.PI / 2,
  }));

  const obstacles = preset.obstacles.map((o) => ({ ...o }));
  const costmap = buildStaticCostmap(preset.widthM, preset.heightM, resM, gridW, gridH, obstacles);
  const state: LiveSimState = {
    presetId: preset.id,
    widthM: preset.widthM,
    heightM: preset.heightM,
    resM,
    gridW,
    gridH,
    obstacles,
    actors,
    truePose: [...preset.startPose],
    odomPose: [...preset.startPose],
    slamPose: [...preset.startPose],
    vel: [0, 0],
    goal: [...preset.defaultGoal],
    waypoints: [],
    activeWaypointIdx: 0,
    loopPatrol: true,
    btState: "FOLLOWING",
    stuckTimerS: 0,
    recoveryTimerS: 0,
    lastProgressPose: [preset.startPose[0], preset.startPose[1]],
    fleetCount: 1,
    fleet: [],
    globalPath: [],
    dwaRollouts: [],
    numRays,
    scanAngles,
    scanRanges: new Float32Array(numRays).fill(6.0),
    scanPoints3D: new Float32Array(numRays * 3),
    depthCols,
    depthRows,
    depthMatrix: new Float32Array(depthCols * depthRows),
    depthPoints3D: new Float32Array(depthCols * depthRows * 3),
    depthColors3D: new Float32Array(depthCols * depthRows * 3),
    minDepthM: 6.0,
    logOdds: new Float32Array(gridW * gridH),
    costmap,
    mapRgba: new Uint8Array(gridW * gridH * 4),
    mapTextureVersion: 0,
    trueTrail: [[preset.startPose[0], preset.startPose[1]]],
    odomTrail: [[preset.startPose[0], preset.startPose[1]]],
    slamTrail: [[preset.startPose[0], preset.startPose[1]]],
    simTimeS: 0,
    goalReached: false,
    dwaEvasions: 0,
    minClearanceM: 9.9,
    coveragePct: 0,
    ateOdomM: 0,
    ateSlamM: 0,
  };

  state.globalPath = computeAStarPath(state, [state.truePose[0], state.truePose[1]], preset.defaultGoal);
  castLidar2D(state, 6.0, 0.01);
  updateOccupancyGrid(state, true);
  castDepthCamera3D(state, 6.0);
  return state;
}

export function setFleetCount(state: LiveSimState, count: number): void {
  const n = Math.max(1, Math.min(3, Math.round(count)));
  state.fleetCount = n;
  const extras = n - 1;
  const specs = [
    { id: "amr_2", label: "AMR-2", color: "#f59e0b", pose: [1.2, state.heightM - 1.4, -0.5] as [number, number, number], goal: [state.widthM - 1.4, 1.4] as [number, number] },
    { id: "amr_3", label: "AMR-3", color: "#a855f7", pose: [state.widthM - 1.4, state.heightM - 1.5, Math.PI] as [number, number, number], goal: [1.4, 1.4] as [number, number] },
  ];
  state.fleet = specs.slice(0, extras).map((sp) => ({
    ...sp,
    vel: [0, 0],
    trail: [[sp.pose[0], sp.pose[1]]],
  }));
}

export function exportWorldSnapshot(state: LiveSimState): WorldSnapshot {
  return {
    presetId: state.presetId,
    obstacles: state.obstacles.map((o) => ({ ...o })),
    actors: state.actors.map((a) => ({ ...a })),
    goal: state.goal ? [...state.goal] : null,
    waypoints: state.waypoints.map((w) => [...w] as [number, number]),
    loopPatrol: state.loopPatrol,
    fleetCount: state.fleetCount,
  };
}

export function applyWorldSnapshot(state: LiveSimState, snap: WorldSnapshot): void {
  if (Array.isArray(snap.obstacles)) {
    state.obstacles = (snap.obstacles as WorldObstacle[]).map((o) => ({ ...o }));
  }
  if (Array.isArray(snap.actors)) {
    state.actors = (snap.actors as DynamicActor[]).map((a) => ({ ...a }));
  }
  if (snap.goal) state.goal = [Number(snap.goal[0]), Number(snap.goal[1])];
  if (Array.isArray(snap.waypoints)) {
    state.waypoints = snap.waypoints.map((w) => [Number(w[0]), Number(w[1])] as [number, number]);
  }
  if (typeof snap.loopPatrol === "boolean") state.loopPatrol = snap.loopPatrol;
  if (typeof snap.fleetCount === "number") setFleetCount(state, snap.fleetCount);
  rebuildWorldCostmap(state);
}

export function rebuildWorldCostmap(state: LiveSimState): void {
  state.costmap = buildStaticCostmap(state.widthM, state.heightM, state.resM, state.gridW, state.gridH, state.obstacles);
  if (state.goal) {
    state.globalPath = computeAStarPath(state, [state.truePose[0], state.truePose[1]], state.goal);
  }
}

export function computeAStarPath(
  state: LiveSimState,
  startXY: [number, number],
  goalXY: [number, number]
): [number, number][] {
  const { gridW, gridH, resM, costmap } = state;
  const toCell = (p: [number, number]): [number, number] => [
    Math.max(1, Math.min(gridH - 2, Math.floor(p[1] / resM))),
    Math.max(1, Math.min(gridW - 2, Math.floor(p[0] / resM))),
  ];
  const [sr, sc] = toCell(startXY);
  const [gr, gc] = toCell(goalXY);
  const total = gridW * gridH;
  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open: number[] = [];

  const sIdx = sr * gridW + sc;
  const gIdx = gr * gridW + gc;
  gScore[sIdx] = 0;
  fScore[sIdx] = Math.hypot(gr - sr, gc - sc);
  open.push(sIdx);

  const dirs = [
    [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [1, 1, 1.414],
  ];

  let found = false;
  let iters = 0;
  while (open.length > 0 && iters++ < 18000) {
    let bestPos = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < bestF) {
        bestF = fScore[open[i]];
        bestPos = i;
      }
    }
    const cur = open[bestPos];
    open.splice(bestPos, 1);
    if (cur === gIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cr = Math.floor(cur / gridW);
    const cc = cur % gridW;

    for (const [dr, dc, stepC] of dirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 1 || nr >= gridH - 1 || nc < 1 || nc >= gridW - 1) continue;
      const nIdx = nr * gridW + nc;
      if (closed[nIdx]) continue;
      const cVal = costmap[nIdx];
      if (cVal >= 253 && nIdx !== gIdx) continue;
      const penalty = cVal * 0.035;
      const tentative = gScore[cur] + stepC + penalty;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(gr - nr, gc - nc);
        open.push(nIdx);
      }
    }
  }

  if (!found) return [startXY, goalXY];
  const raw: [number, number][] = [];
  let cur = gIdx;
  while (cur !== -1 && raw.length < 1000) {
    const r = Math.floor(cur / gridW);
    const c = cur % gridW;
    raw.push([(c + 0.5) * resM, (r + 0.5) * resM]);
    if (cur === sIdx) break;
    cur = cameFrom[cur];
  }
  raw.reverse();
  // Decimate smoothly for clean ribbon display
  const out: [number, number][] = [startXY];
  for (let i = 2; i < raw.length - 1; i += 3) out.push(raw[i]);
  out.push(goalXY);
  return out;
}

function raycastSingle(
  rx: number,
  ry: number,
  ang: number,
  widthM: number,
  heightM: number,
  maxRangeM: number,
  obstacles: WorldObstacle[],
  actors: DynamicActor[]
): number {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let best = maxRangeM;

  // Perimeter walls
  if (dx > 1e-6) best = Math.min(best, (widthM - rx) / dx);
  else if (dx < -1e-6) best = Math.min(best, -rx / dx);
  if (dy > 1e-6) best = Math.min(best, (heightM - ry) / dy);
  else if (dy < -1e-6) best = Math.min(best, -ry / dy);

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const tx1 = Math.abs(dx) > 1e-7 ? (o.x - rx) / dx : -1e9;
    const tx2 = Math.abs(dx) > 1e-7 ? (o.x + o.w - rx) / dx : 1e9;
    const tminX = Math.min(tx1, tx2);
    const tmaxX = Math.max(tx1, tx2);
    const ty1 = Math.abs(dy) > 1e-7 ? (o.y - ry) / dy : -1e9;
    const ty2 = Math.abs(dy) > 1e-7 ? (o.y + o.h - ry) / dy : 1e9;
    const tminY = Math.min(ty1, ty2);
    const tmaxY = Math.max(ty1, ty2);
    const tEnter = Math.max(tminX, tminY);
    const tExit = Math.min(tmaxX, tmaxY);
    if (tExit >= Math.max(0.05, tEnter) && tEnter >= 0.05 && tEnter < best) {
      best = tEnter;
    }
  }

  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    const fx = rx - a.x;
    const fy = ry - a.y;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - a.radiusM * a.radiusM;
    const disc = b * b - 4 * c;
    if (disc >= 0) {
      const tHit = (-b - Math.sqrt(disc)) * 0.5;
      if (tHit >= 0.08 && tHit < best) best = tHit;
    }
  }

  return Math.max(0.12, Math.min(maxRangeM, best));
}

export function castLidar2D(state: LiveSimState, maxRangeM: number, noiseStd: number): void {
  const [rx, ry, rth] = state.truePose;
  const lidarZ = 0.28;
  for (let i = 0; i < state.numRays; i++) {
    const ang = rth + state.scanAngles[i];
    let r = raycastSingle(rx, ry, ang, state.widthM, state.heightM, maxRangeM, state.obstacles, state.actors);
    if (noiseStd > 0 && r < maxRangeM - 0.05) {
      r = Math.max(0.12, r + (Math.random() - 0.5) * 2 * noiseStd);
    }
    state.scanRanges[i] = r;
    const bi = i * 3;
    state.scanPoints3D[bi] = rx + Math.cos(ang) * r;
    state.scanPoints3D[bi + 1] = ry + Math.sin(ang) * r;
    state.scanPoints3D[bi + 2] = lidarZ;
  }
}

export function updateOccupancyGrid(state: LiveSimState, showCostmap: boolean): void {
  const { gridW, gridH, resM, logOdds, mapRgba, costmap } = state;
  const [rx, ry, rth] = state.slamPose;
  const sr = Math.max(0, Math.min(gridH - 1, Math.floor(ry / resM)));
  const sc = Math.max(0, Math.min(gridW - 1, Math.floor(rx / resM)));

  for (let i = 0; i < state.numRays; i += 2) {
    const r = state.scanRanges[i];
    const ang = rth + state.scanAngles[i];
    const ex = rx + Math.cos(ang) * r;
    const ey = ry + Math.sin(ang) * r;
    const ec = Math.max(0, Math.min(gridW - 1, Math.floor(ex / resM)));
    const er = Math.max(0, Math.min(gridH - 1, Math.floor(ey / resM)));
    const steps = Math.max(Math.abs(ec - sc), Math.abs(er - sr), 1);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const c = Math.round(sc + (ec - sc) * t);
      const rr = Math.round(sr + (er - sr) * t);
      const idx = rr * gridW + c;
      logOdds[idx] = Math.max(-4, logOdds[idx] - 0.14);
    }
    if (r < 5.95) {
      const hIdx = er * gridW + ec;
      logOdds[hIdx] = Math.min(4, logOdds[hIdx] + 0.55);
    }
  }

  let known = 0;
  for (let i = 0; i < gridW * gridH; i++) {
    const lo = logOdds[i];
    const off = i * 4;
    if (lo <= -0.35) {
      known++;
      if (showCostmap && costmap[i] > 10 && costmap[i] < 253) {
        const intensity = costmap[i] / 252;
        mapRgba[off] = Math.round(40 + intensity * 195);
        mapRgba[off + 1] = Math.round(130 - intensity * 85);
        mapRgba[off + 2] = Math.round(215 - intensity * 120);
        mapRgba[off + 3] = Math.round(65 + intensity * 85);
      } else {
        mapRgba[off] = 56;
        mapRgba[off + 1] = 189;
        mapRgba[off + 2] = 248;
        mapRgba[off + 3] = 36;
      }
    } else if (lo >= 0.45) {
      known++;
      mapRgba[off] = 244;
      mapRgba[off + 1] = 63;
      mapRgba[off + 2] = 94;
      mapRgba[off + 3] = 185;
    } else {
      mapRgba[off] = 0;
      mapRgba[off + 1] = 0;
      mapRgba[off + 2] = 0;
      mapRgba[off + 3] = 0;
    }
  }
  state.coveragePct = Math.min(100, Number(((known / (gridW * gridH)) * 100).toFixed(1)));
  state.mapTextureVersion++;
}

export function castDepthCamera3D(state: LiveSimState, maxRangeM: number): void {
  const [rx, ry, rth] = state.truePose;
  const cols = state.depthCols;
  const rows = state.depthRows;
  const halfH = (87 * Math.PI) / 360;
  const halfV = (58 * Math.PI) / 360;
  const camX = rx + Math.cos(rth) * 0.18;
  const camY = ry + Math.sin(rth) * 0.18;
  const camZ = 0.24;

  let minD = maxRangeM;
  for (let c = 0; c < cols; c++) {
    const az = halfH - (c / (cols - 1)) * halfH * 2;
    const ang = rth + az;
    const hitDist = raycastSingle(camX, camY, ang, state.widthM, state.heightM, maxRangeM, state.obstacles, state.actors);
    if (hitDist < minD) minD = hitDist;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    for (let r = 0; r < rows; r++) {
      const el = halfV - (r / (rows - 1)) * halfV * 2;
      let d = hitDist;
      if (Math.sin(el) < -0.04) {
        const dFloor = camZ / Math.abs(Math.sin(el));
        if (dFloor < hitDist) d = Math.min(maxRangeM, dFloor);
      }
      const mi = r * cols + c;
      state.depthMatrix[mi] = d;
      const pi = mi * 3;
      const wx = camX + cosA * d;
      const wy = camY + sinA * d;
      const wz = Math.max(0.02, camZ + Math.tan(el) * d);
      state.depthPoints3D[pi] = wx;
      state.depthPoints3D[pi + 1] = wy;
      state.depthPoints3D[pi + 2] = wz;

      // Turbo-style depth coloring: close=red/yellow, mid=green/cyan, far=blue
      const t = Math.max(0, Math.min(1, d / maxRangeM));
      state.depthColors3D[pi] = Math.max(0, Math.min(1, 1.4 - 2.2 * t));
      state.depthColors3D[pi + 1] = Math.max(0, Math.min(1, 1.0 - Math.abs(t - 0.45) * 2.1));
      state.depthColors3D[pi + 2] = Math.max(0, Math.min(1, 2.0 * t - 0.25));
    }
  }
  state.minDepthM = Number(minD.toFixed(2));
}

function pointClearance(state: LiveSimState, x: number, y: number): number {
  let minD = Math.min(x, state.widthM - x, y, state.heightM - y);
  for (let i = 0; i < state.obstacles.length; i++) {
    const o = state.obstacles[i];
    const dx = Math.max(o.x - x, 0, x - (o.x + o.w));
    const dy = Math.max(o.y - y, 0, y - (o.y + o.h));
    minD = Math.min(minD, Math.hypot(dx, dy));
  }
  for (let i = 0; i < state.actors.length; i++) {
    const a = state.actors[i];
    minD = Math.min(minD, Math.hypot(x - a.x, y - a.y) - a.radiusM);
  }
  return minD;
}

function computeDwaControl(
  state: LiveSimState,
  targetXY: [number, number],
  maxSpeed: number,
  enableDwa: boolean
): { v: number; w: number; evading: boolean; minClr: number } {
  const [rx, ry, rth] = state.truePose;
  const distGoal = Math.hypot(targetXY[0] - rx, targetXY[1] - ry);
  const desiredAng = Math.atan2(targetXY[1] - ry, targetXY[0] - rx);
  const rollouts: DwaRollout[] = [];

  const vSamples = [maxSpeed * 0.25, maxSpeed * 0.5, maxSpeed * 0.78, maxSpeed];
  const wSamples = [-1.6, -1.1, -0.65, -0.25, 0.0, 0.25, 0.65, 1.1, 1.6];
  const dtStep = 0.2;
  const nSteps = 6;

  let bestScore = -1e9;
  let bestV = 0;
  let bestW = 0;
  let bestIdx = -1;
  let overallMinClr = 9.9;

  for (const v of vSamples) {
    for (const w of wSamples) {
      let x = rx;
      let y = ry;
      let th = rth;
      const pts: [number, number][] = [[x, y]];
      let collides = false;
      let trajClr = 9.9;
      for (let s = 0; s < nSteps; s++) {
        th = wrapAngle(th + w * dtStep);
        x += v * Math.cos(th) * dtStep;
        y += v * Math.sin(th) * dtStep;
        pts.push([x, y]);
        const c = pointClearance(state, x, y) - 0.22;
        if (c < trajClr) trajClr = c;
        if (enableDwa && c <= 0.02) {
          collides = true;
          break;
        }
      }
      if (trajClr < overallMinClr) overallMinClr = trajClr;
      const endAng = Math.atan2(targetXY[1] - y, targetXY[0] - x);
      const headingErr = Math.abs(wrapAngle(endAng - th));
      const dEnd = Math.hypot(targetXY[0] - x, targetXY[1] - y);
      const score = collides
        ? -1e6
        : (distGoal - dEnd) * 3.0 + Math.min(0.8, Math.max(0, trajClr)) * 1.4 - headingErr * 0.55 + v * 0.35;

      const idx = rollouts.length;
      rollouts.push({ v, w, pts, score, collides, best: false });
      if (!collides && score > bestScore) {
        bestScore = score;
        bestV = v;
        bestW = w;
        bestIdx = idx;
      }
    }
  }

  if (bestIdx >= 0) {
    rollouts[bestIdx].best = true;
  } else {
    // Recovery spin toward open space
    bestV = 0.0;
    bestW = wrapAngle(desiredAng - rth) >= 0 ? 1.1 : -1.1;
  }

  state.dwaRollouts = rollouts;
  const evading = Math.abs(wrapAngle(bestW)) > 0.7 && overallMinClr < 0.7;
  return { v: bestV, w: bestW, evading, minClr: overallMinClr };
}

export function stepLiveGazebo(
  state: LiveSimState,
  dt: number,
  cfg: LiveSimConfig,
  teleopCmd: { v: number; w: number } | null
): void {
  const stepDt = Math.max(0.005, Math.min(0.06, dt));
  state.simTimeS += stepDt;

  // 1) Advance dynamic moving actors
  for (const a of state.actors) {
    a.phase += a.speedMps * stepDt;
    const offset = Math.sin(a.phase / Math.max(0.5, a.spanM)) * a.spanM;
    const nx = a.axis === "x" ? a.x0 + offset : a.x0;
    const ny = a.axis === "y" ? a.y0 + offset : a.y0;
    const dx = nx - a.x;
    const dy = ny - a.y;
    if (Math.hypot(dx, dy) > 1e-4) a.yaw = Math.atan2(dy, dx);
    a.x = Math.max(0.4, Math.min(state.widthM - 0.4, nx));
    a.y = Math.max(0.4, Math.min(state.heightM - 0.4, ny));
  }

  // 2) Compute control velocity (WASD Teleop OR Nav2 Behavior Tree + A* + DWA + Recovery)
  let vCmd = 0;
  let wCmd = 0;
  if (teleopCmd && (Math.abs(teleopCmd.v) > 0.01 || Math.abs(teleopCmd.w) > 0.01)) {
    vCmd = teleopCmd.v * cfg.maxSpeedMps;
    wCmd = teleopCmd.w * 1.8;
    state.dwaRollouts = [];
    state.btState = "FOLLOWING";
    state.stuckTimerS = 0;
  } else if (state.recoveryTimerS > 0) {
    state.recoveryTimerS -= stepDt;
    if (state.btState === "RECOVERY_BACKUP") {
      vCmd = -0.32;
      wCmd = 0.0;
      if (state.recoveryTimerS <= 0) {
        state.btState = "RECOVERY_SPIN";
        state.recoveryTimerS = 1.1;
      }
    } else {
      vCmd = 0.0;
      wCmd = 1.25;
      if (state.recoveryTimerS <= 0 && state.goal) {
        state.btState = "PLANNING";
        state.globalPath = computeAStarPath(state, [state.truePose[0], state.truePose[1]], state.goal);
        state.btState = "FOLLOWING";
      }
    }
  } else if (state.goal && !state.goalReached) {
    const [rx, ry] = state.truePose;
    const distGoal = Math.hypot(state.goal[0] - rx, state.goal[1] - ry);
    if (distGoal < 0.34) {
      if (state.waypoints.length > 0 && (state.loopPatrol || state.activeWaypointIdx + 1 < state.waypoints.length)) {
        state.activeWaypointIdx = (state.activeWaypointIdx + 1) % state.waypoints.length;
        state.goal = [...state.waypoints[state.activeWaypointIdx]];
        state.globalPath = computeAStarPath(state, [rx, ry], state.goal);
        state.btState = "FOLLOWING";
      } else {
        state.goalReached = true;
        state.btState = "GOAL_REACHED";
        state.vel = [0, 0];
        state.dwaRollouts = [];
      }
    } else {
      // Progress / stuck detector for Nav2 recovery behaviors
      const moved = Math.hypot(rx - state.lastProgressPose[0], ry - state.lastProgressPose[1]);
      if (moved > 0.14) {
        state.lastProgressPose = [rx, ry];
        state.stuckTimerS = 0;
      } else {
        state.stuckTimerS += stepDt;
        if (state.stuckTimerS > 2.4) {
          state.stuckTimerS = 0;
          state.btState = "RECOVERY_BACKUP";
          state.recoveryTimerS = 0.75;
        }
      }

      if (state.recoveryTimerS <= 0) {
        let look: [number, number] = state.goal;
        for (let i = 0; i < state.globalPath.length; i++) {
          if (Math.hypot(state.globalPath[i][0] - rx, state.globalPath[i][1] - ry) >= 1.1) {
            look = state.globalPath[i];
            break;
          }
        }
        const dwa = computeDwaControl(state, look, cfg.maxSpeedMps, cfg.enableDwa);
        vCmd = dwa.v;
        wCmd = dwa.w;
        state.btState = dwa.evading ? "AVOIDING" : "FOLLOWING";
        if (dwa.evading) state.dwaEvasions++;
        if (dwa.minClr < state.minClearanceM) state.minClearanceM = Math.max(0, Number(dwa.minClr.toFixed(2)));
      }
    }
  } else if (!state.goal) {
    state.btState = "IDLE";
  }

  // 3) 2nd-Order Physics Integration (inertia acceleration limit + elastic bounce on impact)
  const maxAccel = 1.45;
  const maxAlpha = 3.2;
  const dv = Math.max(-maxAccel * stepDt, Math.min(maxAccel * stepDt, vCmd - state.vel[0]));
  const dw = Math.max(-maxAlpha * stepDt, Math.min(maxAlpha * stepDt, wCmd - state.vel[1]));
  const vActual = state.vel[0] + dv;
  const wActual = state.vel[1] + dw;

  const [tx, ty, tth] = state.truePose;
  const nth = wrapAngle(tth + wActual * stepDt);
  const nx = Math.max(0.28, Math.min(state.widthM - 0.28, tx + vActual * Math.cos(nth) * stepDt));
  const ny = Math.max(0.28, Math.min(state.heightM - 0.28, ty + vActual * Math.sin(nth) * stepDt));
  const canMove = pointClearance(state, nx, ny) > 0.2;
  if (canMove) {
    state.truePose = [nx, ny, nth];
    state.vel = [vActual, wActual];
  } else {
    // Small elastic rebound impulse away from obstacle
    const bx = tx - Math.cos(nth) * 0.04;
    const by = ty - Math.sin(nth) * 0.04;
    state.truePose = pointClearance(state, bx, by) > 0.18 ? [bx, by, nth] : [tx, ty, nth];
    state.vel = [-vActual * 0.25, wActual];
  }

  // 3b) Update autonomous Multi-Robot Fleet companions with inter-robot separation
  for (const fr of state.fleet) {
    const [fx, fy, fth] = fr.pose;
    const dg = Math.hypot(fr.goal[0] - fx, fr.goal[1] - fy);
    if (dg < 0.45) {
      fr.goal = [
        1.0 + ((fr.goal[0] < state.widthM * 0.5 ? state.widthM - 2.4 : 0.4)),
        1.0 + ((fr.goal[1] < state.heightM * 0.5 ? state.heightM - 2.4 : 0.4)),
      ];
    }
    let dirX = (fr.goal[0] - fx) / Math.max(0.1, dg);
    let dirY = (fr.goal[1] - fy) / Math.max(0.1, dg);
    // Repel from primary robot
    const dMain = Math.hypot(fx - state.truePose[0], fy - state.truePose[1]);
    if (dMain < 1.1 && dMain > 0.01) {
      dirX += ((fx - state.truePose[0]) / dMain) * 1.4;
      dirY += ((fy - state.truePose[1]) / dMain) * 1.4;
    }
    const targetYaw = Math.atan2(dirY, dirX);
    const yawErr = wrapAngle(targetYaw - fth);
    const fW = Math.max(-1.6, Math.min(1.6, yawErr * 2.2));
    const fV = Math.abs(yawErr) < 0.9 ? 0.52 : 0.12;
    const fnth = wrapAngle(fth + fW * stepDt);
    const fnx = Math.max(0.32, Math.min(state.widthM - 0.32, fx + fV * Math.cos(fnth) * stepDt));
    const fny = Math.max(0.32, Math.min(state.heightM - 0.32, fy + fV * Math.sin(fnth) * stepDt));
    const fClear = pointClearance(state, fnx, fny) > 0.24;
    fr.pose = fClear ? [fnx, fny, fnth] : [fx, fy, wrapAngle(fnth + 0.9 * stepDt)];
    fr.vel = [fClear ? fV : 0, fW];
    const lastF = fr.trail[fr.trail.length - 1];
    if (!lastF || Math.hypot(fr.pose[0] - lastF[0], fr.pose[1] - lastF[1]) > 0.22) {
      fr.trail.push([fr.pose[0], fr.pose[1]]);
      if (fr.trail.length > 90) fr.trail.shift();
    }
  }

  // 4) Noisy Odometry vs SLAM pose
  const ds = canMove ? vActual * stepDt : 0;
  const dth = wActual * stepDt;
  const slip = 1 + cfg.odomSlip;
  state.odomPose = [
    state.odomPose[0] + ds * slip * Math.cos(state.odomPose[2]),
    state.odomPose[1] + ds * slip * Math.sin(state.odomPose[2]),
    wrapAngle(state.odomPose[2] + dth + 0.012 * stepDt),
  ];
  // SLAM scan-matching pulls drift tightly back toward truth
  state.slamPose = [
    state.slamPose[0] + (state.truePose[0] - state.slamPose[0]) * 0.24 + ds * Math.cos(nth) * 0.76,
    state.slamPose[1] + (state.truePose[1] - state.slamPose[1]) * 0.24 + ds * Math.sin(nth) * 0.76,
    wrapAngle(nth),
  ];

  // 5) Update trails (throttled every ~0.12m)
  const lastT = state.trueTrail[state.trueTrail.length - 1];
  if (!lastT || Math.hypot(state.truePose[0] - lastT[0], state.truePose[1] - lastT[1]) > 0.14) {
    state.trueTrail.push([state.truePose[0], state.truePose[1]]);
    state.odomTrail.push([state.odomPose[0], state.odomPose[1]]);
    state.slamTrail.push([state.slamPose[0], state.slamPose[1]]);
    if (state.trueTrail.length > 260) {
      state.trueTrail.shift();
      state.odomTrail.shift();
      state.slamTrail.shift();
    }
  }

  state.ateOdomM = Number(Math.hypot(state.odomPose[0] - state.truePose[0], state.odomPose[1] - state.truePose[1]).toFixed(3));
  state.ateSlamM = Number(Math.hypot(state.slamPose[0] - state.truePose[0], state.slamPose[1] - state.truePose[1]).toFixed(3));

  // 6) Update LiDAR, OccupancyGrid & Depth Camera
  castLidar2D(state, cfg.maxRangeM, cfg.lidarNoiseStd);
  updateOccupancyGrid(state, cfg.showCostmapInTexture);
  castDepthCamera3D(state, cfg.maxRangeM);
}
