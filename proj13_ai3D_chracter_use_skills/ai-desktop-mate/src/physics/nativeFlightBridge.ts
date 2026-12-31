/**
 * nativeFlightBridge.ts — Non-blocking Bridge to the Embedded Rust Rapier3D Flight Core (`multi_physics_core`)
 * + Physics-Baked `.duckflight.json` Clip Replayer + Sim-to-Desktop Auto-Sync.
 *
 * Performance guarantees:
 * - On the ground (walking / 30 ONNX skills): Rust Flight Core stays stopped (0% CPU).
 * - During flight: non-blocking async stepping (at most 1 IPC call in flight, never blocks rAF),
 *   returning exact 14-DOF Rapier3D poses applied via pure `mj_forward()` (~0.01 ms).
 * - Outside Tauri (Node tests / browser preview): safely degrades to no-op so TS fallback runs cleanly.
 */

import { appState, getDesktopFloorY } from '../core/state';
import {
  applyDesktopPhysicsProfileFromSim,
  applyNativeFlightTelemetryToLiveDynamics,
  computeActivePhysicsSummary,
  DESKTOP_WIND_FORCE_FRACTION,
  getAccessoryPhysicsTuning,
  getLiveAccessoryDynamics,
  PX_PER_METER,
  syncPhysicsProfileFromSimBackend,
} from './accessoryPhysicsEngine';
import {
  applyNativeRapierFlightPose,
  type MicroDuckRlFrame,
} from './microduckRlEngine';

export interface NativeFlightFrame {
  active: boolean;
  simTimeS: number;
  relPosMj: [number, number, number];
  velMj: [number, number, number];
  trunkZM: number;
  trunkQuatMj: [number, number, number, number];
  pitchRad: number;
  rollRad: number;
  yawRad: number;
  jointsRad: number[];
  thrusters: [number, number, number, number];
  copterRpm: number;
  wingFlapRad: number;
  parachuteDeploy: number;
  fuelKg: number;
  batteryWh: number;
  fuelEmpty: boolean;
  batteryEmpty: boolean;
  grounded: boolean;
}

export interface FlightClipSummary {
  name: string;
  fileName: string;
  mode: string;
  durationS: number;
  frameCount: number;
  windMps: number;
}

interface ParsedFlightClipFrame {
  t: number;
  p: [number, number, number];
  v: [number, number, number];
  z: number;
  q: [number, number, number, number];
  rpy: [number, number, number];
  j: number[];
  th: [number, number, number, number];
  rpm: number;
  wf: number;
  pd: number;
  fl: number;
  bt: number;
  g: boolean;
}

interface ParsedFlightClip {
  name: string;
  mode: string;
  sampleHz: number;
  durationS: number;
  frames: ParsedFlightClipFrame[];
}

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

let useNativeFlightCore = true;
let nativeSessionActive = false;
let nativeStartPending = false;
let nativeStepInFlight = false;
let pendingStepDtSec = 0;
let latestNativeFrame: NativeFlightFrame | null = null;
let lastNativeUpdateMs = 0;
let nativeFailureCount = 0;
let autoSyncInitialized = false;

// Active physics-baked `.duckflight.json` clip playback state
let activeClip: ParsedFlightClip | null = null;
let activeClipElapsedS = 0;
let activeClipOriginX = 0;
let activeClipOriginY = 0;
let activeClipWalkDir = 1;
let cachedClipSummaries: FlightClipSummary[] = [];

export function isNativeFlightCoreEnabled(): boolean {
  return useNativeFlightCore && isTauriRuntime() && nativeFailureCount < 3;
}

export function setNativeFlightCoreEnabled(enabled: boolean): void {
  useNativeFlightCore = enabled;
  if (!enabled) {
    stopNativeFlightCore();
  }
}

export function isPhysicsFlightClipPlaying(): boolean {
  return activeClip !== null && activeClip.frames.length >= 2;
}

export function getCachedFlightClips(): FlightClipSummary[] {
  return cachedClipSummaries.slice();
}

function inferFlightModeString(): 'rocket_pid' | 'copter_pid' | 'wing_glide' | 'parachute_glide' {
  const summary = computeActivePhysicsSummary();
  const ld = getLiveAccessoryDynamics();
  if (
    ld.activeMission === 'glide_parachute' ||
    (appState.hasLandingUmbrella() &&
      (ld.parachuteDeployFrac > 0.12 ||
        ld.activeMission === 'rescue' ||
        (!summary.hasRocket && !summary.hasCopter && !summary.hasWings)))
  ) {
    return 'parachute_glide';
  }
  if (
    ld.activeMission === 'glide_wings' ||
    (summary.hasWings && ld.activeMission === 'rescue')
  ) {
    return 'wing_glide';
  }
  if (summary.hasCopter && !summary.hasRocket) {
    return 'copter_pid';
  }
  if (summary.hasWings && !summary.hasRocket && !summary.hasCopter) {
    return 'wing_glide';
  }
  return 'rocket_pid';
}

/**
 * Swing-twist decomposition around MuJoCo +Z (up) to strip accumulated 3D world yaw from
 * Rapier3D while preserving 100% of the exact physical pitch & roll tilt in the duck's heading frame
 * (`appState.avatarGroup.rotation.y` owns desktop screen heading).
 */
function stripWorldYawMj(
  q: readonly [number, number, number, number]
): [number, number, number, number] {
  const [w, x, y, z] = q;
  const twistLen = Math.hypot(w, z);
  if (twistLen < 1e-6) return [w, x, y, z];
  const tw = w / twistLen;
  const tz = z / twistLen;
  // swing = twist^{-1} * q = [tw, 0, 0, -tz] * [w, x, y, z]
  return [
    tw * w + tz * z,
    tw * x + tz * y,
    tw * y - tz * x,
    tw * z - tz * w,
  ];
}

/**
 * Called every animation frame during airborne flight (`PARACHUTING` / `FLYING_ROCKET`) to keep
 * the embedded Rust Rapier3D Flight Core stepped asynchronously and return the latest real 14-DOF
 * pose applied via `mj_forward()` (~0.01 ms). Returns `null` to seamlessly fall back to TS.
 */
export function sampleNativeFlightPoseFrame(deltaSec: number): MicroDuckRlFrame | null {
  if (!isNativeFlightCoreEnabled()) return null;

  const safeDt = Math.min(0.05, Math.max(0.004, deltaSec));
  const floorY = getDesktopFloorY();
  const altM = Math.max(0.14, (floorY - appState.posY) / PX_PER_METER);
  const ld = getLiveAccessoryDynamics();
  const tuning = getAccessoryPhysicsTuning();
  const summary = computeActivePhysicsSummary();
  const mode = inferFlightModeString();
  const dirSign = appState.walkDir >= 0 ? 1 : -1;
  const targetDxM = Math.max(-4.5, Math.min(4.5, ((ld.pidTargetX - appState.posX) / PX_PER_METER) * dirSign));
  const targetAltM = Math.max(0.22, Math.min(4.0, (floorY - ld.pidTargetY) / PX_PER_METER));

  if (!nativeSessionActive && !nativeStartPending) {
    nativeStartPending = true;
    const req = {
      mode,
      altitudeM: altM,
      vxMps: ((appState.velX * 60) / PX_PER_METER) * dirSign,
      vyMps: -(appState.velY * 60) / PX_PER_METER,
      targetDxM,
      targetAltitudeM: targetAltM,
      windKmh: summary.wind.windKmh * tuning.windScale,
      windDirDeg: summary.wind.dirDeg,
      windForceFraction: DESKTOP_WIND_FORCE_FRACTION,
      gravityMps2: tuning.gravityMps2,
      backJetpack: summary.hasBackJetpack,
      bootThrusters: summary.hasBootThrusters,
      bambooCopter: summary.hasCopter,
      miniWings: summary.hasWings,
      parachute: appState.activeHeadAccessory === 'rain_umbrella',
      fuelKg: ld.fuelMassKg,
      batteryWh: ld.batteryWh,
      surfaceMu: summary.surfaceMu,
    };
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke<NativeFlightFrame>('flight_core_start', { req }))
      .then((frame) => {
        nativeStartPending = false;
        nativeSessionActive = true;
        nativeFailureCount = 0;
        latestNativeFrame = frame;
        lastNativeUpdateMs = performance.now();
      })
      .catch(() => {
        nativeStartPending = false;
        nativeSessionActive = false;
        nativeFailureCount++;
      });
  } else if (nativeSessionActive) {
    pendingStepDtSec = Math.min(0.05, pendingStepDtSec + safeDt);
    if (!nativeStepInFlight && pendingStepDtSec >= 0.008) {
      const dtToStep = pendingStepDtSec;
      pendingStepDtSec = 0;
      nativeStepInFlight = true;
      const stepReq = {
        dtSec: dtToStep,
        mode,
        targetDxM,
        targetAltitudeM: targetAltM,
        windKmh: summary.wind.windKmh * tuning.windScale,
        windDirDeg: summary.wind.dirDeg,
        parachuteOpen: mode === 'parachute_glide' || ld.parachuteDeployFrac > 0.15,
        cmdForward: Math.max(-1, Math.min(1, ((appState.velX * 60) / PX_PER_METER) * dirSign * 0.6)),
      };
      void import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke<NativeFlightFrame>('flight_core_step', { req: stepReq }))
        .then((frame) => {
          nativeStepInFlight = false;
          if (!nativeSessionActive) return;
          latestNativeFrame = frame;
          lastNativeUpdateMs = performance.now();
        })
        .catch(() => {
          nativeStepInFlight = false;
          nativeFailureCount++;
        });
    }
  }

  // Only drive visual pose from native frame if fresh (< 250 ms)
  if (!latestNativeFrame || performance.now() - lastNativeUpdateMs > 250) {
    return null;
  }

  // Mirror exact Rapier3D actuator telemetry into live dynamics for synchronized 3D flame/rotor/wing/chute VFX
  applyNativeFlightTelemetryToLiveDynamics({
    thrusters: latestNativeFrame.thrusters,
    pitchRad: latestNativeFrame.pitchRad,
    rollRad: latestNativeFrame.rollRad,
    copterRpm: latestNativeFrame.copterRpm > 10 ? latestNativeFrame.copterRpm : undefined,
    parachuteDeployFrac:
      latestNativeFrame.parachuteDeploy > 0.01 ? latestNativeFrame.parachuteDeploy : undefined,
  });

  // Normalize trunk height inside local model frame so screen posY owns vertical translation cleanly
  const localTrunkZ = Math.max(0.145, Math.min(0.185, 0.162 + Math.sin(latestNativeFrame.pitchRad) * 0.012));
  const tiltOnlyQuatMj = stripWorldYawMj(latestNativeFrame.trunkQuatMj);
  return applyNativeRapierFlightPose(
    tiltOnlyQuatMj,
    localTrunkZ,
    latestNativeFrame.jointsRad
  );
}

/** Immediately put Rust Rapier3D Flight Core to sleep (0% CPU) when grounded. */
export function stopNativeFlightCore(): void {
  const wasActive = nativeSessionActive || nativeStartPending;
  nativeSessionActive = false;
  nativeStartPending = false;
  nativeStepInFlight = false;
  pendingStepDtSec = 0;
  latestNativeFrame = null;
  if (wasActive && isTauriRuntime()) {
    void import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('flight_core_stop'))
      .catch(() => {});
  }
}

export async function listPhysicsFlightClips(): Promise<FlightClipSummary[]> {
  if (!isTauriRuntime()) return [];
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const clips = await invoke<FlightClipSummary[]>('flight_core_list_clips');
    cachedClipSummaries = Array.isArray(clips) ? clips : [];
    return cachedClipSummaries.slice();
  } catch {
    return [];
  }
}

export async function playPhysicsFlightClip(clipName: string): Promise<{ ok: boolean; message: string }> {
  if (!isTauriRuntime()) {
    return { ok: false, message: '[FLIGHT CLIP] Chi ho tro trong ung dung desktop Tauri.' };
  }
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const jsonText = await invoke<string>('flight_core_load_clip', { clipName });
    const parsed = JSON.parse(jsonText) as ParsedFlightClip;
    if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length < 2) {
      return { ok: false, message: '[FLIGHT CLIP] Tep clip khong hop le hoac qua ngan.' };
    }
    stopNativeFlightCore();
    activeClip = parsed;
    activeClipElapsedS = 0;
    activeClipOriginX = appState.posX;
    activeClipOriginY = appState.posY;
    activeClipWalkDir = appState.walkDir >= 0 ? 1 : -1;
    appState.setState('PARACHUTING');
    return {
      ok: true,
      message: `[FLIGHT CLIP] Dang phat clip vat ly that \`${parsed.name}\` (${parsed.frames.length} frame, ${parsed.durationS.toFixed(1)}s).`,
    };
  } catch (err) {
    return { ok: false, message: `[FLIGHT CLIP ERROR] ${String(err)}` };
  }
}

export function stopPhysicsFlightClip(): void {
  activeClip = null;
  activeClipElapsedS = 0;
}

/**
 * Step active physics-baked `.duckflight.json` clip playback with linear + normalized-quat
 * interpolation, driving both desktop screen position and exact 14-DOF CAD pose via `mj_forward()`.
 */
export function stepPhysicsFlightClipFrame(deltaSec: number): MicroDuckRlFrame | null {
  if (!activeClip || activeClip.frames.length < 2) return null;
  const safeDt = Math.min(0.05, Math.max(0.001, deltaSec));
  activeClipElapsedS += safeDt;

  const frames = activeClip.frames;
  const lastFrame = frames[frames.length - 1];
  if (activeClipElapsedS >= lastFrame.t) {
    stopPhysicsFlightClip();
    const floorY = getDesktopFloorY();
    if (appState.posY >= floorY - 12) {
      appState.posY = floorY;
      appState.velX = 0;
      appState.velY = 0;
      appState.setState('IDLE');
    } else {
      appState.setState('FALLING');
    }
    return null;
  }

  // Locate bracketing keyframes
  let hi = 1;
  while (hi < frames.length - 1 && frames[hi].t < activeClipElapsedS) {
    hi++;
  }
  const a = frames[hi - 1];
  const b = frames[hi];
  const span = Math.max(1e-5, b.t - a.t);
  const u = Math.max(0, Math.min(1, (activeClipElapsedS - a.t) / span));

  const lerp = (x: number, y: number) => x + (y - x) * u;
  const relX = lerp(a.p[0], b.p[0]);
  const relZ = lerp(a.p[2], b.p[2]);

  const floorY = getDesktopFloorY();
  const margin = 80;
  appState.posX = Math.max(
    margin,
    Math.min(appState.W - margin, activeClipOriginX + activeClipWalkDir * relX * PX_PER_METER)
  );
  appState.posY = Math.max(
    60,
    Math.min(floorY, activeClipOriginY - relZ * PX_PER_METER)
  );
  appState.velX = (activeClipWalkDir * lerp(a.v[0], b.v[0]) * PX_PER_METER) / 60;
  appState.velY = (-lerp(a.v[2], b.v[2]) * PX_PER_METER) / 60;

  // Shortest-arc quaternion interpolation
  let dot = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3];
  const sign = dot < 0 ? -1 : 1;
  const q: [number, number, number, number] = [
    a.q[0] + (sign * b.q[0] - a.q[0]) * u,
    a.q[1] + (sign * b.q[1] - a.q[1]) * u,
    a.q[2] + (sign * b.q[2] - a.q[2]) * u,
    a.q[3] + (sign * b.q[3] - a.q[3]) * u,
  ];
  const qNorm = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= qNorm;
  q[1] /= qNorm;
  q[2] /= qNorm;
  q[3] /= qNorm;

  const joints: number[] = new Array(14);
  for (let i = 0; i < 14; i++) {
    joints[i] = lerp(a.j[i] ?? 0, b.j[i] ?? 0);
  }

  applyNativeFlightTelemetryToLiveDynamics({
    thrusters: [
      lerp(a.th[0] ?? 0, b.th[0] ?? 0),
      lerp(a.th[1] ?? 0, b.th[1] ?? 0),
      lerp(a.th[2] ?? 0, b.th[2] ?? 0),
      lerp(a.th[3] ?? 0, b.th[3] ?? 0),
    ],
    copterRpm: lerp(a.rpm, b.rpm),
    parachuteDeployFrac: lerp(a.pd, b.pd),
    rollRad: lerp(a.rpy[0], b.rpy[0]),
    pitchRad: lerp(a.rpy[1], b.rpy[1]),
    fuelMassKg: lerp(a.fl, b.fl),
    batteryWh: lerp(a.bt, b.bt),
  });

  return applyNativeRapierFlightPose(q, 0.164, joints);
}

/** Run headless Rapier3D calibration right inside Tauri without opening Bevy, then apply profile immediately. */
export async function runHeadlessCalibrationFromDesktop(): Promise<{ ok: boolean; message: string }> {
  if (!isTauriRuntime()) {
    return { ok: false, message: '[SYNC] Chi ho tro hieu chuan headless trong Tauri.' };
  }
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const summary = computeActivePhysicsSummary();
    const tuning = getAccessoryPhysicsTuning();
    const jsonText = await invoke<string>('flight_core_run_calibration', {
      req: {
        windKmh: summary.wind.windKmh * tuning.windScale,
        windDirDeg: summary.wind.dirDeg,
        gravityMps2: tuning.gravityMps2,
        backJetpack: summary.hasBackJetpack,
        bootThrusters: summary.hasBootThrusters,
        bambooCopter: summary.hasCopter,
        miniWings: summary.hasWings,
        parachute: appState.activeHeadAccessory === 'rain_umbrella',
        rollerSkates: summary.hasRollers,
        surfaceMu: summary.surfaceMu,
      },
    });
    const applied = applyDesktopPhysicsProfileFromSim(jsonText);
    return { ok: applied.ok, message: applied.message };
  } catch (err) {
    return { ok: false, message: `[ERROR] Hieu chuan headless that bai: ${String(err)}` };
  }
}

/**
 * Subscribe to `physics-core-profile-updated` emitted by `rocket_sim.rs` whenever Bevy Lab exports
 * a profile, saves a new flight clip, or closes — keeping Lab <-> Desktop synced automatically.
 */
export function initPhysicsCoreAutoSync(): void {
  if (autoSyncInitialized || !isTauriRuntime()) return;
  autoSyncInitialized = true;

  void (async () => {
    try {
      const [{ listen }, { invoke }] = await Promise.all([
        import('@tauri-apps/api/event'),
        import('@tauri-apps/api/core'),
      ]);

      await listPhysicsFlightClips();

      await listen<string>('physics-core-profile-updated', async () => {
        try {
          await invoke('flight_core_reload_config');
        } catch {
          // ignore if config not yet staged
        }
        const res = await syncPhysicsProfileFromSimBackend();
        const clips = await listPhysicsFlightClips();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('duck-flight-clips-updated', {
              detail: { clips, syncMessage: res.message },
            })
          );
        }
      });
    } catch {
      // ignore outside Tauri
    }
  })();

  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).DuckPhysicsFlight = {
      listClips: listPhysicsFlightClips,
      playClip: playPhysicsFlightClip,
      stopClip: stopPhysicsFlightClip,
      runHeadlessCalibration: runHeadlessCalibrationFromDesktop,
      syncFromSim: syncPhysicsProfileFromSimBackend,
      setUseNativeFlightCore: setNativeFlightCoreEnabled,
    };
  }
}
