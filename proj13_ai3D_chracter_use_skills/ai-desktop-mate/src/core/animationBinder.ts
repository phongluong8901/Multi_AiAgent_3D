/**
 * Animation Binder - Quản lý gắn Hoạt ảnh với Tool / Skill / Trạng thái / Sự kiện.
 *
 * Kiến trúc:
 * - CLIP_CATALOG: 34 hoạt ảnh thủ tục (procedural) gồm 11 hoạt ảnh đa pha chuẩn
 *   MicroDuck (Cảm xúc & Xã hội, Trạng thái chờ & Sinh học, Vật lý & Vui nhộn)
 *   kết hợp cùng 23 động tác nhanh cho AI Tools & Giao diện.
 * - Bindings: quy tắc "Khi <trigger> xảy ra -> chạy <clip> + FX + biểu cảm + âm thanh + đèn LED".
 * - Runtime overlay dùng mô hình Undo/Apply: đầu mỗi frame gỡ offset của frame trước,
 *   cuối frame cộng offset mới. Nhờ vậy các phép lerp gốc không bị cộng dồn sai lệch.
 */
import * as THREE from 'three';
import { appState } from './state';
import { triggerAirSwim } from './airSwim';
import type { AccessoryType, CharacterState, FaceExpression } from './types';
import {
  equipAccessory3D,
  restoreSavedWeaponAccessory,
  triggerWeaponAction3D,
} from '../characters/accessories3d';
import {
  rigHips,
  rigHead,
  rigTorso,
  rigLeftLeg,
  rigRightLeg,
  rigLeftShin,
  rigRightShin,
  rigLeftArm,
  rigRightArm,
  duckNodes,
} from '../characters/rigState';
import { isRealMicroDuckMounted } from '../characters/microduck/microduckRealModel';
import { isRealOrionMounted } from '../characters/orion/orionRealModel';
import { isRealJumperMounted } from '../characters/jumper/jumperRealModel';
import {
  alignMicroDuckYawToFront,
  getActiveRlPolicy,
  getSitTargetFlag,
  isMicroDuckRlReady,
  type MicroDuckRlPolicyId,
  setRlCommand,
  setRlPolicy,
} from '../physics/microduckRlEngine';
import {
  isOrionFallenOrRecovering,
  isOrionIkReady,
  resetOrionIk,
  setOrionCommand,
  setOrionSkill,
  triggerOrionFallenState,
  type OrionSkillId,
} from '../physics/orionIkBridge';
import {
  isJumperRlReady,
  resetJumperRl,
  setJumperCommand,
  triggerJumperSkill,
  type JumperSkillId,
} from '../physics/jumperRlBridge';
import {
  isRlArena3dActive,
  stopRlArena3d,
} from './rlArenaBridge';
import {
  spawnParticles,
  spawnShockwave,
  spawnScanEffect,
  spawnAlertEffect,
  spawnDriftSmoke,
} from './particles';
import {
  type ActionProp3DId,
  spawnActionProp3D,
  stopAllActionProps3D,
} from './props3d';
import {
  playDuckQuackSound,
  playSuccessChimeSound,
  playJumpSound,
  playWhooshSound,
  playAlertBeep,
  playLandSound,
  playCuriousQuackSound,
  playHappyChirpSound,
  playStartledSquawkSound,
  playShyMutterSound,
  playBeakTapSound,
  playSleepyYawnSound,
  playWakeStretchSound,
  playStalkPurrSound,
  playProudMuffledQuackSound,
  playDramaticFlopSound,
} from './soundFx';

/* ------------------------------------------------------------------ */
/* 1. Kiểu dữ liệu                                                      */
/* ------------------------------------------------------------------ */

export interface PoseOffset {
  rootX?: number;
  rootY?: number;
  rootRotX?: number;
  rootRotY?: number;
  rootRotZ?: number;
  scaleX?: number;
  scaleY?: number;
  hipsY?: number;
  hipsZ?: number;
  torsoX?: number;
  torsoZ?: number;
  neckX?: number;
  headX?: number;
  headY?: number;
  headZ?: number;
  beak?: number;
  beakUpper?: number;
  legLX?: number;
  legRX?: number;
  legLZ?: number;
  legRZ?: number;
  shinLX?: number;
  shinRX?: number;
  armLZ?: number;
  armRZ?: number;
  wingLZ?: number;
  wingRZ?: number;
  wingLX?: number;
  wingRX?: number;
  tailY?: number;
  tailX?: number;
  earZ?: number;
}

export type ClipGroup = 'emotion' | 'lifelike' | 'motion' | 'work' | 'special';

export type AnimTriggerType = 'tool' | 'skill' | 'state' | 'event';
export type AnimTriggerPhase = 'start' | 'success' | 'error' | 'enter';
export type AnimFxId =
  | 'none'
  | 'sparkle'
  | 'confetti'
  | 'hearts'
  | 'shockwave'
  | 'scan'
  | 'alert'
  | 'smoke'
  | 'stars'
  | ActionProp3DId;

export type AnimSoundId =
  | 'none'
  | 'clip'
  | 'quack'
  | 'chime'
  | 'jump'
  | 'whoosh'
  | 'alert'
  | 'land'
  | 'curious'
  | 'chirp'
  | 'squawk'
  | 'mutter'
  | 'beak_tap'
  | 'yawn'
  | 'wake'
  | 'purr'
  | 'muffled_quack'
  | 'flop_slide';

export interface AnimClipDef {
  id: string;
  label: string;
  group: ClipGroup;
  defaultDuration: number;
  description: string;
  pose: (t: number, p: number) => PoseOffset;
  rlPolicy?: MicroDuckRlPolicyId;
  orionSkill?: OrionSkillId;
  jumperSkill?: JumperSkillId;
  featured?: boolean;
  recommendedLoop?: boolean;
  ambientLowFps?: boolean;
  defaultFx?: AnimFxId;
  soundCues?: Array<{ atSec: number; sound: AnimSoundId }>;
  ledColor?: (t: number, p: number) => number | null;
  phaseNote?: string;
}

export interface AnimBinding {
  id: string;
  enabled: boolean;
  triggerType: AnimTriggerType;
  triggerKey: string;
  phase: AnimTriggerPhase;
  clipId: string;
  durationSec: number;
  fx: AnimFxId;
  expression: FaceExpression | 'none';
  sound: AnimSoundId;
  cooldownSec: number;
  fireCount: number;
  loop?: boolean;
}

/* ------------------------------------------------------------------ */
/* 2. Thư viện Hoạt ảnh (Procedural Clips)                              */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOut = (p: number) => {
  const x = clamp01(p);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};
const bell = (p: number) => Math.sin(Math.PI * clamp01(p));
const seg = (t: number, a: number, b: number) => easeInOut((t - a) / Math.max(0.001, b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const CLIP_CATALOG: AnimClipDef[] = [
  {
    id: 'air_swim',
    label: 'Vịt Bơi Không Trung (Đạp Chân)',
    group: 'motion',
    defaultDuration: 10.5,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Vịt cất cánh nằm ngang lơ lửng, hai chân đạp liên tục giữa không trung và lượn sóng di chuyển khắp màn hình',
    phaseNote: 'Bơi không trung 14-DoF + bong bóng khí',
    soundCues: [
      { atSec: 0.1, sound: 'whoosh' },
      { atSec: 2.2, sound: 'chirp' },
    ],
    ledColor: () => 0x38bdf8,
    pose: (t) => {
      const kick = Math.sin(t * 12.2);
      return {
        hipsY: 10 + Math.sin(t * 4.4) * 5,
        torsoX: 0.72 + Math.sin(t * 4.4) * 0.06,
        torsoZ: Math.sin(t * 5.0) * 0.11,
        headX: -0.45,
        legLX: 0.78 + kick * 0.44,
        legRX: 0.78 - kick * 0.44,
        shinLX: -0.95 + Math.sin(t * 12.2 - 0.7) * 0.38,
        shinRX: -0.95 - Math.sin(t * 12.2 - 0.7) * 0.38,
      };
    },
  },
  /* ===== 5 MÔ PHỎNG BAY, LƯỢN & HẠ CÁNH CHUẨN VẬT LÝ (PHYSICS_CORE_3D + PID THẬT) ===== */
  {
    id: 'phys_flight_4rockets',
    label: 'Vật Lý 3D: Thử Bay 4 Tên Lửa (PID Hover)',
    group: 'motion',
    defaultDuration: 12.0,
    featured: true,
    defaultFx: 'sparkle',
    description: '2 Tên Lửa Chân + 2 Tên Lửa Lưng đốt thật (Tsiolkovsky Isp 140s) + PID giữ độ cao & vị trí — kéo lệch vịt sẽ tự chỉnh góc bay quay về!',
    phaseNote: 'physics_core_3d · 4 Rockets + PID 6-DOF',
    soundCues: [{ atSec: 0.05, sound: 'whoosh' }],
    ledColor: () => 0x38bdf8,
    pose: () => ({}),
  },
  {
    id: 'phys_flight_copter_pid',
    label: 'Vật Lý 3D: Bay Chong Chóng Đồng Trục (PID)',
    group: 'motion',
    defaultDuration: 12.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chong chóng tre đồng trục 2 tầng 8500 RPM + hiệu ứng mặt đất Cheeseman-Bennett + PID giữ thăng bằng — kéo lệch sẽ tự nghiêng bay về!',
    phaseNote: 'physics_core_3d · Coaxial Rotor + PID',
    soundCues: [{ atSec: 0.05, sound: 'whoosh' }],
    ledColor: () => 0xfacc15,
    pose: () => ({}),
  },
  {
    id: 'phys_glide_parachute',
    label: 'Vật Lý 3D: Thả Dù 12 Múi & Lượn Đáp',
    group: 'motion',
    defaultDuration: 9.0,
    featured: true,
    defaultFx: 'none',
    description: 'Phóng lên cao, rơi tự do rồi bung phồng liên tục Dù Hàng Không 12 múi (R=58cm, Cd=1.45) lượn đáp theo gió 4 hướng!',
    phaseNote: 'physics_core_3d · 12-Gore Parachute',
    soundCues: [{ atSec: 0.05, sound: 'whoosh' }],
    ledColor: () => 0xf97316,
    pose: () => ({}),
  },
  {
    id: 'phys_glide_wings',
    label: 'Vật Lý 3D: Lượn Đập Cánh Khí Động Học',
    group: 'motion',
    defaultDuration: 9.0,
    featured: true,
    defaultFx: 'none',
    description: 'Xòe Cánh Robot 2 đốt 85° (dihedral 14°), đập 7.2Hz gập cổ tay nhịp nâng + lực nâng Prandtl C_L(α) lượn êm xuống đất!',
    phaseNote: 'physics_core_3d · Prandtl Airfoil Wings',
    soundCues: [{ atSec: 0.05, sound: 'whoosh' }],
    ledColor: () => 0x38bdf8,
    pose: () => ({}),
  },
  {
    id: 'phys_landing_retroburn',
    label: 'Vật Lý 3D: Hạ Cánh Đốt Hãm (Retro-Burn)',
    group: 'motion',
    defaultDuration: 8.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Rơi tự do tắt động cơ từ trên cao, tự tính quãng đường phanh h_stop = v²/(2a) rồi đánh lửa đốt hãm SpaceX-style tiếp đất êm!',
    phaseNote: 'physics_core_3d · Suicide-Burn Landing',
    soundCues: [{ atSec: 0.05, sound: 'whoosh' }],
    ledColor: () => 0xf97316,
    pose: () => ({}),
  },
  /* ===== 7 KỸ NĂNG VẬT LÝ MUJOCO RL (ĐỒNG BỘ TRỰC TIẾP VỚI 7 FILE ONNX) ===== */
  {
    id: 'rl_walk_3d',
    label: 'MuJoCo: Đi Bộ Vật Lý 3D',
    group: 'motion',
    rlPolicy: 'velocity',
    defaultDuration: 4.5,
    featured: true,
    defaultFx: 'smoke',
    description: 'Chạy policy microduck_velocity.onnx: bước chân bám sàn thật trên taskbar',
    phaseNote: 'Vật lý MuJoCo 200Hz + ONNX 50Hz',
    soundCues: [{ atSec: 0.1, sound: 'chirp' }],
    ledColor: () => 0x10b981,
    pose: (t) => ({ hipsY: Math.abs(Math.sin(t * 7)) * 4, legLX: Math.sin(t * 7) * 0.35, legRX: -Math.sin(t * 7) * 0.35 }),
  },
  {
    id: 'rl_stand_balance',
    label: 'MuJoCo: Đứng Thăng Bằng',
    group: 'lifelike',
    rlPolicy: 'stand',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy policy microduck_stand.onnx: giữ thăng bằng phản lực chủ động',
    phaseNote: 'Tự giữ thăng bằng khi bị tác động',
    ledColor: () => 0x38bdf8,
    pose: (t) => ({ hipsY: Math.sin(t * 2.5) * 1.5 }),
  },
  {
    id: 'rl_sit_stand',
    label: 'MuJoCo: Ngồi Xuống / Đứng Dậy',
    group: 'lifelike',
    rlPolicy: 'sitstand',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy policy alpha_sitstand.onnx: hạ trọng tâm ngồi xuống hoặc đứng dậy mượt mà, xoay đầu không ngã ngửa',
    phaseNote: 'Bấm lần nữa để đứng dậy / ngồi xuống',
    soundCues: [{ atSec: 0.25, sound: 'mutter' }],
    ledColor: () => 0xa78bfa,
    pose: (_t, p) => {
      const k = bell(p);
      return { hipsY: -18 * k, legLX: -0.65 * k, legRX: -0.65 * k, shinLX: 1.0 * k, shinRX: 1.0 * k };
    },
  },
  {
    id: 'rl_roulade_roll',
    label: 'MuJoCo: Lăn Trước 360 Độ',
    group: 'motion',
    rlPolicy: 'roulade',
    defaultDuration: 2.3,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Chạy policy roulade.onnx: cuộn tròn lăn nhào về trước rồi tự đứng dậy bằng chân',
    phaseNote: 'Lộn nhào 360 độ tiếp đất bằng chân',
    soundCues: [{ atSec: 0.1, sound: 'whoosh' }, { atSec: 1.75, sound: 'land' }],
    ledColor: () => 0x0ea5e9,
    pose: (_t, p) => ({ rootRotX: p * TAU, hipsY: -8 * bell(p) }),
  },
  {
    id: 'rl_sideroll',
    label: 'MuJoCo: Lộn Ngang 360 Độ',
    group: 'motion',
    rlPolicy: 'sideroll',
    defaultDuration: 1.7,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Chạy policy xinhuagu_sideroll.onnx: lăn ngang 360 độ trái/phải tốc độ cao (~0.93s) rồi bật đứng dậy',
    phaseNote: 'Tự đảo chiều Trái / Phải mỗi lần kích hoạt',
    soundCues: [{ atSec: 0.08, sound: 'whoosh' }, { atSec: 1.0, sound: 'land' }],
    ledColor: () => 0xa855f7,
    pose: (_t, p) => ({ rootRotZ: p * TAU, hipsY: -6 * bell(p) }),
  },
  {
    id: 'rl_backflip_circle',
    label: 'MuJoCo: Nhảy Lộn Vòng 360 Độ',
    group: 'motion',
    rlPolicy: 'backflip_circle',
    defaultDuration: 1.9,
    featured: true,
    defaultFx: 'confetti',
    description: 'Vật lý MuJoCo 200Hz thật: nhún lấy đà, bật xung lực lộn nhào 360 độ trên không theo quỹ đạo vòng tròn rồi stand.onnx đón tiếp đất',
    phaseNote: 'Vật lý MuJoCo thật + ONNX giữ thăng bằng hạ cánh',
    soundCues: [{ atSec: 0.25, sound: 'jump' }, { atSec: 0.48, sound: 'whoosh' }, { atSec: 0.92, sound: 'land' }],
    ledColor: () => 0x38bdf8,
    pose: (_t, p) => ({ rootRotX: -p * TAU, rootY: bell(p) * 84 }),
  },
  {
    id: 'rl_high_jump',
    label: 'MuJoCo: Nhảy Vọt Lên Cao',
    group: 'motion',
    rlPolicy: 'high_jump',
    defaultDuration: 2.1,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Vật lý MuJoCo 200Hz thật: nén chân lấy đà, phóng vọt lên cao kèm xoay 360 độ trên không trung rồi đáp đất giữ thăng bằng bằng ONNX',
    phaseNote: 'Bật nhảy tầm cao vật lý thật + xoay 360 độ trên không',
    soundCues: [{ atSec: 0.28, sound: 'jump' }, { atSec: 0.56, sound: 'whoosh' }, { atSec: 1.12, sound: 'land' }],
    ledColor: () => 0xa855f7,
    pose: (_t, p) => ({ rootY: bell(p) * 140, rootRotY: p * TAU }),
  },
  {
    id: 'rl_running',
    label: 'MuJoCo: Chạy Nước Rút 3D',
    group: 'motion',
    rlPolicy: 'running',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'confetti',
    description: 'Chạy policy running.onnx: bứt tốc chạy nhanh trên sàn và giảm tốc dừng thăng bằng mượt vào velstand',
    phaseNote: 'Tốc độ cao + tự giữ thăng bằng khi dừng',
    soundCues: [{ atSec: 0.1, sound: 'whoosh' }],
    ledColor: () => 0x3b82f6,
    pose: (t) => ({ torsoX: 0.14, legLX: Math.sin(t * 18) * 0.55, legRX: -Math.sin(t * 18) * 0.55 }),
  },
  {
    id: 'rl_backwards_scoot',
    label: 'MuJoCo: Ngồi Lết Lùi',
    group: 'lifelike',
    rlPolicy: 'backwards_scoot',
    defaultDuration: 6.2,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chuỗi tự động: ngồi xuống (alpha_sitstand) -> lết lùi bằng mông (backwards_scoot.onnx) -> đứng dậy',
    phaseNote: 'Tự động ngồi xuống rồi lùi tránh mượt mà',
    soundCues: [{ atSec: 1.7, sound: 'mutter' }],
    ledColor: () => 0x38bdf8,
    pose: (t, p) => {
      const k = bell(p);
      return { hipsY: -18 * k, hipsZ: -Math.sin(p * Math.PI) * 14, legLX: -0.65 * k, legRX: -0.65 * k, torsoX: Math.sin(t * 8) * 0.06 };
    },
  },
  {
    id: 'rl_standup',
    label: 'MuJoCo: Tự Đứng Dậy Từ Sàn',
    group: 'lifelike',
    rlPolicy: 'standup',
    defaultDuration: 3.6,
    featured: false,
    defaultFx: 'sparkle',
    description: 'Chạy policy xinhuagu_standup_teacher_v3.onnx: tự chống chân/mỏ bật dậy thăng bằng khi nằm hoặc vấp ngã',
    phaseNote: 'Phục hồi thăng bằng vật lý thực',
    soundCues: [{ atSec: 0.2, sound: 'mutter' }, { atSec: 2.2, sound: 'chime' }],
    ledColor: () => 0x10b981,
    pose: (_t, p) => ({ hipsY: -14 * (1 - p), torsoX: 0.45 * (1 - p) }),
  },
  {
    id: 'rl_ball_kick',
    label: 'MuJoCo: Đá Bóng 3D',
    group: 'motion',
    rlPolicy: 'ball_kick',
    defaultDuration: 3.1,
    featured: true,
    defaultFx: 'confetti',
    description: 'Chạy cặp policy ball_kick_right / ball_kick_left.onnx trong Không Gian 3D với khung thành',
    phaseNote: 'Tương tác bóng vật lý thực cả 2 chân trong MuJoCo',
    soundCues: [{ atSec: 0.75, sound: 'whoosh' }, { atSec: 0.9, sound: 'chime' }],
    ledColor: () => 0xf97316,
    pose: (_t, p) => ({ legRX: -0.8 * bell(p), torsoX: 0.18 * bell(p) }),
  },
  {
    id: 'rl_ground_pick',
    label: 'MuJoCo: Cúi Gắp Đồ Sàn',
    group: 'work',
    rlPolicy: 'ground_pick',
    defaultDuration: 2.9,
    featured: true,
    defaultFx: 'stars',
    description: 'Chạy policy static_grasp.onnx trong Sàn 3D: đi tới vật phẩm và cúi sát sàn gắp chính xác',
    phaseNote: 'Gắp sát sàn ~1 cm chuẩn StaticGrasp',
    soundCues: [{ atSec: 0.9, sound: 'curious' }],
    ledColor: () => 0x34d399,
    pose: (_t, p) => ({ torsoX: 0.55 * bell(p), neckX: 0.35 * bell(p), hipsY: -10 * bell(p) }),
  },
  {
    id: 'rl_step_up',
    label: 'MuJoCo: Leo Bậc Thềm 25mm',
    group: 'motion',
    rlPolicy: 'step_up',
    defaultDuration: 5.0,
    featured: true,
    defaultFx: 'confetti',
    description: 'Chạy policy step_up.onnx trong Không Gian 3D: tiến sát bậc thềm 25mm rồi bước chân lên đỉnh bậc thăng bằng',
    phaseNote: 'Bậc thềm vật lý 25mm thực trong MuJoCo',
    soundCues: [{ atSec: 0.3, sound: 'whoosh' }, { atSec: 1.8, sound: 'chime' }],
    ledColor: () => 0x38bdf8,
    pose: (_t, p) => ({ hipsY: p * 12, torsoX: 0.16 * bell(p) }),
  },
  {
    id: 'rl_roller_crouch',
    label: 'MuJoCo: Cúi Trượt Bánh Xe Patin',
    group: 'motion',
    rlPolicy: 'roller_crouch',
    defaultDuration: 3.6,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Tự bật cấu hình bánh xe patin (robot_groundcontact_rollers.xml) và chạy roller_crouch.onnx hạ trọng tâm trượt thấp',
    phaseNote: 'Tương thích bánh xe patin + action_scale 0.8',
    soundCues: [{ atSec: 0.15, sound: 'whoosh' }],
    ledColor: () => 0xf59e0b,
    pose: (_t, p) => ({ hipsY: -14 * bell(p), torsoX: 0.25 * bell(p) }),
  },
  {
    id: 'rl_spin_turn',
    label: 'MuJoCo: Xoay Vòng Thăng Bằng',
    group: 'motion',
    rlPolicy: 'spin',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'stars',
    description: 'Xoay vòng tròn liên tục bằng bước chân giữ thăng bằng MuJoCo',
    phaseNote: 'Xoay 360 độ giữ thẳng trục Z',
    soundCues: [{ atSec: 0.1, sound: 'whoosh' }],
    ledColor: () => 0xfbbf24,
    pose: (_t, p) => ({ rootRotY: p * TAU * 1.5 }),
  },
  /* ===== 12 HOẠT ẢNH MUJOCO ONNX CHO JUMPER CRAB (22-DoF) ===== */
  {
    id: 'jumper_locomotion',
    label: 'Jumper ONNX: Đi Bộ 6 Chân (Locomotion)',
    group: 'motion',
    jumperSkill: 'locomotion',
    defaultDuration: 4.5,
    featured: true,
    defaultFx: 'smoke',
    description: 'Chạy locomotion.onnx trên MuJoCo 200Hz + WebFsm: bước chân cua tripod bám sàn linh hoạt',
    phaseNote: '22-DoF Crab Locomotion ONNX',
    soundCues: [{ atSec: 0.1, sound: 'chirp' }],
    ledColor: () => 0x38bdf8,
    pose: (t) => ({ hipsY: Math.abs(Math.sin(t * 9)) * 3.5, rootRotZ: Math.sin(t * 9) * 0.06 }),
  },
  {
    id: 'jumper_jump',
    label: 'Jumper ONNX: Bật Nhảy Cao (Jump)',
    group: 'motion',
    jumperSkill: 'jump',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Chạy jump.onnx + high_jump_flat.trajectory.json: nhún 6 chân bật nhảy mạnh lên không trung',
    phaseNote: 'Nhún lấy đà -> Bật nhảy -> Tiếp đất 6 chân',
    soundCues: [{ atSec: 0.25, sound: 'whoosh' }, { atSec: 1.5, sound: 'land' }],
    ledColor: () => 0xf59e0b,
    pose: (_t, p) => ({ hipsY: Math.sin(p * Math.PI) * 28, rootY: Math.sin(p * Math.PI) * 34 }),
  },
  {
    id: 'jumper_claw_left',
    label: 'Jumper ONNX: Giơ Càng Trái (Claw Left)',
    group: 'work',
    jumperSkill: 'claw_left',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy claw_left.onnx: thăng bằng trên 5 chân, nâng và kẹp càng trái biểu diễn',
    phaseNote: 'Five-foot stance + Càng trái 5-DoF',
    soundCues: [{ atSec: 0.2, sound: 'chime' }],
    ledColor: () => 0xa855f7,
    pose: (_t, p) => ({ wingLZ: -0.9 * bell(p), torsoZ: 0.12 * bell(p) }),
  },
  {
    id: 'jumper_claw_right',
    label: 'Jumper ONNX: Giơ Càng Phải (Claw Right)',
    group: 'work',
    jumperSkill: 'claw_right',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy claw_right ONNX mode: giữ thăng bằng 5 chân, vươn và kẹp càng phải',
    phaseNote: 'Five-foot stance + Càng phải 5-DoF',
    soundCues: [{ atSec: 0.2, sound: 'chime' }],
    ledColor: () => 0xa855f7,
    pose: (_t, p) => ({ wingRZ: 0.9 * bell(p), torsoZ: -0.12 * bell(p) }),
  },
  {
    id: 'jumper_dance_crab',
    label: 'Jumper ONNX: Điệu Nhảy Cua (Dance Crab)',
    group: 'special',
    jumperSkill: 'dance_crab',
    defaultDuration: 7.5,
    featured: true,
    defaultFx: 'confetti',
    description: 'Chạy dance_crab.onnx + demo.motion.trajectory.json: nhảy ngang kiểu cua cực sung 22-DoF',
    phaseNote: 'Nhảy cua đồng bộ trajectory toàn thân',
    soundCues: [{ atSec: 0.1, sound: 'chime' }],
    ledColor: () => 0xec4899,
    pose: (t) => ({ rootX: Math.sin(t * 7) * 14, hipsY: Math.abs(Math.sin(t * 14)) * 5, rootRotZ: Math.sin(t * 7) * 0.12 }),
  },
  {
    id: 'jumper_dance_brazilian',
    label: 'Jumper ONNX: Điệu Nhảy Brazil',
    group: 'special',
    jumperSkill: 'dance_brazilian',
    defaultDuration: 7.5,
    featured: true,
    defaultFx: 'confetti',
    description: 'Chạy dance_brazilian.onnx + brazilian.motion.trajectory.json: vũ điệu Samba 6 chân',
    phaseNote: 'Vũ điệu Brazil 22-DoF',
    soundCues: [{ atSec: 0.1, sound: 'chime' }],
    ledColor: () => 0xec4899,
    pose: (t) => ({ hipsY: Math.sin(t * 11) * 5, rootRotY: Math.sin(t * 5.5) * 0.28 }),
  },
  {
    id: 'jumper_dance_dream_wings',
    label: 'Jumper ONNX: Điệu Nhảy Cánh Mơ (Dream Wings)',
    group: 'special',
    jumperSkill: 'dance_dream_wings',
    defaultDuration: 7.5,
    featured: true,
    defaultFx: 'hearts',
    description: 'Chạy dance_dream_wings.onnx: vung 2 càng nhịp nhàng như đôi cánh giữa vũ điệu',
    phaseNote: 'Vũ điệu Dream Wings 22-DoF',
    soundCues: [{ atSec: 0.15, sound: 'chime' }],
    ledColor: () => 0xf472b6,
    pose: (t) => ({ wingLZ: -0.6 - Math.sin(t * 8) * 0.35, wingRZ: 0.6 + Math.sin(t * 8) * 0.35 }),
  },
  {
    id: 'jumper_dance_maze',
    label: 'Jumper ONNX: Điệu Nhảy Mê Cung (Dance Maze)',
    group: 'special',
    jumperSkill: 'dance_maze',
    defaultDuration: 6.5,
    featured: true,
    defaultFx: 'stars',
    description: 'Chạy dance_maze.onnx + maze.motion.trajectory.json: chuyển nhịp 6 chân phức hợp',
    phaseNote: 'Vũ điệu Maze 22-DoF',
    soundCues: [{ atSec: 0.1, sound: 'chime' }],
    ledColor: () => 0xc084fc,
    pose: (t) => ({ rootRotY: Math.sin(t * 6) * 0.35, hipsY: Math.abs(Math.cos(t * 12)) * 4 }),
  },
  {
    id: 'jumper_gesture_hello',
    label: 'Jumper ONNX: Vẫy Càng Chào (Hello)',
    group: 'emotion',
    jumperSkill: 'gesture_hello',
    defaultDuration: 4.2,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy gesture_hello.onnx: nhấc càng trước vẫy chào thân thiện trên nền MuJoCo',
    phaseNote: 'Vẫy càng chào chuẩn 22-DoF',
    soundCues: [{ atSec: 0.2, sound: 'chirp' }],
    ledColor: () => 0x10b981,
    pose: (t, p) => ({ wingRZ: 1.05 * bell(p) + Math.sin(t * 12) * 0.25 }),
  },
  {
    id: 'jumper_gesture_bow',
    label: 'Jumper ONNX: Cúi Mình Chào (Bow)',
    group: 'emotion',
    jumperSkill: 'gesture_bow',
    defaultDuration: 4.2,
    featured: true,
    defaultFx: 'hearts',
    description: 'Chạy gesture_bow.onnx: gập 6 chân hạ thấp thân cúi chào lịch sự',
    phaseNote: 'Cúi chào chuẩn trajectory bow',
    soundCues: [{ atSec: 0.35, sound: 'chime' }],
    ledColor: () => 0x10b981,
    pose: (_t, p) => ({ torsoX: 0.42 * bell(p), hipsY: -6 * bell(p) }),
  },
  {
    id: 'jumper_gesture_paw',
    label: 'Jumper ONNX: Bắt Tay / Đưa Càng (Paw)',
    group: 'emotion',
    jumperSkill: 'gesture_paw',
    defaultDuration: 4.2,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Chạy gesture_paw.onnx: vươn càng trước đưa tay bắt chuyện',
    phaseNote: 'Cử chỉ Paw 22-DoF',
    soundCues: [{ atSec: 0.25, sound: 'curious' }],
    ledColor: () => 0x34d399,
    pose: (_t, p) => ({ wingLZ: -0.95 * bell(p), torsoX: 0.14 * bell(p) }),
  },
  {
    id: 'jumper_gesture_salute',
    label: 'Jumper ONNX: Chào Kiểu Lính (Salute)',
    group: 'emotion',
    jumperSkill: 'gesture_salute',
    defaultDuration: 4.2,
    featured: true,
    defaultFx: 'stars',
    description: 'Chạy gesture_salute.onnx: giơ càng lên ngang mai chào nghiêm',
    phaseNote: 'Cử chỉ Salute 22-DoF',
    soundCues: [{ atSec: 0.25, sound: 'chime' }],
    ledColor: () => 0x22d3ee,
    pose: (_t, p) => ({ wingRZ: 1.15 * bell(p), headY: 0.12 * bell(p) }),
  },
  /* ===== 10 HOẠT ẢNH MUJOCO 3-DOF IK CHO ORION ROBOT DOG ===== */
  {
    id: 'orion_trot',
    label: 'Orion IK: Đi Bộ 4 Chân (Trot)',
    group: 'motion',
    orionSkill: 'trot',
    defaultDuration: 4.5,
    featured: true,
    defaultFx: 'smoke',
    description: 'Chạy dáng đi đối xứng chéo (Trot) bằng 12-DOF 3-DOF Leg IK trên MuJoCo WASM',
    phaseNote: 'Gait Trot 50Hz IK',
    soundCues: [{ atSec: 0.1, sound: 'chirp' }],
    ledColor: () => 0x38bdf8,
    pose: (t) => ({ hipsY: Math.abs(Math.sin(t * 9)) * 4, torsoX: 0.08 }),
  },
  {
    id: 'orion_run',
    label: 'Orion IK: Chạy Phi Nước Đại (Run)',
    group: 'motion',
    orionSkill: 'run',
    defaultDuration: 3.6,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Chạy dáng sải nhanh biên độ rộng 4 chân cho Orion Robot Dog',
    phaseNote: 'Tốc độ cao + Bật đà 4 chân',
    soundCues: [{ atSec: 0.1, sound: 'whoosh' }],
    ledColor: () => 0x3b82f6,
    pose: (t) => ({ hipsY: Math.abs(Math.sin(t * 14)) * 7, torsoX: Math.cos(t * 14) * 0.14 }),
  },
  {
    id: 'orion_sit',
    label: 'Orion IK: Ngồi Gọn (Sit)',
    group: 'lifelike',
    orionSkill: 'sit',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Orion gập 2 chân sau ngồi thăng bằng, ngẩng cao đầu quan sát',
    phaseNote: 'Sit posture 3-DOF IK',
    soundCues: [{ atSec: 0.2, sound: 'mutter' }],
    ledColor: () => 0xa78bfa,
    pose: (_t, p) => ({ hipsY: -12 * bell(p), torsoX: -0.28 * bell(p) }),
  },
  {
    id: 'orion_sleep',
    label: 'Orion IK: Nằm Nghỉ (Sleep)',
    group: 'lifelike',
    orionSkill: 'sleep',
    defaultDuration: 5.0,
    featured: true,
    defaultFx: 'none',
    description: 'Orion thu cả 4 chân áp sát sàn nghỉ ngơi và thở nhịp nhẹ',
    phaseNote: 'Nằm nghỉ tiết kiệm năng lượng',
    soundCues: [{ atSec: 0.25, sound: 'yawn' }],
    ledColor: () => 0x64748b,
    pose: (_t, p) => ({ hipsY: -18 * bell(p) }),
  },
  {
    id: 'orion_wave',
    label: 'Orion IK: Vẫy Chân Chào (Wave)',
    group: 'emotion',
    orionSkill: 'wave',
    defaultDuration: 3.2,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Orion dồn trọng tâm 3 chân, nhấc chân trước bên phải vẫy chào',
    phaseNote: 'Thăng bằng 3 chân + Vẫy chân trước',
    soundCues: [{ atSec: 0.25, sound: 'chirp' }],
    ledColor: () => 0x10b981,
    pose: (t, p) => ({ wingRZ: 0.9 * bell(p) + Math.sin(t * 11) * 0.22 }),
  },
  {
    id: 'orion_bow',
    label: 'Orion IK: Cúi Chào (Bow)',
    group: 'emotion',
    orionSkill: 'bow',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'hearts',
    description: 'Orion hạ thấp 2 chân trước, giữ thẳng chân sau cúi chào lịch sự',
    phaseNote: 'Play-bow quadruped pose',
    soundCues: [{ atSec: 0.2, sound: 'chime' }],
    ledColor: () => 0xf59e0b,
    pose: (_t, p) => ({ torsoX: 0.36 * bell(p), hipsY: -6 * bell(p) }),
  },
  {
    id: 'orion_dance',
    label: 'Orion IK: Nhảy Theo Nhịp (Dance)',
    group: 'special',
    orionSkill: 'dance',
    defaultDuration: 4.5,
    featured: true,
    defaultFx: 'confetti',
    description: 'Orion lắc hông, nhún 4 chân và đảo vai theo nhịp nhạc',
    phaseNote: 'Roll-Pitch-Yaw dance IK',
    soundCues: [{ atSec: 0.1, sound: 'chime' }],
    ledColor: () => 0xec4899,
    pose: (t) => ({ rootRotZ: Math.sin(t * 9) * 0.16, hipsY: Math.abs(Math.cos(t * 9)) * 6 }),
  },
  {
    id: 'orion_spin',
    label: 'Orion IK: Xoay Vòng Tại Chỗ (Spin)',
    group: 'motion',
    orionSkill: 'spin',
    defaultDuration: 2.8,
    featured: true,
    defaultFx: 'stars',
    description: 'Orion xoay tròn 360 độ tại chỗ với bước chân luân phiên 4 chân',
    phaseNote: 'In-place yaw spin IK',
    soundCues: [{ atSec: 0.1, sound: 'whoosh' }],
    ledColor: () => 0x38bdf8,
    pose: (_t, p) => ({ rootRotY: p * TAU }),
  },
  {
    id: 'orion_hop',
    label: 'Orion IK: Bật Nhảy (Hop)',
    group: 'motion',
    orionSkill: 'hop',
    defaultDuration: 2.4,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Orion nhún 4 lò xo chân rồi bật nhảy lên cao trên MuJoCo',
    phaseNote: 'Nhún lấy đà -> Bật nhảy -> Tiếp đất',
    soundCues: [{ atSec: 0.2, sound: 'whoosh' }, { atSec: 1.4, sound: 'land' }],
    ledColor: () => 0xa855f7,
    pose: (_t, p) => ({ rootY: Math.sin(p * Math.PI) * 30, hipsY: Math.sin(p * Math.PI) * 20 }),
  },
  {
    id: 'orion_recover',
    label: 'Orion IK: Ngã & Tự Đứng Dậy',
    group: 'motion',
    orionSkill: 'recover',
    defaultDuration: 3.6,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Mô phỏng Orion lật nghiêng rồi tự gập/duỗi 4 chân bật đứng dậy an toàn',
    phaseNote: 'Fall recovery IK sequence',
    soundCues: [{ atSec: 0.15, sound: 'flop_slide' }, { atSec: 2.2, sound: 'chime' }],
    ledColor: () => 0xf97316,
    pose: (_t, p) => ({ rootRotZ: Math.sin(p * Math.PI) * 1.1 }),
  },
  /* ===== 12 HOẠT ẢNH CHUYÊN BIỆT ĐA PHA CHO MICRODUCK ===== */
  // Nhóm A: Cảm xúc & Tương tác xã hội
  {
    id: 'egg_counting',
    label: 'Đếm Trứng Live App',
    group: 'lifelike',
    defaultDuration: 3.8,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Quay đầu điểm danh từng quả trứng Live Web App từ trái sang phải, gật đầu há mỏ đếm nhịp rồi vỗ cánh ăn mừng',
    phaseNote: 'Điểm danh 4 nhịp -> Há mỏ đếm -> Vỗ cánh reo vui',
    soundCues: [
      { atSec: 0.35, sound: 'beak_tap' },
      { atSec: 1.05, sound: 'beak_tap' },
      { atSec: 1.75, sound: 'beak_tap' },
      { atSec: 2.45, sound: 'curious' },
      { atSec: 3.15, sound: 'chirp' },
    ],
    ledColor: (_t, p) => (p < 0.78 ? 0xfbbf24 : 0x34d399),
    pose: (t, p) => {
      if (p < 0.78) {
        const uTotal = (p / 0.78) * 4;
        const idx = Math.min(3, Math.floor(uTotal));
        const u = uTotal - idx;
        const yawTargets = [-0.52, -0.18, 0.18, 0.52];
        const prevYaw = idx > 0 ? yawTargets[idx - 1] : 0;
        const curYaw = prevYaw + (yawTargets[idx] - prevYaw) * Math.min(1, u * 2.6);
        const nod = Math.sin(u * Math.PI);
        return {
          rootRotY: curYaw * 0.38,
          headY: curYaw,
          headX: 0.24 * nod,
          headZ: Math.sin(t * 4.2) * 0.06,
          neckX: 0.12 * nod,
          torsoX: 0.08 * nod,
          beak: 0.38 * nod,
          wingLZ: -0.34 * nod,
          wingRZ: 0.34 * nod,
          tailY: Math.sin(t * 9.5) * 0.18,
          hipsY: -3.5 * nod,
        };
      }
      const f = (p - 0.78) / 0.22;
      const hop = Math.sin(f * Math.PI);
      return {
        hipsY: 14 * hop,
        headX: -0.18 * hop,
        headY: Math.sin(f * Math.PI * 2) * 0.22,
        beak: 0.44 * hop,
        wingLZ: -0.78 * hop,
        wingRZ: 0.78 * hop,
        tailY: Math.sin(t * 16) * 0.28,
      };
    },
  },
  {
    id: 'curious_inspect',
    label: 'Tò Mò Quan Sát',
    group: 'emotion',
    defaultDuration: 2.5,
    featured: true,
    defaultFx: 'prop_question',
    description: 'Hạ gối, vươn cổ 15°, nghiêng đầu trái 25° rồi phải 20° hé mỏ dò hỏi',
    phaseNote: 'Quack? ở cuối pha | Đèn camera chớp chậm 2 lần',
    soundCues: [{ atSec: 0.58, sound: 'curious' }],
    ledColor: (t) => {
      if (t >= 0.45 && t < 0.72) return 0x38bdf8;
      if (t >= 1.15 && t < 1.42) return 0x38bdf8;
      return 0x1e293b;
    },
    pose: (t) => {
      const crouch = t < 0.6 ? seg(t, 0, 0.45) : t < 1.85 ? 1 : 1 - seg(t, 1.85, 2.5);
      let headZ = 0;
      let beak = 0;
      if (t >= 0.55 && t < 1.1) {
        headZ = seg(t, 0.55, 0.85) * 0.44;
      } else if (t >= 1.1 && t < 1.45) {
        headZ = lerp(0.44, -0.35, seg(t, 1.1, 1.38));
        beak = 0.14 * seg(t, 1.15, 1.35);
      } else if (t >= 1.45 && t < 1.85) {
        headZ = -0.35;
        beak = 0.14;
      } else if (t >= 1.85) {
        const back = seg(t, 1.85, 2.45);
        headZ = lerp(-0.35, 0, back);
        beak = lerp(0.14, 0, back);
      }
      return {
        hipsY: -6 * crouch,
        legLX: 0.22 * crouch,
        legRX: 0.22 * crouch,
        shinLX: -0.42 * crouch,
        shinRX: -0.42 * crouch,
        neckX: 0.26 * crouch,
        headX: -0.18 * crouch,
        headZ,
        beak,
      };
    },
  },
  {
    id: 'happy_wiggle',
    label: 'Vui Mừng Nhún Nhảy',
    group: 'emotion',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'prop_music',
    description: 'Nhún gối 2.5Hz, lắc hông, ngẩng đầu đóng-mở mỏ 4 nhịp rồi ưỡn ngực tự hào',
    phaseNote: 'Chuỗi líu ríu vui nhộn | Đèn xanh sáng liên tục',
    soundCues: [
      { atSec: 0.18, sound: 'chirp' },
      { atSec: 1.25, sound: 'chirp' },
    ],
    ledColor: () => 0x34d399,
    pose: (t) => {
      if (t < 2.25) {
        const fade = t < 0.25 ? t / 0.25 : 1;
        const bounce = (0.5 - 0.5 * Math.cos(t * TAU * 2.5)) * fade;
        const sway = Math.sin(t * TAU * 1.25) * fade;
        const chirpWave = t < 1.7 ? Math.max(0, Math.sin(t * TAU * 2.35)) * fade : 0;
        return {
          hipsY: -9 * bounce,
          legLX: 0.30 * bounce,
          legRX: 0.30 * bounce,
          shinLX: -0.58 * bounce,
          shinRX: -0.58 * bounce,
          torsoZ: sway * 0.16,
          rootRotZ: sway * 0.08,
          neckX: -0.14 * fade,
          headX: -0.18 * fade,
          beakUpper: -0.18 * chirpWave,
          beak: 0.32 * chirpWave,
        };
      }
      const hold = seg(t, 2.25, 2.6) * (1 - seg(t, 2.82, 3.0));
      return {
        torsoX: -0.16 * hold,
        neckX: -0.18 * hold,
        headX: -0.12 * hold,
        hipsY: 2 * hold,
      };
    },
  },
  {
    id: 'startled_hop',
    label: 'Giật Mình Nảy Bật',
    group: 'emotion',
    defaultDuration: 1.5,
    featured: true,
    defaultFx: 'prop_exclamation',
    description: 'Co gối rụt cổ lùi sau, mở to mỏ rồi bật đứng thẳng quét đầu trái-phải',
    phaseNote: 'Tiếng kêu giật mình sắc | Đèn đỏ chớp cảnh báo',
    soundCues: [{ atSec: 0.04, sound: 'squawk' }],
    ledColor: (t) => (t < 0.8 ? (Math.sin(t * 28) > 0 ? 0xef4444 : 0x7f1d1d) : 0xf59e0b),
    pose: (t) => {
      if (t < 0.28) {
        const k = seg(t, 0, 0.24);
        return {
          hipsY: -15 * k,
          hipsZ: -5 * k,
          legLX: 0.46 * k,
          legRX: 0.46 * k,
          shinLX: -0.86 * k,
          shinRX: -0.86 * k,
          neckX: -0.32 * k,
          headX: -0.22 * k,
          beakUpper: -0.34 * k,
          beak: 0.58 * k,
        };
      }
      if (t < 0.85) {
        const u = (t - 0.28) / 0.57;
        const hop = Math.sin(clamp01(u * 1.4) * Math.PI) * 28;
        const scan = Math.sin((t - 0.28) * 19) * 0.55;
        return {
          rootY: Math.max(0, hop),
          scaleY: u < 0.25 ? 0.14 : -0.05 * Math.sin(u * Math.PI),
          scaleX: u < 0.25 ? -0.06 : 0.04 * Math.sin(u * Math.PI),
          headY: scan,
          beak: 0.26 * (1 - u),
          beakUpper: -0.14 * (1 - u),
        };
      }
      const relax = 1 - seg(t, 0.85, 1.45);
      return {
        headY: Math.sin(0.57 * 19) * 0.35 * relax,
      };
    },
  },
  {
    id: 'shy_sit',
    label: 'Dỗi & Ngại Ngùng',
    group: 'emotion',
    defaultDuration: 4.0,
    featured: true,
    description: 'Ngồi xuống, rụt cổ xoay đầu né 35° rồi liếc nhẹ về giữa và quay đi',
    phaseNote: 'Lầm bầm trầm ngắt quãng | Đèn mờ dần',
    soundCues: [
      { atSec: 0.82, sound: 'mutter' },
      { atSec: 2.38, sound: 'mutter' },
    ],
    ledColor: (t) => (t < 0.7 ? 0x64748b : 0x1e293b),
    pose: (t) => {
      const sit = t < 0.7 ? seg(t, 0, 0.65) : t < 3.35 ? 1 : 1 - seg(t, 3.35, 3.98);
      let yaw = 0.61;
      if (t < 0.7) yaw = 0.61 * seg(t, 0.25, 0.7);
      else if (t >= 1.95 && t < 2.25) yaw = lerp(0.61, 0.12, seg(t, 1.95, 2.25));
      else if (t >= 2.25 && t < 2.55) yaw = lerp(0.12, 0.61, seg(t, 2.25, 2.55));
      else if (t >= 3.35) yaw = lerp(0.61, 0, seg(t, 3.35, 3.98));

      return {
        hipsY: -20.5 * sit,
        legLX: 0.78 * sit,
        legRX: 0.78 * sit,
        shinLX: -1.32 * sit,
        shinRX: -1.32 * sit,
        torsoX: 0.12 * sit,
        neckX: 0.28 * sit,
        headX: 0.20 * sit,
        headY: yaw,
        headZ: -0.14 * sit,
      };
    },
  },
  {
    id: 'polite_bow',
    label: 'Cúi Chào Lễ Phép',
    group: 'emotion',
    defaultDuration: 2.2,
    featured: true,
    description: 'Giữ chân trụ vững, đẩy nhẹ hông ra sau, gập cổ đầu 40° rồi ngẩng chào',
    phaseNote: '2 tiếng chào ngắn | Đèn chuyển xanh sang vàng ấm',
    soundCues: [{ atSec: 1.56, sound: 'quack' }],
    ledColor: (t) => (t < 1.55 ? 0x38bdf8 : 0xfbbf24),
    pose: (t) => {
      let bow = 0;
      if (t < 0.55) bow = seg(t, 0.1, 0.55);
      else if (t < 1.18) bow = 1;
      else if (t < 1.65) bow = 1 - seg(t, 1.18, 1.62);

      const greetSnap = t >= 1.55 && t < 2.15 ? bell((t - 1.55) / 0.6) : 0;
      return {
        hipsZ: -5.5 * bow,
        hipsY: -3.0 * bow,
        torsoX: 0.18 * bow - 0.08 * greetSnap,
        neckX: 0.42 * bow - 0.10 * greetSnap,
        headX: 0.28 * bow - 0.10 * greetSnap,
        legLX: -0.12 * bow,
        legRX: -0.12 * bow,
        beak: 0.22 * greetSnap,
        beakUpper: -0.08 * greetSnap,
      };
    },
  },

  // Nhóm B: Trạng thái chờ & Sinh học
  {
    id: 'idle_alive',
    label: 'Thở & Quan Sát Tự Nhiên',
    group: 'lifelike',
    defaultDuration: 6.5,
    featured: true,
    recommendedLoop: true,
    ambientLowFps: true,
    description: 'Nhún gối vi mô ±2° theo nhịp 3s, thỉnh thoảng gõ mỏ nhẹ 2 cái và ngó quanh',
    phaseNote: 'Gõ mỏ cực khẽ | Tiết kiệm CPU khi đứng yên',
    soundCues: [{ atSec: 2.25, sound: 'beak_tap' }],
    ledColor: () => 0xf59e0b,
    pose: (t) => {
      const breath = Math.sin((t * TAU) / 3.0);
      let beakTap = 0;
      if (t >= 2.2 && t < 2.95) {
        const sub = (t - 2.2) / 0.75;
        beakTap = Math.max(0, Math.sin(sub * TAU * 2)) * 0.17;
      }
      let lookYaw = 0;
      let lookRoll = 0;
      if (t >= 4.1 && t < 5.9) {
        const u = (t - 4.1) / 1.8;
        lookYaw = Math.sin(u * TAU) * 0.34 * bell(u);
        lookRoll = Math.sin(u * TAU) * 0.08 * bell(u);
      }
      return {
        hipsY: breath * 1.4,
        legLX: breath * 0.035,
        legRX: breath * 0.035,
        shinLX: -breath * 0.07,
        shinRX: -breath * 0.07,
        neckX: breath * 0.045,
        headX: -breath * 0.03 + beakTap * 0.28,
        headY: lookYaw,
        headZ: lookRoll,
        beak: beakTap,
      };
    },
  },
  {
    id: 'sleepy_doze',
    label: 'Ngủ Gật Thiu Thiu',
    group: 'lifelike',
    defaultDuration: 5.0,
    featured: true,
    recommendedLoop: true,
    ambientLowFps: true,
    defaultFx: 'prop_zzz',
    description: 'Ngồi xuống rũ cổ 15°->25°, giật mình ngẩng nhẹ một nhịp rồi gục ngủ thở chậm',
    phaseNote: 'Tiếng ngáp dài hạ tông | Đèn thở siêu chậm',
    soundCues: [{ atSec: 0.55, sound: 'yawn' }],
    ledColor: (t) => (Math.sin(t * 1.25) > 0 ? 0x312e81 : 0x0f172a),
    pose: (t) => {
      const sit = t < 0.7 ? seg(t, 0, 0.7) : 1;
      const breathSlow = Math.sin((t * TAU) / 5.0);
      let droop = 0.26;
      let yawnJaw = 0;
      if (t < 0.7) {
        droop = 0.26 * seg(t, 0.1, 0.7);
      } else if (t < 2.45) {
        droop = lerp(0.26, 0.44, seg(t, 0.7, 2.45));
      } else if (t >= 2.45 && t < 2.85) {
        // Giật mình ngẩng nhẹ lên rồi gục lại
        const jolt = bell((t - 2.45) / 0.4);
        droop = lerp(0.44, 0.08, jolt);
      } else {
        droop = lerp(0.44, 0.50, seg(t, 2.85, 3.6)) + breathSlow * 0.04;
      }
      if (t >= 0.48 && t < 1.35) {
        yawnJaw = bell((t - 0.48) / 0.87);
      }
      return {
        hipsY: -22 * sit,
        legLX: 0.86 * sit,
        legRX: 0.86 * sit,
        shinLX: -1.44 * sit,
        shinRX: -1.44 * sit,
        torsoX: (0.14 + breathSlow * 0.04) * sit,
        neckX: droop,
        headX: droop * 0.72,
        beakUpper: -0.22 * yawnJaw,
        beak: 0.42 * yawnJaw,
      };
    },
  },
  {
    id: 'wake_stretch',
    label: 'Thức Dậy Vươn Vai',
    group: 'lifelike',
    defaultDuration: 3.5,
    featured: true,
    description: 'Từ tư thế ngồi vươn cổ cao hết cỡ ngáp vươn vai, đứng dậy rồi lắc đầu tỉnh táo',
    phaseNote: 'Kèm tiếng vươn vai + kêu gọn | Đèn sáng dần',
    soundCues: [{ atSec: 0.25, sound: 'wake' }],
    ledColor: (t) => (t < 1.8 ? 0x64748b : 0x22d3ee),
    pose: (t) => {
      const sitFactor = t < 1.35 ? 1 : 1 - seg(t, 1.35, 2.2);
      const stretch = t < 1.55 ? bell(t / 1.55) : 0;
      const shakeHead = t >= 2.25 && t < 3.35 ? Math.sin((t - 2.25) * 14) * 0.42 * bell((t - 2.25) / 1.1) : 0;
      return {
        hipsY: -20 * sitFactor + 3 * stretch,
        legLX: 0.74 * sitFactor,
        legRX: 0.74 * sitFactor,
        shinLX: -1.28 * sitFactor,
        shinRX: -1.28 * sitFactor,
        scaleY: 0.11 * stretch,
        scaleX: -0.04 * stretch,
        torsoX: -0.14 * stretch,
        neckX: -0.44 * stretch,
        headX: -0.26 * stretch,
        headY: shakeHead,
        headZ: -shakeHead * 0.22,
        beakUpper: -0.40 * stretch,
        beak: 0.65 * stretch,
      };
    },
  },

  // Nhóm C: Tương tác Vật lý & Vui nhộn
  {
    id: 'stalking_crouch',
    label: 'Rình Mồi Rón Rén',
    group: 'motion',
    defaultDuration: 3.6,
    featured: true,
    recommendedLoop: true,
    description: 'Hạ trọng tâm sâu, bước rón rén chậm, khóa góc đầu phẳng tuyệt đối hướng mục tiêu',
    phaseNote: 'Tiếng rù trầm tập trung | Đèn cam rực',
    soundCues: [
      { atSec: 0.15, sound: 'purr' },
      { atSec: 1.9, sound: 'purr' },
    ],
    ledColor: () => 0xf97316,
    pose: (t, p) => {
      const ramp = t < 0.4 ? seg(t, 0, 0.4) : t > 3.25 ? 1 - seg(t, 3.25, 3.6) : 1;
      const step = Math.sin(t * 3.5);
      const torsoPitch = 0.34 * ramp;
      const neckPitch = 0.22 * ramp;
      return {
        hipsY: -20 * ramp,
        rootX: Math.sin(p * TAU) * 7 * ramp,
        torsoX: torsoPitch,
        torsoZ: step * 0.04 * ramp,
        neckX: neckPitch,
        // Bù ngược hoàn toàn góc nghiêng lưng + cổ để đầu phẳng tuyệt đối nhìn thẳng
        headX: -(torsoPitch + neckPitch) - 0.06 * ramp,
        legLX: (0.72 + step * 0.18) * ramp,
        legRX: (0.72 - step * 0.18) * ramp,
        shinLX: (-1.30 - step * 0.24) * ramp,
        shinRX: (-1.30 + step * 0.24) * ramp,
      };
    },
  },
  {
    id: 'proud_carry',
    label: 'Khoe Chiến Lợi Phẩm',
    group: 'motion',
    defaultDuration: 3.4,
    featured: true,
    recommendedLoop: true,
    defaultFx: 'prop_trophy',
    description: 'Ưỡn ngực, nâng cổ cao 15°, bước lạch bạch lắc hông rõ rệt như đang tha đồ khoe',
    phaseNote: 'Quạc tự hào hơi nghẹt mỏ | Đèn vàng kim',
    soundCues: [
      { atSec: 0.45, sound: 'muffled_quack' },
      { atSec: 1.95, sound: 'muffled_quack' },
    ],
    ledColor: () => 0xfacc15,
    pose: (t, p) => {
      const ramp = t < 0.3 ? seg(t, 0, 0.3) : t > 3.1 ? 1 - seg(t, 3.1, 3.4) : 1;
      const waddle = Math.sin(t * 7.2);
      const step = Math.sin(t * 7.2);
      return {
        torsoX: -0.18 * ramp,
        torsoZ: waddle * 0.20 * ramp,
        rootRotZ: waddle * 0.11 * ramp,
        rootX: Math.sin(p * TAU) * 9 * ramp,
        hipsY: Math.abs(waddle) * 5.5 * ramp,
        neckX: -0.26 * ramp,
        headX: 0.10 * ramp,
        headZ: -waddle * 0.10 * ramp,
        legLX: step * 0.32 * ramp,
        legRX: -step * 0.32 * ramp,
        shinLX: -Math.max(0, step) * 0.30 * ramp,
        shinRX: -Math.max(0, -step) * 0.30 * ramp,
        beakUpper: -0.06 * ramp,
        beak: 0.10 * ramp,
      };
    },
  },
  {
    id: 'dramatic_flop',
    label: 'Ăn Vạ / Giả Chết',
    group: 'motion',
    defaultDuration: 4.5,
    featured: true,
    description: 'Rướn cổ ngã lăn ra sàn, quẫy nhẹ hai chân 1.5s rồi tự bật dậy như lò xo',
    phaseNote: 'Trượt tông weee-ooo + tiếng ngã + bật dậy | Đèn tắt rồi sáng lại',
    soundCues: [
      { atSec: 0.42, sound: 'flop_slide' },
      { atSec: 1.16, sound: 'land' },
      { atSec: 3.10, sound: 'jump' },
    ],
    ledColor: (t) => (t >= 1.1 && t < 3.05 ? 0x0f172a : t >= 3.05 ? 0x38bdf8 : 0xf59e0b),
    pose: (t) => {
      // Pha 1 (0 - 0.55s): Đứng khựng, rướn cổ ra sau
      if (t < 0.55) {
        const k = seg(t, 0, 0.50);
        return {
          neckX: -0.42 * k,
          headX: -0.34 * k,
          torsoX: -0.18 * k,
          beakUpper: -0.25 * k,
          beak: 0.40 * k,
        };
      }
      // Pha 2 (0.55 - 1.25s): Ngã nghiêng có kiểm soát lên mặt sàn (không tụt xuống taskbar)
      if (t < 1.25) {
        const f = seg(t, 0.55, 1.20);
        return {
          rootRotZ: 1.48 * f,
          rootY: 16 * f,
          hipsY: 0,
          neckX: lerp(-0.42, 0.25, f),
          headX: lerp(-0.34, 0.22, f),
          beak: lerp(0.40, 0.22, f),
        };
      }
      // Pha 3 (1.25 - 2.95s): Nằm ăn vạ & quẫy nhẹ hai chân > 1.5s
      if (t < 2.95) {
        const kick = Math.sin((t - 1.25) * 14);
        return {
          rootRotZ: 1.48 + kick * 0.04,
          rootY: 16,
          hipsY: 0,
          neckX: 0.25,
          headX: 0.22,
          legLX: 0.25 + kick * 0.50,
          legRX: 0.25 - kick * 0.50,
          shinLX: -0.42 - Math.abs(kick) * 0.35,
          shinRX: -0.42 - Math.abs(kick) * 0.35,
          beak: 0.22,
        };
      }
      // Pha 4 (2.95 - 4.5s): Bật dậy (Get back up)
      const getUp = seg(t, 2.95, 3.85);
      const bounce = t >= 3.15 && t < 4.05 ? bell((t - 3.15) / 0.9) * 20 : 0;
      const squash = t >= 3.85 && t < 4.25 ? bell((t - 3.85) / 0.4) * 0.12 : 0;
      return {
        rootRotZ: lerp(1.48, 0, getUp),
        rootY: lerp(16, 0, getUp) + bounce,
        hipsY: 0,
        scaleY: -squash,
        scaleX: squash * 0.65,
        neckX: lerp(0.25, 0, getUp),
        headX: lerp(0.22, 0, getUp),
      };
    },
  },

  /* ===== KHO HOẠT ẢNH NHANH CHO TOOL / GIAO DIỆN ===== */
  {
    id: 'nod',
    label: 'Gật Đầu Đồng Ý',
    group: 'emotion',
    defaultDuration: 1.4,
    description: 'Gật đầu nhịp nhàng 3 lần',
    pose: (t) => ({ headX: Math.max(0, Math.sin(t * 13)) * 0.32, torsoX: Math.max(0, Math.sin(t * 13)) * 0.05 }),
  },
  {
    id: 'head_shake',
    label: 'Lắc Đầu Từ Chối',
    group: 'emotion',
    defaultDuration: 1.3,
    description: 'Lắc đầu qua lại nhanh',
    pose: (t, p) => ({ headY: Math.sin(t * 17) * 0.48 * (1 - p * 0.6), torsoZ: Math.sin(t * 17) * 0.04 }),
  },
  {
    id: 'hop',
    label: 'Nhảy Chân Sáo',
    group: 'motion',
    defaultDuration: 1.5,
    description: '3 cú bật nhảy vui vẻ có co giãn đàn hồi',
    pose: (_t, p) => {
      const ph = (p * 3) % 1;
      const h = Math.sin(ph * Math.PI);
      const land = ph < 0.12 || ph > 0.88 ? 1 : 0;
      return {
        rootY: h * 30,
        scaleY: land ? -0.1 : h * 0.06,
        scaleX: land ? 0.08 : -h * 0.03,
        legLX: -h * 0.35,
        legRX: -h * 0.35,
      };
    },
  },
  {
    id: 'victory',
    label: 'Ăn Mừng Chiến Thắng',
    group: 'special',
    defaultDuration: 1.6,
    defaultFx: 'prop_trophy',
    description: 'Bật cao và xoay 360 độ trên không',
    pose: (_t, p) => ({
      rootY: bell(p) * 72,
      rootRotY: easeInOut(THREE.MathUtils.clamp((p - 0.1) / 0.75, 0, 1)) * TAU,
      headX: -0.25 * bell(p),
      scaleY: p < 0.08 ? -0.14 : p > 0.92 ? -0.1 : 0.05 * bell(p),
    }),
  },
  {
    id: 'bow',
    label: 'Cúi Gập Người Nhanh',
    group: 'emotion',
    defaultDuration: 1.8,
    description: 'Cúi gập người nhanh',
    pose: (_t, p) => ({ torsoX: bell(p) * 0.6, headX: bell(p) * 0.4, rootY: -bell(p) * 6 }),
  },
  {
    id: 'think',
    label: 'Suy Nghĩ Trầm Tư',
    group: 'work',
    defaultDuration: 2.6,
    defaultFx: 'prop_pipe',
    description: 'Nghiêng đầu, lắc lư chậm như đang tính toán',
    pose: (t) => ({
      headZ: 0.3,
      neckX: 0.12,
      headX: -0.14 + Math.sin(t * 2.2) * 0.04,
      headY: Math.sin(t * 1.1) * 0.18,
      rootRotZ: Math.sin(t * 1.6) * 0.05,
    }),
  },
  {
    id: 'shiver',
    label: 'Run Rẩy Sợ Hãi',
    group: 'emotion',
    defaultDuration: 1.4,
    description: 'Run cầm cập, thu người lại',
    pose: (t) => ({
      rootX: Math.sin(t * 62) * 2.0,
      rootRotZ: Math.sin(t * 47) * 0.035,
      scaleY: -0.05,
      scaleX: 0.03,
      headX: 0.2,
    }),
  },
  {
    id: 'typing',
    label: 'Gõ Phím Hacker',
    group: 'work',
    defaultDuration: 2.4,
    description: 'Cúi đầu gõ phím liên hồi, chân nhịp',
    pose: (t) => ({
      headX: 0.2 + Math.sin(t * 22) * 0.07,
      torsoX: 0.14,
      legLX: Math.max(0, Math.sin(t * 10)) * 0.22,
      legRX: Math.max(0, -Math.sin(t * 10)) * 0.22,
      beak: Math.abs(Math.sin(t * 9)) * 0.08,
    }),
  },
  {
    id: 'peek',
    label: 'Ngó Nghiêng Quan Sát',
    group: 'work',
    defaultDuration: 2.2,
    description: 'Xoay người ngó trái ngó phải',
    pose: (t) => ({ headY: Math.sin(t * 3.4) * 0.62, rootRotY: Math.sin(t * 3.4) * 0.26, headX: -0.08 }),
  },
  {
    id: 'surprise',
    label: 'Ngạc Nhiên Nhảy Bật',
    group: 'emotion',
    defaultDuration: 1.1,
    defaultFx: 'prop_exclamation',
    description: 'Bật nảy lên, mỏ há to',
    pose: (_t, p) => ({
      rootY: p < 0.4 ? Math.sin((p / 0.4) * Math.PI) * 46 : 0,
      scaleY: p < 0.1 ? 0.18 : p > 0.4 && p < 0.5 ? -0.12 : 0,
      headX: -0.32 * bell(p),
      beak: 0.45 * bell(p),
    }),
  },
  {
    id: 'sad',
    label: 'Buồn Xìu Ỉu Xìu',
    group: 'emotion',
    defaultDuration: 2.4,
    description: 'Cúi gằm mặt, thân xẹp xuống',
    pose: (t) => ({ torsoX: 0.26, headX: 0.46 + Math.sin(t * 1.4) * 0.03, scaleY: -0.06, rootY: -4 }),
  },
  {
    id: 'twirl',
    label: 'Xoay Vòng Ballet',
    group: 'motion',
    defaultDuration: 1.3,
    description: 'Xoay tròn 360 độ tại chỗ',
    pose: (_t, p) => ({ rootRotY: easeInOut(p) * TAU, rootY: bell(p) * 8 }),
  },
  {
    id: 'heartbeat',
    label: 'Tim Đập Rộn Ràng',
    group: 'lifelike',
    defaultDuration: 2.0,
    description: 'Phập phồng như nhịp tim',
    pose: (t) => {
      const beat = Math.pow(Math.max(0, Math.sin(t * TAU * 1.6)), 6) * 0.09;
      return { scaleX: beat, scaleY: beat, headX: -0.06 };
    },
  },
  {
    id: 'sneeze',
    label: 'Hắt Xì Hơi',
    group: 'lifelike',
    defaultDuration: 1.5,
    description: 'Ngửa ra lấy đà rồi hắt xì bật tới',
    pose: (_t, p) => {
      if (p < 0.6) {
        const k = p / 0.6;
        return { headX: -0.4 * k, torsoX: -0.12 * k, beak: 0.25 * k, scaleY: 0.05 * k };
      }
      const k = 1 - (p - 0.6) / 0.4;
      return { headX: 0.55 * k, torsoX: 0.2 * k, rootX: 6 * k, beak: 0.5 * k, scaleY: -0.08 * k };
    },
  },
  {
    id: 'groove',
    label: 'Lắc Lư Groove',
    group: 'motion',
    defaultDuration: 2.6,
    description: 'Đung đưa theo điệu nhạc tưởng tượng',
    pose: (t) => ({
      rootX: Math.sin(t * 4) * 10,
      rootRotZ: Math.sin(t * 8) * 0.08,
      headY: Math.sin(t * 4) * 0.22,
      rootY: Math.abs(Math.sin(t * 8)) * 5,
    }),
  },
  {
    id: 'chomp',
    label: 'Đớp Đớp Thèm Ăn',
    group: 'emotion',
    defaultDuration: 1.6,
    description: 'Há mỏ đớp liên tục',
    pose: (t) => ({ beak: Math.abs(Math.sin(t * 14)) * 0.62, headX: Math.sin(t * 14) * 0.1 - 0.08 }),
  },
  {
    id: 'stretch',
    label: 'Duỗi Thân Nhanh',
    group: 'lifelike',
    defaultDuration: 2.2,
    description: 'Duỗi người cao lên rồi thả lỏng',
    pose: (_t, p) => ({
      rootY: bell(p) * 10,
      hipsY: bell(p) * 5,
      scaleY: bell(p) * 0.13,
      scaleX: -bell(p) * 0.05,
      neckX: -bell(p) * 0.32,
      headX: -bell(p) * 0.42,
      legLX: -bell(p) * 0.14,
      legRX: -bell(p) * 0.14,
      shinLX: bell(p) * 0.12,
      shinRX: bell(p) * 0.12,
      beak: bell(p) * 0.16,
      armLZ: bell(p) * 1.2,
      armRZ: -bell(p) * 1.2,
    }),
  },
  {
    id: 'front_flip',
    label: 'Lộn Nhào Mini',
    group: 'special',
    defaultDuration: 1.2,
    description: 'Bật lên lộn một vòng ra trước',
    pose: (_t, p) => ({
      rootY: bell(p) * 96,
      hipsY: bell(p) * 14,
      rootRotX: easeInOut(THREE.MathUtils.clamp((p - 0.12) / 0.72, 0, 1)) * TAU,
      scaleY: p < 0.1 ? -0.14 : p > 0.9 ? -0.1 : 0,
    }),
  },
  {
    id: 'circle_somersault',
    label: 'Nhảy Lộn Vòng Tròn',
    group: 'special',
    defaultDuration: 1.95,
    featured: true,
    defaultFx: 'confetti',
    description: 'Nhún lấy đà, bật bay vẽ một quỹ đạo hình tròn hoàn hảo trên không kèm lộn nhào 360 độ và đáp đất đàn hồi',
    phaseNote: 'Quỹ đạo hình tròn 360° | Lộn nhào trên không | Sóng chấn hạ cánh',
    soundCues: [
      { atSec: 0.26, sound: 'jump' },
      { atSec: 0.62, sound: 'whoosh' },
      { atSec: 1.46, sound: 'land' },
      { atSec: 1.62, sound: 'chime' },
    ],
    ledColor: (t) => (t < 1.45 ? 0x38bdf8 : 0x34d399),
    pose: (t) => {
      if (t < 0.28) {
        const k = seg(t, 0, 0.26);
        return {
          hipsY: -15 * k,
          torsoX: 0.22 * k,
          legLX: 0.48 * k,
          legRX: 0.48 * k,
          shinLX: -0.88 * k,
          shinRX: -0.88 * k,
          wingLZ: 0.35 * k,
          wingRZ: -0.35 * k,
          scaleY: -0.15 * k,
          scaleX: 0.11 * k,
        };
      }
      if (t < 1.45) {
        const u = (t - 0.28) / 1.17;
        const theta = u * TAU;
        const arc = Math.sin(u * Math.PI);
        const tuck = bell(u);
        return {
          rootX: Math.sin(theta) * 56,
          rootY: (1 - Math.cos(theta)) * 72,
          hipsY: 12 * arc,
          rootRotX: -easeInOut(u) * TAU,
          rootRotZ: Math.sin(theta) * 0.22,
          legLX: 0.68 * tuck,
          legRX: 0.68 * tuck,
          shinLX: -1.15 * tuck,
          shinRX: -1.15 * tuck,
          wingLZ: -1.25 * arc + Math.sin(t * 26) * 0.22 * arc,
          wingRZ: 1.25 * arc - Math.sin(t * 26) * 0.22 * arc,
          neckX: -0.25 * arc,
          headX: -0.2 * arc,
          beak: 0.3 * arc,
          scaleY: 0.08 * arc,
        };
      }
      const settle = bell((t - 1.45) / 0.5);
      return {
        hipsY: -10 * settle,
        legLX: 0.28 * settle,
        legRX: 0.28 * settle,
        shinLX: -0.52 * settle,
        shinRX: -0.52 * settle,
        scaleY: -0.12 * settle,
        scaleX: 0.09 * settle,
        wingLZ: -0.45 * settle,
        wingRZ: 0.45 * settle,
        tailY: Math.sin(t * 22) * 0.38 * settle,
      };
    },
  },
  {
    id: 'super_high_jump',
    label: 'Nhảy Vọt Lên Cao',
    group: 'special',
    defaultDuration: 2.2,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Nén lò xo sâu lấy lực, bật vọt lên rất cao, vỗ cánh giữ thăng bằng trên đỉnh không trung rồi hạ cánh nảy đàn hồi',
    phaseNote: 'Nén lấy đà | Bật vọt tầm cao | Vẫy cánh trên đỉnh | Tiếp đất chấn động',
    soundCues: [
      { atSec: 0.34, sound: 'jump' },
      { atSec: 0.72, sound: 'whoosh' },
      { atSec: 1.66, sound: 'land' },
      { atSec: 1.78, sound: 'chime' },
    ],
    ledColor: (t) => (t < 0.36 ? 0xf59e0b : t < 1.66 ? 0xa855f7 : 0x10b981),
    pose: (t) => {
      if (t < 0.36) {
        const k = seg(t, 0, 0.34);
        const shake = Math.sin(t * 48) * 2.2 * k;
        return {
          rootX: shake,
          hipsY: -18 * k,
          torsoX: 0.26 * k,
          legLX: 0.58 * k,
          legRX: 0.58 * k,
          shinLX: -1.05 * k,
          shinRX: -1.05 * k,
          wingLZ: 0.45 * k,
          wingRZ: -0.45 * k,
          scaleY: -0.18 * k,
          scaleX: 0.14 * k,
        };
      }
      if (t < 1.66) {
        const u = (t - 0.36) / 1.3;
        const arc = Math.pow(Math.sin(u * Math.PI), 0.74);
        const apexHover = bell(THREE.MathUtils.clamp((u - 0.25) / 0.5, 0, 1));
        const flap = Math.sin(t * 28) * 0.45 * apexHover;
        return {
          rootY: arc * 188,
          hipsY: 16 * arc,
          rootRotY: easeInOut(THREE.MathUtils.clamp((u - 0.18) / 0.64, 0, 1)) * TAU,
          rootRotX: -0.18 * Math.sin(u * TAU),
          legLX: -0.35 * arc + 0.45 * apexHover,
          legRX: -0.35 * arc + 0.45 * apexHover,
          shinLX: -0.65 * apexHover,
          shinRX: -0.65 * apexHover,
          wingLZ: -1.35 * arc + flap,
          wingRZ: 1.35 * arc - flap,
          neckX: -0.34 * arc,
          headX: -0.28 * arc,
          beak: 0.36 * apexHover,
          beakUpper: -0.18 * apexHover,
          scaleY: 0.14 * (1 - apexHover) * arc,
          scaleX: -0.07 * (1 - apexHover) * arc,
        };
      }
      const pLand = (t - 1.66) / 0.54;
      const bounce1 = bell(Math.min(1, pLand / 0.55));
      const bounce2 = pLand > 0.55 ? bell((pLand - 0.55) / 0.45) * 0.4 : 0;
      const squash = bounce1 + bounce2;
      return {
        hipsY: -14 * bounce1 - 5 * bounce2,
        legLX: 0.42 * squash,
        legRX: 0.42 * squash,
        shinLX: -0.78 * squash,
        shinRX: -0.78 * squash,
        scaleY: -0.16 * bounce1 - 0.06 * bounce2,
        scaleX: 0.12 * bounce1 + 0.05 * bounce2,
        wingLZ: -0.5 * bounce1,
        wingRZ: 0.5 * bounce1,
        tailY: Math.sin(t * 24) * 0.4 * squash,
      };
    },
  },
  {
    id: 'jelly',
    label: 'Rung Thạch Jelly',
    group: 'motion',
    defaultDuration: 1.2,
    description: 'Co giãn đàn hồi như thạch',
    pose: (t, p) => {
      const w = Math.sin(t * 19) * 0.12 * (1 - p);
      return { scaleX: w, scaleY: -w };
    },
  },
  {
    id: 'levitate',
    label: 'Bay Lơ Lửng Thiền',
    group: 'special',
    defaultDuration: 3.0,
    description: 'Nổi lên lơ lửng nhẹ nhàng',
    pose: (t, p) => ({
      rootY: bell(Math.min(1, p * 1.0)) * (20 + Math.sin(t * 3) * 6),
      rootRotZ: Math.sin(t * 2) * 0.05,
      legLX: 0.5 * bell(p),
      legRX: 0.5 * bell(p),
    }),
  },
  {
    id: 'scan_look',
    label: 'Quét Mắt Toàn Cảnh',
    group: 'work',
    defaultDuration: 2.4,
    defaultFx: 'prop_magnifier',
    description: 'Quay đầu rà soát mọi hướng',
    pose: (t) => ({ headY: Math.sin(t * 5.5) * 0.7, headX: Math.cos(t * 3.2) * 0.22, neckX: Math.sin(t * 2.5) * 0.14 }),
  },
  {
    id: 'facepalm',
    label: 'Ôm Đầu Thất Vọng',
    group: 'emotion',
    defaultDuration: 1.8,
    description: 'Gục đầu, lắc nhẹ thất vọng',
    pose: (t, p) => ({
      headX: 0.5 * bell(p),
      headY: Math.sin(t * 6) * 0.14 * bell(p),
      torsoX: 0.18 * bell(p),
      rootY: -5 * bell(p),
    }),
  },
  {
    id: 'cheer',
    label: 'Cổ Vũ Nhiệt Tình',
    group: 'special',
    defaultDuration: 2.0,
    defaultFx: 'prop_music',
    description: 'Nhún nhảy liên tục, ngẩng cao đầu',
    pose: (t) => ({
      rootY: Math.abs(Math.sin(t * 9)) * 18,
      hipsY: Math.abs(Math.sin(t * 9)) * 7,
      legLX: Math.sin(t * 9) * 0.22,
      legRX: -Math.sin(t * 9) * 0.22,
      shinLX: -Math.max(0, Math.sin(t * 9)) * 0.28,
      shinRX: -Math.max(0, -Math.sin(t * 9)) * 0.28,
      neckX: -0.22,
      headX: -0.3,
      beak: Math.abs(Math.sin(t * 9)) * 0.28,
      beakUpper: -Math.abs(Math.sin(t * 9)) * 0.12,
      rootRotZ: Math.sin(t * 4.5) * 0.1,
      armLZ: 1.4 + Math.sin(t * 9) * 0.3,
      armRZ: -1.4 - Math.sin(t * 9) * 0.3,
    }),
  },

  /* ===== 8 HOẠT ẢNH MỚI KÈM HIỆU ỨNG 3D PROPS & THỜI TIẾT ===== */
  {
    id: 'reading_study',
    label: 'Đọc Sách Nghiên Cứu',
    group: 'work',
    defaultDuration: 3.8,
    featured: true,
    defaultFx: 'prop_books',
    description: 'Cúi đầu đọc 3 cuốn sách bay lơ lửng, gõ mỏ suy ngẫm theo từng trang',
    phaseNote: 'Kèm 3 cuốn sách 3D xoay quanh | Tiếng gõ mỏ khẽ',
    soundCues: [
      { atSec: 0.6, sound: 'beak_tap' },
      { atSec: 2.3, sound: 'beak_tap' },
    ],
    ledColor: () => 0x6366f1,
    pose: (t) => {
      const scan = Math.sin(t * 2.4) * 0.26;
      const nod = Math.max(0, Math.sin(t * 4.5)) * 0.08;
      return {
        hipsY: -5,
        legLX: 0.18,
        legRX: 0.18,
        shinLX: -0.34,
        shinRX: -0.34,
        torsoX: 0.14,
        neckX: 0.22,
        headX: 0.16 + nod,
        headY: scan,
        beak: Math.abs(Math.sin(t * 5.2)) * 0.09,
      };
    },
  },
  {
    id: 'pipe_ponder',
    label: 'Hút Tẩu Suy Ngẫm',
    group: 'work',
    defaultDuration: 4.0,
    featured: true,
    defaultFx: 'prop_pipe',
    description: 'Ngậm tẩu thuốc gỗ cổ điển, nhả khói vòng tròn trầm tư như thám tử',
    phaseNote: 'Kèm tẩu thuốc 3D + vòng khói bay | Đèn hổ phách trầm',
    soundCues: [{ atSec: 0.5, sound: 'mutter' }],
    ledColor: () => 0xd97706,
    pose: (t) => {
      const puff = Math.max(0, Math.sin(t * 2.1));
      return {
        torsoX: -0.10,
        neckX: -0.12 - puff * 0.08,
        headX: -0.08 - puff * 0.06,
        headY: Math.sin(t * 0.9) * 0.18,
        headZ: 0.12,
        beak: 0.10 + puff * 0.06,
      };
    },
  },
  {
    id: 'eureka_idea',
    label: 'Loé Sáng Ý Tưởng',
    group: 'emotion',
    defaultDuration: 2.4,
    featured: true,
    defaultFx: 'prop_lightbulb',
    description: 'Nhíu suy nghĩ rồi bật nảy người phấn khích khi bóng đèn 3D sáng rực trên đầu',
    phaseNote: 'Kèm bóng đèn 3D phát sáng | Chuông ting thành công',
    soundCues: [{ atSec: 0.45, sound: 'chime' }],
    ledColor: (t) => (t >= 0.4 ? 0xfacc15 : 0x38bdf8),
    pose: (t) => {
      if (t < 0.42) {
        const k = seg(t, 0, 0.4);
        return { hipsY: -8 * k, legLX: 0.28 * k, legRX: 0.28 * k, shinLX: -0.52 * k, shinRX: -0.52 * k, headX: 0.2 * k };
      }
      const u = (t - 0.42) / 1.98;
      const pop = t < 0.9 ? bell((t - 0.42) / 0.48) * 32 : 0;
      return {
        rootY: pop,
        hipsY: 4 * bell(u),
        torsoX: -0.14 * bell(u),
        neckX: -0.24 * bell(u),
        headX: -0.22 * bell(u),
        beakUpper: -0.16 * bell(u),
        beak: 0.30 * bell(u),
      };
    },
  },
  {
    id: 'coffee_sip',
    label: 'Thư Giãn Cà Phê',
    group: 'lifelike',
    defaultDuration: 3.4,
    featured: true,
    defaultFx: 'prop_coffee',
    description: 'Hơi cúi nhấp cà phê nóng hổi, gật gù thưởng thức giữa giờ làm việc',
    phaseNote: 'Kèm tách cà phê bốc khói 3D | Âm thanh thư thái',
    soundCues: [
      { atSec: 0.9, sound: 'mutter' },
      { atSec: 2.35, sound: 'chirp' },
    ],
    ledColor: () => 0xfbbf24,
    pose: (t) => {
      const sip = t >= 0.6 && t < 1.65 ? bell((t - 0.6) / 1.05) : 0;
      const sway = Math.sin(t * 2.2) * 0.06;
      return {
        torsoX: 0.14 * sip,
        neckX: 0.24 * sip,
        headX: 0.18 * sip + Math.sin(t * 4.5) * 0.04,
        headY: -0.28 * sip,
        rootRotZ: sway,
        beak: 0.18 * sip,
      };
    },
  },
  {
    id: 'detective_scan',
    label: 'Soi Kính Lúp Thám Tử',
    group: 'work',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'prop_magnifier',
    description: 'Cúi người đưa kính lúp quét trái phải tìm manh mối trên màn hình',
    phaseNote: 'Kèm kính lúp 3D quét màn hình | Đèn cyan dò tìm',
    soundCues: [{ atSec: 0.3, sound: 'curious' }],
    ledColor: () => 0x06b6d4,
    pose: (t) => {
      const sweep = Math.sin(t * 2.5);
      return {
        hipsY: -8,
        legLX: 0.28,
        legRX: 0.28,
        shinLX: -0.54,
        shinRX: -0.54,
        torsoX: 0.22,
        neckX: 0.26,
        headX: -0.14,
        headY: sweep * 0.42,
        headZ: -sweep * 0.12,
      };
    },
  },
  {
    id: 'weather_shiver',
    label: 'Co Ro Trời Lạnh',
    group: 'lifelike',
    defaultDuration: 3.0,
    featured: true,
    description: 'Rụt cổ rùng mình lắc nhẹ giữ ấm khi nhiệt độ xuống thấp / trời tuyết',
    phaseNote: 'Tự kích khi thời tiết chuyển Lạnh / Tuyết | Đèn xanh băng',
    soundCues: [{ atSec: 0.4, sound: 'mutter' }],
    ledColor: () => 0x7dd3fc,
    pose: (t, p) => {
      const vib = Math.sin(t * 36) * 0.05 * bell(p);
      return {
        hipsY: -10 * bell(p),
        legLX: 0.34 * bell(p),
        legRX: 0.34 * bell(p),
        shinLX: -0.64 * bell(p),
        shinRX: -0.64 * bell(p),
        torsoX: 0.16 * bell(p),
        neckX: 0.28 * bell(p),
        headX: 0.14 * bell(p),
        rootX: Math.sin(t * 42) * 1.8 * bell(p),
        rootRotZ: vib,
      };
    },
  },
  {
    id: 'weather_breeze',
    label: 'Nghiêng Mình Đón Gió',
    group: 'motion',
    defaultDuration: 3.0,
    featured: true,
    description: 'Chống chân vững và nghiêng người nhịp nhàng theo luồng gió thổi mạnh',
    phaseNote: 'Tự kích khi thời tiết Gió mạnh | Tiếng gió vút',
    soundCues: [{ atSec: 0.35, sound: 'whoosh' }],
    ledColor: () => 0x38bdf8,
    pose: (t, p) => {
      const gust = Math.sin(t * 3.8) * 0.14 * bell(p);
      return {
        hipsY: -5 * bell(p),
        legLX: 0.20 * bell(p),
        legRX: 0.20 * bell(p),
        shinLX: -0.38 * bell(p),
        shinRX: -0.38 * bell(p),
        torsoZ: 0.16 * bell(p) + gust,
        rootRotZ: 0.10 * bell(p) + gust * 0.5,
        headZ: -0.14 * bell(p),
      };
    },
  },
  {
    id: 'weather_sunbathe',
    label: 'Tắm Nắng Khoan Khoái',
    group: 'lifelike',
    defaultDuration: 3.2,
    featured: true,
    description: 'Ngẩng đầu đón nắng ấm, vươn cổ thư giãn và hé mỏ cười tươi',
    phaseNote: 'Tự kích khi trời Nắng / Quang đãng | Líu ríu vui',
    soundCues: [{ atSec: 0.6, sound: 'chirp' }],
    ledColor: () => 0xfacc15,
    pose: (t, p) => {
      const bask = bell(p);
      return {
        torsoX: -0.16 * bask,
        neckX: -0.28 * bask,
        headX: -0.22 * bask,
        headY: Math.sin(t * 1.8) * 0.24 * bask,
        beakUpper: -0.12 * bask,
        beak: 0.20 * bask,
        hipsY: Math.sin(t * 2.5) * 1.5,
      };
    },
  },

  /* ===== 8 HOẠT ẢNH THẾ HỆ MỚI (CÁNH CYBER, ĐUÔI BIỂU CẢM & PHẢN ỨNG NGỮ CẢNH AI) ===== */
  {
    id: 'ai_thinking_orbit',
    label: 'Suy Luận AI Đa Luồng',
    group: 'work',
    defaultDuration: 3.2,
    featured: true,
    recommendedLoop: true,
    defaultFx: 'prop_hologram',
    description: 'Nghiêng đầu nhịp nhàng, gõ mỏ suy luận, nhấp cánh cyber & đổi đèn tím-cyan khi AI đang suy nghĩ',
    phaseNote: 'Tự kích khi LLM bắt đầu suy nghĩ | Đèn tím-cyan luân phiên',
    soundCues: [{ atSec: 0.75, sound: 'beak_tap' }],
    ledColor: (t) => (Math.sin(t * 4.5) > 0 ? 0xa855f7 : 0x06b6d4),
    pose: (t) => {
      const sway = Math.sin((t * TAU) / 3.2);
      const pulse = Math.sin((t * TAU) / 1.6);
      const tap = t % 1.6 < 0.32 ? Math.max(0, Math.sin(((t % 1.6) / 0.32) * Math.PI * 2)) * 0.14 : 0;
      return {
        hipsY: pulse * 1.8,
        torsoX: 0.08,
        torsoZ: sway * 0.07,
        neckX: 0.14 + pulse * 0.04,
        headX: -0.12 + tap * 0.25,
        headY: sway * 0.26,
        headZ: sway * 0.22,
        wingLZ: -0.18 - Math.abs(pulse) * 0.14,
        wingRZ: 0.18 + Math.abs(pulse) * 0.14,
        tailY: sway * 0.22,
        earZ: pulse * 0.10,
        beak: tap,
      };
    },
  },
  {
    id: 'chat_explain',
    label: 'Giảng Giải Nhiệt Tình',
    group: 'emotion',
    defaultDuration: 2.6,
    featured: true,
    description: 'Dang nhẹ cánh cyber diễn đạt theo nhịp nói, gật đầu thân thiện và vẫy đuôi vui vẻ khi trả lời xong',
    phaseNote: 'Tự kích khi AI hoàn tất câu trả lời | Đèn ngọc lục bảo',
    soundCues: [{ atSec: 0.22, sound: 'chirp' }],
    ledColor: () => 0x10b981,
    pose: (t, p) => {
      const env = bell(Math.min(1, p * 1.15));
      const gesture = Math.sin(t * 7.2);
      const nod = Math.max(0, Math.sin(t * 6.4));
      return {
        hipsY: nod * 2.6 * env,
        torsoX: (-0.08 + nod * 0.06) * env,
        torsoZ: gesture * 0.06 * env,
        neckX: -0.12 * env,
        headX: (-0.08 + nod * 0.16) * env,
        headY: gesture * 0.18 * env,
        wingLZ: (-0.48 - Math.max(0, gesture) * 0.35) * env,
        wingRZ: (0.48 + Math.max(0, -gesture) * 0.35) * env,
        wingLX: gesture * 0.22 * env,
        wingRX: -gesture * 0.22 * env,
        tailY: Math.sin(t * 12) * 0.32 * env,
        beak: Math.abs(Math.sin(t * 11)) * 0.18 * env,
      };
    },
  },
  {
    id: 'wing_flutter_joy',
    label: 'Vỗ Cánh Phấn Khích',
    group: 'emotion',
    defaultDuration: 2.2,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Nhón chân vỗ hai cánh cyber liên hồi, vẫy đuôi tít mù và líu ríu hân hoan',
    phaseNote: 'Phản hồi khi chạy xong công cụ | Líu ríu vui nhộn',
    soundCues: [
      { atSec: 0.15, sound: 'chirp' },
      { atSec: 1.05, sound: 'chirp' },
    ],
    ledColor: () => 0x34d399,
    pose: (t, p) => {
      const e = bell(p);
      const flap = Math.sin(t * 22);
      const hop = Math.abs(Math.sin(t * 7.5));
      return {
        rootY: hop * 14 * e,
        hipsY: hop * 4 * e,
        torsoX: -0.14 * e,
        neckX: -0.20 * e,
        headX: -0.16 * e,
        wingLZ: (-0.82 - flap * 0.42) * e,
        wingRZ: (0.82 + flap * 0.42) * e,
        tailY: Math.sin(t * 20) * 0.44 * e,
        tailX: 0.16 * e,
        earZ: 0.16 * e,
        beakUpper: -0.14 * hop * e,
        beak: 0.26 * hop * e,
      };
    },
  },
  {
    id: 'poke_giggle',
    label: 'Khúc Khích Khi Chọc',
    group: 'emotion',
    defaultDuration: 1.7,
    featured: true,
    defaultFx: 'prop_hearts',
    description: 'Rụt cổ nhột nhạt, lắc thân khúc khích và xoè hai cánh đáng yêu khi được click vào người',
    phaseNote: 'Tự kích khi click chọc vào Vịt | Đèn hồng vui vẻ',
    soundCues: [{ atSec: 0.08, sound: 'chirp' }],
    ledColor: () => 0xf472b6,
    pose: (t, p) => {
      const e = bell(p);
      const wiggle = Math.sin(t * 20);
      return {
        hipsY: -9 * e,
        legLX: 0.28 * e,
        legRX: 0.28 * e,
        shinLX: -0.52 * e,
        shinRX: -0.52 * e,
        torsoZ: wiggle * 0.14 * e,
        neckX: 0.22 * e,
        headZ: -wiggle * 0.20 * e,
        wingLZ: (-0.65 - Math.abs(wiggle) * 0.28) * e,
        wingRZ: (0.65 + Math.abs(wiggle) * 0.28) * e,
        tailY: wiggle * 0.38 * e,
        scaleX: 0.06 * e,
        scaleY: -0.05 * e,
        beak: 0.22 * Math.abs(wiggle) * e,
      };
    },
  },
  {
    id: 'cyber_salute',
    label: 'Chào Quân Đội Cyber',
    group: 'work',
    defaultDuration: 2.0,
    featured: true,
    defaultFx: 'prop_crown_aura',
    description: 'Đứng nghiêm ưỡn ngực, giơ cánh phải lên chào chuẩn tác phong chiến thuật rồi hạ xuống gọn',
    phaseNote: 'Chuẩn bị nhận nhiệm vụ | Tiếng bíp xác nhận',
    soundCues: [{ atSec: 0.28, sound: 'chime' }],
    ledColor: () => 0x38bdf8,
    pose: (t) => {
      const hold = t < 0.35 ? seg(t, 0, 0.35) : t < 1.5 ? 1 : 1 - seg(t, 1.5, 2.0);
      return {
        hipsY: 2.5 * hold,
        torsoX: -0.14 * hold,
        neckX: -0.18 * hold,
        headX: -0.08 * hold,
        wingRZ: 1.32 * hold,
        wingRX: -0.45 * hold,
        wingLZ: -0.06 * hold,
        tailX: 0.14 * hold,
        earZ: 0.12 * hold,
      };
    },
  },
  {
    id: 'dizzy_spin',
    label: 'Chóng Mặt Loạng Choạng',
    group: 'motion',
    defaultDuration: 2.5,
    featured: true,
    defaultFx: 'stars',
    description: 'Lắc lư xoay vòng nghiêng ngả sau cú va chạm mạnh rồi lắc đầu lấy lại thăng bằng',
    phaseNote: 'Tự kích khi tiếp đất mạnh | Sao bay trên đầu',
    soundCues: [{ atSec: 0.12, sound: 'squawk' }],
    ledColor: (t) => (Math.sin(t * 16) > 0 ? 0xfacc15 : 0xf97316),
    pose: (t) => {
      if (t < 1.7) {
        const u = 1 - t / 1.7;
        const wobX = Math.sin(t * 9.5) * u;
        const wobZ = Math.cos(t * 9.5) * u;
        return {
          hipsY: -8 * u,
          torsoX: wobX * 0.24,
          torsoZ: wobZ * 0.24,
          headX: -wobX * 0.28,
          headZ: wobZ * 0.32,
          wingLZ: -0.55 * u - Math.abs(wobZ) * 0.2,
          wingRZ: 0.55 * u + Math.abs(wobZ) * 0.2,
          beak: 0.24 * u,
        };
      }
      const shake = bell((t - 1.7) / 0.8);
      return {
        headY: Math.sin((t - 1.7) * 24) * 0.42 * shake,
        wingLZ: -0.25 * shake,
        wingRZ: 0.25 * shake,
      };
    },
  },
  {
    id: 'celebrate_backhop',
    label: 'Bật Nhảy Ăn Mừng',
    group: 'special',
    defaultDuration: 2.1,
    featured: true,
    defaultFx: 'confetti',
    description: 'Nhún sâu lấy đà, bật tung lên xoè rộng hai cánh đón pháo giấy chiến thắng rực rỡ',
    phaseNote: 'Pháo giấy nhiều màu | Chuông chiến thắng',
    soundCues: [
      { atSec: 0.32, sound: 'jump' },
      { atSec: 0.65, sound: 'chime' },
    ],
    ledColor: () => 0xfacc15,
    pose: (t) => {
      if (t < 0.32) {
        const k = seg(t, 0, 0.3);
        return {
          hipsY: -14 * k,
          legLX: 0.44 * k,
          legRX: 0.44 * k,
          shinLX: -0.82 * k,
          shinRX: -0.82 * k,
          scaleY: -0.10 * k,
          scaleX: 0.08 * k,
        };
      }
      if (t < 1.35) {
        const u = (t - 0.32) / 1.03;
        const arc = Math.sin(u * Math.PI);
        return {
          rootY: arc * 56,
          rootRotY: easeInOut(u) * TAU,
          wingLZ: -1.15 * arc,
          wingRZ: 1.15 * arc,
          neckX: -0.24 * arc,
          headX: -0.22 * arc,
          beak: 0.34 * arc,
          beakUpper: -0.16 * arc,
          scaleY: 0.08 * arc,
        };
      }
      const settle = bell((t - 1.35) / 0.75);
      return {
        hipsY: -6 * settle,
        scaleY: -0.08 * settle,
        scaleX: 0.06 * settle,
        tailY: Math.sin(t * 18) * 0.35 * settle,
      };
    },
  },
  {
    id: 'focus_guard',
    label: 'Canh Gác Tập Trung',
    group: 'work',
    defaultDuration: 4.8,
    featured: true,
    recommendedLoop: true,
    ambientLowFps: true,
    description: 'Đứng thế tấn vững chãi, tai và camera đảo nhẹ canh gác không gian làm việc cho chủ nhân',
    phaseNote: 'Chế độ tuần tra êm ái | Đèn xanh ngọc',
    ledColor: () => 0x0ea5e9,
    pose: (t) => {
      const sweep = Math.sin((t * TAU) / 4.8);
      return {
        hipsY: -3.5,
        legLX: 0.14,
        legRX: 0.14,
        shinLX: -0.26,
        shinRX: -0.26,
        legLZ: -0.06,
        legRZ: 0.06,
        torsoX: -0.08,
        neckX: -0.10,
        headY: sweep * 0.42,
        wingLZ: -0.16,
        wingRZ: 0.16,
        earZ: Math.abs(sweep) * 0.12,
      };
    },
  },

  /* ===== 6 HOẠT ẢNH ĐẠO CỤ 3D NÂNG CAO (GỒM ĐẠO CỤ THỰC THỂ 3D MỚI) ===== */
  {
    id: 'gym_pump',
    label: 'Tập Tạ Thể Lực 3D',
    group: 'motion',
    defaultDuration: 2.8,
    featured: true,
    defaultFx: 'prop_dumbbell',
    description: 'Nhún squat theo nhịp và nâng tạ đôi 3D hai bên cánh tăng sức mạnh cyber',
    phaseNote: 'Kèm tạ đôi 3D nâng nhịp nhàng | Đèn cam-xanh thể thao',
    soundCues: [
      { atSec: 0.35, sound: 'jump' },
      { atSec: 1.65, sound: 'jump' },
    ],
    ledColor: (t) => (Math.sin(t * 7.5) > 0 ? 0xf97316 : 0x34d399),
    pose: (t, p) => {
      const e = bell(Math.min(1, p * 1.15));
      const rep = Math.max(0, Math.sin(t * 7.5));
      return {
        hipsY: -10 * (1 - rep) * e,
        legLX: 0.32 * (1 - rep) * e,
        legRX: 0.32 * (1 - rep) * e,
        shinLX: -0.58 * (1 - rep) * e,
        shinRX: -0.58 * (1 - rep) * e,
        torsoX: (0.14 - rep * 0.18) * e,
        neckX: (-0.08 - rep * 0.10) * e,
        wingLZ: (-0.42 - rep * 0.72) * e,
        wingRZ: (0.42 + rep * 0.72) * e,
        scaleX: (1 - rep) * 0.04 * e,
        scaleY: rep * 0.06 * e,
      };
    },
  },
  {
    id: 'super_saiyan_charge',
    label: 'Tụ Khí Siêu Năng Lượng 3D',
    group: 'special',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'prop_lightning_aura',
    description: 'Rùng mình tụ lực dưới đất rồi bùng nổ hào quang sấm sét 3D bung rộng hai cánh',
    phaseNote: 'Vòng năng lượng & tia sét 3D | Tiếng gió + chuông bùng nổ',
    soundCues: [
      { atSec: 0.2, sound: 'purr' },
      { atSec: 1.15, sound: 'whoosh' },
      { atSec: 1.35, sound: 'chime' },
    ],
    ledColor: (t) => (t < 1.1 ? 0x38bdf8 : Math.sin(t * 24) > 0 ? 0xfacc15 : 0x38bdf8),
    pose: (t) => {
      if (t < 1.1) {
        const k = seg(t, 0, 1.0);
        const vib = Math.sin(t * 48) * 0.05 * k;
        return {
          hipsY: -13 * k,
          legLX: 0.42 * k,
          legRX: 0.42 * k,
          shinLX: -0.78 * k,
          shinRX: -0.78 * k,
          torsoX: 0.22 * k,
          neckX: 0.18 * k,
          rootX: Math.sin(t * 54) * 2.2 * k,
          rootRotZ: vib,
          wingLZ: -0.25 * k,
          wingRZ: 0.25 * k,
          scaleY: -0.06 * k,
          scaleX: 0.05 * k,
        };
      }
      const burst = bell((t - 1.1) / 1.9);
      return {
        rootY: 22 * burst,
        hipsY: 4 * burst,
        torsoX: -0.22 * burst,
        neckX: -0.32 * burst,
        headX: -0.24 * burst,
        wingLZ: -1.35 * burst,
        wingRZ: 1.35 * burst,
        beakUpper: -0.22 * burst,
        beak: 0.42 * burst,
        earZ: 0.22 * burst,
        scaleY: 0.10 * burst,
        scaleX: -0.04 * burst,
      };
    },
  },
  {
    id: 'paparazzi_pose',
    label: 'Tạo Dáng Chụp Ảnh Flash 3D',
    group: 'emotion',
    defaultDuration: 3.0,
    featured: true,
    defaultFx: 'prop_camera_flash',
    description: 'Tạo 3 dáng idol siêu ngầu khớp nhịp đèn flash máy ảnh 3D chớp sáng xung quanh',
    phaseNote: 'Máy ảnh & vòng sáng Flash 3D | Líu ríu tạo dáng',
    soundCues: [
      { atSec: 0.35, sound: 'chirp' },
      { atSec: 1.35, sound: 'chirp' },
      { atSec: 2.25, sound: 'chime' },
    ],
    ledColor: (t) => ((t * 1.25) % 1 < 0.26 ? 0xfef08a : 0xf472b6),
    pose: (t) => {
      if (t < 1.0) {
        const k = bell(t / 1.0);
        return {
          headZ: 0.32 * k,
          headY: -0.24 * k,
          torsoZ: -0.10 * k,
          wingRZ: 1.05 * k,
          wingLZ: -0.25 * k,
          beak: 0.14 * k,
        };
      }
      if (t < 2.0) {
        const k = bell((t - 1.0) / 1.0);
        return {
          hipsY: -6 * k,
          headZ: -0.28 * k,
          headY: 0.26 * k,
          torsoZ: 0.12 * k,
          wingLZ: -1.15 * k,
          wingRZ: 0.28 * k,
          beak: 0.18 * k,
        };
      }
      const k = bell((t - 2.0) / 1.0);
      return {
        rootY: 16 * k,
        torsoX: -0.14 * k,
        neckX: -0.16 * k,
        wingLZ: -0.95 * k,
        wingRZ: 0.95 * k,
        tailY: Math.sin(t * 18) * 0.32 * k,
      };
    },
  },
  {
    id: 'hologram_code',
    label: 'Thao Tác Hologram 3D',
    group: 'work',
    defaultDuration: 3.4,
    featured: true,
    defaultFx: 'prop_hologram',
    description: 'Chiếu màn hình Hologram 3D lơ lửng trước mặt, vẫy cánh thao tác dữ liệu như Iron Man',
    phaseNote: 'Màn hình Hologram 3D tương tác | Đèn cyan công nghệ',
    soundCues: [
      { atSec: 0.4, sound: 'beak_tap' },
      { atSec: 1.8, sound: 'chime' },
    ],
    ledColor: () => 0x22d3ee,
    pose: (t, p) => {
      const e = bell(Math.min(1, p * 1.15));
      const swipe = Math.sin(t * 5.2);
      return {
        hipsY: -4 * e,
        torsoX: 0.10 * e,
        neckX: 0.16 * e,
        headX: -0.06 * e,
        headY: swipe * 0.28 * e,
        wingLZ: (-0.52 - Math.max(0, swipe) * 0.48) * e,
        wingRZ: (0.52 + Math.max(0, -swipe) * 0.48) * e,
        wingLX: swipe * 0.35 * e,
        wingRX: -swipe * 0.35 * e,
        beak: Math.abs(Math.sin(t * 8)) * 0.10 * e,
      };
    },
  },
  {
    id: 'royal_parade',
    label: 'Diễu Hành Hoàng Gia 3D',
    group: 'special',
    defaultDuration: 3.2,
    featured: true,
    defaultFx: 'prop_crown_aura',
    description: 'Bật hào quang vương miện & ngọc quý 3D, bước diễu hành oai vệ rồi cúi chào quý tộc',
    phaseNote: 'Vương miện & kim cương xoay 3D | Đèn vàng kim',
    soundCues: [{ atSec: 0.3, sound: 'chime' }],
    ledColor: () => 0xfacc15,
    pose: (t) => {
      if (t < 2.2) {
        const u = bell(t / 2.2);
        const march = Math.sin(t * 6.8);
        return {
          hipsY: Math.abs(march) * 4 * u,
          torsoX: -0.18 * u,
          torsoZ: march * 0.09 * u,
          neckX: -0.22 * u,
          headX: -0.10 * u,
          legLX: march * 0.34 * u,
          legRX: -march * 0.34 * u,
          shinLX: -Math.max(0, march) * 0.38 * u,
          shinRX: -Math.max(0, -march) * 0.38 * u,
          wingLZ: -0.45 * u,
          wingRZ: 0.45 * u,
          tailX: 0.22 * u,
        };
      }
      const bow = bell((t - 2.2) / 1.0);
      return {
        torsoX: 0.22 * bow,
        neckX: 0.34 * bow,
        headX: 0.24 * bow,
        wingLZ: -0.82 * bow,
        wingRZ: 0.82 * bow,
      };
    },
  },
  {
    id: 'love_serenade',
    label: 'Bắn Tim Yêu Thương 3D',
    group: 'emotion',
    defaultDuration: 2.8,
    featured: true,
    defaultFx: 'prop_hearts',
    description: 'Nhún nhảy đung đưa thả mưa trái tim 3D bay xoắn ốc, vẫy đuôi rối rít bày tỏ tình cảm',
    phaseNote: 'Trái tim 3D bay lên | Líu ríu ngọt ngào',
    soundCues: [
      { atSec: 0.2, sound: 'chirp' },
      { atSec: 1.4, sound: 'chirp' },
    ],
    ledColor: () => 0xf43f5e,
    pose: (t, p) => {
      const e = bell(p);
      const sway = Math.sin(t * 5.6);
      const hop = Math.abs(Math.sin(t * 5.6));
      return {
        hipsY: hop * 5 * e,
        torsoZ: sway * 0.14 * e,
        headZ: -sway * 0.22 * e,
        neckX: -0.12 * e,
        wingLZ: (-0.62 - hop * 0.42) * e,
        wingRZ: (0.62 + hop * 0.42) * e,
        tailY: Math.sin(t * 18) * 0.42 * e,
        earZ: 0.18 * e,
        beakUpper: -0.08 * hop * e,
        beak: 0.20 * hop * e,
      };
    },
  },
  {
    id: 'skill_forge_cast',
    label: 'Phù Thủy Triệu Hồi Skill 3D',
    group: 'special',
    defaultDuration: 3.4,
    featured: true,
    defaultFx: 'prop_magic_circle',
    description: 'Lơ lửng trên vòng ma thuật 3D xoay ngược chiều, giơ hai cánh tụ năng lượng triệu hồi skill mới',
    phaseNote: 'Vòng ma thuật 3D | Lơ lửng niệm chú & bùng sáng',
    soundCues: [
      { atSec: 0.15, sound: 'whoosh' },
      { atSec: 1.55, sound: 'chime' },
      { atSec: 2.65, sound: 'chirp' },
    ],
    ledColor: (t) => (Math.sin(t * 9) > 0 ? 0xa855f7 : 0x38bdf8),
    pose: (t, p) => {
      const e = bell(p);
      const hover = 14 + Math.sin(t * 5.2) * 5;
      const chant = Math.sin(t * 10);
      const climax = p > 0.65 && p < 0.88 ? Math.sin(((p - 0.65) / 0.23) * Math.PI) : 0;
      return {
        rootY: hover * e,
        torsoX: (-0.14 - climax * 0.14) * e,
        torsoZ: Math.sin(t * 3.4) * 0.08 * e,
        neckX: (-0.18 - climax * 0.12) * e,
        headX: (-0.12 + chant * 0.04) * e,
        headY: Math.sin(t * 2.8) * 0.16 * e,
        wingLZ: (-1.15 - Math.abs(chant) * 0.25 - climax * 0.22) * e,
        wingRZ: (1.15 + Math.abs(chant) * 0.25 + climax * 0.22) * e,
        wingLX: (-0.28 + chant * 0.14) * e,
        wingRX: (-0.28 - chant * 0.14) * e,
        legLX: 0.28 * e,
        legRX: 0.28 * e,
        shinLX: -0.45 * e,
        shinRX: -0.45 * e,
        tailY: Math.sin(t * 14) * 0.24 * e,
        earZ: (0.14 + climax * 0.14) * e,
        beak: (0.12 + climax * 0.22) * e,
      };
    },
  },
  {
    id: 'bug_squish',
    label: 'Đập Bug Búa 3D',
    group: 'work',
    defaultDuration: 2.6,
    featured: true,
    defaultFx: 'prop_hammer',
    description: 'Vung búa 3D giáng hai cú dứt khoát đập bẹp con bug trước mặt kèm sóng xung kích',
    phaseNote: 'Búa 3D + Bug xanh | 2 nhịp đập dứt khoát',
    soundCues: [
      { atSec: 0.35, sound: 'whoosh' },
      { atSec: 0.88, sound: 'land' },
      { atSec: 1.5, sound: 'whoosh' },
      { atSec: 1.82, sound: 'land' },
      { atSec: 2.15, sound: 'chime' },
    ],
    ledColor: (t) => (Math.sin(t * 14) > 0 ? 0xf59e0b : 0x22c55e),
    pose: (_t, p) => {
      const e = bell(p);
      let torsoX = 0;
      let wingRZ = 0.25;
      let wingRX = 0;
      let hipsY = 0;
      let scaleY = 1;
      let scaleX = 1;

      if (p < 0.24) {
        const k = p / 0.24;
        torsoX = -0.26 * k;
        wingRZ = 0.3 + 1.05 * k;
        wingRX = -0.75 * k;
        hipsY = 4 * k;
      } else if (p < 0.38) {
        const k = (p - 0.24) / 0.14;
        torsoX = -0.26 + 0.64 * k;
        wingRZ = 1.35 - 0.9 * k;
        wingRX = -0.75 + 1.55 * k;
        hipsY = 4 - 11 * k;
        scaleY = 1 - 0.12 * k;
        scaleX = 1 + 0.1 * k;
      } else if (p < 0.56) {
        const k = (p - 0.38) / 0.18;
        torsoX = 0.38 - 0.66 * k;
        wingRZ = 0.45 + 0.95 * k;
        wingRX = 0.8 - 1.6 * k;
        hipsY = -7 + 12 * k;
      } else if (p < 0.72) {
        const k = (p - 0.56) / 0.16;
        torsoX = -0.28 + 0.72 * k;
        wingRZ = 1.4 - 0.95 * k;
        wingRX = -0.8 + 1.68 * k;
        hipsY = 5 - 13 * k;
        scaleY = 1 - 0.15 * k;
        scaleX = 1 + 0.12 * k;
      } else {
        const k = (p - 0.72) / 0.28;
        torsoX = 0.44 * (1 - k);
        wingRZ = 0.45 * (1 - k) + 0.35 * k;
        wingRX = 0.88 * (1 - k);
        hipsY = -8 * (1 - k) + Math.sin(k * Math.PI) * 5;
      }

      return {
        hipsY: hipsY * e,
        scaleX: 1 + (scaleX - 1) * e,
        scaleY: 1 + (scaleY - 1) * e,
        torsoX: torsoX * e,
        torsoZ: -0.08 * e,
        neckX: torsoX * 0.45 * e,
        wingLZ: -0.45 * e,
        wingRZ: wingRZ * e,
        wingRX: wingRX * e,
        tailX: -torsoX * 0.5 * e,
      };
    },
  },
  {
    id: 'mail_deliver',
    label: 'Đưa Thư / Báo Tin 3D',
    group: 'emotion',
    defaultDuration: 2.8,
    featured: true,
    defaultFx: 'prop_envelope',
    description: 'Ôm phong thư phát sáng chạy lạch bạch mang tin mới tới rồi bật nhảy tung thư hào hứng',
    phaseNote: 'Phong thư 3D | Chạy báo tin & tung thư',
    soundCues: [
      { atSec: 0.15, sound: 'chirp' },
      { atSec: 1.25, sound: 'jump' },
      { atSec: 1.45, sound: 'chime' },
    ],
    ledColor: () => 0x38bdf8,
    pose: (t, p) => {
      const e = bell(p);
      const waddle = Math.sin(t * 14);
      const tossPhase = p > 0.45 ? Math.sin(((p - 0.45) / 0.55) * Math.PI) : 0;
      return {
        hipsY: (Math.abs(waddle) * 4 + tossPhase * 14) * e,
        torsoX: (0.14 - tossPhase * 0.3) * e,
        torsoZ: waddle * 0.14 * (1 - tossPhase * 0.6) * e,
        neckX: (-0.08 - tossPhase * 0.16) * e,
        headZ: -waddle * 0.12 * e,
        wingLZ: (-0.32 - tossPhase * 0.92) * e,
        wingRZ: (0.32 + tossPhase * 0.92) * e,
        wingLX: (0.48 - tossPhase * 0.72) * e,
        wingRX: (0.48 - tossPhase * 0.72) * e,
        legLX: waddle * 0.32 * (1 - tossPhase) * e,
        legRX: -waddle * 0.32 * (1 - tossPhase) * e,
        tailY: Math.sin(t * 18) * 0.36 * e,
        beak: (0.1 + tossPhase * 0.2) * e,
      };
    },
  },
  {
    id: 'chart_paint',
    label: 'Họa Sĩ Vẽ Chart 3D',
    group: 'work',
    defaultDuration: 3.2,
    featured: true,
    defaultFx: 'prop_easel',
    description: 'Nghiêng đầu nghệ sĩ vung cọ vẽ từng cột biểu đồ 3D mọc lên trên giá vẽ rồi lùi lại ngắm thành quả',
    phaseNote: 'Giá vẽ & Biểu đồ 3D | Quét cọ vẽ chart & ngắm nghía',
    soundCues: [
      { atSec: 0.25, sound: 'beak_tap' },
      { atSec: 1.1, sound: 'beak_tap' },
      { atSec: 2.35, sound: 'chime' },
    ],
    ledColor: (t) => (Math.sin(t * 6) > 0 ? 0x34d399 : 0xfbbf24),
    pose: (t, p) => {
      const e = bell(p);
      const painting = p < 0.78 ? 1 : Math.max(0, 1 - (p - 0.78) / 0.22);
      const admire = 1 - painting;
      const stroke = Math.sin(t * 8.5);
      const strokeY = Math.cos(t * 5.2);
      return {
        hipsY: (Math.abs(stroke) * 2.5 * painting + admire * 3) * e,
        torsoX: (0.1 * painting - 0.12 * admire) * e,
        torsoZ: (-0.08 + stroke * 0.07 * painting) * e,
        headY: (-0.24 + stroke * 0.12 * painting) * e,
        headZ: (0.16 * painting - 0.12 * admire) * e,
        neckX: (-0.06 + strokeY * 0.06 * painting) * e,
        wingLZ: (-0.28 - admire * 0.38) * e,
        wingRZ: (0.68 + stroke * 0.32 * painting + admire * 0.2) * e,
        wingRX: (-0.45 + strokeY * 0.34 * painting) * e,
        tailY: Math.sin(t * 9) * 0.22 * e,
        earZ: 0.12 * e,
      };
    },
  },
  {
    id: 'edge_peek_spy',
    label: 'Thò Đầu Rình Mép Màn Hình',
    group: 'lifelike',
    defaultDuration: 3.4,
    featured: true,
    defaultFx: 'none',
    description: 'Nghiêng người ló đầu qua mép màn hình, liếc trái phải quan sát lén lút rồi rụt về tinh nghịch',
    phaseNote: 'Ló đầu rình trộm | Liếc trái phải & rụt nhanh',
    soundCues: [
      { atSec: 0.25, sound: 'curious' },
      { atSec: 2.55, sound: 'mutter' },
    ],
    ledColor: () => 0x60a5fa,
    pose: (t, p) => {
      const slideIn = Math.min(1, p / 0.22);
      const retreat = p > 0.8 ? Math.max(0, 1 - (p - 0.8) / 0.2) : 1;
      const env = slideIn * retreat;
      const scan = p > 0.22 && p < 0.8 ? Math.sin(((p - 0.22) / 0.58) * Math.PI * 2.2) : 0;
      return {
        rootX: 28 * env,
        hipsY: -10 * env,
        torsoZ: -0.34 * env,
        torsoX: 0.12 * env,
        neckX: -0.14 * env,
        headY: scan * 0.48 * env,
        headZ: 0.22 * env,
        wingLZ: -0.16 * env,
        wingRZ: (0.42 + Math.abs(scan) * 0.18) * env,
        legLX: 0.28 * env,
        legRX: 0.28 * env,
        shinLX: -0.45 * env,
        shinRX: -0.45 * env,
        earZ: (0.18 + Math.sin(t * 12) * 0.06) * env,
        tailY: -0.25 * env,
      };
    },
  },
  {
    id: 'duck_multiverse',
    label: 'Đa Vũ Trụ Vịt 3D',
    group: 'special',
    defaultDuration: 6.8,
    featured: true,
    defaultFx: 'prop_multiverse_ducks',
    description: 'Mở 5 cổng không gian triệu hồi 5 bản thể MicroDuck Đa Vũ Trụ (Captain America, Thor, Cyber Neon, Vua Vàng, Phù Thủy)',
    phaseNote: '5 cổng Đa Vũ Trụ 3D | 5 bản thể MicroDuck BDX xuất hiện đồng loạt',
    soundCues: [
      { atSec: 0.15, sound: 'whoosh' },
      { atSec: 1.2, sound: 'chirp' },
      { atSec: 2.8, sound: 'quack' },
      { atSec: 4.6, sound: 'chime' },
    ],
    ledColor: (t) => {
      const cols = [0x2563eb, 0x38bdf8, 0x06b6d4, 0xf59e0b, 0xa855f7];
      return cols[Math.floor(t * 3.5) % cols.length];
    },
    pose: (t, p) => {
      const e = bell(p);
      const look = Math.sin(t * 2.6);
      const bounce = Math.abs(Math.sin(t * 6.0));
      return {
        rootY: (8 + bounce * 6) * e,
        torsoX: -0.08 * e,
        torsoZ: look * 0.12 * e,
        headY: look * 0.55 * e,
        headZ: -look * 0.14 * e,
        neckX: (-0.14 + Math.sin(t * 4.2) * 0.06) * e,
        wingLZ: (-0.75 - bounce * 0.45) * e,
        wingRZ: (0.75 + bounce * 0.45) * e,
        wingLX: -0.22 * e,
        wingRX: -0.22 * e,
        tailY: Math.sin(t * 16) * 0.38 * e,
        earZ: 0.2 * e,
        beak: (0.14 + bounce * 0.18) * e,
      };
    },
  },
  {
    id: 'astro_element_sphere',
    label: 'Vịt Phi Hành Gia & Hình Cầu Nguyên Tố 3D',
    group: 'special',
    defaultDuration: 12.0,
    featured: true,
    defaultFx: 'prop_element_sphere',
    description: 'Mặc đồ phi hành gia NASA với balo ion & đèn đội đầu, trôi không trọng lực lâu 12s trong hình cầu 24 nguyên tố hóa học nối liên kết cộng hóa trị & trường sao vũ trụ',
    phaseNote: 'Hình cầu 24 Nguyên Tố & Liên Kết 3D | Bay không trọng lực 12s',
    soundCues: [
      { atSec: 0.2, sound: 'whoosh' },
      { atSec: 3.2, sound: 'chime' },
      { atSec: 6.8, sound: 'chirp' },
      { atSec: 9.8, sound: 'chime' },
    ],
    ledColor: (t) => (Math.sin(t * 4.5) > 0 ? 0x38bdf8 : 0x34d399),
    pose: (t, p) => {
      // Khớp tuyệt đối đường bao plateau & quỹ đạo của astroGear trong prop_element_sphere
      const e = Math.min(1, p / 0.12, (1 - p) / 0.12);
      const driftX = Math.sin(t * 1.05) * 145 * e;
      const driftY = (105 + Math.sin(t * 1.75) * 72) * e;
      const paddle = Math.sin(t * 3.8);
      const kick = Math.cos(t * 3.2);
      return {
        rootX: driftX,
        rootY: driftY,
        rootRotX: Math.sin(t * 1.2) * 0.16 * e,
        rootRotZ: -Math.cos(t * 1.05) * 0.24 * e,
        rootRotY: Math.sin(t * 0.85) * 0.45 * e,
        torsoX: (0.12 + Math.sin(t * 2.0) * 0.08) * e,
        neckX: (-0.12 + Math.cos(t * 2.2) * 0.06) * e,
        headY: Math.sin(t * 1.9) * 0.28 * e,
        wingLZ: (-0.52 - paddle * 0.36) * e,
        wingRZ: (0.52 - paddle * 0.36) * e,
        wingLX: paddle * 0.28 * e,
        wingRX: -paddle * 0.28 * e,
        legLX: (0.34 + kick * 0.28) * e,
        legRX: (0.34 - kick * 0.28) * e,
        shinLX: (-0.42 - Math.max(0, kick) * 0.24) * e,
        shinRX: (-0.42 - Math.max(0, -kick) * 0.24) * e,
        tailY: Math.sin(t * 5.2) * 0.22 * e,
      };
    },
  },
  {
    id: 'hero_captain_endgame',
    label: 'Captain America: Quăng Khiên & Bắt Búa Mjolnir',
    group: 'special',
    defaultDuration: 5.2,
    featured: true,
    defaultFx: 'prop_captain_endgame',
    description: 'Quăng khiên Vibranium boomerang vòng cung rồi triệu hồi & bắt gọn búa Mjolnir của Thor nổ sét ("Avenger... tập hợp!")',
    phaseNote: 'Endgame Signature | Sét xanh + Động tác bắt búa',
    soundCues: [
      { atSec: 0.35, sound: 'whoosh' },
      { atSec: 2.1, sound: 'whoosh' },
      { atSec: 2.8, sound: 'chime' },
    ],
    ledColor: (t) => (t >= 2.75 ? (Math.sin(t * 28) > 0 ? 0x38bdf8 : 0xe0f2fe) : 0x1d4ed8),
    pose: (t, p) => {
      if (p < 0.52) {
        const u = p / 0.52;
        const throwWind = u < 0.28 ? seg(u, 0, 0.28) : 1 - seg(u, 0.28, 0.72);
        return {
          torsoZ: 0.22 * throwWind,
          rootRotY: -0.42 * Math.sin(u * Math.PI),
          wingLZ: -0.85 * Math.sin(u * Math.PI),
          wingLX: 0.55 * throwWind,
          hipsY: -6 * Math.sin(u * Math.PI),
          legLX: 0.18 * throwWind,
          legRX: -0.18 * throwWind,
        };
      }
      const u2 = (p - 0.52) / 0.48;
      const catchImpact = u2 < 0.22 ? Math.sin((u2 / 0.22) * Math.PI) : 0;
      const rally = Math.min(1, u2 / 0.25) * (1 - seg(u2, 0.85, 1.0));
      return {
        rootY: catchImpact * 16,
        hipsY: -4 * catchImpact,
        torsoX: -0.16 * rally,
        neckX: -0.14 * rally,
        headY: -0.18 * catchImpact,
        wingRZ: -0.95 * rally,
        wingRX: -0.45 * rally,
        wingLZ: 0.42 * rally,
        beak: (0.28 + Math.max(0, Math.sin(t * 9)) * 0.14) * rally,
        beakUpper: -0.14 * rally,
      };
    },
  },
  {
    id: 'hero_thor_endgame',
    label: 'Thor Endgame: Rìu Stormbreaker Bổ Sét',
    group: 'special',
    defaultDuration: 5.2,
    featured: true,
    defaultFx: 'prop_thor_endgame',
    description: 'Bật nhảy cao vung rìu Stormbreaker bổ thẳng xuống đất tạo vụ nổ sấm sét vang trời ("Aaa... Thanos!")',
    phaseNote: 'Endgame Signature | Sóng nổ sấm sét toàn thân',
    soundCues: [
      { atSec: 0.4, sound: 'jump' },
      { atSec: 2.05, sound: 'whoosh' },
      { atSec: 2.82, sound: 'land' },
      { atSec: 2.88, sound: 'alert' },
    ],
    ledColor: (t) => (t >= 2.75 ? (Math.sin(t * 34) > 0 ? 0xe0f2fe : 0x38bdf8) : 0x0284c7),
    pose: (t, p) => {
      if (p < 0.4) {
        const u = p / 0.4;
        const crouch = u < 0.22 ? seg(u, 0, 0.22) : 0;
        const jump = u >= 0.2 ? Math.sin(clamp01((u - 0.2) / 0.8) * Math.PI * 0.65) : 0;
        return {
          hipsY: -16 * crouch,
          rootY: 88 * jump,
          torsoX: -0.24 * jump,
          neckX: -0.22 * jump,
          wingLZ: -0.92 * Math.max(crouch, jump),
          wingRZ: 0.92 * Math.max(crouch, jump),
          beak: 0.35 * jump,
          beakUpper: -0.18 * jump,
        };
      }
      if (p < 0.56) {
        const u = (p - 0.4) / 0.16;
        const drop = 1 - u * u;
        return {
          rootY: 75 * drop,
          hipsY: -18 * (1 - drop),
          torsoX: 0.48 * (1 - drop),
          neckX: 0.22 * (1 - drop),
          legLX: 0.44 * (1 - drop),
          legRX: 0.44 * (1 - drop),
          shinLX: -0.85 * (1 - drop),
          shinRX: -0.85 * (1 - drop),
          wingRZ: -0.35 * (1 - drop),
          beak: 0.42,
        };
      }
      const u3 = (p - 0.56) / 0.44;
      const relax = 1 - seg(u3, 0.72, 1.0);
      const quake = u3 < 0.3 ? Math.sin(t * 48) * (1 - u3 / 0.3) * 0.08 : 0;
      return {
        hipsY: -14 * relax,
        torsoX: 0.32 * relax,
        torsoZ: quake,
        rootRotZ: quake * 0.6,
        legLX: 0.35 * relax,
        legRX: 0.35 * relax,
        shinLX: -0.68 * relax,
        shinRX: -0.68 * relax,
        wingRZ: -0.4 * relax,
        wingLZ: 0.35 * relax,
      };
    },
  },
  {
    id: 'hero_spiderman_web',
    label: 'Spider-Man: Đu Mạng Nhện & Ôi Lưng Tôi',
    group: 'special',
    defaultDuration: 5.2,
    featured: true,
    defaultFx: 'prop_spiderman_web',
    description: 'Bắn tơ đu lượn qua lại như Spider-Man rồi tiếp đất trẹo lưng hài hước ("Ôi lưng tôi!")',
    phaseNote: 'Web Swing -> Hài hước ôm lưng',
    soundCues: [
      { atSec: 0.35, sound: 'whoosh' },
      { atSec: 1.55, sound: 'whoosh' },
      { atSec: 2.9, sound: 'land' },
      { atSec: 3.15, sound: 'squawk' },
    ],
    ledColor: (t) => (t >= 2.9 ? (Math.sin(t * 16) > 0 ? 0xef4444 : 0xf59e0b) : 0xdc2626),
    pose: (t, p) => {
      if (p < 0.56) {
        const u = p / 0.56;
        const fade = Math.min(1, u / 0.14, (0.56 - p) / 0.08);
        const swingX = Math.sin(u * Math.PI * 2.2) * 68;
        const swingY = Math.sin(u * Math.PI) * 62 * fade;
        const bank = -Math.cos(u * Math.PI * 2.2) * 0.34 * fade;
        return {
          rootX: swingX,
          rootY: swingY,
          rootRotZ: bank,
          torsoX: 0.18 * fade,
          wingLZ: -0.95 * fade,
          wingRZ: 0.95 * fade,
          legLX: 0.42 * fade,
          legRX: -0.25 * fade,
          shinLX: -0.78 * fade,
        };
      }
      const u2 = (p - 0.56) / 0.44;
      const arch = Math.min(1, u2 / 0.18) * (1 - seg(u2, 0.78, 1.0));
      const shiver = Math.sin(t * 28) * 0.06 * arch;
      return {
        hipsY: -11 * arch,
        torsoX: -0.34 * arch,
        torsoZ: shiver,
        neckX: 0.25 * arch,
        headX: 0.22 * arch,
        headZ: 0.24 * Math.sin(t * 4) * arch,
        wingLZ: 0.55 * arch,
        wingRZ: -0.55 * arch,
        wingLX: -0.45 * arch,
        wingRX: -0.45 * arch,
        legLX: 0.28 * arch,
        legRX: 0.28 * arch,
        shinLX: -0.52 * arch,
        shinRX: -0.52 * arch,
        beak: (0.24 + Math.abs(Math.sin(t * 10)) * 0.18) * arch,
      };
    },
  },
  {
    id: 'hero_ironman_snap',
    label: 'Iron Man Endgame: Bay Lượn & Búng Tay',
    group: 'special',
    defaultDuration: 5.6,
    featured: true,
    defaultFx: 'prop_ironman_snap',
    description: 'Khởi động phản lực bay lượn trên không rồi quỳ đáp đất giơ Găng Tay Nano 6 Đá Vô Cực búng tay ("I... am Iron Man!")',
    phaseNote: 'Endgame Snap | 6 Đá Vô Cực & Chớp Vàng',
    soundCues: [
      { atSec: 0.3, sound: 'whoosh' },
      { atSec: 1.45, sound: 'whoosh' },
      { atSec: 2.58, sound: 'land' },
      { atSec: 4.05, sound: 'chime' },
    ],
    ledColor: (t) => (t >= 4.0 ? (Math.sin(t * 26) > 0 ? 0xfacc15 : 0xfef9c3) : 0x38bdf8),
    pose: (t, p) => {
      if (p < 0.46) {
        const u = p / 0.46;
        const fade = Math.min(1, u / 0.14, (0.46 - p) / 0.08);
        const hoverX = Math.sin(u * Math.PI * 2) * 52;
        const hoverY = Math.sin(u * Math.PI) * 74;
        const bank = -Math.cos(u * Math.PI * 2) * 0.24 * fade;
        return {
          rootX: hoverX,
          rootY: hoverY,
          rootRotZ: bank,
          torsoX: 0.16 * fade,
          neckX: -0.14 * fade,
          wingLZ: 0.38 * fade,
          wingRZ: -0.38 * fade,
          legLX: -0.12 * fade,
          legRX: -0.12 * fade,
        };
      }
      const u2 = (p - 0.46) / 0.54;
      const kneel = Math.min(1, u2 / 0.18) * (1 - seg(u2, 0.84, 1.0));
      const raiseArm = Math.min(1, Math.max(0, (u2 - 0.12) / 0.22)) * (1 - seg(u2, 0.84, 1.0));
      const snapRecoil = p >= 0.72 && p < 0.84 ? Math.sin(((p - 0.72) / 0.12) * Math.PI) : 0;
      return {
        hipsY: -17 * kneel,
        torsoX: (0.14 - 0.18 * snapRecoil) * kneel,
        neckX: (-0.16 - 0.12 * snapRecoil) * kneel,
        legLX: 0.68 * kneel,
        shinLX: -1.18 * kneel,
        legRX: 0.24 * kneel,
        shinRX: -0.42 * kneel,
        wingRZ: (-0.88 - 0.22 * snapRecoil) * raiseArm,
        wingRX: -0.45 * raiseArm,
        wingLZ: 0.26 * kneel,
        beak: (0.18 + Math.max(0, Math.sin(t * 7)) * 0.12) * raiseArm,
      };
    },
  },
  {
    id: 'hero_santa_sleigh',
    label: 'Ông Già Noel: Cưỡi Xe Vịt Qua Màn Hình',
    group: 'special',
    defaultDuration: 5.8,
    featured: true,
    defaultFx: 'prop_santa_duck_sleigh',
    description: 'Ông Già Noel cưỡi xe trượt tuyết do 2 vịt tuần lộc kéo bay qua bên kia màn hình cùng mưa tuyết & quà Giáng Sinh',
    phaseNote: 'Santa Sleigh | Di chuyển ngang toàn màn hình',
    soundCues: [
      { atSec: 0.2, sound: 'chime' },
      { atSec: 0.8, sound: 'whoosh' },
      { atSec: 2.6, sound: 'chirp' },
      { atSec: 4.6, sound: 'chime' },
    ],
    ledColor: (t) => (Math.floor(t * 4) % 2 === 0 ? 0xef4444 : 0x22c55e),
    pose: (t, p) => {
      const e = Math.min(1, p / 0.1, (1 - p) / 0.12);
      const wave = Math.sin(t * 7.5);
      return {
        hipsY: 16 * e,
        torsoX: (-0.08 + Math.sin(t * 4.5) * 0.06) * e,
        headY: Math.sin(t * 3.2) * 0.18 * e,
        wingRZ: (-0.75 + wave * 0.28) * e,
        wingLZ: 0.35 * e,
        legLX: 0.35 * e,
        legRX: 0.35 * e,
        shinLX: -0.65 * e,
        shinRX: -0.65 * e,
        beak: (0.2 + Math.max(0, Math.sin(t * 8)) * 0.18) * e,
      };
    },
  },
  {
    id: 'weapon_ironman_repulsor',
    label: 'Găng Iron Man: Phóng Tia Repulsor',
    group: 'special',
    defaultDuration: 2.8,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Giơ Găng Tay Mark 85, xoay nghiêng người tụ năng lượng rồi phóng chùm Repulsor xanh rực kèm giật lùi vật lý ONNX',
    phaseNote: 'Vũ Khí 3D | Găng Tay Iron Man Mark 85',
    soundCues: [
      { atSec: 0.15, sound: 'chirp' },
      { atSec: 0.42, sound: 'whoosh' },
      { atSec: 0.95, sound: 'chime' },
    ],
    ledColor: (t) => (t >= 0.4 && t <= 1.35 ? 0x38bdf8 : 0xfacc15),
    pose: (t, p) => {
      const e = Math.min(1, p / 0.14, (1 - p) / 0.18);
      const aim = Math.min(1, p / 0.18) * (1 - seg(p, 0.78, 1.0));
      const blast = p >= 0.16 && p <= 0.56 ? Math.sin(((p - 0.16) / 0.4) * Math.PI) : 0;
      return {
        rootRotY: -0.32 * aim,
        hipsY: (-6 * aim - 5 * blast) * e,
        torsoX: (0.08 - 0.22 * blast) * e,
        torsoZ: -0.14 * aim,
        neckX: (-0.12 - 0.08 * blast) * e,
        headY: 0.28 * aim,
        wingRZ: (-0.85 - 0.18 * blast) * aim,
        wingRX: -0.55 * aim,
        wingLZ: 0.28 * aim,
        beak: (0.14 + 0.22 * blast + Math.abs(Math.sin(t * 10)) * 0.06) * e,
      };
    },
  },
  {
    id: 'weapon_sword_slash',
    label: 'Kiếm Cyber: Liên Hoàn Chém 3D',
    group: 'special',
    defaultDuration: 2.6,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Vung Kiếm Năng Lượng Cyber chém chéo 2 nhát tốc độ cao kèm xoay hông ONNX và tia lửa xanh ngọc',
    phaseNote: 'Vũ Khí 3D | Kiếm Ánh Sáng Cyber',
    soundCues: [
      { atSec: 0.26, sound: 'whoosh' },
      { atSec: 0.85, sound: 'whoosh' },
      { atSec: 1.35, sound: 'land' },
    ],
    ledColor: () => 0x22d3ee,
    pose: (t, p) => {
      const e = Math.min(1, p / 0.12, (1 - p) / 0.16);
      const slash1 = p >= 0.1 && p <= 0.45 ? Math.sin(((p - 0.1) / 0.35) * Math.PI) : 0;
      const slash2 = p >= 0.46 && p <= 0.82 ? Math.sin(((p - 0.46) / 0.36) * Math.PI) : 0;
      const yawSwing = -0.45 * slash1 + 0.48 * slash2;
      return {
        rootRotY: yawSwing * e,
        hipsY: (-10 * Math.max(slash1, slash2) + (slash2 > 0.3 ? 12 * slash2 : 0)) * e,
        torsoX: (0.18 * slash1 + 0.22 * slash2) * e,
        torsoZ: (-0.16 * slash1 + 0.18 * slash2) * e,
        headY: -yawSwing * 0.45,
        wingRZ: (-0.95 * slash1 - 0.72 * slash2) * e,
        wingRX: (0.75 * slash1 - 0.55 * slash2) * e,
        wingLZ: 0.42 * e,
        beak: (0.24 * Math.max(slash1, slash2) + Math.abs(Math.sin(t * 12)) * 0.08) * e,
      };
    },
  },
  {
    id: 'weapon_web_shoot',
    label: 'Máy Bắn Tơ: Phóng Tơ Kép',
    group: 'special',
    defaultDuration: 2.6,
    featured: true,
    defaultFx: 'sparkle',
    description: 'Cúi thấp tư thế Spider-Man phóng đôi tia tơ trắng từ 2 cổ tay kèm động tác kéo giật cực ngầu',
    phaseNote: 'Vũ Khí 3D | Máy Bắn Tơ Nhện Đôi',
    soundCues: [
      { atSec: 0.32, sound: 'whoosh' },
      { atSec: 0.95, sound: 'chirp' },
    ],
    ledColor: () => 0xf8fafc,
    pose: (t, p) => {
      const e = Math.min(1, p / 0.12, (1 - p) / 0.18);
      const crouch = Math.min(1, p / 0.16) * (1 - seg(p, 0.78, 1.0));
      const shot = p >= 0.14 && p <= 0.58 ? Math.sin(((p - 0.14) / 0.44) * Math.PI) : 0;
      return {
        hipsY: -15 * crouch,
        torsoX: (0.28 - 0.14 * shot) * crouch,
        neckX: (-0.28 - 0.1 * shot) * crouch,
        headY: Math.sin(t * 5.2) * 0.18 * e,
        legLX: 0.42 * crouch,
        legRX: 0.42 * crouch,
        shinLX: -0.78 * crouch,
        shinRX: -0.78 * crouch,
        wingLZ: (0.68 + 0.15 * shot) * crouch,
        wingRZ: (-0.68 - 0.15 * shot) * crouch,
        wingLX: -0.45 * shot,
        wingRX: -0.45 * shot,
        beak: 0.2 * shot,
      };
    },
  },
  {
    id: 'weapon_mjolnir_thunder',
    label: 'Búa Thor: Giáng Sấm Asgard',
    group: 'special',
    defaultDuration: 2.9,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Giơ cao Búa Thần Mjolnir triệu hồi sấm sét Asgard rồi giáng mạnh xuống mặt sàn tạo sóng xung kích xanh',
    phaseNote: 'Vũ Khí 3D | Búa Thần Mjolnir & Sét Xanh',
    soundCues: [
      { atSec: 0.2, sound: 'whoosh' },
      { atSec: 0.55, sound: 'chime' },
      { atSec: 1.05, sound: 'land' },
    ],
    ledColor: (t) => (Math.sin(t * 28) > 0 ? 0x38bdf8 : 0xe0f2fe),
    pose: (t, p) => {
      const e = Math.min(1, p / 0.12, (1 - p) / 0.16);
      const charge = p < 0.42 ? Math.sin((p / 0.42) * Math.PI * 0.5) : 0;
      const slam = p >= 0.42 && p <= 0.78 ? Math.sin(((p - 0.42) / 0.36) * Math.PI) : 0;
      return {
        hipsY: (16 * charge - 14 * slam) * e,
        torsoX: (-0.22 * charge + 0.34 * slam) * e,
        torsoZ: (-0.12 * charge + 0.16 * slam) * e,
        neckX: (-0.24 * charge + 0.18 * slam) * e,
        rootRotY: (-0.26 * charge + 0.32 * slam) * e,
        wingRZ: (-1.05 * charge - 0.4 * slam) * e,
        wingLZ: 0.35 * e,
        beak: (0.3 * Math.max(charge, slam) + Math.abs(Math.sin(t * 14)) * 0.08) * e,
      };
    },
  },
  {
    id: 'weapon_cap_shield_bash',
    label: 'Khiên Captain: Xoay & Hất Khiên',
    group: 'special',
    defaultDuration: 2.6,
    featured: true,
    defaultFx: 'shockwave',
    description: 'Nghiêng vai trái thủ thế sau Khiên Vibranium rồi lao tới hất xoay khiên tạo sóng xung kích Đỏ-Trắng-Xanh',
    phaseNote: 'Vũ Khí 3D | Khiên Vibranium Captain America',
    soundCues: [
      { atSec: 0.34, sound: 'whoosh' },
      { atSec: 0.72, sound: 'land' },
    ],
    ledColor: (t) => (Math.floor(t * 6) % 2 === 0 ? 0x3b82f6 : 0xef4444),
    pose: (t, p) => {
      const e = Math.min(1, p / 0.12, (1 - p) / 0.16);
      const guard = p < 0.32 ? Math.sin((p / 0.32) * Math.PI * 0.5) : 0;
      const bash = p >= 0.32 && p <= 0.76 ? Math.sin(((p - 0.32) / 0.44) * Math.PI) : 0;
      return {
        rootRotY: (0.42 * guard - 0.38 * bash) * e,
        hipsY: (-8 * guard - 4 * bash) * e,
        torsoX: (0.12 * guard + 0.24 * bash) * e,
        torsoZ: (0.18 * guard - 0.2 * bash) * e,
        headY: (-0.28 * guard + 0.24 * bash) * e,
        wingLZ: (0.85 * guard + 0.55 * bash) * e,
        wingRZ: -0.25 * e,
        beak: (0.2 * bash + Math.abs(Math.sin(t * 9)) * 0.06) * e,
      };
    },
  },
  {
    id: 'weapon_thanos_snap',
    label: 'Găng Thanos: Búng Tay Vô Cực',
    group: 'special',
    defaultDuration: 3.1,
    featured: true,
    defaultFx: 'confetti',
    description: 'Giơ cao Găng Tay Vô Cực tụ ánh sáng đủ 6 Viên Đá rồi búng tay phát nổ vòng năng lượng vũ trụ 6 màu',
    phaseNote: 'Vũ Khí 3D | 6 Viên Đá Vô Cực Thanos',
    soundCues: [
      { atSec: 0.25, sound: 'chirp' },
      { atSec: 0.78, sound: 'chime' },
      { atSec: 1.05, sound: 'whoosh' },
    ],
    ledColor: (t) => {
      const cols = [0xc084fc, 0x38bdf8, 0xf87171, 0xfb923c, 0x4ade80, 0xfef08a];
      return cols[Math.floor(t * 8) % cols.length];
    },
    pose: (t, p) => {
      const e = Math.min(1, p / 0.14, (1 - p) / 0.18);
      const lift = Math.min(1, p / 0.24) * (1 - seg(p, 0.8, 1.0));
      const snap = p >= 0.26 && p <= 0.52 ? Math.sin(((p - 0.26) / 0.26) * Math.PI) : 0;
      return {
        rootRotY: 0.34 * lift,
        hipsY: (6 * lift - 8 * snap) * e,
        torsoX: (-0.14 * lift - 0.12 * snap) * e,
        torsoZ: 0.14 * lift,
        neckX: (-0.18 * lift - 0.1 * snap) * e,
        headY: -0.22 * lift,
        wingLZ: (0.98 + 0.18 * snap) * lift,
        wingLX: -0.42 * lift,
        wingRZ: -0.24 * lift,
        beak: (0.16 + 0.26 * snap + Math.abs(Math.sin(t * 8)) * 0.05) * e,
      };
    },
  },
];

const CLIP_MAP = new Map(CLIP_CATALOG.map((c) => [c.id, c]));

export function getClipById(id: string): AnimClipDef | undefined {
  return CLIP_MAP.get(id);
}

/* ------------------------------------------------------------------ */
/* 3. Danh mục Trigger                                                  */
/* ------------------------------------------------------------------ */

export const TOOL_TRIGGER_CATALOG: Array<{ key: string; label: string }> = [
  { key: '*', label: 'Bất kỳ Tool nào (*)' },
  { key: 'open_app', label: 'Mở ứng dụng / web' },
  { key: 'open_file', label: 'Mở file' },
  { key: 'open_folder', label: 'Mở thư mục' },
  { key: 'web_search', label: 'Tìm kiếm Web' },
  { key: 'screenshot', label: 'Chụp màn hình' },
  { key: 'ocr', label: 'OCR đọc chữ & Dịch vùng' },
  { key: 'vision', label: 'Gemini Vision' },
  { key: 'weather_3d', label: 'Thời tiết & Hiệu ứng 3D' },
  { key: 'tarot', label: 'Bốc Tarot & Tử vi' },
  { key: 'mini_screen', label: 'Màn Hình Mini (PiP)' },
  { key: 'swim', label: 'Bơi Hồ 3D' },
  { key: 'accessory', label: 'Phụ kiện 3D' },
  { key: 'goose_mode', label: 'Vịt Tinh Nghịch' },
  { key: 'beat_dance', label: 'Nhảy Theo Nhạc' },
  { key: 'desktop_icon', label: 'Icon Desktop' },
  { key: 'telemetry', label: 'Telemetry hệ thống' },
  { key: 'hardware', label: 'Phần cứng' },
  { key: 'media', label: 'Điều khiển Media' },
  { key: 'timer', label: 'Hẹn giờ / Nhắc nhở' },
  { key: 'process_manager', label: 'Quản lý tiến trình' },
  { key: 'port_manager', label: 'Quản lý Port' },
  { key: 'git_status', label: 'Git Status' },
  { key: 'clipboard', label: 'Clipboard' },
  { key: 'clipboard_history', label: 'Lịch sử Clipboard' },
  { key: 'sticky_note', label: 'Ghi chú dính' },
  { key: 'system_control', label: 'Điều khiển hệ thống' },
  { key: 'control_window', label: 'Điều khiển cửa sổ' },
  { key: 'macro', label: 'Macro / Routine' },
  { key: 'news', label: 'Đọc tin tức' },
  { key: 'english', label: 'Học tiếng Anh' },
  { key: 'workspace', label: 'Trợ lý Workspace / DB' },
  { key: 'character_action', label: 'Hành động nhân vật' },
  { key: 'random_fx', label: 'Hiệu ứng Ngẫu nhiên' },
  { key: 'edge_peek', label: 'Nấp mép Focus Mode' },
  { key: 'custom_skill', label: 'Chạy Custom Skill (chung)' },
  { key: 'forge_tool', label: 'Rèn Tool mới (Tool Forge)' },
  { key: 'cloud_hub', label: 'Đồng bộ & Tải Skill Cloud Hub' },
  { key: 'p2p_arena', label: 'Đấu trường PK P2P' },
  { key: 'long_memory', label: 'Ghi nhớ dài hạn SQLite' },
  { key: 'file_cleanup', label: 'Dọn rác & Phân tích File' },
  { key: 'window_layout', label: 'Sắp xếp bố cục Cửa sổ' },
];

const TOOL_KEY_ALIASES: Record<string, string> = {
  git: 'git_status',
  port: 'port_manager',
  process: 'process_manager',
  note: 'sticky_note',
  system: 'system_control',
  read_news: 'news',
  learn_english: 'english',
  routine: 'macro',
  briefing: 'workspace',
  db_support: 'workspace',
  search: 'web_search',
  reminder: 'timer',
  weather: 'weather_3d',
  random_effect: 'random_fx',
  focus_mode: 'edge_peek',
};

export function normalizeToolTriggerKey(raw: string): string {
  const clean = String(raw || '').trim().toLowerCase();
  return TOOL_KEY_ALIASES[clean] || clean;
}

export const STATE_TRIGGER_CATALOG: CharacterState[] = [
  'IDLE',
  'WALKING',
  'SITTING_WINDOW',
  'DRAGGING',
  'FALLING',
  'JUMPING',
  'DANCING',
  'WAVING',
  'HEADPAT',
  'PUSHING',
  'PULLING',
  'SCANNING',
  'ALERT',
  'EATING',
  'TIRED',
  'CLIMBING',
  'PARACHUTING',
  'BACKFLIP',
  'SPIN',
  'RADAR',
  'FLYING_ROCKET',
  'FISHING',
  'SWIMMING',
  'SWINGING_WINDOW',
  'BUTT_PLANT',
  'SLEEP',
];

export const EVENT_TRIGGER_CATALOG: Array<{ key: string; label: string }> = [
  { key: 'app_start', label: 'Khởi động ứng dụng' },
  { key: 'chat_send', label: 'Người dùng gửi tin nhắn' },
  { key: 'ai_thinking', label: 'AI bắt đầu suy nghĩ / gọi LLM' },
  { key: 'chat_reply', label: 'AI trả lời xong tin nhắn' },
  { key: 'duck_poke', label: 'Click / chọc vui vào Vịt' },
  { key: 'duck_drag_end', label: 'Thả rơi Vịt sau khi kéo' },
  { key: 'duck_land_heavy', label: 'Vịt tiếp đất mạnh' },
  { key: 'duck_wake', label: 'Vịt thức dậy / hồi phục năng lượng' },
  { key: 'food_spawn', label: 'Đồ ăn xuất hiện trên màn hình' },
  { key: 'food_eat', label: 'Vịt ăn no nê' },
  { key: 'schedule_alarm', label: 'Chuông nhắc lịch hẹn / Ghi chú' },
  { key: 'notif_incoming', label: 'Có thông báo mới từ App / Web' },
  { key: 'hw_high_alert', label: 'Cảnh báo quá tải CPU / RAM' },
  { key: 'p2p_victory', label: 'Chiến thắng trận PK P2P' },
  { key: 'p2p_defeat', label: 'Thua trận PK P2P' },
  { key: 'tarot_good', label: 'Bốc quẻ Tarot Đại Cát / Tiểu Cát' },
  { key: 'tarot_bad', label: 'Bốc quẻ Tarot Tiểu Hung / Đại Hung' },
  { key: 'cloud_login', label: 'Đăng nhập Google Cloud Hub' },
  { key: 'file_drop', label: 'Thả file vào Vịt' },
  { key: 'skill_evolve_start', label: 'SkillEvolver: Bắt đầu triệu hồi & sinh Skill mới' },
  { key: 'bug_squish_fix', label: 'Sửa lỗi / Vá Skill / Dọn Bug thành công' },
  { key: 'chart_render', label: 'Vẽ biểu đồ & Phân tích dữ liệu Excel' },
  { key: 'idle_edge_peek', label: 'Rình mép màn hình khi người dùng rảnh' },
  { key: 'multiverse_rift', label: 'Đa Vũ Trụ Vịt: Triệu hồi nhiều phiên bản Vịt' },
  { key: 'astro_chemistry', label: 'Phi Hành Gia & Hình Cầu Nguyên Tố Hóa Học' },
  { key: 'hero_captain_endgame', label: 'Captain America: Avenger Tập Hợp (Endgame)' },
  { key: 'hero_thor_endgame', label: 'Thor: Stormbreaker Nổ Sét (Endgame)' },
  { key: 'hero_spiderman_web', label: 'Spider-Man: Đu Tơ & Ôi Lưng Tôi' },
  { key: 'hero_ironman_snap', label: 'Iron Man: Bay Lượn & Búng Tay (Endgame)' },
  { key: 'hero_santa_sleigh', label: 'Ông Già Noel: Cưỡi Xe Vịt Qua Màn Hình' },
  { key: 'weather:clear', label: 'Thời tiết: Trời Quang' },
  { key: 'weather:rain', label: 'Thời tiết: Mưa & Dông' },
  { key: 'weather:hot', label: 'Thời tiết: Nắng Nóng' },
  { key: 'weather:cold', label: 'Thời tiết: Lạnh & Tuyết' },
  { key: 'weather:wind', label: 'Thời tiết: Gió Mạnh' },
  { key: 'weather:night', label: 'Thời tiết: Ban Đêm' },
  { key: 'panel:studio-panel', label: 'Mở trang Studio 3D' },
  { key: 'panel:tarot-modal', label: 'Mở trang Tarot' },
  { key: 'panel:duck-workspace-modal', label: 'Mở trang Duck Workspace & Skills' },
  { key: 'panel:mini-screen-panel', label: 'Mở trang Mini Screen' },
  { key: 'panel:notification-panel', label: 'Mở trang Notification' },
  { key: 'panel:p2p-arena-panel', label: 'Mở trang P2P Arena' },
  { key: 'panel:pc-control-modal', label: 'Mở trang Điều khiển PC' },
  { key: 'panel:long-memory-panel', label: 'Mở trang Long Memory' },
  { key: 'panel:ocr-translate-modal', label: 'Mở trang OCR Dịch' },
  { key: 'panel:live-web-app-modal', label: 'Mở trang Live Web App 3D' },
  { key: 'panel:left-telemetry-panel', label: 'Mở bảng Telemetry' },
  { key: 'panel:file-dashboard-modal', label: 'Mở bảng Phân tích File' },
  { key: 'panel:anim-manager-modal', label: 'Mở bảng Quản lý Hoạt ảnh' },
  { key: 'panel:sticky-notes-widget', label: 'Mở bảng Ghi chú & Lịch hẹn' },
  { key: 'panel:english-coach-modal', label: 'Mở trang Học Tiếng Anh' },
  { key: 'panel:master-math-modal', label: 'Mở trang Master Math (Toán Lớp 1-12)' },
];

export const FX_CATALOG: Array<{ id: AnimFxId; label: string }> = [
  { id: 'none', label: 'Không hiệu ứng' },
  { id: 'prop_books', label: '3 Cuốn Sách Bay 3D' },
  { id: 'prop_pipe', label: 'Hút Tẩu Thuốc 3D + Khói' },
  { id: 'prop_question', label: 'Dấu Hỏi Chấm ? 3D' },
  { id: 'prop_exclamation', label: 'Dấu Chấm Than ! 3D' },
  { id: 'prop_lightbulb', label: 'Bóng Đèn Ý Tưởng 3D' },
  { id: 'prop_coffee', label: 'Tách Cà Phê Nóng 3D' },
  { id: 'prop_zzz', label: 'Bong Bóng Ngủ Zzz 3D' },
  { id: 'prop_magnifier', label: 'Kính Lúp Thám Tử 3D' },
  { id: 'prop_music', label: 'Nốt Nhạc 3D Bay' },
  { id: 'prop_trophy', label: 'Cúp Vàng Chiến Thắng 3D' },
  { id: 'prop_hearts', label: 'Trái Tim Hồng 3D Bay' },
  { id: 'prop_hologram', label: 'Màn Hình Hologram Sci-Fi 3D' },
  { id: 'prop_dumbbell', label: 'Tạ Đôi Tập Gym 3D' },
  { id: 'prop_camera_flash', label: 'Máy Ảnh & Chớp Flash 3D' },
  { id: 'prop_crown_aura', label: 'Hào Quang Vương Miện & Kim Cương 3D' },
  { id: 'prop_lightning_aura', label: 'Siêu Năng Lượng Sấm Sét 3D' },
  { id: 'prop_magic_circle', label: 'Vòng Ma Thuật Triệu Hồi 3D' },
  { id: 'prop_hammer', label: 'Búa Đập Bug 3D' },
  { id: 'prop_envelope', label: 'Phong Thư Phát Sáng 3D' },
  { id: 'prop_easel', label: 'Giá Vẽ & Biểu Đồ 3D' },
  { id: 'prop_multiverse_ducks', label: 'Đa Vũ Trụ 5 Biến Thể Vịt 3D' },
  { id: 'prop_element_sphere', label: 'Hình Cầu Nguyên Tố Hóa Học & Phi Hành Gia 3D' },
  { id: 'prop_captain_endgame', label: 'Captain America: Khiên Vibranium & Búa Mjolnir 3D' },
  { id: 'prop_thor_endgame', label: 'Thor: Rìu Stormbreaker & Vụ Nổ Sấm Sét 3D' },
  { id: 'prop_spiderman_web', label: 'Spider-Man: Dây Tơ Nhện 3D' },
  { id: 'prop_ironman_snap', label: 'Iron Man: Phản Lực & Găng Tay Nano 6 Đá Vô Cực 3D' },
  { id: 'prop_santa_duck_sleigh', label: 'Xe Trượt Tuyết & Vịt Tuần Lộc Noel 3D' },
  { id: 'sparkle', label: 'Lấp lánh xanh' },
  { id: 'confetti', label: 'Pháo giấy nhiều màu' },
  { id: 'hearts', label: 'Bụi hồng trái tim' },
  { id: 'stars', label: 'Sao vàng bay' },
  { id: 'shockwave', label: 'Sóng xung kích' },
  { id: 'scan', label: 'Tia quét Scan' },
  { id: 'alert', label: 'Cảnh báo đỏ' },
  { id: 'smoke', label: 'Khói bụi' },
];

export const SOUND_CATALOG: Array<{ id: AnimSoundId; label: string }> = [
  { id: 'clip', label: 'Theo hoạt ảnh (Tự động)' },
  { id: 'none', label: 'Im lặng' },
  { id: 'curious', label: 'Hỏi thăm (Quack?)' },
  { id: 'chirp', label: 'Líu ríu vui nhộn' },
  { id: 'squawk', label: 'Giật mình sắc' },
  { id: 'mutter', label: 'Lầm bầm trầm' },
  { id: 'quack', label: 'Tiếng Quạc' },
  { id: 'beak_tap', label: 'Gõ mỏ khẽ' },
  { id: 'yawn', label: 'Ngáp dài hạ tông' },
  { id: 'wake', label: 'Vươn vai tỉnh giấc' },
  { id: 'purr', label: 'Rù trầm rình mồi' },
  { id: 'muffled_quack', label: 'Quạc tự hào (nghẹt mỏ)' },
  { id: 'flop_slide', label: 'Trượt tông ăn vạ' },
  { id: 'chime', label: 'Chuông thành công' },
  { id: 'jump', label: 'Bật nhảy' },
  { id: 'whoosh', label: 'Vút gió' },
  { id: 'alert', label: 'Bíp cảnh báo' },
  { id: 'land', label: 'Tiếp đất' },
];

export const EXPRESSION_CATALOG: Array<{ id: FaceExpression | 'none'; label: string }> = [
  { id: 'none', label: 'Giữ nguyên' },
  { id: 'happy', label: 'Vui vẻ' },
  { id: 'surprised', label: 'Ngạc nhiên' },
  { id: 'sad', label: 'Buồn' },
  { id: 'talk', label: 'Nói chuyện' },
  { id: 'neutral', label: 'Bình thường' },
];

/* ------------------------------------------------------------------ */
/* 4. Lưu trữ Bindings                                                  */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = 'mate_anim_bindings_v1';
const MASTER_KEY = 'mate_anim_binder_enabled';
const SCHEMA_KEY = 'mate_anim_bindings_schema';
const SCHEMA_VERSION = '12';

let bindings: AnimBinding[] = [];
let masterEnabled = localStorage.getItem(MASTER_KEY) !== 'false';
const changeListeners = new Set<() => void>();
const fireListeners = new Set<(b: AnimBinding | null, clip: AnimClipDef) => void>();

function newId(): string {
  return `ab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function mk(
  triggerType: AnimTriggerType,
  triggerKey: string,
  phase: AnimTriggerPhase,
  clipId: string,
  fx: AnimFxId = 'none',
  expression: FaceExpression | 'none' = 'none',
  sound: AnimSoundId = 'none',
  opts?: { loop?: boolean; cooldownSec?: number }
): AnimBinding {
  const clip = getClipById(clipId);
  return {
    id: newId(),
    enabled: true,
    triggerType,
    triggerKey,
    phase,
    clipId,
    durationSec: clip?.defaultDuration ?? 1.5,
    fx,
    expression,
    sound,
    cooldownSec: opts?.cooldownSec ?? 1.5,
    fireCount: 0,
    loop: opts?.loop ?? false,
  };
}

export function createDefaultBindings(): AnimBinding[] {
  return [
    // Vòng đời ứng dụng, AI Chat & Phản xạ tương tác
    mk('event', 'app_start', 'enter', 'polite_bow', 'none', 'happy', 'none'),
    mk('event', 'cloud_login', 'enter', 'polite_bow', 'prop_crown_aura', 'happy', 'chime'),
    mk('event', 'chat_send', 'enter', 'curious_inspect', 'prop_question', 'none', 'none'),
    mk('event', 'ai_thinking', 'enter', 'ai_thinking_orbit', 'prop_hologram', 'none', 'none', { loop: true, cooldownSec: 1.0 }),
    mk('event', 'ai_thinking', 'enter', 'think', 'prop_pipe', 'none', 'none', { loop: true, cooldownSec: 1.0 }),
    mk('event', 'chat_reply', 'enter', 'chat_explain', 'sparkle', 'happy', 'none', { cooldownSec: 1.2 }),
    mk('event', 'chat_reply', 'enter', 'eureka_idea', 'prop_lightbulb', 'happy', 'clip', { cooldownSec: 1.2 }),
    mk('event', 'chat_reply', 'enter', 'nod', 'none', 'happy', 'none', { cooldownSec: 1.2 }),
    mk('event', 'duck_poke', 'enter', 'poke_giggle', 'prop_hearts', 'happy', 'none', { cooldownSec: 0.7 }),
    mk('event', 'duck_poke', 'enter', 'love_serenade', 'prop_hearts', 'happy', 'clip', { cooldownSec: 0.7 }),
    mk('event', 'duck_poke', 'enter', 'jelly', 'sparkle', 'happy', 'none', { cooldownSec: 0.7 }),
    mk('event', 'duck_poke', 'enter', 'heartbeat', 'hearts', 'happy', 'none', { cooldownSec: 0.7 }),
    mk('event', 'duck_poke', 'enter', 'sneeze', 'smoke', 'surprised', 'none', { cooldownSec: 0.7 }),
    mk('event', 'duck_drag_end', 'enter', 'jelly', 'none', 'none', 'none', { cooldownSec: 1.2 }),
    mk('event', 'duck_land_heavy', 'enter', 'dizzy_spin', 'stars', 'surprised', 'none', { cooldownSec: 2.2 }),
    mk('event', 'duck_wake', 'enter', 'wake_stretch', 'sparkle', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'food_spawn', 'enter', 'curious_inspect', 'none', 'surprised', 'none', { cooldownSec: 1.5 }),
    mk('event', 'food_eat', 'enter', 'chomp', 'confetti', 'happy', 'none', { cooldownSec: 1.5 }),
    mk('event', 'schedule_alarm', 'enter', 'startled_hop', 'prop_exclamation', 'surprised', 'clip', { cooldownSec: 1.5 }),
    mk('event', 'notif_incoming', 'enter', 'mail_deliver', 'prop_envelope', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'notif_incoming', 'enter', 'surprise', 'prop_exclamation', 'surprised', 'none', { cooldownSec: 2.0 }),
    mk('event', 'hw_high_alert', 'enter', 'shiver', 'alert', 'surprised', 'none', { cooldownSec: 3.0 }),
    mk('event', 'p2p_victory', 'enter', 'celebrate_backhop', 'prop_trophy', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'p2p_defeat', 'enter', 'dramatic_flop', 'smoke', 'sad', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'tarot_good', 'enter', 'royal_parade', 'prop_crown_aura', 'happy', 'clip', { cooldownSec: 1.5 }),
    mk('event', 'tarot_bad', 'enter', 'facepalm', 'alert', 'sad', 'none', { cooldownSec: 1.5 }),
    mk('event', 'file_drop', 'enter', 'reading_study', 'prop_books', 'surprised', 'none'),
    mk('event', 'skill_evolve_start', 'enter', 'skill_forge_cast', 'prop_magic_circle', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'bug_squish_fix', 'enter', 'bug_squish', 'prop_hammer', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'chart_render', 'enter', 'chart_paint', 'prop_easel', 'happy', 'clip', { cooldownSec: 2.0 }),
    mk('event', 'idle_edge_peek', 'enter', 'edge_peek_spy', 'none', 'none', 'clip', { cooldownSec: 45.0 }),
    mk('event', 'multiverse_rift', 'enter', 'duck_multiverse', 'prop_multiverse_ducks', 'happy', 'clip', { cooldownSec: 3.0 }),
    mk('event', 'astro_chemistry', 'enter', 'astro_element_sphere', 'prop_element_sphere', 'happy', 'clip', { cooldownSec: 3.0 }),
    mk('event', 'hero_captain_endgame', 'enter', 'hero_captain_endgame', 'prop_captain_endgame', 'happy', 'clip', { cooldownSec: 2.5 }),
    mk('event', 'hero_thor_endgame', 'enter', 'hero_thor_endgame', 'prop_thor_endgame', 'surprised', 'clip', { cooldownSec: 2.5 }),
    mk('event', 'hero_spiderman_web', 'enter', 'hero_spiderman_web', 'prop_spiderman_web', 'sad', 'clip', { cooldownSec: 2.5 }),
    mk('event', 'hero_ironman_snap', 'enter', 'hero_ironman_snap', 'prop_ironman_snap', 'happy', 'clip', { cooldownSec: 2.5 }),
    mk('event', 'hero_santa_sleigh', 'enter', 'hero_santa_sleigh', 'prop_santa_duck_sleigh', 'happy', 'clip', { cooldownSec: 3.0 }),

    // Thời tiết 3D
    mk('event', 'weather:clear', 'enter', 'weather_sunbathe', 'none', 'happy', 'none'),
    mk('event', 'weather:rain', 'enter', 'shy_sit', 'none', 'none', 'clip'),
    mk('event', 'weather:hot', 'enter', 'weather_sunbathe', 'none', 'happy', 'clip'),
    mk('event', 'weather:cold', 'enter', 'weather_shiver', 'none', 'none', 'clip'),
    mk('event', 'weather:wind', 'enter', 'weather_breeze', 'none', 'none', 'clip'),
    mk('event', 'weather:night', 'enter', 'sleepy_doze', 'prop_zzz', 'none', 'none'),

    // Mở các Trang / Dialog ứng dụng
    mk('event', 'panel:studio-panel', 'enter', 'bow', 'sparkle', 'happy', 'none'),
    mk('event', 'panel:tarot-modal', 'enter', 'levitate', 'stars', 'none', 'none'),
    mk('event', 'panel:duck-workspace-modal', 'enter', 'skill_forge_cast', 'prop_magic_circle', 'happy', 'clip'),
    mk('event', 'panel:mini-screen-panel', 'enter', 'paparazzi_pose', 'prop_camera_flash', 'happy', 'none'),
    mk('event', 'panel:notification-panel', 'enter', 'mail_deliver', 'prop_envelope', 'happy', 'none'),
    mk('event', 'panel:p2p-arena-panel', 'enter', 'cyber_salute', 'prop_crown_aura', 'happy', 'none'),
    mk('event', 'panel:pc-control-modal', 'enter', 'hologram_code', 'prop_hologram', 'none', 'none'),
    mk('event', 'panel:long-memory-panel', 'enter', 'reading_study', 'prop_books', 'none', 'none'),
    mk('event', 'panel:ocr-translate-modal', 'enter', 'detective_scan', 'prop_magnifier', 'none', 'none'),
    mk('event', 'panel:live-web-app-modal', 'enter', 'hologram_code', 'prop_hologram', 'happy', 'none'),
    mk('event', 'panel:left-telemetry-panel', 'enter', 'gym_pump', 'prop_dumbbell', 'none', 'none'),
    mk('event', 'panel:file-dashboard-modal', 'enter', 'chart_paint', 'prop_easel', 'happy', 'clip'),
    mk('event', 'panel:anim-manager-modal', 'enter', 'hologram_code', 'prop_hologram', 'none', 'none'),
    mk('event', 'panel:sticky-notes-widget', 'enter', 'coffee_sip', 'prop_coffee', 'happy', 'none'),
    mk('event', 'panel:english-coach-modal', 'enter', 'reading_study', 'prop_books', 'happy', 'none'),
    mk('event', 'panel:master-math-modal', 'enter', 'reading_study', 'prop_books', 'happy', 'none'),

    // AI Tools & Tác vụ cụ thể
    mk('tool', 'web_search', 'start', 'curious_inspect', 'prop_question', 'none', 'none'),
    mk('tool', 'web_search', 'success', 'eureka_idea', 'prop_lightbulb', 'happy', 'clip'),
    mk('tool', 'open_app', 'start', 'happy_wiggle', 'prop_music', 'happy', 'clip'),
    mk('tool', 'open_file', 'start', 'hop', 'sparkle', 'happy', 'none'),
    mk('tool', 'open_folder', 'start', 'hop', 'sparkle', 'happy', 'none'),
    mk('tool', 'screenshot', 'start', 'paparazzi_pose', 'prop_camera_flash', 'happy', 'clip'),
    mk('tool', 'ocr', 'start', 'detective_scan', 'prop_magnifier', 'none', 'none'),
    mk('tool', 'ocr', 'success', 'reading_study', 'prop_books', 'happy', 'clip'),
    mk('tool', 'vision', 'start', 'scan_look', 'prop_magnifier', 'none', 'none'),
    mk('tool', 'weather_3d', 'start', 'curious_inspect', 'prop_question', 'none', 'none'),
    mk('tool', 'tarot', 'start', 'levitate', 'stars', 'none', 'none'),
    mk('tool', 'telemetry', 'start', 'pipe_ponder', 'prop_pipe', 'none', 'none'),
    mk('tool', 'hardware', 'start', 'gym_pump', 'prop_dumbbell', 'none', 'clip'),
    mk('tool', 'media', 'start', 'groove', 'prop_music', 'happy', 'none'),
    mk('tool', 'media', 'success', 'cheer', 'prop_music', 'happy', 'none'),
    mk('tool', 'timer', 'start', 'surprise', 'prop_exclamation', 'surprised', 'none'),
    mk('tool', 'news', 'start', 'coffee_sip', 'prop_coffee', 'none', 'none'),
    mk('tool', 'english', 'start', 'reading_study', 'prop_books', 'none', 'none'),
    mk('tool', 'english', 'success', 'cheer', 'confetti', 'happy', 'none'),
    mk('tool', 'git_status', 'start', 'typing', 'none', 'none', 'none'),
    mk('tool', 'port_manager', 'start', 'typing', 'none', 'none', 'none'),
    mk('tool', 'process_manager', 'start', 'bug_squish', 'prop_hammer', 'none', 'clip'),
    mk('tool', 'clipboard', 'start', 'typing', 'none', 'none', 'none'),
    mk('tool', 'clipboard', 'success', 'nod', 'sparkle', 'happy', 'none'),
    mk('tool', 'clipboard_history', 'start', 'typing', 'none', 'none', 'none'),
    mk('tool', 'sticky_note', 'start', 'hop', 'sparkle', 'happy', 'none'),
    mk('tool', 'sticky_note', 'success', 'nod', 'sparkle', 'happy', 'none'),
    mk('tool', 'system_control', 'start', 'cyber_salute', 'prop_crown_aura', 'none', 'clip'),
    mk('tool', 'control_window', 'start', 'focus_guard', 'none', 'none', 'none'),
    mk('tool', 'window_layout', 'start', 'stretch', 'none', 'happy', 'none'),
    mk('tool', 'macro', 'start', 'super_saiyan_charge', 'prop_lightning_aura', 'none', 'clip'),
    mk('tool', 'workspace', 'start', 'chart_paint', 'prop_easel', 'none', 'clip'),
    mk('tool', 'workspace', 'success', 'proud_carry', 'prop_trophy', 'happy', 'none'),
    mk('tool', 'forge_tool', 'start', 'skill_forge_cast', 'prop_magic_circle', 'none', 'clip'),
    mk('tool', 'forge_tool', 'success', 'super_saiyan_charge', 'prop_lightning_aura', 'happy', 'clip'),
    mk('tool', 'cloud_hub', 'start', 'hologram_code', 'prop_hologram', 'none', 'none'),
    mk('tool', 'cloud_hub', 'success', 'mail_deliver', 'prop_envelope', 'happy', 'clip'),
    mk('tool', 'p2p_arena', 'start', 'cyber_salute', 'prop_crown_aura', 'none', 'clip'),
    mk('tool', 'long_memory', 'start', 'focus_guard', 'none', 'none', 'none'),
    mk('tool', 'file_cleanup', 'start', 'scan_look', 'scan', 'none', 'none'),
    mk('tool', 'file_cleanup', 'success', 'bug_squish', 'prop_hammer', 'happy', 'clip'),
    mk('tool', 'desktop_icon', 'start', 'scan_look', 'none', 'none', 'none'),
    mk('tool', 'accessory', 'start', 'twirl', 'sparkle', 'happy', 'none'),
    mk('tool', 'swim', 'start', 'twirl', 'sparkle', 'happy', 'none'),
    mk('tool', 'goose_mode', 'start', 'front_flip', 'shockwave', 'happy', 'none'),
    mk('tool', 'beat_dance', 'start', 'groove', 'prop_music', 'happy', 'none'),
    mk('tool', 'random_fx', 'start', 'front_flip', 'shockwave', 'happy', 'none'),
    mk('tool', 'edge_peek', 'start', 'edge_peek_spy', 'none', 'none', 'clip'),
    mk('tool', 'edge_peek', 'success', 'focus_guard', 'none', 'none', 'none', { loop: true, cooldownSec: 3.0 }),
    mk('tool', '*', 'success', 'wing_flutter_joy', 'sparkle', 'happy', 'none', { cooldownSec: 1.8 }),
    mk('tool', '*', 'success', 'celebrate_backhop', 'confetti', 'happy', 'clip', { cooldownSec: 1.8 }),
    mk('tool', '*', 'success', 'victory', 'prop_trophy', 'happy', 'none', { cooldownSec: 1.8 }),
    mk('tool', '*', 'error', 'dramatic_flop', 'prop_exclamation', 'sad', 'clip', { cooldownSec: 2.0 }),
    mk('tool', '*', 'error', 'facepalm', 'prop_exclamation', 'sad', 'none', { cooldownSec: 2.0 }),
    mk('tool', '*', 'error', 'head_shake', 'none', 'sad', 'none', { cooldownSec: 2.0 }),

    // Custom Skills & Trạng thái nhân vật
    mk('skill', '*', 'start', 'typing', 'none', 'none', 'none'),
    mk('skill', '*', 'success', 'proud_carry', 'prop_trophy', 'happy', 'clip'),
    mk('skill', '*', 'success', 'victory', 'prop_trophy', 'happy', 'chime'),
    mk('skill', '*', 'error', 'shy_sit', 'prop_exclamation', 'sad', 'clip'),
    mk('skill', '*', 'error', 'sad', 'prop_exclamation', 'sad', 'none'),
    mk('skill', '*', 'error', 'head_shake', 'none', 'sad', 'none'),
    mk('state', 'HEADPAT', 'enter', 'happy_wiggle', 'hearts', 'happy', 'clip', { cooldownSec: 1.2 }),
    mk('state', 'HEADPAT', 'enter', 'love_serenade', 'prop_hearts', 'happy', 'clip', { cooldownSec: 1.2 }),
    mk('state', 'ALERT', 'enter', 'startled_hop', 'prop_exclamation', 'surprised', 'clip'),
    mk('state', 'EATING', 'enter', 'chomp', 'none', 'happy', 'none', { cooldownSec: 1.8 }),
    mk('state', 'TIRED', 'enter', 'sleepy_doze', 'prop_zzz', 'sad', 'clip'),
    mk('state', 'IDLE', 'enter', 'idle_alive', 'none', 'none', 'none', { loop: true, cooldownSec: 10 }),
    mk('state', 'SITTING_WINDOW', 'enter', 'idle_alive', 'none', 'none', 'none', { loop: true, cooldownSec: 12 }),
  ];
}

function sanitizeBinding(raw: Partial<AnimBinding>): AnimBinding | null {
  if (!raw || typeof raw !== 'object') return null;
  const clipId = String(raw.clipId || '');
  if (!CLIP_MAP.has(clipId)) return null;
  const tt = raw.triggerType;
  if (tt !== 'tool' && tt !== 'skill' && tt !== 'state' && tt !== 'event') return null;
  const phase: AnimTriggerPhase =
    raw.phase === 'start' || raw.phase === 'success' || raw.phase === 'error' || raw.phase === 'enter'
      ? raw.phase
      : tt === 'tool' || tt === 'skill'
        ? 'start'
        : 'enter';
  const rawKey = String(raw.triggerKey || '*');
  const legacyNormalized =
    tt === 'event' && rawKey === 'panel:tool-forge-modal'
      ? 'panel:duck-workspace-modal'
      : rawKey;
  const normalizedKey = tt === 'tool' ? normalizeToolTriggerKey(legacyNormalized) : legacyNormalized;
  return {
    id: String(raw.id || newId()),
    enabled: raw.enabled !== false,
    triggerType: tt,
    triggerKey: normalizedKey || '*',
    phase,
    clipId,
    durationSec: THREE.MathUtils.clamp(Number(raw.durationSec) || 1.5, 0.4, 24),
    fx: (FX_CATALOG.some((f) => f.id === raw.fx) ? raw.fx : 'none') as AnimFxId,
    expression: (EXPRESSION_CATALOG.some((e) => e.id === raw.expression)
      ? raw.expression
      : 'none') as FaceExpression | 'none',
    sound: (SOUND_CATALOG.some((s) => s.id === raw.sound) ? raw.sound : 'none') as AnimSoundId,
    cooldownSec: THREE.MathUtils.clamp(Number(raw.cooldownSec ?? 1.5), 0, 60),
    fireCount: Math.max(0, Math.floor(Number(raw.fireCount) || 0)),
    loop: raw.loop === true,
  };
}

function migrateLegacyBindings() {
  if (localStorage.getItem(SCHEMA_KEY) === SCHEMA_VERSION) return;
  let dirty = false;

  // Dọn app_start cũ khỏi sparkle+audio gây bật AudioService khi vừa mở app
  for (const b of bindings) {
    if (
      b.triggerType === 'event' &&
      b.triggerKey === 'app_start' &&
      b.clipId === 'polite_bow' &&
      b.fx === 'sparkle' &&
      b.sound === 'clip'
    ) {
      b.fx = 'none';
      b.sound = 'none';
      dirty = true;
    }
    // Nâng cấp tự động các quy tắc cũ sang 5 hoạt ảnh 3D mới (Schema v7)
    if (b.triggerType === 'tool' && b.triggerKey === 'forge_tool' && b.phase === 'start' && b.clipId === 'hologram_code') {
      b.clipId = 'skill_forge_cast';
      b.fx = 'prop_magic_circle';
      b.durationSec = 3.4;
      b.sound = 'clip';
      dirty = true;
    }
    if (b.triggerType === 'event' && b.triggerKey === 'panel:tool-forge-modal') {
      b.triggerKey = 'panel:duck-workspace-modal';
      if (b.clipId === 'pipe_ponder') {
        b.clipId = 'skill_forge_cast';
        b.fx = 'prop_magic_circle';
        b.durationSec = 3.4;
        b.sound = 'clip';
      }
      dirty = true;
    }
    if (b.triggerType === 'event' && b.triggerKey === 'panel:file-dashboard-modal' && b.clipId === 'detective_scan') {
      b.clipId = 'chart_paint';
      b.fx = 'prop_easel';
      b.durationSec = 3.2;
      b.sound = 'clip';
      dirty = true;
    }
    if (b.triggerType === 'event' && b.triggerKey === 'panel:notification-panel' && b.clipId === 'peek') {
      b.clipId = 'mail_deliver';
      b.fx = 'prop_envelope';
      b.durationSec = 2.8;
      dirty = true;
    }
    if (b.triggerType === 'tool' && b.triggerKey === 'edge_peek' && b.phase === 'start' && b.clipId === 'peek') {
      b.clipId = 'edge_peek_spy';
      b.durationSec = 3.4;
      b.sound = 'clip';
      dirty = true;
    }
    if (b.triggerType === 'event' && b.triggerKey === 'astro_chemistry' && b.clipId === 'astro_element_sphere' && b.durationSec < 12.0) {
      b.durationSec = 12.0;
      dirty = true;
    }
    if (b.triggerType === 'event' && b.triggerKey === 'multiverse_rift' && b.clipId === 'duck_multiverse' && b.durationSec < 6.8) {
      b.durationSec = 6.8;
      dirty = true;
    }
  }

  // Bổ sung không phá hủy các quy tắc mới theo cả trigger + clipId
  const defaults = createDefaultBindings();
  for (const def of defaults) {
    const exists = bindings.some(
      (b) =>
        b.triggerType === def.triggerType &&
        b.triggerKey.toLowerCase() === def.triggerKey.toLowerCase() &&
        b.phase === def.phase &&
        b.clipId === def.clipId
    );
    if (!exists) {
      bindings.push(def);
      dirty = true;
    }
  }

  localStorage.setItem(SCHEMA_KEY, SCHEMA_VERSION);
  if (dirty) persistBindings();
}

function loadBindings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        bindings = parsed
          .map((x) => sanitizeBinding(x))
          .filter((x): x is AnimBinding => x !== null);
        migrateLegacyBindings();
        return;
      }
    }
  } catch {
    // dữ liệu hỏng -> dùng mặc định
  }
  bindings = createDefaultBindings();
  localStorage.setItem(SCHEMA_KEY, SCHEMA_VERSION);
  persistBindings();
}

let persistTimer: number | null = null;
function persistBindings() {
  if (persistTimer !== null) window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
    } catch {
      // bỏ qua lỗi quota
    }
  }, 120);
}

function emitChange() {
  persistBindings();
  changeListeners.forEach((fn) => fn());
}

export function getBindings(): AnimBinding[] {
  return bindings;
}

export function upsertBinding(b: AnimBinding) {
  const clean = sanitizeBinding(b);
  if (!clean) return;
  const idx = bindings.findIndex((x) => x.id === clean.id);
  if (idx >= 0) bindings[idx] = clean;
  else bindings.unshift(clean);
  emitChange();
}

export function removeBinding(id: string) {
  bindings = bindings.filter((b) => b.id !== id);
  emitChange();
}

export function toggleBinding(id: string, enabled: boolean) {
  const b = bindings.find((x) => x.id === id);
  if (b) {
    b.enabled = enabled;
    emitChange();
  }
}

export function resetBindingsToDefault() {
  bindings = createDefaultBindings();
  emitChange();
}

export function exportBindingsJson(): string {
  return JSON.stringify(bindings, null, 2);
}

export function importBindingsJson(json: string): number {
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed)) throw new Error('JSON phải là một mảng bindings');
  const list = parsed.map((x) => sanitizeBinding(x)).filter((x): x is AnimBinding => x !== null);
  bindings = list;
  emitChange();
  return list.length;
}

export function isAnimBinderEnabled(): boolean {
  return masterEnabled;
}

export function setAnimBinderEnabled(on: boolean) {
  masterEnabled = on;
  localStorage.setItem(MASTER_KEY, on ? 'true' : 'false');
  if (!on) players.length = 0;
  changeListeners.forEach((fn) => fn());
}

export function onBindingsChanged(fn: () => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function onAnimationFired(fn: (b: AnimBinding | null, clip: AnimClipDef) => void): () => void {
  fireListeners.add(fn);
  return () => fireListeners.delete(fn);
}

/* ------------------------------------------------------------------ */
/* 5. Runtime: Phát hoạt ảnh & Overlay Undo/Apply                       */
/* ------------------------------------------------------------------ */

interface ActivePlayer {
  clip: AnimClipDef;
  t: number;
  duration: number;
  loop: boolean;
  boundState: CharacterState | null;
  useClipAudio: boolean;
  firedCues: Set<number>;
}

const MAX_PLAYERS = 3;
const players: ActivePlayer[] = [];
const lastFireAt = new Map<string, number>();

export interface AnimationRlOverlayCommand {
  active: boolean;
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
  beakOpen: number;
}

const rlOverlayState: AnimationRlOverlayCommand = {
  active: false,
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
  beakOpen: 0,
};

export function getAnimationRlOverlayCommand(): AnimationRlOverlayCommand {
  return rlOverlayState;
}

const CLIP_TO_RL_POLICY_MAP: Record<string, MicroDuckRlPolicyId> = {
  // Lăn / Lộn nhào vật lý
  circle_somersault: 'backflip_circle',
  super_high_jump: 'high_jump',
  front_flip: 'backflip_circle',
  celebrate_backhop: 'high_jump',
  hero_captain_endgame: 'roulade',
  hero_spiderman_web: 'sideroll',
  // Xoay vòng thăng bằng
  dizzy_spin: 'spin',
  twirl: 'spin',
  duck_multiverse: 'spin',
  astro_element_sphere: 'spin',
  skill_forge_cast: 'spin',
  paparazzi_pose: 'spin',
  // Ngồi gọn / nghỉ / học / tập trung
  shy_sit: 'sitstand',
  dramatic_flop: 'sitstand',
  sleepy_doze: 'sitstand',
  reading_study: 'sitstand',
  pipe_ponder: 'sitstand',
  coffee_sip: 'sitstand',
  weather_sunbathe: 'sitstand',
  sad: 'sitstand',
  facepalm: 'sitstand',
  typing: 'sitstand',
  // Lết lùi / run rẩy né tránh
  weather_shiver: 'backwards_scoot',
  shiver: 'backwards_scoot',
  // Đi bộ / Diễu hành / Chạy báo tin
  royal_parade: 'velocity',
  proud_carry: 'velocity',
  mail_deliver: 'running',
  hero_santa_sleigh: 'running',
  // Vươn vai / Đứng thẳng
  wake_stretch: 'stand',
  stretch: 'stand',
  focus_guard: 'stand',
};

const FULL_BODY_ACROBATIC_RL_POLICIES = new Set<MicroDuckRlPolicyId>([
  'roulade',
  'sideroll',
  'backflip_circle',
  'high_jump',
  'standup',
  'spin',
  'velocity',
  'running',
  'backwards_scoot',
  'ball_kick',
  'ball_kick_left',
  'ground_pick',
  'step_up',
]);

let rlSitRestoreTimer: number | null = null;

const CLIP_TO_ORION_SKILL_MAP: Record<string, OrionSkillId> = {
  front_flip: 'hop',
  hop: 'hop',
  startled_hop: 'hop',
  celebrate_backhop: 'hop',
  cheer: 'hop',
  victory: 'hop',
  dizzy_spin: 'spin',
  twirl: 'spin',
  duck_multiverse: 'spin',
  astro_element_sphere: 'spin',
  skill_forge_cast: 'spin',
  groove: 'dance',
  happy_wiggle: 'dance',
  wing_flutter_joy: 'dance',
  paparazzi_pose: 'dance',
  love_serenade: 'dance',
  polite_bow: 'bow',
  bow: 'bow',
  nod: 'bow',
  curious_inspect: 'wave',
  cyber_salute: 'wave',
  poke_giggle: 'wave',
  shy_sit: 'sit',
  reading_study: 'sit',
  pipe_ponder: 'sit',
  coffee_sip: 'sit',
  typing: 'sit',
  sleepy_doze: 'sleep',
  dramatic_flop: 'recover',
  royal_parade: 'trot',
  proud_carry: 'trot',
  mail_deliver: 'run',
  hero_santa_sleigh: 'run',
};

const CLIP_TO_JUMPER_SKILL_MAP: Record<string, JumperSkillId> = {
  front_flip: 'jump',
  hop: 'jump',
  startled_hop: 'jump',
  celebrate_backhop: 'jump',
  hero_captain_endgame: 'jump',
  hero_spiderman_web: 'jump',
  groove: 'dance_crab',
  cheer: 'dance_crab',
  victory: 'dance_brazilian',
  happy_wiggle: 'dance_maze',
  wing_flutter_joy: 'dance_dream_wings',
  love_serenade: 'dance_dream_wings',
  paparazzi_pose: 'dance_brazilian',
  poke_giggle: 'gesture_hello',
  curious_inspect: 'claw_left',
  bug_squish: 'claw_right',
  stalking_crouch: 'claw_left',
  nod: 'gesture_bow',
  polite_bow: 'gesture_bow',
  bow: 'gesture_bow',
  cyber_salute: 'gesture_salute',
  proud_carry: 'gesture_paw',
  eureka_idea: 'claw_right',
  skill_forge_cast: 'claw_left',
  royal_parade: 'locomotion',
  mail_deliver: 'locomotion',
  hero_santa_sleigh: 'locomotion',
  twirl: 'locomotion',
  dizzy_spin: 'locomotion',
  duck_multiverse: 'dance_crab',
  astro_element_sphere: 'dance_maze',
};

export type CharacterAnimProfile = 'microduck' | 'jumper' | 'orion' | 'idol' | 'custom';
export type ClipOwnerKind = 'microduck' | 'jumper' | 'orion' | 'shared';
export type ClipCompatLevel = 'native' | 'mapped' | 'basic' | 'incompatible';

export interface CharacterProfileMeta {
  id: CharacterAnimProfile;
  label: string;
  shortLabel: string;
  engineLabel: string;
  accentClass: string;
}

export interface ClipCharCompatibility {
  owner: ClipOwnerKind;
  ownerLabel: string;
  level: ClipCompatLevel;
  canRun: boolean;
  badgeText: string;
  reason: string;
}

const CHARACTER_PROFILE_META: Record<CharacterAnimProfile, CharacterProfileMeta> = {
  microduck: {
    id: 'microduck',
    label: 'Vịt MicroDuck (ONNX 14-DoF)',
    shortLabel: 'MicroDuck',
    engineLabel: 'MuJoCo RL / ONNX',
    accentClass: 'char-microduck',
  },
  jumper: {
    id: 'jumper',
    label: 'Cua Jumper Crab (ONNX 22-DoF)',
    shortLabel: 'Jumper Crab',
    engineLabel: 'MuJoCo 6 Chân ONNX',
    accentClass: 'char-jumper',
  },
  orion: {
    id: 'orion',
    label: 'Chó Orion Robot Dog (IK 12-DoF)',
    shortLabel: 'Orion Dog',
    engineLabel: 'MuJoCo 4 Chân IK',
    accentClass: 'char-orion',
  },
  idol: {
    id: 'idol',
    label: 'Nhân Vật Idol 3D',
    shortLabel: 'Idol 3D',
    engineLabel: 'Khớp Xương 3D',
    accentClass: 'char-idol',
  },
  custom: {
    id: 'custom',
    label: 'Model VRM / GLB Tùy Chỉnh',
    shortLabel: 'VRM / GLB',
    engineLabel: 'Overlay 3D / FX',
    accentClass: 'char-custom',
  },
};

export function getCurrentCharacterAnimProfile(): CharacterAnimProfile {
  if (appState.currentVrm || appState.currentGlbScene) return 'custom';
  if (appState.builtinModelType === 'jumper') return 'jumper';
  if (appState.builtinModelType === 'orion') return 'orion';
  if (appState.builtinModelType === 'idol') return 'idol';
  return 'microduck';
}

export function getCharacterProfileMeta(profile: CharacterAnimProfile): CharacterProfileMeta {
  return CHARACTER_PROFILE_META[profile] || CHARACTER_PROFILE_META.microduck;
}

export function getClipOwnerKind(clip: AnimClipDef): ClipOwnerKind {
  if (clip.rlPolicy) return 'microduck';
  if (clip.jumperSkill) return 'jumper';
  if (clip.orionSkill) return 'orion';
  return 'shared';
}

export function getClipCompatibilityForCharacter(
  clip: AnimClipDef,
  profile: CharacterAnimProfile = getCurrentCharacterAnimProfile()
): ClipCharCompatibility {
  const owner = getClipOwnerKind(clip);

  if (owner === 'microduck') {
    if (profile === 'microduck') {
      return {
        owner,
        ownerLabel: 'Riêng MicroDuck',
        level: 'native',
        canRun: true,
        badgeText: 'Chạy gốc ONNX',
        reason: 'Kỹ năng ONNX vật lý 14-DoF thiết kế riêng cho Vịt MicroDuck',
      };
    }
    return {
      owner,
      ownerLabel: 'Riêng MicroDuck',
      level: 'incompatible',
      canRun: false,
      badgeText: 'Không chạy (Của Vịt)',
      reason: 'Kỹ năng ONNX riêng của MicroDuck — không chạy trên nhân vật hiện tại',
    };
  }

  if (owner === 'jumper') {
    if (profile === 'jumper') {
      return {
        owner,
        ownerLabel: 'Riêng Jumper',
        level: 'native',
        canRun: true,
        badgeText: 'Chạy gốc ONNX',
        reason: 'Kỹ năng ONNX 6 chân 22-DoF thiết kế riêng cho Cua Jumper Crab',
      };
    }
    return {
      owner,
      ownerLabel: 'Riêng Jumper',
      level: 'incompatible',
      canRun: false,
      badgeText: 'Không chạy (Của Jumper)',
      reason: 'Kỹ năng ONNX 6 chân riêng của Jumper Crab — không chạy trên nhân vật hiện tại',
    };
  }

  if (owner === 'orion') {
    if (profile === 'orion') {
      return {
        owner,
        ownerLabel: 'Riêng Orion',
        level: 'native',
        canRun: true,
        badgeText: 'Chạy gốc IK',
        reason: 'Kỹ năng IK 4 chân 12-DoF thiết kế riêng cho Chó Orion Robot Dog',
      };
    }
    return {
      owner,
      ownerLabel: 'Riêng Orion',
      level: 'incompatible',
      canRun: false,
      badgeText: 'Không chạy (Của Orion)',
      reason: 'Kỹ năng IK 4 chân riêng của Orion Robot Dog — không chạy trên nhân vật hiện tại',
    };
  }

  // Hoạt ảnh dùng chung (Biểu cảm, Vật lý, Vũ khí, Siêu anh hùng, Làm việc)
  if (profile === 'microduck') {
    if (CLIP_TO_RL_POLICY_MAP[clip.id]) {
      return {
        owner,
        ownerLabel: 'Dùng chung',
        level: 'mapped',
        canRun: true,
        badgeText: 'Chạy được (Map ONNX)',
        reason: 'Hoạt ảnh dùng chung được ánh xạ trực tiếp vào ONNX + Hybrid Overlay của MicroDuck',
      };
    }
    return {
      owner,
      ownerLabel: 'Dùng chung',
      level: 'native',
      canRun: true,
      badgeText: 'Chạy đầy đủ',
      reason: 'Chạy đầy đủ đầu, cổ, mỏ, thân, đèn LED và hiệu ứng 3D trên MicroDuck',
    };
  }

  if (profile === 'jumper') {
    if (CLIP_TO_JUMPER_SKILL_MAP[clip.id]) {
      return {
        owner,
        ownerLabel: 'Dùng chung',
        level: 'mapped',
        canRun: true,
        badgeText: 'Chạy được (Map ONNX)',
        reason: 'Tự động ánh xạ sang động tác 6 chân ONNX tương ứng của Jumper Crab kèm hiệu ứng 3D',
      };
    }
    return {
      owner,
      ownerLabel: 'Dùng chung',
      level: 'basic',
      canRun: true,
      badgeText: 'Chạy cơ bản (FX/Thân)',
      reason: 'Chạy nghiêng/nhảy toàn thân kèm vũ khí, đạo cụ 3D và âm thanh (chưa có policy chân riêng)',
    };
  }

  if (profile === 'orion') {
    if (CLIP_TO_ORION_SKILL_MAP[clip.id]) {
      return {
        owner,
        ownerLabel: 'Dùng chung',
        level: 'mapped',
        canRun: true,
        badgeText: 'Chạy được (Map IK)',
        reason: 'Tự động ánh xạ sang động tác 4 chân IK tương ứng của Orion Robot Dog kèm hiệu ứng 3D',
      };
    }
    return {
      owner,
      ownerLabel: 'Dùng chung',
      level: 'basic',
      canRun: true,
      badgeText: 'Chạy cơ bản (FX/Thân)',
      reason: 'Chạy nghiêng/nhảy toàn thân kèm vũ khí, đạo cụ 3D và âm thanh (chưa có động tác chân IK riêng)',
    };
  }

  if (profile === 'idol') {
    return {
      owner,
      ownerLabel: 'Dùng chung',
      level: 'native',
      canRun: true,
      badgeText: 'Chạy đầy đủ',
      reason: 'Chạy đầy đủ khớp xương, biểu cảm và hiệu ứng 3D trên Idol 3D',
    };
  }

  return {
    owner,
    ownerLabel: 'Dùng chung',
    level: 'basic',
    canRun: true,
    badgeText: 'Chạy cơ bản (FX/Thân)',
    reason: 'Chạy chuyển động thân tổng thể, vũ khí và hiệu ứng 3D trên model VRM/GLB',
  };
}

function dispatchClipToRealRlIfMounted(clip: AnimClipDef, durationSec: number) {
  // 1. Jumper Crab 22-DoF (MuJoCo + WebFsm + 11 ONNX)
  if (clip.jumperSkill && appState.builtinModelType !== 'jumper') {
    window.dispatchEvent(new CustomEvent('jumper-request-skill', { detail: { skill: clip.jumperSkill, durationSec } }));
    return;
  }
  if (appState.builtinModelType === 'jumper') {
    const jumperTarget = clip.jumperSkill ?? CLIP_TO_JUMPER_SKILL_MAP[clip.id] ?? null;
    if (!jumperTarget) return;
    if (!isRealJumperMounted() || !isJumperRlReady()) {
      window.dispatchEvent(new CustomEvent('jumper-request-skill', { detail: { skill: jumperTarget, durationSec } }));
      return;
    }
    if (jumperTarget === 'locomotion') {
      const isSpinClip = clip.id === 'twirl' || clip.id === 'dizzy_spin';
      appState.jumperManualOverrideTimer = Math.max(durationSec, 2.8);
      appState.setState(isSpinClip ? 'SPIN' : 'WALKING');
      triggerJumperSkill('locomotion');
      setJumperCommand(isSpinClip ? { vx: 0, vy: 0, wz: 2.3 } : { vx: 0.5, vy: 0, wz: 0 });
    } else {
      appState.jumperManualOverrideTimer = Math.max(durationSec, jumperTarget.startsWith('dance_') ? 6.5 : 3.8);
      appState.setState(jumperTarget.startsWith('dance_') ? 'DANCING' : 'IDLE');
      setJumperCommand({ vx: 0, vy: 0, wz: 0 });
      triggerJumperSkill(jumperTarget);
    }
    appState.activeJumperSkill = jumperTarget;
    return;
  }

  // 2. Orion Robot Dog 12-DOF (MuJoCo + 3-DOF Leg IK)
  if (clip.orionSkill && appState.builtinModelType !== 'orion') {
    window.dispatchEvent(new CustomEvent('orion-request-skill', { detail: { skill: clip.orionSkill, durationSec } }));
    return;
  }
  if (appState.builtinModelType === 'orion') {
    const orionTarget = clip.orionSkill ?? CLIP_TO_ORION_SKILL_MAP[clip.id] ?? null;
    if (!orionTarget) return;
    if (!isRealOrionMounted() || !isOrionIkReady()) {
      window.dispatchEvent(new CustomEvent('orion-request-skill', { detail: { skill: orionTarget, durationSec } }));
      return;
    }
    if (orionTarget === 'trot' || orionTarget === 'run') {
      appState.orionManualOverrideTimer = durationSec;
      appState.setState('WALKING');
      setOrionSkill(orionTarget);
      setOrionCommand({ vx: orionTarget === 'run' ? 0.85 : 0.48, vy: 0, wz: 0 });
    } else if (orionTarget === 'recover') {
      appState.orionManualOverrideTimer = Math.max(durationSec, 3.6);
      appState.setState('IDLE');
      if (!isOrionFallenOrRecovering()) {
        triggerOrionFallenState('side_left', 0.55, true);
      } else {
        setOrionSkill('recover', { autoReturnSkill: 'stand', durationSec: 2.8 });
      }
    } else if (orionTarget === 'stand' || orionTarget === 'sit' || orionTarget === 'sleep') {
      appState.orionManualOverrideTimer = orionTarget === 'stand' ? 0 : Math.max(durationSec, 3.8);
      appState.setState(orionTarget === 'sleep' ? 'SLEEP' : 'IDLE');
      setOrionSkill(orionTarget, orionTarget === 'stand' ? undefined : { autoReturnSkill: 'stand', durationSec });
      setOrionCommand({ vx: 0, vy: 0, wz: 0 });
    } else {
      appState.orionManualOverrideTimer = Math.max(durationSec, 2.8);
      appState.setState(orionTarget === 'dance' ? 'DANCING' : 'IDLE');
      setOrionSkill(orionTarget, { autoReturnSkill: 'stand', durationSec: Math.max(durationSec, 2.6) });
    }
    appState.activeOrionSkill = orionTarget;
    return;
  }

  // 3. MicroDuck Real RL (MuJoCo + 15 ONNX policies)
  if (
    appState.builtinModelType !== 'microduck' ||
    !appState.microduckRlMode ||
    !isRealMicroDuckMounted() ||
    !isMicroDuckRlReady()
  ) {
    return;
  }

  const targetPolicy = clip.rlPolicy ?? CLIP_TO_RL_POLICY_MAP[clip.id] ?? null;
  if (
    clip.defaultFx ||
    clip.id.startsWith('hero_') ||
    targetPolicy === 'backflip_circle' ||
    targetPolicy === 'high_jump' ||
    targetPolicy === 'ball_kick' ||
    targetPolicy === 'ball_kick_left'
  ) {
    alignMicroDuckYawToFront();
  }
  if (!targetPolicy) return;

  if (
    targetPolicy === 'ball_kick' ||
    targetPolicy === 'ball_kick_left' ||
    targetPolicy === 'ground_pick' ||
    targetPolicy === 'step_up' ||
    targetPolicy === 'roller' ||
    targetPolicy === 'roller_crouch'
  ) {
    window.dispatchEvent(new CustomEvent('microduck-request-skill', { detail: { policy: targetPolicy } }));
    return;
  }
  if (isRlArena3dActive()) {
    stopRlArena3d(false);
  }

  if (rlSitRestoreTimer !== null) {
    window.clearTimeout(rlSitRestoreTimer);
    rlSitRestoreTimer = null;
  }

  if (targetPolicy === 'velocity') {
    appState.rlManualOverrideTimer = durationSec;
    appState.setState('WALKING');
    setRlPolicy('velocity', { autoReturnPolicy: null, durationSec: 0 });
    setRlCommand({ vx: appState.microduckRollersMode ? 0.52 : 0.25, vy: 0, wz: 0 });
  } else if (targetPolicy === 'running') {
    appState.rlManualOverrideTimer = Math.max(durationSec, appState.microduckRollersMode ? 3.5 : 3.0);
    appState.setState('WALKING');
    setRlPolicy('running', { autoReturnPolicy: 'stand', durationSec: appState.microduckRollersMode ? 3.4 : 2.8 });
    setRlCommand({ vx: appState.microduckRollersMode ? 0.74 : 0.50, vy: 0, wz: 0 });
  } else if (targetPolicy === 'stand') {
    appState.rlManualOverrideTimer = 0;
    appState.setState('IDLE');
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0 });
  } else if (targetPolicy === 'sitstand') {
    appState.setState('IDLE');
    if (clip.id === 'rl_sit_stand') {
      const alreadySitting = getActiveRlPolicy() === 'sitstand' && getSitTargetFlag() === 1;
      if (alreadySitting) {
        setRlPolicy('sitstand', { sitFlag: 0 });
        appState.rlManualOverrideTimer = 4.2;
      } else {
        const sitHoldSec = Math.max(2.4, durationSec - 1.2);
        setRlPolicy('sitstand', { sitFlag: 1, autoStandAfterSec: sitHoldSec });
        appState.rlManualOverrideTimer = sitHoldSec + 4.2;
      }
    } else {
      const sitHoldSec = Math.max(1.4, durationSec - 1.2);
      setRlPolicy('sitstand', { sitFlag: 1, autoStandAfterSec: sitHoldSec });
      appState.rlManualOverrideTimer = sitHoldSec + 4.2;
    }
  } else if (targetPolicy === 'backwards_scoot') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 6.4);
    appState.setState('IDLE');
    setRlPolicy('backwards_scoot');
    setRlCommand({ vx: -0.07, vy: 0, wz: 0 });
  } else if (targetPolicy === 'roulade') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 2.3);
    appState.setState('IDLE');
    setRlPolicy('roulade', { autoReturnPolicy: 'stand', durationSec: 2.2 });
  } else if (targetPolicy === 'sideroll') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 1.7);
    appState.setState('IDLE');
    setRlPolicy('sideroll', { autoReturnPolicy: 'stand', durationSec: 1.5 });
  } else if (targetPolicy === 'backflip_circle') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 2.0);
    appState.setState('IDLE');
    setRlPolicy('backflip_circle', { autoReturnPolicy: 'stand', durationSec: 1.85 });
  } else if (targetPolicy === 'high_jump') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 2.2);
    appState.setState('IDLE');
    setRlPolicy('high_jump', { autoReturnPolicy: 'stand', durationSec: 2.1 });
  } else if (targetPolicy === 'standup') {
    appState.rlManualOverrideTimer = Math.max(durationSec, 3.6);
    appState.setState('IDLE');
    setRlPolicy('standup', { autoReturnPolicy: 'stand', durationSec: 3.5 });
  } else if (targetPolicy === 'spin') {
    const spinDur = Math.max(durationSec, 4.2);
    appState.rlManualOverrideTimer = spinDur;
    appState.setState('IDLE');
    setRlPolicy('spin', { autoReturnPolicy: 'stand', durationSec: spinDur });
  }
  appState.activeRlPolicy = targetPolicy;
}

type NumKey = 'x' | 'y' | 'z';
interface AppliedEntry {
  obj: THREE.Object3D;
  kind: 'pos' | 'rot' | 'scale';
  axis: NumKey;
  value: number;
}
let applied: AppliedEntry[] = [];
let savedLedHex: number | null = null;

export function isAnimationOverlayActive(): boolean {
  if (players.length === 0) return false;
  return players.some((p) => !p.clip.ambientLowFps);
}

export function getActiveClipLabels(): string[] {
  return players.map((p) => p.clip.label);
}

export interface PlayClipOptions {
  durationSec?: number;
  loop?: boolean;
  boundState?: CharacterState | null;
  useClipAudio?: boolean;
}

const WEAPON_CLIP_TO_ACCESSORY: Record<string, { weapon: AccessoryType; fireDelayMs: number }> = {
  weapon_ironman_repulsor: { weapon: 'weapon_ironman_gauntlet', fireDelayMs: 420 },
  weapon_sword_slash: { weapon: 'weapon_sword', fireDelayMs: 260 },
  weapon_web_shoot: { weapon: 'weapon_web_shooter', fireDelayMs: 320 },
  weapon_mjolnir_thunder: { weapon: 'weapon_mjolnir', fireDelayMs: 520 },
  weapon_cap_shield_bash: { weapon: 'weapon_cap_shield', fireDelayMs: 340 },
  weapon_thanos_snap: { weapon: 'weapon_thanos_gauntlet', fireDelayMs: 780 },
};

let weaponClipFireTimer: number | null = null;
let weaponClipRestoreTimer: number | null = null;
let weaponClipTempActive = false;

function activateWeaponForClip(clipId: string, durationSec: number) {
  const spec = WEAPON_CLIP_TO_ACCESSORY[clipId];
  if (!spec) return;
  if (appState.activeWeaponAccessory !== spec.weapon) {
    equipAccessory3D(spec.weapon, false, false);
    weaponClipTempActive = true;
  }
  if (weaponClipFireTimer !== null) {
    window.clearTimeout(weaponClipFireTimer);
  }
  weaponClipFireTimer = window.setTimeout(() => {
    weaponClipFireTimer = null;
    if (appState.activeWeaponAccessory === spec.weapon) {
      triggerWeaponAction3D(true);
    }
  }, spec.fireDelayMs);

  if (weaponClipRestoreTimer !== null) {
    window.clearTimeout(weaponClipRestoreTimer);
  }
  weaponClipRestoreTimer = window.setTimeout(() => {
    weaponClipRestoreTimer = null;
    if (weaponClipTempActive) {
      weaponClipTempActive = false;
      restoreSavedWeaponAccessory(false);
    }
  }, Math.max(900, Math.round(durationSec * 1000) + 180));
}

const PHYSICS_CLIP_TO_MISSION: Record<string, string> = {
  phys_flight_4rockets: 'test_4rockets_pid',
  phys_flight_copter_pid: 'test_copter_pid',
  phys_glide_parachute: 'glide_parachute',
  phys_glide_wings: 'glide_wings',
  phys_landing_retroburn: 'landing_retroburn',
};

export function playClip(clipId: string, durationOrOpts?: number | PlayClipOptions): boolean {
  const clip = getClipById(clipId);
  if (!clip) return false;
  // Các clip mô phỏng bay/lượn/hạ cánh vật lý thật: giao toàn quyền cho engine physics_core_3d (KHÔNG chồng keyframe giả!)
  const physMission = PHYSICS_CLIP_TO_MISSION[clip.id];
  if (physMission && physicsMissionTriggerCb) {
    stopAllClips();
    physicsMissionTriggerCb(physMission);
    return true;
  }
  const opts: PlayClipOptions =
    typeof durationOrOpts === 'number' ? { durationSec: durationOrOpts } : durationOrOpts || {};
  const duration = THREE.MathUtils.clamp(opts.durationSec ?? clip.defaultDuration, 0.4, 24);
  const loop = opts.loop === true;
  const boundState = opts.boundState ?? null;
  const useClipAudio = opts.useClipAudio === true;

  // Cùng clip đang chạy -> làm mới thời lượng thay vì chồng 2 lần
  const existing = players.find((p) => p.clip.id === clip.id);
  if (existing) {
    existing.t = Math.min(existing.t, 0.12);
    existing.duration = duration;
    existing.loop = loop;
    existing.boundState = boundState;
    existing.useClipAudio = useClipAudio;
    existing.firedCues.clear();
    showHeroShoutBanner(clip.id, Math.round(duration * 850));
    activateWeaponForClip(clip.id, duration);
    if (clip.id === 'hero_santa_sleigh' && santaSleighRideCb) {
      santaSleighRideCb();
    }
    dispatchClipToRealRlIfMounted(clip, duration);
    return true;
  }
  // Làm mờ mượt (crossfade 0.18s) các hoạt ảnh cũ thay vì cắt cụt đột ngột gây giật khung xương
  for (const old of players) {
    if (old.clip.id !== clip.id && (old.loop || old.duration - old.t > 0.22)) {
      old.loop = false;
      old.duration = Math.min(old.duration, old.t + 0.18);
    }
  }
  if (players.length >= MAX_PLAYERS) players.shift();
  players.push({
    clip,
    t: 0,
    duration,
    loop,
    boundState,
    useClipAudio,
    firedCues: new Set<number>(),
  });
  showHeroShoutBanner(clip.id, Math.round(duration * 850));
  activateWeaponForClip(clip.id, duration);
  if (clip.id === 'hero_santa_sleigh' && santaSleighRideCb) {
    santaSleighRideCb();
  }
  dispatchClipToRealRlIfMounted(clip, duration);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('duck-3d-character-event', {
        detail: {
          kind: 'clip_played',
          clipId: clip.id,
          label: clip.label,
          durationSec: duration,
          ts: Date.now(),
        },
      })
    );
  }
  return true;
}

export function stopLoopingClipById(clipId: string) {
  for (const pl of players) {
    if (pl.clip.id === clipId) {
      pl.loop = false;
      pl.duration = Math.min(pl.duration, pl.t + 0.20);
    }
  }
}

export function stopAllThinkingClips() {
  stopLoopingClipById('ai_thinking_orbit');
  stopLoopingClipById('think');
}

export function stopAllClips() {
  for (const pl of players) {
    pl.loop = false;
    pl.duration = Math.min(pl.duration, pl.t + 0.16);
  }
  rlOverlayState.active = false;
  rlOverlayState.beakOpen = 0;
  if (rlSitRestoreTimer !== null) {
    window.clearTimeout(rlSitRestoreTimer);
    rlSitRestoreTimer = null;
  }
  if (weaponClipFireTimer !== null) {
    window.clearTimeout(weaponClipFireTimer);
    weaponClipFireTimer = null;
  }
  if (weaponClipRestoreTimer !== null) {
    window.clearTimeout(weaponClipRestoreTimer);
    weaponClipRestoreTimer = null;
  }
  if (weaponClipTempActive) {
    weaponClipTempActive = false;
    restoreSavedWeaponAccessory(false);
  }
  if (isRealMicroDuckMounted() && isMicroDuckRlReady()) {
    if (isRlArena3dActive()) {
      stopRlArena3d(false);
    }
    appState.rlManualOverrideTimer = 0;
    setRlPolicy('stand');
    setRlCommand({ vx: 0, vy: 0, wz: 0, bodyX: 0, bodyY: 0, bodyZ: 0, bodyRoll: 0, bodyPitch: 0, bodyYaw: 0 });
  }
  if (isRealOrionMounted() && isOrionIkReady()) {
    appState.orionManualOverrideTimer = 0;
    resetOrionIk('stand');
    setOrionCommand({ vx: 0, vy: 0, wz: 0, bodyX: 0, bodyY: 0, bodyZ: 0, bodyRoll: 0, bodyPitch: 0, bodyYaw: 0 });
  }
  if (isRealJumperMounted() && isJumperRlReady()) {
    appState.jumperManualOverrideTimer = 0;
    setJumperCommand({ vx: 0, vy: 0, wz: 0 });
    resetJumperRl();
  }
  stopAllActionProps3D();
}

function spawnFx(fx: AnimFxId, durationSec = 3.2) {
  if (fx.startsWith('prop_')) {
    spawnActionProp3D(fx as ActionProp3DId, durationSec);
    return;
  }
  const x = appState.posX;
  const y = appState.posY - 90 * appState.modelScale;
  switch (fx) {
    case 'sparkle':
      spawnParticles(x, y, 12, 0x38bdf8);
      break;
    case 'confetti':
      spawnParticles(x, y, 8, 0xf472b6);
      spawnParticles(x, y, 8, 0xfbbf24);
      spawnParticles(x, y, 8, 0x34d399);
      spawnParticles(x, y, 6, 0x818cf8);
      break;
    case 'hearts':
      spawnParticles(x, y - 20, 14, 0xf472b6);
      spawnParticles(x, y - 20, 6, 0xfb7185);
      break;
    case 'stars':
      spawnParticles(x, y - 30, 14, 0xfde047);
      break;
    case 'shockwave':
      spawnShockwave(appState.posX, appState.posY, 0x38bdf8);
      break;
    case 'scan':
      spawnScanEffect(x, y);
      break;
    case 'alert':
      spawnAlertEffect(x, y);
      break;
    case 'smoke':
      spawnDriftSmoke(appState.posX, appState.posY, -1);
      spawnDriftSmoke(appState.posX, appState.posY, 1);
      break;
    default:
      break;
  }
}

function playSound(id: AnimSoundId) {
  const x = appState.posX;
  switch (id) {
    case 'quack':
      playDuckQuackSound(x);
      break;
    case 'chime':
      playSuccessChimeSound(x);
      break;
    case 'jump':
      playJumpSound(x);
      break;
    case 'whoosh':
      playWhooshSound(x);
      break;
    case 'alert':
      playAlertBeep(x);
      break;
    case 'land':
      playLandSound(x);
      break;
    case 'curious':
      playCuriousQuackSound(x);
      break;
    case 'chirp':
      playHappyChirpSound(x);
      break;
    case 'squawk':
      playStartledSquawkSound(x);
      break;
    case 'mutter':
      playShyMutterSound(x);
      break;
    case 'beak_tap':
      playBeakTapSound(x);
      break;
    case 'yawn':
      playSleepyYawnSound(x);
      break;
    case 'wake':
      playWakeStretchSound(x);
      break;
    case 'purr':
      playStalkPurrSound(x);
      break;
    case 'muffled_quack':
      playProudMuffledQuackSound(x);
      break;
    case 'flop_slide':
      playDramaticFlopSound(x);
      break;
    default:
      break;
  }
}

interface HeroShoutConfig {
  text: string;
  bg: string;
  border: string;
  glow: string;
  color: string;
}

const HERO_SHOUT_CONFIGS: Record<string, HeroShoutConfig> = {
  hero_captain_endgame: {
    text: 'AVENGER... TAP HOP!',
    bg: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 58, 138, 0.95))',
    border: '2px solid rgba(96, 165, 250, 0.95)',
    glow: '0 10px 28px rgba(37, 99, 235, 0.55)',
    color: '#e0f2fe',
  },
  hero_thor_endgame: {
    text: 'AAA... THANOS!',
    bg: 'linear-gradient(135deg, rgba(12, 74, 110, 0.96), rgba(2, 132, 199, 0.95))',
    border: '2px solid rgba(125, 211, 252, 0.98)',
    glow: '0 10px 30px rgba(56, 189, 248, 0.65)',
    color: '#f0f9ff',
  },
  hero_spiderman_web: {
    text: 'OI LUNG TOI!',
    bg: 'linear-gradient(135deg, rgba(127, 29, 29, 0.96), rgba(185, 28, 28, 0.94))',
    border: '2px solid rgba(250, 204, 21, 0.92)',
    glow: '0 10px 28px rgba(239, 68, 68, 0.55)',
    color: '#fef08a',
  },
  hero_ironman_snap: {
    text: 'I... AM IRON MAN!',
    bg: 'linear-gradient(135deg, rgba(127, 29, 29, 0.96), rgba(161, 98, 7, 0.95))',
    border: '2px solid rgba(253, 224, 71, 0.98)',
    glow: '0 10px 32px rgba(250, 204, 21, 0.68)',
    color: '#fef9c3',
  },
  hero_santa_sleigh: {
    text: 'HO HO HO! GIÁNG SINH AN LÀNH!',
    bg: 'linear-gradient(135deg, rgba(153, 27, 27, 0.96), rgba(21, 128, 61, 0.95))',
    border: '2px solid rgba(253, 224, 71, 0.96)',
    glow: '0 10px 30px rgba(239, 68, 68, 0.58)',
    color: '#fef9c3',
  },
};

const HERO_SHOUT_TEXT_VN: Record<string, string> = {
  hero_captain_endgame: 'AVENGER... TẬP HỢP!',
  hero_thor_endgame: 'AAA... THANOS!',
  hero_spiderman_web: 'ÔI LƯNG TÔI!',
  hero_ironman_snap: 'I... AM IRON MAN!',
  hero_santa_sleigh: 'HO HO HO! GIÁNG SINH AN LÀNH!',
};

let santaSleighRideCb: (() => void) | null = null;
export function registerSantaSleighRideTrigger(cb: () => void) {
  santaSleighRideCb = cb;
}

let physicsMissionTriggerCb: ((missionId: string) => void) | null = null;
export function registerPhysicsMissionTrigger(cb: (missionId: string) => void) {
  physicsMissionTriggerCb = cb;
}

let heroShoutTimer: number | null = null;
let heroShoutFadeTimer: number | null = null;
let heroShoutRafId: number | null = null;

/** Hiện nhãn chữ nhỏ gọn (~1/3) kiểu mây/pill bay bám theo nhân vật cho các hoạt ảnh trang phục */
export function showHeroShoutBanner(clipId: string, durationMs = 3600) {
  const cfg = HERO_SHOUT_CONFIGS[clipId];
  if (!cfg || typeof document === 'undefined') return;
  if (heroShoutTimer !== null) window.clearTimeout(heroShoutTimer);
  if (heroShoutFadeTimer !== null) window.clearTimeout(heroShoutFadeTimer);
  if (heroShoutRafId !== null) {
    cancelAnimationFrame(heroShoutRafId);
    heroShoutRafId = null;
  }
  document.getElementById('hero-shout-banner')?.remove();

  const root = document.getElementById('app-ui') || document.body;
  const el = document.createElement('div');
  el.id = 'hero-shout-banner';
  el.textContent = HERO_SHOUT_TEXT_VN[clipId] || cfg.text;
  el.style.cssText = [
    'position: fixed',
    'left: 0px',
    'top: 0px',
    'padding: 3.5px 10px',
    'border-radius: 999px',
    `background: ${cfg.bg}`,
    `border: 1px solid ${cfg.border.replace(/^2px\s+solid\s+/i, '')}`,
    'box-shadow: 0 4px 12px rgba(2, 6, 23, 0.45)',
    `color: ${cfg.color}`,
    'font-size: 10.5px',
    'font-weight: 800',
    'letter-spacing: 0.45px',
    'backdrop-filter: blur(6px)',
    'text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7)',
    'white-space: nowrap',
    'z-index: 9999',
    'pointer-events: none',
    'transform: translateX(-50%) scale(0.85)',
    'opacity: 0',
    'transition: opacity 0.22s ease',
  ].join(';');

  const updatePos = (nowMs: number, scale: number) => {
    const vw = appState.W || window.innerWidth || 1280;
    const vh = appState.H || window.innerHeight || 720;
    const s = appState.modelScale || 1.0;
    const x = appState.posX || vw * 0.5;
    const y = appState.posY || vh * 0.6;
    const bob = Math.sin(nowMs * 0.0048) * 3.5;
    const clampedX = Math.max(75, Math.min(vw - 75, Math.round(x)));
    const clampedY = Math.max(14, Math.min(vh - 44, Math.round(y - 188 * s + bob)));
    el.style.left = `${clampedX}px`;
    el.style.top = `${clampedY}px`;
    el.style.transform = `translateX(-50%) scale(${scale})`;
  };

  root.appendChild(el);
  updatePos(performance.now(), 0.88);

  let closing = false;
  requestAnimationFrame(() => {
    el.style.opacity = '1';
  });

  const tick = (nowMs: number) => {
    if (!el.isConnected) {
      heroShoutRafId = null;
      return;
    }
    updatePos(nowMs, closing ? 0.92 : 1.0);
    heroShoutRafId = requestAnimationFrame(tick);
  };
  heroShoutRafId = requestAnimationFrame(tick);

  heroShoutFadeTimer = window.setTimeout(() => {
    closing = true;
    el.style.opacity = '0';
  }, Math.max(900, durationMs - 400));

  heroShoutTimer = window.setTimeout(() => {
    if (heroShoutRafId !== null) {
      cancelAnimationFrame(heroShoutRafId);
      heroShoutRafId = null;
    }
    el.remove();
  }, durationMs);
}

/** Chạy trực tiếp một binding (dùng cho nút Preview trong Manager hoặc từ Trigger). */
export function runBinding(b: AnimBinding, force = false): boolean {
  const clip = getClipById(b.clipId);
  if (!clip) return false;
  const now = performance.now();
  if (!force) {
    const last = lastFireAt.get(b.id) ?? 0;
    if (now - last < b.cooldownSec * 1000) return false;
  }
  lastFireAt.set(b.id, now);
  playClip(b.clipId, {
    durationSec: b.durationSec,
    loop: b.loop === true && !force,
    boundState: !force && b.triggerType === 'state' ? (b.triggerKey as CharacterState) : null,
    useClipAudio: b.sound === 'clip',
  });
  if (b.fx !== 'none') spawnFx(b.fx, b.durationSec);
  if (b.expression !== 'none') appState.setExpression(b.expression, Math.min(4, b.durationSec + 0.4));
  if (b.sound !== 'none' && b.sound !== 'clip') playSound(b.sound);
  if (!force) {
    b.fireCount += 1;
    persistBindings();
  }
  fireListeners.forEach((fn) => fn(b, clip));
  return true;
}

const randomClipDeck: string[] = [];
let lastRandomClipId: string = '';

function refillRandomClipDeck() {
  randomClipDeck.length = 0;
  for (const clip of CLIP_CATALOG) {
    randomClipDeck.push(clip.id);
  }
  for (let i = randomClipDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = randomClipDeck[i];
    randomClipDeck[i] = randomClipDeck[j];
    randomClipDeck[j] = tmp;
  }
  if (randomClipDeck.length > 1 && randomClipDeck[randomClipDeck.length - 1] === lastRandomClipId) {
    const swapIdx = Math.floor(Math.random() * (randomClipDeck.length - 1));
    const top = randomClipDeck[randomClipDeck.length - 1];
    randomClipDeck[randomClipDeck.length - 1] = randomClipDeck[swapIdx];
    randomClipDeck[swapIdx] = top;
  }
}

export function playRandomClipFromDeck(filterFn?: (c: AnimClipDef) => boolean): AnimClipDef {
  const curProfile = getCurrentCharacterAnimProfile();
  const effectiveFilter =
    filterFn ||
    ((c: AnimClipDef) => getClipCompatibilityForCharacter(c, curProfile).canRun);
  let chosen: AnimClipDef | undefined;
  for (let pass = 0; pass < 2 && !chosen; pass++) {
    if (randomClipDeck.length === 0) refillRandomClipDeck();
    for (let i = randomClipDeck.length - 1; i >= 0; i--) {
      const candidate = getClipById(randomClipDeck[i]);
      if (!candidate) {
        randomClipDeck.splice(i, 1);
        continue;
      }
      if (effectiveFilter(candidate)) {
        randomClipDeck.splice(i, 1);
        chosen = candidate;
        break;
      }
    }
    if (!chosen) refillRandomClipDeck();
  }
  const picked = chosen || CLIP_CATALOG.find(effectiveFilter) || CLIP_CATALOG[0];
  lastRandomClipId = picked.id;
  previewClip(picked.id);
  if (!picked.defaultFx || picked.defaultFx === 'none') {
    const accentFx: AnimFxId =
      picked.group === 'emotion'
        ? 'hearts'
        : picked.group === 'special'
          ? 'confetti'
          : picked.group === 'motion'
            ? 'stars'
            : 'sparkle';
    spawnFx(accentFx, picked.defaultDuration);
  }
  return picked;
}

export function previewClip(clipId: string, opts?: { respectMaster?: boolean }): boolean {
  if (opts?.respectMaster && !masterEnabled) return false;
  const clip = getClipById(clipId);
  if (!clip) return false;
  if (clipId === 'air_swim') {
    triggerAirSwim(false, clip.defaultDuration);
    fireListeners.forEach((fn) => fn(null, clip));
    return true;
  }
  playClip(clipId, { useClipAudio: true });
  if (clip.defaultFx && clip.defaultFx !== 'none') {
    spawnFx(clip.defaultFx, clip.defaultDuration);
  }
  fireListeners.forEach((fn) => fn(null, clip));
  return true;
}

function keyMatches(bindingKey: string, key: string): boolean {
  if (bindingKey === '*') return true;
  return bindingKey.toLowerCase() === key.toLowerCase();
}

const triggerCursorMap = new Map<string, number>();
const lastTriggerGroupFireAt = new Map<string, number>();

/**
 * Điểm vào duy nhất để phát trigger từ khắp ứng dụng.
 * Ưu tiên binding khớp chính xác key; nếu nhiều quy tắc cùng gắn vào 1 trigger,
 * luân phiên xoay vòng từng hoạt ảnh để tận dụng đều toàn bộ thư viện.
 */
export function fireAnimationTrigger(
  type: AnimTriggerType,
  key: string,
  phase: AnimTriggerPhase = type === 'tool' || type === 'skill' ? 'start' : 'enter'
): boolean {
  if (!masterEnabled) return false;
  if (appState.state === 'DRAGGING') return false;
  const resolvedKey = type === 'tool' ? normalizeToolTriggerKey(key) : key;
  const candidates = bindings.filter(
    (b) => b.enabled && b.triggerType === type && b.phase === phase && keyMatches(b.triggerKey, resolvedKey)
  );
  if (candidates.length === 0) return false;
  const exact = candidates.filter((b) => b.triggerKey !== '*');
  const pool = exact.length > 0 ? exact : candidates;
  const now = performance.now();
  const groupKey = `${type}:${resolvedKey.toLowerCase()}:${phase}`;
  const minGroupCdMs = Math.min(...pool.map((b) => b.cooldownSec)) * 1000;
  const lastGroupAt = lastTriggerGroupFireAt.get(groupKey) ?? 0;
  if (pool.length > 1 && now - lastGroupAt < minGroupCdMs) {
    return false;
  }
  const ready = pool.filter((b) => now - (lastFireAt.get(b.id) ?? 0) >= b.cooldownSec * 1000);
  if (ready.length === 0) return false;
  const cur = triggerCursorMap.get(groupKey) ?? 0;
  const pick = ready[cur % ready.length];
  triggerCursorMap.set(groupKey, cur + 1);
  lastTriggerGroupFireAt.set(groupKey, now);
  return runBinding(pick);
}

function writeAxis(obj: THREE.Object3D, kind: AppliedEntry['kind'], axis: NumKey, value: number) {
  if (kind === 'pos') obj.position[axis] += value;
  else if (kind === 'rot') obj.rotation[axis] += value;
  else obj.scale[axis] *= value;
}

function undoAxis(e: AppliedEntry) {
  if (e.kind === 'pos') e.obj.position[e.axis] -= e.value;
  else if (e.kind === 'rot') e.obj.rotation[e.axis] -= e.value;
  else if (Math.abs(e.value) > 1e-6) e.obj.scale[e.axis] /= e.value;
}

/** Gọi ĐẦU mỗi frame (trước vật lý & diễn hoạt gốc). */
export function beginAnimationOverlayFrame() {
  if (savedLedHex !== null && duckNodes.cameraRingMat) {
    duckNodes.cameraRingMat.color.setHex(savedLedHex);
    savedLedHex = null;
  }
  if (applied.length === 0) return;
  for (let i = applied.length - 1; i >= 0; i--) undoAxis(applied[i]);
  applied = [];
}

const accum: Required<PoseOffset> = {
  rootX: 0,
  rootY: 0,
  rootRotX: 0,
  rootRotY: 0,
  rootRotZ: 0,
  scaleX: 0,
  scaleY: 0,
  hipsY: 0,
  hipsZ: 0,
  torsoX: 0,
  torsoZ: 0,
  neckX: 0,
  headX: 0,
  headY: 0,
  headZ: 0,
  beak: 0,
  beakUpper: 0,
  legLX: 0,
  legRX: 0,
  legLZ: 0,
  legRZ: 0,
  shinLX: 0,
  shinRX: 0,
  armLZ: 0,
  armRZ: 0,
  wingLZ: 0,
  wingRZ: 0,
  wingLX: 0,
  wingRX: 0,
  tailY: 0,
  tailX: 0,
  earZ: 0,
};

/** Gọi CUỐI mỗi frame (sau diễn hoạt gốc, trước render). */
export function applyAnimationOverlayFrame(delta: number) {
  if (players.length === 0) return;
  if (appState.state === 'DRAGGING') {
    players.length = 0;
    window.dispatchEvent(new CustomEvent('duck-anim-queue-empty'));
    return;
  }

  (Object.keys(accum) as Array<keyof PoseOffset>).forEach((k) => {
    accum[k] = 0;
  });

  let desiredLed: number | null = null;
  const hadPlayers = players.length > 0;

  for (let i = players.length - 1; i >= 0; i--) {
    const pl = players[i];
    pl.t += delta;

    // Nếu là vòng lặp gắn với 1 trạng thái và nhân vật vừa rời trạng thái đó -> kết thúc êm trong 0.22s
    if (pl.loop && pl.boundState && appState.state !== pl.boundState) {
      pl.loop = false;
      pl.duration = Math.min(pl.duration, pl.t + 0.22);
    }

    if (pl.t >= pl.duration) {
      if (pl.loop) {
        pl.t = pl.t % pl.duration;
        pl.firedCues.clear();
      } else {
        players.splice(i, 1);
        continue;
      }
    }

    // Phát âm thanh đồng bộ theo từng pha của hoạt ảnh
    if (pl.useClipAudio && pl.clip.soundCues && pl.clip.soundCues.length > 0) {
      for (let c = 0; c < pl.clip.soundCues.length; c++) {
        const cue = pl.clip.soundCues[c];
        if (!pl.firedCues.has(c) && pl.t >= cue.atSec) {
          pl.firedCues.add(c);
          playSound(cue.sound);
        }
      }
    }

    const p = pl.t / pl.duration;
    // Đường bao mềm: vào 0.18s / ra 0.22s để không giật (loop bỏ fade-in/out sau vòng 1)
    const envIn = pl.t < 0.18 ? pl.t / 0.18 : 1;
    const envOut = !pl.loop && pl.duration - pl.t < 0.22 ? (pl.duration - pl.t) / 0.22 : 1;
    const env = Math.max(0, Math.min(1, envIn, envOut));

    const pose = pl.clip.pose(pl.t, p);
    for (const k in pose) {
      const key = k as keyof PoseOffset;
      const v = pose[key];
      if (typeof v === 'number' && Number.isFinite(v)) accum[key] += v * env;
    }

    if (pl.clip.ledColor && desiredLed === null) {
      const c = pl.clip.ledColor(pl.t, p);
      if (typeof c === 'number') desiredLed = c;
    }
  }

  if (desiredLed !== null && duckNodes.cameraRingMat) {
    savedLedHex = duckNodes.cameraRingMat.color.getHex();
    duckNodes.cameraRingMat.color.setHex(desiredLed);
  }

  if (hadPlayers && players.length === 0) {
    window.dispatchEvent(new CustomEvent('duck-anim-queue-empty'));
  }

  if (players.length === 0 && accum.rootY === 0) {
    rlOverlayState.active = false;
    rlOverlayState.beakOpen = 0;
    return;
  }

  const s = appState.modelScale || 1;
  const group = appState.avatarGroup;
  const push = (obj: THREE.Object3D | null, kind: AppliedEntry['kind'], axis: NumKey, value: number) => {
    if (!obj) return;
    if (kind === 'scale' ? Math.abs(value - 1) < 1e-5 : Math.abs(value) < 1e-5) return;
    writeAxis(obj, kind, axis, value);
    applied.push({ obj, kind, axis, value });
  };
  const pushClamped = (
    obj: THREE.Object3D | null,
    kind: 'pos' | 'rot',
    axis: NumKey,
    rawDelta: number,
    minVal: number,
    maxVal: number
  ): number => {
    if (!obj || Math.abs(rawDelta) < 1e-5) return 0;
    const cur = kind === 'pos' ? obj.position[axis] : obj.rotation[axis];
    const target = THREE.MathUtils.clamp(cur + rawDelta, minVal, maxVal);
    const appliedDelta = target - cur;
    if (Math.abs(appliedDelta) < 1e-5) return 0;
    writeAxis(obj, kind, axis, appliedDelta);
    applied.push({ obj, kind, axis, value: appliedDelta });
    return appliedDelta;
  };

  if (isRealMicroDuckMounted()) {
    rlOverlayState.active = players.length > 0;
    rlOverlayState.headPitch = THREE.MathUtils.clamp(accum.headX * 1.15, -0.58, 0.58);
    rlOverlayState.neckPitch = THREE.MathUtils.clamp(-accum.neckX * 0.85 - accum.headX * 0.35, -0.52, 0.52);
    rlOverlayState.headYaw = THREE.MathUtils.clamp(accum.headY * 1.15, -0.72, 0.72);
    rlOverlayState.headRoll = THREE.MathUtils.clamp(accum.headZ * 1.10, -0.45, 0.45);
    rlOverlayState.bodyZ = THREE.MathUtils.clamp((accum.hipsY / 18) * 0.032 + (accum.rootY / 42) * 0.022, -0.034, 0.034);
    rlOverlayState.bodyPitch = THREE.MathUtils.clamp((accum.torsoX + accum.rootRotX * 0.45) * 0.95, -0.48, 0.48);
    rlOverlayState.bodyRoll = THREE.MathUtils.clamp((accum.torsoZ + accum.rootRotZ * 0.55) * 0.95, -0.44, 0.44);
    rlOverlayState.bodyYaw = THREE.MathUtils.clamp(accum.rootRotY * 0.85, -0.55, 0.55);
    rlOverlayState.bodyX = THREE.MathUtils.clamp((accum.hipsZ / 25) * 0.020, -0.024, 0.024);
    rlOverlayState.bodyY = 0;
    rlOverlayState.beakOpen = THREE.MathUtils.clamp(
      Math.max(0, accum.beak) + Math.max(0, -accum.beakUpper) * 0.45,
      0,
      0.56
    );

    // Hybrid Visual-RL Sync (0ms): bổ sung chuyển động bật nhảy, xoay thân và nhún đàn hồi
    // đồng pha 0ms với mỏ & âm thanh cho các clip biểu cảm chạy trên stand/sitstand
    const runningAcrobaticRl = players.some((p) => {
      const pol = p.clip.rlPolicy ?? CLIP_TO_RL_POLICY_MAP[p.clip.id];
      return Boolean(pol && FULL_BODY_ACROBATIC_RL_POLICIES.has(pol));
    });

    if (group && !isRlArena3dActive() && !runningAcrobaticRl) {
      const isHeroFloat = players.some(
        (p) =>
          p.clip.id === 'levitate' ||
          p.clip.id === 'hero_ironman_snap' ||
          p.clip.id === 'hero_thor_endgame'
      );
      const hopLift = isHeroFloat
        ? accum.rootY * s
        : (Math.max(0, accum.rootY) + Math.max(0, accum.hipsY - 2.5) * 1.15) * s;
      if (Math.abs(hopLift) > 0.05) {
        push(group, 'pos', 'y', hopLift);
      }
      if (Math.abs(accum.rootX) > 0.05) {
        push(group, 'pos', 'x', THREE.MathUtils.clamp(accum.rootX * 0.72, -38, 38) * s);
      }
      if (Math.abs(accum.rootRotY) > 1e-4) {
        push(group, 'rot', 'y', THREE.MathUtils.clamp(accum.rootRotY * 0.52, -0.58, 0.58));
      }
      const wingSway = (accum.wingLZ + accum.wingRZ) * 0.12;
      const hybridRoll = THREE.MathUtils.clamp(accum.rootRotZ * 0.42 + wingSway, -0.26, 0.26);
      if (Math.abs(hybridRoll) > 1e-4) {
        push(group, 'rot', 'z', hybridRoll);
      }
      if (Math.abs(accum.scaleX) > 1e-4 || Math.abs(accum.scaleY) > 1e-4) {
        push(group, 'scale', 'x', THREE.MathUtils.clamp(1 + accum.scaleX * 0.5, 0.86, 1.16));
        push(group, 'scale', 'y', THREE.MathUtils.clamp(1 + accum.scaleY * 0.5, 0.86, 1.16));
        push(group, 'scale', 'z', THREE.MathUtils.clamp(1 + accum.scaleX * 0.5, 0.86, 1.16));
      }
    }
    return;
  }

  rlOverlayState.active = false;
  if (group) {
    push(group, 'pos', 'x', accum.rootX * s);
    push(group, 'pos', 'y', accum.rootY * s);
    push(group, 'rot', 'x', accum.rootRotX);
    push(group, 'rot', 'y', accum.rootRotY);
    push(group, 'rot', 'z', accum.rootRotZ);
    push(group, 'scale', 'x', Math.max(0.5, 1 + accum.scaleX));
    push(group, 'scale', 'y', Math.max(0.5, 1 + accum.scaleY));
    push(group, 'scale', 'z', Math.max(0.5, 1 + accum.scaleX));
  }

  // Khung xương nội bộ chỉ áp dụng cho nhân vật dựng sẵn (bỏ qua ghi đè xương khi Real RL/IK MuJoCo đang điều khiển)
  if (
    !appState.currentVrm &&
    !appState.currentGlbScene &&
    !isRealMicroDuckMounted() &&
    !isRealOrionMounted() &&
    !isRealJumperMounted()
  ) {
    if (appState.builtinModelType === 'microduck') {
      pushClamped(rigHips, 'pos', 'y', accum.hipsY, 38, 84);
      push(rigHips, 'pos', 'z', accum.hipsZ);
      pushClamped(rigTorso, 'rot', 'x', accum.torsoX, -0.55, 0.72);
      push(rigTorso, 'rot', 'z', accum.torsoZ);
      pushClamped(rigHead, 'rot', 'x', accum.headX, -0.62, 0.68);
      push(rigHead, 'rot', 'y', accum.headY);
      push(rigHead, 'rot', 'z', accum.headZ);
      const appliedLegL = pushClamped(rigLeftLeg, 'rot', 'x', accum.legLX, -1.25, 1.05);
      const appliedLegR = pushClamped(rigRightLeg, 'rot', 'x', accum.legRX, -1.25, 1.05);
      push(rigLeftLeg, 'rot', 'z', accum.legLZ);
      push(rigRightLeg, 'rot', 'z', accum.legRZ);
      const appliedShinL = pushClamped(rigLeftShin, 'rot', 'x', accum.shinLX, -1.65, 0.45);
      const appliedShinR = pushClamped(rigRightShin, 'rot', 'x', accum.shinRX, -1.65, 0.45);

      pushClamped(duckNodes.neck, 'rot', 'x', accum.neckX, -0.65, 0.72);
      pushClamped(duckNodes.beakUpper, 'rot', 'x', accum.beakUpper, -0.75, 0.25);
      pushClamped(duckNodes.beakLower, 'rot', 'x', accum.beak, -0.15, 1.15);

      const totalWingLZ = accum.wingLZ - Math.abs(accum.armLZ) * 0.65;
      const totalWingRZ = accum.wingRZ + Math.abs(accum.armRZ) * 0.65;
      pushClamped(rigLeftArm, 'rot', 'z', totalWingLZ, -1.55, 0.25);
      pushClamped(rigRightArm, 'rot', 'z', totalWingRZ, -0.25, 1.55);
      pushClamped(rigLeftArm, 'rot', 'x', accum.wingLX, -0.85, 0.85);
      pushClamped(rigRightArm, 'rot', 'x', accum.wingRX, -0.85, 0.85);
      pushClamped(duckNodes.tail, 'rot', 'y', accum.tailY, -0.65, 0.65);
      pushClamped(duckNodes.tail, 'rot', 'x', accum.tailX, -0.45, 0.55);
      pushClamped(duckNodes.earLeft, 'rot', 'z', -accum.earZ, -0.45, 0.45);
      pushClamped(duckNodes.earRight, 'rot', 'z', accum.earZ, -0.45, 0.45);

      // Giữ bàn chân chạm phẳng sàn theo đúng delta khớp gối/đùi thực tế đã áp dụng
      if (
        duckNodes.feet.length === 2 &&
        Math.abs(accum.rootRotZ) < 0.35 &&
        Math.abs(accum.rootRotX) < 0.35
      ) {
        push(duckNodes.feet[0], 'rot', 'x', -(appliedLegL + appliedShinL));
        push(duckNodes.feet[1], 'rot', 'x', -(appliedLegR + appliedShinR));
      }
    } else {
      push(rigHips, 'pos', 'y', accum.hipsY);
      push(rigHips, 'pos', 'z', accum.hipsZ);
      push(rigTorso, 'rot', 'x', accum.torsoX);
      push(rigTorso, 'rot', 'z', accum.torsoZ);
      push(rigHead, 'rot', 'x', accum.headX);
      push(rigHead, 'rot', 'y', accum.headY);
      push(rigHead, 'rot', 'z', accum.headZ);
      push(rigLeftLeg, 'rot', 'x', accum.legLX);
      push(rigRightLeg, 'rot', 'x', accum.legRX);
      push(rigLeftLeg, 'rot', 'z', accum.legLZ);
      push(rigRightLeg, 'rot', 'z', accum.legRZ);
      push(rigLeftShin, 'rot', 'x', accum.shinLX);
      push(rigRightShin, 'rot', 'x', accum.shinRX);
      push(rigLeftArm, 'rot', 'z', accum.armLZ);
      push(rigRightArm, 'rot', 'z', accum.armRZ);
    }
  }
}

/* ------------------------------------------------------------------ */
/* 6. Khởi tạo: lắng nghe Trạng thái & mở Trang (panel)                 */
/* ------------------------------------------------------------------ */

let initialized = false;
let lastTrackedState: CharacterState = 'IDLE';

/**
 * Theo dõi chuyển trạng thái nhân vật. Gọi mỗi frame từ vòng lặp chính:
 * bắt được cả các chỗ gán trực tiếp appState.state = ... (không qua setState).
 */
export function trackCharacterStateTransition() {
  const cur = appState.state;
  if (cur === lastTrackedState) return;
  lastTrackedState = cur;
  fireAnimationTrigger('state', cur, 'enter');
}

export function initAnimationBinder() {
  if (initialized) return;
  initialized = true;
  loadBindings();

  lastTrackedState = appState.state;

  // Theo dõi các "trang" (modal/panel) khi được mở: chỉ quan sát thuộc tính style
  // của đúng các phần tử này -> chi phí gần như bằng 0 (không quét DOM theo frame).
  const panelIds = EVENT_TRIGGER_CATALOG.filter((e) => e.key.startsWith('panel:')).map((e) =>
    e.key.slice(6)
  );
  const visibility = new Map<string, boolean>();
  const isShown = (el: HTMLElement) => {
    const d = el.style.display;
    if (d === 'none') return false;
    if (el.classList.contains('collapsed') || el.classList.contains('hidden')) return false;
    if (d) return true;
    return window.getComputedStyle(el).display !== 'none';
  };
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target as HTMLElement;
      const shown = isShown(el);
      const was = visibility.get(el.id) ?? false;
      visibility.set(el.id, shown);
      if (shown && !was) fireAnimationTrigger('event', `panel:${el.id}`, 'enter');
    }
  });
  const attach = () => {
    for (const id of panelIds) {
      const el = document.getElementById(id);
      if (!el || visibility.has(id)) continue;
      visibility.set(id, isShown(el));
      observer.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    }
  };
  attach();
  window.setTimeout(attach, 1500);
  window.setTimeout(attach, 4500);

  const HERO_ACCESSORY_EVENT_MAP: Record<string, string> = {
    captain_america: 'hero_captain_endgame',
    thor: 'hero_thor_endgame',
    spiderman: 'hero_spiderman_web',
    ironman: 'hero_ironman_snap',
    santa_claus: 'hero_santa_sleigh',
  };
  window.addEventListener('duck-accessory-changed', (ev) => {
    const detail = (ev as CustomEvent<{ type?: string; announce?: boolean }>).detail;
    if (!detail?.announce || !detail?.type) return;
    const heroEvent = HERO_ACCESSORY_EVENT_MAP[detail.type];
    if (heroEvent) {
      fireAnimationTrigger('event', heroEvent, 'enter');
    }
  });

  window.setTimeout(() => fireAnimationTrigger('event', 'app_start', 'enter'), 1800);
  window.setTimeout(() => {
    if (appState.state === 'IDLE' && players.length === 0) {
      fireAnimationTrigger('state', 'IDLE', 'enter');
    }
  }, 4500);

  // Tự động kích hoạt "Thò đầu rình mép màn hình" khi người dùng rảnh lâu (>= 45s)
  window.setInterval(() => {
    if (
      !masterEnabled ||
      !appState.autoRoamEnabled ||
      !appState.isAutoBehaviorEnabled('clip_edge_peek_spy') ||
      appState.ecoMode
    ) {
      return;
    }
    if (
      (appState.cursorIdleMs ?? 0) >= 45_000 &&
      (appState.state === 'IDLE' || appState.state === 'SITTING_WINDOW') &&
      players.length === 0
    ) {
      fireAnimationTrigger('event', 'idle_edge_peek', 'enter');
    }
  }, 15_000);
}
