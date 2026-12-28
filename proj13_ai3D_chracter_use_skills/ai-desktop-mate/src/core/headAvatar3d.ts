/**
 * headAvatar3d.ts - Reusable 3D Head-Only Circular Avatar Engine
 *
 * Supports:
 * - Multi-character 3D circular heads: Real CAD MicroDuck STL, Cyber Orion Robot Dog, Jumper Crab 22-DoF (or auto-sync active character)
 * - 10 continuous facial expressions + 10 one-shot dramatic Head Actions (nod, shake, laugh, yawn, sneeze, peek, tap glass, AI scan, nom, blush love)
 * - 6 standard AI Assistant widget presets (idle, listening, thinking, speaking, success, error)
 * - 3D Dynamic Lens Iris (cursor eye-dart + pupil dilation), 3D glowing blush cheeks, 3D audio/scan halo rings & pooled 3D sparkle orbs
 * - Real-time Audio Lip-Sync (live appState.speechAudioLevel + formant sharpness, text syllable envelope, live mic RMS, or manual slider)
 * - Natural Idle Micro-Life scheduler (double blinks, curious glances, subtle head tilts)
 * - Transparent circular PNG, 8-frame Lip-Sync / Expression Sprite Sheet + JSON, and 30fps WebM clip exporter
 */
import * as THREE from 'three';
import { appState } from './state';
import { disposeObject3D } from './threeDispose';
import {
  getMicroDuckNeutralPoseSnapshot,
  getMicroDuckVisualGeoms,
  initMicroDuckRlEngine,
  type MicroDuckGeomRole,
} from '../physics/microduckRlEngine';
import {
  MICRODUCK_METERS_TO_PX,
  REAL_JAW_PIVOT_LOCAL,
} from '../characters/microduck/microduckRealModel';
import { cloneActiveHeadAccessoryForPortrait } from '../characters/accessories3d';

export type HeadCharacterId = 'auto' | 'microduck' | 'orion' | 'jumper';

export type HeadExpressionId =
  | 'auto'
  | 'neutral'
  | 'talk'
  | 'happy'
  | 'surprised'
  | 'sad'
  | 'wink'
  | 'angry'
  | 'thinking'
  | 'music';

export type HeadActionId =
  | 'nod_yes'
  | 'shake_no'
  | 'laugh'
  | 'yawn_doze'
  | 'sneeze'
  | 'curious_peek'
  | 'tap_glass'
  | 'ai_scan'
  | 'nom_nom'
  | 'blush_love';

export type HeadAiPresetId = 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error';

export type HeadCircleBgStyle = 'transparent' | 'cyber' | 'rose' | 'indigo' | 'dark';

export interface HeadExpressionMeta {
  id: HeadExpressionId;
  label: string;
  desc: string;
}

export interface HeadActionMeta {
  id: HeadActionId;
  label: string;
  desc: string;
  durationSec: number;
}

export interface HeadAiPresetMeta {
  id: HeadAiPresetId;
  label: string;
  desc: string;
}

export interface HeadCharacterMeta {
  id: HeadCharacterId;
  label: string;
}

export const HEAD_CHARACTERS: ReadonlyArray<HeadCharacterMeta> = [
  { id: 'auto', label: 'Tự đồng bộ' },
  { id: 'microduck', label: 'MicroDuck' },
  { id: 'orion', label: 'Orion Dog' },
  { id: 'jumper', label: 'Jumper Crab' },
];

export const HEAD_EXPRESSIONS: ReadonlyArray<HeadExpressionMeta> = [
  { id: 'auto', label: 'Tự đồng bộ', desc: 'Tự động nhép môi theo giọng nói thật & đổi biểu cảm theo nhân vật' },
  { id: 'neutral', label: 'Bình thường', desc: 'Chớp mắt tự nhiên, đảo mắt & gật đầu nhẹ' },
  { id: 'talk', label: 'Lip-Sync Nói', desc: 'Mỏ nhép theo nhịp âm tiết lời nói liên tục' },
  { id: 'happy', label: 'Vui vẻ', desc: 'Mắt cười cong, ửng má hồng, LED xanh ngọc & hạt sáng' },
  { id: 'surprised', label: 'Ngạc nhiên', desc: 'Đồng tử giãn to, mỏ há chữ O, giật nhẹ đầu' },
  { id: 'sad', label: 'Buồn / Mệt', desc: 'Mí trên sụp nhẹ, cúi đầu, LED xanh dịu' },
  { id: 'wink', label: 'Nháy mắt', desc: 'Nghiêng đầu tinh nghịch, nháy mắt & ửng má' },
  { id: 'angry', label: 'Quyết tâm', desc: 'Mí cau sắc, đồng tử đỏ cam, rung nhẹ' },
  { id: 'thinking', label: 'Suy nghĩ', desc: 'Đảo mắt nhìn lên, vòng quét AI xoay, LED tím' },
  { id: 'music', label: 'Phiêu nhạc', desc: 'Gật đầu theo nhịp beat, vòng sóng âm 3D rực rỡ' },
];

export const HEAD_ACTIONS: ReadonlyArray<HeadActionMeta> = [
  { id: 'nod_yes', label: 'Gật Đồng Ý', desc: 'Gật đầu 2 nhịp dứt khoát kèm LED xanh xác nhận', durationSec: 1.35 },
  { id: 'shake_no', label: 'Lắc Từ Chối', desc: 'Lắc đầu trái–phải rõ ràng kèm LED cam đỏ', durationSec: 1.35 },
  { id: 'laugh', label: 'Cười Hả Hê', desc: 'Ngửa đầu bật cười rung mỏ, mắt híp & tỏa hạt sáng', durationSec: 2.15 },
  { id: 'yawn_doze', label: 'Ngáp & Gục Ngủ', desc: 'Ngáp to -> mí sụp gục đầu -> giật mình tỉnh dậy', durationSec: 3.15 },
  { id: 'sneeze', label: 'Hắt Xì', desc: 'Hít hơi nhíu mắt -> hắt xì giật mạnh + vòng sóng khí', durationSec: 1.95 },
  { id: 'curious_peek', label: 'Tò Mò Soi Kính', desc: 'Nghiêng đầu 24 độ, áp sát camera quan sát kỹ', durationSec: 2.25 },
  { id: 'tap_glass', label: 'Gõ Kính Chào', desc: 'Nhích tới gõ nhẹ 2 nhịp lên mặt kính + vòng gợn sóng', durationSec: 1.65 },
  { id: 'ai_scan', label: 'Quét Radar AI', desc: 'Vòng quét 3D xoay nhanh, đồng tử tập trung phân tích', durationSec: 2.35 },
  { id: 'nom_nom', label: 'Nhai Măm Măm', desc: 'Nhai nhịp nhàng vui vẻ kèm má hồng nhẹ', durationSec: 2.0 },
  { id: 'blush_love', label: 'Ửng Má Thả Tim', desc: 'Nghiêng đầu dễ thương, má hồng rực & hạt hồng lấp lánh', durationSec: 2.35 },
];

export const HEAD_AI_PRESETS: ReadonlyArray<HeadAiPresetMeta> = [
  { id: 'idle', label: 'AI Idle', desc: 'Chờ tương tác, tự chớp mắt & micro-life nhẹ nhàng' },
  { id: 'listening', label: 'AI Listening', desc: 'Lắng nghe người dùng với vòng sóng âm xanh cyan' },
  { id: 'thinking', label: 'AI Thinking', desc: 'Đang suy luận với vòng quét Radar 3D' },
  { id: 'speaking', label: 'AI Speaking', desc: 'Đang trả lời với Lip-Sync + sóng âm đồng bộ' },
  { id: 'success', label: 'AI Success', desc: 'Hoàn tất: gật đầu xác nhận + LED xanh ngọc' },
  { id: 'error', label: 'AI Error', desc: 'Cảnh báo/lỗi: lắc đầu + LED đỏ cam' },
];

export const HEAD_BG_STYLES: Record<HeadCircleBgStyle, { label: string; css: string; stops: [string, string] | null }> = {
  transparent: {
    label: 'Trong suốt',
    css: 'radial-gradient(circle at 35% 30%, rgba(148,163,184,0.12), rgba(15,23,42,0.18))',
    stops: null,
  },
  cyber: {
    label: 'Xanh Cyber',
    css: 'radial-gradient(circle at 30% 25%, #38bdf8 0%, #0369a1 62%, #0c4a6e 100%)',
    stops: ['#38bdf8', '#0c4a6e'],
  },
  rose: {
    label: 'Hồng Đào',
    css: 'radial-gradient(circle at 30% 25%, #fb7185 0%, #e11d48 64%, #881337 100%)',
    stops: ['#fb7185', '#881337'],
  },
  indigo: {
    label: 'Tím Indigo',
    css: 'radial-gradient(circle at 30% 25%, #818cf8 0%, #4338ca 64%, #1e1b4b 100%)',
    stops: ['#818cf8', '#1e1b4b'],
  },
  dark: {
    label: 'Tối Glass',
    css: 'radial-gradient(circle at 30% 25%, #334155 0%, #0f172a 70%, #020617 100%)',
    stops: ['#334155', '#020617'],
  },
};

interface HeadRigHandles {
  charKind: Exclude<HeadCharacterId, 'auto'>;
  root: THREE.Group;
  jawPivot: THREE.Group;
  jawSecondaryPivot: THREE.Group | null;
  accessorySlot: THREE.Group;
  jawMaxRad: number;
  eyelidUpper: THREE.Mesh | null;
  eyelidLower: THREE.Mesh | null;
  browBar: THREE.Mesh | null;
  irisGroup: THREE.Group | null;
  irisMat: THREE.MeshBasicMaterial | null;
  blushLeftMat: THREE.MeshBasicMaterial | null;
  blushRightMat: THREE.MeshBasicMaterial | null;
  earLeft: THREE.Object3D | null;
  earRight: THREE.Object3D | null;
  shellMaterials: THREE.MeshStandardMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  eyeRingMaterial: THREE.MeshStandardMaterial | null;
  cameraDist: number;
  isRealCad: boolean;
}

interface HeadFxRig {
  group: THREE.Group;
  audioRing: THREE.Mesh;
  audioRingMat: THREE.MeshBasicMaterial;
  scanRing: THREE.Mesh;
  scanRingMat: THREE.MeshBasicMaterial;
  rippleRing: THREE.Mesh;
  rippleRingMat: THREE.MeshBasicMaterial;
  orbs: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    baseAngle: number;
    radius: number;
    speed: number;
    yBias: number;
  }>;
}

function permuteVerticesMjToThree(src: Float32Array, scale: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    out[i + 0] = src[i + 1] * scale;
    out[i + 1] = src[i + 2] * scale;
    out[i + 2] = src[i + 0] * scale;
  }
  return out;
}

function composeMjGeomWorldMatrix(
  pxMj: number,
  pyMj: number,
  pzMj: number,
  r: Float64Array,
  matOffset: number,
  rootXMj: number,
  rootYMj: number
): THREE.Matrix4 {
  const pos = new THREE.Vector3(
    (pyMj - rootYMj) * MICRODUCK_METERS_TO_PX,
    pzMj * MICRODUCK_METERS_TO_PX,
    (pxMj - rootXMj) * MICRODUCK_METERS_TO_PX
  );
  const r00 = r[matOffset + 0], r01 = r[matOffset + 1], r02 = r[matOffset + 2];
  const r10 = r[matOffset + 3], r11 = r[matOffset + 4], r12 = r[matOffset + 5];
  const r20 = r[matOffset + 6], r21 = r[matOffset + 7], r22 = r[matOffset + 8];
  const rotMat = new THREE.Matrix4().set(
    r11, r12, r10, 0,
    r21, r22, r20, 0,
    r01, r02, r00, 0,
    0, 0, 0, 1
  );
  const quat = new THREE.Quaternion().setFromRotationMatrix(rotMat);
  return new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
}

function composeMjBodyWorldMatrix(
  bodyId: number,
  bodyXpos: Float64Array,
  bodyXquat: Float64Array,
  rootXMj: number,
  rootYMj: number
): THREE.Matrix4 {
  const p = bodyId * 3;
  const q = bodyId * 4;
  const pos = new THREE.Vector3(
    (bodyXpos[p + 1] - rootYMj) * MICRODUCK_METERS_TO_PX,
    bodyXpos[p + 2] * MICRODUCK_METERS_TO_PX,
    (bodyXpos[p + 0] - rootXMj) * MICRODUCK_METERS_TO_PX
  );
  const quat = new THREE.Quaternion(
    bodyXquat[q + 2],
    bodyXquat[q + 3],
    bodyXquat[q + 1],
    bodyXquat[q + 0]
  );
  return new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
}

function makeHeadCadMaterial(
  role: MicroDuckGeomRole,
  rgba: [number, number, number, number],
  matName: string,
  shellOut: THREE.MeshStandardMaterial[],
  accentOut: THREE.MeshStandardMaterial[],
  setEyeRing: (m: THREE.MeshStandardMaterial) => void
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(rgba[0], rgba[1], rgba[2]);

  if (role === 'shell') {
    const bodyHex = appState.duckBodyColor || '#f4f4f6';
    const isSoft = matName.includes('jaw_soft') || matName.includes('soft_mouth');
    const tint = isSoft
      ? new THREE.Color(bodyHex).lerp(new THREE.Color('#e2e8f0'), 0.22)
      : new THREE.Color(bodyHex);
    const mat = new THREE.MeshStandardMaterial({
      color: tint,
      roughness: 0.38,
      metalness: 0.06,
    });
    mat.userData.isSoftShell = isSoft;
    shellOut.push(mat);
    return mat;
  }

  if (role === 'accent') {
    const accentHex = appState.duckAccentColor || '#f97316';
    const isRing = matName.includes('noenoeil');
    const col = isRing ? new THREE.Color(0xf59e0b) : new THREE.Color(accentHex);
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: isRing ? new THREE.Color(0xf59e0b) : new THREE.Color(0x000000),
      emissiveIntensity: isRing ? 0.28 : 0,
      roughness: isRing ? 0.25 : 0.42,
      metalness: isRing ? 0.22 : 0.06,
    });
    if (isRing) setEyeRing(mat);
    else accentOut.push(mat);
    return mat;
  }

  if (role === 'servo') {
    return new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.48, metalness: 0.2 });
  }
  if (role === 'metal') {
    return new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.72 });
  }
  if (role === 'eye') {
    return new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.1, metalness: 0.7 });
  }
  if (role === 'pcb') {
    return new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.48, metalness: 0.22 });
  }
  return new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.48, metalness: 0.12 });
}

function createIrisAndBlushOverlay(
  parent: THREE.Object3D,
  opts: {
    irisPos: [number, number, number];
    irisRadius: number;
    blushLeftPos: [number, number, number];
    blushRightPos: [number, number, number];
    blushRadius: number;
  }
): {
  irisGroup: THREE.Group;
  irisMat: THREE.MeshBasicMaterial;
  blushLeftMat: THREE.MeshBasicMaterial;
  blushRightMat: THREE.MeshBasicMaterial;
} {
  const irisGroup = new THREE.Group();
  irisGroup.position.set(opts.irisPos[0], opts.irisPos[1], opts.irisPos[2]);

  const irisMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
  });
  const irisCore = new THREE.Mesh(
    new THREE.RingGeometry(opts.irisRadius * 0.42, opts.irisRadius, 24),
    irisMat
  );
  irisGroup.add(irisCore);

  const highlight = new THREE.Mesh(
    new THREE.CircleGeometry(opts.irisRadius * 0.34, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
  );
  highlight.position.set(opts.irisRadius * 0.38, opts.irisRadius * 0.36, 0.15);
  irisGroup.add(highlight);
  parent.add(irisGroup);

  const blushGeo = new THREE.CircleGeometry(opts.blushRadius, 20);
  const blushLeftMat = new THREE.MeshBasicMaterial({
    color: 0xfb7185,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const blushRightMat = new THREE.MeshBasicMaterial({
    color: 0xfb7185,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const bL = new THREE.Mesh(blushGeo, blushLeftMat);
  bL.position.set(opts.blushLeftPos[0], opts.blushLeftPos[1], opts.blushLeftPos[2]);
  bL.scale.set(1.25, 0.72, 1);
  const bR = new THREE.Mesh(blushGeo, blushRightMat);
  bR.position.set(opts.blushRightPos[0], opts.blushRightPos[1], opts.blushRightPos[2]);
  bR.scale.set(1.25, 0.72, 1);
  parent.add(bL, bR);

  return { irisGroup, irisMat, blushLeftMat, blushRightMat };
}

function buildHeadFxRig(): HeadFxRig {
  const group = new THREE.Group();
  group.name = 'circular_head_fx_rig';

  const audioRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const audioRing = new THREE.Mesh(new THREE.RingGeometry(29.5, 31.8, 48), audioRingMat);
  audioRing.position.set(0, 0, -14);
  group.add(audioRing);

  const scanRingMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(24.5, 26.2, 6), scanRingMat);
  scanRing.position.set(0, 2, 22);
  group.add(scanRing);

  const rippleRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rippleRing = new THREE.Mesh(new THREE.RingGeometry(7.5, 9.4, 32), rippleRingMat);
  rippleRing.position.set(0, 0, 27);
  group.add(rippleRing);

  const orbGeo = new THREE.OctahedronGeometry(2.15, 0);
  const orbs: HeadFxRig['orbs'] = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xfde047 : 0xf472b6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(orbGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    orbs.push({
      mesh,
      mat,
      baseAngle: (i / 6) * Math.PI * 2,
      radius: 26 + (i % 3) * 3.5,
      speed: 1.4 + (i % 3) * 0.45,
      yBias: ((i % 2) * 2 - 1) * 5.5,
    });
  }

  return { group, audioRing, audioRingMat, scanRing, scanRingMat, rippleRing, rippleRingMat, orbs };
}

/**
 * Builds the REAL CAD STL MicroDuck Head extracted directly from MuJoCo body `jaw_soft`.
 */
function buildRealCadMicroDuckHead(): HeadRigHandles | null {
  const geoms = getMicroDuckVisualGeoms();
  const snap = getMicroDuckNeutralPoseSnapshot();
  if (!geoms || geoms.length === 0 || !snap || snap.headBodyId < 0 || !snap.bodyXquat) {
    return null;
  }

  const headGeoms = geoms.filter((d) => d.bodyId === snap.headBodyId);
  if (headGeoms.length === 0) return null;

  const headWorldMat = composeMjBodyWorldMatrix(
    snap.headBodyId,
    snap.bodyXpos,
    snap.bodyXquat,
    snap.rootXMj,
    snap.rootYMj
  );
  const invHeadWorldMat = headWorldMat.clone().invert();

  const root = new THREE.Group();
  root.name = 'circular_head_real_cad_root';

  const uprightFrame = new THREE.Group();
  uprightFrame.rotation.x = -Math.PI / 2;
  root.add(uprightFrame);

  const jawPivot = new THREE.Group();
  jawPivot.name = 'real_cad_jaw_pivot';
  jawPivot.position.copy(REAL_JAW_PIVOT_LOCAL);
  uprightFrame.add(jawPivot);

  const shellMaterials: THREE.MeshStandardMaterial[] = [];
  const accentMaterials: THREE.MeshStandardMaterial[] = [];
  let eyeRingMaterial: THREE.MeshStandardMaterial | null = null;
  const matCache = new Map<string, THREE.MeshStandardMaterial>();

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const localMat = new THREE.Matrix4();

  for (const desc of headGeoms) {
    const geo = new THREE.BufferGeometry();
    const verts = permuteVerticesMjToThree(desc.vertices, MICRODUCK_METERS_TO_PX);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(new THREE.BufferAttribute(desc.indices, 1));
    geo.computeVertexNormals();

    const matLow = (desc.matName || '').toLowerCase();
    const cacheKey = `${desc.role}:${matLow}:${desc.rgba.join(',')}`;
    let mat = matCache.get(cacheKey);
    if (!mat) {
      mat = makeHeadCadMaterial(desc.role, desc.rgba, matLow, shellMaterials, accentMaterials, (m) => {
        eyeRingMaterial = m;
      });
      matCache.set(cacheKey, mat);
    }

    const geomWorldMat = composeMjGeomWorldMatrix(
      snap.geomXpos[desc.geomId * 3 + 0],
      snap.geomXpos[desc.geomId * 3 + 1],
      snap.geomXpos[desc.geomId * 3 + 2],
      snap.geomXmat,
      desc.geomId * 9,
      snap.rootXMj,
      snap.rootYMj
    );
    localMat.copy(invHeadWorldMat).multiply(geomWorldMat);
    localMat.decompose(tmpPos, tmpQuat, tmpScale);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = desc.geomName;

    const isLowerJaw = matLow === 'jaw_material' || matLow === 'jaw_soft_material';
    if (isLowerJaw) {
      mesh.position.copy(tmpPos).sub(REAL_JAW_PIVOT_LOCAL);
      mesh.quaternion.copy(tmpQuat);
      jawPivot.add(mesh);
    } else {
      mesh.position.copy(tmpPos);
      mesh.quaternion.copy(tmpQuat);
      uprightFrame.add(mesh);
    }
  }

  const mouthInterior = new THREE.Mesh(
    new THREE.BoxGeometry(26, 18, 6.5),
    new THREE.MeshStandardMaterial({ color: 0x1e1326, roughness: 0.9, metalness: 0.0 })
  );
  mouthInterior.position.set(0, -25.5, -4.6);
  uprightFrame.add(mouthInterior);

  const eyeOverlay = new THREE.Group();
  eyeOverlay.position.set(-0.06, -40.5, 9.0);
  eyeOverlay.rotation.x = Math.PI / 2;
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.32,
    metalness: 0.42,
    side: THREE.DoubleSide,
  });
  const eyelidUpper = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 18, 10, 0, Math.PI, 0, Math.PI * 0.52),
    shutterMat
  );
  eyelidUpper.rotation.x = -1.48;
  const eyelidLower = new THREE.Mesh(
    new THREE.SphereGeometry(5.55, 18, 10, 0, Math.PI, Math.PI * 0.48, Math.PI * 0.52),
    shutterMat
  );
  eyelidLower.rotation.x = 1.48;
  eyeOverlay.add(eyelidUpper, eyelidLower);

  const browBar = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 2.2, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.42, metalness: 0.25 })
  );
  browBar.position.set(0, 8.6, 2.4);
  browBar.visible = false;
  eyeOverlay.add(browBar);

  const { irisGroup, irisMat, blushLeftMat, blushRightMat } = createIrisAndBlushOverlay(eyeOverlay, {
    irisPos: [0, 0, 5.1],
    irisRadius: 2.55,
    blushLeftPos: [-12.2, -5.8, 1.2],
    blushRightPos: [12.2, -5.8, 1.2],
    blushRadius: 4.1,
  });

  uprightFrame.add(eyeOverlay);

  const accessorySlot = new THREE.Group();
  accessorySlot.name = 'circular_head_accessory_slot';
  accessorySlot.position.set(0, -25.0, -12.8);
  accessorySlot.rotation.x = Math.PI / 2;
  uprightFrame.add(accessorySlot);

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(uprightFrame);
  const center = new THREE.Vector3();
  const sphere = new THREE.Sphere();
  box.getCenter(center);
  box.getBoundingSphere(sphere);

  uprightFrame.position.set(-center.x, -center.y + 1.8, -center.z);
  const radius = Math.max(24, sphere.radius);
  const fovRad = THREE.MathUtils.degToRad(34);
  const cameraDist = (radius / Math.sin(fovRad * 0.5)) * 1.08;

  return {
    charKind: 'microduck',
    root,
    jawPivot,
    jawSecondaryPivot: null,
    accessorySlot,
    jawMaxRad: 0.34,
    eyelidUpper,
    eyelidLower,
    browBar,
    irisGroup,
    irisMat,
    blushLeftMat,
    blushRightMat,
    earLeft: null,
    earRight: null,
    shellMaterials,
    accentMaterials,
    eyeRingMaterial,
    cameraDist,
    isRealCad: true,
  };
}

/**
 * Builds an expressive Cyber Quadruped Orion Robot Dog portrait head (articulated radar ears, glowing visor, hinged cyber jaw).
 */
function buildOrionDogHead(): HeadRigHandles {
  const root = new THREE.Group();
  root.name = 'circular_head_orion_root';

  const shellMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.26 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.38 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.42 });
  const eyeRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.48,
    roughness: 0.2,
    metalness: 0.3,
  });

  // Main beveled cranium + snout bridge
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 26), shellMat);
  cranium.position.set(0, 3, -1);
  root.add(cranium);

  const foreheadPlate = new THREE.Mesh(new THREE.BoxGeometry(24, 6, 20), accentMat);
  foreheadPlate.position.set(0, 12.5, 0);
  root.add(foreheadPlate);

  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(22, 8.5, 16), shellMat);
  upperSnout.position.set(0, -2.5, 13.5);
  root.add(upperSnout);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.2, 3.6), darkMat);
  noseTip.position.set(0, -0.5, 22.0);
  root.add(noseTip);

  // Articulated cyber ears (perk up on happy/curious, droop on sad!)
  const earLeft = new THREE.Group();
  earLeft.position.set(-13.5, 13, -3);
  const earLMesh = new THREE.Mesh(new THREE.BoxGeometry(5.5, 14, 7.5), darkMat);
  earLMesh.position.set(0, 6.5, 0);
  const earLStripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 8.0), eyeRingMat);
  earLStripe.position.set(0, 6.5, 0.2);
  earLeft.add(earLMesh, earLStripe);
  earLeft.rotation.z = 0.22;
  root.add(earLeft);

  const earRight = new THREE.Group();
  earRight.position.set(13.5, 13, -3);
  const earRMesh = new THREE.Mesh(new THREE.BoxGeometry(5.5, 14, 7.5), darkMat);
  earRMesh.position.set(0, 6.5, 0);
  const earRStripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 8.0), eyeRingMat);
  earRStripe.position.set(0, 6.5, 0.2);
  earRight.add(earRMesh, earRStripe);
  earRight.rotation.z = -0.22;
  root.add(earRight);

  // Dark sensor visor housing + glowing cyan LED visor strip
  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(26, 9.2, 3.5), darkMat);
  visorFrame.position.set(0, 5.8, 12.4);
  root.add(visorFrame);

  const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(22.5, 5.2, 2.2), eyeRingMat);
  visorGlow.position.set(0, 5.8, 13.6);
  root.add(visorGlow);

  // Shutter eyelids & brow over visor
  const eyeOverlay = new THREE.Group();
  eyeOverlay.position.set(0, 5.8, 14.4);
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.45, side: THREE.DoubleSide });
  const eyelidUpper = new THREE.Mesh(new THREE.SphereGeometry(5.8, 16, 10, 0, Math.PI, 0, Math.PI * 0.52), shutterMat);
  eyelidUpper.scale.set(2.05, 0.72, 0.35);
  eyelidUpper.rotation.x = -1.48;
  const eyelidLower = new THREE.Mesh(new THREE.SphereGeometry(5.75, 16, 10, 0, Math.PI, Math.PI * 0.48, Math.PI * 0.52), shutterMat);
  eyelidLower.scale.set(2.05, 0.72, 0.35);
  eyelidLower.rotation.x = 1.48;
  eyeOverlay.add(eyelidUpper, eyelidLower);

  const browBar = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 2.4), darkMat);
  browBar.position.set(0, 4.8, 1.2);
  browBar.visible = false;
  eyeOverlay.add(browBar);

  const { irisGroup, irisMat, blushLeftMat, blushRightMat } = createIrisAndBlushOverlay(eyeOverlay, {
    irisPos: [0, 0, 1.2],
    irisRadius: 2.35,
    blushLeftPos: [-11.5, -5.2, 0.8],
    blushRightPos: [11.5, -5.2, 0.8],
    blushRadius: 3.6,
  });
  root.add(eyeOverlay);

  // Hinged lower jaw for clean Lip-Sync
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -6.5, 6.5);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(19.5, 5.2, 14.5), darkMat);
  lowerJaw.position.set(0, -1.8, 6.8);
  const jawRim = new THREE.Mesh(new THREE.BoxGeometry(18, 2.2, 13.5), shellMat);
  jawRim.position.set(0, -3.8, 6.6);
  jawPivot.add(lowerJaw, jawRim);
  root.add(jawPivot);

  const accessorySlot = new THREE.Group();
  accessorySlot.position.set(0, 14.8, -1);
  root.add(accessorySlot);

  return {
    charKind: 'orion',
    root,
    jawPivot,
    jawSecondaryPivot: null,
    accessorySlot,
    jawMaxRad: 0.36,
    eyelidUpper,
    eyelidLower,
    browBar,
    irisGroup,
    irisMat,
    blushLeftMat,
    blushRightMat,
    earLeft,
    earRight,
    shellMaterials: [shellMat],
    accentMaterials: [accentMat],
    eyeRingMaterial: eyeRingMat,
    cameraDist: 108,
    isRealCad: false,
  };
}

/**
 * Builds an expressive Jumper Crab 22-DoF portrait head (armored crimson-slate carapace, dual optical visor, articulated twin mandibles for lip-sync + antennae).
 */
function buildJumperCrabHead(): HeadRigHandles {
  const root = new THREE.Group();
  root.name = 'circular_head_jumper_root';

  const shellMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.44 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3, metalness: 0.32 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.5 });
  const eyeRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.52,
    roughness: 0.18,
    metalness: 0.35,
  });

  // Armored crab carapace dome
  const shellDome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 18), shellMat);
  shellDome.scale.set(1.25, 0.78, 1.02);
  shellDome.position.set(0, 2, -2);
  root.add(shellDome);

  const crimsonCrest = new THREE.Mesh(new THREE.BoxGeometry(34, 6.2, 22), accentMat);
  crimsonCrest.position.set(0, 9.2, -1);
  root.add(crimsonCrest);

  // Side armored cheek plates
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(7, 11, 18), accentMat);
  sideL.position.set(-20.5, 1.5, 2);
  sideL.rotation.z = 0.25;
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(7, 11, 18), accentMat);
  sideR.position.set(20.5, 1.5, 2);
  sideR.rotation.z = -0.25;
  root.add(sideL, sideR);

  // Expressive antennae (mapped to earLeft / earRight!)
  const earLeft = new THREE.Group();
  earLeft.position.set(-11, 12.5, 5);
  const antL = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 12, 10), accentMat);
  antL.position.set(-2, 5.5, 0);
  antL.rotation.z = 0.32;
  const tipL = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), eyeRingMat);
  tipL.position.set(-3.8, 11, 0);
  earLeft.add(antL, tipL);
  root.add(earLeft);

  const earRight = new THREE.Group();
  earRight.position.set(11, 12.5, 5);
  const antR = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 12, 10), accentMat);
  antR.position.set(2, 5.5, 0);
  antR.rotation.z = -0.32;
  const tipR = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), eyeRingMat);
  tipR.position.set(3.8, 11, 0);
  earRight.add(antR, tipR);
  root.add(earRight);

  // Wide futuristic optical visor
  const visorHousing = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 6), darkMat);
  visorHousing.position.set(0, 3.2, 15.8);
  root.add(visorHousing);

  const visorCore = new THREE.Mesh(new THREE.BoxGeometry(24, 5.8, 2.2), eyeRingMat);
  visorCore.position.set(0, 3.2, 18.2);
  root.add(visorCore);

  const eyeOverlay = new THREE.Group();
  eyeOverlay.position.set(0, 3.2, 19.0);
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.45, side: THREE.DoubleSide });
  const eyelidUpper = new THREE.Mesh(new THREE.SphereGeometry(6.0, 16, 10, 0, Math.PI, 0, Math.PI * 0.52), shutterMat);
  eyelidUpper.scale.set(2.1, 0.72, 0.32);
  eyelidUpper.rotation.x = -1.48;
  const eyelidLower = new THREE.Mesh(new THREE.SphereGeometry(5.95, 16, 10, 0, Math.PI, Math.PI * 0.48, Math.PI * 0.52), shutterMat);
  eyelidLower.scale.set(2.1, 0.72, 0.32);
  eyelidLower.rotation.x = 1.48;
  eyeOverlay.add(eyelidUpper, eyelidLower);

  const browBar = new THREE.Mesh(new THREE.BoxGeometry(24, 2.4, 2.2), accentMat);
  browBar.position.set(0, 5.2, 1.0);
  browBar.visible = false;
  eyeOverlay.add(browBar);

  const { irisGroup, irisMat, blushLeftMat, blushRightMat } = createIrisAndBlushOverlay(eyeOverlay, {
    irisPos: [0, 0, 1.1],
    irisRadius: 2.5,
    blushLeftPos: [-13.5, -5.5, 0.5],
    blushRightPos: [13.5, -5.5, 0.5],
    blushRadius: 3.8,
  });
  root.add(eyeOverlay);

  // Twin articulated mandibles + lower vocal plate for expressive Lip-Sync
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -6.2, 12.5);
  const vocalPlate = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 9), darkMat);
  vocalPlate.position.set(0, -1.8, 3.5);
  const pincerL = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 11.5), accentMat);
  pincerL.position.set(-9.2, -1.2, 5.2);
  pincerL.rotation.y = 0.25;
  const pincerR = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.2, 11.5), accentMat);
  pincerR.position.set(9.2, -1.2, 5.2);
  pincerR.rotation.y = -0.25;
  jawPivot.add(vocalPlate, pincerL, pincerR);
  root.add(jawPivot);

  const accessorySlot = new THREE.Group();
  accessorySlot.position.set(0, 13.5, 0);
  root.add(accessorySlot);

  return {
    charKind: 'jumper',
    root,
    jawPivot,
    jawSecondaryPivot: null,
    accessorySlot,
    jawMaxRad: 0.36,
    eyelidUpper,
    eyelidLower,
    browBar,
    irisGroup,
    irisMat,
    blushLeftMat,
    blushRightMat,
    earLeft,
    earRight,
    shellMaterials: [shellMat],
    accentMaterials: [accentMat],
    eyeRingMaterial: eyeRingMat,
    cameraDist: 112,
    isRealCad: false,
  };
}

/**
 * Lightweight fallback head shown ONLY during the brief moment before MuJoCo CAD assets finish loading.
 */
function buildPlaceholderFallbackHead(): HeadRigHandles {
  const root = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appState.duckBodyColor || '#f4f4f6'),
    roughness: 0.4,
    metalness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appState.duckAccentColor || '#f97316'),
    roughness: 0.42,
    metalness: 0.08,
  });
  const eyeRingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.28,
    roughness: 0.3,
    metalness: 0.2,
  });

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(36, 26, 30), shellMat);
  headBox.position.set(0, 4, 0);
  root.add(headBox);

  const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(6.5, 2.0, 14, 24), eyeRingMat);
  eyeRing.position.set(0, 6, 15.5);
  root.add(eyeRing);

  const { irisGroup, irisMat, blushLeftMat, blushRightMat } = createIrisAndBlushOverlay(root, {
    irisPos: [0, 6, 16.5],
    irisRadius: 2.5,
    blushLeftPos: [-12, -1, 15.6],
    blushRightPos: [12, -1, 15.6],
    blushRadius: 3.8,
  });

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -6, 6);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(34, 6, 16), accentMat);
  beak.position.set(0, -1, 7);
  jawPivot.add(beak);
  root.add(jawPivot);

  const accessorySlot = new THREE.Group();
  root.add(accessorySlot);

  return {
    charKind: 'microduck',
    root,
    jawPivot,
    jawSecondaryPivot: null,
    accessorySlot,
    jawMaxRad: 0.28,
    eyelidUpper: null,
    eyelidLower: null,
    browBar: null,
    irisGroup,
    irisMat,
    blushLeftMat,
    blushRightMat,
    earLeft: null,
    earRight: null,
    shellMaterials: [shellMat],
    accentMaterials: [accentMat],
    eyeRingMaterial: eyeRingMat,
    cameraDist: 108,
    isRealCad: false,
  };
}

/**
 * Converts a spoken text string into a syllable lip-sync envelope (0..1 per 62ms slot).
 */
function buildLipSyncEnvelope(text: string): number[] {
  const clean = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!clean) return [];

  const env: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === ' ' || ch === '\t') {
      env.push(0.03);
    } else if (/[.,!?;:\n]/.test(ch)) {
      env.push(0.0, 0.0, 0.0);
    } else if (/[ao]/.test(ch)) {
      env.push(0.95, 0.72);
    } else if (/[e]/.test(ch)) {
      env.push(0.74, 0.5);
    } else if (/[iuyd]/.test(ch)) {
      env.push(0.45, 0.26);
    } else if (/[mbp]/.test(ch)) {
      env.push(0.0);
    } else {
      env.push(0.3);
    }
  }
  env.push(0.0, 0.0);
  return env;
}

export interface CircularHeadAvatarOptions {
  resolution?: number;
  initialExpression?: HeadExpressionId;
  initialCharacter?: HeadCharacterId;
  followCursor?: boolean;
}

export class CircularHeadAvatarController {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rig: HeadRigHandles;
  private fxRig: HeadFxRig;
  private rafId: number | null = null;
  private lastMs = 0;
  private elapsed = 0;
  private paused = false;
  private disposed = false;

  private characterPref: HeadCharacterId;
  private expression: HeadExpressionId;
  private aiPreset: HeadAiPresetId | null = null;
  private followCursor: boolean;
  private idleMicroLifeEnabled = true;
  private manualMouthOverride: number | null = null;
  private currentMouthOpen = 0;
  private blinkTimer = 2.4;
  private blinkDur = 0;
  private doubleBlinkQueued = false;

  private activeAction: { id: HeadActionId; t: number; duration: number } | null = null;
  private nextIdleMicroAt = 6.5;
  private glanceTimer = 0;
  private glanceTargetX = 0;
  private glanceTargetY = 0;
  private blushLevel = 0;
  private audioRingLevel = 0;

  private lipEnvelope: number[] = [];
  private lipEnvelopePos = 0;

  private micStream: MediaStream | null = null;
  private micAudioCtx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micData: Uint8Array<ArrayBuffer> | null = null;
  private micActive = false;

  private lastBodyHex = '';
  private lastAccentHex = '';
  private userYawOffset = 0;
  private userPitchOffset = 0;
  private zoomFactor = 1.0;
  private syncAccessory = true;
  private lastAccessoryId = '';
  private accessoryChangeListener: (() => void) | null = null;
  private avatarChangeListener: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, opts?: CircularHeadAvatarOptions) {
    this.canvas = canvas;
    const res = opts?.resolution ?? 256;
    this.expression = opts?.initialExpression ?? 'auto';
    this.characterPref = opts?.initialCharacter ?? 'auto';
    this.followCursor = opts?.followCursor ?? true;

    this.canvas.width = res;
    this.canvas.height = res;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    this.renderer.setSize(res, res, false);
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 800);

    // Balanced studio 3-point PBR lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(60, 90, 120);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rim.position.set(-75, 45, -60);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xfef3c7, 0.42);
    fill.position.set(-50, -35, 85);
    this.scene.add(fill);

    this.fxRig = buildHeadFxRig();
    this.scene.add(this.fxRig.group);

    this.rig = this.buildRigForCharacter(this.resolveEffectiveCharacter());
    this.mountCurrentRig();
    this.maybeUpgradeRealCadHeadAsync();

    this.accessoryChangeListener = () => {
      this.refreshAccessoryClone(true);
    };
    window.addEventListener('duck-accessory-changed', this.accessoryChangeListener);

    this.avatarChangeListener = () => {
      if (this.characterPref === 'auto') {
        this.rebuildHeadIfNeeded();
      }
    };
    window.addEventListener('duck-avatar-changed', this.avatarChangeListener);

    this.startLoop();
  }

  private resolveEffectiveCharacter(): Exclude<HeadCharacterId, 'auto'> {
    if (this.characterPref !== 'auto') return this.characterPref;
    if (appState.builtinModelType === 'orion') return 'orion';
    if (appState.builtinModelType === 'jumper') return 'jumper';
    return 'microduck';
  }

  private buildRigForCharacter(kind: Exclude<HeadCharacterId, 'auto'>): HeadRigHandles {
    if (kind === 'orion') return buildOrionDogHead();
    if (kind === 'jumper') return buildJumperCrabHead();
    return buildRealCadMicroDuckHead() ?? buildPlaceholderFallbackHead();
  }

  private maybeUpgradeRealCadHeadAsync(): void {
    if (this.rig.charKind !== 'microduck' || this.rig.isRealCad) return;
    void initMicroDuckRlEngine().then((ready) => {
      if (!ready || this.disposed) return;
      if (this.resolveEffectiveCharacter() !== 'microduck') return;
      const upgraded = buildRealCadMicroDuckHead();
      if (!upgraded) return;
      this.scene.remove(this.rig.root);
      disposeObject3D(this.rig.root);
      this.rig = upgraded;
      this.mountCurrentRig();
    });
  }

  private rebuildHeadIfNeeded(): void {
    const target = this.resolveEffectiveCharacter();
    if (this.rig.charKind === target && (target !== 'microduck' || this.rig.isRealCad)) {
      return;
    }
    this.scene.remove(this.rig.root);
    disposeObject3D(this.rig.root);
    this.rig = this.buildRigForCharacter(target);
    this.mountCurrentRig();
    this.maybeUpgradeRealCadHeadAsync();
  }

  private mountCurrentRig(): void {
    this.scene.add(this.rig.root);
    this.updateCameraDistance();
    this.lastBodyHex = appState.duckBodyColor || '#f4f4f6';
    this.lastAccentHex = appState.duckAccentColor || '#f97316';
    this.refreshAccessoryClone(true);
  }

  private updateCameraDistance(): void {
    const dist = this.rig.cameraDist / THREE.MathUtils.clamp(this.zoomFactor, 0.72, 1.55);
    this.camera.position.set(0, 4, dist);
    this.camera.lookAt(0, 0, 0);
  }

  public setCharacter(charId: HeadCharacterId): void {
    this.characterPref = charId;
    this.rebuildHeadIfNeeded();
  }

  public getCharacter(): HeadCharacterId {
    return this.characterPref;
  }

  public getEffectiveCharacter(): Exclude<HeadCharacterId, 'auto'> {
    return this.rig.charKind;
  }

  public setIdleMicroLife(enabled: boolean): void {
    this.idleMicroLifeEnabled = enabled;
  }

  public isIdleMicroLifeEnabled(): boolean {
    return this.idleMicroLifeEnabled;
  }

  public playAction(actionId: HeadActionId): void {
    const meta = HEAD_ACTIONS.find((a) => a.id === actionId);
    this.activeAction = {
      id: actionId,
      t: 0,
      duration: meta?.durationSec ?? 1.8,
    };
    this.nextIdleMicroAt = this.elapsed + 8.5 + Math.random() * 5.0;
  }

  public setAiPreset(preset: HeadAiPresetId | null): void {
    this.aiPreset = preset;
    if (preset === null) {
      this.expression = 'auto';
      return;
    }
    if (preset === 'idle') {
      this.expression = 'neutral';
    } else if (preset === 'listening') {
      this.expression = 'neutral';
      this.playAction('curious_peek');
    } else if (preset === 'thinking') {
      this.expression = 'thinking';
      this.playAction('ai_scan');
    } else if (preset === 'speaking') {
      this.expression = 'talk';
    } else if (preset === 'success') {
      this.expression = 'happy';
      this.playAction('nod_yes');
    } else if (preset === 'error') {
      this.expression = 'angry';
      this.playAction('shake_no');
    }
  }

  public getAiPreset(): HeadAiPresetId | null {
    return this.aiPreset;
  }

  public setUserOrbit(yawRad: number, pitchRad: number): void {
    this.userYawOffset = THREE.MathUtils.clamp(yawRad, -1.35, 1.35);
    this.userPitchOffset = THREE.MathUtils.clamp(pitchRad, -0.75, 0.75);
  }

  public adjustUserOrbit(deltaYaw: number, deltaPitch: number): void {
    this.setUserOrbit(this.userYawOffset + deltaYaw, this.userPitchOffset + deltaPitch);
  }

  public resetUserOrbit(): void {
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
    this.zoomFactor = 1.0;
    this.updateCameraDistance();
  }

  public setZoom(factor: number): void {
    this.zoomFactor = THREE.MathUtils.clamp(factor, 0.75, 1.45);
    this.updateCameraDistance();
  }

  public getZoom(): number {
    return this.zoomFactor;
  }

  public setSyncAccessory(enabled: boolean): void {
    this.syncAccessory = enabled;
    this.refreshAccessoryClone(true);
  }

  public isSyncAccessoryEnabled(): boolean {
    return this.syncAccessory;
  }

  public refreshAccessoryClone(force = false): void {
    const curAcc = this.syncAccessory ? appState.activeHeadAccessory || appState.activeAccessory || 'none' : 'none';
    if (!force && curAcc === this.lastAccessoryId) return;
    this.lastAccessoryId = curAcc;

    while (this.rig.accessorySlot.children.length > 0) {
      const ch = this.rig.accessorySlot.children[0];
      this.rig.accessorySlot.remove(ch);
      disposeObject3D(ch);
    }

    if (!this.syncAccessory || curAcc === 'none') return;
    const cloned = cloneActiveHeadAccessoryForPortrait();
    if (cloned) {
      if (this.rig.charKind !== 'microduck') {
        cloned.scale.multiplyScalar(0.86);
      }
      this.rig.accessorySlot.add(cloned);
    }
  }

  public setExpression(expr: HeadExpressionId): void {
    this.aiPreset = null;
    this.expression = expr;
  }

  public getExpression(): HeadExpressionId {
    return this.expression;
  }

  public setManualMouth(level: number | null): void {
    this.manualMouthOverride = level === null ? null : THREE.MathUtils.clamp(level, 0, 1);
  }

  public playLipSyncPhrase(text: string): void {
    this.lipEnvelope = buildLipSyncEnvelope(text);
    this.lipEnvelopePos = 0;
  }

  public isMicLipSyncActive(): boolean {
    return this.micActive;
  }

  public async toggleMicLipSync(enable?: boolean): Promise<{ active: boolean; error?: string }> {
    const want = enable !== undefined ? enable : !this.micActive;
    if (!want) {
      this.stopMic();
      return { active: false };
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      return { active: false, error: 'Trình duyệt/WebView không hỗ trợ truy cập Micro.' };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      src.connect(analyser);
      this.micStream = stream;
      this.micAudioCtx = ctx;
      this.micAnalyser = analyser;
      this.micData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.micActive = true;
      return { active: true };
    } catch (err) {
      this.stopMic();
      return { active: false, error: `Không mở được Micro: ${String(err)}` };
    }
  }

  private stopMic(): void {
    this.micActive = false;
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.micAudioCtx) {
      void this.micAudioCtx.close().catch(() => { });
      this.micAudioCtx = null;
    }
    this.micAnalyser = null;
    this.micData = null;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (!p && !this.disposed && this.rafId === null) {
      this.lastMs = performance.now();
      this.startLoop();
    }
  }

  private resolveEffectiveExpression(): Exclude<HeadExpressionId, 'auto'> {
    if (this.expression !== 'auto') return this.expression;
    if (
      appState.speechLipSyncTimer > 0 ||
      (appState.isRealAudioLipSync && appState.speechAudioLevel > 0.04) ||
      this.lipEnvelope.length > 0 ||
      this.micActive
    ) {
      return 'talk';
    }
    if (appState.isSystemMusicPlaying && appState.audioVisualizer3dEnabled) {
      return 'music';
    }
    if (appState.state === 'ALERT') return 'angry';
    if (appState.state === 'SCANNING' || appState.state === 'RADAR' || appState.isChatting) {
      return 'thinking';
    }
    if (appState.expressionMood === 'happy') return 'happy';
    if (appState.expressionMood === 'surprised') return 'surprised';
    if (appState.expressionMood === 'sad' || appState.state === 'SLEEP' || appState.state === 'TIRED') {
      return 'sad';
    }
    if (appState.expressionMood === 'talk') return 'talk';
    return 'neutral';
  }

  private readMicLevel(): number {
    if (!this.micActive || !this.micAnalyser || !this.micData) return 0;
    this.micAnalyser.getByteTimeDomainData(this.micData);
    let sumSq = 0;
    for (let i = 0; i < this.micData.length; i++) {
      const v = (this.micData[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.micData.length);
    return THREE.MathUtils.clamp((rms - 0.015) * 7.2, 0, 1);
  }

  private syncSkinColors(): void {
    if (this.rig.charKind !== 'microduck') return;
    const bodyHex = appState.duckBodyColor || '#f4f4f6';
    if (bodyHex !== this.lastBodyHex) {
      this.lastBodyHex = bodyHex;
      for (const m of this.rig.shellMaterials) {
        const base = new THREE.Color(bodyHex);
        if (m.userData.isSoftShell) base.lerp(new THREE.Color('#e2e8f0'), 0.22);
        m.color.copy(base);
      }
    }
    const accentHex = appState.duckAccentColor || '#f97316';
    if (accentHex !== this.lastAccentHex) {
      this.lastAccentHex = accentHex;
      for (const m of this.rig.accentMaterials) {
        m.color.set(accentHex);
      }
    }
  }

  private applyPose(
    t: number,
    dt: number,
    forcedExpr?: Exclude<HeadExpressionId, 'auto'>,
    forcedMouth?: number | null
  ): void {
    this.syncSkinColors();
    const expr = forcedExpr ?? this.resolveEffectiveExpression();

    // Advance one-shot head action timeline
    let act: { id: HeadActionId; p: number; t: number } | null = null;
    if (forcedExpr === undefined && this.activeAction) {
      this.activeAction.t += dt;
      if (this.activeAction.t >= this.activeAction.duration) {
        this.activeAction = null;
      } else {
        act = {
          id: this.activeAction.id,
          t: this.activeAction.t,
          p: THREE.MathUtils.clamp(this.activeAction.t / this.activeAction.duration, 0, 1),
        };
      }
    }

    // Idle Micro-Life scheduler (keeps the circular head naturally alive when standing idle!)
    if (
      forcedExpr === undefined &&
      this.idleMicroLifeEnabled &&
      !act &&
      (this.expression === 'auto' || this.expression === 'neutral') &&
      expr === 'neutral' &&
      !this.micActive &&
      this.lipEnvelope.length === 0 &&
      this.aiPreset !== 'listening' &&
      this.aiPreset !== 'thinking'
    ) {
      if (t >= this.nextIdleMicroAt) {
        const roll = Math.random();
        if (roll < 0.34) {
          this.glanceTimer = 1.4;
          this.glanceTargetX = (Math.random() * 2 - 1) * 1.4;
          this.glanceTargetY = (Math.random() * 2 - 1) * 0.9;
        } else if (roll < 0.62) {
          this.playAction('curious_peek');
        } else if (roll < 0.82) {
          this.doubleBlinkQueued = true;
          this.blinkTimer = 0;
        } else {
          this.playAction('yawn_doze');
        }
        this.nextIdleMicroAt = t + 7.5 + Math.random() * 6.5;
      }
    }
    if (this.glanceTimer > 0) {
      this.glanceTimer = Math.max(0, this.glanceTimer - dt);
    }

    // Natural blink scheduler (with occasional double blink)
    let blinkAmt = 0;
    if (forcedExpr === undefined) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkDur <= 0) {
        this.blinkDur = 0.16;
        if (this.doubleBlinkQueued) {
          this.doubleBlinkQueued = false;
          this.blinkTimer = 0.22;
        } else {
          this.blinkTimer = 2.4 + Math.random() * 2.8;
        }
      }
      if (this.blinkDur > 0) {
        this.blinkDur = Math.max(0, this.blinkDur - dt);
        blinkAmt = Math.sin((1 - this.blinkDur / 0.16) * Math.PI);
      }
    }

    // Compute mouth aperture (0..1) — prioritizes REAL Web Audio speech level!
    let targetMouth = 0;
    let audioDrive = 0;
    if (forcedMouth !== undefined && forcedMouth !== null) {
      targetMouth = THREE.MathUtils.clamp(forcedMouth, 0, 1);
      audioDrive = targetMouth;
    } else if (this.manualMouthOverride !== null) {
      targetMouth = this.manualMouthOverride;
      audioDrive = targetMouth;
    } else if (this.micActive) {
      targetMouth = this.readMicLevel();
      audioDrive = targetMouth;
    } else if (this.lipEnvelope.length > 0) {
      const slot = Math.floor(this.lipEnvelopePos / 0.062);
      if (slot < this.lipEnvelope.length) {
        const nextSlot = Math.min(this.lipEnvelope.length - 1, slot + 1);
        const frac = this.lipEnvelopePos / 0.062 - slot;
        targetMouth = THREE.MathUtils.lerp(this.lipEnvelope[slot], this.lipEnvelope[nextSlot], frac);
        this.lipEnvelopePos += dt;
        audioDrive = targetMouth;
      } else {
        this.lipEnvelope = [];
        this.lipEnvelopePos = 0;
      }
    } else if (appState.isRealAudioLipSync && (appState.speechAudioLevel > 0.02 || appState.speechLipSyncTimer > 0)) {
      const formantBoost = 1 + (appState.speechFormantSharpness || 0) * 0.28;
      targetMouth = THREE.MathUtils.clamp(appState.speechAudioLevel * 1.45 * formantBoost, 0, 1);
      audioDrive = targetMouth;
    } else if (expr === 'talk' || appState.speechLipSyncTimer > 0) {
      const wave =
        Math.abs(Math.sin(t * 14.5)) * 0.56 +
        Math.abs(Math.sin(t * 23.0 + 0.9)) * 0.34 +
        (Math.sin(t * 6.2) > 0.25 ? 0.14 : 0);
      targetMouth = THREE.MathUtils.clamp(wave, 0.03, 1.0);
      audioDrive = targetMouth;
    } else if (expr === 'surprised') {
      targetMouth = 0.78 + Math.sin(t * 6) * 0.05;
    } else if (expr === 'music') {
      const sysPeak = appState.isSystemMusicPlaying ? appState.systemAudioPeak : 0;
      targetMouth = sysPeak > 0.05 ? THREE.MathUtils.clamp(sysPeak * 0.9, 0.06, 0.8) : Math.max(0, Math.sin(t * 8.6)) * 0.45;
      audioDrive = Math.max(targetMouth, sysPeak);
    } else if (expr === 'happy') {
      targetMouth = 0.14 + Math.max(0, Math.sin(t * 4.5)) * 0.09;
    } else if (expr === 'angry') {
      targetMouth = 0.2 + Math.abs(Math.sin(t * 16)) * 0.12;
    }

    // Slight charming 3/4 default portrait angle + user Orbit Drag offset
    let headPitch = 0.04 + this.userPitchOffset + Math.sin(t * 2.0) * 0.03;
    let headYaw = -0.16 + this.userYawOffset + Math.sin(t * 1.35) * 0.055;
    let headRoll = Math.sin(t * 1.65) * 0.035;
    let headPosX = 0;
    let headPosY = Math.sin(t * 2.5) * 1.2;
    let headPosZ = 0;

    let upperLid = -1.48;
    let lowerLid = 1.48;
    let ringHex = this.rig.charKind === 'microduck' ? 0xf59e0b : 0x38bdf8;
    let showBrow = false;
    let browRotZ = 0;
    let irisScale = 1.0;
    let irisOffsetX = this.glanceTimer > 0 ? this.glanceTargetX : 0;
    let irisOffsetY = this.glanceTimer > 0 ? this.glanceTargetY : 0;
    let targetBlush = 0;
    let earTiltBias = 0;
    let wantSparkles = false;
    let sparkleColor = 0xfde047;
    let wantScanRing = false;
    let ripplePhase = -1;

    if (this.followCursor && forcedExpr === undefined) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const nx = THREE.MathUtils.clamp((appState.globalCursorX - cx) / 480, -1, 1);
        const ny = THREE.MathUtils.clamp((appState.globalCursorY - cy) / 360, -1, 1);
        headYaw += nx * 0.32;
        headPitch += ny * 0.18;
        irisOffsetX += nx * 1.35;
        irisOffsetY += -ny * 1.15;
      }
    }

    // Base continuous expression styling
    switch (expr) {
      case 'talk':
        headPitch += -0.05 + Math.sin(t * 7.2) * 0.06 * (0.35 + this.currentMouthOpen);
        headRoll += Math.sin(t * 4.1) * 0.07;
        ringHex = 0x38bdf8;
        irisScale = 1.08 + this.currentMouthOpen * 0.18;
        break;
      case 'happy':
        headPitch += -0.06 + Math.sin(t * 5.2) * 0.05;
        headRoll += Math.sin(t * 4.4) * 0.12;
        lowerLid = 0.62;
        ringHex = 0x10b981;
        targetBlush = 0.52;
        irisScale = 1.18;
        earTiltBias = -0.14;
        wantSparkles = true;
        sparkleColor = 0x34d399;
        break;
      case 'surprised':
        headPitch += -0.15;
        headYaw += Math.sin(t * 14) * 0.025;
        upperLid = -1.58;
        lowerLid = 1.58;
        ringHex = 0x38bdf8;
        irisScale = 1.32;
        earTiltBias = -0.22;
        break;
      case 'sad':
        headPitch += 0.24 + Math.sin(t * 1.4) * 0.03;
        headRoll += -0.09;
        upperLid = -0.58;
        ringHex = 0x60a5fa;
        irisScale = 0.85;
        irisOffsetY -= 0.7;
        earTiltBias = 0.42;
        break;
      case 'wink':
        headRoll += 0.2;
        headYaw += -0.06;
        upperLid = -0.12;
        lowerLid = 0.22;
        ringHex = 0xf472b6;
        targetBlush = 0.58;
        wantSparkles = true;
        sparkleColor = 0xf472b6;
        break;
      case 'angry':
        headPitch += 0.11;
        headYaw += Math.sin(t * 24) * 0.028;
        upperLid = -0.78;
        showBrow = true;
        browRotZ = -0.22;
        ringHex = 0xef4444;
        irisScale = 0.76;
        earTiltBias = 0.26;
        break;
      case 'thinking':
        headPitch += -0.11;
        headYaw += 0.28 + Math.sin(t * 1.6) * 0.08;
        headRoll += -0.15;
        upperLid = -1.1;
        showBrow = true;
        browRotZ = 0.12;
        ringHex = 0xa855f7;
        irisOffsetX += 0.9;
        irisOffsetY += 0.8;
        irisScale = 0.88;
        wantScanRing = true;
        break;
      case 'music': {
        const beat = Math.sin(t * 8.6);
        headPitch += beat * 0.14;
        headRoll += Math.sin(t * 4.3) * 0.18;
        lowerLid = 0.85;
        const palette = [0x22d3ee, 0xa855f7, 0x34d399, 0xfacc15];
        ringHex = palette[Math.floor(t * 3.6) % palette.length];
        irisScale = 1.12 + Math.max(0, beat) * 0.18;
        wantSparkles = true;
        sparkleColor = ringHex;
        audioDrive = Math.max(audioDrive, 0.55 + Math.abs(beat) * 0.45);
        break;
      }
      default:
        break;
    }

    // AI Preset Accent Modifiers
    if (this.aiPreset === 'listening') {
      ringHex = 0x22d3ee;
      irisScale = 1.24 + Math.sin(t * 6.5) * 0.1;
      audioDrive = Math.max(audioDrive, 0.42 + Math.sin(t * 5.2) * 0.22);
      headPitch -= 0.06;
      headPosZ += 4.5;
    } else if (this.aiPreset === 'thinking') {
      wantScanRing = true;
      ringHex = 0xa855f7;
    } else if (this.aiPreset === 'speaking') {
      audioDrive = Math.max(audioDrive, 0.45 + this.currentMouthOpen * 0.55);
      ringHex = 0x38bdf8;
    }

    // One-shot dramatic Head Actions overlay (rich multi-phase curves!)
    if (act) {
      const p = act.p;
      const env = Math.sin(p * Math.PI);
      switch (act.id) {
        case 'nod_yes': {
          const nodWave = Math.sin(p * Math.PI * 4);
          headPitch += Math.max(-0.12, nodWave * 0.34) * env;
          headPosY += Math.abs(nodWave) * 2.2 * env;
          lowerLid = Math.min(lowerLid, 0.72);
          ringHex = 0x10b981;
          earTiltBias = -0.18 * env;
          wantSparkles = true;
          sparkleColor = 0x34d399;
          break;
        }
        case 'shake_no': {
          const shakeWave = Math.sin(p * Math.PI * 5);
          headYaw += shakeWave * 0.44 * env;
          headRoll += -shakeWave * 0.1 * env;
          showBrow = true;
          browRotZ = -0.18;
          ringHex = 0xef4444;
          earTiltBias = 0.25 * env;
          break;
        }
        case 'laugh': {
          const ha = Math.abs(Math.sin(p * Math.PI * 9));
          headPitch += -0.16 * env - ha * 0.11;
          headRoll += Math.sin(p * Math.PI * 5) * 0.14 * env;
          headPosY += ha * 3.8 * env;
          targetMouth = Math.max(targetMouth, 0.24 + ha * 0.74 * env);
          lowerLid = 0.48;
          upperLid = -1.25;
          targetBlush = Math.max(targetBlush, 0.65 * env);
          ringHex = 0x34d399;
          wantSparkles = true;
          sparkleColor = 0xfde047;
          break;
        }
        case 'yawn_doze': {
          if (p < 0.44) {
            // Deep slow yawn
            const u = Math.sin((p / 0.44) * Math.PI);
            headPitch += -0.18 * u;
            targetMouth = Math.max(targetMouth, 0.96 * u);
            upperLid = THREE.MathUtils.lerp(upperLid, -0.35, u);
            lowerLid = THREE.MathUtils.lerp(lowerLid, 0.45, u);
            ringHex = 0x60a5fa;
          } else if (p < 0.82) {
            // Heavy sleepy head droop
            const u = (p - 0.44) / 0.38;
            headPitch += 0.36 * u;
            headRoll += 0.14 * u;
            upperLid = -0.18;
            lowerLid = 0.25;
            ringHex = 0x60a5fa;
            earTiltBias = 0.48 * u;
          } else {
            // Sudden startled wake-up snap!
            const u = (p - 0.82) / 0.18;
            const snap = Math.sin(u * Math.PI);
            headPitch += -0.22 * snap;
            headPosY += 4.2 * snap;
            upperLid = -1.58;
            lowerLid = 1.58;
            irisScale = 1.32;
            ringHex = 0x38bdf8;
          }
          break;
        }
        case 'sneeze': {
          if (p < 0.48) {
            // Inhale wind-up
            const u = p / 0.48;
            headPitch += -0.28 * u;
            headPosZ -= 4 * u;
            upperLid = -0.38;
            lowerLid = 0.42;
            showBrow = true;
            browRotZ = -0.16;
            targetMouth = Math.max(targetMouth, 0.35 * u);
          } else if (p < 0.68) {
            // Explosive achoo forward!
            const u = (p - 0.48) / 0.2;
            const burst = Math.sin(u * Math.PI);
            headPitch += 0.42 * burst;
            headPosZ += 12 * burst;
            headPosX += Math.sin(u * 40) * 2.2 * burst;
            targetMouth = Math.max(targetMouth, 0.92 * burst);
            upperLid = -0.12;
            lowerLid = 0.15;
            ripplePhase = u;
            ringHex = 0x38bdf8;
          } else {
            // Cute recovery head shake
            const u = (p - 0.68) / 0.32;
            headYaw += Math.sin(u * Math.PI * 4) * 0.2 * (1 - u);
            targetBlush = Math.max(targetBlush, 0.45 * (1 - u));
          }
          break;
        }
        case 'curious_peek': {
          const hold = Math.sin(p * Math.PI);
          headRoll += 0.36 * hold;
          headPitch += -0.09 * hold;
          headPosZ += 14.5 * hold;
          irisScale = 1.26;
          ringHex = 0x38bdf8;
          earTiltBias = -0.22 * hold;
          break;
        }
        case 'tap_glass': {
          // Double forward peck onto camera glass + expanding cyan ripple!
          const tap1 = p >= 0.16 && p <= 0.44 ? Math.sin(((p - 0.16) / 0.28) * Math.PI) : 0;
          const tap2 = p >= 0.52 && p <= 0.80 ? Math.sin(((p - 0.52) / 0.28) * Math.PI) : 0;
          const tap = Math.max(tap1, tap2);
          headPosZ += 17.5 * tap;
          headPitch += 0.22 * tap;
          targetMouth = Math.max(targetMouth, 0.32 * tap);
          if (p >= 0.26 && p <= 0.55) ripplePhase = (p - 0.26) / 0.29;
          else if (p >= 0.62 && p <= 0.95) ripplePhase = (p - 0.62) / 0.33;
          ringHex = 0x38bdf8;
          break;
        }
        case 'ai_scan': {
          headYaw += Math.sin(p * Math.PI * 2) * 0.42 * env;
          headPitch += Math.cos(p * Math.PI * 3) * 0.12 * env;
          irisScale = 0.72 + Math.sin(p * Math.PI * 10) * 0.12;
          irisOffsetX = Math.sin(p * Math.PI * 4) * 1.4;
          ringHex = 0xa855f7;
          wantScanRing = true;
          break;
        }
        case 'nom_nom': {
          const chew = Math.abs(Math.sin(p * Math.PI * 8));
          targetMouth = Math.max(targetMouth, chew * 0.68 * env);
          headPitch += 0.08 * chew * env;
          headRoll += Math.sin(p * Math.PI * 4) * 0.1 * env;
          lowerLid = 0.72;
          targetBlush = Math.max(targetBlush, 0.42 * env);
          ringHex = 0xf59e0b;
          wantSparkles = true;
          sparkleColor = 0xfbbf24;
          break;
        }
        case 'blush_love': {
          headRoll += Math.sin(p * Math.PI * 2) * 0.24 * env;
          headPitch += -0.08 * env;
          headPosY += 2.5 * env;
          lowerLid = 0.52;
          targetBlush = Math.max(targetBlush, 0.88 * env);
          irisScale = 1.28;
          ringHex = 0xf472b6;
          wantSparkles = true;
          sparkleColor = 0xf472b6;
          break;
        }
      }
    }

    // Smooth jaw & apply rotation around real hinge pivot
    const mouthSmooth = forcedMouth !== undefined && forcedMouth !== null ? 1 : Math.min(1, dt * 24);
    this.currentMouthOpen = THREE.MathUtils.lerp(this.currentMouthOpen, targetMouth, mouthSmooth);
    this.rig.jawPivot.rotation.x = this.currentMouthOpen * this.rig.jawMaxRad;

    if (blinkAmt > 0.01 && expr !== 'wink' && act?.id !== 'yawn_doze') {
      upperLid = THREE.MathUtils.lerp(upperLid, -0.03, blinkAmt);
      lowerLid = THREE.MathUtils.lerp(lowerLid, 0.03, blinkAmt);
    }

    const k = forcedExpr !== undefined ? 1 : Math.min(1, dt * 15);
    this.rig.root.rotation.x = THREE.MathUtils.lerp(this.rig.root.rotation.x, headPitch, k);
    this.rig.root.rotation.y = THREE.MathUtils.lerp(this.rig.root.rotation.y, headYaw, k);
    this.rig.root.rotation.z = THREE.MathUtils.lerp(this.rig.root.rotation.z, headRoll, k);
    this.rig.root.position.x = THREE.MathUtils.lerp(this.rig.root.position.x, headPosX, k);
    this.rig.root.position.y = THREE.MathUtils.lerp(this.rig.root.position.y, headPosY, k);
    this.rig.root.position.z = THREE.MathUtils.lerp(this.rig.root.position.z, headPosZ, k);

    if (this.rig.eyelidUpper && this.rig.eyelidLower) {
      this.rig.eyelidUpper.rotation.x = THREE.MathUtils.lerp(this.rig.eyelidUpper.rotation.x, upperLid, k);
      this.rig.eyelidLower.rotation.x = THREE.MathUtils.lerp(this.rig.eyelidLower.rotation.x, lowerLid, k);
    }
    if (this.rig.browBar) {
      this.rig.browBar.visible = showBrow;
      this.rig.browBar.rotation.z = browRotZ;
    }

    // Dynamic 3D Lens Iris (eye-dart + pupil dilation + glow tint)
    if (this.rig.irisGroup && this.rig.irisMat) {
      const clampedX = THREE.MathUtils.clamp(irisOffsetX, -1.65, 1.65);
      const clampedY = THREE.MathUtils.clamp(irisOffsetY, -1.35, 1.35);
      this.rig.irisGroup.position.x = THREE.MathUtils.lerp(this.rig.irisGroup.position.x, clampedX, k);
      this.rig.irisGroup.position.y = THREE.MathUtils.lerp(this.rig.irisGroup.position.y, clampedY, k);
      const nextScale = THREE.MathUtils.lerp(this.rig.irisGroup.scale.x, irisScale, k);
      this.rig.irisGroup.scale.setScalar(nextScale);
      const irisColor = new THREE.Color(ringHex).lerp(new THREE.Color(0xffffff), 0.25);
      this.rig.irisMat.color.lerp(irisColor, k);
    }

    // 3D Blush Cheeks smooth glow
    this.blushLevel = THREE.MathUtils.lerp(this.blushLevel, targetBlush, Math.min(1, dt * 8));
    if (this.rig.blushLeftMat && this.rig.blushRightMat) {
      this.rig.blushLeftMat.opacity = this.blushLevel * 0.62;
      this.rig.blushRightMat.opacity = this.blushLevel * 0.62;
    }

    // Articulated Ears / Antennae for Orion & Jumper
    if (this.rig.earLeft && this.rig.earRight) {
      const earWave = Math.sin(t * 3.1) * 0.04;
      this.rig.earLeft.rotation.z = THREE.MathUtils.lerp(this.rig.earLeft.rotation.z, 0.22 + earTiltBias + earWave, k);
      this.rig.earRight.rotation.z = THREE.MathUtils.lerp(this.rig.earRight.rotation.z, -0.22 - earTiltBias - earWave, k);
    }

    if (this.rig.eyeRingMaterial) {
      const targetCol = new THREE.Color(ringHex);
      this.rig.eyeRingMaterial.color.lerp(targetCol, k);
      this.rig.eyeRingMaterial.emissive.lerp(targetCol, k);
      this.rig.eyeRingMaterial.emissiveIntensity =
        expr === 'talk' || expr === 'music' || wantScanRing ? 0.6 : 0.34;
    }

    // 3D Mini-FX: Audio Halo Ring, AI Scanner Ring, Glass-Tap Ripple & Sparkle Orbs
    this.audioRingLevel = THREE.MathUtils.lerp(this.audioRingLevel, audioDrive, Math.min(1, dt * 14));
    if (this.audioRingLevel > 0.04) {
      const pulse = 0.96 + this.audioRingLevel * 0.26;
      this.fxRig.audioRing.scale.setScalar(pulse);
      this.fxRig.audioRingMat.color.setHex(ringHex);
      this.fxRig.audioRingMat.opacity = THREE.MathUtils.clamp(this.audioRingLevel * 0.68, 0, 0.65);
      this.fxRig.audioRing.rotation.z = t * 0.6;
    } else {
      this.fxRig.audioRingMat.opacity = 0;
    }

    if (wantScanRing) {
      this.fxRig.scanRingMat.opacity = THREE.MathUtils.lerp(this.fxRig.scanRingMat.opacity, 0.58, Math.min(1, dt * 10));
      this.fxRig.scanRingMat.color.setHex(ringHex);
      this.fxRig.scanRing.rotation.z = t * 2.8;
      this.fxRig.scanRing.scale.setScalar(0.95 + Math.sin(t * 6.5) * 0.08);
    } else {
      this.fxRig.scanRingMat.opacity = THREE.MathUtils.lerp(this.fxRig.scanRingMat.opacity, 0, Math.min(1, dt * 12));
    }

    if (ripplePhase >= 0 && ripplePhase <= 1) {
      this.fxRig.rippleRing.scale.setScalar(0.5 + ripplePhase * 2.6);
      this.fxRig.rippleRingMat.color.setHex(ringHex);
      this.fxRig.rippleRingMat.opacity = (1 - ripplePhase) * 0.78;
    } else {
      this.fxRig.rippleRingMat.opacity = 0;
    }

    for (let i = 0; i < this.fxRig.orbs.length; i++) {
      const orb = this.fxRig.orbs[i];
      if (wantSparkles && forcedExpr === undefined) {
        orb.mesh.visible = true;
        const ang = orb.baseAngle + t * orb.speed;
        orb.mesh.position.set(
          Math.cos(ang) * orb.radius,
          Math.sin(ang * 1.4) * 14 + orb.yBias,
          Math.sin(ang) * 10 + 4
        );
        orb.mesh.rotation.y = t * 3.5 + i;
        orb.mesh.rotation.x = t * 2.2 + i;
        const sc = 0.65 + 0.45 * Math.sin(t * 6 + i * 1.3);
        orb.mesh.scale.setScalar(sc);
        orb.mat.color.setHex(i % 2 === 0 ? sparkleColor : 0xffffff);
        orb.mat.opacity = THREE.MathUtils.lerp(orb.mat.opacity, 0.78, Math.min(1, dt * 8));
      } else {
        orb.mat.opacity = THREE.MathUtils.lerp(orb.mat.opacity, 0, Math.min(1, dt * 10));
        if (orb.mat.opacity < 0.02) orb.mesh.visible = false;
      }
    }
  }

  private renderOnce(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private startLoop(): void {
    this.lastMs = performance.now();
    const tick = (now: number) => {
      if (this.disposed || this.paused) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastMs) / 1000));
      this.lastMs = now;
      this.elapsed += dt;
      this.applyPose(this.elapsed, dt);
      this.renderOnce();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public captureCircularPng(size = 256, bgStyle: HeadCircleBgStyle = 'transparent'): string {
    this.renderOnce();
    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const ctx = out.getContext('2d')!;
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const bg = HEAD_BG_STYLES[bgStyle];
    if (bg.stops) {
      const grad = ctx.createRadialGradient(size * 0.32, size * 0.26, size * 0.05, size * 0.5, size * 0.5, size * 0.52);
      grad.addColorStop(0, bg.stops[0]);
      grad.addColorStop(1, bg.stops[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    ctx.drawImage(this.canvas, 0, 0, size, size);
    ctx.restore();
    return out.toDataURL('image/png');
  }

  public exportSpriteSheet(
    mode: 'lipsync' | 'expressions',
    frameSize = 256,
    bgStyle: HeadCircleBgStyle = 'transparent'
  ): { dataUrl: string; metaJson: string; frameCount: number } {
    const framesSpec: Array<{ name: string; expr: Exclude<HeadExpressionId, 'auto'>; mouth: number; t: number }> =
      mode === 'lipsync'
        ? [
            { name: 'rest_closed', expr: 'talk', mouth: 0.0, t: 0.0 },
            { name: 'syllable_soft', expr: 'talk', mouth: 0.26, t: 0.25 },
            { name: 'syllable_mid', expr: 'talk', mouth: 0.56, t: 0.5 },
            { name: 'syllable_wide', expr: 'talk', mouth: 0.94, t: 0.75 },
            { name: 'syllable_round', expr: 'talk', mouth: 0.68, t: 1.0 },
            { name: 'syllable_dip', expr: 'talk', mouth: 0.2, t: 1.25 },
            { name: 'syllable_peak', expr: 'talk', mouth: 0.84, t: 1.5 },
            { name: 'blink_close', expr: 'happy', mouth: 0.12, t: 1.75 },
          ]
        : [
            { name: 'neutral', expr: 'neutral', mouth: 0.0, t: 0.2 },
            { name: 'talk', expr: 'talk', mouth: 0.78, t: 0.5 },
            { name: 'happy', expr: 'happy', mouth: 0.2, t: 0.8 },
            { name: 'surprised', expr: 'surprised', mouth: 0.78, t: 1.1 },
            { name: 'sad', expr: 'sad', mouth: 0.0, t: 1.4 },
            { name: 'wink', expr: 'wink', mouth: 0.18, t: 1.7 },
            { name: 'angry', expr: 'angry', mouth: 0.26, t: 2.0 },
            { name: 'thinking', expr: 'thinking', mouth: 0.04, t: 2.3 },
          ];

    const sheet = document.createElement('canvas');
    sheet.width = frameSize * framesSpec.length;
    sheet.height = frameSize;
    const ctx = sheet.getContext('2d')!;
    const bg = HEAD_BG_STYLES[bgStyle];

    framesSpec.forEach((spec, idx) => {
      this.applyPose(spec.t, 0.016, spec.expr, spec.mouth);
      this.renderOnce();

      const ox = idx * frameSize;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ox + frameSize / 2, frameSize / 2, frameSize / 2 - 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (bg.stops) {
        const grad = ctx.createRadialGradient(
          ox + frameSize * 0.32,
          frameSize * 0.26,
          frameSize * 0.05,
          ox + frameSize * 0.5,
          frameSize * 0.5,
          frameSize * 0.52
        );
        grad.addColorStop(0, bg.stops[0]);
        grad.addColorStop(1, bg.stops[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(ox, 0, frameSize, frameSize);
      }

      ctx.drawImage(this.canvas, ox, 0, frameSize, frameSize);
      ctx.restore();
    });

    this.applyPose(this.elapsed, 0.016);
    this.renderOnce();

    const meta = {
      type: mode,
      character: this.rig.charKind,
      model: this.rig.isRealCad ? 'microduck_real_cad_stl' : `${this.rig.charKind}_head_3d`,
      frameWidth: frameSize,
      frameHeight: frameSize,
      frameCount: framesSpec.length,
      recommendedFps: mode === 'lipsync' ? 10 : 1,
      background: bgStyle,
      frames: framesSpec.map((f, i) => ({
        index: i,
        x: i * frameSize,
        y: 0,
        name: f.name,
        expression: f.expr,
        mouthOpen: f.mouth,
      })),
    };

    return {
      dataUrl: sheet.toDataURL('image/png'),
      metaJson: JSON.stringify(meta, null, 2),
      frameCount: framesSpec.length,
    };
  }

  /**
   * Records a circular 30fps WebM video clip (supports alpha channel when bgStyle is 'transparent')
   */
  public async recordWebmClip(
    durationMs = 3000,
    size = 256,
    bgStyle: HeadCircleBgStyle = 'transparent'
  ): Promise<{ blobUrl: string; mimeType: string }> {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Trình duyệt/WebView hiện tại không hỗ trợ MediaRecorder để xuất WebM.');
    }
    const compCanvas = document.createElement('canvas');
    compCanvas.width = size;
    compCanvas.height = size;
    const ctx = compCanvas.getContext('2d')!;
    const bg = HEAD_BG_STYLES[bgStyle];

    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const stream = compCanvas.captureStream(30);
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 1_800_000 } : undefined);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      if (bg.stops) {
        const grad = ctx.createRadialGradient(
          size * 0.32,
          size * 0.26,
          size * 0.05,
          size * 0.5,
          size * 0.5,
          size * 0.52
        );
        grad.addColorStop(0, bg.stops[0]);
        grad.addColorStop(1, bg.stops[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
      }
      ctx.drawImage(this.canvas, 0, 0, size, size);
      ctx.restore();
    };

    return new Promise((resolve, reject) => {
      let stopped = false;
      const pump = () => {
        if (stopped) return;
        drawFrame();
        window.requestAnimationFrame(pump);
      };
      recorder.onerror = () => {
        stopped = true;
        reject(new Error('Không thể ghi video WebM từ canvas 3D.'));
      };
      recorder.onstop = () => {
        stopped = true;
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        resolve({ blobUrl: URL.createObjectURL(blob), mimeType: mimeType || 'video/webm' });
      };
      recorder.start();
      pump();
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, Math.max(1000, durationMs));
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.accessoryChangeListener) {
      window.removeEventListener('duck-accessory-changed', this.accessoryChangeListener);
      this.accessoryChangeListener = null;
    }
    if (this.avatarChangeListener) {
      window.removeEventListener('duck-avatar-changed', this.avatarChangeListener);
      this.avatarChangeListener = null;
    }
    this.stopMic();
    disposeObject3D(this.rig.root);
    disposeObject3D(this.fxRig.group);
    this.renderer.dispose();
  }
}

export function createCircularHeadAvatar(
  canvas: HTMLCanvasElement,
  opts?: CircularHeadAvatarOptions
): CircularHeadAvatarController {
  return new CircularHeadAvatarController(canvas, opts);
}
