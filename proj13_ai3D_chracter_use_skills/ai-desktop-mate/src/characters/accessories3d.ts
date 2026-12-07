import * as THREE from 'three';
import { appState } from '../core/state';
import type { AccessoryType, AutoBehaviorKey, FaceExpression } from '../core/types';
import { spawnParticles } from '../core/particles';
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

export type AccessoryCategory = 'costume' | 'accessory' | 'none';

export interface AccessoryCatalogItem {
  id: AccessoryType;
  category: AccessoryCategory;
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
    label: 'Ông Già Noel (Mũ, Râu, Tất Đỏ, Túi Quà & Vịt Xanh)',
    shortLabel: 'Ông Già Noel',
    tag: 'Noel',
    duckBodyColor: '#dc2626',
    duckAccentColor: '#f8fafc',
    particleColor: 0xef4444,
  },
  {
    id: 'crown',
    category: 'accessory',
    label: 'Vương Miện Hoàng Gia',
    shortLabel: 'Vương Miện',
    particleColor: 0xfacc15,
  },
  {
    id: 'cyber_visor',
    category: 'accessory',
    label: 'Kính Mát Cyber Neon',
    shortLabel: 'Cyber Visor',
    particleColor: 0x22d3ee,
  },
  {
    id: 'headset',
    category: 'accessory',
    label: 'Tai Nghe Gaming LED',
    shortLabel: 'Tai Nghe LED',
    particleColor: 0x38bdf8,
  },
  {
    id: 'propeller',
    category: 'accessory',
    label: 'Mũ Chong Chóng Tre',
    shortLabel: 'Chong Chóng',
    particleColor: 0x34d399,
  },
  {
    id: 'halo',
    category: 'accessory',
    label: 'Vòng Hào Quang Thiên Thần',
    shortLabel: 'Hào Quang',
    particleColor: 0xfde047,
  },
  {
    id: 'sun_hat_glasses',
    category: 'accessory',
    label: 'Nón Rơm Đi Nắng & Kính Râm',
    shortLabel: 'Nón Rơm & Kính',
    particleColor: 0xfbbf24,
  },
  {
    id: 'rain_umbrella',
    category: 'accessory',
    label: 'Ô Dù Che Mưa 3D',
    shortLabel: 'Ô Dù 3D',
    particleColor: 0x0ea5e9,
  },
  {
    id: 'winter_beanie',
    category: 'accessory',
    label: 'Mũ Len Mùa Đông Ấm Áp',
    shortLabel: 'Mũ Len',
    particleColor: 0xf87171,
  },
  {
    id: 'none',
    category: 'none',
    label: 'Vịt Nguyên Bản (Tháo Trang Phục)',
    shortLabel: 'Tháo Phụ Kiện',
    tag: 'Mặc định',
    duckBodyColor: '#f4f4f6',
    duckAccentColor: '#f97316',
    particleColor: 0xfacc15,
  },
];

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
let propellerBladeGroup: THREE.Group | null = null;
let haloGroup: THREE.Group | null = null;
let thorCapeMesh: THREE.Mesh | null = null;
let thorMjolnirGroup: THREE.Group | null = null;
let thorLightningRings: THREE.Mesh[] = [];
let ironManArcMesh: THREE.Mesh | null = null;
let ironManArcRing: THREE.Mesh | null = null;
let santaElfDuckGroup: THREE.Group | null = null;
let santaElfBaseY = 0;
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
  for (const g of extraAccessoryGroups) {
    disposeTree(g);
  }
  extraAccessoryGroups = [];
  accessoryGroup = null;
  torsoAccessoryGroup = null;
  propellerBladeGroup = null;
  haloGroup = null;
  thorCapeMesh = null;
  thorMjolnirGroup = null;
  thorLightningRings = [];
  ironManArcMesh = null;
  ironManArcRing = null;
  santaElfDuckGroup = null;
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

function createCaptainAmericaParts(eyePos: THREE.Vector3): {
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

  torsoGroup.add(shieldGroup, chestPlate, starBadge, stripeL, stripeM, stripeR, belt);
  return { headGroup, torsoGroup };
}

function createThorParts(topPos: THREE.Vector3): {
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  capeMesh: THREE.Mesh;
  mjolnirGroup: THREE.Group;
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
  torsoGroup.add(mjolnirGroup);

  return {
    headGroup,
    torsoGroup,
    capeMesh,
    mjolnirGroup,
    lightningRings: [lRing1, lRing2],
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

function createSpiderManParts(eyePos: THREE.Vector3): {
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

  return { headGroup, torsoGroup };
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

function buildAccessoryMeshes(type: AccessoryType) {
  disposeAccessoryGroup();
  if (type === 'none') return;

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

  const group = new THREE.Group();
  group.scale.setScalar(overallScale);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.78,
  });

  if (type === 'crown') {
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
  } else if (type === 'propeller') {
    const hat = new THREE.Group();
    hat.position.copy(topPos);

    const capMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.45,
      metalness: 0.15,
    });
    const brimMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.45,
      metalness: 0.15,
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(17, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      capMat
    );
    hat.add(dome);

    const buttonPin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 7, 10),
      goldMat
    );
    buttonPin.position.y = 18.5;
    hat.add(buttonPin);

    const blades = new THREE.Group();
    blades.position.y = 21.8;
    const bladeGeo = new THREE.BoxGeometry(28, 1.2, 4.2);
    const blade1 = new THREE.Mesh(bladeGeo, brimMat);
    const blade2 = new THREE.Mesh(bladeGeo, goldMat);
    blade2.rotation.y = Math.PI / 2;
    blades.add(blade1, blade2);

    propellerBladeGroup = blades;
    hat.add(blades);
    group.add(hat);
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
    // Ô/Dù che mưa 3D vòm xanh dương - viền vàng trên đầu vịt
    const umb = new THREE.Group();
    umb.position.set(topPos.x + 8, topPos.y + 28, topPos.z);
    umb.rotation.z = -0.14;
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.4,
    });
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.75,
      roughness: 0.25,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(38, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
      canopyMat
    );
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(37.5, 1.5, 8, 28), trimMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 4.5;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(2.5, 8, 10), trimMat);
    tip.position.y = 40;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 48, 10), shaftMat);
    shaft.position.y = 14;
    const hookHandle = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 1.4, 8, 16, Math.PI),
      trimMat
    );
    hookHandle.position.set(-4.2, -10, 0);
    hookHandle.rotation.z = Math.PI;
    umb.add(dome, rimRing, tip, shaft, hookHandle);
    group.add(umb);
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
  } else if (type === 'captain_america') {
    const cap = createCaptainAmericaParts(eyePos);
    group.add(cap.headGroup);
    const torsoParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
        appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
      : rigTorso;
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(cap.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
    }
  } else if (type === 'thor') {
    const thor = createThorParts(topPos);
    group.add(thor.headGroup);
    const torsoParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
        appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
      : rigTorso;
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
  } else if (type === 'spiderman') {
    const spidey = createSpiderManParts(eyePos);
    group.add(spidey.headGroup);
    const torsoParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
        appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
      : rigTorso;
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(spidey.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
    }
  } else if (type === 'ironman') {
    const im = createIronManParts(eyePos);
    group.add(im.headGroup);
    const torsoParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
        appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
      : rigTorso;
    if (torsoParent) {
      const tGrp = new THREE.Group();
      tGrp.scale.setScalar(overallScale);
      tGrp.add(im.torsoGroup);
      torsoParent.add(tGrp);
      torsoAccessoryGroup = tGrp;
      ironManArcMesh = im.arcMesh;
      ironManArcRing = im.arcRing;
    }
  } else if (type === 'santa_claus') {
    const santa = createSantaClausParts(topPos, eyePos);
    group.add(santa.headGroup);
    const torsoParent = appState.currentVrm
      ? appState.currentVrm.humanoid?.getNormalizedBoneNode('chest') ||
        appState.currentVrm.humanoid?.getNormalizedBoneNode('spine')
      : rigTorso;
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

  parentNode.add(group);
  accessoryGroup = group;
}

export function equipAccessory3D(
  type: AccessoryType | 'random' | 'cycle',
  announce = true
): AccessoryType {
  let target: AccessoryType = 'none';

  if (type === 'cycle') {
    const idx = ACCESSORY_LIST.indexOf(appState.activeAccessory);
    target = ACCESSORY_LIST[(idx + 1) % ACCESSORY_LIST.length];
  } else if (type === 'random') {
    const curItem = getAccessoryCatalogItem(appState.activeAccessory);
    // Không tự ý ghi đè trang phục Siêu Anh Hùng khi vịt đang tự dạo chơi
    if (curItem.category === 'costume') {
      return appState.activeAccessory;
    }
    const choices = ACCESSORY_CATALOG.filter(
      (item) => item.category === 'accessory' && item.id !== appState.activeAccessory
    ).map((item) => item.id);
    target = choices[Math.floor(Math.random() * choices.length)] || 'crown';
  } else {
    target = ACCESSORY_LIST.includes(type) ? type : 'none';
  }

  const meta = getAccessoryCatalogItem(target);
  appState.activeAccessory = target;
  try {
    localStorage.setItem(ACCESSORY_STORAGE_KEY, target);
  } catch {
    // ignore storage quota errors
  }

  // Nếu là trang phục (hoặc tháo trang phục về mặc định), đồng bộ màu thân vịt TRƯỚC khi gắn phụ kiện
  // để createMicroDuckCharacter() -> reattachActiveAccessory() giữ nguyên đầy đủ khiên/búa/mặt nạ/áo choàng.
  if (
    meta.duckBodyColor &&
    meta.duckAccentColor &&
    costumeColorSyncCb &&
    (appState.duckBodyColor !== meta.duckBodyColor ||
      appState.duckAccentColor !== meta.duckAccentColor)
  ) {
    costumeColorSyncCb(meta.duckBodyColor, meta.duckAccentColor);
  } else {
    buildAccessoryMeshes(target);
  }

  if (appState.posX > 0 && appState.posY > 0) {
    spawnParticles(appState.posX, appState.posY - 120 * appState.modelScale, 12, meta.particleColor);
  }

  if (announce) {
    if (target === 'none') {
      speak('[3D COSTUME] Đã tháo trang phục & phụ kiện, trả lại vẻ tự nhiên gọn gàng!');
    } else {
      speak(`[3D COSTUME] Đã mặc: ${ACCESSORY_LABELS[target]}!`);
    }
  }

  window.dispatchEvent(
    new CustomEvent('duck-accessory-changed', {
      detail: { type: target, announce },
    })
  );
  return target;
}

export function restoreSavedAccessory3D() {
  try {
    const saved = localStorage.getItem(ACCESSORY_STORAGE_KEY) as AccessoryType | null;
    if (saved && ACCESSORY_LIST.includes(saved) && saved !== 'none') {
      appState.activeAccessory = saved;
      const meta = getAccessoryCatalogItem(saved);
      if (
        meta.duckBodyColor &&
        meta.duckAccentColor &&
        costumeColorSyncCb &&
        (appState.duckBodyColor !== meta.duckBodyColor ||
          appState.duckAccentColor !== meta.duckAccentColor)
      ) {
        costumeColorSyncCb(meta.duckBodyColor, meta.duckAccentColor);
      } else {
        buildAccessoryMeshes(saved);
      }
    }
  } catch {
    // ignore
  }
}

export function reattachActiveAccessory() {
  if (appState.activeAccessory !== 'none') {
    buildAccessoryMeshes(appState.activeAccessory);
  } else {
    disposeAccessoryGroup();
  }
}

export function updateAccessoryAnimation(elapsed: number, delta: number) {
  if (!accessoryGroup && !torsoAccessoryGroup) return;

  if (propellerBladeGroup) {
    propellerBladeGroup.rotation.y += delta * (14 + appState.rhythmIntensity * 14);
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
}

