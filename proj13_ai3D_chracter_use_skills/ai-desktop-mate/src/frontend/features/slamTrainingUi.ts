/**
 * UI controller for MicroDuck SLAM & Navigation Studio:
 * - Interactive 2D Map Editor + Live SLAM View (walls, keep-out, food, waypoint, kidnap, brush 1x1/2x2)
 * - Layer toggles (LiDAR, Costmap, A*+DWA, Trail, FOV, AMCL particles)
 * - Real-time Duck Eye RGB-D / Depth camera visualizer
 * - Sim-to-Real, Dynamic Obstacle, Carry-to-Dock controls, Battery KPIs, Push Test, AMCL Relocalize
 * - Teleop D-Pad + WASD/Arrow keys, NL Mission bar, Save/Load JSON map, and event log
 */

import {
  isRlArena3dActive,
  getRlArena3dMode,
  startRlArena3d,
  stopRlArena3d,
  slamLoadPreset,
  slamSetPaused,
  slamEditWallAtCell,
  slamEditKeepOutAtCell,
  slamSetControlMode,
  slamSetWaypointAtCell,
  slamKidnapAndRelocalizeAtCell,
  slamTriggerAmclRelocalize,
  slamSetSimToReal,
  slamSetDynamicObstacleEnabled,
  slamSetCarryToDock,
  slamCommandGoDock,
  slamTriggerPushTest,
  slamSetTeleopInput,
  slamRunNlMission,
  slamExportMapJson,
  slamImportMapJson,
  slamSpawnFoodAtCell,
  slamSpawnRandomFoods,
  slamResetMapAndScan,
  slamGetSnapshot,
} from '../../core/microduckRlArena3d';
import {
  SLAM_COLS,
  SLAM_ROWS,
  SLAM_HALF_X,
  SLAM_HALF_Y,
  SLAM_FOV_RAD,
  SLAM_CAM_RANGE,
  SLAM_MAX_RANGE,
  type SlamPresetId,
  type SlamSnapshot,
  type SlamControlMode,
  type SlamCameraFrame,
} from '../../physics/microduckSlamNav';

export interface SlamTrainingUiDeps {
  syncHitboxToRust: (force: boolean) => void;
  speakMessage: (msg: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  makeDialogDraggable: (el: HTMLElement | null, handleSelector: string, onSync: (force: boolean) => void, opts?: any) => void;
  ensureMicroDuckRlReady: () => Promise<boolean>;
}

type EditorTool = 'wall' | 'erase' | 'keepout' | 'food' | 'waypoint' | 'kidnap';
type LayerKey = 'lidar' | 'costmap' | 'paths' | 'trail' | 'fov' | 'amcl';
type CamViewMode = 'rgb' | 'depth';

const STORAGE_MAP_KEY = 'duck_slam_saved_map_v2';

let depsRef: SlamTrainingUiDeps | null = null;
let initialized = false;
let currentTool: EditorTool = 'wall';
let currentBrushRadius = 0; // 0 = 1x1, 1 = 3x3
let camViewMode: CamViewMode = 'rgb';
let isDrawing = false;
let lastDrawCell = { col: -1, row: -1 };
let lastSnapshot: SlamSnapshot | null = null;

// Cached offscreen occupancy bitmap to keep canvas rendering crisp and fast
let gridImgCanvas: HTMLCanvasElement | null = null;
let gridImgCtx: CanvasRenderingContext2D | null = null;
let gridImgData: ImageData | null = null;

const visibleLayers: Record<LayerKey, boolean> = {
  lidar: true,
  costmap: true,
  paths: true,
  trail: true,
  fov: true,
  amcl: false,
};

const pressedKeys = new Set<string>();

function getModal(): HTMLElement | null {
  return document.getElementById('slam-training-modal');
}

export function isSlamTrainingModalOpen(): boolean {
  const modal = getModal();
  if (!modal) return false;
  return !modal.classList.contains('hidden') && modal.style.display !== 'none';
}

export function getSlamModalHitboxRects(): Array<{ x: number; y: number; w: number; h: number }> {
  const modal = getModal();
  if (!modal || !isSlamTrainingModalOpen()) return [];
  const r = modal.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return [];
  return [
    {
      x: Math.round(r.left),
      y: Math.round(r.top),
      w: Math.round(r.width),
      h: Math.round(r.height),
    },
  ];
}

function positionModalInitially(modal: HTMLElement) {
  if (modal.dataset.positioned === '1') return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(768, vw - 24);
  const h = Math.min(620, vh - 24);
  const left = Math.max(12, Math.round((vw - w) * 0.5));
  const top = Math.max(12, Math.round((vh - h) * 0.4));
  modal.style.left = `${left}px`;
  modal.style.top = `${top}px`;
  modal.dataset.positioned = '1';
}

export async function openSlamTrainingModal(): Promise<void> {
  const modal = getModal();
  if (!modal || !depsRef) return;

  const ready = await depsRef.ensureMicroDuckRlReady();
  if (!ready) {
    depsRef.speakMessage('MicroDuck RL chua san sang de mo che do SLAM.');
    return;
  }

  if (!isRlArena3dActive() || getRlArena3dMode() !== 'slam_foraging') {
    const started = startRlArena3d('slam_foraging', { autoRoam: true });
    if (!started) {
      depsRef.speakMessage('Khong the khoi dong SLAM Foraging Arena.');
      return;
    }
  }

  positionModalInitially(modal);
  modal.classList.remove('hidden');
  modal.style.display = 'flex';

  const dockBtn = document.getElementById('dock-btn-slam');
  if (dockBtn) dockBtn.classList.add('active');

  const snap = slamGetSnapshot();
  if (snap) renderAll(snap);
  depsRef.syncHitboxToRust(true);
  requestAnimationFrame(() => {
    depsRef?.syncHitboxToRust(true);
  });
}

export function closeSlamTrainingModal(stopArena = false): void {
  const modal = getModal();
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
  pressedKeys.clear();
  slamSetTeleopInput(0, 0, 0);

  const dockBtn = document.getElementById('dock-btn-slam');
  if (dockBtn) dockBtn.classList.remove('active');

  if (stopArena && isRlArena3dActive() && getRlArena3dMode() === 'slam_foraging') {
    stopRlArena3d(false);
    void import('../../physics/microduckRlEngine')
      .then((m) => m.releaseMicroDuckRlSessions(true))
      .catch(() => {});
  }
  depsRef?.syncHitboxToRust(true);
}

export function toggleSlamTrainingModal(force?: boolean): void {
  const shouldOpen = force !== undefined ? force : !isSlamTrainingModalOpen();
  if (shouldOpen) {
    void openSlamTrainingModal();
  } else {
    closeSlamTrainingModal(true);
  }
}

function worldToCanvas(xMj: number, yMj: number, w: number, h: number): { cx: number; cy: number } {
  const cx = ((yMj + SLAM_HALF_Y) / (2 * SLAM_HALF_Y)) * w;
  const cy = ((xMj + SLAM_HALF_X) / (2 * SLAM_HALF_X)) * h;
  return { cx, cy };
}

function canvasToCell(cx: number, cy: number, w: number, h: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(SLAM_COLS - 1, Math.floor((cx / Math.max(1, w)) * SLAM_COLS)));
  const row = Math.max(0, Math.min(SLAM_ROWS - 1, Math.floor((cy / Math.max(1, h)) * SLAM_ROWS)));
  return { col, row };
}

function ensureOffscreenGrid() {
  if (!gridImgCanvas) {
    gridImgCanvas = document.createElement('canvas');
    gridImgCanvas.width = SLAM_COLS;
    gridImgCanvas.height = SLAM_ROWS;
    gridImgCtx = gridImgCanvas.getContext('2d');
    if (gridImgCtx) {
      gridImgData = gridImgCtx.createImageData(SLAM_COLS, SLAM_ROWS);
    }
  }
}

function renderSlamCanvas(snap: SlamSnapshot) {
  const canvas = document.getElementById('slam-map-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const cellW = w / snap.cols;
  const cellH = h / snap.rows;

  ensureOffscreenGrid();
  if (gridImgCtx && gridImgData && gridImgCanvas) {
    const px = gridImgData.data;
    for (let r = 0; r < snap.rows; r++) {
      for (let c = 0; c < snap.cols; c++) {
        const idx = r * snap.cols + c;
        const p = idx * 4;
        const isKeepOut = snap.keepOutGrid[idx] > 0;
        const trueWall = snap.trueWalls[idx] > 0;
        const slamCell = snap.slamGrid[idx];
        const cost = snap.costmap[idx];

        let red = 44;
        let green = 58;
        let blue = 82;

        if (isKeepOut) {
          red = 153;
          green = 27;
          blue = 27;
        } else if (slamCell === 2 || trueWall) {
          red = slamCell === 2 ? 9 : 22;
          green = slamCell === 2 ? 14 : 30;
          blue = slamCell === 2 ? 26 : 48;
        } else if (slamCell === 1) {
          if (visibleLayers.costmap && cost >= 255) {
            red = 190;
            green = 75;
            blue = 75;
          } else if (visibleLayers.costmap && cost > 1.2) {
            const heat = Math.min(1, (cost - 1.0) / 14.0);
            red = Math.round(228 - heat * 20);
            green = Math.round(236 - heat * 96);
            blue = Math.round(245 - heat * 165);
          } else {
            red = 226;
            green = 232;
            blue = 240;
          }
        }

        px[p] = red;
        px[p + 1] = green;
        px[p + 2] = blue;
        px[p + 3] = 255;
      }
    }
    gridImgCtx.putImageData(gridImgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(gridImgCanvas, 0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
  }

  // Keep-out diagonal warning stripes
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 202, 202, 0.45)';
  ctx.lineWidth = 1;
  for (let r = 0; r < snap.rows; r++) {
    for (let c = 0; c < snap.cols; c++) {
      if (snap.keepOutGrid[r * snap.cols + c] > 0) {
        const x0 = c * cellW;
        const y0 = r * cellH;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + cellH);
        ctx.lineTo(x0 + cellW, y0);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Subtle metric grid overlay
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
  ctx.lineWidth = 0.5;
  for (let c = 0; c <= snap.cols; c += 5) {
    const gx = c * cellW;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let r = 0; r <= snap.rows; r += 5) {
    const gy = r * cellH;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Charging Dock Pad
  const dockPt = worldToCanvas(snap.dockPos.xMj, snap.dockPos.yMj, w, h);
  ctx.save();
  ctx.strokeStyle = '#10b981';
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(dockPt.cx, dockPt.cy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 8.5px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DOCK', dockPt.cx, dockPt.cy + 3);
  ctx.restore();

  // Camera FOV cone
  if (visibleLayers.fov) {
    const estPt = worldToCanvas(snap.estPose.x, snap.estPose.y, w, h);
    const leftRay = worldToCanvas(
      snap.estPose.x + Math.cos(snap.estPose.yaw - SLAM_FOV_RAD * 0.5) * SLAM_CAM_RANGE,
      snap.estPose.y + Math.sin(snap.estPose.yaw - SLAM_FOV_RAD * 0.5) * SLAM_CAM_RANGE,
      w,
      h,
    );
    const rightRay = worldToCanvas(
      snap.estPose.x + Math.cos(snap.estPose.yaw + SLAM_FOV_RAD * 0.5) * SLAM_CAM_RANGE,
      snap.estPose.y + Math.sin(snap.estPose.yaw + SLAM_FOV_RAD * 0.5) * SLAM_CAM_RANGE,
      w,
      h,
    );
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(estPt.cx, estPt.cy);
    ctx.lineTo(leftRay.cx, leftRay.cy);
    ctx.lineTo(rightRay.cx, rightRay.cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // LiDAR rays from true robot pose
  const rPt = worldToCanvas(snap.robotX, snap.robotY, w, h);
  if (visibleLayers.lidar && snap.lidarRays.length > 0) {
    ctx.lineWidth = 0.85;
    for (let i = 0; i < snap.lidarRays.length; i++) {
      const ray = snap.lidarRays[i];
      const ePt = worldToCanvas(ray.xEnd, ray.yEnd, w, h);
      ctx.strokeStyle = ray.hit ? 'rgba(14, 165, 233, 0.34)' : 'rgba(56, 189, 248, 0.12)';
      ctx.beginPath();
      ctx.moveTo(rPt.cx, rPt.cy);
      ctx.lineTo(ePt.cx, ePt.cy);
      ctx.stroke();
      if (ray.hit) {
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(ePt.cx - 1.2, ePt.cy - 1.2, 2.4, 2.4);
      }
    }
  }

  // Trail history
  if (visibleLayers.trail && snap.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < snap.trail.length; i++) {
      const tp = worldToCanvas(snap.trail[i].xMj, snap.trail[i].yMj, w, h);
      if (i === 0) ctx.moveTo(tp.cx, tp.cy);
      else ctx.lineTo(tp.cx, tp.cy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // AMCL Particle Cloud
  if (visibleLayers.amcl && snap.amclParticles.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(192, 132, 252, 0.78)';
    for (const part of snap.amclParticles) {
      const pPt = worldToCanvas(part.x, part.y, w, h);
      ctx.beginPath();
      ctx.arc(pPt.cx, pPt.cy, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // A* Path + DWA Candidates + Winning DWA trajectory
  if (visibleLayers.paths) {
    if (snap.dwaCandidates.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
      ctx.lineWidth = 1;
      for (const cand of snap.dwaCandidates) {
        if (cand.length < 2) continue;
        ctx.beginPath();
        for (let i = 0; i < cand.length; i++) {
          const cp = worldToCanvas(cand[i].xMj, cand[i].yMj, w, h);
          if (i === 0) ctx.moveTo(cp.cx, cp.cy);
          else ctx.lineTo(cp.cx, cp.cy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    if (snap.astarPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      for (let i = 0; i < snap.astarPath.length; i++) {
        const pt = worldToCanvas(snap.astarPath[i].xMj, snap.astarPath[i].yMj, w, h);
        if (i === 0) ctx.moveTo(pt.cx, pt.cy);
        else ctx.lineTo(pt.cx, pt.cy);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (snap.dwaTraj.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < snap.dwaTraj.length; i++) {
        const pt = worldToCanvas(snap.dwaTraj[i].xMj, snap.dwaTraj[i].yMj, w, h);
        if (i === 0) ctx.moveTo(pt.cx, pt.cy);
        else ctx.lineTo(pt.cx, pt.cy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Active goal / waypoint crosshair
  if (snap.goalPos) {
    const gPt = worldToCanvas(snap.goalPos.xMj, snap.goalPos.yMj, w, h);
    ctx.save();
    ctx.strokeStyle = snap.goalKind === 'waypoint' ? '#a855f7' : '#059669';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(gPt.cx, gPt.cy, 7, 0, Math.PI * 2);
    ctx.moveTo(gPt.cx - 10, gPt.cy);
    ctx.lineTo(gPt.cx + 10, gPt.cy);
    ctx.moveTo(gPt.cx, gPt.cy - 10);
    ctx.lineTo(gPt.cx, gPt.cy + 10);
    ctx.stroke();
    ctx.restore();
  }

  // Dynamic Obstacle (patrolling person/cart)
  if (snap.dynamicObstacle.active) {
    const dPt = worldToCanvas(snap.dynamicObstacle.xMj, snap.dynamicObstacle.yMj, w, h);
    const vPt = worldToCanvas(
      snap.dynamicObstacle.xMj + snap.dynamicObstacle.vx * 0.45,
      snap.dynamicObstacle.yMj + snap.dynamicObstacle.vy * 0.45,
      w,
      h,
    );
    ctx.save();
    ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dPt.cx, dPt.cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dPt.cx, dPt.cy);
    ctx.lineTo(vPt.cx, vPt.cy);
    ctx.stroke();
    ctx.fillStyle = '#9a3412';
    ctx.font = 'bold 8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OBS', dPt.cx, dPt.cy + 2.5);
    ctx.restore();
  }

  // Foods
  for (const f of snap.foods) {
    if (f.eaten || f.id === snap.carryingFoodId) continue;
    const fPt = worldToCanvas(f.xMj, f.yMj, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(fPt.cx, fPt.cy, f.discovered ? 6.5 : 5.2, 0, Math.PI * 2);
    if (f.kind === 'apple') ctx.fillStyle = '#ef4444';
    else if (f.kind === 'corn') ctx.fillStyle = '#eab308';
    else ctx.fillStyle = '#ec4899';
    ctx.fill();
    ctx.lineWidth = f.discovered ? 2 : 1;
    ctx.strokeStyle = f.discovered ? '#fef08a' : '#1e293b';
    ctx.stroke();
    ctx.restore();
  }

  // Noisy Odometry Ghost Pose (dashed orange circle when Sim-to-Real enabled)
  if (snap.simToReal) {
    const oPt = worldToCanvas(snap.odomPose.x, snap.odomPose.y, w, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.arc(oPt.cx, oPt.cy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // SLAM Estimated Pose (cyan ring)
  const estPosePt = worldToCanvas(snap.estPose.x, snap.estPose.y, w, h);
  ctx.save();
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(estPosePt.cx, estPosePt.cy, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // True Robot Triangle
  const nose = worldToCanvas(
    snap.robotX + Math.cos(snap.robotYaw) * 0.085,
    snap.robotY + Math.sin(snap.robotYaw) * 0.085,
    w,
    h,
  );
  const wingL = worldToCanvas(
    snap.robotX + Math.cos(snap.robotYaw + 2.45) * 0.062,
    snap.robotY + Math.sin(snap.robotYaw + 2.45) * 0.062,
    w,
    h,
  );
  const wingR = worldToCanvas(
    snap.robotX + Math.cos(snap.robotYaw - 2.45) * 0.062,
    snap.robotY + Math.sin(snap.robotYaw - 2.45) * 0.062,
    w,
    h,
  );

  ctx.save();
  ctx.fillStyle = snap.pushRecoveryActive ? '#f59e0b' : '#2563eb';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(nose.cx, nose.cy);
  ctx.lineTo(wingL.cx, wingL.cy);
  ctx.lineTo(wingR.cx, wingR.cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (snap.carryingFoodId !== null) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(nose.cx, nose.cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function depthToColor(dist: number, maxRange: number): string {
  const t = Math.max(0, Math.min(1, 1 - dist / maxRange));
  const r = Math.round(35 + t * 220);
  const g = Math.round(30 + Math.sin(t * Math.PI) * 195);
  const b = Math.round(110 + (1 - t) * 135 - t * 80);
  return `rgb(${r}, ${g}, ${b})`;
}

function renderDuckEyeCanvas(frame: SlamCameraFrame) {
  const canvas = document.getElementById('slam-cam-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const horizon = Math.round(h * 0.5);

  if (camViewMode === 'depth') {
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, w, horizon);
    ctx.fillStyle = '#141e33';
    ctx.fillRect(0, horizon, w, h - horizon);
  } else {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizon);

    const floorGrad = ctx.createLinearGradient(0, horizon, 0, h);
    floorGrad.addColorStop(0, '#334155');
    floorGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizon, w, h - horizon);
  }

  const nCols = Math.max(1, frame.cols);
  const colW = w / nCols;
  for (let c = 0; c < nCols; c++) {
    const dist = frame.wallDists[c];
    if (dist >= SLAM_MAX_RANGE - 0.03) continue;

    const wallH = Math.min(h * 0.94, Math.max(4, (0.34 * h) / Math.max(0.1, dist)));
    const y0 = horizon - wallH * 0.52;
    const x0 = c * colW;

    if (camViewMode === 'depth') {
      ctx.fillStyle = depthToColor(dist, SLAM_MAX_RANGE);
    } else if (frame.wallIsKeepOut[c] > 0) {
      const shade = Math.max(0.32, 1 - dist / (SLAM_MAX_RANGE * 1.1));
      ctx.fillStyle = `rgb(${Math.round(215 * shade)}, ${Math.round(45 * shade)}, ${Math.round(45 * shade)})`;
    } else {
      const shade = Math.max(0.24, 1 - dist / (SLAM_MAX_RANGE * 1.1));
      const v = Math.round(165 * shade);
      ctx.fillStyle = `rgb(${Math.round(v * 0.68)}, ${Math.round(v * 0.84)}, ${v})`;
    }
    ctx.fillRect(x0, y0, colW + 0.6, wallH);
  }

  // Render detected entities with bounding boxes & distance labels
  for (const det of frame.detections) {
    const cx = det.screenX * w;
    const bw = Math.max(10, det.boxW * w);
    const bh = Math.max(12, det.boxH * h);
    const bx = cx - bw * 0.5;
    const by = horizon + h * 0.04 - bh * 0.5;

    ctx.save();
    ctx.fillStyle = camViewMode === 'depth' ? depthToColor(det.distM, SLAM_MAX_RANGE) : det.color;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(bx + 2, by + 2, Math.max(6, bw - 4), Math.max(8, bh - 4));
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.fillRect(bx - 1, Math.max(2, by - 11), Math.max(bw + 10, 44), 11);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${det.label} ${det.distM.toFixed(2)}m`, bx + 2, Math.max(10, by - 3));
    ctx.restore();
  }

  // Center reticle + HUD
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 6, horizon);
  ctx.lineTo(w * 0.5 + 6, horizon);
  ctx.moveTo(w * 0.5, horizon - 6);
  ctx.lineTo(w * 0.5, horizon + 6);
  ctx.stroke();
}

function updateTelemetryDom(snap: SlamSnapshot) {
  const statusEl = document.getElementById('slam-status-badge');
  if (statusEl) {
    statusEl.textContent = snap.statusLabel;
    statusEl.classList.toggle('paused', snap.paused);
    statusEl.classList.toggle('danger', snap.pushRecoveryActive || snap.batteryPct < 20);
  }

  const batFill = document.getElementById('slam-battery-fill');
  const batPct = document.getElementById('slam-battery-pct');
  if (batFill) {
    batFill.style.width = `${Math.max(0, Math.min(100, snap.batteryPct)).toFixed(0)}%`;
    batFill.classList.toggle('low', snap.batteryPct < 25);
  }
  if (batPct) {
    batPct.textContent = `${Math.round(snap.batteryPct)}%`;
  }

  const kpiExplored = document.getElementById('slam-kpi-explored');
  if (kpiExplored) kpiExplored.textContent = `${snap.discoveredPct.toFixed(1)}%`;

  const kpiFood = document.getElementById('slam-kpi-food');
  if (kpiFood) kpiFood.textContent = `${snap.score} / ${snap.totalFoods}`;

  const kpiIcp = document.getElementById('slam-kpi-icp');
  if (kpiIcp) kpiIcp.textContent = `${snap.icpErrorCm.toFixed(1)} / ${snap.driftCm.toFixed(1)} cm`;

  const kpiLc = document.getElementById('slam-kpi-lc');
  if (kpiLc) kpiLc.textContent = String(snap.loopClosures);

  const kpiBat = document.getElementById('slam-kpi-battery');
  if (kpiBat) {
    const stateTxt = snap.pushRecoveryActive
      ? 'RECOVER'
      : snap.carryingFoodId !== null
        ? 'CARRY'
        : snap.batteryPct < 25
          ? 'LOW'
          : 'OK';
    kpiBat.textContent = `${Math.round(snap.batteryPct)}% ${stateTxt}`;
  }

  const kpiVel = document.getElementById('slam-kpi-vel');
  if (kpiVel) kpiVel.textContent = `${snap.cmdVx.toFixed(2)} / ${snap.cmdWz.toFixed(2)}`;

  const runBtn = document.getElementById('btn-slam-toggle-run');
  if (runBtn) runBtn.textContent = snap.paused ? 'Tiep tuc' : 'Tam dung';

  document.querySelectorAll<HTMLButtonElement>('[data-slam-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.slamMode === snap.controlMode);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-slam-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.slamPreset === snap.preset);
  });

  const chkSim = document.getElementById('chk-slam-sim2real') as HTMLInputElement | null;
  if (chkSim) chkSim.checked = snap.simToReal;

  const chkDyn = document.getElementById('chk-slam-dynobs') as HTMLInputElement | null;
  if (chkDyn) chkDyn.checked = snap.dynamicObsEnabled;

  const chkCarry = document.getElementById('chk-slam-carry') as HTMLInputElement | null;
  if (chkCarry) chkCarry.checked = snap.carryToDock;

  const logEl = document.getElementById('slam-event-log');
  if (logEl) {
    const nextHtml = snap.eventLog
      .map((line) => `<div class="slam-event-line">${escapeHtml(line)}</div>`)
      .join('');
    if (logEl.dataset.prevHtml !== nextHtml) {
      logEl.innerHTML = nextHtml;
      logEl.dataset.prevHtml = nextHtml;
    }
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderAll(snap: SlamSnapshot) {
  lastSnapshot = snap;
  renderSlamCanvas(snap);
  renderDuckEyeCanvas(snap.cameraFrame);
  updateTelemetryDom(snap);
}

function applyToolAtPointer(clientX: number, clientY: number, isClick: boolean) {
  const canvas = document.getElementById('slam-map-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const cx = ((clientX - rect.left) / rect.width) * canvas.width;
  const cy = ((clientY - rect.top) / rect.height) * canvas.height;
  const { col, row } = canvasToCell(cx, cy, canvas.width, canvas.height);

  if (!isClick && col === lastDrawCell.col && row === lastDrawCell.row) return;
  lastDrawCell = { col, row };

  if (currentTool === 'wall') {
    slamEditWallAtCell(col, row, true, currentBrushRadius);
  } else if (currentTool === 'erase') {
    slamEditWallAtCell(col, row, false, currentBrushRadius);
    slamEditKeepOutAtCell(col, row, false, currentBrushRadius);
  } else if (currentTool === 'keepout') {
    slamEditKeepOutAtCell(col, row, true, currentBrushRadius);
  } else if (isClick && currentTool === 'food') {
    slamSpawnFoodAtCell(col, row);
  } else if (isClick && currentTool === 'waypoint') {
    slamSetWaypointAtCell(col, row);
  } else if (isClick && currentTool === 'kidnap') {
    const ok = slamKidnapAndRelocalizeAtCell(col, row);
    if (!ok) depsRef?.speakMessage('Khong the kidnap vao o tuong hoac Keep-Out.');
  }
}

function updateTeleopFromKeys() {
  if (!isSlamTrainingModalOpen()) return;
  let vx = 0;
  let wz = 0;
  if (pressedKeys.has('w') || pressedKeys.has('arrowup')) vx += 0.25;
  if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) vx -= 0.16;
  if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) wz += 0.9;
  if (pressedKeys.has('d') || pressedKeys.has('arrowright')) wz -= 0.9;
  if (pressedKeys.has(' ')) {
    vx = 0;
    wz = 0;
  }
  slamSetTeleopInput(vx, 0, wz);
}

function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

import { slamTrainingModalHtml } from '../components/slamTrainingModal';
import { ensureRlArenaModule } from '../../core/rlArenaBridge';

export function initSlamTrainingUi(deps: SlamTrainingUiDeps): void {
  depsRef = deps;
  void ensureRlArenaModule();
  if (initialized) return;
  initialized = true;
  if (!document.getElementById('slam-training-modal')) {
    const host =
      document.getElementById('slam-training-modal-host') ||
      document.getElementById('app-ui');
    if (host) host.insertAdjacentHTML('beforeend', slamTrainingModalHtml);
  }

  const modal = getModal();
  if (!modal) return;

  deps.makeDialogDraggable(modal, '.slam-modal-header', deps.syncHitboxToRust, {
    resizable: true,
    minWidth: 540,
    minHeight: 460,
    maxWidth: 1120,
    maxHeight: 920,
  });

  document.getElementById('btn-slam-close')?.addEventListener('click', () => {
    closeSlamTrainingModal(true);
  });

  // Control mode tabs
  document.querySelectorAll<HTMLButtonElement>('[data-slam-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.slamMode as SlamControlMode | undefined;
      if (!mode) return;
      slamSetControlMode(mode);
      if (lastSnapshot) renderAll({ ...lastSnapshot, controlMode: mode });
    });
  });

  // Layer toggles
  document.querySelectorAll<HTMLButtonElement>('[data-slam-layer]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.slamLayer as LayerKey | undefined;
      if (!layer) return;
      visibleLayers[layer] = !visibleLayers[layer];
      btn.classList.toggle('active', visibleLayers[layer]);
      if (lastSnapshot) renderSlamCanvas(lastSnapshot);
    });
  });

  // Camera view switch
  document.querySelectorAll<HTMLButtonElement>('[data-slam-cam-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.slamCamView as CamViewMode | undefined;
      if (!mode) return;
      camViewMode = mode;
      document.querySelectorAll<HTMLButtonElement>('[data-slam-cam-view]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (lastSnapshot) renderDuckEyeCanvas(lastSnapshot.cameraFrame);
    });
  });

  // Map editor tool buttons
  document.querySelectorAll<HTMLButtonElement>('[data-slam-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.slamTool as EditorTool | undefined;
      if (!tool) return;
      currentTool = tool;
      document.querySelectorAll<HTMLButtonElement>('[data-slam-tool]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

  // Brush size toggle
  document.querySelectorAll<HTMLButtonElement>('[data-slam-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = Number(btn.dataset.slamBrush ?? '0');
      currentBrushRadius = Number.isFinite(r) ? r : 0;
      document.querySelectorAll<HTMLButtonElement>('[data-slam-brush]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

  // Map presets
  document.querySelectorAll<HTMLButtonElement>('[data-slam-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.slamPreset as SlamPresetId | undefined;
      if (!preset) return;
      slamLoadPreset(preset);
    });
  });

  // Save / Load map JSON
  document.getElementById('btn-slam-save-map')?.addEventListener('click', () => {
    const raw = slamExportMapJson();
    try {
      localStorage.setItem(STORAGE_MAP_KEY, raw);
      deps.speakMessage('Da luu ban do SLAM (tuong, Keep-Out, Dock, thuc an).');
    } catch {
      deps.speakMessage('Khong the luu ban do vao localStorage.');
    }
  });

  document.getElementById('btn-slam-load-map')?.addEventListener('click', () => {
    try {
      const raw = localStorage.getItem(STORAGE_MAP_KEY);
      if (!raw) {
        deps.speakMessage('Chua co ban do da luu nao.');
        return;
      }
      const ok = slamImportMapJson(raw);
      deps.speakMessage(ok ? 'Da nap ban do SLAM da luu.' : 'Du lieu ban do luu khong hop le.');
    } catch {
      deps.speakMessage('Loi khi doc ban do tu localStorage.');
    }
  });

  // Feature checkboxes
  document.getElementById('chk-slam-sim2real')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    slamSetSimToReal(checked);
  });

  document.getElementById('chk-slam-dynobs')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    slamSetDynamicObstacleEnabled(checked);
  });

  document.getElementById('chk-slam-carry')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement).checked;
    slamSetCarryToDock(checked);
  });

  // Action buttons
  document.getElementById('btn-slam-toggle-run')?.addEventListener('click', () => {
    const paused = lastSnapshot ? !lastSnapshot.paused : false;
    slamSetPaused(paused);
  });

  document.getElementById('btn-slam-go-dock')?.addEventListener('click', () => {
    slamCommandGoDock();
  });

  document.getElementById('btn-slam-push-test')?.addEventListener('click', () => {
    slamTriggerPushTest();
  });

  document.getElementById('btn-slam-amcl')?.addEventListener('click', () => {
    slamTriggerAmclRelocalize();
  });

  document.getElementById('btn-slam-add-foods')?.addEventListener('click', () => {
    slamSpawnRandomFoods(3);
  });

  document.getElementById('btn-slam-reset-scan')?.addEventListener('click', () => {
    slamResetMapAndScan();
  });

  // Teleop D-Pad pointer events
  document.querySelectorAll<HTMLButtonElement>('[data-teleop-cmd]').forEach((btn) => {
    const cmd = btn.dataset.teleopCmd;
    const applyCmd = (down: boolean) => {
      if (!down) {
        btn.classList.remove('active');
        slamSetTeleopInput(0, 0, 0);
        return;
      }
      btn.classList.add('active');
      slamSetControlMode('teleop');
      if (cmd === 'fwd') slamSetTeleopInput(0.25, 0, 0);
      else if (cmd === 'back') slamSetTeleopInput(-0.16, 0, 0);
      else if (cmd === 'left') slamSetTeleopInput(0.08, 0, 0.95);
      else if (cmd === 'right') slamSetTeleopInput(0.08, 0, -0.95);
      else slamSetTeleopInput(0, 0, 0);
    };

    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      applyCmd(true);
    });
    btn.addEventListener('pointerup', () => applyCmd(false));
    btn.addEventListener('pointerleave', () => {
      if (btn.classList.contains('active')) applyCmd(false);
    });
    btn.addEventListener('pointercancel', () => applyCmd(false));
  });

  // Keyboard WASD / Arrows for Teleop (ignored when typing inside inputs)
  window.addEventListener('keydown', (ev) => {
    if (!isSlamTrainingModalOpen()) return;
    if (isTypingInInput(ev.target)) return;
    const key = ev.key.toLowerCase();
    if (
      key === 'w' ||
      key === 'a' ||
      key === 's' ||
      key === 'd' ||
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright' ||
      key === ' '
    ) {
      ev.preventDefault();
      pressedKeys.add(key);
      if (lastSnapshot && lastSnapshot.controlMode !== 'teleop') {
        slamSetControlMode('teleop');
      }
      updateTeleopFromKeys();
    }
  });

  window.addEventListener('keyup', (ev) => {
    const key = ev.key.toLowerCase();
    if (pressedKeys.has(key)) {
      pressedKeys.delete(key);
      updateTeleopFromKeys();
    }
  });

  // Natural Language Mission bar + quick chips
  const runNl = (raw?: string) => {
    const inp = document.getElementById('inp-slam-nl-cmd') as HTMLInputElement | null;
    const text = (raw ?? inp?.value ?? '').trim();
    if (!text) return;
    if (inp && raw) inp.value = raw;
    const summary = slamRunNlMission(text);
    deps.speakMessage(`Mission: ${summary}`);
  };

  document.getElementById('btn-slam-nl-run')?.addEventListener('click', () => runNl());
  document.getElementById('inp-slam-nl-cmd')?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      runNl();
    }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-slam-nl]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.dataset.slamNl;
      if (cmd) runNl(cmd);
    });
  });

  // 2D Map Canvas pointer drawing
  const canvas = document.getElementById('slam-map-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      isDrawing = true;
      lastDrawCell = { col: -1, row: -1 };
      canvas.setPointerCapture(ev.pointerId);
      applyToolAtPointer(ev.clientX, ev.clientY, true);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!isDrawing) return;
      if (currentTool === 'wall' || currentTool === 'erase' || currentTool === 'keepout') {
        applyToolAtPointer(ev.clientX, ev.clientY, false);
      }
    });
    const stopDraw = (ev: PointerEvent) => {
      if (!isDrawing) return;
      isDrawing = false;
      lastDrawCell = { col: -1, row: -1 };
      try {
        if (canvas.hasPointerCapture(ev.pointerId)) {
          canvas.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // Ignore pointer capture release errors
      }
    };
    canvas.addEventListener('pointerup', stopDraw);
    canvas.addEventListener('pointercancel', stopDraw);
  }

  // Telemetry & state listeners
  window.addEventListener('duck-slam-telemetry', (ev) => {
    const customEv = ev as CustomEvent<SlamSnapshot>;
    if (!customEv.detail || !isSlamTrainingModalOpen()) return;
    renderAll(customEv.detail);
  });

  window.addEventListener('duck-slam-state-changed', (ev) => {
    const customEv = ev as CustomEvent<{ active: boolean }>;
    if (customEv.detail && !customEv.detail.active && isSlamTrainingModalOpen()) {
      closeSlamTrainingModal(false);
    }
  });
}
