/**
 * orionIkEngine.ts - Real MuJoCo WASM physics + Analytical 3-DOF Leg IK for Orion Quadruped
 *
 * Replaces neural/ONNX inference with exact closed-form 3-DOF inverse kinematics
 * per leg matching `orion_scene.xml` link vectors, joint axes, and servo limits:
 * - 250 Hz MuJoCo simulation (`timestep = 0.004`), 50 Hz IK control (`decimation = 5`)
 * - 12 position-controlled joints across 4 legs (`front_left`, `back_left`, `back_right`, `front_right`)
 * - Whole-body 6-DOF pose transform + dynamic gaits (trot, run, spin, hop) and skills (sit, sleep, wave, bow, dance, recover)
 */
import type { MainModule, MjData, MjModel } from '@mujoco/mujoco';
import { getSharedMujocoModule } from './mujocoShared';

export type OrionSkillId =
  | 'stand'
  | 'trot'
  | 'run'
  | 'sit'
  | 'sleep'
  | 'wave'
  | 'bow'
  | 'dance'
  | 'spin'
  | 'hop'
  | 'recover';

export type OrionFallPose = 'side_left' | 'side_right' | 'flipped';

export type OrionGeomRole =
  | 'chassis'
  | 'lidar'
  | 'camera'
  | 'hip'
  | 'thigh'
  | 'calf'
  | 'other';

export interface OrionVisualGeomDesc {
  geomId: number;
  bodyId: number;
  bodyName: string;
  geomName: string;
  role: OrionGeomRole;
  rgba: [number, number, number, number];
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface OrionIkCommand {
  vx: number;
  vy: number;
  wz: number;
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  bodyRoll: number;
  bodyPitch: number;
  bodyYaw: number;
}

export interface OrionPhysicsFrame {
  rootXMj: number;
  rootYMj: number;
  rootZMj: number;
  rootYawMj: number;
  dxForwardMeters: number;
  dyLateralMeters: number;
  activeSkill: OrionSkillId;
  isStandingUpright: boolean;
  isFallenOrRecovering: boolean;
  lidarSpinPhase: number;
  geomXpos: Float64Array;
  geomXmat: Float64Array;
  bodyXpos: Float64Array;
  bodyXquat: Float64Array;
  chassisBodyId: number;
  lidarBodyId: number;
}

interface OrionManifestJson {
  xmlFile: string;
  stlFiles: string[];
}

interface LegKinematicsSpec {
  name: 'front_left' | 'back_left' | 'back_right' | 'front_right';
  isFront: boolean;
  /** +1 for left legs (+Y_link1), -1 for right legs (-Y_link1) */
  sy: 1 | -1;
  /** Joint rotation axis signs in `orion_scene.xml` */
  ax1: 1 | -1;
  ax2: 1 | -1;
  ax3: 1 | -1;
  /** Link_2 -> Link_3 resting vector in `link_1` frame */
  vx2: number;
  vz2: number;
  /** Link_3 -> Foot sphere resting vector in `link_1` frame */
  vx3: number;
  vz3: number;
  y3: number;
  /** Derived segment lengths & zero angles */
  L2: number;
  L3: number;
  psi2Zero: number;
  psi3Zero: number;
  /** Hip location relative to chassis IMU center in body frame (+X fwd, +Y left, +Z up) */
  hipBodyX: number;
  hipBodyY: number;
  hipBodyZ: number;
}

const SIM_DT = 0.004;
const DECIMATION = 5;
const CONTROL_DT = SIM_DT * DECIMATION; // 0.02s = 50 Hz

const L1 = 0.0392977;
const Z1_OFF = 0.000625;
const STAND_Z = -0.145;
const STANCE_Y_ABS = 0.048;

const CHASSIS_CENTER_X = 0.095;
const CHASSIS_CENTER_Y = -0.21046;

function makeLegSpec(
  name: LegKinematicsSpec['name'],
  isFront: boolean,
  sy: 1 | -1,
  ax1: 1 | -1,
  ax2: 1 | -1,
  ax3: 1 | -1,
  vx2: number,
  vz2: number,
  vx3: number,
  vz3: number,
  y3: number,
  hipBodyX: number,
  hipBodyY: number
): LegKinematicsSpec {
  return {
    name,
    isFront,
    sy,
    ax1,
    ax2,
    ax3,
    vx2,
    vz2,
    vx3,
    vz3,
    y3,
    L2: Math.hypot(vx2, vz2),
    L3: Math.hypot(vx3, vz3),
    psi2Zero: Math.atan2(-vz2, vx2),
    psi3Zero: Math.atan2(-vz3, vx3),
    hipBodyX,
    hipBodyY,
    hipBodyZ: 0,
  };
}

export const ORION_LEGS: readonly LegKinematicsSpec[] = [
  makeLegSpec('front_left', true, 1, -1, 1, -1, -0.0969292, -0.050941, 0.0871, -0.0633, 0.0002, 0.12425, 0.08245),
  makeLegSpec('back_left', false, 1, 1, 1, -1, -0.0969292, -0.050941, 0.0871, -0.0633, 0.0002, -0.12425, 0.08275),
  makeLegSpec('back_right', false, -1, 1, -1, 1, -0.0914299, -0.0602563, 0.0864, -0.0646, 0.0001, -0.12425, -0.08245),
  makeLegSpec('front_right', true, -1, -1, -1, 1, -0.0914299, -0.0602563, 0.0864, -0.0645, 0.0001, 0.12425, -0.08275),
];

export const ORION_JOINT_NAMES = [
  'front_left_joint_1',
  'front_left_joint_2',
  'front_left_joint_3',
  'back_left_joint_1',
  'back_left_joint_2',
  'back_left_joint_3',
  'back_right_joint_1',
  'back_right_joint_2',
  'back_right_joint_3',
  'front_right_joint_1',
  'front_right_joint_2',
  'front_right_joint_3',
] as const;

let mujoco: MainModule | null = null;
let mjModel: MjModel | null = null;
let mjData: MjData | null = null;

let initPromise: Promise<boolean> | null = null;
let engineReady = false;
let engineError: string | null = null;

let chassisBodyId = 1;
let lidarBodyId = 2;
let imuSiteId = 0;
let chassisQposAdr = 0;
let chassisQvelAdr = 0;
let jointQposIdx: number[] = [];
let jointQvelIdx: number[] = [];
let visualGeomCache: OrionVisualGeomDesc[] = [];

let activeSkill: OrionSkillId = 'stand';
let autoReturnSkill: OrionSkillId | null = null;
let autoReturnTimer = 0;
let skillTimeSec = 0;
let gaitPhase = 0;
let lidarSpinPhase = 0;

let simAccumSec = 0;
let accumForwardMeters = 0;
let accumLateralMeters = 0;

let fallenHoldTimer = 0;
let fallenTimeSec = 0;
let recoverTimer = 0;
let recoverStableTimer = 0;

const smoothedCtrl = new Float32Array(12);
const defaultStandPose = new Float32Array(12);

const commandState: OrionIkCommand = {
  vx: 0,
  vy: 0,
  wz: 0,
  bodyX: 0,
  bodyY: 0,
  bodyZ: 0,
  bodyRoll: 0,
  bodyPitch: 0,
  bodyYaw: 0,
};

function wrapPi(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clampJoint(rad: number): number {
  return Math.max(-1.55, Math.min(1.55, rad));
}

/**
 * Analytical 3-DOF leg IK in each leg's `link_1` hip frame (+X forward, +Y left, +Z up).
 * Returns `[q1, q2, q3]` matching MuJoCo joint signs and resting offsets in `orion_scene.xml`.
 */
export function solveOrionLegIk(
  legIdx: number,
  x: number,
  y: number,
  z: number
): [number, number, number] {
  const leg = ORION_LEGS[legIdx] || ORION_LEGS[0];
  const yEff = y - leg.y3;
  const rYZ = Math.hypot(yEff, z);
  const dYZ = Math.sqrt(Math.max(1e-6, rYZ * rYZ - L1 * L1));
  const alpha1 = Math.atan2(yEff, -z) - Math.atan2(leg.sy * L1, dYZ);

  const pz = -yEff * Math.sin(alpha1) + z * Math.cos(alpha1) - Z1_OFF;
  const px = x;
  const dDown = -pz;

  const rRaw = Math.hypot(px, dDown);
  const rMin = Math.abs(leg.L2 - leg.L3) + 0.014;
  const rMax = leg.L2 + leg.L3 - 0.005;
  const r = Math.max(rMin, Math.min(rMax, rRaw));
  const scale = rRaw > 1e-6 ? r / rRaw : 1;
  const pxC = px * scale;
  const dC = dDown * scale;

  const gamma = Math.atan2(dC, pxC);
  const cosBeta = Math.max(
    -1,
    Math.min(1, (leg.L2 * leg.L2 + r * r - leg.L3 * leg.L3) / (2 * leg.L2 * r))
  );
  const beta = Math.acos(cosBeta);
  // Rear-knee ("dog leg") elbow solution matching Orion CAD assembly
  const psi2 = gamma + beta;
  const kx = leg.L2 * Math.cos(psi2);
  const kd = leg.L2 * Math.sin(psi2);
  const psi3Abs = Math.atan2(dC - kd, pxC - kx);

  const alpha2 = wrapPi(psi2 - leg.psi2Zero);
  const alpha3 = wrapPi(psi3Abs - leg.psi3Zero - alpha2);

  return [
    clampJoint(leg.ax1 * alpha1),
    clampJoint(leg.ax2 * alpha2),
    clampJoint(leg.ax3 * alpha3),
  ];
}

/**
 * Transforms a nominal hip-frame foot target `[fx, fy, fz]` through an inverse 6-DOF body pose
 * `(bodyX, bodyY, bodyZ, roll, pitch, yaw)` so chassis leans, turns, and breathes smoothly.
 */
function applyBodyPoseToFoot(
  legIdx: number,
  fx: number,
  fy: number,
  fz: number,
  bx: number,
  by: number,
  bz: number,
  roll: number,
  pitch: number,
  yaw: number
): [number, number, number] {
  const leg = ORION_LEGS[legIdx];
  const px = leg.hipBodyX + fx - bx;
  const py = leg.hipBodyY + fy - by;
  const pz = leg.hipBodyZ + fz - bz;

  // Inverse ZYX Euler: R^T = R_x(-roll) * R_y(-pitch) * R_z(-yaw)
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  const x1 = cy * px + sy * py;
  const y1 = -sy * px + cy * py;
  const z1 = pz;

  const x2 = cp * x1 - sp * z1;
  const y2 = y1;
  const z2 = sp * x1 + cp * z1;

  const x3 = x2;
  const y3 = cr * y2 + sr * z2;
  const z3 = -sr * y2 + cr * z2;

  return [x3 - leg.hipBodyX, y3 - leg.hipBodyY, z3 - leg.hipBodyZ];
}

function initDefaultStandPose() {
  for (let i = 0; i < 4; i++) {
    const q = solveOrionLegIk(i, 0, ORION_LEGS[i].sy * STANCE_Y_ABS, STAND_Z);
    defaultStandPose[i * 3 + 0] = q[0];
    defaultStandPose[i * 3 + 1] = q[1];
    defaultStandPose[i * 3 + 2] = q[2];
  }
}
initDefaultStandPose();

function classifyOrionGeomRole(bodyName: string, geomName: string): OrionGeomRole {
  const b = (bodyName || geomName).toLowerCase();
  if (b.includes('lidar')) return 'lidar';
  if (b.includes('camera')) return 'camera';
  if (b.includes('chassis')) return 'chassis';
  if (b.includes('link_1')) return 'hip';
  if (b.includes('link_2')) return 'thigh';
  if (b.includes('link_3')) return 'calf';
  return 'other';
}

function buildVisualGeoms(): OrionVisualGeomDesc[] {
  if (!mujoco || !mjModel) return [];
  const list: OrionVisualGeomDesc[] = [];
  const mjGEOM_MESH = mujoco.mjtGeom.mjGEOM_MESH.value;
  const objBody = mujoco.mjtObj.mjOBJ_BODY.value;
  const objGeom = mujoco.mjtObj.mjOBJ_GEOM.value;

  const vertAll = mjModel.mesh_vert as Float32Array;
  const faceAll = mjModel.mesh_face as Int32Array;
  const vertAdr = mjModel.mesh_vertadr as Int32Array;
  const vertNum = mjModel.mesh_vertnum as Int32Array;
  const faceAdr = mjModel.mesh_faceadr as Int32Array;
  const faceNum = mjModel.mesh_facenum as Int32Array;
  const geomGroup = mjModel.geom_group as Int32Array;
  const geomType = mjModel.geom_type as Int32Array;
  const geomBodyId = mjModel.geom_bodyid as Int32Array;
  const geomDataId = mjModel.geom_dataid as Int32Array;
  const geomRgba = mjModel.geom_rgba as Float32Array;

  for (let g = 0; g < mjModel.ngeom; g++) {
    if (geomGroup[g] !== 1 || geomType[g] !== mjGEOM_MESH) continue;
    const meshId = geomDataId[g];
    if (meshId < 0) continue;

    const bodyId = geomBodyId[g];
    const bodyName = mujoco.mj_id2name(mjModel, objBody, bodyId) || '';
    const geomName = mujoco.mj_id2name(mjModel, objGeom, g) || `orion_geom_${g}`;
    const rgba: [number, number, number, number] = [
      geomRgba[g * 4 + 0],
      geomRgba[g * 4 + 1],
      geomRgba[g * 4 + 2],
      geomRgba[g * 4 + 3],
    ];

    const vStart = vertAdr[meshId];
    const vCount = vertNum[meshId];
    const fStart = faceAdr[meshId];
    const fCount = faceNum[meshId];

    const vertices = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount * 3; i++) {
      vertices[i] = vertAll[vStart * 3 + i];
    }
    const indices = new Uint32Array(fCount * 3);
    for (let i = 0; i < fCount * 3; i++) {
      indices[i] = faceAll[fStart * 3 + i];
    }

    list.push({
      geomId: g,
      bodyId,
      bodyName,
      geomName,
      role: classifyOrionGeomRole(bodyName, geomName),
      rgba,
      vertices,
      indices,
    });
  }

  return list;
}

function cacheModelIndices() {
  if (!mujoco || !mjModel) return;
  const objBody = mujoco.mjtObj.mjOBJ_BODY.value;
  const objJoint = mujoco.mjtObj.mjOBJ_JOINT.value;
  const objSite = mujoco.mjtObj.mjOBJ_SITE.value;

  chassisBodyId = mujoco.mj_name2id(mjModel, objBody, 'chassis_link');
  lidarBodyId = mujoco.mj_name2id(mjModel, objBody, 'lidar_link');
  imuSiteId = mujoco.mj_name2id(mjModel, objSite, 'imu');

  const rootJointId = mujoco.mj_name2id(mjModel, objJoint, 'root');
  chassisQposAdr = rootJointId >= 0 ? mjModel.jnt_qposadr[rootJointId] : 0;
  chassisQvelAdr = rootJointId >= 0 ? mjModel.jnt_dofadr[rootJointId] : 0;

  jointQposIdx = ORION_JOINT_NAMES.map((jn) => {
    const jid = mujoco!.mj_name2id(mjModel!, objJoint, jn);
    return jid >= 0 ? mjModel!.jnt_qposadr[jid] : -1;
  });
  jointQvelIdx = ORION_JOINT_NAMES.map((jn) => {
    const jid = mujoco!.mj_name2id(mjModel!, objJoint, jn);
    return jid >= 0 ? mjModel!.jnt_dofadr[jid] : -1;
  });
}

function getChassisProjectedGravityZ(): number {
  if (!mjData) return -1;
  const qx = mjData.qpos[chassisQposAdr + 4];
  const qy = mjData.qpos[chassisQposAdr + 5];
  // World gravity direction (0, 0, -1) expressed in chassis body frame: -(1 - 2*(qx^2 + qy^2))
  return -(1 - 2 * (qx * qx + qy * qy));
}

function getChassisYaw(): number {
  if (!mjData) return 0;
  const qw = mjData.qpos[chassisQposAdr + 3];
  const qx = mjData.qpos[chassisQposAdr + 4];
  const qy = mjData.qpos[chassisQposAdr + 5];
  const qz = mjData.qpos[chassisQposAdr + 6];
  return Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
}

function isStandingUprightInternal(): boolean {
  if (!mjData) return true;
  const z = mjData.qpos[chassisQposAdr + 2];
  return getChassisProjectedGravityZ() < -0.6 && z > 0.065;
}

export async function initOrionIkEngine(): Promise<boolean> {
  if (engineReady) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      console.log('[ORION-IK] Initializing MuJoCo WASM + 3-DOF Leg IK engine...');
      const manifestResp = await fetch('/orion_rl/manifest.json');
      if (!manifestResp.ok) {
        throw new Error(`Orion manifest fetch failed: ${manifestResp.status}`);
      }
      const manifest = (await manifestResp.json()) as OrionManifestJson;

      mujoco = await getSharedMujocoModule();
      try {
        mujoco.FS.mkdir('/orion');
      } catch {
        // ignore if already exists
      }
      try {
        mujoco.FS.mount(mujoco.MEMFS, { root: '.' }, '/orion');
      } catch {
        // ignore if already mounted
      }
      try {
        mujoco.FS.mkdir('/orion/meshes');
      } catch {
        // ignore if already exists
      }

      const xmlResp = await fetch(`/orion_rl/${manifest.xmlFile}`);
      if (!xmlResp.ok) throw new Error(`Failed Orion XML: ${xmlResp.status}`);
      mujoco.FS.writeFile(`/orion/${manifest.xmlFile}`, await xmlResp.text());

      await Promise.all(
        manifest.stlFiles.map(async (sf) => {
          const r = await fetch(`/orion_rl/meshes/${sf}`);
          if (!r.ok) throw new Error(`Failed Orion STL ${sf}: ${r.status}`);
          mujoco!.FS.writeFile(`/orion/meshes/${sf}`, new Uint8Array(await r.arrayBuffer()));
        })
      );

      mjModel = mujoco.MjModel.mj_loadXML(`/orion/${manifest.xmlFile}`);
      mjData = new mujoco.MjData(mjModel);
      cacheModelIndices();
      visualGeomCache = buildVisualGeoms();
      resetOrionIk('stand');

      engineReady = true;
      engineError = null;
      console.log(
        `[ORION-IK] Engine ready (visualGeoms=${visualGeomCache.length}, simDt=${SIM_DT}, controlHz=50)`
      );
      return true;
    } catch (err) {
      engineError = err instanceof Error ? err.message : String(err);
      console.error('[ORION-IK] Initialization failed:', err);
      return false;
    }
  })();

  return initPromise;
}

export function isOrionIkReady(): boolean {
  return engineReady && mjModel !== null && mjData !== null;
}

export function getOrionIkError(): string | null {
  return engineError;
}

export function getOrionVisualGeoms(): OrionVisualGeomDesc[] {
  return visualGeomCache;
}

export function getActiveOrionSkill(): OrionSkillId {
  return activeSkill;
}

export function isOrionFallenOrRecovering(): boolean {
  return activeSkill === 'recover' || fallenHoldTimer > 0;
}

export function setOrionCommand(partial: Partial<OrionIkCommand>) {
  if (partial.vx !== undefined) commandState.vx = Math.max(-0.5, Math.min(1.6, partial.vx));
  if (partial.vy !== undefined) commandState.vy = Math.max(-0.3, Math.min(0.3, partial.vy));
  if (partial.wz !== undefined) commandState.wz = Math.max(-1.6, Math.min(1.6, partial.wz));
  if (partial.bodyX !== undefined) commandState.bodyX = Math.max(-0.035, Math.min(0.035, partial.bodyX));
  if (partial.bodyY !== undefined) commandState.bodyY = Math.max(-0.035, Math.min(0.035, partial.bodyY));
  if (partial.bodyZ !== undefined) commandState.bodyZ = Math.max(-0.05, Math.min(0.04, partial.bodyZ));
  if (partial.bodyRoll !== undefined) commandState.bodyRoll = Math.max(-0.45, Math.min(0.45, partial.bodyRoll));
  if (partial.bodyPitch !== undefined) commandState.bodyPitch = Math.max(-0.45, Math.min(0.45, partial.bodyPitch));
  if (partial.bodyYaw !== undefined) commandState.bodyYaw = Math.max(-0.45, Math.min(0.45, partial.bodyYaw));
}

export function setOrionSkill(
  skill: OrionSkillId,
  opts?: { autoReturnSkill?: OrionSkillId | null; durationSec?: number }
) {
  if (activeSkill !== skill) {
    activeSkill = skill;
    skillTimeSec = 0;
    if (skill === 'recover') {
      recoverTimer = 0;
      recoverStableTimer = 0;
    }
    if (skill === 'trot' || skill === 'run' || skill === 'spin') {
      gaitPhase = 0;
    }
  }
  if (opts?.autoReturnSkill !== undefined) {
    autoReturnSkill = opts.autoReturnSkill;
    autoReturnTimer = opts.durationSec ?? 0;
  } else if (opts?.durationSec !== undefined) {
    autoReturnSkill = opts.durationSec > 0 ? 'stand' : null;
    autoReturnTimer = opts.durationSec;
  } else {
    autoReturnSkill = null;
    autoReturnTimer = 0;
  }
}

export function resetOrionIk(skill: OrionSkillId = 'stand') {
  if (!mujoco || !mjModel || !mjData) return;
  mujoco.mj_resetData(mjModel, mjData);

  mjData.qpos[chassisQposAdr + 0] = 0;
  mjData.qpos[chassisQposAdr + 1] = 0;
  mjData.qpos[chassisQposAdr + 2] = 0.118;
  mjData.qpos[chassisQposAdr + 3] = 1;
  mjData.qpos[chassisQposAdr + 4] = 0;
  mjData.qpos[chassisQposAdr + 5] = 0;
  mjData.qpos[chassisQposAdr + 6] = 0;

  for (let i = 0; i < 12; i++) {
    mjData.qpos[jointQposIdx[i]] = defaultStandPose[i];
    mjData.ctrl[i] = defaultStandPose[i];
  }
  smoothedCtrl.set(defaultStandPose);

  simAccumSec = 0;
  accumForwardMeters = 0;
  accumLateralMeters = 0;
  fallenHoldTimer = 0;
  fallenTimeSec = 0;
  recoverTimer = 0;
  recoverStableTimer = 0;
  activeSkill = skill;
  skillTimeSec = 0;
  autoReturnSkill = null;
  autoReturnTimer = 0;

  mujoco.mj_forward(mjModel, mjData);
}

/**
 * Places Orion into a real physical tumbled pose in MuJoCo, lets it flop/settle for `flopSec`,
 * then recovers smoothly back to standing.
 */
export function triggerOrionFallenState(
  pose: OrionFallPose = 'side_left',
  flopSec = 0.65,
  autoStandUp = true
) {
  if (!mujoco || !mjModel || !mjData) return;
  fallenHoldTimer = Math.max(0.25, flopSec);
  recoverTimer = 0;
  recoverStableTimer = 0;
  fallenTimeSec = 0;

  // Apply chassis tumble quaternion around roll axis (chassis local +Y is forward)
  const yaw = getChassisYaw();
  const roll =
    pose === 'side_left' ? -1.42 : pose === 'side_right' ? 1.42 : 2.68;

  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);
  // q = q_z(yaw) * q_y(roll)
  mjData.qpos[chassisQposAdr + 2] = 0.088;
  mjData.qpos[chassisQposAdr + 3] = cy * cr;
  mjData.qpos[chassisQposAdr + 4] = -sy * sr;
  mjData.qpos[chassisQposAdr + 5] = cy * sr;
  mjData.qpos[chassisQposAdr + 6] = sy * cr;

  // Clear velocities with small tumble impulse
  for (let i = 0; i < 6; i++) mjData.qvel[chassisQvelAdr + i] = 0;
  mjData.qvel[chassisQvelAdr + 4] = pose === 'side_left' ? -1.4 : 1.4;
  for (let i = 0; i < 12; i++) {
    if (jointQvelIdx[i] >= 0) mjData.qvel[jointQvelIdx[i]] = 0;
  }

  activeSkill = 'recover';
  skillTimeSec = 0;
  autoReturnSkill = autoStandUp ? 'stand' : null;
  autoReturnTimer = autoStandUp ? flopSec + 2.8 : 0;

  mujoco.mj_forward(mjModel, mjData);
}

/**
 * Computes desired 12 joint angles `[q_0..q_11]` via analytical 3-DOF IK for the active skill.
 */
function computeDesiredIkTargets(dt: number, yawNow: number): Float32Array {
  const out = new Float32Array(12);
  skillTimeSec += dt;
  const t = skillTimeSec;

  const bX = commandState.bodyX;
  const bY = commandState.bodyY;
  const bZ = commandState.bodyZ;
  const bRoll = commandState.bodyRoll;
  const bPitch = commandState.bodyPitch;
  const bYaw = commandState.bodyYaw;

  const isLocomotion = activeSkill === 'trot' || activeSkill === 'run';
  const isRun = activeSkill === 'run';
  const speedScale = Math.max(
    0.4,
    Math.min(1.5, Math.abs(commandState.vx) > 0.05 ? Math.abs(commandState.vx) * 2.2 : 1.0)
  );
  const locoFreq = (isRun ? 3.5 : 2.65) * speedScale;
  if (isLocomotion) {
    gaitPhase = (gaitPhase + dt * locoFreq) % 1.0;
  }
  if (activeSkill === 'recover' && fallenHoldTimer <= 0) {
    recoverTimer += dt;
  }

  for (let i = 0; i < 4; i++) {
    const leg = ORION_LEGS[i];
    let fx = 0;
    let fy = leg.sy * STANCE_Y_ABS;
    let fz = STAND_Z;
    let bodyShiftX = bX;
    let bodyShiftY = bY;
    let bodyShiftZ = bZ;
    let roll = bRoll;
    let pitch = bPitch;
    let yaw = bYaw;

    if (activeSkill === 'stand') {
      bodyShiftZ += Math.sin(t * 2.4) * 0.004;
    } else if (isLocomotion) {
      const phaseOff = i === 0 || i === 2 ? 0 : 0.5;
      const phi = (gaitPhase + phaseOff) % 1.0;
      const isSwing = phi < 0.5;
      const s = isSwing ? phi * 2 : (phi - 0.5) * 2;
      const stride = (isRun ? 0.072 : 0.052) * Math.min(1.25, speedScale) * (commandState.vx < -0.05 ? -1 : 1);
      const lift = isRun ? 0.038 : 0.031;

      fx = isSwing ? -stride * 0.5 + stride * s : stride * 0.5 - stride * s;
      // IMU heading correction to keep straight travel along desktop axis
      const yawCorr = Math.max(-0.024, Math.min(0.024, -yawNow * 0.055));
      const steerDir = isSwing ? 2 * s - 1 : 1 - 2 * s;
      fy = leg.sy * (STANCE_Y_ABS + 0.002) + (leg.isFront ? 1 : -1) * yawCorr * steerDir;
      fz = STAND_Z + (isSwing ? Math.sin(s * Math.PI) * lift : 0);
      pitch += isRun ? 0.06 : 0.02;
    } else if (activeSkill === 'sit') {
      const blend = Math.min(1, t / 0.45);
      fz = leg.isFront ? STAND_Z - 0.025 * blend : STAND_Z + 0.072 * blend;
      fx = leg.isFront ? -0.015 * blend : 0.042 * blend;
      bodyShiftZ = Math.sin(t * 2.1) * 0.003 * blend;
      yaw = bYaw * 0.85;
    } else if (activeSkill === 'sleep') {
      const blend = Math.min(1, t / 0.55);
      fz = STAND_Z + 0.082 * blend;
      fx = leg.isFront ? 0.038 * blend : -0.028 * blend;
      fy = leg.sy * (STANCE_Y_ABS + 0.008 * blend);
      bodyShiftZ = Math.sin(t * 1.2) * 0.0025 * blend;
      roll = 0;
      pitch = 0;
      yaw = 0;
    } else if (activeSkill === 'wave') {
      const blend = Math.min(1, t / 0.35);
      if (i === 0) {
        // Front-left paw raised forward & waving happily
        fx = 0.095 * blend;
        fy = 0.048 + Math.sin(t * 9.5) * 0.032 * blend;
        fz = STAND_Z + 0.118 * blend + Math.cos(t * 9.5) * 0.014 * blend;
      } else {
        // Shift CoM toward 3-leg tripod (BL, BR, FR) so robot stays balanced
        fy = leg.sy * STANCE_Y_ABS + 0.036 * blend;
        fx = (i === 3 ? 0.02 : 0.025) * blend;
        fz = (i === 3 ? -0.155 : -0.12) * blend + STAND_Z * (1 - blend);
      }
      roll = 0;
      pitch = 0;
    } else if (activeSkill === 'bow') {
      const blend = Math.min(1, t / 0.35);
      const wag = Math.sin(t * 10.5) * 0.018 * blend;
      fz = leg.isFront ? STAND_Z + 0.068 * blend : STAND_Z - 0.022 * blend;
      fx = leg.isFront ? 0.045 * blend : -0.015 * blend;
      fy = leg.sy * STANCE_Y_ABS + (leg.isFront ? 0 : wag);
      roll = 0;
      pitch = 0;
    } else if (activeSkill === 'dance') {
      const beat = t * 8.4;
      bodyShiftZ += Math.sin(beat) * 0.02;
      bodyShiftY += Math.cos(beat * 0.5) * 0.014;
      roll += Math.cos(beat * 0.5) * 0.16;
      pitch += Math.sin(beat * 0.5) * 0.12;
      // Alternating front paw tap on the beat
      if (i === 0) {
        fz += Math.max(0, Math.sin(beat)) * 0.026;
      } else if (i === 3) {
        fz += Math.max(0, -Math.sin(beat)) * 0.026;
      }
    } else if (activeSkill === 'spin') {
      const freq = 3.0;
      const phaseOff = i === 0 || i === 2 ? 0 : 0.5;
      const phi = (t * freq + phaseOff) % 1.0;
      const isSwing = phi < 0.5;
      const s = isSwing ? phi * 2 : (phi - 0.5) * 2;
      const latAmp = 0.04;
      const dir = leg.isFront ? 1 : -1;
      const latSweep = isSwing ? -latAmp + 2 * latAmp * s : latAmp - 2 * latAmp * s;
      fy = leg.sy * STANCE_Y_ABS + dir * latSweep;
      fz = STAND_Z + (isSwing ? Math.sin(s * Math.PI) * 0.032 : 0);
      fx = 0;
    } else if (activeSkill === 'hop') {
      const cycle = t % 1.15;
      let zHop = STAND_Z;
      let pitchHop = 0;
      if (cycle < 0.35) {
        // Squat preload
        const k = cycle / 0.35;
        zHop = STAND_Z + 0.058 * Math.sin(k * Math.PI * 0.5);
      } else if (cycle < 0.52) {
        // Explosive push extension
        const k = (cycle - 0.35) / 0.17;
        zHop = STAND_Z + 0.058 - 0.105 * k;
        pitchHop = -0.14 * k;
      } else if (cycle < 0.8) {
        // Air tuck
        zHop = STAND_Z + 0.038;
      } else {
        // Soft absorb landing back to STAND_Z
        const k = (cycle - 0.8) / 0.35;
        zHop = STAND_Z + 0.022 * (1 - k);
      }
      fz = zHop;
      pitch += pitchHop;
    } else if (activeSkill === 'recover') {
      if (fallenHoldTimer > 0) {
        // Flop loosely on ground during brief impact pause
        fz = STAND_Z + 0.065;
        fx = leg.isFront ? 0.04 : -0.04;
      } else {
        // Tuck legs smoothly during initial roll upright, then extend into stable stance
        if (recoverTimer < 0.55) {
          fz = -0.075;
          fy = leg.sy * 0.055;
          fx = 0;
        } else {
          fz = STAND_Z;
          fy = leg.sy * 0.055;
        }
      }
    }

    const [tx, ty, tz] = applyBodyPoseToFoot(
      i,
      fx,
      fy,
      fz,
      bodyShiftX,
      bodyShiftY,
      bodyShiftZ,
      roll,
      pitch,
      yaw
    );
    const q = solveOrionLegIk(i, tx, ty, tz);
    out[i * 3 + 0] = q[0];
    out[i * 3 + 1] = q[1];
    out[i * 3 + 2] = q[2];
  }

  return out;
}

function getCurrentWorldCenter(): [number, number] {
  if (!mjData) return [0, 0];
  if (imuSiteId >= 0) {
    return [
      mjData.site_xpos[imuSiteId * 3 + 0],
      mjData.site_xpos[imuSiteId * 3 + 1],
    ];
  }
  return [
    mjData.qpos[chassisQposAdr + 0] + CHASSIS_CENTER_X,
    mjData.qpos[chassisQposAdr + 1] + CHASSIS_CENTER_Y,
  ];
}

function runControlCycle() {
  if (!mujoco || !mjModel || !mjData) return;

  if (fallenHoldTimer > 0) {
    fallenHoldTimer = Math.max(0, fallenHoldTimer - CONTROL_DT);
  }
  if (autoReturnSkill && autoReturnTimer > 0) {
    autoReturnTimer = Math.max(0, autoReturnTimer - CONTROL_DT);
    if (autoReturnTimer <= 0) {
      const next = autoReturnSkill;
      autoReturnSkill = null;
      setOrionSkill(next);
    }
  }

  const [prevCenterX, prevCenterY] = getCurrentWorldCenter();
  const yawBefore = getChassisYaw();
  const targets = computeDesiredIkTargets(CONTROL_DT, yawBefore);

  // Smooth joint target filter for natural servo motion
  const alpha = activeSkill === 'hop' || activeSkill === 'trot' || activeSkill === 'run' ? 0.55 : 0.32;
  for (let i = 0; i < 12; i++) {
    smoothedCtrl[i] = smoothedCtrl[i] + alpha * (targets[i] - smoothedCtrl[i]);
    mjData.ctrl[i] = smoothedCtrl[i];
  }

  for (let sub = 0; sub < DECIMATION; sub++) {
    // Verified 2-axis body-frame uprighting assist during active recovery when tilted (>40 deg)
    if (activeSkill === 'recover' && fallenHoldTimer <= 0) {
      const xm = mjData.xmat;
      const base = chassisBodyId * 9;
      const gx = -xm[base + 6];
      const gy = -xm[base + 7];
      const gz = -xm[base + 8];
      if (gz > -0.75) {
        mjData.qfrc_applied[chassisQvelAdr + 3] = 4.5 * gy - 0.35 * mjData.qvel[chassisQvelAdr + 3];
        mjData.qfrc_applied[chassisQvelAdr + 4] = 4.5 * -gx - 0.35 * mjData.qvel[chassisQvelAdr + 4];
      } else {
        mjData.qfrc_applied[chassisQvelAdr + 3] = 0;
        mjData.qfrc_applied[chassisQvelAdr + 4] = 0;
      }
    } else {
      mjData.qfrc_applied[chassisQvelAdr + 3] = 0;
      mjData.qfrc_applied[chassisQvelAdr + 4] = 0;
    }
    mujoco.mj_step(mjModel, mjData);
  }
  mjData.qfrc_applied[chassisQvelAdr + 3] = 0;
  mjData.qfrc_applied[chassisQvelAdr + 4] = 0;

  const [curCenterX, curCenterY] = getCurrentWorldCenter();
  const dWorldX = curCenterX - prevCenterX;
  const dWorldY = curCenterY - prevCenterY;
  // Chassis forward (+Y_chassis) in world XY is column 1 of chassis_link rotation matrix
  const xmatBase = chassisBodyId * 9;
  const fwdX = mjData.xmat[xmatBase + 1];
  const fwdY = mjData.xmat[xmatBase + 4];
  const latX = -mjData.xmat[xmatBase + 0];
  const latY = -mjData.xmat[xmatBase + 3];

  const dxFwd = dWorldX * fwdX + dWorldY * fwdY;
  const dyLat = dWorldX * latX + dWorldY * latY;
  if (Number.isFinite(dxFwd)) accumForwardMeters += dxFwd;
  if (Number.isFinite(dyLat)) accumLateralMeters += dyLat;

  // Guard numerical explosion / NaN
  const rootZ = mjData.qpos[chassisQposAdr + 2];
  if (!Number.isFinite(rootZ) || rootZ < -0.5 || rootZ > 2.5) {
    resetOrionIk('stand');
    return;
  }

  // Re-center world XY silently if Orion walks far from origin
  const rootX = mjData.qpos[chassisQposAdr + 0];
  const rootY = mjData.qpos[chassisQposAdr + 1];
  if (Math.hypot(rootX, rootY) > 1.5) {
    mjData.qpos[chassisQposAdr + 0] = -CHASSIS_CENTER_X;
    mjData.qpos[chassisQposAdr + 1] = -CHASSIS_CENTER_Y;
    mujoco.mj_forward(mjModel, mjData);
  }

  // Recovery completion & unexpected fall guard
  const pgz = getChassisProjectedGravityZ();
  if (activeSkill === 'recover') {
    if (fallenHoldTimer <= 0 && pgz < -0.88 && rootZ > 0.085) {
      recoverStableTimer += CONTROL_DT;
      if (recoverStableTimer >= 0.4) {
        recoverStableTimer = 0;
        autoReturnSkill = null;
        autoReturnTimer = 0;
        setOrionSkill('stand');
      }
    } else {
      recoverStableTimer = 0;
    }
  } else if (
    (activeSkill === 'stand' ||
      activeSkill === 'trot' ||
      activeSkill === 'run' ||
      activeSkill === 'spin' ||
      activeSkill === 'dance') &&
    pgz > -0.35
  ) {
    fallenTimeSec += CONTROL_DT;
    if (fallenTimeSec > 0.75) {
      fallenTimeSec = 0;
      fallenHoldTimer = 0.2;
      recoverTimer = 0;
      setOrionSkill('recover', { autoReturnSkill: 'stand', durationSec: 3.0 });
    }
  } else {
    fallenTimeSec = 0;
  }
}

function updateAirbornePose(dt: number, dragSway = 0) {
  if (!mujoco || !mjModel || !mjData) return;
  skillTimeSec += dt;
  const t = skillTimeSec;

  // Keep chassis centered & level while held or falling in desktop viewport
  mjData.qpos[chassisQposAdr + 0] = -CHASSIS_CENTER_X;
  mjData.qpos[chassisQposAdr + 1] = -CHASSIS_CENTER_Y;
  mjData.qpos[chassisQposAdr + 2] = 0.125;
  mjData.qpos[chassisQposAdr + 3] = 1;
  mjData.qpos[chassisQposAdr + 4] = 0;
  mjData.qpos[chassisQposAdr + 5] = 0;
  mjData.qpos[chassisQposAdr + 6] = 0;
  for (let i = 0; i < 6; i++) mjData.qvel[chassisQvelAdr + i] = 0;

  // Gentle airborne leg paddling so Orion reacts naturally when picked up / tossed
  for (let i = 0; i < 4; i++) {
    const phase = t * 9.0 + (i === 0 || i === 2 ? 0 : Math.PI);
    const fx = Math.sin(phase) * 0.028 - dragSway * 0.035;
    const fy = ORION_LEGS[i].sy * 0.052;
    const fz = -0.158 + Math.cos(phase) * 0.014;
    const q = solveOrionLegIk(i, fx, fy, fz);
    mjData.qpos[jointQposIdx[i * 3 + 0]] = q[0];
    mjData.qpos[jointQposIdx[i * 3 + 1]] = q[1];
    mjData.qpos[jointQposIdx[i * 3 + 2]] = q[2];
    mjData.ctrl[i * 3 + 0] = q[0];
    mjData.ctrl[i * 3 + 1] = q[1];
    mjData.ctrl[i * 3 + 2] = q[2];
  }
  mujoco.mj_forward(mjModel, mjData);
}

export function stepOrionIk(
  deltaSec: number,
  pausedForAirborne = false,
  dragSway = 0
): OrionPhysicsFrame | null {
  if (!engineReady || !mjModel || !mjData) return null;

  const dt = Math.min(0.04, Math.max(0.0005, deltaSec));
  lidarSpinPhase = (lidarSpinPhase + dt * (activeSkill === 'stand' ? 4.5 : 8.5)) % (Math.PI * 2);

  if (pausedForAirborne) {
    updateAirbornePose(dt, dragSway);
  } else {
    simAccumSec = Math.min(CONTROL_DT * 2, simAccumSec + dt);
    while (simAccumSec >= CONTROL_DT) {
      simAccumSec -= CONTROL_DT;
      runControlCycle();
    }
  }

  const dxForward = accumForwardMeters;
  const dyLateral = accumLateralMeters;
  accumForwardMeters = 0;
  accumLateralMeters = 0;

  const [centerX, centerY] = getCurrentWorldCenter();
  const rootZ = mjData.qpos[chassisQposAdr + 2];

  return {
    rootXMj: centerX,
    rootYMj: centerY,
    rootZMj: rootZ,
    rootYawMj: getChassisYaw(),
    dxForwardMeters: dxForward,
    dyLateralMeters: dyLateral,
    activeSkill,
    isStandingUpright: isStandingUprightInternal(),
    isFallenOrRecovering: isOrionFallenOrRecovering(),
    lidarSpinPhase,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    chassisBodyId,
    lidarBodyId,
  };
}
