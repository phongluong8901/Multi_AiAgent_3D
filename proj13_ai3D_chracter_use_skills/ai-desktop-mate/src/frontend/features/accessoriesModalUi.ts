import '../styles/accessories-modal.css';
import { appState } from '../../core/state';
import {
  ACCESSORY_CATALOG,
  WEAPON_TO_CLIP_MAP,
  clearAccessorySlot3D,
  equipAccessory3D,
  getAccessoryCatalogItem,
  isAccessoryEquipped,
  toggleAccessorySlot3D,
  triggerWeaponAction3D,
  type AccessoryType,
} from '../../characters/characterRig';
import { previewClip } from '../../core/animationBinder';
import { makeDialogDraggable } from '../dialogs/dragHelper';
import { startPhysicsFlightMission, triggerAccessoryComboTest } from '../../physics/physics';
import {
  computeActivePhysicsSummary,
  getAccessoryPhysicsTuning,
  refillAccessoryResources,
  resetAccessoryPhysicsTuning,
  updateAccessoryPhysicsTuning,
  type PhysicsFlightMissionId,
  type WindDirectionOverride,
} from '../../physics/accessoryPhysicsEngine';

export interface AccessoriesModalDeps {
  syncHitboxToRust: (immediate?: boolean) => void;
  onBeforeOpen?: () => void;
  onAccessoryChanged?: () => void;
}

export interface RandomAccessoryConfig {
  enabled: boolean;
  intervalSec: number;
  includeHead: boolean;
  includeBack: boolean;
  includeCostume: boolean;
  includeRollers: boolean;
  includeWeapon: boolean;
}

type WardrobeTab = 'all' | 'weapon' | 'head' | 'mobility' | 'costume';

const RANDOM_CFG_STORAGE_KEY = 'mate_random_accessory_cfg_v1';
const INTERVAL_OPTIONS: ReadonlyArray<{ sec: number; label: string }> = [
  { sec: 30, label: '30 giây' },
  { sec: 60, label: '1 phút' },
  { sec: 180, label: '3 phút' },
  { sec: 300, label: '5 phút' },
  { sec: 600, label: '10 phút' },
];

const DEFAULT_RANDOM_CFG: RandomAccessoryConfig = {
  enabled: false,
  intervalSec: 180,
  includeHead: true,
  includeBack: true,
  includeCostume: false,
  includeRollers: false,
  includeWeapon: true,
};

const ITEM_SUBTITLES: Partial<Record<AccessoryType, string>> = {
  mini_wings: 'Cánh Robot BDX 2 đốt chuẩn physics_core_3d (S=260 cm² · Airfoil NACA)',
  back_jetpack: 'Động cơ đẩy đôi sau lưng · Phóng lệch ngang cân bằng (5.2 N)',
  boot_thrusters: 'Phản lực Iron Man 2 bàn chân (17 N) · Chuẩn ONNX',
  weapon_ironman_gauntlet: 'Giáp tay Mark 85 đỏ-vàng · Phóng xung Repulsor',
  weapon_sword: 'Lưỡi ánh sáng Cyber phát sáng · Chém nghiêng 3D',
  weapon_web_shooter: 'Đôi ống phóng tơ 2 bên · Bắn tia tơ trắng',
  weapon_mjolnir: 'Búa thép Uru Asgard · 2 vòng sét xanh xoay',
  weapon_cap_shield: 'Khiên tròn Vibranium sao 5 cánh · Sườn trái',
  weapon_thanos_gauntlet: 'Găng vàng Vô Cực · Đủ 6 Viên Đá phát sáng',
  bamboo_copter: 'Chong Chóng Tre Đồng Trục 2 tầng (R=14.5 cm · 8500 RPM)',
  crown: 'Vương miện vàng nạm ngọc',
  cyber_visor: 'Kính neon cyberpunk phát sáng',
  headset: 'Tai nghe chụp tai LED cyan',
  halo: 'Vòng sáng lơ lửng trên đầu',
  sun_hat_glasses: 'Nón rơm đi nắng kèm kính râm',
  rain_umbrella: 'Dù Cứu Hộ 12 múi chuẩn physics_core_3d (R=58 cm · Cd=1.45)',
  winter_beanie: 'Mũ len đỏ giữ ấm mùa đông',
  captain_america: 'Mặt nạ A & khiên Vibranium',
  thor: 'Mũ cánh, áo choàng & búa Mjolnir',
  spiderman: 'Mặt nạ nhện & biểu tượng tơ',
  ironman: 'Giáp vàng đỏ & lò phản ứng Arc',
  santa_claus: 'Mũ, râu, tất đỏ & vịt Elf đi kèm',
};

const ITEM_SVGS: Partial<Record<AccessoryType, string>> = {
  mini_wings:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12L3 6l2 6-2 4 9-1z"></path><path d="M12 12l9-6-2 6 2 4-9-1z"></path><circle cx="12" cy="12" r="2"></circle></svg>',
  back_jetpack:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="5.5" height="11" rx="2.5"></rect><rect x="14.5" y="4" width="5.5" height="11" rx="2.5"></rect><line x1="9.5" y1="8.5" x2="14.5" y2="8.5"></line><path d="M5.5 15l1.25 5 1.25-5"></path><path d="M16 15l1.25 5 1.25-5"></path></svg>',
  boot_thrusters:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8l-1 8H9L8 4z"></path><path d="M9.5 12h5l1.5 3h-8l1.5-3z"></path><path d="M12 15v6"></path><path d="M9 17.5L12 21l3-3.5"></path></svg>',
  weapon_sword:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"></polyline><line x1="13" y1="19" x2="19" y2="13"></line><line x1="16" y1="16" x2="20" y2="20"></line><line x1="19" y1="21" x2="21" y2="19"></line></svg>',
  weapon_web_shooter:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8"></circle><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3L6.3 17.7"></path><circle cx="12" cy="12" r="3"></circle></svg>',
  weapon_mjolnir:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="7" rx="1.5"></rect><line x1="12" y1="11" x2="12" y2="21"></line><line x1="9.5" y1="21" x2="14.5" y2="21"></line></svg>',
  weapon_cap_shield:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5.2"></circle><polygon points="12 8.8 12.9 11 15.2 11.2 13.4 12.7 14 15 12 13.7 10 15 10.6 12.7 8.8 11.2 11.1 11 12 8.8" fill="currentColor" stroke="none"></polygon></svg>',
  weapon_ironman_gauntlet:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V5a1.2 1.2 0 0 1 2.4 0v5"></path><path d="M9.4 10V4.5a1.2 1.2 0 0 1 2.4 0V10"></path><path d="M11.8 10V5a1.2 1.2 0 0 1 2.4 0v5"></path><path d="M14.2 10.5V7a1.2 1.2 0 0 1 2.4 0v6.5a6 6 0 0 1-6 6h-1a4.5 4.5 0 0 1-4.5-4.5v-3.5a1.2 1.2 0 0 1 2-1"></path><circle cx="11.5" cy="14.5" r="1.8" fill="currentColor"></circle></svg>',
  weapon_thanos_gauntlet:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="7" width="12" height="10" rx="2.5"></rect><path d="M8 17v3h8v-3"></path><circle cx="8.5" cy="9.5" r="0.9" fill="currentColor"></circle><circle cx="10.8" cy="9.5" r="0.9" fill="currentColor"></circle><circle cx="13.2" cy="9.5" r="0.9" fill="currentColor"></circle><circle cx="15.5" cy="9.5" r="0.9" fill="currentColor"></circle><circle cx="12" cy="13.5" r="1.5" fill="currentColor"></circle></svg>',
  bamboo_copter:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="7" x2="21" y2="7"></line><line x1="12" y1="7" x2="12" y2="16"></line><path d="M7 19a5 5 0 0 1 10 0Z"></path></svg>',
  crown:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10z"></path></svg>',
  cyber_visor:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="8" width="19" height="8" rx="3"></rect><line x1="6" y1="12" x2="18" y2="12"></line></svg>',
  headset:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13a8 8 0 0 1 16 0"></path><rect x="2.5" y="12" width="4" height="7" rx="1.5"></rect><rect x="17.5" y="12" width="4" height="7" rx="1.5"></rect></svg>',
  halo:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><ellipse cx="12" cy="11" rx="8.5" ry="3.5"></ellipse></svg>',
  sun_hat_glasses:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15h20"></path><path d="M6 15a6 6 0 0 1 12 0"></path></svg>',
  rain_umbrella:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12a10 10 0 0 0-20 0Z"></path><path d="M12 12v7a2 2 0 0 1-4 0"></path></svg>',
  winter_beanie:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"></circle><path d="M5 17a7 7 0 0 1 14 0"></path><rect x="4" y="16" width="16" height="4" rx="1.5"></rect></svg>',
  captain_america:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5"></circle><circle cx="12" cy="12" r="1.5" fill="currentColor"></circle></svg>',
  thor:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="7" rx="1.5"></rect><line x1="12" y1="11" x2="12" y2="21"></line></svg>',
  spiderman:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8"></circle><path d="M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11"></path></svg>',
  ironman:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 8 18 19 12 21 6 19 4 8 12 3"></polygon><circle cx="12" cy="12" r="2.5"></circle></svg>',
  santa_claus:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17L12 4l6 9"></path><circle cx="19" cy="14" r="2"></circle><rect x="4" y="16.5" width="14" height="3.5" rx="1.5"></rect></svg>',
};

const ROLLER_SVG =
  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4.5h5.2v4.8c0 1.4.8 2.4 2.4 2.7l2.6.5c1.1.2 1.8 1.1 1.8 2.2v1.3H7.2a1.2 1.2 0 0 1-1.2-1.2V6.5A2 2 0 0 1 8 4.5z"></path><circle cx="9.2" cy="19.2" r="2"></circle><circle cx="17.0" cy="19.2" r="2"></circle></svg>';

let initialized = false;
let isOpen = false;
let activeTab: WardrobeTab = 'all';
let randomCfgExpanded = false;
let physTunerExpanded = false;
let depsRef: AccessoriesModalDeps | null = null;
let randomCfg: RandomAccessoryConfig = { ...DEFAULT_RANDOM_CFG };
let nextRandomAtMs = 0;
let randomTickTimer: number | null = null;

function loadRandomCfg(): RandomAccessoryConfig {
  try {
    const raw = localStorage.getItem(RANDOM_CFG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RANDOM_CFG };
    const parsed = JSON.parse(raw) as Partial<RandomAccessoryConfig>;
    const validIntervals = new Set(INTERVAL_OPTIONS.map((x) => x.sec));
    return {
      enabled: Boolean(parsed.enabled),
      intervalSec:
        typeof parsed.intervalSec === 'number' && validIntervals.has(parsed.intervalSec)
          ? parsed.intervalSec
          : DEFAULT_RANDOM_CFG.intervalSec,
      includeHead: parsed.includeHead !== false,
      includeBack: parsed.includeBack !== false,
      includeCostume: Boolean(parsed.includeCostume),
      includeRollers: Boolean(parsed.includeRollers),
      includeWeapon: parsed.includeWeapon !== false,
    };
  } catch {
    return { ...DEFAULT_RANDOM_CFG };
  }
}

function saveRandomCfg(cfg: RandomAccessoryConfig): void {
  randomCfg = { ...cfg };
  try {
    localStorage.setItem(RANDOM_CFG_STORAGE_KEY, JSON.stringify(randomCfg));
  } catch {
    // ignore storage quota errors
  }
}

export function getRandomAccessoryConfig(): RandomAccessoryConfig {
  return { ...randomCfg };
}

export function isRandomAccessoryModeEnabled(): boolean {
  return randomCfg.enabled;
}

const MODAL_HTML = `
  <div id="accessories-studio-modal" class="glass-panel" style="display: none;" role="dialog" aria-label="Tủ Phụ Kiện 3D, Bánh Xe Patin &amp; Random">
    <div class="acc-header">
      <div class="acc-title-wrap">
        <span class="acc-title-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 5a2 2 0 1 0-2-2"></path>
            <path d="M12 5v2.2"></path>
            <path d="M12 7.2 3.6 13a1.7 1.7 0 0 0 1 3.1h14.8a1.7 1.7 0 0 0 1-3.1L12 7.2Z"></path>
            <path d="M7.5 19.5h9"></path>
          </svg>
        </span>
        <div class="acc-title-text">
          <span class="acc-title-main">Tủ Phụ Kiện 3D</span>
          <span id="acc-modal-active-badge" class="acc-title-sub">Chưa đeo phụ kiện nào</span>
        </div>
      </div>
      <div class="acc-header-actions">
        <button id="btn-acc-test-weapon" class="acc-shuffle-hdr-btn" type="button" style="display: none; border-color: rgba(192, 132, 252, 0.6); background: rgba(168, 85, 247, 0.2); color: #f3e8ff;" title="Kích hoạt hiệu ứng chiến đấu của Vũ Khí đang trang bị">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
          </svg>
          <span>Thử Vũ Khí</span>
        </button>
        <button id="btn-acc-test-flight" class="acc-shuffle-hdr-btn" type="button" style="display: none; border-color: rgba(251, 191, 36, 0.55); background: rgba(245, 158, 11, 0.16); color: #fde68a;" title="Cất cánh bay thử Tên Lửa Chân / Chong Chóng Tre ngay">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"></path>
            <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"></path>
          </svg>
          <span>Bay thử</span>
        </button>
        <button id="btn-acc-shuffle-now" class="acc-shuffle-hdr-btn" type="button" title="Phối ngẫu nhiên phụ kiện ngay lập tức theo cấu hình đã chọn">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="16 3 21 3 21 8"></polyline>
            <line x1="4" y1="20" x2="21" y2="3"></line>
            <polyline points="21 16 21 21 16 21"></polyline>
            <line x1="15" y1="15" x2="21" y2="21"></line>
            <line x1="4" y1="4" x2="9" y2="9"></line>
          </svg>
          <span>Phối Ngay</span>
        </button>
        <button id="btn-close-accessories-modal" class="icon-btn-tiny" type="button" title="Đóng Tủ Phụ Kiện (Esc)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>

    <div class="acc-top-panel">
      <!-- 4-Slot Active Loadout -->
      <div class="acc-slots-summary">
        <button id="acc-slot-head-btn" class="acc-slot-chip" type="button" title="Bấm để tháo phụ kiện Đầu">
          <span class="acc-slot-icon" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10z"></path></svg>
          </span>
          <span class="acc-slot-info">
            <span class="acc-slot-k">Đầu</span>
            <span id="acc-slot-head-val" class="acc-slot-v">Trống</span>
          </span>
        </button>
        <button id="acc-slot-back-btn" class="acc-slot-chip" type="button" title="Bấm để tháo phụ kiện Lưng">
          <span class="acc-slot-icon" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12L3 6l2 6-2 4 9-1z"></path><path d="M12 12l9-6-2 6 2 4-9-1z"></path></svg>
          </span>
          <span class="acc-slot-info">
            <span class="acc-slot-k">Lưng</span>
            <span id="acc-slot-back-val" class="acc-slot-v">Trống</span>
          </span>
        </button>
        <button id="acc-slot-feet-btn" class="acc-slot-chip" type="button" title="Bấm để tháo Tên Lửa Chân hoặc bật / tắt Bánh Xe Patin">
          <span class="acc-slot-icon" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="18" r="2.2"></circle><circle cx="17" cy="18" r="2.2"></circle><path d="M6 14h13"></path></svg>
          </span>
          <span class="acc-slot-info">
            <span class="acc-slot-k">Chân</span>
            <span id="acc-slot-feet-val" class="acc-slot-v">Phẳng</span>
          </span>
        </button>
        <button id="acc-slot-weapon-btn" class="acc-slot-chip" type="button" title="Bấm để cất Vũ Khí đang cầm">
          <span class="acc-slot-icon" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"></polyline><line x1="13" y1="19" x2="19" y2="13"></line><line x1="16" y1="16" x2="20" y2="20"></line></svg>
          </span>
          <span class="acc-slot-info">
            <span class="acc-slot-k">Vũ khí</span>
            <span id="acc-slot-weapon-val" class="acc-slot-v">Trống</span>
          </span>
        </button>
      </div>

      <!-- Composable Rigid-Body Physics Telemetry & Tuner (physics_core_3d) -->
      <div id="acc-physics-card" class="acc-physics-card">
        <div class="acc-phys-top">
          <div class="acc-phys-title-wrap">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"></circle>
              <path d="M12 7v5l3 2"></path>
            </svg>
            <div class="acc-phys-head-text">
              <div id="acc-phys-combo-name" class="acc-phys-combo-name">ONNX Nguyên Bản</div>
              <div id="acc-phys-combo-desc" class="acc-phys-combo-desc">Không đeo thiết bị bay/trượt · Giữ nguyên 100% policy MuJoCo ONNX</div>
            </div>
          </div>
          <div class="acc-phys-actions">
            <button id="btn-acc-phys-refill" class="acc-cfg-pill" type="button" title="Nạp đầy 100% nhiên liệu tên lửa (250g) và pin cánh/chong chóng (4.5 Wh)">Nạp Đầy</button>
            <button id="btn-acc-phys-tuner-toggle" class="acc-cfg-pill" type="button" title="Mở bộ tinh chỉnh khối lượng, ma sát, gió 4 hướng và lực đẩy">Vật Lý</button>
          </div>
        </div>

        <div id="acc-phys-metrics" class="acc-phys-metrics"></div>

        <div class="acc-phys-bars">
          <div class="acc-phys-bar-item">
            <div class="acc-phys-bar-lbl">
              <span>Nhiên Liệu Tên Lửa</span>
              <span id="acc-phys-fuel-txt">100% · 250g</span>
            </div>
            <div class="acc-phys-bar-track">
              <div id="acc-phys-fuel-fill" class="acc-phys-bar-fill is-fuel" style="width: 100%;"></div>
            </div>
          </div>
          <div class="acc-phys-bar-item">
            <div class="acc-phys-bar-lbl">
              <span>Pin Cánh / Chong Chóng</span>
              <span id="acc-phys-bat-txt">100% · 4.5 Wh</span>
            </div>
            <div class="acc-phys-bar-track">
              <div id="acc-phys-bat-fill" class="acc-phys-bar-fill is-bat" style="width: 100%;"></div>
            </div>
          </div>
        </div>

        <div id="acc-phys-tuner-body" class="acc-phys-tuner-body" style="display: none;">
          <div class="acc-random-row">
            <span class="acc-random-row-lbl">Hướng Gió (4 hướng):</span>
            <div class="acc-pill-group">
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="auto">Theo Thời Tiết</button>
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="north">Bắc → Nam</button>
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="northeast">Đông Bắc → Tây Nam</button>
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="east">Đông → Tây</button>
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="south">Nam → Bắc</button>
              <button type="button" class="acc-cfg-pill" data-phys-wind-dir="west">Tây → Đông</button>
            </div>
          </div>

          <div class="acc-phys-slider-grid">
            <label class="acc-phys-slider-item">
              <div class="acc-phys-slider-head">
                <span>Lực đẩy Tên Lửa Lưng</span>
                <span id="val-phys-backjet">1.00x</span>
              </div>
              <input id="rng-phys-backjet" type="range" min="0.4" max="1.6" step="0.05" value="1.0" />
            </label>
            <label class="acc-phys-slider-item">
              <div class="acc-phys-slider-head">
                <span>Lực nâng Cánh / Quạt</span>
                <span id="val-phys-winglift">1.00x</span>
              </div>
              <input id="rng-phys-winglift" type="range" min="0.6" max="1.5" step="0.05" value="1.0" />
            </label>
            <label class="acc-phys-slider-item">
              <div class="acc-phys-slider-head">
                <span>Ma sát Máy tính (C_rr)</span>
                <span id="val-phys-desktop-crr">0.010</span>
              </div>
              <input id="rng-phys-desktop-crr" type="range" min="0.004" max="0.06" step="0.002" value="0.01" />
            </label>
            <label class="acc-phys-slider-item">
              <div class="acc-phys-slider-head">
                <span>Ma sát Cửa sổ (C_rr)</span>
                <span id="val-phys-window-crr">0.055</span>
              </div>
              <input id="rng-phys-window-crr" type="range" min="0.03" max="0.18" step="0.005" value="0.055" />
            </label>
            <label class="acc-phys-slider-item">
              <div class="acc-phys-slider-head">
                <span>Hệ số Gió Thời Tiết</span>
                <span id="val-phys-windscale">1.00x</span>
              </div>
              <input id="rng-phys-windscale" type="range" min="0" max="2.0" step="0.1" value="1.0" />
            </label>
          </div>

          <div class="acc-random-row">
            <span class="acc-random-row-lbl">Thử Bay / Lượn (Vật Lý):</span>
            <div class="acc-pill-group">
              <button type="button" class="acc-cfg-pill" data-acc-mission="slow_random">Bay chậm · Tên lửa / Dừng</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="slow_copter">Bay chậm · Chong chóng / Dừng</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="test_4rockets_pid">Bay 4 Tên Lửa (PID)</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="test_copter_pid">Bay Chong Chóng</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="glide_parachute">Thả Dù 12 Múi</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="glide_wings">Lượn Đập Cánh</button>
              <button type="button" class="acc-cfg-pill" data-acc-mission="landing_retroburn">Đốt Hãm Hạ Cánh</button>
            </div>
          </div>

          <div class="acc-phys-tuner-foot">
            <div style="display: flex; flex-direction: column; gap: 3px;">
              <label class="acc-phys-check">
                <input id="chk-phys-pid" type="checkbox" checked />
                <span>PID Cân Bằng &amp; Tự Bay Về Khi Kéo</span>
              </label>
              <label class="acc-phys-check">
                <input id="chk-phys-finite" type="checkbox" checked />
                <span>Tiêu hao nhiên liệu tên lửa &amp; pin cánh (tự hồi khi nghỉ trên sàn)</span>
              </label>
            </div>
            <button id="btn-acc-phys-reset" class="acc-cfg-pill" type="button">Mặc định</button>
          </div>
        </div>
      </div>

      <!-- Configurable Auto-Random Outfit Mode -->
      <div id="acc-random-card" class="acc-random-card">
        <div class="acc-random-top">
          <div class="acc-random-label-wrap">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="16 3 21 3 21 8"></polyline>
              <line x1="4" y1="20" x2="21" y2="3"></line>
              <polyline points="21 16 21 21 16 21"></polyline>
              <line x1="15" y1="15" x2="21" y2="21"></line>
            </svg>
            <div>
              <div class="acc-random-title">Chế Độ Random Đeo Đồ Tự Động</div>
              <div id="acc-random-status" class="acc-random-status">Đang tắt · Giữ nguyên đồ bạn chọn thủ công</div>
            </div>
          </div>
          <div class="acc-random-controls">
            <button id="btn-acc-random-cfg-toggle" class="acc-cfg-pill" type="button" title="Mở cấu hình chu kỳ &amp; phạm vi random">Cấu hình</button>
            <button id="acc-random-switch" class="acc-switch" type="button" role="switch" aria-checked="false" aria-label="Bật hoặc tắt chế độ random đeo đồ"></button>
          </div>
        </div>
        <div id="acc-random-config-body" class="acc-random-config-body" style="display: none;">
          <div class="acc-random-row">
            <span class="acc-random-row-lbl">Chu kỳ tự đổi:</span>
            <div id="acc-random-intervals" class="acc-pill-group"></div>
          </div>
          <div class="acc-random-row">
            <span class="acc-random-row-lbl">Phạm vi random:</span>
            <div class="acc-pill-group">
              <button type="button" class="acc-cfg-pill" data-rnd-scope="includeHead">Đầu</button>
              <button type="button" class="acc-cfg-pill" data-rnd-scope="includeBack">Lưng (Cánh / Tên Lửa)</button>
              <button type="button" class="acc-cfg-pill" data-rnd-scope="includeWeapon">Vũ Khí 3D</button>
              <button type="button" class="acc-cfg-pill" data-rnd-scope="includeCostume">Bộ Siêu Anh Hùng</button>
              <button type="button" class="acc-cfg-pill" data-rnd-scope="includeRollers">Chân (Patin / Tên Lửa)</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Category Tabs -->
      <div id="acc-tabs" class="acc-tabs" role="tablist">
        <button type="button" class="acc-tab-btn active" data-acc-tab="all">Tất cả</button>
        <button type="button" class="acc-tab-btn" data-acc-tab="weapon">Vũ khí</button>
        <button type="button" class="acc-tab-btn" data-acc-tab="mobility">Di chuyển</button>
        <button type="button" class="acc-tab-btn" data-acc-tab="head">Đầu</button>
        <button type="button" class="acc-tab-btn" data-acc-tab="costume">Trang phục</button>
      </div>
    </div>

    <div class="acc-body">
      <div id="acc-sec-weapon" class="acc-section">
        <div class="acc-section-head">
          <span class="acc-section-title">Vũ Khí 3D (Găng Iron Man · Kiếm · Tơ Nhện · Búa Thor · Khiên · Thanos)</span>
        </div>
        <div id="acc-modal-weapon-grid" class="acc-grid"></div>
      </div>

      <div id="acc-sec-mobility" class="acc-section">
        <div class="acc-section-head">
          <span class="acc-section-title">Thiết bị di chuyển</span>
        </div>
        <div id="acc-modal-mobility-grid" class="acc-grid"></div>
      </div>

      <div id="acc-sec-head" class="acc-section">
        <div class="acc-section-head">
          <span class="acc-section-title">Phụ Kiện Đầu (Mũ · Kính)</span>
        </div>
        <div id="acc-modal-head-grid" class="acc-grid"></div>
      </div>

      <div id="acc-sec-costume" class="acc-section">
        <div class="acc-section-head">
          <span class="acc-section-title">Bộ Trang Phục Siêu Anh Hùng &amp; Lễ Hội</span>
        </div>
        <div id="acc-modal-costume-grid" class="acc-grid"></div>
      </div>
    </div>

    <div class="acc-footer">
      <span id="acc-footer-count">Bấm vào từng thẻ để bật hoặc tắt thủ công</span>
      <div class="acc-footer-actions">
        <button id="btn-acc-modal-clear-all" class="btn-mini-action" type="button">Tháo Tất Cả</button>
      </div>
    </div>
  </div>
`;

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function formatCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${String(s).padStart(2, '0')}s` : `${s}s`;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function triggerRandomOutfitCombo(announce = true): void {
  const cfg = randomCfg;
  const wantCostume =
    cfg.includeCostume && (Math.random() < 0.35 || (!cfg.includeHead && !cfg.includeBack));

  if (wantCostume) {
    const costumes = ACCESSORY_CATALOG.filter((x) => x.slot === 'costume').map((x) => x.id);
    const chosen = pickRandom(costumes);
    equipAccessory3D(chosen, announce);
  } else {
    if (appState.activeCostume !== 'none' && cfg.includeHead) {
      clearAccessorySlot3D('costume', false);
    }
    if (cfg.includeHead) {
      const heads = ACCESSORY_CATALOG.filter((x) => x.slot === 'head').map((x) => x.id);
      const pool = heads.filter((id) => id !== appState.activeHeadAccessory);
      const chosenHead = pickRandom(pool.length > 0 ? pool : heads);
      equipAccessory3D(chosenHead, announce);
    }
  }

  if (cfg.includeBack) {
    // 70% cơ hội đeo phụ kiện Lưng (Cánh Robot Cam hoặc Tên Lửa Đẩy Lưng), 30% tháo gọn
    const backs = ACCESSORY_CATALOG.filter((x) => x.slot === 'back').map((x) => x.id);
    if (Math.random() < 0.7 && backs.length > 0) {
      const pool = backs.filter((id) => id !== appState.activeBackAccessory);
      equipAccessory3D(pickRandom(pool.length > 0 ? pool : backs), false);
    } else if (appState.activeBackAccessory !== 'none') {
      clearAccessorySlot3D('back', false);
    }
  }

  if (cfg.includeRollers) {
    const r = Math.random();
    if (r < 0.36) {
      // Đeo Tên Lửa Chân Iron Man
      equipAccessory3D('boot_thrusters', false);
    } else if (r < 0.72) {
      // Bật Bánh Xe Patin
      if (appState.activeFeetAccessory !== 'none') clearAccessorySlot3D('feet', false);
      if (!appState.microduckRollersMode) {
        const rollerBtn = document.querySelector<HTMLButtonElement>('[data-rl-toggle-rollers="acc-card"]');
        rollerBtn?.click();
      }
    } else {
      // Chân phẳng
      if (appState.activeFeetAccessory !== 'none') clearAccessorySlot3D('feet', false);
      if (appState.microduckRollersMode) {
        const rollerBtn = document.querySelector<HTMLButtonElement>('[data-rl-toggle-rollers="acc-card"]');
        rollerBtn?.click();
      }
    }
  }

  if (cfg.includeWeapon) {
    const weapons = ACCESSORY_CATALOG.filter((x) => x.slot === 'weapon').map((x) => x.id);
    if (Math.random() < 0.78 && weapons.length > 0) {
      const pool = weapons.filter((id) => id !== appState.activeWeaponAccessory);
      equipAccessory3D(pickRandom(pool.length > 0 ? pool : weapons), false);
    } else if (appState.activeWeaponAccessory !== 'none') {
      clearAccessorySlot3D('weapon', false);
    }
  }

  if (randomCfg.enabled) {
    nextRandomAtMs = Date.now() + randomCfg.intervalSec * 1000;
  }
  syncAccessoriesModalUi();
  depsRef?.onAccessoryChanged?.();
}

function updateRandomStatusLine(): void {
  const card = $('acc-random-card');
  const sw = $('acc-random-switch');
  const st = $('acc-random-status');
  const body = $('acc-random-config-body');
  const cfgBtn = $('btn-acc-random-cfg-toggle');

  if (card) card.classList.toggle('is-enabled', randomCfg.enabled);
  if (sw) sw.setAttribute('aria-checked', String(randomCfg.enabled));
  if (body) body.style.display = randomCfgExpanded || randomCfg.enabled ? 'flex' : 'none';
  if (cfgBtn) cfgBtn.classList.toggle('active', randomCfgExpanded || randomCfg.enabled);

  if (st) {
    if (!randomCfg.enabled) {
      st.textContent = 'Đang tắt · Giữ nguyên đồ bạn chọn thủ công';
    } else {
      const left = Math.max(0, nextRandomAtMs - Date.now());
      const scopes: string[] = [];
      if (randomCfg.includeHead) scopes.push('Đầu');
      if (randomCfg.includeBack) scopes.push('Lưng');
      if (randomCfg.includeWeapon) scopes.push('Vũ khí');
      if (randomCfg.includeCostume) scopes.push('Bộ đồ');
      if (randomCfg.includeRollers) scopes.push('Chân');
      const scopeTxt = scopes.length > 0 ? scopes.join(' + ') : 'Chưa chọn slot';
      st.textContent = `Đang bật (${scopeTxt}) · Đổi sau ${formatCountdown(left)}`;
    }
  }

  document.querySelectorAll<HTMLButtonElement>('#acc-random-intervals [data-rnd-sec]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.rndSec) === randomCfg.intervalSec);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-rnd-scope]').forEach((b) => {
    const key = b.dataset.rndScope as keyof Pick<
      RandomAccessoryConfig,
      'includeHead' | 'includeBack' | 'includeCostume' | 'includeRollers' | 'includeWeapon'
    >;
    if (key) b.classList.toggle('active', Boolean(randomCfg[key]));
  });
}

function ensureRandomScheduler(): void {
  if (randomTickTimer !== null) return;
  randomTickTimer = window.setInterval(() => {
    if (!randomCfg.enabled) return;
    const now = Date.now();
    if (nextRandomAtMs <= 0) {
      nextRandomAtMs = now + randomCfg.intervalSec * 1000;
    }
    if (now >= nextRandomAtMs) {
      const busy =
        appState.state === 'DRAGGING' ||
        appState.state === 'PARACHUTING' ||
        appState.state === 'FLYING_ROCKET' ||
        appState.state === 'SWIMMING' ||
        appState.state === 'AIR_SWIMMING';
      if (!busy) {
        triggerRandomOutfitCombo(false);
      } else {
        nextRandomAtMs = now + 8000;
      }
    }
    if (isOpen) {
      updateRandomStatusLine();
    }
  }, 1000);
}

function syncPhysicsCardUi(): void {
  const s = computeActivePhysicsSummary();
  const t = getAccessoryPhysicsTuning();

  const nameEl = $('acc-phys-combo-name');
  if (nameEl) nameEl.textContent = s.comboLabel;

  const descEl = $('acc-phys-combo-desc');
  if (descEl) descEl.textContent = s.comboDesc;

  const metricsEl = $('acc-phys-metrics');
  if (metricsEl) {
    const twCls = s.twRatio >= 1.0 ? 'is-good' : s.twRatio > 0.35 ? 'is-warn' : '';
    const chips: string[] = [
      `<span class="acc-phys-chip" title="Tổng khối lượng: Khung Vịt (0.737 kg) + Phụ kiện + Nhiên liệu">KL: <strong>${s.totalMassKg.toFixed(2)} kg</strong></span>`,
      `<span class="acc-phys-chip ${twCls}" title="Tỷ lệ Lực nâng-đẩy / Trọng lượng (T/W >= 1.0: cất cánh thẳng đứng)">T/W: <strong>${s.twRatio.toFixed(2)}</strong></span>`,
      `<span class="acc-phys-chip" title="Hệ số ma sát lăn bề mặt hiện tại (${s.surfaceLabel})">${s.surfaceLabel}: <strong>${s.surfaceCrr.toFixed(3)}</strong></span>`,
      `<span class="acc-phys-chip" title="Gió thời tiết 4 hướng (hệ số ${t.windScale.toFixed(1)}x)">Gió ${s.wind.dirLabelVi.split(' ')[0]}: <strong>${Math.round(s.wind.windKmh)} km/h</strong></span>`,
    ];
    if (s.hasRocket) {
      chips.push(
        `<span class="acc-phys-chip" title="Tsiolkovsky Delta-V còn lại (Isp = 140s)">Δv: <strong>${s.deltaVRemainingMps.toFixed(0)} m/s</strong></span>`
      );
    }
    metricsEl.innerHTML = chips.join('');
  }

  const fuelPct = Math.round(s.rocketFuelPct);
  const batPct = Math.round(s.wingBatteryPct);
  const fuelTxt = $('acc-phys-fuel-txt');
  if (fuelTxt) {
    fuelTxt.textContent = `${fuelPct}% · ${Math.round(s.fuelMassKg * 1000)}g`;
  }
  const fuelFill = $('acc-phys-fuel-fill') as HTMLElement | null;
  if (fuelFill) {
    fuelFill.style.width = `${Math.max(0, Math.min(100, fuelPct))}%`;
    fuelFill.classList.toggle('is-low', fuelPct < 20);
  }

  const batTxt = $('acc-phys-bat-txt');
  if (batTxt) {
    batTxt.textContent = `${batPct}% · ${s.batteryWh.toFixed(2)} Wh`;
  }
  const batFill = $('acc-phys-bat-fill') as HTMLElement | null;
  if (batFill) {
    batFill.style.width = `${Math.max(0, Math.min(100, batPct))}%`;
    batFill.classList.toggle('is-low', batPct < 20);
  }

  const tunerBody = $('acc-phys-tuner-body');
  if (tunerBody) {
    tunerBody.style.display = physTunerExpanded ? 'flex' : 'none';
  }
  $('btn-acc-phys-tuner-toggle')?.classList.toggle('active', physTunerExpanded);

  document.querySelectorAll<HTMLButtonElement>('[data-phys-wind-dir]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.physWindDir === t.windDirOverride);
  });

  const setRng = (id: string, valId: string, val: number, fmt: string) => {
    const inp = $(id) as HTMLInputElement | null;
    if (inp && document.activeElement !== inp) inp.value = String(val);
    const out = $(valId);
    if (out) out.textContent = fmt;
  };
  setRng('rng-phys-backjet', 'val-phys-backjet', t.backJetpackScale, `${t.backJetpackScale.toFixed(2)}x`);
  setRng('rng-phys-winglift', 'val-phys-winglift', t.wingLiftScale, `${t.wingLiftScale.toFixed(2)}x`);
  setRng('rng-phys-desktop-crr', 'val-phys-desktop-crr', t.desktopCrr, t.desktopCrr.toFixed(3));
  setRng('rng-phys-window-crr', 'val-phys-window-crr', t.windowCrr, t.windowCrr.toFixed(3));
  setRng('rng-phys-windscale', 'val-phys-windscale', t.windScale, `${t.windScale.toFixed(2)}x`);

  const chkFinite = $('chk-phys-finite') as HTMLInputElement | null;
  if (chkFinite) chkFinite.checked = t.finiteResources;
  const chkPid = $('chk-phys-pid') as HTMLInputElement | null;
  if (chkPid) chkPid.checked = t.pidBalanceEnabled;
}

function applyTabVisibility(): void {
  const secWeapon = $('acc-sec-weapon');
  const secMob = $('acc-sec-mobility');
  const secHead = $('acc-sec-head');
  const secCostume = $('acc-sec-costume');
  if (secWeapon) secWeapon.style.display = activeTab === 'all' || activeTab === 'weapon' ? 'flex' : 'none';
  if (secMob) secMob.style.display = activeTab === 'all' || activeTab === 'mobility' ? 'flex' : 'none';
  if (secHead) secHead.style.display = activeTab === 'all' || activeTab === 'head' ? 'flex' : 'none';
  if (secCostume) {
    secCostume.style.display = activeTab === 'all' || activeTab === 'costume' ? 'flex' : 'none';
  }
  document.querySelectorAll<HTMLButtonElement>('#acc-tabs [data-acc-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.accTab === activeTab);
  });
}

export function syncAccessoriesModalUi(): void {
  const head = appState.activeHeadAccessory || 'none';
  const back = appState.activeBackAccessory || 'none';
  const feet = appState.activeFeetAccessory || 'none';
  const weapon = appState.activeWeaponAccessory || 'none';
  const costume = appState.activeCostume || 'none';
  const rollers = appState.microduckRollersMode;

  const activeNames: string[] = [];
  if (costume !== 'none') activeNames.push(getAccessoryCatalogItem(costume).shortLabel);
  if (head !== 'none') activeNames.push(getAccessoryCatalogItem(head).shortLabel);
  if (back !== 'none') activeNames.push(getAccessoryCatalogItem(back).shortLabel);
  if (feet !== 'none') activeNames.push(getAccessoryCatalogItem(feet).shortLabel);
  else if (rollers) activeNames.push('Patin');
  if (weapon !== 'none') activeNames.push(getAccessoryCatalogItem(weapon).shortLabel);

  const testWeaponBtn = $('btn-acc-test-weapon');
  if (testWeaponBtn) {
    testWeaponBtn.style.display = weapon !== 'none' ? 'inline-flex' : 'none';
  }

  const physSummary = computeActivePhysicsSummary();

  const testFlightBtn = $('btn-acc-test-flight');
  if (testFlightBtn) {
    const canTest = physSummary.comboId !== 'bare_onnx';
    testFlightBtn.style.display = canTest ? 'inline-flex' : 'none';
    const labelSpan = testFlightBtn.querySelector('span');
    if (labelSpan) {
      if (physSummary.canRunwayTakeoff) {
        labelSpan.textContent = 'Trượt cất cánh';
      } else if (physSummary.hasRollers && !physSummary.hasBootThrusters) {
        labelSpan.textContent = 'Trượt thử';
      } else if (
        physSummary.hasBackJetpack &&
        !physSummary.hasBootThrusters &&
        !physSummary.hasCopter &&
        !physSummary.hasWings
      ) {
        labelSpan.textContent = 'Đẩy thử';
      } else {
        labelSpan.textContent = 'Bay thử';
      }
    }
    testFlightBtn.title = `Thử nghiệm tổ hợp vật lý: ${physSummary.comboLabel}`;
  }

  syncPhysicsCardUi();

  const badge = $('acc-modal-active-badge');
  if (badge) {
    const mode = appState.canTakeOff() ? 'Bay' : appState.getAirGlideAccessory() ? 'Hạ cánh' : 'Mặt đất';
    badge.textContent = mode + ' · ' + (
      activeNames.length === 0
        ? 'Chưa đeo phụ kiện nào'
        : `Đang đeo: ${activeNames.join(' · ')}`);
  }

  const footerCount = $('acc-footer-count');
  if (footerCount) {
    footerCount.textContent =
      activeNames.length === 0
        ? 'Bấm vào từng thẻ để bật hoặc tắt thủ công'
        : `Đang phối ${activeNames.length} món (${activeNames.join(' + ')})`;
  }

  // Sync Dock status indicator dot
  const dockDot = $('dock-acc-status-dot');
  if (dockDot) {
    const showDot = activeNames.length > 0 || randomCfg.enabled;
    dockDot.style.display = showDot ? 'block' : 'none';
    dockDot.classList.toggle('is-random', randomCfg.enabled);
  }

  const headVal = $('acc-slot-head-val');
  if (headVal) {
    headVal.textContent =
      head !== 'none'
        ? getAccessoryCatalogItem(head).shortLabel
        : costume !== 'none'
          ? getAccessoryCatalogItem(costume).shortLabel
          : 'Trống';
  }
  const backVal = $('acc-slot-back-val');
  if (backVal) {
    backVal.textContent = back !== 'none' ? getAccessoryCatalogItem(back).shortLabel : 'Trống';
  }
  const feetVal = $('acc-slot-feet-val');
  if (feetVal) {
    feetVal.textContent =
      feet !== 'none'
        ? getAccessoryCatalogItem(feet).shortLabel
        : rollers
          ? 'Patin: BẬT'
          : 'Phẳng';
  }
  const weaponVal = $('acc-slot-weapon-val');
  if (weaponVal) {
    weaponVal.textContent = weapon !== 'none' ? getAccessoryCatalogItem(weapon).shortLabel : 'Trống';
  }

  $('acc-slot-head-btn')?.classList.toggle('is-equipped', head !== 'none' || costume !== 'none');
  $('acc-slot-back-btn')?.classList.toggle('is-equipped', back !== 'none');
  $('acc-slot-feet-btn')?.classList.toggle('is-feet-on', rollers || feet !== 'none');
  $('acc-slot-weapon-btn')?.classList.toggle('is-weapon-on', weapon !== 'none');

  // Sync roller card
  const rollerCard = $('acc-btn-toggle-rollers');
  if (rollerCard) {
    rollerCard.classList.toggle('active', rollers);
    const pill = rollerCard.querySelector('.acc-item-state');
    if (pill) pill.textContent = rollers ? 'BẬT' : 'TẮT';
  }

  $('acc-btn-ground')?.classList.toggle('active', !rollers && !appState.getAirGlideAccessory());
  // Sync all accessory cards
  document
    .querySelectorAll<HTMLButtonElement>('#accessories-studio-modal [data-acc-modal-id]')
    .forEach((btn) => {
      const id = btn.dataset.accModalId as AccessoryType | undefined;
      const equipped = Boolean(id && isAccessoryEquipped(id));
      btn.classList.toggle('active', equipped);
      const pill = btn.querySelector('.acc-item-state');
      if (pill) pill.textContent = equipped ? 'ĐEO' : 'TẮT';
    });

  updateRandomStatusLine();
}

function buildAccessoryLists(): void {
  const weaponGrid = $('acc-modal-weapon-grid');
  const mobilityGrid = $('acc-modal-mobility-grid');
  const headGrid = $('acc-modal-head-grid');
  const costumeGrid = $('acc-modal-costume-grid');

  const createAccCard = (item: (typeof ACCESSORY_CATALOG)[number], fullRow = false) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `acc-item-card${fullRow ? ' is-full-row' : ''}`;
    btn.dataset.accModalId = item.id;
    btn.style.setProperty('--acc-color', `#${item.particleColor.toString(16).padStart(6, '0')}`);
    btn.title = `${item.label} — Bấm để bật / tắt`;

    const ico = document.createElement('span');
    ico.className = 'acc-item-ico';
    ico.innerHTML =
      ITEM_SVGS[item.id] ||
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"></circle></svg>';

    const txt = document.createElement('span');
    txt.className = 'acc-item-text';
    const nameEl = document.createElement('span');
    nameEl.className = 'acc-item-name';
    nameEl.textContent = item.shortLabel;
    const descEl = document.createElement('span');
    descEl.className = 'acc-item-desc';
    descEl.textContent = ITEM_SUBTITLES[item.id] || item.label;
    txt.append(nameEl, descEl);

    const statePill = document.createElement('span');
    statePill.className = 'acc-item-state';
    statePill.textContent = 'TẮT';

    btn.append(ico, txt, statePill);
    btn.addEventListener('click', () => {
      toggleAccessorySlot3D(item.id, true);
      syncAccessoriesModalUi();
      depsRef?.onAccessoryChanged?.();
    });
    return btn;
  };

  if (weaponGrid) {
    weaponGrid.innerHTML = '';
    ACCESSORY_CATALOG.filter((x) => x.slot === 'weapon').forEach((item) => {
      weaponGrid.appendChild(createAccCard(item));
    });
  }

  if (mobilityGrid) {
    mobilityGrid.innerHTML = '';
    const group = (title: string, ids: AccessoryType[]) => {
      const label = document.createElement('strong');
      label.style.cssText = 'grid-column:1/-1;color:#93c5fd;font-size:12px;padding-top:6px';
      label.textContent = title;
      mobilityGrid.append(label, ...ids.map(id => createAccCard(getAccessoryCatalogItem(id))));
    };
    group('Thiết bị bay', ['bamboo_copter','boot_thrusters','back_jetpack']);
    group('Mặt đất', []);

    // 3. Roller Skates card (Feet slot — handled via global data-rl-toggle-rollers)
    const rollerBtn = document.createElement('button');
    rollerBtn.id = 'acc-btn-toggle-rollers';
    rollerBtn.type = 'button';
    rollerBtn.className = 'acc-item-card is-roller-card is-full-row';
    rollerBtn.dataset.rlToggleRollers = 'acc-card';
    rollerBtn.style.setProperty('--acc-color', '#f59e0b');
    rollerBtn.title = 'Lắp / tháo 4 bánh xe Patin vật lý MuJoCo';
    rollerBtn.innerHTML = `
      <span class="acc-item-ico">${ROLLER_SVG}</span>
      <span class="acc-item-text">
        <span class="acc-item-name">Bánh Xe Patin</span>
        <span class="acc-item-desc">4 bánh trượt MuJoCo · Slot Chân</span>
      </span>
      <span class="acc-item-state">TẮT</span>
    `;
    rollerBtn.classList.remove('is-full-row');
    const walk = document.createElement('button');
    walk.type = 'button';
    walk.id = 'acc-btn-ground';
    walk.className = 'acc-item-card';
    walk.textContent = 'Đi bộ · Tháo thiết bị di chuyển';
    walk.onclick = () => {
      if (appState.hasBambooCopter() || appState.hasLandingUmbrella()) clearAccessorySlot3D('head', false);
      if (appState.hasMiniWings() || appState.hasBackJetpack()) clearAccessorySlot3D('back', false);
      if (appState.hasBootThrusters()) clearAccessorySlot3D('feet', false);
      if (appState.microduckRollersMode) rollerBtn.click();
      syncAccessoriesModalUi();
      depsRef?.onAccessoryChanged?.();
    };
    mobilityGrid.append(rollerBtn, walk);
    group('Hạ cánh · Thả từ trên cao để thử', ['rain_umbrella','mini_wings']);
  }

  if (headGrid) {
    headGrid.innerHTML = '';
    ACCESSORY_CATALOG.filter((x) => x.slot === 'head' && x.id !== 'bamboo_copter' && x.id !== 'rain_umbrella').forEach((item) => {
      headGrid.appendChild(createAccCard(item));
    });
  }

  if (costumeGrid) {
    costumeGrid.innerHTML = '';
    ACCESSORY_CATALOG.filter((x) => x.slot === 'costume').forEach((item) => {
      costumeGrid.appendChild(createAccCard(item, true));
    });
  }

  const intervalsWrap = $('acc-random-intervals');
  if (intervalsWrap) {
    intervalsWrap.innerHTML = '';
    INTERVAL_OPTIONS.forEach((opt) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'acc-cfg-pill';
      pill.dataset.rndSec = String(opt.sec);
      pill.textContent = opt.label;
      pill.addEventListener('click', () => {
        saveRandomCfg({ ...randomCfg, intervalSec: opt.sec });
        if (randomCfg.enabled) {
          nextRandomAtMs = Date.now() + opt.sec * 1000;
        }
        updateRandomStatusLine();
      });
      intervalsWrap.appendChild(pill);
    });
  }
}

export function isAccessoriesModalOpen(): boolean {
  return isOpen;
}

export function toggleAccessoriesModal(force?: boolean): void {
  const modal = $('accessories-studio-modal');
  if (!modal) return;
  const next = force !== undefined ? force : !isOpen;
  if (next) {
    depsRef?.onBeforeOpen?.();
    window.dispatchEvent(
      new CustomEvent('duck-close-other-modals', { detail: { except: 'accessories' } })
    );
  }
  isOpen = next;
  modal.style.display = isOpen ? 'flex' : 'none';
  $('dock-btn-accessories')?.classList.toggle('active', isOpen);

  if (isOpen) {
    if (!modal.style.left || modal.style.left === 'auto') {
      const vw = appState.W || window.innerWidth || 1280;
      const vh = appState.H || window.innerHeight || 720;
      const w = Math.min(510, vw - 24);
      modal.style.left = `${Math.max(12, Math.round((vw - w) / 2))}px`;
      modal.style.top = `${Math.max(20, Math.round((vh - 580) / 2))}px`;
    }
    applyTabVisibility();
    syncAccessoriesModalUi();
  }
  window.setTimeout(() => depsRef?.syncHitboxToRust(true), 25);
}

export function initAccessoriesModalUi(deps: AccessoriesModalDeps): void {
  depsRef = deps;
  if (initialized) return;
  initialized = true;

  randomCfg = loadRandomCfg();
  if (randomCfg.enabled) {
    nextRandomAtMs = Date.now() + randomCfg.intervalSec * 1000;
  }

  if (!$('accessories-studio-modal')) {
    const host = $('app-ui') || document.body;
    host.insertAdjacentHTML('beforeend', MODAL_HTML);
  }

  const modal = $('accessories-studio-modal');
  if (!modal) return;

  makeDialogDraggable(modal, '.acc-header', deps.syncHitboxToRust, {
    minWidth: 360,
    minHeight: 380,
  });

  buildAccessoryLists();
  applyTabVisibility();
  syncAccessoriesModalUi();
  ensureRandomScheduler();

  $('btn-close-accessories-modal')?.addEventListener('click', () => toggleAccessoriesModal(false));

  $('btn-acc-test-weapon')?.addEventListener('click', () => {
    const w = appState.activeWeaponAccessory;
    const clipId = WEAPON_TO_CLIP_MAP[w];
    if (clipId) {
      previewClip(clipId);
    } else {
      triggerWeaponAction3D(true);
    }
  });

  $('btn-acc-test-flight')?.addEventListener('click', () => {
    toggleAccessoriesModal(false);
    triggerAccessoryComboTest();
  });

  $('btn-acc-phys-refill')?.addEventListener('click', () => {
    refillAccessoryResources();
    syncPhysicsCardUi();
  });

  $('btn-acc-phys-tuner-toggle')?.addEventListener('click', () => {
    physTunerExpanded = !physTunerExpanded;
    syncPhysicsCardUi();
    window.setTimeout(() => depsRef?.syncHitboxToRust(true), 20);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-phys-wind-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.physWindDir as WindDirectionOverride | undefined;
      if (!dir) return;
      updateAccessoryPhysicsTuning({ windDirOverride: dir });
      syncPhysicsCardUi();
    });
  });

  ($('rng-phys-backjet') as HTMLInputElement | null)?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    updateAccessoryPhysicsTuning({ backJetpackScale: val });
    syncPhysicsCardUi();
  });
  ($('rng-phys-winglift') as HTMLInputElement | null)?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    updateAccessoryPhysicsTuning({ wingLiftScale: val });
    syncPhysicsCardUi();
  });
  ($('rng-phys-desktop-crr') as HTMLInputElement | null)?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    updateAccessoryPhysicsTuning({ desktopCrr: val });
    syncPhysicsCardUi();
  });
  ($('rng-phys-window-crr') as HTMLInputElement | null)?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    updateAccessoryPhysicsTuning({ windowCrr: val });
    syncPhysicsCardUi();
  });
  ($('rng-phys-windscale') as HTMLInputElement | null)?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    updateAccessoryPhysicsTuning({ windScale: val });
    syncPhysicsCardUi();
  });
  ($('chk-phys-finite') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    updateAccessoryPhysicsTuning({ finiteResources: checked });
    syncPhysicsCardUi();
  });
  ($('chk-phys-pid') as HTMLInputElement | null)?.addEventListener('change', (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    updateAccessoryPhysicsTuning({ pidBalanceEnabled: checked });
    syncPhysicsCardUi();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-acc-mission]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.accMission as PhysicsFlightMissionId | undefined;
      if (!m) return;
      toggleAccessoriesModal(false);
      startPhysicsFlightMission(m);
    });
  });
  $('btn-acc-phys-reset')?.addEventListener('click', () => {
    resetAccessoryPhysicsTuning();
    refillAccessoryResources();
    syncPhysicsCardUi();
  });

  $('btn-acc-shuffle-now')?.addEventListener('click', () => {
    triggerRandomOutfitCombo(true);
  });

  $('btn-acc-random-cfg-toggle')?.addEventListener('click', () => {
    randomCfgExpanded = !randomCfgExpanded;
    updateRandomStatusLine();
    window.setTimeout(() => depsRef?.syncHitboxToRust(true), 20);
  });

  $('acc-random-switch')?.addEventListener('click', () => {
    const nextEnabled = !randomCfg.enabled;
    saveRandomCfg({ ...randomCfg, enabled: nextEnabled });
    if (nextEnabled) {
      randomCfgExpanded = true;
      nextRandomAtMs = Date.now() + randomCfg.intervalSec * 1000;
      triggerRandomOutfitCombo(true);
    } else {
      nextRandomAtMs = 0;
      syncAccessoriesModalUi();
    }
  });

  document.querySelectorAll<HTMLButtonElement>('[data-rnd-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.rndScope as keyof Pick<
        RandomAccessoryConfig,
        'includeHead' | 'includeBack' | 'includeCostume' | 'includeRollers' | 'includeWeapon'
      >;
      if (!key) return;
      saveRandomCfg({ ...randomCfg, [key]: !randomCfg[key] });
      updateRandomStatusLine();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#acc-tabs [data-acc-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.accTab as WardrobeTab | undefined;
      if (!next) return;
      activeTab = next;
      applyTabVisibility();
    });
  });

  $('acc-slot-head-btn')?.addEventListener('click', () => {
    if (appState.activeHeadAccessory !== 'none') {
      clearAccessorySlot3D('head', true);
    } else if (appState.activeCostume !== 'none') {
      clearAccessorySlot3D('costume', true);
    }
    syncAccessoriesModalUi();
    depsRef?.onAccessoryChanged?.();
  });

  $('acc-slot-back-btn')?.addEventListener('click', () => {
    if (appState.activeBackAccessory !== 'none') {
      clearAccessorySlot3D('back', true);
      syncAccessoriesModalUi();
      depsRef?.onAccessoryChanged?.();
    }
  });

  $('acc-slot-feet-btn')?.addEventListener('click', () => {
    if (appState.activeFeetAccessory !== 'none') {
      clearAccessorySlot3D('feet', true);
      syncAccessoriesModalUi();
      depsRef?.onAccessoryChanged?.();
    } else {
      ($('acc-btn-toggle-rollers') as HTMLButtonElement | null)?.click();
    }
  });

  $('acc-slot-weapon-btn')?.addEventListener('click', () => {
    if (appState.activeWeaponAccessory !== 'none') {
      clearAccessorySlot3D('weapon', true);
      syncAccessoriesModalUi();
      depsRef?.onAccessoryChanged?.();
    }
  });

  $('btn-acc-modal-clear-all')?.addEventListener('click', () => {
    clearAccessorySlot3D('all', true);
    if (appState.microduckRollersMode) {
      ($('acc-btn-toggle-rollers') as HTMLButtonElement | null)?.click();
    }
    syncAccessoriesModalUi();
    depsRef?.onAccessoryChanged?.();
  });

  window.addEventListener('duck-accessory-changed', syncAccessoriesModalUi);
  window.addEventListener('microduck-rollers-changed', syncAccessoriesModalUi);
  window.addEventListener('accessory-physics-telemetry', () => {
    if (isOpen) syncPhysicsCardUi();
  });
  window.addEventListener('accessory-physics-tuning-changed', () => {
    if (isOpen) syncPhysicsCardUi();
  });

  window.addEventListener('duck-close-other-modals', (ev) => {
    const except = (ev as CustomEvent<{ except?: string }>)?.detail?.except;
    if (except === 'accessories') return;
    if (isOpen) toggleAccessoriesModal(false);
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopImmediatePropagation();
        toggleAccessoriesModal(false);
      }
    },
    true
  );
}
