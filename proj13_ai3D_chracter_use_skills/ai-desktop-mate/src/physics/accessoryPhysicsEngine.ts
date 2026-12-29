import { appState } from '../core/state';
import type { AccessoryType } from '../core/types';

/**
 * Composable Rigid-Body Dynamics & Aero-Locomotion Physics Engine for Accessories.
 *
 * Every equipped accessory independently contributes real physical parameters:
 * - Mass (kg) & mount offset (m) relative to trunk CoM
 * - Thrust / lift forces (N) & spool-up inertia (s)
 * - Aerodynamic lift/drag coefficients (C_L, C_D, area m^2)
 * - Surface friction (slippery desktop taskbar vs grippier window tops; flat feet vs roller wheels)
 * - Live weather wind coupling (relative airspeed v_rel = v_x - v_wind)
 * - Finite Rocket Fuel (0..100%) and Wing/Copter Battery (0..100%) with automatic ground recharge
 *
 * When NO physical mobility accessory is equipped, bare MicroDuck remains 100% pure MuJoCo ONNX.
 */

export const BASE_DUCK_MASS_KG = 1.2;
export const GRAVITY_MPS2 = 9.81;
export const AIR_DENSITY_KG_M3 = 1.225;
export const PX_PER_METER = 310;

export interface AccessoryPhysicsSpec {
  massKg: number;
  mountX: number; // +forward, -backward (meters)
  mountZ: number; // +up, -down (meters)
  thrustXN: number; // horizontal thrust (N)
  thrustZN: number; // direct vertical thrust (N)
  flapLiftN: number; // wingbeat average lift (N)
  rotorLiftN: number; // rotary head lift (N)
  wingAreaM2: number; // aerodynamic lifting surface (m^2)
  liftCoeff: number; // C_L
  dragAreaM2: number; // additional C_D * A (m^2)
  spoolSec: number; // first-order actuator spool-up time constant (s)
  usesFuel: boolean;
  usesBattery: boolean;
  fuelBurnPctPerSec: number;
  batteryBurnPctPerSec: number;
}

const ZERO_SPEC: AccessoryPhysicsSpec = {
  massKg: 0,
  mountX: 0,
  mountZ: 0,
  thrustXN: 0,
  thrustZN: 0,
  flapLiftN: 0,
  rotorLiftN: 0,
  wingAreaM2: 0,
  liftCoeff: 0,
  dragAreaM2: 0,
  spoolSec: 0.2,
  usesFuel: false,
  usesBattery: false,
  fuelBurnPctPerSec: 0,
  batteryBurnPctPerSec: 0,
};

export const ACCESSORY_PHYSICS_SPECS: Record<AccessoryType, AccessoryPhysicsSpec> = {
  none: { ...ZERO_SPEC },
  // Mobility / Aero / Propulsion accessories
  back_jetpack: {
    ...ZERO_SPEC,
    massKg: 0.34,
    mountX: -0.055,
    mountZ: 0.015,
    // Balanced thrust (toned down from overpowered blast so mass, friction & wings matter!)
    thrustXN: 7.2,
    thrustZN: 2.7,
    dragAreaM2: 0.014,
    spoolSec: 0.24,
    usesFuel: true,
    fuelBurnPctPerSec: 16.5,
  },
  boot_thrusters: {
    ...ZERO_SPEC,
    massKg: 0.3,
    mountX: 0.0,
    mountZ: -0.105,
    thrustXN: 2.2,
    thrustZN: 23.8,
    dragAreaM2: 0.008,
    spoolSec: 0.18,
    usesFuel: true,
    fuelBurnPctPerSec: 18.0,
  },
  mini_wings: {
    ...ZERO_SPEC,
    massKg: 0.16,
    mountX: -0.02,
    mountZ: 0.025,
    thrustXN: 1.35,
    flapLiftN: 10.8,
    wingAreaM2: 0.13,
    liftCoeff: 1.45,
    dragAreaM2: 0.055,
    spoolSec: 0.16,
    usesBattery: true,
    batteryBurnPctPerSec: 11.5,
  },
  bamboo_copter: {
    ...ZERO_SPEC,
    massKg: 0.06,
    mountX: 0.0,
    mountZ: 0.16,
    rotorLiftN: 11.3,
    dragAreaM2: 0.024,
    spoolSec: 0.32,
    usesBattery: true,
    batteryBurnPctPerSec: 10.5,
  },
  // Head accessories (realistic small mass & slight drag)
  crown: { ...ZERO_SPEC, massKg: 0.09, mountZ: 0.14, dragAreaM2: 0.004 },
  cyber_visor: { ...ZERO_SPEC, massKg: 0.05, mountX: 0.04, mountZ: 0.1 },
  headset: { ...ZERO_SPEC, massKg: 0.12, mountZ: 0.11, dragAreaM2: 0.005 },
  halo: { ...ZERO_SPEC, massKg: 0.01, mountZ: 0.19 },
  sun_hat_glasses: { ...ZERO_SPEC, massKg: 0.08, mountZ: 0.14, dragAreaM2: 0.018 },
  rain_umbrella: {
    ...ZERO_SPEC,
    massKg: 0.18,
    mountZ: 0.18,
    wingAreaM2: 0.05,
    liftCoeff: 0.4,
    dragAreaM2: 0.12, // umbrella catches wind & slows falls naturally!
  },
  winter_beanie: { ...ZERO_SPEC, massKg: 0.06, mountZ: 0.14, dragAreaM2: 0.004 },
  // Weapons (heavier weapons subtly affect inertia & lift margin!)
  weapon_ironman_gauntlet: { ...ZERO_SPEC, massKg: 0.18, mountX: 0.05, mountZ: 0.01 },
  weapon_sword: { ...ZERO_SPEC, massKg: 0.22, mountX: 0.06, mountZ: 0.02, dragAreaM2: 0.006 },
  weapon_web_shooter: { ...ZERO_SPEC, massKg: 0.1, mountX: 0.03, mountZ: 0.0 },
  weapon_mjolnir: { ...ZERO_SPEC, massKg: 0.36, mountX: 0.06, mountZ: 0.02 },
  weapon_cap_shield: { ...ZERO_SPEC, massKg: 0.26, mountX: -0.02, mountZ: 0.02, dragAreaM2: 0.016 },
  weapon_thanos_gauntlet: { ...ZERO_SPEC, massKg: 0.32, mountX: 0.05, mountZ: 0.01 },
  // Costumes
  captain_america: { ...ZERO_SPEC, massKg: 0.28, mountZ: 0.02, dragAreaM2: 0.012 },
  thor: { ...ZERO_SPEC, massKg: 0.35, mountZ: 0.02, dragAreaM2: 0.022 },
  spiderman: { ...ZERO_SPEC, massKg: 0.14, mountZ: 0.01 },
  ironman: { ...ZERO_SPEC, massKg: 0.42, mountZ: 0.01, dragAreaM2: 0.01 },
  santa_claus: { ...ZERO_SPEC, massKg: 0.24, mountZ: 0.02, dragAreaM2: 0.015 },
};

export const ROLLER_SKATES_MASS_KG = 0.2;

export interface AccessoryPhysicsTuning {
  backJetpackScale: number; // 0.5 .. 1.6 (default 1.0 — balanced)
  wingLiftScale: number; // 0.6 .. 1.5 (default 1.0)
  desktopFriction: number; // 0.015 .. 0.12 for rollers (default 0.028 — slippery desktop!)
  windowFriction: number; // 0.05 .. 0.28 for rollers (default 0.11 — higher grip on windows!)
  windScale: number; // 0.0 .. 2.0 (default 1.0)
  finiteResources: boolean; // default true (Fuel + Battery drain & recharge)
}

const TUNING_STORAGE_KEY = 'mate_accessory_physics_tuning_v1';

export const DEFAULT_ACCESSORY_PHYSICS_TUNING: AccessoryPhysicsTuning = {
  backJetpackScale: 1.0,
  wingLiftScale: 1.0,
  desktopFriction: 0.028,
  windowFriction: 0.11,
  windScale: 1.0,
  finiteResources: true,
};

let tuning: AccessoryPhysicsTuning = loadTuning();

function loadTuning(): AccessoryPhysicsTuning {
  try {
    const raw = localStorage.getItem(TUNING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ACCESSORY_PHYSICS_TUNING };
    const p = JSON.parse(raw) as Partial<AccessoryPhysicsTuning>;
    return {
      backJetpackScale: clampNum(p.backJetpackScale, 0.5, 1.6, 1.0),
      wingLiftScale: clampNum(p.wingLiftScale, 0.6, 1.5, 1.0),
      desktopFriction: clampNum(p.desktopFriction, 0.015, 0.12, 0.028),
      windowFriction: clampNum(p.windowFriction, 0.05, 0.28, 0.11),
      windScale: clampNum(p.windScale, 0.0, 2.0, 1.0),
      finiteResources: p.finiteResources !== false,
    };
  } catch {
    return { ...DEFAULT_ACCESSORY_PHYSICS_TUNING };
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export function getAccessoryPhysicsTuning(): AccessoryPhysicsTuning {
  return { ...tuning };
}

export function updateAccessoryPhysicsTuning(partial: Partial<AccessoryPhysicsTuning>): AccessoryPhysicsTuning {
  tuning = {
    backJetpackScale:
      partial.backJetpackScale !== undefined
        ? clampNum(partial.backJetpackScale, 0.5, 1.6, tuning.backJetpackScale)
        : tuning.backJetpackScale,
    wingLiftScale:
      partial.wingLiftScale !== undefined
        ? clampNum(partial.wingLiftScale, 0.6, 1.5, tuning.wingLiftScale)
        : tuning.wingLiftScale,
    desktopFriction:
      partial.desktopFriction !== undefined
        ? clampNum(partial.desktopFriction, 0.015, 0.12, tuning.desktopFriction)
        : tuning.desktopFriction,
    windowFriction:
      partial.windowFriction !== undefined
        ? clampNum(partial.windowFriction, 0.05, 0.28, tuning.windowFriction)
        : tuning.windowFriction,
    windScale:
      partial.windScale !== undefined
        ? clampNum(partial.windScale, 0.0, 2.0, tuning.windScale)
        : tuning.windScale,
    finiteResources:
      partial.finiteResources !== undefined ? Boolean(partial.finiteResources) : tuning.finiteResources,
  };
  try {
    localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(tuning));
  } catch {
    // ignore storage errors
  }
  return { ...tuning };
}

export function resetAccessoryPhysicsTuning(): AccessoryPhysicsTuning {
  return updateAccessoryPhysicsTuning({ ...DEFAULT_ACCESSORY_PHYSICS_TUNING });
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
  totalMassKg: number;
  weightN: number;
  massRatio: number;
  maxThrustXN: number;
  maxStaticLiftN: number;
  twRatio: number; // Static Lift / Weight
  hasRocket: boolean;
  hasElectricLift: boolean;
  hasRollers: boolean;
  hasWings: boolean;
  hasCopter: boolean;
  hasBackJetpack: boolean;
  hasBootThrusters: boolean;
  surfaceMu: number;
  surfaceLabel: string;
  windMps: number;
  windKmh: number;
  wingAreaM2: number;
  liftCoeff: number;
  dragAreaM2: number;
  comOffsetX: number;
  comOffsetZ: number;
  rocketFuelPct: number;
  wingBatteryPct: number;
  canRunwayTakeoff: boolean;
}

export interface LiveAccessoryDynamicsState {
  // Spool-up normalized actuator states (0..1.35)
  backJetThrottle: number;
  bootJetThrottle: number;
  wingThrottle: number;
  copterThrottle: number;
  // Real rigid-body kinematic state
  pitchRad: number; // +forward lean, -back tilt
  pitchRateRad: number;
  rollRad: number;
  vxMps: number;
  vyMps: number; // +downward in screen coords
  axMps2: number;
  ayMps2: number;
  aeroLiftN: number;
  netLiftN: number;
  netThrustXN: number;
  groundBoostActive: boolean;
  groundBoostTimer: number;
  runwayTakeoffArmed: boolean;
  fuelDepletedNotified: boolean;
  batteryDepletedNotified: boolean;
  // Resources (0..100%)
  rocketFuelPct: number;
  wingBatteryPct: number;
}

const dyn: LiveAccessoryDynamicsState = {
  backJetThrottle: 0,
  bootJetThrottle: 0,
  wingThrottle: 0,
  copterThrottle: 0,
  pitchRad: 0,
  pitchRateRad: 0,
  rollRad: 0,
  vxMps: 0,
  vyMps: 0,
  axMps2: 0,
  ayMps2: 0,
  aeroLiftN: 0,
  netLiftN: 0,
  netThrustXN: 0,
  groundBoostActive: false,
  groundBoostTimer: 0,
  runwayTakeoffArmed: false,
  fuelDepletedNotified: false,
  batteryDepletedNotified: false,
  rocketFuelPct: 100,
  wingBatteryPct: 100,
};

let lastHudEmitMs = 0;

export function getLiveAccessoryDynamics(): Readonly<LiveAccessoryDynamicsState> {
  return dyn;
}

export function refillAccessoryResources(): void {
  dyn.rocketFuelPct = 100;
  dyn.wingBatteryPct = 100;
  dyn.fuelDepletedNotified = false;
  dyn.batteryDepletedNotified = false;
  emitResourcesTelemetry(true);
}

export function triggerGroundComboBoost(durationSec = 2.4): void {
  dyn.groundBoostActive = true;
  dyn.groundBoostTimer = Math.max(dyn.groundBoostTimer, durationSec);
}

export function stopGroundComboBoost(): void {
  dyn.groundBoostActive = false;
  dyn.groundBoostTimer = 0;
}

function getLiveWeatherWindMps(): { windMps: number; windKmh: number } {
  const windKmh =
    appState.weatherSourceMode === 'custom'
      ? appState.weatherCustomWindKmh
      : appState.weatherWindKmh;
  const mode = appState.weatherSourceMode === 'custom' ? appState.weatherCustomMode : appState.weatherMode;
  const effectiveKmh =
    mode === 'wind' ? Math.max(windKmh, 28) : mode === 'rain' ? Math.max(windKmh, 14) : windKmh;
  const t = performance.now() * 0.001;
  // Gentle realistic gusts (+X rightward prevailing breeze with gust oscillation)
  const gustFactor = 0.82 + 0.28 * Math.sin(t * 0.9) + 0.14 * Math.sin(t * 2.3);
  const windMps = (effectiveKmh / 3.6) * 0.24 * gustFactor * tuning.windScale;
  return { windMps, windKmh: effectiveKmh };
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

  let totalMassKg = BASE_DUCK_MASS_KG + (hasRollers ? ROLLER_SKATES_MASS_KG : 0);
  let mxSum = 0;
  let mzSum = hasRollers ? ROLLER_SKATES_MASS_KG * -0.11 : 0;
  let maxThrustXN = 0;
  let maxStaticLiftN = 0;
  let wingAreaM2 = 0;
  let liftCoeff = 0;
  let dragAreaM2 = 0.042; // bare duck body frontal drag area

  for (const id of equippedIds) {
    const sp = ACCESSORY_PHYSICS_SPECS[id] || ZERO_SPEC;
    totalMassKg += sp.massKg;
    mxSum += sp.massKg * sp.mountX;
    mzSum += sp.massKg * sp.mountZ;

    const jetMul = id === 'back_jetpack' ? tuning.backJetpackScale : 1.0;
    const liftMul = id === 'mini_wings' || id === 'bamboo_copter' ? tuning.wingLiftScale : 1.0;

    maxThrustXN += sp.thrustXN * jetMul;
    maxStaticLiftN += sp.thrustZN * jetMul + (sp.flapLiftN + sp.rotorLiftN) * liftMul;
    wingAreaM2 += sp.wingAreaM2;
    liftCoeff = Math.max(liftCoeff, sp.liftCoeff);
    dragAreaM2 += sp.dragAreaM2;
  }

  const weightN = totalMassKg * GRAVITY_MPS2;
  const twRatio = maxStaticLiftN / Math.max(1, weightN);
  const isOnWin =
    onWindowSurface !== undefined ? onWindowSurface : appState.attachedWindowHwnd !== null;

  // Desktop taskbar is smooth/slippery; window titlebars have significantly higher friction
  const surfaceMu = hasRollers
    ? isOnWin
      ? tuning.windowFriction
      : tuning.desktopFriction
    : isOnWin
      ? 0.85
      : 0.44;
  const surfaceLabel = isOnWin
    ? hasRollers
      ? 'Nóc cửa sổ (Patin ma sát cao)'
      : 'Nóc cửa sổ (Bám chắc)'
    : hasRollers
      ? 'Taskbar máy tính (Patin trơn)'
      : 'Taskbar máy tính (Trơn nhẹ)';

  const hasBackJetpack = appState.hasBackJetpack();
  const hasBootThrusters = appState.hasBootThrusters();
  const hasWings = appState.hasMiniWings();
  const hasCopter = appState.hasBambooCopter();
  const hasRocket = hasBackJetpack || hasBootThrusters;
  const hasElectricLift = hasWings || hasCopter;

  const { windMps, windKmh } = getLiveWeatherWindMps();

  // Can skating fast generate enough aero/rotor lift to take off from the taskbar?
  const canRunwayTakeoff = hasRollers && (hasWings || (hasCopter && hasBackJetpack));

  // Classify emergent physics combo cleanly
  let comboId: PhysicsComboId = 'bare_onnx';
  let comboLabel = 'Nguyên Bản MuJoCo ONNX';
  let comboDesc = 'Chạy 100% file ONNX vật lý gốc, rơi tự do theo trọng lực chuẩn';

  if (hasBootThrusters && hasBackJetpack) {
    comboId = 'iron_jet_supersonic';
    comboLabel = 'Bay Phản Lực Siêu Thanh (Iron-Jet)';
    comboDesc = 'T/W > 1.3 · Tên lửa chân nâng mạnh + tên lửa lưng đẩy chéo tốc độ cao (đốt xăng nhanh)';
  } else if (hasBootThrusters && hasWings) {
    comboId = 'boot_wing_falcon';
    comboLabel = 'Bay Lượn Falcon (Tên Lửa Chân + Cánh)';
    comboDesc = 'Bay vút bằng tên lửa chân, tận dụng lực nâng khí động học cánh & lượn êm khi cạn nhiên liệu';
  } else if (hasBootThrusters && hasCopter) {
    comboId = 'boot_copter_vtol';
    comboLabel = 'Treo Thẳng Đứng VTOL Kép';
    comboDesc = 'Chong chóng đỉnh đầu tạo mô-men con lắc giữ siêu thẳng khi tên lửa chân cất cánh';
  } else if (hasBootThrusters) {
    comboId = 'boot_thruster_solo';
    comboLabel = 'Tên Lửa Chân Iron Man (TVC)';
    comboDesc = 'Cất cánh đứng & đốt hãm hạ cánh chuẩn Newton bằng 2 bàn chân';
  } else if (hasRollers && hasWings) {
    comboId = 'roller_wing_takeoff';
    comboLabel = 'Đường Băng Patin + Cánh (Trượt Cất Cánh)';
    comboDesc = 'Trượt nhanh trên taskbar trơn tạo lực nâng khí động học L ~ v² để tách bánh bay lên!';
  } else if (hasRollers && hasBackJetpack && hasCopter) {
    comboId = 'copter_jet_low_skim';
    comboLabel = 'Patin + Chong Chóng + Tên Lửa Lưng';
    comboDesc = 'Trượt siêu nhẹ rồi nhấc bánh bay ngà ngà sát mặt sàn theo đà đẩy lưng!';
  } else if (hasRollers && hasBackJetpack) {
    comboId = 'roller_jet_skate';
    comboLabel = 'Trượt Patin Phản Lực (Jet-Skating)';
    comboDesc = 'Ma sát bánh thấp + tên lửa lưng đẩy trượt quán tính tốc độ cao & drift ở mép màn hình';
  } else if (hasRollers && hasCopter) {
    comboId = 'roller_copter_airskate';
    comboLabel = 'Lướt Patin Nhẹ Bẫng (Air-Skate)';
    comboDesc = 'Chong chóng giảm trọng tải đè lên 4 bánh -> trượt xa & bật nhảy bay là là cực nhẹ';
  } else if (hasRollers) {
    comboId = 'roller_smooth_glide';
    comboLabel = 'Lướt Patin Êm (Roller ONNX)';
    comboDesc = 'Chỉ đạp chân lướt nhịp nhàng: nhanh mượt trên taskbar trơn, bám chắc hơn trên cửa sổ';
  } else if (hasCopter && hasBackJetpack) {
    comboId = 'copter_jet_low_skim';
    comboLabel = 'Bay Ngà Ngà Thấp (Chong Chóng + Tên Lửa Lưng)';
    comboDesc = 'T/W ~ 0.90 · Bay là là chéo về trước, hạ dần cực chậm theo mô-men con lắc chong chóng';
  } else if (hasWings && hasBackJetpack) {
    comboId = 'wing_jet_glider';
    comboLabel = 'Lượn Phản Lực (Cánh + Tên Lửa Lưng)';
    comboDesc = 'Hạ nhẹ lúc đầu để lấy tốc độ, sau đó lực nâng cánh L ~ v² giữ bay ngang mượt rồi hạ khi hết ga';
  } else if (hasCopter && hasWings) {
    comboId = 'copter_wing_dual_glide';
    comboLabel = 'Lượn Đôi Bồng Bềnh (Cánh + Chong Chóng)';
    comboDesc = 'Tổng lực nâng kép vượt/tiệm cận trọng lượng · Hạ cánh siêu chậm hoặc bay nâng nhẹ';
  } else if (hasBackJetpack) {
    comboId = 'back_jet_deflect';
    comboLabel = 'Đẩy Lệch Ngang (Tên Lửa Lưng)';
    comboDesc = 'Lực đẩy vừa phải theo khối lượng: đẩy bay lệch chéo trên không & bước chạy chúi dưới sàn';
  } else if (hasWings) {
    comboId = 'wings_glide';
    comboLabel = 'Cánh Robot Cam (Khí Động Học)';
    comboDesc = 'Vỗ cánh hãm rơi phụ thuộc khối lượng mang theo & sức gió thời tiết';
  } else if (hasCopter) {
    comboId = 'copter_glide';
    comboLabel = 'Chong Chóng Tre (Lực Nâng Đỉnh Đầu)';
    comboDesc = 'Quay tạo lực nâng giảm tốc rơi êm ái & tự cân bằng con lắc';
  }

  return {
    comboId,
    comboLabel,
    comboDesc,
    totalMassKg,
    weightN,
    massRatio: totalMassKg / BASE_DUCK_MASS_KG,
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
    surfaceLabel,
    windMps,
    windKmh,
    wingAreaM2,
    liftCoeff,
    dragAreaM2,
    comOffsetX: mxSum / Math.max(0.5, totalMassKg),
    comOffsetZ: mzSum / Math.max(0.5, totalMassKg),
    rocketFuelPct: dyn.rocketFuelPct,
    wingBatteryPct: dyn.wingBatteryPct,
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
        backJetThrottle: dyn.backJetThrottle,
        bootJetThrottle: dyn.bootJetThrottle,
        wingThrottle: dyn.wingThrottle,
        copterThrottle: dyn.copterThrottle,
        pitchRad: dyn.pitchRad,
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

/**
 * Updates fuel & battery recharge when actuators are idle/grounded, and updates spool-down.
 */
export function stepAccessoryResourcesIdle(dt: number, isGrounded: boolean): void {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const summary = computeActivePhysicsSummary();

  // Spool down unused actuators smoothly
  if (!dyn.groundBoostActive) {
    dyn.backJetThrottle = spoolTowards(dyn.backJetThrottle, 0, 0.22, safeDt);
  }
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, 0, 0.18, safeDt);
  dyn.wingThrottle = spoolTowards(dyn.wingThrottle, 0, 0.2, safeDt);
  dyn.copterThrottle = spoolTowards(dyn.copterThrottle, 0, 0.28, safeDt);
  dyn.pitchRad += (0 - dyn.pitchRad) * Math.min(1, safeDt * 7.0);
  dyn.rollRad += (0 - dyn.rollRad) * Math.min(1, safeDt * 7.0);

  if (isGrounded) {
    if (dyn.backJetThrottle < 0.08 && dyn.bootJetThrottle < 0.08 && dyn.rocketFuelPct < 100) {
      dyn.rocketFuelPct = Math.min(100, dyn.rocketFuelPct + 14.0 * safeDt);
      if (dyn.rocketFuelPct > 25) dyn.fuelDepletedNotified = false;
    }
    if (dyn.wingThrottle < 0.08 && dyn.copterThrottle < 0.08 && dyn.wingBatteryPct < 100) {
      dyn.wingBatteryPct = Math.min(100, dyn.wingBatteryPct + 16.5 * safeDt);
      if (dyn.wingBatteryPct > 25) dyn.batteryDepletedNotified = false;
    }
  }

  if (summary.hasRocket || summary.hasElectricLift) {
    emitResourcesTelemetry(false);
  }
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
 * Ground rigid-body dynamics for Patin / Back Jetpack / Wings / Copter:
 * - Computes friction difference (slippery desktop vs grippier window)
 * - Computes mass-scaled skate inertia & back-jetpack turbo skating
 * - Triggers genuine Runway Takeoff when Patin + Wings (or Copter+Jet) builds enough lift L > Mg!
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

  const hasFuel = !tuning.finiteResources || dyn.rocketFuelPct > 0.5;
  const hasBat = !tuning.finiteResources || dyn.wingBatteryPct > 0.5;

  // Determine actuator targets while moving on the ground
  const wantBackJet =
    summary.hasBackJetpack &&
    hasFuel &&
    (dyn.groundBoostActive || (isWalking && (summary.hasRollers || dyn.backJetThrottle > 0.1)));
  const wantWingRunway =
    summary.hasWings &&
    hasBat &&
    summary.hasRollers &&
    (dyn.groundBoostActive || isWalking);
  const wantCopterAssist =
    summary.hasCopter && hasBat && summary.hasRollers && (dyn.groundBoostActive || isWalking);

  const backTarget = wantBackJet ? (dyn.groundBoostActive ? 1.0 : 0.62) : 0;
  const wingTarget = wantWingRunway ? (dyn.groundBoostActive ? 1.0 : 0.68) : 0;
  const copterTarget = wantCopterAssist ? (dyn.groundBoostActive ? 1.0 : 0.72) : 0;

  dyn.backJetThrottle = spoolTowards(dyn.backJetThrottle, backTarget, 0.24, safeDt);
  dyn.wingThrottle = spoolTowards(dyn.wingThrottle, wingTarget, 0.18, safeDt);
  dyn.copterThrottle = spoolTowards(dyn.copterThrottle, copterTarget, 0.3, safeDt);
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, 0, 0.18, safeDt);

  // Consume fuel / battery proportionally to active ground throttle
  let statusMessage: string | undefined;
  if (tuning.finiteResources) {
    if (dyn.backJetThrottle > 0.08) {
      const burn = ACCESSORY_PHYSICS_SPECS.back_jetpack.fuelBurnPctPerSec * dyn.backJetThrottle;
      dyn.rocketFuelPct = Math.max(0, dyn.rocketFuelPct - burn * safeDt);
      if (dyn.rocketFuelPct <= 0 && !dyn.fuelDepletedNotified) {
        dyn.fuelDepletedNotified = true;
        dyn.groundBoostActive = false;
        statusMessage = '[NHIÊN LIỆU] Hết nhiên liệu tên lửa lưng — đang trượt theo quán tính & tự nạp lại!';
      }
    } else if (dyn.rocketFuelPct < 100) {
      dyn.rocketFuelPct = Math.min(100, dyn.rocketFuelPct + 12.0 * safeDt);
      if (dyn.rocketFuelPct > 25) dyn.fuelDepletedNotified = false;
    }

    const elecBurn =
      (dyn.wingThrottle > 0.08
        ? ACCESSORY_PHYSICS_SPECS.mini_wings.batteryBurnPctPerSec * dyn.wingThrottle
        : 0) +
      (dyn.copterThrottle > 0.08
        ? ACCESSORY_PHYSICS_SPECS.bamboo_copter.batteryBurnPctPerSec * dyn.copterThrottle
        : 0);
    if (elecBurn > 0) {
      dyn.wingBatteryPct = Math.max(0, dyn.wingBatteryPct - elecBurn * safeDt);
      if (dyn.wingBatteryPct <= 0 && !dyn.batteryDepletedNotified) {
        dyn.batteryDepletedNotified = true;
        statusMessage = '[PIN] Cạn pin cánh / chong chóng — hạ ga để tự sạc lại!';
      }
    } else if (dyn.wingBatteryPct < 100) {
      dyn.wingBatteryPct = Math.min(100, dyn.wingBatteryPct + 14.0 * safeDt);
      if (dyn.wingBatteryPct > 25) dyn.batteryDepletedNotified = false;
    }
  }

  // Only add extra physical sliding/boost dynamics when wearing Rollers or firing Back Jetpack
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
      crouchBiasM: Math.max(-0.015, -(summary.massRatio - 1) * 0.018),
      driftSpark: false,
      exhaustActive: false,
      statusMessage,
    };
  }

  // Horizontal forces: leg push (roller stride) + back jetpack + wing push - friction - aero drag
  const backJetFx =
    summary.hasBackJetpack
      ? dir * ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustXN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;
  const wingFx =
    summary.hasWings
      ? dir * ACCESSORY_PHYSICS_SPECS.mini_wings.thrustXN * tuning.wingLiftScale * dyn.wingThrottle
      : 0;
  // Roller leg push when walking/gliding (subtle & smooth without jetpack, faster on slippery desktop)
  const legPushFx =
    summary.hasRollers && (isWalking || dyn.groundBoostActive)
      ? dir * (dyn.groundBoostActive ? 2.4 : 1.65)
      : 0;

  // Vertical lift reduces normal force N = max(0, Mg - F_lift)!
  const vRel = dyn.vxMps - summary.windMps;
  const aeroLiftN =
    summary.hasWings && hasBat
      ? 0.5 * AIR_DENSITY_KG_M3 * summary.liftCoeff * summary.wingAreaM2 * vRel * vRel * (0.45 + 0.55 * dyn.wingThrottle)
      : 0;
  const flapLiftN =
    summary.hasWings
      ? ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN * tuning.wingLiftScale * dyn.wingThrottle
      : 0;
  const rotorLiftN =
    summary.hasCopter
      ? ACCESSORY_PHYSICS_SPECS.bamboo_copter.rotorLiftN * tuning.wingLiftScale * dyn.copterThrottle
      : 0;
  const jetLiftN =
    summary.hasBackJetpack
      ? ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustZN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;

  const totalLiftN = aeroLiftN + flapLiftN + rotorLiftN + jetLiftN;
  const normalForceN = Math.max(0, summary.weightN - totalLiftN);

  // Surface friction opposes current velocity
  const speedAbs = Math.abs(dyn.vxMps);
  const frictionMag = summary.surfaceMu * normalForceN;
  const frictionFx = speedAbs > 0.02 ? -Math.sign(dyn.vxMps) * frictionMag : 0;

  // Quadratic air drag from weather wind + body/accessory area
  const dragFx = -0.5 * AIR_DENSITY_KG_M3 * summary.dragAreaM2 * vRel * Math.abs(vRel) * 2.4;

  // When flat feet + back jetpack (no rollers): high static friction caps ground slide; convert mostly to ONNX brisk run + forward pitch
  let netFx = backJetFx + wingFx + legPushFx + frictionFx + dragFx;
  if (!summary.hasRollers && Math.abs(backJetFx) <= frictionMag * 0.95) {
    netFx *= 0.25;
  }

  dyn.axMps2 = netFx / summary.totalMassKg;
  dyn.vxMps += dyn.axMps2 * safeDt;

  // Natural top speed cap (distinct: plain rollers ~1.15 m/s, roller+jet ~2.55 m/s, window slower via higher mu!)
  const maxGroundSpeedMps = summary.hasRollers
    ? summary.hasBackJetpack && dyn.backJetThrottle > 0.15
      ? onWindowSurface
        ? 1.75
        : 2.65
      : onWindowSurface
        ? 0.72
        : 1.28
    : 0.75;
  dyn.vxMps = Math.max(-maxGroundSpeedMps, Math.min(maxGroundSpeedMps, dyn.vxMps));

  // Stop tiny creep
  if (!isWalking && !dyn.groundBoostActive && Math.abs(dyn.vxMps) < 0.04 && Math.abs(backJetFx) < 0.2) {
    dyn.vxMps = 0;
  }

  let driftSpark = false;
  const dxPx = dyn.vxMps * PX_PER_METER * safeDt;
  const nextX = appState.posX + dxPx;
  if (summary.hasRollers && Math.abs(dyn.vxMps) > 1.15 && (nextX <= wallLeft + 6 || nextX >= wallRight - 6)) {
    // High-speed skate drift turn at screen edge!
    appState.walkDir = nextX <= wallLeft + 6 ? 1 : -1;
    dyn.vxMps = appState.walkDir * Math.abs(dyn.vxMps) * 0.58;
    driftSpark = true;
  }

  // Dynamic pitch lean proportional to real horizontal acceleration + jet thrust
  const targetPitch = Math.max(
    -0.25,
    Math.min(0.42, (backJetFx / Math.max(4, summary.weightN)) * 0.52 + dyn.axMps2 * 0.055)
  );
  dyn.pitchRad += (targetPitch - dyn.pitchRad) * Math.min(1, safeDt * 10);

  dyn.aeroLiftN = aeroLiftN;
  dyn.netLiftN = totalLiftN;
  dyn.netThrustXN = backJetFx + wingFx;
  appState.thrusterThrottle = Math.max(dyn.backJetThrottle, dyn.bootJetThrottle);

  // GENUINE RUNWAY TAKEOFF CHECK:
  // If skating fast on rollers with wings (or copter+jet) and totalLiftN exceeds Weight -> LIFT OFF!
  const shouldTakeoff =
    summary.canRunwayTakeoff &&
    Math.abs(dyn.vxMps) >= (summary.hasWings ? 1.15 : 1.35) &&
    totalLiftN >= summary.weightN * 0.96 &&
    (hasBat || hasFuel);

  const takeoffVyPxPerFrame = shouldTakeoff
    ? -Math.max(2.6, Math.min(5.2, ((totalLiftN - summary.weightN * 0.72) / summary.totalMassKg) * 0.85))
    : 0;

  emitResourcesTelemetry(false);

  return {
    dxPx,
    vxPxPerFrame: (dyn.vxMps * PX_PER_METER) / 60,
    shouldTakeoff,
    takeoffVyPxPerFrame,
    pitchBiasRad: dyn.pitchRad,
    crouchBiasM: Math.max(-0.024, -(summary.massRatio - 1) * 0.015 - dyn.backJetThrottle * 0.01),
    driftSpark,
    exhaustActive: dyn.backJetThrottle > 0.12,
    statusMessage,
  };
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
  shouldExitToFreeFall: boolean;
  statusMessage?: string;
}

/**
 * Unified Rigid-Body Airborne Dynamics Solver for ALL accessory combinations:
 * Integrates true F_net = F_thrust + F_lift_aero + F_flap + F_rotor + F_drag + M*g,
 * balances torque & pendulum stability, consumes Fuel & Battery realistically.
 */
export function stepAirborneAccessoryDynamics(
  dt: number,
  stateTimer: number,
  curVelXPxPerFrame: number,
  curVelYPxPerFrame: number,
  altAboveFloorPx: number,
  wallLeft: number,
  wallRight: number
): AirborneDynamicsResult {
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  const summary = computeActivePhysicsSummary(false);
  const dir = appState.walkDir >= 0 ? 1 : -1;

  // Convert current px/frame velocity to SI m/s
  let vx = (curVelXPxPerFrame * 60) / PX_PER_METER;
  let vy = (curVelYPxPerFrame * 60) / PX_PER_METER; // +downward

  const hasFuel = !tuning.finiteResources || dyn.rocketFuelPct > 0.4;
  const hasBat = !tuning.finiteResources || dyn.wingBatteryPct > 0.4;

  // Determine desired throttle for each equipped airborne actuator
  let wantBack = 0;
  let wantBoot = 0;
  let wantWing = 0;
  let wantCopter = 0;

  if (summary.hasBootThrusters && hasFuel) {
    // Boot thrusters: strong lift during climb/cruise, smart PD retro-burn near ground!
    if (summary.hasBackJetpack && stateTimer < 2.2) {
      // Iron-Jet supersonic cruise: hold altitude & surge forward!
      const altHold = vy > 0.2 ? 0.92 : vy < -0.5 ? 0.48 : 0.72;
      wantBoot = altHold;
    } else if (stateTimer < 1.1 && altAboveFloorPx < 240) {
      // Initial takeoff boost
      wantBoot = 1.05;
    } else {
      // SpaceX-style retro-burn hover/landing flare
      const desiredDescMps = Math.max(0.28, Math.min(1.05, (altAboveFloorPx / PX_PER_METER) * 0.9 + 0.25));
      const errVy = vy - desiredDescMps; // +means falling too fast -> need more thrust
      wantBoot = Math.max(0.35, Math.min(1.15, (summary.weightN / ACCESSORY_PHYSICS_SPECS.boot_thrusters.thrustZN) + errVy * 0.48));
    }
  }

  if (summary.hasBackJetpack && hasFuel) {
    // Balanced burn curve (stronger at start, tapers gently after 2.4s so duck lands smoothly)
    if (stateTimer < 2.1) {
      wantBack = 1.0;
    } else if (stateTimer < 3.4) {
      wantBack = Math.max(0.32, 1.0 - (stateTimer - 2.1) / 1.8);
    } else {
      wantBack = 0.22;
    }
  }

  if (summary.hasWings && hasBat) {
    wantWing = stateTimer < 3.8 ? 1.0 : 0.72;
  }

  if (summary.hasCopter && hasBat) {
    // Bamboo copter spins continuously while airborne (pendulum head lift)
    wantCopter = 1.0;
  }

  // First-order actuator spool-up / spool-down inertia
  dyn.backJetThrottle = spoolTowards(dyn.backJetThrottle, wantBack, 0.24, safeDt);
  dyn.bootJetThrottle = spoolTowards(dyn.bootJetThrottle, wantBoot, 0.18, safeDt);
  dyn.wingThrottle = spoolTowards(dyn.wingThrottle, wantWing, 0.16, safeDt);
  dyn.copterThrottle = spoolTowards(dyn.copterThrottle, wantCopter, 0.32, safeDt);

  // Consume Fuel & Battery
  let statusMessage: string | undefined;
  if (tuning.finiteResources) {
    const fuelBurn =
      (summary.hasBackJetpack
        ? ACCESSORY_PHYSICS_SPECS.back_jetpack.fuelBurnPctPerSec * dyn.backJetThrottle
        : 0) +
      (summary.hasBootThrusters
        ? ACCESSORY_PHYSICS_SPECS.boot_thrusters.fuelBurnPctPerSec * dyn.bootJetThrottle
        : 0);
    if (fuelBurn > 0) {
      dyn.rocketFuelPct = Math.max(0, dyn.rocketFuelPct - fuelBurn * safeDt);
      if (dyn.rocketFuelPct <= 0 && !dyn.fuelDepletedNotified) {
        dyn.fuelDepletedNotified = true;
        statusMessage = summary.hasElectricLift && hasBat
          ? '[HẾT NHIÊN LIỆU] Tên lửa tắt máy — chuyển sang Cánh / Chong Chóng lượn hạ cánh!'
          : '[HẾT NHIÊN LIỆU] Tên lửa đã cạn xăng — rơi tự do xuống đất để tự nạp lại!';
      }
    }

    const batBurn =
      (summary.hasWings
        ? ACCESSORY_PHYSICS_SPECS.mini_wings.batteryBurnPctPerSec * dyn.wingThrottle
        : 0) +
      (summary.hasCopter
        ? ACCESSORY_PHYSICS_SPECS.bamboo_copter.batteryBurnPctPerSec * dyn.copterThrottle
        : 0);
    if (batBurn > 0) {
      dyn.wingBatteryPct = Math.max(0, dyn.wingBatteryPct - batBurn * safeDt);
      if (dyn.wingBatteryPct <= 0 && !dyn.batteryDepletedNotified) {
        dyn.batteryDepletedNotified = true;
        statusMessage = summary.hasRocket && hasFuel
          ? '[CẠN PIN] Cánh / Chong Chóng hết pin — dùng tên lửa dự phòng!'
          : '[CẠN PIN] Cánh / Chong Chóng hết pin — hạ xuống đất để tự sạc đầy!';
      }
    }
  }

  // Check if ALL active lift/thrust accessories are completely out of fuel & battery
  const anyPoweredActive =
    (summary.hasRocket && (!tuning.finiteResources || dyn.rocketFuelPct > 0.4)) ||
    (summary.hasElectricLift && (!tuning.finiteResources || dyn.wingBatteryPct > 0.4));

  // Real relative airspeed including live weather wind
  const vRelX = vx - summary.windMps;
  const vRelY = vy;
  const tNow = performance.now() * 0.001;

  // 1. Horizontal Forces (N)
  const fxBack =
    summary.hasBackJetpack
      ? dir * ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustXN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;
  const fxBoot =
    summary.hasBootThrusters && !summary.hasBackJetpack
      ? -vx * 3.8 * dyn.bootJetThrottle // TVC stabilizes horizontal drift on solo boot thrusters
      : summary.hasBootThrusters
        ? dir * ACCESSORY_PHYSICS_SPECS.boot_thrusters.thrustXN * dyn.bootJetThrottle
        : 0;
  const fxWing =
    summary.hasWings
      ? dir * ACCESSORY_PHYSICS_SPECS.mini_wings.thrustXN * tuning.wingLiftScale * dyn.wingThrottle
      : 0;
  // Air drag opposing relative horizontal airspeed (includes real wind push!)
  const fxDrag = -0.5 * AIR_DENSITY_KG_M3 * summary.dragAreaM2 * vRelX * Math.abs(vRelX) * 2.8 - vRelX * 1.15;

  const netFx = fxBack + fxBoot + fxWing + fxDrag;

  // 2. Vertical Forces (Upward positive lift N vs Downward gravity W = M*g)
  const fzBack =
    summary.hasBackJetpack
      ? ACCESSORY_PHYSICS_SPECS.back_jetpack.thrustZN * tuning.backJetpackScale * dyn.backJetThrottle
      : 0;
  const fzBoot =
    summary.hasBootThrusters
      ? ACCESSORY_PHYSICS_SPECS.boot_thrusters.thrustZN * dyn.bootJetThrottle
      : 0;
  // Wing flapping + aerodynamic lift L = 0.5 * rho * C_L * A * v_rel^2!
  // Notice: Wings + Back Jetpack starts slightly below Mg at v=0, dips slightly while accelerating,
  // then aeroLift climbs with v^2 to achieve sleek level jet-glider cruise!
  const flapOsc = 1.0 + 0.16 * Math.sin(tNow * 24.0);
  const fzWingFlap =
    summary.hasWings
      ? ACCESSORY_PHYSICS_SPECS.mini_wings.flapLiftN * tuning.wingLiftScale * dyn.wingThrottle * flapOsc
      : 0;
  const fzWingAero =
    summary.hasWings
      ? Math.min(
          9.5,
          0.5 *
            AIR_DENSITY_KG_M3 *
            summary.liftCoeff *
            summary.wingAreaM2 *
            vRelX *
            vRelX *
            (hasBat ? 1.15 : 0.65)
        )
      : 0;
  const fzCopter =
    summary.hasCopter
      ? ACCESSORY_PHYSICS_SPECS.bamboo_copter.rotorLiftN * tuning.wingLiftScale * dyn.copterThrottle
      : 0;

  // Vertical aerodynamic drag (parachute/wing damping when descending)
  const verticalDragArea =
    summary.dragAreaM2 +
    (summary.hasWings ? 0.14 : 0) +
    (summary.hasCopter ? 0.08 : 0);
  const fzAirDrag = 0.5 * AIR_DENSITY_KG_M3 * verticalDragArea * vRelY * Math.abs(vRelY) * 4.5 + vRelY * 2.6;

  const totalUpwardN = fzBack + fzBoot + fzWingFlap + fzWingAero + fzCopter + fzAirDrag;
  // Downward net force (screen +Y is downward!)
  const netFyDown = summary.weightN - totalUpwardN;

  // 3. Integrate Newtonian accelerations (scaled by actual total mass M!)
  const ax = netFx / summary.totalMassKg;
  const ay = netFyDown / summary.totalMassKg;
  vx += ax * safeDt;
  vy += ay * safeDt;

  // Realistic terminal velocity clamps (softened by drag already, safety bounds only)
  const maxHorizMps = summary.hasBootThrusters && summary.hasBackJetpack ? 3.1 : 2.35;
  vx = Math.max(-maxHorizMps, Math.min(maxHorizMps, vx));
  vy = Math.max(-2.4, Math.min(3.6, vy));

  // Gentle screen-edge bank turn when actively pushed sideways by Back Jetpack
  if (summary.hasBackJetpack && dyn.backJetThrottle > 0.2) {
    const nextX = appState.posX + vx * PX_PER_METER * safeDt;
    if (nextX <= wallLeft + 4 && vx < 0) {
      appState.walkDir = 1;
      vx = Math.max(0.85, Math.abs(vx) * 0.72);
    } else if (nextX >= wallRight - 4 && vx > 0) {
      appState.walkDir = -1;
      vx = -Math.max(0.85, Math.abs(vx) * 0.72);
    }
  }

  // 4. Pitch & Roll Torque Equilibrium (Pendulum stability from Bamboo Copter vs Forward pitch from Back Jetpack!)
  const jetPitchTorque = (fxBack * dir) / Math.max(6, summary.weightN) * 0.68;
  const copterPendulumRestoring = summary.hasCopter ? 0.45 * dyn.copterThrottle : 0;
  const speedPitch = Math.min(0.28, Math.abs(vx) * 0.14);
  const targetPitch = Math.max(
    -0.28,
    Math.min(0.62, (jetPitchTorque + speedPitch) * (1 - copterPendulumRestoring * 0.52) + Math.sin(tNow * 4.5) * (summary.hasCopter ? 0.05 : 0.02))
  );
  const targetRoll = Math.max(-0.24, Math.min(0.24, -ax * 0.035 + Math.sin(tNow * 3.8) * 0.045));

  // Second-order damped spring for smooth rotational inertia
  const pitchStiff = 28;
  const pitchDamp = 8.5;
  const pitchAcc = (targetPitch - dyn.pitchRad) * pitchStiff - dyn.pitchRateRad * pitchDamp;
  dyn.pitchRateRad += pitchAcc * safeDt;
  dyn.pitchRad += dyn.pitchRateRad * safeDt;
  dyn.rollRad += (targetRoll - dyn.rollRad) * Math.min(1, safeDt * 8.0);

  dyn.vxMps = vx;
  dyn.vyMps = vy;
  dyn.axMps2 = ax;
  dyn.ayMps2 = ay;
  dyn.aeroLiftN = fzWingAero;
  dyn.netLiftN = totalUpwardN;
  dyn.netThrustXN = fxBack + fxWing;

  appState.thrusterThrottle = Math.max(dyn.backJetThrottle, dyn.bootJetThrottle);
  appState.thrusterFlightPhase =
    dyn.bootJetThrottle > 0.85 || dyn.backJetThrottle > 0.75 ? 'boost' : 'hover';

  emitResourcesTelemetry(false);

  // If completely out of both fuel and battery (and no passive wings/umbrella drag), hand off to gravity fall
  const shouldExitToFreeFall =
    !anyPoweredActive && !summary.hasWings && appState.activeHeadAccessory !== 'rain_umbrella';

  return {
    vxPxPerFrame: (vx * PX_PER_METER) / 60,
    vyPxPerFrame: (vy * PX_PER_METER) / 60,
    pitchRad: dyn.pitchRad,
    rollRad: dyn.rollRad,
    rocketExhaustActive: dyn.backJetThrottle > 0.1 || dyn.bootJetThrottle > 0.1,
    wingFlapActive: summary.hasWings && dyn.wingThrottle > 0.1,
    copterSpinActive: summary.hasCopter && dyn.copterThrottle > 0.1,
    fuelEmpty: summary.hasRocket && tuning.finiteResources && dyn.rocketFuelPct <= 0.4,
    batteryEmpty: summary.hasElectricLift && tuning.finiteResources && dyn.wingBatteryPct <= 0.4,
    shouldExitToFreeFall,
    statusMessage,
  };
}
