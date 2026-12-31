import { PACK_TILT } from '../physics/flightResponse';
import * as THREE from 'three';
import { appState } from '../core/state';
import type { AccessorySlot, AccessoryType, AutoBehaviorKey, FaceExpression } from '../core/types';
import { showParachute, spawnParticles } from '../core/particles';
import {
  getAccessoryPhysicsTuning,
  getLiveAccessoryDynamics,
  sampleScreenWeatherWind,
} from '../physics/accessoryPhysicsEngine';
import {
  duckNodes,
  rigHead,
  rigLeftShin,
  rigRightShin,
  rigRoot,
  rigTorso,
} from './rigState';

export type { AccessoryType };

export interface CostumeSignatureInfo {
  costumeId: AccessoryType;
  clipId: string;
  autoBehaviorKey: AutoBehaviorKey;
  catchphrase: string;
  expression: FaceExpression;
}

export const COSTUME_SIGNATURE_MAP: Partial<Record<AccessoryType, CostumeSignatureInfo>> = {
  captain_america: {
    costumeId: 'captain_america',
    clipId: 'hero_captain_endgame',
    autoBehaviorKey: 'clip_hero_captain_endgame',
    catchphrase: 'Avenger... tập hợp!',
    expression: 'happy',
  },
  thor: {
    costumeId: 'thor',
    clipId: 'hero_thor_endgame',
    autoBehaviorKey: 'clip_hero_thor_endgame',
    catchphrase: 'Aaa... Thanos!',
    expression: 'surprised',
  },
  spiderman: {
    costumeId: 'spiderman',
    clipId: 'hero_spiderman_web',
    autoBehaviorKey: 'clip_hero_spiderman_web',
    catchphrase: 'Ôi lưng tôi!',
    expression: 'sad',
  },
  ironman: {
    costumeId: 'ironman',
    clipId: 'hero_ironman_snap',
    autoBehaviorKey: 'clip_hero_ironman_snap',
    catchphrase: 'I... am Iron Man!',
    expression: 'happy',
  },
  santa_claus: {
    costumeId: 'santa_claus',
    clipId: 'hero_santa_sleigh',
    autoBehaviorKey: 'clip_hero_santa_sleigh',
    catchphrase: 'Ho Ho Ho! Giáng Sinh An Lành!',
    expression: 'happy',
  },
};

export function getCostumeSignatureByAccessory(acc: AccessoryType): CostumeSignatureInfo | null {
  return COSTUME_SIGNATURE_MAP[acc] ?? null;
}

export function getCostumeSignatureByClipId(clipId: string): CostumeSignatureInfo | null {
  for (const sig of Object.values(COSTUME_SIGNATURE_MAP)) {
    if (sig && sig.clipId === clipId) return sig;
  }
  return null;
}

const ACCESSORY_STORAGE_KEY = 'mate_active_accessory_v1';
const ACCESSORY_SLOTS_STORAGE_KEY = 'mate_accessory_slots_v2';

export type AccessoryCategory = 'costume' | 'accessory' | 'none';
export type { AccessorySlot };

export interface AccessoryCatalogItem {
  id: AccessoryType;
  category: AccessoryCategory;
  slot: AccessorySlot;
  label: string;
  shortLabel: string;
  tag?: string;
  duckBodyColor?: string;
  duckAccentColor?: string;
  particleColor: number;
}

export const ACCESSORY_CATALOG: AccessoryCatalogItem[] = [
  {
    id: 'captain_america',
    category: 'costume',
    slot: 'costume',
    label: 'Captain America (Mặt Nạ A & Khiên Vibranium)',
    shortLabel: 'Captain America',
    tag: 'Avenger',
    duckBodyColor: '#1d4ed8',
    duckAccentColor: '#dc2626',
    particleColor: 0x3b82f6,
  },
  {
    id: 'thor',
    category: 'costume',
    slot: 'costume',
    label: 'Thần Sấm Thor (Mũ Cánh, Áo Choàng & Búa Mjolnir)',
    shortLabel: 'Thần Sấm Thor',
    tag: 'Asgard',
    duckBodyColor: '#334155',
    duckAccentColor: '#f59e0b',
    particleColor: 0x38bdf8,
  },
  {
    id: 'spiderman',
    category: 'costume',
    slot: 'costume',
    label: 'Spider-Man (Mặt Nạ Nhện & Bắn Tơ)',
    shortLabel: 'Spider-Man',
    tag: 'Web-Slinger',
    duckBodyColor: '#dc2626',
    duckAccentColor: '#1d4ed8',
    particleColor: 0xef4444,
  },
  {
    id: 'ironman',
    category: 'costume',
    slot: 'costume',
    label: 'Iron Man Mark 85 (Mặt Nạ Vàng Đỏ & Lò Phản Ứng)',
    shortLabel: 'Iron Man',
    tag: 'Stark Tech',
    duckBodyColor: '#b91c1c',
    duckAccentColor: '#facc15',
    particleColor: 0x38bdf8,
  },
  {
    id: 'santa_claus',
    category: 'costume',
    slot: 'costume',
    label: 'Ông Già Noel (Mũ, Râu, Tất Đỏ, Túi Quà & Vịt Xanh)',
    shortLabel: 'Ông Già Noel',
    tag: 'Noel',
    duckBodyColor: '#dc2626',
    duckAccentColor: '#f8fafc',
    particleColor: 0xef4444,
  },
  {
    id: 'bamboo_copter',
    category: 'accessory',
    slot: 'head',
    label: 'Chong Chóng Tre (Quay Bay Trên Đầu · Thay Nhảy Dù)',
    shortLabel: 'Chong Chóng Tre',
    tag: 'Bay Đầu',
    particleColor: 0xfde047,
  },
  {
    id: 'crown',
    category: 'accessory',
    slot: 'head',
    label: 'Vương Miện Hoàng Gia',
    shortLabel: 'Vương Miện',
    particleColor: 0xfacc15,
  },
  {
    id: 'cyber_visor',
    category: 'accessory',
    slot: 'head',
    label: 'Kính Mát Cyber Neon',
    shortLabel: 'Cyber Visor',
    particleColor: 0x22d3ee,
  },
  {
    id: 'headset',
    category: 'accessory',
    slot: 'head',
    label: 'Tai Nghe Gaming LED',
    shortLabel: 'Tai Nghe LED',
    particleColor: 0x38bdf8,
  },
  {
    id: 'halo',
    category: 'accessory',
    slot: 'head',
    label: 'Vòng Hào Quang Thiên Thần',
    shortLabel: 'Hào Quang',
    particleColor: 0xfde047,
  },
  {
    id: 'sun_hat_glasses',
    category: 'accessory',
    slot: 'head',
    label: 'Nón Rơm Đi Nắng & Kính Râm',
    shortLabel: 'Nón Rơm & Kính',
    particleColor: 0xfbbf24,
  },
  {
    id: 'rain_umbrella',
    category: 'accessory',
    slot: 'head',
    label: 'Ô Dù Che Mưa 3D',
    shortLabel: 'Ô Dù 3D',
    particleColor: 0x0ea5e9,
  },
  {
    id: 'winter_beanie',
    category: 'accessory',
    slot: 'head',
    label: 'Mũ Len Mùa Đông Ấm Áp',
    shortLabel: 'Mũ Len',
    particleColor: 0xf87171,
  },
  {
    id: 'mini_wings',
    category: 'accessory',
    slot: 'back',
    label: 'Cánh Robot Cam (Tự Bung Rộng Khi Bay · Thay Nhảy Dù)',
    shortLabel: 'Cánh Robot Cam',
    tag: 'Bay Lưng',
    particleColor: 0xf97316,
  },
  {
    id: 'back_jetpack',
    category: 'accessory',
    slot: 'back',
    label: 'Tên Lửa Đẩy Lưng Phản Lực (Đẩy Bay Lệch Ngang · Không Rơi Thẳng)',
    shortLabel: 'Tên Lửa Lưng',
    tag: 'Đẩy Lưng',
    particleColor: 0xf97316,
  },
  {
    id: 'boot_thrusters',
    category: 'accessory',
    slot: 'feet',
    label: 'Tên Lửa Chân Iron Man (Phản Lực ONNX · 2 Bàn Chân)',
    shortLabel: 'Tên Lửa Chân',
    tag: 'Bay Chân',
    particleColor: 0x38bdf8,
  },
  {
    id: 'weapon_ironman_gauntlet',
    category: 'accessory',
    slot: 'weapon',
    label: 'Găng Tay Iron Man Mark 85 (Phóng Xung Repulsor Lòng Bàn Tay)',
    shortLabel: 'Găng Iron Man',
    tag: 'Stark Tech',
    particleColor: 0x38bdf8,
  },
  {
    id: 'weapon_sword',
    category: 'accessory',
    slot: 'weapon',
    label: 'Kiếm Năng Lượng Cyber 3D (Lưỡi Ánh Sáng Phát Sáng)',
    shortLabel: 'Kiếm Cyber',
    tag: 'Vũ Khí',
    particleColor: 0x22d3ee,
  },
  {
    id: 'weapon_web_shooter',
    category: 'accessory',
    slot: 'weapon',
    label: 'Máy Bắn Tơ Nhện Đôi (Phóng Tia Tơ Trắng 2 Bên)',
    shortLabel: 'Máy Bắn Tơ',
    tag: 'Vũ Khí',
    particleColor: 0xf8fafc,
  },
  {
    id: 'weapon_mjolnir',
    category: 'accessory',
    slot: 'weapon',
    label: 'Búa Thần Thor — Mjolnir (2 Vòng Sét Xanh Asgard)',
    shortLabel: 'Búa Thor',
    tag: 'Asgard',
    particleColor: 0x60a5fa,
  },
  {
    id: 'weapon_cap_shield',
    category: 'accessory',
    slot: 'weapon',
    label: 'Khiên Captain America (Hợp Kim Vibranium Sao 5 Cánh)',
    shortLabel: 'Khiên Captain',
    tag: 'Vibranium',
    particleColor: 0xef4444,
  },
  {
    id: 'weapon_thanos_gauntlet',
    category: 'accessory',
    slot: 'weapon',
    label: 'Găng Tay Thanos — Vô Cực (Đủ 6 Viên Đá Vô Cực Phát Sáng)',
    shortLabel: 'Găng Thanos',
    tag: '6 Đá Vô Cực',
    particleColor: 0xc084fc,
  },
  {
    id: 'none',
    category: 'none',
    slot: 'none',
    label: 'Vịt Nguyên Bản (Tháo Trang Phục)',
    shortLabel: 'Tháo Tất Cả',
    tag: 'Mặc định',
    duckBodyColor: '#f4f4f6',
    duckAccentColor: '#f97316',
    particleColor: 0xfacc15,
  },
];

export const WEAPON_ACCESSORY_IDS: readonly AccessoryType[] = [
  'weapon_ironman_gauntlet',
  'weapon_sword',
  'weapon_web_shooter',
  'weapon_mjolnir',
  'weapon_cap_shield',
  'weapon_thanos_gauntlet',
];

export const WEAPON_TO_CLIP_MAP: Partial<Record<AccessoryType, string>> = {
  weapon_ironman_gauntlet: 'weapon_ironman_repulsor',
  weapon_sword: 'weapon_sword_slash',
  weapon_web_shooter: 'weapon_web_shoot',
  weapon_mjolnir: 'weapon_mjolnir_thunder',
  weapon_cap_shield: 'weapon_cap_shield_bash',
  weapon_thanos_gauntlet: 'weapon_thanos_snap',
};

export function getAccessoryCatalogItem(type: AccessoryType): AccessoryCatalogItem {
  return (
    ACCESSORY_CATALOG.find((x) => x.id === type) ||
    ACCESSORY_CATALOG[ACCESSORY_CATALOG.length - 1]
  );
}

export function isCostumeAccessory(type: AccessoryType): boolean {
  return getAccessoryCatalogItem(type).category === 'costume';
}

const ACCESSORY_LIST: AccessoryType[] = ACCESSORY_CATALOG.map((x) => x.id);
const ACCESSORY_LABELS: Record<AccessoryType, string> = Object.fromEntries(
  ACCESSORY_CATALOG.map((x) => [x.id, x.label])
) as Record<AccessoryType, string>;

let accessoryGroup: THREE.Group | null = null;
let torsoAccessoryGroup: THREE.Group | null = null;
let backAccessoryGroup: THREE.Group | null = null;
let weaponAccessoryGroup: THREE.Group | null = null;
let umbrellaGroup: THREE.Group | null = null;
let parachuteDeployProgress = 0;
let bambooCopterBladeGroup: THREE.Group | null = null;
let bambooCopterLowerBladeGroup: THREE.Group | null = null;
let bambooCopterBlurDisc: THREE.Mesh | null = null;
let haloGroup: THREE.Group | null = null;
let thorCapeMesh: THREE.Mesh | null = null;
let thorMjolnirGroup: THREE.Group | null = null;
let thorLightningRings: THREE.Mesh[] = [];
let ironManArcMesh: THREE.Mesh | null = null;
let ironManArcRing: THREE.Mesh | null = null;
let santaElfDuckGroup: THREE.Group | null = null;
let santaElfBaseY = 0;
let miniWingLeftGroup: THREE.Group | null = null;
let miniWingRightGroup: THREE.Group | null = null;
let miniWingLeftOuterGroup: THREE.Group | null = null;
let miniWingRightOuterGroup: THREE.Group | null = null;
let miniWingLedMat: THREE.MeshBasicMaterial | null = null;
let miniWingShellMat: THREE.MeshStandardMaterial | null = null;
let miniWingAccentMat: THREE.MeshStandardMaterial | null = null;
let miniWingDeployProgress = 0;
let lastMiniWingBodyHex = '';
let lastMiniWingAccentHex = '';
let bootThrusterFlameGroups: Array<{
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  coreRingMat: THREE.MeshBasicMaterial;
}> = [];
let backJetpackRefs: {
  leftPod: THREE.Group;
  rightPod: THREE.Group;
  flames: Array<{ outerFlame: THREE.Mesh; innerFlame: THREE.Mesh }>;
  ledMat: THREE.MeshBasicMaterial;
  shellMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  tiltProgress: number;
} | null = null;
let lastBackJetpackBodyHex = '';
let lastBackJetpackAccentHex = '';
let weaponAnimRef: {
  kind: AccessoryType;
  pivot: THREE.Group;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  beamMeshes: THREE.Object3D[];
  spinRings: THREE.Object3D[];
  pulseMeshes: THREE.Object3D[];
} | null = null;
let weaponActionTimer = 0;
let weaponActionDuration = 0.85;
let extraAccessoryGroups: THREE.Group[] = [];
let haloBaseY = 50;
let speakCb: ((msg: string) => void) | null = null;
let costumeColorSyncCb: ((bodyColor: string, accentColor: string) => void) | null = null;

export function registerAccessorySpeakCallback(cb: (msg: string) => void) {
  speakCb = cb;
}

export function registerCostumeColorSyncCallback(
  cb: (bodyColor: string, accentColor: string) => void
) {
  costumeColorSyncCb = cb;
}

function speak(msg: string) {
  if (speakCb) {
    speakCb(msg);
  }
}

function disposeTree(group: THREE.Group | null) {
  if (!group) return;
  if (group.parent) {
    group.parent.remove(group);
  }
  const textures = new Set<THREE.Texture>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          const anyM = m as THREE.MeshBasicMaterial;
          if (anyM.map) textures.add(anyM.map);
          m.dispose();
        });
      } else {
        const anyM = obj.material as THREE.MeshBasicMaterial;
        if (anyM.map) textures.add(anyM.map);
        obj.material.dispose();
      }
    }
  });
  textures.forEach((t) => t.dispose());
}

function disposeAccessoryGroup() {
  disposeTree(accessoryGroup);
  disposeTree(torsoAccessoryGroup);
  disposeTree(backAccessoryGroup);
  disposeTree(weaponAccessoryGroup);
  for (const g of extraAccessoryGroups) {
    disposeTree(g);
  }
  extraAccessoryGroups = [];
  accessoryGroup = null;
  torsoAccessoryGroup = null;
  backAccessoryGroup = null;
  weaponAccessoryGroup = null;
  weaponAnimRef = null;
  weaponActionTimer = 0;
  umbrellaGroup = null;
  parachuteDeployProgress = 0;
  bambooCopterBladeGroup = null;
  bambooCopterLowerBladeGroup = null;
  bambooCopterBlurDisc = null;
  haloGroup = null;
  thorCapeMesh = null;
  thorMjolnirGroup = null;
  thorLightningRings = [];
  ironManArcMesh = null;
  ironManArcRing = null;
  santaElfDuckGroup = null;
  miniWingLeftGroup = null;
  miniWingRightGroup = null;
  miniWingLeftOuterGroup = null;
  miniWingRightOuterGroup = null;
  miniWingLedMat = null;
  miniWingShellMat = null;
  miniWingAccentMat = null;
  miniWingDeployProgress = 0;
  lastMiniWingBodyHex = '';
  lastMiniWingAccentHex = '';
  bootThrusterFlameGroups = [];
  backJetpackRefs = null;
  lastBackJetpackBodyHex = '';
  lastBackJetpackAccentHex = '';
}

function createBambooCopterParts(topPos: THREE.Vector3): {
  headGroup: THREE.Group;
  blades: THREE.Group;
  lowerBlades: THREE.Group;
  blurDisc: THREE.Mesh;
} {
  const headGroup = new THREE.Group();
  headGroup.name = 'bamboo_copter_group';
  headGroup.position.set(topPos.x, topPos.y + 1.5, topPos.z);

  const cupGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.24,
    roughness: 0.26,
    metalness: 0.48,
  });
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.65,
  });
  const bambooBladeMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.34,
  });
  const tipAccentMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.34,
    metalness: 0.2,
  });
  const lowerTipGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.32,
    metalness: 0.28,
  });

  // Đế bán cầu vàng bám đỉnh đầu chuẩn physics_core_3d (r = 0.0124m * 560)
  const suctionBase = new THREE.Mesh(
    new THREE.SphereGeometry(7.0, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    cupGoldMat
  );
  suctionBase.position.y = 0.2;
  headGroup.add(suctionBase);

  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(6.9, 1.0, 8, 20), tipAccentMat);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = 0.8;
  headGroup.add(baseRim);

  // Trục kim loại mảnh đứng thẳng (chứa 2 tầng đồng trục coaxial)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 15.0, 12), shaftMat);
  shaft.position.y = 11.2;
  headGroup.add(shaft);

  // Tầng cánh quạt trên (quay thuận) — chuẩn physics_core_3d
  const blades = new THREE.Group();
  blades.position.y = 18.2;

  const hub = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), tipAccentMat);
  blades.add(hub);

  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(17.4, 1.25, 4.3), bambooBladeMat);
    arm.position.set(side * 9.0, 0, 0);
    arm.rotation.x = side * 0.16;
    blades.add(arm);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(2.15, 10, 8), tipAccentMat);
    tip.scale.set(1.1, 0.35, 0.95);
    tip.position.set(side * 17.6, 0, 0);
    blades.add(tip);
  });

  // Đĩa mờ tốc độ cao (hiện dần khi quay > 1200 RPM)
  const blurMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blurDisc = new THREE.Mesh(new THREE.RingGeometry(4.2, 19.6, 32), blurMat);
  blurDisc.rotation.x = -Math.PI / 2;
  blurDisc.position.y = 0.35;
  blades.add(blurDisc);

  // Tầng cánh quạt dưới đồng trục (Coaxial counter-rotating: quay ngược chiều triệt mô-men Yaw!)
  const lowerBlades = new THREE.Group();
  lowerBlades.position.y = 12.6;
  const lowerHub = new THREE.Mesh(new THREE.SphereGeometry(2.3, 12, 10), titaniumMat);
  lowerBlades.add(lowerHub);
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(17.4, 1.25, 4.3), bambooBladeMat);
    arm.position.set(side * 9.0, 0, 0);
    arm.rotation.x = -side * 0.16;
    lowerBlades.add(arm);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(2.15, 10, 8), lowerTipGoldMat);
    tip.scale.set(1.1, 0.35, 0.95);
    tip.position.set(side * 17.6, 0, 0);
    lowerBlades.add(tip);
  });

  headGroup.add(blades, lowerBlades);
  return { headGroup, blades, lowerBlades, blurDisc };
}

/**
 * Port chính xác hình học 3D Dù Cứu Hộ Hàng Không 12 múi phồng cong từ `physics_core_3d/src/ui/scene.rs`
 * (`build_parachute_dome_mesh`): 6 múi cam + 6 múi trắng xen kẽ, lỗ thông khí đỉnh (Apex Vent),
 * 2 đai riser nối lưng và 12 dây treo Kevlar mảnh.
 * Tỷ lệ quy chuẩn MicroDuck: 0.58 m bán kính -> ~102 đơn vị cục bộ (phồng to chuẩn vật lý khi bung trên không!).
 */
function buildParachuteDomeGeometry(evenGores: boolean, numGores = 12): THREE.BufferGeometry {
  const baseR = 96; // chuẩn physics_core_3d radius_m = 0.58m quy chiếu thân MicroDuck
  const ySkirt = 94; // line_length_m = 0.58m
  const hDome = 45; // h_dome = 0.27m
  const uSteps = 10;
  const vSteps = 6;
  const dphi = (Math.PI * 2) / numGores;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalPt = (phi0: number, u: number, v: number): [number, number, number] => {
    const theta = 0.145 + u * (Math.PI * 0.5 - 0.145);
    const rBase = baseR * Math.sin(theta);
    const yBase = ySkirt + hDome * Math.cos(theta);
    const pillow = Math.sin(Math.PI * v) * Math.pow(Math.sin(Math.PI * u), 0.7);
    const r = rBase * (1.0 + 0.058 * pillow);
    const skirtArch = 3.6 * Math.sin(Math.PI * v) * Math.pow(u, 1.6);
    const y = yBase + skirtArch + 3.0 * pillow;
    const phi = phi0 + v * dphi;
    return [r * Math.cos(phi), y, r * Math.sin(phi)];
  };

  for (let g = 0; g < numGores; g++) {
    if ((g % 2 === 0) !== evenGores) continue;
    const phi0 = g * dphi;
    const baseIdx = positions.length / 3;
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      for (let iv = 0; iv <= vSteps; iv++) {
        const v = iv / vSteps;
        const [px, py, pz] = evalPt(phi0, u, v);
        positions.push(px, py, pz);
        uvs.push(v, u);
      }
    }
    const row = vSteps + 1;
    for (let iu = 0; iu < uSteps; iu++) {
      for (let iv = 0; iv < vSteps; iv++) {
        const i00 = baseIdx + iu * row + iv;
        const i10 = baseIdx + (iu + 1) * row + iv;
        const i01 = baseIdx + iu * row + (iv + 1);
        const i11 = baseIdx + (iu + 1) * row + (iv + 1);
        indices.push(i00, i01, i11, i00, i11, i10);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPhysicsCoreParachuteParts(topPos: THREE.Vector3): THREE.Group {
  const chute = new THREE.Group();
  chute.name = 'physics_core_parachute_group';
  chute.position.set(topPos.x, topPos.y - 4, topPos.z - 4);

  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xf24714,
    roughness: 0.34,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf7faff,
    roughness: 0.32,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x242936,
    roughness: 0.48,
    metalness: 0.3,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xd6dbe6,
    roughness: 0.55,
    metalness: 0.1,
  });

  // 6 múi cam + 6 múi trắng phồng cong chuẩn physics_core_3d
  const evenMesh = new THREE.Mesh(buildParachuteDomeGeometry(true, 12), orangeMat);
  const oddMesh = new THREE.Mesh(buildParachuteDomeGeometry(false, 12), whiteMat);
  chute.add(evenMesh, oddMesh);

  // Vành lỗ thông khí đỉnh vòm dù (Apex Vent)
  const ventRing = new THREE.Mesh(new THREE.TorusGeometry(13.6, 1.85, 10, 24), trimMat);
  ventRing.rotation.x = Math.PI / 2;
  ventRing.position.y = 94 + 45 * 0.985;
  chute.add(ventRing);

  // 2 đai riser nối lên 2 vòng gom dây trái/phải
  const upVec = new THREE.Vector3(0, 1, 0);
  [-1, 1].forEach((side) => {
    const p0 = new THREE.Vector3(side * 4.5, 0, 0);
    const p1 = new THREE.Vector3(side * 7.2, 13.5, 0);
    const diff = p1.clone().sub(p0);
    const len = diff.length();
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, len, 6), trimMat);
    riser.position.copy(p0).add(p1).multiplyScalar(0.5);
    riser.quaternion.setFromUnitVectors(upVec, diff.normalize());
    chute.add(riser);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.75, 8, 16), trimMat);
    ring.position.copy(p1);
    ring.rotation.y = Math.PI / 2;
    chute.add(ring);
  });

  // 12 sợi dây Kevlar mảnh nối từ 2 vòng gom dây lên 12 đường may mép dù
  const baseR = 96;
  const ySkirt = 94.6;
  for (let g = 0; g < 12; g++) {
    const phi = (g * Math.PI * 2) / 12;
    const top = new THREE.Vector3(baseR * Math.cos(phi), ySkirt, baseR * Math.sin(phi));
    const side = top.x >= 0 ? 1 : -1;
    const bot = new THREE.Vector3(side * 7.2, 13.5, 0);
    const diff = top.clone().sub(bot);
    const len = Math.max(8, diff.length());
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, len, 5), cordMat);
    cord.position.copy(bot).add(top).multiplyScalar(0.5);
    cord.quaternion.setFromUnitVectors(upVec, diff.normalize());
    chute.add(cord);
  }

  return chute;
}

function createMiniWingsParts(): {
  torsoGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  leftOuter: THREE.Group;
  rightOuter: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  shellMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
} {
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'mini_wings_torso_group';

  // Đồng bộ chính xác phong cách CAD bo cạnh dễ thương của MicroDuck BDX Droid:
  // Vỏ kem-trắng (duckBodyColor) + khối cam-vàng (duckAccentColor + golden) + khớp servo than chì
  const bodyHex = appState.duckBodyColor || '#f4f4f6';
  const accentHex = appState.duckAccentColor || '#f97316';
  lastMiniWingBodyHex = bodyHex;
  lastMiniWingAccentHex = accentHex;

  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyHex),
    roughness: 0.42,
    metalness: 0.06,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.36,
    metalness: 0.12,
  });
  const warmGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.34,
    metalness: 0.14,
  });
  const servoMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.48,
    metalness: 0.34,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.8,
  });
  const ledMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });

  // Thanh đai kẹp mỏng ôm gọn sau thân nối 2 khớp servo vai hai bên sườn vịt
  const rearBridge = new THREE.Mesh(new THREE.BoxGeometry(36, 5.2, 3.2), servoMat);
  rearBridge.position.set(0, 10.5, -17.2);
  torsoGroup.add(rearBridge);

  const rearCap = new THREE.Mesh(new THREE.BoxGeometry(16, 6.4, 3.8), shellMat);
  rearCap.position.set(0, 10.5, -18.2);
  torsoGroup.add(rearCap);

  const rearLed = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.3, 0.7), ledMat);
  rearLed.position.set(0, 10.5, -20.3);
  torsoGroup.add(rearLed);

  // Dựng cánh vịt robot BDX gọn gàng (dài bằng 1 nửa bản trước) gắn ĐÚNG 2 BÊN SƯỜN thân (x = ±22.8)
  const buildBdxSideWing = (side: -1 | 1): { root: THREE.Group; outer: THREE.Group } => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 22.8, 11.0, -1.5);

    // Khớp trụ servo vai nhỏ gọn gắn sát sườn thân vịt
    const shoulderDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 3.8, 14), servoMat);
    shoulderDrum.rotation.z = Math.PI / 2;
    pivot.add(shoulderDrum);

    const shoulderCap = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 4.3, 10), metalMat);
    shoulderCap.rotation.z = Math.PI / 2;
    pivot.add(shoulderCap);

    // Đốt cánh trong ngắn gọn bo tròn kiểu BDX (~9.5px thay vì 18px)
    const upperShape = new THREE.Shape();
    upperShape.moveTo(-5.8, 1.6);
    upperShape.lineTo(5.8, 1.6);
    upperShape.quadraticCurveTo(7.2, 1.5, 6.8, -1.6);
    upperShape.lineTo(5.2, -8.6);
    upperShape.quadraticCurveTo(4.4, -10.2, 1.2, -10.2);
    upperShape.lineTo(-3.8, -9.8);
    upperShape.quadraticCurveTo(-6.8, -9.2, -7.2, -6.2);
    upperShape.lineTo(-7.0, -1.0);
    upperShape.quadraticCurveTo(-6.8, 1.6, -5.8, 1.6);

    const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
      depth: 2.8,
      bevelEnabled: true,
      bevelThickness: 0.7,
      bevelSize: 0.6,
      bevelSegments: 2,
    });
    upperGeo.translate(0, 0, -1.4);
    upperGeo.rotateY(Math.PI / 2);
    const upperShell = new THREE.Mesh(upperGeo, shellMat);
    upperShell.position.set(side * 2.4, -0.3, -0.4);
    pivot.add(upperShell);

    // Ốp viền cam đồng bộ bàn chân trên cánh trong
    const shoulderTrim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.6, 8.6), accentMat);
    shoulderTrim.position.set(side * 4.1, -3.2, -0.4);
    pivot.add(shoulderTrim);

    // Đèn khe khí động học LED cyan nhỏ gọn
    const wingVentLed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 4.4, 1.9), ledMat);
    wingVentLed.position.set(side * 4.2, -7.0, 1.6);
    pivot.add(wingVentLed);

    // Đốt cánh ngoài ngắn gọn (~8.5px thay vì 18px) — tổng sải cánh lúc vẫy chỉ bằng đúng 1 nửa!
    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 2.2, -7.8, -0.6);

    const midJoint = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 7.6), servoMat);
    outerPivot.add(midJoint);

    const orangeWingShape = new THREE.Shape();
    orangeWingShape.moveTo(-5.2, 0.3);
    orangeWingShape.lineTo(4.8, 0.3);
    orangeWingShape.lineTo(3.4, -7.6);
    orangeWingShape.quadraticCurveTo(2.4, -9.4, -1.0, -9.2);
    orangeWingShape.quadraticCurveTo(-5.0, -8.8, -6.0, -6.2);
    orangeWingShape.lineTo(-5.8, -0.6);
    orangeWingShape.closePath();

    const orangeWingGeo = new THREE.ExtrudeGeometry(orangeWingShape, {
      depth: 2.2,
      bevelEnabled: true,
      bevelThickness: 0.55,
      bevelSize: 0.48,
      bevelSegments: 2,
    });
    orangeWingGeo.translate(0, 0, -1.1);
    orangeWingGeo.rotateY(Math.PI / 2);
    const orangeBlade = new THREE.Mesh(orangeWingGeo, accentMat);
    orangeBlade.position.set(side * 0.2, -0.8, 0);
    outerPivot.add(orangeBlade);

    // Mép cánh vàng ấm đồng bộ 2 tông cam-vàng của chân vịt
    const goldTip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.0, 7.2), warmGoldMat);
    goldTip.position.set(side * 0.3, -8.0, -0.8);
    outerPivot.add(goldTip);

    pivot.add(outerPivot);
    return { root: pivot, outer: outerPivot };
  };

  const left = buildBdxSideWing(-1);
  const right = buildBdxSideWing(1);
  torsoGroup.add(left.root, right.root);
  return {
    torsoGroup,
    leftWing: left.root,
    rightWing: right.root,
    leftOuter: left.outer,
    rightOuter: right.outer,
    ledMat,
    shellMat,
    accentMat,
  };
}

function createBackJetpackParts(): {
  torsoGroup: THREE.Group;
  leftPod: THREE.Group;
  rightPod: THREE.Group;
  flames: Array<{ outerFlame: THREE.Mesh; innerFlame: THREE.Mesh }>;
  ledMat: THREE.MeshBasicMaterial;
  shellMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
} {
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'back_jetpack_torso_group';

  const bodyHex = appState.duckBodyColor || '#f4f4f6';
  const accentHex = appState.duckAccentColor || '#f97316';
  lastBackJetpackBodyHex = bodyHex;
  lastBackJetpackAccentHex = accentHex;

  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bodyHex),
    roughness: 0.38,
    metalness: 0.14,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.12,
    roughness: 0.32,
    metalness: 0.28,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.42,
    metalness: 0.56,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.88,
  });
  const ledMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });

  // Đai kẹp lưng chắc chắn ôm gọn sau thân MicroDuck + bộ chia áp suất nhiên liệu trung tâm
  const harnessPlate = new THREE.Mesh(new THREE.BoxGeometry(24, 15.5, 5.2), titaniumMat);
  harnessPlate.position.set(0, 8.2, -17.5);
  torsoGroup.add(harnessPlate);

  const coreCover = new THREE.Mesh(new THREE.BoxGeometry(15.5, 11.5, 4.4), shellMat);
  coreCover.position.set(0, 8.8, -19.8);
  torsoGroup.add(coreCover);

  // Thanh đèn báo lực đẩy ở giữa lưng
  const coreLed = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.2, 1.0), ledMat);
  coreLed.position.set(0, 9.6, -22.2);
  torsoGroup.add(coreLed);

  const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 22, 12), chromeMat);
  crossPipe.rotation.z = Math.PI / 2;
  crossPipe.position.set(0, 12.2, -20.8);
  torsoGroup.add(crossPipe);

  const flames: Array<{ outerFlame: THREE.Mesh; innerFlame: THREE.Mesh }> = [];

  const buildRocketPod = (side: -1 | 1): THREE.Group => {
    const podPivot = new THREE.Group();
    podPivot.position.set(side * 10.6, 8.6, -21.2);
    // Nghiêng nhẹ ra sau khi đứng nghỉ, sẽ gập nghiêng sâu hơn khi đánh lửa đẩy ngang
    podPivot.rotation.x = 0.34;
    podPivot.rotation.z = side * -0.08;

    // Ống nhiên liệu tên lửa hình trụ + mũi khí động học màu cam
    const body = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.0, 17.5, 18), shellMat);
    podPivot.add(body);

    const noseCone = new THREE.Mesh(
      new THREE.SphereGeometry(4.5, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      accentMat
    );
    noseCone.position.y = 8.7;
    podPivot.add(noseCone);

    const upperBand = new THREE.Mesh(new THREE.TorusGeometry(4.75, 0.72, 8, 20), titaniumMat);
    upperBand.rotation.x = Math.PI / 2;
    upperBand.position.y = 4.6;
    podPivot.add(upperBand);

    const lowerBand = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.72, 8, 20), accentMat);
    lowerBand.rotation.x = Math.PI / 2;
    lowerBand.position.y = -4.8;
    podPivot.add(lowerBand);

    // Vây cánh tản nhiệt nhỏ màu cam hai bên ngoài ống tên lửa
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.6, 4.4), accentMat);
    fin.position.set(side * 5.0, -2.5, -1.2);
    podPivot.add(fin);

    // Đèn LED báo áp suất dọc thân ống
    const podLed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.2, 1.4), ledMat);
    podLed.position.set(side * 4.5, 1.2, 1.2);
    podPivot.add(podLed);

    // Loa phụt de Laval mạ chrome ở đáy ống tên lửa
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 4.7, 5.4, 16), chromeMat);
    nozzle.position.y = -11.0;
    podPivot.add(nozzle);

    const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.55, 8, 16), titaniumMat);
    nozzleRing.rotation.x = Math.PI / 2;
    nozzleRing.position.y = -13.4;
    podPivot.add(nozzleRing);

    // Luồng lửa phản lực 2 lớp (ngoài cam vàng rực + lõi Mach trắng xanh) hướng dọc -Y của ống
    const outerGeo = new THREE.ConeGeometry(4.4, 24.0, 14, 1, true);
    outerGeo.rotateX(Math.PI);
    outerGeo.translate(0, -12.0, 0);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerFlame = new THREE.Mesh(outerGeo, outerMat);
    outerFlame.position.set(0, -13.2, 0);
    outerFlame.visible = false;
    podPivot.add(outerFlame);

    const innerGeo = new THREE.ConeGeometry(2.3, 15.5, 12, 1, true);
    innerGeo.rotateX(Math.PI);
    innerGeo.translate(0, -7.75, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerFlame = new THREE.Mesh(innerGeo, innerMat);
    innerFlame.position.set(0, -13.2, 0);
    innerFlame.visible = false;
    podPivot.add(innerFlame);

    flames.push({ outerFlame, innerFlame });
    return podPivot;
  };

  const leftPod = buildRocketPod(-1);
  const rightPod = buildRocketPod(1);
  torsoGroup.add(leftPod, rightPod);

  return {
    torsoGroup,
    leftPod,
    rightPod,
    flames,
    ledMat,
    shellMat,
    accentMat,
  };
}

function createBootThrusterFootPart(foot: 'left' | 'right', side: -1 | 1): {
  footGroup: THREE.Group;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  coreRingMat: THREE.MeshBasicMaterial;
} {
  const footGroup = new THREE.Group();
  footGroup.name = 'boot_thruster_' + foot;

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1e2028,
    roughness: 0.38,
    metalness: 0.58,
  });
  const ironRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.2,
    roughness: 0.28,
    metalness: 0.62,
  });
  const orangeTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appState.duckAccentColor || '#f97316'),
    roughness: 0.34,
    metalness: 0.38,
  });
  const nozzleMetalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const coreRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });

  // Gắn cụm tên lửa ở MÁ NGOÀI (2 BÊN CẠNH CHÂN) như phụ kiện gắn ngoài chuẩn vật lý,
  // KHÔNG lắp dưới đáy chân -> khi đứng dưới đất bàn chân vẫn đặt phẳng 100% trên sàn!
  const unit = new THREE.Group();
  unit.position.set(0, 0, 0);

  // Đai kẹp mảnh ôm sát cổ chân (ở độ cao y = +9.5, không chạm đất)
  const strapBand = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3.0, 9.5), titaniumMat);
  strapBand.position.set(0, 9.5, -1.5);
  unit.add(strapBand);

  // Tay gá nhôm vươn ngang ra má ngoài bàn chân (side * 10.5)
  const sideBracket = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.8, 6.2), nozzleMetalMat);
  sideBracket.position.set(side * 8.6, 9.5, -1.8);
  unit.add(sideBracket);

  // Cụm ống tên lửa phụ kiện gắn bên hông ngoài mỗi bàn chân (x = side * 12.6)
  const pod = new THREE.Group();
  pod.name = 'boot_nozzle_' + foot;
  pod.position.set(side * 12.6, 9.5, -1.8);

  // Thân ống phản lực bọc giáp đỏ-titan kiểu Iron Man + đầu nón khí động học phía trên
  const podBody = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 10.5, 16), ironRedMat);
  podBody.position.y = 0.6;
  pod.add(podBody);

  const podCap = new THREE.Mesh(new THREE.SphereGeometry(3.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), orangeTrimMat);
  podCap.position.y = 5.85;
  pod.add(podCap);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.55, 8, 18), titaniumMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 1.8;
  pod.add(midRing);

  // Vây ổn định nhỏ màu cam phía ngoài ống tên lửa + dải LED trạng thái xanh cyan
  const outerFin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.2, 3.2), orangeTrimMat);
  outerFin.position.set(side * 3.8, 0.5, -0.5);
  pod.add(outerFin);

  const podLed = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.4, 1.4), coreRingMat);
  podLed.position.set(side * 3.6, 1.2, 1.8);
  pod.add(podLed);

  // Loa phụt de Laval ở đáy ống tên lửa (y = -5.6 -> vẫn cao hơn mặt đáy sàn y=0, hướng THẲNG XUỐNG -Y!)
  const nozzleBell = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 4.0, 4.4, 16, 1, false),
    nozzleMetalMat
  );
  nozzleBell.position.y = -6.2;
  pod.add(nozzleBell);

  const nozzleCollar = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.55, 8, 18), titaniumMat);
  nozzleCollar.rotation.x = Math.PI / 2;
  nozzleCollar.position.y = -8.3;
  pod.add(nozzleCollar);

  // Lõi plasma Repulsor phát sáng xanh cyan ngay miệng loa phụt
  const repulsorCore = new THREE.Mesh(new THREE.CircleGeometry(3.3, 14), coreRingMat);
  repulsorCore.rotation.x = Math.PI / 2;
  repulsorCore.position.y = -8.45;
  pod.add(repulsorCore);

  // Ngọn lửa phản lực 2 lớp phụt THẲNG XUỐNG DƯỚI (-Y) từ 2 ống tên lửa bên chân
  const outerFlameGeo = new THREE.ConeGeometry(4.2, 30, 14, 1, true);
  outerFlameGeo.rotateX(Math.PI);
  outerFlameGeo.translate(0, -15, 0);
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
  outerFlame.position.y = -8.3;
  outerFlame.visible = false;
  pod.add(outerFlame);

  const innerFlameGeo = new THREE.ConeGeometry(2.0, 20, 12);
  innerFlameGeo.rotateX(Math.PI);
  innerFlameGeo.translate(0, -10, 0);
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xf0f9ff,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
  innerFlame.position.y = -8.3;
  innerFlame.visible = false;
  pod.add(innerFlame);

  unit.add(pod);
  footGroup.add(unit);
  return { footGroup, outerFlame, innerFlame, coreRingMat };
}

function createCapShieldTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const drawCircle = (r: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    drawCircle(126, '#dc2626');
    drawCircle(100, '#f8fafc');
    drawCircle(76, '#dc2626');
    drawCircle(52, '#1d4ed8');

    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 44 : 18;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCapHelmetBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCaptainAmericaParts(eyePos: THREE.Vector3, hideShield = false): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
} {
  const blueArmorMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.34,
    metalness: 0.35,
  });
  const darkSlotMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.25,
    metalness: 0.4,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.36,
    metalness: 0.25,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.32,
    metalness: 0.2,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.78,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.65,
  });

  // Mặt nạ trước mặt Captain America ôm vừa vòm mặt (không đội mũ tròn trên đầu)
  const headGroup = new THREE.Group();
  headGroup.position.set(eyePos.x, eyePos.y + 3.2, eyePos.z + 3.8);

  const maskPlate = new THREE.Mesh(new THREE.BoxGeometry(44, 15.5, 2.8), blueArmorMat);
  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(46, 4.0, 3.2), blueArmorMat);
  browRidge.position.set(0, 6.2, 0.2);
  const badgeA = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 8.5),
    new THREE.MeshBasicMaterial({ map: createCapHelmetBadgeTexture() })
  );
  badgeA.position.set(0, 3.6, 1.65);

  [-1, 1].forEach((side) => {
    const eyeCut = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.2, 1.4), darkSlotMat);
    eyeCut.position.set(side * 11, -1.8, 1.2);
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(4.2, 11.5, 6.5), blueArmorMat);
    cheek.position.set(side * 22.5, -1.0, -2.5);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.5, 8.5), silverMat);
    wing.position.set(side * 24.8, 3.2, -3.0);
    wing.rotation.set(0.28, side * 0.22, -side * 0.18);
    headGroup.add(eyeCut, cheek, wing);
  });
  headGroup.add(maskPlate, browRidge, badgeA);

  const torsoGroup = new THREE.Group();
  const shieldTex = createCapShieldTexture();
  const shieldFront = new THREE.Mesh(
    new THREE.CircleGeometry(24, 32),
    new THREE.MeshStandardMaterial({
      map: shieldTex,
      roughness: 0.22,
      metalness: 0.55,
    })
  );
  const shieldRim = new THREE.Mesh(new THREE.CylinderGeometry(24.4, 24.4, 3.2, 32), redMat);
  shieldRim.rotation.x = Math.PI / 2;
  shieldFront.position.z = 1.85;
  const shieldBack = new THREE.Mesh(new THREE.CircleGeometry(23.6, 28), silverMat);
  shieldBack.rotation.y = Math.PI;
  shieldBack.position.z = -1.75;

  const shieldGroup = new THREE.Group();
  shieldGroup.add(shieldRim, shieldFront, shieldBack);
  shieldGroup.position.set(-28, 16, 12);
  shieldGroup.rotation.set(-0.1, -0.52, 0.12);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(28, 18, 4), blueArmorMat);
  chestPlate.position.set(0, 18, 22);
  const starBadge = new THREE.Mesh(new THREE.OctahedronGeometry(4.8, 0), whiteMat);
  starBadge.scale.set(1.1, 1.1, 0.35);
  starBadge.position.set(0, 20, 24.6);
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 4.4), redMat);
  stripeL.position.set(-8, 8, 22.1);
  const stripeM = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 4.4), whiteMat);
  stripeM.position.set(0, 8, 22.1);
  const stripeR = new THREE.Mesh(new THREE.BoxGeometry(5, 8, 4.4), redMat);
  stripeR.position.set(8, 8, 22.1);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(36, 4.2, 34), leatherMat);
  belt.position.set(0, 3, 2);

  if (!hideShield) {
    torsoGroup.add(shieldGroup);
  }
  torsoGroup.add(chestPlate, starBadge, stripeL, stripeM, stripeR, belt);
  return { headGroup, torsoGroup };
}

function createThorParts(topPos: THREE.Vector3, hideMjolnir = false): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  capeMesh: THREE.Mesh;
  mjolnirGroup: THREE.Group | null;
  lightningRings: THREE.Mesh[];
} {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const darkArmorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.6,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.58,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.62,
  });
  const lightningMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });

  const headGroup = new THREE.Group();
  headGroup.position.copy(topPos);
  headGroup.position.y -= 2;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(21.5, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    steelMat
  );
  dome.scale.set(1.18, 0.92, 1.12);
  const noseGuard = new THREE.Mesh(new THREE.BoxGeometry(4.5, 11, 3.2), steelMat);
  noseGuard.position.set(0, 2, 22.2);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(4.2, 7.5, 24), steelMat);
  crest.position.set(0, 19.5, 0);

  [-1, 1].forEach((side) => {
    const wingGrp = new THREE.Group();
    wingGrp.position.set(side * 25, 10, 0);
    wingGrp.rotation.set(0.32, side * 0.25, -side * 0.35);
    const f1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 17, 7), steelMat);
    f1.position.set(0, 7, -3);
    const f2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 13, 6), steelMat);
    f2.position.set(side * 1.2, 3, -9);
    f2.rotation.x = -0.25;
    const f3 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 9.5, 5), steelMat);
    f3.position.set(side * 2.0, -1, -13);
    f3.rotation.x = -0.45;
    wingGrp.add(f1, f2, f3);
    headGroup.add(wingGrp);
  });
  headGroup.add(dome, noseGuard, crest);

  const torsoGroup = new THREE.Group();
  const capeMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 56, 4, 6), capeMat);
  capeMesh.position.set(0, 6, -24);
  capeMesh.rotation.x = 0.22;
  torsoGroup.add(capeMesh);

  const discGeo = new THREE.CylinderGeometry(4.2, 4.2, 1.8, 16);
  [-14, 14].forEach((sx) => {
    const clasp = new THREE.Mesh(discGeo, steelMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(sx, 28, 16);
    torsoGroup.add(clasp);
  });
  const chestBase = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 4), darkArmorMat);
  chestBase.position.set(0, 16, 21.5);
  torsoGroup.add(chestBase);
  [-7.5, 7.5].forEach((dx) => {
    [23, 15, 7].forEach((dy) => {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 1.6, 14), steelMat);
      d.rotation.x = Math.PI / 2;
      d.position.set(dx, dy, 24);
      torsoGroup.add(d);
    });
  });

  const mjolnirGroup = new THREE.Group();
  mjolnirGroup.position.set(34, 22, 14);
  mjolnirGroup.rotation.set(0.28, -0.25, -0.35);
  const mHead = new THREE.Mesh(new THREE.BoxGeometry(16, 12, 24), steelMat);
  mHead.position.y = 14;
  const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 24, 10), leatherMat);
  mHandle.position.y = -2;
  const mPommel = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 10), steelMat);
  mPommel.position.y = -14.5;
  mjolnirGroup.add(mHead, mHandle, mPommel);

  const lRing1 = new THREE.Mesh(new THREE.TorusGeometry(15, 0.95, 6, 24), lightningMat);
  lRing1.position.y = 14;
  const lRing2 = new THREE.Mesh(new THREE.TorusGeometry(18, 0.85, 6, 24), lightningMat);
  lRing2.position.y = 14;
  lRing2.rotation.x = Math.PI / 2;
  mjolnirGroup.add(lRing1, lRing2);
  if (!hideMjolnir) {
    torsoGroup.add(mjolnirGroup);
  }

  return {
    headGroup,
    torsoGroup,
    capeMesh,
    mjolnirGroup: hideMjolnir ? null : mjolnirGroup,
    lightningRings: hideMjolnir ? [] : [lRing1, lRing2],
  };
}

function createSpiderWebTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    for (let r = 24; r <= 144; r += 26) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 165, cy + Math.sin(a) * 165);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSpiderManParts(eyePos: THREE.Vector3, hideWebShooters = false): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
} {
  const webTex = createSpiderWebTexture();
  const webRedMat = new THREE.MeshStandardMaterial({
    map: webTex,
    roughness: 0.42,
    metalness: 0.14,
  });
  const suitBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.45,
    metalness: 0.16,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.28,
    metalness: 0.45,
  });
  const whiteLensMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.72,
  });

  // Chỉ đeo mặt nạ mạng nhện trước mặt, gọn gàng không có mũ vòm to trên đỉnh đầu
  const headGroup = new THREE.Group();
  headGroup.position.set(eyePos.x, eyePos.y + 1.5, eyePos.z + 3.8);

  const faceMask = new THREE.Mesh(new THREE.BoxGeometry(45, 20.5, 2.6), webRedMat);
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(8, 12, 3.2), webRedMat);
  noseBridge.position.set(0, -2, 0.4);
  headGroup.add(faceMask, noseBridge);

  [-1, 1].forEach((side) => {
    const sideWrap = new THREE.Mesh(new THREE.BoxGeometry(4.0, 17, 6.2), webRedMat);
    sideWrap.position.set(side * 22.8, 0, -2.5);
    headGroup.add(sideWrap);

    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 11.4, 1.5, 1.8);
    eyeGrp.rotation.y = side * 0.14;
    eyeGrp.rotation.z = side * 0.28;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(15.5, 9.2, 2.4), blackMat);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(12.0, 6.2, 2.8), whiteLensMat);
    eyeGrp.add(frame, lens);
    headGroup.add(eyeGrp);
  });

  const torsoGroup = new THREE.Group();
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(26, 17, 4.2), webRedMat);
  chestPlate.position.set(0, 12, 18.2);
  const backPlate = new THREE.Mesh(new THREE.BoxGeometry(25, 16, 4.0), webRedMat);
  backPlate.position.set(0, 12, -17.8);
  torsoGroup.add(chestPlate, backPlate);

  // Biểu tượng con Nhện 3D trước ngực & sau lưng
  const makeSpiderEmblem = (colorMat: THREE.Material) => {
    const emb = new THREE.Group();
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 10), colorMat);
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(3.5, 10, 10), colorMat);
    abdomen.position.y = -4.2;
    emb.add(thorax, abdomen);
    [-1, 1].forEach((sx) => {
      [0.45, 0.15, -0.25, -0.55].forEach((ang, idx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.15, 1.15), colorMat);
        leg.position.set(sx * 4.8, 2.2 - idx * 2.2, 0);
        leg.rotation.z = sx * ang;
        emb.add(leg);
      });
    });
    return emb;
  };
  const frontSpider = makeSpiderEmblem(blackMat);
  frontSpider.position.set(0, 13.5, 20.6);
  const backSpider = makeSpiderEmblem(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }));
  backSpider.position.set(0, 13.5, -20.1);
  torsoGroup.add(frontSpider, backSpider);

  // Đai xanh & 2 ống phóng tơ cổ tay
  const belt = new THREE.Mesh(new THREE.BoxGeometry(44, 4.2, 34), suitBlueMat);
  belt.position.set(0, 2.5, 0);
  torsoGroup.add(belt);

  if (!hideWebShooters) {
    [-1, 1].forEach((side) => {
      const shooter = new THREE.Group();
      shooter.position.set(side * 25.5, 11.5, 11);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 7.5, 12), blackMat);
      cuff.rotation.x = Math.PI / 2;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 7.5, 10), silverMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.z = 5.2;
      const webGlow = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8), whiteLensMat);
      webGlow.position.z = 9.0;
      shooter.add(cuff, nozzle, webGlow);
      torsoGroup.add(shooter);
    });
  }

  return { headGroup, torsoGroup };
}

/** Xây dựng 6 Vũ Khí 3D độc lập (Slot Vũ Khí — phối song song Đầu / Lưng / Chân / Trang phục) */
function createStandaloneWeaponPart(weaponType: AccessoryType): {
  root: THREE.Group;
  pivot: THREE.Group;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  beamMeshes: THREE.Object3D[];
  spinRings: THREE.Object3D[];
  pulseMeshes: THREE.Object3D[];
} | null {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  const beamMeshes: THREE.Object3D[] = [];
  const spinRings: THREE.Object3D[] = [];
  const pulseMeshes: THREE.Object3D[] = [];

  if (weaponType === 'weapon_sword') {
    // 2. Kiếm Năng Lượng Cyber 3D (cầm nghiêng oai vệ sườn phải)
    const hiltMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.72,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.85,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.16,
      metalness: 0.9,
    });
    const bladeGlowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.4,
    });
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.38,
    });

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 14, 12), hiltMat);
    hilt.position.y = -7;
    const gripRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.45, 6, 14), goldMat);
    gripRing1.rotation.x = Math.PI / 2;
    gripRing1.position.y = -4;
    const gripRing2 = gripRing1.clone();
    gripRing2.position.y = -9.5;
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), goldMat);
    pommel.position.y = -15.2;

    const guard = new THREE.Mesh(new THREE.BoxGeometry(15.5, 3.0, 4.4), goldMat);
    guard.position.y = 0.8;
    const guardGem = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), bladeGlowMat);
    guardGem.position.set(0, 1.0, 2.3);
    pulseMeshes.push(guardGem);

    const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(1.8, 36, 4.6), steelMat);
    bladeCore.position.y = 20;
    const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(2.3, 36, 2.2), bladeGlowMat);
    bladeEdge.position.set(0, 20, 2.2);
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(3.2, 10, 4), bladeGlowMat);
    bladeTip.rotation.y = Math.PI / 4;
    bladeTip.position.y = 43;

    const slashAura = new THREE.Mesh(new THREE.BoxGeometry(4.2, 44, 7.6), auraMat);
    slashAura.position.y = 23;
    slashAura.visible = false;
    beamMeshes.push(slashAura);
    pulseMeshes.push(bladeEdge);

    pivot.add(
      hilt,
      gripRing1,
      gripRing2,
      pommel,
      guard,
      guardGem,
      bladeCore,
      bladeEdge,
      bladeTip,
      slashAura
    );
    pivot.position.set(32, 18, 12);
    pivot.rotation.set(0.32, -0.18, -0.34);
  } else if (weaponType === 'weapon_web_shooter') {
    // 3. Máy Bắn Tơ Nhện Đôi gắn 2 bên hông/cổ tay
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.28,
      metalness: 0.65,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.32,
      metalness: 0.35,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.88,
    });
    const silkMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.92,
    });

    [-1, 1].forEach((side) => {
      const pod = new THREE.Group();
      pod.position.set(side * 26.2, 12.0, 11.5);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 8.6, 14), blackMat);
      cuff.rotation.x = Math.PI / 2;
      const redBand = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 2.8, 14), redMat);
      redBand.rotation.x = Math.PI / 2;
      const cartridgeL = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 6.2, 10), silverMat);
      cartridgeL.rotation.x = Math.PI / 2;
      cartridgeL.position.set(-2.2, 3.8, 0.5);
      const cartridgeR = cartridgeL.clone();
      cartridgeR.position.x = 2.2;
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 8.2, 12), silverMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.z = 5.8;
      const emitterDot = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 10), silkMat);
      emitterDot.position.z = 10.0;
      pulseMeshes.push(emitterDot);

      // Tia tơ bắn vọt về phía trước khi thử vũ khí
      const webStrand = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 58, 8), silkMat);
      webStrand.rotation.x = Math.PI / 2;
      webStrand.position.z = 39;
      webStrand.visible = false;
      const webNetRing = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.75, 6, 16), silkMat);
      webNetRing.position.z = 67;
      webNetRing.visible = false;
      beamMeshes.push(webStrand, webNetRing);

      pod.add(cuff, redBand, cartridgeL, cartridgeR, nozzle, emitterDot, webStrand, webNetRing);
      pivot.add(pod);
    });
    pivot.position.set(0, 0, 0);
    pivot.rotation.set(0, 0, 0);
  } else if (weaponType === 'weapon_mjolnir') {
    // 4. Búa Thần Thor — Mjolnir + 2 vòng sét xanh xoay quanh đầu búa
    const uruSteelMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.88,
    });
    const uruTrimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.82,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.65,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.22,
      metalness: 0.82,
    });
    const lightningMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });

    const mHead = new THREE.Mesh(new THREE.BoxGeometry(16, 12.2, 24), uruSteelMat);
    mHead.position.y = 14;
    const capF = new THREE.Mesh(new THREE.BoxGeometry(13.5, 9.6, 26.2), uruTrimMat);
    capF.position.y = 14;
    const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.0, 3.6, 12), goldMat);
    neckCollar.position.y = 6.5;
    const mHandle = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 24, 12), leatherMat);
    mHandle.position.y = -4;
    const mPommel = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), uruSteelMat);
    mPommel.position.y = -16.5;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.75, 6, 16), leatherMat);
    strap.position.y = -20.2;

    const lRing1 = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.95, 6, 24), lightningMat);
    lRing1.position.y = 14;
    const lRing2 = new THREE.Mesh(new THREE.TorusGeometry(18.5, 0.85, 6, 24), lightningMat);
    lRing2.position.y = 14;
    lRing2.rotation.x = Math.PI / 2;
    spinRings.push(lRing1, lRing2);

    const thunderOrb = new THREE.Mesh(
      new THREE.SphereGeometry(17, 14, 12),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.34,
        wireframe: true,
      })
    );
    thunderOrb.position.y = 14;
    thunderOrb.visible = false;
    beamMeshes.push(thunderOrb);

    pivot.add(mHead, capF, neckCollar, mHandle, mPommel, strap, lRing1, lRing2, thunderOrb);
    pivot.position.set(34, 22, 14);
    pivot.rotation.set(0.28, -0.25, -0.35);
  } else if (weaponType === 'weapon_cap_shield') {
    // 5. Khiên Captain America (Vibranium sao 5 cánh bên sườn trái)
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.28,
      metalness: 0.45,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.82,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.65,
    });

    const shieldTex = createCapShieldTexture();
    const shieldFront = new THREE.Mesh(
      new THREE.CircleGeometry(24, 32),
      new THREE.MeshStandardMaterial({
        map: shieldTex,
        roughness: 0.2,
        metalness: 0.58,
      })
    );
    const shieldRim = new THREE.Mesh(new THREE.CylinderGeometry(24.5, 24.5, 3.4, 32), redMat);
    shieldRim.rotation.x = Math.PI / 2;
    shieldFront.position.z = 1.95;
    const shieldBack = new THREE.Mesh(new THREE.CircleGeometry(23.6, 28), silverMat);
    shieldBack.rotation.y = Math.PI;
    shieldBack.position.z = -1.85;

    [-5.5, 5.5].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 16, 1.8), leatherMat);
      strap.position.set(sx, 0, -2.8);
      pivot.add(strap);
    });

    const vibraniumWave = new THREE.Mesh(
      new THREE.TorusGeometry(26.5, 1.3, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.85 })
    );
    vibraniumWave.position.z = 2.6;
    vibraniumWave.visible = false;
    beamMeshes.push(vibraniumWave);

    pivot.add(shieldRim, shieldFront, shieldBack, vibraniumWave);
    pivot.position.set(-30, 16, 13);
    pivot.rotation.set(-0.1, -0.5, 0.12);
  } else if (weaponType === 'weapon_ironman_gauntlet') {
    // 6. Găng Tay Iron Man Mark 85 (đỏ-vàng kim loại + lò Repulsor xanh ở lòng bàn tay)
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.2,
      metalness: 0.82,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.18,
      metalness: 0.88,
    });
    const darkJointMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.7,
    });
    const arcGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const arcCoreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    // Cổ tay giáp Mark 85
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.4, 13, 12), crimsonMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -1.5, -7.5);
    const wristCollar = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.1, 8, 18), goldMat);
    wristCollar.position.set(0, -1.5, -1.2);

    // Bàn tay mở chĩa lòng bàn tay (+Z) để phóng tia Repulsor
    const palm = new THREE.Mesh(new THREE.BoxGeometry(11.6, 12.0, 5.2), crimsonMat);
    palm.position.set(0, 2.0, 2.2);
    const backArmor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 9.6, 1.6), goldMat);
    backArmor.position.set(0, 2.4, -0.9);

    // 4 ngón tay giáp đỏ-vàng hướng lên + ngón cái
    [-3.9, -1.3, 1.3, 3.9].forEach((fx, i) => {
      const len = i === 1 || i === 2 ? 7.8 : 6.6;
      const finger = new THREE.Mesh(new THREE.BoxGeometry(2.1, len, 2.6), crimsonMat);
      finger.position.set(fx, 8.2 + len * 0.35, 2.4);
      finger.rotation.x = -0.18;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 2.5), goldMat);
      tip.position.set(fx, 8.2 + len * 0.8, 1.7);
      pivot.add(finger, tip);
    });
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.2, 2.8), goldMat);
    thumb.position.set(-7.2, 2.0, 2.8);
    thumb.rotation.z = 0.72;
    const palmSocket = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 1.2, 16), darkJointMat);
    palmSocket.rotation.x = Math.PI / 2;
    palmSocket.position.set(0, 2.0, 4.9);

    // Lò phát xung Repulsor giữa lòng bàn tay
    const repulsorRing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.75, 8, 20), arcGlowMat);
    repulsorRing.position.set(0, 2.0, 5.5);
    const repulsorCore = new THREE.Mesh(new THREE.CircleGeometry(2.4, 16), arcCoreMat);
    repulsorCore.position.set(0, 2.0, 5.65);
    spinRings.push(repulsorRing);
    pulseMeshes.push(repulsorCore);

    // Tia xung Repulsor bắn ra khi bấm Thử Vũ Khí
    const repulsorBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 4.2, 54, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 })
    );
    repulsorBeam.rotation.x = Math.PI / 2;
    repulsorBeam.position.set(0, 2.0, 33);
    repulsorBeam.visible = false;
    const repulsorInner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 2.0, 52, 10),
      arcCoreMat
    );
    repulsorInner.rotation.x = Math.PI / 2;
    repulsorInner.position.set(0, 2.0, 32);
    repulsorInner.visible = false;
    beamMeshes.push(repulsorBeam, repulsorInner);

    pivot.add(
      forearm,
      wristCollar,
      palm,
      backArmor,
      thumb,
      palmSocket,
      repulsorRing,
      repulsorCore,
      repulsorBeam,
      repulsorInner
    );
    pivot.position.set(31, 15, 16);
    pivot.rotation.set(0.06, -0.14, -0.08);
  } else if (weaponType === 'weapon_thanos_gauntlet') {
    // 7. Găng Tay Thanos (Infinity Gauntlet — vàng cổ điển + đủ 6 Viên Đá Vô Cực phát sáng)
    const gauntletGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd99b18,
      emissive: 0x713f12,
      emissiveIntensity: 0.16,
      roughness: 0.22,
      metalness: 0.88,
    });
    const bronzeTrimMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.34,
      metalness: 0.78,
    });

    // Giáp cẳng tay & cổ tay vàng chạm nổi (tay trái chuẩn phim)
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 15, 12), gauntletGoldMat);
    cuff.position.set(0, -10.5, 0);
    const cuffRimTop = new THREE.Mesh(new THREE.TorusGeometry(7.6, 1.2, 8, 16), bronzeTrimMat);
    cuffRimTop.rotation.x = Math.PI / 2;
    cuffRimTop.position.set(0, -3.2, 0);
    const cuffRimBot = new THREE.Mesh(new THREE.TorusGeometry(9.0, 1.2, 8, 16), bronzeTrimMat);
    cuffRimBot.rotation.x = Math.PI / 2;
    cuffRimBot.position.set(0, -17.5, 0);

    // Nắm đấm vàng uy lực hướng mu bàn tay ra trước (+Z) để lộ rõ cả 6 Viên Đá Vô Cực
    const handBody = new THREE.Mesh(new THREE.BoxGeometry(13.6, 13.0, 8.4), gauntletGoldMat);
    handBody.position.set(0, 3.2, 0.5);

    // 4 ngón tay giáp vàng cong nắm đấm + ngón cái bên phải
    const knuckleStones: Array<{ x: number; color: number }> = [
      { x: -4.5, color: 0xc084fc }, // Power (Tím)
      { x: -1.5, color: 0x38bdf8 }, // Space (Xanh dương)
      { x: 1.5, color: 0xf87171 },  // Reality (Đỏ)
      { x: 4.5, color: 0xfb923c },  // Soul (Cam)
    ];
    knuckleStones.forEach((ks) => {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.6, 4.6), gauntletGoldMat);
      finger.position.set(ks.x, 12.2, 0.2);
      finger.rotation.x = 0.36;
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 1.2, 10), bronzeTrimMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(ks.x, 8.2, 4.8);
      const stone = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.45, 1),
        new THREE.MeshBasicMaterial({ color: ks.color })
      );
      stone.position.set(ks.x, 8.2, 5.4);
      pulseMeshes.push(stone);
      pivot.add(finger, bezel, stone);
    });

    // Ngón cái + Time Stone (Xanh lục)
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(3.4, 7.4, 4.2), gauntletGoldMat);
    thumb.position.set(8.2, 2.2, 1.8);
    thumb.rotation.z = -0.58;
    const timeBezel = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 1.2, 10), bronzeTrimMat);
    timeBezel.rotation.x = Math.PI / 2;
    timeBezel.position.set(7.4, 3.0, 4.2);
    const timeStone = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.55, 1),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    timeStone.position.set(7.4, 3.0, 4.8);
    pulseMeshes.push(timeStone);

    // Mind Stone (Vàng rực) kích thước lớn ngay trung tâm mu bàn tay
    const mindBezel = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.3, 1.4, 12), bronzeTrimMat);
    mindBezel.rotation.x = Math.PI / 2;
    mindBezel.position.set(0, 2.2, 4.8);
    const mindStone = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.55, 1),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    mindStone.position.set(0, 2.2, 5.6);
    pulseMeshes.push(mindStone);

    // Vầng năng lượng Vô Cực quay quanh nắm đấm + sóng búng tay khi bấm Thử Vũ Khí
    const cosmicRing = new THREE.Mesh(
      new THREE.TorusGeometry(13.5, 0.75, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.78 })
    );
    cosmicRing.position.set(0, 3.2, 2.0);
    spinRings.push(cosmicRing);

    const snapFlash = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.42,
        wireframe: true,
      })
    );
    snapFlash.position.set(0, 5.0, 4.0);
    snapFlash.visible = false;
    beamMeshes.push(snapFlash);

    pivot.add(
      cuff,
      cuffRimTop,
      cuffRimBot,
      handBody,
      thumb,
      timeBezel,
      timeStone,
      mindBezel,
      mindStone,
      cosmicRing,
      snapFlash
    );
    pivot.position.set(-31, 16, 15);
    pivot.rotation.set(0.14, 0.22, 0.16);
  } else {
    return null;
  }

  root.add(pivot);
  return {
    root,
    pivot,
    basePos: pivot.position.clone(),
    baseRot: pivot.rotation.clone(),
    beamMeshes,
    spinRings,
    pulseMeshes,
  };
}

function createIronManParts(eyePos: THREE.Vector3): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  arcMesh: THREE.Mesh;
  arcRing: THREE.Mesh;
} {
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.2,
    metalness: 0.78,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.18,
    metalness: 0.85,
  });
  const arcGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const arcCoreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  // Chỉ đeo mặt nạ Mark 85 vàng đỏ trước mặt, bỏ phần mũ tròn cồng kềnh
  const headGroup = new THREE.Group();
  headGroup.position.set(eyePos.x, eyePos.y + 1.5, eyePos.z + 3.8);

  const crimsonFrame = new THREE.Mesh(new THREE.BoxGeometry(45, 21.5, 2.4), crimsonMat);
  const goldFaceplate = new THREE.Mesh(new THREE.BoxGeometry(36, 18.5, 2.8), goldMat);
  goldFaceplate.position.set(0, 0.2, 0.5);
  const browV = new THREE.Mesh(new THREE.BoxGeometry(20, 3.8, 3.2), crimsonMat);
  browV.position.set(0, 8.2, 0.7);
  const mouthSlit = new THREE.Mesh(new THREE.BoxGeometry(15, 1.4, 3.2), crimsonMat);
  mouthSlit.position.set(0, -6.2, 0.7);
  headGroup.add(crimsonFrame, goldFaceplate, browV, mouthSlit);

  [-1, 1].forEach((side) => {
    const temple = new THREE.Mesh(new THREE.BoxGeometry(3.8, 16, 6.2), crimsonMat);
    temple.position.set(side * 22.8, 0, -2.5);
    const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(11.0, 3.5, 2.0), arcCoreMat);
    eyeSlit.position.set(side * 9.8, 2.2, 1.6);
    eyeSlit.rotation.z = side * 0.14;
    headGroup.add(temple, eyeSlit);
  });

  const torsoGroup = new THREE.Group();
  const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(30, 17.5, 5.2), crimsonMat);
  chestArmor.position.set(0, 12, 18.2);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(34, 4.5, 5.6), goldMat);
  goldTrim.position.set(0, 3.5, 18.2);
  torsoGroup.add(chestArmor, goldTrim);

  // Lò phản ứng Arc Reactor phát sáng trước ngực
  const arcHousing = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 2.4, 6), goldMat);
  arcHousing.rotation.x = Math.PI / 2;
  arcHousing.position.set(0, 13, 21.0);
  const arcRing = new THREE.Mesh(new THREE.TorusGeometry(4.8, 1.1, 8, 24), arcGlowMat);
  arcRing.position.set(0, 13, 22.3);
  const arcMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 1.4, 6), arcCoreMat);
  arcMesh.rotation.x = Math.PI / 2;
  arcMesh.position.set(0, 13, 22.2);
  torsoGroup.add(arcHousing, arcRing, arcMesh);

  // Giáp vai vàng + cánh ổn định bay Mark 85 sau lưng
  [-1, 1].forEach((side) => {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(8.2, 14, 12), goldMat);
    pauldron.scale.set(1.1, 0.72, 1.1);
    pauldron.position.set(side * 23.5, 17.5, 2);
    torsoGroup.add(pauldron);

    const stabilizer = new THREE.Mesh(new THREE.BoxGeometry(10, 19, 3.6), crimsonMat);
    stabilizer.position.set(side * 12, 14, -19.5);
    stabilizer.rotation.set(-0.28, side * 0.24, -side * 0.25);
    const thrusterStrip = new THREE.Mesh(new THREE.BoxGeometry(4.5, 12, 1.8), arcGlowMat);
    thrusterStrip.position.set(side * 12.2, 14, -21.2);
    thrusterStrip.rotation.copy(stabilizer.rotation);
    torsoGroup.add(stabilizer, thrusterStrip);
  });

  return { headGroup, torsoGroup, arcMesh, arcRing };
}

function createSantaClausParts(
  topPos: THREE.Vector3,
  eyePos: THREE.Vector3
): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  leftSockGroup: THREE.Group;
  rightSockGroup: THREE.Group;
  elfDuckGroup: THREE.Group;
} {
  const santaRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.45,
    metalness: 0.08,
  });
  const furWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.9,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
    metalness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.82,
  });
  const sackMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    roughness: 0.72,
    metalness: 0.05,
  });
  const giftGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.4,
    metalness: 0.15,
  });
  const giftBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.4,
    metalness: 0.15,
  });

  // 1. Đầu: Mũ Ông Già Noel chóp bông + Râu & Ria mép trắng bồng bềnh
  const headGroup = new THREE.Group();

  const hatGroup = new THREE.Group();
  hatGroup.position.set(topPos.x, topPos.y - 1, topPos.z);
  const furBrim = new THREE.Mesh(new THREE.TorusGeometry(21, 5.2, 10, 26), furWhiteMat);
  furBrim.rotation.x = Math.PI / 2;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(20, 34, 20), santaRedMat);
  hatCone.position.set(-2, 15, -1);
  hatCone.rotation.z = 0.24;
  hatCone.rotation.x = -0.18;
  const hatTip = new THREE.Mesh(new THREE.ConeGeometry(7.2, 16, 14), santaRedMat);
  hatTip.position.set(-10.5, 28, -5);
  hatTip.rotation.z = 1.05;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(6.2, 14, 12), furWhiteMat);
  pom.position.set(-17, 29, -6.5);
  hatGroup.add(furBrim, hatCone, hatTip, pom);
  headGroup.add(hatGroup);

  // Râu dài gọn dưới cằm (không che mỏ vịt)
  const beardGroup = new THREE.Group();
  beardGroup.position.set(eyePos.x, eyePos.y - 29.5, eyePos.z + 9.5);
  const beardPuffs: Array<[number, number, number, number]> = [
    [0, -2, 0, 8.2],
    [-7.5, -1, -1.0, 5.6],
    [7.5, -1, -1.0, 5.6],
    [-5.2, -9.5, 0.2, 6.4],
    [5.2, -9.5, 0.2, 6.4],
    [0, -14.5, 0.8, 7.2],
    [0, -21, 1.2, 4.8],
  ];
  for (const [bx, by, bz, br] of beardPuffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(br, 12, 10), furWhiteMat);
    puff.position.set(bx, by, bz);
    beardGroup.add(puff);
  }
  headGroup.add(beardGroup);

  // 2. Thân: Áo viền lông trắng, thắt lưng vàng & Túi quà Giáng Sinh thật to
  const torsoGroup = new THREE.Group();
  const frontFurStrip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 17.5, 4.2), furWhiteMat);
  frontFurStrip.position.set(0, 9.5, 16.8);
  const coatBelt = new THREE.Mesh(new THREE.BoxGeometry(47.2, 4.5, 34.4), leatherMat);
  coatBelt.position.set(0, 3.2, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(10.5, 7.2, 2.6), goldMat);
  buckle.position.set(0, 3.2, 17.6);
  torsoGroup.add(frontFurStrip, coatBelt, buckle);

  const sackGroup = new THREE.Group();
  sackGroup.position.set(38, 18, -3);
  sackGroup.rotation.set(0.14, -0.25, -0.18);
  const sackBody = new THREE.Mesh(new THREE.SphereGeometry(24, 18, 16), sackMat);
  sackBody.scale.set(1.06, 1.32, 0.98);
  const sackNeck = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 11.5, 10, 14), sackMat);
  sackNeck.position.y = 28;
  const sackRibbon = new THREE.Mesh(new THREE.TorusGeometry(9.8, 2.2, 10, 20), goldMat);
  sackRibbon.rotation.x = Math.PI / 2;
  sackRibbon.position.y = 25.5;
  const miniGift1 = new THREE.Mesh(new THREE.BoxGeometry(13, 13, 13), giftGreenMat);
  miniGift1.position.set(-5.5, 35, 3.5);
  miniGift1.rotation.set(0.2, 0.35, 0.15);
  const miniGift2 = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 12), giftBlueMat);
  miniGift2.position.set(6.5, 34, -2.5);
  miniGift2.rotation.set(-0.2, -0.3, -0.2);
  const miniGift3 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.5, 10.5), goldMat);
  miniGift3.position.set(0, 39, -5.5);
  miniGift3.rotation.set(0.18, 0.22, -0.25);
  const giftBow1 = new THREE.Mesh(new THREE.BoxGeometry(14, 2.6, 2.6), goldMat);
  giftBow1.position.copy(miniGift1.position);
  giftBow1.position.y += 6.6;
  const giftBow2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 13), goldMat);
  giftBow2.position.copy(miniGift2.position);
  giftBow2.position.y += 6.1;
  sackGroup.add(sackBody, sackNeck, sackRibbon, miniGift1, miniGift2, miniGift3, giftBow1, giftBow2);
  torsoGroup.add(sackGroup);

  // 3. Tất đỏ viền lông trắng đeo ở cả 2 bàn chân vịt
  const buildRedSock = () => {
    const sock = new THREE.Group();
    const sockFoot = new THREE.Mesh(new THREE.BoxGeometry(19.6, 10.6, 26.8), santaRedMat);
    sockFoot.position.set(0, -4.6, 2.2);
    const sockAnkle = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.4, 12.5, 14), santaRedMat);
    sockAnkle.position.set(0, 4.5, 0);
    const sockFur = new THREE.Mesh(new THREE.TorusGeometry(9.2, 3.0, 10, 20), furWhiteMat);
    sockFur.rotation.x = Math.PI / 2;
    sockFur.position.set(0, 10.5, 0);
    const jingleBell = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 10), goldMat);
    jingleBell.position.set(0, 9.8, 10.8);
    sock.add(sockFoot, sockAnkle, sockFur, jingleBell);
    return sock;
  };
  const leftSockGroup = buildRedSock();
  const rightSockGroup = buildRedSock();

  // 4. Vịt Xanh Lá Cây Nhỏ (Elf Duck thay cho người lùn) đi bên cạnh Ông Già Noel
  const elfDuckGroup = new THREE.Group();
  const elfGreenMat = new THREE.MeshPhongMaterial({ color: 0x16a34a, shininess: 40 });
  const elfLightGreenMat = new THREE.MeshPhongMaterial({ color: 0x4ade80, shininess: 35 });
  const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });
  const elfEyeGlint = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const elfBody = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 22), elfGreenMat);
  elfBody.position.set(0, 16, 0);
  const elfHead = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 22), elfLightGreenMat);
  elfHead.position.set(0, 36, 2);
  const elfBeak = new THREE.Mesh(new THREE.BoxGeometry(24, 5.5, 13), santaRedMat);
  elfBeak.position.set(0, 31, 16);
  const elfEye = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 3.2, 16), goldMat);
  elfEye.rotation.x = Math.PI / 2;
  elfEye.position.set(-2, 40, 13);
  const elfLens = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 10), eyeDarkMat);
  elfLens.position.set(-2, 40, 14.5);
  const elfGlint = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), elfEyeGlint);
  elfGlint.position.set(-3, 41.2, 17.2);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.5, 13, 15), elfGreenMat);
    wing.position.set(side * 17, 17, 0);
    wing.rotation.z = side * 0.2;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(9.5, 6.5, 14), santaRedMat);
    foot.position.set(side * 7.5, 3.5, 3);
    elfDuckGroup.add(wing, foot);
  });
  // Mũ Elf xanh viền đỏ gắn chuông vàng trên đầu vịt xanh nhỏ
  const elfHatRim = new THREE.Mesh(new THREE.TorusGeometry(13.5, 2.8, 8, 20), santaRedMat);
  elfHatRim.rotation.x = Math.PI / 2;
  elfHatRim.position.set(0, 47.5, 2);
  const elfHatCone = new THREE.Mesh(new THREE.ConeGeometry(12.5, 24, 16), elfGreenMat);
  elfHatCone.position.set(1.5, 58, 1);
  elfHatCone.rotation.z = -0.28;
  const elfBell = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 10), goldMat);
  elfBell.position.set(5.5, 69, 1);
  elfDuckGroup.add(
    elfBody,
    elfHead,
    elfBeak,
    elfEye,
    elfLens,
    elfGlint,
    elfHatRim,
    elfHatCone,
    elfBell
  );
  elfDuckGroup.position.set(-56, 0, 10);
  elfDuckGroup.scale.setScalar(0.58);

  return { headGroup, torsoGroup, leftSockGroup, rightSockGroup, elfDuckGroup };
}

/** Gắn trang phục / phụ kiện đồng nhất cho các bản sao MicroDuck đa vũ trụ */
export function buildCostumeAttachmentsForClone(
  variant: 'captain_america' | 'thor' | 'spiderman' | 'ironman' | 'cyber' | 'king' | 'wizard',
  headNode: THREE.Object3D,
  torsoNode: THREE.Object3D
) {
  const topPos = new THREE.Vector3(0, 39, -3);
  const eyePos = new THREE.Vector3(0, 18.5, 9.5);
  if (variant === 'captain_america') {
    const cap = createCaptainAmericaParts(eyePos);
    headNode.add(cap.headGroup);
    torsoNode.add(cap.torsoGroup);
  } else if (variant === 'thor') {
    const thor = createThorParts(topPos);
    headNode.add(thor.headGroup);
    torsoNode.add(thor.torsoGroup);
  } else if (variant === 'spiderman') {
    const spidey = createSpiderManParts(eyePos);
    headNode.add(spidey.headGroup);
    torsoNode.add(spidey.torsoGroup);
  } else if (variant === 'ironman') {
    const im = createIronManParts(eyePos);
    headNode.add(im.headGroup);
    torsoNode.add(im.torsoGroup);
  } else if (variant === 'cyber') {
    const visor = new THREE.Group();
    visor.position.set(0, 18.5, 9.5);
    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(44, 10, 3.6),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.88,
      })
    );
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(46, 2.4, 4.4),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 })
    );
    bar.position.y = 5.4;
    visor.add(lens, bar);
    headNode.add(visor);
  } else if (variant === 'king') {
    const crown = new THREE.Group();
    crown.position.set(topPos.x, topPos.y + 2, topPos.z);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.78,
    });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(16, 14, 7, 20), goldMat);
    band.position.y = 3.5;
    crown.add(band);
    const spikeGeo = new THREE.ConeGeometry(3.2, 10, 8);
    const gemGeo = new THREE.SphereGeometry(1.9, 8, 8);
    const gemMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(Math.cos(a) * 14.2, 11.2, Math.sin(a) * 14.2);
      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.set(Math.cos(a) * 16.0, 4.2, Math.sin(a) * 16.0);
      crown.add(spike, gem);
    }
    headNode.add(crown);
  } else if (variant === 'wizard') {
    const hat = new THREE.Group();
    hat.position.set(topPos.x, topPos.y + 1, topPos.z);
    const wizMat = new THREE.MeshStandardMaterial({
      color: 0x6d28d9,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.25,
      roughness: 0.45,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 2.2, 24), wizMat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(16.6, 17.4, 4.2, 20), trimMat);
    band.position.y = 3.0;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(16.5, 34, 20), wizMat);
    cone.position.y = 19;
    cone.rotation.z = -0.15;
    hat.add(brim, band, cone);
    headNode.add(hat);
  }
}

function buildAccessoryMeshes(_unusedPrimary?: AccessoryType) {
  disposeAccessoryGroup();
  const headType = appState.activeHeadAccessory;
  const backType = appState.activeBackAccessory;
  const feetType = appState.activeFeetAccessory;
  const weaponType = appState.activeWeaponAccessory;
  const costumeType = appState.activeCostume;
  if (
    headType === 'none' &&
    backType === 'none' &&
    feetType === 'none' &&
    weaponType === 'none' &&
    costumeType === 'none'
  ) {
    return;
  }

  let parentNode: THREE.Object3D | null = null;
  let topPos = new THREE.Vector3(0, 39, -3);
  let eyePos = new THREE.Vector3(0, 18.5, 9.5);
  let earOffsetX = 31;
  let earY = 20;
  let earZ = -4;
  let overallScale = 1.0;

  if (appState.currentVrm) {
    const headBone = appState.currentVrm.humanoid?.getNormalizedBoneNode('head');
    if (!headBone) return;
    parentNode = headBone;
    overallScale = 0.0055;
    topPos = new THREE.Vector3(0, 42, 0);
    eyePos = new THREE.Vector3(0, 18, 22);
    earOffsetX = 24;
    earY = 20;
    earZ = 0;
  } else if (rigHead) {
    parentNode = rigHead;
    if (appState.builtinModelType === 'microduck') {
      topPos = new THREE.Vector3(0, 39, -3);
      eyePos = new THREE.Vector3(0, 18.5, 9.5);
      earOffsetX = 31;
      earY = 20;
      earZ = -4;
      overallScale = 1.0;
    } else if (appState.builtinModelType === 'orion') {
      topPos = new THREE.Vector3(0, 26, -8);
      eyePos = new THREE.Vector3(0, -4, 16);
      earOffsetX = 24;
      earY = 18;
      earZ = -8;
      overallScale = 0.78;
    } else if (appState.builtinModelType === 'jumper') {
      topPos = new THREE.Vector3(0, 24, 0);
      eyePos = new THREE.Vector3(0, 8, 36);
      earOffsetX = 28;
      earY = 18;
      earZ = 0;
      overallScale = 0.85;
    } else {
      topPos = new THREE.Vector3(0, 47, 0);
      eyePos = new THREE.Vector3(0, 23, 24);
      earOffsetX = 25;
      earY = 23;
      earZ = 0;
      overallScale = 0.9;
    }
  }

  if (!parentNode) return;

  const torsoParent = appState.currentVrm
    ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
      appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
    : rigTorso;

  const group = new THREE.Group();
  group.scale.setScalar(overallScale);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.78,
  });

  // 1. SLOT ĐẦU (Head Accessory — độc lập với Lưng & Chân!)
  const type = headType;
  if (type === 'bamboo_copter') {
    const bc = createBambooCopterParts(topPos);
    if (typeof parentNode.userData.rotorBaseY === 'number') {
      bc.headGroup.position.y = parentNode.userData.rotorBaseY;
    }
    group.add(bc.headGroup);
    bambooCopterBladeGroup = bc.blades;
    bambooCopterLowerBladeGroup = bc.lowerBlades;
    bambooCopterBlurDisc = bc.blurDisc;
  } else if (type === 'crown') {
    const crown = new THREE.Group();
    crown.position.copy(topPos);
    crown.position.y += 2;

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 14, 7, 24, 1, false),
      goldMat
    );
    band.position.y = 3.5;
    crown.add(band);

    const gemMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const spikeGeo = new THREE.ConeGeometry(3.2, 10, 8);
    const gemGeo = new THREE.SphereGeometry(1.9, 10, 10);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sx = Math.cos(a) * 14.2;
      const sz = Math.sin(a) * 14.2;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(sx, 11.2, sz);
      crown.add(spike);

      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.set(Math.cos(a) * 16.0, 4.2, Math.sin(a) * 16.0);
      crown.add(gem);
    }

    group.add(crown);
  } else if (type === 'cyber_visor') {
    const visor = new THREE.Group();
    visor.position.copy(eyePos);

    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.7,
      roughness: 0.1,
      metalness: 0.6,
      transparent: true,
      opacity: 0.86,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.7,
    });
    const accentMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

    const shield = new THREE.Mesh(new THREE.BoxGeometry(44, 10, 3.6), lensMat);
    visor.add(shield);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(46, 2.4, 4.2), frameMat);
    topBar.position.y = 5.4;
    visor.add(topBar);

    const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(45, 1.4, 4.5), accentMat);
    neonStrip.position.y = 5.4;
    visor.add(neonStrip);

    [-22.5, 22.5].forEach((sx) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 18), frameMat);
      arm.position.set(sx, 2, -8);
      visor.add(arm);
    });

    group.add(visor);
  } else if (type === 'headset') {
    const headset = new THREE.Group();

    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.55,
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.7,
      metalness: 0.15,
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const archRadius = Math.max(24, earOffsetX + 1);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(archRadius, 2.8, 10, 28, Math.PI),
      bandMat
    );
    arch.position.set(0, earY + 1, earZ);
    headset.add(arch);

    [-1, 1].forEach((side) => {
      const cup = new THREE.Group();
      cup.position.set(side * earOffsetX, earY, earZ);

      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(10, 10, 6, 18),
        bandMat
      );
      shell.rotation.z = Math.PI / 2;
      cup.add(shell);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(9.2, 9.2, 2.5, 18),
        cushionMat
      );
      pad.rotation.z = Math.PI / 2;
      pad.position.x = -side * 2.5;
      cup.add(pad);

      const ledRing = new THREE.Mesh(
        new THREE.TorusGeometry(7.2, 1.2, 8, 20),
        ledMat
      );
      ledRing.rotation.y = Math.PI / 2;
      ledRing.position.x = side * 3.1;
      cup.add(ledRing);

      headset.add(cup);
    });

    const micArm = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 16, 8), bandMat);
    micArm.position.set(-earOffsetX + 2, earY - 6, earZ + 8);
    micArm.rotation.x = Math.PI * 0.35;
    micArm.rotation.z = -0.35;
    headset.add(micArm);

    const micTip = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 10), ledMat);
    micTip.position.set(-earOffsetX + 6, earY - 9, earZ + 15);
    headset.add(micTip);

    group.add(headset);
  } else if (type === 'halo') {
    const halo = new THREE.Group();
    haloBaseY = topPos.y + 14;
    halo.position.set(topPos.x, haloBaseY, topPos.z);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(18, 2.1, 12, 32), haloMat);
    ring.rotation.x = Math.PI / 2;
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(15.5, 1.0, 8, 28), innerMat);
    glowRing.rotation.x = Math.PI / 2;
    halo.add(ring, glowRing);

    haloGroup = halo;
    group.add(halo);
  } else if (type === 'sun_hat_glasses') {
    // 1. Nón rơm rộng vành đi nắng + đai ruy-băng đỏ
    const hatGroup = new THREE.Group();
    hatGroup.position.copy(topPos);
    const strawMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.65,
      metalness: 0.05,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.4,
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(34, 36, 2.2, 28), strawMat);
    const crownDome = new THREE.Mesh(new THREE.CylinderGeometry(15, 19, 13, 24), strawMat);
    crownDome.position.y = 7;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(18.6, 19.2, 3.6, 24), ribbonMat);
    ribbon.position.y = 2.6;
    hatGroup.add(brim, crownDome, ribbon);
    group.add(hatGroup);

    // 2. Kính râm đen thời trang
    const glasses = new THREE.Group();
    glasses.position.copy(eyePos);
    const darkLensMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.12,
      metalness: 0.8,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.25,
      metalness: 0.7,
    });
    const armMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.7,
    });
    const leftLens = new THREE.Mesh(new THREE.BoxGeometry(19, 10, 3.2), darkLensMat);
    leftLens.position.x = -12;
    const rightLens = new THREE.Mesh(new THREE.BoxGeometry(19, 10, 3.2), darkLensMat);
    rightLens.position.x = 12;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 3.4), rimMat);
    bridge.position.y = 4.2;
    glasses.add(leftLens, rightLens, bridge);
    [-22.5, 22.5].forEach((sx) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 18), armMat);
      arm.position.set(sx, 2, -8);
      glasses.add(arm);
    });
    group.add(glasses);
  } else if (type === 'rain_umbrella') {
    // Dù Cứu Hộ Hàng Không 12 Múi chuẩn vật lý mô phỏng từ physics_core_3d (radius_m = 0.58m, 12 dây Kevlar)
    const chute = createPhysicsCoreParachuteParts(topPos);
    chute.visible = false;
    umbrellaGroup = chute;
    group.add(chute);
  } else if (type === 'winter_beanie') {
    // Mũ len mùa đông đỏ + viền trắng + quả bông đỉnh
    const beanie = new THREE.Group();
    beanie.position.copy(topPos);
    const knitRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.85,
    });
    const woolWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(19, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      knitRedMat
    );
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(19.2, 4.2, 10, 24), woolWhiteMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 1.5;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 12), woolWhiteMat);
    pom.position.y = 22.5;
    beanie.add(dome, cuff, pom);
    group.add(beanie);
  }

  // 2. SLOT BỘ TRANG PHỤC (Costume — có thể phối cùng Cánh Nhỏ, Tên Lửa & Vũ Khí!)
  if (costumeType === 'captain_america') {
    const cap = createCaptainAmericaParts(eyePos, weaponType === 'weapon_cap_shield');
    group.add(cap.headGroup);
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(cap.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
    }
  } else if (costumeType === 'thor') {
    const thor = createThorParts(topPos, weaponType === 'weapon_mjolnir');
    group.add(thor.headGroup);
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(thor.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
      thorCapeMesh = thor.capeMesh;
      thorMjolnirGroup = thor.mjolnirGroup;
      thorLightningRings = thor.lightningRings;
    }
  } else if (costumeType === 'spiderman') {
    const spidey = createSpiderManParts(eyePos, weaponType === 'weapon_web_shooter');
    group.add(spidey.headGroup);
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(spidey.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
    }
  } else if (costumeType === 'ironman') {
    const im = createIronManParts(eyePos);
    group.add(im.headGroup);
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(im.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
      ironManArcMesh = im.arcMesh;
      ironManArcRing = im.arcRing;
    }
  } else if (costumeType === 'santa_claus') {
    const santa = createSantaClausParts(topPos, eyePos);
    group.add(santa.headGroup);
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(santa.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
    }

    // Gắn tất đỏ lên cả 2 chân vịt
    const leftFootParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('leftFoot')
      : duckNodes.feet[0] || rigLeftShin;
    const rightFootParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('rightFoot')
      : duckNodes.feet[1] || rigRightShin;
    if (leftFootParent) {
      const sockWrapL = new THREE.Group();
      sockWrapL.scale.setScalar(appState.currentVrm ? overallScale : 1.0);
      sockWrapL.add(santa.leftSockGroup);
      leftFootParent.add(sockWrapL);
      extraAccessoryGroups.push(sockWrapL);
    }
    if (rightFootParent) {
      const sockWrapR = new THREE.Group();
      sockWrapR.scale.setScalar(appState.currentVrm ? overallScale : 1.0);
      sockWrapR.add(santa.rightSockGroup);
      rightFootParent.add(sockWrapR);
      extraAccessoryGroups.push(sockWrapR);
    }

    // Gắn Vịt Xanh Nhỏ (Elf Duck) đứng nhảy bên cạnh Ông Già Noel
    const companionParent = appState.currentVrm
      ? torsoParent || parentNode
      : rigRoot || torsoParent || parentNode;
    if (companionParent) {
      const elfHolder = new THREE.Group();
      if (appState.currentVrm) {
        elfHolder.scale.setScalar(overallScale);
        santa.elfDuckGroup.position.set(-70, -85, 22);
      }
      elfHolder.add(santa.elfDuckGroup);
      companionParent.add(elfHolder);
      extraAccessoryGroups.push(elfHolder);
      santaElfDuckGroup = santa.elfDuckGroup;
      santaElfBaseY = santa.elfDuckGroup.position.y;
    }
  }

  // 3. SLOT LƯNG (Back Accessory — Cánh Robot Cam hoặc Tên Lửa Đẩy Lưng Phản Lực!)
  if (backType === 'mini_wings' && torsoParent) {
    const wings = createMiniWingsParts();
    const bGrp = new THREE.Group();
    bGrp.scale.setScalar(overallScale);
    bGrp.add(wings.torsoGroup);
    torsoParent.add(bGrp);
    backAccessoryGroup = bGrp;
    miniWingLeftGroup = wings.leftWing;
    miniWingRightGroup = wings.rightWing;
    miniWingLeftOuterGroup = wings.leftOuter;
    miniWingRightOuterGroup = wings.rightOuter;
    miniWingLedMat = wings.ledMat;
    miniWingShellMat = wings.shellMat;
    miniWingAccentMat = wings.accentMat;
  } else if (backType === 'back_jetpack' && torsoParent) {
    const jp = createBackJetpackParts();
    if (torsoParent.userData.packOffset instanceof THREE.Vector3) {
      jp.torsoGroup.position.copy(torsoParent.userData.packOffset);
    }
    const bGrp = new THREE.Group();
    bGrp.scale.setScalar(overallScale);
    bGrp.add(jp.torsoGroup);
    torsoParent.add(bGrp);
    backAccessoryGroup = bGrp;
    backJetpackRefs = {
      leftPod: jp.leftPod,
      rightPod: jp.rightPod,
      flames: jp.flames,
      ledMat: jp.ledMat,
      shellMat: jp.shellMat,
      accentMat: jp.accentMat,
      tiltProgress: 0,
    };
  }

  // 4. SLOT CHÂN (Feet Accessory — Tên Lửa Phản Lực Iron Man gắn trực tiếp 2 bàn chân MuJoCo!)
  if (feetType === 'boot_thrusters') {
    const leftFootParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('leftFoot')
      : duckNodes.feet[0] || rigLeftShin;
    const rightFootParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('rightFoot')
      : duckNodes.feet[1] || rigRightShin;
    const footScale = appState.currentVrm ? overallScale : 1.0;

    if (leftFootParent) {
      const leftThruster = createBootThrusterFootPart('left', leftFootParent.userData.outsideX === 1 ? 1 : -1);
      const wrapL = new THREE.Group();
      wrapL.scale.setScalar(footScale);
      wrapL.add(leftThruster.footGroup);
      leftFootParent.add(wrapL);
      extraAccessoryGroups.push(wrapL);
      bootThrusterFlameGroups.push({
        outerFlame: leftThruster.outerFlame,
        innerFlame: leftThruster.innerFlame,
        coreRingMat: leftThruster.coreRingMat,
      });
    }
    if (rightFootParent) {
      const rightThruster = createBootThrusterFootPart('right', rightFootParent.userData.outsideX === -1 ? -1 : 1);
      const wrapR = new THREE.Group();
      wrapR.scale.setScalar(footScale);
      wrapR.add(rightThruster.footGroup);
      rightFootParent.add(wrapR);
      extraAccessoryGroups.push(wrapR);
      bootThrusterFlameGroups.push({
        outerFlame: rightThruster.outerFlame,
        innerFlame: rightThruster.innerFlame,
        coreRingMat: rightThruster.coreRingMat,
      });
    }
  }

  // 5. SLOT VŨ KHÍ (Weapon Accessory — 7 vũ khí 3D độc lập phối song song với mọi slot!)
  if (weaponType !== 'none' && torsoParent) {
    const built = createStandaloneWeaponPart(weaponType);
    if (built) {
      const wGrp = new THREE.Group();
      wGrp.scale.setScalar(overallScale);
      wGrp.add(built.root);
      torsoParent.add(wGrp);
      weaponAccessoryGroup = wGrp;
      weaponAnimRef = {
        kind: weaponType,
        pivot: built.pivot,
        basePos: built.basePos,
        baseRot: built.baseRot,
        beamMeshes: built.beamMeshes,
        spinRings: built.spinRings,
        pulseMeshes: built.pulseMeshes,
      };
    }
  }

  if (group.children.length > 0) {
    parentNode.add(group);
    accessoryGroup = group;
  }
}

export function triggerWeaponAction3D(announce = true): void {
  const kind = appState.activeWeaponAccessory;
  if (kind === 'none') return;
  weaponActionDuration = kind === 'weapon_thanos_gauntlet' ? 1.15 : 0.85;
  weaponActionTimer = weaponActionDuration;

  const px = appState.posX || window.innerWidth * 0.5;
  const py = (appState.posY || window.innerHeight * 0.7) - 96 * appState.modelScale;

  if (kind === 'weapon_thanos_gauntlet') {
    const stoneColors = [0xc084fc, 0x38bdf8, 0xf87171, 0xfb923c, 0x4ade80, 0xfef08a];
    stoneColors.forEach((c) => spawnParticles(px, py, 5, c));
    if (announce) speak('[VŨ KHÍ] Búng tay Găng Vô Cực Thanos — 6 Viên Đá bùng sáng!');
  } else if (kind === 'weapon_mjolnir') {
    spawnParticles(px, py, 18, 0x38bdf8);
    spawnParticles(px, py, 8, 0xe0f2fe);
    if (announce) speak('[VŨ KHÍ] Triệu hồi Sấm Sét Búa Thần Mjolnir!');
  } else if (kind === 'weapon_ironman_gauntlet') {
    spawnParticles(px, py, 18, 0x38bdf8);
    spawnParticles(px, py, 8, 0xfacc15);
    if (announce) speak('[VŨ KHÍ] Phóng tia Repulsor Găng Tay Iron Man Mark 85!');
  } else if (kind === 'weapon_cap_shield') {
    spawnParticles(px, py, 10, 0xef4444);
    spawnParticles(px, py, 10, 0x3b82f6);
    spawnParticles(px, py, 6, 0xf8fafc);
    if (announce) speak('[VŨ KHÍ] Xoay Khiên Vibranium Captain America!');
  } else if (kind === 'weapon_web_shooter') {
    spawnParticles(px, py, 16, 0xf8fafc);
    if (announce) speak('[VŨ KHÍ] Phóng đôi tia tơ nhện!');
  } else if (kind === 'weapon_sword') {
    spawnParticles(px, py, 18, 0x22d3ee);
    if (announce) speak('[VŨ KHÍ] Chém Kiếm Năng Lượng Cyber!');
  }
}

function syncSummaryAccessory(persist = true) {
  const primary: AccessoryType =
    appState.activeCostume !== 'none'
      ? appState.activeCostume
      : appState.activeWeaponAccessory !== 'none'
        ? appState.activeWeaponAccessory
        : appState.activeFeetAccessory !== 'none'
          ? appState.activeFeetAccessory
          : appState.activeBackAccessory !== 'none'
            ? appState.activeBackAccessory
            : appState.activeHeadAccessory;
  appState.activeAccessory = primary;
  if (!persist) return;
  try {
    localStorage.setItem(ACCESSORY_STORAGE_KEY, primary);
    localStorage.setItem(
      ACCESSORY_SLOTS_STORAGE_KEY,
      JSON.stringify({
        head: appState.activeHeadAccessory,
        back: appState.activeBackAccessory,
        feet: appState.activeFeetAccessory,
        weapon: appState.activeWeaponAccessory,
        costume: appState.activeCostume,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function syncSummaryAccessoryAndPersist() {
  syncSummaryAccessory(true);
}

/** Đọc đúng vũ khí người dùng đang cấu hình lưu trong Tủ Phụ Kiện (không bị ghi đè bởi vũ khí tạm khi chiến đấu). */
export function getSavedWeaponAccessorySetting(): AccessoryType {
  try {
    const raw = localStorage.getItem(ACCESSORY_SLOTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<'weapon', string>>;
      const rawW = parsed.weapon === 'weapon_blaster' ? 'weapon_ironman_gauntlet' : parsed.weapon;
      if (
        typeof rawW === 'string' &&
        rawW !== 'none' &&
        ACCESSORY_LIST.includes(rawW as AccessoryType) &&
        getAccessoryCatalogItem(rawW as AccessoryType).slot === 'weapon'
      ) {
        return rawW as AccessoryType;
      }
      return 'none';
    }
  } catch {
    // ignore
  }
  return 'none';
}

/** Khôi phục slot vũ khí về đúng cài đặt phụ kiện của người dùng (biến mất nếu chưa chọn đeo vũ khí). */
export function restoreSavedWeaponAccessory(announce = false): void {
  const savedWeapon = getSavedWeaponAccessorySetting();
  if (appState.activeWeaponAccessory === savedWeapon) return;
  if (savedWeapon === 'none') {
    clearAccessorySlot3D('weapon', announce, false);
  } else {
    equipAccessory3D(savedWeapon, announce, false);
  }
}

export function isAccessoryEquipped(type: AccessoryType): boolean {
  if (type === 'none') {
    return (
      appState.activeHeadAccessory === 'none' &&
      appState.activeBackAccessory === 'none' &&
      appState.activeFeetAccessory === 'none' &&
      appState.activeWeaponAccessory === 'none' &&
      appState.activeCostume === 'none'
    );
  }
  return (
    appState.activeHeadAccessory === type ||
    appState.activeBackAccessory === type ||
    appState.activeFeetAccessory === type ||
    appState.activeWeaponAccessory === type ||
    appState.activeCostume === type
  );
}

export function getActiveAccessorySlots() {
  return {
    head: appState.activeHeadAccessory,
    back: appState.activeBackAccessory,
    feet: appState.activeFeetAccessory,
    weapon: appState.activeWeaponAccessory,
    costume: appState.activeCostume,
    rollers: appState.microduckRollersMode,
  };
}

export function clearAccessorySlot3D(
  slot: 'head' | 'back' | 'feet' | 'weapon' | 'costume' | 'all',
  announce = true,
  persist = true
) {
  const hadCostume = appState.activeCostume !== 'none';
  if (slot === 'all') {
    appState.activeHeadAccessory = 'none';
    appState.activeBackAccessory = 'none';
    appState.activeFeetAccessory = 'none';
    appState.activeWeaponAccessory = 'none';
    appState.activeCostume = 'none';
  } else if (slot === 'head') {
    appState.activeHeadAccessory = 'none';
  } else if (slot === 'back') {
    appState.activeBackAccessory = 'none';
  } else if (slot === 'feet') {
    appState.activeFeetAccessory = 'none';
  } else if (slot === 'weapon') {
    appState.activeWeaponAccessory = 'none';
  } else if (slot === 'costume') {
    appState.activeCostume = 'none';
  }

  syncSummaryAccessory(persist);

  const defaultColors = getAccessoryCatalogItem('none');
  if (
    (slot === 'all' || slot === 'costume') &&
    hadCostume &&
    defaultColors.duckBodyColor &&
    defaultColors.duckAccentColor &&
    costumeColorSyncCb &&
    (appState.duckBodyColor !== defaultColors.duckBodyColor ||
      appState.duckAccentColor !== defaultColors.duckAccentColor)
  ) {
    costumeColorSyncCb(defaultColors.duckBodyColor, defaultColors.duckAccentColor);
  } else {
    buildAccessoryMeshes();
  }

  if (announce) {
    const slotMsg =
      slot === 'head'
        ? '[3D SLOT] Đã tháo phụ kiện trên đầu!'
        : slot === 'back'
          ? '[3D SLOT] Đã tháo phụ kiện sau lưng!'
          : slot === 'feet'
            ? '[3D SLOT] Đã tháo tên lửa gắn chân!'
            : slot === 'weapon'
              ? '[3D VŨ KHÍ] Đã cất vũ khí 3D!'
              : slot === 'costume'
                ? '[3D COSTUME] Đã tháo bộ trang phục siêu anh hùng!'
                : '[3D COSTUME] Đã tháo toàn bộ trang phục, vũ khí & phụ kiện 3D!';
    speak(slotMsg);
  }

  window.dispatchEvent(
    new CustomEvent('duck-accessory-changed', {
      detail: { type: appState.activeAccessory, slot, announce },
    })
  );
}

export function toggleAccessorySlot3D(type: AccessoryType, announce = true): AccessoryType {
  if (type === 'none') {
    clearAccessorySlot3D('all', announce);
    return 'none';
  }
  const meta = getAccessoryCatalogItem(type);
  if (meta.slot === 'head' && appState.activeHeadAccessory === type) {
    clearAccessorySlot3D('head', announce);
    return appState.activeAccessory;
  }
  if (meta.slot === 'back' && appState.activeBackAccessory === type) {
    clearAccessorySlot3D('back', announce);
    return appState.activeAccessory;
  }
  if (meta.slot === 'feet' && appState.activeFeetAccessory === type) {
    clearAccessorySlot3D('feet', announce);
    return appState.activeAccessory;
  }
  if (meta.slot === 'weapon' && appState.activeWeaponAccessory === type) {
    clearAccessorySlot3D('weapon', announce);
    return appState.activeAccessory;
  }
  if (meta.slot === 'costume' && appState.activeCostume === type) {
    clearAccessorySlot3D('costume', announce);
    return appState.activeAccessory;
  }
  return equipAccessory3D(type, announce);
}

export function equipAccessory3D(
  type: AccessoryType | 'random' | 'cycle',
  announce = true,
  persist = true
): AccessoryType {
  let target: AccessoryType = 'none';

  if (type === 'cycle') {
    const idx = ACCESSORY_LIST.indexOf(appState.activeAccessory);
    target = ACCESSORY_LIST[(idx + 1) % ACCESSORY_LIST.length];
  } else if (type === 'random') {
    // Không tự ý ghi đè trang phục Siêu Anh Hùng khi vịt đang tự dạo chơi
    if (appState.activeCostume !== 'none') {
      return appState.activeCostume;
    }
    const choices = ACCESSORY_CATALOG.filter(
      (item) => item.slot === 'head' && item.id !== appState.activeHeadAccessory
    ).map((item) => item.id);
    target = choices[Math.floor(Math.random() * choices.length)] || 'crown';
  } else {
    target = ACCESSORY_LIST.includes(type) ? type : 'none';
  }

  if (target === 'none') {
    clearAccessorySlot3D('all', announce, persist);
    return 'none';
  }

  const meta = getAccessoryCatalogItem(target);
  const hadCostume = appState.activeCostume !== 'none';

  if (meta.slot === 'head') {
    appState.activeHeadAccessory = target;
    // Nếu đang mặc đồ siêu anh hùng che kín mặt thì gỡ bộ đồ nhưng vẫn GIỮ NGUYÊN phụ kiện lưng (Cánh Nhỏ)
    if (hadCostume) {
      appState.activeCostume = 'none';
    }
  } else if (meta.slot === 'back') {
    // Slot lưng hoàn toàn độc lập với Đầu, Bộ đồ và Chân!
    appState.activeBackAccessory = target;
  } else if (meta.slot === 'feet') {
    // Slot chân (Tên Lửa Iron Man): tự tháo bánh xe Patin nếu đang bật để không chồng khớp bàn chân
    appState.activeFeetAccessory = target;
    if (appState.microduckRollersMode) {
      window.dispatchEvent(new CustomEvent('duck-disable-rollers-for-thrusters'));
    }
  } else if (meta.slot === 'weapon') {
    // Slot vũ khí hoàn toàn độc lập với Đầu, Lưng, Chân và Bộ trang phục!
    appState.activeWeaponAccessory = target;
  } else if (meta.slot === 'costume') {
    appState.activeCostume = target;
    // Gỡ mũ/kính trên đầu tránh đè vào mặt nạ siêu anh hùng, nhưng vẫn GIỮ NGUYÊN Cánh Nhỏ sau lưng
    appState.activeHeadAccessory = 'none';
  }

  if (persist) {
    syncSummaryAccessoryAndPersist();
  } else {
    syncSummaryAccessory(false);
  }

  // Nếu đổi bộ trang phục (hoặc vừa rời bộ trang phục về màu mặc định), đồng bộ màu thân vịt TRƯỚC khi gắn phụ kiện
  const targetColors =
    meta.slot === 'costume'
      ? meta
      : hadCostume && meta.slot === 'head'
        ? getAccessoryCatalogItem('none')
        : null;

  if (
    targetColors?.duckBodyColor &&
    targetColors?.duckAccentColor &&
    costumeColorSyncCb &&
    (appState.duckBodyColor !== targetColors.duckBodyColor ||
      appState.duckAccentColor !== targetColors.duckAccentColor)
  ) {
    costumeColorSyncCb(targetColors.duckBodyColor, targetColors.duckAccentColor);
  } else {
    buildAccessoryMeshes();
  }

  if (appState.posX > 0 && appState.posY > 0) {
    spawnParticles(appState.posX, appState.posY - 120 * appState.modelScale, 12, meta.particleColor);
  }

  if (appState.getAirGlideAccessory() !== null) {
    // Nếu đang bung dù thì thu dù ngay và chuyển sang vỗ cánh nhỏ / quay chong chóng tre!
    showParachute(false);
  }

  if (announce) {
    const slotTag =
      meta.slot === 'weapon'
        ? '[3D VŨ KHÍ]'
        : meta.slot === 'feet'
          ? '[3D CHÂN]'
          : meta.slot === 'back'
            ? '[3D LƯNG]'
            : meta.slot === 'head'
              ? '[3D ĐẦU]'
              : '[3D COSTUME]';
    speak(`${slotTag} Đã đeo: ${ACCESSORY_LABELS[target]}!`);
  }

  window.dispatchEvent(
    new CustomEvent('duck-accessory-changed', {
      detail: { type: target, slot: meta.slot, announce },
    })
  );
  return target;
}

export function restoreSavedAccessory3D() {
  try {
    const slotsRaw = localStorage.getItem(ACCESSORY_SLOTS_STORAGE_KEY);
    if (slotsRaw) {
      const parsed = JSON.parse(slotsRaw) as Partial<{
        head: AccessoryType;
        back: AccessoryType;
        feet: AccessoryType;
        weapon: AccessoryType;
        costume: AccessoryType;
      }>;
      if ((parsed.head as string) === 'propeller') {
        appState.activeHeadAccessory = 'bamboo_copter';
      } else if (parsed.head && ACCESSORY_LIST.includes(parsed.head)) {
        appState.activeHeadAccessory = parsed.head;
      }
      if (parsed.back && ACCESSORY_LIST.includes(parsed.back)) {
        appState.activeBackAccessory = parsed.back;
      }
      if (parsed.feet && ACCESSORY_LIST.includes(parsed.feet)) {
        appState.activeFeetAccessory = parsed.feet;
      }
      if ((parsed.weapon as string) === 'weapon_blaster') {
        appState.activeWeaponAccessory = 'weapon_ironman_gauntlet';
      } else if (parsed.weapon && ACCESSORY_LIST.includes(parsed.weapon)) {
        appState.activeWeaponAccessory = parsed.weapon;
      }
      if (parsed.costume && ACCESSORY_LIST.includes(parsed.costume)) {
        appState.activeCostume = parsed.costume;
      }
    } else {
      const saved = localStorage.getItem(ACCESSORY_STORAGE_KEY) as AccessoryType | null;
      if (saved && ACCESSORY_LIST.includes(saved) && saved !== 'none') {
        const meta = getAccessoryCatalogItem(saved);
        if (meta.slot === 'head') appState.activeHeadAccessory = saved;
        else if (meta.slot === 'back') appState.activeBackAccessory = saved;
        else if (meta.slot === 'feet') appState.activeFeetAccessory = saved;
        else if (meta.slot === 'weapon') appState.activeWeaponAccessory = saved;
        else if (meta.slot === 'costume') appState.activeCostume = saved;
      }
    }

    syncSummaryAccessoryAndPersist();

    if (appState.activeCostume !== 'none') {
      const meta = getAccessoryCatalogItem(appState.activeCostume);
      if (
        meta.duckBodyColor &&
        meta.duckAccentColor &&
        costumeColorSyncCb &&
        (appState.duckBodyColor !== meta.duckBodyColor ||
          appState.duckAccentColor !== meta.duckAccentColor)
      ) {
        costumeColorSyncCb(meta.duckBodyColor, meta.duckAccentColor);
        return;
      }
    }
    buildAccessoryMeshes();
  } catch {
    // ignore
  }
}

export function reattachActiveAccessory() {
  if (
    appState.activeHeadAccessory !== 'none' ||
    appState.activeBackAccessory !== 'none' ||
    appState.activeFeetAccessory !== 'none' ||
    appState.activeWeaponAccessory !== 'none' ||
    appState.activeCostume !== 'none'
  ) {
    buildAccessoryMeshes();
  } else {
    disposeAccessoryGroup();
  }
}

export function cloneActiveHeadAccessoryForPortrait(): THREE.Group | null {
  if (!accessoryGroup) return null;
  if (appState.activeHeadAccessory === 'none' && appState.activeCostume === 'none') return null;
  return accessoryGroup.clone(true);
}

export function updateAccessoryAnimation(elapsed: number, delta: number) {
  if (
    !accessoryGroup &&
    !torsoAccessoryGroup &&
    !backAccessoryGroup &&
    !weaponAccessoryGroup &&
    bootThrusterFlameGroups.length === 0
  ) {
    return;
  }

  const st = appState.state;
  const isAirborneFlight =
    st === 'PARACHUTING' ||
    st === 'FLYING_ROCKET' ||
    st === 'JUMPING' ||
    st === 'FALLING';
  const isActiveGround = st === 'WALKING' || st === 'DANCING';

  const physTuning = getAccessoryPhysicsTuning();
  const liveDyn = getLiveAccessoryDynamics();
  const windSample = sampleScreenWeatherWind(isAirborneFlight ? 0.8 : 0.35);

  if (umbrellaGroup) {
    // Dù Cứu Hộ 12 Múi chuẩn physics_core_3d: bung căng phồng liên tục 0 -> 1 theo liveDyn.parachuteDeployFrac (KHÔNG bật đột ngột!)
    const targetDeploy =
      st === 'PARACHUTING'
        ? Math.max(0.18, liveDyn.parachuteDeployFrac)
        : st === 'FALLING' && !appState.throwLandingPending
          ? Math.max(0.12, liveDyn.parachuteDeployFrac)
          : 0;
    const retracting = targetDeploy === 0;
    parachuteDeployProgress += (targetDeploy - parachuteDeployProgress) *
      -Math.expm1(-delta * (retracting ? 24 : 12));
    umbrellaGroup.visible = !retracting || parachuteDeployProgress > 0.015;
    const rScale = Math.max(0.45, Math.min(1.85, physTuning.parachuteRadiusM / 0.58));
    const breath = 1.0 + 0.022 * Math.sin(elapsed * 4.5) * parachuteDeployProgress;
    const inflateXZ = (0.22 + 0.78 * Math.pow(parachuteDeployProgress, 0.85)) * rScale * breath;
    const inflateY = (0.36 + 0.64 * Math.min(1, parachuteDeployProgress * 1.35)) * rScale;
    const fold = retracting ? Math.min(1, parachuteDeployProgress * 3) : 1;
    umbrellaGroup.scale.set(inflateXZ * fold, inflateY * fold, inflateXZ * fold);

    const windTiltZ =
      st === 'PARACHUTING'
        ? liveDyn.parachuteCanopyBankRad
        : Math.max(-0.34, Math.min(0.34, -windSample.windVxMps * 0.055));
    const swayAmp = st === 'PARACHUTING' ? 0.032 : isActiveGround ? 0.04 : 0.02;
    const swaySpeed = st === 'PARACHUTING' ? 2.4 : 2.0;
    umbrellaGroup.rotation.z = windTiltZ + Math.sin(elapsed * swaySpeed) * swayAmp;
    umbrellaGroup.rotation.x =
      (st === 'PARACHUTING' ? liveDyn.parachuteCanopyPitchRad : 0) +
      Math.cos(elapsed * (swaySpeed * 0.82)) * (swayAmp * 0.65);
  }
  if (bambooCopterBladeGroup) {
    const rpm = appState.throwLandingPending ? 0 : liveDyn.copterRpm;
    const spinSpeed = rpm * Math.PI / 30;
    bambooCopterBladeGroup.rotation.y += delta * spinSpeed;
    // Tỷ lệ bán kính cánh quạt thực từ physics_core_3d (rotor_radius_m = 0.145m -> sải cánh chuẩn vật lý!)
    const rotorVisScale = Math.max(0.85, Math.min(3.5, physTuning.copterRotorRadiusM / 0.045));
    bambooCopterBladeGroup.scale.set(rotorVisScale, 1.0, rotorVisScale);
    if (bambooCopterLowerBladeGroup) {
      // Tầng dưới quay ngược chiều (coaxial counter-rotating) triệt mô-men phản lực Yaw!
      bambooCopterLowerBladeGroup.rotation.y -= delta * spinSpeed;
      bambooCopterLowerBladeGroup.scale.set(rotorVisScale, 1.0, rotorVisScale);
    }
    if (bambooCopterBlurDisc) {
      const mat = bambooCopterBlurDisc.material as THREE.MeshBasicMaterial;
      const targetOpacity = rpm > 1200 ? Math.min(0.55, 0.55 * rpm / physTuning.copterMaxRpm) : 0;
      mat.opacity += (targetOpacity - mat.opacity) * -Math.expm1(-delta * 10);
    }
  }
  if (haloGroup) {
    haloGroup.position.y = haloBaseY + Math.sin(elapsed * 4.0) * 2.2;
    haloGroup.rotation.z = Math.sin(elapsed * 1.8) * 0.08;
  }
  if (thorCapeMesh) {
    thorCapeMesh.rotation.x = 0.22 + Math.sin(elapsed * 4.2) * 0.1;
    thorCapeMesh.rotation.z = Math.sin(elapsed * 2.8) * 0.06;
  }
  if (thorMjolnirGroup) {
    thorMjolnirGroup.position.y = 22 + Math.sin(elapsed * 4.6) * 3.5;
    thorMjolnirGroup.rotation.z = -0.35 + Math.sin(elapsed * 3.2) * 0.09;
  }
  if (thorLightningRings.length === 2) {
    thorLightningRings[0].rotation.z = elapsed * 5.2;
    thorLightningRings[0].rotation.y = elapsed * 3.6;
    thorLightningRings[1].rotation.x = Math.PI / 2 + elapsed * 4.4;
    thorLightningRings[1].rotation.z = -elapsed * 5.8;
  }
  if (ironManArcMesh) {
    const pulse = 0.92 + Math.sin(elapsed * 6.5) * 0.14;
    ironManArcMesh.scale.set(pulse, pulse, 1);
  }
  if (ironManArcRing) {
    ironManArcRing.rotation.z = elapsed * 2.8;
    const ringPulse = 0.95 + Math.cos(elapsed * 6.5) * 0.1;
    ironManArcRing.scale.setScalar(ringPulse);
  }
  if (santaElfDuckGroup) {
    santaElfDuckGroup.position.y = santaElfBaseY + Math.abs(Math.sin(elapsed * 5.2)) * 11;
    santaElfDuckGroup.rotation.z = Math.sin(elapsed * 5.2) * 0.11;
    santaElfDuckGroup.rotation.y = Math.sin(elapsed * 2.1) * 0.25;
  }
  if (miniWingLeftGroup && miniWingRightGroup) {
    // Tự đồng bộ màu vỏ trắng & màu cam bàn chân cho cánh BDX nếu người dùng vừa đổi skin MicroDuck
    if (miniWingShellMat && appState.duckBodyColor && appState.duckBodyColor !== lastMiniWingBodyHex) {
      lastMiniWingBodyHex = appState.duckBodyColor;
      miniWingShellMat.color.set(appState.duckBodyColor);
    }
    if (miniWingAccentMat && appState.duckAccentColor && appState.duckAccentColor !== lastMiniWingAccentHex) {
      lastMiniWingAccentHex = appState.duckAccentColor;
      miniWingAccentMat.color.set(appState.duckAccentColor);
    }

    // Cánh BDX ôm sát 2 bên sườn thân vịt (trục cánh hướng dọc -Y khi đứng, xòe ngang ra ngoài ±1.35 rad khi bay hoặc chạy đà patin!)
    const groundWingDeploy = appState.drive.wingLoad > 0.15 ? Math.min(0.92, appState.drive.wingLoad) : 0;
    const targetDeploy = appState.throwLandingPending ? 0 :
      st === 'PARACHUTING' || st === 'FLYING_ROCKET'
        ? 1.0
        : isAirborneFlight
          ? 0.78
          : groundWingDeploy;
    miniWingDeployProgress += (targetDeploy - miniWingDeployProgress) * -Math.expm1(-delta * 9.5);

    // Đốt cánh mở rộng đúng tỷ lệ sải cánh vật lý physics_core_3d (`area_each_m2 = 0.026`, `chord = 0.090m` -> span = 0.289m!)
    // Khi đứng trên sàn: gấp gọn ôm sườn BDX (~1.0x); khi bung bay/chạy đà patin: xòe to chuẩn kích thước khí động học!
    const physSpanEachM = Math.max(0.1, physTuning.wingAreaEachM2 / 0.09);
    const deployedSpanMult = Math.max(1.25, Math.min(3.4, physSpanEachM / 0.115));
    const curWingLenScale = 1.0 + miniWingDeployProgress * (deployedSpanMult - 1.0);
    const curWingChordScale = 1.0 + miniWingDeployProgress * Math.min(0.85, (deployedSpanMult - 1.0) * 0.42);
    miniWingLeftGroup.scale.set(1.0, curWingLenScale, curWingChordScale);
    miniWingRightGroup.scale.set(1.0, curWingLenScale, curWingChordScale);

    if (miniWingLeftOuterGroup && miniWingRightOuterGroup) {
      const extY = -6.2 - miniWingDeployProgress * 3.2;
      const extScaleY = 0.85 + miniWingDeployProgress * 0.35;
      miniWingLeftOuterGroup.position.y = extY;
      miniWingRightOuterGroup.position.y = extY;
      miniWingLeftOuterGroup.scale.set(1.0, extScaleY, 0.96 + miniWingDeployProgress * 0.16);
      miniWingRightOuterGroup.scale.set(1.0, extScaleY, 0.96 + miniWingDeployProgress * 0.16);
    }

    if (!appState.throwLandingPending && (st === 'PARACHUTING' || groundWingDeploy > 0.15)) {
      // Trình tự Euler 'ZXY' (Ry trước -> Rx -> Rz):
      // - Ry (trục dọc sải cánh): xoay góc đón gió / feathering thật (ngửa mép trước khi nhấc lên, phẳng khi đập xuống)
      // - Rx: quét nhẹ cánh về sau đối xứng 2 bên như cánh chim/ornithopter
      // - Rz: khớp vai vỗ lên/xuống chuẩn ngang (64° đập xuống .. 116° nhấc lên, không đập ngược vào đầu!)
      const { phase, wingLoad } = appState.drive;
      const flap = Math.sin(phase); // -1 = đáy nhịp đập xuống, +1 = đỉnh nhịp nhấc lên
      const upstrokeVel = Math.cos(phase); // >0 = đang nhấc cánh lên, <0 = đang đập cánh xuống đẩy khí
      const activeAmp = Math.min(1, Math.max(0, wingLoad));

      const spanDeg = 10 + miniWingDeployProgress * (82 + flap * 26 * activeAmp);
      const span = THREE.MathUtils.degToRad(spanDeg);
      // Feathering theo vận tốc nhịp (lệch pha 90° so với vị trí): đập xuống phẳng (-0.10 rad), nhấc lên lật nghiêng cắt gió (+0.36 rad)
      const pitchUpRad = (upstrokeVel > 0 ? upstrokeVel * 0.36 : upstrokeVel * 0.10) * activeAmp * miniWingDeployProgress;
      const sweepBackRad = (0.08 + 0.08 * miniWingDeployProgress) - flap * 0.05 * activeAmp;

      miniWingLeftGroup.rotation.order = 'ZXY';
      miniWingRightGroup.rotation.order = 'ZXY';
      miniWingLeftGroup.rotation.set(sweepBackRad, pitchUpRad, -span);
      miniWingRightGroup.rotation.set(sweepBackRad, -pitchUpRad, span);

      if (miniWingLeftOuterGroup && miniWingRightOuterGroup) {
        // Đốt cánh ngoài gập XUỐNG (ngược dấu vai!) khi nhấc cánh lên (upstroke) và duỗi THẲNG (0 rad) khi đập xuống!
        const foldWrist = (1 - miniWingDeployProgress) * 0.28 + liveDyn.wingOuterFoldRad;
        miniWingLeftOuterGroup.rotation.z = foldWrist;
        miniWingRightOuterGroup.rotation.z = -foldWrist;
      }
      if (miniWingLedMat) {
        miniWingLedMat.color.setHex(upstrokeVel < 0 ? 0x7dd3fc : 0x38bdf8);
      }
    } else if (isAirborneFlight && !appState.throwLandingPending) {
      const airPhase = elapsed * 2 * Math.PI * 4.6;
      const flap = Math.sin(airPhase);
      const upstrokeVel = Math.cos(airPhase);
      const span = THREE.MathUtils.degToRad(86 + flap * 24);
      const pitchUpRad = upstrokeVel > 0 ? upstrokeVel * 0.32 : upstrokeVel * 0.08;
      miniWingLeftGroup.rotation.order = 'ZXY';
      miniWingRightGroup.rotation.order = 'ZXY';
      miniWingLeftGroup.rotation.set(0.14, pitchUpRad, -span);
      miniWingRightGroup.rotation.set(0.14, -pitchUpRad, span);
      if (miniWingLeftOuterGroup && miniWingRightOuterGroup) {
        const foldWrist = Math.max(0, upstrokeVel) * 0.42;
        miniWingLeftOuterGroup.rotation.z = foldWrist;
        miniWingRightOuterGroup.rotation.z = -foldWrist;
      }
      if (miniWingLedMat) miniWingLedMat.color.setHex(0x38bdf8);
    } else if (isActiveGround) {
      // Khi đi bộ/nhảy: vẫy hai cánh vịt sang hai bên hông cực dễ thương
      const flap = Math.sin(elapsed * 10.5);
      miniWingLeftGroup.rotation.order = 'XYZ';
      miniWingRightGroup.rotation.order = 'XYZ';
      miniWingLeftGroup.rotation.z = -(0.22 + Math.abs(flap) * 0.24);
      miniWingRightGroup.rotation.z = 0.22 + Math.abs(flap) * 0.24;
      miniWingLeftGroup.rotation.y = 0;
      miniWingRightGroup.rotation.y = 0;
      miniWingLeftGroup.rotation.x = -0.06 + flap * 0.1;
      miniWingRightGroup.rotation.x = -0.06 - flap * 0.1;
      if (miniWingLeftOuterGroup && miniWingRightOuterGroup) {
        miniWingLeftOuterGroup.rotation.z = 0.1;
        miniWingRightOuterGroup.rotation.z = -0.1;
      }
      if (miniWingLedMat) miniWingLedMat.color.setHex(0x0ea5e9);
    } else {
      // Tư thế đứng nghỉ: ôm xuôi sát 2 bên sườn thân vịt như cánh BDX chuẩn gốc!
      const breathe = Math.sin(elapsed * 2.6);
      miniWingLeftGroup.rotation.order = 'XYZ';
      miniWingRightGroup.rotation.order = 'XYZ';
      miniWingLeftGroup.rotation.z = -(0.08 + breathe * 0.03);
      miniWingRightGroup.rotation.z = 0.08 + breathe * 0.03;
      miniWingLeftGroup.rotation.y = 0;
      miniWingRightGroup.rotation.y = 0;
      miniWingLeftGroup.rotation.x = -0.08;
      miniWingRightGroup.rotation.x = -0.08;
      if (miniWingLeftOuterGroup && miniWingRightOuterGroup) {
        miniWingLeftOuterGroup.rotation.z = 0.12;
        miniWingRightOuterGroup.rotation.z = -0.12;
      }
      if (miniWingLedMat) miniWingLedMat.color.setHex(0x0284c7);
    }
  }

  // Hoạt ảnh loa phụt & luồng lửa phản lực cho Tên Lửa Đẩy Lưng ('back_jetpack')
  if (backJetpackRefs) {
    const jp = backJetpackRefs;
    if (appState.duckBodyColor && appState.duckBodyColor !== lastBackJetpackBodyHex) {
      lastBackJetpackBodyHex = appState.duckBodyColor;
      jp.shellMat.color.set(appState.duckBodyColor);
    }
    if (appState.duckAccentColor && appState.duckAccentColor !== lastBackJetpackAccentHex) {
      lastBackJetpackAccentHex = appState.duckAccentColor;
      jp.accentMat.color.set(appState.duckAccentColor);
      jp.accentMat.emissive.set(appState.duckAccentColor);
    }

    const thrustLevel =
      appState.drive.pack > 0.05
        ? appState.drive.pack
        : st === 'FLYING_ROCKET'
          ? appState.thrusterThrottle
          : 0;
    const exhaust = st === 'PARACHUTING'
      ? Math.max(liveDyn.thrusterThrottles[2], liveDyn.thrusterThrottles[3]) : thrustLevel;
    const targetTilt =
      thrustLevel > 0.06
        ? Math.min(1, Math.max(0.52, appState.drive.pitch / 0.85))
        : st === 'FLYING_ROCKET'
          ? 0.72
          : 0.0;
    jp.tiltProgress += (targetTilt - jp.tiltProgress) * -Math.expm1(-delta * 10);

    // Gập nghiêng 2 ống tên lửa ra sau khi đánh lửa để phụt đẩy ngang/chéo chuẩn vật lý!
    const podPitch = st === 'PARACHUTING' && appState.hasBootThrusters()
      ? PACK_TILT : 0.12 + jp.tiltProgress * 0.88;
    const microShake = Math.sin(elapsed * 52.0) * 0.025 * Math.min(1, exhaust);
    jp.leftPod.rotation.x = podPitch + microShake;
    jp.rightPod.rotation.x = podPitch - microShake;

    const flkA = 0.85 + Math.sin(elapsed * 62.0) * 0.2 + Math.cos(elapsed * 39.0) * 0.1;
    const flkB = 0.85 + Math.cos(elapsed * 68.0) * 0.2 + Math.sin(elapsed * 43.0) * 0.1;
    const active = exhaust > 0.06;

    jp.flames.forEach((f, idx) => {
      const flk = idx === 0 ? flkA : flkB;
      // Ga vi sai 2 ống lưng [backL, backR] từ bộ trộn PID Attitude của physics_core_3d!
      const nozzleTh =
        st === 'PARACHUTING'
          ? liveDyn.thrusterThrottles[idx === 0 ? 2 : 3] * 1.2
          : thrustLevel;
      const nozzleActive = nozzleTh > 0.06;
      f.outerFlame.visible = nozzleActive;
      f.innerFlame.visible = nozzleActive;
      if (nozzleActive) {
        const lenScale = nozzleTh * flk;
        const radScale = 0.84 + nozzleTh * 0.24;
        f.outerFlame.scale.set(radScale, lenScale, radScale);
        f.innerFlame.scale.set(radScale * 0.88, lenScale * 0.9, radScale * 0.88);
        const outerMat = f.outerFlame.material as THREE.MeshBasicMaterial;
        outerMat.color.setHex(0xf97316).lerp((f.innerFlame.material as THREE.MeshBasicMaterial).color, Math.min(0.65, nozzleTh * flk * 0.45));
      }
    });
    jp.ledMat.color.setHex(active ? 0xfbbf24 : isActiveGround ? 0x38bdf8 : 0x0284c7);
  }

  // Hoạt ảnh luồng plasma động cho Tên Lửa Phản Lực 2 Bên Chân — ga vi sai từng chân [bootL, bootR] từ PID!
  if (bootThrusterFlameGroups.length > 0) {
    const thrustLevel = st === 'PARACHUTING' ? appState.drive.boots
      : st === 'FLYING_ROCKET' ? appState.thrusterThrottle
      : 0;

    const flickerA = 0.86 + Math.sin(elapsed * 58.0) * 0.18 + Math.cos(elapsed * 37.0) * 0.1;
    const flickerB = 0.86 + Math.cos(elapsed * 64.0) * 0.18 + Math.sin(elapsed * 41.0) * 0.1;

    bootThrusterFlameGroups.forEach((f, idx) => {
      const flk = idx === 0 ? flickerA : flickerB;
      const nozzleTh =
        st === 'PARACHUTING'
          ? liveDyn.thrusterThrottles[idx === 0 ? 0 : 1] * 1.25
          : thrustLevel;
      const active = nozzleTh > 0.05;
      f.outerFlame.visible = active;
      f.innerFlame.visible = active;
      if (active) {
        const lenScale = nozzleTh * flk;
        const radScale = 0.82 + nozzleTh * 0.22;
        f.outerFlame.scale.set(radScale, lenScale, radScale);
        f.innerFlame.scale.set(radScale * 0.9, lenScale * 0.92, radScale * 0.9);
        const outerMat = f.outerFlame.material as THREE.MeshBasicMaterial;
        outerMat.color.setHex(
          st === 'FLYING_ROCKET' ? (flk > 0.98 ? 0x7dd3fc : 0x38bdf8) : 0x38bdf8
        );
        f.coreRingMat.color.setHex(0xe0f2fe);
      } else {
        f.coreRingMat.color.setHex(isActiveGround ? 0x38bdf8 : 0x0284c7);
      }
    });
  }

  // Hoạt ảnh động & hiệu ứng thử chiêu cho 7 Vũ Khí 3D độc lập
  if (weaponAnimRef) {
    const w = weaponAnimRef;
    if (weaponActionTimer > 0) {
      weaponActionTimer = Math.max(0, weaponActionTimer - delta);
    }
    const acting = weaponActionTimer > 0;
    const actNorm = acting ? 1 - weaponActionTimer / Math.max(0.01, weaponActionDuration) : 0;
    const actPulse = acting ? Math.sin(actNorm * Math.PI) : 0;

    // Nhịp lơ lửng tự nhiên + đồng bộ trạng thái di chuyển
    const bobAmp = isActiveGround ? 2.8 : 1.8;
    const bobSpeed = isActiveGround ? 6.5 : 3.2;
    const bob = Math.sin(elapsed * bobSpeed) * bobAmp;

    w.pivot.position.copy(w.basePos);
    w.pivot.rotation.copy(w.baseRot);
    w.pivot.position.y += bob;

    // Xoay vòng năng lượng (Sét Mjolnir, Repulsor Iron Man, Vòng Vô Cực Thanos)
    if (w.spinRings.length > 0) {
      const sp = acting ? 14.0 : 4.2;
      w.spinRings.forEach((ring, i) => {
        if (w.kind === 'weapon_mjolnir') {
          if (i === 0) {
            ring.rotation.z = elapsed * sp;
            ring.rotation.y = elapsed * (sp * 0.72);
          } else {
            ring.rotation.x = Math.PI / 2 + elapsed * (sp * 0.85);
            ring.rotation.z = -elapsed * (sp * 1.15);
          }
        } else {
          ring.rotation.z = elapsed * sp;
          const sc = 1 + actPulse * 0.45 + Math.sin(elapsed * 6.0) * 0.08;
          ring.scale.setScalar(sc);
        }
      });
    }

    // Nhịp sáng cho đá vô cực / lõi plasma / nòng súng
    w.pulseMeshes.forEach((m, i) => {
      const sc = 0.92 + Math.sin(elapsed * 6.2 + i * 0.9) * 0.14 + actPulse * 0.35;
      m.scale.setScalar(sc);
    });

    // Hiển thị tia/hiệu ứng khi bấm Thử Vũ Khí
    w.beamMeshes.forEach((b) => {
      b.visible = acting;
      if (acting) {
        if (w.kind === 'weapon_ironman_gauntlet' || w.kind === 'weapon_web_shooter') {
          b.scale.set(0.85 + actPulse * 0.45, 0.25 + actPulse * 1.05, 0.85 + actPulse * 0.45);
        } else if (w.kind === 'weapon_cap_shield' || w.kind === 'weapon_thanos_gauntlet' || w.kind === 'weapon_mjolnir') {
          b.scale.setScalar(0.65 + actPulse * 0.85);
        }
      }
    });

    // Chuyển động đặc trưng theo từng loại vũ khí
    if (w.kind === 'weapon_sword') {
      w.pivot.rotation.z += Math.sin(elapsed * 3.0) * 0.07;
      if (acting) {
        w.pivot.rotation.x += Math.sin(actNorm * Math.PI * 1.4) * 1.45;
        w.pivot.rotation.z -= actPulse * 0.65;
        w.pivot.position.z += actPulse * 9.0;
      }
    } else if (w.kind === 'weapon_web_shooter') {
      if (acting) {
        w.pivot.position.z += actPulse * 3.0;
      }
    } else if (w.kind === 'weapon_mjolnir') {
      w.pivot.rotation.z += Math.sin(elapsed * 3.2) * 0.09;
      if (acting) {
        w.pivot.position.y += actPulse * 12.0;
        w.pivot.rotation.x += Math.sin(actNorm * Math.PI * 1.35) * 1.35;
      }
    } else if (w.kind === 'weapon_cap_shield') {
      w.pivot.rotation.y += Math.sin(elapsed * 2.4) * 0.06;
      if (acting) {
        w.pivot.position.z += actPulse * 14.0;
        w.pivot.rotation.z += actNorm * Math.PI * 4.0;
      }
    } else if (w.kind === 'weapon_ironman_gauntlet') {
      if (acting) {
        w.pivot.position.z += actPulse * 6.5;
        w.pivot.rotation.x -= actPulse * 0.14;
      }
    } else if (w.kind === 'weapon_thanos_gauntlet') {
      w.pivot.rotation.y += Math.sin(elapsed * 2.1) * 0.08;
      if (acting) {
        w.pivot.position.y += actPulse * 10.5;
        w.pivot.position.z += actPulse * 6.0;
        w.pivot.rotation.z -= actPulse * 0.25;
      }
    }
  }
}

