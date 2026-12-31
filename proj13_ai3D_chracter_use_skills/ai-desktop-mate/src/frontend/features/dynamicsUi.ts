import { advanceFall, advanceGlide, clamp, defaults, floorContact, HZ, newDrive, type Dynamics, type Gear } from '../../physics/desktopDynamics';
import {
  computeActivePhysicsSummary,
  DEFAULT_ACCESSORY_PHYSICS_TUNING,
  DESKTOP_WIND_FORCE_FRACTION,
  WIND_PRESSURE_SPEED_FACTOR,
  getAccessoryPhysicsTuning,
  getLiveAccessoryDynamics,
  getWindCalibrationProfile,
  refillAccessoryResources,
  resetAccessoryPhysicsTuning,
  syncPhysicsProfileFromSimBackend,
  updateAccessoryPhysicsTuning,
  type AccessoryPhysicsTuning,
  type PhysicsFlightMissionId,
  type WindDirectionOverride,
} from '../../physics/accessoryPhysicsEngine';
import {
  getCachedFlightClips,
  isNativeFlightCoreEnabled,
  listPhysicsFlightClips,
  playPhysicsFlightClip,
  runHeadlessCalibrationFromDesktop,
  setNativeFlightCoreEnabled,
  stopPhysicsFlightClip,
} from '../../physics/nativeFlightBridge';
import { appState } from '../../core/state';
import {
  startPhysicsFlightMission,
  triggerAccessoryComboTest,
  triggerWindowEdgeSlipTest,
} from '../../physics/physics';
import { launchRocketSim } from './rocketSimUi';

const fields = [
  ['gravity', 'gravity', 'Trọng lực màn hình', 0.2, 1.5, 0.01],
  ['bounceFactor', 'bounce', 'Hệ số nảy va chạm', 0, 0.75, 0.01],
  ['bodyMass', 'mass', 'Khối lượng tương đối', 0.6, 2, 0.05],
  ['airDrag', 'drag', 'Lực cản không khí', 0, 1.5, 0.01],
  ['drivePower', 'power', 'Công suất phụ kiện', 0.5, 1.8, 0.05],
] as const;

const presets = {
  natural: ['Tự nhiên', defaults],
  soft: ['Êm nhẹ', { gravity: 0.45, bounceFactor: 0.18, bodyMass: 0.9, airDrag: 0.75, drivePower: 1 }],
  spring: ['Nảy cao', { gravity: 0.65, bounceFactor: 0.68, bodyMass: 1, airDrag: 0.14, drivePower: 1.15 }],
  heavy: ['Nặng', { gravity: 0.78, bounceFactor: 0.12, bodyMass: 1.45, airDrag: 0.36, drivePower: 1.25 }],
} as const;

interface ForcePresetDef {
  id: string;
  label: string;
  tuning: Partial<AccessoryPhysicsTuning>;
}

const FORCE_ENV_PRESETS: ReadonlyArray<ForcePresetDef> = [
  {
    id: 'earth',
    label: 'Trái Đất (9.81)',
    tuning: { ...DEFAULT_ACCESSORY_PHYSICS_TUNING },
  },
  {
    id: 'moon',
    label: 'Mặt Trăng (1.62)',
    tuning: { gravityMps2: 1.62, airDragScale: 0.25, windScale: 0.0 },
  },
  {
    id: 'mars',
    label: 'Sao Hỏa (3.72)',
    tuning: { gravityMps2: 3.72, airDragScale: 0.45, windScale: 1.2 },
  },
  {
    id: 'ice',
    label: 'Sàn Băng Trơn',
    tuning: { desktopCrr: 0.004, windowCrr: 0.03, surfaceMu: 0.18 },
  },
  {
    id: 'storm',
    label: 'Bão Gió Mạnh',
    tuning: { windScale: 2.2, airDragScale: 1.35 },
  },
];

type NumericTuningKey = Exclude<
  keyof AccessoryPhysicsTuning,
  'windDirOverride' | 'flightDynamics' | 'finiteResources' | 'pidBalanceEnabled'
>;

interface ForceSliderDef {
  key: NumericTuningKey;
  id: string;
  group: 'core' | 'aero';
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const FORCE_SLIDERS: ReadonlyArray<ForceSliderDef> = [
  {
    key: 'gravityMps2',
    id: 'cf-gravity',
    group: 'core',
    label: 'Gia tốc trọng trường g',
    min: 1.6,
    max: 19.6,
    step: 0.1,
    format: (v) => `${v.toFixed(2)} m/s²`,
  },
  {
    key: 'duckDryMassKg',
    id: 'cf-mass',
    group: 'core',
    label: 'Khối lượng khung Vịt',
    min: 0.3,
    max: 2.5,
    step: 0.02,
    format: (v) => `${v.toFixed(2)} kg`,
  },
  {
    key: 'desktopCrr',
    id: 'cf-desk-crr',
    group: 'core',
    label: 'Ma sát Máy tính (C_rr)',
    min: 0.004,
    max: 0.06,
    step: 0.002,
    format: (v) => v.toFixed(3),
  },
  {
    key: 'windowCrr',
    id: 'cf-win-crr',
    group: 'core',
    label: 'Ma sát Cửa sổ (C_rr)',
    min: 0.03,
    max: 0.18,
    step: 0.005,
    format: (v) => v.toFixed(3),
  },
  {
    key: 'surfaceMu',
    id: 'cf-mu',
    group: 'core',
    label: 'Hệ số bám sàn Pacejka (μ)',
    min: 0.15,
    max: 1.4,
    step: 0.05,
    format: (v) => v.toFixed(2),
  },
  {
    key: 'airDragScale',
    id: 'cf-airdrag',
    group: 'core',
    label: 'Hệ số cản không khí',
    min: 0.2,
    max: 2.2,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}x`,
  },
  {
    key: 'windScale',
    id: 'cf-windscale',
    group: 'core',
    label: 'Cường độ gió 4 hướng',
    min: 0.0,
    max: 2.5,
    step: 0.1,
    format: (v) => `${v.toFixed(1)}x`,
  },
  {
    key: 'backJetpackScale',
    id: 'cf-backjet',
    group: 'aero',
    label: 'Tên Lửa Lưng (ngang)',
    min: 0.4,
    max: 1.6,
    step: 0.05,
    format: (v) => `${(5.2 * v).toFixed(1)} N (${v.toFixed(2)}x)`,
  },
  {
    key: 'bootThrustEachN',
    id: 'cf-bootjet',
    group: 'aero',
    label: 'Tên Lửa Chân (2 ống)',
    min: 3.0,
    max: 16.0,
    step: 0.5,
    format: (v) => `${(v * 2).toFixed(1)} N`,
  },
  {
    key: 'copterRotorRadiusM',
    id: 'cf-copter-r',
    group: 'aero',
    label: 'Bán kính Chong Chóng 3D',
    min: 0.06,
    max: 0.26,
    step: 0.005,
    format: (v) => `${(v * 100).toFixed(1)} cm`,
  },
  {
    key: 'copterMaxRpm',
    id: 'cf-copter-rpm',
    group: 'aero',
    label: 'Vòng tua Chong Chóng',
    min: 3500,
    max: 13000,
    step: 250,
    format: (v) => `${Math.round(v)} RPM`,
  },
  {
    key: 'wingAreaEachM2',
    id: 'cf-wing-area',
    group: 'aero',
    label: 'Diện tích mỗi Cánh 3D',
    min: 0.01,
    max: 0.065,
    step: 0.002,
    format: (v) => `${(v * 10000).toFixed(0)} cm²`,
  },
  {
    key: 'wingLiftScale',
    id: 'cf-wing-lift',
    group: 'aero',
    label: 'Hệ số nâng Cánh & Quạt',
    min: 0.6,
    max: 1.6,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}x`,
  },
  {
    key: 'parachuteRadiusM',
    id: 'cf-chute-r',
    group: 'aero',
    label: 'Bán kính Dù 12 Múi 3D',
    min: 0.28,
    max: 0.95,
    step: 0.02,
    format: (v) => `${(v * 100).toFixed(0)} cm`,
  },
  {
    key: 'parachuteCd',
    id: 'cf-chute-cd',
    group: 'aero',
    label: 'Hệ số cản Dù (C_d)',
    min: 0.7,
    max: 2.4,
    step: 0.05,
    format: (v) => v.toFixed(2),
  },
];

function renderForceSliderHtml(s: ForceSliderDef): string {
  const cur = getAccessoryPhysicsTuning()[s.key];
  return `
    <label class="cf-slider-item">
      <div class="cf-slider-head">
        <span>${s.label}</span>
        <output id="val-${s.id}" for="${s.id}">${s.format(cur)}</output>
      </div>
      <input id="${s.id}" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${cur}" />
    </label>`;
}

export const dynamicsHtml = `
  <section class="studio-subcard cf-card">
    <div class="cf-card-head">
      <div>
        <div class="studio-subcard-title" style="margin-bottom: 1px;">Cấu Thành Lực &amp; Vật Lý Nhân Vật (physics_core_3d)</div>
        <div id="cf-combo-subtitle" class="cf-subtitle">Đang đồng bộ tổ hợp lực thực theo khối lượng, ma sát &amp; gió 4 hướng</div>
      </div>
      <div class="cf-head-btns">
        <button id="btn-cf-test-combo" class="btn-mini-action" type="button" title="Chạy thử tổ hợp vật lý hiện tại ngay trên màn hình">Thử Lực</button>
        <button id="btn-cf-refill" class="btn-mini-action" type="button" title="Nạp đầy 100% nhiên liệu 250g và pin 4.5 Wh">Nạp Đầy</button>
        <button id="btn-cf-reset" class="btn-mini-action" type="button" title="Đặt lại toàn bộ thông số chuẩn physics_core_3d">Mặc định</button>
      </div>
    </div>

    <!-- Live Force Breakdown Readout (Newtons) -->
    <div id="cf-force-readout" class="cf-force-grid"></div>

    <!-- Quick Environment Presets -->
    <div class="cf-presets-row">
      ${FORCE_ENV_PRESETS.map((p) => `<button type="button" class="cf-pill-btn" data-cf-preset="${p.id}">${p.label}</button>`).join('')}
    </div>

    <!-- 4-Direction Screen Wind Compass (Trên = Bắc, Dưới = Nam, Phải = Đông, Trái = Tây) -->
    <div class="cf-subblock">
      <div class="cf-subblock-title">
        <span>Hướng Gió 3D Quanh Vịt (Trên: Nam · Dưới: Bắc · Phải: Tây · Trái: Đông)</span>
        <span id="cf-wind-live-badge" class="cf-wind-badge">Theo API</span>
      </div>
      <div class="cf-wind-pills">
        <button type="button" class="cf-pill-btn" data-cf-wind="auto">Theo Thời Tiết</button>
        <button type="button" class="cf-pill-btn" data-cf-wind="north">Bắc → Nam</button>
        <button type="button" class="cf-pill-btn" data-cf-wind="northeast">Đông Bắc → Tây Nam</button>
        <button type="button" class="cf-pill-btn" data-cf-wind="east">Đông → Tây</button>
        <button type="button" class="cf-pill-btn" data-cf-wind="south">Nam → Bắc</button>
        <button type="button" class="cf-pill-btn" data-cf-wind="west">Tây → Đông</button>
      </div>
    </div>

    <!-- Core Force Parameters -->
    <div class="cf-subblock">
      <div class="cf-subblock-title"><span>1. Trọng Lực, Khối Lượng, Ma Sát &amp; Gió</span></div>
      <div class="cf-slider-grid">
        ${FORCE_SLIDERS.filter((x) => x.group === 'core').map(renderForceSliderHtml).join('')}
      </div>
    </div>

    <!-- Propulsion & Aero Parameters (Directly scales 3D Wings / Copter / Parachute!) -->
    <div class="cf-subblock">
      <div class="cf-subblock-title"><span>2. Lực Đẩy Tên Lửa, Chong Chóng, Cánh &amp; Dù (Chuẩn physics_core_3d)</span></div>
      <div class="cf-slider-grid">
        ${FORCE_SLIDERS.filter((x) => x.group === 'aero').map(renderForceSliderHtml).join('')}
      </div>
    </div>

    <!-- 3. Real Physics Flight, Glide & Retro-Burn Landing Demos (physics_core_3d) -->
    <div class="cf-subblock">
      <div class="cf-subblock-title">
        <span>3. Mô Phỏng Bay, Lượn &amp; Hạ Cánh Chuẩn Vật Lý (0% Fake)</span>
        <span id="cf-pid-status-badge" class="cf-wind-badge">PID: BẬT</span>
      </div>
      <div class="cf-presets-row">
        <button type="button" class="cf-pill-btn" data-cf-mission="fly_to_window" title="Cất cánh bằng Rapier3D PID bay lên bám nóc cửa sổ đang mở; hết xăng/pin sẽ tự vẫy cánh hoặc bung dù">Bay Lên Cửa Sổ</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="free_roam_flight" title="Bay lượn tuần tra tự do khắp màn hình và giữa các cửa sổ; hết xăng/pin tự vẫy cánh hoặc bung dù hạ cánh">Bay Lượn Tự Do</button>
        <button type="button" class="cf-pill-btn" id="btn-cf-edge-slip" title="Mô phỏng trượt chân khỏi mép cửa sổ rồi tự động vẫy cánh hoặc mở dù 12 múi đáp êm">Trượt Mép Cửa Sổ</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="slow_random">Bay chậm · Tên lửa / Dừng</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="slow_copter">Bay chậm · Chong chóng / Dừng</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="test_4rockets_pid" title="2 Tên Lửa Chân + 2 Tên Lửa Lưng + PID giữ thăng bằng — thử kéo vịt lệch ra rồi thả để xem tự bay quay về!">Bay 4 Tên Lửa (PID)</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="test_copter_pid" title="Chong chóng đồng trục 2 tầng 8500 RPM + PID giữ thăng bằng — kéo lệch sẽ tự chỉnh quay về!">Bay Chong Chóng (PID)</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="glide_parachute" title="Phóng cao, rơi tự do rồi bung phồng liên tục Dù Hàng Không 12 múi lượn đáp">Thả Dù 12 Múi</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="glide_wings" title="Xòe Cánh Robot 85° đập 7.2Hz + lực nâng Prandtl C_L(α) lượn êm xuống sàn">Lượn Đập Cánh</button>
        <button type="button" class="cf-pill-btn" data-cf-mission="landing_retroburn" title="Tắt máy rơi tự do rồi tự tính quãng đường phanh đánh lửa đốt hãm sát đất">Hạ Cánh Đốt Hãm</button>
      </div>
    </div>

    <!-- 4. Đồng Bộ Lab Rapier3D (physics_core_3d) & Phát Clip Bay Thật 50Hz -->
    <div class="cf-subblock">
      <div class="cf-subblock-title">
        <span>4. Đồng Bộ Engine Rapier3D &amp; Clip Bay Thật (50 Hz)</span>
        <span id="cf-surface-badge" class="cf-wind-badge">Bề mặt: Taskbar</span>
      </div>
      <div id="cf-rapier-sync-status" class="cf-subtitle" style="margin-bottom: 6px;">
        [SYNC] Đang chờ đồng bộ hồ sơ hiệu chuẩn gió &amp; bay từ physics_core_3d
      </div>
      <div class="cf-presets-row" style="margin-bottom: 6px;">
        <button id="btn-cf-headless-cal" type="button" class="cf-pill-btn" title="Chạy quét gió Rapier3D trực tiếp trong Rust (không cần mở Bevy) và bơm ngay vào MuJoCo ONNX">Hiệu Chuẩn Rapier3D</button>
        <button id="btn-cf-open-lab" type="button" class="cf-pill-btn" title="Mở phòng Lab Bevy 3D kèm gió, phụ kiện và thông số hiện tại của vịt ngoài desktop">Mở Lab 3D (Đồng Bộ)</button>
        <button id="btn-cf-import-profile" type="button" class="cf-pill-btn" title="Đọc lại desktop_physics_profile.json mới nhất từ phòng Lab">Nạp Profile Lab</button>
      </div>
      <div style="display: flex; gap: 5px; align-items: center; flex-wrap: wrap;">
        <select id="select-cf-flight-clip" class="studio-input" style="flex: 1; min-width: 130px; font-size: 11px; background: rgba(15, 23, 42, 0.88); color: #f8fafc;">
          <option value="">-- Chọn clip bay thật (.duckflight.json) --</option>
        </select>
        <button id="btn-cf-clip-refresh" type="button" class="btn-mini-action">Quét</button>
        <button id="btn-cf-clip-play" type="button" class="btn-mini-action">Phát Clip</button>
        <button id="btn-cf-clip-stop" type="button" class="btn-mini-action">Dừng</button>
      </div>
    </div>

    <div class="cf-res-foot">
      <div style="display: flex; flex-direction: column; gap: 4px;">
        <label class="cf-check-row">
          <input id="chk-cf-native-rapier" type="checkbox" checked />
          <span>Native Rapier3D Flight Core (chạy đúng engine 14-DOF khi bay, 0% CPU lúc đi bộ)</span>
        </label>
        <label class="cf-check-row">
          <input id="chk-cf-flight" type="checkbox" checked />
          <span>Bay lên cửa sổ &amp; phản ứng thân/chân 14 khớp theo vật lý thật</span>
        </label>
        <label class="cf-check-row">
          <input id="chk-cf-pid" type="checkbox" checked />
          <span>PID Cân Bằng &amp; Tự Bay Quay Về Khi Kéo (Attitude + Position PID)</span>
        </label>
        <label class="cf-check-row">
          <input id="chk-cf-finite" type="checkbox" checked />
          <span>Tiêu hao nhiên liệu tên lửa (250g) &amp; pin LiPo cánh/quạt (4.5 Wh)</span>
        </label>
      </div>
      <span id="cf-res-status" class="cf-res-status">Xăng 100% · Pin 100%</span>
    </div>
  </section>

  <section class="studio-subcard dyn-card">
    <div class="studio-subcard-title">Đồ Thị Mô Phỏng Rơi &amp; Va Chạm Màn Hình</div>
    <div class="dyn-presets">${Object.entries(presets).map(([id, [label]]) =>
      `<button type="button" data-motion="${id}">${label}</button>`).join('')}</div>
    ${fields.map(([key, id, label, min, max, step]) => `
      <label class="slider-row">
        <span class="slider-label">${label}<output id="val-${id}" class="slider-val" for="slider-${id}"></output></span>
        <input id="slider-${id}" type="range" min="${min}" max="${max}" step="${step}" value="${defaults[key]}" aria-label="${label}" />
      </label>`).join('')}
    <div class="dyn-preview">
      <label class="slider-label">Thả từ 320 px
        <select id="dyn-gear" aria-label="Phụ kiện mô phỏng">
          <option value="free">Rơi tự do</option>
          <option value="pack">Tên lửa lưng</option>
          <option value="boots">Tên lửa chân</option>
          <option value="wings">Hạ cánh · Cánh robot</option>
          <option value="umbrella">Hạ cánh · Dù 12 múi</option>
          <option value="rotor">Chong chóng đồng trục</option>
          <option value="both">Cánh và chong chóng</option>
        </select>
      </label>
      <svg viewBox="0 0 300 76" aria-label="Độ cao theo thời gian" role="img">
        <path d="M3 8H297M3 39H297M3 70H297" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
        <path id="dyn-line" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
        <circle id="dyn-hit" r="3.5" cy="70" fill="currentColor"/>
      </svg>
      <div id="dyn-stats" class="slider-label"></div>
      <small id="dyn-tip"></small>
    </div>
  </section>`;

function display(key: keyof Dynamics, v: number) {
  if (key === 'gravity') return Math.round(v * HZ * HZ) + ' px/s²';
  if (key === 'bounceFactor' || key === 'drivePower') return Math.round(v * 100) + '%';
  return v.toFixed(2) + (key === 'bodyMass' ? '×' : '');
}

export function previewMotion(settings: Dynamics, mode: string) {
  const body = { posX: 0, posY: 0, velX: 0, velY: 0 };
  const drive = newDrive();
  const gear: Gear = {
    umbrella: mode === 'umbrella',
    pack: mode === 'pack',
    boots: mode === 'boots',
    wings: mode === 'wings' || mode === 'both',
    rotor: mode === 'rotor' || mode === 'both',
  };
  const samples = [0], dt = 1 / 120, floor = 320;
  let hit = 0, speed = 0, height = 0;
  for (let i = 1; i <= 1200; i++) {
    const { posY, velY } = body;
    if (mode === 'free') advanceFall(body, settings, dt);
    else advanceGlide(body, drive, gear, settings, 1, floor, dt);
    if (body.posY >= floor) {
      const c = floorContact(posY, velY, floor, dt, settings);
      if (!hit) {
        hit = mode === 'free' ? i * dt - c.remaining : i * dt;
        speed = (mode === 'free' ? c.impact : body.velY) * HZ;
      }
      samples.push(floor);
      if (mode !== 'free' || !c.rebound) break;
      body.posY = floor;
      body.velY = -c.rebound;
      advanceFall(body, settings, c.remaining);
    } else samples.push(body.posY);
    if (hit) height = Math.max(height, floor - body.posY);
  }
  const top = Math.min(0, ...samples);
  const line = samples
    .map((y, i) => (i ? 'L' : 'M') + (3 + (294 * i) / (samples.length - 1)).toFixed(1) + ' ' + (8 + (62 * (y - top)) / (floor - top)).toFixed(1))
    .join('');
  return { hit, speed, height, line, x: 3 + (294 * samples.indexOf(floor)) / (samples.length - 1) };
}

export function syncCharacterForcesUi(): void {
  const onWin = appState.attachedWindowHwnd !== null;
  const t = getAccessoryPhysicsTuning();
  const s = computeActivePhysicsSummary(onWin);
  const d = getLiveAccessoryDynamics();
  const wc = getWindCalibrationProfile();

  const sub = document.getElementById('cf-combo-subtitle');
  if (sub) {
    sub.textContent = `${s.comboLabel} · Tổng KL ${s.totalMassKg.toFixed(2)} kg · T/W ${s.twRatio.toFixed(2)}`;
  }

  const surfBadge = document.getElementById('cf-surface-badge');
  if (surfBadge) {
    surfBadge.textContent = onWin
      ? `Nóc cửa sổ: ${(appState.attachedWinTitle || 'Window').slice(0, 14)} (μ=${s.surfaceMu.toFixed(2)})`
      : `Mặt đất: Taskbar (μ=${s.surfaceMu.toFixed(2)})`;
  }

  const syncStatus = document.getElementById('cf-rapier-sync-status');
  if (syncStatus && !syncStatus.dataset.busy) {
    const threshold = (speed: number) => (speed * 3.6 / (WIND_PRESSURE_SPEED_FACTOR * t.windScale)).toFixed(1);
    syncStatus.textContent = appState.showWindStreams && t.windScale > 0
      ? `Ngưỡng tham khảo (km/h) · Trượt sàn ${threshold(wc.windSlipThresholdMpsDesktop)} · Cửa sổ ${threshold(wc.windSlipThresholdMpsWindow)} · Patin ${threshold(wc.windSlipThresholdMpsRoller)} · Chống lật ${threshold(wc.windTipThresholdMps)}`
      : 'Đã tắt lực gió trên desktop';
  }

  const chkNative = document.getElementById('chk-cf-native-rapier') as HTMLInputElement | null;
  if (chkNative) chkNative.checked = isNativeFlightCoreEnabled();

  const grid = document.getElementById('cf-force-readout');
  if (grid) {
    const fThrust = Math.hypot(d.forceThrustXN, d.forceThrustZN);
    const fWind = Math.hypot(d.forceWindXN, d.forceWindZN);
    grid.innerHTML = [
      `<div class="cf-force-cell"><span>Trọng lực Fg</span><strong>${s.weightN.toFixed(2)} N</strong></div>`,
      `<div class="cf-force-cell"><span>Lực nâng / đẩy</span><strong>${(d.forceLiftN + fThrust).toFixed(2)} N</strong></div>`,
      `<div class="cf-force-cell"><span>Lực gió</span><strong>${fWind.toFixed(2)} N</strong></div>`,
      `<div class="cf-force-cell"><span>Ma sát (C_rr ${s.surfaceCrr.toFixed(3)})</span><strong>${d.forceFrictionN.toFixed(2)} N</strong></div>`,
    ].join('');
  }

  const windBadge = document.getElementById('cf-wind-live-badge');
  if (windBadge) {
    const measured = appState.weatherSourceMode === 'custom' ? appState.weatherCustomWindKmh : appState.weatherWindKmh;
    const applied = appState.showWindStreams && t.windScale > 0
      ? `Lực gió ${DESKTOP_WIND_FORCE_FRACTION * 100}%` : 'Đã tắt lực gió';
    windBadge.textContent = `${s.wind.dirLabelVi} · ${measured.toFixed(1)} km/h · ${applied}`;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-cf-wind]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cfWind === t.windDirOverride);
  });

  for (const sl of FORCE_SLIDERS) {
    const val = t[sl.key];
    const inp = document.getElementById(sl.id) as HTMLInputElement | null;
    if (inp && document.activeElement !== inp) inp.value = String(val);
    const out = document.getElementById(`val-${sl.id}`);
    if (out) out.textContent = sl.format(val);
  }

  const chkFinite = document.getElementById('chk-cf-finite') as HTMLInputElement | null;
  if (chkFinite) chkFinite.checked = t.finiteResources;

  const flight = document.querySelector<HTMLInputElement>('#chk-cf-flight');
  if (flight) flight.checked = t.flightDynamics;
  const chkPid = document.getElementById('chk-cf-pid') as HTMLInputElement | null;
  if (chkPid) chkPid.checked = t.pidBalanceEnabled;

  const pidBadge = document.getElementById('cf-pid-status-badge');
  if (pidBadge) {
    pidBadge.textContent = d.pidHoldActive
      ? `PID Giữ Vị Trí (Δx ${d.pidErrX.toFixed(2)}m · Δy ${d.pidErrY.toFixed(2)}m)`
      : t.pidBalanceEnabled
        ? 'PID Cân Bằng: BẬT'
        : 'PID Cân Bằng: TẮT';
  }

  document.querySelectorAll<HTMLButtonElement>('[data-cf-mission]').forEach((btn) => {
    btn.classList.toggle('active', d.activeMission !== 'none' && btn.dataset.cfMission === d.activeMission);
  });

  const resStatus = document.getElementById('cf-res-status');
  if (resStatus) {
    resStatus.textContent = `Xăng ${Math.round(s.rocketFuelPct)}% (${Math.round(s.fuelMassKg * 1000)}g) · Pin ${Math.round(s.wingBatteryPct)}% (${s.batteryWh.toFixed(2)} Wh)`;
  }
}

export function syncDynamics(settings: Dynamics) {
  for (const [key, id, , min, max] of fields) {
    const value = (settings[key] = Number.isFinite(settings[key]) ? clamp(settings[key], min, max) : defaults[key]);
    const slider = document.querySelector<HTMLInputElement>('#slider-' + id);
    if (!slider) return;
    slider.value = String(value);
    slider.setAttribute('aria-valuetext', display(key, value));
    document.getElementById('val-' + id)!.textContent = display(key, value);
  }
  for (const [id, [, preset]] of Object.entries(presets)) {
    const active = fields.every(([key]) => Math.abs(settings[key] - preset[key]) < 0.0001);
    document.querySelector('[data-motion="' + id + '"]')?.setAttribute('aria-pressed', String(active));
  }
  const mode = document.querySelector<HTMLSelectElement>('#dyn-gear')!.value;
  const { hit, speed, height, line, x } = previewMotion(settings, mode);
  document.getElementById('dyn-line')!.setAttribute('d', line);
  document.getElementById('dyn-hit')!.setAttribute('cx', String(x));
  document.getElementById('dyn-stats')!.textContent = hit
    ? 'Chạm đất sau ' + hit.toFixed(2) + ' s · ' + Math.round(speed) + ' px/s' + (mode === 'free' ? ' · Nảy ' + Math.round(height) + ' px' : '')
    : 'Chưa chạm đất sau 10 s';
  document.getElementById('dyn-tip')!.textContent =
    mode === 'free'
      ? 'Hệ số nảy là phần vận tốc giữ lại sau va chạm. Công suất chỉ tác động khi bay.'
      : speed > 380
        ? 'Hạ cánh mạnh. Thử tăng công suất hoặc giảm khối lượng.'
        : 'Đồ thị độ cao theo thời gian. Chọn phụ kiện ở đây chỉ để xem thử.';
  syncCharacterForcesUi();
}

export function bindDynamics(settings: Dynamics, save: () => void) {
  for (const [key, id] of fields) {
    const input = document.querySelector<HTMLInputElement>('#slider-' + id)!;
    input.addEventListener('input', () => {
      settings[key] = input.valueAsNumber;
      if (key === 'gravity') {
        updateAccessoryPhysicsTuning({ gravityMps2: (input.valueAsNumber / 0.62) * 9.80665 });
      }
      syncDynamics(settings);
    });
    input.addEventListener('change', save);
  }
  for (const [id, [, preset]] of Object.entries(presets)) {
    document.querySelector('[data-motion="' + id + '"]')!.addEventListener('click', () => {
      Object.assign(settings, preset);
      updateAccessoryPhysicsTuning({ gravityMps2: (preset.gravity / 0.62) * 9.80665 });
      syncDynamics(settings);
      save();
    });
  }
  document.getElementById('dyn-gear')!.addEventListener('change', () => syncDynamics(settings));

  // Bind Character Force-Constituting Physics Controls (physics_core_3d)
  for (const sl of FORCE_SLIDERS) {
    const inp = document.getElementById(sl.id) as HTMLInputElement | null;
    if (!inp) continue;
    inp.addEventListener('input', () => {
      const val = inp.valueAsNumber;
      updateAccessoryPhysicsTuning({ [sl.key]: val } as Partial<AccessoryPhysicsTuning>);
      syncDynamics(settings);
    });
    inp.addEventListener('change', save);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-cf-wind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.cfWind as WindDirectionOverride | undefined;
      if (!dir) return;
      updateAccessoryPhysicsTuning({ windDirOverride: dir });
      syncCharacterForcesUi();
      save();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-cf-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = FORCE_ENV_PRESETS.find((p) => p.id === btn.dataset.cfPreset);
      if (!found) return;
      updateAccessoryPhysicsTuning(found.tuning);
      syncDynamics(settings);
      save();
    });
  });

  (document.getElementById('chk-cf-finite') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    updateAccessoryPhysicsTuning({ finiteResources: (e.target as HTMLInputElement).checked });
    syncCharacterForcesUi();
    save();
  });

  document.querySelector<HTMLInputElement>('#chk-cf-native-rapier')?.addEventListener('change', (e) => {
    setNativeFlightCoreEnabled((e.target as HTMLInputElement).checked);
    syncCharacterForcesUi();
  });

  document.querySelector<HTMLInputElement>('#chk-cf-flight')?.addEventListener('change', (e) => {
    updateAccessoryPhysicsTuning({ flightDynamics: (e.target as HTMLInputElement).checked });
  });
  (document.getElementById('chk-cf-pid') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    updateAccessoryPhysicsTuning({ pidBalanceEnabled: (e.target as HTMLInputElement).checked });
    syncCharacterForcesUi();
    save();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-cf-mission]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.cfMission as PhysicsFlightMissionId | undefined;
      if (!m) return;
      startPhysicsFlightMission(m);
      syncCharacterForcesUi();
    });
  });

  document.getElementById('btn-cf-edge-slip')?.addEventListener('click', () => {
    triggerWindowEdgeSlipTest();
    syncCharacterForcesUi();
  });

  const refreshFlightClipSelect = async () => {
    const sel = document.getElementById('select-cf-flight-clip') as HTMLSelectElement | null;
    if (!sel) return;
    const prev = sel.value;
    const clips = await listPhysicsFlightClips();
    const list = clips.length > 0 ? clips : getCachedFlightClips();
    sel.innerHTML =
      '<option value="">-- Chọn clip bay thật (.duckflight.json) --</option>' +
      list
        .map(
          (c) =>
            `<option value="${c.name}">${c.name} (${c.mode} · ${c.durationS.toFixed(1)}s · ${c.frameCount}f)</option>`
        )
        .join('');
    if (prev && list.some((c) => c.name === prev)) {
      sel.value = prev;
    } else if (list.length > 0) {
      sel.value = list[0].name;
    }
  };

  document.getElementById('btn-cf-headless-cal')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('cf-rapier-sync-status');
    if (statusEl) {
      statusEl.dataset.busy = '1';
      statusEl.textContent = '[RAPIER3D] Đang chạy quét gió & hiệu chuẩn vật lý headless...';
    }
    const res = await runHeadlessCalibrationFromDesktop();
    if (statusEl) {
      delete statusEl.dataset.busy;
      statusEl.textContent = res.message;
    }
    syncDynamics(settings);
    save();
  });

  document.getElementById('btn-cf-open-lab')?.addEventListener('click', () => {
    void launchRocketSim('microduck-jetpack');
  });

  document.getElementById('btn-cf-import-profile')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('cf-rapier-sync-status');
    const res = await syncPhysicsProfileFromSimBackend();
    if (statusEl) statusEl.textContent = res.message;
    await refreshFlightClipSelect();
    syncDynamics(settings);
    save();
  });

  document.getElementById('btn-cf-clip-refresh')?.addEventListener('click', () => {
    void refreshFlightClipSelect();
  });

  document.getElementById('btn-cf-clip-play')?.addEventListener('click', async () => {
    const sel = document.getElementById('select-cf-flight-clip') as HTMLSelectElement | null;
    const statusEl = document.getElementById('cf-rapier-sync-status');
    const name = sel?.value?.trim();
    if (!name) {
      if (statusEl) statusEl.textContent = '[FLIGHT CLIP] Chưa có clip nào — hãy ghi 50Hz trong phòng Lab 3D trước.';
      return;
    }
    const res = await playPhysicsFlightClip(name);
    if (statusEl) statusEl.textContent = res.message;
  });

  document.getElementById('btn-cf-clip-stop')?.addEventListener('click', () => {
    stopPhysicsFlightClip();
    const statusEl = document.getElementById('cf-rapier-sync-status');
    if (statusEl) statusEl.textContent = '[FLIGHT CLIP] Đã dừng phát clip bay.';
  });

  window.addEventListener('duck-flight-clips-updated', () => {
    void refreshFlightClipSelect();
    syncCharacterForcesUi();
  });
  void refreshFlightClipSelect();

  document.getElementById('btn-cf-refill')?.addEventListener('click', () => {
    refillAccessoryResources();
    syncCharacterForcesUi();
  });

  document.getElementById('btn-cf-reset')?.addEventListener('click', () => {
    resetAccessoryPhysicsTuning();
    refillAccessoryResources();
    Object.assign(settings, defaults);
    syncDynamics(settings);
    save();
  });

  document.getElementById('btn-cf-test-combo')?.addEventListener('click', () => {
    triggerAccessoryComboTest();
  });

  window.addEventListener('accessory-physics-telemetry', () => {
    const panel = document.getElementById('character-studio-panel');
    if (panel && panel.style.display !== 'none') {
      syncCharacterForcesUi();
    }
  });
  window.addEventListener('accessory-physics-tuning-changed', () => {
    syncCharacterForcesUi();
  });
  window.addEventListener('duck-accessory-changed', () => {
    syncCharacterForcesUi();
  });
  window.addEventListener('microduck-rollers-changed', () => {
    syncCharacterForcesUi();
  });

  syncDynamics(settings);
}
