import { PACK_MAX_N, PACK_TILT, type PhysicsCoreFlightPoseInput } from './flightResponse';
import { appState } from '../core/state';
import type { AccessoryType } from '../core/types';

/**
 * Composable Rigid-Body Dynamics & Aero-Locomotion Physics Engine
 * Ported directly from `physics_core_3d` (character_microduck/config.toml,
 * solvers/aerodynamics.rs, solvers/wheel.rs, robotics/duck_rocket.rs, environment.rs):
 *
 * - Exact MicroDuck CAD dry mass: 0.737243 kg + per-accessory hardware mass + dynamic fuel mass m_fuel(t)
 * - Tsiolkovsky Rocket Equation: dm/dt = T_total / (Isp * g0), Isp = 140s, Delta-V remaining
 * - Coaxial Bamboo Copter aerodynamics: T = C_T * rho(T,h) * n^2 * D^4 + Cheeseman-Bennett Ground Effect
 * - Prandtl finite-wing + Sheldahl-Klimas post-stall Airfoil lift/drag C_L(alpha), C_D(alpha) for Mini Wings
 * - Pacejka Magic Formula traction + surface rolling resistance C_rr (slippery desktop vs grippier windows)
 * - 4-Direction Weather Wind (North->Down, East->Left, South->Up, West->Right) + ISA air density + Dryden gusts
 * - LiPo Battery (4.5 Wh) for Bamboo Copter & Mini Wings + Fuel Tank (0.250 kg) for Back & Boot Thrusters
 *
 * Bare MicroDuck (no mobility accessory) keeps 100% original MuJoCo ONNX behavior untouched.
 */

export const BASE_DUCK_MASS_KG = 0.737243; // exact robot_groundcontact.xml dry mass from physics_core_3d
export const GRAVITY_MPS2 = 9.80665;
export const ROCKET_ISP_SEC = 140.0; // character_microduck/config.toml
export const INITIAL_FUEL_MASS_KG = 0.25; // 250g propellant
export const INITIAL_BATTERY_WH = 4.5; // 4.5 Wh LiPo pack
export const PX_PER_METER = 310;

const PI = Math.PI;
const CT_PROP = 0.11;
const CQ_PROP = 0.0115;
const COAX_EFF = 0.85;

export interface AirfoilProfile {
  area: number; // m^2
  chord: number; // m
  aspectRatio: number; // AR = b^2 / S
  clZero: number;
  stallAngleRad: number;
  cd0: number;
  oswaldE: number;
  cdPerp: number;
}

/** Exact Prandtl + Sheldahl-Klimas post-stall sigmoid airfoil coefficients from physics_core_3d/aerodynamics.rs */
export function computeAirfoilCoeffs(
  profile: AirfoilProfile,
  alphaRad: number
): { cl: number; cd: number; cm: number } {
  const alpha = Math.atan2(Math.sin(alphaRad), Math.cos(alphaRad));
  const absA = Math.abs(alpha);
  const ar = Math.max(0.5, profile.aspectRatio);
  const clSlope = (2.0 * PI) / (1.0 + 2.0 / ar);
  const clAttached = profile.clZero + clSlope * Math.sin(alpha);
  const clStalled = 0.82 * Math.sin(2.0 * alpha);

  const stallWidth = 0.035;
  const blend = 1.0 / (1.0 + Math.exp(-(absA - profile.stallAngleRad) / stallWidth));
  const cl = (1.0 - blend) * clAttached + blend * clStalled;

  const cdInduced = (cl * cl) / (PI * ar * Math.max(0.2, profile.oswaldE));
  const sinA = Math.sin(alpha);
  const cdAttached = profile.cd0 + cdInduced;
  const cdStalled = profile.cd0 + profile.cdPerp * sinA * sinA;
  const cd = Math.max(profile.cd0, (1.0 - blend) * cdAttached + blend * cdStalled);
  const cm = -0.25 * cl * (0.15 + 0.85 * blend);
  return { cl, cd, cm };
}

/** Exact ISA air density rho(T, altitude) from physics_core_3d/environment.rs */
export function computeAirDensity(tempC: number, altitudeM = 0): number {
  const tK = Math.max(150.0, tempC + 273.15);
  const tempScale = 293.15 / tK;
  const altScale = Math.exp(-Math.max(0, altitudeM) / 8500.0);
  return 1.225 * tempScale * altScale;
}

/** Exact Pacejka Magic Formula longitudinal traction from physics_core_3d/solvers/wheel.rs */
export function pacejkaLongitudinal(slipRatio: number, muPeak: number, normalForceN: number): number {
  const B = 10.0;
  const C = 1.9;
  const E = 0.97;
  const bx = B * slipRatio;
  const shape = Math.sin(C * Math.atan(bx - E * (bx - Math.atan(bx))));
  return muPeak * normalForceN * shape;
}

/** Exact Cheeseman-Bennett ground effect multiplier from physics_core_3d/duck_rocket.rs */
export function computeCheesemanGroundEffect(altitudeM: number, rotorRadiusM: number): number {
  if (altitudeM >= 4.5 * rotorRadiusM) return 1.0;
  const h = Math.max(rotorRadiusM * 0.65, altitudeM);
  const ratio = rotorRadiusM / (4.0 * h);
  const denom = Math.max(0.72, Math.min(1.0, 1.0 - ratio * ratio));
  return Math.max(1.0, Math.min(1.38, 1.0 / denom));
}

export const MINI_WING_AIRFOIL: AirfoilProfile = {
  area: 0.052, // 2 wings * 0.026 m^2 (config.toml)
  chord: 0.09,
  aspectRatio: 3.2,
  clZero: 0.28,
  stallAngleRad: (14.5 * PI) / 180,
  cd0: 0.016,
  oswaldE: 0.82,
  cdPerp: 1.9,
};

export interface AccessoryPhysicsSpec {
  massKg: number;
  mountX: number; // +forward, -backward (m)
  mountZ: number; // +up, -down (m)
  thrustXN: number;
  thrustZN: number;
  flapLiftN: number;
  rotorRadiusM: number;
  rotorMaxRpm: number;
  dragAreaM2: number;
  spoolSec: number;
  usesFuel: boolean;
  usesBattery: boolean;
}

const ZERO_SPEC: AccessoryPhysicsSpec = {
  massKg: 0,
  mountX: 0,
  mountZ: 0,
  thrustXN: 0,
  thrustZN: 0,
  flapLiftN: 0,
  rotorRadiusM: 0,
  rotorMaxRpm: 0,
  dragAreaM2: 0,
  spoolSec: 0.2,
  usesFuel: false,
  usesBattery: false,
};

export const ACCESSORY_PHYSICS_SPECS: Record<AccessoryType, AccessoryPhysicsSpec> = {
  none: { ...ZERO_SPEC },
  // Mobility / Propulsion / Aero (calibrated directly from physics_core_3d config.toml + user balance tuning)
  back_jetpack: {
    ...ZERO_SPEC,
    massKg: 0.085, // hardware mass (+ live fuel_mass_kg!)
    mountX: -0.062,
    mountZ: -0.008,
    // Intentionally toned down & balanced per user feedback: ~5.2N horiz + 1.55N vertical (tilt ~16.5 deg)
    thrustXN: 5.2,
    thrustZN: 1.55,
    dragAreaM2: 0.012,
    spoolSec: 0.24,
    usesFuel: true,
  },
  boot_thrusters: {
    ...ZERO_SPEC,
    massKg: 0.095,
    mountX: 0.004,
    mountZ: -0.105,
    // 2 pods * 8.5 N = 17.0 N (exact physics_core_3d config.toml -> T/W ~ 1.4..1.75!)
    thrustXN: 1.6,
    thrustZN: 17.0,
    dragAreaM2: 0.008,
    spoolSec: 0.16,
    usesFuel: true,
  },
  mini_wings: {
    ...ZERO_SPEC,
    massKg: 0.048, // exact physics_core_3d config.toml
    mountX: -0.008,
    mountZ: 0.014,
    thrustXN: 0.95,
    // Ornithopter wingbeat lift (~7.4 N average: < Mg alone -> gentle flutter brake; + aero L~v^2 lifts off on Patin/Jet!)
    flapLiftN: 7.4,
    dragAreaM2: 0.036,
    spoolSec: 0.15,
    usesBattery: true,
  },
  bamboo_copter: {
    ...ZERO_SPEC,
    massKg: 0.065, // exact physics_core_3d config.toml
    mountX: 0.016,
    mountZ: 0.165,
    rotorRadiusM: 0.145,
    rotorMaxRpm: 8500.0,
    dragAreaM2: 0.018,
    spoolSec: 0.3,
    usesBattery: true,
  },
  // Head accessories (realistic small masses)
  crown: { ...ZERO_SPEC, massKg: 0.065, mountZ: 0.14, dragAreaM2: 0.003 },
  cyber_visor: { ...ZERO_SPEC, massKg: 0.038, mountX: 0.04, mountZ: 0.1 },
  headset: { ...ZERO_SPEC, massKg: 0.095, mountZ: 0.11, dragAreaM2: 0.004 },
  halo: { ...ZERO_SPEC, massKg: 0.008, mountZ: 0.19 },
  sun_hat_glasses: { ...ZERO_SPEC, massKg: 0.055, mountZ: 0.14, dragAreaM2: 0.016 },
  rain_umbrella: { ...ZERO_SPEC, massKg: 0.14, mountZ: 0.18, dragAreaM2: 0.11 },
  winter_beanie: { ...ZERO_SPEC, massKg: 0.045, mountZ: 0.14, dragAreaM2: 0.004 },
  // Weapons (heavier weapons noticeably affect weight, skate accel & climb margin!)
  weapon_ironman_gauntlet: { ...ZERO_SPEC, massKg: 0.14, mountX: 0.05, mountZ: 0.01 },
  weapon_sword: { ...ZERO_SPEC, massKg: 0.18, mountX: 0.06, mountZ: 0.02, dragAreaM2: 0.005 },
  weapon_web_shooter: { ...ZERO_SPEC, massKg: 0.075, mountX: 0.03, mountZ: 0.0 },
  weapon_mjolnir: { ...ZERO_SPEC, massKg: 0.32, mountX: 0.06, mountZ: 0.02 },
  weapon_cap_shield: { ...ZERO_SPEC, massKg: 0.22, mountX: -0.02, mountZ: 0.02, dragAreaM2: 0.015 },
  weapon_thanos_gauntlet: { ...ZERO_SPEC, massKg: 0.26, mountX: 0.05, mountZ: 0.01 },
  // Costumes
  captain_america: { ...ZERO_SPEC, massKg: 0.2, mountZ: 0.02, dragAreaM2: 0.01 },
  thor: { ...ZERO_SPEC, massKg: 0.26, mountZ: 0.02, dragAreaM2: 0.018 },
  spiderman: { ...ZERO_SPEC, massKg: 0.1, mountZ: 0.01 },
  ironman: { ...ZERO_SPEC, massKg: 0.32, mountZ: 0.01, dragAreaM2: 0.009 },
  santa_claus: { ...ZERO_SPEC, massKg: 0.18, mountZ: 0.02, dragAreaM2: 0.012 },
};

export const ROLLER_SKATES_MASS_KG = 0.145;

export type WindDirectionOverride = 'auto' | 'north' | 'northeast' | 'east' | 'south' | 'west';

export interface AccessoryPhysicsTuning {
  gravityMps2: number; // 1.62 (Moon) .. 19.6 (2G), default 9.80665
  duckDryMassKg: number; // 0.30 .. 2.50 kg, default 0.737243 (physics_core_3d CAD)
  backJetpackScale: number; // 0.4 .. 1.6 (default 1.0 — 5.2N horiz balanced)
  bootThrustEachN: number; // 3.0 .. 16.0 N per foot pod (default 8.5N x 2 = 17N)
  wingLiftScale: number; // 0.6 .. 1.6 (default 1.0)
  wingAreaEachM2: number; // 0.010 .. 0.065 m^2 per wing (default 0.026 m^2)
  copterRotorRadiusM: number; // 0.06 .. 0.26 m (default 0.145 m)
  copterMaxRpm: number; // 3500 .. 13000 RPM (default 8500 RPM)
  parachuteRadiusM: number; // 0.28 .. 0.95 m (default 0.58 m)
  parachuteCd: number; // 0.7 .. 2.4 (default 1.45)
  airDragScale: number; // 0.2 .. 2.2 (default 1.0)
  desktopCrr: number; // 0.004 .. 0.06 (default 0.010 — smooth desktop!)
  windowCrr: number; // 0.03 .. 0.18 (default 0.055 — grippier windows!)
  surfaceMu: number; // 0.15 (ice) .. 1.40 (rubber), default 0.85
  windScale: number; // 0.0 .. 2.5 (default 1.0)
  windDirOverride: WindDirectionOverride; // auto (weather API) or 4 screen compass directions
  flightDynamics: boolean;
  finiteResources: boolean; // Fuel (kg / Isp) & Battery (Wh)
  pidBalanceEnabled: boolean; // Attitude & Position PID balance + return-to-target after drag
}

const TUNING_STORAGE_KEY = 'mate_accessory_physics_tuning_v3';

export const DEFAULT_ACCESSORY_PHYSICS_TUNING: AccessoryPhysicsTuning = {
  gravityMps2: GRAVITY_MPS2,
  duckDryMassKg: BASE_DUCK_MASS_KG,
  backJetpackScale: 1.0,
  bootThrustEachN: 8.5,
  wingLiftScale: 1.0,
  wingAreaEachM2: 0.026,
  copterRotorRadiusM: 0.145,
  copterMaxRpm: 8500,
  parachuteRadiusM: 0.58,
  parachuteCd: 1.45,
  airDragScale: 1.0,
  desktopCrr: 0.01,
  windowCrr: 0.055,
  surfaceMu: 0.85,
  windScale: 1.0,
  windDirOverride: 'auto',
  flightDynamics: true,
  finiteResources: true,
  pidBalanceEnabled: true,
};

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

let tuning: AccessoryPhysicsTuning = loadTuning();

function loadTuning(): AccessoryPhysicsTuning {
  try {
    const raw =
      localStorage.getItem(TUNING_STORAGE_KEY) ||
      localStorage.getItem('mate_accessory_physics_tuning_v2');
    if (!raw) return { ...DEFAULT_ACCESSORY_PHYSICS_TUNING };
    const p = JSON.parse(raw) as Partial<AccessoryPhysicsTuning>;
    const validDir = new Set<WindDirectionOverride>(['auto', 'north', 'northeast', 'east', 'south', 'west']);
    return {
      gravityMps2: clampNum(p.gravityMps2, 1.5, 20.0, GRAVITY_MPS2),
      duckDryMassKg: clampNum(p.duckDryMassKg, 0.3, 2.5, BASE_DUCK_MASS_KG),
      backJetpackScale: clampNum(p.backJetpackScale, 0.4, 1.6, 1.0),
      bootThrustEachN: clampNum(p.bootThrustEachN, 3.0, 16.0, 8.5),
      wingLiftScale: clampNum(p.wingLiftScale, 0.6, 1.6, 1.0),
      wingAreaEachM2: clampNum(p.wingAreaEachM2, 0.01, 0.065, 0.026),
      copterRotorRadiusM: clampNum(p.copterRotorRadiusM, 0.06, 0.26, 0.145),
      copterMaxRpm: clampNum(p.copterMaxRpm, 3500, 13000, 8500),
      parachuteRadiusM: clampNum(p.parachuteRadiusM, 0.28, 0.95, 0.58),
      parachuteCd: clampNum(p.parachuteCd, 0.7, 2.4, 1.45),
      airDragScale: clampNum(p.airDragScale, 0.2, 2.2, 1.0),
      desktopCrr: clampNum(p.desktopCrr, 0.004, 0.06, 0.01),
      windowCrr: clampNum(p.windowCrr, 0.03, 0.18, 0.055),
      surfaceMu: clampNum(p.surfaceMu, 0.15, 1.4, 0.85),
      windScale: clampNum(p.windScale, 0.0, 2.5, 1.0),
      windDirOverride:
        p.windDirOverride && validDir.has(p.windDirOverride) ? p.windDirOverride : 'auto',
      flightDynamics: p.flightDynamics !== false,
      finiteResources: p.finiteResources !== false,
      pidBalanceEnabled: p.pidBalanceEnabled !== false,
    };
  } catch {
    return { ...DEFAULT_ACCESSORY_PHYSICS_TUNING };
  }
}

export function getAccessoryPhysicsTuning(): AccessoryPhysicsTuning {
  return { ...tuning };
}

export function updateAccessoryPhysicsTuning(
  partial: Partial<AccessoryPhysicsTuning>
): AccessoryPhysicsTuning {
  tuning = {
    gravityMps2:
      partial.gravityMps2 !== undefined
        ? clampNum(partial.gravityMps2, 1.5, 20.0, tuning.gravityMps2)
        : tuning.gravityMps2,
    duckDryMassKg:
      partial.duckDryMassKg !== undefined
        ? clampNum(partial.duckDryMassKg, 0.3, 2.5, tuning.duckDryMassKg)
        : tuning.duckDryMassKg,
    backJetpackScale:
      partial.backJetpackScale !== undefined
        ? clampNum(partial.backJetpackScale, 0.4, 1.6, tuning.backJetpackScale)
        : tuning.backJetpackScale,
    bootThrustEachN:
      partial.bootThrustEachN !== undefined
        ? clampNum(partial.bootThrustEachN, 3.0, 16.0, tuning.bootThrustEachN)
        : tuning.bootThrustEachN,
    wingLiftScale:
      partial.wingLiftScale !== undefined
        ? clampNum(partial.wingLiftScale, 0.6, 1.6, tuning.wingLiftScale)
        : tuning.wingLiftScale,
    wingAreaEachM2:
      partial.wingAreaEachM2 !== undefined
        ? clampNum(partial.wingAreaEachM2, 0.01, 0.065, tuning.wingAreaEachM2)
        : tuning.wingAreaEachM2,
    copterRotorRadiusM:
      partial.copterRotorRadiusM !== undefined
        ? clampNum(partial.copterRotorRadiusM, 0.06, 0.26, tuning.copterRotorRadiusM)
        : tuning.copterRotorRadiusM,
    copterMaxRpm:
      partial.copterMaxRpm !== undefined
        ? clampNum(partial.copterMaxRpm, 3500, 13000, tuning.copterMaxRpm)
        : tuning.copterMaxRpm,
    parachuteRadiusM:
      partial.parachuteRadiusM !== undefined
        ? clampNum(partial.parachuteRadiusM, 0.28, 0.95, tuning.parachuteRadiusM)
        : tuning.parachuteRadiusM,
    parachuteCd:
      partial.parachuteCd !== undefined
        ? clampNum(partial.parachuteCd, 0.7, 2.4, tuning.parachuteCd)
        : tuning.parachuteCd,
    airDragScale:
      partial.airDragScale !== undefined
        ? clampNum(partial.airDragScale, 0.2, 2.2, tuning.airDragScale)
        : tuning.airDragScale,
    desktopCrr:
      partial.desktopCrr !== undefined
        ? clampNum(partial.desktopCrr, 0.004, 0.06, tuning.desktopCrr)
        : tuning.desktopCrr,
    windowCrr:
      partial.windowCrr !== undefined
        ? clampNum(partial.windowCrr, 0.03, 0.18, tuning.windowCrr)
        : tuning.windowCrr,
    surfaceMu:
      partial.surfaceMu !== undefined
        ? clampNum(partial.surfaceMu, 0.15, 1.4, tuning.surfaceMu)
        : tuning.surfaceMu,
    windScale:
      partial.windScale !== undefined
        ? clampNum(partial.windScale, 0.0, 2.5, tuning.windScale)
        : tuning.windScale,
    windDirOverride: partial.windDirOverride ?? tuning.windDirOverride,
    flightDynamics: partial.flightDynamics ?? tuning.flightDynamics,
    finiteResources:
      partial.finiteResources !== undefined ? Boolean(partial.finiteResources) : tuning.finiteResources,
    pidBalanceEnabled:
      partial.pidBalanceEnabled !== undefined
        ? Boolean(partial.pidBalanceEnabled)
        : tuning.pidBalanceEnabled,
  };
  // Sync core desktop gravity & drag directly so free-fall, jump, and bounce immediately obey character physics setup!
  appState.gravity = Math.max(0.12, Math.min(1.5, (tuning.gravityMps2 / GRAVITY_MPS2) * 0.62));
  appState.airDrag = Math.max(0.05, Math.min(1.5, tuning.airDragScale * 0.36));
  try {
    localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(tuning));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('accessory-physics-tuning-changed', { detail: { ...tuning } }));
  }
  return { ...tuning };
}

export function resetAccessoryPhysicsTuning(): AccessoryPhysicsTuning {
  return updateAccessoryPhysicsTuning({ ...DEFAULT_ACCESSORY_PHYSICS_TUNING });
}

/**
 * Resolves 3D Atmospheric Wind in oblique 3D coordinates around the 3D duck (horizontal ground plane X-Z
 * projected cleanly at a natural 3D viewing slant — NEVER shooting straight vertically out of the floor!):
 * - North (0°, gió Bắc): sweeps obliquely from back-top-right toward front-left (+Z, -X, gentle downward slant)
 * - East  (90°, gió Đông): sweeps horizontally Right -> Left (-X, slight downward slant)
 * - South (180°, gió Nam): sweeps obliquely from front-left toward back-right (-Z, +X, gentle oblique slant)
 * - West  (270°, gió Tây): sweeps horizontally Left -> Right (+X, slight downward slant)
 */
export const DESKTOP_WIND_FORCE_FRACTION = 0.25;
// Calibration thresholds use speeds measured under full wind pressure.
export const WIND_PRESSURE_SPEED_FACTOR = Math.sqrt(DESKTOP_WIND_FORCE_FRACTION);

function windAdjustedForce(still: number, windy: number): number {
  return still + (windy - still) * DESKTOP_WIND_FORCE_FRACTION;
}

export interface ScreenWindSample {
  windVxMps: number; // +right, -left
  windVyMps: number; // +down, -up (gentle screen slant, never vertical anti-gravity)
  windVzMps: number; // +toward viewer (front), -into screen (back)
  speedMps: number;
  windKmh: number;
  dirDeg: number;
  dirLabelVi: string;
}

export function formatCompassDirVi(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  if (d >= 337.5 || d < 22.5) return 'Bắc → Nam (0°)';
  if (d < 67.5) return 'Đông Bắc → Tây Nam (45°)';
  if (d < 112.5) return 'Đông → Tây (90°)';
  if (d < 157.5) return 'Đông Nam → Tây Bắc (135°)';
  if (d < 202.5) return 'Nam → Bắc (180°)';
  if (d < 247.5) return 'Tây Nam → Đông Bắc (225°)';
  if (d < 292.5) return 'Tây → Đông (270°)';
  return 'Tây Bắc → Đông Nam (315°)';
}

export function sampleScreenWeatherWind(altitudeM = 0.4): ScreenWindSample {
  const rawKmh =
    appState.weatherSourceMode === 'custom'
      ? appState.weatherCustomWindKmh
      : appState.weatherWindKmh;
  const mode =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomMode : appState.weatherMode;
  // Gate the weather minimums as well as the velocity. Ground slip and
  // parachute lift use the meteorological value directly.
  const windKmh = !appState.showWindStreams || tuning.windScale === 0
    ? 0
    : mode === 'wind' ? Math.max(rawKmh, 28) : mode === 'rain' ? Math.max(rawKmh, 14) : rawKmh;

  let dirDeg = appState.weatherWindDirDeg;
  if (tuning.windDirOverride === 'north') dirDeg = 0;
  else if (tuning.windDirOverride === 'northeast') dirDeg = 45;
  else if (tuning.windDirOverride === 'east') dirDeg = 90;
  else if (tuning.windDirOverride === 'south') dirDeg = 180;
  else if (tuning.windDirOverride === 'west') dirDeg = 270;

  const rad = (dirDeg * PI) / 180;
  // La bàn theo góc nhìn vịt hướng mặt ra màn hình (Trên = Nam, Dưới = Bắc, Phải = Tây, Trái = Đông):
  // - Bắc (0°, Bắc -> Nam):       ux =  0,      uyScreen = -0.38 (Dưới -> Trên), uz = -0.92 (Trước -> Sau)
  // - Đông Bắc (45°, ĐB -> TN):   ux = +0.707 (Trái -> Phải), uyScreen = -0.27 (Dưới -> Trên), uz = -0.65
  // - Đông (90°, Đông -> Tây):    ux = +1.0   (Trái -> Phải), uyScreen =  0,                   uz =  0
  // - Đông Nam (135°, ĐN -> TB):  ux = +0.707 (Trái -> Phải), uyScreen = +0.27 (Trên -> Dưới), uz = +0.65
  // - Nam (180°, Nam -> Bắc):     ux =  0,      uyScreen = +0.38 (Trên -> Dưới), uz = +0.92 (Sau -> Trước)
  // - Tây Nam (225°, TN -> ĐB):   ux = -0.707 (Phải -> Trái), uyScreen = +0.27 (Trên -> Dưới), uz = +0.65
  // - Tây (270°, Tây -> Đông):    ux = -1.0   (Phải -> Trái), uyScreen =  0,                   uz =  0
  // - Tây Bắc (315°, TB -> ĐN):   ux = -0.707 (Phải -> Trái), uyScreen = -0.27 (Dưới -> Trên), uz = -0.65
  const ux = Math.sin(rad);
  const uy = -Math.cos(rad) * 0.38;
  const uz = -Math.cos(rad) * 0.92;

  // Logarithmic wind shear near ground (z0 = 0.05m, y_ref = 4.0m from physics_core_3d)
  const z0 = 0.05;
  const yRef = 4.0;
  const y = Math.max(0.02, altitudeM);
  const shear = Math.max(0.28, Math.min(1.35, Math.log((y + z0) / z0) / Math.log((yRef + z0) / z0)));

  // Multi-frequency Dryden gust oscillation
  const t = performance.now() * 0.001;
  const turbIntensity = mode === 'wind' || mode === 'rain' ? 0.38 : 0.16;
  const gust = 1.0 + turbIntensity * (0.65 * Math.sin(t * 1.45) + 0.35 * Math.cos(t * 2.8));

  const speedMps = (windKmh / 3.6) * 0.36 * shear * gust * tuning.windScale;
  return {
    windVxMps: ux * speedMps,
    windVyMps: uy * speedMps,
    windVzMps: uz * speedMps,
    speedMps,
    windKmh,
    dirDeg: ((dirDeg % 360) + 360) % 360,
    dirLabelVi: formatCompassDirVi(dirDeg),
  };
}

export type PhysicsComboId =
  | 'bare_onnx'
  | 'iron_jet_supersonic'
  | 'boot_wing_falcon'
  | 'boot_copter_vtol'
  | 'boot_thruster_solo'
  | 'roller_wing_takeoff'
  | 'roller_jet_skate'
  | 'roller_copter_airskate'
  | 'roller_smooth_glide'
  | 'copter_jet_low_skim'
  | 'wing_jet_glider'
  | 'copter_wing_dual_glide'
  | 'back_jet_deflect'
  | 'wings_glide'
  | 'copter_glide';

export interface ActivePhysicsSummary {
  comboId: PhysicsComboId;
  comboLabel: string;
  comboDesc: string;
  dryMassKg: number;
  fuelMassKg: number;
  totalMassKg: number;
  weightN: number;
  massRatio: number;
  deltaVRemainingMps: number;
  airDensityKgM3: number;
  maxThrustXN: number;
  maxStaticLiftN: number;
  twRatio: number;
  hasRocket: boolean;
  hasElectricLift: boolean;
  hasRollers: boolean;
  hasWings: boolean;
  hasCopter: boolean;
  hasBackJetpack: boolean;
  hasBootThrusters: boolean;
  surfaceMu: number;
  surfaceCrr: number;
  surfaceLabel: string;
  wind: ScreenWindSample;
  dragAreaM2: number;
  rocketFuelPct: number;
  wingBatteryPct: number;
  batteryWh: number;
  canRunwayTakeoff: boolean;
}

export type PhysicsFlightMissionId =
  | 'none'
  | 'slow_random'
  | 'slow_copter'
  | 'fly_to_window'
  | 'free_roam_flight'
  | 'rescue'
  | 'test_4rockets_pid'
  | 'test_copter_pid'
  | 'glide_parachute'
  | 'glide_wings'
  | 'landing_retroburn';

export type PhysicsMissionPhase =
  | 'idle'
  | 'takeoff'
  | 'hover_pid'
  | 'glide'
  | 'freefall_arm'
  | 'retroburn';

export interface LiveAccessoryDynamicsState {
  bootLiftN: number;
  backLiftN: number;
  rotorLiftN: number;
  wingLiftN: number;
  backJetThrottle: number;
  bootJetThrottle: number;
  /** Real differential 4-nozzle throttles [bootLeft, bootRight, backLeft, backRight] from PID attitude mixer */
  thrusterThrottles: [number, number, number, number];
  wingThrottle: number;
  copterThrottle: number;
  copterRpm: number;
  groundEffectFactor: number;
  pitchRad: number;
  pitchRateRad: number;
  rollRad: number;
  rollRateRad: number;
  vxMps: number;
  vyMps: number;
  axMps2: number;
  ayMps2: number;
  aeroLiftN: number;
  aoaDeg: number;
  netLiftN: number;
  netThrustXN: number;
  // Articulated 14-DOF flight pose outputs ported from physics_core_3d/duck_rocket.rs
  flightLegPitchRad: number;
  flightHipTrimRad: number;
  flightLegRollRad: number;
  wingPhaseRad: number;
  wingOuterFoldRad: number;
  parachuteDeployFrac: number;
  parachuteCanopyBankRad: number;
  parachuteCanopyPitchRad: number;
  // PID Attitude + Position + Altitude Hover Mission State
  activeMission: PhysicsFlightMissionId;
  missionPhase: PhysicsMissionPhase;
  missionElapsedSec: number;
  hoverHoldTimerSec: number;
  pidHoldActive: boolean;
  pidTargetX: number;
  pidTargetY: number;
  pidErrX: number;
  pidErrY: number;
  groundBoostActive: boolean;
  groundBoostTimer: number;
  fuelDepletedNotified: boolean;
  batteryDepletedNotified: boolean;
  // Real physics_core_3d fuel (kg) & battery (Wh) + percentages
  fuelMassKg: number;
  batteryWh: number;
  rocketFuelPct: number;
  wingBatteryPct: number;
  powerWatts: number;
  // Live Force Component Breakdown (Newtons) for Character Physics UI
  forceGravityN: number;
  forceThrustXN: number;
  forceThrustZN: number;
  forceLiftN: number;
  forceDragXN: number;
  forceDragZN: number;
  forceWindXN: number;
  forceWindZN: number;
  forceFrictionN: number;
  windLeanRad: number;
  windCrouchBiasM: number;
  windWalkSpeedScale: number;
  windTier: 0 | 1 | 2 | 3;
  windAeroLiftN: number;
}

const dyn: LiveAccessoryDynamicsState = {
  backJetThrottle: 0,
  bootJetThrottle: 0,
  bootLiftN: 0, backLiftN: 0, rotorLiftN: 0, wingLiftN: 0,
  thrusterThrottles: [0, 0, 0, 0],
  wingThrottle: 0,
  copterThrottle: 0,
  copterRpm: 0,
  groundEffectFactor: 1.0,
  pitchRad: 0,
  pitchRateRad: 0,
  rollRad: 0,
  rollRateRad: 0,
  vxMps: 0,
  vyMps: 0,
  axMps2: 0,
  ayMps2: 0,
  aeroLiftN: 0,
  aoaDeg: 0,
  netLiftN: 0,
  netThrustXN: 0,
  flightLegPitchRad: 0,
  flightHipTrimRad: 0,
  flightLegRollRad: 0,
  wingPhaseRad: 0,
  wingOuterFoldRad: 0,
  parachuteDeployFrac: 0,
  parachuteCanopyBankRad: 0,
  parachuteCanopyPitchRad: 0,
  activeMission: 'none',
  missionPhase: 'idle',
  missionElapsedSec: 0,
  hoverHoldTimerSec: 0,
  pidHoldActive: false,
  pidTargetX: 0,
  pidTargetY: 0,
  pidErrX: 0,
  pidErrY: 0,
  groundBoostActive: false,
  groundBoostTimer: 0,
  fuelDepletedNotified: false,
  batteryDepletedNotified: false,
  fuelMassKg: INITIAL_FUEL_MASS_KG,
  batteryWh: INITIAL_BATTERY_WH,
  rocketFuelPct: 100,
  wingBatteryPct: 100,
  powerWatts: 0,
  forceGravityN: BASE_DUCK_MASS_KG * GRAVITY_MPS2,
  forceThrustXN: 0,
  forceThrustZN: 0,
  forceLiftN: 0,
  forceDragXN: 0,
  forceDragZN: 0,
  forceWindXN: 0,
  forceWindZN: 0,
  forceFrictionN: 0,
  windLeanRad: 0,
  windCrouchBiasM: 0,
  windWalkSpeedScale: 1.0,
  windTier: 0,
  windAeroLiftN: 0,
};

// Exact PID integrators ported from physics_core_3d/character_microduck/config.toml & duck_rocket.rs
// Dynamically updated when importing `desktop_physics_profile.json` from physics_core_3d!
let PID_KP_ALT = 5.5;
let PID_KI_ALT = 1.4;
let PID_KD_ALT = 3.6;
let PID_KP_POS = 2.4;
let PID_KI_POS = 0.45;
let PID_KD_POS = 2.2;
let PID_KP_ATT = 1.9;
let PID_KD_ATT = 0.38;

export interface WindCalibrationProfile {
  exportedAtUnixS: number;
  sourceSurface: string;
  sourcePolicy: string;
  windSlipThresholdMpsDesktop: number;
  windSlipThresholdMpsWindow: number;
  windSlipThresholdMpsRoller: number;
  windTipThresholdMps: number;
  windLeanRadPerN: number;
  windDragAreaEffM2: number;
  airWindDriftGain: number;
  retroburnBrakeMarginM: number;
  measuredWindSpeedMps: number;
  measuredWindCompassDeg: number;
  measuredWindFlowMode: string;
  calibrationNotes: string;
}

const WIND_CAL_STORAGE_KEY = 'mate_sim_wind_calibration_v1';

export const DEFAULT_WIND_CALIBRATION: WindCalibrationProfile = {
  exportedAtUnixS: 0,
  sourceSurface: 'Mặc định physics_core_3d',
  sourcePolicy: 'velstand',
  windSlipThresholdMpsDesktop: 5.5,
  windSlipThresholdMpsWindow: 10.5,
  windSlipThresholdMpsRoller: 2.2,
  windTipThresholdMps: 13.5,
  windLeanRadPerN: 0.145,
  windDragAreaEffM2: 0.032,
  airWindDriftGain: 1.0,
  retroburnBrakeMarginM: 0.28,
  measuredWindSpeedMps: 0,
  measuredWindCompassDeg: 90,
  measuredWindFlowMode: 'Dryden',
  calibrationNotes: 'Mặc định chuẩn physics_core_3d (chưa nạp file đo từ Lab 3D)',
};

let windCalibration: WindCalibrationProfile = loadWindCalibration();

function loadWindCalibration(): WindCalibrationProfile {
  try {
    const raw = localStorage.getItem(WIND_CAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WIND_CALIBRATION };
    const p = JSON.parse(raw) as Partial<WindCalibrationProfile>;
    return {
      exportedAtUnixS: clampNum(p.exportedAtUnixS, 0, 9e12, 0),
      sourceSurface: typeof p.sourceSurface === 'string' ? p.sourceSurface : DEFAULT_WIND_CALIBRATION.sourceSurface,
      sourcePolicy: typeof p.sourcePolicy === 'string' ? p.sourcePolicy : DEFAULT_WIND_CALIBRATION.sourcePolicy,
      windSlipThresholdMpsDesktop: clampNum(p.windSlipThresholdMpsDesktop, 0.8, 30, 5.5),
      windSlipThresholdMpsWindow: clampNum(p.windSlipThresholdMpsWindow, 1.5, 40, 10.5),
      windSlipThresholdMpsRoller: clampNum(p.windSlipThresholdMpsRoller, 0.4, 20, 2.2),
      windTipThresholdMps: clampNum(p.windTipThresholdMps, 4.0, 40, 13.5),
      windLeanRadPerN: clampNum(p.windLeanRadPerN, 0.03, 0.45, 0.145),
      windDragAreaEffM2: clampNum(p.windDragAreaEffM2, 0.01, 0.5, 0.032),
      airWindDriftGain: clampNum(p.airWindDriftGain, 0.4, 3.0, 1.0),
      retroburnBrakeMarginM: clampNum(p.retroburnBrakeMarginM, 0.1, 1.0, 0.28),
      measuredWindSpeedMps: clampNum(p.measuredWindSpeedMps, 0, 60, 0),
      measuredWindCompassDeg: clampNum(p.measuredWindCompassDeg, 0, 360, 90),
      measuredWindFlowMode: typeof p.measuredWindFlowMode === 'string' ? p.measuredWindFlowMode : 'Dryden',
      calibrationNotes:
        typeof p.calibrationNotes === 'string' && p.calibrationNotes.trim()
          ? p.calibrationNotes
          : DEFAULT_WIND_CALIBRATION.calibrationNotes,
    };
  } catch {
    return { ...DEFAULT_WIND_CALIBRATION };
  }
}

export function getWindCalibrationProfile(): WindCalibrationProfile {
  return { ...windCalibration };
}

export function applyDesktopPhysicsProfileFromSim(jsonText: string): {
  ok: boolean;
  message: string;
  profile?: WindCalibrationProfile;
} {
  try {
    const parsed = JSON.parse(jsonText) as {
      exportedAtUnixS?: number;
      sourceSurface?: string;
      sourcePolicy?: string;
      tuning?: Record<string, number>;
      pid?: Record<string, number>;
      windCalibration?: Partial<WindCalibrationProfile>;
    };
    if (parsed.tuning && typeof parsed.tuning === 'object') {
      const t = parsed.tuning;
      const next: Partial<AccessoryPhysicsTuning> = {};
      if (Number.isFinite(t.gravityMps2)) next.gravityMps2 = t.gravityMps2;
      if (Number.isFinite(t.duckDryMassKg)) next.duckDryMassKg = t.duckDryMassKg;
      if (Number.isFinite(t.desktopCrr)) next.desktopCrr = t.desktopCrr;
      if (Number.isFinite(t.windowCrr)) next.windowCrr = t.windowCrr;
      if (Number.isFinite(t.surfaceMu)) next.surfaceMu = t.surfaceMu;
      if (Number.isFinite(t.airDragScale)) next.airDragScale = t.airDragScale;
      if (Number.isFinite(t.windScale)) next.windScale = t.windScale;
      if (Number.isFinite(t.backJetThrustEachN)) {
        next.backJetpackScale = clampNum(t.backJetThrustEachN / 7.5, 0.4, 1.6, 1.0);
      }
      if (Number.isFinite(t.bootJetThrustEachN)) next.bootThrustEachN = t.bootJetThrustEachN;
      if (Number.isFinite(t.copterRotorRadiusM)) next.copterRotorRadiusM = t.copterRotorRadiusM;
      if (Number.isFinite(t.copterMaxRpm)) next.copterMaxRpm = t.copterMaxRpm;
      if (Number.isFinite(t.wingAreaEachM2)) next.wingAreaEachM2 = t.wingAreaEachM2;
      if (Number.isFinite(t.wingLiftScale)) next.wingLiftScale = t.wingLiftScale;
      if (Number.isFinite(t.parachuteRadiusM)) next.parachuteRadiusM = t.parachuteRadiusM;
      if (Number.isFinite(t.parachuteCd)) next.parachuteCd = t.parachuteCd;
      updateAccessoryPhysicsTuning(next);
    }
    if (parsed.pid && typeof parsed.pid === 'object') {
      const p = parsed.pid;
      if (Number.isFinite(p.kpAlt)) PID_KP_ALT = clampNum(p.kpAlt, 1.0, 15.0, 5.5);
      if (Number.isFinite(p.kiAlt)) PID_KI_ALT = clampNum(p.kiAlt, 0.0, 6.0, 1.4);
      if (Number.isFinite(p.kdAlt)) PID_KD_ALT = clampNum(p.kdAlt, 0.5, 10.0, 3.6);
      if (Number.isFinite(p.kpPos)) PID_KP_POS = clampNum(p.kpPos, 0.4, 10.0, 2.4);
      if (Number.isFinite(p.kiPos)) PID_KI_POS = clampNum(p.kiPos, 0.0, 4.0, 0.45);
      if (Number.isFinite(p.kdPos)) PID_KD_POS = clampNum(p.kdPos, 0.3, 8.0, 2.2);
      if (Number.isFinite(p.kpAtt)) PID_KP_ATT = clampNum(p.kpAtt, 0.4, 8.0, 1.9);
      if (Number.isFinite(p.kdAtt)) PID_KD_ATT = clampNum(p.kdAtt, 0.05, 3.0, 0.38);
    }
    if (parsed.windCalibration && typeof parsed.windCalibration === 'object') {
      const wc = parsed.windCalibration;
      windCalibration = {
        exportedAtUnixS: clampNum(parsed.exportedAtUnixS, 0, 9e12, Math.floor(Date.now() / 1000)),
        sourceSurface: parsed.sourceSurface || 'physics_core_3d',
        sourcePolicy: parsed.sourcePolicy || 'velstand',
        windSlipThresholdMpsDesktop: clampNum(wc.windSlipThresholdMpsDesktop, 0.8, 30, 5.5),
        windSlipThresholdMpsWindow: clampNum(wc.windSlipThresholdMpsWindow, 1.5, 40, 10.5),
        windSlipThresholdMpsRoller: clampNum(wc.windSlipThresholdMpsRoller, 0.4, 20, 2.2),
        windTipThresholdMps: clampNum(wc.windTipThresholdMps, 4.0, 40, 13.5),
        windLeanRadPerN: clampNum(wc.windLeanRadPerN, 0.03, 0.45, 0.145),
        windDragAreaEffM2: clampNum(wc.windDragAreaEffM2, 0.01, 0.5, 0.032),
        airWindDriftGain: clampNum(wc.airWindDriftGain, 0.4, 3.0, 1.0),
        retroburnBrakeMarginM: clampNum(wc.retroburnBrakeMarginM, 0.1, 1.0, 0.28),
        measuredWindSpeedMps: clampNum(wc.measuredWindSpeedMps, 0, 60, 0),
        measuredWindCompassDeg: clampNum(wc.measuredWindCompassDeg, 0, 360, 90),
        measuredWindFlowMode: wc.measuredWindFlowMode || 'Dryden',
        calibrationNotes: wc.calibrationNotes || 'Đã nạp profile đo từ physics_core_3d',
      };
      try {
        localStorage.setItem(WIND_CAL_STORAGE_KEY, JSON.stringify(windCalibration));
      } catch {
        // ignore storage errors
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('accessory-physics-tuning-changed', { detail: { ...tuning } }));
    }
    return {
      ok: true,
      message: `[SYNC] Đã nạp profile từ physics_core_3d (${windCalibration.sourceSurface} · ${windCalibration.sourcePolicy})`,
      profile: { ...windCalibration },
    };
  } catch (err) {
    return {
      ok: false,
      message: `[ERROR] Lỗi đọc desktop_physics_profile.json: ${String(err)}`,
    };
  }
}

export function buildDesktopInboundSyncPayload(): Record<string, unknown> {
  const w = sampleScreenWeatherWind(0.5);
  const summary = computeActivePhysicsSummary();
  return {
    windKmh: Number(w.windKmh.toFixed(1)),
    windDirDeg: Number(w.dirDeg.toFixed(1)),
    gravityMps2: Number(tuning.gravityMps2.toFixed(4)),
    duckDryMassKg: Number(tuning.duckDryMassKg.toFixed(6)),
    desktopCrr: Number(tuning.desktopCrr.toFixed(4)),
    surfaceMu: Number(tuning.surfaceMu.toFixed(3)),
    backJetpack: summary.hasBackJetpack,
    bootThrusters: summary.hasBootThrusters,
    bambooCopter: summary.hasCopter,
    miniWings: summary.hasWings,
    parachute: appState.activeHeadAccessory === 'rain_umbrella',
    rollerSkates: summary.hasRollers,
    backJetThrustEachN: Number((7.5 * tuning.backJetpackScale).toFixed(3)),
    bootJetThrustEachN: Number(tuning.bootThrustEachN.toFixed(3)),
    copterRotorRadiusM: Number(tuning.copterRotorRadiusM.toFixed(4)),
    copterMaxRpm: Number(tuning.copterMaxRpm.toFixed(1)),
    wingAreaEachM2: Number(tuning.wingAreaEachM2.toFixed(4)),
    parachuteRadiusM: Number(tuning.parachuteRadiusM.toFixed(3)),
    parachuteCd: Number(tuning.parachuteCd.toFixed(3)),
    onnxPolicy: summary.hasRollers ? 'roller' : 'velstand',
    startInOnnx: !summary.hasRocket && !summary.hasCopter && !summary.hasWings,
  };
}

export async function syncPhysicsProfileFromSimBackend(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const jsonText = await invoke<string>('rocket_sim_read_desktop_profile');
    const res = applyDesktopPhysicsProfileFromSim(jsonText);
    return { ok: res.ok, message: res.message };
  } catch (err) {
    return { ok: false, message: String(err) };
  }
}

export async function launchPhysicsCoreWithDesktopSync(preset?: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  const summary = computeActivePhysicsSummary();
  const autoPreset =
    preset ||
    (summary.hasCopter && !summary.hasRocket
      ? 'microduck-bamboo'
      : summary.hasWings && !summary.hasRocket
        ? 'microduck-wings'
        : 'microduck-jetpack');
  const syncJson = JSON.stringify(buildDesktopInboundSyncPayload(), null, 2);
  const res = await invoke<{ message: string }>('rocket_sim_launch', {
    preset: autoPreset,
    syncJson,
  });
  return res.message;
}

let pidAltIntegral = 0;
let pidPosIntegralX = 0;
let pidPitchIntegral = 0;
let pidRollIntegral = 0;

let dragSavedAnchorX: number | null = null;
let dragSavedAnchorY: number | null = null;
let dragStartedFromPidHover = false;

export function resetPidIntegrators(): void {
  pidAltIntegral = 0;
  pidPosIntegralX = 0;
  pidPitchIntegral = 0;
  pidRollIntegral = 0;
}

export function startAccessoryPhysicsMission(
  mission: PhysicsFlightMissionId,
  targetX: number,
  targetY: number
): void {
  resetPidIntegrators();
  dyn.activeMission = mission;
  dyn.missionElapsedSec = 0;
  dyn.hoverHoldTimerSec = 0;
  dyn.pidTargetX = targetX;
  dyn.pidTargetY = targetY;
  dyn.pidErrX = 0;
  dyn.pidErrY = 0;
  dyn.parachuteDeployFrac = 0;
  dyn.wingPhaseRad = 0;
  if (mission === 'rescue') {
    dyn.backJetThrottle = dyn.bootJetThrottle = dyn.copterThrottle = dyn.copterRpm = 0;
    dyn.thrusterThrottles = [0, 0, 0, 0];
    dyn.bootLiftN = dyn.backLiftN = dyn.rotorLiftN = dyn.wingLiftN = 0;
  }
  dyn.fuelDepletedNotified = false;
  dyn.batteryDepletedNotified = false;

  if (
    mission === 'slow_random' ||
    mission === 'slow_copter' ||
    mission === 'fly_to_window' ||
    mission === 'free_roam_flight' ||
    mission === 'test_4rockets_pid' ||
    mission === 'test_copter_pid'
  ) {
    dyn.missionPhase = 'takeoff';
    dyn.pidHoldActive = true;
  } else if (mission === 'landing_retroburn') {
    dyn.missionPhase = 'freefall_arm';
    dyn.pidHoldActive = false;
  } else if (mission === 'rescue' || mission === 'glide_parachute' || mission === 'glide_wings') {
    dyn.missionPhase = 'glide';
    dyn.pidHoldActive = false;
  } else {
    dyn.missionPhase = 'idle';
    dyn.pidHoldActive = false;
  }
  emitResourcesTelemetry(true);
}

export function setAccessoryFlightTarget(
  targetX: number,
  targetY: number,
  phase?: PhysicsMissionPhase
): void {
  dyn.pidTargetX = targetX;
  dyn.pidTargetY = targetY;
  if (phase) {
    dyn.missionPhase = phase;
    dyn.pidHoldActive = phase === 'takeoff' || phase === 'hover_pid';
  }
}

export function cancelAccessoryPhysicsMission(): void {
  dyn.parachuteDeployFrac = 0;
  dyn.activeMission = 'none';
  dyn.missionPhase = 'idle';
  dyn.pidHoldActive = false;
  dyn.missionElapsedSec = 0;
  dyn.hoverHoldTimerSec = 0;
  dyn.thrusterThrottles = [0, 0, 0, 0];
  dragStartedFromPidHover = false;
  resetPidIntegrators();
}

/**
 * Called right when the user grabs the duck with mouse/touch.
 * Remembers the hover anchor so releasing the duck lets PID Attitude+Position control fly it right back!
 */
export function capturePidAnchorBeforeDrag(posX: number, posY: number): void {
  if (dyn.pidHoldActive || dyn.activeMission === 'test_4rockets_pid' || dyn.activeMission === 'test_copter_pid') {
    dragSavedAnchorX = dyn.pidTargetX;
    dragSavedAnchorY = dyn.pidTargetY;
    dragStartedFromPidHover = true;
  } else if (
    tuning.pidBalanceEnabled &&
    (appState.hasBootThrusters() || appState.hasBambooCopter() || appState.hasBackJetpack())
  ) {
    dragSavedAnchorX = posX;
    dragSavedAnchorY = Math.min(posY, Math.max(140, posY - 90));
    dragStartedFromPidHover = false;
  } else {
    dragSavedAnchorX = null;
    dragSavedAnchorY = null;
    dragStartedFromPidHover = false;
  }
}

/**
 * Called on pointer release after dragging:
 * - If PID Balance is ON and the duck was in PID Hover (or dragged away while wearing flight gear with active PID),
 *   activates real PID Return-to-Target flight (NO teleporting — genuine attitude tilt + differential thruster burn!).
 */
export function evaluatePidReturnOnDragRelease(
  releaseX: number,
  releaseY: number,
  floorY: number
): boolean {
  const hasPoweredFlight =
    appState.hasBootThrusters() || appState.hasBambooCopter() || appState.hasBackJetpack();
  if (!tuning.pidBalanceEnabled || !hasPoweredFlight) {
    dragSavedAnchorX = null;
    dragSavedAnchorY = null;
    dragStartedFromPidHover = false;
    return false;
  }

  // Case 1: User dragged the duck away while it was already in PID Hover!
  if (dragStartedFromPidHover && dragSavedAnchorX !== null && dragSavedAnchorY !== null) {
    dyn.pidTargetX = dragSavedAnchorX;
    dyn.pidTargetY = dragSavedAnchorY;
    dyn.pidHoldActive = true;
    dyn.missionPhase = 'hover_pid';
    dyn.hoverHoldTimerSec = 0; // Reset hover timer so user can pull & watch PID recover repeatedly!
    resetPidIntegrators();
    dragStartedFromPidHover = false;
    return true;
  }

  // Case 2: User wears powered VTOL gear (Boot Thrusters or Coaxial Copter) and pulled duck up into mid-air with PID ON:
  // Lock a hover point near its pre-drag X / mid-air height if dragged significantly away -> flies back to equilibrium!
  const canHoverVtol = appState.hasBootThrusters() || appState.hasBambooCopter();
  if (
    canHoverVtol &&
    dragSavedAnchorX !== null &&
    dragSavedAnchorY !== null &&
    floorY - releaseY > 130
  ) {
    const pulledDist = Math.hypot(releaseX - dragSavedAnchorX, releaseY - dragSavedAnchorY);
    if (pulledDist > 75) {
      dyn.pidTargetX = dragSavedAnchorX;
      dyn.pidTargetY = Math.max(120, Math.min(floorY - 140, dragSavedAnchorY));
      dyn.pidHoldActive = true;
      dyn.activeMission = appState.hasBootThrusters() ? 'test_4rockets_pid' : 'test_copter_pid';
      dyn.missionPhase = 'hover_pid';
      dyn.hoverHoldTimerSec = 0;
      resetPidIntegrators();
      dragStartedFromPidHover = false;
      return true;
    }
  }

  dragSavedAnchorX = null;
  dragSavedAnchorY = null;
  dragStartedFromPidHover = false;
  return false;
}

let lastHudEmitMs = 0;

export function getLiveAccessoryDynamics(): Readonly<LiveAccessoryDynamicsState> {
  return dyn;
}

/** Drop ambient wind only. Preserve velocity, gravity, thrust and still-air drag. */
export function clearAmbientWindForces(): void {
  dyn.forceWindXN = dyn.forceWindZN = 0;
  dyn.windLeanRad = dyn.windCrouchBiasM = dyn.windAeroLiftN = 0;
  dyn.windTier = 0;
  dyn.windWalkSpeedScale = 1;
}

/** Sync exact Rapier3D actuator telemetry from Native C3 Flight Core or `.duckflight.json` clips into live VFX state. */
export function applyNativeFlightTelemetryToLiveDynamics(tel: {
  thrusters?: readonly [number, number, number, number];
  pitchRad?: number;
  rollRad?: number;
  copterRpm?: number;
  parachuteDeployFrac?: number;
  fuelMassKg?: number;
  batteryWh?: number;
}): void {
  if (tel.thrusters) {
    dyn.thrusterThrottles[0] = tel.thrusters[0];
    dyn.thrusterThrottles[1] = tel.thrusters[1];
    dyn.thrusterThrottles[2] = tel.thrusters[2];
    dyn.thrusterThrottles[3] = tel.thrusters[3];
  }
  if (tel.pitchRad !== undefined && Number.isFinite(tel.pitchRad)) dyn.pitchRad = tel.pitchRad;
  if (tel.rollRad !== undefined && Number.isFinite(tel.rollRad)) dyn.rollRad = tel.rollRad;
  if (tel.copterRpm !== undefined && Number.isFinite(tel.copterRpm)) dyn.copterRpm = tel.copterRpm;
  if (tel.parachuteDeployFrac !== undefined && Number.isFinite(tel.parachuteDeployFrac)) {
    dyn.parachuteDeployFrac = tel.parachuteDeployFrac;
  }
  if (tel.fuelMassKg !== undefined && Number.isFinite(tel.fuelMassKg)) {
    dyn.fuelMassKg = Math.max(0, Math.min(INITIAL_FUEL_MASS_KG, tel.fuelMassKg));
    dyn.rocketFuelPct = (dyn.fuelMassKg / INITIAL_FUEL_MASS_KG) * 100;
  }
  if (tel.batteryWh !== undefined && Number.isFinite(tel.batteryWh)) {
    dyn.batteryWh = Math.max(0, Math.min(INITIAL_BATTERY_WH, tel.batteryWh));
    dyn.wingBatteryPct = (dyn.batteryWh / INITIAL_BATTERY_WH) * 100;
  }
}

export function getFlightPoseInput(elapsedSec: number, deltaSec: number): PhysicsCoreFlightPoseInput {
  const mode = appState.hasLandingUmbrella() && (dyn.activeMission === 'rescue' || dyn.parachuteDeployFrac > 0.1)
    ? 'parachute_glide'
    : appState.hasBootThrusters() || appState.hasBackJetpack()
      ? 'rocket_pid' : appState.hasBambooCopter() ? 'copter_pid' : 'wing_glide';
  return {
    mode, elapsedSec, deltaSec,
    loads: tuning.flightDynamics ? dyn : undefined,
    pitchRad: dyn.pitchRad, rollRad: dyn.rollRad,
    flightLegPitchRad: dyn.flightLegPitchRad, flightHipTrimRad: dyn.flightHipTrimRad,
    flightLegRollRad: dyn.flightLegRollRad, vxMps: dyn.vxMps, vyMps: dyn.vyMps,
    parachuteDeployFrac: dyn.parachuteDeployFrac,
  };
}

export function refillAccessoryResources(): void {
  dyn.fuelMassKg = INITIAL_FUEL_MASS_KG;
  dyn.batteryWh = INITIAL_BATTERY_WH;
  dyn.rocketFuelPct = 100;
  dyn.wingBatteryPct = 100;
  dyn.fuelDepletedNotified = false;
  dyn.batteryDepletedNotified = false;
  emitResourcesTelemetry(true);
}

export function triggerGroundComboBoost(durationSec = 2.6): void {
  dyn.groundBoostActive = true;
  dyn.groundBoostTimer = Math.max(dyn.groundBoostTimer, durationSec);
}

export function stopGroundComboBoost(): void {
  dyn.groundBoostActive = false;
  dyn.groundBoostTimer = 0;
}

/** Exact Bamboo Copter aerodynamic thrust from physics_core_3d/duck_rocket.rs & config.toml:
 *  T = C_T * rho * n^2 * D^4 * 2 * 0.85 * GE, capped at config.toml max_thrust_n = 16.5 N! */
function computeBambooCopterMaxThrustN(rho: number, geFactor: number): number {
  const d = 2.0 * tuning.copterRotorRadiusM;
  const nMax = tuning.copterMaxRpm / 60.0; // rev/s
  const singleMax = CT_PROP * rho * nMax * nMax * Math.pow(d, 4) * geFactor;
  const coaxialMax = singleMax * 2.0 * COAX_EFF;
  return Math.min(16.5 * geFactor, coaxialMax) * tuning.wingLiftScale;
}

export function getActiveWingAirfoil(): AirfoilProfile {
  const totalArea = Math.max(0.02, tuning.wingAreaEachM2 * 2.0);
  const chord = 0.09;
  const spanEach = tuning.wingAreaEachM2 / chord;
  const ar = Math.max(1.2, (spanEach * 2.0) / chord);
  return {
    ...MINI_WING_AIRFOIL,
    area: totalArea,
    chord,
    aspectRatio: ar,
  };
}

export function getParachuteEffectiveDragArea(): number {
  const r = tuning.parachuteRadiusM;
  return PI * r * r * tuning.parachuteCd;
}

export function computeActivePhysicsSummary(onWindowSurface?: boolean): ActivePhysicsSummary {
  const head = appState.activeHeadAccessory || 'none';
  const back = appState.activeBackAccessory || 'none';
  const feet = appState.activeFeetAccessory || 'none';
  const weapon = appState.activeWeaponAccessory || 'none';
  const costume = appState.activeCostume || 'none';
  const hasRollers = appState.microduckRollersMode && feet === 'none';

  const equippedIds: AccessoryType[] = [head, back, feet, weapon, costume].filter(
    (id) => id !== 'none'
  );

  const hasBackJetpack = appState.hasBackJetpack();
  const hasBootThrusters = appState.hasBootThrusters();
  const hasWings = appState.hasMiniWings();
  const hasCopter = appState.hasBambooCopter();
  const hasParachute = head === 'rain_umbrella';
  const hasRocket = hasBackJetpack || hasBootThrusters;
  const hasElectricLift = hasWings || hasCopter;

  const tempC =
    appState.weatherSourceMode === 'custom' ? appState.weatherCustomTempC : appState.weatherTempC;
  const airDensityKgM3 = computeAirDensity(tempC, 0.2);

  let dryMassKg = tuning.duckDryMassKg + (hasRollers ? ROLLER_SKATES_MASS_KG : 0);
  let maxThrustXN = 0;
  let maxStaticLiftN = 0;
  let dragAreaM2 = 0.028 * tuning.airDragScale; // config.toml frontal_area_m2 * cd_body

  for (const id of equippedIds) {
    const sp = ACCESSORY_PHYSICS_SPECS[id] || ZERO_SPEC;
    dryMassKg += sp.massKg;
    dragAreaM2 += sp.dragAreaM2 * tuning.airDragScale;

    if (id === 'back_jetpack') {
      maxThrustXN += sp.thrustXN * tuning.backJetpackScale;
      maxStaticLiftN += sp.thrustZN * tuning.backJetpackScale;
    } else if (id === 'boot_thrusters') {
      const bootTotalZ = tuning.bootThrustEachN * 2.0;
      maxThrustXN += sp.thrustXN * (bootTotalZ / 17.0);
      maxStaticLiftN += bootTotalZ;
    } else if (id === 'mini_wings') {
      const areaScale = tuning.wingAreaEachM2 / 0.026;
      maxThrustXN += sp.thrustXN * tuning.wingLiftScale * Math.sqrt(areaScale);
      maxStaticLiftN += sp.flapLiftN * tuning.wingLiftScale * areaScale;
    } else if (id === 'bamboo_copter') {
      maxStaticLiftN += computeBambooCopterMaxThrustN(airDensityKgM3, 1.0);
    }
  }

  const fuelMassKg = hasRocket ? Math.max(0, dyn.fuelMassKg) : 0;
  const totalMassKg = dryMassKg + fuelMassKg;
  const weightN = totalMassKg * tuning.gravityMps2;
  const twRatio = maxStaticLiftN / Math.max(0.25, weightN);
  const deltaVRemainingMps =
    hasRocket && fuelMassKg > 1e-4
      ? ROCKET_ISP_SEC * GRAVITY_MPS2 * Math.log(totalMassKg / Math.max(0.2, dryMassKg))
      : 0;

  const isOnWin =
    onWindowSurface !== undefined ? onWindowSurface : appState.attachedWindowHwnd !== null;
  const surfaceCrr = hasRollers
    ? isOnWin
      ? tuning.windowCrr
      : tuning.desktopCrr
    : isOnWin
      ? 0.42
      : 0.22;
  const surfaceMu = hasRollers
    ? isOnWin
      ? tuning.surfaceMu * 0.52
      : tuning.surfaceMu * 0.28
    : isOnWin
      ? tuning.surfaceMu
      : tuning.surfaceMu * 0.52;
  const surfaceLabel = isOnWin
    ? hasRollers
      ? 'Nóc cửa sổ (C_rr cao · Bám nhanh)'
      : 'Nóc cửa sổ (Ma sát lớn)'
    : hasRollers
      ? 'Taskbar máy tính (Patin trơn · Lướt xa)'
      : 'Taskbar máy tính (Trơn)';

  const wind = sampleScreenWeatherWind(0.4);
  const canRunwayTakeoff = hasRollers && (hasWings || (hasCopter && hasBackJetpack));

  let comboId: PhysicsComboId = 'bare_onnx';
  let comboLabel = hasParachute ? 'Dù Hàng Không 12 Múi (physics_core_3d)' : 'Nguyên Bản MuJoCo ONNX';
  let comboDesc = hasParachute
    ? `Dù cứu hộ R=${tuning.parachuteRadiusM.toFixed(2)}m · Cd=${tuning.parachuteCd.toFixed(2)} · Hãm rơi theo lực cản khí động`
    : `Chạy 100% policy ONNX gốc (${totalMassKg.toFixed(2)} kg · g=${tuning.gravityMps2.toFixed(2)} m/s²)`;

  if (hasBootThrusters && hasBackJetpack) {
    comboId = 'iron_jet_supersonic';
    comboLabel = 'Bay Phản Lực Siêu Thanh (Iron-Jet)';
    comboDesc = 'Tên lửa chân nâng đứng mạnh + tên lửa lưng đẩy chéo tốc độ cao (đốt xăng Isp 140s)';
  } else if (hasBootThrusters && hasWings) {
    comboId = 'boot_wing_falcon';
    comboLabel = 'Bay Lượn Falcon (Tên Lửa Chân + Cánh)';
    comboDesc = 'Tên lửa chân đẩy vút lên cao; kết hợp Airfoil cánh tạo lực nâng & lượn êm khi cạn xăng';
  } else if (hasBootThrusters && hasCopter) {
    comboId = 'boot_copter_vtol';
    comboLabel = 'Treo Thẳng Đứng VTOL Kép';
    comboDesc = 'Tên lửa chân nâng mạnh + Chong chóng đỉnh đầu tạo mô-men con lắc giữ siêu thẳng';
  } else if (hasBootThrusters) {
    comboId = 'boot_thruster_solo';
    comboLabel = 'Tên Lửa Chân Iron Man (TVC)';
    comboDesc = 'Cất cánh thẳng đứng & đốt hãm hạ cánh chuẩn Newton bằng 2 ống tên lửa chân';
  } else if (hasRollers && hasWings) {
    comboId = 'roller_wing_takeoff';
    comboLabel = 'Đường Băng Patin + Cánh (Trượt Cất Cánh)';
    comboDesc = 'Chạy đà patin trên taskbar trơn -> lực nâng Airfoil C_L(α) tăng theo v² để tách bánh bay lên!';
  } else if (hasRollers && hasBackJetpack && hasCopter) {
    comboId = 'copter_jet_low_skim';
    comboLabel = 'Patin + Chong Chóng + Tên Lửa Lưng';
    comboDesc = 'Trượt siêu nhẹ + hiệu ứng mặt đất Cheeseman-Bennett nâng vịt bay ngà ngà sát sàn!';
  } else if (hasRollers && hasBackJetpack) {
    comboId = 'roller_jet_skate';
    comboLabel = 'Trượt Patin Phản Lực (Pacejka + Jet)';
    comboDesc = 'Lực đẩy lưng cân bằng + ma sát bánh trơn -> trượt phóng quán tính & drift mép màn hình';
  } else if (hasRollers && hasCopter) {
    comboId = 'roller_copter_airskate';
    comboLabel = 'Lướt Patin Nhẹ Bẫng (Air-Skate)';
    comboDesc = 'Chong chóng giảm trọng lượng đè lên 4 bánh -> trượt xa và bật lướt nhẹ bẫng';
  } else if (hasRollers) {
    comboId = 'roller_smooth_glide';
    comboLabel = 'Lướt Patin Êm (Roller ONNX)';
    comboDesc = 'Chỉ dùng lực chân: lướt nhanh trên taskbar trơn, bám và dừng nhanh hơn trên cửa sổ';
  } else if (hasCopter && hasBackJetpack) {
    comboId = 'copter_jet_low_skim';
    comboLabel = 'Bay Ngà Ngà Thấp (Chong Chóng + Tên Lửa Lưng)';
    comboDesc = 'Bay thấp chéo theo đẩy lưng & hạ dần cực chậm; hiệu ứng mặt đất nâng êm sát taskbar';
  } else if (hasWings && hasBackJetpack) {
    comboId = 'wing_jet_glider';
    comboLabel = 'Lượn Phản Lực Airfoil (Cánh + Tên Lửa Lưng)';
    comboDesc = 'Hạ nhẹ ban đầu lấy tốc độ -> lực nâng Airfoil C_L(α) giữ bay ngang mượt rồi hạ khi hết ga';
  } else if (hasCopter && hasWings) {
    comboId = 'copter_wing_dual_glide';
    comboLabel = 'Lượn Đôi Bồng Bềnh (Cánh + Chong Chóng)';
    comboDesc = 'Tổng lực nâng kép cao -> lơ lửng cực lâu và hạ cánh siêu êm (dùng pin LiPo 4.5 Wh)';
  } else if (hasBackJetpack) {
    comboId = 'back_jet_deflect';
    comboLabel = 'Tên Lửa Đẩy Lưng (Cân Bằng)';
    comboDesc = 'Lực đẩy vừa phải theo khối lượng: đẩy bay lệch ngang trên không & chúi người khi đi bộ';
  } else if (hasWings) {
    comboId = 'wings_glide';
    comboLabel = 'Cánh Robot Cam (Airfoil NACA)';
    comboDesc = 'Đập cánh hãm rơi theo khối lượng mang theo & bị đẩy theo 4 hướng gió thời tiết';
  } else if (hasCopter) {
    comboId = 'copter_glide';
    comboLabel = 'Chong Chóng Tre (Coaxial Rotor)';
    comboDesc = 'Quay cánh quạt 8500 RPM + hiệu ứng mặt đất giảm tốc rơi êm ái';
  }

  return {
    comboId,
    comboLabel,
    comboDesc,
    dryMassKg,
    fuelMassKg,
    totalMassKg,
    weightN,
    massRatio: totalMassKg / BASE_DUCK_MASS_KG,
    deltaVRemainingMps,
    airDensityKgM3,
    maxThrustXN,
    maxStaticLiftN,
    twRatio,
    hasRocket,
    hasElectricLift,
    hasRollers,
    hasWings,
    hasCopter,
    hasBackJetpack,
    hasBootThrusters,
    surfaceMu,
    surfaceCrr,
    surfaceLabel,
    wind,
    dragAreaM2,
    rocketFuelPct: dyn.rocketFuelPct,
    wingBatteryPct: dyn.wingBatteryPct,
    batteryWh: dyn.batteryWh,
    canRunwayTakeoff,
  };
}

function emitResourcesTelemetry(force = false): void {
  if (typeof window === 'undefined') return;
  const now = performance.now();
  if (!force && now - lastHudEmitMs < 110) return;
  lastHudEmitMs = now;
  window.dispatchEvent(
    new CustomEvent('accessory-physics-telemetry', {
      detail: {
        rocketFuelPct: Math.round(dyn.rocketFuelPct),
        wingBatteryPct: Math.round(dyn.wingBatteryPct),
        fuelMassKg: Number(dyn.fuelMassKg.toFixed(3)),
        batteryWh: Number(dyn.batteryWh.toFixed(2)),
        powerWatts: Math.round(dyn.powerWatts),
        backJetThrottle: dyn.backJetThrottle,
        bootJetThrottle: dyn.bootJetThrottle,
        wingThrottle: dyn.wingThrottle,
        copterThrottle: dyn.copterThrottle,
        copterRpm: Math.round(dyn.copterRpm),
        pitchRad: dyn.pitchRad,
        aoaDeg: Number(dyn.aoaDeg.toFixed(1)),
        vxMps: dyn.vxMps,
        vyMps: dyn.vyMps,
      },
    })
  );
}

function spoolTowards(current: number, target: number, spoolSec: number, dt: number): number {
  const k = 1 - Math.exp(-dt / Math.max(0.04, spoolSec));
  return current + (target - current) * k;
}

/** Real Tsiolkovsky fuel consumption scaled for playful desktop duration (~8-14s burn per full tank) */
function consumeRocketFuel(totalThrustN: number, dt: number): boolean {
  if (!tuning.finiteResources || totalThrustN <= 0.05) return false;
  // Physical dm/dt = T / (Isp * g0), scaled by 4.2x so tank drains visibly over ~10-15s of active burn
  const dm = (totalThrustN / (ROCKET_ISP_SEC * GRAVITY_MPS2)) * dt * 4.2;
  dyn.fuelMassKg = Math.max(0, dyn.fuelMassKg - dm);
  dyn.rocketFuelPct = (dyn.fuelMassKg / INITIAL_FUEL_MASS_KG) * 100;
  if (dyn.fuelMassKg <= 1e-4) {
    dyn.fuelMassKg = 0;
    dyn.rocketFuelPct = 0;
    return true;
  }
  return false;
}

/** Real LiPo Wh consumption for rotor + ornithopter wings (~12-18s continuous flight per full charge) */
function consumeBatteryWh(powerW: number, dt: number): boolean {
  dyn.powerWatts = powerW;
  if (!tuning.finiteResources || powerW <= 0.1) return false;
  // Scaled cleanly for visible desktop battery bar during extended flights
  const dWh = (powerW * dt) / 3600.0 * 9.5;
  dyn.batteryWh = Math.max(0, dyn.batteryWh - dWh);
  dyn.wingBatteryPct = (dyn.batteryWh / INITIAL_BATTERY_WH) * 100;
  if (dyn.batteryWh <= 1e-4) {
    dyn.batteryWh = 0;
    dyn.wingBatteryPct = 0;
    return true;
  }
  return false;
}

export function stepAccessoryResourcesIdle(dt: number, isGrounded: boolean): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const summary = computeActivePhysicsSummary();

  if (!dyn.groundBoostActive) {
    dyn.backJetThrottle = spoolTowards(dyn.backJetThrottle, 0, 0.22, safeDt);
  }
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, 0, 0.16, safeDt);
  dyn.thrusterThrottles = [
    dyn.bootJetThrottle,
    dyn.bootJetThrottle,
    dyn.backJetThrottle,
    dyn.backJetThrottle,
  ];
  dyn.wingThrottle = spoolTowards(dyn.wingThrottle, 0, 0.18, safeDt);
  dyn.copterThrottle = spoolTowards(dyn.copterThrottle, 0, 0.28, safeDt);
  dyn.copterRpm = dyn.copterThrottle * tuning.copterMaxRpm;
  dyn.parachuteDeployFrac = Math.max(0, dyn.parachuteDeployFrac - safeDt * 2.2);
  dyn.flightLegPitchRad *= Math.exp(-8 * safeDt);
  dyn.flightHipTrimRad *= Math.exp(-8 * safeDt);
  dyn.flightLegRollRad *= Math.exp(-8 * safeDt);
  dyn.wingOuterFoldRad *= Math.exp(-8 * safeDt);
  if (isGrounded && dyn.activeMission !== 'none' && dyn.missionPhase !== 'takeoff') {
    cancelAccessoryPhysicsMission();
  }
  dyn.powerWatts = 0;
  dyn.forceGravityN = summary.weightN;
  dyn.forceThrustXN = 0;
  dyn.forceThrustZN = 0;
  dyn.forceLiftN = 0;
  dyn.forceDragXN = 0;
  dyn.forceDragZN = 0;
  const wind = summary.wind;
  const pressure = 0.5 * summary.airDensityKgM3 * 0.88 * Math.max(summary.dragAreaM2, windCalibration.windDragAreaEffM2) * 3.2 * DESKTOP_WIND_FORCE_FRACTION;
  const fWindX = pressure * wind.windVxMps * Math.abs(wind.windVxMps);
  const fWindZ = -pressure * wind.windVyMps * Math.abs(wind.windVyMps);
  dyn.forceWindXN = fWindX;
  dyn.forceWindZN = fWindZ;
  dyn.forceFrictionN = isGrounded ? Math.min(Math.abs(fWindX), summary.surfaceMu * summary.weightN) : 0;
  // Tầng 1: Nghiêng thân + cổ theo đúng hệ số windLeanRadPerN đo từ physics_core_3d
  const targetLean = Math.max(-0.32, Math.min(0.32, fWindX * windCalibration.windLeanRadPerN));
  dyn.windLeanRad += (targetLean - dyn.windLeanRad) * Math.min(1, safeDt * 5.0);
  dyn.pitchRad += (0 - dyn.pitchRad) * Math.min(1, safeDt * 7.5);
  dyn.rollRad += (dyn.windLeanRad - dyn.rollRad) * Math.min(1, safeDt * 7.5);

  if (isGrounded) {
    if (dyn.backJetThrottle < 0.08 && dyn.bootJetThrottle < 0.08 && dyn.fuelMassKg < INITIAL_FUEL_MASS_KG) {
      dyn.fuelMassKg = Math.min(INITIAL_FUEL_MASS_KG, dyn.fuelMassKg + INITIAL_FUEL_MASS_KG * 0.14 * safeDt);
      dyn.rocketFuelPct = (dyn.fuelMassKg / INITIAL_FUEL_MASS_KG) * 100;
      if (dyn.rocketFuelPct > 25) dyn.fuelDepletedNotified = false;
    }
    if (dyn.wingThrottle < 0.08 && dyn.copterThrottle < 0.08 && dyn.batteryWh < INITIAL_BATTERY_WH) {
      dyn.batteryWh = Math.min(INITIAL_BATTERY_WH, dyn.batteryWh + INITIAL_BATTERY_WH * 0.16 * safeDt);
      dyn.wingBatteryPct = (dyn.batteryWh / INITIAL_BATTERY_WH) * 100;
      if (dyn.wingBatteryPct > 25) dyn.batteryDepletedNotified = false;
    }
  }

  if (summary.hasRocket || summary.hasElectricLift || wind.speedMps > 0.2) {
    emitResourcesTelemetry(false);
  }
}

/**
 * Calibrated 3-Tier Screen-Space Wind Physics (Sim-to-Desktop from physics_core_3d):
 * - Tier 1 (Nhẹ -> Vừa): Vịt nghiêng thân + cổ theo `windLeanRadPerN` ngược chiều gió; bước đi ONNX ngược gió chậm lại, xuôi gió nhanh hơn.
 * - Tier 2 (> windSlipThreshold theo bề mặt Patin / Taskbar / Cửa sổ): Gió thắng ma sát đẩy trượt thật trên màn hình.
 * - Tier 3 (> windTipThreshold hoặc đang bung Dù/Cánh): Vịt tự hạ trọng tâm (`windCrouchBiasM`) chống gió, hoặc dù/cánh bị gió nhấc bổng & thổi dạt ngang!
 */
export function computeAmbientScreenWindDrift(
  dt: number,
  isAirborne: boolean,
  onWindowSurface: boolean
): {
  dvxPxPerFrame: number;
  dvyPxPerFrame: number;
  groundSlideDxPx: number;
  windLeanRad: number;
  walkSpeedScale: number;
  crouchBiasM: number;
  windTier: 0 | 1 | 2 | 3;
  gustLiftOffVyPxPerFrame: number;
} {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const summary = computeActivePhysicsSummary(onWindowSurface);
  const wind = sampleScreenWeatherWind(isAirborne ? 0.85 : 0.25);
  const cal = windCalibration;

  // Convert desktop windKmh to full meteorological speed (m/s) for threshold comparison against Rapier3D calibration
  const meteoSpeedMps = (wind.windKmh / 3.6) * tuning.windScale * WIND_PRESSURE_SPEED_FACTOR;
  const hasParachute = appState.activeHeadAccessory === 'rain_umbrella';
  const areaScale =
    Math.max(summary.dragAreaM2, cal.windDragAreaEffM2) +
    (hasParachute ? getParachuteEffectiveDragArea() * 0.24 : 0) +
    (summary.hasWings ? tuning.wingAreaEachM2 * 1.9 : 0);

  const fWindX = DESKTOP_WIND_FORCE_FRACTION * (
    0.5 * summary.airDensityKgM3 * 1.15 * areaScale * wind.windVxMps * Math.abs(wind.windVxMps) * 4.5 +
    wind.windVxMps * areaScale * 4.2);
  const fWindYDown = DESKTOP_WIND_FORCE_FRACTION * (
    0.5 * summary.airDensityKgM3 * 1.15 * areaScale * wind.windVyMps * Math.abs(wind.windVyMps) * 4.5 +
    wind.windVyMps * areaScale * 3.8);

  dyn.forceGravityN = summary.weightN;
  dyn.forceWindXN = fWindX;
  dyn.forceWindZN = -fWindYDown;

  // Tầng 1: Nghiêng thân + cổ theo hệ số đo từ Rapier3D + ảnh hưởng tốc độ bước đi ngược/xuôi gió
  const targetLean = Math.max(-0.34, Math.min(0.34, fWindX * cal.windLeanRadPerN));
  dyn.windLeanRad += (targetLean - dyn.windLeanRad) * Math.min(1, safeDt * 6.0);

  const walkDir = appState.walkDir >= 0 ? 1 : -1;
  const tailwindRatio = (walkDir * wind.windVxMps * DESKTOP_WIND_FORCE_FRACTION) / Math.max(2.5, cal.windSlipThresholdMpsDesktop);
  const walkSpeedScale = Math.max(0.55, Math.min(1.48, 1.0 + tailwindRatio * 0.36));
  dyn.windWalkSpeedScale = walkSpeedScale;

  if (isAirborne) {
    const gain = cal.airWindDriftGain;
    const axMps2 = (fWindX * gain) / summary.totalMassKg;
    const ayMps2 = (fWindYDown * gain) / summary.totalMassKg;
    const tier: 0 | 1 | 2 | 3 =
      meteoSpeedMps >= cal.windTipThresholdMps ? 3 : meteoSpeedMps >= 3.0 ? 2 : meteoSpeedMps >= 0.8 ? 1 : 0;
    dyn.windTier = tier;
    dyn.windCrouchBiasM = 0;
    dyn.windAeroLiftN = 0;
    return {
      dvxPxPerFrame: (axMps2 * PX_PER_METER * safeDt) / 60,
      dvyPxPerFrame: (ayMps2 * PX_PER_METER * safeDt) / 60,
      groundSlideDxPx: 0,
      windLeanRad: dyn.windLeanRad,
      walkSpeedScale,
      crouchBiasM: 0,
      windTier: tier,
      gustLiftOffVyPxPerFrame: 0,
    };
  }

  // Tầng 2: Ngưỡng trượt thực nghiệm từ Rapier3D theo bề mặt (Patin / Taskbar trơn / Cửa sổ nhám)
  const slipThreshMps = summary.hasRollers
    ? cal.windSlipThresholdMpsRoller
    : onWindowSurface
      ? cal.windSlipThresholdMpsWindow
      : cal.windSlipThresholdMpsDesktop;
  const horizSpeedMps = Math.abs(wind.windVxMps) * 2.6 * WIND_PRESSURE_SPEED_FACTOR;
  const effectiveWindMps = Math.max(meteoSpeedMps, horizSpeedMps);

  let groundSlideDxPx = 0;
  const staticThreshN = summary.hasRollers
    ? summary.surfaceCrr * summary.weightN * 0.95
    : summary.surfaceMu * summary.weightN * (onWindowSurface ? 0.55 : 0.36);

  if (effectiveWindMps > slipThreshMps || Math.abs(fWindX) > staticThreshN) {
    const excessRatio = Math.max(0, (effectiveWindMps - slipThreshMps) / Math.max(1.0, slipThreshMps));
    const excessFx =
      (Math.max(0, Math.abs(fWindX) - staticThreshN) + excessRatio * (summary.hasRollers ? 1.45 : 0.85)) *
      Math.sign(wind.windVxMps || fWindX);
    dyn.forceFrictionN = Math.min(Math.abs(fWindX), staticThreshN);
    const slideCap = summary.hasRollers ? 1.85 : onWindowSurface ? 0.72 : 1.15;
    const slideVelMps = Math.max(
      -slideCap,
      Math.min(slideCap, (excessFx / Math.max(0.4, summary.totalMassKg)) * (summary.hasRollers ? 0.52 : 0.34))
    );
    groundSlideDxPx = slideVelMps * PX_PER_METER * safeDt;
  } else {
    dyn.forceFrictionN = Math.abs(fWindX);
  }

  // Tầng 3: Chống gió mạnh (> windTipThresholdMps) -> hạ trọng tâm (crouch); nếu đang bung Dù/Cánh -> gió nhấc bổng!
  const overTip = effectiveWindMps >= cal.windTipThresholdMps;
  const targetCrouch = overTip
    ? -Math.min(0.026, 0.012 + ((effectiveWindMps - cal.windTipThresholdMps) / 12.0) * 0.014)
    : effectiveWindMps >= slipThreshMps
      ? -0.006
      : 0;
  dyn.windCrouchBiasM += (targetCrouch - dyn.windCrouchBiasM) * Math.min(1, safeDt * 6.0);

  let gustLiftOffVyPxPerFrame = 0;
  let aeroLiftN = 0;
  if (hasParachute || summary.hasWings) {
    const sailArea = hasParachute ? getParachuteEffectiveDragArea() * 0.36 : tuning.wingAreaEachM2 * 2.1;
    aeroLiftN = 0.5 * summary.airDensityKgM3 * sailArea * effectiveWindMps * effectiveWindMps * 0.45;
    if (aeroLiftN > summary.weightN * 0.92 && effectiveWindMps >= Math.max(7.0, cal.windTipThresholdMps * 0.72)) {
      gustLiftOffVyPxPerFrame = -Math.min(6.2, 2.2 + ((aeroLiftN - summary.weightN * 0.92) / summary.totalMassKg) * 0.65);
    }
  }
  dyn.windAeroLiftN = aeroLiftN;

  const tier: 0 | 1 | 2 | 3 =
    overTip || gustLiftOffVyPxPerFrame < -0.5
      ? 3
      : Math.abs(groundSlideDxPx) > 0.03
        ? 2
        : effectiveWindMps >= 1.2
          ? 1
          : 0;
  dyn.windTier = tier;

  return {
    dvxPxPerFrame: 0,
    dvyPxPerFrame: 0,
    groundSlideDxPx,
    windLeanRad: dyn.windLeanRad,
    walkSpeedScale,
    crouchBiasM: dyn.windCrouchBiasM,
    windTier: tier,
    gustLiftOffVyPxPerFrame,
  };
}

export interface GroundDynamicsResult {
  dxPx: number;
  vxPxPerFrame: number;
  shouldTakeoff: boolean;
  takeoffVyPxPerFrame: number;
  pitchBiasRad: number;
  crouchBiasM: number;
  driftSpark: boolean;
  exhaustActive: boolean;
  statusMessage?: string;
}

/**
 * Ground dynamics combining Pacejka rolling resistance (desktop smooth vs window higher C_rr),
 * mass-scaled inertia, 4-direction weather wind, and Patin+Wings runway takeoff!
 */
export function stepGroundAccessoryDynamics(
  dt: number,
  isWalking: boolean,
  onWindowSurface: boolean,
  wallLeft: number,
  wallRight: number
): GroundDynamicsResult {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const summary = computeActivePhysicsSummary(onWindowSurface);
  const dir = appState.walkDir >= 0 ? 1 : -1;

  if (dyn.groundBoostTimer > 0) {
    dyn.groundBoostTimer = Math.max(0, dyn.groundBoostTimer - safeDt);
    if (dyn.groundBoostTimer <= 0) {
      dyn.groundBoostActive = false;
    }
  }

  const hasFuel = !tuning.finiteResources || dyn.fuelMassKg > 1e-4;
  const hasBat = !tuning.finiteResources || dyn.batteryWh > 1e-4;

  const wantBackJet =
    summary.hasBackJetpack &&
    hasFuel &&
    (dyn.groundBoostActive || (isWalking && (summary.hasRollers || dyn.backJetThrottle > 0.1)));
  const wantWingRunway =
    summary.hasWings && hasBat && summary.hasRollers && (dyn.groundBoostActive || isWalking);
  const wantCopterAssist =
    summary.hasCopter && hasBat && summary.hasRollers && (dyn.groundBoostActive || isWalking);

  dyn.backJetThrottle = spoolTowards(
    dyn.backJetThrottle,
    wantBackJet ? (dyn.groundBoostActive ? 1.0 : 0.6) : 0,
    0.24,
    safeDt
  );
  dyn.wingThrottle = spoolTowards(
    dyn.wingThrottle,
    wantWingRunway ? (dyn.groundBoostActive ? 1.0 : 0.72) : 0,
    0.16,
    safeDt
  );
  dyn.copterThrottle = spoolTowards(
    dyn.copterThrottle,
    wantCopterAssist ? (dyn.groundBoostActive ? 1.0 : 0.75) : 0,
    0.3,
    safeDt
  );
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, 0, 0.16, safeDt);
  dyn.copterRpm = dyn.copterThrottle * tuning.copterMaxRpm;

  const backFxMag =
    summary.hasBackJetpack
      ? ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustXN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;
  const backFzMag =
    summary.hasBackJetpack
      ? ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustZN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;

  let statusMessage: string | undefined;
  const totalRocketN = Math.hypot(backFxMag, backFzMag);
  if (totalRocketN > 0.2) {
    const emptyNow = consumeRocketFuel(totalRocketN, safeDt);
    if (emptyNow && !dyn.fuelDepletedNotified) {
      dyn.fuelDepletedNotified = true;
      dyn.groundBoostActive = false;
      statusMessage = '[NHIÊN LIỆU] Đã cạn 250g nhiên liệu tên lửa — đang trượt theo quán tính & tự nạp!';
    }
  } else if (dyn.fuelMassKg < INITIAL_FUEL_MASS_KG) {
    dyn.fuelMassKg = Math.min(INITIAL_FUEL_MASS_KG, dyn.fuelMassKg + INITIAL_FUEL_MASS_KG * 0.12 * safeDt);
    dyn.rocketFuelPct = (dyn.fuelMassKg / INITIAL_FUEL_MASS_KG) * 100;
    if (dyn.rocketFuelPct > 25) dyn.fuelDepletedNotified = false;
  }

  const copterPowerW = dyn.copterThrottle > 0.05 ? 95.0 * Math.pow(dyn.copterThrottle, 2.2) : 0;
  const wingPowerW = dyn.wingThrottle > 0.05 ? 78.0 * Math.pow(dyn.wingThrottle, 1.8) : 0;
  if (copterPowerW + wingPowerW > 1) {
    const batOut = consumeBatteryWh(copterPowerW + wingPowerW, safeDt);
    if (batOut && !dyn.batteryDepletedNotified) {
      dyn.batteryDepletedNotified = true;
      statusMessage = '[PIN LIPO] Cạn pin 4.5 Wh cánh / chong chóng — hạ ga tự sạc lại!';
    }
  } else if (dyn.batteryWh < INITIAL_BATTERY_WH) {
    dyn.batteryWh = Math.min(INITIAL_BATTERY_WH, dyn.batteryWh + INITIAL_BATTERY_WH * 0.14 * safeDt);
    dyn.wingBatteryPct = (dyn.batteryWh / INITIAL_BATTERY_WH) * 100;
    if (dyn.wingBatteryPct > 25) dyn.batteryDepletedNotified = false;
  }

  if (!summary.hasRollers && dyn.backJetThrottle < 0.05) {
    dyn.vxMps *= Math.exp(-10 * safeDt);
    dyn.pitchRad += (0 - dyn.pitchRad) * Math.min(1, safeDt * 8);
    appState.thrusterThrottle = 0;
    emitResourcesTelemetry(false);
    return {
      dxPx: 0,
      vxPxPerFrame: 0,
      shouldTakeoff: false,
      takeoffVyPxPerFrame: 0,
      pitchBiasRad: 0,
      crouchBiasM: Math.max(-0.015, -(summary.massRatio - 1) * 0.016),
      driftSpark: false,
      exhaustActive: false,
      statusMessage,
    };
  }

  // Relative airspeed including 4-direction weather wind
  const vRelX = dyn.vxMps - summary.wind.windVxMps;
  const vRelYUp = -summary.wind.windVyMps; // South wind (windVyMps < 0) creates upward airflow!

  // Wing airfoil lift L = 0.5 * rho * S * C_L(alpha) * v^2 (exact Prandtl model!)
  let aeroLiftN = 0;
  const activeWingProfile = getActiveWingAirfoil();
  if (summary.hasWings && hasBat) {
    const incidenceRad = (8.0 * PI) / 180; // config.toml incidence_deg = 8
    const alpha = incidenceRad + Math.atan2(vRelYUp, Math.max(0.25, Math.abs(vRelX)));
    const { cl } = computeAirfoilCoeffs(activeWingProfile, alpha);
    const liftFactor = 0.5 * summary.airDensityKgM3 * activeWingProfile.area * 3.8 * tuning.wingLiftScale;
    const stillCl = computeAirfoilCoeffs(activeWingProfile, incidenceRad).cl;
    aeroLiftN = windAdjustedForce(
      Math.max(0, liftFactor * stillCl * dyn.vxMps ** 2),
      Math.max(0, liftFactor * cl * (vRelX ** 2 + vRelYUp ** 2))
    );
    dyn.aoaDeg = (alpha * 180) / PI;
  }

  const flapLiftN =
    summary.hasWings
      ? ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN *
        tuning.wingLiftScale *
        (tuning.wingAreaEachM2 / 0.026) *
        dyn.wingThrottle
      : 0;
  const geFactor = computeCheesemanGroundEffect(0.18, tuning.copterRotorRadiusM);
  dyn.groundEffectFactor = geFactor;
  const rotorLiftN =
    summary.hasCopter
      ? computeBambooCopterMaxThrustN(summary.airDensityKgM3, geFactor) * dyn.copterThrottle
      : 0;
  // South wind updraft or North wind downdraft directly affects normal force!
  const windVerticalPushN = -summary.wind.windVyMps * summary.dragAreaM2 * 6.5 * DESKTOP_WIND_FORCE_FRACTION;

  const totalLiftN = aeroLiftN + flapLiftN + rotorLiftN + backFzMag + windVerticalPushN;
  const normalForceN = Math.max(0, summary.weightN - totalLiftN);

  const backJetFx = dir * backFxMag;
  const wingFx =
    summary.hasWings
      ? dir * ACCESSORY_PHYSICS_SPECS.mini_wings.thrustXN * tuning.wingLiftScale * dyn.wingThrottle
      : 0;
  const legPushFx =
    summary.hasRollers && (isWalking || dyn.groundBoostActive)
      ? dir * (dyn.groundBoostActive ? 2.0 : 1.35)
      : 0;

  // Pacejka rolling resistance C_rr * N * tanh(v / 0.15) from physics_core_3d/wheel.rs!
  const fxRolling =
    -summary.surfaceCrr * normalForceN * Math.tanh(dyn.vxMps / 0.15) -
    (onWindowSurface ? 0.55 : 0.08) * summary.totalMassKg * dyn.vxMps * 0.35;

  // Quadratic aerodynamic drag from 4-direction wind
  const dragFactor = -0.5 * summary.airDensityKgM3 * 0.88 * summary.dragAreaM2 * 3.0;
  const stillAirDrag = dragFactor * dyn.vxMps * Math.abs(dyn.vxMps);
  const fxDrag = windAdjustedForce(stillAirDrag, dragFactor * vRelX * Math.abs(vRelX));

  let netFx = backJetFx + wingFx + legPushFx + fxRolling + fxDrag;
  if (!summary.hasRollers && Math.abs(backJetFx) <= summary.surfaceMu * normalForceN * 0.85) {
    netFx *= 0.25;
  }

  dyn.axMps2 = netFx / summary.totalMassKg;
  dyn.vxMps += dyn.axMps2 * safeDt;

  // Distinct physical speed envelopes: plain rollers vs rollers+jet, desktop slippery vs window grippy!
  const maxGroundSpeedMps = summary.hasRollers
    ? summary.hasBackJetpack && dyn.backJetThrottle > 0.15
      ? onWindowSurface
        ? 1.55
        : 2.35
      : onWindowSurface
        ? 0.65
        : 1.18
    : 0.68;
  dyn.vxMps = Math.max(-maxGroundSpeedMps, Math.min(maxGroundSpeedMps, dyn.vxMps));

  if (!isWalking && !dyn.groundBoostActive && Math.abs(dyn.vxMps) < 0.035 && Math.abs(backJetFx) < 0.2) {
    dyn.vxMps = 0;
  }

  let driftSpark = false;
  const dxPx = dyn.vxMps * PX_PER_METER * safeDt;
  const nextX = appState.posX + dxPx;
  if (summary.hasRollers && Math.abs(dyn.vxMps) > 1.0 && (nextX <= wallLeft + 6 || nextX >= wallRight - 6)) {
    appState.walkDir = nextX <= wallLeft + 6 ? 1 : -1;
    dyn.vxMps = appState.walkDir * Math.abs(dyn.vxMps) * 0.56;
    driftSpark = true;
  }

  const targetPitch = Math.max(
    -0.22,
    Math.min(0.4, (backJetFx / Math.max(3.5, summary.weightN)) * 0.5 + dyn.axMps2 * 0.05)
  );
  dyn.pitchRad += (targetPitch - dyn.pitchRad) * Math.min(1, safeDt * 10);

  dyn.aeroLiftN = aeroLiftN;
  dyn.netLiftN = totalLiftN;
  dyn.netThrustXN = backJetFx + wingFx;
  dyn.forceGravityN = summary.weightN;
  dyn.forceThrustXN = backJetFx + wingFx + legPushFx;
  dyn.forceThrustZN = backFzMag;
  dyn.forceLiftN = aeroLiftN + flapLiftN + rotorLiftN;
  dyn.forceDragXN = fxDrag;
  dyn.forceDragZN = 0;
  // Only report the aerodynamic contribution above still-air resistance.
  dyn.forceWindXN = fxDrag - stillAirDrag;
  dyn.forceWindZN = windVerticalPushN;
  dyn.forceFrictionN = Math.abs(fxRolling);
  appState.thrusterThrottle = Math.max(dyn.backJetThrottle, dyn.bootJetThrottle);

  // Authentic Runway Takeoff when Patin + Wings (or Copter+Jet) builds L_total > M*g!
  const shouldTakeoff =
    summary.canRunwayTakeoff &&
    Math.abs(dyn.vxMps) >= (summary.hasWings ? 1.05 : 1.25) &&
    totalLiftN >= summary.weightN * 0.95 &&
    (hasBat || hasFuel);

  const takeoffVyPxPerFrame = shouldTakeoff
    ? -Math.max(2.4, Math.min(4.8, ((totalLiftN - summary.weightN * 0.72) / summary.totalMassKg) * 0.78))
    : 0;

  emitResourcesTelemetry(false);

  return {
    dxPx,
    vxPxPerFrame: (dyn.vxMps * PX_PER_METER) / 60,
    shouldTakeoff,
    takeoffVyPxPerFrame,
    pitchBiasRad: dyn.pitchRad,
    crouchBiasM: Math.max(-0.022, -(summary.massRatio - 1) * 0.014 - dyn.backJetThrottle * 0.008),
    driftSpark,
    exhaustActive: dyn.backJetThrottle > 0.12,
    statusMessage,
  };
}

export function thrownLandingAid(vyPxPerFrame: number, clearancePx: number): 'wings' | 'parachute' | undefined {
  if (vyPxPerFrame < 0 || clearancePx <= 0) return;
  if (appState.hasLandingUmbrella() || (tuning.finiteResources && dyn.batteryWh <= 1e-4)) return 'parachute';
  // A steep or low throw needs a canopy, a shallow throw can glide on the battery.
  return vyPxPerFrame > 8 || clearancePx < 150 ? 'parachute' : 'wings';
}

export interface AirborneDynamicsResult {
  vxPxPerFrame: number;
  vyPxPerFrame: number;
  pitchRad: number;
  rollRad: number;
  rocketExhaustActive: boolean;
  wingFlapActive: boolean;
  copterSpinActive: boolean;
  fuelEmpty: boolean;
  batteryEmpty: boolean;
  landingAid?: 'wings' | 'parachute';
  shouldExitToFreeFall: boolean;
  statusMessage?: string;
}

/**
 * Unified 6-DOF-inspired Rigid-Body Airborne Dynamics & PID Flight Controller (ported from physics_core_3d/duck_rocket.rs):
 * - Outer-loop Position & Altitude PID (`kp_alt=5.5, ki_alt=1.4, kd_alt=3.6`, `kp_pos=2.4, ki_pos=0.45, kd_pos=2.2`)
 * - Inner-loop Attitude PID (`kp_att=1.9, kd_att=0.38`) with differential 4-nozzle throttle mixing & 10-DOF leg TVC!
 * - Real drag-to-perturb return flight when user pulls the duck away and lets go!
 * - Authentic SpaceX-style Retro-Burn stopping-distance ignition, 0..1 continuous Parachute inflation, and Prandtl Airfoil 7.2Hz wingbeat!
 */
export function stepAirborneAccessoryDynamics(
  dt: number,
  stateTimer: number,
  curVelXPxPerFrame: number,
  curVelYPxPerFrame: number,
  altAboveFloorPx: number,
  wallLeft: number,
  wallRight: number,
  floorY = appState.posY + altAboveFloorPx
): AirborneDynamicsResult {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const altM = Math.max(0.04, altAboveFloorPx / PX_PER_METER);
  const summary = computeActivePhysicsSummary(false);
  const wind = sampleScreenWeatherWind(altM);
  const dir = appState.walkDir >= 0 ? 1 : -1;

  let vx = (curVelXPxPerFrame * 60) / PX_PER_METER;
  let vy = (curVelYPxPerFrame * 60) / PX_PER_METER; // +downward screen

  const hasFuel = !tuning.finiteResources || dyn.fuelMassKg > 1e-4;
  const hasBat = !tuning.finiteResources || dyn.batteryWh > 1e-4;
  const hasParachute = appState.activeHeadAccessory === 'rain_umbrella';
  const bootTotalZ = tuning.bootThrustEachN * 2.0;
  const fourJets = summary.hasBootThrusters && summary.hasBackJetpack;
  const pack = ACCESSORY_PHYSICS_SPECS.back_jetpack;
  const backFxMax = (fourJets ? PACK_MAX_N * Math.sin(PACK_TILT) : pack.thrustXN) * tuning.backJetpackScale;
  const backFzMax = (fourJets ? PACK_MAX_N * Math.cos(PACK_TILT) : pack.thrustZN) * tuning.backJetpackScale;

  if (dyn.activeMission !== 'none') {
    dyn.missionElapsedSec += safeDt;
  }

  let wantBack = 0;
  let wantBoot = 0;
  let wantWing = 0;
  let wantCopter = 0;
  let pidAxDes = 0;
  let pidAyUpDes = 0;
  let diffRollCmd = 0;
  let diffPitchCmd = 0;
  let statusMessage: string | undefined;

  // 1. REAL PID ALTITUDE + POSITION + ATTITUDE FLIGHT CONTROLLER (exact duck_rocket.rs!)
  const slow = dyn.activeMission === 'slow_random' || dyn.activeMission === 'slow_copter';
  const freeRoam = dyn.activeMission === 'free_roam_flight';
  const flyToWin = dyn.activeMission === 'fly_to_window';
  const rescue = dyn.activeMission === 'rescue';
  const waypointPeriod = freeRoam ? 2.9 : 2.6;
  if ((slow || freeRoam) && Math.floor(dyn.missionElapsedSec / waypointPeriod) >
      Math.floor((dyn.missionElapsedSec - safeDt) / waypointPeriod)) {
    const margin = Math.min(100, (wallRight - wallLeft) * 0.25);
    if (freeRoam) {
      // Dynamic patrol across full desktop sky and open window airspaces
      const spanX = Math.max(120, wallRight - wallLeft - margin * 2);
      const nextX = wallLeft + margin + Math.random() * spanX;
      const nextY = Math.max(120, floorY * (0.18 + Math.random() * 0.52));
      dyn.pidTargetX = Math.abs(nextX - appState.posX) < 120
        ? Math.max(wallLeft + margin, Math.min(wallRight - margin, appState.posX + (appState.posX < (wallLeft + wallRight) * 0.5 ? 240 : -240)))
        : nextX;
      dyn.pidTargetY = nextY;
    } else {
      const direction = appState.posX < (wallLeft + wallRight) / 2 ? 1 : -1;
      dyn.pidTargetX = Math.max(wallLeft + margin, Math.min(wallRight - margin,
        appState.posX + direction * (120 + Math.random() * 190)));
      dyn.pidTargetY = Math.max(160, floorY * (0.33 + Math.random() * 0.38));
    }
    pidAltIntegral = pidPosIntegralX = 0;
  }
  const isPidFlight =
    (slow || freeRoam || flyToWin || tuning.pidBalanceEnabled) &&
    (dyn.pidHoldActive ||
      dyn.missionPhase === 'takeoff' ||
      dyn.missionPhase === 'hover_pid') &&
    ((summary.hasBootThrusters && hasFuel) ||
      (summary.hasBackJetpack && hasFuel) ||
      (summary.hasCopter && hasBat) ||
      (flyToWin && summary.hasWings && hasBat));

  if (isPidFlight) {
    // Error in meters (+Y UP for altitude, +X RIGHT for horizontal position)
    const errXM = (dyn.pidTargetX - appState.posX) / PX_PER_METER;
    const errYUpM = (appState.posY - dyn.pidTargetY) / PX_PER_METER; // >0 means duck is BELOW target -> climb UP!
    const velYUpMps = -vy;

    dyn.pidErrX = errXM;
    dyn.pidErrY = errYUpM;

    if (dyn.missionPhase === 'takeoff' && Math.abs(errYUpM) < 0.14 && Math.abs(velYUpMps) < 0.35) {
      dyn.missionPhase = 'hover_pid';
      dyn.hoverHoldTimerSec = 0;
    }

    if (!slow && !freeRoam && !flyToWin && dyn.missionPhase === 'hover_pid') {
      const distErr = Math.hypot(errXM, errYUpM);
      if (distErr < 0.22) {
        dyn.hoverHoldTimerSec += safeDt;
      } else {
        // User just dragged/perturbed it -> let PID fully recover before counting down to landing!
        dyn.hoverHoldTimerSec = Math.max(0, dyn.hoverHoldTimerSec - safeDt * 0.5);
      }
      // Unlimited-resource hover tests still need a timed landing.
      if (!tuning.finiteResources && dyn.activeMission !== 'none' && dyn.hoverHoldTimerSec >= 11.0) {
        dyn.missionPhase = 'retroburn';
        dyn.pidHoldActive = false;
        statusMessage = '[PID HẠ CÁNH] Hoàn tất giữ thăng bằng — chuyển sang đốt hãm hạ cánh êm!';
      }
    }

    if (flyToWin && Math.abs(errXM) < 0.16 && Math.abs(errYUpM) < 0.20) {
      // Reached airspace right over target window ledge -> flare gently down onto window!
      dyn.missionPhase = 'retroburn';
      dyn.pidHoldActive = false;
      statusMessage = '[BAY LÊN CỬA SỔ] Đã tới vị trí nóc cửa sổ — chuyển sang đốt hãm tiếp đất êm!';
    }

    // Outer-loop Altitude PID (exact duck_rocket.rs gains: kp=5.5, ki=1.4, kd=3.6)
    pidAltIntegral = Math.max(-1.8, Math.min(1.8, pidAltIntegral + errYUpM * safeDt));
    pidAyUpDes = Math.max(
      -6.5,
      Math.min(12.0, PID_KP_ALT * errYUpM + PID_KI_ALT * pidAltIntegral - PID_KD_ALT * velYUpMps)
    );

    // Outer-loop Horizontal Position PID (exact duck_rocket.rs gains: kp=2.4, ki=0.45, kd=2.2)
    pidPosIntegralX = Math.max(-4.5, Math.min(4.5, pidPosIntegralX + errXM * safeDt));
    pidAxDes = Math.max(
      -7.5,
      Math.min(7.5, PID_KP_POS * errXM + PID_KI_POS * pidPosIntegralX - PID_KD_POS * vx)
    );

    if (slow) {
      pidAxDes = 3 * (Math.max(-0.32, Math.min(0.32, errXM)) - vx);
      pidAyUpDes = 4 * (Math.max(-0.26, Math.min(0.26, errYUpM)) - velYUpMps);
    }
    // Required total vertical thrust F_z = m * (g + ay_des)
    const fVertReq = Math.max(0, summary.totalMassKg * (tuning.gravityMps2 + pidAyUpDes));

    if (summary.hasBootThrusters && hasFuel) {
      // Exact duck_rocket.rs split: boot_thrust_share = 0.72, back_share = 0.28
      const hasBackActive = summary.hasBackJetpack && hasFuel;
      // Route any demand above the pack's vertical capacity to the boots.
      const backShare = hasBackActive ? Math.min(0.28, backFzMax / Math.max(0.001, fVertReq)) : 0;
      const bootShare = 1 - backShare;
      wantBoot = Math.max(0.08, Math.min(1.0, (fVertReq * bootShare) / Math.max(1.0, bootTotalZ)));
      if (hasBackActive) {
        wantBack = Math.max(
          0.12,
          Math.min(1.0, (fVertReq * backShare) / Math.max(1.0, backFzMax))
        );
      }
      // Face toward large horizontal PID target when recovering from a big drag!
      if (Math.abs(errXM) > 0.28) {
        appState.walkDir = errXM >= 0 ? 1 : -1;
      }
    } else if (summary.hasCopter && hasBat) {
      const geNow = computeCheesemanGroundEffect(altM, tuning.copterRotorRadiusM);
      const maxCopN = Math.max(1.5, computeBambooCopterMaxThrustN(summary.airDensityKgM3, geNow));
      wantCopter = Math.max(0.15, Math.min(1.12, fVertReq / maxCopN));
      if (Math.abs(errXM) > 0.28) {
        appState.walkDir = errXM >= 0 ? 1 : -1;
      }
    } else if (summary.hasBackJetpack && hasFuel) {
      wantBack = Math.max(0.25, Math.min(1.0, fVertReq / Math.max(1.5, backFzMax + 2.5)));
      if (Math.abs(errXM) > 0.22) {
        appState.walkDir = errXM >= 0 ? 1 : -1;
      }
    } else if (flyToWin && summary.hasWings && hasBat) {
      // Powered ornithopter climb & horizontal steering onto elevated OS window ledge
      const wingAreaScalePid = tuning.wingAreaEachM2 / 0.026;
      const maxWingClimbN = Math.max(
        4.0,
        ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN * tuning.wingLiftScale * wingAreaScalePid * 1.15
      );
      wantWing = Math.max(0.32, Math.min(1.32, fVertReq / maxWingClimbN));
      if (Math.abs(errXM) > 0.14) {
        appState.walkDir = errXM >= 0 ? 1 : -1;
      }
    }
  } else if (dyn.missionPhase === 'freefall_arm') {
    // 2. RETRO-BURN FREE-FALL PHASE: engines strictly OFF until exact physics stopping distance h_stop = v^2 / (2*a_max)!
    wantBoot = 0;
    wantBack = 0;
    wantCopter = 0;
    const maxAvailLift =
      (summary.hasBootThrusters && hasFuel ? bootTotalZ : 0) +
      (summary.hasBackJetpack && hasFuel ? backFzMax : 0) +
      (summary.hasCopter && hasBat
        ? computeBambooCopterMaxThrustN(summary.airDensityKgM3, 1.15)
        : 0);
    const netBrakeAccel = Math.max(2.0, (maxAvailLift - summary.weightN) / summary.totalMassKg);
    const hStopM = vy > 0.2 ? (vy * vy) / (2.0 * netBrakeAccel) : 0;
    if (vy > 0.65 && altM <= Math.max(0.32, hStopM * 1.48 + 0.16)) {
      dyn.missionPhase = 'retroburn';
      statusMessage = '[RETRO-BURN] Đạt điểm đánh lửa tối ưu — đốt hãm phản lực tiếp đất!';
    }
  } else if (dyn.missionPhase === 'retroburn') {
    // 3. REAL RETRO-BURN FLARE: smooth PD vertical-speed arrest to 0.22 m/s at touchdown!
    const desiredDescMps = Math.max(0.18, Math.min(1.15, altM * 1.1 + 0.16));
    const errVyUp = vy - desiredDescMps; // >0 means falling too fast -> need MORE upward thrust
    const fReq = Math.max(
      0,
      summary.weightN + summary.totalMassKg * Math.max(-3.0, Math.min(14.0, errVyUp * 5.6))
    );
    if (summary.hasBootThrusters && hasFuel) {
      wantBoot = Math.max(0.1, Math.min(1.0, (fReq * (summary.hasBackJetpack ? 0.78 : 1.0)) / Math.max(1.0, bootTotalZ)));
      if (summary.hasBackJetpack && hasFuel) {
        wantBack = Math.max(0.08, Math.min(0.65, (fReq * 0.22) / Math.max(1.0, backFzMax)));
      }
    } else if (summary.hasCopter && hasBat) {
      const geNow = computeCheesemanGroundEffect(altM, tuning.copterRotorRadiusM);
      const maxCopN = Math.max(1.5, computeBambooCopterMaxThrustN(summary.airDensityKgM3, geNow));
      wantCopter = Math.max(0.15, Math.min(1.12, fReq / maxCopN));
    } else if (summary.hasWings && hasBat) {
      const wingAreaScaleFlare = tuning.wingAreaEachM2 / 0.026;
      const maxWingFlareN = Math.max(
        4.0,
        ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN * tuning.wingLiftScale * wingAreaScaleFlare * 1.12
      );
      wantWing = Math.max(0.28, Math.min(1.15, fReq / maxWingFlareN));
    }
    pidAxDes = Math.max(-4.5, Math.min(4.5, -vx * 3.8));
  } else {
    // 4. NATURAL GLIDE / DROP (NO fake instant velocity snap — pure continuous physics!)
    if (summary.hasBootThrusters && hasFuel && tuning.pidBalanceEnabled) {
      const desiredDescMps = Math.max(0.24, Math.min(1.25, altM * 0.95 + 0.22));
      const errVy = vy - desiredDescMps;
      wantBoot = Math.max(
        0.18,
        Math.min(1.05, (summary.weightN + summary.totalMassKg * errVy * 3.8) / Math.max(2.0, bootTotalZ))
      );
      pidAxDes = -vx * 2.6;
    }

    if (summary.hasBackJetpack && hasFuel) {
      // Balanced lateral thrust while gliding (never fires when fuel is out)
      wantBack = stateTimer < 2.2 ? 0.92 : stateTimer < 3.4 ? 0.42 : 0.15;
    }

    if (summary.hasWings && hasBat) {
      // Flare stronger near ground (exact duck_rocket.rs!)
      const flare = altM < 0.65 && vy > 0.45 ? 0.26 : 0;
      wantWing = Math.min(1.18, (stateTimer < 4.5 ? 0.92 : 0.72) + flare);
    }

    if (summary.hasCopter && hasBat) {
      // Natural unscripted descent (not PID hover): ~44% throttle -> gentle slow descent / low skim with back jetpack!
      wantCopter = tuning.pidBalanceEnabled ? 0.54 : 0.44;
    }
  }

  if (rescue) {
    wantBoot = wantBack = wantCopter = 0;
    wantWing = summary.hasWings && hasBat && !hasParachute ? Math.max(0.15, Math.min(1, 0.55 + vy * 0.6)) : 0;
  }
  // Smooth spool-up lag for all actuators (finite physical inertia!)
  dyn.backJetThrottle = spoolTowards(dyn.backJetThrottle, wantBack, 0.22, safeDt);
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, wantBoot, 0.15, safeDt);
  dyn.wingThrottle = spoolTowards(dyn.wingThrottle, wantWing, 0.16, safeDt);
  dyn.copterThrottle = spoolTowards(dyn.copterThrottle, wantCopter, 0.28, safeDt);
  if (rescue || !hasFuel || !summary.hasBootThrusters) dyn.bootJetThrottle = 0;
  if (rescue || !hasFuel || !summary.hasBackJetpack) dyn.backJetThrottle = 0;
  if (rescue || !hasBat || !summary.hasCopter) dyn.copterThrottle = 0;
  if (!summary.hasWings || !hasBat || (rescue && hasParachute)) dyn.wingThrottle = 0;
  // Throttle is the requested fraction of maximum lift. Rotor thrust varies with RPM squared.
  dyn.copterThrottle = Math.min(1, dyn.copterThrottle);
  dyn.copterRpm = Math.sqrt(dyn.copterThrottle) * tuning.copterMaxRpm;

  // Continuous Parachute Canopy Inflation (0 -> 1 over 0.65s — ZERO fake instant pop!)
  if (hasParachute && (rescue || vy > 0.35 || dyn.activeMission === 'glide_parachute')) {
    const deployRate = 1 / (rescue ? 0.16 : 0.65);
    dyn.parachuteDeployFrac = Math.min(1.0, dyn.parachuteDeployFrac + deployRate * safeDt);
  } else if (!hasParachute) {
    dyn.parachuteDeployFrac = Math.max(0, dyn.parachuteDeployFrac - 3.0 * safeDt);
  }

  const fxBackMag = summary.hasBackJetpack ? backFxMax * dyn.backJetThrottle : 0;
  const fzBack = summary.hasBackJetpack ? backFzMax * dyn.backJetThrottle : 0;
  const fzBoot = summary.hasBootThrusters ? bootTotalZ * dyn.bootJetThrottle : 0;
  const fxBootMag = summary.hasBootThrusters
    ? ACCESSORY_PHYSICS_SPECS.boot_thrusters.thrustXN * (bootTotalZ / 17.0) * dyn.bootJetThrottle
    : 0;

  const totalRocketN = Math.hypot(fxBackMag, fzBack) + Math.hypot(fxBootMag, fzBoot);
  if (totalRocketN > 0.1) {
    const emptyNow = consumeRocketFuel(totalRocketN, safeDt);
    if (emptyNow && !dyn.fuelDepletedNotified) {
      dyn.fuelDepletedNotified = true;
      dyn.pidHoldActive = false;
      statusMessage = hasBat ? '[HẾT NHIÊN LIỆU] Vỗ cánh hạ cánh.' : '[HẾT PIN] Bung dù hạ cánh.';
    }
  }

  // Coaxial rotor power P = C_Q * rho * n^3 * D^5 * 2*pi + Ornithopter wing power
  const nRev = dyn.copterRpm / 60.0;
  const dRotor = 2.0 * tuning.copterRotorRadiusM;
  const copterPowerW =
    summary.hasCopter && dyn.copterThrottle > 0.04
      ? Math.max(20, 2 * PI * CQ_PROP * summary.airDensityKgM3 * Math.pow(nRev, 3) * Math.pow(dRotor, 5) * 0.45)
      : 0;
  const wingPowerW = summary.hasWings && dyn.wingThrottle > 0.04 ? 82.0 * Math.pow(dyn.wingThrottle, 1.8) : 0;
  dyn.powerWatts = copterPowerW + wingPowerW;
  if (dyn.powerWatts > 0.5) {
    const batOut = consumeBatteryWh(copterPowerW + wingPowerW, safeDt);
    if (batOut && !dyn.batteryDepletedNotified) {
      dyn.batteryDepletedNotified = true;
      dyn.pidHoldActive = false;
      statusMessage = '[HẾT PIN] Bung dù hạ cánh.';
    }
  }

  const anyPoweredActive =
    (summary.hasRocket && (!tuning.finiteResources || dyn.fuelMassKg > 1e-4)) ||
    (summary.hasElectricLift && (!tuning.finiteResources || dyn.batteryWh > 1e-4));

  // Relative velocity to 4-direction weather wind
  const vRelX = vx - wind.windVxMps;
  const vRelY = vy - wind.windVyMps; // +downward relative to wind
  const tNow = performance.now() * 0.001;

  // 5. INNER-LOOP ATTITUDE PID (exact duck_rocket.rs inverted-pendulum / leg-gimbal control!)
  // Desired tilt angles from horizontal acceleration command `pidAxDes`:
  const fVertEst = Math.max(2.0, summary.weightN);
  const desiredTiltX = isPidFlight || dyn.missionPhase === 'retroburn'
    ? Math.max(-0.46, Math.min(0.46, (summary.totalMassKg * pidAxDes) / fVertEst))
    : Math.max(-0.26, Math.min(0.44, ((fxBackMag * dir) / fVertEst) * 0.58 + Math.min(0.22, Math.abs(vx) * 0.12) * dir));

  // Body pitch (leaning forward into velocity / thrust) & roll (lateral banking)
  // MJ pitch is nose-down positive, opposite to Bevy. Counter the pack's forward component at hover.
  const desiredPitch = fourJets && isPidFlight
    ? Math.max(-0.46, Math.min(0.46, desiredTiltX * dir - fxBackMag / fVertEst))
    : Math.max(-0.42, Math.min(0.52, desiredTiltX * dir));
  const desiredRoll = fourJets || summary.hasCopter ? 0 : Math.max(-0.38, Math.min(0.38, -desiredTiltX * 0.58));

  const pitchErr = desiredPitch - dyn.pitchRad;
  const rollErr = desiredRoll - dyn.rollRad;
  pidPitchIntegral = Math.max(-0.45, Math.min(0.45, pidPitchIntegral + pitchErr * safeDt));
  pidRollIntegral = Math.max(-0.45, Math.min(0.45, pidRollIntegral + rollErr * safeDt));

  const kpP = PID_KP_ATT * (tuning.pidBalanceEnabled ? 4.2 : 1.4);
  const kdP = PID_KD_ATT * (tuning.pidBalanceEnabled ? 2.4 : 1.1);
  const uPitch = Math.max(-1.0, Math.min(1.0, kpP * pitchErr - kdP * dyn.pitchRateRad + 1.2 * pidPitchIntegral));
  const uRoll = Math.max(-1.0, Math.min(1.0, kpP * 0.92 * rollErr - kdP * dyn.rollRateRad + 1.2 * pidRollIntegral));

  diffPitchCmd = uPitch;
  diffRollCmd = uRoll;

  // Integrate rigid-body rotational inertia (pitch & roll angular accelerations!)
  const pitchAcc = uPitch * 18.0 - dyn.pitchRateRad * 4.5;
  const rollAcc = uRoll * 16.0 - dyn.rollRateRad * 4.5;
  dyn.pitchRateRad += pitchAcc * safeDt;
  dyn.pitchRad = Math.max(-0.65, Math.min(0.65, dyn.pitchRad + dyn.pitchRateRad * safeDt));
  dyn.rollRateRad += rollAcc * safeDt;
  dyn.rollRad = Math.max(-0.55, Math.min(0.55, dyn.rollRad + dyn.rollRateRad * safeDt));

  // Differential 4-Nozzle Mixing [bootL, bootR, backL, backR] (exact duck_rocket.rs!)
  const bootL = summary.hasBootThrusters
    ? Math.max(0, Math.min(1.15, dyn.bootJetThrottle + diffRollCmd * 0.38 - diffPitchCmd * 0.2))
    : 0;
  const bootR = summary.hasBootThrusters
    ? Math.max(0, Math.min(1.15, dyn.bootJetThrottle - diffRollCmd * 0.38 - diffPitchCmd * 0.2))
    : 0;
  const backL = summary.hasBackJetpack
    ? Math.max(0, Math.min(1.15, dyn.backJetThrottle + diffRollCmd * 0.22 + diffPitchCmd * 0.32))
    : 0;
  const backR = summary.hasBackJetpack
    ? Math.max(0, Math.min(1.15, dyn.backJetThrottle - diffRollCmd * 0.22 + diffPitchCmd * 0.32))
    : 0;
  dyn.thrusterThrottles = [
    fzBoot > 0 ? bootL : 0, fzBoot > 0 ? bootR : 0,
    fzBack > 0 ? backL : 0, fzBack > 0 ? backR : 0,
  ];

  // Exact 10-DOF Leg TVC & Parachute Steering Joint Targets from duck_rocket.rs!
  const targetLegPitch =
    summary.hasBootThrusters || summary.hasBackJetpack
      ? Math.max(-0.48, Math.min(0.48, -uPitch * 0.52))
      : 0;
  const targetHipTrim = hasParachute && dyn.parachuteDeployFrac > 0.12
    ? Math.max(-0.35, Math.min(0.65, 0.34 + Math.min(0.28, Math.abs(vx) * 0.18) + (altM < 0.45 ? 0.24 : 0)))
    : fourJets
      ? Math.max(-0.42, Math.min(0.52, -0.95 * pidPitchIntegral - 0.30 * pitchErr - 0.85 * desiredPitch))
      : Math.max(-0.42, Math.min(0.52, 0.38 + desiredPitch * 0.78 + 0.55 * pidPitchIntegral));
  const targetLegRoll = Math.max(-0.36, Math.min(0.36, uRoll * 0.36));
  const lpJoint = Math.min(1, safeDt * (fourJets ? 48 : 18));
  dyn.flightLegPitchRad += (targetLegPitch - dyn.flightLegPitchRad) * lpJoint;
  dyn.flightHipTrimRad += (targetHipTrim - dyn.flightHipTrimRad) * lpJoint;
  dyn.flightLegRollRad += (targetLegRoll - dyn.flightLegRollRad) * lpJoint;

  // 6. HORIZONTAL FORCES (N) — thrust vectoring along real tilted body attitude!
  const thrustHorizFromTilt =
    (isPidFlight || dyn.missionPhase === 'retroburn')
      ? (fzBoot + (summary.hasCopter ? computeBambooCopterMaxThrustN(summary.airDensityKgM3, 1.0) * dyn.copterThrottle : 0)) *
        Math.sin(desiredTiltX)
      : 0;

  const fxBack = !summary.hasBackJetpack ? 0 : fourJets && isPidFlight
    ? dir * (fxBackMag * Math.cos(dyn.pitchRad) + fzBack * Math.sin(dyn.pitchRad))
    : isPidFlight
    ? Math.max(-backFxMax, Math.min(backFxMax, summary.totalMassKg * pidAxDes * 0.45))
    : dir * fxBackMag;
  const fxBoot = fourJets && isPidFlight
    ? dir * fzBoot * Math.sin(dyn.pitchRad - dyn.flightLegPitchRad)
    : isPidFlight || dyn.missionPhase === 'retroburn'
      ? thrustHorizFromTilt
      : summary.hasBootThrusters && !summary.hasBackJetpack
        ? -vx * 3.4 * dyn.bootJetThrottle
        : dir * fxBootMag;
  // During rescue wing-braking, damp horizontal speed cleanly instead of accelerating sideways;
  // during fly_to_window PID steering, modulate horizontal wing thrust via pidAxDes to land squarely on target window ledge;
  // during explicit glide_wings, generate gentle forward ornithopter glide thrust.
  const fxWing = summary.hasWings
    ? rescue
      ? -vx * 1.45 * dyn.wingThrottle
      : flyToWin && (isPidFlight || dyn.missionPhase === 'retroburn')
        ? Math.max(
            -5.2,
            Math.min(5.2, summary.totalMassKg * pidAxDes * 0.85 * Math.max(0.35, dyn.wingThrottle))
          )
        : dir * ACCESSORY_PHYSICS_SPECS.mini_wings.thrustXN * tuning.wingLiftScale * dyn.wingThrottle
    : 0;
  // Parachute forward glide (exact config.toml glide_ratio = 1.15 -> gentle forward glide!)
  const fxChuteGlide =
    hasParachute && dyn.parachuteDeployFrac > 0.15
      ? dir * 1.15 * dyn.parachuteDeployFrac * Math.min(1.8, Math.max(0.25, vy * 0.8))
      : 0;
  const dragX = (v: number) =>
    -(0.5 * summary.airDensityKgM3 * 0.88 * summary.dragAreaM2 * v * Math.abs(v) * 3.0 + v * 1.1) * tuning.airDragScale;
  const stillDragX = dragX(vx);
  const fxDrag = windAdjustedForce(stillDragX, dragX(vRelX));

  const netFx = fxBack + fxBoot + fxWing + fxChuteGlide + fxDrag;

  // 7. VERTICAL FORCES (Upward Lift N vs Weight W = m(t) * g)
  // Smooth 4.8 Hz ornithopter wingbeat (avoids 60 FPS temporal aliasing) with true UPSTROKE wrist-folding (cos > 0)
  const wingHz = 4.8;
  if (dyn.wingThrottle > 0) {
    dyn.wingPhaseRad = (dyn.wingPhaseRad + safeDt * 2 * PI * wingHz) % (2 * PI);
  }
  const cosUpstroke = Math.cos(dyn.wingPhaseRad); // >0 = moving UP (upstroke), <0 = sweeping DOWN (downstroke!)
  // Upstroke folds outer wing wrist downward to cut negative drag; downstroke extends straight for peak lift!
  dyn.wingOuterFoldRad = summary.hasWings && dyn.wingThrottle > 0.08 ? Math.max(0, cosUpstroke) * 0.48 : 0;
  const downstrokeFrac = Math.max(0, -cosUpstroke);
  const flapAsym = 0.86 + 0.48 * downstrokeFrac;

  const wingAreaScale = tuning.wingAreaEachM2 / 0.026;
  const activeWingProfileAir = getActiveWingAirfoil();
  const fzWingFlap = summary.hasWings
    ? ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN *
      tuning.wingLiftScale *
      wingAreaScale *
      dyn.wingThrottle *
      flapAsym
    : 0;

  // Exact Prandtl Airfoil lift from relative airspeed (includes 4-way wind & forward jet speed!)
  let fzWingAero = 0;
  if (summary.hasWings) {
    const incidenceRad = (8.0 * PI) / 180;
    const alpha = incidenceRad + Math.atan2(vRelY, Math.max(0.3, Math.abs(vRelX)));
    const stillAlpha = incidenceRad + Math.atan2(vy, Math.max(0.3, Math.abs(vx)));
    const liftFactor = 0.5 * summary.airDensityKgM3 * activeWingProfileAir.area *
      (hasBat ? 3.8 : 2.2) * tuning.wingLiftScale;
    const lift = (angle: number, speedSquared: number) =>
      Math.max(0, Math.min(14, liftFactor * computeAirfoilCoeffs(activeWingProfileAir, angle).cl * speedSquared));
    fzWingAero = windAdjustedForce(
      lift(stillAlpha, vx ** 2 + vy ** 2),
      lift(alpha, vRelX ** 2 + vRelY ** 2)
    );
    dyn.aoaDeg = (alpha * 180) / PI;
  }

  // Coaxial Bamboo Copter + Cheeseman-Bennett ground effect near taskbar!
  const geFactor = computeCheesemanGroundEffect(altM, tuning.copterRotorRadiusM);
  dyn.groundEffectFactor = geFactor;
  const fzCopter = summary.hasCopter
    ? computeBambooCopterMaxThrustN(summary.airDensityKgM3, geFactor) *
      dyn.copterThrottle *
      Math.cos(dyn.pitchRad * 0.65)
    : 0;

  // Aviation 12-gore Parachute canopy drag scaled by smooth deployFrac^2 (exact duck_rocket.rs!)
  const chuteDeploySq = dyn.parachuteDeployFrac * dyn.parachuteDeployFrac;
  const chuteFlare = hasParachute && altM < 0.45 && vy > 0.3 ? 1.32 : 1.0;
  const parachuteDragArea = hasParachute ? getParachuteEffectiveDragArea() * (rescue ? 1 : 0.48) * chuteDeploySq * chuteFlare : 0;
  dyn.parachuteCanopyBankRad = Math.max(-0.36, Math.min(0.36, -vRelX * 0.14 + Math.sin(tNow * 2.1) * 0.04));
  dyn.parachuteCanopyPitchRad = Math.max(-0.28, Math.min(0.28, Math.cos(tNow * 1.7) * 0.035));

  // Vertical aerodynamic drag + North/South wind direct force
  const vertDragArea =
    summary.dragAreaM2 +
    parachuteDragArea +
    (summary.hasWings ? activeWingProfileAir.area * 2.2 : 0) +
    (summary.hasCopter ? 0.07 : 0);
  const linearDrag = hasParachute && dyn.parachuteDeployFrac > 0.2 ? 4.8 * dyn.parachuteDeployFrac : 2.2;
  const dragZ = (v: number) =>
    (0.5 * summary.airDensityKgM3 * vertDragArea * v * Math.abs(v) * 4.4 + v * linearDrag) * tuning.airDragScale;
  const stillDragZ = dragZ(vy);
  const fzAirDrag = windAdjustedForce(stillDragZ, dragZ(vRelY));

  // Braking wings reduce descent. They cannot sustain a climb or pin the duck in a hover.
  const wingLift = rescue && summary.hasWings
    ? Math.min(fzWingFlap + fzWingAero, summary.weightN * Math.min(1.1, 0.88 + Math.max(0, vy) * 0.24))
    : fzWingFlap + fzWingAero;
  const totalUpwardN = fzBack + fzBoot * Math.cos(dyn.pitchRad * 0.6) + wingLift + fzCopter + fzAirDrag;
  const netFyDown = summary.weightN - totalUpwardN;

  // 8. Integrate Newtonian accelerations using real-time total mass m(t) = dry + equip + fuel(t)!
  const ax = netFx / summary.totalMassKg;
  const ay = netFyDown / summary.totalMassKg;
  vx += ax * safeDt;
  vy += ay * safeDt;

  const maxHorizMps = rescue ? Math.max(2.15, Math.abs(curVelXPxPerFrame * 60 / PX_PER_METER)) : slow ? 0.36 : summary.hasBootThrusters && summary.hasBackJetpack ? 2.85 : 2.15;
  vx = Math.max(-maxHorizMps, Math.min(maxHorizMps, vx));
  vy = slow ? Math.max(-0.3, Math.min(0.3, vy)) : Math.max(-2.6, Math.min(rescue ? 6 : 4.2, vy));

  if (summary.hasBackJetpack && dyn.backJetThrottle > 0.2 && !isPidFlight) {
    const nextX = appState.posX + vx * PX_PER_METER * safeDt;
    if (nextX <= wallLeft + 4 && vx < 0) {
      appState.walkDir = 1;
      vx = Math.max(0.75, Math.abs(vx) * 0.7);
    } else if (nextX >= wallRight - 4 && vx > 0) {
      appState.walkDir = -1;
      vx = -Math.max(0.75, Math.abs(vx) * 0.7);
    }
  }

  dyn.vxMps = vx;
  dyn.vyMps = vy;
  dyn.axMps2 = ax;
  dyn.ayMps2 = ay;
  dyn.aeroLiftN = fzWingAero;
  dyn.bootLiftN = fzBoot * Math.cos(dyn.pitchRad * 0.6);
  dyn.backLiftN = fzBack;
  dyn.rotorLiftN = fzCopter;
  dyn.wingLiftN = wingLift;
  dyn.netLiftN = totalUpwardN;
  dyn.netThrustXN = fxBack + fxWing;
  dyn.forceGravityN = summary.weightN;
  dyn.forceThrustXN = fxBack + fxBoot + fxWing;
  dyn.forceThrustZN = fzBack + fzBoot;
  dyn.forceLiftN = wingLift + fzCopter;
  dyn.forceDragXN = fxDrag;
  dyn.forceDragZN = fzAirDrag;
  dyn.forceWindXN = fxDrag - stillDragX;
  dyn.forceWindZN = fzAirDrag - stillDragZ;
  dyn.forceFrictionN = 0;

  appState.thrusterThrottle = Math.max(dyn.backJetThrottle, dyn.bootJetThrottle);
  appState.thrusterFlightPhase =
    dyn.bootJetThrottle > 0.82 || dyn.backJetThrottle > 0.75
      ? 'boost'
      : isPidFlight || dyn.missionPhase === 'retroburn'
        ? 'hover'
        : 'idle';

  emitResourcesTelemetry(false);

  const fuelEmpty = summary.hasRocket && tuning.finiteResources && dyn.fuelMassKg <= 1e-4;
  const batteryEmpty = summary.hasElectricLift && tuning.finiteResources && dyn.batteryWh <= 1e-4;
  let landingAid: AirborneDynamicsResult['landingAid'];
  if (batteryEmpty && !hasParachute && (!summary.hasRocket || fuelEmpty)) {
    landingAid = 'parachute';
  } else if (fuelEmpty && !rescue) {
    landingAid = dyn.batteryWh > 1e-4 ? 'wings' : 'parachute';
  }

  return {
    vxPxPerFrame: (vx * PX_PER_METER) / 60,
    vyPxPerFrame: (vy * PX_PER_METER) / 60,
    pitchRad: dyn.pitchRad,
    rollRad: dyn.rollRad,
    rocketExhaustActive: dyn.backJetThrottle > 0.08 || dyn.bootJetThrottle > 0.08,
    wingFlapActive: summary.hasWings && dyn.wingThrottle > 0.08,
    copterSpinActive: summary.hasCopter && dyn.copterThrottle > 0.08,
    fuelEmpty,
    batteryEmpty,
    landingAid,
    shouldExitToFreeFall: !landingAid && !anyPoweredActive && !summary.hasWings && !hasParachute && dyn.missionPhase !== 'freefall_arm',
    statusMessage,
  };
}
