/**
 * headAvatar3d.ts - Reusable 3D Head-Only Circular Avatar Engine (Real CAD MicroDuck STL)
 *
 * Renders ONLY MicroDuck's REAL CAD STL 3D head (compiled from `robot_groundcontact.xml`
 * body `jaw_soft` — exact top_head_shell, bottom_head_shell, face_part, noenoeil eye ring,
 * lens, soft_mouth_top, jaw, jaw_soft) inside any circular canvas/button:
 * - Lower jaw rotates around MicroDuck's EXACT CAD hinge axis (`REAL_JAW_PIVOT_LOCAL`)
 *   so lip-sync opens/closes flush with zero misalignment or detachment
 * - Real-time syllable lip-sync (text, appState.speechLipSyncTimer, live mic RMS, or manual slider)
 * - 10 facial expression modes + live skin color sync
 * - Transparent circular PNG & 8-frame Lip-Sync / Expression Sprite Sheet + JSON exporter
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

export type HeadCircleBgStyle = 'transparent' | 'cyber' | 'rose' | 'indigo' | 'dark';

export interface HeadExpressionMeta {
  id: HeadExpressionId;
  label: string;
  desc: string;
}

export const HEAD_EXPRESSIONS: ReadonlyArray<HeadExpressionMeta> = [
  { id: 'auto', label: 'Tự đồng bộ Vịt', desc: 'Tự động nhép môi khi Vịt nói & đổi biểu cảm theo trạng thái' },
  { id: 'neutral', label: 'Bình thường', desc: 'Chớp mắt tự nhiên, gật đầu nhẹ' },
  { id: 'talk', label: 'Lip-Sync Nói', desc: 'Mỏ nhép theo nhịp âm tiết lời nói liên tục' },
  { id: 'happy', label: 'Vui vẻ', desc: 'Mắt cười cong, LED xanh ngọc, gật vui' },
  { id: 'surprised', label: 'Ngạc nhiên', desc: 'Mắt mở to, mỏ há chữ O, giật nhẹ đầu' },
  { id: 'sad', label: 'Buồn / Mệt', desc: 'Mí trên sụp nhẹ, cúi đầu, LED xanh dịu' },
  { id: 'wink', label: 'Nháy mắt', desc: 'Nghiêng đầu tinh nghịch, nháy mắt & mỉm cười' },
  { id: 'angry', label: 'Quyết tâm', desc: 'Mí cau sắc, LED đỏ cam, rung nhẹ' },
  { id: 'thinking', label: 'Suy nghĩ', desc: 'Đảo mắt nhìn lên, nghiêng đầu, LED tím' },
  { id: 'music', label: 'Phiêu nhạc', desc: 'Gật đầu theo nhịp beat, mỏ hát nhẹ' },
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
  root: THREE.Group;
  jawPivot: THREE.Group;
  accessorySlot: THREE.Group;
  jawMaxRad: number;
  eyelidUpper: THREE.Mesh | null;
  eyelidLower: THREE.Mesh | null;
  browBar: THREE.Mesh | null;
  shellMaterials: THREE.MeshStandardMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  eyeRingMaterial: THREE.MeshStandardMaterial | null;
  cameraDist: number;
  isRealCad: boolean;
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

/**
 * Builds the REAL CAD STL MicroDuck Head extracted directly from MuJoCo body `jaw_soft`.
 * Every STL mesh keeps its exact CAD offset; only the lower jaw (`jaw_material`, `jaw_soft_material`)
 * is mounted under `jawPivot` at `REAL_JAW_PIVOT_LOCAL` so lip-sync hinges flush on the real pin.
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

  // Wrapper oriented upright facing +Z camera:
  // In jaw_soft local Three.js space: -Y = forward, +Z = up, +X = right/left -> rotateX(-PI/2) puts -Y -> +Z and +Z -> +Y!
  const uprightFrame = new THREE.Group();
  uprightFrame.rotation.x = -Math.PI / 2;
  root.add(uprightFrame);

  // Exact real CAD jaw hinge pivot inside jaw_soft local frame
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

  // Dark inner mouth backing tucked cleanly behind the closed beak seam (visible when jaw opens)
  const mouthInterior = new THREE.Mesh(
    new THREE.BoxGeometry(26, 18, 6.5),
    new THREE.MeshStandardMaterial({ color: 0x1e1326, roughness: 0.9, metalness: 0.0 })
  );
  mouthInterior.position.set(0, -25.5, -4.6);
  uprightFrame.add(mouthInterior);

  // Exact calibrated camera shutter eyelids at head_camera site (matches microduckRealModel.ts)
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

  // Subtle expressive brow shutter above camera ring (visible during angry / thinking)
  const browBar = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 2.2, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.42, metalness: 0.25 })
  );
  browBar.position.set(0, 8.6, 2.4);
  browBar.visible = false;
  eyeOverlay.add(browBar);

  uprightFrame.add(eyeOverlay);

  // Calibrated accessory mount matching microduckRealModel.ts (hats, crowns, masks, glasses!)
  const accessorySlot = new THREE.Group();
  accessorySlot.name = 'circular_head_accessory_slot';
  accessorySlot.position.set(0, -25.0, -12.8);
  accessorySlot.rotation.x = Math.PI / 2;
  uprightFrame.add(accessorySlot);

  // Auto-center the upright real CAD head cleanly at (0, 0, 0) & compute ideal tight portrait camera distance
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(uprightFrame);
  const center = new THREE.Vector3();
  const sphere = new THREE.Sphere();
  box.getCenter(center);
  box.getBoundingSphere(sphere);

  // Shift uprightFrame so head center is exactly at origin (and give slight breathing room below for jaw opening)
  uprightFrame.position.set(-center.x, -center.y + 1.8, -center.z);
  const radius = Math.max(24, sphere.radius);
  const fovRad = THREE.MathUtils.degToRad(34);
  // Fit head cleanly inside ~82% of the circle with room for jaw opening & subtle head turns
  const cameraDist = (radius / Math.sin(fovRad * 0.5)) * 1.06;

  return {
    root,
    jawPivot,
    accessorySlot,
    jawMaxRad: 0.34,
    eyelidUpper,
    eyelidLower,
    browBar,
    shellMaterials,
    accentMaterials,
    eyeRingMaterial,
    cameraDist,
    isRealCad: true,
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

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -6, 6);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(34, 6, 16), accentMat);
  beak.position.set(0, -1, 7);
  jawPivot.add(beak);
  root.add(jawPivot);

  const accessorySlot = new THREE.Group();
  root.add(accessorySlot);

  return {
    root,
    jawPivot,
    accessorySlot,
    jawMaxRad: 0.28,
    eyelidUpper: null,
    eyelidLower: null,
    browBar: null,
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
  followCursor?: boolean;
}

export class CircularHeadAvatarController {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rig: HeadRigHandles;
  private rafId: number | null = null;
  private lastMs = 0;
  private elapsed = 0;
  private paused = false;
  private disposed = false;

  private expression: HeadExpressionId;
  private followCursor: boolean;
  private manualMouthOverride: number | null = null;
  private currentMouthOpen = 0;
  private blinkTimer = 2.4;
  private blinkDur = 0;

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

  constructor(canvas: HTMLCanvasElement, opts?: CircularHeadAvatarOptions) {
    this.canvas = canvas;
    const res = opts?.resolution ?? 256;
    this.expression = opts?.initialExpression ?? 'auto';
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

    // Balanced studio 3-point PBR lighting matching desktop MicroDuck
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

    const cadRig = buildRealCadMicroDuckHead();
    this.rig = cadRig ?? buildPlaceholderFallbackHead();
    this.mountCurrentRig();

    // If MuJoCo CAD assets weren't loaded yet, load asynchronously and hot-swap seamlessly
    if (!this.rig.isRealCad) {
      void initMicroDuckRlEngine().then((ready) => {
        if (!ready || this.disposed) return;
        const upgraded = buildRealCadMicroDuckHead();
        if (!upgraded) return;
        this.scene.remove(this.rig.root);
        disposeObject3D(this.rig.root);
        this.rig = upgraded;
        this.mountCurrentRig();
      });
    }

    this.accessoryChangeListener = () => {
      this.refreshAccessoryClone(true);
    };
    window.addEventListener('duck-accessory-changed', this.accessoryChangeListener);

    this.startLoop();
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
    const curAcc = this.syncAccessory ? appState.activeAccessory || 'none' : 'none';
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
      this.rig.accessorySlot.add(cloned);
    }
  }

  public setExpression(expr: HeadExpressionId): void {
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
    if (appState.speechLipSyncTimer > 0 || this.lipEnvelope.length > 0 || this.micActive) {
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

    // Natural blink scheduler
    let blinkAmt = 0;
    if (forcedExpr === undefined) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkDur <= 0) {
        this.blinkDur = 0.16;
        this.blinkTimer = 2.4 + Math.random() * 2.8;
      }
      if (this.blinkDur > 0) {
        this.blinkDur = Math.max(0, this.blinkDur - dt);
        blinkAmt = Math.sin((1 - this.blinkDur / 0.16) * Math.PI);
      }
    }

    // Compute mouth aperture (0..1)
    let targetMouth = 0;
    if (forcedMouth !== undefined && forcedMouth !== null) {
      targetMouth = THREE.MathUtils.clamp(forcedMouth, 0, 1);
    } else if (this.manualMouthOverride !== null) {
      targetMouth = this.manualMouthOverride;
    } else if (this.micActive) {
      targetMouth = this.readMicLevel();
    } else if (this.lipEnvelope.length > 0) {
      const slot = Math.floor(this.lipEnvelopePos / 0.062);
      if (slot < this.lipEnvelope.length) {
        const nextSlot = Math.min(this.lipEnvelope.length - 1, slot + 1);
        const frac = this.lipEnvelopePos / 0.062 - slot;
        targetMouth = THREE.MathUtils.lerp(this.lipEnvelope[slot], this.lipEnvelope[nextSlot], frac);
        this.lipEnvelopePos += dt;
      } else {
        this.lipEnvelope = [];
        this.lipEnvelopePos = 0;
      }
    } else if (expr === 'talk' || appState.speechLipSyncTimer > 0) {
      const wave =
        Math.abs(Math.sin(t * 14.5)) * 0.56 +
        Math.abs(Math.sin(t * 23.0 + 0.9)) * 0.34 +
        (Math.sin(t * 6.2) > 0.25 ? 0.14 : 0);
      targetMouth = THREE.MathUtils.clamp(wave, 0.03, 1.0);
    } else if (expr === 'surprised') {
      targetMouth = 0.78 + Math.sin(t * 6) * 0.05;
    } else if (expr === 'music') {
      targetMouth = Math.max(0, Math.sin(t * 8.6)) * 0.45;
    } else if (expr === 'happy') {
      targetMouth = 0.14 + Math.max(0, Math.sin(t * 4.5)) * 0.09;
    } else if (expr === 'angry') {
      targetMouth = 0.2 + Math.abs(Math.sin(t * 16)) * 0.12;
    }

    const mouthSmooth = forcedMouth !== undefined && forcedMouth !== null ? 1 : Math.min(1, dt * 24);
    this.currentMouthOpen = THREE.MathUtils.lerp(this.currentMouthOpen, targetMouth, mouthSmooth);

    // Rotate real CAD lower jaw smoothly around REAL_JAW_PIVOT_LOCAL (+X axis opens mouth cleanly)
    this.rig.jawPivot.rotation.x = this.currentMouthOpen * this.rig.jawMaxRad;

    // Slight charming 3/4 default portrait angle + user Orbit Drag offset!
    let headPitch = 0.04 + this.userPitchOffset + Math.sin(t * 2.0) * 0.03;
    let headYaw = -0.18 + this.userYawOffset + Math.sin(t * 1.35) * 0.06;
    let headRoll = Math.sin(t * 1.65) * 0.035;
    let upperLid = -1.48;
    let lowerLid = 1.48;
    let ringHex = 0xf59e0b;
    let showBrow = false;
    let browRotZ = 0;

    if (this.followCursor && forcedExpr === undefined) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const nx = THREE.MathUtils.clamp((appState.globalCursorX - cx) / 480, -1, 1);
        const ny = THREE.MathUtils.clamp((appState.globalCursorY - cy) / 360, -1, 1);
        headYaw += nx * 0.32;
        headPitch += ny * 0.18;
      }
    }

    switch (expr) {
      case 'talk':
        headPitch += -0.05 + Math.sin(t * 7.2) * 0.06 * (0.35 + this.currentMouthOpen);
        headRoll += Math.sin(t * 4.1) * 0.07;
        ringHex = 0x38bdf8;
        break;
      case 'happy':
        headPitch += -0.06 + Math.sin(t * 5.2) * 0.05;
        headRoll += Math.sin(t * 4.4) * 0.12;
        lowerLid = 0.62;
        ringHex = 0x10b981;
        break;
      case 'surprised':
        headPitch += -0.15;
        headYaw += Math.sin(t * 14) * 0.025;
        upperLid = -1.55;
        lowerLid = 1.55;
        ringHex = 0x38bdf8;
        break;
      case 'sad':
        headPitch += 0.24 + Math.sin(t * 1.4) * 0.03;
        headRoll += -0.09;
        upperLid = -0.58;
        ringHex = 0x60a5fa;
        break;
      case 'wink':
        headRoll += 0.2;
        headYaw += -0.06;
        upperLid = -0.12;
        lowerLid = 0.22;
        ringHex = 0xf472b6;
        break;
      case 'angry':
        headPitch += 0.11;
        headYaw += Math.sin(t * 24) * 0.028;
        upperLid = -0.78;
        showBrow = true;
        browRotZ = -0.22;
        ringHex = 0xef4444;
        break;
      case 'thinking':
        headPitch += -0.11;
        headYaw += 0.28 + Math.sin(t * 1.6) * 0.08;
        headRoll += -0.15;
        upperLid = -1.1;
        showBrow = true;
        browRotZ = 0.12;
        ringHex = 0xa855f7;
        break;
      case 'music': {
        const beat = Math.sin(t * 8.6);
        headPitch += beat * 0.14;
        headRoll += Math.sin(t * 4.3) * 0.18;
        lowerLid = 0.85;
        const palette = [0x22d3ee, 0xa855f7, 0x34d399, 0xfacc15];
        ringHex = palette[Math.floor(t * 3.6) % palette.length];
        break;
      }
      default:
        break;
    }

    if (blinkAmt > 0.01 && expr !== 'wink') {
      upperLid = THREE.MathUtils.lerp(upperLid, -0.03, blinkAmt);
      lowerLid = THREE.MathUtils.lerp(lowerLid, 0.03, blinkAmt);
    }

    const k = forcedExpr !== undefined ? 1 : Math.min(1, dt * 14);
    this.rig.root.rotation.x = THREE.MathUtils.lerp(this.rig.root.rotation.x, headPitch, k);
    this.rig.root.rotation.y = THREE.MathUtils.lerp(this.rig.root.rotation.y, headYaw, k);
    this.rig.root.rotation.z = THREE.MathUtils.lerp(this.rig.root.rotation.z, headRoll, k);
    this.rig.root.position.y = Math.sin(t * 2.5) * 1.2;

    if (this.rig.eyelidUpper && this.rig.eyelidLower) {
      this.rig.eyelidUpper.rotation.x = THREE.MathUtils.lerp(this.rig.eyelidUpper.rotation.x, upperLid, k);
      this.rig.eyelidLower.rotation.x = THREE.MathUtils.lerp(this.rig.eyelidLower.rotation.x, lowerLid, k);
    }
    if (this.rig.browBar) {
      this.rig.browBar.visible = showBrow;
      this.rig.browBar.rotation.z = browRotZ;
    }

    if (this.rig.eyeRingMaterial) {
      const targetCol = new THREE.Color(ringHex);
      this.rig.eyeRingMaterial.color.lerp(targetCol, k);
      this.rig.eyeRingMaterial.emissive.lerp(targetCol, k);
      this.rig.eyeRingMaterial.emissiveIntensity = expr === 'talk' || expr === 'music' ? 0.55 : 0.32;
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
      model: this.rig.isRealCad ? 'microduck_real_cad_stl' : 'microduck_fallback',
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
   * for embedding directly into mobile/web apps or chat stickers.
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
    this.stopMic();
    disposeObject3D(this.rig.root);
    this.renderer.dispose();
  }
}

export function createCircularHeadAvatar(
  canvas: HTMLCanvasElement,
  opts?: CircularHeadAvatarOptions
): CircularHeadAvatarController {
  return new CircularHeadAvatarController(canvas, opts);
}
