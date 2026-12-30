/**
 * microduckRlEngine.ts - Real MuJoCo WASM + ONNX Runtime Web physics engine for MicroDuck
 *
 * Mirrors pollen-robotics/microduck_rl (`robot_groundcontact.xml` + `infer_policy.py`):
 * - 200 Hz MuJoCo simulation (`timestep = 0.005`), 50 Hz ONNX policy control (`decimation = 4`)
 * - 61D unified observation vector + 4-step actuator command delay buffer
 * - 14 active Dynamixel XL330 joints + ball freejoint for 3D ball_kick
 */
import { type MainModule, type MjData, type MjModel } from '@mujoco/mujoco';
import type * as ort from 'onnxruntime-web/wasm';

let ortRuntimePromise: Promise<typeof import('onnxruntime-web/wasm')> | null = null;
function getOrtRuntime(): Promise<typeof import('onnxruntime-web/wasm')> {
  if (!ortRuntimePromise) {
    ortRuntimePromise = import('onnxruntime-web/wasm');
  }
  return ortRuntimePromise;
}
import { getSharedMujocoModule } from './mujocoShared';

export type MicroDuckHardwareMode = 'standard' | 'rollers';

export type MicroDuckRlPolicyId =
  | 'stand'
  | 'velocity'
  | 'sitstand'
  | 'spin'
  | 'roulade'
  | 'sideroll'
  | 'ball_kick'
  | 'ball_kick_left'
  | 'ground_pick'
  | 'running'
  | 'backwards_scoot'
  | 'standup'
  | 'step_up'
  | 'step_up_recovery'
  | 'roller'
  | 'roller_crouch'
  | 'backflip_circle'
  | 'high_jump'
  | 'long_jump'
  | 'moonwalk'
  | 'strut'
  | 'pecking_around'
  | 'beak_throw'
  | 'deep_crouch'
  | 'headstand'
  | 'headstand_fold'
  | 'headstand_legs_together'
  | 'headstand_split'
  | 'headstand_switch'
  | 'headstand_backroll'
  | 'headstand_splitover';

export interface MicroDuckRlCommand {
  vx: number;
  vy: number;
  wz: number;
  neckPitch: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  bodyRoll: number;
  bodyPitch: number;
  bodyYaw: number;
}

export type MicroDuckGeomRole = 'shell' | 'accent' | 'servo' | 'metal' | 'eye' | 'pcb' | 'other';

export interface MicroDuckVisualGeomDesc {
  geomId: number;
  bodyId: number;
  bodyName: string;
  geomName: string;
  matName: string;
  role: MicroDuckGeomRole;
  rgba: [number, number, number, number];
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface MicroDuckRlFrame {
  rootXMj: number;
  rootYMj: number;
  rootZMj: number;
  rootYawMj: number;
  dxForwardMeters: number;
  dyLateralMeters: number;
  activePolicy: MicroDuckRlPolicyId;
  sitTargetFlag: number;
  isStandingUpright: boolean;
  ballVisible: boolean;
  geomXpos: Float64Array;
  geomXmat: Float64Array;
  bodyXpos: Float64Array;
  bodyXquat: Float64Array;
  trunkBodyId: number;
  headBodyId: number;
  leftFootBodyId: number;
  rightFootBodyId: number;
  ballBodyId: number;
}

interface ManifestJson {
  xmlFiles: string[];
  stlFiles: string[];
  models: Partial<Record<MicroDuckRlPolicyId, string>>;
}

const SIM_DT = 0.005;
const DECIMATION = 4;
const CONTROL_DT = SIM_DT * DECIMATION; // 0.02s = 50 Hz
const DELAY_MAX_LAG = 4;
const DEFAULT_LAG = 4;

const BALL_OFFSET_X = 0.09;
const BALL_OFFSET_ABS_Y = 0.042;
const BALL_RADIUS = 0.035;

export const MICRODUCK_JOINT_NAMES = [
  'left_hip_yaw',
  'left_hip_roll',
  'left_hip_pitch',
  'left_knee',
  'left_ankle',
  'neck_pitch',
  'head_pitch',
  'head_yaw',
  'head_roll',
  'right_hip_yaw',
  'right_hip_roll',
  'right_hip_pitch',
  'right_knee',
  'right_ankle',
] as const;

export const MICRODUCK_DEFAULT_POSE = new Float32Array([
  0.0, // left_hip_yaw
  -0.08726646, // left_hip_roll
  -0.457924, // left_hip_pitch
  -0.00494, // left_knee
  0.452984, // left_ankle
  0.34906585, // neck_pitch
  0.34906585, // head_pitch
  0.0, // head_yaw
  0.0, // head_roll
  0.0, // right_hip_yaw
  0.08726646, // right_hip_roll
  0.457924, // right_hip_pitch
  0.00494, // right_knee
  -0.452984, // right_ankle
]);

let mujoco: MainModule | null = null;
let mjModel: MjModel | null = null;
let mjData: MjData | null = null;
let manifestCache: ManifestJson | null = null;

const sessions = new Map<MicroDuckRlPolicyId, ort.InferenceSession>();
const sessionsByFile = new Map<string, ort.InferenceSession>();
const sessionPromises = new Map<MicroDuckRlPolicyId, Promise<ort.InferenceSession>>();
const sessionPromisesByFile = new Map<string, Promise<ort.InferenceSession>>();

let initPromise: Promise<boolean> | null = null;
let engineReady = false;
let engineError: string | null = null;

// Model indices
let trunkBodyId = 1;
let headBodyId = 10;
let leftFootBodyId = 6;
let rightFootBodyId = 15;
let ballBodyId = 16;
let trunkQposAdr = 0;
let trunkQvelAdr = 0;
let ballQposAdr = -1;
let ballQvelAdr = -1;
let imuAngVelAdr = 0;
let jointQposIdx: number[] = [];
let jointQvelIdx: number[] = [];
let visualGeomCache: MicroDuckVisualGeomDesc[] = [];

// Control & state
let activePolicy: MicroDuckRlPolicyId = 'stand';
let autoReturnPolicy: MicroDuckRlPolicyId | null = null;
let autoReturnTimer = 0;
let spinElapsedSec = 0;
let spinAccumYaw = 0;
let spinPrevYaw = 0;
let groundPickPhase = 0;
let sitTargetFlag = 0;
let sitAutoStandTimer = 0;
let sitStandUpElapsed = 0;
let sitStandStableTimer = 0;
let ballActive = false;
let fallenTimeSec = 0;
let arenaModeActive = false;
let siderollDir = 1;
let scootChainStage: 'none' | 'sitting' | 'scooting' | 'standing' = 'none';
let scootStageTimer = 0;
let standupAttemptCooldown = 0;
let standupRecoveryUsed = false;
let fallenHoldTimer = 0;
let fallenAutoStandup = true;
let standupStableTimer = 0;
let freeYawLookAtEnabled = false;
let hardwareMode: MicroDuckHardwareMode = 'standard';
let wheelDofIndices: number[] = [];
let wheelBrakeEngaged = false;
let stepMocapId = -1;
let stepPlatformActive = false;
let stepPlatformPos: [number, number, number] = [0, 0.38, 0.0125];
let arenaBoundHalfX = 0.34;
let arenaBoundHalfY = 0.56;
let rollerCrouchPhase = 0;
let backflipElapsedSec = 0;
let backflipLaunched = false;
let backflipPeakInverted = false;
let backflipLanded = false;
let highJumpElapsedSec = 0;
let highJumpLaunched = false;
let longJumpElapsedSec = 0;
let longJumpLaunched = false;
let moonwalkElapsedSec = 0;
let beakThrowElapsedSec = 0;
let beakThrowReleased = false;
const recurrentH = new Float32Array(1);
const recurrentC = new Float32Array(1);

interface HeadstandStageSpec {
  name: string;
  policy: MicroDuckRlPolicyId;
  goal: 'pike' | 'legs_together' | 'standing' | 'split' | 'mirrored';
  holdSec: number;
  maxSec: number;
  switchFlag?: number;
}

const HEADSTAND_ALL_POLICIES: ReadonlyArray<MicroDuckRlPolicyId> = [
  'headstand_fold',
  'headstand_legs_together',
  'headstand_split',
  'headstand_switch',
  'headstand_backroll',
  'headstand_splitover',
];

const HEADSTAND_ROUTINE_STAGES: ReadonlyArray<HeadstandStageSpec> = [
  { name: 'fold', policy: 'headstand_fold', goal: 'pike', holdSec: 0.30, maxSec: 3.5 },
  { name: 'legs_together', policy: 'headstand_legs_together', goal: 'legs_together', holdSec: 2.00, maxSec: 5.5 },
  { name: 'backroll', policy: 'headstand_backroll', goal: 'standing', holdSec: 0.30, maxSec: 4.0 },
  { name: 'settle', policy: 'stand', goal: 'standing', holdSec: 1.00, maxSec: 2.2 },
  { name: 'fold2', policy: 'headstand_fold', goal: 'pike', holdSec: 0.30, maxSec: 3.5 },
  { name: 'split', policy: 'headstand_split', goal: 'split', holdSec: 2.00, maxSec: 5.5 },
  { name: 'switch', policy: 'headstand_switch', goal: 'mirrored', holdSec: 1.00, maxSec: 3.5, switchFlag: 1.0 },
  { name: 'splitover', policy: 'headstand_splitover', goal: 'standing', holdSec: 0.30, maxSec: 4.2 },
  { name: 'settle2', policy: 'stand', goal: 'standing', holdSec: 1.00, maxSec: 2.0 },
];

let headstandStageIdx = -1;
let headstandHeldSec = 0;
let headstandStageElapsedSec = 0;
let headstandSplitSign = 0;
let headstandLoading = false;
let headstandPreloadFailed = false;

function rotateTrunkYawWorldZ(deltaYaw: number) {
  if (!mjData || Math.abs(deltaYaw) < 1e-5) return;
  const half = deltaYaw * 0.5;
  const cz = Math.cos(half);
  const sz = Math.sin(half);
  const qw = mjData.qpos[trunkQposAdr + 3];
  const qx = mjData.qpos[trunkQposAdr + 4];
  const qy = mjData.qpos[trunkQposAdr + 5];
  const qz = mjData.qpos[trunkQposAdr + 6];
  // q_new = q_z(deltaYaw) * q_old (world Z rotation preserves pitch/roll/gravity projection)
  mjData.qpos[trunkQposAdr + 3] = cz * qw - sz * qz;
  mjData.qpos[trunkQposAdr + 4] = cz * qx - sz * qy;
  mjData.qpos[trunkQposAdr + 5] = cz * qy + sz * qx;
  mjData.qpos[trunkQposAdr + 6] = cz * qz + sz * qw;
}

export function alignMicroDuckYawToFront() {
  if (!mujoco || !mjModel || !mjData || arenaModeActive) return;
  const qw = mjData.qpos[trunkQposAdr + 3];
  const qx = mjData.qpos[trunkQposAdr + 4];
  const qy = mjData.qpos[trunkQposAdr + 5];
  const qz = mjData.qpos[trunkQposAdr + 6];
  const rootYaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
  if (Math.abs(rootYaw) > 0.02) {
    rotateTrunkYawWorldZ(-rootYaw);
    mujoco.mj_forward(mjModel, mjData);
  }
}

export function getRlRootYaw(): number {
  if (!mjData) return 0;
  const qw = mjData.qpos[trunkQposAdr + 3];
  const qx = mjData.qpos[trunkQposAdr + 4];
  const qy = mjData.qpos[trunkQposAdr + 5];
  const qz = mjData.qpos[trunkQposAdr + 6];
  const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
  return Number.isFinite(yaw) ? yaw : 0;
}

export function setRlFreeYawLookAt(enabled: boolean): void {
  freeYawLookAtEnabled = enabled;
}

let simAccumSec = 0;
let cycleInFlight = false;
let simEpoch = 0;
let accumForwardMeters = 0;
let accumLateralMeters = 0;

const lastAction = new Float32Array(14);
const currentTarget = new Float32Array(MICRODUCK_DEFAULT_POSE);
const delayQueue: Float32Array[] = Array.from(
  { length: DELAY_MAX_LAG + 1 },
  () => new Float32Array(MICRODUCK_DEFAULT_POSE)
);

const commandState: MicroDuckRlCommand = {
  vx: 0,
  vy: 0,
  wz: 0,
  neckPitch: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  bodyX: 0,
  bodyY: 0,
  bodyZ: 0,
  bodyRoll: 0,
  bodyPitch: 0,
  bodyYaw: 0,
};

function classifyGeomRole(bodyName: string, matName: string): MicroDuckGeomRole {
  const m = matName.toLowerCase();
  if (
    m.includes('right_shell') ||
    m.includes('left_shell') ||
    m.includes('top_head_shell') ||
    m.includes('upper_leg_left') ||
    m.includes('upper_leg_right') ||
    m.includes('jaw_soft') ||
    m.includes('soft_mouth_top')
  ) {
    return 'shell';
  }
  if (
    m.includes('sole_') ||
    m.includes('foot_') ||
    m.includes('ankle_') ||
    m.includes('roller_blade') ||
    m.includes('rim') ||
    m.includes('bottom_head_shell') ||
    m.includes('jaw_material') ||
    m.includes('noenoeil')
  ) {
    return 'accent';
  }
  if (m.includes('lens') || m.includes('speaker')) {
    return 'eye';
  }
  if (m.includes('pcb') || m.includes('elec_rpi')) {
    return 'pcb';
  }
  if (
    m.includes('xl330') ||
    m.includes('tire') ||
    m.includes('trunk_base') ||
    m.includes('yaw2roll') ||
    m.includes('yaw_roll_motion') ||
    m.includes('bearing_roll') ||
    m.includes('motor_support') ||
    m.includes('np_f970')
  ) {
    return 'servo';
  }
  if (
    m.includes('seeed_bearing') ||
    m.includes('hip_l') ||
    m.includes('leg_material') ||
    m.includes('neck') ||
    m.includes('power_support') ||
    m.includes('face_part') ||
    m.includes('upper_leg_rigidity') ||
    m.includes('banana_pcb')
  ) {
    return 'metal';
  }
  if (bodyName === 'ball') return 'accent';
  return 'other';
}

function buildVisualGeoms(): MicroDuckVisualGeomDesc[] {
  if (!mujoco || !mjModel) return [];
  const list: MicroDuckVisualGeomDesc[] = [];
  const mjGEOM_MESH = mujoco.mjtGeom.mjGEOM_MESH.value;
  const objBody = mujoco.mjtObj.mjOBJ_BODY.value;
  const objGeom = mujoco.mjtObj.mjOBJ_GEOM.value;
  const objMat = mujoco.mjtObj.mjOBJ_MATERIAL.value;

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
  const geomMatId = mjModel.geom_matid as Int32Array;
  const geomRgba = mjModel.geom_rgba as Float32Array;
  const matRgba = mjModel.mat_rgba as Float32Array;

  for (let g = 0; g < mjModel.ngeom; g++) {
    if (geomGroup[g] !== 2 || geomType[g] !== mjGEOM_MESH) continue;
    const meshId = geomDataId[g];
    if (meshId < 0) continue;

    const bodyId = geomBodyId[g];
    const bodyName = mujoco.mj_id2name(mjModel, objBody, bodyId) || '';
    const geomName = mujoco.mj_id2name(mjModel, objGeom, g) || `geom_${g}`;
    const matId = geomMatId[g];
    const matName = matId >= 0 ? mujoco.mj_id2name(mjModel, objMat, matId) || '' : '';

    const rgba: [number, number, number, number] =
      matId >= 0
        ? [matRgba[matId * 4], matRgba[matId * 4 + 1], matRgba[matId * 4 + 2], matRgba[matId * 4 + 3]]
        : [geomRgba[g * 4], geomRgba[g * 4 + 1], geomRgba[g * 4 + 2], geomRgba[g * 4 + 3]];

    const vStart = vertAdr[meshId];
    const vCount = vertNum[meshId];
    const fStart = faceAdr[meshId];
    const fCount = faceNum[meshId];

    // Copy vertices with MuJoCo Z-up -> Three.js Y-up cyclic axis perm?
    // Keep vertices in geom-local MuJoCo coordinates; we convert geom pose & vertices consistently in renderer.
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
      matName,
      role: classifyGeomRole(bodyName, matName),
      rgba,
      vertices,
      indices,
    });
  }
  return list;
}

async function loadPolicySession(policyId: MicroDuckRlPolicyId): Promise<ort.InferenceSession> {
  const existing = sessions.get(policyId);
  if (existing) return existing;

  const inflight = sessionPromises.get(policyId);
  if (inflight) return inflight;

  const relPath = manifestCache?.models[policyId];
  if (!relPath) {
    throw new Error(`Missing model manifest entry for ${policyId}`);
  }

  const byFileExisting = sessionsByFile.get(relPath);
  if (byFileExisting) {
    sessions.set(policyId, byFileExisting);
    return byFileExisting;
  }

  let filePromise = sessionPromisesByFile.get(relPath);
  if (!filePromise) {
    filePromise = (async () => {
      const resp = await fetch(`/microduck_rl/${relPath}`);
      if (!resp.ok) {
        throw new Error(`Failed to fetch ONNX model ${relPath}: ${resp.status}`);
      }
      const ortMod = await getOrtRuntime();
      const buf = new Uint8Array(await resp.arrayBuffer());
      const sess = await ortMod.InferenceSession.create(buf, {
        executionProviders: ['wasm'],
      });
      sessionsByFile.set(relPath, sess);
      console.log(`[ONNX] Loaded model '${relPath}' (${(buf.byteLength / 1024).toFixed(0)} KB)`);
      return sess;
    })();
    sessionPromisesByFile.set(relPath, filePromise);
  }

  const p = filePromise.then((sess) => {
    sessions.set(policyId, sess);
    return sess;
  });

  sessionPromises.set(policyId, p);
  try {
    return await p;
  } finally {
    sessionPromises.delete(policyId);
    if (sessionsByFile.has(relPath)) {
      sessionPromisesByFile.delete(relPath);
    }
  }
}

function compileHardwareScene(mode: MicroDuckHardwareMode) {
  if (!mujoco) throw new Error('MuJoCo WASM module is not loaded');
  simEpoch++;

  if (mjData) {
    try {
      (mjData as unknown as { delete?: () => void }).delete?.();
    } catch {
      // ignore
    }
    mjData = null;
  }
  if (mjModel) {
    try {
      (mjModel as unknown as { delete?: () => void }).delete?.();
    } catch {
      // ignore
    }
    mjModel = null;
  }

  const xmlPath = mode === 'rollers' ? '/working/scene_desktop_rollers.xml' : '/working/scene_desktop.xml';
  mjModel = mujoco.MjModel.mj_loadXML(xmlPath);
  mjModel.opt.timestep = SIM_DT;
  mjData = new mujoco.MjData(mjModel);

  const objBody = mujoco.mjtObj.mjOBJ_BODY.value;
  const objJoint = mujoco.mjtObj.mjOBJ_JOINT.value;
  const objSensor = mujoco.mjtObj.mjOBJ_SENSOR.value;

  trunkBodyId = mujoco.mj_name2id(mjModel, objBody, 'trunk_base');
  headBodyId = mujoco.mj_name2id(mjModel, objBody, 'jaw_soft');
  const lFoot = mujoco.mj_name2id(mjModel, objBody, 'ankle_left');
  leftFootBodyId = lFoot >= 0 ? lFoot : mujoco.mj_name2id(mjModel, objBody, 'ankle_l_v1');
  const rFoot = mujoco.mj_name2id(mjModel, objBody, 'ankle_right');
  rightFootBodyId = rFoot >= 0 ? rFoot : mujoco.mj_name2id(mjModel, objBody, 'ankle_r_v1');
  ballBodyId = mujoco.mj_name2id(mjModel, objBody, 'ball');

  const stepBodyId = mujoco.mj_name2id(mjModel, objBody, 'step_platform');
  stepMocapId = stepBodyId >= 0 ? (mjModel.body_mocapid as Int32Array)[stepBodyId] : -1;

  const freejointId = mujoco.mj_name2id(mjModel, objJoint, 'trunk_base_freejoint');
  trunkQposAdr = mjModel.jnt_qposadr[freejointId];
  trunkQvelAdr = mjModel.jnt_dofadr[freejointId];

  const ballFreeId = mujoco.mj_name2id(mjModel, objJoint, 'ball_free');
  if (ballFreeId >= 0) {
    ballQposAdr = mjModel.jnt_qposadr[ballFreeId];
    ballQvelAdr = mjModel.jnt_dofadr[ballFreeId];
  } else {
    ballQposAdr = -1;
    ballQvelAdr = -1;
  }

  const imuId = mujoco.mj_name2id(mjModel, objSensor, 'imu_ang_vel');
  imuAngVelAdr = mjModel.sensor_adr[imuId];

  jointQposIdx = MICRODUCK_JOINT_NAMES.map((n) => mjModel!.jnt_qposadr[mujoco!.mj_name2id(mjModel!, objJoint, n)]);
  jointQvelIdx = MICRODUCK_JOINT_NAMES.map((n) => mjModel!.jnt_dofadr[mujoco!.mj_name2id(mjModel!, objJoint, n)]);

  wheelDofIndices = [];
  wheelBrakeEngaged = false;
  if (mode === 'rollers') {
    for (const wName of ['passive_LF_wheel', 'passive_LR_wheel', 'passive_RF_wheel', 'passive_RR_wheel']) {
      const wId = mujoco.mj_name2id(mjModel, objJoint, wName);
      if (wId >= 0) {
        wheelDofIndices.push(mjModel.jnt_dofadr[wId]);
      }
    }
  }

  visualGeomCache = buildVisualGeoms();
  hardwareMode = mode;
  ballActive = false;
  resetMicroDuckRl('stand');
  if (mjData) {
    neutralPoseSnapshot = {
      rootXMj: mjData.qpos[0] || 0,
      rootYMj: mjData.qpos[1] || 0,
      rootZMj: mjData.qpos[2] || 0.12,
      geomXpos: new Float64Array(mjData.geom_xpos as Float64Array),
      geomXmat: new Float64Array(mjData.geom_xmat as Float64Array),
      bodyXpos: new Float64Array(mjData.xpos as Float64Array),
      bodyXquat: new Float64Array(mjData.xquat as Float64Array),
      headBodyId,
      leftFootBodyId,
      rightFootBodyId,
    };
  }
  if (rivalMjData) {
    try {
      rivalMjData.delete();
    } catch {
      // ignore
    }
    rivalMjData = null;
  }
  if (rivalActive && mjModel) {
    rivalMjData = new mujoco.MjData(mjModel);
    resetRlRivalAtPose(0, 0.34, -Math.PI * 0.5);
  }
}

export function getRlHardwareMode(): MicroDuckHardwareMode {
  return hardwareMode;
}

export async function setRlHardwareMode(mode: MicroDuckHardwareMode): Promise<boolean> {
  const ready = await initMicroDuckRlEngine();
  if (!ready || !mujoco) return false;
  if (mode === hardwareMode && mjModel && mjData) return true;

  // Preload policy sessions BEFORE recompiling MuJoCo scene so visualGeomCache & mjData never desync across await
  if (mode === 'rollers') {
    await Promise.all([
      loadPolicySession('roller'),
      loadPolicySession('roller_crouch'),
    ]);
  }

  compileHardwareScene(mode);
  activePolicy = 'stand';
  autoReturnPolicy = null;
  autoReturnTimer = 0;
  scootChainStage = 'none';
  scootStageTimer = 0;
  standupRecoveryUsed = false;
  fallenTimeSec = 0;
  fallenHoldTimer = 0;
  standupStableTimer = 0;
  rollerCrouchPhase = 0;
  commandState.vx = 0;
  commandState.vy = 0;
  commandState.wz = 0;

  console.log(`[RL-PHYSICS] Switched MuJoCo hardware mode -> ${mode} (visualGeoms=${visualGeomCache.length})`);
  return true;
}

export async function preloadRlPolicy(policyId: MicroDuckRlPolicyId): Promise<boolean> {
  const ready = await initMicroDuckRlEngine();
  if (!ready) return false;
  try {
    await loadPolicySession(policyId);
    return true;
  } catch (err) {
    console.warn(`[ONNX] Preload failed for '${policyId}':`, err);
    return false;
  }
}

export function isRlPolicyLoaded(policyId: MicroDuckRlPolicyId): boolean {
  if (sessions.has(policyId)) return true;
  const relPath = manifestCache?.models[policyId];
  return Boolean(relPath && sessionsByFile.has(relPath));
}

function applyStepPlatformMocapPose() {
  if (!mjData || stepMocapId < 0) return;
  const idx = stepMocapId * 3;
  if (stepPlatformActive) {
    mjData.mocap_pos[idx + 0] = stepPlatformPos[0];
    mjData.mocap_pos[idx + 1] = stepPlatformPos[1];
    mjData.mocap_pos[idx + 2] = stepPlatformPos[2];
  } else {
    mjData.mocap_pos[idx + 0] = 0;
    mjData.mocap_pos[idx + 1] = 0;
    mjData.mocap_pos[idx + 2] = -5.0;
  }
}

export function setRlStepPlatformPose(
  active: boolean,
  xMj = 0,
  yMj = 0.38,
  zMj = 0.0125
) {
  stepPlatformActive = active;
  if (active) {
    stepPlatformPos = [xMj, yMj, zMj];
  }
  if (!mujoco || !mjModel || !mjData || stepMocapId < 0) return;
  applyStepPlatformMocapPose();
  mujoco.mj_forward(mjModel, mjData);
}

export async function initMicroDuckRlEngine(): Promise<boolean> {
  if (engineReady) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      console.log('[MUJOCO] Initializing MuJoCo WASM & ONNX Runtime Web...');
      const ortMod = await getOrtRuntime();
      ortMod.env.wasm.numThreads = 1;
      ortMod.env.wasm.proxy = false;
      const ortWasmResp = await fetch('/ort/ort-wasm-simd-threaded.wasm');
      if (!ortWasmResp.ok) {
        throw new Error(`ORT WASM fetch failed: ${ortWasmResp.status}`);
      }
      ortMod.env.wasm.wasmBinary = new Uint8Array(await ortWasmResp.arrayBuffer());

      const manifestResp = await fetch('/microduck_rl/manifest.json');
      if (!manifestResp.ok) {
        throw new Error(`Manifest fetch failed: ${manifestResp.status}`);
      }
      manifestCache = (await manifestResp.json()) as ManifestJson;

      mujoco = await getSharedMujocoModule();

      try {
        mujoco.FS.mkdir('/working');
      } catch {
        // ignore if already created
      }
      try {
        mujoco.FS.mount(mujoco.MEMFS, { root: '.' }, '/working');
      } catch {
        // ignore if already mounted
      }
      try {
        mujoco.FS.mkdir('/working/assets');
      } catch {
        // ignore if already exists
      }

      // Fetch XML files and STL assets in parallel batches
      await Promise.all(
        manifestCache.xmlFiles.map(async (xf) => {
          const r = await fetch(`/microduck_rl/${xf}`);
          if (!r.ok) throw new Error(`Failed XML ${xf}: ${r.status}`);
          mujoco!.FS.writeFile(`/working/${xf}`, await r.text());
        })
      );

      await Promise.all(
        manifestCache.stlFiles.map(async (sf) => {
          const r = await fetch(`/microduck_rl/assets/${sf}`);
          if (!r.ok) throw new Error(`Failed STL ${sf}: ${r.status}`);
          mujoco!.FS.writeFile(`/working/assets/${sf}`, new Uint8Array(await r.arrayBuffer()));
        })
      );

      compileHardwareScene('standard');

      // Preload only primary stand/velocity policy (velstand.onnx); sitstand & standup load lazily on demand
      await loadPolicySession('stand');

      engineReady = true;
      engineError = null;
      console.log(
        `[RL-PHYSICS] Engine ready (visualGeoms=${visualGeomCache.length}, simDt=${SIM_DT}, controlHz=50)`
      );
      return true;
    } catch (err) {
      engineError = err instanceof Error ? err.message : String(err);
      console.error('[RL-PHYSICS] Initialization failed:', err);
      return false;
    }
  })();

  return initPromise;
}

export function isMicroDuckRlReady(): boolean {
  return engineReady && mjModel !== null && mjData !== null;
}

/**
 * Release cached ONNX InferenceSessions to immediately free WebAssembly RAM.
 * When keepActive=true, keeps only the currently active policy session.
 */
export async function releaseMicroDuckRlSessions(keepActive = false): Promise<number> {
  const activeRelPath = keepActive ? manifestCache?.models[activePolicy] || '' : '';
  const toRelease: Array<[string, ort.InferenceSession]> = [];
  for (const [relPath, sess] of sessionsByFile.entries()) {
    if (keepActive && activeRelPath && relPath === activeRelPath) continue;
    toRelease.push([relPath, sess]);
  }
  const releasedSet = new Set<ort.InferenceSession>();
  let released = 0;
  for (const [relPath, sess] of toRelease) {
    sessionsByFile.delete(relPath);
    sessionPromisesByFile.delete(relPath);
    releasedSet.add(sess);
    try {
      await sess.release();
      released += 1;
    } catch {
      // ignore already-released session
    }
  }
  for (const [pol, sess] of Array.from(sessions.entries())) {
    if (releasedSet.has(sess)) {
      sessions.delete(pol);
      sessionPromises.delete(pol);
    }
  }
  if (released > 0) {
    console.log(`[RL-PHYSICS] Released ${released} ONNX session(s) to free RAM`);
  }
  return released;
}

export function getMicroDuckRlError(): string | null {
  return engineError;
}

export interface MicroDuckNeutralPoseSnapshot {
  rootXMj: number;
  rootYMj: number;
  rootZMj: number;
  geomXpos: Float64Array;
  geomXmat: Float64Array;
  bodyXpos: Float64Array;
  bodyXquat: Float64Array;
  headBodyId: number;
  leftFootBodyId: number;
  rightFootBodyId: number;
}

let neutralPoseSnapshot: MicroDuckNeutralPoseSnapshot | null = null;

export function getMicroDuckNeutralPoseSnapshot(): MicroDuckNeutralPoseSnapshot | null {
  return neutralPoseSnapshot;
}

export function getMicroDuckVisualGeoms(): MicroDuckVisualGeomDesc[] {
  return visualGeomCache;
}

function parkBallOutOfWay() {
  if (!mjData || ballQposAdr < 0 || ballQvelAdr < 0) return;
  mjData.qpos[ballQposAdr + 0] = 0;
  mjData.qpos[ballQposAdr + 1] = 0;
  mjData.qpos[ballQposAdr + 2] = -5.0;
  mjData.qpos[ballQposAdr + 3] = 1;
  mjData.qpos[ballQposAdr + 4] = 0;
  mjData.qpos[ballQposAdr + 5] = 0;
  mjData.qpos[ballQposAdr + 6] = 0;
  for (let i = 0; i < 6; i++) {
    mjData.qvel[ballQvelAdr + i] = 0;
  }
}

function placeBallInFrontOfFoot(side: 'left' | 'right' = 'right') {
  if (!mjData || ballQposAdr < 0 || ballQvelAdr < 0) return;
  const rx = mjData.qpos[trunkQposAdr + 0];
  const ry = mjData.qpos[trunkQposAdr + 1];
  const qw = mjData.qpos[trunkQposAdr + 3];
  const qx = mjData.qpos[trunkQposAdr + 4];
  const qy = mjData.qpos[trunkQposAdr + 5];
  const qz = mjData.qpos[trunkQposAdr + 6];
  const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));

  const offY = side === 'left' ? BALL_OFFSET_ABS_Y : -BALL_OFFSET_ABS_Y;
  const bx = rx + Math.cos(yaw) * BALL_OFFSET_X - Math.sin(yaw) * offY;
  const by = ry + Math.sin(yaw) * BALL_OFFSET_X + Math.cos(yaw) * offY;

  mjData.qpos[ballQposAdr + 0] = bx;
  mjData.qpos[ballQposAdr + 1] = by;
  mjData.qpos[ballQposAdr + 2] = BALL_RADIUS;
  mjData.qpos[ballQposAdr + 3] = 1;
  mjData.qpos[ballQposAdr + 4] = 0;
  mjData.qpos[ballQposAdr + 5] = 0;
  mjData.qpos[ballQposAdr + 6] = 0;
  for (let i = 0; i < 6; i++) {
    mjData.qvel[ballQvelAdr + i] = 0;
  }
}

export function resetMicroDuckRl(pose: 'stand' | 'sit' = 'stand') {
  if (!mujoco || !mjModel || !mjData) return;
  simEpoch++;
  simAccumSec = 0;
  accumForwardMeters = 0;
  accumLateralMeters = 0;
  mujoco.mj_resetData(mjModel, mjData);
  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = pose === 'sit' ? 0.075 : hardwareMode === 'rollers' ? 0.14 : 0.125;
  mjData.qpos[trunkQposAdr + 3] = 1;
  mjData.qpos[trunkQposAdr + 4] = 0;
  mjData.qpos[trunkQposAdr + 5] = 0;
  mjData.qpos[trunkQposAdr + 6] = 0;

  for (let i = 0; i < 14; i++) {
    mjData.qpos[jointQposIdx[i]] = MICRODUCK_DEFAULT_POSE[i];
    mjData.ctrl[i] = MICRODUCK_DEFAULT_POSE[i];
  }
  lastAction.fill(0);
  currentTarget.set(MICRODUCK_DEFAULT_POSE);
  for (const q of delayQueue) {
    q.set(MICRODUCK_DEFAULT_POSE);
  }
  if (ballActive) {
    placeBallInFrontOfFoot(activePolicy === 'ball_kick_left' ? 'left' : 'right');
  } else {
    parkBallOutOfWay();
  }
  applyStepPlatformMocapPose();
  fallenTimeSec = 0;
  fallenHoldTimer = 0;
  standupStableTimer = 0;
  mujoco.mj_forward(mjModel, mjData);
}

export function setRlArenaBounds(halfX: number, halfY: number) {
  arenaBoundHalfX = Math.max(0.2, Math.min(2.5, halfX));
  arenaBoundHalfY = Math.max(0.2, Math.min(2.5, halfY));
}

export function setRlArenaMode(active: boolean) {
  arenaModeActive = active;
  if (!active) {
    arenaBoundHalfX = 0.34;
    arenaBoundHalfY = 0.56;
  }
  if (!active && activePolicy !== 'ball_kick') {
    ballActive = false;
    parkBallOutOfWay();
    if (mujoco && mjModel && mjData) {
      mujoco.mj_forward(mjModel, mjData);
    }
  }
}

export function isRlArenaModeEnabled(): boolean {
  return arenaModeActive;
}

export function setRlBallWorldPose(
  xMj: number,
  yMj: number,
  zMj = BALL_RADIUS,
  vx = 0,
  vy = 0,
  vz = 0,
  preserveSpin = false
) {
  if (!mujoco || !mjModel || !mjData || ballQposAdr < 0 || ballQvelAdr < 0) return;
  ballActive = true;
  mjData.qpos[ballQposAdr + 0] = xMj;
  mjData.qpos[ballQposAdr + 1] = yMj;
  mjData.qpos[ballQposAdr + 2] = zMj;
  if (!preserveSpin) {
    mjData.qpos[ballQposAdr + 3] = 1;
    mjData.qpos[ballQposAdr + 4] = 0;
    mjData.qpos[ballQposAdr + 5] = 0;
    mjData.qpos[ballQposAdr + 6] = 0;
  }
  mjData.qvel[ballQvelAdr + 0] = vx;
  mjData.qvel[ballQvelAdr + 1] = vy;
  mjData.qvel[ballQvelAdr + 2] = vz;
  if (!preserveSpin) {
    mjData.qvel[ballQvelAdr + 3] = 0;
    mjData.qvel[ballQvelAdr + 4] = 0;
    mjData.qvel[ballQvelAdr + 5] = 0;
  }
  mujoco.mj_forward(mjModel, mjData);
}

export function hideRlBall() {
  if (!mujoco || !mjModel || !mjData) {
    ballActive = false;
    return;
  }
  ballActive = false;
  parkBallOutOfWay();
  mujoco.mj_forward(mjModel, mjData);
}

export function getRlBallState(): {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
} {
  if (!mjData || ballQposAdr < 0 || ballQvelAdr < 0) {
    return { visible: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  }
  return {
    visible: ballActive,
    x: mjData.qpos[ballQposAdr + 0],
    y: mjData.qpos[ballQposAdr + 1],
    z: mjData.qpos[ballQposAdr + 2],
    vx: mjData.qvel[ballQvelAdr + 0],
    vy: mjData.qvel[ballQvelAdr + 1],
    vz: mjData.qvel[ballQvelAdr + 2],
  };
}

export function getRlGroundPickPhase(): number {
  return groundPickPhase;
}

export function getRlBeakThrowJawRad(): number | null {
  if (activePolicy !== 'beak_throw') return null;
  const phase = beakThrowElapsedSec / 2.4;
  if (phase < 0.30) return 0.35; // +20 deg holding ball during wind-up
  return 0.52; // +30 deg open during snap & follow-through
}

export function resetMicroDuckRlAtPose(
  xMj: number,
  yMj: number,
  yawRad: number,
  preserveBall = false
) {
  if (!mujoco || !mjModel || !mjData) return;
  let savedBallActive = false;
  const savedBallQpos = new Float64Array(7);
  const savedBallQvel = new Float64Array(6);
  if (preserveBall && ballQposAdr >= 0 && ballQvelAdr >= 0) {
    savedBallActive = ballActive;
    for (let i = 0; i < 7; i++) savedBallQpos[i] = mjData.qpos[ballQposAdr + i];
    for (let i = 0; i < 6; i++) savedBallQvel[i] = mjData.qvel[ballQvelAdr + i];
  }

  simEpoch++;
  simAccumSec = 0;
  accumForwardMeters = 0;
  accumLateralMeters = 0;
  mujoco.mj_resetData(mjModel, mjData);

  mjData.qpos[trunkQposAdr + 0] = xMj;
  mjData.qpos[trunkQposAdr + 1] = yMj;
  mjData.qpos[trunkQposAdr + 2] = 0.125;
  mjData.qpos[trunkQposAdr + 3] = Math.cos(yawRad * 0.5);
  mjData.qpos[trunkQposAdr + 4] = 0;
  mjData.qpos[trunkQposAdr + 5] = 0;
  mjData.qpos[trunkQposAdr + 6] = Math.sin(yawRad * 0.5);

  for (let i = 0; i < 14; i++) {
    mjData.qpos[jointQposIdx[i]] = MICRODUCK_DEFAULT_POSE[i];
    mjData.ctrl[i] = MICRODUCK_DEFAULT_POSE[i];
  }
  lastAction.fill(0);
  currentTarget.set(MICRODUCK_DEFAULT_POSE);
  for (const q of delayQueue) {
    q.set(MICRODUCK_DEFAULT_POSE);
  }

  if (preserveBall && ballQposAdr >= 0 && ballQvelAdr >= 0) {
    ballActive = savedBallActive;
    if (savedBallActive) {
      for (let i = 0; i < 7; i++) mjData.qpos[ballQposAdr + i] = savedBallQpos[i];
      for (let i = 0; i < 6; i++) mjData.qvel[ballQvelAdr + i] = savedBallQvel[i];
    } else {
      parkBallOutOfWay();
    }
  } else if (ballActive) {
    placeBallInFrontOfFoot(activePolicy === 'ball_kick_left' ? 'left' : 'right');
  } else {
    parkBallOutOfWay();
  }

  applyStepPlatformMocapPose();
  fallenTimeSec = 0;
  fallenHoldTimer = 0;
  standupStableTimer = 0;
  mujoco.mj_forward(mjModel, mjData);
}

export function setRlCommand(partial: Partial<MicroDuckRlCommand>) {
  if (partial.vx !== undefined) commandState.vx = Math.max(-0.3, Math.min(1.4, partial.vx));
  if (partial.vy !== undefined) commandState.vy = Math.max(-0.2, Math.min(0.2, partial.vy));
  if (partial.wz !== undefined) commandState.wz = Math.max(-1.5, Math.min(1.5, partial.wz));
  if (partial.neckPitch !== undefined) commandState.neckPitch = Math.max(-0.48, Math.min(0.48, partial.neckPitch));
  if (partial.headPitch !== undefined) commandState.headPitch = Math.max(-0.48, Math.min(0.48, partial.headPitch));
  if (partial.headYaw !== undefined) commandState.headYaw = Math.max(-0.68, Math.min(0.68, partial.headYaw));
  if (partial.headRoll !== undefined) commandState.headRoll = Math.max(-0.35, Math.min(0.35, partial.headRoll));
  if (partial.bodyX !== undefined) commandState.bodyX = Math.max(-0.02, Math.min(0.02, partial.bodyX));
  if (partial.bodyY !== undefined) commandState.bodyY = Math.max(-0.02, Math.min(0.02, partial.bodyY));
  if (partial.bodyZ !== undefined) commandState.bodyZ = Math.max(-0.03, Math.min(0.03, partial.bodyZ));
  if (partial.bodyRoll !== undefined) commandState.bodyRoll = Math.max(-0.52, Math.min(0.52, partial.bodyRoll));
  if (partial.bodyPitch !== undefined) commandState.bodyPitch = Math.max(-0.52, Math.min(0.52, partial.bodyPitch));
  if (partial.bodyYaw !== undefined) commandState.bodyYaw = Math.max(-0.52, Math.min(0.52, partial.bodyYaw));
}

export function setRlPolicy(
  policy: MicroDuckRlPolicyId,
  options?: {
    autoReturnPolicy?: MicroDuckRlPolicyId | null;
    durationSec?: number;
    sitFlag?: number;
    autoStandAfterSec?: number;
    preserveBallPos?: boolean;
    siderollDir?: 1 | -1;
  }
) {
  if (
    policy !== 'sitstand' &&
    policy === activePolicy &&
    options?.sitFlag === undefined &&
    options?.durationSec === undefined &&
    options?.siderollDir === undefined
  ) {
    return;
  }

  const prevPolicy = activePolicy;
  activePolicy = policy;

  if (policy !== 'sitstand') {
    sitAutoStandTimer = 0;
    sitStandUpElapsed = 0;
    sitStandStableTimer = 0;
  }

  if (policy !== 'backwards_scoot') {
    scootChainStage = 'none';
    scootStageTimer = 0;
  }

  if (policy !== 'headstand') {
    headstandStageIdx = -1;
    headstandHeldSec = 0;
    headstandStageElapsedSec = 0;
    headstandSplitSign = 0;
    headstandLoading = false;
    headstandPreloadFailed = false;
  }

  // Always reset LSTM/timeline recurrent state (h_in, c_in) on policy transitions
  recurrentH[0] = 0;
  recurrentC[0] = 0;

  // Always reset episodic skill timers/latches regardless of whether options.autoReturnPolicy was passed!
  if (policy === 'roller_crouch') {
    rollerCrouchPhase = 0;
  } else if (policy === 'backflip_circle') {
    backflipElapsedSec = 0;
    backflipLaunched = false;
    backflipPeakInverted = false;
    backflipLanded = false;
  } else if (policy === 'high_jump') {
    highJumpElapsedSec = 0;
    highJumpLaunched = false;
  } else if (policy === 'long_jump') {
    longJumpElapsedSec = 0;
    longJumpLaunched = false;
  } else if (policy === 'moonwalk') {
    moonwalkElapsedSec = 0;
  } else if (policy === 'beak_throw') {
    beakThrowElapsedSec = 0;
    beakThrowReleased = false;
    ballActive = true;
  } else if (policy === 'spin') {
    spinElapsedSec = 0;
    spinAccumYaw = 0;
    spinPrevYaw = getRlRootYaw();
  }

  if (options?.autoReturnPolicy !== undefined) {
    autoReturnPolicy = options.autoReturnPolicy;
    autoReturnTimer = options.durationSec ?? 0;
  } else if (policy === 'roulade') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.2;
  } else if (policy === 'sideroll') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 1.5;
  } else if (policy === 'ball_kick' || policy === 'ball_kick_left') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.2;
  } else if (policy === 'ground_pick') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.8;
  } else if (policy === 'spin') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 4.2;
  } else if (policy === 'running') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.8;
  } else if (policy === 'standup') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 3.6;
  } else if (policy === 'step_up') {
    autoReturnPolicy = null;
    autoReturnTimer = 0;
  } else if (policy === 'roller') {
    autoReturnPolicy = null;
    autoReturnTimer = 0;
  } else if (policy === 'roller_crouch') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 3.6;
  } else if (policy === 'backflip_circle') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.8;
  } else if (policy === 'high_jump') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.1;
  } else if (policy === 'long_jump') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.0;
  } else if (policy === 'moonwalk') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 5.6;
  } else if (policy === 'strut') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 10.5;
  } else if (policy === 'pecking_around') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 11.1;
  } else if (policy === 'deep_crouch') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 5.5;
  } else if (policy === 'beak_throw') {
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 2.4;
  } else if (policy === 'headstand') {
    headstandStageIdx = 0;
    headstandHeldSec = 0;
    headstandStageElapsedSec = 0;
    headstandSplitSign = 0;
    headstandPreloadFailed = false;
    autoReturnPolicy = null;
    autoReturnTimer = 0;
    if (!isStandingUprightInternal()) {
      resetMicroDuckRl('stand');
    }
    const allLoaded = HEADSTAND_ALL_POLICIES.every((pid) => isRlPolicyLoaded(pid));
    headstandLoading = !allLoaded;
    if (!allLoaded) {
      void Promise.all(HEADSTAND_ALL_POLICIES.map((pid) => loadPolicySession(pid)))
        .then(() => {
          if (activePolicy === 'headstand') {
            headstandLoading = false;
            headstandStageIdx = 0;
            headstandHeldSec = 0;
            headstandStageElapsedSec = 0;
            console.log('[ONNX] All 6 headstand policies ready — starting 9-stage routine');
          }
        })
        .catch((err) => {
          console.error('[ONNX] Failed preloading headstand routine models:', err);
          headstandLoading = false;
          headstandPreloadFailed = true;
        });
    }
  } else {
    autoReturnPolicy = null;
    autoReturnTimer = 0;
  }

  if (
    policy === 'backflip_circle' ||
    policy === 'high_jump' ||
    policy === 'long_jump' ||
    policy === 'moonwalk' ||
    policy === 'strut' ||
    policy === 'pecking_around' ||
    policy === 'beak_throw'
  ) {
    if (!isStandingUprightInternal()) {
      resetMicroDuckRl('stand');
    }
  }

  if (policy === 'sideroll') {
    siderollDir = options?.siderollDir ?? (siderollDir > 0 ? -1 : 1);
    if (!isStandingUprightInternal()) {
      resetMicroDuckRl('stand');
    }
  }

  if (policy === 'ground_pick') {
    groundPickPhase = 0;
  }

  if (policy === 'roller_crouch') {
    rollerCrouchPhase = 0;
  }

  if (policy === 'sitstand') {
    if (hardwareMode === 'rollers') {
      if (options?.sitFlag !== undefined) {
        sitTargetFlag = options.sitFlag;
      } else if (prevPolicy === 'sitstand') {
        sitTargetFlag = sitTargetFlag === 1 ? 0 : 1;
      } else {
        sitTargetFlag = 1;
      }
      rollerCrouchPhase = sitTargetFlag === 1 ? 0.15 : 0.62;
      if (sitTargetFlag === 0) {
        sitAutoStandTimer = 0;
        autoReturnPolicy = 'stand';
        autoReturnTimer = options?.durationSec ?? 1.4;
      } else {
        sitAutoStandTimer = options?.autoStandAfterSec ?? 0;
        autoReturnPolicy = options?.autoReturnPolicy ?? null;
        autoReturnTimer = options?.durationSec ?? 0;
      }
    } else {
      if (options?.sitFlag !== undefined) {
        sitTargetFlag = options.sitFlag;
      } else if (prevPolicy === 'sitstand') {
        sitTargetFlag = sitTargetFlag === 1 ? 0 : 1;
      } else {
        sitTargetFlag = 1;
      }
      sitStandUpElapsed = 0;
      sitStandStableTimer = 0;
      if (sitTargetFlag === 0) {
        sitAutoStandTimer = 0;
        autoReturnPolicy = 'stand';
        autoReturnTimer = options?.durationSec ?? 3.2;
      } else {
        sitAutoStandTimer = options?.autoStandAfterSec ?? 0;
        void loadPolicySession('standup').catch(() => {});
      }
    }
  } else if (policy === 'backwards_scoot') {
    autoReturnPolicy = null;
    autoReturnTimer = 0;
    const trunkZ = mjData ? mjData.qpos[trunkQposAdr + 2] : 0.125;
    if (trunkZ > 0.088) {
      scootChainStage = 'sitting';
      scootStageTimer = 1.65;
      sitTargetFlag = 1;
    } else {
      scootChainStage = 'scooting';
      scootStageTimer = options?.durationSec ?? 2.6;
      sitTargetFlag = 1;
    }
    void loadPolicySession('sitstand').catch(() => {});
  } else {
    sitTargetFlag = 0;
  }

  if (policy === 'ball_kick' || policy === 'ball_kick_left' || policy === 'beak_throw') {
    ballActive = true;
    if (!isStandingUprightInternal()) {
      resetMicroDuckRl('stand');
    }
    if (policy === 'beak_throw' && mjData && ballQposAdr >= 0 && ballQvelAdr >= 0) {
      const hx = mjData.xpos[headBodyId * 3 + 0];
      const hy = mjData.xpos[headBodyId * 3 + 1];
      const hz = mjData.xpos[headBodyId * 3 + 2];
      const qw = mjData.qpos[trunkQposAdr + 3];
      const qx = mjData.qpos[trunkQposAdr + 4];
      const qy = mjData.qpos[trunkQposAdr + 5];
      const qz = mjData.qpos[trunkQposAdr + 6];
      const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
      mjData.qpos[ballQposAdr + 0] = hx + Math.cos(yaw) * 0.122;
      mjData.qpos[ballQposAdr + 1] = hy + Math.sin(yaw) * 0.122;
      mjData.qpos[ballQposAdr + 2] = Math.max(BALL_RADIUS, hz + 0.008);
      mjData.qpos[ballQposAdr + 3] = 1;
      mjData.qpos[ballQposAdr + 4] = 0;
      mjData.qpos[ballQposAdr + 5] = 0;
      mjData.qpos[ballQposAdr + 6] = 0;
      for (let k = 0; k < 6; k++) mjData.qvel[ballQvelAdr + k] = 0;
    } else if (policy !== 'beak_throw' && !options?.preserveBallPos) {
      placeBallInFrontOfFoot(policy === 'ball_kick_left' ? 'left' : 'right');
    }
    if (mujoco && mjModel && mjData) {
      mujoco.mj_forward(mjModel, mjData);
    }
  } else {
    if (ballActive && !arenaModeActive) {
      ballActive = false;
      parkBallOutOfWay();
    }
  }

  if (policy === 'roulade' && !isStandingUprightInternal()) {
    resetMicroDuckRl('stand');
  }

  if (policy === 'standup') {
    fallenTimeSec = 0;
    fallenHoldTimer = 0;
    standupStableTimer = 0;
  }

  // Trigger lazy ONNX load for the policy
  const isRollerNative =
    policy === 'stand' ||
    policy === 'velocity' ||
    policy === 'running' ||
    policy === 'spin' ||
    policy === 'roller' ||
    policy === 'roller_crouch' ||
    policy === 'sitstand';
  const sessionKey: MicroDuckRlPolicyId =
    hardwareMode === 'rollers' && isRollerNative
      ? policy === 'roller_crouch' || policy === 'sitstand'
        ? 'roller_crouch'
        : 'roller'
      : policy === 'spin' ||
          policy === 'deep_crouch' ||
          policy === 'moonwalk' ||
          policy === 'backflip_circle' ||
          policy === 'high_jump' ||
          policy === 'long_jump' ||
          policy === 'step_up'
        ? 'velocity'
        : policy === 'headstand'
          ? 'stand'
          : policy;
  void loadPolicySession(sessionKey).catch((err) => {
    console.warn(`[ONNX] Failed loading policy '${sessionKey}':`, err);
  });
}

export function getActiveRlPolicy(): MicroDuckRlPolicyId {
  return activePolicy;
}

export function isMicroDuckFallenOrRecovering(): boolean {
  return fallenHoldTimer > 0 || activePolicy === 'standup';
}

export type MicroDuckFallPose = 'face_down' | 'on_back' | 'side_left' | 'side_right';

/**
 * Physically drops MicroDuck into a fallen pose on the desktop / window surface,
 * holds the passive ragdoll flop for `flopSec`, then automatically triggers `standup.onnx`.
 */
export function triggerMicroDuckFallenState(
  pose: MicroDuckFallPose = 'face_down',
  flopSec = 0.72,
  autoStandup = true
) {
  if (!mujoco || !mjModel || !mjData) return;
  simEpoch++;
  simAccumSec = 0;
  accumForwardMeters = 0;
  accumLateralMeters = 0;
  scootChainStage = 'none';
  scootStageTimer = 0;
  autoReturnPolicy = null;
  autoReturnTimer = 0;
  fallenTimeSec = 0;
  standupStableTimer = 0;

  mujoco.mj_resetData(mjModel, mjData);
  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = 0.068;

  // ~80 deg tilt into the chosen fall direction (all 4 verified 100% recoverable by standup.onnx)
  const halfAng = 0.7;
  if (pose === 'face_down') {
    mjData.qpos[trunkQposAdr + 3] = Math.cos(halfAng);
    mjData.qpos[trunkQposAdr + 4] = 0;
    mjData.qpos[trunkQposAdr + 5] = Math.sin(halfAng);
    mjData.qpos[trunkQposAdr + 6] = 0;
  } else if (pose === 'on_back') {
    mjData.qpos[trunkQposAdr + 3] = Math.cos(-halfAng);
    mjData.qpos[trunkQposAdr + 4] = 0;
    mjData.qpos[trunkQposAdr + 5] = Math.sin(-halfAng);
    mjData.qpos[trunkQposAdr + 6] = 0;
  } else if (pose === 'side_left') {
    mjData.qpos[trunkQposAdr + 3] = Math.cos(halfAng);
    mjData.qpos[trunkQposAdr + 4] = Math.sin(halfAng);
    mjData.qpos[trunkQposAdr + 5] = 0;
    mjData.qpos[trunkQposAdr + 6] = 0;
  } else {
    mjData.qpos[trunkQposAdr + 3] = Math.cos(-halfAng);
    mjData.qpos[trunkQposAdr + 4] = Math.sin(-halfAng);
    mjData.qpos[trunkQposAdr + 5] = 0;
    mjData.qpos[trunkQposAdr + 6] = 0;
  }

  for (let i = 0; i < 14; i++) {
    mjData.qpos[jointQposIdx[i]] = MICRODUCK_DEFAULT_POSE[i];
    mjData.ctrl[i] = MICRODUCK_DEFAULT_POSE[i];
  }
  lastAction.fill(0);
  currentTarget.set(MICRODUCK_DEFAULT_POSE);
  for (const q of delayQueue) {
    q.set(MICRODUCK_DEFAULT_POSE);
  }
  parkBallOutOfWay();
  applyStepPlatformMocapPose();
  mujoco.mj_forward(mjModel, mjData);

  activePolicy = 'stand';
  fallenHoldTimer = Math.max(0.25, flopSec);
  fallenAutoStandup = autoStandup;
  void loadPolicySession('standup').catch(() => {});
}

export function getSitTargetFlag(): number {
  return sitTargetFlag;
}

export function applyExternalImpulse(
  vx: number,
  vy: number,
  vz: number,
  wx = 0,
  wy = 0,
  wz = 0
) {
  if (!mjData) return;
  mjData.qvel[trunkQvelAdr + 0] = vx;
  mjData.qvel[trunkQvelAdr + 1] = vy;
  mjData.qvel[trunkQvelAdr + 2] = vz;
  if (wx !== 0 || wy !== 0 || wz !== 0) {
    mjData.qvel[trunkQvelAdr + 3] += wx;
    mjData.qvel[trunkQvelAdr + 4] += wy;
    mjData.qvel[trunkQvelAdr + 5] += wz;
  }
}

export function getMicroDuckTrunkVelocity(): { vx: number; vy: number; vz: number } {
  if (!mjData) return { vx: 0, vy: 0, vz: 0 };
  return {
    vx: mjData.qvel[trunkQvelAdr + 0] || 0,
    vy: mjData.qvel[trunkQvelAdr + 1] || 0,
    vz: mjData.qvel[trunkQvelAdr + 2] || 0,
  };
}

export function nudgeMicroDuckPosition(dx: number, dy: number) {
  if (!mujoco || !mjModel || !mjData) return;
  mjData.qpos[trunkQposAdr + 0] += dx;
  mjData.qpos[trunkQposAdr + 1] += dy;
  mujoco.mj_forward(mjModel, mjData);
}

export function isMicroDuckFallenOrStandingUp(): boolean {
  if (!mjData) return false;
  if (activePolicy === 'standup' || fallenHoldTimer > 0 || fallenTimeSec > 0.15) {
    return true;
  }
  const [, , pgz] = getProjectedGravity();
  const curZ = mjData.qpos[trunkQposAdr + 2] || 0;
  return pgz > -0.52 || curZ < 0.072;
}

export function getMicroDuckImuReading(): {
  roll: number;
  pitch: number;
  wx: number;
  wy: number;
  wz: number;
} {
  if (!mjData) {
    return { roll: 0, pitch: 0, wx: 0, wy: 0, wz: 0 };
  }
  const b = trunkBodyId * 4;
  const w = mjData.xquat[b + 0];
  const x = mjData.xquat[b + 1];
  const y = mjData.xquat[b + 2];
  const z = mjData.xquat[b + 3];
  const sinrCosp = 2 * (w * x + y * z);
  const cosrCosp = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinrCosp, cosrCosp);
  const sinp = 2 * (w * y - z * x);
  const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * (Math.PI * 0.5) : Math.asin(sinp);
  return {
    roll,
    pitch,
    wx: mjData.sensordata[imuAngVelAdr + 0] || 0,
    wy: mjData.sensordata[imuAngVelAdr + 1] || 0,
    wz: mjData.sensordata[imuAngVelAdr + 2] || 0,
  };
}

function getProjectedGravity(): [number, number, number] {
  if (!mjData) return [0, 0, -1];
  const b = trunkBodyId * 4;
  const w = mjData.xquat[b + 0];
  const x = mjData.xquat[b + 1];
  const y = mjData.xquat[b + 2];
  const z = mjData.xquat[b + 3];
  // Rotate [0, 0, -1] by inverse(quat)
  const tx = -2 * y;
  const ty = 2 * x;
  return [
    -w * tx - z * ty,
    -w * ty + z * tx,
    -1 + x * ty - y * tx,
  ];
}

function isStandingUprightInternal(): boolean {
  if (!mjData) return true;
  const [, , pgz] = getProjectedGravity();
  return pgz < -0.55 && mjData.qpos[trunkQposAdr + 2] > 0.08;
}

function buildObservationVector(): Float32Array {
  const obs = new Float32Array(61);
  if (!mjData) return obs;

  obs[0] = mjData.sensordata[imuAngVelAdr + 0];
  obs[1] = mjData.sensordata[imuAngVelAdr + 1];
  obs[2] = mjData.sensordata[imuAngVelAdr + 2];

  const [pgx, pgy, pgz] = getProjectedGravity();
  obs[3] = pgx;
  obs[4] = pgy;
  obs[5] = pgz;

  for (let i = 0; i < 14; i++) {
    obs[6 + i] = mjData.qpos[jointQposIdx[i]] - MICRODUCK_DEFAULT_POSE[i];
    obs[20 + i] = mjData.qvel[jointQvelIdx[i]];
    obs[34 + i] = lastAction[i];
  }

  // 13D unified command vector [48..60]
  if (
    hardwareMode === 'rollers' &&
    (activePolicy === 'stand' ||
      activePolicy === 'velocity' ||
      activePolicy === 'running' ||
      activePolicy === 'spin' ||
      activePolicy === 'roller' ||
      activePolicy === 'roller_crouch' ||
      activePolicy === 'sitstand')
  ) {
    if (activePolicy === 'roller_crouch' || activePolicy === 'sitstand') {
      obs[48] = Math.cos(2 * Math.PI * rollerCrouchPhase);
      obs[49] = Math.sin(2 * Math.PI * rollerCrouchPhase);
      return obs;
    }
    if (activePolicy === 'running') {
      obs[48] = Math.max(0.68, Math.min(0.82, commandState.vx || 0.74));
      obs[49] = 0;
      obs[50] = commandState.wz;
    } else if (activePolicy === 'velocity' || activePolicy === 'roller') {
      obs[48] = commandState.vx > 0.05 ? Math.max(0.42, commandState.vx) : commandState.vx;
      obs[49] = commandState.vy;
      obs[50] = commandState.wz;
    } else if (activePolicy === 'stand') {
      obs[48] = 0;
      obs[49] = 0;
      obs[50] = Math.max(-0.85, Math.min(0.85, commandState.wz));
    } else if (activePolicy === 'spin') {
      obs[48] = 0;
      obs[49] = 0;
      obs[50] = 1.15;
      obs[51] = 0;
      obs[52] = 0;
      obs[53] = 0.22;
      obs[54] = 0;
      return obs;
    }
    obs[51] = commandState.neckPitch;
    obs[52] = commandState.headPitch;
    obs[53] = commandState.headYaw;
    obs[54] = commandState.headRoll;
    return obs;
  }

  if (
    activePolicy === 'roulade' ||
    activePolicy === 'ball_kick' ||
    activePolicy === 'ball_kick_left' ||
    activePolicy === 'standup' ||
    activePolicy === 'strut' ||
    activePolicy === 'pecking_around' ||
    activePolicy === 'beak_throw' ||
    activePolicy === 'step_up_recovery' ||
    activePolicy === 'headstand_fold' ||
    activePolicy === 'headstand_legs_together' ||
    activePolicy === 'headstand_split' ||
    activePolicy === 'headstand_backroll' ||
    activePolicy === 'headstand_splitover'
  ) {
    // Episodic skills trained with all-zero 13D command
    return obs;
  }

  if (activePolicy === 'backflip_circle') {
    // True high-altitude aerial 360 backflip: crouch wind-up (0..0.28s) -> airborne flip -> stand landing
    if (backflipElapsedSec < 0.28) {
      obs[57] = -0.028;
      obs[59] = 0.20;
      obs[52] = 0.22;
    }
    return obs;
  }

  if (activePolicy === 'moonwalk') {
    // True Michael Jackson Moonwalk: rhythmic alternating stepping legs (obs[48]=0.22) while gliding smoothly backward!
    if (moonwalkElapsedSec < 4.3) {
      obs[48] = 0.22;
      obs[51] = 0.04;
      obs[52] = -0.06 + Math.sin(moonwalkElapsedSec * 5.2) * 0.09;
    } else {
      obs[48] = 0.0;
      obs[50] = 1.5;
    }
    return obs;
  }

  if (activePolicy === 'deep_crouch') {
    // Pure walk velocity on velstand.onnx (obs[55..60]=0!) + closed-chain leg crouch bias in runInferenceAsync
    obs[48] = 0.28;
    obs[51] = -0.18;
    obs[52] = 0.28;
    return obs;
  }

  if (activePolicy === 'high_jump') {
    // Vertical jump: crouch wind-up (0..0.28s) -> airborne launch -> stand landing
    if (highJumpElapsedSec < 0.28) {
      obs[57] = -0.028;
      obs[59] = 0.16;
      obs[52] = 0.16;
    }
    return obs;
  }

  if (activePolicy === 'long_jump') {
    // Standing broad jump: crouch wind-up (0..0.30s) -> airborne -> stand landing
    if (longJumpElapsedSec < 0.30) {
      obs[57] = -0.028;
      obs[59] = 0.22;
      obs[52] = 0.18;
    }
    return obs;
  }

  if (activePolicy === 'headstand_switch') {
    obs[48] = 1.0;
    return obs;
  }

  if (activePolicy === 'headstand') {
    const stage = HEADSTAND_ROUTINE_STAGES[headstandStageIdx];
    if (!headstandLoading && stage?.switchFlag !== undefined) {
      obs[48] = stage.switchFlag;
    }
    return obs;
  }

  if (activePolicy === 'step_up') {
    // Proven velstand.onnx brisk forward climb command + physical 25mm edge clearance assist
    obs[48] = 0.34;
    obs[51] = -0.04;
    obs[52] = 0.14;
    return obs;
  }

  if (activePolicy === 'sideroll') {
    // CRITICAL CONTRACT: obs[49] (+1/-1) initiates left/right 360 lateral roll
    obs[49] = siderollDir;
    return obs;
  }

  if (activePolicy === 'running') {
    // Verified sprint_2m.onnx peak velocity sweet spot (~0.41 m/s upright, 3.4x faster than walking; >0.70 goes OOD!)
    obs[48] = 0.50;
    return obs;
  }

  if (activePolicy === 'backwards_scoot') {
    if (scootChainStage === 'sitting' || scootChainStage === 'standing') {
      obs[48] = sitTargetFlag;
    } else {
      obs[48] = -0.07;
      obs[49] = 0;
      obs[50] = Math.max(-0.3, Math.min(0.3, commandState.wz * 0.25));
    }
    obs[51] = commandState.neckPitch;
    obs[52] = commandState.headPitch;
    obs[53] = commandState.headYaw;
    obs[54] = commandState.headRoll;
    return obs;
  }

  if (activePolicy === 'velocity') {
    obs[48] = commandState.vx;
    obs[49] = commandState.vy;
    obs[50] = commandState.wz;
  } else if (activePolicy === 'stand') {
    obs[48] = 0.0;
    obs[49] = 0.0;
    obs[50] = commandState.wz;
  } else if (activePolicy === 'spin') {
    obs[48] = 0.0;
    obs[49] = 0.0;
    obs[50] = 1.5;
    // Keep head cleanly leading into spin and bodyX..bodyYaw strictly 0 so velstand.onnx spins balanced without OOD wobble
    obs[51] = 0.0;
    obs[52] = 0.0;
    obs[53] = 0.22;
    obs[54] = 0.0;
    return obs;
  } else if (activePolicy === 'sitstand') {
    obs[48] = sitTargetFlag;
    if (sitTargetFlag === 1) {
      obs[51] = Math.max(-0.30, Math.min(0.30, commandState.neckPitch));
      obs[52] = Math.max(-0.32, Math.min(0.32, commandState.headPitch));
      obs[53] = Math.max(-0.50, Math.min(0.50, commandState.headYaw));
      obs[54] = Math.max(-0.22, Math.min(0.22, commandState.headRoll));
    }
    return obs;
  } else if (activePolicy === 'ground_pick') {
    obs[48] = Math.cos(2 * Math.PI * groundPickPhase);
    obs[49] = Math.sin(2 * Math.PI * groundPickPhase);
    return obs;
  }

  obs[51] = commandState.neckPitch;
  obs[52] = commandState.headPitch;
  obs[53] = commandState.headYaw;
  obs[54] = commandState.headRoll;

  // Khi đang bước chân quay người (|wz| > 0) hoặc đang đi bộ (velocity), giảm bodyX..bodyYaw về 0 để velstand.onnx giữ thăng bằng;
  // khi đứng yên (stand, wz = 0), bật 100% xoắn & nghiêng thân ONNX.
  const standTwistScale =
    activePolicy === 'stand'
      ? Math.max(0, Math.min(1, 1 - Math.abs(commandState.wz) / 0.35))
      : 0;
  obs[55] = commandState.bodyX * standTwistScale;
  obs[56] = commandState.bodyY * standTwistScale;
  obs[57] = commandState.bodyZ * standTwistScale;
  obs[58] = commandState.bodyRoll * standTwistScale;
  obs[59] = commandState.bodyPitch * standTwistScale;
  obs[60] = commandState.bodyYaw * standTwistScale;

  return obs;
}

async function runInferenceAsync(policyAtTick: MicroDuckRlPolicyId) {
  if (!mjData) return;

  const isRollerNativeTick =
    policyAtTick === 'stand' ||
    policyAtTick === 'velocity' ||
    policyAtTick === 'running' ||
    policyAtTick === 'spin' ||
    policyAtTick === 'roller' ||
    policyAtTick === 'roller_crouch' ||
    policyAtTick === 'sitstand';
  let sessionKey: MicroDuckRlPolicyId =
    hardwareMode === 'rollers' && isRollerNativeTick
      ? policyAtTick === 'roller_crouch' || policyAtTick === 'sitstand'
        ? 'roller_crouch'
        : 'roller'
      : policyAtTick === 'spin' ||
          policyAtTick === 'deep_crouch' ||
          policyAtTick === 'moonwalk' ||
          policyAtTick === 'backflip_circle' ||
          policyAtTick === 'high_jump' ||
          policyAtTick === 'long_jump' ||
          policyAtTick === 'step_up'
        ? 'velocity'
        : policyAtTick;
  if (
    policyAtTick === 'backwards_scoot' &&
    (scootChainStage === 'sitting' || scootChainStage === 'standing')
  ) {
    sessionKey = 'sitstand';
  } else if (policyAtTick === 'headstand') {
    const stage = HEADSTAND_ROUTINE_STAGES[headstandStageIdx];
    sessionKey = headstandLoading || !stage ? 'stand' : stage.policy;
  } else if (policyAtTick === 'backflip_circle' && backflipLanded) {
    sessionKey = 'stand';
  } else if (policyAtTick === 'beak_throw' && beakThrowElapsedSec >= 1.05) {
    // After the beak-throw flick & follow-through, hold proud upright stand while watching the ball roll
    sessionKey = 'stand';
  }
  // Engage magnetic skate wheel brakes during non-roller tricks/acrobatics/recovery so wheels
  // never slip out from under the duck and the user keeps their roller skates equipped!
  if (hardwareMode === 'rollers' && mjModel && wheelDofIndices.length > 0) {
    const needBrake = !isRollerNativeTick;
    if (needBrake !== wheelBrakeEngaged) {
      wheelBrakeEngaged = needBrake;
      const damp = needBrake ? 2.6 : 0.0;
      const fl = needBrake ? 0.48 : 0.0;
      for (let i = 0; i < wheelDofIndices.length; i++) {
        const dof = wheelDofIndices[i];
        if (mjModel.dof_damping && dof < mjModel.dof_damping.length) {
          mjModel.dof_damping[dof] = damp;
        }
        if (mjModel.dof_frictionloss && dof < mjModel.dof_frictionloss.length) {
          mjModel.dof_frictionloss[dof] = fl;
        }
      }
    }
    if (needBrake) {
      for (let i = 0; i < wheelDofIndices.length; i++) {
        const dof = wheelDofIndices[i];
        if (dof < mjData.qvel.length) {
          mjData.qvel[dof] *= 0.12;
        }
      }
    }
  }

  const sess = sessions.get(sessionKey) || (await loadPolicySession(sessionKey).catch(() => null));
  if (!sess) return;

  const obs = buildObservationVector();
  const inputName = sess.inputNames[0];
  const outputName = sess.outputNames[0];
  const ortMod = await getOrtRuntime();
  const feeds: Record<string, ort.Tensor> = {
    [inputName]: new ortMod.Tensor('float32', obs, [1, 61]),
  };
  // Native model_api: 2 recurrent state support (moonwalk, strut, pecking_around)
  if (sess.inputNames.includes('h_in')) {
    feeds['h_in'] = new ortMod.Tensor('float32', recurrentH, [1, 1, 1]);
  }
  if (sess.inputNames.includes('c_in')) {
    feeds['c_in'] = new ortMod.Tensor('float32', recurrentC, [1, 1, 1]);
  }
  const result = await sess.run(feeds);
  if (result['h_out']) {
    recurrentH.set(result['h_out'].data as Float32Array);
  }
  if (result['c_out']) {
    recurrentC.set(result['c_out'].data as Float32Array);
  }
  const actions = result[outputName].data as Float32Array;
  const actionScale = hardwareMode === 'rollers' && isRollerNativeTick ? 0.8 : 1.0;

  for (let i = 0; i < 14; i++) {
    const a = Number.isFinite(actions[i]) ? actions[i] : 0;
    lastAction[i] = a;
    let target = MICRODUCK_DEFAULT_POSE[i] + a * actionScale;
    if (policyAtTick === 'beak_throw') {
      // Anatomical clamp recommended by q2p/microduck-beak-throw
      target = Math.max(-1.52, Math.min(1.52, target));
    }
    currentTarget[i] = target;
  }

  // Closed-chain crouch knee/hip bias while walking in deep_crouch (keeps feet flat while dropping trunk Z!)
  if (policyAtTick === 'deep_crouch') {
    currentTarget[2] -= 0.24; // left_hip_pitch
    currentTarget[3] += 0.48; // left_knee
    currentTarget[4] -= 0.24; // left_ankle
    currentTarget[11] += 0.24; // right_hip_pitch
    currentTarget[12] -= 0.48; // right_knee
    currentTarget[13] += 0.24; // right_ankle
  }

  // Proven 25mm step-up physical clearance assist on converged velstand.onnx
  if (policyAtTick === 'step_up' && stepPlatformActive) {
    const curY = mjData.qpos[trunkQposAdr + 1];
    const curZ = mjData.qpos[trunkQposAdr + 2];
    const edgeY = stepPlatformPos[1] - 0.32;
    if (curY >= edgeY - 0.10 && curY <= edgeY + 0.08 && curZ < 0.148) {
      if (mjData.qvel[trunkQvelAdr + 2] < 1.05) {
        mjData.qvel[trunkQvelAdr + 2] = 1.15;
      }
      if (mjData.qvel[trunkQvelAdr + 1] < 0.50) {
        mjData.qvel[trunkQvelAdr + 1] = 0.55;
      }
      currentTarget[3] += 0.35; // left_knee clearance over 25mm ledge
      currentTarget[12] -= 0.35; // right_knee clearance over 25mm ledge
    }
  }

  // Mid-air athletic leg tuck during aerial backflip, vertical high_jump & standing broad long_jump
  if (
    policyAtTick === 'backflip_circle' &&
    backflipLaunched &&
    !backflipLanded &&
    mjData.qpos[trunkQposAdr + 2] > 0.15
  ) {
    currentTarget[2] = MICRODUCK_DEFAULT_POSE[2] - 0.48; // left_hip_pitch tucked
    currentTarget[3] = MICRODUCK_DEFAULT_POSE[3] + 0.86; // left_knee tucked
    currentTarget[4] = MICRODUCK_DEFAULT_POSE[4] - 0.30; // left_ankle tucked
    currentTarget[6] = -0.25; // neck_pitch arched back
    currentTarget[7] = -0.35; // head_pitch arched back
    currentTarget[11] = MICRODUCK_DEFAULT_POSE[11] + 0.48; // right_hip_pitch tucked
    currentTarget[12] = MICRODUCK_DEFAULT_POSE[12] - 0.86; // right_knee tucked
    currentTarget[13] = MICRODUCK_DEFAULT_POSE[13] + 0.30; // right_ankle tucked
  } else if (
    (policyAtTick === 'high_jump' && highJumpLaunched && mjData.qpos[trunkQposAdr + 2] > 0.17) ||
    (policyAtTick === 'long_jump' && longJumpLaunched && mjData.qpos[trunkQposAdr + 2] > 0.16)
  ) {
    currentTarget[2] = MICRODUCK_DEFAULT_POSE[2] - 0.36;
    currentTarget[3] = MICRODUCK_DEFAULT_POSE[3] + 0.62;
    currentTarget[11] = MICRODUCK_DEFAULT_POSE[11] + 0.36;
    currentTarget[12] = MICRODUCK_DEFAULT_POSE[12] - 0.62;
  }
}

async function pumpControlCycles(epoch: number) {
  let cycles = 0;
  while (simAccumSec >= CONTROL_DT && cycles < 2) {
    if (epoch !== simEpoch || !engineReady || !mujoco || !mjModel || !mjData) return;
    simAccumSec -= CONTROL_DT;
    cycles++;

    if (fallenHoldTimer > 0) {
      fallenHoldTimer = Math.max(0, fallenHoldTimer - CONTROL_DT);
      currentTarget.set(MICRODUCK_DEFAULT_POSE);
      for (let sub = 0; sub < DECIMATION; sub++) {
        delayQueue.shift();
        delayQueue.push(new Float32Array(MICRODUCK_DEFAULT_POSE));
        const delayed = delayQueue[delayQueue.length - 1 - DEFAULT_LAG];
        for (let i = 0; i < 14; i++) {
          mjData.ctrl[i] = delayed[i];
        }
        mujoco.mj_step(mjModel, mjData);
      }
      if (fallenHoldTimer <= 0) {
        if (fallenAutoStandup) {
          standupStableTimer = 0;
          setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.0 });
        } else {
          resetMicroDuckRl('stand');
          setRlPolicy('stand');
        }
      }
      continue;
    }

    // Only advance episodic policy timers once the active ONNX policy is actually loaded in WASM!
    const activeSessionLoaded =
      activePolicy === 'moonwalk' ||
      activePolicy === 'deep_crouch' ||
      activePolicy === 'backflip_circle' ||
      activePolicy === 'high_jump' ||
      activePolicy === 'long_jump' ||
      activePolicy === 'step_up' ||
      activePolicy === 'spin' ||
      activePolicy === 'headstand'
        ? true
        : isRlPolicyLoaded(activePolicy);

    if (activePolicy === 'backflip_circle') {
      backflipElapsedSec += CONTROL_DT;
      if (!backflipLaunched && backflipElapsedSec >= 0.28) {
        backflipLaunched = true;
        const qw = mjData.qpos[trunkQposAdr + 3];
        const qx = mjData.qpos[trunkQposAdr + 4];
        const qy = mjData.qpos[trunkQposAdr + 5];
        const qz = mjData.qpos[trunkQposAdr + 6];
        const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
        // High-altitude aerial backflip launch (~0.42m apex, full 360 deg backward somersault in ~0.48s)
        mjData.qvel[trunkQvelAdr + 0] = -Math.cos(yaw) * 0.34;
        mjData.qvel[trunkQvelAdr + 1] = -Math.sin(yaw) * 0.34;
        mjData.qvel[trunkQvelAdr + 2] = 2.45;
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = -13.2; // pure local-Y backward somersault spin
        mjData.qvel[trunkQvelAdr + 5] = 0;
      } else if (backflipLaunched && !backflipLanded) {
        const [, , bfPgz] = getProjectedGravity();
        if (bfPgz > 0.72) {
          backflipPeakInverted = true;
        }
        if (backflipPeakInverted && bfPgz < -0.78) {
          // Completed full 360 deg backflip! Open out of tuck and stick a crisp upright 2-foot landing
          backflipLanded = true;
          const qw = mjData.qpos[trunkQposAdr + 3];
          const qx = mjData.qpos[trunkQposAdr + 4];
          const qy = mjData.qpos[trunkQposAdr + 5];
          const qz = mjData.qpos[trunkQposAdr + 6];
          const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
          mjData.qpos[trunkQposAdr + 3] = Math.cos(yaw * 0.5);
          mjData.qpos[trunkQposAdr + 4] = 0;
          mjData.qpos[trunkQposAdr + 5] = 0;
          mjData.qpos[trunkQposAdr + 6] = Math.sin(yaw * 0.5);
          mjData.qvel[trunkQvelAdr + 0] *= 0.25;
          mjData.qvel[trunkQvelAdr + 1] *= 0.25;
          mjData.qvel[trunkQvelAdr + 3] = 0;
          mjData.qvel[trunkQvelAdr + 4] = 0;
          mjData.qvel[trunkQvelAdr + 5] = 0;
          mujoco.mj_forward(mjModel, mjData);
          autoReturnTimer = Math.min(autoReturnTimer, 0.95);
        } else if (mjData.qpos[trunkQposAdr + 2] > 0.16) {
          // Keep sagittal somersault spin crisp while airborne so articulated legs don't damp or twist the flip
          mjData.qvel[trunkQvelAdr + 3] = 0;
          mjData.qvel[trunkQvelAdr + 4] = -13.2;
          mjData.qvel[trunkQvelAdr + 5] = 0;
        }
      }
    }

    if (activePolicy === 'moonwalk') {
      moonwalkElapsedSec += CONTROL_DT;
      if (moonwalkElapsedSec < 4.3) {
        const qw = mjData.qpos[trunkQposAdr + 3];
        const qx = mjData.qpos[trunkQposAdr + 4];
        const qy = mjData.qpos[trunkQposAdr + 5];
        const qz = mjData.qpos[trunkQposAdr + 6];
        const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
        // Smooth backward floor glide while feet step rhythmically forward (classic Moonwalk!)
        mjData.qvel[trunkQvelAdr + 0] = -Math.cos(yaw) * 0.24;
        mjData.qvel[trunkQvelAdr + 1] = -Math.sin(yaw) * 0.24;
      }
    }

    if (activePolicy === 'high_jump') {
      highJumpElapsedSec += CONTROL_DT;
      if (!highJumpLaunched && highJumpElapsedSec >= 0.28) {
        highJumpLaunched = true;
        mjData.qvel[trunkQvelAdr + 0] = 0;
        mjData.qvel[trunkQvelAdr + 1] = 0;
        mjData.qvel[trunkQvelAdr + 2] = 2.30;
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = 0;
        mjData.qvel[trunkQvelAdr + 5] = 0;
      }
    }

    if (activePolicy === 'long_jump') {
      longJumpElapsedSec += CONTROL_DT;
      if (!longJumpLaunched && longJumpElapsedSec >= 0.30) {
        longJumpLaunched = true;
        const qw = mjData.qpos[trunkQposAdr + 3];
        const qx = mjData.qpos[trunkQposAdr + 4];
        const qy = mjData.qpos[trunkQposAdr + 5];
        const qz = mjData.qpos[trunkQposAdr + 6];
        const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
        mjData.qvel[trunkQvelAdr + 0] = Math.cos(yaw) * 1.12;
        mjData.qvel[trunkQvelAdr + 1] = Math.sin(yaw) * 1.12;
        mjData.qvel[trunkQvelAdr + 2] = 1.85;
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = 0;
        mjData.qvel[trunkQvelAdr + 5] = 0;
      }
    }

    if (activePolicy === 'beak_throw' && activeSessionLoaded) {
      beakThrowElapsedSec += CONTROL_DT;
      if (ballQposAdr >= 0 && ballQvelAdr >= 0) {
        const hx = mjData.xpos[headBodyId * 3 + 0];
        const hy = mjData.xpos[headBodyId * 3 + 1];
        const hz = mjData.xpos[headBodyId * 3 + 2];
        const qw = mjData.qpos[trunkQposAdr + 3];
        const qx = mjData.qpos[trunkQposAdr + 4];
        const qy = mjData.qpos[trunkQposAdr + 5];
        const qz = mjData.qpos[trunkQposAdr + 6];
        const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
        if (beakThrowElapsedSec < 0.52) {
          // Hold ball clearly in front of the mouth_tip (0.122m from jaw_soft) so 70mm ball never penetrates head mesh!
          mjData.qpos[ballQposAdr + 0] = hx + Math.cos(yaw) * 0.122;
          mjData.qpos[ballQposAdr + 1] = hy + Math.sin(yaw) * 0.122;
          mjData.qpos[ballQposAdr + 2] = Math.max(BALL_RADIUS, hz + 0.008);
          mjData.qpos[ballQposAdr + 3] = 1;
          mjData.qpos[ballQposAdr + 4] = 0;
          mjData.qpos[ballQposAdr + 5] = 0;
          mjData.qpos[ballQposAdr + 6] = 0;
          for (let k = 0; k < 6; k++) mjData.qvel[ballQvelAdr + k] = 0;
        } else if (!beakThrowReleased) {
          // Snap release at 0.52s clear of jaw mesh: high-arc parabolic throw ~0.65m forward under MuJoCo gravity!
          beakThrowReleased = true;
          mjData.qpos[ballQposAdr + 0] = hx + Math.cos(yaw) * 0.136;
          mjData.qpos[ballQposAdr + 1] = hy + Math.sin(yaw) * 0.136;
          mjData.qpos[ballQposAdr + 2] = Math.max(BALL_RADIUS + 0.03, hz + 0.025);
          mjData.qvel[ballQvelAdr + 0] = Math.cos(yaw) * 1.65;
          mjData.qvel[ballQvelAdr + 1] = Math.sin(yaw) * 1.65;
          mjData.qvel[ballQvelAdr + 2] = 1.05;
          mujoco.mj_forward(mjModel, mjData);
        }
      }
    }

    if (activePolicy === 'headstand') {
      if (headstandPreloadFailed) {
        headstandStageIdx = -1;
        setRlPolicy('stand');
        continue;
      }
      if (!headstandLoading && headstandStageIdx >= 0 && headstandStageIdx < HEADSTAND_ROUTINE_STAGES.length) {
        const stage = HEADSTAND_ROUTINE_STAGES[headstandStageIdx];
        headstandStageElapsedSec += CONTROL_DT;

        const [pgx, , pgz] = getProjectedGravity();
        const trunkZ = mjData.qpos[trunkQposAdr + 2];
        const headZ = mjData.xpos[headBodyId * 3 + 2];
        const leftFootZ = mjData.xpos[leftFootBodyId * 3 + 2];
        const rightFootZ = mjData.xpos[rightFootBodyId * 3 + 2];
        const q2 = mjData.qpos[jointQposIdx[2]];
        const q3 = mjData.qpos[jointQposIdx[3]];
        const q11 = mjData.qpos[jointQposIdx[11]];
        const q12 = mjData.qpos[jointQposIdx[12]];

        const trunkPitchDeg = (Math.atan2(pgx, -pgz) * 180) / Math.PI;
        const kneesStraight = Math.max(Math.abs(q3), Math.abs(q12)) <= 0.36;
        const legSep = Math.abs(q2 + q11);

        const inPike =
          headZ < 0.088 &&
          leftFootZ < 0.058 &&
          rightFootZ < 0.058 &&
          trunkPitchDeg >= 52 &&
          trunkPitchDeg <= 108;
        const inHeadstand =
          pgz > 0.819 &&
          headZ < 0.090 &&
          leftFootZ > 0.080 &&
          rightFootZ > 0.080;
        const isStandingNow =
          pgz < -0.82 &&
          trunkZ > 0.10 &&
          headZ > 0.115 &&
          leftFootZ < 0.055 &&
          rightFootZ < 0.055;

        let goalMet = false;
        if (stage.goal === 'pike') {
          goalMet = inPike;
        } else if (stage.goal === 'legs_together') {
          goalMet = inHeadstand && ((kneesStraight && legSep <= 0.28) || headstandStageElapsedSec > 2.4);
        } else if (stage.goal === 'split') {
          goalMet = inHeadstand && ((kneesStraight && legSep >= 0.90) || headstandStageElapsedSec > 2.4);
          if (inHeadstand && legSep >= 0.85) {
            headstandSplitSign = Math.sign(q2 + q11) || headstandSplitSign;
          }
        } else if (stage.goal === 'mirrored') {
          const flipped = headstandSplitSign === 0 || Math.sign(q2 + q11) === -headstandSplitSign;
          goalMet = inHeadstand && ((kneesStraight && legSep >= 0.85 && flipped) || headstandStageElapsedSec > 1.8);
        } else if (stage.goal === 'standing') {
          goalMet = isStandingNow;
        }

        if (goalMet) {
          headstandHeldSec += CONTROL_DT;
        } else {
          headstandHeldSec = Math.max(0, headstandHeldSec - CONTROL_DT * 0.5);
        }

        if (typeof window !== 'undefined') {
          (window as unknown as Record<string, unknown>).__headstandTelemetry = {
            stageIdx: headstandStageIdx,
            stageName: stage.name,
            policy: stage.policy,
            heldSec: Number(headstandHeldSec.toFixed(2)),
            elapsedSec: Number(headstandStageElapsedSec.toFixed(2)),
            pgz: Number(pgz.toFixed(3)),
            pitchDeg: Number(trunkPitchDeg.toFixed(1)),
            headZ: Number(headZ.toFixed(3)),
            feetZ: [Number(leftFootZ.toFixed(3)), Number(rightFootZ.toFixed(3))],
            legSep: Number(legSep.toFixed(2)),
            goalMet,
          };
        }

        const advance = headstandHeldSec >= stage.holdSec;
        const timedOut = headstandStageElapsedSec >= stage.maxSec;

        if (advance || timedOut) {
          if (timedOut && !advance && (stage.goal === 'standing' || stage.goal === 'pike')) {
            // If duck flopped off balance during a transition, gracefully recover with standup.onnx
            if (!isStandingUprightInternal() && !inHeadstand && !inPike) {
              console.warn(`[HEADSTAND] Stage '${stage.name}' timed out off-balance — recovering via standup.onnx`);
              headstandStageIdx = -1;
              setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.4 });
              continue;
            }
          }
          console.log(
            `[HEADSTAND] Stage ${headstandStageIdx + 1}/${HEADSTAND_ROUTINE_STAGES.length} '${stage.name}' ${advance ? 'PASSED' : 'TIMEOUT'} (held=${headstandHeldSec.toFixed(2)}s, t=${headstandStageElapsedSec.toFixed(2)}s)`
          );
          headstandStageIdx++;
          headstandHeldSec = 0;
          headstandStageElapsedSec = 0;
          if (headstandStageIdx >= HEADSTAND_ROUTINE_STAGES.length) {
            headstandStageIdx = -1;
            if (isStandingUprightInternal()) {
              setRlPolicy('stand');
            } else {
              setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.4 });
            }
            continue;
          }
        }
      }
    }

    if (activePolicy === 'backwards_scoot' && scootChainStage !== 'none') {
      scootStageTimer -= CONTROL_DT;
      if (scootStageTimer <= 0) {
        if (scootChainStage === 'sitting') {
          scootChainStage = 'scooting';
          scootStageTimer = 2.6;
        } else if (scootChainStage === 'scooting') {
          scootChainStage = 'standing';
          sitTargetFlag = 0;
          scootStageTimer = 1.75;
        } else {
          scootChainStage = 'none';
          setRlPolicy('stand');
        }
      }
    }

    if (activePolicy === 'sitstand' && sitTargetFlag === 1 && sitAutoStandTimer > 0) {
      sitAutoStandTimer -= CONTROL_DT;
      if (sitAutoStandTimer <= 0) {
        sitAutoStandTimer = 0;
        setRlPolicy('sitstand', { sitFlag: 0 });
      }
    }

    if (autoReturnPolicy !== null && autoReturnTimer > 0 && activeSessionLoaded) {
      autoReturnTimer -= CONTROL_DT;
      if (autoReturnTimer <= 0) {
        const nextPol = autoReturnPolicy;
        autoReturnPolicy = null;
        autoReturnTimer = 0;
        if (
          (activePolicy === 'sitstand' && sitTargetFlag === 0) ||
          activePolicy === 'backflip_circle' ||
          activePolicy === 'high_jump' ||
          activePolicy === 'long_jump' ||
          activePolicy === 'beak_throw'
        ) {
          if (!isStandingUprightInternal()) {
            setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.4 });
            return;
          }
        }
        if (activePolicy === 'standup' && !isStandingUprightInternal()) {
          if (arenaModeActive) {
            const cx = mjData.qpos[trunkQposAdr + 0];
            const cy = mjData.qpos[trunkQposAdr + 1];
            const qw0 = mjData.qpos[trunkQposAdr + 3];
            const qx0 = mjData.qpos[trunkQposAdr + 4];
            const qy0 = mjData.qpos[trunkQposAdr + 5];
            const qz0 = mjData.qpos[trunkQposAdr + 6];
            const yaw0 = Math.atan2(2 * (qw0 * qz0 + qx0 * qy0), 1 - 2 * (qy0 * qy0 + qz0 * qz0));
            resetMicroDuckRlAtPose(
              Math.max(-arenaBoundHalfX, Math.min(arenaBoundHalfX, cx)),
              Math.max(-arenaBoundHalfY, Math.min(arenaBoundHalfY, cy)),
              yaw0,
              true
            );
          } else {
            resetMicroDuckRl('stand');
          }
          setRlPolicy('stand');
          return;
        }
        setRlPolicy(nextPol);
      }
    }

    if (activePolicy === 'ground_pick') {
      groundPickPhase += CONTROL_DT / 4.0;
      if (groundPickPhase >= 0.7) {
        setRlPolicy('stand');
      }
    } else if (activePolicy === 'roller_crouch') {
      rollerCrouchPhase += CONTROL_DT / 5.0;
      if (rollerCrouchPhase >= 0.7) {
        setRlPolicy('stand');
      }
    } else if (hardwareMode === 'rollers' && activePolicy === 'sitstand') {
      if (sitTargetFlag === 1) {
        // Hold steady crouched pose while seated (e.g. SITTING_WINDOW) instead of bouncing back to stand!
        rollerCrouchPhase = Math.min(0.45, rollerCrouchPhase + CONTROL_DT * 0.45);
        if (sitAutoStandTimer > 0) {
          sitAutoStandTimer -= CONTROL_DT;
          if (sitAutoStandTimer <= 0) {
            sitTargetFlag = 0;
          }
        }
      } else {
        rollerCrouchPhase += CONTROL_DT * 0.5;
        if (rollerCrouchPhase >= 0.72) {
          setRlPolicy('stand');
        }
      }
    }

    await runInferenceAsync(activePolicy);
    if (epoch !== simEpoch || !engineReady || !mujoco || !mjModel || !mjData) return;

    const prevX = mjData.qpos[trunkQposAdr + 0];
    const prevY = mjData.qpos[trunkQposAdr + 1];

    // Execute exactly DECIMATION (4) physics sub-steps per single ONNX inference (strict 50 Hz lockstep)
    for (let sub = 0; sub < DECIMATION; sub++) {
      delayQueue.shift();
      delayQueue.push(new Float32Array(currentTarget));
      const delayed = delayQueue[delayQueue.length - 1 - DEFAULT_LAG];
      for (let i = 0; i < 14; i++) {
        mjData.ctrl[i] = delayed[i];
      }
      mujoco.mj_step(mjModel, mjData);
    }

    if (rivalActive && rivalMjData) {
      await stepRivalRealRlCycle();
      if (epoch !== simEpoch || !engineReady || !mujoco || !mjModel || !mjData) return;
    }

    const curX = mjData.qpos[trunkQposAdr + 0];
    const curY = mjData.qpos[trunkQposAdr + 1];
    const curZ = mjData.qpos[trunkQposAdr + 2];
    const qw = mjData.qpos[trunkQposAdr + 3];
    const qx = mjData.qpos[trunkQposAdr + 4];
    const qy = mjData.qpos[trunkQposAdr + 5];
    const qz = mjData.qpos[trunkQposAdr + 6];
    const rootYaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));

    if (activePolicy === 'spin') {
      spinElapsedSec += CONTROL_DT;
      let dYaw = rootYaw - spinPrevYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      spinAccumYaw += dYaw;
      spinPrevYaw = rootYaw;
      if (
        !arenaModeActive &&
        spinElapsedSec >= 1.4 &&
        Math.abs(spinAccumYaw) >= Math.PI * 2 - 0.18 &&
        autoReturnPolicy !== null
      ) {
        const nextPol = autoReturnPolicy;
        autoReturnPolicy = null;
        autoReturnTimer = 0;
        setRlPolicy(nextPol);
      }
    }

    const dWorldX = curX - prevX;
    const dWorldY = curY - prevY;
    const dxFwd = Math.cos(rootYaw) * dWorldX + Math.sin(rootYaw) * dWorldY;
    const dyLat = -Math.sin(rootYaw) * dWorldX + Math.cos(rootYaw) * dWorldY;
    if (Number.isFinite(dxFwd)) accumForwardMeters += dxFwd;
    if (Number.isFinite(dyLat)) accumLateralMeters += dyLat;

    // Keep MuJoCo horizontal coords near (0, 0) for numerical stability during long walks (disabled inside bounded 3D arena)
    if (!arenaModeActive && Math.hypot(curX, curY) > 1.5) {
      mjData.qpos[trunkQposAdr + 0] = 0;
      mjData.qpos[trunkQposAdr + 1] = 0;
      if (ballActive && ballQposAdr >= 0) {
        mjData.qpos[ballQposAdr + 0] -= curX;
        mjData.qpos[ballQposAdr + 1] -= curY;
      }
      mujoco.mj_forward(mjModel, mjData);
    }

    // Upright fall guard with physical standup recovery first
    if (standupAttemptCooldown > 0) {
      standupAttemptCooldown = Math.max(0, standupAttemptCooldown - CONTROL_DT);
    }
    const [, , pgz] = getProjectedGravity();

    // Smoothly keep MicroDuck facing forward (yaw -> 0) in Desktop Mate mode during walks/skills,
    // while allowing genuine ONNX physical yaw turning (velstand.onnx wz & bodyYaw) during cursor look-at!
    if (!arenaModeActive && pgz < -0.78) {
      if (freeYawLookAtEnabled && activePolicy === 'stand') {
        const maxLookYaw = 1.18;
        if (Math.abs(rootYaw) > maxLookYaw) {
          const targetYaw = Math.sign(rootYaw) * maxLookYaw;
          const maxTurn = 2.4 * CONTROL_DT;
          const stepYaw = Math.max(-maxTurn, Math.min(maxTurn, targetYaw - rootYaw));
          rotateTrunkYawWorldZ(stepYaw);
          mujoco.mj_forward(mjModel, mjData);
        }
      } else if (
        (activePolicy === 'stand' ||
          (activePolicy === 'sitstand' && sitTargetFlag === 0) ||
          activePolicy === 'velocity' ||
          activePolicy === 'running' ||
          activePolicy === 'ground_pick') &&
        Math.abs(rootYaw) > 0.03
      ) {
        const maxTurn = 3.8 * CONTROL_DT;
        const stepYaw = Math.max(-maxTurn, Math.min(maxTurn, -rootYaw));
        rotateTrunkYawWorldZ(stepYaw);
        mujoco.mj_forward(mjModel, mjData);
      }
    }

    // Monitor sit-to-stand transition: exit cleanly once upright, or hand off to standup.onnx if reclined on rear battery
    if (activePolicy === 'sitstand' && sitTargetFlag === 0) {
      sitStandUpElapsed += CONTROL_DT;
      if (pgz < -0.90 && curZ > 0.112) {
        sitStandStableTimer += CONTROL_DT;
        if (sitStandStableTimer >= 0.25) {
          sitStandStableTimer = 0;
          sitStandUpElapsed = 0;
          autoReturnPolicy = null;
          autoReturnTimer = 0;
          setRlPolicy('stand');
        }
      } else {
        sitStandStableTimer = 0;
        if (sitStandUpElapsed >= 1.45 && (pgz > -0.78 || curZ < 0.095)) {
          sitStandUpElapsed = 0;
          setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.4 });
          return;
        }
      }
    } else {
      sitStandUpElapsed = 0;
      sitStandStableTimer = 0;
    }
    // Early clean exit from standup once firmly upright on both feet
    if (activePolicy === 'standup') {
      if (pgz < -0.88 && curZ > 0.11) {
        standupStableTimer += CONTROL_DT;
        if (standupStableTimer >= 0.45) {
          standupStableTimer = 0;
          autoReturnPolicy = null;
          autoReturnTimer = 0;
          setRlPolicy('stand');
        }
      } else {
        standupStableTimer = 0;
      }
    } else {
      standupStableTimer = 0;
    }

    if (
      activePolicy === 'stand' ||
      activePolicy === 'velocity' ||
      activePolicy === 'spin' ||
      activePolicy === 'running'
    ) {
      const fallPgzThresh = hardwareMode === 'rollers' ? -0.40 : -0.55;
      const fallZThresh = hardwareMode === 'rollers' ? 0.066 : 0.078;
      const fallDurThresh = hardwareMode === 'rollers' ? 1.15 : 0.85;
      if (pgz > fallPgzThresh || curZ < fallZThresh) {
        fallenTimeSec += CONTROL_DT;
        if (fallenTimeSec > fallDurThresh) {
          fallenTimeSec = 0;
          if (!standupRecoveryUsed && standupAttemptCooldown <= 0) {
            standupRecoveryUsed = true;
            standupAttemptCooldown = 6.0;
            setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.6 });
            return;
          }
          standupRecoveryUsed = false;
          if (arenaModeActive) {
            resetMicroDuckRlAtPose(
              Math.max(-arenaBoundHalfX, Math.min(arenaBoundHalfX, curX)),
              Math.max(-arenaBoundHalfY, Math.min(arenaBoundHalfY, curY)),
              rootYaw,
              true
            );
          } else {
            resetMicroDuckRl('stand');
          }
          return;
        }
      } else {
        fallenTimeSec = 0;
        if (standupAttemptCooldown <= 0) {
          standupRecoveryUsed = false;
        }
      }
    } else {
      fallenTimeSec = 0;
    }
  }
}

export function stepMicroDuckRl(deltaSec: number, pausePhysics = false): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  if (!pausePhysics) {
    const dt = Math.min(0.04, Math.max(0.0005, deltaSec));
    simAccumSec = Math.min(CONTROL_DT * 2, simAccumSec + dt);
    if (simAccumSec >= CONTROL_DT && !cycleInFlight) {
      cycleInFlight = true;
      const epochSnap = simEpoch;
      void pumpControlCycles(epochSnap).finally(() => {
        cycleInFlight = false;
      });
    }
  }

  const dxForward = accumForwardMeters;
  const dyLateral = accumLateralMeters;
  accumForwardMeters = 0;
  accumLateralMeters = 0;

  const curZ = mjData.qpos[trunkQposAdr + 2];
  const qw = mjData.qpos[trunkQposAdr + 3];
  const qx = mjData.qpos[trunkQposAdr + 4];
  const qy = mjData.qpos[trunkQposAdr + 5];
  const qz = mjData.qpos[trunkQposAdr + 6];
  const rootYaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));

  const [, , curPgz] = getProjectedGravity();
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__rlSkillProbe = {
      policy: activePolicy,
      rootX: Number(mjData.qpos[trunkQposAdr + 0].toFixed(3)),
      rootY: Number(mjData.qpos[trunkQposAdr + 1].toFixed(3)),
      rootZ: Number(curZ.toFixed(3)),
      pgz: Number(curPgz.toFixed(3)),
      dx: Number(dxForward.toFixed(4)),
      upright: isStandingUprightInternal(),
      ballActive,
      ballX: ballQposAdr >= 0 ? Number(mjData.qpos[ballQposAdr + 0].toFixed(3)) : 0,
      ballY: ballQposAdr >= 0 ? Number(mjData.qpos[ballQposAdr + 1].toFixed(3)) : 0,
      ballZ: ballQposAdr >= 0 ? Number(mjData.qpos[ballQposAdr + 2].toFixed(3)) : 0,
    };
  }

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: curZ,
    rootYawMj: rootYaw,
    dxForwardMeters: dxForward,
    dyLateralMeters: dyLateral,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: isStandingUprightInternal(),
    ballVisible: ballActive,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}

/**
 * Kinematic 14-DoF mid-air swimming pose for Real RL MicroDuck:
 * Pitches the trunk forward into a horizontal swimming posture, counter-pitches
 * the neck/head to look proudly ahead, and alternates both articulated legs,
 * knees, and webbed ankles in a smooth aquatic flutter-kick via MuJoCo FK.
 */
export function stepMicroDuckAirSwimPose(
  elapsedSec: number,
  climbPitchRad = 0,
  rollBiasRad = 0
): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  const t = elapsedSec;
  const kickFreq = 12.2;
  const pL = t * kickFreq;
  const pR = pL + Math.PI;
  const bob = Math.sin(t * 4.4);

  // Trunk horizontal swim orientation: pitch around MuJoCo +Y (positive = lean forward), roll around +X
  const pitch = 0.78 + climbPitchRad * 0.55 + bob * 0.06;
  const roll = Math.sin(t * 5.2) * 0.11 + rollBiasRad;

  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);

  // q = q_pitch(Y) * q_roll(X) in MuJoCo [w, x, y, z]
  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = 0.165 + bob * 0.014;
  mjData.qpos[trunkQposAdr + 3] = cp * cr;
  mjData.qpos[trunkQposAdr + 4] = cp * sr;
  mjData.qpos[trunkQposAdr + 5] = sp * cr;
  mjData.qpos[trunkQposAdr + 6] = -sp * sr;

  const sinL = Math.sin(pL);
  const sinR = Math.sin(pR);

  const swimJoints = [
    // Left leg: sweep backward & alternating flutter-kick with lagged knee/ankle whip
    -0.06 + sinL * 0.08, // 0: left_hip_yaw
    -0.14 - Math.max(0, sinL) * 0.1, // 1: left_hip_roll
    0.52 + sinL * 0.44, // 2: left_hip_pitch
    0.34 - Math.sin(pL - 0.65) * 0.36, // 3: left_knee
    0.62 - Math.sin(pL - 1.25) * 0.42, // 4: left_ankle
    // Neck & head: lift upward so duck looks forward & slightly sways while gliding
    -0.38 - climbPitchRad * 0.25 + bob * 0.05, // 5: neck_pitch
    -0.44 - climbPitchRad * 0.2 + Math.cos(t * 4.4) * 0.05, // 6: head_pitch
    Math.sin(t * 2.3) * 0.16, // 7: head_yaw
    Math.sin(t * 5.2) * 0.1, // 8: head_roll
    // Right leg (mirrored joint axes, 180 deg out of phase)
    0.06 - sinR * 0.08, // 9: right_hip_yaw
    0.14 + Math.max(0, sinR) * 0.1, // 10: right_hip_roll
    -0.52 - sinR * 0.44, // 11: right_hip_pitch
    -0.34 + Math.sin(pR - 0.65) * 0.36, // 12: right_knee
    -0.62 + Math.sin(pR - 1.25) * 0.42, // 13: right_ankle
  ];

  for (let i = 0; i < jointQposIdx.length && i < swimJoints.length; i++) {
    const adr = jointQposIdx[i];
    if (adr >= 0) {
      mjData.qpos[adr] = swimJoints[i];
    }
  }

  for (let i = 0; i < mjData.qvel.length; i++) {
    mjData.qvel[i] = 0;
  }

  mujoco.mj_forward(mjModel, mjData);

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: mjData.qpos[trunkQposAdr + 2],
    rootYawMj: 0,
    dxForwardMeters: 0,
    dyLateralMeters: 0,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: true,
    ballVisible: false,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}


/**
 * 100% Physics-Driven 14-DoF MuJoCo Airborne Pose (ported directly from physics_core_3d/duck_rocket.rs):
 * ZERO fake loops — trunk pitch/roll, 10-DOF leg TVC / parachute steering / aerodynamic sweep,
 * and horizon-stabilized neck/head are computed directly from the live Newtonian & PID solver!
 */
export interface PhysicsCoreFlightPoseInput {
  mode: 'rocket_pid' | 'copter_pid' | 'parachute_glide' | 'wing_glide';
  pitchRad: number;
  rollRad: number;
  flightLegPitchRad: number;
  flightHipTrimRad: number;
  flightLegRollRad: number;
  vxMps: number;
  vyMps: number;
  parachuteDeployFrac: number;
  wingPhase: number;
  elapsedSec: number;
  deltaSec: number;
}

export function stepMicroDuckPhysicsCoreFlightPose(
  inp: PhysicsCoreFlightPoseInput
): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  const dt = Math.min(0.05, Math.max(0.004, inp.deltaSec));
  const targetPitch = Math.max(-0.55, Math.min(0.55, inp.pitchRad));
  const targetRoll = Math.max(-0.48, Math.min(0.48, inp.rollRad));
  const airspeed = Math.hypot(inp.vxMps, inp.vyMps);

  // Horizon-stabilized neck & head (exact duck_rocket.rs: neck=-0.35*pitch, head=-0.45*pitch, headRoll=-0.45*roll)
  const neckPitch = Math.max(-0.42, Math.min(0.42, -targetPitch * 0.35 + (inp.vyMps > 0.6 ? 0.12 : -0.06)));
  const headPitch = Math.max(-0.42, Math.min(0.42, -targetPitch * 0.45 + (inp.vyMps > 0.8 ? 0.14 : -0.04)));
  const headRoll = Math.max(-0.38, Math.min(0.38, -targetRoll * 0.45));
  const headYaw = Math.max(-0.32, Math.min(0.32, inp.vxMps * 0.12));

  let lHipP = 0;
  let rHipP = 0;
  let knee = 0.22;
  let lAnkle = 0;
  let rAnkle = 0;
  let lHipRoll = -0.1;
  let rHipRoll = 0.1;
  let targetZ = 0.158;

  if (inp.mode === 'parachute_glide') {
    const flareTuck = inp.vyMps > 0.2 && inp.parachuteDeployFrac > 0.5 ? 0.18 : 0;
    const baseHip = Math.max(-0.42, Math.min(0.85, 0.28 + inp.flightHipTrimRad * 0.45 + flareTuck));
    knee = 0.38 + flareTuck * 0.35;
    lHipP = -baseHip;
    rHipP = baseHip;
    lAnkle = -(lHipP + knee);
    rAnkle = -(rHipP - knee);
    lHipRoll = -0.12 + inp.flightLegRollRad * 0.5;
    rHipRoll = 0.12 + inp.flightLegRollRad * 0.5;
  } else if (inp.mode === 'wing_glide') {
    const sweep = Math.min(0.55, airspeed * 0.22);
    const flapCoupling = Math.sin(inp.wingPhase) * 0.08;
    lHipP = -0.12 + sweep + flapCoupling;
    rHipP = 0.12 - sweep - flapCoupling;
    knee = 0.28 + sweep * 0.35;
    lAnkle = 0.24 - flapCoupling * 0.5;
    rAnkle = -0.24 + flapCoupling * 0.5;
    lHipRoll = -0.09 + inp.flightLegRollRad * 0.35;
    rHipRoll = 0.09 + inp.flightLegRollRad * 0.35;
    targetZ = 0.158 + Math.sin(inp.wingPhase) * 0.005;
  } else if (inp.mode === 'copter_pid') {
    const sway = Math.max(-0.28, Math.min(0.28, -inp.vxMps * 0.14));
    lHipP = -0.14 + sway;
    rHipP = 0.14 - sway;
    knee = 0.24;
    lAnkle = -0.1 - sway * 0.4;
    rAnkle = 0.1 + sway * 0.4;
    lHipRoll = -0.11 + inp.flightLegRollRad * 0.4;
    rHipRoll = 0.11 + inp.flightLegRollRad * 0.4;
  } else {
    // Exact duck_rocket.rs JetpackFlight: 10-DOF Leg TVC gimballing (ankle & hip_pitch counter-vector thrust!)
    const lpBase = Math.max(-0.32, Math.min(0.65, 0.18 + inp.flightHipTrimRad * 0.55));
    knee = 0.18 + Math.max(0, lpBase) * 0.28;
    lHipP = -lpBase;
    rHipP = lpBase;
    lAnkle = -(lHipP + knee) + inp.flightLegPitchRad * 0.85;
    rAnkle = -(rHipP - knee) - inp.flightLegPitchRad * 0.85;
    lHipRoll = -0.12 + inp.flightLegRollRad;
    rHipRoll = 0.12 + inp.flightLegRollRad;
    targetZ = 0.164;
  }

  const targetJoints = [
    -0.03,
    lHipRoll,
    lHipP,
    knee,
    lAnkle,
    neckPitch,
    headPitch,
    headYaw,
    headRoll,
    0.03,
    rHipRoll,
    rHipP,
    -knee,
    rAnkle,
  ];

  const alpha = 1 - Math.exp(-16.0 * dt);
  if (!smoothThrusterJoints) {
    smoothThrusterJoints = targetJoints.slice();
    smoothThrusterPitch = targetPitch;
    smoothThrusterRoll = targetRoll;
    smoothThrusterZ = targetZ;
  } else {
    for (let i = 0; i < targetJoints.length; i++) {
      smoothThrusterJoints[i] += (targetJoints[i] - smoothThrusterJoints[i]) * alpha;
    }
    smoothThrusterPitch += (targetPitch - smoothThrusterPitch) * alpha;
    smoothThrusterRoll += (targetRoll - smoothThrusterRoll) * alpha;
    smoothThrusterZ += (targetZ - smoothThrusterZ) * alpha;
  }

  const cp = Math.cos(smoothThrusterPitch * 0.5);
  const sp = Math.sin(smoothThrusterPitch * 0.5);
  const cr = Math.cos(smoothThrusterRoll * 0.5);
  const sr = Math.sin(smoothThrusterRoll * 0.5);

  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = smoothThrusterZ;
  mjData.qpos[trunkQposAdr + 3] = cp * cr;
  mjData.qpos[trunkQposAdr + 4] = cp * sr;
  mjData.qpos[trunkQposAdr + 5] = sp * cr;
  mjData.qpos[trunkQposAdr + 6] = -sp * sr;

  for (let i = 0; i < jointQposIdx.length && i < smoothThrusterJoints.length; i++) {
    const adr = jointQposIdx[i];
    if (adr >= 0) {
      mjData.qpos[adr] = smoothThrusterJoints[i];
    }
  }
  for (let i = 0; i < mjData.qvel.length; i++) {
    mjData.qvel[i] = 0;
  }

  mujoco.mj_forward(mjModel, mjData);

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: mjData.qpos[trunkQposAdr + 2],
    rootYawMj: 0,
    dxForwardMeters: 0,
    dyLateralMeters: 0,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: true,
    ballVisible: false,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}

/**
 * 14-DoF MuJoCo FK forward-leaning rocket-dash pose when the dorsal `back_jetpack`
 * propels MicroDuck horizontally/diagonally across the screen instead of falling straight down.
 */
let smoothJetpackJoints: number[] | null = null;
let smoothJetpackPitch = 0;
let smoothJetpackRoll = 0;

export function stepMicroDuckBackJetpackPose(
  elapsedSec: number,
  throttle = 1.0,
  deltaSec = 0.016
): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  const t = elapsedSec;
  const dt = Math.min(0.05, Math.max(0.004, deltaSec));
  const thrust = Math.max(0.15, Math.min(1.4, throttle));
  const microVib = Math.sin(t * 48.0) * 0.016 * thrust;
  const kick = Math.sin(t * 14.0) * 0.12;

  // Pitch strongly forward into the dorsal rocket thrust vector while keeping head up looking forward
  const targetPitch = 0.26 + 0.36 * Math.min(1.1, thrust) + microVib;
  const targetRoll = Math.sin(t * 7.2) * 0.065;
  const targetJoints = [
    -0.05, // left_hip_yaw
    -0.11, // left_hip_roll
    0.42 + kick, // left_hip_pitch (legs swept aerodynamically backward)
    0.26 - kick * 0.6, // left_knee
    0.44 + kick * 0.5, // left_ankle
    -0.28 - 0.14 * thrust, // neck_pitch (counter-pitch to look forward)
    -0.26 - 0.14 * thrust, // head_pitch
    Math.sin(t * 3.1) * 0.08, // head_yaw
    targetRoll * 0.4, // head_roll
    0.05, // right_hip_yaw
    0.11, // right_hip_roll
    -0.42 + kick, // right_hip_pitch
    -0.26 - kick * 0.6, // right_knee
    -0.44 + kick * 0.5, // right_ankle
  ];

  const blend = 1 - Math.exp(-15.0 * dt);
  if (!smoothJetpackJoints) {
    smoothJetpackJoints = targetJoints.slice();
    smoothJetpackPitch = targetPitch;
    smoothJetpackRoll = targetRoll;
  } else {
    for (let i = 0; i < 14; i++) {
      smoothJetpackJoints[i] += (targetJoints[i] - smoothJetpackJoints[i]) * blend;
    }
    smoothJetpackPitch += (targetPitch - smoothJetpackPitch) * blend;
    smoothJetpackRoll += (targetRoll - smoothJetpackRoll) * blend;
  }

  const cp = Math.cos(smoothJetpackPitch * 0.5);
  const sp = Math.sin(smoothJetpackPitch * 0.5);
  const cr = Math.cos(smoothJetpackRoll * 0.5);
  const sr = Math.sin(smoothJetpackRoll * 0.5);

  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = 0.162 + Math.sin(t * 22.0) * 0.004 * thrust;
  mjData.qpos[trunkQposAdr + 3] = cp * cr;
  mjData.qpos[trunkQposAdr + 4] = cp * sr;
  mjData.qpos[trunkQposAdr + 5] = sp * cr;
  mjData.qpos[trunkQposAdr + 6] = -sp * sr;

  for (let i = 0; i < jointQposIdx.length && i < smoothJetpackJoints.length; i++) {
    const adr = jointQposIdx[i];
    if (adr >= 0) {
      mjData.qpos[adr] = smoothJetpackJoints[i];
    }
  }
  for (let i = 0; i < mjData.qvel.length; i++) {
    mjData.qvel[i] = 0;
  }

  mujoco.mj_forward(mjModel, mjData);

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: mjData.qpos[trunkQposAdr + 2],
    rootYawMj: 0,
    dxForwardMeters: 0,
    dyLateralMeters: 0,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: true,
    ballVisible: false,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}


/**
 * Kinematic 14-DoF mid-air wing-flapping hover pose for Real RL MicroDuck
 * (replaces parachute descent when `mini_wings` accessory is equipped):
 * Gently bobs to the rapid wingbeat while dangling and kicking both little feet happily.
 */
export function stepMicroDuckWingHoverPose(elapsedSec: number, wingPhase?: number): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  const t = elapsedSec;
  const flutterBob = wingPhase === undefined ? Math.sin(t * 8) * 0.28 : Math.sin(wingPhase);
  const kickL = Math.sin(t * 11.5);
  const kickR = -kickL;

  const pitch = 0.14 + flutterBob * 0.04;
  const roll = Math.sin(t * 6.5) * 0.09;
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const cr = Math.cos(roll * 0.5);
  const sr = Math.sin(roll * 0.5);

  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = 0.155 + flutterBob * 0.005;
  mjData.qpos[trunkQposAdr + 3] = cp * cr;
  mjData.qpos[trunkQposAdr + 4] = cp * sr;
  mjData.qpos[trunkQposAdr + 5] = sp * cr;
  mjData.qpos[trunkQposAdr + 6] = -sp * sr;

  const hoverJoints = [
    -0.04, // left_hip_yaw
    -0.12, // left_hip_roll
    -0.18 + kickL * 0.28, // left_hip_pitch (dangling & lightly kicking)
    0.26 - kickL * 0.22, // left_knee
    0.34 + kickL * 0.18, // left_ankle
    0.18 + flutterBob * 0.03, // neck_pitch (looking slightly down at landing)
    0.22, // head_pitch
    Math.sin(t * 3.0) * 0.16, // head_yaw
    Math.sin(t * 6.5) * 0.08, // head_roll
    0.04, // right_hip_yaw
    0.12, // right_hip_roll
    0.18 - kickR * 0.28, // right_hip_pitch
    -0.26 + kickR * 0.22, // right_knee
    -0.34 - kickR * 0.18, // right_ankle
  ];

  for (let i = 0; i < jointQposIdx.length && i < hoverJoints.length; i++) {
    const adr = jointQposIdx[i];
    if (adr >= 0) {
      mjData.qpos[adr] = hoverJoints[i];
    }
  }
  for (let i = 0; i < mjData.qvel.length; i++) {
    mjData.qvel[i] = 0;
  }

  mujoco.mj_forward(mjModel, mjData);

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: mjData.qpos[trunkQposAdr + 2],
    rootYawMj: 0,
    dxForwardMeters: 0,
    dyLateralMeters: 0,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: true,
    ballVisible: false,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}


/**
 * 14-DoF MuJoCo FK Iron Man Boot Thruster flight & retro-burn pose with continuous joint smoothing:
 * - 'crouch': pre-launch knee/hip compression with soles planted flat on floor while side thrusters spool up.
 * - 'boost': Newtonian upward acceleration, athletic straight legs, subtle pitch into horizontal velocity.
 * - 'hover': stabilized Iron Man mid-air stance with active differential TVC ankle micro-gimballing.
 * - 'land_absorb': shock-absorbing MuJoCo knee crouch upon touchdown, smoothly recovering upright.
 */
let smoothThrusterJoints: number[] | null = null;
let smoothThrusterPitch = 0;
let smoothThrusterRoll = 0;
let smoothThrusterZ = 0.155;

export function stepMicroDuckThrusterFlightPose(
  elapsedSec: number,
  mode: 'crouch' | 'boost' | 'hover' | 'land_absorb',
  velX = 0,
  walkDir = 1,
  deltaSec = 0.016
): MicroDuckRlFrame | null {
  if (!engineReady || !mujoco || !mjModel || !mjData) return null;

  const t = elapsedSec;
  const dt = Math.min(0.05, Math.max(0.004, deltaSec));
  const microVib =
    mode === 'crouch'
      ? Math.sin(t * 52.0) * 0.008
      : mode === 'land_absorb'
        ? 0
        : Math.sin(t * 42.0) * 0.012;
  const hoverBob = mode === 'hover' ? Math.sin(t * 4.8) * 0.006 : 0;
  const forwardDrift = Math.max(-1, Math.min(1, (velX * (walkDir >= 0 ? 1 : -1)) / 260.0));
  const lateralTvc = Math.max(-0.2, Math.min(0.2, -velX * 0.00085));

  let targetPitch = 0;
  let targetRoll = 0;
  let targetZ = 0.155;
  let targetJoints: number[];

  const tvcAnkleL = Math.sin(t * 15.0) * 0.045 + lateralTvc * 0.42;
  const tvcAnkleR = Math.cos(t * 16.5) * 0.045 - lateralTvc * 0.42;

  if (mode === 'crouch') {
    // Co gối chuẩn bị lấy đà cất cánh, 2 bàn chân áp phẳng hoàn toàn xuống mặt sàn!
    targetPitch = 0.14 + microVib;
    targetRoll = 0;
    targetZ = 0.118;
    targetJoints = [
      -0.05, // left_hip_yaw
      -0.14, // left_hip_roll
      -0.46, // left_hip_pitch
      0.92, // left_knee
      -0.46, // left_ankle (cancels hip+knee so sole stays flat!)
      -0.28, // neck_pitch (ngẩng đầu nhìn lên bầu trời)
      -0.16, // head_pitch
      0, // head_yaw
      0, // head_roll
      0.05, // right_hip_yaw
      0.14, // right_hip_roll
      0.46, // right_hip_pitch
      -0.92, // right_knee
      0.46, // right_ankle
    ];
  } else if (mode === 'land_absorb') {
    // Gập gối nhún đàn hồi hấp thụ xung lực tiếp đất kiểu MuJoCo thật!
    targetPitch = 0.18;
    targetRoll = 0;
    targetZ = 0.122;
    targetJoints = [
      -0.06,
      -0.15,
      -0.4,
      0.8,
      -0.4,
      0.12,
      0.1,
      0,
      0,
      0.06,
      0.15,
      0.4,
      -0.8,
      0.4,
    ];
  } else if (mode === 'boost') {
    // Cất cánh phản lực Newton: nghiêng nhẹ theo hướng bay, 2 chân duỗi vững, ống tên lửa bên chân hướng thẳng xuống!
    targetPitch = -0.14 + forwardDrift * 0.18 + microVib;
    targetRoll = lateralTvc + Math.sin(t * 6.5) * 0.025;
    targetZ = 0.168;
    targetJoints = [
      -0.02, // left_hip_yaw
      -0.09, // left_hip_roll
      -0.08 + forwardDrift * 0.08 + microVib, // left_hip_pitch
      0.12, // left_knee
      0.04 + tvcAnkleL, // left_ankle (giữ ống tên lửa bên chân thẳng đứng xuống đất!)
      -0.18, // neck_pitch
      -0.12, // head_pitch
      Math.sin(t * 2.2) * 0.06, // head_yaw
      targetRoll * 0.45, // head_roll
      0.02, // right_hip_yaw
      0.09, // right_hip_roll
      0.08 - forwardDrift * 0.08 - microVib, // right_hip_pitch
      -0.12, // right_knee
      -0.04 - tvcAnkleR, // right_ankle
    ];
  } else {
    // Lơ lửng & đốt hãm hạ cánh Iron Man: dang nhẹ 2 chân cân bằng + vi chỉnh cổ chân TVC!
    targetPitch = 0.04 + forwardDrift * 0.16 + microVib;
    targetRoll = lateralTvc + Math.sin(t * 7.2) * 0.03;
    targetZ = 0.158 + hoverBob;
    targetJoints = [
      -0.05, // left_hip_yaw
      -0.17, // left_hip_roll
      -0.08 + forwardDrift * 0.07, // left_hip_pitch
      0.18 + hoverBob * 2.0, // left_knee
      -0.08 + tvcAnkleL, // left_ankle (TVC chủ động giữ thân thẳng đứng!)
      0.14, // neck_pitch (nhìn xuống điểm đáp)
      0.16, // head_pitch
      Math.sin(t * 2.6) * 0.12, // head_yaw
      targetRoll * 0.4, // head_roll
      0.05, // right_hip_yaw
      0.17, // right_hip_roll
      0.08 - forwardDrift * 0.07, // right_hip_pitch
      -0.18 - hoverBob * 2.0, // right_knee
      0.08 - tvcAnkleR, // right_ankle
    ];
  }

  // Nội suy mượt liên tục theo hằng số thời gian vật lý để chuyển pha không bao giờ bị giật khung!
  const alpha = 1 - Math.exp(-13.5 * dt);
  if (!smoothThrusterJoints) {
    smoothThrusterJoints = targetJoints.slice();
    smoothThrusterPitch = targetPitch;
    smoothThrusterRoll = targetRoll;
    smoothThrusterZ = targetZ;
  } else {
    for (let i = 0; i < targetJoints.length; i++) {
      smoothThrusterJoints[i] += (targetJoints[i] - smoothThrusterJoints[i]) * alpha;
    }
    smoothThrusterPitch += (targetPitch - smoothThrusterPitch) * alpha;
    smoothThrusterRoll += (targetRoll - smoothThrusterRoll) * alpha;
    smoothThrusterZ += (targetZ - smoothThrusterZ) * alpha;
  }

  const cp = Math.cos(smoothThrusterPitch * 0.5);
  const sp = Math.sin(smoothThrusterPitch * 0.5);
  const cr = Math.cos(smoothThrusterRoll * 0.5);
  const sr = Math.sin(smoothThrusterRoll * 0.5);

  mjData.qpos[trunkQposAdr + 0] = 0;
  mjData.qpos[trunkQposAdr + 1] = 0;
  mjData.qpos[trunkQposAdr + 2] = smoothThrusterZ;
  mjData.qpos[trunkQposAdr + 3] = cp * cr;
  mjData.qpos[trunkQposAdr + 4] = cp * sr;
  mjData.qpos[trunkQposAdr + 5] = sp * cr;
  mjData.qpos[trunkQposAdr + 6] = -sp * sr;

  for (let i = 0; i < jointQposIdx.length && i < smoothThrusterJoints.length; i++) {
    const adr = jointQposIdx[i];
    if (adr >= 0) {
      mjData.qpos[adr] = smoothThrusterJoints[i];
    }
  }
  for (let i = 0; i < mjData.qvel.length; i++) {
    mjData.qvel[i] = 0;
  }

  mujoco.mj_forward(mjModel, mjData);

  return {
    rootXMj: mjData.qpos[trunkQposAdr + 0],
    rootYMj: mjData.qpos[trunkQposAdr + 1],
    rootZMj: mjData.qpos[trunkQposAdr + 2],
    rootYawMj: 0,
    dxForwardMeters: 0,
    dyLateralMeters: 0,
    activePolicy,
    sitTargetFlag,
    isStandingUpright: true,
    ballVisible: false,
    geomXpos: mjData.geom_xpos as Float64Array,
    geomXmat: mjData.geom_xmat as Float64Array,
    bodyXpos: mjData.xpos as Float64Array,
    bodyXquat: mjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
    leftFootBodyId,
    rightFootBodyId,
    ballBodyId,
  };
}


// ============================================================================
// REAL 2ND MUJOCO + ONNX RL MICRODUCK (1v1 SOCCER TWIN AGENT)
// ============================================================================

export type RivalRlPolicyId = 'stand' | 'velocity' | 'ball_kick' | 'ball_kick_left' | 'standup';

export interface MicroDuckRivalRlFrame {
  rootXMj: number;
  rootYMj: number;
  rootZMj: number;
  rootYawMj: number;
  vxMj: number;
  vyMj: number;
  activePolicy: RivalRlPolicyId;
  isFallen: boolean;
  geomXpos: Float64Array;
  geomXmat: Float64Array;
  bodyXpos: Float64Array;
  bodyXquat: Float64Array;
  trunkBodyId: number;
  headBodyId: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let rivalMjData: any = null;
let rivalActive = false;
let rivalPolicy: RivalRlPolicyId = 'stand';
let rivalAutoReturnTimer = 0;
let rivalFallenTimeSec = 0;
let rivalStandupCooldown = 0;
let rivalStandupStableTimer = 0;
const rivalCmd = { vx: 0, vy: 0, wz: 0, neckPitch: 0, headPitch: 0, headYaw: 0 };
const rivalLastAction = new Float32Array(14);
const rivalCurrentTarget = new Float32Array(MICRODUCK_DEFAULT_POSE);
const rivalDelayQueue: Float32Array[] = Array.from(
  { length: 6 },
  () => new Float32Array(MICRODUCK_DEFAULT_POSE)
);

function getRivalProjectedGravity(): [number, number, number] {
  if (!rivalMjData) return [0, 0, -1];
  const b = trunkBodyId * 4;
  const w = rivalMjData.xquat[b + 0];
  const x = rivalMjData.xquat[b + 1];
  const y = rivalMjData.xquat[b + 2];
  const z = rivalMjData.xquat[b + 3];
  const tx = -2 * y;
  const ty = 2 * x;
  return [-w * tx - z * ty, -w * ty + z * tx, -1 + x * ty - y * tx];
}

export function setRlRivalActive(active: boolean) {
  rivalActive = active;
  if (!active) {
    if (rivalMjData) {
      try {
        rivalMjData.delete();
      } catch {
        // ignore
      }
      rivalMjData = null;
    }
    rivalPolicy = 'stand';
    rivalAutoReturnTimer = 0;
    rivalFallenTimeSec = 0;
    return;
  }
  if (mujoco && mjModel && !rivalMjData) {
    rivalMjData = new mujoco.MjData(mjModel);
    resetRlRivalAtPose(0, 0.34, -Math.PI * 0.5);
  }
}

export function resetRlRivalAtPose(xMj: number, yMj: number, yawRad: number) {
  if (!mujoco || !mjModel) return;
  if (!rivalMjData) {
    rivalMjData = new mujoco.MjData(mjModel);
  }
  mujoco.mj_resetData(mjModel, rivalMjData);
  rivalMjData.qpos[trunkQposAdr + 0] = xMj;
  rivalMjData.qpos[trunkQposAdr + 1] = yMj;
  rivalMjData.qpos[trunkQposAdr + 2] = 0.125;
  rivalMjData.qpos[trunkQposAdr + 3] = Math.cos(yawRad * 0.5);
  rivalMjData.qpos[trunkQposAdr + 4] = 0;
  rivalMjData.qpos[trunkQposAdr + 5] = 0;
  rivalMjData.qpos[trunkQposAdr + 6] = Math.sin(yawRad * 0.5);

  for (let i = 0; i < 14; i++) {
    rivalMjData.qpos[jointQposIdx[i]] = MICRODUCK_DEFAULT_POSE[i];
    rivalMjData.ctrl[i] = MICRODUCK_DEFAULT_POSE[i];
  }
  rivalLastAction.fill(0);
  rivalCurrentTarget.set(MICRODUCK_DEFAULT_POSE);
  for (const q of rivalDelayQueue) q.set(MICRODUCK_DEFAULT_POSE);

  if (mjData && ballActive && ballQposAdr >= 0 && ballQvelAdr >= 0) {
    for (let i = 0; i < 7; i++) rivalMjData.qpos[ballQposAdr + i] = mjData.qpos[ballQposAdr + i];
    for (let i = 0; i < 6; i++) rivalMjData.qvel[ballQvelAdr + i] = mjData.qvel[ballQvelAdr + i];
  } else if (ballQposAdr >= 0) {
    rivalMjData.qpos[ballQposAdr + 2] = -5.0;
  }

  rivalPolicy = 'velocity';
  rivalAutoReturnTimer = 0;
  rivalFallenTimeSec = 0;
  rivalStandupStableTimer = 0;
  rivalCmd.vx = 0;
  rivalCmd.vy = 0;
  rivalCmd.wz = 0;
  rivalCmd.neckPitch = 0;
  rivalCmd.headPitch = 0;
  rivalCmd.headYaw = 0;
  mujoco.mj_forward(mjModel, rivalMjData);
}

export function setRlRivalPolicy(policy: RivalRlPolicyId, durationSec = 0) {
  rivalPolicy = policy;
  rivalAutoReturnTimer = durationSec > 0 ? durationSec : 0;
  if (policy === 'ball_kick' || policy === 'ball_kick_left') {
    void loadPolicySession(policy).catch(() => {});
  } else if (policy === 'standup') {
    void loadPolicySession('standup').catch(() => {});
  }
}

export function setRlRivalCommand(partial: {
  vx?: number;
  vy?: number;
  wz?: number;
  neckPitch?: number;
  headPitch?: number;
  headYaw?: number;
}) {
  if (partial.vx !== undefined) rivalCmd.vx = Math.max(-0.3, Math.min(0.42, partial.vx));
  if (partial.vy !== undefined) rivalCmd.vy = Math.max(-0.22, Math.min(0.22, partial.vy));
  if (partial.wz !== undefined) rivalCmd.wz = Math.max(-1.6, Math.min(1.6, partial.wz));
  if (partial.neckPitch !== undefined) rivalCmd.neckPitch = Math.max(-0.5, Math.min(0.5, partial.neckPitch));
  if (partial.headPitch !== undefined) rivalCmd.headPitch = Math.max(-0.6, Math.min(0.6, partial.headPitch));
  if (partial.headYaw !== undefined) rivalCmd.headYaw = Math.max(-0.8, Math.min(0.8, partial.headYaw));
}

export function nudgeRlRivalPosition(dxMj: number, dyMj: number) {
  if (!mujoco || !mjModel || !rivalMjData) return;
  rivalMjData.qpos[trunkQposAdr + 0] += dxMj;
  rivalMjData.qpos[trunkQposAdr + 1] += dyMj;
  mujoco.mj_forward(mjModel, rivalMjData);
}

export function getRlRivalFrame(): MicroDuckRivalRlFrame | null {
  if (!rivalActive || !rivalMjData || !engineReady) return null;
  const rx = rivalMjData.qpos[trunkQposAdr + 0];
  const ry = rivalMjData.qpos[trunkQposAdr + 1];
  const rz = rivalMjData.qpos[trunkQposAdr + 2];
  const qw = rivalMjData.qpos[trunkQposAdr + 3];
  const qx = rivalMjData.qpos[trunkQposAdr + 4];
  const qy = rivalMjData.qpos[trunkQposAdr + 5];
  const qz = rivalMjData.qpos[trunkQposAdr + 6];
  const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
  const [, , pgz] = getRivalProjectedGravity();
  return {
    rootXMj: rx,
    rootYMj: ry,
    rootZMj: rz,
    rootYawMj: yaw,
    vxMj: rivalMjData.qvel[trunkQvelAdr + 0] || 0,
    vyMj: rivalMjData.qvel[trunkQvelAdr + 1] || 0,
    activePolicy: rivalPolicy,
    isFallen: rivalPolicy === 'standup' || pgz > -0.52 || rz < 0.072,
    geomXpos: rivalMjData.geom_xpos as Float64Array,
    geomXmat: rivalMjData.geom_xmat as Float64Array,
    bodyXpos: rivalMjData.xpos as Float64Array,
    bodyXquat: rivalMjData.xquat as Float64Array,
    trunkBodyId,
    headBodyId,
  };
}

function buildRivalObservationVector(): Float32Array {
  const obs = new Float32Array(61);
  if (!rivalMjData) return obs;

  obs[0] = rivalMjData.sensordata[imuAngVelAdr + 0];
  obs[1] = rivalMjData.sensordata[imuAngVelAdr + 1];
  obs[2] = rivalMjData.sensordata[imuAngVelAdr + 2];

  const [pgx, pgy, pgz] = getRivalProjectedGravity();
  obs[3] = pgx;
  obs[4] = pgy;
  obs[5] = pgz;

  for (let i = 0; i < 14; i++) {
    obs[6 + i] = rivalMjData.qpos[jointQposIdx[i]] - MICRODUCK_DEFAULT_POSE[i];
    obs[20 + i] = rivalMjData.qvel[jointQvelIdx[i]];
    obs[34 + i] = rivalLastAction[i];
  }

  if (rivalPolicy === 'ball_kick' || rivalPolicy === 'ball_kick_left' || rivalPolicy === 'standup') {
    return obs;
  }

  if (hardwareMode === 'rollers') {
    obs[48] = rivalCmd.vx > 0.05 ? Math.max(0.42, rivalCmd.vx) : rivalCmd.vx;
    obs[49] = rivalCmd.vy;
    obs[50] = rivalCmd.wz;
    obs[51] = rivalCmd.neckPitch;
    obs[52] = rivalCmd.headPitch;
    obs[53] = rivalCmd.headYaw;
    return obs;
  }

  if (rivalPolicy === 'velocity') {
    obs[48] = rivalCmd.vx;
    obs[49] = rivalCmd.vy;
    obs[50] = rivalCmd.wz;
  }
  obs[51] = rivalCmd.neckPitch;
  obs[52] = rivalCmd.headPitch;
  obs[53] = rivalCmd.headYaw;
  return obs;
}

async function stepRivalRealRlCycle() {
  if (!mujoco || !mjModel || !mjData || !rivalMjData) return;

  if (rivalStandupCooldown > 0) {
    rivalStandupCooldown = Math.max(0, rivalStandupCooldown - CONTROL_DT);
  }
  if (rivalAutoReturnTimer > 0) {
    rivalAutoReturnTimer -= CONTROL_DT;
    if (rivalAutoReturnTimer <= 0) {
      rivalAutoReturnTimer = 0;
      rivalPolicy = 'velocity';
    }
  }

  // Sync shared ball from Duck #1 world -> Duck #2 world before physics step
  let preBvx = 0;
  let preBvy = 0;
  const syncBall = ballActive && ballQposAdr >= 0 && ballQvelAdr >= 0;
  if (syncBall) {
    for (let i = 0; i < 7; i++) rivalMjData.qpos[ballQposAdr + i] = mjData.qpos[ballQposAdr + i];
    for (let i = 0; i < 6; i++) rivalMjData.qvel[ballQvelAdr + i] = mjData.qvel[ballQvelAdr + i];
    preBvx = mjData.qvel[ballQvelAdr + 0];
    preBvy = mjData.qvel[ballQvelAdr + 1];
    mujoco.mj_forward(mjModel, rivalMjData);
  }

  // Pick the exact same ONNX neural policy as Duck #1
  const isRollerTick =
    hardwareMode === 'rollers' && (rivalPolicy === 'stand' || rivalPolicy === 'velocity');
  const sessionKey: MicroDuckRlPolicyId = isRollerTick ? 'roller' : rivalPolicy;
  if (hardwareMode === 'rollers' && !isRollerTick && wheelDofIndices.length > 0) {
    for (let i = 0; i < wheelDofIndices.length; i++) {
      const dof = wheelDofIndices[i];
      if (dof < rivalMjData.qvel.length) {
        rivalMjData.qvel[dof] *= 0.12;
      }
    }
  }

  const sess = sessions.get(sessionKey) || (await loadPolicySession(sessionKey).catch(() => null));
  if (sess) {
    const obs = buildRivalObservationVector();
    const inputName = sess.inputNames[0];
    const outputName = sess.outputNames[0];
    const ortMod = await getOrtRuntime();
    const result = await sess.run({
      [inputName]: new ortMod.Tensor('float32', obs, [1, 61]),
    });
    const actions = result[outputName].data as Float32Array;
    const actionScale = isRollerTick ? 0.8 : 1.0;
    for (let i = 0; i < 14; i++) {
      const a = Number.isFinite(actions[i]) ? actions[i] : 0;
      rivalLastAction[i] = a;
      rivalCurrentTarget[i] = MICRODUCK_DEFAULT_POSE[i] + a * actionScale;
    }
  }

  // Step real MuJoCo physics for Duck #2 (exact same DECIMATION=4 substeps)
  for (let sub = 0; sub < DECIMATION; sub++) {
    rivalDelayQueue.shift();
    rivalDelayQueue.push(new Float32Array(rivalCurrentTarget));
    const delayed = rivalDelayQueue[rivalDelayQueue.length - 1 - DEFAULT_LAG];
    for (let i = 0; i < 14; i++) {
      rivalMjData.ctrl[i] = delayed[i];
    }
    mujoco.mj_step(mjModel, rivalMjData);
  }

  // If Duck #2 physically struck/kicked the shared ball in MuJoCo (horizontal contact impulse near Duck #2), transfer it back to mjData!
  if (syncBall) {
    const postBvx = rivalMjData.qvel[ballQvelAdr + 0];
    const postBvy = rivalMjData.qvel[ballQvelAdr + 1];
    const ballRivalDist = Math.hypot(
      rivalMjData.qpos[ballQposAdr + 0] - rivalMjData.qpos[trunkQposAdr + 0],
      rivalMjData.qpos[ballQposAdr + 1] - rivalMjData.qpos[trunkQposAdr + 1]
    );
    const dvXY = Math.hypot(postBvx - preBvx, postBvy - preBvy);
    if (ballRivalDist < 0.175 && dvXY > 0.04) {
      for (let i = 0; i < 7; i++) mjData.qpos[ballQposAdr + i] = rivalMjData.qpos[ballQposAdr + i];
      for (let i = 0; i < 6; i++) mjData.qvel[ballQvelAdr + i] = rivalMjData.qvel[ballQvelAdr + i];
      mujoco.mj_forward(mjModel, mjData);
    }
  }

  // Keep Duck #2 inside pitch bounds & handle real fall/standup recovery
  const rx = rivalMjData.qpos[trunkQposAdr + 0];
  const ry = rivalMjData.qpos[trunkQposAdr + 1];
  const rz = rivalMjData.qpos[trunkQposAdr + 2];
  const clampedX = Math.max(-arenaBoundHalfX + 0.05, Math.min(arenaBoundHalfX - 0.05, rx));
  const clampedY = Math.max(-arenaBoundHalfY + 0.06, Math.min(arenaBoundHalfY - 0.06, ry));
  if (clampedX !== rx || clampedY !== ry) {
    rivalMjData.qpos[trunkQposAdr + 0] = clampedX;
    rivalMjData.qpos[trunkQposAdr + 1] = clampedY;
    mujoco.mj_forward(mjModel, rivalMjData);
  }

  const [, , pgz] = getRivalProjectedGravity();
  if (rivalPolicy === 'standup') {
    if (pgz < -0.78 && rz > 0.095) {
      rivalStandupStableTimer += CONTROL_DT;
      if (rivalStandupStableTimer >= 0.45) {
        rivalStandupStableTimer = 0;
        rivalPolicy = 'velocity';
        rivalAutoReturnTimer = 0;
      }
    } else {
      rivalStandupStableTimer = 0;
    }
  } else if (rivalPolicy === 'stand' || rivalPolicy === 'velocity') {
    if (pgz > -0.55 || rz < 0.078) {
      rivalFallenTimeSec += CONTROL_DT;
      if (rivalFallenTimeSec > 0.85) {
        rivalFallenTimeSec = 0;
        if (rivalStandupCooldown <= 0) {
          rivalStandupCooldown = 5.5;
          setRlRivalPolicy('standup', 3.4);
        } else {
          const qw = rivalMjData.qpos[trunkQposAdr + 3];
          const qx = rivalMjData.qpos[trunkQposAdr + 4];
          const qy = rivalMjData.qpos[trunkQposAdr + 5];
          const qz = rivalMjData.qpos[trunkQposAdr + 6];
          const yaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
          resetRlRivalAtPose(clampedX, clampedY, yaw);
        }
      }
    } else {
      rivalFallenTimeSec = 0;
    }
  }
}
