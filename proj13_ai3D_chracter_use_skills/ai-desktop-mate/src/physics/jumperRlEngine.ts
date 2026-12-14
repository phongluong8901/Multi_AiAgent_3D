/**
 * jumperRlEngine.ts - Real MuJoCo WASM + Official KingKongRobotics WebFsm WASM + ONNX Runtime Web
 *
 * Drives the 22-DoF Jumper crab-like hexapod (`KingKongRobotics/jumper`) using:
 * - `public/jumper_rl/scene_desktop.xml` (200 Hz MuJoCo WASM with HYBRID_COLLISION & 22 torque motors)
 * - `public/jumper_rl/bundle/runtime/web/controller.js` + `controller.wasm` (official Rust WebFsm)
 * - 11 pretrained ONNX policies across 12 modes (`locomotion`, `jump`, `claw_left`, `claw_right`,
 *   `dance_crab`, `dance_brazilian`, `dance_dream_wings`, `dance_maze`,
 *   `gesture_bow`, `gesture_hello`, `gesture_paw`, `gesture_salute`)
 */
import type { MainModule, MjData, MjModel } from '@mujoco/mujoco';
import type * as ort from 'onnxruntime-web/wasm';

let ortRuntimePromise: Promise<typeof import('onnxruntime-web/wasm')> | null = null;
function getOrtRuntime(): Promise<typeof import('onnxruntime-web/wasm')> {
  if (!ortRuntimePromise) {
    ortRuntimePromise = import('onnxruntime-web/wasm');
  }
  return ortRuntimePromise;
}
import { getSharedMujocoModule } from './mujocoShared';
import initJumperController, { WebFsm } from './jumperController.js';

export type JumperSkillId =
  | 'locomotion'
  | 'jump'
  | 'claw_left'
  | 'claw_right'
  | 'dance_crab'
  | 'dance_brazilian'
  | 'dance_dream_wings'
  | 'dance_maze'
  | 'gesture_bow'
  | 'gesture_hello'
  | 'gesture_paw'
  | 'gesture_salute';

export type JumperGeomRole =
  | 'shell'
  | 'body'
  | 'claw'
  | 'leg'
  | 'foot'
  | 'sensor'
  | 'other';

export interface JumperVisualGeomDesc {
  geomId: number;
  bodyId: number;
  bodyName: string;
  geomName: string;
  role: JumperGeomRole;
  rgba: [number, number, number, number];
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface JumperRlCommand {
  vx: number;
  vy: number;
  wz: number;
}

export interface JumperRlFrame {
  rootXMj: number;
  rootYMj: number;
  rootZMj: number;
  rootYawMj: number;
  dxForwardMeters: number;
  dyLateralMeters: number;
  activeMode: JumperSkillId;
  fsmModeName: string;
  isRunningPolicy: boolean;
  isStandingUpright: boolean;
  geomXpos: Float64Array;
  geomXmat: Float64Array;
  bodyXpos: Float64Array;
  bodyXquat: Float64Array;
  baseBodyId: number;
  shellBodyId: number;
  displayBodyId: number;
}

interface JumperManifestJson {
  robot: string;
  sceneXml: string;
  bundleDir: string;
  stlFiles: string[];
  wireJointOrder: string[];
  mjcfJointOrder: string[];
  homeJointPos: Record<string, number>;
  standZ: number;
  modes: string[];
  models: Record<string, string>;
}

interface BundleManifestJson {
  runtimes: {
    web: {
      glue: string;
      wasm: string;
    };
  };
  modes: Record<
    string,
    {
      models: { onnx?: string };
      contract: string;
      trajectory?: string;
      observation: number;
      action: number;
    }
  >;
}

interface WebFsmBinding {
  name: string;
  pad?: string | null;
  key?: string | null;
  with?: string | null;
  on?: string | null;
  from?: string[];
}

interface WebFsmInstance {
  set_state(
    q: Float32Array,
    qd: Float32Array,
    tau: Float32Array,
    quat: Float32Array,
    gyro: Float32Array,
    nowUs: number
  ): void;
  set_command(vx: number, vy: number, wz: number, nowUs: number): void;
  setAxis(axis: string, value: number): void;
  setPad(button: string, down: boolean): void;
  padFrame(nowUs: number): void;
  tick(nowUs: number): string | undefined | null;
  observation(): Float32Array;
  resume(action: Float32Array): void;
  positions(): Float32Array;
  kp(): Float32Array;
  kd(): Float32Array;
  mode(): string;
  is_running_policy(): boolean;
  bindings(): string;
  letGo(nowUs: number): boolean;
  free?: () => void;
}

interface ControllerModule {
  default: (wasmUrl: string) => Promise<unknown>;
  WebFsm: typeof WebFsm;
}

const SIM_DT = 0.005; // 200 Hz matching scene_desktop.xml & locomotion.json
const EFFORT_LIMIT = 1.7464;
const MAX_SUBSTEPS_PER_FRAME = 6;
const STAND_Z_DEFAULT = 0.10647;

let initPromise: Promise<boolean> | null = null;
let ready = false;
let initError: string | null = null;

let mujoco: MainModule | null = null;
let mjModel: MjModel | null = null;
let mjData: MjData | null = null;
let controllerMod: ControllerModule | null = null;
let fsm: WebFsmInstance | null = null;

let manifestCache: JumperManifestJson | null = null;
let bundleConfigText = '';
let bundleContractsJson = '';
let bundleRobotJson = '';
let bundleTrajectoriesJson = '';
let bundleModeOnnxPaths = new Map<string, string>();
let bundleModeActionDims = new Map<string, number>();
let fsmBindings: WebFsmBinding[] = [];

const sessions = new Map<string, ort.InferenceSession>();
const sessionLoadPromises = new Map<string, Promise<ort.InferenceSession | null>>();

let wireJointCount = 22;
let wireQposAdr: number[] = [];
let wireDofAdr: number[] = [];
let wireActIdx: number[] = [];
let homeWirePos = new Float32Array(22);
let gyroSensorAdr = -1;

let baseBodyId = 1;
let shellBodyId = 2;
let displayBodyId = 3;
let visualGeoms: JumperVisualGeomDesc[] = [];

// Simulation state buffers (reused every tick for zero GC)
let simAccumulator = 0;
let simTickIndex = 0;
let inferInFlight = false;
let lastTargetPos = new Float32Array(22);
let lastKp = new Float32Array(22);
let lastKd = new Float32Array(22);
let stateQ = new Float32Array(22);
let stateQd = new Float32Array(22);
let stateTau = new Float32Array(22);
let stateQuat = new Float32Array(4);
let stateGyro = new Float32Array(3);

let prevRootX = 0;
let prevRootY = 0;
let currentModeName: JumperSkillId = 'locomotion';
let lastFsmModeStr = 'locomotion';
let lastRunningPolicy = false;
let fallenTicks = 0;

// Queued pad-button pulse to trigger FSM mode switches cleanly across ticks
interface PadPulse {
  buttons: string[];
  ticksRemaining: number;
  releaseMode?: boolean;
}
let activePulseQueue: PadPulse[] = [];

const commandState: JumperRlCommand = { vx: 0, vy: 0, wz: 0 };

let ortEnvInitPromise: Promise<void> | null = null;

async function ensureOrtEnv(): Promise<void> {
  const ortMod = await getOrtRuntime();
  ortMod.env.wasm.numThreads = 1;
  ortMod.env.wasm.proxy = false;
  if (ortMod.env.wasm.wasmBinary) return;
  if (!ortEnvInitPromise) {
    ortEnvInitPromise = (async () => {
      const resp = await fetch('/ort/ort-wasm-simd-threaded.wasm');
      if (!resp.ok) {
        throw new Error(`ORT WASM fetch failed: HTTP ${resp.status}`);
      }
      ortMod.env.wasm.wasmBinary = new Uint8Array(await resp.arrayBuffer());
    })().catch((err) => {
      ortEnvInitPromise = null;
      throw err;
    });
  }
  await ortEnvInitPromise;
}

function classifyJumperGeomRole(bodyName: string, geomName: string): JumperGeomRole {
  const n = `${bodyName} ${geomName}`.toLowerCase();
  if (n.includes('upper_shell')) return 'shell';
  if (n.includes('display') || n.includes('camera') || n.includes('tof')) return 'sensor';
  if (n.includes('finger') || n.includes('palm') || n.includes('forearm') || n.includes('upper_arm') || n.includes('shoulder')) {
    return 'claw';
  }
  if (n.includes('foot_tip')) return 'foot';
  if (n.includes('hip') || n.includes('thigh') || n.includes('calf')) return 'leg';
  if (n.includes('base_link')) return 'body';
  return 'other';
}

function decodeMuJoCoName(names: Uint8Array, adr: number): string {
  if (adr < 0 || adr >= names.length) return '';
  let end = adr;
  while (end < names.length && names[end] !== 0) end++;
  let out = '';
  for (let i = adr; i < end; i++) {
    out += String.fromCharCode(names[i]);
  }
  return out;
}

function ensureVfsDir(fs: MainModule['FS'], fullDir: string) {
  const parts = fullDir.split('/').filter(Boolean);
  let cur = '';
  for (const part of parts) {
    cur += '/' + part;
    try {
      fs.mkdir(cur);
    } catch {
      // already exists
    }
  }
}

async function loadOnnxSession(mode: string): Promise<ort.InferenceSession | null> {
  const relPath = bundleModeOnnxPaths.get(mode);
  if (!relPath) return null;
  const cached = sessions.get(relPath);
  if (cached) return cached;

  const inflight = sessionLoadPromises.get(relPath);
  if (inflight) return inflight;

  const url = `/jumper_rl/bundle/${relPath}`;
  const p = (async () => {
    try {
      await ensureOrtEnv();
      const ortMod = await getOrtRuntime();
      const sess = await ortMod.InferenceSession.create(url, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
      sessions.set(relPath, sess);
      console.info(`[JumperRL] Loaded ONNX policy for '${mode}': ${relPath}`);
      return sess;
    } catch (err) {
      console.warn(`[JumperRL] Failed to load ONNX '${url}':`, err);
      return null;
    } finally {
      sessionLoadPromises.delete(relPath);
    }
  })();
  sessionLoadPromises.set(relPath, p);
  return p;
}

function extractVisualGeoms(model: MjModel): JumperVisualGeomDesc[] {
  const list: JumperVisualGeomDesc[] = [];
  const names = model.names;
  const ngeom = model.ngeom;
  const mjMeshType = 7; // mjGEOM_MESH

  for (let g = 0; g < ngeom; g++) {
    const group = model.geom_group[g];
    const type = model.geom_type[g];
    if (group !== 2 || type !== mjMeshType) continue;

    const dataId = model.geom_dataid[g];
    if (dataId < 0 || dataId >= model.nmesh) continue;

    const vertAdr = model.mesh_vertadr[dataId];
    const vertNum = model.mesh_vertnum[dataId];
    const faceAdr = model.mesh_faceadr[dataId];
    const faceNum = model.mesh_facenum[dataId];
    if (vertNum <= 0 || faceNum <= 0) continue;

    const vertices = new Float32Array(vertNum * 3);
    vertices.set(model.mesh_vert.subarray(vertAdr * 3, (vertAdr + vertNum) * 3));

    const indices = new Uint32Array(faceNum * 3);
    const faceSlice = model.mesh_face.subarray(faceAdr * 3, (faceAdr + faceNum) * 3);
    for (let i = 0; i < faceSlice.length; i++) {
      indices[i] = faceSlice[i];
    }

    const bodyId = model.geom_bodyid[g];
    const bodyName = decodeMuJoCoName(names, model.name_bodyadr[bodyId]);
    const geomName = decodeMuJoCoName(names, model.name_geomadr[g]);
    const rgba: [number, number, number, number] = [
      model.geom_rgba[g * 4 + 0],
      model.geom_rgba[g * 4 + 1],
      model.geom_rgba[g * 4 + 2],
      model.geom_rgba[g * 4 + 3],
    ];

    list.push({
      geomId: g,
      bodyId,
      bodyName,
      geomName,
      role: classifyJumperGeomRole(bodyName, geomName),
      rgba,
      vertices,
      indices,
    });
  }
  return list;
}

function buildFreshWebFsm(): WebFsmInstance | null {
  if (!controllerMod) return null;
  if (fsm) {
    try {
      fsm.free?.();
    } catch {
      // ignore
    }
    fsm = null;
  }
  const inst = new controllerMod.WebFsm(
    bundleConfigText,
    bundleContractsJson,
    bundleRobotJson,
    0,
    bundleTrajectoriesJson
  );
  try {
    fsmBindings = JSON.parse(inst.bindings()) as WebFsmBinding[];
  } catch {
    fsmBindings = [];
  }
  return inst;
}

function normalizeSkillId(modeStr: string): JumperSkillId {
  const valid: Set<string> = new Set([
    'locomotion',
    'jump',
    'claw_left',
    'claw_right',
    'dance_crab',
    'dance_brazilian',
    'dance_dream_wings',
    'dance_maze',
    'gesture_bow',
    'gesture_hello',
    'gesture_paw',
    'gesture_salute',
  ]);
  return valid.has(modeStr) ? (modeStr as JumperSkillId) : 'locomotion';
}

function resetPhysicsPose() {
  if (!mujoco || !mjModel || !mjData) return;
  if (mjModel.nkey > 0) {
    mujoco.mj_resetDataKeyframe(mjModel, mjData, 0);
  } else {
    mujoco.mj_resetData(mjModel, mjData);
    mjData.qpos[2] = manifestCache?.standZ ?? STAND_Z_DEFAULT;
    mjData.qpos[3] = 1;
    for (let i = 0; i < wireJointCount; i++) {
      if (wireQposAdr[i] >= 0) {
        mjData.qpos[wireQposAdr[i]] = homeWirePos[i];
      }
    }
  }
  mjData.qvel.fill(0);
  mjData.ctrl.fill(0);
  mujoco.mj_forward(mjModel, mjData);

  prevRootX = mjData.qpos[0];
  prevRootY = mjData.qpos[1];
  lastTargetPos.set(homeWirePos);
  lastKp.fill(15.0);
  lastKd.fill(0.8);
  simAccumulator = 0;
  simTickIndex = 0;
  inferInFlight = false;
  fallenTicks = 0;
  activePulseQueue = [];
  currentModeName = 'locomotion';
  lastFsmModeStr = 'locomotion';
  lastRunningPolicy = false;
}

export async function initJumperRlEngine(): Promise<boolean> {
  if (ready) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const mj = await getSharedMujocoModule();
      mujoco = mj;

      const manifestRes = await fetch('/jumper_rl/manifest.json');
      if (!manifestRes.ok) {
        throw new Error(`Cannot fetch /jumper_rl/manifest.json (HTTP ${manifestRes.status})`);
      }
      const manifest = (await manifestRes.json()) as JumperManifestJson;
      manifestCache = manifest;

      // Mount scene XML and all STL meshes into MuJoCo VFS
      ensureVfsDir(mj.FS, '/jumper_rl');
      const xmlRes = await fetch(`/jumper_rl/${manifest.sceneXml}`);
      if (!xmlRes.ok) throw new Error(`Cannot fetch /jumper_rl/${manifest.sceneXml}`);
      mj.FS.writeFile(`/jumper_rl/${manifest.sceneXml}`, await xmlRes.text());

      // Fetch STLs in bounded concurrent batches
      const batchSize = 12;
      for (let i = 0; i < manifest.stlFiles.length; i += batchSize) {
        const chunk = manifest.stlFiles.slice(i, i + batchSize);
        await Promise.all(
          chunk.map(async (relPath) => {
            const vfsPath = `/jumper_rl/${relPath}`;
            const dir = vfsPath.substring(0, vfsPath.lastIndexOf('/'));
            ensureVfsDir(mj.FS, dir);
            const res = await fetch(vfsPath);
            if (!res.ok) throw new Error(`Missing mesh ${vfsPath}`);
            mj.FS.writeFile(vfsPath, new Uint8Array(await res.arrayBuffer()));
          })
        );
      }

      const loadedModel = mj.MjModel.mj_loadXML(`/jumper_rl/${manifest.sceneXml}`);
      mjModel = loadedModel;
      mjData = new mj.MjData(loadedModel);

      // Resolve body IDs
      const names = loadedModel.names;
      for (let b = 0; b < loadedModel.nbody; b++) {
        const bn = decodeMuJoCoName(names, loadedModel.name_bodyadr[b]);
        if (bn === 'base_link') baseBodyId = b;
        else if (bn === 'upper_shell_link') shellBodyId = b;
        else if (bn === 'display_module_link') displayBodyId = b;
      }

      // Resolve sensor adr for imu_ang_vel
      gyroSensorAdr = -1;
      for (let s = 0; s < loadedModel.nsensor; s++) {
        const sn = decodeMuJoCoName(names, loadedModel.name_sensoradr[s]);
        if (sn === 'imu_ang_vel') {
          gyroSensorAdr = loadedModel.sensor_adr[s];
          break;
        }
      }

      // Map wire_joint_order -> qposAdr, dofAdr, actuatorIdx
      const wireOrder = manifest.wireJointOrder;
      wireJointCount = wireOrder.length;
      wireQposAdr = new Array(wireJointCount).fill(-1);
      wireDofAdr = new Array(wireJointCount).fill(-1);
      wireActIdx = new Array(wireJointCount).fill(-1);
      homeWirePos = new Float32Array(wireJointCount);
      lastTargetPos = new Float32Array(wireJointCount);
      lastKp = new Float32Array(wireJointCount);
      lastKd = new Float32Array(wireJointCount);
      stateQ = new Float32Array(wireJointCount);
      stateQd = new Float32Array(wireJointCount);
      stateTau = new Float32Array(wireJointCount);

      const jntNameToIdx = new Map<string, number>();
      for (let j = 0; j < loadedModel.njnt; j++) {
        const jn = decodeMuJoCoName(names, loadedModel.name_jntadr[j]);
        if (jn) jntNameToIdx.set(jn, j);
      }
      const actNameToIdx = new Map<string, number>();
      for (let a = 0; a < loadedModel.nu; a++) {
        const an = decodeMuJoCoName(names, loadedModel.name_actuatoradr[a]);
        if (an) actNameToIdx.set(an, a);
      }

      for (let i = 0; i < wireJointCount; i++) {
        const jn = wireOrder[i];
        const jIdx = jntNameToIdx.get(jn) ?? -1;
        if (jIdx >= 0) {
          wireQposAdr[i] = loadedModel.jnt_qposadr[jIdx];
          wireDofAdr[i] = loadedModel.jnt_dofadr[jIdx];
        }
        wireActIdx[i] = actNameToIdx.get(`${jn}_act`) ?? i;
        homeWirePos[i] = manifest.homeJointPos[jn] ?? 0;
      }

      visualGeoms = extractVisualGeoms(loadedModel);

      // Load official KingKongRobotics WebFsm WASM + bundle contracts & trajectories
      const bundleRes = await fetch('/jumper_rl/bundle/bundle.json');
      if (!bundleRes.ok) throw new Error('Cannot fetch /jumper_rl/bundle/bundle.json');
      const bundleManifest = (await bundleRes.json()) as BundleManifestJson;

      const wasmUrl = `/jumper_rl/bundle/${bundleManifest.runtimes.web.wasm}`;
      await initJumperController(wasmUrl);
      controllerMod = { default: initJumperController, WebFsm };

      const [tomlRes, modeEntries] = await Promise.all([
        fetch('/jumper_rl/bundle/controller.toml'),
        Promise.all(
          Object.entries(bundleManifest.modes).map(async ([mode, entry]) => {
            const cRes = await fetch(`/jumper_rl/bundle/${entry.contract}`);
            const contract = await cRes.json();
            let trajText: string | null = null;
            if (entry.trajectory) {
              const tRes = await fetch(`/jumper_rl/bundle/${entry.trajectory}`);
              if (tRes.ok) trajText = await tRes.text();
            }
            return { mode, entry, contract, trajText };
          })
        ),
      ]);

      bundleConfigText = await tomlRes.text();
      const contractsObj: Record<string, any> = {};
      const trajectoriesObj: Record<string, string> = {};
      bundleModeOnnxPaths.clear();
      bundleModeActionDims.clear();

      for (const { mode, entry, contract, trajText } of modeEntries) {
        contractsObj[mode] = contract;
        if (trajText) trajectoriesObj[mode] = trajText;
        if (entry.models?.onnx) bundleModeOnnxPaths.set(mode, entry.models.onnx);
        bundleModeActionDims.set(mode, entry.action ?? contract?.action?.dim ?? 20);
      }

      const firstContract = contractsObj.locomotion || Object.values(contractsObj)[0];
      const maxHz = Math.max(
        ...Object.values(contractsObj).map((c: any) => Number(c?.control?.control_hz || 50))
      );
      const robotJsonObj = {
        joint_names: wireOrder,
        joint_pos_lo: wireOrder.map((j) => firstContract.joint_limits[j][0]),
        joint_pos_hi: wireOrder.map((j) => firstContract.joint_limits[j][1]),
        output_rate_hz: maxHz,
        reference_go_delay_s: 0.15,
      };

      bundleContractsJson = JSON.stringify(contractsObj);
      bundleRobotJson = JSON.stringify(robotJsonObj);
      bundleTrajectoriesJson = JSON.stringify(trajectoriesObj);

      fsm = buildFreshWebFsm();
      resetPhysicsPose();

      // Preload locomotion.onnx so walking works immediately on frame 1
      await loadOnnxSession('locomotion');

      ready = true;
      initError = null;
      console.info(
        `[JumperRL] Ready: ${visualGeoms.length} visual STLs, ${wireJointCount} DoF, ` +
          `${bundleModeOnnxPaths.size} ONNX modes (WebFsm WASM + MuJoCo WASM)`
      );
      return true;
    } catch (err) {
      initError = err instanceof Error ? err.message : String(err);
      console.error('[JumperRL] Init failed:', err);
      initPromise = null;
      return false;
    }
  })();

  return initPromise;
}

export function isJumperRlReady(): boolean {
  return ready;
}

export function getJumperRlError(): string | null {
  return initError;
}

export function getJumperVisualGeoms(): JumperVisualGeomDesc[] {
  return visualGeoms;
}

export function getActiveJumperSkill(): JumperSkillId {
  return currentModeName;
}

export function setJumperCommand(cmd: Partial<JumperRlCommand>) {
  if (typeof cmd.vx === 'number') commandState.vx = Math.max(-0.8, Math.min(0.8, cmd.vx));
  if (typeof cmd.vy === 'number') commandState.vy = Math.max(-0.8, Math.min(0.8, cmd.vy));
  if (typeof cmd.wz === 'number') commandState.wz = Math.max(-3.5, Math.min(3.5, cmd.wz));
}

export function triggerJumperSkill(skill: JumperSkillId): boolean {
  if (!ready || !fsm) return false;

  // Preload target ONNX in background so transition is instant
  void loadOnnxSession(skill);

  if (skill === 'locomotion') {
    const leaveBind = fsmBindings.find((b) => b.name === 'leave_motion' && b.pad);
    if (lastFsmModeStr === 'claw_left' || lastFsmModeStr === 'claw_right') {
      const curBind = fsmBindings.find((b) => b.name === lastFsmModeStr && b.pad);
      if (curBind?.pad) {
        activePulseQueue.push({ buttons: [curBind.pad], ticksRemaining: 4 });
      }
    } else if (lastFsmModeStr !== 'locomotion' && leaveBind?.pad) {
      activePulseQueue.push({ buttons: [leaveBind.pad], ticksRemaining: 4 });
    }
    currentModeName = 'locomotion';
    return true;
  }

  // Find a pad binding for the requested mode
  const bind = fsmBindings.find((b) => b.name === skill && b.pad);
  if (!bind?.pad) {
    console.warn(`[JumperRL] No pad binding found for skill '${skill}'`);
    return false;
  }

  const buttons: string[] = [];
  if (bind.with) buttons.push(bind.with);
  buttons.push(bind.pad);

  // If currently in another timed motion, leave first then pulse target
  if (
    lastFsmModeStr !== 'locomotion' &&
    lastFsmModeStr !== skill &&
    lastFsmModeStr !== 'claw_left' &&
    lastFsmModeStr !== 'claw_right'
  ) {
    const leaveBind = fsmBindings.find((b) => b.name === 'leave_motion' && b.pad);
    if (leaveBind?.pad) {
      activePulseQueue.push({ buttons: [leaveBind.pad], ticksRemaining: 3 });
    }
  }

  activePulseQueue.push({ buttons, ticksRemaining: 5 });
  currentModeName = skill;
  return true;
}

export function resetJumperRl() {
  if (!ready) return;
  fsm = buildFreshWebFsm();
  resetPhysicsPose();
}

function readStateFromMuJoCo() {
  if (!mjData) return;
  const qpos = mjData.qpos;
  const qvel = mjData.qvel;
  const aforce = mjData.actuator_force;

  for (let i = 0; i < wireJointCount; i++) {
    const qa = wireQposAdr[i];
    const da = wireDofAdr[i];
    const aa = wireActIdx[i];
    stateQ[i] = qa >= 0 ? qpos[qa] : 0;
    stateQd[i] = da >= 0 ? qvel[da] : 0;
    stateTau[i] = aa >= 0 && aa < aforce.length ? aforce[aa] : 0;
  }

  stateQuat[0] = qpos[3];
  stateQuat[1] = qpos[4];
  stateQuat[2] = qpos[5];
  stateQuat[3] = qpos[6];

  if (gyroSensorAdr >= 0 && gyroSensorAdr + 2 < mjData.sensordata.length) {
    stateGyro[0] = mjData.sensordata[gyroSensorAdr + 0];
    stateGyro[1] = mjData.sensordata[gyroSensorAdr + 1];
    stateGyro[2] = mjData.sensordata[gyroSensorAdr + 2];
  } else {
    stateGyro[0] = qvel[3];
    stateGyro[1] = qvel[4];
    stateGyro[2] = qvel[5];
  }
}

function applyPdControlToMuJoCo() {
  if (!mjData) return;
  const qpos = mjData.qpos;
  const qvel = mjData.qvel;
  const ctrl = mjData.ctrl;
  for (let i = 0; i < wireJointCount; i++) {
    const qa = wireQposAdr[i];
    const da = wireDofAdr[i];
    const aa = wireActIdx[i];
    if (qa < 0 || da < 0 || aa < 0 || aa >= ctrl.length) continue;
    const rawTau = lastKp[i] * (lastTargetPos[i] - qpos[qa]) - lastKd[i] * qvel[da];
    ctrl[aa] = Math.max(-EFFORT_LIMIT, Math.min(EFFORT_LIMIT, rawTau));
  }
}

async function runModeInferenceAsync(mode: string, obsCopy: Float32Array) {
  try {
    const sess = await loadOnnxSession(mode);
    const actDim = bundleModeActionDims.get(mode) ?? 20;
    let actionArr = new Float32Array(actDim);

    if (sess) {
      const inputName = sess.inputNames[0];
      const outputName = sess.outputNames[0];
      const ortMod = await getOrtRuntime();
      const tensor = new ortMod.Tensor('float32', obsCopy, [1, obsCopy.length]);
      const result = await sess.run({ [inputName]: tensor });
      const outData = result[outputName]?.data;
      if (outData && outData.length >= actDim) {
        actionArr = new Float32Array(actDim);
        for (let i = 0; i < actDim; i++) {
          const v = Number(outData[i]);
          actionArr[i] = Number.isFinite(v) ? v : 0;
        }
      }
    }

    if (fsm) {
      fsm.resume(actionArr);
      const pos = fsm.positions();
      const kp = fsm.kp();
      const kd = fsm.kd();
      if (pos.length === wireJointCount) lastTargetPos.set(pos);
      if (kp.length === wireJointCount) lastKp.set(kp);
      if (kd.length === wireJointCount) lastKd.set(kd);
      lastFsmModeStr = fsm.mode();
      lastRunningPolicy = fsm.is_running_policy();
      currentModeName = normalizeSkillId(lastFsmModeStr);
    }
  } catch (err) {
    console.warn(`[JumperRL] Inference error in mode '${mode}':`, err);
    try {
      const fallbackDim = bundleModeActionDims.get(mode) ?? 20;
      fsm?.resume(new Float32Array(fallbackDim));
    } catch {
      // ignore
    }
  } finally {
    inferInFlight = false;
  }
}

export function stepJumperRl(deltaSec: number): JumperRlFrame | null {
  if (!ready || !mujoco || !mjModel || !mjData || !fsm) return null;

  const clampedDt = Math.min(Math.max(deltaSec, 0), 0.05);
  simAccumulator += clampedDt;

  let steps = 0;
  while (simAccumulator >= SIM_DT && steps < MAX_SUBSTEPS_PER_FRAME) {
    simAccumulator -= SIM_DT;
    steps++;
    simTickIndex++;

    if (!inferInFlight) {
      const nowUs = simTickIndex * 5000; // 5ms per 200Hz tick
      readStateFromMuJoCo();
      fsm.set_state(stateQ, stateQd, stateTau, stateQuat, stateGyro, nowUs);

      // Drive locomotion sticks via official pad axes (forward = Ly -1, left = Lx -1, yaw = Rx -1)
      const ly = Math.max(-1, Math.min(1, -commandState.vx / 0.8));
      const lx = Math.max(-1, Math.min(1, -commandState.vy / 0.8));
      const rx = Math.max(-1, Math.min(1, -commandState.wz / 4.0));
      fsm.setAxis('Ly', ly);
      fsm.setAxis('Lx', lx);
      fsm.setAxis('Rx', rx);

      // Process queued mode-switch pad button pulses
      if (activePulseQueue.length > 0) {
        const cur = activePulseQueue[0];
        if (cur.ticksRemaining > 0) {
          for (const btn of cur.buttons) fsm.setPad(btn, true);
          cur.ticksRemaining--;
        } else {
          for (const btn of cur.buttons) fsm.setPad(btn, false);
          activePulseQueue.shift();
        }
      }

      fsm.padFrame(nowUs);
      fsm.set_command(commandState.vx, commandState.vy, commandState.wz, nowUs);

      try {
        const inferMode = fsm.tick(nowUs);
        if (inferMode !== undefined && inferMode !== null) {
          const obsVec = fsm.observation();
          const obsCopy = new Float32Array(obsVec.length);
          obsCopy.set(obsVec);
          inferInFlight = true;
          void runModeInferenceAsync(inferMode, obsCopy);
        } else {
          const pos = fsm.positions();
          const kp = fsm.kp();
          const kd = fsm.kd();
          if (pos.length === wireJointCount) lastTargetPos.set(pos);
          if (kp.length === wireJointCount) lastKp.set(kp);
          if (kd.length === wireJointCount) lastKd.set(kd);
          lastFsmModeStr = fsm.mode();
          lastRunningPolicy = fsm.is_running_policy();
          currentModeName = normalizeSkillId(lastFsmModeStr);
        }
      } catch (err) {
        console.warn('[JumperRL] FSM tick error, resetting pose:', err);
        resetJumperRl();
        break;
      }
    }

    applyPdControlToMuJoCo();
    mujoco.mj_step(mjModel, mjData);
  }

  // Compute root yaw & forward/lateral displacement
  const rootX = mjData.qpos[0];
  const rootY = mjData.qpos[1];
  const rootZ = mjData.qpos[2];
  const qw = mjData.qpos[3];
  const qx = mjData.qpos[4];
  const qy = mjData.qpos[5];
  const qz = mjData.qpos[6];

  const rootYaw = Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz));
  const upZ = 1 - 2 * (qx * qx + qy * qy);
  const isUpright = upZ > 0.55 && rootZ > 0.035 && rootZ < 0.75;

  if (!isUpright) {
    fallenTicks++;
    if (fallenTicks > 90) {
      resetJumperRl();
    }
  } else {
    fallenTicks = 0;
  }

  const dxWorld = rootX - prevRootX;
  const dyWorld = rootY - prevRootY;
  prevRootX = rootX;
  prevRootY = rootY;

  // Keep simulation near origin so float precision never drifts
  if (Math.hypot(rootX, rootY) > 3.5) {
    mjData.qpos[0] = 0;
    mjData.qpos[1] = 0;
    prevRootX = 0;
    prevRootY = 0;
    mujoco.mj_forward(mjModel, mjData);
  }

  const cosY = Math.cos(rootYaw);
  const sinY = Math.sin(rootYaw);
  const dxForward = dxWorld * cosY + dyWorld * sinY;
  const dyLateral = -dxWorld * sinY + dyWorld * cosY;

  return {
    rootXMj: mjData.qpos[0],
    rootYMj: mjData.qpos[1],
    rootZMj: rootZ,
    rootYawMj: rootYaw,
    dxForwardMeters: dxForward,
    dyLateralMeters: dyLateral,
    activeMode: currentModeName,
    fsmModeName: lastFsmModeStr,
    isRunningPolicy: lastRunningPolicy,
    isStandingUpright: isUpright,
    geomXpos: mjData.geom_xpos,
    geomXmat: mjData.geom_xmat,
    bodyXpos: mjData.xpos,
    bodyXquat: mjData.xquat,
    baseBodyId,
    shellBodyId,
    displayBodyId,
  };
}
