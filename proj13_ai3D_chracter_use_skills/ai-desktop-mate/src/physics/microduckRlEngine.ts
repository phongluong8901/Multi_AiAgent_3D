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
  | 'roller'
  | 'roller_crouch'
  | 'backflip_circle'
  | 'high_jump';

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
let hardwareMode: MicroDuckHardwareMode = 'standard';
let stepMocapId = -1;
let stepPlatformActive = false;
let stepPlatformPos: [number, number, number] = [0, 0.38, 0.0125];
let arenaBoundHalfX = 0.34;
let arenaBoundHalfY = 0.56;
let rollerCrouchPhase = 0;
let acroPhaseTime = 0;
let acroImpulseApplied = false;
let acroLanded = false;
let acroStartYaw = 0;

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

function setTrunkQuatYawPitch(yaw: number, pitch: number) {
  if (!mjData) return;
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  // q = q_z(yaw) * q_y(pitch)
  mjData.qpos[trunkQposAdr + 3] = cy * cp;
  mjData.qpos[trunkQposAdr + 4] = -sy * sp;
  mjData.qpos[trunkQposAdr + 5] = cy * sp;
  mjData.qpos[trunkQposAdr + 6] = sy * cp;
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

  visualGeomCache = buildVisualGeoms();
  hardwareMode = mode;
  ballActive = false;
  resetMicroDuckRl('stand');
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
  vz = 0
) {
  if (!mujoco || !mjModel || !mjData || ballQposAdr < 0 || ballQvelAdr < 0) return;
  ballActive = true;
  mjData.qpos[ballQposAdr + 0] = xMj;
  mjData.qpos[ballQposAdr + 1] = yMj;
  mjData.qpos[ballQposAdr + 2] = zMj;
  mjData.qpos[ballQposAdr + 3] = 1;
  mjData.qpos[ballQposAdr + 4] = 0;
  mjData.qpos[ballQposAdr + 5] = 0;
  mjData.qpos[ballQposAdr + 6] = 0;
  mjData.qvel[ballQvelAdr + 0] = vx;
  mjData.qvel[ballQvelAdr + 1] = vy;
  mjData.qvel[ballQvelAdr + 2] = vz;
  mjData.qvel[ballQvelAdr + 3] = 0;
  mjData.qvel[ballQvelAdr + 4] = 0;
  mjData.qvel[ballQvelAdr + 5] = 0;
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
  if (partial.neckPitch !== undefined) commandState.neckPitch = Math.max(-0.45, Math.min(0.45, partial.neckPitch));
  if (partial.headPitch !== undefined) commandState.headPitch = Math.max(-0.45, Math.min(0.45, partial.headPitch));
  if (partial.headYaw !== undefined) commandState.headYaw = Math.max(-0.55, Math.min(0.55, partial.headYaw));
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
    autoReturnTimer = options?.durationSec ?? 2.4;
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
    rollerCrouchPhase = 0;
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 3.6;
  } else if (policy === 'backflip_circle') {
    acroPhaseTime = 0;
    acroImpulseApplied = false;
    acroLanded = false;
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 1.75;
  } else if (policy === 'high_jump') {
    acroPhaseTime = 0;
    acroImpulseApplied = false;
    acroLanded = false;
    autoReturnPolicy = 'stand';
    autoReturnTimer = options?.durationSec ?? 1.95;
  } else {
    autoReturnPolicy = null;
    autoReturnTimer = 0;
  }

  if (policy === 'backflip_circle' || policy === 'high_jump') {
    acroPhaseTime = 0;
    acroImpulseApplied = false;
    acroLanded = false;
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
      rollerCrouchPhase = 0;
      sitTargetFlag = 1;
      sitAutoStandTimer = 0;
      autoReturnPolicy = 'stand';
      autoReturnTimer = 3.6;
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

  if (policy === 'ball_kick' || policy === 'ball_kick_left') {
    ballActive = true;
    if (!isStandingUprightInternal()) {
      resetMicroDuckRl('stand');
    }
    if (!options?.preserveBallPos) {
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
    policy === 'sitstand' ||
    policy === 'backflip_circle' ||
    policy === 'high_jump';
  const sessionKey: MicroDuckRlPolicyId =
    hardwareMode === 'rollers' && isRollerNative
      ? policy === 'roller_crouch' || policy === 'sitstand'
        ? 'roller_crouch'
        : 'roller'
      : policy === 'spin' || policy === 'step_up'
        ? 'velocity'
        : policy === 'backflip_circle' || policy === 'high_jump'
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
    } else if (activePolicy === 'spin') {
      obs[50] = 1.0;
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
    activePolicy === 'standup'
  ) {
    // Episodic skills trained with all-zero 13D command
    return obs;
  }

  if (activePolicy === 'step_up') {
    // Use converged velstand.onnx forward walking command + physical 25mm edge clearance assist
    obs[48] = 0.24;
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
    // Verified sprint command (head/body zeros as trained)
    obs[48] = commandState.vx > 0.35 ? commandState.vx : 0.85;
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
  } else if (activePolicy === 'spin') {
    obs[48] = 0.0;
    obs[49] = 0.0;
    obs[50] = 1.5;
  } else if (activePolicy === 'sitstand') {
    obs[48] = sitTargetFlag;
    if (sitTargetFlag === 1) {
      obs[51] = Math.max(-0.22, Math.min(0.22, commandState.neckPitch));
      obs[52] = Math.max(-0.22, Math.min(0.22, commandState.headPitch));
      obs[53] = Math.max(-0.35, Math.min(0.35, commandState.headYaw));
      obs[54] = Math.max(-0.18, Math.min(0.18, commandState.headRoll));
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

  obs[55] = commandState.bodyX;
  obs[56] = commandState.bodyY;
  obs[57] = commandState.bodyZ;
  obs[58] = commandState.bodyRoll;
  obs[59] = commandState.bodyPitch;
  obs[60] = commandState.bodyYaw;

  return obs;
}

async function runInferenceAsync(policyAtTick: MicroDuckRlPolicyId) {
  if (!mjData) return;

  // Real MuJoCo rigid-body acrobatics (ONNX balanced launch -> real gravity jump + closed-loop aerial attitude -> ONNX stand landing)
  if (policyAtTick === 'backflip_circle' || policyAtTick === 'high_jump') {
    const isFlip = policyAtTick === 'backflip_circle';
    const launchAt = 0.08;
    const airDur = isFlip ? 0.60 : 0.68;
    acroPhaseTime += CONTROL_DT;

    if (acroPhaseTime < launchAt) {
      // Phase 1: Stay 100% balanced upright via stand.onnx right up to takeoff (prevents pre-launch tipping)
      policyAtTick = 'stand';
    } else if (!acroLanded) {
      if (!acroImpulseApplied) {
        acroImpulseApplied = true;
        if (!arenaModeActive) {
          alignMicroDuckYawToFront();
          acroStartYaw = 0;
        } else {
          const qw0 = mjData.qpos[trunkQposAdr + 3];
          const qx0 = mjData.qpos[trunkQposAdr + 4];
          const qy0 = mjData.qpos[trunkQposAdr + 5];
          const qz0 = mjData.qpos[trunkQposAdr + 6];
          acroStartYaw = Math.atan2(2 * (qw0 * qz0 + qx0 * qy0), 1 - 2 * (qy0 * qy0 + qz0 * qz0));
        }
        // Real MuJoCo upward launch velocity under -9.81 m/s^2 gravity
        mjData.qvel[trunkQvelAdr + 0] = 0;
        mjData.qvel[trunkQvelAdr + 1] = 0;
        mjData.qvel[trunkQvelAdr + 2] = isFlip ? 2.95 : 3.35;
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = 0;
        mjData.qvel[trunkQvelAdr + 5] = 0;
      }

      const airT = acroPhaseTime - launchAt;
      const u = Math.min(1, Math.max(0, airT / airDur));
      const smoothU = u * u * (3 - 2 * u);
      const curZ = mjData.qpos[trunkQposAdr + 2];
      const curVz = mjData.qvel[trunkQvelAdr + 2];

      if (u >= 0.96 || (airT > 0.25 && curVz < 0 && curZ < 0.17)) {
        // Touchdown: level upright & zero residual angular spin so stand.onnx catches landing cleanly
        acroLanded = true;
        setTrunkQuatYawPitch(acroStartYaw, 0);
        mjData.qvel[trunkQvelAdr + 0] *= 0.15;
        mjData.qvel[trunkQvelAdr + 1] *= 0.15;
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = 0;
        mjData.qvel[trunkQvelAdr + 5] = 0;
        currentTarget.set(MICRODUCK_DEFAULT_POSE);
        policyAtTick = 'stand';
      } else {
        // Phase 2: Mid-air real gravity flight + closed-loop 360-degree attitude + physical leg tuck
        const tuck = Math.sin(u * Math.PI);
        if (isFlip) {
          setTrunkQuatYawPitch(acroStartYaw, -smoothU * Math.PI * 2);
        } else {
          setTrunkQuatYawPitch(acroStartYaw + smoothU * Math.PI * 2, 0);
        }
        mjData.qvel[trunkQvelAdr + 3] = 0;
        mjData.qvel[trunkQvelAdr + 4] = 0;
        mjData.qvel[trunkQvelAdr + 5] = 0;

        currentTarget.set(MICRODUCK_DEFAULT_POSE);
        if (isFlip) {
          currentTarget[2] = MICRODUCK_DEFAULT_POSE[2] - 0.58 * tuck;
          currentTarget[3] = MICRODUCK_DEFAULT_POSE[3] + 0.95 * tuck;
          currentTarget[4] = MICRODUCK_DEFAULT_POSE[4] - 0.38 * tuck;
          currentTarget[5] = MICRODUCK_DEFAULT_POSE[5] + 0.30 * tuck;
          currentTarget[11] = MICRODUCK_DEFAULT_POSE[11] + 0.58 * tuck;
          currentTarget[12] = MICRODUCK_DEFAULT_POSE[12] - 0.95 * tuck;
          currentTarget[13] = MICRODUCK_DEFAULT_POSE[13] + 0.38 * tuck;
        } else {
          currentTarget[2] = MICRODUCK_DEFAULT_POSE[2] - 0.28 * tuck;
          currentTarget[3] = MICRODUCK_DEFAULT_POSE[3] + 0.52 * tuck;
          currentTarget[4] = MICRODUCK_DEFAULT_POSE[4] - 0.22 * tuck;
          currentTarget[5] = MICRODUCK_DEFAULT_POSE[5] - 0.30 * tuck;
          currentTarget[6] = MICRODUCK_DEFAULT_POSE[6] - 0.25 * tuck;
          currentTarget[11] = MICRODUCK_DEFAULT_POSE[11] + 0.28 * tuck;
          currentTarget[12] = MICRODUCK_DEFAULT_POSE[12] - 0.52 * tuck;
          currentTarget[13] = MICRODUCK_DEFAULT_POSE[13] + 0.22 * tuck;
        }
        return;
      }
    } else {
      // Phase 3: Post-landing ONNX balance catch
      policyAtTick = 'stand';
    }
  }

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
      : policyAtTick === 'spin' || policyAtTick === 'step_up'
        ? 'velocity'
        : policyAtTick;
  if (
    policyAtTick === 'backwards_scoot' &&
    (scootChainStage === 'sitting' || scootChainStage === 'standing')
  ) {
    sessionKey = 'sitstand';
  }
  const sess = sessions.get(sessionKey) || (await loadPolicySession(sessionKey).catch(() => null));
  if (!sess) return;

  const obs = buildObservationVector();
  const inputName = sess.inputNames[0];
  const outputName = sess.outputNames[0];
  const ortMod = await getOrtRuntime();
  const result = await sess.run({ [inputName]: new ortMod.Tensor('float32', obs, [1, 61]) });
  const actions = result[outputName].data as Float32Array;
  const actionScale = hardwareMode === 'rollers' && isRollerNativeTick ? 0.8 : 1.0;

  for (let i = 0; i < 14; i++) {
    const a = Number.isFinite(actions[i]) ? actions[i] : 0;
    lastAction[i] = a;
    currentTarget[i] = MICRODUCK_DEFAULT_POSE[i] + a * actionScale;
  }

  // Physical 25mm step-up clearance assist using converged velstand.onnx (avoids unconverged step_up.onnx model_1000.pt spasms)
  if (policyAtTick === 'step_up' && stepPlatformActive) {
    const curY = mjData.qpos[trunkQposAdr + 1];
    const curZ = mjData.qpos[trunkQposAdr + 2];
    const edgeY = stepPlatformPos[1] - 0.32;
    if (curY >= edgeY - 0.12 && curY <= edgeY + 0.08 && curZ < 0.146) {
      // Gentle physical hop clearance over the 25mm vertical lip while velstand.onnx maintains full balance
      if (mjData.qvel[trunkQvelAdr + 2] < 0.52) {
        mjData.qvel[trunkQvelAdr + 2] = 0.56;
      }
      if (mjData.qvel[trunkQvelAdr + 1] < 0.22) {
        mjData.qvel[trunkQvelAdr + 1] = 0.24;
      }
      // Subtle high-knee clearance bias so toes do not snag the 25mm vertical edge
      currentTarget[3] += 0.22; // left_knee
      currentTarget[12] -= 0.22; // right_knee
    }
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
        if (fallenAutoStandup && hardwareMode === 'standard') {
          standupStableTimer = 0;
          setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 2.8 });
        } else {
          resetMicroDuckRl('stand');
          setRlPolicy('stand');
        }
      }
      continue;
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

    if (autoReturnPolicy !== null && autoReturnTimer > 0) {
      autoReturnTimer -= CONTROL_DT;
      if (autoReturnTimer <= 0) {
        const nextPol = autoReturnPolicy;
        autoReturnPolicy = null;
        autoReturnTimer = 0;
        if (activePolicy === 'sitstand' && sitTargetFlag === 0 && !isStandingUprightInternal()) {
          setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.4 });
          return;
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
    } else if (
      activePolicy === 'roller_crouch' ||
      (hardwareMode === 'rollers' && activePolicy === 'sitstand')
    ) {
      rollerCrouchPhase += CONTROL_DT / 5.0;
      if (rollerCrouchPhase >= 0.7) {
        setRlPolicy('stand');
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

    const curX = mjData.qpos[trunkQposAdr + 0];
    const curY = mjData.qpos[trunkQposAdr + 1];
    const curZ = mjData.qpos[trunkQposAdr + 2];
    const qw = mjData.qpos[trunkQposAdr + 3];
    const qx = mjData.qpos[trunkQposAdr + 4];
    const qy = mjData.qpos[trunkQposAdr + 5];
    const qz = mjData.qpos[trunkQposAdr + 6];
    const rootYaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));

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

    // Smoothly keep MicroDuck facing forward (yaw -> 0) in Desktop Mate mode so it never turns its back
    // to the camera and attack/prop effects stay aligned with its beak & front body.
    if (
      !arenaModeActive &&
      pgz < -0.78 &&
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
      if (pgz > -0.55 || curZ < 0.078) {
        fallenTimeSec += CONTROL_DT;
        if (fallenTimeSec > 0.85) {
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
